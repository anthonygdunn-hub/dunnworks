/* Combustion CRM — Combustion Consulting's private pipeline.
 * Vanilla JS on Supabase. Data lives in the cc_* tables, protected by row level security:
 * only people on cc_members (and the Dunnworks owner) can read or change anything. */
(function () {
  'use strict';
  const sb = window.supabase.createClient(CC.url, CC.key, { auth: { storageKey: 'cc-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const STAGES = ['Prospect', 'Introduced', 'Said hello', 'Meeting', 'Proposal', 'Won', 'Lost'];
  const OPEN = STAGES.slice(0, 5);
  const KINDS = { call: 'Call', email: 'Email', hello: 'Said hello', meeting: 'Meeting', note: 'Note', linkedin: 'LinkedIn', stage: 'Stage change' };
  const TYPES = ['Generator maker', 'Engine maker', 'Overseas maker', 'Dealer network', 'OEM', 'Supplier', 'Expert network', 'Other'];
  const S = { session: null, me: null, member: null, view: 'home', param: null, accounts: [], contacts: [], deals: [], activities: [], tasks: [], templates: [], members: [],
    authView: 'signin', authErr: '', authMsg: '', resetEmail: '', filt: { pri: 'all', type: 'all', task: 'open', sort: 'priority', pipePri: 'all' } };
  const $app = document.getElementById('app'), $sheet = document.getElementById('sheet'), $card = $sheet.querySelector('.sheet-card'), $toast = document.getElementById('toast');

  // ------------------------------------------------------------------ helpers
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const fmtDate = (s) => { if (!s) return ''; const d = new Date(String(s).length <= 10 ? s + 'T12:00:00' : s); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  const fmtWhen = (s) => { const d = new Date(s); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  const money = (v) => v == null || v === '' ? '' : '£' + Number(v).toLocaleString('en-GB', { maximumFractionDigits: 0 });
  const dueCls = (d, done) => done || !d ? '' : d < today() ? 'over' : d === today() ? 'today' : '';
  const dueTxt = (d) => !d ? 'No date' : d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : d < today() ? fmtDate(d) + ' · overdue' : fmtDate(d);
  const stCls = (s) => 'stage st-' + String(s).replace(/\s/g, '-');
  const acc = (id) => S.accounts.find((a) => a.id === id);
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';
  const myName = () => (S.member && S.member.name) || (S.me && S.me.email) || '';
  const priRank = (p) => ({ A: 0, B: 1, C: 2 }[p] ?? 3);
  const dealFor = (aid) => { const ds = S.deals.filter((d) => d.account_id === aid); return ds.find((d) => OPEN.includes(d.stage)) || ds.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))[0]; };
  const openTasks = () => S.tasks.filter((t) => !t.done);
  const overdue = () => openTasks().filter((t) => t.due && t.due < today());
  function toast(m) { $toast.textContent = m; $toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { $toast.hidden = true; }, 2600); }
  function fail(error) { if (error) { console.error(error); toast('Something went wrong: ' + (error.message || error)); return true; } return false; }

  const I = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    pipe: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
    acc: '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M2 21h20M8 8h3M8 12h3M8 16h3"/>',
    con: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c2 .8 3.1 2.6 3.5 5.4"/>',
    task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/>',
    rep: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    set: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    back: '<path d="M15 18l-6-6 6-6"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    dl: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', ul: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>', out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

  // ------------------------------------------------------------------ theme
  function theme() { return document.documentElement.dataset.theme || 'dark'; }
  function setTheme(t) {
    document.documentElement.dataset.theme = t; lsSet('cc-theme', t);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === 'light' ? '#f3f4ee' : '#070907';
    document.querySelectorAll('.theme button').forEach((b) => b.classList.toggle('on', b.dataset.theme === t));
  }
  const themeToggle = () => `<div class="theme" data-tour="theme" role="group" aria-label="Light or dark view">
    <button data-theme="light" class="${theme() === 'light' ? 'on' : ''}" aria-label="Light view">${ic('sun')}<span class="lb">Light</span></button>
    <button data-theme="dark" class="${theme() === 'dark' ? 'on' : ''}" aria-label="Dark view">${ic('moon')}<span class="lb">Dark</span></button></div>`;

  // ------------------------------------------------------------------ data
  async function loadAll() {
    const q = (t, o) => sb.from(t).select('*').order(o.c, { ascending: o.a !== false });
    const [a, c, d, ac, t, tp, m] = await Promise.all([
      q('cc_accounts', { c: 'name' }), q('cc_contacts', { c: 'name' }), q('cc_deals', { c: 'created_at' }),
      q('cc_activities', { c: 'happened_at', a: false }), q('cc_tasks', { c: 'due' }), q('cc_templates', { c: 'sort' }), q('cc_members', { c: 'name' })]);
    const e = [a, c, d, ac, t, tp, m].find((r) => r.error); if (e) return fail(e.error);
    S.accounts = a.data; S.contacts = c.data; S.deals = d.data; S.activities = ac.data; S.tasks = t.data; S.templates = tp.data; S.members = m.data;
    S.member = S.members.find((x) => x.email === (S.me.email || '').toLowerCase()) || { name: S.me.email, role: 'admin' };
  }
  async function save(table, row, id) {
    const r = id ? await sb.from(table).update(row).eq('id', id).select().single() : await sb.from(table).insert(row).select().single();
    if (fail(r.error)) return null;
    const key = { cc_accounts: 'accounts', cc_contacts: 'contacts', cc_deals: 'deals', cc_activities: 'activities', cc_tasks: 'tasks', cc_templates: 'templates' }[table];
    if (key) { const i = S[key].findIndex((x) => x.id === r.data.id); if (i >= 0) S[key][i] = r.data; else S[key].push(r.data); }
    if (key === 'activities') S.activities.sort((x, y) => y.happened_at.localeCompare(x.happened_at));
    return r.data;
  }
  async function remove(table, id) {
    const { error } = await sb.from(table).delete().eq('id', id); if (fail(error)) return false;
    const key = { cc_accounts: 'accounts', cc_contacts: 'contacts', cc_deals: 'deals', cc_activities: 'activities', cc_tasks: 'tasks', cc_templates: 'templates' }[table];
    S[key] = S[key].filter((x) => x.id !== id);
    if (key === 'accounts') ['contacts', 'deals', 'activities', 'tasks'].forEach((k) => { S[k] = S[k].filter((x) => x.account_id !== id); });
    return true;
  }
  const logActivity = (o) => save('cc_activities', Object.assign({ happened_at: new Date().toISOString(), created_by: myName() }, o));

  // ------------------------------------------------------------------ routing
  function route() {
    const h = (location.hash || '#home').slice(1).split('/');
    S.view = h[0] || 'home'; S.param = h[1] || null; render(); window.scrollTo(0, 0); if (window.CCHELP) window.CCHELP.onRoute();
  }
  window.addEventListener('hashchange', route);
  const go = (h) => { if (location.hash === '#' + h) route(); else location.hash = h; };

  // ------------------------------------------------------------------ shell
  const NAV = [['home', 'Home', 'home'], ['pipeline', 'Pipeline', 'pipe'], ['accounts', 'Accounts', 'acc'], ['contacts', 'Contacts', 'con'], ['tasks', 'Tasks', 'task'], ['reports', 'Reports', 'rep'], ['more', 'Templates & settings', 'set']];
  const BNAV = [['home', 'Home', 'home'], ['pipeline', 'Pipeline', 'pipe'], ['accounts', 'Accounts', 'acc'], ['tasks', 'Tasks', 'task'], ['more', 'More', 'more']];
  function shell(inner) {
    const v = S.view === 'account' ? 'accounts' : S.view, od = overdue().length;
    const badge = (k) => k === 'tasks' && od ? `<span class="badge">${od}</span>` : '';
    return `<div class="shell">
      <aside class="side"><a class="brand" href="#home"><img src="icons/logo.webp" alt="Combustion Consulting"><span>CRM</span></a>
        <nav class="nav">${NAV.map(([k, l, i]) => `<button data-go="${k}" class="${v === k ? 'on' : ''}">${ic(i)}${l}${badge(k)}</button>`).join('')}</nav>
        <div class="side-foot"><button class="helpbtn" data-act="help" data-tour="help"><span class="qm">?</span>Help & Ask Claude</button>${themeToggle()}
          <div class="who"><div class="av">${esc(myName().slice(0, 1).toUpperCase())}</div><div style="min-width:0;flex:1"><b>${esc(myName())}</b><small>${esc(S.me.email)}</small></div></div>
          <button class="signout" data-act="signOut" data-tour="logout">${ic('out')}Log out</button></div></aside>
      <header class="mtop"><img src="icons/logo.webp" alt="Combustion Consulting"><div class="grow"></div><button class="mhelp" data-act="help" aria-label="Help">?</button>${themeToggle()}<button class="mout" data-act="signOut" data-tour="logout" aria-label="Log out">${ic('out')}</button></header>
      <main class="main">${inner}</main>
      <nav class="bnav">${BNAV.map(([k, l, i]) => `<button data-go="${k}" class="${v === k || (k === 'more' && ['contacts', 'reports'].includes(v)) ? 'on' : ''}">${ic(i)}${l}${badge(k)}</button>`).join('')}</nav></div>`;
  }
  const top = (title, sub, actions) => `<div class="top"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="grow"></div>
    <div class="search" data-tour="search"><span>${ic('search')}</span><input type="search" id="q" placeholder="Search accounts, people, deals" autocomplete="off"><div class="search-results" id="qr" hidden></div></div>${actions || ''}</div>`;

  function render() {
    if (!S.session) return renderAuth();
    if (!S.member) return;
    const views = { home: vHome, pipeline: vPipeline, accounts: vAccounts, account: vAccount, contacts: vContacts, tasks: vTasks, reports: vReports, more: vMore };
    $app.innerHTML = shell((views[S.view] || vHome)());
  }

  // ------------------------------------------------------------------ views
  function taskRow(t, showAcc = true) {
    const a = acc(t.account_id);
    return `<div class="row ${t.done ? 'done' : ''}"><button class="check ${t.done ? 'on' : ''}" data-act="toggleTask" data-id="${t.id}" aria-label="Mark done"></button>
      <div class="grow"><div class="t">${esc(t.title)}</div>${showAcc && a ? `<div class="s"><a href="#account/${a.id}">${esc(a.name)}</a>${t.owner ? ' · ' + esc(t.owner) : ''}</div>` : ''}</div>
      <span class="due ${dueCls(t.due, t.done)}">${dueTxt(t.due)}</span><button class="icon-btn" data-act="editTask" data-id="${t.id}" aria-label="Edit task">${ic('edit')}</button></div>`;
  }
  function actItem(x, showAcc = true) {
    const a = acc(x.account_id);
    return `<div class="tl-i"><div class="w">${fmtWhen(x.happened_at)} · ${esc(KINDS[x.kind] || x.kind)}${x.created_by ? ' · ' + esc(x.created_by) : ''}</div>
      <div class="h">${esc(x.subject || KINDS[x.kind])}${showAcc && a ? ` <span class="muted small">· <a href="#account/${a.id}">${esc(a.name)}</a></span>` : ''}</div>${x.body ? `<div class="b">${esc(x.body)}</div>` : ''}</div>`;
  }
  function stageBars(counts, max) {
    return `<div class="bars">${STAGES.map((s, i) => `<div class="bar"><span>${s}</span><div class="tr"><div class="fl" style="width:${max ? Math.max(counts[s] ? 4 : 0, (counts[s] || 0) / max * 100) : 0}%;animation-delay:${i * 60}ms"></div></div><span class="n">${counts[s] || 0}</span></div>`).join('')}</div>`;
  }

  function vHome() {
    const t = today(), open = S.deals.filter((d) => OPEN.includes(d.stage)), od = overdue(), td = openTasks().filter((x) => x.due === t);
    const week = openTasks().filter((x) => x.due > t && x.due <= addDays(t, 7));
    const counts = {}; S.deals.forEach((d) => { counts[d.stage] = (counts[d.stage] || 0) + 1; });
    const max = Math.max(1, ...Object.values(counts));
    const meet = S.deals.filter((d) => ['Meeting', 'Proposal'].includes(d.stage)).length, won = S.deals.filter((d) => d.stage === 'Won').length;
    const hr = new Date().getHours(), hi = hr < 12 ? 'Morning' : hr < 18 ? 'Afternoon' : 'Evening';
    const show = Math.ceil((new Date('2027-02-10T09:00:00') - new Date()) / 864e5);
    return top(`${hi}, ${esc(firstName(myName()))}`, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + (show > 0 ? ` · ${show} days to the Executive Hire Show` : ''),
      `<button class="btn" data-act="newTask">${ic('plus')}Task</button>`) +
    `<div class="grid g4" style="margin-bottom:16px">
      <div class="card kpi hot"><div class="lbl">Open deals</div><div class="val">${open.length}</div><div class="hint">${money(open.reduce((s, d) => s + (+d.value || 0), 0)) || '£0'} in the pipe</div></div>
      <div class="card kpi"><div class="lbl">Overdue</div><div class="val ${od.length ? 'red' : ''}">${od.length}</div><div class="hint">tasks past their date</div></div>
      <div class="card kpi"><div class="lbl">Due today</div><div class="val">${td.length}</div><div class="hint">${week.length} more this week</div></div>
      <div class="card kpi"><div class="lbl">Meetings & proposals</div><div class="val">${meet}</div><div class="hint">${won} won so far</div></div></div>
    <div class="grid g3">
      <div class="grid" style="align-content:start">
        <div class="card"><h3>Today and overdue<span class="grow"></span><span class="count">${od.length + td.length}</span></h3>
          <div class="rows">${[...od, ...td].map((x) => taskRow(x)).join('') || '<div class="empty">Nothing due. Nice. ☕</div>'}</div></div>
        <div class="card"><h3>Coming up this week<span class="grow"></span><a class="small" href="#tasks">All tasks</a></h3>
          <div class="rows">${week.slice(0, 8).map((x) => taskRow(x)).join('') || '<div class="empty">Nothing else this week.</div>'}</div></div>
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h3>Pipeline<span class="grow"></span><a class="small" href="#pipeline">Open board</a></h3>${stageBars(counts, max)}</div>
        <div class="card"><h3>Recent activity</h3><div class="tl">${S.activities.slice(0, 6).map((x) => actItem(x)).join('') || '<div class="empty">No activity logged yet.</div>'}</div></div>
      </div></div>`;
  }

  function vPipeline() {
    const p = S.filt.pipePri;
    const deals = S.deals.filter((d) => { const a = acc(d.account_id); return p === 'all' || (a && (a.priority || 'Inbound') === p) || (p === 'Inbound' && a && !a.priority); });
    return top('Pipeline', `${S.deals.filter((d) => OPEN.includes(d.stage)).length} open deals · drag a card to move it`, `<button class="btn" data-act="newDeal" data-tour="new-deal">${ic('plus')}Deal</button>`) +
      `<div class="filters" data-tour="pipeline-filters">${[['all', 'Everything'], ['A', 'Priority A'], ['B', 'Priority B'], ['Inbound', 'Inbound']].map(([k, l]) => `<button class="chip ${p === k ? 'on' : ''}" data-act="pipePri" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="board" data-tour="board">${STAGES.map((s) => { const ds = deals.filter((d) => d.stage === s).sort((x, y) => priRank((acc(x.account_id) || {}).priority) - priRank((acc(y.account_id) || {}).priority) || (x.next_step_date || '9').localeCompare(y.next_step_date || '9'));
        const v = ds.reduce((t, d) => t + (+d.value || 0), 0);
        return `<section class="col" data-stage="${s}"><div class="col-h ${stCls(s)}" style="border:0;border-bottom:1px solid var(--line);border-radius:0"><span class="dot"></span><b style="color:var(--text)">${s}</b><span class="n">${ds.length}${v ? ' · ' + money(v) : ''}</span></div>
          <div class="col-b">${ds.map((d) => { const a = acc(d.account_id) || {};
            return `<article class="deal" draggable="true" data-deal="${d.id}"><div class="nm"><span>${esc(a.name || d.name)}</span>${a.priority ? `<span class="pill ${a.priority}">${a.priority}</span>` : ''}</div>
              ${d.next_step ? `<div class="ns">${esc(d.next_step)}</div>` : ''}<div class="ft">${d.next_step_date ? `<span class="due ${dueCls(d.next_step_date)}">${dueTxt(d.next_step_date)}</span>` : ''}${a.stand ? `<span class="pill">Stand ${esc(a.stand)}</span>` : ''}${d.value ? `<span class="pill">${money(d.value)}</span>` : ''}${a.flag ? '<span class="pill flag">⚑</span>' : ''}</div>
              <div class="mv"><select data-act="moveSel" data-id="${d.id}" aria-label="Move to stage">${STAGES.map((x) => `<option ${x === s ? 'selected' : ''}>${x}</option>`).join('')}</select></div></article>`; }).join('') || '<div class="empty small">Drop deals here</div>'}</div></section>`; }).join('')}</div>`;
  }

  // accounts list view state, remembered on this device
  const AF0 = { q: '', pri: 'all', type: 'all', stage: 'all', country: 'all', flag: false, overdue: false, nostep: false, sort: 'name', dir: 1 };
  let AF = Object.assign({}, AF0); try { Object.assign(AF, JSON.parse(lsGet('cc-acc-view') || '{}')); } catch (e) { /* ignore */ }
  const saveAF = () => lsSet('cc-acc-view', JSON.stringify(AF));
  const afActive = () => ['pri', 'type', 'stage', 'country'].some((k) => AF[k] !== 'all') || AF.flag || AF.overdue || AF.nostep || AF.q.trim();
  function accountsList() {
    const q = AF.q.trim().toLowerCase(), t = today();
    let list = S.accounts.filter((a) => {
      const d = dealFor(a.id) || {};
      if (AF.pri !== 'all' && (AF.pri === 'Inbound' ? a.priority : a.priority !== AF.pri)) return false;
      if (AF.type !== 'all' && a.type !== AF.type) return false;
      if (AF.stage !== 'all' && d.stage !== AF.stage) return false;
      if (AF.country !== 'all' && (a.country || '') !== AF.country) return false;
      if (AF.flag && !a.flag) return false;
      if (AF.overdue && !(d.next_step_date && d.next_step_date < t && OPEN.includes(d.stage))) return false;
      if (AF.nostep && (d.next_step || !OPEN.includes(d.stage || 'Prospect'))) return false;
      if (q) { const people = S.contacts.filter((c) => c.account_id === a.id).map((c) => c.name + ' ' + (c.title || '')).join(' ');
        if (![a.name, a.stand, a.country, a.type, a.website, (a.tags || []).join(' '), people, d.next_step].join(' ').toLowerCase().includes(q)) return false; }
      return true;
    });
    const nm = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
    const sorters = { name: nm, priority: (a, b) => priRank(a.priority) - priRank(b.priority) || nm(a, b),
      stand: (a, b) => (a.stand || '~').localeCompare(b.stand || '~', 'en', { numeric: true }) || nm(a, b),
      next: (a, b) => ((dealFor(a.id) || {}).next_step_date || '9').localeCompare((dealFor(b.id) || {}).next_step_date || '9') || nm(a, b),
      stage: (a, b) => STAGES.indexOf((dealFor(a.id) || {}).stage) - STAGES.indexOf((dealFor(b.id) || {}).stage) || nm(a, b),
      type: (a, b) => (a.type || '~').localeCompare(b.type || '~') || nm(a, b),
      added: (a, b) => (b.created_at || '').localeCompare(a.created_at || '') };
    const fn = sorters[AF.sort] || nm;
    return list.sort((a, b) => fn(a, b) * (AF.dir || 1));
  }
  function accountRows(list) {
    return list.map((a) => { const d = dealFor(a.id) || {};
      return `<tr class="click" data-go="account/${a.id}"><td><div class="nm">${esc(a.name)} ${a.flag ? '<span class="pill flag">⚑</span>' : ''}</div><div class="small muted">${esc(a.country || '')}</div></td>
        <td>${a.priority ? `<span class="pill ${a.priority}">${a.priority}</span>` : '<span class="pill">In</span>'}</td><td class="mono small">${esc(a.stand || '–')}</td>
        <td>${d.stage ? `<span class="${stCls(d.stage)}">${d.stage}</span>` : ''}</td>
        <td><div class="small">${esc(d.next_step || '')}</div>${d.next_step_date ? `<span class="due ${dueCls(d.next_step_date)}">${dueTxt(d.next_step_date)}</span>` : ''}</td><td class="hide-m small muted">${esc(a.type || '')}</td></tr>`; }).join('');
  }
  const SORTS = [['name:1', 'Name A–Z'], ['name:-1', 'Name Z–A'], ['priority:1', 'Priority (A first)'], ['stage:1', 'Pipeline stage'], ['next:1', 'Next step date (soonest)'], ['stand:1', 'Show stand'], ['type:1', 'Type'], ['added:1', 'Newest first']];
  function vAccounts() {
    const list = accountsList(), uniq = (f) => [...new Set(S.accounts.map(f).filter(Boolean))].sort();
    const sel = (act, label, val, opts) => `<label class="fsel"><span>${label}</span><select data-act="${act}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    const tog = (k, l) => `<button class="chip ${AF[k] ? 'on' : ''}" data-act="aTog" data-v="${k}">${l}</button>`;
    const sortKey = AF.sort + ':' + (AF.dir || 1);
    const arrow = (k) => AF.sort === k ? (AF.dir === -1 ? ' ↑' : ' ↓') : '';
    return top('Accounts', `${S.accounts.length} companies`, `<button class="btn ghost hide-m" data-act="exportAccounts">${ic('dl')}CSV</button><button class="btn" data-act="newAccount" data-tour="new-account">${ic('plus')}Account</button>`) +
      `<div class="acc-tools card" data-tour="account-filters">
        <div class="acc-row"><div class="acc-q">${ic('search')}<input id="aq" type="search" placeholder="Filter by company, person, stand, country…" value="${esc(AF.q)}" autocomplete="off"></div>
          ${sel('aSort', 'Sort by', SORTS.some(([v]) => v === sortKey) ? sortKey : 'name:1', SORTS)}</div>
        <div class="acc-row">
          ${sel('aPri', 'Priority', AF.pri, [['all', 'All'], ['A', 'Priority A'], ['B', 'Priority B'], ['C', 'Priority C'], ['Inbound', 'Inbound']])}
          ${sel('aType', 'Type', AF.type, [['all', 'All types']].concat(uniq((a) => a.type).map((x) => [x, x])))}
          ${sel('aStage', 'Stage', AF.stage, [['all', 'All stages']].concat(STAGES.map((x) => [x, x])))}
          ${sel('aCountry', 'Country', AF.country, [['all', 'All countries']].concat(uniq((a) => a.country).map((x) => [x, x])))}
        </div>
        <div class="acc-row acc-foot">${tog('flag', '⚑ Check first')}${tog('overdue', 'Overdue next step')}${tog('nostep', 'No next step')}
          <span class="grow"></span><span class="small muted" id="acount">Showing ${list.length} of ${S.accounts.length}</span>${afActive() ? '<button class="link small" data-act="aClear">Clear filters</button>' : ''}</div>
      </div>
      <div class="table-wrap"><table class="table"><thead><tr>${[['name', 'Company'], ['priority', 'Pri'], ['stand', 'Stand'], ['stage', 'Stage'], ['next', 'Next step']].map(([k, l]) => `<th data-act="sort" data-v="${k}" title="Sort by ${l}">${l}${arrow(k)}</th>`).join('')}<th class="hide-m" data-act="sort" data-v="type">Type${arrow('type')}</th></tr></thead>
      <tbody id="abody">${accountRows(list)}</tbody></table>
      <div class="empty" id="aempty" ${list.length ? 'hidden' : ''}>No accounts match these filters.</div></div>`;
  }

  function vAccount() {
    const a = acc(S.param); if (!a) return top('Account not found') + '<p><a href="#accounts">Back to accounts</a></p>';
    const cs = S.contacts.filter((c) => c.account_id === a.id), ds = S.deals.filter((d) => d.account_id === a.id);
    const ts = S.tasks.filter((t) => t.account_id === a.id).sort((x, y) => (x.done - y.done) || (x.due || '9').localeCompare(y.due || '9'));
    const as = S.activities.filter((x) => x.account_id === a.id);
    const web = a.website ? (/^https?:/.test(a.website) ? a.website : 'https://' + a.website) : '';
    return `<button class="back" data-go="accounts">${ic('back')}Accounts</button>
      <div class="hero"><h2>${esc(a.name)}</h2><div class="meta">${a.priority ? `<span class="pill A" style="${a.priority === 'A' ? '' : 'background:rgba(227,255,100,.15);color:#E3FF64'}">Priority ${a.priority}</span>` : ''}
        ${a.type ? `<span class="pill">${esc(a.type)}</span>` : ''}${a.stand ? `<span class="pill">EHS stand ${esc(a.stand)}</span>` : ''}${a.country ? `<span class="pill">${esc(a.country)}</span>` : ''}${a.flag ? '<span class="pill flag">⚑ Check first</span>' : ''}
        ${web ? `<a class="pill" href="${esc(web)}" target="_blank" rel="noopener" style="text-decoration:none">${esc(a.website)} ↗</a>` : ''}</div>
        <div class="acts"><button class="btn sm" data-act="email" data-tour="email" data-acc="${a.id}">${ic('mail')}Email</button>
          ${['call', 'hello', 'meeting', 'note'].map((k) => `<button class="btn ghost sm" data-act="log" ${k === 'call' ? 'data-tour="log"' : ''} data-kind="${k}" data-acc="${a.id}">Log ${KINDS[k].toLowerCase()}</button>`).join('')}
          <button class="btn ghost sm" data-act="newTask" data-acc="${a.id}">${ic('plus')}Task</button><button class="btn ghost sm" data-act="editAccount" data-id="${a.id}">${ic('edit')}Edit</button></div></div>
      <div class="grid g3"><div class="grid" style="align-content:start">
        <div class="card"><h3>Deals<span class="grow"></span><button class="btn ghost sm" data-act="newDeal" data-acc="${a.id}">${ic('plus')}Deal</button></h3>
          <div class="rows">${ds.map((d) => `<div class="row click" data-act="editDeal" data-id="${d.id}"><div class="grow"><div class="t">${esc(d.name)}</div><div class="s">${esc(d.next_step || 'No next step')}${d.next_step_date ? ' · ' + dueTxt(d.next_step_date) : ''}</div></div>${d.value ? `<span class="pill">${money(d.value)}</span>` : ''}<span class="${stCls(d.stage)}">${d.stage}</span></div>`).join('') || '<div class="empty">No deals yet.</div>'}</div></div>
        <div class="card"><h3>Tasks<span class="grow"></span><span class="count">${ts.filter((t) => !t.done).length} open</span></h3><div class="rows">${ts.map((t) => taskRow(t, false)).join('') || '<div class="empty">No tasks.</div>'}</div></div>
        <div class="card"><h3>Activity</h3><div class="tl">${as.map((x) => actItem(x, false)).join('') || '<div class="empty">Nothing logged yet. Use the Log buttons above.</div>'}</div></div>
      </div><div class="grid" style="align-content:start">
        <div class="card"><h3>People<span class="grow"></span><button class="btn ghost sm" data-act="newContact" data-acc="${a.id}">${ic('plus')}Person</button></h3>
          <div class="rows">${cs.map((c) => `<div class="row"><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${esc(c.title || '')}${c.degree ? ' · ' + esc(c.degree) : ''}</div></div>
            ${c.email ? `<button class="icon-btn" data-act="email" data-acc="${a.id}" data-contact="${c.id}" aria-label="Email">${ic('mail')}</button>` : ''}
            ${c.phone ? `<a class="icon-btn" href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}" aria-label="Call">${ic('phone')}</a>` : ''}
            ${c.linkedin ? `<a class="icon-btn" href="${esc(c.linkedin)}" target="_blank" rel="noopener" aria-label="LinkedIn">${ic('link')}</a>` : ''}
            <button class="icon-btn" data-act="editContact" data-id="${c.id}" aria-label="Edit">${ic('edit')}</button></div>`).join('') || '<div class="empty">No people yet.</div>'}</div></div>
        <div class="card"><h3>About</h3>
          ${a.flag ? `<div class="note warn">${esc(a.flag)}</div>` : ''}
          ${a.why ? `<p class="small muted" style="margin:0 0 4px">Why they fit</p><div class="note">${esc(a.why)}</div>` : ''}
          ${a.opening_line ? `<p class="small muted" style="margin:10px 0 4px">Opening line</p><div class="note">${esc(a.opening_line)}</div>` : ''}
          ${a.notes ? `<p class="small muted" style="margin:10px 0 4px">Notes</p><div class="note">${esc(a.notes)}</div>` : ''}
          <dl class="kv" style="margin-top:12px"><dt>Source</dt><dd>${esc(a.source || '–')}</dd><dt>Tags</dt><dd>${(a.tags || []).map((t) => `<span class="pill">${esc(t)}</span>`).join(' ') || '–'}</dd><dt>Added</dt><dd>${fmtDate(a.created_at)}</dd></dl></div>
      </div></div>`;
  }

  function vContacts() {
    const list = S.contacts.slice().sort((x, y) => ((acc(x.account_id) || {}).name || '').localeCompare((acc(y.account_id) || {}).name || '') || x.name.localeCompare(y.name));
    return top('Contacts', `${S.contacts.length} people`, `<button class="btn ghost hide-m" data-act="exportContacts">${ic('dl')}CSV</button><button class="btn" data-act="newContact" data-tour="new-contact">${ic('plus')}Person</button>`) +
      `<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Company</th><th class="hide-m">Title</th><th>Reach</th></tr></thead><tbody>${list.map((c) => { const a = acc(c.account_id) || {};
        return `<tr><td><button class="link" style="text-decoration:none;color:var(--text);font-weight:600" data-act="editContact" data-id="${c.id}">${esc(c.name)}</button></td><td><a href="#account/${a.id}">${esc(a.name || '')}</a></td><td class="hide-m small muted">${esc(c.title || '')}</td>
          <td style="white-space:nowrap">${c.email ? `<button class="icon-btn" style="display:inline-grid" data-act="email" data-acc="${a.id}" data-contact="${c.id}" aria-label="Email">${ic('mail')}</button> ` : ''}${c.phone ? `<a class="icon-btn" style="display:inline-grid" href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}" aria-label="Call">${ic('phone')}</a> ` : ''}${c.linkedin ? `<a class="icon-btn" style="display:inline-grid" href="${esc(c.linkedin)}" target="_blank" rel="noopener" aria-label="LinkedIn">${ic('link')}</a>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  }

  function vTasks() {
    const f = S.filt.task, t = today();
    const sets = { open: openTasks(), overdue: overdue(), today: openTasks().filter((x) => x.due === t), week: openTasks().filter((x) => x.due >= t && x.due <= addDays(t, 7)), mine: openTasks().filter((x) => !x.owner || x.owner === myName()), done: S.tasks.filter((x) => x.done) };
    const list = sets[f].slice().sort((a, b) => f === 'done' ? (b.done_at || '').localeCompare(a.done_at || '') : (a.due || '9').localeCompare(b.due || '9'));
    const groups = {}; list.forEach((x) => { const k = f === 'done' ? 'Done' : !x.due ? 'No date' : x.due < t ? 'Overdue' : x.due === t ? 'Today' : x.due <= addDays(t, 7) ? 'This week' : x.due.slice(0, 7); (groups[k] = groups[k] || []).push(x); });
    const label = (k) => /^\d{4}-\d{2}$/.test(k) ? new Date(k + '-01T12:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : k;
    return top('Tasks', `${openTasks().length} open · ${overdue().length} overdue`, `<button class="btn ghost hide-m" data-act="exportTasks">${ic('dl')}CSV</button><button class="btn" data-act="newTask" data-tour="new-task">${ic('plus')}Task</button>`) +
      `<div class="filters" data-tour="task-filters">${[['open', 'All open'], ['overdue', `Overdue (${sets.overdue.length})`], ['today', 'Today'], ['week', 'Next 7 days'], ['mine', 'Mine'], ['done', 'Done']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="fTask" data-v="${k}">${l}</button>`).join('')}</div>
      ${Object.keys(groups).map((k) => `<div class="card" style="margin-bottom:14px"><h3>${label(k)}<span class="grow"></span><span class="count">${groups[k].length}</span></h3><div class="rows">${groups[k].map((x) => taskRow(x)).join('')}</div></div>`).join('') || '<div class="card"><div class="empty">Nothing here.</div></div>'}`;
  }

  function vReports() {
    const counts = {}, vals = {}; S.deals.forEach((d) => { counts[d.stage] = (counts[d.stage] || 0) + 1; vals[d.stage] = (vals[d.stage] || 0) + (+d.value || 0); });
    const reached = (i) => S.deals.filter((d) => d.stage !== 'Lost' ? STAGES.indexOf(d.stage) >= i : false).length;
    const total = S.deals.length || 1, won = counts.Won || 0, lost = counts.Lost || 0;
    const since = new Date(Date.now() - 30 * 864e5).toISOString(), recent = S.activities.filter((x) => x.happened_at >= since && x.kind !== 'stage');
    const byKind = {}; recent.forEach((x) => { byKind[x.kind] = (byKind[x.kind] || 0) + 1; }); const kmax = Math.max(1, ...Object.values(byKind));
    const byPri = ['A', 'B', null].map((p) => { const as = S.accounts.filter((a) => (a.priority || null) === p); const ds = as.map((a) => dealFor(a.id)).filter(Boolean); return { p: p || 'Inbound', n: as.length, moved: ds.filter((d) => d.stage !== 'Prospect').length }; });
    const showDay = (d) => S.accounts.filter((a) => a.stand && S.tasks.some((t) => t.account_id === a.id && t.due === d && /stand/i.test(t.title))).sort((a, b) => priRank(a.priority) - priRank(b.priority) || a.stand.localeCompare(b.stand, 'en', { numeric: true }));
    const fmax = reached(0) || 1;
    return top('Reports', 'How the pipeline is moving', `<button class="btn ghost" data-act="print">Print</button>`) +
      `<div class="grid g4" style="margin-bottom:16px">
        <div class="card kpi hot"><div class="lbl">Accounts</div><div class="val">${S.accounts.length}</div><div class="hint">${S.contacts.length} people</div></div>
        <div class="card kpi"><div class="lbl">Moved past prospect</div><div class="val">${Math.round(reached(1) / total * 100)}%</div><div class="hint">${reached(1)} of ${S.deals.length} deals</div></div>
        <div class="card kpi"><div class="lbl">Win rate</div><div class="val">${won + lost ? Math.round(won / (won + lost) * 100) + '%' : '–'}</div><div class="hint">${won} won · ${lost} lost</div></div>
        <div class="card kpi"><div class="lbl">Activity (30 days)</div><div class="val">${recent.length}</div><div class="hint">calls, emails, hellos, meetings</div></div></div>
      <div class="grid g2 stack" style="margin-bottom:16px">
        <div class="card"><h3>Funnel: deals that reached each stage</h3><div class="bars funnel">${OPEN.concat('Won').map((s, i) => `<div class="bar"><span>${s}</span><div class="tr"><div class="fl" style="width:${reached(STAGES.indexOf(s)) / fmax * 100}%;animation-delay:${i * 70}ms"></div></div><span class="n">${reached(STAGES.indexOf(s))}</span></div>`).join('')}</div></div>
        <div class="card"><h3>Deals by stage</h3><div class="rows">${STAGES.map((s) => `<div class="row"><span class="${stCls(s)}">${s}</span><div class="grow"></div><span class="mono small">${counts[s] || 0}</span><span class="mono small muted" style="width:80px;text-align:right">${money(vals[s]) || '–'}</span></div>`).join('')}</div></div>
        <div class="card"><h3>Progress by priority</h3><div class="bars funnel">${byPri.map((x, i) => `<div class="bar"><span>${x.p === 'Inbound' ? 'Inbound' : 'Priority ' + x.p}</span><div class="tr"><div class="fl" style="width:${x.n ? x.moved / x.n * 100 : 0}%;animation-delay:${i * 70}ms"></div></div><span class="n">${x.moved}/${x.n}</span></div>`).join('')}</div><p class="small muted" style="margin:10px 0 0">Accounts whose deal has moved beyond Prospect.</p></div>
        <div class="card"><h3>Activity by type (30 days)</h3>${recent.length ? `<div class="bars">${Object.keys(KINDS).filter((k) => k !== 'stage').map((k, i) => `<div class="bar"><span>${KINDS[k]}</span><div class="tr"><div class="fl" style="width:${(byKind[k] || 0) / kmax * 100}%;animation-delay:${i * 60}ms"></div></div><span class="n">${byKind[k] || 0}</span></div>`).join('')}</div>` : '<div class="empty">Nothing logged in the last 30 days.</div>'}</div></div>
      <div class="grid g2 stack">${['2027-02-10', '2027-02-11'].map((d, i) => `<div class="card"><h3>Show day ${i + 1}: ${fmtDate(d)} stand round<span class="grow"></span><span class="count">${showDay(d).length}</span></h3><div class="rows">${showDay(d).map((a) => `<div class="row click" data-go="account/${a.id}"><span class="pill">${esc(a.stand)}</span><div class="grow"><div class="t">${esc(a.name)}</div><div class="s">${esc((S.contacts.find((c) => c.account_id === a.id) || {}).name || '')}</div></div><span class="pill ${a.priority}">${a.priority}</span></div>`).join('') || '<div class="empty">No stand visits planned.</div>'}</div></div>`).join('')}</div>`;
  }

  function vMore() {
    const admin = S.member.role === 'admin';
    return top('Templates & settings', 'Email templates, import and export, and who can sign in') +
      `<div class="grid g2 stack" style="margin-bottom:16px">
        <div class="card"><h3>Go to</h3><div class="rows"><div class="row click" data-go="contacts">${ic('con').replace('<svg', '<svg width="18" height="18"')}<div class="grow t">Contacts</div></div><div class="row click" data-go="reports">${ic('rep').replace('<svg', '<svg width="18" height="18"')}<div class="grow t">Reports</div></div></div></div>
        <div class="card"><h3>Import and export</h3><p class="small muted" style="margin-top:0">CSV files open in Excel. To import, use the template's columns; one row per company. A company that already exists by name gets the new person and deal added to it.</p>
          <div class="quick"><button class="btn ghost sm" data-act="exportAccounts">${ic('dl')}Accounts</button><button class="btn ghost sm" data-act="exportContacts">${ic('dl')}Contacts</button><button class="btn ghost sm" data-act="exportTasks">${ic('dl')}Tasks</button><button class="btn ghost sm" data-act="exportActivities">${ic('dl')}Activity</button></div>
          <div class="quick" style="margin-top:10px"><button class="btn sm" data-act="importCsv" data-tour="import">${ic('ul')}Import CSV</button><button class="btn ghost sm" data-act="csvTemplate">Get the import template</button></div>
          <input type="file" id="csvfile" accept=".csv,text/csv" hidden></div></div>
      <div class="card" data-tour="templates" style="margin-bottom:16px"><h3>Email templates<span class="grow"></span><button class="btn ghost sm" data-act="editTemplate">${ic('plus')}Template</button></h3>
        <p class="small muted" style="margin-top:0">Use {first_name}, {company} and {stand}; they fill in when you email someone from an account. Emails open in Outlook (or your default mail app) ready to send.</p>
        <div class="rows">${S.templates.map((t) => `<div class="row click" data-act="editTemplate" data-id="${t.id}"><div class="grow"><div class="t">${esc(t.name)}</div><div class="s">${esc(t.subject || '(no subject: for LinkedIn)')}</div></div>${ic('edit').replace('<svg', '<svg width="16" height="16"')}</div>`).join('') || '<div class="empty">No templates.</div>'}</div></div>
      <div class="grid g2 stack"><div class="card" data-tour="add-member"><h3>Team<span class="grow"></span>${admin ? `<button class="btn ghost sm" data-act="addMember">${ic('plus')}Person</button>` : ''}</h3>
        <div class="rows">${S.members.map((m) => `<div class="row"><div class="grow"><div class="t">${esc(m.name || m.email)}</div><div class="s">${esc(m.email)} · ${m.role}</div></div>${admin && m.email !== S.me.email.toLowerCase() ? `<button class="btn danger sm" data-act="removeMember" data-email="${esc(m.email)}">Remove</button>` : ''}</div>`).join('')}</div>
        <p class="small muted">Anyone added here creates their own login on the sign-in page with that email address.</p></div>
      <div class="card"><h3>This device</h3><div class="field"><label>View</label>${themeToggle()}</div>
        <p class="small muted">On a phone: open this page in Safari (iPhone) or Chrome (Android), then Share → Add to Home Screen, or ⋮ → Install app.</p>
        <button class="btn ghost" data-act="signOut">${ic('out')}Log out</button></div></div>`;
  }

  // ------------------------------------------------------------------ search
  function search(q) {
    const r = document.getElementById('qr'); if (!r) return; q = q.trim().toLowerCase();
    if (q.length < 2) { r.hidden = true; return; }
    const hit = (s) => String(s || '').toLowerCase().includes(q);
    const out = [];
    S.accounts.filter((a) => hit(a.name) || hit(a.stand) || hit(a.country) || hit(a.type)).slice(0, 6).forEach((a) => out.push(`<button data-go="account/${a.id}">${esc(a.name)}<small>Account${a.stand ? ' · stand ' + esc(a.stand) : ''}</small></button>`));
    S.contacts.filter((c) => hit(c.name) || hit(c.email) || hit(c.title)).slice(0, 6).forEach((c) => out.push(`<button data-go="account/${c.account_id}">${esc(c.name)}<small>${esc(c.title || '')} · ${esc((acc(c.account_id) || {}).name || '')}</small></button>`));
    S.deals.filter((d) => hit(d.name) || hit(d.next_step)).slice(0, 4).forEach((d) => out.push(`<button data-act="editDeal" data-id="${d.id}">${esc(d.name)}<small>Deal · ${d.stage}</small></button>`));
    r.innerHTML = out.join('') || '<div class="empty small">No matches</div>'; r.hidden = false;
  }

  // ------------------------------------------------------------------ sheets
  function openSheet(html) { $card.innerHTML = html; $sheet.hidden = false; const f = $card.querySelector('input:not([type=hidden]),textarea,select'); if (f && window.innerWidth > 860) setTimeout(() => f.focus(), 50); }
  function closeSheet() { $sheet.hidden = true; $card.innerHTML = ''; }
  const fld = (name, label, val, type = 'text', extra = '') => `<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(val == null ? '' : val)}" ${extra}></div>`;
  const area = (name, label, val, extra = '') => `<div class="field"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}" ${extra}>${esc(val || '')}</textarea></div>`;
  const sel = (name, label, opts, val) => `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select></div>`;
  const accOpts = (blank) => (blank ? [['', blank]] : []).concat(S.accounts.slice().sort((a, b) => a.name.localeCompare(b.name)).map((a) => [a.id, a.name]));
  const head = (t) => `<h2>${t}<span class="grow"></span><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></h2>`;
  const foot = (del) => `<div class="sheet-foot">${del ? `<button type="button" class="btn danger" data-act="${del}">Delete</button>` : ''}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" type="submit">Save</button></div>`;
  const formData = (f) => { const o = {}; new FormData(f).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; }); Object.keys(o).forEach((k) => { if (o[k] === '') o[k] = null; }); return o; };
  let submitFn = null;
  const sheetForm = (title, body, onSave, del) => { submitFn = onSave; openSheet(`<form id="sf">${head(title)}${body}${foot(del)}</form>`); };

  function editAccount(id) {
    const a = id ? acc(id) : {}; S.cur = id;
    sheetForm(id ? 'Edit account' : 'New account', `${fld('name', 'Company name', a.name, 'text', 'required')}
      <div class="f2">${sel('type', 'Type', [''].concat(TYPES), a.type)}${sel('priority', 'Priority', [['', 'None (inbound)'], 'A', 'B', 'C'], a.priority)}${fld('stand', 'Show stand', a.stand)}${fld('country', 'Country', a.country)}${fld('website', 'Website', a.website)}${fld('source', 'Source', a.source || (id ? '' : 'Manual'))}</div>
      ${fld('tags', 'Tags (comma separated)', (a.tags || []).join(', '))}${area('why', 'Why they fit', a.why)}${area('opening_line', 'Opening line', a.opening_line)}${area('flag', 'Check first (shows as a warning)', a.flag)}${area('notes', 'Notes', a.notes)}
      ${id ? '' : `<p class="small muted">A deal at Prospect is created with the account.</p>`}`,
    async (o) => {
      o.tags = o.tags ? o.tags.split(',').map((s) => s.trim()).filter(Boolean) : [];
      o.updated_at = new Date().toISOString(); if (!id) o.owner = myName();
      const r = await save('cc_accounts', o, id); if (!r) return;
      if (!id) await save('cc_deals', { account_id: r.id, name: r.name + ': UK consultancy', stage: 'Prospect', owner: myName(), source: r.source });
      closeSheet(); toast(id ? 'Account saved' : 'Account added'); id ? render() : go('account/' + r.id);
    }, id ? 'deleteAccount' : null);
  }
  function editContact(id, accId) {
    const c = id ? S.contacts.find((x) => x.id === id) : { account_id: accId }; S.cur = id;
    sheetForm(id ? 'Edit person' : 'New person', `${sel('account_id', 'Company', accOpts(), c.account_id)}${fld('name', 'Name', c.name, 'text', 'required')}${fld('title', 'Job title', c.title)}
      <div class="f2">${fld('email', 'Email', c.email, 'email')}${fld('phone', 'Phone', c.phone, 'tel')}</div>${fld('linkedin', 'LinkedIn URL', c.linkedin, 'url')}${fld('degree', 'Connection (1st, 2nd, knows Graham…)', c.degree)}${area('notes', 'Notes', c.notes)}`,
    async (o) => { if (!o.account_id) return toast('Pick a company'); if (await save('cc_contacts', o, id)) { closeSheet(); toast('Saved'); render(); } }, id ? 'deleteContact' : null);
  }
  function editDeal(id, accId) {
    const d = id ? S.deals.find((x) => x.id === id) : { account_id: accId, stage: 'Prospect' }; S.cur = id;
    const a = acc(d.account_id);
    sheetForm(id ? 'Edit deal' : 'New deal', `${sel('account_id', 'Company', accOpts(), d.account_id)}${fld('name', 'Deal name', d.name || (a ? a.name + ': ' : ''), 'text', 'required')}
      <div class="f2">${sel('stage', 'Stage', STAGES, d.stage)}${fld('value', 'Value (£)', d.value, 'number', 'min="0" step="1"')}</div>
      ${fld('next_step', 'Next step', d.next_step)}<div class="f2">${fld('next_step_date', 'Next step date', d.next_step_date, 'date')}${fld('close_date', 'Expected close', d.close_date, 'date')}</div>
      ${fld('lost_reason', 'If lost, why', d.lost_reason)}${id ? `<p class="small"><a href="#account/${d.account_id}" data-close>Open the account →</a></p>` : ''}`,
    async (o) => {
      if (!o.account_id) return toast('Pick a company');
      o.value = o.value == null ? null : Number(o.value); o.updated_at = new Date().toISOString();
      if (!id) { o.owner = myName(); o.stage_changed_at = o.updated_at; }
      if (id && o.stage !== d.stage) { o.stage_changed_at = o.updated_at; await logActivity({ account_id: o.account_id, deal_id: id, kind: 'stage', subject: `Moved to ${o.stage}`, body: `From ${d.stage}` }); }
      if (await save('cc_deals', o, id)) { closeSheet(); toast('Deal saved'); render(); }
    }, id ? 'deleteDeal' : null);
  }
  function editTask(id, accId) {
    const t = id ? S.tasks.find((x) => x.id === id) : { account_id: accId, due: today(), owner: myName() }; S.cur = id;
    const deals = S.deals.filter((d) => !t.account_id || d.account_id === t.account_id);
    sheetForm(id ? 'Edit task' : 'New task', `${fld('title', 'What needs doing', t.title, 'text', 'required')}<div class="f2">${fld('due', 'Due', t.due, 'date')}${sel('owner', 'Who', [['', 'Anyone']].concat(S.members.map((m) => m.name || m.email)), t.owner)}</div>
      ${sel('account_id', 'Company', accOpts('No company'), t.account_id)}${deals.length && t.account_id ? sel('deal_id', 'Deal', [['', 'None']].concat(deals.map((d) => [d.id, d.name])), t.deal_id) : ''}`,
    async (o) => { if (!id) o.created_by = myName(); if (await save('cc_tasks', o, id)) { closeSheet(); toast('Task saved'); render(); } }, id ? 'deleteTask' : null);
  }
  function logSheet(kind, accId) {
    const d = dealFor(accId), cs = S.contacts.filter((c) => c.account_id === accId);
    const now = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    sheetForm(`Log ${KINDS[kind].toLowerCase()} · ${esc((acc(accId) || {}).name)}`, `${sel('kind', 'Type', Object.keys(KINDS).filter((k) => k !== 'stage').map((k) => [k, KINDS[k]]), kind)}
      ${cs.length ? sel('contact_id', 'With', [['', 'Nobody in particular']].concat(cs.map((c) => [c.id, c.name])), '') : ''}${fld('subject', 'Summary', '', 'text', 'required placeholder="e.g. Said hello on the stand, keen to talk in March"')}${area('body', 'Notes', '')}${fld('happened_at', 'When', now, 'datetime-local')}
      ${d ? `<div class="f2">${sel('stage', 'Move deal to', STAGES, d.stage)}<div></div></div>${fld('next_step', 'Next step', d.next_step)}${fld('next_step_date', 'Next step date', d.next_step_date, 'date')}<label class="small" style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input type="checkbox" name="mk_task" checked> Make the next step a task</label>` : ''}`,
    async (o) => {
      await logActivity({ account_id: accId, deal_id: d ? d.id : null, contact_id: o.contact_id, kind: o.kind, subject: o.subject, body: o.body, happened_at: o.happened_at ? new Date(o.happened_at).toISOString() : undefined });
      if (d) {
        const u = { next_step: o.next_step, next_step_date: o.next_step_date, updated_at: new Date().toISOString() };
        if (o.stage && o.stage !== d.stage) { u.stage = o.stage; u.stage_changed_at = u.updated_at; await logActivity({ account_id: accId, deal_id: d.id, kind: 'stage', subject: `Moved to ${o.stage}`, body: `From ${d.stage}` }); }
        await save('cc_deals', u, d.id);
        if (o.mk_task && o.next_step && !S.tasks.some((t) => !t.done && t.account_id === accId && t.title === o.next_step)) await save('cc_tasks', { account_id: accId, deal_id: d.id, title: o.next_step, due: o.next_step_date, owner: myName(), created_by: myName() });
      }
      closeSheet(); toast('Logged'); render();
    });
  }
  function fillT(s, c, a) { return String(s || '').replace(/\{first_name\}/g, firstName(c && c.name)).replace(/\{company\}/g, (a && a.name) || '').replace(/\{stand\}/g, (a && a.stand) || 'your stand'); }
  function emailSheet(accId, contactId) {
    const a = acc(accId), cs = S.contacts.filter((c) => c.account_id === accId), c = cs.find((x) => x.id === contactId) || cs.find((x) => x.email) || cs[0];
    const tpls = S.templates.filter((t) => t.subject); const t0 = tpls[0] || {};
    S.mail = { accId };
    openSheet(`<form id="mf">${head('Email · ' + esc(a.name))}
      ${sel('contact', 'To', cs.map((x) => [x.id, x.name + (x.email ? ' <' + x.email + '>' : ' (no email saved)')]), c && c.id)}
      ${fld('to', 'Email address', c && c.email, 'email', 'required')}${sel('tpl', 'Template', [['', 'Blank']].concat(tpls.map((t) => [t.id, t.name])), t0.id)}
      ${fld('subject', 'Subject', fillT(t0.subject, c, a))}${area('body', 'Message', fillT(t0.body, c, a), 'style="min-height:220px"')}
      <label class="small" style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input type="checkbox" name="log" checked> Log it on the account</label>
      <div class="sheet-foot"><button type="button" class="btn ghost" data-act="copyMail">Copy text</button><span class="grow"></span><button class="btn" type="submit">${ic('mail')}Open in Outlook</button></div></form>`);
  }
  function editTemplate(id) {
    const t = id ? S.templates.find((x) => x.id === id) : { sort: (S.templates.length + 1) * 10 }; S.cur = id;
    sheetForm(id ? 'Edit template' : 'New template', `${fld('name', 'Name', t.name, 'text', 'required')}${fld('subject', 'Subject (leave blank for a LinkedIn note)', t.subject)}${area('body', 'Message', t.body, 'style="min-height:240px"')}<p class="small muted">Placeholders: {first_name} {company} {stand}</p><input type="hidden" name="sort" value="${t.sort || 0}">`,
      async (o) => { o.sort = Number(o.sort) || 0; if (await save('cc_templates', o, id)) { S.templates.sort((a, b) => a.sort - b.sort); closeSheet(); toast('Template saved'); render(); } }, id ? 'deleteTemplate' : null);
  }
  function addMember() {
    sheetForm('Add a person', `${fld('name', 'Name', '', 'text', 'required')}${fld('email', 'Email they sign in with', '', 'email', 'required')}${sel('role', 'Role', [['user', 'User'], ['admin', 'Admin (can add people)']], 'user')}`,
      async (o) => { o.email = o.email.toLowerCase(); const { error } = await sb.from('cc_members').insert(o); if (fail(error)) return; S.members.push(o); closeSheet(); toast('Added. They can now create a login.'); render(); });
  }

  // ------------------------------------------------------------------ deals moving
  async function moveDeal(id, stage) {
    const d = S.deals.find((x) => x.id === id); if (!d || d.stage === stage) return;
    let reason = null;
    if (stage === 'Lost') { reason = prompt('Why was it lost? (optional)'); if (reason === null) { render(); return; } }
    const from = d.stage, now = new Date().toISOString();
    const r = await save('cc_deals', { stage, stage_changed_at: now, updated_at: now, ...(reason ? { lost_reason: reason } : {}) }, id); if (!r) return;
    await logActivity({ account_id: d.account_id, deal_id: id, kind: 'stage', subject: `Moved to ${stage}`, body: `From ${from}${reason ? '. ' + reason : ''}` });
    toast(`${(acc(d.account_id) || {}).name || 'Deal'} → ${stage}`); render();
  }

  // ------------------------------------------------------------------ CSV
  const csvCell = (v) => { v = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  function download(name, rows) {
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const stamp = () => today();
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false; text = text.replace(/^\ufeff/, '');
    for (let i = 0; i < text.length; i++) { const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim()));
  }
  const IMPORT_COLS = ['company', 'type', 'priority', 'stand', 'website', 'country', 'why', 'notes', 'contact_name', 'contact_title', 'contact_email', 'contact_phone', 'contact_linkedin', 'stage', 'next_step', 'next_step_date', 'value'];
  async function importCsv(file) {
    const rows = parseCsv(await file.text()); if (rows.length < 2) return toast('That file looks empty');
    const h = rows[0].map((x) => x.trim().toLowerCase().replace(/\s+/g, '_')); const ix = (k) => h.indexOf(k);
    if (ix('company') < 0) return toast('The file needs a "company" column. Use the template.');
    let nA = 0, nC = 0;
    for (const r of rows.slice(1)) {
      const g = (k) => { const i = ix(k); return i >= 0 && r[i] != null && r[i].trim() ? r[i].trim() : null; };
      const name = g('company'); if (!name) continue;
      let a = S.accounts.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!a) { a = await save('cc_accounts', { name, type: g('type'), priority: /^[ABC]$/i.test(g('priority') || '') ? g('priority').toUpperCase() : null, stand: g('stand'), website: g('website'), country: g('country'), why: g('why'), notes: g('notes'), source: 'CSV import', owner: myName(), tags: [] }); if (!a) break; nA++; }
      if (g('contact_name') && !S.contacts.some((c) => c.account_id === a.id && c.name.toLowerCase() === g('contact_name').toLowerCase())) { await save('cc_contacts', { account_id: a.id, name: g('contact_name'), title: g('contact_title'), email: g('contact_email'), phone: g('contact_phone'), linkedin: g('contact_linkedin') }); nC++; }
      if (!S.deals.some((d) => d.account_id === a.id)) {
        const st = STAGES.find((s) => s.toLowerCase() === (g('stage') || '').toLowerCase()) || 'Prospect'; let nd = g('next_step_date');
        if (nd && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(nd)) { const [dd, mm, yy] = nd.split('/'); nd = `${yy}-${pad(mm)}-${pad(dd)}`; } if (nd && !/^\d{4}-\d{2}-\d{2}$/.test(nd)) nd = null;
        await save('cc_deals', { account_id: a.id, name: a.name + ': UK consultancy', stage: st, next_step: g('next_step'), next_step_date: nd, value: g('value') ? Number(g('value').replace(/[£,]/g, '')) || null : null, owner: myName(), source: 'CSV import', stage_changed_at: new Date().toISOString() });
      }
    }
    toast(`Imported ${nA} new companies and ${nC} people`); render();
  }

  // ------------------------------------------------------------------ events
  document.addEventListener('click', async (e) => {
    const th = e.target.closest('.theme button'); if (th) { setTheme(th.dataset.theme); return; }
    if (e.target.closest('[data-close]')) { if (e.target.closest('a[data-close]')) closeSheet(); else { e.preventDefault(); closeSheet(); } return; }
    if (!e.target.closest('.search')) { const r = document.getElementById('qr'); if (r) r.hidden = true; }
    const auth = e.target.closest('[data-auth]'); if (auth) { S.authView = auth.dataset.auth; S.authErr = ''; S.authMsg = ''; renderAuth(); return; }
    const el = e.target.closest('[data-act],[data-go]'); if (!el) return;
    if (el.tagName === 'SELECT') return;
    if (el.dataset.go && !el.dataset.act) { if (e.target.closest('a,button.check,.icon-btn') && e.target.closest('a,button.check,.icon-btn') !== el) return; closeSheet(); go(el.dataset.go); return; }
    const a = el.dataset.act, id = el.dataset.id, D = el.dataset;
    switch (a) {
      case 'toggleTask': { const t = S.tasks.find((x) => x.id === id); const done = !t.done; el.classList.toggle('on', done); await save('cc_tasks', { done, done_at: done ? new Date().toISOString() : null }, id); if (done) toast('Done ✓'); setTimeout(render, done ? 350 : 0); return; }
      case 'editTask': return editTask(id);
      case 'newTask': return editTask(null, D.acc);
      case 'newDeal': return editDeal(null, D.acc);
      case 'editDeal': { const r = document.getElementById('qr'); if (r) r.hidden = true; return editDeal(id); }
      case 'newAccount': return editAccount(null);
      case 'editAccount': return editAccount(id);
      case 'newContact': return editContact(null, D.acc);
      case 'editContact': return editContact(id);
      case 'log': return logSheet(D.kind, D.acc);
      case 'email': return emailSheet(D.acc, D.contact);
      case 'editTemplate': return editTemplate(id);
      case 'addMember': return addMember();
      case 'removeMember': if (confirm('Remove ' + D.email + '? They will lose access.')) { const { error } = await sb.from('cc_members').delete().eq('email', D.email); if (!fail(error)) { S.members = S.members.filter((m) => m.email !== D.email); render(); } } return;
      case 'deleteAccount': if (confirm('Delete this account and all its people, deals, tasks and activity? This cannot be undone.') && await remove('cc_accounts', S.cur)) { closeSheet(); toast('Deleted'); go('accounts'); } return;
      case 'deleteContact': if (confirm('Delete this person?') && await remove('cc_contacts', S.cur)) { closeSheet(); render(); } return;
      case 'deleteDeal': if (confirm('Delete this deal?') && await remove('cc_deals', S.cur)) { closeSheet(); render(); } return;
      case 'deleteTask': if (await remove('cc_tasks', S.cur)) { closeSheet(); render(); } return;
      case 'deleteTemplate': if (confirm('Delete this template?') && await remove('cc_templates', S.cur)) { closeSheet(); render(); } return;
      case 'pipePri': S.filt.pipePri = D.v; return render();
      case 'fPri': S.filt.pri = D.v; return render();
      case 'aTog': AF[D.v] = !AF[D.v]; saveAF(); return render();
      case 'aClear': AF = Object.assign({}, AF0, { sort: AF.sort, dir: AF.dir }); saveAF(); return render();
      case 'fTask': S.filt.task = D.v; return render();
      case 'sort': if (AF.sort === D.v) AF.dir = -(AF.dir || 1); else { AF.sort = D.v; AF.dir = 1; } saveAF(); return render();
      case 'print': return window.print();
      case 'help': return window.CCHELP && window.CCHELP.toggle();
      case 'copyMail': { const f = document.getElementById('mf'); try { await navigator.clipboard.writeText((f.subject.value ? f.subject.value + '\n\n' : '') + f.body.value); toast('Copied'); } catch (err) { toast('Could not copy on this device'); } return; }
      case 'exportAccounts': return download(`combustion-accounts-${stamp()}.csv`, [['company', 'priority', 'type', 'stand', 'country', 'website', 'stage', 'next_step', 'next_step_date', 'value', 'main_contact', 'contact_title', 'contact_email', 'contact_phone', 'contact_linkedin', 'why', 'flag', 'notes', 'tags']]
        .concat(S.accounts.map((x) => { const d = dealFor(x.id) || {}, c = S.contacts.find((y) => y.account_id === x.id) || {}; return [x.name, x.priority, x.type, x.stand, x.country, x.website, d.stage, d.next_step, d.next_step_date, d.value, c.name, c.title, c.email, c.phone, c.linkedin, x.why, x.flag, x.notes, x.tags]; })));
      case 'exportContacts': return download(`combustion-contacts-${stamp()}.csv`, [['name', 'title', 'company', 'email', 'phone', 'linkedin', 'connection', 'notes']].concat(S.contacts.map((c) => [c.name, c.title, (acc(c.account_id) || {}).name, c.email, c.phone, c.linkedin, c.degree, c.notes])));
      case 'exportTasks': return download(`combustion-tasks-${stamp()}.csv`, [['task', 'company', 'due', 'who', 'done']].concat(S.tasks.map((t) => [t.title, (acc(t.account_id) || {}).name, t.due, t.owner, t.done ? 'yes' : 'no'])));
      case 'exportActivities': return download(`combustion-activity-${stamp()}.csv`, [['when', 'type', 'company', 'summary', 'notes', 'by']].concat(S.activities.map((x) => [x.happened_at, KINDS[x.kind], (acc(x.account_id) || {}).name, x.subject, x.body, x.created_by])));
      case 'csvTemplate': return download('combustion-import-template.csv', [IMPORT_COLS, ['Example Generators Ltd', 'Generator maker', 'B', 'D12', 'example.co.uk', 'UK', 'Buys small diesel engines', '', 'Jane Smith', 'Sales Director', 'jane@example.co.uk', '+44 1234 567890', 'https://www.linkedin.com/in/example', 'Prospect', 'Introduction email', '2027-01-25', '']]);
      case 'importCsv': return document.getElementById('csvfile').click();
      case 'signOut': if (!confirm('Log out of Combustion CRM on this device?')) return; closeSheet(); if (window.CCHELP) window.CCHELP.reset(); await sb.auth.signOut(); S.session = null; S.member = null; location.hash = ''; renderAuth(); return;
      case 'resendCode': { const { error } = await sb.auth.resetPasswordForEmail(S.resetEmail, { redirectTo: location.origin + '/combustion/' }); S.authErr = error ? error.message : ''; renderAuth(); if (!error) toast('New code sent'); return; }
    }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.act === 'moveSel') return moveDeal(t.dataset.id, t.value);
    if (t.dataset.act === 'fType') { S.filt.type = t.value; return render(); }
    if (t.dataset.act === 'aSort') { const [k, d] = t.value.split(':'); AF.sort = k; AF.dir = Number(d) || 1; saveAF(); return render(); }
    const amap = { aPri: 'pri', aType: 'type', aStage: 'stage', aCountry: 'country' };
    if (amap[t.dataset.act]) { AF[amap[t.dataset.act]] = t.value; saveAF(); return render(); }
    if (t.id === 'csvfile' && t.files[0]) { toast('Importing…'); await importCsv(t.files[0]); t.value = ''; return; }
    const mf = t.closest('#mf');
    if (mf && (t.name === 'tpl' || t.name === 'contact')) {
      const a = acc(S.mail.accId), c = S.contacts.find((x) => x.id === mf.contact.value), tp = S.templates.find((x) => x.id === mf.tpl.value);
      if (t.name === 'contact') mf.to.value = (c && c.email) || '';
      if (tp) { mf.subject.value = fillT(tp.subject, c, a); mf.body.value = fillT(tp.body, c, a); } else if (t.name === 'tpl') { mf.subject.value = ''; mf.body.value = ''; }
    }
    const sf = t.closest('#sf'); if (sf && t.name === 'account_id' && sf.deal_id) { /* deals list depends on company; reopen simplest */ }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'q') search(e.target.value);
    if (e.target.id === 'aq') { AF.q = e.target.value; saveAF(); const list = accountsList(); const b = document.getElementById('abody'); if (b) b.innerHTML = accountRows(list);
      const c = document.getElementById('acount'); if (c) c.textContent = `Showing ${list.length} of ${S.accounts.length}`; const em = document.getElementById('aempty'); if (em) em.hidden = !!list.length; }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$sheet.hidden) closeSheet(); if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { const q = document.getElementById('q'); if (q) { e.preventDefault(); q.focus(); } } });
  document.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    const btn = f.querySelector('button[type=submit]'); if (btn) { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); }
    if (f.id === 'sf' && submitFn) return submitFn(formData(f));
    if (f.id === 'mf') {
      const o = formData(f); if (!o.to) return toast('Add an email address');
      location.href = `mailto:${encodeURIComponent(o.to)}?subject=${encodeURIComponent(o.subject || '')}&body=${encodeURIComponent(o.body || '')}`;
      if (o.log) { const d = dealFor(S.mail.accId); await logActivity({ account_id: S.mail.accId, deal_id: d ? d.id : null, contact_id: o.contact, kind: 'email', subject: 'Email: ' + (o.subject || '(no subject)'), body: 'To ' + o.to }); }
      closeSheet(); toast('Opening your email app'); render(); return;
    }
    if (f.id === 'af') return doAuth(f);
    if (f.id === 'cf') return doCode(f);
  });
  // drag and drop on the pipeline board
  document.addEventListener('dragstart', (e) => { const d = e.target.closest && e.target.closest('.deal'); if (!d) return; e.dataTransfer.setData('text/plain', d.dataset.deal); e.dataTransfer.effectAllowed = 'move'; d.classList.add('dragging'); });
  document.addEventListener('dragend', (e) => { const d = e.target.closest && e.target.closest('.deal'); if (d) d.classList.remove('dragging'); document.querySelectorAll('.col.over').forEach((c) => c.classList.remove('over')); });
  document.addEventListener('dragover', (e) => { const c = e.target.closest && e.target.closest('.col'); if (!c) return; e.preventDefault(); document.querySelectorAll('.col.over').forEach((x) => x !== c && x.classList.remove('over')); c.classList.add('over'); });
  document.addEventListener('drop', (e) => { const c = e.target.closest && e.target.closest('.col'); if (!c) return; e.preventDefault(); c.classList.remove('over'); const id = e.dataTransfer.getData('text/plain'); if (id) moveDeal(id, c.dataset.stage); });
  document.addEventListener('click', (e) => { const d = e.target.closest('.deal'); if (d && !e.target.closest('select,.mv')) editDeal(d.dataset.deal); });

  // ------------------------------------------------------------------ auth
  function renderAuth() {
    const v = S.authView, last = lsGet('cc-last-email') || '';
    let form;
    if (v === 'code') form = `<h2>Check your email</h2><p class="lead">We've sent a 6-digit code to ${esc(S.resetEmail)}. Type it below with your new password.</p>
      ${S.authErr ? `<div class="err">${esc(S.authErr)}</div>` : ''}<form id="cf">${fld('code', 'Code', '', 'text', 'inputmode="numeric" autocomplete="one-time-code" required')}${fld('password', 'New password', '', 'password', 'minlength="8" autocomplete="new-password" required')}${fld('password2', 'New password again', '', 'password', 'minlength="8" autocomplete="new-password" required')}
      <button class="btn block" type="submit">Save new password</button></form><p style="text-align:center"><button class="link" data-act="resendCode">Send a new code</button> · <button class="link" data-auth="signin">Back</button></p>`;
    else form = `<h2>${v === 'signup' ? 'Create your login' : v === 'forgot' ? 'Reset your password' : 'Sign in'}</h2>
      <p class="lead">${v === 'signup' ? 'Use the email address on the Combustion team list.' : v === 'forgot' ? "We'll email you a code to set a new one." : 'Combustion Consulting team only.'}</p>
      ${v !== 'forgot' ? `<div class="auth-tabs"><button type="button" data-auth="signin" class="${v === 'signin' ? 'on' : ''}">Sign in</button><button type="button" data-auth="signup" class="${v === 'signup' ? 'on' : ''}">Create login</button></div>` : ''}
      ${S.authErr ? `<div class="err">${esc(S.authErr)}</div>` : ''}${S.authMsg ? `<div class="msg">${esc(S.authMsg)}</div>` : ''}
      <form id="af">${v === 'signup' ? fld('name', 'Your name', '', 'text', 'autocomplete="name" required') : ''}${fld('email', 'Email', last, 'email', 'autocomplete="email" required')}
      ${v !== 'forgot' ? fld('password', 'Password', '', 'password', `minlength="8" autocomplete="${v === 'signup' ? 'new-password' : 'current-password'}" required`) : ''}
      <button class="btn block" type="submit">${v === 'signup' ? 'Create login' : v === 'forgot' ? 'Email me a code' : 'Sign in'}</button></form>
      <p style="text-align:center">${v === 'signin' ? '<button class="link" data-auth="forgot">Forgot password?</button>' : v === 'forgot' ? '<button class="link" data-auth="signin">Back to sign in</button>' : ''}</p>`;
    $app.innerHTML = `<div class="auth"><div class="auth-art"><img src="icons/logo.webp" alt="Combustion Consulting"><div><h1>Every prospect, every next step, <em>in one place.</em></h1><p>Pipeline, accounts, people and follow-ups for Combustion Consulting.</p></div><p class="mono small">dunnworks.io/combustion</p></div>
      <div class="auth-form" style="position:relative">${themeToggle()}<div class="auth-card">${form}</div></div></div>`;
  }
  async function doAuth(f) {
    const email = f.email.value.trim().toLowerCase(), password = f.password ? f.password.value : '';
    lsSet('cc-last-email', email); S.authErr = ''; S.authMsg = '';
    if (S.authView === 'forgot') {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/combustion/' });
      if (error) S.authErr = /rate|seconds/i.test(error.message) ? 'Just sent one. Wait a minute, then try again.' : error.message; else { S.resetEmail = email; S.authView = 'code'; }
    } else if (S.authView === 'signup') {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { app: 'combustion', name: f.name.value.trim() }, emailRedirectTo: location.origin + '/combustion/' } });
      if (error) S.authErr = /registered/i.test(error.message) ? 'That email already has a Dunnworks login. Sign in with that password, or use Forgot password.' : error.message;
      else if (!data.session) { S.authView = 'signin'; S.authMsg = "Nearly done. Tap the link in the email we've just sent, then sign in here."; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) S.authErr = /invalid/i.test(error.message) ? "That password doesn't match this email. Or tap Forgot password." : /confirm/i.test(error.message) ? 'Tap the link in the confirmation email first, then sign in.' : error.message;
    }
    if (S.authErr || S.authMsg || S.authView === 'code') renderAuth();
  }
  async function doCode(f) {
    if (f.password.value !== f.password2.value) { S.authErr = "Those two passwords don't match."; return renderAuth(); }
    S.authView = 'reset';
    const { error } = await sb.auth.verifyOtp({ email: S.resetEmail, token: f.code.value.replace(/\s/g, ''), type: 'recovery' });
    if (error) { S.authView = 'code'; S.authErr = 'That code is wrong or has expired. Check the latest email, or send a new code.'; return renderAuth(); }
    const { error: e2 } = await sb.auth.updateUser({ password: f.password.value });
    if (e2) { S.authView = 'code'; S.authErr = e2.message; return renderAuth(); }
    S.authView = 'signin'; toast('New password saved ✓'); await boot();
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    const { data } = await sb.auth.getSession(); S.session = data.session; S.me = data.session && data.session.user;
    if (!S.session) return renderAuth();
    if (S.authView === 'reset' || S.authView === 'code') return;
    const { data: ok, error } = await sb.rpc('cc_is_member');
    if (error || !ok) {
      $app.innerHTML = `<div class="auth"><div class="auth-art"><img src="icons/logo.webp" alt="Combustion Consulting"><div><h1>Not on the <em>team list</em> yet.</h1></div><p></p></div>
        <div class="auth-form"><div class="auth-card"><h2>No access</h2><p class="lead">${esc(S.me.email)} is signed in, but isn't on the Combustion team list. Ask Graham or Anthony to add you.</p><button class="btn block" data-act="signOut">Sign out</button></div></div></div>`;
      return;
    }
    await loadAll(); route();
  }
  sb.auth.onAuthStateChange((ev, session) => {
    const had = !!S.session; S.session = session; S.me = session && session.user;
    if (ev === 'SIGNED_IN' && !had && S.authView !== 'reset') boot();
    if (ev === 'SIGNED_OUT') { S.member = null; renderAuth(); }
  });
  window.CCAPP = { S, sb, go, toast, render };
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  boot();
})();
