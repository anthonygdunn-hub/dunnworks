/* Down the Pub: dunnworks.io/pubs
 * Private pub guide. Every read and write is limited by row level security on the pb_* tables:
 * nobody gets anything without a login Anthony has approved. The key below is the public one. */
(function () {
  'use strict';
  const API = 'https://acdpgarasgfhvupzsbxf.supabase.co', KEY = 'sb_publishable_OWTVpDyadL1lITnCp4gfAQ_EZxVHldY';
  const OWNER = 'info@dunnworks.io', URL_ = location.origin + '/pubs/', HOME = [51.1130, -0.8620];
  const sb = window.supabase.createClient(API, KEY, { auth: { storageKey: 'pb-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const $ = (s, r) => (r || document).querySelector(s), app = $('#app'), sheet = $('#sheet');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (k) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (window.PB_ICONS[k] || '') + '</svg>';
  const T = { old: 'Old and worldly', river: 'By the water', play: 'Play area', barn: 'Barn', kids: 'Good for kids', food: 'Amazing food', garden: 'Garden', dogs: 'Dog friendly', fire: 'Real fire', music: 'Live music', quiz: 'Quiz night', sport: 'Live sport', rooms: 'Rooms', walks: 'Good walks', parking: 'Parking', ale: 'Real ale', meals: 'Serves food' };
  const KIND = { quiz: 'Quizzes', music: 'Music', sport: 'Sport', food: 'Food', family: 'Family', other: 'Other' }, KI = { quiz: 'quiz', music: 'music', sport: 'sport', food: 'meals', family: 'kids', other: 'ale' };
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], NTH = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', '-1': 'last' };
  const S = { user: null, owner: false, prof: null, auth: 'in', msg: '', err: '', recover: false, tab: 'list', pubs: [], by: {}, ev: [], rev: [], marks: {}, people: [], q: '', tags: new Set(), max: 30, sort: 'near', me: null, shown: 30, day: 0, kind: '', evMax: 15 };
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const nice = (s) => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const toast = (t) => { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, 3000); };
  const web = (u) => { try { const x = new URL(/^https?:/i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x : null; } catch (e) { return null; } };

  const PINT = (on) => '<svg class="pint" viewBox="0 0 30 40" aria-hidden="true"><path d="M4 3h22l-2.6 34H6.6z" fill="' + (on ? '#fff3d6' : '#082019') + '" stroke="' + (on ? '#fff3d6' : '#4f7a6a') + '" stroke-width="2.5" stroke-linejoin="round"/>' + (on ? '<path class="beer" d="M6.300 11h17.400l-1.900 24.500H8.200z" fill="#e0ab45"/>' : '') + '</svg>';
  const pints = (n, cls) => '<span class="pints ' + (cls || '') + '" role="img" aria-label="' + n + ' out of 5 pints">' + [1, 2, 3, 4, 5].map((i) => PINT(i <= Math.round(n))).join('') + '</span>';

  /* ---------------- data ---------------- */
  async function all(table, order) {
    let out = [], from = 0;
    for (;;) {
      const { data, error } = await sb.from(table).select('*').order(order).range(from, from + 999);
      if (error) throw error;
      out = out.concat(data); if (data.length < 1000) return out; from += 1000;
    }
  }
  function prep() {
    S.by = {};
    const rv = {}; S.rev.forEach((r) => (rv[r.pub_id] = rv[r.pub_id] || []).push(r));
    const ev = {}; S.ev.forEach((e) => (ev[e.pub_id] = ev[e.pub_id] || []).push(e));
    S.pubs.forEach((p) => {
      S.by[p.id] = p; p.rev = rv[p.id] || []; p.ev = ev[p.id] || [];
      p.score = p.rev.length ? p.rev.reduce((a, r) => a + r.overall, 0) / p.rev.length : 0;
      p.sure = new Set(p.tags_web); p.mates = new Set(p.rev.flatMap((r) => r.tags));
      p.all = new Set([...p.tags_web, ...p.mates, ...p.tags_map]);
      p.hay = [p.name, p.town, p.street, p.postcode, p.brewery].join(' ').toLowerCase().replace(/['’]/g, '');
    });
    setDist();
  }
  function setDist() {
    const o = S.me || HOME, k = Math.cos(o[0] * Math.PI / 180);
    S.pubs.forEach((p) => { p.d = S.me ? Math.hypot((p.lat - o[0]) * 69.09, (p.lon - o[1]) * 69.17 * k) : Number(p.miles); });
  }
  async function load() {
    const [a, b, c, d] = await Promise.all([all('pb_pubs', 'id'), all('pb_events', 'id'), all('pb_reviews', 'id'), all('pb_marks', 'pub_id')]);
    S.pubs = a.filter((p) => !p.closed); S.ev = b; S.rev = c; S.marks = {}; d.forEach((m) => { S.marks[m.pub_id] = m; });
    prep();
    if (S.owner) S.people = await all('pb_profiles', 'created_at');
  }
  function found() {
    const words = S.q.toLowerCase().replace(/['’]/g, '').split(/\s+/).filter(Boolean), t = [...S.tags];
    const l = S.pubs.filter((p) => p.d <= S.max && words.every((w) => p.hay.includes(w)) && t.every((x) => p.all.has(x)));
    const rich = (p) => (p.blurb ? 1 : 0) + p.tags_web.length / 20;
    return l.sort(S.sort === 'best' ? (x, y) => y.score - x.score || y.rev.length - x.rev.length || x.d - y.d : S.sort === 'known' ? (x, y) => rich(y) - rich(x) || x.d - y.d : (x, y) => x.d - y.d);
  }
  const dayOf = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  function onDay(e, d) {
    if (e.on_date) return e.on_date === iso(d);
    if (e.weekday !== d.getDay()) return false;
    if (e.freq !== 'monthly' || !e.nth) return true;
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return e.nth === -1 ? d.getDate() + 7 > last : Math.ceil(d.getDate() / 7) === e.nth;
  }
  function when(e) {
    const t = e.at_time ? ', ' + e.at_time : '';
    if (e.on_date) return nice(e.on_date) + t;
    if (e.freq === 'monthly') return (e.nth ? NTH[e.nth][0].toUpperCase() + NTH[e.nth].slice(1) + ' ' : 'Monthly, ') + DAY[e.weekday] + (e.nth ? ' of the month' : '') + t;
    if (e.freq === 'fortnightly') return 'Every other ' + DAY[e.weekday] + t;
    return DAY[e.weekday] + 's' + t;
  }

  /* ---------------- views ---------------- */
  const sign = (h, p) => '<div class="signpost"><div class="bar"></div><div class="sign"><h2>' + h + '</h2>' + (p ? '<p>' + p + '</p>' : '') + '</div></div>';
  function bubbles() { let s = ''; for (let i = 0; i < 12; i++) { const z = 5 + Math.random() * 10; s += '<i class="bub" style="left:' + (Math.random() * 100) + '%;width:' + z + 'px;height:' + z + 'px;--dx:' + (Math.random() * 30 - 15) + 'px;animation-duration:' + (5 + Math.random() * 6) + 's;animation-delay:-' + (Math.random() * 9) + 's"></i>'; } return s; }
  const BUB = bubbles();
  function render() {
    if (S.recover || !S.user || !S.ok) { app.innerHTML = authView(); return; }
    const wait = S.people.filter((p) => p.status === 'pending').length;
    const tabs = [['list', 'Pubs', 'list'], ['map', 'Map', 'map'], ['on', 'What\'s on', 'cal'], ['me', 'Me', 'me']];
    if (S.map) { S.map.remove(); S.map = null; }
    app.innerHTML = '<header class="top">' + BUB + '<div class="wrap"><div><h1 class="brand">Down the Pub</h1><p class="muted small">' + S.pubs.length.toLocaleString('en-GB') + ' pubs around Bordon</p></div><button class="btn gilt" data-a="dice">' + ic('dice') + 'Pick one</button></div></header>' +
      '<main class="wrap" id="view"></main><nav class="tabs" aria-label="Sections"><div>' + tabs.map((t) => '<button data-a="tab" data-v="' + t[0] + '"' + (S.tab === t[0] ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + (t[0] === 'me' && wait ? '<span class="badge">' + wait + '</span>' : '') + '</button>').join('') + '</div></nav>';
    ({ list: vList, map: vMap, on: vOn, me: vMe })[S.tab]();
  }
  function filters() {
    return '<div class="find"><div class="search">' + ic('search') + '<input type="search" id="q" aria-label="Search pubs" placeholder="Pub, village or postcode" value="' + esc(S.q) + '"></div>' +
      '<div class="chips" role="group" aria-label="What sort of pub">' + Object.keys(T).map((k) => '<button class="chip" data-a="tag" data-v="' + k + '" aria-pressed="' + S.tags.has(k) + '">' + ic(k) + T[k] + '</button>').join('') + '</div>' +
      '<div class="range"><label>Within <input type="range" id="max" min="1" max="30" value="' + S.max + '"><b id="maxv">' + S.max + (S.max > 1 ? ' miles' : ' mile') + '</b></label>' +
      '<button class="chip" data-a="near" aria-pressed="' + !!S.me + '">' + ic('nav') + 'Near me now</button>' +
      (S.tab === 'list' ? '<select id="sort" aria-label="Sort by"><option value="near">Nearest</option><option value="known"' + (S.sort === 'known' ? ' selected' : '') + '>Most detail</option><option value="best"' + (S.sort === 'best' ? ' selected' : '') + '>Best rated</option></select>' : '') + '</div></div>';
  }
  const tagLine = (p, n) => { const ks = Object.keys(T).filter((k) => p.all.has(k)).sort((a, b) => (p.sure.has(b) || p.mates.has(b)) - (p.sure.has(a) || p.mates.has(a))); return ks.length ? '<span class="tags">' + ks.slice(0, n).map((k) => '<span class="' + (p.sure.has(k) || p.mates.has(k) ? '' : 'soft') + '">' + ic(k) + T[k] + '</span>').join('') + (ks.length > n ? '<span class="soft">+' + (ks.length - n) + '</span>' : '') + '</span>' : ''; };
  const mi = (d) => (d < 10 ? d.toFixed(1) : Math.round(d)) + ' miles';
  function card(p, i) {
    const m = S.marks[p.id] || {};
    return '<button class="card in" style="animation-delay:' + Math.min(i % 30, 10) * 35 + 'ms" data-a="pub" data-v="' + p.id + '"><h3>' + esc(p.name) + '</h3><span class="flags">' + (m.been ? ic('check') : '') + (m.want ? ic('heart') : '') + '</span>' +
      '<span class="meta">' + esc(p.town || '') + (p.town ? ', ' : '') + mi(p.d) + (p.rev.length ? ' &nbsp;' + pints(p.score) : '') + '</span>' + (p.blurb ? '<span class="bl">' + esc(p.blurb) + '</span>' : '') + tagLine(p, 4) + '</button>';
  }
  function results() {
    const l = found(), el = $('#res'); if (!el) return;
    if (S.tab === 'map') { pinsFor(l); el.innerHTML = '<div class="count"><b>' + l.length.toLocaleString('en-GB') + (l.length === 1 ? ' pub' : ' pubs') + '</b>' + clr() + '</div>'; return; }
    el.innerHTML = '<div class="count"><b>' + l.length.toLocaleString('en-GB') + (l.length === 1 ? ' pub' : ' pubs') + '</b>' + clr() + '</div>' +
      (l.length ? '<div class="grid">' + l.slice(0, S.shown).map(card).join('') + '</div>' + (l.length > S.shown ? '<button class="btn block" data-a="more">Show more pubs</button>' : '') : '<div class="empty"><h2>Bone dry</h2><p class="muted">No pub ticks all of that. Drop a filter or go a bit further.</p></div>');
  }
  const clr = () => (S.q || S.tags.size || S.max < 30 || S.me ? '<button class="linkish" data-a="clear">Clear filters</button>' : '');
  function vList() { $('#view').innerHTML = filters() + '<div id="res"></div>'; results(); }
  function vMap() {
    $('#view').innerHTML = filters() + '<div id="res"></div><div class="mapbox"><div id="map"></div></div><div class="key"><span><i style="background:#e0ab45"></i>Researched</span><span><i style="background:#c4483b"></i>Been there</span><span><i style="background:#174536"></i>On the map, needs a visit</span></div>';
    S.map = L.map('map', { zoomControl: false }).setView(S.me || HOME, 11);
    L.control.zoom({ position: 'bottomright' }).addTo(S.map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(S.map);
    S.layer = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 46, iconCreateFunction: (c) => { const n = c.getChildCount(), z = n < 10 ? 38 : n < 100 ? 46 : 56; return L.divIcon({ html: '<div class="clu" style="width:' + z + 'px;height:' + z + 'px">' + n + '</div>', className: '', iconSize: [z, z] }); } }).addTo(S.map);
    results();
  }
  function pinsFor(l) {
    if (!S.layer) return; S.layer.clearLayers();
    S.layer.addLayers(l.map((p) => L.marker([p.lat, p.lon], { title: p.name, alt: p.name, icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 30], html: '<div class="pin ' + ((S.marks[p.id] || {}).been ? 'b' : p.blurb || p.tags_web.length ? 'k' : '') + '"></div>' }) }).on('click', () => openPub(p.id))));
  }
  function vOn() {
    const d = dayOf(S.day), l = S.ev.filter((e) => S.by[e.pub_id] && onDay(e, d) && S.by[e.pub_id].d <= S.evMax && (!S.kind || e.kind === S.kind)).sort((a, b) => S.by[a.pub_id].d - S.by[b.pub_id].d);
    $('#view').innerHTML = '<div class="days" role="group" aria-label="Day">' + [0, 1, 2, 3, 4, 5, 6].map((n) => { const x = dayOf(n); return '<button data-a="day" data-v="' + n + '" aria-pressed="' + (S.day === n) + '">' + (n ? DAY[x.getDay()].slice(0, 3) : 'Today') + '<b>' + x.getDate() + '</b></button>'; }).join('') + '</div>' +
      '<div class="chips" role="group" aria-label="Kind of night">' + Object.keys(KIND).filter((k) => S.ev.some((e) => e.kind === k)).map((k) => '<button class="chip" data-a="kind" data-v="' + k + '" aria-pressed="' + (S.kind === k) + '">' + ic(KI[k]) + KIND[k] + '</button>').join('') + '</div>' +
      '<div class="range"><label>Within <input type="range" id="emax" min="1" max="30" value="' + S.evMax + '"><b id="emaxv">' + S.evMax + ' miles</b></label></div>' +
      '<div>' + (l.length ? l.map((e, i) => { const p = S.by[e.pub_id]; return '<button class="ev in" style="animation-delay:' + Math.min(i, 10) * 40 + 'ms" data-a="pub" data-v="' + p.id + '"><span class="ic">' + ic(KI[e.kind]) + '</span><h3>' + esc(e.title) + (e.at_time ? ', ' + esc(e.at_time) : '') + '</h3><span class="mi">' + mi(p.d) + '</span><p>' + esc(p.name) + ', ' + esc(p.town || '') + (e.freq === 'fortnightly' ? '. Every other week, so check' : '') + '</p></button>'; }).join('') : '<div class="empty"><h2>Quiet one</h2><p class="muted">Nothing listed within ' + S.evMax + ' miles that night. Try another day or go further.</p></div>') + '</div>' +
      '<p class="note">These are regular nights from CAMRA and pub listings. Ring before you travel, especially around Christmas and New Year.</p>';
  }
  function vMe() {
    const m = Object.values(S.marks).filter((x) => S.by[x.pub_id]), been = m.filter((x) => x.been), want = m.filter((x) => x.want), mine = S.rev.filter((r) => r.user_id === S.user.id);
    const list = (t, ids, e) => '<section class="sec"><h3>' + t + '</h3>' + (ids.length ? '<div class="grid">' + ids.map((id, i) => card(S.by[id], i)).join('') + '</div>' : '<p class="muted">' + e + '</p>') + '</section>';
    const ppl = S.people.filter((p) => p.user_id !== S.user.id);
    $('#view').innerHTML = '<div class="stats"><div><b>' + been.length + '</b>pubs visited</div><div><b>' + mine.length + '</b>reviews</div><div><b>' + (S.pubs.length - been.length).toLocaleString('en-GB') + '</b>to go</div></div>' +
      (S.owner ? '<section class="sec"><h3>Mates</h3><p class="muted">Send the link. They register, then you let them in here.</p><div class="row" style="margin:12px 0"><button class="btn gilt" data-a="invite">' + ic('share') + 'Invite a mate</button></div>' +
        ppl.map((p) => '<div class="person"><div><b>' + esc(p.full_name || 'No name') + '</b><br><span class="small muted">' + esc(p.email) + '</span></div><div class="row">' + (p.status === 'approved' ? '<button class="btn bad" data-a="who" data-s="rejected" data-v="' + p.user_id + '">Bar them</button>' : '<button class="btn gilt" data-a="who" data-s="approved" data-v="' + p.user_id + '">Let in</button>' + (p.status === 'pending' ? '<button class="btn bad" data-a="who" data-s="rejected" data-v="' + p.user_id + '">No</button>' : '<span class="muted small">Barred</span>')) + '</div></div>').join('') + '</section>' : '') +
      list('Want to go', want.map((x) => x.pub_id), 'Tap the heart on a pub to save it here.') + list('Been there', been.map((x) => x.pub_id), 'Nothing ticked off yet. Bit suspicious.') +
      '<section class="sec"><p class="small muted">Pub list from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, refreshed monthly. Signed in as ' + esc(S.user.email) + '.</p><button class="btn" style="margin-top:14px" data-a="out">' + ic('out') + 'Sign out</button></section>';
  }

  /* ---------------- pub sheet ---------------- */
  function show(html) { sheet.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><button class="close" data-a="close" aria-label="Close">' + ic('x') + '</button>' + html + '</div>'; if (sheet.hidden) { S.back = document.activeElement; sheet.hidden = false; document.body.style.overflow = 'hidden'; history.pushState({ sheet: 1 }, ''); } $('.close', sheet).focus({ preventScroll: true }); }
  function hide(fromPop) { if (sheet.hidden) return; sheet.hidden = true; sheet.innerHTML = ''; document.body.style.overflow = ''; S.open = null; if (!fromPop && history.state && history.state.sheet) history.back(); if (S.back && S.back.isConnected) S.back.focus({ preventScroll: true }); }
  window.addEventListener('popstate', () => hide(true));
  function hours(h) { return esc(h).replace(/\bMo\b/g, 'Mon').replace(/\bTu\b/g, 'Tue').replace(/\bWe\b/g, 'Wed').replace(/\bTh\b/g, 'Thu').replace(/\bFr\b/g, 'Fri').replace(/\bSa\b/g, 'Sat').replace(/\bSu\b/g, 'Sun').replace(/\bPH\b/g, 'bank holidays').replace(/;\s*/g, '<br>').replace(/,(?=\S)/g, ', '); }
  function openPub(id) {
    const p = S.by[id]; if (!p) return; S.open = id;
    const m = S.marks[id] || {}, w = p.website && web(p.website), mine = p.rev.find((r) => r.user_id === S.user.id);
    const avg = (k) => { const a = p.rev.map((r) => r[k]).filter(Boolean); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; };
    const tags = Object.keys(T).filter((k) => p.all.has(k)), soft = tags.filter((k) => !p.sure.has(k) && !p.mates.has(k));
    const src = p.sources.map((u) => web(u)).filter(Boolean);
    show(sign(esc(p.name), esc(p.town || '') + (p.town ? ', ' : '') + mi(p.d) + (S.me ? ' from you' : ' from Bordon')) +
      '<div class="acts"><button class="btn ' + (m.been ? 'on' : '') + '" data-a="mark" data-k="been" aria-pressed="' + !!m.been + '">' + ic('check') + (m.been ? 'Been there' : 'Tick it off') + '</button><button class="btn ' + (m.want ? 'on' : '') + '" data-a="mark" data-k="want" aria-pressed="' + !!m.want + '">' + ic('heart') + (m.want ? 'On the list' : 'Want to go') + '</button>' +
      '<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lon + '">' + ic('nav') + 'Directions</a><button class="btn gilt" data-a="review">' + ic('pen') + (mine ? 'Edit review' : 'Review it') + '</button></div>' +
      (p.blurb ? '<p style="font-size:1.1rem;margin-bottom:16px">' + esc(p.blurb) + '</p>' : '') +
      (tags.length ? '<div class="tags" style="margin:0 0 18px;font-size:.95rem">' + tags.map((k) => '<span class="' + (soft.includes(k) ? 'soft' : '') + '">' + ic(k) + T[k] + '</span>').join('') + '</div>' + (soft.length ? '<p class="small muted" style="margin-bottom:18px">Paler ones are worked out from map data, so take them with a pinch of pork scratching.</p>' : '') : '<p class="muted" style="margin-bottom:18px">Nobody has written this one up yet. Go and have a look, for science.</p>') +
      (p.ev.length ? '<section class="sec"><h3>What\'s on</h3>' + p.ev.map((e) => '<div class="ev"><span class="ic">' + ic(KI[e.kind]) + '</span><h3>' + esc(e.title) + '</h3>' + (S.owner ? '<button class="linkish small" data-a="evdel" data-v="' + e.id + '">Remove</button>' : '<span></span>') + '<p>' + esc(when(e)) + '. Listed as of ' + nice(e.checked_on) + '</p></div>').join('') + '</section>' : '') +
      '<section class="sec"><h3>Reviews</h3>' + (p.rev.length ? '<div class="row" style="margin-bottom:14px">' + pints(p.score, 'big') + '<b>' + p.score.toFixed(1) + ' from ' + p.rev.length + '</b></div><div class="scores">' + [['food', 'Food'], ['drink', 'Drink'], ['vibe', 'Vibe'], ['kids', 'Kids']].filter((x) => avg(x[0])).map((x) => '<div>' + x[1] + '<span class="meter"><i style="width:' + avg(x[0]) * 20 + '%"></i></span>' + avg(x[0]).toFixed(1) + '</div>').join('') + '</div>' + p.rev.map((r) => '<article class="rev"><div class="row"><b>' + esc(r.author) + '</b>' + pints(r.overall) + '</div>' + (r.visited_on ? '<span class="small muted">Visited ' + nice(r.visited_on) + '</span>' : '') + (r.body ? '<p>' + esc(r.body) + '</p>' : '') + '</article>').join('') : '<p class="muted">No reviews yet. First round\'s on you.</p>') + '</section>' +
      '<section class="sec"><h3>The details</h3><div class="facts">' + (p.street || p.postcode ? '<div>' + ic('pin') + '<span>' + esc([p.street, p.town, p.postcode].filter(Boolean).join(', ')) + '</span></div>' : '') + (p.phone ? '<div>' + ic('phone') + '<a href="tel:' + esc(p.phone.split(';')[0].replace(/[^\d+]/g, '')) + '">' + esc(p.phone.split(';')[0]) + '</a></div>' : '') + (w ? '<div>' + ic('web') + '<a target="_blank" rel="noopener noreferrer" href="' + esc(w.href) + '">' + esc(w.hostname.replace(/^www\./, '')) + '</a></div>' : '') + (p.hours ? '<div>' + ic('clock') + '<span>' + hours(p.hours) + '<br><span class="small muted">From map data, so check first</span></span></div>' : '') +
      (w ? '' : '<div>' + ic('search') + '<a target="_blank" rel="noopener" href="https://www.google.com/search?q=' + encodeURIComponent(p.name + ' pub ' + (p.town || '')) + '">Search the web for it</a></div>') + '</div>' + (src.length ? '<p class="small muted" style="margin-top:14px">Written up from ' + src.map((u) => '<a target="_blank" rel="noopener noreferrer" href="' + esc(u.href) + '">' + esc(u.hostname.replace(/^www\./, '')) + '</a>').join(', ') + (p.researched_on ? ', ' + nice(p.researched_on) : '') + '</p>' : '') + '</section>' +
      (S.owner ? '<section class="sec row"><button class="btn" data-a="edit">' + ic('pen') + 'Edit pub</button><button class="btn" data-a="evform">' + ic('plus') + 'Add event</button><button class="btn bad" data-a="shut">It\'s shut down</button></section>' : ''));
  }
  const picker = (k, l, v, req) => '<div class="row"><b>' + l + (req ? '' : ' <span class="muted small">optional</span>') + '</b><div class="pick" data-k="' + k + '" data-n="' + (v || 0) + '">' + [1, 2, 3, 4, 5].map((i) => '<button type="button" data-a="pint" data-v="' + i + '" class="' + (i <= v ? 'on' : '') + '" aria-label="' + l + ' ' + i + ' out of 5">' + PINT(i <= v) + '</button>').join('') + '</div></div>';
  const tagPick = (set) => '<div class="chips wrapd">' + Object.keys(T).map((k) => '<button type="button" class="chip" data-a="ftag" data-v="' + k + '" aria-pressed="' + set.has(k) + '">' + ic(k) + T[k] + '</button>').join('') + '</div>';
  const fTags = () => [...sheet.querySelectorAll('[data-a=ftag][aria-pressed=true]')].map((b) => b.dataset.v);
  function reviewForm() {
    const p = S.by[S.open], r = p.rev.find((x) => x.user_id === S.user.id) || { tags: [] };
    show(sign('How was it?', esc(p.name)) + '<form data-f="review" style="margin-top:22px">' + picker('overall', 'Overall', r.overall, 1) + picker('food', 'Food', r.food) + picker('drink', 'Drink', r.drink) + picker('vibe', 'Vibe', r.vibe) + picker('kids', 'Kids', r.kids) +
      '<label class="f">What should your mates know?<textarea name="body" maxlength="3000">' + esc(r.body || '') + '</textarea></label><div><b>What sort of pub is it?</b>' + tagPick(new Set(r.tags)) + '</div><label class="f">When did you go?<input type="date" name="on" max="' + iso(new Date()) + '" value="' + esc(r.visited_on || iso(new Date())) + '"></label><div class="err" hidden></div><button class="btn gilt block">Save review</button>' + (r.id ? '<button type="button" class="btn bad block" data-a="revdel" data-v="' + r.id + '">Delete my review</button>' : '') + '</form>');
  }
  function editForm() { const p = S.by[S.open]; show(sign('Edit pub', esc(p.name)) + '<form data-f="edit" style="margin-top:22px"><label class="f">In a sentence or two<textarea name="blurb" maxlength="600">' + esc(p.blurb || '') + '</textarea></label><div><b>What it\'s got</b>' + tagPick(p.sure) + '</div><label class="f">Website<input type="text" name="website" inputmode="url" value="' + esc(p.website || '') + '"></label><div class="err" hidden></div><button class="btn gilt block">Save pub</button></form>'); }
  function eventForm() { show(sign('Add event', esc(S.by[S.open].name)) + '<form data-f="event" style="margin-top:22px"><label class="f">What is it?<input type="text" name="title" required maxlength="80" placeholder="Quiz night"></label><label class="f">Kind<select name="kind">' + Object.keys(KIND).map((k) => '<option value="' + k + '">' + KIND[k] + '</option>').join('') + '</select></label><label class="f">Date, or the next time it happens<input type="date" name="on" required value="' + iso(new Date()) + '"></label><label class="f">How often?<select name="freq"><option value="once">Just once</option><option value="weekly">Every week</option><option value="fortnightly">Every other week</option><option value="monthly">Same day each month</option></select></label><label class="f">Time<input type="text" name="time" maxlength="20" placeholder="8pm"></label><div class="err" hidden></div><button class="btn gilt block">Add event</button></form>'); }

  /* ---------------- sign in ---------------- */
  function authView() {
    const m = (S.err ? '<div class="err" role="alert">' + esc(S.err) + '</div>' : '') + (S.msg ? '<div class="ok" role="status">' + esc(S.msg) + '</div>' : '');
    const f = (l, n, t, ac, x) => '<label class="f">' + l + '<input type="' + t + '" name="' + n + '" autocomplete="' + ac + '" required ' + (x || '') + '></label>', b = (t) => '<button class="btn gilt block">' + t + '</button>', go = (v, t) => '<button type="button" class="linkish" data-a="auth" data-v="' + v + '">' + t + '</button>';
    let h;
    if (S.recover) h = '<form data-f="newpass">' + m + f('New password', 'password', 'password', 'new-password', 'minlength="8"') + b('Save password') + '</form>';
    else if (S.user && S.prof && S.prof.status === 'rejected') h = '<div class="panel"><p>You\'re barred. Have a word with Anthony.</p><button class="btn" data-a="out">Sign out</button></div>';
    else if (S.user && S.prof) h = '<div class="panel">' + m + '<p>You\'re on the list. Anthony needs to let you in, so give him a nudge.</p><button class="btn gilt block" data-a="recheck">Check again</button><button class="btn block" data-a="out">Sign out</button></div>';
    else if (S.user) h = '<form data-f="ask">' + m + '<p>You\'re signed in as ' + esc(S.user.email) + ', but you haven\'t asked to join yet.</p>' + f('Your name', 'name', 'text', 'name', 'maxlength="80"') + b('Ask to join') + '<button type="button" class="btn block" data-a="out">Sign out</button></form>';
    else if (S.auth === 'up') h = '<form data-f="up">' + m + f('Your name', 'name', 'text', 'name', 'maxlength="80"') + f('Email', 'email', 'email', 'email') + f('Password, 8 characters or more', 'password', 'password', 'new-password', 'minlength="8"') + b('Ask to join') + go('in', 'Already in? Sign in') + '</form>';
    else if (S.auth === 'forgot') h = '<form data-f="forgot">' + m + f('Email', 'email', 'email', 'email') + b('Email me a reset link') + go('in', 'Back to sign in') + '</form>';
    else h = '<form data-f="in">' + m + f('Email', 'email', 'email', 'username') + f('Password', 'password', 'password', 'current-password') + b('Sign in') + '<div class="row">' + go('up', 'Ask to join') + go('forgot', 'Forgot password') + '</div></form>';
    return '<main class="auth">' + sign('Down the Pub', 'Members only, no lanyards') + h + '</main>';
  }
  async function enter() {
    S.err = ''; S.prof = null; S.ok = false; S.owner = (S.user.email || '').toLowerCase() === OWNER;
    const { data, error } = await sb.rpc('pb_ok');
    if (error) { S.err = 'Couldn\'t reach the pub list. Check your signal and try again.'; render(); return; }
    if (!data) { const r = await sb.from('pb_profiles').select('*').eq('user_id', S.user.id).maybeSingle(); S.prof = r.data; render(); return; }
    try { await load(); S.ok = true; S.msg = ''; } catch (e) { S.err = 'Couldn\'t load the pubs: ' + e.message; }
    render();
  }
  const notify = (b, tok) => fetch(API + '/functions/v1/pb-notify', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + (tok || KEY) }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({}));
  sb.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY') { S.recover = true; S.user = s && s.user; setTimeout(render); } });

  /* ---------------- actions ---------------- */
  const after = () => { prep(); render(); if (S.open) openPub(S.open); };
  const A = {
    tab: (v) => { S.tab = v; S.shown = 30; render(); scrollTo(0, 0); },
    tag: (v, b) => { S.tags.has(v) ? S.tags.delete(v) : S.tags.add(v); S.shown = 30; b.setAttribute('aria-pressed', S.tags.has(v)); results(); },
    clear: () => { S.q = ''; S.tags.clear(); S.max = 30; S.me = null; setDist(); render(); },
    more: () => { S.shown += 30; results(); }, day: (v) => { S.day = +v; vOn(); }, kind: (v) => { S.kind = S.kind === v ? '' : v; vOn(); },
    pub: (v) => openPub(+v), close: () => hide(), review: reviewForm, edit: editForm, evform: eventForm,
    auth: (v) => { S.auth = v; S.err = S.msg = ''; render(); }, recheck: () => enter(),
    out: async () => { await sb.auth.signOut(); location.reload(); },
    near: () => { if (S.me) { S.me = null; setDist(); render(); return; } if (!navigator.geolocation) return toast('Your browser won\'t share a location'); navigator.geolocation.getCurrentPosition((g) => { S.me = [g.coords.latitude, g.coords.longitude]; setDist(); render(); }, () => toast('Location is off. Allow it in your browser settings'), { timeout: 10000 }); },
    dice: () => {
      const l = S.tab === 'on' || S.tab === 'me' ? S.pubs : found(); if (!l.length) return toast('No pubs match those filters');
      const known = l.filter((p) => p.blurb || p.rev.length), pool = known.length ? known : l, win = pool[Math.random() * pool.length | 0];
      show(sign('<span id="spin">Hmm</span>', 'Rounding up the usual suspects') + '<div style="height:40vh"></div>');
      let n = 0; const quick = matchMedia('(prefers-reduced-motion:reduce)').matches;
      const go = () => { const e = $('#spin'); if (!e) return; if (quick || n++ > 13) return openPub(win.id); e.textContent = pool[Math.random() * pool.length | 0].name; setTimeout(go, 50 + n * 13); }; go();
    },
    mark: async (_, b) => {
      const id = S.open, k = b.dataset.k, m = Object.assign({ been: false, want: false }, S.marks[id]); m[k] = !m[k]; if (k === 'been' && m.been) m.want = false;
      const { error } = await sb.from('pb_marks').upsert({ user_id: S.user.id, pub_id: id, been: m.been, want: m.want, updated_at: new Date().toISOString() });
      if (error) return toast('Not saved: ' + error.message); S.marks[id] = Object.assign(m, { pub_id: id }); after(); toast(k === 'been' ? (m.been ? 'Ticked off' : 'Unticked') : m.want ? 'Added to your list' : 'Off your list');
    },
    pint: (v, b) => { const p = b.parentNode, n = +p.dataset.n === +v && p.dataset.k !== 'overall' ? 0 : +v; p.dataset.n = n;[...p.children].forEach((c, i) => { c.className = i < n ? 'on' : ''; c.style.animationDelay = i * 40 + 'ms'; c.innerHTML = PINT(i < n); }); },
    ftag: (_, b) => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'),
    revdel: async (v) => { if (!confirm('Delete your review of this pub?')) return; const { error } = await sb.from('pb_reviews').delete().eq('id', v); if (error) return toast(error.message); S.rev = S.rev.filter((r) => r.id !== +v); after(); toast('Review deleted'); },
    evdel: async (v) => { if (!confirm('Remove this event?')) return; const { error } = await sb.from('pb_events').delete().eq('id', v); if (error) return toast(error.message); S.ev = S.ev.filter((e) => e.id !== +v); after(); },
    shut: async () => { const p = S.by[S.open]; if (!confirm('Take ' + p.name + ' off the list?')) return; const { error } = await sb.from('pb_pubs').update({ closed: true, shut_by_owner: true }).eq('id', p.id); if (error) return toast(error.message); S.pubs = S.pubs.filter((x) => x !== p); hide(); prep(); render(); toast('Gone. Pour one out'); },
    who: async (v, b) => {
      const p = S.people.find((x) => x.user_id === v), st = b.dataset.s; if (st === 'rejected' && !confirm('Bar ' + (p.full_name || p.email) + '?')) return;
      const { error } = await sb.from('pb_profiles').update({ status: st }).eq('user_id', v); if (error) return toast(error.message); p.status = st; render();
      if (st === 'approved') { const { data } = await sb.auth.getSession(), r = await notify({ action: 'approved', user_id: v }, data.session.access_token); toast(r.emailed ? 'They\'re in, and they\'ve been emailed' : 'They\'re in. Drop them a text, the email didn\'t send'); }
    },
    invite: async () => { const t = 'Come and rate some pubs. Register here and I\'ll let you in: '; if (navigator.share) { try { await navigator.share({ title: 'Down the Pub', text: t, url: URL_ }); } catch (e) {} return; } try { await navigator.clipboard.writeText(t + URL_); toast('Invite copied. Paste it to a mate'); } catch (e) { toast(URL_); } }
  };
  document.addEventListener('click', (e) => { if (e.target === sheet) return hide(); const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b); });
  document.addEventListener('keydown', (e) => {
    if (sheet.hidden) return; if (e.key === 'Escape') return hide();
    if (e.key === 'Tab') { const f = [...sheet.querySelectorAll('button,a[href],input,textarea,select')], a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  let deb; const soon = (f) => { clearTimeout(deb); deb = setTimeout(f, 160); };
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'q') { S.q = t.value; S.shown = 30; soon(results); }
    if (t.id === 'max') { S.max = +t.value; $('#maxv').textContent = t.value + (t.value > 1 ? ' miles' : ' mile'); S.shown = 30; soon(results); }
    if (t.id === 'emax') { S.evMax = +t.value; $('#emaxv').textContent = t.value + (t.value > 1 ? ' miles' : ' mile'); }
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'sort') { S.sort = e.target.value; results(); } if (e.target.id === 'emax') vOn(); });

  const F = {
    in: async (f) => { const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value }); if (error) throw error; S.user = data.user; await enter(); },
    up: async (f) => {
      const email = f.email.value.trim().toLowerCase(), { data, error } = await sb.auth.signUp({ email, password: f.password.value, options: { data: { app: 'pubs', full_name: f.name.value.trim() }, emailRedirectTo: URL_ } });
      if (error) throw new Error(/registered/i.test(error.message) ? 'That email already has a Dunnworks login. Sign in with it, then ask to join.' : error.message);
      if (data.user && data.user.identities && !data.user.identities.length) throw new Error('That email already has a Dunnworks login. Sign in with it, then ask to join.');
      notify({ action: 'registered', email });
      if (data.session) { S.user = data.user; await enter(); } else { S.auth = 'in'; S.err = ''; S.msg = 'Nearly there. Tap the link in the email we\'ve sent, then sign in.'; render(); }
    },
    ask: async (f) => { const { error } = await sb.from('pb_profiles').insert({ user_id: S.user.id, email: S.user.email.toLowerCase(), full_name: f.name.value.trim() }); if (error) throw error; notify({ action: 'registered', email: S.user.email }); await enter(); },
    forgot: async (f) => { const { error } = await sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo: URL_ }); if (error) throw error; S.auth = 'in'; S.err = ''; S.msg = 'If that email has a login, a reset link is on its way.'; render(); },
    newpass: async (f) => { const { data, error } = await sb.auth.updateUser({ password: f.password.value }); if (error) throw error; S.recover = false; S.user = data.user; await enter(); },
    review: async (f) => {
      const r = { pub_id: S.open, user_id: S.user.id, body: f.body.value.trim() || null, visited_on: f.on.value || null, tags: fTags() }; f.querySelectorAll('.pick').forEach((p) => { r[p.dataset.k] = +p.dataset.n || null; });
      if (!r.overall) throw new Error('Give it an overall score first.');
      const { data, error } = await sb.from('pb_reviews').upsert(r, { onConflict: 'pub_id,user_id' }).select().single(); if (error) throw error;
      S.rev = S.rev.filter((x) => x.id !== data.id).concat(data);
      const m = S.marks[S.open] || {}; if (!m.been) { const x = { user_id: S.user.id, pub_id: S.open, been: true, want: false }; const q = await sb.from('pb_marks').upsert(x); if (!q.error) S.marks[S.open] = x; }
      after(); toast('Review saved');
    },
    edit: async (f) => { const p = S.by[S.open], x = { blurb: f.blurb.value.trim() || null, tags_web: fTags(), website: f.website.value.trim() || null }; const { error } = await sb.from('pb_pubs').update(x).eq('id', p.id); if (error) throw error; Object.assign(p, x); after(); toast('Pub saved'); },
    event: async (f) => { const d = new Date(f.on.value + 'T12:00'), q = f.freq.value, last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), n = Math.ceil(d.getDate() / 7); const { data, error } = await sb.from('pb_events').insert({ pub_id: S.open, title: f.title.value.trim(), kind: f.kind.value, freq: q, on_date: q === 'once' ? f.on.value : null, weekday: q === 'once' ? null : d.getDay(), nth: q === 'monthly' ? (n > 4 || d.getDate() + 7 > last ? -1 : n) : null, at_time: f.time.value.trim() || null, checked_on: iso(new Date()) }).select().single(); if (error) throw error; S.ev.push(data); after(); toast('Event added'); }
  };
  document.addEventListener('submit', async (e) => {
    const f = e.target, k = f.dataset.f; if (!F[k]) return; e.preventDefault(); const b = f.querySelector('.btn.gilt'); b.disabled = true;
    try { await F[k](f); } catch (x) { const m = /invalid login/i.test(x.message) ? 'That email and password don\'t match.' : /not confirmed/i.test(x.message) ? 'Tap the link in your confirmation email first.' : x.message; const el = f.querySelector('.err'); if (el && !sheet.hidden) { el.textContent = m; el.hidden = false; } else { const keep = f.email && f.email.value; S.err = m; S.msg = ''; render(); const i = $('[name=email]'); if (i && keep) i.value = keep; } } finally { b.disabled = false; }
  });

  (async () => { const { data } = await sb.auth.getSession(); S.user = data.session && data.session.user; if (S.recover || !S.user) render(); else await enter(); })();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
