// The whole app on this computer: emulators, eight demo people and the web app.
// npm run demo          Ctrl+C stops everything
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'apps/mobile/dist');
const WEB_PORT = 4173;
const PORTS = { 'the web app': WEB_PORT, 'sign-in': 9099, 'the database': 8080, 'the server': 5001, 'the website': 5002 };
const forTests = process.argv.includes('--for-tests');

const stop = (message) => {
  console.error(`\n${message}\n`);
  process.exit(1);
};

const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (major < 24 || (major === 24 && minor < 12))
  stop(`This needs Node 24.12 or later. You have ${process.versions.node}. Get it from https://nodejs.org`);

const java = spawnSync('java', ['-version'], { encoding: 'utf8' });
const javaVersion = Number(/version "(\d+)/.exec(java.stderr ?? '')?.[1] ?? 0);
if (javaVersion < 21)
  stop(
    'The local database needs Java 21 or later. Download it from https://adoptium.net, install it, ' +
      'open a new terminal window and try again.',
  );

const inUse = (port) =>
  new Promise((resolve) => {
    const s = connect(port, '127.0.0.1');
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('error', () => resolve(false));
  });
for (const [what, port] of Object.entries(PORTS))
  if (await inUse(port))
    stop(`Port ${port}, used for ${what}, is taken. Is the demo already running in another window?`);

const newest = (dir) =>
  readdirSync(dir, { withFileTypes: true }).reduce((max, e) => {
    const path = join(dir, e.name);
    return Math.max(max, e.isDirectory() ? newest(path) : statSync(path).mtimeMs);
  }, 0);
const run = (args, cwd = root) => {
  const r = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' });
  if (r.status !== 0) stop('That step failed. The reason is just above.');
};
const bin = (name) => join(root, 'node_modules', name);

const built = existsSync(join(dist, 'index.html')) ? statSync(join(dist, 'index.html')).mtimeMs : 0;
const sources = ['apps/mobile/src', 'packages/shared/src'].map((d) => newest(join(root, d)));
if (built < Math.max(...sources, statSync(join(root, 'scripts/demo-people.mjs')).mtimeMs)) {
  console.log('Building the web app. This takes a minute or two the first time.');
  run([bin('expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', 'dist'], join(root, 'apps/mobile'));
}
console.log('Building the server.');
run(['build.mjs'], join(root, 'functions'));
run(['scripts/build-site.mjs']);

console.log('Starting the emulators.');
const emulators = spawn(
  process.execPath,
  [bin('firebase-tools/lib/bin/firebase.js'), 'emulators:start', '--project', 'demo-friendcall', '--only', 'auth,firestore,functions,hosting'],
  { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WEB_ORIGIN: `http://localhost:${WEB_PORT}` } },
);
let closing = false;
const finish = (code) => {
  if (closing) return;
  closing = true;
  clearInterval(ticking);
  web.close();
  web.closeAllConnections();
  // The emulators need a moment to shut down their own Java process.
  emulators.once('exit', () => process.exit(code));
  if (emulators.exitCode !== null) process.exit(code);
  emulators.kill('SIGINT');
};
// Whatever goes wrong here, never leave the emulators running on their own.
process.on('exit', () => emulators.kill('SIGINT'));
process.on('SIGINT', () => finish(0));
process.on('SIGTERM', () => finish(0));

let ticking;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
};
const web = createServer((req, res) => {
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname));
  } catch {
    res.writeHead(400).end();
    return;
  }
  let file = join(dist, path);
  // Anything that isn't a file is a screen inside the app.
  if (!file.startsWith(dist + sep) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  const stream = createReadStream(file);
  stream.once('open', () => {
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    stream.pipe(res);
  });
  // The web app may be rebuilt while this runs.
  stream.once('error', () => res.writeHead(404).end());
});

let log = '';
await new Promise((resolve) => {
  const read = (chunk) => {
    const text = chunk.toString();
    log = (log + text).slice(-20_000);
    if (process.env.DEMO_LOGS) process.stdout.write(text);
    if (/All emulators ready/.test(log)) resolve();
  };
  emulators.stdout.on('data', read);
  emulators.stderr.on('data', read);
  emulators.once('exit', (code) => {
    if (closing) return;
    console.error(log);
    stop(`The emulators stopped (code ${code}). The reason is above.`);
  });
});

const seed = spawnSync(process.execPath, ['scripts/seed.mjs'], {
  cwd: root,
  encoding: 'utf8',
  env: { ...process.env, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' },
});
if (seed.status !== 0) {
  console.error(seed.stdout, seed.stderr);
  finish(1);
}

// Google's scheduler doesn't run here, so this stands in for it.
const tick = () =>
  fetch('http://127.0.0.1:5001/demo-friendcall/us-central1/devTick', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"data":{}}',
  }).catch(() => {});
if (!forTests) {
  await tick();
  ticking = setInterval(tick, 30_000);
}

web.listen(WEB_PORT, '127.0.0.1', () => {
  console.log(`
Ready: http://localhost:${WEB_PORT}

See two phones side by side:
  1. Open that address in two separate browser windows. Each window is its own phone.
  2. In the first, choose "Get started" and sign in as Maya. In the second, sign in as Marcus.
  3. In Maya's window, press the small grey tab on the right edge to open the developer tools.
     Choose Marcus, choose "Do nothing", and press "Call me now". Both windows ring.

Alone? Leave it on "Answer" and the demo friend picks up by itself.
"Fast calls" makes a whole call last 15 seconds instead of 5 minutes.

The public website is at http://localhost:5002

Everything is local and is wiped when you stop. Press Ctrl+C to stop.`);
});
