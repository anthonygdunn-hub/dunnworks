/* The Pub Club: dunnworks.io/pubs
 * Private pub guide. Every read and write is limited by row level security on the pb_* tables:
 * nobody gets anything without a login Anthony has approved. The key below is the public one. */
(function () {
  'use strict';
  const API = 'https://acdpgarasgfhvupzsbxf.supabase.co', KEY = 'sb_publishable_OWTVpDyadL1lITnCp4gfAQ_EZxVHldY';
  const OWNER = 'info@dunnworks.io', URL_ = location.origin + '/pubs/', HOME = [51.1130, -0.8620];
  const sb = window.supabase.createClient(API, KEY, { auth: { storageKey: 'pb-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const NAME = 'The Pub Club';
  const $ = (s, r) => (r || document).querySelector(s), app = $('#app'), sheet = $('#sheet');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (k) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (window.PB_ICONS[k] || '') + '</svg>';
  const T = { old: 'Old and worldly', river: 'By the water', play: 'Play area', barn: 'Barn', kids: 'Good for kids', food: 'Amazing food', brewery: 'Breweries', tap: 'Tap room', tours: 'Brewery tours', garden: 'Garden', dogs: 'Dog friendly', fire: 'Real fire', music: 'Live music', quiz: 'Quiz night', sport: 'Live sport', rooms: 'Rooms', walks: 'Good walks', parking: 'Parking', ale: 'Real ale', meals: 'Serves food' };
  const KIND = { quiz: 'Quizzes', music: 'Music', sport: 'Sport', food: 'Food', family: 'Family', other: 'Other' }, KI = { quiz: 'quiz', music: 'music', sport: 'sport', food: 'meals', family: 'kids', other: 'ale' };
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], NTH = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', '-1': 'last' };
  const S = { user: null, owner: false, prof: null, auth: 'in', msg: '', err: '', recover: false, tab: 'list', n: 0, rows: [], total: { pubs: 0, breweries: 0 }, by: {}, ev: [], rev: [], marks: {}, people: [], q: '', tags: new Set(), max: 30, seq: 0, sort: 'near', me: null, day: 0, kinds: new Set(), dd: null, evMax: 15 };
  const STEPS = [1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300], COLS = 'id,name,town,kind,lat,lon,blurb,tags_web,tags_map,tags_mates,score,n_reviews,closed,pint,pint_on';
  const slide = (id, v) => '<label>Within <input type="range" id="' + id + '" min="0" max="' + (STEPS.length - 1) + '" value="' + STEPS.indexOf(v) + '" aria-valuetext="' + v + ' miles"><b id="' + id + 'v">' + far(v) + '</b></label>', far = (v) => v + (v > 1 ? ' miles' : ' mile');
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const nice = (s) => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const toast = (t, act) => { const e = $('#toast'); e.textContent = t; if (act) { const b = document.createElement('button'); b.dataset.a = act[0]; b.dataset.v = act[1]; b.textContent = act[2]; e.append(b); } e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, act ? 6000 : 3000); };
  const web = (u) => { try { const x = new URL(/^https?:/i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x : null; } catch (e) { return null; } };

  const PINT = (on) => '<svg class="pint" viewBox="0 0 30 40" aria-hidden="true"><path d="M4 3h22l-2.6 34H6.6z" fill="#fff" stroke="' + (on ? '#161a4a' : '#9aa3d8') + '" stroke-width="2.5" stroke-linejoin="round"/>' + (on ? '<path class="beer" d="M6.300 11h17.400l-1.900 24.500H8.200z" fill="#ff4b2b"/>' : '') + '</svg>';
  /* the logo: a dimpled mug with a proper head on it */
  const MARK = '<svg class="mark" viewBox="0 0 512 512" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect width="512" height="512" rx="128" fill="#ff4b2b"/><g transform="translate(44 58)"><path class="hd" d="M282 168h30a44 44 0 0 1 44 44v52a44 44 0 0 1-44 44h-30" stroke="#161a4a" stroke-width="30"/><path d="M84 128h200v204a32 32 0 0 1-32 32H116a32 32 0 0 1-32-32z" fill="#fff"/><path class="beer" d="M84 128h200v204a32 32 0 0 1-32 32H116a32 32 0 0 1-32-32z" fill="#ffb01f"/><path d="M132 214v96M184 214v96M236 214v96" stroke="#fff" stroke-width="22"/><path d="M84 128h200v204a32 32 0 0 1-32 32H116a32 32 0 0 1-32-32z" stroke="#161a4a" stroke-width="20"/><path class="foam" d="M70 128a42 42 0 0 1 32-62a56 56 0 0 1 92-20a50 50 0 0 1 78 22a40 40 0 0 1 26 66c-8 14-28 16-38 6v30a19 19 0 0 1-38 0v-22c-20 10-44 10-62 0v2c-18 10-40 8-52-4c-12 8-30 4-38-18z" fill="#fff" stroke="#161a4a" stroke-width="20"/></g></svg>';
  const pints = (n, cls) => '<span class="pints ' + (cls || '') + '" role="img" aria-label="' + n + ' out of 5 pints">' + [1, 2, 3, 4, 5].map((i) => PINT(i <= Math.round(n))).join('') + '</span>';

  /* ---------------- data ---------------- */
  /* The database does the searching (pb_find, pb_pins). The phone only keeps the pubs it has seen. */
  async function all(table, order, cols) {
    let out = [], from = 0;
    for (;;) {
      const { data, error } = await sb.from(table).select(cols || '*').order(order).range(from, from + 999);
      if (error) throw error;
      out = out.concat(data); if (data.length < 1000) return out; from += 1000;
    }
  }
  function put(row) {
    const p = S.by[row.id] = Object.assign(S.by[row.id] || {}, row), o = S.me || HOME;
    p.score = Number(p.score); p.sure = new Set(p.tags_web); p.mates = new Set(p.tags_mates); p.all = new Set([...p.tags_web, ...p.tags_mates, ...p.tags_map]);
    p.d = Math.hypot((p.lat - o[0]) * 69.09, (p.lon - o[1]) * 69.17 * Math.cos((p.lat + o[0]) * Math.PI / 360));
    return p;
  }
  const setDist = () => Object.values(S.by).forEach(put);
  async function load() {
    const w = '*,pub:pb_pubs(' + COLS + ')', take = (l) => l.filter((x) => x.pub && !x.pub.closed).map((x) => { put(x.pub); delete x.pub; return x; });
    const [n, b, c, d] = await Promise.all([sb.rpc('pb_count'), all('pb_events', 'id', w), all('pb_reviews', 'id', w), all('pb_marks', 'pub_id', w)]);
    if (n.error) throw n.error;
    S.total = n.data; S.ev = take(b); S.rev = take(c); S.marks = {}; take(d).forEach((m) => { S.marks[m.pub_id] = m; });
    if (S.owner) S.people = await all('pb_profiles', 'created_at');
  }
  const words = () => S.q.toLowerCase().replace(/['’]/g, '').split(/\s+/).filter(Boolean).slice(0, 8);
  async function find(o) {
    const c = S.me || HOME, { data, error } = await sb.rpc('pb_find', Object.assign({ p_lat: c[0], p_lon: c[1], p_max: S.max, p_words: words(), p_tags: [...S.tags], p_sort: S.sort, p_lim: 30, p_off: 0 }, o));
    if (error) throw error; return { n: data.n, rows: data.rows.map(put) };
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
  const sign = (h, p) => '<div class="mat"><div><h2>' + h + '</h2>' + (p ? '<p>' + p + '</p>' : '') + '</div></div>';
  function bubbles() { let s = ''; for (let i = 0; i < 9; i++) { const z = 40 + Math.random() * 60; s += '<i class="bub" style="left:' + (Math.random() * 100 - 6) + '%;top:' + (Math.random() * 110 - 40) + '%;width:' + z + 'px;height:' + z + 'px;animation-duration:' + (7 + Math.random() * 7) + 's;animation-delay:-' + (Math.random() * 12) + 's"></i>'; } return s; }
  const BUB = bubbles();
  function render() {
    if (S.recover || !S.user || !S.ok) { app.innerHTML = authView(); return; }
    const wait = S.people.filter((p) => p.status === 'pending').length + M.reports.length, tw = Y.wait() + M.unanswered();
    const tabs = [['list', 'Pubs', 'list'], ['map', 'Map', 'map'], ['on', 'What\'s on', 'cal'], ['tally', 'Tally', 'tally'], ['me', 'Me', 'me']];
    if (S.map) { S.map.remove(); S.map = null; }
    app.innerHTML = '<header class="top">' + BUB + '<div class="wrap"><button class="lock" data-a="home">' + MARK + '<span><span class="brand" role="heading" aria-level="1">' + NAME + '</span><span class="muted small">' + S.total.pubs.toLocaleString('en-GB') + ' pubs and ' + S.total.breweries.toLocaleString('en-GB') + ' breweries</span></span></button><button class="btn gilt" data-a="dice">' + ic('dice') + 'Pick one</button></div></header>' +
      '<main class="wrap" id="view"></main><nav class="tabs" aria-label="Sections"><div>' + tabs.map((t) => '<button data-a="tab" data-v="' + t[0] + '"' + (S.tab === t[0] ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + ((t[0] === 'me' ? wait : t[0] === 'tally' ? tw : 0) ? '<span class="badge">' + (t[0] === 'me' ? wait : tw) + '</span>' : '') + '</button>').join('') + '</div></nav>';
    ({ list: vList, map: vMap, on: vOn, tally: Y.view, me: vMe })[S.tab]();
  }
  const SORT = { near: 'Nearest', price: 'Cheapest pint', best: 'Best rated', reviews: 'Most reviewed', known: 'Most detail', name: 'Name, A to Z' };
  /* one dropdown for all three jobs: tick many (checkbox) or tick one (radio) */
  const drop = (id, label, opts, on, one, icons) => '<div class="dd' + (S.dd === id ? ' open' : '') + '"><button class="ddb" data-a="dd" data-v="' + id + '" aria-expanded="' + (S.dd === id) + '" aria-controls="dd-' + id + '">' + label + ic('down') + '</button><div class="ddl" id="dd-' + id + '" role="group">' +
    Object.keys(opts).map((k) => '<label><input type="' + (one ? 'radio' : 'checkbox') + '" name="dd-' + id + '" data-dd="' + id + '" value="' + k + '"' + (on(k) ? ' checked' : '') + '><i class="tick">' + ic('check') + '</i>' + (icons ? ic(icons(k)) : '') + '<span>' + opts[k] + '</span></label>').join('') +
    '<div class="ddf">' + (one ? '' : '<button class="linkish" data-a="ddclear" data-v="' + id + '">Untick all</button>') + '<button class="btn gilt" data-a="dd" data-v="' + id + '">Done</button></div></div></div>';
  const tagLabel = () => (S.tags.size ? 'Filters (' + S.tags.size + ')' : 'Filters'), sortLabel = () => 'Sort: ' + SORT[S.sort], kindLabel = () => (S.kinds.size ? 'Type (' + S.kinds.size + ')' : 'Type of night');
  const setDd = (id) => { S.dd = id; document.querySelectorAll('.dd').forEach((d) => { const b = $('.ddb', d), o = b.dataset.v === id; d.classList.toggle('open', o); b.setAttribute('aria-expanded', o); }); };
  const relabel = (id, t) => { const b = $('.ddb[data-v=' + id + ']'); if (b) b.firstChild.textContent = t; };
  function filters() {
    const near = '<button class="chip" data-a="near" aria-pressed="' + !!S.me + '">' + ic('nav') + 'Near me now</button>';
    return '<div class="find"><div class="seg views" role="group" aria-label="View">' + [['list', 'List View', 'list'], ['map', 'Map View', 'map']].map((x) => '<button data-a="tab" data-v="' + x[0] + '" aria-pressed="' + (S.tab === x[0]) + '">' + ic(x[2]) + x[1] + '</button>').join('') + '</div><div class="search">' + ic('search') + '<input type="search" id="q" aria-label="Search pubs" placeholder="Pub, village, pizza, Guinness" value="' + esc(S.q) + '"></div>' +
      '<div class="dds">' + drop('tags', tagLabel(), T, (k) => S.tags.has(k), false, (k) => k) + (S.tab === 'list' ? drop('sort', sortLabel(), SORT, (k) => S.sort === k, true) : near) + '</div>' +
      (S.tab === 'map' ? '' : '<div class="range">' + slide('max', S.max) + '</div><div class="chips">' + near + M.quick() + '</div>') + '</div>';
  }
  const tagLine = (p, n) => { const ks = Object.keys(T).filter((k) => p.all.has(k)).sort((a, b) => (p.sure.has(b) || p.mates.has(b)) - (p.sure.has(a) || p.mates.has(a))); return ks.length ? '<span class="tags">' + ks.slice(0, n).map((k) => '<span class="' + (p.sure.has(k) || p.mates.has(k) ? '' : 'soft') + '">' + ic(k) + T[k] + '</span>').join('') + (ks.length > n ? '<span class="soft">+' + (ks.length - n) + '</span>' : '') + '</span>' : ''; };
  const mi = (d) => (d < 10 ? d.toFixed(1) : Math.round(d)) + ' miles';
  function card(p, i) {
    const m = S.marks[p.id] || {};
    return '<button class="card in" style="animation-delay:' + Math.min(i % 30, 10) * 35 + 'ms" data-a="pub" data-v="' + p.id + '">' + (p.pic ? '<img class="pic" src="' + esc(p.pic) + '" alt="" loading="lazy" decoding="async">' : '') + '<h3>' + esc(p.name) + '</h3><span class="flags">' + (m.been ? ic('check') : '') + (m.want ? ic('heart') : '') + '</span>' +
      '<span class="meta">' + (p.kind === 'brewery' ? 'Brewery, ' : '') + esc(p.town || '') + (p.town ? ', ' : '') + mi(p.d) + (p.n_reviews ? ' &nbsp;' + pints(p.score) : '') + '</span>' + (p.pint ? '<span class="pnt">Pints from £' + (+p.pint).toFixed(2) + '</span>' : '') + (p.blurb ? '<span class="bl">' + esc(p.blurb) + '</span>' : '') + tagLine(p, 4) + '</button>';
  }
  const count = (n, w) => '<div class="count"><b>' + n.toLocaleString('en-GB') + ' ' + (S.tags.has('brewery') ? (n === 1 ? 'place' : 'places') : n === 1 ? 'pub' : 'pubs') + (w || '') + '</b>' + clr() + '</div>';
  async function results(more) {
    if (S.tab === 'map') return pins();
    const t = ++S.seq, el = $('#res'); if (!el) return;
    el.style.opacity = S.rows.length ? .6 : 1; if (!S.rows.length) el.innerHTML = '<div class="empty"><div class="glass"><i></i></div></div>';
    let f; try { f = await find({ p_off: more ? S.rows.length : 0 }); } catch (e) { if (t === S.seq) { el.style.opacity = 1; el.innerHTML = '<div class="empty"><h2>Lost the signal</h2><p class="muted">The pubs didn\'t load.</p><button class="btn gilt" data-a="retry">Try again</button></div>'; } return; }
    if (t !== S.seq || !el.isConnected) return;
    const from = more ? S.rows.length : 0; S.rows = more ? S.rows.concat(f.rows) : f.rows; S.n = f.n; el.style.opacity = 1;
    if (from) { $('.grid', el).insertAdjacentHTML('beforeend', f.rows.map(card).join('')); const b = $('[data-a=more]', el); if (b && S.rows.length >= S.n) b.remove(); M.cards(f.rows); return; }
    el.innerHTML = count(S.n) + (S.rows.length ? '<div class="grid">' + S.rows.map(card).join('') + '</div>' + (S.n > S.rows.length ? '<button class="btn block" data-a="more">Show more</button>' : '') : '<div class="empty"><h2>Bone dry</h2><p class="muted">Nothing ticks all of that. Drop a filter, go a bit further, or add the one we\'re missing.</p><button class="btn gilt" data-a="addpub">' + ic('plus') + 'Add a pub</button></div>'); M.cards(S.rows);
  }
  const clr = () => (S.q || S.tags.size || S.max !== 30 || S.me ? '<button class="linkish" data-a="clear">Clear filters</button>' : '');
  function vList() { $('#view').innerHTML = filters() + '<div id="res"></div>'; S.rows = []; results(); }
  function vMap() {
    $('#view').innerHTML = filters() + '<div id="res"></div><div class="mapbox"><div id="map"></div></div><div class="key"><span><i class="k"></i>Written up</span><span><i class="y"></i>Brewery</span><span><i class="b"></i>Been there</span><span><i class="n"></i>Needs a visit</span></div>';
    S.map = L.map('map', { zoomControl: false, minZoom: 5 }); if (S.view) S.map.setView(S.view[0], S.view[1]); else fitMap();
    L.control.zoom({ position: 'bottomright' }).addTo(S.map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(S.map);
    S.layer = L.layerGroup().addTo(S.map);
    S.map.on('moveend', () => { if (!S.map) return; S.view = [S.map.getCenter(), S.map.getZoom()]; soon(pins); });
    pins();
  }
  /* the map opens on everything inside the distance slider */
  function fitMap() { const c = S.me || HOME, a = S.max / 69, o = a / Math.cos(c[0] * Math.PI / 180); S.map.fitBounds([[c[0] - a, c[1] - o], [c[0] + a, c[1] + o]], { animate: false }); }
  async function pins() {
    if (!S.map) return;
    const t = ++S.seq, m = S.map, b = m.getBounds().pad(.1), z = m.getZoom();
    const { data, error } = await sb.rpc('pb_pins', { p_s: b.getSouth(), p_w: b.getWest(), p_n: b.getNorth(), p_e: b.getEast(), p_cell: z > 15 ? 0.0001 : 96 / Math.pow(2, z), p_words: words(), p_tags: [...S.tags] });
    if (t !== S.seq || S.map !== m) return;
    if (error) return toast('The map didn\'t load. Move it to try again');
    S.layer.clearLayers(); let n = 0;
    data.forEach((x) => {
      n += x[2]; let i;
      if (x[2] > 1) { const w = x[2] < 10 ? 36 : x[2] < 100 ? 44 : 54; i = L.marker([x[0], x[1]], { title: x[2] + ' pubs', icon: L.divIcon({ className: '', iconSize: [w, w], html: '<div class="clu" style="width:' + w + 'px;height:' + w + 'px">' + x[2] + '</div>' }) }).on('click', () => m.setView([x[0], x[1]], Math.min(z + 2, 18))); }
      else i = L.marker([x[0], x[1]], { title: x[4], alt: x[4], icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 30], html: '<div class="pin ' + ((S.marks[x[3]] || {}).been ? 'b' : ['', 'k', 'y'][x[5]]) + '"></div>' }) }).on('click', () => openPub(x[3]));
      S.layer.addLayer(i);
    });
    const r = $('#res'); if (r) r.innerHTML = count(n, ' in view');
  }
  function vOn() {
    const d = dayOf(S.day), l = S.ev.filter((e) => S.by[e.pub_id] && onDay(e, d) && S.by[e.pub_id].d <= S.evMax && (!S.kinds.size || S.kinds.has(e.kind))).sort((a, b) => S.by[a.pub_id].d - S.by[b.pub_id].d);
    $('#view').innerHTML = '<div class="days" role="group" aria-label="Day">' + [0, 1, 2, 3, 4, 5, 6].map((n) => { const x = dayOf(n); return '<button data-a="day" data-v="' + n + '" aria-pressed="' + (S.day === n) + '">' + (n ? DAY[x.getDay()].slice(0, 3) : 'Today') + '<b>' + x.getDate() + '</b></button>'; }).join('') + '</div>' +
      '<div class="dds">' + drop('kinds', kindLabel(), Object.fromEntries(Object.entries(KIND).filter((x) => S.ev.some((e) => e.kind === x[0]))), (k) => S.kinds.has(k), false, (k) => KI[k]) + '</div>' +
      '<div class="range">' + slide('emax', S.evMax) + '</div>' +
      '<div>' + (l.length ? l.map((e, i) => { const p = S.by[e.pub_id]; return '<button class="ev in" style="animation-delay:' + Math.min(i, 10) * 40 + 'ms" data-a="pub" data-v="' + p.id + '"><span class="ic">' + ic(KI[e.kind]) + '</span><h3>' + esc(e.title) + (e.at_time ? ', ' + esc(e.at_time) : '') + '</h3><span class="mi">' + mi(p.d) + '</span><p>' + esc(p.name) + ', ' + esc(p.town || '') + (e.freq === 'fortnightly' ? '. Every other week, so check' : '') + '</p></button>'; }).join('') : '<div class="empty"><h2>Quiet one</h2><p class="muted">Nothing listed within ' + S.evMax + ' miles that night. Try another day or go further.</p></div>') + '</div>' +
      '<p class="note">These come from CAMRA, pub listings and your mates. Ring before you travel, especially around Christmas and New Year.</p>';
  }
  function vMe() {
    const m = Object.values(S.marks).filter((x) => S.by[x.pub_id]), been = m.filter((x) => x.been), want = m.filter((x) => x.want), mine = S.rev.filter((r) => r.user_id === S.user.id);
    const list = (t, ids, e) => '<section class="sec"><h3>' + t + '</h3>' + (ids.length ? '<div class="grid">' + ids.map((id, i) => card(S.by[id], i)).join('') + '</div>' : '<p class="muted">' + e + '</p>') + '</section>';
    const ppl = S.people.filter((p) => p.user_id !== S.user.id);
    $('#view').innerHTML = '<div class="stats"><div><b>' + been.length + '</b>pubs visited</div><div><b>' + mine.length + '</b>reviews</div><div><b>' + (S.total.pubs + S.total.breweries - been.length).toLocaleString('en-GB') + '</b>to go</div></div>' +
      (S.owner ? '<section class="sec"><h3>Mates</h3><p class="muted">Send the link. They register, then you let them in here.</p><div class="row" style="margin:12px 0"><button class="btn gilt" data-a="invite">' + ic('share') + 'Invite a mate</button></div>' +
        ppl.map((p) => '<div class="person"><div><b>' + esc(p.full_name || 'No name') + '</b><br><span class="small muted">' + esc(p.email) + '</span></div><div class="row">' + (p.status === 'approved' ? '<button class="btn bad" data-a="who" data-s="rejected" data-v="' + p.user_id + '">Bar them</button>' : '<button class="btn gilt" data-a="who" data-s="approved" data-v="' + p.user_id + '">Let in</button>' + (p.status === 'pending' ? '<button class="btn bad" data-a="who" data-s="rejected" data-v="' + p.user_id + '">No</button>' : '<span class="muted small">Barred</span>')) + '</div></div>').join('') + '</section>' : '') +
      M.me() + list('Want to go', want.map((x) => x.pub_id), 'Tap the heart on a pub to save it here.') + list('Been there', been.map((x) => x.pub_id), 'Nothing ticked off yet. Bit suspicious.') +
      '<section class="sec"><p class="small muted">Pub list from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, refreshed every 30 days. Hygiene ratings from the <a href="https://ratings.food.gov.uk" target="_blank" rel="noopener">Food Standards Agency</a>, under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noopener">Open Government Licence</a>. Photos from <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>, credited on each pub. Signed in as ' + esc(S.user.email) + '.</p><button class="btn" style="margin-top:14px" data-a="out">' + ic('out') + 'Sign out</button></section>'; M.meAfter();
  }

  /* ---------------- pub sheet ---------------- */
  function show(html) { sheet.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><button class="close" data-a="close" aria-label="Close">' + ic('x') + '</button>' + html + '</div>'; if (sheet.hidden) { S.back = document.activeElement; sheet.hidden = false; document.body.style.overflow = 'hidden'; history.pushState({ sheet: 1 }, ''); } $('.close', sheet).focus({ preventScroll: true }); }
  function hide(fromPop) { if (sheet.hidden) return; sheet.hidden = true; sheet.innerHTML = ''; document.body.style.overflow = ''; S.open = null; if (!fromPop && history.state && history.state.sheet) history.back(); if (S.back && S.back.isConnected) S.back.focus({ preventScroll: true }); }
  window.addEventListener('popstate', () => hide(true));
  function hours(h) { return esc(h).replace(/\bMo\b/g, 'Mon').replace(/\bTu\b/g, 'Tue').replace(/\bWe\b/g, 'Wed').replace(/\bTh\b/g, 'Thu').replace(/\bFr\b/g, 'Fri').replace(/\bSa\b/g, 'Sat').replace(/\bSu\b/g, 'Sun').replace(/\bPH\b/g, 'bank holidays').replace(/;\s*/g, '<br>').replace(/,(?=\S)/g, ', '); }
  async function openPub(id) {
    let p = S.by[id]; S.open = id;
    if (!p || !p.full) {
      const { data, error } = await sb.from('pb_pubs').select('*').eq('id', id).maybeSingle();
      if (error || !data) return toast('That one didn\'t load. Try again'); if (S.open !== id) return;
      p = put(Object.assign(data, { full: true }));
    }
    p.rev = S.rev.filter((r) => r.pub_id === id); p.ev = S.ev.filter((e) => e.pub_id === id);
    const m = S.marks[id] || {}, w = p.website && web(p.website), mine = p.rev.find((r) => r.user_id === S.user.id);
    const avg = (k) => { const a = p.rev.map((r) => r[k]).filter(Boolean); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; };
    const tags = Object.keys(T).filter((k) => p.all.has(k)), soft = tags.filter((k) => !p.sure.has(k) && !p.mates.has(k));
    const src = p.sources.map((u) => web(u)).filter(Boolean);
    show(sign(esc(p.name), esc(p.town || '') + (p.town ? ', ' : '') + mi(p.d) + (S.me ? ' from you' : ' from Bordon')) + '<div id="ph" data-p="' + id + '"></div>' +
      '<div class="acts"><button class="btn ' + (m.been ? 'on' : '') + '" data-a="mark" data-k="been" aria-pressed="' + !!m.been + '">' + ic('check') + (m.been ? 'Been there' : 'Tick it off') + '</button><button class="btn ' + (m.want ? 'on' : '') + '" data-a="mark" data-k="want" aria-pressed="' + !!m.want + '">' + ic('heart') + (m.want ? 'On the list' : 'Want to go') + '</button>' +
      '<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lon + '">' + ic('nav') + 'Directions</a><button class="btn gilt" data-a="review">' + ic('pen') + (mine ? 'Edit review' : 'Review it') + '</button><button class="btn wide" data-a="tlog" data-v="' + id + '">' + ic('tally') + 'Log a drink here</button>' + M.pubActs(id) + '</div>' +
      (p.blurb ? '<p style="font-size:1.1rem;margin-bottom:16px">' + esc(p.blurb) + '</p>' : '') +
      (tags.length ? '<div class="tags" style="margin:0 0 18px;font-size:.95rem">' + tags.map((k) => '<span class="' + (soft.includes(k) ? 'soft' : '') + '">' + ic(k) + T[k] + '</span>').join('') + '</div>' + (soft.length ? '<p class="small muted" style="margin-bottom:18px">Paler ones are worked out from map data, so take them with a pinch of pork scratching.</p>' : '') : '<p class="muted" style="margin-bottom:18px">Nobody has written this one up yet. Go and have a look, for science.</p>') +
      (p.ev.length ? '<section class="sec"><h3>What\'s on</h3>' + p.ev.map((e) => '<div class="ev"><span class="ic">' + ic(KI[e.kind]) + '</span><h3>' + esc(e.title) + '</h3>' + (S.owner || e.user_id === S.user.id ? '<button class="linkish small" data-a="evdel" data-v="' + e.id + '">Remove</button>' : '<span></span>') + '<p>' + esc(when(e)) + (e.author ? '. Added by ' + esc(e.author) + ', ' : '. Listed as of ') + nice(e.checked_on) + '</p></div>').join('') + '<button class="linkish" data-a="evform">Add another night</button></section>' : '<section class="sec"><h3>What\'s on</h3><p class="muted">Nothing listed. Know of a quiz or a band?</p><button class="linkish" data-a="evform">Add a night</button></section>') +
      M.priceSec(id) + foodSec(p) + M.hygiene(id) + '<section class="sec" id="bs" data-p="' + id + '"><h3>How\'s the beer?</h3><p class="muted">Asking around</p></section><section class="sec"><h3>Reviews</h3>' + (p.rev.length ? '<div class="row" style="margin-bottom:14px">' + pints(p.score, 'big') + '<b>' + p.score.toFixed(1) + ' from ' + p.rev.length + '</b></div><div class="scores">' + [['food', 'Food'], ['drink', 'Drink'], ['vibe', 'Vibe'], ['kids', 'Kids']].filter((x) => avg(x[0])).map((x) => '<div>' + x[1] + '<span class="meter"><i style="width:' + avg(x[0]) * 20 + '%"></i></span>' + avg(x[0]).toFixed(1) + '</div>').join('') + '</div>' + p.rev.map((r) => '<article class="rev"><div class="row"><b>' + esc(r.author) + '</b>' + pints(r.overall) + '</div>' + (r.visited_on ? '<span class="small muted">Visited ' + nice(r.visited_on) + '</span>' : '') + (r.body ? '<p>' + esc(r.body) + '</p>' : '') + '</article>').join('') : '<p class="muted">No reviews yet. First round\'s on you.</p>') + '</section>' +
      '<section class="sec"><h3>The details</h3><div class="facts">' + (p.street || p.postcode ? '<div>' + ic('pin') + '<span>' + esc([p.street, p.town, p.postcode].filter(Boolean).join(', ')) + '</span></div>' : '') + (p.phone ? '<div>' + ic('phone') + '<a href="tel:' + esc(p.phone.split(';')[0].replace(/[^\d+]/g, '')) + '">' + esc(p.phone.split(';')[0]) + '</a></div>' : '') + (w ? '<div>' + ic('web') + '<a target="_blank" rel="noopener noreferrer" href="' + esc(w.href) + '">' + esc(w.hostname.replace(/^www\./, '')) + '</a></div>' : '') + (p.hours ? '<div>' + ic('clock') + '<span>' + hours(p.hours) + '<br><span class="small muted">From map data, so check first</span></span></div>' : '') +
      (w ? '' : '<div>' + ic('search') + '<a target="_blank" rel="noopener" href="https://www.google.com/search?q=' + encodeURIComponent(p.name + ' pub ' + (p.town || '')) + '">Search the web for it</a></div>') + '</div>' + (src.length ? '<p class="small muted" style="margin-top:14px">Written up from ' + src.map((u) => '<a target="_blank" rel="noopener noreferrer" href="' + esc(u.href) + '">' + esc(u.hostname.replace(/^www\./, '')) + '</a>').join(', ') + (p.researched_on ? ', ' + nice(p.researched_on) : '') + '</p>' : '') + '</section>' +
      M.homeSec(p) + (S.owner ? '<section class="sec row"><button class="btn" data-a="edit">' + ic('pen') + 'Edit pub</button><button class="btn bad" data-a="shut">It\'s shut down</button></section>' : M.pubTail(id)));
    photos(p, 0); M.pubAfter(p);
  }
  /* photos come from Wikimedia Commons. The licences want the photographer named, so the credit always shows. */
  const none = (p) => '<p class="nopic">' + ic('cam') + '<span>No free photo of this one. <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' ' + (p.town || '')) + '">See it on Google Maps</a></span></p>';
  async function photos(p, n) {
    const box = () => { const b = $('#ph'); return b && +b.dataset.p === p.id ? b : null; }, own = await M.figs(p); if (!box()) return;
    if (!p.shots) {
      const { data, error } = await sb.from('pb_photos').select('shots').eq('pub_id', p.id).maybeSingle(); if (!box()) return; if (error) { box().innerHTML = own.length ? '<div class="shots">' + own.join('') + '</div>' : ''; return; }
      if (data && data.shots) { p.shots = data.shots; p.pic = p.shots[0] && p.shots[0].t; }
      else { if (!data && !n) sb.rpc('pb_photo_ask', { p_pub: p.id }).then(() => {}); if (own.length) { box().innerHTML = '<div class="shots">' + own.join('') + '</div>'; return; } if (n < 8) { box().innerHTML = '<p class="nopic">' + ic('cam') + 'Looking for a photo</p>'; setTimeout(() => { if (box()) photos(p, n + 1); }, 15000); } else box().innerHTML = none(p); return; }
    }
    const b = box(); if (!b) return; const l = p.shots.filter((x) => web(x.t) && web(x.p));
    const tot = l.length + own.length; b.innerHTML = tot ? '<div class="shots" tabindex="0" role="group" aria-label="Photos of ' + esc(p.name) + '">' + own.join('') + l.map((x, i) => '<figure><img src="' + esc(x.b || x.t) + '" alt="' + esc(p.name + (x.yr ? ' in ' + x.yr : '')) + '"' + (i ? ' loading="lazy"' : '') + '><figcaption>' + (S.owner ? '<button class="linkish" data-a="notpub" data-v="' + esc(x.f) + '">Wrong pub</button>' : '') + 'Photo: <a target="_blank" rel="noopener" href="' + esc(x.p) + '">' + esc(x.by || 'see source') + '</a>, ' + (x.lu && web(x.lu) ? '<a target="_blank" rel="noopener" href="' + esc(x.lu) + '">' + esc(x.lic) + '</a>' : esc(x.lic)) + (x.yr ? ', ' + esc(x.yr) : '') + '</figcaption></figure>').join('') + '</div>' + (tot > 1 ? '<p class="small muted swipe">Swipe for ' + (tot - 1) + ' more</p>' : '') : none(p);
    b.querySelectorAll('img').forEach((i) => { i.onerror = () => { i.closest('figure').remove(); if (!b.querySelector('img')) b.innerHTML = none(p); }; });
  }
  const LC = new Set(['Guinness', 'London Pride', 'Doom Bar', 'Timothy Taylor', 'Peroni', 'Madri', 'Birra Moretti', 'Camden', 'Asahi', 'Triple fff', 'Hogs Back', 'Langham', 'Abbot Ale', 'Greene King IPA', '6X', 'Tribute', 'Aspall', 'Thai']);
  const listed = (l) => { const s = l.map((x) => (LC.has(x) ? x : x === 'Sunday roasts' ? x : x.toLowerCase())).join(', '); return esc(s.charAt(0).toUpperCase() + s.slice(1)); };
  function foodSec(p) {
    const f = p.menu_url && web(p.menu_url), d = p.drinks_url && web(p.drinks_url), same = f && d && f.href === d.href, b = (u, t, i) => '<a class="btn" target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + ic(i) + t + '</a>';
    const g = (t) => 'https://www.google.com/search?q=' + encodeURIComponent(p.name + ' ' + (p.town || '') + ' ' + t);
    return '<section class="sec"><h3>Food and drink</h3>' + (p.serves.length ? '<p><b>Eat:</b> ' + listed(p.serves) + '</p>' : '') + (p.pours.length ? '<p style="margin-top:8px"><b>Drink:</b> ' + listed(p.pours) + '</p>' : '') +
      '<div class="acts" style="margin:14px 0 0">' + (same ? b(f.href, 'Full menu', 'menu') : (f ? b(f.href, 'Food menu', 'menu') : b(g('food menu'), 'Search food menu', 'search')) + (d ? b(d.href, 'Drinks menu', 'glass') : b(g('drinks menu'), 'Search drinks', 'search'))) + '</div>' +
      (p.serves.length || p.pours.length ? '<p class="small muted" style="margin-top:12px">Things mentioned on their own website' + (p.menu_checked ? ', read ' + nice(p.menu_checked) : '') + '. The menu itself has the final say.</p>' : '') + '</section>';
  }
  const picker = (k, l, v, req) => '<div class="row"><b>' + l + (req ? '' : ' <span class="muted small">optional</span>') + '</b><div class="pick" data-k="' + k + '" data-n="' + (v || 0) + '">' + [1, 2, 3, 4, 5].map((i) => '<button type="button" data-a="pint" data-v="' + i + '" class="' + (i <= v ? 'on' : '') + '" aria-label="' + l + ' ' + i + ' out of 5">' + PINT(i <= v) + '</button>').join('') + '</div></div>';
  const tagPick = (set) => '<div class="chips wrapd">' + Object.keys(T).map((k) => '<button type="button" class="chip" data-a="ftag" data-v="' + k + '" aria-pressed="' + set.has(k) + '">' + ic(k) + T[k] + '</button>').join('') + '</div>';
  const fTags = () => [...sheet.querySelectorAll('[data-a=ftag][aria-pressed=true]')].map((b) => b.dataset.v);
  function reviewForm() {
    const p = S.by[S.open], r = p.rev.find((x) => x.user_id === S.user.id) || { tags: [] };
    show(sign('How was it?', esc(p.name)) + '<form data-f="review" style="margin-top:22px">' + picker('overall', 'Overall', r.overall, 1) + picker('food', 'Food', r.food) + picker('drink', 'Drink', r.drink) + picker('vibe', 'Vibe', r.vibe) + picker('kids', 'Kids', r.kids) +
      '<label class="f">What should your mates know?<textarea name="body" maxlength="3000">' + esc(r.body || '') + '</textarea></label><div><b>What sort of pub is it?</b>' + tagPick(new Set(r.tags)) + '</div><label class="f">When did you go?<input type="date" name="on" max="' + iso(new Date()) + '" value="' + esc(r.visited_on || iso(new Date())) + '"></label><div class="err" hidden></div><button class="btn gilt block">Save review</button>' + (r.id ? '<button type="button" class="btn bad block" data-a="revdel" data-v="' + r.id + '">Delete my review</button>' : '') + '</form>');
  }
  function editForm() { const p = S.by[S.open]; show(sign('Edit pub', esc(p.name)) + '<form data-f="edit" style="margin-top:22px"><label class="f">In a sentence or two<textarea name="blurb" maxlength="600">' + esc(p.blurb || '') + '</textarea></label><div><b>What it\'s got</b>' + tagPick(p.sure) + '</div><label class="f">Website<input type="text" name="website" inputmode="url" value="' + esc(p.website || '') + '"></label><label class="f">Food menu link<input type="text" name="menu" inputmode="url" value="' + esc(p.menu_url || '') + '"></label><label class="f">Drinks menu link<input type="text" name="drinks" inputmode="url" value="' + esc(p.drinks_url || '') + '"></label><div class="err" hidden></div><button class="btn gilt block">Save pub</button></form>'); }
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
    return '<main class="auth">' + MARK + sign(NAME, 'Members only, no lanyards') + h + '</main>';
  }
  async function enter() {
    S.err = ''; S.prof = null; S.ok = false; S.owner = (S.user.email || '').toLowerCase() === OWNER;
    const { data, error } = await sb.rpc('pb_ok');
    if (error && Y.offline(S.user.id)) return render();
    if (error) { S.err = 'Couldn\'t reach the pub list. Check your signal and try again.'; render(); return; }
    if (!data) { const r = await sb.from('pb_profiles').select('*').eq('user_id', S.user.id).maybeSingle(); S.prof = r.data; render(); return; }
    S.off = false; try { await Promise.all([load(), Y.load(), M.load()]); S.ok = true; S.msg = ''; } catch (e) { S.err = 'Couldn\'t load the pubs: ' + e.message; }
    render(); if (S.ok) { await Y.join(); M.join(); }
  }
  const notify = (b, tok) => fetch(API + '/functions/v1/pb-notify', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + (tok || KEY) }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({}));
  sb.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY') { S.recover = true; S.user = s && s.user; setTimeout(render); } });

  const totals = (id) => { const l = S.rev.filter((r) => r.pub_id === id); put({ id, n_reviews: l.length, score: l.length ? l.reduce((x, r) => x + r.overall, 0) / l.length : 0, tags_mates: [...new Set(l.flatMap((r) => r.tags))] }); };

  /* ---------------- actions ---------------- */
  const after = () => { const keep = S.open; render(); if (keep) openPub(keep); };
  const A = {
    home: () => { hide(); S.tab = 'list'; S.dd = null; A.clear(); scrollTo(0, 0); },
    tab: (v) => { S.tab = v; S.dd = null; render(); scrollTo(0, 0); },
    dd: (v) => setDd(S.dd === v ? null : v),
    ddclear: (v) => { S[v].clear(); $('#dd-' + v).querySelectorAll('input').forEach((i) => { i.checked = false; }); if (v === 'tags') { relabel(v, tagLabel()); results(); } else if (v === 'kinds') vOn(); else render(); },
    clear: () => { S.q = ''; S.tags.clear(); S.max = 30; S.me = null; S.view = null; S.sort = 'near'; setDist(); render(); },
    notpub: async (v) => { const p = S.by[S.open]; if (!confirm('Take this photo off ' + p.name + '?')) return; const r = await sb.rpc('pb_photo_hide', { p_pub: p.id, p_file: v }); if (r.error) return toast(r.error.message); p.shots = p.shots.filter((y) => y.f !== v); p.pic = p.shots[0] && p.shots[0].t; photos(p, 0); toast('Photo removed'); },
    more: () => results(true), retry: () => results(), day: (v) => { S.day = +v; vOn(); },
    pub: (v) => openPub(+v), close: () => hide(), review: reviewForm, edit: editForm, evform: eventForm,
    auth: (v) => { S.auth = v; S.err = S.msg = ''; render(); }, recheck: () => enter(),
    out: async () => { if (!await Y.leave()) return; await sb.auth.signOut(); location.reload(); },
    near: () => { S.view = null; if (S.me) { S.me = null; setDist(); render(); return; } if (!navigator.geolocation) return toast('Your browser won\'t share a location'); navigator.geolocation.getCurrentPosition((g) => { S.me = [g.coords.latitude, g.coords.longitude]; setDist(); render(); }, () => toast('Location is off. Allow it in your browser settings'), { timeout: 10000 }); },
    dice: async () => {
      let l; try { l = (await find({ p_sort: 'known', p_lim: 60 })).rows; } catch (e) { return toast('No signal, no pub. Try again'); }
      if (!S.tags.has('brewery')) l = l.filter((p) => p.kind === 'pub'); if (!l.length) return toast('No pubs match those filters');
      const known = l.filter((p) => p.blurb || p.n_reviews), pool = known.length ? known : l, win = pool[Math.random() * pool.length | 0];
      show(sign('<span id="spin">Hmm</span>', 'Rounding up the usual suspects') + '<div style="height:40vh"></div>');
      let n = 0; const quick = matchMedia('(prefers-reduced-motion:reduce)').matches;
      const go = () => { const e = $('#spin'); if (!e) return; if (quick || n++ > 13) return openPub(win.id); e.textContent = pool[Math.random() * pool.length | 0].name; setTimeout(go, 50 + n * 13); }; go();
    },
    mark: async (_, b) => {
      const id = S.open, k = b.dataset.k, m = Object.assign({ been: false, want: false }, S.marks[id]); m[k] = !m[k]; if (k === 'been' && m.been) m.want = false;
      const { error } = await sb.from('pb_marks').upsert({ user_id: S.user.id, pub_id: id, been: m.been, want: m.want, updated_at: new Date().toISOString() });
      if (error) return toast('Not saved: ' + error.message); S.marks[id] = Object.assign(m, { pub_id: id }); M.towns = null; after(); M.check(); toast(k === 'been' ? (m.been ? 'Ticked off' : 'Unticked') : m.want ? 'Added to your list' : 'Off your list');
    },
    pint: (v, b) => { const p = b.parentNode, n = +p.dataset.n === +v && p.dataset.k !== 'overall' ? 0 : +v; p.dataset.n = n;[...p.children].forEach((c, i) => { c.className = i < n ? 'on' : ''; c.style.animationDelay = i * 40 + 'ms'; c.innerHTML = PINT(i < n); }); },
    ftag: (_, b) => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'),
    revdel: async (v) => { if (!confirm('Delete your review of this pub?')) return; const { error } = await sb.from('pb_reviews').delete().eq('id', v); if (error) return toast(error.message); S.rev = S.rev.filter((r) => r.id !== +v); totals(S.open); after(); toast('Review deleted'); },
    evdel: async (v) => { if (!confirm('Remove this event?')) return; const { error } = await sb.from('pb_events').delete().eq('id', v); if (error) return toast(error.message); S.ev = S.ev.filter((e) => e.id !== +v); after(); },
    shut: async () => { const p = S.by[S.open]; if (!confirm('Take ' + p.name + ' off the list?')) return; const { error } = await sb.from('pb_pubs').update({ closed: true, shut_by_owner: true }).eq('id', p.id); if (error) return toast(error.message); delete S.by[p.id]; S.ev = S.ev.filter((e) => e.pub_id !== p.id); S.rev = S.rev.filter((x) => x.pub_id !== p.id); delete S.marks[p.id]; S.total.pubs--; hide(); render(); toast('Gone. Pour one out'); },
    who: async (v, b) => {
      const p = S.people.find((x) => x.user_id === v), st = b.dataset.s; if (st === 'rejected' && !confirm('Bar ' + (p.full_name || p.email) + '?')) return;
      const { error } = await sb.from('pb_profiles').update({ status: st }).eq('user_id', v); if (error) return toast(error.message); p.status = st; render();
      if (st === 'approved') { const { data } = await sb.auth.getSession(), r = await notify({ action: 'approved', user_id: v }, data.session.access_token); toast(r.emailed ? 'They\'re in, and they\'ve been emailed' : 'They\'re in. Drop them a text, the email didn\'t send'); }
    },
    invite: async () => { const t = 'Come and rate some pubs. Register here and I\'ll let you in: '; if (navigator.share) { try { await navigator.share({ title: NAME, text: t, url: URL_ }); } catch (e) {} return; } try { await navigator.clipboard.writeText(t + URL_); toast('Invite copied. Paste it to a mate'); } catch (e) { toast(URL_); } }
  };
  document.addEventListener('click', (e) => { if (e.target === sheet) return hide(); if (S.dd && !e.target.closest('.dd')) setDd(null); const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.dd) { const b = $('.ddb[data-v=' + S.dd + ']'); setDd(null); return b && b.focus(); }
    if (sheet.hidden) return; if (e.key === 'Escape') return hide();
    if (e.key === 'Tab') { const f = [...sheet.querySelectorAll('button,a[href],input,textarea,select')], a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  let deb; const soon = (f) => { clearTimeout(deb); deb = setTimeout(f, 160); };
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'q') { S.q = t.value; soon(() => results()); }
    if (t.id === 'max') { S.max = STEPS[t.value]; $('#maxv').textContent = far(S.max); S.view = null; soon(() => { if (S.map) fitMap(); results(); }); }
    if (t.id === 'emax') { S.evMax = STEPS[t.value]; $('#emaxv').textContent = far(S.evMax); }
  });
  document.addEventListener('change', (e) => { const d = e.target.dataset && e.target.dataset.dd;
    if (d === 'sort') { S.sort = e.target.value; relabel(d, sortLabel()); setDd(null); results(); }
    if (d === 'tags' || d === 'kinds') { S[d][e.target.checked ? 'add' : 'delete'](e.target.value); if (d === 'tags') { relabel(d, tagLabel()); results(); } else vOn(); }
    if (d && Y.pick(d, e.target)) return;
    if (e.target.id === 'emax') vOn(); });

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
      S.rev = S.rev.filter((x) => x.id !== data.id).concat(data); totals(S.open);
      const m = S.marks[S.open] || {}; if (!m.been) { const x = { user_id: S.user.id, pub_id: S.open, been: true, want: false }; const q = await sb.from('pb_marks').upsert(x); if (!q.error) S.marks[S.open] = x; }
      after(); M.check(); toast('Review saved');
    },
    edit: async (f) => { const p = S.by[S.open], x = { blurb: f.blurb.value.trim() || null, tags_web: fTags(), website: f.website.value.trim() || null, menu_url: f.menu.value.trim() || null, drinks_url: f.drinks.value.trim() || null }; const { error } = await sb.from('pb_pubs').update(x).eq('id', p.id); if (error) throw error; put(Object.assign({ id: p.id }, x)); after(); toast('Pub saved'); },
    event: async (f) => { const d = new Date(f.on.value + 'T12:00'), q = f.freq.value, last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), n = Math.ceil(d.getDate() / 7); const { data, error } = await sb.from('pb_events').insert({ pub_id: S.open, title: f.title.value.trim(), kind: f.kind.value, freq: q, on_date: q === 'once' ? f.on.value : null, weekday: q === 'once' ? null : d.getDay(), nth: q === 'monthly' ? (n > 4 || d.getDate() + 7 > last ? -1 : n) : null, at_time: f.time.value.trim() || null, checked_on: iso(new Date()) }).select().single(); if (error) throw error; S.ev.push(data); after(); toast('Event added'); }
  };
  const CTX = { API, S, sb, $, esc, ic, toast, show, hide, sign, render, drop, iso, find, all, put, sheet, NAME, URL_, A, F, enter , HOME, mi, nice, web, openPub, pints, picker };
  const Y = CTX.Y = window.PB_TALLY(CTX), M = CTX.M = window.PB_MORE(CTX);
  document.addEventListener('submit', async (e) => {
    const f = e.target, k = f.dataset.f; if (!F[k]) return; e.preventDefault(); const b = f.querySelector('.btn.gilt'); b.disabled = true;
    try { await F[k](f); } catch (x) { const m = /invalid login/i.test(x.message) ? 'That email and password don\'t match.' : /not confirmed/i.test(x.message) ? 'Tap the link in your confirmation email first.' : x.message; const el = f.querySelector('.err'); if (el && !sheet.hidden) { el.textContent = m; el.hidden = false; } else { const keep = f.email && f.email.value; S.err = m; S.msg = ''; render(); const i = $('[name=email]'); if (i && keep) i.value = keep; } } finally { b.disabled = false; }
  });

  (async () => { if (navigator.onLine === false && !S.recover && Y.offline()) return render(); const { data } = await sb.auth.getSession(); S.user = data.session && data.session.user; if (S.recover || !S.user) render(); else await enter(); })();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
