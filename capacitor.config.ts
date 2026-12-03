import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.paradoxkey.vault',
  appName: 'ParadoxKey',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
