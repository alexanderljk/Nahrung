// Nahrung: Kochmodus. Ein Schritt nach dem anderen, mit Mengen, Timern und passender Reihenfolge für mehrere Töpfe.
/* K = laufendes Kochen, liegt in localStorage, damit nichts verloren geht, wenn das Handy die App schließt.
   P: Töpfe {r, i eigene Zutaten, n Portionen, c Mahlzeiten, fz einfrieren, ent Mahlzeit von heute, cid geplanter Termin, an}
   S: Schritte in fester Reihenfolge, i: aktueller Schritt (-1 = Vorbereitung), T: Timer, leg: bereitgelegte Zutaten */
let K=null,kWach=null,kTon=null,kTick=0,kSel=null;
const KFRIST=8*36e5,kKey=()=>'nahrung-kochen-'+store,kRund=n=>Math.max(5,Math.round(n/5)*5);
const kSpeichern=()=>{if(K){K.am=Date.now();ls.set(kKey(),K)}else ls.del(kKey())};
function kLaden(){const k=ls.get(kKey());K=k&&k.P&&Date.now()-k.am<KFRIST&&k.P.every(p=>rec(p.r).i.length)?k:null}

/* ---------- Schritte ---------- */
// Was kommt wirklich in den Topf? Fehlt fertige Soße, werden ihre Zutaten mitgerechnet.
function topfMengen(p){const o=new Map,L=p.i||rec(p.r).i,add_=(a,q)=>o.set(a,(o.get(a)||0)+q);for(const[a,q]of L){if(!MAKE[a]){add_(a,q*p.n);continue}
  const da=batches().reduce((x,b)=>x+(b.r===a&&good(b,today())?b.n:0),0),z=Math.max(0,q*p.n-da);if(q*p.n-z>.05)add_(a,q*p.n-z);if(z>.05)MAKE[a].forEach(([b,w])=>add_(b,w*z))}return o}
const WARTE=/köchel|back|gar(?!t)|zieh|ruh|quell|kalt stell/i;
// Eigene und von Claude vorgeschlagene Rezepte: Sätze werden zu Schritten, Zeiten zu Timern, genannte Zutaten bekommen ihre Menge.
function ausText(r,ids){const T=String(r.d||'').replace(/([\wäöüß)]{2,}[.!])\s+(?=[A-ZÄÖÜ])/g,'$1\n').split('\n').map(x=>x.trim()).filter(Boolean),frei=new Set(ids),W={};for(const id of ids)W[id]=[...(SYN[id]||'').split('|'),short(id).toLowerCase()].filter(w=>w.length>2);
 if(!T.length)return[{min:r.t||15,ids:[...ids],text:'Für dieses Rezept ist noch keine Zubereitung eingetragen. Koch es, wie du es kennst.'}];
 const S=T.map(text=>{const k=text.toLowerCase(),m=k.match(/(\d+)(?:\s*(?:bis|-|–)\s*(\d+))?\s*(minuten|min\b|stunden?|std\b)/),v=m?(+(m[2]||m[1]))*(/st/.test(m[3])?60:1):0,s={min:v||Math.max(2,Math.round((r.t||15)/T.length/2)),ids:[],text};for(const id of frei)if(W[id].some(w=>k.includes(w))){s.ids.push(id);frei.delete(id)}if(v){s.w=WARTE.test(k)&&v>=5;s.t=!s.w;s.name=s.w?'Fertig':'Timer'}return s});
 S.forEach((s,i)=>{if(S.slice(0,i).some(x=>x.w))s.alle=1});S[0].ids.push(...frei);return S}
const ausZeile=z=>{const[zeit_,ids,text,name]=z.split('|'),m=zeit_.match(/^(?:(&)|~(\d+) )?(\d+)([tw]?)$/);return{min:+m[3],ids:ids?ids.split(','):[],text,name,...(m[1]&&{alle:1}),...(m[2]&&{vor:+m[2]}),...(m[4]==='t'&&{t:1}),...(m[4]==='w'&&{w:1})}};
function topfSchritte(p){const r=rec(p.r),M=topfMengen(p),id=r.wie||p.r,eigen=G('recipes')[id]&&CAT[id]&&G('recipes')[id].d!==CAT[id].d,L=(p.i||r.i).map(x=>x[0]),ist=[...M.keys()],soss=L.some(a=>MAKE[a])&&!L.every(a=>!MAKE[a]||!ohne({i:[[a,(p.i||r.i).find(x=>x[0]===a)[1]]]},p.n).length)||(r.wie&&rec(r.wie).i.some(([a])=>MAKE[a])&&!L.some(a=>MAKE[a]));
 let S=window.SCHRITTE[id]&&!eigen?window.SCHRITTE[id].map(ausZeile):ausText({...r,i:p.i||r.i},ist);if(soss&&p.r!=='bolo')S=[...window.SCHRITTE.bolo.map(ausZeile),...S];
 // Getauschte Zutaten: dem passenden Schritt zuordnen und dazuschreiben. Alles Übrige kommt in den ersten Schritt.
 const drin=new Set(S.flatMap(s=>s.ids)),neu=ist.filter(a=>!drin.has(a)),weg=[...drin].filter(a=>!M.has(a)&&a!=='bolo'),paar={};for(const a of neu){const w=weg.find(b=>!Object.values(paar).includes(b)&&alike(b).includes(a));if(w)paar[a]=w}
 S.forEach((s,k)=>{const h=[];for(const a in paar)if(s.ids.includes(paar[a])){s.ids.push(a);h.push(`${short(a)} statt ${short(paar[a])}`)}const o=s.ids.filter(b=>weg.includes(b)&&!Object.values(paar).includes(b));if(o.length)h.push('Ohne '+und(o.map(short)));if(!k){const rest=neu.filter(a=>!paar[a]);if(rest.length&&window.SCHRITTE[id]&&!eigen){s.ids.push(...rest);h.push('Dazu kommt noch '+und(rest.map(short)))}}if(h.length)s.tipp=h.join('. ');
  s.m=[...new Set(s.ids)].filter(a=>M.has(a)&&M.get(a)>.01).map(a=>[a,M.get(a)])});return S}
/* Reihenfolge für mehrere Töpfe: Läuft beim einen nur noch ein Timer, geht es beim anderen weiter. Angefangen wird mit dem, das am längsten dauert.
   Ist ein Timer durch, kommt dieses Gericht zuerst dran, damit nichts zerkocht. */
function ordnen(P){const L=P.map((p,k)=>({p:k,S:topfSchritte(p),i:0,ende:[],f:1+.18*(Math.min(6,p.c||1)-1)})),O=[];let t=0,letzt=-1;const rest=x=>x.S.slice(x.i).reduce((a,s)=>a+s.min,0),ab=x=>{const s=x.S[x.i],m=Math.max(0,...x.ende);return s.alle?m:s.vor?Math.max(0,m-s.vor):0};
 while(L.some(x=>x.i<x.S.length)){const offen=L.filter(x=>x.i<x.S.length);let K_=offen.filter(x=>ab(x)<=t+.01);if(!K_.length){t=Math.min(...offen.map(ab));continue}
  const dran=K_.filter(x=>ab(x)>0),x=dran.sort((a,b)=>ab(a)-ab(b))[0]||K_.find(x=>x.p===letzt)||K_.sort((a,b)=>rest(b)-rest(a))[0],s=x.S[x.i++];O.push({...s,p:x.p});if(s.w){x.ende.push(t+s.min);t+=.5}else t+=s.t?s.min:s.min*x.f;letzt=x.p}
 return{S:O,min:kRund(Math.max(t,...L.flatMap(x=>x.ende)))}}

/* ---------- Beginnen ---------- */
// Alle Töpfe, die heute noch dran sind
function heuteToepfe(){const{J,src}=flow(11);return J.filter(k=>k.d===today()&&(k.x||rec(k.r).s==='m')).map(k=>{const at=Object.keys(src).find(q=>src[q]?.j===k&&q.startsWith(today()+'|')),[s,i]=(at||'').split('|'),m=at&&day(s).m[+i];return{r:k.r,...(k.i&&{i:k.i}),n:k.n,c:k.x?Math.round(k.n):k.c,fz:k.x&&freezes(k.r)?k.fz+k.left:k.fz,...(k.id&&{cid:k.id}),ent:at?{d:s,i:+i,p:m.p}:null,mit:k.vor||k.x?1:0}})}
function kStart(p,mehr=true){const L=mehr&&rec(p.r).s!=='f'&&rec(p.r).s!=='s'?heuteToepfe().filter(x=>x.r!==p.r):[];if(K&&K.i>=0&&K.P.some(x=>x.r===p.r&&x.an))return kAuf();
 K={P:[{...p,an:1},...L.map(x=>({...x,an:x.mit}))],i:-1,S:[],T:[],leg:{}};kSpeichern();kAuf()}
const kTopfe=()=>K.P.filter(p=>p.an);
/* Mehr oder weniger kochen als geplant: Alle Mengen wachsen gleichmäßig mit. Was im Kühlschrank zu lange stehen würde, wird zum Einfrieren vorgeschlagen.
   g merkt sich die geplante Menge {c, n, k im Kühlschrank}, damit Hin und Her wieder beim Plan ankommt. */
function kMenge_(j,d){const p=K.P[j],e=p.ent?p.ent.p:0,g=p.g||={c:p.c,n:p.n,fz:p.fz,k:Math.max(0,p.n-e-p.fz)},alt=p.n;p.c=Math.min(12,Math.max(1,p.c+d));
 if(p.c===g.c){p.n=g.n;p.fz=g.fz}else{p.n=p.c===1&&e?e:Math.max(e,+(g.n*p.c/g.c).toFixed(2));p.fz=freezes(p.r)?Math.max(0,Math.floor(p.n-e-Math.max(g.k,Math.min(3,shelf(p.r)*2))+.05)):0}
 if(p.nein)p.fz=Math.min(p.fz,p.n);for(const s of K.S)if(s.p===j&&s.m)s.m=s.m.map(([a,q])=>[a,q*p.n/alt])}
const kMini=(p,j)=>`<div class="mini">${icb('kmz','minus','Weniger kochen',`data-j="${j}" data-n="-1"`)}<span class="big" aria-live="polite">${p.c}</span>${icb('kmz','plus','Mehr kochen',`data-j="${j}" data-n="1"`)}</div>`;
const kTeil=p=>{const sp=p.c-(p.ent?1:0);return[p.ent&&'1 jetzt',sp>0&&(p.ent||p.fz>.4)&&sp+' für später'].filter(Boolean).join(', ')+(p.fz>.4?`, davon ${bru(p.fz)} einfrieren`:'')+(p.n-(p.ent&&!p.nein?p.ent.p:0)-p.fz>Math.max(1.3,shelf(p.r)*2)?`<span class="bad">. ${shelf(p.r)?`Hält nur ${shelf(p.r)===1?'1 Tag':shelf(p.r)+' Tage'}`:'Schmeckt nur frisch'}, das wird knapp</span>`:'')};
function kAuf(){K.zu=0;kSpeichern();if(sh.open)close();const d=$('#kd');if(!d.open)d.showModal();document.body.classList.add('kocht');wach();kZeigen()}
function kZu(){if(K){K.zu=1;kSpeichern()}const d=$('#kd');if(d.open)d.close();document.body.classList.remove('kocht');kWach?.release?.().catch(()=>{});kWach=null;render()}
// Bildschirm anlassen
async function wach(){try{if(!document.hidden&&$('#kd').open&&navigator.wakeLock&&(!kWach||kWach.released))kWach=await navigator.wakeLock.request('screen')}catch{}}

/* ---------- Timer ---------- */
const uhr=ms=>{const s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600);return(h?h+':'+String(Math.floor(s%3600/60)).padStart(2,'0'):Math.floor(s/60))+':'+String(s%60).padStart(2,'0')};
const kTimer=k=>K.T.find(t=>t.k===k),kLaeuft=p=>K.T.filter(t=>t.p===p&&t.w&&t.end>Date.now()).map(t=>t.end-Date.now());
// Wie lange muss dieser Schritt noch warten? In Millisekunden
function kWarten(s){const L=kLaeuft(s.p),m=L.length?Math.max(...L):0;return s.alle?m:s.vor?Math.max(0,m-s.vor*6e4):0}
function kTimerAn(k){const s=K.S[k];if(kTimer(k))return;K.T.push({k,p:s.p,w:s.w?1:0,name:s.name||'Timer',end:Date.now()+s.min*6e4,dur:s.min*6e4});tonBereit();kLauf()}
// iPhones erlauben Ton nur nach einem Tipp, deshalb wird er beim Starten freigeschaltet
function tonBereit(){try{kTon??=new(window.AudioContext||window.webkitAudioContext)();kTon.resume?.()}catch{}}
function klingel(){try{if(kTon&&kTon.state==='running'){const t=kTon.currentTime;[0,.22,.44].forEach((d,i)=>{const o=kTon.createOscillator(),g=kTon.createGain();o.frequency.value=[880,1108,1318][i];o.type='sine';g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.5,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+.4);o.connect(g).connect(kTon.destination);o.start(t+d);o.stop(t+d+.45)})}navigator.vibrate?.([300,120,300])}catch{}}
function kLauf(){clearInterval(kTick);kTick=K&&K.T.some(t=>!t.ok)?setInterval(kSekunde,500):0}
function kSekunde(){if(!K)return clearInterval(kTick);const now=Date.now();let neu=false;
 for(const t of K.T){if(t.ok||t.end>now)continue;if(!t.fertig){t.fertig=1;t.kl=0;neu=true;if(!$('#kd').open)toast(`Timer: ${t.name} ist fertig`,()=>kAuf(),'Ansehen')}if(now-t.end<9e4&&now-(t.kl||0)>4000){t.kl=now;klingel()}}
 if(neu){kSpeichern();if($('#kd').open)return kZeigen(1)}
 if(!$('#kd').open){const h=$('#kochz');if(h)h.textContent=kStand();return}
 document.querySelectorAll('#kd [data-t]').forEach(e=>{const t=K.T[+e.dataset.t];if(t)e.textContent=uhr(t.end-now)});const r=$('#kd .kring .lauf');if(r){const t=kTimer(K.i);if(t)r.style.strokeDashoffset=String(100*(1-Math.max(0,t.end-now)/t.dur))}
 const s=K.S[K.i],w=s&&kWarten(s),e=$('#kwart');if(e&&!w)kZeigen(1);else if(e)e.textContent=uhr(w)}

/* ---------- Ansicht ---------- */
const kFarbe=['a','m','k','s'],kName=p=>esc(rec(K.P[p].r).n),kMenge=(a,q)=>`<b>${rough(a,q)}</b>${share(a,q)?` <small>${share(a,q)}</small>`:''}`;
// Kurz für „Heute“
const kStand=()=>{const L=K.T.filter(t=>!t.ok).sort((a,b)=>a.end-b.end)[0];return L?(L.end>Date.now()?`${L.name} noch ${uhr(L.end-Date.now())}`:`${L.name} ist fertig`):`Schritt ${Math.min(K.i+1,K.S.length)} von ${K.S.length}`};
// Steht das Gericht ohnehin auf der Karte „Jetzt dran“, reicht dort der Knopf
const kochtGerade=r=>!!K&&K.i>=0&&K.P.some(p=>p.r===r);
const kochKarte=dran=>K&&K.i>=0&&!kochtGerade(dran)?`<section class="card kweiter"><button class="row" data-a="kauf">${ti('topf','a')}<span class="g"><b>Weiterkochen: ${und(kTopfe().map(p=>esc(rec(p.r).n)))}</b><small id="kochz">${kStand()}</small></span>${ico('r')}</button></section>`:'';
function kTimerLeiste(){const now=Date.now();return K.T.map((t,j)=>({t,j})).filter(x=>!x.t.ok&&(x.t.k!==K.i||x.t.fertig)).sort((a,b)=>a.t.end-b.t.end).map(({t,j})=>t.end<=now?`<div class="kfertig" role="alert">${ico('ok')}<p class="g"><b>${esc(t.name)} ist fertig</b>${kTopfe().length>1?`<small>${kName(t.p)}</small>`:''}</p><button data-a="ktok" data-j="${j}">OK</button></div>`:`<div class="kuhr ${kSel===j?'auf':''}"><button class="bare" data-a="ktsel" data-j="${j}" aria-expanded="${kSel===j}">${esc(t.name)} <b data-t="${j}">${uhr(t.end-now)}</b></button>${kSel===j?`<button data-a="ktplus" data-j="${j}">+1 Min.</button><button data-a="ktweg" data-j="${j}">Stoppen</button>`:''}</div>`).join('')}
function kVorbereiten(){const P=kTopfe(),O=ordnen(P),M=new Map;for(const p of P)for(const[a,q]of topfMengen(p))M.set(a,(M.get(a)||0)+q);const st=sicher(),voll=Object.values(st).some(q=>q>0),L=[...M].filter(([a])=>a!=='bolo'||M.get(a)>.05).sort(([a],[b])=>AIS.indexOf(ings()[a]?.[5])-AIS.indexOf(ings()[b]?.[5]));
 return`<div class="kkopf r sb"><button class="ic" data-a="kaus" aria-label="Schließen">${ico('x')}</button><span class="soft">Etwa ${O.min} Minuten</span><span style="width:44px"></span></div>
 <div class="kinhalt"><h1>${P.length>1?'Heute am Herd':esc(rec(P[0].r).n)}</h1>${P.length>1?`<p class="soft">Die App führt dich abwechselnd durch ${P.length===2?'beide':'alle'} Gerichte, damit nichts leer läuft.</p>`:''}
 ${K.P.length>1?`<section class="card">${K.P.map((p,j)=>`<label class="row"><span class="g"><b>${esc(rec(p.r).n)}</b>${p.an?'':`<small>${mal(p.c)}</small>`}</span><input type="checkbox" data-c="kan" data-j="${j}" ${p.an?'checked':''} ${p.an&&P.length<2?'disabled':''}></label>${p.an?`<div class="row kmz"><span class="g">Mahlzeiten<small>${kTeil(p)}</small></span>${kMini(p,j)}</div>`:''}`).join('')}</section>`:`<section class="card"><div class="row"><span class="g"><b>Mahlzeiten</b><small>${kTeil(P[0])}</small></span>${kMini(P[0],0)}</div></section>`}
 <section class="card"><h2>Leg alles bereit</h2><div class="kleg">${L.map(([a,q])=>`<label class="row"><span class="g">${esc(iname(a))}${voll&&!basic(a)&&a!=='bolo'&&(st[a]||0)<q*.7?'<small class="bad">Laut Vorrat zu wenig</small>':''}</span><span class="kq">${kMenge(a,q)}</span><input type="checkbox" data-c="kleg" data-id="${esc(a)}" ${K.leg[a]?'checked':''}></label>`).join('')}</div></section>
 <p class="soft">Der Bildschirm bleibt an, solange du kochst. Stell den Ton an, dann hörst du die Timer.</p></div><div class="kfuss"><button class="go g" data-a="klos">Los geht’s</button></div>`}
function kSchrittHtml(){const s=K.S[K.i],P=kTopfe(),t=kTimer(K.i),now=Date.now(),w=kWarten(s),nx=K.S[K.i+1],an=t&&!t.ok&&t.end>now;
 const haupt=s.w&&!t?['ktan','Timer starten und weiter']:s.t&&!t?['ktan',`Timer starten, ${s.min} Min.`]:['kv',K.i===K.S.length-1?'Fertig gekocht':'Weiter'];
 return`<div class="kkopf r sb"><button class="ic" data-a="kaus" aria-label="Kochmodus schließen, der Stand bleibt">${ico('x')}</button><button class="bare soft" data-a="kliste" aria-label="Alle Schritte ansehen">Schritt ${K.i+1} von ${K.S.length}</button><button class="ic" data-a="kliste" aria-label="Alle Schritte ansehen">${ico('liste')}</button></div>
 <div class="kbalken" aria-hidden="true">${K.S.map((x,j)=>`<i class="${kFarbe[x.p%4]} ${j<K.i?'war':j===K.i?'ist':''}"></i>`).join('')}</div><div class="kzeiten">${kTimerLeiste()}</div>
 <div class="kinhalt ks" aria-live="polite">${P.length>1?`<p class="kger ${kFarbe[s.p%4]}">${kName(s.p)}</p>`:''}
 ${w?`<p class="kwarte">${ico('uhr')}<span>Noch warten: <b id="kwart">${uhr(w)}</b></span></p>`:''}<h1>${esc(s.text)}</h1>${s.tipp?`<p class="ktipp">${esc(s.tipp)}.</p>`:''}
 ${s.m?.length?`<ul class="kzut">${s.m.map(([a,q])=>`<li><span>${esc(iname(a))}</span><span class="kq">${kMenge(a,q)}</span></li>`).join('')}</ul>`:''}
 ${an?`<div class="kring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><circle class="lauf" cx="60" cy="60" r="54" pathLength="100" stroke-dasharray="100" style="stroke-dashoffset:${100*(1-Math.max(0,t.end-now)/t.dur)}" transform="rotate(-90 60 60)"/></svg><div><b data-t="${K.T.indexOf(t)}">${uhr(t.end-now)}</b><small>${esc(t.name)}</small></div></div><div class="r kknopf"><button data-a="ktplus" data-j="${K.T.indexOf(t)}">+1 Min.</button><button data-a="ktweg" data-j="${K.T.indexOf(t)}">Stoppen</button></div>`:(s.w||s.t)&&!t?`<p class="kdauer">${ico('uhr')}${s.min} Minuten${s.w?', läuft nebenbei':''}</p>`:''}</div>
 <div class="kfuss"><p class="soft knx">${nx?`Danach${nx.p!==s.p?` (${kName(nx.p)})`:''}: ${esc(nx.text.split(/(?<=[.!])\s/)[0])}`:'Das ist der letzte Schritt.'}</p><div class="r">${`<button class="ic kz" data-a="kz" aria-label="Zurück">${ico('l')}</button>`}<button class="go g" data-a="${haupt[0]}">${haupt[1]}</button></div>${(s.w||s.t)&&!t?'<button class="txt mid" data-a="kv">Ohne Timer weiter</button>':''}</div>`}
const kListe=()=>`<div class="kkopf r sb"><button class="ic" data-a="kliste" aria-label="Zurück zum Schritt">${ico('l')}</button><b>Alle Schritte</b><span style="width:44px"></span></div><div class="kinhalt"><section class="card klist">${K.S.map((s,j)=>`<button class="row ${j<K.i?'war':''}" data-a="kgeh" data-j="${j}" ${j===K.i?'aria-current="step"':''}><i class="${kFarbe[s.p%4]}">${j<K.i?ico('ok'):j+1}</i><span class="g">${esc(s.text)}${s.w||s.t?`<small>${s.min} Min.${s.w?', nebenbei':''}</small>`:''}</span></button>`).join('')}</section><button class="txt bad mid" data-a="kabbruch">Kochen abbrechen</button></div>`;
function kEnde(){const P=kTopfe();return`<div class="kkopf r sb"><button class="ic" data-a="kz" aria-label="Zurück zum letzten Schritt">${ico('l')}</button><span></span><span style="width:44px"></span></div><div class="kzeiten">${kTimerLeiste()}</div><div class="kinhalt"><h1>Fertig gekocht</h1>${P.some(p=>p.c>1)?'<p class="soft">Füll den Rest in Dosen, lass ihn kurz abkühlen und stell ihn spätestens nach zwei Stunden kalt.</p>':''}
 ${P.map((p,j)=>{const e=p.ent&&!p.nein?p.ent.p:0,rest=Math.max(0,p.n-e),k=Math.max(0,rest-p.fz),f=rest>.4;return`<section class="card"><h2>${esc(rec(p.r).n)}</h2><div class="row">${ti('topf','a')}<span class="g"><b>Gekochte Mahlzeiten</b></span>${kMini(p,j)}</div>${p.ent?`<label class="row">${ti('ok','s')}<span class="g"><b>Esse ich jetzt</b></span><input type="checkbox" data-c="kess" data-j="${j}" ${p.nein?'':'checked'}></label>`:''}${f?`<div class="row">${ti('vorrat','k')}<span class="g"><b>Kühlschrank</b><small>${shelf(p.r)?'Hält '+(shelf(p.r)===1?'1 Tag':shelf(p.r)+' Tage'):'Schmeckt nur frisch'}</small></span><span class="big">${bru(k)}</span></div>${freezes(p.r)?`<div class="row">${ti('frost','k')}<span class="g"><b>Tiefkühler</b><small>Hält etwa 3 Monate</small></span><div class="mini">${icb('kfz','minus','Weniger einfrieren',`data-j="${j}" data-n="-1"`)}<span class="big">${bru(p.fz)}</span>${icb('kfz','plus','Mehr einfrieren',`data-j="${j}" data-n="1"`)}</div></div>`:''}`:''}</section>`}).join('')}</div><div class="kfuss"><button class="go g" data-a="kfertig">${P.some(p=>p.ent&&!p.nein)?'Eintragen, guten Appetit':'In den Vorrat'}</button></div>`}
let kListeAuf=false;
function kZeigen(bleib){const b=$('#kb');if(!K)return;const y=bleib?b.querySelector('.kinhalt')?.scrollTop:0;b.innerHTML=kListeAuf&&K.i>=0&&K.i<K.S.length?kListe():K.i<0?kVorbereiten():K.i>=K.S.length?kEnde():kSchrittHtml();b.className=bleib?'':'neu';const x=b.querySelector('.kinhalt');if(x)x.scrollTop=y||0;if(kListeAuf)b.querySelector('[aria-current]')?.scrollIntoView({block:'center'})}
function kGeh(i){K.i=Math.max(-1,Math.min(K.S.length,i));kListeAuf=false;kSel=null;kSpeichern();kZeigen()}

/* ---------- Bedienung ---------- */
const KA={
koche:t=>{const d=t.d||today(),i=+t.i,m=day(d).m[i];if(late(d,m.s)&&m.st==='plan')noch(m.s);const o=flow(11).src[d+'|'+i],j=o?.j,p=j&&rec(m.r).s==='m'?heuteToepfe().find(x=>x.r===m.r&&(!m.i||x.i)):null;kStart(p||{r:m.r,...(m.i&&{i:m.i}),n:m.p,c:1,fz:0,ent:d===today()?{d,i,p:m.p}:null})},
kochab:()=>kStart({r:dr.r,n:dr.n,c:Math.max(1,Math.round(dr.m&&dr.n===dr.n0?+dr.m:dr.n)),fz:dr.fz||0,ent:dr.ent||null,...(dr.cid&&{cid:dr.cid})}),
kauf:()=>kAuf(),kaus:()=>{if(K&&K.i<0){K=null;kSpeichern()}kZu()},
klos:()=>{const O=ordnen(kTopfe());K.P=kTopfe();K.S=O.S;K.beg=Date.now();tonBereit();wach();kGeh(0)},
kv:()=>{const t=kTimer(K.i);if(t&&!t.w&&!t.ok){t.ok=1}kGeh(K.i+1);kLauf()},kz:()=>K.i===0?(K.i=-1,kSpeichern(),kZeigen()):kGeh(K.i-1),kgeh:t=>kGeh(+t.j),kliste:()=>{kListeAuf=!kListeAuf;kZeigen()},
ktan:()=>{const s=K.S[K.i];kTimerAn(K.i);if(s.w)kGeh(K.i+1);else{kSpeichern();kZeigen(1)}},
ktok:t=>{K.T[+t.j].ok=1;kSpeichern();kLauf();kZeigen(1)},ktsel:t=>{kSel=kSel===+t.j?null:+t.j;kZeigen(1)},ktplus:t=>{const x=K.T[+t.j];x.end=Math.max(Date.now(),x.end)+6e4;x.dur+=6e4;delete x.fertig;kSpeichern();kLauf();kZeigen(1)},ktweg:t=>{K.T[+t.j].ok=1;kSel=null;kSpeichern();kLauf();kZeigen(1)},
kmz:t=>{kMenge_(+t.j,+t.n);kSpeichern();kZeigen(1)},
kfz:t=>{const p=kTopfe()[+t.j],r=Math.max(0,p.n-(p.ent&&!p.nein?p.ent.p:0));p.fz=Math.min(r,Math.max(0,p.fz+ +t.n));kSpeichern();kZeigen(1)},
kabbruch:()=>{const alt=K;K=null;kSpeichern();kLauf();kListeAuf=false;kZu();toast('Kochen abgebrochen, nichts eingetragen',()=>{K=alt;kLauf();kAuf()})},
kfertig:()=>{const P=kTopfe(),alt=K,u0=snap(...allKeys(today()),'stock','prep','cooks','offen'),u=()=>u0();u.fest=()=>u0.fest();for(const p of P){const e=p.ent&&!p.nein?p.ent:null,m=e&&day(e.d).m[e.i],passt=m&&m.r===p.r&&m.st==='plan';
  if(p.i){const v=p.n-(passt?e.p:0);if(v>.05)cooked(p.r,v,Math.min(p.fz,v),today(),p.i);if(passt)state(e.d,e.i,'eaten')}else if(passt&&p.n<=e.p+.05)state(e.d,e.i,'eaten');else{cooked(p.r,p.n,Math.min(p.fz,Math.max(0,p.n-(passt?e.p:0))));if(passt)state(e.d,e.i,'eaten')}
  if(p.cid){const k={...G('cooks')};delete k[p.cid];put('cooks',k)}}
 tidy();K=null;kSpeichern();kLauf();kZu();if(tab!=='heute')go('heute');const v=P.reduce((a,p)=>a+Math.max(0,p.n-(p.ent&&!p.nein?p.ent.p:0)),0);toast(P.some(p=>p.ent&&!p.nein)?'Guten Appetit'+(v>.4?`, ${por(v)} im Vorrat`:''):`Im Vorrat: ${por(v)}`,u)}
};
document.addEventListener('change',e=>{const t=e.target,x=t.dataset;if(!K)return;if(x.c==='kan'){K.P[+x.j].an=t.checked?1:0;kSpeichern();kZeigen(1)}if(x.c==='kleg'){t.checked?K.leg[x.id]=1:delete K.leg[x.id];kSpeichern()}if(x.c==='kess'){const p=kTopfe()[+x.j];p.nein=t.checked?0:1;p.fz=Math.min(p.fz,Math.max(0,p.n-(p.nein?0:p.ent.p)));kSpeichern();kZeigen(1)}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&K){wach();kSekunde()}});
document.addEventListener('keydown',e=>{if(!$('#kd')?.open||!K||K.i<0||/INPUT|BUTTON/.test(e.target.tagName)&&e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;if(e.key==='ArrowRight'&&K.i<K.S.length)KA.kv();if(e.key==='ArrowLeft')KA.kz()});
// Beim Öffnen der App: Hat das Handy die App mitten im Kochen beendet, geht es genau dort weiter.
function kWeiter(){kLaden();if(!K)return;if(K.i<0){K=null;kSpeichern();return}kLauf();if(!K.zu&&Date.now()-K.am<36e5)kAuf()}
