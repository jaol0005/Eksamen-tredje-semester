// Valg af standard-HUB som store radioknapper med salgsstederne under (FR-002, FR-025).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Hub } from '../api/me';
import { colors } from './ui';

export function HubPicker({
  hubs,
  value,
  onChange,
  disabled,
}: {
  hubs: Hub[];
  value: string | null;
  onChange: (hubId: string) => void;
  disabled?: boolean;
}) {
  return (
    <View accessibilityRole="radiogroup" style={styles.hubs}>
      {hubs.map((hub) => {
        const selected = hub.id === value;
        const points = (hub.salesPoints ?? []).map((sp) => sp.name).join(', ');
        return (
          <Pressable
            key={hub.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(hub.id)}
            style={[styles.hub, selected && styles.hubSelected]}
          >
            <Text style={[styles.hubName, selected && styles.selectedText]}>{hub.code}</Text>
            {points ? (
              <Text style={[styles.hubPoints, selected && styles.selectedText]}>{points}</Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  hubs: { gap: 8, marginBottom: 8 },
  hub: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 14,
  },
  hubSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  hubName: { fontSize: 18, fontWeight: '700', color: colors.text },
  hubPoints: { fontSize: 15, color: colors.muted, marginTop: 2 },
  selectedText: { color: colors.white },
});
