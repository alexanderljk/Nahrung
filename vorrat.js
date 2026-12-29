// Nahrung: Angebrochenes aufbrauchen und Ersatz, wenn es im Laden etwas nicht gibt

/* ========== Angebrochenes ========== */
const HATS=(id,a)=>(rec(id).i||[]).some(([x])=>x===a||MAKE[x]?.some(y=>y[0]===a));
const halt_=n=>n<-1?`seit ${-n} Tagen drüber, prüf es lieber`:n===-1?'gestern hätte es weg sollen':n===0?'heute aufbrauchen':n===1?'noch bis morgen gut':`noch ${n} Tage gut`;
// Kommt es im Plan noch rechtzeitig dran? {d, r} der ersten Mahlzeit, sonst null
function restPlan(x,J){let q=0,erst=null;for(const k of[...J].sort((a,b)=>a.d<b.d?-1:1)){if(k.d>x.bis||k.d<today())continue;for(const[a,m]of zerlegt(k))if(a===x.id){q+=m;erst??={d:k.d,r:k.r}}}return q>=x.q*.5?erst:null}
function restRow(x,J){const p=restPlan(x,J);return`<button class="row" data-a="rest" data-r="${esc(x.id)}">${ti(x.n<0?'x':'uhr',x.n<1?'m':'k')}<span class="g"><b>${esc(iname(x.id))}</b><small>${level(x.id,x.q)}, <span class="${x.n<0?'bad':''}">${halt_(x.n)}</span>${p?`<br><span class="tag">Kommt ${wd(p.d)} in „${esc(rec(p.r).n)}“</span>`:''}</small></span>${ico('r')}</button>`}
const restKarte=()=>{const L=offenL();if(!L.length)return'';const{J}=flow(9);return`<section class="card"><h2>Angebrochen</h2>${L.map(x=>restRow(x,J)).join('')}</section>`};
// Auf „Heute“ steht höchstens eins, und nur, wenn es bald weg muss und noch in keinem Gericht vorkommt
function restHeute(){const L=offenL().filter(x=>x.n<=2&&x.n>=-1);if(!L.length)return'';const{J}=flow(5),x=L.find(x=>!restPlan(x,J));return x?`<section class="card r restk">${ti('uhr','k')}<div class="g"><b>${esc(iname(x.id))} ist angebrochen</b><small>${level(x.id,x.q)}, ${halt_(x.n)}</small></div><button data-a="rest" data-r="${esc(x.id)}">Aufbrauchen</button></section>`:''}
// Passende Gerichte und wo sie in den Plan kommen. Ganze Töpfe werden getauscht, damit nichts Halbes übrig bleibt.
function restIdeen(x){const O=[],hat=new Set,bis=x.n<0?add(today(),1):x.bis,B=blocks().filter(b=>b.j&&!b.j.x&&b.j.d<=bis&&!b.at.some(y=>y.m.i)&&!HATS(b.r,x.id)),selbst=b=>b.at.some(y=>y.m.u===1)?20:0;
 for(const b of B)andere(b).forEach((r,k)=>{if(HATS(r,x.id))O.push({r,b,k:k+selbst(b)})});const L=O.sort((a,b)=>a.k-b.k).filter(o=>!hat.has(o.r)&&hat.add(o.r)).slice(0,4);
 const R=recs(),neben_=[];for(const id in R)if(R[id].s!=='m'&&HATS(id,x.id)&&neben_.length<2)for(let j=0;j<=Math.max(0,diff(today(),bis));j++){const s=add(today(),j),i=day(s).m.findIndex(m=>m.s===R[id].s&&m.st==='plan'&&!m.o&&m.r!==id);if(i>=0&&!(j===0&&late(s,R[id].s))){neben_.push({r:id,s,i});break}}
 const c=cfg(),t=G('taste'),neu=B.length?Object.keys(CAT).filter(id=>rec(id).s==='m'&&!t[id]&&HATS(id,x.id)&&allowed(rec(id),c)).sort((a,b)=>cover(rec(b)).x-cover(rec(a)).x).slice(0,2).map(r=>({r,b:B.find(b=>!selbst(b))||B[0],neu:1})):[];return[...L,...neben_,...neu]}
function restSheet(){const x=offenL().find(y=>y.id===dr.id);if(!x)return close();const p=restPlan(x,flow(9).J),L=dr.L=restIdeen(x);
 sheet(hd(`${esc(iname(x.id))} aufbrauchen`,`${level(x.id,x.q)}, ${x.seit===today()?'heute':x.seit===add(today(),-1)?'gestern':'am '+D(x.seit).toLocaleDateString('de-DE',{day:'numeric',month:'long'})} angebrochen, ${halt_(x.n)}`)
 +(p?`<section class="card r">${ti('ok','s')}<p class="g">Kommt ${wd(p.d)} in „${esc(rec(p.r).n)}“. Du musst nichts tun.</p></section>`:'')
 +(L.length?`<section class="card"><h2>${p?'Oder in ein anderes Gericht':'Damit kochen'}</h2>${L.map((o,j)=>{const f=cover(rec(o.r)).miss.length,wann=o.b?when(o.b.at[0]):when({s:o.s,m:day(o.s).m[o.i]}).replace(/ Abend$/,rec(o.r).s==='f'?' früh':''),statt=o.b?rec(o.b.r).n:title(day(o.s).m[o.i]);return row('rnimm',ti(rec(o.r).s==='m'?'topf':rec(o.r).s,rec(o.r).s==='m'?'a':rec(o.r).s),esc(rec(o.r).n),`${up1(wann)} statt ${esc(statt)}<br>${o.neu?'Neu für dich, ':''}${f?(f===1?'1 Zutat fehlt':f+' Zutaten fehlen'):'alles da'}`,ico('r'),`data-j="${j}"`)}).join('')}</section>`:p?'':'<p class="soft">Von deinen Gerichten passt gerade keins mehr rechtzeitig in den Plan.</p>')
 +`<section class="card">${row('rleer',ti('x','k'),'Ist schon leer oder weg','Kommt aus dem Vorrat',ico('r'))}${x.n<=1?row('rgut',ti('ok','s'),'Ist noch gut','Dann fragt die App erst in zwei Tagen wieder',ico('r')):''}</section>`)}

/* ========== Mag ich nicht ========== */
// Was ändert sich dadurch an deinen Gerichten?
function neinWirkung(id,m){const N={[id]:m},t=G('taste'),L=Object.keys(CAT).filter(k=>t[k]!==-1&&CAT[k].i.some(([a])=>a===id||MAKE[a]?.some(y=>y[0]===id))).map(k=>anpassen(k,CAT[k],N)),z=L.filter(x=>x.zu).length,o=L.filter(x=>x.ohne).length,g=n=>n===1?'einem Gericht':n+' Gerichten';return[o&&`Fällt in ${g(o)} weg`,z&&`${z===1?'ein Gericht kommt':z+' Gerichte kommen'} nicht mehr vor`].filter(Boolean).join(', ').replace(/^./,c=>c.toUpperCase())||'Kommt gerade in keinem Gericht vor'}
const neinTreffer=()=>{const q=(dr.q||'').trim().toLowerCase(),N=cfg().nein,I=ings();if(!q){const L=(dr.r?rec(dr.r).i.map(x=>x[0]):['cherry','cucumber','avocado','pepper','onion','broc','spin','feta','tuna']).filter(a=>!N[a]&&I[a]&&!MAKE[a]);return L.length?`<div class="chips">${L.map(a=>`<button data-a="neinan" data-r="${esc(a)}">${esc(short(a))}</button>`).join('')}</div>`:''}
 const L=Object.keys(I).filter(a=>I[a][5]&&!N[a]&&!MAKE[a]&&(I[a][0].toLowerCase().includes(q)||(SYN[a]||'').split('|').some(w=>w.startsWith(q)))).slice(0,8);return L.length?`<div class="chips">${L.map(a=>`<button data-a="neinan" data-r="${esc(a)}">${esc(short(a))}</button>`).join('')}</div>`:'<p class="soft">Kenne ich nicht.</p>'};
function neinSheet(stay){const N=cfg().nein,L=Object.keys(N).filter(a=>ings()[a]);sheet(hd('Mag ich nicht','Die App lässt es in den Rezepten weg. Gerichte, bei denen es die Hauptsache ist, kommen nicht mehr vor.')
 +(L.length?`<section class="card nein">${L.map(a=>`<div><div class="row"><span class="g"><b>${esc(iname(a))}</b><small>${neinWirkung(a,N[a])}</small></span>${icb('neinweg','x',esc(short(a))+' wieder erlauben',`data-r="${esc(a)}"`)}</div>${ROH[a]?`<div class="seg">${[['r','Nur nicht roh'],['n','Gar nicht']].map(([k,t])=>`<button data-a="neinart" data-r="${esc(a)}" data-v="${k}" aria-pressed="${N[a]===k}">${t}</button>`).join('')}</div>`:''}</div>`).join('')}</section>`:'')
 +`<input id="nq" data-c="nq" type="search" placeholder="Was magst du nicht?" aria-label="Zutat suchen, die du nicht magst" autocomplete="off" value="${esc(dr.q||'')}"><div id="nres">${neinTreffer()}</div><button class="go" data-a="close">Fertig</button>`,stay)}
// Speichern und den Plan nur dort ändern, wo ein Gericht jetzt wegfällt
function neinSetzen(N){freeze();const u=snap('settings',...weekKeys());saveCfg({nein:N});const zu=[0,1,2,3,4,5,6].some(j=>day(add(today(),j)).m.some(m=>m.st==='plan'&&!m.o&&!m.u&&rec(m.r).zu));if(zu)regen('sanft');else tidy();dr.q='';render();neinSheet(1);return u}
document.addEventListener('input',e=>{if(e.target.dataset.c==='nq'){dr.q=e.target.value;$('#nres').innerHTML=neinTreffer()}});

/* ========== „Gab es nicht“ ========== */
// Für welche Mahlzeiten wird die Zutat gerade eingekauft? [{r, at:[{s,i,m}]}]
function wofuer(id){const[n,mo]=sp(),end=add(today(),n),{src,J}=flow(n+7),o={};for(const q in src){const x=src[q],k=x?.j;if(!k||k.d>end||(k.d===end&&!mo))continue;const[s,i]=q.split('|'),m=day(s).m[+i];if(!(m.i||rec(m.r).i).some(([a])=>a===id||(MAKE[a]&&zerlegt(k).some(([b])=>b===id)&&MAKE[a].some(y=>y[0]===id))))continue;(o[m.r]??={r:m.r,j:k,at:[]}).at.push({s,i:+i,m})}return Object.values(o)}
// Name der Variante: „Pesto-Nudeln mit Hähnchen“ wird zu „Pesto-Nudeln mit Tofu“
const RUF={chick:'Hähnchen',beef:'Hack',strips:'Rind',salmon:'Lachs',tuna:'Thunfisch',tofu:'Tofu',egg:'Ei',pasta:'Nudeln',rice:'Reis',broc:'Brokkoli',sweet:'Süßkartoffeln',potato:'Kartoffeln',spin:'Spinat',feta:'Feta',zucc:'Zucchini',noodles:'Mie-Nudeln',apple:'Apfel',banana:'Banane',mango:'Mango',chickpea:'Kichererbsen',cherry:'Tomaten',carrot:'Karotten',peas:'Erbsen',pepper:'Paprika',avocado:'Avocado',cucumber:'Gurke',beans:'Bohnen',corn:'Mais',mozz:'Mozzarella',gouda:'Gouda',parm:'Parmesan',skyr:'Skyr',quark:'Quark',cream:'Sahne',coco:'Kokosmilch',cottage:'Frischkäse',lentil:'Linsen',couscous:'Couscous',gnocchi:'Gnocchi',wrap:'Wraps',bread:'Brot',bacon:'Speck'},ruf=id=>RUF[id]||short(id);
function variante(r,id,b){const o=rec(r),a=RUF[id],n=b&&a&&o.n.includes(a)?o.n.replace(a,ruf(b)):`${o.n} ${b?'mit '+ruf(b):'ohne '+ruf(id)}`,L=new Map,tu=(x,q)=>L.set(x,(L.get(x)||0)+q),wie=o.wie||r;
 for(const[x,q]of o.i){const T=MAKE[x]&&MAKE[x].some(y=>y[0]===id)?MAKE[x].map(([y,w])=>[y,w*q]):[[x,q]];for(const[y,w]of T)y===id?b&&tu(b,swapQ(id,w,b)):tu(y,w)}
 const nid='v'+hash(wie+[...L].join()).toString(36);if(!rec(nid).i.length){put('recipes',{...G('recipes'),[nid]:{n:n.slice(0,60),s:o.s,t:o.t||20,d:o.d,i:[...L].map(([x,q])=>[x,+(+q).toFixed(2)]),once:1,wie}});put('taste',{...G('taste'),[nid]:-1})}return nid}
// Nebensache: kein Fleisch, keine Beilage und nur wenige Kalorien
const neben_=(r,id)=>{const L=rec(r).i,k=nut(L).k,x=L.find(y=>y[0]===id);return!!x&&!GR[0].includes(id)&&!GR[1].includes(id)&&nut([x]).k<k*.22};
// Was im Laden fast dasselbe ist, zählt einfach als dieselbe Zutat
const GLEICH={chick:'Putenbrust',beef:'Putenhack',salmon:'Frischer Lachs',spin:'Frischer Spinat',tom:'Passierte Tomaten',cream:'Schlagsahne',beans:'Weiße oder schwarze Bohnen',gouda:'Emmentaler',peas:'Erbsen aus der Dose'};
const imWagen=(id,q)=>(sicher()[id]||0)+(G('cart')[id]||0)>=q*.7;
function ersatz(id,W){const o=W[0]?.r;return alike(id).filter(b=>!['bacon','onion','tom'].includes(b)&&!W.some(w=>HATS(w.r,b))).map(b=>({b,q:W.reduce((s,w)=>s+w.at.reduce((t,x)=>t+swapQ(id,(rec(w.r).i.find(y=>y[0]===id)||[0,typ(id)])[1],b)*x.m.p,0),0)})).map(x=>({...x,da:imWagen(x.b,x.q)})).sort((x,y)=>y.da-x.da||(roh(y.b)===roh(id))-(roh(x.b)===roh(id))).slice(0,GLEICH[id]?3:4)}
function fehltSheet(){const id=dr.id,W=dr.W=wofuer(id),E=ersatz(id,W),minor=W.length&&W.every(w=>neben_(w.r,id)),st={...sicher()},C=G('cart');for(const k in C)st[k]=(st[k]||0)+C[k];
 dr.T=[];for(const w of W){const m=rec(w.r).s==='m',b={r:w.r,j:w.j,at:w.at},L=(m?andere(b):list_(rec(w.r).s).filter(r=>r!==w.r)).filter(r=>!HATS(r,id)).map((r,k)=>{const n=w.at.reduce((s,x)=>s+x.m.p,0),f=rec(r).i.flatMap(([a,q])=>MAKE[a]?MAKE[a].map(([c,z])=>[c,z*q]):[[a,q]]).filter(([a,q])=>!basic(a)&&(st[a]||0)<q*n*.7).map(x=>x[0]);return{r,k,f}}).sort((x,y)=>x.f.length*1.5+x.k-y.f.length*1.5-y.k).slice(0,W.length>1?2:3);L.forEach(o=>dr.T.push({...o,w}))}
 const wo=w=>`${esc(rec(w.r).n)} (${w.at.map(when).join(', ')})`;
 sheet(hd(`${esc(iname(id))} gibt es nicht?`,`Geplant für ${und(W.map(wo))}`)
 +(E.length||GLEICH[id]?`<section class="card"><h2>Nimm stattdessen</h2>${GLEICH[id]?row('fgleich',ti('ok','s'),GLEICH[id],'Passt genauso, der Plan bleibt',ico('r')):''}${E.map(x=>row('fers',ti(x.da?'ok':'einkauf',x.da?'s':'f'),esc(iname(x.b)),x.da?'Hast du schon':`Etwa ${rough(x.b,x.q)}${share(x.b,x.q)?', '+share(x.b,x.q):''}`,ico('r'),`data-r="${x.b}"`)).join('')}</section>`:'')
 +(dr.T.length?`<section class="card"><h2>Oder etwas anderes kochen</h2>${dr.T.map((o,j)=>row('ftausch',ti('topf','a'),esc(rec(o.r).n),`${W.length>1?`Statt ${esc(rec(o.w.r).n)}<br>`:''}${o.f.length?'Dazu noch: '+(o.f.length>3?o.f.slice(0,3).map(a=>esc(short(a))).join(', ')+' und mehr':und(o.f.map(a=>esc(short(a))))):'Alles da oder schon im Wagen'}`,ico('r'),`data-j="${j}"`)).join('')}</section>`:'')
 +`<section class="card">${minor?row('fohne',ti('minus','k'),'Einfach weglassen','Fällt bei diesem Gericht kaum auf',ico('r')):''}${row('close',ti('einkauf','k'),'Kaufe ich später','Bleibt auf der Liste',ico('r'))}</section>`)}
function fehltFertig(tu,text){const W=dr.W,u=snap('recipes','taste','buy',...new Set(W.flatMap(w=>w.at.map(x=>mk(x.s)))),...weekKeys()),id=dr.id,Y={...G('buy')};delete Y[id];put('buy',Y);tu();tidy();close();render();toast(text+', Liste angepasst',u)}
const VA={
nein:t=>{dr={v:'nein',r:t?.r};neinSheet()},neinan:t=>neinSetzen({...cfg().nein,[t.r]:ROH[t.r]?'r':'n'}),neinart:t=>neinSetzen({...cfg().nein,[t.r]:t.v}),neinweg:t=>{const N={...cfg().nein};delete N[t.r];neinSetzen(N)},
rest:t=>{dr={v:'rest',id:t.r};restSheet()},
rnimm:t=>{const o=dr.L[+t.j],id=dr.id,u=snap('taste',...weekKeys());if(o.neu)put('taste',{...G('taste'),[o.r]:1});if(o.b)setzB(o.b,m=>({s:m.s,r:o.r,p:1,st:'plan',u:1}));else{const d=day(o.s);d.m[o.i]={s:d.m[o.i].s,r:o.r,p:1,st:'plan',u:1};setDay(o.s,d)}tidy();close();render();toast(`${rec(o.r).n} ist eingeplant, ${short(id)} wird aufgebraucht`,u)},
rleer:()=>{const id=dr.id,u=snap('stock','offen'),o={...G('offen')};put('stock',{...G('stock'),[id]:+Math.max(0,(G('stock')[id]||0)-rest(id)).toFixed(2)});delete o[id];put('offen',o);tidy();close();render();toast(iname(id)+' ist aus dem Vorrat',u)},
rgut:()=>{const id=dr.id,u=snap('offen');put('offen',{...G('offen'),[id]:add(today(),2-OFFEN[id])});close();render();toast('Gut, dann noch zwei Tage',u)},
fehlt:t=>{dr={v:'fehlt',id:t.r};fehltSheet()},
fers:t=>{const id=dr.id,b=t.r;fehltFertig(()=>{for(const w of dr.W){const n=variante(w.r,id,b);setzB(w,m=>({...m,r:n,i:undefined,u:1}))}},`${short(b)} statt ${short(id)}`)},
fgleich:()=>{const id=dr.id,u=snap('cart'),x=shop(...sp()).L.find(y=>y.id===id);put('cart',{...G('cart'),[id]:x?.q||ings()[id][4]});close();render();toast(`${GLEICH[id]} ist im Wagen`,u)},
fohne:()=>{const id=dr.id;fehltFertig(()=>{for(const w of dr.W){const n=variante(w.r,id,null);setzB(w,m=>({...m,r:n,i:undefined,u:1}))}},'Ohne '+short(id))},
ftausch:t=>{const o=dr.T[+t.j];fehltFertig(()=>setzB(o.w,m=>({s:m.s,r:o.r,p:1,st:'plan',u:1})),`${rec(o.r).n} statt ${rec(o.w.r).n}`)}
};
