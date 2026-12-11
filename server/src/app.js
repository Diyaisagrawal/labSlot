import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errorHandler, notFound } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { bookingsRouter } from './routes/bookings.js';
import { resourcesRouter } from './routes/resources.js';

const clientDist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

/** Builds the app without listening, so tests can import it. */
export function createApp() {
  const app = express();
  // Helmet's default CSP also upgrades http -> https, which breaks local `npm start`.
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRouter);
  app.use('/api/resources', resourcesRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api', notFound);

  // In production, Express also serves the built React app.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
