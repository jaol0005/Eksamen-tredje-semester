import { Linking, Platform } from 'react-native';

const base = 'https://hubnordic.madkastel.dk/menu';
export const menuLinks = [
  { label: 'HUB1', url: `${base}/hub1` },
  { label: 'HUB2', url: `${base}/hub2` },
  { label: 'HUB3', url: `${base}/hub3` },
  { label: 'Madboderne', url: `${base}/foodcourt` },
  { label: 'Alle menuer', url: base },
];

export function menuUrl(hubCode?: string, outletName?: string) {
  if (/madboder|food\s*court|globetrot|homebound/i.test(outletName ?? '')) return menuLinks[3].url;
  return menuLinks.find((item) => item.label === hubCode)?.url ?? base;
}

export async function openMenu(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    try { await Linking.openURL(url); } catch { await Linking.openURL(base); }
  }
}
