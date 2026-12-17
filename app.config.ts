import type { ConfigContext, ExpoConfig } from 'expo/config';

// Runs in Node at config time; the project has no Node type definitions.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { existsSync } = require('fs') as { existsSync: (path: string) => boolean };

/**
 * Everything is configured in app.json; this file only adds what has to come
 * from the environment.
 *
 * google-services.json (Firebase, needed for Android push) is git-ignored, so
 * EAS Build does not upload it. On EAS it comes from the secret file variable
 * GOOGLE_SERVICES_JSON, which holds the path of the file EAS writes for the
 * build; locally the file in the project root is used. Until the Firebase
 * Android app for com.etaxi.drivers exists, neither is there and the build
 * goes without it (push then does not work on Android).
 *
 * GOOGLE_MAPS_ANDROID_API_KEY (Maps SDK for Android, for expo-maps) comes from
 * the EAS environment variable of that name, or from .env.local locally. It is
 * written into the Android manifest, so it is restricted in Google Cloud to
 * this package and its signing certificates rather than kept secret.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ?? (existsSync('./google-services.json') ? './google-services.json' : undefined);
  return {
    ...(config as ExpoConfig),
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
      ...(mapsKey ? { config: { ...config.android?.config, googleMaps: { apiKey: mapsKey } } } : {}),
    },
  };
};
