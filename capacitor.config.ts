import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.samuderakepri.messaging',
  appName: 'SK Messaging',
  webDir: 'dist',
  server: {
    url: 'https://com-samuderakepri.web.app',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      'com-samuderakepri.web.app',
      '*.com-samuderakepri.web.app',
      'samuderakepri.co.id',
      '*.samuderakepri.co.id',
      '*.firebaseapp.com',
      '*.googleapis.com',
      '*.gstatic.com',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#083B6B',
    },
  },
};

export default config;
