import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { electrobunViteAliases } from '../.hutch/devkit/api/config/electrobun-vite.ts';

const server = await createServer({
  root: 'src/view',
  resolve: { alias: electrobunViteAliases(resolve('.hutch/devkit')) },
  server: { host: '127.0.0.1', port: 5173, cors: false },
  plugins: [
    react(),
    {
      name: 'desktop-dev',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html
            .replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i, '')
            .replace('src="./index.js"', 'type="module" src="./index.tsx"'),
      },
      configureServer(server) {
        server.middlewares.use('/brand.png', (_req, res) => {
          res.setHeader('Content-Type', 'image/png');
          res.end(readFileSync('output/brand.png'));
        });
        server.middlewares.use('/inter.woff2', (_req, res) => {
          res.setHeader('Content-Type', 'font/woff2');
          res.end(
            readFileSync(
              'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
            ),
          );
        });
      },
    },
  ],
});
await server.listen();
const url = server.resolvedUrls.local[0];
console.log('Desktop hot reload at', url);
const child = spawn(
  process.execPath,
  ['node_modules/electrobun/bin/electrobun.cjs', 'dev', '--watch'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      GNUTONIUM_DEV_URL: url,
      GNUTONIUM_CWD: process.cwd(),
      GNUTONIUM_ARGS: JSON.stringify(process.argv.slice(2)),
    },
  },
);
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => child.kill(sig));
child.once('exit', async (code) => {
  await server.close();
  process.exitCode = code ?? 0;
});
