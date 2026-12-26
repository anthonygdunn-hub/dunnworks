/* Shyla's big quiz. The host's iPad runs the game; everyone else joins with a code on any phone, tablet or computer.
   All state lives in Supabase behind the qz_* functions (supabase/quiz.sql); each device asks for it every second.
   Written to behave the same in Safari, Chrome, Samsung Internet and Firefox: nothing here needs a browser newer than 2021,
   and pictures, suits and notes are drawn here rather than left to each phone's fonts. */
(() => {
'use strict';
const API='https://acdpgarasgfhvupzsbxf.supabase.co/rest/v1/rpc/',KEY='sb_publishable_OWTVpDyadL1lITnCp4gfAQ_EZxVHldY';
const H=window.QZ_HOST,D=window.QZ,app=document.getElementById('app'),$=s=>app.querySelector(s),$$=s=>app.querySelectorAll(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt()};`);
const SAVE=H?'qz-host':'qz-play';
const rpc=async(fn,body)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);try{const r=await fetch(API+fn,{method:'POST',signal:c.signal,headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>null);if(!r.ok)throw Object.assign(new Error(j?.message||'net'),{api:!!j?.message});return j}finally{clearTimeout(t)}};
const shuf=a=>{a=[...a];for(let i=a.length;i-->1;){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const AV=[...(H?['shyla']:[]),'🦄','🦁','🦖','🐼','🐙','🦊','🐸','🚀','🐰','🐯','🐨','🐲'].slice(0,12);
const av=a=>a==='shyla'?'<img class="av" src="/quiz/shyla.svg?v=9" alt="">':esc(a);
const brand=(big)=>`<div class="brand ${big?'big':''}"><img class="shy" src="/quiz/shyla.svg?v=9" alt="Cartoon Shyla"><h1>Shyla's big quiz</h1></div>`;
const ROUND={card:['Play your cards right','Get it right to win your stake, get it wrong and you lose it'],all:['Kids know best','Everyone answers, but grown-ups only score half'],film:['Guess the film','The fewer pieces gone, the more you score'],tune:['Name that tune','Listen to the host\'s iPad'],spot:['Spot the difference','Tap the thing that has changed'],duel:['Kids v grown-ups','Kids get their question, grown-ups get a tough one'],dare:['Silly challenge','The host picks the winners'],who:['Guess who','The fewer clues you need, the more you score'],hum:['Hum it','Shout the song as soon as you know it']};
const kindOf=x=>x.who?'who':x.hum?'hum':x.k;
const SKY=[['#3b1d5e','#7b3f98','#24103d'],['#ff8a3c','#ffd36b','#a8481b'],['#7cc6e8','#dff3d0','#3e8a45'],['#4fb0ef','#d3f0ff','#e2a94b'],['#5a86c9','#dfeaff','#f4f8ff']];
const SHAPE=['<path d="M12 1l3.300 7 7.700.900-5.700 5.200 1.600 7.600L12 18l-6.900 3.700 1.600-7.600L1 8.900 8.700 8z"/>','<path d="M12 22C3 15 1 11 1 7.500A5.500 5.500 0 0 1 12 5a5.500 5.500 0 0 1 11 2.500C23 11 21 15 12 22z"/>','<path d="M15 1a11 11 0 1 0 8 15A9 9 0 0 1 15 1z"/>','<path d="M14 1L3 14h7l-2 9L21 9h-8z"/>'].map(p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);

/* deck */
const ask=([q,g,...b])=>{const o=shuf([g,...b]);return{q,o,ok:o.indexOf(g)}};
/* ---------- what goes into the quiz: the host chooses, and this device remembers for next time ---------- */
const TOPIC=[['film','Films'],['tv','TV'],['sport','Sport'],['music','Music']],MUSIC=[['pop','Pop'],['disney','Disney songs'],['xmas','Christmas songs']],
  WHO=[['char','Film and TV characters'],['sport','Sports stars'],['music','Music stars'],['animal','Animals']],
  RND=[['all','Kids know best'],['duel','Kids v grown-ups'],['film','Guess the film'],['who','Guess who'],['tune','Name that tune (carols)'],['hum','Hum it'],['spot','Spot the difference'],['dare','Silly challenges'],['card','Play your cards right']],
  BAND=[['old','Before 2000',0,1999],['mid','2000 to 2015',2000,2015],['new','2016 to now',2016,9999]],
  DECADE=[['d80','80s and before',0,1989],['d90','90s',1990,1999],['d00','2000s',2000,2009],['d10','2010s',2010,2019],['d20','2020s',2020,9999]];
const CFG0=()=>({topics:TOPIC.map(x=>x[0]),music:MUSIC.map(x=>x[0]),who:WHO.map(x=>x[0]),rounds:RND.map(x=>x[0]),mode:'band',when:[]});
let cfg=CFG0();
try{const c=JSON.parse(localStorage['qz-cfg']||'null')||{},ok=(k,T,min)=>{const v=Array.isArray(c[k])?c[k].filter(i=>T.some(x=>x[0]===i)):null;if(v&&v.length>=min)cfg[k]=v};
  if(c.mode==='decade')cfg.mode='decade';ok('topics',TOPIC,1);ok('music',MUSIC,1);ok('who',WHO,1);ok('rounds',RND,1);ok('when',cfg.mode==='band'?BAND:DECADE,0)}catch{}
const keepCfg=()=>{try{localStorage['qz-cfg']=JSON.stringify(cfg)}catch{}};
/* a year of 0 means the question is not from any particular time, so it always fits */
const inWhen=y=>!cfg.when.length||!y||(cfg.mode==='band'?BAND:DECADE).some(r=>cfg.when.includes(r[0])&&y>=r[2]&&y<=r[3]);
const topicOn=t=>cfg.topics.includes(t)||(cfg.topics.includes('music')&&cfg.music.includes(t));
/* pick n things. Ones that fit the host's choices come first, then near misses. Within each, ones this device
   has not asked before come first, then the ones it asked longest ago, so a rematch gets new questions */
const pick=(name,tiers,n,id)=>{let used=[];try{used=JSON.parse(localStorage['qz-used-'+name]||'[]')}catch{}
  const out=[],has=x=>out.some(y=>id(y)===id(x));
  for(const t of tiers){for(const x of shuf(t)){if(out.length>=n)break;if(!has(x)&&!used.includes(id(x)))out.push(x)}
    for(const x of t.filter(x=>used.includes(id(x))).sort((a,b)=>used.indexOf(id(a))-used.indexOf(id(b)))){if(out.length>=n)break;if(!has(x))out.push(x)}}
  try{localStorage['qz-used-'+name]=JSON.stringify([...used.filter(u=>!out.some(x=>id(x)===u)),...out.map(id)].slice(-400))}catch{}
  return out};
const tiers=(list,ons,yr)=>[...ons.flatMap(on=>[list.filter(x=>on(x)&&inWhen(yr(x))),list.filter(on)]),list.filter(x=>inWhen(yr(x))),list];
const anyMusic=x=>cfg.topics.includes('music')&&MUSIC.some(m=>m[0]===x[0]);
const others=(ts,x,id)=>{const o=[];for(const t of ts)for(const y of shuf(t)){if(o.length>=3)break;if(id(y)!==id(x)&&!o.includes(id(y)))o.push(id(y))}return o};
/* how many turns of each round. Rounds that are switched off give their turns to the ones left on */
const plan=full=>{const f=full?1:0,B={all:[2,5],duel:[2,4],film:[2,3],who:[2,3],tune:[1,2],hum:[1,2],spot:[1,2],dare:[1,2],card:[3,5]},CAP={all:[6,12],duel:[4,8],film:[3,6],who:[3,6],tune:[2,4],hum:[2,4],spot:[2,4],dare:[2,4]},n={};let tot=0;
  for(const k of cfg.rounds){n[k]=B[k][f];tot+=n[k]}
  const grow=['all','duel','who','film','spot','hum','dare','tune'].filter(k=>cfg.rounds.includes(k));
  for(let i=0;tot<(full?28:15)&&grow.some(k=>n[k]<CAP[k][f]);i++){const k=grow[i%grow.length];if(n[k]<CAP[k][f]){n[k]++;tot++}}
  return{n,tot}};
const RANK=n=>({11:'jack',12:'queen',13:'king',14:'ace'})[n]||n;
/* suits are drawn, not typed: some phones turn the typed ones into their own emoji */
const SUIT=['<path d="M12 2C8 7 3 10 3 14.5A4.5 4.5 0 0 0 11 17.3C11 19.5 10 21 8.5 22h7C14 21 13 19.5 13 17.3A4.5 4.5 0 0 0 21 14.5C21 10 16 7 12 2z"/>','<path d="M12 21.5C5 15.5 2.5 12 2.5 8a5 5 0 0 1 9.5-2.2A5 5 0 0 1 21.5 8c0 4-2.5 7.5-9.5 13.5z"/>','<path d="M12 2l7.5 10L12 22 4.5 12z"/>','<circle cx="12" cy="7" r="4.8"/><circle cx="6.5" cy="14.5" r="4.8"/><circle cx="17.5" cy="14.5" r="4.8"/><circle cx="12" cy="12.5" r="2.5"/><path d="M12 11c0 5.5-1 9-3.5 11h7C13 20 12 16.5 12 11z"/>'].map(p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
const card=([n,s],x='')=>`<div class="cd ${s===1||s===2?'red':''} ${x}" role="img" aria-label="${RANK(n)} of ${['spades','hearts','diamonds','clubs'][s]}"><b>${n>10?'JQKA'[n-11]:n}</b>${SUIT[s]}</div>`;
const cards=x=>{const up=[...x.row,...(x.next?[x.next]:[])];return `<div class="cds">${up.map((c,i)=>card(c,x.next&&i===up.length-1?'flip':i===up.length-1?'now':'')).join('')}${Array(Math.max(0,x.of-up.length)).fill('<div class="cd back"><img src="/quiz/shyla.svg?v=9" alt=""></div>').join('')}</div>`};
/* nine things on a 3 by 3 grid; the second picture changes one of them */
const spot=()=>{
  const fl=shuf(D.spot.filter(x=>D.flip.includes(x[0]))).slice(0,3),its=shuf([...fl,...shuf(D.spot.filter(x=>!fl.includes(x))).slice(0,6)]);
  const kid=Math.floor(Math.random()*9),big=its.indexOf(fl[0]),j=n=>Math.round((Math.random()-.5)*n);
  return{k:'spot',bg:Math.floor(Math.random()*3),it:its.map((x,i)=>[x[0],67+i%3*133+j(26),50+Math.floor(i/3)*100+j(14),60+j(12)]),
    kid:{q:'What has changed in picture 2?',ok:kid,to:its[kid][1],at:kid},big:{q:'What has changed in picture 2? Yours is sneaky.',ok:big,at:big}};
};
const pair=(x,s,ring)=>{
  const [a,b]=[['#17356b','#5b86c4'],['#5a1846','#b8587c'],['#0d4b52','#4fa39b']][x.bg]||['#17356b','#5b86c4'];
  const pic=two=>`<div class="pic"><svg viewBox="0 0 400 300" aria-hidden="true"><defs><linearGradient id="g${two}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g${two})"/>${[[30,30],[120,22],[262,34],[372,120],[18,140],[136,122],[384,28],[262,130]].map(([p,q])=>`<circle cx="${p}" cy="${q}" r="4" fill="#fff" opacity=".8"/>`).join('')}<path d="M0 225Q100 180 210 220T400 205V300H0z" fill="#dfeaf5"/><path d="M0 268Q130 230 250 262T400 255V300H0z" fill="#fff"/>${x.it.map(([e,p,q,z],i)=>{const hit=two&&i===s.at,t=hit&&s.to?s.to:e;return `<text transform="translate(${+p} ${+q})${hit&&!s.to?' scale(-1 1)':''}" font-size="${+z}" y="${(z*.35).toFixed(1)}" text-anchor="middle">${esc(t)}</text>`}).join('')}${ring?`<circle cx="${67+s.ok%3*133}" cy="${50+Math.floor(s.ok/3)*100}" r="47" fill="none" stroke="#ffcb2e" stroke-width="10"/>`:''}</svg>${ring?'':`<div class="cells">${x.it.map((_,i)=>`<button data-a="pick" data-i="${i}" ${S.me?'':'disabled'} aria-label="Picture ${two+1}, square ${i+1}"></button>`).join('')}</div>`}<b>${two+1}</b></div>`;
  return `<div class="pair">${pic(0)}${pic(1)}</div>`;
};
const deck=full=>{
  const {n}=plan(full),c=k=>n[k]||0,qid=x=>x[2];
  const on=[x=>topicOn(x[0]),anyMusic],kq=shuf(pick('kids',tiers(D.kids,on,x=>x[1]),c('all')+c('duel'),qid)),bq=pick('big',tiers(D.big,on,x=>x[1]),c('duel'),qid);
  const all=kq.slice(0,c('all')).map(x=>({k:'all',kid:ask(x.slice(2))}));
  const duel=bq.map((x,i)=>({k:'duel',kid:ask(kq[c('all')+i].slice(2)),big:ask(x.slice(2))}));
  const ft=tiers(D.films,[],x=>x[1]);
  const film=pick('film',ft,c('film'),x=>x[0]).map(x=>({k:'film',yr:x[1],e:x[2],sky:x[3],order:shuf([...Array(12).keys()]),kid:ask(['Which film is this?',x[0],...others(ft,x,y=>y[0])])}));
  /* guess who rides on the film round's rules: each extra clue costs points, just as each jigsaw piece does.
     The picture bits (e, sky, order) are only there so a phone still showing an older copy of this page can carry on */
  const who=pick('who',tiers(D.who,[x=>cfg.who.includes(x[0])],x=>x[1]),c('who'),x=>x[2]).map(x=>({k:'film',who:x.slice(3,7),e:'❓👤❓👤',sky:0,order:[...Array(12).keys()],kid:ask(['Who am I?',x[2],...others([D.who.filter(y=>y[0]===x[0]),D.who],x,y=>y[2])])}));
  const tunes=pick('tune',[D.tunes],c('tune'),x=>x[0]).map(t=>({k:'tune',t:D.tunes.indexOf(t),kid:ask(['What is this Christmas tune?',t[0],...others([D.tunes],t,y=>y[0])])}));
  /* hum it is a silly challenge with a secret: three songs to choose from, shown only on the host's screen */
  const st=tiers(D.songs,[x=>cfg.music.includes(x[0])],x=>x[1]);
  const hs=shuf(pick('hum',st,3*c('hum'),x=>x[2])),hum=[...Array(c('hum'))].map((_,i)=>({k:'dare',hum:hs.slice(3*i,3*i+3).map(x=>[x[2],x[3]]),kid:{q:'Hum it! Somebody hums the secret song. The first to shout its name wins.'}}));
  const spots=[...Array(c('spot'))].map(()=>spot()),dare=pick('dare',[D.dare],c('dare'),x=>x).map(q=>({k:'dare',kid:{q}}));
  const half=Math.ceil(all.length/2),mix=[];for(let i=0;i<Math.max(tunes.length,spots.length);i++){if(tunes[i])mix.push(tunes[i]);if(spots[i])mix.push(spots[i])}
  const out=[...all.slice(0,half),...film,...dare.slice(0,1),...who,...mix,...hum.slice(0,1),...all.slice(half),...dare.slice(1,2),...duel,...hum.slice(1),...dare.slice(2)];
  /* finale: a run of cards, never two the same number in a row */
  if(c('card')){const pack=shuf([...Array(52).keys()].map(i=>[i%13+2,Math.floor(i/13)])),run=[pack.pop()];
    while(run.length<=c('card')){const i=pack.findIndex(z=>z[0]!==run[run.length-1][0]);run.push(pack.splice(i,1)[0])}
    for(let i=1;i<run.length;i++)out.push({k:'card',of:run.length,row:run.slice(0,i),next:run[i],kid:{q:`Is the next card higher or lower than the ${RANK(run[i-1][0])}?`,ok:run[i][0]>run[i-1][0]?0:1}})}
  return out;
};
/* jigsaw picture */
const edge=(dx,dy,s)=>{const p=(u,v)=>`${(u*dx+v*dy).toFixed(1)} ${(u*dy-v*dx).toFixed(1)}`;return s?`l${p(38,0)}c${p(-9,23*s)} ${p(33,23*s)} ${p(24,0)}l${p(38,0)}`:`l${p(100,0)}`};
const sg=(a,b)=>(a*7+b*5)%3?1:-1,COL=['#ffcb2e','#f7b500','#ffd95e','#f2a900'];
const pieces=()=>[...Array(12).keys()].map(n=>{const r=Math.floor(n/4),c=n%4;return `<path class="pc" data-n="${n}" fill="${COL[(r*3+c)%4]}" stroke="#8d1029" stroke-width="2.500" d="M${c*100} ${r*100}${edge(1,0,r?-sg(r,c):0)}${edge(0,1,c<3?sg(c+4,r):0)}${edge(-1,0,r<2?sg(r+1,c):0)}${edge(0,-1,c?-sg(c+3,r):0)}z"/>`}).join('');
/* split a string of emoji into whole pictures, the same way in every browser (joined-up and tinted emoji stay in one piece) */
const clue=s=>{const out=[];let glue=false;for(const ch of s){const c=ch.codePointAt(0);
  if(out.length&&c===0x200D){out[out.length-1]+=ch;glue=true}
  else if(out.length&&(glue||c===0xFE0F||c===0xFE0E||c===0x20E3||(c>=0x1F3FB&&c<=0x1F3FF))){out[out.length-1]+=ch;glue=false}
  else out.push(ch)}return out};
const board=(x,open)=>{const [a,b,g]=SKY[x.sky]||SKY[0];return `<div class="board ${open?'sm':''}"><svg viewBox="0 0 400 300" role="img" aria-label="A picture clue behind jigsaw pieces"><defs><linearGradient id="sk" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#sk)"/><circle cx="315" cy="60" r="34" fill="#fff" opacity=".35"/><path d="M0 215Q90 160 200 210T400 190V300H0z" fill="${g}" opacity=".55"/><path d="M0 255Q120 215 230 250T400 240V300H0z" fill="${g}"/>${clue(x.e).slice(0,4).map((t,i)=>`<text x="${[85,200,318,205][i]}" y="${[150,125,175,270][i]}" font-size="${[92,86,92,96][i]}" text-anchor="middle">${esc(t)}</text>`).join('')}${open?'':`<g>${pieces()}</g>`}</svg></div>`};

/* sound, voice, confetti, keep-awake */
let ac,mute=false,lock;const beep=(f,d=.12,at=0,v=.07)=>{if(mute||!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+at;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)};
const tune=a=>a.forEach((f,i)=>beep(f,.2,i*.1));
/* the tune player: always audible on the host's iPad, even with the silent switch on or the beeps turned off */
let band=null;
const hush=()=>{if(band){try{band.disconnect()}catch{}band=null}};
const NOTE={C:-9,D:-7,E:-5,F:-4,G:-2,A:0,B:2};
const play=i=>{hush();const t=D.tunes[i];if(!t||!ac)return;try{speechSynthesis.cancel()}catch{}
  band=ac.createDynamicsCompressor();const vol=ac.createGain();vol.gain.value=1.5;band.connect(vol).connect(ac.destination);
  let at=ac.currentTime+.25;const beat=60/t[1];
  t[2].split(' ').forEach(n=>{const [p,l]=n.split(':'),d=l*beat,f=440*2**((NOTE[p[0]]+(p[1]==='#'?1:0))/12+(+p[p.length-1]-4)+1);
    [[1,.5,'triangle'],[2,.16,'sine'],[3,.08,'sine'],[.5,.22,'triangle']].forEach(([h,v,w])=>{const o=ac.createOscillator(),g=ac.createGain();o.type=w;o.frequency.value=f*h;g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(v,at+.015);g.gain.exponentialRampToValueAtTime(.001,at+Math.max(d*1.1,.35));o.connect(g).connect(band);o.start(at);o.stop(at+Math.max(d*1.1,.35)+.05)});
    at+=d});
};
const awake=async()=>{try{if(!lock||lock.released)lock=await navigator.wakeLock?.request('screen')}catch{}};
const canSay='speechSynthesis' in window&&'SpeechSynthesisUtterance' in window;
let primed=false;
const wake=()=>{try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
  try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state!=='running'){const p=ac.resume();if(p&&p.catch)p.catch(()=>{})}}catch{}
  /* iPhones and iPads only let a page talk by itself once a tap has made it talk first */
  if(H&&canSay&&!primed){primed=true;try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u)}catch{}}
  awake()};
/* Android calls its voices en_GB, Apple calls them en-GB */
const say=t=>{if(!canSay)return;try{if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-GB';u.rate=.92;const v=speechSynthesis.getVoices().find(v=>/^en[-_]GB/i.test(v.lang));if(v)u.voice=v;speechSynthesis.speak(u)}catch{}};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const confetti=n=>{if(calm)return;for(let i=0;i<n;i++){const e=document.createElement('i');e.className='conf';e.style.cssText=`left:${Math.random()*100}vw;background:${['#ffcb2e','#fff8e8','#00a39d','#9b5be0'][i%4]}`;document.body.append(e);e.animate([{transform:'none'},{transform:`translate(${Math.random()*160-80}px,110vh) rotate(${Math.random()*1400}deg)`}],{duration:1800+Math.random()*1800,easing:'ease-in'}).onfinish=()=>e.remove()}};

/* local seat: {code, host, token, watch} */
let me=null,S=null,key='',at=0,win=new Set(),sure=false,busy=false,seq=0,rm=false;
let form={av:H?'shyla':AV[Math.floor(Math.random()*AV.length)],grown:null,full:true,plays:true,teams:0,team:'',names:[H?.name||''],stake:1};
const keep=()=>{try{me?localStorage[SAVE]=JSON.stringify(me):localStorage.removeItem(SAVE)}catch{}};
const leave=()=>{hush();me=S=null;key='';keep();home()};
const ERR={no_game:"That code isn't running. Check it with the host.",finished:'That quiz has finished.',no_name:'Pop your name in first.',full:'That quiz is full.',name_taken:'Somebody already has that name. Try another.',no_team:'Give your team a name first.',teams_full:'There are already six teams. Pick one of those.',busy:'Too many quizzes are running. Try again later.',short_word:'The family password needs 6 letters or numbers, or more.',book_full:'That record is full. Take some old quizzes out first.'};
const fail=e=>{const p=$('.err');if(p)p.textContent=ERR[e.message]||"Couldn't connect. Check the Wi-Fi and try again."};
const avs=()=>`<fieldset>Pick a character<div class="avs">${AV.map(a=>`<button type="button" data-a="av" data-v="${a}" aria-label="${a}" aria-pressed="${a===form.av}">${av(a)}</button>`).join('')}</div></fieldset>`;
/* names box; in a team game each device can hold several players */
const who=t=>`<div class="who">${t?`<label>Team name<input type="text" id="tm" maxlength="16" autocomplete="off" autocapitalize="words" placeholder="Make one up" value="${esc(form.team)}"></label><div class="ppl" id="tl"></div>`:''}<label>${t?"Who's playing on this device?":'Your name'}${(t?form.names:form.names.slice(0,1)).map((n,i)=>`<input type="text" class="nm" maxlength="12" autocomplete="off" autocapitalize="words" aria-label="Player ${i+1}" placeholder="Player ${t?i+1+"'s":''} name" value="${esc(n)}">`).join('')}</label>${t&&form.names.length<4?'<button type="button" class="link" data-a="more">Add another player</button>':''}</div>`;
/* the "who are you" half of the form, redrawn when teams turn on or off */
const meBox=()=>H&&!form.plays?'<p class="hint">Just hosting this time, so no name or character needed.</p>':who(H?form.teams:look&&look.teams)+avs();
const grab=()=>{const t=$('#tm');if(t)form.team=t.value;const n=[...$$('.nm')].map(e=>e.value);if(n.length)form.names=[...n,...form.names.slice(n.length)]};
const redo=()=>{grab();const m=$('#me');if(m)m.innerHTML=meBox();chips()};
const chips=()=>{const l=$('#tl');if(l&&!H)l.innerHTML=(look?.tn||[]).length?'<span style="font-weight:700;width:100%">Or join a team:</span>'+look.tn.map(n=>`<button type="button" class="p" data-a="jt" data-v="${esc(n)}">${esc(n)}</button>`).join(''):''};
let look=null,lk='';
/* as soon as the code is typed, find out if it's a team game */
const peek=async()=>{const e=$('#cd');if(!e||H)return;const c=e.value.trim().toUpperCase();if(c===lk)return;lk=c;if(c.length!==4){if(look){look=null;redo()}return}
  try{const s=await rpc('qz_state',{p_code:c});if(lk!==c||!$('#cd'))return;look=s;redo();if(!s)fail({message:'no_game'});else $('.err').textContent=''}catch{lk=''}};
/* the host's choices: topics, dates, rounds, who to guess and kinds of music */
const andList=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a[a.length-1]:a[0]||'';
const list=(T,ids)=>andList(T.filter(x=>ids.includes(x[0])).map(x=>x[1]));
const sum=()=>`${list(TOPIC,cfg.topics)}. ${cfg.when.length?list(cfg.mode==='band'?BAND:DECADE,cfg.when):'Any time'}. ${cfg.rounds.length===RND.length?'Every round':cfg.rounds.length===1?'1 round':cfg.rounds.length+' rounds'}.`;
const totLine=()=>`That makes a quick quiz of ${plan(false).tot} turns, or a big one of ${plan(true).tot}.${cfg.when.length?' If there is not enough from the dates you picked, the quiz tops up from other years.':''}`;
function choices(){
  const chips=(k,T)=>`<div class="chips">${T.map(x=>`<button type="button" class="chip" data-a="tog" data-k="${k}" data-v="${x[0]}" aria-pressed="${cfg[k].includes(x[0])}">${x[1]}</button>`).join('')}</div>`;
  app.innerHTML=`<div class="cfg"><div class="card pick"><div class="hd wide"><h2>What's in the quiz?</h2><p>Tap to switch things on or off. Yellow means it's in.</p></div>
  <fieldset>Topics for the questions${chips('topics',TOPIC)}</fieldset>
  <fieldset id="fm">Kinds of music, for music questions and Hum it${chips('music',MUSIC)}</fieldset>
  <fieldset class="wide">From when?<div class="chips"><button type="button" class="chip" data-a="any" aria-pressed="${!cfg.when.length}">Any time</button>${(cfg.mode==='band'?BAND:DECADE).map(x=>`<button type="button" class="chip" data-a="tog" data-k="when" data-v="${x[0]}" aria-pressed="${cfg.when.includes(x[0])}">${x[1]}</button>`).join('')}<button type="button" class="link" data-a="mode">${cfg.mode==='band'?'Pick by decade instead':'Pick by era instead'}</button></div></fieldset>
  <fieldset class="wide">Rounds${chips('rounds',RND)}</fieldset>
  <fieldset class="wide" id="fw">Guess who can be${chips('who',WHO)}</fieldset>
  </div><div class="done"><p class="err" role="alert" id="why"></p><p class="say" id="tot"></p><button type="button" class="link" data-a="cfgall">Put everything back in</button><button type="button" class="cta" data-a="cfgdone">Done</button></div></div>`;
  cfgLive();
}
/* after a tap on the choices screen: new turn counts, and choices that no longer matter go faint */
function cfgLive(){
  const t=$('#tot');if(!t)return;t.textContent=totLine();
  $('[data-a=any]').setAttribute('aria-pressed',!cfg.when.length);
  $$('[data-k=when]').forEach(z=>z.setAttribute('aria-pressed',cfg.when.includes(z.dataset.v)));
  $('#fm').classList.toggle('dim',!cfg.topics.includes('music')&&!cfg.rounds.includes('hum'));
  $('#fw').classList.toggle('dim',!cfg.rounds.includes('who'));
}
/* ---------- the record of past quizzes: kept online under the family's password, which this device remembers ---------- */
let book='',pastSeq=0,saving=null;try{book=localStorage['qz-book']||''}catch{}
const setBook=w=>{book=w;try{if(w)localStorage['qz-book']=w;else localStorage.removeItem('qz-book')}catch{}};
/* capitals, spaces and punctuation do not count (the server ignores them too), so the same password matches on every phone */
const wordOK=w=>w.replace(/[\s'’‘`"“”.,;:!?_-]+/g,'').length>=6;
const WORD='<input type="text" id="bk" maxlength="60" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="6 letters or numbers, or more">';
const DAY=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const stamp=ms=>{const d=new Date(+ms),h=d.getHours(),m=d.getMinutes();return `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear()===new Date().getFullYear()?'':' '+d.getFullYear()}, ${h%12||12}.${m<10?'0':''}${m}${h<12?'am':'pm'}`};
/* who won a kept quiz: teams by their average, exactly as the winners screen works it out */
const table=d=>{const P=Array.isArray(d.players)?d.players:[],T=d.teams?(d.tn||[]).map((n,t)=>{const m=P.filter(p=>p.team===t);return{t,name:n,score:m.length?Math.round(m.reduce((a,p)=>a+(+p.score||0),0)/m.length):0,n:m.length}}).filter(x=>x.n).sort((a,b)=>b.score-a.score||a.t-b.t):null,
  r=T||P,top=r.filter(x=>+x.score===+r[0].score);
  return{P,T,head:!r.length?'Nobody played':top.length>1?`A draw between ${andList(top.map(x=>x.name))}`:`${r[0].name} won`}};
async function past(){
  const n=++pastSeq;scrollTo(0,0);
  if(!book){app.innerHTML=`<form class="cfg one" id="bf" novalidate><div class="card"><div class="hd"><h2>Past quizzes</h2></div>
  <p>Every finished quiz can be kept: the date, who played and the final scores. The record is saved online under your family password, so it opens on any phone or tablet, and nobody without the password can see it.</p>
  <label>Family password${WORD}</label>
  <p class="sm">First time? Make one up, then use the same one on every device. Capitals and spaces don't matter. Write it down, because it can't be looked up or reset.</p></div>
  <div class="done"><p class="err" role="alert"></p><p class="say"></p><button type="button" class="link" data-a="home">Back</button><button class="cta">Open the record</button></div></form>`;return}
  app.innerHTML=`<div class="cfg"><div class="hd"><h2>Past quizzes</h2><p id="pn">Opening the record…</p></div><ol class="pql" id="pl"></ol>
  <div class="done"><p class="err" role="alert"></p><p class="say"></p><button type="button" class="link" data-a="bkout">Use a different password</button><button type="button" class="cta" data-a="home">Back</button></div></div>`;
  try{const r=await rpc('qz_past',{p_book:book});if(n!==pastSeq||!$('#pl'))return;
    $('#pn').textContent=r.length?`${r.length} ${r.length>1?'quizzes':'quiz'} kept, newest first.`:'No quizzes kept under this password yet. One appears here as soon as a quiz finishes on a host screen that uses the same password. Expected some? Check the spelling.';
    $('#pl').innerHTML=r.map(x=>{const d=x.data||{},t=table(d);return `<li class="card pq"><div class="pqh"><strong>${esc(stamp(x.at))}</strong><span>${+d.at&&+d.at<+d.turns?`stopped at turn ${+d.at} of ${+d.turns}`:`${+d.turns||0} turns`}</span></div><p class="pqw">${esc(t.head)}</p>
      ${t.T?`<div class="tms">${t.T.map(m=>`<div class="tm" style="--c:var(--t${m.t})"><b>${ICON[m.t]||''}</b><span>${esc(m.name)}</span><strong>${m.score}</strong></div>`).join('')}</div>`:''}
      <ol class="lead">${t.P.map((q,i)=>`<li><span>${i+1}</span><b>${av(q.avatar)}</b><span>${esc(q.name)}${t.T?' '+(ICON[q.team]||''):''}</span><span></span><span class="pt">${+q.score||0}</span></li>`).join('')}</ol>
      <button type="button" class="link" data-a="del" data-id="${+x.id}">Take this one out</button></li>`}).join('')}
  catch(e){if(n===pastSeq&&$('#pn')){$('#pn').textContent='';fail(e)}}
}
/* the host's winners screen puts the result in the record: straight away if this device knows the password, otherwise it asks */
async function record(go){
  const k=$('#kp');if(!k||!me||!me.host||S.q<0)return;
  if(S.q+1<S.total&&!go){k.innerHTML=more?'<button type="button" class="alt" data-a="rec">Keep this result</button>':'';return}
  if(!book){k.innerHTML=`<form class="kf" id="kf" novalidate><label>Keep this result? Type your family password${WORD}</label><button class="alt">Keep it</button><p class="err" role="alert"></p><p class="sm">First time? Make one up and use the same one on every device. Past quizzes on the first screen opens the record.</p></form>`;return}
  k.innerHTML='<p class="note">Saving this in your record…</p>';const h=me.host;
  try{const ok=await(saving=rpc('qz_keep',{p_host:h,p_book:book}));if(!k.isConnected||!me||me.host!==h)return;
    k.innerHTML=ok?'<p class="note ok">Saved in your record of past quizzes</p>':'<p class="note">This one could not go in the record.</p>'}
  catch(e){if(!k.isConnected)return;k.innerHTML=`<p class="note">${esc(ERR[e.message]||"Couldn't save this in your record.")}</p><div class="row"><button type="button" class="alt" data-a="rec">Try again</button><button type="button" class="link" data-a="rekey">Change the password</button></div>`}
}
function home(){
  look=null;lk='';
  const pre=(location.hash.match(/^#([a-z]{4})$/i)||[])[1]||'';
  const seg=(a,opts,cur)=>`<div class="seg">${opts.map(([v,t])=>`<button type="button" data-a="${a}" data-v="${v}" aria-pressed="${cur===v}">${t}</button>`).join('')}</div>`;
  app.innerHTML=H?`<form class="setup" id="hf" novalidate><div class="hero">${brand()}<p>You're the boss. You start it, you reveal the answers and you pick the winners.</p></div>
  <div class="card opts"><div class="g">
    <fieldset>Is the host playing too?${seg('plays',[[1,'Yes, I want points'],[0,'No, just hosting']],+form.plays)}</fieldset>
    <fieldset>Teams?${seg('teams',[[0,'No teams'],[1,'Yes, teams']],form.teams?1:0)}</fieldset>
    <fieldset>How long?${seg('full',[[0,`Quick, ${plan(false).tot} turns`],[1,`Big one, ${plan(true).tot} turns`]],+form.full)}</fieldset>
  </div><div class="g" id="me">${meBox()}</div>
  <div class="more"><div><strong>What's in the quiz?</strong><p>${esc(sum())}</p></div><button type="button" class="alt" data-a="cfg">Change what's in it</button></div></div>
  <div class="act"><p class="err" role="alert"></p><button class="cta">Make my quiz</button><button type="button" class="link" data-a="past">Past quizzes</button></div></form>`
  :`<form class="setup" id="jf" novalidate><div class="hero">${brand()}<p>Ask the host for the four-letter code.</p></div>
  <div class="card opts"><div class="g">
    <label>Code from the host's screen<input type="text" id="cd" class="cdi" maxlength="4" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" value="${esc(pre)}"></label>
    <fieldset>Whose questions do you want?${seg('grown',[[0,'Kids'],[1,'Grown-ups']],form.grown===null?-1:+form.grown)}</fieldset>
  </div><div class="g" id="me">${meBox()}</div></div>
  <div class="act"><p class="err" role="alert"></p><button class="cta">Join in</button><div class="row"><button type="button" class="link" data-a="watch">Just show it on this screen</button><button type="button" class="link" data-a="past">Past quizzes</button></div></div></form>`;
  if(!H)peek();
}

/* talk to the server */
async function pull(){
  if(!me||document.hidden)return;const n=++seq,who=me;
  try{const s=await rpc('qz_state',{p_code:me.code,p_token:me.token||null});
    if(n!==seq||who!==me)return;document.getElementById('net').hidden=true;
    /* a host who is taken out as a player carries on hosting; anybody else who is out goes back to the first screen */
    if(s&&me.host&&me.token&&!s.me){delete me.token;keep()}
    if(!s||(me.token&&!s.me)){const kicked=!!s;leave();const p=$('.err');if(p)p.textContent=kicked?"You're out of that quiz. You can join again.":'That quiz has finished.';return}
    S=s;at=Date.now()-(s.ms||0);show();if(more===null)probe();
  }catch{if(who===me)document.getElementById('net').hidden=false}
}
async function host(act,ids=[]){if(busy)return;busy=true;try{await rpc('qz_host',{p_host:me.host,p_act:act,p_q:S.q,p_ids:ids});sure=false;await pull()}catch{document.getElementById('net').hidden=false}finally{busy=false}}
async function answer(i){if(S.pick!=null)return;S.pick=i;beep(700,.08);live();const q=S.q;try{await rpc('qz_answer',{p_token:me.token,p_q:q,p_pick:i})}catch{if(S&&S.q===q)S.pick=null}pull()}

/* screens */
const mine=()=>S.players.find(p=>p.id===S.me);
const ICON=['❄️','🔥','⭐','🌊','🌲','🍓'];
/* a team's score is the average of its players, so uneven teams stay fair */
const teams=old=>[...Array(S.teams?S.tn.length:0).keys()].map(t=>{const m=S.players.filter(p=>p.team===t);return{t,m,s:m.length?Math.round(m.reduce((a,p)=>a+p.score-(old?p.delta:0),0)/m.length):0}}).filter(x=>x.m.length).sort((a,b)=>b.s-a.s||a.t-b.t);
const teamBar=old=>S.teams?teams(old).map(x=>`<div class="tm ${mine()?.team===x.t?'me':''}" style="--c:var(--t${x.t})"><b>${ICON[x.t]}</b><span>${esc(S.tn[x.t])}</span><strong>${x.s}</strong></div>`).join(''):'';
const chip=(p,x='')=>`<span class="p ${x}"><b>${av(p.avatar)}</b>${esc(p.name)}</span>`;
const side=()=>S.x.big&&mine()?.grown?S.x.big:S.x.kid;
function show(){
  const k=S.phase+S.q;
  if(k!==key){hush();const first=!key;key=k;win=new Set();sure=false;scrollTo(0,0);({lobby,q:question,reveal,end})[S.phase](first)}
  live();
}
function lobby(){
  rm=false;
  const url=location.origin+'/quiz/#'+me.code;let qr='';
  if(me.host||me.watch){try{const m=qrcode(0,'M');m.addData(url);m.make();qr=`<div class="qr">${m.createSvgTag({scalable:true,margin:0})}</div><p>Or point your camera at this</p>`}catch{}}
  app.innerHTML=me.host||me.watch?`<div class="lobby"><div class="a">${brand()}<h2>Go to ${esc(location.host)}/quiz and type</h2><div class="code">${esc(me.code)}</div></div>
  <div class="b">${qr}</div><div class="c"><div class="ppl" id="pp"></div></div>
  <div class="d">${me.host?'<button class="cta" data-a="next">Start the quiz</button><p id="mv" hidden>Tap a name to move them to the next team</p>':''}<div class="row">${me.host?'<button class="link" data-a="rm">Remove somebody</button>':''}${me.host&&more?'<button class="link" data-a="scrap" data-t="Scrap this quiz">Scrap this quiz</button>':'<button class="link" data-a="leave">Leave</button>'}</div></div></div>`
  :`<div class="mid">${brand(1)}<h2>You're in!</h2><p class="wait">Waiting for the host to start</p><div class="ppl" id="pp"></div><button class="link" data-a="leave">Leave</button></div>`;
}
const top=()=>{const m=mine();return `<div class="top"><span>${S.q+1} of ${S.total}</span><span>${m?`${m.score} points`:`Code ${esc(me.code)}`}</span><button class="link" data-a="menu">Menu</button></div>`};
/* leaving, starting again and scrapping need three newer functions in the database. The page asks once whether they are there
   (a "leave" for a seat that does not exist changes nothing) and only then shows the buttons that depend on them */
let more=null,probing=false;
const probe=()=>{if(probing||more===true)return;probing=true;
  rpc('qz_leave',{p_token:'00000000-0000-4000-8000-000000000000'}).then(()=>{more=true;if(me&&S){key='';show()}},e=>{more=e.api?false:null}).then(()=>{probing=false})};
/* the menu: sound for everyone, a way out for players, and the host's ways to start again, stop early, scrap it or take somebody out.
   Anything that cannot be undone needs two taps */
const opt=(a,t,why)=>`<button type="button" class="alt" data-a="${a}" data-t="${t}">${t}</button><p>${why}</p>`;
const menu=()=>`<div class="menu" id="mn" hidden><div class="back" data-a="menu"></div><div class="card sheet" role="dialog" aria-label="Menu">
  <button type="button" class="alt" data-a="mute">${mute?'Sound on':'Sound off'}</button>
  ${me.host?(more?opt('again','Start again','Everyone stays in, scores go back to zero and new questions are dealt.'):'')+(S.phase==='q'?'<button type="button" class="alt" data-a="rmq">Remove somebody</button><p>For a phone that has died, or somebody who has wandered off.</p>':'')+opt('endnow','End the quiz now','Shows the winners with the scores so far.')+(more?opt('scrap','Scrap this quiz','It disappears for everyone, with no winners.'):'')
  :me.token?(more?opt('quit','Leave the quiz','You come out of the quiz and your points go with you.'):''):opt('quit','Stop showing the quiz','This screen goes back to the start.')}
  <button type="button" class="cta" data-a="menu">Back to the quiz</button></div></div>`;
/* same players, scores back to zero, new questions, back to the waiting room. A result that is being saved finishes first */
async function restart(){if(busy||!me||!me.host)return;busy=true;
  try{if(saving)await saving.catch(()=>{});const full=me.full!=null?me.full:S.total!==plan(false).tot;
    await rpc('qz_again',{p_host:me.host,p_deck:deck(full)});await pull()}
  catch{document.getElementById('net').hidden=false}finally{busy=false}}
async function scrap(){if(busy||!me||!me.host)return;busy=true;
  try{await rpc('qz_scrap',{p_host:me.host});leave()}catch{document.getElementById('net').hidden=false}finally{busy=false}}
/* a player who leaves before the end comes off the leaderboard. After the end, leaving changes nothing for anybody else */
function quit(){const t=more&&me&&!me.host&&me.token&&S&&S.phase!=='end'?me.token:null;
  /* a host can only get here from the waiting room while the database has no way to scrap a quiz yet: end it instead */
  if(me&&me.host&&S&&S.phase==='lobby')rpc('qz_host',{p_host:me.host,p_act:'end',p_q:S.q}).catch(()=>{});
  leave();
  if(t)rpc('qz_leave',{p_token:t}).catch(()=>setTimeout(()=>rpc('qz_leave',{p_token:t}).catch(()=>{}),3000))}
/* music notes, drawn so they look the same everywhere */
const TUNEPIC=`<div class="notes" aria-hidden="true">${[0,1,0,1].map(i=>`<svg viewBox="0 0 24 24"><path d="${i?'M8 5l12-2.5v13a3.5 3.5 0 1 1-2-3.16V6.9l-8 1.7v9.9a3.5 3.5 0 1 1-2-3.16z':'M10 3h2c.5 3 5 4 5 9-1.5-2.5-3-3.5-5-4v10a4 4 0 1 1-2-3.46z'}"/></svg>`).join('')}</div>`;
/* guess who: a mystery figure and four clue cards that turn over one at a time */
const whoBox=x=>`<div class="whoq"><svg class="mys" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="34" r="22"/><path d="M10 100c0-24 17-38 40-38s40 14 40 38z"/><text x="50" y="46" text-anchor="middle" font-size="34" font-weight="700" font-family="Arial,Helvetica,sans-serif">?</text></svg><div class="clues">${x.who.map((c,i)=>`<div class="clue hid">Clue ${i+1}</div>`).join('')}</div></div>`;
const shown=()=>Math.max(1,Math.min(4,S.gone-1));
/* hum it: the host's screen shows one of three secret songs */
let hi=0;
const showSong=()=>{const e=$('#sg'),h=S&&S.x&&S.x.hum;if(e&&h&&h.length){const s=h[hi%h.length];e.textContent=s[0]+(s[1]?` (${s[1]})`:'')}};
function question(first){
  const x=S.x,s=side(),r=ROUND[kindOf(x)],tiles=s.o,can=!!S.me;hi=0;rm=false;
  const pic=x.who?whoBox(x):x.k==='film'?board(x):x.k==='spot'?pair(x,s):x.k==='card'?cards(x):x.k==='tune'?TUNEPIC:x.hum?(me.host?'<div class="secret"><small>Secret song. Only this screen shows it, so hum it or whisper it to your hummer!</small><div class="big" id="sg"></div></div>':TUNEPIC):'';
  /* the host's extra button sits with the picture it changes */
  const extra=!me.host?'':x.who?'<button class="alt" data-a="piece">Another clue</button>':x.k==='film'?'<button class="alt" data-a="piece">Take a piece away</button>':x.k==='tune'?'<button class="alt" data-a="tune">Play it again</button>':x.hum?'<button class="alt" data-a="song">Different song</button>':'';
  app.innerHTML=`<div class="play k-${x.k} ${x.who?'k-who':''} ${x.hum?'k-hum':''} ${can?'can':'tv'}">${top()}<div class="bar"><i></i></div>
  <div class="ask"><p class="rnd">${r[0]}: ${r[1][0].toLowerCase()+r[1].slice(1)}</p><h2>${esc(s.q)}</h2>${pic}${x.big&&x.big.o&&!can?`<p><b>Grown-ups:</b> ${esc(x.big.q)}</p>`:''}<div class="row">${extra}${canSay?'<button class="alt" data-a="say">Read it to me</button>':''}<div class="note" id="nt" role="status"></div></div></div>
  ${tiles?`<div class="ans">${tiles.map((o,i)=>`<button data-a="pick" data-i="${i}" ${can?'':'disabled'}>${SHAPE[i]}<span>${esc(o)}</span></button>`).join('')}</div>`:x.k==='card'&&can?`<div class="bet"><div class="seg three">${[200,500,1000].map((n,i)=>`<button data-a="stake" data-v="${i}" aria-pressed="${form.stake===i}">Bet ${n}</button>`).join('')}</div><div class="ans">${['Higher','Lower'].map((o,i)=>`<button data-a="pick" data-side="${i}" data-i="${i+2*form.stake}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i?'M12 22L2 11h6V2h8v9h6z':'M12 2l10 11h-6v9H8v-9H2z'}"/></svg><span>${o}</span></button>`).join('')}</div></div>`:'<div></div>'}
  <div class="ctl ${me.host?'hostc':''}"><div class="ppl" id="pp"></div>${me.host?'<button class="go" data-a="reveal"></button>':''}</div>${menu()}</div>`;
  showSong();
  if(x.k==='tune'){if(!first&&me.host)play(x.t)}
  else if(!first){tune([523,659,784]);if(me.host&&!mute)setTimeout(()=>say(x.who?`${s.q} ${x.who[0]}`:s.q),450)}
}
function reveal(first){
  const x=S.x,m=mine(),s=side();
  const box=(t,l)=>`<div class="right">${l?`<small>${l}</small>`:''}<div class="big">${esc(t)}</div></div>`;
  const won=S.players.filter(p=>p.delta>0).map(p=>p.name);
  const body=x.k==='spot'?pair(x,s,1):x.k==='card'?cards(x)+box(s.ok?'Lower!':'Higher!'):x.k==='dare'?box(won.length?won.join(' and '):'Nobody this time',x.hum?'First to name that song':'The winner is'):x.who?box(x.kid.o[x.kid.ok],'It was')+`<div class="clues sm">${x.who.map(c=>`<div class="clue">${esc(c)}</div>`).join('')}</div>`:x.big?`<div class="row">${box(x.kid.o[x.kid.ok],esc(x.kid.q))}${box(x.big.o[x.big.ok],esc(x.big.q))}</div>`:box(x.kid.o[x.kid.ok]+(x.yr?`, ${x.yr}`:''),'The answer is');
  const note=!m?'':m.delta<0?`You lost ${-m.delta} points`:m.delta?`+${m.delta} points${x.k!=='dare'&&x.k!=='card'&&m.streak>1?`, ${m.streak} in a row`:''}`:x.k==='dare'?'':S.pick==null?'No answer that time':'Not this time';
  app.innerHTML=`<div class="play rev">${top()}<div class="ask">${body}${x.k==='film'&&!x.who?board(x,1):''}<div class="note">${note}</div></div><div class="tbl"><div class="tms" id="tb"></div><ol class="lead" id="ld"></ol></div>${me.host?`<div class="ctl hostc"><button class="go" data-a="next">${S.q+1<S.total?'Next question':'Show the winners'}</button></div>`:''}${menu()}</div>`;
  ladder(!first);
  if(!first){if(!m||m.delta>0){tune([523,659,784,1047]);confetti(50)}else beep(180,.35)}
}
/* leaderboard: starts in the old order, then slides to the new one */
function ladder(move){
  const ol=$('#ld'),tb=$('#tb');if(tb)tb.innerHTML=teamBar(move&&!calm);
  const row=(p,i,old)=>`<li data-p="${p.id}" class="${p.id===S.me?'me':''}"><span>${i+1}</span><b>${av(p.avatar)}</b><span>${esc(p.name)}${S.teams?' '+ICON[p.team]:''}</span><span class="plus ${p.delta<0?'neg':''}">${p.delta>0?'+':''}${p.delta||''}</span><span class="pt">${old?p.score-p.delta:p.score}</span></li>`;
  if(!move||calm){ol.innerHTML=S.players.map((p,i)=>row(p,i)).join('');return}
  ol.innerHTML=[...S.players].sort((a,b)=>(b.score-b.delta)-(a.score-a.delta)||a.id-b.id).map((p,i)=>row(p,i,1)).join('');const k=key;
  setTimeout(()=>{if(key!==k||!ol.isConnected)return;const was={};[...ol.children].forEach(l=>was[l.dataset.p]=l.offsetTop);if(tb)tb.innerHTML=teamBar();ol.innerHTML=S.players.map((p,i)=>row(p,i)).join('');[...ol.children].forEach(l=>l.animate([{transform:`translateY(${(was[l.dataset.p]??l.offsetTop)-l.offsetTop}px)`},{transform:'none'}],{duration:700,easing:'cubic-bezier(.3,1.2,.5,1)'}));beep(880,.1)},1300);
}
function end(first){
  const T=S.teams?teams():0,tie=a=>a[1]&&(a[0].s??a[0].score)===(a[1].s??a[1].score),r=T?T.map(x=>({name:S.tn[x.t],avatar:ICON[x.t],score:x.s})):S.players;
  app.innerHTML=`<div class="fin"><div class="win"><h1>${r[0]?tie(r)?"It's a draw!":`${esc(r[0].name)} ${T?'win':'wins'}!`:'All done!'}</h1>${S.q>=0&&S.q+1<S.total?`<p class="early">Stopped at turn ${S.q+1} of ${S.total}</p>`:''}<div class="pod">${[1,0,2].filter(i=>r[i]).map(i=>`<div style="height:${[100,78,60][i]}%;animation-delay:${[1.4,.7,0][i]}s"><span class="pa">${av(r[i].avatar)}</span>${esc(r[i].name)}<br>${r[i].score}</div>`).join('')}</div></div><div class="tbl"><ol class="lead" id="ld"></ol>${me.host?'<div class="keep" id="kp"></div>'+(more?'<button class="cta" data-a="again">Play again, same players</button><button class="link" data-a="leave">Make another quiz</button>':'<button class="cta" data-a="leave">Make another quiz</button>'):me.token?(more?'<p class="hint">Another round? Stay on this screen and the host can start again.</p>':'')+'<button class="link" data-a="leave">Leave</button>':'<button class="link" data-a="leave">Stop showing the quiz</button>'}</div></div>`;
  ladder(false);record();$$('.plus').forEach(e=>e.textContent='');confetti(first?40:160);if(!first)tune([523,659,784,1047,1319]);
}
/* small updates that must not rebuild the screen */
function live(){
  if(!S)return;const pp=$('#pp'),x=S.x;
  if(pp){const dare=S.phase==='q'&&x.k==='dare',tap=me.host&&(S.phase==='lobby'||dare||rm);
    const one=p=>tap&&!(rm&&p.id===S.me)?`<button class="p" data-a="${rm?'kick':dare?'win':S.teams?'move':'none'}" data-p="${p.id}" ${dare&&!rm?`aria-pressed="${win.has(p.id)}"`:''}><b>${av(p.avatar)}</b>${esc(p.name)}</button>`:chip(p,p.in?'in':'');
    const h=S.phase==='lobby'&&S.teams?`<div class="cols">${S.tn.map((n,t)=>`<div style="--c:var(--t${t})"><strong>${ICON[t]} ${esc(n)}</strong>${S.players.filter(p=>p.team===t).map(one).join('')||'<span>Nobody yet</span>'}</div>`).join('')||'<p style="background:none">Waiting for teams to join</p>'}</div>`:S.players.map(one).join('')||'<span class="p">Nobody yet</span>';
    if(pp._h!==h){pp._h=h;pp.innerHTML=h;pp.querySelectorAll('.p').forEach(e=>e.style.animation=S.phase==='q'?'none':'')}
    pp.classList.toggle('wide',S.phase==='lobby'&&!!S.teams)}
  const mv=$('#mv');if(mv)mv.hidden=!(S.teams&&S.tn.length>1);
  if(S.phase!=='q')return;
  $$('[data-a=stake]').forEach(b=>b.disabled=S.pick!=null);
  if(x.who){const n=shown();$$('.clue').forEach((e,i)=>{if(i<n&&e.classList.contains('hid')){e.classList.remove('hid');e.textContent=x.who[i]}})}
  else if(x.k==='film')x.order.slice(0,S.gone).forEach(n=>$(`[data-n="${n}"]`)?.classList.add('off'));
  /* in the cards round the bet is part of the pick, so a page that was refreshed still shows which way the player went and how much */
  if(S.pick!=null){if(x.k==='card')$$('[data-a=stake]').forEach(z=>z.setAttribute('aria-pressed',+z.dataset.v===S.pick>>1));
    $$('[data-a=pick]').forEach(b=>{const hit=b.dataset.side!=null?+b.dataset.side===S.pick%2:+b.dataset.i===S.pick;b.disabled=true;b.classList.toggle('pick',hit);b.classList.toggle('dim',!hit)})}
  else if(S.me)$$('[data-a=pick]').forEach(b=>{b.disabled=false;b.classList.remove('pick','dim')});
  const n=$('#nt');if(n)n.textContent=S.pick==null?'':x.k==='card'?`${[200,500,1000][S.pick>>1]} on ${S.pick%2?'lower':'higher'}!`:'Locked in!';
  const go=$('.go'),left=S.players.filter(p=>!p.in);
  if(go){if(rm){go.textContent='Tap a name twice to remove them. Tap here when done';go.className='go wait'}
    else if(x.k==='dare'){go.textContent=win.size?'Give 500 points':x.hum?'Tap whoever got it':'Tap the winners';go.className='go '+(win.size?'hot':'wait')}
    else{const all=S.players.length&&!left.length;go.className='go '+(all?'hot':'wait');go.textContent=all?'Everyone is in. Reveal the answer!':sure?`Sure? ${left.length} still thinking`:`Reveal the answer (${S.players.length-left.length} of ${S.players.length} in)`}}
  const pc=$('[data-a=piece]');if(pc)pc.disabled=x.who?S.gone>=5:S.gone>=12;
  bar();
}
const bar=()=>{const b=$('.bar i');if(!b||S?.phase!=='q')return;const x=S.x,t=(Date.now()-at)/1000;b.style.transform=`scaleX(${x.k==='dare'||x.k==='card'?1:x.who?1-(shown()-1)/4:x.k==='film'?1-S.gone/12:Math.max(0,1-t/(mine()?.grown&&x.k!=='tune'?25:45))})`};

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');wake();if(!b||b.disabled)return;const a=b.dataset.a,v=b.dataset.v;
  const press=()=>b.parentElement.querySelectorAll('button').forEach(z=>z.setAttribute('aria-pressed',z===b));
  /* true on the second tap; the first one only asks */
  const twice=()=>{if(b.dataset.sure)return true;b.dataset.sure=1;b.textContent='Sure? Tap again';setTimeout(()=>{if(b.isConnected&&b.dataset.sure){delete b.dataset.sure;b.textContent=b.dataset.t}},4000);return false};
  if(a==='past'){grab();past()}
  if(a==='home'){pastSeq++;home();scrollTo(0,0)}
  if(a==='bkout'){setBook('');past()}
  if(a==='rec')record(true);
  if(a==='rekey'){setBook('');record(true)}
  if(a==='del'){if(b.dataset.sure){b.disabled=true;rpc('qz_forget',{p_book:book,p_id:+b.dataset.id}).then(()=>past()).catch(x=>{b.disabled=false;fail(x)})}
    else{b.dataset.sure=1;b.textContent='Tap again to take it out for good';setTimeout(()=>{if(b.isConnected&&!b.disabled){delete b.dataset.sure;b.textContent='Take this one out'}},4000)}}
  if(a==='cfg'){grab();choices();scrollTo(0,0)}
  if(a==='cfgdone'){home();scrollTo(0,0)}
  if(a==='cfgall'){cfg=CFG0();keepCfg();choices();beep(660,.06)}
  if(a==='any'){cfg.when=[];keepCfg();cfgLive();beep(660,.06)}
  if(a==='mode'){cfg.mode=cfg.mode==='band'?'decade':'band';cfg.when=[];keepCfg();choices()}
  /* the last topic, round, kind of music or kind of person cannot be switched off: the button shakes and says why */
  if(a==='tog'){const k=b.dataset.k,L=cfg[k],i=L.indexOf(v),w=$('#why');
    if(i<0)L.push(v);else if(L.length>1||k==='when')L.splice(i,1);
    else{try{b.animate([{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'none'}],{duration:240})}catch{}w.textContent='Keep at least one of those switched on.';beep(180,.2);return}
    w.textContent='';keepCfg();b.setAttribute('aria-pressed',i<0);cfgLive();beep(i<0?660:440,.06)}
  if(a==='av'){form.av=v;press()}
  if(a==='grown'){form.grown=v==='1';press()}
  if(a==='full'){form.full=v==='1';press()}
  if(a==='teams'){form.teams=+v;press();redo()}
  if(a==='more'){grab();form.names.push('');redo();[...$$('.nm')].pop()?.focus()}
  if(a==='jt'){$('#tm').value=v;b.parentElement.querySelectorAll('.p').forEach(z=>z.setAttribute('aria-pressed',z===b))}
  if(a==='stake'){form.stake=+v;press();$$('[data-side]').forEach(z=>z.dataset.i=+z.dataset.side+2*form.stake);beep(500+v*150)}
  if(a==='move')host('team',[+b.dataset.p]);
  if(a==='rm'){rm=!rm;b.textContent=rm?'Done removing':'Remove somebody';$('#pp')._h='';live()}
  if(a==='plays'){form.plays=v==='1';press();redo()}
  if(a==='watch'){const c=$('#cd').value.trim().toUpperCase();rpc('qz_state',{p_code:c}).then(s=>{if(!s)throw new Error('no_game');me={code:c,watch:1};keep();key='';pull()}).catch(fail)}
  if(a==='leave')quit();
  if(a==='menu'){const m=$('#mn');if(m)m.hidden=!m.hidden;probe()}
  if(a==='again'&&(!b.dataset.t||twice()))restart();
  if(a==='endnow'&&twice())host('end');
  if(a==='scrap'&&twice())scrap();
  if(a==='quit'&&twice())quit();
  if(a==='rmq'){rm=true;$('#mn').hidden=true;const p=$('#pp');if(p)p._h='';live()}
  if(a==='mute'){mute=!mute;b.textContent=mute?'Sound on':'Sound off';try{speechSynthesis.cancel()}catch{}}
  if(a==='say'){const s=side(),x=S.x;say(x.who?`${s.q} ${x.who.slice(0,shown()).join('. ')}. Is it ${s.o.join(', or ')}?`:s.q+(s.o?'. '+s.o.join('. Or, '):''))}
  if(a==='pick')answer(+b.dataset.i);
  if(a==='next')host('next');
  if(a==='piece'){beep(500);const w=S.x.who;if(w&&!mute&&w[shown()])say(w[shown()]);host('piece')}
  if(a==='song'){hi++;showSong();beep(600)}
  if(a==='tune')play(S.x.t);
  if(a==='kick'){if(b.dataset.sure)host('kick',[+b.dataset.p]);else{b.dataset.sure=1;b.lastChild.textContent='Tap again to remove'}}
  if(a==='win'){const p=+b.dataset.p;win.has(p)?win.delete(p):win.add(p);beep(660);live()}
  if(a==='reveal'){const all=S.players.every(p=>p.in);
    if(rm){rm=false;const p=$('#pp');if(p)p._h='';live()}
    else if(S.x.k==='dare'){if(win.size)host('reveal',[...win])}
    else if(all||sure)host('reveal');else{sure=true;live();setTimeout(()=>{sure=false;if(S?.phase==='q')live()},4000)}}
});
document.addEventListener('submit',async e=>{e.preventDefault();wake();
  if(e.target.id==='bf'||e.target.id==='kf'){const w=$('#bk').value.trim();if(!wordOK(w))return fail({message:'short_word'});setBook(w);return e.target.id==='bf'?past():record(true)}
  if(busy)return;grab();const team=H?form.teams:look?.teams,ns=(team?form.names:form.names.slice(0,1)).map(n=>n.trim()).filter(Boolean),nm=ns.length>1?ns.slice(0,-1).join(', ')+' & '+ns[ns.length-1]:ns[0]||'';
  if(!nm&&(!H||form.plays))return fail({message:'no_name'});
  if(!H&&form.grown===null){$('.err').textContent="Pick kids' or grown-ups' questions.";return}
  if(team&&(!H||form.plays)&&!form.team.trim())return fail({message:'no_team'});
  busy=true;try{
    if(H){const r=await rpc('qz_create',{p_deck:deck(form.full),p_name:nm,p_avatar:form.av,p_plays:form.plays,p_teams:form.teams,p_team:form.team});me={code:r.code,host:r.host,token:r.token,full:form.full}}
    else{const c=$('#cd').value.trim().toUpperCase();me={code:c,token:await rpc('qz_join',{p_code:c,p_name:nm,p_avatar:form.av,p_grown:form.grown,p_team:form.team})}}
    keep();key='';document.activeElement?.blur();await pull();tune([659,880]);
  }catch(x){if(x.message==='no_team'){lk='';peek()}fail(x)}finally{busy=false}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(me)awake();pull()}});
document.addEventListener('input',e=>{if(e.target.id==='cd')peek()});
addEventListener('hashchange',()=>{if(!me)home()});
/* a page brought back by the Back button carries on from where the game is now */
addEventListener('pageshow',e=>{if(e.persisted)pull()});
try{me=JSON.parse(localStorage[SAVE]||'null')}catch{}
/* a new invite code beats an old saved seat */
const inv=(location.hash.match(/^#([a-z]{4})$/i)||[])[1];if(inv&&me&&!H&&me.code!==inv.toUpperCase()){me=null;keep()}
home();if(me)pull();probe();
setInterval(pull,1000);
/* keep the list of teams on the join page up to date */
setInterval(async()=>{if(me||H||!look?.teams||document.hidden||!$('#tl'))return;const c=lk;try{const s=await rpc('qz_state',{p_code:c});if(s&&lk===c&&$('#tl')&&s.tn.join('|')!==look.tn.join('|')){look=s;chips()}}catch{}},2000);
setInterval(bar,500);
})();
