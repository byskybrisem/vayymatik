"""Bounded software fixture: exact range coverage, native concat, failure paths."""
import random
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from vayy.composite_parallel import ranges, filename, join

class CompositeTests(unittest.TestCase):
    def test_balanced_and_exact(self):
        rng = random.Random(81)
        for total in [1,3,13,1563,1581,1575]+[rng.randint(1,5000) for _ in range(100)]:
            for workers in [1,2,7,20]:
                result = ranges(total,workers)
                self.assertEqual(len(result),min(total,workers))
                self.assertEqual([f for r in result for f in range(r["first"],r["last"]+1)],list(range(total)))
                counts=[r["last"]-r["first"]+1 for r in result]
                self.assertLessEqual(max(counts)-min(counts),1)
        self.assertEqual([r["last"]-r["first"]+1 for r in ranges(1563,20)], [79]*3+[78]*17)

    def test_invalid(self):
        for total,workers in [(0,20),(1,0),(1,21),(True,1),(1,True)]:
            with self.assertRaises(ValueError): ranges(total,workers)

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg required")
    def test_real_concat_and_missing_duplicate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            artifacts=root/"parts"
            artifacts.mkdir()
            p=dict(width=64,height=96,fps=30,total=13,ranges=ranges(13,3))
            for r,color in zip(p["ranges"],["red","green","blue"]):
                dst=artifacts/filename(r)
                subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i",f"color=c={color}:s=64x96:r=30",
                                "-frames:v",str(r["last"]-r["first"]+1),"-c:v","libx264","-pix_fmt","yuv420p",str(dst)],check=True)
                dst.with_suffix(".json").write_text("[]")
            output=root/"joined.mp4"
            join(p,artifacts,output,root/"logs.json")
            rgb=subprocess.check_output(["ffmpeg","-v","error","-i",str(output),"-vf","scale=1:1",
                "-pix_fmt","rgb24","-f","rawvideo","-"])
            self.assertEqual(len(rgb),13*3)
            expected=[0]*5+[1]*4+[2]*4
            self.assertEqual([max(range(3),key=lambda i:rgb[f*3+i]) for f in range(13)],expected)
            first=artifacts/filename(p["ranges"][0])
            duplicate=artifacts/"dup"
            duplicate.mkdir()
            shutil.copy2(first,duplicate/first.name)
            with self.assertRaises(ValueError): join(p,artifacts,output,root/"logs.json")
            shutil.rmtree(duplicate)
            first.unlink()
            with self.assertRaises(ValueError): join(p,artifacts,output,root/"logs.json")
            self.assertTrue(output.exists())

if __name__=="__main__":
    unittest.main()
