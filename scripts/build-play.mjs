/**
 * Builds the play version: one web page holding the whole app, the server code and sample people. It needs no
 * server and no accounts, so it can be opened anywhere, including inside a frame on another site.
 *
 *   npm run build:play     writes play/index.html
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
// With .ts on purpose: plain Node loads this file.
import { brand } from '../packages/shared/src/brand.ts';

const root = join(import.meta.dirname, '..');
const built = join(root, 'play/build');
rmSync(built, { recursive: true, force: true });
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', built], {
  cwd: join(root, 'apps/mobile'),
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_PLAY: 'on', EXPO_PUBLIC_BACKEND: 'emulator', EXPO_PUBLIC_CALL_UI: 'local', EXPO_PUBLIC_CALL_MEDIA: 'local' },
});

const page = readFileSync(join(built, 'index.html'), 'utf8');
const scripts = [...page.matchAll(/<script src="([^"]+)"/g)].map((m) => readFileSync(join(built, m[1]), 'utf8'));
if (!scripts.length) throw new Error('The web build has no scripts.');

const TYPES = { '.ttf': 'font/ttf', '.png': 'image/png' };
const inlined = (path) => {
  const type = TYPES[extname(path)];
  if (!type) throw new Error(`Don't know how to put ${path} inside the page.`);
  return `"data:${type};base64,${readFileSync(join(built, path)).toString('base64')}"`;
};
const ready = scripts
  .map((js) =>
    js
      // The page may be shown under any address, and may not be allowed to change it. So the app gets its own.
      .replace(/\bwindow\.(location|history)\b/g, 'window.__app.$1')
      .replace(/(?<![\w$.'"])location\.(?=href|origin|pathname|protocol)/g, 'window.__app.location.')
      .replace(/"(\/assets\/[^"]+)"/g, (_, path) => inlined(path))
      .replace(/<\/(script)/gi, '<\\/$1'),
  )
  .map((js) => `<script>${js}</script>`)
  .join('\n');
if (/["'`]\/assets\//.test(ready)) throw new Error('Something in the page still loads a separate file.');

/** An address bar and a history that exist only in memory. */
const ownAddress = () => {
  const real = window.location;
  const origin = 'https://play.invalid';
  const entries = [{ state: null, path: '/' }];
  let at = 0;
  const url = () => new URL(entries[at].path, origin);
  const location = {
    origin,
    protocol: 'https:',
    host: 'play.invalid',
    hostname: 'play.invalid',
    get href() { return url().href; },
    get pathname() { return url().pathname; },
    get search() { return url().search; },
    get hash() { return url().hash; },
    reload: () => real.reload(),
    replace: () => undefined,
    toString: () => url().href,
  };
  const history = {
    get state() { return entries[at].state; },
    get length() { return entries.length; },
    pushState(state, _, path) { entries.splice(++at, Infinity, { state, path: path ?? '/' }); },
    replaceState(state, _, path) { entries[at] = { state, path: path ?? entries[at].path }; },
    go(n) {
      if (!entries[at + n]) return;
      at += n;
      setTimeout(() => window.dispatchEvent(new PopStateEvent('popstate', { state: entries[at].state })), 0);
    },
    back() { this.go(-1); },
    forward() { this.go(1); },
  };
  window.__app = { location, history };
};

writeFileSync(
  join(root, 'play/index.html'),
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${brand.name}</title>
<meta name="claude:search" content="A version of the ${brand.name} app to play with on a phone. ${brand.name} calls you and a friend at the same surprise moment once a day, for five minutes. This one runs by itself with sample friends who pick up. There is no real audio and nothing is sent anywhere.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${brand.name}">
<link rel="icon" href="data:image/x-icon;base64,${readFileSync(join(built, 'favicon.ico')).toString('base64')}">
<style>
html, body { height: 100%; margin: 0; }
body { overflow: hidden; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }
#root { display: flex; height: 100%; flex: 1; }
</style>
</head>
<body>
<div id="root"></div>
<script>(${ownAddress})();</script>
${ready}
</body>
</html>
`,
);
console.log(`play/index.html is ready, ${(readFileSync(join(root, 'play/index.html')).length / 1e6).toFixed(1)} MB.`);
