"""Minimal Claude hook fallback when the private AI-BRAIN checkout is absent."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
import uuid

EVENTS = {
    "SessionStart": "session_start", "SessionEnd": "session_end",
    "UserPromptSubmit": "turn_start", "Stop": "turn_end",
    "PostToolUse": "tool_end", "PostToolUseFailure": "tool_end",
    "SubagentStart": "agent_start", "SubagentStop": "agent_end",
}
TOOLS = {"Read": "read", "Write": "write", "Edit": "write", "MultiEdit": "write"}
SAFE_TOOLS = set(TOOLS) | {"Bash", "Glob", "Grep", "Agent", "Task"}
PRIVATE = re.compile(r"(?:^|[._-])(?:env|secrets?|credentials?|password|tokens?|private[_-]?key)(?:[._-]|$)", re.I)
SOURCE_EXT = {".ts", ".tsx", ".js", ".jsx", ".py", ".md", ".css", ".html"}

def fingerprint(value):
    return hashlib.sha256(value.encode()).hexdigest()[:20] if isinstance(value, str) and value else None

def file_path(root, cwd, raw):
    if not isinstance(raw, str) or not raw:
        return None
    try:
        start = Path(cwd).resolve(strict=True)
        start.relative_to(root)
        target = (start / raw).resolve(strict=True)
        rel = target.relative_to(root)
    except (ValueError, OSError, TypeError, RuntimeError):
        return None
    if (not target.is_file() or rel.suffix.lower() not in SOURCE_EXT
            or any(part.startswith(".") or PRIVATE.search(part) for part in rel.parts)
            or not re.fullmatch(r"[A-Za-z0-9_./@()+ -]{1,190}", rel.as_posix())):
        return None
    return f"vayymatik/{rel.as_posix()}"

def events(data, root):
    if not isinstance(data, dict):
        return []
    hook = data.get("hook_event_name")
    if not isinstance(hook, str) or hook not in EVENTS:
        return []
    session = fingerprint(data.get("session_id"))
    if not session:
        return []
    try:
        cwd = Path(data.get("cwd") or root).resolve(strict=True)
        cwd.relative_to(root)
    except (TypeError, ValueError, OSError, RuntimeError):
        return []
    base = {"project": "vayymatik", "src": "claude", "session": session,
            "at": datetime.datetime.now(datetime.timezone.utc).isoformat()}
    for key, field in (("agent", "agent_id"), ("turn", "turn_id")):
        value = fingerprint(data.get(field))
        if value:
            base[key] = value
    model = data.get("model")
    if "agent" not in base and isinstance(model, str) and re.fullmatch(r"claude-[a-z0-9.-]{1,90}", model):
        base["model"] = model
    tool = data.get("tool_name")
    if isinstance(tool, str) and tool in SAFE_TOOLS:
        base["tool"] = tool
    failed = hook == "PostToolUseFailure" or data.get("success") is False or data.get("tool_success") is False
    event = {**base, "kind": "telemetry", "event": EVENTS[hook], "id": uuid.uuid4().hex}
    if failed:
        event["status"] = "failed"
    inp = data.get("tool_input")
    if hook == "PostToolUse" and not failed and isinstance(tool, str) and tool in TOOLS and isinstance(inp, dict):
        path = file_path(root, cwd, inp.get("file_path"))
        if path:
            return [event, {**base, "path": path, "op": TOOLS[tool], "id": uuid.uuid4().hex}]
    return [event]

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def deliver(batch, endpoint, enabled):
    if not batch:
        return "no_events", None, 0
    if not enabled or not endpoint:
        return "not_configured", None, 0
    try:
        url = urlsplit(endpoint)
        if (url.scheme != "https" or url.path != "/api/events" or not url.hostname
                or not url.hostname.endswith(".workers.dev")
                or url.username or url.password or url.query or url.fragment or url.port is not None):
            return "invalid_endpoint", None, 0
        req = Request(endpoint, data=json.dumps(batch).encode(), method="POST",
                      headers={"Content-Type": "application/json", "User-Agent": "VAYYMATIK-NEXUS"})
        # The cloud network secret injects Authorization for the configured host.
        # Never read, print or forward an ingest key from this repository.
        with build_opener(NoRedirect).open(req, timeout=2.5) as res:
            result = json.loads(res.read(32768))
            numbers = [result.get(k) for k in ("accepted", "duplicates", "rejected")] if isinstance(result, dict) else []
            if len(numbers) != 3 or any(type(n) is not int or n < 0 for n in numbers) or sum(numbers) != len(batch):
                return "invalid_response", res.status, 0
            return ("rejected" if numbers[2] else "ok"), res.status, numbers[0]
    except HTTPError as err:
        return "http_error", err.code, 0
    except (OSError, ValueError, TypeError):
        return "transport_or_response_error", None, 0

def main():
    try:
        raw = sys.stdin.buffer.read(1_000_001)
        if len(raw) <= 1_000_000:
            batch = events(json.loads(raw), Path(__file__).resolve().parents[2])
            result = deliver(batch, os.environ.get("NEXUS_INGEST_URL"), os.environ.get("NEXUS_NETWORK_AUTH") == "1")
            if result[0] not in {"ok", "no_events"} or os.environ.get("NEXUS_DIAGNOSTICS") == "1":
                print(f"[NEXUS] {result[0]} HTTP={result[1]} accepted={result[2]}", file=sys.stderr)
    except (OSError, ValueError, TypeError, RecursionError):
        pass
    print("{}")

if __name__ == "__main__":
    main()
