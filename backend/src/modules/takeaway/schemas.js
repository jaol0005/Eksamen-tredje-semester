// zod-skemaer for takeaways requests (openapi-takeaway.yaml; FR-004, FR-010, FR-026, C7, R14).
// Alle objekter er .strict(): price, amountOre, unitPriceOre, guestType og andre felter giver 400.
import { z } from 'zod';

const isoDate = z.iso.date();
const hhmm = z
  .string()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Skriv tiden som TT:MM, fx 15:00.');

export const MAX_QUANTITY = 20;

export const orderParams = z.object({ orderId: z.uuid() }).strict();
export const salesPointParams = z.object({ salesPointId: z.uuid() }).strict();
export const soldOutParams = z.object({ salesPointId: z.uuid(), productId: z.uuid() }).strict();
export const closedDateParams = z.object({ salesPointId: z.uuid(), date: isoDate }).strict();

export const pickupOptionsQuery = z.object({ hubId: z.uuid().optional() }).strict();
export const menuQuery = z
  .object({ salesPointId: z.uuid().optional(), pickupDate: isoDate.optional() })
  .strict();
export const mineQuery = z
  .object({ limit: z.coerce.number().int().min(1).max(100).default(30) })
  .strict();
export const overviewQuery = z.object({ hubId: z.uuid(), date: isoDate.optional() }).strict();
export const dateQuery = z.object({ date: isoDate.optional() }).strict();

export const idempotencyHeaders = z.object({ 'idempotency-key': z.uuid() });

export const orderCreate = z
  .object({
    salesPointId: z.uuid(),
    pickupAt: z.iso.datetime({ offset: true }),
    method: z.enum(['card', 'mobilepay', 'apple_pay']),
    lines: z
      .array(
        z
          .object({
            productId: z.uuid(),
            quantity: z.number().int().min(1).max(MAX_QUANTITY),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_QUANTITY),
  })
  .strict()
  .superRefine((body, ctx) => {
    const seen = new Set();
    body.lines.forEach((line, i) => {
      if (seen.has(line.productId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'productId'],
          message: 'Hver ret må kun stå én gang. Ret antallet i stedet.',
        });
      }
      seen.add(line.productId);
    });
    const total = body.lines.reduce((sum, l) => sum + l.quantity, 0);
    if (total > MAX_QUANTITY) {
      ctx.addIssue({
        code: 'custom',
        path: ['lines'],
        message: `Højst ${MAX_QUANTITY} stk. pr. bestilling (du har valgt ${total}).`,
      });
    }
  });

export const settingsBody = z
  .object({
    enabled: z.boolean(),
    weekdays: z.array(z.number().int().min(1).max(7)).max(7),
    windowStart: hhmm,
    windowEnd: hhmm,
    slotMinutes: z.union([5, 10, 15, 20, 30, 60].map((n) => z.literal(n))),
    orderCutoff: hhmm,
    horizonDays: z.number().int().min(1).max(14),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (new Set(s.weekdays).size !== s.weekdays.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['weekdays'],
        message: 'Hver ugedag må kun stå én gang.',
      });
    }
    if (s.windowStart >= s.windowEnd) {
      ctx.addIssue({
        code: 'custom',
        path: ['windowEnd'],
        message: 'Sluttidspunktet skal ligge efter starttidspunktet.',
      });
    }
    if (s.orderCutoff > s.windowStart) {
      ctx.addIssue({
        code: 'custom',
        path: ['orderCutoff'],
        message: 'Bestillingsfristen må senest være ved starttidspunktet.',
      });
    }
  });

export const offeringsBody = z
  .object({ productIds: z.array(z.uuid()).max(50) })
  .strict()
  .refine((b) => new Set(b.productIds).size === b.productIds.length, {
    message: 'Hver ret må kun stå én gang.',
    path: ['productIds'],
  });

export const closedDateBody = z
  .object({ date: isoDate, note: z.string().max(100).optional() })
  .strict();
