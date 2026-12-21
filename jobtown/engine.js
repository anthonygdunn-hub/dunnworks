/* Job Town — pretend-play engine shared by /shyla/ and /stanley/.
 * Each kid's page sets window.JOBTOWN = { kid, title, key, gender, theme } before loading this.
 * Progress (stickers, people helped) is saved only on that iPad, in localStorage under its own key. */
(function () {
  'use strict';
  const C = window.JOBTOWN;
  const KID = C.kid;
  const P = (f, m) => (C.gender === 'm' ? m : f);

  /* ---------- tiny helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rand(a.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const others = (list, keep, n) => shuffle(list.filter((x) => x !== keep)).slice(0, n);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- saved progress ---------- */
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(C.key)) || { done: {}, helped: 0, muted: false }; } catch (e) { return { done: {}, helped: 0, muted: false }; } },
    set(s) { try { localStorage.setItem(C.key, JSON.stringify(s)); } catch (e) {} },
  };
  let S = store.get();
  const save = () => store.set(S);

  /* ---------- voice ---------- */
  let voice = null;
  function chooseVoice() {
    if (!('speechSynthesis' in window)) return;
    const vs = speechSynthesis.getVoices();
    const en = vs.filter((v) => /^en/i.test(v.lang));
    const gb = en.filter((v) => /en[-_]GB/i.test(v.lang));
    const FEMALE = ['Serena', 'Kate', 'Martha', 'Stephanie', 'Moira', 'Fiona', 'Tessa', 'Karen', 'Samantha', 'Shelley', 'Sandy', 'Flo', 'Female'];
    const MALE = ['Daniel', 'Arthur', 'Oliver', 'Aaron', 'Gordon', 'Rishi', 'Fred', 'Eddy', 'Reed', 'Rocko', 'Male'];
    const want = C.voice === 'male' ? MALE : FEMALE;
    const find = (list) => { for (const n of want) { const v = list.find((x) => x.name.includes(n)); if (v) return v; } return null; };
    voice = find(gb) || find(en) || gb[0] || en[0] || null;
  }
  if ('speechSynthesis' in window) { chooseVoice(); speechSynthesis.onvoiceschanged = chooseVoice; }
  let lastSaid = '';
  const SAYNAME = C.sayName || KID;
  /* Natural voice: each sentence is turned into a recording by the jt-tts function (Google voices),
   * remembered on the iPad, and played through the Web Audio context. Robot voice is the fallback. */
  const TTS_URL = 'https://acdpgarasgfhvupzsbxf.supabase.co/functions/v1/jt-tts';
  const TTS_KEY = 'sb_publishable_OWTVpDyadL1lITnCp4gfAQ_EZxVHldY';
  let ttsUrls = {}; try { ttsUrls = JSON.parse(localStorage.getItem('jobtown-tts-urls')) || {}; } catch (e) {}
  const ttsBuffers = new Map(); let ttsSource = null, ttsSeq = 0, ttsDown = 0;
  const saveUrls = () => { try { const k = Object.keys(ttsUrls); if (k.length > 1500) k.slice(0, k.length - 1500).forEach((x) => delete ttsUrls[x]); localStorage.setItem('jobtown-tts-urls', JSON.stringify(ttsUrls)); } catch (e) {} };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  async function ttsBuffer(spoken) {
    const id = (C.voice === 'male' ? 'm' : 'f') + (C.easy ? 's' : '') + '|' + spoken;
    if (ttsBuffers.has(id)) return ttsBuffers.get(id);
    let url = ttsUrls[id];
    if (!url) {
      if (Date.now() < ttsDown || !navigator.onLine) throw new Error('offline');
      const r = await withTimeout(fetch(TTS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: TTS_KEY, Authorization: 'Bearer ' + TTS_KEY }, body: JSON.stringify({ text: spoken, voice: C.voice === 'male' ? 'male' : 'female', slow: !!C.easy }) }), 6000);
      if (!r.ok) { if (r.status === 503 || r.status === 502) ttsDown = Date.now() + 120000; throw new Error('tts ' + r.status); }
      url = (await r.json()).url; ttsUrls[id] = url; saveUrls();
    }
    const bytes = await withTimeout(fetch(url).then((x) => { if (!x.ok) throw new Error('audio'); return x.arrayBuffer(); }), 6000);
    const buf = await new Promise((res, rej) => ac.decodeAudioData(bytes, res, rej));
    ttsBuffers.set(id, buf); if (ttsBuffers.size > 80) ttsBuffers.delete(ttsBuffers.keys().next().value);
    return buf;
  }
  function robot(spoken, opt) {
    if (!('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(spoken);
      if (voice) u.voice = voice;
      u.lang = 'en-GB'; u.rate = (opt && opt.rate) || (C.easy ? 0.88 : 0.95); u.pitch = (opt && opt.pitch) || 1.0;
      const spk = $('.say .spk');
      if (spk) { spk.classList.add('talking'); u.onend = u.onerror = () => spk.classList.remove('talking'); }
      speechSynthesis.speak(u);
    } catch (e) {}
  }
  function stopTts() { ttsSeq++; if (ttsSource) { try { ttsSource.stop(); } catch (e) {} ttsSource = null; } }
  function speak(text, opt) {
    lastSaid = text;
    const box = $('.say .txt'); if (box && !(opt && opt.quiet)) box.textContent = text;
    if (S.muted) return;
    const spoken = text.split(KID).join(SAYNAME).replace(/£(\d+)/g, (m, n) => n + (n === '1' ? ' pound' : ' pounds'));
    stopTts(); try { speechSynthesis.cancel(); } catch (e) {}
    if (!ac || ac.state !== 'running') return robot(spoken, opt);
    const my = ttsSeq;
    ttsBuffer(spoken).then((buf) => {
      if (my !== ttsSeq) return;
      const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start(); ttsSource = src;
      const spk = $('.say .spk'); if (spk) spk.classList.add('talking');
      src.onended = () => { if (ttsSource === src) ttsSource = null; const s2 = $('.say .spk'); if (s2) s2.classList.remove('talking'); };
    }).catch(() => { if (my === ttsSeq) robot(spoken, opt); });
  }
  const hush = () => { stopTts(); try { speechSynthesis.cancel(); } catch (e) {} };

  /* ---------- sound effects (made on the fly, no files) ---------- */
  let ac = null;
  function tone(f, t0, dur, type = 'sine', vol = 0.18) {
    if (!ac || S.muted) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, ac.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol, ac.currentTime + t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t0 + dur);
    o.connect(g).connect(ac.destination); o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + dur + 0.05);
  }
  const sfx = {
    pop() { tone(660, 0, 0.12, 'triangle'); },
    good() { tone(523, 0, 0.15); tone(784, 0.1, 0.2); },
    oops() { tone(220, 0, 0.18, 'square', 0.06); tone(180, 0.12, 0.2, 'square', 0.05); },
    beep() { tone(1400, 0, 0.09, 'square', 0.07); },
    coin() { tone(988, 0, 0.08, 'square', 0.06); tone(1319, 0.07, 0.2, 'square', 0.06); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, 'triangle', 0.2)); },
    splash() { tone(300 + rand(300), 0, 0.15, 'sawtooth', 0.04); },
  };

  /* ---------- people & props ---------- */
  const HUMANS = ['🧒', '👧', '👦', '👵', '👴', '🧑', '👩', '👨', '👱‍♀️', '🧔', '👩‍🦰', '👨‍🦱'];
  const ANIMALS = ['🐶', '🐱', '🐰', '🐹', '🐢', '🦜', '🐴', '🐷'];
  const SILLY = { '🍌': 'banana', '🦆': 'rubber duck', '🧦': 'smelly sock', '🎈': 'balloon', '🧸': 'teddy', '🥦': 'broccoli', '🎺': 'trumpet' };
  const PRAISE = ['Brilliant!', 'Well done!', 'Super!', 'Amazing!', 'Fantastic!', 'Great job!', 'Yes! Spot on!'];
  const sillyPair = () => shuffle(Object.keys(SILLY)).slice(0, 2);

  const DESK_PEOPLE = [['Mr Bear', '🐻'], ['Mrs Bunny', '🐰'], ['Grandma Rose', '👵'], ['Little Leo', '🧒'], ['Captain Fox', '🦊'], ['Princess Poppy', '👸'], ['Mr Wobble', '🤡'], ['Professor Owl', '🦉'], ['Lady Penguin', '🐧'], ['Mr Frog', '🐸']];
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const TIMES = [['9 o\'clock', '🕘'], ['10 o\'clock', '🕙'], ['11 o\'clock', '🕚'], ['12 o\'clock', '🕛'], ['1 o\'clock', '🕐'], ['2 o\'clock', '🕑'], ['3 o\'clock', '🕒']];

  /* ---------- the jobs ---------- */
  const LETTERS = 'EFPTOZLDCHNRUV'.split('');
  const WORDS = [['cat', '🐱'], ['dog', '🐶'], ['sun', '☀️'], ['hat', '🎩'], ['bus', '🚌'], ['pig', '🐷'], ['cup', '☕'], ['bed', '🛏️'], ['fish', '🐟'], ['car', '🚗'], ['frog', '🐸'], ['duck', '🦆'], ['cake', '🎂'], ['star', '⭐'], ['tree', '🌳'], ['moon', '🌙']];
  const WORDS2 = [['rabbit', '🐰'], ['pencil', '✏️'], ['rocket', '🚀'], ['garden', '🌻'], ['dragon', '🐉'], ['flower', '🌸'], ['castle', '🏰'], ['monkey', '🐒'], ['penguin', '🐧'], ['rainbow', '🌈'], ['present', '🎁'], ['football', '⚽'], ['sandwich', '🥪'], ['elephant', '🐘'], ['teacher', '🧑‍🏫'], ['snowman', '⛄']];
  function misspell(w) {
    const a = w.split('');
    if (Math.random() < 0.5 && a.length > 2) { const i = 1 + rand(a.length - 2); [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
    else { const i = rand(a.length); const v = 'aeiou'.includes(a[i]) ? 'aeiou' : 'bdgkmnprst'; let c; do { c = pick(v.split('')); } while (c === a[i]); a[i] = c; }
    const out = a.join(''); return out === w ? w + w.slice(-1) : out;
  }

  const JOBS = [
    { id: 'optician', name: 'Optician', icon: '👓', person: P('👩‍⚕️', '👨‍⚕️'), jc: '#3fb6f0', place: 'Opticians',
      hi: 'You are the optician! You help people see clearly. What shall we do?',
      acts: [
        { id: 'chart', type: 'check', title: 'Eye test chart', icon: '🔤', rounds: 6,
          gen(r) {
            const L = pick(LETTERS), ok = Math.random() < 0.55, said = ok ? L : pick(LETTERS.filter((x) => x !== L));
            const size = [180, 140, 110, 85, 65, 50][r] || 50; const face = pick(HUMANS);
            return { ok, board: `<div class="chart" style="font-size:${size}px">${L}<small>Line ${r + 1}</small></div>`,
              who: `<div class="speaker"><span class="face">${face}</span><span class="bubble">It's ${said}!</span></div>`,
              say: `Look at the letter. The patient says it's ${said}. Are they right?`, explain: ok ? `It was ${L}, they were right!` : `It was ${L}, not ${said}.` };
          } },
        { id: 'glasses', type: 'dress', kind: 'glasses', title: 'Pick the glasses', icon: '🕶️' },
        { id: 'machines', type: 'care', title: 'Eye machines', icon: '🔬', bg: '👓 🔦 👁️',
          steps: [['Sit your patient in the big chair.', '💺'], ['Do the puff of air test. Puff!', '💨'], ['Shine the light in their eyes.', '🔦'], ['Try the lenses. Which is clearer, one or two?', '🔍']],
          thanks: 'Wow, I can see so much better now!' },
        { id: 'desk', type: 'desk', title: 'Reception desk', icon: '📅' },
      ] },
    { id: 'doctor', name: 'Doctor', icon: '🩺', person: P('👩‍⚕️', '👨‍⚕️'), jc: '#ff6b6b', place: 'Doctors',
      hi: 'You are the doctor! Lots of patients need your help today.',
      acts: [
        { id: 'checkup', type: 'care', title: 'Check-up', icon: '🩺', bg: '🏥',
          steps: [['Listen to their heart with your stethoscope.', '🩺'], ['Take their temperature.', '🌡️'], ['Look in their ears with your light.', '🔦'], ['Give them some medicine.', '💊']],
          thanks: 'Thank you doctor, I feel much better!' },
        { id: 'body', type: 'find', title: 'Where does it hurt?', icon: '🤕',
          items: [['ear', '👂'], ['nose', '👃'], ['eye', '👁️'], ['hand', '✋'], ['foot', '🦶'], ['tooth', '🦷'], ['tongue', '👅'], ['arm', '💪'], ['leg', '🦵']],
          ask: (l) => `Ouch! My ${l} hurts! Tap the ${l}.` },
        { id: 'germs', type: 'tap', title: 'Zap the germs', icon: '🦠', target: '🦠', hit: '💊', count: 10, ground: '🫁 ❤️ 🫁',
          say: 'Germs! Tap them all to zap them with medicine!' },
        { id: 'desk', type: 'desk', title: 'Book appointments', icon: '📅' },
      ] },
    { id: 'nurse', name: 'Nurse', icon: '💉', person: P('👩‍⚕️', '👨‍⚕️'), jc: '#4ecdc4', place: 'Hospital',
      hi: 'You are the nurse! You make poorly people feel better.',
      acts: [
        { id: 'care', type: 'care', title: 'Look after a patient', icon: '🛏️', bg: '🛏️ 🏥',
          steps: [['Take their temperature.', '🌡️'], ['Time for the injection. Just a little scratch!', '💉'], ['Put a plaster on it.', '🩹'], ['Give them a lolly for being so brave.', '🍭']],
          thanks: 'That wasn\'t scary at all. Thank you nurse!' },
        { id: 'graze', type: 'care', title: 'Fix a grazed knee', icon: '🩹', bg: '🦵',
          steps: [['First, wash your hands.', '🧼'], ['Clean the graze with cream.', '🧴'], ['Put on a big plaster.', '🩹'], ['Tuck them into bed for a rest.', '🛏️']],
          thanks: 'My knee feels better already!' },
        { id: 'wash', type: 'tap', title: 'Wash away germs', icon: '🫧', target: '🦠', hit: '🫧', count: 10, ground: '🚰 🧼 🚰',
          say: 'Yuck, germs! Tap them to wash them away!' },
      ] },
    { id: 'police', name: 'Police', icon: '🚓', person: P('👮‍♀️', '👮‍♂️'), jc: '#3d5afe', place: 'Police Station',
      hi: 'You are a police officer! You keep everyone safe.',
      acts: [
        { id: 'robber', type: 'find', title: 'Who did it?', icon: '🔎',
          items: [['a cowboy hat', '🤠'], ['big glasses', '🤓'], ['a beard', '🧔'], ['a crown', '🤴'], ['a ninja mask', '🥷'], ['red hair', '👩‍🦰'], ['a party hat', '🥳'], ['sunglasses', '😎'], ['a clown nose', '🤡'], ['white hair', '👴']],
          ask: (l) => `A witness says the robber had ${l}. Tap the robber!` },
        { id: 'catch', type: 'tap', title: 'Catch the robbers', icon: '🦹', target: '🦹', hit: P('👮‍♀️', '👮‍♂️'), count: 8, ground: '🏦 🏠 🏪',
          say: 'Sneaky robbers are popping up! Tap them to catch them!' },
        { id: 'lost', type: 'care', title: 'Help a lost child', icon: '🧒', patient: '🧒', bg: '🏙️',
          steps: [['Write their name in your notebook.', '📒'], ['Call the station on your radio.', '📻'], ['Drive them in the police car.', '🚓'], ['Take them home safe to their family.', '🏠']],
          thanks: 'Thank you! I\'m home with my family!' },
      ] },
    { id: 'fire', name: 'Firefighter', icon: '🚒', person: P('👩‍🚒', '👨‍🚒'), jc: '#ff7a1a', place: 'Fire Station',
      hi: 'You are a firefighter! Nee-naw! Let\'s go!',
      acts: [
        { id: 'fires', type: 'tap', title: 'Put out the fires', icon: '🔥', target: '🔥', hit: '💦', count: 12, ground: '🏠 🏡 🏠 🏡',
          say: 'Fire! Tap the flames to spray them with water!' },
        { id: 'ready', type: 'care', title: 'Get ready to go', icon: '⛑️', patient: P('👩‍🚒', '👨‍🚒'), bg: '🚒',
          steps: [['Put on your helmet.', '⛑️'], ['Put on your big jacket.', '🧥'], ['Pull on your boots.', '🥾'], ['Jump in the fire engine!', '🚒']],
          thanks: 'Ready to go! Nee-naw nee-naw!' },
        { id: 'cat', type: 'care', title: 'Rescue the cat', icon: '🐱', patient: '🐱', bg: '🌳 🌳',
          steps: [['Drive the fire engine to the tree.', '🚒'], ['Put the ladder up the tree.', '🪜'], ['Gently scoop up the cat.', '🤲'], ['Give the cat a fishy treat.', '🐟']],
          thanks: 'Meow! Thank you for saving me!' },
      ] },
    { id: 'vet', name: 'Vet', icon: '🐶', person: P('👩‍⚕️', '👨‍⚕️'), jc: '#8bc34a', place: 'Vets',
      hi: 'You are the vet! You look after poorly animals.',
      acts: [
        { id: 'pet', type: 'care', title: 'Pet check-up', icon: '🩺', patients: ANIMALS, bg: '🐾 🐾 🐾',
          steps: [['Listen to their heart.', '🩺'], ['Weigh them on the scales.', '⚖️'], ['Put a bandage on their poorly paw.', '🩹'], ['Give them a yummy treat.', '🦴']],
          thanks: 'Woof! Purr! Squeak! That means thank you!' },
        { id: 'which', type: 'find', title: 'Find the animal', icon: '🐾',
          items: [['dog', '🐶'], ['cat', '🐱'], ['rabbit', '🐰'], ['hamster', '🐹'], ['horse', '🐴'], ['tortoise', '🐢'], ['parrot', '🦜'], ['pig', '🐷'], ['cow', '🐮'], ['duck', '🦆'], ['mouse', '🐭'], ['fish', '🐠']],
          ask: (l) => `The ${l} is poorly! Can you find the ${l}?` },
        { id: 'desk', type: 'desk', title: 'Book appointments', icon: '📅' },
      ] },
    { id: 'dentist', name: 'Dentist', icon: '🦷', person: P('👩‍⚕️', '👨‍⚕️'), jc: '#00bcd4', place: 'Dentist',
      hi: 'You are the dentist! Let\'s keep those teeth sparkly.',
      acts: [
        { id: 'checkup', type: 'care', title: 'Teeth check-up', icon: '🪥', bg: '🦷 ✨ 🦷',
          steps: [['Look in their mouth with your little mirror.', '🪞'], ['Brush their teeth. Scrub scrub!', '🪥'], ['Give them some water to rinse.', '🥤'], ['Give them a sticker for being good.', '⭐']],
          thanks: 'Look at my sparkly smile!' },
        { id: 'bugs', type: 'tap', title: 'Brush away tooth bugs', icon: '🐛', target: '🐛', hit: '✨', count: 10, ground: '🦷 🦷 🦷 🦷',
          say: 'Tooth bugs! Tap them to brush them away!' },
        { id: 'desk', type: 'desk', title: 'Book appointments', icon: '📅' },
      ] },
    { id: 'paramedic', name: 'Paramedic', icon: '🚑', person: P('👩‍⚕️', '👨‍⚕️'), jc: '#e53935', place: 'Ambulance Station',
      hi: 'You are a paramedic! You rush to help in your ambulance.',
      acts: [
        { id: 'callout', type: 'care', title: 'Emergency call', icon: '📞', bg: '🚑 🏥',
          steps: [['Answer the nine nine nine call.', '📞'], ['Drive the ambulance. Nee-naw!', '🚑'], ['Check the patient is OK.', '🩺'], ['Lift them onto the stretcher.', '🛏️'], ['Take them to hospital.', '🏥']],
          thanks: 'You got here so fast. Thank you!' },
        { id: 'where', type: 'find', title: 'Where\'s the emergency?', icon: '🗺️',
          items: [['the castle', '🏰'], ['the school', '🏫'], ['the beach', '🏖️'], ['the funfair', '🎡'], ['the house', '🏠'], ['the tent', '⛺'], ['the shop', '🏪'], ['the stadium', '🏟️'], ['the mountain', '⛰️']],
          ask: (l) => `Emergency at ${l}! Drive the ambulance to ${l}!` },
      ] },
    { id: 'teacher', name: 'Teacher', icon: '🍎', person: P('👩‍🏫', '👨‍🏫'), jc: '#ab47bc', place: 'School',
      hi: 'You are the teacher! Time to mark the class\'s work.',
      acts: [
        { id: 'sums', type: 'check', title: 'Mark the sums', icon: '➕', rounds: 5,
          gen() {
            const big = C.level === 2, a = 1 + rand(big ? 12 : 5), b = 1 + rand(big ? 8 : 5), ok = Math.random() < 0.55;
            let res = a + b; if (!ok) res += pick([-1, 1, 2]);
            return { ok, board: `<div><div class="slate">${a} + ${b} = ${res}</div><div class="counters">${'🍎'.repeat(a)} ➕ ${'🍎'.repeat(b)}</div></div>`,
              say: `A child wrote ${a} plus ${b} makes ${res}. Is that right?`, explain: ok ? `Yes, ${a} plus ${b} makes ${a + b}.` : `It should be ${a + b}.` };
          } },
        { id: 'spell', type: 'check', title: 'Mark the spellings', icon: '✏️', rounds: 5,
          gen() {
            const [w, e] = pick(C.level === 2 ? WORDS2 : WORDS), ok = Math.random() < 0.5, shown = ok ? w : misspell(w);
            return { ok, board: `<div><div class="pic">${e}</div><div class="slate">${shown}</div></div>`,
              say: `A child wrote the word for ${w}. Is it spelt right?`, explain: ok ? `Yes, that spells ${w}.` : `${w} is spelt ${w.split('').join(', ')}.` };
          } },
        { id: 'words', type: 'find', title: 'Words and pictures', icon: '📖', showWord: true, items: WORDS,
          ask: (l) => `Read the word. Which picture is ${l}?` },
      ] },
    { id: 'chef', name: 'Chef', icon: '🍳', person: P('👩‍🍳', '👨‍🍳'), jc: '#f4a261', place: 'Café',
      hi: 'You are the chef! The café is open. Let\'s cook!',
      acts: [
        { id: 'pizza', type: 'dress', kind: 'pizza', title: 'Make a pizza', icon: '🍕' },
        { id: 'cake', type: 'care', title: 'Bake a cake', icon: '🎂', bg: '🥣 🍳',
          steps: [['Get a big mixing bowl.', '🥣'], ['Crack in the eggs.', '🥚'], ['Add the flour and sugar.', '🌾'], ['Stir it all up.', '🥄'], ['Put a cherry on top!', '🍒']],
          thanks: 'Mmm, that cake is delicious!' },
        { id: 'orders', type: 'find', title: 'Take the orders', icon: '📝',
          items: [['a burger', '🍔'], ['pizza', '🍕'], ['spaghetti', '🍝'], ['a hot dog', '🌭'], ['pancakes', '🥞'], ['ice cream', '🍦'], ['a sandwich', '🥪'], ['soup', '🍲'], ['chips', '🍟'], ['a cupcake', '🧁'], ['a taco', '🌮'], ['salad', '🥗']],
          ask: (l) => `Hello chef! I would like ${l}, please.` },
        { id: 'till', type: 'till', title: 'Café till', icon: '💷', shelf: [['🧁', 1], ['☕', 2], ['🍪', 1], ['🥤', 2], ['🍩', 1], ['🥪', 3], ['🍰', 3], ['🍦', 2]] },
      ] },
    { id: 'shop', name: 'Shopkeeper', icon: '🛒', person: P('👩‍💼', '👨‍💼'), jc: '#26a69a', place: 'Shop',
      hi: 'You are the shopkeeper! Customers are coming in.',
      acts: [
        { id: 'till', type: 'till', title: 'Work the till', icon: '💷', shelf: [['🍌', 1], ['🍎', 1], ['🥛', 2], ['🍞', 2], ['🧀', 3], ['🥚', 2], ['🥕', 1], ['🍇', 3], ['🍓', 2], ['🍫', 1]] },
        { id: 'find', type: 'find', title: 'Find it for me', icon: '🧺',
          items: [['bananas', '🍌'], ['apples', '🍎'], ['milk', '🥛'], ['bread', '🍞'], ['cheese', '🧀'], ['eggs', '🥚'], ['carrots', '🥕'], ['grapes', '🍇'], ['a lemon', '🍋'], ['strawberries', '🍓'], ['broccoli', '🥦'], ['a watermelon', '🍉']],
          ask: (l) => `Excuse me, can I have ${l}, please?` },
      ] },
    { id: 'builder', name: 'Builder', icon: '🏗️', person: P('👷‍♀️', '👷‍♂️'), jc: '#f9a825', place: 'Building Site',
      hi: 'You are a builder! Hard hat on, let\'s build something.',
      acts: [
        { id: 'house', type: 'care', title: 'Build a house', icon: '🏠', patient: '🏠', bg: '🏗️ 🧱',
          steps: [['Put on your hard hat.', '⛑️'], ['Lay the bricks.', '🧱'], ['Saw the wood for the roof.', '🪚'], ['Hammer in the nails. Bang bang!', '🔨'], ['Put in the windows.', '🪟']],
          thanks: 'The house is finished! It looks brilliant!' },
        { id: 'tools', type: 'find', title: 'Pass me the tool', icon: '🧰',
          items: [['hammer', '🔨'], ['saw', '🪚'], ['spanner', '🔧'], ['screwdriver', '🪛'], ['ladder', '🪜'], ['bricks', '🧱'], ['paintbrush', '🖌️'], ['nut and bolt', '🔩']],
          ask: (l) => `Pass me the ${l}, please!` },
        { id: 'holes', type: 'tap', title: 'Fill the potholes', icon: '🕳️', target: '🕳️', hit: '🧱', count: 10, ground: '🚧 🚜 🚧',
          say: 'Bumpy road! Tap the holes to fill them in!' },
      ] },
    { id: 'pilot', name: 'Pilot', icon: '✈️', person: P('👩‍✈️', '👨‍✈️'), jc: '#1e88e5', place: 'Airport',
      hi: 'You are the pilot! Fasten your seatbelts, we\'re off!',
      acts: [
        { id: 'takeoff', type: 'care', title: 'Take off', icon: '🛫', bg: '✈️ 🛫',
          steps: [['Load the suitcases onto the plane.', '🧳'], ['Put on your headset.', '🎧'], ['Talk to the control tower.', '📡'], ['Zoom down the runway and take off!', '✈️']],
          thanks: 'Wheee! We\'re flying! Thank you captain!' },
        { id: 'fly', type: 'find', title: 'Fly to the right place', icon: '🗺️',
          items: [['Paris', '🗼'], ['the beach', '🏖️'], ['the snowy mountains', '🏔️'], ['the desert', '🏜️'], ['the volcano', '🌋'], ['the castle', '🏰'], ['the island', '🏝️'], ['the big city', '🏙️']],
          ask: (l) => `The passengers want to go to ${l}! Tap it!` },
        { id: 'clouds', type: 'tap', title: 'Clear the clouds', icon: '☁️', target: '☁️', hit: '✨', count: 10, ground: '✈️',
          say: 'Cloudy skies! Tap the clouds so you can see where you\'re going!' },
      ] },
    { id: 'astronaut', name: 'Astronaut', icon: '🚀', person: P('👩‍🚀', '👨‍🚀'), jc: '#5e35b1', place: 'Space Station',
      hi: 'You are an astronaut! Let\'s blast off into space!',
      acts: [
        { id: 'blast', type: 'care', title: 'Blast off', icon: '🚀', patient: P('👩‍🚀', '👨‍🚀'), bg: '⭐ 🌙 ⭐',
          steps: [['Climb into the rocket.', '🚀'], ['Count down. Three, two, one!', '🔢'], ['Blast off!', '🔥'], ['Plant a flag on the moon.', '🚩']],
          thanks: 'We made it to the moon! One small step!' },
        { id: 'space', type: 'find', title: 'Fly through space', icon: '🪐',
          items: [['the Moon', '🌙'], ['the Sun', '☀️'], ['Saturn', '🪐'], ['Earth', '🌍'], ['a star', '⭐'], ['a comet', '☄️'], ['the alien', '👽'], ['the satellite', '🛰️']],
          ask: (l) => `Mission control says: fly to ${l}!` },
        { id: 'rocks', type: 'tap', title: 'Zap the space rocks', icon: '💥', target: '🪨', hit: '💥', count: 10, ground: '🌍 🌙',
          say: 'Space rocks ahead! Tap them to zap them!' },
      ] },
    { id: 'farmer', name: 'Farmer', icon: '🚜', person: P('👩‍🌾', '👨‍🌾'), jc: '#7cb342', place: 'Farm',
      hi: 'You are the farmer! The animals are waiting for you.',
      acts: [
        { id: 'morning', type: 'care', title: 'Morning jobs', icon: '🐮', patient: '🐮', bg: '🌾 🏡 🌾',
          steps: [['Milk the cow.', '🥛'], ['Feed the chickens.', '🌾'], ['Collect the eggs.', '🥚'], ['Drive the tractor to the field.', '🚜']],
          thanks: 'Moo! Thank you, farmer!' },
        { id: 'sounds', type: 'find', title: 'Who says that?', icon: '🔊',
          items: [['moo', '🐮'], ['oink', '🐷'], ['baa', '🐑'], ['quack', '🦆'], ['neigh', '🐴'], ['cluck', '🐔'], ['woof', '🐶'], ['meow', '🐱']],
          ask: (l) => `Which animal says ${l}?` },
        { id: 'apples', type: 'tap', title: 'Pick the apples', icon: '🍎', target: '🍎', hit: '🧺', count: 12, ground: '🌳 🌳 🌳',
          say: 'The apples are ready! Tap them to pick them!' },
      ] },
    { id: 'zoo', name: 'Zookeeper', icon: '🦁', person: P('🙋‍♀️', '🙋‍♂️'), jc: '#ff8f00', place: 'Zoo',
      hi: 'You are the zookeeper! Time to look after the animals.',
      acts: [
        { id: 'feed', type: 'find', title: 'Feeding time', icon: '🍖',
          items: [['lion', '🦁'], ['elephant', '🐘'], ['giraffe', '🦒'], ['monkey', '🐒'], ['penguin', '🐧'], ['zebra', '🦓'], ['panda', '🐼'], ['crocodile', '🐊'], ['tiger', '🐯'], ['koala', '🐨']],
          ask: (l) => `The ${l} is hungry! Tap the ${l}.` },
        { id: 'bath', type: 'care', title: 'Bath the elephant', icon: '🐘', patient: '🐘', bg: '🌴 🌴',
          steps: [['Fill the bucket with water.', '🪣'], ['Scrub with the sponge.', '🧽'], ['Rinse with the hose. Splash!', '💦'], ['Give them a juicy watermelon.', '🍉']],
          thanks: 'Pawoo! The elephant is all clean!' },
        { id: 'monkeys', type: 'tap', title: 'Catch the cheeky monkeys', icon: '🐒', target: '🐒', hit: '🍌', count: 10, ground: '🌴 🌳 🌴',
          say: 'The monkeys escaped! Tap them to give them a banana!' },
      ] },
    { id: 'hair', name: 'Hairdresser', icon: '💇', person: P('💇‍♀️', '💇‍♂️'), jc: '#ec407a', place: 'Salon',
      hi: 'You are the hairdresser! Who wants a new hairstyle?',
      acts: [
        { id: 'style', type: 'dress', kind: 'hair', title: 'Make a hairstyle', icon: '✂️' },
        { id: 'wash', type: 'care', title: 'Wash and blow-dry', icon: '🧴', bg: '🪞 💈',
          steps: [['Wash their hair with shampoo.', '🧴'], ['Snip snip with your scissors.', '✂️'], ['Comb it nice and neat.', '🪮'], ['Dry it with the hairdryer.', '💨'], ['Show them in the mirror.', '🪞']],
          thanks: 'I love my new hair! Thank you!' },
      ] },
    { id: 'postie', name: P('Postwoman', 'Postman'), icon: '📮', person: P('👩', '👨'), jc: '#d32f2f', place: 'Post Office',
      hi: P('You are the postwoman! Lots of letters and parcels to deliver.', 'You are the postman! Lots of letters and parcels to deliver.'),
      acts: [
        { id: 'deliver', type: 'find', title: 'Deliver the letters', icon: '✉️',
          items: [['number 1', '1️⃣'], ['number 2', '2️⃣'], ['number 3', '3️⃣'], ['number 4', '4️⃣'], ['number 5', '5️⃣'], ['number 6', '6️⃣'], ['number 7', '7️⃣'], ['number 8', '8️⃣'], ['number 9', '9️⃣']],
          ask: (l) => `This letter is for house ${l}. Which door?` },
        { id: 'parcel', type: 'care', title: 'Deliver a parcel', icon: '📦', bg: '🏠 🏡',
          steps: [['Pick up the parcel.', '📦'], ['Stick on the address label.', '🏷️'], ['Drive the post van.', '🚐'], ['Ring the doorbell. Ding dong!', '🔔']],
          thanks: P('A parcel for me? Thank you, postwoman!', 'A parcel for me? Thank you, postman!') },
      ] },
    { id: 'mechanic', name: 'Mechanic', icon: '🔧', person: P('👩‍🔧', '👨‍🔧'), jc: '#546e7a', place: 'Garage',
      hi: 'You are the mechanic! Let\'s fix some motors.',
      acts: [
        { id: 'car', type: 'care', title: 'Fix the car', icon: '🚗', patient: '🚗', bg: '🔧 🛞',
          steps: [['Change the flat tyre.', '🛞'], ['Tighten the bolts with your spanner.', '🔧'], ['Fill it up with fuel.', '⛽'], ['Wash it until it sparkles.', '🧽']],
          thanks: 'Beep beep! The car works again!' },
        { id: 'next', type: 'find', title: 'Next job, please', icon: '📋',
          items: [['the bus', '🚌'], ['the tractor', '🚜'], ['the motorbike', '🏍️'], ['the bike', '🚲'], ['the racing car', '🏎️'], ['the lorry', '🚚'], ['the taxi', '🚕'], ['the scooter', '🛴']],
          ask: (l) => `Next job: fix ${l}! Tap it.` },
      ] },
    { id: 'scientist', name: 'Scientist', icon: '🔬', person: P('👩‍🔬', '👨‍🔬'), jc: '#00897b', place: 'Lab',
      hi: 'You are a scientist! Let\'s do some experiments.',
      acts: [
        { id: 'potion', type: 'care', title: 'Do an experiment', icon: '🧪', patient: P('👩‍🔬', '👨‍🔬'), bg: '⚗️ 🧪',
          steps: [['Put on your safety goggles.', '🥽'], ['Pour the liquid into the tube.', '🧪'], ['Add one magic drop.', '💧'], ['Look through the microscope.', '🔬']],
          thanks: 'It\'s fizzing! The experiment worked!' },
        { id: 'float', type: 'check', title: 'Float or sink?', icon: '🛁', rounds: 5,
          gen() {
            const [name, em, floats] = pick([['a rubber duck', '🦆', true], ['a stone', '🪨', false], ['a leaf', '🍃', true], ['a key', '🔑', false], ['a ball', '⚽', true], ['a coin', '🪙', false], ['a boat', '⛵', true], ['a spoon', '🥄', false], ['an apple', '🍎', true], ['a hammer', '🔨', false]]);
            const claimFloat = Math.random() < 0.5, ok = claimFloat === floats, claim = claimFloat ? 'float' : 'sink';
            return { ok, board: `<div><div class="pic">${em}</div><div class="slate">It will ${claim.toUpperCase()}</div><div class="counters">🌊 🌊 🌊</div></div>`,
              say: `A scientist says ${name} will ${claim}. Are they right?`, explain: `${name[0].toUpperCase() + name.slice(1)} ${floats ? 'floats' : 'sinks'}!` };
          } },
      ] },
    { id: 'lifeguard', name: 'Lifeguard', icon: '🛟', person: P('🏊‍♀️', '🏊‍♂️'), jc: '#29b6f6', place: 'Beach',
      hi: 'You are the lifeguard! You keep everyone safe at the beach.',
      acts: [
        { id: 'safe', type: 'care', title: 'Beach safety', icon: '🏖️', bg: '🌊 🏖️ 🌊',
          steps: [['Put up the safety flags.', '🚩'], ['Look out to sea with your binoculars.', '🔭'], ['Blow your whistle.', '📣'], ['Put on sun cream.', '🧴']],
          thanks: 'Thanks lifeguard, the beach is safe!' },
        { id: 'rescue', type: 'tap', title: 'Rescue the swimmers', icon: '🛟', target: '🙋', hit: '🛟', count: 8, ground: '🌊 🌊 🌊 🌊',
          say: 'Swimmers need help! Tap them to throw a ring!' },
      ] },
  ];
  const JOB = (id) => JOBS.find((j) => j.id === id);

  /* ---------- layout ---------- */
  const app = $('#app');
  function frame(opts, inner) {
    const stickers = Object.keys(S.done).length;
    app.innerHTML = `
      <header class="top">
        <button class="iconbtn ${opts.back ? '' : 'ghost'}" id="back" aria-label="Back">⬅️</button>
        <h1>${esc(opts.title || C.title)}</h1>
        <button class="iconbtn" id="mute" aria-label="Sound">${S.muted ? '🔇' : '🔊'}</button>
        <button class="iconbtn" id="cases" aria-label="Case file">📁</button>
        <button class="iconbtn" id="book" aria-label="Sticker book">⭐</button>
      </header>
      <main class="view">${inner}</main>`;
    $('#back').onclick = () => { sfx.pop(); go(opts.back); };
    $('#mute').onclick = () => { S.muted = !S.muted; save(); hush(); $('#mute').textContent = S.muted ? '🔇' : '🔊'; if (!S.muted) speak(lastSaid || 'Sound on!'); };
    $('#book').onclick = () => { sfx.pop(); go('#/stickers'); };
    $('#cases').onclick = () => { sfx.pop(); go('#/cases'); };
    void stickers;
  }
  const sayBar = (jc) => `<div class="say" style="--jc:${jc}"><button class="spk" aria-label="Say it again">🗣️</button><div class="txt"></div></div>`;
  function wireSay() { const b = $('.say .spk'); if (b) b.onclick = () => speak(lastSaid); }

  /* Easy-read: first tap says what a button is, second tap opens it */
  let armed = null;
  function easyTap(btn, label, open) {
    if (!C.easy) return open();
    if (armed === btn) { armed = null; return open(); }
    document.querySelectorAll('.armed').forEach((b) => b.classList.remove('armed'));
    armed = btn; btn.classList.add('armed'); sfx.pop(); speak(label + '. Tap again to start!', { quiet: true });
  }

  window.JT = { C, KID, P, speak, hush, sfx, esc, go, pick, rand, shuffle, wait, frame, easyTap, confetti: (c) => confetti(c),
    audio: () => { if (S.muted) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} return ac; },
    leave: null, jobs: () => JOBS, state: () => S, save: () => save(), WORDS, dress: () => DRESS };

  /* ---------- screens ---------- */
  function splash() {
    app.innerHTML = `<div class="splash"><div>
      <div class="logo">🏙️</div><h2>${esc(C.title)}</h2><p>Who will you be today?</p>
      <button class="play press" id="go" aria-label="Start">▶️</button>
      <div class="town">🏥 🚒 🏫 🏪 🚓 🦷</div></div></div>`;
    $('#go').onclick = () => {
      try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {}
      sfx.win(); started = true; go('#/', true);
    };
  }

  function home() {
    const n = Object.keys(S.done).length;
    frame({}, `
      <div class="hello"><h2>Hi ${esc(KID)}! Who do you want to be?</h2>
        <div class="stars">⭐ ${n} sticker${n === 1 ? '' : 's'} · 💖 ${S.helped} helped</div></div>
      ${window.JTExtras ? JTExtras.homeTop() : ''}
      <div class="grid">${JOBS.map((j, i) => {
        const all = (j.acts.length > 0 && j.acts.every((a) => S.done[j.id + '.' + a.id]));
        return `<button class="tile" style="--jc:${j.jc};animation-delay:${i * 60}ms" data-j="${j.id}">
          ${all ? '<span class="done">🏆</span>' : ''}<span class="ps">${j.person}</span>
          <span class="em">${j.icon}</span><span class="nm">${j.name}</span><span class="band"></span></button>`;
      }).join('')}${window.JTExtras ? JTExtras.homeTiles() : ''}</div>`);
    if (window.JTExtras) JTExtras.wireHome();
    app.querySelector('.grid').onclick = (e) => { const t = e.target.closest('.tile'); if (t && t.dataset.j) easyTap(t, JOB(t.dataset.j).name, () => { sfx.pop(); go('#/job/' + t.dataset.j); }); };
    speak(`Hi ${KID}! Who do you want to be today?`);
  }

  function jobScreen(j) {
    frame({ back: '#/', title: j.name }, `
      <div class="hero" style="--jc:${j.jc}"><div class="who">${j.person}</div><div><h2>${j.icon} ${j.name}</h2><p>${esc(j.hi)}</p></div></div>
      ${window.JTExtras ? JTExtras.jobTop(j) : ''}
      ${window.JTPretend ? JTPretend.section(j) : ''}
      ${j.acts.length ? '<h3 class="sect">🎮 Games</h3>' : ''}
      <div class="acts" id="games">${j.acts.map((a, i) => {
        const got = S.done[j.id + '.' + a.id];
        return `<button class="act" style="--jc:${j.jc};animation-delay:${i * 80}ms" data-a="${a.id}"><span class="em">${a.icon}</span>
          <span><span class="nm">${esc(a.title)}</span><br><span class="st">${got ? '⭐ Sticker got!' : 'Tap to play'}</span></span></button>`;
      }).join('')}</div>`);
    $('#games').onclick = (e) => { const t = e.target.closest('.act'); if (t) easyTap(t, j.acts.find((x) => x.id === t.dataset.a).title, () => { sfx.pop(); go(`#/play/${j.id}/${t.dataset.a}`); }); };
    if (window.JTPretend) JTPretend.wire(j);
    if (window.JTExtras) JTExtras.wireJob(j);
    window.dispatchEvent(new CustomEvent('jt:open', { detail: { job: j.id, name: j.name } }));
    speak(j.hi + ' You can play pretend with someone, or play a game.');
  }

  function play(j, a) {
    frame({ back: '#/job/' + j.id, title: a.title }, `${sayBar(j.jc)}<div class="stage" id="stage" style="--jc:${j.jc}"></div>`);
    wireSay();
    const el = $('#stage');
    const finish = (helps = 1) => win(j, a, helps);
    (Object.assign({ care: gameCare, check: gameCheck, find: gameFind, tap: gameTap, dress: gameDress, desk: gameDesk, till: gameTill }, (window.JTExtras && JTExtras.games) || {}))[a.type](el, j, a, finish);
  }

  function stickers() {
    frame({ back: '#/', title: 'Sticker book' }, `
      <div class="hello"><h2>${esc(KID)}'s stickers</h2><div class="stars">⭐ ${Object.keys(S.done).length} of ${JOBS.reduce((n, j) => n + j.acts.length, 0)} · 💖 ${S.helped} people helped</div></div>
      <div class="book">${JOBS.filter((j) => j.acts.length).map((j, i) => {
        const all = (j.acts.length > 0 && j.acts.every((a) => S.done[j.id + '.' + a.id]));
        return `<div class="row" style="--jc:${j.jc};animation-delay:${i * 50}ms"><div class="jn"><span>${j.icon}</span>${j.name}</div>
          ${j.acts.map((a) => `<div class="stk ${S.done[j.id + '.' + a.id] ? 'got' : ''}" title="${esc(a.title)}">${a.icon}</div>`).join('')}
          ${all ? '<span class="trophy">🏆</span>' : ''}</div>`;
      }).join('')}</div>
      <button class="reset press" id="reset">🗑️ Start again</button>`);
    $('#reset').onclick = () => (window.JTExtras ? JTExtras.lock('Start again with no stickers?', () => { S.done = {}; S.helped = 0; save(); stickers(); speak('All clean! Time to earn some new stickers.'); }) : confirmReset());
    speak(`Here are all your stickers, ${KID}! Get every sticker in a job to win a gold trophy.`);
  }

  function confirmReset() {
    sfx.pop();
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = `<div class="winbox"><div style="font-size:80px">🗑️</div><h2>Start again?</h2><p>All your stickers and trophies will be rubbed out.</p>
      <div class="winbtns"><button id="no" class="main">No, keep them</button><button id="yes">Yes, start again</button></div></div>`;
    document.body.appendChild(o);
    speak('Do you want to rub out all your stickers and start again?');
    o.querySelector('#no').onclick = () => { o.remove(); speak('Phew! Your stickers are safe.'); };
    o.querySelector('#yes').onclick = () => { S.done = {}; S.helped = 0; save(); o.remove(); stickers(); speak('All clean! Time to earn some new stickers.'); };
  }

  /* ---------- winning ---------- */
  function confetti(colours) {
    for (let i = 0; i < 70; i++) {
      const c = document.createElement('i');
      c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = pick(colours);
      c.style.setProperty('--dx', (Math.random() * 200 - 100) + 'px');
      c.style.setProperty('--rot', (Math.random() * 900 - 450) + 'deg');
      c.style.animationDuration = 1.8 + Math.random() * 1.8 + 's';
      c.style.animationDelay = Math.random() * 0.4 + 's';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 4200);
    }
  }
  function win(j, a, helps) {
    const k = j.id + '.' + a.id, first = !S.done[k];
    const before = j.acts.length > 0 && j.acts.every((x) => S.done[j.id + '.' + x.id]);
    S.done[k] = (S.done[k] || 0) + 1; S.helped += helps; save();
    window.dispatchEvent(new CustomEvent('jt:sticker', { detail: { job: j.id, jobName: j.name, act: a.id, title: a.title, first } }));
    const trophy = !before && j.acts.every((x) => S.done[j.id + '.' + x.id]);
    sfx.win(); confetti([C.theme.a, C.theme.b, C.theme.c, j.jc, '#ffffff']);
    const o = document.createElement('div');
    o.className = 'overlay'; o.style.setProperty('--jc', j.jc);
    o.innerHTML = `<div class="winbox"><div class="bigstk">${trophy ? '🏆' : a.icon}</div>
      <h2>${pick(['Brilliant', 'Amazing', 'Super', 'Fantastic'])}, ${esc(KID)}!</h2>
      <p>${trophy ? `You got every ${j.name} sticker! Gold trophy!` : first ? `You earned the ${esc(a.title)} sticker!` : 'Another great job!'}</p>
      <div class="winbtns"><button class="main" id="again">🔁 Play again</button><button id="more">${j.icon} More ${j.name}</button><button id="jobs">🏙️ New job</button></div></div>`;
    document.body.appendChild(o);
    speak(trophy ? `Wow ${KID}! You got every ${j.name} sticker! You win the gold trophy!` : first ? `Brilliant job, ${KID}! You earned a new sticker!` : `Great job, ${KID}!`);
    const close = (to) => { o.remove(); sfx.pop(); go(to, true); };
    o.querySelector('#again').onclick = () => close(location.hash);
    o.querySelector('#more').onclick = () => close('#/job/' + j.id);
    o.querySelector('#jobs').onclick = () => close('#/');
  }

  /* ---------- game: care (tap the right tool in order) ---------- */
  function gameCare(el, j, a, finish) {
    const patient = a.patient || pick(a.patients || HUMANS);
    const steps = a.steps;
    const tools = shuffle([...new Set(steps.map((s) => s[1]))].concat(sillyPair()));
    let i = 0, busy = false;
    el.innerHTML = `
      <div class="scene">${a.bg ? `<div class="bgem">${a.bg}</div>` : ''}<div class="patient bob" id="pt">${patient}</div></div>
      <div class="dots">${steps.map(() => '<span class="dot"></span>').join('')}</div>
      <div class="tools">${tools.map((t, k) => `<button class="tool" style="animation-delay:${k * 60}ms" data-t="${t}">${t}</button>`).join('')}</div>`;
    const pt = $('#pt', el);
    speak(steps[0][0]);
    el.querySelector('.tools').onclick = async (e) => {
      const b = e.target.closest('.tool'); if (!b || busy) return;
      const t = b.dataset.t;
      if (t === steps[i][1]) {
        busy = true; sfx.good();
        await flyTo(b, pt, t);
        hearts(pt);
        el.querySelectorAll('.dot')[i].classList.add('on');
        i++;
        if (i >= steps.length) { speak(a.thanks || 'Thank you, I feel much better!'); await wait(2200); finish(1); }
        else { speak(pick(PRAISE) + ' ' + steps[i][0]); busy = false; }
      } else {
        sfx.oops(); b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 500);
        speak(SILLY[t] ? `Silly! A ${SILLY[t]} won't help! ${steps[i][0]}` : `Not yet! ${steps[i][0]}`);
      }
    };
  }
  function flyTo(from, to, em) {
    const r1 = from.getBoundingClientRect(), r2 = to.getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'flyer'; f.textContent = em;
    f.style.left = r1.left + r1.width / 2 - 30 + 'px'; f.style.top = r1.top + r1.height / 2 - 30 + 'px';
    document.body.appendChild(f);
    const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2), dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
    const anim = f.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 80}px) scale(1.5) rotate(-15deg)` }, { transform: `translate(${dx}px,${dy}px) scale(1.2) rotate(10deg)` }], { duration: 600, easing: 'ease-in-out' });
    return new Promise((res) => { anim.onfinish = () => { f.remove(); to.classList.remove('ouch'); void to.offsetWidth; to.classList.add('ouch'); res(); }; });
  }
  function hearts(near) {
    const box = near.parentElement;
    for (let k = 0; k < 3; k++) {
      const hh = document.createElement('div'); hh.className = 'heart'; hh.textContent = pick(['💖', '✨', '⭐']);
      hh.style.left = 35 + Math.random() * 30 + '%'; hh.style.top = 30 + Math.random() * 20 + '%'; hh.style.animationDelay = k * 0.15 + 's';
      box.appendChild(hh); setTimeout(() => hh.remove(), 1600);
    }
  }

  /* ---------- game: check (tick or cross) ---------- */
  function gameCheck(el, j, a, finish) {
    const rounds = a.rounds || 5; let r = 0, cur = null, busy = false;
    el.innerHTML = `<div class="board" id="bd"></div><div id="who"></div>
      <div class="yn"><button class="big" data-v="1" aria-label="Right">✅</button><button class="big" data-v="0" aria-label="Wrong">❌</button></div>
      <div class="dots">${Array.from({ length: rounds }, () => '<span class="dot"></span>').join('')}</div>`;
    const next = () => { cur = a.gen(r); $('#bd', el).innerHTML = cur.board; $('#who', el).innerHTML = cur.who || ''; speak(cur.say); busy = false; };
    next();
    el.querySelector('.yn').onclick = async (e) => {
      const b = e.target.closest('.big'); if (!b || busy) return; busy = true;
      const right = (b.dataset.v === '1') === cur.ok;
      if (right) { sfx.good(); speak(pick(PRAISE) + ' ' + cur.explain); } else { sfx.oops(); speak('Oh! ' + cur.explain); }
      b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 400 });
      el.querySelectorAll('.dot')[r].classList.add('on');
      await wait(2300); r++;
      if (r >= rounds) finish(rounds); else next();
    };
  }

  /* ---------- game: find (tap the right picture) ---------- */
  function gameFind(el, j, a, finish) {
    const rounds = 5; let r = 0, ans = null, busy = false;
    const used = [];
    el.innerHTML = `<div id="wd"></div><div class="choices" id="ch"></div>
      <div class="dots">${Array.from({ length: rounds }, () => '<span class="dot"></span>').join('')}</div>`;
    const next = () => {
      const pool = a.items.filter((x) => !used.includes(x)); ans = pick(pool.length ? pool : a.items); used.push(ans);
      const opts = shuffle([ans].concat(others(a.items, ans, 3)));
      $('#wd', el).innerHTML = a.showWord ? `<div class="word">${ans[0]}</div>` : '';
      $('#ch', el).innerHTML = opts.map((o, k) => `<button class="choice${a.textChoices ? ' wordchoice' : ''}" style="animation-delay:${k * 70}ms" data-l="${esc(o[0])}">${o[1]}</button>`).join('');
      speak(a.ask(ans[0])); busy = false;
    };
    next();
    $('#ch', el).onclick = async (e) => {
      const b = e.target.closest('.choice'); if (!b || busy) return;
      if (b.dataset.l === ans[0]) {
        busy = true; sfx.good(); b.classList.add('right'); speak(pick(PRAISE));
        el.querySelectorAll('.dot')[r].classList.add('on');
        await wait(1500); r++;
        if (r >= rounds) finish(rounds); else next();
      } else { sfx.oops(); b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 500); speak('Try again! ' + a.ask(ans[0])); }
    };
  }

  /* ---------- game: tap (whack the targets) ---------- */
  function gameTap(el, j, a, finish) {
    const need = a.count || 10; let got = 0, live = 0, over = false;
    el.innerHTML = `<div class="counter" id="cnt">${a.target} 0 / ${need}</div><div class="field" id="fd"><div class="ground">${a.ground || ''}</div></div>`;
    const fd = $('#fd', el);
    speak(a.say);
    const spawn = () => {
      if (over || !document.body.contains(fd)) return;
      if (live < 3 && got + live < need) {
        const t = document.createElement('button'); t.className = 'target'; t.textContent = a.target;
        t.style.left = 12 + Math.random() * 76 + '%'; t.style.top = 18 + Math.random() * 56 + '%';
        fd.appendChild(t); live++;
      }
      setTimeout(spawn, Math.max(450, 1100 - got * 50));
    };
    fd.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('.target'); if (!t || t.classList.contains('hit') || over) return;
      t.classList.add('hit'); t.textContent = a.hit; live--; got++;
      if (a.hit === '💦' || a.hit === '🫧') sfx.splash(); else sfx.pop();
      setTimeout(() => t.remove(), 500);
      $('#cnt', el).textContent = `${a.target} ${got} / ${need}`;
      if (got === Math.floor(need / 2)) speak('Halfway there! Keep going!');
      if (got >= need) {
        over = true; fd.querySelectorAll('.target:not(.hit)').forEach((x) => x.remove());
        speak('You got them all!'); setTimeout(() => finish(1), 1500);
      }
    });
    setTimeout(spawn, 600);
  }

  /* ---------- game: dress up (glasses fitting, pizza making) ---------- */
  const SKINS = ['#f9d7c0', '#eab38f', '#c98a5e', '#8d5a3b', '#5e3a24'];
  const HAIRS = ['#3b2414', '#f2c94c', '#a0522d', '#111', '#e07a5f'];
  function lens(shape, cx, cy, flip) {
    const m = flip ? ` transform="translate(${2 * cx},0) scale(-1,1)"` : '';
    switch (shape) {
      case 'square': return `<rect x="${cx - 30}" y="${cy - 23}" width="60" height="46" rx="8"/>`;
      case 'cat': return `<path${m} d="M${cx - 34},${cy - 20} L${cx + 28},${cy - 14} Q${cx + 30},${cy + 24} ${cx},${cy + 24} Q${cx - 30},${cy + 22} ${cx - 34},${cy - 20}Z"/>`;
      case 'heart': return `<path d="M${cx},${cy + 26} C${cx - 44},${cy} ${cx - 30},${cy - 34} ${cx},${cy - 12} C${cx + 30},${cy - 34} ${cx + 44},${cy} ${cx},${cy + 26}Z"/>`;
      case 'star': { let pts = []; for (let k = 0; k < 10; k++) { const rr = k % 2 ? 15 : 34, an = Math.PI / 5 * k - Math.PI / 2; pts.push((cx + rr * Math.cos(an)).toFixed(1) + ',' + (cy + rr * Math.sin(an)).toFixed(1)); } return `<polygon points="${pts.join(' ')}"/>`; }
      default: return `<circle cx="${cx}" cy="${cy}" r="28"/>`;
    }
  }
  const DRESS = {
    glasses: {
      intro: 'A new patient needs glasses! Pick the shape, the colour and some sparkle.',
      done: 'I love my new glasses! I look fabulous!',
      groups: [
        { key: 'shape', name: 'Shape', opts: [['round', '⭕'], ['square', '⬜'], ['cat', '🐱'], ['heart', '❤️'], ['star', '⭐']] },
        { key: 'colour', name: 'Colour', swatch: true, opts: [['#e63946'], ['#ff8fab'], ['#9b5de5'], ['#3a86ff'], ['#2ec4b6'], ['#ffbe0b'], ['#111111'], ['#8d6e63']] },
        { key: 'bling', name: 'Sparkle', opts: [['none', '🚫'], ['⭐', '⭐'], ['💖', '💖'], ['🦋', '🦋'], ['🌈', '🌈'], ['⚡', '⚡'], ['🌸', '🌸']] },
      ],
      init: () => ({ shape: 'round', colour: '#e63946', bling: 'none', skin: pick(SKINS), hair: pick(HAIRS) }),
      draw(s) {
        const g = `fill="rgba(200,230,255,.35)" stroke="${s.colour}" stroke-width="8" stroke-linejoin="round"`;
        const bling = s.bling === 'none' ? '' : `<text x="22" y="82" font-size="30">${s.bling}</text><text x="150" y="82" font-size="30">${s.bling}</text>`;
        return `<svg viewBox="0 0 200 220" role="img" aria-label="Patient wearing glasses"><g class="sway">
          <ellipse cx="100" cy="120" rx="78" ry="86" fill="${s.skin}"/>
          <circle cx="22" cy="118" r="14" fill="${s.skin}"/><circle cx="178" cy="118" r="14" fill="${s.skin}"/>
          <path d="M24,96 C20,30 180,30 176,96 C150,60 60,50 24,96Z" fill="${s.hair}"/>
          <circle cx="70" cy="104" r="7" fill="#2b2250"/><circle cx="130" cy="104" r="7" fill="#2b2250"/>
          <circle cx="58" cy="140" r="10" fill="#ff8fab" opacity=".5"/><circle cx="142" cy="140" r="10" fill="#ff8fab" opacity=".5"/>
          <path d="M78,158 Q100,178 122,158" fill="none" stroke="#2b2250" stroke-width="6" stroke-linecap="round"/>
          <g ${g}>${lens(s.shape, 70, 104, false)}${lens(s.shape, 130, 104, true)}</g>
          <path d="M98,102 Q100,96 102,102" fill="none" stroke="${s.colour}" stroke-width="8"/>
          <line x1="36" y1="100" x2="18" y2="108" stroke="${s.colour}" stroke-width="7" stroke-linecap="round"/>
          <line x1="164" y1="100" x2="182" y2="108" stroke="${s.colour}" stroke-width="7" stroke-linecap="round"/>
          ${bling}</g></svg>`;
      },
    },
    hair: {
      intro: 'A customer wants a new hairstyle! Pick the style, the colour and something pretty.',
      done: 'Wow! I love my new hair!',
      groups: [
        { key: 'style', name: 'Style', opts: [['short', '✂️'], ['long', '👱‍♀️'], ['curly', '🌀'], ['spiky', '⚡'], ['bunches', '🎀'], ['bald', '🥚']] },
        { key: 'colour', name: 'Colour', swatch: true, opts: [['#3b2414'], ['#f2c94c'], ['#111111'], ['#d2691e'], ['#ff6fb5'], ['#3a86ff'], ['#9b5de5'], ['#2ec4b6']] },
        { key: 'extra', name: 'Finishing touch', opts: [['none', '🚫'], ['🎀', '🎀'], ['👑', '👑'], ['🌸', '🌸'], ['⭐', '⭐'], ['🦋', '🦋']] },
      ],
      init: () => ({ style: 'short', colour: '#3b2414', extra: 'none', skin: pick(SKINS) }),
      draw(s) {
        const c = s.colour; let back = '', front = '';
        if (s.style === 'short') front = `<path d="M24,96 C20,30 180,30 176,96 C150,60 60,50 24,96Z" fill="${c}"/>`;
        if (s.style === 'long') { back = `<path d="M26,90 C10,160 20,210 50,214 L150,214 C180,210 190,160 174,90Z" fill="${c}"/>`; front = `<path d="M24,100 C18,26 182,26 176,100 C160,56 40,56 24,100Z" fill="${c}"/>`; }
        if (s.style === 'curly') front = [[40, 70], [64, 46], [100, 36], [136, 46], [160, 70], [30, 100], [170, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="26" fill="${c}"/>`).join('');
        if (s.style === 'spiky') front = `<polygon points="24,100 30,40 52,70 66,20 86,62 100,12 114,62 134,20 148,70 170,40 176,100 140,66 60,66" fill="${c}"/>`;
        if (s.style === 'bunches') { back = `<circle cx="18" cy="80" r="30" fill="${c}"/><circle cx="182" cy="80" r="30" fill="${c}"/>`; front = `<path d="M24,96 C20,30 180,30 176,96 C150,60 60,50 24,96Z" fill="${c}"/>`; }
        const extra = s.extra === 'none' ? '' : `<text x="100" y="${s.style === 'bald' ? 40 : 30}" font-size="40" text-anchor="middle">${s.extra}</text>`;
        return `<svg viewBox="0 0 200 230" role="img" aria-label="Customer's hairstyle"><g class="sway">${back}
          <ellipse cx="100" cy="120" rx="78" ry="86" fill="${s.skin}"/>
          <circle cx="22" cy="118" r="14" fill="${s.skin}"/><circle cx="178" cy="118" r="14" fill="${s.skin}"/>
          ${front}
          <circle cx="70" cy="110" r="8" fill="#2b2250"/><circle cx="130" cy="110" r="8" fill="#2b2250"/>
          <circle cx="58" cy="140" r="10" fill="#ff8fab" opacity=".5"/><circle cx="142" cy="140" r="10" fill="#ff8fab" opacity=".5"/>
          <path d="M78,158 Q100,178 122,158" fill="none" stroke="#2b2250" stroke-width="6" stroke-linecap="round"/>${extra}</g></svg>`;
      },
    },
    pizza: {
      intro: 'A hungry customer wants pizza! Pick the sauce, the cheese and your toppings.',
      done: 'Yum yum! That is the best pizza ever!',
      groups: [
        { key: 'sauce', name: 'Sauce', opts: [['#d62828', '🍅'], ['#f6f1e1', '🥛'], ['#5a9a3a', '🌿']] },
        { key: 'cheese', name: 'Cheese', opts: [['lots', '🧀'], ['none', '🚫']] },
        { key: 'top', name: 'Toppings', multi: true, opts: [['🍄', '🍄'], ['🫑', '🫑'], ['🍅', '🍅'], ['🍍', '🍍'], ['🌽', '🌽'], ['🫒', '🫒'], ['🍖', '🍖'], ['🌶️', '🌶️']] },
      ],
      init: () => ({ sauce: '#d62828', cheese: 'lots', top: [] }),
      draw(s) {
        const spots = [[70, 70], [130, 66], [100, 100], [62, 120], [138, 122], [96, 146], [100, 52], [148, 94], [52, 92], [120, 150], [80, 160], [150, 140]];
        let tops = '';
        s.top.forEach((t, k) => { for (let q = 0; q < 3; q++) { const [x, y] = spots[(k * 3 + q * 4) % spots.length]; tops += `<text x="${x + (k % 2) * 6}" y="${y + q}" font-size="22" text-anchor="middle" dominant-baseline="middle">${t}</text>`; } });
        const cheese = s.cheese === 'lots' ? [[80, 80], [120, 90], [90, 125], [130, 130], [70, 110], [110, 60]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="18" ry="11" fill="#ffd166" opacity=".9"/>`).join('') : '';
        return `<svg viewBox="0 0 200 200" role="img" aria-label="Pizza"><g class="sway">
          <circle cx="100" cy="100" r="92" fill="#e9b872"/><circle cx="100" cy="100" r="92" fill="none" stroke="#c98d43" stroke-width="6" stroke-dasharray="6 10"/>
          <circle cx="100" cy="100" r="76" fill="${s.sauce}"/>${cheese}${tops}</g></svg>`;
      },
    },
  };
  function gameDress(el, j, a, finish) {
    const D = DRESS[a.kind]; const s = D.init();
    el.innerHTML = `<div class="dress"><div class="mirror" id="mr"></div><div class="groups">${D.groups.map((g) => `
      <div class="group"><h3>${g.name}</h3><div class="opts" data-g="${g.key}">${g.opts.map((o) => `
        <button class="opt" data-v="${o[0]}" aria-label="${g.name}">${g.swatch ? `<span class="sw" style="background:${o[0]}"></span>` : o[1]}</button>`).join('')}</div></div>`).join('')}
      </div></div><button class="donebtn" id="dn">All done! ✨</button>`;
    const paint = () => {
      $('#mr', el).innerHTML = D.draw(s);
      el.querySelectorAll('.opts').forEach((row) => row.querySelectorAll('.opt').forEach((b) => {
        const v = s[row.dataset.g]; b.classList.toggle('sel', Array.isArray(v) ? v.includes(b.dataset.v) : v === b.dataset.v);
      }));
    };
    paint(); speak(D.intro);
    el.querySelector('.groups').onclick = (e) => {
      const b = e.target.closest('.opt'); if (!b) return; sfx.pop();
      const k = b.parentElement.dataset.g, g = D.groups.find((x) => x.key === k);
      if (g.multi) { const arr = s[k]; const i = arr.indexOf(b.dataset.v); if (i >= 0) arr.splice(i, 1); else if (arr.length < 4) arr.push(b.dataset.v); }
      else s[k] = b.dataset.v;
      paint();
    };
    $('#dn', el).onclick = async () => { sfx.good(); speak(D.done); hearts($('#mr svg', el)); await wait(2000); finish(1); };
  }

  /* ---------- game: reception desk (book appointments) ---------- */
  function gameDesk(el, j, a, finish) {
    const people = shuffle(DESK_PEOPLE).slice(0, 3); let n = 0;
    const visit = () => {
      const [name, face] = people[n];
      el.innerHTML = `<div class="desk"><div class="visitor"><span class="face">${face}</span><span class="bubble">Hello! I'm ${name}.</span></div>
        <div class="dots">${people.map((_, k) => `<span class="dot ${k < n ? 'on' : ''}"></span>`).join('')}</div><div id="step" style="width:100%"></div></div>`;
      speak(`Hello! I'm ${name}. Can I book an appointment at the ${j.place.toLowerCase()}, please? Which day can I come?`);
      const st = $('#step', el);
      st.innerHTML = `<div class="pickrow">${DAYS.map((d, k) => `<button class="pick" style="animation-delay:${k * 60}ms" data-d="${d}"><span class="em">📅</span>${d}</button>`).join('')}</div>`;
      st.onclick = (e) => {
        const b = e.target.closest('.pick'); if (!b) return; sfx.pop();
        const day = b.dataset.d;
        speak(`${day}, lovely! What time?`);
        st.innerHTML = `<div class="pickrow">${TIMES.map((t, k) => `<button class="pick" style="animation-delay:${k * 50}ms" data-t="${t[0]}"><span class="em">${t[1]}</span>${t[0]}</button>`).join('')}</div>`;
        st.onclick = async (e2) => {
          const b2 = e2.target.closest('.pick'); if (!b2) return; sfx.good(); st.onclick = null;
          const time = b2.dataset.t;
          st.innerHTML = `<div class="card"><h3>${esc(KID)}'s ${j.place}</h3><div class="big1">${face} ${name}</div><div style="font-size:28px;font-weight:800">${day} at ${time}</div><span class="stamp">✅</span></div>`;
          st.style.display = 'grid'; st.style.placeItems = 'center';
          speak(`Here's your card. ${name}, ${day} at ${time}. See you then!`);
          await wait(3200); n++;
          if (n >= people.length) finish(people.length); else visit();
        };
      };
    };
    visit();
  }

  /* ---------- game: till (scan, then take the money) ---------- */
  function gameTill(el, j, a, finish) {
    const rounds = 2; let r = 0;
    const serve = () => {
      const basket = shuffle(a.shelf).slice(0, C.level === 2 ? 3 : 2 + rand(2)); const total = basket.reduce((n, x) => n + x[1], 0);
      const face = pick(HUMANS); let scanned = 0, sum = 0, paid = 0;
      el.innerHTML = `<div class="till">
        <div class="panel"><h3>${face} Customer's basket</h3><div class="items" id="bk">${basket.map((x, k) => `<button class="item" style="animation-delay:${k * 80}ms" data-k="${k}"><span class="em">${x[0]}</span><span class="pr">£${x[1]}</span></button>`).join('')}</div></div>
        <div class="panel"><h3>🧾 Till</h3><div class="total" id="tt">£0</div><div class="paid" id="pd"></div><div class="coins" id="cn" hidden>
          <button class="coin silver" data-v="1">£1</button><button class="coin" data-v="2">£2</button><button class="coin note" data-v="5">£5</button>${C.level === 2 ? '<button class="coin note" data-v="10" style="background:linear-gradient(135deg,#ff8a3d,#d9531e)">£10</button>' : ''}</div></div></div>
        <div class="dots">${Array.from({ length: rounds }, (_, k) => `<span class="dot ${k < r ? 'on' : ''}"></span>`).join('')}</div>`;
      speak(`A customer is here! Tap each thing in the basket to scan it. Beep!`);
      $('#bk', el).onclick = (e) => {
        const b = e.target.closest('.item'); if (!b || b.classList.contains('scanned')) return;
        sfx.beep(); b.classList.add('scanned'); sum += basket[+b.dataset.k][1]; scanned++;
        $('#tt', el).textContent = '£' + sum;
        if (scanned === basket.length && C.level === 2 && total < 10) {
          const ch = 10 - total, opts = shuffle([ch, ch + 1, Math.max(1, ch - 1) === ch ? ch + 2 : Math.max(1, ch - 1)]);
          $('#pd', el).innerHTML = `<div style="font-size:22px;font-weight:800;margin:6px 0">The customer gives you a 💷 £10 note. How much change?</div><div class="pickrow">${opts.map((o) => `<button class="pick" data-c="${o}">🪙 £${o}</button>`).join('')}</div>`;
          speak(`That's £${total}. The customer gives you a ten pound note. How much change do they get?`);
          $('#pd', el).onclick = async (e2) => { const b2 = e2.target.closest('.pick'); if (!b2) return;
            if (+b2.dataset.c === ch) { sfx.coin(); speak(`Yes! £${ch} change. Ka-ching!`); $('#pd', el).onclick = null; await wait(2400); r++; if (r >= rounds) finish(rounds); else serve(); }
            else { sfx.oops(); b2.classList.add('shake'); speak(`Not quite. Ten take away ${total} is…?`); } };
        } else if (scanned === basket.length) {
          $('#cn', el).hidden = false;
          speak(`That's £${total}, please! Now take the money. Tap the coins to make £${total}.`);
        } else speak(`Beep! £${sum} so far.`);
      };
      $('#cn', el).onclick = async (e) => {
        const b = e.target.closest('.coin'); if (!b) return;
        sfx.coin(); paid += +b.dataset.v;
        $('#pd', el).insertAdjacentHTML('beforeend', `<span>${+b.dataset.v >= 5 ? '💷' : '🪙'}</span>`);
        $('#tt', el).textContent = `£${paid} of £${total}`;
        if (paid === total) {
          $('#cn', el).hidden = true; speak('Ka-ching! Exactly right. Thank you, have a lovely day!');
          await wait(2400); r++;
          if (r >= rounds) finish(rounds); else serve();
        } else if (paid > total) {
          sfx.oops(); speak(`Oops, that's too much! Let's count again. We need £${total}.`);
          paid = 0; $('#pd', el).innerHTML = ''; $('#tt', el).textContent = `£0 of £${total}`;
        } else speak(`£${paid}. We need £${total}.`);
      };
    };
    serve();
  }

  /* ---------- router ---------- */
  let started = false;
  function go(hash, force) { if (location.hash === hash && force) route(); else location.hash = hash; }
  function route() {
    hush(); document.querySelectorAll('.overlay,.full').forEach((o) => o.remove()); armed = null;
    if (window.JT.leave) { try { window.JT.leave(); } catch (e) {} window.JT.leave = null; }
    if (!started) return splash();
    const p = (location.hash || '#/').slice(2).split('/');
    window.scrollTo(0, 0);
    if (p[0] === 'job' && JOB(p[1])) return jobScreen(JOB(p[1]));
    if (p[0] === 'play' && JOB(p[1])) { const j = JOB(p[1]), act = j.acts.find((x) => x.id === p[2]); if (act) return play(j, act); }
    if (p[0] === 'stickers') return stickers();
    if (p[0] === 'kit' && JOB(p[1]) && window.JTPretend) return JTPretend.open(JOB(p[1]), p[2]);
    if (p[0] === 'cases' && window.JTPretend) return JTPretend.cases(p[1]);
    return home();
  }
  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
