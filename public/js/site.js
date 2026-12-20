{
  const menu = document.getElementById('menu'), nav = document.getElementById('nav');
  const toggle = (open) => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
  menu.addEventListener('click', () => toggle(!nav.classList.contains('open')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) toggle(false); });
  // Escape or a tap outside closes the menu.
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { toggle(false); menu.focus(); } });
  document.addEventListener('click', (e) => { if (nav.classList.contains('open') && !e.target.closest('#nav,#menu')) toggle(false); });

  // Price for the chosen tour and group on the home page
  if (document.getElementById('quick')) {
    const [pick, guests, out] = ['q-tour', 'q-guests', 'q-total'].map((id) => document.getElementById(id));
    const show = () => {
      const t = TOURS.find((x) => x.id === pick.value), n = Number(guests.value);
      guests.max = t.maxGuests;
      const ok = Number.isInteger(n) && n > 0 && n <= t.maxGuests;
      const note = document.createElement('small');
      note.textContent = ok ? ' for the group' : `1 to ${t.maxGuests} guests`;
      out.replaceChildren(ok ? 'US' + Pricing.money(Pricing.total(t, n)) : '', note);
    };
    document.getElementById('quick').addEventListener('input', show);
    show();
  }

  // Choosing a tour shows its stops on the map
  const map = document.querySelector('.map');
  if (map) {
    const buttons = [...document.querySelectorAll('.pick button')];
    const show = (chosen) => {
      for (const b of buttons) b.setAttribute('aria-pressed', b === chosen);
      map.classList.toggle('on', Boolean(chosen));
      for (const pin of map.querySelectorAll('.pin')) pin.classList.toggle('hit', Boolean(chosen) && pin.dataset.tours.split(' ').includes(chosen.dataset.id));
    };
    for (const b of buttons) b.addEventListener('click', () => show(b));
    show(buttons[0]);
  }
}
