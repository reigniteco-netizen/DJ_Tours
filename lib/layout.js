// Shared page frame (header, menu, footer) and small helpers.
const Pricing = require('../public/js/pricing');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const usd = (n) => 'US' + Pricing.money(n);
const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const tel = (p) => 'tel:' + p.replace(/[^\d+]/g, '');
const wa = (b, text) => `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(text)}`;

const ICONS = {
  phone: '<path d="M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
  mail: '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>',
  pin: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5.500a3 3 0 0 1 0 5M18 14.500c2 .8 3 2.600 3 5.500"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  falls: '<path d="M3 4h5v5M21 4h-5v5M8 4v12M12 4v12M16 4v12M3 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  boat: '<path d="M3 13h18l-3 5H6zM12 13V4l6 6h-6M3 21h18"/>',
  hike: '<path d="M2 20L9 7l4 7 3-5 6 11zM9 7V3l3 1.500L9 6"/>',
  reef: '<path d="M3 12c3-5 10-6 14-1l4-3v8l-4-3c-4 5-11 4-14-1z"/><circle cx="8" cy="11" r=".6"/>',
  calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
  car: '<path d="M3 16v-4l2.500-6h13L21 12v4zM3 12h18M5 16v3h3v-3M16 16v3h3v-3M7 14h1M16 14h1"/>',
  sign: '<path d="M3 4h18v10H3zM12 14v7M7 8h10M9 11h6"/>',
  seat: '<path d="M8 3h5l1 9h4a2 2 0 0 1 2 2v3H9a3 3 0 0 1-3-2.500zM9 21h9M13.500 8H10"/>',
  landing: '<path d="M3 21h18M3 8l1 5 15 4c1.500.3 2.200-1.600.8-2.300L15 12.500 11 5 9 4.500l1.500 6.500L6 9.800 4.800 7.600z"/>',
  takeoff: '<path d="M3 21h18M2.500 12l3.500 4L20.500 10c1.400-.7.700-2.700-.8-2.400L15 9 8.500 4.500l-2 .8L10 11l-4 1.600-2-1.200z"/>',
  loop: '<path d="M4 9h14l-4-4M20 15H6l4 4"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const publicTour = (t) => ({ id: t.id, name: t.name, type: t.type, ride: t.type === 'transfer' ? t.ride || 'other' : '', prices: t.prices, extraPerson: t.extraPerson, maxGuests: t.maxGuests, startTimes: t.startTimes });
const meta = (t) => `<ul class="meta">${[t.durationHours && `${t.durationHours} hours`, t.level, t.sitePassIncluded && 'Site pass included'].filter(Boolean).map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`;
const priceTable = (t) => `<table class="prices"><tbody>${Pricing.lines(t).map((l) => `<tr><th scope="row">${l.label}</th><td>${l.extra ? '+' : ''}${usd(l.total)}</td></tr>`).join('')}</tbody></table>`;

function layout(config, { title, description, body, script = '', noindex }) {
  const b = config.business;
  const links = [['Tours', '/#tours'], ['Where we go', '/#map'], ['Cruise visitors', '/#cruise'], ...(config.tours.some((t) => t.active && t.type === 'transfer') ? [['Transportation', '/transportation']] : []), ['About', '/#about'], ['Contact', '#contact']];
  const menu = links.map(([label, href]) => `<a href="${href}">${label}</a>`).join('');
  const social = [['Facebook', b.facebook], ['Instagram', b.instagram], ['Tripadvisor', b.tripadvisor]].filter(([, url]) => url);
  const logo = `<img src="/images/logo.png" alt="${esc(b.name)} home" width="328" height="155">`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta name="theme-color" content="#1c2420"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Urbanist:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="/css/site.css"></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="bar"><a class="logo" href="/">${logo}</a>
<nav id="nav">${menu}<a class="navcall" href="${esc(tel(b.phone))}">Call ${esc(b.phone)}</a></nav>
<div class="tools"><a class="pill" href="/book"><span class="long">Book a tour</span><span class="short">Book now</span></a><a class="round" href="${esc(tel(b.phone))}" aria-label="Call us on ${esc(b.phone)}">${icon('phone')}</a><button id="menu" type="button" aria-label="Menu" aria-expanded="false" aria-controls="nav"><span class="lines" aria-hidden="true"></span></button></div></div></header>
<main id="main">${body}</main>
<footer id="contact"><div class="wrap"><div class="calls">
${b.whatsapp ? `<a href="${esc(wa(b, 'Hello DG Tours, I would like to ask about a tour.'))}">${icon('chat')}<span>Have a question?<b>WhatsApp us</b></span></a>` : ''}
<a class="orange" href="/book">${icon('calendar')}<span>Know your date?<b>Book a tour</b></span></a></div>
<div class="foot"><div><a class="footlogo" href="/">${logo}</a><p>Private tours and transportation in Dominica, with a local guide.</p><p class="social">${social.map(([name, url]) => `<a href="${esc(url)}">${name}</a>`).join('')}</p></div>
<div><h2>Pages</h2><p class="stack">${menu}</p></div>
<address><h2>Contact</h2><p class="stack">${[b.phone, b.phone2].filter(Boolean).map((p) => `<a href="${esc(tel(p))}">${esc(p)}</a>`).join('')}<a href="mailto:${esc(b.email)}">${esc(b.email)}</a><span>${esc(b.address)}</span></p></address></div></div>
<p class="copy">© ${new Date().getFullYear()} ${esc(b.name)} Dominica</p></footer>
${script}<script src="/js/site.js"></script></body></html>`;
}

module.exports = { esc, json, usd, clock, icon, wa, publicTour, meta, priceTable, layout, Pricing };
