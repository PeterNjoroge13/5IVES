// For whoever runs the app: read reports, close accounts, and ask old versions to update.
// npm run admin -- --project YOUR-PROJECT-ID <command>
// It signs in with Google's own tool, so nothing secret is stored here: gcloud auth application-default login
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { bundle } from '../functions/build.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--project');
const project = at >= 0 ? args.splice(at, 2)[1] : undefined;
const yes = args.includes('--yes');
const [command, ...rest] = args.filter((a) => a !== '--yes');
const HELP = `npm run admin -- --project YOUR-PROJECT-ID <command>

  reports                         reports nobody has dealt with yet
  handled REPORT-ID "what you did"
  suspend USER-ID "why"           closes the account at once
  restore USER-ID                 opens it again
  delete USER-ID                  deletes the account for good, when someone asks by email
  find EMAIL or @USERNAME         the user ID
  min-version ios|android 1.2.0   older apps ask people to update`;
const stop = (text) => {
  console.error(text);
  process.exit(1);
};
if (!command) stop(HELP);
if (!project) stop('Say which project: --project YOUR-PROJECT-ID');
const local = !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (project.startsWith('demo-') && !local) stop('A demo project only exists in the emulators. Set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST.');

const outfile = fileURLToPath(new URL('../node_modules/.cache/friend-call-admin/admin.js', import.meta.url));
await bundle('src/admin.ts', outfile);
const require = createRequire(import.meta.url);
const admin = require(outfile);
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const app = initializeApp({ projectId: project });
const quiet = async () => {};
// Timers, pushes and rooms belong to the server, so nothing here uses them. The server ends a suspended person's call
// within a minute.
const ctx = {
  db: getFirestore(app), auth: getAuth(app), now: () => Date.now(), rng: Math.random, isLocal: local, webOrigin: '',
  push: { incomingCall: quiet, stopRinging: quiet, note: quiet },
  rooms: { kind: 'livekit', ticket: quiet, close: quiet, isStillThere: async () => false },
  tasks: { wakeAt: quiet }, phones: null, timing: quiet,
};

const need = (value, what) => value || stop(`${what} is missing.\n\n${HELP}`);
const nameOf = async (uid) => {
  const user = await ctx.auth.getUser(uid).catch(() => stop(`There is no account ${uid}.`));
  const doc = await ctx.db.doc(`users/${uid}`).get();
  return `${doc.get('displayName') ?? 'no name'} (${user.email ?? 'no email'})`;
};
const sure = async (question) => {
  if (yes) return;
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question(`${question} Type yes: `);
  ask.close();
  if (answer.trim().toLowerCase() !== 'yes') stop('Nothing changed.');
};

switch (command) {
  case 'reports': {
    const list = await admin.openReports(ctx);
    if (!list.length) console.log('No open reports.');
    for (const r of list)
      console.log(`${new Date(r.createdAt).toISOString()}  ${r.reason}\n  about   ${r.aboutName}  ${r.about}  (${r.total} in total)\n  from    ${r.reporter}\n  says    ${JSON.stringify(r.details || 'nothing more')}\n  report  ${r.id}\n`);
    break;
  }
  case 'handled':
    await admin.markHandled(ctx, need(rest[0], 'The report ID'), need(rest[1], 'What you did'));
    console.log('Marked as handled.');
    break;
  case 'suspend': {
    const uid = need(rest[0], 'The user ID');
    const why = need(rest[1], 'The reason');
    await sure(`Close the account of ${await nameOf(uid)}?`);
    await admin.suspend(ctx, uid, why);
    console.log('Closed. They are signed out, a call they are on ends within a minute, and nobody is paired with them.');
    break;
  }
  case 'restore': {
    const uid = need(rest[0], 'The user ID');
    await admin.restore(ctx, uid);
    console.log(`Open again: ${await nameOf(uid)}. They come back on a break until they turn calls on.`);
    break;
  }
  case 'delete': {
    const uid = need(rest[0], 'The user ID');
    await sure(`Delete ${await nameOf(uid)} for good? This can't be undone.`);
    await admin.deleteAccount(ctx, uid);
    console.log('Deleted.');
    break;
  }
  case 'find': {
    if (rest[0]?.startsWith('@')) {
      const name = await ctx.db.doc(`usernames/${rest[0].slice(1).toLowerCase()}`).get();
      if (!name.exists || name.get('releasedAt')) stop('Nobody has that username.');
      console.log(name.get('uid'));
      break;
    }
    const user = await ctx.auth.getUserByEmail(need(rest[0], 'The email')).catch(() => stop('No account has that email.'));
    console.log(user.uid);
    break;
  }
  case 'min-version': {
    const [platform, version] = rest;
    if (!['ios', 'android', 'web'].includes(platform)) stop(HELP);
    if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) stop('Write the version like 1.2.0');
    await sure(`Lock out every ${platform} app older than ${version}?`);
    await admin.setMinVersion(ctx, platform, version);
    console.log('Done.');
    break;
  }
  default:
    stop(HELP);
}
process.exit(0);
