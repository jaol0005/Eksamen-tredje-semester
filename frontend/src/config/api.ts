import { Platform } from 'react-native';

// Expo statically inlines EXPO_PUBLIC_* only when referenced directly.
const webApiUrl = process.env.EXPO_PUBLIC_API_URL_WEB ?? '/api';
const iosApiUrl = process.env.EXPO_PUBLIC_API_URL_IOS ?? 'http://localhost:3000/api';
const androidApiUrl = process.env.EXPO_PUBLIC_API_URL_ANDROID ?? 'http://10.0.2.2:3000/api';
const apiUrl = Platform.OS === 'ios' ? iosApiUrl : Platform.OS === 'android' ? androidApiUrl : webApiUrl;
export const API_BASE_URL = apiUrl.replace(/\/$/, '');
