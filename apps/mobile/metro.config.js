/* eslint-disable @typescript-eslint/no-require-imports -- Metro loads this file as CommonJS */
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The local sign-in list shares its demo people with the seed script.
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../../scripts')];

// The play version (scripts/build-play.mjs) is the real app and the real server code in one page, so here,
// and only here, Firebase is swapped for small stand-ins.
if (process.env.EXPO_PUBLIC_PLAY === 'on') {
  const play = (file) => path.resolve(__dirname, 'src/play', file);
  const swap = {
    'firebase/app': play('firebaseApp.ts'),
    'firebase/auth': play('firebaseAuth.ts'),
    'firebase/firestore': play('firebaseFirestore.ts'),
    'firebase/functions': play('firebaseFunctions.ts'),
    'firebase-admin/firestore': play('adminFirestore.ts'),
    'firebase-functions/v2/https': play('functionsHttps.ts'),
    'node:crypto': play('crypto.ts'),
  };
  config.watchFolders.push(path.resolve(__dirname, '../../functions/src'));
  config.cacheVersion = 'play';
  const usual = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, name, platform) =>
    swap[name] ? { type: 'sourceFile', filePath: swap[name] } : (usual ?? context.resolveRequest)(context, name, platform);
}
module.exports = config;
