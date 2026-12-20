"""Stdio MCP server exposing Mark LV skills to the Jarvis agent.

Launch: <root>/skills/.venv/bin/python -I <root>/skills/server.py
stdout is the protocol channel; everything else logs to stderr.
"""
from __future__ import annotations

import sys
from pathlib import Path

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:  # -I mode: neither PYTHONPATH nor the script dir is on the path
    sys.path.insert(0, _ROOT)

import anyio  # noqa: E402
from mcp.server.lowlevel import Server  # noqa: E402
from mcp.server.stdio import stdio_server  # noqa: E402
from mcp_types import (  # noqa: E402
    CallToolRequestParams,
    CallToolResult,
    ListToolsResult,
    TextContent,
    Tool,
    ToolAnnotations,
)

from skills.registry import SkillTool, annotations_for, load_tools  # noqa: E402

TOOLS_DIR = Path(__file__).resolve().parent / "tools"
TIMEOUT_SECONDS = 60


def _spoken_error(exc: BaseException) -> str:
    text = str(exc).strip().splitlines()[0] if str(exc).strip() else type(exc).__name__
    return f"Sorry sir, that didn't work: {text[:200]}"


def build_server(folder: Path = TOOLS_DIR) -> Server:
    tools: dict[str, SkillTool] = {}
    for t in load_tools(folder):
        if t.name in tools:
            print(f"[mark-skills] duplicate tool name {t.name!r}: later definition wins", file=sys.stderr, flush=True)
        tools[t.name] = t

    async def on_list_tools(ctx, params) -> ListToolsResult:
        result = []
        for t in tools.values():
            ann = annotations_for(t.risk)
            result.append(Tool(
                name=t.name,
                description=t.description,
                input_schema=t.input_schema,
                annotations=ToolAnnotations(**ann) if ann else None,
            ))
        return ListToolsResult(tools=result)

    async def on_call_tool(ctx, params: CallToolRequestParams) -> CallToolResult:
        tool = tools.get(params.name)
        if tool is None:
            return CallToolResult(content=[TextContent(type="text", text=f"I don't have a skill called {params.name}.")], is_error=True)
        try:
            with anyio.fail_after(TIMEOUT_SECONDS):
                text = await anyio.to_thread.run_sync(tool.run, dict(params.arguments or {}), abandon_on_cancel=True)
            return CallToolResult(content=[TextContent(type="text", text=text)])
        except TimeoutError:
            return CallToolResult(content=[TextContent(type="text", text="That took too long, sir, so I stopped it.")], is_error=True)
        except Exception as exc:  # noqa: BLE001
            return CallToolResult(content=[TextContent(type="text", text=_spoken_error(exc))], is_error=True)

    return Server("mark-skills", on_list_tools=on_list_tools, on_call_tool=on_call_tool)


async def _main() -> None:
    server = build_server()
    async with stdio_server() as (read, write):
        await server.run(read, write, server.create_initialization_options())


if __name__ == "__main__":
    anyio.run(_main)
