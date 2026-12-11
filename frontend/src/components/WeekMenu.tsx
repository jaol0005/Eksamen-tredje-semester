// Ugens menu, mandag–fredag, med dagens ret fremhævet (feedback 11/12).
import React from 'react';
import type { MenuWeek } from '../api/types';
import { capitalize, danishToday, formatDanishDate } from '../lib/format';
import { colors } from '../ui/theme';
import { Badge, Card, H2, Notice, P, Row } from '../ui';

export function WeekMenu({ week }: { week: MenuWeek }) {
  const today = danishToday();
  if (week.unavailable) return <Notice tone="warning">Ugens menu kunne ikke hentes lige nu. Prøv igen senere.</Notice>;
  if (week.days.length === 0) return <Notice tone="info">Der er ingen menu for denne uge endnu.</Notice>;
  return (
    <>
      {week.days.map((d) => (
        <Card key={d.date} accent={d.date === today ? colors.success : undefined}>
          <Row style={{ justifyContent: 'space-between' }}>
            <P muted>{capitalize(formatDanishDate(d.date))}</P>
            {d.date === today ? <Badge label="I dag" tone="success" /> : null}
          </Row>
          <H2>{d.title}</H2>
          {d.description ? <P muted>{d.description}</P> : null}
        </Card>
      ))}
    </>
  );
}
