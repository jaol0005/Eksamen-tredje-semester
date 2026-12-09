import { Stack } from 'expo-router';
import { RoleGate } from '../../src/auth/RoleGate';

export default function StaffLayout() {
  return (
    <RoleGate roles={['staff']}>
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}
