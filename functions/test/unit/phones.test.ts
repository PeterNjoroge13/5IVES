import { describe, expect, it, vi } from 'vitest';
import { makePhones } from '../../src/services';
import { TwilioPhones } from '../../src/services/phones';

const CONFIG = { accountSid: 'AC1', serviceSid: 'VA1', authToken: 'token', key: 'k'.repeat(32), textsPerDay: 5 };
const NUMBER = '+12025550123';
const answering = (status: number, body: object) => {
  const http = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
  return { http, phones: new TwilioPhones(CONFIG, http as unknown as typeof fetch) };
};

describe('texts', () => {
  it('asks Twilio for a code, and then whether it is right', async () => {
    const send = answering(201, { status: 'pending' });
    expect(await send.phones.sendCode(NUMBER)).toBe(true);
    const [url, init] = send.http.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://verify.twilio.com/v2/Services/VA1/Verifications');
    expect(String(init.body)).toBe('To=%2B12025550123&Channel=sms');
    expect(await answering(200, { status: 'approved' }).phones.checkCode(NUMBER, '1234')).toBe(true);
    expect(await answering(200, { status: 'pending' }).phones.checkCode(NUMBER, '1234')).toBe(false);
    expect(await answering(404, { code: 20404 }).phones.checkCode(NUMBER, '1234')).toBe(false);
    expect(await answering(429, { code: 60202 }).phones.checkCode(NUMBER, '1234')).toBe(false);
  });
  it('tells a bad number from real trouble, and keeps the number out of the log', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await answering(400, { code: 60205, message: `${NUMBER} is a landline` }).phones.sendCode(NUMBER)).toBe(false);
    expect(JSON.stringify(log.mock.calls)).not.toContain('2025550123');
    const e = await answering(401, { code: 20003, message: `no ${NUMBER}` }).phones.sendCode(NUMBER).catch((x: Error) => x);
    expect((e as Error).message).toBe("Twilio couldn't send a code: HTTP 401, error 20003");
    log.mockRestore();
  });
  it('scrambles numbers with the key', () => {
    const id = answering(200, {}).phones.id(NUMBER);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(new TwilioPhones({ ...CONFIG, key: 'x'.repeat(32) }).id(NUMBER)).not.toBe(id);
    expect(() => new TwilioPhones({ ...CONFIG, key: 'short' })).toThrow(/32/);
  });
  it('is simply off until set up, and the pretend one never runs for real people', () => {
    expect(makePhones({})).toBeNull();
    expect(makePhones({ FUNCTIONS_EMULATOR: 'true' })?.textsPerDay).toBe(200);
    expect(() => makePhones({ TEXTS_MODE: 'twilio' })).toThrow(/TWILIO/);
  });
});
