import bcrypt from 'bcrypt';
import { query } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';

const USER_COLUMNS = `id, email, name, role, default_hub_id`;

export function toUserDto(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    defaultHubId: row.default_hub_id,
  };
}

async function assertActiveHub(hubId) {
  const { rows } = await query(`SELECT 1 FROM hubs WHERE id = $1 AND active`, [hubId]);
  if (!rows[0])
    throw errors.badRequest('Den valgte HUB findes ikke eller er lukket. Vælg en anden HUB.', [
      { field: 'defaultHubId', message: 'Ukendt HUB.' },
    ]);
}

/**
 * Kun medarbejdere hos en lejer kan oprette en profil: mailen skal ligge på et aktivt lejerdomæne.
 * Eksterne gæster har ikke login; en medarbejder tager dem med som tilkøb (feedback 11/12).
 */
async function assertLesseeEmail(email) {
  const domain = email.split('@').pop().toLowerCase();
  const { rows } = await query(`SELECT 1 FROM lessee_domains d JOIN lessees l ON l.id = d.lessee_id WHERE d.domain = $1 AND l.active`, [
    domain,
  ]);
  if (!rows[0])
    throw errors.badRequest(
      'Brug din arbejdsmail hos en af lejerne i huset. Gæster skal ikke have en profil – de tilføjes af en medarbejder.',
      [{ field: 'email', message: 'Mailen ligger ikke på et lejerdomæne.' }],
    );
}

/** Ny profil er en medarbejder (rollen guest) med standard-HUB (FR-001, FR-002). */
export async function register({ email, password, name, defaultHubId }) {
  await assertLesseeEmail(email);
  await assertActiveHub(defaultHubId);
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await query(
      `INSERT INTO users (email, password_hash, name, role, default_hub_id) VALUES ($1, $2, $3, 'guest', $4) RETURNING ${USER_COLUMNS}`,
      [email, hash, name, defaultHubId],
    );
    return rows[0];
  } catch (err) {
    if (err.code === '23505')
      throw errors.conflict('EMAIL_IN_USE', 'Mailadressen er allerede i brug. Log ind, eller brug en anden mailadresse.');
    throw err;
  }
}

export async function login({ email, password }) {
  const { rows } = await query(`SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = $1`, [email]);
  const user = rows[0];
  const ok = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!ok) throw errors.unauthorized('Mailadressen eller adgangskoden er forkert. Prøv igen.');
  return user;
}

export async function getUser(id, client = null) {
  const runner = client ?? { query };
  const { rows } = await runner.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);
  if (!rows[0]) throw errors.unauthorized();
  return rows[0];
}

/** Brugeren kan ændre navn og standard-HUB (FR-002). */
export async function updateMe(id, { name, defaultHubId }) {
  if (defaultHubId) await assertActiveHub(defaultHubId);
  const { rows } = await query(
    `UPDATE users SET name = COALESCE($2, name), default_hub_id = COALESCE($3, default_hub_id)
     WHERE id = $1 RETURNING ${USER_COLUMNS}`,
    [id, name ?? null, defaultHubId ?? null],
  );
  return rows[0];
}
