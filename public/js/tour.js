// Tour page: live price, the phone booking bar and the photo viewer.
{
  const $ = (id) => document.getElementById(id);
  const guests = $('guests'), max = TOUR.maxGuests;
  const show = () => {
    const n = Number(guests.value), ok = Number.isInteger(n) && n >= 1 && n <= max;
    for (const b of document.querySelectorAll('[data-step]')) b.disabled = ok && (n + Number(b.dataset.step) < 1 || n + Number(b.dataset.step) > max);
    if (!ok) { $('tourtotal').textContent = '–'; $('each').textContent = `Choose 1 to ${max} guests`; return; }
    const total = Pricing.total(TOUR, n), price = 'US' + Pricing.money(total);
    $('tourtotal').textContent = $('bartotal').textContent = price;
    $('barguests').textContent = n + (n === 1 ? ' guest' : ' guests');
    $('each').textContent = n === 1 ? 'for 1 guest' : `for ${n} guests, about US$${Math.round(total / n)} each`;
  };
  guests.addEventListener('input', show);
  for (const b of document.querySelectorAll('[data-step]')) b.addEventListener('click', () => { guests.value = Math.min(max, Math.max(1, (Math.trunc(Number(guests.value)) || 0) + Number(b.dataset.step))); show(); });
  show();

  // The bar shows on phones and tablets while neither the price panel nor the footer is in view.
  const small = matchMedia('(max-width:1000px)'), seen = new Set();
  const bar = () => { $('bookbar').hidden = !small.matches || seen.size > 0 || scrollY < 200; };
  const watch = new IntersectionObserver((list) => { for (const e of list) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); bar(); });
  for (const n of [$('price'), document.querySelector('footer')]) watch.observe(n);
  addEventListener('scroll', bar, { passive: true });
  small.addEventListener('change', bar);

  const viewer = $('viewer');
  if (viewer) {
    const photos = JSON.parse($('photos').textContent), img = viewer.querySelector('img');
    let at = 0;
    const open = (n) => {
      at = (n + photos.length) % photos.length;
      img.src = photos[at].url; img.alt = photos[at].alt;
      $('viewnote').textContent = photos.length > 1 ? `${at + 1} of ${photos.length}. ${photos[at].alt}` : photos[at].alt;
      if (!viewer.open) viewer.showModal();
    };
    for (const b of viewer.querySelectorAll('[data-go]')) { b.hidden = photos.length < 2; b.addEventListener('click', () => open(at + Number(b.dataset.go))); }
    for (const a of document.querySelectorAll('[data-shot]')) a.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(Number(a.dataset.shot)); });
    viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
    viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
    viewer.addEventListener('keydown', (e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by && photos.length > 1) { e.preventDefault(); open(at + by); } });
  }
}
