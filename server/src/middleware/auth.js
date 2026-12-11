import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';

const COOKIE_NAME = 'labslot_session';
const SESSION_MS = 8 * 60 * 60 * 1000;

/** httpOnly: page scripts cannot read it. sameSite strict: other sites cannot send it. */
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: env.secureCookie,
  path: '/api',
});

export function startSession(res, user) {
  const token = jwt.sign({ sub: String(user._id), ver: user.tokenVersion }, env.jwtSecret, {
    expiresIn: SESSION_MS / 1000,
  });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: SESSION_MS });
}

export const endSession = (res) => res.clearCookie(COOKIE_NAME, cookieOptions());

export async function requireAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw new HttpError(401, 'Please sign in');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Your session has expired, please sign in again');
  }

  // Read the user each time so a role or password change applies immediately.
  const user = await User.findById(payload.sub);
  if (!user || user.tokenVersion !== payload.ver) {
    throw new HttpError(401, 'Your session has expired, please sign in again');
  }
  req.user = user;
  next();
}

export function requireAdmin(req, _res, next) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Admin access required');
  next();
}
