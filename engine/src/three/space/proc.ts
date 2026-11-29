// Gezegen dokuları: tamamen koddan, tohumlu 3B gürültüyle (kutup/dikiş bozulması yok). Dış görsel yok → lisans sorunu yok.
// Satürn bandları, Ay kraterleri, bulutlar ve halka profili (C/B/A halkaları, Cassini ve Encke aralıkları) deterministiktir.
import * as THREE from 'three';
import {rng} from '../core/math';

const memo = new Map<string, THREE.Texture>();
const once = (key: string, make: () => THREE.Texture) => {
	let t = memo.get(key);
	if (!t) {
		t = make();
		memo.set(key, t);
	}
	return t;
};

// ---- 3B değer gürültüsü (tamsayı hash) ----
const hash3 = (x: number, y: number, z: number, s: number) => {
	let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(s, 1274126177)) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967296;
};
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const vnoise3 = (x: number, y: number, z: number, s = 1) => {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	const zi = Math.floor(z);
	const xf = fade(x - xi);
	const yf = fade(y - yi);
	const zf = fade(z - zi);
	const l = (a: number, b: number, t: number) => a + (b - a) * t;
	const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz, s);
	return l(l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf), l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf), zf);
};
export const fbm3 = (x: number, y: number, z: number, oct = 4, s = 1) => {
	let a = 0.5;
	let f = 1;
	let sum = 0;
	let norm = 0;
	for (let i = 0; i < oct; i++) {
		sum += a * vnoise3(x * f, y * f, z * f, s + i * 17);
		norm += a;
		a *= 0.5;
		f *= 2.03;
	}
	return sum / norm;
};

const canvas = (w: number, h: number) => {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return [c, c.getContext('2d') as CanvasRenderingContext2D] as const;
};

const tex = (c: HTMLCanvasElement, srgb = true) => {
	const t = new THREE.CanvasTexture(c);
	if (srgb) t.colorSpace = THREE.SRGBColorSpace;
	t.wrapS = THREE.RepeatWrapping;
	t.wrapT = THREE.ClampToEdgeWrapping;
	t.anisotropy = 8;
	t.generateMipmaps = true;
	t.minFilter = THREE.LinearMipmapLinearFilter;
	t.needsUpdate = true;
	return t;
};

const hex = (s: string): [number, number, number] => {
	const n = parseInt(s.replace('#', ''), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const ramp = (stops: [number, string][], v: number): [number, number, number] => {
	const x = Math.min(1, Math.max(0, v));
	for (let i = 0; i < stops.length - 1; i++) {
		if (x <= stops[i + 1][0]) {
			const p = (x - stops[i][0]) / Math.max(1e-6, stops[i + 1][0] - stops[i][0]);
			const a = hex(stops[i][1]);
			const b = hex(stops[i + 1][1]);
			return [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
		}
	}
	return hex(stops[stops.length - 1][1]);
};

/** Küresel (eşdikdörtgen) doku: her piksel için yön vektörüyle piksel rengi üretir. */
const sphereTexture = (w: number, h: number, shade: (x: number, y: number, z: number, lat: number, lon: number) => [number, number, number, number?]) => {
	const [c, g] = canvas(w, h);
	const img = g.createImageData(w, h);
	for (let j = 0; j < h; j++) {
		const lat = (0.5 - (j + 0.5) / h) * Math.PI;
		const cl = Math.cos(lat);
		const sl = Math.sin(lat);
		for (let i = 0; i < w; i++) {
			const lon = ((i + 0.5) / w) * Math.PI * 2;
			const [r, gg, b, a] = shade(cl * Math.cos(lon), sl, cl * Math.sin(lon), lat, lon);
			const k = (j * w + i) * 4;
			img.data[k] = r;
			img.data[k + 1] = gg;
			img.data[k + 2] = b;
			img.data[k + 3] = a ?? 255;
		}
	}
	g.putImageData(img, 0, 0);
	return c;
};

/** Satürn: enlem bantları (NSSDC/Cassini renk aralığı: krem, bal, kahve) + dalgalı sınırlar + kutup soğuk tonu. */
export const saturnTexture = () =>
	once('saturn', () => {
		const stops: [number, string][] = [
			[0.0, '#7d6847'],
			[0.22, '#a88a5a'],
			[0.45, '#d2b681'],
			[0.7, '#ebdcae'],
			[1.0, '#f6ecd0'],
		];
		const c = sphereTexture(2048, 1024, (x, y, z, lat) => {
			const v = lat / (Math.PI / 2); // -1..1
			const warp = (fbm3(x * 5 + 3, y * 18, z * 5, 3, 5) - 0.5) * 0.045 + (fbm3(x * 14, y * 40, z * 14, 3, 9) - 0.5) * 0.012;
			const q = v + warp;
			let b = 0.52 + 0.2 * Math.sin(q * 61 + 1.3) + 0.14 * Math.sin(q * 27 + 0.4) + 0.08 * Math.sin(q * 139 + 2.1) + 0.2 * (fbm3(0, q * 22, 0, 3, 3) - 0.5);
			// ekvator parlak kuşak
			b += 0.12 * Math.exp(-Math.pow(q / 0.22, 2));
			const [r, g, bl] = ramp(stops, b);
			const polar = Math.max(0, (Math.abs(v) - 0.62) / 0.38);
			const k = polar * polar * 0.62;
			const pr = 120;
			const pg = 128;
			const pb = 138;
			const n = 0.92 + 0.16 * fbm3(x * 30, y * 30, z * 30, 2, 11);
			return [(r * (1 - k) + pr * k) * n, (g * (1 - k) + pg * k) * n, (bl * (1 - k) + pb * k) * n];
		});
		return tex(c);
	});

/** Ay: yüksek-albedo yaylalar, koyu maria ve tohumlu kraterler. */
export const moonTexture = () =>
	once('moon', () => {
		const c = sphereTexture(1024, 512, (x, y, z) => {
			const big = fbm3(x * 2.2 + 9, y * 2.2, z * 2.2, 4, 21);
			const maria = Math.min(1, Math.max(0, (big - 0.52) * 4.2));
			const fine = 0.78 + 0.34 * fbm3(x * 26, y * 26, z * 26, 4, 5);
			const base = (150 - 62 * maria) * fine;
			return [base * 1.02, base, base * 0.96];
		});
		const g = c.getContext('2d') as CanvasRenderingContext2D;
		const r = rng(77);
		for (let i = 0; i < 520; i++) {
			const x = r() * 1024;
			const y = 40 + r() * 432;
			const rad = 1.6 + Math.pow(r(), 3.2) * 18;
			const stretch = 1 / Math.max(0.35, Math.cos((0.5 - y / 512) * Math.PI));
			for (const dx of [0, -1024, 1024]) {
				const grd = g.createRadialGradient(x + dx, y, rad * 0.15, x + dx, y, rad * 1.25);
				grd.addColorStop(0, 'rgba(40,40,40,0.28)');
				grd.addColorStop(0.72, 'rgba(70,70,70,0.14)');
				grd.addColorStop(0.9, 'rgba(235,235,230,0.30)');
				grd.addColorStop(1, 'rgba(235,235,230,0)');
				g.save();
				g.translate(x + dx, y);
				g.scale(stretch, 1);
				g.translate(-(x + dx), -y);
				g.fillStyle = grd;
				g.beginPath();
				g.arc(x + dx, y, rad * 1.25, 0, Math.PI * 2);
				g.fill();
				g.restore();
			}
		}
		return tex(c);
	});

/** Bulut örtüsü (R kanalı = opaklık). Dünya'nın Blue Marble dokusunun üstüne biner. */
export const cloudTexture = () =>
	once('clouds', () => {
		const c = sphereTexture(1024, 512, (x, y, z) => {
			const n = fbm3(x * 4.6 + 2, y * 5.2, z * 4.6, 5, 41);
			const band = 0.55 + 0.45 * Math.cos(y * 4.2);
			const a = Math.min(1, Math.max(0, (n - 0.575 + (band - 0.6) * 0.15) * 4.4)) * 0.9;
			const v = a * 255;
			return [v, v, v];
		});
		return tex(c, false);
	});

/** Satürn halkaları: yarıçap boyunca 1B profil. u=0 → 1.2386 R (C iç), u=1 → 2.2700 R (A dış). RGBA, sRGB. */
export const RING_IN = 1.2386; // C halkası iç kenarı ≈ 74.658 km / 60.268 km
export const RING_OUT = 2.27; // A halkası dış kenarı ≈ 136.775 km / 60.268 km
export const ringTexture = () =>
	once('ring', () => {
		const W = 2048;
		const data = new Uint8Array(W * 4);
		const rr = rng(5);
		for (let i = 0; i < W; i++) {
			const u = i / (W - 1);
			const R = RING_IN + u * (RING_OUT - RING_IN);
			let a = 0;
			let col = hex('#8b8171');
			if (R < 1.527) {
				// C halkası: soluk, gri-kahve
				a = 0.1 + 0.12 * ((R - 1.2386) / 0.29);
				col = hex('#857a6a');
			} else if (R < 1.951) {
				// B halkası: en parlak, yoğun
				const p = (R - 1.527) / 0.424;
				a = 0.62 + 0.3 * Math.sin(p * 3.1) * 0.5 + 0.2 * p;
				col = [196 + 22 * p, 170 + 24 * p, 128 + 22 * p];
			} else if (R < 2.026) {
				// Cassini aralığı
				a = 0.05;
				col = hex('#7a7165');
			} else {
				// A halkası
				const p = (R - 2.026) / 0.244;
				a = 0.55 - 0.1 * p;
				col = hex('#cdbb98');
				if (R > 2.205 && R < 2.223) a *= 0.12; // Encke aralığı
			}
			// ince halkacık dokusu
			const f = 0.8 + 0.2 * Math.sin(u * 330 + Math.sin(u * 41) * 2) * Math.sin(u * 127 + 1);
			a *= Math.max(0.45, f * (0.92 + 0.16 * rr()));
			a = Math.min(0.97, Math.max(0, a));
			data[i * 4] = col[0];
			data[i * 4 + 1] = col[1];
			data[i * 4 + 2] = col[2];
			data[i * 4 + 3] = Math.round(a * 255);
		}
		const t = new THREE.DataTexture(data, W, 1, THREE.RGBAFormat);
		t.colorSpace = THREE.SRGBColorSpace;
		t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
		t.magFilter = THREE.LinearFilter;
		t.minFilter = THREE.LinearMipmapLinearFilter;
		t.generateMipmaps = true;
		t.needsUpdate = true;
		return t;
	});
