/// <reference types="node" />
import { existsSync } from 'node:fs';

import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the config. This file only adds Firebase for push notifications, which
 * family alerts need on Android: a caregiver's phone gets its push token from Firebase
 * Cloud Messaging. Put google-services.json (from the Firebase console) in the project
 * root, or set GOOGLE_SERVICES_JSON to a file environment variable on EAS.
 * Without it the app still builds; family alerts then show only inside the app.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ??
    (existsSync('./google-services.json') ? './google-services.json' : undefined);

  return {
    ...(config as ExpoConfig),
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };
};
