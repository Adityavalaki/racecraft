"""
What the feed says once, on connecting: the state of everything at that moment.

After that it only sends what changes. The state's lines carry no time, and
FastF1 skips lines without one, so a recording read by FastF1 alone has no
driver names, no lap count, no grid, and goes looking for each on the network.
A recording that begins in the middle of a session is not read at all, and
that is the usual case: somebody opens the app while the race is on.

So the state is put back here, before FastF1 works (`give`) and after it
(`complete`). It holds more than now: the stints so far, every best lap, when
the session started and every flag since. When each car finished each earlier
lap it does not say, only when the leader did and how far behind each car is
now; in a race that makes a fair guess, and elsewhere those laps have no time.

A dropped connection is the same case again, and has to be read as one. FastF1
takes a car's laps to follow each other without a gap, so with one lap lost in
between it pulls all later ones a lap too early, and the car leads the race.
Each connection is therefore read on its own, and `join` puts them together.
"""

from __future__ import annotations

import ast
import json
import re
from datetime import timedelta
from pathlib import Path

import pandas as pd

RACES = ("Race", "Sprint")
# Given to FastF1 as they are. Status and flags come with their history instead, and the timing is left out:
# read as news, it would make a lap out of every car's last lap time.
AS_IT_IS = ("DriverList", "SessionInfo", "LapCount", "WeatherData", "RaceControlMessages")
# Before the end of the lap a car had just finished when the recording began: FastF1 takes the tyres from the last word before it.
LONG_AGO = timedelta(hours=1)
FLAGS = {"AllClear": "1", "Yellow": "2", "SCDeployed": "4", "Red": "5", "VSCDeployed": "6", "VSCEnding": "7"}
YES_OR_NO = ["is_pit_in_lap", "is_pit_out_lap", "deleted", "is_personal_best"]


def connections(path: Path) -> list[tuple[dict, list[str]]]:
    """The recording by connection: the state by topic, empty if there is none, and the lines that came after it."""
    parts: list[tuple[dict, list[str]]] = []
    connecting = False
    with path.open(encoding="utf-8", errors="replace") as lines:
        for line in lines:
            told = line.rstrip().endswith("'']")
            if not parts or told and not connecting:
                parts.append(({}, []))
            connecting = told
            if told:
                try:
                    topic, text, _ = ast.literal_eval(line)
                    parts[-1][0][topic] = json.loads(text)
                except (SyntaxError, ValueError):
                    pass                                     # glued to a line that a power cut tore
            else:
                parts[-1][1].append(line)
    return parts


def _listed(value) -> list:
    """The feed sends a list as a list the first time, and as {"0": …} when it changes."""
    return list(value.values()) if isinstance(value, dict) else value or []


def _lines(state: dict, topic: str) -> dict:
    return state.get(topic, {}).get("Lines", {})


def _seconds(text: str | None) -> float | None:
    """'1:27.335' in seconds."""
    minutes, _, rest = (text or "").rpartition(":")
    return round(60 * int(minutes or 0) + float(rest), 3) if rest else None


def _over(state: dict, race: bool) -> dict[str, tuple[int, int]]:
    """
    By car, how many laps and how many stints were over when the recording began.

    F1 counts the laps finished in a race, and the laps begun anywhere else.
    There, a car in the garage has finished its stint and begins the next one
    as it leaves.
    """
    if not any(e.get("SessionStatus") == "Started" for e in _listed(state.get("SessionData", {}).get("StatusSeries"))):
        return {}
    over = {}
    for n, line in _lines(state, "TimingData").items():
        going = race or line.get("InPit") is not True
        stints = len(_listed(_lines(state, "TimingAppData").get(n, {}).get("Stints")))
        over[n] = (max(0, int(line.get("NumberOfLaps") or 0) - (going and not race)), max(0, stints - going))
    return over


def _stints(state: dict, n: str, done: int) -> list[tuple[dict, int, int]]:
    """A car's stints so far: the tyre, the laps it had before and the laps it did."""
    stints, left = [], done
    for tyre in _listed(_lines(state, "TimingAppData").get(n, {}).get("Stints")):
        used = int(tyre.get("StartLaps") or 0)
        driven = min(left, int(tyre.get("TotalLaps") or 0) - used)
        stints.append((tyre, used, driven))
        left -= driven
    if stints:                                              # the feed counts a tyre's lap a moment after the car's
        stints[-1] = (*stints[-1][:2], stints[-1][2] + left)
    return stints


def _gaps(state: dict) -> dict[str, float]:
    """Seconds behind the leader. The steps from car to car, added up, go on past the cars that are a lap down."""
    gaps, behind = {}, 0.0
    for n, line in sorted(_lines(state, "TimingData").items(), key=lambda q: int(q[1].get("Line") or 99)):
        step = (line.get("IntervalToPositionAhead") or {}).get("Value") or ""
        behind += float(step) if re.fullmatch(r"\+\d+(\.\d+)?", step) else 0.0           # not "1L"
        gaps[n] = behind
    return gaps


def give(livedata, state: dict, race: bool) -> None:
    """Puts the state before everything FastF1 has read from the recording. Its zero is not moved."""
    data, now = livedata.data, timedelta(0)
    for topic in AS_IT_IS:
        # Also when there is nothing: a topic that is missing is looked for on the network.
        data.setdefault(topic, [])
        if topic in state:
            data[topic].insert(0, [now, state[topic]])

    # FastF1 counts a car's laps from when it has left the pits. One that is out there already has.
    over, cars = _over(state, race), _lines(state, "TimingData")
    out = {n for n, line in cars.items() if line.get("InPit") is False
           or race and over and line.get("InPit") and not line.get("Retired")}
    data.setdefault("TimingData", [])[:0] = [
        [now, {"Lines": {n: {"InPit": False} for n in out}}],
        [now, {"Lines": {n: {"InPit": True} for n in out if cars[n].get("InPit")}}]]

    # It counts stints by the stops it has seen, so the one that was running becomes the first. Its age of a tyre is the
    # laps before the stint plus the laps it saw, so the laps it missed go to the ones before.
    tyres = {}
    for n in _lines(state, "TimingAppData"):
        done, stints_over = over.get(n, (0, 0))
        stints = _stints(state, n, done)
        if len(stints) > stints_over:
            tyre, used, driven = stints[-1]
            tyres[n] = {"Stints": {"0": {**tyre, "StartLaps": used + driven}}}
    for _, message in data.setdefault("TimingAppData", []):
        for n, line in (message.get("Lines") or {}).items():
            told = line.get("Stints") if isinstance(line, dict) else None
            if told:
                told = told.items() if isinstance(told, dict) else enumerate(told)
                line["Stints"] = {str(max(0, int(k) - over.get(n, (0, 0))[1])): stint for k, stint in told}
    data["TimingAppData"][:0] = [[-LONG_AGO, {"Lines": tyres}], [now, {"Lines": tyres}]]

    zero = pd.Timestamp(livedata._start_date)
    past = [((pd.Timestamp(e["Utc"]).tz_localize(None) - zero).to_pytimedelta(), e)
            for e in _listed(state.get("SessionData", {}).get("StatusSeries"))]
    data["SessionStatus"] = [[at, {"Status": e["SessionStatus"]}] for at, e in past if "SessionStatus" in e
                             ] + data.get("SessionStatus", [])
    flags = [[at, {"Status": FLAGS[e["TrackStatus"]], "Message": e["TrackStatus"]}] for at, e in past if e.get("TrackStatus") in FLAGS]
    data["TrackStatus"] = (flags or [[now, state.get("TrackStatus", {"Status": "1", "Message": "AllClear"})]]
                           ) + data.get("TrackStatus", [])


def complete(tables: dict[str, pd.DataFrame], state: dict, race: bool) -> None:
    """The grid, and for a recording that began late the laps before it: FastF1 counts from the first lap it sees."""
    timing, app, people = _lines(state, "TimingData"), _lines(state, "TimingAppData"), state.get("DriverList", {})
    if race:
        grid = {int(n): pd.to_numeric(line.get("GridPos"), errors="coerce") for n, line in app.items()}
        tables["results"]["grid_position"] = tables["results"]["driver_number"].map(grid)
    over = {int(n): k for n, k in _over(state, race).items()}
    if not any(done for done, _ in over.values()):
        return

    laps, rows, before = tables["laps"], [], {}
    zero, gaps = tables["sessions"]["t0_utc"].iloc[0], _gaps(state)
    tables["sessions"]["joined_t"] = 0.0
    led = {int(e["Lap"]) - 1: (pd.Timestamp(e["Utc"]) - zero).total_seconds()               # when the leader ended each lap
           for e in _listed(state.get("SessionData", {}).get("Series")) if race and "Lap" in e}
    for n, (done, stints_over) in over.items():
        who, best = people.get(str(n), {}), timing[str(n)].get("BestLapTime") or {}
        stints = _stints(state, str(n), done)
        lap = 0
        for k, (tyre, used, driven) in enumerate(stints):
            last = k == len(stints) - 1
            if last and stints_over < len(stints):
                before[n] = driven
            for i in range(1, driven + 1):
                lap += 1
                row = {
                    "session_key": laps["session_key"].iloc[0], "driver_number": n, "driver": who.get("Tla"),
                    "team": who.get("TeamName"), "lap_number": lap, "stint": k + 1, "compound": tyre.get("Compound"),
                    "tyre_life": used + i, "laps_in_stint": i, "fresh_tyre": tyre.get("New") == "true",
                    "lap_time_s": _seconds(best.get("Value")) if best.get("Lap") == lap else None,
                    "is_personal_best": best.get("Lap") == lap,
                }
                if race:                                    # elsewhere a car can also be pushed back into its garage
                    row |= {"is_pit_in_lap": i == driven and not last, "is_pit_out_lap": i == 1 and k > 0,
                            "guess": led.get(lap, float("nan")) + gaps[str(n)] * lap / done}
                rows.append(row)

    number = laps["driver_number"]
    first = laps["lap_number"] == laps.groupby("driver_number")["lap_number"].transform("min")
    began = first & number.isin(before)                                     # these laps had begun before the recording did
    laps.loc[began, ["lap_start_t", "pit_out_t"]] = float("nan")
    laps.loc[began, "is_pit_out_lap"] = number.isin([n for n, driven in before.items() if not driven and (over[n][1] or not race)])
    laps.loc[laps["stint"] == 1, "laps_in_stint"] += number.map(before).fillna(0)
    laps["lap_number"] += number.map({n: done for n, (done, _) in over.items()}).fillna(0)
    laps["stint"] += number.map({n: stints for n, (_, stints) in over.items()}).fillna(0)
    tables["laps"] = pd.concat([pd.DataFrame(rows), laps], ignore_index=True)[[*laps.columns, *["guess"] * race]]


def join(tables: dict[str, pd.DataFrame], earlier: dict[str, pd.DataFrame]) -> None:
    """The laps an earlier connection saw to their end. The later one knows them too, but not when they ended."""
    car_and_lap = ["driver_number", "lap_number"]
    seen = earlier["laps"].copy()
    moved = earlier["sessions"]["t0_utc"].iloc[0] - tables["sessions"]["t0_utc"].iloc[0]
    clocks = [c for c in seen if c.endswith("_t")]
    seen[clocks] = seen[clocks].astype(float) + moved.total_seconds()
    if "guess" in seen:
        seen["guess"] += moved.total_seconds()
    later = tables["laps"].drop(columns="guess", errors="ignore").set_index(car_and_lap)
    tables["laps"] = later.combine_first(seen.set_index(car_and_lap)).reset_index()
    tables["sessions"]["joined_t"] = moved.total_seconds() if "joined_t" in earlier["sessions"] else float("nan")


def finish(tables: dict[str, pd.DataFrame], race: bool) -> None:
    """Closes the laps that were put together: in order, none unsure of a yes or no, and in a race each with its place."""
    laps = tables["laps"].sort_values(["driver_number", "lap_number"], ignore_index=True)
    for flag in YES_OR_NO:
        laps[flag] = laps[flag].eq(True)
    # FastF1 gives a car without a finished lap one that ends with the leader's.
    laps.loc[laps["fastf1_generated"].eq(True), "lap_end_t"] = float("nan")
    if "guess" in laps:
        seen = laps["lap_end_t"].notna().groupby(laps["driver_number"]).cummax()
        laps["lap_end_t"] = laps["lap_end_t"].fillna(laps.pop("guess").where(~seen))
    follows = laps["lap_number"].shift() == laps["lap_number"] - 1
    laps["lap_start_t"] = laps["lap_start_t"].fillna(laps["lap_end_t"].shift().where(follows))
    if race:
        laps["position"] = laps.groupby("lap_number")["lap_end_t"].rank(method="first")
    tables["laps"] = laps
