// Frokostkøb (data-model-fase1.md; FR-009, C9). Ét køb pr. betaling og én frokost pr. køb.
// Status, beløb, salgssted og gæstetype står kun på payments; betalingsdagen på
// payment_confirmations.confirmed_at.

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE lunch_purchases (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      payment_id uuid NOT NULL UNIQUE REFERENCES payments (id) ON DELETE RESTRICT,
      product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`DROP TABLE lunch_purchases;`);
};
