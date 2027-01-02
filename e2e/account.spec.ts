import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { as, ids, Phone } from './phone';

// Playwright runs from e2e/.
const root = resolve('..');
const SITE = 'http://127.0.0.1:5002';
const run = (...args: string[]) =>
  execFileSync(process.execPath, args, {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' },
  });
const admin = (...args: string[]) => run('scripts/admin.mjs', '--project', 'demo-friendcall', '--yes', ...args);

test('making it yours: color, how often, light or dark, and a note that comes up in the call', async ({ browser }) => {
  const maya = await Phone.open(browser);
  await maya.signInAs('demo-maya');
  await maya.tap(ids.tab.settings);

  await maya.tap(ids.settings.profile);
  await maya.tap(ids.you.tint(2));
  await maya.tap(ids.profile.save);
  await maya.sees(ids.screen.settings);

  await maya.tap(ids.settings.rhythm);
  await maya.tap(ids.rhythm.option('weekly'));
  await expect(maya.at(ids.rhythm.option('weekly'))).toHaveAttribute('aria-checked', 'true');
  await maya.tap(ids.back);
  await expect(maya.at(ids.settings.rhythm)).toContainText('About once a week');

  await maya.tap(ids.settings.look);
  const page = () => maya.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await maya.tap(ids.look.option('dark'));
  await expect.poll(page).toBe('rgb(16, 35, 31)');
  await maya.page.reload();
  await expect.poll(page).toBe('rgb(16, 35, 31)');
  await maya.tap(ids.look.option('auto'));
  await maya.tap(ids.back);

  await maya.tap(ids.tab.friends);
  // The same row is on Home, so wait until that's gone.
  await maya.sees(ids.screen.friends);
  await maya.tap(ids.friends.friend('demo-marcus'));
  await maya.at(ids.friend.note).fill('Ask about the move');
  await maya.tap(ids.friend.saveNote);
  await expect(maya.at(ids.friend.saveNote)).toHaveCount(0);
  await maya.tap(ids.back);
  await maya.tap(ids.tab.home);
  await maya.ringMe('demo-marcus', 'answers');
  await maya.tap(ids.call.answer);
  await expect(maya.at(ids.call.note)).toHaveText('Ask about the move');
  // The question takes the note's place, and nothing moves.
  const before = await maya.at(ids.call.hangUp).boundingBox();
  await maya.sees(ids.call.keepTalking);
  await expect(maya.at(ids.call.note)).toHaveCount(0);
  expect(await maya.at(ids.call.hangUp).boundingBox()).toEqual(before);
  await maya.tap(ids.call.hangUp);
  await maya.outcome();
  await maya.tap(ids.call.done);
  await as('maya@demo.test', 'setRhythm', { rhythm: 'daily' });

  // Marcus learned the color and nothing else.
  const marcus = await Phone.open(browser);
  await marcus.signInAs('demo-marcus');
  await marcus.tap(ids.tab.friends);
  await marcus.sees(ids.screen.friends);
  await marcus.tap(ids.friends.friend('demo-maya'));
  await expect(marcus.at(ids.friend.note)).toHaveValue('');
  await expect(marcus.page.getByText(/once a week|the move/)).toHaveCount(0);
  await maya.close();
  await marcus.close();
});

test('an account from start to finish: invite on the website, download, report, suspension, deletion', async ({ browser }) => {
  const zoe = await Phone.open(browser);
  await zoe.tap(ids.welcome.start);
  await zoe.signUp('Zoe Hart');
  const code = new URL((await zoe.at(ids.invite.link).innerText()).trim()).pathname.split('/').pop() as string;
  await zoe.tap(ids.invite.skip);
  await zoe.sees(ids.screen.home);

  // What a friend without the app sees.
  const web = await Phone.open(browser, `${SITE}/i/${code}`);
  await expect(web.page.getByRole('heading', { name: 'Zoe wants to talk to you more' })).toBeVisible();
  await expect(web.page.getByRole('link', { name: 'Open in the app' })).toHaveAttribute('href', `friendcall://i/${code}`);
  await web.page.screenshot({ path: '.artifacts/site-invite.png', fullPage: true });
  await web.page.goto(`${SITE}/i/thisisnotacode123`);
  await expect(web.page.getByRole('heading', { name: 'This invite has run out' })).toBeVisible();
  for (const [path, title] of [['/', /Your phone rings/], ['/support', 'Help'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/delete-account', 'Delete your account']] as const) {
    await web.page.goto(SITE + path);
    await expect(web.page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await web.page.screenshot({ path: `.artifacts/site-${path.slice(1) || 'home'}.png`, fullPage: true });
  }
  await web.close();

  // A name that is really code stays text.
  await as('priya@demo.test', 'updateProfile', { displayName: '<img/src=x/onerror=alert(1)>' });
  const { code: bad } = (await as('priya@demo.test', 'createInvite', {})) as { code: string };
  const trick = await Phone.open(browser, `${SITE}/i/${bad}`);
  await expect(trick.page.getByRole('heading', { name: '<img/src=x/onerror=alert(1)>' })).toBeVisible();
  expect(await trick.page.locator('h1 img').count()).toBe(0);
  await trick.close();

  await zoe.tap(ids.tab.settings);
  const [file] = await Promise.all([zoe.page.waitForEvent('download'), zoe.tap(ids.settings.download)]);
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
  expect(data.profile.name).toBe('Zoe Hart');
  expect(data.invites).toHaveLength(1);

  // Tom reports Lena, and whoever runs the app closes her account.
  const lena = await Phone.open(browser);
  await lena.signInAs('demo-lena');
  await as('wanjiru@demo.test', 'reportUser', { friendUid: 'demo-lena', reason: 'harassment', details: 'Shouting' });
  const reports = admin('reports');
  expect(reports).toContain('Lena Park');
  expect(reports).toContain('Shouting');
  admin('suspend', 'demo-lena', 'harassment');
  await expect(as('lena@demo.test', 'setPaused', { pause: 'off' })).rejects.toThrow(/USER_DISABLED/);
  await lena.tap(ids.tab.settings);
  await lena.tap(ids.settings.rhythm);
  await lena.tap(ids.rhythm.option('some'));
  await expect(lena.page.getByRole('alert').filter({ visible: true })).toContainText(/closed|sign in/i);
  await lena.close();
  admin('restore', 'demo-lena');
  await as('lena@demo.test', 'setPaused', { pause: 'off' });

  // Too old to work, then fine again.
  admin('min-version', 'web', '9.0.0');
  await zoe.sees(ids.screen.update);
  admin('min-version', 'web', '0.0.1');
  await zoe.sees(ids.screen.home);
  await zoe.tap(ids.tab.settings);

  await zoe.tap(ids.settings.deleteAccount);
  await zoe.tap(ids.deleteAccount.confirm);
  await zoe.tap(ids.dialog.confirm);
  await zoe.sees(ids.screen.welcome);
  expect(() => admin('find', 'zoe@demo.test')).toThrow();
  const after = await Phone.open(browser, `${SITE}/i/${code}`);
  await expect(after.page.getByRole('heading', { name: 'This invite has run out' })).toBeVisible();
  await after.close();
  await zoe.close();
});

test('the outside checks pass against this server', () => {
  expect(run('scripts/smoke.mjs', '--local')).toContain('Everything answered as it should');
});
