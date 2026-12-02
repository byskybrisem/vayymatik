import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from vayy import cartoon
from vayy.studio.delivery import native_sources


class CartoonContract(unittest.TestCase):
    def test_requires_cartoon_and_real_entry(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / "new" / "cartoon"
            source.mkdir(parents=True)
            (source / "Hook.tsx").write_text("export default function Hook() { return null; }")
            with patch.object(cartoon, "TOPICS", root):
                self.assertTrue(cartoon.validate_topic("new", {"scenes": [
                    {"type": "cartoon", "props": {"entry": "Hook.tsx"}}]}))
                for scene in [
                    {"type": "world3d"},
                    {"type": "cartoon", "props": {"entry": "../Hook.tsx"}},
                    {"type": "cartoon", "props": {"entry": "Missing.tsx"}},
                ]:
                    with self.assertRaises(ValueError):
                        cartoon.validate_topic("new", {"scenes": [scene]})
                self.assertFalse(cartoon.validate_topic("redbull", {"scenes": [{"type": "earth"}]}))

    def test_source_changes_invalidate_cache(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder)
            entry = source / "Hook.tsx"
            entry.write_text("first")
            first = cartoon._digest(source)
            entry.write_text("second")
            self.assertNotEqual(first, cartoon._digest(source))

    def test_delivery_rejects_preview_or_unpinned_source(self):
        props = dict(sourceSize=[1080, 1920], renderProfile="PRODUCTION",
                     renderBackend="cartoon-skill@" + cartoon.REVISION)
        timeline = dict(width=1080, height=1920, fps=30,
                        scenes=[dict(type="cartoon", props=props)])
        native_sources(timeline, False)
        props["sourceSize"] = [540, 960]
        with self.assertRaises(ValueError):
            native_sources(timeline, False)
        props["sourceSize"] = [1080, 1920]
        props["renderBackend"] = "cartoon-skill@wrong"
        with self.assertRaises(ValueError):
            native_sources(timeline, False)


if __name__ == "__main__":
    unittest.main()
