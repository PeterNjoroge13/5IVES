// Takes the App Store pictures on a Mac, from the real app running in an iPhone simulator with made-up people.
// The "pictures" job in .github/workflows/phones.yml builds the app and runs this:
//   node scripts/take-shots.mjs PATH/TO/The.app BUNDLE-ID OUTPUT-FOLDER "Pro Max" "Pro"
// "Pro Max" means the newest iPhone called that. The store wants one large and one medium size.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const [app, bundleId, out, ...phones] = process.argv.slice(2);
if (!phones.length) throw new Error('Say which app, its bundle ID, where to save, and which phones.');
const sim = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const PORT = 8099; // Also in EXPO_PUBLIC_SHOTS.

const all = Object.values(JSON.parse(sim('list', 'devices', 'available', '--json')).devices).flat();
console.log('Simulators here:', [...new Set(all.map((d) => d.name))].join(', '));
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
  await new Promise((resolve, reject) => {
    const giveUp = setTimeout(() => {
      sim('io', device.udid, 'screenshot', join(folder, 'stuck.png'));
      reject(new Error(`${phone} didn't finish within four minutes. See stuck.png.`));
    }, 240_000);
    const server = createServer((req, res) => {
      const name = /^\/shot\/([\w-]+)$/.exec(req.url ?? '')?.[1];
      if (name) {
        // App Store Connect refuses pictures with see-through parts.
        sim('io', device.udid, 'screenshot', '--type=png', '--mask=ignored', join(folder, `${name}.png`));
        console.log(`${phone}: ${name}`);
      }
      res.end('ok');
      if (req.url !== '/done') return;
      clearTimeout(giveUp);
      server.close();
      server.closeAllConnections();
      resolve();
    }).listen(PORT);
    sim('launch', device.udid, bundleId);
  });
  sim('shutdown', device.udid);
}
