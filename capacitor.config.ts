import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.samuderakepri.messaging',
  appName: 'SMessaging',
  webDir: 'dist',
  server: {
    url: 'https://com-samuderakepri.web.app',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      'com-samuderakepri.web.app',
      '*.com-samuderakepri.web.app',
      'app.smessaging.web.id',
      'smessaging.web.id',
      '*.smessaging.web.id',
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
    SplashScreen: {
      backgroundColor: '#071D36',
      launchAutoHide: true,
      showSpinner: false,
    },
    LocalNotifications: {
      iconColor: '#0A2540',
    },
  },
};

export default config;
