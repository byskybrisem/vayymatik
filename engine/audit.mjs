// Yerleşim denetimi: lite modda her N. kareyi tarar, [OVERFLOW] kayıtlarını JSON'a yazar.
// Kullanım: node audit.mjs --step 3 --out ../build/x/audit_log.json
import {openBrowser, renderFrames} from '@remotion/renderer';
import fs from 'node:fs';
import {findBrowser, parseArgs, prepare} from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const step = Number(args.step ?? 3);
if (!Number.isSafeInteger(step) || step < 1) {
	throw new Error('--step pozitif bir tam sayı olmalı');
}

const browser = await openBrowser('chrome', {
	browserExecutable: findBrowser(),
	chromiumOptions: {gl: 'swangle', enableMultiProcessOnLinux: true},
});
try {
	const {serveUrl, browserExecutable, chromiumOptions, composition} = await prepare({
		inputProps: {lite: true},
		puppeteerInstance: browser,
	});
	const logs = [];
	const t0 = Date.now();
	let n = 0;
	await renderFrames({
		composition,
		serveUrl,
		everyNthFrame: step,
		concurrency: 1,
		imageFormat: 'png',
		outputDir: null,
		scale: 0.25,
		browserExecutable,
		chromiumOptions,
		puppeteerInstance: browser,
		inputProps: {...composition.props, lite: true},
		onStart: () => {},
		onFrameBuffer: () => {},
		onFrameUpdate: (framesRendered) => { n = framesRendered; },
		onBrowserLog: (l) => {
			if (l.text.includes('[OVERFLOW]')) logs.push({type: l.type, text: l.text});
		},
	});
	if (n !== Math.ceil(composition.durationInFrames / step)) {
		throw new Error('Yerleşim denetimi beklenen kare sayısına ulaşmadı');
	}
	fs.writeFileSync(args.out ?? 'audit_log.json', JSON.stringify({frames_checked: n, step, logs}, null, 1));
	console.log(`[audit] ${n} kare tarandı, ${logs.length} bulgu (${((Date.now() - t0) / 1000).toFixed(0)} sn)`);
} finally {
	await browser.close({silent: true});
}
