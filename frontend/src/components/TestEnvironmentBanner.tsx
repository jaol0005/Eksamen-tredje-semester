// Fast banner øverst på alle betalingsskærme: "TESTMILJØ – ingen rigtige penge" + "Nets testmiljø"
// eller "Simuleret" (FR-015, FR-017a, C7, R15). Teksterne kommer fra API'ets banners.
import { StyleSheet, Text, View } from 'react-native';

export const DEFAULT_TEST_BANNER = 'TESTMILJØ – ingen rigtige penge';

export function TestEnvironmentBanner({ banners }: { banners?: string[] | null }) {
  const [main, ...rest] = banners?.length ? banners : [DEFAULT_TEST_BANNER];
  return (
    <View accessibilityRole="header" style={styles.banner}>
      <Text style={styles.main}>{main}</Text>
      {rest.map((b) => (
        <Text key={b} style={styles.channel}>
          {b}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#FFE08A',
    borderBottomColor: '#B58500',
    borderBottomWidth: 2,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  main: { fontSize: 17, fontWeight: '800', color: '#3D2E00', textAlign: 'center' },
  channel: { fontSize: 15, fontWeight: '600', color: '#3D2E00', marginTop: 2 },
});
