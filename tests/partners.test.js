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

let base, server;
test.before(async () => { server = app.listen(0); await new Promise((r) => server.once('listening', r)); base = `http://localhost:${server.address().port}`; });
test.after(() => server.close());
const admin = { Authorization: 'Basic ' + Buffer.from('admin:test-only').toString('base64') };
const call = async (url, method = 'GET', body, headers = {}) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const request = (o = {}) => ({ tourId: 'boiling-lake', guests: 3, date: day(10), time: '07:00', pickup: 'Hotel', name: 'Test Guest', email: 'guest@example.com', phone: '+1 555 010 0000', agree: true, expectedTotal: 505, ...o });
const booking = async (ref) => (await call('/api/admin/data', 'GET', null, admin)).body.bookings.find((b) => b.ref === ref);

test('partner codes are checked when settings are saved', async () => {
  const { settings } = (await call('/api/admin/data', 'GET', null, admin)).body;
  const save = (partners) => call('/api/admin/settings', 'PUT', { ...settings, partners }, admin);
  assert.match((await save([{ name: 'A', code: 'x' }])).body.error, /partner code/);
  assert.match((await save([{ name: 'A', code: 'AB1' }, { name: 'B', code: 'ab1' }])).body.error, /Two partners/);
  assert.match((await save([{ name: 'A', code: 'AB1', kind: 'percent', amount: 150 }])).body.error, /commission/);
  const saved = await save([...settings.partners, { name: 'Flat Hotel', code: ' fh 02 ', kind: 'flat', amount: 25 }]);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.settings.partners.map((p) => p.code), ['ICD01', 'FH02']);
});

test('a booking made through a partner link saves the partner and commission', async () => {
  const made = await call('/api/bookings', 'POST', request({ partner: 'icd01' }));
  assert.equal(made.status, 201);
  const b = await booking(made.body.ref);
  assert.equal(b.partner.name, 'InterContinental Dominica');
  assert.equal(b.commission, 50.5); // 10% of US$505
  assert.equal(b.commissionPaid, false);

  const unknown = await call('/api/bookings', 'POST', request({ partner: 'NOPE1', date: day(11) }));
  assert.equal(unknown.status, 201);
  assert.equal((await booking(unknown.body.ref)).partner, undefined);

  // The owner can set the partner by hand, and commission is only paid on completed bookings.
  const set = await call(`/api/admin/bookings/${unknown.body.ref}`, 'PATCH', { partner: 'FH02' }, admin);
  assert.equal(set.body.booking.commission, 25);
  assert.equal((await call(`/api/admin/bookings/${unknown.body.ref}`, 'PATCH', { partner: 'ZZZ9' }, admin)).status, 400);
  assert.equal((await call('/api/admin/commissions/paid', 'POST', { refs: [made.body.ref] }, admin)).body.bookings.length, 0);
  await call(`/api/admin/bookings/${made.body.ref}`, 'PATCH', { status: 'completed' }, admin);
  assert.equal((await call('/api/admin/commissions/paid', 'POST', { refs: [made.body.ref] }, admin)).body.bookings.length, 1);
  assert.equal((await booking(made.body.ref)).commissionPaid, true);
  const cleared = await call(`/api/admin/bookings/${unknown.body.ref}`, 'PATCH', { partner: '' }, admin);
  assert.equal(cleared.body.booking.partner, undefined);
});
