/* Section 7 of the studio: Creative Brain. Everything stays in this browser (IndexedDB). Nothing is generated, posted or charged. */
(function () {
  "use strict";
  const root = document.getElementById("brain"), E = window.TrinityEngine;
  if (!root) return;
  if (!E) { root.innerHTML = '<p class="small warn">omni/engine.js was not found next to index.html, so this section is off. Everything above still works.</p>'; return; }
  const el = id => document.getElementById(id), h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let state = { library: [], source: "", queue: [], approval: null, weights: { ...E.WEIGHTS } }, index = null, judged = [], dups = [], shown = 24, tab = "library";

  // ---------- storage ----------
  const db = new Promise(res => { try { const r = indexedDB.open("trinity-creative-brain", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } });
  const load = async () => { const d = await db; return d && new Promise(r => { const q = d.transaction("kv").objectStore("kv").get("state"); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); };
  const save = async () => { const d = await db; if (!d) return say("This browser is not saving data. Export before you close."); d.transaction("kv", "readwrite").objectStore("kv").put(state, "state"); };
  const say = t => { el("brMsg").textContent = t; };

  root.innerHTML = `
  <p class="small">Open a masterbook (.docx) or an idea list (.json). It is read here, in this browser, and never uploaded. Scores are first-pass estimates to sort by. They are not predictions of views.</p>
  <div class="row"><label class="btn" for="brFile" style="margin:0">Open file</label><input id="brFile" type="file" accept=".docx,.json" class="brHide">
   <button class="btn ghost" id="brBackup">Save backup</button><button class="btn ghost" id="brClear">Clear all</button><span class="small" id="brMsg" role="status"></span></div>
  <div id="brStats" class="row" style="margin-top:14px"></div>
  <div class="row brTabs" role="group" aria-label="Creative Brain views" style="margin:14px 0"><button class="btn" data-tab="library">Ideas</button><button class="btn" data-tab="dups">Repeats</button><button class="btn" data-tab="queue">Queue</button><button class="btn" data-tab="weights">Scoring</button></div>
  <div data-view="library"><div class="cols"><div><label for="brQ">Search ideas</label><input id="brQ" placeholder="perfume, website, soap"></div>
    <div><label for="brCall">Verdict</label><select id="brCall"><option value="">All</option><option>Keep</option><option>Rework the hook</option><option>Hold for proof</option><option>Cut or keep internal</option></select></div>
    <div><label for="brSeries">Series</label><select id="brSeries"></select></div></div>
   <p class="small" id="brCount"></p><div class="grid" id="brList"></div><div class="row" style="margin-top:14px"><button class="btn ghost" id="brMore">Show more</button></div></div>
  <div data-view="dups" hidden><p class="small">Pairs that say nearly the same thing. Publish one of each pair.</p><div class="scroll"><table><thead><tr><th>Alike</th><th>First</th><th>Second</th></tr></thead><tbody id="brDups"></tbody></table></div></div>
  <div data-view="queue" hidden><div class="cols"><div><label for="brStart">First day</label><input id="brStart" type="date"></div><div><label for="brPer">Posts per day</label><select id="brPer"><option>1</option><option>2</option><option>3</option><option>4</option></select></div>
     <div><label for="brTimes">Times, Bogotá</label><input id="brTimes" value="18:00"></div></div>
   <div class="row" style="margin:14px 0"><button class="btn" id="brPlan">Build calendar</button><button class="btn ghost" id="brCsv">Export calendar CSV</button><button class="btn ghost" id="brEmpty">Empty queue</button></div>
   <div class="card" id="brApproval"></div><div id="brQueue"></div></div>
  <div data-view="weights" hidden><p class="small">What matters most to you? Changing these re-sorts every idea. Change them on real results, not on a feeling.</p><div class="cols" id="brWeights"></div><button class="btn ghost" id="brReset" style="margin-top:14px">Back to defaults</button></div>`;

  // ---------- ideas ----------
  function judge() {
    index = state.library.length ? E.buildIndex(state.library) : null; dups = E.duplicates(state.library);
    judged = state.library.map(c => ({ c, v: E.verdict(c, null, state.weights) })).sort((a, b) => b.v.score - a.v.score);
    const n = judged.reduce((a, x) => (a[x.v.call] = (a[x.v.call] || 0) + 1, a), {});
    el("brStats").innerHTML = state.library.length ? [[state.library.length, "ideas"], [n["Keep"] || 0, "keep"], [n["Rework the hook"] || 0, "rework the hook"], [n["Hold for proof"] || 0, "need proof"], [n["Cut or keep internal"] || 0, "cut"], [dups.length, "near-repeats"], [state.queue.length, "in queue"]].map(([a, b]) => `<span class="tag">${a} ${b}</span>`).join("") : "";
    const s = [...new Set(state.library.map(c => c.series).filter(Boolean))].sort(), keep = el("brSeries").value;
    el("brSeries").innerHTML = '<option value="">All</option>' + s.map(x => `<option>${h(x)}</option>`).join(""); if (s.includes(keep)) el("brSeries").value = keep;
  }
  function filtered() {
    const hit = new Set(E.search(state.library, el("brQ").value)), call = el("brCall").value, ser = el("brSeries").value;
    return judged.filter(x => hit.has(x.c) && (!call || x.v.call === call) && (!ser || x.c.series === ser));
  }
  function drawIdeas() {
    const list = filtered(), queued = new Set(state.queue.map(x => x.id));
    el("brCount").textContent = state.library.length ? `${Math.min(shown, list.length)} of ${list.length} ideas${state.source ? " from " + state.source : ""}` : "No ideas yet. Open a file to begin.";
    el("brMore").hidden = list.length <= shown;
    el("brList").innerHTML = list.slice(0, shown).map(({ c, v }) => { const near = E.nearest(c, index, 1)[0];
      return `<article class="card"><div class="row"><span class="tag">${h(c.id)}</span><span class="tag">${h(c.format)}</span><b style="margin-left:auto">${v.score}</b></div>
      <h3 style="margin:10px 0 4px">${h(c.hook || c.title)}</h3><p class="small">${h(c.title)}${c.series ? " · " + h(c.series) : ""}</p><p class="small"><b>${v.call}</b>${near && near.similarity >= .3 ? `. Close to ${h(near.concept.id)} (${Math.round(near.similarity * 100)}% alike)` : ""}</p>
      ${v.gates.length ? `<ul class="small" style="padding-left:18px">${v.gates.map(g => `<li>${h(g.text)}</li>`).join("")}</ul>` : ""}
      <div class="row"><button class="btn" data-use="${h(c.id)}">Use in studio</button><button class="btn ghost" data-q="${h(c.id)}" ${queued.has(c.id) ? "disabled" : ""}>${queued.has(c.id) ? "In queue" : "Add to queue"}</button></div></article>`; }).join("");
  }
  function drawDups() { el("brDups").innerHTML = dups.length ? dups.slice(0, 150).map(d => `<tr><td>${Math.round(d.similarity * 100)}%</td><td><b>${h(d.a.id)}</b> ${h(d.a.title)}</td><td><b>${h(d.b.id)}</b> ${h(d.b.title)}</td></tr>`).join("") : '<tr><td colspan="3">No near-repeats.</td></tr>'; }

  // Hand an idea to the F1–F23 studio above
  const STYLE = { product: "F4", website: "F21", agent: "F20", business: "F17", education: "F12", "production-theory": "F12" };
  function use(c) {
    const own = (c.styles || []).find(s => DATA.templates.some(t => t.id === s)), car = /carousel/i.test(c.format);
    pick(own || (car ? "F13" : STYLE[E.pattern(c)])); fork = car ? "carousel" : "reel"; syncFork();
    el("inHook").value = c.hook || c.title; el("inProduct").value = c.product && c.product !== "None" ? c.product : c.title; if (c.audience) el("inNiche").value = c.audience;
    el("inClaim").value = c.payoff || el("inClaim").value; el("inContent").value = (c.beats || c.body || []).join("\n") || c.narration || c.purpose || "";
    syncCover(); el("packet").textContent = packet(); el("packet").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ---------- queue ----------
  async function drawQueue() {
    const q = state.queue, ok = await E.approvalValid(state.approval, q), planned = q.length > 0 && q.every(x => x.date);
    el("brApproval").innerHTML = !q.length ? '<p class="small">The queue is empty. Add ideas first.</p>' : ok
      ? `<b>This exact batch is approved.</b><p class="small">${q.length} posts, approved ${h(new Date(state.approval.at).toLocaleString())}. Fingerprint ${state.approval.hash.slice(0, 12)}. Any change to a hook, caption, date, time or platform cancels it. Approving does not publish anything.</p><button class="btn ghost" id="brRevoke">Remove approval</button>`
      : `<b>${state.approval ? "Something changed, so the approval no longer counts." : "Not approved."}</b><p class="small">Approval covers exactly these ${q.length} posts as written. It does not publish anything.</p><button class="btn orange" id="brApprove" ${planned ? "" : "disabled"}>Approve these ${q.length} posts</button>${planned ? "" : ' <span class="small">Build the calendar first.</span>'}`;
    el("brQueue").innerHTML = q.map((c, i) => { const g = E.gates(c); return `<div class="card" style="margin:10px 0"><div class="row"><b>${c.date ? h(c.date + " " + c.time) : "No date yet"}</b><span class="tag">${h(c.id)}</span><span class="tag">${h(c.format)}</span>
      <span class="row" style="margin-left:auto"><button class="btn ghost" data-up="${i}" aria-label="Move ${h(c.id)} up" ${i ? "" : "disabled"}>Up</button><button class="btn ghost" data-out="${i}">Remove</button></span></div>
      <label for="qh${i}">Hook</label><input id="qh${i}" data-edit="hook" data-i="${i}" value="${h(c.hook)}"><label for="qc${i}">Caption</label><textarea id="qc${i}" data-edit="caption" data-i="${i}">${h(c.caption)}</textarea>
      ${g.length ? `<p class="small">Before posting: ${g.map(x => h(x.text)).join(" ")}</p>` : ""}</div>`; }).join("");
  }
  function plan() {
    const start = el("brStart").value, perDay = +el("brPer").value, times = el("brTimes").value.split(",").map(s => s.trim()).filter(Boolean);
    if (!start) return say("Choose the first day."); if (!times.length || times.some(t => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return say("Write times like 18:00, 12:30.");
    if (times.length < perDay) return say(`Write ${perDay} times, separated by commas.`);
    state.queue = E.schedule(state.queue, { start, perDay, times }); save(); drawQueue(); say("Calendar built.");
  }
  const file = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

  function drawWeights() { el("brWeights").innerHTML = Object.entries(state.weights).map(([k, v]) => `<div><label for="w-${k}">${k[0].toUpperCase() + k.slice(1)} <b id="wv-${k}">${v}</b></label><input id="w-${k}" data-w="${k}" type="range" min="0" max="30" value="${v}"></div>`).join(""); }
  const all = () => { judge(); drawIdeas(); drawDups(); drawQueue(); drawWeights(); };
  function show(t) { tab = t; root.querySelectorAll("[data-view]").forEach(v => v.hidden = v.dataset.view !== t); root.querySelectorAll("[data-tab]").forEach(b => { b.className = "btn" + (b.dataset.tab === t ? "" : " ghost"); b.setAttribute("aria-pressed", b.dataset.tab === t); }); }

  // ---------- events ----------
  el("brFile").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return; say("Reading…");
    try {
      let list, extra = null;
      if (/\.docx$/i.test(f.name)) list = E.parseMasterbook(await E.docxToText(await f.arrayBuffer()));
      else { let j; try { j = JSON.parse(await f.text()); } catch (x) { throw new Error("Use a .docx masterbook or a .json idea list."); } if (Array.isArray(j)) list = j; else { list = j.library; extra = j; } }
      if (!Array.isArray(list) || !list.length || list.some(x => !x || !x.id || !(x.title || x.hook))) throw new Error("No ideas found in that file.");
      const seen = new Set(list.map(x => x.id)); if (seen.size !== list.length) throw new Error("Two ideas in that file share the same ID.");
      if (extra) state = { library: list, source: extra.source || f.name, queue: extra.queue || [], approval: extra.approval || null, weights: { ...E.WEIGHTS, ...(extra.weights || {}) } };
      else { state.library = list.concat(state.library.filter(x => !seen.has(x.id))); state.source = state.library.length > list.length ? "several files" : f.name; }
      shown = 24; all(); save(); say(`${list.length} ideas read.`);
    } catch (err) { say("Could not read it. " + err.message); }
  };
  root.addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset, find = id => state.library.find(x => x.id === id);
    if (d.tab) return show(d.tab);
    if (d.use) return use(find(d.use));
    if (d.q) { const c = find(d.q); state.queue.push({ platforms: ["instagram", "tiktok", "facebook"], ...c, date: "", time: "" }); save(); judge(); drawIdeas(); return drawQueue(); }
    if (d.out) { state.queue.splice(+d.out, 1); save(); judge(); drawIdeas(); return drawQueue(); }
    if (d.up) { const i = +d.up, q = state.queue; [q[i - 1], q[i]] = [q[i], q[i - 1]]; const [x, y] = [q[i - 1], q[i]]; [x.date, x.time, x.utc, y.date, y.time, y.utc] = [y.date, y.time, y.utc, x.date, x.time, x.utc]; save(); return drawQueue(); }
    if (b.id === "brMore") { shown += 24; return drawIdeas(); }
    if (b.id === "brPlan") return plan();
    if (b.id === "brCsv") { if (!state.queue.length || !state.queue.every(x => x.date)) return say("Build the calendar first."); return file("trinity-calendar.csv", E.calendarCsv(state.queue), "text/csv"); }
    if (b.id === "brEmpty") { state.queue = []; state.approval = null; save(); judge(); drawIdeas(); return drawQueue(); }
    if (b.id === "brApprove") { state.approval = { hash: await E.batchHash(state.queue), at: new Date().toISOString(), count: state.queue.length }; save(); return drawQueue(); }
    if (b.id === "brRevoke") { state.approval = null; save(); return drawQueue(); }
    if (b.id === "brBackup") return file("trinity-creative-brain-backup.json", JSON.stringify(state, null, 1), "application/json");
    if (b.id === "brClear") { if (b.dataset.sure) { delete b.dataset.sure; b.textContent = "Clear all"; state = { library: [], source: "", queue: [], approval: null, weights: { ...E.WEIGHTS } }; save(); all(); say("Cleared."); } else { b.dataset.sure = 1; b.textContent = "Press again to clear"; setTimeout(() => { delete b.dataset.sure; b.textContent = "Clear all"; }, 4000); } return; }
    if (b.id === "brReset") { state.weights = { ...E.WEIGHTS }; save(); return all(); }
  });
  root.addEventListener("input", e => { const d = e.target.dataset;
    if (d.w) { state.weights[d.w] = +e.target.value; el("wv-" + d.w).textContent = e.target.value; judge(); drawIdeas(); save(); }
    else if (["brQ", "brCall", "brSeries"].includes(e.target.id)) { shown = 24; drawIdeas(); } });
  root.addEventListener("change", async e => { const d = e.target.dataset; if (d.edit) { state.queue[+d.i][d.edit] = e.target.value; await save(); drawQueue(); } });

  const n = new Date(); n.setDate(n.getDate() + 1); el("brStart").value = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  show(tab); load().then(s => { if (s) state = { ...state, ...s, weights: { ...E.WEIGHTS, ...s.weights } }; all(); });
})();
