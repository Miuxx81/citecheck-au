import { readEpub } from "./js/epub.js"; import { parseAct } from "./js/statute.js"; import { Register } from "./js/frl.js";
const A="https://api.prod.legislation.gov.au/v1"; const u=(e,p)=>`${A}/${e}?${Object.entries(p).map(([k,v])=>`$${k}=${encodeURIComponent(v)}`).join("&")}`;
const one=await (await fetch(`${A}/titles('C2004A00109')`)).json(); console.log("TITLE",JSON.stringify(one).slice(0,1500));
const V=(n,extra="")=>u("versions",{filter:`${extra}name eq '${n}'`,select:"titleId,name,start,end",top:1});
const C="startswith(titleId,'C') and ";
const T=[["C missing PPA",V("Privacy Protection Act 1997",C)],["C WRA 1996",V("Workplace Relations Act 1996",C)],["plain WRA 1996",V("Workplace Relations Act 1996")],["C missing other",V("Data Fairness Act 2015",C)],["C asc TPA",V("Trade Practices Act 1974",C)],["C orderby TPA",u("versions",{filter:C+"name eq 'Trade Practices Act 1974'",orderby:"start desc",select:"titleId,name,start,end",top:1})],["C not CA missing",V("Animal Dignity Act 2003",C)]];
for(let round=0;round<3;round++)for(const [n,url] of T){const t=Date.now(); try{const r=await fetch(url,{signal:AbortSignal.timeout(40000)}); const s=await r.text(); let j=null; try{j=JSON.parse(s)}catch{}; const v=j?.value||[]; console.log("Q",round,n.padEnd(28),r.status,(Date.now()-t)+"ms",v.length,"bytes",s.length, JSON.stringify(v.find(x=>JSON.stringify(x).includes("Trade Practices Act 1974"))||v[0]||s.slice(0,200)).slice(0,400))}catch(e){console.log("Q",round,n,e.name,Date.now()-t)}}
const reg=new Register({readEpub:async(b)=>{const d=await readEpub(b); globalThis.docs=d; return d;},parseAct});
for(const n of ["Privacy Act 1988","Competition and Consumer Act 2010","Corporations Act 2001","Fair Work Act 2009","Evidence Act 1995"]){
  const {title}=await reg.findTitle(n); const v=await reg.findVersion(title.id); const act=await reg.readAct(title.id,v);
  console.log("ACT",n,v.registerId,act.provisions.length,"of",act.listed);
  const strip=h=>h.replace(/<[^>]+>/g,"").replace(/&#xa0;|&#160;|&nbsp;/g," ").replace(/&#x2011;/g,"-").replace(/\s+/g," ").trim();
  const have=new Map(); for(const p of act.provisions)have.set(p.number,(have.get(p.number)||0)+1);
  const toc=[]; for(const d of docs) for(const m of d.html.matchAll(/<p[^>]*class="[^"]*TOC5[^"]*"[^>]*>([\s\S]*?)<\/p>/gi)) toc.push(strip(m[1]));
  const need=new Map(); for(const t of toc){const k=t.split(" ")[0].replace(/\u2011/g,"-"); need.set(k,(need.get(k)||0)+1)}
  for(const [k,c] of need) if((have.get(k)||0)<c) console.log("  MISSING",k,c,have.get(k)||0,toc.filter(t=>t.split(" ")[0]===k).join(" || ").slice(0,300));
  const heads=docs.flatMap(d=>[...d.html.matchAll(/<p[^>]*class="([^"]*ActHead5[^"]*)"[^>]*>([\s\S]*?)<\/p>/gi)].map(m=>strip(m[2]))); console.log("  toc",toc.length,"heads",heads.length);
  for(const h of heads){const k=h.split(" ")[0]; if(!have.has(k)) console.log("  HEAD NOT PARSED",JSON.stringify(h.slice(0,120)));}
}
