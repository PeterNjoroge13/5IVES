import { expect, test } from '@playwright/test';
import { as, ids, Phone } from './phone';

const shown = (p: Phone, text: string | RegExp) => expect(p.page.getByText(text).filter({ visible: true }).first()).toBeVisible();

test('usernames: pick one, get asked by it, say yes, change it, and hide', async ({ browser }) => {
  // Sign-up suggests one from the name, and says when a name is taken.
  const kai = await Phone.open(browser);
  await kai.tap(ids.welcome.start);
  await kai.tap(ids.signIn.newPerson);
  await kai.at(ids.you.name).fill('Kai Lund');
  await expect(kai.at(ids.username.input)).toHaveValue('kailund');
  await kai.at(ids.username.input).fill('@Maya');
  await expect(kai.at(ids.username.input)).toHaveValue('maya');
  await shown(kai, 'That one is taken.');
  await kai.tap(ids.username.idea(0));
  await shown(kai, /^@maya\d+ is free\.$/);
  await kai.at(ids.username.input).fill('kai.lund');
  await kai.tap(ids.you.adult);
  await kai.tap(ids.you.next);
  await kai.tap(ids.hours.save);
  await kai.tap(ids.permissions.skip);
  await kai.tap(ids.invite.skip);

  // Find Sam, who isn't anyone's friend yet.
  await kai.tap(ids.home.invite);
  await shown(kai, /Your username is @kai\.lund/);
  await kai.at(ids.add.input).fill('sam.river');
  await kai.tap(ids.add.find);
  await shown(kai, /can't find anyone called @sam\.river/);
  await kai.at(ids.add.input).fill('@Sam.Rivera');
  await kai.tap(ids.add.find);
  await shown(kai, 'Sam Rivera');
  await kai.tap(ids.add.ask);
  await kai.sees(ids.friends.takeBack('demo-sam'));

  const sam = await Phone.open(browser);
  await sam.signInAs('demo-sam');
  await sam.tap(ids.home.requests);
  await shown(sam, '@kai.lund');
  await sam.page.getByTestId(/^btn-accept-/).filter({ visible: true }).click();
  await expect(kai.at(ids.friends.friend('demo-sam'))).toBeVisible();
  await expect(sam.page.getByTestId(/^btn-accept-/).filter({ visible: true })).toHaveCount(0);

  // A new username, and then nobody can find Sam by it.
  await sam.tap(ids.tab.settings);
  await sam.tap(ids.settings.profile);
  await sam.at(ids.username.input).fill('sammy');
  await sam.tap(ids.profile.save);
  await expect(sam.at(ids.settings.profile)).toContainText('@sammy');
  const look = async (username: string) => ((await as('nia@demo.test', 'findPerson', { username })) as { person: unknown }).person;
  expect(await look('sam.rivera')).toBeNull();
  expect(await look('sammy')).toMatchObject({ displayName: 'Sam Rivera' });
  await sam.tap(ids.settings.findable);
  await sam.at(ids.findable.username).click();
  await expect.poll(() => look('sammy')).toBeNull();
  await kai.close();
  await sam.close();
});

test('contacts: prove a number, look, ask, and take the number away again', async ({ browser }) => {
  const maya = await Phone.open(browser);
  await maya.signInAs('demo-maya');
  await maya.tap(ids.tab.friends);
  await maya.tap(ids.friends.invite);
  await maya.tap(ids.add.contacts);
  await maya.tap(ids.contacts.next);
  await maya.at(ids.contacts.number).fill('12');
  await maya.tap(ids.contacts.next);
  await shown(maya, "That doesn't look like a phone number.");
  await maya.at(ids.contacts.number).fill('+1 (202) 555-0142');
  await maya.tap(ids.contacts.next);
  await maya.at(ids.contacts.code).fill('999999');
  await maya.tap(ids.contacts.next);
  await shown(maya, /That code isn't right/);
  await maya.at(ids.contacts.code).fill('123456');
  await maya.tap(ids.contacts.next);
  await shown(maya, 'Look in your contacts?');
  await maya.tap(ids.contacts.next);

  // Marcus is in the contacts too, but he's a friend already.
  await shown(maya, 'Already here');
  await shown(maya, 'Sam from work');
  await expect(maya.page.getByTestId(/^btn-add-contact-/).filter({ visible: true })).toHaveCount(2);
  await maya.tap(ids.contacts.add(0));
  await shown(maya, 'Asked');
  const nia = await Phone.open(browser);
  await nia.signInAs('demo-nia');
  await nia.tap(ids.tab.friends);
  await nia.tap(ids.friends.report('demo-maya'));
  await nia.sees(ids.screen.report);
  await nia.tap(ids.back);
  await nia.tap(ids.friends.accept('demo-maya'));
  await nia.sees(ids.friends.friend('demo-maya'));

  await maya.page.goto('/settings/find');
  await shown(maya, 'Your number ends in 42');
  await maya.tap(ids.findable.remove);
  await maya.tap(ids.dialog.confirm);
  await shown(maya, 'Add your phone number');
  await maya.close();
  await nia.close();
});

test('times: from Home, pick my own and copy them to every day', async ({ browser }) => {
  const p = await Phone.open(browser);
  // Someone whose hours no other test changes.
  await p.signInAs('demo-nia');
  await p.tap(ids.home.hours);
  await p.tap(ids.hours.preset('custom'));
  await p.tap(ids.hours.start('mon', 0));
  // The list opens at the time that's set now, not at midnight.
  await expect(p.at(ids.hours.time('07:00'))).toBeInViewport();
  await p.page.screenshot({ path: '.artifacts/hours-times.png' });
  await p.tap(ids.hours.time('16:30'));
  await p.tap(ids.hours.end('mon', 0));
  await p.tap(ids.hours.time('19:00'));
  await p.tap(ids.hours.addWindow('mon'));
  await p.tap(ids.hours.copy('mon'));
  await expect(p.at(ids.hours.start('sun', 0))).toHaveText('4:30 pm');
  await p.tap(ids.hours.save);
  await expect(p.at(ids.home.hours)).toContainText('Every day, 4:30 pm to 7 pm and');
  await p.close();
});
