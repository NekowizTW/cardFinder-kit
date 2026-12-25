// One shared Web Worker for the whole page; call(msg) resolves with the worker's reply for that message.
// Icon DB location: VITE_KIT_DATA (e.g. a Cloudflare dev bucket, needs CORS) or the dev server's local copy.
// Samples are the user's own screenshots and always come from the local copy.
const LOCAL = new URL('webdemo-data/screenshot-team/', document.baseURI).href;
const DATA = import.meta.env.VITE_KIT_DATA ? new URL(import.meta.env.VITE_KIT_DATA, document.baseURI).href : LOCAL;

let worker = null;
let seq = 0;
const pending = new Map();

export function call(msg) {
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      pending.get(data.id)?.(data);
      pending.delete(data.id);
    };
  }
  return new Promise((resolve) => {
    seq += 1;
    pending.set(seq, resolve);
    worker.postMessage({ ...msg, id: seq, data: DATA });
  });
}

export const samplesUrl = (file = 'manifest.json') => `${LOCAL}samples/${file}`;
