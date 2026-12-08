// Frokostkøb (fase 1 T029). Status, beløb, salgssted og gæstetype står på payments (3NF).
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE lunch_purchases (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      payment_id uuid NOT NULL UNIQUE REFERENCES payments(id),
      product_id uuid NOT NULL REFERENCES products(id),
      service_date date NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX lunch_purchases_service_date_idx ON lunch_purchases (service_date);
  `);
};

export const down = (pgm) => pgm.sql('DROP TABLE lunch_purchases');
