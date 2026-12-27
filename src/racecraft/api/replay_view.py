"""
A whole session in one answer, for the interface to replay on its own (D-043).

The interface draws every lap of every driver at once, so it takes everything
that never changes during a replay in one request: the laps, one lap of
telemetry per car, the road with its hills, the corners, the weather, the flags
and what race control said. What moves (positions, a car's last seconds) and
what the models think are requests of their own.

Times count from the start of the race, or of the session where nobody races:
add `t0` for the session time that every other request wants.
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from racecraft.api import penalties, session, telemetry, timing
from racecraft.model import circuit
from racecraft.store.db import connect, has_table

TRACE_POINTS = 212             # one lap of telemetry: a point every 20 to 30 metres
WEATHER_BEFORE_S = 90.0        # race control and the sensors run for an hour before the start
YELLOW_GAP_S = 60.0            # a yellow flag this long after the last one is a new period
LINE_SHIFT_M = 40.0            # the position feed has a car up to 26 m off the line as it crosses it; more is a broken lap
WALKING_KMH = 5                # slower than this a car stands
FAST_KMH = 90                  # no pit lane allows it, and no lap goes far without it
NOT_DRIVING_S = 300.0          # neither that fast nor over the line for this long: the car stopped, or it is in its garage
SHORTEST_RUN_S = 40.0          # less is a slip of the feed: out and in again takes a minute anywhere

_LETTER = {"SOFT": "S", "MEDIUM": "M", "HARD": "H", "INTERMEDIATE": "I", "WET": "W"}
_NEUTRAL = {"4": "sc", "5": "red", "6": "vsc", "7": "vsc"}        # the feed's codes for the whole track


def encoded(data) -> bytes:
    """The answer as JSON. Worked out once: a loaded session never changes, and a live one is a new object each time."""
    if getattr(data, "_replay", None) is None:
        data._replay = json.dumps(of(data), ensure_ascii=False, separators=(",", ":")).encode()
    return data._replay


def of(data) -> dict:
    race = data.session_name in timing.RACE_SESSIONS
    first = data.laps[data.laps["lap_number"] == 1]["lap_start_t"].min() if race and len(data.laps) else None
    t0 = data.t_start if first is None or pd.isna(first) else float(first)
    laps = {int(n): group for n, group in data.laps.groupby("driver_number")}
    drivers = [_driver(data, row, laps.get(int(row["driver_number"])), t0) for row in _people(data)]
    lengths = [d["trace"].pop("length_m") for d in drivers if d["trace"]]
    length = float(np.median(lengths)) if lengths else None
    home = _home(data)
    corners, rotation = _circuit(home, length)
    codes = {d["number"]: d["code"] for d in drivers}
    qualifying = not race and ("Quali" in data.session_name or "Shootout" in data.session_name)
    # Blue flags and sector flags are left out: they repeat a state, and `yellow` has it as periods.
    said = [m for m in penalties.feed(data.race_control, data.drivers, float("inf"), limit=1_000_000)[::-1]
            if m["topic"] != penalties.TOPIC_NOISE]
    return {
        "session_key": data.session_key,
        "session": _session(data.meta),
        "sources": sorted({s["source"] for s in data.sources}),
        "positions": bool(data.position),
        "t0": t0,
        "end": _round(data.t_end - t0, 2),
        "joined": _round(data.meta["joined_t"] - t0, 1) if data.meta.get("joined_t") is not None else None,
        "laps": _int(data.meta.get("total_laps")) or max((len(d["end"]) for d in drivers), default=0),
        "track": {"length_m": _round(length, 0), "rotation_deg": rotation,
                  "x": [p[0] for p in home.outline[:-1]], "y": [p[1] for p in home.outline[:-1]], "z": home.heights},
        "corners": corners,
        "drivers": drivers,
        "parts": _silent_parts(_parts(data.race_control, t0), drivers, _best_by_part(data.session_key)) if qualifying else [],
        "messages": [[_round(m["t"] - t0, 1), m["lap"], m["kind"], m["reason"],
                      [codes.get(int(n), str(n)) for n in m["cars"]], m["flag"], m["message"]] for m in said],
        "weather": _weather(data.weather, t0),
        "yellow": yellow_periods(data.race_control, t0),
        "neutral": neutral_periods(_real_red(data.track_status, data.race_control), t0, data.t_end),
        "grip": _switches(data.race_control, t0, "LOW GRIP CONDITIONS", "NORMAL GRIP CONDITIONS"),
        "overtake": _switches(data.race_control, t0, r"(?:OVERTAKE|DRS) ENABLED", r"(?:OVERTAKE|DRS) DISABLED"),
    }


def _session(meta: dict) -> dict:
    """What the session is called. A live one knows its event but not its number in the season."""
    return {"year": _int(meta.get("year")), "round": _int(meta.get("round")), "event_name": _text(meta.get("event_name")) or "",
            "session_name": _text(meta.get("session_name")) or "", "location": _text(meta.get("location")) or "",
            "date_utc": None if pd.isna(meta.get("date_utc")) else str(meta["date_utc"])}


def _people(data) -> list[dict]:
    """The cars of the session. Three practices came without names or teams: those are read from the session nearest to it."""
    rows = data.drivers.to_dict("records")
    unnamed = [r for r in rows if _text(r["team_name"]) is None or _text(r["full_name"]) is None]
    if unnamed and data.meta.get("date_utc") is not None:
        con = connect()
        if has_table(con, "results"):
            known = con.execute("""select driver_number, abbreviation, full_name, team_name, team_color
                                   from results join sessions using (session_key) where team_name is not null
                                   order by abs(epoch(date_utc) - epoch(?::timestamptz))""", [data.meta["date_utc"]]).df()
            near = known.drop_duplicates("driver_number").set_index("driver_number").to_dict("index")
            for row in unnamed:
                row.update({k: v for k, v in near.get(row["driver_number"], {}).items() if _text(row[k]) is None})
    return rows


def _driver(data, row: dict, laps: pd.DataFrame | None, t0: float) -> dict:
    number = int(row["driver_number"])
    last = 0 if laps is None else int(laps["lap_number"].max())

    def by_lap(name: str, digits: int, minus: float = 0.0) -> list:
        """One column with a place for every lap from the first: a lap the feed lost stays empty instead of moving the rest."""
        out = [None] * last
        for lap, value in zip(laps["lap_number"], laps[name]) if last else ():
            out[int(lap) - 1] = None if pd.isna(value) else _round(float(value) - minus, digits) if digits else int(value)
        return out

    tyres = ["?"] * last
    for lap, compound in zip(laps["lap_number"], laps["compound"]) if last else ():
        tyres[int(lap) - 1] = _LETTER.get(compound, "?")
    return {
        "number": number,
        "code": _text(row["abbreviation"]) or str(number),
        "name": _text(row["full_name"]) or f"Car {number}",
        "team": _text(row["team_name"]) or "",
        "color": _text(row["team_color"]),
        "grid": _int(row["grid_position"]),
        "position": _int(row["position"]),
        "classified": _text(row["classified_position"]),
        "status": _text(row["status"]) or "",
        "start": by_lap("lap_start_t", 2, t0),
        "end": by_lap("lap_end_t", 2, t0),
        "tyre": "".join(tyres),
        "age": by_lap("tyre_life", 0),
        "time": by_lap("lap_time_s", 3),
        "sectors": [list(s) for s in zip(*(by_lap(name, 3) for name in timing.SECTOR_COLUMNS))],
        "place": by_lap("position", 0),
        "pit": [int(n) for n in laps.loc[laps["is_pit_in_lap"].eq(True), "lap_number"]] if last else [],
        "deleted": [int(n) for n in laps.loc[laps["deleted"].eq(True), "lap_number"]] if last else [],
        "runs": None if data.session_name in timing.RACE_SESSIONS else _runs(data, number, laps, t0),
        "stopped": _stopped(data, number, t0),
        "reached_m": _reached(data, number, laps),
        "trace": None if laps is None else _trace(data, number, laps),
    }


def _stopped(data, number: int, t0: float) -> float | None:
    """When the car moved for the last time. For one that never saw the flag, that is when its race was over."""
    if number not in data.car:
        return None
    moving = data.car[number].t[data.car[number].values["speed"] > WALKING_KMH]
    return _round(moving[-1] - t0, 1) if len(moving) else None


def _reached(data, number: int, laps: pd.DataFrame | None) -> int | None:
    """How far the car got on a last lap that it never finished, by its speed."""
    last = None if laps is None else laps.sort_values("lap_number").iloc[-1]
    if last is None or number not in data.car or pd.isna(last["lap_start_t"]) or pd.notna(last["lap_end_t"]):
        return None
    on = data.car[number].t >= last["lap_start_t"]
    return round(float(np.trapezoid(data.car[number].values["speed"][on] / 3.6, data.car[number].t[on])))


def _runs(data, number: int, laps: pd.DataFrame | None, t0: float) -> list[list]:
    """
    [[out, in], ...]: when the car was on the track of a session that is no race. Between them it is in its garage.

    The feed times a car as it leaves the pit lane and as it comes back. It loses some of these times, and it closes the
    lap of a car that stopped out there when the car is brought back. So each stretch between two of them is cut to what
    shows the car driving: its speed, and the moments it crossed the line.
    """
    if laps is None:
        return []
    start, end, left, back = (laps[name].to_numpy(dtype=float) for name in ("lap_start_t", "lap_end_t", "pit_out_t", "pit_in_t"))
    back = back[~(back < start - 0.05)]         # after a red flag the second source counts the stop from an earlier return
    fast = np.empty(0)
    if number in data.car:
        t, speed = data.car[number].t, data.car[number].values["speed"]
        # A speed that never changes is a channel that froze, and before the session the feed sends test values.
        fast = t[1:][(speed[1:] > FAST_KMH) & (np.diff(speed) != 0) & (t[1:] > data.t_start)]
    driving = np.sort(np.concatenate([fast, start, end]))
    times = sorted([(t, True) for t in left if t == t] + [(t, False) for t in back if t == t])       # True: it leaves
    runs = []
    for (a, out), (b, next_out) in zip([(-np.inf, False), *times], [*times, (np.inf, True)]):
        shown = driving if out or not next_out else fast        # in the garage, by the table: only speed can say it is not
        shown = np.concatenate([[a] if out else [], shown[(shown > a) & (shown < b - 5)], [] if next_out else [b]])
        for part in np.split(shown, np.flatnonzero(np.diff(shown) > NOT_DRIVING_S) + 1):
            if len(part) and part[-1] - part[0] > SHORTEST_RUN_S:
                runs.append([part[0], part[-1]])
    if runs and not len(fast) and times and times[-1][1] and data.t_end - runs[-1][1] < NOT_DRIVING_S:
        runs[-1][1] = data.t_end                # live has no speeds: a car that has not come back is still out
    return [[_round(a - t0, 1), _round(b - t0, 1)] for a, b in runs]


def _trace(data, number: int, laps: pd.DataFrame) -> dict | None:
    """The car's fastest lap with usable telemetry, at even steps of distance from line to line."""
    timed = laps[laps["lap_time_s"].notna() & laps["lap_start_t"].notna() & laps["lap_end_t"].notna()]
    flying = timed[~timed["is_pit_in_lap"].eq(True) & ~timed["is_pit_out_lap"].eq(True)]
    for _, row in (flying if len(flying) else timed).sort_values("lap_time_s").iterrows():
        if not telemetry.usable(data, number, row):
            continue
        lap = telemetry.lap(data, number, int(row["lap_number"]))
        at = np.linspace(0, lap["length_m"], TRACE_POINTS)
        nearest = np.clip(np.round(at / lap["step_m"]).astype(int), 0, len(lap["distance"]) - 1)

        def even(name: str) -> np.ndarray:
            values = np.asarray(lap[name], dtype=float)
            known = np.isfinite(values)              # the feed loses a pedal here and there
            return np.interp(at, np.asarray(lap["distance"])[known], values[known])

        t = even("t")
        t[-1] = float(row["lap_end_t"] - row["lap_start_t"])
        return {"lap": lap["lap"], "time": lap["lap_time_s"], "length_m": lap["length_m"],
                "t": [round(v, 2) for v in t.tolist()],
                **{name: [round(v) for v in even(name).tolist()] for name in ("speed", "throttle")},
                "brake": [int(lap["brake"][i]) for i in nearest], "gear": [int(lap["gear"][i]) for i in nearest]}
    return None


def _home(data):
    """The session that draws the circuit: this one, or the nearest in time at the same place. A live session has no
    positions, and two practices came without them."""
    place, con = _text(data.meta.get("location")), connect()
    if len(data.outline) > 2 or place is None or not has_table(con, "sessions"):
        return data
    others = con.execute("""select session_key, location from sessions where session_key <> ?
                            order by abs(epoch(date_utc) - epoch(?::timestamptz))""",
                         [data.session_key, None if pd.isna(data.meta.get("date_utc")) else data.meta["date_utc"]]).fetchall()
    for key, where in others:
        if circuit.canonical_circuit(str(where)) == circuit.canonical_circuit(place) and session.load(key).outline:
            return session.load(key)
    return data


def _circuit(data, length: float | None) -> tuple[list[dict], float]:
    """Corners as shares of the lap, and how far to turn the map. A new session can lack both: then another year's."""
    markers, rotation = data.markers, data.meta.get("circuit_rotation_deg")
    corners = markers[markers["kind"] == "corner"]
    if corners.empty or rotation is None or pd.isna(rotation):
        con = connect()
        if has_table(con, "circuit_markers"):
            home = circuit.canonical_circuit(str(data.meta.get("location")))
            others = con.sql("select session_key, location, circuit_rotation_deg from sessions s "
                             "where exists (select 1 from circuit_markers m where m.session_key = s.session_key "
                             "and m.kind = 'corner') order by date_utc desc").df()
            same = others[others["location"].map(lambda name: circuit.canonical_circuit(str(name)) == home)]
            if len(same):
                rotation = same.iloc[0]["circuit_rotation_deg"]
                corners = con.execute("select number, letter, x, y, distance from circuit_markers where kind = 'corner' "
                                      "and session_key = ? order by distance", [same.iloc[0]["session_key"]]).df()
    out = []
    if len(corners) and len(data.outline) > 2:
        placed = corners[corners["x"].notna() & corners["y"].notna()]
        near = data._nearest_outline_index(placed[["x", "y"]].to_numpy(dtype=float)) / (len(data.outline) - 1)
        # A share counts from the timing line, as the telemetry does. The outline starts where the position feed has a car at
        # that moment, which is a little off; the markers say how much, except where their own reference lap was broken.
        around = length or float(np.hypot(*np.diff(np.asarray(data.outline, dtype=float), axis=0).T).sum()) / 10
        shift = float(np.median(placed["distance"].to_numpy(dtype=float) - near * around))
        near = near + (shift if abs(shift) <= LINE_SHIFT_M else 0.0) / around
        for row, at in zip(placed.to_dict("records"), near):
            out.append({"name": f"{int(row['number'])}{_text(row['letter']) or ''}",
                        "x": _round(row["x"], 0), "y": _round(row["y"], 0), "at": round(float(at) % 1, 4)})
    return sorted(out, key=lambda c: c["at"]), 0.0 if rotation is None or pd.isna(rotation) else float(rotation)


def _weather(weather: pd.DataFrame, t0: float) -> list[list]:
    """[seconds, air, track, humidity, wind m/s, rain], from just before the start."""
    out, track = [], None
    for row in weather.sort_values("t").itertuples() if len(weather) else ():
        if pd.notna(row.track_temp) and row.track_temp > 1:    # a track at 0 degrees is a gap in the sensor
            track = row.track_temp
        if row.t - t0 > -WEATHER_BEFORE_S and track is not None:
            out.append([round(row.t - t0), _round(row.air_temp, 1), _round(track, 1), _round(row.humidity, 0),
                        _round(row.wind_speed, 1), int(row.rainfall is True or row.rainfall == 1)])
    return out


def yellow_periods(race_control: pd.DataFrame, t0: float) -> list[list]:
    """[from, to, lap, sectors]: from the first sector that shows yellow to the last "clear" that follows it."""
    out: list[list] = []
    for row in race_control.sort_values("t").itertuples() if len(race_control) else ():
        t = _round(row.t - t0, 1)
        if t is None or t < 0:
            continue
        if row.flag in ("YELLOW", "DOUBLE YELLOW"):
            sector = [] if pd.isna(row.sector) else [int(row.sector)]
            if not out or t - out[-1][0] > YELLOW_GAP_S:
                out.append([t, t + 5, _int(row.lap), sector])
            else:
                out[-1][3] = sorted({*out[-1][3], *sector})
        elif row.flag == "CLEAR" and out:
            out[-1][1] = t
    return out


def _parts(race_control: pd.DataFrame, t0: float) -> list[float]:
    """
    When each part of a qualifying began. A part is over at its chequered flag, or once race control says that a stopped one
    will not go on, and the next green light opens the next part. After a red flag alone the same part goes on.
    """
    starts, over = [0.0], False
    for row in race_control.sort_values("t").itertuples() if len(race_control) else ():
        text = str(row.message).upper()
        if text.startswith("CHEQUERED FLAG") or "NOT BE RESUMED" in text:
            over = True
        elif over and text.startswith("GREEN LIGHT"):
            starts.append(_round(row.t - t0, 1))
            over = False
    return starts


def _best_by_part(session_key: str) -> dict[int, list]:
    """Each car's best time in the three parts, from the result. None: it was out before that part."""
    con = connect()
    if not has_table(con, "results"):
        return {}
    rows = con.execute("select driver_number, q1_s, q2_s, q3_s from results where session_key = ?", [session_key]).fetchall()
    return {int(number): [_round(v, 3) for v in times] for number, *times in rows}


def _silent_parts(starts: list[float], drivers: list[dict], best: dict[int, list]) -> list[float]:
    """
    Race control can fall silent in a recording (São Paulo 2026). Then the result says where a part ended: after the last lap
    that gave a car its best time in it. The next part began when a car that has a time there left its garage after that.
    """
    starts = list(starts)
    for part in range(len(starts), 3):
        times = {d["number"]: best.get(d["number"], [None] * 3) for d in drivers}
        ended = max((end for d in drivers for end, time in zip(d["end"], d["time"])
                     if time is not None and time == times[d["number"]][part - 1] and end is not None and end > starts[-1]),
                    default=None)
        out = [run[0] for d in drivers for run in d["runs"]
               if ended is not None and times[d["number"]][part] is not None and run[0] > ended]
        if not out:
            break
        starts.append(min(out))
    return starts


def _real_red(track_status: pd.DataFrame, race_control: pd.DataFrame) -> pd.DataFrame:
    """Without the red flags that never were: the second source was read as if "RED FLAG INFRINGEMENT" were one, and
    sessions stored before that was put right still have them."""
    if not len(track_status) or not len(race_control):
        return track_status
    told = race_control.loc[race_control["message"].astype(str).str.contains("RED FLAG INFRINGEMENT", case=False), "t"]
    return track_status[~(track_status["status"].astype(str).eq("5") & track_status["t"].isin(told))]


def neutral_periods(track_status: pd.DataFrame, t0: float, t_end: float) -> list[list]:
    """[from, to, "sc" | "vsc" | "red"]: when nobody could race. A period without an end lasts to the end."""
    out: list[list] = []
    now = None
    for row in track_status.sort_values("t").itertuples() if len(track_status) else ():
        kind, t = _NEUTRAL.get(str(row.status)), _round(row.t - t0, 1)
        if kind != now and now is not None:
            out[-1][1] = t
        if kind is not None and kind != now:
            out.append([t, _round(t_end - t0, 1), kind])
        now = kind
    return [p for p in out if p[1] > 0]


def _switches(race_control: pd.DataFrame, t0: float, on: str, off: str) -> list[list]:
    """[seconds, 1 or 0] each time race control announced it."""
    if not len(race_control):
        return []
    message = race_control["message"].astype(str)
    said = race_control.assign(on=message.str.fullmatch(on))[message.str.fullmatch(f"{on}|{off}")].sort_values("t")
    return [[round(t - t0), int(on)] for t, on in zip(said["t"], said["on"])]


def _round(value, digits: int):
    if value is None or pd.isna(value):
        return None
    return round(float(value), digits) if digits else round(float(value))


def _int(value) -> int | None:
    return None if value is None or pd.isna(value) else int(value)


def _text(value) -> str | None:
    """What the feed wrote, without the ways it says nothing."""
    text = "" if value is None or (not isinstance(value, str) and pd.isna(value)) else str(value).strip()
    return None if text in ("", "None", "None None", "nan") else text
