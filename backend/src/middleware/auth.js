// Login med JWT og rollekontrol: manglende/ugyldigt login → 401, forkert rolle → 403 (FR-030, C7).
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { errors } from './errors.js';

export function signToken(user) {
  const cfg = config();
  return jwt.sign({ sub: user.id, role: user.role }, cfg.JWT_SECRET, { expiresIn: cfg.JWT_EXPIRES_IN });
}

export function authenticate(req, res, next) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(errors.unauthorized());
  try {
    const payload = jwt.verify(token, config().JWT_SECRET);
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch {
    return next(errors.unauthorized());
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(errors.unauthorized());
    if (!roles.includes(req.user.role)) return next(errors.forbidden());
    return next();
  };
}
