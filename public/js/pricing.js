// Group pricing, used by the server, the website and the admin page.
// tour.prices: [{ guests: 3, total: 320 }] means $320 for up to 3 guests.
// Above the last step, each extra guest adds tour.extraPerson.
(function (root, api) {
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Pricing = api;
})(typeof self !== 'undefined' ? self : this, (function () {
  const steps = (tour) => [...tour.prices].sort((a, b) => a.guests - b.guests);
  function total(tour, guests) {
    const list = steps(tour);
    const step = list.find((s) => guests <= s.guests);
    if (step) return step.total;
    const last = list[list.length - 1];
    return Math.round((last.total + (guests - last.guests) * tour.extraPerson) * 100) / 100;
  }
  const money = (n) => '$' + (Number.isInteger(n) ? n : n.toFixed(2)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  // Short description of each price line, for cards and tour pages.
  function lines(tour) {
    const list = steps(tour);
    const out = list.map((s, i) => {
      const from = i ? list[i - 1].guests + 1 : 1;
      return { label: s.guests === 1 ? '1 person' : from === s.guests ? `${s.guests} people` : `Up to ${s.guests} people`, total: s.total };
    });
    const last = list[list.length - 1].guests;
    if (tour.maxGuests > last) out.push({ label: 'Each extra person', total: tour.extraPerson, extra: true });
    return out;
  }
  return { total, money, lines };
})());
