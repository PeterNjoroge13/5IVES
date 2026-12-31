import { AVAILABILITY_PRESETS, FAST_TIMING, newCall, type CallDoc, type RecapDoc, type UserDoc } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { homeState } from '../src/features/home/homeState';
import { recapScene } from '../src/features/recap/scene';
import { toAppError } from '../src/lib/errors';
import { placeOf, scrub } from '../src/lib/scrub';
import { clockLeft, clockSoFar, hoursSummary, resumeTime, spokenLeft, timeLabel } from '../src/lib/format';

const zone = 'America/New_York';
/** Friday, January 8 2027, 5 pm in New York. */
const NOW = Date.UTC(2027, 0, 8, 22);
const HOUR = 3_600_000;
const me: UserDoc = {
  displayName: 'Me', photoURL: null, timeZone: zone, createdAt: 0, availability: AVAILABILITY_PRESETS.evenings, ringsPaused: false, pausedUntil: null,
  skipDate: null, onboardingComplete: true, isAdultConfirmed: true, hasDevice: true, notificationsEnabled: true, plan: 'free',
};
const past = (friend: string, at: number, outcome: CallDoc['outcome'], seconds = 0): CallDoc => ({
  ...newCall({ members: ['me', friend], kind: 'daily', roomName: 'r' }, at, FAST_TIMING).call,
  status: outcome === 'talked' ? 'ended' : 'missed', endedAt: at, outcome, durationSeconds: seconds,
});
const see = (p: Partial<Parameters<typeof homeState>[0]>) => homeState({ uid: 'me', me, friendUids: ['ann', 'bo'], waitingOn: 0, calls: [], noOverlap: null, now: NOW, ...p });

describe('home', () => {
  it('waits by default', () => expect(see({})).toEqual({ kind: 'waiting' }));
  it('puts a pause first, and forgets one that has passed', () => {
    expect(see({ me: { ...me, ringsPaused: true, pausedUntil: NOW + 1 } })).toEqual({ kind: 'paused', until: NOW + 1 });
    expect(see({ me: { ...me, ringsPaused: true, pausedUntil: NOW - 1 } }).kind).toBe('waiting');
  });
  it('skips only on the chosen date', () => {
    expect(see({ me: { ...me, skipDate: '2027-01-08' } }).kind).toBe('skipping');
    expect(see({ me: { ...me, skipDate: '2027-01-07' } }).kind).toBe('waiting');
  });
  it('prefers talking over a later miss', () => {
    const calls = [past('ann', NOW - HOUR, 'didntLineUp'), past('bo', NOW - 2 * HOUR, 'talked', 300)];
    expect(see({ calls })).toEqual({ kind: 'talked', friendUid: 'bo', seconds: 300 });
  });
  it('offers a callback only to someone who is still a friend', () => {
    expect(see({ calls: [past('ann', NOW - HOUR, 'didntLineUp')] })).toEqual({ kind: 'missed', friendUid: 'ann', canCallBack: true });
    expect(see({ calls: [past('gone', NOW - HOUR, 'didntLineUp')] })).toMatchObject({ canCallBack: false });
  });
  it('ignores yesterday and calls still going on', () => {
    const live = newCall({ members: ['ann', 'me'], kind: 'daily', roomName: 'r' }, NOW, FAST_TIMING).call;
    expect(see({ calls: [live, past('ann', NOW - 24 * HOUR, 'talked', 300)] }).kind).toBe('waiting');
  });
  it('explains when nobody shares my hours, but not when one friend does', () => {
    expect(see({ noOverlap: ['ann', 'bo'] }).kind).toBe('noHours');
    expect(see({ noOverlap: ['ann'] }).kind).toBe('waiting');
  });
  it('knows when my own hours are over', () => expect(see({ now: NOW + 5 * HOUR }).kind).toBe('hoursOver'));
  it('asks for a friend when there is none', () => expect(see({ friendUids: [], waitingOn: 1 })).toEqual({ kind: 'noFriends', waitingOn: 1 }));
});

describe('words', () => {
  it('reads times the way people say them', () => {
    expect(['18:00', '18:30', '00:30', '12:00', '24:00'].map(timeLabel)).toEqual(['6 pm', '6:30 pm', '12:30 am', 'noon', 'midnight']);
    expect(hoursSummary(AVAILABILITY_PRESETS.evenings)).toBe('Every day, 6 pm to 9 pm');
    expect(hoursSummary(AVAILABILITY_PRESETS.weekends)).toBe('Weekends, 10 am to 9 pm');
  });
  it('counts down to zero and stops there', () => {
    expect([300_000, 299_100, 59_001, 1, 0, -900].map(clockLeft)).toEqual(['5:00', '5:00', '1:00', '0:01', '0:00', '0:00']);
    expect(clockSoFar(3_599_999)).toBe('59:59');
    expect(spokenLeft(61_000)).toBe('1 minute 1 second left');
  });
  it('adds the date when a weekday could mean two days', () => {
    expect(resumeTime(NOW + 24 * HOUR, zone, NOW)).toBe('Saturday at 5:00 pm');
    expect(resumeTime(NOW + 168 * HOUR, zone, NOW)).toBe('Friday, January 15 at 5:00 pm');
  });
  it('shows the server\'s own sentence, and hides anything technical', () => {
    expect(toAppError(Object.assign(new Error('Nobody is free. [400]'), { details: { code: 'nobodyFree' } }))).toMatchObject({ code: 'nobodyFree', message: 'Nobody is free.' });
    expect(toAppError(new Error('internal: ECONNREFUSED')).message).not.toContain('ECONN');
  });
});

describe('recap picture', () => {
  const recap: RecapDoc = {
    uid: 'me', month: '2026-12', createdAt: 0, totalCalls: 3, totalSeconds: 900, peopleUids: [], mostCalled: 'ann',
    people: ['Ann Lee', 'Bo Chen', 'Cy Diaz'].map((displayName, i) => ({ uid: `u${i}`, displayName, calls: 1, seconds: 300 })),
    longestGap: { uid: 'u1', displayName: 'Bo Chen', days: 40 },
  };
  const text = (names: boolean) => recapScene(recap, names).map((s) => (s.kind === 'text' ? s.text : '')).join(' ');
  it('has no names unless asked', () => {
    expect(text(false)).not.toMatch(/Ann|Bo|Cy/);
    expect(text(true)).toMatch(/Ann.*Bo.*Cy.*Bo/);
  });
  it('keeps every ring on the card', () => {
    for (const s of recapScene(recap, true)) if (s.kind === 'ring') expect(s.x + s.r).toBeLessThanOrEqual(1080 - 80);
  });
});
describe('fewer calls than one a day', () => {
  it('says any day, never whether today is one', () => {
    expect(see({ me: { ...me, rhythm: 'weekly' } })).toEqual({ kind: 'waiting', someDay: true });
    expect(see({ me: { ...me, rhythm: 'daily' } })).toEqual({ kind: 'waiting' });
  });
});
describe('crash reports', () => {
  it('leave out who it was', () => {
    const text = scrub('Failed for ann.lee@example.com at users/abcDEF1234567890abcDEF12345 with data:image/jpeg;base64,AAAA in Home.tsx:12', 500);
    expect(text).toBe('Failed for [email] at users/[id] with [picture] in Home.tsx:12');
    expect(scrub('x'.repeat(900), 500)).toHaveLength(500);
    expect(placeOf('/friend/abc123?x=1')).toBe('/friend');
    expect(placeOf('/')).toBe('/');
  });
});
