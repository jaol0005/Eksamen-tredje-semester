import { Stack } from 'expo-router';
import { RoleGate } from '../../src/auth/RoleGate';

export default function AdminLayout() {
  return (
    <RoleGate roles={['admin']}>
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}
