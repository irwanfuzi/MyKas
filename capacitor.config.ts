import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.mykas.app',
  appName: 'MyKas',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    url: 'https://mykas.pages.dev',
    androidScheme: 'https',
    cleartext: false
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  ios: {
    contentInset: 'never',
    allowsLinkPreview: false,
    scrollEnabled: true
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#730217',
      showSpinner: false
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_mykas',
      iconColor: '#730217',
      sound: 'suara_notif_mykas.wav'
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    }
  }
};

export default config;
