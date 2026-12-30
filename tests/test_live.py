"""
Live mode, tested without a live session.

There is no feed to connect to outside a race weekend, so what can be checked
offline is checked properly: the recording format parses, a dropped connection
appends rather than starting again, the reader caches instead of re-parsing on
every request, and a half-written recording reads as "not ready" rather than as
a crash — which is the normal state for the first minutes of any session.

What cannot be checked here is the connection itself. That waits for Friday
practice, which is what practice is for.
"""

import time
from datetime import datetime, timedelta, timezone

import pandas as pd
import pytest

from racecraft import config
from racecraft.live import feed as feed_module
from racecraft.live import recorder

# A recording is one Python-repr list per line: category, message, timestamp.
# This is what SignalRClient writes and what FastF1's parser reads back.
RECORDING = "\n".join([
    "['TrackStatus', {'Status': '1', 'Message': 'AllClear'}, '2026-09-26T13:00:00.000Z']",
    "['LapCount', {'CurrentLap': 1, 'TotalLaps': 51}, '2026-09-26T13:02:10.000Z']",
    "['WeatherData', {'AirTemp': '27.4', 'TrackTemp': '41.1', 'Rainfall': '0'}, "
    "'2026-09-26T13:02:30.000Z']",
    "['TrackStatus', {'Status': '4', 'Message': 'SCDeployed'}, '2026-09-26T13:20:00.000Z']",
]) + "\n"


@pytest.fixture
def live_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.setattr(recorder, "LIVE_DIR", tmp_path / "live")
    return tmp_path / "live"


def test_a_recording_is_named_for_when_it_started(live_dir):
    when = datetime(2026, 9, 26, 13, 5, tzinfo=timezone.utc)
    assert recorder.recording_path(when=when).name == "2026-09-26_1305.txt"
    assert recorder.recording_path("baku").name == "baku.txt"


def test_recordings_are_listed_newest_first(live_dir):
    live_dir.mkdir(parents=True)
    for index, name in enumerate(("first", "second", "third")):
        path = live_dir / f"{name}.txt"
        path.write_text(RECORDING, encoding="utf-8")
        import os
        os.utime(path, (1_700_000_000 + index * 60, 1_700_000_000 + index * 60))

    assert [p.stem for p in recorder.recordings()] == ["third", "second", "first"]
    assert recorder.latest_recording().stem == "third"


def test_no_recordings_is_not_an_error(live_dir):
    assert recorder.recordings() == []
    assert recorder.latest_recording() is None


def test_the_recorder_appends_so_a_dropped_feed_does_not_start_a_second_file(live_dir, monkeypatch):
    """
    The feed drops after about two hours. Truncating on reconnect would leave
    two half recordings to stitch together afterwards, and a hole between them.
    """
    seen = {}

    class FakeClient:
        def __init__(self, filename, filemode, timeout):
            seen["filemode"] = filemode
            seen["filename"] = filename

        def start(self):
            raise KeyboardInterrupt

    monkeypatch.setattr("fastf1.livetiming.client.SignalRClient", FakeClient)
    path = recorder.record(live_dir / "baku.txt", reconnect=False)

    assert seen["filemode"] == "a"
    assert path.name == "baku.txt"
    assert path.parent.is_dir()          # created rather than assumed


def test_the_recording_format_parses(live_dir):
    """
    FastF1's parser reads back exactly what its client writes. If either side
    changes shape this is where it shows, rather than halfway through a race.
    """
    from fastf1.livetiming.data import LiveTimingData

    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text(RECORDING, encoding="utf-8")

    parsed = LiveTimingData(str(path))
    parsed.load()

    assert parsed.has("TrackStatus")
    assert parsed.has("WeatherData")
    assert parsed.errorcount == 0, "a line the parser could not read"

    status = parsed.get("TrackStatus")
    assert [entry[1]["Status"] for entry in status] == ["1", "4"]
    # Times come back relative to the first message, which is what the session
    # clock expects: everything in the lake is seconds since session t0.
    assert status[0][0].total_seconds() == 0
    assert status[1][0].total_seconds() == pytest.approx(20 * 60)


def test_a_recording_is_parsed_with_the_cache_off_and_handed_to_the_lake_shapes(live_dir, monkeypatch):
    """BUG-020: a stray early return, left by a merge, used a name before its import, so every live
    read raised; and the load before it ran with FastF1's cache on, which serves a stale parse."""
    import fastf1
    import fastf1.livetiming.data
    from racecraft.ingest import fastf1_source

    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text(RECORDING, encoding="utf-8")
    calls = []

    class FakeSession:
        def load(self, **kwargs):
            calls.append("load")

    class FakeLive:
        _start_date = pd.Timestamp("2026-09-26 13:00")
        def __init__(self, _path): pass
        def _load_single_file(self, lines, **_): calls.append(len(lines))

    class Off:
        def __enter__(self): calls.append("cache off")
        def __exit__(self, *exc): calls.append("cache on")

    monkeypatch.setattr(feed_module, "_use_project_cache", lambda: None)
    monkeypatch.setattr(fastf1.livetiming.data, "LiveTimingData", FakeLive)
    monkeypatch.setattr(fastf1, "get_session", lambda *a: FakeSession())
    monkeypatch.setattr(fastf1.Cache, "disabled", staticmethod(lambda: Off()))
    monkeypatch.setattr(feed_module, "live_t0", lambda *a: None)
    sessions = pd.DataFrame({"t0_utc": [pd.Timestamp("2026-09-26 13:00", tz="UTC")]})
    laps = pd.DataFrame({"driver_number": [1], "lap_number": [1], "lap_start_t": [0.0], "lap_end_t": [90.0], "position": [1],
                         "pit_in_t": [float("nan")],
                         "is_pit_in_lap": [False], "is_pit_out_lap": [False], "deleted": [False], "is_personal_best": [True],
                         "fastf1_generated": [False]})
    monkeypatch.setattr(fastf1_source, "extract", lambda ses, key, **kw: {"laps": laps, "sessions": sessions})

    tables = feed_module.tables_from_recording(path, feed_module.LiveSession(2026, 17, "Race"))

    assert tables["laps"]["lap_end_t"].tolist() == [90.0]
    assert tables["sessions"]["newest_t"].iloc[0] == 20 * 60, "the clock goes on to the last message"
    assert calls == [4, "cache off", "load", "cache on"]   # every line, loaded once, with the cache off


def test_an_empty_recording_reads_as_not_ready_rather_than_crashing(live_dir):
    """The first minutes of every session look like this."""
    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text("", encoding="utf-8")
    session = feed_module.LiveSession(2026, 17, "Race")

    with pytest.raises(feed_module.NotRecording):
        feed_module.tables_from_recording(path, session)

    live = feed_module.Feed(path=path, session=session)
    with pytest.raises(feed_module.NotRecording):
        live.tables()
    assert "is the recorder running" in live.status()["error"]


def test_the_reader_caches_instead_of_parsing_on_every_request(live_dir, monkeypatch):
    """
    Parsing a race's recording takes a second or two and the panels poll several
    times a second. Without this the server would spend all its time re-reading
    a file that changes once a lap.
    """
    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text(RECORDING, encoding="utf-8")

    parses = {"count": 0}

    def fake_parse(_path, _session, telemetry=False):
        parses["count"] += 1
        return {"laps": pd.DataFrame({"lap_number": [1, 2, 3]})}

    monkeypatch.setattr(feed_module, "tables_from_recording", fake_parse)
    live = feed_module.Feed(path=path, session=feed_module.LiveSession(2026, 17, "Race"),
                            interval_s=60.0)

    for _ in range(20):
        assert len(live.tables()["laps"]) == 3
    assert parses["count"] == 1, "re-parsed a recording that had not gone stale"

    live.tables(force=True)
    assert parses["count"] == 2, "force should always re-read"


def test_tables_are_re_read_once_the_recording_has_grown(live_dir, monkeypatch):
    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text(RECORDING, encoding="utf-8")

    parses = {"count": 0}
    monkeypatch.setattr(feed_module, "tables_from_recording",
                        lambda *_a, **_k: (parses.__setitem__("count", parses["count"] + 1),
                                           {"laps": pd.DataFrame({"lap_number": [1]})})[1])
    live = feed_module.Feed(path=path, session=feed_module.LiveSession(2026, 17, "Race"),
                            interval_s=0.0)
    live.tables()
    live.tables()
    assert parses["count"] == 1, "a session that is over is not parsed again and again"
    path.write_text(RECORDING * 2, encoding="utf-8")
    live._read_at = 0.0                         # long ago: a busy computer reads less often
    live.tables()
    assert parses["count"] == 2


def test_a_broken_recording_is_reported_not_raised_as_a_traceback(live_dir, monkeypatch):
    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text(RECORDING, encoding="utf-8")

    def explode(*_args, **_kwargs):
        raise ValueError("half a message")

    monkeypatch.setattr(feed_module, "tables_from_recording", explode)
    live = feed_module.Feed(path=path, session=feed_module.LiveSession(2026, 17, "Race"))

    with pytest.raises(feed_module.NotRecording):
        live.tables()
    assert "half a message" in live.status()["error"]


def test_status_says_enough_to_tell_whether_live_is_working(live_dir, monkeypatch):
    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text(RECORDING, encoding="utf-8")

    monkeypatch.setattr(feed_module, "tables_from_recording",
                        lambda *_a, **_k: {"laps": pd.DataFrame({"lap_number": [1, 2]})})
    live = feed_module.Feed(path=path, session=feed_module.LiveSession(2026, 17, "Race"))
    live.tables()

    status = live.status()
    # The file on disk, not the string that was written: Windows turns each
    # newline into two bytes, and the point here is that status reports what is
    # actually there.
    assert status["bytes"] == path.stat().st_size
    assert status["laps"] == 2
    assert status["session"] == {"year": 2026, "round": 17, "name": "Race"}
    assert status["error"] is None
    assert status["last_read_ago_s"] is not None


def test_the_session_now_is_the_nearest_one_within_the_window(monkeypatch):
    """The schedule decides which session a recording belongs to."""
    schedule = pd.DataFrame([{
        "RoundNumber": 17,
        "Session1": "Practice 1", "Session1DateUtc": pd.Timestamp("2026-09-25 10:30"),
        "Session2": "Qualifying", "Session2DateUtc": pd.Timestamp("2026-09-25 14:00"),
        "Session3": "Race", "Session3DateUtc": pd.Timestamp("2026-09-26 11:00"),
        "Session4": None, "Session4DateUtc": pd.NaT,
        "Session5": None, "Session5DateUtc": pd.NaT,
    }])
    monkeypatch.setattr("fastf1.get_event_schedule", lambda *_a, **_k: schedule)
    monkeypatch.setattr(feed_module, "_use_project_cache", lambda: None)

    during = feed_module.current_session(datetime(2026, 9, 26, 11, 30, tzinfo=timezone.utc))
    assert during is not None and during.session_name == "Race"
    assert during.round_number == 17

    # Between sessions on the Friday, the nearest is qualifying, not the race.
    friday = feed_module.current_session(datetime(2026, 9, 25, 13, 0, tzinfo=timezone.utc))
    assert friday is not None and friday.session_name == "Qualifying"

    # Nothing for days: the schedule should say so rather than guess.
    quiet = feed_module.current_session(datetime(2026, 9, 20, 12, 0, tzinfo=timezone.utc))
    assert quiet is None


def test_a_day_of_winter_testing_counts_from_morning_to_evening(monkeypatch):
    """It has round 0, and F1 lists it as a practice."""
    schedule = pd.DataFrame([{
        "RoundNumber": 0, **{f"Session{n}": f"Practice {n}" for n in (1, 2, 3)}, "Session4": "None", "Session5": "None",
        **{f"Session{n}DateUtc": pd.Timestamp(f"2026-02-1{n} 07:00") for n in (1, 2, 3)},
        "Session4DateUtc": pd.NaT, "Session5DateUtc": pd.NaT,
    }])
    monkeypatch.setattr("fastf1.get_event_schedule",
                        lambda _year, include_testing: schedule if include_testing else schedule[:0])
    monkeypatch.setattr(feed_module, "_use_project_cache", lambda: None)

    def at(day, hour):
        found = feed_module.current_session(datetime(2026, 2, day, hour, tzinfo=timezone.utc), early=timedelta(minutes=20))
        return found and (found.round_number, found.session_name)
    assert [at(11, 6), at(11, 8), at(11, 15), at(12, 9), at(12, 18)] == [
        None, (0, "Practice 1"), (0, "Practice 1"), (0, "Practice 2"), None]


def test_fastf1s_cache_is_opened_once(monkeypatch, tmp_path):
    """Opening it again throws away the one that is there, and the whole app ended when another thread was using it."""
    import fastf1

    opened = []
    monkeypatch.setattr(config, "FASTF1_CACHE_DIR", tmp_path / "cache")
    monkeypatch.setattr(fastf1.Cache, "_CACHE_DIR", None)
    monkeypatch.setattr(fastf1.Cache, "enable_cache", lambda folder: (
        opened.append(folder), setattr(fastf1.Cache, "_CACHE_DIR", folder)))
    for _ in range(3):
        feed_module._use_project_cache()
    assert opened == [str(tmp_path / "cache")]


def test_a_live_session_is_always_the_same_key(monkeypatch):
    """Every panel reads one session key, so live never collides with the lake."""
    assert feed_module.LiveSession(2026, 17, "Race").key == "live"
    assert feed_module.SESSION_KEY == "live"


def test_a_session_further_away_than_the_window_is_ignored(monkeypatch):
    schedule = pd.DataFrame([{
        "RoundNumber": 17,
        "Session1": "Race", "Session1DateUtc": pd.Timestamp("2026-09-26 11:00"),
        "Session2": None, "Session2DateUtc": pd.NaT,
        "Session3": None, "Session3DateUtc": pd.NaT,
        "Session4": None, "Session4DateUtc": pd.NaT,
        "Session5": None, "Session5DateUtc": pd.NaT,
    }])
    monkeypatch.setattr("fastf1.get_event_schedule", lambda *_a, **_k: schedule)
    monkeypatch.setattr(feed_module, "_use_project_cache", lambda: None)

    just_inside = feed_module.current_session(
        datetime(2026, 9, 26, 14, 30, tzinfo=timezone.utc), within=timedelta(hours=4))
    assert just_inside is not None

    just_outside = feed_module.current_session(
        datetime(2026, 9, 26, 16, 30, tzinfo=timezone.utc), within=timedelta(hours=4))
    assert just_outside is None


def test_a_session_counts_from_shortly_before_its_start_when_asked_to(monkeypatch):
    """The app must not record the end of the session before as the beginning of the next."""
    schedule = pd.DataFrame([{
        "RoundNumber": 17,
        "Session1": "Practice 1", "Session1DateUtc": pd.Timestamp("2026-09-25 10:30"),
        **{f"Session{n}": None for n in range(2, 6)}, **{f"Session{n}DateUtc": pd.NaT for n in range(2, 6)},
    }])
    monkeypatch.setattr("fastf1.get_event_schedule", lambda *_a, **_k: schedule)
    monkeypatch.setattr(feed_module, "_use_project_cache", lambda: None)

    def at(hour, minute):
        return feed_module.current_session(datetime(2026, 9, 25, hour, minute, tzinfo=timezone.utc),
                                           early=timedelta(minutes=20))
    assert at(10, 5) is None
    assert at(10, 15).starts == datetime(2026, 9, 25, 10, 30, tzinfo=timezone.utc)
    assert at(12, 0).session_name == "Practice 1", "an app that is opened late still records the rest"


class _Snapshot:
    """What the feed sends on connecting: the state of everything."""
    def __init__(self, status):
        self.result = {"SessionStatus": {"Status": status}, "Heartbeat": {}}


class _Client:
    """FastF1's client without the network."""
    messages: list = []

    def __init__(self, filename, filemode, timeout):
        self.filename, self.filemode, self.timeout = filename, filemode, timeout
        self._is_connected = False

    def start(self):
        for message in self.messages:
            self._on_message(message)
        self._supervise()

    def _on_message(self, message):
        self._t_last_message = 0.0
        with open(self.filename, self.filemode) as out:
            out.write(f"{getattr(message, 'result', message)}\n")

    def _on_close(self):
        pass

    def _exit(self):
        pass


def _recorded(path, monkeypatch, *messages):
    monkeypatch.setattr("fastf1.livetiming.client.SignalRClient", type("Fake", (_Client,), {"messages": messages}))
    path.parent.mkdir(parents=True, exist_ok=True)
    client = recorder._client(path, 120, until_over=True)
    client.start()
    return client, path.read_text() if path.exists() else ""


def test_the_app_stops_recording_when_the_session_is_over(live_dir, monkeypatch):
    """A recording that goes on after the session keeps "live now" on the shelf for hours."""
    client, text = _recorded(
        live_dir / "a.txt", monkeypatch, _Snapshot("Started"),
        ["SessionStatus", {"Status": "Finished"}, "2026-09-26T13:00:00Z"],         # a part of qualifying ended
        ["SessionStatus", {"Status": "Finalised"}, "2026-09-26T13:05:00Z"],
        ["Heartbeat", {}, "2026-09-26T13:05:15Z"])
    assert client.over
    assert "Finished" in text and "Finalised" in text
    assert "Heartbeat', {}, " not in text


def test_nothing_of_the_session_before_lands_in_a_recording(live_dir, monkeypatch):
    client, text = _recorded(live_dir / "b.txt", monkeypatch, _Snapshot("Ends"),
                             ["Heartbeat", {}, "2026-09-26T09:00:00Z"])
    assert client.over and text == ""


def test_a_connection_that_never_comes_is_given_up(live_dir, monkeypatch):
    """FastF1 waits for it for ever, and then nothing more is recorded until the app is started again."""
    class Silent(_Client):
        def _run(self):
            while not self._is_connected:
                time.sleep(0.01)
            raise ConnectionError("not connected")             # as the library does when it is to send something

    monkeypatch.setattr("fastf1.livetiming.client.SignalRClient", Silent)
    monkeypatch.setattr(recorder, "CONNECT_TIMEOUT_S", 0.05)
    with pytest.raises(ConnectionError):
        recorder._client(live_dir / "a.txt", 120, until_over=True)._run()


def test_a_session_that_starts_late_is_recorded_all_the_same(live_dir, monkeypatch):
    """At its scheduled start the feed can still show the end of the session before."""
    told = [[_Snapshot("Finalised")],
            [_Snapshot("Started"), ["SessionStatus", {"Status": "Finalised"}, "2026-09-26T13:05:00Z"]]]
    waits = []

    class Fake(_Client):
        def start(self):
            open(self.filename, self.filemode).close()
            self.messages = told.pop(0)
            super().start()

    def sleep(seconds):
        waits.append(seconds)
        if len(waits) > 4:
            raise KeyboardInterrupt                            # watch() goes on for as long as the app runs

    starts = datetime.now(timezone.utc) - timedelta(minutes=1)
    monkeypatch.setattr("fastf1.livetiming.client.SignalRClient", Fake)
    monkeypatch.setattr(feed_module, "current_session", lambda **_: feed_module.LiveSession(2026, 17, "Race", starts))
    monkeypatch.setattr(recorder.time, "sleep", sleep)
    with pytest.raises(KeyboardInterrupt):
        recorder.watch()
    assert not told and waits == [10, 300, 300, 300, 300], "connected twice, and not again once it had the session"
    assert "Started" in next(live_dir.glob("*.txt")).read_text()


def test_the_clock_of_a_live_session_runs_to_the_last_message(live_dir):
    live_dir.mkdir(parents=True)
    path = live_dir / "c.txt"
    path.write_text(RECORDING + "['Heartbeat', '{}', '']\n", encoding="utf-8")   # a snapshot's line has no time
    assert feed_module._newest(path, pd.Timestamp("2026-09-26 13:00", tz="UTC")) == 20 * 60
    assert feed_module._newest(path, pd.NaT) is None


def test_recording_asks_for_no_subscription_by_default(live_dir, monkeypatch):
    """
    FastF1 attaches an F1 TV token and tells you a subscription is required. The
    timing stream does not check it — connecting with an empty token returns the
    driver list and everything else. FastF1's own `no_auth=True` would say this
    properly and is broken in 3.8.3: it sets the factory to None, and signalrcore
    rejects that with "access_token_factory is not function".

    So the default must replace the factory rather than remove it, and must not
    do so when someone has a subscription and asks to use it.
    """
    import fastf1.livetiming.client as signalr

    original = signalr.get_auth_token
    monkeypatch.setattr(signalr, "get_auth_token", original)

    class FakeClient:
        def __init__(self, **_kwargs):
            pass

        def start(self):
            raise KeyboardInterrupt

    monkeypatch.setattr(signalr, "SignalRClient", FakeClient)

    recorder.record(live_dir / "a.txt", reconnect=False)
    assert signalr.get_auth_token is recorder._empty_token
    assert signalr.get_auth_token() == "", "the factory must be callable and yield a token"

    monkeypatch.setattr(signalr, "get_auth_token", original)
    recorder.record(live_dir / "b.txt", reconnect=False, subscription=True)
    assert signalr.get_auth_token is original, "asking for a subscription must use FastF1's own login"


def test_session_zero_is_read_from_the_recording(live_dir):
    """
    FastF1 derives session time zero from the telemetry stream, and live mode
    does not carry telemetry. Nor can it be recovered from the laps: a live
    recording's LapStartDate comes back entirely null, for the same reason.

    So it is read off the recording, whose first message is the zero every
    session time in it was measured against. Without this, parsing a real
    recording fails outright on the race control messages, which are the one
    table FastF1 stores as absolute datetimes.
    """
    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text(RECORDING, encoding="utf-8")

    assert feed_module.recording_t0(path) == pd.Timestamp("2026-09-26T13:00:00.000")


def test_a_recording_that_starts_with_rubbish_still_finds_its_zero(live_dir):
    """A reconnection can leave a half-written line at the seam."""
    live_dir.mkdir(parents=True)
    path = live_dir / "baku.txt"
    path.write_text("not a message at all\n" + "['Junk'\n" + RECORDING, encoding="utf-8")

    assert feed_module.recording_t0(path) == pd.Timestamp("2026-09-26T13:00:00.000")


def test_no_zero_is_returned_rather_than_guessed(live_dir):
    live_dir.mkdir(parents=True)
    empty = live_dir / "empty.txt"
    empty.write_text("", encoding="utf-8")
    assert feed_module.recording_t0(empty) is None
    assert feed_module.recording_t0(live_dir / "missing.txt") is None


# --------------------------------------------- one clock for laps and race control

STARTED_AFTER_RECORDER = (
    "['Heartbeat', {'Utc': '2026-09-24T08:10:00.000Z'}, '2026-09-24T08:10:00.100Z']\n"
    "['SessionData', {'StatusSeries': {'1': {'Utc': '2026-09-24T08:30:00.000Z', "
    "'SessionStatus': 'Started'}}}, '2026-09-24T08:30:00.200Z']\n"
    "['TrackStatus', {'Status': '1', 'Message': 'AllClear'}, '2026-09-24T08:31:00.000Z']\n"
)
NOT_STARTED_YET = (
    "['Heartbeat', {'Utc': '2026-09-24T08:10:00.000Z'}, '2026-09-24T08:10:00.100Z']\n"
    "['TrackStatus', {'Status': '1', 'Message': 'AllClear'}, '2026-09-24T08:11:00.000Z']\n"
)
APOSTROPHE_FIRST = (
    "['RaceControlMessages', {'Message': \"DRIVER'S BRIEFING\"}, '2026-09-24T08:10:00.000Z']\n"
    "['TrackStatus', {'Status': '1', 'Message': 'AllClear'}, '2026-09-24T08:12:00.000Z']\n"
)


def _fastf1_zero(path):
    from fastf1.livetiming.data import LiveTimingData

    data = LiveTimingData(str(path))
    data.load()
    return data, pd.Timestamp(data._start_date)


@pytest.mark.parametrize("recording", [STARTED_AFTER_RECORDER, NOT_STARTED_YET, APOSTROPHE_FIRST],
                         ids=["started-after-recorder", "not-started-yet", "apostrophe-first"])
def test_race_control_uses_the_zero_fastf1_measured_laps_from(tmp_path, recording):
    """
    Laps are timed by FastF1's parse of the recording; race control must be on
    the same clock or every penalty sits beside the wrong lap in the tower.
    """
    path = tmp_path / "recording.txt"
    path.write_text(recording, encoding="utf-8")
    data, zero = _fastf1_zero(path)
    assert feed_module.live_t0(data, path) == zero


def test_a_recorder_started_early_is_not_the_zero(tmp_path):
    """
    The case the runbook creates: the recorder on at 08:10 for an 08:30 session.
    Using its first message as zero put race control twenty minutes off the laps.
    """
    path = tmp_path / "recording.txt"
    path.write_text(STARTED_AFTER_RECORDER, encoding="utf-8")
    data, _ = _fastf1_zero(path)
    assert feed_module.live_t0(data, path) == pd.Timestamp("2026-09-24T08:30:00")
    assert feed_module.recording_t0(path) == pd.Timestamp("2026-09-24T08:10:00.100")


def test_the_fallback_reads_the_file_the_way_fastf1_does(tmp_path):
    """A line FastF1 cannot parse does not count for its zero, so not for ours either."""
    path = tmp_path / "recording.txt"
    path.write_text(APOSTROPHE_FIRST, encoding="utf-8")
    _, zero = _fastf1_zero(path)
    assert feed_module.recording_t0(path) == zero == pd.Timestamp("2026-09-24T08:12:00")


def test_no_start_date_from_fastf1_falls_back_to_the_file(tmp_path):
    path = tmp_path / "recording.txt"
    path.write_text(NOT_STARTED_YET, encoding="utf-8")

    class Unparsed:
        _start_date = None

    assert feed_module.live_t0(Unparsed(), path) == pd.Timestamp("2026-09-24T08:10:00.100")
