// One shared Web Worker for the whole page. Jobs run one at a time in submission order, queued here (not in the
// worker), so a job can be cancelled: a waiting job is dropped; the running one is stopped by restarting the worker.
// The icon DB is downloaded once, here, and each new worker gets a copy of the same data (no network on restart,
// so the page keeps working offline once loaded).
// call(msg) -> { promise, cancel }; the promise resolves with the worker's reply, or { cancelled: true }.

// Icon DB location: VITE_KIT_DATA (e.g. a Cloudflare dev bucket, needs CORS) or the dev server's local copy.
// Samples are the user's own screenshots and always come from the local copy.
const LOCAL = new URL('webdemo-data/screenshot-team/', document.baseURI).href;
const DATA = import.meta.env.VITE_KIT_DATA ? new URL(import.meta.env.VITE_KIT_DATA, document.baseURI).href : LOCAL;

let data = null; // Promise<{ meta, bin, digits, fetchMs }>, downloaded once
const loadData = () => {
  data ??= (async () => {
    const t0 = performance.now();
    const [meta, bin, digits] = await Promise.all([
      fetch(`${DATA}icons.json`).then((r) => { if (!r.ok) throw new Error('icons.json'); return r.json(); }),
      fetch(`${DATA}icons.bin`).then((r) => { if (!r.ok) throw new Error('icons.bin'); return r.arrayBuffer(); }),
      fetch(`${DATA}digits.json`).then((r) => (r.ok ? r.json() : null)),
    ]);
    return { meta, bin, digits, fetchMs: Math.round(performance.now() - t0) };
  })();
  return data;
};

let worker = null;
let running = null; // { id, msg, resolve }
const queue = [];
let seq = 0;

function spawn() {
  const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker = w;
  // copied, not transferred: the page keeps the buffer for the next worker
  loadData().then((d) => w.postMessage({ type: 'load', ...d }), (err) => w.postMessage({ type: 'load', error: String(err?.message ?? err) }));
  worker.onmessage = ({ data }) => {
    if (data.id !== running?.id) return;
    const job = running;
    running = null;
    job.resolve(data);
    next();
  };
}

function next() {
  if (running || !queue.length) return;
  if (!worker) spawn();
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
  const promise = new Promise((resolve) => { job.resolve = resolve; });
  queue.push(job);
  next();
  return { promise, cancel: () => cancel(job) };
}

export const samplesUrl = (file = 'manifest.json') => `${LOCAL}samples/${file}`;
