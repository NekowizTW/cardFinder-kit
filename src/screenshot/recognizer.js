// One shared Web Worker for the whole page. Jobs run one at a time in submission order, queued here
// (not in the worker), so a job can be cancelled: a waiting job is dropped; the running one is
// stopped by restarting the worker. The icon DB is downloaded once, here, and each new worker gets
// a copy of the same data (no network on restart, so the page keeps working offline once loaded).
// call(msg) -> { promise, cancel }; the promise resolves with the worker's reply, or { cancelled:
// true }.

import { DATA_FETCH, dataUrl, localDataUrl } from '../data';

// Icon DB location: screenshot-team/ under the data root (src/data.js).
const DB = (file) => dataUrl(`screenshot-team/${file}`);

let data = null; // Promise<{ meta, bin, digits, fetchMs }>, downloaded once
const loadData = () => {
  data ??= (async () => {
    const t0 = performance.now();
    const [meta, bin, digits] = await Promise.all([
      fetch(DB('icons.json'), DATA_FETCH).then((r) => {
        if (!r.ok) throw new Error('icons.json');
        return r.json();
      }),
      fetch(DB('icons.bin'), DATA_FETCH).then((r) => {
        if (!r.ok) throw new Error('icons.bin');
        return r.arrayBuffer();
      }),
      fetch(DB('digits.json'), DATA_FETCH).then((r) => (r.ok ? r.json() : null)),
    ]);
    return {
      meta, bin, digits, fetchMs: Math.round(performance.now() - t0),
    };
  })();
  return data;
};

let worker = null;
let running = null; // { id, msg, resolve }
const queue = [];
let seq = 0;

function next() {
  if (running || !queue.length) return;
  if (!worker) {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker = w;
    // copied, not transferred: the page keeps the buffer for the next worker
    const load = (d) => w.postMessage({ type: 'load', ...d });
    const fail = (err) => w.postMessage({ type: 'load', error: String(err?.message ?? err) });
    loadData().then(load, fail);
    w.onmessage = ({ data: reply }) => {
      if (reply.id !== running?.id) return;
      const job = running;
      running = null;
      job.resolve(reply);
      next();
    };
  }
  running = queue.shift();
  worker.postMessage({ ...running.msg, id: running.id });
}

function cancel(job) {
  const i = queue.indexOf(job);
  if (i >= 0) queue.splice(i, 1);
  else if (running === job) {
    worker.terminate();
    worker = null;
    running = null;
  } else return; // already finished
  job.resolve({ cancelled: true });
  next();
}

export function call(msg) {
  seq += 1;
  const job = { id: seq, msg, resolve: null };
  const promise = new Promise((resolve) => {
    job.resolve = resolve;
  });
  queue.push(job);
  next();
  return { promise, cancel: () => cancel(job) };
}

export const samplesUrl = (file = 'manifest.json') => (
  localDataUrl(`screenshot-team/samples/${file}`)
);
