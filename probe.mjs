const A="https://api.prod.legislation.gov.au/v1"; const u=(e,p)=>`${A}/${e}?${Object.entries(p).map(([k,v])=>`$${k}=${encodeURIComponent(v)}`).join("&")}`;
const S="id,name,collection,isInForce";
const T=[
 ["titles name eq (missing)",u("titles",{filter:"name eq 'Privacy Protection Act 1997'",select:S,top:5})],
 ["versions name eq + orderby (missing)",u("versions",{filter:"name eq 'Privacy Protection Act 1997'",orderby:"start desc",select:"titleId,name,start,end",top:1})],
 ["versions name eq no orderby (missing)",u("versions",{filter:"name eq 'Privacy Protection Act 1997'",select:"titleId,name,start,end",top:1})],
 ["versions name eq + orderby (TPA)",u("versions",{filter:"name eq 'Trade Practices Act 1974'",orderby:"start desc",select:"titleId,name,start,end",top:1})],
 ["contains bare + coll",u("titles",{filter:"contains(name,'Privacy Protection Act') and collection eq 'Act'",select:S,top:50})],
 ["contains Privacy + coll top50",u("titles",{filter:"contains(name,'Privacy') and collection eq 'Act'",select:S,top:50})],
 ["contains Privacy + coll top10",u("titles",{filter:"contains(name,'Privacy') and collection eq 'Act'",select:S,top:10})],
 ["contains Privacy no coll",u("titles",{filter:"contains(name,'Privacy')",select:S,top:50})],
 ["startswith Privacy",u("titles",{filter:"startswith(name,'Privacy')",select:S,top:50})],
 ["startswith Privacy Act",u("titles",{filter:"startswith(name,'Privacy Act')",select:S,top:50})],
 ["contains Privacy Act + coll",u("titles",{filter:"contains(name,'Privacy Act') and collection eq 'Act'",select:S,top:20})],
];
for(let round=0;round<3;round++)for(const [n,url] of T){const t=Date.now(); try{const r=await fetch(url,{signal:AbortSignal.timeout(40000)}); const j=await r.json().catch(()=>null); console.log(round,n.padEnd(40),r.status,(Date.now()-t)+"ms",j?.value?.length,(j?.value||[]).slice(0,4).map(x=>x.name).join(" | ").slice(0,160))}catch(e){console.log(round,n,e.name,Date.now()-t)}}
