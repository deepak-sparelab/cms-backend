const { readFile } = require('node:fs/promises');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const argon2 = require('argon2');
const { z } = require('zod');
const { database, one } = require('./index');
const { grants, permissions } = require('../models/access');

async function main() {
  if (existsSync('.env')) process.loadEnvFile();
  const { pool, transaction } = database(z.url().parse(process.env.DATABASE_URL), console);
  try {
    await transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(470001)');
      await db.query('CREATE TABLE IF NOT EXISTS cms_migrations(version int PRIMARY KEY)');
      if (await one(db, 'SELECT 1 FROM cms_migrations WHERE version=1')) return;
      await db.query(await readFile(join(__dirname, 'schema.sql'), 'utf8'));
      await db.query('INSERT INTO permissions SELECT unnest($1::text[])', [permissions]);
      for (const [key, values] of Object.entries(grants)) {
        const role = await one(db, 'INSERT INTO roles(key,protected) VALUES ($1,$2) RETURNING id', [key, key === 'super-admin']);
        await db.query('INSERT INTO role_permissions SELECT $1,unnest($2::text[])', [role.id, values]);
      }
      const reserved = { settings: { schemaVersion: 1, siteName: 'Sparelab' }, navigation: { schemaVersion: 1, items: [] } };
      for (const [kind, content] of Object.entries(reserved)) {
        const page = await one(db, 'INSERT INTO pages(slug,title,kind) VALUES ($1,$1,$1) RETURNING id', [kind]);
        await db.query('INSERT INTO page_drafts(page_id,content,schema_version) VALUES ($1,$2,1)', [page.id, content]);
      }
      await db.query('INSERT INTO cms_migrations VALUES (1)');
    });
    await transaction(async db => {
      const home = await one(db, "INSERT INTO pages(slug,title) VALUES ('home','SpareLab') ON CONFLICT (slug) DO NOTHING RETURNING id");
      if (home) {
        const content = require('../models/landing.ts').initialHome();
        await db.query('INSERT INTO page_drafts(page_id,content,schema_version) VALUES ($1,$2,1)', [home.id, content]);
      }
    });
    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (!email && !password) return;
    z.email().parse(email);
    z.string().min(12).max(256).parse(password);
    await transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(470002)');
      if (await one(db, 'SELECT 1 FROM user_roles JOIN roles ON roles.id=role_id WHERE protected')) return;
      const hash = await argon2.hash(password, { type: argon2.argon2id });
      const user = await one(db, "INSERT INTO users(email,password_hash,status) VALUES ($1,$2,'active') RETURNING id", [email, hash]);
      await db.query('INSERT INTO user_roles SELECT $1,id FROM roles WHERE protected', [user.id]);
    });
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Migration failed', error.code || error.name);
  process.exitCode = 1;
});
