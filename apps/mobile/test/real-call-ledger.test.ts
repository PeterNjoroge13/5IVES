import { beforeEach, describe, expect, it } from 'vitest';
import { CallLedger, type SystemSession } from '../src/calling/real/call-ledger';

const ringing = (id: string, serverCallId: string, status: SystemSession['status'] = 'ringing'): SystemSession => ({
  id, origin: 'incoming', status, incomingCallEvent: { serverCallId },
});

let ledger: CallLedger;
beforeEach(() => {
  ledger = new CallLedger();
});

describe('one call reported twice', () => {
  it('does not need showing after a push already showed it', () => {
    expect(ledger.needsShowing('c1')).toBe(true);
    expect(ledger.added(ringing('s1', 'c1'))).toEqual({ action: 'track', callId: 'c1', answerNow: false });
    expect(ledger.needsShowing('c1')).toBe(false);
  });
  it('dismisses the second copy and keeps the first', () => {
    ledger.added(ringing('s1', 'c1'));
    expect(ledger.added(ringing('s2', 'c1'))).toEqual({ action: 'dismiss', reason: 'otherDevice' });
    expect(ledger.sessionIdOf('c1')).toBe('s1');
    expect(ledger.endedBySystem('s2')).toBeNull();
  });
  it('accepts hearing about the same session again', () => {
    ledger.added(ringing('s1', 'c1'));
    expect(ledger.added(ringing('s1', 'c1')).action).toBe('track');
  });
  it('dismisses a push that arrives after the call is over', () => {
    expect(ledger.endedByApp('c1', 'didntLineUp')).toBeNull();
    expect(ledger.needsShowing('c1')).toBe(false);
    expect(ledger.added(ringing('s1', 'c1'))).toEqual({ action: 'dismiss', reason: 'didntLineUp' });
  });
  it('ignores calls that did not come from our server', () => {
    expect(ledger.added({ id: 'x', origin: 'outgoingSystem', status: 'requesting' }).action).toBe('ignore');
  });
});

describe('answering', () => {
  it('tells the app once, then connects with the request the system gave', () => {
    ledger.added(ringing('s1', 'c1'));
    expect(ledger.answered('s1', 'r1')).toBe('c1');
    expect(ledger.answered('s1', 'r1')).toBeNull();
    expect(ledger.connected('c1')).toEqual({ kind: 'fulfill', requestId: 'r1' });
    expect(ledger.connected('c1')).toBeNull();
  });
  it('handles an answer from the lock screen before the app had started', () => {
    expect(ledger.answered('s1', 'r1')).toBeNull();
    expect(ledger.hasEarlyAnswer('s1')).toBe(true);
    ledger.added(ringing('s1', 'c1', 'connecting'));
    expect(ledger.answered('s1', null)).toBe('c1');
    expect(ledger.hasEarlyAnswer('s1')).toBe(false);
    expect(ledger.connected('c1')).toEqual({ kind: 'fulfill', requestId: 'r1' });
  });
  it('does not repeat an answer that was tapped inside the app', () => {
    ledger.added(ringing('s1', 'c1'));
    expect(ledger.answeredInApp('c1')).toBe('s1');
    expect(ledger.answered('s1', 'r1')).toBeNull();
    expect(ledger.connected('c1')).toEqual({ kind: 'fulfill', requestId: 'r1' });
  });
  it('answers as soon as a slow push shows a call that was already answered in the app', () => {
    expect(ledger.answeredInApp('c1')).toBeNull();
    expect(ledger.added(ringing('s1', 'c1'))).toEqual({ action: 'track', callId: 'c1', answerNow: true });
  });
  it('fulfills late when the sound connected before the system asked', () => {
    ledger.answeredInApp('c1');
    ledger.added(ringing('s1', 'c1'));
    expect(ledger.connected('c1')).toBeNull();
    ledger.answered('s1', 'r1');
    expect(ledger.afterAnswer('c1')).toEqual({ kind: 'fulfill', requestId: 'r1' });
  });
});

describe('outgoing calls', () => {
  it('waits for the system to accept the call before saying it connected', () => {
    ledger.outgoing('c1', 's1');
    expect(ledger.connected('c1')).toBeNull();
    expect(ledger.started('s1')).toEqual({ kind: 'reportOutgoing', sessionId: 's1' });
    expect(ledger.connected('c1')).toBeNull();
    expect(ledger.started('s1')).toBeNull();
  });
  it('notices a call that ended while the system was still starting it', () => {
    expect(ledger.outgoing('c1', 's1')).toBeNull();
    ledger.endedByApp('c2', 'ended');
    expect(ledger.outgoing('c2', 's2')).toBe('ended');
  });
  it('is a hang up when ended on the system screen, never a decline', () => {
    ledger.outgoing('c1', 's1');
    expect(ledger.endedBySystem('s1')).toEqual({ callId: 'c1', kind: 'hangUp' });
  });
});

describe('ending', () => {
  it('is a decline before answering and a hang up after', () => {
    ledger.added(ringing('s1', 'c1'));
    expect(ledger.endedBySystem('s1')).toEqual({ callId: 'c1', kind: 'decline' });
    ledger.added(ringing('s2', 'c2'));
    ledger.answered('s2', 'r2');
    expect(ledger.endedBySystem('s2')).toEqual({ callId: 'c2', kind: 'hangUp' });
  });
  it('is safe to do twice, and does not echo back to the app', () => {
    ledger.added(ringing('s1', 'c1'));
    ledger.answered('s1', 'r1');
    expect(ledger.endedByApp('c1', 'failed')).toEqual({ sessionId: 's1', requestId: 'r1' });
    expect(ledger.endedByApp('c1', 'ended')).toBeNull();
    expect(ledger.endedBySystem('s1')).toBeNull();
    expect(ledger.connected('c1')).toBeNull();
  });
  it('says nothing to the app when the system stops ringing by itself', () => {
    ledger.added(ringing('s1', 'c1'));
    ledger.timedOut('s1');
    expect(ledger.endedBySystem('s1')).toBeNull();
    expect(ledger.needsShowing('c1')).toBe(false);
  });
  it('forgets old finished calls but never a live one', () => {
    ledger.added(ringing('live', 'live'));
    for (let i = 0; i < 60; i++) ledger.endedByApp(`c${i}`, 'ended');
    expect(ledger.sessionIdOf('live')).toBe('live');
    expect(ledger.needsShowing('c0')).toBe(true);
    expect(ledger.needsShowing('c59')).toBe(false);
  });
});

describe('mute', () => {
  beforeEach(() => {
    ledger.added(ringing('s1', 'c1'));
  });
  it('ignores the echo of a change made in the app', () => {
    expect(ledger.requestMute('c1', true)).toBe('s1');
    expect(ledger.muteReported('s1', true)).toBe(false);
  });
  it('ignores both echoes of a quick double tap', () => {
    ledger.requestMute('c1', true);
    ledger.requestMute('c1', false);
    expect(ledger.muteReported('s1', true)).toBe(false);
    expect(ledger.muteReported('s1', false)).toBe(false);
  });
  it('passes on the system mute button', () => {
    expect(ledger.muteReported('s1', true)).toBe(true);
    expect(ledger.requestMute('c1', true)).toBeNull();
  });
  it('recovers when the system refuses', () => {
    ledger.requestMute('c1', true);
    ledger.muteFailed('c1', true);
    expect(ledger.requestMute('c1', true)).toBe('s1');
  });
});

describe('a no on the lock screen before the app was listening', () => {
  it('does not ring again for that call, and says so once', () => {
    ledger.vanishedEarly('s1', 1_000);
    expect(ledger.wasDismissedEarly('c1', 9_000)).toBe(true);
    expect(ledger.needsShowing('c1')).toBe(false);
    expect(ledger.wasDismissedEarly('c1', 9_000)).toBe(false);
  });
  it('does not swallow a later call', () => {
    ledger.vanishedEarly('s1', 1_000);
    expect(ledger.wasDismissedEarly('c2', 100_000)).toBe(false);
    expect(ledger.needsShowing('c2')).toBe(true);
  });
  it('leaves a call alone that is still on the screen', () => {
    ledger.added(ringing('s1', 'c1'));
    ledger.vanishedEarly('s1', 1_000);
    expect(ledger.wasDismissedEarly('c1', 2_000)).toBe(false);
  });
});
