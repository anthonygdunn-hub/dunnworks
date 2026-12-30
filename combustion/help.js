/* Combustion CRM — Help panel: a searchable guide (help.md) and Ask Claude (cc-help edge function).
 * Opens at the side on a computer and full screen on a phone. Talks to app.js through window.CCAPP. */
(function () {
  'use strict';
  const A = () => window.CCAPP;
  const $p = document.getElementById('help');
  const H = { open: false, tab: 'guide', art: null, q: '', sections: [], arts: [], chat: [], busy: false, loaded: false };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const isPhone = () => window.matchMedia('(max-width:860px)').matches;
  try { const c = JSON.parse(localStorage.getItem('cc-help-chat') || '[]'); if (Array.isArray(c)) H.chat = c.slice(-30); } catch (e) { /* no storage */ }
  const saveChat = () => { try { localStorage.setItem('cc-help-chat', JSON.stringify(H.chat.slice(-30))); } catch (e) { /* no storage */ } };

  // where each Show me target lives
  const TOUR = { logout: null, theme: null, help: null, search: 'here', board: 'pipeline', 'pipeline-filters': 'pipeline', 'new-deal': 'pipeline', 'new-account': 'accounts',
    'new-contact': 'contacts', email: 'account', log: 'account', 'new-task': 'tasks', import: 'more', templates: 'more', 'add-member': 'more', 'task-filters': 'tasks', reports: 'reports' };
  const TOUR_LABEL = { logout: 'the Log out button', theme: 'the Light/Dark switch', search: 'the search box', board: 'the pipeline board', 'pipeline-filters': 'the pipeline filters', 'new-deal': 'the + Deal button',
    'new-account': 'the + Account button', 'new-contact': 'the + Person button', email: 'the Email button', log: 'the Log buttons', 'new-task': 'the + Task button', import: 'Import CSV',
    templates: 'the email templates', 'add-member': 'the Team list', 'task-filters': 'the task filters', reports: 'Reports', help: 'Help' };

  // ------------------------------------------------------------------ tiny markdown
  function inline(s) {
    return s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((#[^)\s]*|https:\/\/[^)\s]+)\)/g, (m, t, h) => h[0] === '#' ? `<a href="${h}" data-h="nav">${t}</a>` : `<a href="${h}" target="_blank" rel="noopener">${t}</a>`)
      .replace(/\{\{show:([a-z-]+)\}\}/g, (m, t) => TOUR[t] !== undefined ? `<button class="showme" data-h="show" data-t="${t}" title="Highlight ${esc(TOUR_LABEL[t] || t)}">Show me</button>` : '');
  }
  function md(text) {
    const lines = esc(text).split('\n'); let out = '', list = null, para = [];
    const flushP = () => { if (para.length) { out += `<p>${inline(para.join(' '))}</p>`; para = []; } };
    const flushL = () => { if (list) { out += `</${list}>`; list = null; } };
    for (const raw of lines) {
      const l = raw.trim();
      if (/^&lt;!--.*--&gt;$/.test(l)) continue;
      let m;
      if (!l) { flushP(); flushL(); continue; }
      if ((m = l.match(/^#{3,4} (.+)/))) { flushP(); flushL(); out += `<h4>${inline(m[1])}</h4>`; continue; }
      if ((m = l.match(/^#{1,2} (.+)/))) { flushP(); flushL(); out += `<h4>${inline(m[1])}</h4>`; continue; }
      if ((m = l.match(/^[-*•] (.+)/))) { flushP(); if (list !== 'ul') { flushL(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; continue; }
      if ((m = l.match(/^\d+[.)] (.+)/))) { flushP(); if (list !== 'ol') { flushL(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; continue; }
      if ((m = l.match(/^&gt; ?(.+)/))) { flushP(); flushL(); out += `<div class="tip">${inline(m[1])}</div>`; continue; }
      flushL(); para.push(l);
    }
    flushP(); flushL(); return out;
  }

  // ------------------------------------------------------------------ guide content
  async function load() {
    if (H.loaded) return;
    try {
      const { data, error } = await A().sb.functions.invoke('cc-help', { body: { action: 'guide' } });
      if (error || !data || !data.guide) throw new Error('guide');
      const txt = data.guide;
      let sec = null;
      txt.split(/\n(?=#{1,2} )/).forEach((chunk) => {
        const m = chunk.match(/^(#{1,2}) (.+)\n?([\s\S]*)$/); if (!m) return;
        if (m[1] === '#') { sec = { title: m[2].trim(), arts: [] }; H.sections.push(sec); return; }
        const vm = m[3].match(/<!-- view: ([a-z, ]+) -->/);
        const a = { id: slug(m[2]), title: m[2].trim(), body: m[3].trim(), views: vm ? vm[1].split(',').map((x) => x.trim()) : [], sec: sec ? sec.title : '' };
        H.arts.push(a); if (sec) sec.arts.push(a);
      });
      H.loaded = true;
    } catch (e) { H.loadErr = true; }
  }

  // ------------------------------------------------------------------ render
  const view = () => (A() && A().S.view) || 'home';
  const VIEW_NAME = { home: 'Home', pipeline: 'Pipeline', accounts: 'Accounts', account: 'this account', contacts: 'Contacts', tasks: 'Tasks', reports: 'Reports', more: 'Templates & settings' };
  function render() {
    if (!H.open) return;
    const head = `<header class="help-h"><div class="help-t"><span class="help-q">?</span><div><b>Help</b><small>Combustion CRM guide and Ask Claude</small></div>
        <button class="help-x" data-h="close" aria-label="Close help">✕</button></div>
      <div class="help-tabs" role="tablist"><button role="tab" data-h="tab" data-v="guide" class="${H.tab === 'guide' ? 'on' : ''}">Guide</button><button role="tab" data-h="tab" data-v="ask" class="${H.tab === 'ask' ? 'on' : ''}">✦ Ask Claude</button></div></header>`;
    $p.innerHTML = head + `<div class="help-b">${H.tab === 'guide' ? guide() : ask()}</div>`;
    if (H.tab === 'ask') { const m = $p.querySelector('.chat'); if (m) m.scrollTop = m.scrollHeight; }
  }
  function guide() {
    if (!H.loaded) return H.loadErr ? '<div class="empty">The guide couldn\'t load. Check your connection and try again.</div>' : '<div class="empty">Loading the guide…</div>';
    if (H.art) {
      const a = H.arts.find((x) => x.id === H.art); if (!a) { H.art = null; return guide(); }
      const i = H.arts.indexOf(a), nx = H.arts[i + 1];
      return `<button class="back" data-h="home">‹ All help</button><div class="art"><div class="art-sec">${esc(a.sec)}</div><h3>${esc(a.title)}</h3>${md(a.body)}</div>
        <div class="art-foot"><button class="btn ghost sm" data-h="tab" data-v="ask">Still stuck? Ask Claude</button>${nx ? `<button class="link" data-h="art" data-id="${nx.id}">Next: ${esc(nx.title)} ›</button>` : ''}</div>`;
    }
    const v = view(), here = H.arts.filter((a) => a.views.includes(v)).slice(0, 4);
    const q = H.q.trim().toLowerCase();
    let list;
    if (q) {
      const words = q.split(/\s+/);
      const hits = H.arts.map((a) => { const hay = (a.title + ' ' + a.body).toLowerCase(); if (!words.every((w) => hay.includes(w))) return null;
        const score = words.reduce((s, w) => s + (a.title.toLowerCase().includes(w) ? 3 : 1), 0); const at = hay.indexOf(words[0]);
        return { a, score, snip: a.body.replace(/<!--.*?-->|[*#>{}]/g, '').replace(/show:[a-z-]+/g, '').slice(Math.max(0, at - a.title.length - 40), Math.max(0, at - a.title.length - 40) + 120) }; }).filter(Boolean).sort((x, y) => y.score - x.score);
      list = hits.length ? `<div class="hits">${hits.map((h) => `<button class="hit" data-h="art" data-id="${h.a.id}"><b>${esc(h.a.title)}</b><small>${esc(h.snip.trim())}…</small></button>`).join('')}</div>`
        : `<div class="empty">Nothing in the guide matches "${esc(H.q)}".<br><button class="btn sm" style="margin-top:12px" data-h="askq">Ask Claude instead</button></div>`;
    } else {
      list = (here.length ? `<div class="here"><div class="here-l">On ${esc(VIEW_NAME[v] || 'this screen')}</div>${here.map((a) => `<button class="hit" data-h="art" data-id="${a.id}"><b>${esc(a.title)}</b></button>`).join('')}</div>` : '') +
        H.sections.map((s, i) => `<details class="hsec" ${i < 2 || here.length === 0 ? 'open' : ''}><summary>${esc(s.title)}<span>${s.arts.length}</span></summary>${s.arts.map((a) => `<button class="hl" data-h="art" data-id="${a.id}">${esc(a.title)}</button>`).join('')}</details>`).join('');
    }
    return `<div class="hsearch"><input id="hq" type="search" placeholder="Search the guide" value="${esc(H.q)}" autocomplete="off"></div>${list}`;
  }
  const SUGGEST = {
    home: ['What should I do today?', "What's overdue?", 'Give me a summary of the pipeline'],
    pipeline: ['How do I move a deal?', 'Which deals have no next step?', 'What does Said hello mean?'],
    accounts: ['Which Priority A companies have a ⚑ flag?', 'How do I add a company?', 'Who should I contact first?'],
    account: ['Summarise this account', 'Draft my next step for this company', 'How do I log a hello on a stand?'],
    contacts: ['Who are the contacts at a company?', 'How do I add a person?', 'Which contacts already know Graham?'],
    tasks: ["What's due this week?", 'How do I change a due date?', 'Which tasks are mine?'],
    reports: ['Which companies are on show day 1?', 'Explain the funnel', 'How is the pipeline moving?'],
    more: ['How do I import a CSV?', 'How do I add someone to the team?', 'How do I change an email template?']
  };
  function ask() {
    const v = view();
    const msgs = H.chat.map((m) => `<div class="msg-${m.role === 'user' ? 'me' : 'ai'}">${m.role === 'user' ? esc(m.content).replace(/\n/g, '<br>') : md(m.content)}</div>`).join('');
    const intro = `<div class="chat-intro"><div class="spark">✦</div><h3>Ask anything about Combustion CRM</h3><p>How to do something, what's due, who to contact, where a company is on the pipeline. Claude sees the CRM's records and this guide, and only helps with the CRM.</p>
      <div class="sugs">${(SUGGEST[v] || SUGGEST.home).map((s) => `<button class="chip" data-h="sug">${esc(s)}</button>`).join('')}</div></div>`;
    return `<div class="chat">${H.chat.length ? msgs : intro}${H.busy ? '<div class="msg-ai typing"><span></span><span></span><span></span></div>' : ''}</div>
      <form class="ask-f" id="askf"><textarea id="askq" rows="1" placeholder="Ask about the CRM…" ${H.busy ? 'disabled' : ''}></textarea><button class="btn" type="submit" ${H.busy ? 'disabled' : ''} aria-label="Send">↑</button></form>
      <div class="ask-foot">${H.chat.length ? '<button class="link" data-h="clear">Clear chat</button> · ' : ''}Claude can make mistakes, so check anything important. It can't change your data.</div>`;
  }

  // ------------------------------------------------------------------ actions
  async function openHelp(tab) {
    H.open = true; if (tab) H.tab = tab; $p.classList.add('open'); document.body.classList.add('help-open');
    $p.setAttribute('aria-hidden', 'false'); render(); await load(); render();
    if (!isPhone()) setTimeout(() => { const f = $p.querySelector(H.tab === 'ask' ? '#askq' : '#hq'); if (f) f.focus(); }, 300);
  }
  function closeHelp() { H.open = false; $p.classList.remove('open'); document.body.classList.remove('help-open'); $p.setAttribute('aria-hidden', 'true'); }
  function toggle() { H.open ? closeHelp() : openHelp(); }

  async function send(text) {
    text = String(text || '').trim(); if (!text || H.busy) return;
    H.chat.push({ role: 'user', content: text }); H.busy = true; render();
    try {
      const app = A();
      const { data, error } = await app.sb.functions.invoke('cc-help', { body: { messages: H.chat.slice(-12), view: app.S.view, param: app.S.param, now: new Date().toString() } });
      let msg = data && data.answer;
      if (error || !msg) {
        let detail = (data && data.error) || '';
        try { if (!detail && error && error.context && error.context.json) detail = (await error.context.json()).error; } catch (e) { /* ignore */ }
        msg = 'Sorry, I couldn\'t answer that just now' + (detail ? ` (${detail})` : '') + '. Please try again in a moment, or search the Guide tab.';
        H.chat.push({ role: 'assistant', content: msg, err: true });
      } else H.chat.push({ role: 'assistant', content: msg });
    } catch (e) { H.chat.push({ role: 'assistant', content: 'Sorry, something went wrong reaching Claude. Check your connection and try again.', err: true }); }
    H.busy = false; saveChat(); render();
    setTimeout(() => { const f = $p.querySelector('#askq'); if (f && !isPhone()) f.focus(); }, 50);
  }

  async function show(t) {
    const app = A(); let v = TOUR[t];
    if (isPhone()) closeHelp();
    if (v === 'account' && app.S.view !== 'account') {
      const a = app.S.accounts.slice().sort((x, y) => ((x.priority || 'Z').localeCompare(y.priority || 'Z')) || x.name.localeCompare(y.name))[0];
      if (a) { app.go('account/' + a.id); await wait(450); }
    } else if (v && v !== 'here' && v !== 'account' && app.S.view !== v) { app.go(v); await wait(450); }
    else if (v === 'here' && app.S.view === 'account') { app.go('accounts'); await wait(450); }
    const el = [...document.querySelectorAll(`[data-tour="${t}"]`)].find((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
    if (!el) { app.toast("Couldn't find that on this screen"); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('tour-pulse'); void el.offsetWidth; el.classList.add('tour-pulse');
    setTimeout(() => el.classList.remove('tour-pulse'), 4200);
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  $p.addEventListener('click', (e) => {
    const b = e.target.closest('[data-h]'); if (!b) return;
    const h = b.dataset.h;
    if (h === 'close') return closeHelp();
    if (h === 'tab') { H.tab = b.dataset.v; render(); if (H.tab === 'ask' && !isPhone()) setTimeout(() => { const f = $p.querySelector('#askq'); if (f) f.focus(); }, 50); return; }
    if (h === 'art') { H.art = b.dataset.id; render(); $p.querySelector('.help-b').scrollTop = 0; return; }
    if (h === 'home') { H.art = null; render(); return; }
    if (h === 'sug') return send(b.textContent);
    if (h === 'askq') { const q = H.q; H.tab = 'ask'; H.q = ''; return send(q); }
    if (h === 'clear') { H.chat = []; saveChat(); render(); return; }
    if (h === 'show') { e.preventDefault(); return show(b.dataset.t); }
    if (h === 'nav' && isPhone()) closeHelp();
  });
  $p.addEventListener('input', (e) => {
    if (e.target.id === 'hq') { H.q = e.target.value; const pos = e.target.selectionStart; render(); const f = $p.querySelector('#hq'); if (f) { f.focus(); f.setSelectionRange(pos, pos); } }
    if (e.target.id === 'askq') { e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; }
  });
  $p.addEventListener('keydown', (e) => {
    if (e.target.id === 'askq' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e.target.value); }
    if (e.key === 'Escape') closeHelp();
  });
  $p.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); const f = $p.querySelector('#askq'); if (f) send(f.value); });
  document.addEventListener('keydown', (e) => { if (e.key === '?' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); toggle(); } });

  window.CCHELP = { toggle, open: openHelp, close: closeHelp, onRoute: () => { if (H.open && H.tab === 'guide' && !H.art && !H.q) render(); }, reset: () => { H.chat = []; saveChat(); closeHelp(); } };
})();
