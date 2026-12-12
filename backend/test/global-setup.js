/**
 * Builds a clean "dennys_ops_test" schema before the e2e run: drops it,
 * applies every migration, then runs the full seed. The development schema
 * (dennys_ops) is never touched.
 */
const { execFileSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  const root = path.join(__dirname, '..');
  const env = { ...process.env, DB_SCHEMA: process.env.TEST_DB_SCHEMA || 'dennys_ops_test' };
  delete env.DATABASE_URL;
  const run = (args) =>
    execFileSync(process.execPath, args, { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });

  // --force drops and recreates only the test schema named in DATABASE_URL.
  run([path.join(root, 'scripts', 'prisma.js'), 'migrate', 'reset', '--force', '--skip-seed', '--skip-generate']);
  run([require.resolve('ts-node/dist/bin.js'), '--transpile-only', path.join(root, 'prisma', 'seed.ts')]);
};
