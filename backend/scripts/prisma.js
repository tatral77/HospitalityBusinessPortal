#!/usr/bin/env node
/**
 * Runs the Prisma CLI with DATABASE_URL built from DB_* environment variables,
 * exactly as src/prisma/prisma.service.ts does at runtime. This keeps the
 * database password out of committed files and out of .env.
 *
 * Usage: node scripts/prisma.js <prisma args...>
 *   e.g. node scripts/prisma.js migrate deploy
 */
const { spawnSync } = require('child_process');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

if (!process.env.DATABASE_URL) {
  const e = process.env;
  const user = e.DB_USER || 'postgres';
  const pass = encodeURIComponent(e.DB_PASS || 'postgres');
  const host = e.DB_HOST || 'localhost';
  const port = e.DB_PORT || '5432';
  const db = e.DB_NAME || 'hospitality_expense';
  const schema = e.DB_SCHEMA || 'dennys_ops';
  process.env.DATABASE_URL = `postgresql://${user}:${pass}@${host}:${port}/${db}?schema=${schema}`;
}

const prismaBin = path.join(__dirname, '..', 'node_modules', 'prisma', 'build', 'index.js');
const result = spawnSync(process.execPath, [prismaBin, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
  cwd: path.join(__dirname, '..'),
});
process.exit(result.status ?? 1);
