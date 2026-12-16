const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./index');
const { initialHome } = require('./models/landing.ts');
const { parseContent } = require('./models/content');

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

test('public homepage allows cross-origin reads while admin routes restrict credentials', async t => {
  const admin = 'https://admin.example.com';
  const server = createApp({ config: { origins: [admin] }, pool: { query: async () => ({ rows: [] }) } }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  const headers = { Origin: 'https://landing.example.com' };
  const url = base + 'public/pages/home';
  const page = await fetch(url, { headers });
  assert.equal(page.status, 404);
  assert.equal(page.headers.get('access-control-allow-origin'), '*');
  assert.equal(page.headers.get('access-control-allow-credentials'), null);
  const preflight = await fetch(url, { method: 'OPTIONS', headers: { ...headers, 'Access-Control-Request-Method': 'GET' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'GET,HEAD');
  for (const path of ['content/home', 'auth/login']) {
    const blocked = await fetch(base + path, { method: 'OPTIONS', headers });
    assert.equal(blocked.headers.get('access-control-allow-origin'), null);
    const allowed = await fetch(base + path, { method: 'OPTIONS', headers: { Origin: admin } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), admin);
    assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
  }
  const login = base + 'auth/login';
  const options = await fetch(login, { method: 'OPTIONS', headers: {
    Origin: admin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type'
  } });
  assert.equal(options.headers.get('access-control-allow-origin'), admin);
  assert.match(options.headers.get('access-control-allow-methods'), /POST/);
  assert.equal(options.headers.get('access-control-allow-headers'), 'content-type');
  for (const origin of [admin, headers.Origin]) {
    const result = await fetch(login, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'invalid' })
    });
    assert.equal(result.status, origin === admin ? 401 : 403);
    assert.equal(result.headers.get('access-control-allow-origin'), origin === admin ? admin : null);
    if (origin === admin) assert.equal(result.headers.get('access-control-allow-credentials'), 'true');
  }
});

test('vehicle presets are optional and cannot point to arbitrary assets', () => {
  const home = initialHome();
  assert.equal(parseContent('page', home).landing.vehicleModel, undefined);
  for (const id of ['default', ...require('./routes/vehicles').presets]) {
    home.landing.vehicleModel = id;
    assert.equal(parseContent('page', home).landing.vehicleModel, id);
  }
  home.landing.vehicleModel = 'https://invalid.example/model.glb';
  assert.throws(() => parseContent('page', home));
});

test('landing palettes preserve hex colors and reject CSS expressions', () => {
  const home = initialHome();
  const palette = { brand: '#1555bd', darkBrand: '#91caff', sectionBackground: '#f3f8ff' };
  home.landing.palette = palette;
  assert.deepEqual(parseContent('page', home).landing.palette, palette);
  palette.brand = 'url(example)';
  assert.throws(() => parseContent('page', home));
});
