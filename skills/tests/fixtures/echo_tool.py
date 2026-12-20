TOOL = {
    "name": "echo_tool",
    "description": "Echo the given text back.",
    "parameters": {
        "type": "OBJECT",
        "properties": {"text": {"type": "STRING", "description": "Text to echo"}},
        "required": ["text"],
    },
}


def run(parameters, player=None, session_memory=None):
    return parameters.get("text", "")
