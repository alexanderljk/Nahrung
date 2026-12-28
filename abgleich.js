// Nahrung: Änderungen von mehreren Geräten zusammenführen
/* Drei Stände: b = zuletzt gemeinsam bekannt, m = hier, t = auf dem Server.
   Was nur eine Seite geändert hat, gilt. Haben beide dasselbe Feld geändert, gewinnt dieses Gerät.
   Ausnahmen: Vorräte werden verrechnet (hier 1 weniger, dort 2 weniger = 3 weniger), und „gegessen“ schlägt „geplant“. */
const istObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function gleich(a,b){if(a===b)return true;if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,i)=>gleich(x,b[i]));if(!istObj(a)||!istObj(b))return false;const k=Object.keys(a).filter(x=>a[x]!==undefined),l=Object.keys(b).filter(x=>b[x]!==undefined);return k.length===l.length&&k.every(x=>gleich(a[x],b[x]))}
// Mahlzeiten eines Tages haben keine Kennung, also zählt: die wievielte in welcher Tageszeit. Bananen zählen extra.
const alsObj=L=>{const n={},o={};for(const m of L||[]){const k=m.s+(m.ba?'b':'');n[k]=(n[k]||0)+1;o[k+n[k]]=m}return o};
function vereine(b,m,t,w,neu=b===undefined){
 if(gleich(m,t)||(!neu&&gleich(t,b)))return m;if(!neu&&gleich(m,b))return t;
 const tag=/^days-/.test(w[0]),zahl=typeof m==='number'&&typeof t==='number';
 if(zahl&&!neu&&((w[0]==='stock'||w[0]==='eis')&&w.length===2||w[0]==='prep'&&w.length===3&&w[2]==='n'))return Math.max(0,+(t+m-(b||0)).toFixed(3));
 if(tag&&w.length===3&&w[2]==='m'){const o=vereineObj(alsObj(b),alsObj(m),alsObj(t),w,neu);return Object.values(o).sort((x,y)=>'fmas'.indexOf(x.s)-'fmas'.indexOf(y.s))}
 if(tag&&w.length===4&&m.ba&&t.ba){const n=t.ba+m.ba-(b?.ba||0),u=(t.used?.banana||0)+(m.used?.banana||0)-(b?.used?.banana||0);return{...m,ba:n,n:n===1?'Banane':n+' Bananen',k:Math.round(m.k/m.ba*n),pr:+(m.pr/m.ba*n).toFixed(1),used:{banana:u}}}
 if(tag&&w.length===4)return t.st==='eaten'&&m.st!=='eaten'?t:m;
 if(istObj(m)&&istObj(t))return vereineObj(istObj(b)?b:{},m,t,w,neu);
 if(w[0]==='extras'&&Array.isArray(m)&&Array.isArray(t)){const B=b||[];return[...t.filter(x=>m.includes(x)||!B.includes(x)),...m.filter(x=>!t.includes(x)&&!B.includes(x))]}
 return m}
function vereineObj(b,m,t,w,neu){const o={};for(const k of new Set([...Object.keys(t),...Object.keys(m)])){const M=k in m,T=k in t,B=k in b;
  if(M&&T)o[k]=vereine(b[k],m[k],t[k],[...w,k],neu);
  // Fehlt es auf einer Seite: gelöscht, wenn die andere nichts daran geändert hat. Sonst behalten.
  else if(!(B&&gleich(b[k],M?m[k]:t[k])))o[k]=M?m[k]:t[k]}return o}
