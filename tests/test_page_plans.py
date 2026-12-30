"""What if does the sums of model/strategy.py and model/simulate.py once more, in the page (web/src/race/plans.ts, D-046).

Both are held against the same answers for two real races, in web/src/race/plans.real.json: the server here, the page in
plans.test.ts. When a change to the model makes this file fail, put the new answers there and make the page follow."""

import json
import re
from pathlib import Path

import numpy as np
import pytest

from racecraft.api import insight
from racecraft.model import simulate
from racecraft.model.strategy import Plan

RACE = Path(__file__).resolve().parents[1] / "web" / "src" / "race"
REAL = json.loads((RACE / "plans.real.json").read_text(encoding="utf-8"))
NAMES = {"S": "SOFT", "M": "MEDIUM", "H": "HARD"}


@pytest.mark.parametrize("race", REAL)
def test_the_model_still_gives_the_answers_the_page_is_held_against(race):
    q = REAL[race]
    wear, slow = ({NAMES[k]: v for k, v in q[part].items()} for part in ("wear", "slow"))
    green = insight._plans(q["laps"], wear, 1, slow, q["pit"])
    # the answers were made from unrounded wear, so the last figure may differ by one
    for name, seconds in q["green"]:
        assert [p["seconds_lost"] for p in green if name in p["orders"]] == [pytest.approx(seconds, abs=0.11)], name
    cars = simulate.Neutralisation.for_circuit(q["cars"], q["laps"], profile=tuple(q["when"]))
    for name, seconds, cheap in q["risky"]:
        plan = Plan(tuple((c.upper(), int(laps)) for c, laps in (stint.split() for stint in name.split(" > "))))
        got = simulate.simulate_plan(plan, wear, q["pit"], cars, compound_offset_s=slow, runs=4000,
                                     rng=np.random.default_rng(1))
        assert got.expected_s == pytest.approx(seconds, abs=0.5), name
        assert got.cheap_stop_share == pytest.approx(cheap, abs=0.03), name


def test_the_page_has_the_numbers_of_the_model():
    page = (RACE / "plans.ts").read_text(encoding="utf-8")
    for name, value in {"CHEAP": simulate.SAFETY_CAR_STOP_DISCOUNT, "OUT": simulate.NEUTRALISATION_LAPS,
                        "READY": simulate.MIN_STINT_BEFORE_OPPORTUNISTIC, "SHORT": insight.MIN_STINT_LAPS}.items():
        assert re.search(rf"\b{name} = {value:g}\b", page), f"{name} is {value:g} in the model"
    answers = (RACE / "answers.ts").read_text(encoding="utf-8")
    assert f"{simulate.NEUTRALISATION_PER_LAP:g} * a.total_laps" in answers
