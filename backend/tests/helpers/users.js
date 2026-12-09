// Opretter brugere direkte i databasen og giver tokens pr. rolle og gæstetype (C11).
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

export const TEST_PASSWORD = 'test-adgangskode-123';
// Lav bcrypt-cost i tests, så de kører hurtigt. Produktionen bruger 12 (R13).
const passwordHash = bcrypt.hashSync(TEST_PASSWORD, 4);

/**
 * @param {{ query: Function }} db
 * @param {{
 *   role?: 'guest' | 'staff' | 'admin',
 *   guestType?: 'internal' | 'external',
 *   confirmedBy?: 'work_email' | 'admin',
 *   declaredGuestType?: 'internal' | 'external',
 *   defaultHubId?: string | null,
 *   email?: string,
 *   name?: string,
 * }} [options]
 */
export async function createUser(db, options = {}) {
  const role = options.role ?? 'guest';
  const internal = options.guestType === 'internal';
  const confirmedBy = internal ? (options.confirmedBy ?? 'admin') : null;
  const email = options.email ?? `${role}-${randomUUID().slice(0, 8)}@test.dk`;
  let defaultHubId = options.defaultHubId;
  if (defaultHubId === undefined && role === 'guest') {
    const { rows } = await db.query(`SELECT id FROM hubs WHERE code = 'HUB1'`);
    defaultHubId = rows[0]?.id ?? null;
  }
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash, name, role, default_hub_id, declared_guest_type,
                        confirmed_guest_type, guest_type_confirmed_by, guest_type_confirmed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $8::text IS NULL THEN NULL ELSE now() END)
     RETURNING *`,
    [
      email,
      passwordHash,
      options.name ?? `Test ${role}`,
      role,
      defaultHubId ?? null,
      options.declaredGuestType ?? (internal ? 'internal' : 'external'),
      internal ? 'internal' : 'external',
      confirmedBy,
    ],
  );
  return rows[0];
}

/** Et gyldigt token for brugeren (samme format som login). */
export function tokenFor(user, secret = process.env.JWT_SECRET) {
  return jwt.sign({}, secret, { algorithm: 'HS256', subject: user.id, expiresIn: '30d' });
}

/** Opretter en bruger og giver { user, token, auth } til supertest. */
export async function createUserWithToken(db, options = {}) {
  const user = await createUser(db, options);
  const token = tokenFor(user);
  return { user, token, auth: { Authorization: `Bearer ${token}` } };
}
