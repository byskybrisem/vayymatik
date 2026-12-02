import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {selectComposition,renderStill} from '@remotion/renderer';
import {auditFrames,sampleFrames} from '../audit.mjs';
assert.deepEqual(sampleFrames(1581,3).length,527);
assert.deepEqual(sampleFrames(13,3),[0,3,6,9,12]);
assert.throws(()=>sampleFrames(13,0));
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
 console.log(JSON.stringify({baseline_ms:baseline,batched_ms:parallel,frames:actual.frames_checked,findings:findings(serial)}));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
