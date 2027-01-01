{
const $=s=>document.querySelector(s),v=$('#v'),qi=$('#q');
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const I={l:'<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',r:'<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',h:'<svg viewBox="0 0 24 24"><path d="M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.200C20 15 12 20 12 20z"/></svg>',k:'<svg viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>'};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem('mtgl2-'+k))??d}catch{return d}};
const save=(k,x)=>{try{localStorage.setItem('mtgl2-'+k,JSON.stringify(x))}catch{}};
const PREVIEW=window.MTGL_PREVIEW; // sid -> "pack:index" when card images cannot be loaded from Scryfall

// ---------- state ----------
// seen, fav: card key -> time. pick: card key -> Scryfall id of the chosen printing. ctx: the running lesson.
let seen=load('seen',{}),fav=load('fav',{}),pick=load('print',{}),fmt=load('fmt',[]),rec=load('recent',[]);
let ctx=load('ctx',null);if(ctx)ctx.q=load('queue','').split(' ').filter(Boolean);
const map=()=>Object.create(null); // no inherited names, so an address like #card-constructor finds nothing
let V={},C=[],by=map(),AS=[],M=null,KW=[];
// words: seen and saved keywords and slang (id -> time), wctx: the running word lesson, trail: where to go back to between words and cards
let wseen=load('wseen',{}),wfav=load('wfav',{}),wctx=load('wctx',null),trail=[];
let W={k:[],s:[],cards:{}},WI=map(),WC=null;
let col=[],typ='',srt='pop',rar='',onlyNew=false,timer,tx=null;
const saveQ=()=>{save('queue',ctx.q.join(' '));saveP()},saveP=()=>save('ctx',{cat:ctx.cat,rnd:ctx.rnd,p:ctx.p});
const FM=['commander','modern','standard','pauper','pioneer','legacy','vintage'],cap=s=>s[0].toUpperCase()+s.slice(1);
const ROLE=['Ramp','Card draw','Removal','Board wipe','Counterspell','Tutor','Protection','Recursion','Nonbasic land cycle'];
const TYPES=['Creature','Instant','Sorcery','Artifact','Enchantment','Planeswalker','Land','Battle'];
const RAR={c:'common',u:'uncommon',r:'rare',m:'mythic',s:'special',b:'bonus'};
const KIND=['Regular','Borderless','Special','Old frame'];
const N=x=>x.toLocaleString('en');

// ---------- data ----------
const json=(p,o)=>fetch(p,o).then(r=>{if(!r.ok)throw Object.assign(new Error(p),{status:r.status});return r.json()});
// a file of an older data version is gone after the daily update: reload once to pick up the new one
const data=p=>json(`data/${V.v}/${p}.json`).catch(async x=>{if(x.status===404&&!PREVIEW){const n=await json('data/version.json',{cache:'no-cache'}).catch(()=>V);if(n.v!==V.v)location.reload()}throw x});
const memo=f=>{const m=map();return k=>m[k]??=f(k).catch(x=>{delete m[k];throw x})};
const shard=memo(n=>data('d'+n)),year=memo(y=>data('y'+y));
const detail=k=>shard(parseInt(k.slice(0,4),16)%V.shards).then(s=>s[k]||{p:[],r:[]});
const SR=map(); // set code -> rows [card key, number, rarity, sid]
const openSet=async code=>{if(SR[code])return;const s=AS.find(x=>x[0]===code);if(!s)return;const r=(await year(s[2].slice(0,4)))[code].filter(r=>by[r[0]]);r.by=Object.fromEntries(r.map(x=>[x[0],x]));SR[code]=r};

let DK=[],DI=map();const DL=map(); // DK rows: [id, name, date, type, commander, web page]; DL: id -> {c,m,s} lists of [card key, count]
const openDeck=async id=>{if(DL[id]||DI[id]==null)return;DL[id]=(await data('l'+DI[id]%V.deckfiles))[id]};
const kwOf=id=>id?.startsWith('w-')?'k-'+id.slice(2):'',openKw=async()=>{WC??=await data('kwcards')};
const deckOf=id=>id?.startsWith('deck-')?id.slice(5):'',deckRow=id=>DK[DI[id]];
const deckCards=id=>[...new Set(['c','m','s'].flatMap(z=>(DL[id]?.[z]||[]).map(x=>x[0])))].map(k=>by[k]).filter(Boolean);
// order of a deck list: commander, then by card type, then side board
const DG=['Planeswalker','Creature','Instant','Sorcery','Artifact','Enchantment','Battle','Land'];
const deckGroups=id=>{const L=DL[id]||{},g=[],row=([k,n])=>({c:by[k],n}),f=l=>(l||[]).map(row).filter(x=>x.c).sort((a,b)=>a.c.i2-b.c.i2),t=c=>{const y=c.f[0][2];return /Land/.test(y)?'Land':/Creature/.test(y)?'Creature':DG.find(d=>y.includes(d))||'Other'};
if(L.c)g.push(['Commander',f(L.c)]);const m=f(L.m);[...DG,'Other'].forEach(d=>{const l=m.filter(x=>t(x.c)===d);if(l.length)g.push([d==='Other'?d:d==='Sorcery'?'Sorceries':d+'s',l])});if(L.s)g.push(['Sideboard',f(L.s)]);return g};

// ---------- categories ----------
const reg=c=>!(c.fl&1),role=i=>c=>c.ro>>i&1,inF=(c,f)=>c.l>>FM.indexOf(f)&1;
const top=(f,n)=>{let s;return c=>(s??=new Set(C.filter(c=>reg(c)&&c.r&&inF(c,f)&&!/^Basic/.test(c.f[0][2])).slice(0,n))).has(c)};
const G=[['Everything',[['all','All cards',()=>true],['new','Not seen yet',c=>!seen[c.k]],['seen','Already seen',c=>seen[c.k]]]],
['Commander',[['gc','Game changers',c=>c.gc],['s-edh','Commander staples',top('commander',300),'The 300 most played cards'],['cmdr','Commanders',c=>c.fl&4],['combo','Combo pieces',c=>c.nc>0]]],
['Role in the deck',[['ramp','Ramp',role(0)],['draw','Card draw',role(1)],['removal','Removal',role(2)],['wipes','Board wipes',role(3)],['counter','Counterspells',role(4)],['tutor','Tutors',role(5)],['protect','Protection',role(6)],['recur','Recursion',role(7)],['lands','Dual, fetch and triome lands',role(8)]]],
['By format',[['s-mod','Popular in Modern',top('modern',200)],['s-std','Popular in Standard',top('standard',200)],['s-pau','Popular in Pauper',top('pauper',200)],['banned','Banned cards',c=>fmt.length?fmt.some(f=>c.b>>FM.indexOf(f)&1):c.b,'In at least one format'],['reserved','Reserved List',c=>c.fl&2]]],
['Keywords',[]]];
const cats=Object.assign(map(),Object.fromEntries(G.flatMap(g=>g[1]).map(c=>[c[0],c])));cats.fav=['fav','My collection',c=>fav[c.k]];cats.find=['find','Search',()=>true];
const setOf=id=>id?.startsWith('set-')?id.slice(4):'';
const cname=id=>{const k=setOf(id),d=deckOf(id),w=kwOf(id);if(w)return WI[w]?.n||'Keyword';if(d)return deckRow(d)?.[1]||'Deck';return k?AS.find(s=>s[0]===k)?.[1]||k:cats[id]?.[1]||'All cards'};
const okF=c=>!fmt.length||fmt.some(f=>inF(c,f));
const list=id=>{const k=setOf(id),dd=deckOf(id);if(kwOf(id))return(WC?.[kwOf(id)]||[]).map(i=>C[i]).filter(okF);if(dd)return[...new Set(deckGroups(dd).flatMap(g=>g[1].map(x=>x.c)))];if(k)return(SR[k]||[]).map(r=>by[r[0]]);if(id==='fav'||id==='seen'){const m=id==='fav'?fav:seen;return C.filter(c=>m[c.k]&&okF(c)).sort((a,b)=>m[b.k]-m[a.k])}
const t=(cats[id]||cats.all)[2],f=id==='banned'?reg:c=>reg(c)&&okF(c);return C.filter(c=>f(c)&&t(c))};
const narrow=(l,id)=>{const k=setOf(id);if(k&&rar)l=l.filter(c=>SR[k].by[c.k][2]===rar);if(col.length)l=l.filter(c=>col.some(x=>x===5?!c.ci:c.ci>>x&1));if(typ)l=l.filter(c=>c.f.some(f=>f[2].includes(typ)));
if(srt==='name')l=[...l].sort((a,b)=>a.n<b.n?-1:1);else if(srt==='rank'&&k)l=[...l].sort((a,b)=>a.i2-b.i2);return l};

// ---------- images ----------
const PK={},pack=k=>PK[k]??=json(`packs/p${k}.json`).then(a=>a.map(b=>URL.createObjectURL(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:'image/webp'})))).catch(()=>{delete PK[k];return[]});
const url=(sid,back,size='grid')=>`https://cards.scryfall.io/${size}/${back?'back':'front'}/${sid[0]}/${sid[1]}/${sid}.webp`;
const eye=PREVIEW&&new IntersectionObserver(L=>L.forEach(x=>{if(!x.isIntersecting)return;eye.unobserve(x.target);const[k,j]=x.target.dataset.p.split(':');pack(k).then(a=>{if(a[j]){x.target.src=a[j];x.target.hidden=false}})}),{rootMargin:'300px'});
if(PREVIEW)new MutationObserver(()=>document.querySelectorAll('img[data-new]').forEach(i=>{i.removeAttribute('data-new');eye.observe(i.parentNode?i:i)})).observe(document.body,{childList:true,subtree:true});
// the name sits under the picture, so a card stays readable while its image loads or when it is missing
const im=(sid,name,o={})=>{let i;if(PREVIEW){const p=PREVIEW[sid+(o.back?'b':'')];i=p?`<img data-p="${p}" data-new alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==">`:''}else i=`<img src="${url(sid,o.back,o.size)}" crossorigin="anonymous" decoding="async" ${o.now?'':'loading="lazy"'} alt="">`;
return `<span class="ci" ${o.id?`id="${o.id}"`:''} ${o.label?`role="img" aria-label="${e(name)}"`:''}><span aria-hidden="true">${e(name)}</span>${i}</span>`};
addEventListener('error',x=>{if(x.target.tagName==='IMG')x.target.hidden=true},true);
const sidOf=(c,cat)=>{const k=setOf(cat);return pick[c.k]||(k&&SR[k]?.by[c.k]?.[3])||c.i};

// ---------- small parts ----------
const eur=x=>x==null?'':'€'+x.toFixed(2),usd=x=>x==null?'':'$'+x.toFixed(2);
const when=d=>new Date(d+'T00:00').toLocaleDateString('en',{day:'numeric',month:'short',year:'numeric'});
const mana=s=>e(s).replace(/\{([^}]+)\}/g,(_,x)=>`<span class="m m${/^[WUBRG]$/.test(x)?x:''}">${x}</span>`);
const chips=()=>`<div class="row chips" role="group" aria-label="Formats">${FM.map(f=>`<button data-f="${f}" aria-pressed="${fmt.includes(f)}">${cap(f)}</button>`).join('')}</div>`;
const thumb=(c,cat)=>`<button class="th" data-card="${c.k}" aria-label="${e(c.n)}${seen[c.k]?', seen':''}${fav[c.k]?', favorite':''}">${im(sidOf(c,cat),c.n)}${seen[c.k]?`<i class="s">${I.k}</i>`:''}${fav[c.k]?`<i class="f">${I.h}</i>`:''}</button>`;
const plain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[–—−]/g,'-').replace(/æ/g,'ae').trim();
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const go=h=>{if(location.hash==='#'+h)route();else location.hash=h};
const day=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
// long lists grow while scrolling; the number shown is remembered per page so "back" lands in the same place
const shown={};
const fill=(box,l,f,key,root=null)=>{let n=0;const end=document.createElement('div');end.className='more';box.after(end);
const add=t=>{box.insertAdjacentHTML('beforeend',l.slice(n,t).map(f).join(''));n=Math.min(t,l.length);if(key)shown[key]=n};
add(Math.max(90,key&&shown[key]||0));const o=new IntersectionObserver(x=>{if(!x[0].isIntersecting)return;if(!box.isConnected||n>=l.length)return o.disconnect();add(n+90);o.unobserve(end);o.observe(end)},{root,rootMargin:'1200px'});o.observe(end)};
const start=(cat,rnd,first,l)=>{fresh=true;trail=[];const k=setOf(cat);if(k){rec=[k,...rec.filter(x=>x!==k)].slice(0,4);save('recent',rec)}let q=(l||list(cat)).map(c=>c.k);if(!q.length)return;if(rnd){q=shuf(q);if(first)q=[first,...q.filter(x=>x!==first)]}
ctx={cat,rnd:!!rnd,q,p:first?Math.max(0,q.indexOf(first)):0};saveQ();go('card-'+q[ctx.p])};

// ---------- deck types ----------
// TY: groups [name, note, types [id, name, text, card numbers]]; what fits comes from content/decktypes.json, the order from popularity
let TY=[],TI=map();const typeOf=id=>id?.startsWith('type-')?TI[id.slice(5)]:null,HOME_TYPES=['tokens','counters','aristocrats','landfall'];
const addTypes=x=>{TY=x;TY.forEach(g=>g[2].forEach(t=>{t[3]=new Set(t[3]);TI[t[0]]=t;cats['type-'+t[0]]=['type-'+t[0],t[1],c=>t[3].has(c.i2)]}))};
const typeHead=id=>{const t=typeOf(id);return t?`<p style="margin-top:10px">${t[2]?e(t[2])+' ':''}</p><p style="margin-top:6px"><small>${TYPENOTE}</small></p><button data-go="types" style="margin-top:10px">All deck types</button>`:''};
const TYPENOTE='Our own selection: rules decide which cards fit, and how often a card is played in all Commander decks decides the order. These are not play counts from decks of this type.';
const tile=(used,[id,n,,sub])=>{const l=list(id),s=id==='seen'?0:l.reduce((a,c)=>a+!!seen[c.k],0),r=l.find(c=>!used.has(c.k))||l[0];if(r)used.add(r.k);return `<button class="cat" data-go="cat-${id}">${r?im(sidOf(r),r.n,{size:'grid'}):'<span></span>'}<span><b>${n}</b><small>${sub?sub+'<br>':''}${id==='new'?N(l.length)+' cards left':id==='seen'?N(l.length)+' cards':`${N(s)} of ${N(l.length)} seen`}</small>${id==='seen'||id==='new'?'':`<span class="bar"><i style="width:${l.length?s/l.length*100:0}%"></i></span>`}</span></button>`};
function types(){const used=new Set();v.innerHTML=`<section class="w"><h1>Commander deck types</h1><p style="margin-top:8px">Most Commander decks follow a plan. Pick one to learn the staples for it.</p><p style="margin-top:6px"><small>${TYPENOTE}</small></p></section>${TY.map(([g,note,l])=>`<section class="w" style="padding-top:0"><h2>${e(g)}</h2>${note?`<p style="margin-top:6px"><small>${e(note)}</small></p>`:''}<div class="cats">${l.map(t=>tile(used,cats['type-'+t[0]])).join('')}</div></section>`).join('')}`}

// ---------- learn (home) ----------
function home(){const pop=C.filter(c=>reg(c)&&c.r).slice(0,2000),d=new Date(),dn=(d.getFullYear()*372+d.getMonth()*31+d.getDate())*37,t=pop[dn%pop.length],f=[pop[(dn+611)%pop.length],pop[(dn+1327)%pop.length],t],used=new Set();
const cont=ctx&&by[ctx.q[ctx.p]];
const tip=/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone&&!PREVIEW&&!load('tip',0);
v.innerHTML=`<div class="mat"><div class="w hero"><div><h1>Learn Magic, one card at a time</h1><p>Card of the day: ${e(t.n)}. Pick a category below, or dive into a random card.</p><div class="row"><button class="main" id="rand">Random card</button>${cont?`<button id="cont">Continue: ${e(cname(ctx.cat))}, ${N(ctx.p+1)} of ${N(ctx.q.length)}</button>`:''}</div></div><div class="fan">${f.map(c=>`<button data-day="${c.k}" aria-label="${e(c.n)}">${im(sidOf(c),c.n,{now:1})}</button>`).join('')}</div></div></div>
${tip?'<section class="w" style="padding-bottom:0"><div class="tip"><span>Keep this as an app: tap Share, then “Add to Home Screen”. Do this before you start learning, because the app on the Home Screen keeps its own progress.</span><button id="tipx">Got it</button></div></section>':''}
<section class="w"><h2>Formats</h2><p style="margin:6px 0 12px"><small>Pick one or more. Nothing picked means all formats.</small></p>${chips()}</section>
<section class="w" style="padding-top:0"><h2>Keywords and slang</h2><div class="cats">${Object.entries(WT).map(([t,[n,sub]])=>{const l=W[t],s=l.filter(w=>wseen[w.id]).length,c=by[W.cards[{k:'Serra Angel',s:'Lightning Bolt'}[t]]];return `<button class="cat" data-go="words-${t}">${c?im(sidOf(c),c.n):'<span></span>'}<span><b>${n}</b><small>${sub}<br>${N(s)} of ${N(l.length)} seen</small><span class="bar"><i style="width:${l.length?s/l.length*100:0}%"></i></span></span></button>`}).join('')}</div></section>
${G.map(([g,cs])=>`<section class="w" style="padding-top:0"><h2>${g}</h2>${g==='By format'?'<p style="margin-top:6px"><small>Popular means most played in Commander decks for now, among cards legal in that format.</small></p>':''}<div class="cats">${cs.map(c=>tile(used,c)).join('')}</div></section>${g==='Commander'&&TY.length?`<section class="w" style="padding-top:0"><h2>Commander deck types</h2><p style="margin-top:6px"><small>Staples for the plan of a deck, from tokens to dragons.</small></p><div class="cats">${HOME_TYPES.filter(i=>TI[i]).map(i=>tile(used,cats['type-'+i])).join('')}</div><button data-go="types" style="margin-top:14px">All ${TY.reduce((a,g)=>a+g[2].length,0)} deck types</button></section>`:''}`).join('')}
<section class="w" style="padding-top:0"><h2>Sets</h2><p style="margin:6px 0 12px">Learn a whole set, for example before a prerelease.</p><button data-go="sets">Browse ${N(AS.length)} sets</button></section>`;
if(tip)$('#tipx').onclick=()=>{save('tip',1);$('.tip').parentNode.remove()}}

// ---------- scrolling helpers ----------
const mq=matchMedia('(max-width:640px)');let lockY=null;
const lock=()=>{lockY=scrollY;document.body.style.cssText=`position:fixed;top:${-lockY}px;left:0;width:100%`};
const unlock=()=>{if(lockY==null)return;const y=lockY;lockY=null;document.body.style.cssText='';scrollTo(0,y)};
const shut=()=>{const d=$('#dl');if(d.open)d.close();unlock()};
$('#dl').addEventListener('close',unlock);
// bar hides while scrolling down and returns on the first scroll up
const autoHide=(bar,el)=>{const Y=()=>{const r=el===window?document.documentElement:el;return Math.max(0,Math.min(el===window?scrollY:el.scrollTop,r.scrollHeight-r.clientHeight))};let p=Y(),sum=0;const f=()=>{if(!bar.isConnected){el.removeEventListener('scroll',f);return}const y=Y(),d=y-p;p=y;if(!d)return;sum=Math.sign(d)===Math.sign(sum)?sum+d:d;const lim=bar.offsetParent?bar.parentElement.offsetTop+120:120;if(y<lim||sum<-24)bar.classList.remove('off');else if(sum>12){if(bar.contains(document.activeElement))document.activeElement.blur();bar.classList.add('off')}};el.addEventListener('scroll',f,{passive:true})};
// filters: inline on wide screens, a sheet from the bottom on phones
const sheet=(box,bar,btn)=>{const ff=box.querySelector('.ff'),sc=box.querySelector('.scrim'),set=o=>{ff.classList.toggle('open',o);sc.classList.toggle('open',o);btn.setAttribute('aria-expanded',o)},place=()=>{if(!ff.isConnected)return;mq.matches?box.append(sc,ff):bar.append(ff);set(false)};
btn.onclick=()=>{document.activeElement.blur();set(true);ff.querySelector('button').focus({preventScroll:true})};sc.onclick=()=>set(false);ff.querySelector('.fdone').onclick=()=>{set(false);btn.focus({preventScroll:true})};
box.onkeydown=ev=>{if(ev.key==='Escape'&&ff.classList.contains('open')){ev.preventDefault();ev.stopPropagation();set(false);btn.focus()}};place();mq.onchange=place};

// ---------- sets ----------
const GR={main:['Main sets',['expansion','core']],cmd:['Commander & decks',['commander','duel_deck','planechase','archenemy','premium_deck','arsenal','starter']],rep:['Masters & specials',['masters','draft_innovation','masterpiece','from_the_vault','spellbook','eternal','funny']],side:['Promos & extras',[]],dig:['Online only',['alchemy','treasure_chest']]};
const grp=s=>s[6]?'dig':Object.keys(GR).find(k=>GR[k][1].includes(s[4]))||'side';
let sg='main',sq='',yo=new Set(),pos={};
const prog=code=>M?M[code].reduce((a,i)=>a+!!seen[C[i].k],0):0;
const srow=s=>{const n=prog(s[0]);return `<button class="srow" data-go="cat-set-${e(s[0])}"><span class="code">${e(s[0])}</span><span><b>${e(s[1])}</b><small>${s[2]>day()?'Out ':''}${when(s[2])}</small>${n?`<span class="bar"><i style="width:${n/s[3]*100}%"></i></span>`:''}</span><small>${n?`${n} of ${s[3]} seen`:`${s[3]} ${s[3]===1?'card':'cards'}`}</small></button>`};
const block=(t,l)=>l.length?`<h2 style="margin:26px 0 6px">${t}</h2>${l.map(srow).join('')}`:'';
const findSets=t=>AS.filter(s=>plain(s[1]).includes(t)||s[0].toLowerCase()===t||s[2].startsWith(t)).sort((a,b)=>(b[0].toLowerCase()===t)-(a[0].toLowerCase()===t)||(grp(a)==='side')-(grp(b)==='side'));
function setList(){const t=plain(sq),o=$('#sl');
if(t){const l=findSets(t);o.innerHTML=l.length?`<p style="margin-top:14px"><small>${l.length} sets found, all types</small></p>${l.slice(0,60).map(srow).join('')}${l.length>60?'<p><small>Showing the first 60. Type more to narrow it down.</small></p>':''}`:'<p style="margin-top:14px">No set matches. Try a name, a set code or a year.</p>';return}
const l=AS.filter(s=>grp(s)===sg),d=day(),up=l.filter(s=>s[2]>d).reverse(),out=l.filter(s=>s[2]<=d),yrs=[...new Set(out.map(s=>s[2].slice(0,4)))];
o.innerHTML=block('Recently learned',rec.map(k=>AS.find(s=>s[0]===k)).filter(Boolean))+block('Upcoming',up)+block('Newest',out.slice(0,5))+`<h2 style="margin:26px 0 6px">By year</h2>`+yrs.map(y=>{const m=out.filter(s=>s[2].startsWith(y));return `<details class="yr" data-y="${y}" ${yo.has(y)?'open':''}><summary>${y}<small>${m.length} ${m.length===1?'set':'sets'}</small></summary>${m.map(srow).join('')}</details>`}).join('');
o.querySelectorAll('.yr').forEach(x=>x.ontoggle=()=>x.open?yo.add(x.dataset.y):yo.delete(x.dataset.y))}
function sets(){v.innerHTML=`<section class="w" id="sbox"><h1>Sets</h1><p style="margin:8px 0 4px"><small>${N(AS.length)} sets. Each card counts once per set, basic lands are left out.</small></p><div class="sbar"><div class="sline"><input class="sf" id="sq" type="search" placeholder="Set name, code or year" aria-label="Search sets" autocomplete="off" value="${e(sq)}"><button class="fbtn" id="sfb" aria-expanded="false">${GR[sg][0]}</button></div></div><div id="sl"></div><div class="scrim"></div><div class="ff chips" role="group" aria-label="Set type"><h2>Set type</h2>${Object.entries(GR).map(([k,g])=>`<button data-sg="${k}" aria-pressed="${k===sg}">${g[0]}</button>`).join('')}<button class="fdone main">Done</button></div></section>`;
const bar=$('.sbar');$('#sq').oninput=ev=>{sq=ev.target.value;setList();scrollTo(0,Math.min(scrollY,$('#sbox').offsetTop))};setList();sheet($('#sbox'),bar,$('#sfb'));autoHide(bar,window);
if(!M)data('members').then(m=>{M=m;if($('#sl')){const y=scrollY;setList();scrollTo(0,y)}}).catch(()=>{})}

// ---------- card grid of a category, a set, the collection or a search ----------
const COL=['White','Blue','Black','Red','Green','Colorless'];
function grid(id,base,head){const k=setOf(id),s=k&&AS.find(x=>x[0]===k),key=location.hash,name=cname(id),all=base||list(id);
const rel=k?AS.filter(x=>x!==s&&(x[5]===k||s[5]&&(x[0]===s[5]||x[5]===s[5]))):[];
v.innerHTML=`<section class="w" id="gbox">${k?'<button data-go="sets" style="margin-bottom:16px">All sets</button>':''}<h1>${e(name)}</h1>${head||''}<p style="margin:8px 0 4px"><small>${k?(s[2]>day()?'Out '+when(s[2])+'. Cards revealed so far: '+s[3]+'. ':'Released '+when(s[2])+'. '):''}<span id="gc"></span></small> <button id="rst" class="tl">Reset progress</button></p>
<div class="sbar"><div class="sline"><button class="main" id="ord">Learn in order</button><button id="shu">Shuffle</button><button class="fbtn" id="gfb" aria-expanded="false">Filter</button></div></div><div id="gr"></div><div class="scrim"></div>
<div class="ff"><h2>Filter and sort</h2>${k?`<span class="lab">Rarity</span><div class="row chips">${['c','u','r','m'].map(r=>`<button data-r="${r}" aria-pressed="${rar===r}">${cap(RAR[r])}</button>`).join('')}</div>`:`<span class="lab">Formats</span>${chips()}`}<span class="lab">Colors</span><div class="row chips sw">${COL.map((c,i)=>`<button data-col="${i}" aria-pressed="${col.includes(i)}" aria-label="${c}"><span class="m m${'WUBRG'[i]||''}" style="margin:0">${'WUBRGC'[i]}</span></button>`).join('')}</div><select id="gt" aria-label="Card type"><option value="">All types</option>${TYPES.map(t=>`<option ${t===typ?'selected':''}>${t}</option>`).join('')}</select><select id="gs" aria-label="Sort">${k?`<option value="pop">By number</option><option value="rank" ${srt==='rank'?'selected':''}>Most popular</option>`:`<option value="pop">${{fav:'Newest first',seen:'Newest first',find:'Best match'}[id]||'Most popular'}</option>`}<option value="name" ${srt==='name'?'selected':''}>By name</option></select><button id="onl" aria-pressed="${onlyNew}">Only unseen</button><button class="fdone main" id="gok">Show</button></div>
${rel.length?block('Belongs with',rel):''}${id==='fav'&&Object.keys(wfav).some(i=>WI[i])?`<h2 style="margin:26px 0 6px">Saved words</h2>${Object.keys(wfav).filter(i=>WI[i]).sort((a,b)=>wfav[b]-wfav[a]).map(i=>wrow(WI[i])).join('')}`:''}${id==='fav'?`<div class="box"><h3>Backup</h3><p>Your progress is stored on this device only. Copy it here to keep it safe or to move it to another device.</p><div class="row"><button id="bc">Copy backup</button><button id="br">Restore</button></div><textarea id="bt" hidden aria-label="Backup text" placeholder="Paste a backup here"></textarea><small id="bm" role="status"></small></div>`:''}</section>`;
let l=[],an;const draw=keep=>{if(!keep)delete shown[key];an=narrow(all.filter(c=>id!=='find'||okF(c)),id);l=onlyNew?an.filter(c=>!seen[c.k]):an;const sn=an.reduce((a,c)=>a+!!seen[c.k],0);
$('#gc').textContent=id==='seen'?`${N(an.length)} ${an.length===1?'card':'cards'}`:`${N(sn)} of ${N(an.length)} seen`;const on=(k?!!rar:!!fmt.length)+!!col.length+!!typ+(srt!=='pop')+onlyNew;
$('#gfb').textContent=on?`Filter (${on})`:'Filter';$('#gok').textContent=`Show ${N(l.length)}`;$('#ord').disabled=$('#shu').disabled=!l.length;$('#rst').hidden=!sn;$('#gr').innerHTML=l.length?'<div class="grid"></div>':`<p style="padding-top:16px">${id==='fav'&&!all.length?'No favorites here yet. Tap the heart on a card to save it.':'No cards match these filters.'}</p>`;if(l.length)fill($('#gr .grid'),l,c=>thumb(c,id),key)};
if(k&&srt==='pop'||!k&&srt==='rank')srt='pop';draw(true);sheet($('#gbox'),$('.sbar'),$('#gfb'));autoHide($('.sbar'),window);
const redo=()=>{$('.sbar').classList.remove('off');draw();scrollTo(0,Math.min(scrollY,$('#gbox').offsetTop))},press=(a,f)=>document.querySelectorAll(`#gbox [data-${a}]`).forEach(b=>b.setAttribute('aria-pressed',f(b.dataset[a])));
$('#ord').onclick=()=>start(id,false,null,l);$('#shu').onclick=()=>start(id,true,null,l);
$('#onl').onclick=()=>{onlyNew=!onlyNew;$('#onl').setAttribute('aria-pressed',onlyNew);redo()};
$('#gt').onchange=x=>{typ=x.target.value;redo()};$('#gs').onchange=x=>{srt=x.target.value;redo()};
let sure=false;$('#rst').onclick=()=>{if(!sure){sure=true;$('#rst').textContent=`Tap again to reset ${N(an.filter(c=>seen[c.k]).length)} cards`;return}an.forEach(c=>delete seen[c.k]);save('seen',seen);sure=false;if(id==='seen')return route();$('#rst').textContent='Reset progress';redo()};
v.onchip=(a,x)=>{if(a==='f'){if(id==='find'){press('f',f=>fmt.includes(f));redo()}else{const o=$('.ff').classList.contains('open');route();if(o)$('#gfb').click()}}else if(a==='r'){rar=rar===x?'':x;press('r',r=>r===rar);redo()}else{x=+x;col=col.includes(x)?col.filter(y=>y!==x):[...col,x];press('col',y=>col.includes(+y));redo()}};
v.onclickCard=i=>start(id,false,i,l);
if(id==='fav'){const m=t=>$('#bm').textContent=t,T=$('#bt');
$('#bc').onclick=async()=>{const s=JSON.stringify({app:'card-learner',seen,fav,print:pick,fmt,recent:rec,wseen,wfav});try{await navigator.clipboard.writeText(s);m('Copied. Paste it into a note, or into Restore on your other device.')}catch{T.hidden=false;T.value=s;T.select();m('Select the text and copy it.')}};
$('#br').onclick=()=>{if(T.hidden){T.hidden=false;T.focus();m('Paste your backup, then tap Restore again. It is added to what is already here.');return}
try{const b=JSON.parse(T.value);if(b.app!=='card-learner')throw 0;const ok=x=>Object.fromEntries(Object.entries(x||{}).filter(([k,t])=>/^[0-9a-f]{8}$/.test(k)&&(typeof t==='number'||/^[0-9a-f-]{36}$/.test(t))));seen={...ok(b.seen),...seen};fav={...ok(b.fav),...fav};pick={...ok(b.print),...pick};const okW=x=>Object.fromEntries(Object.entries(x||{}).filter(([k,t])=>/^[ks]-[a-z0-9-]{1,60}$/.test(k)&&typeof t==='number'));wseen={...okW(b.wseen),...wseen};wfav={...okW(b.wfav),...wfav};save('wseen',wseen);save('wfav',wfav);save('seen',seen);save('fav',fav);save('print',pick);route();$('#bm').textContent='Restored.'}catch{m('This is not a complete backup. Please copy it again.')}}}}
function deck(id){const d=deckRow(id),L=DL[id],g=deckGroups(id),l=list('deck-'+id),s=l.filter(c=>seen[c.k]).length,n=['c','m'].flatMap(z=>L[z]||[]).reduce((a,x)=>a+x[1],0),b=from&&by[from.k];
v.innerHTML=`<section class="w">${b?`<button id="dback" style="margin-bottom:16px">Back to ${e(b.n)}</button>`:''}<h1>${e(d[1])}</h1><p style="margin:8px 0 4px">${e(d[3])}, ${when(d[2])}${d[4]?`, led by ${e(d[4])}`:''}</p><p style="margin-bottom:14px"><small>${n} cards, ${s} of ${l.length} different ones seen</small></p>
<div class="row"><button class="main" id="ord">Learn this deck</button><button id="shu">Shuffle</button>${d[5]?`<a href="${e(d[5])}">${d[5].includes('mtg.wiki')?'Deck on MTG Wiki':'Deck at Wizards of the Coast'}</a>`:''}</div>
${g.map(([t,x])=>`<h2 style="margin-top:26px">${t} <small style="font:400 15px Figtree,sans-serif">${x.reduce((a,y)=>a+y.n,0)}</small></h2><div class="grid">${x.map(y=>thumb(y.c).replace('</button>',y.n>1?`<em>${y.n}×</em></button>`:'</button>')).join('')}</div>`).join('')}</section>`;
$('#ord').onclick=()=>start('deck-'+id,false,null,l);$('#shu').onclick=()=>start('deck-'+id,true,null,l);if(b)$('#dback').onclick=()=>go('card-'+from.k);v.onclickCard=k=>start('deck-'+id,false,k,l)}
let ft,lastQ='';
function find(){const q=plain(qi.value);let l=[];
if(q)l=C.filter(c=>(c.h??=plain(c.n+' '+c.f.map(f=>f[2]+' '+f[3]).join(' '))).includes(q)).map(c=>{const n=plain(c.n);return[n===q?0:n.startsWith(q)?1:n.includes(q)?2:3,c]}).sort((a,b)=>(a[1].fl&1)-(b[1].fl&1)||a[0]-b[0]).map(x=>x[1]);
const s=q.length>2?findSets(q).slice(0,3):[];if(q!==lastQ)delete shown['#find'];lastQ=q;const ws=q.length>1?findWords(q,[...W.k,...W.s],1).slice(0,4):[];grid('find',l,s.length||ws.length?`<div style="margin:12px 0">${ws.map(w=>wrow(w,1)).join('')}${s.map(srow).join('')}</div>`:q?'':'<p style="margin-top:8px">Type a name, rules text, card type or set.</p>')}

// ---------- learning view ----------
let fresh=false,from=null,dkAll=false; // from: the card and lesson a deck was opened from
let ptOpen=false,cbAll=false,asof='',jump=false,last='',backY=null,tok=0;
function card(c,d){const k0=ctx.q[ctx.p],det=k0!==c.k||!!trail.length,home=by[k0]||c,sid=sidOf(c,ctx.cat);let at=d.p.findIndex(p=>p[5]===sid);if(at<0)at=Math.max(0,d.p.findIndex(p=>p[5]===c.i));
const P=d.p[at]||['','','','','',sid,0,0,[null,null,null,null],c.bk,''],E=P[8],S=AS.find(s=>s[0]===P[0]),sn0=S?.[1]||P[0],y=e(P[2].slice(0,4)),cb=d.c||[],dk=(d.d||[]).map(i=>DK[i]),ch=d.p.filter(p=>p[8][0]!=null&&p[2]<=day()).sort((a,b)=>a[8][0]-b[8][0])[0];
const krx=cardRx(d.w||[]),mask=c.f.flatMap(f=>[f[0],f[0].split(',')[0]]),kt=s=>terms(s,{rx:krx,mask});
const leg=FM.filter((f,i)=>c.l>>i&1),ban=FM.filter((f,i)=>c.b>>i&1),en=encodeURIComponent;
v.innerHTML=`<div class="mat"><div class="w"><div class="top">${trail.length?`<button class="main" data-back>Back to ${e(trail.at(-1).n)}</button>`:`<button data-go="${ctx.cat==='find'||deckOf(ctx.cat)?ctx.cat:'cat-'+ctx.cat}">${e(cname(ctx.cat))}, ${N(ctx.p+1)} of ${N(ctx.q.length)}</button>`}${det?trail.length?'':`<button class="main" data-go="card-${home.k}">Back to ${e(home.n)}</button>`:`<div class="seg" role="group" aria-label="Order"><button id="o0" aria-pressed="${!ctx.rnd}">In order</button><button id="o1" aria-pressed="${ctx.rnd}">Shuffle</button></div>`}</div>
<div class="stage"><button class="arrow" id="pv" aria-label="Previous card" ${ctx.p?'':'disabled'}>${I.l}</button><div class="pic">${im(P[5],c.n,{id:'im',now:1,label:1,size:'display'})}${P[9]?'<button id="fl" style="width:100%;margin-top:10px">Turn over</button>':''}</div><button class="arrow" id="nx" aria-label="Next card" ${ctx.p<ctx.q.length-1?'':'disabled'}>${I.r}</button></div>
${P[0]?`<div style="text-align:center;padding-bottom:18px"><button id="pt" aria-expanded="${ptOpen}">Printing: ${e(sn0)}, ${y}</button></div>
<div id="ps" ${ptOpen?'':'hidden'}>${d.p.length>1?`<div class="pr">${strip(d.p,at).map(([p,n,b])=>`<button data-pr="${n}" aria-pressed="${n===at}">${im(p[5],c.n)}<span>${b?`<span class="slab">${b}</span><br>`:''}${e(AS.find(s=>s[0]===p[0])?.[1]||p[0])}, ${p[2].slice(0,4)}<br>${eur(p[8][0]??p[8][1])||'No price'}</span></button>`).join('')}</div>`:''}<p style="text-align:center;padding-bottom:18px;font-size:14px">${d.p.length>1?`<button id="pa">Show all ${d.p.length} printings</button>`:'This is the only printing.'}</p></div>`:''}</div></div>
<section class="w"><div class="txt"><div class="head"><h1>${e(c.n)}</h1><button id="hv" class="${fav[c.k]?'on':''}" aria-pressed="${!!fav[c.k]}" aria-label="Favorite" style="color:#d81e4f">${I.h}</button></div>
${c.f.map(f=>`<div>${c.f.length>1?`<h3>${e(f[0])}</h3>`:''}<p><b>${e(f[2])}</b> ${mana(f[1])} ${e(f[4])}</p><p class="rules">${kt(f[3])}</p></div>`).join('')}
${d.w?.length?`<div class="row">${d.w.filter(i=>WI[i]).map(i=>`<button class="kw" data-word="${i}">${e(WI[i].n)}</button>`).join('')}</div>`:''}
<div class="row">${c.gc?`<span class="tag gc">Game changer${{advantage:': resource advantage',fastmana:': fast mana',combo:': combo piece',tutor:': tutor'}[c.gc]||''}</span>`:''}${ROLE.map((r,i)=>c.ro>>i&1?`<span class="tag">${r}</span>`:'').join('')}${c.fl&2?'<span class="tag">Reserved List</span>':''}</div>
${P[0]?`<div class="price"><b>${eur(E[0])||(E[1]!=null?eur(E[1]):'No euro price')}</b><span>${[E[0]!=null&&E[1]!=null&&'Foil '+eur(E[1]),E[0]==null&&E[1]!=null&&'Foil only',(E[2]??E[3])!=null&&usd(E[2]??E[3])].filter(Boolean).join(', ')}</span>${ch&&ch!==P&&ch[8][0]<(E[0]??1e9)?`<span>Cheapest printing: ${eur(ch[8][0])} (${e(AS.find(s=>s[0]===ch[0])?.[1]||ch[0])}, ${ch[2].slice(0,4)})</span>`:''}<small>${e(sn0)}, as of ${when(asof)}</small></div>`:'<p>The details of this card could not be loaded. Check your connection and open the card again.</p>'}
<p><small id="sn"></small></p>
<h2 style="margin-top:26px">Combos</h2>${cb.length?cb.map((k,n)=>`<div class="combo" ${n>2&&!cbAll?'hidden':''}><div class="parts">${[...new Set(k[1])].map(o=>by[o]).map(x=>!x||x===c?'':`<button data-jump="${x.k}">${im(sidOf(x),x.n)}${e(x.n)}</button>`).join('')}</div>${k[2].length?`<p>Also needs: ${k[2].map(mana).join(', ')}</p>`:''}<p><b>Result:</b> ${k[3].map(mana).join(', ')}</p><details><summary>How it works</summary>${k[5]?`<p style="margin-bottom:8px">Setup: ${mana(k[5])}</p>`:''}<p>${kt(k[4])}</p></details></div>`).join('')+(cb.length>3&&!cbAll?`<button id="cm">Show ${cb.length-3} more</button>`:'')+`<p><a href="https://commanderspellbook.com/search/?q=${en(`card="${c.f[0][0]}"`)}">All combos on Commander Spellbook</a></p>`:'<p>No popular Commander combo with this card.</p>'}
<h2 style="margin-top:26px">Decks</h2>${(t=>t.length?`<p>Fits these deck types:</p><div class="row" style="margin:8px 0 16px">${t.map(x=>`<button class="kw" data-go="cat-type-${x[0]}">${e(x[1])}</button>`).join('')}</div>`:'')(TY.flatMap(g=>g[2]).filter(t=>t[3].has(c.i2)))}${dk.length?`<p>In ${dk.length} official ${dk.length===1?'deck':'decks'}${dk.length>1?', most recent first':''}. Tap one to see its cards.</p><div>${dk.slice(0,dkAll?1e9:8).map(x=>`<button class="drow" data-deck="${x[0]}"><span><b>${e(x[1])}</b><small>${e(x[3])}, ${x[2].slice(0,4)}${x[4]?`, led by ${e(x[4])}`:''}</small></span>${I.r}</button>`).join('')}</div>${dk.length>8&&!dkAll?`<button id="dm">Show all ${dk.length} decks</button>`:''}`:'<p>Not in any official preconstructed deck.</p>'}${leg.includes('commander')?`<p><a href="https://edhrec.com/route/?cc=${en(c.fl&8?c.n:c.f[0][0])}">See Commander decks on EDHREC</a></p>`:''}
<h2 style="margin-top:26px">Details</h2><p>Legal in: ${leg.map(cap).join(', ')||'none of the listed formats'}${ban.length?`. Banned in: ${ban.map(cap).join(', ')}`:''}</p><p>${c.r?`Commander popularity rank ${N(c.r)}. `:''}${P[0]?`${e(sn0)} #${e(P[1])}, ${RAR[P[3]]||''}${P[4]?', illustrated by '+e(P[4]):''}. <a href="https://scryfall.com/card/${en(P[0].toLowerCase())}/${en(P[1])}">Open on Scryfall</a>`:''}</p>
${d.r.length?`<details><summary>Official rulings (${d.r.length})</summary><ul>${d.r.map(r=>`<li>${kt(r[1])}</li>`).join('')}</ul></details>`:''}</div></section>`;
const sn=()=>{const s=$('#sn');if(!s)return;s.innerHTML=seen[c.k]?'Seen. <a href="#" id="un">Mark as unseen</a>':'Counts as seen after two seconds.';const u=$('#un');if(u)u.onclick=ev=>{ev.preventDefault();delete seen[c.k];save('seen',seen);s.textContent='Marked as unseen.'}};sn();
if(!seen[c.k])timer=setTimeout(()=>{seen[c.k]=Date.now();save('seen',seen);sn()},2000);
$('#hv').onclick=()=>{fav[c.k]?delete fav[c.k]:fav[c.k]=Date.now();save('fav',fav);$('#hv').className=fav[c.k]?'on':'';$('#hv').setAttribute('aria-pressed',!!fav[c.k])};
$('#pv').onclick=()=>step(-1);$('#nx').onclick=()=>step(1);
const again=()=>{const y=scrollY,x=$('.pr')?.scrollLeft||0;clearTimeout(timer);card(c,d);if($('.pr'))$('.pr').scrollLeft=x;scrollTo(0,y)};
v.choose=n=>{pick[c.k]=d.p[n][5];save('print',pick);again()};
if($('#pa'))$('#pa').onclick=()=>all(c,d,at);
if($('#dm'))$('#dm').onclick=()=>{dkAll=true;again();dkAll=false};
if($('#cm'))$('#cm').onclick=()=>{cbAll=true;again()};
if($('#pt'))$('#pt').onclick=()=>{ptOpen=!ptOpen;$('#ps').hidden=!ptOpen;$('#pt').setAttribute('aria-expanded',ptOpen)};
if($('#fl')){let b=0;$('#fl').onclick=()=>{b^=1;$('#im').outerHTML=im(P[5],c.f[b]?.[0]||c.n,{id:'im',now:1,label:1,size:'display',back:b})}}
if(!det){$('#o0').onclick=()=>{if(!ctx.rnd)return;const od=new Map((ctx.cat==='find'?C:list(ctx.cat)).map((x,n)=>[x.k,n])),q=[...ctx.q].sort((a,b)=>(od.get(a)??1e6)-(od.get(b)??1e6));ctx={...ctx,rnd:false,q,p:q.indexOf(c.k)};saveQ();again()};
$('#o1').onclick=()=>{if(ctx.rnd)return;ctx={...ctx,rnd:true,q:[...ctx.q.slice(0,ctx.p+1),...shuf([...ctx.q.slice(ctx.p+1)])]};saveQ();again()}}
const st=$('.stage');st.ontouchstart=ev=>{tx=ev.touches[0].clientX};st.ontouchend=ev=>{const d=ev.changedTouches[0].clientX-tx;if(Math.abs(d)>60)step(d<0?1:-1)};
// have the next two cards ready
ctx.q.slice(ctx.p+1,ctx.p+3).forEach(k=>{const x=by[k];if(!x)return;detail(k).catch(()=>{});if(!PREVIEW){const i=new Image();i.crossOrigin='anonymous';i.src=url(sidOf(x,ctx.cat),0,'display')}})}
// short list of printings: only the ones people look for, the rest is behind "Show all"
function strip(pr,at){const n=pr.map((p,i)=>i).filter(i=>pr[i][2]<=day()),ch=n.filter(i=>pr[i][8][0]!=null).sort((a,b)=>pr[a][8][0]-pr[b][8][0])[0],bl=n.find(i=>pr[i][6]===1),m=new Map([[at,'Selected']]);
if(pr.length<=5)return[...new Set([at,...pr.keys()])].map(i=>[pr[i],i,i===at?'Selected':i===ch?'Cheapest':'']);
[[n[0],'Newest'],[ch,'Cheapest'],[n.at(-1),'Oldest'],[bl,'Borderless']].forEach(([i,b])=>{if(i!=null&&!m.has(i))m.set(i,b)});return[...m].map(([i,b])=>[pr[i],i,b])}
function all(c,d,cur){const D=$('#dl'),A={q:'',k:null,s:'new',g:true},nm=Object.fromEntries(AS.map(s=>[s[0],s[1]]));
D.innerHTML=`<div class="dg" id="dg"><div class="sbar"><div class="sline"><input class="sf" id="dq" type="search" placeholder="Set, year or artist" aria-label="Search printings of ${e(c.n)}" autocomplete="off"><button class="fbtn" id="dfb" aria-expanded="false">Filter</button><button id="dx" autofocus>Close</button></div></div><h2 style="margin-top:8px">${e(c.n)}</h2><small id="dc"></small><div id="dr"></div></div><div class="scrim"></div><div class="ff"><h2>Filter and sort</h2><div class="row chips">${KIND.map((k,i)=>d.p.some(p=>p[6]===i)?`<button data-k="${i}" aria-pressed="false">${k}</button>`:'').join('')}</div><select id="ds" aria-label="Sort"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="eur">Cheapest first</option></select><button id="dgr" aria-pressed="true">Each artwork once</button><button class="fdone main" id="dok">Show</button></div>`;
const draw=()=>{const t=plain(A.q);let l=d.p.map((p,n)=>({p,n})).filter(({p})=>(A.k==null||p[6]===A.k)&&(!t||plain([nm[p[0]],p[2],p[4],p[0],p[10]].join(' ')).includes(t)));
if(A.s==='old')l.reverse();if(A.s==='eur')l.sort((a,b)=>(a.p[8][0]??1e9)-(b.p[8][0]??1e9));const tot=l.length,cnt={};
if(A.g){const m=new Map();l.forEach(x=>{const g=x.p[7];cnt[g]=(cnt[g]||0)+1;if(!m.has(g)||x.n===cur)m.set(g,x)});l=[...m.values()]}
$('#dc').textContent=A.g?`${l.length} artworks, ${tot} printings`:`${tot} printings`;
const on=(A.k!=null)+(A.s!=='new')+!A.g;$('#dfb').textContent=on?`Filter (${on})`:'Filter';$('#dok').textContent=`Show ${l.length}`;
$('#dr').innerHTML=l.length?'<div class="grid"></div>':'<p style="padding-top:20px">No printing matches.</p>';
if(l.length)fill($('#dr .grid'),l,({p,n})=>`<button class="pt" data-pp="${n}" aria-pressed="${n===cur}">${im(p[5],p[10]||c.n)}<span>${e(nm[p[0]]||p[0])}, ${p[2].slice(0,4)}<br>${eur(p[8][0]??p[8][1])||'No price'}${A.g&&cnt[p[7]]>1?`<br><small>+${cnt[p[7]]-1} with this art</small>`:''}</span></button>`,null,$('#dg'));
$('#dg').scrollTop=0;$('#dg .sbar').classList.remove('off')};draw();
$('#dx').onclick=shut;$('#dq').oninput=x=>{A.q=x.target.value;draw()};$('#ds').onchange=x=>{A.s=x.target.value;draw()};
$('#dgr').onclick=()=>{A.g=!A.g;$('#dgr').setAttribute('aria-pressed',A.g);$('#dgr').textContent=A.g?'Each artwork once':'All versions';draw()};
D.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const k=+b.dataset.k;A.k=A.k===k?null:k;D.querySelectorAll('[data-k]').forEach(x=>x.setAttribute('aria-pressed',+x.dataset.k===A.k));draw()});
$('#dr').onclick=x=>{const b=x.target.closest('[data-pp]');if(!b)return;shut();v.choose(+b.dataset.pp)};
D.onclick=x=>{if(x.target===D)shut()};lock();D.showModal();sheet(D,$('#dg .sbar'),$('#dfb'));autoHide($('#dg .sbar'),$('#dg'))}
function step(d){if(last.startsWith('word-'))return wstep(d);const p=ctx.p+d;if(p<0||p>=ctx.q.length)return;ctx.p=p;saveP();go('card-'+ctx.q[p])}
const dock=()=>{const s=$('.stage'),d=$('#dock');d.hidden=!s||$('#nx').getBoundingClientRect().bottom>0;if(s){$('#dp').disabled=$('#pv').disabled;$('#dn').disabled=$('#nx').disabled}};
addEventListener('scroll',dock,{passive:true});$('#dp').onclick=()=>step(-1);$('#dn').onclick=()=>step(1);

// ---------- words: keywords and slang ----------
const WT={k:['Keywords','What they do, and how they work in a game'],s:['Magic slang','Words players use, and when they use them']};
const defOf=w=>w.m||w.o;
// text with [[Card name]] links and mana symbols
const rich=(s,o={})=>{o={...o,used:new Set()};return s.split(/\[\[(.+?)\]\]/).map((x,i)=>!(i%2)?terms(x,o):W.cards[x]?`<button class="ln" data-wcard="${W.cards[x]}">${e(x)}</button>`:e(x)).join('')};
// keywords and slang inside a text open a short explanation. Their forms come from the data ("with |reach" links reach only after "with", "|counter| target" counter only before "target").
const termRx=l=>{const m=map();l.forEach(([f,id])=>{const p=f.split('|');if(p.length<2)p.unshift('');m[p.join('')]??=[id,p[0].length,p[1].length]});const k=Object.keys(m).sort((a,b)=>b.length-a.length);
return[m,new RegExp(`(^|[^\\w+/{-])(${k.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})(?![\\w}]|-\\w)`,'gi')]};
const formsOf=l=>l.flatMap(w=>(w.l||[]).map(f=>[f,w.id]));
let RXA=null,RXK=null;
// self: the entry we are in, mask: names of the card we are on (not keywords), used: words already linked in this text
const terms=(s,{self='',mask=[],rx=RXA??=termRx(formsOf([...W.k,...W.s])),used=new Set()}={})=>{if(!s)return'';
const no=mask.flatMap(n=>{const o=[];for(let i=-1;n&&(i=s.indexOf(n,i+1))>=0;)o.push([i,i+n.length]);return o}),me=WI[self]?.n.toLowerCase();let out='',at=0,x;rx[1].lastIndex=0;
while(x=rx[1].exec(s)){const[id,pre,len]=rx[0][x[2].toLowerCase()],a=x.index+x[1].length+pre,b=a+len;
if(used.has(id)||WI[id].n.toLowerCase()===me||no.some(([i,j])=>a<j&&b>i))continue;
used.add(id);out+=mana(s.slice(at,a))+`<button class="tm" data-term="${id}">${e(s.slice(a,b))}</button>`;at=b}return out+mana(s.slice(at))};
// on a card: its own keywords and the forms of all others, no slang
const cardRx=own=>termRx([...own.filter(i=>WI[i]).map(i=>[WI[i].n.toLowerCase(),i]),...(RXK??=formsOf(W.k))]);
// the small window: under the word, or above it when there is no room
const pop=$('#pop');let popOf=null;
const popOff=f=>{if(pop.hidden)return;pop.hidden=true;popOf?.removeAttribute('aria-expanded');if(f)popOf?.focus({preventScroll:true});popOf=null};
const popOn=b=>{if(popOf===b)return popOff();popOff();const w=WI[b.dataset.term];popOf=b;b.setAttribute('aria-expanded','true');
pop.innerHTML=`<div class="head"><b>${e(w.n)}</b><button id="popx" aria-label="Close">×</button></div><small>${w.id[0]==='k'?'Keyword':'Slang'}</small><p>${wplain(defOf(w))}</p><button class="main" data-word="${w.id}">Full entry</button>`;pop.setAttribute('aria-label',w.n);pop.hidden=false;
const R=b.getClientRects()[0],W0=document.documentElement.clientWidth,h=pop.offsetHeight,t=pop.offsetWidth;pop.style.left=Math.max(12,Math.min(R.left+R.width/2-t/2,W0-t-12))+'px';pop.style.top=(R.bottom+8+h<=innerHeight||R.top<h+8?Math.max(8,Math.min(R.bottom+8,innerHeight-h-8)):R.top-h-8)+'px';pop.focus({preventScroll:true})};
addEventListener('scroll',()=>popOff(),{passive:true});addEventListener('resize',()=>popOff());
document.addEventListener('pointerdown',x=>{if(!x.target.closest('#pop,.tm'))popOff()});
document.addEventListener('keydown',x=>{if(x.key==='Escape')popOff(true)});
const wplain=s=>mana(s.replace(/\[\[|\]\]/g,''));
const wrow=(w,tag)=>`<button class="drow wr" data-word="${w.id}"><span><b>${e(w.n)}</b><small>${tag===1?(w.id[0]==='k'?'Keyword. ':'Slang. '):''}${wplain(defOf(w))}</small></span>${wfav[w.id]?`<i class="f" aria-label="favorite">${I.h}</i>`:''}${wseen[w.id]?`<i class="s" aria-label="seen">${I.k}</i>`:''}</button>`;
// name first, then other names, then (in the word lists) the explanation
const findWords=(t,l,names)=>l.map(w=>{const n=plain(w.n),a=(w.also||[]).map(x=>plain(x.split(':')[0]));return[n===t||a.includes(t)?0:n.startsWith(t)?1:a.some(x=>x.startsWith(t))?2:(' '+n).includes(' '+t)?3:!names&&plain(defOf(w)).includes(t)?4:9,w]}).filter(x=>x[0]<9).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
let wq={k:'',s:''},wg={k:'',s:''},wl=[];
const saveW=()=>save('wctx',wctx);
const wstart=(q,t,rnd,first)=>{if(!q.length)return;q=rnd?shuf(q):[...q];wctx={t,rnd:!!rnd,q,p:first?Math.max(0,q.indexOf(first)):0};saveW();trail=[];go('word-'+q[wctx.p])};
// from a list the lesson is that list, from a card or another word it is all words of that kind
const openWord=id=>{const c=last.startsWith('card-'),t=id[0];if(last==='word-'+id)return;if(c)trail.push({h:last,n:by[last.slice(5)].n,y:scrollY,ctx});else if(last.startsWith('word-'))trail.push({h:last,n:WI[last.slice(5)].n,y:scrollY,wctx:{...wctx}});
const inList=last==='words-'+t&&!wq[t];const q=(inList?wl:W[t]).map(w=>w.id);if(inList||!wctx||wctx.t!==t||!wctx.q.includes(id))wctx={t,rnd:false,q:q.includes(id)?q:W[t].map(w=>w.id),p:0};wctx.p=wctx.q.indexOf(id);saveW();jump=true;go('word-'+id)};
const wstep=d=>{const p=wctx.p+d;if(p<0||p>=wctx.q.length)return;wctx.p=p;saveW();go('word-'+wctx.q[p])};
function words(t){if(!WT[t])t='k';const all=W[t],gs=[...new Set(all.map(w=>w.g))];
v.innerHTML=`<section class="w" id="wbox"><h1>${WT[t][0]}</h1><p style="margin:8px 0 12px"><small><span id="wn"></span></small> <button id="wr" class="tl">Reset progress</button></p>
<div class="row" style="justify-content:space-between"><div class="seg" role="group" aria-label="Kind of words">${Object.entries(WT).map(([k,x])=>`<button data-go="words-${k}" aria-pressed="${k===t}">${x[0]}</button>`).join('')}</div><div class="row"><button class="main" id="wo">Learn in order</button><button id="ws">Shuffle</button></div></div>
<div class="sbar"><div class="sline"><input class="sf" id="wq" type="search" placeholder="Search ${t==='k'?'keywords':'slang'}" aria-label="Search words" autocomplete="off" value="${e(wq[t])}"><select id="wg" aria-label="Show"><option value="">All groups</option><option value="*new">Not seen yet</option><option value="*fav">Favorites</option>${gs.map(g=>`<option>${e(g)}</option>`).join('')}</select></div></div><div id="wl"></div>
${t==='s'?'<p style="margin-top:28px"><small>Chosen from the glossaries of <a href="https://mtg.wiki/page/List_of_Magic_slang">MTG Wiki</a>, <a href="https://edhrec.com/guides/the-edhrec-guide-to-magic-jargon">EDHREC</a>, <a href="https://draftsim.com/mtg-slang/">Draftsim</a>, <a href="https://articles.starcitygames.com/magic-the-gathering/how-to-play-magic-the-gathering-slang/">Star City Games</a>, <a href="https://blog.cardkingdom.com/mtg-definitions-community-jargon/">Card Kingdom</a> and <a href="https://casualplaneswalker.com/mtg-glossary/">Casual Planeswalker</a>, explained in our own words.</small></p>':'<p style="margin-top:28px"><small>“On the card” is the official reminder text. The explanations are our own short version. For a tournament, the <a href="https://magic.wizards.com/en/rules">Comprehensive Rules</a> count.</small></p>'}</section>`;
$('#wg').value=wg[t];if($('#wg').selectedIndex<0)$('#wg').value=wg[t]='';
const draw=()=>{const g=wg[t],x=plain(wq[t]);wl=all.filter(w=>!g||(g==='*new'?!wseen[w.id]:g==='*fav'?wfav[w.id]:w.g===g));if(x)wl=findWords(x,wl);const s=all.filter(w=>wseen[w.id]).length;
$('#wn').textContent=`${s} of ${all.length} seen`;$('#wr').hidden=!s;$('#wo').disabled=$('#ws').disabled=!wl.length;
$('#wl').innerHTML=!wl.length?'<p style="padding-top:20px">No word matches.</p>':x?wl.map(w=>wrow(w)).join(''):[...new Set(wl.map(w=>w.g))].map(y=>`<h2 style="margin:26px 0 6px">${e(y)}</h2>${wl.filter(w=>w.g===y).map(w=>wrow(w)).join('')}`).join('')};draw();autoHide($('#wbox .sbar'),window);
const top=()=>scrollTo(0,Math.min(scrollY,$('#wbox').offsetTop));
$('#wq').oninput=x=>{wq[t]=x.target.value;draw();top()};$('#wg').onchange=x=>{wg[t]=x.target.value;draw();top()};
$('#wo').onclick=()=>wstart(wl.map(w=>w.id),t,false);$('#ws').onclick=()=>wstart(wl.map(w=>w.id),t,true);
let sure=false;$('#wr').onclick=()=>{if(!sure){sure=true;$('#wr').textContent=`Tap again to reset ${all.filter(w=>wseen[w.id]).length} words`;return}sure=false;all.forEach(w=>delete wseen[w.id]);save('wseen',wseen);$('#wr').textContent='Reset progress';draw()}}
const kwHead=id=>{const w=WI[kwOf(id)]||/^kw\d/.test(id)&&WI['k-'+KW[+id.slice(2)].toLowerCase().replace(/[^a-z0-9]+/g,'-')];return w?`<p style="margin-top:10px">${wplain(defOf(w))}</p><button style="margin-top:10px" data-word="${w.id}">How ${e(w.n)} works</button>`:''};
function word(id){const w=WI[id],t=id[0];if(!wctx||!wctx.q.includes(id)){wctx={t,rnd:false,q:W[t].map(x=>x.id),p:0}}wctx.p=wctx.q.indexOf(id);saveW();
const o={self:id},ex=(w.ex||[]).map(k=>by[k]).filter(Boolean),kw=t==='k',vt=kw?'Keyword':'Slang',old=KW.findIndex(x=>x.toLowerCase()===w.n.toLowerCase());
v.innerHTML=`<div class="mat"><div class="w"><div class="top">${trail.length?`<button class="main" data-back>Back to ${e(trail.at(-1).n)}</button>`:''}<button data-go="words-${t}">${WT[t][0]}, ${wctx.p+1} of ${wctx.q.length}</button><div class="seg" role="group" aria-label="Order"><button id="o0" aria-pressed="${!wctx.rnd}">In order</button><button id="o1" aria-pressed="${wctx.rnd}">Shuffle</button></div></div>
<div class="stage ws"><button class="arrow" id="pv" aria-label="Previous word" ${wctx.p?'':'disabled'}>${I.l}</button><div class="pic wt"><small>${vt}: ${e(w.g)}</small><h1>${e(w.n)}</h1><p>${w.m?rich(w.m,o):terms(w.o,{...o,rx:cardRx([])})}</p></div><button class="arrow" id="nx" aria-label="Next word" ${wctx.p<wctx.q.length-1?'':'disabled'}>${I.r}</button></div></div></div>
<section class="w"><div class="txt"><div class="head"><small id="sn"></small><button id="hv" class="${wfav[id]?'on':''}" aria-pressed="${!!wfav[id]}" aria-label="Favorite" style="color:#d81e4f">${I.h}</button></div>
${w.also?`<p><b>Also:</b> ${w.also.map(e).join(', ')}</p>`:''}
${kw&&w.o&&w.m?`<h2>On the card</h2><p class="rules">${terms(w.o,{...o,rx:cardRx([])})}</p>`:''}
${w.r?`<h2>${kw?'Rules to know':'When you hear it'}</h2>${kw?`<ul>${w.r.map(x=>`<li>${rich(x,o)}</li>`).join('')}</ul>`:w.r.map(x=>`<p>${rich(x,o)}</p>`).join('')}`:''}
${w.say?`<blockquote>“${rich(w.say,o)}”</blockquote>`:''}
${w.q?`<h2>In a game</h2>${w.q.map(([q,a])=>`<div class="combo"><p>${rich(q,o)}</p><details><summary>Show answer</summary><p>${rich(a,o)}</p></details></div>`).join('')}`:''}
${ex.length?`<h2>${kw?'Cards with it':'Example cards'}</h2><div class="parts">${ex.map(c=>`<button data-wcard="${c.k}">${im(sidOf(c),c.n)}${e(c.n)}</button>`).join('')}</div>`:''}
${w.c?`<p><button data-go="cat-${old>=0?'kw'+old:'w-'+id.slice(2)}">${w.c===1?'Show the only card':`Learn all ${N(w.c)} cards`} with ${e(w.n)}</button></p>`:''}
${w.rel?.length?`<h2>Related</h2><div class="row">${w.rel.map(i=>WI[i]).filter(Boolean).map(x=>`<button class="kw" data-word="${x.id}">${e(x.n)}</button>`).join('')}</div>`:''}</div></section>`;
const sn=()=>{const s=$('#sn');if(!s)return;s.innerHTML=wseen[id]?'Seen. <a href="#" id="un">Mark as unseen</a>':'Counts as seen after two seconds.';const u=$('#un');if(u)u.onclick=ev=>{ev.preventDefault();delete wseen[id];save('wseen',wseen);s.textContent='Marked as unseen.'}};sn();
if(!wseen[id])timer=setTimeout(()=>{wseen[id]=Date.now();save('wseen',wseen);sn()},2000);
$('#hv').onclick=()=>{wfav[id]?delete wfav[id]:wfav[id]=Date.now();save('wfav',wfav);$('#hv').className=wfav[id]?'on':'';$('#hv').setAttribute('aria-pressed',!!wfav[id])};
$('#pv').onclick=()=>wstep(-1);$('#nx').onclick=()=>wstep(1);
const again=()=>{const y=scrollY;clearTimeout(timer);word(id);scrollTo(0,y)};
$('#o0').onclick=()=>{if(!wctx.rnd)return;const od=new Map(W[t].map((x,n)=>[x.id,n])),q=[...wctx.q].sort((a,b)=>od.get(a)-od.get(b));wctx={...wctx,rnd:false,q};again()};
$('#o1').onclick=()=>{if(wctx.rnd)return;const p=wctx.p;wctx={...wctx,rnd:true,q:[...wctx.q.slice(0,p+1),...shuf(wctx.q.slice(p+1))]};again()};
const st=$('.stage');st.ontouchstart=ev=>{tx=ev.touches[0].clientX};st.ontouchend=ev=>{const d=ev.changedTouches[0].clientX-tx;if(Math.abs(d)>60)wstep(d<0?1:-1)}}

// ---------- routing ----------
async function route(){const my=++tok;shut();popOff();const wasJump=jump,h=location.hash.slice(1)||'home',[a,...r]=h.split('-'),x=r.join('-');jump=false;clearTimeout(timer);clearTimeout(ft);if(last&&!/^(card|word)-/.test(last))pos[last]=scrollY;const isNew=fresh;fresh=false;
let keep=null;if(a!=='card'&&a!=='word')trail=[];else if(trail.length&&trail.at(-1).h===h){const t=trail.pop();keep=t.y;if(t.ctx){ctx=t.ctx;saveQ()}if(t.wctx)wctx=t.wctx}
if(a==='card'&&from?.k===x&&!isNew&&last.startsWith('deck')){ctx={cat:from.cat,rnd:from.rnd,q:from.q,p:from.p};saveQ();keep=from.y;from=null}
const code=setOf(a==='card'?ctx?.cat:x),did=a==='deck'?x:a==='card'?deckOf(ctx?.cat):'';let d;
document.body.classList.add('busy');
try{if(code)await openSet(code);if(did)await openDeck(did);if(kwOf(a==='card'?ctx?.cat:x))await openKw()}catch{if((a==='cat'||a==='deck')&&my===tok){v.innerHTML='<section class="w"><p>This list could not be loaded. Check your connection and try again.</p></section>';document.body.classList.remove('busy');last=h;return}}
if(a==='card'&&by[x])d=await detail(x).catch(()=>({p:[],r:[]}));
if(my!==tok)return;document.body.classList.remove('busy');const y=scrollY;v.onchip=null;v.onclickCard=null;
if(d){if(!ctx||!ctx.q.length){const q=C.filter(reg).map(c=>c.k);ctx={cat:'all',rnd:false,q,p:Math.max(0,q.indexOf(x))};saveQ()}else if(!wasJump&&ctx.q[ctx.p]!==x){const at=ctx.q.indexOf(x);if(at>=0){ctx.p=at;saveP()}}card(by[x],d)}
else if(a==='word'&&WI[x])word(x);else if(a==='words')words(x);else if(a==='cat'&&(cats[x]||SR[code]||WC?.[kwOf(x)]))grid(x,null,kwHead(x)||typeHead(x));else if(a==='deck'&&DL[x])deck(x);else if(a==='find')find();else if(a==='sets')sets();else if(a==='types'&&TY.length)types();else home();
document.querySelectorAll('nav button').forEach(b=>b.dataset.go===h||b.dataset.go==='words-k'&&a.startsWith('word')?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
if(h!==last)scrollTo(0,keep!=null?keep:a==='word'&&last.startsWith('word-')&&!wasJump?y:a==='card'&&last.startsWith('card')&&!wasJump?(backY??y):a!=='card'&&a!=='word'&&/^(card|cat|deck|word)/.test(last)&&pos[h]||0);if(!wasJump)backY=null;last=h;dock()}
document.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;const d=b.dataset;
if(b.id==='popx')return popOff(true);if(d.term)return popOn(b);if(d.go)go(d.go);else if('back'in d)go(trail.at(-1).h);else if(d.word)openWord(d.word);else if(d.wcard){trail.push({h:last,n:WI[last.slice(5)].n,y:scrollY});jump=true;go('card-'+d.wcard)}else if(d.deck){const k=location.hash.slice(6);from={k,cat:ctx.cat,rnd:ctx.rnd,q:ctx.q,p:ctx.p,y:scrollY};delete pos['deck-'+d.deck];go('deck-'+d.deck)}else if(d.card)v.onclickCard?.(d.card);else if(d.jump){if(!$('.top .main'))backY=scrollY;jump=true;go('card-'+d.jump)}else if(d.day)start('all',true,d.day);
else if(d.pr){v.choose(+d.pr);$(`[data-pr="${d.pr}"]`)?.focus({preventScroll:true})}
else if(d.sg){sg=d.sg;document.querySelectorAll('[data-sg]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.sg===sg));$('#sfb').textContent=GR[sg][0];if(sq){sq='';$('#sq').value=''}setList();scrollTo(0,Math.min(scrollY,$('#sbox').offsetTop))}
else if(d.r)v.onchip('r',d.r);else if(d.col)v.onchip('col',d.col);
else if(d.f){fmt=fmt.includes(d.f)?fmt.filter(f=>f!==d.f):[...fmt,d.f];save('fmt',fmt);if(v.onchip)v.onchip('f');else{const y=scrollY;home();scrollTo(0,y)}$(`[data-f=${d.f}]`)?.focus({preventScroll:true})}
else if(b.id==='rand')start('all',true);else if(b.id==='cont')go('card-'+ctx.q[ctx.p])});
document.addEventListener('keydown',ev=>{if($('#dl').open||/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)||!/^(card|word)-/.test(last))return;if(ev.key==='ArrowRight')step(1);if(ev.key==='ArrowLeft')step(-1)});
qi.oninput=()=>{clearTimeout(ft);ft=setTimeout(()=>location.hash==='#find'?find():go('find'),150)};

// ---------- start ----------
async function boot(s){try{if(s?.q)qi.value=s.q;V=await json('data/version.json',{cache:'no-cache'});asof=V.date;KW=V.kw;
const[D,S,K,X,T]=await Promise.all([data('cards'),data('sets'),data('decks'),data('words'),data('decktypes').catch(()=>[])]);addTypes(T);W=X;[...W.k,...W.s].forEach(w=>WI[w.id]=w);C=D.cards.map(r=>Object.fromEntries(D.fields.map((f,i)=>[f,r[i]])));C.forEach((c,i)=>{by[c.k]=c;c.i2=i});AS=S;DK=K;DK.forEach((d,i)=>DI[d[0]]=i);
// keyword categories come from the data build
G.at(-1)[1]=KW.map((k,i)=>['kw'+i,k,c=>c.kw>>i&1]);G.at(-1)[1].forEach(c=>cats[c[0]]=c);
if(ctx){const k0=ctx.q[ctx.p];ctx.q=ctx.q.filter(k=>by[k]);ctx.p=Math.max(0,ctx.q.indexOf(k0));if(!ctx.q.length||!cats[ctx.cat]&&!setOf(ctx.cat)&&DI[deckOf(ctx.cat)]==null&&!WI[kwOf(ctx.cat)])ctx=null}
if(wctx){const i=wctx.q[wctx.p];wctx.q=wctx.q.filter(x=>WI[x]);wctx.p=Math.max(0,wctx.q.indexOf(i));if(!wctx.q.length)wctx=null}
$('#stand').textContent=`${PREVIEW?'Preview: only some cards have their picture here, the others show their name. ':''}${N(C.length)} cards, ${N(AS.length)} sets. Data and prices as of ${when(asof)}.`;
addEventListener('hashchange',route);route();
if(!PREVIEW&&'serviceWorker'in navigator&&location.protocol!=='file:'){navigator.serviceWorker.register('sw.js').catch(()=>{});navigator.serviceWorker.ready.then(r=>r.active?.postMessage({v:V.v}));navigator.storage?.persist?.()}
}catch(x){console.error(x);v.innerHTML='<section class="w"><p>The cards could not be loaded. Check your connection and reload the page.</p></section>'}}
if(navigator.standalone||matchMedia('(display-mode:standalone)').matches)document.documentElement.classList.add('standalone');
const hot=window.claude?.hot;hot?.snapshot?.(()=>({q:qi.value}));hot?.ready?hot.ready(boot):boot();
}
