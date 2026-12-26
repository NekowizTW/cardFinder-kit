// Web Worker: parses the icon DB the page hands over, decodes screenshots and runs the
// recogniser (lib/team.mjs). The first message of every worker is { type: 'load', meta, bin,
// digits, fetchMs } (or { type: 'load', error }); jobs wait for it. The page downloads the DB once
// and gives each new worker (after a cancel restarts it) the same data, so a restart needs no
// network.
import { loadDB } from './lib/identify.mjs';
import { analyze } from './lib/team.mjs';

let resolveLoad;
let rejectLoad;
const ready = new Promise((res, rej) => {
  resolveLoad = res;
  rejectLoad = rej;
});

function load({
  meta, bin, digits, fetchMs,
}) {
  const t1 = performance.now();
  const DB = loadDB(meta, bin);
  return {
    DB,
    digits,
    info: {
      icons: DB.n,
      built: meta.built,
      binBytes: bin.byteLength,
      fetchMs,
      parseMs: Math.round(performance.now() - t1),
      digits: !!digits,
    },
  };
}

async function decode(blob) {
  const bmp = await createImageBitmap(blob);
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const { data } = ctx.getImageData(0, 0, bmp.width, bmp.height);
  bmp.close();
  return { w: cv.width, h: cv.height, data };
}

self.onmessage = async ({ data: msg }) => {
  if (msg.type === 'load') {
    if (msg.error) rejectLoad(new Error(msg.error));
    else {
      try {
        resolveLoad(load(msg));
      } catch (err) {
        rejectLoad(err);
      }
    }
    return;
  }
  try {
    const { DB, digits, info } = await ready;
    if (msg.type === 'init') {
      self.postMessage({ id: msg.id, info });
      return;
    }
    if (msg.type === 'analyze') {
      const t0 = performance.now();
      const image = await decode(msg.blob);
      const decodeMs = Math.round(performance.now() - t0);
      const {
        layout, regions, flip, propSwap,
      } = msg;
      const result = analyze(DB, digits, image, {
        layout, regions, flip, propSwap,
      });
      result.timing.decodeMs = decodeMs;
      self.postMessage({ id: msg.id, result });
    }
  } catch (err) {
    self.postMessage({ id: msg.id, error: String(err?.message ?? err) });
  }
};
