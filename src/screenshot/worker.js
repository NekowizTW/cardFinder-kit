// Web Worker: loads the icon DB once, decodes screenshots and runs the recogniser (lib/team.mjs).
// Every message carries `data`: the absolute URL of the data folder (icons.json, icons.bin, digits.json).
import { loadDB } from './lib/identify.mjs';
import { analyze } from './lib/team.mjs';

let ready = null;

async function load(DATA) {
  const t0 = performance.now();
  const [meta, bin, digits] = await Promise.all([
    fetch(`${DATA}icons.json`).then((r) => { if (!r.ok) throw new Error('icons.json'); return r.json(); }),
    fetch(`${DATA}icons.bin`).then((r) => { if (!r.ok) throw new Error('icons.bin'); return r.arrayBuffer(); }),
    fetch(`${DATA}digits.json`).then((r) => (r.ok ? r.json() : null)),
  ]);
  const t1 = performance.now();
  const DB = loadDB(meta, bin);
  return { DB, digits, info: { icons: DB.n, built: meta.built, binBytes: bin.byteLength, fetchMs: Math.round(t1 - t0), parseMs: Math.round(performance.now() - t1), digits: !!digits } };
}

async function decode(blob) {
  const bmp = await createImageBitmap(blob);
  const cv = new OffscreenCanvas(bmp.width, bmp.height), ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const { data } = ctx.getImageData(0, 0, bmp.width, bmp.height);
  bmp.close();
  return { w: cv.width, h: cv.height, data };
}

self.onmessage = async ({ data: msg }) => {
  try {
    ready ??= load(msg.data);
    const { DB, digits, info } = await ready;
    if (msg.type === 'init') { self.postMessage({ id: msg.id, info }); return; }
    if (msg.type === 'analyze') {
      const t0 = performance.now();
      const image = await decode(msg.blob);
      const decodeMs = Math.round(performance.now() - t0);
      const result = analyze(DB, digits, image, { layout: msg.layout, regions: msg.regions, flip: msg.flip });
      result.timing.decodeMs = decodeMs;
      self.postMessage({ id: msg.id, result });
    }
  } catch (err) {
    self.postMessage({ id: msg.id, error: String(err?.message ?? err) });
  }
};
