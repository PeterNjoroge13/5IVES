import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createHttp2, type Http2Server } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TokenVerifier } from 'livekit-server-sdk';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkApple, checkFirebase, checkLiveKit, type Finding } from '../../../scripts/check-setup.mjs';

const short = (f: Finding[]) => f.map((x) => `${x.state}: ${x.what}`);
const states = (f: Finding[]) => f.map((x) => x.state);

/** Stands in for Google and LiveKit. */
let web: Server;
let base: string;
let answers: Record<string, [number, unknown]>;
/** Stands in for Apple. */
let apple: Http2Server;
let appleSays: string;
let asked: { path: string; topic: string }[];

beforeAll(async () => {
  web = createServer(async (req, res) => {
    const path = (req.url ?? '').split('?')[0] ?? '';
    if (path.startsWith('/twirp/')) {
      const token = (req.headers.authorization ?? '').replace('Bearer ', '');
      const good = await new TokenVerifier('key', 'secret').verify(token).then((c) => c.video?.roomList === true, () => false);
      res.writeHead(good ? 200 : 401).end('{}');
      return;
    }
    const [status, body] = Object.entries(answers).find(([k]) => path.includes(k))?.[1] ?? [500, {}];
    res.writeHead(status).end(JSON.stringify(body));
  });
  apple = createHttp2((req, res) => {
    asked.push({ path: req.url, topic: String(req.headers['apns-topic']) });
    res.writeHead(400).end(JSON.stringify({ reason: appleSays }));
  });
  for (const s of [web, apple]) await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
});
afterAll(() => {
  web.close();
  apple.close();
});
beforeEach(() => {
  asked = [];
  appleSays = 'BadDeviceToken';
  answers = {
    getProjectConfig: [200, { projectId: '123', authorizedDomains: ['localhost', 'my-app.firebaseapp.com'] }],
    createAuthUri: [200, { authUri: 'https://accounts.google.com/o?client_id=123-web.apps.googleusercontent.com' }],
    documents: [403, { error: { message: 'Missing or insufficient permissions.' } }],
  };
});

describe('Firebase', () => {
  const app = {
    EXPO_PUBLIC_FIREBASE_API_KEY: 'k',
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: 'my-app.firebaseapp.com',
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'my-app',
    EXPO_PUBLIC_FIREBASE_APP_ID: '1:123:web:abc',
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '123-web.apps.googleusercontent.com',
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: '123-ios.apps.googleusercontent.com',
  };
  const check = (more = {}) => checkFirebase({ ...app, ...more }, { config: base, auth: base, firestore: base });

  it('is happy when everything fits', async () => expect(new Set(states(await check()))).toEqual(new Set(['ok'])));
  it('waits for values that are still the placeholders', async () => {
    expect(states(await check({ EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'your-project-id' }))).toEqual(['later']);
  });
  it.each([
    ['a project ID from elsewhere', { EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'other' }, 'wrong: Firebase project ID'],
    ['the iPhone app ID', { EXPO_PUBLIC_FIREBASE_APP_ID: '1:123:ios:abc' }, 'wrong: Firebase app ID'],
    ['an app ID from elsewhere', { EXPO_PUBLIC_FIREBASE_APP_ID: '1:999:web:abc' }, 'wrong: Firebase app ID'],
    ['a web client ID from elsewhere', { EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '123-old.apps.googleusercontent.com' }, 'wrong: Google web client ID'],
    ['the web client ID twice', { EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: app.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID }, 'wrong: Google iPhone client ID'],
    ['the reversed client ID', { EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: 'com.googleusercontent.apps.123-ios' }, 'wrong: Google iPhone client ID'],
  ])('notices %s', async (_what, more, finding) => expect(short(await check(more))).toContain(finding));
  it('tells an open database from a missing one', async () => {
    answers['documents'] = [404, { error: { message: 'Document "projects/x/users/nobody" not found.' } }];
    expect(short(await check())).toContain('wrong: Database');
    answers['documents'] = [404, { error: { message: 'The database (default) does not exist for project my-app' } }];
    expect(short(await check())).toContain('later: Database');
  });
  it('says when Google sign-in is off', async () => {
    answers['createAuthUri'] = [400, { error: { message: 'OPERATION_NOT_ALLOWED : The identity provider configuration is not found.' } }];
    expect(short(await check())).toContain('later: Google sign-in');
  });
});

describe('LiveKit', () => {
  const url = () => base.replace('http', 'ws');
  it('tries the key and secret', async () => {
    expect(states(await checkLiveKit({ url: url(), key: 'key', secret: 'secret' }))).toEqual(['ok']);
    expect(states(await checkLiveKit({ url: url(), key: 'key', secret: 'other' }))).toEqual(['wrong']);
  });
  it('wants an address that starts with wss', async () => {
    expect(states(await checkLiveKit({ url: 'https://x.livekit.cloud', key: 'key', secret: 'secret' }))).toEqual(['wrong']);
  });
});

describe('Apple', () => {
  const folder = mkdtempSync(join(tmpdir(), 'key-'));
  const keyFile = join(folder, 'AuthKey_KEY4567890.p8');
  writeFileSync(keyFile, generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const mine = { keyId: 'KEY4567890', teamId: 'TEAM567890', bundleId: 'com.me.app', appBundleId: 'com.me.app', keyFile };
  const check = (more = {}) => checkApple({ ...mine, ...more }, { sandbox: `http://127.0.0.1:${(apple.address() as AddressInfo).port}` });

  it('asks about a phone that does not exist, so nothing rings', async () => {
    expect(new Set(states(await check()))).toEqual(new Set(['ok']));
    expect(asked).toEqual([{ path: `/3/device/${'0'.repeat(64)}`, topic: 'com.me.app.voip' }]);
  });
  it.each(['InvalidProviderToken', 'TopicDisallowed', 'BadEnvironmentKeyInToken', 'Shutdown'])('explains %s', async (reason) => {
    appleSays = reason;
    expect(states(await check())).toContain('wrong');
  });
  it('notices mix-ups without asking Apple', async () => {
    expect(short(await check({ keyId: 'OTHER67890' }))).toContain('wrong: Apple key ID');
    expect(short(await check({ bundleId: 'com.me.old', keyFile: undefined }))).toContain('wrong: Bundle ID');
    expect(asked).toEqual([]);
  });
});
