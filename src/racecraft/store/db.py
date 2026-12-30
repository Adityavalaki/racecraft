"""
DuckDB access to the lake.

    from racecraft.store.db import connect
    con = connect()
    con.sql("select driver, count(*) from laps where session_key = '2024_01_R' group by 1").show()

The Parquet files are the source of truth; the database is in-memory and holds
nothing that cannot be rebuilt from them, so there is no database file to lock,
corrupt or keep in sync.

## Why it is built the way it is: DuckDB crashes on repeated many-file scans

Scanning a table spread over hundreds of Parquet files, over and over in one
process, kills that process with a native fault — `PyEval_SaveThread: the GIL
is released` — after roughly 1,000 to 3,000 scans. It is not an exception and
cannot be caught. Measured on this lake, each table 420 files:

* one file scanned 12,000 times: stable, handles and memory flat;
* the same table as a glob: dead after about 1,500, and likewise as an explicit
  file list, without hive partitioning, without `union_by_name`, on one thread,
  with the external file cache off and with the Parquet metadata cache on;
* DuckDB 1.4.5, 1.5.4 and 1.5.5 all do it.

The API used to scan on ordinary requests — a view over every table, and a new
in-memory database on every `connect()` — so a long session, a race weekend in
live mode above all, would eventually take the server down. Three changes keep
repeated many-file scans off every request path:

* **One database per lake**, built once. Every caller gets its own cursor on it,
  DuckDB's pattern for use from several threads.
* **The small tables are held in memory.** Everything but telemetry is 18 MB and
  330,000 rows, so it is loaded once and reloaded only when its files change —
  that is, after an ingest. A request never scans them.
* **Telemetry stays on disk** (1.4 GB, 370 million rows) as views, and is only
  ever read one session at a time with the partition columns in the filter, so
  DuckDB opens the one file it needs: `api/session.py` does this.

A session ingested while the server is running is still seen. A write through
`store/lake` in this process — the tests, an ingest run in-process — bumps a
counter and the next `connect()` reloads at once. A write from another process,
the ingest command run while the server is up, is found by comparing each
table's files (names, sizes and times) with what was last loaded.
That walk covers every partition directory, about 0.45 s on this lake, so it runs
at most once every `RECHECK_S` rather than on every request.

## Why the small tables have a copy

They are 4,162 files on this lake, and opening them took 10 to 14 seconds at every
start (BUG-048). So each table is put together once in one file, in `cache/tables`
of the data folder. The copy's name says of which files it is made, so after any
change the originals are read again and a new copy is written. It is safe to delete.
"""

from __future__ import annotations

import contextlib
import hashlib
import logging
import os
import re
import threading
import time
import zlib
from collections import OrderedDict
from pathlib import Path

import duckdb

from racecraft import config
from racecraft.store import lake as lake_store
from racecraft.store.lake import FILE_NAME
from racecraft.store.schema import TABLES

log = logging.getLogger(__name__)

HIVE_TYPES = "{'year': SMALLINT, 'round': SMALLINT, 'session': VARCHAR}"

# Too large to hold in memory; read one session at a time, by partition.
STREAMED = ("car_data", "pos_data")

# Lakes kept open at once. Production has one; the test suite makes a fresh lake
# per test, and an evicted database is closed so they do not pile up.
MAX_LAKES = 4

# How stale the database may get before another process's ingest is looked for.
RECHECK_S = 10.0

# A table of fewer files is opened as fast without a copy.
MANY_FILES = 50

Signature = tuple[int, int]


MEMORY_LIMIT = "1GB"
THREADS = 1


class _Lake:
    """One lake's database, and what it was last loaded from."""

    def __init__(self) -> None:
        # DuckDB keeps a copy of every Parquet file it reads (the external file
        # cache): 311 MB for the small tables alone, and a race's telemetry
        # again each time one is opened. The lake is on local disk, read once
        # per table and once per session, so the copy only costs memory. Its
        # default ceiling, 80% of the machine, is capped too.
        self.database = duckdb.connect(config={"memory_limit": MEMORY_LIMIT, "threads": THREADS,
                                               "enable_external_file_cache": False})
        self.loaded: dict[str, Signature] = {}
        self.generation = -1                  # never synced
        self.checked_at = float("-inf")
        # Bumped whenever a table is reloaded: part of every model cache's key
        # (`lake_key`), so an answer fitted on the old files is never served again.
        self.version = 0


_databases: OrderedDict[str, _Lake] = OrderedDict()
_lock = threading.Lock()


def _signature(table_dir: Path) -> Signature | None:
    """(file count, a sum over each file's name, size and time) for one table, or None if it has no files."""
    count, seen = 0, 0
    stack = [str(table_dir)]
    while stack:
        try:
            entries = os.scandir(stack.pop())
        except (FileNotFoundError, NotADirectoryError):
            continue
        with entries:
            for entry in entries:
                if entry.is_dir(follow_symlinks=False):
                    stack.append(entry.path)
                elif entry.name == FILE_NAME:
                    count += 1
                    file = entry.stat()
                    seen += zlib.crc32(f"{entry.path}|{file.st_size}|{file.st_mtime_ns}".encode())
    return (count, seen) if count else None


def _quoted(path: Path) -> str:
    """A path as SQL text: a Windows user can be called O'Neil."""
    return "'" + path.as_posix().replace("'", "''") + "'"


def _source(lake: Path, table: str) -> str:
    glob = _quoted(lake / table / "*" / "*" / "*" / FILE_NAME)
    # Match columns by name: files written before a column was added
    # (results.q1_s) read it as null instead of failing the query.
    return (f"read_parquet({glob}, hive_partitioning = true, "
            f"hive_types = {HIVE_TYPES}, union_by_name = true)")


def _load(database: duckdb.DuckDBPyConnection, lake: Path, table: str, now: Signature) -> None:
    """A small table into memory: from its copy if there is one of exactly these files, else from the files."""
    create = f"create or replace table {table} as select * from "
    stamp = hashlib.sha256(f"{_source(lake, table)} {now}".encode()).hexdigest()[:16]
    copy = config.DATA_DIR / "cache" / "tables" / f"{table}_{stamp}.parquet"
    if copy.exists():
        try:
            database.execute(f"{create} read_parquet({_quoted(copy)}, hive_partitioning = false)")
            return
        except duckdb.Error:                      # damaged
            log.warning("%s: its copy cannot be read; reading the lake's files", table, exc_info=True)
    database.execute(create + _source(lake, table))
    if now[0] < MANY_FILES:
        return
    scratch = copy.with_suffix(f".{os.getpid()}.{threading.get_ident()}.tmp")
    try:
        copy.parent.mkdir(parents=True, exist_ok=True)
        database.execute(f"copy {table} to {_quoted(scratch)} (format parquet)")
        for old in copy.parent.glob(f"{table}_*.parquet"):
            with contextlib.suppress(OSError):    # another Racecraft may be reading it
                old.unlink()
        os.replace(scratch, copy)
    except (OSError, duckdb.Error) as error:      # a full disk costs only the faster start
        log.warning("%s: no copy was made: %s", table, error)
        with contextlib.suppress(OSError):
            scratch.unlink(missing_ok=True)


def _sync(database: duckdb.DuckDBPyConnection, lake: Path,
          loaded: dict[str, Signature], present: dict[str, Signature | None]) -> dict[str, Signature]:
    """Bring each table in line with its files, touching only the ones that changed."""
    out: dict[str, Signature] = {}
    for table in TABLES:
        now, before = present[table], loaded.get(table)
        kind = "view" if table in STREAMED else "table"
        if now is None:
            if before is not None:
                database.execute(f"drop {kind} if exists {table}")
            continue
        out[table] = now
        if now == before:
            continue
        if table in STREAMED:
            # A view resolves its glob when queried, so new files are seen
            # without recreating it; it only needs to exist.
            if before is None:
                database.execute(f"create or replace view {table} as select * from {_source(lake, table)}")
        else:
            _load(database, lake, table, now)
    return out


def _current(lake: Path) -> _Lake:
    """This lake's database, brought in line with its files if due. Call holding `_lock`."""
    key = str(lake)
    state = _databases.get(key)
    if state is None:
        state = _databases[key] = _Lake()
    now = time.monotonic()
    written = lake_store.generation()
    if written != state.generation or now - state.checked_at >= RECHECK_S:
        present = {table: _signature(lake / table) for table in TABLES}
        loaded = _sync(state.database, lake, state.loaded, present)
        if loaded != state.loaded:
            state.version += 1
        state.loaded = loaded
        state.generation, state.checked_at = written, now
    _databases.move_to_end(key)
    while len(_databases) > MAX_LAKES:
        _, evicted = _databases.popitem(last=False)
        evicted.database.close()
    return state


def lake_key(lake: Path | None = None) -> tuple[str, int]:
    """
    (lake path, version): the key for anything cached from the lake. It changes
    when the lake's files do, whichever process wrote them, so a cache keyed by
    it needs no clearing, and a fit that ran across an ingest is stored under
    the old key, where nobody asks for it again.
    """
    lake = (lake or config.LAKE_DIR).resolve()
    with _lock:
        return str(lake), _current(lake).version


def connect(lake: Path | None = None) -> duckdb.DuckDBPyConnection:
    """A cursor on this lake's database, for one caller in one thread."""
    lake = (lake or config.LAKE_DIR).resolve()
    with _lock:
        cursor = _current(lake).database.cursor()
    # TIMESTAMPTZ columns otherwise come back in the machine's local zone
    # (IST here), which is correct but easy to misread as UTC. A setting of the
    # cursor, not the database, so it is made on every one.
    cursor.execute("set TimeZone = 'UTC'")
    return cursor


def has_table(cursor: duckdb.DuckDBPyConnection, name: str) -> bool:
    """
    Whether a table or view of this name exists. A table exists only once it
    has files, so a new lake has none: ask before querying one that may not.
    """
    found = cursor.execute("select count(*) from information_schema.tables where table_name = ?",
                           [name]).fetchone()
    return bool(found and found[0])


# A lake session key (2024_01_R), a session code (FP1) or the live key. Keys are
# put straight into SQL text, so this is the one rule for what may reach it:
# ASCII letters, digits and underscores, nothing else (str.isalnum() would let
# any script's letters and digits through).
_KEY = re.compile(r"[A-Za-z0-9_]+")
_PARTITION = re.compile(r"([0-9]{4})_([0-9]{1,2})_([A-Za-z0-9]+)")


def check_key(value: str) -> str:
    """`value` if it is a safe session key or code; KeyError (a session that is not there) if not."""
    if not isinstance(value, str) or not _KEY.fullmatch(value):
        raise KeyError(value)
    return value


def written(session_key: str) -> int:
    """When a session's row was last written, which is after everything else of it. 0 for one that is not in the lake."""
    match = _PARTITION.fullmatch(str(session_key))
    if match is None:
        return 0
    year, rnd, code = match.groups()
    try:
        return (lake_store.partition_dir("sessions", int(year), int(rnd), code) / FILE_NAME).stat().st_mtime_ns
    except OSError:
        return 0


def partition(session_key: str) -> str:
    """
    The partition filter for one session, so a telemetry read opens one file.

    `2024_01_R` is `year = 2024 and round = 1 and session = 'R'`. Anything that
    is not a lake session key gives no filter rather than a wrong one.
    """
    match = _PARTITION.fullmatch(str(session_key))
    if match is None:
        return ""
    year, rnd, code = match.groups()
    return f" and year = {int(year)} and round = {int(rnd)} and session = '{code}'"
