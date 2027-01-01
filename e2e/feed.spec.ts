import { expect, test } from '@playwright/test';
import { ids, Phone } from './phone';

test('the friends feed: who talked, the boards, and leaving it both ways', async ({ browser }) => {
  const maya = await Phone.open(browser);
  await maya.signInAs('demo-maya');
  await maya.tap(ids.tab.feed);
  await maya.sees(ids.screen.feed);
  await expect(maya.page.getByText(/^Marcus and /).filter({ visible: true }).first()).toBeVisible();
  await maya.tap(ids.feed.half('board'));
  await expect(maya.page.getByText('Most time talking')).toBeVisible();

  const marcus = await Phone.open(browser);
  await marcus.signInAs('demo-marcus');
  await marcus.tap(ids.tab.settings);
  await marcus.tap(ids.settings.feed);
  await marcus.tap(ids.feed.toggle);
  await expect(marcus.page.getByRole('switch', { name: 'Be in the feed' })).not.toBeChecked();
  await marcus.tap(ids.back);
  await marcus.tap(ids.tab.feed);
  await marcus.sees(ids.feed.turnOn);

  await maya.page.reload();
  await maya.tap(ids.tab.feed);
  await maya.sees(ids.feed.half('latest'));
  await expect(maya.page.getByText(/Marcus/).filter({ visible: true })).toHaveCount(0);

  await marcus.tap(ids.feed.turnOn);
  await marcus.sees(ids.feed.half('latest'));
  await marcus.close();
  await maya.close();
});

test('a conversation starter: the same one on both phones, and a new one each time', async ({ browser }) => {
  const maya = await Phone.open(browser);
  const marcus = await Phone.open(browser);
  await maya.signInAs('demo-maya');
  await marcus.signInAs('demo-marcus');
  await maya.ringMe('demo-marcus', 'none');
  await Promise.all([maya.tap(ids.call.answer), marcus.tap(ids.call.answer)]);
  await maya.tap(ids.call.nextStarter);
  await maya.sees(ids.call.starter);
  const first = await maya.at(ids.call.starter).innerText();
  await expect(marcus.at(ids.call.starter)).toHaveText(first);
  await marcus.tap(ids.call.nextStarter);
  await expect(maya.at(ids.call.starter)).not.toHaveText(first);
  await expect(marcus.at(ids.call.starter)).toHaveText(await maya.at(ids.call.starter).innerText());
  await maya.tap(ids.call.hangUp);
  await Promise.all([maya.outcome(), marcus.outcome()]);
  await maya.close();
  await marcus.close();
});
