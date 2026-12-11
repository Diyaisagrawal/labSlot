import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/User.js';
import { endSession, requireAuth, startSession } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/HttpError.js';
import { schemas } from '../utils/schemas.js';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  message: { error: 'Too many attempts, try again later' },
});

export const authRouter = Router();

authRouter.post('/register', limiter, validate(schemas.register), async (req, res) => {
  const { name, email, password } = req.valid;
  const passwordHash = await bcrypt.hash(password, 10);

  let user;
  try {
    // `role` is deliberately not taken from the request.
    user = await User.create({ name, email, passwordHash });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'That email is already registered');
    throw err;
  }
  startSession(res, user);
  res.status(201).json({ user: user.toPublic() });
});

authRouter.post('/login', limiter, validate(schemas.login), async (req, res) => {
  const user = await User.findOne({ email: req.valid.email });
  const matches = user && (await bcrypt.compare(req.valid.password, user.passwordHash));
  if (!matches) throw new HttpError(401, 'Incorrect email or password');
  startSession(res, user);
  res.json({ user: user.toPublic() });
});

authRouter.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

authRouter.post('/logout', (_req, res) => {
  endSession(res);
  res.status(204).end();
});

authRouter.post('/password', limiter, requireAuth, validate(schemas.passwordChange), async (req, res) => {
  const { currentPassword, newPassword } = req.valid;
  if (!(await bcrypt.compare(currentPassword, req.user.passwordHash))) {
    throw new HttpError(400, 'Current password is incorrect');
  }
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  req.user.tokenVersion += 1; // signs out every other session
  await req.user.save();
  startSession(res, req.user);
  res.status(204).end();
});
