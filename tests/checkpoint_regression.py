from vayy.studio.checkpoint import render_chunks
from vayy.studio import clip_cache
from vayy.paths import BUILD
from pathlib import Path
import tempfile
from unittest.mock import patch
BUILD.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=BUILD) as temp:
    d=Path(temp)
    script=d/'fixture.py'
    script.write_text("""import sys,subprocess
from pathlib import Path
args=sys.argv
a,b=map(int,args[args.index('--frames')+1].split('-'))
Path(__file__).with_suffix('.calls').open('a').write(str(a)+'\\n')
subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=64x64:rate=30','-frames:v',str(b-a+1),'-c:v','libx264',args[args.index('--out')+1]],check=True)
""")
    cmd=['python',str(script),'--out',str(d/'final.mp4')]
    def run():
        render_chunks(cmd,dict(width=64,height=64,fps=30,durationInFrames=9),d/'cache',d/'final.mp4',3)
    with patch.object(clip_cache, 'check_clip', wraps=clip_cache.check_clip) as check:
        run()
        assert check.call_count == 4
        picture = (d/'final.mp4').read_bytes()
        check.reset_mock()
        run()
        assert check.call_count == 0
        (d/'final.mp4').write_bytes(b'incomplete')
        run()
        assert (d/'final.mp4').read_bytes() == picture
        assert script.with_suffix('.calls').read_text().splitlines() == ['0', '3', '6']
        sorted((d/'cache').rglob('*.mp4'))[1].write_bytes(b'incomplete')
        run()
        assert script.with_suffix('.calls').read_text().splitlines() == ['0', '3', '6', '3']
    print('PASS: cold validation, warm reuse, corrupt picture and corrupt chunk recovery')

# Simulate a cancelled process between verified ranges, then edit one caption.
with tempfile.TemporaryDirectory(dir=BUILD) as temp:
    d=Path(temp)
    script=d/'fixture.py'
    script.write_text("""import sys,subprocess
args=sys.argv
a,b=map(int,args[args.index('--frames')+1].split('-'))
subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=64x64:rate=30','-frames:v',str(b-a+1),'-c:v','libx264',args[args.index('--out')+1]],check=True)
""")
    import subprocess
    from vayy.paths import ENGINE
    seen=[]
    cmd=['python',str(script),'--out',str(d/'result.mp4')]
    timeline=dict(width=64,height=64,fps=30,durationInFrames=9,captions=[])
    def interrupted(args):
        if seen:
            raise InterruptedError("test interruption")
        seen.append(args[-1])
        subprocess.run(args,cwd=ENGINE,check=True)
    def record(args):
        seen.append(args[-1])
        subprocess.run(args,cwd=ENGINE,check=True)
    def run_with(runner):
        render_chunks(cmd,timeline,d/'cache',d/'result.mp4',3,runner=runner)
    try:
        run_with(interrupted)
    except InterruptedError:
        pass
    run_with(record)
    assert seen==['0-2','3-5','6-8'], seen
    timeline['captions']=[{'from':4,'to':6,'words':[]}]
    run_with(record)
    assert seen[-1]=='3-5' and len(seen)==4,seen
    print('PASS: interrupted continuation and selective invalidation')

    # Append directly to an older output without first rebuilding at its original length.
    seen.clear()
    timeline['durationInFrames'] = 12
    timeline['scenes'] = [{'from': 9, 'dur': 3, 'transitionIn': {'type': 'cut', 'dur': 0}}]
    render_chunks(cmd, timeline, d/'cache', d/'result.mp4', 3, runner=record, append_safe=True)
    assert seen == ['9-11'], seen

    # A one-frame flash can affect the next chunk through the layout audit.
    timeline['scenes'] = [{'from': 8, 'dur': 1, 'transitionIn': {'type': 'flash', 'dur': 1}}]
    seen.clear()
    render_chunks(cmd, timeline, d/'cache', d/'result.mp4', 3, runner=record, append_safe=True)
    assert seen == ['6-8', '9-11'], seen
    print('PASS: legacy adoption, chapter append and cross-chunk transition invalidation')
