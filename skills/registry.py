"""Loads Mark LV style tool files (TOOL / PLUGIN dict + run()) for the MCP server."""
from __future__ import annotations

import importlib.util
import inspect
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Literal

Risk = Literal["read", "change", "danger"]

# Per-tool-name risk override. Default is "change".
RISK: dict[str, str] = {
    "weather_report": "read",
    "web_search": "read",
    "system_monitor": "read",
    "flight_finder": "read",
    "file_processor": "read",
    "youtube_video": "read",
    "video_player": "change",
    "google_calendar": "change",
    "computer_settings": "danger",
    "send_message": "danger",
}

_TYPES = {"OBJECT", "STRING", "INTEGER", "NUMBER", "BOOLEAN", "ARRAY", "NULL"}


@dataclass
class SkillTool:
    name: str
    description: str
    input_schema: dict
    run: Callable[[dict], str]
    risk: Risk = "change"


def gemini_schema_to_json(schema: dict | None) -> dict:
    """Gemini schema (uppercase types) -> JSON Schema (lowercase), recursively."""
    if not schema:
        return {"type": "object", "properties": {}}
    return _convert(schema)


def _convert(node: Any) -> Any:
    if isinstance(node, list):
        return [_convert(x) for x in node]
    if not isinstance(node, dict):
        return node
    out: dict = {}
    for key, value in node.items():
        if key == "type" and isinstance(value, str):
            out[key] = value.lower() if value.upper() in _TYPES else value
        elif key == "properties" and isinstance(value, dict):
            out[key] = {k: _convert(v) for k, v in value.items()}
        elif key == "items":
            out[key] = _convert(value)
        else:
            out[key] = value
    if out.get("type") == "object":
        out.setdefault("properties", {})
    return out


def annotations_for(risk: str) -> dict:
    if risk == "read":
        return {"readOnlyHint": True}
    if risk == "danger":
        return {"destructiveHint": True}
    return {}


def _log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


def load_tools(folder: Path) -> list[SkillTool]:
    folder = Path(folder)
    tools: list[SkillTool] = []
    if not folder.is_dir():
        return tools
    for path in sorted(folder.glob("*.py")):
        if path.name.startswith("_"):
            continue
        try:
            spec = importlib.util.spec_from_file_location(f"_skill_{path.stem}", path)
            if spec is None or spec.loader is None:
                raise ImportError("no loader")
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            meta = getattr(mod, "TOOL", None) or getattr(mod, "PLUGIN", None)
            run = getattr(mod, "run", None)
            if not isinstance(meta, dict) or not callable(run) or not meta.get("name"):
                raise ValueError("needs a TOOL/PLUGIN dict with a name and a run() function")
            name = str(meta["name"])
            tools.append(SkillTool(
                name=name,
                description=str(meta.get("description", "")),
                input_schema=gemini_schema_to_json(meta.get("parameters")),
                run=_wrap(run),
                risk=RISK.get(name, "change"),  # type: ignore[arg-type]
            ))
        except BaseException as exc:  # noqa: BLE001 - a bad file must never crash the server
            if isinstance(exc, KeyboardInterrupt):
                raise
            _log(f"[mark-skills] skipped {path.name}: {type(exc).__name__}: {exc}")
    return tools


def _accepted_kwargs(run: Callable[..., Any]) -> dict:
    """Only pass the context kwargs the tool's run() accepts (honours **kwargs)."""
    ctx = {"player": StubPlayer(), "session_memory": None}
    try:
        params = inspect.signature(run).parameters
    except (TypeError, ValueError):
        return ctx
    if any(p.kind is inspect.Parameter.VAR_KEYWORD for p in params.values()):
        return ctx
    return {k: v for k, v in ctx.items() if k in params}


def _wrap(run: Callable[..., Any]) -> Callable[[dict], str]:
    def call(parameters: dict) -> str:
        result = run(parameters or {}, **_accepted_kwargs(run))
        return "" if result is None else str(result)
    return call


class StubPlayer:
    """Stands in for Mark LV's UI object; logs go to stderr (stdout is the MCP channel)."""

    def write_log(self, text: str) -> None:
        _log(str(text))
