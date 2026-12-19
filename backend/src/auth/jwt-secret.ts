import * as dotenv from 'dotenv';

const DEV_SECRET = 'lonestar-hospitality-dennys-ops-secret-2026';

/**
 * The key that signs sign-in tokens. Anyone who knows it can sign in as any
 * user, so a deployed server refuses to start without its own long value;
 * the built-in one is in the source code and only for development.
 */
export function jwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  if (env === process.env) dotenv.config(); // may run before ConfigModule has loaded .env
  const secret = env.JWT_SECRET?.trim();
  const deployed = env.NODE_ENV === 'production' || !!env.RAILWAY_ENVIRONMENT_NAME;
  if (deployed && (!secret || secret === DEV_SECRET || secret.length < 32)) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters. See docs/DEPLOY_RAILWAY.md.');
  }
  return secret || DEV_SECRET;
}
