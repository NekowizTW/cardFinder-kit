// Where the data that changes with each wiki snapshot comes from: VITE_KIT_DATA (the Cloudflare
// folder, which must allow this page's origin by CORS) or, without it, the dev / preview server's
// /kit-data/. Both hold:
//   screenshot-team/  icons.json, icons.bin, digits.json
//   effects-filter/   core.json, skills-<slot>.json, card-details.json
// The files keep their names across snapshots, so fetches revalidate (cache: 'no-cache'): unchanged
// data costs a 304.
const LOCAL_ROOT = new URL('kit-data/', document.baseURI).href;
const ROOT = import.meta.env.VITE_KIT_DATA
  ? new URL(import.meta.env.VITE_KIT_DATA, document.baseURI).href
  : LOCAL_ROOT;

export const dataUrl = (file) => new URL(file, ROOT).href;

// The sample screenshots are the user's own and are never uploaded: always the local copy.
export const localDataUrl = (file) => new URL(file, LOCAL_ROOT).href;

export const DATA_FETCH = { cache: 'no-cache' };
