// Admins startside. Siderne til stamdata og gæstetyper kommer i US4 (T082).
import { Text } from 'react-native';
import { useAuth } from '../../src/auth/AuthContext';
import { Button, Screen, colors } from '../../src/components/ui';

export default function AdminHome() {
  const { user, logout } = useAuth();
  return (
    <Screen title="Admin">
      <Text style={{ fontSize: 17, color: colors.text, marginBottom: 16 }}>
        Hej {user?.name}.{' '}
        {"Her vedligeholder du HUB'er, salgssteder, produkter, priser, lejere og gæstetyper."}
      </Text>
      <Button title="Log ud" variant="secondary" onPress={logout} />
    </Screen>
  );
}
