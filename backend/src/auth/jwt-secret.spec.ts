import { jwtSecret } from './jwt-secret';

const DEV = 'lonestar-hospitality-dennys-ops-secret-2026';
const GOOD = 'x'.repeat(48);

describe('jwtSecret', () => {
  it('falls back to the built-in value only in development', () => {
    expect(jwtSecret({})).toBe(DEV);
    expect(jwtSecret({ JWT_SECRET: 'short' })).toBe('short');
  });

  it.each([{ NODE_ENV: 'production' }, { RAILWAY_ENVIRONMENT_NAME: 'production' }])('refuses a weak secret when deployed: %j', (env) => {
    for (const JWT_SECRET of [undefined, '', '   ', 'short', DEV]) {
      expect(() => jwtSecret({ ...env, JWT_SECRET })).toThrow('JWT_SECRET must be set');
    }
    expect(jwtSecret({ ...env, JWT_SECRET: GOOD })).toBe(GOOD);
  });
});
