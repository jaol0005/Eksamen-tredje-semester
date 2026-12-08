// Linket fra bekræftelsesmailen (FR-003). Kræver login, så bekræftelsen knyttes til den rigtige profil.
import React, { useEffect, useRef, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../src/auth/AuthContext';
import { api, errorMessage } from '../src/api/client';
import type { User } from '../src/api/types';
import { Button, Loading, Notice, Screen, Title } from '../src/ui';

export default function VerifyEmailScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { user, loading, setUser } = useAuth();
  const [state, setState] = useState<{ ok?: boolean; message?: string }>({});
  const started = useRef(false);

  useEffect(() => {
    if (!user || !token || started.current) return;
    started.current = true;
    api<User>('/me/guest-type/email-verification/confirm', { method: 'POST', body: { token } })
      .then((u) => {
        setUser(u);
        setState({ ok: true, message: 'Tak! Du er nu bekræftet som intern gæst, og du betaler intern pris.' });
      })
      .catch((e) => setState({ ok: false, message: errorMessage(e) }));
  }, [user, token, setUser]);

  if (loading) return <Loading />;
  if (!user) return <Redirect href={`/login?next=${encodeURIComponent(`/verify-email?token=${token ?? ''}`)}` as never} />;

  return (
    <Screen>
      <Title>Bekræft intern gæst</Title>
      {!token ? <Notice tone="error">Linket mangler en kode. Bed om et nyt link fra din profil.</Notice> : null}
      {token && state.ok === undefined ? <Loading label="Bekræfter…" /> : null}
      {state.message ? <Notice tone={state.ok ? 'success' : 'error'}>{state.message}</Notice> : null}
      <Button title="Til profil" onPress={() => router.replace('/profile')} />
    </Screen>
  );
}
