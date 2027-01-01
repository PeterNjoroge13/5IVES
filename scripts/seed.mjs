// Adds eight demo people, their friendships and months of past calls to the local emulators.
// Start the emulators first, then: node scripts/seed.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { bundle } from '../functions/build.mjs';
import { demoPeople } from './demo-people.mjs';

const { FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST } = process.env;
if (!FIRESTORE_EMULATOR_HOST || !FIREBASE_AUTH_EMULATOR_HOST) {
  console.error(
    'This only runs against the local emulators. Set both of these, then try again:\n' +
      '  FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/seed.mjs',
  );
  process.exit(1);
}

const project = process.env.GCLOUD_PROJECT ?? 'demo-friendcall';
if (!project.startsWith('demo-')) {
  console.error(`This only works with a demo project. "${project}" looks like a real one.`);
  process.exit(1);
}

// The seed shares its code with the functions, so its history always matches the real rules.
// It's built outside functions/, because the running emulator restarts when a file there changes.
const outfile = fileURLToPath(new URL('../node_modules/.cache/friend-call-seed/seed.js', import.meta.url));
await bundle('src/dev/seed.ts', outfile);
const require = createRequire(import.meta.url);
const { seedDemo } = require(outfile);
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const app = initializeApp({ projectId: project });
const { calls } = await seedDemo(getFirestore(app), getAuth(app), demoPeople, Date.now());
console.log(`Added ${demoPeople.length} demo people and ${calls} past calls.`);
for (const p of demoPeople)
  console.log(`  ${p.name.padEnd(16)} ${p.email.padEnd(20)} ${p.password}  (${p.timeZone})`);
process.exit(0);
