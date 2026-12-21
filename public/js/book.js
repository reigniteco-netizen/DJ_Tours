{
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const nice = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

  // The questions for each kind of booking. An empty label hides that question.
  const FORMS = {
    '': { what: 'Tour', legend: 'Pickup', date: 'Date and time', place: 'Where should we meet you?', travel: 'Cruise ship name (if you have one)' },
    arrival: { what: 'Ride', legend: 'Your ride', date: 'When do you land?', time: 'Landing time', airport: 'Which airport do you land at?', drop: 'Where should we take you?', travel: 'Flight number' },
    departure: { what: 'Ride', legend: 'Your ride', date: 'When should we pick you up?', time: 'Pickup time', hint: 'Not sure? Enter your best guess. We will check it against your flight.', place: 'Where should we pick you up?', airport: 'Which airport do you fly from?', travel: 'Flight number', flight: true },
    return: { what: 'Ride', legend: 'Your ride from the airport', date: 'When do you land?', time: 'Landing time', airport: 'Which airport do you land at and fly from?', drop: 'Where should we take you?', travel: 'Arrival flight number', back: true },
    other: { what: 'Ride', legend: 'Your ride', date: 'When should we pick you up?', time: 'Pickup time', place: 'Where should we pick you up?', drop: 'Where should we take you?', travel: 'Flight or cruise ship (if you have one)' },
  };
  let free = null, date = '', time = '', view = null, loading = 0, cursor = '', changed = false, sent = false;
  const tour = () => TOURS.find((t) => t.id === $('tour').value);
  const guests = () => Number($('guests').value);
  const validGuests = () => Number.isInteger(guests()) && guests() >= 1 && guests() <= tour().maxGuests;
  const total = () => (validGuests() ? Pricing.total(tour(), guests()) : null);
  const form = () => FORMS[tour().ride] || FORMS.other;
  const flies = () => Boolean(form().airport);
  const placeOf = (id) => ($(id).value === 'stay' ? $(id + 'address').value.trim() : $(id).value);
  const pickup = () => (form().place ? placeOf('place') : $('airport').value);
  const dropoff = () => (form().drop ? placeOf('drop') : flies() ? $('airport').value : '');
  const back = () => (form().back ? {
    date: $('backdate').value, time: $('backtime').value, flightTime: $('backflight').value, travel: $('backtravel').value.trim(),
    pickup: $('backplace').value === 'same' ? dropoff() : $('backaddress').value.trim(), dropoff: $('airport').value,
  } : undefined);

  function summary() {
    const way = form(), ret = back();
    const rows = [[way.what, tour().name], ['Guests', validGuests() ? guests() : '–'], ['Date', date ? nice(date) : '–'], [way.time || 'Time', time ? clock(time) : '–']];
    if (tour().ride) rows.push(['From', pickup() || '–'], ['To', dropoff() || '–']);
    if (ret) rows.push(['Return', ret.date ? nice(ret.date) + (ret.time ? ', ' + clock(ret.time) : '') : '–']);
    $('summary').replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
    $('total').textContent = total() === null ? '–' : 'US' + Pricing.money(total());
    $('limit').textContent = `Up to ${tour().maxGuests} guests. For a bigger group, please contact us.`;
  }

  function calendar(focus) {
    if (!free) return $('cal').replaceChildren(el('p', { textContent: 'Loading dates…' }));
    const { y, m } = view, key = iso(y, m, 1).slice(0, 7);
    const step = (by) => { const d = new Date(y, m + by, 1); view = { y: d.getFullYear(), m: d.getMonth() }; calendar(); };
    const month = el('div', { className: 'month' },
      el('button', { type: 'button', textContent: '‹', ariaLabel: 'Previous month', disabled: key <= free.from.slice(0, 7), onclick: () => step(-1) }),
      el('span', { textContent: new Date(y, m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }),
      el('button', { type: 'button', textContent: '›', ariaLabel: 'Next month', disabled: key >= free.to.slice(0, 7), onclick: () => step(1) }));
    const days = el('div', { className: 'days', onkeydown: move }, ...['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => el('span', { textContent: d, ariaHidden: 'true' })));
    for (let i = (new Date(y, m, 1).getDay() + 6) % 7; i > 0; i--) days.append(el('i'));
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const day = iso(y, m, d);
      const button = el('button', {
        type: 'button', textContent: d, ariaLabel: nice(day), ariaPressed: String(day === date),
        disabled: day < free.from || day > free.to || free.unavailable.includes(day),
        tabIndex: -1,
        onclick: () => { date = cursor = day; calendar(true); returnDates(); summary(); },
      });
      button.dataset.day = day;
      days.append(button);
    }
    // Only one day is reached with Tab: the one last moved to, the chosen day, or the first free day.
    const open = [...days.querySelectorAll('button:enabled')];
    const stop = open.find((b) => b.dataset.day === cursor) || open.find((b) => b.dataset.day === date) || open[0];
    if (stop) stop.tabIndex = 0;
    $('cal').replaceChildren(el('div', { className: 'cal' }, month, days, el('p', { className: 'hint', textContent: 'Tip: use the arrow keys to move between days.' })));
    if (focus && stop) stop.focus({ preventScroll: true });
  }

  // Arrow keys move a day or a week, skipping days that are not free, and change month when needed.
  function move(e) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by || !e.target.dataset.day) return;
    e.preventDefault();
    const d = new Date(e.target.dataset.day + 'T12:00:00');
    for (let i = 0; i < 60; i++) {
      d.setDate(d.getDate() + by);
      const day = iso(d.getFullYear(), d.getMonth(), d.getDate());
      if (day < free.from || day > free.to) return;
      if (free.unavailable.includes(day)) continue;
      cursor = day;
      view = { y: d.getFullYear(), m: d.getMonth() };
      return calendar(true);
    }
  }

  function times() {
    if (tour().type === 'transfer') {
      const input = el('input', { type: 'time', id: 'clock', name: 'clock', value: time, oninput: (e) => { time = e.target.value; summary(); } });
      return $('times').replaceChildren(el('label', { htmlFor: 'clock' }, form().time, input), ...(form().hint ? [el('p', { className: 'hint', textContent: form().hint })] : []));
    }
    if (!tour().startTimes.includes(time)) time = tour().startTimes.length === 1 ? tour().startTimes[0] : '';
    $('times').replaceChildren(el('div', { className: 'times' }, el('p', { textContent: 'Start time' }), ...tour().startTimes.map((t) => el('button', {
      type: 'button', textContent: clock(t), ariaPressed: String(t === time),
      onclick: () => { time = t; times(); summary(); $('times').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); },
    }))));
  }

  async function load() {
    const mine = ++loading;
    free = null;
    calendar();
    try {
      const res = await fetch('/api/availability?tour=' + encodeURIComponent($('tour').value));
      const data = await res.json();
      if (mine !== loading) return;
      if (!res.ok) throw new Error(data.error);
      free = data;
      if (date && (date < free.from || date > free.to || free.unavailable.includes(date))) date = '';
      const [y, m] = (date || free.from).split('-').map(Number);
      view = { y, m: m - 1 };
      calendar();
      returnDates();
      summary();
    } catch {
      if (mine === loading) $('cal').replaceChildren(el('p', { className: 'error', textContent: 'The calendar could not load. Please reload the page, or WhatsApp us.' }));
    }
  }

  const returnDates = () => { $('backdate').min = date || free?.from || ''; $('backdate').max = free?.to || ''; };

  function changeTour() {
    time = '';
    const way = form();
    document.querySelector('h1').textContent = tour().ride ? 'Book your private ride' : 'Book a tour';
    $('datelegend').textContent = way.date;
    $('placelegend').textContent = way.legend;
    for (const id of ['place', 'airport', 'drop']) {
      $(id + 'row').hidden = !way[id];
      $(id + 'label').textContent = way[id] || '';
    }
    // An airport ride has the airport at one end, so it is not offered at the other.
    for (const id of ['place', 'drop']) {
      for (const o of $(id).options) o.hidden = o.disabled = flies() && [...$('airport').options].some((x) => x.value === o.value);
      if ($(id).selectedOptions[0]?.disabled) $(id).value = '';
    }
    $('travellabel').textContent = way.travel;
    $('flightrow').hidden = !way.flight;
    $('back').hidden = !way.back;
    $('extras').hidden = !tour().ride;
    $('signrow').hidden = !way.time || way.time !== 'Landing time';
    if (guests() > tour().maxGuests) $('guests').value = tour().maxGuests;
    times();
    summary();
    load();
  }

  const bump = (by) => { $('guests').value = Math.min(tour().maxGuests, Math.max(1, (guests() || 1) + by)); summary(); };
  $('less').onclick = () => bump(-1);
  $('more').onclick = () => bump(1);
  $('guests').oninput = summary;
  $('tour').onchange = changeTour;
  for (const id of ['place', 'drop', 'back']) {
    const menu = $(id === 'back' ? 'backplace' : id);
    menu.addEventListener('change', () => { $(id + 'addressrow').hidden = menu.value !== 'stay'; });
  }
  $('book').addEventListener('input', summary);

  function firstProblem() {
    const way = form(), ret = back();
    const box = (id) => ($(id).value === 'stay' ? id + 'address' : id);
    return [
      [validGuests(), 'guests', 'Choose the number of guests.'],
      [date, 'cal', 'Choose a date.'],
      [time, 'times', tour().ride ? `Enter the ${way.time.toLowerCase()}.` : 'Choose a time.'],
      [pickup(), box('place'), 'Tell us where to pick you up.'],
      [!tour().ride || dropoff(), box('drop'), 'Tell us where to take you.'],
      [!tour().ride || pickup().toLowerCase() !== dropoff().toLowerCase(), box('drop'), 'The pickup and drop-off are the same place. Please change one.'],
      [!flies() || $('travel').value.trim(), 'travel', 'Enter your flight number, or the airline if you do not have it yet.'],
      [!way.flight || $('flight').value, 'flight', 'Enter the time your flight leaves.'],
      [!way.flight || time < $('flight').value, 'times', 'The pickup must be before your flight leaves.'],
      ...(ret ? [
        [ret.date, 'backdate', 'Choose your return date.'],
        [ret.date >= date && ret.date <= free.to, 'backdate', 'Choose a return date after you arrive.'],
        [!free.unavailable.includes(ret.date), 'backdate', 'We are not available on your return date. Please choose another, or WhatsApp us.'],
        [ret.time, 'backtime', 'Enter the pickup time for your return.'],
        [ret.date > date || ret.time > time, 'backtime', 'The return pickup must be after you land.'],
        [ret.pickup, 'backaddress', 'Tell us where to pick you up for your return.'],
        [ret.travel, 'backtravel', 'Enter your return flight number, or the airline if you do not have it yet.'],
        [ret.flightTime, 'backflight', 'Enter the time your return flight leaves.'],
        [ret.time < ret.flightTime, 'backtime', 'The return pickup must be before your flight leaves.'],
      ] : []),
      [$('name').value.trim().length > 1, 'name', 'Enter your name.'],
      [/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($('email').value.trim()), 'email', 'Enter a valid email address.'],
      [$('phone').value.replace(/\D/g, '').length > 6, 'phone', 'Enter a phone number with its country code.'],
      [$('agree').checked, 'agree', 'Tick the box to agree to the booking terms.'],
    ].find(([ok]) => !ok);
  }

  // One message, placed under the field that needs attention.
  const note = el('p', { className: 'fielderror', id: 'fielderror' });
  let flagged = null, shown = '';
  function clearProblem() {
    note.remove();
    if (flagged) { flagged.removeAttribute('aria-invalid'); flagged.removeAttribute('aria-describedby'); }
    flagged = null; shown = '';
  }
  function showProblem([, id, message]) {
    clearProblem();
    const box = $(id);
    let after = box.closest('label') || box.closest('.count')?.parentElement || box;
    if (after.parentElement.classList.contains('pair')) after = after.parentElement;
    note.textContent = message;
    after.after(note);
    flagged = box.matches('input,select') ? box : box.querySelector('.days button[tabindex="0"],.times button,input');
    shown = id;
    box.scrollIntoView({ block: 'center' });
    if (!flagged) return;
    flagged.setAttribute('aria-invalid', 'true');
    flagged.setAttribute('aria-describedby', 'fielderror');
    flagged.focus({ preventScroll: true });
  }
  const recheck = () => { if (shown && firstProblem()?.[1] !== shown) clearProblem(); };
  $('book').addEventListener('input', () => { changed = true; recheck(); });
  $('book').addEventListener('change', recheck);
  $('book').addEventListener('click', () => setTimeout(recheck));

  // Warn before leaving a form that has been started but not sent.
  addEventListener('beforeunload', (e) => { if (changed && !sent) e.preventDefault(); });

  // The partner code saved from a partner link in the last 30 days, if there is one.
  const partner = () => { try { const p = JSON.parse(localStorage.getItem('dg-partner')); return p && Date.now() - p.at < 30 * 86400e3 ? p.code : ''; } catch { return ''; } };

  $('book').addEventListener('submit', async (e) => {
    e.preventDefault();
    const problem = firstProblem();
    $('error').textContent = '';
    if (problem) return showProblem(problem);
    clearProblem();
    $('send').disabled = true;
    $('send').textContent = 'Sending…';
    try {
      const value = (id) => $(id).value.trim();
      const res = await fetch('/api/bookings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tourId: tour().id, guests: guests(), date, time, pickup: pickup(), dropoff: dropoff(), travel: value('travel'), flightTime: form().flight ? value('flight') : '', back: back(), sign: value('sign'), bags: Number(value('bags')), childSeats: Number(value('seats')), name: value('name'), email: value('email'), phone: value('phone'), notes: value('notes'), website: value('website'), agree: true, expectedTotal: total(), partner: partner() }),
      });
      const data = await res.json();
      if (!res.ok) {
        $('error').textContent = data.error;
        if (data.refresh) load();
        return;
      }
      const done = el('div', { className: 'done', tabIndex: -1 }, el('h2', { textContent: 'Request sent' }),
        el('p', { className: 'lead', textContent: `Your reference is ${data.ref}. We will check the date and confirm with you.` }),
        el('p', { textContent: `${data.tourName}, ${nice(data.date)} at ${clock(data.time)}, ${data.guests} ${data.guests === 1 ? 'guest' : 'guests'}, US${Pricing.money(data.total)}.` }),
        ...(data.dropoff ? [el('p', { textContent: `From ${data.pickup} to ${data.dropoff}.` })] : []),
        ...(data.back ? [el('p', { textContent: `Return: ${nice(data.back.date)}, pickup at ${clock(data.back.time)} from ${data.back.pickup}.` })] : []),
        el('p', {}, el('a', { className: 'btn', href: '/', textContent: 'Back to the home page' })));
      sent = true;
      document.querySelector('.booking').replaceChildren(done);
      done.scrollIntoView({ block: 'center' });
      done.focus({ preventScroll: true });
    } catch {
      $('error').textContent = 'We could not send your request. Check your connection and try again.';
    } finally {
      if ($('send')) { $('send').disabled = false; $('send').textContent = 'Send booking request'; }
    }
  });

  changeTour();
}
