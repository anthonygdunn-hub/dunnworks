/* Dunn Hub — Money. A Monefy-style personal money tracker inside Dunn Hub.
 * Private by design: Money has its own sign-in (separate from the joint hub login), and the
 * database only ever returns rows owned by the person signed in to Money. Anyone already in
 * Dunn Hub can set up their own Money login from this tab. See supabase/family-money.sql.
 * Needs window.HUB (exposed by app.js). Plain JS, no build step.
 */
(function () {
  'use strict';
  const H = () => window.HUB;
  const isMoneyLink = /[?&]money=1\b/.test(location.search);
  const sbm = window.supabase.createClient(FAM.url, FAM.key, {
    auth: { storageKey: 'fam-money-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: isMoneyLink }
  });

  const T = ['accounts', 'categories', 'budgets', 'recurring'];
  const M = {
    session: null, user: null, started: false, ready: false, busy: false,
    authView: 'signin', authErr: '', authMsg: '',
    seg: 'overview', period: lsGet('fam-money-period') || 'month', anchor: new Date(), acct: 'all', cat: null, q: '',
    d: { accounts: [], categories: [], budgets: [], recurring: [], tx: [] },
    fold: new Set(), draft: null, push: { sub: null, budgets: true, bills: true, checked: false },
    users: null, restore: null
  };

  // ------------------------------------------------------------------ helpers
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const todayS = () => iso(new Date());
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fmtD = (d) => DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
  const gbp = (n, sign) => { const v = Math.round(Number(n || 0) * 100) / 100; const s = '£' + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (v < 0 ? '−' : sign && v > 0 ? '+' : '') + s; };
  const gbpShort = (n) => { const v = Math.abs(Number(n || 0)); return '£' + (v >= 10000 ? (v / 1000).toFixed(v >= 100000 ? 0 : 1) + 'k' : v.toLocaleString('en-GB', { maximumFractionDigits: v % 1 ? 2 : 0, minimumFractionDigits: v % 1 ? 2 : 0 })); };
  const toast = (m) => H().toast(m);
  const rerender = () => { const h = H(); if (h && h.S.tab === 'money') h.render(); };
  const acc = (id) => M.d.accounts.find((a) => a.id === id);
  const cat = (id) => M.d.categories.find((c) => c.id === id);
  const accName = (id) => (acc(id) || { name: 'Deleted account' }).name;
  const liveAccounts = () => M.d.accounts.filter((a) => !a.archived);
  const byName = (a, b) => a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' });
  const cats = (kind) => M.d.categories.filter((c) => c.kind === kind && !c.archived).sort(byName);
  const ICONS = ['🛒', '🍔', '☕', '🍺', '⛽', '🚗', '🚆', '🅿️', '💡', '🔥', '💧', '📱', '🌐', '🏠', '🛠️', '🧸', '🎒', '👕', '🛍️', '💊', '💇', '🏋️', '⛳', '⚽', '🎬', '🎮', '📚', '🎁', '✈️', '🏖️', '🐾', '📺', '🎵', '🍷', '🚬', '💳', '🏦', '💵', '🐷', '💼', '👥', '👨‍👩‍👧‍👦', '🛡️', '🧾', '💷', '↩️', '❤️', '🏷️'];
  const COLS = ['#16938f', '#2f9e5b', '#5aa34a', '#3b7dd8', '#2bb0c9', '#6b6fd6', '#8a5cd6', '#e8546f', '#d6609c', '#d23c3c', '#f07b3f', '#f2b33d', '#a8763e', '#9a9fab'];
  const FREQ = { weekly: 'Every week', fortnightly: 'Every 2 weeks', fourweekly: 'Every 4 weeks', monthly: 'Every month', bimonthly: 'Every 2 months', quarterly: 'Every 3 months', halfyearly: 'Every 6 months', yearly: 'Every year' };
  const WD = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
  const REMIND = { before: 'Day before', day: 'On the day', none: 'No reminder' };
  const KINDS = { current: 'Current account', savings: 'Savings', credit: 'Credit card', cash: 'Cash', other: 'Other' };
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
  const R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
  const head = (title) => `<div class="sheet-head"><h2>${title}</h2><button type="button" class="icon-btn" data-close>${X}</button></div>`;

  // mirrors fam_money_next() in the database
  function nextDate(freq, d, anchor, wd) {
    if (freq === 'weekly' && wd && wd.length) { for (let k = 1; k <= 7; k++) { const x = addDays(d, k); if (wd.includes(x.getDay())) return x; } }
    if (freq === 'weekly') return addDays(d, 7);
    if (freq === 'fortnightly') return addDays(d, 14);
    if (freq === 'fourweekly') return addDays(d, 28);
    if (freq === 'yearly') { const x = new Date(d); x.setFullYear(x.getFullYear() + 1); return x; }
    const n = { bimonthly: 2, quarterly: 3, halfyearly: 6 }[freq] || 1;
    const m = new Date(d.getFullYear(), d.getMonth() + n, 1); const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    return new Date(m.getFullYear(), m.getMonth(), Math.min(anchor || d.getDate(), last));
  }
  const shortD = (s) => { const x = parse(s); return x.getDate() + ' ' + MON[x.getMonth()] + (x.getFullYear() !== new Date().getFullYear() ? ' ' + x.getFullYear() : ''); };
  function schedSummary(freq, wd, start, until, remind) {
    if (!freq || freq === 'none') return '';
    const days = freq === 'weekly' && wd && wd.length ? ': ' + WD.filter(([n]) => wd.includes(n)).map(([, l]) => l).join(', ') : '';
    return `${FREQ[freq]}${days} · starts ${start ? shortD(start) : '…'} · ${until ? 'ends ' + shortD(until) : 'never ends'} · ${REMIND[remind || 'before'].toLowerCase()}`;
  }
  // Monefy-style schedule: how often (+ weekdays), when it ends, when to remind
  function schedHTML(sc, forRec) {
    const wd = sc.weekdays || [], on = forRec || (sc.freq && sc.freq !== 'none');
    return `<div class="m-sched">
      <label class="f"><span>${forRec ? 'How often' : 'Repeat'}</span><select name="${forRec ? 'freq' : 'repeat'}" data-msched>${forRec ? '' : `<option value="none">${sc.rec ? 'Stop repeating' : 'Just once'}</option>`}${Object.entries(FREQ).map(([k, l]) => `<option value="${k}" ${sc.freq === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="m-sbody" ${on ? '' : 'hidden'}>
        <div class="m-wd" ${sc.freq === 'weekly' ? '' : 'hidden'}><div class="f-l">On these days</div><div class="m-wdays">${WD.map(([n, l]) => `<button type="button" data-mwd="${n}" aria-pressed="${wd.includes(n)}">${l}</button>`).join('')}</div></div>
        <input type="hidden" name="weekdays" value="${wd.join(',')}">
        <div class="f-row"><label class="f"><span>Ends</span><select name="ends" data-msched><option value="never" ${sc.until ? '' : 'selected'}>Never</option><option value="on" ${sc.until ? 'selected' : ''}>On a date</option></select></label>
          <label class="f m-until" ${sc.until ? '' : 'hidden'}><span>Last one on</span><input type="date" name="until_on" value="${esc(sc.until || '')}"></label></div>
        <div class="f-l">Remind me</div><div class="m-rem">${Object.entries(REMIND).map(([k, l]) => `<button type="button" data-mrem="${k}" aria-pressed="${(sc.remind_on || 'before') === k}">${l}</button>`).join('')}</div>
        <input type="hidden" name="remind_on" value="${esc(sc.remind_on || 'before')}">
        <p class="m-ssum" data-msum>${esc(schedSummary(sc.freq, wd, sc.start, sc.until, sc.remind_on))}</p>
      </div></div>`;
  }
  // read the schedule fields of a form
  function readSched(f) {
    const freq = (f.elements.freq || f.elements.repeat).value;
    const wd = (f.elements.weekdays.value || '').split(',').filter((x) => x !== '').map(Number);
    const until = f.elements.ends.value === 'on' ? f.elements.until_on.value || null : null;
    return { freq, weekdays: freq === 'weekly' && wd.length ? wd : null, until_on: until, remind_on: f.elements.remind_on.value || 'before' };
  }
  function refreshSched(f) {
    if (!f) return;
    const freqEl = f.elements.freq || f.elements.repeat, freq = freqEl.value, body = f.querySelector('.m-sbody');
    if (body) body.hidden = freq === 'none';
    const wdBox = f.querySelector('.m-wd'); if (wdBox) wdBox.hidden = freq !== 'weekly';
    const startEl = f.elements.date || f.elements.next_on;
    if (freq === 'weekly' && !f.elements.weekdays.value && startEl && startEl.value) {
      const dow = parse(startEl.value).getDay(); f.elements.weekdays.value = String(dow);
      f.querySelectorAll('[data-mwd]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.mwd === dow));
    }
    const u = f.querySelector('.m-until'); if (u) u.hidden = f.elements.ends.value !== 'on';
    const lab = f.querySelector('[data-mstartlabel]'); if (lab) lab.textContent = freq === 'none' ? 'Date' : 'Starts on';
    const sc = readSched(f), sum = f.querySelector('[data-msum]');
    if (sum) sum.textContent = schedSummary(sc.freq, sc.weekdays, startEl && startEl.value, sc.until_on, sc.remind_on);
  }

  // ------------------------------------------------------------------ period
  function range() {
    const a = new Date(M.anchor); a.setHours(0, 0, 0, 0);
    if (M.period === 'day') return { from: iso(a), to: iso(a), label: iso(a) === todayS() ? 'Today' : fmtD(a) };
    if (M.period === 'week') { const s = addDays(a, -((a.getDay() + 6) % 7)), e = addDays(s, 6); return { from: iso(s), to: iso(e), label: s.getDate() + ' ' + MON[s.getMonth()] + ' – ' + e.getDate() + ' ' + MON[e.getMonth()] }; }
    if (M.period === 'year') return { from: a.getFullYear() + '-01-01', to: a.getFullYear() + '-12-31', label: String(a.getFullYear()) };
    if (M.period === 'all') return { from: '0000-01-01', to: '9999-12-31', label: 'All time' };
    const s = new Date(a.getFullYear(), a.getMonth(), 1), e = new Date(a.getFullYear(), a.getMonth() + 1, 0);
    return { from: iso(s), to: iso(e), label: MONL[s.getMonth()] + (s.getFullYear() !== new Date().getFullYear() ? ' ' + s.getFullYear() : '') };
  }
  function shift(dir) {
    const a = new Date(M.anchor);
    if (M.period === 'day') a.setDate(a.getDate() + dir);
    else if (M.period === 'week') a.setDate(a.getDate() + 7 * dir);
    else if (M.period === 'year') a.setFullYear(a.getFullYear() + dir);
    else if (M.period === 'month') { a.setDate(1); a.setMonth(a.getMonth() + dir); }
    M.anchor = a;
  }
  const inAcct = (t) => M.acct === 'all' || t.account_id === M.acct || t.to_account_id === M.acct;
  function periodTx() { const r = range(); return M.d.tx.filter((t) => t.on_date >= r.from && t.on_date <= r.to && inAcct(t)); }
  // repeats that haven't happened yet, shown ahead of time (not counted in balances)
  function upcoming() {
    const r = range(), today = todayS(), out = [];
    for (const x of M.d.recurring) {
      if (!x.active || (M.acct !== 'all' && x.account_id !== M.acct && x.to_account_id !== M.acct)) continue;
      let d = parse(x.next_on), n = 0;
      while (n++ < 400) {
        const ds = iso(d);
        if (ds > r.to || (x.until_on && ds > x.until_on)) break;
        if (ds >= r.from && ds > today) out.push({ id: 'p:' + x.id + ':' + ds, rec: x.id, kind: x.kind, amount: x.amount, category_id: x.category_id, account_id: x.account_id, to_account_id: x.to_account_id, note: x.note, on_date: ds });
        if (M.period === 'all' && ds > iso(addDays(new Date(), 366))) break;
        d = nextDate(x.freq, d, x.anchor_day, x.weekdays);
      }
    }
    return out.sort((a, b) => a.on_date.localeCompare(b.on_date));
  }
  function totals(list) {
    let inc = 0, exp = 0;
    for (const t of list) {
      if (t.kind === 'income') inc += +t.amount; else if (t.kind === 'expense') exp += +t.amount;
      else if (M.acct !== 'all') { if (t.to_account_id === M.acct) inc += +t.amount; else exp += +t.amount; }
    }
    return { inc, exp, net: inc - exp };
  }
  function balance(id) {
    const a = acc(id); let b = a ? +a.opening : 0;
    for (const t of M.d.tx) {
      if (t.account_id === id) b += t.kind === 'income' ? +t.amount : -t.amount;
      if (t.kind === 'transfer' && t.to_account_id === id) b += +t.amount;
    }
    return b;
  }
  function monthSpend() {
    const n = new Date(), from = iso(new Date(n.getFullYear(), n.getMonth(), 1)), to = todayS();
    const by = {}; let all = 0;
    for (const t of M.d.tx) if (t.kind === 'expense' && t.on_date >= from && t.on_date <= to) { all += +t.amount; by[t.category_id] = (by[t.category_id] || 0) + +t.amount; }
    return { by, all };
  }
  function budgetRows() {
    const s = monthSpend();
    return M.d.budgets.map((b) => { const spent = b.category_id ? s.by[b.category_id] || 0 : s.all; return { b, spent, pct: spent / b.amount * 100, c: b.category_id ? cat(b.category_id) : null }; })
      .sort((x, y) => (x.b.category_id ? 1 : 0) - (y.b.category_id ? 1 : 0) || y.pct - x.pct);
  }

  // ------------------------------------------------------------------ data
  async function loadTx() {
    const all = []; const step = 1000;
    for (let i = 0; i < 50; i++) {
      const { data, error } = await sbm.from('fam_money_tx').select('*').order('on_date', { ascending: false }).order('created_at', { ascending: false }).range(i * step, i * step + step - 1);
      if (error) { console.warn(error.message); break; }
      all.push(...data); if (data.length < step) break;
    }
    M.d.tx = all;
  }
  async function load(which) {
    const list = which || T.concat('tx');
    await Promise.all(list.map(async (t) => {
      if (t === 'tx') return loadTx();
      const { data, error } = await sbm.from('fam_money_' + t).select('*').order(t === 'recurring' ? 'next_on' : t === 'budgets' ? 'created_at' : 'sort', { ascending: true });
      if (!error) M.d[t] = data || []; else console.warn(t, error.message);
    }));
  }
  async function run(q, ok) { const { error } = await q; if (error) { toast('Could not save: ' + error.message); throw error; } if (ok) toast(ok); }
  async function start() {
    if (M.busy) return; M.busy = true;
    try {
      const { error } = await sbm.rpc('fam_money_setup');
      if (error) { M.authErr = /not allowed/i.test(error.message) ? 'That email is not set up for Money yet. Use "Set up my Money" to add it.' : error.message; await sbm.auth.signOut(); return; }
      const { data: n } = await sbm.rpc('fam_money_catchup');
      await load();
      if (n) toast(n + ' repeat' + (n > 1 ? 's' : '') + ' added');
      M.ready = true; checkPush();
    } finally { M.busy = false; rerender(); }
  }
  async function fn(body) {
    const { data, error } = await sbm.functions.invoke('fam-money', { body });
    if (error) { let msg = error.message; try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* keep */ } throw new Error(msg); }
    return data;
  }
  sbm.auth.onAuthStateChange((evt, session) => {
    if (evt === 'PASSWORD_RECOVERY') { M.session = session; M.authView = 'reset'; setTimeout(showReset, 0); return; }
    const was = M.user && M.user.id;
    M.session = session; M.user = session ? session.user : null;
    if (isMoneyLink && session) history.replaceState(null, '', location.pathname + '#money');
    if (!session) { M.ready = false; M.d = { accounts: [], categories: [], budgets: [], recurring: [], tx: [] }; rerender(); return; }
    if (was !== M.user.id && M.authView !== 'reset') setTimeout(start, 0);
  });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !M.ready) return;
    if (Date.now() - (M.visAt || 0) < 60e3) return; M.visAt = Date.now();
    await sbm.rpc('fam_money_catchup'); await load(); if (document.getElementById('sheet').hidden) rerender();
  });

  // ------------------------------------------------------------------ views
  function view() {
    const h = H();
    if (!M.started) { M.started = true; sbm.auth.getSession().then(({ data }) => { if (!data.session) rerender(); }); }
    if (!M.session) return h.header('Money', 'Private to you') + authView();
    if (!M.ready) return h.header('Money', 'Private to you') + '<div class="boot" style="min-height:40dvh"><p>Opening your money…</p></div>';
    const r = range();
    const segs = [['overview', 'Overview'], ['list', 'Spending'], ['budgets', 'Budgets'], ['more', 'More']];
    const top = `<div class="top"><div><h1>Money</h1><div class="date">🔒 ${esc(M.user.email)}</div></div><button class="me" data-m="lock">Lock</button></div>`;
    const seg = `<div class="seg">${segs.map(([id, l]) => `<button data-mseg="${id}" aria-pressed="${M.seg === id}">${l}</button>`).join('')}</div>`;
    if (M.seg === 'budgets') return top + seg + vBudgets();
    if (M.seg === 'more') return top + seg + vMore();
    const per = `<div class="m-period"><button class="icon-btn" data-mshift="-1" ${M.period === 'all' ? 'disabled' : ''} aria-label="Back">${L}</button>
      <button class="m-plabel" data-m="period"><b>${esc(r.label)}</b><span>${{ day: 'Day', week: 'Week', month: 'Month', year: 'Year', all: 'All' }[M.period]} ▾</span></button>
      <button class="icon-btn" data-mshift="1" ${M.period === 'all' ? 'disabled' : ''} aria-label="Forward">${R}</button></div>
      ${liveAccounts().length > 1 ? `<div class="chips"><button class="chip ${M.acct === 'all' ? 'm-on' : ''}" data-macct="all">All accounts</button>${liveAccounts().map((a) => `<button class="chip ${M.acct === a.id ? 'm-on' : ''}" data-macct="${a.id}">${esc(a.icon)} ${esc(a.name)}</button>`).join('')}</div>` : ''}`;
    return top + seg + per + (M.seg === 'list' ? vList() : vOverview());
  }

  function authView() {
    const v = M.authView;
    const msg = (M.authErr ? `<p class="err">${esc(M.authErr)}</p>` : '') + (M.authMsg ? `<p class="ok">${esc(M.authMsg)}</p>` : '');
    const intro = `<div class="card m-intro"><div class="m-lock">🔒</div><h2>Your own private money</h2><p class="muted">Track spending, budgets and bills. Money has its own sign-in, so only you can ever see your figures. Not the joint login, not anyone else.</p></div>`;
    if (v === 'join') return intro + `<form id="m-join" class="card"><h2 style="margin-bottom:12px">Set up my Money</h2>
      <label class="f"><span>Your name</span><input type="text" name="name" required maxlength="40" autocomplete="given-name"></label>
      <label class="f"><span>Your own email</span><input type="email" name="email" required autocomplete="email"></label>
      <label class="f"><span>Choose a password</span><input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
      ${msg}<button class="btn block" type="submit">Create my Money login</button>
      <p class="muted small" style="margin-top:10px">Use your own email, not the joint one, or anyone on the joint login could open it.</p>
      <p style="text-align:center"><button type="button" class="link" data-mauth="signin">Already set up? Sign in</button></p></form>`;
    return intro + `<form id="m-signin" class="card"><h2 style="margin-bottom:12px">Sign in to Money</h2>
      <label class="f"><span>Your email</span><input type="email" name="email" required autocomplete="email" value="${esc(lsGet('fam-money-email') || '')}"></label>
      <label class="f"><span>Password</span><input type="password" name="password" required autocomplete="current-password"></label>
      ${msg}<button class="btn block" type="submit">Sign in</button>
      <p style="text-align:center;margin:12px 0 4px"><button type="button" class="link" data-mauth="join">First time? Set up my Money</button></p>
      <p style="text-align:center;margin:0"><button type="button" class="link" data-mauth="forgot">Forgot password</button></p></form>`;
  }

  function donut(list) {
    const by = {}; let total = 0;
    for (const t of list) if (t.kind === 'expense') { by[t.category_id || 'none'] = (by[t.category_id || 'none'] || 0) + +t.amount; total += +t.amount; }
    const parts = Object.entries(by).sort((a, b) => b[1] - a[1]);
    const R0 = 70, C = 2 * Math.PI * R0; let off = 0;
    const arcs = total ? parts.map(([id, v]) => {
      const c = cat(id) || { colour: '#9a9fab' }; const len = v / total * C;
      const s = `<circle r="${R0}" cx="90" cy="90" fill="none" stroke="${esc(c.colour)}" stroke-width="26" stroke-dasharray="${Math.max(len - (parts.length > 1 ? 2 : 0), 0.5)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)" data-mcatf="${esc(id)}" class="m-arc"/>`;
      off += len; return s;
    }).join('') : `<circle r="${R0}" cx="90" cy="90" fill="none" stroke="var(--line)" stroke-width="26"/>`;
    return { svg: `<svg viewBox="0 0 180 180" class="m-donut" role="img" aria-label="Spending by category">${arcs}</svg>`, by, total };
  }

  function vOverview() {
    const list = periodTx(), t = totals(list), dn = donut(list);
    const ec = cats('expense');
    const tiles = ec.map((c) => `<button class="m-tile" data-madd="expense" data-mc="${c.id}"><span class="m-ic" style="background:${esc(c.colour)}">${esc(c.icon)}</span><span class="m-tn">${esc(c.name)}</span><span class="m-ta">${dn.by[c.id] ? gbpShort(dn.by[c.id]) : ''}</span></button>`).join('');
    const warn = budgetRows().filter((x) => x.pct >= 80).slice(0, 3).map((x) => `<button class="alert ${x.pct >= 100 ? 'bad' : 'warn'}" data-mseg="budgets"><span class="ic">${x.c ? esc(x.c.icon) : '💷'}</span><span><b>${x.c ? esc(x.c.name) : 'Total spending'}: ${x.pct >= 100 ? 'over budget' : Math.floor(x.pct) + '% used'}</b>${gbp(x.spent)} of ${gbp(x.b.amount)} this month${x.pct >= 100 ? ' · ' + gbp(x.spent - x.b.amount) + ' over' : ' · ' + gbp(x.b.amount - x.spent) + ' left'}</span></button>`).join('');
    const bal = M.acct === 'all' ? liveAccounts().reduce((a, x) => a + balance(x.id), 0) : balance(M.acct);
    const top = Object.entries(dn.by).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return warn + `<div class="card m-hero">
        <div class="m-ring">${dn.svg}<div class="m-centre"><span>Spent</span><b>${gbpShort(t.exp)}</b><span class="m-inc">+${gbpShort(t.inc)} in</span></div></div>
        <div class="m-sum"><div><span>Money in</span><b class="m-pos">${gbp(t.inc)}</b></div><div><span>Money out</span><b class="m-neg">${gbp(t.exp)}</b></div><div><span>Difference</span><b class="${t.net < 0 ? 'm-neg' : 'm-pos'}">${gbp(t.net, true)}</b></div></div>
        ${top.length ? `<div class="m-top">${top.map(([id, v]) => { const c = cat(id) || { icon: '❔', name: 'No category', colour: '#9a9fab' }; return `<button class="m-toprow" data-mcatf="${esc(id)}"><span class="dot sm" style="background:${esc(c.colour)}"></span><span class="grow">${esc(c.icon)} ${esc(c.name)}</span><span class="faint small">${Math.round(v / dn.total * 100)}%</span><b>${gbp(v)}</b></button>`; }).join('')}</div>` : '<p class="muted" style="text-align:center;margin:6px 0 0">Nothing spent in this period yet.</p>'}
      </div>
      ${(() => { const u = upcoming(); if (!u.length) return ''; const ut = totals(u); return `<button class="alert m-upline" data-mseg="list"><span class="ic">📅</span><span><b>Coming up in ${esc(range().label)}</b>${u.length} repeat${u.length === 1 ? '' : 's'}${ut.inc ? ' · in ' + gbp(ut.inc) : ''}${ut.exp ? ' · out ' + gbp(ut.exp) : ''}</span></button>`; })()}
      <div class="m-actions"><button class="m-big m-minus" data-madd="expense">−<span>Spend</span></button><button class="m-big m-plus" data-madd="income">+<span>Income</span></button><button class="m-big m-move" data-madd="transfer">⇄<span>Move</span></button></div>
      <div class="section-title">Tap a category to add a spend</div><div class="m-tiles">${tiles}</div>
      <div class="card m-balance"><span>${M.acct === 'all' ? 'Balance across all accounts' : esc(accName(M.acct)) + ' balance'}</span><b class="${bal < 0 ? 'm-neg' : ''}">${gbp(bal)}</b></div>`;
  }

  function txRow(t) {
    const c = t.kind === 'transfer' ? { icon: '⇄', name: 'Move to ' + accName(t.to_account_id), colour: '#6b6fd6' } : cat(t.category_id) || { icon: '❔', name: 'No category', colour: '#9a9fab' };
    const sign = t.kind === 'income' || (t.kind === 'transfer' && M.acct !== 'all' && t.to_account_id === M.acct) ? 1 : t.kind === 'transfer' && M.acct === 'all' ? 0 : -1;
    return `<button class="row btnrow" data-mtx="${t.id}"><span class="m-ic sm" style="background:${esc(c.colour)}">${esc(c.icon)}</span>
      <div class="grow"><div class="title">${esc(t.note || c.name)}</div><div class="faint small">${t.note ? esc(c.name) + ' · ' : ''}${esc(accName(t.account_id))}${t.recurring_id ? ' · 🔁' : ''}</div></div>
      <b class="${sign > 0 ? 'm-pos' : sign < 0 ? '' : 'faint'}">${sign > 0 ? '+' : sign < 0 ? '−' : ''}${gbp(t.amount).replace('−', '')}</b></button>`;
  }
  // Monefy-style grouped list: balance bar, then Income, then each category (biggest first), entries under each
  function vList() {
    let list = periodTx();
    if (M.q) { const q = M.q.toLowerCase(); list = list.filter((t) => ((t.note || '') + ' ' + ((cat(t.category_id) || {}).name || '') + ' ' + accName(t.account_id)).toLowerCase().includes(q) || String(t.amount).includes(q)); }
    const t = totals(list);
    const groups = new Map();
    const add = (key, meta, x) => { if (!groups.has(key)) groups.set(key, Object.assign({ key, items: [], total: 0 }, meta)); const g = groups.get(key); g.items.push(x); g.total += +x.amount; };
    for (const x of list) {
      if (x.kind === 'income') add('income', { name: 'Income', icon: '💰', colour: 'var(--green)', inc: true, order: 0 }, x);
      else if (x.kind === 'expense') { const c = cat(x.category_id) || { name: 'No category', icon: '❔', colour: '#9a9fab' }; add('c:' + (x.category_id || 'none'), { name: c.name, icon: c.icon, colour: c.colour, order: 1 }, x); }
      else add('move', { name: 'Moves between accounts', icon: '⇄', colour: '#6b6fd6', move: true, order: 2 }, x);
    }
    let gs = [...groups.values()];
    if (M.cat) gs = gs.filter((g) => g.key === 'c:' + M.cat);
    const up = M.q || M.cat ? [] : upcoming(), ut = totals(up);
    if (up.length) gs.push({ key: 'upcoming', name: 'Coming up', icon: '📅', colour: 'var(--soft)', items: up, total: Math.abs(ut.net), up: true, sign: ut.net });
    // biggest first: groups by total, entries by amount
    gs.sort((a, b) => b.total - a.total);
    gs.forEach((g) => g.items.sort((a, b) => b.amount - a.amount || b.on_date.localeCompare(a.on_date)));
    const bal = t.net + ut.net;
    const c = M.cat ? cat(M.cat) || { icon: '❔', name: 'No category' } : null;
    const fmtShort = (d) => { const x = parse(d); return x.getDate() + ' ' + MON[x.getMonth()]; };
    const money2 = (n, cls) => { const v = gbp(n).replace('−', '').split('.'); return `<span class="m-amt ${cls || ''}">${v[0]}<small>.${v[1]}</small></span>`; };
    const entry = (x, g) => {
      const mark = x.recurring_id ? `<span class="m-rep ${g.inc ? 'm-pos' : g.move ? '' : 'm-neg'}">🔁</span>` : `<span class="m-pip" style="background:${g.inc ? 'var(--green)' : g.move ? '#6b6fd6' : 'var(--pink)'}"></span>`;
      const label = x.kind === 'transfer' ? (x.note || accName(x.account_id) + ' → ' + accName(x.to_account_id)) : x.note || (g.inc ? (cat(x.category_id) || {}).name || 'Income' : g.name);
      if (x.rec) { const inc = x.kind === 'income'; return `<button class="m-entry m-upc" data-mrec="${x.rec}"><span class="m-rep">🔁</span>${money2(x.amount, inc ? 'm-pos' : '')}<span class="m-enote">${esc(x.note)}</span><span class="m-edate">${fmtShort(x.on_date)}</span></button>`; }
      return `<button class="m-entry" data-mtx="${x.id}">${mark}${money2(x.amount, 'faint-amt')}<span class="m-enote">${esc(label)}</span><span class="m-edate">${fmtShort(x.on_date)}</span></button>`;
    };
    return `<button class="m-balbar ${bal < 0 ? 'neg' : ''}" data-m="period"><span>Balance</span>${bal < 0 ? '−' : ''}${money2(bal)}${up.length ? `<em>${gbp(Math.abs(t.net))} so far ${ut.net >= 0 ? '+' : '−'} ${gbp(Math.abs(ut.net))} coming up</em>` : ''}</button>
      <div class="add-row m-search"><input type="text" id="mSearch" placeholder="Search" value="${esc(M.q)}" autocomplete="off"><button class="btn ghost sm" data-madd="transfer" aria-label="Move between accounts">⇄ Move</button></div>
      ${c ? `<div class="chips"><button class="chip m-on" data-mcatf="">${esc(c.icon)} ${esc(c.name)} ✕</button></div>` : ''}
      ${gs.length ? `<div class="card m-groups">${gs.map((g) => { const open = !M.fold.has(g.key); return `<div class="m-group">
        <button class="m-ghead" data-mfold="${esc(g.key)}" aria-expanded="${open}"><span class="m-chev">${open ? '⌃' : '⌄'}</span><span class="m-ic sm" style="background:${g.colour}">${esc(g.icon)}</span>
          <span class="m-gname">${esc(g.name)}</span><span class="m-badge">${g.items.length}</span><span class="m-gtot ${g.up ? (g.sign >= 0 ? 'm-pos' : 'm-neg') : g.inc ? 'm-pos' : g.move ? '' : 'm-neg'}">${g.up ? (g.sign >= 0 ? '+' : '−') : ''}${money2(g.total)}</span></button>
        ${open ? `<div class="m-gitems">${g.up ? '<p class="faint small" style="margin:0 0 4px">Added to your accounts automatically on the day. Tap one to change the repeat.</p>' : ''}${g.items.map((x) => entry(x, g)).join('')}</div>` : ''}</div>`; }).join('')}</div>`
        : '<div class="card"><p class="empty">Nothing here for this period. Tap − or + to add something.</p></div>'}
      <div class="m-dock"><button class="m-circ m-circ-minus" data-madd="expense" aria-label="Add a spend">−</button><button class="m-circ m-circ-plus" data-madd="income" aria-label="Add income">+</button></div>`;
  }

  function bar(pct) { const p = Math.min(pct, 100); return `<div class="m-bar"><i style="width:${p}%;background:${pct >= 100 ? 'var(--red)' : pct >= 80 ? 'var(--gold)' : 'var(--green)'}"></i></div>`; }
  function vBudgets() {
    const rows = budgetRows(), n = new Date(), left = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate() - n.getDate() + 1;
    return `<p class="muted" style="margin:0 4px 12px">${MONL[n.getMonth()]} · ${left} day${left === 1 ? '' : 's'} left. You get a warning at 80% and when you go over.</p>
      ${rows.length ? `<div class="card">${rows.map((x) => `<button class="row btnrow m-budrow" data-mbud="${x.b.id}"><span class="m-ic sm" style="background:${x.c ? esc(x.c.colour) : 'var(--teal)'}">${x.c ? esc(x.c.icon) : '💷'}</span>
        <div class="grow"><div class="m-budtop"><span class="title">${x.c ? esc(x.c.name) : 'Total spending'}</span><span class="small ${x.pct >= 100 ? 'm-neg' : ''}"><b>${gbp(x.spent)}</b> / ${gbp(x.b.amount)}</span></div>${bar(x.pct)}
        <div class="faint small">${x.pct >= 100 ? gbp(x.spent - x.b.amount) + ' over' : gbp(x.b.amount - x.spent) + ' left · about ' + gbp((x.b.amount - x.spent) / left) + ' a day'}</div></div></button>`).join('')}</div>`
        : '<div class="card"><p class="empty">No budgets yet. Set one for total spending, or for things like eating out or fuel.</p></div>'}
      <button class="btn block" data-mbud="">Add a budget</button>`;
  }

  function vMore() {
    const accs = M.d.accounts, total = liveAccounts().reduce((a, x) => a + balance(x.id), 0);
    const rec = M.d.recurring;
    const p = M.push, supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const pushHtml = !supported ? `<p class="muted">${ios && !standalone ? 'On iPhone, add Dunn Hub to your Home Screen first (Share › Add to Home Screen), then open it from there to turn alerts on.' : "This browser can't do phone alerts."}</p>`
      : p.sub ? `<div class="alert good"><span class="ic">🔔</span><span><b>Alerts are on for this phone</b>Only for ${esc(M.user.email)}</span></div>
        <label class="switch">Budget warnings (80% and over)<input type="checkbox" id="mPushBud" ${p.budgets ? 'checked' : ''}></label>
        <label class="switch">Bills: due tomorrow and paid today<input type="checkbox" id="mPushBill" ${p.bills ? 'checked' : ''}></label>
        <div class="grid2"><button class="btn ghost sm" data-m="pushtest">Send a test</button><button class="btn danger sm" data-m="pushoff">Turn off</button></div>`
        : `<p class="muted">Get a ping when a budget hits 80% or goes over, the day before a bill's due, and when repeats are added.</p><button class="btn block" data-m="pushon">Turn on alerts for this phone</button>`;
    return `<div class="card"><div class="card-h"><h2>Accounts</h2><b>${gbp(total)}</b></div>
        ${accs.map((a) => `<button class="row btnrow" data-macc="${a.id}"><span class="m-ic sm" style="background:${esc(a.colour)}">${esc(a.icon)}</span><div class="grow"><div class="title">${esc(a.name)}${a.archived ? ' <span class="chip">Hidden</span>' : ''}</div><div class="faint small">${KINDS[a.kind] || ''}</div></div><b class="${balance(a.id) < 0 ? 'm-neg' : ''}">${gbp(balance(a.id))}</b></button>`).join('')}
        <button class="btn block ghost" style="margin-top:8px" data-macc="">Add an account</button></div>
      <div class="card"><div class="card-h"><h2>Repeats</h2><span class="faint small">Bills, subscriptions, salary</span></div>
        ${rec.length ? rec.map((r) => { const c = r.kind === 'transfer' ? { icon: '⇄', colour: '#6b6fd6' } : cat(r.category_id) || { icon: '🔁', colour: '#9a9fab' }; return `<button class="row btnrow" data-mrec="${r.id}"><span class="m-ic sm" style="background:${esc(c.colour)}">${esc(c.icon)}</span><div class="grow"><div class="title">${esc(r.note)}${r.active ? '' : ' <span class="chip">Stopped</span>'}</div><div class="faint small">${FREQ[r.freq]}${r.active ? ' · next ' + fmtD(parse(r.next_on)) : ''}${r.remind ? ' · 🔔' : ''}</div></div><b class="${r.kind === 'income' ? 'm-pos' : ''}">${r.kind === 'income' ? '+' : ''}${gbp(r.amount)}</b></button>`; }).join('') : '<p class="empty">Nothing set to repeat yet. They post themselves on the day.</p>'}
        <button class="btn block ghost" style="margin-top:8px" data-mrec="">Add a repeat</button></div>
      <div class="card"><div class="card-h"><h2>Categories</h2></div>
        <div class="m-catlist">${M.d.categories.slice().sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'expense' ? -1 : 1) || byName(a, b)).map((c) => `<button class="m-catchip ${c.archived ? 'm-off' : ''}" data-mcate="${c.id}"><span class="m-ic xs" style="background:${esc(c.colour)}">${esc(c.icon)}</span>${esc(c.name)}${c.kind === 'income' ? ' <span class="faint">(in)</span>' : ''}</button>`).join('')}</div>
        <button class="btn block ghost" style="margin-top:10px" data-mcate="">Add a category</button></div>
      <div class="card"><h2>Phone alerts</h2>${pushHtml}</div>
      <div class="card"><h2>Export and backup</h2>
        <div class="grid2" style="margin-bottom:10px"><button class="btn ghost sm" data-m="csvperiod">CSV: ${esc(range().label)}</button><button class="btn ghost sm" data-m="csvall">CSV: everything</button></div>
        <button class="btn block ghost sm" data-m="backup">Download a full backup</button>
        <label class="btn block ghost sm" style="margin-top:10px">Restore from a backup<input type="file" id="mRestore" accept=".json,application/json" hidden></label>
        <p class="muted small" style="margin-top:8px">CSV opens in Excel or Google Sheets. A backup holds everything (accounts, categories, budgets, repeats and every entry) and can be restored here.</p></div>
      <div class="card"><h2>Signed in to Money as</h2><div class="row"><div class="grow"><div class="title">${esc(M.user.email)}</div><div class="faint small">Only this login can see this money</div></div></div>
        <div class="grid2"><button class="btn ghost sm" data-m="lock">Lock (sign out)</button><button class="btn ghost sm" data-m="pwchange">Change password</button></div></div>`;
  }

  // ------------------------------------------------------------------ sheets
  function txSheet(id, kind, catId) {
    const t = id ? M.d.tx.find((x) => x.id === id) : null;
    const lastAcc = lsGet('fam-money-acc');
    const defAcc = (acc(lastAcc) && !acc(lastAcc).archived ? lastAcc : (liveAccounts()[0] || {}).id) || '';
    M.draft = t ? { id: t.id, kind: t.kind, expr: String(Math.round(+t.amount * 100)), cat: t.category_id, account: t.account_id, to: t.to_account_id, date: t.on_date, note: t.note || '', rec: t.recurring_id,
        repeat: (() => { const r = M.d.recurring.find((x) => x.id === t.recurring_id); return r && r.active ? r.freq : 'none'; })(), future: true,
        ...(() => { const r = M.d.recurring.find((x) => x.id === t.recurring_id); return r ? { weekdays: r.weekdays || [], until: r.until_on, remind_on: r.remind_on || 'before' } : {}; })() }
      : { id: null, kind: kind || 'expense', expr: '', cat: catId || null, account: M.acct !== 'all' ? M.acct : defAcc, to: '', date: M.period === 'day' ? iso(M.anchor) : todayS(), note: '', repeat: 'none' };
    if (!t && M.draft.kind === 'transfer') M.draft.to = (liveAccounts().find((a) => a.id !== M.draft.account) || {}).id || '';
    drawTx();
  }
  // calculator maths with the usual order (× and ÷ before + and −)
  // Till-style entry: amounts are typed in pence and fill from the right (3 0 9 9 = £30.99).
  // A number straight after × or ÷ is a plain number (1250 × 3 = £37.50).
  function tokens(e) {
    const tok = String(e || '').match(/\d+|[+\-*/]/g) || []; let prev = null;
    return tok.map((t) => { const isNum = /\d/.test(t), plain = isNum && (prev === '*' || prev === '/'); prev = t; return { t, isNum, val: isNum ? (plain ? +t : +t / 100) : null, plain }; });
  }
  function evalExpr(e) {
    const tok = tokens(e); if (!tok.length) return 0;
    const terms = []; let op = '+', cur = null, mul = null;
    const flush = () => { if (cur === null) return; terms.push(op === '-' ? -cur : cur); cur = null; };
    for (const x of tok) {
      if (x.t === '+' || x.t === '-') { flush(); op = x.t; mul = null; }
      else if (x.t === '*' || x.t === '/') { mul = x.t; }
      else if (cur === null || mul === null) cur = x.val;
      else { cur = mul === '*' ? cur * x.val : x.val === 0 ? cur : cur / x.val; mul = null; }
    }
    flush();
    return Math.max(0, Math.round(terms.reduce((a, v) => a + v, 0) * 100) / 100);
  }
  const showSum = (e) => {
    const tok = tokens(e); if (!tok.some((x) => !x.isNum)) return '';
    const txt = tok.map((x) => (x.isNum ? (x.plain ? String(x.val) : '£' + x.val.toFixed(2)) : { '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' }[x.t])).join('');
    return `<span class="m-expr">${esc(txt)} =</span>`;
  };
  const amountBox = (e) => `<div class="m-abtns"><button type="button" class="m-del" data-mkey="⌫" aria-label="Delete last">⌫</button><button type="button" class="m-clr" data-mkey="C">Clear</button></div><div class="m-aval">${showSum(e)}<b id="mAmt">${gbp(evalExpr(e)).replace('−', '')}</b></div>`;
  function drawTx() {
    const d = M.draft, list = d.kind === 'transfer' ? [] : cats(d.kind);
    if (d.kind !== 'transfer' && d.cat && !list.find((c) => c.id === d.cat)) d.cat = null;
    const accs = liveAccounts().concat(M.d.accounts.filter((a) => a.archived && (a.id === d.account || a.id === d.to)));
    const opts = (sel, skip) => accs.filter((a) => a.id !== skip).map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('');
    H().openSheet(`<form id="m-tx">${head(d.id ? 'Edit entry' : 'New entry')}
      <div class="seg m-kinds">${[['expense', '− Spend'], ['income', '+ Income'], ['transfer', '⇄ Move']].map(([k, l]) => `<button type="button" data-mkind="${k}" aria-pressed="${d.kind === k}">${l}</button>`).join('')}</div>
      <div class="m-amount m-k-${d.kind}">${amountBox(d.expr)}</div>
      <div class="m-pad">${['1', '2', '3', '+', '4', '5', '6', '−', '7', '8', '9', '×', '00', '0', '=', '÷'].map((k) => `<button type="button" data-mkey="${k}" class="${/[−+×÷=]/.test(k) ? 'm-op' : ''}">${k}</button>`).join('')}</div>
      ${d.kind === 'transfer' ? `<div class="f-row"><label class="f"><span>From</span><select name="account">${opts(d.account)}</select></label><label class="f"><span>To</span><select name="to">${opts(d.to, d.account)}</select></label></div>`
        : `<label class="f"><span>Category</span><select name="cat" class="m-catsel"><option value="">Choose a category</option>${list.map((c) => `<option value="${c.id}" ${d.cat === c.id ? 'selected' : ''}>${esc(c.icon)}  ${esc(c.name)}</option>`).join('')}</select></label>
        <label class="f"><span>Account</span><select name="account">${opts(d.account)}</select></label>`}
      <label class="f"><span data-mstartlabel>${d.repeat && d.repeat !== 'none' ? 'Starts on' : 'Date'}</span><input type="date" name="date" value="${esc(d.date)}" required data-msched></label>
      ${schedHTML({ freq: d.repeat, weekdays: d.weekdays, until: d.until, remind_on: d.remind_on, start: d.date, rec: d.rec }, false)}
      ${d.rec && M.d.recurring.find((x) => x.id === d.rec) ? `<label class="switch">Also change the future repeats (amount, category, account, note)<input type="checkbox" name="future" ${d.future ? 'checked' : ''}></label>
        <p class="small" style="margin:-4px 0 12px"><button type="button" class="link" data-mrec="${d.rec}">🔁 Edit the repeat itself (next date, amount and more)</button></p>` : ''}
      <label class="f"><span>Note</span><input type="text" name="note" maxlength="120" value="${esc(d.note)}" placeholder="${d.kind === 'income' ? 'e.g. December pay' : d.kind === 'transfer' ? 'e.g. Savings pot' : 'e.g. Tesco big shop'}"></label>
      <div class="sheet-actions">${d.id ? `<button type="button" class="btn danger" data-m="deltx">Delete</button>` : ''}<button class="btn ${d.kind === 'expense' ? 'pink' : ''}" type="submit">Save</button></div></form>`);
  }
  function grabDraft() {
    const f = document.getElementById('m-tx'); if (!f || !M.draft) return;
    const v = (n) => (f.elements[n] ? f.elements[n].value : undefined);
    if (v('cat') !== undefined) M.draft.cat = v('cat') || null;
    if (v('account') !== undefined) M.draft.account = v('account');
    if (v('to') !== undefined) M.draft.to = v('to');
    if (v('date') !== undefined) M.draft.date = v('date');
    if (v('note') !== undefined) M.draft.note = v('note');
    if (v('repeat') !== undefined) M.draft.repeat = v('repeat');
    if (f.elements.ends) { const sc = readSched(f); M.draft.weekdays = sc.weekdays || []; M.draft.until = sc.until_on; M.draft.remind_on = sc.remind_on; }
    if (f.elements.future) M.draft.future = f.elements.future.checked;
  }
  function key(k) {
    const d = M.draft; let e = d.expr;
    const OPS = { '+': '+', '−': '-', '×': '*', '÷': '/' };
    const last = () => e.split(/[+\-*/]/).pop();
    if (k === 'C') e = '';
    else if (k === '⌫') e = e.slice(0, -1);
    else if (k === '=') { const v = evalExpr(e); e = v ? String(Math.round(v * 100)) : ''; }
    else if (OPS[k]) { if (!e) return; e = /[+\-*/]$/.test(e) ? e.slice(0, -1) + OPS[k] : e + OPS[k]; }
    else { if (last().length + k.length > 9 || e.length > 40) return; if (last() === '' && /^0+$/.test(k)) return; e += k; }
    d.expr = e;
    const box = document.querySelector('.m-amount');
    if (box) box.innerHTML = amountBox(e);
  }

  function accSheet(id) {
    const a = acc(id) || { name: '', kind: 'current', icon: '🏦', colour: '#16938f', opening: 0 };
    H().openSheet(`<form id="m-acc" data-id="${esc(id || '')}">${head(id ? 'Edit account' : 'New account')}
      <label class="f"><span>Name</span><input type="text" name="name" required maxlength="60" value="${esc(a.name)}" placeholder="e.g. Monzo, Barclaycard"></label>
      <label class="f"><span>Type</span><select name="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${a.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>Starting balance (what's in it today, before anything you add here)</span><input type="number" name="opening" step="0.01" value="${+a.opening || ''}" placeholder="0.00" inputmode="decimal"></label>
      ${iconColour(a)}
      ${id ? `<label class="switch">Hide this account<input type="checkbox" name="archived" ${a.archived ? 'checked' : ''}></label>` : ''}
      <div class="sheet-actions">${id ? `<button type="button" class="btn danger" data-m="delacc">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function catSheet(id) {
    const c = cat(id) || { name: '', kind: 'expense', icon: '🏷️', colour: '#9a9fab' };
    H().openSheet(`<form id="m-cat" data-id="${esc(id || '')}">${head(id ? 'Edit category' : 'New category')}
      <label class="f"><span>Name</span><input type="text" name="name" required maxlength="40" value="${esc(c.name)}"></label>
      <label class="f"><span>For</span><select name="kind"><option value="expense" ${c.kind === 'expense' ? 'selected' : ''}>Spending</option><option value="income" ${c.kind === 'income' ? 'selected' : ''}>Income</option></select></label>
      ${iconColour(c)}
      ${id ? `<label class="switch">Hide this category<input type="checkbox" name="archived" ${c.archived ? 'checked' : ''}></label>` : ''}
      <div class="sheet-actions">${id ? `<button type="button" class="btn danger" data-m="delcat">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function iconColour(x) {
    return `<div class="f-l">Icon</div><div class="m-icons">${ICONS.map((i) => `<button type="button" data-single="icon" data-v="${i}" aria-pressed="${x.icon === i}">${i}</button>`).join('')}</div><input type="hidden" name="icon" value="${esc(x.icon)}">
      <div class="f-l">Colour</div><div class="picks" style="margin-bottom:14px">${COLS.map((c) => `<button type="button" class="pick" data-single="colour" data-v="${c}" aria-pressed="${x.colour === c}"><span class="dot sm" style="background:${c}"></span></button>`).join('')}</div><input type="hidden" name="colour" value="${esc(x.colour)}">`;
  }
  function budSheet(id) {
    const b = M.d.budgets.find((x) => x.id === id) || { category_id: null, amount: '' };
    const used = new Set(M.d.budgets.filter((x) => x.id !== id).map((x) => x.category_id || 'all'));
    H().openSheet(`<form id="m-bud" data-id="${esc(id || '')}">${head(id ? 'Edit budget' : 'New monthly budget')}
      <label class="f"><span>For</span><select name="category">${used.has('all') ? '' : `<option value="" ${!b.category_id ? 'selected' : ''}>💷 Total spending</option>`}${cats('expense').filter((c) => !used.has(c.id)).map((c) => `<option value="${c.id}" ${b.category_id === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}</select></label>
      <label class="f"><span>Each month (£)</span><input type="number" name="amount" step="0.01" min="0.01" required value="${b.amount ? +b.amount : ''}" inputmode="decimal" placeholder="e.g. 400"></label>
      <div class="sheet-actions">${id ? `<button type="button" class="btn danger" data-m="delbud">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function recSheet(id) {
    const r = M.d.recurring.find((x) => x.id === id) || { kind: 'expense', amount: '', note: '', category_id: null, account_id: (liveAccounts()[0] || {}).id, to_account_id: null, freq: 'monthly', next_on: todayS(), until_on: null, remind_on: 'before', weekdays: null, active: true };
    const accs = liveAccounts();
    const ao = (sel) => accs.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('');
    H().openSheet(`<form id="m-rec" data-id="${esc(id || '')}">${head(id ? 'Edit repeat' : 'New repeat')}
      <label class="f"><span>Type</span><select name="kind" id="mRecKind"><option value="expense" ${r.kind === 'expense' ? 'selected' : ''}>Bill or spend</option><option value="income" ${r.kind === 'income' ? 'selected' : ''}>Income</option><option value="transfer" ${r.kind === 'transfer' ? 'selected' : ''}>Move between accounts</option></select></label>
      <label class="f"><span>Name</span><input type="text" name="note" required maxlength="80" value="${esc(r.note)}" placeholder="e.g. Netflix, Rent, Salary"></label>
      <label class="f"><span>Amount (£)</span><input type="number" name="amount" step="0.01" min="0.01" required value="${r.amount ? +r.amount : ''}" inputmode="decimal"></label>
      <label class="f m-notx"><span>Category</span><select name="category"><option value="">None</option>${M.d.categories.filter((c) => !c.archived).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'expense' ? -1 : 1) || byName(a, b)).map((c) => `<option value="${c.id}" data-kind="${c.kind}" ${r.category_id === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}${c.kind === 'income' ? ' (in)' : ''}</option>`).join('')}</select></label>
      <div class="f-row"><label class="f"><span>${r.kind === 'transfer' ? 'From' : 'Account'}</span><select name="account">${ao(r.account_id)}</select></label>
        <label class="f m-tx-only" ${r.kind === 'transfer' ? '' : 'hidden'}><span>To</span><select name="to">${ao(r.to_account_id || (accs.find((a) => a.id !== r.account_id) || {}).id)}</select></label></div>
      <label class="f"><span>${id ? 'Next one on' : 'Starts on'}</span><input type="date" name="next_on" required value="${esc(r.next_on)}" data-msched></label>
      ${schedHTML({ freq: r.freq, weekdays: r.weekdays || [], until: r.until_on, remind_on: r.remind_on || 'before', start: r.next_on }, true)}
      ${id ? `<label class="switch">Running<input type="checkbox" name="active" ${r.active ? 'checked' : ''}></label>` : ''}
      <p class="muted small">It adds itself on the day. If the date's today or earlier, it's added straight away.</p>
      <div class="sheet-actions">${id ? `<button type="button" class="btn danger" data-m="delrec">Delete</button>` : ''}<button class="btn" type="submit">Save</button></div></form>`);
  }
  function periodSheet() {
    H().openSheet(`<div>${head('Show')}${[['day', 'A day'], ['week', 'A week'], ['month', 'A month'], ['year', 'A year'], ['all', 'Everything']].map(([k, l]) => `<button class="row btnrow" data-mper="${k}"><div class="grow"><div class="title">${l}</div></div>${M.period === k ? '✓' : ''}</button>`).join('')}
      <button class="btn block ghost" style="margin-top:12px" data-mper="today">Jump to today</button></div>`);
  }
  function confirmSheet(title, body, act, label) {
    H().openSheet(`<div>${head(esc(title))}<p>${body}</p><div class="sheet-actions"><button class="btn ghost" data-close>Cancel</button><button class="btn danger" style="background:var(--red);color:#fff" data-m="${act}">${esc(label)}</button></div></div>`);
  }
  function showReset() {
    const app = document.getElementById('app');
    app.innerHTML = `<div class="auth"><h1>New Money password</h1><form id="m-reset" class="card" style="margin-top:16px"><label class="f"><span>New password</span><input type="password" name="password" minlength="8" required autocomplete="new-password"></label><p class="err" id="mResetErr" hidden></p><button class="btn block" type="submit">Save password</button></form></div>`;
  }

  // ------------------------------------------------------------------ export / backup
  function fileOut(name, text, type) {
    const blob = new Blob([text], { type });
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function csv(list, label) {
    const q = (s) => { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['Date', 'Type', 'Amount', 'Signed amount', 'Category', 'Account', 'To account', 'Note', 'Repeat']];
    list.slice().sort((a, b) => a.on_date.localeCompare(b.on_date)).forEach((t) => rows.push([t.on_date, { expense: 'Spend', income: 'Income', transfer: 'Move' }[t.kind], (+t.amount).toFixed(2), (t.kind === 'income' ? +t.amount : t.kind === 'expense' ? -t.amount : 0).toFixed(2), t.kind === 'transfer' ? '' : (cat(t.category_id) || {}).name || '', accName(t.account_id), t.to_account_id ? accName(t.to_account_id) : '', t.note || '', t.recurring_id ? 'Yes' : '']));
    fileOut('Money ' + label.replace(/[^\w\s-]/g, '').trim() + '.csv', '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv');
  }
  function backup() {
    const strip = (rows) => rows.map((r) => { const x = Object.assign({}, r); delete x.owner; return x; });
    const b = { app: 'dunn-hub-money', version: 1, exported_at: new Date().toISOString(), email: M.user.email, accounts: strip(M.d.accounts), categories: strip(M.d.categories), recurring: strip(M.d.recurring), budgets: strip(M.d.budgets), tx: strip(M.d.tx) };
    fileOut('Money backup ' + todayS() + '.json', JSON.stringify(b, null, 1), 'application/json');
  }
  async function restore() {
    const b = M.restore; if (!b) return;
    const chunk = async (t, rows) => { for (let i = 0; i < rows.length; i += 500) await run(sbm.from('fam_money_' + t).insert(rows.slice(i, i + 500))); };
    try {
      toast('Restoring…');
      await run(sbm.from('fam_money_budgets').delete().not('id', 'is', null));
      await run(sbm.from('fam_money_accounts').delete().not('id', 'is', null));      // takes entries and repeats with it
      await run(sbm.from('fam_money_categories').delete().not('id', 'is', null));
      await chunk('accounts', b.accounts); await chunk('categories', b.categories); await chunk('recurring', b.recurring);
      await chunk('tx', b.tx); await chunk('budgets', b.budgets);
      M.restore = null; await load(); H().closeSheet(); toast('Backup restored: ' + b.tx.length + ' entries');
    } catch (e) { M.restore = null; await load(); rerender(); toast('Restore stopped: ' + e.message); }
  }

  // ------------------------------------------------------------------ push
  async function checkPush() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      const reg = await navigator.serviceWorker.getRegistration('./'); if (!reg) return;
      const sub = await reg.pushManager.getSubscription(); if (!sub) { M.push.sub = null; return; }
      const { data } = await sbm.from('fam_money_push').select('budgets,bills').eq('endpoint', sub.endpoint).maybeSingle();
      M.push.sub = data ? sub : null; if (data) { M.push.budgets = data.budgets; M.push.bills = data.bills; }
    } catch (e) { console.warn(e); } finally { rerender(); }
  }
  const b64 = (s) => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
  async function pushOn() {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Alerts are blocked. Allow notifications for Dunn Hub in your phone settings.'); return; }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(FAM.moneyVapid) });
      await fn({ kind: 'subscribe', sub: sub.toJSON(), budgets: true, bills: true });
      M.push = { sub, budgets: true, bills: true, checked: true }; rerender(); toast('Alerts on for this phone');
    } catch (e) { toast('Could not turn on alerts: ' + e.message); }
  }

  // ------------------------------------------------------------------ hub admin card (Home › Settings)
  function settingsCard() {
    const h = H(); if (!h || !h.S.member || h.S.member.role !== 'admin') return '';
    if (M.users === null) { M.users = []; h.sb.from('fam_money_users').select('*').order('added_at').then(({ data }) => { M.users = data || []; h.render(); }); }
    return `<div class="card"><h2>Money logins</h2><p class="muted small">Each person's Money is private to their own login. Anyone in Dunn Hub can add themselves from the Money tab. Removing someone stops them signing in to Money, but nobody here can see their figures.</p>
      ${M.users.length ? M.users.map((u) => `<div class="row"><div class="grow"><div class="title">${esc(u.name)}</div><div class="faint small">${esc(u.email)}</div></div><button class="icon-btn" data-mdeluser="${esc(u.email)}" aria-label="Remove">🗑️</button></div>`).join('') : '<p class="empty">Nobody yet.</p>'}</div>`;
  }

  // ------------------------------------------------------------------ events
  document.addEventListener('click', async (ev) => {
    const t = ev.target.closest('[data-m],[data-mseg],[data-mshift],[data-macct],[data-madd],[data-mtx],[data-mkind],[data-mkey],[data-mpick],[data-macc],[data-mcate],[data-mbud],[data-mrec],[data-mcatf],[data-mper],[data-mauth],[data-mdeluser],[data-mfold],[data-mwd],[data-mrem]');
    if (!t) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    const d = t.dataset;
    if (d.mwd !== undefined) {
      const f = t.closest('form'); t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') !== 'true');
      f.elements.weekdays.value = [...f.querySelectorAll('[data-mwd][aria-pressed="true"]')].map((b) => b.dataset.mwd).join(',');
      refreshSched(f); return;
    }
    if (d.mrem) { const f = t.closest('form'); f.querySelectorAll('[data-mrem]').forEach((b) => b.setAttribute('aria-pressed', b === t)); f.elements.remind_on.value = d.mrem; refreshSched(f); return; }
    if (d.mfold) { if (M.fold.has(d.mfold)) M.fold.delete(d.mfold); else M.fold.add(d.mfold); rerender(); return; }
    if (d.mseg) { M.seg = d.mseg; rerender(); window.scrollTo(0, 0); return; }
    if (d.mshift) { shift(+d.mshift); rerender(); return; }
    if (d.macct) { M.acct = d.macct; rerender(); return; }
    if (d.mper) { if (d.mper === 'today') M.anchor = new Date(); else { M.period = d.mper; lsSet('fam-money-period', d.mper); } H().closeSheet(); return; }
    if (d.mcatf !== undefined) { M.cat = d.mcatf || null; if (M.cat) M.seg = 'list'; rerender(); return; }
    if (d.madd) return txSheet(null, d.madd, d.mc);
    if (d.mtx) return txSheet(d.mtx);
    if (d.mkind) { grabDraft(); M.draft.kind = d.mkind; if (d.mkind === 'transfer' && !M.draft.to) M.draft.to = (liveAccounts().find((a) => a.id !== M.draft.account) || {}).id || ''; drawTx(); return; }
    if (d.mkey) return key(d.mkey);
    if (d.mpick) { M.draft.cat = d.mpick; document.querySelectorAll('[data-mpick]').forEach((b) => b.setAttribute('aria-pressed', b === t)); return; }
    if (d.macc !== undefined) return accSheet(d.macc);
    if (d.mcate !== undefined) return catSheet(d.mcate);
    if (d.mbud !== undefined) return budSheet(d.mbud);
    if (d.mrec !== undefined) return recSheet(d.mrec);
    if (d.mauth) {
      if (d.mauth === 'forgot') {
        const email = (document.querySelector('#m-signin input[name=email]') || {}).value;
        if (!email) { M.authErr = 'Type your email first, then tap Forgot password.'; M.authMsg = ''; rerender(); return; }
        await sbm.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + '/family/?money=1' });
        M.authErr = ''; M.authMsg = 'If that email has a Money login, a reset link is on its way.'; rerender(); return;
      }
      M.authView = d.mauth; M.authErr = M.authMsg = ''; rerender(); return;
    }
    if (d.mdeluser) { await H().sb.from('fam_money_users').delete().eq('email', d.mdeluser); M.users = null; H().render(); toast('Removed from Money'); return; }
    switch (d.m) {
      case 'lock': await sbm.auth.signOut(); M.authView = 'signin'; M.seg = 'overview'; toast('Money locked'); return;
      case 'period': return periodSheet();
      case 'deltx': {
        const x = M.draft; await run(sbm.from('fam_money_tx').delete().eq('id', x.id), 'Deleted');
        M.d.tx = M.d.tx.filter((y) => y.id !== x.id); H().closeSheet(); return;
      }
      case 'delacc': M.pending = t.closest('form').dataset.id; return confirmSheet('Delete this account?', 'Every entry and repeat on it is deleted too. To keep the history, hide it instead.', 'delacc2', 'Delete it');
      case 'delacc2': await run(sbm.from('fam_money_accounts').delete().eq('id', M.pending), 'Account deleted'); await load(); H().closeSheet(); return;
      case 'delcat': M.pending = t.closest('form').dataset.id; return confirmSheet('Delete this category?', 'Entries in it are kept but show as "No category". To keep things tidy, hide it instead.', 'delcat2', 'Delete it');
      case 'delcat2': await run(sbm.from('fam_money_categories').delete().eq('id', M.pending), 'Category deleted'); await load(); H().closeSheet(); return;
      case 'delbud': await run(sbm.from('fam_money_budgets').delete().eq('id', document.getElementById('m-bud').dataset.id), 'Budget removed'); await load(['budgets']); H().closeSheet(); return;
      case 'delrec': await run(sbm.from('fam_money_recurring').delete().eq('id', document.getElementById('m-rec').dataset.id), 'Repeat deleted. Past entries are kept'); await load(['recurring', 'tx']); H().closeSheet(); return;
      case 'csvperiod': return csv(periodTx(), range().label);
      case 'csvall': return csv(M.d.tx, 'everything ' + todayS());
      case 'backup': return backup();
      case 'restore2': return restore();
      case 'pushon': return pushOn();
      case 'pushoff': { const s = M.push.sub; try { await fn({ kind: 'unsubscribe', endpoint: s.endpoint }); await s.unsubscribe(); } catch (e) { /* gone */ } M.push.sub = null; rerender(); toast('Alerts off for this phone'); return; }
      case 'pushtest': try { const r = await fn({ kind: 'test' }); toast(r.sent ? 'Test sent' : 'No phone to send to'); } catch (e) { toast(e.message); } return;
      case 'pwchange': H().openSheet(`<form id="m-pw">${head('Change Money password')}<label class="f"><span>New password</span><input type="password" name="password" minlength="8" required autocomplete="new-password"></label><button class="btn block" type="submit">Save</button></form>`); return;
    }
  }, true);

  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'mSearch') { M.q = ev.target.value; clearTimeout(M.qt); M.qt = setTimeout(() => { const pos = ev.target.selectionStart; rerender(); const i = document.getElementById('mSearch'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }, 250); }
  }, true);
  document.addEventListener('change', async (ev) => {
    const el = ev.target;
    if (el.hasAttribute && el.hasAttribute('data-msched')) { refreshSched(el.form); return; }
    if (el.id === 'mRecKind') { const f = el.form; f.querySelector('.m-tx-only').hidden = el.value !== 'transfer'; f.querySelector('.m-notx').hidden = el.value === 'transfer'; return; }
    if (el.name === 'account' && el.form && el.form.id === 'm-tx' && M.draft.kind === 'transfer') { grabDraft(); if (M.draft.to === M.draft.account) M.draft.to = (liveAccounts().find((a) => a.id !== M.draft.account) || {}).id || ''; drawTx(); return; }
    if (el.id === 'mPushBud' || el.id === 'mPushBill') {
      M.push.budgets = document.getElementById('mPushBud').checked; M.push.bills = document.getElementById('mPushBill').checked;
      try { await fn({ kind: 'prefs', endpoint: M.push.sub.endpoint, budgets: M.push.budgets, bills: M.push.bills }); toast('Saved'); } catch (e) { toast(e.message); }
      return;
    }
    if (el.id === 'mRestore' && el.files && el.files[0]) {
      try {
        const b = JSON.parse(await el.files[0].text());
        if (b.app !== 'dunn-hub-money' || !Array.isArray(b.tx)) throw new Error('That file is not a Money backup');
        M.restore = b; el.value = '';
        confirmSheet('Restore this backup?', `It's from ${esc(new Date(b.exported_at).toLocaleString('en-GB'))} with ${b.tx.length} entries and ${b.accounts.length} accounts. <b>Everything in your Money now is replaced.</b> Download a backup first if you're not sure.`, 'restore2', 'Replace and restore');
      } catch (e) { toast(e.message); el.value = ''; }
    }
  }, true);

  document.addEventListener('submit', async (ev) => {
    const f = ev.target; if (!f.id || !f.id.startsWith('m-')) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
    const sub = f.querySelector('[type=submit]'); if (sub) sub.disabled = true;
    try {
      switch (f.id) {
        case 'm-signin': {
          M.authErr = M.authMsg = ''; lsSet('fam-money-email', v('email').toLowerCase());
          const { error } = await sbm.auth.signInWithPassword({ email: v('email'), password: f.elements.password.value });
          if (error) { M.authErr = /invalid/i.test(error.message) ? 'Email or password not right.' : error.message; rerender(); }
          return;
        }
        case 'm-join': {
          M.authErr = M.authMsg = '';
          const email = v('email').toLowerCase(), name = v('name');
          const hub = H().S.user && H().S.user.email && H().S.user.email.toLowerCase();
          if (email === hub) { M.authErr = "That's the joint Dunn Hub email, so anyone on the joint login could see it. Use your own email."; rerender(); return; }
          const { error: e1 } = await H().sb.from('fam_money_users').insert({ email, name });
          if (e1 && e1.code !== '23505') { M.authErr = 'Could not add your email: ' + e1.message; rerender(); return; }
          const { data, error } = await sbm.auth.signUp({ email, password: f.elements.password.value, options: { data: { app: 'family-money', name }, emailRedirectTo: location.origin + '/family/?money=1' } });
          lsSet('fam-money-email', email);
          if (error) { M.authErr = /registered|exists/i.test(error.message) ? 'That email already has a login (maybe from another Dunnworks site). Sign in with that password, or tap Forgot password.' : error.message; M.authView = /registered|exists/i.test(error.message) ? 'signin' : 'join'; rerender(); }
          else if (!data.session) { M.authView = 'signin'; M.authMsg = 'Check your email to confirm, then come back and sign in.'; rerender(); }
          return;
        }
        case 'm-reset': case 'm-pw': {
          const { error } = await sbm.auth.updateUser({ password: f.elements.password.value });
          if (f.id === 'm-pw') { if (error) toast(error.message); else { toast('Password changed'); H().closeSheet(); } return; }
          if (error) { const e = document.getElementById('mResetErr'); e.textContent = error.message; e.hidden = false; if (sub) sub.disabled = false; return; }
          M.authView = 'signin'; history.replaceState(null, '', location.pathname + '#money');
          document.getElementById('app').innerHTML = '<div class="auth"><h1>Password saved</h1><p class="muted">Open Dunn Hub and sign in to Money with your new password.</p><button class="btn block" onclick="location.href=\'./#money\'">Open Dunn Hub</button></div>';
          return;
        }
        case 'm-tx': {
          grabDraft(); const d = M.draft, amount = evalExpr(d.expr);
          if (!(amount > 0)) { toast('Type an amount first'); if (sub) sub.disabled = false; return; }
          if (!d.account) { toast('Add an account first (Money › More)'); if (sub) sub.disabled = false; return; }
          if (d.kind === 'transfer' && (!d.to || d.to === d.account)) { toast('Pick two different accounts'); if (sub) sub.disabled = false; return; }
          if (d.repeat && d.repeat !== 'none' && d.until && d.until < (d.date || todayS())) { toast('The end date is before the start'); if (sub) sub.disabled = false; return; }
          const row = { kind: d.kind, amount, account_id: d.account, to_account_id: d.kind === 'transfer' ? d.to : null, category_id: d.kind === 'transfer' ? null : d.cat, on_date: d.date || todayS(), note: d.note.trim() || null };
          lsSet('fam-money-acc', d.account);
          if (d.id) {
            const r = d.rec ? M.d.recurring.find((x) => x.id === d.rec) : null;
            const dt = parse(row.on_date);
            if (r) {
              const patch = {};
              if (d.future) Object.assign(patch, { kind: row.kind, amount, account_id: row.account_id, to_account_id: row.to_account_id, category_id: row.category_id, note: (row.note || r.note).slice(0, 80) });
              if (d.repeat === 'none') { if (r.active) patch.active = false; }
              else {
                const wd = d.repeat === 'weekly' && d.weekdays && d.weekdays.length ? d.weekdays : null;
                Object.assign(patch, { until_on: d.until || null, remind_on: d.remind_on || 'before', remind: (d.remind_on || 'before') !== 'none', weekdays: wd });
                if (d.repeat !== r.freq || !r.active || String(wd || '') !== String(r.weekdays || '')) {
                  const last = M.d.tx.filter((x) => x.recurring_id === r.id && x.id !== d.id).map((x) => x.on_date).concat(row.on_date).sort().pop();
                  const anchor = dt.getDate();
                  Object.assign(patch, { freq: d.repeat, active: true, anchor_day: anchor, next_on: iso(nextDate(d.repeat, parse(last), anchor, wd)) });
                }
              }
              if (Object.keys(patch).length) await run(sbm.from('fam_money_recurring').update(patch).eq('id', r.id));
              await run(sbm.from('fam_money_tx').update(row).eq('id', d.id), d.repeat === 'none' && r.active ? 'Saved. It won\'t repeat any more' : 'Saved');
            } else if (d.repeat && d.repeat !== 'none') {
              const nm = row.note || (d.kind === 'transfer' ? 'Move to ' + accName(d.to) : (cat(d.cat) || {}).name || 'Repeat');
              const { data: rr, error } = await sbm.from('fam_money_recurring').insert({ kind: d.kind, amount, account_id: d.account, to_account_id: row.to_account_id, category_id: row.category_id, note: nm.slice(0, 80), freq: d.repeat, anchor_day: dt.getDate(), next_on: iso(nextDate(d.repeat, dt, dt.getDate(), d.repeat === 'weekly' && d.weekdays && d.weekdays.length ? d.weekdays : null)), weekdays: d.repeat === 'weekly' && d.weekdays && d.weekdays.length ? d.weekdays : null, until_on: d.until || null, remind_on: d.remind_on || 'before', remind: (d.remind_on || 'before') !== 'none' }).select('id').single();
              if (error) { toast('Could not save the repeat: ' + error.message); throw error; }
              await run(sbm.from('fam_money_tx').update(Object.assign(row, { recurring_id: rr.id })).eq('id', d.id), 'Saved. It now repeats ' + FREQ[d.repeat].toLowerCase());
            } else await run(sbm.from('fam_money_tx').update(row).eq('id', d.id), 'Saved');
            const { data: n } = await sbm.rpc('fam_money_catchup'); if (n) toast(n + ' repeat' + (n > 1 ? 's' : '') + ' added up to today');
            await load(['recurring']);
          } else {
            let recId = null;
            if (d.repeat && d.repeat !== 'none') {
              const dt = parse(row.on_date), nm = row.note || (d.kind === 'transfer' ? 'Move to ' + accName(d.to) : (cat(d.cat) || {}).name || 'Repeat');
              const { data: rr, error } = await sbm.from('fam_money_recurring').insert({ kind: d.kind, amount, account_id: d.account, to_account_id: row.to_account_id, category_id: row.category_id, note: nm.slice(0, 80), freq: d.repeat, anchor_day: dt.getDate(), next_on: iso(nextDate(d.repeat, dt, dt.getDate(), d.repeat === 'weekly' && d.weekdays && d.weekdays.length ? d.weekdays : null)), weekdays: d.repeat === 'weekly' && d.weekdays && d.weekdays.length ? d.weekdays : null, until_on: d.until || null, remind_on: d.remind_on || 'before', remind: (d.remind_on || 'before') !== 'none' }).select('id').single();
              if (error) { toast('Could not save the repeat: ' + error.message); throw error; }
              recId = rr.id;
            }
            await run(sbm.from('fam_money_tx').insert(Object.assign(row, { recurring_id: recId })), d.kind === 'expense' ? 'Spend added' : d.kind === 'income' ? 'Income added' : 'Moved');
            if (recId) { const { data: n } = await sbm.rpc('fam_money_catchup'); if (n) toast(n + ' earlier repeat' + (n > 1 ? 's' : '') + ' added up to today'); await load(['recurring']); }
          }
          await load(['tx']); H().closeSheet();
          if (d.kind === 'expense' && M.d.budgets.length) fn({ kind: 'check' }).catch(() => {});
          return;
        }
        case 'm-acc': {
          const row = { name: v('name'), kind: v('kind'), icon: v('icon') || '🏦', colour: v('colour'), opening: Number(v('opening') || 0), archived: !!(f.elements.archived && f.elements.archived.checked) };
          if (f.dataset.id) await run(sbm.from('fam_money_accounts').update(row).eq('id', f.dataset.id), 'Saved');
          else await run(sbm.from('fam_money_accounts').insert(Object.assign(row, { sort: M.d.accounts.length + 1 })), 'Account added');
          await load(['accounts']); H().closeSheet(); return;
        }
        case 'm-cat': {
          const row = { name: v('name'), kind: v('kind'), icon: v('icon') || '🏷️', colour: v('colour'), archived: !!(f.elements.archived && f.elements.archived.checked) };
          if (f.dataset.id) await run(sbm.from('fam_money_categories').update(row).eq('id', f.dataset.id), 'Saved');
          else await run(sbm.from('fam_money_categories').insert(Object.assign(row, { sort: 100 + M.d.categories.length })), 'Category added');
          await load(['categories']); H().closeSheet(); return;
        }
        case 'm-bud': {
          const row = { category_id: v('category') || null, amount: Number(v('amount')) };
          if (f.dataset.id) await run(sbm.from('fam_money_budgets').update(row).eq('id', f.dataset.id), 'Budget saved');
          else await run(sbm.from('fam_money_budgets').insert(row), 'Budget set');
          await load(['budgets']); H().closeSheet(); fn({ kind: 'check' }).catch(() => {}); return;
        }
        case 'm-rec': {
          const kind = v('kind'), next = v('next_on');
          const sc = readSched(f);
          if (sc.until_on && sc.until_on < next) { toast('The end date is before the start'); if (sub) sub.disabled = false; return; }
          const row = { kind, note: v('note'), amount: Number(v('amount')), freq: sc.freq, weekdays: sc.weekdays, account_id: v('account'), to_account_id: kind === 'transfer' ? v('to') : null, category_id: kind === 'transfer' ? null : v('category') || null, next_on: next, anchor_day: parse(next).getDate(), until_on: sc.until_on, remind_on: sc.remind_on, remind: sc.remind_on !== 'none', active: f.elements.active ? f.elements.active.checked : true };
          if (kind === 'transfer' && row.to_account_id === row.account_id) { toast('Pick two different accounts'); if (sub) sub.disabled = false; return; }
          if (f.dataset.id) await run(sbm.from('fam_money_recurring').update(row).eq('id', f.dataset.id), 'Repeat saved');
          else await run(sbm.from('fam_money_recurring').insert(row), 'Repeat added');
          const { data: n } = await sbm.rpc('fam_money_catchup'); if (n) toast(n + ' added for today or earlier');
          await load(['recurring', 'tx']); H().closeSheet(); return;
        }
      }
    } catch (e) { if (sub) sub.disabled = false; console.warn(e); }
  }, true);

  // swipe right = previous period, swipe left = next (Overview and Spending only)
  let sw = null;
  document.addEventListener('touchstart', (ev) => {
    const h = H(); sw = null;
    if (!h || h.S.tab !== 'money' || !M.ready || M.period === 'all' || (M.seg !== 'overview' && M.seg !== 'list')) return;
    if (!document.getElementById('sheet').hidden || ev.touches.length !== 1) return;
    if (ev.target.closest('.chips, input, select, textarea, .m-cpick, .tabs')) return;
    sw = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', (ev) => {
    if (!sw) return;
    const t = ev.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y, quick = Date.now() - sw.t < 800;
    sw = null;
    if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const dir = dx > 0 ? -1 : 1;
    shift(dir); rerender();
    const app = document.getElementById('app');
    app.classList.remove('m-swl', 'm-swr'); void app.offsetWidth; app.classList.add(dir > 0 ? 'm-swl' : 'm-swr');
    setTimeout(() => app.classList.remove('m-swl', 'm-swr'), 300);
  }, { passive: true });

  window.MONEY = { view, settingsCard, client: sbm };
})();
