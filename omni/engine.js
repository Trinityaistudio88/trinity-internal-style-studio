/* Trinity Creative Brain engine. No dependencies, no network, no generation, no publishing.
   Classic script so index.html still opens from disk; also require()-able for the tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TrinityEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Initial hypotheses from Master Prompt 07 section 08. Change them only on measured results.
  const WEIGHTS = { originality: 20, audience: 15, hook: 15, visual: 15, value: 10, share: 10, commercial: 5, feasibility: 5, efficiency: 5 };

  // ---------- 1. Documents in ----------
  async function inflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function readZipEntry(buffer, name) {
    const b = new Uint8Array(buffer), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let end = b.length - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("This is not a valid .docx file.");
    let p = v.getUint32(end + 16, true);
    for (let i = v.getUint16(end + 10, true); i > 0; i--) {
      const nameLen = v.getUint16(p + 28, true);
      const entry = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
      if (entry === name) {
        const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), at = v.getUint32(p + 42, true);
        const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
        const data = b.slice(start, start + size);
        return method === 0 ? data : inflateRaw(data);
      }
      p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    throw new Error("The .docx file has no " + name + ".");
  }
  const unescapeXml = s => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  async function docxToText(buffer) {
    const xml = new TextDecoder().decode(await readZipEntry(buffer, "word/document.xml"));
    return xml.split(/<\/w:p>/).map(p => unescapeXml(
      (p.match(/<w:t(?: [^>]*)?>[^<]*<\/w:t>|<w:(?:br|tab)(?: [^>]*)?\/>/g) || [])
        .map(t => t.startsWith("<w:t>") || t.startsWith("<w:t ") ? t.replace(/<[^>]+>/g, "") : " ").join(""))).join("\n");
  }

  const FIELDS = { "Series": "series", "Hook": "hook", "Purpose and product": "purpose", "Skills and style": "style", "Reference / verify": "verify",
    "Narration": "narration", "Production": "production", "CTA": "cta", "Distribution": "distribution", "Caption": "caption" };
  function parseMasterbook(text) {
    const out = []; let c = null;
    for (const line of text.split(/\n/).map(s => s.trim()).filter(Boolean)) {
      const m = line.match(/^Day (\d+) \/ (\d\d:\d\d) \/ (TR-\d+-[RC]\d)$/);
      if (m) { c = { id: m[3], day: +m[1], slot: m[2], title: "", body: [] }; out.push(c); continue; }
      if (!c) continue;
      if (!c.title) { c.title = line; continue; }
      const key = Object.keys(FIELDS).find(k => line.startsWith(k + " ") && !(FIELDS[k] in c));
      if (key) c[FIELDS[key]] = line.slice(key.length + 1).trim(); else c.body.push(line);
    }
    for (const x of out) {
      const parts = (x.series || "").split(" / ");
      x.series = parts[0]; x.format = parts[1] || (x.id.includes("-C") ? "Carousel" : "Reel"); x.date = parts[2] || "";
    }
    return out;
  }

  // ---------- 2. Originality ----------
  const STOP = new Set("a an and are as at be before by can could do does for from has have how if in into is it its like make more not of on one or our out should so that the their them then there this to up was we what when where which who why will with without you your every never only than".split(" "));
  const stem = w => w.length > 4 ? w.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "") : w.replace(/s$/, "");
  const tokens = s => (String(s || "").toLowerCase().match(/[a-z0-9$]+/g) || []).filter(w => !STOP.has(w)).map(stem);
  const conceptText = c => [c.title, c.title, c.hook].join(" ");
  function fingerprint(c) {
    let h = 0x811c9dc5;
    for (const ch of [...new Set(tokens(conceptText(c)))].sort().join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  function buildIndex(list) {
    const df = new Map(), docs = list.map(c => { const t = tokens(conceptText(c)); new Set(t).forEach(w => df.set(w, (df.get(w) || 0) + 1)); return t; });
    return { list, vectors: docs.map(t => vector(t, df, list.length)), df };
  }
  function vector(t, df, n) {
    const v = new Map(); t.forEach(w => v.set(w, (v.get(w) || 0) + 1));
    let norm = 0;
    v.forEach((tf, w) => { const x = tf * Math.log(1 + n / (df.get(w) || 1)); v.set(w, x); norm += x * x; });
    norm = Math.sqrt(norm) || 1; v.forEach((x, w) => v.set(w, x / norm)); return v;
  }
  function cosine(a, b) { let s = 0; (a.size < b.size ? a : b).forEach((x, w) => { s += x * ((a.size < b.size ? b : a).get(w) || 0); }); return s; }
  function nearest(concept, index, limit = 3) {
    const v = vector(tokens(conceptText(concept)), index.df, index.list.length);
    return index.list.map((c, i) => ({ concept: c, similarity: cosine(v, index.vectors[i]) }))
      .filter(x => x.concept.id !== concept.id && x.similarity > 0).sort((a, b) => b.similarity - a.similarity).slice(0, limit);
  }
  function duplicates(list, threshold = 0.3) {
    const ix = buildIndex(list), out = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const s = cosine(ix.vectors[i], ix.vectors[j]);
      if (s >= threshold) out.push({ a: list[i], b: list[j], similarity: s });
    }
    return out.sort((x, y) => y.similarity - x.similarity);
  }

  // ---------- 3. Rules and scoring ----------
  // Words a buyer or casual viewer would not use. They mark production theory, not audience content.
  const INSIDER = /\b(idempoten\w*|schema|manifest|provenance|fingerprint\w*|dependenc\w*|entitlement\w*|routing|fallback\w*|batch\w*|horizon|reproducib\w*|taxonomy|reconciliation|attribution|ledger|queryable|versioned|token|asset|approv\w*|retry\w*|export|calendar|render\w*|contract|storyboard\w*|animatic|continuity|payoff|narration|metrics?|governance|audit\w*|cadence|benchmark|state|provider\w*|crop|destination\w*)\b/i;
  const PRODUCT_SERIES = ["WHAT IF?", "FROM $1 TO LUXURY", "THE MILLION-DOLLAR AD"];
  const PROOF_SERIES = ["THE JARVIS CHRONICLES", "THE INVISIBLE WORKFORCE", "BUILT BY TRINITY"];
  function pattern(c) {
    if (c.pattern) return c.pattern;
    if (PRODUCT_SERIES.includes(c.series)) return "product";
    if (c.series === "WEBSITES FROM THE FUTURE") return "website";
    if (PROOF_SERIES.includes(c.series)) return "agent";
    if (c.series === "THE BUSINESS BLUEPRINT") return "business";
    return INSIDER.test(c.title + " " + c.hook) ? "production-theory" : "education";
  }
  const PRESETS = { // first-pass editorial estimates, 0-10. Not measurements.
    "product":           { originality: 7, audience: 8, visual: 9, value: 6, share: 8, commercial: 8, feasibility: 6, efficiency: 5 },
    "website":           { originality: 8, audience: 7, visual: 9, value: 6, share: 8, commercial: 9, feasibility: 5, efficiency: 6 },
    "agent":             { originality: 6, audience: 6, visual: 5, value: 7, share: 5, commercial: 8, feasibility: 4, efficiency: 7 },
    "business":          { originality: 4, audience: 7, visual: 4, value: 7, share: 6, commercial: 6, feasibility: 9, efficiency: 9 },
    "education":         { originality: 5, audience: 6, visual: 5, value: 8, share: 7, commercial: 4, feasibility: 9, efficiency: 9 },
    "production-theory": { originality: 4, audience: 2, visual: 3, value: 4, share: 2, commercial: 2, feasibility: 9, efficiency: 9 }
  };
  function hookScore(hook) {
    const h = String(hook || ""), n = h.split(/\s+/).filter(Boolean).length; let s = 5;
    if (n >= 3 && n <= 9) s += 2; else if (n > 12) s -= 1;
    if (/\?$/.test(h)) s += 1;
    if (/\b(you|your|we|i|this)\b/i.test(h)) s += 1;
    if (/\d|\$/.test(h)) s += 1;
    if (INSIDER.test(h)) s -= 2;
    if (/\b(should|needs?|must)\b/i.test(h)) s -= 1;
    return Math.max(0, Math.min(10, s));
  }
  const rate = c => Object.assign({ hook: hookScore(c.hook) }, PRESETS[pattern(c)], c.ratings || {});
  function score(c, weights = WEIGHTS) {
    const r = rate(c), total = Object.values(weights).reduce((a, b) => a + b, 0);
    if (!total) return 0;
    return Math.round(Object.keys(weights).reduce((s, k) => s + (r[k] || 0) * weights[k], 0) / total * 100) / 10; // 0-100
  }
  // Hard gates. A score never lifts these.
  function gates(c) {
    const g = [], p = pattern(c), needs = new Set(c.needs || []);
    if (needs.has("ai-label") || (!c.needs && p === "product")) g.push({ code: "ai-label", text: "Turn on the AI label. Instagram stops recommending realistic AI that has no label." });
    if (needs.has("concept-tag") || (!c.needs && p === "product")) g.push({ code: "concept-tag", text: "Show CONCEPT on screen. It is not a product for sale." });
    if (needs.has("proof") || (!c.needs && p === "agent")) g.push({ code: "proof", text: "Needs a real recording of the working feature before production." });
    if (needs.has("working-site") || (!c.needs && p === "website")) g.push({ code: "working-site", text: "Build the page first, then record it. No mock-ups shown as live sites." });
    if (needs.has("source")) g.push({ code: "source", text: "Recheck the source on the day of posting." });
    if (needs.has("keyword")) g.push({ code: "keyword", text: "The free resource must exist and the keyword reply must be tested." });
    return g;
  }
  function verdict(c, index, weights) {
    const s = score(c, weights), near = index ? nearest(c, index, 1)[0] : null, p = pattern(c);
    let call = s >= 70 ? "Keep" : s >= 60 ? "Rework the hook" : "Cut or keep internal";
    if (p === "production-theory") call = "Cut or keep internal";
    if (p === "agent") call = "Hold for proof"; // a working recording decides, not a score
    return { score: s, pattern: p, call, nearest: near, gates: gates(c) };
  }

  // ---------- 4. Calendar ----------
  // Greedy: keeps the given priority, but never puts the same pattern on consecutive slots if any other item can go.
  function schedule(list, { start, perDay = 1, times = ["18:00"] }) {
    const left = list.slice(), out = []; let last = null, i = 0;
    const place = item => {
      const d = new Date(start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + Math.floor(i / perDay));
      const date = d.toISOString().slice(0, 10), time = times[i % perDay] || times[times.length - 1];
      out.push(Object.assign({}, item, { date, time, utc: bogotaToUtc(date, time) })); last = pattern(item); i++;
    };
    while (left.length) {
      const day = (() => { const d = new Date(start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + Math.floor(i / perDay)); return d.toISOString().slice(0, 10); })();
      let k = left.findIndex(x => x.fixedDate === day);
      if (k < 0) { // when one type fills more than half of what is left, use it now or it will bunch up at the end
        const free = left.filter(x => !x.fixedDate), n = {}; free.forEach(x => { const p = pattern(x); n[p] = (n[p] || 0) + 1; });
        const big = Object.keys(n).find(p => p !== last && n[p] > free.length / 2);
        if (big) k = left.findIndex(x => !x.fixedDate && pattern(x) === big);
      }
      if (k < 0) k = left.findIndex(x => !x.fixedDate && pattern(x) !== last);
      if (k < 0) k = left.findIndex(x => !x.fixedDate);
      if (k < 0) k = 0;
      place(left.splice(k, 1)[0]);
    }
    return out;
  }
  const bogotaToUtc = (date, time) => new Date(date + "T" + time + ":00-05:00").toISOString().replace(".000Z", "Z");

  // ---------- 5. Exact-batch approval ----------
  const MATERIAL = ["id", "title", "hook", "format", "date", "time", "platforms", "caption", "cta"];
  async function batchHash(items) {
    const text = JSON.stringify(items.map(x => MATERIAL.map(k => x[k] === undefined ? null : x[k])));
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  async function approvalValid(approval, items) { return !!approval && approval.hash === await batchHash(items); }

  // ---------- 6. Out: same twelve columns as the Trinity Content Calendar sheet read by TRI-18 ----------
  const COLUMNS = ["Date", "Time", "Topic", "Format", "Platforms", "Hook", "Objective", "Product", "Audience", "CTA", "Priority", "References"];
  const cell = v => { let s = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function calendarCsv(items) {
    return [COLUMNS.join(",")].concat(items.map(x => [x.date, x.time, x.title, x.format, (x.platforms || []).join(", "), x.hook, x.objective, x.product, x.audience, x.cta, x.priority || "Normal",
      [x.id].concat(x.sources || [], x.styles || []).join("; ")].map(cell).join(","))).join("\r\n") + "\r\n";
  }

  function search(list, q) {
    const words = tokens(q); if (!words.length) return list;
    return list.map(c => { const hay = tokens([c.id, c.title, c.title, c.hook, c.series, c.narration, c.verify, (c.body || []).join(" ")].join(" "));
      return { c, n: words.every(w => hay.some(h => h.startsWith(w))) ? words.reduce((s, w) => s + hay.filter(h => h.startsWith(w)).length, 0) : 0 }; })
      .filter(x => x.n).sort((a, b) => b.n - a.n).map(x => x.c);
  }

  return { WEIGHTS, COLUMNS, docxToText, parseMasterbook, fingerprint, buildIndex, nearest, duplicates, pattern, hookScore, score, rate, gates, verdict, schedule, bogotaToUtc, batchHash, approvalValid, calendarCsv, search };
});
