/* The tally: drinks, groups, rounds, stats and the round-up. Your drinks are readable only by you;
 * groups and the leaderboard come from database functions that check membership and sharing choices.
 * New drinks are saved on the phone first and sent when there's signal. */
window.PB_TALLY = function (X) {
  'use strict';
  const { S, sb, $, esc, ic, toast, show, hide, sign, render, drop, iso, find, all, sheet, NAME, URL_, A, F, enter, picker } = X;
  const PT = 568, HR = 36e5, DAY = 864e5;
  const KIND = { lager: 'Lager', ale: 'Bitter or ale', pale: 'Pale or IPA', stout: 'Stout or porter', cider: 'Cider', other: 'Something else' };
  const SIZE = [[284, 'Half'], [189, 'Third'], [379, 'Two-thirds'], [568, 'Pint'], [330, '330ml'], [440, '440ml'], [500, '500ml']], SN = Object.fromEntries(SIZE);
  /* strengths are a starting point only: the form says to check the pump clip */
  const BEERS = 'Guinness|stout|4.1;Guinness 0.0|stout|0;Murphy\'s|stout|4;Beamish|stout|4.1;Carling|lager|4;Foster\'s|lager|3.7;Stella Artois|lager|4.6;Madri|lager|4.6;Peroni|lager|5;Peroni 0.0|lager|0;Birra Moretti|lager|4.6;Birra Moretti Zero|lager|0;Heineken|lager|5;Heineken 0.0|lager|0;Amstel|lager|4.1;Cruzcampo|lager|4.4;San Miguel|lager|5;Estrella Damm|lager|4.6;Asahi|lager|5.2;Kronenbourg 1664|lager|4.6;Coors|lager|4;Carlsberg|lager|3.4;Camden Hells|lager|4.6;Lucky Saint|lager|0.5;Beavertown Neck Oil|pale|4.3;BrewDog Punk IPA|pale|5.4;Camden Pale Ale|pale|4;Sharp\'s Doom Bar|ale|4;Fuller\'s London Pride|ale|4.1;Timothy Taylor Landlord|pale|4.3;Greene King IPA|ale|3.4;Abbot Ale|ale|5;St Austell Tribute|pale|4.2;St Austell Proper Job|pale|4.5;Wadworth 6X|ale|4.1;Badger Fursty Ferret|ale|4.1;Badger Tanglefoot|ale|4.7;Hogs Back TEA|ale|4.2;Triple fff Alton\'s Pride|ale|3.8;Triple fff Moondance|pale|4.2;Langham Hip Hop|pale|4;Adnams Ghost Ship|pale|4.5;Adnams Ghost Ship 0.5%|pale|0.5;Old Speckled Hen|ale|5;Otter Bitter|ale|3.6;Butcombe Original|ale|4;Strongbow|cider|4.5;Thatchers Gold|cider|4.8;Thatchers Haze|cider|4.5;Inch\'s|cider|4.5;Magners|cider|4.5'.split(';').map((x) => { const [beer, kind, abv] = x.split('|'); return { beer, kind, abv: +abv }; });
  const Y = { seg: 'me', drinks: [], dry: new Set(), me: null, from: {}, q: [], per: 'y' + new Date().getFullYear(), pub: '', gper: 'year', gid: null, g: null, form: null };
  S.stype = new Set();

  /* ---------------- phone storage ---------------- */
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const keep = () => { set('pb-tally', { uid: S.user.id, email: S.user.email, owner: S.owner, total: S.total, me: Y.me, drinks: Y.drinks.filter((d) => !d.wait), dry: [...Y.dry] }); return set('pb-q', Y.q); };
  const sortD = () => Y.drinks.sort((a, b) => new Date(b.at) - new Date(a.at));
  const mineQ = () => { Y.q = get('pb-q') || []; const have = new Set(Y.drinks.map((d) => d.id)); Y.q.filter((q) => q.uid === S.user.id && !have.has(q.row.id)).forEach((q) => Y.drinks.push(Object.assign({ status: 'ok', wait: true }, q.row))); sortD(); };
  Y.offline = (uid) => {
    const c = get('pb-tally'); if (!c || !c.me || (uid && c.uid !== uid) || !localStorage.getItem('pb-auth')) return false;
    S.user = S.user || { id: c.uid, email: c.email }; S.owner = c.owner; S.total = c.total || S.total; S.ok = S.off = true; S.tab = 'tally'; Y.seg = 'me';
    Y.me = c.me; Y.drinks = c.drinks; Y.dry = new Set(c.dry); mineQ(); return true;
  };
  Y.load = async () => {
    const [m, d, y] = await Promise.all([sb.rpc('pb_tally_me'), all('pb_drinks', 'id'), all('pb_dry', 'day')]); if (m.error) throw m.error;
    Y.me = m.data; Y.drinks = d; Y.dry = new Set(y.map((x) => x.day)); mineQ();
    if (d.some((x) => x.status === 'pending')) { const w = await sb.rpc('pb_waiting'); (w.data || []).forEach((x) => { Y.from[x.id] = x.from; }); }
    keep(); flush();
  };
  let busy = false;
  async function flush() {
    if (busy || S.off || !S.user) return; busy = true; let sent = 0;
    try {
      for (const q of Y.q.filter((x) => x.uid === S.user.id)) {
        const go = () => sb.from('pb_drinks').upsert(q.row, { onConflict: 'id', ignoreDuplicates: true });
        let r = await go(); if (r.error && r.error.code === '23503') { q.row.pub_id = null; r = await go(); }
        if (r.error) { if (r.error.code) toast('A drink wouldn\'t save: ' + r.error.message); break; }
        Y.q = Y.q.filter((x) => x !== q); const d = Y.drinks.find((x) => x.id === q.row.id); if (d) delete d.wait; sent++; keep();
      }
    } catch (e) { /* no signal: try again when it's back */ } finally { busy = false; }
    if (sent && S.tab === 'tally' && sheet.hidden) render();
  }
  addEventListener('online', () => { if (S.off) enterAgain(); else flush(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S.off && navigator.onLine) enterAgain(); else flush(); } });
  async function enterAgain() { const { data } = await sb.auth.getSession(); if (data.session) { S.user = data.session.user; await enter(); } }
  Y.leave = async () => { await flush(); if (Y.q.some((q) => q.uid === S.user.id) && !confirm('Some drinks haven\'t been sent yet and will be lost. Sign out anyway?')) return false; set('pb-tally', null); set('pb-q', null); return true; };
  function add(row) {
    row = Object.assign({ id: crypto.randomUUID() }, row); Y.drinks.push(Object.assign({ status: 'ok', wait: true }, row)); sortD(); Y.q.push({ uid: S.user.id, row });
    if (!keep()) toast('This phone won\'t save drinks offline, so stay on until it sends'); flush(); return row.id;
  }
  async function been(id) { if (S.off || !id || (S.marks[id] || {}).been) return; const m = { user_id: S.user.id, pub_id: id, been: true, want: false }, r = await sb.from('pb_marks').upsert(m); if (!r.error) S.marks[id] = m; }

  /* ---------------- sums ---------------- */
  const P = (ml) => { const x = Math.round(ml / PT * 10) / 10, w = Math.floor(x), h = Math.round((x - w) * 10); return h === 5 ? (w ? w.toLocaleString('en-GB') : '') + '½' : x.toLocaleString('en-GB'); };
  const pw = (ml) => (P(ml) === '1' || P(ml) === '½' ? 'pint' : 'pints'), sum = (l) => l.reduce((a, d) => a + d.ml, 0), gbp = (n) => '£' + (+n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plural = (n, w, ws) => n + ' ' + (n === 1 ? w : ws || w + 's');
  const dayKey = (at) => iso(new Date(new Date(at).getTime() - 5 * HR));   /* one night runs until 5am */
  const start = (k) => { const n = new Date(Date.now() - 5 * HR), d = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 5); if (k === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7); if (k === 'month') d.setDate(1); if (k === 'year') d.setMonth(0, 1); return d; };
  const span = (k) => (k[0] === 'y' && +k.slice(1) ? [new Date(+k.slice(1), 0, 1, 5), new Date(+k.slice(1) + 1, 0, 1, 5)] : k === 'all' ? [new Date(2000, 0, 1), new Date(2100, 0, 1)] : [start(k), new Date(Date.now() + DAY)]);
  const mine = () => Y.drinks.filter((d) => d.status === 'ok'), inside = (l, s) => l.filter((d) => { const t = new Date(d.at); return t >= s[0] && t < s[1]; });
  const weeks = (first, s) => Math.max(1, (Math.min(Date.now(), s[1]) - Math.max(new Date(first), s[0])) / (7 * DAY));
  const top = (l, k, v) => { const m = {}; l.forEach((d) => { if (!d[k]) return; const i = String(d[k]).toLowerCase(); m[i] = m[i] || { k: d[k], ml: 0, days: new Set() }; m[i].ml += d.ml; m[i].days.add(dayKey(d.at)); }); return Object.values(m).sort((a, b) => (v ? b.days.size - a.days.size : b.ml - a.ml)); };
  const name = (d) => (SN[d.ml] || d.ml + 'ml') + (d.beer ? ' of ' + d.beer : d.kind && d.kind !== 'other' ? ' of ' + KIND[d.kind].toLowerCase() : ''), af = (d) => d.abv != null && +d.abv <= 0.5;
  const time = (at) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const dayName = (k) => { const n = dayKey(Date.now()), y = dayKey(Date.now() - DAY); return k === n ? 'Today' : k === y ? 'Yesterday' : new Date(k + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const waiting = () => Y.drinks.filter((d) => d.status === 'pending'); Y.wait = () => waiting().length;

  /* ---------------- views ---------------- */
  const seg = (a, o, on) => '<div class="seg" role="group">' + Object.keys(o).map((k) => '<button data-a="' + a + '" data-v="' + k + '" aria-pressed="' + (k === on) + '">' + o[k] + '</button>').join('') + '</div>';
  function gates(ml) {
    const n = Math.min(Math.floor(ml / PT), 60); let h = '';
    for (let g = 0; g * 5 < n; g++) { const c = Math.min(5, n - g * 5); h += '<svg viewBox="0 0 58 44">'; for (let i = 0; i < c; i++) { const j = ((g * 7 + i * 5) % 5) - 2, x = 11 + i * 11; h += i < 4 ? '<path pathLength="1" style="--n:' + (g * 5 + i) + '" d="M' + (x + j * .6) + ' ' + (4 + Math.abs(j)) + 'L' + (x - j * .5) + ' 40"/>' : '<path class="x" pathLength="1" style="--n:' + (g * 5 + i) + '" d="M3 32L54 12"/>'; } h += '</svg>'; }
    return h;
  }
  const row = (d) => '<button class="dk" data-a="tedit" data-v="' + d.id + '"><b>' + esc(name(d)) + '</b><span>' + (d.price != null ? gbp(d.price) : '') + '</span><span>' + time(d.at) + (d.place ? ', ' + esc(d.place) : '') + (af(d) ? ', alcohol-free' : '') + (d.wait ? '. Waiting for signal' : '') + '</span></button>';
  const byDay = (l, f) => { let k = '', h = ''; l.forEach((d) => { const x = dayKey(d.at); if (x !== k) { h += '<p class="dayh">' + dayName(x) + '</p>'; k = x; } h += f(d); }); return h; };
  Y.view = () => {
    const v = $('#view'); v.classList.add('tally'); let h = (S.off ? '<p class="off">No signal. Log away, it\'ll all send when you\'re back online.</p>' : '') + seg('tseg', { me: 'Mine', groups: 'Groups', stats: 'Stats', board: 'Table' }, Y.seg);
    h += Y.seg === 'me' ? vMine() : Y.seg === 'stats' ? vStats() : '<div id="ty"><div class="empty"><div class="glass"></div></div></div>';
    const last = mine()[0];
    v.innerHTML = h + '<div class="thumb"><div><button class="btn' + (last ? '' : ' gilt') + '" data-a="tlog"' + (last ? '' : ' style="grid-column:1/-1"') + '>' + ic('plus') + 'Log a drink</button>' + (last ? '<button class="btn gilt" data-a="tagain">' + ic('again') + 'Another one</button>' : '') + '</div></div>';
    X.M.refresh(); if (Y.seg === 'groups') vGroups(); if (Y.seg === 'board') vBoard();
  };
  function vMine() {
    const all_ = mine(), yr = inside(all_, [start('year'), span('week')[1]]), wk = inside(all_, span('week')), ml = sum(yr), today = dayKey(Date.now()), dry = Y.dry.has(today), wet = all_.some((d) => dayKey(d.at) === today && !af(d)), pubs = new Set(yr.filter((d) => d.place).map((d) => d.pub_id || d.place)).size, w = waiting();
    return X.M.nightsHtml() + (w.length ? '<section class="note"><b>Rounds you\'re in</b>' + w.map((d) => '<div class="person"><div>' + esc(Y.from[d.id] || 'A mate') + ' put a ' + esc(name(d).toLowerCase().replace(/ of .*/, '')) + (d.beer ? ' of ' + esc(d.beer) : '') + ' on your tally, ' + dayName(dayKey(d.at)).toLowerCase() + '</div><div class="row"><button class="btn gilt" data-a="tyes" data-v="' + d.id + '">I had it</button><button class="btn" data-a="tno" data-v="' + d.id + '">Not mine</button></div></div>').join('') + '</section>' : '') +
      '<div class="slab in"><p>' + start('year').getFullYear() + ' so far</p><span class="num">' + P(ml) + '</span><p>' + pw(ml) + ' in ' + plural(pubs, 'pub') + '</p><div class="trio"><div><b>' + P(sum(inside(all_, span('day')))) + '</b>today</div><div><b>' + P(sum(wk)) + '</b>this week</div><div><b>' + P(sum(inside(all_, span('month')))) + '</b>this month</div></div></div>' +
      '<section class="sec" style="border:0"><h3>This week on the slate</h3>' + (sum(wk) >= PT ? '<div class="gates" role="img" aria-label="' + Math.floor(sum(wk) / PT) + ' tally marks">' + gates(sum(wk)) + '</div>' : '<p class="muted">Clean slate so far.</p>') +
      '<div class="acts"><button class="btn ' + (dry ? 'on' : '') + '" data-a="tdry" data-v="' + today + '"' + (wet && !dry ? ' disabled' : '') + ' aria-pressed="' + dry + '">' + ic('leaf') + (dry ? 'Dry day' : wet ? 'Not dry today' : 'Mark today dry') + '</button><button class="btn" data-a="twrap">' + ic('gift') + 'My round-up</button></div></section>' +
      '<section class="sec"><div class="row"><h3 style="font-size:1.32rem">Recent drinks</h3><button class="linkish" data-a="tset">Tally settings</button></div>' + (all_.length ? byDay(all_.slice(0, Y.more || 15), row) + (all_.length > (Y.more || 15) ? '<button class="btn block" style="margin-top:14px" data-a="tmore">Show more</button>' : '') : '<p class="muted">Nothing yet. Log one and the rest is a single tap.</p>') + '</section>';
  }
  function vStats() {
    const base = mine(), yrs = [...new Set([new Date().getFullYear(), ...base.map((d) => new Date(new Date(d.at) - 5 * HR).getFullYear())])].sort((a, b) => b - a);
    const per = Object.assign({ week: 'This week', month: 'This month' }, Object.fromEntries(yrs.map((y) => ['y' + y, '' + y])), { all: 'All time' }), pl = top(base, 'place', 1).slice(0, 30), pubs = Object.assign({ '-': 'Anywhere' }, Object.fromEntries(pl.map((p, i) => ['p' + i, esc(p.k)])));
    const pk = pl.findIndex((p) => p.k === Y.pub), s = span(Y.per), l = inside(base, s).filter((d) => (!S.stype.size || S.stype.has(d.kind)) && (!Y.pub || (d.place || '').toLowerCase() === Y.pub.toLowerCase())), ml = sum(l);
    const first = l.length ? l[l.length - 1].at : Date.now(), wk = weeks(first, s), paid = l.filter((d) => d.price != null), known = l.filter((d) => d.abv != null), units = known.reduce((a, d) => a + d.ml * d.abv / 1000, 0), beers = top(l, 'beer'), places = top(l.filter((d) => d.place), 'place', 1);
    const dry = [...Y.dry].filter((k) => { const t = new Date(k + 'T12:00'); return t >= s[0] && t < s[1]; }).length;
    const list = (t, a, f) => (a.length ? '<section class="sec"><h3>' + t + '</h3><div class="lb">' + a.slice(0, 5).map((x, i) => '<div><span class="rk">' + (i + 1) + '</span><span>' + esc(x.k) + '</span><span class="n">' + f(x) + '</span></div>').join('') + '</div></section>' : '');
    return '<div class="dds">' + drop('sper', per[Y.per] || per.all, per, (k) => k === Y.per, true) + drop('stype', S.stype.size ? 'Type (' + S.stype.size + ')' : 'Any type', KIND, (k) => S.stype.has(k)) + (pl.length ? drop('spub', Y.pub ? esc(Y.pub) : 'Anywhere', pubs, (k) => k === (pk < 0 ? '-' : 'p' + pk), true) : '') + '</div>' +
      '<div class="slab in"><span class="num">' + P(ml) + '</span><p>' + pw(ml) + ' from ' + plural(l.length, 'drink') + '</p></div>' + bars(l) +
      '<div class="stats"><div><b>' + P(ml / wk) + '</b>average week</div><div><b>' + (paid.length ? '£' + Math.round(paid.reduce((a, d) => a + +d.price, 0)).toLocaleString('en-GB') : '£0') + '</b>spent</div><div><b>' + dry + '</b>dry days</div><div><b>' + beers.length + '</b>different beers</div><div><b>' + places.length + '</b>different pubs</div><div><b>' + (Math.round(units / wk * 10) / 10) + '</b>units a week</div></div>' +
      '<p class="small muted">Averages run from your first drink in that stretch. Spend counts the ' + paid.length + ' of ' + l.length + ' with a price, and units the ' + known.length + ' with a strength. The NHS low-risk line is 14 units a week.</p>' +
      list('Most-drunk beers', beers, (x) => P(x.ml)) + list('Most-visited pubs', places, (x) => plural(x.days.size, 'visit'));
  }
  function bars(l) {
    const b = [], put = (k, t) => b.push({ k, t, ml: 0 }), n = new Date(), M = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']; let f;
    if (Y.per === 'week') { const s = start('week'); for (let i = 0; i < 7; i++) { const d = new Date(s); d.setDate(d.getDate() + i); put(iso(d), 'MTWTFSS'[i]); } f = dayKey; }
    else if (Y.per === 'month') { const s = start('month'); for (let i = 1; i <= new Date(s.getFullYear(), s.getMonth() + 1, 0).getDate(); i++) put(iso(new Date(s.getFullYear(), s.getMonth(), i)), i % 5 && i > 1 ? '' : i); f = dayKey; }
    else if (Y.per === 'all') { const ys = l.map((d) => +dayKey(d.at).slice(0, 4)); for (let y = Math.min(n.getFullYear(), ...ys); y <= n.getFullYear(); y++) put('' + y, y); f = (a) => dayKey(a).slice(0, 4); }
    else { M.forEach((m, i) => put(Y.per.slice(1) + '-' + String(i + 1).padStart(2, '0'), m)); f = (a) => dayKey(a).slice(0, 7); }
    l.forEach((d) => { const x = b.find((y) => y.k === f(d.at)); if (x) x.ml += d.ml; }); const max = Math.max(1, ...b.map((x) => x.ml));
    return '<div class="bars" role="img" aria-label="' + esc(b.filter((x) => x.ml).map((x) => x.k + ': ' + P(x.ml)).join(', ') || 'Nothing logged') + '">' + b.map((x, i) => '<div><span>' + (x.ml && b.length < 13 ? '<em>' + P(x.ml) + '</em>' : '') + '<i style="height:' + (x.ml ? Math.max(3, x.ml / max * 86) : 1) + '%;animation-delay:' + i * 25 + 'ms"></i></span>' + (x.t || '&nbsp;') + '</div>').join('') + '</div>';
  }
  const lost = (m) => { const t = $('#ty'); if (t) t.innerHTML = '<div class="empty"><h2>Lost the signal</h2><p class="muted">' + esc(m || 'This bit needs to be online.') + '</p><button class="btn gilt" data-a="tretry">Try again</button></div>'; };
  const meter = (ml, max, me) => '<span class="meter' + (me ? ' me' : '') + '"><i style="width:' + (max ? ml / max * 100 : 0) + '%"></i></span>';
  async function vGroups() {
    const t = $('#ty'), gs = Y.me.groups; if (S.off) return lost();
    if (!gs.length) { t.innerHTML = '<div class="empty"><h2>Drinking alone?</h2><p class="muted">Start a group, send the link, and see everyone\'s totals side by side.</p><button class="btn gilt" data-a="tnew">' + ic('users') + 'Start a group</button></div>'; return; }
    if (!gs.some((g) => g.id === Y.gid)) Y.gid = gs[0].id; const id = Y.gid, s = span(Y.gper === 'year' ? 'y' + start('year').getFullYear() : Y.gper);
    const { data: g, error } = await sb.rpc('pb_group_view', { p_group: id, p_from: s[0].toISOString(), p_to: s[1].toISOString() }); if (Y.gid !== id || !t.isConnected) return; if (error) return lost(error.message); Y.g = g;
    const tot = sum(g.members), max = Math.max(...g.members.map((m) => m.ml)), l = (h, a, f) => (a.length ? '<section class="sec"><h3>' + h + '</h3><div class="lb">' + a.map((x, i) => '<div><span class="rk">' + (i + 1) + '</span><span>' + esc(x.k) + '</span><span class="n">' + f(x) + '</span></div>').join('') + '</div></section>' : '');
    t.innerHTML = '<div class="chips">' + gs.map((x) => '<button class="chip" data-a="tgroup" data-v="' + x.id + '" aria-pressed="' + (x.id === id) + '">' + esc(x.name) + '</button>').join('') + '<button class="chip" data-a="tnew">' + ic('plus') + 'New group</button></div>' + X.M.nightsHtml(id) +
      '<div class="slab in"><p>' + esc(g.name) + '</p><span class="num">' + P(tot) + '</span><p>' + pw(tot) + ' between ' + plural(g.members.length, 'person', 'people') + (g.spend != null ? ', ' + gbp(g.spend) + ' from those sharing spend' : '') + '</p></div>' + seg('tgper', { week: 'Week', month: 'Month', year: 'Year' }, Y.gper) +
      '<div class="acts"><button class="btn gilt wide" data-a="nightg">' + ic('cal') + 'Pub tonight?</button><button class="btn" data-a="tinv">' + ic('share') + 'Invite</button><button class="btn" data-a="tround">' + ic('users') + 'Log a round</button><button class="btn" data-a="twrap" data-v="g">' + ic('gift') + 'Group round-up</button><button class="btn" data-a="tgopt">' + ic('cog') + (g.mine ? 'Manage' : 'Leave') + '</button></div>' +
      '<div class="lb">' + g.members.map((m, i) => '<div><span class="rk">' + (i + 1) + '</span><span>' + esc(m.name) + (m.me ? ' (you)' : '') + '</span><span class="n">' + P(m.ml) + '</span>' + meter(m.ml, max, m.me) + '<small>' + (m.n ? P(m.ml / weeks(m.first, s)) + ' in an average week' : 'Nothing logged') + '</small></div>').join('') + '</div>' +
      '<section class="sec" style="margin-top:18px"><h3>Who had what</h3>' + (g.feed.length ? byDay(g.feed, (d) => '<div class="dk"><b>' + esc(d.name) + ', ' + esc(name(d).charAt(0).toLowerCase() + name(d).slice(1)) + '</b><span></span><span>' + time(d.at) + (d.place ? ', ' + esc(d.place) : '') + (af(d) ? ', alcohol-free' : '') + (d.round ? ', in a round' : '') + '</span></div>') : '<p class="muted">Quiet in here. Get one in.</p>') + '</section>' + l('Group favourites', g.beers, (x) => P(x.ml)) + l('Regular haunts', g.pubs, (x) => plural(x.n, 'visit'));
  }
  async function vBoard() {
    const t = $('#ty'); if (S.off) return lost(); const s = span('y' + start('year').getFullYear()), { data, error } = await sb.rpc('pb_board', { p_from: s[0].toISOString(), p_to: s[1].toISOString() }); if (!t.isConnected) return; if (error) return lost(error.message);
    const l = (a, e) => (a.length ? '<div class="lb">' + a.map((x, i) => '<div><span class="rk">' + (i + 1) + '</span><span>' + esc(x.who || '?') + (x.me ? ' (you)' : '') + '</span><span class="n">' + P(x.ml) + '</span>' + meter(x.ml, a[0].ml, x.me) + '</div>').join('') + '</div>' : '<p class="muted">' + e + '</p>');
    t.innerHTML = '<label class="sw"><input type="checkbox" data-t="board"' + (Y.me.board ? ' checked' : '') + '><i class="tick">' + ic('check') + '</i><span>Put me on the table<small>Shows your initials and your pints for the year, nothing else</small></span></label><section class="sec"><h3>People, ' + start('year').getFullYear() + '</h3>' + l(data.people, 'Nobody has put themselves forward yet.') + '</section><section class="sec"><h3>Groups</h3>' + l(data.groups, 'Whoever runs a group can add it from Manage.') + '</section>';
  }

  /* ---------------- log, edit, rounds ---------------- */
  const local = (at) => { const d = new Date(at); return iso(d) + 'T' + time(d); };
  const placeBox = (p) => '<div><label class="f">Where? <input type="text" name="place" data-t="place" autocomplete="off" maxlength="120" placeholder="Pub name, or leave blank at home" value="' + esc(p.place || '') + '" data-id="' + (p.pub_id || '') + '"></label><div class="sug" data-s="place" hidden></div><button type="button" class="linkish" data-a="tnear">Find pubs near me</button></div>';
  const kinds = (k) => Object.keys(KIND).map((x) => '<option value="' + x + '"' + (x === k ? ' selected' : '') + '>' + KIND[x] + '</option>').join('');
  function form(d, id) {
    Y.form = id || null; const ml = d.ml || 568, odd = !SN[ml];
    show(sign(id ? 'Change it' : 'What are you having?', id ? '' : 'Only the size matters. The rest is optional') + '<form data-f="tdrink" style="margin-top:20px"><div class="sizes" data-ml="' + ml + '">' + SIZE.concat(odd ? [[ml, ml + 'ml']] : []).map((s) => '<button type="button" class="chip" data-a="tsize" data-v="' + s[0] + '" aria-pressed="' + (s[0] === ml) + '">' + s[1] + '</button>').join('') + '</div>' +
      '<div><label class="f">Which beer?<input type="text" name="beer" data-t="beer" autocomplete="off" maxlength="60" placeholder="Start typing" value="' + esc(d.beer || '') + '"></label><div class="sug" data-s="beer" hidden></div></div>' +
      '<div class="two"><label class="f">Type<select name="kind">' + kinds(d.kind || 'other') + '</select></label><label class="f">Strength %<input type="number" name="abv" inputmode="decimal" step="0.1" min="0" max="80" value="' + (d.abv == null ? '' : +d.abv) + '"></label></div><p class="small muted">Strengths fill in as a guess. The pump clip knows best.</p>' + placeBox(d) + '<div>' + picker('score', 'How was it?', d.score) + '<p class="small muted">Scores and prices show on the pub\'s page, never with your name.</p></div>' +
      '<div class="two"><label class="f">Price £<input type="number" name="price" inputmode="decimal" step="0.01" min="0" max="2000" value="' + (d.price == null ? '' : +d.price) + '"></label><label class="f">When<input type="datetime-local" name="at" required value="' + local(d.at || Date.now()) + '"></label></div><div class="err" hidden></div><button class="btn gilt block">' + (id ? 'Save changes' : 'Put it on the tally') + '</button>' + (id ? '<button type="button" class="btn bad block" data-a="tdel" data-v="' + id + '">Delete this drink</button>' : '') + '</form>');
  }
  const known = () => { const m = new Map(); mine().forEach((d) => { if (d.beer && !m.has(d.beer.toLowerCase())) m.set(d.beer.toLowerCase(), { beer: d.beer, kind: d.kind, abv: d.abv == null ? null : +d.abv }); }); BEERS.forEach((b) => { if (!m.has(b.beer.toLowerCase())) m.set(b.beer.toLowerCase(), b); }); return [...m.values()]; };
  const fold = (s) => s.toLowerCase().replace(/['’.]/g, '');
  function sugBeer(i) { const q = fold(i.value.trim()), b = i.closest('form').querySelector('[data-s=beer]'), l = q ? known().filter((x) => fold(x.beer).includes(q) && fold(x.beer) !== q).slice(0, 5) : []; b.hidden = !l.length; b.innerHTML = l.map((x) => '<button type="button" data-a="tbeer" data-v="' + esc(JSON.stringify(x)) + '">' + esc(x.beer) + (x.abv != null ? '<small>' + x.abv + '%</small>' : '') + '</button>').join(''); }
  let seq = 0, tm;
  async function sugPlace(i, o) {
    const b = i.closest('form').querySelector('[data-s=place]'), n = ++seq, q = i.value.trim(); if (!o && q.length < 2) { b.hidden = true; return; }
    let l = []; try { l = (await find(o || { p_words: fold(q).split(/\s+/).slice(0, 8), p_tags: [], p_max: 300, p_sort: 'near', p_lim: 6, p_off: 0 })).rows; } catch (e) { if (o) toast('No signal. Type the name instead'); return; }
    if (n !== seq) return; b.hidden = !l.length; if (o && !l.length) toast('No pubs within 5 miles. Grim');
    b.innerHTML = l.map((p) => '<button type="button" data-a="tplace" data-v="' + p.id + '" data-n="' + esc(p.name + (p.town ? ', ' + p.town : '')) + '">' + esc(p.name) + '<small>' + esc(p.town || '') + '</small></button>').join('');
  }
  const readPlace = (f) => ({ place: f.place.value.trim() || null, pub_id: +f.place.dataset.id || null }), num = (v) => (v === '' ? null : +v), when = (v) => { const d = new Date(v); if (isNaN(d)) throw new Error('Pick a date and time.'); if (d > Date.now() + 6e5) throw new Error('That\'s in the future. Steady on.'); return d.toISOString(); };
  async function inviteSheet() {
    const g = Y.g, u = URL_ + '?g=' + g.code; if (!window.qrcode) await new Promise((r) => { const s = document.createElement('script'); s.src = 'vendor/qrcode.js'; s.onload = s.onerror = r; document.head.append(s); });
    let q = ''; if (window.qrcode) { const c = window.qrcode(0, 'M'); c.addData(u); c.make(); q = '<div class="qr">' + c.createSvgTag({ scalable: true, margin: 0 }) + '</div>'; }
    show(sign('Get them in', esc(g.name)) + q + '<p style="text-align:center">They scan this or open the link. Anyone new to the app needs letting in by Anthony first.</p><div class="acts"><button class="btn gilt wide" data-a="tshare" data-v="' + esc(u) + '">' + ic('share') + 'Share the link</button></div>');
  }
  function roundForm() {
    const last = mine()[0] || {}, here = last.at && Date.now() - new Date(last.at) < 6 * HR ? last : {};
    show(sign('Whose round?', 'Everyone else says yes before theirs counts') + '<form data-f="tround" style="margin-top:20px"><datalist id="bl">' + known().map((b) => '<option value="' + esc(b.beer) + '">').join('') + '</datalist>' +
      Y.g.members.map((m) => '<div class="mem" data-u="' + m.id + '"><label class="sw" style="min-height:44px"><input type="checkbox"' + (m.me ? ' checked' : '') + '><i class="tick">' + ic('check') + '</i><span>' + esc(m.name) + (m.me ? ' (you)' : '') + '</span></label><div class="two"><select aria-label="Size for ' + esc(m.name) + '">' + SIZE.map((s) => '<option value="' + s[0] + '"' + (s[0] === 568 ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select><input type="text" list="bl" maxlength="60" placeholder="Beer" aria-label="Beer for ' + esc(m.name) + '"></div></div>').join('') + placeBox(here) +
      '<label class="f">What did the round cost? £<input type="number" name="price" inputmode="decimal" step="0.01" min="0" max="2000"></label><p class="small muted">The cost goes against your spend, as long as you had one too.</p><div class="err" hidden></div><button class="btn gilt block">Log the round</button></form>');
  }
  function settings() {
    const m = Y.me, sw = (k, t, s) => '<label class="sw"><input type="checkbox" name="' + k + '"' + (m[k] ? ' checked' : '') + '><i class="tick">' + ic('check') + '</i><span>' + t + '<small>' + s + '</small></span></label>';
    show(sign('Your tally', 'Your drinks, your business') + '<form data-f="tset" style="margin-top:20px"><label class="f">Name your groups see<input type="text" name="name" required maxlength="40" value="' + esc(m.name) + '"></label>' + sw('share_recent', 'Show my drinks to my groups', 'Off means they only see your totals') + sw('share_spend', 'Count my spend in group totals', 'Added to the combined figure, never shown as yours') + sw('board', 'Put me on the table', 'Initials and pints only') + '<div class="err" hidden></div><button class="btn gilt block">Save</button><p class="small muted">Nobody using the app can open your drinks list, Anthony included. It sits in the Dunnworks database, which he looks after. No adverts, nothing sold.</p><button type="button" class="btn bad block" data-a="twipe">Delete all my drinks</button></form>');
  }
  function groupOpts() {
    const g = Y.g; if (!g.mine) return A.tleave();
    show(sign('Manage group', esc(g.name)) + '<form data-f="tgset" style="margin-top:20px"><label class="f">Group name<input type="text" name="name" required maxlength="40" value="' + esc(g.name) + '"></label><label class="sw"><input type="checkbox" name="board"' + (g.board ? ' checked' : '') + '><i class="tick">' + ic('check') + '</i><span>Put the group on the table<small>Everyone in the app sees its name and total</small></span></label><div class="err" hidden></div><button class="btn gilt block">Save</button></form>' +
      (g.members.length > 1 ? '<section class="sec" style="margin-top:18px"><h3>People</h3>' + g.members.filter((m) => !m.me).map((m) => '<div class="person"><b>' + esc(m.name) + '</b><button class="btn bad" data-a="tkick" data-v="' + m.id + '">Remove</button></div>').join('') + '</section>' : '') + '<div class="acts"><button class="btn" data-a="trelink">New invite link</button><button class="btn bad" data-a="tleave">Delete group</button></div>');
  }

  /* ---------------- round-up picture ---------------- */
  async function wrap(kind, year, spend) {
    const now = start('year').getFullYear(), base = mine(), ys = [now, now - 1]; year = year || (kind !== 'g' && new Date().getMonth() === 0 && inside(base, span('y' + (now - 1))).length ? now - 1 : now); const s = span('y' + year); let d;
    if (kind === 'g') { const { data: g, error } = await sb.rpc('pb_group_view', { p_group: Y.gid, p_from: s[0].toISOString(), p_to: s[1].toISOString() }); if (error) return toast(error.message); const m = sum(g.members), f = g.members.map((x) => x.first).filter(Boolean).sort()[0]; d = { who: g.name, ml: m, avg: f ? m / weeks(f, s) : 0, beer: g.beers[0] && g.beers[0].k, pub: g.pubs[0] && g.pubs[0].k, spend: g.spend, rows: g.members.filter((x) => x.ml).slice(0, 5) }; }
    else { const l = inside(base, s), p = l.filter((x) => x.price != null), m = Array(12).fill(0); l.forEach((x) => { m[+dayKey(x.at).slice(5, 7) - 1] += x.ml; }); d = { who: Y.me.name, ml: sum(l), avg: l.length ? sum(l) / weeks(l[l.length - 1].at, s) : 0, beer: (top(l, 'beer')[0] || {}).k, pub: (top(l, 'place', 1)[0] || {}).k, spend: p.length ? p.reduce((a, x) => a + +x.price, 0) : null, m, dry: [...Y.dry].filter((k) => k.startsWith(year + '-')).length }; }
    await Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('600 30px Onest')]).catch(() => {});
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'), H = (z) => { x.font = z + 'px "Lilita One"'; }, B = (z) => { x.font = '600 ' + z + 'px Onest, sans-serif'; }, W = '#fff', R = '#ff4b2b';
    const fit = (t, w, z, f) => { f(z); while (x.measureText(t).width > w && z > 26) f(--z); if (x.measureText(t).width > w) { while (x.measureText(t + '…').width > w) t = t.slice(0, -1); t += '…'; } return t; };
    x.fillStyle = '#2a35c9'; x.fillRect(0, 0, 1080, 1350); x.lineCap = 'round'; x.strokeStyle = R; x.lineWidth = 46; x.beginPath(); x.arc(880, 330, 300, -1.45, 4.3); x.stroke(); x.lineWidth = 34; x.beginPath(); x.arc(880, 330, 300, 4.42, 4.5); x.stroke();
    x.fillStyle = W; x.fillText(fit(d.who, 900, 64, H), 72, 130); B(36); x.fillText(year === now ? year + ' so far' : 'The whole of ' + year, 72, 186);
    H(330); const big = fit(P(d.ml), 900, 330, H); x.fillText(big, 60, 500); B(48); x.fillText(pw(d.ml), 74, 570);
    if (d.m) { const mx = Math.max(1, ...d.m); d.m.forEach((v, i) => { const h = Math.max(6, v / mx * 230), px = 72 + i * 78.7; x.fillStyle = v ? W : '#6f78e8'; x.beginPath(); x.roundRect(px, 870 - h, 62, h, 10); x.fill(); x.fillStyle = W; B(26); x.textAlign = 'center'; x.fillText('JFMAMJJASOND'[i], px + 31, 912); x.textAlign = 'left'; }); }
    else { const mx = d.rows[0] ? d.rows[0].ml : 1; d.rows.forEach((r, i) => { const y = 640 + i * 60; x.fillStyle = W; x.fillText(fit(r.name, 260, 34, B), 72, y + 32); x.beginPath(); x.roundRect(350, y, Math.max(16, r.ml / mx * 520), 42, 12); x.fill(); B(34); x.fillText(P(r.ml), 370 + Math.max(16, r.ml / mx * 520), y + 32); }); }
    const facts = [['Average week', P(d.avg) + ' ' + pw(d.avg)], ['Favourite', d.beer], ['Second home', d.pub], d.dry ? ['Dry days', '' + d.dry] : null, spend && d.spend != null ? ['Damage', gbp(d.spend)] : null].filter((f) => f && f[1]);
    facts.forEach((f, i) => { const y = 1000 + i * 62; x.fillStyle = '#d3d9ff'; B(34); x.fillText(f[0], 72, y); x.fillStyle = W; x.fillText(fit(f[1], 640, 44, H), 350, y); });
    x.fillStyle = W; B(28); x.textAlign = 'right'; x.fillText(NAME, 1008, 1310);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png')); if (Y.img) URL.revokeObjectURL(Y.img); Y.img = URL.createObjectURL(blob); Y.file = new File([blob], 'round-up-' + year + '.png', { type: 'image/png' }); Y.wr = { kind, year, spend };
    show('<img class="shot" style="margin-top:18px" src="' + Y.img + '" alt="' + esc(d.who + ', ' + year + ': ' + P(d.ml) + ' ' + pw(d.ml)) + '"><div class="seg">' + ys.map((y) => '<button data-a="twyear" data-v="' + y + '" aria-pressed="' + (y === year) + '">' + y + '</button>').join('') + '</div>' + (d.spend != null ? '<label class="sw"><input type="checkbox" data-t="wspend"' + (spend ? ' checked' : '') + '><i class="tick">' + ic('check') + '</i><span>Include the spend<small>Off unless you\'re feeling brave</small></span></label>' : '') + '<button class="btn gilt block" data-a="twshare">' + ic('share') + 'Share the picture</button>');
  }

  /* ---------------- actions ---------------- */
  const need = () => { if (S.off) { toast('That needs signal'); return true; } }, refresh = async () => { const r = await sb.rpc('pb_tally_me'); if (!r.error) { Y.me = r.data; keep(); } };
  const rpc = async (f, a) => { const r = await sb.rpc(f, a); if (r.error) throw r.error; return r.data; }, guard = (f) => async (v, b) => { if (need()) return; try { await f(v, b); } catch (e) { toast(e.message); } };
  Object.assign(A, {
    tseg: (v) => { Y.seg = v; S.dd = null; render(); scrollTo(0, 0); }, tretry: () => (S.off ? enterAgain() : render()), tmore: () => { Y.more = (Y.more || 15) + 30; render(); },
    tlog: (v) => { const p = v && S.by[v]; const l = mine()[0], near = !p && l && Date.now() - new Date(l.at) < 6 * HR ? l : {}; form(p ? { pub_id: p.id, place: p.name + (p.town ? ', ' + p.town : '') } : { pub_id: near.pub_id, place: near.place }); },
    tagain: () => { if (Date.now() - (Y.last || 0) < 800) return; Y.last = Date.now(); const l = mine()[0], h = Date.now() - new Date(l.at) < 6 * HR, id = add({ at: new Date().toISOString(), ml: l.ml, kind: l.kind, beer: l.beer, abv: l.abv, pub_id: h ? l.pub_id : null, place: h ? l.place : null, price: h && !l.round_id ? l.price : null }); render(); toast(name(l) + ' added', ['tundo', id, 'Undo']); },
    tundo: (v) => { $('#toast').hidden = true; kill(v); }, tedit: (v) => { const d = Y.drinks.find((x) => x.id === v); if (d.wait && busy) return toast('Just sending that one'); form(d, v); }, tdel: (v) => { if (confirm('Delete this drink?')) { hide(); kill(v); } },
    tsize: (v, b) => { b.parentNode.dataset.ml = v; [...b.parentNode.children].forEach((c) => c.setAttribute('aria-pressed', c === b)); },
    tbeer: (v, b) => { const x = JSON.parse(v), f = b.closest('form'); f.beer.value = x.beer; f.kind.value = x.kind; f.abv.value = x.abv == null ? '' : x.abv; b.parentNode.hidden = true; }, tplace: (v, b) => { const i = b.closest('form').place; i.value = b.dataset.n.slice(0, 120); i.dataset.id = v; b.parentNode.hidden = true; },
    tnear: (_, b) => { const i = b.closest('form').place; if (need()) return; if (!navigator.geolocation) return toast('Your browser won\'t share a location'); toast('Looking around'); navigator.geolocation.getCurrentPosition((g) => sugPlace(i, { p_lat: g.coords.latitude, p_lon: g.coords.longitude, p_words: [], p_tags: [], p_max: 5, p_sort: 'near', p_lim: 6, p_off: 0 }), () => toast('Location is off. Type the name instead'), { timeout: 10000 }); },
    tdry: guard(async (v) => { const on = Y.dry.has(v), r = on ? await sb.from('pb_dry').delete().eq('day', v) : await sb.from('pb_dry').insert({ day: v }); if (r.error) throw r.error; Y.dry[on ? 'delete' : 'add'](v); keep(); render(); toast(on ? 'Unmarked' : 'Dry day marked. Good on you'); }),
    tyes: guard(async (v) => { const r = await sb.from('pb_drinks').update({ status: 'ok' }).eq('id', v); if (r.error) throw r.error; const d = Y.drinks.find((x) => x.id === v); d.status = 'ok'; keep(); been(d.pub_id); render(); toast('On the tally'); }), tno: guard(async (v) => { const r = await sb.from('pb_drinks').delete().eq('id', v); if (r.error) throw r.error; Y.drinks = Y.drinks.filter((x) => x.id !== v); keep(); render(); toast('Struck off'); }),
    tgroup: (v) => { Y.gid = v; render(); }, tgper: (v) => { Y.gper = v; render(); }, tinv: guard(inviteSheet), tround: () => { if (!need()) roundForm(); }, tset: settings, tgopt: groupOpts,
    tnew: () => { if (!need()) show(sign('New group', 'Name it something you can say to a landlord') + '<form data-f="tgroup" style="margin-top:20px"><label class="f">Group name<input type="text" name="name" required maxlength="40"></label><div class="err" hidden></div><button class="btn gilt block">Start the group</button></form>'); },
    tshare: async (v) => { const t = 'Join my group and we\'ll see who\'s had what: '; if (navigator.share) { try { await navigator.share({ title: NAME, text: t, url: v }); } catch (e) {} return; } try { await navigator.clipboard.writeText(t + v); toast('Link copied'); } catch (e) { toast(v); } },
    trelink: guard(async () => { if (!confirm('Make a new link? The old one stops working.')) return; await rpc('pb_group_set', { p_group: Y.g.id, p_name: Y.g.name, p_board: Y.g.board, p_relink: true }); hide(); render(); toast('Old link binned'); }),
    tkick: guard(async (v) => { if (!confirm('Remove them from the group?')) return; await rpc('pb_group_out', { p_group: Y.g.id, p_user: v }); hide(); render(); toast('Removed. Make a new link if they shouldn\'t come back'); }),
    tleave: guard(async () => { if (!confirm(Y.g.mine ? 'Delete ' + Y.g.name + ' for everyone? Nobody loses their own drinks.' : 'Leave ' + Y.g.name + '?')) return; await rpc('pb_group_out', { p_group: Y.g.id }); await refresh(); hide(); render(); toast(Y.g.mine ? 'Group deleted' : 'You\'ve left'); }),
    twipe: guard(async () => { if (!confirm('Delete every drink and dry day you\'ve logged? This can\'t be undone.')) return; const r = await sb.from('pb_drinks').delete().eq('user_id', S.user.id), e = r.error || (await sb.from('pb_dry').delete().eq('user_id', S.user.id)).error; if (e) throw e; Y.drinks = []; Y.q = []; Y.dry.clear(); keep(); hide(); render(); toast('Clean slate'); }),
    twrap: (v) => { if (v === 'g' && need()) return; wrap(v); }, twyear: (v) => wrap(Y.wr.kind, +v, Y.wr.spend), twshare: async () => { if (navigator.canShare && navigator.canShare({ files: [Y.file] })) { try { await navigator.share({ files: [Y.file] }); } catch (e) {} return; } const a = document.createElement('a'); a.href = Y.img; a.download = Y.file.name; a.click(); toast('Picture saved'); }
  });
  async function kill(id) {
    const d = Y.drinks.find((x) => x.id === id); if (!d) return; for (let i = 0; busy && i < 40; i++) await new Promise((r) => setTimeout(r, 100));
    if (d.wait) Y.q = Y.q.filter((q) => q.row.id !== id); else { if (need()) return; const r = await sb.from('pb_drinks').delete().eq('id', id); if (r.error) return toast('Not deleted: ' + r.error.message); }
    Y.drinks = Y.drinks.filter((x) => x.id !== id); keep(); render(); toast('Gone');
  }
  Object.assign(F, {
    tdrink: async (f) => {
      const r = Object.assign({ ml: +f.querySelector('.sizes').dataset.ml, beer: f.beer.value.trim() || null, kind: f.kind.value, abv: num(f.abv.value), price: num(f.price.value), at: when(f.at.value), score: +f.querySelector('.pick').dataset.n || null }, readPlace(f)), id = Y.form;
      if (id) { const d = Y.drinks.find((x) => x.id === id); if (d.wait) { const q = Y.q.find((x) => x.row.id === id); if (q) Object.assign(q.row, r); } else { if (S.off) throw new Error('Changing a sent drink needs signal.'); const x = await sb.from('pb_drinks').update(r).eq('id', id); if (x.error) throw x.error; } Object.assign(d, r); sortD(); keep(); flush(); }
      else { if (Y.dry.has(dayKey(r.at)) && !(r.abv != null && r.abv <= .5) && !S.off) { const k = dayKey(r.at), x = await sb.from('pb_dry').delete().eq('day', k); if (!x.error) Y.dry.delete(k); } add(r); }
      been(r.pub_id); hide(); S.tab = 'tally'; Y.seg = 'me'; render(); scrollTo(0, 0); X.M.check(); toast(id ? 'Changed' : name(r) + ' on the tally');
    },
    tgroup: async (f) => { Y.gid = await rpc('pb_group_new', { p_name: f.name.value.trim() }); await refresh(); hide(); render(); toast('Group started. Invite someone'); },
    tgset: async (f) => { await rpc('pb_group_set', { p_group: Y.g.id, p_name: f.name.value.trim(), p_board: f.board.checked }); await refresh(); hide(); render(); toast('Saved'); },
    tset: async (f) => { const x = { name: f.name.value.trim(), share_recent: f.share_recent.checked, share_spend: f.share_spend.checked, board: f.board.checked }, r = await sb.from('pb_tallies').update(x).eq('user_id', S.user.id); if (r.error) throw r.error; Object.assign(Y.me, x); keep(); hide(); render(); toast('Saved'); },
    tround: async (f) => {
      const bs = known(), l = [...f.querySelectorAll('.mem')].filter((m) => m.querySelector('[type=checkbox]').checked).map((m) => { const b = m.querySelector('[type=text]').value.trim(), k = bs.find((x) => fold(x.beer) === fold(b)) || {}; return { user_id: m.dataset.u, ml: +m.querySelector('select').value, beer: b || null, kind: k.kind || 'other', abv: k.abv == null ? null : k.abv }; });
      if (!l.length) throw new Error('Tick whoever\'s having one.'); f.dataset.id = f.dataset.id || crypto.randomUUID(); const p = readPlace(f);
      await rpc('pb_round', { p_id: f.dataset.id, p_group: Y.g.id, p_at: new Date().toISOString(), p_pub: p.pub_id, p_place: p.place, p_price: num(f.price.value), p_drinks: l }); await Y.load(); if (l.some((x) => x.user_id === S.user.id)) been(p.pub_id); hide(); render(); toast('Round logged. They\'ll need to say yes');
    }
  });
  document.addEventListener('input', (e) => { const t = e.target.dataset && e.target.dataset.t; if (t === 'beer') sugBeer(e.target); if (t === 'place') { e.target.dataset.id = ''; clearTimeout(tm); tm = setTimeout(() => sugPlace(e.target), 220); } });
  document.addEventListener('change', async (e) => {
    const t = e.target.dataset && e.target.dataset.t; if (t === 'wspend') wrap(Y.wr.kind, Y.wr.year, e.target.checked);
    if (t === 'board') { const on = e.target.checked, r = await sb.from('pb_tallies').update({ board: on }).eq('user_id', S.user.id); if (r.error) toast(r.error.message); else { Y.me.board = on; keep(); } render(); }
  });
  Y.pick = (d, i) => { if (d === 'sper') Y.per = i.value; else if (d === 'spub') Y.pub = i.value === '-' ? '' : top(mine(), 'place', 1)[+i.value.slice(1)].k; else if (d === 'stype') S.stype[i.checked ? 'add' : 'delete'](i.value); else return false; if (d !== 'stype') S.dd = null; render(); return true; };

  /* group links: kept until they're signed in and let in */
  const code = new URLSearchParams(location.search).get('g'); if (code && /^[0-9a-f]{12}$/.test(code)) { set('pb-g', code); history.replaceState(null, '', location.pathname + location.hash); }
  Y.join = async () => {
    const c = get('pb-g'); if (!c || S.off) return; set('pb-g', null); if (!confirm('Join this group? Everyone in it will see your totals, and your drinks unless you turn that off in Tally settings.')) return;
    try { Y.gid = await rpc('pb_group_join', { p_code: c }); await refresh(); S.tab = 'tally'; Y.seg = 'groups'; render(); toast('You\'re in the group'); } catch (e) { toast(e.message); }
  };
  Object.assign(Y, { placeBox, readPlace, local });
  return Y;
};
