import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../../db/index.js';
import { conflict, notFound, unauthorized } from '../../lib/errors.js';
import { authenticate, clearWebSession, createCsrfToken, issueToken, requireMutationProtection, setWebSession } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { config } from '../../config.js';
import { sendGuestTypeVerification } from '../../adapters/mail/MailSender.js';

const router = Router();
const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(8).max(128), platform: z.enum(['web', 'native']) }).strict();
const registration = credentials.extend({ name: z.string().trim().min(1).max(120), defaultHubId: z.string().uuid() }).strict();
const profilePatch = z.object({ name: z.string().trim().min(1).max(120).optional(), defaultHubId: z.string().uuid().nullable().optional(), declaredGuestType: z.enum(['internal', 'external']).optional() }).strict();
function verifyWebOrigin(request, _response, next) {
  if (request.body.platform === 'web' && request.get('origin') !== config.WEB_ORIGIN) {
    return next(Object.assign(new Error('Web-origin kunne ikke valideres.'), { status: 403, code: 'FORBIDDEN' }));
  }
  return next();
}

async function establishSession(user, platform, response, status = 200) {
  const jti = randomUUID();
  await pool.query("INSERT INTO auth_sessions (id, user_id, expires_at) VALUES ($1, $2, now() + interval '12 hours')", [jti, user.id]);
  const token = issueToken(user, jti);
  if (platform === 'web') setWebSession(response, token);
  const result = { user: publicUser(user) };
  if (platform === 'native') result.accessToken = token;
  if (platform === 'web') result.csrfToken = createCsrfToken(jti);
  return response.status(status).json(result);
}

function publicUser(user) {
  return { id: user.id, email: user.email, name: user.name, role: user.role,
    defaultHubId: user.default_hub_id ?? null, declaredGuestType: user.declared_guest_type ?? 'external',
    confirmedGuestType: user.confirmed_guest_type ?? 'external' };
}

router.post('/register', validate(registration), verifyWebOrigin, async (request, response) => {
  const { email, password, name, defaultHubId, platform } = request.body;
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await withTransaction(async (client) => {
    const hub = await client.query('SELECT id FROM hubs WHERE id = $1 AND active', [defaultHubId]);
    if (!hub.rowCount) throw notFound();
    const created = await client.query(
      `INSERT INTO users (email, password_hash, name, default_hub_id)
       VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING
       RETURNING id, email, name, role, default_hub_id, declared_guest_type, confirmed_guest_type`,
      [email, passwordHash, name, defaultHubId],
    );
    return created.rows[0];
  });
  if (!result) throw conflict('Mailadressen er allerede registreret.');
  return establishSession(result, platform, response, 201);
});

router.post('/login', validate(credentials), verifyWebOrigin, async (request, response) => {
  const { email, password, platform } = request.body;
  const { rows } = await pool.query(
    `SELECT id, email, password_hash, name, role, default_hub_id, declared_guest_type, confirmed_guest_type
       FROM users WHERE email = $1 AND active = true`, [email],
  );
  if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) throw unauthorized();
  const user = { ...rows[0] };
  delete user.password_hash;
  return establishSession(user, platform, response);
});

router.get('/csrf', authenticate, (request, response) => {
  if (!request.auth.isCookie) return response.status(400).json({ code: 'INVALID_SESSION', message: 'Dette endpoint er kun til websessioner.' });
  return response.json({ csrfToken: createCsrfToken(request.auth.jti) });
});

router.post('/logout', authenticate, requireMutationProtection, async (request, response) => {
  await pool.query('UPDATE auth_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [request.auth.jti]);
  if (request.auth.isCookie) clearWebSession(response);
  return response.status(204).end();
});

router.get('/me', authenticate, (request, response) => response.json(publicUser(request.auth.user)));
router.patch('/me', authenticate, requireMutationProtection, validate(profilePatch), async (request, response) => {
  const fields = request.body;
  const updated = await withTransaction(async (client) => {
    if (fields.defaultHubId) {
      const hub = await client.query('SELECT id FROM hubs WHERE id = $1 AND active', [fields.defaultHubId]);
      if (!hub.rowCount) throw notFound();
    }
    const { rows } = await client.query(
      `UPDATE users SET name = COALESCE($2, name), default_hub_id = CASE WHEN $3 THEN $4::uuid ELSE default_hub_id END,
              declared_guest_type = COALESCE($5, declared_guest_type)
        WHERE id = $1
        RETURNING id, email, name, role, default_hub_id, declared_guest_type, confirmed_guest_type`,
      [request.auth.user.id, fields.name ?? null, Object.hasOwn(fields, 'defaultHubId'), fields.defaultHubId ?? null, fields.declaredGuestType ?? null],
    );
    return rows[0];
  });
  return response.json(publicUser(updated));
});

router.post('/me/guest-type/email-verification', authenticate, requireMutationProtection,
  validate(z.object({ email: z.string().email().max(254) }).strict()), async (request, response) => {
    const email = request.body.email.trim().toLowerCase();
    const domain = email.split('@').at(-1);
    const lessee = await pool.query(`SELECT 1 FROM lessee_domains d JOIN lessees l ON l.id=d.lessee_id
      WHERE lower(d.domain)=lower($1) AND l.active`, [domain]);
    if (!lessee.rowCount) return response.status(422).json({ code: 'INVALID_LESSEE_DOMAIN', message: 'E-maildomænet tilhører ikke en aktiv lejer.' });
    const token = randomBytes(32).toString('base64url');
    await withTransaction(async (client) => {
      await client.query('UPDATE email_verifications SET used_at=now() WHERE user_id=$1 AND used_at IS NULL', [request.auth.user.id]);
      await client.query(`INSERT INTO email_verifications(user_id,email,token_hash,expires_at)
        VALUES($1,$2,$3,now()+interval '24 hours')`, [request.auth.user.id,email,createHash('sha256').update(token).digest('hex')]);
    });
    await sendGuestTypeVerification({ to: email, token });
    return response.status(202).end();
  });
router.post('/me/guest-type/email-verification/confirm', authenticate, requireMutationProtection,
  validate(z.object({ token: z.string().min(32).max(128) }).strict()), async (request, response) => {
    const tokenHash = createHash('sha256').update(request.body.token).digest('hex');
    const user = await withTransaction(async (client) => {
      const verification = await client.query(`SELECT id FROM email_verifications WHERE user_id=$1 AND token_hash=$2
        AND used_at IS NULL AND expires_at>now() FOR UPDATE`, [request.auth.user.id,tokenHash]);
      if (!verification.rows[0]) return null;
      await client.query('UPDATE email_verifications SET used_at=now() WHERE id=$1', [verification.rows[0].id]);
      const updated = await client.query(`UPDATE users SET confirmed_guest_type='internal',guest_type_confirmed_by='email',guest_type_confirmed_at=now()
        WHERE id=$1 RETURNING id,email,name,role,default_hub_id,declared_guest_type,confirmed_guest_type`, [request.auth.user.id]);
      return updated.rows[0];
    });
    if (!user) return response.status(410).json({ code: 'VERIFICATION_EXPIRED', message: 'Linket er udløbet eller allerede brugt.' });
    return response.json(publicUser(user));
  });

export default router;
