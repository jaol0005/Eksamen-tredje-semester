// Login med JWT (HS256, 30 dage, kun `sub`). Rolle og gæstetype læses fra databasen ved
// hvert kald, så ændringer virker med det samme (FR-003, C7, R13).
import jwt from 'jsonwebtoken';
import { ForbiddenError, UnauthenticatedError } from './errors.js';

const TOKEN_LIFETIME = '30d';

/**
 * @param {{ db: ReturnType<typeof import('../db/index.js').createDb>, config: { JWT_SECRET: string } }} deps
 */
export function createAuth({ db, config }) {
  function signToken(userId) {
    return jwt.sign({}, config.JWT_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      expiresIn: TOKEN_LIFETIME,
    });
  }

  async function loadUser(userId) {
    const { rows } = await db.query(
      `SELECT id, email, name, role, default_hub_id, declared_guest_type, confirmed_guest_type,
              guest_type_confirmed_by, work_email, work_email_verified_at
         FROM users WHERE id = $1`,
      [userId],
    );
    return rows[0] ?? null;
  }

  /** Kræver et gyldigt token og sætter req.user (databasens række). */
  async function authenticate(req, _res, next) {
    try {
      const header = req.headers.authorization ?? '';
      const match = /^Bearer\s+(.+)$/i.exec(header);
      if (!match) throw new UnauthenticatedError();
      let payload;
      try {
        payload = jwt.verify(match[1], config.JWT_SECRET, { algorithms: ['HS256'] });
      } catch {
        throw new UnauthenticatedError();
      }
      const uuid = /^[0-9a-f-]{36}$/i;
      // Tokens med aud (fx telefon-linket til den simulerede wallet) er ikke login-tokens.
      if (payload.aud !== undefined || typeof payload.sub !== 'string' || !uuid.test(payload.sub)) {
        throw new UnauthenticatedError();
      }
      const user = await loadUser(payload.sub);
      if (!user) throw new UnauthenticatedError();
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  }

  /** Kræver login og en af rollerne. Giver 401 uden login og 403 ved forkert rolle. */
  function requireRole(...roles) {
    return [
      authenticate,
      (req, _res, next) => {
        if (!roles.includes(req.user.role)) return next(new ForbiddenError());
        next();
      },
    ];
  }

  return { signToken, authenticate, requireRole, loadUser };
}
