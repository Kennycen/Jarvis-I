import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from skills.common import QUOTA_MSG, need_key
from skills.registry import load_tools

TOOLS_DIR = Path(__file__).resolve().parents[1] / "tools"
NAMES = {
    "weather_report", "youtube_video", "web_search", "computer_settings",
    "system_monitor", "send_message", "flight_finder", "file_processor",
    "video_player", "google_calendar",
}


def _mod(name):
    import importlib
    return importlib.import_module(f"skills.tools.{name}")


def test_all_load():
    assert {t.name for t in load_tools(TOOLS_DIR)} == NAMES


def test_risk_levels():
    risk = {t.name: t.risk for t in load_tools(TOOLS_DIR)}
    assert {k for k, v in risk.items() if v == "read"} == {
        "weather_report", "web_search", "system_monitor", "flight_finder",
        "file_processor", "youtube_video"}
    assert {k for k, v in risk.items() if v == "change"} == {"video_player", "google_calendar"}
    assert {k for k, v in risk.items() if v == "danger"} == {"computer_settings", "send_message"}


def test_schemas_valid():
    for t in load_tools(TOOLS_DIR):
        assert t.input_schema["type"] == "object", t.name


def test_missing_key(monkeypatch, tmp_path):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    f = tmp_path / "a.txt"
    f.write_text("hello world")
    out = _mod("file_processor").run({"action": "summarize", "file_path": str(f)})
    assert out == need_key("Gemini")


def test_quota_message(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "dummy")
    ws = _mod("web_search")
    boom = RuntimeError("429 RESOURCE_EXHAUSTED quota")
    with patch("skills.core.gemini.call", side_effect=boom), \
         patch("skills.core.gemini.text", side_effect=boom), \
         patch.object(ws, "_ddg_search", side_effect=RuntimeError("ddg down"), create=True), \
         patch.dict(sys.modules, {"ddgs": None, "duckduckgo_search": None}):
        assert ws.run({"query": "x"}) == QUOTA_MSG


def test_weather_stubbed():
    resp = MagicMock()
    resp.text = "Paris: +18°C, Sunny"
    resp.status_code = 200
    resp.raise_for_status = lambda: None
    wr = _mod("weather_report")
    with patch("requests.get", return_value=resp):
        out = wr.run({"city": "Paris"})
    assert "Paris" in out


def test_video_opens_browser():
    vp = _mod("video_player")
    with patch("webbrowser.open") as op:
        vp.run({"query": "https://youtu.be/abc"})
    op.assert_called_once_with("https://youtu.be/abc")


def test_calendar_paths_outside_project():
    gc = _mod("google_calendar")
    base = (Path.home() / "Jarvis" / "Data" / "skills" / "google").resolve()
    assert str(Path(gc.TOKEN_PATH).expanduser().resolve()).startswith(str(base))
    assert str(Path(gc.CLIENT_SECRET_PATH).expanduser().resolve()).startswith(str(base))
