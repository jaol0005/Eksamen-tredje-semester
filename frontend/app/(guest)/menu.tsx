// Ugens menu for medarbejderen, med skift til næste uge (feedback 11/12).
import React, { useState } from 'react';
import { qs } from '../../src/api/client';
import type { MenuWeek } from '../../src/api/types';
import { WeekMenu } from '../../src/components/WeekMenu';
import { addDays, danishToday } from '../../src/lib/format';
import { useLoad } from '../../src/lib/useLoad';
import { Button, Loading, Notice, Row, Screen, Title } from '../../src/ui';

export default function Menu() {
  const [offset, setOffset] = useState(0);
  const date = addDays(danishToday(), offset * 7);
  const { data: week, error } = useLoad<MenuWeek>(`/menu/week${qs({ date })}`);

  return (
    <Screen>
      <Title sub="Menuen hentes automatisk hver søndag for den kommende uge.">{offset === 0 ? 'Ugens menu' : 'Næste uges menu'}</Title>
      <Row>
        <Button title="Denne uge" variant={offset === 0 ? 'primary' : 'secondary'} onPress={() => setOffset(0)} />
        <Button title="Næste uge" variant={offset === 1 ? 'primary' : 'secondary'} onPress={() => setOffset(1)} />
      </Row>
      <Notice tone="error">{error}</Notice>
      {!week && !error ? <Loading /> : null}
      {week ? <WeekMenu week={week} /> : null}
    </Screen>
  );
}
