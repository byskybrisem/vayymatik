"""Per-scene dependency tracking: editing one scene must not invalidate unrelated plates."""
import tempfile
import unittest
from pathlib import Path

from vayy import cartoon


def write(root, rel, text):
    path = root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return path


class SceneDependencies(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.src = Path(self.tmp.name)
        write(self.src, "A.tsx", "import {x} from './lib/shared';\nimport '../bridge/ink';\nimport R from 'react';\n"
                                 "export default () => staticFile('vayy-topic/a.png');")
        write(self.src, "B.tsx", "import {y} from './lib/other';\nexport default () => 1;")
        write(self.src, "lib/shared.ts", "export const x = 1;")
        write(self.src, "lib/other/index.ts", "export const y = 2;")
        write(self.src, "C.tsx", "export default () => 3;")
        write(self.src, "public/a.png", "A")
        write(self.src, "public/unused.png", "U")

    def tearDown(self):
        self.tmp.cleanup()

    def digests(self):
        return {e: cartoon.scene_digest(self.src, e) for e in ("A.tsx", "B.tsx", "C.tsx")}

    def test_closure_and_assets(self):
        dep = cartoon.scene_dependencies(self.src, "A.tsx")
        names = {p.relative_to(self.src.resolve()).as_posix() for p in dep["modules"] + dep["assets"]}
        self.assertEqual(names, {"A.tsx", "lib/shared.ts", "public/a.png"})  # upstream/npm imports ignored
        self.assertFalse(dep["whole_source"] or dep["whole_public"])
        dep = cartoon.scene_dependencies(self.src, "B.tsx")
        self.assertIn(self.src.resolve()/"lib/other/index.ts", dep["modules"])

    def test_edit_invalidates_only_dependents(self):
        base = self.digests()
        write(self.src, "lib/shared.ts", "export const x = 99;")
        after = self.digests()
        self.assertNotEqual(base["A.tsx"], after["A.tsx"])
        self.assertEqual(base["B.tsx"], after["B.tsx"])
        self.assertEqual(base["C.tsx"], after["C.tsx"])
        write(self.src, "public/a.png", "A2")
        self.assertNotEqual(after["A.tsx"], self.digests()["A.tsx"])
        write(self.src, "public/unused.png", "U2")
        self.assertEqual(self.digests()["B.tsx"], after["B.tsx"])
        write(self.src, "lib/other/index.ts", "export const y = 3;")
        final = self.digests()
        self.assertNotEqual(after["B.tsx"], final["B.tsx"])
        self.assertEqual(after["C.tsx"], final["C.tsx"])

    def test_unresolvable_references_fall_back_to_everything(self):
        write(self.src, "D.tsx", "const n='./lib/'+name; export default () => import(n);")
        before = cartoon.scene_digest(self.src, "D.tsx")
        write(self.src, "C.tsx", "export default () => 4;")
        self.assertNotEqual(before, cartoon.scene_digest(self.src, "D.tsx"))
        write(self.src, "E.tsx", "export default () => staticFile(`vayy-topic/${n}.png`);")
        before = cartoon.scene_digest(self.src, "E.tsx")
        write(self.src, "public/unused.png", "U3")
        self.assertNotEqual(before, cartoon.scene_digest(self.src, "E.tsx"))
        self.assertTrue(cartoon.scene_dependencies(self.src, "E.tsx")["whole_public"])

    def test_plate_key_follows_scene_not_siblings(self):
        tl = dict(width=1080, height=1920, fps=30)
        scene = lambda e: dict(id=e, dur=60, props=dict(entry=e, seed=1, titles=[]))
        keys = lambda: {e: cartoon.plate_identity(tl, scene(e), cartoon.scene_digest(self.src, e), "swangle")[2]
                        for e in ("A.tsx", "B.tsx")}
        first = keys()
        write(self.src, "lib/shared.ts", "export const x = 7;")
        second = keys()
        self.assertNotEqual(first["A.tsx"], second["A.tsx"])
        self.assertEqual(first["B.tsx"], second["B.tsx"])
        hint = dict(scene("B.tsx"), props=dict(scene("B.tsx")["props"], renderCost=9))
        self.assertEqual(cartoon.plate_identity(tl, hint, cartoon.scene_digest(self.src, "B.tsx"), "swangle")[2],
                         first["B.tsx"])  # cost hint is scheduling data, not render input


if __name__ == "__main__":
    unittest.main()
