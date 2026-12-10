import json
import sys
from pathlib import Path

from engine import VoiceEngine

sys.stdout.reconfigure(encoding="utf-8")
sys.stdin.reconfigure(encoding="utf-8")
try:
    engine = VoiceEngine()
    print(json.dumps({"type": "ready", "fingerprint": engine.fingerprint, "threads": engine.threads}), flush=True)
    for line in sys.stdin:
        request = json.loads(line)
        try:
            result = engine.generate(request["text"], Path(request["output"]))
            print(json.dumps({"type": "result", "id": request["id"], "ok": True, **result}), flush=True)
        except Exception as error:
            print(json.dumps({"type": "result", "id": request["id"], "ok": False, "error": str(error)}), flush=True)
except Exception as error:
    print(json.dumps({"type": "fatal", "error": str(error)}), flush=True)
    raise
