"""API tests against a small lake built on the fly, so they need no network and no real data."""


import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from racecraft import config
from racecraft.api import pit_view
from racecraft.api import session as session_store
from racecraft.api.app import app
from racecraft.model import strategy
from racecraft.store import db, lake

KEY = "2024_01_R"
LAP = 90.0
START = 1000.0


def _laps() -> pd.DataFrame:
    rows = []
    for number, driver, offset in ((1, "LEA", 0.0), (44, "SEC", 6.0)):
        for lap in (1, 2, 3):
            end = START + offset + lap * LAP
            rows.append({
                "session_key": KEY, "driver_number": number, "driver": driver, "team": "T",
                "lap_number": lap, "stint": 1, "compound": "HARD", "tyre_life": 4 + lap,
                "laps_in_stint": lap, "fresh_tyre": False, "lap_time_s": LAP,
                "sector1_s": 30.0, "sector2_s": 30.0, "sector3_s": 30.0,
                "lap_start_t": end - LAP, "lap_end_t": end, "pit_in_t": None, "pit_out_t": None,
                "is_pit_in_lap": False, "is_pit_out_lap": False,
                "speed_i1": 250.0, "speed_i2": 260.0, "speed_fl": 280.0, "speed_st": 320.0,
                "position": 1 if number == 1 else 2, "track_status": "1", "is_personal_best": False,
                "deleted": False, "deleted_reason": None, "is_accurate": True, "fastf1_generated": False,
            })
    return pd.DataFrame(rows)


def _telemetry(table: str) -> pd.DataFrame:
    t = np.arange(START, START + 3 * LAP, 0.24)
    frames = []
    for number in (1, 44):
        base = {"session_key": KEY, "driver_number": number, "t": t}
        if table == "pos_data":
            angle = (t - START) / LAP * 2 * np.pi
            base |= {"x": 1000 * np.cos(angle), "y": 1000 * np.sin(angle),
                     "z": np.zeros(len(t)), "status": "OnTrack"}
        else:
            base |= {"rpm": np.full(len(t), 11000.0), "speed": 200 + 50 * np.sin(t), "gear": np.full(len(t), 7.0),
                     "throttle": np.full(len(t), 80.0), "brake": np.zeros(len(t), dtype=bool),
                     "drs": np.zeros(len(t))}
        frames.append(pd.DataFrame(base))
    return pd.concat(frames, ignore_index=True)


@pytest.fixture
def client(tmp_path, monkeypatch):
    laps = _laps()
    tables = {
        "sessions": pd.DataFrame({
            "session_key": [KEY], "event_name": ["Bahrain Grand Prix"], "country": ["Bahrain"],
            "location": ["Sakhir"], "session_name": ["Race"],
            "date_utc": [pd.Timestamp("2024-03-02 15:00", tz="UTC")],
            "t0_utc": [pd.Timestamp("2024-03-02 14:03", tz="UTC")], "start_t": [START],
            "total_laps": [3], "circuit_rotation_deg": [92.0], "fastf1_version": ["test"],
            "ingested_at": [pd.Timestamp.now(tz="UTC")]}),
        "results": pd.DataFrame({
            "session_key": KEY, "driver_number": [1, 44], "abbreviation": ["LEA", "SEC"],
            "full_name": ["A Leader", "B Second"], "team_name": ["Red", "Silver"],
            "team_id": ["red", "silver"], "team_color": ["ff0000", "cccccc"],
            "grid_position": [1, 2], "position": [1, 2], "classified_position": ["1", "2"],
            "status": ["Finished", "Finished"], "points": [25.0, 18.0], "laps": [3, 3],
            "result_time_s": [270.0, 6.0], "q1_s": [None, None], "q2_s": [None, None], "q3_s": [None, None]}),
        "laps": laps,
        "pos_data": _telemetry("pos_data"),
        "car_data": _telemetry("car_data"),
        "track_status": pd.DataFrame({"session_key": [KEY], "t": [0.0], "status": ["1"], "message": ["AllClear"]}),
        "weather": pd.DataFrame({"session_key": [KEY], "t": [0.0], "air_temp": [25.0], "track_temp": [30.0],
                                 "humidity": [40.0], "pressure": [1010.0], "wind_speed": [2.0],
                                 "wind_direction": [180], "rainfall": [False]}),
        "race_control": pd.DataFrame({"session_key": [KEY], "t": [START + 5], "lap": [1], "category": ["Flag"],
                                      "flag": ["GREEN"], "scope": ["Track"], "sector": [None],
                                      "racing_number": [None], "status": [None], "message": ["GREEN LIGHT"]}),
    }
    lake.write_session(tables, 2024, 1, "R", lake=tmp_path)
    monkeypatch.setattr(config, "LAKE_DIR", tmp_path)
    return TestClient(app, base_url="http://127.0.0.1")


def test_sessions_are_listed(client):
    body = client.get("/api/sessions").json()
    assert [s["session_key"] for s in body] == [KEY]
    assert body[0]["event_name"] == "Bahrain Grand Prix"


def test_the_last_session_of_a_weekend_stands_first(client, tmp_path):
    # By the clock, not by name: a live session asks the season's questions about the first one of its season.
    race = db.connect().sql("select * exclude (year, round, session) from sessions").df()
    for code, date in (("FP1", "2024-02-29 11:30"), ("Q", "2024-03-01 16:00")):
        other = race.assign(session_key=f"2024_01_{code}", session_name=code, date_utc=pd.Timestamp(date, tz="UTC"))
        lake.write_session({"sessions": other}, 2024, 1, code, lake=tmp_path)
    assert [s["session"] for s in client.get("/api/sessions").json()] == ["R", "Q", "FP1"]


def test_session_info_carries_drivers_and_track_outline(client):
    body = client.get(f"/api/sessions/{KEY}").json()
    assert body["total_laps"] == 3
    assert {d["abbreviation"] for d in body["drivers"]} == {"LEA", "SEC"}
    assert len(body["outline"]) > 50           # a lap's worth of shape
    assert body["has_position_data"] is True
    assert body["bounds"]["max_x"] == pytest.approx(1000, abs=1)
    # A lake with no sources table: everything in it came through FastF1.
    assert body["sources"] == [{"table_name": "all", "source": "FastF1"}]


def test_state_gives_order_gaps_and_car_positions(client):
    body = client.get(f"/api/sessions/{KEY}/state", params={"t": START + 2 * LAP + 30}).json()
    leader, second = body["drivers"]
    assert leader["abbreviation"] == "LEA"
    assert second["gap_to_leader_s"] == pytest.approx(6.0)
    assert second["laps_down"] == 0            # behind on time, not lapped
    assert body["cars"]["1"]["x"] is not None
    assert body["cars"]["1"]["speed"] is not None
    assert body["track_status"]["status"] == "1"


def test_frames_return_parallel_arrays_for_playback(client):
    body = client.get(f"/api/sessions/{KEY}/frames",
                      params={"start": START, "end": START + 10, "hz": 5}).json()
    assert len(body["t"]) == 51
    assert len(body["drivers"]["1"]["x"]) == 51
    assert all(v is not None for v in body["drivers"]["1"]["x"])


def test_frames_reject_an_unreasonable_window(client):
    assert client.get(f"/api/sessions/{KEY}/frames",
                      params={"start": 0, "end": 5000, "hz": 5}).status_code == 400
    assert client.get(f"/api/sessions/{KEY}/frames",
                      params={"start": 100, "end": 50, "hz": 5}).status_code == 400


def test_lap_chart_has_a_series_per_driver(client):
    body = client.get(f"/api/sessions/{KEY}/laps").json()
    by_code = {d["abbreviation"]: d for d in body["drivers"]}
    assert by_code["LEA"]["gap_to_leader_s"] == [0.0, 0.0, 0.0]
    assert by_code["SEC"]["gap_to_leader_s"] == [6.0, 6.0, 6.0]


def test_unknown_session_is_a_404(client):
    assert client.get("/api/sessions/1999_01_R").status_code == 404


def test_a_session_key_with_sql_in_it_is_refused_not_run(client):
    """
    The key goes straight into a DuckDB query, which can read and write files,
    so anything that is not a plain code must be turned away before it is run.
    """
    sessions_before = client.get("/api/sessions").json()
    attacks = [
        "nope' or '1'='1",
        "x'; create table pwned(a int); select * from sessions where '1'='1",
        "2024_01_R' union select * from sessions --",
        "../../etc/passwd",
    ]
    for key in attacks:
        for suffix in ("", "/laps", "/state?t=1"):
            assert client.get(f"/api/sessions/{key}{suffix}").status_code in (400, 404, 422), key
    # The database is untouched: no table was created, nothing was dropped.
    assert client.get("/api/sessions").json() == sessions_before
    assert client.get(f"/api/sessions/{KEY}").status_code == 200


def test_positions_are_null_past_the_end_of_the_telemetry(client):
    # Rather than extrapolating a car onto the track where no samples exist.
    body = client.get(f"/api/sessions/{KEY}/state", params={"t": START + 3 * LAP + 60}).json()
    assert body["cars"]["1"]["x"] is None
    assert body["drivers"][0]["status"] == "finished"


def test_the_cache_does_not_confuse_two_lakes(client, tmp_path, monkeypatch):
    """A session key names different data in a different lake."""
    from_test_lake = session_store.load(KEY)
    assert from_test_lake.meta["fastf1_version"] == "test"

    other = tmp_path.parent / "other-lake"
    monkeypatch.setattr(config, "LAKE_DIR", other)
    with pytest.raises(KeyError):
        session_store.load(KEY)      # not the cached one from the first lake


def test_a_result_that_comes_later_is_shown_without_a_restart(client, tmp_path):
    """The official one is published hours after the race, when the race may long be open."""
    assert session_store.load(KEY) is session_store.load(KEY)
    con = db.connect()
    tables = {name: con.sql(f"select * exclude (year, round, session) from {name}").df() for name in ("sessions", "results")}
    lake.write_session(tables | {"results": tables["results"].assign(position=[2, 1])}, 2024, 1, "R", lake=tmp_path)
    assert session_store.load(KEY).drivers.set_index("abbreviation")["position"].to_dict() == {"LEA": 2, "SEC": 1}


def test_an_empty_lake_is_a_404_not_a_server_error(client, tmp_path, monkeypatch):
    monkeypatch.setattr(config, "LAKE_DIR", tmp_path.parent / "nothing-here")
    assert client.get(f"/api/sessions/{KEY}").status_code == 404


def test_a_new_install_lists_no_sessions_rather_than_failing(tmp_path, monkeypatch):
    """The first page a new user sees asks for this before anything is synced."""
    empty = tmp_path / "fresh-lake"
    empty.mkdir()
    monkeypatch.setattr(config, "LAKE_DIR", empty)
    response = TestClient(app, base_url="http://127.0.0.1").get("/api/sessions")
    assert response.status_code == 200
    assert response.json() == []


class TestPositionSmoothing:
    """
    The feed's timestamps jitter while its positions are smooth, so sampling
    an even grid straight off them makes a car leap. Smoothing the mapping from
    time to distance fixes the motion without moving the car off its own line.
    """

    def _channel(self, jitter=0.0):
        from racecraft.api.session import Channel
        # A car circling at a genuinely constant speed. The positions come from
        # the true times; the timestamps reported alongside them are what
        # carries the noise, which is the shape of the real problem: the car
        # moves smoothly, the feed just mislabels when each sample was taken.
        true_time = np.arange(0, 400) * 0.24
        angle = true_time / 20 * 2 * np.pi
        reported = true_time
        if jitter:
            rng = np.random.default_rng(0)
            reported = np.maximum.accumulate(true_time + rng.normal(0, jitter, len(true_time)))
        return Channel(t=reported, values={"x": 1000 * np.cos(angle), "y": 1000 * np.sin(angle)})

    def _speeds(self, channel, smooth):
        from racecraft.api.session import _smooth_positions
        times = np.arange(5.0, 40.0, 0.1)
        if smooth:
            x, y = _smooth_positions(channel, times, smooth)
        else:
            sampled = channel.at(times)
            x, y = sampled["x"], sampled["y"]
        x = np.array([v for v in x], dtype=float)
        y = np.array([v for v in y], dtype=float)
        return np.hypot(np.diff(x), np.diff(y))

    def test_jittery_timestamps_make_a_steady_car_look_erratic(self):
        steady = self._speeds(self._channel(), smooth=0)
        jittery = self._speeds(self._channel(jitter=0.08), smooth=0)
        assert jittery.std() > steady.std() * 3

    def test_smoothing_steadies_it_again(self):
        jittery = self._speeds(self._channel(jitter=0.08), smooth=0)
        smoothed = self._speeds(self._channel(jitter=0.08), smooth=0.5)
        assert smoothed.std() < jittery.std() / 2

    def test_the_car_stays_on_its_own_path(self):
        from racecraft.api.session import _smooth_positions
        channel = self._channel(jitter=0.08)
        times = np.arange(5.0, 40.0, 0.1)
        x, y = _smooth_positions(channel, times, 0.5)
        radius = np.hypot(np.array(x, dtype=float), np.array(y, dtype=float))
        assert np.allclose(radius, 1000, atol=5)      # never leaves the circle it drove

    def test_a_car_never_goes_backwards(self):
        from racecraft.api.session import _smooth_positions
        channel = self._channel(jitter=0.15)
        times = np.arange(5.0, 40.0, 0.1)
        x, y = _smooth_positions(channel, times, 0.5)
        angle = np.unwrap(np.arctan2(np.array(y, dtype=float), np.array(x, dtype=float)))
        assert (np.diff(angle) >= -1e-9).all()

    def test_positions_past_the_end_of_the_feed_are_still_null(self):
        from racecraft.api.session import _smooth_positions
        x, _ = _smooth_positions(self._channel(), np.array([500.0]), 0.5)
        assert x == [None]

    def test_a_car_is_not_drawn_inside_a_gap_in_its_positions(self):
        """In the garage the feed has no position; the car must not slide across the map meanwhile."""
        from racecraft.api.session import Channel, _smooth_positions
        whole = self._channel()
        keep = (whole.t < 20) | (whole.t > 60)
        channel = Channel(t=whole.t[keep], values={k: v[keep] for k, v in whole.values.items()})
        x, _ = _smooth_positions(channel, np.array([10.0, 21.0, 40.0, 59.0, 70.0]), 0.5)
        assert x[0] is not None and x[-1] is not None
        assert x[1:4] == [None, None, None]


def test_the_feeds_no_position_is_dropped_not_drawn_at_the_origin():
    """(0, 0) is "no position" in the feed, marked OnTrack all the same; see 2026 Round 17 FP1."""
    import duckdb

    from racecraft.api.session import SessionData

    con = duckdb.connect()
    con.sql("""create table pos_data as select * from (values
        ('2026_17_FP1', 3, 1.0, -5667.0, 571.0, 2026, 17, 'FP1'),
        ('2026_17_FP1', 3, 2.0, 0.0, 0.0, 2026, 17, 'FP1'),
        ('2026_17_FP1', 3, 3.0, -5600.0, 560.0, 2026, 17, 'FP1'),
        ('2026_17_FP1', 4, 1.0, 0.0, 0.0, 2026, 17, 'FP1'),
        ('2026_17_FP1', 5, 1.0, 0.0, 120.0, 2026, 17, 'FP1')
    ) t(session_key, driver_number, t, x, y, year, round, session)""")
    data = SessionData.__new__(SessionData)
    data.session_key = "2026_17_FP1"
    channels = data._load_channels(con, "pos_data", ["x", "y"])
    assert list(channels[3].t) == [1.0, 3.0]
    assert 4 not in channels                                    # nothing but "no position"
    assert list(channels[5].values["x"]) == [0.0]               # on an axis is still a place


def test_a_throttle_of_104_is_no_reading_and_leaves_the_rest_of_the_car(monkeypatch):
    """BUG-007: the lake still holds the feed's 104 for sessions imported through OpenF1."""
    import duckdb

    from racecraft.api.session import SessionData

    con = duckdb.connect()
    con.sql("""create table car_data as select * from (values
        ('2026_15_R', 12, 1.0, 310.0, 100.0, false, 2026, 15, 'R'),
        ('2026_15_R', 12, 2.0, 296.0, 104.0, true, 2026, 15, 'R')
    ) t(session_key, driver_number, t, speed, throttle, brake, year, round, session)""")
    data = SessionData.__new__(SessionData)
    data.session_key = "2026_15_R"
    car = data._load_channels(con, "car_data", ["speed", "throttle", "brake"])[12]
    assert car.values["throttle"][0] == 100.0                   # flat out is a reading
    assert np.isnan(car.values["throttle"][1])
    assert car.values["speed"][1] == 296.0                      # the car is still moving


def test_state_says_the_pedals_are_unknown_rather_than_on(client):
    """BUG-007: with no throttle reading the brake channel is stuck on, which read as braking."""
    from racecraft.api.app import _load

    car = next(iter(_load(KEY).car.values()))
    throttle, brake = car.values["throttle"], car.values["brake"]
    car.values["throttle"], car.values["brake"] = np.full(len(car.t), np.nan), np.ones(len(car.t))
    try:
        cars = client.get(f"/api/sessions/{KEY}/state", params={"t": START + 5}).json()["cars"]
    finally:
        car.values["throttle"], car.values["brake"] = throttle, brake
    assert any(c["throttle"] is None and c["brake"] is None and c["speed"] is not None for c in cars.values())


def test_frames_can_be_served_raw(client):
    smoothed = client.get(f"/api/sessions/{KEY}/frames",
                          params={"start": START, "end": START + 10, "hz": 10}).json()
    raw = client.get(f"/api/sessions/{KEY}/frames",
                     params={"start": START, "end": START + 10, "hz": 10, "smooth": 0}).json()
    assert len(smoothed["t"]) == len(raw["t"]) == 101
    # This fixture's timestamps are perfectly regular, so there is no jitter to
    # remove: smoothing should leave the car essentially where it was.
    assert np.allclose(smoothed["drivers"]["1"]["x"], raw["drivers"]["1"]["x"], atol=2.0)


def test_the_page_is_never_cached_so_a_rebuild_is_not_invisible(client, tmp_path, monkeypatch):
    """
    Asset filenames carry a content hash, so a rebuild changes them — but the
    browser only learns that by re-reading index.html, which names them. Cached,
    it keeps requesting the bundle it already has and a rebuild silently does
    nothing, which is exactly how a fix can look like it did not work.
    """
    from racecraft.api import app as app_module

    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html></html>", encoding="utf-8")
    monkeypatch.setattr(app_module, "WEB_DIST", dist)

    response = client.get("/")
    if response.status_code == 404:
        pytest.skip("interface not built in this checkout; nothing is mounted to serve")
    assert "no-store" in response.headers.get("cache-control", "")


def test_every_request_of_the_page_has_an_answer():
    import re
    from pathlib import Path

    from racecraft.api.app import app as api

    text = (Path(__file__).resolve().parents[1] / "web" / "src" / "api.ts").read_text(encoding="utf-8")
    paths = {re.sub(r"\$\{[^}]*(\}|$)", lambda m: "x" if m[1] else "", p).split("?")[0] for p in re.findall(r"[`\"](/api/[^`\"\s]*)", text)}
    assert len(paths) > 15
    known = [route.path_regex for route in api.routes if hasattr(route, "path_regex")]
    assert [p for p in sorted(paths) if not any(k.fullmatch(p) for k in known)] == []


def test_requests_arriving_together_load_a_session_once(monkeypatch, tmp_path):
    """Opening a session fires several requests at once; only one may load it."""
    import threading
    import time

    loads = []

    def slow(session_key):
        loads.append(session_key)
        time.sleep(0.2)
        return object()

    monkeypatch.setattr(config, "LAKE_DIR", tmp_path)
    monkeypatch.setattr(session_store, "SessionData", slow)
    got = []
    threads = [threading.Thread(target=lambda: got.append(session_store.load("2024_01_R"))) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(5)
    assert loads == ["2024_01_R"]
    assert len(got) == 4 and all(g is got[0] for g in got)


def test_a_session_without_names_takes_them_from_the_nearest_one_that_has_them(client):
    data = session_store.load(KEY)
    nameless = data.drivers.assign(full_name="None None", team_name=None, team_color=None)
    named = session_store._with_names(nameless, data.meta["date_utc"], db.connect())
    columns = ["driver_number", "abbreviation", "full_name", "team_name", "team_color"]
    assert named[columns].values.tolist() == data.drivers[columns].values.tolist()


def test_a_race_that_came_without_a_grid_starts_in_the_order_of_its_qualifying(client, tmp_path):
    cars = db.connect().sql("select * exclude (year, round, session) from results").df().assign(grid_position=None)
    lake.write_session({"results": cars}, 2024, 1, "R", lake=tmp_path)
    assert session_store.SessionData(KEY).drivers["grid_position"].isna().all()               # nor is there a qualifying
    lake.write_session({"results": cars.assign(session_key="2024_01_Q", position=[2, 1])}, 2024, 1, "Q", lake=tmp_path)
    assert list(session_store.SessionData(KEY).drivers["grid_position"]) == [2, 1]


def test_a_red_flag_infringement_is_no_red_flag():
    status = pd.DataFrame([(100, "5"), (160, "1"), (300, "5"), (900, "1")], columns=["t", "status"])
    said = pd.DataFrame([(100, "RED FLAG"), (300, "INCIDENT INVOLVING CAR 25 (HER) NOTED - RED FLAG INFRINGEMENT (12:42:08)")],
                        columns=["t", "message"])
    assert list(session_store._real_red(status, said)["t"]) == [100, 160, 900]


def test_a_car_that_ran_wet_tyres_need_not_use_two_dry_compounds():
    laps = pd.DataFrame({"driver_number": [1, 1, 1, 4, 4, 4], "lap_end_t": [100.0, 200.0, 300.0, 100.0, 200.0, None],
                         "compound": ["INTERMEDIATE", "SOFT", "HARD", "SOFT", "SOFT", "HARD"]})
    used = pit_view._compounds_run(laps, 250)
    assert used == {1: {"INTERMEDIATE", "SOFT"}, 4: {"SOFT"}}                       # and nothing from after that second
    wear = {"SOFT": 0.06, "MEDIUM": 0.06}
    after_rain, all_dry = (strategy.stop_window(71, 58, "SOFT", 9, wear, 21.6, used=used[n]) for n in (1, 4))
    assert after_rain.no_stop and not all_dry.no_stop


def test_the_map_is_there_although_positions_stop_before_the_fastest_laps(client):
    """BUG-021: Monaco 2026 lost its positions after six minutes, and with them its map."""
    data = session_store.load(KEY)
    half = {n: session_store.Channel(c.t[c.t < START + 110], {k: v[c.t < START + 110] for k, v in c.values.items()})
            for n, c in data.position.items()}
    data.position, data.laps = half, pd.concat([data.laps] + [
        data.laps[data.laps["lap_number"] == 3].assign(lap_number=3 + i, lap_time_s=80.0 - i, lap_end_t=START + 360 + i)
        for i in range(1, 9)])
    assert len(data._build_outline()) == 601


def test_positions_the_feed_held_still_are_dropped_and_real_ones_stay():
    """BUG-023: from lap 15 of Budapest 2026 every car was only ever at the same 26 places."""
    t = np.arange(0, 180, 0.25)
    driven = 600.0 * t                                                        # 60 m/s, in tenths of a metre
    held = np.where(t < 90, driven, np.floor(driven / 1600) * 1600)          # after 90 s it stands for 2.7 s and jumps 160 m
    parked = np.full(len(t), 500.0)
    cars = np.repeat([1, 4, 44], len(t))
    gone = session_store._frozen(cars, np.tile(t, 3), np.concatenate([driven, held, parked]), np.zeros(3 * len(t)))
    assert not gone[cars == 1].any() and not gone[cars == 44].any()
    assert gone[cars == 4].tolist() == (t >= 90).tolist()


def test_there_is_a_plan_from_the_grid_on_with_the_tyres_the_car_is_on(client, monkeypatch):
    from racecraft.api import insight

    monkeypatch.setattr(insight, "for_session", lambda key: {
        "is_race": True, "total_laps": 40, "degradation_used": {"HARD": 0.03, "MEDIUM": 0.06},
        "compound_offset_s": {"HARD": 0.4, "MEDIUM": 0.0}, "pit_loss": {"seconds": 21.0, "spread_s": 1.0}})
    cars = client.get(f"/api/sessions/{KEY}/pit-windows?t={START + 10}").json()["cars"]
    assert [(c["compound"], c["age"], c["laps_completed"]) for c in cars] == [("HARD", 4, 0), ("HARD", 4, 0)]
    assert cars[0]["window"]["costs"][0][0] == 0 and cars[0]["window"]["next_compound"] == "MEDIUM"

    data = session_store.load(KEY)
    laps, first = data.laps, data.laps["lap_number"].eq(1)
    data.laps = laps.assign(is_pit_in_lap=first, compound=laps["compound"].where(first, "MEDIUM"),
                            tyre_life=laps["tyre_life"].where(first, laps["lap_number"] - 1))

    def on():
        cars = pit_view.for_session(KEY, START + LAP + 1)["cars"]       # the leader has stopped, the second is on lap 1 still
        return [(c["laps_completed"], c["compound"], c["age"], c["window"] is not None) for c in cars]
    assert on() == [(1, "MEDIUM", 0, True), (0, "HARD", 4, True)]
    known = data.laps
    data.laps = known.assign(tyre_life=float("nan"))
    assert on() == [(1, "MEDIUM", 1, True), (0, "HARD", 0, True)]
    data.laps = known[first]                                            # live: nobody knows the new set yet
    assert on()[0] == (1, None, 5, False)
