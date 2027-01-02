// Nahrung: Daten, Konto, Plan, Vorrat und Vorschläge
/* ========== Helfer ========== */
const $=q=>document.querySelector(q),copy=o=>JSON.parse(JSON.stringify(o));
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';'),num=v=>+String(v??'').replace(',','.')||0;
const f0=n=>Math.round(n).toLocaleString('de-DE'),f1=n=>(+n).toLocaleString('de-DE',{maximumFractionDigits:1}),f2=n=>(+n).toLocaleString('de-DE',{maximumFractionDigits:2}),raw=n=>String(+(+n).toFixed(2)).replace('.',',');
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const D=s=>{const[a,b,c]=s.split('-');return new Date(+a,b-1,+c)},add=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return iso(d)},today=()=>iso(new Date);
const diff=(a,b)=>Math.round((D(b)-D(a))/864e5),DN=['So','Mo','Di','Mi','Do','Fr','Sa'];
const nice=s=>s===today()?'Heute':s===add(today(),1)?'Morgen':s===add(today(),-1)?'Gestern':DN[D(s).getDay()]+', '+D(s).getDate()+'.'+(D(s).getMonth()+1)+'.';
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(),16777619);return h>>>0};
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};

/* ========== Speicher ==========
   Drei Betriebsarten: 'fb' = Konto über Firebase, 'claude' = in Claude geöffnet, 'gast' = nur dieser Browser.
   Alle Daten liegen als Schlüssel/Wert in S und werden einzeln übertragen. */
const CF=window.NAHRUNG||{},FB=!!(CF.apiKey&&CF.projectId);
const inClaude=!!window.claude?.use;
let S={},mode='gast',ses=null,db=null,ready=false,store='nahrung-gast';const dirty=new Set,busy=new Set;
const G=(k,d={})=>S[k]??d;
const keep=()=>{ls.set(store,S);ls.set(store+'-offen',[...new Set([...dirty,...busy])])};
// stand = {Schlüssel: {t: Zeitstempel des Servers, v: Wert}}: was zuletzt auf dem Server lag. Daran erkennt die App, ob ein anderes Gerät schneller war.
let stand={};const merk=()=>{if(mode!=='gast')ls.set(store+'-stand',stand)};
function open_(name){store=name;S=ls.get(name)||{};stand=mode==='gast'?{}:ls.get(name+'-stand')||{};dirty.clear();busy.clear();if(mode!=='gast')(ls.get(name+'-offen')||[]).forEach(k=>dirty.add(k))}
let planV=0;
function put(k,v){S[k]=copy(v);if(k.startsWith('days-'))planV++;if(mode!=='gast')dirty.add(k);keep();flush(k)}
async function flush(k){const on=mode==='fb'?ses:db;if(mode==='gast'||!on||!ready||busy.has(k)||!dirty.has(k))return;
 busy.add(k);dirty.delete(k);const here=store;let ok=true;
 try{if(mode==='fb')await schreibe(k,here);else await db.doc('app/'+k).set({v:S[k]});net()}catch(e){ok=false;if(here===store)net(e)}
 if(here!==store)return;busy.delete(k);if(!ok){dirty.add(k);setTimeout(()=>flush(k),8000)}keep();if(ok)flush(k);if(fremd&&!typing()){fremd=false;render()}}
/* Schreibt nur, wenn der Server noch den Stand hat, den dieses Gerät kennt. War ein anderes Gerät schneller, lehnt Firestore ab.
   Dann werden beide Stände zusammengeführt und es geht noch mal los. */
let fremd=false;
async function schreibe(k,here){for(let n=0;n<6;n++){const v=copy(S[k]),t=stand[k]?.t;dirty.delete(k);
  try{const r=await api(daten(k)+'?currentDocument.'+(t?'updateTime='+encodeURIComponent(t):'exists=false'),{method:'PATCH',body:{fields:{v:{stringValue:JSON.stringify(v)}}}});if(here===store){stand[k]={t:r?.updateTime,v};merk()}return}
  catch(e){if(here!==store||![400,404,409,412].includes(e.status))throw e;let d=null;try{d=await api(daten(k))}catch(f){if(f.status!==404)throw f}
   if(here!==store)return;if(!d&&t){delete stand[k];continue}
   // Der Server hat gar nichts Neueres und lehnt trotzdem ab: ohne Bedingung schreiben, damit nichts liegen bleibt
   if(!d||t===d.updateTime){if(e.status===404)throw e;const r=await api(daten(k),{method:'PATCH',body:{fields:{v:{stringValue:JSON.stringify(v)}}}});if(here===store){stand[k]={t:r?.updateTime,v};merk()}return}take_(k,JSON.parse(d.fields.v.stringValue),d.updateTime);fremd=true}}
 throw new Error('Abgleich')}
const net=e=>{const n=$('#net');n.hidden=!e;if(e)n.textContent=[403,404].includes(e.status)?'Dein Konto kann noch nichts speichern. Prüf in Firebase die Firestore-Datenbank und die Regeln.':'Keine Verbindung. Änderungen bleiben auf diesem Gerät und werden später übertragen.'};
// Firestore kürzt Nullen am Ende weg, deshalb ohne Z vergleichen
const vorher=(a,b)=>!!a&&!!b&&a.replace('Z','')<b.replace('Z','');
// Übernimmt einen Stand vom Server. Gibt es hier noch nicht übertragene Änderungen, wird zusammengeführt. Meldet, ob sich etwas geändert hat.
function take_(k,v,t){const b=stand[k];if(t&&(b?.t===t||vorher(t,b?.t)))return false;const alt=S[k];S[k]=(dirty.has(k)||busy.has(k))&&alt!==undefined?copy(vereine(b?.v,alt,v,[k])):copy(v);stand[k]={t,v:copy(v)};return!gleich(alt,S[k])}
const typing=()=>/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'')||$('#sh').open;

/* Firebase: Anmeldung (Identity Toolkit) und Datenbank (Firestore) über die offizielle REST-Schnittstelle.
   Jeder Schlüssel aus S liegt als JSON-Text im Dokument nutzer/{Konto}/daten/{Schlüssel}. */
const AUTH='https://identitytoolkit.googleapis.com/v1/accounts:',daten=(k='')=>'https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(CF.projectId)+'/databases/(default)/documents/nutzer/'+encodeURIComponent(ses.id)+'/daten'+(k&&'/'+encodeURIComponent(k));
async function send(url,opt){const x=await fetch(url,opt),t=await x.text();let j=null;try{j=t?JSON.parse(t):null}catch{}
 if(!x.ok){const m=j?.error?.message||j?.error||'Fehler '+x.status,e=new Error(m);e.status=x.status;e.code=String(m).split(/[ :]/)[0];throw e}return j}
const account=(what,body)=>send(AUTH+what+'?key='+encodeURIComponent(CF.apiKey),{method:'POST',headers:{'Content-Type':'application/json','X-Firebase-Locale':'de'},body:JSON.stringify(body)});
async function api(url,{method='GET',body}={}){return send(url,{method,headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)})}
const setSes=j=>{ses={a:j.idToken||j.id_token,r:j.refreshToken||j.refresh_token,x:Date.now()+(+(j.expiresIn||j.expires_in)||3600)*1000,id:j.localId||j.user_id||ses?.id,mail:j.email||ses?.mail};ls.set('nahrung-sitzung',ses)};
// Sitzung abgelaufen: abmelden, aber noch nicht übertragene Änderungen behalten.
function expire(){ls.del('nahrung-sitzung');ses=null;ready=false;if($('#sh').open)close();lg='in';lerr='Bitte melde dich neu an.';render()}
let renewing=null;
async function token(){if(!ses)throw new Error('abgemeldet');if(ses.x-Date.now()>60000)return ses.a;
 renewing??=send('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(CF.apiKey),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:ses.r})}).then(setSes,e=>{if(/^(TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN)$/.test(e.code))expire();throw e}).finally(()=>renewing=null);await renewing;return ses.a}
async function rows(){const out=[];let page='';do{const j=await api(daten()+'?pageSize=300'+(page&&'&pageToken='+encodeURIComponent(page)));for(const d of j?.documents||[])out.push([d.name.split('/').pop(),d.fields?.v?.stringValue,d.updateTime]);page=j?.nextPageToken||''}while(page);return out}
async function pull(first){const here=store,L=await rows();if(here!==store)return false;let neu=false;for(const[k,v,t]of L)try{if(KEYS.test(k)&&take_(k,JSON.parse(v),t))neu=true}catch{}
 if(first&&!L.length&&!Object.keys(S).length){const g=ls.get('nahrung-gast');if(g&&Object.keys(g).length)for(const k in g){S[k]=g[k];dirty.add(k)}}
 ready=true;keep();merk();[...dirty].forEach(flush);return neu}
async function enter(){mode='fb';lerr=lok='';open_('nahrung-'+ses.id);ls.del('nahrung-als-gast');ready=Object.keys(S).length>0;render();
 try{await pull(true);net();online=true;freeze();neuerTag()}catch(e){online=false;if(!ses)return;ready=true;net(e)}render()}
function leave(){ls.del(store);ls.del(store+'-offen');ls.del(store+'-stand');ls.del(store+'-tage');gesichert='';ls.del('nahrung-sitzung');ses=null;mode='gast';store='nahrung-gast';S={};lg='in';lerr=lok='';dirty.clear();busy.clear();ready=false;tab='heute';if($('#sh').open)close();net();render()}
const guest=()=>{mode='gast';open_('nahrung-gast');ready=true;freeze();neuerTag();render()};
const BAD='E-Mail oder Passwort stimmt nicht.';
const MSG={INVALID_LOGIN_CREDENTIALS:BAD,EMAIL_NOT_FOUND:BAD,INVALID_PASSWORD:BAD,INVALID_EMAIL:'Diese E-Mail-Adresse ist ungültig.',EMAIL_EXISTS:'Für diese E-Mail gibt es schon ein Konto. Melde dich an.',WEAK_PASSWORD:'Das Passwort ist zu schwach. Nimm ein längeres.',PASSWORD_DOES_NOT_MEET_REQUIREMENTS:'Das Passwort erfüllt die Vorgaben nicht. Nimm ein längeres mit Zahlen und Zeichen.',TOO_MANY_ATTEMPTS_TRY_LATER:'Zu viele Versuche. Warte kurz.',USER_DISABLED:'Dieses Konto ist gesperrt.',ADMIN_ONLY_OPERATION:'Neue Konten sind gerade ausgeschaltet.',OPERATION_NOT_ALLOWED:'Die Anmeldung per E-Mail ist in Firebase noch nicht eingeschaltet.',CONFIGURATION_NOT_FOUND:'Authentication ist in Firebase noch nicht eingerichtet.'};
const why=e=>MSG[e.code]||(e.status?'Das hat nicht geklappt: '+e.message:'Keine Verbindung. Prüf dein Internet und versuch es noch mal.');

/* Claude-Datenbank */
async function connect(){mode='claude';open_('nahrung-claude');const slow=setTimeout(()=>{ready=true;net({});render()},10000);
 try{const d=await claude.use('db');if(!d)return;d.collection('app').onSnapshot(s=>{if(s.metadata?.fromCache)return;clearTimeout(slow);s.docs.forEach(x=>take_(x.id,x.data().v));const neu=!db;db=d;ready=true;if(neu){freeze();neuerTag()}keep();merk();net();[...dirty].forEach(flush);if(!typing()||!$('#nav').innerHTML)render()},()=>{ready=true;net({});render()})}catch{}}

/* ========== Zutaten und Rezepte ========== */
const ZUT=window.ZUTATEN,MAKE=window.VORKOCHEN,AIS=window.REGALE,CAT={};
for(const id in KATALOG){const[n,s,t,i,d]=KATALOG[id];CAT[id]={n,s,t,d,i:i.split(',').map(x=>{const[a,q]=x.split(' ');return[a,+q]})}}
const DEF={h:'',goal:'',sex:'',age:'',ziel:'zu',kcal:2500,prot:120,act:1.55,sl:'fmas',rest:true,fixf:'',fixs:'',veg:false,nofish:false,nopork:false,nonuts:false,lf:false,sd:0,an:'2026-01-01',fit:true,aus:{},ban:true,auto:true,koch:'',kn:3,kt:'',kan:'',kx:{},ek:'',et:'',nein:{}};
const cfg=()=>{const c={...DEF,...G('settings')};c.mp??=c.rest?2:1;return c},ings=()=>{const o={...ZUT,...G('ings')},p=G('packs');for(const k in p)if(o[k]&&p[k]>0){o[k]=[...o[k]];o[k][4]=p[k]}return o};
const iname=(id,c=cfg())=>{const g=ings()[id];return g?(c.lf&&(g[8]||'').includes('d')?g[0]+' (laktosefrei)':g[0]):'Unbekannte Zutat'};
// Bausteine wie die Bolognese-Soße kann man vorkochen, aber nicht direkt einplanen.
const PARTS={bolo:{n:'Bolognese-Soße',s:'m',t:45,i:MAKE.bolo,part:1,d:'Zwiebeln und Hack in Öl krümelig anbraten. Tomatenmark kurz mitrösten. Tomaten dazu und mindestens 30 Minuten köcheln.'}};
// Fehlt fertige Soße, muss sie mitgekocht werden: Das dauert länger und braucht andere Zutaten.
const ohne=(r,n=1)=>r.i.filter(([a,q])=>MAKE[a]&&batches().reduce((x,b)=>x+(b.r===a&&good(b,today())?b.n:0),0)<q*n-.05).map(x=>x[0]);
const zeit=(r,n=1)=>ohne(r,n).reduce((t,a)=>Math.max(PARTS[a]?.t||45,t+25),r.t||15);
/* ---------- Mag ich nicht ----------
   nein = {Zutat: 'n' gar nicht | 'r' nur nicht roh}. Nebenzutaten fallen weg (steht dann in r.ohne). Lebt ein Gericht davon, kommt es nicht mehr vor (r.zu).
   Gilt für mitgelieferte und vorgeschlagene Rezepte. Eigene bleiben, wie man sie geschrieben hat. ROH = wo die Zutat roh ins Essen kommt. */
const ROH={cherry:'burgerbowl couscousb doener burger avotoast',onion:'doener',pepper:'wraps',carrot:'pbnoodles salmonbowl',apple:'quarkapple',garlic:'chpotato doener'};
const TRAEGT=['tom','coco','pesto','curry','bolo','cream','lentil'],stoert=(id,a,N)=>N[a]==='n'||(N[a]==='r'&&(ROH[a]||'').split(' ').includes(id));
function haupt(r,a){const I=ings(),k=L=>L.reduce((x,[b,q])=>{const g=I[b];return x+(g?g[2]*(/^(g|ml)$/.test(g[1])?q/100:q):0)},0),x=r.i.find(y=>y[0]===a),n=r.n.toLowerCase();return TRAEGT.includes(a)||GR[0].includes(a)||GR[1].includes(a)||(SYN[a]||'').split('|').some(w=>w.length>3&&n.includes(w))||(!!x&&k([x])>=k(r.i)*.22)}
function anpassen(id,r,N){const weg=r.i.filter(([a])=>stoert(id,a,N)).map(x=>x[0]),zu=weg.some(a=>haupt(r,a))||r.i.some(([a])=>MAKE[a]?.some(([b])=>N[b]==='n'&&TRAEGT.concat(GR[0]).includes(b)));return zu?{...r,zu:1}:weg.length?{...r,i:r.i.filter(([a])=>!weg.includes(a)),ohne:weg}:r}
let ang={};
function angepasst(){const N=G('settings').nein;if(!N||!Object.keys(N).length)return{...CAT,...G('ideas')};if(ang.N!==N||ang.I!==S.ideas){ang={N,I:S.ideas,o:{}};const a={...CAT,...G('ideas')};for(const id in a)ang.o[id]=anpassen(id,a[id],N)}return ang.o}
const ALL=()=>({...angepasst(),...G('recipes')}),rec=id=>ALL()[id]||PARTS[id]||{n:'Gelöschtes Rezept',i:[],s:'m',d:''};
const recs=()=>{const a=ALL(),t=G('taste'),own=G('recipes'),o={};for(const id in a)if(!a[id].zu&&(t[id]===1||(own[id]&&t[id]!==-1)))o[id]=a[id];return o};
function nut(list){let k=0,p=0;const I=ings();for(const[id,q]of list){if(MAKE[id]){const n=nut(MAKE[id]);k+=n.k*q;p+=n.p*q;continue}const g=I[id];if(!g)continue;const z=/^(g|ml)$/.test(g[1])?q/100:q;k+=g[2]*z;p+=g[3]*z}return{k,p}}
// Eine Mahlzeit kann vom Rezept abweichen, dann steht die eigene Zutatenliste in e.i.
const items=e=>e.i||rec(e.r).i;
const val=e=>{if(e.o)return{k:+e.k||0,p:+e.pr||0};const n=nut(items(e));return{k:n.k*e.p,p:n.p*e.p}},title=e=>e.o?e.n:rec(e.r).n;
const tags=id=>(ings()[id]?.[8]||''),basic=id=>tags(id).includes('g')||['milk','whey'].includes(id);
const allowed=(r,c)=>!r.zu&&!r.i.some(([a])=>{const t=tags(a);return c.nein?.[a]==='n'||(c.veg&&/[mfp]/.test(t))||(c.nofish&&t.includes('f'))||(c.nopork&&t.includes('p'))||(c.nonuts&&t.includes('n'))});

/* ========== Plan ========== */
const SL={f:'Frühstück',m:'Mittagessen',a:'Abendessen',s:'Snack'},ORD='fmas';
const list_=s=>Object.keys(recs()).filter(id=>recs()[id].s===s).sort();
// Feste, gemischte Reihenfolge: Erst wenn alle Gerichte dran waren, geht es von vorne los. „Neu mischen“ ändert sd.
function turnN(L,n){if(!L.length)return null;const sd=cfg().sd,M=[...L].sort((a,b)=>hash(sd+'x'+a)-hash(sd+'x'+b));/* Lieblinge kommen pro Runde zweimal dran, mit möglichst viel Abstand */if(M.length>2)for(const id of M.filter(lieb))M.splice((M.indexOf(id)+1+Math.floor(M.length/2))%(M.length+1),0,id);return M[((n%M.length)+M.length)%M.length]}
// Bewertungen: noten = {Gericht: 2 gerne öfter | 1 passt so}. „Nicht mehr“ steht wie jedes Nein in taste.
const lieb=id=>G('noten')[id]===2;
const turn=(L,s)=>turnN(L,diff('2026-01-01',s));
/* Haltbarkeit: im Kühlschrank höchstens 3 Tage, Fisch 2, Reis 1 (Verbraucherzentrale, BfR) */
const allIngs=r=>r.i.flatMap(([a])=>MAKE[a]?MAKE[a].map(x=>x[0]):[a]);
// Varianten (z. B. mit Tofu statt Hähnchen) halten so lange wie das Original: wie
const grund=id=>rec(id).wie||id,fresh=id=>NUR_FRISCH.includes(grund(id)),freezes=id=>EINFRIERBAR.includes(grund(id));
function shelf(id){if(fresh(id))return 0;const a=allIngs(rec(id));return a.includes('rice')?1:a.some(z=>tags(z).includes('f'))?2:3}
// Wie ähnlich sind zwei Gerichte? 1 = fast dasselbe. Fleisch, Fisch und Soße zählen am meisten, Gewürze und Beilagen aus dem Schrank gar nicht.
let aeh={};
function kern(id){const r=rec(id);return new Map(allIngs(r).filter(a=>!basic(a)).map(a=>[a,roh(a)||/[mf]/.test(tags(a))?2.5:tags(a).includes('g')?0:1]))}
function aehnl(a,b){if(a===b)return 1;const k=a<b?a+'|'+b:b+'|'+a;if(aeh.v!==S.recipes||aeh.w!==S.ideas||aeh.n!==S.settings?.nein)aeh={v:S.recipes,w:S.ideas,n:S.settings?.nein};if(k in aeh)return aeh[k];const A=kern(a),B=kern(b),w=M=>[...M.values()].reduce((x,y)=>x+y,0),g=[...A].reduce((x,[i,q])=>x+(B.has(i)?q:0),0),soss=rec(a).i.some(([z])=>MAKE[z]&&rec(b).i.some(([y])=>y===z));return aeh[k]=soss?1:g/Math.max(1,Math.min(w(A),w(B)))}
const reach=id=>freezes(id)?7:shelf(id);
// Wie viele Mahlzeiten ein Topf im Plan wirklich hergibt: höchstens eine pro Tag, also zählt, wie lange genug Gerichte halten.
const twoMains=()=>cfg().sl.includes('m')&&cfg().sl.includes('a');
function potSize(){const c=cfg(),L=list_('m'),two=twoMains();for(let n=c.mp;n>1;n--){const need=two&&n===2?1:n-1,P=L.filter(id=>reach(id)>=need);if(P.length>=(two&&n>2?3:2))return{n,P}}return{n:1,P:L}}
let topf={};
/* ---------- Kochtage ----------
   koch: 'flex' = so oft pro Woche (kn), gerechnet ab kan. Verschiebt man einen Termin, rücken alle folgenden mit.
         'tage' = feste Wochentage (kt), einzelne Ausnahmen in kx. '' oder 'frei' = wie es kommt, mp Mahlzeiten pro Topf.
   Gekocht wird fürs Abendessen am Kochtag und für alles bis zum Mittag des nächsten. */
const KABST={1:[0],2:[0,3],3:[0,2,5],4:[0,2,4,5],5:[0,1,3,4,6]};
const mitTagen=()=>{const c=cfg();return c.koch==='flex'||(c.koch==='tage'&&!!c.kt)},kSlot=()=>cfg().sl.includes('a')?'a':'m';
function istKoch(s){const c=cfg();if(!mitTagen())return false;if(c.koch==='tage')return c.kx[s]===undefined?c.kt.includes(D(s).getDay()):!!c.kx[s];
 const an=c.kan||c.an,basis=t=>t>=an&&KABST[c.kn].includes(diff(an,t)%7),k=kSlot();return(basis(s)&&!isOut(s,k))||(!isOut(s,k)&&basis(add(s,-1))&&isOut(add(s,-1),k))}
const kochTage=(n=14,ab=today())=>Array.from({length:n},(_,j)=>add(ab,j)).filter(istKoch);
// Alle Hauptmahlzeiten zu Hause, die ein Kochtag versorgt
function versorgt(d0){const c=cfg(),k=kSlot(),L=[];for(let j=0;j<9;j++){const d=add(d0,j);for(const x of['m','a']){if(!c.sl.includes(x)||(!j&&x!==k))continue;if(j&&x===k&&istKoch(d))return L;if(!isOut(d,x))L.push({d,x,j})}}return L}
// Verteilt die Gerichte G auf die Mahlzeiten L: keins zweimal am Tag, keins länger als es hält
function verteile(G_,L,schon,fest=[]){const n={},o=[],tag=schon&&L[0]?{[L[0].d]:[schon]}:{};let miss=0,eis=0;fest.forEach((r,i)=>{if(r){n[r]=(n[r]||0)+1;(tag[L[i].d]??=[]).push(r)}});for(const[i,x]of L.entries()){if(fest[i]){o.push(fest[i]);continue}const g=G_.filter(r=>reach(r)>=x.j&&!(tag[x.d]||[]).includes(r)&&(n[r]||0)<5).sort((a,b)=>(n[a]||0)-(n[b]||0)||reach(a)-reach(b))[0];if(!g){miss++;o.push(null);continue}n[g]=(n[g]||0)+1;(tag[x.d]??=[]).push(g);if(x.j>shelf(g))eis++;o.push(g)}return{o,miss,eis}}
// Wählt für einen Kochtag ein bis drei Gerichte: möglichst alles versorgt, lange nicht dran gewesen, und zuerst, was schon eingekauft ist
function gerichte(L,letzte,nr,schon){const P=list_('m').filter(id=>!fresh(id)&&reach(id)>0),alt=id=>(letzte[id]??-9)-(lieb(id)?1.5:0),R_=P.map((_,i)=>turnN(P,i+nr*2)),C=[...new Set([...R_,...P])].sort((a,b)=>alt(a)-alt(b)).slice(0,12),zwei=L.some((x,i)=>L[i+1]?.d===x.d),k=Math.min(C.length,L.length>8?3:zwei||L.length>3?2:1);let best=null;
 const preis=G_=>{const v=verteile(G_,L,schon);return v.miss*10+v.eis*.35+G_.reduce((a,r)=>a+C.indexOf(r)*.5+(nr-(letzte[r]??-9)<2?4:0),0)+(k>1?aehnl(G_[0],G_[1])*4:0)};
 (function geh(i,G_){if(G_.length===k){const p=preis(G_);if(!best||p<best.p)best={p,G:G_};return}for(let j=i;j<C.length;j++)geh(j+1,[...G_,C[j]])})(0,[]);return best?.G||[]}
// Schnelles für Tage, die kein Topf versorgt
const schnell=(d,nicht)=>{const L=list_('m').filter(id=>!nicht.includes(id)).sort((a,b)=>zeit(rec(a))-zeit(rec(b))||hash(d+a)-hash(d+b));return L[hash(d)%Math.max(1,L.filter(id=>zeit(rec(id))<=20).length)]||L[0]||null};
// Was schon im Plan steht, gilt. So ändert sich nach dem Einkaufen nichts mehr von selbst.
let kplan={};
const steht=(d,x)=>{const m=G(mk(d))[d]?.m.find(m=>m.s===x&&!m.ba&&!m.o);return m&&m.st!=='skip'&&(recs()[m.r]||(m.u&&ALL()[m.r]))?m.r:null};
function kochMain(s,sl){const c=cfg(),key=JSON.stringify([c.an,c.sd,c.sl,c.aus,c.koch,c.kn,c.kt,c.kan,c.kx,planV,today(),list_('m'),list_('m').filter(lieb)]);if(kplan.key!==key)kplan={key,s:[c.an,add(today(),-9)].sort()[1]<s?[c.an,add(today(),-9)].sort()[1]:s,o:{},sf:{},letzte:{},nr:0,seit:c.an};
 for(;kplan.s<=s;kplan.s=add(kplan.s,1)){const d=kplan.s;if(istKoch(d)){const L=versorgt(d),schon=kSlot()==='a'&&(steht(d,'m')||kplan.o[d+'m']),fest=L.map(x=>steht(x.d,x.x)),da=[...new Set(fest.filter(Boolean))],reicht=da.length&&(d<today()||!verteile(da,L,schon,fest).miss),G_=reicht?da:[...new Set([...da,...gerichte(L,kplan.letzte,kplan.nr,schon)])],v=verteile(G_,L,schon,fest);L.forEach((x,i)=>{if(v.o[i])kplan.o[x.d+x.x]=v.o[i]});G_.forEach(r=>kplan.letzte[r]=kplan.nr);kplan.nr++}
  for(const x of['m','a'])if(c.sl.includes(x)&&!isOut(d,x)&&!kplan.o[d+x]){kplan.o[d+x]=schnell(d,[kplan.o[d+(x==='m'?'a':'m')],kplan.o[add(d,-1)+x],kplan.o[add(d,1)+'m'],kplan.o[add(d,1)+'a']]);kplan.sf[d+x]=1}}
 return kplan.o[s+sl]}
// Feste Tage oder Rhythmus ändern. Ist der nächste Kochtag noch weit weg, kommt zum Start einer dazu.
function kochSetzen(o){const c={...cfg(),...o},erst=late(today(),kSlot())||hour()>=20?add(today(),1):today(),neu={...o,an:today(),kx:{}};if(c.koch==='flex'&&(o.koch||!c.kan||c.kan<today()))neu.kan=o.kan||erst;saveCfg(neu);if(c.koch==='tage'&&c.kt&&!istKoch(erst)&&!istKoch(add(erst,1)))saveCfg({kx:{[erst]:1}});regen('umbau')}
// Verschiebt den nächsten Kochtag: flexibel rückt alles mit, bei festen Tagen gilt es nur dieses eine Mal
function kochAm(d,statt){const c=cfg(),kx=Object.fromEntries(Object.entries(c.kx).filter(([k])=>k>=today()));if(c.koch==='flex')saveCfg({kan:d,an:today()});else{if(statt&&statt!==d)kx[statt]=0;kx[d]=1;saveCfg({kx,an:today()})}regen('umbau')}
/* Wie es kommt: Neue Tage setzen fort, was im Plan steht. Erst den offenen Topf leer essen, dann das Gericht, das am längsten nicht dran war. */
function main(s,sl){if(mitTagen())return kochMain(s,sl);const c=cfg(),{n,P}=potSize();if(!P.length)return null;const key=[c.sd,n,c.sl,JSON.stringify(c.aus),planV,today(),P,P.filter(lieb)].join('|');if(topf.key!==key)topf={key,s:add(today(),-9),offen:[],zul:{},o:{}};
 for(;topf.s<=s;topf.s=add(topf.s,1)){const d=topf.s,heute=[],alt=!!G(mk(d))[d];topf.offen=topf.offen.filter(p=>p.n>0&&diff(p.d,d)<=reach(p.r));
  const nimm=r=>{const p=topf.offen.find(p=>p.r===r&&p.n>0);if(p)p.n--;else topf.offen.push({r,n:n-1,d});heute.push(r);topf.zul[r]=d};
  const fest=Object.fromEntries(['m','a'].map(x=>[x,steht(d,x)]));
  for(const x of['m','a']){if(!c.sl.includes(x))continue;const vor=topf.offen.find(p=>p.n>0&&!heute.includes(p.r)&&fest.a!==p.r&&fest.m!==p.r)?.r;
   const neu=vor||[...P].filter(r=>!heute.includes(r)&&!(x==='a'&&topf.o[d+'m']===r)&&r!==fest.a&&r!==fest.m).map(r=>({r,z:(topf.zul[r]?diff(topf.zul[r],d):30+hash(c.sd+'x'+r)%9)+(lieb(r)?4:0)-(topf.offen.some(p=>p.n>0&&p.r===r)?20:0)-9*Math.max(0,...[...heute,fest.a].filter(Boolean).map(h=>aehnl(h,r)))})).sort((a,b)=>b.z-a.z||hash(c.sd+a.r)-hash(c.sd+b.r))[0]?.r||P[0];
   topf.o[d+x]=neu;if(fest[x])nimm(fest[x]);else if(!alt&&!isOut(d,x))nimm(neu)}}
 return topf.o[s+sl]??turnN(P,diff('2026-01-01',s))}
// Auswärts essen: aus merkt sich Wochentag und Mahlzeit (z. B. „1m“ = montags mittags). Dafür wird nichts gekocht oder gekauft, nur grob mitgezählt.
const isOut=(s,sl)=>!!cfg().aus[D(s).getDay()+sl],outE=sl=>({s:sl,o:1,w:1,n:'Auswärts essen',k:sl==='m'?750:850,pr:sl==='m'?30:35,p:1,st:'plan'});
// Frühstück und Snack: ein festes für unter der Woche oder der Reihe nach
function neben(s){const c=cfg(),R=recs(),we=[0,6].includes(D(s).getDay()),e=(sl,id)=>id&&c.sl.includes(sl)&&!late(s,sl)?[{s:sl,r:id,p:1,st:'plan'}]:[],F=list_('f'),oF=F.filter(x=>x!==c.fixf);
 return[...e('f',R[c.fixf]&&(!we||!oF.length)?c.fixf:turn(R[c.fixf]?oF:F,s)),...e('s',R[c.fixs]?c.fixs:turn(list_('s'),s))]}
function tpl(s){const c=cfg(),ab=[...c.sl].filter(k=>late(s,k)).join('');
 return fitDay({...(ab&&{ab}),m:[...neben(s),...['m','a'].flatMap(k=>{if(!c.sl.includes(k)||late(s,k))return[];if(isOut(s,k))return[outE(k)];const r=main(s,k);return r?[{s:k,r,p:1,st:'plan',...(mitTagen()&&kplan.sf[s+k]?{sf:1}:{})}]:[]})].sort((a,b)=>ORD.indexOf(a.s)-ORD.indexOf(b.s))},s)}
// Ist die Zeit für diese Mahlzeit heute schon vorbei? Dann wird dafür nichts mehr geplant, gekocht oder eingekauft.
const ENDE={f:12,m:16,a:24,s:24},late=(s,sl)=>s===today()&&new Date().getHours()>=ENDE[sl]&&!(G(mk(s))[s]?.sp||'').includes(sl);
// „Noch nicht gegessen“: sp = Mahlzeiten, die heute trotz der Uhrzeit noch offen sind. Sie werden weiter geplant, gekocht und eingekauft.
const noch=(...L)=>{const s=today(),d=day(s);d.sp=[...new Set((d.sp||'')+L.join(''))].join('');setDay(s,d)};
// Vorbei, aber noch nicht beantwortet: Danach fragt „Heute“, bevor es zur nächsten Mahlzeit geht. Auswärts wird nicht gefragt.
const ungefragt=d=>d.m.map((m,i)=>({m,i})).filter(({m})=>m.st==='plan'&&!m.o&&late(today(),m.s))
/* Portionen ans Tagesziel anpassen: probiert Größen durch und nimmt die beste Mischung.
   Snack und Frühstück ändern sich eher als Hauptgerichte. Fest bleibt, was gegessen, auswärts, abgewandelt, schon vorgekocht oder selbst eingestellt (ps) ist. */
const ANTEIL={f:.22,m:.3,a:.3,s:.18},STUFEN=[.75,1,1.25,1.5],ZAEH={f:.08,m:.12,a:.12,s:.05};
// Hat man erst später am Tag angefangen (ab: Mahlzeiten, die da schon vorbei waren), zählt nur der Rest des Tages.
function goal(d){const c=cfg(),all=[...c.sl].reduce((a,k)=>a+ANTEIL[k],0),off=[...c.sl].filter(k=>d.ab?.includes(k)&&!d.m.some(m=>m.s===k)).reduce((a,k)=>a+ANTEIL[k],0);return c.kcal*(1-off/all)}
function fitDay(d,s,src={}){const c=cfg();if(!c.fit)return d;const Z=goal(d),P=c.prot*Z/c.kcal,free=[];let k0=0,p0=0;
 d.m.forEach((m,i)=>{if(m.st==='skip'&&!m.au)return;const o=src[s+'|'+i],v=val(m),one=val({...m,p:1});
  if(m.o||m.i||m.ps||m.st==='eaten'||late(s,m.s)||(o&&(o.k==='k'||o.k==='t'||o.j?.x))||free.length>5){if(m.st!=='skip'){k0+=v.k;p0+=v.p}}else free.push({i,s:m.s,k:one.k,p:one.p,o:m.s==='s'?[.5,...STUFEN,...(m.u?[]:[0])]:STUFEN})});
 if(!free.length)return d;let best=1e9,pick=null;(function go(n,k,p,strafe,set){if(strafe>=best)return;if(n===free.length){const x=Math.max(0,Math.abs(k-Z)/Z-.02)+Math.max(0,.9-p/P)*.15+strafe;if(x<best){best=x;pick=set}return}const f=free[n];for(const q of f.o)go(n+1,k+f.k*q,p+f.p*q,strafe+Math.abs(q-1)*ZAEH[f.s],[...set,q])})(0,k0,p0,0,[]);
 free.forEach((f,n)=>{const m=d.m[f.i],q=pick[n];if(q){m.p=q;m.st='plan';delete m.au}else{m.p=1;m.st='skip';m.au=1}});return d}
// Hält den Plan der nächsten zwei Wochen in Ordnung: nichts doppelt am Tag, Kalorien nah am Ziel
function tidy(){unique();reste();if(!cfg().fit)return;const{src}=flow(14);for(let j=0;j<14;j++){const s=add(today(),j);if(!G(mk(s))[s])continue;const a=JSON.stringify(G(mk(s))[s].m),d=fitDay(day(s),s,src);if(JSON.stringify(d.m)!==a)setDay(s,d)}}
/* Reste zuerst: Fertige Portionen im Kühlschrank kommen auf die nächsten freien Hauptmahlzeiten, solange sie gut sind.
   Selbst Ausgesuchtes (u) und Auswärtiges bleibt. re merkt sich das verdrängte Gericht: Ist der Rest doch weg, kommt es zurück. */
function reste(){let{src}=flow(5);for(let j=0;j<5;j++){const s=add(today(),j);if(!G(mk(s))[s])continue;const d=day(s);let x=0;d.m.forEach((m,i)=>{if(!m.re||m.st!=='plan'||m.u||src[s+'|'+i]?.k==='k')return;const neu=[m.re,main(s,m.s),...list_('m')].find(r=>recs()[r]&&!d.m.some((q,k)=>k!==i&&q.r===r));if(neu){m.r=neu;m.p=1}delete m.re;x=1});if(x)setDay(s,d)}
 for(let n=0;n<8;n++){const F=flow(5),b=F.pool.filter(b=>b.l==='k'&&b.left>=.7&&!b.tot&&rec(b.r).s==='m'&&!rec(b.r).part&&lasts(b)>=0&&G('taste')[b.r]!==-1).sort((a,c)=>lasts(a)-lasts(c)).find(b=>platz(b,F.src));if(!b)return}}
// Legt eine Portion von b auf die beste freie Mahlzeit. Lieber dort, wo für das andere Gericht noch nichts eingekauft ist.
function platz(b,src){const C=[];for(let j=0;j<=lasts(b);j++){const s=add(today(),j),d=day(s);if(d.m.some(m=>/[ma]/.test(m.s)&&m.r===b.r&&m.st!=='skip'&&!m.o))continue;d.m.forEach((m,i)=>{if(/[ma]/.test(m.s)&&m.st==='plan'&&!m.u&&!m.o&&!m.i&&!late(s,m.s)&&!['k','t'].includes(src[s+'|'+i]?.k))C.push({s,i,r:m.r,da:cover(rec(m.r)).x>=.5})})}
 const c=C.sort((x,y)=>x.da-y.da||(x.s<y.s?-1:x.s>y.s?1:x.i-y.i))[0];if(!c)return false;const d=day(c.s);d.m[c.i]={s:d.m[c.i].s,r:b.r,p:b.left<=1.5?+b.left.toFixed(2):1,st:'plan',re:c.r};setDay(c.s,d);
 if(c.da){const Q=line_(add(c.s,1),5);if(!Q.some(x=>x.m.r===c.r)){const z=Q.find(x=>!x.m.u&&!x.m.o&&!x.m.i&&!x.m.re&&!['k','t'].includes(src[x.s+'|'+x.i]?.k)&&cover(rec(x.m.r)).x<.5);if(z){const e=day(z.s);e.m[z.i]={s:e.m[z.i].s,r:c.r,p:1,st:'plan'};setDay(z.s,e)}}}return true}
// „Nicht mehr“: raus aus den Rezepten und aus dem Plan. Was schon gekocht ist, bleibt eingeplant.
function raus(id){put('taste',{...G('taste'),[id]:-1});const n={...G('noten')};delete n[id];put('noten',n);const{src}=flow(14);for(let j=0;j<14;j++){const s=add(today(),j);if(!G(mk(s))[s])continue;const d=day(s);let x=0;d.m.forEach((m,i)=>{if(m.re===id)delete m.re;if(m.r!==id||m.o||m.st!=='plan'||['k','t'].includes(src[s+'|'+i]?.k))return;const h=/[ma]/.test(m.s),neu=[h?main(s,m.s):turn(list_(m.s),s),...list_(h?'m':m.s)].find(r=>r&&!d.m.some((q,k)=>k!==i&&q.r===r));if(neu){d.m[i]={s:m.s,r:neu,p:1,st:'plan'};x=1}});if(x)setDay(s,d)}tidy()}
/* ---------- Standardwochen ----------  wochen = {id: {n: Name, t: {Wochentag: [Mahlzeiten]}}} */
function wocheMerken(name){const t={};for(let j=0;j<7;j++){const s=add(today(),j);t[D(s).getDay()]=day(s).m.filter(m=>m.st!=='skip'&&!m.ba&&!m.i&&!m.nz).map(m=>m.o?{s:m.s,o:1,w:m.w,n:m.n,k:m.k,pr:m.pr}:{s:m.s,r:m.r})}const id='w'+Date.now().toString(36)+cnt++;put('wochen',{...G('wochen'),[id]:{n:name,t}});return id}
function wocheNehmen(id){const w=G('wochen')[id];freeze();for(let j=0;j<7;j++){const s=add(today(),j),d=day(s);for(const x of w.t[D(s).getDay()]||[]){if(late(s,x.s)||!cfg().sl.includes(x.s)||(!x.o&&!recs()[x.r]))continue;const i=d.m.findIndex(m=>m.s===x.s&&!m.ba);if(i>=0&&d.m[i].st==='eaten')continue;const n={...x,p:1,st:'plan',u:2};i<0?d.m.push(n):d.m[i]=n}d.m.forEach((m,i)=>{if(m.st==='plan'&&twin(d,i)>=0)m.d2=1});setDay(s,d)}tidy()}
const mk=s=>'days-'+s.slice(0,7),day=s=>copy(G(mk(s))[s]||(s<today()?{m:[]}:tpl(s)));
const setDay=(s,d)=>{d.m.sort((a,b)=>ORD.indexOf(a.s)-ORD.indexOf(b.s));put(mk(s),{...G(mk(s)),[s]:{...(d.ab&&{ab:d.ab}),...((d.sp??G(mk(s))[s]?.sp)&&{sp:d.sp??G(mk(s))[s].sp}),m:d.m}})};
// Hält die nächsten 7 Tage fest, damit neue Rezepte nicht den Plan umwerfen, für den schon eingekauft wurde.
function freeze(){frischInit();if(Object.keys(recs()).length<5)return;const o={};let n=0;for(let j=0;j<7;j++){const s=add(today(),j);if(!G(mk(s))[s]){(o[mk(s)]??={})[s]=tpl(s);n++}}for(const k in o)put(k,{...G(k),...o[k]});if(n>=6)regen('neu');else tidy()}
/* ---------- Woche planen ----------
   Sucht für die freien Hauptmahlzeiten der nächsten 7 Tage eine gute Verteilung. Statt fester Reihenfolge bekommt jede mögliche Woche Minuspunkte:
   zu oft kochen, Extra-Kochtage, halbe Töpfe, zweimal fast dasselbe am Tag, viel einkaufen, Frisches liegen lassen, gerade erst gegessen.
   art: 'mix' = soll anders werden als jetzt, 'sanft' = nur ändern, was sich ändern muss, 'umbau' = andere Kochtage, Gerichte wenn möglich behalten, 'neu' = ohne Vorgeschichte.
   Fest bleibt: gegessen, auswärts, selbst ausgesucht (u:1). Eine geladene Standardwoche (u:2) darf gemischt werden. */
const festU=(m,art)=>m.u===1||(m.u&&art!=='mix');
function planung(art='sanft',oft={}){const c=cfg(),t0=today(),MT=mitTagen(),kS=kSlot(),treu=art==='sanft'||art==='umbau',L=list_('m'),R={},Z=[],alt=new Set,lang_={};
 const info=r=>R[r]??=(()=>{const x=rec(r),i=[];for(const[a,q]of x.i)for(const[b,w]of MAKE[a]&&batches().reduce((n,b)=>n+(b.r===a?b.n:0),0)<1?MAKE[a]:[[a,1]])if(!basic(b)&&!MAKE[b])i.push([b,w*q]);return{reach:reach(r),shelf:shelf(r),fresh:fresh(r),t:zeit(x),i,z:Math.random()*(treu?.3:1.6),l:lieb(r)}})();
 for(let j=-6;j<0;j++)for(const m of G(mk(add(t0,j)))[add(t0,j)]?.m||[])if(m.r&&/[ma]/.test(m.s)&&m.st!=='skip'&&!m.o)lang_[m.r]=-j;
 for(let j=0;j<7;j++){const s=add(t0,j),d=day(s);for(const x of['m','a']){if(!c.sl.includes(x))continue;const L_=d.m.filter(m=>m.s===x&&!m.ba),m=L_[0];if(L_.some(m=>m.o&&(!m.w||m.st!=='plan'))||m?.st==='skip'&&!m.au)continue;
  if(m&&!m.o&&(m.st==='eaten'||late(s,x)||festU(m,art)||(!j&&x==='m'&&!rec(m.r).zu&&(treu||hour()>=11))))Z.push({s,j,x,r:m.r,fest:1,weg:m.st==='eaten'||late(s,x)});
  else if(!late(s,x)&&!isOut(s,x)){const a=m&&!m.o?m.re||m.r:null;Z.push({s,j,x,r:a,alt:a});if(a)alt.add(a)}}}
 // Festgehaltenes kommt beim Mischen nicht noch an anderen Tagen dazu, solange genug andere Gerichte da sind
 if(art==='mix'){const f=new Set(Z.filter(z=>z.fest).map(z=>z.r)),N=L.filter(r=>!f.has(r));if(N.length>1)L.splice(0,L.length,...N)}
 const kD=Array.from({length:7},(_,j)=>MT&&istKoch(add(t0,j))&&!(j===0&&late(t0,kS))),F=batches().filter(b=>!rec(b.r).part).map(b=>({r:b.r,n:b.n,k:b.l==='k',bis:b.l==='k'?lasts(b):99})),erst=kD.indexOf(true)<0?9:kD.indexOf(true),st0=sicher(),off_=offenL().filter(x=>x.n>=0&&!['milk','skyr','avocado'].includes(x.id)),frisch_=Object.keys(st0).filter(a=>ings()[a]&&st0[a]>=ings()[a][4]*.2&&tage(a)&&(G('frisch')[a]||t0)&&frischM(a)>0);
 function punkte(P){let k=0;const T=[],pool=F.map(b=>b.n),n={},tag={};
  for(let i=0;i<Z.length;i++){const z=Z[i],r=P[i];if(!r){k+=30;continue}const e=info(r);
   if(tag[z.j])k+=tag[z.j]===r?100:aehnl(tag[z.j],r)*6;tag[z.j]=r;n[r]=(n[r]||0)+1;if(z.weg)continue;
   if(!z.fest){if(art==='mix'){if(z.alt===r)k+=2.2}else if(treu&&z.alt&&z.alt!==r)k+=art==='umbau'?.8:MT?2.6:5}
   const b=F.findIndex((b,q)=>b.r===r&&pool[q]>=.6&&z.j<=b.bis);if(b>=0){pool[b]--;k-=F[b].k?6:1.2;continue}
   let t=T.find(t=>t.r===r&&z.j-t.j<=e.reach&&(MT?t.c<8:z.j-t.j<=e.shelf?t.c-t.ice<c.mp:t.c<Math.max(4,c.mp))&&(!e.fresh||z.j===t.j));
   if(!t){let j=z.j;if(MT&&!e.fresh&&!(kD[j]&&z.x===kS))for(let q=1;q<=e.reach&&z.j-q>=0;q++)if(kD[z.j-q]){j=z.j-q;break}T.push(t={r,j,c:0,ice:0,x:j===z.j&&!(kD[j]&&z.x===kS),mi:z.x==='m'&&j===z.j})}
   t.c++;if(z.j-t.j>e.shelf){t.ice++;k+=.5}}
  const am={};for(const t of T){am[t.j]=(am[t.j]||0)+1;if(MT){if(t.x)k+=(t.j>=erst?14:6)+info(t.r).t*.05;else if(t.c<2&&t.j<5)k+=2}else{k+=1.2+(t.mi?.8:0)+(t.j+t.c-1<6||t.c<2&&t.j<5?Math.max(0,c.mp-t.c)*1.6:0)}}
  for(const j in am)k+=MT?(am[j]>2?(am[j]-2)*2.5:0):.8+(am[j]>1?.4:0);
  const N=Object.keys(n);for(const r of N){const e=info(r);if(n[r]>2)k+=(n[r]-2)*(MT?.9:1.4)+Math.max(0,n[r]-3)*1.6;if(T.filter(t=>t.r===r).length>1)k+=4;if(lang_[r])k+=lang_[r]<4?1.4:.6;k+=e.z-(e.l?1.2:0)+(oft[r]||0)*.7+(art==='mix'&&alt.has(r)?.9:0)}
  for(let a=0;a<N.length;a++)for(let b=a+1;b<N.length;b++)k+=aehnl(N[a],N[b])*(6/Math.max(4,N.length));
  const st={},kauf=new Set;for(const t of T.sort((a,b)=>a.j-b.j))for(const[a,q]of info(t.r).i){const x=st[a]??st0[a]??0,w=q*t.c;st[a]=Math.max(0,x-w);if(x<w*.85)kauf.add(a)}
  k+=kauf.size*.3;for(const a of frisch_){const x=st0[a],u=(st[a]??x)/x;k+=u*(roh(a)?5:1.5)}
  for(const x of off_)if(!T.some(t=>t.j<=x.n&&info(t.r).i.some(([a])=>a===x.id)))k+=2.2;return k}
 return{Z,L,P:Z.map(z=>z.r),punkte,info,alt}}
// Ausprobieren und verbessern: kleine Änderungen, anfangs auch mal schlechtere, damit man nicht in der ersten brauchbaren Woche hängen bleibt
function beste(pl,art){const{Z,L,punkte}=pl,frei=Z.map((z,i)=>z.fest?-1:i).filter(i=>i>=0),W=a=>a[Math.floor(Math.random()*a.length)];let B=null,bk=1e9;if(!frei.length||!L.length)return pl.P;
 for(let n=0;n<(art==='sanft'?2:3);n++){let P=[...pl.P];if(art!=='sanft'||n)for(let q=0;q<frei.length;){const r=W(L),l=1+Math.floor(Math.random()*3);for(let e=0;e<l&&q<frei.length;e++)P[frei[q++]]=r}else frei.forEach(i=>{if(!L.includes(P[i]))P[i]=W(L)});
  let k=punkte(P);if(k<bk){bk=k;B=P}const N=art==='sanft'?900:1100;for(let q=0;q<N;q++){const T=4*(1-q/N)**2+.05,Q=[...P],i=W(frei),z=Math.random();
   if(z<.35)Q[i]=W(L);else if(z<.6){Q[i]=P[Math.floor(Math.random()*P.length)]||W(L);if(!L.includes(Q[i]))continue}else if(z<.8){const a=P[i],b=W(L);frei.forEach(x=>{if(Q[x]===a)Q[x]=b;else if(Q[x]===b)Q[x]=a})}else{const y=W(frei);[Q[i],Q[y]]=[Q[y],Q[i]]}
   const v=punkte(Q);if(v<=k||Math.random()<Math.exp((k-v)/T)){P=Q;k=v;if(v<bk){bk=v;B=Q}}}}
 return B}
// Was passt statt b? Beste zuerst, und lieber etwas wirklich anderes.
function andere(b){const pl=planung('sanft'),i=b.at.map(x=>pl.Z.findIndex(z=>z.s===x.s&&z.x===x.m.s)).filter(i=>i>=0);for(const x of pl.L)pl.info(x).z=0;
 return pl.L.filter(x=>x!==b.r&&!b.at.some(a=>day(a.s).m.some((m,k)=>k!==a.i&&m.r===x&&/[ma]/.test(m.s)&&m.st!=='skip'))).map(x=>{const P=[...pl.P];i.forEach(k=>P[k]=x);return{r:x,k:pl.punkte(P)+aehnl(x,b.r)*6+(pl.P.includes(x)?4:0)}}).sort((a,c)=>a.k-c.k||(a.r<c.r?-1:1)).map(x=>x.r)}
// Schreibt die Woche neu. Frühstück und Snacks kommen aus der Reihenfolge, Hauptmahlzeiten aus der Suche.
function regen(art='sanft',oft){const pl=planung(art,oft),B=beste(pl,art);for(let j=0;j<7;j++){const s=add(today(),j),o=day(s),X=pl.Z.map((z,i)=>({...z,neu:B[i]})).filter(z=>z.s===s),da=x=>X.some(z=>z.s===s&&z.x===x&&!z.fest);
  const bleibt=o.m.filter(m=>m.ba||(m.st!=='plan'&&!m.au)||(m.o&&!m.w)||(m.o&&isOut(s,m.s))||festU(m,art)||(/[ma]/.test(m.s)?!da(m.s)&&!isOut(s,m.s)&&cfg().sl.includes(m.s)&&!m.o:!j&&!rec(m.r).zu)),leer=x=>!bleibt.some(m=>m.s===x&&!m.ba);
  setDay(s,{ab:o.ab,m:[...bleibt,...X.filter(z=>!z.fest&&z.neu&&leer(z.x)).map(z=>({s:z.x,r:z.neu,p:1,st:'plan'})),...['m','a'].filter(x=>isOut(s,x)&&cfg().sl.includes(x)&&!late(s,x)&&leer(x)).map(outE),...neben(s).filter(m=>leer(m.s)&&(j||o.m.some(x=>x.s===m.s&&rec(x.r).zu)))]})}tidy()}
const twin=(d,i)=>d.m.findIndex((m,k)=>k!==i&&!m.o&&!d.m[i].o&&m.r===d.m[i].r&&m.st!=='skip'&&/[ma]/.test(m.s)&&/[ma]/.test(d.m[i].s));
// Steht ein Gericht mittags und abends im Plan, bekommt eine der beiden Mahlzeiten ein anderes. Nur was man selbst doppelt gewählt hat (d2), bleibt.
function unique(){for(let j=0;j<14;j++){const s=add(today(),j);if(!G(mk(s))[s])continue;const d=day(s),a=d.m.findIndex((m,i)=>m.st==='plan'&&!m.d2&&twin(d,i)>=0);if(a<0)continue;const b=twin(d,a),x=d.m[a],y=d.m[b];if(y.d2)continue;
  const i=y.st!=='plan'?a:(!!x.u!==!!y.u)?(x.u?b:a):(x.s==='a'?a:b),old=d.m[i].r,near=[];for(const k of[-1,1,-2,2])for(const m of(k+j<0?[]:day(add(s,k)).m))if(/[ma]/.test(m.s)&&!m.o&&m.st==='plan'&&Math.abs(k)<=reach(m.r))near.push(m.r);
  const c=[...batches().filter(q=>good(q,s)).map(q=>q.r),...near,...list_('m').sort((p,q)=>hash(p+s)-hash(q+s))].find(id=>id!==old&&recs()[id]?.s==='m'&&!d.m.some(m=>m.r===id));if(!c)continue;d.m[i]={s:d.m[i].s,r:c,p:d.m[i].p||1,st:'plan'};setDay(s,d)}}

const sum=(m,t)=>m.filter(t).reduce((a,e)=>{const v=val(e);return{k:a.k+v.k,p:a.p+v.p}},{k:0,p:0}),isE=e=>e.st==='eaten',isP=e=>e.st!=='skip';

/* ========== Wie sicher ist der Vorrat? ==========
   frisch = {Zutat: Tag, an dem sie gekauft oder zuletzt bestätigt wurde}
   Was schnell weg oder schlecht ist, wird nach ein paar Tagen vor dem Einkauf nachgefragt. Frisches zählt nach der doppelten Zeit nicht mehr als vorhanden. */
const HALT={milk:4,egg:6,banana:4,bread:4,bacon:10,wrap:7,bun:5,onion:14,garlic:20,potato:14,sweet:14,carrot:12,apple:10,lemon:14};
const tage=id=>{const a=ings()[id]?.[5];return HALT[id]||(a===AIS[0]?4:a===AIS[1]?2:a===AIS[2]?6:0)},alter=id=>diff(G('frisch')[id]||today(),today());
// eis = {Zutat: davon eingefroren}. Eingefrorenes altert nicht. Verbraucht wird zuerst, was frisch ist.
const roh=id=>ings()[id]?.[5]===AIS[1],imEis=id=>Math.min(G('eis')[id]||0,G('stock')[id]||0),frischM=id=>Math.max(0,(G('stock')[id]||0)-imEis(id));
const fraglich=id=>frischM(id)>0&&tage(id)>0&&alter(id)>=tage(id),vorbei=id=>fraglich(id)&&(ings()[id][5]===AIS[0]||ings()[id][5]===AIS[1])&&alter(id)>=2*tage(id);
const neu_=(...L)=>put('frisch',{...G('frisch'),...Object.fromEntries(L.map(id=>[id,today()]))});
function frischInit(){const st=G('stock'),F=G('frisch'),L=Object.keys(st).filter(id=>st[id]>0&&tage(id)&&!F[id]);if(L.length)neu_(...L)}
/* ---------- Angebrochenes ----------
   offen = {Zutat: Tag, an dem die Packung geöffnet wurde}. OFFEN sagt, wie viele Tage sie danach im Kühlschrank gut ist. Dosen dafür umfüllen. */
const OFFEN={cream:4,coco:3,tom:3,corn:3,beans:3,chickpea:3,tuna:2,pesto:7,milk:4,skyr:5,quark:4,cottage:4,feta:5,mozz:2,bacon:3,tofu:3,gnocchi:3,wrap:5,cucumber:4,avocado:1};
// Wie viel ist in der angebrochenen Packung? Ganze Packungen zählen nicht.
function rest(id,st=G('stock')){const p=ings()[id]?.[4],q=Math.max(0,(st[id]||0)-imEis(id));if(!OFFEN[id]||!p||!q)return 0;const r=q%p;return r<p*.1||p-r<p*.04?0:+r.toFixed(2)}
const offenL=()=>Object.keys(G('offen')).filter(id=>rest(id)).map(id=>{const seit=G('offen')[id],bis=add(seit,OFFEN[id]);return{id,q:rest(id),seit,bis,n:diff(today(),bis)}}).filter(x=>x.n>-15).sort((a,b)=>a.n-b.n);
// Wurde beim Verbrauchen eine neue Packung angefangen? vor und nach = Vorrat davor und danach
const angefangen=(id,vor,nach)=>{const p=ings()[id]?.[4];return!!OFFEN[id]&&!!p&&nach<vor&&(!rest(id,{[id]:vor})||Math.floor(vor/p+.001)>Math.floor(nach/p+.001))};
const sicher=()=>{const st={...G('stock')};for(const id in st)if(ings()[id]&&vorbei(id))st[id]=imEis(id);for(const x of offenL())if(x.n<-1&&st[x.id]>0&&!vorbei(x.id))st[x.id]=Math.max(0,st[x.id]-x.q);return st};

/* ========== Kochen, Vorrat und Einkauf ==========
   prep  = fertige Portionen: {id:{r Rezept, n Portionen übrig, g gekocht, d gekocht am, l 'k' Kühlschrank | 't' Tiefkühler}}
   cooks = geplantes Vorkochen: {id:{r, n, d}}
   Eine geplante Mahlzeit nimmt zuerst fertige Portionen, sonst wird sie zu einem Kochtermin. */
function batches(){const L=Object.entries(G('prep')).filter(([,b])=>b.n>0).map(([id,b])=>({id,...b})),old=G('stock').bolo||0;if(old>0)L.push({id:'alt',r:'bolo',n:old,l:'t',d:''});return L.sort((a,b)=>a.l===b.l?(a.d<b.d?-1:1):a.l==='k'?-1:1)}
const good=(b,s)=>(!b.d||b.d<=s)&&(b.l==='t'||diff(b.d,s)<=shelf(b.r)),lasts=b=>shelf(b.r)-diff(b.d,today());
// Zieht Portionen (wenn r angegeben) und Zutaten ab und merkt sich, was genau, damit man es zurücknehmen kann.
function use_(list,f,r,on=today()){const st={...G('stock')},pr=copy(G('prep')),used={},auf={},E={...G('eis')};
 const eat=(id,q)=>{for(const b of batches()){if(b.r!==id||q<=0||!good(b,on))continue;const have=b.id==='alt'?st.bolo:pr[b.id].n,h=Math.min(have,q);if(h<=0)continue;if(b.id==='alt')st.bolo=+(st.bolo-h).toFixed(2);else pr[b.id].n=+(have-h).toFixed(2);used['#'+b.id]=(used['#'+b.id]||0)+h;q-=h}return q};
 const go=(id,q)=>{if(MAKE[id]){q=eat(id,q);if(q>0)MAKE[id].forEach(([a,b])=>go(a,b*q));return}const h=Math.min(st[id]||0,q);if(h>0){const vor=st[id];st[id]=+(st[id]-h).toFixed(3);if(angefangen(id,vor,st[id]))auf[id]=on;used[id]=(used[id]||0)+h;const z=E[id]>0?Math.min(E[id],vorbei(id)?Math.max(h,E[id]-st[id]):Math.max(0,E[id]-st[id])):0;if(z>0){used['*'+id]=(used['*'+id]||0)+z;E[id]=+(E[id]-z).toFixed(3);if(E[id]<=0)delete E[id]}}};
 if(r)f=eat(r,f);if(f>0)list.forEach(([a,b])=>go(a,b*f));put('stock',st);if(Object.keys(auf).length)put('offen',{...G('offen'),...auf});if(Object.keys(used).some(k=>k[0]==='*'))put('eis',E);if(Object.keys(used).some(k=>k[0]==='#'))put('prep',pr);return used}
function give(u){const st={...G('stock')},pr=copy(G('prep'));let p=0;const E={...G('eis')},e=Object.keys(u).filter(k=>k[0]==='*');if(e.length){e.forEach(k=>E[k.slice(1)]=(E[k.slice(1)]||0)+u[k]);put('eis',E)}for(const k in u){if(k[0]==='*')continue;if(k==='#alt'||k[0]!=='#'){const z=k==='#alt'?'bolo':k;st[z]=+((st[z]||0)+u[k]).toFixed(3)}else if(pr[k.slice(1)]){pr[k.slice(1)].n+=u[k];p=1}}put('stock',st);if(p)put('prep',pr)}
function state(s,i,st){const d=day(s),e=d.m[i];if(e.used){give(e.used);delete e.used}e.st=st;delete e.au;if(st==='eaten'&&!e.o)e.used=use_(items(e),e.p,e.i?'':e.r,s<today()?s:today());setDay(s,d)}
// n Portionen gekocht, davon fz in den Tiefkühler
let cnt=0;
function cooked(r,n,fz,d=today(),i=rec(r).i){use_(i,n,'',d);const pr=copy(G('prep')),id=d<today()?'p'+d.replace(/-/g,'')+r+(G('prep')['p'+d.replace(/-/g,'')+r+'k']||G('prep')['p'+d.replace(/-/g,'')+r+'t']?(cnt++).toString(36):''):'p'+Date.now().toString(36)+(cnt++).toString(36);for(const k in pr)if(pr[k].n<=0&&diff(pr[k].d,d)>400)delete pr[k];if(n-fz>0)pr[id+'k']={r,n:n-fz,g:n-fz,d,l:'k'};if(fz>0)pr[id+'t']={r,n:fz,g:fz,d,l:'t'};put('prep',pr)}
// Geht die nächsten Tage durch: Woher kommt jede Mahlzeit, und wann muss was gekocht werden?
function flow(H=11,start_=today(),all=false){const c=cfg(),MT=mitTagen(),J=[],src={},pool=batches().map(b=>({...b,left:b.n})),X=Object.entries(G('cooks')).map(([id,k])=>({id,...k}));
 for(let j=0;j<H;j++){const s=add(start_,j);for(const k of X)if(k.d===s||(!j&&k.d<s))J.push({id:k.id,r:k.r,d:s,n:k.n,left:k.n,eat:0,fz:0,c:0,ci:0,last:s,x:1});
  day(s).m.forEach((e,i)=>{if(e.st!=='plan'||e.o||(!all&&late(s,e.s)))return;let q=e.p,o=null;for(const b of pool)if(q>0&&!e.i&&b.r===e.r&&b.left>0&&good(b,s)){const h=Math.min(b.left,q);b.left-=h;q-=h;o={k:b.l,b:b.id}}
   const join=(k,h)=>{const ice=diff(k.d,s)>shelf(k.r);k.eat+=h;k.c++;k.last=s;if(ice){k.fz+=h;k.ci++}q-=h;o={k:'j',j:k,ice}},room=k=>MT?k.c<8:diff(k.d,s)<=shelf(k.r)?k.c-k.ci<c.mp:k.c<Math.max(4,c.mp);
   for(const k of J)if(q>0&&!e.i&&k.x&&k.r===e.r&&k.left>0&&diff(k.d,s)<=reach(k.r)){const h=Math.min(k.left,q);k.left-=h;join(k,h)}
   if(q>0){const h=rec(e.r).s==='m'&&!e.i,k=(MT||c.mp>1)&&h&&!e.sf&&J.find(k=>!k.x&&!k.i&&!k.sf&&k.r===e.r&&room(k)&&diff(k.d,s)<=reach(k.r));
    // Mit Kochtagen wird am letzten Kochtag davor gekocht, sonst am selben Tag
    let kd=s;if(MT&&h&&!k&&!e.sf&&!fresh(e.r)&&!(istKoch(s)&&e.s===kSlot()))for(let t=1;t<=reach(e.r);t++){const x=add(s,-t);if(x<start_||(x===today()&&late(x,kSlot())))break;if(istKoch(x)){kd=x;break}}
    if(k){k.n+=q;join(k,q)}else{const k={r:e.r,i:e.i,sf:e.sf,vor:kd<s?1:0,d:kd,n:q,left:0,eat:0,fz:0,c:0,ci:0,last:s,at:s+'|'+i};J.push(k);join(k,q);if(kd===s)o={k:'new',j:k}}}
   src[s+'|'+i]=o})}
 return{J,src,pool}}
// „Lief wie geplant“: isst alles in yes, lässt den Rest aus und kocht dabei die Töpfe, die an dem Tag dran waren.
// nicht = Gerichte, die an dem Tag doch nicht gekocht wurden.
const toepfe=s=>flow(11,s,true).J.filter(k=>k.d===s&&!k.i&&(k.x||rec(k.r).s==='m')&&(k.x||k.vor||k.c>1||k.n>1.6));
// „Ja, gegessen“: so, wie es geplant war. War es der erste Teil eines Topfs, steht der Rest danach im Kühlschrank.
function wieGeplant(I){const s=today(),{src}=flow(11,s,true);let rest_=0;for(const i of I){const m=day(s).m[i],o=src[s+'|'+i],k=o?.j;if(k&&!m.i&&k.d===s&&(k.x||o.k==='new')&&rec(m.r).s==='m'&&k.n>m.p+.05){cooked(k.r,k.n,k.x&&freezes(k.r)?k.fz+k.left:k.fz);if(k.id){const c={...G('cooks')};delete c[k.id];put('cooks',c)}rest_+=k.n-m.p}state(s,i,'eaten')}tidy();return rest_}
function confirmDay(s,yes,nicht=new Set){const F=toepfe(s),rid=id=>{const c={...G('cooks')};delete c[id];put('cooks',c)};
 for(const k of F){if(!nicht.has(k.r))cooked(k.r,k.n,k.x&&freezes(k.r)?k.fz+k.left:k.fz,s);if(k.id)rid(k.id)}
 day(s).m.forEach((m,i)=>{if(m.st==='plan')state(s,i,yes.has(i)?'eaten':'skip')})}
/* ---------- Was geplant war, gilt als gegessen ----------
   Am nächsten Tag trägt die App den Plan selbst ein. auto merkt sich den Stand davor und danach, damit man ihn korrigieren kann. */
let online=false;
const offene=()=>[7,6,5,4,3,2,1].map(j=>add(today(),-j)).filter(s=>s>(G('review').bis||'')&&G(mk(s))[s]?.m.some(m=>m.st==='plan'));
const angenommen=(s,m)=>cfg().auto&&s===today()&&m.st==='plan'&&!!m.o&&late(s,m.s),zaehlt=s=>m=>isE(m)||angenommen(s,m);
/* Jeden Tag ein Stand dieses Geräts, bevor etwas Neues dazukommt. Die letzten 7 bleiben, solange der Platz reicht.
   In der Cloud liegt immer nur der aktuelle Stand, hiermit kommt man auch nach einem Fehler oder Versehen zurück. */
let gesichert='';const staende=()=>ls.get(store+'-tage')||{};
function sichere(){const s=today(),k=store+s;if(gesichert===k||!Object.keys(S).length)return;const T=staende();if(!T[s]){T[s]=JSON.stringify(S);let L=Object.keys(T).sort();while(L.length>1&&(L.length>7||L.reduce((a,x)=>a+T[x].length,0)>12e5))delete T[L.shift()];ls.set(store+'-tage',T)}gesichert=k}
function neuerTag(){if(mode!=='fb'||online)sichere();if(!cfg().auto||(mode==='fb'&&!online))return false;const A=offene(),O=A.filter(s=>diff(s,today())<=4);if(!A.length)return false;
 if(O.length){const K=[...new Set([...O.map(mk),...[0,8].map(j=>mk(add(today(),j))),'stock','prep','cooks','eis','offen'])],bild=()=>Object.fromEntries(K.map(k=>[k,copy(S[k]??{})])),vor=bild();for(const s of O)confirmDay(s,new Set(day(s).m.map((m,i)=>i)));tidy();put('auto',{am:today(),tage:O,vor,nach:bild()})}
 put('review',{...G('review'),bis:add(today(),-1)});return true}
// Nimmt die automatische Eintragung zurück und trägt ein, was wirklich war. Was seitdem dazukam, bleibt.
function korrigiere(P){const A=G('auto'),key=L=>{const n={};return L.map(m=>{const k=m.s+(m.ba?'b':'');return k+(n[k]=(n[k]||0)+1)})};for(const k in A.vor)put(k,vereine(A.nach[k],A.vor[k],S[k]??{},[k]));
 // Kam inzwischen eine Mahlzeit dazu, haben sich die Plätze verschoben: über Tageszeit und Nummer wiederfinden
 for(const[s,yes,nicht]of P){const a=key(A.vor[mk(s)]?.[s]?.m||[]),j=key(day(s).m);confirmDay(s,new Set([...yes].map(i=>j.indexOf(a[i])).filter(i=>i>=0)),nicht)}tidy();put('auto',{am:A.am,tage:A.tage,ok:1})}
// Was fehlt für alles, was in den nächsten n Tagen gekocht wird? Knapp daneben (15 %) zählt als genug.
// L = Einkaufsliste, Q = kurzer Check: Frisches und schnell Verbrauchtes, bei dem der Vorrat nicht mehr sicher stimmt, und Dinge wie Öl oder Honig.
const staple=id=>id==='whey'||id==='butter'||(tags(id).includes('g')&&ings()[id][5]===AIS[4]);
/* Rohes Fleisch hält im Kühlschrank nur kurz. Was erst danach gekocht wird, muss in den Tiefkühler.
   {Zutat: {q: so viel einfrieren, d: Tag, an dem es gebraucht wird}}. kauf = was gerade dazugekauft wird. */
function einfrieren(kauf={}){const o={},F={},E={};for(const k of flow(11).J)for(const[a,q]of zerlegt(k)){if(!roh(a))continue;F[a]??=(vorbei(a)?0:frischM(a))+(kauf[a]||0);E[a]??=imEis(a);const bis=add(kauf[a]?today():G('frisch')[a]||today(),tage(a));if(k.d<=bis){const h=Math.min(F[a],q);F[a]-=h;E[a]-=Math.min(E[a],q-h)}else{const h=Math.min(E[a],q);E[a]-=h;const z=Math.min(F[a],q-h);if(z>=ings()[a][4]*.1){F[a]-=z;(o[a]??={q:0,d:k.d}).q+=z}}}
 for(const a in o)if(F[a]>0)o[a].q+=F[a];return o}
const zerlegt=k=>(k.i||rec(k.r).i).flatMap(([a,q])=>MAKE[a]?ohne({i:[[a,q]]},k.n).length?MAKE[a].map(([b,w])=>[b,w*q*k.n]):[]:[[a,q*k.n]]);
// Was heute Abend für morgen zu tun ist: fertige Portionen und Zutaten auftauen, über Nacht ansetzen
function vorabend(){const s=add(today(),1),{J,src}=flow(3),T=new Set,A=new Set;day(s).m.forEach((m,i)=>{const o=src[s+'|'+i];if(o?.k==='t')T.add(title(m));if(m.st==='plan'&&!m.o&&/^Abends /.test(rec(m.r).d||''))A.add(title(m))});
 for(const k of J)if(k.d===s)for(const[a,q]of zerlegt(k))if(a==='salmon'||(roh(a)&&imEis(a)>0&&(vorbei(a)?0:frischM(a))<q*.9))T.add(short(a));return{T:[...T],A:[...A]}}
/* Einkaufen: ek 'tage' = feste Wochentage (et), 'koch' = passend zum Kochen, sonst nach Anzahl Tagen.
   Die Liste reicht bis zum nächsten Einkauf, bei 'koch' bis vor den übernächsten Kochtag. */
const istEinkauf=s=>cfg().ek==='tage'&&cfg().et.includes(D(s).getDay());
function bisTage(){const c=cfg();if(c.ek==='tage'&&c.et)for(let j=1;j<8;j++)if(istEinkauf(add(today(),j)))return j;if(c.ek==='koch'&&mitTagen()){const K=kochTage(14).filter(d=>d>today()||!late(d,kSlot()));if(K[1])return Math.min(7,diff(today(),K[1]))}return 0}
function shop(n,morgens=false){const need={},st=sicher(),I=ings(),B=G('basics'),C=G('cart'),Y=G('buy'),end=add(today(),n),part={},why_={};for(const b of batches())if(MAKE[b.r])part[b.r]=(part[b.r]||0)+b.n;
 const want=(a,q,r)=>{need[a]=(need[a]||0)+q;(why_[a]??=new Set).add(r)};
 for(const k of flow(n+7).J){if(k.d>=end&&!(morgens&&k.d===end&&rec(k.r).s==='f'))continue;for(const[a,q]of k.i||rec(k.r).i){let z=q*k.n;if(MAKE[a]){const h=Math.min(part[a]||0,z);part[a]=(part[a]||0)-h;z-=h;if(z>0)MAKE[a].forEach(([b,w])=>want(b,w*z,k.r))}else want(a,z,k.r)}if(MAKE[k.r])part[k.r]=(part[k.r]||0)+k.n}
 const L=[],Q=[];for(const id in I){if(MAKE[id])continue;const g=I[id],nd=need[id]||0,have=st[id]||0,min=B[id]?(g[4]>1?g[4]*.25:1):0,miss=nd-have>nd*.15?nd-have:min>have?min-have:0,row={id,g,need:nd,why:[...(why_[id]||[])]};if(!C[id]&&!Y[id]&&fraglich(id)&&(nd>0||min>0))Q.push({...row,alt:1});
  if(C[id])L.push({...row,c:Math.max(1,Math.round(C[id]/g[4])),q:C[id]});else if(miss>0){const c=Math.max(1,Math.ceil(miss/g[4]-.15));if(staple(id)&&!Y[id]&&!B[id])Q.push(row);else L.push({...row,c,q:c*g[4]})}else if(Y[id])L.push({...row,c:1,q:g[4]})}
 Q.sort((a,b)=>(b.alt||0)-(a.alt||0)||AIS.indexOf(a.g[5])-AIS.indexOf(b.g[5]));return{L,Q}}
/* ========== Auswahl für eine Mahlzeit ========== */
const mains=()=>['m','a'].filter(x=>cfg().sl.includes(x));
// Alle offenen Hauptmahlzeiten der nächsten Tage in der Reihenfolge, in der sie gegessen werden
function line_(from,n=8){const o=[];for(let j=0;j<n;j++){const s=add(from,j);day(s).m.forEach((m,i)=>{if((m.s==='m'||m.s==='a')&&m.st==='plan'&&!late(s,m.s))o.push({s,i,m})})}return o}
function options(s,i){const e=day(s).m[i],g=/[ma]/.test(e.s)?'m':e.s,R=recs(),B=batches().filter(b=>good(b,s)&&b.n>=.5&&rec(b.r).s===g&&!rec(b.r).part).sort((a,b)=>(a.l==='t')-(b.l==='t')||lasts(a)-lasts(b)),o=[],day_=new Set(day(s).m.filter((m,k)=>k!==i&&m.st!=='skip'&&!m.o).map(m=>m.r)),has=r=>o.some(x=>x.r===r)||day_.has(r),put_=(r,t,k)=>{if(r&&!has(r))o.push({r,t,k})};
 B.filter(b=>b.l==='k').slice(0,2).forEach(b=>put_(b.r,lasts(b)<1?'Muss heute weg':'Fertig im Kühlschrank','k'));if(!e.o&&!o.some(x=>x.r===e.r))o.push({r:e.r,t:'Geplant',k:'p'});B.filter(b=>b.l==='t').slice(0,1).forEach(b=>put_(b.r,'Aus dem Tiefkühler','k'));
 const C=Object.keys(R).filter(id=>R[id].s===g),last=new Set;for(let j=-4;j<0;j++)(G(mk(add(s,j)))[add(s,j)]?.m||[]).forEach(m=>m.st==='eaten'&&last.add(m.r));
 C.map(id=>({id,x:cover(R[id]).x})).filter(c=>c.x>=.75&&!has(c.id)).sort((a,b)=>b.x-a.x||last.has(a.id)-last.has(b.id)).slice(0,1).forEach(c=>put_(c.id,'Alles da','v'));
 C.filter(id=>!has(id)).sort((a,b)=>last.has(a)-last.has(b)||lieb(b)-lieb(a)||hash(a+s+e.s)-hash(b+s+e.s)).slice(0,Math.max(1,5-o.length)).forEach(id=>put_(id,lieb(id)?'Isst du gerne':'Zur Abwechslung','n'));return o}
/* Anderes Gericht nehmen, ohne dass das alte verloren geht:
   Ist das neue ohnehin bald geplant, tauschen beide den Platz. Sonst rutscht das alte nach hinten, wenn die Zutaten schon da sind. */
function choose(s,i,ent){const e=day(s).m[i],old=e.r,note=[],set=(x,v)=>{const d=day(x.s),o=d.m[x.i];d.m[x.i]={s:o.s,p:o.p||1,st:'plan',...v};setDay(x.s,d)};if(e.used)give(e.used);
 const main_=(e.s==='m'||e.s==='a')&&!e.o&&!ent.i&&old!==ent.r,Q=main_?line_(s):[],at=Q.findIndex(x=>x.s===s&&x.i===i),run=(k,r)=>{const o=[];for(;k<Q.length&&Q[k].m.r===r&&!Q[k].m.o&&!Q[k].m.i;k++)o.push(Q[k]);return o};
 const dbl=ent.r&&twin({m:day(s).m.map((m,k)=>k===i?{...m,o:0,r:ent.r}:m)},i)>=0?{d2:1}:{};
 if(!main_||at<0||e.i){set({s,i},{...ent,u:1,...dbl});tidy();return''}
 const fromB=ent.o||batches().some(b=>b.r===ent.r&&good(b,s)),A=fromB?[Q[at]]:run(at,old),rest=Q.slice(at+A.length),later=ent.r?rest.findIndex(x=>x.m.r===ent.r&&!x.m.i):-1;let to=[];
 if(later>=0)to=run(at+A.length+later,ent.r).slice(0,Math.max(1,A.length));else if(!rest.slice(0,4).some(x=>x.m.r===old)&&cover(rec(old)).x>=.5){const k=rest.findIndex(x=>!x.m.u&&!x.m.o);if(k>=0)to=run(at+A.length+k,rest[k].m.r).slice(0,Math.max(1,A.length))}
 A.forEach((x,k)=>set(x,k?{r:ent.r,p:x.m.p}:{p:x.m.p,...ent,u:1,...dbl}));to.forEach(x=>set(x,{r:old,p:x.m.p}));tidy();return to.length?rec(old).n+' gibt es dann '+(to[0].s===today()?'heute Abend':to[0].s===add(today(),1)?'morgen':'am '+D(to[0].s).toLocaleDateString('de-DE',{weekday:'long'})):''}
function exchange(a,b){const x=day(a.d).m[a.i],y=day(b.d).m[b.i],f=(m,s)=>({...m,s,u:1});if(a.d===b.d){const d=day(a.d);d.m[a.i]=f(y,x.s);d.m[b.i]=f(x,y.s);setDay(a.d,d)}else{const d=day(a.d),e=day(b.d);d.m[a.i]=f(y,x.s);e.m[b.i]=f(x,y.s);setDay(a.d,d);setDay(b.d,e)}}

function cover(r,f=1){const st=sicher(),have=[],miss=[],ready=a=>batches().filter(b=>b.r===a).reduce((x,b)=>x+b.n,0);for(const[a,q]of r.i){if(basic(a))continue;const ok=MAKE[a]?ready(a)>=q*f||MAKE[a].every(([b,z])=>basic(b)||(st[b]||0)>=z*q*f*.7):(st[a]||0)>=q*f*.7;(ok?have:miss).push(a)}return{have,miss,x:have.length/Math.max(1,have.length+miss.length)}}

/* ========== Vorschläge: lernt aus Ja und Nein ========== */
function taste(){const t=G('taste'),a=ALL(),w={},R=recs();const go=(id,v)=>a[id]?.i.forEach(([z])=>(MAKE[z]?MAKE[z].map(x=>x[0]):[z]).forEach(q=>{if(!basic(q))w[q]=(w[q]||0)+v}));
 Object.keys(R).forEach(id=>go(id,lieb(id)?2:1));Object.keys(t).forEach(id=>t[id]===-1&&go(id,-.6));return w}
function deck(f){const c=cfg(),t=G('taste'),own=G('recipes'),a=ALL(),w=taste(),L=[];
 for(const id in a){if(t[id]||own[id])continue;const r=a[id];if(!allowed(r,c))continue;const main=r.i.flatMap(([z])=>MAKE[z]?MAKE[z].map(x=>x[0]):[z]).filter(z=>!basic(z)),cv=cover(r);
  const liked=main.filter(z=>w[z]>0),neu=main.filter(z=>!w[z]),aff=main.reduce((x,z)=>x+Math.max(-2,Math.min(2,w[z]||0)),0)/Math.max(1,main.length);
  const x={id,r,cv,liked:liked.sort((p,q)=>w[q]-w[p]),neu,sc:aff+(hash(id)%100)/400+(r.s==='m'?.8:0)+(r.ai?5:0)};
  if(f==='neu'){if(neu.length<2)continue;x.sc=neu.length/main.length+aff*.4+(r.s==='m'?.8:0)+(r.ai?5:0)}if(f==='da'){if(cv.x<.5)continue;x.sc=cv.x*5+aff*.3}L.push(x)}
 return L.sort((p,q)=>q.sc-p.sc)}
const und=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' und '+a.at(-1),short=id=>iname(id,{lf:false}).replace(/^TK-|\s*\(.*\)/g,'');
function reason(x,f){if(f==='da')return x.cv.miss.length?'Es fehlt nur noch: '+und(x.cv.miss.map(short))+'.':'Dafür hast du alles zu Hause.';if(x.r.why)return x.r.why;
 if(f==='neu')return'Neu für dich: '+und(x.neu.slice(0,2).map(short))+'.'+(x.liked.length?' Vertraut: '+und(x.liked.slice(0,2).map(short))+'.':'');
 return x.liked.length?'Passt zu dir wegen '+und(x.liked.slice(0,3).map(short))+'.':'Mal was ganz anderes.'}

/* Neue Ideen von Claude */
function ask(f){const c=cfg(),t=G('taste'),a=ALL(),names=v=>Object.keys(t).filter(k=>t[k]===v&&a[k]).map(k=>a[k].n).join('; ')||'keine Angabe',st=Object.entries(G('stock')).filter(x=>x[1]>0&&ings()[x[0]]).map(([k,q])=>ings()[k][0]+' '+f0(q)+' '+ings()[k][1]).concat(batches().filter(b=>b.id!=='alt').map(b=>rec(b.r).n+' '+f1(b.n)+' fertige Portionen')).join(', ')||'nichts eingetragen';
 const no=[c.veg&&'vegetarisch',c.nofish&&'kein Fisch',c.nopork&&'kein Schwein',c.nonuts&&'keine Nüsse',c.lf&&'laktosefreie Milchprodukte'].filter(Boolean).join(', ');
 return`Schlag mir 5 alltagstaugliche Gerichte vor, die ich noch nicht kenne. ${f==='da'?'Nutze möglichst nur, was ich zu Hause habe.':f==='neu'?'Trau dich, mir neue Zutaten oder Küchen zu zeigen, die trotzdem zu meinem Geschmack passen.':'Triff meinen Geschmack möglichst gut.'}
Mag ich: ${names(1)}. Mag ich nicht: ${names(-1)}. Schon vorgeschlagen, nicht wiederholen: ${Object.values(a).map(r=>r.n).join('; ')}.
Zu Hause: ${st}. Vorgaben: ${no||'keine'}.${(L=>L.length?' Diese Zutaten mag ich nicht: '+L.map(([a,m])=>iname(a)+(m==='r'&&ROH[a]?' (nur roh nicht, gekocht ist gut)':'')).join(', ')+'.':'')(Object.entries(c.nein).filter(([a])=>ings()[a]))} Ziel pro Tag: ${c.kcal} kcal und ${c.prot} g Protein bei ${c.sl.length} Mahlzeiten. Fleisch, Fisch und Hack immer ganz durchgaren.
Benutze wenn möglich genau diese Zutatennamen und Einheiten: ${Object.values(ZUT).filter(g=>g[5]).map(g=>g[0]+' ['+g[1]+']').join(', ')}.
Antworte nur mit einem JSON-Array: [{"name":"","art":"fruehstueck|hauptgericht|snack","minuten":20,"warum":"ein kurzer Satz, warum es zu mir passt","zubereitung":"2 bis 4 Sätze","zutaten":[{"name":"","menge":100,"einheit":"g|ml|Stk","kcal":0,"protein":0}]}]. Mengen für eine Portion, kcal und protein pro 100 g/ml oder pro Stück.`}
function learn(arr){if(!Array.isArray(arr))throw 0;const I=ings(),by={};for(const k in I)by[I[k][0].toLowerCase()]=k;const ni={...G('ings')},id2={...G('ideas')};let n=0;
 for(const r of arr.slice(0,10)){if(!r||typeof r.name!=='string'||!Array.isArray(r.zutaten))continue;const items=[];
  for(const z of r.zutaten.slice(0,20)){const nm=String(z?.name||'').trim().slice(0,50),q=num(z?.menge);if(!nm||!(q>0)||q>5000)continue;const u=['g','ml','Stk'].includes(z.einheit)?z.einheit:'g';let k=by[nm.toLowerCase()];
   if(k&&I[k]&&I[k][1]!==u)k=null;if(!k){k='z'+hash(nm.toLowerCase()+u).toString(36);ni[k]=[nm,u,Math.min(900,Math.max(0,num(z.kcal))),Math.min(100,Math.max(0,num(z.protein))),u==='Stk'?1:250,AIS[4],'hsl('+hash(nm)%360+' 45% 60%)','c',''];by[nm.toLowerCase()]=k;I[k]=ni[k]}items.push([k,+q.toFixed(2)])}
  if(items.length<2)continue;id2['i'+hash(r.name.toLowerCase()).toString(36)]={n:r.name.slice(0,60),s:{fruehstueck:'f',snack:'s'}[r.art]||'m',t:Math.min(240,Math.round(num(r.minuten)))||20,d:String(r.zubereitung||'').slice(0,1500),why:String(r.warum||'').slice(0,200),ai:1,i:items};n++}
 if(!n)throw 0;put('ings',ni);put('ideas',id2);return n}

/* ========== Gewicht ========== */
const W=()=>Object.entries(G('weights')).sort((a,b)=>a[0]<b[0]?-1:1).map(([d,k])=>({d,k:+k}));
const avgAt=(w,s)=>{const x=w.filter(e=>e.d<=s&&diff(e.d,s)<7);return x.length?x.reduce((a,e)=>a+e.k,0)/x.length:null};
/* ========== Kreatin ==========
   krea = {on, an: seit wann abgehakt wird, v: Füllstand davor (0 bis 1), t: {Datum: 1}}
   Mit 3 g am Tag ist der Speicher nach rund 4 Wochen voll und rund 4 Wochen nach dem Absetzen wieder leer (Hultman u. a. 1996).
   Vereinfacht: Jeder Tag mit Kreatin füllt 1/28, jeder Tag ohne leert 1/28. Heute zählt erst, wenn es abgehakt ist. */
const KTAGE=28;
function kreaCurve(){const k=G('krea'),T=k.t||{},o={},t=today();if(!k.an)return()=>0;let l=k.v||0;for(let s=k.an;s<=t;s=add(s,1)){if(T[s]||s<t)l=Math.min(1,Math.max(0,l+(T[s]?1:-1)/KTAGE));o[s]=l}return s=>s<k.an?k.v||0:o[s>t?t:s]}
const kreaL=s=>kreaCurve()(s);
// Tage in Folge ohne Kreatin, heute nicht mitgezählt
function kreaGap(){const k=G('krea'),T=k.t||{};let n=0;for(let s=add(today(),-1);k.an&&s>=k.an&&!T[s];s=add(s,-1))n++;return n}
// Ein voller Speicher bindet je nach Mensch grob 0 bis 1,5 kg Wasser. Deshalb wird nichts Festes abgezogen, sondern geprüft, ob der Rat in beiden Fällen gleich wäre.
const WASSER=1.5,TEMPO=()=>cfg().ziel==='zu'?[.15,.5]:[-.2,.2];
function advice(){const p=pace();if(p===null)return null;const[lo,hi]=TEMPO(),z=x=>x<lo?'lo':x>hi?'hi':'ok',q=pace(WASSER);return{p,z:z(p)===z(q)?z(p):q<p?'rein':'raus'}}
// w = Kilo Wasser bei vollem Kreatinspeicher, die herausgerechnet werden
function pace(w_=0){const kl=w_?kreaCurve():()=>0,w=W().map(e=>({d:e.d,k:e.k-w_*kl(e.d)}));if(w.length<4)return null;const l=w.at(-1).d,x=w.filter(e=>diff(e.d,l)<=28);if(x.length<4||diff(x[0].d,l)<14)return null;const t=x.map(e=>diff(x[0].d,e.d)),mt=t.reduce((a,b)=>a+b)/t.length,mw=x.reduce((a,e)=>a+e.k,0)/x.length;let a=0,b=0;t.forEach((v,i)=>{a+=(v-mt)*(x[i].k-mw);b+=(v-mt)**2});return a/b*7}
const calc=(kg,h,age,sex,act,ziel)=>({kcal:Math.round(((10*kg+6.25*h-5*(age||20)+({m:5,w:-161}[sex]??-78))*act+(ziel==='zu'?300:0))/50)*50,prot:Math.round(kg*(ziel==='zu'?1.8:1.6)/5)*5});

