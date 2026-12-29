"""
Recording Formula 1's own timing feed.

The feed is a SignalR stream at `livetiming.formula1.com`, the same one
MultiViewer reads for timing. FastF1 ships a client for it, which writes to a
file rather than handing messages to the process — that sounds like a
limitation and is closer to a feature: the recording is the source of truth, it
survives a crash of whatever is reading it, and it replays afterwards exactly
as it arrived.

**No F1 TV subscription is needed**, despite what FastF1's client says when it
asks for one. It attaches an F1 TV token by default and prints "this feature
requires an active F1TV Access/Pro/Premium subscription" if it cannot find one.
The timing stream itself does not check: connecting with an empty token returns
the driver list, the heartbeat and everything else, which is what `_no_auth`
below relies on and what the test alongside it records.

FastF1 has a `no_auth=True` flag for this and it does not work in 3.8.3 — it
sets the token factory to `None`, and the SignalR library underneath rejects
that with "access_token_factory is not function". The fix is a factory that
returns an empty string instead of no factory at all, which is why this module
reaches into the library rather than passing the flag.

So live mode here is a recorder and a reader, not a streaming pipeline. The
recorder is this module. The reader is `feed.py`, and it builds the same tables
the lake holds, which is what lets every panel work against a live session
without knowing it is live.

The connection drops after about two hours, which is shorter than some race
weekends' sessions and longer than any single race. `record` reconnects and
appends rather than treating a drop as the end, because a recording with a hole
in it is worth much less than one without.
"""

from __future__ import annotations

import logging
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from racecraft import config

log = logging.getLogger(__name__)

LIVE_DIR = config.DATA_DIR / "live"
# The feed goes quiet between sessions; this is how long to wait before
# deciding the connection is dead rather than the track merely empty.
SILENCE_TIMEOUT_S = 120
RECONNECT_WAIT_S = 5
CONNECT_TIMEOUT_S = 30
# F1's words for a session that is over. "Finished" is not one of them: every part of a qualifying ends with it.
OVER = {"Finalised", "Ends"}


def recording_path(name: str | None = None, when: datetime | None = None) -> Path:
    """Where a recording lives: data/live/<name>.txt, dated if unnamed."""
    if name:
        stem = name
    else:
        moment = when or datetime.now(timezone.utc)
        stem = moment.strftime("%Y-%m-%d_%H%M")
    return LIVE_DIR / f"{stem}.txt"


def _empty_token() -> str:
    """
    A token factory that hands over nothing.

    The timing stream does not check it. FastF1's own `no_auth=True` would be
    the right way to say this and is broken in 3.8.3, because it passes `None`
    where the SignalR library requires something callable.
    """
    return ""


def _client(path: Path, timeout_s: int, subscription: bool = False, until_over: bool = False):
    """FastF1's client for the feed, which appends to a file."""
    import fastf1.livetiming.client as signalr

    if not subscription:
        signalr.get_auth_token = _empty_token
    kind = _until_over(signalr.SignalRClient) if until_over else signalr.SignalRClient
    return kind(filename=str(path), filemode="a", timeout=timeout_s)


def _until_over(client: type) -> type:
    """
    The client, but it stops by itself: when the session is over, or the connection.

    On connecting the feed sends the state of everything. Between two sessions
    that is the end of the last one, and nothing of it may land in the
    recording of the next.
    """
    class UntilOver(client):
        over = closed = False

        def _run(self):
            # When the connection ends before F1's server has answered the greeting, the library does not say so,
            # and FastF1 waits for the answer for ever.
            limit = threading.Timer(CONNECT_TIMEOUT_S, self._on_close)
            limit.daemon = True
            limit.start()
            try:
                super()._run()
            finally:
                limit.cancel()

        def _on_message(self, msg):
            if self.over:
                return
            state = getattr(msg, "result", None)
            status = state.get("SessionStatus") if state else msg[1] if msg[0] == "SessionStatus" else None
            self.over = (status or {}).get("Status") in OVER
            if not (self.over and state):
                super()._on_message(msg)

        def _on_close(self):
            super()._on_close()
            self.closed = self._is_connected = True      # also ends the wait for a connection that never came

        def _supervise(self):
            self._t_last_message = time.time()
            while not (self.over or self.closed) and time.time() - self._t_last_message < self.timeout:
                time.sleep(1)
            self._exit()

    return UntilOver


def watch() -> None:
    """
    Records every session from shortly before its start until it is over, for as long as the app runs (D-042).

    Blocks, so it needs a thread of its own. The file is whole after every
    message, so that thread may end with the app.

    shortcut: recordings stay in data/live, some 3 MB a session; clear out those the lake has when that adds up.
    """
    from racecraft.live import feed

    done, wait = None, 10                                # the window first
    while True:
        time.sleep(wait)
        wait = 300
        try:
            session = feed.current_session(early=timedelta(minutes=20))
            if session is None or session == done:
                continue
            wait = 60
            name = session.session_name.lower().replace(" ", "-")
            path = recording_path(f"{session.starts:%Y-%m-%d}-{name}")          # two weeks of winter testing have the same names
            path.parent.mkdir(parents=True, exist_ok=True)
            client = _client(path, SILENCE_TIMEOUT_S, until_over=True)
            log.info("live timing of %s goes to %s", session.session_name, path)
            client.start()
            if not client.over:
                wait = RECONNECT_WAIT_S                  # dropped, which it does about every two hours
            elif datetime.now(timezone.utc) > session.starts:
                # Nothing recorded: what is over is the session before, and this one starts late.
                done, wait = session if path.stat().st_size else None, 300
        except Exception:
            log.exception("live timing could not be recorded")


def record(path: Path | None = None, timeout_s: int = SILENCE_TIMEOUT_S,
           reconnect: bool = True, subscription: bool = False) -> Path:
    """
    Record the live feed until interrupted. Blocks.

    Appends rather than truncating, so reconnecting after a dropped connection
    continues the same recording instead of starting a second one that would
    have to be stitched back together later.

    `subscription` uses FastF1's F1 TV login instead of an empty token. It is
    off by default because the timing stream does not need it, and turning it on
    means an account and a browser round-trip for data that arrives without one.
    """
    path = path or recording_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    log.info("recording the live feed to %s", path)

    while True:
        client = _client(path, timeout_s, subscription)
        try:
            client.start()
        except KeyboardInterrupt:
            log.info("stopped by hand after %s", _size(path))
            return path
        except Exception:
            log.exception("the feed dropped after %s", _size(path))
        if not reconnect:
            return path
        log.info("reconnecting in %ds", RECONNECT_WAIT_S)
        try:
            time.sleep(RECONNECT_WAIT_S)
        except KeyboardInterrupt:
            return path


def recordings(with_content: bool = False) -> list[Path]:
    """
    Every recording on disk, newest first.

    `with_content` skips empty ones. A recorder started before a session begins
    sits connected and writes nothing, which is correct behaviour and not a
    session: offering it as one gives you something that errors when opened.
    """
    if not LIVE_DIR.is_dir():
        return []
    found = sorted(LIVE_DIR.glob("*.txt"), key=lambda p: p.stat().st_mtime, reverse=True)
    return [p for p in found if p.stat().st_size > 0] if with_content else found


def latest_recording(with_content: bool = True) -> Path | None:
    """The newest recording worth reading. Empty ones are skipped by default."""
    found = recordings(with_content=with_content)
    return found[0] if found else None


def _size(path: Path) -> str:
    if not path.exists():
        return "nothing"
    mb = path.stat().st_size / 1e6
    return f"{mb:.1f} MB" if mb >= 1 else f"{path.stat().st_size / 1e3:.0f} KB"
