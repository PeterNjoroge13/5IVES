import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withInfoPlist, type ConfigPlugin } from 'expo/config-plugins';
// Relative paths with .ts on purpose: plain Node loads this file, before any workspace package is bundled.
import { brand } from '../../packages/shared/src/brand.ts';
import { REAL_TIMING } from '../../packages/shared/src/timing.ts';

const image = (name: string) => `./assets/images/${name}.png`;
const microphoneText = `${brand.name} uses your microphone so your friend can hear you during a call. Calls are never recorded.`;

/** Set on a build server. On your own computer, put the file next to this one. */
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json';
const hasGoogleServices = existsSync(resolve(__dirname, googleServicesFile));

/** Google asks every app with this permission to explain itself, so it's only there when it's used. */
const contactsOn = process.env.EXPO_PUBLIC_CONTACTS === 'on';

/** A domain you own, without https://. Leave it unset until the domain serves the two association files. */
const linkDomain = process.env.APP_LINK_DOMAIN?.trim() || null;

/**
 * This app has no camera feature, but the WebRTC and photo libraries contain camera code, and Apple refuses an upload
 * without a text for it (ITMS-90683). Nobody ever sees it, because nothing asks for the camera. So it just says so.
 */
const withHonestCameraText: ConfigPlugin = (config) =>
  withInfoPlist(config, (c) => {
    c.modResults.NSCameraUsageDescription = `${brand.name} doesn't use your camera. Calls are sound only.`;
    return c;
  });

/** Goes up with every upload to the same version. EAS can count by itself, see eas.json. */
const buildNumber = process.env.APP_BUILD_NUMBER?.trim() || '1';
if (!/^[1-9]\d*$/.test(buildNumber)) throw new Error('APP_BUILD_NUMBER should be a whole number.');

/**
 * What the server keeps, for Apple's privacy report. The same facts as in packages/shared/src/legal.ts and
 * docs/app-store/PRIVACY_ANSWERS.md: change them together. React Native adds the reasons for system APIs by itself.
 */
const collected = (type: string, linked = true) => ({
  NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
  NSPrivacyCollectedDataTypeLinked: linked,
  NSPrivacyCollectedDataTypeTracking: false,
  NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
});
const privacyManifests = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  NSPrivacyCollectedDataTypes: [
    ...['Name', 'EmailAddress', 'PhotosorVideos', 'OtherUserContent', 'UserID', 'DeviceID', 'OtherDataTypes'].map((t) => collected(t)),
    ...(contactsOn ? [collected('PhoneNumber'), collected('Contacts')] : []),
    collected('CrashData', false),
  ],
};

const plugins: NonNullable<ExpoConfig['plugins']> = [
  // The play version is one file, so its pages can't be loaded one by one.
  process.env.EXPO_PUBLIC_PLAY === 'on' ? ['expo-router', { asyncRoutes: { web: false } }] : 'expo-router',
  [
    'expo-splash-screen',
    { image: image('splash-icon'), imageWidth: 180, backgroundColor: brand.colors.paper, dark: { image: image('splash-icon'), backgroundColor: brand.colors.night } },
  ],
  'expo-font',
  [
    'expo-callkit-telecom',
    {
      microphonePermission: microphoneText,
      cameraPermission: false,
      supportsVideo: false,
      incomingCallTimeout: REAL_TIMING.ringMs / 1000,
      outgoingCallTimeout: (REAL_TIMING.ringMs + REAL_TIMING.connectMs) / 1000,
      // After answering we wait for the friend to answer too, then for the sound to connect.
      fulfillAnswerCallTimeout: (REAL_TIMING.ringMs + REAL_TIMING.connectMs) / 1000,
      // A history entry would offer a "call back" that ignores the friend's hours.
      includesCallsInRecents: false,
      iconTemplateIos: image('callkit-icon'),
      notificationIconAndroid: image('notification-icon'),
      notificationStringsAndroid: { default: { answer: 'Answer', decline: 'Not now' } },
    },
  ],
  ['@livekit/react-native-expo-plugin', { android: { audioType: 'communication' } }],
  ['@config-plugins/react-native-webrtc', { microphonePermission: microphoneText }],
  ['expo-notifications', { icon: image('notification-icon'), color: brand.colors.tomato }],
  'expo-apple-authentication',
  // No Face ID text: the saved sign-in never asks for it.
  ['expo-secure-store', { faceIDPermission: false }],
  ['expo-contacts', { contactsPermission: `${brand.name} checks which of your contacts are here, so you can add them. The numbers are compared once and not kept.` }],
  [
    'expo-image-picker',
    {
      photosPermission: `${brand.name} opens your photos so you can pick a picture for your friends to see.`,
      cameraPermission: false,
      // Not `false`: that would block the microphone for the whole Android app.
      microphonePermission: microphoneText,
    },
  ],
  ['expo-build-properties', { android: { minSdkVersion: 26 } }],
];

export default ({ config }: ConfigContext): ExpoConfig =>
  // Applied before the other plugins, because the first one added has the last word.
  withHonestCameraText({
    ...config,
    name: brand.name,
    slug: brand.slug,
    scheme: brand.scheme,
    version: '1.0.0',
    orientation: 'portrait',
    icon: image('icon'),
    userInterfaceStyle: 'automatic',
    backgroundColor: brand.colors.paper,
    ios: {
      bundleIdentifier: brand.bundleId,
      buildNumber,
      privacyManifests,
      supportsTablet: false,
      deploymentTarget: '16.4',
      usesAppleSignIn: true,
      ...(linkDomain && { associatedDomains: [`applinks:${linkDomain}`] }),
    },
    android: {
      package: brand.bundleId,
      versionCode: Number(buildNumber),
      // iPhone gets this one by itself. Sign-in pages use it to come back to the app.
      scheme: brand.bundleId,
      adaptiveIcon: { foregroundImage: image('adaptive-icon'), backgroundColor: brand.colors.night },
      blockedPermissions: ['android.permission.CAMERA', 'android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.WRITE_CONTACTS', ...(contactsOn ? [] : ['android.permission.READ_CONTACTS'])],
      ...(hasGoogleServices && { googleServicesFile }),
      ...(linkDomain && {
        intentFilters: [
          {
            action: 'VIEW',
            autoVerify: true,
            data: [{ scheme: 'https', host: linkDomain, pathPrefix: '/i/' }],
            category: ['BROWSABLE', 'DEFAULT'],
          },
        ],
      }),
    },
    web: { bundler: 'metro', output: 'single', favicon: image('favicon') },
    plugins,
    ...(process.env.EAS_PROJECT_ID && { extra: { eas: { projectId: process.env.EAS_PROJECT_ID } } }),
  });
