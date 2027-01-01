import { createHmac } from 'node:crypto';
import type { PhoneService } from '../core/ctx';
import { onlyInEmulator, type Env } from './env';

/** There are few enough phone numbers to try them all, so a plain hash would hide nothing. The key makes it hold. */
export const phoneId = (key: string, phone: string): string => createHmac('sha256', key).update(phone).digest('hex');

/** Sends nothing. The code is always 123456. */
export class LocalPhones implements PhoneService {
  readonly textsPerDay = 200;
  constructor(env: Env = process.env) {
    onlyInEmulator('The local text service', env);
  }
  id(phone: string) {
    return phoneId('local', phone);
  }
  async sendCode() {
    return true;
  }
  async checkCode(_: string, code: string) {
    return code === '123456';
  }
}

export interface TwilioConfig {
  accountSid: string;
  serviceSid: string;
  authToken: string;
  /** Secret, and permanent: a new one makes every saved number unfindable. */
  key: string;
  textsPerDay: number;
}
/** The number isn't real, can't get texts, or is somewhere we don't send. */
const CANT_TEXT = [21211, 21408, 21608, 21614, 60200, 60205, 60220, 60410, 60605];

/** Twilio Verify makes the code, sends it, counts the tries and spots fraud. */
export class TwilioPhones implements PhoneService {
  readonly textsPerDay: number;
  constructor(
    private readonly config: TwilioConfig,
    private readonly http: typeof fetch = fetch,
  ) {
    if (config.key.length < 32) throw new Error('PHONE_KEY must be at least 32 characters.');
    this.textsPerDay = config.textsPerDay;
  }
  id(phone: string) {
    return phoneId(this.config.key, phone);
  }
  async sendCode(phone: string) {
    const { status, body } = await this.post('Verifications', { To: phone, Channel: 'sms' });
    if (status < 300) return true;
    if (CANT_TEXT.includes(body.code as number)) {
      console.warn('Twilio would not text a number', { error: body.code });
      return false;
    }
    throw this.trouble('send a code', status, body);
  }
  async checkCode(phone: string, code: string) {
    const { status, body } = await this.post('VerificationCheck', { To: phone, Code: code });
    if (status < 300) return body.status === 'approved';
    // Too old or already used, or too many wrong tries.
    if (status === 404 || body.code === 60202) return false;
    throw this.trouble('check a code', status, body);
  }
  /** Twilio's own sentence can hold the number, so only its error number is kept. */
  private trouble(what: string, status: number, body: Record<string, unknown>) {
    return new Error(`Twilio couldn't ${what}: HTTP ${status}, error ${Number(body.code) || 'unknown'}`);
  }
  private async post(path: string, form: Record<string, string>) {
    const { accountSid, serviceSid, authToken } = this.config;
    const res = await this.http(`https://verify.twilio.com/v2/Services/${serviceSid}/${path}`, {
      method: 'POST',
      headers: { authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}` },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(10_000),
    });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  }
}
