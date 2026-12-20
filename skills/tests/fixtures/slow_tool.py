import time

TOOL = {"name": "slow_tool", "description": "Sleeps.", "parameters": {"type": "OBJECT", "properties": {}}}


def run(parameters, player=None):
    time.sleep(2)
    return "late"
