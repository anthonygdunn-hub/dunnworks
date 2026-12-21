/* Dunn Hub — Scores. Fixtures, results, tables and favourite teams, from football-data.org
 * through the fam-scores edge function (which holds the key and caches everything).
 * No club crests (they're trademarks): teams show as coloured badges in club colours.
 * Lives under More → Scores. Needs window.HUB (exposed by app.js). Plain JS, no build step.
 */
(function () {
  'use strict';
  const H = () => window.HUB;
  const FN = 'fam-scores';
  const COMPS = [
    ['PL', 'Premier League'], ['ELC', 'Championship'], ['CL', 'Champions League'], ['PD', 'La Liga'],
    ['BL1', 'Bundesliga'], ['SA', 'Serie A'], ['FL1', 'Ligue 1'], ['DED', 'Eredivisie'],
    ['PPL', 'Primeira Liga'], ['BSA', 'Brasileirão'], ['EC', 'Euros'], ['WC', 'World Cup']
  ];
  const COMP_ORDER = COMPS.map((c) => c[0]);
  // club colours [main, text]; anything else gets a colour from its name
  const COL = {
    57: ['#ef0107', '#fff'], 61: ['#034694', '#fff'], 64: ['#c8102e', '#fff'], 65: ['#6cabdd', '#1c2c5b'],
    66: ['#da291c', '#fbe122'], 73: ['#132257', '#fff'], 67: ['#241f20', '#fff'], 58: ['#670e36', '#95bfe5'],
    563: ['#7a263a', '#1bb1e7'], 354: ['#1b458f', '#c4122e'], 397: ['#0057b8', '#fff'], 62: ['#003399', '#fff'],
    351: ['#dd0000', '#fff'], 76: ['#fdb913', '#231f20'], 63: ['#000', '#fff'], 402: ['#e30613', '#fff'],
    1044: ['#da291c', '#000'], 341: ['#1d428a', '#fff'], 349: ['#0053a0', '#fff'], 338: ['#003090', '#fdbe11'],
    86: ['#fff', '#00529f'], 81: ['#a50044', '#004d98'], 78: ['#cb3524', '#fff'], 5: ['#dc052d', '#fff'],
    4: ['#fde100', '#000'], 108: ['#010e80', '#fff'], 109: ['#000', '#fff'], 98: ['#fb090b', '#000'], 524: ['#004170', '#da291c']
  };
  const LIVE = new Set(['IN_PLAY', 'PAUSED', 'LIVE']);
  const DONE = new Set(['FINISHED', 'AWARDED']);
  const OFF = new Set(['POSTPONED', 'SUSPENDED', 'CANCELLED']);

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const dayWord = (d) => { const t = iso(new Date()); const s = iso(d); return s === t ? 'Today' : s === iso(addDays(new Date(), 1)) ? 'Tomorrow' : s === iso(addDays(new Date(), -1)) ? 'Yesterday' : DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]; };

  function loadFavs() {
    try { const f = JSON.parse(lsGet('fam-scores-favs') || 'null'); if (Array.isArray(f)) return f; } catch (e) { /* bad json */ }
    return [{ id: 57, name: 'Arsenal', tla: 'ARS' }];
  }
  const Z = {
    seg: lsGet('fam-scores-seg') || 'mine', day: 0, comp: lsGet('fam-scores-comp') || 'PL',
    favs: loadFavs(), data: {}, busy: {}, tried: {}, err: null, noKey: false, prev: {}, flash: new Set(), timer: null
  };
  const saveFavs = () => lsSet('fam-scores-favs', JSON.stringify(Z.favs));
  const onScreen = () => { const S = H() && H().S; return S && S.tab === 'home' && S.sub === 'scores'; };
  const redraw = () => { if (onScreen()) H().render(); };

  async function get(key, body, force) {
    // don't ask again within 30s of the last try (good or bad), or every redraw would refetch
    if (Z.busy[key] || (!force && Date.now() - (Z.tried[key] || 0) < 30000)) return Z.data[key];
    Z.busy[key] = true; Z.tried[key] = Date.now();
    try {
      const { data, error } = await H().sb.functions.invoke(FN, { body });
      if (error) throw new Error(error.context && error.context.status === 403 ? 'Not on the family list' : error.message);
      if (data && data.error === 'no_key') { Z.noKey = true; return null; }
      if (data && data.error) throw new Error(data.error);
      Z.noKey = false; Z.err = null;
      data._at = Date.now();
      noteGoals(data);
      Z.data[key] = data;
      return data;
    } catch (e) { Z.err = e.message || 'Couldn\'t load scores'; return null; }
    finally { Z.busy[key] = false; redraw(); }
  }
  // flash a score that changed since last look
  function noteGoals(d) {
    (d.matches || []).forEach((m) => {
      const s = (m.score.fullTime.home ?? '') + '-' + (m.score.fullTime.away ?? '');
      if (Z.prev[m.id] !== undefined && Z.prev[m.id] !== s) { Z.flash.add(m.id); setTimeout(() => { Z.flash.delete(m.id); }, 2600); }
      Z.prev[m.id] = s;
    });
  }

  function need() {
    if (Z.seg === 'mine') Z.favs.forEach((t) => get('team:' + t.id, { kind: 'team', team: t.id }));
    else if (Z.seg === 'day') { const d = iso(addDays(new Date(), Z.day)); get('day:' + d, { kind: 'day', date: d }); }
    else get('table:' + Z.comp, { kind: 'table', comp: Z.comp });
  }
  // keep it fresh while the screen is open: every minute if anything's live, else every 5
  function tick() {
    clearTimeout(Z.timer);
    if (!onScreen() || document.hidden) return;
    const anyLive = Object.values(Z.data).some((d) => (d.matches || []).some((m) => LIVE.has(m.status)));
    Z.timer = setTimeout(() => { if (onScreen()) { Z.tried = {}; need(); } tick(); }, anyLive ? 60000 : 300000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && onScreen()) { need(); tick(); } });

  // ------------------------------------------------------------------ bits
  function hue(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
  function badge(t) {
    const c = COL[t.id] || ['hsl(' + hue(t.name) + ' 55% 42%)', '#fff'];
    const tla = esc((t.tla || t.shortName || t.name || '?').slice(0, 3).toUpperCase());
    return `<span class="sc-badge" style="background:${c[0]};color:${c[1]}">${tla}</span>`;
  }
  const nm = (t) => esc(t.shortName || t.name || 'TBC');
  const isFav = (id) => Z.favs.some((f) => f.id === id);
  function status(m) {
    const d = new Date(m.utcDate);
    if (LIVE.has(m.status)) return `<span class="sc-live"><i></i>${m.status === 'PAUSED' ? 'HT' : m.minute ? esc(m.minute) + '′' : 'Live'}</span>`;
    if (DONE.has(m.status)) return '<span class="sc-ft">FT</span>';
    if (OFF.has(m.status)) return `<span class="sc-ft">${m.status === 'POSTPONED' ? 'PP' : 'Off'}</span>`;
    return `<span class="sc-ko">${hm(d)}</span>`;
  }
  function row(m, i, showDay) {
    const live = LIVE.has(m.status), played = live || DONE.has(m.status);
    const h = m.score.fullTime.home, a = m.score.fullTime.away;
    const win = DONE.has(m.status) && h != null ? (h > a ? 'h' : a > h ? 'a' : '') : '';
    return `<div class="sc-row${live ? ' is-live' : ''}${Z.flash.has(m.id) ? ' goal' : ''}" style="--i:${i}">
      <div class="sc-st">${showDay && !played ? `<small>${esc(dayWord(new Date(m.utcDate)))}</small>` : ''}${status(m)}</div>
      <div class="sc-teams">
        <div class="sc-t${win === 'h' ? ' w' : ''}${isFav(m.homeTeam.id) ? ' fav' : ''}">${badge(m.homeTeam)}<span>${nm(m.homeTeam)}</span></div>
        <div class="sc-t${win === 'a' ? ' w' : ''}${isFav(m.awayTeam.id) ? ' fav' : ''}">${badge(m.awayTeam)}<span>${nm(m.awayTeam)}</span></div>
      </div>
      <div class="sc-score">${played ? `<b>${h ?? 0}</b><b>${a ?? 0}</b>` : ''}</div>
    </div>`;
  }
  const spinner = () => '<div class="sc-load"><span></span><span></span><span></span></div>';
  function msg() {
    if (Z.noKey) return `<div class="card sc-note"><b>⚽ Nearly there</b><p>The football data key isn't set up yet. Once it's added in Supabase, scores appear here.</p></div>`;
    if (Z.err) return `<div class="card sc-note bad"><b>Couldn't load scores</b><p>${esc(Z.err)}</p><button class="btn" data-sc="retry">Try again</button></div>`;
    return '';
  }

  // ------------------------------------------------------------------ views
  function vMine() {
    if (!Z.favs.length) return `<div class="card sc-empty"><p>No favourite teams yet.</p><button class="btn" data-sc="add">＋ Add a team</button></div>`;
    return Z.favs.map((t, ti) => {
      const d = Z.data['team:' + t.id];
      let inner = spinner();
      if (d) {
        const ms = (d.matches || []).slice().sort((x, y) => new Date(x.utcDate) - new Date(y.utcDate));
        const live = ms.filter((m) => LIVE.has(m.status));
        const past = ms.filter((m) => DONE.has(m.status)).slice(-3).reverse();
        const next = ms.filter((m) => !LIVE.has(m.status) && !DONE.has(m.status) && !OFF.has(m.status)).slice(0, 3);
        const form = past.map((m) => { const home = m.homeTeam.id === t.id; const f = m.score.fullTime; const us = home ? f.home : f.away, them = home ? f.away : f.home; return us > them ? 'W' : us < them ? 'L' : 'D'; }).reverse();
        inner = (live.length ? `<div class="sc-sub">Live now</div>${live.map((m, i) => row(m, i)).join('')}` : '') +
          (next.length ? `<div class="sc-sub">Next up</div>${next.map((m, i) => row(m, i, true)).join('')}` : '<p class="sc-muted">No fixtures in the next couple of months.</p>') +
          (past.length ? `<div class="sc-sub">Recent ${form.map((f) => `<span class="sc-form ${f}">${f}</span>`).join('')}</div>${past.map((m, i) => row(m, i + 3)).join('')}` : '');
      }
      return `<div class="card sc-team" style="--i:${ti}"><div class="card-h"><h2>${badge(t)} ${esc(t.name)}</h2><button class="sc-x" data-sc="unfav" data-id="${t.id}" aria-label="Remove ${esc(t.name)}">✕</button></div>${inner}</div>`;
    }).join('') + `<button class="sc-add" data-sc="add">＋ Add a team</button>`;
  }
  function vDay() {
    const strip = [];
    for (let i = -3; i <= 7; i++) { const d = addDays(new Date(), i); strip.push(`<button data-sc="day" data-n="${i}" aria-pressed="${Z.day === i}"><small>${i === 0 ? 'Today' : DAYS[d.getDay()]}</small><b>${d.getDate()}</b></button>`); }
    const key = 'day:' + iso(addDays(new Date(), Z.day)), d = Z.data[key];
    let body = spinner();
    if (d) {
      const groups = {};
      (d.matches || []).filter((m) => iso(new Date(m.utcDate)) === iso(addDays(new Date(), Z.day)))
        .forEach((m) => { (groups[m.competition.code] = groups[m.competition.code] || { name: m.competition.name, ms: [] }).ms.push(m); });
      const codes = Object.keys(groups).sort((a, b) => COMP_ORDER.indexOf(a) - COMP_ORDER.indexOf(b));
      body = codes.length ? codes.map((c, gi) => {
        const ms = groups[c].ms.sort((x, y) => (isFav(y.homeTeam.id) || isFav(y.awayTeam.id)) - (isFav(x.homeTeam.id) || isFav(x.awayTeam.id)) || new Date(x.utcDate) - new Date(y.utcDate));
        return `<div class="card sc-comp" style="--i:${gi}"><div class="card-h"><h2>${esc(groups[c].name)}</h2><small class="sc-muted">${ms.length}</small></div>${ms.map((m, i) => row(m, i)).join('')}</div>`;
      }).join('') : `<div class="card sc-empty"><p>No games on ${esc(dayWord(addDays(new Date(), Z.day)).toLowerCase())} in the free competitions.</p></div>`;
    }
    return `<div class="sc-strip">${strip.join('')}</div>${body}`;
  }
  function vTable() {
    const chips = COMPS.filter((c) => !['EC', 'WC'].includes(c[0])).map(([c, n]) => `<button data-sc="comp" data-c="${c}" aria-pressed="${Z.comp === c}">${esc(n)}</button>`).join('');
    const d = Z.data['table:' + Z.comp];
    let body = spinner();
    if (d) {
      const tabs = (d.standings || []).filter((s) => s.type === 'TOTAL');
      body = tabs.length ? tabs.map((s, si) => `<div class="card sc-table" style="--i:${si}">${s.group ? `<div class="card-h"><h2>${esc(s.group.replace(/_/g, ' ').replace(/\bGROUP\b/, 'Group'))}</h2></div>` : ''}
        <table><thead><tr><th>#</th><th class="l">Team</th><th>P</th><th>GD</th><th>Pts</th></tr></thead><tbody>
        ${s.table.map((r, i) => `<tr class="${isFav(r.team.id) ? 'fav' : ''}" style="--i:${i}"><td>${r.position}</td><td class="l"><span class="sc-tt">${badge(r.team)}${nm(r.team)}</span></td><td>${r.playedGames}</td><td>${r.goalDifference > 0 ? '+' : ''}${r.goalDifference}</td><td><b>${r.points}</b></td></tr>`).join('')}
        </tbody></table></div>`).join('') : `<div class="card sc-empty"><p>No table for this one right now.</p></div>`;
    }
    return `<div class="sc-chips">${chips}</div>${body}`;
  }
  function view() {
    setTimeout(() => { need(); tick(); }, 0);
    const seg = [['mine', 'My teams'], ['day', 'Fixtures'], ['table', 'Tables']].map(([k, l]) => `<button data-sc="seg" data-s="${k}" aria-pressed="${Z.seg === k}">${l}</button>`).join('');
    return H().header('Scores', 'Free plan · scores can run a few minutes behind') +
      `<div class="sc">${msg()}<div class="seg">${seg}</div>${Z.noKey ? '' : Z.seg === 'mine' ? vMine() : Z.seg === 'day' ? vDay() : vTable()}</div>`;
  }

  // ------------------------------------------------------------------ add a team sheet
  async function addSheet(comp) {
    comp = comp || Z.comp;
    const pick = COMPS.filter((c) => !['EC', 'WC'].includes(c[0])).map(([c, n]) => `<option value="${c}" ${c === comp ? 'selected' : ''}>${esc(n)}</option>`).join('');
    H().openSheet(`<h2>Add a team</h2><label class="sc-lbl">Competition<select data-sc-comp>${pick}</select></label><div class="sc-pick">${spinner()}</div>`);
    const d = await get('teams:' + comp, { kind: 'teams', comp });
    const box = document.querySelector('.sc-pick');
    if (!box) return;
    box.innerHTML = d ? (d.teams || []).slice().sort((a, b) => a.name.localeCompare(b.name)).map((t) => `<button class="sc-pt${isFav(t.id) ? ' on' : ''}" data-sc="fav" data-id="${t.id}" data-name="${esc(t.name)}" data-tla="${esc(t.tla || '')}">${badge(t)}<span>${esc(t.name)}</span>${isFav(t.id) ? '<em>✓</em>' : ''}</button>`).join('') : `<p class="sc-muted">${esc(Z.err || 'Couldn\'t load teams')}</p>`;
  }
  document.addEventListener('change', (ev) => { if (ev.target.matches('[data-sc-comp]')) addSheet(ev.target.value); });

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-sc]');
    if (!b) return;
    const a = b.dataset.sc;
    if (a === 'seg') { Z.seg = b.dataset.s; lsSet('fam-scores-seg', Z.seg); redraw(); }
    else if (a === 'day') { Z.day = Number(b.dataset.n); redraw(); }
    else if (a === 'comp') { Z.comp = b.dataset.c; lsSet('fam-scores-comp', Z.comp); redraw(); }
    else if (a === 'retry') { Z.err = null; Z.tried = {}; redraw(); }
    else if (a === 'add') addSheet();
    else if (a === 'unfav') { const id = Number(b.dataset.id); Z.favs = Z.favs.filter((f) => f.id !== id); saveFavs(); redraw(); }
    else if (a === 'fav') {
      const id = Number(b.dataset.id);
      if (isFav(id)) Z.favs = Z.favs.filter((f) => f.id !== id);
      else Z.favs.push({ id, name: b.dataset.name, tla: b.dataset.tla });
      saveFavs(); H().closeSheet(); H().toast(isFav(id) ? b.dataset.name + ' added' : b.dataset.name + ' removed');
      Z.seg = 'mine'; lsSet('fam-scores-seg', 'mine'); redraw();
    }
  });

  window.SCORES = {
    view,
    tile: () => { const d = Z.favs[0] && Z.data['team:' + Z.favs[0].id]; const l = d && (d.matches || []).find((m) => LIVE.has(m.status)); return l ? `${l.homeTeam.tla} ${l.score.fullTime.home ?? 0}–${l.score.fullTime.away ?? 0} ${l.awayTeam.tla} live` : 'Fixtures, results, tables'; }
  };
})();
