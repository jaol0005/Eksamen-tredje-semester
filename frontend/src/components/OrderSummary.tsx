// Visning af en takeaway-bestilling (bekræftelse og liste).
import React from 'react';
import type { Order } from '../api/types';
import { formatDanishDateTime, formatKr } from '../lib/format';
import { ORDER_STATUS, failureText } from '../lib/labels';
import { Badge, H2, P, Row } from '../ui';

export function OrderSummary({ order, showLines = true }: { order: Order; showLines?: boolean }) {
  const s = ORDER_STATUS[order.status];
  return (
    <>
      <Row>
        <Badge label={s.label} tone={s.tone} />
        {order.isTest ? <Badge label="Testbetaling" tone="warning" /> : null}
      </Row>
      <H2>
        {order.orderNumber} · {order.hub} {order.outlet}
      </H2>
      <P>Afhentning {formatDanishDateTime(order.pickupAt)}</P>
      {showLines
        ? order.lines.map((l) => (
            <Row key={l.productId} style={{ justifyContent: 'space-between' }}>
              <P>
                {l.quantity} × {l.name}
              </P>
              <P>{formatKr(l.lineTotalOre)}</P>
            </Row>
          ))
        : null}
      <P style={{ fontWeight: '800' }}>I alt {formatKr(order.totalOre)}</P>
      {order.status === 'failed' ? <P muted>{failureText(order.failureReason)}</P> : null}
    </>
  );
}
