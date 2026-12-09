import { Stack } from 'expo-router';
import { RoleGate } from '../../src/auth/RoleGate';

export default function GuestLayout() {
  return (
    <RoleGate roles={['guest']}>
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}
