import { expect, test } from '@playwright/test';
import { ALWAYS, as, ids, MISSED, NEVER, Phone } from './phone';

test('two new people sign up, become friends, ring, keep talking and hang up', async ({ browser }) => {
  const ana = await Phone.open(browser);
  await ana.tap(ids.welcome.start);
  await ana.signUp('Ana Silva');
  await ana.sees(ids.screen.inviteFriends);
  const link = (await ana.at(ids.invite.link).innerText()).trim();
  expect(link).toContain('/i/');
  await ana.tap(ids.invite.skip);
  await ana.sees(ids.home.state('noFriends'));

  // Ben opens the link before he has an account. It has to survive sign-up.
  const ben = await Phone.open(browser, new URL(link).pathname);
  await expect(ben.page.getByText(/Ana/).first()).toBeVisible();
  await ben.tap(ids.invite.accept);
  await ben.tap(ids.welcome.start);
  await ben.signUp('Ben Osei');
  await ben.tap(ids.invite.skip);
  await ben.sees(ids.screen.home);

  await ana.tap(ids.tab.friends);
  await ana.page.getByTestId(/^btn-accept-/).filter({ visible: true }).click();
  await ana.tap(ids.tab.home);
  // Which one depends on the time of day the test runs.
  for (const p of [ana, ben]) await expect(p.page.getByTestId(/^home-state-(waiting|hoursOver)$/).filter({ visible: true })).toBeVisible();

  await ana.ringMe(null, 'none');
  await Promise.all([ana.sees(ids.screen.incoming), ben.sees(ids.screen.incoming)]);
  await Promise.all([ana.tap(ids.call.answer), ben.tap(ids.call.answer)]);
  await Promise.all([ana.sees(ids.call.clock), ben.sees(ids.call.clock)]);

  // The prompt must not move anything.
  const before = await ana.at(ids.call.hangUp).boundingBox();
  await ana.tap(ids.call.keepTalking);
  await ana.sees(ids.call.gotIt);
  expect(await ana.at(ids.call.hangUp).boundingBox()).toEqual(before);
  await expect(ben.page.getByText(/Ana (said|wants|voted)/i)).toHaveCount(0);
  await ben.tap(ids.call.keepTalking);
  // Past the original end, both are still talking.
  await expect(ana.at(ids.call.gotIt)).toBeHidden();
  await ana.page.waitForTimeout(10_000);
  await Promise.all([ana.sees(ids.screen.inCall), ben.sees(ids.screen.inCall)]);

  await ben.tap(ids.call.hangUp);
  expect(await ana.outcome()).toContain('You and Ben');
  expect(await ben.outcome()).toContain('You and Ana');
  await ana.sees(ids.call.streak);
  await expect(ana.at(ids.call.moment)).toHaveText('Your first call together.');
  // Something for next time is saved by leaving, and only Ana has it.
  await ana.tap(ids.call.nextTime);
  await ana.at(ids.friend.note).fill('Ask about the boat');
  await ana.tap(ids.call.done);
  await ben.tap(ids.call.done);
  await Promise.all([ana.sees(ids.home.state('talked')), ben.sees(ids.home.state('talked'))]);
  await ana.tap(ids.tab.friends);
  await ana.page.getByText(/^Ben/).filter({ visible: true }).last().click();
  await expect(ana.at(ids.friend.note)).toHaveValue('Ask about the boat');
  await ana.close();
  await ben.close();
});

test('only one person wants to keep talking: it just ends, the same for both', async ({ browser }) => {
  const maya = await Phone.open(browser);
  const marcus = await Phone.open(browser);
  await maya.signInAs('demo-maya');
  await marcus.signInAs('demo-marcus');
  await maya.ringMe('demo-marcus', 'none');
  await Promise.all([maya.tap(ids.call.answer), marcus.tap(ids.call.answer)]);
  await maya.tap(ids.call.keepTalking);
  const [a, b] = await Promise.all([maya.outcome(), marcus.outcome()]);
  expect(a.replace('Marcus', 'X')).toBe(b.replace('Maya', 'X'));
  await expect(marcus.page.getByText(/keep talking|wanted|voted/i).filter({ visible: true })).toHaveCount(0);
  await maya.close();
  await marcus.close();
});

test('a decline and no answer look the same, and trying someone else reaches a third phone', async ({ browser }) => {
  // Priya is the only other friend of Maya's who can be rung right now.
  for (const [email, availability] of [['tom', NEVER], ['wanjiru', NEVER], ['lena', NEVER], ['marcus', NEVER], ['priya', ALWAYS]] as const)
    await as(`${email}@demo.test`, 'updateAvailability', { availability });

  const maya = await Phone.open(browser);
  await maya.signInAs('demo-maya');
  const priya = await Phone.open(browser);
  await priya.signInAs('demo-priya');

  const answerAlone = async (reply: 'none' | 'declines') => {
    await maya.ringMe('demo-wanjiru', reply);
    await maya.sees(ids.screen.incoming);
    const from = Date.now();
    await maya.tap(ids.call.answer);
    await maya.sees(ids.screen.inCall);
    const during = await maya.at(ids.call.status).innerText();
    const after = await maya.outcome();
    return { during, after, seconds: (Date.now() - from) / 1000 };
  };
  const ignored = await answerAlone('none');
  await maya.tap(ids.call.maybeTomorrow);
  await maya.sees(ids.screen.home);
  const declined = await answerAlone('declines');
  expect(ignored.after).toContain(MISSED);
  expect(declined.after).toBe(ignored.after);
  expect(declined.during).toBe(ignored.during);
  expect(Math.abs(declined.seconds - ignored.seconds)).toBeLessThan(2.5);

  await maya.tap(ids.call.tryElse);
  await priya.sees(ids.screen.incoming);
  await priya.tap(ids.call.answer);
  await Promise.all([maya.sees(ids.call.clock), priya.sees(ids.call.clock)]);
  await maya.tap(ids.call.hangUp);
  expect(await priya.outcome()).toContain('You and Maya');
  await maya.close();
  await priya.close();
});
