#!/usr/bin/env node
/**
 * Rings one phone, once. It proves that a push can wake the phone and show the call screen.
 * Answering won't connect to anyone, because there is no real call behind it.
 *
 *   node scripts/send-test-ring.mjs --platform ios --token <token> --dry-run
 *
 * Needs no packages. Keys are read from your own files and are never printed.
 */
import { createSign, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { connect } from 'node:http2';
import { parseArgs } from 'node:util';

const HELP = `Rings one phone, once.

  --platform ios|android   Which kind of phone (required)
  --token <token>          The phone's call token (required)
  --name <name>            Who seems to be calling. Default: Test friend
  --call-id <id>           Reuse one to test that a repeated push rings only once
  --production             iPhone only: the app came from TestFlight or the App Store
  --dry-run                Print what would be sent, and send nothing

iPhone needs these environment variables:
  APNS_KEY_FILE     path to the .p8 file from Apple
  APNS_KEY_ID       the 10 characters in its name
  APNS_TEAM_ID      from developer.apple.com > Membership details
  APNS_BUNDLE_ID    the app's bundle ID, like com.yourname.app

Android needs:
  GOOGLE_APPLICATION_CREDENTIALS   path to the service account .json file from Firebase`;

const RING_SECONDS = 30;

/** Exactly what expo-callkit-telecom reads, before any of the app's own code runs. */
export function buildEvent({ callId, name, now = new Date(), eventId = randomUUID() }) {
  return {
    eventId,
    serverCallId: callId,
    hasVideo: false,
    supportsHolding: false,
    supportsDTMF: false,
    startedAt: now.toISOString(),
    caller: { id: 'test-friend', displayName: name },
  };
}

export function apnsRequest({ token, bundleId, event, production, now = new Date() }) {
  return {
    host: production ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com',
    headers: {
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      // Call pushes use their own topic: the bundle ID plus ".voip".
      'apns-topic': `${bundleId}.voip`,
      'apns-push-type': 'voip',
      'apns-priority': '10',
      'apns-expiration': String(Math.floor(now.getTime() / 1000) + RING_SECONDS),
      'content-type': 'application/json',
    },
    body: { incomingCall: event },
  };
}

export function fcmRequest({ token, event }) {
  return {
    message: {
      token,
      // Android wants text values, so the event is JSON inside JSON.
      data: { messageType: 'incomingCall', incomingCall: JSON.stringify(event) },
      android: { priority: 'HIGH', ttl: `${RING_SECONDS}s` },
    },
  };
}

class Problem extends Error {}

function need(name) {
  const value = process.env[name];
  if (!value) throw new Problem(`${name} is not set. Run with --help to see what is needed.`);
  return value;
}

function readKey(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    throw new Problem(`Can't read the key file at ${path}`);
  }
}

const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function signedToken({ header, claims, key }) {
  const text = `${part(header)}.${part(claims)}`;
  const signature = createSign('SHA256').update(text).sign({ key, dsaEncoding: 'ieee-p1363' });
  return `${text}.${signature.toString('base64url')}`;
}

async function sendApple(request) {
  const jwt = signedToken({
    header: { alg: 'ES256', kid: need('APNS_KEY_ID') },
    claims: { iss: need('APNS_TEAM_ID'), iat: Math.floor(Date.now() / 1000) },
    key: readKey(need('APNS_KEY_FILE')),
  });
  const client = connect(request.host);
  try {
    const { status, text } = await new Promise((resolve, reject) => {
      client.on('error', reject);
      const stream = client.request({ ...request.headers, authorization: `bearer ${jwt}` });
      let status = 0;
      let text = '';
      stream.setEncoding('utf8');
      stream.setTimeout(15_000, () => reject(new Problem('Apple did not answer within 15 seconds.')));
      stream.on('response', (headers) => (status = headers[':status']));
      stream.on('data', (chunk) => (text += chunk));
      stream.on('end', () => resolve({ status, text }));
      stream.on('error', reject);
      stream.end(JSON.stringify(request.body));
    });
    if (status === 200) return;
    const hint = text.includes('BadDeviceToken')
      ? '\nUsually this means the wrong server. Try again with --production, or without it.'
      : '';
    throw new Problem(`Apple said no (${status}): ${text}${hint}`);
  } finally {
    client.destroy();
  }
}

async function sendGoogle(request) {
  let account;
  try {
    account = JSON.parse(readKey(need('GOOGLE_APPLICATION_CREDENTIALS')));
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem('The service account file is not valid JSON.');
  }
  const now = Math.floor(Date.now() / 1000);
  const assertion = signedToken({
    header: { alg: 'RS256', typ: 'JWT' },
    claims: {
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 600,
    },
    key: account.private_key,
  });
  const login = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!login.ok) throw new Problem(`Google did not accept the service account (${login.status}).`);
  const { access_token } = await login.json();
  const reply = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!reply.ok) throw new Problem(`Google said no (${reply.status}): ${await reply.text()}`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      platform: { type: 'string' },
      token: { type: 'string' },
      name: { type: 'string', default: 'Test friend' },
      'call-id': { type: 'string', default: `test-${Date.now()}` },
      production: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) return console.log(HELP);
  const { platform, token } = values;
  if (platform !== 'ios' && platform !== 'android') throw new Problem('Add --platform ios or --platform android.');
  if (!token) throw new Problem('Add --token followed by the phone\'s call token.');
  if (platform === 'ios' && !/^[0-9a-f]+$/i.test(token))
    throw new Problem('An iPhone call token has only the characters 0-9 and a-f. This looks like something else.');

  const dryRun = values['dry-run'];
  const event = buildEvent({ callId: values['call-id'], name: values.name });
  const request =
    platform === 'ios'
      ? apnsRequest({
          token,
          event,
          production: values.production,
          bundleId: dryRun ? (process.env.APNS_BUNDLE_ID ?? 'com.example.app') : need('APNS_BUNDLE_ID'),
        })
      : fcmRequest({ token, event });
  if (dryRun) {
    console.log(JSON.stringify(request, null, 2));
    return console.log('\nNothing was sent.');
  }
  await (platform === 'ios' ? sendApple(request) : sendGoogle(request));
  console.log(`Sent. The phone should ring within a few seconds. Call ID: ${values['call-id']}`);
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error instanceof Problem || error?.code?.startsWith?.('ERR_PARSE_ARGS') ? error.message : error);
    process.exitCode = 1;
  });
}
