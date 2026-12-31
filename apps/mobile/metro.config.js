/* eslint-disable @typescript-eslint/no-require-imports -- Metro loads this file as CommonJS */
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The local sign-in list shares its demo people with the seed script.
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../../scripts')];
module.exports = config;
