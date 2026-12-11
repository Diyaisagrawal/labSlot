import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { assertEnv, env } from './config/env.js';

try {
  assertEnv();
  await connectDatabase(env.mongoUri);
  createApp().listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
} catch (err) {
  console.error(`Startup failed: ${err.message}`);
  process.exit(1);
}
