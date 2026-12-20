"""
video_player — headless port of Mark LV's video player.

Mark LV played video inside its Qt HUD. Jarvis has no such surface here, so a
video simply opens in the default browser:

    a local file        ~/Movies/clip.mp4        -> file:// URL
    a URL / YouTube     https://youtu.be/...      -> opened as given
    a description       "the new Dune trailer"    -> YouTube search results page
"""
from __future__ import annotations

import webbrowser
from pathlib import Path
from urllib.parse import quote_plus


def _is_url(text: str) -> bool:
    return text.lower().startswith(("http://", "https://", "file://"))


def _local_path(text: str) -> str:
    raw = (text or "").strip().strip('"').strip("'")
    if not raw or _is_url(raw):
        return ""
    try:
        p = Path(raw).expanduser()
        if p.exists() and p.is_file():
            return p.resolve().as_uri()
    except Exception:
        pass
    return ""


def _search_page(query: str) -> str:
    return f"https://www.youtube.com/results?search_query={quote_plus(query)}"


def video_player(parameters: dict = None, response=None, player=None,
                 session_memory=None) -> str:
    params = parameters or {}
    action = (params.get("action") or "play").strip().lower()
    source = (params.get("query") or params.get("source") or "").strip()

    if action in ("stop", "close", "hide", "mute", "unmute", "sound_on", "sound_off"):
        return ("The video plays in your browser, sir. Close or mute its tab there; "
                "I have no player of my own to control.")

    if not source:
        return "What should I play, sir?"

    local = _local_path(source)
    if local:
        target, what = local, Path(source).expanduser().name
    elif _is_url(source):
        target, what = source, "that link"
    else:
        target, what = _search_page(source), f"YouTube results for {source}"

    try:
        webbrowser.open(target)
    except Exception as e:  # noqa: BLE001
        return f"I couldn't open the browser, sir: {e}"
    return f"Opened {what} in your browser, sir."


TOOL = {
    "name": "video_player",
    "description": (
        "Plays a video by opening it in the default web browser. Use when the "
        "user wants to WATCH something: a YouTube link, a direct video URL, a "
        "local video file, or a description to search YouTube for (e.g. 'the "
        "new Dune trailer'). It cannot stop or mute a video once opened."
    ),
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "query": {
                "type": "STRING",
                "description": (
                    "A video URL, a local file path, or what to search YouTube "
                    "for. Pass what the user actually named."
                ),
            },
        },
        "required": ["query"],
    },
    "handler": video_player,
}

run = video_player
