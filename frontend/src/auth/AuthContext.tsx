// Login-tilstand for hele appen (FR-001, FR-003). Rollen bestemmer, hvilke sider brugeren ser.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, onUnauthorized } from '../api/client';
import type { Schemas } from '../api/client';
import { getToken, setToken } from './token';

export type User = Schemas['User'];
type AuthResult = Schemas['AuthResult'];

type AuthState = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: {
    email: string;
    password: string;
    name: string;
    defaultHubId: string;
  }) => Promise<User>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // Kun med et gemt token er der noget at hente ved opstart.
  const [loading, setLoading] = useState(() => getToken() !== null);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      return;
    }
    try {
      setUser(await api<User>('GET', '/me'));
    } catch {
      // 401 rydder tokenet i klienten; netværksfejl lader brugeren være logget ud indtil videre.
      setUser(null);
    }
  }, []);

  useEffect(() => {
    onUnauthorized(() => setUser(null));
    let active = true;
    if (getToken()) {
      api<User>('GET', '/me')
        .catch(() => null)
        .then((me) => {
          if (!active) return;
          setUser(me);
          setLoading(false);
        });
    }
    return () => {
      active = false;
      onUnauthorized(null);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api<AuthResult>('POST', '/auth/login', {
      body: { email, password },
      auth: false,
    });
    setToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(
    async (input: { email: string; password: string; name: string; defaultHubId: string }) => {
      const result = await api<AuthResult>('POST', '/auth/register', { body: input, auth: false });
      setToken(result.token);
      setUser(result.user);
      return result.user;
    },
    [],
  );

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refresh }),
    [user, loading, login, register, logout, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth skal bruges inden i AuthProvider');
  return ctx;
}

/** Startsiden for en rolle. Gæstens forside er "/". */
export function homeFor(role: User['role']): '/' | '/admin' | '/staff' {
  if (role === 'admin') return '/admin';
  if (role === 'staff') return '/staff';
  return '/';
}
