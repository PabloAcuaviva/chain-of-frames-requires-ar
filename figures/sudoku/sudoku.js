const DATA = "../../data/sudoku";
const START = "standard";
const PLAY_MS = 900;

const $ = (id) => document.getElementById(id);
const index = await (await fetch(`${DATA}/index.json`)).json();
const RULES = index.rules, N = RULES.length, FAM = index.families;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const GEO = index.geometry;
let key = null, ex = 0, meta = null, fidx = 0, playTimer = null, exploded = false;

function postHeight() {
  requestAnimationFrame(() =>
    parent.postMessage({ figureHeight: document.body.scrollHeight, figure: "sudoku" }, "*"));
}

const keyAt = (i, j) => (i === j ? RULES[i].id : `${RULES[j].id}+${RULES[i].id}`);
const ruleIndex = Object.fromEntries(RULES.map((r, i) => [r.id, i]));
function title(k) {
  if (k === "standard") return "Standard Sudoku";
  return k.split("+").map(id => RULES[ruleIndex[id]].name).join(" + ");
}
function status(k) {
  const f = FAM[k];
  if (f) return { standard: "standard rules only", single: "one extra rule" }[f.group] ?? "pair of extra rules";
  return index.absent[k] === "rules" ? "not in the data; the two rules conflict"
                                     : "not in the data; the two rules are drawn with the same marks";
}
const tech = (id) => index.techniques[id] || id.replaceAll("_", " ");
const cellName = (r, c) => `r${r + 1}c${c + 1}`;
const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

const chart = $("chart");
const at = {};
const labels = [];
for (let i = 0; i < N; i++) {
  for (let j = 0; j <= i; j++) {
    const k = keyAt(i, j), f = FAM[k];
    const el = document.createElement(f ? "button" : "span");
    el.className = "cell" + (f ? ` ${i === j ? "single" : "pair"}` : "");
    el.style.gridRow = i + 1; el.style.gridColumn = j + 1;
    el.dataset.i = i; el.dataset.j = j;
    if (f) {
      el.tabIndex = -1;
      el.setAttribute("aria-label", `${title(k)}, ${status(k)}`);
      el.addEventListener("click", () => select(k));
    }
    chart.appendChild(el);
    at[`${i},${j}`] = el;
  }
  const lab = document.createElement("button");
  lab.className = "lab"; lab.textContent = RULES[i].name; lab.tabIndex = -1;
  lab.setAttribute("aria-hidden", "true");
  lab.style.gridRow = i + 1; lab.style.gridColumn = `${i + 2} / -1`;
  lab.addEventListener("click", () => select(RULES[i].id));
  chart.appendChild(lab);
  labels.push(lab);
}

function clearGuides() {
  chart.querySelectorAll(".guide, .hot").forEach(n => n.classList.remove("guide", "hot"));
}
let selIJ = null;
function guide(i, j, hover = true) {
  clearGuides();
  for (let c = j; c <= i; c++) at[`${i},${c}`].classList.add("guide");
  for (let r = j; r <= i; r++) at[`${r},${j}`].classList.add("guide");
  labels[i].classList.add("guide"); labels[j].classList.add("guide");
  if (!hover) return;
  at[`${i},${j}`].classList.add("hot");
  const k = keyAt(i, j);
  dropAbsent();
  $("hover").textContent = `${title(k)}, ${status(k)}.`;
}
function unguide() {
  clearGuides();
  dropAbsent();
  $("hover").innerHTML = "&nbsp;";
  if (selIJ) guide(...selIJ, false);
}
function syncPickers() {
  const ids = !key || key === "standard" ? [] : key.split("+").map(id => ruleIndex[id]);
  $("pick-a").value = ids.length ? String(Math.min(...ids)) : "";
  $("pick-b").value = ids.length > 1 ? String(Math.max(...ids)) : "";
}
function dropAbsent() {
  if (!$("hover").classList.contains("not-in-data")) return false;
  $("hover").classList.remove("not-in-data");
  syncPickers();
  postHeight();
  return true;
}

chart.addEventListener("pointerover", (e) => {
  const c = e.target.closest(".cell");
  if (c) guide(Number(c.dataset.i), Number(c.dataset.j));
});
chart.addEventListener("pointerleave", unguide);
chart.addEventListener("focusin", (e) => {
  const c = e.target.closest(".cell");
  if (c) guide(Number(c.dataset.i), Number(c.dataset.j));
});
chart.addEventListener("focusout", unguide);

chart.addEventListener("keydown", (e) => {
  const c = e.target.closest(".cell");
  if (!c) return;
  let i = Number(c.dataset.i), j = Number(c.dataset.j);
  const steps = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
  let target = null;
  if (steps) {
    for (let [r, s] = [i + steps[0], j + steps[1]]; r >= 0 && r < N && s >= 0 && s <= r;
         r += steps[0], s += steps[1]) {
      if (at[`${r},${s}`].tagName === "BUTTON") { target = at[`${r},${s}`]; break; }
    }
  } else if (e.key === "Home") {
    for (let s = 0; s <= i && !target; s++) if (at[`${i},${s}`].tagName === "BUTTON") target = at[`${i},${s}`];
  }
  else if (e.key === "End") target = at[`${i},${i}`];
  else return;
  e.preventDefault();
  if (target) { c.tabIndex = -1; target.tabIndex = 0; target.focus(); }
});

$("std").addEventListener("click", () => select("standard"));

for (const id of ["pick-a", "pick-b"]) {
  const s = $(id);
  s.innerHTML = `<option value="">none</option>` +
    RULES.map((r, i) => `<option value="${i}">${r.name}</option>`).join("");
  s.addEventListener("change", () => {
    const a = $("pick-a").value, b = $("pick-b").value;
    const picked = [a, b].filter(v => v !== "").map(Number);
    let k;
    if (!picked.length) k = "standard";
    else if (picked.length === 1 || picked[0] === picked[1]) k = RULES[picked[0]].id;
    else k = keyAt(Math.max(...picked), Math.min(...picked));
    $("hover").classList.toggle("not-in-data", !FAM[k]);
    if (FAM[k]) { select(k); $("hover").innerHTML = "&nbsp;"; }
    else $("hover").textContent = `${title(k)}, ${status(k)}.`;
    postHeight();
  });
}

function markSelection() {
  chart.querySelectorAll(".sel").forEach(n => n.classList.remove("sel"));
  chart.querySelectorAll("button.cell").forEach(n => { n.tabIndex = -1; });
  $("std").setAttribute("aria-pressed", String(key === "standard"));
  let focusable = at[`0,0`];
  if (key !== "standard") {
    const ids = key.split("+").map(id => ruleIndex[id]);
    const i = Math.max(...ids), j = Math.min(...ids);
    at[`${i},${j}`].classList.add("sel");
    ids.forEach(r => labels[r].classList.add("sel"));
    focusable = at[`${i},${j}`];
    selIJ = [i, j];
  } else selIJ = null;
  syncPickers();
  focusable.tabIndex = 0;
  if (dropAbsent() || !chart.contains(document.activeElement)) unguide();
}

const total = N * (N - 1) / 2;
const counts = index.counts;
$("key").innerHTML = [
  ["single", "one extra rule", counts.single],
  ["pair", "pair of extra rules", counts.pair],
  ["", "pair not in the data", total - counts.pair],
].map(([c, t, n]) => `<li><span class="sw ${c}" aria-hidden="true"></span>${t} <b>${n}</b></li>`).join("");

const gapIndex = () => (exploded ? GEO.gaps.length - 1 : 0);
const fsrc = (f, gi = gapIndex()) => `${DATA}/${key}/${ex}/frame_${String(f).padStart(3, "0")}` +
  (GEO.gaps[gi] ? `_gap_${GEO.gaps[gi]}.png` : ".png");
const preload = () => { for (let f = 1; f < meta.frames; f++) new Image().src = fsrc(f); };

async function select(k, example = 0) {
  stopPlay();
  key = k; ex = example;
  const fam = FAM[k];
  markSelection();
  $("fam-title").textContent = title(k);
  $("fam-sub").textContent = status(k);
  const chips = $("examples");
  chips.innerHTML = "";
  if (fam.examples.length > 1) fam.examples.forEach((_, i) => {
    const b = document.createElement("button");
    b.textContent = i + 1;
    b.setAttribute("aria-label", `Example ${i + 1}`);
    b.classList.toggle("active", i === ex);
    b.addEventListener("click", () => select(k, i));
    chips.appendChild(b);
  });
  renderRules(fam.instructions);
  meta = await (await fetch(`${DATA}/${k}/${ex}/meta.json`)).json();
  if (key !== k || ex !== example) return;
  placedAt = {};
  meta.steps.forEach((st, f) => st.rounds.forEach(r =>
    r.placed.forEach(([r0, c0, v]) => { placedAt[`${r0},${c0}`] = [f, v]; })));
  preload();
  buildTimeline();
  setFrame(0);
}

function renderRules(ins) {
  const goal = $("goal");
  goal.innerHTML = `<span class="runin">Goal.</span> `;
  goal.append(ins.objective || "");
  $("rules").replaceChildren(...(ins.rules || []).map(t => {
    const li = document.createElement("li"); li.textContent = t; return li;
  }));
  $("legend").replaceChildren(...(ins.visual_legend || []).map(t => {
    const li = document.createElement("li"); li.textContent = t; return li;
  }));
}

function caption(f) {
  const last = meta.frames - 1;
  if (f === 0) return `<b>Frame 0</b> of ${last}. The puzzle as given, with ${meta.givens} digits.`;
  const parts = [];
  let pending = [];
  const flush = () => {
    if (!pending.length) return;
    const names = [...new Set(pending.map(r => tech(r.technique)))];
    const cells = [...new Set(pending.flatMap(r => r.eliminated.map(([r0, c0]) => cellName(r0, c0))))];
    const where = cells.length <= 3 ? list(cells) : `${cells.length} cells`;
    parts.push(`${list(names)} ${names.length > 1 ? "remove" : "removes"} candidates from ${where}`);
    pending = [];
  };
  for (const r of meta.steps[f].rounds) {
    if (!r.placed.length) { pending.push(r); continue; }
    flush();
    const p = r.placed;
    const what = p.length <= 4 ? list(p.map(([r0, c0, v]) => `${v} at ${cellName(r0, c0)}`))
                               : `${p.length} digits`;
    const cut = r.eliminated.length ? `removes candidates and places ` : `places `;
    parts.push(`${tech(r.technique)} ${cut}${what}`);
  }
  flush();
  const text = parts.map((p, i) => (i ? p[0].toLowerCase() + p.slice(1) : p)).join(", then ");
  return `<b>Frame ${f}</b> of ${last}. ${text}.`;
}

function ring(slot, cls) {
  const b = GEO.slot_bounds[gapIndex()][slot[0]]?.[slot[1]];
  if (!b) return null;
  const el = document.createElement("span");
  el.className = `ring ${cls}`;
  Object.assign(el.style, { left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2]}%`, height: `${b[3]}%` });
  return el;
}

const narrow = window.matchMedia("(max-width: 640px)");
let grow = 1;
function fit() {
  const box = $("imgbox"), cs = getComputedStyle(box);
  const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  $("imginner").style.width = `${exploded || narrow.matches ? avail : avail / grow}px`;
}

function setFrame(f) {
  fidx = Math.max(0, Math.min(meta.frames - 1, f));
  const img = $("frame-img");
  img.src = fsrc(fidx);
  const cap = caption(fidx);
  $("step-label").innerHTML = cap;
  img.alt = $("step-label").textContent;
  drawRings();
  if (hoverSlot) readSlot(...hoverSlot);
  [...$("timeline").children].forEach((c, i) => {
    c.classList.toggle("done", i <= fidx);
    c.classList.toggle("current", i === fidx);
  });
}

function drawRings() {
  const inner = $("imginner");
  inner.querySelectorAll(".ring").forEach(n => n.remove());
  for (const s of meta.steps[fidx].slots) { const r = ring(s, "placed"); if (r) inner.appendChild(r); }
}

$("btn-gap").addEventListener("click", () => {
  exploded = !exploded;
  $("btn-gap").setAttribute("aria-pressed", String(exploded));
  clearHover();
  const img = $("frame-img");
  img.src = fsrc(fidx);
  drawRings();
  img.decode().catch(() => {}).then(fit);
  preload();
});

let placedAt = {}, hoverSlot = null;

function clearHover() {
  $("hover-box").hidden = true;
  $("slot-read").innerHTML = "&nbsp;";
  hoverSlot = null;
}

function readSlot(sr, sc) {
  const [dr, dc] = GEO.offset;
  const y = sr - dr, x = sc - dc;
  let what;
  if (y % 2 && x % 2) {
    const r = (y - 1) / 2, c = (x - 1) / 2, given = meta.grid[r][c];
    const p = placedAt[`${r},${c}`];
    what = given ? `${cellName(r, c)}, ${given} given`
         : p && p[0] <= fidx ? `${cellName(r, c)}, ${p[1]} placed in frame ${p[0]}`
         : `${cellName(r, c)}, empty`;
  } else if (y % 2 || x % 2) {
    const [a, b] = y % 2 ? [[(y - 1) / 2, x / 2 - 1], [(y - 1) / 2, x / 2]]
                         : [[y / 2 - 1, (x - 1) / 2], [y / 2, (x - 1) / 2]];
    const ins = [a, b].filter(([r, c]) => r >= 0 && c >= 0 && r < 9 && c < 9);
    what = ins.length === 2 ? `edge between ${cellName(...a)} and ${cellName(...b)}`
                            : `outer edge of ${cellName(...ins[0])}`;
  } else what = "corner";
  $("slot-read").textContent = what;
}

function pointerPercent(e) {
  const inner = $("imginner"), rect = inner.getBoundingClientRect();
  const th = -(parseFloat(getComputedStyle($("imgbox")).getPropertyValue("--lean-print")) || 0) * Math.PI / 180;
  const dx = e.clientX - (rect.left + rect.width / 2), dy = e.clientY - (rect.top + rect.height / 2);
  const w = inner.offsetWidth, h = inner.offsetHeight;
  return [((dx * Math.cos(th) - dy * Math.sin(th) + w / 2) / w) * 100,
          ((dx * Math.sin(th) + dy * Math.cos(th) + h / 2) / h) * 100];
}

function onHover(e) {
  if (!meta) return;
  const table = GEO.slot_bounds[gapIndex()];
  const [x, y] = pointerPercent(e);
  let hit = null;
  for (let r = 0; r < table.length && !hit; r++) {
    for (let c = 0; c < table[r].length; c++) {
      const [left, top, w, h] = table[r][c];
      if (x >= left && x <= left + w && y >= top && y <= top + h) { hit = [r, c, left, top, w, h]; break; }
    }
  }
  if (!hit) { clearHover(); return; }
  const [r, c, left, top, w, h] = hit;
  Object.assign($("hover-box").style, { left: `${left}%`, top: `${top}%`, width: `${w}%`, height: `${h}%` });
  $("hover-box").hidden = false;
  hoverSlot = [r, c];
  readSlot(r, c);
}
$("imginner").addEventListener("pointermove", onHover);
$("imginner").addEventListener("pointerdown", onHover);
$("imginner").addEventListener("pointerleave", clearHover);

function buildTimeline() {
  const tl = $("timeline");
  tl.innerHTML = "";
  tl.style.setProperty("--cols", Math.min(meta.frames, 21));
  for (let f = 0; f < meta.frames; f++) {
    const c = document.createElement("button");
    c.className = "cell"; c.tabIndex = -1;
    c.setAttribute("aria-label", `Frame ${f}`);
    c.addEventListener("click", () => { stopPlay(); setFrame(f); });
    tl.appendChild(c);
  }
  postHeight();
}

$("timeline").addEventListener("keydown", (e) => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) { stopPlay(); setFrame(fidx + d); e.preventDefault(); }
  else if (e.key === "Home") { stopPlay(); setFrame(0); e.preventDefault(); }
  else if (e.key === "End") { stopPlay(); setFrame(meta.frames - 1); e.preventDefault(); }
});
$("prev").addEventListener("click", () => { stopPlay(); setFrame(fidx - 1); });
$("next").addEventListener("click", () => { stopPlay(); setFrame(fidx + 1); });
$("play").addEventListener("click", () => (playTimer ? stopPlay() : startPlay()));

function startPlay() {
  if (fidx >= meta.frames - 1) setFrame(0);
  $("play").textContent = "pause";
  playTimer = setInterval(() => {
    if (fidx >= meta.frames - 1) { stopPlay(); return; }
    setFrame(fidx + 1);
  }, reduced ? PLAY_MS * 1.5 : PLAY_MS);
}
function stopPlay() {
  clearInterval(playTimer); playTimer = null;
  $("play").textContent = "play";
}

$("frame-img").addEventListener("load", postHeight, { once: true });
window.addEventListener("resize", () => { fit(); postHeight(); });
const width = (src) => new Promise(res => {
  const im = new Image();
  im.onload = () => res(im.naturalWidth); im.onerror = () => res(0); im.src = src;
});
const [w0, w1] = await Promise.all([width(`${DATA}/standard/0/frame_000.png`),
  width(`${DATA}/standard/0/frame_000_gap_${GEO.gaps.at(-1)}.png`)]);
if (w0 && w1) grow = w1 / w0;
$("imginner").style.transition = "none";
fit();
requestAnimationFrame(() => { $("imginner").style.transition = ""; });
await select(START);
