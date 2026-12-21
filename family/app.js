/* Dunn Hub — dunnworks.io/family
 * The Dunn family's calendar (two-way with the joint Google calendar), school runs and lifts,
 * school notices, Tesco list, meal planner, kids' chores / stars / pocket money, bins,
 * reminders, birthdays, countdowns, noticeboard and contacts. Plain JS, no build step.
 */
(function () {
  'use strict';

  const sb = window.supabase.createClient(FAM.url, FAM.key, {
    auth: { storageKey: 'fam-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: !/[?&]money=1\b/.test(location.search) } // Money links are for Money's own sign-in (money.js)
  });
  // opened from a password-reset email: go straight to "choose a new password", never into the app
  const URLBITS = location.hash + '&' + location.search;
  const RECOVERY = /type=recovery/.test(URLBITS);
  const LINK_EXPIRED = /error_code=otp_expired|error=access_denied/.test(URLBITS);
  const $app = document.getElementById('app');
  const $sheet = document.getElementById('sheet');
  const $sheetCard = $sheet.querySelector('.sheet-card');
  const $toast = document.getElementById('toast');

  const TABLES = ['people', 'members', 'events', 'school', 'shopping', 'recipes', 'meals', 'chores', 'chore_done', 'pocket',
    'stars', 'rewards', 'reminders', 'birthdays', 'countdowns', 'bins', 'notices', 'contacts', 'settings', 'shift_types', 'nudges', 'todos', 'join_requests'];
  const S = {
    session: null, user: null, member: null, loaded: false, authView: /type=recovery/.test(location.hash + '&' + location.search) ? 'reset' : /error_code=otp_expired|error=access_denied/.test(location.hash + '&' + location.search) ? 'forgot' : 'signin', authMsg: '', authErr: /error_code=otp_expired|error=access_denied/.test(location.hash + '&' + location.search) ? 'That link has expired or was already used. Send yourself a new one.' : '',
    d: Object.fromEntries(TABLES.map((t) => [t, []])),
    tab: /^#money/.test(location.hash) || /[?&]money=1\b/.test(location.search) ? 'money' : /^#(nudges|todos)/.test(location.hash) ? 'home' : lsGet('fam-tab') || 'today', sub: /^#(nudges|todos)/.test(location.hash) ? 'nudges' : null, todoSeg: /^#nudges/.test(location.hash) ? 'rem' : 'todo', todoFilter: 'all', foodSeg: 'shop', kid: 'stanley', kidsWeek: 0, mealWeek: 0,
    shiftWho: null, shiftMonth: new Date(), shiftType: null, shiftSel: [], shiftSaving: false,
    filter: [], calDays: 42, calView: lsGet('fam-calview') || 'list', calAnchor: new Date(), gcal: null, syncing: false,
    me: lsGet('fam-me')
  };

  // ------------------------------------------------------------------ utils
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const todayD = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const todayS = () => iso(new Date());
  const daysBetween = (a, b) => Math.round((parse(iso(b)) - parse(iso(a))) / 864e5);
  const weekStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmtD = (d) => DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
  const fmtLong = (d) => DAYS_LONG[d.getDay()] + ' ' + d.getDate() + ' ' + MON_LONG[d.getMonth()];
  const fmtT = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const money = (n) => '£' + Number(n).toFixed(Number(n) % 1 ? 2 : 0);
  function dayLabel(d) {
    const n = daysBetween(todayD(), d);
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
    return fmtD(d);
  }
  function inDays(n) { return n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'; }
  function toast(msg, ms) { $toast.textContent = msg; $toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { $toast.hidden = true; }, ms || 2600); }
  const person = (id) => S.d.people.find((p) => p.id === id) || { id, name: id ? id[0].toUpperCase() + id.slice(1) : '?', colour: '#9a9fab' };
  const personName = (id) => person(id).name;
  const drivers = () => S.d.people.filter((p) => p.drives && p.active);
  const kids = () => S.d.people.filter((p) => p.kind === 'child' && p.active);
  const setting = (k, dflt) => { const r = S.d.settings.find((s) => s.key === k); return r ? r.value : dflt; };
  const meName = () => (S.me ? personName(S.me) : (S.user && S.user.email) || '');
  const dot = (id, sm) => { const p = person(id); return `<span class="dot${sm ? ' sm' : ''}" style="background:${esc(p.colour)}">${sm ? '' : p.kind === 'pet' ? '🐾' : esc(p.name[0])}</span>`; };
  // everyone on an event, each name kept with its colour dot, always on their own line under the title
  const whoLine = (ids) => `<span class="meta who-line">${(ids && ids.length ? ids : ['family']).map((p) => `<span class="who">${dot(p, true)}${esc(personName(p))}</span>`).join('')}</span>`;

  const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const ICON = {
    today: I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
    cal: I('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
    food: I('<path d="M6 2v8a3 3 0 0 0 6 0V2M9 2v20M18 22V2c-2.5 1.5-4 4.5-4 8h4"/>'),
    kids: I('<path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>'),
    money: I('<path d="M16.5 7.5A4 4 0 0 0 9 9c0 2.2.6 3.6.6 5.6 0 2-1 3.6-3.1 4.4h11.2M6.8 13h7.4"/>'),
    home: I('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'),
    check: I('<path d="M20 6 9 17l-5-5"/>'),
    left: I('<path d="m15 18-6-6 6-6"/>'), right: I('<path d="m9 18 6-6-6-6"/>'),
    trash: I('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
    x: I('<path d="M18 6 6 18M6 6l12 12"/>'), sync: I('<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>')
  };

  // ------------------------------------------------------------------ data
  async function load(tables) {
    const order = { join_requests: 'created_at', todos: 'created_at', nudges: 'next_due', shift_types: 'sort', events: 'starts_at', school: 'starts_on', shopping: 'created_at', meals: 'day', chores: 'sort', reminders: 'due_on', countdowns: 'on_date', bins: 'sort', notices: 'created_at', contacts: 'sort', people: 'sort', recipes: 'title', stars: 'created_at' };
    await Promise.all((tables || TABLES).map(async (t) => {
      let q = sb.from('fam_' + t).select('*').limit(5000);
      if (order[t]) q = q.order(order[t], { ascending: !['notices', 'stars'].includes(t), nullsFirst: true });
      if (t === 'shopping') q = q.eq('cleared', false);
      const { data, error } = await q;
      if (!error) S.d[t] = data || [];
      else console.warn(t, error.message);
    }));
  }
  async function ins(t, row) { const { error } = await sb.from('fam_' + t).insert(row); if (error) { toast('Could not save: ' + error.message); throw error; } await load([t]); render(); }
  async function upd(t, match, row) { let q = sb.from('fam_' + t).update(row); Object.entries(match).forEach(([k, v]) => { q = q.eq(k, v); }); const { error } = await q; if (error) { toast('Could not save: ' + error.message); throw error; } await load([t]); render(); }
  async function del(t, match) { let q = sb.from('fam_' + t).delete(); Object.entries(match).forEach(([k, v]) => { q = q.eq(k, v); }); const { error } = await q; if (error) { toast('Could not delete: ' + error.message); throw error; } await load([t]); render(); }
  async function upsert(t, row) { const { error } = await sb.from('fam_' + t).upsert(row); if (error) { toast('Could not save: ' + error.message); throw error; } await load([t]); render(); }

  async function cal(body) {
    const { data, error } = await sb.functions.invoke(FAM.calFn, { body: Object.assign({ by: meName() }, body) });
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* keep */ }
      throw new Error(msg);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  async function syncCal(quiet) {
    if (S.syncing) return; S.syncing = true;
    try { const r = await cal({ action: 'sync' }); await load(['events', 'settings']); render(); if (!quiet) toast(r.connected ? 'Calendar up to date' : 'Saved in the app. Google link not set up yet'); }
    catch (e) { if (!quiet) toast(e.message); }
    finally { S.syncing = false; }
  }

  let channel = null;
  function listen() {
    if (channel) return;
    channel = sb.channel('fam-live');
    ['events', 'shopping', 'chore_done', 'notices', 'meals', 'school', 'nudges', 'todos'].forEach((t) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'fam_' + t }, () => { clearTimeout(listen['t' + t]); listen['t' + t] = setTimeout(async () => { await load([t]); if (!$sheet.hidden && t !== 'shopping') return; render(); }, 300); });
    });
    channel.subscribe();
  }

  // ------------------------------------------------------------------ calendar maths


  // ------------------------------------------------------------------ WHO CAN SEE (events, to-dos, reminders, notes)
  // visible_to: null / '@full' = the grown-ups who see everything (not Nana); '*' = everyone; else just those people
  const adults = () => S.d.people.filter((p) => p.kind === 'adult' && p.active);
  const fullIds = () => adults().filter((p) => p.sees_all !== false).map((p) => p.id);
  const viewerLimited = () => !!(S.member && S.member.person && (person(S.member.person) || {}).sees_all === false);
  function visSet(vis, owner) {
    const set = new Set(owner ? [owner] : []);
    if (!vis || vis.includes('@full')) fullIds().forEach((id) => set.add(id));
    if (vis && vis.includes('*')) adults().forEach((p) => set.add(p.id));
    (vis || []).forEach((id) => { if (id !== '@full' && id !== '*') set.add(id); });
    return set;
  }
  const isShared = (vis) => !vis || vis.includes('@full') || vis.includes('*');
  const lockIcon = (x) => (isShared(x.visible_to) ? '' : ` <span class="lock" title="${esc(visText(x.visible_to, x.owner))}">🔒</span>`);
  function visText(vis, owner) {
    const ids = [...visSet(vis, owner)];
    if (ids.length === 1 && ids[0] === S.me) return 'Only you';
    return ids.map((id) => (id === S.me ? 'You' : personName(id))).join(', ');
  }
  // the default for something new: you and Zoe (or, for Nana, just herself)
  const visDefault = () => (viewerLimited() ? [S.me] : null);
  function visBox(vis, owner, kind) {
    const set = visSet(vis, owner || S.me);
    return `<div class="vis" data-vis><div class="f-l">👁️ Who can see this</div>
      <div class="picks">${adults().map((p) => `<button type="button" class="pick" data-visp="${p.id}" aria-pressed="${set.has(p.id)}"${p.id === (owner || S.me) ? ' data-owner="1"' : ''}><span class="dot sm" style="background:${esc(p.colour)}"></span>${esc(p.id === S.me ? 'Me' : p.name)}</button>`).join('')}<button type="button" class="pick" data-visjust aria-pressed="false">🔒 Just me</button></div>
      <p class="muted small vis-note"></p></div>`;
  }
  function readVis(f) {
    const box = f.querySelector('[data-vis]'); if (!box) return undefined;
    const on = [...box.querySelectorAll('[data-visp][aria-pressed="true"]')].map((b) => b.dataset.visp);
    const full = fullIds(), extra = on.filter((id) => !full.includes(id));
    if (full.every((id) => on.includes(id))) return extra.length ? ['@full', ...extra] : null;
    return on.length ? on : [S.me];
  }
  function visRefresh(f, kind) {
    const box = f.querySelector('[data-vis]'); if (!box) return;
    const vis = readVis(f), on = [...box.querySelectorAll('[data-visp][aria-pressed="true"]')];
    box.querySelector('[data-visjust]').setAttribute('aria-pressed', String(on.length === 1 && on[0].dataset.owner === '1'));
    const k = f.id === 'evForm' ? 'ev' : '';
    box.querySelector('.vis-note').textContent = isShared(vis) ? (k === 'ev' ? 'Goes on the joint Google calendar too.' : '') : (k === 'ev' ? '🔒 Private: stays in Dunn Hub, not on the Google calendar.' : '🔒 Only the people ticked can see it.');
  }
  // ticking someone onto an event lets them see it (e.g. Nana's school run)
  function visAutoAdd(f, ids) { const box = f.querySelector('[data-vis]'); if (!box) return; ids.forEach((id) => { const b = box.querySelector(`[data-visp="${id}"]`); if (b) b.setAttribute('aria-pressed', 'true'); }); visRefresh(f); }

  // ------------------------------------------------------------------ REPEAT RULES (events, to-dos, reminders)
  // rule = { freq: none|daily|weekly|monthly|yearly, n: every n, days: ['MO'..] (weekly), until: 'yyyy-mm-dd' | null, count: n | null }
  const WD = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'], WD_L = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const FREQ_UNIT = { daily: ['day', 'days'], weekly: ['week', 'weeks'], monthly: ['month', 'months'], yearly: ['year', 'years'] };
  function normRule(freq, n, days, until, count) {
    if (!freq || freq === 'none') return { freq: 'none', n: 1, days: [], until: null, count: null };
    if (freq === 'fortnightly') { freq = 'weekly'; n = Math.max(Number(n) || 1, 2); }
    return { freq, n: Math.max(1, Number(n) || 1), days: days || [], until: until || null, count: count ? Number(count) : null };
  }
  function ruleText(r) {
    if (r.freq === 'none') return 'Does not repeat';
    const u = FREQ_UNIT[r.freq];
    let t = r.n > 1 ? `Every ${r.n} ${u[1]}` : { daily: 'Every day', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' }[r.freq];
    if (r.freq === 'weekly' && r.days.length) {
      const k = WD.filter((d) => r.days.includes(d)).join(',');
      t += k === 'MO,TU,WE,TH,FR' ? ' on weekdays' : k === 'SA,SU' ? ' at weekends' : ' on ' + WD.filter((d) => r.days.includes(d)).map((d) => WD_L[WD.indexOf(d)]).join(', ');
    }
    if (r.count) t += `, ${r.count} time${r.count === 1 ? '' : 's'}`; else if (r.until) t += ' until ' + fmtD(parse(r.until)) + ' ' + parse(r.until).getFullYear();
    return t;
  }
  // every occurrence from the first one, in order, until `to` (Date) or the rule ends
  function ruleEach(start, r, to, fn) {
    if (r.freq === 'none') { if (start <= to) fn(start); return; }
    const end = r.until ? addDays(parse(r.until), 1) : null; let i = 0;
    const take = (d) => { if (d > to || (end && d >= end) || (r.count && i >= r.count)) return false; i++; fn(d); return true; };
    if (r.freq === 'weekly' && r.days.length) {
      const idx = r.days.map((d) => WD.indexOf(d)).filter((x) => x >= 0).sort((a, b) => a - b);
      const mon = new Date(start); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
      for (let w = 0; w < 3000; w += r.n) for (const k of idx) { const d = new Date(mon); d.setDate(mon.getDate() + w * 7 + k); if (d < start) continue; if (!take(d)) return; }
      return;
    }
    for (let k = 0; k < 3000; k++) {
      const d = new Date(start);
      if (r.freq === 'daily') d.setDate(d.getDate() + k * r.n); else if (r.freq === 'weekly') d.setDate(d.getDate() + 7 * k * r.n);
      else if (r.freq === 'yearly') d.setFullYear(d.getFullYear() + k * r.n); else d.setMonth(d.getMonth() + k * r.n);
      if (!take(d)) return;
    }
  }
  // next occurrence strictly after `after`, or null if the rule has finished
  function ruleNext(start, r, after) { let hit = null; ruleEach(start, r, addDays(after, 4000), (d) => { if (!hit && d > after) hit = d; }); return hit; }
  const evRule = (e) => normRule(e.recurrence, e.rec_interval, e.rec_days, e.until_date, e.rec_count);
  const todoRule = (t) => normRule(t.repeat, t.rep_interval, t.rep_days, t.rep_until, t.rep_count);
  const nudgeRule = (n) => normRule(n.repeat, n.rep_interval, n.rep_days, n.rep_until, n.rep_count);
  const repCols = (r) => ({ repeat: r.freq, rep_interval: r.n, rep_days: r.freq === 'weekly' && r.days.length ? r.days : null, rep_until: r.until, rep_count: r.count });
  // weekdays move with an alert that's set days before the due date
  const shiftDays = (days, by) => (days || []).map((d) => WD[(((WD.indexOf(d) + by) % 7) + 7) % 7]);

  function repeatBox(r, startDay) {
    const def = startDay ? WD[(parse(startDay).getDay() + 6) % 7] : null;
    const days = r.days.length ? r.days : r.freq === 'daily' ? WD.slice() : def ? [def] : [];
    const ends = r.count ? 'count' : r.until ? 'until' : 'never';
    return `<div class="rep" data-rep data-was="${r.freq}" data-start="${def || 'MO'}">
      <label class="f"><span>Repeats</span><select name="rep_freq">${[['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']].map(([v, l]) => `<option value="${v}" ${r.freq === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="rep-more" ${r.freq === 'none' ? 'hidden' : ''}>
        <div class="rep-every"><span>Every</span><input type="number" name="rep_n" min="1" max="99" inputmode="numeric" value="${r.n}"><span class="rep-unit">${r.freq !== 'none' ? FREQ_UNIT[r.freq][r.n > 1 ? 1 : 0] : ''}</span></div>
        <div class="rep-days" ${r.freq === 'weekly' || r.freq === 'daily' ? '' : 'hidden'}><div class="f-l">On</div><div class="wd-picks">${WD.map((d, i) => `<button type="button" class="wd" data-wd="${d}" aria-pressed="${days.includes(d)}">${WD_L[i].slice(0, 2)}</button>`).join('')}</div></div>
        <div class="f-l">Ends</div><div class="seg rep-ends">${[['never', 'Never'], ['until', 'On a date'], ['count', 'After']].map(([k, l]) => `<button type="button" data-repends="${k}" aria-pressed="${ends === k}">${l}</button>`).join('')}</div>
        <input type="hidden" name="rep_ends" value="${ends}">
        <label class="f rep-until" ${ends === 'until' ? '' : 'hidden'}><span>Last date</span><input type="date" name="rep_until" value="${esc(r.until || '')}"></label>
        <div class="rep-every rep-count" ${ends === 'count' ? '' : 'hidden'}><span>After</span><input type="number" name="rep_count" min="1" max="999" inputmode="numeric" value="${r.count || 10}"><span>times</span></div>
        <p class="rep-sum"></p>
      </div></div>`;
  }
  function readRepeat(f) {
    const box = f.querySelector('[data-rep]'); if (!box) return null;
    const freq = f.rep_freq.value; if (freq === 'none') return normRule('none');
    const ends = f.rep_ends.value;
    let days = freq === 'weekly' || freq === 'daily' ? [...box.querySelectorAll('.wd[aria-pressed="true"]')].map((b) => b.dataset.wd) : [];
    let fq = freq, n = f.rep_n.value;
    if (freq === 'daily') { if (Number(n || 1) === 1 && days.length && days.length < 7) { fq = 'weekly'; n = 1; } else days = []; } // e.g. weekdays only
    return normRule(fq, n, days, ends === 'until' ? f.rep_until.value || null : null, ends === 'count' ? f.rep_count.value : null);
  }
  function repeatRefresh(f) {
    const box = f.querySelector('[data-rep]'); if (!box) return;
    // switching to Daily ticks every day; switching to Weekly keeps the picked days (or the start day)
    const fr = f.rep_freq.value;
    if (box.dataset.was && box.dataset.was !== fr) {
      const wds = [...box.querySelectorAll('.wd')], on = wds.filter((b) => b.getAttribute('aria-pressed') === 'true');
      if (fr === 'daily') wds.forEach((b) => b.setAttribute('aria-pressed', 'true'));
      else if (fr === 'weekly' && (on.length === 7 || !on.length)) { const st = box.dataset.start; wds.forEach((b) => b.setAttribute('aria-pressed', b.dataset.wd === st)); }
    }
    box.dataset.was = fr;
    const freq = fr, r = readRepeat(f);
    box.querySelector('.rep-more').hidden = freq === 'none';
    box.querySelector('.rep-days').hidden = !(freq === 'weekly' || (freq === 'daily' && Number(f.rep_n.value || 1) === 1));
    if (freq !== 'none') box.querySelector('.rep-unit').textContent = FREQ_UNIT[freq][r.n > 1 ? 1 : 0];
    const ends = f.rep_ends.value;
    box.querySelector('.rep-until').hidden = ends !== 'until'; box.querySelector('.rep-count').hidden = ends !== 'count';
    box.querySelector('.rep-sum').textContent = freq === 'none' ? '' : ruleText(r);
  }
  document.addEventListener('input', (e) => { const f = e.target.closest('form'); if (f && f.querySelector('[data-rep]') && e.target.closest('[data-rep]')) repeatRefresh(f); });
  document.addEventListener('change', (e) => { const f = e.target.closest('form'); if (f && f.querySelector('[data-rep]') && e.target.closest('[data-rep]')) repeatRefresh(f); });

  const STEP = { weekly: [7, 'd'], fortnightly: [14, 'd'], monthly: [1, 'm'], yearly: [12, 'm'] };
  function occurrences(from, to) {
    const out = [];
    for (const e of S.d.events) {
      if (e.all_day) {
        const s = parse(e.start_date), endEx = e.end_date ? parse(e.end_date) : addDays(s, 1);
        const push = (s0, e0) => { for (let d = new Date(Math.max(s0, from)); d < e0 && d <= to; d = addDays(d, 1)) out.push({ e, day: iso(d), allDay: true, start: d, end: d, span: daysBetween(s0, e0) }); };
        if (e.recurrence && !e.series_id && e.id.startsWith('l:')) { ruleEach(s, evRule(e), to, (d) => push(d, addDays(d, daysBetween(s, endEx)))); } else push(s, endEx);
      } else {
        if (!e.starts_at) continue;
        const s = new Date(e.starts_at), en = e.ends_at ? new Date(e.ends_at) : s;
        const len = en - s;
        const push = (d) => {
          const endD = new Date(d.getTime() + len), last = new Date(endD.getTime() - 1); // ending at midnight doesn't count as the next day
          const days = Math.max(0, daysBetween(d, last));
          if (!days) { if (d >= from && d <= addDays(to, 1)) out.push({ e, day: iso(d), allDay: false, start: d, end: endD }); return; }
          for (let i = 0; i <= days; i++) {
            const day = parse(iso(addDays(d, i)));
            if (day < parse(iso(from)) || day > to) continue;
            out.push({ e, day: iso(day), allDay: i > 0 && i < days, start: i === 0 ? d : day, end: endD, part: i === 0 ? 'start' : i === days ? 'end' : 'mid', idx: i, cont: i > 0, span: days + 1 });
          }
        };
        if (e.recurrence && !e.series_id && e.id.startsWith('l:')) ruleEach(s, evRule(e), addDays(to, 1), push); else push(s);
      }
    }
    return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (b.allDay - a.allDay) || (a.start - b.start)));
  }
  function stepRecur(e, s, to, fn) {
    const [n, unit] = STEP[e.recurrence]; const until = e.until_date ? addDays(parse(e.until_date), 1) : null;
    for (let i = 0; i < 600; i++) {
      const d = new Date(s);
      if (unit === 'd') d.setDate(d.getDate() + n * i); else d.setMonth(d.getMonth() + n * i);
      if (d > to || (until && d >= until)) break;
      fn(d);
    }
  }
  function matchesFilter(e) { return !S.filter.length || (e.people || []).some((p) => S.filter.includes(p)); }
  function schoolOn(dayS) { return S.d.school.filter((s) => s.starts_on <= dayS && (s.ends_on || s.starts_on) >= dayS); }
  function nextBirthday(b) {
    const t = todayD(); let d = new Date(t.getFullYear(), b.month - 1, b.day);
    if (d < t) d = new Date(t.getFullYear() + 1, b.month - 1, b.day);
    return { date: d, days: daysBetween(t, d), age: b.year ? d.getFullYear() - b.year : null };
  }
  function birthdaysOn(dayS) { const d = parse(dayS); return S.d.birthdays.filter((b) => b.month === d.getMonth() + 1 && b.day === d.getDate()); }
  function nextBin(b) { let d = parse(b.next_on); const t = todayD(); while (d < t) d = addDays(d, 7 * b.every_weeks); return d; }
  function clashes(occs) {
    // a clash is one person down for two different runs (drop-off at the start, pick-up at the end) within 20 minutes
    const bad = new Set(), legs = [];
    occs.filter((o) => !o.allDay && !o.cont && o.e.needs_lift).forEach((o) => {
      if (o.e.driver && o.e.driver !== 'none') legs.push({ o, who: o.e.driver, at: o.start });
      if (o.e.pickup && o.e.pickup !== 'none') legs.push({ o, who: o.e.pickup, at: o.end });
    });
    for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
      const x = legs[i], y = legs[j];
      if (x.o !== y.o && x.who === y.who && Math.abs(x.at - y.at) < 20 * 60e3) { bad.add(x.o); bad.add(y.o); x.o.clashWho = x.who; y.o.clashWho = y.who; }
    }
    return bad;
  }


  // ------------------------------------------------------------------ render shell
  function render() {
    if (S.authView === 'reset') return renderAuth();
    if (!S.session) return renderAuth();
    if (!S.loaded) { $app.innerHTML = '<div class="boot"><img src="icons/icon-192-v2.png" alt="" width="72" height="72"><p>Loading Dunn Hub</p></div>'; return; }
    if (!S.member) return renderNotMember();
    if (!S.me) return renderWho();
    const views = { today: vToday, cal: vCal, food: vFood, kids: vKids, money: () => (window.MONEY ? window.MONEY.view() : ''), home: vHome };
    const y = window.scrollY, same = render.last === S.tab + (S.sub || '');
    $app.dataset.tab = S.tab; $app.dataset.sub = S.tab === 'home' && S.sub ? S.sub : '';
    $app.innerHTML = (views[S.tab] || vToday)() + tabBar();
    if (same) window.scrollTo(0, y); render.last = S.tab + (S.sub || '');
  }
  function tabBar() {
    const t = [['today', 'Today', ICON.today], ['cal', 'Calendar', ICON.cal], ['food', 'Food', ICON.food], ['kids', 'Kids', ICON.kids], ['money', 'Money', ICON.money], ['home', 'More', ICON.home]];
    return `<div class="tabs"><div class="tabs-brand"><img src="icons/icon-192-v2.png" alt="" width="36" height="36"><b>Dunn Hub</b></div><nav>${t.map(([id, l, ic]) => `<button data-tab="${id}" ${S.tab === id ? 'aria-current="page"' : ''}>${ic}${l}</button>`).join('')}</nav></div>`;
  }
  // light/dark switch, like the Dunnworks site; shows the theme you're in now (saved choice, else the phone's)
  const isDark = () => (lsGet('fam-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const themeBtn = () => `<button class="theme-tg" data-act="theme" aria-pressed="${isDark()}" title="Switch to ${isDark() ? 'light' : 'dark'} mode"><span class="tsw" aria-hidden="true"></span><span class="tlbl">${isDark() ? 'Dark' : 'Light'}</span></button>`;
  function header(title, sub) {
    return `<div class="top"><div><h1>${title}</h1>${sub ? `<div class="date">${sub}</div>` : ''}</div>
      <div class="top-acts">${themeBtn()}<button class="me" data-act="who">${dot(S.me)}${esc(meName())}</button></div></div>`;
  }

  // ------------------------------------------------------------------ auth screens
  function renderAuth() {
    const v = S.authView || 'signin', up = v === 'signup', reset = v === 'reset', fg = v === 'forgot';
    if (v === 'code') return renderCode();
    const lead = { signup: 'Create your login. Anthony approves new logins before you can see anything.', reset: 'Choose a new password for your Dunn Hub login. You\'ll use it from now on.', forgot: 'Type your email and we\'ll send you a link to choose a new password.' }[v] || 'The family calendar, lists and home bits';
    const email = `<label class="f"><span>Email</span><input type="email" name="email" autocomplete="email" required value="${esc(lsGet('fam-last-email') || '')}"></label>`;
    const pw = `<label class="f"><span>${reset ? 'New password' : up ? 'Choose a password' : 'Password'}</span><input type="password" name="password" autocomplete="${up || reset ? 'new-password' : 'current-password'}" minlength="8" required>${up || reset ? '<small class="muted">At least 8 characters</small>' : ''}</label>`;
    $app.innerHTML = `<div class="auth"><img class="logo" src="icons/icon-192-v2.png" alt="">
      <h1>${fg ? 'Forgot password' : reset ? 'New password' : 'Dunn Hub'}</h1><p class="lead">${lead}</p>
      <form id="authForm" class="card">
        ${up ? `<label class="f"><span>Your name</span><input type="text" name="name" autocomplete="name" maxlength="80" required></label>
          <label class="f"><span>Mobile</span><input type="tel" name="mobile" autocomplete="tel" maxlength="30" placeholder="07…"></label>` : ''}
        ${reset ? '' : email}${fg ? '' : pw}${reset ? '<label class="f"><span>Type it again</span><input type="password" name="password2" autocomplete="new-password" minlength="8" required></label>' : ''}
        ${S.authErr ? `<p class="err">${esc(S.authErr)}</p>` : ''}${S.authMsg ? `<p class="ok">${esc(S.authMsg)}</p>` : ''}
        <button class="btn block" type="submit">${reset ? 'Save password' : up ? 'Create my login' : fg ? 'Send reset link' : 'Sign in'}</button>
      </form>
      ${reset ? '' : `<p style="text-align:center">${v === 'signin' ? '<button class="link" data-auth="signup">New here? Create your login</button>' : '<button class="link" data-auth="signin">Back to sign in</button>'}</p>
      ${v === 'signin' ? '<p style="text-align:center"><button class="link" data-auth="forgot">Forgot password?</button></p>' : ''}`}
    </div>`;
  }
  function renderCode() {
    $app.innerHTML = `<div class="auth"><img class="logo" src="icons/icon-192-v2.png" alt="">
      <h1>Check your email</h1><p class="lead">We've sent a code to <b>${esc(S.resetEmail || '')}</b>. Type it here with your new password. (It can take a minute, so check junk too.)</p>
      <form id="codeForm" class="card">
        <label class="f"><span>Code from the email</span><input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required style="font-size:22px;letter-spacing:.3em;text-align:center"></label>
        <label class="f"><span>New password</span><input type="password" name="password" autocomplete="new-password" minlength="8" required><small class="muted">At least 8 characters</small></label>
        <label class="f"><span>Type it again</span><input type="password" name="password2" autocomplete="new-password" minlength="8" required></label>
        ${S.authErr ? `<p class="err">${esc(S.authErr)}</p>` : ''}
        <button class="btn block" type="submit">Save new password</button>
      </form>
      <p style="text-align:center"><button class="link" data-act="resendCode">Send a new code</button></p>
      <p style="text-align:center"><button class="link" data-auth="signin">Back to sign in</button></p></div>`;
  }
  async function doCode(f) {
    const code = f.code.value.replace(/\s/g, ''), password = f.password.value;
    if (password !== f.password2.value) { S.authErr = 'Those two passwords don\'t match.'; return renderCode(); }
    S.authView = 'reset'; // stops the sign-in that verifying causes from opening the app before the password is saved
    const { error } = await sb.auth.verifyOtp({ email: S.resetEmail, token: code, type: 'recovery' });
    if (error) { S.authView = 'code'; S.authErr = /expired|invalid/i.test(error.message) ? 'That code is wrong or has expired. Check the latest email, or send a new code.' : error.message; return renderCode(); }
    const { error: e2 } = await sb.auth.updateUser({ password });
    if (e2) { S.authView = 'code'; S.authErr = /different/i.test(e2.message) ? 'Pick a password you haven\'t used before.' : e2.message; return renderCode(); }
    S.authView = 'signin'; S.authErr = ''; toast('New password saved ✓'); await boot();
  }
  async function renderNotMember() {
    const shell = (body) => { $app.innerHTML = `<div class="auth"><img class="logo" src="icons/icon-192-v2.png" alt="">${body}<button class="btn block ghost" style="margin-top:10px" data-act="signout">Sign out</button></div>`; };
    const { data: req } = await sb.from('fam_join_requests').select('*').eq('email', S.user.email.toLowerCase()).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (req && req.status === 'pending') return shell(`<h1>Waiting for approval</h1><p class="lead">Thanks ${esc(req.name.split(' ')[0])}. Anthony's been told. Once he approves you, tap below.</p><button class="btn block" data-act="recheck">Check again</button>`);
    if (req && req.status === 'declined') return shell(`<h1>Not approved</h1><p class="lead">${esc(S.user.email)} wasn't approved for the Dunn family hub. If that's a mistake, ask Anthony.</p>`);
    const meta = (S.user.user_metadata || {});
    let ppl = []; try { const { data } = await sb.rpc('fam_join_people'); ppl = data || []; } catch (e) { /* picker is optional */ }
    shell(`<h1>Nearly there</h1><p class="lead">Check your details and tell us who you are, then Anthony approves you.</p>
      <form id="joinForm" class="card">
        <label class="f"><span>Your name</span><input type="text" name="name" maxlength="80" required value="${esc(meta.name || '')}"></label>
        <label class="f"><span>Mobile</span><input type="tel" name="mobile" maxlength="30" value="${esc(meta.mobile || '')}"></label>
        <label class="f"><span>Who are you?</span><select name="person"><option value="">Someone else</option>${ppl.map((p) => `<option value="${esc(p.id)}" ${meta.name && p.name.toLowerCase() === String(meta.name).split(' ')[0].toLowerCase() ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <p class="err" id="joinErr" hidden></p>
        <button class="btn block" type="submit">Request access</button></form>`);
  }
  function renderWho() {
    const ppl = S.d.people.filter((p) => p.kind === 'adult' && p.active);
    $app.innerHTML = `<div class="auth"><img class="logo" src="icons/icon-192-v2.png" alt=""><h1>Who's this?</h1>
      <p class="lead">So the app knows whose phone this is. You can change it any time.</p>
      <div class="who-grid">${ppl.map((p) => `<button data-me="${p.id}">${dot(p.id)}${esc(p.name)}</button>`).join('')}</div></div>`;
  }

  // ------------------------------------------------------------------ TODAY
  function hello() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Afternoon' : 'Evening'; }
  function vToday() {
    const t = todayD(), tm = addDays(t, 1), ts = iso(t), tms = iso(tm);
    const occs = occurrences(t, addDays(t, 13));
    const alerts = [];
    // school notices today / tomorrow
    for (const [ds, lbl] of [[ts, 'Today'], [tms, 'Tomorrow']]) {
      for (const s of schoolOn(ds)) {
        if (s.kind === 'holiday' && s.starts_on !== ds) continue;
        const who = (s.people || []).map(personName).join(' & ');
        const em = { non_uniform: '👕', inset: '🏫', holiday: '🎉', trip: '🚌', event: '⭐', note: '📌' }[s.kind] || '📌';
        alerts.push(`<button class="alert ${s.kind === 'non_uniform' ? 'warn' : 'info'}" data-school="${s.id}"><span class="ic">${em}</span><span><b>${lbl}: ${esc(s.title)}</b>${who ? esc(who) : ''}${s.notes ? ' · ' + esc(s.notes) : ''}</span></button>`);
      }
    }
    // bins
    const binsT = S.d.bins.filter((b) => iso(nextBin(b)) === tms), binsD = S.d.bins.filter((b) => iso(nextBin(b)) === ts);
    if (binsT.length && new Date().getHours() >= 12) alerts.push(`<div class="alert warn"><span class="ic">🗑️</span><span><b>Bins out tonight</b>${binsT.map((b) => esc(b.label)).join(', ')}</span></div>`);
    else if (binsT.length) alerts.push(`<div class="alert info"><span class="ic">🗑️</span><span><b>Bins out tonight</b>${binsT.map((b) => esc(b.label)).join(', ')}</span></div>`);
    if (binsD.length) alerts.push(`<div class="alert info"><span class="ic">🗑️</span><span><b>Bin day today</b>${binsD.map((b) => esc(b.label)).join(', ')}</span></div>`);
    // lifts with nobody, next 7 days
    const noLift = occs.filter((o) => !o.cont && o.e.needs_lift && (!o.e.driver || !o.e.pickup) && o.start < addDays(t, 7));
    if (noLift.length) alerts.push(`<button class="alert bad" data-tab="cal"><span class="ic">🚗</span><span><b>${noLift.length} lift${noLift.length > 1 ? 's' : ''} not sorted this week</b>${noLift.slice(0, 3).map((o) => esc(o.e.title) + ' ' + dayLabel(o.start).toLowerCase()).join(' · ')}</span></button>`);
    const cl = clashes(occs.filter((o) => o.start < addDays(t, 7)));
    if (cl.size) { const f = [...cl][0]; alerts.push(`<button class="alert warn" data-tab="cal"><span class="ic">⚠️</span><span><b>Lift clash</b>${esc(personName(f.clashWho || f.e.driver))} is down for two runs at once, ${dayLabel(f.start).toLowerCase()}</span></button>`); }
    if (S.member && S.member.role === 'admin' && joinWaiting().length) { const w = joinWaiting(); alerts.push(`<button class="alert info" data-join="${w[0].id}"><span class="ic">👋</span><span><b>${esc(w[0].name)} wants to join</b>${w.length > 1 ? `And ${w.length - 1} more. ` : ''}Tap to approve or decline</span></button>`); }
    // to-dos due today or overdue for this phone's person
    for (const td of myTodosNow()) alerts.push(`<div class="alert ${td.due_on < todayS() ? 'bad' : 'info'} nudge"><span class="ic">☑️</span><span style="flex:1"><b>${esc(td.title)}</b>${td.due_on < todayS() ? 'Overdue · ' + dayLabel(parse(td.due_on)) : 'To-do today'}${td.due_time ? ' ' + td.due_time.slice(0, 5) : ''}</span><button class="btn sm" data-todotick="${td.id}">Done</button></div>`);
    // reminders someone has set for this phone's person
    for (const n of nudgesForMe()) alerts.push(`<div class="alert warn nudge"><span class="ic">🔔</span><span style="flex:1"><b>${esc(n.message)}</b>${n.from_person && n.from_person !== n.to_person ? 'From ' + esc(personName(n.from_person)) + ' · ' : ''}${dayLabel(new Date(n.next_due))} ${fmtT(new Date(n.next_due))}</span><button class="btn sm" data-nudgedone="${n.id}">Done</button></div>`);
    // reminders due
    for (const r of S.d.reminders) {
      const n = daysBetween(t, parse(r.due_on));
      if (n <= r.remind_days) alerts.push(`<button class="alert ${n < 0 ? 'bad' : n <= 7 ? 'warn' : 'info'}" data-rem="${r.id}"><span class="ic">${remIcon(r.kind)}</span><span><b>${esc(r.title)}</b>${n < 0 ? 'Overdue by ' + -n + ' day' + (n === -1 ? '' : 's') : 'Due ' + inDays(n) + ' · ' + fmtD(parse(r.due_on))}</span></button>`);
    }
    // birthdays within 14 days
    for (const b of S.d.birthdays) { const nb = nextBirthday(b); if (nb.days <= 14) alerts.push(`<div class="alert ${nb.days === 0 ? 'good' : 'info'}"><span class="ic">🎂</span><span><b>${esc(b.name)}${nb.age ? ' turns ' + nb.age : "'s birthday"} ${inDays(nb.days)}</b>${fmtD(nb.date)}</span></div>`); }

    const dayBlock = (d, label) => {
      const ds = iso(d), list = occs.filter((o) => o.day === ds);
      return `<div class="section-title">${label}</div>${list.length ? list.map((o) => evRow(o, cl)).join('') : `<div class="empty">Nothing in the calendar.</div>`}`;
    };
    const pinned = S.d.notices.filter((n) => n.pinned).slice(0, 3);
    const cds = S.d.countdowns.map((c) => ({ c, n: daysBetween(t, parse(c.on_date)) })).filter((x) => x.n >= 0).sort((a, b) => a.n - b.n).slice(0, 3);
    const kidCards = kids().map((k) => { const w = weekStatus(k.id, weekStart(t)); const due = choresToday(k.id); return `<button class="stat" data-kid="${k.id}" style="text-align:left">${dot(k.id)}<b style="margin-top:6px">${starBalance(k.id)} ⭐</b><span>${esc(k.name)} · ${due.done}/${due.total} jobs today${w.total ? '' : ''}</span></button>`; }).join('');
    const shopN = S.d.shopping.filter((s) => !s.done).length;

    return header(hello() + (S.me ? ', ' + esc(meName().split(' ')[0]) : ''), fmtLong(t)) +
      `<div class="dash"><div class="dash-main">` + alerts.join('') +
      dayBlock(t, 'Today') + dayBlock(tm, 'Tomorrow') +
      `</div><div class="dash-side"><div class="section-title">Food today</div>
       <div class="card meal-card">${slotRows(ts, true)}</div>
       <div class="grid2">${kidCards}</div>
       <div class="grid2" style="margin-top:10px">
         <button class="stat" data-tab="food" style="text-align:left"><b>${shopN}</b><span>on the Tesco list</span></button>
         ${cds[0] ? `<div class="stat"><b>${cds[0].n}</b><span>${cds[0].n === 1 ? 'day' : 'days'} to ${esc(cds[0].c.emoji || '')} ${esc(cds[0].c.title)}</span></div>` : `<button class="stat" data-home="countdowns" style="text-align:left"><b>＋</b><span>Add a countdown</span></button>`}
       </div>` +
      (pinned.length ? `<div class="section-title">Noticeboard</div>${pinned.map((n) => `<div class="card" style="padding:12px 14px">📌 ${esc(n.body)}<div class="faint small" style="margin-top:4px">${esc(n.author || '')}</div></div>`).join('')}` : '') +
      `</div></div><button class="fab" data-act="newEvent" aria-label="Add to calendar">+</button>`;
  }
  function evRow(o, cl) {
    const e = o.e, ppl = e.people && e.people.length ? e.people : ['family'];
    const bars = ppl.map((p) => `<i style="background:${esc(person(p).colour)}"></i>`).join('');
    let time;
    if (o.part === 'mid') time = 'All day<small>day ' + (o.idx + 1) + ' of ' + o.span + '</small>';
    else if (o.part === 'end') time = 'Until<small>' + fmtT(o.end) + '</small>';
    else if (o.part === 'start') time = fmtT(o.start) + '<small>→ ' + DAYS[o.end.getDay()] + ' ' + o.end.getDate() + '</small>';
    else if (o.allDay) time = `All day${o.span > 1 ? '<small>' + o.span + ' days</small>' : ''}`;
    else time = fmtT(o.start) + `<small>${fmtT(o.end)}</small>`;
    let lift = '';
    if (e.needs_lift) {
      if (e.driver === 'none' && e.pickup === 'none') lift = '';
      else if (e.driver && e.pickup && e.driver === e.pickup) lift = `<span class="chip lift">🚗 ${esc(personName(e.driver))} both ways</span>`;
      else lift = (e.driver === 'none' ? '' : e.driver ? `<span class="chip lift">⬆️ Drop ${esc(personName(e.driver))}</span>` : `<span class="chip nolift">⬆️ Drop-off?</span>`) +
        (e.pickup === 'none' ? '' : e.pickup ? `<span class="chip lift">⬇️ Pick up ${esc(personName(e.pickup))}</span>` : `<span class="chip nolift">⬇️ Pick-up?</span>`);
    }
    const clash = cl && cl.has(o) ? '<span class="chip clash">⚠️ clash</span>' : '';
    return sw('ev', e.id, `<button class="ev${e.sync_status !== 'synced' ? ' local' : ''}" data-ev="${esc(e.id)}" data-day="${o.day}">
      <span class="bar">${bars}</span><span class="time">${time}</span>
      <span class="body"><span class="title">${esc(e.title)}${e.remind_mins != null ? ' <span class="bell" title="Phone alert set">🔔</span>' : ''}${lockIcon(e)}</span>
      ${whoLine(ppl)}${e.location ? `<span class="meta where">📍 ${esc(e.location)}</span>` : ''}${lift || clash ? `<span class="meta">${lift}${clash}</span>` : ''}</span></button>`, o.day);
  }

  // ------------------------------------------------------------------ CALENDAR
  // views: list (agenda), day, week, month. S.calAnchor is the date the view is centred on.
  function dayItems(d, occs, cl, compact) {
    const ds = iso(d), t = todayD();
    const showSchool = !S.filter.length || S.filter.some((f) => ['stanley', 'shyla', 'family'].includes(f));
    const list = occs.filter((o) => o.day === ds);
    const sch = showSchool ? schoolOn(ds).filter((s) => s.kind !== 'holiday' || s.starts_on === ds || ds === iso(t) || compact === 'day') : [];
    const bd = birthdaysOn(ds);
    return {
      n: list.length + sch.length + bd.length,
      html: sch.map((s) => `<button class="ev school" data-school="${s.id}"><span class="time">School</span><span class="body"><span class="title">${esc(s.title)}</span>${whoLine(s.people || [])}${s.notes ? `<span class="meta where">${esc(s.notes)}</span>` : ''}</span></button>`).join('') +
        bd.map((b) => `<div class="ev bday"><span class="time">🎂</span><span class="body"><span class="title">${esc(b.name)}'s birthday${b.year ? ' (' + (d.getFullYear() - b.year) + ')' : ''}</span></span></div>`).join('') +
        list.map((o) => evRow(o, cl)).join('')
    };
  }
  function calRange() {
    const a = new Date(S.calAnchor); a.setHours(0, 0, 0, 0);
    if (S.calView === 'day') return [a, a];
    if (S.calView === 'week') { const s = weekStart(a); return [s, addDays(s, 6)]; }
    if (S.calView === 'month') { const f = new Date(a.getFullYear(), a.getMonth(), 1), l = new Date(a.getFullYear(), a.getMonth() + 1, 0); return [weekStart(f), addDays(weekStart(l), 6)]; }
    return [todayD(), addDays(todayD(), S.calDays)];
  }
  function calLabel() {
    const a = new Date(S.calAnchor);
    if (S.calView === 'day') return dayLabel(a) === fmtD(a) ? fmtLong(a) : dayLabel(a) + ' · ' + fmtD(a);
    if (S.calView === 'week') { const s = weekStart(a), e = addDays(s, 6); return s.getMonth() === e.getMonth() ? s.getDate() + '–' + e.getDate() + ' ' + MON[s.getMonth()] : s.getDate() + ' ' + MON[s.getMonth()] + ' – ' + e.getDate() + ' ' + MON[e.getMonth()]; }
    return MON_LONG[a.getMonth()] + ' ' + a.getFullYear();
  }
  function calMove(n) {
    const a = new Date(S.calAnchor);
    if (S.calView === 'day') a.setDate(a.getDate() + n);
    else if (S.calView === 'week') a.setDate(a.getDate() + 7 * n);
    else { a.setDate(1); a.setMonth(a.getMonth() + n); }
    S.calAnchor = a; render();
  }
  function vCal() {
    const [from, to] = calRange();
    const occs = occurrences(from, to).filter((o) => matchesFilter(o.e));
    const cl = clashes(occs);
    const view = S.calView;
    const seg = `<div class="seg">${[['list', 'List'], ['day', 'Day'], ['week', 'Week'], ['month', 'Month']].map(([k, l]) => `<button data-calview="${k}" aria-pressed="${view === k}">${l}</button>`).join('')}</div>`;
    const nav = view === 'list' ? '' : `<div class="weeknav calnav"><button class="icon-btn" data-calmove="-1" aria-label="Previous">${ICON.left}</button>
      <strong>${calLabel()}</strong><span style="display:flex;gap:4px;align-items:center"><button class="btn sm ghost" data-act="calToday">Today</button><button class="icon-btn" data-calmove="1" aria-label="Next">${ICON.right}</button></span></div>`;
    const st = setting('gcal_last_sync', null);
    const gnote = !st || !st.ok ? `<div class="alert info" style="margin-top:4px"><span class="ic">🔗</span><span><b>Google Calendar not linked yet</b>Everything you add is kept here and goes up to the joint calendar as soon as the link is switched on.</span></div>` : '';
    const chip = (id, label, col) => `<button class="pick" data-filter="${id}" aria-pressed="${id === '' ? !S.filter.length : S.filter.includes(id)}">${col ? `<span class="dot sm" style="background:${col}"></span>` : ''}${esc(label)}</button>`;
    let body = '';
    if (view === 'list') {
      for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
        const it = dayItems(d, occs, cl); if (!it.n) continue;
        body += `<div class="day"><div class="day-h${iso(d) === todayS() ? ' today' : ''}"><strong>${dayLabel(d)}</strong><span class="faint small">${daysBetween(todayD(), d) > 1 ? '' : fmtD(d)}</span></div>${it.html}</div>`;
      }
      body = (body || '<div class="empty">Nothing coming up for this filter.</div>') + `<button class="btn ghost block" data-act="moreCal">Show more</button>`;
    } else if (view === 'day') {
      const it = dayItems(from, occs, cl, 'day');
      body = `<div class="day">${it.n ? it.html : '<div class="empty">Nothing on. Tap + to add something.</div>'}</div>`;
    } else if (view === 'week') {
      body = '<div class="week-cols">';
      for (let i = 0; i < 7; i++) {
        const d = addDays(from, i), it = dayItems(d, occs, cl);
        body += `<div class="day"><button class="day-h link-h${iso(d) === todayS() ? ' today' : ''}" data-calday="${iso(d)}"><strong>${DAYS_LONG[d.getDay()]}</strong><span class="faint small">${d.getDate()} ${MON[d.getMonth()]}</span></button>${it.n ? it.html : '<div class="empty small" style="padding:2px 4px 6px">Nothing on</div>'}</div>`;
      }
      body += '</div>';
    } else {
      const a = new Date(S.calAnchor), month = a.getMonth(), sel = iso(a);
      let cells = '';
      for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
        const ds = iso(d), evs = occs.filter((o) => o.day === ds), sch = schoolOn(ds).length && (!S.filter.length || S.filter.some((f) => ['stanley', 'shyla', 'family'].includes(f))), bd = birthdaysOn(ds).length;
        const lines = evs.slice(0, 3).map((o) => `<i style="background:${esc(person((o.e.people || ['family'])[0]).colour)}">${esc(o.e.title)}</i>`).join('');
        cells += `<button class="mcell${d.getMonth() !== month ? ' out' : ''}${ds === todayS() ? ' today' : ''}${ds === sel ? ' sel' : ''}" data-mday="${ds}">
          <span class="mnum">${d.getDate()}</span>${sch ? '<span class="mflag">🏫</span>' : ''}${bd ? '<span class="mflag">🎂</span>' : ''}${lines}${evs.length > 3 ? `<em>+${evs.length - 3}</em>` : ''}</button>`;
      }
      const it = dayItems(a, occs, cl, 'day');
      body = `<div class="cal-split"><div class="month"><div class="mhead">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => `<span>${x}</span>`).join('')}</div><div class="mgrid">${cells}</div></div>
        <div class="day"><div class="day-h${sel === todayS() ? ' today' : ''}"><strong>${dayLabel(a)}</strong><span class="faint small">${fmtD(a)}</span></div>${it.n ? it.html : '<div class="empty">Nothing on this day.</div>'}</div></div>`;
    }
    return `<div class="top"><div><h1>Calendar</h1>${view === 'list' ? `<div class="date">Next ${Math.round(S.calDays / 7)} weeks</div>` : ''}</div><div class="top-acts">${themeBtn()}<button class="icon-btn" data-act="sync" aria-label="Sync with Google">${ICON.sync}</button></div></div>
      ${seg}<div class="chips">${chip('', 'Everyone')}${S.d.people.filter((p) => p.active).map((p) => chip(p.id, p.name, p.colour)).join('')}</div>${gnote}${nav}
      <div id="calBody">${body}</div>
      <button class="fab" data-act="newEvent" aria-label="Add to calendar">+</button>`;
  }

  const EV_ALERTS = [['', 'No alert'], ['0', 'When it starts'], ['10', '10 minutes before'], ['30', '30 minutes before'], ['60', '1 hour before'], ['120', '2 hours before'], ['1440', '1 day before']];
  // who an event alert goes to: saved choice, else the grown-ups on the event, else me
  function remindWho(e) { if (e.remind_who && e.remind_who.length) return e.remind_who; const a = (e.people || []).filter((id) => nudgeWho().some((p) => p.id === id)); return a.length ? a : [S.me]; }
  function eventSheet(e, dayS) {
    const isNew = !e; e = e || { people: S.filter.length ? S.filter.slice() : [], needs_lift: false, all_day: false };
    let start = new Date(), end;
    if (e.all_day) { start = parse(dayS || e.start_date); end = e.end_date ? addDays(parse(e.end_date), -1) : start; }
    else if (e.starts_at) {
      start = new Date(e.starts_at); end = e.ends_at ? new Date(e.ends_at) : start;
      if (dayS && e.recurrence) { const d = parse(dayS); const shift = daysBetween(start, d); start = addDays(start, shift); end = addDays(end, shift); }
    } else { const d = dayS ? parse(dayS) : new Date(); start = new Date(d); start.setHours(Math.min(new Date().getHours() + 1, 20), 0, 0, 0); end = new Date(start.getTime() + 3600e3); }
    const series = !!(e.series_id || e.recurrence);
    const pPick = S.d.people.filter((p) => p.active).map((p) => `<button type="button" class="pick" data-multi="people" data-v="${p.id}" aria-pressed="${(e.people || []).includes(p.id)}"><span class="dot sm" style="background:${esc(p.colour)}"></span>${esc(p.name)}</button>`).join('');
    const legPick = (field) => [{ id: '', name: 'Not sorted' }, { id: 'none', name: 'Not needed' }].concat(drivers()).map((p) => `<button type="button" class="pick" data-single="${field}" data-v="${p.id}" aria-pressed="${(e[field] || '') === p.id}">${esc(p.name)}</button>`).join('');
    openSheet(`<form id="evForm" data-id="${esc(e.id || '')}" data-series="${series ? 1 : ''}">
      <div class="sheet-head"><h2>${isNew ? 'Add to calendar' : 'Edit'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>What</span><input type="text" name="title" required maxlength="200" value="${esc(e.title || '')}" placeholder="e.g. Shyla dance show"></label>
      <div class="f-l">Who's it for</div><div class="picks" style="margin-bottom:14px">${pPick}</div><input type="hidden" name="people" value="${esc((e.people || []).join(','))}">
      <label class="switch">All day<input type="checkbox" name="all_day" ${e.all_day ? 'checked' : ''}></label>
      <div class="f-row"><label class="f"><span>From</span><input type="date" name="date" required value="${iso(start)}"></label>
        <label class="f timed-only" ${e.all_day ? 'hidden' : ''}><span>Starts</span><input type="time" name="start" value="${fmtT(start)}"></label></div>
      <div class="f-row"><label class="f"><span>To</span><input type="date" name="date_end" required value="${iso(end || start)}"></label>
        <label class="f timed-only" ${e.all_day ? 'hidden' : ''}><span>Ends</span><input type="time" name="end" value="${fmtT(end || start)}"></label></div>
      ${repeatBox(evRule(e), iso(start))}${series ? '<p class="muted small" style="margin-top:-6px">This one repeats. When you save, pick <b>All of them</b> to change the repeat.</p>' : ''}
      <label class="f"><span>🔔 Phone alert</span><select name="remind_mins">${EV_ALERTS.map(([v, l]) => `<option value="${v}" ${String(e.remind_mins ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="remind-only" ${e.remind_mins == null ? 'hidden' : ''}><div class="f-l">Who gets the alert</div><div class="picks" style="margin-bottom:6px">${nudgeWho().map((p) => `<button type="button" class="pick" data-multi="remind_who" data-v="${p.id}" aria-pressed="${remindWho(e).includes(p.id)}"><span class="dot sm" style="background:${esc(p.colour)}"></span>${esc(p.id === S.me ? 'Me' : p.name)}</button>`).join('')}</div>
        <p class="muted small" style="margin:0 0 14px">All-day events alert at 9am. Repeating events alert every time.</p><input type="hidden" name="remind_who" value="${esc(remindWho(e).join(','))}"></div>
      ${visBox(isNew ? visDefault() : e.visible_to, e.owner)}
      <label class="switch">Needs a lift<input type="checkbox" name="needs_lift" ${e.needs_lift ? 'checked' : ''}></label>
      <div class="lift-only" ${e.needs_lift ? '' : 'hidden'}><div class="f-l">⬆️ Who's dropping off</div><div class="picks" style="margin-bottom:14px">${legPick('driver')}</div><input type="hidden" name="driver" value="${esc(e.driver || '')}">
        <div class="f-l">⬇️ Who's picking up</div><div class="picks" style="margin-bottom:14px">${legPick('pickup')}</div><input type="hidden" name="pickup" value="${esc(e.pickup || '')}"></div>
      <label class="f"><span>Where</span><input type="text" name="location" value="${esc(e.location || '')}" placeholder="optional"></label>
      <label class="f"><span>Notes</span><textarea name="notes" placeholder="Kit, money, what to bring">${esc(e.notes || '')}</textarea></label>
      <p class="err" id="evErr" hidden></p>
      <div class="sheet-actions">${isNew ? '' : '<button type="button" class="btn danger" data-act="delEvent">Delete</button>'}<button class="btn" type="submit">Save</button></div>
    </form>`);
    const f = $sheetCard.querySelector('#evForm');
    f.dataset.day = dayS || '';
    f.all_day.addEventListener('change', () => { f.querySelectorAll('.timed-only').forEach((x) => { x.hidden = f.all_day.checked; }); });
    f.needs_lift.addEventListener('change', () => { f.querySelector('.lift-only').hidden = !f.needs_lift.checked; });
    f.remind_mins.addEventListener('change', () => { f.querySelector('.remind-only').hidden = f.remind_mins.value === ''; });
    let lastFrom = f.date.value;
    f.date.addEventListener('change', () => { if (f.date_end.value === lastFrom || f.date_end.value < f.date.value) f.date_end.value = f.date.value; lastFrom = f.date.value; });
    f.start.addEventListener('change', () => { if (f.date_end.value === f.date.value && f.end.value <= f.start.value) { const [h, m] = f.start.value.split(':').map(Number); f.end.value = pad(Math.min(h + 1, 23)) + ':' + pad(m); } });
  }
  function readEvent(f) {
    const ev = { id: f.dataset.id || undefined, title: f.elements.title.value.trim(), all_day: f.all_day.checked, location: f.location.value.trim(), notes: f.notes.value.trim(),
      visible_to: readVis(f), owner: (S.d.events.find((x) => x.id === f.dataset.id) || {}).owner || S.me,
      people: f.people.value ? f.people.value.split(',') : ['family'], needs_lift: f.needs_lift.checked, driver: f.needs_lift.checked ? (f.driver.value || null) : null, pickup: f.needs_lift.checked ? (f.pickup.value || null) : null,
      ...(() => { const r = readRepeat(f); return r && r.freq !== 'none' ? { recurrence: r.freq, rec_interval: r.n, rec_days: r.freq === 'weekly' && r.days.length ? r.days : null, until_date: r.until, rec_count: r.count } : { recurrence: null, rec_interval: null, rec_days: null, until_date: null, rec_count: null }; })(),
      remind_mins: f.remind_mins.value === '' ? null : Number(f.remind_mins.value), remind_who: f.remind_mins.value === '' ? null : (f.remind_who.value ? f.remind_who.value.split(',') : [S.me]) };
    if (ev.all_day) { ev.start_date = f.date.value; ev.end_date = iso(addDays(parse(f.date_end.value || f.date.value), 1)); }
    else {
      const s = new Date(f.date.value + 'T' + (f.start.value || '09:00')); let en = new Date((f.date_end.value || f.date.value) + 'T' + (f.end.value || f.start.value || '10:00'));
      if (en <= s) en = new Date(s.getTime() + 3600e3);
      ev.starts_at = s.toISOString(); ev.ends_at = en.toISOString();
    }
    if (ev.recurrence === undefined) delete ev.recurrence;
    return ev;
  }
  async function saveEvent(f, scope) {
    const ev = readEvent(f);
    // a repeat change only goes to the whole series; editing one date leaves the repeat alone
    if (f.dataset.series && (f.dataset.id || '').startsWith('g:') && scope !== 'all') ['recurrence', 'rec_interval', 'rec_days', 'until_date', 'rec_count'].forEach((k) => delete ev[k]);
    if (!ev.title) return;
    const btns = f.querySelectorAll('button'); btns.forEach((b) => { b.disabled = true; });
    try {
      const r = await cal({ action: 'save', ev, scope: scope || 'one' });
      await load(['events']); closeSheet(); render();
      toast(r && r.local ? 'Saved. It goes to Google once the link is on' : 'Saved to the calendar');
    } catch (e) { const er = f.querySelector('#evErr'); er.textContent = e.message; er.hidden = false; btns.forEach((b) => { b.disabled = false; }); }
  }
  function askScope(title, fn) {
    const html = $sheetCard.innerHTML;
    const box = document.createElement('div');
    box.innerHTML = `<div class="card" style="margin-top:14px"><h3 style="margin-bottom:10px">${title}</h3><div class="sheet-actions" style="margin-top:0"><button type="button" class="btn ghost" data-scope="one">Just this one</button><button type="button" class="btn" data-scope="all">All of them</button></div></div>`;
    const form = $sheetCard.querySelector('form'); form.appendChild(box);
    box.addEventListener('click', (ev) => { const b = ev.target.closest('[data-scope]'); if (b) { box.remove(); fn(b.dataset.scope); } });
    box.scrollIntoView({ behavior: 'smooth', block: 'end' }); void html;
  }
  function liftSheet(e) {
    const leg = (field) => [{ id: '', name: 'Not sorted' }, { id: 'none', name: 'Not needed' }].concat(drivers()).map((p) => `<button type="button" class="pick" data-single="${field}" data-v="${p.id}" aria-pressed="${(e[field] || '') === p.id}">${p.id && p.id !== 'none' ? dot(p.id, true) : ''}${esc(p.name)}</button>`).join('');
    openSheet(`<form id="liftForm" data-ev="${esc(e.id)}"><div class="sheet-head"><h2>Lifts</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <p class="muted">${esc(e.title)}</p>
      <div class="f-l">⬆️ Who's dropping off</div><div class="picks" style="margin-bottom:16px">${leg('driver')}</div><input type="hidden" name="driver" value="${esc(e.driver || '')}">
      <div class="f-l">⬇️ Who's picking up</div><div class="picks" style="margin-bottom:8px">${leg('pickup')}</div><input type="hidden" name="pickup" value="${esc(e.pickup || '')}">
      <p class="err" id="liftErr" hidden></p><div class="sheet-actions"><button class="btn" type="submit">Save</button></div></form>`);
  }

  // ------------------------------------------------------------------ FOOD
  const AISLES = [
    ['Fruit & veg', /\b(apple|banana|grape|orange|satsuma|clementine|pear|berr|strawberr|raspberr|blueberr|melon|lemon|lime|avocado|tomato|potato|onion|garlic|carrot|broccoli|cauliflower|pepper|cucumber|lettuce|salad|spinach|mushroom|courgette|leek|celery|sweetcorn|parsnip|swede|cabbage|sprout|herb|coriander|basil|parsley|ginger|chilli|pineapple|mango|kiwi|plum|peach|nectarine|veg|fruit)/],
    ['Bakery', /\b(bread|loaf|roll|bap|wrap|tortilla|bagel|croissant|crumpet|muffin|pitta|naan|cake|baguette|brioche|teacake|scone)/],
    ['Meat & fish', /\b(chicken|beef|mince|pork|lamb|sausage|bacon|ham|turkey|steak|fish|salmon|cod|tuna|prawn|haddock|gammon|chorizo|meatball|burger|kebab)/],
    ['Dairy & eggs', /\b(milk|cheese|cheddar|mozzarella|butter|yog|yoghurt|yogurt|cream|egg|creme|fromage|lurpak|flora|custard)/],
    ['Chilled', /\b(dip|houmous|hummus|coleslaw|pizza|quiche|pasta sauce fresh|fresh pasta|ready meal|juice|smoothie|lunchable|dairylea)/],
    ['Frozen', /\b(frozen|ice cream|ice lolly|lolly|chips|waffle|fish finger|nugget|peas|ice)\b/],
    ['Cupboard', /\b(pasta|spaghetti|rice|noodle|cereal|weetabix|cornflake|porridge|oats|flour|sugar|oil|vinegar|sauce|ketchup|mayo|mustard|stock|gravy|beans|soup|tin|tinned|jam|honey|peanut|nutella|spread|spice|salt|pepper corns|herbs dried|tea\b|coffee|squash|cordial|baking|stock cube|chopped tomatoes|passata|lentil|chickpea|crackers|oxo|bisto)/],
    ['Snacks & treats', /\b(crisp|biscuit|chocolate|sweet|popcorn|snack|bar|haribo|cookie|treat|nuts)/],
    ['Drinks', /\b(water|cola|coke|lemonade|fanta|pepsi|beer|lager|wine|cider|gin|vodka|prosecco|fizzy|drink)/],
    ['Household', /\b(toilet roll|loo roll|kitchen roll|bin bag|washing|detergent|fairy|bleach|spray|cleaner|sponge|foil|cling|batter(y|ies)|bulb|tablet|dishwasher|fabric|softener|zoflora|cif|tissue)/],
    ['Toiletries & health', /\b(shampoo|conditioner|soap|shower|toothpaste|toothbrush|deodorant|razor|plaster|calpol|paracetamol|ibuprofen|nappy|wipes|sun cream|suncream|vitamin|moistur|lotion|sanitary|tampon|cotton)/],
    ['Pets', /\b(dog|cat|pet|litter)/]
  ];
  const AISLE_ORDER = AISLES.map((a) => a[0]).concat('Other');
  function aisleFor(item) { const s = ' ' + item.toLowerCase(); const hit = AISLES.find(([, re]) => re.test(s)); return hit ? hit[0] : 'Other'; }

  function vFood() {
    const seg = `<div class="seg">${[['shop', 'Tesco list'], ['meals', 'Meal plan'], ['recipes', 'Saved meals']].map(([k, l]) => `<button data-food="${k}" aria-pressed="${S.foodSeg === k}">${l}</button>`).join('')}</div>`;
    return header('Food') + seg + (S.foodSeg === 'meals' ? vMeals() : S.foodSeg === 'recipes' ? vRecipes() : vShop());
  }
  function vShop() {
    const items = S.d.shopping;
    const left = items.filter((i) => !i.done), got = items.filter((i) => i.done);
    const groups = AISLE_ORDER.map((a) => [a, left.filter((i) => (i.aisle || 'Other') === a)]).filter(([, l]) => l.length);
    const onList = new Set(items.map((i) => i.item.toLowerCase()));
    const freq = {}; (S.shopHistory || []).forEach((r) => { const k = r.item.trim(); if (!onList.has(k.toLowerCase())) freq[k] = (freq[k] || 0) + 1; });
    const quick = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k]) => k);
    const row = (i) => sw('shop', i.id, `<div class="row${i.done ? ' done-item' : ''}"><button class="tick${i.done ? ' on' : ''}" data-shop="${i.id}" aria-label="Got it">${ICON.check}</button>
      <div class="grow"><div class="title">${esc(i.item)}${i.qty ? ` <span class="faint">× ${esc(i.qty)}</span>` : ''}</div>${i.meal_day ? `<div class="faint small">for ${dayLabel(parse(i.meal_day)).toLowerCase()}'s tea</div>` : ''}</div>
      <button class="icon-btn" data-shopdel="${i.id}" aria-label="Remove">${ICON.x}</button></div>`);
    return `<form class="add-row" id="shopAdd"><input type="text" name="item" placeholder="Add to the list, e.g. milk ×2" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">Add</button></form>
      ${quick.length ? `<div class="chips">${quick.map((q) => `<button class="pick" data-quick="${esc(q)}">＋ ${esc(q)}</button>`).join('')}</div>` : ''}
      <div class="shop-split"><div class="card">${groups.length ? groups.map(([a, l]) => `<div class="aisle">${esc(a)}</div>${l.map(row).join('')}`).join('') : '<div class="empty">The list is empty. Add things above and they get sorted into Tesco aisles.</div>'}</div>
      ${got.length ? `<div class="trolley"><div class="card-h"><h2>In the trolley (${got.length})</h2><button class="btn sm ghost" data-act="clearShop">Clear</button></div><div class="card">${got.map(row).join('')}</div></div>` : ''}</div>`;
  }
  const SLOTS = [['breakfast', 'Breakfast', '🥣'], ['lunch', 'Lunch', '🥪'], ['tea', 'Tea', '🍽️']];
  const mealPeople = () => { const ids = setting('meal_people', ['anthony', 'zoe', 'stanley', 'shyla']); return ids.map(person).filter((p) => p && p.name); };
  const mealsFor = (ds, slot) => S.d.meals.filter((m) => m.day === ds && m.slot === slot).sort((a, b) => (a.people || []).length - (b.people || []).length);
  function whoText(m) { return !m.people || !m.people.length ? 'Everyone' : m.people.map(personName).join(', '); }
  function slotRows(ds, compact) {
    return SLOTS.map(([slot, label, em]) => {
      const list = mealsFor(ds, slot);
      if (compact && !list.length && slot !== 'tea') return '';
      const covered = new Set(list.some((m) => !m.people || !m.people.length) ? mealPeople().map((p) => p.id) : list.flatMap((m) => m.people || []));
      const missing = list.length ? mealPeople().filter((p) => !covered.has(p.id)) : [];
      return `<div class="slot"><div class="slot-h"><span>${em} ${label}</span><button class="link" data-mealadd="${ds}|${slot}">＋ Add</button></div>
        ${list.length ? list.map((m) => `<button class="dish" data-mealedit="${m.id}"><span class="grow"><b>${esc(m.title)}</b><span class="faint small">${esc(whoText(m))}${m.cook ? ' · Cook: ' + esc(personName(m.cook)) : ''}</span></span></button>`).join('') : `<button class="dish empty-dish" data-mealadd="${ds}|${slot}"><span class="faint">Nothing planned</span></button>`}
        ${missing.length ? `<button class="dish empty-dish" data-mealadd="${ds}|${slot}|${missing.map((p) => p.id).join(',')}"><span class="faint small">Nothing yet for ${esc(missing.map((p) => p.name).join(', '))}</span></button>` : ''}</div>`;
    }).join('');
  }
  function vMeals() {
    const ws = addDays(weekStart(new Date()), 7 * S.mealWeek);
    let days = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i), ds = iso(d);
      days += `<div class="card meal-card${ds === todayS() ? ' today' : ''}"><div class="meal-date"><b>${DAYS_LONG[d.getDay()]}</b> <span class="faint">${d.getDate()} ${MON[d.getMonth()]}</span></div>${slotRows(ds)}</div>`;
    }
    const planned = S.d.meals.filter((m) => m.day >= iso(ws) && m.day <= iso(addDays(ws, 6)));
    return `<div class="weeknav"><button class="icon-btn" data-mweek="-1">${ICON.left}</button><strong>${S.mealWeek === 0 ? 'This week' : S.mealWeek === 1 ? 'Next week' : 'w/c ' + fmtD(ws)}</strong><button class="icon-btn" data-mweek="1">${ICON.right}</button></div>
      ${planned.some((m) => m.ingredients && m.ingredients.length) ? `<button class="btn block" style="margin-bottom:14px" data-act="weekToShop" data-ws="${iso(ws)}">Add this week's ingredients to the Tesco list</button>` : ''}
      <div class="meal-grid">${days}</div>`;
  }
  function mealSheet(ds, slot, id, forWho) {
    const m = (id && S.d.meals.find((x) => x.id === id)) || { day: ds, slot: slot || 'tea', people: forWho || [] };
    const rec = S.d.recipes, ppl = mealPeople(), who = m.people || [];
    openSheet(`<form id="mealForm" data-id="${esc(m.id || '')}">
      <div class="sheet-head"><h2>${m.id ? 'Edit meal' : 'Add a meal'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="f-row"><label class="f"><span>Day</span><input type="date" name="day" required value="${esc(m.day)}"></label>
        <label class="f"><span>Meal</span><select name="slot">${SLOTS.map(([k, l]) => `<option value="${k}" ${m.slot === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="f-l">Who's it for</div><div class="picks" style="margin-bottom:14px"><button type="button" class="pick" data-everyone="people" aria-pressed="${!who.length}">Everyone</button>${ppl.map((p) => `<button type="button" class="pick" data-multi="people" data-v="${p.id}" aria-pressed="${who.includes(p.id)}"><span class="dot sm" style="background:${esc(p.colour)}"></span>${esc(p.name)}</button>`).join('')}</div>
      <input type="hidden" name="people" value="${esc(who.join(','))}">
      ${rec.length ? `<div class="f-l">Pick a saved meal</div><div class="chips">${rec.map((r) => `<button type="button" class="pick" data-recipe="${r.id}">${esc(r.title)}</button>`).join('')}</div>` : ''}
      <label class="f"><span>What are they having</span><input type="text" name="title" required value="${esc(m.title || '')}" placeholder="e.g. Spag bol, fish fingers"></label>
      <label class="f"><span>Ingredients, one per line</span><textarea name="ingredients" placeholder="Mince&#10;Spaghetti&#10;Chopped tomatoes">${esc((m.ingredients || []).join('\n'))}</textarea></label>
      <div class="f-l">Who's making it</div><div class="picks" style="margin-bottom:14px">${[{ id: '', name: 'Not decided' }].concat(S.d.people.filter((p) => p.kind === 'adult')).map((p) => `<button type="button" class="pick" data-single="cook" data-v="${p.id}" aria-pressed="${(m.cook || '') === p.id}">${esc(p.name)}</button>`).join('')}</div>
      <input type="hidden" name="cook" value="${esc(m.cook || '')}">
      <label class="switch">Save to my meals for next time<input type="checkbox" name="save" ${m.id ? '' : 'checked'}></label>
      <label class="switch">Add ingredients to the Tesco list<input type="checkbox" name="toShop"></label>
      <div class="sheet-actions">${m.id ? `<button type="button" class="btn danger" data-act="delMeal" data-id="${m.id}">Remove</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function vRecipes() {
    return `<div class="card">${S.d.recipes.length ? S.d.recipes.map((r) => `<button class="row btnrow" data-editrecipe="${r.id}"><div class="grow"><div class="title">${esc(r.title)}</div><div class="faint small">${(r.ingredients || []).length} ingredients</div></div>${ICON.right.replace('<svg', '<svg width="20" height="20"')}</button>`).join('') : '<div class="empty">Meals you plan get saved here, so next time it\'s one tap.</div>'}</div>
      <button class="btn block ghost" data-editrecipe="">Add a meal</button>`;
  }
  function recipeSheet(id) {
    const r = S.d.recipes.find((x) => x.id === id) || {};
    openSheet(`<form id="recipeForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${r.id ? 'Edit meal' : 'New meal'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Name</span><input type="text" name="title" required value="${esc(r.title || '')}"></label>
      <label class="f"><span>Ingredients, one per line</span><textarea name="ingredients">${esc((r.ingredients || []).join('\n'))}</textarea></label>
      <label class="f"><span>Recipe link</span><input type="url" name="url" value="${esc(r.url || '')}" placeholder="optional"></label>
      ${r.url ? `<p><a href="${esc(r.url)}" target="_blank" rel="noopener">Open recipe</a></p>` : ''}
      <div class="sheet-actions">${r.id ? `<button type="button" class="btn danger" data-act="delRecipe" data-id="${r.id}">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  async function addShop(text, extra) {
    const m = String(text).trim().match(/^(.*?)(?:\s*[x×]\s*(\d+))?$/i);
    const item = (m[1] || '').trim(); if (!item) return;
    if (S.d.shopping.some((s) => !s.done && s.item.toLowerCase() === item.toLowerCase())) return;
    const { error } = await sb.from('fam_shopping').insert(Object.assign({ item: item[0].toUpperCase() + item.slice(1), qty: m[2] || null, aisle: aisleFor(item), added_by: meName() }, extra || {}));
    if (error) toast('Could not add: ' + error.message);
  }
  async function loadShopHistory() { const { data } = await sb.from('fam_shopping').select('item').eq('cleared', true).order('created_at', { ascending: false }).limit(400); S.shopHistory = data || []; }

  // ------------------------------------------------------------------ KIDS
  function choreDays(c, ws) {
    if (c.freq === 'weekly') return [iso(ws)];
    const out = []; for (let i = 0; i < 7; i++) if (!c.days || !c.days.length || c.days.includes(i)) out.push(iso(addDays(ws, i)));
    return out;
  }
  const doneSet = () => new Set(S.d.chore_done.map((d) => d.chore_id + '|' + d.done_on));
  function weekStatus(kid, ws) {
    const ch = S.d.chores.filter((c) => c.kid === kid && c.active && iso(weekStart(new Date(c.created_at))) <= iso(ws));
    const ds = doneSet(); let total = 0, done = 0;
    ch.forEach((c) => choreDays(c, ws).forEach((d) => { total++; if (ds.has(c.id + '|' + d)) done++; }));
    return { total, done, all: total > 0 && done === total };
  }
  function choresToday(kid) {
    const ws = weekStart(new Date()), t = todayS(), ds = doneSet(); let total = 0, done = 0;
    S.d.chores.filter((c) => c.kid === kid && c.active).forEach((c) => { if (c.freq === 'daily' && choreDays(c, ws).includes(t)) { total++; if (ds.has(c.id + '|' + t)) done++; } });
    return { total, done };
  }
  function starBalance(kid) {
    const byId = Object.fromEntries(S.d.chores.map((c) => [c.id, c.stars]));
    return S.d.chore_done.filter((d) => d.kid === kid).reduce((a, d) => a + (byId[d.chore_id] || 0), 0) + S.d.stars.filter((s) => s.kid === kid).reduce((a, s) => a + s.delta, 0);
  }
  function vKids() {
    const ks = kids(); if (!ks.find((k) => k.id === S.kid) && ks[0]) S.kid = ks[0].id;
    const k = person(S.kid), ws = addDays(weekStart(new Date()), 7 * S.kidsWeek), wsS = iso(ws);
    const amount = Number(setting('pocket_money', 5));
    const st = weekStatus(k.id, ws), ds = doneSet();
    const chores = S.d.chores.filter((c) => c.kid === k.id && c.active);
    const todayIdx = (new Date().getDay() + 6) % 7;
    const grid = chores.length ? `<div class="week-grid"><span></span>${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => `<span class="hd${S.kidsWeek === 0 && i === todayIdx ? ' today' : ''}">${l}</span>`).join('')}
      ${chores.map((c) => `<button class="name link" style="text-align:left;color:inherit;padding:0" data-chore="${c.id}">${esc(c.title)}${c.stars ? ` <span class="faint small">${c.stars}⭐</span>` : ''}</button>` +
        (c.freq === 'weekly' ? `<span style="grid-column:span 7;display:flex;align-items:center;gap:8px"><button class="tick${ds.has(c.id + '|' + wsS) ? ' on' : ''}" data-tick="${c.id}" data-d="${wsS}">${ICON.check}</button><span class="faint small">once this week</span></span>`
          : [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = iso(addDays(ws, i)); return choreDays(c, ws).includes(d) ? `<button class="tick${ds.has(c.id + '|' + d) ? ' on' : ''}" data-tick="${c.id}" data-d="${d}" aria-label="${esc(c.title)} ${DAYS[addDays(ws, i).getDay()]}">${ICON.check}</button>` : '<span class="off"></span>'; }).join(''))).join('')}</div>`
      : `<div class="empty">No jobs yet. Add ${esc(k.name)}'s chores and they show up here as a weekly tick chart.</div>`;
    const pct = st.total ? Math.round(st.done / st.total * 100) : 0;
    const paid = S.d.pocket.find((p) => p.kid === k.id && p.week_start === wsS);
    const weekOver = addDays(ws, 7) <= todayD();
    let pocket;
    if (paid) pocket = paid.status === 'paid' ? `<div class="alert good"><span class="ic">💷</span><span><b>${money(paid.amount)} paid</b>by ${esc(paid.paid_by || '')}</span></div>` : `<div class="alert bad"><span class="ic">💷</span><span><b>No pocket money this week</b>Not all jobs were done</span></div>`;
    else if (st.all) pocket = `<div class="alert good"><span class="ic">💷</span><span><b>${money(amount)} earned!</b>Every job done this week.</span></div><button class="btn block" data-pay="${k.id}" data-ws="${wsS}">Mark ${money(amount)} as paid</button>`;
    else if (weekOver && st.total) pocket = `<div class="alert bad"><span class="ic">💷</span><span><b>${st.total - st.done} job${st.total - st.done === 1 ? '' : 's'} missed</b>So no ${money(amount)} this week.</span></div><button class="btn block ghost" data-miss="${k.id}" data-ws="${wsS}">Close the week</button>`;
    else pocket = `<p class="muted small">${money(amount)} pocket money when every job is ticked this week.</p>`;
    const rewards = S.d.rewards.filter((r) => r.active && (!r.kid || r.kid === k.id)).sort((a, b) => a.cost - b.cost);
    const bal = starBalance(k.id);
    const log = S.d.stars.filter((s) => s.kid === k.id).slice(0, 6);

    return header('Kids') + `<div class="seg">${kids().map((x) => `<button data-kidsel="${x.id}" aria-pressed="${x.id === k.id}">${esc(x.name)}</button>`).join('')}</div>
      <div class="card"><div class="kid-head"><div class="big-dot" style="background:${esc(k.colour)}">${esc(k.name[0])}</div><div class="grow"><h2>${esc(k.name)}</h2><div class="muted">${bal} star${bal === 1 ? '' : 's'} to spend</div></div>
        <button class="btn sm pink" data-bonus="${k.id}">＋ Stars</button></div></div>
      <div class="kids-split"><div class="card"><div class="weeknav"><button class="icon-btn" data-kweek="-1">${ICON.left}</button><strong>${S.kidsWeek === 0 ? 'This week' : S.kidsWeek === -1 ? 'Last week' : 'w/c ' + fmtD(ws)}</strong><button class="icon-btn" data-kweek="1" ${S.kidsWeek >= 0 ? 'disabled' : ''}>${ICON.right}</button></div>
        ${grid}${st.total ? `<div class="progress"><i style="width:${pct}%"></i></div><div class="muted small">${st.done} of ${st.total} done</div>` : ''}
        <div style="margin-top:12px">${pocket}</div>
        <button class="btn block ghost" style="margin-top:10px" data-chore="">Add a job</button></div>
      <div><div class="card"><div class="card-h"><h2>Rewards</h2><button class="link" data-reward="">Add</button></div>
        ${rewards.length ? rewards.map((r) => `<div class="row"><div class="grow"><div class="title">${esc(r.title)}</div><div class="faint small">${r.cost} stars${r.kid ? '' : ' · either kid'}</div></div>
          <button class="btn sm ${bal >= r.cost ? '' : 'ghost'}" data-spend="${r.id}" ${bal >= r.cost ? '' : 'disabled'}>Spend</button><button class="icon-btn" data-reward="${r.id}" aria-label="Edit">${ICON.right}</button></div>`).join('') : '<div class="empty">Add treats they can save up for, like a film night or 30 minutes extra screen time.</div>'}</div>
      ${log.length ? `<div class="card"><h2>Star log</h2>${log.map((s) => `<div class="row"><div class="grow"><div class="title">${s.delta > 0 ? '+' : ''}${s.delta} ⭐ ${esc(s.reason || '')}</div><div class="faint small">${fmtD(new Date(s.created_at))}${s.by ? ' · ' + esc(s.by) : ''}</div></div><button class="icon-btn" data-delstar="${s.id}" aria-label="Undo">${ICON.trash}</button></div>`).join('')}</div>` : ''}</div></div>`;
  }
  function choreSheet(id) {
    const c = S.d.chores.find((x) => x.id === id) || { kid: S.kid, freq: 'daily', stars: 1, days: null };
    const dayBtns = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((l, i) => `<button type="button" class="pick" data-multi="days" data-v="${i}" aria-pressed="${!c.days || !c.days.length || c.days.includes(i)}">${l}</button>`).join('');
    openSheet(`<form id="choreForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${c.id ? 'Edit job' : 'New job'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Job</span><input type="text" name="title" required value="${esc(c.title || '')}" placeholder="e.g. Make bed"></label>
      <div class="f-l">For</div><div class="picks" style="margin-bottom:14px">${kids().map((k) => `<button type="button" class="pick" data-single="kid" data-v="${k.id}" aria-pressed="${c.kid === k.id}">${esc(k.name)}</button>`).join('')}</div><input type="hidden" name="kid" value="${esc(c.kid)}">
      <label class="f"><span>How often</span><select name="freq"><option value="daily" ${c.freq === 'daily' ? 'selected' : ''}>On certain days</option><option value="weekly" ${c.freq === 'weekly' ? 'selected' : ''}>Once a week</option></select></label>
      <div class="days-only" ${c.freq === 'weekly' ? 'hidden' : ''}><div class="f-l">Which days</div><div class="picks" style="margin-bottom:14px">${dayBtns}</div></div>
      <input type="hidden" name="days" value="${esc((c.days && c.days.length ? c.days : [0, 1, 2, 3, 4, 5, 6]).join(','))}">
      <label class="f"><span>Stars for each tick</span><input type="number" name="stars" min="0" max="20" value="${c.stars}"></label>
      <div class="sheet-actions">${c.id ? `<button type="button" class="btn danger" data-act="delChore" data-id="${c.id}">Remove</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
    const f = $sheetCard.querySelector('#choreForm'); f.freq.addEventListener('change', () => { f.querySelector('.days-only').hidden = f.freq.value === 'weekly'; });
  }
  function rewardSheet(id) {
    const r = S.d.rewards.find((x) => x.id === id) || { cost: 10, kid: null };
    openSheet(`<form id="rewardForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${r.id ? 'Edit reward' : 'New reward'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Reward</span><input type="text" name="title" required value="${esc(r.title || '')}" placeholder="e.g. Pick the film on Friday"></label>
      <label class="f"><span>Costs (stars)</span><input type="number" name="cost" min="1" max="999" value="${r.cost}"></label>
      <div class="f-l">For</div><div class="picks" style="margin-bottom:14px">${[{ id: '', name: 'Either' }].concat(kids()).map((k) => `<button type="button" class="pick" data-single="kid" data-v="${k.id}" aria-pressed="${(r.kid || '') === k.id}">${esc(k.name)}</button>`).join('')}</div><input type="hidden" name="kid" value="${esc(r.kid || '')}">
      <div class="sheet-actions">${r.id ? `<button type="button" class="btn danger" data-act="delReward" data-id="${r.id}">Remove</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function bonusSheet(kid) {
    openSheet(`<form id="bonusForm" data-kid="${kid}"><div class="sheet-head"><h2>Stars for ${esc(personName(kid))}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="picks" style="margin-bottom:14px">${[1, 2, 3, 5].map((n) => `<button type="button" class="pick" data-single="delta" data-v="${n}" aria-pressed="${n === 1}">+${n} ⭐</button>`).join('')}<button type="button" class="pick" data-single="delta" data-v="-1" aria-pressed="false">−1</button></div>
      <input type="hidden" name="delta" value="1">
      <label class="f"><span>What for</span><input type="text" name="reason" placeholder="e.g. Kind to sister" maxlength="120"></label>
      <div class="sheet-actions"><button class="btn" type="submit">Give stars</button></div></form>`);
  }

  // ------------------------------------------------------------------ HOME
  // ------------------------------------------------------------------ WORK SHIFTS
  // A shift is an ordinary calendar event for one person titled "<Name> working" (plus the shift name),
  // so it lands in the joint Google calendar and existing "Zoe working" entries show up here too.
  const shiftPeople = () => S.d.people.filter((p) => p.kind === 'adult' && p.active);
  const hm = (t) => String(t || '').slice(0, 5);
  function isShift(e, pid) { return !e.all_day && (e.people || []).includes(pid) && String(e.title || '').toLowerCase().startsWith(personName(pid).toLowerCase() + ' working'); }
  function shiftWho() { if (!S.shiftWho) S.shiftWho = shiftPeople().some((p) => p.id === S.me) ? S.me : 'zoe'; return S.shiftWho; }
  function shiftEv(pid, ds, start, end, label, notes) {
    const s0 = new Date(ds + 'T' + start); let e0 = new Date(ds + 'T' + end);
    if (e0 <= s0) e0 = addDays(e0, 1); // overnight shift
    return { title: personName(pid) + ' working' + (label ? ' · ' + label : ''), people: [pid], starts_at: s0.toISOString(), ends_at: e0.toISOString(), all_day: false, notes: notes || '' };
  }
  function vShifts() {
    const who = shiftWho(), p = person(who);
    const types = S.d.shift_types.filter((t) => t.person === who);
    const sel = types.find((t) => t.id === S.shiftType);
    const a = new Date(S.shiftMonth), month = a.getMonth();
    const from = weekStart(new Date(a.getFullYear(), month, 1)), to = addDays(weekStart(new Date(a.getFullYear(), month + 1, 0)), 6);
    const occs = occurrences(from, to).filter((o) => isShift(o.e, who));
    let cells = '';
    for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
      const ds = iso(d), on = occs.filter((o) => o.day === ds), picked = S.shiftSel.includes(ds);
      cells += `<button class="mcell${d.getMonth() !== month ? ' out' : ''}${ds === todayS() ? ' today' : ''}${picked ? ' picked' : ''}" data-shiftday="${ds}">
        <span class="mnum">${d.getDate()}</span>${on.map((o) => `<i style="background:${esc(p.colour)}">${fmtT(o.start)}</i>`).join('')}${picked && sel ? `<i class="pend">${esc(hm(sel.starts))}</i>` : ''}</button>`;
    }
    const upcoming = occurrences(todayD(), addDays(todayD(), 60)).filter((o) => isShift(o.e, who)).slice(0, 8);
    const hint = sel ? `Tap each day ${esc(p.name)} is on <b>${esc(sel.name)}</b> (${hm(sel.starts)}–${hm(sel.ends)}), then tap Add.` : types.length ? 'Pick a shift type, then tap the days. Or tap an empty day for a one-off.' : `Add ${esc(p.name)}'s shift types first, like "Late 17:00–23:55".`;
    return `<h1 style="margin-bottom:14px">Work shifts</h1>
      <div class="seg">${shiftPeople().map((x) => `<button data-shiftwho="${x.id}" aria-pressed="${x.id === who}">${esc(x.name)}</button>`).join('')}</div>
      <div class="card"><div class="card-h"><h2>Shift types</h2><button class="link" data-stypeedit="">＋ New</button></div>
        ${types.length ? `<div class="picks">${types.map((t) => `<button class="pick" data-stype="${t.id}" aria-pressed="${t.id === S.shiftType}">${esc(t.name)} <span class="faint small">${hm(t.starts)}–${hm(t.ends)}</span></button>`).join('')}</div>
        <p class="muted small" style="margin:10px 0 0">${hint}</p>${types.length ? `<p style="margin:6px 0 0"><button class="link" data-act="editTypes">Edit shift types</button></p>` : ''}` : `<p class="muted small" style="margin:0">${hint}</p>`}</div>
      <div class="weeknav calnav"><button class="icon-btn" data-shiftmove="-1" aria-label="Previous month">${ICON.left}</button><strong>${MON_LONG[month]} ${a.getFullYear()}</strong><button class="icon-btn" data-shiftmove="1" aria-label="Next month">${ICON.right}</button></div>
      <div class="month"><div class="mhead">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => `<span>${x}</span>`).join('')}</div><div class="mgrid">${cells}</div></div>
      ${S.shiftSel.length && sel ? `<div class="shift-bar"><button class="btn ghost" data-act="clearShiftSel">Clear</button><button class="btn pink" data-act="saveShifts" ${S.shiftSaving ? 'disabled' : ''}>${S.shiftSaving ? 'Adding…' : `Add ${S.shiftSel.length} ${esc(sel.name)} shift${S.shiftSel.length > 1 ? 's' : ''}`}</button></div>` : ''}
      <button class="btn block ghost" data-act="oneShift">＋ One-off shift</button>
      <div class="section-title">Coming up for ${esc(p.name)}</div>
      <div class="card">${upcoming.length ? upcoming.map((o) => `<button class="row btnrow" data-ev="${esc(o.e.id)}" data-day="${o.day}"><div class="grow"><div class="title">${dayLabel(o.start)} · ${fmtT(o.start)}–${fmtT(o.end)}</div><div class="faint small">${esc(o.e.title)}</div></div></button>`).join('') : '<div class="empty">No shifts in the next two months.</div>'}</div>`;
  }
  function shiftTypeSheet(id) {
    const t = S.d.shift_types.find((x) => x.id === id) || { person: shiftWho(), starts: '09:00', ends: '17:00' };
    openSheet(`<form id="stypeForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${t.id ? 'Edit shift type' : 'New shift type'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <p class="muted">For ${esc(personName(t.person))}</p>
      <label class="f"><span>Name</span><input type="text" name="name" required maxlength="30" value="${esc(t.name || '')}" placeholder="e.g. Late, Early, Long day, Night"></label>
      <div class="f-row"><label class="f"><span>Starts</span><input type="time" name="starts" required value="${hm(t.starts)}"></label><label class="f"><span>Ends</span><input type="time" name="ends" required value="${hm(t.ends)}"></label></div>
      <p class="muted small">If it ends after midnight, just put the finish time. The app knows it runs into the next day.</p>
      <div class="sheet-actions">${t.id ? `<button type="button" class="btn danger" data-act="delSType" data-id="${t.id}">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function editTypesSheet() {
    const types = S.d.shift_types.filter((t) => t.person === shiftWho());
    openSheet(`<div class="sheet-head"><h2>${esc(personName(shiftWho()))}'s shift types</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="card">${types.map((t) => `<button class="row btnrow" data-stypeedit="${t.id}"><div class="grow"><div class="title">${esc(t.name)}</div><div class="faint small">${hm(t.starts)}–${hm(t.ends)}</div></div></button>`).join('')}</div>
      <button class="btn block ghost" data-stypeedit="">＋ New shift type</button>`);
  }
  function oneShiftSheet(ds) {
    const who = shiftWho(), types = S.d.shift_types.filter((t) => t.person === who);
    openSheet(`<form id="oneShiftForm"><div class="sheet-head"><h2>One-off shift</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="f-l">Whose shift</div><div class="picks" style="margin-bottom:14px">${shiftPeople().map((x) => `<button type="button" class="pick" data-single="who" data-v="${x.id}" aria-pressed="${x.id === who}">${esc(x.name)}</button>`).join('')}</div><input type="hidden" name="who" value="${esc(who)}">
      <label class="f"><span>Date</span><input type="date" name="date" required value="${esc(ds || todayS())}"></label>
      ${types.length ? `<div class="f-l">Fill in from a shift type</div><div class="picks" style="margin-bottom:14px">${types.map((t) => `<button type="button" class="pick" data-filltype="${t.id}">${esc(t.name)}</button>`).join('')}</div>` : ''}
      <input type="hidden" name="label" value="">
      <div class="f-row"><label class="f"><span>Starts</span><input type="time" name="start" required value="09:00"></label><label class="f"><span>Ends</span><input type="time" name="end" required value="17:00"></label></div>
      <label class="f"><span>Notes</span><input type="text" name="notes" placeholder="optional, e.g. covering for someone"></label>
      <p class="err" id="shiftErr" hidden></p>
      <div class="sheet-actions"><button class="btn" type="submit">Add shift</button></div></form>`);
  }


  // ------------------------------------------------------------------ TO-DOS (with sub-tasks, phone alerts, optional calendar entry)
  const TODO_REPEATS = [['none', 'Just once'], ['daily', 'Every day'], ['weekly', 'Every week'], ['fortnightly', 'Every 2 weeks'], ['monthly', 'Every month'], ['yearly', 'Every year']];
  const TODO_ALERTS = [['', 'No alert'], ['0', 'At the due time'], ['30', '30 minutes before'], ['60', '1 hour before'], ['1440', 'The day before'], ['custom', 'Pick a time']];
  const todoDue = (t) => (t.due_on ? new Date(t.due_on + 'T' + (t.due_time ? t.due_time.slice(0, 5) : '09:00')) : null);
  const alertWho = (t) => { const p = t.assignee && person(t.assignee); return p && p.kind === 'adult' ? p.id : S.me; };
  function stepDate(ds, rep) {
    const d = parse(ds);
    if (rep === 'daily') d.setDate(d.getDate() + 1); else if (rep === 'weekly') d.setDate(d.getDate() + 7);
    else if (rep === 'fortnightly') d.setDate(d.getDate() + 14); else if (rep === 'monthly') d.setMonth(d.getMonth() + 1); else d.setFullYear(d.getFullYear() + 1);
    return iso(d);
  }
  function todoMeta(t) {
    const bits = [];
    if (t.assignee) bits.push(`<span class="dot sm" style="background:${esc(person(t.assignee).colour)}"></span>${esc(personName(t.assignee))}`);
    if (t.due_on) { const n = daysBetween(todayD(), parse(t.due_on)); bits.push(`<span style="${!t.done_at && n < 0 ? 'color:var(--red);font-weight:600' : ''}">${n < 0 && !t.done_at ? 'Overdue · ' : ''}${dayLabel(parse(t.due_on))}${t.due_time ? ' ' + t.due_time.slice(0, 5) : ''}</span>`); }
    if (t.repeat !== 'none') bits.push('🔁 ' + ruleText(todoRule(t)).toLowerCase() + (t.rep_count ? ` (${t.rep_done || 0} done)` : ''));
    if (t.alert_at) bits.push('🔔 ' + fmtT(new Date(t.alert_at)));
    if (t.on_calendar) bits.push('📅');
    const st = t.subtasks || []; if (st.length) bits.push(`☑️ ${st.filter((s) => s.done).length}/${st.length}`);
    if (t.done_at) bits.push('Done' + (t.done_by ? ' by ' + esc(t.done_by) : '') + ' ' + dayLabel(new Date(t.done_at)).toLowerCase());
    return bits.join(' · ');
  }
  const todoRow = (t) => sw('todo', t.id, `<div class="row todo-row${t.done_at ? ' done-item' : ''}"><button class="tick${t.done_at ? ' on' : ''}" data-todotick="${t.id}" aria-label="Done">${ICON.check}</button>
    <button class="grow todo-open" data-todo="${t.id}"><div class="title">${esc(t.title)}${lockIcon(t)}</div><div class="faint small todo-meta">${todoMeta(t)}</div></button></div>`);
  function myTodosNow() {
    const ts = todayS();
    return S.d.todos.filter((t) => !t.done_at && t.due_on && t.due_on <= ts && (!t.assignee || t.assignee === S.me || person(t.assignee).kind !== 'adult'));
  }
  function vTodos() {
    const f = S.todoFilter || 'all', ts = todayS();
    let list = S.d.todos.filter((t) => !t.done_at);
    if (f === 'mine') list = list.filter((t) => t.assignee === S.me || (!t.assignee && t.created_by === S.me));
    else if (f !== 'all') list = list.filter((t) => t.assignee === f);
    const by = (a, b) => (a.due_on || '9999') .localeCompare(b.due_on || '9999') || String(a.due_time || '').localeCompare(String(b.due_time || ''));
    list.sort(by);
    const groups = [['Overdue', list.filter((t) => t.due_on && t.due_on < ts)], ['Today', list.filter((t) => t.due_on === ts)],
      ['Coming up', list.filter((t) => t.due_on && t.due_on > ts)], ['Whenever', list.filter((t) => !t.due_on)]].filter(([, l]) => l.length);
    const done = S.d.todos.filter((t) => t.done_at).sort((a, b) => new Date(b.done_at) - new Date(a.done_at)).slice(0, 15);
    const chip = (id, label, col) => `<button class="pick" data-todofilter="${id}" aria-pressed="${f === id}">${col ? `<span class="dot sm" style="background:${col}"></span>` : ''}${esc(label)}</button>`;
    return `<button class="btn block pink" style="margin-bottom:14px" data-todo="">＋ Add a to-do</button>
      <div class="chips">${chip('all', 'Everyone')}${chip('mine', 'Mine')}${S.d.people.filter((p) => p.active && p.kind !== 'pet' && p.id !== 'family').map((p) => chip(p.id, p.name, p.colour)).join('')}</div>
      ${groups.length ? groups.map(([l, g]) => `<div class="section-title">${l}</div><div class="card">${g.map(todoRow).join('')}</div>`).join('') : '<div class="card"><div class="empty">Nothing to do. Suspicious, but well done.</div></div>'}
      ${done.length ? `<div class="section-title">Done</div><div class="card">${done.map(todoRow).join('')}</div>` : ''}`;
  }
  function todoSheet(id) {
    const t = S.d.todos.find((x) => x.id === id) || { assignee: S.me, repeat: 'none', subtasks: [], on_calendar: false };
    const due = todoDue(t);
    let alertSel = '';
    if (t.alert_at) { const mins = due ? Math.round((due - new Date(t.alert_at)) / 60000) : null; alertSel = ['0', '30', '60', '1440'].includes(String(mins)) ? String(mins) : 'custom'; }
    const al = t.alert_at ? new Date(t.alert_at) : new Date(Date.now() + 3600e3);
    const who = [{ id: '', name: 'Anyone', colour: '' }].concat(S.d.people.filter((p) => p.active && p.kind !== 'pet' && p.id !== 'family'));
    openSheet(`<form id="todoForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${t.id ? 'To-do' : 'New to-do'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>What needs doing</span><input type="text" name="title" required maxlength="200" value="${esc(t.title || '')}" placeholder="e.g. Book Buster's jabs"></label>
      <div class="f-l">Who's doing it</div><div class="picks" style="margin-bottom:14px">${who.map((p) => `<button type="button" class="pick" data-single="assignee" data-v="${p.id}" aria-pressed="${(t.assignee || '') === p.id}">${p.colour ? `<span class="dot sm" style="background:${esc(p.colour)}"></span>` : ''}${esc(p.id === S.me ? 'Me' : p.name)}</button>`).join('')}</div><input type="hidden" name="assignee" value="${esc(t.assignee || '')}">
      <div class="f-row"><label class="f"><span>Due</span><input type="date" name="due_on" value="${esc(t.due_on || '')}"></label><label class="f"><span>Time (optional)</span><input type="time" name="due_time" value="${esc(t.due_time ? t.due_time.slice(0, 5) : '')}"></label></div>
      ${repeatBox(todoRule(t), t.due_on || todayS())}
      <label class="f"><span>Phone alert</span><select name="alert">${TODO_ALERTS.map(([v, l]) => `<option value="${v}" ${alertSel === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="f-row todo-custom" ${alertSel === 'custom' ? '' : 'hidden'}><label class="f"><span>Alert date</span><input type="date" name="alert_date" value="${iso(al)}"></label><label class="f"><span>Alert time</span><input type="time" name="alert_time" value="${fmtT(al)}"></label></div>
      <p class="muted small todo-alert-note" ${alertSel ? '' : 'hidden'} style="margin:-6px 0 12px">Buzzes whoever it's for. Kids' to-dos buzz you instead.</p>
      ${visBox(t.id ? t.visible_to : visDefault(), t.owner)}
      <label class="switch">Add to the calendar<input type="checkbox" name="on_calendar" ${t.on_calendar ? 'checked' : ''}></label>
      <p class="muted small" style="margin:-6px 0 14px">Goes on the Dunn Hub and Google calendar on the due date. Needs a due date.</p>
      <div class="f-l">Sub-tasks</div><div class="card subtasks" style="padding:4px 12px;margin-bottom:8px">${(t.subtasks || []).map((s, i) => subRow(s, i)).join('')}</div>
      <button type="button" class="btn sm ghost" style="margin-bottom:14px" data-act="addSub">＋ Add a sub-task</button>
      <label class="f"><span>Notes</span><textarea name="notes" placeholder="Phone numbers, links, anything useful">${esc(t.notes || '')}</textarea></label>
      <p class="err" id="todoErr" hidden></p>
      <div class="sheet-actions">${t.id ? `<button type="button" class="btn danger" data-act="delTodo" data-id="${t.id}">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
    const f = $sheetCard.querySelector('#todoForm');
    f.alert.addEventListener('change', () => { f.querySelector('.todo-custom').hidden = f.alert.value !== 'custom'; f.querySelector('.todo-alert-note').hidden = !f.alert.value; });
  }
  const subRow = (s, i) => `<div class="row sub-row"><button type="button" class="tick${s.done ? ' on' : ''}" data-subtick="${i}">${ICON.check}</button><input type="text" class="sub-text" value="${esc(s.text || '')}" placeholder="Sub-task" maxlength="200"><button type="button" class="icon-btn" data-subdel="${i}" aria-label="Remove">${ICON.x}</button></div>`;
  function readSubs(f) { return [...f.querySelectorAll('.sub-row')].map((r) => ({ text: r.querySelector('.sub-text').value.trim(), done: r.querySelector('.tick').classList.contains('on') })).filter((s) => s.text); }

  // keep the to-do's phone alert in fam_nudges
  async function syncTodoAlert(t) {
    await sb.from('fam_nudges').delete().eq('todo_id', t.id);
    if (!t.alert_at || t.done_at) return;
    const at = new Date(t.alert_at);
    if (t.repeat === 'none' && at < new Date(Date.now() - 60e3)) return;
    const r = todoRule(t), off = t.due_on ? daysBetween(parse(t.due_on), parse(iso(at))) : 0;
    await sb.from('fam_nudges').insert({ todo_id: t.id, visible_to: t.visible_to || null, owner: t.owner || S.me, to_person: alertWho(t), from_person: S.me, message: t.title.slice(0, 300), due_at: at.toISOString(), next_due: at.toISOString(),
      repeat: r.freq, rep_interval: r.n, rep_days: r.freq === 'weekly' && r.days.length ? shiftDays(r.days, off) : null, rep_until: r.until ? iso(addDays(parse(r.until), off)) : null, rep_count: r.count ? Math.max(1, r.count - (t.rep_done || 0)) : null });
  }
  // keep the to-do's calendar entry in step (goes to Google through fam-cal)
  async function syncTodoCal(t) {
    const evs = S.d.events.filter((e) => e.todo_id === t.id).sort((a, b) => String(a.starts_at || a.start_date).localeCompare(String(b.starts_at || b.start_date)));
    const ex = evs[0];
    if (!t.on_calendar || !t.due_on) { if (ex) await cal({ action: 'delete', id: ex.id, scope: ex.series_id ? 'all' : 'one' }); return; }
    const ev = { title: '☑️ ' + t.title, people: [t.assignee || 'family'], notes: t.notes || '', location: '', needs_lift: false, driver: null, pickup: null, todo_id: t.id, visible_to: t.visible_to || null, owner: t.owner || S.me,
      ...(() => { const r = todoRule(t); return r.freq === 'none' ? { recurrence: null } : { recurrence: r.freq, rec_interval: r.n, rec_days: r.freq === 'weekly' && r.days.length ? r.days : null, until_date: r.until, rec_count: r.count ? Math.max(1, r.count - (t.rep_done || 0)) : null }; })() };
    if (t.due_time) { const s = todoDue(t); ev.all_day = false; ev.starts_at = s.toISOString(); ev.ends_at = new Date(s.getTime() + 30 * 60e3).toISOString(); }
    else { ev.all_day = true; ev.start_date = t.due_on; ev.end_date = iso(addDays(parse(t.due_on), 1)); }
    if (ex) { ev.id = ex.id; if (ex.series_id) delete ev.recurrence; }
    await cal({ action: 'save', ev, scope: ex && ex.series_id ? 'all' : 'one' });
  }
  async function saveTodo(f) {
    const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
    const id = f.dataset.id, old = S.d.todos.find((x) => x.id === id);
    const row = { title: v('title'), assignee: v('assignee') || null, due_on: v('due_on') || null, due_time: v('due_time') || null, ...repCols(readRepeat(f)),
      on_calendar: f.on_calendar.checked, notes: v('notes') || null, subtasks: readSubs(f), updated_at: new Date().toISOString(), visible_to: readVis(f) };
    if (!old) row.owner = S.me;
    const err = (m) => { const x = f.querySelector('#todoErr'); x.textContent = m; x.hidden = false; };
    if (row.repeat !== 'none' && !row.due_on) return err('Pick a due date for a repeating to-do. That\'s when it starts.');
    // a new or changed repeat starts again from this due date
    const rk = (x) => JSON.stringify([x.repeat, x.rep_interval, x.rep_days, x.rep_until, x.rep_count, x.due_on]);
    if (!old || rk(old) !== rk(row)) { row.rep_start = row.due_on; row.rep_done = 0; }
    if (row.on_calendar && !row.due_on) return err('Pick a due date to put it on the calendar.');
    const a = v('alert');
    if (a === 'custom') row.alert_at = new Date(v('alert_date') + 'T' + (v('alert_time') || '09:00')).toISOString();
    else if (a !== '') { const due = todoDue(row); if (!due) return err('Pick a due date for the alert, or choose "Pick a time".'); row.alert_at = new Date(due.getTime() - Number(a) * 60e3).toISOString(); }
    else row.alert_at = null;
    let t;
    if (old) { const { data, error } = await sb.from('fam_todos').update(row).eq('id', id).select().single(); if (error) return err(error.message); t = data; }
    else { const { data, error } = await sb.from('fam_todos').insert(Object.assign(row, { created_by: S.me })).select().single(); if (error) return err(error.message); t = data; }
    await syncTodoAlert(t);
    let calMsg = '';
    if (row.on_calendar || (old && old.on_calendar)) { try { await syncTodoCal(t); await load(['events']); } catch (e) { calMsg = ' (calendar: ' + e.message + ')'; } }
    await load(['todos', 'nudges']); closeSheet();
    toast((old ? 'Saved' : 'Added') + (row.alert_at ? ' · alert ' + dayLabel(new Date(row.alert_at)).toLowerCase() + ' ' + fmtT(new Date(row.alert_at)) : '') + calMsg, 3500);
  }
  async function tickTodo(id) {
    const t = S.d.todos.find((x) => x.id === id); if (!t) return;
    if (t.done_at) { await upd('todos', { id }, { done_at: null, done_by: null }); await syncTodoAlert(Object.assign({}, t, { done_at: null })); await load(['nudges']); return; }
    if (t.repeat !== 'none' && t.due_on) {
      const r = todoRule(t), doneN = (t.rep_done || 0) + 1;
      const after = parse(t.due_on) > todayD() ? parse(t.due_on) : todayD();
      const nx = r.count && doneN >= r.count ? null : ruleNext(parse(t.rep_start || t.due_on), Object.assign({}, r, { count: null }), after);
      if (!nx) { // that was the last one
        await upd('todos', { id }, { done_at: new Date().toISOString(), done_by: meName(), rep_done: doneN });
        await sb.from('fam_nudges').delete().eq('todo_id', id); await load(['nudges']); toast('Done ✓ That was the last one'); return;
      }
      const next = iso(nx), shift = daysBetween(parse(t.due_on), nx);
      const patch = { due_on: next, rep_done: doneN, subtasks: (t.subtasks || []).map((s) => ({ text: s.text, done: false })), updated_at: new Date().toISOString() };
      if (t.alert_at) patch.alert_at = addDays(new Date(t.alert_at), shift).toISOString();
      await upd('todos', { id }, patch); await syncTodoAlert(Object.assign({}, t, patch)); await load(['nudges']);
      toast('Done ✓ Next one ' + dayLabel(parse(next)).toLowerCase()); return;
    }
    await upd('todos', { id }, { done_at: new Date().toISOString(), done_by: meName() });
    await sb.from('fam_nudges').delete().eq('todo_id', id); await load(['nudges']);
    toast('Done ✓');
  }


  // ------------------------------------------------------------------ SWIPE: right = edit, left = delete (asks first)
  const sw = (kind, id, inner, day) => `<div class="sw" data-swk="${kind}" data-swid="${esc(id)}"${day ? ` data-swday="${day}"` : ''}><div class="sw-acts"><button type="button" class="sw-a sw-edit" data-swedit>✏️ Edit</button><button type="button" class="sw-a sw-del" data-swdel>🗑️ Delete</button></div><div class="sw-row">${inner}</div></div>`;
  let swOpen = null, swDrag = null, swJustMoved = false;
  const swSet = (el, x, anim) => { const r = el.querySelector('.sw-row'); r.style.transition = anim ? 'transform .2s ease' : 'none'; r.style.transform = x ? `translateX(${x}px)` : ''; el.classList.toggle('sw-l', x < 0); el.classList.toggle('sw-r', x > 0); };
  function swClose() { if (swOpen) { swSet(swOpen, 0, true); swOpen = null; } }
  document.addEventListener('touchstart', (e) => {
    const el = e.target.closest('.sw'); if (!el || e.touches.length > 1) { if (!e.target.closest('.sw-acts')) swClose(); return; }
    if (e.target.closest('.sw-acts')) return;
    if (swOpen && swOpen !== el) swClose();
    const t = e.touches[0], base = el === swOpen ? (el.classList.contains('sw-l') ? -104 : 104) : 0;
    swDrag = { el, x0: t.clientX, y0: t.clientY, base, dx: 0, dir: null };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!swDrag) return; const t = e.touches[0];
    const dx = t.clientX - swDrag.x0, dy = t.clientY - swDrag.y0;
    if (!swDrag.dir) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; swDrag.dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'; }
    if (swDrag.dir !== 'h') return;
    e.preventDefault(); swDrag.dx = dx;
    swSet(swDrag.el, Math.max(-130, Math.min(130, swDrag.base + dx)), false);
  }, { passive: false });
  document.addEventListener('touchend', () => {
    if (!swDrag) return; const { el, dx, base, dir } = swDrag; swDrag = null;
    if (dir !== 'h') return;
    swJustMoved = true; setTimeout(() => { swJustMoved = false; }, 350);
    const x = base + dx;
    if (x < -55) { swSet(el, -104, true); swOpen = el; } else if (x > 55) { swSet(el, 104, true); swOpen = el; } else { swSet(el, 0, true); if (swOpen === el) swOpen = null; }
  });
  // a swipe shouldn't also count as a tap on the item
  document.addEventListener('click', (e) => { if (swJustMoved && e.target.closest('.sw-row')) { e.stopPropagation(); e.preventDefault(); } else if (swOpen && !e.target.closest('.sw-acts')) { if (e.target.closest('.sw') === swOpen) { e.stopPropagation(); e.preventDefault(); } swClose(); } }, true);

  function confirmSheet(title, sub, choices) {
    S.confirmFns = choices.map((c) => c.fn);
    openSheet(`<div class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>${sub ? `<p class="muted" style="margin-top:-6px">${esc(sub)}</p>` : ''}
      <div class="confirm-btns">${choices.map((c, i) => `<button type="button" class="btn block ${c.cls || ''}" data-confirm="${i}">${esc(c.label)}</button>`).join('')}<button type="button" class="btn block ghost" data-close>Cancel</button></div>`);
  }
  async function swAction(el, act) {
    const k = el.dataset.swk, id = el.dataset.swid; swClose();
    if (k === 'ev') {
      const e = S.d.events.find((x) => x.id === id); if (!e) return;
      if (act === 'edit') return eventSheet(e, el.dataset.swday);
      const go = async (scope) => { try { await cal({ action: 'delete', id, scope }); await load(['events']); closeSheet(); toast('Deleted'); } catch (er) { toast(er.message); } };
      if (e.series_id && id.startsWith('g:')) return confirmSheet(`Delete "${e.title}"?`, 'This one repeats.', [{ label: 'Just this one', cls: 'danger', fn: () => go('one') }, { label: 'Every one', cls: 'danger', fn: () => go('all') }]);
      return confirmSheet(`Delete "${e.title}"?`, 'It comes off the Google calendar too.', [{ label: 'Delete', cls: 'danger', fn: () => go('one') }]);
    }
    if (k === 'todo') {
      const td = S.d.todos.find((x) => x.id === id); if (!td) return;
      if (act === 'edit') return todoSheet(id);
      return confirmSheet(`Delete "${td.title}"?`, '', [{ label: 'Delete', cls: 'danger', fn: async () => { await deleteTodo(id); closeSheet(); toast('Deleted'); } }]);
    }
    if (k === 'shop') {
      const it = S.d.shopping.find((x) => x.id === id); if (!it) return;
      if (act === 'edit') return shopSheet(it);
      return confirmSheet(`Take "${it.item}" off the list?`, '', [{ label: 'Remove', cls: 'danger', fn: async () => { await sb.from('fam_shopping').delete().eq('id', id); await load(['shopping']); closeSheet(); } }]);
    }
    if (k === 'nudge') {
      const n = S.d.nudges.find((x) => x.id === id); if (!n) return;
      if (act === 'edit') return nudgeEditSheet(n);
      return confirmSheet(`Delete "${n.message}"?`, '', [{ label: 'Delete', cls: 'danger', fn: async () => { await del('nudges', { id }); closeSheet(); toast('Deleted'); } }]);
    }
    if (k === 'rem') {
      const r = S.d.reminders.find((x) => x.id === id); if (!r) return;
      if (act === 'edit') return remSheet(id);
      return confirmSheet(`Delete "${r.title}"?`, '', [{ label: 'Delete', cls: 'danger', fn: async () => { await del('reminders', { id }); closeSheet(); toast('Deleted'); } }]);
    }
  }
  async function deleteTodo(id) {
    const td = S.d.todos.find((x) => x.id === id);
    if (td && td.on_calendar) { try { await syncTodoCal(Object.assign({}, td, { on_calendar: false })); } catch (e) { /* calendar tidy is best effort */ } }
    await del('todos', { id }); await load(['nudges', 'events']);
  }
  function shopSheet(it) {
    openSheet(`<form id="shopEditForm" data-id="${esc(it.id)}"><div class="sheet-head"><h2>Edit item</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Item</span><input type="text" name="item" required maxlength="120" value="${esc(it.item)}"></label>
      <label class="f"><span>How many (optional)</span><input type="text" name="qty" maxlength="30" value="${esc(it.qty || '')}" placeholder="e.g. 2"></label>
      <label class="f"><span>Aisle</span><select name="aisle">${AISLE_ORDER.map((a) => `<option ${(it.aisle || 'Other') === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
      <div class="sheet-actions"><button class="btn" type="submit">Save</button></div></form>`);
  }
  function nudgeEditSheet(n) {
    const due = new Date(n.next_due);
    openSheet(`<form id="nudgeEditForm" data-id="${esc(n.id)}"><div class="sheet-head"><h2>Edit reminder</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="f-l">Who for</div><div class="picks" style="margin-bottom:14px">${nudgeWho().map((p) => `<button type="button" class="pick" data-single="to" data-v="${p.id}" aria-pressed="${p.id === n.to_person}"><span class="dot sm" style="background:${esc(p.colour)}"></span>${esc(p.id === S.me ? 'Me' : p.name)}</button>`).join('')}</div><input type="hidden" name="to" value="${esc(n.to_person)}">
      <label class="f"><span>Reminder</span><input type="text" name="message" required maxlength="300" value="${esc(n.message)}"></label>
      <div class="f-row"><label class="f"><span>Date</span><input type="date" name="date" value="${iso(due)}"></label><label class="f"><span>Time</span><input type="time" name="time" value="${fmtT(due)}"></label></div>
      ${repeatBox(nudgeRule(n), iso(due))}
      ${visBox(n.visible_to, n.owner || n.from_person)}
      <p class="muted small">Changing the time to later sets it to go off again.</p>
      <div class="sheet-actions"><button class="btn pink" type="submit">Save</button></div></form>`);
  }

  // ------------------------------------------------------------------ REMINDERS FOR EACH OTHER (phone alerts)
  const REPEATS = [['none', 'Just once'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']];
  const nudgeWho = () => S.d.people.filter((p) => p.kind === 'adult' && p.active);
  // shown to the person when it's gone off (or is due) and not yet ticked off
  function nudgesForMe() {
    const now = Date.now();
    return S.d.nudges.filter((n) => !n.todo_id && n.to_person === S.me && !n.done_at && (n.last_sent_at || new Date(n.next_due).getTime() <= now))
      .map((n) => (n.repeat !== 'none' && n.last_sent_at ? Object.assign({}, n, { next_due: n.last_sent_at }) : n));
  }
  function nudgeStatus(n) {
    const due = new Date(n.next_due);
    if (n.done_at) return `✅ Done${n.done_by ? ' by ' + esc(n.done_by) : ''} ${dayLabel(new Date(n.done_at)).toLowerCase()} ${fmtT(new Date(n.done_at))}`;
    if (n.repeat !== 'none') return `${esc(ruleText(nudgeRule(n)))} · next ${dayLabel(due).toLowerCase()} ${fmtT(due)}`;
    if (n.last_sent_at) return `Sent ${dayLabel(new Date(n.last_sent_at)).toLowerCase()} ${fmtT(new Date(n.last_sent_at))} · not done yet`;
    return `Goes off ${dayLabel(due).toLowerCase()} at ${fmtT(due)}`;
  }
  async function nudgeFn(body) {
    const { data, error } = await sb.functions.invoke('fam-nudge', { body });
    if (error) { let msg = error.message; try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* keep */ } throw new Error(msg); }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  async function checkAlerts() {
    S.alerts = { state: 'checking' };
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { S.alerts = { state: isIOS && !standalone ? 'homescreen' : 'unsupported' }; return; }
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 5000))]);
      if (!reg) { S.alerts = { state: isIOS && !standalone ? 'homescreen' : 'off' }; return; }
      const sub = await reg.pushManager.getSubscription();
      if (!sub || Notification.permission !== 'granted') { S.alerts = { state: 'off', blocked: Notification.permission === 'denied' }; return; }
      const r = await nudgeFn({ kind: 'status', endpoint: sub.endpoint });
      S.alerts = r.person ? { state: 'on', person: r.person, sub } : { state: 'off', sub };
    } catch (e) { S.alerts = { state: 'off', err: e.message }; } finally { if (S.tab === 'home' && S.sub === 'nudges') render(); }
  }
  const b64u = (s) => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
  async function alertsOn() {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Alerts are blocked. Allow notifications for Dunn Hub in your phone settings.'); return; }
      const reg = await navigator.serviceWorker.ready;
      // always start a fresh sign-up: iPhone quietly kills the old one if notifications were switched off in Settings
      const old = await reg.pushManager.getSubscription();
      if (old) { try { await nudgeFn({ kind: 'unsubscribe', endpoint: old.endpoint }); } catch (e) { /* gone */ } try { await old.unsubscribe(); } catch (e) { /* gone */ } }
      const k = await nudgeFn({ kind: 'key' });
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(k.key) });
      await nudgeFn({ kind: 'subscribe', person: S.me, sub: sub.toJSON() });
      S.alerts = { state: 'on', person: S.me, sub }; render(); toast('Alerts on for ' + meName() + ' on this phone');
    } catch (e) { toast('Could not turn on alerts: ' + e.message); }
  }
  function vNudges() {
    if (!S.alerts) checkAlerts();
    const a = S.alerts || { state: 'checking' };
    const card = a.state === 'on'
      ? `<div class="alert good"><span class="ic">📲</span><span style="flex:1"><b>Alerts are on for ${esc(personName(a.person))}</b>This phone buzzes when someone sends ${esc(personName(a.person))} a reminder.${a.person !== S.me ? ` <button class="link" data-act="alertsOn">Switch to ${esc(meName())}</button>` : ''}</span></div>
         <p style="margin:-4px 0 14px"><button class="link" data-act="alertsTest">Send a test</button> · <button class="link" data-act="alertsOff">Turn off on this phone</button></p>`
      : a.state === 'homescreen' ? `<div class="alert warn"><span class="ic">📲</span><span><b>Add Dunn Hub to your home screen first</b>iPhones only allow alerts from apps on the home screen. In Safari tap Share, then Add to Home Screen, open it from there and come back here.</span></div>`
      : a.state === 'unsupported' ? `<div class="alert warn"><span class="ic">📲</span><span><b>This browser can't do alerts</b>Open Dunn Hub from your phone's home screen to get them.</span></div>`
      : a.state === 'checking' ? '<p class="muted">Checking alerts on this phone…</p>'
      : `<div class="alert info"><span class="ic">📲</span><span style="flex:1"><b>Turn on alerts for ${esc(meName())}</b>So reminders sent to you make this phone buzz, even when Dunn Hub is closed.</span></div><button class="btn block" style="margin-bottom:14px" data-act="alertsOn">Turn on alerts on this phone</button>`;
    const mine = S.d.nudges.filter((n) => !n.todo_id && n.to_person === S.me).sort((x, y) => (!!x.done_at - !!y.done_at) || new Date(x.next_due) - new Date(y.next_due));
    const sent = S.d.nudges.filter((n) => !n.todo_id && n.from_person === S.me && n.to_person !== S.me).sort((x, y) => (!!x.done_at - !!y.done_at) || new Date(x.next_due) - new Date(y.next_due));
    const row = (n, forMe) => sw('nudge', n.id, `<div class="row"><div class="grow"><div class="title">${esc(n.message)}</div><div class="faint small">${forMe ? (n.from_person && n.from_person !== n.to_person ? 'From ' + esc(personName(n.from_person)) + ' · ' : '') : 'To ' + esc(personName(n.to_person)) + ' · '}${nudgeStatus(n)}</div></div>
      ${forMe && !n.done_at ? `<button class="btn sm" data-nudgedone="${n.id}">Done</button>` : ''}<button class="icon-btn" data-nudgedel="${n.id}" aria-label="Delete">${ICON.trash}</button></div>`);
    const seg = `<div class="seg">${[['todo', 'To-dos'], ['rem', 'Reminders']].map(([k, l]) => `<button data-todoseg="${k}" aria-pressed="${S.todoSeg === k}">${l}</button>`).join('')}</div>`;
    if (S.todoSeg !== 'rem') return `<h1 style="margin-bottom:14px">To-dos &amp; Reminders</h1>${seg}${a.state === 'on' || a.state === 'checking' ? '' : card}${vTodos()}`;
    return `<h1 style="margin-bottom:14px">To-dos &amp; Reminders</h1>${seg}${card}
      <button class="btn block pink" style="margin-bottom:18px" data-act="newNudge">＋ Send someone a reminder</button>
      <div class="section-title">For ${esc(meName())}</div><div class="card">${mine.length ? mine.map((n) => row(n, true)).join('') : '<div class="empty">Nothing for you right now.</div>'}</div>
      <div class="section-title">You've sent</div><div class="card">${sent.length ? sent.map((n) => row(n, false)).join('') : '<div class="empty">Send Zoe or Nana a reminder and you\'ll see here when they\'ve done it.</div>'}</div>`;
  }
  function nudgeSheet() {
    const to = nudgeWho().find((p) => p.id !== S.me) || nudgeWho()[0];
    const t = new Date(), at6 = new Date(t); at6.setHours(18, 0, 0, 0);
    const quick = [['now', 'Now'], ['1h', 'In 1 hour'], ['tonight', at6 > t ? 'Tonight 6pm' : 'Tomorrow 6pm'], ['tomorrow', 'Tomorrow 9am'], ['pick', 'Pick a time']];
    const later = new Date(t.getTime() + 3600e3);
    openSheet(`<form id="nudgeForm"><div class="sheet-head"><h2>Send a reminder</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="f-l">Who for</div><div class="picks" style="margin-bottom:14px">${nudgeWho().map((p) => `<button type="button" class="pick" data-single="to" data-v="${p.id}" aria-pressed="${p.id === to.id}"><span class="dot sm" style="background:${esc(p.colour)}"></span>${esc(p.id === S.me ? 'Me' : p.name)}</button>`).join('')}</div><input type="hidden" name="to" value="${esc(to.id)}">
      <label class="f"><span>Reminder</span><input type="text" name="message" required maxlength="300" placeholder="e.g. Pick up Buster's food"></label>
      <div class="f-l">When</div><div class="picks" style="margin-bottom:14px">${quick.map(([k, l]) => `<button type="button" class="pick" data-nudgewhen="${k}" aria-pressed="${k === 'now'}">${l}</button>`).join('')}</div><input type="hidden" name="when" value="now">
      <div class="f-row nudge-pick" hidden><label class="f"><span>Date</span><input type="date" name="date" value="${iso(later)}"></label><label class="f"><span>Time</span><input type="time" name="time" value="${fmtT(later)}"></label></div>
      ${repeatBox(normRule('none'), todayS())}
      ${visBox(visDefault(), S.me)}
      <p class="err" id="nudgeErr" hidden></p>
      <div class="sheet-actions"><button class="btn pink" type="submit">Send reminder</button></div></form>`);
  }
  function nudgeWhen(f) {
    const t = new Date(), k = f.elements.when.value;
    if (k === 'now') return t;
    if (k === '1h') return new Date(t.getTime() + 3600e3);
    if (k === 'tonight') { const d = new Date(t); d.setHours(18, 0, 0, 0); if (d <= t) d.setDate(d.getDate() + 1); return d; }
    if (k === 'tomorrow') { const d = new Date(t); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; }
    return new Date(f.elements.date.value + 'T' + (f.elements.time.value || '09:00'));
  }

  const HOME = [
    ['nudges', '☑️', 'To-dos & Reminders', () => { const n = nudgesForMe().length + myTodosNow().length; const open = S.d.todos.filter((t) => !t.done_at).length; return n ? n + ' for you now' : open ? open + ' to-do' + (open > 1 ? 's' : '') + ' open' : 'Jobs and nudges'; }],
    ['shifts', '💼', 'Work shifts', () => { const o = occurrences(todayD(), addDays(todayD(), 30)).find((x) => shiftPeople().some((p) => isShift(x.e, p.id))); return o ? o.e.title.split(' working')[0] + ' ' + dayLabel(o.start).toLowerCase() + ' ' + fmtT(o.start) : 'Add the rota'; }],
    ['notices', '📌', 'Noticeboard', () => { const n = S.d.notices.length; return n ? n + ' note' + (n > 1 ? 's' : '') : 'Leave a note'; }],
    ['school', '🏫', 'School', () => { const n = S.d.school.filter((s) => (s.ends_on || s.starts_on) >= todayS()).length; return n + ' coming up'; }],
    ['bins', '🗑️', 'Bins', () => { const b = S.d.bins.map((x) => ({ x, d: nextBin(x) })).sort((a, c) => a.d - c.d)[0]; return b ? b.x.label + ' ' + dayLabel(b.d).toLowerCase() : 'Set up bin days'; }],
    ['reminders', '🔔', 'Car & renewals', () => { const r = S.d.reminders[0]; return r ? r.title + ' ' + fmtD(parse(r.due_on)) : 'MOT, insurance, tax'; }],
    ['birthdays', '🎂', 'Birthdays', () => { const b = S.d.birthdays.map((x) => ({ x, n: nextBirthday(x) })).sort((a, c) => a.n.days - c.n.days)[0]; return b ? b.x.name + ' ' + inDays(b.n.days) : 'Add the family'; }],
    ['countdowns', '⏳', 'Countdowns', () => { const c = S.d.countdowns.filter((x) => x.on_date >= todayS())[0]; return c ? daysBetween(todayD(), parse(c.on_date)) + ' days to ' + c.title : 'Holidays, trips'; }],
    ['scores', '⚽', 'Scores', () => (window.SCORES ? window.SCORES.tile() : 'Fixtures, results, tables')],
    ['contacts', '📞', 'Contacts', () => S.d.contacts.length + ' saved'],
    ['jobtown', '🏙️', 'Job Town', () => 'Shyla and Stanley\'s iPads'],
    ['settings', '⚙️', 'Settings', () => 'People, logins, Google']
  ];
  function vHome() {
    if (S.sub) return `<button class="back" data-home="">${ICON.left.replace('<svg', '<svg width="20" height="20"')}More</button>` + ({ nudges: vNudges, shifts: vShifts, notices: vNotices, school: vSchool, bins: vBins, reminders: vReminders, birthdays: vBirthdays, countdowns: vCountdowns, scores: () => (window.SCORES ? window.SCORES.view() : ''), contacts: vContacts, settings: vSettings }[S.sub] || (() => ''))();
    return header('More') + `<div class="tiles">${HOME.filter(([k]) => !viewerLimited() || ['nudges', 'notices', 'scores', 'settings'].includes(k)).map(([k, em, l, sub]) => `<button class="tile" data-home="${k}"><span class="em">${em}</span><span><b>${l}</b><small>${esc(sub())}</small></span></button>`).join('')}</div>`;
  }
  function listCard(title, addAttr, items, emptyMsg) {
    return `<div class="card-h"><h1>${title}</h1><button class="btn sm" ${addAttr}>＋ Add</button></div><div class="card">${items.length ? items.join('') : `<div class="empty">${emptyMsg}</div>`}</div>`;
  }
  function vNotices() {
    return `<h1 style="margin-bottom:14px">Noticeboard</h1><form id="noticeAdd" class="card"><textarea name="body" placeholder="Leave a note…" required maxlength="500" style="min-height:70px"></textarea>${visBox(visDefault(), S.me)}<div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn sm" type="submit">Post</button></div></form>
      ${S.d.notices.map((n) => `<div class="card" style="padding:12px 14px"><div style="display:flex;gap:10px"><div class="grow" style="flex:1;white-space:pre-wrap">${n.pinned ? '📌 ' : ''}${esc(n.body)}${lockIcon(n)}</div>
        <button class="icon-btn" data-pin="${n.id}" aria-label="Pin">${n.pinned ? '📌' : '📍'}</button><button class="icon-btn" data-delnotice="${n.id}" aria-label="Delete">${ICON.trash}</button></div>
        <div class="faint small">${esc(n.author || '')} · ${fmtD(new Date(n.created_at))}</div></div>`).join('')}`;
  }
  const SCHOOL_KINDS = [['non_uniform', '👕 Non-uniform'], ['inset', '🏫 Inset day'], ['holiday', '🎉 Holiday'], ['trip', '🚌 Trip'], ['event', '⭐ Event'], ['note', '📌 Note']];
  function vSchool() {
    const up = S.d.school.filter((s) => (s.ends_on || s.starts_on) >= todayS());
    return listCard('School', 'data-school=""', up.map((s) => { const k = SCHOOL_KINDS.find((x) => x[0] === s.kind); return `<button class="row btnrow" data-school="${s.id}"><div class="grow"><div class="title">${esc(s.title)}</div><div class="faint small">${k ? k[1] : ''} · ${fmtD(parse(s.starts_on))}${s.ends_on && s.ends_on !== s.starts_on ? ' – ' + fmtD(parse(s.ends_on)) : ''} · ${(s.people || []).map(personName).join(' & ')}</div></div></button>`; }), 'Add non-uniform days, inset days, trips and anything from the school newsletter.') +
      '<p class="muted small">Greatham follows the Hampshire term dates. Inset days are set by the school, so add those from the newsletter.</p>';
  }
  function schoolSheet(id) {
    const s = S.d.school.find((x) => x.id === id) || { kind: 'non_uniform', people: kids().map((k) => k.id), starts_on: iso(addDays(todayD(), 1)) };
    openSheet(`<form id="schoolForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${s.id ? 'School notice' : 'New school notice'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="picks" style="margin-bottom:14px">${SCHOOL_KINDS.map(([k, l]) => `<button type="button" class="pick" data-single="kind" data-v="${k}" aria-pressed="${s.kind === k}">${l}</button>`).join('')}</div><input type="hidden" name="kind" value="${esc(s.kind)}">
      <label class="f"><span>Title</span><input type="text" name="title" required value="${esc(s.title || '')}" placeholder="e.g. Non-uniform day, bring £1"></label>
      <div class="f-l">For</div><div class="picks" style="margin-bottom:14px">${kids().map((k) => `<button type="button" class="pick" data-multi="people" data-v="${k.id}" aria-pressed="${(s.people || []).includes(k.id)}">${esc(k.name)}</button>`).join('')}</div><input type="hidden" name="people" value="${esc((s.people || []).join(','))}">
      <div class="f-row"><label class="f"><span>Date</span><input type="date" name="starts_on" required value="${esc(s.starts_on)}"></label><label class="f"><span>Until (optional)</span><input type="date" name="ends_on" value="${esc(s.ends_on || '')}"></label></div>
      <label class="f"><span>Notes</span><textarea name="notes" placeholder="What to bring, money, times">${esc(s.notes || '')}</textarea></label>
      <div class="sheet-actions">${s.id ? `<button type="button" class="btn danger" data-act="delSchool" data-id="${s.id}">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function vBins() {
    const items = S.d.bins.map((b) => ({ b, d: nextBin(b) })).sort((a, c) => a.d - c.d).map(({ b, d }) => `<button class="row btnrow" data-bin="${b.id}"><span class="dot" style="background:${esc(b.colour)}"></span><div class="grow"><div class="title">${esc(b.label)}</div><div class="faint small">Next ${dayLabel(d).toLowerCase()} · every ${b.every_weeks === 1 ? 'week' : b.every_weeks + ' weeks'}</div></div></button>`);
    return listCard('Bins', 'data-bin=""', items, 'Add each bin with its next collection date and how often it goes. The app works out every date after that and reminds you the night before.') +
      '<p class="muted small">Not sure of your days? <a href="https://www.easthants.gov.uk/bin-collections/find-your-bin-calendar" target="_blank" rel="noopener">Find your East Hampshire bin calendar</a>. Food waste goes every week.</p>';
  }
  function binSheet(id) {
    const b = S.d.bins.find((x) => x.id === id) || { colour: '#3a3f4b', every_weeks: 2, next_on: iso(addDays(todayD(), 1)) };
    const cols = [['#3a3f4b', 'Black'], ['#2f9e5b', 'Green'], ['#3b6fe0', 'Blue'], ['#8a5a2b', 'Brown'], ['#9a9fab', 'Grey'], ['#e08a1e', 'Caddy']];
    openSheet(`<form id="binForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${b.id ? 'Edit bin' : 'Add a bin'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Which bin</span><input type="text" name="label" required value="${esc(b.label || '')}" placeholder="e.g. Recycling, Rubbish, Food caddy, Glass"></label>
      <div class="f-l">Colour</div><div class="picks" style="margin-bottom:14px">${cols.map(([c, l]) => `<button type="button" class="pick" data-single="colour" data-v="${c}" aria-pressed="${b.colour === c}"><span class="dot sm" style="background:${c}"></span>${l}</button>`).join('')}</div><input type="hidden" name="colour" value="${esc(b.colour)}">
      <div class="f-row"><label class="f"><span>Next collection</span><input type="date" name="next_on" required value="${esc(b.next_on)}"></label>
      <label class="f"><span>How often</span><select name="every_weeks">${[1, 2, 3, 4].map((n) => `<option value="${n}" ${b.every_weeks === n ? 'selected' : ''}>Every ${n === 1 ? 'week' : n + ' weeks'}</option>`).join('')}</select></label></div>
      <div class="sheet-actions">${b.id ? `<button type="button" class="btn danger" data-act="delBin" data-id="${b.id}">Remove</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  const REM_KINDS = [['mot', '🔧', 'MOT'], ['insurance', '🛡️', 'Car insurance'], ['tax', '🚗', 'Car tax'], ['service', '🛠️', 'Car service'], ['breakdown', '🚨', 'Breakdown cover'], ['home', '🏠', 'Home insurance'], ['boiler', '🔥', 'Boiler service'], ['tv', '📺', 'TV licence'], ['passport', '🛂', 'Passport'], ['other', '🔔', 'Other']];
  const remIcon = (k) => (REM_KINDS.find((x) => x[0] === k) || REM_KINDS[REM_KINDS.length - 1])[1];
  function vReminders() {
    const items = S.d.reminders.map((r) => { const n = daysBetween(todayD(), parse(r.due_on)); return sw('rem', r.id, `<button class="row btnrow" data-rem="${r.id}"><span style="font-size:22px">${remIcon(r.kind)}</span><div class="grow"><div class="title">${esc(r.title)}</div><div class="faint small" style="${n < 0 ? 'color:var(--red)' : ''}">${n < 0 ? 'Overdue' : 'Due ' + inDays(n)} · ${fmtD(parse(r.due_on))}${r.repeat !== 'none' ? ' · every ' + (r.repeat === 'yearly' ? 'year' : 'month') : ''}</div></div></button>`); });
    return listCard('Car & renewals', 'data-rem=""', items, 'Add MOTs, insurance and other renewals. They show up on Today when they\'re getting close.');
  }
  function remSheet(id) {
    const r = S.d.reminders.find((x) => x.id === id) || { kind: 'mot', repeat: 'yearly', remind_days: 30, due_on: iso(addDays(todayD(), 30)) };
    openSheet(`<form id="remForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${r.id ? 'Reminder' : 'New reminder'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="picks" style="margin-bottom:14px">${REM_KINDS.map(([k, em, l]) => `<button type="button" class="pick" data-single="kind" data-v="${k}" aria-pressed="${r.kind === k}">${em} ${l}</button>`).join('')}</div><input type="hidden" name="kind" value="${esc(r.kind)}">
      <label class="f"><span>Title</span><input type="text" name="title" required value="${esc(r.title || '')}" placeholder="e.g. MOT for the Focus"></label>
      <div class="f-row"><label class="f"><span>Due</span><input type="date" name="due_on" required value="${esc(r.due_on)}"></label>
      <label class="f"><span>Remind me</span><select name="remind_days">${[[7, 'A week before'], [14, '2 weeks before'], [30, 'A month before']].concat([2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => [n * 30, n + ' months before'])).concat([[365, '12 months before']]).map(([v, l]) => `<option value="${v}" ${r.remind_days === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <label class="f"><span>Repeats</span><select name="repeat">${[['yearly', 'Every year'], ['monthly', 'Every month'], ['none', 'Just once']].map(([v, l]) => `<option value="${v}" ${r.repeat === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>Notes</span><textarea name="notes" placeholder="Policy number, garage, who it's with">${esc(r.notes || '')}</textarea></label>
      <div class="sheet-actions">${r.id ? `<button type="button" class="btn danger" data-act="delRem" data-id="${r.id}">Delete</button><button type="button" class="btn ghost" data-act="doneRem" data-id="${r.id}">Done ✓</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function vBirthdays() {
    const items = S.d.birthdays.map((b) => ({ b, n: nextBirthday(b) })).sort((a, c) => a.n.days - c.n.days).map(({ b, n }) => `<button class="row btnrow" data-bday="${b.id}"><span style="font-size:22px">🎂</span><div class="grow"><div class="title">${esc(b.name)}${n.age ? ` <span class="faint">turns ${n.age}</span>` : ''}</div><div class="faint small">${fmtD(n.date)} · ${inDays(n.days)}${b.relation ? ' · ' + esc(b.relation) : ''}</div></div></button>`);
    return listCard('Birthdays', 'data-bday=""', items, 'Add everyone\'s birthdays and they pop up on Today two weeks before.');
  }
  function bdaySheet(id) {
    const b = S.d.birthdays.find((x) => x.id === id) || {};
    openSheet(`<form id="bdayForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${b.id ? 'Birthday' : 'Add a birthday'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Name</span><input type="text" name="name" required value="${esc(b.name || '')}"></label>
      <div class="f-row"><label class="f"><span>Day</span><input type="number" name="day" min="1" max="31" required value="${b.day || ''}"></label>
      <label class="f"><span>Month</span><select name="month">${MON_LONG.map((m, i) => `<option value="${i + 1}" ${b.month === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>
      <label class="f"><span>Year born (optional, shows their age)</span><input type="number" name="year" min="1900" max="2100" value="${b.year || ''}"></label>
      <label class="f"><span>Who are they</span><input type="text" name="relation" value="${esc(b.relation || '')}" placeholder="e.g. Cousin, Zoe's sister"></label>
      <label class="f"><span>Gift ideas</span><textarea name="notes">${esc(b.notes || '')}</textarea></label>
      <div class="sheet-actions">${b.id ? `<button type="button" class="btn danger" data-act="delBday" data-id="${b.id}">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function vCountdowns() {
    const t = todayD();
    const items = S.d.countdowns.map((c) => ({ c, n: daysBetween(t, parse(c.on_date)) })).sort((a, b) => a.n - b.n).map(({ c, n }) => `<button class="row btnrow count" data-cd="${c.id}"><span class="n">${n < 0 ? '✓' : n}<small>${n < 0 ? 'done' : n === 1 ? 'day' : 'days'}</small></span><div class="grow"><div class="title">${esc(c.emoji || '')} ${esc(c.title)}</div><div class="faint small">${fmtLong(parse(c.on_date))}</div></div></button>`);
    return listCard('Countdowns', 'data-cd=""', items, 'Count down to holidays, trips and big days. The kids love this one.');
  }
  function cdSheet(id) {
    const c = S.d.countdowns.find((x) => x.id === id) || { emoji: '✈️' };
    openSheet(`<form id="cdForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${c.id ? 'Countdown' : 'New countdown'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="picks" style="margin-bottom:14px">${['✈️', '🏖️', '🎄', '🎂', '🎉', '⚽', '💃', '🎢', '🏕️', '⭐'].map((em) => `<button type="button" class="pick" data-single="emoji" data-v="${em}" aria-pressed="${c.emoji === em}">${em}</button>`).join('')}</div><input type="hidden" name="emoji" value="${esc(c.emoji || '')}">
      <label class="f"><span>What</span><input type="text" name="title" required value="${esc(c.title || '')}" placeholder="e.g. Cyprus!"></label>
      <label class="f"><span>Date</span><input type="date" name="on_date" required value="${esc(c.on_date || '')}"></label>
      <div class="sheet-actions">${c.id ? `<button type="button" class="btn danger" data-act="delCd" data-id="${c.id}">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function vContacts() {
    const items = S.d.contacts.map((c) => `<div class="row"><div class="grow"><div class="title">${esc(c.name)}</div><div class="faint small">${esc(c.role || '')}${c.notes ? ' · ' + esc(c.notes) : ''}</div></div>
      ${c.phone ? `<a class="btn sm" href="tel:${esc(c.phone.replace(/\s+/g, ''))}">Call</a>` : ''}<button class="icon-btn" data-contact="${c.id}" aria-label="Edit">${ICON.right}</button></div>`);
    return listCard('Contacts', 'data-contact=""', items, 'School office, dance school, football coach, doctors, dentist: the numbers you always have to look up.');
  }
  function contactSheet(id) {
    const c = S.d.contacts.find((x) => x.id === id) || {};
    openSheet(`<form id="contactForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${c.id ? 'Contact' : 'New contact'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Name</span><input type="text" name="name" required value="${esc(c.name || '')}" placeholder="e.g. Greatham School office"></label>
      <label class="f"><span>What for</span><input type="text" name="role" value="${esc(c.role || '')}" placeholder="e.g. School, Dancing, GP"></label>
      <label class="f"><span>Phone</span><input type="tel" name="phone" value="${esc(c.phone || '')}"></label>
      <label class="f"><span>Email</span><input type="email" name="email" value="${esc(c.email || '')}"></label>
      <label class="f"><span>Notes</span><textarea name="notes">${esc(c.notes || '')}</textarea></label>
      <div class="sheet-actions">${c.id ? `<button type="button" class="btn danger" data-act="delContact" data-id="${c.id}">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function vSettings() {
    if (viewerLimited()) return `<h1 style="margin-bottom:14px">Settings</h1>
      <div class="card"><h2>You</h2><div class="row"><div class="grow"><div class="title">${esc(meName())}</div><div class="faint small">${esc(S.user.email)}</div></div></div>
        <div class="row"><div class="grow"><div class="title">Theme</div></div><select id="themeSel" style="width:auto">${[['', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<option value="${v}" ${(lsGet('fam-theme') || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      ${window.MONEY ? window.MONEY.settingsCard() : ''}
      <button class="btn block ghost" data-act="signout">Sign out</button>`;
    const admin = S.member && S.member.role === 'admin';
    const g = S.gcal;
    const gText = !g ? '<p class="muted">Checking…</p>' : g.connected ? `<div class="alert good"><span class="ic">✅</span><span><b>Linked to ${esc(g.calendar_id)}</b>${g.last && g.last.at ? 'Last synced ' + fmtT(new Date(g.last.at)) + ' ' + dayLabel(new Date(g.last.at)).toLowerCase() : ''}</span></div>`
      : `<div class="alert warn"><span class="ic">🔗</span><span><b>Not linked yet</b>${!g.configured ? 'The Google key still needs adding.' : 'Share ' + esc(g.calendar_id) + ' with ' + esc(g.sa_email || '') + ' in Google Calendar settings, with "Make changes to events".'}</span></div>`;
    return `<h1 style="margin-bottom:14px">Settings</h1>
      <div class="card"><h2>This phone</h2><div class="row"><div class="grow"><div class="title">${esc(meName())}</div><div class="faint small">${esc(S.user.email)}</div></div>${S.member && S.member.person ? '' : '<button class="btn sm ghost" data-act="who">Change</button>'}</div>
        <div class="row"><div class="grow"><div class="title">Theme</div></div><select id="themeSel" style="width:auto">${[['', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<option value="${v}" ${(lsGet('fam-theme') || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <div class="card"><h2>Google Calendar</h2>${gText}<button class="btn block ghost" data-act="sync">Sync now</button></div>
      <div class="card"><h2>Pocket money</h2><div class="row"><div class="grow"><div class="title">Each week, if every job is done</div></div><span>£</span><input id="pmAmt" type="number" min="0" step="0.5" value="${Number(setting('pocket_money', 5))}" style="width:90px"></div></div>
      <div class="card"><div class="card-h"><h2>People</h2></div>${S.d.people.map((p) => `<button class="row btnrow" data-person="${p.id}">${dot(p.id)}<div class="grow"><div class="title">${esc(p.name)}</div><div class="faint small">${p.kind === 'child' ? 'Child' : p.kind === 'group' ? 'Whole family' : p.kind === 'pet' ? 'Pet' : 'Adult'}${p.drives ? ' · does lifts' : ''}</div></div></button>`).join('')}<button class="btn block ghost" style="margin-top:8px" data-person="">Add a person</button></div>
      ${admin && joinWaiting().length ? `<div class="card"><h2>Waiting to join</h2>${joinWaiting().map((r) => `<button class="row btnrow" data-join="${r.id}"><div class="grow"><div class="title">${esc(r.name)}</div><div class="faint small">${esc(r.email)}${r.mobile ? ' · ' + esc(r.mobile) : ''}${r.person ? ' · says they\'re ' + esc(personName(r.person)) : ''}</div></div><span class="btn sm">Review</span></button>`).join('')}</div>` : ''}
      <div class="card"><h2>Who can log in</h2>${S.d.members.map((m) => `<div class="row"><div class="grow"><div class="title">${esc(m.name)}</div><div class="faint small">${esc(m.email)}${m.person ? ' · always ' + esc(personName(m.person)) : ' · shared, pick a name per phone'}${m.role === 'admin' ? ' · can manage logins' : ''}</div></div>${admin && m.email !== S.user.email ? `<button class="icon-btn" data-delmember="${esc(m.email)}" aria-label="Remove">${ICON.trash}</button>` : ''}</div>`).join('')}
        ${admin ? `<form id="memberAdd" style="margin-top:12px"><label class="f"><span>Add a login (e.g. Nana)</span><input type="text" name="name" placeholder="Name" required></label><label class="f"><input type="email" name="email" placeholder="Their email" required></label><label class="f"><span>Who is it?</span><select name="person"><option value="">Shared (pick a name on each phone)</option>${S.d.people.filter((p) => p.kind === 'adult' && p.active).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><button class="btn block" type="submit">Add login</button></form><p class="muted small">They then open dunnworks.io/family, tap "Create the login" and use that email.</p>` : ''}</div>
      ${window.MONEY ? window.MONEY.settingsCard() : ''}
      <button class="btn block ghost" data-act="signout">Sign out</button>`;
  }
  const joinWaiting = () => (S.d.join_requests || []).filter((r) => r.status === 'pending');
  function joinSheet(id) {
    const r = S.d.join_requests.find((x) => x.id === id); if (!r) return;
    openSheet(`<form id="approveForm" data-id="${esc(r.id)}"><div class="sheet-head"><h2>Let ${esc(r.name.split(' ')[0])} in?</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <p class="muted" style="margin-top:-6px">${esc(r.email)}${r.mobile ? ' · ' + esc(r.mobile) : ''}<br>Asked ${dayLabel(new Date(r.created_at)).toLowerCase()} at ${fmtT(new Date(r.created_at))}</p>
      <label class="f"><span>Name</span><input type="text" name="name" maxlength="80" value="${esc(r.name)}"></label>
      <label class="f"><span>Who is it?</span><select name="person"><option value="">Shared (picks a name on each phone)</option>${S.d.people.filter((p) => p.kind === 'adult' && p.active).map((p) => `<option value="${p.id}" ${r.person === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <p class="muted small">They'll see everything in Dunn Hub except other people's Money. Only approve people you know.</p>
      <div class="sheet-actions"><button type="button" class="btn danger" data-act="declineJoin" data-id="${esc(r.id)}">Decline</button><button class="btn" type="submit">Approve</button></div></form>`);
  }
  function personSheet(id) {
    const p = S.d.people.find((x) => x.id === id) || { kind: 'adult', colour: '#16938f', drives: false, active: true };
    const cols = ['#3b6fe0', '#d6457a', '#2f9e5b', '#8a5bd6', '#e08a1e', '#16938f', '#c0392b', '#7f8c8d'];
    openSheet(`<form id="personForm" data-id="${esc(id || '')}"><div class="sheet-head"><h2>${p.id ? esc(p.name) : 'New person'}</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <label class="f"><span>Name</span><input type="text" name="name" required value="${esc(p.name || '')}"></label>
      <div class="f-l">Colour</div><div class="picks" style="margin-bottom:14px">${cols.map((c) => `<button type="button" class="pick" data-single="colour" data-v="${c}" aria-pressed="${p.colour === c}"><span class="dot sm" style="background:${c}"></span></button>`).join('')}</div><input type="hidden" name="colour" value="${esc(p.colour)}">
      ${p.id === 'family' ? '' : `<label class="f"><span>Type</span><select name="kind"><option value="adult" ${p.kind === 'adult' ? 'selected' : ''}>Adult</option><option value="child" ${p.kind === 'child' ? 'selected' : ''}>Child (gets chores and stars)</option><option value="pet" ${p.kind === 'pet' ? 'selected' : ''}>Pet</option></select></label>
      <label class="switch">Can do lifts<input type="checkbox" name="drives" ${p.drives ? 'checked' : ''}></label>
      <label class="switch">Sees everything<input type="checkbox" name="sees_all" ${p.sees_all !== false ? 'checked' : ''}></label>
      <p class="muted small" style="margin:-6px 0 14px">Off = they only see what's shared with them, plus their own things (like Nana).</p>`}
      <div class="sheet-actions"><button class="btn" type="submit">Save</button></div></form>`);
  }

  // ------------------------------------------------------------------ sheet
  function openSheet(html) { $sheetCard.innerHTML = html; $sheetCard.scrollTop = 0; $sheet.hidden = false; $sheetCard.scrollTop = 0; requestAnimationFrame(() => { $sheetCard.scrollTop = 0; }); document.body.style.overflow = 'hidden'; const rf = $sheetCard.querySelector('form [data-rep]'); if (rf) repeatRefresh(rf.closest('form')); const vf = $sheetCard.querySelector('form [data-vis]'); if (vf) visRefresh(vf.closest('form')); const f = $sheetCard.querySelector('input[type=text]:not([value]), input[type=text][value=""]'); if (f && !('ontouchstart' in window)) f.focus(); }
  function closeSheet() { $sheet.hidden = true; $sheetCard.innerHTML = ''; delete $sheetCard.dataset.ev; document.body.style.overflow = ''; render(); }

  // ------------------------------------------------------------------ events: clicks
  document.addEventListener('click', async (ev) => {
    const t = ev.target.closest('button, a, [data-close]'); if (!t) return;
    const d = t.dataset;
    if (d.close !== undefined && t.closest('#sheet')) { closeSheet(); return; }
    if (d.wd) { t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') !== 'true'); repeatRefresh(t.closest('form')); return; }
    if (d.repends) { const f = t.closest('form'); f.querySelectorAll('[data-repends]').forEach((b) => b.setAttribute('aria-pressed', b === t)); f.rep_ends.value = d.repends; repeatRefresh(f); return; }
    if (d.swedit !== undefined || d.swdel !== undefined) return swAction(t.closest('.sw'), d.swedit !== undefined ? 'edit' : 'del');
    if (d.confirm !== undefined) { const fn = (S.confirmFns || [])[+d.confirm]; t.disabled = true; try { if (fn) await fn(); } catch (e) { toast(e.message); t.disabled = false; } return; }
    // pickers inside forms
    if (d.visp) { if (d.owner && t.getAttribute('aria-pressed') === 'true') return; t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') !== 'true'); visRefresh(t.closest('form')); return; }
    if (d.visjust !== undefined) { const f = t.closest('form'); f.querySelectorAll('[data-visp]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.owner === '1'))); visRefresh(f); return; }
    if (d.multi === 'people' && t.getAttribute('aria-pressed') !== 'true' && (person(d.v) || {}).sees_all === false) visAutoAdd(t.closest('form'), [d.v]);
    if (d.multi) { t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') !== 'true'); const form = t.closest('form'); form.elements[d.multi].value = [...form.querySelectorAll(`[data-multi="${d.multi}"][aria-pressed="true"]`)].map((b) => b.dataset.v).join(','); const all = form.querySelector(`[data-everyone="${d.multi}"]`); if (all) all.setAttribute('aria-pressed', String(!form.elements[d.multi].value)); return; }
    if (d.single) { const form = t.closest('form'); form.querySelectorAll(`[data-single="${d.single}"]`).forEach((b) => b.setAttribute('aria-pressed', b === t)); form.elements[d.single].value = d.v; return; }
    if (d.tab) { S.tab = d.tab; S.sub = null; lsSet('fam-tab', d.tab); render(); window.scrollTo(0, 0); return; }
    if (d.auth) { S.authView = d.auth; S.authErr = S.authMsg = ''; renderAuth(); return; }
    if (d.me) { S.me = d.me; lsSet('fam-me', d.me); closeSheetIfOpen(); render(); return; }
    if (d.home === 'jobtown') { location.href = 'jobtown.html'; return; }
    if (d.home !== undefined) { S.tab = 'home'; S.sub = d.home || null; lsSet('fam-tab', 'home'); render(); window.scrollTo(0, 0); if (S.sub === 'settings') refreshGcal(); return; }
    if (d.filter !== undefined) { if (!d.filter) S.filter = []; else S.filter = S.filter.includes(d.filter) ? S.filter.filter((x) => x !== d.filter) : S.filter.concat(d.filter); render(); return; }
    if (d.food) { S.foodSeg = d.food; if (d.food === 'shop') await loadShopHistory(); render(); return; }
    if (d.kidsel) { S.kid = d.kidsel; render(); return; }
    if (d.kid && !d.single) { S.tab = 'kids'; S.kid = d.kid; render(); window.scrollTo(0, 0); return; }
    if (d.calview) { S.calView = d.calview; lsSet('fam-calview', d.calview); S.calAnchor = new Date(); render(); return; }
    if (d.calmove) { calMove(Number(d.calmove)); return; }
    if (d.calday) { S.calView = 'day'; lsSet('fam-calview', 'day'); S.calAnchor = parse(d.calday); render(); window.scrollTo(0, 0); return; }
    if (d.mday) { const nd = parse(d.mday); if (nd.getMonth() !== new Date(S.calAnchor).getMonth()) { S.calAnchor = nd; render(); return; } if (iso(nd) === iso(new Date(S.calAnchor))) { S.calView = 'day'; lsSet('fam-calview', 'day'); } S.calAnchor = nd; render(); return; }
    if (d.kweek) { S.kidsWeek = Math.min(0, S.kidsWeek + Number(d.kweek)); render(); return; }
    if (d.mweek) { S.mealWeek += Number(d.mweek); render(); return; }

    // calendar
    if (d.ev) {
      const e = S.d.events.find((x) => x.id === d.ev); if (!e) return;
      if (ev.target.closest('.chip.nolift, .chip.lift')) return liftSheet(e);
      return eventSheet(e, d.day);
    }
    if (d.school !== undefined) return schoolSheet(d.school);
    if (d.meal) return mealSheet(d.meal, 'tea');
    if (d.mealadd) { const [ds, slot, who] = d.mealadd.split('|'); return mealSheet(ds, slot, null, who ? who.split(',') : []); }
    if (d.mealedit) return mealSheet(null, null, d.mealedit);
    if (d.everyone) { const form = t.closest('form'); form.querySelectorAll(`[data-multi="${d.everyone}"]`).forEach((b) => b.setAttribute('aria-pressed', 'false')); t.setAttribute('aria-pressed', 'true'); form.elements[d.everyone].value = ''; return; }
    if (d.recipe) { const r = S.d.recipes.find((x) => x.id === d.recipe); const f = t.closest('form'); f.elements.title.value = r.title; f.ingredients.value = (r.ingredients || []).join('\n'); f.save.checked = false; return; }
    if (d.editrecipe !== undefined) return recipeSheet(d.editrecipe);
    if (d.rem !== undefined) return remSheet(d.rem);
    if (d.bin !== undefined) return binSheet(d.bin);
    if (d.bday !== undefined) return bdaySheet(d.bday);
    if (d.cd !== undefined) return cdSheet(d.cd);
    if (d.contact !== undefined) return contactSheet(d.contact);
    if (d.person !== undefined) return personSheet(d.person);
    if (d.chore !== undefined) return choreSheet(d.chore);
    if (d.reward !== undefined) return rewardSheet(d.reward);
    if (d.bonus) return bonusSheet(d.bonus);

    // shopping
    if (d.shop) { const i = S.d.shopping.find((x) => x.id === d.shop); i.done = !i.done; render(); await sb.from('fam_shopping').update({ done: i.done, done_at: i.done ? new Date().toISOString() : null }).eq('id', i.id); return; }
    if (d.shopdel) { S.d.shopping = S.d.shopping.filter((x) => x.id !== d.shopdel); render(); await sb.from('fam_shopping').delete().eq('id', d.shopdel); return; }
    if (d.quick) { await addShop(d.quick); await load(['shopping']); render(); return; }

    // kids
    if (d.tick) {
      const key = { chore_id: d.tick, done_on: d.d }; const on = t.classList.contains('on');
      const c = S.d.chores.find((x) => x.id === d.tick);
      if (on) { S.d.chore_done = S.d.chore_done.filter((x) => !(x.chore_id === d.tick && x.done_on === d.d)); render(); await sb.from('fam_chore_done').delete().match(key); }
      else { S.d.chore_done.push(Object.assign({ kid: c.kid }, key)); render(); await sb.from('fam_chore_done').insert(Object.assign({ kid: c.kid, ticked_by: meName() }, key)); if (weekStatus(c.kid, parse(iso(weekStart(parse(d.d))))).all) toast('🎉 Every job done this week!'); }
      return;
    }
    if (d.pay) { await upsert('pocket', { kid: d.pay, week_start: d.ws, amount: Number(setting('pocket_money', 5)), status: 'paid', paid_by: meName() }); toast('Pocket money marked as paid'); return; }
    if (d.miss) { await upsert('pocket', { kid: d.miss, week_start: d.ws, amount: 0, status: 'missed', paid_by: meName() }); return; }
    if (d.spend) { const r = S.d.rewards.find((x) => x.id === d.spend); if (!confirmInline(t, 'Spend ' + r.cost + '⭐?')) return; await ins('stars', { kid: S.kid, delta: -r.cost, reason: r.title, by: meName() }); toast('🎁 ' + r.title + '!'); return; }
    if (d.delstar) { if (!confirmInline(t, 'Undo?')) return; await del('stars', { id: d.delstar }); return; }

    // home
    if (d.pin) { const n = S.d.notices.find((x) => x.id === d.pin); await upd('notices', { id: n.id }, { pinned: !n.pinned }); return; }
    if (d.delnotice) { if (!confirmInline(t, 'Delete?')) return; await del('notices', { id: d.delnotice }); return; }
    if (d.nudgewhen) { const f = t.closest('form'); f.querySelectorAll('[data-nudgewhen]').forEach((b) => b.setAttribute('aria-pressed', b === t)); f.elements.when.value = d.nudgewhen; f.querySelector('.nudge-pick').hidden = d.nudgewhen !== 'pick'; return; }
    if (d.nudgedone) {
      const n = S.d.nudges.find((x) => x.id === d.nudgedone); t.disabled = true;
      try { await nudgeFn({ kind: 'done', id: d.nudgedone, by: meName() }); await load(['nudges']); render(); toast(n && n.from_person && n.from_person !== n.to_person ? personName(n.from_person) + "'s been told it's done" : 'Done'); }
      catch (e) { toast(e.message); t.disabled = false; }
      return;
    }
    if (d.join) return joinSheet(d.join);
    if (d.todoseg) { S.todoSeg = d.todoseg; render(); return; }
    if (d.todofilter) { S.todoFilter = d.todofilter; render(); return; }
    if (d.todo !== undefined && !t.closest('#sheet')) return todoSheet(d.todo || null);
    if (d.todotick) { t.disabled = true; try { await tickTodo(d.todotick); } catch (e) { toast(e.message); } t.disabled = false; return; }
    if (d.subtick !== undefined) { t.classList.toggle('on'); return; }
    if (d.subdel !== undefined) { t.closest('.sub-row').remove(); return; }
    if (d.nudgedel) { if (!confirmInline(t, 'Delete?')) return; await del('nudges', { id: d.nudgedel }); return; }
    if (d.shiftwho) { S.shiftWho = d.shiftwho; S.shiftType = null; S.shiftSel = []; render(); return; }
    if (d.stype) { S.shiftType = S.shiftType === d.stype ? null : d.stype; if (!S.shiftType) S.shiftSel = []; render(); return; }
    if (d.shiftmove) { const m = new Date(S.shiftMonth); m.setDate(1); m.setMonth(m.getMonth() + Number(d.shiftmove)); S.shiftMonth = m; render(); return; }
    if (d.stypeedit !== undefined) return shiftTypeSheet(d.stypeedit);
    if (d.filltype) { const ty = S.d.shift_types.find((x) => x.id === d.filltype); const f = t.closest('form'); f.elements.start.value = hm(ty.starts); f.elements.end.value = hm(ty.ends); f.elements.label.value = ty.name; f.querySelectorAll('[data-filltype]').forEach((b) => b.setAttribute('aria-pressed', b === t)); return; }
    if (d.shiftday) {
      const who = shiftWho(), ds = d.shiftday;
      const existing = occurrences(parse(ds), parse(ds)).find((o) => o.day === ds && isShift(o.e, who));
      if (S.shiftType && S.shiftSel.includes(ds)) { S.shiftSel = S.shiftSel.filter((x) => x !== ds); render(); return; }
      if (existing) return eventSheet(existing.e, ds);
      if (S.shiftType) { S.shiftSel = S.shiftSel.concat(ds).sort(); render(); return; }
      return oneShiftSheet(ds);
    }
    if (d.delmember) { if (!confirmInline(t, 'Remove?')) return; await del('members', { email: d.delmember }); return; }

    // actions
    switch (d.act) {
      case 'who': return renderWhoSheet();
      case 'signout': await sb.auth.signOut(); location.reload(); return;
      case 'newEvent': return eventSheet(null, S.tab === 'cal' && S.calView !== 'list' ? iso(new Date(S.calAnchor)) : undefined);
      case 'calToday': S.calAnchor = new Date(); render(); return;
      case 'oneShift': return oneShiftSheet(todayS());
      case 'newNudge': return nudgeSheet();
      case 'theme': { lsSet('fam-theme', isDark() ? 'light' : 'dark'); applyTheme(); render(); return; }
      case 'recheck': return boot();
      case 'resendCode': { const { error } = await sb.auth.resetPasswordForEmail(S.resetEmail, { redirectTo: location.origin + '/family/' }); S.authErr = error ? (/rate|seconds/i.test(error.message) ? 'Just sent one. Wait a minute, then try again.' : error.message) : ''; renderCode(); if (!error) toast('New code sent'); return; }
      case 'declineJoin': { if (!confirmInline(t, 'Sure?')) return; await upd('join_requests', { id: d.id }, { status: 'declined', decided_by: meName(), decided_at: new Date().toISOString() }); closeSheet(); toast('Declined'); return; }
      case 'addSub': { const box = $sheetCard.querySelector('.subtasks'); box.insertAdjacentHTML('beforeend', subRow({ text: '', done: false }, box.children.length)); box.lastElementChild.querySelector('input').focus(); return; }
      case 'delTodo': { if (!confirmInline(t, 'Sure?')) return; await deleteTodo(d.id); closeSheet(); return; }
      case 'alertsOn': return alertsOn();
      case 'alertsTest': {
        toast('Lock your phone now. The test arrives in about 10 seconds', 9000);
        try { const r = await nudgeFn({ kind: 'test', person: S.alerts.person, delay: 10 }); if (!r.sent) toast(r.phones ? "Apple didn't accept the alert. Turn alerts off and on again" : 'No phone found for alerts. Turn them on again', 6000); }
        catch (e) { toast(e.message); }
        return;
      }
      case 'alertsOff': try { const s = S.alerts.sub; await nudgeFn({ kind: 'unsubscribe', endpoint: s.endpoint }); await s.unsubscribe(); } catch (e) { /* gone */ } S.alerts = { state: 'off' }; render(); toast('Reminder alerts off on this phone'); return;
      case 'editTypes': return editTypesSheet();
      case 'clearShiftSel': S.shiftSel = []; render(); return;
      case 'delSType': if (!confirmInline(t, 'Sure?')) return; await del('shift_types', { id: d.id }); if (S.shiftType === d.id) { S.shiftType = null; S.shiftSel = []; } closeSheet(); return;
      case 'saveShifts': {
        const ty = S.d.shift_types.find((x) => x.id === S.shiftType); if (!ty || !S.shiftSel.length) return;
        const who = shiftWho(), evs = S.shiftSel.map((ds) => shiftEv(who, ds, hm(ty.starts), hm(ty.ends), ty.name));
        S.shiftSaving = true; render();
        try {
          const r = await cal({ action: 'save_many', evs });
          await load(['events']); S.shiftSel = [];
          toast(r.failed && r.failed.length ? r.saved + ' added, ' + r.failed.length + " didn't save. Try those again" : (r.saved + ' shift' + (r.saved === 1 ? '' : 's') + ' added' + (r.local ? '' : ' to the calendar')));
        } catch (e) { toast(e.message); }
        S.shiftSaving = false; render(); return;
      }
      case 'moreCal': S.calDays += 42; render(); return;
      case 'sync': t.disabled = true; await syncCal(false); await refreshGcal(); return;
      case 'delEvent': {
        const f = t.closest('form'); const id = f.dataset.id;
        const go = async (scope) => { try { await cal({ action: 'delete', id, scope }); await load(['events']); closeSheet(); toast('Deleted'); } catch (e) { toast(e.message); } };
        if (f.dataset.series && id.startsWith('g:')) return askScope('Delete just this one, or every one?', go);
        if (!confirmInline(t, 'Sure? Tap again')) return; return go('one');
      }
      case 'clearShop': { const ids = S.d.shopping.filter((i) => i.done).map((i) => i.id); await sb.from('fam_shopping').update({ cleared: true }).in('id', ids); await load(['shopping']); await loadShopHistory(); render(); return; }
      case 'weekToShop': {
        const ws = parse(d.ws); const meals = S.d.meals.filter((m) => m.day >= iso(ws) && m.day <= iso(addDays(ws, 6)));
        let n = 0; for (const m of meals) for (const ing of m.ingredients || []) { const before = S.d.shopping.length; await addShop(ing, { meal_day: m.day }); await load(['shopping']); if (S.d.shopping.length > before) n++; }
        render(); toast(n ? n + ' thing' + (n > 1 ? 's' : '') + ' added to the Tesco list' : 'Already on the list'); return;
      }
      case 'delMeal': await del('meals', { id: d.id }); closeSheet(); return;
      case 'delRecipe': if (!confirmInline(t, 'Sure?')) return; await del('recipes', { id: d.id }); closeSheet(); return;
      case 'delChore': if (!confirmInline(t, 'Sure?')) return; await upd('chores', { id: d.id }, { active: false }); closeSheet(); return;
      case 'delReward': await upd('rewards', { id: d.id }, { active: false }); closeSheet(); return;
      case 'delSchool': if (!confirmInline(t, 'Sure?')) return; await del('school', { id: d.id }); closeSheet(); return;
      case 'delBin': await del('bins', { id: d.id }); closeSheet(); return;
      case 'delRem': if (!confirmInline(t, 'Sure?')) return; await del('reminders', { id: d.id }); closeSheet(); return;
      case 'doneRem': {
        const r = S.d.reminders.find((x) => x.id === d.id);
        if (r.repeat === 'none') await del('reminders', { id: r.id });
        else { const nd = parse(r.due_on); if (r.repeat === 'yearly') nd.setFullYear(nd.getFullYear() + 1); else nd.setMonth(nd.getMonth() + 1); await upd('reminders', { id: r.id }, { due_on: iso(nd), updated_at: new Date().toISOString() }); }
        closeSheet(); toast('Done. Next one ' + (r.repeat === 'none' ? 'cleared' : 'set')); return;
      }
      case 'delBday': if (!confirmInline(t, 'Sure?')) return; await del('birthdays', { id: d.id }); closeSheet(); return;
      case 'delCd': await del('countdowns', { id: d.id }); closeSheet(); return;
      case 'delContact': if (!confirmInline(t, 'Sure?')) return; await del('contacts', { id: d.id }); closeSheet(); return;
    }
  });
  function closeSheetIfOpen() { if (!$sheet.hidden) { $sheet.hidden = true; $sheetCard.innerHTML = ''; document.body.style.overflow = ''; } }
  function confirmInline(btn, label) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = '1'; const old = btn.innerHTML; btn.textContent = label;
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.innerHTML = old; } }, 3000);
    return false;
  }
  function renderWhoSheet() {
    openSheet(`<div class="sheet-head"><h2>Who's using this phone?</h2><button type="button" class="icon-btn" data-close>${ICON.x}</button></div>
      <div class="who-grid">${S.d.people.filter((p) => p.kind === 'adult' && p.active).map((p) => `<button data-me="${p.id}">${dot(p.id)}${esc(p.name)}</button>`).join('')}</div>`);
  }
  async function refreshGcal() { try { S.gcal = await cal({ action: 'status' }); } catch (e) { S.gcal = { connected: false, configured: false, error: e.message }; } if (S.tab === 'home' && S.sub === 'settings') render(); }

  // keep the app still: no pinch zoom (iOS ignores the viewport setting on its own); CSS touch-action stops double-tap zoom
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

  // ------------------------------------------------------------------ events: forms
  document.addEventListener('submit', async (ev) => {
    const f = ev.target; ev.preventDefault();
    const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
    const sub = f.querySelector('[type=submit]'); if (sub) sub.disabled = true;
    try {
      switch (f.id) {
        case 'authForm': return await doAuth(f);
        case 'codeForm': return await doCode(f);
        case 'joinForm': {
          const { error } = await sb.from('fam_join_requests').insert({ email: S.user.email.toLowerCase(), name: v('name'), mobile: v('mobile') || null, person: v('person') || null });
          if (error) { const x = f.querySelector('#joinErr'); x.textContent = /duplicate/i.test(error.message) ? 'You\'ve already asked. Hang tight.' : error.message; x.hidden = false; if (sub) sub.disabled = false; return; }
          return renderNotMember();
        }
        case 'approveForm': {
          const r = S.d.join_requests.find((x) => x.id === f.dataset.id); if (!r) return;
          const { error } = await sb.from('fam_members').upsert({ email: r.email, name: v('name') || r.name, role: 'adult', person: v('person') || null });
          if (error) { toast(error.message); if (sub) sub.disabled = false; return; }
          await upd('join_requests', { id: r.id }, { status: 'approved', decided_by: meName(), decided_at: new Date().toISOString() });
          await load(['members']); closeSheet(); toast(`${r.name} approved ✓`); return;
        }
        case 'evForm': {
          const sid = f.dataset.id;
          if (f.dataset.series && sid && sid.startsWith('g:')) { if (sub) sub.disabled = false; return askScope('Change just this one, or every one?', (scope) => saveEvent(f, scope)); }
          return await saveEvent(f, 'one');
        }
        case 'shopEditForm': {
          await upd('shopping', { id: f.dataset.id }, { item: v('item'), qty: v('qty') || null, aisle: v('aisle') }); closeSheet(); return;
        }
        case 'nudgeEditForm': {
          const due = new Date(v('date') + 'T' + (v('time') || '09:00'));
          if (isNaN(due)) { if (sub) sub.disabled = false; return; }
          const row = Object.assign({ to_person: v('to'), message: v('message'), due_at: due.toISOString(), next_due: due.toISOString(), sent_count: 0, visible_to: readVis(f) }, repCols(readRepeat(f)));
          if (due > new Date()) Object.assign(row, { last_sent_at: null, done_at: null, done_by: null });
          await upd('nudges', { id: f.dataset.id }, row); closeSheet(); toast('Saved'); return;
        }
        case 'todoForm': { await saveTodo(f); if (sub) sub.disabled = false; return; }
        case 'nudgeForm': {
          const due = nudgeWhen(f);
          if (isNaN(due)) { const x = f.querySelector('#nudgeErr'); x.textContent = 'Pick a date and time'; x.hidden = false; if (sub) sub.disabled = false; return; }
          const now = v('when') === 'now';
          const { data, error } = await sb.from('fam_nudges').insert(Object.assign({ to_person: v('to'), from_person: S.me, owner: S.me, visible_to: readVis(f), message: v('message'), due_at: due.toISOString(), next_due: due.toISOString() }, repCols(readRepeat(f)))).select().single();
          if (error) { const x = f.querySelector('#nudgeErr'); x.textContent = error.message; x.hidden = false; if (sub) sub.disabled = false; return; }
          let sentN = null;
          if (now) { try { sentN = (await nudgeFn({ kind: 'send_now', id: data.id })).sent; } catch (e) { /* the minute job will pick it up */ } }
          await load(['nudges']); closeSheet();
          const who = v('to') === S.me ? 'you' : personName(v('to'));
          toast(now ? (sentN === 0 ? 'Saved, but ' + who + " hasn't turned on alerts yet" : 'Sent to ' + who) : 'Reminder set for ' + who + ', ' + dayLabel(due).toLowerCase() + ' ' + fmtT(due));
          return;
        }
        case 'stypeForm': {
          const row = { name: v('name'), starts: v('starts'), ends: v('ends') };
          if (f.dataset.id) await upd('shift_types', { id: f.dataset.id }, row);
          else { await ins('shift_types', Object.assign({ person: shiftWho(), sort: S.d.shift_types.length }, row)); const nt = S.d.shift_types[S.d.shift_types.length - 1]; if (nt) S.shiftType = nt.id; }
          closeSheet(); return;
        }
        case 'oneShiftForm': {
          const who = v('who') || shiftWho();
          try {
            await cal({ action: 'save', scope: 'one', ev: shiftEv(who, v('date'), v('start'), v('end'), v('label'), v('notes')) });
            await load(['events']); S.shiftWho = who; closeSheet(); toast('Shift added');
          } catch (er) { const x = f.querySelector('#shiftErr'); x.textContent = er.message; x.hidden = false; if (sub) sub.disabled = false; }
          return;
        }
        case 'liftForm': {
          const e = S.d.events.find((x) => x.id === f.dataset.ev); if (!e) return;
          const driver = v('driver') || null, pickup = v('pickup') || null;
          try {
            await cal({ action: 'save', scope: 'one', ev: Object.assign({}, e, { driver, pickup, needs_lift: true }) });
            await load(['events']); closeSheet();
            toast(driver && pickup && driver !== 'none' && pickup !== 'none' ? (driver === pickup ? personName(driver) + ' both ways' : personName(driver) + ' drops, ' + personName(pickup) + ' collects') : 'Lifts saved');
          } catch (er) { const x = f.querySelector('#liftErr'); x.textContent = er.message; x.hidden = false; if (sub) sub.disabled = false; }
          return;
        }
        case 'shopAdd': { const val = v('item'); if (val) { for (const part of val.split(/,|\n/)) await addShop(part); f.item.value = ''; await load(['shopping']); render(); setTimeout(() => { const i = document.querySelector('#shopAdd input'); if (i) i.focus(); }, 0); } return; }
        case 'mealForm': {
          const ings = v('ingredients').split('\n').map((s) => s.trim()).filter(Boolean);
          let who = v('people') ? v('people').split(',') : [];
          if (who.length && mealPeople().every((p) => who.includes(p.id))) who = [];
          const row = { day: v('day'), slot: v('slot'), title: v('title'), people: who, ingredients: ings, cook: v('cook') || null, updated_at: new Date().toISOString() };
          const { error } = f.dataset.id ? await sb.from('fam_meals').update(row).eq('id', f.dataset.id) : await sb.from('fam_meals').insert(row);
          if (error) { toast('Could not save: ' + error.message); throw error; }
          if (f.save.checked) await sb.from('fam_recipes').upsert({ title: v('title'), ingredients: ings, updated_at: new Date().toISOString() }, { onConflict: 'title' });
          if (f.toShop.checked) for (const i of ings) await addShop(i, { meal_day: v('day') });
          await load(['meals', 'recipes', 'shopping']); closeSheet(); toast(SLOTS.find((x) => x[0] === v('slot'))[1] + ' sorted'); return;
        }
        case 'recipeForm': {
          const row = { title: v('title'), ingredients: v('ingredients').split('\n').map((s) => s.trim()).filter(Boolean), url: v('url') || null, updated_at: new Date().toISOString() };
          if (f.dataset.id) await upd('recipes', { id: f.dataset.id }, row); else await ins('recipes', row);
          closeSheet(); return;
        }
        case 'choreForm': {
          const days = v('days').split(',').filter((x) => x !== '').map(Number);
          const row = { title: v('title'), kid: v('kid'), freq: v('freq'), days: v('freq') === 'weekly' || days.length === 7 ? null : days, stars: Number(v('stars') || 0) };
          if (f.dataset.id) await upd('chores', { id: f.dataset.id }, row); else await ins('chores', row);
          closeSheet(); return;
        }
        case 'rewardForm': { const row = { title: v('title'), cost: Number(v('cost')), kid: v('kid') || null }; if (f.dataset.id) await upd('rewards', { id: f.dataset.id }, row); else await ins('rewards', row); closeSheet(); return; }
        case 'bonusForm': await ins('stars', { kid: f.dataset.kid, delta: Number(v('delta')), reason: v('reason') || (Number(v('delta')) > 0 ? 'Bonus' : 'Taken off'), by: meName() }); closeSheet(); toast('⭐ Stars updated'); return;
        case 'noticeAdd': await ins('notices', { body: v('body'), author: meName(), visible_to: readVis(f), owner: S.me }); return;
        case 'schoolForm': {
          const row = { kind: v('kind'), title: v('title'), people: v('people') ? v('people').split(',') : kids().map((k) => k.id), starts_on: v('starts_on'), ends_on: v('ends_on') || null, notes: v('notes') || null, created_by: meName(), updated_at: new Date().toISOString() };
          if (f.dataset.id) await upd('school', { id: f.dataset.id }, row); else await ins('school', row); closeSheet(); return;
        }
        case 'binForm': { const row = { label: v('label'), colour: v('colour'), next_on: v('next_on'), every_weeks: Number(v('every_weeks')) }; if (f.dataset.id) await upd('bins', { id: f.dataset.id }, row); else await ins('bins', row); closeSheet(); return; }
        case 'remForm': { const row = { kind: v('kind'), title: v('title'), due_on: v('due_on'), remind_days: Number(v('remind_days')), repeat: v('repeat'), notes: v('notes') || null, updated_at: new Date().toISOString() }; if (f.dataset.id) await upd('reminders', { id: f.dataset.id }, row); else await ins('reminders', row); closeSheet(); return; }
        case 'bdayForm': { const row = { name: v('name'), day: Number(v('day')), month: Number(v('month')), year: v('year') ? Number(v('year')) : null, relation: v('relation') || null, notes: v('notes') || null }; if (f.dataset.id) await upd('birthdays', { id: f.dataset.id }, row); else await ins('birthdays', row); closeSheet(); return; }
        case 'cdForm': { const row = { title: v('title'), on_date: v('on_date'), emoji: v('emoji') || null }; if (f.dataset.id) await upd('countdowns', { id: f.dataset.id }, row); else await ins('countdowns', row); closeSheet(); return; }
        case 'contactForm': { const row = { name: v('name'), role: v('role') || null, phone: v('phone') || null, email: v('email') || null, notes: v('notes') || null }; if (f.dataset.id) await upd('contacts', { id: f.dataset.id }, row); else await ins('contacts', row); closeSheet(); return; }
        case 'personForm': {
          const row = { name: v('name'), colour: v('colour') };
          if (f.elements.kind) { row.kind = v('kind'); row.drives = f.elements.drives.checked; row.sees_all = f.elements.sees_all.checked; }
          if (f.dataset.id) await upd('people', { id: f.dataset.id }, row);
          else { const id = v('name').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'person'; await ins('people', Object.assign({ id: S.d.people.some((p) => p.id === id) ? id + '-' + Date.now().toString(36).slice(-3) : id, sort: 100 + S.d.people.length }, row)); }
          closeSheet(); return;
        }
        case 'memberAdd': await ins('members', { email: v('email').toLowerCase(), name: v('name'), role: 'adult', person: v('person') || null }); toast('Added. They can now create their login'); return;
      }
    } catch (e) { if (sub) sub.disabled = false; console.warn(e); }
  });
  document.addEventListener('change', async (ev) => {
    if (ev.target.id === 'themeSel') { lsSet('fam-theme', ev.target.value); applyTheme(); }
    if (ev.target.id === 'pmAmt') { await upsert('settings', { key: 'pocket_money', value: Number(ev.target.value || 0), updated_at: new Date().toISOString() }); toast('Pocket money set to ' + money(ev.target.value || 0)); }
  });
  function applyTheme() { const t = lsGet('fam-theme'); if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); }
  applyTheme();

  // ------------------------------------------------------------------ auth
  async function doAuth(f) {
    S.authErr = S.authMsg = '';
    const email = f.email ? f.email.value.trim().toLowerCase() : '', password = f.password ? f.password.value : '';
    if (email) lsSet('fam-last-email', email);
    if (S.authView === 'forgot') return forgot(email);
    if (S.authView === 'reset') {
      if (f.password2 && f.password2.value !== password) { S.authErr = 'Those two passwords don\'t match.'; renderAuth(); return; }
      if (!S.session) { S.authErr = 'Still checking the link. Wait a second and try again.'; renderAuth(); return; }
      const { error } = await sb.auth.updateUser({ password });
      if (error) S.authErr = /different/i.test(error.message) ? 'Pick a password you haven\'t used before.' : error.message;
      else { S.authView = 'signin'; S.authErr = ''; history.replaceState(null, '', location.pathname); toast('New password saved ✓'); await boot(); return; }
    } else if (S.authView === 'signup') {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { app: 'family', name: f.name.value.trim(), mobile: f.mobile.value.trim() }, emailRedirectTo: location.origin + '/family/' } });
      if (error) S.authErr = /registered/i.test(error.message) ? 'That email already has a login (maybe from Trip Log). Sign in with that password instead.' : error.message;
      else if (!data.session) { S.authView = 'signin'; S.authMsg = 'Nearly done. Tap the link in the email we\'ve just sent, then sign in here.'; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) S.authErr = /invalid/i.test(error.message) ? 'That password doesn\'t match this email. If you use Trip Log, it\'s the same password. Or tap Forgot password to set a new one.' : /confirm/i.test(error.message) ? 'Tap the link in the confirmation email first, then sign in.' : error.message;
    }
    renderAuth();
  }
  async function forgot(email) {
    if (!email) { S.authErr = 'Type your email first.'; renderAuth(); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/family/' });
    if (error) { S.authErr = /rate|seconds/i.test(error.message) ? 'Just sent one. Wait a minute, then try again.' : error.message; renderAuth(); return; }
    S.authErr = ''; S.resetEmail = email; S.authView = 'code'; renderAuth();
  }

  // shared with money.js (Money tab)
  window.HUB = { sb, S, render, toast, openSheet, closeSheet, header };

  // ------------------------------------------------------------------ boot
  async function boot() {
    S.loaded = false; render();
    const { data: m } = await sb.from('fam_members').select('*').eq('email', S.user.email.toLowerCase()).maybeSingle();
    S.member = m || (S.user.email === 'info@dunnworks.io' ? { email: S.user.email, name: 'Dunnworks', role: 'admin' } : null);
    // a personal login (Zoe's, Nana's) is always that person; the shared login picks per device
    if (S.member && S.member.person) { S.me = S.member.person; lsSet('fam-me', S.me); }
    if (S.member) { await load(); await loadShopHistory(); listen(); }
    S.loaded = true; render();
    if (S.member) { syncCal(true); }
  }
  sb.auth.onAuthStateChange((evt, session) => {
    if (evt === 'PASSWORD_RECOVERY' || (RECOVERY && S.authView === 'reset') || (S.authView === 'reset' && S.resetEmail)) { S.session = session; S.user = session ? session.user : null; S.authView = 'reset'; renderAuth(); return; }
    const was = S.user && S.user.id;
    S.session = session; S.user = session ? session.user : null;
    if (!session) { S.loaded = false; render(); return; }
    if (was !== S.user.id && S.authView !== 'reset') setTimeout(boot, 0);
  });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && S.member) {
      const last = render.visAt || 0; if (Date.now() - last < 60e3) return; render.visAt = Date.now();
      await load(); if ($sheet.hidden) render(); syncCal(true);
    }
  });
  setInterval(() => { if (document.visibilityState === 'visible' && S.member && $sheet.hidden) syncCal(true); }, 10 * 60e3);
  // tapping a reminder alert opens Reminders (the app may already be open)
  window.addEventListener('hashchange', () => { if (/^#(nudges|todos)/.test(location.hash)) { S.tab = 'home'; S.sub = 'nudges'; S.todoSeg = /^#nudges/.test(location.hash) ? 'rem' : 'todo'; if (S.member) { load(['nudges', 'todos']).then(render); } } });
  (async () => { const { data } = await sb.auth.getSession(); if (!data.session) { S.session = null; render(); } })();
  if ('serviceWorker' in navigator) {
    // when a new version takes over, reload once so the phone shows it straight away
    let reloaded = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded && $sheet.hidden) { reloaded = true; location.reload(); } });
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => {
      r.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); });
    }).catch(() => {}));
  }
})();
