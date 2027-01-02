// Takes the App Store pictures on a Mac, from the real app running in an iPhone simulator with made-up people.
// The "pictures" job in .github/workflows/phones.yml builds the app and runs this:
//   node scripts/take-shots.mjs PATH/TO/The.app BUNDLE-ID OUTPUT-FOLDER "Pro Max" "Pro"
// "Pro Max" means the newest iPhone called that. The store wants one large and one medium size.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

/** What the App Store page shows, in order. The ringing screen is the phone's own, so it isn't one of them. */
const SHOTS = ['home-waiting', 'call-active', 'call-starter', 'after-talked-five', 'feed', 'hours', 'recap'];
const PORT = 8099; // Also in EXPO_PUBLIC_SHOTS.
/** How long one screen may take. The first also has to wait for the app to start. */
const PATIENCE_MS = Number(process.env.SHOT_PATIENCE_MS ?? 60_000);

const [app, bundleId, out, ...phones] = process.argv.slice(2);
if (!phones.length) throw new Error('Say which app, its bundle ID, where to save, and which phones.');
const sim = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1e8 });
const maybe = (task) => {
  try {
    return task();
  } catch (e) {
    return `(${e.message.split('\n')[0]})`;
  }
};

/** Says why the app went quiet: its own errors, and the newest crash report. */
const explain = (udid) => {
  const errors = maybe(() => sim('spawn', udid, 'log', 'show', '--last', '2m', '--style', 'compact', '--predicate',
    `processImagePath CONTAINS "${basename(app)}" AND (messageType == error OR messageType == fault OR subsystem BEGINSWITH "com.facebook.react")`));
  console.log('What the app logged:\n' + errors.split('\n').slice(-40).map((l) => l.slice(0, 600)).join('\n'));
  const folder = join(homedir(), 'Library/Logs/DiagnosticReports');
  const reports = maybe(() => readdirSync(folder).filter((f) => f.endsWith('.ips')).map((f) => join(folder, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs));
  console.log('Newest crash report:\n' + (Array.isArray(reports) && reports[0] ? readFileSync(reports[0], 'utf8').slice(0, 9000) : 'none'));
};

const all = Object.values(JSON.parse(sim('list', 'devices', 'available', '--json')).devices).flat();
console.log('Simulators here:', [...new Set(all.map((d) => d.name))].join(', '));
const missing = [];
for (const phone of phones) {
  const number = (d) => Number(new RegExp(`^iPhone (\\d+) ${phone}$`).exec(d.name)?.[1] ?? 0);
  const device = all.filter(number).sort((a, b) => number(b) - number(a))[0];
  if (!device) throw new Error(`There is no simulator for an iPhone ${phone}.`);
  console.log(`Using ${device.name} for ${phone}.`);
  sim('bootstatus', device.udid, '-b');
  sim('ui', device.udid, 'appearance', 'light');
  sim('status_bar', device.udid, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100', '--wifiBars', '3', '--cellularBars', '4');
  sim('install', device.udid, app);
  const folder = join(out, device.name.toLowerCase().replaceAll(' ', '-'));
  mkdirSync(folder, { recursive: true });
  // App Store Connect refuses pictures with see-through parts.
  const shoot = (name) => sim('io', device.udid, 'screenshot', '--type=png', '--mask=ignored', join(folder, `${name}.png`));

  await new Promise((resolve, reject) => {
    let at = -1; // The screen that is up. -1 is the empty start.
    let timer;
    const start = () => {
      maybe(() => sim('terminate', device.udid, bundleId));
      sim('launch', device.udid, bundleId);
    };
    const finish = (error) => {
      clearTimeout(timer);
      server.close();
      server.closeAllConnections();
      if (error) reject(error);
      else resolve();
    };
    const watch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const name = SHOTS[at] ?? 'start';
        console.log(`${phone}: ${name} went quiet.`);
        missing.push(`${phone}: ${name}`);
        maybe(() => shoot(`stuck-${name}`));
        explain(device.udid);
        if (at < 0) return finish(new Error(`The app never started on ${phone}.`));
        // The rest may still work.
        at++;
        if (at >= SHOTS.length) return finish();
        start();
        watch();
      }, PATIENCE_MS);
    };
    const server = createServer((req, res) => {
      const shown = /^\/after\/([\w-]+)$/.exec(req.url ?? '')?.[1];
      if (shown && shown === SHOTS[at]) {
        shoot(`${at + 1}-${shown}`);
        console.log(`${phone}: ${shown}`);
        at++;
      } else if (at < 0) at = 0;
      watch();
      res.end(SHOTS[at] ?? 'done');
      if (at >= SHOTS.length) setTimeout(finish, 200);
    }).listen(PORT);
    server.on('error', reject);
    start();
    watch();
  });
  sim('shutdown', device.udid);
}
if (missing.length) {
  console.error(`No picture of: ${missing.join(', ')}`);
  process.exit(1);
}
