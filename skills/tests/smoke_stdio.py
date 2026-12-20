"""Manual stdio smoke check (not collected by pytest): launch the server exactly
as Jarvis does and list its tools.

    skills/.venv/bin/python skills/tests/smoke_stdio.py
"""
import asyncio
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[2]
EXPECTED = {
    "weather_report", "youtube_video", "web_search", "computer_settings",
    "system_monitor", "send_message", "flight_finder", "file_processor",
    "video_player", "google_calendar",
}


async def main() -> int:
    params = StdioServerParameters(
        command=str(ROOT / "skills" / ".venv" / "bin" / "python"),
        args=["-I", str(ROOT / "skills" / "server.py")],
    )
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = (await session.list_tools()).tools
            names = {t.name for t in tools}
            for t in sorted(tools, key=lambda t: t.name):
                print(f"{t.name:18} {t.annotations.model_dump(exclude_none=True) if t.annotations else {}}")
            res = await session.call_tool("system_monitor", {})
            print("system_monitor ->", res.content[0].text)
            ok = names == EXPECTED
            print("OK: exactly the 10 expected tools" if ok else f"MISMATCH: {names ^ EXPECTED}")
            return 0 if ok else 1


sys.exit(asyncio.run(main()))
