const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { PGlite } = require('@electric-sql/pglite');
const { createApp } = require('./index');
const { initialHome } = require('./models/landing.ts');
const { parseContent } = require('./models/content');
const argon2 = require('argon2');

test('landing fields match the site and reject invalid links and missing sections', () => {
  const home = initialHome();
  assert.deepEqual(parseContent('page', home).landing, require('./db/landing.json'));
  home.landing.navigation.links[0].href = 'javascript:alert(1)';
  assert.throws(() => parseContent('page', home));
  const incomplete = initialHome();
  delete incomplete.landing.hero;
  assert.throws(() => parseContent('page', incomplete));
});

test('old snapshots keep their links and custom layouts use known sections once', () => {
  const home = initialHome();
  delete home.landing.layout;
  delete home.landing.categories.categories[0].href;
  const upgraded = parseContent('page', home);
  assert.equal(upgraded.landing.categories.categories[0].href, '#featured');
  const layout = upgraded.landing.layout;
  assert.equal(layout.servicesHref, '#services');
  layout.sections = ['products', 'hero'];
  assert.deepEqual(parseContent('page', upgraded).landing.layout.sections, layout.sections);
  for (const invalid of [['hero', 'hero'], ['unknown'], []]) {
    layout.sections = invalid;
    assert.throws(() => parseContent('page', upgraded));
  }
  layout.sections = ['hero'];
  layout.servicesHref = 'javascript:alert(1)';
  assert.throws(() => parseContent('page', upgraded));
});

test('only published home versions reach visitors', async t => {
  const pool = new PGlite();
  t.after(() => pool.close());
  await pool.exec(await readFile('db/schema.sql', 'utf8'));
  const email = 'editor@example.org';
  const password = crypto.randomUUID();
  const user = crypto.randomUUID();
  const id = crypto.randomUUID();
  await pool.query("INSERT INTO users(id,email,password_hash,status) VALUES ($1,$2,$3,'active')",
    [user,email,await argon2.hash(password)]);
  await pool.exec(`
    INSERT INTO roles(key) VALUES ('test');
    INSERT INTO permissions VALUES ('content.read'),('content.edit'),('content.publish'),('content.override');
    INSERT INTO role_permissions SELECT id,permissions.key FROM roles CROSS JOIN permissions;
    INSERT INTO user_roles SELECT '${user}',id FROM roles;
    INSERT INTO pages(id,slug,title) VALUES ('${id}','home','SpareLab');
  `);
  const legacyHome = initialHome();
  delete legacyHome.landing.layout;
  delete legacyHome.landing.categories.categories[0].href;
  await pool.query('INSERT INTO page_drafts(page_id,content,schema_version) VALUES ($1,$2,1)', [id,legacyHome]);
  const origin = 'http://localhost:3000';
  const app = createApp({ pool, transaction: run => pool.transaction(run), config: {
    origins: [origin], issuer: 'test', audience: 'test', keyId: 'test',
    keys: new Map([['test',new TextEncoder().encode(crypto.randomUUID())]])
  } });
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  let token;
  async function call(path, status, method = 'GET', body, headers = {}) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/v1/' + path, {
      method, headers: { Origin: origin, 'Content-Type':'application/json',
        ...(token && !path.startsWith('public/') ? { Authorization: 'Bearer ' + token } : {}), ...headers },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    assert.equal(res.status, status, path + ' ' + JSON.stringify(json.error));
    return json.data;
  }
  await t.test('rotate refresh cookies, revoke on reuse and log out', async () => {
    const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/auth/';
    const post = (action, cookie) => fetch(url + action, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: action === 'login' ? JSON.stringify({ email, password }) : undefined
    });
    async function tokens(response) {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const { data } = await response.json();
      assert.equal(data.tokenType, 'Bearer');
      assert.equal(data.expiresIn, 600);
      assert.equal(data.refreshToken, undefined);
      const header = response.headers.get('set-cookie');
      assert.match(header, /^sparelab_refresh=.+;.*HttpOnly/);
      assert.ok(header.includes('Expires=' + new Date(data.refreshExpiresAt).toUTCString()));
      token = data.accessToken;
      assert.equal((await call('auth/me', 200)).email, email);
      return header.split(';')[0];
    }
    assert.equal((await post('refresh')).status, 401);
    const first = await tokens(await post('login'));
    const previous = token;
    const rotated = await tokens(await post('refresh', first));
    assert.notEqual(rotated, first);
    assert.notEqual(token, previous);
    assert.equal((await post('refresh', first)).status, 401);
    await call('auth/me', 401);
    assert.equal((await post('refresh', rotated)).status, 401);
    const current = await tokens(await post('login'));
    const logout = await post('logout', current);
    assert.equal(logout.status, 204);
    assert.match(logout.headers.get('set-cookie'), /^sparelab_refresh=;/);
    await call('auth/me', 401);
    assert.equal((await post('refresh', current)).status, 401);
    token = undefined;
  });
  await call('content/home',401);
  token = (await call('auth/login',200,'POST',{ email,password })).accessToken;
  assert.equal((await call('content/home',200)).id,id);
  const path = 'content/pages/' + id;
  const live = 'public/pages/home';
  const draft = (await call(path+'/draft',200)).content;
  assert.deepEqual(draft,await call('content/home/template',200));
  const save = (revision,status) => call(path+'/draft',status,'PUT',draft,{'If-Match':'"draft-'+revision+'"'});
  draft.landing.hero.title = 'Updated title';
  draft.landing.layout.sections = ['products', 'hero'];
  await save(1,200);
  await save(1,412);
  assert.equal((await call(path+'/preview',200)).content.landing.hero.title,'Updated title');
  await call(live,404);
  await call(path+'/publish',200,'POST',{ expectedRevision:2,override:true,reason:'Integration test' },
    {'Idempotency-Key':crypto.randomUUID()});
  assert.deepEqual((await call(live,200)).landing.layout.sections, ['products', 'hero']);
  draft.landing.hero.title = 'Private edit';
  await save(2,200);
  assert.equal((await call(live,200)).landing.hero.title,'Updated title');
});

test('health greets visitors and reports CPU and uptime without authentication', async t => {
  const server = createApp({ config: { origins: [] } }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/health';
  for (const [query, greeting] of [['', 'Hello, Guest!'], ['?name=Deepak', 'Hello, Deepak!']]) {
    const response = await fetch(url + query);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const { message, status, cpu, uptimeSeconds } = await response.json();
    assert.equal(message, greeting);
    assert.equal(status, 'ok');
    const usage = cpu.usagePercent;
    assert.ok(usage === null || (Number.isFinite(usage) && usage >= 0 && usage <= 100));
    assert.equal(cpu.status, usage === null ? 'unavailable' : usage >= 90 ? 'high' : 'normal');
    for (const seconds of [uptimeSeconds.process, uptimeSeconds.system]) {
      assert.ok(Number.isInteger(seconds) && seconds >= 0);
    }
  }
});
