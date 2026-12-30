"""
A recording that begins in the middle of a session, or loses its connection in one.

The feed here is F1's own shape, made small: three cars, a stop, laps of a
known length, and a fourth car that does not finish its first one. FastF1
reads it for real; nothing may ask the network.
"""
import json

import fastf1
import pandas as pd
import pytest
import requests

from racecraft.live import feed as feed_module
from racecraft.live import state

ZERO = pd.Timestamp("2026-12-06T13:00:00")           # lights out
PACE = {"1": 90.0, "4": 90.5, "44": 91.0}
CARS = [*PACE, "77"]                                  # the last one stops on lap 1
STOP_AFTER = {"4": 3}                                 # the lap at whose end a car comes in
LAPS = 8


def at(second: float) -> str:
    return (ZERO + pd.Timedelta(seconds=second)).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def clock(seconds: float) -> str:
    return f"{int(seconds // 60)}:{seconds % 60:06.3f}"


def events(race: bool = True) -> list[tuple[float, str, dict]]:
    """Everything the feed says after the start. In practice the counter runs one ahead: it counts laps begun."""
    told = [(0.0, "SessionStatus", {"Status": "Started", "Started": "Started"})]
    for n, pace in PACE.items():
        stint, age = 0, 0
        for lap in range(1, LAPS + 1):
            end = lap * pace
            car = lambda **news: {"Lines": {n: news}}
            told.append((end - 60, "TimingData", car(Sectors={"0": {"Value": "30.000"}})))
            told.append((end - 30, "TimingData", car(Sectors={"1": {"Value": "30.000"}})))
            stops = STOP_AFTER.get(n) == lap
            if stops:
                told.append((end - 5, "TimingData", car(InPit=True)))
            age += 1
            count = {"NumberOfLaps": lap + (not race)}
            garage = stops and not race                    # there the next lap has not begun
            told.append((end, "TimingData", car(**({} if garage else count), Sectors={"2": {"Value": f"{pace - 60:.3f}"}},
                                                LastLapTime={"Value": clock(pace)})))
            told.append((end + 0.5, "TimingAppData", car(Stints={str(stint): {"TotalLaps": age}})))
            if stops:
                stint, age = stint + 1, 0
                told.append((end + 10, "TimingData", car(InPit=False, **(count if garage else {}))))
                told.append((end + 10, "TimingAppData", car(Stints={str(stint): {
                    "Compound": "HARD", "New": "true", "TotalLaps": 0, "StartLaps": 0}})))
    return sorted(told, key=lambda e: e[0])


def recording(joins: list[float], until: float = 1e9, race: bool = True) -> str:
    """The file a recorder writes that connects at each of these seconds and stays until three before the next."""
    text = ""
    for k, join in enumerate(joins):
        leaves = joins[k + 1] - 3 if k + 1 < len(joins) else until
        timing = {n: {"InPit": False, "Line": i + 1} for i, n in enumerate(CARS)}
        tyres = {n: {"GridPos": str(i + 1), "Stints": [{"Compound": "SOFT", "New": "false", "TotalLaps": 2, "StartLaps": 2}]}
                 for i, n in enumerate(CARS)}
        for second, topic, message in events(race):
            if second > join:
                break
            for n, news in message.get("Lines", {}).items():
                if topic == "TimingAppData":
                    for s, stint in news["Stints"].items():
                        if int(s) == len(tyres[n]["Stints"]):
                            tyres[n]["Stints"].append({})
                        now = tyres[n]["Stints"][int(s)]
                        now.update(stint)
                        if s == "0" and "TotalLaps" in stint:
                            now["TotalLaps"] = stint["TotalLaps"] + 2         # the first set had two laps on it
                else:
                    timing[n].update({k: v for k, v in news.items() if k in ("InPit", "NumberOfLaps")})
                    if "LastLapTime" in news and "BestLapTime" not in timing[n]:
                        timing[n]["BestLapTime"] = {"Value": news["LastLapTime"]["Value"], "Lap": news["NumberOfLaps"] - (not race)}
        begun = [{"Utc": at(0), "SessionStatus": "Started"}] if join > 0 else []
        led = [{"Utc": at(90 * k), "Lap": k + 1} for k in range(int(max(0, join) // 90) + 1)]
        done = min(line.get("NumberOfLaps", 0) for n, line in timing.items() if n in PACE)
        for ahead, n in zip(PACE, list(PACE)[1:]):         # half a second a lap from each to the next
            timing[n]["IntervalToPositionAhead"] = {"Value": f"+{(PACE[n] - PACE[ahead]) * done:.3f}"}
        said = {
            "DriverList": {n: {"RacingNumber": n, "Tla": f"D{n}", "FullName": f"Driver {n}", "TeamName": "Team",
                               "TeamColour": "112233", "FirstName": "Driver", "LastName": n, "Reference": n, "Line": i + 1,
                               "BroadcastName": n, "HeadshotUrl": "", "CountryCode": ""} for i, n in enumerate(CARS)},
            "SessionInfo": {"StartDate": "2026-12-06T17:00:00", "EndDate": "2026-12-06T19:00:00", "GmtOffset": "04:00:00",
                            "Name": "Race", "Type": "Race", "Path": "2026/x/"},
            "LapCount": {"CurrentLap": 1, "TotalLaps": LAPS},
            "WeatherData": {"AirTemp": "20", "Humidity": "50", "Pressure": "1000", "Rainfall": "0", "TrackTemp": "30",
                            "WindDirection": "0", "WindSpeed": "1"},
            "SessionData": {"Series": led, "StatusSeries": begun},
            "RaceControlMessages": {"Messages": [{"Utc": at(-300)[:19], "Category": "Other", "Message": "DRIVER'S BRIEFING"}]},
            "TimingAppData": {"Lines": tyres}, "TimingData": {"Lines": timing}}
        text += "".join(str([topic, json.dumps(what), ""]) + "\n" for topic, what in said.items())
        text += str(["Heartbeat", {"Utc": at(join)}, at(join)]) + "\n"
        text += "".join(str([topic, message, at(second)]) + "\n" for second, topic, message in events(race)
                        if join < second <= min(leaves, until))
    return text


@pytest.fixture
def read(tmp_path, monkeypatch):
    """Reads such a file the way the app does, with FastF1 and without a network."""
    def nothing_outside(*_a, **_k):
        raise requests.ConnectionError("a live recording asked the network")

    def event(year, round_number):
        day = pd.Timestamp("2026-12-06")
        return fastf1.events.Event({
            "RoundNumber": round_number, "Country": "X", "Location": "X", "OfficialEventName": "X", "EventName": "Test Grand Prix",
            "EventDate": day, "EventFormat": "conventional" if round_number else "testing", "F1ApiSupport": True,
            **{f"Session{i}": s for i, s in enumerate(("Practice 1", "Practice 2", "Practice 3", "Qualifying", "Race"), 1)},
            **{f"Session{i}Date": day.tz_localize("UTC") for i in range(1, 6)}, **{f"Session{i}DateUtc": day for i in range(1, 6)},
        }, year=year)

    def session(year, round_number, name):
        assert round_number, "FastF1 does not find winter testing by its round: two weeks have round 0"
        return event(year, round_number).get_session(name)

    monkeypatch.setattr(requests.sessions.Session, "request", nothing_outside)
    monkeypatch.setattr(feed_module, "_use_project_cache", lambda: None)
    monkeypatch.setattr(fastf1, "get_session", session)

    def tables(joins, until=1e9, name="Race", round_number=23):
        path = tmp_path / "live.txt"
        path.write_text(recording(joins, until, race=name == "Race"), encoding="utf-8")
        found = feed_module.tables_from_recording(path, feed_module.LiveSession(
            2026, round_number, name, event=None if round_number else event(2026, 0)))
        lights_out = (ZERO.tz_localize("UTC") - found["sessions"]["t0_utc"].iloc[0]).total_seconds()
        laps = found["laps"]
        laps["ends"] = (laps["lap_end_t"] - lights_out).round(1)      # on the race's own clock
        return found, laps.set_index(["driver_number", "lap_number"]).sort_index()
    return tables


def test_the_state_gives_names_grid_and_length_before_anything_has_happened(read):
    found, laps = read([-600.0], until=200)

    people = found["results"].set_index("driver_number")
    assert people.loc[44, "abbreviation"] == "D44"
    assert people["grid_position"].to_dict() == {1: 1, 4: 2, 44: 3, 77: 4}
    assert found["sessions"]["total_laps"].iloc[0] == LAPS
    assert laps.loc[(1, 2), "ends"] == 180.0
    assert laps.loc[(1, 2), ["compound", "tyre_life", "stint"]].tolist() == ["SOFT", 4, 1]
    assert pd.isna(laps.loc[(77, 1), "lap_end_t"]), "it is on lap 1 for good; FastF1 has it cross the line with the leader"
    assert "joined_t" not in found["sessions"]


def test_a_race_joined_late_has_its_earlier_laps_and_goes_on_counting(read):
    found, laps = read([400.0])                       # in lap 5, after the stop at the end of lap 3

    for n, pace in ((1, 90.0), (4, 90.5), (44, 91.0)):
        assert laps.loc[n].index.tolist() == list(range(1, LAPS + 1))
        # The first four are a guess, from when the leader ended each and how far behind each car is.
        assert laps.loc[n, "ends"].tolist() == [round(k * pace, 1) for k in range(1, LAPS + 1)]
    assert laps.loc[1, "tyre_life"].tolist() == [3, 4, 5, 6, 7, 8, 9, 10]
    assert laps.loc[4, "tyre_life"].tolist() == [3, 4, 5, 1, 2, 3, 4, 5]
    assert laps.loc[4, "stint"].tolist() == [1, 1, 1, 2, 2, 2, 2, 2]
    assert laps.loc[4, "laps_in_stint"].tolist() == [1, 2, 3, 1, 2, 3, 4, 5]
    assert laps.loc[4, "compound"].tolist() == ["SOFT"] * 3 + ["HARD"] * 5
    assert laps.loc[4].index[laps.loc[4, "is_pit_in_lap"]].tolist() == [3]
    assert laps.loc[4].index[laps.loc[4, "is_pit_out_lap"]].tolist() == [4]
    assert laps.loc[(1, 1), "lap_time_s"] == 90.0, "the best lap comes with its number"
    assert laps.xs(6, level="lap_number")["position"].to_dict() == {1: 1, 4: 2, 44: 3}
    assert found["sessions"][["start_t", "joined_t"]].iloc[0].tolist() == [-400.0, 0.0], "the start was before the recording"


def test_a_car_in_the_pits_has_not_finished_its_lap(read):
    """BUG-051: FastF1 ends that lap with the way into the pits, and in Melbourne the car led the race during its stop."""
    _, laps = read([-600.0], until=268)               # car 4 came in at 266.5 and crosses the line at 271.5
    assert pd.isna(laps.loc[(4, 3), "lap_end_t"])
    assert laps.loc[4].index[laps.loc[4, "is_pit_in_lap"]].tolist() == [3]
    assert laps.loc[(4, 2), "ends"] == 181.0


def test_a_day_of_winter_testing_is_read_like_a_practice(read):
    _, laps = read([-600.0], name="Practice 1", round_number=0)
    assert laps.loc[(1, 2), "ends"] == 180.0


def test_a_line_that_a_power_cut_tore_does_not_hide_the_rest(tmp_path):
    """The app is started again and goes on writing in the same file, right behind the torn line."""
    before, after = recording([-600.0], until=200), recording([400.0])
    path = tmp_path / "live.txt"
    for torn in (before[:-30], before[:-30] + "\0" * 30):
        path.write_text(torn + after, encoding="utf-8")
        (_, first), (state_now, second) = state.connections(path)
        assert len(first) > 3 and len(second) > 30
        assert "TimingData" in state_now, "only the topic behind the torn line is lost"


def test_a_lost_connection_costs_the_laps_that_ended_in_it_and_no_more(read):
    """FastF1 alone closes the gap by pulling every later lap of the car forward, which makes it the leader."""
    _, laps = read([-600.0, 454.0])                   # lap 5 ends at 450.0, 452.5 and 455.0: car 4's in the hole

    for n, pace in ((1, 90.0), (4, 90.5), (44, 91.0)):
        want = [round(k * pace, 1) for k in range(1, LAPS + 1)]
        got = laps.loc[n, "ends"]
        assert got.index.tolist() == list(range(1, LAPS + 1))
        assert [got.loc[k] for k in got.index if (n, k) != (4, 5)] == [w for k, w in enumerate(want, 1) if (n, k) != (4, 5)]
    assert pd.isna(laps.loc[(4, 5), "lap_end_t"]), "between two that were seen nothing is guessed"
    assert laps.loc[4, "tyre_life"].tolist() == [3, 4, 5, 1, 2, 3, 4, 5]
    assert laps.loc[(1, 6), "lap_start_t"] == laps.loc[(1, 5), "lap_end_t"]
    assert laps.loc[4].index[laps.loc[4, "is_pit_in_lap"]].tolist() == [3]


def test_in_practice_the_counter_counts_laps_begun(read):
    _, laps = read([275.0], name="Practice 1")        # car 4 is in the garage after 3 laps, the others are in lap 4

    assert laps.loc[1].index.tolist() == laps.loc[4].index.tolist() == list(range(1, LAPS + 1))
    assert laps.loc[(1, 4), "ends"] == 360.0
    assert laps.loc[4, "stint"].tolist() == [1, 1, 1, 2, 2, 2, 2, 2]
    assert laps.loc[4, "tyre_life"].tolist() == [3, 4, 5, 1, 2, 3, 4, 5]


def test_a_car_that_is_out_does_not_get_another_lap():
    def cars(**line):
        return {"SessionData": {"StatusSeries": [{"Utc": at(0), "SessionStatus": "Started"}]},
                "TimingData": {"Lines": {"77": {"InPit": True, "NumberOfLaps": 23, **line}}},
                "TimingAppData": {"Lines": {"77": {"Stints": [{"TotalLaps": 23, "StartLaps": 0}]}}}}

    class Live:
        def __init__(self): self.data, self._start_date = {}, ZERO

    stopping, gone = Live(), Live()
    state.give(stopping, cars(), race=True)
    state.give(gone, cars(Retired=True), race=True)
    assert [m["Lines"] for _, m in stopping.data["TimingData"]] == [{"77": {"InPit": False}}, {"77": {"InPit": True}}]
    assert [m["Lines"] for _, m in gone.data["TimingData"]] == [{}, {}]
