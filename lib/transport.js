// The Private Transportation page, and the part of the home page that leads to it.
const { esc, json, usd, icon, wa, publicTour, priceTable, layout, Pricing } = require('./layout');

const RIDE_ICONS = { arrival: 'landing', departure: 'takeoff', return: 'loop', other: 'car' };
const POINTS = [
  ['sign', 'Greeted by name', 'Your driver meets you at the airport, or at your door, with your name on a sign.'],
  ['people', 'Only your group', 'The car is yours. No shared shuttle, and no waiting for other passengers.'],
  ['car', 'Clean and comfortable', 'A fresh, comfortable car or minivan to suit your group and your bags.'],
  ['seat', 'Ready for little ones', 'Tell us when you book, and we bring the child seats you need.'],
];
const STEPS = [
  ['Tell us your plans', 'Choose your ride and give us your flight, where you are staying, your bags and any child seats.'],
  ['We confirm with you', 'We check everything and confirm it with you personally. Nothing is charged online.'],
  ['Look for your name', 'Your driver is waiting with your name on a sign.'],
  ['Straight to your door', 'Sit back and enjoy the view. We take you right to where you are going.'],
];
const rides = (config) => config.tours.filter((t) => t.active && t.type === 'transfer');
const ask = (b) => wa(b, 'Hello DG Tours, I would like a price for private transportation. From: … To: … Date: … Number of people: …');

function transport(config) {
  const b = config.business, list = rides(config);
  return layout(config, {
    title: `Private transportation in Dominica | ${b.name}`,
    description: 'Private airport rides in Dominica with a driver who meets you by name. Douglas-Charles and Canefield airports, for your group only.',
    script: `<script src="/js/pricing.js"></script><script>window.TOURS=${json(list.map(publicTour))}</script>`,
    body: `<section class="hero mid"><img src="/images/scotts-head-aerial.jpg" alt="Scotts Head peninsula and the south coast of Dominica from the air" fetchpriority="high"><div class="wrap"><p class="kicker">Private transportation</p><h1>Your own driver, waiting with your name</h1><p>Private rides across Dominica, from the airport to your door and back again.</p><a class="btn" href="#rides">See rides and prices</a></div></section>
<div class="wrap"><form class="quick solo" id="quick" action="/book"><div class="findhead"><h2>Price your ride</h2><p>One price for your whole group.</p></div><div class="row"><label for="q-tour">Your ride<select id="q-tour" name="tour">${list.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
<label for="q-guests">Guests<input id="q-guests" name="guests" type="number" inputmode="numeric" min="1" max="100" value="2" required></label>
<p>Group price<output for="q-tour q-guests" id="q-total"></output></p><button class="btn">Book this ride</button></div></form></div>

<section class="band"><div class="wrap duo"><div class="collage"><img src="/images/van.jpg" alt="DG Tours minivan" loading="lazy" width="800" height="1000"><img src="/images/driver-with-guest.jpg" alt="Driver greeting a guest beside the van" loading="lazy" width="600" height="600"></div>
<div><h2>Looked after from the moment you land</h2><ul class="care">${POINTS.map(([i, h, p]) => `<li>${icon(i)}<div><h3>${h}</h3><p>${p}</p></div></li>`).join('')}</ul></div></div></section>

<section class="band soft" id="rides"><div class="wrap"><div class="title"><h2>Choose your ride</h2><p>Prices are for the whole group, not per person.</p></div><div class="rides">${list.map((t) => `<article class="ridecard">${icon(RIDE_ICONS[t.ride] || 'car')}<h3>${esc(t.name)}</h3><p>${esc(t.summary)}</p>${priceTable(t)}<a class="btn" href="/book?tour=${esc(t.id)}" aria-label="Book ${esc(t.name)}">Book this ride</a></article>`).join('')}</div></div></section>

<section class="dark band"><div class="wrap"><div class="title"><h2>How your ride works</h2></div><ol class="steps">${STEPS.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join('')}</ol></div></section>

<section class="band"><div class="wrap custom"><div><h2>Going somewhere else?</h2><p>Changing hotels, catching the ferry or heading out for the evening? Tell us where and when, and we will send you a price.</p></div><p class="acts">${b.whatsapp ? `<a class="btn" href="${esc(ask(b))}">${icon('chat')}Ask on WhatsApp</a>` : ''}<a class="call" href="tel:${esc(b.phone.replace(/[^\d+]/g, ''))}">${icon('phone')}<span>Or call us<b>${esc(b.phone)}</b></span></a></p></div></section>`,
  });
}

// Shown on the home page
function transportTeaser(config) {
  const list = rides(config);
  if (!list.length) return '';
  const from = Math.min(...list.map((t) => Pricing.lines(t)[0].total));
  return `<section class="band" id="transportation"><div class="wrap duo"><div class="collage"><img src="/images/van.jpg" alt="DG Tours minivan" loading="lazy" width="800" height="1000"><img src="/images/driver-with-guest.jpg" alt="Driver greeting a guest beside the van" loading="lazy" width="600" height="600"></div>
<div><span class="tag">Private transportation</span><h2>Your own driver, waiting with your name</h2><p>Private rides between the airport and your door, in a clean, comfortable car or minivan that you share with nobody else.</p>
<ul class="care">${POINTS.slice(0, 2).map(([i, h, p]) => `<li>${icon(i)}<div><h3>${h}</h3><p>${p}</p></div></li>`).join('')}</ul>
<p class="acts"><a class="btn" href="/transportation">See rides and prices</a><span class="fromprice">Airport rides from <b>${usd(from)}</b> per group</span></p></div></div></section>`;
}

module.exports = { transport, transportTeaser, hasRides: (config) => rides(config).length > 0 };
