"""
The interface's stylesheet holds together (BUG-006).

A merge once left "padding: 6px; min-height: 0; }" between two rules. The stray
brace made the browser read the next rule's selector as part of that text, drop
`.workspace { display: flex }` without a word, and stack the replay's columns.
The page is now the `#app` grid (D-041); the same guard holds for it.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

SRC = Path(__file__).resolve().parents[1] / "web" / "src"
CSS, SIMPLE = (re.sub(r"/\*.*?\*/", "", (SRC / name).read_text(encoding="utf-8"), flags=re.S)
               for name in ("ui/page.css", "simple/styles.css"))             # one for each view (D-048)


@pytest.mark.parametrize("css", [CSS, SIMPLE], ids=["aesthetic", "simple"])
def test_every_brace_closes_a_block(css):
    depth = 0
    for number, line in enumerate(css.splitlines(), start=1):
        for ch in line:
            depth += (ch == "{") - (ch == "}")
            assert depth >= 0, f'a "}}" with nothing to close, near line {number}'
    assert depth == 0


def test_the_page_is_a_grid():
    # The rule a stray brace would drop, as one once dropped `.workspace`.
    rule = re.search(r"\n#app \{([^}]*)\}", CSS)
    assert rule and "display: grid;" in rule.group(1) and "grid-template:" in rule.group(1)
