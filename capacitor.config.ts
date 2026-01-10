import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.possessions.inventory',
  appName: 'Possessions',
  webDir: 'out',
  server: {
    // For development, connect to local dev server
    // Comment out for production builds using static export
    ...(process.env.NODE_ENV === 'development' && {
      url: 'http://localhost:3000',
      cleartext: true,
    }),
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: '#ffffff',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#ffffff',
    },
    Camera: {
      // Request permissions when needed, not on app start
    },
    App: {
      // Handle deep links for possessions:// protocol
    },
  },
  ios: {
    // iOS-specific configuration
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scheme: 'possessions',
    // Support both iPhone and iPad
    // Handled via Info.plist below
  },
  android: {
    // Android-specific configuration
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: process.env.NODE_ENV === 'development',
    // Support both phones and tablets via AndroidManifest
  },
};

export default config;
