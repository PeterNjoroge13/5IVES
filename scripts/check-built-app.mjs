// Looks inside a built iPhone app for what Apple checks on upload. Needs a Mac, for plutil:
//   node scripts/check-built-app.mjs PATH/TO/The.app
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const app = process.argv[2];
const read = (file) => JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', join(app, file)], { encoding: 'utf8' }));
const info = read('Info.plist');
const wrong = [];
const want = (ok, what) => {
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`);
  if (!ok) wrong.push(what);
};
for (const mode of ['voip', 'audio']) want(info.UIBackgroundModes?.includes(mode), `runs in the background for ${mode}`);
console.log('      all background modes:', info.UIBackgroundModes?.join(', '));
for (const key of ['NSMicrophoneUsageDescription', 'NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription'])
  want((info[key] ?? '').length > 20 && !/\$\(PRODUCT_NAME\)|Allow /.test(info[key]), `${key}: ${info[key]}`);
// Every text is a question Apple's reviewer will ask about, so list them all.
const texts = Object.keys(info).filter((k) => k.endsWith('UsageDescription'));
console.log('      all permission texts:', texts.join(', '));
// The local network text belongs to Expo's developer tools. A store build must not have it.
for (const key of ['NSLocalNetworkUsageDescription', 'NSUserTrackingUsageDescription', 'NSFaceIDUsageDescription', 'NSLocationWhenInUseUsageDescription', 'NSLocationAlwaysAndWhenInUseUsageDescription'])
  want(!info[key], `no ${key}`);
want(!info.NSAppTransportSecurity?.NSAllowsArbitraryLoads, 'no unencrypted connections to the internet');
want(JSON.stringify(info.UIDeviceFamily) === '[1]', 'iPhone only');
want(existsSync(join(app, 'PrivacyInfo.xcprivacy')), 'has a privacy manifest');
if (existsSync(join(app, 'PrivacyInfo.xcprivacy'))) {
  const privacy = read('PrivacyInfo.xcprivacy');
  want(privacy.NSPrivacyTracking === false, 'says it does not track');
  want(privacy.NSPrivacyCollectedDataTypes?.length >= 8, `says what it collects: ${privacy.NSPrivacyCollectedDataTypes?.map((t) => t.NSPrivacyCollectedDataType.replace('NSPrivacyCollectedDataType', '')).join(', ')}`);
  want(privacy.NSPrivacyAccessedAPITypes?.every((t) => t.NSPrivacyAccessedAPITypeReasons.length), `gives a reason for: ${privacy.NSPrivacyAccessedAPITypes?.map((t) => t.NSPrivacyAccessedAPIType.replace('NSPrivacyAccessedAPICategory', '')).join(', ')}`);
}
console.log(`      version ${info.CFBundleShortVersionString} (${info.CFBundleVersion}), needs iOS ${info.MinimumOSVersion}, built with ${info.DTSDKName}`);
if (wrong.length) process.exit(1);
