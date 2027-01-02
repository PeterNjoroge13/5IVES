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
 * The WebRTC plugin always adds a camera text. This app has no camera feature, so take it out again.
 * Apple's upload check may still ask for one (ITMS-90683), because the WebRTC library contains camera code.
 * Only if that happens, set APP_STORE_CAMERA_TEXT to an honest sentence. The app still never opens the camera.
 */
const withoutCameraText: ConfigPlugin = (config) =>
  withInfoPlist(config, (c) => {
    const text = process.env.APP_STORE_CAMERA_TEXT;
    if (text) c.modResults.NSCameraUsageDescription = text;
    else delete c.modResults.NSCameraUsageDescription;
    return c;
  });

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
  withoutCameraText({
    ...config,
    name: brand.name,
    slug: brand.slug,
    scheme: brand.scheme,
    version: '0.1.0',
    orientation: 'portrait',
    icon: image('icon'),
    userInterfaceStyle: 'automatic',
    backgroundColor: brand.colors.paper,
    ios: {
      bundleIdentifier: brand.bundleId,
      supportsTablet: false,
      deploymentTarget: '16.4',
      usesAppleSignIn: true,
      ...(linkDomain && { associatedDomains: [`applinks:${linkDomain}`] }),
    },
    android: {
      package: brand.bundleId,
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
