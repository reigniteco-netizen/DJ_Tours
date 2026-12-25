// DG Tours: website, online booking and admin.
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createStore, PHOTO } = require('./lib/store');
const SITE_PHOTOS = require('./config/photos.json');
const { validateSettings, validDate, str, code, commissionFor, TIME, EMAIL, AIRPORTS } = require('./lib/config');
const Pricing = require('./public/js/pricing');
const mail = require('./lib/mail');
const pages = require('./lib/pages');

const PORT = Number(process.env.PORT) || 3100;
const SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const store = createStore();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
if (!ADMIN_PASSWORD) console.error('ADMIN_PASSWORD is not set, so the admin page is off. Add it to .env.');

const STARTING = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'site.json'), 'utf8'));
const loadConfig = () => { const c = store.read('settings') || STARTING; return c.partners ? c : { ...c, partners: [] }; };
// The partner and commission saved on a booking, or nothing if the code is not one of ours.
function partnerFor(config, total, given, { anyStatus = false } = {}) {
  const p = config.partners.find((x) => x.code === code(given) && (anyStatus || x.active));
  return p ? { partner: { code: p.code, name: p.name, kind: p.kind, amount: p.amount }, commission: commissionFor(p, total), commissionPaid: false } : {};
}
const loadBookings = () => store.read('bookings', []);
const active = (config) => config.tours.filter((t) => t.active);

// ---------- Dates (Dominica is UTC-4 all year) ----------
const today = () => new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
const startsAt = (date, time) => Date.parse(`${date}T${time}:00-04:00`);

// Dates a tour can't be booked on, and the first and last date it can.
function availability(config, tour, bookings) {
  const { closedDates, toursPerDay, minNoticeHours, maxDaysAhead } = config.booking;
  const soonest = Date.now() + minNoticeHours * 3600e3;
  const latest = tour.type === 'tour' ? tour.startTimes[tour.startTimes.length - 1] : '23:59';
  let from = today();
  while (startsAt(from, latest) < soonest) from = addDays(from, 1);
  const unavailable = new Set(closedDates);
  if (tour.type === 'tour') { // transfers don't use up a day's tours
    const perDay = {};
    for (const b of bookings) if (b.type === 'tour' && b.status !== 'cancelled') perDay[b.date] = (perDay[b.date] || 0) + 1;
    for (const [d, n] of Object.entries(perDay)) if (n >= toursPerDay) unavailable.add(d);
  }
  return { from, to: addDays(today(), maxDaysAhead), unavailable: [...unavailable].filter((d) => d >= from).sort(), soonest };
}

// ---------- App ----------
const app = express();
app.disable('x-powered-by');
if (SERVERLESS) app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' });
  next();
});

const hash = (s) => crypto.createHash('sha256').update(s).digest();
function requireAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) return res.status(503).type('text').send('The admin page is off until ADMIN_PASSWORD is set.');
  const [scheme, encoded = ''] = (req.headers.authorization || '').split(' ');
  const pass = Buffer.from(encoded, 'base64').toString().split(/:(.*)/s)[1] || '';
  if (scheme === 'Basic' && crypto.timingSafeEqual(hash(pass), hash(ADMIN_PASSWORD))) return next();
  res.set('WWW-Authenticate', 'Basic realm="DG Tours admin"').status(401).type('text').send('Please sign in.');
}
app.use(['/admin', '/api/admin'], requireAdmin);
app.get('/admin', (req, res) => res.set('Cache-Control', 'no-store').sendFile(path.join(__dirname, 'private', 'admin.html')));
app.use(express.static(path.join(__dirname, 'public')));
// Photos uploaded in the admin. A photo never changes under the same name, so browsers may keep it.
app.get('/photos/:id', async (req, res, next) => {
  try {
    const data = PHOTO.test(req.params.id) && await store.photos.get(req.params.id);
    if (!data) return res.status(404).type('text').send('Photo not found.');
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type('jpg').send(data);
  } catch (e) { next(e); }
});
app.use('/api/admin', express.json({ limit: '400kb' }));
app.use(express.json({ limit: '20kb' }));
app.use(store.middleware((req) => !['GET', 'HEAD', 'OPTIONS'].includes(req.method)));

// ---------- Pages ----------
app.get('/', (req, res) => res.send(pages.home(loadConfig())));
app.get('/book', (req, res) => res.send(pages.book(loadConfig(), String(req.query.tour || ''), Number(req.query.guests))));
app.get('/transportation', (req, res, next) => {
  const config = loadConfig();
  if (!pages.hasRides(config)) return next();
  res.send(pages.transport(config));
});
app.get('/tours/:id', (req, res, next) => {
  const config = loadConfig();
  const tour = active(config).find((t) => t.id === req.params.id && t.type === 'tour');
  if (!tour) return next();
  res.send(pages.tour(config, tour));
});

// ---------- Public API ----------
app.get('/api/availability', (req, res) => {
  const config = loadConfig();
  const tour = active(config).find((t) => t.id === req.query.tour);
  if (!tour) return res.status(404).json({ error: 'That tour is no longer offered.' });
  const { from, to, unavailable } = availability(config, tour, loadBookings());
  res.json({ from, to, unavailable });
});

const attempts = new Map();
function tooMany(ip) {
  const now = Date.now();
  if (attempts.size > 5000) attempts.clear();
  const recent = (attempts.get(ip) || []).filter((t) => now - t < 600e3);
  attempts.set(ip, [...recent, now]);
  return recent.length >= 10;
}

app.post('/api/bookings', (req, res) => {
  if (tooMany(req.ip)) return res.status(429).json({ error: 'Too many requests. Please wait a few minutes, or WhatsApp us.' });
  const body = req.body || {};
  if (body.website) return res.status(400).json({ error: 'That request could not be sent.' }); // hidden field, only bots fill it
  const config = loadConfig();
  const tour = active(config).find((t) => t.id === body.tourId);
  if (!tour) return res.status(400).json({ error: 'Please choose a tour.' });

  const guests = Number(body.guests);
  const date = str(body.date, 10);
  const time = str(body.time, 5);
  const b = { name: str(body.name, 100), email: str(body.email, 200), phone: str(body.phone, 40), pickup: str(body.pickup, 200), travel: str(body.travel, 120), notes: str(body.notes, 1000) };
  const ride = tour.type === 'transfer' ? tour.ride || 'other' : '';
  const flies = ['arrival', 'departure', 'return'].includes(ride);
  if (ride) {
    b.dropoff = str(body.dropoff, 200);
    b.bags = Math.min(40, Math.max(0, Math.trunc(Number(body.bags)) || 0));
    b.childSeats = Math.min(10, Math.max(0, Math.trunc(Number(body.childSeats)) || 0));
    if (ride === 'arrival' || ride === 'return') b.sign = str(body.sign, 60) || b.name.slice(0, 60);
  }
  if (ride === 'departure') b.flightTime = str(body.flightTime, 5);
  if (ride === 'return') {
    const r = body.back || {};
    b.back = { date: str(r.date, 10), time: str(r.time, 5), flightTime: str(r.flightTime, 5), travel: str(r.travel, 120), pickup: str(r.pickup, 200), dropoff: b.pickup };
  }
  const errors = [];
  if (!Number.isInteger(guests) || guests < 1 || guests > tour.maxGuests) errors.push(`Choose 1 to ${tour.maxGuests} guests.`);
  if (!validDate(date)) errors.push('Choose a date.');
  if (tour.type === 'tour' ? !tour.startTimes.includes(time) : !TIME.test(time)) errors.push('Choose a time.');
  if (b.name.length < 2) errors.push('Enter your name.');
  if (!EMAIL.test(b.email)) errors.push('Enter a valid email address.');
  if (b.phone.replace(/\D/g, '').length < 7) errors.push('Enter a phone number with its country code.');
  if (!b.pickup) errors.push('Tell us where to pick you up.');
  if (ride && !b.dropoff) errors.push('Tell us where to take you.');
  if (ride && b.pickup && b.pickup.toLowerCase() === b.dropoff.toLowerCase()) errors.push('The pickup and drop-off must be different places.');
  if (flies && !AIRPORTS.includes(ride === 'departure' ? b.dropoff : b.pickup)) errors.push('Choose an airport.');
  if (flies && !b.travel) errors.push('Enter your flight number.');
  if (ride === 'departure' && !(TIME.test(b.flightTime) && time < b.flightTime)) errors.push('Enter a flight time that is after the pickup.');
  if (b.back) {
    const r = b.back;
    if (!validDate(r.date) || !TIME.test(r.time) || `${r.date}T${r.time}` <= `${date}T${time}`) errors.push('Choose a return date and time after you arrive.');
    if (!r.pickup) errors.push('Tell us where to pick you up for your return.');
    if (!r.travel) errors.push('Enter your return flight number.');
    if (!TIME.test(r.flightTime) || r.time >= r.flightTime) errors.push('Enter a return flight time that is after the pickup.');
  }
  if (body.agree !== true) errors.push('Tick the box to agree to the booking terms.');
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const bookings = loadBookings();
  const free = availability(config, tour, bookings);
  if (date < free.from || date > free.to || free.unavailable.includes(date) || startsAt(date, time) < free.soonest) {
    return res.status(409).json({ error: 'That date or time is no longer available. Please choose another.', refresh: true });
  }
  if (b.back && (b.back.date > free.to || free.unavailable.includes(b.back.date))) {
    return res.status(409).json({ error: 'We are not available on your return date. Please choose another, or WhatsApp us.', refresh: true });
  }
  // The price always comes from the server. If it changed while the form was open, ask again.
  const total = Pricing.total(tour, guests);
  if (body.expectedTotal !== total) return res.status(409).json({ error: `The price for this tour is now US${Pricing.money(total)}. Reload the page to continue.` });

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const booking = {
    ref: 'DG-' + [...crypto.randomBytes(6)].map((x) => alphabet[x % 32]).join(''),
    status: 'requested', type: tour.type, tourId: tour.id, tourName: tour.name, date, time, guests, total, ...b, ...partnerFor(config, total, body.partner), createdAt: new Date().toISOString(),
  };
  store.write('bookings', [...bookings, booking]);
  store.later(() => mail.toCustomer(config.business, booking, 'requested'));
  store.later(() => mail.toOwner(config.business, booking));
  res.status(201).json({ ref: booking.ref, tourName: booking.tourName, date, time, guests, total, pickup: b.pickup, dropoff: b.dropoff, back: b.back });
});

// ---------- Admin API ----------
app.get('/api/admin/data', (req, res) => {
  res.set('Cache-Control', 'no-store').json({ settings: loadConfig(), bookings: loadBookings(), today: today(), email: mail.ready });
});
app.put('/api/admin/settings', (req, res) => {
  const current = loadConfig();
  if (req.body?.rev !== (current.rev || 0)) return res.status(409).json({ error: 'These settings were changed in another window. Reload the page to get the latest version.' });
  const { errors, settings } = validateSettings(req.body, current);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });
  store.write('settings.previous', current);
  store.write('settings', settings);
  res.json({ settings });
});
// The admin page shrinks photos to JPEG before sending them, so the limit is small.
app.get('/api/admin/photos', async (req, res, next) => {
  try {
    const mine = (await store.photos.list()).map((id) => ({ url: '/photos/' + id, alt: '', uploaded: true }));
    res.set('Cache-Control', 'no-store').json({ photos: [...mine, ...SITE_PHOTOS] });
  } catch (e) { next(e); }
});
app.post('/api/admin/photos', express.raw({ type: 'image/jpeg', limit: '700kb' }), async (req, res, next) => {
  try {
    const data = req.body;
    if (!Buffer.isBuffer(data) || data.length < 100 || data.readUIntBE(0, 3) !== 0xffd8ff) return res.status(400).json({ error: 'That file is not a photo we can use.' });
    const id = crypto.randomBytes(10).toString('hex') + '.jpg';
    await store.photos.put(id, data);
    res.status(201).json({ url: '/photos/' + id });
  } catch (e) { next(e); }
});
app.delete('/api/admin/photos/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!PHOTO.test(id)) return res.status(404).json({ error: 'Photo not found.' });
    const user = loadConfig().tours.find((t) => [t.image, ...(t.gallery || []).map((g) => g.url)].includes('/photos/' + id));
    if (user) return res.status(409).json({ error: `This photo is used by "${user.name}". Give that option another photo and save first.` });
    await store.photos.remove(id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
// Changes a booking's status, its partner, or whether the partner's commission is paid.
app.patch('/api/admin/bookings/:ref', (req, res) => {
  const body = req.body || {};
  const status = body.status;
  if (status !== undefined && !['requested', 'confirmed', 'completed', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Unknown status.' });
  const bookings = loadBookings();
  const booking = bookings.find((b) => b.ref === req.params.ref);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  if (body.partner !== undefined) {
    const found = partnerFor(loadConfig(), booking.total, body.partner, { anyStatus: true });
    if (body.partner && !found.partner) return res.status(400).json({ error: 'There is no partner with that code.' });
    delete booking.partner; delete booking.commission; delete booking.commissionPaid;
    Object.assign(booking, found);
  }
  if (body.commissionPaid !== undefined) {
    if (!booking.partner) return res.status(400).json({ error: 'This booking has no partner.' });
    booking.commissionPaid = body.commissionPaid === true;
  }
  const changed = status !== undefined && booking.status !== status;
  if (status !== undefined) booking.status = status;
  store.write('bookings', bookings);
  if (changed && (status === 'confirmed' || status === 'cancelled')) {
    const { business } = loadConfig();
    store.later(() => mail.toCustomer(business, booking, status));
  }
  res.json({ booking });
});

// Marks a partner's commission as paid on several bookings at once.
app.post('/api/admin/commissions/paid', (req, res) => {
  const refs = new Set(Array.isArray(req.body?.refs) ? req.body.refs.map(String) : []);
  const bookings = loadBookings();
  const paid = bookings.filter((b) => refs.has(b.ref) && b.partner && b.status === 'completed');
  for (const b of paid) b.commissionPaid = true;
  store.write('bookings', bookings);
  res.json({ bookings: paid });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((req, res) => res.status(404).send(pages.notFound(loadConfig())));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(`${req.method} ${req.path} failed:`, err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong. Please try again, or WhatsApp us.' : 'That request could not be read.' });
});

module.exports = app;
if (require.main === module && !SERVERLESS) {
  app.listen(PORT, () => console.log(`DG Tours: http://localhost:${PORT}\nAdmin:    http://localhost:${PORT}/admin\nEmail:    ${mail.ready ? 'on' : 'not set up, printed here instead'}`));
}
