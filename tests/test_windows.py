"""
Feature windows, without opening any.

Each feature opens in a window of its own that follows the replay. What is
pinned here: only known features open, one window per feature (asking again
brings it forward), the URL carries where the window starts, and every feature
window closes with the replay.
"""

import re
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi import HTTPException

from racecraft import look
from racecraft.app import main
from racecraft.app.windows import FEATURES, FeatureWindows


class FakeEvent(list):
    def __iadd__(self, handler):
        self.append(handler)
        return self

    def fire(self):
        for handler in list(self):
            handler()


class FakeWindow:
    def __init__(self, title, url, **options):
        self.title, self.url, self.options = title, url, options
        self.destroyed = False
        self.events = type("Events", (), {"closed": FakeEvent()})()

    def destroy(self):
        self.destroyed = True
        self.events.closed.fire()


@pytest.fixture
def made():
    return []


@pytest.fixture
def windows(made):
    def create(title, url, **options):
        window = FakeWindow(title, url, **options)
        made.append(window)
        return window

    forward = []
    manager = FeatureWindows("http://127.0.0.1:5555/", create, bring_forward=forward.append)
    manager.forwarded = forward
    return manager


def test_a_feature_opens_a_window_at_its_own_url(windows, made):
    assert windows.open("strategy", "2024_01_R") == {"feature": "strategy", "opened": True}
    assert len(made) == 1
    url = urlparse(made[0].url)
    assert (url.scheme, url.netloc, url.path) == ("http", "127.0.0.1:5555", "/")
    assert parse_qs(url.query) == {"feature": ["strategy"], "session": ["2024_01_R"]}
    assert made[0].title == "Racecraft · Strategy"


def test_asking_again_brings_the_open_window_forward_instead_of_another(windows, made):
    windows.open("timing", "2024_01_R")
    assert windows.open("timing", "2024_01_R") == {"feature": "timing", "opened": False}
    assert len(made) == 1
    assert windows.forwarded == [made[0]]


def test_a_closed_window_can_be_opened_again(windows, made):
    windows.open("trace", "live")
    made[0].events.closed.fire()                     # the user closed it
    assert windows.open_features == []
    windows.open("trace", "live")
    assert len(made) == 2


@pytest.mark.parametrize("feature", ["", "map", "../timing", "timing?x=1"])
def test_only_known_features_open(windows, made, feature):
    with pytest.raises(ValueError):
        windows.open(feature, "2024_01_R")
    assert made == []


@pytest.mark.parametrize("session", ["", "2024_01_R&x=1", "a b", "../x", "x" * 41])
def test_a_strange_session_code_never_reaches_a_url(windows, made, session):
    with pytest.raises(ValueError):
        windows.open("timing", session)
    assert made == []


def test_every_feature_window_closes_with_the_replay(windows, made):
    for feature in ("timing", "strategy", "stewards"):
        windows.open(feature, "2024_01_R")
    windows.close_all()
    assert all(window.destroyed for window in made)
    assert windows.open_features == []


def test_the_page_and_the_app_agree_on_the_features():
    """web/src/views/index.ts lists the same ids in its menu; a screen missing from either opens nothing."""
    source = (WEB / "views" / "index.ts").read_text(encoding="utf-8")
    menu = source.split("GROUPS", 1)[1].split("];", 1)[0]
    simple = (WEB / "simple" / "features.ts").read_text(encoding="utf-8")
    others = re.findall(r'id: "([a-z]+)".*poppable: true', simple)
    assert len(others) == 13
    shown = re.findall(r'"([a-z]+)"', menu)
    assert shown + [name for name in others if name not in shown] == list(FEATURES)


def test_a_window_has_the_ground_of_the_page_before_the_page_is_there(tmp_path, monkeypatch):
    styles = (WEB / "ui" / "page.css").read_text(encoding="utf-8")
    simple = (WEB / "simple" / "styles.css").read_text(encoding="utf-8")
    monkeypatch.setattr(main.config, "DATA_DIR", tmp_path / "new")
    assert look.look() == "light"                    # nobody has chosen yet
    for name, colours in look.LOOKS.items():
        block, inks = (simple, ("ground", "ink")) if name == "simple" else (styles.split(f'[data-look="{name}"] {{', 1)[1], "gk")
        assert [re.search(rf"--{v}: (#\w+);", block)[1].upper() for v in inks] == list(colours)
        assert look.keep_look(name) == {"ok": True}
        assert look.look() == name
        assert look.page() == ("simple.html" if name == "simple" else "index.html")
        assert colours[0] in main.starting()
    with pytest.raises(HTTPException):
        look.keep_look("../dark")
    look.look_file().write_text("mauve", encoding="utf-8")          # changed by hand
    assert look.page() == "index.html"
    assert "&lt;module&gt;" in main.failed("Error in <module>", tmp_path / "app.log")


WEB = Path(__file__).resolve().parents[1] / "web" / "src"
