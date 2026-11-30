const T = 40, K = 5, HORIZONS = [2, 5, 7, 10];
const MAXC = K * Math.max(...HORIZONS);
const CW = 8, RH = 8, LG = 16;
const W = LG + MAXC * CW;
const STEP_MS = 55;
const NS = "http://www.w3.org/2000/svg";
const PENCIL = { joint: "#3d64b3", ar: "#c65a2e" };

const $ = (id) => document.getElementById(id);
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let H = 5, shown = MAXC, timer = null;

function postHeight() {
  requestAnimationFrame(() =>
    parent.postMessage({ figureHeight: document.body.scrollHeight, figure: "samplers" }, "*"));
}

function el(name, attrs, parent) {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

function band(svg, id, plan) {
  svg.querySelectorAll(":scope > :not(desc)").forEach(n => n.remove());
  const rows = H + 1, h = rows * RH;
  svg.setAttribute("viewBox", `0 0 ${W} ${h}`);
  const defs = el("defs", {}, svg);
  const pat = el("pattern", { id: `hatch-${id}`, width: 2.6, height: 2.6,
    patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("line", { x1: 1.3, y1: 0, x2: 1.3, y2: 2.6, stroke: PENCIL[id],
    "stroke-width": 1.15, "stroke-opacity": 0.8 }, pat);
  const clip = el("clipPath", { id: `clip-${id}` }, defs);
  const reveal = el("rect", { x: 0, y: -2, width: LG + shown * CW, height: h + 4 }, clip);

  for (let r = 0; r < rows; r++) {
    const t = el("text", { class: "rowlabel", x: 0, y: r * RH + RH * 0.72 }, svg);
    if (r === 0) t.textContent = "c";
    else {
      t.textContent = "x";
      el("tspan", { dy: "-0.38em", "font-size": "0.72em" }, t).textContent = r;
    }
  }
  const g = el("g", { "clip-path": `url(#clip-${id})` }, svg);
  for (const { row, from, to } of plan.work)
    el("rect", { x: LG + (from - 1) * CW, y: row * RH, width: (to - from + 1) * CW,
      height: RH, fill: `url(#hatch-${id})` }, g);
  for (const { row, col } of plan.done)
    el("rect", { class: "done", x: LG + (col - 1) * CW, y: row * RH, width: CW, height: RH }, g);
  for (const { row, col } of plan.read)
    el("circle", { class: "read", cx: LG + (col - 0.5) * CW, cy: row * RH + RH / 2, r: 1.25 }, g);

  for (let c = 0; c <= MAXC; c++)
    el("line", { class: "gridline", x1: LG + c * CW, y1: 0, x2: LG + c * CW, y2: h }, svg);
  for (let r = 0; r <= rows; r++)
    el("line", { class: "gridline", x1: LG, y1: r * RH, x2: W, y2: r * RH }, svg);
  el("rect", { class: "given", x: LG, y: 0, width: MAXC * CW, height: RH }, svg);
  const cursor = el("line", { class: "cursor", x1: 0, y1: -1.5, x2: 0, y2: h + 1.5,
    visibility: "hidden" }, svg);
  return { reveal, cursor };
}

function jointPlan() {
  const work = [], done = [], read = [];
  for (let i = 1; i <= H; i++) { work.push({ row: i, from: 1, to: T }); done.push({ row: i, col: T }); }
  for (let c = 1; c <= T; c++) read.push({ row: 0, col: c });
  return { work, done, read };
}

function arPlan() {
  const work = [], done = [], read = [];
  for (let i = 1; i <= H; i++) {
    const from = K * (i - 1) + 1, to = K * i;
    work.push({ row: i, from, to });
    done.push({ row: i, col: to });
    for (let c = from; c <= to; c++) read.push({ row: i - 1, col: c });
  }
  return { work, done, read };
}

const narrow = () => document.body.clientWidth < 560;

function axis() {
  const svg = $("axis"), big = narrow();
  svg.innerHTML = "";
  svg.setAttribute("viewBox", `0 0 ${W} ${big ? 24 : 19}`);
  el("line", { class: "tick", x1: LG, y1: 0.5, x2: W, y2: 0.5 }, svg);
  for (let c = 0; c <= MAXC; c += 10) {
    el("line", { class: "tick", x1: LG + c * CW, y1: 0.5, x2: LG + c * CW, y2: 3 }, svg);
    const label = el("text", { class: "ticklabel", x: LG + c * CW, y: big ? 11 : 9 }, svg);
    label.textContent = c;
    if (c + 10 > MAXC) label.style.textAnchor = "end";
  }
  const t = el("text", { class: "axistitle", x: W, y: big ? 23.5 : 18.4, "text-anchor": "end" }, svg);
  t.textContent = "denoising steps in sequence";
}

let bands = [];
function draw() {
  axis();
  bands = [band($("joint"), "joint", jointPlan()), band($("ar"), "ar", arPlan())];
  $("joint-count").textContent = `${T} in sequence`;
  $("ar-count").textContent = `${K} per frame, ${K * H} in sequence`;
  $("joint-desc").textContent = `Joint generation of ${H} frames. Each of the ${T} steps ` +
    `updates every frame and reads c, and all frames finish together at step ${T}.`;
  $("ar-desc").textContent = `Autoregressive generation of ${H} frames. Each frame takes ` +
    `${K} steps and reads the frame before it (c for the first), ${K * H} steps in all.`;
  for (const b of $("horizons").children)
    b.setAttribute("aria-pressed", String(Number(b.dataset.h) === H));
  postHeight();
}

function setShown(n) {
  shown = n;
  for (const { reveal, cursor } of bands) {
    reveal.setAttribute("width", LG + n * CW);
    const x = LG + n * CW;
    cursor.setAttribute("x1", x); cursor.setAttribute("x2", x);
    cursor.setAttribute("visibility", timer && n < MAXC ? "visible" : "hidden");
  }
  $("clock").textContent = timer ? `step ${n}` : "";
}

function stop() {
  clearInterval(timer); timer = null;
  $("run").textContent = "run";
  setShown(MAXC);
}

function run() {
  if (timer) { stop(); return; }
  $("run").textContent = "stop";
  timer = setInterval(() => {
    if (shown >= MAXC) { stop(); return; }
    setShown(shown + 1);
  }, STEP_MS);
  setShown(0);
}

for (const h of HORIZONS) {
  const b = document.createElement("button");
  b.textContent = h; b.dataset.h = h;
  b.setAttribute("aria-label", `H = ${h}`);
  b.addEventListener("click", () => { if (timer) stop(); H = h; draw(); });
  $("horizons").appendChild(b);
}
const sync = () => { for (const b of $("horizons").children) b.classList.toggle("active", Number(b.dataset.h) === H); };
$("horizons").addEventListener("click", sync);
if (reduced) $("run").hidden = true;
else $("run").addEventListener("click", run);

draw(); sync();
let wasNarrow = narrow();
window.addEventListener("resize", () => {
  if (narrow() !== wasNarrow) { wasNarrow = narrow(); if (timer) stop(); draw(); }
  else postHeight();
});
