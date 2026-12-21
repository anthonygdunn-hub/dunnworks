/* Job Town — second batch of jobs: footballer, dance teacher, pop star, magician, train/bus driver,
 * ice cream van, librarian, bin collector, detective, dinosaur hunter, pirate, superhero,
 * TV weather and news, pet groomer, baker, gardener. Loaded after engine.js, pretend.js and extras.js. */
(function () {
  'use strict';
  const JT = window.JT, PR = window.JTPretend, EX = window.JTExtras;
  const { C, KID, P, speak, hush, sfx, esc, go, pick, rand, shuffle, wait } = JT;
  const $ = (s, r = document) => r.querySelector(s);
  const G = EX.games, T = PR.types, D = JT.dress();
  const SKINS = ['#f9d7c0', '#eab38f', '#c98a5e', '#8d5a3b', '#5e3a24'];
  const YESNO = [['Yes', '✅'], ['No', '❌']];
  const STARS = [['1 star', '⭐'], ['2 stars', '⭐⭐'], ['3 stars', '⭐⭐⭐']];
  const PAID = [['Cash', '💷'], ['Card', '💳'], ['Buttons', '🔘'], ['Hugs', '🤗']];
  const dots = (n, on = 0) => Array.from({ length: n }, (_, k) => `<span class="dot ${k < on ? 'on' : ''}"></span>`).join('');
  const cert = (heading, reasons, stamp) => ({ id: 'cert', type: 'form', style: 'certificate', title: heading, icon: '🏅', heading, who: 'Who gets it?', stamp, fields: [{ k: 'For', pick: reasons }] });

  /* ---------- little sound helpers ---------- */
  function noise(len = 1.2, vol = 0.18, freq = 1200) {
    const ac = JT.audio(); if (!ac) return;
    const buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.buffer = buf; s.connect(f).connect(g).connect(ac.destination); s.start();
  }
  const cheer = () => { noise(1.6, 0.22, 900); setTimeout(() => noise(1.2, 0.15, 1500), 200); };
  function tune(notes, step = 0.22, type = 'triangle') {
    const ac = JT.audio(); if (!ac) return;
    notes.forEach((n, i) => { if (!n) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = n; const t = ac.currentTime + i * step;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.95); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + step); });
  }
  const CHIME = [659, 523, 587, 392, 0, 392, 587, 659, 523];
  const ICECREAM_TUNE = [392, 523, 587, 659, 698, 659, 587, 494, 392, 440, 494, 523, 440, 440, 415, 440, 494, 415, 330]; // Greensleeves (traditional)

  /* =========================================================== new dress-up kinds */
  const swatch = (list) => list.map((c) => [c]);
  D.icecream = {
    intro: 'A customer wants an ice cream! Pick the cone, the flavours and the toppings.', done: 'Mmm! That is the best ice cream ever!',
    groups: [
      { key: 'cone', name: 'Cone or cup', opts: [['cone', '🍦'], ['cup', '🥣']] },
      { key: 'scoops', name: 'How many scoops?', opts: [['1', '1️⃣'], ['2', '2️⃣'], ['3', '3️⃣']] },
      { key: 'flavour', name: 'Flavour', swatch: true, opts: swatch(['#ffb6c1', '#7b4a2a', '#fff3c4', '#9be3b5', '#8fb8ff', '#ffd36e']) },
      { key: 'top', name: 'Toppings', multi: true, opts: [['🍒', '🍒'], ['✨', '✨'], ['🍫', '🍫'], ['🍓', '🍓'], ['🌈', '🌈']] },
    ],
    init: () => ({ cone: 'cone', scoops: '2', flavour: '#ffb6c1', top: [] }),
    draw(s) {
      const n = +s.scoops; let sc = '';
      for (let k = 0; k < n; k++) sc += `<circle cx="${100 + (k % 2 ? 6 : -6) * (k ? 1 : 0)}" cy="${118 - k * 34}" r="34" fill="${s.flavour}" stroke="rgba(0,0,0,.1)" stroke-width="3"/>`;
      const top = 118 - (n - 1) * 34 - 30;
      const tops = s.top.map((t, k) => `<text x="${80 + k * 12}" y="${top - (k % 2) * 8}" font-size="26" text-anchor="middle">${t}</text>`).join('');
      const base = s.cone === 'cone'
        ? '<path d="M66,140 L134,140 L100,240 Z" fill="#e9b872" stroke="#c98d43" stroke-width="4"/><path d="M76,160 L124,200 M124,160 L84,214 M90,140 L118,228 M110,140 L84,212" stroke="#c98d43" stroke-width="3"/>'
        : '<path d="M56,140 L144,140 L132,210 L68,210 Z" fill="#ff8fab" stroke="#d0637f" stroke-width="4"/>';
      return `<svg viewBox="0 0 200 250" role="img" aria-label="Ice cream"><g class="sway">${base}${sc}${tops}</g></svg>`;
    },
  };
  D.hero = {
    intro: 'Design your superhero! Pick the mask, the cape and the badge.', done: 'Up, up and away! What a brilliant superhero!',
    groups: [
      { key: 'mask', name: 'Mask colour', swatch: true, opts: swatch(['#e53935', '#1e88e5', '#111111', '#8e24aa', '#43a047', '#ffb300']) },
      { key: 'cape', name: 'Cape colour', swatch: true, opts: swatch(['#c62828', '#1565c0', '#6a1b9a', '#2e7d32', '#ff6f00', '#ad1457']) },
      { key: 'suit', name: 'Suit colour', swatch: true, opts: swatch(['#1e88e5', '#e53935', '#212121', '#fdd835', '#00897b', '#f48fb1']) },
      { key: 'logo', name: 'Badge', opts: [['⚡', '⚡'], ['⭐', '⭐'], ['❤️', '❤️'], ['🔥', '🔥'], ['💎', '💎'], ['🦁', '🦁']] },
    ],
    init: () => ({ mask: '#e53935', cape: '#c62828', suit: '#1e88e5', logo: '⚡', skin: pick(SKINS) }),
    draw(s) {
      return `<svg viewBox="0 0 200 260" role="img" aria-label="Superhero"><g class="sway">
        <path d="M60,90 Q100,80 140,90 L170,240 Q100,225 30,240 Z" fill="${s.cape}"/>
        <rect x="66" y="96" width="68" height="96" rx="22" fill="${s.suit}"/>
        <rect x="40" y="100" width="22" height="70" rx="11" fill="${s.suit}" transform="rotate(25 51 100)"/><rect x="138" y="100" width="22" height="70" rx="11" fill="${s.suit}" transform="rotate(-25 149 100)"/>
        <rect x="72" y="186" width="24" height="56" rx="10" fill="${s.suit}"/><rect x="104" y="186" width="24" height="56" rx="10" fill="${s.suit}"/>
        <circle cx="100" cy="58" r="40" fill="${s.skin}"/><rect x="62" y="44" width="76" height="22" rx="11" fill="${s.mask}"/>
        <circle cx="84" cy="55" r="6" fill="#fff"/><circle cx="116" cy="55" r="6" fill="#fff"/><path d="M86,76 Q100,88 114,76" stroke="#2b2250" stroke-width="5" fill="none" stroke-linecap="round"/>
        <circle cx="100" cy="132" r="22" fill="#fff"/><text x="100" y="142" font-size="28" text-anchor="middle">${s.logo}</text></g></svg>`;
    },
  };
  D.dog = {
    intro: 'A dog has come in for a pamper! Pick the fur colour, the haircut and something fancy.', done: 'Woof woof! I look so handsome!',
    groups: [
      { key: 'fur', name: 'Fur colour', swatch: true, opts: swatch(['#c69c6d', '#ffffff', '#3b2414', '#f2c94c', '#9e9e9e', '#ffb6c1']) },
      { key: 'cut', name: 'Haircut', opts: [['fluffy', '☁️'], ['short', '✂️'], ['poodle', '🎀']] },
      { key: 'extra', name: 'Something fancy', opts: [['none', '🚫'], ['🎀', '🎀'], ['👑', '👑'], ['🌸', '🌸'], ['⭐', '⭐']] },
    ],
    init: () => ({ fur: '#c69c6d', cut: 'fluffy', extra: 'none' }),
    draw(s) {
      const puffs = s.cut === 'fluffy' ? [[60, 70], [100, 50], [140, 70], [50, 110], [150, 110]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="26" fill="${s.fur}" stroke="rgba(0,0,0,.08)" stroke-width="3"/>`).join('')
        : s.cut === 'poodle' ? `<circle cx="100" cy="46" r="30" fill="${s.fur}" stroke="rgba(0,0,0,.08)" stroke-width="3"/><circle cx="40" cy="120" r="22" fill="${s.fur}"/><circle cx="160" cy="120" r="22" fill="${s.fur}"/>` : '';
      return `<svg viewBox="0 0 200 220" role="img" aria-label="Dog"><g class="sway">${puffs}
        <ellipse cx="46" cy="110" rx="22" ry="44" fill="${s.fur}" stroke="rgba(0,0,0,.15)" stroke-width="3" transform="rotate(15 46 110)"/>
        <ellipse cx="154" cy="110" rx="22" ry="44" fill="${s.fur}" stroke="rgba(0,0,0,.15)" stroke-width="3" transform="rotate(-15 154 110)"/>
        <ellipse cx="100" cy="115" rx="62" ry="66" fill="${s.fur}" stroke="rgba(0,0,0,.12)" stroke-width="3"/>
        <ellipse cx="100" cy="148" rx="34" ry="26" fill="#fff" opacity=".7"/><circle cx="78" cy="104" r="8" fill="#2b2250"/><circle cx="122" cy="104" r="8" fill="#2b2250"/>
        <ellipse cx="100" cy="136" rx="14" ry="10" fill="#2b2250"/><path d="M100,146 Q100,160 88,162 M100,146 Q100,160 112,162" stroke="#2b2250" stroke-width="4" fill="none"/>
        <ellipse cx="100" cy="168" rx="8" ry="10" fill="#ff6f91"/>
        ${s.extra === 'none' ? '' : `<text x="${s.extra === '👑' ? 100 : 140}" y="${s.extra === '👑' ? 40 : 62}" font-size="40" text-anchor="middle">${s.extra}</text>`}</g></svg>`;
    },
  };
  D.cake = {
    intro: 'Decorate a cake! Pick the sponge, the icing, the toppings and the candles.', done: 'Happy birthday! What a delicious cake!',
    groups: [
      { key: 'sponge', name: 'Sponge', swatch: true, opts: swatch(['#f7d794', '#7b4a2a', '#ffb6c1', '#c5e1a5']) },
      { key: 'icing', name: 'Icing', swatch: true, opts: swatch(['#ffffff', '#ff8fab', '#8fb8ff', '#ffe082', '#b39ddb', '#4e342e']) },
      { key: 'top', name: 'Toppings', multi: true, opts: [['🍓', '🍓'], ['🍒', '🍒'], ['🍫', '🍫'], ['✨', '✨'], ['🍬', '🍬']] },
      { key: 'candles', name: 'Candles', opts: [['0', '0️⃣'], ['1', '1️⃣'], ['3', '3️⃣'], ['6', '6️⃣'], ['7', '7️⃣']] },
    ],
    init: () => ({ sponge: '#f7d794', icing: '#ff8fab', top: [], candles: '3' }),
    draw(s) {
      const n = +s.candles; let c = '';
      for (let k = 0; k < n; k++) { const x = 100 + (k - (n - 1) / 2) * (110 / Math.max(n, 1)); c += `<rect x="${x - 4}" y="44" width="8" height="30" rx="3" fill="${['#ff4f9a', '#3fb6f0', '#ffd23f', '#7cb342'][k % 4]}"/><ellipse class="flame" cx="${x}" cy="38" rx="6" ry="10" fill="#ffb300"/>`; }
      const tops = s.top.map((t, k) => [0, 1, 2].map((q) => `<text x="${50 + ((k * 3 + q) * 23) % 110}" y="${92 + (q % 2) * 6}" font-size="20" text-anchor="middle">${t}</text>`).join('')).join('');
      return `<svg viewBox="0 0 200 230" role="img" aria-label="Cake"><g class="sway"><ellipse cx="100" cy="212" rx="90" ry="12" fill="#ddd"/>
        <rect x="28" y="140" width="144" height="68" rx="12" fill="${s.sponge}"/><rect x="40" y="80" width="120" height="66" rx="12" fill="${s.sponge}"/>
        <path d="M40,90 Q40,78 52,78 L148,78 Q160,78 160,90 L160,100 Q150,112 140,100 Q130,112 120,100 Q110,112 100,100 Q90,112 80,100 Q70,112 60,100 Q50,112 40,100Z" fill="${s.icing}"/>
        <path d="M28,150 Q28,138 40,138 L160,138 Q172,138 172,150 L172,160 Q160,172 150,160 Q140,172 130,160 Q120,172 110,160 Q100,172 90,160 Q80,172 70,160 Q60,172 50,160 Q40,172 28,160Z" fill="${s.icing}"/>
        ${tops}${c}</g></svg>`;
    },
  };

  /* =========================================================== new games */
  // Penalty shoot-out
  G.penalty = function (el, j, a, finish) {
    const shots = 5; let n = 0, goals = 0, busy = false;
    el.innerHTML = `<div class="counter" id="ps">⚽ 0 / ${shots}</div><div class="pitch"><div class="goal" id="gl">
      ${[0, 1, 2, 3, 4, 5].map((z) => `<button class="zone" data-z="${z}" aria-label="Shoot here"></button>`).join('')}<div class="keeper" id="kp">🧤</div></div>
      <div class="ball" id="bl">⚽</div></div><div class="dots">${dots(shots)}</div>`;
    const kp = $('#kp', el), bl = $('#bl', el), gl = $('#gl', el);
    speak('Penalty shoot-out! Tap where you want to shoot.');
    gl.onclick = async (e) => {
      const z = e.target.closest('.zone'); if (!z || busy) return; busy = true;
      const zi = +z.dataset.z, col = zi % 3, row = Math.floor(zi / 3);
      const dive = Math.random() < 0.3 ? col : rand(3);
      const gr = gl.getBoundingClientRect(), br = bl.getBoundingClientRect();
      const tx = gr.left + gr.width * (col + 0.5) / 3 - (br.left + br.width / 2), ty = gr.top + gr.height * (row + 0.5) / 2 - (br.top + br.height / 2);
      bl.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${tx}px,${ty}px) scale(.55) rotate(720deg)` }], { duration: 650, easing: 'ease-out', fill: 'forwards' });
      kp.style.left = (dive * 33.3 + 16.6) + '%';
      await wait(700);
      const saved = dive === col;
      if (saved) { sfx.oops(); speak(pick(['Saved! Unlucky!', 'Ooh, the keeper saved it!'])); }
      else { goals++; cheer(); speak(pick(['GOAL! What a strike!', 'GOAL! Top corner!', 'GOOOAL!'])); }
      el.querySelectorAll('.dot')[n].classList.add('on'); n++;
      $('#ps', el).textContent = `⚽ ${goals} goal${goals === 1 ? '' : 's'} · ${n} / ${shots}`;
      await wait(1500); bl.getAnimations().forEach((x) => x.cancel()); kp.style.left = '50%'; busy = false;
      if (n >= shots) { speak(`You scored ${goals} out of ${shots}!`); await wait(1500); finish(1); }
    };
  };

  // Copy the moves (Simon says)
  G.simon = function (el, j, a, finish) {
    const MOVES = a.moves; const rounds = 4; let r = 0, seq = [], pos = 0, busy = true;
    el.innerHTML = `<div class="counter" id="sc">Watch me!</div><div class="simon">${MOVES.map((m, k) => `<button class="smv" data-k="${k}" style="--mc:${m[2]}"><span>${m[1]}</span>${m[0]}</button>`).join('')}</div><div class="dots">${dots(rounds)}</div>`;
    const btns = el.querySelectorAll('.smv');
    const flash = async (k) => { btns[k].classList.add('lit'); speak(MOVES[k][0] + '!', { quiet: true }); tune([MOVES[k][3]], 0.35); await wait(800); btns[k].classList.remove('lit'); await wait(250); };
    const play = async () => { busy = true; $('#sc', el).textContent = '👀 Watch!'; await wait(700); for (const k of seq) await flash(k); $('#sc', el).textContent = '👉 Your turn!'; speak('Your turn! Copy the moves.', { quiet: true }); pos = 0; busy = false; };
    const nextRound = () => { seq = Array.from({ length: r + 2 }, () => rand(MOVES.length)); play(); };
    el.querySelector('.simon').onclick = async (e) => {
      const b = e.target.closest('.smv'); if (!b || busy) return; const k = +b.dataset.k;
      b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 250); tune([MOVES[k][3]], 0.25);
      if (k !== seq[pos]) { sfx.oops(); speak('Oops! Watch again.'); await wait(1200); return play(); }
      pos++;
      if (pos >= seq.length) { busy = true; sfx.good(); speak(pick(['Brilliant dancing!', 'Perfect!', 'You remembered them all!'])); el.querySelectorAll('.dot')[r].classList.add('on'); r++; await wait(1400); if (r >= rounds) finish(1); else nextRound(); }
    };
    speak('Watch the moves, then copy them!'); setTimeout(nextRound, 1200);
  };

  // Find the rabbit under the hat
  G.cups = function (el, j, a, finish) {
    const rounds = 3; let r = 0, busy = true, prize = 1;
    el.innerHTML = `<div class="counter" id="cc">🎩 Watch the rabbit!</div><div class="cups" id="cu">${[0, 1, 2].map((k) => `<button class="cup" data-k="${k}" style="left:${k * 33.3}%"><span class="hat">🎩</span><span class="prize">🐰</span></button>`).join('')}</div><div class="dots">${dots(rounds)}</div>`;
    const cups = [...el.querySelectorAll('.cup')];
    let order = [0, 1, 2]; // order[k] = slot of cup k
    const place = () => cups.forEach((c, k) => { c.style.left = order[k] * 33.3 + '%'; });
    const round = async () => {
      busy = true; prize = rand(3); cups.forEach((c, k) => { c.classList.toggle('has', k === prize); c.classList.add('up'); });
      $('#cc', el).textContent = '🐰 Watch the rabbit!'; speak('Watch the rabbit very carefully!'); await wait(1600);
      cups.forEach((c) => c.classList.remove('up')); await wait(500);
      const moves = 5 + r * 2; const speed = Math.max(320, 600 - r * 120);
      cups.forEach((c) => (c.style.transitionDuration = speed + 'ms'));
      for (let m = 0; m < moves; m++) { const x = rand(3); let y = rand(3); if (y === x) y = (x + 1) % 3; const a1 = order.indexOf(x), b1 = order.indexOf(y); [order[a1], order[b1]] = [order[b1], order[a1]]; place(); sfx.pop(); await wait(speed + 60); }
      $('#cc', el).textContent = '🪄 Where is the rabbit?'; speak('Abracadabra! Where is the rabbit?'); busy = false;
    };
    el.querySelector('#cu').onclick = async (e) => {
      const c = e.target.closest('.cup'); if (!c || busy) return; busy = true;
      const k = +c.dataset.k; cups.forEach((x) => x.classList.add('up'));
      if (k === prize) { sfx.win(); speak('Ta-da! You found the rabbit!'); } else { sfx.oops(); speak('Oh! The rabbit was over here!'); }
      el.querySelectorAll('.dot')[r].classList.add('on'); r++; await wait(2000);
      if (r >= rounds) finish(1); else round();
    };
    setTimeout(round, 600);
  };

  // Sort the recycling
  const BINS = [['Paper', '🟦', '#1e88e5'], ['Plastic and cans', '🟨', '#fbc02d'], ['Glass', '🟩', '#43a047'], ['Food', '🟫', '#795548'], ['Rubbish', '⬛', '#424242']];
  const SORTS = [['a newspaper', '📰', 0], ['a cardboard box', '📦', 0], ['an envelope', '✉️', 0], ['a plastic bottle', '🧴', 1], ['a drinks can', '🥫', 1], ['a yoghurt pot', '🥛', 1],
    ['a glass jar', '🫙', 2], ['a glass bottle', '🍾', 2], ['a banana peel', '🍌', 3], ['an apple core', '🍎', 3], ['egg shells', '🥚', 3], ['a crisp packet', '🍟', 4], ['a nappy', '🧷', 4]];
  G.sort = function (el, j, a, finish) {
    const rounds = 6; let r = 0, busy = false; const list = shuffle(SORTS).slice(0, rounds);
    el.innerHTML = `<div class="board" id="sb"></div><div class="bins">${BINS.map((b, k) => `<button class="bin" data-k="${k}" style="--bc:${b[2]}"><span>🗑️</span>${b[0]}</button>`).join('')}</div><div class="dots">${dots(rounds)}</div>`;
    const show = () => { const it = list[r]; $('#sb', el).innerHTML = `<div><div class="pic">${it[1]}</div><div style="font-size:28px;font-weight:800">${it[0]}</div></div>`; speak(`Which bin does ${it[0]} go in?`); busy = false; };
    el.querySelector('.bins').onclick = async (e) => {
      const b = e.target.closest('.bin'); if (!b || busy) return; const it = list[r];
      if (+b.dataset.k === it[2]) { busy = true; sfx.good(); b.classList.add('right'); speak(`Yes! ${it[0]} goes in ${BINS[it[2]][0].toLowerCase()}.`); el.querySelectorAll('.dot')[r].classList.add('on'); r++; await wait(1700); b.classList.remove('right'); if (r >= rounds) finish(rounds); else show(); }
      else { sfx.oops(); b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 500); speak('Not that bin. Try again!'); }
    };
    show();
  };

  // Dig for bones or treasure
  G.dig = function (el, j, a, finish) {
    const N = 20, hide = shuffle([...Array(N).keys()]); const prizeAt = new Set(hide.slice(0, a.count)); let found = 0, busy = false;
    el.innerHTML = `<div class="counter" id="dc">${a.find} 0 / ${a.count}</div><div class="digbox" style="--sand:${a.sand || '#e8c98c'}">${[...Array(N).keys()].map((k) => `<button class="dtile" data-k="${k}"></button>`).join('')}</div>`;
    speak(a.say);
    el.querySelector('.digbox').onclick = async (e) => {
      const t = e.target.closest('.dtile'); if (!t || t.classList.contains('dug') || busy) return;
      t.classList.add('dug'); const k = +t.dataset.k;
      if (prizeAt.has(k)) { t.textContent = a.find; sfx.good(); found++; $('#dc', el).textContent = `${a.find} ${found} / ${a.count}`; speak(pick(a.cheers)); }
      else { t.textContent = pick(a.junk); sfx.pop(); }
      if (found >= a.count) { busy = true; await wait(800); speak(a.done); const big = document.createElement('div'); big.className = 'digwin'; big.textContent = a.reveal; el.appendChild(big); await wait(2500); finish(1); }
    };
  };

  // Grow a plant
  G.grow = function (el, j, a, finish) {
    const rounds = 2; let r = 0;
    const plant = () => {
      const flower = pick(['🌻', '🌷', '🌹', '🌼', '🍅', '🥕']); let stage = 0, water = 0;
      el.innerHTML = `<div class="scene growbox"><div class="sun" id="sun">☀️</div><div class="rain" id="rn"></div><div class="plant" id="pl">🟫</div></div>
        <div class="tools"><button class="tool" data-t="seed">🌰</button><button class="tool" data-t="water">💧</button><button class="tool" data-t="sun">☀️</button></div><div class="dots">${dots(rounds, r)}</div>`;
      const pl = $('#pl', el); const say = ['Plant the seed in the soil.', 'Water the seed. Tap the water three times!', 'Now it needs some sunshine!'];
      speak(say[0]);
      el.querySelector('.tools').onclick = async (e) => {
        const b = e.target.closest('.tool'); if (!b) return; const t = b.dataset.t;
        const want = ['seed', 'water', 'sun'][stage];
        if (t !== want) { sfx.oops(); speak('Not yet! ' + say[stage]); return; }
        sfx.good();
        if (t === 'seed') { pl.textContent = '🌰'; stage = 1; speak(say[1]); }
        else if (t === 'water') { water++; const rn = $('#rn', el); rn.classList.remove('go'); void rn.offsetWidth; rn.classList.add('go'); pl.textContent = water >= 2 ? '🌱' : '🌰'; if (water >= 3) { stage = 2; speak(say[2]); } }
        else { $('#sun', el).classList.add('shine'); pl.textContent = '🌿'; await wait(800); pl.textContent = flower; pl.classList.add('bloom'); speak(`Wow! It grew into a beautiful ${({ '🌻': 'sunflower', '🌷': 'tulip', '🌹': 'rose', '🌼': 'daisy', '🍅': 'tomato plant', '🥕': 'carrot' })[flower]}!`); r++; await wait(2400); if (r >= rounds) finish(1); else plant(); }
      };
    };
    plant();
  };

  /* =========================================================== new pretend gadgets */
  T.scoreboard = function (el, j) {
    const st = { h: 0, a: 0 };
    const d = PR.full(j, 'dark', `<div class="score"><div class="steam"><input class="sname" value="Home" maxlength="12"><b id="sh">0</b><div><button class="sbtn" data-s="h" data-d="1">➕</button><button class="sbtn" data-s="h" data-d="-1">➖</button></div></div>
      <div class="sdash">–</div><div class="steam"><input class="sname" value="Away" maxlength="12"><b id="sa">0</b><div><button class="sbtn" data-s="a" data-d="1">➕</button><button class="sbtn" data-s="a" data-d="-1">➖</button></div></div></div>`,
      PR.fbtn('whistle', '📢', 'Whistle') + PR.fbtn('cheer', '🙌', 'Crowd cheer') + PR.fbtn('reset', '🔄', 'New match'));
    d.querySelector('.score').onclick = (e) => {
      const b = e.target.closest('.sbtn'); if (!b) return; const s = b.dataset.s; st[s] = Math.max(0, st[s] + +b.dataset.d);
      d.querySelector('#sh').textContent = st.h; d.querySelector('#sa').textContent = st.a;
      if (+b.dataset.d > 0) { cheer(); const names = d.querySelectorAll('.sname'); speak(`Goal for ${names[s === 'h' ? 0 : 1].value}! ${st.h}, ${st.a}.`); }
    };
    const whistle = () => tune([2900, 0, 2900], 0.18, 'sine');
    PR.onBar(d, { whistle, cheer, reset: () => { st.h = st.a = 0; d.querySelector('#sh').textContent = 0; d.querySelector('#sa').textContent = 0; whistle(); speak('Kick off!'); } });
    speak('Keep the score! Tap plus when someone scores a goal.');
  };

  T.disco = function (el, j, t) {
    let on = false, tick = 0, bpm = 110, beat = 0;
    const d = PR.full(j, 'dark discobox', `<div class="discolights" id="dl"></div>${t.stage ? '<div class="spot"></div>' : ''}<div class="dstar">${t.stage ? '🎤' : '🪩'}</div><div class="dmsg" id="dm">${t.stage ? 'On stage!' : 'Disco!'}</div>`,
      PR.fbtn('play', '▶️', 'Music') + PR.fbtn('freeze', '🧊', 'Freeze!') + PR.fbtn('slow', '🐢', 'Slower') + PR.fbtn('fast', '🐇', 'Faster') + PR.fbtn('cheer', '🙌', 'Cheer'));
    const ac = () => JT.audio();
    const kick = () => { const a = ac(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(140, a.currentTime); o.frequency.exponentialRampToValueAtTime(40, a.currentTime + 0.15); g.gain.setValueAtTime(0.5, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.2); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.2); };
    const BASS = [110, 110, 147, 131];
    const step = () => {
      const a = ac(); if (beat % 2 === 0) kick(); else noise(0.05, 0.08, 6000);
      if (a && beat % 2 === 0) { const o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = BASS[Math.floor(beat / 2) % 4]; g.gain.setValueAtTime(0.05, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.25); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.26); }
      d.querySelector('#dl').style.background = ['#ff4f9a', '#3fb6f0', '#ffd23f', '#7cb342', '#9b5cff'][beat % 5]; beat++;
    };
    const start = () => { if (on) return; on = true; tick = setInterval(step, 60000 / bpm / 2); d.querySelector('#dm').textContent = '🎶 Dance!'; d.querySelector('[data-b=play]').innerHTML = '<span>⏸️</span>Stop'; };
    const stop = () => { on = false; clearInterval(tick); d.querySelector('[data-b=play]').innerHTML = '<span>▶️</span>Music'; };
    PR.onLeave(stop);
    PR.onBar(d, {
      play: () => (on ? stop() : start()),
      freeze: () => { stop(); d.querySelector('#dm').textContent = '🧊 FREEZE!'; speak('FREEZE! Don\'t move!'); },
      slow: () => { bpm = Math.max(70, bpm - 20); if (on) { stop(); start(); } speak('Slower!', { quiet: true }); },
      fast: () => { bpm = Math.min(170, bpm + 20); if (on) { stop(); start(); } speak('Faster!', { quiet: true }); },
      cheer: () => { cheer(); speak(t.stage ? 'The crowd goes wild!' : 'Woo hoo!', { quiet: true }); },
    });
    speak(t.stage ? 'You are on stage! Press music and start singing!' : 'Press music to dance. Press freeze for musical statues!');
  };

  const SUITS = [['♥', '#e53935'], ['♦', '#e53935'], ['♠', '#111'], ['♣', '#111']], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  T.cardtrick = function (el, j) {
    let card = null;
    const d = PR.full(j, 'dark magicbox', '<div class="sparkles" id="sp"></div><div class="pcard back" id="pc"><span></span></div>', PR.fbtn('pick', '🃏', 'Pick a card') + PR.fbtn('magic', '🪄', 'Abracadabra!') + PR.fbtn('show', '✨', 'Is this your card?'));
    const pc = d.querySelector('#pc');
    const showCard = (c) => { pc.className = 'pcard flip'; pc.innerHTML = `<span style="color:${c[1]}">${c[0]}<br>${c[2]}</span>`; };
    PR.onBar(d, {
      pick: () => { card = [pick(RANKS), pick(SUITS)[1], pick(SUITS)[0]]; const s = SUITS.find((x) => x[0] === card[2]); card[1] = s[1]; showCard(card); sfx.pop(); speak('Show your audience the card. Then hide it!'); setTimeout(() => { pc.className = 'pcard back'; pc.innerHTML = '<span></span>'; }, 3500); },
      magic: () => { const sp = d.querySelector('#sp'); sp.classList.remove('go'); void sp.offsetWidth; sp.classList.add('go'); tune([784, 988, 1175, 1568], 0.12, 'sine'); speak('Abracadabra! Hocus pocus!'); pc.classList.add('shuffle'); setTimeout(() => pc.classList.remove('shuffle'), 900); },
      show: () => { if (!card) { speak('Pick a card first!'); return; } showCard(card); sfx.win(); speak('Is THIS your card?'); },
    });
    speak('You are the magician! Pick a card, show it, then do the magic.');
  };

  T.announce = function (el, j, t) {
    const d = PR.full(j, 'light', `<div class="annc"><div class="speakerbox">📢</div><div class="alist">${t.lines.map((l, k) => `<button class="aline" data-k="${k}"><span>${l[0]}</span>${esc(l[1])}</button>`).join('')}</div></div>`,
      t.tune ? PR.fbtn('tune', '🎵', 'Play the tune') : '');
    d.querySelector('.alist').onclick = (e) => { const b = e.target.closest('.aline'); if (!b) return; tune(CHIME.slice(0, 4), 0.25, 'sine'); setTimeout(() => speak(t.lines[+b.dataset.k][1], { quiet: true }), 1100); };
    if (t.tune) PR.onBar(d, { tune: () => tune(ICECREAM_TUNE, 0.28, 'square') });
    speak('Tap an announcement to say it to your passengers!');
  };

  const HEROES = [['a brave little dragon', '🐉'], ['a clever rabbit', '🐰'], ['a tiny robot', '🤖'], ['a sparkly unicorn', '🦄'], ['a friendly monster', '👾'], ['a cheeky monkey', '🐒']];
  const PLACES = [['a dark, spooky forest', '🌲'], ['the bottom of the sea', '🌊'], ['a castle in the clouds', '🏰'], ['outer space', '🚀'], ['a giant sweet shop', '🍭'], ['a snowy mountain', '🏔️']];
  T.story = function (el, j) {
    const st = {};
    const d = PR.full(j, 'light', '<div class="storybox" id="sbx"></div>');
    const box = d.querySelector('#sbx');
    const choose = (title, list, key, next) => {
      box.innerHTML = `<h2>${title}</h2><div class="choices">${list.map((x, k) => `<button class="choice" style="animation-delay:${k * 60}ms" data-k="${k}">${x[1]}</button>`).join('')}</div>`;
      speak(title); box.querySelector('.choices').onclick = (e) => { const b = e.target.closest('.choice'); if (!b) return; sfx.pop(); st[key] = list[+b.dataset.k]; next(); };
    };
    const tell = () => {
      const [h, he] = st.hero, [p, pe] = st.place, h1 = h.replace(/^a /, '');
      const pages = [[he, `Once upon a time, there was ${h} who lived in ${p}.`], [pe, `One day, the ${h1} heard a strange noise. Bump! Bump! Bump!`],
        ['🔍', `The ${h1} crept closer and found a lost little ${pick(['puppy', 'kitten', 'penguin', 'owl'])}, crying all alone.`],
        ['🤗', `"Don't worry," said the ${h1}. "I will help you find your way home."`], ['🏠', `And they walked all the way home together, and became best friends forever. The end!`]];
      let i = 0;
      const page = () => {
        box.innerHTML = `<div class="spage"><div class="sem2">${pages[i][0]}</div><p>${esc(pages[i][1])}</p></div><div class="winbtns"><button class="main" id="nx">${i < pages.length - 1 ? '➡️ Turn the page' : '📚 Another story'}</button><button id="rd">🗣️ Read it again</button></div>`;
        speak(pages[i][1]);
        box.querySelector('#rd').onclick = () => speak(pages[i][1]);
        box.querySelector('#nx').onclick = () => { sfx.pop(); if (i < pages.length - 1) { i++; page(); } else start(); };
      };
      page();
    };
    const start = () => choose('Who is the story about?', HEROES, 'hero', () => choose('Where do they live?', PLACES, 'place', tell));
    start();
  };

  T.lens = function (el, j, t) {
    const d = PR.full(j, 'dark lensbox', `<div class="lens ${t.mode}"><video id="lv" playsinline autoplay muted></video><div class="lmsg" id="lm">Asking to use the camera…</div></div>`, PR.fbtn('zin', '➕', 'Zoom in') + PR.fbtn('zout', '➖', 'Zoom out'));
    let stream = null, z = 2; const v = d.querySelector('#lv');
    PR.onLeave(() => { if (stream) stream.getTracks().forEach((x) => x.stop()); });
    const setZ = () => { v.style.transform = `scale(${z})`; };
    PR.onBar(d, { zin: () => { z = Math.min(4, z + 0.5); setZ(); }, zout: () => { z = Math.max(1, z - 0.5); setZ(); } });
    if (!navigator.mediaDevices) { d.querySelector('#lm').textContent = 'This iPad cannot open the camera here.'; return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then((s) => { stream = s; v.srcObject = s; setZ(); d.querySelector('#lm').remove(); speak(t.mode === 'spyglass' ? 'Ahoy! Look through your spyglass. Can you see any treasure?' : 'Look through your magnifying glass for clues!'); })
      .catch(() => { d.querySelector('#lm').textContent = 'Ask a grown-up to allow the camera.'; });
  };

  const WEATHERS = [['sunny', '☀️'], ['cloudy', '☁️'], ['rainy', '🌧️'], ['stormy', '⛈️'], ['snowy', '❄️'], ['windy', '💨'], ['rainbows', '🌈']];
  T.weather = function (el, j) {
    const places = [['Bordon', 0], ['London', 1], ['Scotland', 4], ['The beach', 0], ['The mountains', 3], ["Grandma's house", 2]];
    const d = PR.full(j, 'light', `<div class="wmap"><h2>Today's weather</h2><div class="wgrid">${places.map(([n, w], k) => `<button class="wplace" data-k="${k}"><span class="wem">${WEATHERS[w][1]}</span><b>${n}</b></button>`).join('')}</div></div>`,
      PR.fbtn('present', '🎙️', 'Read the forecast') + PR.fbtn('random', '🎲', 'Mix it up'));
    const paint = () => d.querySelectorAll('.wplace').forEach((b, k) => { b.querySelector('.wem').textContent = WEATHERS[places[k][1]][1]; });
    d.querySelector('.wgrid').onclick = (e) => { const b = e.target.closest('.wplace'); if (!b) return; const k = +b.dataset.k; places[k][1] = (places[k][1] + 1) % WEATHERS.length; paint(); sfx.pop(); speak(`${places[k][0]}: ${WEATHERS[places[k][1]][0]}.`, { quiet: true }); };
    PR.onBar(d, {
      present: () => { tune([523, 659, 784, 1047], 0.15, 'sine'); setTimeout(() => speak(`Good evening, and here is the weather. ${places.map(([n, w]) => `In ${n}, it will be ${WEATHERS[w][0]}.`).join(' ')} Back to you in the studio!`), 800); },
      random: () => { places.forEach((p) => (p[1] = rand(WEATHERS.length))); paint(); sfx.pop(); },
    });
    speak('You are the weather presenter! Tap a place to change its weather, then read the forecast.');
  };

  const NEWS = ['A cat has been elected mayor of Bordon. She promises more fish for everyone.', 'Scientists have discovered that broccoli tastes better with chocolate sauce.', 'A giant snowman has been spotted walking down the high street.',
    'Daddy has eaten the last biscuit. Police are investigating.', 'A dog has learned to ride a skateboard and is now the fastest dog in town.', 'Santa has been seen practising his sleigh flying over the school.', 'A huge rainbow appeared today and it was made of jelly.'];
  T.news = function (el, j) {
    let i = rand(NEWS.length);
    const d = PR.full(j, 'dark newsbox', `<div class="newsdesk"><div class="nlive">🔴 LIVE</div><div class="nbig" id="nb">📺 ${esc(KID)} News</div><div class="nticker"><span id="nt">BREAKING NEWS · ${esc(NEWS[i])}</span></div></div>`,
      PR.fbtn('intro', '🎵', 'Start the news') + PR.fbtn('next', '📰', 'Next story') + PR.fbtn('weather', '🌦️', 'Over to the weather'));
    const read = () => { d.querySelector('#nb').textContent = '📰 Breaking news'; d.querySelector('#nt').textContent = 'BREAKING NEWS · ' + NEWS[i]; speak('Breaking news. ' + NEWS[i]); };
    PR.onBar(d, {
      intro: () => { tune([392, 523, 659, 784, 659, 784], 0.16, 'square'); setTimeout(() => speak(`Good evening. This is the news, with ${KID}.`), 1100); },
      next: () => { i = (i + 1) % NEWS.length; read(); },
      weather: () => go(`#/kit/${j.id}/weather`),
    });
    speak('You are the newsreader! Press start the news.');
  };

  T.piratename = function (el, j) {
    const A = ['Captain', 'Salty', 'One-eyed', 'Mad', 'Jolly', 'Stinky', 'Peg-leg', 'Barnacle'], B = ['Jack', 'Polly', 'Bones', 'Rusty', 'Sharky', 'Pickles', 'Scurvy', 'Kipper'], Cc = ['Beard', 'Sparrow', 'the Terrible', 'McSplash', 'Bottom', 'the Brave', 'Fishface', 'Plank'];
    const d = PR.full(j, 'light', '<div class="pname"><div style="font-size:90px">🏴‍☠️</div><div class="pn" id="pn">Tap the button for your pirate name!</div></div>', PR.fbtn('make', '🎲', 'Make a pirate name') + PR.fbtn('arr', '🦜', 'Arrr!'));
    PR.onBar(d, { make: () => { const n = `${pick(A)} ${pick(B)} ${pick(Cc)}`; d.querySelector('#pn').textContent = n; sfx.win(); speak(`Arrr! From now on, you shall be called ${n}!`); }, arr: () => speak('Arrr, me hearties! Shiver me timbers!') });
    speak('Every pirate needs a pirate name! Tap the button.');
  };

  /* =========================================================== the jobs */
  const J = (o) => Object.assign({ acts: [] }, o);
  const add = (job, kit, extra) => EX.addJob(job, kit, extra);
  const WORD_ITEMS = (list) => list;

  add(J({ id: 'football', name: 'Footballer', icon: '⚽', person: P('⛹️‍♀️', '⛹️‍♂️'), jc: '#2e7d32', place: 'Football Club', hi: 'You are a footballer! Boots on, it\'s match day!',
    acts: [
      { id: 'pens', type: 'penalty', title: 'Penalty shoot-out', icon: '🥅' },
      { id: 'kit', type: 'care', title: 'Get ready for the match', icon: '👕', patient: P('⛹️‍♀️', '⛹️‍♂️'), bg: '🥅 ⚽',
        steps: [['Put on your team shirt.', '👕'], ['Pull on your football boots.', '👟'], ['Have a drink of water.', '💧'], ['Warm up with a jog.', '🏃'], ['Run out onto the pitch!', '🏟️']], thanks: 'The crowd is cheering! Let\'s win this!' },
      { id: 'balls', type: 'tap', title: 'Keepy-uppies', icon: '⚽', target: '⚽', hit: '💥', count: 12, ground: '🥅 🏟️ 🥅', say: 'Tap the footballs to keep them up!' },
    ] }), [
    { id: 'score', type: 'scoreboard', title: 'Scoreboard', icon: '🔢' },
    { id: 'cards', type: 'sign', title: 'Referee cards', icon: '🟨', signs: [['YELLOW CARD', '#fdd835', '#111', '🟨'], ['RED CARD!', '#e53935', '#fff', '🟥'], ['GOAL!', '#2e7d32', '#fff', '⚽'], ['OFFSIDE!', '#1565c0', '#fff', '🚩'], ['HALF TIME', '#455a64', '#fff', '⏸️']] },
    { id: 'team', type: 'form', style: 'report', title: 'Team sheet', icon: '📋', heading: 'Team Sheet', who: 'Team name', stamp: 'TEAM PICKED',
      fields: [{ k: 'Formation', pick: [['Attack!', '⚔️'], ['Balanced', '⚖️'], ['Defend!', '🛡️']] }, { k: 'Goalkeeper', text: true }, { k: 'Players', text: true }, { k: 'Captain', text: true }, { k: 'Kit colour', pick: [['Red', '🟥'], ['Blue', '🟦'], ['Green', '🟩'], ['Yellow', '🟨'], ['Black and white', '🦓']] }] },
    { id: 'report', type: 'form', style: 'report', title: 'Match report', icon: '📰', heading: 'Match Report', who: 'Player of the match', stamp: 'FULL TIME',
      fields: [{ k: 'Result', pick: [['We won', '🏆'], ['A draw', '🤝'], ['We lost', '😢']] }, { k: 'Goals scored', pick: [['0', '0️⃣'], ['1', '1️⃣'], ['2', '2️⃣'], ['3', '3️⃣'], ['Loads', '🔥']] }, { k: 'Best moment', pick: [['A screamer', '🚀'], ['A great save', '🧤'], ['A header', '🗣️'], ['A skill move', '🌀']] }, { k: 'Draw the winning goal', draw: true }, { k: 'Coach\'s notes', text: true }] },
    { id: 'whistle', type: 'whistle', title: 'Referee whistle', icon: '📢' },
    { id: 'timer', type: 'timer', title: 'Match timer', icon: '⏱️', mins: 5 },
    cert('Player of the Match', [['Scoring a goal', '⚽'], ['A brilliant save', '🧤'], ['Great teamwork', '🤝'], ['Never giving up', '💪']], 'PLAYER OF THE MATCH'),
  ], { title: P('Captain', 'Captain'), facts: ['A football match has two halves, and grown-up matches last 90 minutes.', 'Each team has eleven players on the pitch, including the goalkeeper.', 'The goalkeeper is the only player who can pick up the ball with their hands.'],
    calls: ['Coach here! Are you ready for Saturday\'s match?', 'We need a goalkeeper for the big game!', 'Can you sign my football, please?'] });

  add(J({ id: 'dance', name: 'Dance Teacher', icon: '💃', person: P('💃', '🕺'), jc: '#e91e63', place: 'Dance Studio', hi: 'You are the dance teacher! Five, six, seven, eight!',
    acts: [
      { id: 'copy', type: 'simon', title: 'Copy the moves', icon: '👯', moves: [['Clap', '👏', '#ff4f9a', 523], ['Spin', '💃', '#3fb6f0', 659], ['Jump', '🦘', '#ffd23f', 784], ['Wave', '🙌', '#7cb342', 392]] },
      { id: 'show', type: 'care', title: 'Get ready for the show', icon: '🎭', patient: P('💃', '🕺'), bg: '🎭 ✨',
        steps: [['Put on your dance shoes.', '🩰'], ['Put on your sparkly costume.', '👗'], ['Do your warm-up stretches.', '🤸'], ['Curtain up! Take a bow!', '🙇']], thanks: 'The audience loved it! Bravo!' },
      { id: 'stars', type: 'tap', title: 'Catch the stars', icon: '⭐', target: '⭐', hit: '✨', count: 12, ground: '🎭 🪩 🎭', say: 'Catch the falling stars as you dance!' },
    ] }), [
    { id: 'disco', type: 'disco', title: 'Disco and musical statues', icon: '🪩' },
    { id: 'moves', type: 'sign', title: 'Move cards to hold up', icon: '🃏', signs: [['CLAP YOUR HANDS', '#ff4f9a', '#fff', '👏'], ['SPIN AROUND', '#3fb6f0', '#fff', '💃'], ['JUMP!', '#ffd23f', '#222', '🦘'], ['WIGGLE!', '#7cb342', '#fff', '🐛'], ['STAND ON ONE LEG', '#9b5cff', '#fff', '🦩'], ['FREEZE!', '#1565c0', '#fff', '🧊']] },
    { id: 'tickets', type: 'form', style: 'ticket', title: 'Show tickets', icon: '🎟️', heading: 'Dance Show Ticket', who: 'Ticket for', stamp: 'ADMIT ONE', sign: false,
      fields: [{ k: 'Seat', pick: [['Front row', '🥇'], ['Middle', '💺'], ['Back row', '🔙'], ['VIP', '👑']] }, { k: 'Show', pick: [['Ballet', '🩰'], ['Street dance', '🕺'], ['Tap', '👞'], ['Disco', '🪩']] }] },
    { id: 'timer', type: 'timer', title: 'Practice timer', icon: '⏱️', mins: 2 },
    cert('Dance Certificate', [['Amazing ballet', '🩰'], ['Super street dance', '🕺'], ['Brilliant moves', '✨'], ['Practising hard', '💪']], 'STAR DANCER'),
  ], { title: 'Dance Teacher', facts: ['Ballet dancers can dance on the very tips of their toes.', 'Dancing is great exercise for your heart.', 'Musical statues is a party game where you freeze when the music stops!'],
    calls: ['Can I book a dance lesson, please?', 'What time is the show on Saturday?', 'My daughter wants to learn ballet!'] });

  add(J({ id: 'popstar', name: 'Pop Star', icon: '🎤', person: P('👩‍🎤', '👨‍🎤'), jc: '#9c27b0', place: 'Stage', hi: 'You are a pop star! The fans are screaming your name!',
    acts: [
      { id: 'instruments', type: 'find', title: 'Pick the instrument', icon: '🎸', items: [['guitar', '🎸'], ['drums', '🥁'], ['piano', '🎹'], ['trumpet', '🎺'], ['violin', '🎻'], ['saxophone', '🎷'], ['microphone', '🎤'], ['banjo', '🪕']], ask: (l) => `The band needs the ${l}. Tap it!` },
      { id: 'notes', type: 'tap', title: 'Catch the music notes', icon: '🎵', target: '🎵', hit: '🎶', count: 12, ground: '🔊 🎤 🔊', say: 'Catch the music notes!' },
      { id: 'tour', type: 'care', title: 'Get ready for the concert', icon: '🎤', patient: P('👩‍🎤', '👨‍🎤'), bg: '🔊 ✨ 🔊',
        steps: [['Put on your star sunglasses.', '😎'], ['Grab your microphone.', '🎤'], ['Tune your guitar.', '🎸'], ['Walk out on stage!', '🌟']], thanks: 'The crowd is going wild! Encore! Encore!' },
    ] }), [
    { id: 'stage', type: 'disco', title: 'Stage lights and music', icon: '🔦', stage: true },
    { id: 'tickets', type: 'form', style: 'ticket', title: 'Concert tickets', icon: '🎟️', heading: 'Concert Ticket', who: 'Ticket for', stamp: 'ADMIT ONE', sign: false,
      fields: [{ k: 'Where', pick: [['Wembley', '🏟️'], ['Living room', '🛋️'], ['The garden', '🌳'], ['The Moon', '🌙']] }, { k: 'Seat', pick: [['Front row', '🥇'], ['Standing', '🧍'], ['Backstage pass', '🎫'], ['VIP', '👑']] }] },
    { id: 'autograph', type: 'form', style: 'certificate', title: 'Sign an autograph', icon: '✍️', heading: 'Signed Autograph', who: 'To', stamp: 'GENUINE POP STAR', signLabel: 'Sign your autograph',
      fields: [{ k: 'For', pick: [['Being my biggest fan', '💖'], ['Singing along', '🎶'], ['Dancing the best', '💃'], ['Coming to the concert', '🎟️']] }] },
    { id: 'fanmail', type: 'form', style: 'report', title: 'Write a song', icon: '🎼', heading: 'My New Song', who: 'Song title', stamp: 'NUMBER ONE HIT',
      fields: [{ k: 'Type of song', pick: [['Happy', '😀'], ['Slow and soppy', '🥰'], ['Rock', '🤘'], ['Silly', '🤪']] }, { k: 'The words', text: true }, { k: 'Draw the album cover', draw: true }] },
  ], { title: 'Superstar', facts: ['A song that sells loads of copies can be a number one hit.', 'Singers warm up their voices before they sing, just like footballers warm up their legs.', 'Wembley Stadium can hold about ninety thousand people!'],
    calls: ['Hello superstar! Can you sing at my party?', 'The radio station wants to play your new song!', 'Can I have your autograph, please?'] });

  add(J({ id: 'magician', name: 'Magician', icon: '🪄', person: P('🧙‍♀️', '🧙‍♂️'), jc: '#4527a0', place: 'Magic Show', hi: 'You are a magician! Abracadabra!',
    acts: [
      { id: 'hats', type: 'cups', title: 'Find the rabbit', icon: '🎩' },
      { id: 'trick', type: 'care', title: 'Do a magic trick', icon: '🐰', patient: '🎩', bg: '✨ 🪄 ✨',
        steps: [['Put on your magic cape.', '🦹'], ['Pick up your magic wand.', '🪄'], ['Say the magic words. Abracadabra!', '✨'], ['Pull a rabbit out of the hat!', '🐰']], thanks: 'Ta-da! The audience is amazed!' },
      { id: 'doves', type: 'tap', title: 'Catch the doves', icon: '🕊️', target: '🕊️', hit: '✨', count: 10, ground: '🎩 🎭 🎩', say: 'Your doves have flown away! Tap them to catch them!' },
    ] }), [
    { id: 'cards', type: 'cardtrick', title: 'Card trick', icon: '🃏' },
    { id: 'poster', type: 'form', style: 'report', title: 'Magic show poster', icon: '📜', heading: 'Magic Show!', who: 'Starring', stamp: 'TONIGHT',
      fields: [{ k: 'Tricks', pick: [['Card tricks', '🃏'], ['Disappearing coin', '🪙'], ['Rabbit in a hat', '🐰'], ['Sawing in half', '🪚']], multi: true }, { k: 'When', pick: [['Tonight', '🌙'], ['Saturday', '🎉'], ['After tea', '🍽️']] }, { k: 'Draw the poster', draw: true }] },
    { id: 'timer', type: 'countdown', title: 'Big trick countdown', icon: '🔟' },
    cert('Magic Circle Certificate', [['An amazing card trick', '🃏'], ['Making things disappear', '🫥'], ['Pulling out a rabbit', '🐰']], 'TOP SECRET MAGICIAN'),
  ], { title: 'The Great', facts: ['A magician never tells how their tricks are done!', 'Magicians practise their tricks hundreds of times before a show.', 'Harry Houdini was a famous magician who could escape from anything.'],
    calls: ['Can you do a magic show at my birthday party?', 'Help! My rabbit has disappeared!', 'How did you do that card trick?'] });

  add(J({ id: 'train', name: 'Train Driver', icon: '🚆', person: P('👩‍✈️', '👨‍✈️'), jc: '#00838f', place: 'Station', hi: 'You are the driver! All aboard! Choo choo!',
    acts: [
      { id: 'drive', type: 'care', title: 'Drive the train', icon: '🚂', patient: '🚂', bg: '🛤️ 🌳 🛤️',
        steps: [['Check the tickets.', '🎫'], ['Close the doors. Beep beep!', '🚪'], ['Blow the whistle.', '📢'], ['Drive to the next station!', '🚆']], thanks: 'We have arrived! Thank you for travelling with us!' },
      { id: 'stops', type: 'find', title: 'The next stop is…', icon: '🚉', items: [['the seaside', '🏖️'], ['the farm', '🚜'], ['the city', '🏙️'], ['the castle', '🏰'], ['the airport', '✈️'], ['the zoo', '🦁'], ['the mountains', '⛰️'], ['the funfair', '🎡']], ask: (l) => `The next stop is ${l}. Tap it!` },
      { id: 'bus', type: 'care', title: 'Drive the bus', icon: '🚌', patient: '🚌', bg: '🚏 🏠 🚏',
        steps: [['Stop at the bus stop.', '🚏'], ['Open the doors.', '🚪'], ['Take their fares.', '🪙'], ['Ring the bell. Ding ding!', '🔔'], ['Drive on!', '🚌']], thanks: 'Ding ding! Next stop, the shops!' },
    ] }), [
    { id: 'announce', type: 'announce', title: 'Station announcements', icon: '📢', lines: [['🚆', 'The next train to London will arrive on platform two.'], ['⚠️', 'Please stand behind the yellow line.'], ['🚪', 'Mind the gap between the train and the platform.'], ['⏰', 'The train is running five minutes late. Sorry!'], ['🎉', 'Welcome aboard! Next stop, the seaside!']] },
    { id: 'ticket', type: 'form', style: 'ticket', title: 'Train ticket', icon: '🎫', heading: 'Train Ticket', who: 'Passenger', stamp: 'VALID', sign: false,
      fields: [{ k: 'From', pick: [['Bordon', '🏡'], ['London', '🏙️'], ['Farnham', '🌳']] }, { k: 'To', pick: [['The seaside', '🏖️'], ['The zoo', '🦁'], ['The castle', '🏰'], ['Grandma\'s', '👵']] }, { k: 'Ticket', pick: [['Single', '➡️'], ['Return', '🔁'], ['First class', '👑']] }] },
    { id: 'times', type: 'board', title: 'Timetable', icon: '🕒', heading: 'Departures', items: [['🚆', 'London', '9:00'], ['🚆', 'Seaside', '9:30'], ['🚌', 'Shops', '10:00'], ['🚆', 'Castle', '10:15'], ['🚌', 'School', '3:15']] },
    { id: 'scan', type: 'scanner', title: 'Ticket checker', icon: '📟', items: [['🎫', 'Child ticket', '£1'], ['🎫', 'Adult ticket', '£3'], ['👑', 'First class', '£5'], ['🐶', 'Dog ticket', '£1']] },
  ], { waiting: true, title: 'Driver', facts: ['The first passenger trains ran on steam.', 'Some trains can go faster than three hundred kilometres an hour!', 'Bus drivers ring a bell so passengers know when the bus is stopping.'],
    calls: ['What time is the next train to London?', 'I left my teddy on the bus!', 'Is the train running on time today?'] });

  add(J({ id: 'icecream', name: 'Ice Cream Van', icon: '🍦', person: P('👩‍🍳', '👨‍🍳'), jc: '#ff80ab', place: 'Ice Cream Van', hi: 'You run the ice cream van! Here comes the jingle!',
    acts: [
      { id: 'make', type: 'dress', kind: 'icecream', title: 'Make an ice cream', icon: '🍨' },
      { id: 'till', type: 'till', title: 'Ice cream till', icon: '💷', shelf: [['🍦', 2], ['🍧', 2], ['🍨', 3], ['🍫', 1], ['🥤', 1], ['🍭', 1]] },
      { id: 'orders', type: 'find', title: 'What would you like?', icon: '📝', items: [['a cone', '🍦'], ['a lolly', '🍭'], ['a slush', '🍧'], ['a sundae', '🍨'], ['a chocolate bar', '🍫'], ['a drink', '🥤'], ['some sweets', '🍬'], ['a doughnut', '🍩']], ask: (l) => `Hello! Can I have ${l}, please?` },
    ] }), [
    { id: 'jingle', type: 'announce', title: 'Van jingle', icon: '🎵', tune: true, lines: [['🍦', 'Ice creams! Get your ice creams here!'], ['☀️', 'It\'s a hot day! Time for an ice cream!'], ['🍓', 'Today\'s special is strawberry!'], ['👋', 'Last call for ice creams!']] },
    { id: 'menu', type: 'board', title: 'Ice cream menu', icon: '📜', heading: 'Ice Creams', items: [['🍦', 'Cone with a flake', '£2'], ['🍨', 'Sundae', '£3'], ['🍧', 'Slush', '£2'], ['🍭', 'Lolly', '£1'], ['🍫', 'Choc ice', '£1']] },
    { id: 'receipt', type: 'form', style: 'receipt', title: 'Receipt', icon: '🧾', heading: 'Ice Cream Van Receipt', who: "Customer's name", stamp: 'PAID',
      fields: [{ k: 'They bought', pick: [['Cone', '🍦'], ['Sundae', '🍨'], ['Slush', '🍧'], ['Lolly', '🍭'], ['Choc ice', '🍫']], multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
  ], { waiting: true, title: 'Ice Cream Seller', facts: ['Ice cream vans play a tune so everyone knows they\'re coming.', 'The most popular ice cream flavour is vanilla.', 'A flake is a crumbly chocolate bar you push into a cone.'],
    calls: ['Is the ice cream van coming to our street today?', 'Do you have any strawberry ice cream?', 'Can you come to my birthday party?'] });

  add(J({ id: 'library', name: 'Librarian', icon: '📚', person: P('👩‍🏫', '👨‍🏫'), jc: '#6d4c41', place: 'Library', hi: 'You are the librarian! Shhh, this is the library.',
    acts: [
      { id: 'findbook', type: 'find', title: 'Find the right book', icon: '🔍', items: [['dinosaurs', '🦖'], ['space', '🚀'], ['fairies', '🧚'], ['football', '⚽'], ['pirates', '🏴‍☠️'], ['animals', '🐼'], ['cooking', '🍳'], ['cars', '🏎️']], ask: (l) => `Excuse me, I would like a book about ${l}, please.` },
      { id: 'stamp', type: 'care', title: 'Lend a book', icon: '📖', bg: '📚 📚 📚',
        steps: [['Scan their library card.', '💳'], ['Scan the book.', '📖'], ['Stamp the return date.', '📅'], ['Hand them the book. Enjoy!', '🤲']], thanks: 'Thank you! I can\'t wait to read it!' },
      { id: 'spell', type: 'check', title: 'Check the labels', icon: '🏷️', rounds: 5,
        gen() { const [w, e] = pick([['book', '📕'], ['story', '📖'], ['read', '👀'], ['page', '📄'], ['shelf', '🗄️'], ['quiet', '🤫'], ['library', '📚']]); const ok = Math.random() < 0.5; const sh = ok ? w : w.slice(0, -1) + (w.endsWith('k') ? 'c' : 'k');
          return { ok, board: `<div><div class="pic">${e}</div><div class="slate">${sh}</div></div>`, say: `This label should say ${w}. Is it spelt right?`, explain: ok ? `Yes, that says ${w}.` : `It should say ${w}.` }; } },
    ] }), [
    { id: 'story', type: 'story', title: 'Story time', icon: '📖' },
    { id: 'card', type: 'form', style: 'ticket', title: 'Library card', icon: '💳', heading: 'Library Card', who: 'Member name', stamp: 'MEMBER',
      fields: [{ k: 'Favourite books', pick: [['Dinosaurs', '🦖'], ['Fairy tales', '🧚'], ['Funny books', '😂'], ['Animals', '🐼'], ['Space', '🚀']], multi: true }] },
    { id: 'scan', type: 'scanner', title: 'Book scanner', icon: '📟', items: [['📕', 'Fairy tales', '£0'], ['📗', 'Dinosaur facts', '£0'], ['📘', 'Space book', '£0'], ['📙', 'Funny stories', '£0']] },
    { id: 'sign', type: 'sign', title: 'Library signs', icon: '🤫', signs: [['QUIET PLEASE', '#6d4c41', '#fff', '🤫'], ['STORY TIME', '#ff8f00', '#fff', '📖'], ['RETURNS HERE', '#00897b', '#fff', '📚'], ['NEW BOOKS!', '#e91e63', '#fff', '✨']] },
  ], { waiting: true, title: 'Librarian', facts: ['Libraries let you borrow books for free.', 'The biggest library in the UK is the British Library in London.', 'Books are put on shelves in order so they are easy to find.'],
    calls: ['Do you have any books about dinosaurs?', 'I need to return my book. Is it late?', 'What time is story time?'] });

  add(J({ id: 'bins', name: P('Bin Collector', 'Bin Man'), icon: '♻️', person: P('👷‍♀️', '👷‍♂️'), jc: '#558b2f', place: 'Recycling Centre', hi: 'You are the bin collector! Let\'s keep our town clean.',
    acts: [
      { id: 'sort', type: 'sort', title: 'Sort the recycling', icon: '♻️' },
      { id: 'litter', type: 'tap', title: 'Pick up the litter', icon: '🥤', target: '🥤', hit: '♻️', count: 12, ground: '🌳 🛝 🌳', say: 'Yuck, litter in the park! Tap it to pick it up!' },
      { id: 'round', type: 'care', title: 'Empty the bins', icon: '🚛', patient: '🗑️', bg: '🏠 🏡 🏠',
        steps: [['Put on your gloves.', '🧤'], ['Wheel the bin to the lorry.', '🗑️'], ['Tip it in. Crunch!', '🚛'], ['Put the bin back.', '🏠']], thanks: 'Thank you, bin collector! The street is clean!' },
    ] }), [
    { id: 'beeper', type: 'siren', title: 'Lorry lights and beeper', icon: '🚨', siren: ['#ffb300', '#ff6f00', '🚛', 'hilo'] },
    { id: 'log', type: 'form', style: 'report', title: 'Collection log', icon: '📋', heading: 'Bin Collection Log', who: 'Street', stamp: 'ALL COLLECTED',
      fields: [{ k: 'Bins emptied', pick: [['Rubbish', '⬛'], ['Recycling', '♻️'], ['Garden', '🌿'], ['Food', '🟫']], multi: true }, { k: 'How many houses?', pick: [['5', '5️⃣'], ['10', '🔟'], ['Loads', '🏘️']] }, { k: 'Notes', text: true }] },
    cert('Eco Warrior Certificate', [['Recycling brilliantly', '♻️'], ['Picking up litter', '🥤'], ['Saving the planet', '🌍']], 'ECO WARRIOR'),
  ], { title: 'Recycling Hero', facts: ['Recycling turns old things into new things.', 'One recycled can saves enough energy to power a telly for hours.', 'Bin lorries have a crusher inside that squashes the rubbish.'],
    calls: ['You missed my bin this morning!', 'Which bin does a pizza box go in?', 'Can I have a new recycling box, please?'] });

  add(J({ id: 'detective', name: 'Detective', icon: '🕵️', person: P('🕵️‍♀️', '🕵️‍♂️'), jc: '#37474f', place: 'Detective Agency', hi: 'You are a detective! Every clue counts.',
    acts: [
      { id: 'clues', type: 'find', title: 'Spot the clue', icon: '🔍', items: [['a footprint', '👣'], ['a key', '🔑'], ['a torn letter', '✉️'], ['a muddy boot', '🥾'], ['a feather', '🪶'], ['a fingerprint', '👆'], ['a cookie crumb', '🍪'], ['a lost glove', '🧤']], ask: (l) => `Look carefully! Can you find ${l}?` },
      { id: 'who', type: 'find', title: 'Who took the cookies?', icon: '🍪', items: [['a top hat', '🎩'], ['glasses', '🤓'], ['a beard', '🧔'], ['a crown', '🤴'], ['curly red hair', '👩‍🦰'], ['a cowboy hat', '🤠'], ['sunglasses', '😎'], ['white hair', '👴']], ask: (l) => `The cookie thief had ${l}. Who did it?` },
      { id: 'case', type: 'care', title: 'Solve the mystery', icon: '🗂️', patient: '🕵️', bg: '🔍 🗝️',
        steps: [['Look for clues with your magnifying glass.', '🔍'], ['Dust for fingerprints.', '👆'], ['Write it in your notebook.', '📒'], ['Unlock the secret box!', '🗝️']], thanks: 'Mystery solved! Brilliant detective work!' },
    ] }), [
    { id: 'lens', type: 'lens', title: 'Magnifying glass', icon: '🔍', mode: 'magnifier' },
    { id: 'prints', type: 'form', style: 'report', title: 'Fingerprint card', icon: '👆', heading: 'Fingerprint Record', who: 'Name', stamp: 'ON FILE',
      fields: [{ k: 'Draw round their thumb', draw: true }, { k: 'Pattern', pick: [['Loop', '➰'], ['Whorl', '🌀'], ['Arch', '🌈']] }] },
    { id: 'wanted', type: 'form', style: 'ticket', title: 'Wanted poster', icon: '📜', heading: 'WANTED', who: 'Name', stamp: 'WANTED',
      fields: [{ k: 'Draw the suspect', draw: true }, { k: 'Crime', pick: [['Ate all the cookies', '🍪'], ['Hid the remote', '📺'], ['Left socks everywhere', '🧦'], ['Too many jokes', '😂']] }, { k: 'Reward', pick: [['A sticker', '⭐'], ['A biscuit', '🍪'], ['A million pounds', '🤑']] }] },
    { id: 'case', type: 'form', style: 'report', title: 'Case notes', icon: '🗂️', heading: 'Case File', who: 'Case name', stamp: 'CASE CLOSED',
      fields: [{ k: 'Clues found', pick: [['Footprints', '👣'], ['Fingerprints', '👆'], ['A key', '🔑'], ['Crumbs', '🍪'], ['A note', '✉️']], multi: true }, { k: 'Suspects', text: true }, { k: 'Who did it?', text: true }, { k: 'Draw the scene', draw: true }] },
  ], { title: 'Detective', facts: ['Everyone\'s fingerprints are different, even twins!', 'Sherlock Holmes is a famous pretend detective who lived on Baker Street.', 'Detectives look for clues like footprints and fingerprints.'],
    calls: ['Detective! Someone has eaten all the cookies!', 'My cat has gone missing. Can you find her?', 'There are strange footprints in my garden!'] });

  add(J({ id: 'dino', name: 'Dinosaur Hunter', icon: '🦖', person: P('👩‍🔬', '👨‍🔬'), jc: '#8d6e63', place: 'Dig Site', hi: 'You are a dinosaur hunter! Let\'s dig up some bones.',
    acts: [
      { id: 'dig', type: 'dig', title: 'Dig for bones', icon: '🦴', find: '🦴', count: 4, junk: ['🪨', '🐚', '🪱', ''], reveal: '🦖', say: 'Tap the sand to dig. Find four dinosaur bones!', cheers: ['A bone!', 'You found one!', 'Another bone!'], done: 'You found a whole T. rex!' },
      { id: 'eat', type: 'check', title: 'Plant or meat eater?', icon: '🌿', rounds: 5,
        gen() { const [n, e, meat] = pick([['T. rex', '🦖', true], ['Diplodocus', '🦕', false], ['Triceratops', '🦕', false], ['Velociraptor', '🦖', true], ['Stegosaurus', '🦕', false], ['Spinosaurus', '🦖', true], ['Brachiosaurus', '🦕', false]]);
          const say = Math.random() < 0.5; const ok = say === meat;
          return { ok, board: `<div><div class="pic">${e}</div><div class="slate" style="font-size:clamp(28px,5vw,44px)">${n} ate ${say ? 'MEAT 🍖' : 'PLANTS 🌿'}</div></div>`, say: `A scientist says the ${n} ate ${say ? 'meat' : 'plants'}. Are they right?`, explain: `The ${n} ate ${meat ? 'meat' : 'plants'}!` }; } },
      { id: 'museum', type: 'care', title: 'Build the skeleton', icon: '🏛️', patient: '🦕', bg: '🏛️',
        steps: [['Brush the sand off the bones.', '🖌️'], ['Lay out the bones.', '🦴'], ['Fix them together.', '🔧'], ['Put up the museum sign.', '🪧']], thanks: 'The museum is open! Everyone is amazed!' },
    ] }), [
    { id: 'label', type: 'form', style: 'report', title: 'Museum label', icon: '🏷️', heading: 'Museum Label', who: 'Dinosaur name', stamp: 'ON DISPLAY',
      fields: [{ k: 'It ate', pick: [['Plants', '🌿'], ['Meat', '🍖'], ['Everything!', '🍔']] }, { k: 'Size', pick: [['Small as a dog', '🐶'], ['Big as a bus', '🚌'], ['Taller than a house', '🏠']] }, { k: 'Special feature', pick: [['Sharp teeth', '🦷'], ['Long neck', '🦒'], ['Spikes', '🌵'], ['Horns', '🦏'], ['Could fly', '🦇']], multi: true }, { k: 'Draw the dinosaur', draw: true }] },
    { id: 'scales', type: 'scales', title: 'Fossil scales', icon: '⚖️' },
    cert('Fossil Finder Certificate', [['Finding a T. rex', '🦖'], ['Careful digging', '🖌️'], ['Knowing dinosaur facts', '🧠']], 'FOSSIL FINDER'),
  ], { title: 'Professor', facts: ['Dinosaurs lived millions of years ago, long before people.', 'People who study dinosaurs are called palaeontologists.', 'Birds are related to dinosaurs!'],
    calls: ['We found a giant bone in the garden! Can you come?', 'The museum needs a new dinosaur!', 'Is it true that birds are dinosaurs?'] });

  add(J({ id: 'pirate', name: 'Pirate Captain', icon: '🏴‍☠️', person: P('🏴‍☠️', '🏴‍☠️'), jc: '#212121', place: 'Pirate Ship', hi: 'Ahoy, captain! Set sail for treasure!',
    acts: [
      { id: 'treasure', type: 'dig', title: 'Dig for treasure', icon: '💰', find: '💰', count: 1, sand: '#f2d38a', junk: ['🦀', '🐚', '⚓', '🥾', '🪨'], reveal: '👑', say: 'X marks the spot! Tap the sand to dig for the treasure!', cheers: ['Treasure!'], done: 'Shiver me timbers! You found the treasure!' },
      { id: 'sail', type: 'care', title: 'Set sail', icon: '⛵', patient: '🏴‍☠️', bg: '🌊 ⛵ 🌊',
        steps: [['Pull up the anchor.', '⚓'], ['Raise the sails.', '⛵'], ['Look through your spyglass.', '🔭'], ['Follow the treasure map!', '🗺️']], thanks: 'Land ahoy! Treasure island!' },
      { id: 'cannon', type: 'tap', title: 'Fire the cannons', icon: '💣', target: '🚢', hit: '💥', count: 8, ground: '🌊 🌊 🌊', say: 'Enemy ships! Tap them to fire the cannons!' },
    ] }), [
    { id: 'name', type: 'piratename', title: 'Pirate name maker', icon: '🎲' },
    { id: 'map', type: 'whiteboard', title: 'Draw a treasure map', icon: '🗺️' },
    { id: 'spyglass', type: 'lens', title: 'Spyglass', icon: '🔭', mode: 'spyglass' },
    { id: 'radio', type: 'radio', title: 'Ship\'s radio', icon: '📻', msgs: ['Ahoy captain! There is a storm coming!', 'Land ahoy! I can see treasure island!', 'Enemy pirates on the starboard side!', 'Captain, the parrot has eaten all the biscuits!'] },
    { id: 'sign', type: 'sign', title: 'Pirate signs', icon: '☠️', signs: [['BEWARE OF PIRATES', '#111', '#fff', '☠️'], ['WALK THE PLANK!', '#6d4c41', '#fff', '🪵'], ['TREASURE THIS WAY', '#f9a825', '#111', '💰'], ['SHIVER ME TIMBERS!', '#1565c0', '#fff', '🦜']] },
    cert('Official Pirate Certificate', [['Finding the treasure', '💰'], ['Sailing the seven seas', '⛵'], ['Saying arrr the loudest', '🦜']], 'PIRATE CAPTAIN'),
  ], { title: 'Captain', facts: ['Pirates sailed the seas hundreds of years ago looking for treasure.', 'The pirate flag with a skull and crossbones is called the Jolly Roger.', 'Some pirates kept parrots as pets!'],
    calls: ['Ahoy! Have you seen my treasure map?', 'My parrot keeps saying rude words!', 'Can I join your pirate crew?'] });

  add(J({ id: 'hero', name: 'Superhero', icon: '🦸', person: P('🦸‍♀️', '🦸‍♂️'), jc: '#d32f2f', place: 'Hero HQ', hi: 'You are a superhero! The city needs you!',
    acts: [
      { id: 'design', type: 'dress', kind: 'hero', title: 'Design your hero', icon: '🎨' },
      { id: 'villains', type: 'tap', title: 'Stop the villains', icon: '🦹', target: '🦹', hit: P('🦸‍♀️', '🦸‍♂️'), count: 10, ground: '🏙️ 🏢 🏙️', say: 'Villains in the city! Tap them to stop them!' },
      { id: 'rescue', type: 'care', title: 'Save the day', icon: '🆘', patient: '🐱', bg: '🏙️ 🏢',
        steps: [['Put on your cape.', '🦸'], ['Fly over the city.', '🏙️'], ['Lift the falling car.', '🚗'], ['Rescue the kitten!', '🤲']], thanks: 'Hooray! You saved the day!' },
    ] }), [
    { id: 'card', type: 'form', style: 'ticket', title: 'Superhero file', icon: '🗂️', heading: 'Top Secret Hero File', who: 'Hero name', stamp: 'TOP SECRET',
      fields: [{ k: 'Super powers', pick: [['Flying', '🕊️'], ['Super strength', '💪'], ['Invisibility', '🫥'], ['Super speed', '⚡'], ['Talking to animals', '🐶'], ['Laser eyes', '👀']], multi: true }, { k: 'Weakness', pick: [['Broccoli', '🥦'], ['Tickles', '🤭'], ['Bath time', '🛁'], ['Nothing!', '😎']] }, { k: 'Draw your hero', draw: true }] },
    { id: 'radio', type: 'radio', title: 'Hero hotline', icon: '📻', msgs: ['Hero HQ! A cat is stuck on the tallest building!', 'Emergency! A villain has stolen all the sweets!', 'Help! A giant robot is stomping through town!', 'Great work, hero. The city is safe again!'] },
    { id: 'siren', type: 'siren', title: 'Hero signal', icon: '🚨', siren: ['#d32f2f', '#ffd600', P('🦸‍♀️', '🦸‍♂️'), 'wail'] },
    cert('Superhero Certificate', [['Saving the day', '🦸'], ['Being kind', '💖'], ['Super bravery', '🦁'], ['Helping others', '🤝']], 'OFFICIAL SUPERHERO'),
  ], { title: 'Super', facts: ['Real-life heroes include firefighters, nurses and lifeguards.', 'Being kind to others is a real superpower!', 'Superheroes often keep their real names secret.'],
    calls: ['Help! My kite is stuck in a tree!', 'Hero HQ here. Are you ready for a mission?', 'There\'s a villain in the sweet shop!'] });

  add(J({ id: 'tv', name: 'TV Presenter', icon: '📺', person: P('👩‍💼', '👨‍💼'), jc: '#1565c0', place: 'TV Studio', hi: 'You are on telly! Lights, camera, action!',
    acts: [
      { id: 'wear', type: 'check', title: 'What should we wear?', icon: '☂️', rounds: 5,
        gen() { const [w, we] = pick([['rainy', '🌧️'], ['sunny', '☀️'], ['snowy', '❄️'], ['windy', '💨']]); const items = { rainy: [['an umbrella', '☂️'], ['wellies', '🥾']], sunny: [['sun cream', '🧴'], ['sunglasses', '😎']], snowy: [['a woolly hat', '🧢'], ['gloves', '🧤']], windy: [['a coat', '🧥'], ['a kite', '🪁']] };
          const ok = Math.random() < 0.5; const pool = ok ? items[w] : Object.entries(items).filter(([k]) => k !== w).flatMap(([, v]) => v); const [n, e] = pick(pool);
          return { ok, board: `<div><div class="pic">${we} ➡️ ${e}</div></div>`, say: `It's ${w} today. Should you take ${n}?`, explain: ok ? `Yes! Good for ${w} weather.` : `Not for ${w} weather!` }; } },
      { id: 'weatherfind', type: 'find', title: 'Find the weather', icon: '🌦️', items: [['sunny', '☀️'], ['rainy', '🌧️'], ['snowy', '❄️'], ['stormy', '⛈️'], ['cloudy', '☁️'], ['windy', '💨'], ['a rainbow', '🌈'], ['foggy', '🌫️']], ask: (l) => `Tomorrow it will be ${l}. Tap the weather!` },
    ] }), [
    { id: 'weather', type: 'weather', title: 'Weather map', icon: '🗺️' },
    { id: 'news', type: 'news', title: 'News desk', icon: '📰' },
    { id: 'interview', type: 'form', style: 'report', title: 'Interview someone', icon: '🎙️', heading: 'TV Interview', who: 'Guest name', stamp: 'ON AIR',
      fields: [{ k: 'Favourite food', pick: [['Pizza', '🍕'], ['Pasta', '🍝'], ['Chips', '🍟'], ['Broccoli', '🥦'], ['Ice cream', '🍦']] }, { k: 'Favourite animal', pick: [['Dog', '🐶'], ['Cat', '🐱'], ['Lion', '🦁'], ['Unicorn', '🦄']] }, { k: 'What makes them laugh?', text: true }, { k: 'Draw them', draw: true }] },
    { id: 'sign', type: 'sign', title: 'Studio signs', icon: '🔴', signs: [['ON AIR', '#d32f2f', '#fff', '🔴'], ['APPLAUSE!', '#ffd600', '#111', '👏'], ['QUIET ON SET', '#212121', '#fff', '🤫'], ['AND… ACTION!', '#1565c0', '#fff', '🎬']] },
  ], { title: 'Presenter', facts: ['Weather presenters stand in front of a green screen, and the map is added by computer.', 'The first television pictures were in black and white.', 'Newsreaders read words from a screen called an autocue.'],
    calls: ['Hello, is that the TV studio? I have some big news!', 'Will it rain tomorrow?', 'Can I be on your TV show?'] });

  add(J({ id: 'groomer', name: 'Pet Groomer', icon: '🐩', person: P('👩‍🦱', '👨‍🦱'), jc: '#ec407a', place: 'Pet Parlour', hi: 'You are the pet groomer! Time for a pamper.',
    acts: [
      { id: 'style', type: 'dress', kind: 'dog', title: 'Style the dog', icon: '✂️' },
      { id: 'bath', type: 'care', title: 'Bath time', icon: '🛁', patients: ['🐶', '🐩', '🐕', '🐈', '🐰'], bg: '🫧 🛁 🫧',
        steps: [['Fill the bath with warm water.', '🛁'], ['Scrub with shampoo.', '🧴'], ['Rinse off the bubbles.', '🚿'], ['Dry with a fluffy towel.', '🧺'], ['Brush the fur.', '🪮']], thanks: 'Woof! I feel so clean and fluffy!' },
      { id: 'bubbles', type: 'tap', title: 'Pop the bubbles', icon: '🫧', target: '🫧', hit: '✨', count: 12, ground: '🛁 🐶 🛁', say: 'So many bubbles! Tap them to pop them!' },
    ] }), [
    { id: 'booking', type: 'form', style: 'ticket', title: 'Appointment card', icon: '📅', heading: 'Pet Parlour Appointment', who: "Pet's name", stamp: 'BOOKED', sign: false,
      fields: [{ k: 'Pet', pick: [['Dog', '🐶'], ['Cat', '🐱'], ['Rabbit', '🐰'], ['Guinea pig', '🐹']] }, { k: 'Treatment', pick: [['Bath', '🛁'], ['Haircut', '✂️'], ['Nail trim', '💅'], ['Bow', '🎀']], multi: true }, { k: 'Day', pick: [['Monday', '1️⃣'], ['Wednesday', '3️⃣'], ['Friday', '5️⃣'], ['Saturday', '🎉']] }] },
    { id: 'receipt', type: 'form', style: 'receipt', title: 'Receipt', icon: '🧾', heading: 'Pet Parlour Receipt', who: "Owner's name", stamp: 'PAID',
      fields: [{ k: 'Treatments', pick: [['Bath', '🛁'], ['Haircut', '✂️'], ['Nail trim', '💅'], ['Bow', '🎀']], multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
    { id: 'timer', type: 'timer', title: 'Dryer timer', icon: '💨', mins: 1 },
  ], { waiting: true, title: 'Groomer', facts: ['Some dogs need a haircut every few weeks.', 'Poodles have curly fur that keeps growing, like people\'s hair.', 'Cats clean themselves by licking their fur.'],
    calls: ['My dog rolled in mud! Can you wash him?', 'Can I book a haircut for my poodle?', 'Do you groom rabbits too?'] });

  add(J({ id: 'baker', name: 'Baker', icon: '🧁', person: P('👩‍🍳', '👨‍🍳'), jc: '#a1887f', place: 'Bakery', hi: 'You are the baker! Mmm, something smells delicious.',
    acts: [
      { id: 'decorate', type: 'dress', kind: 'cake', title: 'Decorate a cake', icon: '🎂' },
      { id: 'bread', type: 'care', title: 'Bake some bread', icon: '🍞', patient: '🍞', bg: '🥖 🥐 🥖',
        steps: [['Put the flour in the bowl.', '🌾'], ['Add some water.', '💧'], ['Knead the dough.', '🤲'], ['Bake it in the oven.', '🔥']], thanks: 'Mmm, fresh bread! It smells amazing!' },
      { id: 'orders', type: 'find', title: 'Fill the order', icon: '🥐', items: [['a croissant', '🥐'], ['a baguette', '🥖'], ['a cupcake', '🧁'], ['a doughnut', '🍩'], ['a pie', '🥧'], ['a cookie', '🍪'], ['a pretzel', '🥨'], ['a birthday cake', '🎂']], ask: (l) => `Good morning! I would like ${l}, please.` },
      { id: 'till', type: 'till', title: 'Bakery till', icon: '💷', shelf: [['🥐', 1], ['🥖', 2], ['🧁', 1], ['🍩', 1], ['🥧', 3], ['🍪', 1], ['🎂', 3]] },
    ] }), [
    { id: 'order', type: 'form', style: 'receipt', title: 'Cake order', icon: '📝', heading: 'Cake Order', who: "Customer's name", stamp: 'ORDER TAKEN',
      fields: [{ k: 'Cake', pick: [['Chocolate', '🍫'], ['Strawberry', '🍓'], ['Lemon', '🍋'], ['Rainbow', '🌈']] }, { k: 'For', pick: [['A birthday', '🎂'], ['A wedding', '💒'], ['Just because', '😋']] }, { k: 'Candles', pick: [['None', '0️⃣'], ['5', '5️⃣'], ['7', '7️⃣'], ['Loads', '🔥']] }, { k: 'Draw the cake', draw: true }, { k: 'Message on the cake', text: true }] },
    { id: 'menu', type: 'board', title: 'Bakery menu', icon: '📜', heading: 'Fresh Today', items: [['🥐', 'Croissant', '£1'], ['🥖', 'Baguette', '£2'], ['🧁', 'Cupcake', '£1'], ['🍩', 'Doughnut', '£1'], ['🥧', 'Pie', '£3'], ['🎂', 'Birthday cake', '£10']] },
    { id: 'timer', type: 'timer', title: 'Oven timer', icon: '⏲️', mins: 1 },
  ], { waiting: true, title: 'Baker', facts: ['Bakers get up very early so the bread is fresh in the morning.', 'Yeast makes bread rise and go fluffy.', 'A croissant is a buttery pastry from France.'],
    calls: ['Can I order a birthday cake for Saturday?', 'Do you have any doughnuts left?', 'I need fifty cupcakes for a party!'] });

  add(J({ id: 'garden', name: 'Gardener', icon: '🌻', person: P('👩‍🌾', '👨‍🌾'), jc: '#43a047', place: 'Garden', hi: 'You are the gardener! Let\'s make things grow.',
    acts: [
      { id: 'grow', type: 'grow', title: 'Grow a plant', icon: '🌱' },
      { id: 'weeds', type: 'tap', title: 'Pull up the weeds', icon: '🌿', target: '🌿', hit: '🧺', count: 12, ground: '🌻 🌷 🌻', say: 'Weeds everywhere! Tap them to pull them up!' },
      { id: 'veg', type: 'find', title: 'Pick the vegetables', icon: '🥕', items: [['a carrot', '🥕'], ['a potato', '🥔'], ['a tomato', '🍅'], ['some broccoli', '🥦'], ['a pumpkin', '🎃'], ['a lettuce', '🥬'], ['some sweetcorn', '🌽'], ['a strawberry', '🍓']], ask: (l) => `Let's pick ${l}! Tap it.` },
    ] }), [
    { id: 'diary', type: 'form', style: 'report', title: 'Garden diary', icon: '📔', heading: 'Garden Diary', who: null, stamp: 'GREEN FINGERS',
      fields: [{ k: 'Planted', pick: [['Sunflowers', '🌻'], ['Tulips', '🌷'], ['Carrots', '🥕'], ['Tomatoes', '🍅'], ['Strawberries', '🍓']], multi: true }, { k: 'Weather', pick: [['Sunny', '☀️'], ['Rainy', '🌧️'], ['Windy', '💨']] }, { k: 'Watered?', pick: YESNO }, { k: 'Draw the garden', draw: true }, { k: 'Notes', text: true }] },
    { id: 'sign', type: 'sign', title: 'Garden signs', icon: '🪧', signs: [['KEEP OFF THE GRASS', '#2e7d32', '#fff', '🌱'], ['VEGETABLES FOR SALE', '#f9a825', '#222', '🥕'], ['BEWARE OF THE GNOME', '#c62828', '#fff', '🧙'], ['BEES AT WORK', '#ffd600', '#222', '🐝']] },
    { id: 'timer', type: 'timer', title: 'Watering timer', icon: '💧', mins: 1 },
    cert('Green Fingers Certificate', [['Growing a sunflower', '🌻'], ['Pulling up weeds', '🌿'], ['Looking after the garden', '🪴']], 'GREEN FINGERS'),
  ], { title: 'Gardener', facts: ['Plants need water, sunshine and soil to grow.', 'Sunflowers turn their faces to follow the sun.', 'Bees help flowers make seeds by carrying pollen.'],
    calls: ['My garden is full of weeds! Can you help?', 'How do I grow a giant sunflower?', 'Can I buy some of your tomatoes?'] });

  add(J({ id: 'plumber', name: 'Plumber', icon: '🔧', person: P('👩‍🔧', '👨‍🔧'), jc: '#0277bd', place: 'Plumbing Van', hi: 'You are the plumber! Drip, drip, drip. Let\'s fix it!',
    acts: [
      { id: 'leak', type: 'care', title: 'Fix a leaky pipe', icon: '🚰', patient: '🚰', bg: '💧 🛁 💧',
        steps: [['Turn off the water.', '🚰'], ['Put a bucket under the drip.', '🪣'], ['Tighten the pipe with your spanner.', '🔧'], ['Wrap it with tape.', '🩹'], ['Turn the water back on. Fixed!', '✅']], thanks: 'No more drips! Thank you, plumber!' },
      { id: 'drips', type: 'tap', title: 'Stop the drips', icon: '💧', target: '💧', hit: '🔧', count: 12, ground: '🛁 🚽 🚿', say: 'Leaks everywhere! Tap the drips to fix them!' },
      { id: 'tools', type: 'find', title: 'Pass me the tool', icon: '🧰', items: [['plunger', '🪠'], ['spanner', '🔧'], ['bucket', '🪣'], ['screwdriver', '🪛'], ['torch', '🔦'], ['sponge', '🧽'], ['ladder', '🪜'], ['nut and bolt', '🔩']], ask: (l) => `Pass me the ${l}, please!` },
      { id: 'loo', type: 'care', title: 'Unblock the loo', icon: '🚽', patient: '🚽', bg: '🧻 🚽 🧻',
        steps: [['Put on your rubber gloves.', '🧤'], ['Use the plunger. Plunge, plunge!', '🪠'], ['Flush it.', '🌊'], ['Mop the floor.', '🧽']], thanks: 'Phew! The toilet works again!' },
    ] }), [
    { id: 'job', type: 'form', style: 'report', title: 'Job sheet', icon: '📋', heading: 'Plumbing Job Sheet', who: "Customer's name", stamp: 'JOB DONE',
      fields: [{ k: 'What was broken?', pick: [['Leaky tap', '🚰'], ['Blocked loo', '🚽'], ['Burst pipe', '💥'], ['Cold shower', '🚿'], ['Overflowing bath', '🛁']], multi: true },
        { k: 'Tools used', pick: [['Spanner', '🔧'], ['Plunger', '🪠'], ['Bucket', '🪣'], ['Tape', '🩹'], ['Torch', '🔦']], multi: true }, { k: 'Fixed?', pick: YESNO }, { k: 'Draw the pipes', draw: true }, { k: "Plumber's notes", text: true }] },
    { id: 'bill', type: 'form', style: 'receipt', title: "Plumber's bill", icon: '🧾', heading: "Plumber's Bill", who: "Customer's name", stamp: 'PAID',
      fields: [{ k: 'Work done', pick: [['Fixed a leak', '🚰'], ['Unblocked the loo', '🚽'], ['New pipe', '🔧'], ['Mopped up', '🧽']], multi: true }, { k: 'Paid with', pick: PAID }, { k: 'Total', text: true }] },
    { id: 'lens', type: 'lens', title: 'Pipe camera', icon: '📹', mode: 'magnifier' },
    { id: 'timer', type: 'timer', title: 'Job timer', icon: '⏱️', mins: 1 },
    cert('Super Plumber Certificate', [['Fixing every leak', '💧'], ['Unblocking the loo', '🚽'], ['Being a handy helper', '🔧']], 'SUPER PLUMBER'),
  ], { title: 'Plumber', facts: ['Plumbers fix pipes, taps, toilets and boilers.', 'Water travels to your house through pipes under the ground.', 'A plunger uses suction to unblock a toilet.'],
    calls: ['Help! My kitchen tap won\'t stop dripping!', 'My toilet is blocked! Can you come quickly?', 'There\'s water coming through the ceiling!'] });

  /* stickers book order: keep new jobs before any made-up jobs */
})();
