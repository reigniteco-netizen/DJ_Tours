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
const call = async (url, method = 'GET', body, headers = {}) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const text = await res.text();
  try { return { status: res.status, body: JSON.parse(text) }; } catch { return { status: res.status, body: text }; }
};
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const request = (o = {}) => ({ tourId: 'boiling-lake', guests: 3, date: day(10), time: '07:00', pickup: 'Hotel', name: 'Test Guest', email: 'guest@example.com', phone: '+1 555 010 0000', agree: true, expectedTotal: 505, ...o });

test('transfers need both ends of the ride, and round trips need the return', async () => {
  const send = (o) => call('/api/bookings', 'POST', request({ guests: 2, time: '14:30', ...o }));
  const airport = 'Douglas-Charles Airport (DOM)';
  const arrival = { tourId: 'airport-arrival', expectedTotal: 70, pickup: airport, dropoff: 'Hotel', travel: 'AA 1234' };
  assert.equal((await send(arrival)).status, 201);
  assert.match((await send({ ...arrival, dropoff: '' })).body.error, /where to take you/);
  assert.match((await send({ ...arrival, pickup: 'Hotel A' })).body.error, /airport/);
  assert.match((await send({ ...arrival, travel: '' })).body.error, /flight number/);
  const page = (await call('/transportation')).body;
  assert.match(page, /Your own driver/);
  assert.match((await call('/')).body, /href="\/transportation"/);
  const departure = { tourId: 'airport-departure', expectedTotal: 70, pickup: 'Hotel', dropoff: airport, travel: 'AA 1', flightTime: '18:00' };
  assert.equal((await send(departure)).status, 201);
  assert.equal((await send({ ...departure, flightTime: '14:00' })).status, 400);
  const back = { date: day(15), time: '10:00', flightTime: '13:00', travel: 'AA 2', pickup: 'Hotel' };
  const round = { ...arrival, tourId: 'airport-round-trip', expectedTotal: 130, back };
  const made = await send({ ...round, sign: 'The Guests', bags: 3, childSeats: '1' });
  const admin = await call('/api/admin/data', 'GET', null, { Authorization: 'Basic ' + Buffer.from('admin:test-only').toString('base64') });
  const { sign, bags, childSeats } = admin.body.bookings.find((x) => x.ref === made.body.ref);
  assert.deepEqual([sign, bags, childSeats], ['The Guests', 3, 1]);
  assert.equal(made.status, 201);
  assert.deepEqual(made.body.back, { ...back, dropoff: airport });
  assert.equal((await send({ ...round, back: undefined })).status, 400);
  assert.equal((await send({ ...round, back: { ...back, date: day(9) } })).status, 400);
});
