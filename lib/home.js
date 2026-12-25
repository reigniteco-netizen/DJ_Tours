// The home page.
const { esc, json, usd, icon, publicTour, layout, Pricing } = require('./layout');
const { map, outline } = require('./island');
const { transportTeaser } = require('./transport');

const KINDS = [
  ['falls', 'Waterfalls', 'Swim below rainforest falls such as Emerald Pool and Trafalgar.'],
  ['boat', 'River and boat', 'Glide up the Indian River, or float down another on a tube.'],
  ['hike', 'Hiking', 'From an easy walk at Cabrits to a full day at Boiling Lake.'],
  ['reef', 'Reef and beach', 'Snorkel at Champagne Reef and rest on Batibou Beach.'],
];
const PLACES = [['Indian River', '/images/indian-river.jpg', 'Boat under overhanging trees on the Indian River'], ['Trafalgar Falls', '/images/trafalgar-falls.jpg', 'Twin waterfalls on a green mountainside'], ['Scotts Head', '/images/scotts-head-aerial.jpg', 'Scotts Head peninsula from the air']];
const FAQ = [
  ['How does booking work?', 'Choose a tour and date and send your request. We check it and confirm with you. Nothing is charged online.'],
  ['Can I cancel?', 'Yes. Cancelling is free up to 24 hours before the start.'],
  ['What if the weather is bad?', 'If we have to call off the tour, you choose another date or get a full refund.'],
  ['Where do you pick up?', 'Portsmouth, the Roseau cruise berth, the airports, or where you are staying.'],
  ['Can we change the stops?', 'Yes. Write what you would like to see in the booking notes and we will plan it with you.'],
  ['Is it suitable for everyone?', 'Most tours need moderate fitness, and they are not wheelchair accessible. Infant seats are available.'],
];

const title = (tag, heading) => `<div class="title"><span class="tag">${tag}</span><h2>${heading}</h2></div>`;

function card(t) {
  const first = Pricing.lines(t)[0];
  return `<article class="card"><a class="pic" href="/tours/${esc(t.id)}" tabindex="-1" aria-hidden="true">${t.image ? `<img src="${esc(t.image)}" alt="" loading="lazy" width="600" height="450">` : ''}</a>
${t.level ? `<span class="flag">${esc(t.level)}</span>` : ''}<div class="body"><h3><a href="/tours/${esc(t.id)}">${esc(t.name)}</a></h3>
${t.stops.length ? `<p class="where">${icon('pin')}${esc(t.stops.join(', '))}</p>` : ''}<p class="from"><strong>${usd(first.total)}</strong> ${first.label.toLowerCase()}</p>
<p class="facts">${t.durationHours ? `<span>${icon('clock')}${t.durationHours} hours</span>` : ''}<span>${icon('people')}Up to ${t.maxGuests}</span><a href="/tours/${esc(t.id)}" aria-label="View ${esc(t.name)}">View tour</a></p></div></article>`;
}

function home(config) {
  const b = config.business;
  const live = config.tours.filter((t) => t.active);
  const tours = live.filter((t) => t.type === 'tour');
  const guide = esc(b.guide || b.name);
  const stops = new Set(tours.flatMap((t) => t.stops.map((s) => s.toLowerCase())));
  const visiting = (place) => tours.filter((t) => t.stops.some((s) => s.toLowerCase() === place.toLowerCase()));
  const places = PLACES.map((p) => [...p, visiting(p[0])]).filter((p) => p[3].length);

  return layout(config, {
    title: `${b.name} | Private tours of Dominica with a local guide`,
    description: 'Private day tours of Dominica: waterfalls, Indian River, Boiling Lake, Champagne Reef and more. Priced for your group, with pickup on the island.',
    script: tours.length ? `<script src="/js/pricing.js"></script><script>window.TOURS=${json(tours.map(publicTour))}</script>` : '',
    body: `<section class="hero home"><img src="/images/lake-mist.webp" alt="Mist over a mountain lake and rainforest in Dominica" width="1440" height="810" fetchpriority="high"><div class="wrap">
<h1 class="display"><span class="l1">Discover</span><span class="shot" aria-hidden="true"><img src="/images/scotts-head-ridge.jpg" alt="" width="600" height="750" fetchpriority="high"></span><span class="l2">Dominica</span></h1>
<p class="lede">Private tours of the Nature Island with ${guide}, a local guide. Only your group, at your own pace.</p></div>
<div class="wrap herocards"><div class="spot"><a href="#about"><img src="/images/guide-with-guests.jpg" alt="" width="600" height="375"><span class="place"><b>Portsmouth, Dominica</b><span>Meet your guide</span></span><span class="go" aria-hidden="true">${icon('arrow')}</span></a>
<dl><div><dt>private tours</dt><dd>${tours.length}</dd></div><div><dt>places to stop</dt><dd>${stops.size}</dd></div></dl></div>
${tours.length ? `<form class="quick" id="quick" action="/book"><div class="findhead"><h2>Book your tour</h2><p>Pick a tour and group size to see your price. Nothing is charged online.</p></div><div class="row"><label for="q-tour">Tour<select id="q-tour" name="tour">${tours.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
<label for="q-guests">Guests<input id="q-guests" name="guests" type="number" inputmode="numeric" min="1" max="100" value="3" required></label>
<p>Group price<output for="q-tour q-guests" id="q-total"></output></p><button class="btn">Book now</button></div></form>` : ''}</div></section>

<section class="explore">${outline()}<div class="wrap duo"><div><span class="tag">Explore</span><h2>A whole island in one good day</h2><p>Dominica is small, green and steep. Tell us what you enjoy and we will put together the right stops, then pick you up and bring you back.</p>
<p class="point">${icon('check')}<span><b>Only your group</b>You never share the tour with strangers.</span></p><p class="point">${icon('check')}<span><b>One price for the group</b>The more of you there are, the less each person pays.</span></p>
<p class="acts"><a class="btn" href="#tours">Pick a tour</a><a class="call" href="tel:${esc(b.phone.replace(/[^\d+]/g, ''))}">${icon('phone')}<span>Call ${guide.split(' ')[0]}<b>${esc(b.phone)}</b></span></a></p></div>
<div class="kinds">${KINDS.map(([i, name, text]) => `<div>${icon(i)}<h3>${name}</h3><p>${text}</p></div>`).join('')}</div></div></section>

<section class="band about" id="about"><div class="wrap duo"><div class="frame"><img src="/images/guide-with-guests.jpg" alt="A DG Tours guide with a boat full of guests" loading="lazy" width="800" height="1000"></div><div><span class="tag">Your guide</span><h2>You arrive as a visitor and leave as a friend</h2><p>${guide} is a full-time professional guide based in Portsmouth. Tours are in English or French.</p>
<blockquote>“He knows the best parts of the island.”<cite>Cary C, Tripadvisor</cite></blockquote>${b.tripadvisor ? `<a class="btn" href="${esc(b.tripadvisor)}">Read reviews on Tripadvisor</a>` : ''}</div></div></section>
<div class="wrap statswrap"><dl class="stats">${[['hike', tours.length, 'tours to choose from'], ['pin', stops.size, 'places to stop'], ['people', 'About 10', 'years of guiding'], ['calendar', '24 hours', 'notice to cancel free']].map(([i, n, label]) => `<div><dt>${label}</dt><dd>${icon(i)}${n}</dd></div>`).join('')}</dl></div>

<section class="band" id="tours"><div class="wide">${title('Our tours', 'Pick a day out in Dominica')}<div class="cards">${tours.map(card).join('')}</div></div></section>

<section class="band soft" id="map"><div class="wrap duo"><div><span class="tag">Where we go</span><h2>Find your tour on the map</h2><p>Choose a tour to see its stops.</p><div class="pick">${tours.map((t) => `<button type="button" data-id="${esc(t.id)}" aria-pressed="false">${esc(t.name)}</button>`).join('')}</div><p class="small">Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Elevation: U.S. Geological Survey.</p></div>
<div class="mapbox">${map(tours, esc)}</div></div></section>

<section class="strip" id="cruise"><img src="/images/coast-aerial.jpg" alt="" loading="lazy" width="1600" height="900"><div class="wrap"><div><h2>Arriving by cruise ship?</h2><p>We can pick you up at the Roseau cruise berth. Tell us your ship, and we will plan around the time you need to be back on board.</p></div><a class="btn" href="/book">Book your port day</a></div></section>

${transportTeaser(config)}

${places.length ? `<section class="band" id="places"><div class="wrap">${title('Favourite places', 'Worth the trip on their own')}<div class="places">${places.map(([name, src, alt, list]) => `<a href="/tours/${esc(list[0].id)}"><img src="${src}" alt="${alt}" loading="lazy" width="600" height="420"><b>${name}</b><span>On ${list.length} ${list.length === 1 ? 'tour' : 'tours'}</span></a>`).join('')}</div></div></section>` : ''}

<section class="band faqs" id="faq"><div class="wrap">${title('Good to know', 'Before you book')}<div class="faq">${FAQ.map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('')}</div></div></section>`,
  });
}

module.exports = { home, card };
