// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // scripts/brand are one-off Node scripts run by hand (see their header comments).
    // supabase/functions are Deno Edge Functions, checked by Supabase when deployed.
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*', 'scripts/brand/*', 'supabase/functions/**'],
  },
]);
