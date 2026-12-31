// A whole call with real sound: a real LiveKit server, its real signed messages to our server, and two
// browsers with a test microphone. The one thing it can't stand in for is a phone.
//   LIVEKIT_SERVER=/path/to/livekit-server npm run test:sound            a fast call, about a minute
//   LIVEKIT_SERVER=/path/to/livekit-server npm run test:sound -- --real  a real five-minute call
// Get livekit-server from https://github.com/livekit/livekit/releases
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const root = fileURLToPath(new URL('..', import.meta.url));
const livekit = process.env.LIVEKIT_SERVER;
if (!livekit || !existsSync(livekit)) {
  console.error('Set LIVEKIT_SERVER to the livekit-server program. Get it from https://github.com/livekit/livekit/releases');
  process.exit(1);
}
const real = process.argv.includes('--real');
const PROJECT = 'demo-friendcall';
const FUNCTIONS = `http://127.0.0.1:5001/${PROJECT}/us-central1`;
// Only for this test, on this computer.
const KEY = 'testkey';
const SECRET = 'local-test-secret-that-is-long-enough-000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const began = Date.now();
const say = (text) => console.log(`${((Date.now() - began) / 1000).toFixed(0).padStart(4)}s  ${text}`);

const children = [];
let logs = '';
const start = (command, args, env = {}) => {
  const child = spawn(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => (logs = (logs + d).slice(-30_000)));
  children.push(child);
  return child;
};
const stopAll = () => children.forEach((c) => c.kill('SIGINT'));
process.on('exit', stopAll);
const until = async (what, get, ms = 30_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await get();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Gave up waiting: ${what}`);
    await sleep(150);
  }
};
const post = async (url, body, token) => {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
  const json = await res.json();
  if (json.error) throw Object.assign(new Error(JSON.stringify(json.error)), { app: json.error.details?.code });
  return json;
};
const call = async (who, name, data = {}) => (await post(`${FUNCTIONS}/${name}`, { data }, who?.token)).result;
const hours = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, [{ start: '00:00', end: '24:00' }]]));
const join_ = async (name) => {
  const made = await post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', { email: `${name}-${Date.now()}@demo.test`, password: 'demo-password', returnSecureToken: true });
  const who = { name, uid: made.localId, token: made.idToken, deviceId: `${name}-device` };
  await call(who, 'completeOnboarding', { displayName: name, photoURL: null, timeZone: 'UTC', availability: hours, isAdultConfirmed: true });
  await call(who, 'registerDevice', { deviceId: who.deviceId, platform: 'web', pushKind: 'local', pushToken: `${name}-${who.uid}`, alertToken: null });
  return who;
};

/** Runs in the browser. The same settings as apps/mobile/src/calling/real/media.ts. */
const PAGE = `
import { AudioPresets, Room, RoomEvent } from 'livekit-client';
window.enter = async ({ url, token }) => {
  const room = new Room({ adaptiveStream: false, dynacast: false, disconnectOnPageLeave: false, publishDefaults: { audioPreset: AudioPresets.speech, dtx: true, red: true } });
  window.room = room;
  window.ended = null;
  room.on(RoomEvent.TrackSubscribed, (track) => { window.heard = track; document.body.append(track.attach()); });
  room.on(RoomEvent.Disconnected, (reason) => { window.ended = reason ?? 'closed'; });
  await room.connect(url, token, { autoSubscribe: true });
  await room.localParticipant.setMicrophoneEnabled(true);
};
window.sound = async () => {
  if (!window.heard) return null;
  for (const s of (await window.heard.receiver.getStats()).values()) if (s.type === 'inbound-rtp') return { bytes: s.bytesReceived, energy: s.totalAudioEnergy ?? 0 };
  return null;
};
window.tryCamera = async () => {
  const canvas = document.createElement('canvas');
  canvas.getContext('2d').fillRect(0, 0, 10, 10);
  const [track] = canvas.captureStream(5).getVideoTracks();
  return window.room.localParticipant.publishTrack(track, { source: 'camera' }).then(() => 'published', () => 'refused');
};
`;

let browser;
let web;
try {
  if (spawnSync(process.execPath, ['build.mjs'], { cwd: join(root, 'functions'), stdio: 'inherit' }).status !== 0) throw new Error('The server did not build');
  const dir = mkdtempSync(join(tmpdir(), 'sound-'));
  const config = join(dir, 'livekit.yaml');
  writeFileSync(config, `port: 7880\nbind_addresses: ['127.0.0.1']\nrtc: { tcp_port: 7881, udp_port: 7882, use_external_ip: false, node_ip: 127.0.0.1 }\nkeys: { ${KEY}: ${SECRET} }\nwebhook: { api_key: ${KEY}, urls: ['${FUNCTIONS}/livekitWebhook'] }\nlogging: { level: info }\n`);
  start(livekit, ['--config', config]);
  start(process.execPath, [join(root, 'node_modules/firebase-tools/lib/bin/firebase.js'), 'emulators:start', '--project', PROJECT, '--only', 'auth,firestore,functions'], { ROOMS_MODE: 'livekit', LIVEKIT_URL: 'ws://127.0.0.1:7880', LIVEKIT_API_KEY: KEY, LIVEKIT_API_SECRET: SECRET });
  await until('the emulators', () => /All emulators ready/.test(logs), 90_000);
  await until('LiveKit', () => fetch('http://127.0.0.1:7880').then((r) => r.ok, () => false));
  say('LiveKit and the server are running');

  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
  const db = getFirestore(initializeApp({ projectId: PROJECT }));
  const doc = async (id) => (await db.doc(`calls/${id}`).get()).data();

  const { outputFiles } = await build({ stdin: { contents: PAGE, resolveDir: join(root, 'apps/mobile') }, bundle: true, write: false, format: 'iife', logLevel: 'warning' });
  web = createServer((req, res) => {
    const js = req.url === '/page.js';
    res.writeHead(200, { 'content-type': js ? 'text/javascript' : 'text/html' }).end(js ? outputFiles[0].text : '<!doctype html><body><script src="/page.js"></script>');
  });
  await new Promise((r) => web.listen(4174, '127.0.0.1', r));
  browser = await chromium.launch({
    ...(existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  });
  const phone = async () => {
    const page = await (await browser.newContext({ permissions: ['microphone'] })).newPage();
    await page.goto('http://localhost:4174');
    return page;
  };

  const [ann, bob] = [await join_('Annie'), await join_('Bobby')];
  const { code } = await call(ann, 'createInvite');
  await call(bob, 'redeemInvite', { code });
  await call(ann, 'respondToFriendRequest', { friendUid: bob.uid, accept: true });

  const ringBoth = async (fast) => {
    const { callId } = await call(ann, 'devRingMe', { friendUid: bob.uid, friend: 'none', fast });
    const tickets = await Promise.all([ann, bob].map((p) => call(p, 'answerCall', { callId, deviceId: p.deviceId })));
    return { callId, tickets };
  };

  say(real ? 'Both answer a real five-minute call' : 'Both answer a fast call');
  const first = await ringBoth(!real);
  const [a, b] = [await phone(), await phone()];
  await a.evaluate((t) => window.enter(t), first.tickets[0]);
  // The app can claim to be connected. With LiveKit in charge that must not start the clock.
  for (const p of [ann, bob]) await call(p, 'markConnected', { callId: first.callId });
  await sleep(1000);
  assert.equal((await doc(first.callId)).status, 'connecting', 'one voice is not a call');
  await b.evaluate((t) => window.enter(t), first.tickets[1]);
  const active = await until('the call to start', async () => { const c = await doc(first.callId); return c.status === 'active' && c; });
  say('LiveKit told the server both voices are there, and the countdown started');
  const heard = async (page) => until('sound', async () => { const s = await page.evaluate(() => window.sound()); return s && s.bytes > 1000 && s.energy > 0 && s; });
  const [ha, hb] = await Promise.all([heard(a), heard(b)]);
  say(`Each hears the other (${ha.bytes} and ${hb.bytes} bytes of sound so far)`);
  assert.equal(await a.evaluate(() => window.tryCamera()), 'refused');
  say('Turning on a camera is refused');
  const gone = (page) => page.evaluate(() => window.ended !== null);
  await until('the call to end', async () => (await gone(a)) && (await gone(b)), real ? 330_000 : 40_000);
  const over = await doc(first.callId);
  const length = real ? 300 : 15;
  assert.equal(over.status, 'ended');
  assert.equal(over.durationSeconds, length);
  assert.ok(Math.abs(Date.now() - active.endsAt) < 5000, `cut off ${Date.now() - active.endsAt} ms after the end`);
  say(`After ${length} seconds the server ended it and closed the room for both, ${Date.now() - active.endsAt} ms after time ran out`);

  await a.evaluate((t) => window.enter(t).catch(() => undefined), first.tickets[0]);
  if (!real) {
    await until('the old pass to be thrown out', () => gone(a), 15_000);
    say('Going back in with the old pass gets thrown out');
  }

  say('A second call, where one phone disappears');
  const second = await ringBoth(true);
  const [c, d] = [await phone(), await phone()];
  await Promise.all([c.evaluate((t) => window.enter(t), second.tickets[0]), d.evaluate((t) => window.enter(t), second.tickets[1])]);
  await until('the call to start', async () => (await doc(second.callId)).status === 'active');
  await d.evaluate(() => window.room.disconnect());
  await until('the other person to be let go', () => gone(c), 15_000);
  assert.equal((await doc(second.callId)).status, 'ended');
  say('The other person is let go after the short wait for a reconnect');

  const forged = await fetch(`${FUNCTIONS}/livekitWebhook`, { method: 'POST', headers: { authorization: 'forged', 'content-type': 'application/webhook+json' }, body: '{"event":"track_published"}' });
  assert.equal(forged.status, 401);
  say('A forged message from "LiveKit" is refused');
  console.log('\nSound test passed');
} catch (e) {
  console.error(logs.split('\n').slice(-40).join('\n'));
  console.error('\nSound test failed:', e);
  process.exitCode = 1;
} finally {
  await browser?.close();
  web?.close();
  web?.closeAllConnections();
  const waits = children.map((ch) => (ch.exitCode !== null ? null : new Promise((r) => ch.once('exit', r))));
  stopAll();
  await Promise.race([Promise.all(waits), sleep(15_000)]);
  process.exit();
}
