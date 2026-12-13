import jwt from 'jsonwebtoken';
import { pool } from '../db/index.js';
import { config } from '../config.js';
import { forbidden, unauthorized } from '../lib/errors.js';

const secureCookieName = '__Host-madkastellet_session';
const lanCookieName = 'madkastellet_session_dev';

export function readCookie(header = '', name = secureCookieName) {
  const entry = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : undefined;
}

export function issueToken(user, jti) {
  return jwt.sign({ sub: user.id, role: user.role, jti }, config.JWT_SECRET, { expiresIn: '12h' });
}

export function setWebSession(response, token) {
  const isLanOrigin = config.isInsecureLanDemo && response.req?.get('origin') === `http://${config.LAN_WEB_HOST}:8080`;
  response.cookie(isLanOrigin ? lanCookieName : secureCookieName, token, {
    httpOnly: true,
    secure: !config.isTest && !isLanOrigin,
    sameSite: 'lax',
    path: '/',
    maxAge: 12 * 60 * 60 * 1000,
  });
}

export function clearWebSession(response) {
  const isLanOrigin = config.isInsecureLanDemo && response.req?.get('origin') === `http://${config.LAN_WEB_HOST}:8080`;
  response.clearCookie(isLanOrigin ? lanCookieName : secureCookieName, { httpOnly: true, secure: !config.isTest && !isLanOrigin, sameSite: 'lax', path: '/' });
}

export function createCsrfToken(jti) {
  return jwt.sign({ purpose: 'csrf', jti }, config.JWT_SECRET, { expiresIn: '12h' });
}

export async function authenticate(request, _response, next) {
  const bearer = request.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  const token = bearer ?? readCookie(request.headers.cookie, secureCookieName) ?? (config.isInsecureLanDemo ? readCookie(request.headers.cookie, lanCookieName) : undefined);
  if (!token) return next(unauthorized());
  let claims;
  try {
    claims = jwt.verify(token, config.JWT_SECRET);
  } catch { return next(unauthorized()); }
  if (typeof claims.sub !== 'string' || typeof claims.jti !== 'string') return next(unauthorized());
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.name, u.role, u.default_hub_id, u.declared_guest_type,
            u.confirmed_guest_type, s.id AS session_id
       FROM auth_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.user_id = $2 AND s.revoked_at IS NULL
        AND s.expires_at > now() AND u.active = true`,
    [claims.jti, claims.sub],
  );
  if (!rows[0]) return next(unauthorized());
  request.auth = { user: rows[0], jti: claims.jti, isCookie: !bearer };
  return next();
}

export function requireRole(...roles) {
  return (request, _response, next) => {
    if (!request.auth) return next(unauthorized());
    if (!roles.includes(request.auth.user.role)) return next(forbidden());
    return next();
  };
}

export function requireMutationProtection(request, _response, next) {
  if (!request.auth?.isCookie) return next();
  const origin = request.get('origin');
  const csrf = request.get('x-csrf-token');
  try {
    if (!config.WEB_ORIGINS.includes(origin) || !csrf) throw forbidden();
    const claims = jwt.verify(csrf, config.JWT_SECRET);
    if (claims.purpose !== 'csrf' || claims.jti !== request.auth.jti) throw forbidden();
    return next();
  } catch (error) {
    return next(error.status ? error : forbidden());
  }
}

export function cookieAuth(request) {
  return Boolean(request.auth?.isCookie);
}
