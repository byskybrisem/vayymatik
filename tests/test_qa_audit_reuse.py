"""A precomputed (e.g. sharded) layout audit is reused only for identical inputs and full coverage."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from vayy import qa


class AuditReuse(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.public = Path(self.tmp.name)/"public"
        (self.public/"current").mkdir(parents=True)
        self.timeline = dict(topic="t", fps=30, width=1080, height=1920, durationInFrames=100,
                             scenes=[dict(id="a", type="cartoon", dur=100, props=dict(src="current/a.mp4"), **{"from": 0})],
                             captions=[], disclaimer=[])
        self.write_timeline()
        self.patch = mock.patch("vayy.paths.ENGINE_PUBLIC", self.public)
        self.patch.start()
        self.audit = Path(self.tmp.name)/"audit_log.json"

    def tearDown(self):
        self.patch.stop()
        self.tmp.cleanup()

    def write_timeline(self):
        (self.public/"current/timeline.json").write_text(json.dumps(self.timeline))

    def save(self, **over):
        data = dict(frames_checked=34, step=3, identity=qa.audit_identity(), logs=[])
        data.update(over)
        self.audit.write_text(json.dumps(data))

    def test_reused_when_identical_and_complete(self):
        self.save()
        self.assertIsNotNone(qa.reusable_audit(self.audit))

    def test_rejected_on_changed_input_or_partial_coverage(self):
        self.save()
        self.timeline["captions"] = [dict(words=[], **{"from": 3, "to": 9})]
        self.write_timeline()
        self.assertIsNone(qa.reusable_audit(self.audit))
        self.save(frames_checked=33)   # a frame was dropped
        self.assertIsNone(qa.reusable_audit(self.audit))
        self.save(step=6, frames_checked=17)  # coarser sampling is never accepted
        self.assertIsNone(qa.reusable_audit(self.audit))
        self.save(identity=None)
        self.assertIsNone(qa.reusable_audit(self.audit))
        self.audit.write_text("{")
        self.assertIsNone(qa.reusable_audit(self.audit))


if __name__ == "__main__":
    unittest.main()
