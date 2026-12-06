import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
import importlib.util
path = Path(__file__).resolve().parents[1] / '.claude/hooks/nexus-fallback.py'
spec = importlib.util.spec_from_file_location('bridge', path)
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)

class FallbackTest(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        (self.root / "README.md").write_text("CONTENT_NOT_SENT")
        (self.root / "credentials.md").touch()
        (self.root / ".git").mkdir()
        (self.root / ".git" / "config.md").touch()
        (self.root / "escape.md").symlink_to("/etc/hosts")
        self.data = {"session_id": "private-session", "hook_event_name": "PostToolUse",
                     "tool_name": "Read", "cwd": str(self.root),
                     "tool_input": {"file_path": "README.md", "prompt": "PROMPT_NOT_SENT"},
                     "tool_response": "CONTENT_NOT_SENT"}
        self.endpoint = "https://example.workers.dev/api/events"

    def test_read(self):
        result = bridge.events(self.data, self.root)
        self.assertEqual([e.get("event") or e.get("op") for e in result], ["tool_end", "read"])
        self.assertEqual(result[1]["path"], "vayymatik/README.md")
        raw = json.dumps(result)
        for secret in ("private-session", "PROMPT_NOT_SENT", "CONTENT_NOT_SENT", str(self.root)):
            self.assertNotIn(secret, raw)

    def test_sensitive_and_outside_paths(self):
        for name in ("credentials.md", ".git/config.md", "escape.md", "/etc/hosts", "../README.md"):
            self.data["tool_input"]["file_path"] = name
            self.assertEqual(len(bridge.events(self.data, self.root)), 1, name)
        self.data["cwd"] = "/etc"
        self.assertEqual(bridge.events(self.data, self.root), [])

    def test_failed_read_and_bad_input(self):
        self.assertEqual(len(bridge.events(dict(self.data, tool_success=False), self.root)), 1)
        self.assertEqual(bridge.events({"hook_event_name":[]}, self.root), [])
        self.assertEqual(bridge.events({}, self.root), [])

    def test_unconfigured_and_bad_destination_no_request(self):
        batch = bridge.events(self.data, self.root)
        with patch.object(bridge, "build_opener") as opener:
            self.assertEqual(bridge.deliver(batch, self.endpoint, False)[0], "not_configured")
            for url in ("http://example.workers.dev/api/events", self.endpoint + "?a=b",
                        "https://user@example.workers.dev/api/events", "https://example.org/api/events",
                        "https://example.workers.dev:8443/api/events"):
                self.assertEqual(bridge.deliver(batch, url, True)[0], "invalid_endpoint")
            opener.assert_not_called()

    def test_network_response_and_redirect_denial(self):
        batch = bridge.events(self.data, self.root)
        with patch.object(bridge, "build_opener") as opener:
            obj = opener.return_value.open.return_value.__enter__.return_value
            obj.status = 200
            obj.read.return_value = b'{"accepted":2,"duplicates":0,"rejected":0}'
            self.assertEqual(bridge.deliver(batch, self.endpoint, True), ("ok", 200, 2))
            req = opener.return_value.open.call_args.args[0]
            self.assertNotIn("Authorization", req.headers)
            self.assertNotIn(b"CONTENT_NOT_SENT", req.data)
            obj.read.return_value = b'{"accepted":2}'
            self.assertEqual(bridge.deliver(batch, self.endpoint, True), ("invalid_response", 200, 0))
            opener.return_value.open.side_effect = HTTPError(self.endpoint, 302, "Redirect", {}, None)
            self.assertEqual(bridge.deliver(batch, self.endpoint, True), ("http_error", 302, 0))

if __name__ == "__main__":
    unittest.main()
