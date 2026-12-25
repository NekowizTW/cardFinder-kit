// One shared Web Worker for the whole page; call(msg) resolves with the worker's reply for that message.
const DATA = new URL('webdemo-data/screenshot-team/', document.baseURI).href;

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

export const samplesUrl = (file = 'manifest.json') => `${DATA}samples/${file}`;
