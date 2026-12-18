// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // scripts/brand are one-off Node scripts run by hand (see their header comments).
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*', 'scripts/brand/*'],
  },
]);
