const test = require("node:test"), assert = require("node:assert"), zlib = require("node:zlib"), E = load();
// engine.js is a plain page script, and the folder around it is an ES module package, so it is run directly.
function load() { const module = { exports: {} }; new Function("module", require("node:fs").readFileSync(require("node:path").join(__dirname, "../omni/engine.js"), "utf8"))(module); return module.exports; }
// Smallest zip that a .docx reader accepts. All content here is made up for the tests.
function docx(paras) {
  const xml = Buffer.from("<w:document><w:body>" + paras.map(p => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join("") + "</w:body></w:document>"), z = zlib.deflateRawSync(xml), name = Buffer.from("word/document.xml");
  const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt16LE(name.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt16LE(name.length, 28);
  const e = Buffer.alloc(22), at = 30 + name.length + z.length; e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 10); e.writeUInt32LE(at, 16);
  const b = Buffer.concat([l, name, z, c, name, e]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const BOOK = ["Cover", "Day 1 / 12:00 / TR-001-R2", "Paper cup &amp; lid", "Series WHAT IF? / Reel / Monday", "Hook Why is the lid separate?", "Narration One fold. No lid.", "CTA Would you use it?",
  "Day 1 / 18:00 / TR-001-C1", "Batch manifest", "Series AI SECRETS / Carousel / Monday", "Hook Every batch needs a manifest.", "Slide 1: hook", "Day 2 / 12:00 / TR-002-R3", "Desk agent", "Series THE JARVIS CHRONICLES / Reel / Tuesday", "Hook Can it sort my desk?"];
const book = async () => E.parseMasterbook(await E.docxToText(docx(BOOK)));

test("reads a compressed .docx into ideas", async () => {
  const l = await book(); assert.equal(l.length, 3); assert.equal(l[0].title, "Paper cup & lid"); assert.equal(l[0].series, "WHAT IF?"); assert.equal(l[0].format, "Reel"); assert.equal(l[0].cta, "Would you use it?"); assert.deepEqual(l[1].body, ["Slide 1: hook"]);
});
test("rejects a file that is not a .docx", async () => { await assert.rejects(E.docxToText(new ArrayBuffer(64)), /not a valid/); });
test("insider topics are cut and agent topics wait for proof, whatever they score", async () => {
  const l = await book(); assert.equal(E.verdict(l[1]).call, "Cut or keep internal");
  const top = { ...l[2], ratings: Object.fromEntries(Object.keys(E.WEIGHTS).map(k => [k, 10])) }; assert.equal(E.verdict(top).score, 100); assert.equal(E.verdict(top).call, "Hold for proof");
});
test("scores follow the weights", () => { const c = { id: "a", hook: "x", ratings: { ...Object.fromEntries(Object.keys(E.WEIGHTS).map(k => [k, 0])), hook: 10 } }; assert.equal(E.score(c), 15); assert.equal(E.score(c, { hook: 1 }), 100); assert.equal(E.score(c, { hook: 0 }), 0); });
test("finds a reworded repeat and leaves different ideas alone", () => {
  const l = [{ id: "1", title: "Umbrella with dry landing", hook: "Umbrellas soak your doorway." }, { id: "2", title: "Dry umbrella landing", hook: "An umbrella soaks the doorway." }, { id: "3", title: "Honey sculpture", hook: "We filmed honey." }];
  const d = E.duplicates(l); assert.equal(d.length, 1); assert.deepEqual([d[0].a.id, d[0].b.id], ["1", "2"]); assert.equal(E.nearest(l[0], E.buildIndex(l), 1)[0].concept.id, "2");
});
test("calendar: no type twice in a row when avoidable, fixed dates kept, nothing lost", () => {
  const l = ["product", "product", "website", "product", "education"].map((p, i) => ({ id: "i" + i, pattern: p })); l[4].fixedDate = "2027-01-07";
  const c = E.schedule(l, { start: "2027-01-04" }); assert.equal(new Set(c.map(x => x.id)).size, 5); assert.equal(c.find(x => x.id === "i4").date, "2027-01-07"); c.forEach((x, i) => i && assert.notEqual(x.pattern, c[i - 1].pattern));
});
test("calendar: a type that dominates is spread out, not left for the end", () => {
  const c = E.schedule(["w", "e", "p", "p", "p"].map((p, i) => ({ id: i, pattern: p })), { start: "2027-01-04" }); assert.equal(c.map(x => x.pattern).join(""), "pwpep");
});
test("several posts a day use the given times", () => { const c = E.schedule([1, 2, 3].map(i => ({ id: i, pattern: "p" + i })), { start: "2027-01-31", perDay: 2, times: ["12:00", "18:00"] }); assert.deepEqual(c.map(x => x.date + " " + x.time), ["2027-01-31 12:00", "2027-01-31 18:00", "2027-02-01 12:00"]); });
test("Bogotá evening is the next day in UTC", () => assert.equal(E.bogotaToUtc("2027-01-04", "20:30"), "2027-01-05T01:30:00Z"));
test("any material edit cancels the approval", async () => {
  const q = [{ id: "a", title: "t", hook: "h", format: "Reel", date: "2027-01-04", time: "18:00", platforms: ["instagram"], caption: "c", cta: "x" }], ok = { hash: await E.batchHash(q) };
  assert.equal(await E.approvalValid(ok, q), true); assert.equal(await E.approvalValid(null, q), false); assert.equal(await E.approvalValid(ok, q.concat(q)), false);
  for (const [k, v] of Object.entries({ hook: "h2", date: "2027-01-05", time: "18:01", platforms: ["tiktok"], caption: "c.", cta: "y" })) assert.equal(await E.approvalValid(ok, [{ ...q[0], [k]: v }]), false, k);
});
test("CSV matches the calendar sheet and cannot run formulas", () => {
  const r = E.calendarCsv([{ id: "a", date: "2027-01-04", time: "18:00", title: 'Say "hi", now', hook: "=1+1", platforms: ["instagram", "tiktok"] }]).split("\r\n");
  assert.equal(r[0], "Date,Time,Topic,Format,Platforms,Hook,Objective,Product,Audience,CTA,Priority,References"); assert.ok(r[1].includes('"Say ""hi"", now"')); assert.ok(r[1].includes("'=1+1")); assert.ok(r[1].includes('"instagram, tiktok"'));
});
test("search needs every word", () => { const l = [{ id: "1", title: "Glass bottle site", hook: "" }, { id: "2", title: "Glass table", hook: "" }]; assert.deepEqual(E.search(l, "glass bottle").map(x => x.id), ["1"]); assert.equal(E.search(l, "").length, 2); });
