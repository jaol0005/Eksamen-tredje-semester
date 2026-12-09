// Nets' indlejrede kortformular (FR-011, FR-017a, C2, R1). Indlæser checkout.js fra Nets'
// testmiljø og starter formularen med paymentId og den offentlige checkout-nøgle. Ved
// "payment-completed" går appen til retur-siden. Komponenten bekræfter aldrig selv noget:
// retur-siden beder backenden verificere betalingen hos Nets.
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { colors } from './ui';

const CONTAINER_ID = 'nets-checkout-container';

type DibsCheckout = {
  on: (event: string, handler: (data?: unknown) => void) => void;
  cleanup?: () => void;
};
type DibsGlobal = {
  Checkout: new (options: {
    checkoutKey: string;
    paymentId: string;
    containerId: string;
    language?: string;
  }) => DibsCheckout;
};

function loadScript(src: string): Promise<void> {
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existing && (window as unknown as { Dibs?: DibsGlobal }).Dibs) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('checkout.js kunne ikke indlæses')));
    if (!existing) {
      script.src = src;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

export function NetsEmbeddedCheckout({
  paymentId,
  checkoutKey,
  scriptUrl,
  onCompleted,
}: {
  paymentId: string;
  checkoutKey: string;
  scriptUrl: string;
  onCompleted: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const completedRef = useRef(onCompleted);
  useEffect(() => {
    completedRef.current = onCompleted;
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let checkout: DibsCheckout | null = null;
    let cancelled = false;
    loadScript(scriptUrl)
      .then(() => {
        if (cancelled) return;
        const Dibs = (window as unknown as { Dibs?: DibsGlobal }).Dibs;
        if (!Dibs) throw new Error('Nets-formularen kunne ikke startes');
        const container = document.getElementById(CONTAINER_ID);
        if (container) container.innerHTML = '';
        checkout = new Dibs.Checkout({
          checkoutKey,
          paymentId,
          containerId: CONTAINER_ID,
          language: 'da-DK',
        });
        checkout.on('payment-completed', () => completedRef.current());
      })
      .catch(() => {
        if (!cancelled) {
          setError(
            "Nets' kortformular kunne ikke indlæses. Tjek forbindelsen, og genindlæs siden, eller vælg en anden betalingsmetode.",
          );
        }
      });
    return () => {
      cancelled = true;
      checkout?.cleanup?.();
    };
  }, [paymentId, checkoutKey, scriptUrl]);

  if (Platform.OS !== 'web') {
    return <Text style={styles.error}>Kortbetaling virker kun i browseren.</Text>;
  }

  return (
    <View style={styles.wrapper}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {/* Nets' iframe indsættes her. Kortdata når aldrig appen eller vores server (C7). */}
      <View nativeID={CONTAINER_ID} style={styles.container} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginTop: 12 },
  container: {
    minHeight: 420,
    backgroundColor: colors.white,
    borderRadius: 12,
    overflow: 'hidden',
  },
  error: { color: '#7A1C16', fontSize: 15, marginBottom: 8 },
});
