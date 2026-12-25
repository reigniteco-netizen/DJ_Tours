const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-'));
process.env.ADMIN_PASSWORD = 'test-only';
for (const k of Object.keys(process.env)) if (/^(SMTP_|VERCEL|UPSTASH|KV_)/.test(k)) delete process.env[k];
console.log = () => {};
const app = require('../server');
const { total } = require('../public/js/pricing');
const { tours } = require('../config/site.json');

let base, server;
test.before(async () => { server = app.listen(0); await new Promise((r) => server.once('listening', r)); base = `http://localhost:${server.address().port}`; });
test.after(() => server.close());
const auth = { Authorization: 'Basic ' + Buffer.from('admin:test-only').toString('base64') };
const call = async (url, method = 'GET', body, headers = {}) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const text = await res.text();
  try { return { status: res.status, body: JSON.parse(text) }; } catch { return { status: res.status, body: text }; }
};
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const request = (o = {}) => ({ tourId: 'boiling-lake', guests: 3, date: day(10), time: '07:00', pickup: 'Hotel', name: 'Test Guest', email: 'guest@example.com', phone: '+1 555 010 0000', agree: true, expectedTotal: 505, ...o });

test('prices match the DG Tours price sheet', () => {
  const price = (id, n) => total(tours.find((t) => t.id === id), n);
  assert.deepEqual([1, 3, 4, 6].map((n) => price('emerald-pool-waterfalls-tubing', n)), [320, 320, 380, 500]);
  assert.deepEqual([1, 2, 3].map((n) => price('boiling-lake', n)), [345, 430, 505]);
  assert.deepEqual([1, 2].map((n) => price('cabrits-hike', n)), [45, 90]);
  assert.equal(price('milton-falls-indian-river', 2), 250);
  assert.equal(price('indian-river', 2), 185);
});

test('booking, daily limit, confirming and cancelling', async () => {
  assert.equal((await call('/api/bookings', 'POST', request({ expectedTotal: 1 }))).status, 409);
  assert.equal((await call('/api/bookings', 'POST', request({ guests: 9, expectedTotal: 955 }))).status, 400);
  assert.equal((await call('/api/bookings', 'POST', request({ date: day(-2) }))).status, 409);
  const first = await call('/api/bookings', 'POST', request());
  assert.equal(first.status, 201);
  assert.equal(first.body.total, 505);
  assert.equal((await call('/api/bookings', 'POST', request())).status, 201);
  assert.equal((await call('/api/bookings', 'POST', request())).status, 409); // 2 tours a day
  assert.ok((await call('/api/availability?tour=boiling-lake')).body.unavailable.includes(day(10)));
  assert.ok(!(await call('/api/availability?tour=airport-arrival')).body.unavailable.includes(day(10)));
  assert.equal((await call('/api/admin/bookings/' + first.body.ref, 'PATCH', { status: 'confirmed' }, auth)).body.booking.status, 'confirmed');
  await call('/api/admin/bookings/' + first.body.ref, 'PATCH', { status: 'cancelled' }, auth);
  assert.ok(!(await call('/api/availability?tour=boiling-lake')).body.unavailable.includes(day(10)));
});

test('admin edits appear on the website, and bad edits are refused', async () => {
  assert.equal((await call('/api/admin/data')).status, 401);
  const { settings } = (await call('/api/admin/data', 'GET', null, auth)).body;
  const next = structuredClone(settings);
  next.tours[0].prices = [{ guests: 4, total: 777 }];
  next.tours[1].active = false;
  next.tours.push({ ...next.tours[2], id: '', name: 'Kalinago <Day>' });
  next.booking.closedDates = [day(20)];
  const saved = await call('/api/admin/settings', 'PUT', next, auth);
  assert.equal(saved.status, 200);
  const home = (await call('/')).body;
  assert.match(home, /US\$777/);
  assert.match(home, /Kalinago &lt;Day&gt;/);
  assert.doesNotMatch(home, /\/tours\/milton-falls/);
  assert.equal((await call('/tours/kalinago-day')).status, 200);
  assert.equal((await call('/tours/milton-falls-indian-river')).status, 404);
  assert.ok((await call('/api/availability?tour=cabrits-hike')).body.unavailable.includes(day(20)));
  assert.equal((await call('/api/admin/settings', 'PUT', next, auth)).status, 409); // older copy
  const bad = structuredClone(saved.body.settings);
  bad.tours[0].prices[0].total = '';
  bad.tours[0].image = 'javascript:alert(1)';
  const refused = await call('/api/admin/settings', 'PUT', bad, auth);
  assert.equal(refused.status, 400);
  assert.match(refused.body.error, /price.*photo/s);
});

test('photos can be uploaded, used, and deleted only when unused', async () => {
  const send = (body, headers = auth) => fetch(base + '/api/admin/photos', { method: 'POST', headers: { 'Content-Type': 'image/jpeg', ...headers }, body });
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500)]);
  assert.equal((await send(jpeg, {})).status, 401);
  assert.equal((await send(Buffer.from('<script>'.repeat(50)))).status, 400);
  assert.equal((await send(Buffer.concat([jpeg, Buffer.alloc(800e3)]))).status, 413);
  const { url } = await (await send(jpeg)).json();
  const got = await fetch(base + url);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.equal((await got.arrayBuffer()).byteLength, jpeg.length);
  assert.equal((await fetch(base + '/photos/..%2Fsettings.json')).status, 404);
  const { settings } = (await call('/api/admin/data', 'GET', null, auth)).body;
  settings.tours[0].image = url;
  assert.equal((await call('/api/admin/settings', 'PUT', settings, auth)).status, 200);
  assert.ok((await call('/')).body.includes(url));
  const remove = () => call('/api/admin' + url, 'DELETE', null, auth);
  assert.equal((await remove()).status, 409);
  const now = (await call('/api/admin/data', 'GET', null, auth)).body.settings;
  now.tours[0].image = '/images/van.jpg';
  await call('/api/admin/settings', 'PUT', now, auth);
  assert.equal((await remove()).status, 200);
  assert.equal((await fetch(base + url)).status, 404);
});

test('a tour page shows its photos, and photos in use cannot be deleted', async () => {
  const page = (await call('/tours/middleham-champagne-scotts-head')).body;
  assert.match(page, /scotts-head-ridge\.jpg/); // photos of its stops, until the admin adds some
  assert.match(page, /id="tourtotal">US\$320</);
  const { settings } = (await call('/api/admin/data', 'GET', null, auth)).body;
  const id = 'a'.repeat(20) + '.jpg';
  const t = settings.tours.find((x) => x.id === 'middleham-champagne-scotts-head');
  t.gallery = [{ url: '/photos/' + id, alt: 'Fern <path>' }, { url: 'javascript:alert(1)', alt: 'bad' }];
  const saved = await call('/api/admin/settings', 'PUT', settings, auth);
  assert.equal(saved.body.settings.tours.find((x) => x.id === t.id).gallery.length, 1);
  const after = (await call('/tours/middleham-champagne-scotts-head')).body;
  assert.match(after, /Fern &lt;path&gt;/);
  assert.doesNotMatch(after, /scotts-head-ridge\.jpg/);
  assert.equal((await call('/api/admin/photos/' + id, 'DELETE', null, auth)).status, 409);
});
