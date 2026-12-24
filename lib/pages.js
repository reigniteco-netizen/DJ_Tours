// Tour pages and the booking page, built from the settings so admin changes show straight away.
const { esc, json, clock, icon, publicTour, meta, priceTable, layout } = require('./layout');
const { home } = require('./home');
const { AIRPORTS } = require('./config');
const { transport, hasRides } = require('./transport');

const banner = (heading, img = '', text = '', cls = '') => `<section class="hero low${cls}">${img}<div class="wrap"><h1>${heading}</h1>${text}</div></section>`;

function tour(config, t) {
  const list = (title, items) => (items.length ? `<h2>${title}</h2><ul class="ticks">${items.map((s) => `<li>${icon('check')}${esc(s)}</li>`).join('')}</ul>` : '');
  return layout(config, {
    title: `${t.name} | ${config.business.name} Dominica`,
    description: t.summary || t.stops.join(', '),
    body: `${banner(esc(t.name), t.image ? `<img src="${esc(t.image)}" alt="${esc(t.imageAlt)}" fetchpriority="high">` : '')}
<section class="band"><div class="wrap detail"><div><p class="lead">${esc(t.summary)}</p>${meta(t)}${list('Stops', t.stops)}${list('What to bring', t.bring)}<h2>Pickup</h2><p>Portsmouth, the Roseau cruise berth, the airports, or where you are staying.</p></div>
<aside class="panel"><h2>Price for your group</h2>${priceTable(t)}<p>${t.startTimes.length > 1 ? 'Starts at' : 'Start time'} ${t.startTimes.map(clock).join(' or ')}. Up to ${t.maxGuests} guests.</p><a class="btn" href="/book?tour=${esc(t.id)}">Book this tour</a><p class="small">Free cancellation up to 24 hours before.</p></aside></div></section>`,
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
  if (!live.length) return layout(config, { ...page, body: banner('Book a tour', KAYAKS, '<p>Online booking is closed right now. Please call or WhatsApp us.</p>', ' sea') });
  return layout(config, {
    ...page,
    script: `<script src="/js/pricing.js"></script><script>window.TOURS=${json(live.map(publicTour))}</script><script src="/js/book.js"></script>`,
    body: named`${banner('Book a tour', KAYAKS, '<p>Send a request and we will confirm it with you. Nothing is charged online.</p>', ' sea')}<section class="band"><div class="wrap booking">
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

const KAYAKS = '<img src="/images/kayaks-scotts-head.webp" alt="Two kayakers paddling towards the rocky headland at Scotts Head" width="2000" height="1220" fetchpriority="high">';
const notFound = (config) => layout(config, { title: 'Page not found', description: 'This page or tour is no longer here.', noindex: true, body: banner('Page not found', '', '<p>This page or tour is no longer here.</p><a class="btn" href="/#tours">See all tours</a>') });

module.exports = { home, transport, hasRides, tour, book, notFound };
