import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The icon DB, digit templates and samples are derived from Fandom wiki icons: they stay outside this repo
// (WEBDEMO_DATA_DIR) and are served by the dev / preview server only, never copied into dist/.
const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), process.env.WEBDEMO_DATA_DIR ?? 'webdemo-data');
const PREFIX = '/webdemo-data/';
const TYPES = {
  '.json': 'application/json; charset=utf-8', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
};

function localData() {
  const serve = (req, res, next) => {
    const url = (req.url ?? '').split('?')[0];
    if (!url.startsWith(PREFIX)) { next(); return; }
    const file = path.join(DATA, decodeURIComponent(url.slice(PREFIX.length)));
    if (!file.startsWith(DATA + path.sep)) { res.statusCode = 403; res.end(); return; }
    fs.readFile(file, (err, body) => {
      if (err) { res.statusCode = 404; res.end(); return; }
      res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(body);
    });
  };
  return {
    name: 'local-webdemo-data',
    configureServer(server) { server.middlewares.use(serve); },
    configurePreviewServer(server) { server.middlewares.use(serve); },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), localData()],
  worker: { format: 'es' },
});
