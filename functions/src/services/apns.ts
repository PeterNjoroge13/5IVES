import { sign } from 'node:crypto';
import { connect, type ClientHttp2Session } from 'node:http2';
import type { ApnsRequest } from './payloads';

export interface ApnsKey {
  /** The contents of the .p8 file from Apple. */
  privateKey: string;
  keyId: string;
  teamId: string;
}

const b64 = (o: object): string => Buffer.from(JSON.stringify(o)).toString('base64url');

/** Apple's provider token: a small ES256 JWT that proves who is sending. */
export const apnsJwt = (key: ApnsKey, nowMs: number): string => {
  const unsigned = `${b64({ alg: 'ES256', kid: key.keyId })}.${b64({ iss: key.teamId, iat: Math.floor(nowMs / 1000) })}`;
  // A .p8 pasted into a one-line variable often has "\n" written out.
  const pem = key.privateKey.replace(/\\n/g, '\n');
  const signature = sign('sha256', Buffer.from(unsigned), { key: pem, dsaEncoding: 'ieee-p1363' });
  return `${unsigned}.${signature.toString('base64url')}`;
};

export type ApnsResult = 'sent' | 'gone' | 'failed';

export const APNS_ORIGINS = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
};

/** Sends to Apple over one shared HTTP/2 connection. */
export class ApnsClient {
  private session: ClientHttp2Session | null = null;
  private jwt: { token: string; madeAt: number } | null = null;

  constructor(
    private readonly key: ApnsKey,
    private readonly origin: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Apple refuses tokens older than an hour, and also refuses new ones made too often. */
  private token(): string {
    if (!this.jwt || this.now() - this.jwt.madeAt > 45 * 60_000)
      this.jwt = { token: apnsJwt(this.key, this.now()), madeAt: this.now() };
    return this.jwt.token;
  }

  private connection(): ClientHttp2Session {
    if (this.session && !this.session.closed && !this.session.destroyed) return this.session;
    const s = connect(this.origin);
    const forget = () => {
      if (this.session === s) this.session = null;
    };
    s.on('error', (e) => {
      console.error('The connection to Apple failed', e.message);
      forget();
    });
    s.on('close', forget);
    s.on('goaway', forget);
    this.session = s;
    return s;
  }

  send(deviceToken: string, r: ApnsRequest): Promise<ApnsResult> {
    return new Promise((resolve) => {
      const req = this.connection().request({
        ':method': 'POST',
        ':path': `/3/device/${encodeURIComponent(deviceToken)}`,
        authorization: `bearer ${this.token()}`,
        'content-type': 'application/json',
        ...r.headers,
      });
      let status = 0;
      let answer = '';
      req.setEncoding('utf8');
      req.setTimeout(10_000, () => req.close());
      req.on('response', (h) => (status = Number(h[':status'])));
      req.on('data', (d: string) => (answer += d));
      req.on('error', (e) => console.error('A push to Apple failed', e.message));
      // Fires after success, failure and timeout alike.
      req.on('close', () => {
        if (status === 200) return resolve('sent');
        if (status) console.error('Apple turned a push down', status, answer);
        // Only 410 means the token is finished. A 400 can also be our own wrong setting.
        resolve(status === 410 ? 'gone' : 'failed');
      });
      req.end(r.body);
    });
  }

  close(): void {
    this.session?.close();
  }
}
