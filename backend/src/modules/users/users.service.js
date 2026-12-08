import bcrypt from 'bcrypt';
import { query } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';

const USER_COLUMNS = `id, email, name, role, default_hub_id, declared_guest_type, confirmed_guest_type, guest_type_confirmed_by`;

export function toUserDto(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    defaultHubId: row.default_hub_id,
    declaredGuestType: row.declared_guest_type,
    confirmedGuestType: row.confirmed_guest_type,
    guestTypeConfirmedBy: row.guest_type_confirmed_by,
  };
}

async function assertActiveHub(hubId) {
  const { rows } = await query(`SELECT 1 FROM hubs WHERE id = $1 AND active`, [hubId]);
  if (!rows[0])
    throw errors.badRequest('Den valgte HUB findes ikke eller er lukket. Vælg en anden HUB.', [
      { field: 'defaultHubId', message: 'Ukendt HUB.' },
    ]);
}

/** Ny profil er altid en gæst med ekstern gæstetype (FR-001, FR-003). */
export async function register({ email, password, name, defaultHubId }) {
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

/** Gæsten kan ændre navn, standard-HUB og sin angivne gæstetype – aldrig den bekræftede (FR-002, FR-003). */
export async function updateMe(id, { name, defaultHubId, declaredGuestType }) {
  if (defaultHubId) await assertActiveHub(defaultHubId);
  const { rows } = await query(
    `UPDATE users SET name = COALESCE($2, name), default_hub_id = COALESCE($3, default_hub_id),
       declared_guest_type = COALESCE($4, declared_guest_type)
     WHERE id = $1 RETURNING ${USER_COLUMNS}`,
    [id, name ?? null, defaultHubId ?? null, declaredGuestType ?? null],
  );
  return rows[0];
}

export async function setConfirmedGuestType(userId, guestType, by, client = null) {
  const runner = client ?? { query };
  const { rows } = await runner.query(
    `UPDATE users SET confirmed_guest_type = $2,
       guest_type_confirmed_by = CASE WHEN $2 = 'internal' THEN $3 ELSE NULL END,
       guest_type_confirmed_at = CASE WHEN $2 = 'internal' THEN now() ELSE NULL END,
       declared_guest_type = CASE WHEN $2 = 'internal' THEN 'internal' ELSE declared_guest_type END
     WHERE id = $1 RETURNING ${USER_COLUMNS}`,
    [userId, guestType, by],
  );
  return rows[0] ?? null;
}
