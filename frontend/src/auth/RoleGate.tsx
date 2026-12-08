// Beskytter en gruppe af sider: ikke logget ind → login; forkert rolle → rollens egen forside.
import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth, homeFor } from './AuthContext';
import { Loading } from '../ui';
import type { Role } from '../api/types';

export function RoleGate({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Redirect href="/login" />;
  if (!roles.includes(user.role)) return <Redirect href={homeFor(user.role) as never} />;
  return <>{children}</>;
}
