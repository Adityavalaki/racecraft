"""
Every weekend since the first season Racecraft covers, for choosing a session (D-043).

A weekend carries the sessions this computer has; one that was raced but not
downloaded is there with none, from F1's schedule, so that the interface can say
what is missing. The circuits' shapes are worked out here from one fast lap each
and kept on disk: the app ships no race data, so it cannot ship them either.
"""

from __future__ import annotations

import json
import logging
import math
import threading

import numpy as np
import pandas as pd

from racecraft import config
from racecraft.api.session import MAX_OUTLINE_STEP_FACTOR
from racecraft.ingest.cli import PUBLISH_DELAY
from racecraft.live.feed import _use_project_cache
from racecraft.model.circuit import canonical_circuit
from racecraft.store.db import connect, has_table, partition

log = logging.getLogger(__name__)

OUTLINE_POINTS = 68            # enough for the race shelf, where a circuit is a thumbnail or a drawing in dots
LAPS_TRIED = 12

_lock = threading.Lock()


def weekends() -> dict:
    """The seasons, newest first, each weekend in running order; and the outline of every circuit in them."""
    con = connect()
    if not has_table(con, "sessions"):
        return {"seasons": [], "outlines": {}}
    rows = con.sql("""select year, round, session, event_name, location, total_laps, date_utc, session_key,
                             circuit_rotation_deg from sessions order by year desc, round, date_utc""").df()
    seasons: dict[int, dict[int, dict]] = {}
    for row in rows.itertuples():
        weekend = seasons.setdefault(int(row.year), {}).setdefault(int(row.round), {
            "round": int(row.round), "name": _short(row.event_name), "circuit": canonical_circuit(str(row.location)),
            "date": None, "laps": None, "sessions": []})
        weekend["sessions"].append(row.session)
        weekend["date"] = f"{row.date_utc:%Y-%m-%d}"            # of the race once it is there, as it comes last
        if row.session == "R" and pd.notna(row.total_laps):
            weekend["laps"] = int(row.total_laps)
    for year in range(max(seasons), min(config.DEFAULT_SEASONS) - 1, -1):
        for rnd, missing in _scheduled(year).items():
            seasons.setdefault(year, {}).setdefault(rnd, missing)
    return {"seasons": [{"year": year, "weekends": [seasons[year][rnd] for rnd in sorted(seasons[year])]}
                        for year in sorted(seasons, reverse=True)],
            "outlines": _outlines(con, rows)}


def _scheduled(year: int) -> dict[int, dict]:
    """The weekends of a season whose race has been published, by round. Nothing when F1's schedule cannot be had."""
    try:
        import fastf1

        _use_project_cache()
        schedule = fastf1.get_event_schedule(year, include_testing=False)
        now, out = pd.Timestamp.now(tz="UTC"), {}
        for _, event in schedule.iterrows():
            start = event.get("Session5DateUtc")
            if pd.notna(start) and pd.Timestamp(start).tz_localize("UTC") + PUBLISH_DELAY <= now:
                rnd = int(event["RoundNumber"])
                out[rnd] = {"round": rnd, "name": _short(event["EventName"]), "date": f"{start:%Y-%m-%d}",
                            "circuit": canonical_circuit(str(event["Location"])), "laps": None, "sessions": []}
        return out
    except Exception as error:                   # noqa: BLE001 - offline is normal: then only what is here is listed
        log.info("no schedule for %s: %s", year, error)
        return {}


def _outlines(con, sessions: pd.DataFrame) -> dict[str, list]:
    """Each circuit's shape, from its newest race. A shape is kept until the circuit is raced again."""
    path = config.DATA_DIR / "cache" / "outlines.json"
    with _lock:
        try:
            kept = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            kept = {}
        races = sessions.assign(circuit=sessions["location"].map(lambda name: canonical_circuit(str(name))),
                                race=sessions["session"] == "R")
        out = {}
        for name, group in races.sort_values(["race", "date_utc"], ascending=False).groupby("circuit"):
            keys = group["session_key"].tolist()
            if kept.get(name, {}).get("from") == keys[0]:
                out[name] = kept[name]
                continue
            turn = group["circuit_rotation_deg"].dropna()
            for key in keys[:3]:                 # the newest race can have lost its positions
                points = outline(con, key, float(turn.iloc[0]) if len(turn) else None)
                if points:
                    out[name] = {"from": keys[0], "points": points}
                    break
        if out != kept:
            try:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
            except OSError as error:             # only the head start is lost
                log.warning("could not keep the circuit outlines: %s", error)
    return {name: entry["points"] for name, entry in out.items()}


def outline(con, session_key: str, rotation: float | None) -> list[list[int]] | None:
    """One clean fast lap as points at even distances in a box of 100, turned the way maps of the circuit are."""
    laps = con.execute("""select driver_number, lap_start_t, lap_end_t from laps
                          where session_key = ? and lap_time_s is not null and lap_start_t is not null
                          and not coalesce(is_pit_in_lap, false) and not coalesce(is_pit_out_lap, false)
                          order by lap_time_s limit ?""", [session_key, LAPS_TRIED]).fetchall()
    for driver, start, end in laps:
        # The partition filter opens this session's file alone; see store/db.py.
        points = con.execute(f"""select x, y from pos_data where session_key = ? and driver_number = ?
                                 and t between ? and ? and (x <> 0 or y <> 0){partition(session_key)} order by t""",
                             [session_key, driver, start, end]).fetchnumpy()
        x, y = (np.ma.filled(points[c], np.nan).astype(float) for c in ("x", "y"))
        if len(x) < 100:
            continue
        steps = np.hypot(np.diff(x, append=x[0]), np.diff(y, append=y[0]))        # the last step closes the lap
        if (steps > 0).sum() < 100:                                              # hardly any different places (BUG-023)
            continue
        if steps.max() > MAX_OUTLINE_STEP_FACTOR * np.median(steps[steps > 0]):
            continue
        along = np.concatenate([[0.0], np.cumsum(steps)])
        even = np.linspace(0, along[-1], OUTLINE_POINTS, endpoint=False)
        return _turned(np.interp(even, along, [*x, x[0]]), np.interp(even, along, [*y, y[0]]), rotation)
    return None


def _turned(x: np.ndarray, y: np.ndarray, rotation: float | None) -> list[list[int]]:
    """By `rotation`, or to its widest; upside down, as a screen counts from the top; and sized to a box of 100."""
    best = None
    for degrees in range(0, 180, 3) if rotation is None else [rotation]:
        c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
        px, py = x * c - y * s, -(x * s + y * c)
        wide, high = np.ptp(px), np.ptp(py)
        if best is None or wide / high > best[0]:
            best = (wide / high, px, py, max(wide, high))
    _, px, py, size = best
    centre_x, centre_y = (px.max() + px.min()) / 2, (py.max() + py.min()) / 2
    return [[round((a - centre_x) / size * 100), round((b - centre_y) / size * 100)] for a, b in zip(px, py)]


def _short(event_name) -> str:
    return str(event_name).replace(" Grand Prix", "")
