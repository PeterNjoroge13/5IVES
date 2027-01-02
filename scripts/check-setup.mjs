// Do the values from Firebase, LiveKit and Apple work? Run it while you go through docs/SETUP_FOR_ME.md:
//   npm run check-setup
// It asks the real services, changes nothing there, and sends nothing to a phone. What you haven't filled in yet is
// listed as "later". It asks for the two secrets and never shows or saves them. Press Enter to skip one.
import { createHmac, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:http2';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { Writable } from 'node:stream';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

/** Each check gives a list of these. "later" means there is nothing to check yet. */
const ok = (what) => ({ state: 'ok', what });
const wrong = (what, how) => ({ state: 'wrong', what, how });
const later = (what, how) => ({ state: 'later', what, how });

const filled = (s) => !!s && !/^your-|your-(domain|project)|example|ABC123DEFG|DEF123GHIJ/i.test(s);
const json = async (url, body, headers = {}) => {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    headers: { ...(body && { 'content-type': 'application/json' }), ...headers },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, message: String(data.error?.message ?? data.msg ?? '') };
};

export const GOOGLE = { config: 'https://www.googleapis.com/identitytoolkit/v3', auth: 'https://identitytoolkit.googleapis.com/v1', firestore: 'https://firestore.googleapis.com/v1' };

/** The public settings of the app. None of these are secret. */
export const checkFirebase = async (app, google = GOOGLE) => {
  const key = app.EXPO_PUBLIC_FIREBASE_API_KEY;
  const project = app.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  if (!filled(key) || !filled(project)) return [later('Firebase', 'Step 2: the four values go in apps/mobile/.env.local.')];
  const out = [];
  const config = await json(`${google.config}/relyingparty/getProjectConfig?key=${encodeURIComponent(key)}`);
  if (/API key not valid/i.test(config.message)) return [wrong('Firebase API key', 'Google does not know this key. Copy apiKey again, without quotes or spaces.')];
  if (/CONFIGURATION_NOT_FOUND/.test(config.message)) out.push(later('Sign-in', 'Open Authentication in Firebase and press Get started. Then step 6.'));
  else if (config.status !== 200) out.push(wrong('Firebase API key', `Google said: ${config.message || config.status}`));

  const number = config.data.projectId;
  if (config.status === 200) {
    const mine = (config.data.authorizedDomains ?? []).includes(`${project}.firebaseapp.com`);
    out.push(mine ? ok('The API key belongs to this Firebase project') : wrong('Firebase project ID', `The API key is from another project than "${project}". Copy all four values from the same page.`));
    const appId = app.EXPO_PUBLIC_FIREBASE_APP_ID ?? '';
    if (!/^1:\d+:web:[0-9a-f]+$/.test(appId)) out.push(wrong('Firebase app ID', 'It should look like 1:123456:web:abc123. Copy appId from the web app, not from the iPhone or Android one.'));
    else out.push(appId.split(':')[1] === number ? ok('The app ID fits') : wrong('Firebase app ID', 'It is from another project.'));
    const domain = app.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '';
    if (!/^[a-z0-9.-]+$/.test(domain) || !(config.data.authorizedDomains ?? []).includes(domain)) out.push(wrong('Firebase auth domain', `It is usually ${project}.firebaseapp.com, without https://.`));

    const web = app.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    const ios = app.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    const start = await json(`${google.auth}/accounts:createAuthUri?key=${encodeURIComponent(key)}`, { providerId: 'google.com', continueUri: `https://${project}.firebaseapp.com` });
    if (/OPERATION_NOT_ALLOWED/.test(start.message)) out.push(later('Google sign-in', 'Step 6: it is turned off in Firebase.'));
    else if (start.data.authUri) {
      const known = new URL(start.data.authUri).searchParams.get('client_id');
      if (!filled(web)) out.push(later('Google web client ID', 'Step 6. Google sign-in is on, but the app needs this value.'));
      else out.push(web === known ? ok('Google sign-in is on, and the web client ID fits') : wrong('Google web client ID', 'It is not the one Firebase uses. Copy it again from Web SDK configuration.'));
    } else out.push(wrong('Google sign-in', `Google said: ${start.message || start.status}`));
    if (!filled(ios)) out.push(later('Google iPhone client ID', 'Step 6, from GoogleService-Info.plist.'));
    else if (ios === web) out.push(wrong('Google iPhone client ID', 'It is the same as the web one. Copy CLIENT_ID from GoogleService-Info.plist.'));
    else if (!new RegExp(`^${number}-[a-z0-9]+\\.apps\\.googleusercontent\\.com$`).test(ios)) out.push(wrong('Google iPhone client ID', 'It is from another project, or not complete. Copy CLIENT_ID, not REVERSED_CLIENT_ID.'));
    else out.push(ok('The Google iPhone client ID is from this project'));
  }

  // Nobody is signed in here, so a locked database has to say no.
  const db = await json(`${google.firestore}/projects/${encodeURIComponent(project)}/databases/(default)/documents/users/nobody`);
  if (/Missing or insufficient permissions/i.test(db.message)) out.push(ok('The database exists and is closed to strangers'));
  else if (db.status === 200 || /document .* not found/i.test(db.message)) out.push(wrong('Database', 'Anyone can read it. In Firestore, open Rules and set it to production mode. Our own rules go up in step 7.'));
  else if (db.status === 404 || /has not been used|disabled/i.test(db.message)) out.push(later('Database', 'Step 2: create the Firestore database.'));
  else out.push(wrong('Database', `Google said: ${db.message || db.status}`));
  return out;
};

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export const checkLiveKit = async ({ url, key, secret }) => {
  if (!filled(url)) return [later('LiveKit', 'Step 3: the project URL goes in functions/.env as LIVEKIT_URL.')];
  if (!/^wss?:\/\/[^/\s]+\/?$/.test(url)) return [wrong('LiveKit URL', 'It should look like wss://something.livekit.cloud.')];
  if (!key || !secret) return [later('LiveKit key', 'The URL looks right. Run this again with the key and secret to check them.')];
  const now = Math.floor(Date.now() / 1000);
  const text = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: key, nbf: now - 10, exp: now + 60, video: { roomList: true } })}`;
  const token = `${text}.${createHmac('sha256', secret).update(text).digest('base64url')}`;
  const res = await json(`${url.replace(/^ws/, 'http').replace(/\/$/, '')}/twirp/livekit.RoomService/ListRooms`, {}, { authorization: `Bearer ${token}` });
  if (res.status === 200) return [ok('LiveKit accepts the key and secret')];
  if (res.status === 401 || res.status === 403) return [wrong('LiveKit key and secret', 'LiveKit turned them down. They must be from the same key, and from the same project as the URL.')];
  return [wrong('LiveKit', `It answered ${res.status} ${res.message}. Check the URL.`)];
};

const APPLE = { sandbox: 'https://api.sandbox.push.apple.com', production: 'https://api.push.apple.com' };

/** Sends a call push to a phone that doesn't exist. Apple checks the key first, so "no such phone" means the key is fine. */
const askApple = (origin, token, topic) =>
  new Promise((resolve, reject) => {
    const client = connect(origin);
    const end = (finish, value) => {
      client.destroy();
      finish(value);
    };
    client.on('error', (e) => end(reject, e));
    const req = client.request({ ':method': 'POST', ':path': `/3/device/${'0'.repeat(64)}`, authorization: `bearer ${token}`, 'apns-topic': topic, 'apns-push-type': 'voip', 'apns-expiration': '0' });
    let answer = '';
    req.setEncoding('utf8');
    req.setTimeout(15_000, () => end(reject, new Error('no answer within 15 seconds')));
    req.on('data', (d) => (answer += d));
    req.on('error', (e) => end(reject, e));
    req.on('end', () => {
      try {
        end(resolve, JSON.parse(answer).reason ?? answer);
      } catch {
        end(resolve, answer || 'nothing');
      }
    });
    req.end('{}');
  });

export const checkApple = async ({ keyId, teamId, bundleId, appBundleId, keyFile }, apple = APPLE) => {
  const out = [];
  if (!filled(appBundleId)) out.push(later('Bundle ID', 'Step 1: choose it in packages/shared/src/brand.ts.'));
  if (!filled(keyId) || !filled(teamId) || !filled(bundleId)) return [...out, later('Apple', 'Step 4: the key ID, team ID and bundle ID go in functions/.env.')];
  for (const [what, value] of [['Apple key ID', keyId], ['Apple team ID', teamId]])
    if (!/^[A-Z0-9]{10}$/.test(value)) out.push(wrong(what, 'It is always 10 capital letters and numbers.'));
  if (filled(appBundleId)) out.push(bundleId === appBundleId ? ok('The bundle ID is the same in the app and on the server') : wrong('Bundle ID', `The app says ${appBundleId}, functions/.env says ${bundleId}.`));
  if (!keyFile) return [...out, later('Apple key', 'Run this again with the .p8 file to check it with Apple.')];
  if (!existsSync(keyFile)) return [...out, wrong('Apple key', `There is no file at ${keyFile}.`)];
  const named = /^AuthKey_([A-Z0-9]{10})/.exec(basename(keyFile))?.[1];
  if (named && named !== keyId) return [...out, wrong('Apple key ID', `The file is for key ${named}, but functions/.env says ${keyId}.`)];
  let token;
  try {
    const text = `${b64({ alg: 'ES256', kid: keyId })}.${b64({ iss: teamId, iat: Math.floor(Date.now() / 1000) })}`;
    token = `${text}.${sign('sha256', Buffer.from(text), { key: readFileSync(keyFile, 'utf8'), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
  } catch {
    return [...out, wrong('Apple key', "This file isn't a key from Apple. It starts with BEGIN PRIVATE KEY.")];
  }
  for (const [name, origin] of Object.entries(apple)) {
    const use = name === 'sandbox' ? 'apps put on a phone with Xcode' : 'TestFlight and the App Store';
    const said = await askApple(origin, token, `${bundleId}.voip`).catch((e) => `(${e.message})`);
    if (said === 'BadDeviceToken') out.push(ok(`Apple accepts the key for ${use}`));
    else if (said === 'InvalidProviderToken') out.push(wrong(`Apple key, for ${use}`, "The .p8 file, key ID and team ID don't belong together. Or the key isn't for Push Notifications."));
    else if (said === 'TopicDisallowed') out.push(wrong(`Apple key, for ${use}`, `It may not ring ${bundleId}. Register that bundle ID with Push Notifications on, and make the key Team Scoped.`));
    else if (/Environment/.test(said)) out.push(wrong(`Apple key, for ${use}`, 'The key was made for only one of Apple\'s two servers. Make one that covers both.'));
    else out.push(wrong(`Apple key, for ${use}`, `Apple said: ${said}`));
  }
  return out;
};

const main = async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const read = (path) => (existsSync(join(root, path)) ? parseEnv(readFileSync(join(root, path), 'utf8')) : {});
  const app = read('apps/mobile/.env.local');
  const server = read('functions/.env');
  const appBundleId = /bundleId: '([^']+)'/.exec(readFileSync(join(root, 'packages/shared/src/brand.ts'), 'utf8'))?.[1];

  // What is typed for a secret is not shown.
  let quiet = false;
  const screen = new Writable({ write: (chunk, _encoding, done) => { if (!quiet) process.stdout.write(chunk); done(); } });
  const lines = process.stdin.isTTY ? createInterface({ input: process.stdin, output: screen, terminal: true }) : null;
  const ask = async (question, secret = false) => {
    if (!lines) return '';
    process.stdout.write(question);
    quiet = secret;
    const answer = (await lines.question('')).trim();
    if (secret) process.stdout.write('\n');
    quiet = false;
    return answer;
  };
  const livekit = { url: server.LIVEKIT_URL, key: process.env.LIVEKIT_API_KEY, secret: process.env.LIVEKIT_API_SECRET };
  if (filled(livekit.url)) {
    livekit.key ||= await ask('LiveKit API key (Enter to skip): ');
    if (livekit.key) livekit.secret ||= await ask('LiveKit API secret (it stays hidden): ', true);
  }
  let keyFile = process.env.APNS_KEY_FILE;
  if (filled(server.APNS_KEY_ID)) keyFile ||= await ask("Apple's .p8 file. Drag it into this window, or press Enter to skip: ");
  lines?.close();
  // A dragged file arrives with quotes, or with a backslash before each space.
  keyFile = keyFile?.replace(/^(['"])(.*)\1$/, '$2').replace(/\\(.)/g, '$1').replace(/^~(?=\/)/, homedir());

  let wrongs = 0;
  let laters = 0;
  const parts = [
    ['Firebase', () => checkFirebase(app)],
    ['LiveKit', () => checkLiveKit(livekit)],
    ['Apple', () => checkApple({ keyId: server.APNS_KEY_ID, teamId: server.APNS_TEAM_ID, bundleId: server.APNS_BUNDLE_ID, appBundleId, keyFile })],
  ];
  for (const [name, run] of parts) {
    console.log(`\n${name}`);
    const found = await run().catch((e) => [wrong(name, `No answer. Is this computer online? (${e.cause?.code ?? e.message})`)]);
    for (const f of found) {
      if (f.state === 'wrong') wrongs++;
      if (f.state === 'later') laters++;
      console.log(`${{ ok: 'ok   ', wrong: 'WRONG', later: 'later' }[f.state]} ${f.what}${f.how ? `\n      ${f.how}` : ''}`);
    }
  }
  console.log(`\n${wrongs ? `${wrongs} to fix.` : 'Nothing wrong so far.'}${laters ? ` ${laters} still to do.` : ''}`);
  process.exitCode = wrongs ? 1 : 0;
};
if (import.meta.main) await main();
