// A quick look at a deployed server and website from the outside. It changes nothing and needs no sign-in.
// Run it after every deploy:   npm run smoke -- --project YOUR-PROJECT-ID [--site https://your-domain]
// Against the demo:            npm run smoke -- --local
const args = process.argv.slice(2);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const local = args.includes('--local');
const project = local ? 'demo-friendcall' : value('--project');
if (!project) {
  console.error('Say which project: --project YOUR-PROJECT-ID');
  process.exit(1);
}
const site = (value('--site') ?? (local ? 'http://127.0.0.1:5002' : `https://${project}.web.app`)).replace(/\/$/, '');
const functions = local ? `http://127.0.0.1:5001/${project}/us-central1` : `https://us-central1-${project}.cloudfunctions.net`;
const firestore = `${local ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com'}/v1/projects/${project}/databases/(default)/documents`;

let failed = 0;
const check = async (what, run) => {
  try {
    const problem = await run();
    if (problem) throw new Error(problem);
    console.log(`ok    ${what}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${what}: ${e.message}`);
  }
};
const get = (url) => fetch(url, { signal: AbortSignal.timeout(20_000), redirect: 'manual' });
const callable = async (url, data) => {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data }), signal: AbortSignal.timeout(20_000) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

for (const page of ['/', '/support', '/privacy', '/terms', '/delete-account', '/i/abcdefgh12345678'])
  await check(`page ${page}`, async () => {
    const res = await get(site + page);
    if (res.status !== 200) return `answered ${res.status}`;
    if (!/default-src 'none'/.test(res.headers.get('content-security-policy') ?? '')) return 'the security headers are missing';
    if (res.headers.get('referrer-policy') !== 'no-referrer') return 'invite codes could leak to other sites';
  });
await check('an unknown page says so', async () => ((await get(`${site}/nope`)).status === 404 ? null : 'it should be a 404'));
await check('the website reaches the server', async () => {
  const { status, body } = await callable(`${site}/api/previewInvite`, { code: 'abcdefgh12345678' });
  return status === 200 && body.result?.valid === false ? null : `answered ${status}`;
});
await check('changes need a sign-in', async () => {
  for (const name of ['createInvite', 'setPaused', 'startCallback', 'deleteAccount', 'exportMyData']) {
    const { body } = await callable(`${functions}/${name}`, {});
    if (body.error?.details?.code !== 'signedOut') return `${name} answered ${JSON.stringify(body).slice(0, 120)}`;
  }
});
if (!local)
  await check('developer tools are not there', async () => {
    for (const name of ['devRingMe', 'devTick', 'devFillHistory', 'devShowRecap']) {
      const { status } = await callable(`${functions}/${name}`, {});
      if (status !== 404 && status !== 403) return `${name} answered ${status}`;
    }
  });
await check('the database is closed to strangers', async () => {
  for (const name of ['users', 'publicProfiles', 'friendships', 'calls', 'scheduledRings', 'dailySlots', 'invites', 'reports', 'suspensions', 'usernames', 'phones', 'ops']) {
    const { status } = await get(`${firestore}/${name}`);
    if (status !== 403) return `${name} answered ${status}`;
  }
});
await check('forged call messages are refused', async () => {
  const res = await fetch(`${functions}/livekitWebhook`, { method: 'POST', headers: { authorization: 'forged' }, body: '{}', signal: AbortSignal.timeout(20_000) });
  // The demo has no LiveKit, so there the address isn't in use.
  return res.status === (local ? 404 : 401) ? null : `answered ${res.status}`;
});
if (!local)
  for (const file of ['apple-app-site-association', 'assetlinks.json']) {
    const res = await get(`${site}/.well-known/${file}`).catch(() => null);
    console.log(res?.status === 200 ? `ok    links open the app (${file})` : `note  ${file} isn't there yet, so links open the website first`);
  }
console.log(failed ? `\n${failed} failed.` : '\nEverything answered as it should.');
process.exit(failed ? 1 : 0);
