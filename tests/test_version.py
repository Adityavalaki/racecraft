"""The version stands in three files, and a release changes all three: Settings shows the page's own."""

from __future__ import annotations

import json
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_the_version_is_the_same_everywhere():
    project = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))["project"]["version"]
    page = json.loads((ROOT / "web" / "package.json").read_text(encoding="utf-8"))["version"]
    manifest = (ROOT / "packaging" / "msix" / "AppxManifest.xml").read_text(encoding="utf-8")
    assert page == project
    assert re.search(r'<Identity[^>]*\sVersion="([^"]+)"', manifest).group(1) == f"{project}.0"
