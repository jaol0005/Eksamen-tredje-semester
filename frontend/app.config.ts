import type { ExpoConfig } from 'expo/config';

const bundleIdentifier = process.env.IOS_BUNDLE_IDENTIFIER ?? 'dk.madkastellet.kantine';
const androidPackage = process.env.ANDROID_PACKAGE ?? 'dk.madkastellet.kantine';

const config: ExpoConfig = {
  name: 'Madkastellet',
  slug: 'madkastellet-kantine',
  scheme: 'madkastellet',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier,
    supportsTablet: true,
    associatedDomains: process.env.LINKING_DOMAIN ? [`applinks:${process.env.LINKING_DOMAIN}`] : [],
  },
  android: {
    package: androidPackage,
    intentFilters: process.env.LINKING_DOMAIN
      ? [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: process.env.LINKING_DOMAIN, pathPrefix: '/' }], category: ['BROWSABLE', 'DEFAULT'] }]
      : [],
  },
  web: {
    bundler: 'metro',
    output: 'single',
    name: 'Madkastellet Kantine',
    shortName: 'Madkastellet',
    themeColor: '#133a32',
    backgroundColor: '#f6f7f4',
  },
  plugins: ['expo-router', 'expo-secure-store'],
  experiments: { typedRoutes: true },
  extra: {
    apiUrls: {
      web: process.env.EXPO_PUBLIC_API_URL_WEB ?? 'http://localhost:8080/api',
      ios: process.env.EXPO_PUBLIC_API_URL_IOS ?? 'http://localhost:3000/api',
      android: process.env.EXPO_PUBLIC_API_URL_ANDROID ?? 'http://10.0.2.2:3000/api',
    },
  },
};

export default config;
