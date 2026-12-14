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
import { createAuthLimiter, blockPublicDemoLogin } from '../../middleware/auth-rate-limit.js';

const router = Router();
const limitLogin = createAuthLimiter({ max: 5 });
const limitRegistration = createAuthLimiter({ max: 10 });
const limitConfirmation = createAuthLimiter({ max: 20 });
const credentials = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(128), platform: z.enum(['web', 'native']) }).strict();
const registration = credentials.extend({ name: z.string().trim().min(1).max(120), defaultHubId: z.string().uuid() }).strict();
const profilePatch = z.object({ name: z.string().trim().min(1).max(120).optional(), defaultHubId: z.string().uuid().nullable().optional(), declaredGuestType: z.enum(['internal', 'external']).optional() }).strict();
function verifyWebOrigin(request, _response, next) {
  if (request.body.platform === 'web' && !config.WEB_ORIGINS.includes(request.get('origin'))) {
    return next(Object.assign(new Error('Web-origin kunne ikke valideres.'), { status: 403, code: 'FORBIDDEN' }));
  }
  return next();
}

async function establishSession(user, platform, response, status = 200, extra = {}) {
  const jti = randomUUID();
  await pool.query("INSERT INTO auth_sessions (id, user_id, expires_at) VALUES ($1, $2, now() + interval '12 hours')", [jti, user.id]);
  const token = issueToken(user, jti);
  if (platform === 'web') setWebSession(response, token);
  const result = { user: publicUser(user), ...extra };
  if (platform === 'native') result.accessToken = token;
  if (platform === 'web') result.csrfToken = createCsrfToken(jti);
  return response.status(status).json(result);
}

function publicUser(user) {
  const declared = user.declared_guest_type ?? 'external';
  const confirmed = user.confirmed_guest_type ?? 'external';
  return { id: user.id, email: user.email, name: user.name, role: user.role,
    defaultHubId: user.default_hub_id ?? null, declaredGuestType: declared,
    confirmedGuestType: confirmed,
    verificationStatus: confirmed === 'internal' ? 'confirmed_internal' : declared === 'internal' ? 'pending' : 'external' };
}

async function hasActiveLesseeDomain(email, client = pool) {
  const domain = email.trim().toLowerCase().split('@').at(-1);
  const { rowCount } = await client.query(`SELECT 1 FROM lessee_domains d JOIN lessees l ON l.id=d.lessee_id
    WHERE lower(d.domain)=lower($1) AND l.active`, [domain]);
  return rowCount > 0;
}

async function issueVerification(userId, email, baseUrl = config.PUBLIC_WEB_URL) {
  const token = randomBytes(32).toString('base64url');
  await withTransaction(async (client) => {
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
    const { rows } = await client.query(`SELECT count(*)::int AS requests,
        max(created_at) AS latest_request
      FROM email_verifications WHERE user_id=$1 AND created_at>now()-interval '1 hour'`, [userId]);
    if (rows[0].requests >= 5) throw Object.assign(new Error('Du har sendt flere anmodninger end tilladt. Prøv igen om en time.'), { status: 429, code: 'VERIFICATION_RATE_LIMITED' });
    if (rows[0].latest_request && new Date(rows[0].latest_request).getTime() > Date.now() - 60_000) {
      throw Object.assign(new Error('Vent et minut, før du sender et nyt bekræftelseslink.'), { status: 429, code: 'VERIFICATION_RATE_LIMITED' });
    }
    await client.query('UPDATE email_verifications SET used_at=now() WHERE user_id=$1 AND used_at IS NULL', [userId]);
    await client.query(`INSERT INTO email_verifications(user_id,email,token_hash,expires_at)
      VALUES($1,$2,$3,now()+interval '24 hours')`, [userId,email,createHash('sha256').update(token).digest('hex')]);
  });
  await sendGuestTypeVerification({ to: email, token, baseUrl });
}

router.post('/register', limitRegistration, validate(registration), verifyWebOrigin, async (request, response) => {
  const { email: rawEmail, password, name, defaultHubId, platform } = request.body;
  const email = rawEmail.trim().toLowerCase();
  const declaredGuestType = await hasActiveLesseeDomain(email) ? 'internal' : 'external';
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await withTransaction(async (client) => {
    const hub = await client.query('SELECT id FROM hubs WHERE id = $1 AND active', [defaultHubId]);
    if (!hub.rowCount) throw notFound();
    const created = await client.query(
      `INSERT INTO users (email, password_hash, name, default_hub_id, declared_guest_type)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING
       RETURNING id, email, name, role, default_hub_id, declared_guest_type, confirmed_guest_type`,
      [email, passwordHash, name, defaultHubId, declaredGuestType],
    );
    return created.rows[0];
  });
  if (!result) throw conflict('Mailadressen er allerede registreret.');
  let verificationEmailSent = null;
  if (declaredGuestType === 'internal') {
    const verificationBaseUrl = platform === 'web' ? request.get('origin') : config.PUBLIC_WEB_URL;
    try { await issueVerification(result.id, email, verificationBaseUrl); verificationEmailSent = true; }
    catch (error) {
      if (error.status === 429) throw error;
      verificationEmailSent = false;
    }
  }
  return establishSession(result, platform, response, 201,
    verificationEmailSent === null ? {} : { verificationEmailSent });
});

router.post('/login', limitLogin, validate(credentials), verifyWebOrigin, blockPublicDemoLogin, async (request, response) => {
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
    if (!await hasActiveLesseeDomain(email)) return response.status(422).json({ code: 'INVALID_LESSEE_DOMAIN', message: 'E-maildomænet tilhører ikke en aktiv lejer.' });
    const verificationBaseUrl = request.auth.isCookie ? request.get('origin') : config.PUBLIC_WEB_URL;
    await issueVerification(request.auth.user.id, email, verificationBaseUrl);
    await pool.query("UPDATE users SET declared_guest_type='internal' WHERE id=$1 AND confirmed_guest_type='external'", [request.auth.user.id]);
    return response.status(202).end();
  });
router.post('/me/guest-type/email-verification/confirm',
  limitConfirmation, validate(z.object({ token: z.string().min(32).max(128) }).strict()), async (request, response) => {
    const tokenHash = createHash('sha256').update(request.body.token).digest('hex');
    const user = await withTransaction(async (client) => {
      const verification = await client.query(`SELECT id,user_id FROM email_verifications WHERE token_hash=$1
        AND used_at IS NULL AND expires_at>now() FOR UPDATE`, [tokenHash]);
      if (!verification.rows[0]) return null;
      await client.query('UPDATE email_verifications SET used_at=now() WHERE id=$1', [verification.rows[0].id]);
      const updated = await client.query(`UPDATE users SET declared_guest_type='internal',confirmed_guest_type='internal',guest_type_confirmed_by='email',guest_type_confirmed_at=now()
        WHERE id=$1 RETURNING id,email,name,role,default_hub_id,declared_guest_type,confirmed_guest_type`, [verification.rows[0].user_id]);
      return updated.rows[0];
    });
    if (!user) return response.status(410).json({ code: 'VERIFICATION_EXPIRED', message: 'Linket er udløbet eller allerede brugt.' });
    return response.json(publicUser(user));
  });

export default router;
