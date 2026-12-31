import { readEpub } from "./js/epub.js"; import { parseAct } from "./js/statute.js"; import { Register } from "./js/frl.js";
const A="https://api.prod.legislation.gov.au/v1"; const u=(e,p)=>`${A}/${e}?${Object.entries(p).map(([k,v])=>`$${k}=${encodeURIComponent(v)}`).join("&")}`;
const one=await (await fetch(`${A}/titles('C2004A00109')`)).json(); console.log("TITLE",JSON.stringify(one).slice(0,1500));
const T=[
 ["titles year+coll top100",u("titles",{filter:"collection eq 'Act' and year eq 1974",select:"id,name,nameHistory",top:100})],
 ["titles year+coll top500",u("titles",{filter:"collection eq 'Act' and year eq 1974",select:"id,name,nameHistory",top:500})],
 ["titles year+coll 1997",u("titles",{filter:"collection eq 'Act' and year eq 1997",select:"id,name,nameHistory",top:500})],
 ["versions + collection",u("versions",{filter:"collection eq 'Act' and name eq 'Trade Practices Act 1974'",select:"titleId,name,start,end",top:1})],
 ["versions + startswith id",u("versions",{filter:"startswith(titleId,'C') and name eq 'Trade Practices Act 1974'",select:"titleId,name,start,end",top:1})],
];
for(let round=0;round<2;round++)for(const [n,url] of T){const t=Date.now(); try{const r=await fetch(url,{signal:AbortSignal.timeout(40000)}); const s=await r.text(); let j=null; try{j=JSON.parse(s)}catch{}; const v=j?.value||[]; console.log("Q",round,n.padEnd(28),r.status,(Date.now()-t)+"ms",v.length,"bytes",s.length, JSON.stringify(v.find(x=>JSON.stringify(x).includes("Trade Practices Act 1974"))||v[0]||s.slice(0,200)).slice(0,400))}catch(e){console.log("Q",round,n,e.name,Date.now()-t)}}
const reg=new Register({readEpub:async(b)=>{const d=await readEpub(b); globalThis.docs=d; return d;},parseAct});
for(const n of ["Privacy Act 1988","Competition and Consumer Act 2010","Corporations Act 2001","Fair Work Act 2009","Evidence Act 1995"]){
  const {title}=await reg.findTitle(n); const v=await reg.findVersion(title.id); const act=await reg.readAct(title.id,v);
  console.log("ACT",n,v.registerId,act.provisions.length,"of",act.listed);
  const strip=h=>h.replace(/<[^>]+>/g,"").replace(/&#160;|&nbsp;/g," ").replace(/\s+/g," ").trim();
  const have=new Map(); for(const p of act.provisions)have.set(p.number,(have.get(p.number)||0)+1);
  const toc=[]; for(const d of docs) for(const m of d.html.matchAll(/<p[^>]*class="[^"]*TOC5[^"]*"[^>]*>([\s\S]*?)<\/p>/gi)) toc.push(strip(m[1]));
  const need=new Map(); for(const t of toc){const k=t.split(" ")[0]; need.set(k,(need.get(k)||0)+1)}
  for(const [k,c] of need) if((have.get(k)||0)<c) console.log("  MISSING",k,c,have.get(k)||0,toc.filter(t=>t.split(" ")[0]===k).join(" || ").slice(0,300));
  const heads=docs.flatMap(d=>[...d.html.matchAll(/<p[^>]*class="([^"]*ActHead5[^"]*)"[^>]*>([\s\S]*?)<\/p>/gi)].map(m=>strip(m[2]))); console.log("  toc",toc.length,"heads",heads.length);
  for(const h of heads){const k=h.split(" ")[0]; if(!have.has(k)) console.log("  HEAD NOT PARSED",JSON.stringify(h.slice(0,120)));}
}
