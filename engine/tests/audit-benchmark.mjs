import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {selectComposition,renderStill} from '@remotion/renderer';
import {auditFrames,mergeAudits,sampleFrames,shardFrames} from '../audit.mjs';
assert.deepEqual(sampleFrames(1581,3).length,527);
assert.deepEqual(sampleFrames(13,3),[0,3,6,9,12]);
assert.throws(()=>sampleFrames(13,0));
assert.deepEqual(shardFrames(sampleFrames(13,3),0,2),[0,6,12]);
assert.deepEqual(shardFrames(sampleFrames(13,3),1,2),[3,9]);
assert.throws(()=>shardFrames([0],2,2));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'audit-regression-'));
try {
 const serveUrl=await bundle({entryPoint:path.resolve('tests/audit-fixture.tsx')});
 const chromiumOptions={gl:'swangle',enableMultiProcessOnLinux:true};
 const composition=await selectComposition({serveUrl,id:'AuditFixture',chromiumOptions});
 const frames=sampleFrames(composition.durationInFrames,3);
 const serial=[];
 const t0=Date.now();
 for(const frame of frames) {
   await renderStill({composition,serveUrl,chromiumOptions,frame,scale:.25,output:path.join(tmp,'old.png'),inputProps:{...composition.props,lite:true},onBrowserLog:l=>{if(l.text.includes('[OVERFLOW]'))serial.push(l.text);}});
 }
 const baseline=Date.now()-t0;
 const t1=Date.now();
 const actual=await auditFrames({serveUrl,chromiumOptions,composition,step:3,concurrency:2});
 const parallel=Date.now()-t1;
 const findings=rows=>[...new Set(rows.map(x=>JSON.parse(x.split('[OVERFLOW] ')[1]).frame))].sort((a,b)=>a-b);
 assert.deepEqual(findings(serial),[3,9]);
 assert.deepEqual(findings(actual.logs.map(l=>l.text)),findings(serial));
 assert.equal(actual.frames_checked,frames.length);
 const shards=[];
 for(const i of [0,1,2]) shards.push(await auditFrames({serveUrl,chromiumOptions,composition,step:3,concurrency:2,shard:[i,3],identity:'x'}));
 const merged=mergeAudits([shards[2],shards[0],shards[1]]);
 assert.equal(merged.frames_checked,actual.frames_checked);
 assert.deepEqual(merged.logs,actual.logs);
 assert.deepEqual(findings(merged.logs.map(l=>l.text)),[3,9]);
 assert.throws(()=>mergeAudits([shards[0],shards[1]]),/Missing or extra/);
 assert.throws(()=>mergeAudits([shards[0],shards[0],shards[1]]),/Duplicate/);
 assert.throws(()=>mergeAudits([shards[0],shards[1],{...shards[2],identity:'y'}]),/different inputs/);
 console.log(JSON.stringify({baseline_ms:baseline,batched_ms:parallel,frames:actual.frames_checked,findings:findings(serial)}));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
