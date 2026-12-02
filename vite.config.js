import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function versionedServiceWorker() {
  return {
    name: 'revendi-service-worker',
    apply: 'build',
    async writeBundle({ dir }, bundle) {
      const htmlPath = resolve(dir, 'index.html');
      const workerPath = resolve(dir, 'sw.js');
      const [html, worker] = await Promise.all([
        readFile(htmlPath, 'utf8'),
        readFile(workerPath, 'utf8'),
      ]);
      const assets = Object.keys(bundle).filter(name =>
        /\.(?:js|css)$/.test(name) || /^assets\/(?:cofre-apertura|llave-cofre)-/.test(name),
      ).sort();
      const version = createHash('sha256')
        .update(JSON.stringify([html, worker, assets]))
        .digest('hex').slice(0, 16);
      await Promise.all([
        writeFile(htmlPath, html.replace('</head>', `<meta name="revendi-build" content="${version}" />\n  </head>`)),
        writeFile(workerPath, worker.replace('const build = null;', `const build = ${JSON.stringify({ version, assets })};`)),
      ]);
    },
  };
}

export default defineConfig({ plugins: [react(), versionedServiceWorker()] });
