"""Shared helpers for every skill: fixed sentences, key lookup, per-skill data dir."""
from __future__ import annotations

import functools
import os
import sys
from pathlib import Path

QUOTA_MSG = "Gemini's free quota is used up for the moment, sir. Try again in a minute."


def need_key(service: str) -> str:
    return f"I need a key for {service} first. Add it in Settings → Connections → mark-skills."


def gemini_key() -> str | None:
    key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    return key or None


def data_dir(*parts: str) -> Path:
    """~/Jarvis/Data/skills/<parts>, created on demand. Never inside the project."""
    path = Path.home() / "Jarvis" / "Data" / "skills" / Path(*parts) if parts else \
        Path.home() / "Jarvis" / "Data" / "skills"
    path.mkdir(parents=True, exist_ok=True)
    return path


def log(msg: str) -> None:
    """stdout is the MCP channel — diagnostics go to stderr."""
    print(msg, file=sys.stderr, flush=True)


def is_quota_error(err: object) -> bool:
    text = str(err)
    return "429" in text or "RESOURCE_EXHAUSTED" in text


class QuotaError(RuntimeError):
    """Every Gemini model on the ladder answered 429 / RESOURCE_EXHAUSTED."""


def is_mac() -> bool:
    return sys.platform == "darwin"


def is_windows() -> bool:
    return sys.platform.startswith("win")


def is_linux() -> bool:
    return sys.platform.startswith("linux")


def get_os() -> str:
    return "mac" if is_mac() else "windows" if is_windows() else "linux"


def quota_guard(fn):
    """Turn a Gemini 429 escaping from a tool into the fixed spoken sentence."""
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except QuotaError:
            return QUOTA_MSG
        except Exception as exc:  # noqa: BLE001
            if is_quota_error(exc):
                return QUOTA_MSG
            raise
    return wrapper
