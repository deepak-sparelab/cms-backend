const { readFile } = require('node:fs/promises');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const argon2 = require('argon2');
const { z } = require('zod');
const { database, one } = require('./index');
const { initialHome } = require('../models/landing.ts');

class SetupError extends Error {}

async function selectAdmin(db, env, legacy) {
  const email = env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  if (legacy) {
    const { rows } = await db.query(`
      SELECT u.id, u.email FROM users u
      JOIN user_roles ur ON ur.user_id = u.id
      JOIN roles r ON r.id = ur.role_id
      WHERE r.key = 'super-admin' AND r.protected AND u.status = 'active'
        AND u.password_hash IS NOT NULL`);
    if (rows.length) {
      const admin = email ? rows.find(user => user.email === email)
        : rows.length === 1 ? rows[0] : null;
      if (!admin) throw new SetupError('Set BOOTSTRAP_ADMIN_EMAIL to one existing active super-admin');
      return admin;
    }
  }
  const password = env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!z.email().safeParse(email).success || !z.string().min(12).max(256).safeParse(password).success) {
    throw new SetupError('Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD (12-256 characters)');
  }
  const hash = await argon2.hash(password);
  return one(db, "INSERT INTO users(email,password_hash,status) VALUES ($1,$2,'active') RETURNING id", [email, hash]);
}

async function migrate(db, env) {
  await db.query('SELECT pg_advisory_xact_lock(470001)');
  await db.query('CREATE TABLE IF NOT EXISTS cms_migrations(version int PRIMARY KEY)');
  if (await one(db, 'SELECT 1 FROM cms_migrations WHERE version=3')) return;
  if (!await one(db, 'SELECT 1 FROM cms_migrations WHERE version=2')) {
    await setupAdmin(db, env);
  }
  await db.query('ALTER TABLE sessions ADD COLUMN refresh_hash text');
  await db.query('CREATE UNIQUE INDEX sessions_refresh_hash ON sessions(refresh_hash)');
  await db.query('INSERT INTO cms_migrations VALUES (3)');
}

async function setupAdmin(db, env) {
  const legacy = await one(db, 'SELECT 1 FROM cms_migrations WHERE version=1');
  if (!legacy) {
    const schema = await readFile(join(__dirname, 'schema.sql'), 'utf8');
    if (db.exec) await db.exec(schema);
    else await db.query(schema);
  }

  // A single row identifies the owner. Historical authors stay attached to their versions.
  await db.query(`CREATE TABLE cms_admin (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    user_id uuid NOT NULL REFERENCES users
  )`);
  const admin = await selectAdmin(db, env, legacy);
  await db.query('INSERT INTO cms_admin(user_id) VALUES ($1)', [admin.id]);
  if (legacy) {
    await db.query('UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL');
  }
  const home = await one(db, "INSERT INTO pages(slug,title) VALUES ('home','SpareLab') ON CONFLICT (slug) DO NOTHING RETURNING id");
  if (home) {
    await db.query('INSERT INTO page_drafts(page_id,content,schema_version) VALUES ($1,$2,1)', [home.id, initialHome()]);
  }
  await db.query('INSERT INTO cms_migrations VALUES (2)');
}

async function main() {
  if (existsSync('.env')) process.loadEnvFile();
  const { pool, transaction } = database(z.url().parse(process.env.DATABASE_URL), console);
  try {
    await transaction(db => migrate(db, process.env));
  } finally {
    await pool.end();
  }
}

module.exports = { migrate };
if (require.main === module) main().catch(error => {
  console.error('Migration failed', error instanceof SetupError ? error.message : error.code || error.name);
  process.exitCode = 1;
});
