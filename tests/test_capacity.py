"""Capacity report: real local resources, software-GL tab cap, and only declared pool capacity."""
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from vayy import capacity
from vayy.studio import performance


class Capacity(unittest.TestCase):
    def env(self, **values):
        clean = {k: "" for k in ("VAYY_RENDER_POOL_READY", "VAYY_RENDER_POOL_SIZE", "VAYY_BROWSER_TABS")}
        clean.update(values)
        return patch.dict(os.environ, clean)

    def test_local_by_default_and_never_verified(self):
        with self.env(VAYY_CARTOON_GL="swangle"):
            report = capacity.assess()
        self.assertEqual(report["pool"], dict(mode="local", size=0, declared=False, verified=False))
        self.assertGreaterEqual(report["cpus"], 1)
        self.assertGreater(report["memory_bytes"], 0)
        self.assertTrue(report["software_gl"])
        self.assertLessEqual(report["browser_tabs"]["plates"], max(1, report["cpus"] // 2))
        self.assertEqual(report["browser_tabs"]["compositor"], report["local_slots"])
        self.assertIn("validation", report["hosted_policy"])

    def test_pool_needs_ready_flag_and_valid_size(self):
        for ready, size, mode, n in [("1", "8", "self-hosted", 8), ("true", "20", "self-hosted", 20),
                                     ("", "8", "local", 0), ("1", "", "local", 0), ("1", "21", "local", 0),
                                     ("1", "x", "local", 0), ("0", "8", "local", 0)]:
            with self.env(VAYY_RENDER_POOL_READY=ready, VAYY_RENDER_POOL_SIZE=size):
                pool = capacity.pool()
            self.assertEqual((pool["mode"], pool["size"]), (mode, n), (ready, size))
            self.assertFalse(pool["verified"])

    def test_cgroup_aware_cpu_and_gl_backends(self):
        with self.env(VAYY_CARTOON_GL="angle"), patch.object(performance, "cpus", lambda: 8):
            report = capacity.assess(4)
        self.assertFalse(report["software_gl"])
        self.assertEqual(report["browser_tabs"]["plates"], report["local_slots"])
        with self.env(VAYY_CARTOON_GL="bogus"), self.assertRaises(ValueError):
            capacity.assess()

    def test_cli_prints_json(self):
        root = Path(__file__).resolve().parent.parent
        out = subprocess.check_output([sys.executable, "-m", "vayy.capacity"], text=True, cwd=root,
                                      env=dict(os.environ, VAYY_RENDER_POOL_READY="", VAYY_CARTOON_GL="swangle"))
        self.assertEqual(json.loads(out)["pool"]["mode"], "local")


if __name__ == "__main__":
    unittest.main()
