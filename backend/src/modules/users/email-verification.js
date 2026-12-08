// Bekræftelse af intern gæstetype via lejermail (FR-003, research-fase1.md R10).
// Tokenet gemmes kun som SHA-256-hash, udløber efter 24 timer og kan kun bruges én gang (C7).
import crypto from 'node:crypto';
import { query, withTransaction } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';
import { config } from '../../config.js';
import { setConfirmedGuestType } from './users.service.js';

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export async function requestVerification({ userId, email, mailSender }) {
  const domain = email.split('@')[1]?.toLowerCase();
  const { rows } = await query(
    `SELECT l.name FROM lessee_domains d JOIN lessees l ON l.id = d.lessee_id WHERE d.domain = $1 AND l.active`,
    [domain],
  );
  if (!rows[0]) {
    throw errors.unprocessable(
      'NOT_A_LESSEE_DOMAIN',
      "Mailadressen tilhører ikke en lejer i HUB'erne. Brug din arbejdsmail, eller bed kantinen om at bekræfte dig.",
    );
  }
  const token = crypto.randomBytes(32).toString('base64url');
  await query(`INSERT INTO email_verifications (user_id, email, token_hash, expires_at) VALUES ($1, $2, $3, now() + interval '24 hours')`, [
    userId,
    email,
    hashToken(token),
  ]);
  await query(`UPDATE users SET declared_guest_type = 'internal' WHERE id = $1`, [userId]);
  const link = `${config().PUBLIC_WEB_URL.replace(/\/$/, '')}/verify-email?token=${token}`;
  await mailSender.send({
    to: email,
    subject: 'Bekræft din mailadresse hos Madkastellet',
    text: `Hej\n\nÅbn linket for at bekræfte, at du arbejder hos ${rows[0].name}:\n${link}\n\nLinket virker i 24 timer.\n\nMadkastellet`,
  });
}

export async function confirmVerification({ userId, token }) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, user_id, expires_at, used_at FROM email_verifications WHERE token_hash = $1 FOR UPDATE`,
      [hashToken(token)],
    );
    const v = rows[0];
    if (!v || v.user_id !== userId) {
      throw errors.gone('LINK_INVALID', 'Linket er ugyldigt. Bed om et nyt link fra din profil.');
    }
    if (v.used_at || new Date(v.expires_at) < new Date()) {
      throw errors.gone('LINK_EXPIRED', 'Linket er udløbet eller allerede brugt. Bed om et nyt link fra din profil.');
    }
    await client.query(`UPDATE email_verifications SET used_at = now() WHERE id = $1`, [v.id]);
    return setConfirmedGuestType(userId, 'internal', 'email', client);
  });
}
