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
  {
    // The phone's default alert box ignores DoseDuck's colours, font and dark mode.
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Alert'],
              message: 'Use showDialog from @/lib/dialog, which matches the app’s look.',
            },
          ],
        },
      ],
    },
  },
]);
