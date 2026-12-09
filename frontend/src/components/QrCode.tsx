// QR-kode til telefon-linket i den simulerede Apple Pay (FR-017a). Tegnes lokalt (pakken qrcode);
// linket sendes ikke til nogen ekstern tjeneste.
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';

export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const [result, setResult] = useState<{ value: string; uri: string } | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { margin: 1, width: size * 2, errorCorrectionLevel: 'M' })
      .then((uri) => {
        if (active) setResult({ value, uri });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  const uri = result?.value === value ? result.uri : null;
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          accessibilityLabel="QR-kode, der åbner betalingsarket på telefonen"
        />
      ) : (
        <ActivityIndicator />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
});
