// Personale har ingen opgaver i fase 1: køkkenet scanner og godkender ikke (FR-022).
import { Text } from 'react-native';
import { useAuth } from '../../src/auth/AuthContext';
import { Button, Screen, colors } from '../../src/components/ui';

export default function StaffHome() {
  const { user, logout } = useAuth();
  return (
    <Screen title="Personale">
      <Text style={{ fontSize: 17, color: colors.text, marginBottom: 16 }}>
        Hej {user?.name}. Der er ingen opgaver til personalet i appen. Gæsterne viser selv deres
        betalingsskærm ved buffeten, og du skal hverken scanne eller godkende noget.
      </Text>
      <Button title="Log ud" variant="secondary" onPress={logout} />
    </Screen>
  );
}
