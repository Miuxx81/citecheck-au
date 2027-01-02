const API = "https://api.prod.legislation.gov.au/v1/titles";
const L = "collection eq 'LegislativeInstrument'";
for (const q of [
  `$filter=${L}&$top=1`,
  `$filter=${L} and isInForce eq true&$top=1&$count=true&$select=id,name`,
  `$filter=${L} and isInForce eq true and isPrincipal eq true&$top=1&$count=true&$select=id,name`,
  `$filter=${L} and contains(name,'Regulations')&$top=1&$count=true&$select=id,name`,
  `$filter=${L} and isInForce eq true and startswith(id,'F2024L')&$top=1&$count=true&$select=id,name`,
]) {
  await new Promise((done) => setTimeout(done, 1500));
  const reply = await fetch(`${API}?${q.replace(/ /g, "%20").replace(/'/g, "%27")}`, { signal: AbortSignal.timeout(90000) });
  console.log(`TRY ${reply.status} ${q}\n${(await reply.text()).slice(0, 900)}`);
}
