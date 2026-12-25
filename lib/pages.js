// Tour pages and the booking page, built from the settings so admin changes show straight away.
const { esc, json, usd, clock, icon, wa, publicTour, priceTable, layout, Pricing } = require('./layout');
const { home, card } = require('./home');
const { map, hasPins } = require('./island');
const { AIRPORTS } = require('./config');
const { transport, hasRides } = require('./transport');

const banner = (heading, img = '', text = '', cls = '') => `<section class="hero low${cls}">${img}<div class="wrap"><h1>${heading}</h1>${text}</div></section>`;

// Photos of a stop, used on a tour's page until the admin adds photos to that tour.
const STOP_PHOTOS = {
  'indian river': [['/images/indian-river.jpg', 'Boat under overhanging trees on the Indian River']],
  'trafalgar falls': [['/images/trafalgar-falls.jpg', 'Twin waterfalls on a green mountainside']],
  'scotts head': [['/images/scotts-head-ridge.jpg', 'Path along the ridge at Scotts Head, with the sea on both sides'], ['/images/kayaks-scotts-head.webp', 'Two kayakers paddling towards the rocky headland at Scotts Head'], ['/images/scotts-head-aerial.jpg', 'Scotts Head peninsula from the air']],
};
function photosOf(t) {
  const more = t.gallery?.length ? t.gallery : t.stops.flatMap((s) => STOP_PHOTOS[s.toLowerCase()] || []).map(([url, alt]) => ({ url, alt }));
  const all = [...(t.image ? [{ url: t.image, alt: t.imageAlt }] : []), ...more];
  return all.filter((x, n) => all.findIndex((y) => y.url === x.url) === n);
}

function tour(config, t) {
  const b = config.business, photos = photosOf(t);
  const start = Math.min(2, t.maxGuests);
  const shot = (x, n) => `<a href="${esc(x.url)}" data-shot="${n}"${n ? '' : ' class="main"'}><img src="${esc(x.url)}" alt="${esc(x.alt || `${t.name}, photo ${n + 1}`)}"${n ? ' loading="lazy"' : ' fetchpriority="high"'}></a>`;
  const facts = [t.durationHours && ['clock', `${t.durationHours} ${t.durationHours === 1 ? 'hour' : 'hours'}`], t.level && ['hike', t.level], ['people', `Up to ${t.maxGuests} guests`], t.sitePassIncluded && ['check', 'Site pass included']].filter(Boolean);
  const others = config.tours.filter((x) => x.active && x.type === 'tour' && x.id !== t.id).slice(0, 4);
  const pins = hasPins(t);
  return layout(config, {
    title: `${t.name} | ${b.name} Dominica`,
    description: t.summary || t.stops.join(', '),
    script: `<script src="/js/pricing.js"></script><script>window.TOUR=${json(publicTour(t))}</script><script src="/js/tour.js"></script>`,
    body: `<section class="hero tourhero${photos.length ? '' : ' plain'}"><div class="wrap"><div><a class="back" href="/#tours">All tours</a><h1>${esc(t.name)}</h1><p>${esc(t.summary)}</p>
<ul class="glance">${facts.map(([i, text]) => `<li>${icon(i)}${esc(text)}</li>`).join('')}</ul></div>
${photos.length ? `<div class="shots">${photos.slice(0, 4).map(shot).join('')}${photos.length > 4 ? `<p>${photos.length} photos</p>` : ''}</div>` : ''}</div></section>
<section class="band tourbody"><div class="wrap detail"><div>
${t.stops.length ? `<h2>Where you will go</h2><div class="going${pins ? '' : ' nomap'}"><ul>${t.stops.map((s) => `<li>${icon('pin')}${esc(s)}</li>`).join('')}</ul>${pins ? `<div class="mapbox">${map([t], esc)}</div>` : ''}</div>` : ''}
${t.bring.length ? `<h2>What to bring</h2><ul class="ticks">${t.bring.map((s) => `<li>${icon('check')}${esc(s)}</li>`).join('')}</ul>` : ''}
<h2>Good to know</h2><dl class="know"><div><dt>Pickup</dt><dd>Portsmouth, the Roseau cruise berth, the airports, or where you are staying.</dd></div>
<div><dt>Your group only</dt><dd>You never share the tour with strangers, and we can change the stops to suit you.</dd></div>
<div><dt>Weather</dt><dd>If we have to call off the tour, you choose another date or get a full refund.</dd></div>
<div><dt>Cancelling</dt><dd>Free up to 24 hours before the start.</dd></div></dl>
${pins ? '<p class="small credit">Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Elevation: U.S. Geological Survey.</p>' : ''}</div>
<aside class="panel" id="price"><h2>Your price</h2><form id="tourform" action="/book"><input type="hidden" name="tour" value="${esc(t.id)}">
<label for="guests">How many guests?</label><div class="count"><button type="button" data-step="-1" aria-label="One guest fewer">−</button><input id="guests" name="guests" type="number" inputmode="numeric" min="1" max="${t.maxGuests}" value="${start}" required><button type="button" data-step="1" aria-label="One guest more">+</button></div>
<p class="total"><output for="guests" id="tourtotal">${usd(Pricing.total(t, start))}</output><span id="each">for your group</span></p>
<button class="btn">Book now</button></form>
<p class="small">Nothing is charged online. We confirm your date first.</p>
<h3>Group prices</h3>${priceTable(t)}<p class="times">${icon('clock')}<span>${t.startTimes.length > 1 ? 'Starts at' : 'Start time'} ${t.startTimes.map(clock).join(' or ')}</span></p>
${b.whatsapp ? `<a class="ask" href="${esc(wa(b, `Hello DG Tours, I have a question about ${t.name}.`))}">${icon('chat')}Ask about this tour</a>` : ''}</aside></div></section>
${others.length ? `<section class="band soft"><div class="wide"><div class="title"><h2>More days out in Dominica</h2></div><div class="cards">${others.map(card).join('')}</div></div></section>` : ''}
<div class="bookbar" id="bookbar" hidden><p><b id="bartotal">${usd(Pricing.total(t, start))}</b><span id="barguests">${start} ${start === 1 ? 'guest' : 'guests'}</span></p><button class="btn" form="tourform">Book now</button></div>
${photos.length ? '<dialog class="viewer" id="viewer" aria-label="Tour photos"><img alt=""><p id="viewnote" aria-live="polite"></p><div><button type="button" data-go="-1">Previous</button><button type="button" data-go="1">Next</button><button type="button" data-close>Close</button></div></dialog>' : ''}
<script type="application/json" id="photos">${json(photos.map((x) => ({ url: x.url, alt: x.alt || t.name })))}</script>`,
  });
}

// A place menu with its "other address" box.
const PLACES = ['Roseau cruise berth', 'Portsmouth, Bay Street'];
const placeField = (id, airports) => `<div id="${id}row"><label for="${id}"><span id="${id}label"></span><select id="${id}"><option value="">Choose a place</option>${[...PLACES, ...(airports ? AIRPORTS : [])].map((p) => `<option>${p}</option>`).join('')}<option value="stay">Hotel, guest house or other address</option></select></label>
<label for="${id}address" id="${id}addressrow" hidden>Name or address<input id="${id}address" maxlength="180" autocomplete="off"></label></div>`;

// Gives each form field a name matching its id.
const named = (parts, ...values) => String.raw(parts, ...values).replace(/<(input|select|textarea)([^>]*?) id="([^"]+)"/g, '<$1$2 id="$3" name="$3"');

function book(config, selected, guests) {
  const live = config.tours.filter((t) => t.active);
  const group = (type, label) => {
    const items = live.filter((t) => t.type === type);
    return items.length ? `<optgroup label="${label}">${items.map((t) => `<option value="${esc(t.id)}"${t.id === selected ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup>` : '';
  };
  const count = Number.isInteger(guests) && guests > 0 && guests <= 100 ? guests : 2;
  const page = { title: `Book a tour | ${config.business.name}`, description: 'Choose your tour, date and group size and send a booking request to DG Tours.', noindex: true };
  if (!live.length) return layout(config, { ...page, body: banner('Book a tour', TRAIL, '<p>Online booking is closed right now. Please call or WhatsApp us.</p>', ' trail') });
  return layout(config, {
    ...page,
    script: `<script src="/js/pricing.js"></script><script>window.TOURS=${json(live.map(publicTour))}</script><script src="/js/book.js"></script>`,
    body: named`${banner('Book a tour', TRAIL, '<p>Send a request and we will confirm it with you. Nothing is charged online.</p>', ' trail')}<section class="band"><div class="wrap booking">
<form id="book" method="post" novalidate><div>
<fieldset><legend>Your trip</legend><label for="tour">Tour or ride<select id="tour">${group('tour', 'Tours')}${group('transfer', 'Private transportation')}</select></label>
<div><label for="guests">Guests</label><div class="count"><button type="button" id="less" aria-label="Fewer guests">−</button><input id="guests" type="number" inputmode="numeric" min="1" value="${count}"><button type="button" id="more" aria-label="More guests">+</button></div></div><p class="hint" id="limit"></p></fieldset>
<fieldset><legend id="datelegend">Date and time</legend><div id="cal"></div><div id="times"></div></fieldset>
<fieldset><legend id="placelegend">Pickup</legend>${placeField('place', true)}
<label for="airport" id="airportrow"><span id="airportlabel"></span><select id="airport">${AIRPORTS.map((p) => `<option>${p}</option>`).join('')}</select></label>
${placeField('drop', true)}
<div class="pair"><label for="travel"><span id="travellabel"></span><input id="travel" maxlength="120" autocomplete="off" spellcheck="false" autocapitalize="characters"></label><label for="flight" id="flightrow">Flight departure time<input id="flight" type="time"></label></div></fieldset>
<fieldset id="back"><legend>Your return to the airport</legend><div class="pair"><label for="backdate">Return date<input id="backdate" type="date"></label><label for="backtime">Pickup time<input id="backtime" type="time"></label></div>
<label for="backplace">Where should we pick you up?<select id="backplace"><option value="same">Same place we dropped you off</option><option value="stay">Somewhere else</option></select></label><label for="backaddress" id="backaddressrow" hidden>Name or address<input id="backaddress" maxlength="180" autocomplete="off"></label>
<div class="pair"><label for="backtravel">Return flight number<input id="backtravel" maxlength="120" autocomplete="off" spellcheck="false" autocapitalize="characters"></label><label for="backflight">Flight departure time<input id="backflight" type="time"></label></div></fieldset>
<fieldset id="extras"><legend>For your driver</legend><label for="sign" id="signrow">Name for your welcome sign<input id="sign" maxlength="60" autocomplete="off" placeholder="For example, The Baptiste Family…"></label>
<div class="pair"><label for="bags">Large bags<input id="bags" type="number" inputmode="numeric" min="0" max="40" placeholder="0"></label><label for="seats">Child seats needed<input id="seats" type="number" inputmode="numeric" min="0" max="10" placeholder="0"></label></div></fieldset>
<fieldset><legend>Your details</legend><label for="name">Full name<input id="name" autocomplete="name" maxlength="100"></label><label for="email">Email<input id="email" type="email" autocomplete="email" maxlength="200" spellcheck="false" autocapitalize="off"></label><label for="phone">Phone or WhatsApp, with country code<input id="phone" type="tel" autocomplete="tel" maxlength="40"></label>
<label for="notes">Anything we should know? (optional)<textarea id="notes" rows="3" maxlength="1000"></textarea></label><label class="trap" aria-hidden="true">Website<input id="website" tabindex="-1" autocomplete="off"></label>
<label class="check" for="agree"><input type="checkbox" id="agree"><span>${esc(config.booking.terms)}</span></label></fieldset></div>
<aside class="panel"><h2>Your request</h2><dl id="summary"></dl><p class="sum"><span>Total</span><strong id="total" aria-live="polite"></strong></p><p class="error" id="error" role="alert"></p><button class="btn" id="send">Send booking request</button></aside></form></div></section>`,
  });
}

const TRAIL = '<img src="/images/lake-trail-hiker.webp" alt="Hiker climbing a rainforest trail above a misty lake" width="1440" height="1795" fetchpriority="high">';
const notFound = (config) => layout(config, { title: 'Page not found', description: 'This page or tour is no longer here.', noindex: true, body: banner('Page not found', '', '<p>This page or tour is no longer here.</p><a class="btn" href="/#tours">See all tours</a>') });

module.exports = { home, transport, hasRides, tour, book, notFound };
