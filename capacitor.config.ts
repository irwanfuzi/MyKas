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
    }
  }
};

export default config;
