/* Shyla's Nail & Foot Spa — only loaded by /shyla/.
 * Bookings -> treatment checklist (tick each job) -> tips -> card machine or cash with change -> receipt -> day sheet.
 * Extras: nail design studio, design menu, UV nail dryer, relaxing spa music, relax room (face mask, hand massage),
 * gift vouchers. Bookings live on the iPad in localStorage (<key>-spa). */
(function () {
  'use strict';
  const JT = window.JT, PR = window.JTPretend, EX = window.JTExtras;
  const { C, KID, speak, hush, sfx, esc, go, pick, rand, shuffle, wait } = JT;
  const $ = (s, r = document) => r.querySelector(s);
  const KEY = C.key + '-spa';
  const today = () => new Date().toISOString().slice(0, 10);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { bookings: [], tips: 0 }; } catch (e) { return { bookings: [], tips: 0 }; } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const money = (n) => '£' + n;

  /* ---------- menu ---------- */
  const SERVICES = [
    { id: 'mani', name: 'Manicure', icon: '💅', price: 5, area: 'nails' },
    { id: 'gel', name: 'Gel nails', icon: '✨', price: 8, area: 'nails' },
    { id: 'art', name: 'Nail art', icon: '🎨', price: 10, area: 'nails' },
    { id: 'soak', name: 'Foot soak', icon: '🛁', price: 6, area: 'feet' },
    { id: 'pedi', name: 'Pedicure', icon: '🦶', price: 8, area: 'feet' },
    { id: 'deluxe', name: 'Deluxe foot spa', icon: '👑', price: 12, area: 'feet' },
    { id: 'hand', name: 'Hand massage', icon: '🤲', price: 4, area: 'pamper' },
    { id: 'face', name: 'Face mask', icon: '🥒', price: 5, area: 'pamper' },
  ];
  const EXTRAS = [{ id: 'glitter', name: 'Glitter', icon: '✨', price: 1 }, { id: 'gems', name: 'Gems', icon: '💎', price: 2 }, { id: 'rub', name: 'Foot rub', icon: '🦶', price: 2 }, { id: 'drink', name: 'Fancy drink', icon: '🍹', price: 1 }];
  const TIMES = ['9:00', '9:30', '10:00', '10:30', '11:00', '11:30', '12:00', '1:00', '1:30', '2:00', '2:30', '3:00', '3:30', '4:00'];
  const svc = (id) => SERVICES.find((s) => s.id === id);
  const ext = (id) => EXTRAS.find((s) => s.id === id);
  const total = (b) => b.services.reduce((n, id) => n + svc(id).price, 0) + (b.extras || []).reduce((n, id) => n + ext(id).price, 0);

  /* ---------- the jobs for each treatment ---------- */
  const STEPS = {
    mani: [['🧼', 'Wash the hands'], ['💅', 'File the nails nice and smooth'], ['🪵', 'Push back the cuticles'], ['🎨', 'Paint the nails', 'design'], ['💡', 'Dry them under the lamp', 'dryer']],
    gel: [['🧼', 'Wash the hands'], ['💅', 'File the nails'], ['🎨', 'Paint on the gel colour', 'design'], ['💡', 'Set the gel under the lamp', 'dryer'], ['✨', 'Add a shiny top coat']],
    art: [['🧼', 'Wash the hands'], ['💅', 'File the nails'], ['🎨', 'Design the nail art', 'design'], ['💡', 'Dry under the lamp', 'dryer'], ['📸', 'Show the customer in the mirror']],
    soak: [['🛁', 'Fill the foot bath with warm bubbly water', 'bath'], ['🦶', 'Soak the feet', 'soak'], ['🧺', 'Dry the feet with a fluffy towel'], ['🧴', 'Rub in some cream']],
    pedi: [['🛁', 'Fill the foot bath', 'bath'], ['🦶', 'Soak the feet', 'soak'], ['🧽', 'Scrub the feet'], ['💅', 'File the toenails'], ['🎨', 'Paint the toenails', 'toes'], ['💡', 'Dry them under the lamp', 'dryer']],
    deluxe: [['🛁', 'Fill the foot bath with bubbles and petals', 'bath'], ['🦶', 'Soak the feet', 'soak'], ['🧽', 'Scrub the feet'], ['🥥', 'Put on a foot mask'], ['🤲', 'Give a foot massage'], ['🎨', 'Paint the toenails', 'toes'], ['💡', 'Dry under the lamp', 'dryer']],
    hand: [['🧴', 'Warm up the hand cream'], ['🤲', 'Massage the hands'], ['☝️', 'Give each finger a little squeeze'], ['🧤', 'Pop on soft gloves to relax', 'relax']],
    face: [['🎀', 'Put on a headband'], ['🟢', 'Spread on the face mask'], ['🥒', 'Put cucumbers on the eyes'], ['😌', 'Relax for a while', 'relax'], ['💧', 'Wash off the mask']],
  };
  const EXTRA_STEPS = { glitter: ['✨', 'Add sparkly glitter'], gems: ['💎', 'Stick on the gems'], rub: ['🦶', 'Give a lovely foot rub'], drink: ['🍹', 'Serve a fancy drink'] };

  /* ---------- nail drawing (hands and feet) ---------- */
  const COLOURS = ['#ff4f9a', '#e53935', '#ff8a65', '#ffd54f', '#81c784', '#4fc3f7', '#7e57c2', '#212121', '#ffffff', '#f8bbd0'];
  const PATTERNS = [['plain', '⬜', 'Plain'], ['glitter', '✨', 'Glitter'], ['stripes', '🦓', 'Stripes'], ['dots', '⚪', 'Dots'], ['french', '🤍', 'French tip'], ['ombre', '🌈', 'Rainbow']];
  const STICKERS = ['', '⭐', '❤️', '🦋', '🌸', '💎', '🌈', '🍓'];
  const blankNails = () => Array.from({ length: 5 }, () => ({ c: '#f8bbd0', p: 'plain', s: '' }));
  function nailShapes(feet) {
    return feet
      ? [[60, 110, 44, 40], [112, 86, 30, 30], [150, 84, 26, 26], [184, 92, 24, 22], [214, 108, 22, 20]]
      : [[58, 150, 34, 44], [108, 58, 32, 44], [150, 40, 32, 46], [192, 56, 32, 44], [232, 96, 28, 38]];
  }
  function nailsSVG(nails, feet, sel) {
    const skin = '#f5cfb5';
    const body = feet
      ? `<path d="M40,130 Q30,240 80,300 Q150,340 220,300 Q260,250 240,120 Z" fill="${skin}" stroke="#e0ad92" stroke-width="3"/>
         ${nailShapes(true).map(([x, y, w, h]) => `<ellipse cx="${x + w / 2}" cy="${y + h / 2 + 8}" rx="${w / 2 + 10}" ry="${h / 2 + 14}" fill="${skin}" stroke="#e0ad92" stroke-width="3"/>`).join('')}`
      : `<rect x="70" y="170" width="170" height="150" rx="60" fill="${skin}" stroke="#e0ad92" stroke-width="3"/>
         <rect x="40" y="140" width="50" height="120" rx="25" fill="${skin}" stroke="#e0ad92" stroke-width="3" transform="rotate(-28 65 200)"/>
         ${[[100, 48], [142, 30], [184, 46], [226, 86]].map(([x, y]) => `<rect x="${x}" y="${y}" width="48" height="170" rx="24" fill="${skin}" stroke="#e0ad92" stroke-width="3"/>`).join('')}`;
    const ns = nailShapes(feet).map(([x, y, w, h], i) => {
      const n = nails[i], id = `n${feet ? 'f' : 'h'}${i}`;
      let pat = '';
      if (n.p === 'glitter') pat = [...Array(8)].map((_, k) => `<circle cx="${x + ((k * 37) % w)}" cy="${y + ((k * 23) % h)}" r="2.2" fill="#fff" opacity=".9"/>`).join('');
      if (n.p === 'stripes') pat = [0, 1, 2].map((k) => `<rect x="${x}" y="${y + 6 + k * (h / 3)}" width="${w}" height="${h / 8}" fill="#fff" opacity=".8"/>`).join('');
      if (n.p === 'dots') pat = [[.3, .3], [.7, .35], [.5, .65], [.25, .8], [.75, .8]].map(([a, b]) => `<circle cx="${x + a * w}" cy="${y + b * h}" r="3.2" fill="#fff"/>`).join('');
      if (n.p === 'french') pat = `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.3}" fill="#fff"/>`;
      if (n.p === 'ombre') pat = ['#ff4f9a', '#ffd54f', '#81c784', '#4fc3f7'].map((c, k) => `<rect x="${x}" y="${y + k * h / 4}" width="${w}" height="${h / 4 + 1}" fill="${c}"/>`).join('');
      return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2.2}"/></clipPath>
        <g clip-path="url(#${id})" class="nail" data-i="${i}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${n.c}"/>${pat}
        <rect x="${x + w * 0.2}" y="${y + 4}" width="${w * 0.15}" height="${h * 0.5}" rx="3" fill="#fff" opacity=".35"/></g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2.2}" fill="none" stroke="${sel === i ? '#2b2250' : 'rgba(0,0,0,.15)'}" stroke-width="${sel === i ? 4 : 2}" ${sel === i ? 'stroke-dasharray="6 4"' : ''}/>
        ${n.s ? `<text x="${x + w / 2}" y="${y + h * 0.66}" font-size="${Math.min(w, h) * 0.62}" text-anchor="middle">${n.s}</text>` : ''}
        <rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" fill="transparent" class="nailhit" data-i="${i}"/>`;
    }).join('');
    return `<svg viewBox="0 0 300 340" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${feet ? 'Toenails' : 'Nails'}">${body}${ns}</svg>`;
  }
  function svgToJpeg(svg) {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = 600; c.height = 680; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 680); x.drawImage(img, 0, 0, 600, 680); res(c.toDataURL('image/jpeg', 0.8)); };
      img.onerror = () => res(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  /* ---------- relaxing spa music (made on the fly) ---------- */
  let music = null;
  function startMusic() {
    const ac = JT.audio(); if (!ac || music) return;
    const out = ac.createGain(); out.gain.value = 0.5; out.connect(ac.destination);
    const CH = [[261.6, 329.6, 392], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]]; let k = 0;
    const chord = () => {
      CH[k++ % 4].forEach((f) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; const t = ac.currentTime;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2); o.connect(g).connect(out); o.start(t); o.stop(t + 4.3); });
      if (Math.random() < 0.7) setTimeout(bubble, 800 + rand(1800));
    };
    const bubble = () => { if (!music) return; const o = ac.createOscillator(), g = ac.createGain(); const t = ac.currentTime; o.frequency.setValueAtTime(300 + rand(300), t); o.frequency.exponentialRampToValueAtTime(900 + rand(400), t + 0.12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); o.connect(g).connect(out); o.start(t); o.stop(t + 0.16); };
    chord(); music = setInterval(chord, 3800);
  }
  function stopMusic() { clearInterval(music); music = null; }

  /* ---------- current appointment ---------- */
  let current = null; // booking id being treated or paid
  const booking = (id) => load().bookings.find((b) => b.id === id);
  function updateBooking(id, fn) { const s = load(); const b = s.bookings.find((x) => x.id === id); if (b) { fn(b, s); save(s); } return b; }

  /* =========================================================== appointment book */
  PR.types.spabook = function (el, j) {
    const s = load(); const list = s.bookings.filter((b) => b.date === today()).sort((a, b) => TIMES.indexOf(a.time) - TIMES.indexOf(b.time));
    const badge = (b) => b.status === 'paid' ? '<span class="sbadge paid">✅ Paid</span>' : b.status === 'done' ? '<span class="sbadge done">💳 Ready to pay</span>' : '<span class="sbadge booked">📅 Booked</span>';
    el.innerHTML = `<div class="spawrap"><div class="spahead"><div class="spalogo">💅</div><div><h2>${esc(KID)}'s Nail &amp; Foot Spa</h2><p>Appointments for today</p></div></div>
      <button class="donebtn" id="nb">➕ New booking</button>
      <div class="blist">${list.length ? list.map((b) => `<div class="bcard ${b.status}" data-id="${b.id}"><div class="btime">${b.time}</div>
        <div class="bwho"><b>${esc(b.name)}</b><span>${b.services.map((id) => svc(id).icon + ' ' + svc(id).name).join(' · ')}${(b.extras || []).length ? ' + ' + b.extras.map((id) => ext(id).icon).join('') : ''}</span>${badge(b)}</div>
        <div class="bacts">${b.status === 'booked' ? '<button class="main" data-a="start">▶️ Start</button>' : ''}${b.status === 'done' ? '<button class="main" data-a="pay">💳 Pay</button>' : ''}${b.status === 'paid' ? '<button data-a="receipt">🧾 Receipt</button>' : ''}<button data-a="del" aria-label="Cancel booking">✖</button></div></div>`).join('')
        : '<p class="empty">No appointments yet. Tap New booking when a customer comes in or phones up!</p>'}</div></div>`;
    speak(list.length ? `You have ${list.length} appointment${list.length === 1 ? '' : 's'} today.` : 'The appointment book is empty. Take a booking!');
    $('#nb', el).onclick = () => { sfx.pop(); newBooking(j); };
    el.querySelector('.blist').onclick = (e) => {
      const btn = e.target.closest('button'); const card = e.target.closest('.bcard'); if (!btn || !card) return; sfx.pop();
      const id = card.dataset.id, a = btn.dataset.a;
      if (a === 'start') { current = id; go('#/kit/spa/treat'); }
      if (a === 'pay') { current = id; go('#/kit/spa/pay'); }
      if (a === 'receipt') { const b = booking(id); if (b && b.receipt) PR.viewer(b.receipt, {}); }
      if (a === 'del') EX.lock('Cancel this booking?', () => { const st = load(); st.bookings = st.bookings.filter((x) => x.id !== id); save(st); go(location.hash, true); });
    };
  };

  function newBooking(j) {
    const st = { name: '', services: [], extras: [], time: null };
    const taken = load().bookings.filter((b) => b.date === today()).map((b) => b.time);
    const o = document.createElement('div'); o.className = 'full light'; o.style.setProperty('--jc', j.jc);
    o.innerHTML = `<button class="fclose" aria-label="Close">✖</button><div class="fbody" style="display:block"><div class="paper style-spa" style="margin:0 auto">
      <div class="ph"><span class="pi">📅</span><div><h2>New booking</h2><div class="pdate">${esc(KID)}'s Nail &amp; Foot Spa</div></div></div>
      <div class="fld"><button class="fl" data-say="What is the customer's name?">🔊 Customer's name</button><input class="nm" id="bn" placeholder="e.g. Daddy" autocapitalize="words"></div>
      ${['nails', 'feet', 'pamper'].map((area) => `<div class="fld"><button class="fl" data-say="${area === 'nails' ? 'Nails' : area === 'feet' ? 'Foot spa' : 'Pampering'}">🔊 ${area === 'nails' ? '💅 Nails' : area === 'feet' ? '🦶 Foot spa' : '🧖 Pampering'}</button>
        <div class="chips">${SERVICES.filter((s) => s.area === area).map((s) => `<button class="chip" data-s="${s.id}"><span>${s.icon}</span>${s.name}<small>£${s.price}</small></button>`).join('')}</div></div>`).join('')}
      <div class="fld"><button class="fl" data-say="Any extras?">🔊 Extras</button><div class="chips">${EXTRAS.map((x) => `<button class="chip" data-x="${x.id}"><span>${x.icon}</span>${x.name}<small>+£${x.price}</small></button>`).join('')}</div></div>
      <div class="fld"><button class="fl" data-say="What time?">🔊 What time?</button><div class="chips">${TIMES.map((t) => `<button class="chip ${taken.includes(t) ? 'taken' : ''}" data-t="${t}" ${taken.includes(t) ? 'disabled' : ''}><span>🕒</span>${t}</button>`).join('')}</div></div>
      <div class="btotal">Total: <b id="bt">£0</b></div><button class="donebtn" id="bk">📒 Book it!</button></div></div>`;
    document.body.appendChild(o);
    speak('New booking! Ask the customer their name, what treatment they would like, and what time.');
    const paintTotal = () => { o.querySelector('#bt').textContent = money(total(st)); };
    o.querySelector('.fclose').onclick = () => o.remove();
    o.addEventListener('click', (e) => {
      const l = e.target.closest('.fl'); if (l) speak(l.dataset.say, { quiet: true });
      const c = e.target.closest('.chip'); if (!c || c.disabled) return; sfx.pop();
      if (c.dataset.s) { const i = st.services.indexOf(c.dataset.s); if (i >= 0) st.services.splice(i, 1); else st.services.push(c.dataset.s); c.classList.toggle('on'); speak(`${svc(c.dataset.s).name}, ${svc(c.dataset.s).price} pounds.`, { quiet: true }); }
      if (c.dataset.x) { const i = st.extras.indexOf(c.dataset.x); if (i >= 0) st.extras.splice(i, 1); else st.extras.push(c.dataset.x); c.classList.toggle('on'); }
      if (c.dataset.t) { st.time = c.dataset.t; o.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === c)); speak(`${c.dataset.t}.`, { quiet: true }); }
      paintTotal();
    });
    o.querySelector('#bk').onclick = () => {
      st.name = o.querySelector('#bn').value.trim();
      if (!st.name) { speak('What is the customer\'s name?'); o.querySelector('#bn').focus(); return; }
      if (!st.services.length) { speak('Pick a treatment first!'); return; }
      if (!st.time) { speak('Pick a time!'); return; }
      const s = load(); s.bookings.push({ id: 'b' + Date.now(), date: today(), name: st.name, services: st.services, extras: st.extras, time: st.time, status: 'booked' }); save(s);
      sfx.good(); speak(`Booked! ${st.name} at ${st.time}. See you then!`); o.remove(); go('#/kit/spa/book', true);
    };
  }

  /* =========================================================== treatment room */
  PR.types.spatreat = function (el, j) {
    const b = current && booking(current);
    if (!b || b.status !== 'booked') { return pickBooking(el, j, 'booked', 'Who is next for their treatment?', 'treat'); }
    const steps = []; b.services.forEach((id) => STEPS[id].forEach((s) => steps.push({ svc: id, em: s[0], text: s[1], act: s[2] })));
    (b.extras || []).forEach((id) => steps.push({ svc: 'extra', em: EXTRA_STEPS[id][0], text: EXTRA_STEPS[id][1] }));
    const done = b.ticks || [];
    el.innerHTML = `<div class="spawrap"><div class="spahead"><div class="spalogo">🧖</div><div><h2>${esc(b.name)}'s treatment</h2><p>${b.services.map((id) => svc(id).icon + ' ' + svc(id).name).join(' · ')}</p></div></div>
      <div class="sprog"><div class="sbar" id="sb"></div></div>
      <div class="checklist">${steps.map((s, i) => `<button class="citem ${done.includes(i) ? 'ticked' : ''}" data-i="${i}"><span class="cem">${s.em}</span><span class="ct">${esc(s.text)}${s.act ? ' <small>(tap to do it)</small>' : ''}</span><span class="tick">${done.includes(i) ? '✅' : '⬜'}</span></button>`).join('')}</div>
      <button class="donebtn" id="fin" ${done.length === steps.length ? '' : 'hidden'}>🎉 All done! Time to pay</button></div>`;
    const bar = () => { const n = el.querySelectorAll('.citem.ticked').length; $('#sb', el).style.width = (n / steps.length * 100) + '%'; $('#fin', el).hidden = n !== steps.length; };
    bar();
    speak(`Let's look after ${b.name}! Do each job, then tick it off.`);
    const tick = (i, btn) => {
      if (btn.classList.contains('ticked')) return;
      btn.classList.add('ticked'); btn.querySelector('.tick').textContent = '✅'; sfx.good();
      updateBooking(b.id, (bk) => { bk.ticks = [...new Set([...(bk.ticks || []), i])]; });
      bar();
      if (el.querySelectorAll('.citem.ticked').length === steps.length) { sfx.win(); JT.confetti([j.jc, '#fff', C.theme.b]); speak(`All done! ${b.name} looks fabulous. Time to pay.`); }
      else speak(pick(['Done!', 'Lovely!', 'Perfect!', 'Brilliant!']) + ' Next job.', { quiet: true });
    };
    el.querySelector('.checklist').onclick = async (e) => {
      const btn = e.target.closest('.citem'); if (!btn) return; const i = +btn.dataset.i, s = steps[i];
      if (btn.classList.contains('ticked')) return;
      speak(s.text + '.', { quiet: true });
      if (s.act) { const ok = await activity(s.act, j, b); if (ok) tick(i, btn); return; }
      tick(i, btn);
    };
    $('#fin', el).onclick = () => { updateBooking(b.id, (bk) => { bk.status = 'done'; }); sfx.pop(); go('#/kit/spa/pay'); };
  };

  function pickBooking(el, j, status, question, next) {
    const list = load().bookings.filter((b) => b.date === today() && b.status === status);
    el.innerHTML = `<div class="spawrap"><div class="spahead"><div class="spalogo">${status === 'booked' ? '🧖' : '💳'}</div><div><h2>${esc(question)}</h2><p>${list.length ? 'Tap a customer' : status === 'booked' ? 'Nobody is booked in yet.' : 'Nobody is ready to pay yet.'}</p></div></div>
      <div class="blist">${list.map((b) => `<button class="bcard pickme" data-id="${b.id}"><div class="btime">${b.time}</div><div class="bwho"><b>${esc(b.name)}</b><span>${b.services.map((id) => svc(id).icon + ' ' + svc(id).name).join(' · ')}</span></div></button>`).join('')}</div>
      <button class="donebtn" id="gb">📅 Open the appointment book</button></div>`;
    speak(list.length ? question : (status === 'booked' ? 'Nobody is booked in yet. Take a booking first!' : 'Nobody is ready to pay yet.'));
    el.querySelector('.blist').onclick = (e) => { const c = e.target.closest('.pickme'); if (!c) return; sfx.pop(); current = c.dataset.id; go(`#/kit/spa/${next}`, true); };
    $('#gb', el).onclick = () => go('#/kit/spa/book');
  }

  /* mini activities inside a treatment: resolve(true) when finished */
  function activity(kind, j, b) {
    return new Promise((resolve) => {
      if (kind === 'design' || kind === 'toes') return designStudio(j, { feet: kind === 'toes', booking: b, onDone: resolve });
      const o = document.createElement('div'); o.className = 'full ' + (kind === 'dryer' ? 'dark' : 'light'); o.style.setProperty('--jc', j.jc);
      const close = (ok) => { clearInterval(o._t); stopMusic(); o.remove(); resolve(ok); };
      if (kind === 'dryer') {
        let left = 20;
        o.innerHTML = `<button class="fclose">✖</button><div class="fbody"><div class="uvlamp"><div class="uvglow"></div><div class="uvhand">✋</div><div class="uvtime" id="ut">${left}</div></div></div>`;
        document.body.appendChild(o); speak('Pop the nails under the lamp. Keep still!');
        o._t = setInterval(() => { left--; o.querySelector('#ut').textContent = left; if (left <= 5 && left > 0) sfx.pop(); if (left <= 0) { clearInterval(o._t); sfx.win(); speak('Ding! The nails are dry.'); setTimeout(() => close(true), 1200); } }, 1000);
      } else if (kind === 'bath') {
        let taps = 0;
        o.innerHTML = `<button class="fclose">✖</button><div class="fbody"><div class="footbath" id="fb"><div class="water" id="wt"></div><div class="bubbles"></div></div><p class="spatip">Tap the tap to fill the foot bath!</p><button class="bigtap" id="tp">🚰</button></div>`;
        document.body.appendChild(o); speak('Tap the tap to fill the foot bath with warm bubbly water!');
        o.querySelector('#tp').onclick = () => { taps++; sfx.pop(); o.querySelector('#wt').style.height = Math.min(100, taps * 20) + '%'; if (taps === 5) { o.querySelector('#fb').classList.add('full'); sfx.good(); speak('Lovely and bubbly!'); setTimeout(() => close(true), 1400); } };
      } else if (kind === 'soak' || kind === 'relax') {
        let left = kind === 'soak' ? 20 : 25;
        o.innerHTML = `<button class="fclose">✖</button><div class="fbody"><div class="relaxbox"><div class="relaxem">${kind === 'soak' ? '🦶🫧' : (b.services.includes('face') ? '😌🥒' : '🤲✨')}</div><p>${kind === 'soak' ? 'Soaking… ahhh!' : 'Relaxing… shhh!'}</p><div class="uvtime" id="ut">${left}</div></div></div>`;
        document.body.appendChild(o); startMusic(); speak(kind === 'soak' ? 'Pop the feet in. Ahhh, lovely and warm. Relax while they soak.' : 'Close your eyes and relax. Shhh.');
        o._t = setInterval(() => { left--; o.querySelector('#ut').textContent = left; if (left <= 0) { clearInterval(o._t); speak('All done. Don\'t you feel relaxed?'); setTimeout(() => close(true), 1500); } }, 1000);
      }
      o.querySelector('.fclose').onclick = () => close(false);
    });
  }

  /* =========================================================== nail design studio */
  function designStudio(j, opt = {}) {
    let feet = !!opt.feet; let nails = blankNails(); let sel = null;
    const o = document.createElement('div'); o.className = 'full light'; o.style.setProperty('--jc', j.jc);
    o.innerHTML = `<button class="fclose" aria-label="Close">✖</button><div class="fbody" style="display:block"><div class="studio">
      <div class="shand" id="sh"></div>
      <div class="stools">
        <div class="group"><h3>1. Tap a nail, or paint them all</h3><button class="opt txt" id="all">💅 All nails</button> ${opt.booking ? '' : '<button class="opt txt" id="swap">🔁 Hands / feet</button>'}</div>
        <div class="group"><h3>2. Colour</h3><div class="opts" id="cc">${COLOURS.map((c) => `<button class="opt" data-c="${c}"><span class="sw" style="background:${c}"></span></button>`).join('')}</div></div>
        <div class="group"><h3>3. Pattern</h3><div class="opts" id="pp">${PATTERNS.map((p) => `<button class="opt" data-p="${p[0]}" title="${p[2]}">${p[1]}</button>`).join('')}</div></div>
        <div class="group"><h3>4. Sticker</h3><div class="opts" id="ss">${STICKERS.map((s) => `<button class="opt" data-s="${s}">${s || '🚫'}</button>`).join('')}</div></div>
      </div></div><button class="donebtn" id="dn">✨ Finished!</button></div>`;
    document.body.appendChild(o);
    const paint = () => { o.querySelector('#sh').innerHTML = nailsSVG(nails, feet, sel === 'all' ? null : sel); };
    const apply = (k, v) => { const targets = sel === null || sel === 'all' ? [0, 1, 2, 3, 4] : [sel]; targets.forEach((i) => { nails[i][k] = v; }); sfx.pop(); paint(); };
    paint(); sel = 'all';
    speak(feet ? 'Paint the toenails! Pick a colour, a pattern and a sticker.' : 'Paint the nails! Tap a nail, then pick a colour, a pattern and a sticker.');
    o.querySelector('#sh').onclick = (e) => { const n = e.target.closest('[data-i]'); if (!n) return; sel = +n.dataset.i; sfx.pop(); paint(); };
    o.querySelector('#all').onclick = () => { sel = 'all'; sfx.pop(); paint(); speak('All the nails!', { quiet: true }); };
    const sw = o.querySelector('#swap'); if (sw) sw.onclick = () => { feet = !feet; sfx.pop(); paint(); };
    o.querySelector('#cc').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) apply('c', b.dataset.c); };
    o.querySelector('#pp').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) apply('p', b.dataset.p); };
    o.querySelector('#ss').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) apply('s', b.dataset.s); };
    o.querySelector('.fclose').onclick = () => { o.remove(); if (opt.onDone) opt.onDone(false); };
    o.querySelector('#dn').onclick = async () => {
      const img = await svgToJpeg(nailsSVG(nails, feet, null));
      const who = opt.booking ? opt.booking.name : 'Customer';
      const rec = { id: Date.now(), ts: Date.now(), job: 'spa', icon: '💅', style: 'spa', heading: feet ? 'Toenail Design' : 'Nail Design', place: `${KID}'s Nail & Foot Spa`, jc: j.jc, who: "Customer's name", patient: who,
        rows: [['Colours', [...new Set(nails.map((n) => n.c))].length + ' colour(s)'], ['Patterns', [...new Set(nails.map((n) => PATTERNS.find((p) => p[0] === n.p)[2]))].join(', ')], ['Stickers', nails.map((n) => n.s).filter(Boolean).join(' ') || 'None']],
        imgs: img ? [[feet ? 'The toes' : 'The nails', img]] : [], sign: null, stamp: 'GORGEOUS', by: KID };
      const list = PR.loadCases(); list.unshift(rec); PR.saveCases(list);
      sfx.win(); speak(`Gorgeous! ${who} loves ${feet ? 'their toes' : 'their nails'}! Saved in the case file.`);
      o.remove(); if (opt.booking) opt.onDone(true); else PR.viewer(rec, { onClose: () => go('#/job/spa', true) });
    };
  }
  PR.types.spadesign = function (el, j) { el.innerHTML = '<div class="spawrap"><p class="empty">Opening the design studio…</p></div>'; designStudio(j, { onDone: () => go('#/job/spa', true) }); };

  /* =========================================================== payment: tip, then card or cash */
  PR.types.spapay = function (el, j) {
    const b = current && booking(current);
    if (!b || b.status !== 'done') return pickBooking(el, j, 'done', 'Who is paying?', 'pay');
    const bill = total(b); let tip = 0;
    el.innerHTML = `<div class="spawrap"><div class="spahead"><div class="spalogo">💳</div><div><h2>${esc(b.name)}'s bill</h2><p>${esc(KID)}'s Nail &amp; Foot Spa</p></div></div>
      <div class="billbox">${b.services.map((id) => `<div><span>${svc(id).icon} ${svc(id).name}</span><b>£${svc(id).price}</b></div>`).join('')}${(b.extras || []).map((id) => `<div><span>${ext(id).icon} ${ext(id).name}</span><b>£${ext(id).price}</b></div>`).join('')}
        <div class="tiprow"><span>🫙 Tip</span><b id="tp">£0</b></div><div class="billtot"><span>Total</span><b id="tt">£${bill}</b></div></div>
      <p class="spatip">Ask the customer: would you like to leave a tip?</p>
      <div class="chips center" id="tips">${[0, 1, 2, 5].map((t) => `<button class="chip ${t ? '' : 'on'}" data-t="${t}"><span>${t ? '🪙' : '🙅'}</span>${t ? '£' + t : 'No tip'}</button>`).join('')}</div>
      <p class="spatip">How are they paying?</p>
      <div class="paywith"><button class="paybtn" data-m="tap">📲<b>Tap card</b></button><button class="paybtn" data-m="pin">🔢<b>Chip &amp; PIN</b></button><button class="paybtn" data-m="cash">💷<b>Cash</b></button></div></div>`;
    speak(`That's ${bill} pounds please, ${b.name}. Would you like to leave a tip?`);
    const paint = () => { $('#tp', el).textContent = money(tip); $('#tt', el).textContent = money(bill + tip); };
    $('#tips', el).onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; sfx.coin(); tip = +c.dataset.t; el.querySelectorAll('#tips .chip').forEach((x) => x.classList.toggle('on', x === c)); paint(); speak(tip ? `Thank you! A ${tip} pound tip!` : 'No tip, that\'s fine.', { quiet: true }); };
    el.querySelector('.paywith').onclick = (e) => { const p = e.target.closest('.paybtn'); if (!p) return; sfx.pop(); const m = p.dataset.m; if (m === 'cash') cashPay(j, b, bill, tip); else cardPay(j, b, bill, tip, m); };
  };

  function cardPay(j, b, bill, tip, mode) {
    const amt = bill + tip; let pin = '';
    const o = document.createElement('div'); o.className = 'full dark'; o.style.setProperty('--jc', j.jc);
    o.innerHTML = `<button class="fclose">✖</button><div class="fbody"><div class="terminal"><div class="tscreen" id="ts"><small>${esc(KID)}'s Spa</small><b>£${amt}.00</b><span>${mode === 'tap' ? 'Tap your card or phone' : 'Insert card'}</span></div>
      ${mode === 'tap' ? '<button class="cardtap" id="ct">💳<br>Tap here</button>' : `<div class="tkeys2">${'123456789C0✓'.split('').map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>`}<div class="tslot2"><div class="rstrip" id="rs"></div></div></div></div>`;
    document.body.appendChild(o);
    const ts = o.querySelector('#ts');
    const approve = () => { ts.innerHTML = `<small>Processing…</small><b>⏳</b>`; setTimeout(() => { ts.innerHTML = '<b style="color:#2ecc71">APPROVED ✅</b><span>Thank you!</span>'; JT.sfx.beep(); setTimeout(JT.sfx.beep, 180); o.querySelector('#rs').classList.add('print'); speak('Approved! Here is your receipt.'); setTimeout(() => { o.remove(); finishPay(j, b, bill, tip, mode === 'tap' ? 'Card (tap)' : 'Card (chip and PIN)', 0); }, 2400); }, 1500); };
    if (mode === 'tap') { speak(`That's ${amt} pounds. Tap your card on the machine.`); o.querySelector('#ct').onclick = () => { sfx.beep(); approve(); }; }
    else {
      speak('Pop the card in and type your PIN.'); ts.innerHTML = `<small>£${amt}.00</small><b id="pn">Enter PIN</b>`;
      o.querySelector('.tkeys2').onclick = (e) => { const k = e.target.closest('button'); if (!k) return; sfx.beep(); const v = k.dataset.k;
        if (v === 'C') pin = ''; else if (v === '✓') { if (pin.length === 4) approve(); else speak('Type four numbers.'); return; } else if (pin.length < 4) pin += v;
        const p = o.querySelector('#pn'); if (p) p.textContent = pin ? '•'.repeat(pin.length) : 'Enter PIN'; };
    }
    o.querySelector('.fclose').onclick = () => o.remove();
  }

  function cashPay(j, b, bill, tip) {
    if (C.level !== 2) return cashEasy(j, b, bill, tip);
    const amt = bill + tip; const note = [5, 10, 20, 50].find((n) => n > amt) || 50; const change = note - amt;
    const opts = shuffle([...new Set([change, change + 1, Math.max(0, change - 1), change + 2])]).slice(0, 3); if (!opts.includes(change)) opts[0] = change;
    const o = document.createElement('div'); o.className = 'full light'; o.style.setProperty('--jc', j.jc);
    o.innerHTML = `<button class="fclose">✖</button><div class="fbody"><div class="cashbox"><div class="cnote">💷<b>£${note}</b></div>
      <h2>${esc(b.name)} gives you a £${note} note</h2><p>The bill is <b>£${amt}</b>. How much change?</p>
      <div class="chips center" id="co">${shuffle(opts).map((c) => `<button class="chip big2" data-c="${c}"><span>🪙</span>£${c}</button>`).join('')}</div><p class="spatip" id="ch"></p></div></div>`;
    document.body.appendChild(o);
    speak(`The bill is ${amt} pounds. ${b.name} gives you a ${note} pound note. How much change do they get?`);
    o.querySelector('#co').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return;
      if (+c.dataset.c === change) { sfx.coin(); c.classList.add('on'); speak(change ? `Yes! ${change} pounds change. Ka-ching!` : 'Exactly right, no change! Ka-ching!'); setTimeout(() => { o.remove(); finishPay(j, b, bill, tip, 'Cash', note); }, 1800); }
      else { sfx.oops(); c.classList.add('shake'); setTimeout(() => c.classList.remove('shake'), 500); o.querySelector('#ch').textContent = `Hint: ${note} take away ${amt}`; speak(`Not quite. What is ${note} take away ${amt}?`); } };
    o.querySelector('.fclose').onclick = () => o.remove();
  }

  // easier cash for younger ones: the customer pays the exact money, tap it into the till
  function cashEasy(j, b, bill, tip) {
    const amt = bill + tip; let left = amt;
    const coins = []; [5, 2, 1].forEach((c) => { while (left >= c) { coins.push(c); left -= c; } });
    const o = document.createElement('div'); o.className = 'full light'; o.style.setProperty('--jc', j.jc);
    o.innerHTML = `<button class="fclose">✖</button><div class="fbody"><div class="cashbox"><h2>${esc(b.name)} pays £${amt}</h2><p>Tap the money to put it in the till!</p>
      <div class="chips center" id="cm">${coins.map((c, k) => `<button class="chip big2" data-k="${k}"><span>${c === 5 ? '💷' : '🪙'}</span>£${c}</button>`).join('')}</div><div class="cnote" id="tl">🧾<b>£0</b></div></div></div>`;
    document.body.appendChild(o); let got = 0;
    speak(`${b.name} gives you ${amt} pounds. Tap the money to put it in the till!`);
    o.querySelector('#cm').onclick = (e) => { const c = e.target.closest('.chip'); if (!c || c.disabled) return; sfx.coin(); c.disabled = true; c.style.visibility = 'hidden'; got += coins[+c.dataset.k]; o.querySelector('#tl b').textContent = '£' + got;
      if (got === amt) { speak('Ka-ching! All paid!'); setTimeout(() => { o.remove(); finishPay(j, b, bill, tip, 'Cash', 0); }, 1500); } };
    o.querySelector('.fclose').onclick = () => o.remove();
  }

  function finishPay(j, b, bill, tip, method, note) {
    const rec = { id: Date.now(), ts: Date.now(), job: 'spa', icon: '🧾', style: 'receipt', heading: 'Spa Receipt', place: `${KID}'s Nail & Foot Spa`, jc: j.jc, who: "Customer's name", patient: b.name,
      rows: [['Treatments', b.services.map((id) => `${svc(id).icon} ${svc(id).name} £${svc(id).price}`).join(', ')]].concat((b.extras || []).length ? [['Extras', b.extras.map((id) => `${ext(id).icon} ${ext(id).name} £${ext(id).price}`).join(', ')]] : [])
        .concat(tip ? [['Tip', `🫙 £${tip}`]] : []).concat([['Total', `£${bill + tip}`], ['Paid by', method + (note ? ` (£${note} note, £${note - bill - tip} change)` : '')]]), imgs: [], sign: null, stamp: 'PAID', by: KID };
    updateBooking(b.id, (bk, s) => { bk.status = 'paid'; bk.paid = { method, bill, tip }; bk.receipt = rec; s.tips = (s.tips || 0) + tip; });
    const list = PR.loadCases(); list.unshift(rec); PR.saveCases(list);
    window.dispatchEvent(new CustomEvent('jt:report', { detail: rec }));
    sfx.win(); JT.confetti([j.jc, '#fff', '#ffd54f']);
    if (tip) { const jar = document.createElement('div'); jar.className = 'tipjar'; jar.innerHTML = '🫙<span>🪙</span>'; document.body.appendChild(jar); setTimeout(() => jar.remove(), 2200); }
    current = null;
    PR.viewer(rec, { onClose: () => go('#/kit/spa/book', true) });
    speak(`Thank you, ${b.name}! Come back soon!`);
  }

  /* =========================================================== nail dryer, music, relax room */
  PR.types.spadryer = function (el, j) {
    let left = 30, tick = 0;
    const d = PR.full(j, 'dark', `<div class="uvlamp"><div class="uvglow"></div><div class="uvhand">✋</div><div class="uvtime" id="ut">${left}</div></div>`, PR.fbtn('go', '💡', 'Start') + PR.fbtn('s30', '⏱️', '30 secs') + PR.fbtn('s60', '⏱️', '1 minute'));
    const stop = () => clearInterval(tick); PR.onLeave(stop);
    const start = () => { stop(); d.querySelector('.uvglow').classList.add('on'); speak('Hands under the lamp, and keep still!'); tick = setInterval(() => { left--; d.querySelector('#ut').textContent = left; if (left <= 0) { stop(); d.querySelector('.uvglow').classList.remove('on'); sfx.win(); speak('Ding! Your nails are dry!'); left = 30; } }, 1000); };
    PR.onBar(d, { go: start, s30: () => { stop(); left = 30; d.querySelector('#ut').textContent = left; }, s60: () => { stop(); left = 60; d.querySelector('#ut').textContent = left; } });
    speak('This is the nail dryer. Press start!');
  };
  PR.types.spamusic = function (el, j) {
    const d = PR.full(j, 'dark spamusicbox', '<div class="spacalm"><div class="lotus">🪷</div><p>Relaxing spa music</p><div class="floaty">🫧</div><div class="floaty f2">🫧</div><div class="floaty f3">🌸</div></div>', PR.fbtn('play', '⏸️', 'Pause'));
    startMusic(); PR.onLeave(stopMusic);
    PR.onBar(d, { play: (b) => { if (music) { stopMusic(); b.innerHTML = '<span>▶️</span>Play'; } else { startMusic(); b.innerHTML = '<span>⏸️</span>Pause'; } } });
  };
  PR.types.sparelax = function (el, j) {
    let mode = 'face', left = 30, tick = 0;
    const d = PR.full(j, 'light', `<div class="relaxroom"><div class="rface" id="rf"><div class="rmask"></div><div class="cuc c1">🥒</div><div class="cuc c2">🥒</div><div class="smile"></div></div><div class="uvtime dark" id="ut">${left}</div></div>`,
      PR.fbtn('face', '🥒', 'Face mask') + PR.fbtn('hand', '🤲', 'Hand massage') + PR.fbtn('go', '😌', 'Relax timer'));
    const stop = () => { clearInterval(tick); stopMusic(); }; PR.onLeave(stop);
    PR.onBar(d, {
      face: () => { mode = 'face'; d.querySelector('#rf').className = 'rface'; speak('Headband on, spread on the green mask, and cucumbers on the eyes!'); },
      hand: () => { mode = 'hand'; d.querySelector('#rf').className = 'rface handmode'; speak('Rub in the cream, and give each finger a gentle squeeze.'); },
      go: () => { stop(); left = 30; startMusic(); speak('Now relax. Shhh.'); tick = setInterval(() => { left--; d.querySelector('#ut').textContent = left; if (left <= 0) { stop(); sfx.win(); speak('Time is up. Ahhh, so relaxed!'); left = 30; } }, 1000); },
    });
    speak('Welcome to the relax room! Pick a face mask or a hand massage.');
  };

  /* =========================================================== day sheet */
  PR.types.spaday = function (el, j) {
    const s = load(); const list = s.bookings.filter((b) => b.date === today());
    const paid = list.filter((b) => b.status === 'paid'); const taken = paid.reduce((n, b) => n + b.paid.bill, 0); const tips = paid.reduce((n, b) => n + (b.paid.tip || 0), 0);
    const card = paid.filter((b) => /Card/.test(b.paid.method)).length, cash = paid.length - card;
    const best = paid.slice().sort((a, b) => (b.paid.bill + b.paid.tip) - (a.paid.bill + a.paid.tip))[0];
    const counts = {}; paid.forEach((b) => b.services.forEach((id) => { counts[id] = (counts[id] || 0) + 1; })); const fav = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    el.innerHTML = `<div class="spawrap"><div class="spahead"><div class="spalogo">📊</div><div><h2>Day sheet</h2><p>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></div>
      <div class="daygrid"><div><b>${list.length}</b><small>booked</small></div><div><b>${paid.length}</b><small>done and paid</small></div><div><b>£${taken}</b><small>money taken</small></div><div><b>🫙 £${tips}</b><small>tips</small></div>
        <div><b>💳 ${card}</b><small>paid by card</small></div><div><b>💷 ${cash}</b><small>paid by cash</small></div></div>
      ${best ? `<p class="spatip">⭐ Best customer: <b>${esc(best.name)}</b> (£${best.paid.bill + best.paid.tip})</p>` : ''}${fav ? `<p class="spatip">💅 Most popular: <b>${svc(fav[0]).name}</b></p>` : ''}
      <button class="donebtn" id="close">🔒 Close the spa for today</button></div>`;
    speak(`Today you took ${taken} pounds and ${tips} pounds in tips. ${paid.length} happy customers!`);
    $('#close', el).onclick = () => {
      const rec = { id: Date.now(), ts: Date.now(), job: 'spa', icon: '📊', style: 'report', heading: 'Spa Day Sheet', place: `${KID}'s Nail & Foot Spa`, jc: j.jc, who: null, patient: KID,
        rows: [['Appointments', `${list.length} booked, ${paid.length} paid`], ['Money taken', `£${taken}`], ['Tips', `🫙 £${tips}`], ['Paid by', `💳 ${card} card, 💷 ${cash} cash`]].concat(best ? [['Best customer', `⭐ ${best.name}`]] : []).concat(fav ? [['Most popular', svc(fav[0]).name]] : []),
        imgs: [], sign: null, stamp: 'SPA CLOSED', by: KID };
      const cl = PR.loadCases(); cl.unshift(rec); PR.saveCases(cl);
      const st = load(); st.bookings = st.bookings.filter((b) => b.date !== today()); save(st);
      sfx.win(); PR.viewer(rec, { onClose: () => go('#/job/spa', true) }); speak(`The spa is closed. Brilliant work today, ${KID}!`);
    };
  };

  /* =========================================================== the job */
  const D = JT.dress();
  D.nails = {
    intro: 'Paint the customer\'s nails! Pick a colour, a pattern and a sticker.', done: 'Gorgeous! I love my nails!',
    groups: [
      { key: 'c', name: 'Colour', swatch: true, opts: COLOURS.map((c) => [c]) },
      { key: 'p', name: 'Pattern', opts: PATTERNS.map((p) => [p[0], p[1]]) },
      { key: 's', name: 'Sticker', opts: STICKERS.map((s) => [s || 'none', s || '🚫']) },
    ],
    init: () => ({ c: '#ff4f9a', p: 'plain', s: 'none' }),
    draw(st) { const n = { c: st.c, p: st.p, s: st.s === 'none' ? '' : st.s }; return nailsSVG([n, n, n, n, n], false, null).replace('<svg ', '<svg class="sway" '); },
  };
  const job = { id: 'spa', name: 'Nail & Foot Spa', icon: '💅', person: '💅', jc: '#ff5fa2', place: 'Nail & Foot Spa',
    hi: `Welcome to ${KID}'s Nail and Foot Spa! Take bookings, pamper your customers, and take their money.`,
    acts: [
      { id: 'paint', type: 'dress', kind: 'nails', title: 'Paint the nails', icon: '💅' },
      { id: 'pedi', type: 'care', title: 'Give a pedicure', icon: '🦶', patients: ['👩', '👵', '👧', '👨', '🧔'], bg: '🛁 🫧 🌸',
        steps: [['Fill the foot bath.', '🛁'], ['Scrub the feet.', '🧽'], ['Dry them with a towel.', '🧺'], ['Paint the toenails.', '💅'], ['Give them a flower.', '🌸']], thanks: 'Ahhh, my feet feel amazing!' },
      { id: 'bubbles', type: 'tap', title: 'Pop the foot spa bubbles', icon: '🫧', target: '🫧', hit: '✨', count: 12, ground: '🛁 🦶 🛁', say: 'So many bubbles in the foot spa! Tap them to pop them!' },
    ] };
  EX.addJob(job, [
    { id: 'book', type: 'spabook', title: 'Appointment book', icon: '📅' },
    { id: 'treat', type: 'spatreat', title: 'Treatment room', icon: '🧖' },
    { id: 'pay', type: 'spapay', title: 'Take payment', icon: '💳' },
    { id: 'design', type: 'spadesign', title: 'Nail design studio', icon: '🎨' },
    { id: 'menu', type: 'board', title: 'Nail design menu', icon: '📖', heading: 'Nail & Spa Menu', items: [['💅', 'Classic colour', '£5'], ['✨', 'Glitter nails', '£7'], ['🤍', 'French tips', '£8'], ['🌸', 'Flower art', '£10'], ['🌈', 'Rainbow nails', '£10'], ['💎', 'Gems and jewels', '£12'], ['🦶', 'Pedicure', '£8'], ['👑', 'Deluxe foot spa', '£12']] },
    { id: 'dryer', type: 'spadryer', title: 'UV nail dryer', icon: '💡' },
    { id: 'music', type: 'spamusic', title: 'Relaxing spa music', icon: '🎵' },
    { id: 'relax', type: 'sparelax', title: 'Relax room', icon: '🥒' },
    { id: 'voucher', type: 'form', style: 'voucher', title: 'Gift vouchers', icon: '🎁', heading: 'Spa Gift Voucher', who: 'For', stamp: 'GIFT VOUCHER',
      fields: [{ k: 'Treat', pick: SERVICES.map((s) => [s.name, s.icon]), multi: true }, { k: 'Worth', pick: [['£5', '💷'], ['£10', '💷'], ['£20', '💷'], ['A whole spa day', '👑']] }, { k: 'Message', text: true }], signLabel: 'From' },
    { id: 'day', type: 'spaday', title: 'Day sheet', icon: '📊' },
  ], { waiting: true, title: 'Nail Technician', facts: ['Nail technicians paint, shape and care for nails.', 'Fingernails grow about three millimetres a month. Toenails grow even slower!', 'A UV lamp is used to set gel nail polish so it is hard and shiny.'],
    calls: [`Hello, can I book a manicure at ${KID}'s Nail and Foot Spa, please?`, 'My feet are so tired! Do you have a foot spa today?', 'Can I buy a gift voucher for my mum?', 'I chipped my nail polish! Can you fix it?'] });
  // put the spa at the front of Shyla's job list (after Santa's Workshop if it is showing)
  const jobs = JT.jobs(), i = jobs.findIndex((x) => x.id === 'spa');
  if (i > 0) { const [sp] = jobs.splice(i, 1); jobs.splice(jobs[0] && jobs[0].id === 'xmas' ? 1 : 0, 0, sp); }
})();
