// Personalets startside. Frokost: ingen opgaver – køkkenet scanner og godkender ikke (FR-022).
// Takeaway (fase 2): oversigten over betalte bestillinger med Klar, Udleveret og udsolgt.
import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { useAuth } from '../../src/auth/AuthContext';
import { Button, Screen, colors } from '../../src/components/ui';

export default function StaffHome() {
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <Screen title="Personale">
      <Text style={{ fontSize: 17, color: colors.text, marginBottom: 16 }}>
        Hej {user?.name}. Ved frokostbuffeten viser gæsterne selv deres betalingsskærm, og du skal
        hverken scanne eller godkende noget.
      </Text>
      <Button title="Takeaway" onPress={() => router.push('/staff/takeaway')} />
      <Button title="Log ud" variant="secondary" onPress={logout} />
    </Screen>
  );
}
