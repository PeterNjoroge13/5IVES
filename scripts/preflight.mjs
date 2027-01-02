// Is this ready to be built for the App Store? Run it before every store build:   npm run preflight
// It only reads files here. It can't know whether calls work on a phone: docs/DEVICE_TESTING.md is for that.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (path) => join(root, path);
const cache = at('node_modules/.cache/friend-call-preflight/facts.mjs');
await build({
  stdin: { contents: `export { brand } from './packages/shared/src/brand'; export { legalIsDraft } from './packages/shared/src/legal';`, resolveDir: root },
  outfile: cache, bundle: true, format: 'esm', platform: 'node', logLevel: 'warning',
});
const { brand, legalIsDraft } = await import(cache);
// What's set in the shell wins, as it does when Expo builds.
const settings = (path) => ({ ...(existsSync(at(path)) ? parseEnv(readFileSync(at(path), 'utf8')) : {}), ...process.env });
const app = settings('apps/mobile/.env.local');
const server = settings('functions/.env');

let missing = 0;
const check = (ok, what, how) => {
  if (!ok) missing++;
  console.log(`${ok ? 'ok      ' : 'MISSING '} ${what}${ok ? '' : `\n           ${how}`}`);
};
const real = (s) => !!s && !/example|your-|YOUR|ABC123DEFG|DEF123GHIJ/.test(s);

console.log('Name and addresses, in packages/shared/src/brand.ts');
check(/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(brand.bundleId) && real(brand.bundleId), `bundle ID ${brand.bundleId}`, 'Choose one only you would use. It can never change after the first upload.');
check(real(brand.supportEmail), `support email ${brand.supportEmail}`, 'Apple and your users need an address that a person reads.');
check(!legalIsDraft, 'privacy policy and terms are final', 'Have someone qualified read them, then set legalIsDraft to false in packages/shared/src/legal.ts.');

console.log('\nThe app, in apps/mobile/.env.local or your EAS environment');
for (const [name, value] of [['EXPO_PUBLIC_BACKEND', 'live'], ['EXPO_PUBLIC_CALL_UI', 'system'], ['EXPO_PUBLIC_CALL_MEDIA', 'livekit'], ['EXPO_PUBLIC_REVIEW_SIGNIN', 'on']])
  check(app[name] === value, `${name}=${value}`, `It is ${app[name] ? `"${app[name]}"` : 'not set'}.`);
for (const name of ['EXPO_PUBLIC_FIREBASE_API_KEY', 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN', 'EXPO_PUBLIC_FIREBASE_PROJECT_ID', 'EXPO_PUBLIC_FIREBASE_APP_ID', 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID', 'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID'])
  check(real(app[name]), name, 'docs/SETUP_FOR_ME.md, steps 2 and 6.');
for (const name of ['EXPO_PUBLIC_SHOTS', 'EXPO_PUBLIC_PLAY']) check(!app[name], `${name} is off`, 'It is only for pictures or for playing.');

console.log('\nThe server, in functions/.env');
check(server.PUSH_MODE === 'real', 'PUSH_MODE=real', 'Without it nobody is rung.');
check(server.ROOMS_MODE === 'livekit', 'ROOMS_MODE=livekit', 'Without it there is no sound.');
check(server.APNS_ENV === 'production', 'APNS_ENV=production', 'TestFlight and App Store builds need it.');
check(server.APNS_BUNDLE_ID === brand.bundleId, 'APNS_BUNDLE_ID matches the bundle ID', `It is ${server.APNS_BUNDLE_ID ?? 'not set'}.`);
for (const name of ['APNS_KEY_ID', 'APNS_TEAM_ID', 'LIVEKIT_URL', 'WEB_ORIGIN']) check(real(server[name]), name, 'docs/SETUP_FOR_ME.md, steps 3, 4 and 7.');
check(/^https:\/\/[^/]+$/.test(server.WEB_ORIGIN ?? ''), 'WEB_ORIGIN is a plain https address', 'No slash at the end.');
check((app.EXPO_PUBLIC_CONTACTS === 'on') === (server.TEXTS_MODE === 'twilio'), 'contacts are on in both the app and the server, or in neither', 'docs/SETUP_FOR_ME.md, step 11.');

console.log('\nPictures');
const icon = readFileSync(at('apps/mobile/assets/images/icon.png'));
check(icon.readUInt32BE(16) === 1024 && icon.readUInt32BE(20) === 1024 && icon[25] === 2, 'the icon is 1024 by 1024 with nothing see-through', 'Run: node apps/mobile/scripts/make-icons.mjs');

console.log(missing ? `\n${missing} missing. Not ready for a store build.` : '\nReady to build. Then docs/DEVICE_TESTING.md, on real phones.');
process.exit(missing ? 1 : 0);
