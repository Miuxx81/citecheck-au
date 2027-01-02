import { readEpub } from "../js/epub.js"; import { parseAct } from "../js/statute.js"; import { indexOf } from "../js/support.js";
const API = "https://api.prod.legislation.gov.au/v1"; const t0 = performance.now();
const get = async (label, url, kind = "json") => { const b = performance.now(); const r = await fetch(url); const body = await (kind === "json" ? r.json() : r.arrayBuffer()); console.log(`REQ ${label} ${r.status} ${Math.round(performance.now() - b)} ms ${kind === "json" ? JSON.stringify(body).length : body.byteLength} B | cache-control=${r.headers.get("cache-control")} etag=${r.headers.get("etag")} age=${r.headers.get("age")} enc=${r.headers.get("content-encoding")} ranges=${r.headers.get("accept-ranges")}`); return body; };
for (const [name, id] of [["CCA", "C2004A00109"], ["Privacy", "C2004A03712"], ["Constitution", "C2004Q00685"], ["Corporations", "C2004A00818"]]) {
  const v = await get(`${name} version`, `${API}/versions/Find(titleId='${id}',asAtSpecification='Latest')`);
  const q = (f, extra = "") => `${API}/documents?$filter=${encodeURIComponent(f)}&$orderby=${encodeURIComponent("start desc,volumeNumber asc,rectificationVersionNumber desc")}&$select=titleId,registerId,start,retrospectiveStart,rectificationVersionNumber,uniqueTypeNumber,volumeNumber,sizeInBytes${extra}`;
  const now = await get(`${name} documents of version`, q(`titleId eq '${id}' and registerId eq '${v.registerId}' and format eq 'Epub' and type eq 'Primary'`));
  const any = await get(`${name} latest documents`, q(`titleId eq '${id}' and format eq 'Epub' and type eq 'Primary'`, "&$top=20"));
  console.log("   version", v.registerId, v.start, "| latest list", any.value?.slice(0, 6).map((x) => `${x.registerId}/${x.start?.slice(0, 10)}/v${x.volumeNumber}/${x.sizeInBytes}`).join(" "));
  const docs = now.value.filter((x, i, all) => all.findIndex((o) => o.volumeNumber === x.volumeNumber) === i);
  const b = performance.now();
  const parts = await Promise.all(docs.map((x) => get(`${name} epub v${x.volumeNumber}`, `${API}/documents(titleid='${x.titleId}',start=${x.start},retrospectivestart=${x.retrospectiveStart},rectificationversionnumber=${x.rectificationVersionNumber},type='Primary',uniqueTypeNumber=${x.uniqueTypeNumber},volumeNumber=${x.volumeNumber},format='Epub')`, "bytes")));
  const c = performance.now(); const read = (await Promise.all(parts.map(readEpub))).flat(); const d = performance.now(); const act = parseAct(read); const e = performance.now(); indexOf(act); const f = performance.now();
  console.log(`   TIME ${name}: download ${Math.round(c - b)}, unzip ${Math.round(d - c)}, parse ${Math.round(e - d)}, index ${Math.round(f - e)} ms; html ${read.reduce((n, x) => n + x.html.length, 0)} chars, ${act.provisions.length} provisions, kept JSON ${JSON.stringify(act).length}`);
}
