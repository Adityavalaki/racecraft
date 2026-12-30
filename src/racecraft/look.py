"""
Which view the interface has, and its colours before the page is there (D-048).

One word in the data folder: "light" or "dark" for the aesthetic view, "simple"
for the simple one. The server answers with the page of that view, and the
window has its ground from the first moment instead of flashing in another one.
Read before the API is loaded, so nothing heavy may be imported here.
"""

from __future__ import annotations

from pathlib import Path

from racecraft import config

# The ground and the ink, as in web/src/ui/page.css (light, dark) and web/src/simple/styles.css (simple).
LOOKS = {"light": ("#EFECE4", "#14201B"), "dark": ("#0E1110", "#EEF1EC"), "simple": ("#07080A", "#E8EAED")}


def look_file() -> Path:
    return config.DATA_DIR / "look.txt"


def look() -> str:
    """As the page said it last (`keep_look`). Light on the first day."""
    try:
        name = look_file().read_text(encoding="utf-8").strip()
    except OSError:
        return "light"
    return name if name in LOOKS else "light"


def keep_look(name: str) -> dict:
    """The page has another look now: whatever opens next has it from the first moment."""
    from fastapi import HTTPException

    if name not in LOOKS:
        raise HTTPException(status_code=400, detail="light, dark or simple")
    look_file().parent.mkdir(parents=True, exist_ok=True)
    look_file().write_text(name, encoding="utf-8")
    return {"ok": True}


def page() -> str:
    """The file of the built interface that shows this view."""
    return "simple.html" if look() == "simple" else "index.html"
