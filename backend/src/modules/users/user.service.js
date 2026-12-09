// Profil, login og roller (FR-001–FR-005, R13). Modulet ejer users, tenants,
// tenant_email_domains og email_verifications.
import bcrypt from 'bcrypt';
import { ConflictError, UnauthenticatedError, ValidationError } from '../../http/errors.js';

export const BCRYPT_COST = 12;

/** users-rækken som kontraktens User. */
export function toUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    defaultHubId: row.default_hub_id ?? null,
    declaredGuestType: row.declared_guest_type,
    confirmedGuestType: row.confirmed_guest_type,
    guestTypeConfirmedBy: row.guest_type_confirmed_by ?? null,
    workEmail: row.work_email ?? null,
    workEmailVerified: row.work_email_verified_at != null,
  };
}

const USER_COLUMNS = `id, email, name, role, default_hub_id, declared_guest_type, confirmed_guest_type,
  guest_type_confirmed_by, work_email, work_email_verified_at`;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   locations: ReturnType<typeof import('../locations/location.service.js').createLocationService>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 *   bcryptCost?: number,
 * }} deps
 */
export function createUserService({ db, locations, auth, bcryptCost = BCRYPT_COST }) {
  // Bruges, så et login med en ukendt mail tager lige så lang tid som en forkert adgangskode.
  const dummyHash = bcrypt.hashSync('ingen-bruger', bcryptCost);

  /** Opretter en gæst. En ny bruger er altid rollen guest og ekstern (FR-005). */
  async function register({ email, password, name, defaultHubId }) {
    const hub = await locations.getActiveHub(defaultHubId);
    if (!hub) {
      throw new ValidationError(undefined, [
        { field: 'defaultHubId', message: "HUB'en findes ikke eller er lukket. Vælg en anden." },
      ]);
    }
    const passwordHash = await bcrypt.hash(password, bcryptCost);
    try {
      const { rows } = await db.query(
        `INSERT INTO users (email, password_hash, name, role, default_hub_id)
         VALUES ($1, $2, $3, 'guest', $4)
         RETURNING ${USER_COLUMNS}`,
        [email, passwordHash, name, defaultHubId],
      );
      const user = rows[0];
      return { token: auth.signToken(user.id), user: toUser(user) };
    } catch (err) {
      if (err.code === '23505') {
        throw new ConflictError(
          'CONFLICT',
          'Der findes allerede en profil med denne mail. Log ind i stedet.',
        );
      }
      throw err;
    }
  }

  async function login({ email, password }) {
    const { rows } = await db.query(
      `SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = $1`,
      [email],
    );
    const row = rows[0];
    const ok = await bcrypt.compare(password, row?.password_hash ?? dummyHash);
    if (!row || !ok) {
      throw new UnauthenticatedError('Forkert mail eller adgangskode. Prøv igen.');
    }
    return { token: auth.signToken(row.id), user: toUser(row) };
  }

  async function getUser(id) {
    const { rows } = await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  return { register, login, getUser };
}
