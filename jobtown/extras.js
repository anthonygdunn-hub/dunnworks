/* Job Town extras: ID badge, waiting room, phone, shift mode, parent lock, screen time,
 * school words, writing practice, job facts, print-out props, job maker, Christmas workshop,
 * Dunn Hub link (weekly email + stars) and play together on two iPads.
 * Local data: <key>-settings, <key>-usage, <key>-photo, <key>-myjobs, <key>-queue. */
(function () {
  'use strict';
  const JT = window.JT, PR = window.JTPretend;
  const { C, KID, P, speak, hush, sfx, esc, go, pick, rand, shuffle, wait, easyTap } = JT;
  const $ = (s, r = document) => r.querySelector(s);
  const SLUG = C.key.replace('jobtown-', '');
  const API = 'https://acdpgarasgfhvupzsbxf.supabase.co/functions/v1/jt-sync';
  const ANON = 'sb_publishable_OWTVpDyadL1lITnCp4gfAQ_EZxVHldY';
  const ls = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(C.key + '-' + k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(C.key + '-' + k, JSON.stringify(v)); } catch (e) {} } };

  const YEAR1 = 'the a do to today of said says are were was is his has I you your they be he me she we no go so by my here there where love come some one once ask friend school put push pull full house our'.split(' ');
  const SET = Object.assign({ limit: 0, words: C.easy ? YEAR1 : [], stars: true, token: null, linked: false }, ls.get('settings', {}));
  const saveSet = () => ls.set('settings', SET);

  /* =================================================================== parent lock */
  function lock(msg, onOK) {
    const o = document.createElement('div'); o.className = 'overlay lockbox';
    o.innerHTML = `<div class="winbox"><div style="font-size:64px">🔒</div><h2>Grown-ups only</h2><p>${esc(msg)}</p>
      <button class="holdbtn" id="hold"><span class="fill"></span><b>Hold for 3 seconds</b></button>
      <div class="winbtns" style="margin-top:14px"><button id="cancel">Cancel</button></div></div>`;
    document.body.appendChild(o);
    speak('Ask a grown-up to hold the button.', { quiet: true });
    const btn = o.querySelector('#hold'); let t = 0;
    const start = (e) => { e.preventDefault(); btn.classList.add('holding'); t = setTimeout(() => { o.remove(); sfx.good(); onOK(); }, 3000); };
    const stop = () => { btn.classList.remove('holding'); clearTimeout(t); };
    btn.addEventListener('pointerdown', start); ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
    o.querySelector('#cancel').onclick = () => { stop(); o.remove(); };
  }

  /* =================================================================== screen time */
  const today = () => new Date().toISOString().slice(0, 10);
  function usage() { const u = ls.get('usage', { d: today(), s: 0, extra: 0 }); if (u.d !== today()) return { d: today(), s: 0, extra: 0 }; return u; }
  let warned = false;
  setInterval(() => {
    if (document.hidden) return;
    const u = usage(); u.s += 15; ls.set('usage', u);
    if (!SET.limit) return;
    const left = SET.limit * 60 + u.extra * 60 - u.s;
    if (left <= 120 && left > 0 && !warned) { warned = true; speak(`Two more minutes, ${KID}, then it's time to close up!`); }
    if (left <= 0 && !$('.closed')) closedScreen();
  }, 15000);
  function closedScreen() {
    hush();
    const job = (location.hash.match(/#\/(?:job|kit|play)\/([^/]+)/) || [])[1];
    const j = job && JT.jobs().find((x) => x.id === job);
    const d = document.createElement('div'); d.className = 'closed';
    d.innerHTML = `<div class="closedin"><div class="cicon">${j ? j.icon : '🏙️'}</div><h2>Time to close the ${j ? esc(j.place.toLowerCase()) : 'town'}!</h2>
      <p>Great work today, ${esc(KID)}. Job Town opens again tomorrow.</p><div class="closedsign">CLOSED</div>
      <button class="reset" id="more10">🔒 Grown-ups: 10 more minutes</button></div>`;
    document.body.appendChild(d);
    speak(`Time to close the ${j ? j.place.toLowerCase() : 'town'}! Great work today, ${KID}.`);
    d.querySelector('#more10').onclick = () => lock('Give 10 more minutes?', () => { const u = usage(); u.extra += 10; ls.set('usage', u); warned = false; d.remove(); });
  }
  // check on load too
  setTimeout(() => { if (SET.limit && usage().s >= SET.limit * 60 + usage().extra * 60) closedScreen(); }, 1500);

  /* =================================================================== facts */
  const FACTS = {
    optician: ['Opticians check eyes and help choose glasses that fit just right.', 'The eye chart has big letters at the top and tiny letters at the bottom.', 'Some people wear contact lenses instead of glasses. They sit right on the eye!'],
    doctor: ['Doctors use a stethoscope to listen to your heart and your breathing.', 'Your heart beats about one hundred times every minute when you are little.', 'Doctors study for a very long time. At least five years at university!'],
    nurse: ['Nurses look after patients in hospital, day and night.', 'Florence Nightingale was a famous nurse who carried a lamp at night to check on soldiers.', 'Nurses take your temperature to check if you have a fever.'],
    police: ['In the UK you call nine nine nine in an emergency.', 'Some police officers ride horses, and some have police dogs to help them.', 'Police officers help lost people find their way home.'],
    fire: ['Fire engines carry a huge ladder and lots of hoses.', 'Firefighters can put on all their kit in about one minute!', 'A smoke alarm beeps loudly to warn you if there is smoke.'],
    vet: ['Vets look after all kinds of animals, from hamsters to horses.', 'Some vets work at zoos and look after lions and elephants.', 'Dogs have a much better sense of smell than people.'],
    dentist: ['You should brush your teeth for two minutes, twice a day.', 'Children have twenty baby teeth. Grown-ups have thirty two teeth!', 'Your baby teeth fall out to make room for your big teeth.'],
    paramedic: ['Paramedics drive ambulances to help people quickly.', 'Ambulances have flashing blue lights and a loud siren so cars move out of the way.', 'Some paramedics fly in air ambulance helicopters!'],
    teacher: ['Teachers help children learn to read, write and count.', 'Some teachers teach just one thing, like music or PE.', 'The very first schools were thousands of years old!'],
    chef: ['A head chef wears a tall white hat.', 'Chefs taste their food all the time to make it just right.', 'Pizza first came from Italy.'],
    shop: ['Shopkeepers scan the barcode on things to see the price.', 'The black and white stripes on a barcode are a secret code for the till.', 'Shops put the milk at the back so you walk past other things!'],
    builder: ['Builders wear hard hats to keep their heads safe.', 'Bricks are made from clay that is baked very hot.', 'A crane can lift things as heavy as lots of elephants!'],
    pilot: ['Pilots talk to the control tower before they take off.', 'Big planes fly higher than the clouds.', 'There are usually two pilots: the captain and the first officer.'],
    astronaut: ['Astronauts float in space because there is no gravity pulling them down.', 'It takes about three days to fly to the Moon.', 'Astronauts sleep in sleeping bags tied to the wall so they do not float away!'],
    farmer: ['Cows give us milk, and hens give us eggs.', 'Farmers get up very early to look after their animals.', 'A tractor helps farmers plough the fields.'],
    zoo: ['Zookeepers feed the animals and keep their homes clean.', 'Giraffes are the tallest animals in the world.', 'Elephants can drink loads of water with their trunks.'],
    hair: ['Hairdressers cut, wash and style hair.', 'Your hair grows about one centimetre every month.', 'Hair dye can make hair any colour, even blue or pink!'],
    postie: ['Postal workers deliver letters and parcels to every house.', 'A stamp shows that you have paid to send a letter.', 'Royal Mail delivers millions of letters every day.'],
    mechanic: ['Mechanics fix cars, vans and motorbikes.', 'A car needs oil to help its engine run smoothly.', 'Mechanics lift cars up high so they can work underneath.'],
    scientist: ['Scientists ask questions and do experiments to find answers.', 'Scientists wear goggles to keep their eyes safe.', 'A microscope makes tiny things look big.'],
    lifeguard: ['Lifeguards watch swimmers and keep them safe.', 'At the beach, swim between the red and yellow flags.', 'Lifeguards use a ring or a rescue board to help swimmers.'],
    xmas: ['Santa lives at the North Pole with his elves.', 'Rudolph has a shiny red nose to light the way.', 'People leave a mince pie and a carrot out for Santa and his reindeer.'],
  };

  /* =================================================================== titles for badges */
  const TITLE = { doctor: 'Dr', vet: 'Dr', dentist: 'Dr', optician: 'Optician', nurse: 'Nurse', police: 'Officer', fire: 'Firefighter', paramedic: 'Paramedic',
    teacher: P('Miss', 'Mr'), chef: 'Chef', shop: 'Shopkeeper', builder: 'Builder', pilot: 'Captain', astronaut: 'Commander', farmer: 'Farmer', zoo: 'Zookeeper',
    hair: 'Stylist', postie: P('Postwoman', 'Postman'), mechanic: 'Mechanic', scientist: 'Professor', lifeguard: 'Lifeguard', xmas: 'Elf' };

  /* =================================================================== phone calls */
  const CALLERS = [['Grandma', '👵'], ['Mr Bear', '🐻'], ['Mrs Bunny', '🐰'], ['Captain Fox', '🦊'], ['Princess Poppy', '👸'], ['Professor Owl', '🦉'], ['Mr Frog', '🐸'], ['Lady Penguin', '🐧']];
  const CALLS = {
    optician: ['I can\'t see the telly properly. Can I have an eye test, please?', 'I sat on my glasses! Can you fix them?', 'Can I book an eye test for my grandson, please?'],
    doctor: ['I have a very bad tummy ache. Can I see the doctor?', 'I keep sneezing! Achoo! Can you help?', 'I bumped my knee. Can I come in today?'],
    nurse: ['Hello nurse, my patient in bed three needs some medicine.', 'Can you take my temperature, please? I feel hot.', 'I need a plaster for my finger!'],
    police: ['Help! Someone has taken my bike!', 'There is a very noisy dog barking in the street.', 'I have lost my teddy in the park!'],
    fire: ['Help! There\'s a cat stuck up a tree!', 'Help! There is smoke coming from the kitchen!', 'My smoke alarm keeps beeping. Can you check it?'],
    vet: ['My dog has hurt his paw. Can I bring him in?', 'My hamster won\'t eat his food.', 'My cat needs a check-up, please.'],
    dentist: ['My tooth is wobbly! What should I do?', 'Can I book a check-up, please?', 'I ate too many sweets and my tooth hurts!'],
    paramedic: ['Help! Someone has fallen off their bike!', 'Grandad has a very bad tummy ache!', 'Someone has been stung by a bee!'],
    teacher: ['Hello, I\'m a new pupil. Can I join your class?', 'My child has left their lunchbox at school.', 'What time does school finish today?'],
    chef: ['Hello, I\'d like to order a pizza, please!', 'Can I book a table for four tonight?', 'Do you have any chocolate cake?'],
    shop: ['Do you have any bananas today?', 'What time does your shop close?', 'Can you save me a loaf of bread, please?'],
    builder: ['My roof is leaking! Can you fix it?', 'Can you build me a treehouse, please?', 'My wall has fallen down!'],
    pilot: ['Control tower here. You are clear to land.', 'Can I book two seats to Spain, please?', 'Captain, a passenger has lost their teddy on the plane!'],
    astronaut: ['Mission control here. Are you ready for blast off?', 'We can see a strange alien spaceship near you!', 'Please bring back a moon rock for the museum.'],
    farmer: ['Can I buy a dozen eggs, please?', 'One of your sheep has escaped into my garden!', 'Do you have any carrots for my rabbit?'],
    zoo: ['Hello! Is the zoo open today?', 'The penguins look very hungry!', 'Can I adopt a lion, please?'],
    hair: ['Can I book a haircut for Saturday, please?', 'I want my hair dyed rainbow colours!', 'My fringe is in my eyes. Can you trim it?'],
    postie: ['I\'m waiting for a parcel. Is it coming today?', 'Can you deliver a birthday card for me?', 'I wasn\'t in when you came. Can you bring it back?'],
    mechanic: ['My car is making a funny noise!', 'I have a flat tyre. Can you help?', 'Can you give my car a wash, please?'],
    scientist: ['Hello professor, can you help with my experiment?', 'I found a strange bug. What is it?', 'Can you make a volcano experiment for my school?'],
    lifeguard: ['Is it safe to swim today?', 'My child has lost their armbands at the pool!', 'There is a big wave coming!'],
    xmas: ['Ho ho ho! It\'s Santa. Are the presents ready?', 'This is Rudolph. My nose is ready to shine!', 'Hello elf! Please check the naughty and nice list.'],
  };

  /* =================================================================== extra tools */
  const T = PR.types;

  // ID badge with photo
  T.badge = function (el, j) {
    let stream = null; let photo = ls.get('photo', null);
    const title = TITLE[j.id] || j.name;
    const d = PR.full(j, 'light', `<div class="badgewrap"><div class="lanyard"></div><div class="badge" id="bd">
      <div class="bhead" style="background:${j.jc}">${j.icon} ${esc(KID)}'s ${esc(j.place)}</div>
      <div class="bphoto" id="bp">${photo ? `<img src="${photo}" alt="Photo">` : '<video id="bv" playsinline autoplay muted></video>'}</div>
      <div class="bname">${esc(title)} ${esc(KID)}</div><div class="bjob">${esc(j.name)}</div><div class="bbar">||| |||| || ||||| |||</div></div></div>`,
      PR.fbtn('snap', '📸', photo ? 'New photo' : 'Take photo') + PR.fbtn('print', '🖨️', 'Print') + PR.fbtn('share', '📤', 'Share'));
    const startCam = () => {
      const v = d.querySelector('#bv'); if (!v || !navigator.mediaDevices) return;
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then((s) => { stream = s; v.srcObject = s; }).catch(() => { d.querySelector('#bp').innerHTML = `<div class="bnocam">${j.person}</div>`; });
    };
    PR.onLeave(() => { if (stream) stream.getTracks().forEach((t) => t.stop()); });
    if (!photo) { startCam(); speak('Smile for your badge photo! Tap take photo.'); } else speak(`Here is your badge, ${title} ${KID}!`);
    PR.onBar(d, {
      snap: (b) => {
        const v = d.querySelector('#bv');
        if (!v) { d.querySelector('#bp').innerHTML = '<video id="bv" playsinline autoplay muted></video>'; b.innerHTML = '<span>📸</span>Take photo'; startCam(); return; }
        if (!v.videoWidth) return;
        const c = document.createElement('canvas'); c.width = c.height = 320; const x = c.getContext('2d'); const s = Math.min(v.videoWidth, v.videoHeight);
        x.translate(320, 0); x.scale(-1, 1); x.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, 320, 320);
        photo = c.toDataURL('image/jpeg', 0.75); ls.set('photo', photo); if (stream) stream.getTracks().forEach((t) => t.stop());
        d.querySelector('#bp').innerHTML = `<img src="${photo}" alt="Photo">`; b.innerHTML = '<span>📸</span>New photo'; sfx.good(); speak(`Lovely! Here is your badge, ${title} ${KID}!`);
      },
      print: () => { const p = document.createElement('div'); p.className = 'print-area'; p.innerHTML = d.querySelector('.badgewrap').outerHTML; document.body.appendChild(p); setTimeout(() => { window.print(); setTimeout(() => p.remove(), 3000); }, 300); },
      share: async (b) => { await shareCanvas(await badgeCanvas(j, title, photo), `${title} ${KID} badge.png`, b); },
    });
  };
  async function badgeCanvas(j, title, photo) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 900; const x = c.getContext('2d'); const f = '"Baloo 2",Arial,sans-serif';
    x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 900); x.fillStyle = j.jc; x.fillRect(0, 0, 640, 130);
    x.fillStyle = '#fff'; x.font = `bold 40px ${f}`; x.textAlign = 'center'; x.fillText(`${j.icon} ${KID}'s ${j.place}`, 320, 82);
    if (photo) { const im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = photo; }); x.drawImage(im, 140, 170, 360, 360); }
    else { x.font = '240px serif'; x.fillText(j.person, 320, 450); }
    x.fillStyle = '#2b2250'; x.font = `bold 60px ${f}`; x.fillText(`${title} ${KID}`, 320, 620); x.font = `40px ${f}`; x.fillStyle = '#6b6390'; x.fillText(j.name, 320, 680);
    x.fillStyle = '#2b2250'; for (let i = 0; i < 40; i++) x.fillRect(150 + i * 9, 740, (i * 7) % 3 + 2, 90);
    return c;
  }
  async function shareCanvas(cv, name, btn) {
    const old = btn && btn.innerHTML; if (btn) btn.innerHTML = '<span>⏳</span>Wait…';
    try {
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png')); const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
    } catch (e) {}
    if (btn) btn.innerHTML = old;
  }

  // Waiting room ticket machine
  T.waiting = function (el, j) {
    const st = ls.get('queue-' + j.id, { next: 1, now: 0 });
    const d = PR.full(j, 'light', `<div class="wroom"><div class="nowboard"><small>Now seeing</small><b id="now">${st.now || '–'}</b><span>Room 1</span></div>
      <div class="tmachine"><div class="tslot" id="slot"></div><button class="donebtn" id="take">🎟️ Take a ticket</button></div></div>`,
      PR.fbtn('next', '🔔', 'Next please!') + PR.fbtn('reset', '🔄', 'Start again'));
    const save = () => ls.set('queue-' + j.id, st);
    d.querySelector('#take').onclick = () => {
      const n = st.next++; save(); sfx.beep();
      const slot = d.querySelector('#slot'); slot.innerHTML = `<div class="ticket">${j.icon}<b>${n}</b><small>${esc(j.place)}</small></div>`;
      speak(`You are number ${n}. Please take a seat.`);
    };
    PR.onBar(d, {
      next: () => {
        if (st.now >= st.next - 1) { speak('Nobody is waiting. Take a ticket first!'); return; }
        st.now++; save(); const b = d.querySelector('#now'); b.textContent = st.now; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
        const ac = JT.audio(); if (ac) { [659, 523].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.2, ac.currentTime + i * 0.45); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + i * 0.45 + 0.8); o.connect(g).connect(ac.destination); o.start(ac.currentTime + i * 0.45); o.stop(ac.currentTime + i * 0.45 + 0.9); }); }
        setTimeout(() => { if (document.body.contains(d)) speak(`Number ${st.now}, to room one, please!`); }, 900);
      },
      reset: () => { st.next = 1; st.now = 0; save(); d.querySelector('#now').textContent = '–'; d.querySelector('#slot').innerHTML = ''; speak('The waiting room is empty.'); },
    });
    speak('Give each patient a ticket. Then call them in with Next please!');
  };

  // Phone
  function ringtone(on) {
    const ac = JT.audio(); if (!ac) return () => {};
    let stop = false; const ring = () => { if (stop) return; [0, 0.25].forEach((t) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.type = 'square'; g.gain.setValueAtTime(0.06, ac.currentTime + t); g.gain.setValueAtTime(0, ac.currentTime + t + 0.2); o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.22); }); setTimeout(ring, 1600); };
    if (on) ring(); return () => { stop = true; };
  }
  T.phone = function (el, j) {
    let stopRing = () => {}; let dial = '';
    const calls = CALLS[j.id] || [`Hello, is that ${KID}'s ${j.place}? I need your help, please!`, 'Hello! Can I book an appointment, please?', 'Thank you so much for helping me yesterday!'];
    const d = PR.full(j, 'dark phonebox', `<div class="phone"><div class="pscreen" id="ps"><div class="ptime">${new Date().toTimeString().slice(0, 5)}</div><div class="pmsg">📱 ${esc(KID)}'s ${esc(j.place)}</div></div>
      <div class="pad12" id="pk">${'123456789*0#'.split('').map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>
      <div class="pacts"><button class="pcall" id="dial">📞</button><button class="pdel" id="del">⌫</button></div></div>`,
      PR.fbtn('incoming', '🔔', 'Incoming call') + PR.fbtn('write', '📝', 'Write it down'));
    const ps = d.querySelector('#ps');
    PR.onLeave(() => stopRing());
    const incoming = () => {
      const [name, em] = pick(CALLERS), line = pick(calls);
      ps.innerHTML = `<div class="caller ring">${em}</div><div class="cname2">${esc(name)}</div><div class="pmsg">is calling…</div><div class="ansrow"><button class="no" id="dec">❌</button><button class="yes" id="ans">📞</button></div>`;
      stopRing(); stopRing = ringtone(true);
      ps.querySelector('#ans').onclick = () => { stopRing(); ps.innerHTML = `<div class="caller">${em}</div><div class="cname2">${esc(name)}</div><div class="pline">"${esc(line)}"</div><button class="no hang" id="hang">Hang up</button>`; speak(line, { quiet: true, pitch: 1.05 }); ps.querySelector('#hang').onclick = hang; };
      ps.querySelector('#dec').onclick = hang;
    };
    const hang = () => { stopRing(); hush(); ps.innerHTML = `<div class="pmsg">📞 Call ended</div>`; sfx.pop(); };
    d.querySelector('#pk').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; sfx.beep(); dial = (dial + b.dataset.k).slice(0, 11); ps.innerHTML = `<div class="dialnum">${esc(dial)}</div>`; };
    d.querySelector('#del').onclick = () => { dial = dial.slice(0, -1); ps.innerHTML = `<div class="dialnum">${esc(dial) || '&nbsp;'}</div>`; };
    d.querySelector('#dial').onclick = () => {
      if (!dial) { speak('Type a number first!'); return; }
      const num = dial; dial = '';
      ps.innerHTML = `<div class="dialnum">${esc(num)}</div><div class="pmsg">Calling…</div>`; stopRing(); stopRing = ringtone(true);
      setTimeout(() => {
        stopRing();
        if (num === '999' || num === '112') {
          ps.innerHTML = `<div class="pline">"Emergency. Which service do you need?"</div><div class="svc"><button data-g="police">🚓 Police</button><button data-g="fire">🚒 Fire</button><button data-g="paramedic">🚑 Ambulance</button></div>`;
          speak('Emergency. Which service do you need? Police, fire or ambulance?', { quiet: true });
          ps.querySelector('.svc').onclick = (e) => { const b = e.target.closest('button'); if (b) { speak('Putting you through now!', { quiet: true }); setTimeout(() => go('#/job/' + b.dataset.g), 1200); } };
        } else {
          const [name, em] = pick(CALLERS); const line = pick([`Hello? It's ${name}! How are you today?`, `Hello, ${name} speaking. Who is this?`, `Hello! You've called ${name}. What can I do for you?`]);
          ps.innerHTML = `<div class="caller">${em}</div><div class="pline">"${esc(line)}"</div><button class="no hang" id="hang">Hang up</button>`; speak(line, { quiet: true }); ps.querySelector('#hang').onclick = hang;
        }
      }, 3200);
    };
    PR.onBar(d, { incoming, write: () => { const f = (PR.kits[j.id] || []).find((t) => t.type === 'form'); if (f) go(`#/kit/${j.id}/${f.id}`); } });
    speak('Ring ring! Tap incoming call, or dial a number. In an emergency, real people dial nine nine nine.');
    setTimeout(() => { if (document.body.contains(ps)) incoming(); }, 1500);
  };

  // Christmas countdown
  T.xmascount = function (el, j) {
    const now = new Date(); let xm = new Date(now.getFullYear(), 11, 25); if (now > new Date(now.getFullYear(), 11, 25, 23, 59)) xm = new Date(now.getFullYear() + 1, 11, 25);
    const sleeps = Math.ceil((xm - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    PR.full(j, 'dark xmasbox', `<div class="snow"></div><div class="xc"><div class="xbig">${sleeps === 0 ? '🎄' : sleeps}</div><div class="xlbl">${sleeps === 0 ? 'It\'s Christmas Day!' : sleeps === 1 ? 'sleep until Christmas!' : 'sleeps until Christmas!'}</div><div style="font-size:70px">🎅🦌🛷</div></div>`);
    speak(sleeps === 0 ? 'Merry Christmas!' : `${sleeps} ${sleeps === 1 ? 'sleep' : 'sleeps'} until Christmas!`);
  };

  /* add the shared tools to every job's kit */
  const WAITING_JOBS = ['optician', 'doctor', 'nurse', 'vet', 'dentist', 'hair', 'shop', 'chef', 'postie', 'mechanic', 'xmas'];
  function addSharedTools(id) {
    const kit = PR.kits[id] || (PR.kits[id] = []);
    if (kit.some((t) => t.id === 'phone')) return;
    kit.push({ id: 'phone', type: 'phone', title: 'Phone calls', icon: '📞' });
    if (WAITING_JOBS.includes(id) || id.startsWith('my-')) kit.push({ id: 'waiting', type: 'waiting', title: 'Waiting room tickets', icon: '🎟️' });
    kit.push({ id: 'badge', type: 'badge', title: 'My ID badge', icon: '🪪' });
  }

  /* =================================================================== school words + writing practice */
  const words = () => (SET.words && SET.words.length ? SET.words : YEAR1);
  const teacher = JT.jobs().find((x) => x.id === 'teacher');
  const diary = { id: 'diary', type: 'find', title: 'School words', icon: '📝', textChoices: true, ask: (l) => `Find the word: ${l}.` };
  Object.defineProperty(diary, 'items', { get: () => words().map((w) => [w, w]) });
  teacher.acts.push(diary, { id: 'trace', type: 'trace', title: 'Writing practice', icon: '✍️' });

  const games = {
    trace(el, j, a, finish) {
      const list = shuffle([KID, ...(C.easy ? words().slice(0, 30) : ['doctor', 'police', 'rocket', 'castle', 'garden']), j.name.toLowerCase()]).slice(0, 5);
      let i = 0;
      el.innerHTML = `<div class="tracebox"><canvas id="tc"></canvas></div><div class="dots">${list.map(() => '<span class="dot"></span>').join('')}</div>
        <div class="pickrow"><button class="pick" id="say"><span class="em">🗣️</span>Say it</button><button class="pick" id="clr"><span class="em">🧽</span>Rub out</button><button class="pick" id="nx"><span class="em">✅</span>Done!</button></div>`;
      const cv = $('#tc', el), x = cv.getContext('2d'); let W = 0, H = 0, down = false, lx = 0, ly = 0;
      const guide = () => {
        const dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
        x.strokeStyle = '#d7e6ff'; x.lineWidth = 2; [0.3, 0.7].forEach((f) => { x.beginPath(); x.moveTo(0, H * f); x.lineTo(W, H * f); x.stroke(); });
        const w = list[i]; let size = H * 0.55; x.font = `600 ${size}px "Baloo 2","Comic Sans MS",sans-serif`;
        while (x.measureText(w).width > W * 0.9 && size > 30) { size -= 6; x.font = `600 ${size}px "Baloo 2","Comic Sans MS",sans-serif`; }
        x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.setLineDash([6, 8]); x.lineWidth = 3; x.strokeStyle = '#9aa6c7'; x.strokeText(w, W / 2, H * 0.7); x.setLineDash([]);
        x.lineCap = x.lineJoin = 'round';
      };
      const pt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); [lx, ly] = pt(e); });
      cv.addEventListener('pointermove', (e) => { if (!down) return; const [px, py] = pt(e); x.strokeStyle = j.jc; x.lineWidth = 12; x.beginPath(); x.moveTo(lx, ly); x.lineTo(px, py); x.stroke(); lx = px; ly = py; });
      ['pointerup', 'pointercancel'].forEach((ev) => cv.addEventListener(ev, () => { down = false; }));
      const show = () => { requestAnimationFrame(guide); speak(`Trace the word: ${list[i]}.`); };
      show();
      $('#say', el).onclick = () => speak(list[i]);
      $('#clr', el).onclick = () => guide();
      $('#nx', el).onclick = async () => { sfx.good(); el.querySelectorAll('.dot')[i].classList.add('on'); i++; if (i >= list.length) { speak('Beautiful writing!'); await wait(1200); finish(list.length); } else { speak(pick(['Lovely!', 'Brilliant writing!', 'Super!'])); setTimeout(show, 700); } };
    },
  };

  /* =================================================================== Christmas workshop (December to 6 January) */
  const now = new Date(), XMAS = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
  const NICE = [['Tidied their bedroom', '🧹', true], ['Shared their toys', '🧸', true], ['Said thank you', '🙏', true], ['Helped wash up', '🍽️', true], ['Brushed their teeth', '🪥', true],
    ['Drew on the walls', '🖍️', false], ['Pulled the cat\'s tail', '🐱', false], ['Refused to eat dinner', '🍝', false], ['Shouted at their sister', '📢', false], ['Hid the TV remote', '📺', false]];
  if (XMAS) {
    const xj = { id: 'xmas', name: "Santa's Workshop", icon: '🎅', person: P('🧝‍♀️', '🧝‍♂️'), jc: '#d62828', place: 'Workshop',
      hi: 'Ho ho ho! You are one of Santa\'s elves. Christmas is coming!',
      acts: [
        { id: 'wrap', type: 'care', title: 'Wrap a present', icon: '🎁', patient: '🎅', bg: '🎄 ❄️ 🎄',
          steps: [['Get a box.', '📦'], ['Put a toy inside.', '🧸'], ['Wrap it in paper.', '🎁'], ['Stick on a big bow.', '🎀'], ['Put it in Santa\'s sack.', '🛍️']], thanks: 'Ho ho ho! Brilliant wrapping, elf!' },
        { id: 'deliver', type: 'find', title: 'Pick the right present', icon: '🛷',
          items: [['a teddy', '🧸'], ['a bike', '🚲'], ['a football', '⚽'], ['a robot', '🤖'], ['a video game', '🎮'], ['some paints', '🎨'], ['a kite', '🪁'], ['a guitar', '🎸'], ['a dinosaur', '🦖']],
          ask: (l) => `Dear Santa, please can I have ${l}?` },
        { id: 'snow', type: 'tap', title: 'Catch the snowflakes', icon: '❄️', target: '❄️', hit: '✨', count: 12, ground: '⛄ 🎄 🏠 🎄', say: 'It\'s snowing! Tap the snowflakes to catch them!' },
        { id: 'nice', type: 'check', title: 'Naughty or nice?', icon: '😇', rounds: 5,
          gen() { const [deed, em, good] = pick(NICE); return { ok: good, board: `<div><div class="pic">${em}</div><div class="slate" style="font-size:clamp(28px,5vw,44px)">${deed}</div></div>`, say: `Someone ${deed.toLowerCase()}. Is that nice? Tap tick for nice, cross for naughty.`, explain: good ? 'That\'s nice! On the nice list!' : 'That\'s naughty! Oh dear!' }; } },
      ] };
    JT.jobs().unshift(xj);
    PR.kits.xmas = [
      { id: 'count', type: 'xmascount', title: 'Sleeps until Christmas', icon: '🗓️' },
      { id: 'list', type: 'form', style: 'report', title: 'Naughty or nice list', icon: '📜', heading: 'Naughty or Nice List', who: 'Name', stamp: 'NICE LIST',
        fields: [{ k: 'This year they have been', pick: [['Very nice', '😇'], ['Mostly nice', '🙂'], ['A bit cheeky', '😜'], ['Naughty!', '😈']] },
          { k: 'Good deeds', pick: NICE.filter((n) => n[2]).map((n) => [n[0], n[1]]), multi: true }, { k: 'Elf notes', text: true }] },
      { id: 'letter', type: 'form', style: 'report', title: 'Letter to Santa', icon: '✉️', heading: 'Letter to Santa', who: 'From', stamp: 'SENT TO THE NORTH POLE',
        fields: [{ k: 'Dear Santa, I would like', pick: [['A teddy', '🧸'], ['A bike', '🚲'], ['A football', '⚽'], ['A doll', '🪆'], ['A robot', '🤖'], ['A game', '🎮'], ['Art stuff', '🎨'], ['A surprise', '🎁']], multi: true },
          { k: 'Draw your present', draw: true }, { k: 'Message for Santa', text: true }] },
      { id: 'cert', type: 'form', style: 'certificate', title: 'Nice list certificate', icon: '🏅', heading: 'Official Nice List Certificate', who: 'Who gets it?', stamp: 'APPROVED BY SANTA',
        fields: [{ k: 'For', pick: [['Being kind all year', '💖'], ['Helping at home', '🧹'], ['Being a super elf', '🧝'], ['Being good for Mummy and Daddy', '😇']] }] },
    ];
  }

  /* =================================================================== custom jobs (job maker) */
  const ICONS = ['🦄', '🐉', '🧚', '🦸', '🧙', '🏴‍☠️', '🤖', '🎨', '🎤', '⚽', '🎪', '🍦', '🧁', '🐴', '🐶', '🌳', '🚂', '🚀', '🏰', '💎', '📚', '🎮', '🍕', '🌈', '🐟', '🦋', '🌻', '🧸', '🎂', '🚲', '🎸', '📸'];
  const SWATCH = ['#ff4f9a', '#9b5cff', '#3fb6f0', '#26a69a', '#7cb342', '#f9a825', '#ff7a1a', '#e53935'];
  const QBANK = [
    { k: 'How are they feeling?', pick: [['Happy', '😀'], ['OK', '🙂'], ['Poorly', '🤒'], ['Sad', '😢'], ['Grumpy', '😠']] },
    { k: 'What do they need?', pick: [['Help', '🙋'], ['Fixing', '🔧'], ['Cleaning', '🧽'], ['Something new', '✨'], ['A cuddle', '🤗']], multi: true },
    { k: 'How many?', pick: [['1', '1️⃣'], ['2', '2️⃣'], ['3', '3️⃣'], ['Loads', '🔢']] },
    { k: 'What colour?', pick: [['Red', '🟥'], ['Blue', '🟦'], ['Green', '🟩'], ['Yellow', '🟨'], ['Purple', '🟪'], ['Pink', '🌸']] },
    { k: 'How did it go?', pick: [['Brilliant', '⭐'], ['Good', '👍'], ['Tricky', '😬']] },
    { k: 'Was it magic?', pick: [['Yes', '✨'], ['No', '❌']] },
    { k: 'Draw a picture', draw: true },
    { k: 'Notes', text: true },
  ];
  function customToJob(c) {
    return { id: c.id, name: c.name, icon: c.icon, person: c.icon, jc: c.jc, place: c.name, custom: true, hi: `Welcome to ${KID}'s ${c.name}! Play pretend with someone.`, acts: [] };
  }
  function installCustom(c) {
    const jobs = JT.jobs(); if (jobs.some((j) => j.id === c.id)) return;
    jobs.push(customToJob(c));
    PR.kits[c.id] = [
      { id: 'form', type: 'form', style: 'report', title: `${c.name} report`, icon: '📋', heading: `${c.name} Report`, who: 'Name', stamp: c.stamp || 'DONE!', fields: c.fields },
      { id: 'cert', type: 'form', style: 'certificate', title: `${c.name} certificate`, icon: '🏅', heading: `${c.name} Certificate`, who: 'Who gets it?', stamp: 'WELL DONE', fields: [{ k: 'For', pick: [['Being brilliant', '⭐'], ['Being kind', '💖'], ['Working hard', '💪'], ['Being brave', '🦁']] }] },
      { id: 'timer', type: 'timer', title: 'Timer', icon: '⏱️', mins: 1 },
    ];
    addSharedTools(c.id);
  }
  ls.get('myjobs', []).forEach(installCustom);

  function maker() {
    const st = { name: '', icon: '🦄', jc: SWATCH[0], q: [0, 1, 6, 7], own: '' };
    const d = document.createElement('div'); d.className = 'full light'; d.style.setProperty('--jc', st.jc);
    d.innerHTML = `<button class="fclose" aria-label="Close">✖</button><div class="fbody" style="display:block"><div class="paper" style="margin:0 auto">
      <div class="ph"><span class="pi" id="mi">🦄</span><div><h2>Make your own job</h2><div class="pdate">Invent any job you like!</div></div></div>
      <div class="fld"><button class="fl" data-say="What is your job called?">🔊 What is your job called?</button><input class="nm" id="mn" placeholder="e.g. Unicorn Doctor" maxlength="24"></div>
      <div class="fld"><button class="fl" data-say="Pick a picture">🔊 Pick a picture</button><div class="chips" id="mic">${ICONS.map((i) => `<button class="chip ${i === st.icon ? 'on' : ''}" data-v="${i}"><span>${i}</span></button>`).join('')}</div></div>
      <div class="fld"><button class="fl" data-say="Pick a colour">🔊 Pick a colour</button><div class="chips" id="mc">${SWATCH.map((c, k) => `<button class="chip ${k ? '' : 'on'}" data-v="${c}"><span style="display:block;width:40px;height:40px;border-radius:50%;background:${c}"></span></button>`).join('')}</div></div>
      <div class="fld"><button class="fl" data-say="What questions go on your form?">🔊 What questions go on your form? <small>(pick lots)</small></button><div class="chips" id="mq">${QBANK.map((q, k) => `<button class="chip ${st.q.includes(k) ? 'on' : ''}" data-v="${k}"><span>${q.draw ? '🖍️' : q.text ? '✏️' : q.pick[0][1]}</span>${esc(q.k)}</button>`).join('')}</div></div>
      <div class="fld"><button class="fl" data-say="Add your own yes or no question">🔊 Add your own yes or no question</button><input class="nm" id="mo" placeholder="e.g. Did the unicorn sparkle?" maxlength="40"></div>
      <button class="donebtn" id="mk">✨ Make my job!</button>
      ${ls.get('myjobs', []).length ? `<div class="fld"><span class="fl">Your jobs</span>${ls.get('myjobs', []).map((c) => `<div class="case" style="--jc:${c.jc}"><span class="copen"><span class="em">${c.icon}</span><span class="nm">${esc(c.name)}</span></span><button class="cdel" data-del="${c.id}">🗑️</button></div>`).join('')}</div>` : ''}
      </div></div>`;
    document.body.appendChild(d);
    speak('Make your own job! Give it a name, pick a picture and a colour, and choose the questions for your form.');
    d.querySelector('.fclose').onclick = () => { d.remove(); go('#/', true); };
    d.addEventListener('click', (e) => { const l = e.target.closest('.fl'); if (l) speak(l.dataset.say, { quiet: true }); });
    const single = (id, key, after) => d.querySelector(id).onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; sfx.pop(); d.querySelectorAll(id + ' .chip').forEach((x) => x.classList.toggle('on', x === c)); st[key] = c.dataset.v; after && after(); };
    single('#mic', 'icon', () => { d.querySelector('#mi').textContent = st.icon; });
    single('#mc', 'jc', () => d.style.setProperty('--jc', st.jc));
    d.querySelector('#mq').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; sfx.pop(); c.classList.toggle('on'); const k = +c.dataset.v; st.q = c.classList.contains('on') ? st.q.concat(k) : st.q.filter((x) => x !== k); };
    d.querySelectorAll('[data-del]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); lock('Delete this job?', () => { ls.set('myjobs', ls.get('myjobs', []).filter((c) => c.id !== b.dataset.del)); location.reload(); }); });
    d.querySelector('#mk').onclick = () => {
      const name = d.querySelector('#mn').value.trim(); if (!name) { speak('Type a name for your job first!'); d.querySelector('#mn').focus(); return; }
      const own = d.querySelector('#mo').value.trim();
      const fields = st.q.sort((a, b) => a - b).map((k) => QBANK[k]); if (own) fields.splice(Math.max(0, fields.length - 2), 0, { k: own, pick: [['Yes', '✅'], ['No', '❌']] });
      const c = { id: 'my-' + Date.now(), name, icon: st.icon, jc: st.jc, fields: fields.length ? fields : [QBANK[7]], stamp: 'DONE!' };
      const list = ls.get('myjobs', []); list.push(c); ls.set('myjobs', list); installCustom(c);
      sfx.win(); JT.confetti([st.jc, C.theme.a, C.theme.b, '#fff']); speak(`Hooray! You made the ${name} job!`);
      d.remove(); go('#/job/' + c.id, true);
    };
  }

  /* =================================================================== shift mode */
  let shift = null;
  function shiftPill() {
    let p = $('.shiftpill');
    if (!shift) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('button'); p.className = 'shiftpill'; document.body.appendChild(p); p.onclick = () => lock('Finish the shift early?', () => endShift()); }
    const left = Math.max(0, Math.ceil((shift.end - Date.now()) / 1000));
    p.style.setProperty('--jc', shift.j.jc);
    p.innerHTML = `${shift.j.icon} Shift ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · ✅ ${shift.done}`;
  }
  function startShift(j, mins) {
    shift = { j, end: Date.now() + mins * 60000, done: 0, nextCall: Date.now() + 8000, mins };
    speak(`Your shift starts now, ${TITLE[j.id] || ''} ${KID}! Listen out for the phone.`);
    shift.tick = setInterval(() => {
      if (!shift) return; shiftPill();
      if (Date.now() >= shift.end) return endShift();
      if (Date.now() >= shift.nextCall && !$('.callout')) callout();
    }, 1000);
    shiftPill();
  }
  function callout() {
    const j = shift.j; const tools = (PR.kits[j.id] || []).filter((t) => !['badge', 'phone', 'waiting'].includes(t.id));
    if (!tools.length) return;
    const t = pick(tools), [name, em] = pick(CALLERS);
    shift.nextCall = Date.now() + 30000; // if it is ignored or closed, ring again in 30 seconds
    const what = t.type === 'form' ? (t.style === 'certificate' ? `a ${t.heading.toLowerCase()}` : `a ${t.heading.toLowerCase()}`) : `the ${t.title.toLowerCase()}`;
    const o = document.createElement('div'); o.className = 'overlay callout'; o.style.setProperty('--jc', j.jc);
    o.innerHTML = `<div class="winbox"><div class="caller ring">${em}</div><h2>New job!</h2><p>${esc(name)} needs ${esc(what)}.</p>
      <div class="winbtns"><button class="main" id="go">${t.icon} Let's go!</button><button id="later">⏳ In a minute</button></div></div>`;
    document.body.appendChild(o);
    const stop = ringtone(true); setTimeout(stop, 3500);
    speak(`New job! ${name} needs ${what}.`, { quiet: true });
    o.querySelector('#go').onclick = () => { stop(); o.remove(); shift.done++; shift.nextCall = Date.now() + (60 + rand(45)) * 1000; shiftPill(); go(`#/kit/${j.id}/${t.id}`, true); };
    o.querySelector('#later').onclick = () => { stop(); o.remove(); shift.nextCall = Date.now() + 25000; };
  }
  function endShift() {
    if (!shift) return; const { j, done, mins } = shift; clearInterval(shift.tick); shift = null; shiftPill();
    const rec = { id: Date.now(), ts: Date.now(), job: j.id, icon: '🏅', style: 'certificate', heading: 'Shift Complete', place: `${KID}'s ${j.place}`, jc: j.jc, who: 'Who gets it?', patient: `${TITLE[j.id] || ''} ${KID}`.trim(),
      rows: [['For', `⏰ a ${mins} minute ${j.name.toLowerCase()} shift, doing ${done} job${done === 1 ? '' : 's'}`]], imgs: [], sign: null, stamp: 'SHIFT DONE', by: KID };
    const list = PR.loadCases(); list.unshift(rec); PR.saveCases(list);
    window.dispatchEvent(new CustomEvent('jt:shift', { detail: { job: j.id, jobName: j.name, mins, done } }));
    sfx.win(); JT.confetti([j.jc, C.theme.a, C.theme.b, '#fff']);
    PR.viewer(rec, {});
    speak(`Shift over! You did ${done} job${done === 1 ? '' : 's'}. Brilliant work, ${KID}!`);
  }

  /* =================================================================== print-out props */
  function printProps(j) {
    const kit = (PR.kits[j.id] || []).filter((t) => t.type === 'form');
    const title = TITLE[j.id] || j.name;
    const blank = (t) => t.style === 'certificate'
      ? `<div class="paper style-certificate pp"><div class="certin"><div class="pi">🏅</div><h2>${esc(t.heading)}</h2><p class="cp">This certificate is awarded to</p><div class="pline2"></div><p class="cp">for</p><div class="pline2"></div><div class="cfoot"><small>Signed ____________</small><small>Date ________</small></div></div></div>`
      : `<div class="paper style-${t.style} pp"><div class="ph"><span class="pi">${t.icon}</span><div><h2>${esc(t.heading)}</h2><div class="pdate">${esc(KID)}'s ${esc(j.place)} · Date ________</div></div></div>
        ${t.who !== null ? `<div class="pq"><b>${esc(t.who || "Patient's name")}</b><div class="pline2"></div></div>` : ''}
        ${t.fields.map((f) => `<div class="pq"><b>${esc(f.k)}</b>${f.pick ? `<div class="pboxes">${f.pick.map((o) => `<span>☐ ${o[1]} ${esc(o[0])}</span>`).join('')}</div>` : f.draw ? '<div class="pdraw"></div>' : '<div class="pline2"></div><div class="pline2"></div>'}</div>`).join('')}
        ${t.sign !== false ? '<div class="pq"><b>Signed</b><div class="pline2"></div></div>' : ''}<div class="pstampbox">Stamp here</div></div>`;
    const badge = `<div class="badgewrap pp"><div class="badge"><div class="bhead" style="background:${j.jc}">${j.icon} ${esc(KID)}'s ${esc(j.place)}</div><div class="bphoto">${ls.get('photo', null) ? `<img src="${ls.get('photo')}" alt="">` : '<div class="bnocam" style="font-size:16px">Stick a photo here</div>'}</div><div class="bname">${esc(title)} ${esc(KID)}</div><div class="bjob">${esc(j.name)}</div></div></div>`;
    const p = document.createElement('div'); p.className = 'print-area props'; p.innerHTML = badge + kit.map((t) => blank(t) + blank(t)).join('');
    document.body.appendChild(p); speak('Printing your props! Ask a grown-up to press print.');
    setTimeout(() => { window.print(); setTimeout(() => p.remove(), 4000); }, 400);
  }

  /* =================================================================== grown-ups settings */
  function settings() {
    const u = usage();
    const d = document.createElement('div'); d.className = 'full light'; d.style.setProperty('--jc', C.theme.a);
    d.innerHTML = `<button class="fclose" aria-label="Close">✖</button><div class="fbody" style="display:block"><div class="paper" style="margin:0 auto">
      <div class="ph"><span class="pi">⚙️</span><div><h2>Grown-ups</h2><div class="pdate">Used today: ${Math.round(u.s / 60)} minutes</div></div></div>
      <div class="fld"><span class="fl">⏱️ Daily time limit</span><div class="chips" id="lim">${[0, 15, 30, 45, 60, 90].map((m) => `<button class="chip ${SET.limit === m ? 'on' : ''}" data-v="${m}"><span>${m ? '⏱️' : '♾️'}</span>${m ? m + ' mins' : 'No limit'}</button>`).join('')}</div></div>
      <div class="fld"><span class="fl">📝 School words (one per line or separated by spaces)</span><textarea id="wd" rows="5">${esc(words().join(' '))}</textarea>
        <small style="color:var(--soft)">These go into the Teacher's "School words" game and writing practice. Copy them from the word diary.</small></div>
      ${C.noHub ? '' : `<div class="fld"><span class="fl">🏠 Dunn Hub</span>
        <p style="margin:4px 0 8px;color:var(--soft)">${SET.token ? '✅ Linked. Stickers and reports go to Dunn Hub and the weekly email.' : 'Not linked yet. In Dunn Hub, open More → Job Town, tap "Link an iPad" and type the 6-digit code here.'}</p>
        ${SET.token ? `<label style="display:flex;gap:10px;align-items:center;font-weight:700"><input type="checkbox" id="stars" ${SET.stars ? 'checked' : ''} style="width:28px;height:28px"> Add a star to ${esc(KID)}'s star chart for each new sticker</label><button class="reset" id="unlink" style="margin-left:0">Unlink this iPad</button>`
          : `<div style="display:flex;gap:10px"><input class="nm" id="pc" inputmode="numeric" maxlength="6" placeholder="6-digit code" style="flex:1"><button class="donebtn" id="pair" style="margin:0">Link</button></div><p id="pmsg" style="font-weight:700"></p>`}</div>`}
      <button class="donebtn" id="savew">💾 Save</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector('.fclose').onclick = () => { d.remove(); go('#/', true); };
    d.querySelector('#lim').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; d.querySelectorAll('#lim .chip').forEach((x) => x.classList.toggle('on', x === c)); SET.limit = +c.dataset.v; saveSet(); };
    d.querySelector('#savew').onclick = () => { const w = d.querySelector('#wd').value.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean).slice(0, 200); SET.words = w; saveSet(); sfx.good(); d.remove(); go('#/', true); };
    const st = d.querySelector('#stars'); if (st) st.onchange = () => { SET.stars = st.checked; saveSet(); };
    const un = d.querySelector('#unlink'); if (un) un.onclick = () => { SET.token = null; saveSet(); d.remove(); settings(); };
    const pb = d.querySelector('#pair');
    if (pb) pb.onclick = async () => {
      const code = d.querySelector('#pc').value.replace(/\D/g, ''); const msg = d.querySelector('#pmsg');
      if (code.length !== 6) { msg.textContent = 'Type the 6-digit code from Dunn Hub.'; return; }
      msg.textContent = 'Linking…';
      const r = await api({ action: 'pair', code, kid: SLUG });
      if (r && r.token) { SET.token = r.token; saveSet(); msg.textContent = '✅ Linked!'; sfx.win(); setTimeout(() => { d.remove(); settings(); }, 900); }
      else msg.textContent = (r && r.error) || 'That code did not work. Make a new one in Dunn Hub.';
    };
  }

  /* =================================================================== Dunn Hub sync */
  async function api(body) {
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: 'Bearer ' + ANON }, body: JSON.stringify(body) });
      return await r.json();
    } catch (e) { return null; }
  }
  const queue = (ev) => { const q = ls.get('queue', []); q.push(Object.assign({ ts: new Date().toISOString() }, ev)); ls.set('queue', q.slice(-300)); };
  window.addEventListener('jt:sticker', (e) => queue({ kind: 'sticker', job: e.detail.job, title: `${e.detail.jobName}: ${e.detail.title}`, detail: { first: e.detail.first } }));
  window.addEventListener('jt:report', (e) => { const r = e.detail; queue({ kind: 'report', job: r.job, title: r.heading, detail: { patient: r.patient, rows: r.rows, stamp: r.stamp, drawings: r.imgs.length } }); });
  window.addEventListener('jt:open', (e) => queue({ kind: 'job', job: e.detail.job, title: e.detail.name }));
  window.addEventListener('jt:tool', (e) => queue({ kind: 'tool', job: e.detail.job, title: e.detail.title }));
  window.addEventListener('jt:shift', (e) => queue({ kind: 'shift', job: e.detail.job, title: `${e.detail.jobName} shift`, detail: { mins: e.detail.mins, done: e.detail.done } }));
  async function flush() {
    if (C.noHub || !SET.token || !navigator.onLine) return;
    const q = ls.get('queue', []); const u = usage();
    if (!q.length && ls.get('usage-sent', '') === u.d + ':' + Math.floor(u.s / 300)) return;
    const r = await api({ action: 'log', token: SET.token, stars: SET.stars, events: q.slice(0, 100), usage: { day: u.d, mins: Math.round(u.s / 60) } });
    if (r && r.ok) { ls.set('queue', ls.get('queue', []).slice(q.slice(0, 100).length)); ls.set('usage-sent', u.d + ':' + Math.floor(u.s / 300)); }
    else if (r && r.error === 'unlinked') { SET.token = null; saveSet(); }
  }
  setInterval(flush, 30000); setTimeout(flush, 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  /* =================================================================== play together (two iPads) */
  let room = null; // { code, poll, after, partner }
  function together() {
    const d = document.createElement('div'); d.className = 'full light'; d.style.setProperty('--jc', C.theme.a);
    const body = () => room ? `<h2>🤝 Playing together</h2><div class="roomcode">${esc(room.code)}</div><p>${room.partner ? `Connected to ${esc(room.partner)}'s iPad! 🎉` : 'Waiting for the other iPad to join…'}</p>
        <div class="winbtns"><button class="main" id="ringp">🔔 Ring their iPad</button><button id="leave">👋 Stop playing together</button></div>
        <p class="hint">Stamp a report, ticket or certificate, then tap <b>📲 Send</b> to send it to the other iPad.</p>`
      : `<h2>🤝 Play together</h2><p>One iPad starts, the other joins with the code.</p>
        <div class="winbtns"><button class="main" id="start">✨ Start a game</button></div>
        <div class="joinrow"><input class="nm" id="jc" inputmode="numeric" maxlength="4" placeholder="Code"><button class="donebtn" id="join" style="margin:0">Join</button></div><p id="tmsg"></p>`;
    const paint = () => {
      d.innerHTML = `<button class="fclose" aria-label="Close">✖</button><div class="fbody"><div class="winbox together">${body()}</div></div>`;
      d.querySelector('.fclose').onclick = () => { d.remove(); go('#/', true); };
      const msg = (t) => { const m = d.querySelector('#tmsg'); if (m) m.textContent = t; };
      const s = d.querySelector('#start'); if (s) s.onclick = async () => { if (!SET.token) return msg('A grown-up needs to link this iPad to Dunn Hub first (⚙️ Grown-ups).'); msg('Starting…'); const r = await api({ action: 'room_create', token: SET.token }); if (r && r.code) { joinRoom(r.code, r.partner); paint(); speak(`Your code is ${r.code.split('').join(' ')}. Type it on the other iPad.`); } else msg('Could not start. Is the internet on?'); };
      const jb = d.querySelector('#join'); if (jb) jb.onclick = async () => { if (!SET.token) return msg('A grown-up needs to link this iPad to Dunn Hub first (⚙️ Grown-ups).'); const code = d.querySelector('#jc').value.replace(/\D/g, ''); const r = await api({ action: 'room_join', token: SET.token, code }); if (r && r.ok) { joinRoom(code, r.partner); paint(); speak('Connected! Let\'s play together.'); } else msg((r && r.error) || 'That code did not work.'); };
      const rp = d.querySelector('#ringp'); if (rp) rp.onclick = () => { send('ring', { from: KID }); speak('Ringing!'); };
      const lv = d.querySelector('#leave'); if (lv) lv.onclick = () => { leaveRoom(); paint(); };
    };
    paint(); d._paint = paint; document.body.appendChild(d); together.open = d;
    if (!room) speak('Play together! One iPad starts a game, and the other joins with the code.');
  }
  function joinRoom(code, partner) {
    leaveRoom(); room = { code, after: 0, partner: partner || null };
    room.poll = setInterval(async () => {
      const r = await api({ action: 'room_poll', token: SET.token, code: room.code, after: room.after }); if (!r || !room) return;
      if (r.partner && r.partner !== room.partner) { room.partner = r.partner; speak(`${r.partner} has joined!`); if (together.open && document.body.contains(together.open)) together.open._paint(); }
      (r.msgs || []).forEach((m) => { room.after = Math.max(room.after, m.id); receive(m); });
    }, 2500);
    togetherPill();
  }
  function leaveRoom() { if (room) clearInterval(room.poll); room = null; togetherPill(); }
  async function send(kind, payload) { if (!room) return; await api({ action: 'room_send', token: SET.token, code: room.code, kind, payload }); }
  function receive(m) {
    if (m.kind === 'ring') { const stop = ringtone(true); setTimeout(stop, 3000); speak(`${m.payload.from} is ringing you!`); flash(`🔔 ${m.payload.from} is ringing you!`); }
    if (m.kind === 'report') {
      const rec = Object.assign({}, m.payload, { id: Date.now(), received: m.sender });
      const list = PR.loadCases(); list.unshift(rec); PR.saveCases(list);
      const stop = ringtone(true); setTimeout(stop, 1800);
      speak(`${m.sender} sent you a ${rec.heading}!`); PR.viewer(rec, {});
    }
  }
  function flash(text) { const f = document.createElement('div'); f.className = 'toastjt'; f.textContent = text; document.body.appendChild(f); setTimeout(() => f.remove(), 3500); }
  function togetherPill() {
    let p = $('.roompill'); if (!room) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('button'); p.className = 'roompill'; document.body.appendChild(p); p.onclick = together; }
    p.textContent = `🤝 ${room.code}`;
  }

  /* =================================================================== zookeeper extras */
  const ZOOFOOD = [['monkey', '🐒', 'bananas', '🍌'], ['penguin', '🐧', 'fish', '🐟'], ['rabbit', '🐰', 'carrots', '🥕'], ['panda', '🐼', 'bamboo', '🎋'], ['lion', '🦁', 'meat', '🍖'],
    ['bear', '🐻', 'honey', '🍯'], ['giraffe', '🦒', 'leaves', '🌿'], ['squirrel', '🐿️', 'nuts', '🌰'], ['chicken', '🐔', 'corn', '🌽'], ['elephant', '🐘', 'watermelon', '🍉']];
  const ZOOFACTS = { '🦁': 'Lions live in family groups called prides, and their roar can be heard miles away!', '🐘': 'Elephants are the biggest animals on land. They use their trunks like a hand.',
    '🦒': 'Giraffes are the tallest animals in the world. Their tongues are blue!', '🐒': 'Monkeys use their long tails to swing and balance in the trees.', '🐧': 'Penguins cannot fly, but they are brilliant swimmers.',
    '🐼': 'Pandas eat bamboo for about twelve hours every day!', '🦓': 'Every zebra has its own pattern of stripes, like a fingerprint.', '🐊': 'Crocodiles have been around since the time of the dinosaurs.',
    '🦜': 'Some parrots can copy the words people say.', '🐻': 'Bears love honey, and some sleep all winter long.', '🦛': 'Hippos spend most of the day in water to keep cool.', '🐍': 'Snakes smell with their tongues!' };
  const ZOO_JOB = JT.jobs().find((x) => x.id === 'zoo');
  ZOO_JOB.acts.push(
    { id: 'food', type: 'feed', title: 'Feed the right food', icon: '🍌' },
    { id: 'sounds', type: 'find', title: 'Animal sounds', icon: '🔊',
      items: [['ROAR', '🦁'], ['HISS', '🐍'], ['OOH OOH AAH AAH', '🐒'], ['SQUAWK', '🦜'], ['GROWL', '🐻'], ['TOO-WHIT TOO-WHOO', '🦉'], ['PAWOO', '🐘'], ['QUACK', '🦆'], ['MOO', '🐮'], ['BUZZ', '🐝']],
      showWord: true, ask: (l) => `Listen! ${l}! Which animal makes that sound?` },
  );

  // game: drag (or tap) the right food to the hungry animal
  games.feed = function (el, j, a, finish) {
    const rounds = 5; let r = 0, cur = null, busy = false; const order = shuffle(ZOOFOOD);
    el.innerHTML = `<div class="scene" id="fs"><div class="bgem">🌴 🌳 🌴</div><div class="patient bob" id="fa"></div></div>
      <div class="dots">${Array.from({ length: rounds }, () => '<span class="dot"></span>').join('')}</div><div class="tools" id="ff"></div>`;
    const fa = $('#fa', el), ff = $('#ff', el);
    const next = () => {
      cur = order[r % order.length]; fa.textContent = cur[1]; busy = false;
      const foods = shuffle([cur].concat(shuffle(ZOOFOOD.filter((x) => x !== cur)).slice(0, 3)));
      ff.innerHTML = foods.map((f, k) => `<button class="tool food" style="animation-delay:${k * 70}ms" data-f="${f[2]}">${f[3]}</button>`).join('');
      speak(`The ${cur[0]} is hungry! Drag the right food to the ${cur[0]}.`);
    };
    const tryFood = async (btn) => {
      if (busy) return;
      if (btn.dataset.f === cur[2]) {
        busy = true; sfx.good(); fa.classList.remove('ouch'); void fa.offsetWidth; fa.classList.add('ouch');
        btn.style.visibility = 'hidden'; speak(`Yum! ${cur[0][0].toUpperCase() + cur[0].slice(1)}s love ${cur[2]}!`);
        const h = document.createElement('div'); h.className = 'heart'; h.textContent = '😋'; h.style.left = '46%'; h.style.top = '30%'; $('#fs', el).appendChild(h); setTimeout(() => h.remove(), 1300);
        el.querySelectorAll('.dot')[r].classList.add('on'); await wait(1900); r++;
        if (r >= rounds) finish(rounds); else next();
      } else { sfx.oops(); btn.classList.add('shake'); setTimeout(() => btn.classList.remove('shake'), 500); speak(`Yuck! A ${cur[0]} doesn't eat that. Try again!`); }
    };
    // drag with a finger, or just tap
    let drag = null;
    ff.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.food'); if (!b || busy) return; e.preventDefault();
      const ghost = document.createElement('div'); ghost.className = 'flyer'; ghost.textContent = b.textContent; document.body.appendChild(ghost);
      drag = { b, ghost, x0: e.clientX, y0: e.clientY, moved: false };
      const move = (ev) => { drag.moved = drag.moved || Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) > 12; ghost.style.left = ev.clientX - 30 + 'px'; ghost.style.top = ev.clientY - 30 + 'px'; };
      move(e);
      const up = (ev) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); ghost.remove();
        const r2 = $('#fs', el).getBoundingClientRect(); const over = ev.clientX > r2.left && ev.clientX < r2.right && ev.clientY > r2.top && ev.clientY < r2.bottom;
        if (!drag.moved || over) tryFood(drag.b); drag = null;
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
    next();
  };

  // pretend: zoo map and tour guide
  T.zoomap = function (el, j) {
    const spots = [['🦁', 'Lions', 18, 22], ['🐘', 'Elephants', 50, 16], ['🦒', 'Giraffes', 82, 24], ['🐒', 'Monkeys', 22, 56], ['🐧', 'Penguins', 52, 50], ['🦓', 'Zebras', 80, 58],
      ['🐊', 'Crocodiles', 16, 84], ['🐼', 'Pandas', 40, 84], ['🦜', 'Parrots', 62, 84], ['🦛', 'Hippos', 86, 86]];
    const d = PR.full(j, 'light', `<div class="zmap"><div class="zpath"></div><div class="zentry">🎟️ Entrance</div><div class="zcafe">🍦 Café</div>
      ${spots.map(([em, name, x, y], k) => `<button class="zspot" style="left:${x}%;top:${y}%;animation-delay:${k * 80}ms" data-e="${em}" data-n="${name}"><span>${em}</span><small>${name}</small></button>`).join('')}</div>`,
      PR.fbtn('welcome', '👋', 'Welcome') + PR.fbtn('tour', '🚶', 'Next stop') + PR.fbtn('bye', '🎁', 'Gift shop'));
    let stop = -1;
    const visit = (b) => {
      d.querySelectorAll('.zspot').forEach((x) => x.classList.toggle('here', x === b));
      speak(`Here are the ${b.dataset.n.toLowerCase()}! ${ZOOFACTS[b.dataset.e] || ''}`);
    };
    d.querySelector('.zmap').onclick = (e) => { const b = e.target.closest('.zspot'); if (!b) return; sfx.pop(); stop = [...d.querySelectorAll('.zspot')].indexOf(b); visit(b); };
    PR.onBar(d, {
      welcome: () => speak(`Welcome to ${KID}'s Zoo! Please follow me for the tour, and don't feed the animals!`),
      tour: () => { const all = d.querySelectorAll('.zspot'); stop = (stop + 1) % all.length; visit(all[stop]); },
      bye: () => speak('That is the end of the tour! The gift shop is this way. Thank you for visiting!'),
    });
    speak('You are the tour guide! Hold up the map and tap an animal to tell your visitors all about it.');
  };

  // pretend: baby animal nursery with a birth certificate
  T.nursery = function (el, j) {
    const BABIES = [['lion cub', '🦁'], ['baby elephant', '🐘'], ['baby giraffe', '🦒'], ['baby monkey', '🐒'], ['penguin chick', '🐧'], ['baby panda', '🐼'], ['baby zebra', '🦓'], ['tiger cub', '🐯']];
    const st = { baby: null, milk: 0, kg: null };
    const d = PR.full(j, 'light', '<div class="nursery" id="nu"></div>');
    const nu = d.querySelector('#nu');
    const step1 = () => {
      nu.innerHTML = `<h2>🍼 Baby animal nursery</h2><p>A baby has been born at the zoo! Which baby is it?</p><div class="choices">${BABIES.map((b, k) => `<button class="choice" style="animation-delay:${k * 60}ms" data-k="${k}">${b[1]}</button>`).join('')}</div>`;
      speak('A baby animal has been born at the zoo! Which baby is it?');
      nu.querySelector('.choices').onclick = (e) => { const b = e.target.closest('.choice'); if (!b) return; sfx.pop(); st.baby = BABIES[+b.dataset.k]; step2(); };
    };
    const step2 = () => {
      nu.innerHTML = `<div class="nbaby bob">${st.baby[1]}</div><p>Feed the ${st.baby[0]} its milk. Tap the bottle!</p>
        <div class="milk"><div class="mfill" id="mf"></div></div><button class="bottle" id="bt">🍼</button>`;
      speak(`Aww, a ${st.baby[0]}! It's hungry. Tap the bottle to feed it.`);
      nu.querySelector('#bt').onclick = () => { st.milk = Math.min(100, st.milk + 20); sfx.pop(); nu.querySelector('#mf').style.width = st.milk + '%'; if (st.milk >= 100) { sfx.good(); speak('All full! Burp!'); setTimeout(step3, 1300); } };
    };
    const step3 = () => {
      nu.innerHTML = `<div class="nbaby">${st.baby[1]}</div><div class="splat">⚖️</div><p>Pop the baby on the scales!</p><button class="donebtn" id="wg">Weigh the baby</button><div class="sread"><b id="kg"></b></div>`;
      speak('Now weigh the baby on the scales.');
      nu.querySelector('#wg').onclick = () => {
        const kg = st.baby[1] === '🐘' ? 90 + rand(30) : st.baby[1] === '🦒' ? 50 + rand(20) : st.baby[1] === '🐧' ? 0.3 : 1 + rand(4);
        st.kg = kg; sfx.beep(); nu.querySelector('#kg').textContent = kg + ' kg'; speak(`${kg} kilograms!`); setTimeout(step4, 1800);
      };
    };
    const step4 = () => {
      nu.innerHTML = `<div class="nbaby">${st.baby[1]}</div><p>What shall we call the baby?</p><input class="nm" id="bn" placeholder="e.g. Sparkle" maxlength="20" autocapitalize="words">
        <p>Boy or girl?</p><div class="chips" id="bg"><button class="chip" data-v="Boy"><span>💙</span>Boy</button><button class="chip" data-v="Girl"><span>💗</span>Girl</button><button class="chip" data-v="Don't know yet"><span>❓</span>Don't know yet</button></div>
        <button class="donebtn" id="cert">📜 Make the birth certificate</button>`;
      speak('What shall we call the baby? Type a name.');
      let sex = "Don't know yet";
      nu.querySelector('#bg').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; sfx.pop(); nu.querySelectorAll('#bg .chip').forEach((x) => x.classList.toggle('on', x === c)); sex = c.dataset.v; };
      nu.querySelector('#cert').onclick = () => {
        const name = nu.querySelector('#bn').value.trim() || 'Baby';
        const rec = { id: Date.now(), ts: Date.now(), job: 'zoo', icon: st.baby[1], style: 'report', heading: 'Zoo Birth Certificate', place: `${KID}'s Zoo`, jc: j.jc, who: "Baby's name", patient: name,
          rows: [['Animal', `${st.baby[1]} ${st.baby[0]}`], ['Boy or girl', sex], ['Weight', `⚖️ ${st.kg} kg`], ['Fed', '🍼 A full bottle of milk']], imgs: [], sign: null, stamp: 'WELCOME TO THE ZOO', by: KID };
        const list = PR.loadCases(); list.unshift(rec); PR.saveCases(list);
        window.dispatchEvent(new CustomEvent('jt:report', { detail: rec }));
        PR.viewer(rec, { fresh: true, ok: true, again: () => go(location.hash, true) });
      };
    };
    step1();
  };

  const zk = PR.kits.zoo;
  zk.splice(1, 0, { id: 'map', type: 'zoomap', title: 'Zoo map and tour', icon: '🗺️' }, { id: 'nursery', type: 'nursery', title: 'Baby animal nursery', icon: '🍼' });
  FACTS.zoo.push('Baby kangaroos are called joeys, and they live in their mum\'s pouch.', 'A baby elephant can weigh as much as a grown-up man when it is born!');

  /* =================================================================== hooks used by the engine and pretend */
  JT.jobs().forEach((j) => addSharedTools(j.id));

  function addJob(job, kit, extra = {}) {
    const jobs = JT.jobs(); if (jobs.some((x) => x.id === job.id)) return;
    const firstCustom = jobs.findIndex((x) => x.custom);
    if (firstCustom >= 0) jobs.splice(firstCustom, 0, job); else jobs.push(job);
    PR.kits[job.id] = kit; if (extra.facts) FACTS[job.id] = extra.facts; if (extra.calls) CALLS[job.id] = extra.calls; if (extra.title) TITLE[job.id] = extra.title;
    if (extra.waiting) WAITING_JOBS.push(job.id);
    addSharedTools(job.id);
  }

  window.JTExtras = {
    lock, games, addJob, ringtone, shareCanvas,
    homeTop() {
      return `<div class="hometop">${C.noHub ? '' : '<button class="htb" id="hTogether">🤝 Play together</button>'}<button class="htb" id="hMake">➕ Make a job</button><button class="htb" id="hGrown">⚙️ Grown-ups</button></div>`;
    },
    homeTiles() { return ''; },
    wireHome() {
      const b = (id, label, fn) => { const el = $(id); if (el) el.onclick = () => easyTap(el, label, fn); };
      b('#hTogether', 'Play together', () => { sfx.pop(); together(); });
      b('#hMake', 'Make a job', () => { sfx.pop(); maker(); });
      const g = $('#hGrown'); if (g) g.onclick = () => lock('Open the grown-ups settings?', settings);
      if (XMAS && !$('.homesnow')) { const s = document.createElement('div'); s.className = 'homesnow'; $('.view').prepend(s); }
    },
    jobTop(j) {
      return `<div class="jobtop"><button class="htb" id="jFact">💡 Did you know?</button><button class="htb" id="jShift">⏰ ${shift ? 'Shift running' : 'Start a shift'}</button><button class="htb" id="jPrint">🖨️ Print props</button></div>`;
    },
    wireJob(j) {
      let fi = 0;
      const f = $('#jFact'); if (f) f.onclick = () => { const list = FACTS[j.id] || [`Every job is important. Thank you for being a brilliant ${j.name}!`]; sfx.pop(); speak('Did you know? ' + list[fi++ % list.length]); flash('💡 ' + list[(fi - 1) % list.length]); };
      const s = $('#jShift'); if (s) s.onclick = () => {
        if (shift) { lock('Finish the shift early?', endShift); return; }
        const o = document.createElement('div'); o.className = 'overlay'; o.style.setProperty('--jc', j.jc);
        o.innerHTML = `<div class="winbox"><div style="font-size:70px">⏰</div><h2>How long is your shift?</h2><p>The phone will ring with jobs to do!</p><div class="winbtns">${[5, 10, 15].map((m) => `<button class="main" data-m="${m}">${m} minutes</button>`).join('')}<button id="x">Not now</button></div></div>`;
        document.body.appendChild(o); speak('How long is your shift?');
        o.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; o.remove(); if (b.dataset.m) { startShift(j, +b.dataset.m); jobTopRefresh(); } };
      };
      const pp = $('#jPrint'); if (pp) pp.onclick = () => printProps(j);
      function jobTopRefresh() { const x = $('#jShift'); if (x) x.textContent = '⏰ Shift running'; }
    },
    viewerButtons(r) { return room && room.partner ? `<button data-a="send">📲 Send to ${esc(room.partner)}</button>` : ''; },
    viewerAction(a, r, btn) { if (a !== 'send') return false; const copy = Object.assign({}, r); send('report', copy).then(() => { btn.textContent = '✅ Sent!'; speak('Sent!'); }); return true; },
  };
})();
