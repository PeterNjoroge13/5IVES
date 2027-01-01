import type { Firestore } from 'firebase-admin/firestore';
import { api } from '@app/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ctx } from '../../src/core/ctx';
import { devHandlers, handlers, invoke } from '../../src/invoke';
import { PER_MINUTE } from '../../src/throttle';
import { makePush, makeRooms, makeTasks } from '../../src/services';
import { RealPush } from '../../src/services/push';
import { CloudTasks } from '../../src/services/tasks';

afterEach(() => void vi.restoreAllMocks());

const ctx =
  (isLocal = false) =>
  () =>
    ({
      isLocal,
      now: () => 1_800_000_000_000,
      db: {
        doc: () => {
          throw new Error('secret database detail at 10.0.0.1');
        },
      },
    }) as unknown as Ctx;
const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { code: string; message: string; details: unknown }) => e,
  );

describe('the door every request comes through', () => {
  it('has a handler for each function in the contract', () => {
    expect(Object.keys(handlers).sort()).toEqual(Object.keys(api).sort());
  });
  it('needs a signed-in person for everything except looking at an invite and reporting a crash', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const name of Object.keys(api) as (keyof typeof api)[]) {
      const e = await fail(invoke(ctx(), name, null, {}, `address of ${name}`));
      if (name === 'previewInvite' || name === 'reportProblem') expect(e?.code).toBe('invalid-argument');
      else
        expect(e).toMatchObject({
          code: 'unauthenticated',
          details: { code: 'signedOut' },
          message: 'Please sign in again.',
        });
    }
  });
  it('explains bad input in plain words', async () => {
    const word = async (name: keyof typeof api, data: unknown) => fail(invoke(ctx(), name, 'ann', data));
    expect(await word('updateProfile', { displayName: '  ' })).toMatchObject({
      code: 'invalid-argument',
      message: 'Add your name',
      details: { code: 'invalid' },
    });
    const plain = "Something there doesn't look right. Check it and try again.";
    for (const [name, data] of [
      ['answerCall', {}],
      ['answerCall', { callId: 'a/b', deviceId: 'device-main' }],
      ['removeFriend', { friendUid: '../users/bob' }],
      ['setPaused', { pause: 'forever' }],
      ['skipToday', { skip: true, extra: 1 }],
      ['deleteAccount', { confirm: false }],
      ['updateProfile', 'nonsense'],
    ] as const)
      expect((await word(name, data))?.message).toBe(plain);
  });
  it('never passes on what really went wrong', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const e = await fail(invoke(ctx(), 'hangUp', 'ann', { callId: 'c1' }));
    expect(e).toMatchObject({
      code: 'internal',
      details: { code: 'unexpected' },
      message: 'Something went wrong. Please try again.',
    });
    expect(JSON.stringify(e)).not.toContain('10.0.0.1');
    expect(log).toHaveBeenCalled();
  });
  it('slows down a flood from one person without slowing down anyone else', async () => {
    const word = async (uid: string) =>
      ((await fail(invoke(ctx(), 'setPaused', uid, { pause: 'forever' })))?.details as { code: string }).code;
    for (let i = 0; i < PER_MINUTE.person; i++) expect(await word('flood')).toBe('invalid');
    expect(await word('flood')).toBe('slowDown');
    expect(await word('someone-else')).toBe('invalid');
  });
  it('writes a crash to the log without saying who it happened to', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const crash = { message: 'x is undefined', stack: 'at y', where: '/home', version: '1.0.0', platform: 'ios' };
    await expect(invoke(ctx(), 'reportProblem', null, crash, '192.0.2.7')).resolves.toEqual({ ok: true });
    expect(log).toHaveBeenCalledWith('APP PROBLEM', crash);
  });
  it('refuses the developer tools outside the emulator', async () => {
    for (const name of Object.keys(devHandlers) as (keyof typeof devHandlers)[])
      expect(await fail(invoke(ctx(false), name, 'ann', {}))).toMatchObject({
        details: { code: 'notAllowed' },
      });
  });
});

describe('choosing the real or the local parts', () => {
  const db = {} as Firestore;
  const fcm = () => ({ sendEach: vi.fn() });
  const functions = () => ({ taskQueue: vi.fn() });
  const production = { NODE_ENV: 'production', K_SERVICE: 'callable' };
  it('local parts refuse to run in production, which is also the default', () => {
    for (const env of [production, { ...production, PUSH_MODE: 'local', ROOMS_MODE: 'local' }]) {
      expect(() => makePush(env, db, fcm, Date.now)).toThrow(/only runs in the emulator/);
      expect(() => makeRooms(env)).toThrow(/only runs in the emulator/);
    }
  });
  it('local parts start in the emulator with nothing set', () => {
    const env = { FUNCTIONS_EMULATOR: 'true' };
    expect(() => makePush(env, db, fcm, Date.now)).not.toThrow();
    expect(makeRooms(env).kind).toBe('local');
  });
  it('real parts say which setting is missing', () => {
    expect(() => makePush({ PUSH_MODE: 'real' }, db, fcm, Date.now)).toThrow(/APNS_PRIVATE_KEY is not set/);
    expect(() => makeRooms({ ROOMS_MODE: 'livekit' })).toThrow(/LIVEKIT_URL is not set/);
    const env = { PUSH_MODE: 'real', APNS_PRIVATE_KEY: 'x', APNS_KEY_ID: 'x', APNS_TEAM_ID: 'x' };
    expect(makePush(env, db, fcm, Date.now)).toBeInstanceOf(RealPush);
    expect(
      makeRooms({
        ROOMS_MODE: 'livekit',
        LIVEKIT_URL: 'wss://x',
        LIVEKIT_API_KEY: 'k',
        LIVEKIT_API_SECRET: 's',
      }).kind,
    ).toBe('livekit');
  });
  it('real timers go to Cloud Tasks at the exact moment', async () => {
    const enqueue = vi.fn();
    const taskQueue = vi.fn(() => ({ enqueue }));
    const queue = makeTasks(
      production,
      () => ({ taskQueue }) as never,
      async () => {},
      Date.now,
    );
    expect(queue).toBeInstanceOf(CloudTasks);
    await queue.wakeAt('c1', 1_800_000_000_123);
    expect(taskQueue).toHaveBeenCalledWith('callTick');
    expect(enqueue).toHaveBeenCalledWith(
      { callId: 'c1' },
      expect.objectContaining({ scheduleTime: new Date(1_800_000_000_123) }),
    );
    expect(
      makeTasks({ FUNCTIONS_EMULATOR: 'true' }, functions as never, async () => {}, Date.now),
    ).not.toBeInstanceOf(CloudTasks);
  });
});
