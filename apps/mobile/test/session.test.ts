import { FAST_TIMING, newCall, type AppErrorCode, type AudioTicket, type CallDoc, type MyCallState } from '@app/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CallSession, MICROPHONE_OFF, type SessionApi } from '../src/calling/session';
import { MicrophoneOff, type CallMedia, type MediaHandlers, type NativeCallHandlers, type NativeCallUI } from '../src/calling/types';
import { ServerClock } from '../src/lib/clock';

const ME = 'me';
const FRIEND = 'zoe';
const DEVICE = 'device-1';
const T0 = 1_800_000_000_000;

class Refused extends Error {
  constructor(readonly code: AppErrorCode) {
    super(code);
  }
}
const flush = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

const setup = () => {
  const docs = new Map<string, CallDoc>();
  const watchers = new Map<string, Set<(c: CallDoc | null) => void>>();
  const put = (id: string, patch: Partial<CallDoc>) => {
    docs.set(id, { ...(docs.get(id) as CallDoc), ...patch });
    for (const fn of watchers.get(id) ?? []) fn(docs.get(id) as CallDoc);
  };
  const create = (id: string, kind: CallDoc['kind'] = 'daily', startedBy?: string) =>
    docs.set(id, {
      ...newCall({ members: [ME, FRIEND], kind, roomName: id }, T0, FAST_TIMING).call,
      startedBy: startedBy ?? null,
    });
  const state = (callId: string, phase: MyCallState['phase'], deviceId: string | null = null): MyCallState => ({
    callId, phase, deviceId, updatedAt: T0,
  });
  const ticket = (callId: string): AudioTicket => ({ callId, token: 't', url: null, roomName: callId });

  const api = {
    answerCall: vi.fn(async ({ callId }: { callId: string }) => ticket(callId)),
    declineCall: vi.fn(async () => undefined),
    markConnected: vi.fn(async () => undefined),
    voteExtend: vi.fn(async () => undefined),
    hangUp: vi.fn(async () => undefined),
    tryFallback: vi.fn(async () => ticket('c2')),
    startCallback: vi.fn(async () => ticket('c2')),
  } satisfies SessionApi;

  let handlers: MediaHandlers | null = null;
  const media = {
    connect: vi.fn(async (_t: AudioTicket, h: MediaHandlers) => {
      handlers = h;
    }),
    disconnect: vi.fn(async () => undefined),
    setMuted: vi.fn(async () => undefined),
    setSpeaker: vi.fn(async () => undefined),
  } satisfies CallMedia;

  let native: NativeCallHandlers | null = null;
  const ui = {
    systemScreen: false,
    start: vi.fn((h: NativeCallHandlers) => {
      native = h;
      return () => undefined;
    }),
    registerPush: vi.fn(() => () => undefined),
    showIncoming: vi.fn(async () => undefined),
    showOutgoing: vi.fn(async () => undefined),
    answeredInApp: vi.fn(async () => undefined),
    connected: vi.fn(async () => undefined),
    ended: vi.fn(async () => undefined),
    setMuted: vi.fn(async () => undefined),
  } satisfies NativeCallUI;

  const waits: { ms: number; go: () => void }[] = [];
  const session = new CallSession({
    uid: ME,
    deviceId: DEVICE,
    api,
    watchCall: (id, fn) => {
      const set = watchers.get(id) ?? new Set();
      watchers.set(id, set.add(fn));
      if (docs.has(id)) fn(docs.get(id) as CallDoc);
      return () => set.delete(fn);
    },
    person: () => ({ name: 'Zoe', photoURL: null }),
    media,
    ui,
    clock: new ServerClock(() => T0),
    localNow: () => T0,
    wait: (ms) => new Promise((go) => waits.push({ ms, go })),
    explain: (e) => ({ message: 'Try again.', code: e instanceof Refused ? e.code : 'unexpected' }),
  });
  session.start();
  return {
    session, api, media, ui, waits, docs, put, create, state,
    view: () => session.getView(),
    audio: () => handlers as MediaHandlers,
    native: () => native as NativeCallHandlers,
    watching: (id: string) => watchers.get(id)?.size ?? 0,
  };
};
type Kit = ReturnType<typeof setup>;

const ring = (k: Kit, kind: CallDoc['kind'] = 'daily') => {
  k.create('c1', kind);
  k.session.onState(k.state('c1', 'ringing'));
};
const answer = async (k: Kit) => {
  await k.session.answer();
  k.session.onState(k.state('c1', 'answered', DEVICE));
};
const talk = async (k: Kit, kind: CallDoc['kind'] = 'daily') => {
  ring(k, kind);
  await answer(k);
  k.audio().onConnected();
  k.put('c1', { status: 'connecting', connectDeadline: T0 + 1 });
  k.put('c1', { status: 'active', connectedAt: T0, endsAt: T0 + 15_000, promptAt: T0 + 7000 });
};
const over: Partial<CallDoc> = { status: 'ended', endedAt: T0 + 15_000, outcome: 'talked', durationSeconds: 15 };
const missed: Partial<CallDoc> = { status: 'missed', endedAt: T0 + 12_000, outcome: 'didntLineUp' };

describe('call session', () => {
  let k: Kit;
  beforeEach(() => {
    k = setup();
  });

  it('goes from ringing to talking to the after-call screen', async () => {
    ring(k);
    expect(k.view()).toMatchObject({ phase: 'incoming', friendUid: FRIEND });
    expect(k.ui.showIncoming).toHaveBeenCalledWith({ callId: 'c1', friendUid: FRIEND, friendName: 'Zoe', photoURL: null });
    await answer(k);
    expect(k.view().phase).toBe('getting');
    expect(k.api.markConnected).not.toHaveBeenCalled();
    k.audio().onConnected();
    expect(k.api.markConnected).toHaveBeenCalledWith({ callId: 'c1' });
    expect(k.view().phase).toBe('getting');
    k.put('c1', { status: 'connecting', connectDeadline: T0 + 1 });
    expect(k.view().phase).toBe('connecting');
    k.put('c1', { status: 'active', connectedAt: T0, endsAt: T0 + 15_000, promptAt: T0 + 7000 });
    expect(k.view().phase).toBe('active');
    k.session.onState(null);
    expect(k.view().phase).toBe('active');
    k.put('c1', over);
    expect(k.view()).toMatchObject({ phase: 'over', canTryElse: false });
    expect(k.media.disconnect).toHaveBeenCalled();
    expect(k.ui.ended).toHaveBeenCalledWith('c1', 'ended');
    k.put('c1', { streakAfter: 4 });
    expect(k.view().call?.streakAfter).toBe(4);
    k.session.dismiss();
    expect(k.view().phase).toBe('idle');
    expect(k.watching('c1')).toBe(0);
  });

  it('shows the same waiting state however the friend is reacting', async () => {
    ring(k);
    await answer(k);
    const before = k.view();
    k.put('c1', {});
    expect({ ...k.view(), call: null }).toEqual({ ...before, call: null });
  });

  it('offers someone else only after a daily miss that I answered', async () => {
    ring(k);
    await answer(k);
    k.put('c1', missed);
    expect(k.view()).toMatchObject({ phase: 'over', canTryElse: true });

    const b = setup();
    ring(b);
    b.put('c1', missed);
    expect(b.view()).toMatchObject({ phase: 'over', canTryElse: false });

    const c = setup();
    ring(c, 'callback');
    await answer(c);
    c.put('c1', missed);
    expect(c.view()).toMatchObject({ phase: 'over', canTryElse: false });
  });

  it('goes home silently after a decline, and stays there', async () => {
    ring(k);
    k.session.decline();
    expect(k.view().phase).toBe('idle');
    expect(k.api.declineCall).toHaveBeenCalledTimes(1);
    k.session.onState(k.state('c1', 'ringing'));
    k.session.onState(k.state('c1', 'dismissed'));
    k.put('c1', missed);
    expect(k.view().phase).toBe('idle');
  });

  it('stops quietly when another device answers', () => {
    ring(k);
    k.session.onState(k.state('c1', 'answered', 'device-2'));
    expect(k.view().phase).toBe('idle');
    expect(k.ui.ended).toHaveBeenCalledWith('c1', 'otherDevice');
  });

  it('stops quietly when the answer loses to another device', async () => {
    ring(k);
    k.api.answerCall.mockRejectedValueOnce(new Refused('otherDevice'));
    await k.session.answer();
    expect(k.view().phase).toBe('idle');
  });

  it('treats an answer that is too late as a miss', async () => {
    ring(k);
    k.api.answerCall.mockRejectedValueOnce(new Refused('tooLate'));
    await k.session.answer();
    expect(k.view()).toMatchObject({ phase: 'over', canTryElse: false });
    k.put('c1', missed);
    expect(k.view().phase).toBe('over');
  });

  it('keeps ringing with a message when the answer cannot be sent', async () => {
    ring(k);
    k.api.answerCall.mockRejectedValueOnce(new Error('offline'));
    await k.session.answer();
    expect(k.view()).toMatchObject({ phase: 'incoming', error: 'Try again.' });
    await answer(k);
    expect(k.view()).toMatchObject({ phase: 'getting', error: null });
  });

  it('answers once, even with two taps', async () => {
    ring(k);
    await Promise.all([k.session.answer(), k.session.answer()]);
    expect(k.api.answerCall).toHaveBeenCalledTimes(1);
  });

  it('answers a call the person picked up on the lock screen before the app loaded it', async () => {
    k.native().onAnswer('c1');
    ring(k);
    await flush();
    expect(k.api.answerCall).toHaveBeenCalledTimes(1);
    expect(k.ui.answeredInApp).not.toHaveBeenCalled();
  });

  it('declines a call the person turned away before the app loaded it', () => {
    k.native().onDecline('c1');
    ring(k);
    expect(k.api.declineCall).toHaveBeenCalledWith({ callId: 'c1' });
    expect(k.view().phase).toBe('idle');
  });

  it('rejoins after a reload in the middle of a call', async () => {
    k.create('c1');
    k.put('c1', { status: 'active', connectedAt: T0, endsAt: T0 + 15_000, promptAt: T0 + 7000 });
    k.session.onState(k.state('c1', 'answered', DEVICE));
    expect(k.view()).toMatchObject({ phase: 'active', quality: 'reconnecting' });
    k.waits.shift()?.go();
    await flush();
    expect(k.media.connect).toHaveBeenCalledTimes(1);
    k.audio().onConnected();
    expect(k.view().quality).toBe('good');
    expect(k.api.markConnected).toHaveBeenCalled();
  });

  it('says nothing new when the app opens onto a call that already ended', () => {
    k.create('c1');
    k.put('c1', missed);
    k.session.onState(k.state('c1', 'ringing'));
    expect(k.view().phase).toBe('idle');
  });

  it('joins again when the audio drops for good', async () => {
    await talk(k);
    k.audio().onDisconnected();
    expect(k.view()).toMatchObject({ phase: 'active', quality: 'reconnecting' });
    k.waits.shift()?.go();
    await flush();
    expect(k.media.connect).toHaveBeenCalledTimes(2);
  });

  it('says when the microphone is off, keeps trying, and recovers', async () => {
    k.media.connect.mockRejectedValueOnce(new MicrophoneOff());
    ring(k);
    await answer(k);
    expect(k.view()).toMatchObject({ phase: 'getting', error: MICROPHONE_OFF });
    k.waits.at(-1)?.go();
    await flush();
    k.audio().onConnected();
    expect(k.view().error).toBeNull();
  });

  it('still says so after the call never connected', async () => {
    k.media.connect.mockRejectedValue(new MicrophoneOff());
    ring(k);
    await answer(k);
    k.put('c1', { status: 'ended', outcome: 'didntLineUp', endedAt: T0 + 1 });
    expect(k.view()).toMatchObject({ phase: 'over', error: MICROPHONE_OFF });
  });

  it('hangs up: audio stops at once, the ending comes from the server', async () => {
    await talk(k);
    k.session.hangUp();
    expect(k.view().phase).toBe('ending');
    expect(k.media.disconnect).toHaveBeenCalled();
    expect(k.api.hangUp).toHaveBeenCalledWith({ callId: 'c1' });
    k.put('c1', { ...over, durationSeconds: 4 });
    expect(k.view()).toMatchObject({ phase: 'over' });
  });

  it('stops showing a call when the server never confirms the hang up', async () => {
    await talk(k);
    k.session.hangUp();
    k.waits.find((w) => w.ms === 8000)?.go();
    await flush();
    expect(k.view().phase).toBe('idle');
  });

  it('goes home silently when I hang up before we are talking', async () => {
    ring(k);
    await answer(k);
    k.session.hangUp();
    expect(k.view().phase).toBe('idle');
    expect(k.api.hangUp).toHaveBeenCalledWith({ callId: 'c1' });
    k.put('c1', missed);
    expect(k.view().phase).toBe('idle');
  });

  it('votes once and can try again if it did not go through', async () => {
    await talk(k);
    k.api.voteExtend.mockRejectedValueOnce(new Error('offline'));
    await k.session.keepTalking();
    expect(k.view()).toMatchObject({ voted: false, error: 'Try again.' });
    await k.session.keepTalking();
    await k.session.keepTalking();
    expect(k.api.voteExtend).toHaveBeenCalledTimes(2);
    expect(k.view()).toMatchObject({ voted: true, error: null });
  });

  it('never ends a call on its own when time runs out', async () => {
    await talk(k);
    for (const w of k.waits) w.go();
    await flush();
    expect(k.view().phase).toBe('active');
  });

  it('calls a friend, and ignores its own state until the server replies', async () => {
    k.create('c2', 'callback', ME);
    let reply: (t: AudioTicket) => void = () => undefined;
    k.api.startCallback.mockReturnValueOnce(new Promise<AudioTicket>((r) => (reply = r)));
    const started = k.session.callFriend(FRIEND);
    expect(k.view()).toMatchObject({ phase: 'outgoing', friendUid: FRIEND, callId: null });
    k.session.onState(k.state('c2', 'answered', DEVICE));
    expect(k.api.answerCall).not.toHaveBeenCalled();
    reply({ callId: 'c2', token: 't', url: null, roomName: 'c2' });
    expect(await started).toBeNull();
    expect(k.view()).toMatchObject({ phase: 'outgoing', callId: 'c2', friendUid: FRIEND });
    expect(k.ui.showOutgoing).toHaveBeenCalledTimes(1);
    expect(k.media.connect).toHaveBeenCalledTimes(1);
  });

  it('hangs up a call that was cancelled while it was starting', async () => {
    k.create('c2', 'callback', ME);
    let reply: (t: AudioTicket) => void = () => undefined;
    k.api.startCallback.mockReturnValueOnce(new Promise<AudioTicket>((r) => (reply = r)));
    const started = k.session.callFriend(FRIEND);
    k.session.hangUp();
    k.session.onState(k.state('c2', 'answered', DEVICE));
    expect(k.view().phase).toBe('idle');
    reply({ callId: 'c2', token: 't', url: null, roomName: 'c2' });
    await started;
    expect(k.api.hangUp).toHaveBeenCalledWith({ callId: 'c2' });
    expect(k.view().phase).toBe('idle');
    expect(k.media.connect).not.toHaveBeenCalled();
  });

  it('shows a ring that came in while a call of mine failed to start', async () => {
    k.create('c1');
    let fail: (e: Error) => void = () => undefined;
    k.api.startCallback.mockReturnValueOnce(new Promise<AudioTicket>((_r, no) => (fail = no)));
    const started = k.session.callFriend(FRIEND);
    k.session.onState(k.state('c1', 'ringing'));
    fail(new Refused('busy'));
    expect(await started).toBe('Try again.');
    expect(k.view()).toMatchObject({ phase: 'incoming', callId: 'c1' });
  });

  it('tries someone else, and stops offering when nobody is free', async () => {
    ring(k);
    await answer(k);
    k.put('c1', missed);
    k.api.tryFallback.mockRejectedValueOnce(new Refused('nobodyFree'));
    await k.session.tryElse();
    expect(k.view()).toMatchObject({ phase: 'over', canTryElse: false, tryingElse: false, error: 'Try again.' });

    const b = setup();
    ring(b);
    await answer(b);
    b.put('c1', missed);
    b.create('c2', 'fallback', ME);
    await b.session.tryElse();
    expect(b.view()).toMatchObject({ phase: 'outgoing', callId: 'c2' });
  });

  it('keeps mute in step with the system', async () => {
    await talk(k);
    k.session.setMuted(true);
    expect(k.ui.setMuted).toHaveBeenCalledWith('c1', true);
    k.native().onMuteChanged(true);
    k.native().onMuteChanged(false);
    expect(k.view().muted).toBe(false);
    expect(k.media.setMuted).toHaveBeenCalledTimes(2);
    expect(k.ui.setMuted).toHaveBeenCalledTimes(1);
  });
});

describe('server clock', () => {
  it('trusts the phone unless the facts rule it out', () => {
    let local = T0;
    const clock = new ServerClock(() => local);
    clock.received(T0 - 80);
    clock.writtenAfter(T0 + 40, T0);
    expect(clock.offset).toBe(0);
    // This phone is two minutes slow.
    clock.received(T0 + 120_000);
    expect(clock.now()).toBe(T0 + 120_000);
    local += 1000;
    expect(clock.now()).toBe(T0 + 121_000);
  });
  it('notices a phone that runs fast', () => {
    const clock = new ServerClock(() => T0);
    clock.writtenAfter(T0 - 60_000, T0);
    expect(clock.offset).toBe(-60_000);
  });
});
