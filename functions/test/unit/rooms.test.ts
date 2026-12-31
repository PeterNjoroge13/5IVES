import { createHash } from 'node:crypto';
import { AccessToken, TokenVerifier, TrackSource } from 'livekit-server-sdk';
import { describe, expect, it } from 'vitest';
import { LiveKitRooms } from '../../src/services/rooms';
import { readWebhook } from '../../src/services/webhook';

const CONFIG = {
  url: 'wss://demo.example',
  apiKey: 'key',
  apiSecret: 'a-made-up-secret-that-is-long-enough',
};

const rooms = (o: { sid?: string; error?: object } = {}) => {
  const deleted: string[] = [];
  const answer = <T>(value: T) => (o.error ? Promise.reject(o.error) : Promise.resolve(value));
  const client = {
    deleteRoom: (room: string) => answer(void deleted.push(room)),
    getParticipant: () => answer({ sid: o.sid }),
  } as unknown as ConstructorParameters<typeof LiveKitRooms>[1];
  return { service: new LiveKitRooms(CONFIG, client), deleted };
};

describe('LiveKit passes', () => {
  it('allow voice in one room for two minutes, and nothing else', async () => {
    const t = await rooms().service.ticket('room1', 'ann');
    expect(t).toMatchObject({ url: CONFIG.url, roomName: 'room1' });
    const claims = await new TokenVerifier(CONFIG.apiKey, CONFIG.apiSecret).verify(t.token);
    expect(claims.sub).toBe('ann');
    expect((claims.exp as number) - Date.now() / 1000).toBeGreaterThan(100);
    expect((claims.exp as number) - Date.now() / 1000).toBeLessThanOrEqual(121);
    // An exact match, so any new permission has to be added here on purpose.
    expect(JSON.parse(Buffer.from(t.token.split('.')[1] as string, 'base64url').toString()).video).toEqual({
      roomJoin: true,
      room: 'room1',
      canPublish: true,
      canPublishSources: ['microphone'],
      canSubscribe: true,
      canPublishData: false,
      canUpdateOwnMetadata: false,
    });
    expect(TrackSource.MICROPHONE).toBeDefined();
  });
  it('closing a room that is already gone is fine, other trouble is not hidden', async () => {
    const { service, deleted } = rooms();
    await service.close('room1');
    expect(deleted).toEqual(['room1']);
    await expect(rooms({ error: { status: 404 } }).service.close('x')).resolves.toBeUndefined();
    await expect(rooms({ error: { status: 500 } }).service.close('x')).rejects.toEqual({ status: 500 });
  });
  it('tells a reconnect from a goodbye', async () => {
    expect(await rooms({ sid: 'new' }).service.isStillThere('r', 'ann', 'old')).toBe(true);
    expect(await rooms({ sid: 'old' }).service.isStillThere('r', 'ann', 'old')).toBe(false);
    expect(await rooms({ error: { status: 404 } }).service.isStillThere('r', 'ann', 'old')).toBe(false);
  });
});

describe('webhook signatures', () => {
  const body = JSON.stringify({
    event: 'track_published',
    room: { name: 'c1' },
    participant: { identity: 'ann', sid: 'PA_1' },
    track: { type: 'AUDIO' },
  });
  const signed = async (text: string, secret = CONFIG.apiSecret) => {
    const t = new AccessToken(CONFIG.apiKey, secret);
    t.sha256 = createHash('sha256').update(text).digest('base64');
    return t.toJwt();
  };
  it('accept exactly what LiveKit signed', async () => {
    const e = await readWebhook(body, await signed(body), CONFIG.apiKey, CONFIG.apiSecret);
    expect(e).toMatchObject({
      event: 'track_published',
      room: { name: 'c1' },
      participant: { identity: 'ann' },
    });
  });
  it('refuse a changed body, another secret, and no signature', async () => {
    const good = await signed(body);
    await expect(
      readWebhook(body.replace('ann', 'eve'), good, CONFIG.apiKey, CONFIG.apiSecret),
    ).rejects.toThrow();
    await expect(
      readWebhook(
        body,
        await signed(body, 'some-other-secret-of-a-good-length'),
        CONFIG.apiKey,
        CONFIG.apiSecret,
      ),
    ).rejects.toThrow();
    await expect(readWebhook(body, undefined, CONFIG.apiKey, CONFIG.apiSecret)).rejects.toThrow();
  });
});
