import { generateKeyPairSync, verify } from 'node:crypto';
import { createServer, type Http2Server, type IncomingHttpHeaders } from 'node:http2';
import type { AddressInfo } from 'node:net';
import type { TokenMessage } from 'firebase-admin/messaging';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Device, IncomingCall } from '../../src/core/ctx';
import { ApnsClient, apnsJwt } from '../../src/services/apns';
import {
  apnsIncomingCall,
  apnsNote,
  fcmCallEnded,
  fcmIncomingCall,
  fcmNote,
} from '../../src/services/payloads';
import { RealPush, type Fcm } from '../../src/services/push';

const NOW = Date.UTC(2027, 0, 13, 18, 0, 0);
const CALL: IncomingCall = {
  callId: 'c'.repeat(40),
  eventId: '550e8400-e29b-41d4-a716-446655440000',
  kind: 'daily',
  caller: { id: 'ann', displayName: 'Ann', photoURL: 'https://example.com/ann.jpg' },
  ringingAt: NOW,
  ringExpiresAt: NOW + 30_000,
};
const EVENT = {
  eventId: CALL.eventId,
  serverCallId: CALL.callId,
  hasVideo: false,
  supportsHolding: false,
  supportsDTMF: false,
  startedAt: '2027-01-13T18:00:00.000Z',
  caller: { id: 'ann', displayName: 'Ann', avatarUrl: 'https://example.com/ann.jpg' },
  metadata: { kind: 'daily', ringExpiresAt: NOW + 30_000 },
};
// Made fresh every run. No key ever lives in the repo.
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KEY = {
  privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  keyId: 'KEYID12345',
  teamId: 'TEAMID1234',
};

const device = (deviceId: string, o: Partial<Device>): Device => ({
  uid: 'bob',
  deviceId,
  platform: 'ios',
  pushToken: `token-${deviceId}`,
  pushKind: 'apnsVoip',
  alertToken: `alert-${deviceId}`,
  updatedAt: 0,
  ...o,
});
const IPHONE = device('iphone', {});
const ANDROID = device('android', { platform: 'android', pushKind: 'fcm', alertToken: null });

describe('payloads', () => {
  it('iPhone: the event sits under incomingCall as an object', () => {
    const r = apnsIncomingCall(CALL, 'com.example.app');
    expect(r.headers).toEqual({
      'apns-topic': 'com.example.app.voip',
      'apns-push-type': 'voip',
      'apns-priority': '10',
      'apns-expiration': String((NOW + 30_000) / 1000),
    });
    expect(JSON.parse(r.body)).toEqual({ incomingCall: EVENT });
  });
  it('Android: the event is a string, high priority, and expires with the ring', () => {
    const m = fcmIncomingCall('tok', CALL, NOW + 1000);
    expect(m).toMatchObject({ token: 'tok', android: { priority: 'high', ttl: 29_000 } });
    expect(m.notification).toBeUndefined(); // A visible notification would bypass the calling library.
    expect(m.data?.messageType).toBe('incomingCall');
    expect(JSON.parse(m.data?.incomingCall as string)).toEqual(EVENT);
  });
  it('leaves out pictures that are not web addresses, and stays under 4 KB', () => {
    const inline = {
      ...CALL,
      caller: { ...CALL.caller, photoURL: `data:image/png;base64,${'A'.repeat(70_000)}` },
    };
    const { body } = apnsIncomingCall(inline, 'x');
    expect(body).not.toContain('avatarUrl');
    expect(body.length).toBeLessThan(4096);
    expect(JSON.stringify(fcmIncomingCall('t', inline, NOW)).length).toBeLessThan(4096);
  });
  it('the end of a call never says who declined', () => {
    const ended = (answeredElsewhere: boolean) =>
      JSON.parse(
        fcmCallEnded('tok', { callId: 'c1', eventId: 'e1', answeredElsewhere }).data?.callEnded as string,
      );
    expect(ended(false)).toEqual({ eventId: 'e1', serverCallId: 'c1' });
    expect(ended(true)).toEqual({ eventId: 'e1', serverCallId: 'c1', reason: 'answeredElsewhere' });
  });
  it('notes are quiet and carry a link', () => {
    const note = { title: 'Hi', body: 'There', link: '/friend/ann' };
    const r = apnsNote(note, 'com.example.app', NOW);
    expect(r.headers).toMatchObject({
      'apns-topic': 'com.example.app',
      'apns-push-type': 'alert',
      'apns-priority': '5',
    });
    expect(JSON.parse(r.body)).toEqual({
      aps: { alert: { title: 'Hi', body: 'There' }, 'interruption-level': 'passive' },
      body: { link: '/friend/ann' },
    });
    expect(fcmNote('tok', note)).toMatchObject({
      notification: { title: 'Hi', body: 'There' },
      data: { link: '/friend/ann' },
    });
  });
});

describe('Apple', () => {
  it('signs a token Apple can check', () => {
    // A key pasted on one line must work too.
    for (const key of [KEY, { ...KEY, privateKey: KEY.privateKey.replace(/\n/g, '\\n') }]) {
      const [head, claims, signature] = apnsJwt(key, NOW).split('.') as [string, string, string];
      expect(JSON.parse(Buffer.from(head, 'base64url').toString())).toEqual({
        alg: 'ES256',
        kid: 'KEYID12345',
      });
      expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({
        iss: 'TEAMID1234',
        iat: NOW / 1000,
      });
      expect(Buffer.from(signature, 'base64url')).toHaveLength(64);
      expect(
        verify(
          'sha256',
          Buffer.from(`${head}.${claims}`),
          { key: publicKey, dsaEncoding: 'ieee-p1363' },
          Buffer.from(signature, 'base64url'),
        ),
      ).toBe(true);
    }
  });

  describe('over a real HTTP/2 connection', () => {
    let server: Http2Server;
    let client: ApnsClient;
    let seen: { headers: IncomingHttpHeaders; body: string }[];
    const answers: Record<string, [number, string]> = {
      'token-old': [410, '{"reason":"Unregistered"}'],
      'token-wrong': [400, '{"reason":"BadDeviceToken"}'],
    };
    let now = NOW;
    beforeEach(async () => {
      seen = [];
      now = NOW;
      vi.spyOn(console, 'error').mockImplementation(() => {});
      server = createServer();
      server.on('stream', (stream, headers) => {
        let body = '';
        stream.on('data', (d) => (body += d));
        stream.on('end', () => {
          seen.push({ headers, body });
          const [status, text] = answers[(headers[':path'] as string).split('/').pop() as string] ?? [
            200,
            '',
          ];
          stream.respond({ ':status': status });
          stream.end(text);
        });
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      client = new ApnsClient(KEY, `http://127.0.0.1:${(server.address() as AddressInfo).port}`, () => now);
    });
    afterEach(() => {
      client.close();
      server.close();
      vi.restoreAllMocks();
    });

    it('sends, reuses its token, and knows which phones are gone', async () => {
      const r = apnsIncomingCall(CALL, 'com.example.app');
      expect(await client.send('token-good', r)).toBe('sent');
      expect(await client.send('token-old', r)).toBe('gone');
      expect(await client.send('token-wrong', r)).toBe('failed');
      expect(seen[0]?.headers).toMatchObject({
        ':method': 'POST',
        ':path': '/3/device/token-good',
        'apns-push-type': 'voip',
      });
      expect(JSON.parse(seen[0]?.body as string)).toEqual({ incomingCall: EVENT });
      expect(seen[1]?.headers.authorization).toBe(seen[0]?.headers.authorization);
      now += 50 * 60_000;
      await client.send('token-good', r);
      expect(seen[3]?.headers.authorization).not.toBe(seen[0]?.headers.authorization);
    });

    it('gives up calmly when Apple cannot be reached', async () => {
      const nowhere = new ApnsClient(KEY, 'http://127.0.0.1:1');
      expect(await nowhere.send('token-good', apnsIncomingCall(CALL, 'x'))).toBe('failed');
    });
  });
});

describe('sending to a mix of phones', () => {
  const make = (fcmError?: string) => {
    const apple: { token: string; type: string | undefined }[] = [];
    const google: TokenMessage[] = [];
    const fcm: Fcm = {
      sendEach: async (messages) => {
        google.push(...messages);
        const responses = messages.map(() =>
          fcmError ? { success: false, error: { code: fcmError } } : { success: true },
        );
        return { responses, successCount: 0, failureCount: 0 } as unknown as Awaited<
          ReturnType<Fcm['sendEach']>
        >;
      },
    };
    const apns = {
      send: async (token: string, r: { headers: Record<string, string> }) => {
        apple.push({ token, type: r.headers['apns-push-type'] });
        return token.includes('gone') ? ('gone' as const) : ('sent' as const);
      },
    };
    return { push: new RealPush(apns, fcm, 'com.example.app', () => NOW), apple, google };
  };

  it('each phone hears from its own service', async () => {
    const { push, apple, google } = make();
    await push.incomingCall([IPHONE, ANDROID, device('web', { pushKind: 'local' })], CALL);
    expect(apple).toEqual([{ token: 'token-iphone', type: 'voip' }]);
    expect(google.map((m) => m.token)).toEqual(['token-android']);
  });

  it('a VoIP push is only ever an incoming call', async () => {
    const { push, apple, google } = make();
    await push.stopRinging([IPHONE, ANDROID], { callId: 'c', eventId: 'e', answeredElsewhere: false });
    expect(apple).toEqual([]);
    expect(google).toHaveLength(1);
    await push.note([IPHONE, ANDROID, device('quiet', { alertToken: null })], {
      title: 'a',
      body: 'b',
      link: '/',
    });
    expect(apple).toEqual([{ token: 'alert-iphone', type: 'alert' }]);
  });

  it('reports phones that are gone, and only those', async () => {
    const gone = make('messaging/registration-token-not-registered');
    expect(await gone.push.incomingCall([device('x', { pushToken: 'gone' }), IPHONE, ANDROID], CALL)).toEqual(
      { goneDevices: ['x', 'android'], goneAlertTokens: [] },
    );
    expect(
      await gone.push.note([device('x', { alertToken: 'gone' })], { title: '', body: '', link: '/' }),
    ).toEqual({ goneDevices: [], goneAlertTokens: ['x'] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const busy = make('messaging/server-unavailable');
    expect((await busy.push.incomingCall([ANDROID], CALL)).goneDevices).toEqual([]);
    vi.restoreAllMocks();
  });
});
