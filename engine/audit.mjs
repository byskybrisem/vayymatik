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

// Interleaved shards keep every shard's mix of scenes equal; the union is exactly sampleFrames().
export const shardFrames = (frames, index, count) => {
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(index) || index < 0 || index >= count) throw new Error('Invalid audit shard');
  return frames.filter((_, i) => i % count === index);
};

const byText = (a, b) => a.text.localeCompare(b.text);

export function mergeAudits(parts) {
  if (!parts.length) throw new Error('No audit shards to merge');
  const {step, sampled_total: total, identity} = parts[0];
  const count = parts[0].shard?.[1];
  if (!Number.isSafeInteger(count) || parts.length !== count) throw new Error('Missing or extra audit shards');
  const seen = new Set();
  for (const part of parts) {
    if (part.step !== step || part.sampled_total !== total || part.identity !== identity || part.shard?.[1] !== count) throw new Error('Audit shards come from different inputs');
    if (seen.has(part.shard[0])) throw new Error('Duplicate audit shard');
    seen.add(part.shard[0]);
  }
  for (let i = 0; i < count; i++) if (!seen.has(i)) throw new Error('Missing audit shard');
  const frames_checked = parts.reduce((n, part) => n + part.frames_checked, 0);
  if (frames_checked !== total) throw new Error('Incomplete audit frame coverage');
  return {frames_checked, step, identity, logs: parts.flatMap(part => part.logs).sort(byText)};
}

export async function auditFrames({serveUrl, browserExecutable, chromiumOptions, composition, step=3, concurrency=2, shard=null, identity=null}) {
  const all = sampleFrames(composition.durationInFrames, step);
  const frames = shard ? shardFrames(all, shard[0], shard[1]) : all;
  if (!frames.length) throw new Error('Audit shard has no frames');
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
    logs.sort(byText);
    return {frames_checked: actual.length, step, ...(shard ? {shard, sampled_total: all.length, identity} : {}), logs};
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  if (args.merge) {
    const merged = mergeAudits(args.merge.split(',').map(f => JSON.parse(fs.readFileSync(f, 'utf8'))));
    fs.writeFileSync(args.out??'audit_log.json', JSON.stringify(merged,null,1));
    console.log(`[audit] ${merged.frames_checked} kare birleştirildi, ${merged.logs.length} bulgu`);
    process.exit(0);
  }
  const shard = args.shard ? args.shard.split('/').map(Number) : null;
  if (shard && (shard.length !== 2 || !Number.isSafeInteger(shard[0]) || !Number.isSafeInteger(shard[1]))) throw new Error('--shard I/N');
  const prepared = await prepare({inputProps:{lite:true}});
  const result = await auditFrames({...prepared, step:Number(args.step??3), concurrency:Number(args.concurrency??2), shard, identity:args.identity??null});
  fs.writeFileSync(args.out??'audit_log.json', JSON.stringify(result,null,1));
  console.log(`[audit] ${result.frames_checked} kare tarandı, ${result.logs.length} bulgu (${((Date.now()-t0)/1000).toFixed(0)} sn)`);
}
