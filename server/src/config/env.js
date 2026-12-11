export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  // Secure cookies are only sent over HTTPS, so enable this in deployment
  secureCookie: process.env.NODE_ENV === 'production',
  timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
};

/** Fail fast at startup instead of failing on the first request. */
export function assertEnv() {
  if (!env.mongoUri) throw new Error('MONGODB_URI is not set (see server/.env.example)');
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }
}
