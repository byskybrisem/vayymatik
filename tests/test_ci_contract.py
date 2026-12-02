"""CI architecture contract: hosted ubuntu-24.04 + optional self-hosted, <= 20 jobs, no paid runners,
no content production on hosted runners, one gate. Static checks of the workflow files and docs."""
import re
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = {p.name: yaml.safe_load(p.read_text()) for p in sorted((ROOT / ".github/workflows").glob("*.yml"))}
SELF_HOSTED = ["self-hosted", "linux", "vayymatik-render"]
SELECT_EXPR = "${{ fromJSON(needs.select.outputs.runs_on) }}"


def jobs(name):
    return WORKFLOWS[name]["jobs"]


class RunnerPolicy(unittest.TestCase):
    def test_runs_on_is_hosted_ubuntu_2404_or_declared_self_hosted(self):
        for wf, doc in WORKFLOWS.items():
            for jid, job in doc["jobs"].items():
                ro = job["runs-on"]
                ok = ro == "ubuntu-24.04" or ro == SELECT_EXPR or ro == SELF_HOSTED
                self.assertTrue(ok, f"{wf}:{jid} runs-on {ro!r}: only ubuntu-24.04, the select output or the self-hosted label set")

    def test_no_paid_or_larger_runner_labels(self):
        for path in (ROOT / ".github/workflows").glob("*.yml"):
            text = path.read_text()
            for bad in (r"ubuntu-latest-\d+-cores", r"-\d+-core", r"ubuntu-24\.04-(arm|large|xlarge)", r"macos-", r"windows-", r"larger[- ]runner"):
                self.assertIsNone(re.search(bad, text), f"{path.name} mentions {bad}")

    def test_matrices_never_exceed_20_and_do_not_fail_fast(self):
        for wf, doc in WORKFLOWS.items():
            for jid, job in doc["jobs"].items():
                st = job.get("strategy")
                if not st:
                    continue
                self.assertIs(st.get("fail-fast"), False, f"{wf}:{jid} fail-fast must be false")
                self.assertLessEqual(int(st.get("max-parallel", 20)), 20, f"{wf}:{jid} max-parallel")


class HostedCi(unittest.TestCase):
    def test_gate_covers_every_other_job(self):
        j = jobs("ci.yml")
        self.assertIn("gate", j)
        self.assertEqual(set(j["gate"]["needs"]), set(j) - {"gate"})
        self.assertEqual(str(j["gate"]["if"]), "always()")

    def test_ci_covers_every_unit_test_module_and_runs_hosted_setup(self):
        j = jobs("ci.yml")
        modules = set(j["unit"]["strategy"]["matrix"]["module"])
        on_disk = {p.stem for p in (ROOT / "tests").glob("test_*.py")}
        self.assertEqual(modules, on_disk, "every tests/test_*.py module must be in the CI matrix")
        self.assertTrue((ROOT / ".github/actions/setup-hosted/action.yml").exists())
        for job in j.values():
            if job is j["gate"]:
                continue
            self.assertTrue(any(s.get("uses") == "./.github/actions/setup-hosted" for s in job["steps"]))

    def test_ci_does_not_produce_content(self):
        text = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertNotIn("vayy build", text)
        self.assertNotIn("cartoon_parallel render", text)


class DistributedModes(unittest.TestCase):
    def setUp(self):
        self.doc = WORKFLOWS["cartoon-distributed.yml"]
        self.text = (ROOT / ".github/workflows/cartoon-distributed.yml").read_text()

    def test_runner_input_offers_both_modes_and_defaults_to_hosted(self):
        inp = self.doc[True]["workflow_dispatch"]["inputs"]["runner"]
        self.assertEqual(inp["options"], ["ubuntu-24.04", "self-hosted"])
        self.assertEqual(inp["default"], "ubuntu-24.04")

    def test_every_stage_follows_the_selected_runner_and_worker_cap(self):
        j = self.doc["jobs"]
        for jid, job in j.items():
            if jid in ("select", "verify"):
                continue
            self.assertEqual(job["runs-on"], SELECT_EXPR, jid)
            self.assertIn("select", job["needs"] if isinstance(job["needs"], list) else [job["needs"]], jid)
        self.assertEqual(j["verify"]["needs"], [k for k in j if k != "verify"])

    def test_hosted_mode_is_validation_only_and_capped_at_20(self):
        self.assertIn('"validation"', self.text)
        self.assertIn("Continuous content production uses the local engine", self.text)
        self.assertRegex(self.text, r"cap=20")
        self.assertIn("VAYY_RENDER_POOL_SIZE", self.text)  # self-hosted mode keeps the attested cap
        self.assertIn("VAYY_RENDER_POOL_READY", self.text)

    def test_hosted_mode_installs_tools_and_self_hosted_keeps_preprovisioned(self):
        n = self.text.count("uses: ./.github/actions/setup-hosted")
        self.assertEqual(n, 6)  # plan, render, prepare-composite, composite, audit, assemble
        self.assertEqual(self.text.count("if: needs.select.outputs.hosted == 'true'"), n)


class Docs(unittest.TestCase):
    def test_policy_text_in_claude_agents_and_engine_docs(self):
        for name in ("CLAUDE.md", "AGENTS.md", "docs/cartoon-engine.md"):
            text = (ROOT / name).read_text()
            self.assertIn("ubuntu-24.04", text, name)
            self.assertIn("20", text, name)
            self.assertRegex(text, r"(?i)yerel motor|local engine", name)


if __name__ == "__main__":
    unittest.main()
