"""weather_report — current conditions and a short forecast via wttr.in (no key needed).

Falls back to opening a Google weather search in the browser if the lookup fails.
"""
import sys
import webbrowser
from urllib.parse import quote, quote_plus


def weather_action(
    parameters: dict,
    player=None,
    session_memory=None,
) -> str:
    city = parameters.get("city")
    when = (parameters.get("time") or "today").strip()

    if not city or not isinstance(city, str) or not city.strip():
        msg = "Sir, the city is missing for the weather report."
        _log(msg, player)
        return msg

    city = city.strip()

    try:
        import requests
        resp = requests.get(
            f"https://wttr.in/{quote(city)}",
            params={"format": "%l: %C, %t (feels like %f), humidity %h, wind %w"},
            headers={"User-Agent": "curl/8"},
            timeout=10,
        )
        resp.raise_for_status()
        text = (resp.text or "").strip()
        if not text or "Unknown location" in text:
            raise ValueError("no weather data")
        if city.lower() not in text.lower():
            text = f"{city}: {text}"
        msg = f"{text}, sir."
        _log(msg, player)
        return msg
    except Exception as e:  # noqa: BLE001
        print(f"[Weather] lookup failed ({e}) - opening the browser instead", file=sys.stderr)

    url = f"https://www.google.com/search?q={quote_plus(f'weather in {city} {when}')}"
    try:
        webbrowser.open(url)
    except Exception as e:  # noqa: BLE001
        msg = f"Sir, I couldn't fetch or open the weather for {city}: {e}"
        _log(msg, player)
        return msg
    msg = f"I couldn't fetch the weather directly, sir, so I opened it for {city} in your browser."
    _log(msg, player)
    return msg


def _log(message: str, player=None) -> None:
    print(f"[Weather] {message}", file=sys.stderr)
    if player:
        try:
            player.write_log(f"JARVIS: {message}")
        except Exception:
            pass


TOOL = {
    "name": "weather_report",
    "description": "Gives the current weather for a city.",
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "city": {"type": "STRING", "description": "City name"},
            "time": {"type": "STRING", "description": "today, tomorrow, etc. (default today)"},
        },
        "required": ["city"],
    },
    "handler": weather_action,
}

run = weather_action
