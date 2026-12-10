// Arbejdsmail og automatisk bekræftelse af intern gæstetype (FR-005, FR-005a, C7, R7).
// - Linket indeholder 32 tilfældige bytes; databasen gemmer kun SHA-256-hashen.
// - Linket virker én gang og udløber efter 24 timer (efter uret, så testene kan styre det).
// - Hører domænet til en aktiv lejer, bliver gæsten intern med guest_type_confirmed_by =
//   'work_email'. Admins bekræftelse ændres aldrig her.
// - Tokenet logges aldrig og står kun i mailen.
import { createHash, randomBytes } from 'node:crypto';
import { ConflictError, GoneError } from '../../http/errors.js';
import { USER_COLUMNS, toUser } from './user.service.js';

const LINK_TTL_MS = 24 * 60 * 60 * 1000;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const domainOf = (email) => email.slice(email.lastIndexOf('@') + 1).toLowerCase();

const takenError = () =>
  new ConflictError(
    'WORK_EMAIL_TAKEN',
    'Arbejdsmailen er allerede i brug på en anden profil. Kontakt Madkastellet, hvis det er en fejl.',
  );

const expiredError = () =>
  new GoneError('LINK_EXPIRED', 'Linket er udløbet eller brugt. Send et nyt link fra din profil.');

// Fjerner kun en bekræftelse, der kom fra arbejdsmailen; admins bekræftelse bliver stående.
const CLEAR_WORK_EMAIL_CONFIRMATION = `
  confirmed_guest_type = CASE WHEN guest_type_confirmed_by = 'work_email'
                              THEN 'external' ELSE confirmed_guest_type END,
  guest_type_confirmed_at = CASE WHEN guest_type_confirmed_by = 'work_email'
                                 THEN NULL ELSE guest_type_confirmed_at END,
  guest_type_confirmed_by = CASE WHEN guest_type_confirmed_by = 'work_email'
                                 THEN NULL ELSE guest_type_confirmed_by END`;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   clock: { now(): Date },
 *   mail: import('../../adapters/mail/MailSender.js').MailSender,
 *   config: { PUBLIC_WEB_URL: string },
 *   logger?: import('pino').Logger,
 * }} deps
 */
export function createWorkEmailService({ db, clock, mail, config, logger }) {
  async function isTakenByOther(q, userId, email) {
    const { rows } = await q.query(
      `SELECT 1 FROM users
        WHERE work_email = $1 AND work_email_verified_at IS NOT NULL AND id <> $2`,
      [email, userId],
    );
    return rows.length > 0;
  }

  /** Gemmer arbejdsmailen som ikke-verificeret og sender et engangslink (202). */
  async function setWorkEmail(userId, email, ctx = {}) {
    const token = randomBytes(32).toString('base64url');
    const user = await db.withTransaction(async (tx) => {
      if (await isTakenByOther(tx, userId, email)) throw takenError();
      const { rows } = await tx.query(
        `UPDATE users
            SET work_email = $2, work_email_verified_at = NULL, ${CLEAR_WORK_EMAIL_CONFIRMATION},
                updated_at = now()
          WHERE id = $1
          RETURNING ${USER_COLUMNS}`,
        [userId, email],
      );
      await tx.query(
        `INSERT INTO email_verifications (user_id, email, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [userId, email, hashToken(token), new Date(clock.now().getTime() + LINK_TTL_MS)],
      );
      return rows[0];
    });

    const link = `${config.PUBLIC_WEB_URL.replace(/\/$/, '')}/verify-email?token=${token}`;
    try {
      await mail.send({
        to: email,
        subject: 'Bekræft din arbejdsmail hos Madkastellet',
        text:
          `Hej ${user.name}\n\n` +
          `Åbn linket for at bekræfte din arbejdsmail. Hører den til en lejer, får du den interne pris ` +
          `fra dit næste køb.\n\n${link}\n\n` +
          `Linket virker én gang og udløber efter 24 timer. Har du ikke bedt om det, kan du se bort fra mailen.\n`,
      });
    } catch (err) {
      // Mailen kunne ikke sendes; gæsten kan prøve igen. Linket logges ikke.
      logger?.error(
        { err: { message: err.message }, requestId: ctx.requestId },
        'Mail kunne ikke sendes',
      );
    }
    return toUser(user);
  }

  /** Fjerner arbejdsmailen og en bekræftelse, der kom fra den. */
  async function removeWorkEmail(userId) {
    const { rows } = await db.query(
      `UPDATE users
          SET work_email = NULL, work_email_verified_at = NULL, ${CLEAR_WORK_EMAIL_CONFIRMATION},
              updated_at = now()
        WHERE id = $1
        RETURNING ${USER_COLUMNS}`,
      [userId],
    );
    return toUser(rows[0]);
  }

  /** Verificerer med tokenet fra linket. 410 ved ukendt, brugt eller udløbet link. */
  async function verify(userId, token) {
    const now = clock.now();
    try {
      return await db.withTransaction(async (tx) => {
        const { rows } = await tx.query(
          `SELECT ev.id, ev.email, ev.expires_at, ev.used_at, u.work_email
             FROM email_verifications ev JOIN users u ON u.id = ev.user_id
            WHERE ev.token_hash = $1 AND ev.user_id = $2
            FOR UPDATE OF ev, u`,
          [hashToken(token), userId],
        );
        const v = rows[0];
        if (
          !v ||
          v.used_at ||
          v.expires_at <= now ||
          !v.work_email ||
          v.work_email.toLowerCase() !== v.email.toLowerCase()
        ) {
          throw expiredError();
        }
        if (await isTakenByOther(tx, userId, v.email)) throw takenError();

        await tx.query(`UPDATE email_verifications SET used_at = $2 WHERE id = $1`, [v.id, now]);
        const tenant = await tx.query(
          `SELECT 1 FROM tenant_email_domains d JOIN tenants t ON t.id = d.tenant_id
            WHERE d.domain = $1 AND t.active`,
          [domainOf(v.email)],
        );
        const internal = tenant.rows.length > 0;
        const updated = await tx.query(
          `UPDATE users
              SET work_email_verified_at = $2,
                  declared_guest_type = CASE WHEN $3 THEN 'internal' ELSE declared_guest_type END,
                  confirmed_guest_type = CASE WHEN $3 THEN 'internal' ELSE confirmed_guest_type END,
                  guest_type_confirmed_by = CASE
                    WHEN $3 AND guest_type_confirmed_by IS NULL THEN 'work_email'
                    ELSE guest_type_confirmed_by END,
                  guest_type_confirmed_at = CASE
                    WHEN $3 AND guest_type_confirmed_by IS NULL THEN $2
                    ELSE guest_type_confirmed_at END,
                  updated_at = now()
            WHERE id = $1
            RETURNING ${USER_COLUMNS}`,
          [userId, now, internal],
        );
        return toUser(updated.rows[0]);
      });
    } catch (err) {
      // To konti verificerer samme mail samtidigt: det unikke indeks afgør det (FR-005a).
      if (err.code === '23505' && String(err.constraint).includes('work_email')) throw takenError();
      throw err;
    }
  }

  return { setWorkEmail, removeWorkEmail, verify };
}
