import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function inlineLoadingStyle() {
  return {
    name: 'revendi-loading-style',
    async transformIndexHtml(html) {
      const [css, icon] = await Promise.all([
        readFile(new URL('./src/shared/ui/section-loading.css', import.meta.url), 'utf8'),
        readFile(new URL('./src/shared/ui/loading-coins.png', import.meta.url)),
      ]);
      const assets = ":root { --section-loading-coins: url(data:image/png;base64," + icon.toString('base64') + "); }";
      return html.replace('<!-- revendi-loading-style -->', '<style>\n' + assets + '\n' + css + '</style>');
    },
  };
}

function securityPolicy(html, supabaseUrl) {
  const inlineHashes = tag => [...html.matchAll(new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">", "g"))]
    .map(([, code]) => "'sha256-" + createHash('sha256').update(code).digest('base64') + "'").join(" ");
  const backend = supabaseUrl ? new URL(supabaseUrl) : null;
  const connect = backend ? ' ' + backend.origin : '';
  return [
    "default-src 'self'",
    "script-src 'self' " + inlineHashes('script'),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "style-src-elem 'self' https://fonts.googleapis.com " + inlineHashes('style'),
    "style-src-attr 'unsafe-inline'",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:" + connect,
    "connect-src 'self'" + connect,
    "worker-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
}

function versionedServiceWorker(supabaseUrl) {
  return {
    name: 'revendi-service-worker',
    apply: 'build',
    async writeBundle({ dir }, bundle) {
      const htmlPath = resolve(dir, 'index.html');
      const workerPath = resolve(dir, 'sw.js');
      const headersPath = resolve(dir, '_headers');
      const [html, worker, headers] = await Promise.all([
        readFile(htmlPath, 'utf8'),
        readFile(workerPath, 'utf8'),
        readFile(headersPath, 'utf8'),
      ]);
      const assets = Object.keys(bundle).filter(name =>
        /\.(?:js|css)$/.test(name) || /^assets\/(?:cofre-apertura|llave-cofre|market-(?:actors|plaza))-/.test(name),
      ).sort();
      const version = createHash('sha256')
        .update(JSON.stringify([html, worker, headers, supabaseUrl, assets]))
        .digest('hex').slice(0, 16);
      await Promise.all([
        writeFile(htmlPath, html.replace('</head>', `<meta name="revendi-build" content="${version}" />\n  </head>`)),
        writeFile(headersPath, headers.trimEnd() + '\n  Content-Security-Policy: ' + securityPolicy(html, supabaseUrl) + '\n'),
        writeFile(workerPath, worker.replace('const build = null;', `const build = ${JSON.stringify({ version, assets })};`)),
      ]);
    },
  };
}

export default defineConfig(({ mode }) => {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = loadEnv(mode, process.cwd());
  const payload = key?.split('.')[1];
  let legacyRole;
  if (key?.startsWith('eyJ') && payload) {
    try { legacyRole = JSON.parse(Buffer.from(payload, 'base64url').toString()).role; }
    catch { throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY no es una clave válida.'); }
  }
  if (key?.startsWith('sb_secret_') || (legacyRole && legacyRole !== 'anon')) {
    throw new Error('Usa la clave pública de Supabase. Las claves privadas no pueden estar en VITE_SUPABASE_PUBLISHABLE_KEY.');
  }
  return {
    plugins: [react(), inlineLoadingStyle(), versionedServiceWorker(url)],
    build: { rollupOptions: { output: { manualChunks: { supabase: ['@supabase/supabase-js'] } } } },
  };
});
