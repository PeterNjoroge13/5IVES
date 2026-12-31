import { expect, type Browser, type Page } from '@playwright/test';
import { ids } from '../apps/mobile/src/lib/testIds';

export { ids };
export const MISSED = "Didn't line up this time";

/** One person's phone: a browser with its own sign-in. */
export class Phone {
  private constructor(
    readonly page: Page,
    readonly errors: string[],
  ) {}

  static async open(browser: Browser, path = '/'): Promise<Phone> {
    const page = await (await browser.newContext()).newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    return new Phone(page, errors);
  }
  /** Screens stay mounted under the current one on web, so only look at what can be seen. */
  at(id: string) {
    return this.page.getByTestId(id).filter({ visible: true }).last();
  }
  async tap(id: string) {
    await this.at(id).click();
  }
  async sees(id: string, ms?: number) {
    await expect(this.at(id)).toBeVisible(ms ? { timeout: ms } : {});
  }
  async signInAs(uid: string) {
    await this.tap(ids.welcome.start);
    await this.tap(ids.signIn.person(uid));
    await this.sees(ids.screen.home);
  }
  /** From the sign-in screen to the invite step. */
  async signUp(name: string) {
    await this.tap(ids.signIn.newPerson);
    await this.at(ids.you.name).fill(name);
    await this.tap(ids.you.adult);
    await this.tap(ids.you.next);
    await this.sees(ids.screen.hoursSetup);
    await this.tap(ids.hours.save);
    await this.sees(ids.screen.permissions);
    await this.tap(ids.permissions.skip);
  }
  async ringMe(friendUid: string | null, reply: 'none' | 'answers' | 'answersAndExtends' | 'declines') {
    await this.tap(ids.dev.open);
    if (friendUid) await this.tap(ids.dev.friend(friendUid));
    await this.tap(ids.dev.reply(reply));
    await this.tap(ids.dev.ring);
  }
  async outcome(): Promise<string> {
    await this.sees(ids.screen.afterCall, 40_000);
    return (await this.at(ids.call.outcome).innerText()).trim();
  }
  async close() {
    expect(this.errors, 'errors on the page').toEqual([]);
    await this.page.context().close();
  }
}

const PROJECT = 'demo-friendcall';
/** Calls the server the way that demo person's phone would. */
export const as = async (email: string, name: string, data: unknown): Promise<unknown> => {
  const post = async (url: string, body: unknown, token?: string) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) throw new Error(`${name}: ${JSON.stringify(json)}`);
    return json;
  };
  const { idToken } = await post(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
    { email, password: 'demo-password', returnSecureToken: true },
  );
  return (await post(`http://127.0.0.1:5001/${PROJECT}/us-central1/${name}`, { data }, idToken as string)).result;
};
export const ALWAYS = Object.fromEntries(
  ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, [{ start: '00:00', end: '24:00' }]]),
);
export const NEVER = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, []]));
