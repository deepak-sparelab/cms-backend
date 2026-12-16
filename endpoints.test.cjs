const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { PGlite } = require('@electric-sql/pglite');
const { createApp } = require('./index');
const { migrate } = require('./db/migrate');

const email = 'admin@example.org';
const password = crypto.randomUUID();
const env = { BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password };

test('only the SpareLab admin can edit and publish the homepage', async t => {
  const pool = new PGlite();
  t.after(() => pool.close());
  const transaction = fn => pool.transaction(fn);
  await transaction(db => migrate(db, env));
  await transaction(db => migrate(db, {}));
  await pool.exec(`INSERT INTO users(email,password_hash,status)
    SELECT 'other@example.org',password_hash,'active' FROM users`);
  const config = { origins: [], issuer: 'test', keyId: 'test',
    keys: new Map([['test', new TextEncoder().encode(crypto.randomUUID())]]) };
  const server = createApp({ pool, transaction, config }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  let token;
  async function call(method, path, status, body, headers = {}) {
    const response = await fetch(base + '/api/v1/' + path, {
      method, body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...headers,
        ...(token && !path.startsWith('public/') && { Authorization: 'Bearer ' + token }) }
    });
    const result = status === 204 ? {} : await response.json();
    assert.equal(response.status, status, method + ' ' + path + ' ' + (result.error?.code ?? ''));
    return { cookie: response.headers.get("set-cookie"), data: result.data, tag: response.headers.get('etag') };
  }

  for (const route of ['/admin', '/admin/', '/admin/index.html', '/admin/admin.js', '/admin/admin.css']) {
    const response = await fetch(base + route, { redirect: 'manual' });
    assert.equal(response.status, 404, route);
    assert.equal((await response.json()).error.code, 'NOT_FOUND');
  }
  await call('GET', 'content/home', 401);
  await call('POST', 'auth/login', 401, { email: 'other@example.org', password });
  await call('POST', 'auth/login', 401, { email, password: 'wrong' });
  const login = await call('POST', 'auth/login', 200, { email, password });
  assert.equal(login.data.expiresIn, 900);
  assert.match(login.cookie, /HttpOnly/);
  const cookie = login.cookie.split(';')[0];
  await call('POST', 'auth/refresh', 401);
  await call('POST', 'auth/refresh', 403, undefined, { cookie, Origin: 'https://untrusted.example' });
  const renewed = await call('POST', 'auth/refresh', 200, undefined, { cookie });
  assert.notEqual(renewed.cookie, login.cookie);
  assert.notEqual(renewed.data.accessToken, login.data.accessToken);
  await call('POST', 'auth/refresh', 401, undefined, { cookie });
  token = renewed.data.accessToken;
  assert.ok(token);
  const home = await call('GET', 'content/home', 200);
  const extra = await call('POST', 'auth/login', 200, { email, password });
  const cookieOnly = { cookie: extra.cookie.split(';')[0] };
  token = undefined;
  await call('POST', 'auth/logout', 204, undefined, cookieOnly);
  await call('POST', 'auth/refresh', 401, undefined, cookieOnly);
  token = extra.data.accessToken;
  await call('GET', 'content/home', 401);
  token = renewed.data.accessToken;
  const path = 'content/pages/' + home.data.id;
  for (const route of ['forgot-password', 'reset-password', 'accept-invite']) {
    await call('POST', 'auth/' + route, 404);
  }
  for (const action of ['approve','reject','submit','unpublish','rollback']) {
    await call('POST', path + '/' + action, 404);
  }
  await call('POST', 'content/pages', 404);
  await call('GET', 'content/navigation', 404);
  await call('GET', 'content/settings', 404);
  await call('GET', 'content/pages/' + crypto.randomUUID() + '/draft', 404);
  const seed = require('node:fs').readFileSync(require.resolve('./db/seed-design.sql'), 'utf8');
  await pool.exec(seed);
  await pool.exec(seed);
  assert.deepEqual((await call('GET', 'public/pages/home/design', 200)).data, require('./db/landing-design.json'));
  const live = 'public/pages/home';
  await call('GET', live, 404);
  const draft = await call('GET', path + '/draft', 200);
  const content = draft.data.content;
  content.landing.hero.title = 'New title';
  content.landing.palette = { brand: '#1555bd', darkBrand: '#91caff', sectionBackground: '#f3f8ff' };
  const save = (tag, status) => call('PUT', path + '/draft', status, content, { 'If-Match': tag });
  const publish = (expectedRevision, status) => call('POST', path + '/publish', status, { expectedRevision });
  const saved = await save(draft.tag, 200);
  assert.equal(saved.data.revision, 2);
  assert.ok(Number.isFinite(Date.parse(saved.data.savedAt)));
  assert.equal((await call('GET', path + '/draft', 200)).data.savedAt, saved.data.savedAt);
  assert.deepEqual((await call('GET', live + '/design', 200)).data, require('./db/landing-design.json'));
  await save(draft.tag, 412);
  await call('GET', live, 404);
  await publish(1, 412);
  const first = await publish(2, 200);
  const colors = (await call('GET', live + '/design', 200)).data;
  assert.equal(colors.light['--green'], '#1555bd');
  assert.equal(colors.dark['--green'], '#91caff');
  assert.equal(colors.light['--mint-bg'], '#f3f8ff');
  assert.deepEqual((await call('GET', live + '/design?base=1', 200)).data, require('./db/landing-design.json'));
  assert.deepEqual((await publish(2, 200)).data, first.data);
  content.landing.hero.title = 'Pending edit';
  await save(saved.tag, 200);
  assert.equal((await call('GET', live, 200)).data.landing.hero.title, 'New title');
  await publish(3, 200);
  assert.equal((await call('GET', live, 200)).data.landing.hero.title, 'Pending edit');
  await call('POST', 'auth/logout', 204);
  await call('POST', 'auth/refresh', 401, undefined, { cookie: renewed.cookie.split(';')[0] });
  await call('GET', path + '/draft', 401);
  await save(saved.tag, 401);
  await publish(3, 401);
  const expired = await call('POST', 'auth/login', 200, { email, password });
  await pool.query("UPDATE sessions SET idle_expires_at=now()-interval '1 minute'");
  await call('POST', 'auth/refresh', 401, undefined, { cookie: expired.cookie.split(';')[0] });
  token = expired.data.accessToken;
  await call('GET', 'content/home', 401);
});

test('legacy migration keeps one owner and preserves drafts', async t => {
  const pool = new PGlite();
  t.after(() => pool.close());
  await pool.exec(`
    CREATE TABLE cms_migrations(version int PRIMARY KEY);
    INSERT INTO cms_migrations VALUES (1);
    CREATE TABLE users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, status text, password_hash text);
    CREATE TABLE roles(id int, key text, protected boolean);
    CREATE TABLE user_roles(user_id uuid, role_id int);
    CREATE TABLE sessions(revoked_at timestamptz);
    CREATE TABLE pages(id uuid DEFAULT gen_random_uuid(), slug text UNIQUE, title text);
    CREATE TABLE page_drafts(content jsonb);
    INSERT INTO pages(slug,title) VALUES ('home','Custom home');
    INSERT INTO page_drafts VALUES ('{"existing":true}');
    INSERT INTO sessions VALUES (NULL);
    INSERT INTO users(email,status,password_hash) VALUES ('admin@example.org','active','hash'),('second@example.org','active','hash');
    INSERT INTO roles VALUES (1,'super-admin',true);
    INSERT INTO user_roles SELECT id,1 FROM users;
  `);
  await assert.rejects(pool.transaction(db => migrate(db, {})), /BOOTSTRAP_ADMIN_EMAIL/);
  await pool.transaction(db => migrate(db, { BOOTSTRAP_ADMIN_EMAIL: email }));
  const { rows } = await pool.query('SELECT email FROM users JOIN cms_admin ON users.id=user_id');
  assert.deepEqual(rows, [{ email }]);
  assert.equal((await pool.query('SELECT * FROM page_drafts')).rows[0].content.existing, true);
  assert.ok((await pool.query('SELECT revoked_at FROM sessions')).rows[0].revoked_at);
});
