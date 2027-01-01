#!/usr/bin/env python3
"""Deploy worker.js via the Cloudflare API connector (no wrangler auth needed).
Usage: PYTHONDONTWRITEBYTECODE=1 python3 worker/deploy.py
The bearer credential is injected by Muse's credential proxy; the real
token never appears here. Secrets already on the Worker are preserved."""
import json
import sys
import urllib.request
import uuid
from pathlib import Path

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request

ACCOUNT = "6f5df653f91f2214c950cdc8b565a306"
SCRIPT = "family-feud-match"
code = (Path(__file__).parent / "worker.js").read_bytes()
metadata = json.dumps({
    "main_module": "worker.js",
    "compatibility_date": "2026-12-31",
    "bindings": [{"type": "ai", "name": "AI"}],
})
boundary = uuid.uuid4().hex
body = b"".join([
    f"--{boundary}\r\nContent-Disposition: form-data; name=\"metadata\"\r\nContent-Type: application/json\r\n\r\n".encode(),
    metadata.encode(), b"\r\n",
    f"--{boundary}\r\nContent-Disposition: form-data; name=\"worker.js\"; filename=\"worker.js\"\r\nContent-Type: application/javascript+module\r\n\r\n".encode(),
    code, b"\r\n",
    f"--{boundary}--\r\n".encode(),
])
request = urllib.request.Request(
    f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}",
    data=body, method="PUT",
    headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
)
add_surrogate_to_request(request, "custom.cloudflare-api", allowed_hosts=["api.cloudflare.com"])
try:
    with urllib.request.urlopen(request, timeout=60) as response:
        result = json.loads(response.read())
        print(json.dumps({k: result.get(k) for k in ("success", "errors")}, indent=1))
        raise SystemExit(0 if result.get("success") else 1)
except urllib.error.HTTPError as e:
    print("HTTP", e.code)
    print(e.read().decode()[:1200])
    raise SystemExit(1)
