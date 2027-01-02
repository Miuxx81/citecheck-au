const API = "https://api.prod.legislation.gov.au/v1";
const q = (o) => Object.entries(o).map(([k, v]) => `$${k}=${encodeURIComponent(v)}`).join("&");
const t = async (label, url) => { const b = performance.now(); try { const r = await fetch(url, { signal: AbortSignal.timeout(40000) }); const x = await r.text(); let n = ""; try { n = JSON.parse(x).value?.length ?? ""; } catch {} console.log(`REQ ${label} | ${r.status} | ${Math.round(performance.now() - b)} ms | ${x.length} B | ${n} rows | ${r.ok ? "" : x.slice(0, 160)}`); } catch (e) { console.log(`REQ ${label} | ${e.message} ${Math.round(performance.now() - b)} ms`); } await new Promise((d) => setTimeout(d, 400)); };
const S = "id,name,collection,status,isInForce,nameHistory";
for (const name of ["Privacy Protection Act 1997", "Privacy Act 1998", "Trade Practices Act 1974"]) {
  const y = name.slice(-4);
  for (let i = 0; i < 2; i++) {
    await t(`${name} name eq`, `${API}/titles?${q({ filter: `name eq '${name}'`, select: S, top: 5 })}`);
    await t(`${name} name eq + collection`, `${API}/titles?${q({ filter: `collection eq 'Act' and name eq '${name}'`, select: S, top: 5 })}`);
    await t(`${name} name eq + collection + year`, `${API}/titles?${q({ filter: `collection eq 'Act' and year eq ${y} and name eq '${name}'`, select: S, top: 5 })}`);
    await t(`${name} year list`, `${API}/titles?${q({ filter: `collection eq 'Act' and year eq ${y}`, select: S, top: 500 })}`);
    await t(`${name} year list, names only`, `${API}/titles?${q({ filter: `collection eq 'Act' and year eq ${y}`, select: "id,nameHistory", top: 500 })}`);
    await t(`${name} history any`, `${API}/titles?${q({ filter: `collection eq 'Act' and year eq ${y} and nameHistory/any(n: n/name eq '${name}')`, select: S, top: 5 })}`);
  }
}
for (const id of ["C2004A00109", "C2004A03712"]) for (let i = 0; i < 2; i++) await t(`title ${id}`, `${API}/titles('${id}')`);
