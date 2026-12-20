import asyncio
from pathlib import Path

from skills.registry import annotations_for, gemini_schema_to_json, load_tools

FIX = Path(__file__).parent / "fixtures"


def test_schema_conversion():
    out = gemini_schema_to_json({
        "type": "OBJECT",
        "properties": {"city": {"type": "STRING"}, "days": {"type": "INTEGER"}},
        "required": ["city"],
    })
    assert out == {
        "type": "object",
        "properties": {"city": {"type": "string"}, "days": {"type": "integer"}},
        "required": ["city"],
    }


def test_schema_nested_array_of_object():
    out = gemini_schema_to_json({
        "type": "OBJECT",
        "properties": {"items": {"type": "ARRAY", "items": {
            "type": "OBJECT", "properties": {"n": {"type": "NUMBER"}, "ok": {"type": "BOOLEAN"}}}}},
    })
    item = out["properties"]["items"]["items"]
    assert out["properties"]["items"]["type"] == "array"
    assert item["type"] == "object"
    assert item["properties"] == {"n": {"type": "number"}, "ok": {"type": "boolean"}}


def test_schema_missing():
    assert gemini_schema_to_json(None) == {"type": "object", "properties": {}}
    assert gemini_schema_to_json({}) == {"type": "object", "properties": {}}


def test_load_tools_finds_echo_and_skips_broken(capsys):
    tools = {t.name: t for t in load_tools(FIX)}
    assert "echo_tool" in tools and "plugin_style" in tools
    assert "private_tool" not in tools
    assert tools["echo_tool"].run({"text": "hi"}) == "hi"
    assert tools["echo_tool"].input_schema["properties"]["text"]["type"] == "string"
    assert tools["echo_tool"].risk == "change"
    err = capsys.readouterr().err
    assert "broken_tool" in err


def test_annotations():
    assert annotations_for("read") == {"readOnlyHint": True}
    assert annotations_for("danger") == {"destructiveHint": True}
    assert annotations_for("change") == {}


def test_mcp_roundtrip_in_memory():
    from mcp import Client
    from skills.server import build_server

    async def go():
        async with Client(build_server(FIX)) as c:
            listed = await c.list_tools()
            names = [t.name for t in listed.tools]
            assert "echo_tool" in names
            res = await c.call_tool("echo_tool", {"text": "hi"})
            assert res.content[0].text == "hi"
            assert not res.is_error

    asyncio.run(go())


def test_empty_folder_builds():
    from skills.server import build_server
    import tempfile
    assert build_server(Path(tempfile.mkdtemp())) is not None


def test_bare_run_signature():
    tools = {t.name: t for t in load_tools(FIX)}
    assert tools["bare_run"].run({}) == "bare"
    assert tools["plugin_style"].run({}) == "ok"


def test_timeout_path(monkeypatch):
    from mcp import Client
    import skills.server as srv
    monkeypatch.setattr(srv, "TIMEOUT_SECONDS", 0.2)

    async def go():
        async with Client(srv.build_server(FIX)) as c:
            res = await c.call_tool("slow_tool", {})
            assert res.is_error
            assert "too long" in res.content[0].text

    asyncio.run(go())
