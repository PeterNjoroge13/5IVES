// Puts the server and the website online, and looks at them from the outside afterwards.
//   npm run deploy -- --project YOUR-PROJECT-ID --dry-run     only says what it would do
//   npm run deploy -- --project YOUR-PROJECT-ID
// It costs money once people use it, so nothing else in this project runs it. docs/SETUP_FOR_ME.md comes first.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf('--project');
const project = at >= 0 ? args[at + 1] : undefined;
const dry = args.includes('--dry-run');
const stop = (text) => {
  console.error(text);
  process.exit(1);
};
if (!project || project.startsWith('--')) stop('Say which project: --project YOUR-PROJECT-ID');
if (project.startsWith('demo-')) stop('Demo projects only exist on this computer. Use: npm run demo');

const file = `${root}functions/.env`;
if (!existsSync(file)) stop('functions/.env is missing. Copy functions/.env.example and fill it in.');
const env = parseEnv(readFileSync(file, 'utf8'));
const problems = [
  env.PUSH_MODE === 'real' || 'PUSH_MODE should be real',
  env.ROOMS_MODE === 'livekit' || 'ROOMS_MODE should be livekit',
  ['sandbox', 'production'].includes(env.APNS_ENV) || 'APNS_ENV should be sandbox or production',
  /^https:\/\/[^/]+$/.test(env.WEB_ORIGIN ?? '') || 'WEB_ORIGIN should look like https://your-domain, with no slash at the end',
  /^wss:\/\//.test(env.LIVEKIT_URL ?? '') || 'LIVEKIT_URL should start with wss://',
  ...['APNS_KEY_ID', 'APNS_TEAM_ID', 'APNS_BUNDLE_ID'].map((n) => !!env[n] || `${n} is empty`),
  ...Object.keys(env).filter((n) => /PRIVATE|SECRET|AUTH_TOKEN|PHONE_KEY|LIVEKIT_API_KEY/.test(n)).map((n) => `${n} is a secret. Take it out of functions/.env and use: npx firebase functions:secrets:set ${n}`),
  ...Object.entries(env).filter(([, v]) => /your-|ABC123DEFG|DEF123GHIJ|com\.example/.test(v)).map(([n]) => `${n} still has the example value`),
].filter((p) => p !== true);
if (problems.length) stop(`functions/.env isn't ready:\n  ${problems.join('\n  ')}`);
const changed = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
if (changed && !dry) stop('Commit your changes first, so that what is online can always be found again in Git.');

const steps = [
  ['npm', ['run', 'typecheck']],
  ['npm', ['run', 'test:unit']],
  ['npm', ['run', 'test:emulators']],
  // Asks before it deletes a function that is no longer in the code.
  ['npx', ['firebase', 'deploy', '--project', project, '--only', 'firestore:rules,firestore:indexes,functions,hosting']],
  ['npm', ['run', 'smoke', '--', '--project', project, '--site', env.WEB_ORIGIN]],
];
console.log(`Project ${project}, commit ${execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()}, iPhone pushes: ${env.APNS_ENV}\n`);
for (const [command, parts] of steps) {
  console.log(`> ${command} ${parts.join(' ')}`);
  if (!dry && spawnSync(command, parts, { cwd: root, stdio: 'inherit' }).status !== 0) stop('\nStopped here. Nothing after this step ran.');
}
console.log(dry ? '\nNothing was run.' : '\nOnline. To go back to an older version, check it out in Git and run this again.');
