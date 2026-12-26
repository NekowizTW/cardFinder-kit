import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// In production the snapshot data comes from VITE_KIT_DATA (see README). In dev / preview,
// /kit-data/ serves the same files from the data repo's build output (KIT_DATA_DIR, default
// ../cardfinder-kit-data/dist). Sample screenshots are never part of that output:
// /kit-data/screenshot-team/samples/ is served only from KIT_SAMPLES_DIR, set in the git-ignored
// .env.local. Nothing here is copied into dist/.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREFIX = '/kit-data/';
const SAMPLES = 'screenshot-team/samples/';
const TYPES = {
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function localData(dataDir, samplesDir) {
  const serve = (req, res, next) => {
    const url = (req.url ?? '').split('?')[0];
    if (!url.startsWith(PREFIX)) {
      next();
      return;
    }
    const rel = decodeURIComponent(url.slice(PREFIX.length));
    const [root, sub] = rel.startsWith(SAMPLES)
      ? [samplesDir, rel.slice(SAMPLES.length)]
      : [dataDir, rel];
    const file = root && path.resolve(root, sub);
    if (!file || !file.startsWith(root + path.sep)) {
      res.statusCode = root ? 403 : 404;
      res.end();
      return;
    }
    fs.readFile(file, (err, body) => {
      if (err) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
      res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'no-cache');
      res.end(body);
    });
  };
  return {
    name: 'local-kit-data',
    configureServer(server) {
      server.middlewares.use(serve);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, HERE, 'KIT_');
  const dataDir = path.resolve(HERE, env.KIT_DATA_DIR || '../cardfinder-kit-data/dist');
  const samplesDir = env.KIT_SAMPLES_DIR ? path.resolve(HERE, env.KIT_SAMPLES_DIR) : null;
  return {
    base: './',
    plugins: [react(), localData(dataDir, samplesDir)],
    worker: { format: 'es' },
  };
});
