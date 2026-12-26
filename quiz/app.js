/* Family film quiz. The host's iPad runs the game; everyone else joins with a code.
   All state lives in Supabase behind the qz_* functions (supabase/quiz.sql); each device asks for it every second. */
(() => {
'use strict';
const API='https://acdpgarasgfhvupzsbxf.supabase.co/rest/v1/rpc/',KEY='sb_publishable_OWTVpDyadL1lITnCp4gfAQ_EZxVHldY';
const H=window.QZ_HOST,D=window.QZ,app=document.getElementById('app'),$=s=>app.querySelector(s),$$=s=>app.querySelectorAll(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt()};`);
const SAVE=H?'qz-host':'qz-play';
const rpc=async(fn,body)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);try{const r=await fetch(API+fn,{method:'POST',signal:c.signal,headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>null);if(!r.ok)throw Object.assign(new Error(j?.message||'net'),{api:!!j?.message});return j}finally{clearTimeout(t)}};
const shuf=a=>{a=[...a];for(let i=a.length;i-->1;){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const AV=['🦄','🦁','🦖','🐼','🐙','🦊','🐸','🚀','🐰','🐯','🐨','🐲'];
const ROUND={all:['Kids know best','Everyone answers, but grown-ups only score half'],film:['Guess the film','The fewer pieces gone, the more you score'],duel:['Kids v grown-ups','Kids get their question, grown-ups get a tough one'],dare:['Silly challenge','The host picks the winners']};
const SKY=[['#3b1d5e','#7b3f98','#24103d'],['#ff8a3c','#ffd36b','#a8481b'],['#7cc6e8','#dff3d0','#3e8a45'],['#4fb0ef','#d3f0ff','#e2a94b'],['#5a86c9','#dfeaff','#f4f8ff']];
const SHAPE=['<path d="M12 1l3.300 7 7.700.900-5.700 5.200 1.600 7.600L12 18l-6.900 3.700 1.600-7.600L1 8.900 8.700 8z"/>','<path d="M12 22C3 15 1 11 1 7.500A5.500 5.500 0 0 1 12 5a5.500 5.500 0 0 1 11 2.500C23 11 21 15 12 22z"/>','<path d="M15 1a11 11 0 1 0 8 15A9 9 0 0 1 15 1z"/>','<path d="M14 1L3 14h7l-2 9L21 9h-8z"/>'].map(p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);

/* deck */
const ask=([q,g,...b])=>{const o=shuf([g,...b]);return{q,o,ok:o.indexOf(g)}};
/* remember what's been asked on this device so a rematch gets fresh questions */
const fresh=(name,list,n)=>{let used=[];try{used=JSON.parse(localStorage['qz-used-'+name]||'[]')}catch{}const id=x=>Array.isArray(x)?x[0]:x;let pool=list.filter(x=>!used.includes(id(x)));if(pool.length<n){used=[];pool=list}const out=shuf(pool).slice(0,n);try{localStorage['qz-used-'+name]=JSON.stringify([...used,...out.map(id)])}catch{}return out};
const deck=full=>{
  const [a,f,d,c]=full?[6,3,5,3]:[3,2,3,1];
  const kids=fresh('kids',D.kids,a+d),big=fresh('big',D.big,d);
  const pic=(x,list,era)=>({k:'film',era,yr:x[1],e:x[2],sky:x[3],order:shuf([...Array(12).keys()]),kid:ask([era?'Which 90s film is this?':'Which newer film is this?',x[0],...shuf(list.filter(y=>y!==x)).slice(0,3).map(y=>y[0])])});
  const o=fresh('old',D.old,f),n=fresh('now',D.now,f),dare=fresh('dare',D.dare,c).map(q=>({k:'dare',kid:{q}}));
  const out=kids.slice(0,a).map(x=>({k:'all',kid:ask(x)}));
  if(dare[1])out.push(dare[1]);
  o.forEach((x,i)=>out.push(pic(n[i],D.now,0),pic(x,D.old,1)));
  if(dare[2])out.push(dare[2]);
  big.forEach((x,i)=>out.push({k:'duel',kid:ask(kids[a+i]),big:ask(x)}));
  out.push(dare[0]);return out;
};
/* jigsaw picture */
const edge=(dx,dy,s)=>{const p=(u,v)=>`${(u*dx+v*dy).toFixed(1)} ${(u*dy-v*dx).toFixed(1)}`;return s?`l${p(38,0)}c${p(-9,23*s)} ${p(33,23*s)} ${p(24,0)}l${p(38,0)}`:`l${p(100,0)}`};
const sg=(a,b)=>(a*7+b*5)%3?1:-1,COL=['#ffcb2e','#f7b500','#ffd95e','#f2a900'];
const pieces=()=>[...Array(12).keys()].map(n=>{const r=Math.floor(n/4),c=n%4;return `<path class="pc" data-n="${n}" fill="${COL[(r*3+c)%4]}" stroke="#8d1029" stroke-width="2.500" d="M${c*100} ${r*100}${edge(1,0,r?-sg(r,c):0)}${edge(0,1,c<3?sg(c+4,r):0)}${edge(-1,0,r<2?sg(r+1,c):0)}${edge(0,-1,c?-sg(c+3,r):0)}z"/>`}).join('');
const clue=s=>window.Intl&&Intl.Segmenter?[...new Intl.Segmenter('en',{granularity:'grapheme'}).segment(s)].map(x=>x.segment):Array.from(s.replace(/\ufe0f/g,''));
const board=x=>{const [a,b,g]=SKY[x.sky]||SKY[0];return `<div class="board"><svg viewBox="0 0 400 300" role="img" aria-label="A picture clue behind jigsaw pieces"><defs><linearGradient id="sk" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#sk)"/><circle cx="315" cy="60" r="34" fill="#fff" opacity=".35"/><path d="M0 215Q90 160 200 210T400 190V300H0z" fill="${g}" opacity=".55"/><path d="M0 255Q120 215 230 250T400 240V300H0z" fill="${g}"/>${clue(x.e).slice(0,4).map((t,i)=>`<text x="${[85,200,318,205][i]}" y="${[150,125,175,270][i]}" font-size="${[92,86,92,96][i]}" text-anchor="middle">${esc(t)}</text>`).join('')}<g>${pieces()}</g></svg></div>`};

/* sound, voice, confetti, keep-awake */
let ac,mute=false,lock;const beep=(f,d=.12,at=0,v=.07)=>{if(mute||!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+at;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)};
const tune=a=>a.forEach((f,i)=>beep(f,.2,i*.1));
const awake=async()=>{try{if(!lock||lock.released)lock=await navigator.wakeLock?.request('screen')}catch{}};
const wake=()=>{try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch{}awake()};
const say=t=>{try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-GB';u.rate=.92;const v=speechSynthesis.getVoices().find(v=>v.lang==='en-GB');if(v)u.voice=v;speechSynthesis.speak(u)}catch{}};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const confetti=n=>{if(calm)return;for(let i=0;i<n;i++){const e=document.createElement('i');e.className='conf';e.style.cssText=`left:${Math.random()*100}vw;background:${['#ffcb2e','#fff8e8','#00a39d','#9b5be0'][i%4]}`;document.body.append(e);e.animate([{transform:'none'},{transform:`translate(${Math.random()*160-80}px,110vh) rotate(${Math.random()*1400}deg)`}],{duration:1800+Math.random()*1800,easing:'ease-in'}).onfinish=()=>e.remove()}};

/* local seat: {code, host, token, watch} */
let me=null,S=null,key='',at=0,win=new Set(),sure=false,busy=false,seq=0;
let form={av:H?.avatar||AV[Math.floor(Math.random()*AV.length)],grown:null,full:true,plays:true};
const keep=()=>{try{me?localStorage[SAVE]=JSON.stringify(me):localStorage.removeItem(SAVE)}catch{}};
const leave=()=>{me=S=null;key='';keep();home()};
const ERR={no_game:"That code isn't running. Check it with the host.",finished:'That quiz has finished.',no_name:'Pop your name in first.',full:'That quiz is full.',name_taken:'Somebody already has that name. Try another.',busy:'Too many quizzes are running. Try again later.'};
const fail=e=>{const p=$('.err');if(p)p.textContent=ERR[e.message]||"Couldn't connect. Check the Wi-Fi and try again."};
const avs=()=>`<fieldset>Pick a character<div class="avs">${AV.map(a=>`<button type="button" data-a="av" data-v="${a}" aria-label="${a}" aria-pressed="${a===form.av}">${a}</button>`).join('')}</div></fieldset>`;
function home(){
  const pre=(location.hash.match(/^#([a-z]{4})$/i)||[])[1]||'';
  app.innerHTML=H?`<form class="card mid" id="hf"><h1 style="font-size:clamp(32px,6vw,52px)">${esc(H.name)}'s film quiz</h1><p>You're the boss. You start it, you reveal the answers and you pick the winners.</p>
  <label>Host's name<input type="text" id="nm" maxlength="14" autocomplete="off" value="${esc(H.name)}"></label>${avs()}
  <fieldset>How long?<div class="seg"><button type="button" data-a="full" data-v="0" aria-pressed="${!form.full}">Quick, 11 turns</button><button type="button" data-a="full" data-v="1" aria-pressed="${form.full}">Big one, 20 turns</button></div></fieldset>
  <fieldset>Is the host playing too?<div class="seg"><button type="button" data-a="plays" data-v="1" aria-pressed="${form.plays}">Yes, I want points</button><button type="button" data-a="plays" data-v="0" aria-pressed="${!form.plays}">No, just hosting</button></div></fieldset>
  <p class="err" role="alert"></p><button style="width:100%;min-height:64px;font-size:24px">Make my quiz</button></form>`
  :`<form class="card mid" id="jf"><h1 style="font-size:clamp(32px,6vw,52px)">The big film quiz</h1>
  <label>Code from the host's screen<input type="text" id="cd" maxlength="4" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" style="font-size:32px;text-align:center;letter-spacing:.2em;text-transform:uppercase" value="${esc(pre)}"></label>
  <label>Your name<input type="text" id="nm" maxlength="14" autocomplete="off"></label>${avs()}
  <fieldset>Who are you?<div class="seg"><button type="button" data-a="grown" data-v="0" aria-pressed="${form.grown===false}">A kid</button><button type="button" data-a="grown" data-v="1" aria-pressed="${form.grown===true}">A grown-up</button></div></fieldset>
  <p class="err" role="alert"></p><button style="width:100%;min-height:64px;font-size:24px">Join in</button><button type="button" class="link" data-a="watch">Just show it on this screen</button></form>`;
}

/* talk to the server */
async function pull(){
  if(!me||document.hidden)return;const n=++seq,who=me;
  try{const s=await rpc('qz_state',{p_code:me.code,p_token:me.token||null});
    if(n!==seq||who!==me)return;document.getElementById('net').hidden=true;
    if(!s||(me.token&&!s.me)){const kicked=!!s;leave();const p=$('.err');if(p)p.textContent=kicked?"You're out of that quiz. You can join again.":'That quiz has finished.';return}
    S=s;at=Date.now()-(s.ms||0);show();
  }catch{if(who===me)document.getElementById('net').hidden=false}
}
async function host(act,ids=[]){if(busy)return;busy=true;try{await rpc('qz_host',{p_host:me.host,p_act:act,p_q:S.q,p_ids:ids});sure=false;await pull()}catch{document.getElementById('net').hidden=false}finally{busy=false}}
async function answer(i){if(S.pick!=null)return;S.pick=i;beep(700,.08);live();const q=S.q;try{await rpc('qz_answer',{p_token:me.token,p_q:q,p_pick:i})}catch{if(S&&S.q===q)S.pick=null}pull()}

/* screens */
const mine=()=>S.players.find(p=>p.id===S.me);
const chip=(p,x='')=>`<span class="p ${x}"><b>${esc(p.avatar)}</b>${esc(p.name)}</span>`;
const side=()=>S.x.big&&mine()?.grown?S.x.big:S.x.kid;
function show(){
  const k=S.phase+S.q;
  if(k!==key){const first=!key;key=k;win=new Set();sure=false;scrollTo(0,0);({lobby,q:question,reveal,end})[S.phase](first)}
  live();
}
function lobby(){
  const url=location.origin+'/quiz/#'+me.code;let qr='';
  if(me.host||me.watch){try{const m=qrcode(0,'M');m.addData(url);m.make();qr=`<div class="qr">${m.createSvgTag({scalable:true,margin:0})}</div>`}catch{}}
  app.innerHTML=me.host||me.watch?`<div class="mid"><div class="lob"><div class="mid"><h2>Go to ${esc(location.host)}/quiz and type</h2><div class="code">${esc(me.code)}</div></div><div class="mid">${qr}<p>Or point your camera at this</p></div></div><div class="ppl" id="pp"></div>${me.host?`<button data-a="next" style="min-height:70px;font-size:28px;padding-inline:40px">Start the quiz</button><p>Tap a player to remove them</p>`:''}<button class="link" data-a="leave">Leave</button></div>`
  :`<div class="mid"><h1>You're in!</h1><p style="font-size:22px">Waiting for the host to start</p><div class="ppl" id="pp"></div><button class="link" data-a="leave">Leave</button></div>`;
}
const top=()=>{const m=mine();return `<div class="top"><span>${S.q+1} of ${S.total}</span><span>${m?`${m.score} points`:`Code ${esc(me.code)}`}</span><span class="row" style="flex-wrap:nowrap;gap:0"><button class="link" data-a="mute">${mute?'Sound on':'Sound off'}</button></span></div>`};
function question(first){
  const x=S.x,s=side(),r=ROUND[x.k],tiles=s.o,can=!!S.me;
  app.innerHTML=`<div class="play ${x.k==='film'?'film':''}">${top()}<div class="bar"><i></i></div>
  <div class="ask"><p style="color:var(--sun);font-weight:700">${r[0]}: ${r[1].toLowerCase()}</p><h2>${esc(s.q)}</h2>${x.k==='film'?board(x):''}${x.big&&!can?`<p><b>Grown-ups:</b> ${esc(x.big.q)}</p>`:''}<div class="row"><button class="alt" data-a="say">Read it to me</button><div class="note" id="nt" role="status"></div></div></div>
  ${tiles?`<div class="ans">${tiles.map((o,i)=>`<button data-a="pick" data-i="${i}" ${can?'':'disabled'}>${SHAPE[i]}<span>${esc(o)}</span></button>`).join('')}</div>`:'<div></div>'}
  <div class="ctl"><div class="ppl" id="pp"></div>${me.host?`${x.k==='film'?'<button class="alt" data-a="piece">Take a piece away</button>':''}<button class="go" data-a="reveal"></button>`:''}</div></div>`;
  if(!first){tune([523,659,784]);if(me.host&&!mute)setTimeout(()=>say(s.q),450)}
}
function reveal(first){
  const x=S.x,m=mine(),s=side(),right=S.pick!=null&&S.pick===s.ok;
  const box=(t,l)=>`<div class="right">${l?`<small>${l}</small>`:''}<div class="big">${esc(t)}</div></div>`;
  const won=S.players.filter(p=>p.delta>0).map(p=>p.name);
  const body=x.k==='dare'?box(won.length?won.join(' and '):'Nobody this time','The winner is'):x.big?`<div class="row">${box(x.kid.o[x.kid.ok],esc(x.kid.q))}${box(x.big.o[x.big.ok],esc(x.big.q))}</div>`:box(x.kid.o[x.kid.ok]+(x.yr?`, ${x.yr}`:''),'The answer is');
  const note=!m?'':m.delta?`+${m.delta} points${x.k!=='dare'&&m.streak>1?`, ${m.streak} in a row`:''}`:x.k==='dare'?'':S.pick==null?'No answer that time':'Not this time';
  app.innerHTML=`<div class="play" style="grid-template-rows:auto auto auto 1fr auto">${top()}<div class="ask">${body}${x.k==='film'?board(x).replace('class="board"','class="board" style="width:min(70%,24vh)"').replace(/<g>.*<\/g>/s,''):''}</div><div class="note">${note}</div><ol class="lead" id="ld"></ol>${me.host?`<div class="ctl"><button class="go" data-a="next">${S.q+1<S.total?'Next question':'Show the winners'}</button></div>`:''}</div>`;
  ladder(!first);
  if(!first){if(!m||m.delta){tune([523,659,784,1047]);confetti(50)}else beep(180,.35)}
}
/* leaderboard: starts in the old order, then slides to the new one */
function ladder(move){
  const ol=$('#ld'),row=(p,i,old)=>`<li data-p="${p.id}" class="${p.id===S.me?'me':''}"><span>${i+1}</span><b>${esc(p.avatar)}</b><span>${esc(p.name)}</span><span class="plus">${p.delta?'+'+p.delta:''}</span><span class="pt">${old?p.score-p.delta:p.score}</span></li>`;
  if(!move||calm){ol.innerHTML=S.players.map((p,i)=>row(p,i)).join('');return}
  ol.innerHTML=[...S.players].sort((a,b)=>(b.score-b.delta)-(a.score-a.delta)||a.id-b.id).map((p,i)=>row(p,i,1)).join('');const k=key;
  setTimeout(()=>{if(key!==k||!ol.isConnected)return;const was={};[...ol.children].forEach(l=>was[l.dataset.p]=l.offsetTop);ol.innerHTML=S.players.map((p,i)=>row(p,i)).join('');[...ol.children].forEach(l=>l.animate([{transform:`translateY(${(was[l.dataset.p]??l.offsetTop)-l.offsetTop}px)`},{transform:'none'}],{duration:700,easing:'cubic-bezier(.3,1.2,.5,1)'}));beep(880,.1)},1300);
}
function end(first){
  const r=S.players;
  app.innerHTML=`<div class="mid"><h1>${r[0]?`${esc(r[0].name)} wins!`:'All done!'}</h1><div class="pod">${[1,0,2].filter(i=>r[i]).map(i=>`<div style="height:${[100,78,60][i]}%;animation-delay:${[1.4,.7,0][i]}s"><span style="font-size:38px;line-height:1">${esc(r[i].avatar)}</span><br>${esc(r[i].name)}<br>${r[i].score}</div>`).join('')}</div><ol class="lead" id="ld"></ol><button data-a="leave">${me.host?'Make another quiz':'Play again'}</button></div>`;
  ladder(false);$$('.plus').forEach(e=>e.textContent='');confetti(first?40:160);if(!first)tune([523,659,784,1047,1319]);
}
/* small updates that must not rebuild the screen */
function live(){
  if(!S)return;const pp=$('#pp'),x=S.x;
  if(pp){const dare=S.phase==='q'&&x.k==='dare',tap=me.host&&(S.phase==='lobby'||dare);
    const h=S.players.map(p=>tap?`<button class="p" data-a="${dare?'win':'kick'}" data-p="${p.id}" ${dare?`aria-pressed="${win.has(p.id)}"`:''}><b>${esc(p.avatar)}</b>${esc(p.name)}</button>`:chip(p,p.in?'in':'')).join('')||'<span class="p">Nobody yet</span>';
    if(pp._h!==h){pp._h=h;pp.innerHTML=h;pp.querySelectorAll('.p').forEach(e=>e.style.animation=S.phase==='q'?'none':'')}}
  if(S.phase!=='q')return;
  if(x.k==='film')x.order.slice(0,S.gone).forEach(n=>$(`[data-n="${n}"]`)?.classList.add('off'));
  if(S.pick!=null)$$('.ans button').forEach((b,i)=>{b.disabled=true;b.classList.toggle('pick',i===S.pick);b.classList.toggle('dim',i!==S.pick)});
  else if(S.me)$$('.ans button').forEach(b=>{b.disabled=false;b.classList.remove('pick','dim')});
  const n=$('#nt');if(n)n.textContent=S.pick!=null?'Locked in!':'';
  const go=$('.go'),left=S.players.filter(p=>!p.in);
  if(go){if(x.k==='dare'){go.textContent=win.size?'Give 500 points':'Tap the winners above';go.className='go '+(win.size?'hot':'wait')}
    else{const all=S.players.length&&!left.length;go.className='go '+(all?'hot':'wait');go.textContent=all?'Everyone is in. Reveal the answer!':sure?`Sure? ${left.length} still thinking`:`Reveal the answer (${S.players.length-left.length} of ${S.players.length} in)`}}
  const pc=$('[data-a=piece]');if(pc)pc.disabled=S.gone>=12;
  bar();
}
const bar=()=>{const b=$('.bar i');if(!b||S?.phase!=='q')return;const x=S.x,t=(Date.now()-at)/1000;b.style.transform=`scaleX(${x.k==='dare'?1:x.k==='film'?1-S.gone/12:Math.max(0,1-t/(mine()?.grown?25:45))})`};

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');wake();if(!b||b.disabled)return;const a=b.dataset.a,v=b.dataset.v;
  const press=()=>b.parentElement.querySelectorAll('button').forEach(z=>z.setAttribute('aria-pressed',z===b));
  if(a==='av'){form.av=v;press()}
  if(a==='grown'){form.grown=v==='1';press()}
  if(a==='full'){form.full=v==='1';press()}
  if(a==='plays'){form.plays=v==='1';press()}
  if(a==='watch'){const c=$('#cd').value.trim().toUpperCase();rpc('qz_state',{p_code:c}).then(s=>{if(!s)throw new Error('no_game');me={code:c,watch:1};keep();key='';pull()}).catch(fail)}
  if(a==='leave'){if(me?.host&&S?.phase==='lobby')rpc('qz_host',{p_host:me.host,p_act:'end',p_q:S.q}).catch(()=>{});leave()}
  if(a==='mute'){mute=!mute;b.textContent=mute?'Sound on':'Sound off';try{speechSynthesis.cancel()}catch{}}
  if(a==='say'){const s=side();say(s.q+(s.o?'. '+s.o.join('. Or, '):''))}
  if(a==='pick')answer(+b.dataset.i);
  if(a==='next')host('next');
  if(a==='piece'){beep(500);host('piece')}
  if(a==='kick'){if(b.dataset.sure)host('kick',[+b.dataset.p]);else{b.dataset.sure=1;b.lastChild.textContent='Remove?'}}
  if(a==='win'){const p=+b.dataset.p;win.has(p)?win.delete(p):win.add(p);beep(660);live()}
  if(a==='reveal'){const all=S.players.every(p=>p.in);
    if(S.x.k==='dare'){if(win.size)host('reveal',[...win])}
    else if(all||sure)host('reveal');else{sure=true;live();setTimeout(()=>{sure=false;if(S?.phase==='q')live()},4000)}}
});
document.addEventListener('submit',async e=>{e.preventDefault();wake();if(busy)return;const nm=$('#nm').value.trim();
  if(!nm)return fail({message:'no_name'});
  if(!H&&form.grown===null){$('.err').textContent='Are you a kid or a grown-up?';return}
  busy=true;try{
    if(H){const r=await rpc('qz_create',{p_deck:deck(form.full),p_name:nm,p_avatar:form.av,p_plays:form.plays});me={code:r.code,host:r.host,token:r.token}}
    else{const c=$('#cd').value.trim().toUpperCase();me={code:c,token:await rpc('qz_join',{p_code:c,p_name:nm,p_avatar:form.av,p_grown:form.grown})}}
    keep();key='';document.activeElement?.blur();await pull();tune([659,880]);
  }catch(x){fail(x)}finally{busy=false}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(me)awake();pull()}});
addEventListener('hashchange',()=>{if(!me)home()});
try{me=JSON.parse(localStorage[SAVE]||'null')}catch{}
/* a new invite code beats an old saved seat */
const inv=(location.hash.match(/^#([a-z]{4})$/i)||[])[1];if(inv&&me&&!H&&me.code!==inv.toUpperCase()){me=null;keep()}
home();if(me)pull();
setInterval(pull,1000);setInterval(bar,500);
})();
