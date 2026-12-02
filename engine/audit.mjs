// Same layout QA sample set, batched in one Remotion render instead of a browser per still.
import {renderFrames} from '@remotion/renderer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs, prepare} from './lib.mjs';

export const sampleFrames = (duration, step) => {
  if (!Number.isSafeInteger(duration) || duration < 1 || !Number.isSafeInteger(step) || step < 1) throw new Error('Invalid audit duration or step');
  return Array.from({length: Math.ceil(duration / step)}, (_, i) => i * step);
};

export async function auditFrames({serveUrl, browserExecutable, chromiumOptions, composition, step=3, concurrency=2}) {
  const frames = sampleFrames(composition.durationInFrames, step);
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error('Invalid audit concurrency');
  const logs = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vayy-audit-'));
  try {
    const result = await renderFrames({
      composition, serveUrl, browserExecutable, chromiumOptions,
      inputProps: {...composition.props, lite: true},
      frames, concurrency, scale: 0.25, imageFormat: 'png', outputDir: dir,
      imageSequencePattern: 'audit-[frame].[ext]',
      muted: true, licenseKey: 'free-license', timeoutInMilliseconds: 120000,
      onBrowserLog: l => {
        if (l.text.includes('[OVERFLOW]')) logs.push({type: l.type, text: l.text});
      },
    });
    const actual = fs.readdirSync(dir).filter(n => /^audit-\d+\.png$/.test(n)).map(n => Number(n.match(/\d+/)[0])).sort((a,b)=>a-b);
    if (actual.length !== frames.length || actual.some((f,i)=>f!==frames[i])) throw new Error('Incomplete or incorrect audit frame coverage');
    logs.sort((a,b)=>a.text.localeCompare(b.text));
    return {frames_checked: actual.length, step, logs};
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  const prepared = await prepare({inputProps:{lite:true}});
  const result = await auditFrames({...prepared, step:Number(args.step??3), concurrency:Number(args.concurrency??2)});
  fs.writeFileSync(args.out??'audit_log.json', JSON.stringify(result,null,1));
  console.log(`[audit] ${result.frames_checked} kare tarandı, ${result.logs.length} bulgu (${((Date.now()-t0)/1000).toFixed(0)} sn)`);
}
