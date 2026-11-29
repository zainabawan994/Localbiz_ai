// Builds the app for Vercel using the Build Output API v3:
// https://vercel.com/docs/build-output-api/v3
//
//   .vercel/output/static/        the React app (from `vite build`)
//   .vercel/output/functions/api.func/   the Express API as one Node.js function
//   .vercel/output/config.json    routing: /api/* -> function, everything else -> React app
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.vercel', 'output');
const funcDir = path.join(out, 'functions', 'api.func');

rmSync(out, { recursive: true, force: true });

console.log('1/3 Building the frontend');
execSync('npx vite build frontend', { cwd: root, stdio: 'inherit' });
cpSync(path.join(root, 'dist'), path.join(out, 'static'), { recursive: true });

console.log('2/3 Bundling the API function');
mkdirSync(funcDir, { recursive: true });
await build({
  entryPoints: [path.join(root, 'server', 'vercel.ts')],
  outfile: path.join(funcDir, 'index.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  // Lets bundled CommonJS packages (express, pg, ...) call require() inside an ES module.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  // Optional native add-ons these packages try to load; they fall back without them.
  external: ['pg-native', 'bufferutil', 'utf-8-validate'],
  logLevel: 'warning',
});
writeFileSync(
  path.join(funcDir, '.vc-config.json'),
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 60 }, null, 2),
);

console.log('3/3 Writing routes');
writeFileSync(
  path.join(out, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '^/api(?:/.*)?$', dest: '/api' },
        { handle: 'filesystem' },
        // Every other path is a React route.
        { src: '^/.*$', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
);
console.log('Vercel build output ready in .vercel/output');
