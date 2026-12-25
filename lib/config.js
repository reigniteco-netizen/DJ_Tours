// Checks and cleans everything the admin saves.
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const list = (v, max, len) => (Array.isArray(v) ? v : []).map((s) => str(s, len)).filter(Boolean).slice(0, max);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// What a transfer is, which decides the questions on the booking form.
const RIDES = ['arrival', 'departure', 'return', 'other'];
const AIRPORTS = ['Douglas-Charles Airport (DOM)', 'Canefield Airport (DCF)'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Partner codes go in links like /book?ref=ICD01
const CODE = /^[A-Z0-9-]{2,20}$/;
const code = (v) => str(v, 40).toUpperCase().replace(/\s+/g, "");
// What a partner earns on one booking, worked out when the booking is made.
const commissionFor = (partner, total) => Math.round((partner.kind === "flat" ? partner.amount : total * partner.amount / 100) * 100) / 100;

function validDate(d) {
  return DATE.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
}
const url = (v) => { const s = str(v, 500); return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };
const image = (v) => { const s = str(v, 500); return /^\/(?!\/)[^\s"'<>]+$/.test(s) ? s : url(s); };

function validateSettings(input, current) {
  const errors = [];
  const number = (v, label, { min = 0, max = 100000, whole = false } = {}) => {
    const n = typeof v === 'string' && !v.trim() ? NaN : Number(v);
    if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) {
      errors.push(`${label} must be a ${whole ? 'whole ' : ''}number from ${min} to ${max}.`);
      return min;
    }
    return Math.round(n * 100) / 100;
  };

  const raw = Array.isArray(input?.tours) ? input.tours.slice(0, 60) : [];
  if (!raw.length) errors.push('Keep at least one tour option.');
  const ids = new Set();
  const tours = raw.map((t, i) => {
    const name = str(t?.name, 100);
    const label = name || `Option ${i + 1}`;
    if (!name) errors.push(`Option ${i + 1} needs a name.`);
    const base = (str(t?.id, 80) || name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'option';
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    ids.add(id);

    const type = t?.type === 'transfer' ? 'transfer' : 'tour';
    const maxGuests = number(t?.maxGuests, `${label}: largest group`, { min: 1, max: 100, whole: true });
    const prices = (Array.isArray(t?.prices) ? t.prices : []).slice(0, 20).map((p) => ({
      guests: number(p?.guests, `${label}: number of guests in a price`, { min: 1, max: 100, whole: true }),
      total: number(p?.total, `${label}: price`),
    })).sort((a, b) => a.guests - b.guests);
    if (!prices.length) errors.push(`${label} needs at least one price.`);
    if (new Set(prices.map((p) => p.guests)).size !== prices.length) errors.push(`${label} has two prices for the same number of guests.`);
    const startTimes = [...new Set(list(t?.startTimes, 24, 5))].sort();
    if (startTimes.some((s) => !TIME.test(s))) errors.push(`${label}: start times must look like 08:00.`);
    if (type === 'tour' && !startTimes.length) errors.push(`${label} needs at least one start time.`);
    if (str(t?.image, 500) && !image(t.image)) errors.push(`${label}: choose the photo again.`);
    return {
      id, name, type, ...(type === 'transfer' && { ride: RIDES.includes(t?.ride) ? t.ride : 'other' }), active: t?.active !== false,
      image: image(t?.image), imageAlt: str(t?.imageAlt, 200), summary: str(t?.summary, 600),
      gallery: (Array.isArray(t?.gallery) ? t.gallery : []).map((g) => ({ url: image(g?.url), alt: str(g?.alt, 200) })).filter((g) => g.url).slice(0, 12),
      stops: list(t?.stops, 20, 80), bring: list(t?.bring, 20, 120), level: str(t?.level, 40),
      durationHours: number(t?.durationHours, `${label}: duration`, { max: 240 }),
      prices, extraPerson: number(t?.extraPerson, `${label}: extra person price`), maxGuests,
      sitePassIncluded: t?.sitePassIncluded === true, startTimes, toConfirm: str(t?.toConfirm, 600),
    };
  });

  const b = input?.business || {};
  const business = {
    name: str(b.name, 80), guide: str(b.guide, 80), phone: str(b.phone, 40), phone2: str(b.phone2, 40),
    whatsapp: str(b.whatsapp, 40).replace(/\D/g, ''), email: str(b.email, 200), address: str(b.address, 200),
    facebook: url(b.facebook), instagram: url(b.instagram), tripadvisor: url(b.tripadvisor),
  };
  if (!business.name) errors.push('The business needs a name.');
  if (!business.phone) errors.push('The business needs a phone number.');
  if (!EMAIL.test(business.email)) errors.push('Enter a valid business email.');

  const k = input?.booking || {};
  const closed = [...new Set(list(k.closedDates, 800, 10))].sort();
  if (closed.some((d) => !validDate(d))) errors.push('A closed date is not valid.');
  const booking = {
    toursPerDay: number(k.toursPerDay, 'Tours per day', { min: 1, max: 50, whole: true }),
    minNoticeHours: number(k.minNoticeHours, 'Minimum notice', { max: 720 }),
    maxDaysAhead: number(k.maxDaysAhead, 'Days ahead', { min: 1, max: 730, whole: true }),
    closedDates: closed, terms: str(k.terms, 600),
  };
  const codes = new Set();
  const partners = (Array.isArray(input?.partners) ? input.partners : []).slice(0, 300).map((p, i) => {
    const name = str(p?.name, 100), c = code(p?.code), label = name || `Partner ${i + 1}`;
    if (!name) errors.push(`Partner ${i + 1} needs a name.`);
    if (!CODE.test(c)) errors.push(`${label}: the partner code must be 2 to 20 letters, numbers or dashes, like ICD01.`);
    else if (codes.has(c)) errors.push(`Two partners use the code ${c}. Each partner needs its own code.`);
    codes.add(c);
    const kind = p?.kind === "flat" ? "flat" : "percent";
    return {
      code: c, name, kind, amount: number(p?.amount, `${label}: commission`, { max: kind === "percent" ? 100 : 100000 }),
      contact: str(p?.contact, 200), active: p?.active !== false,
    };
  });
  return { errors: [...new Set(errors)], settings: { rev: (current.rev || 0) + 1, business, booking, tours, partners } };
}

module.exports = { validateSettings, validDate, str, code, commissionFor, TIME, EMAIL, AIRPORTS };
