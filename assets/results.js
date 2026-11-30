const [R, RO, GI] = await Promise.all(["data/results/results.json", "data/rollouts/rollouts.json",
  "data/games/index.json"].map(u => fetch(u).then(r => r.json())));
for (const b of R.gol.backbones) if (b.id === "wan") b.name = "Wan2.2-TI2V-5B";

const SCHEME = {
  direct: { label: "Direct", color: "#8d8d8d", marker: "square", dash: "0.1 4.6" },
  joint: { label: "Joint", color: "#3d64b3", marker: "circle", dash: "7 3.6" },
  ar: { label: "AR", color: "#c65a2e", marker: "triangle", dash: "" },
};
const NS = "http://www.w3.org/2000/svg";
const num = (k) => k.toLocaleString("en-US");
const minus = (s) => String(s).replace(/^-/, "−");
const signed = (s) => (String(s).startsWith("-") ? minus(s) : `+${s}`);

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const c of kids.flat(Infinity)) if (c != null) e.append(c);
  return e;
}
function s(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  return e;
}

function shape(kind, cx, cy, r) {
  if (kind === "square") return s("rect", { x: cx - 0.88 * r, y: cy - 0.88 * r,
                                            width: 1.76 * r, height: 1.76 * r });
  if (kind === "circle") return s("circle", { cx, cy, r });
  const t = 1.16 * r;
  return s("path", { d: `M${cx} ${cy - t}L${cx + 0.98 * t} ${cy + 0.7 * t}` +
                        `L${cx - 0.98 * t} ${cy + 0.7 * t}Z` });
}
function mark(key) {
  const svg = s("svg", { class: "mk", viewBox: "0 0 12 12", width: 11, height: 11,
                         "aria-hidden": "true" });
  const m = shape(SCHEME[key].marker, 6, 6.4, 4.4);
  m.setAttribute("fill", SCHEME[key].color);
  svg.append(m);
  return svg;
}
const named = (key, text = SCHEME[key].label) => h("span", { class: "named" }, mark(key), text);

{
  const defs = s("defs");
  for (const [k, c] of Object.entries(SCHEME)) {
    const p = s("pattern", { id: `hatch-${k}`, width: 4.5, height: 4.5,
                             patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    p.append(s("line", { x1: 2.25, y1: 0, x2: 2.25, y2: 4.5, stroke: c.color,
                         "stroke-width": 1.5, "stroke-opacity": 0.8 }));
    defs.append(p);
  }
  const holder = s("svg", { width: 0, height: 0, "aria-hidden": "true", class: "sr" });
  holder.append(defs);
  document.body.append(holder);
}

const tip = h("div", { class: "tip note note--yellow", "aria-hidden": "true", hidden: "" });
document.body.append(tip);
function showTip(lines, x, y) {
  tip.replaceChildren(...lines);
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = x + 16, top = y + 18;
  if (left + r.width > innerWidth - 8) left = x - r.width - 16;
  if (top + r.height > innerHeight - 8) top = y - r.height - 14;
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${Math.max(8, top)}px`;
}
const hideTip = () => { tip.hidden = true; };
const line = (...kids) => h("div", {}, ...kids);
const countLines = (c) => [
  line(`${num(c.solved)} of ${num(c.n)} solved, ${c.pct}%`),
  c.lo ? line(`95% interval ${c.lo}–${c.hi}`) : null,
].filter(Boolean);

document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest || !e.target.closest(".chart")) hideTip();
});
window.addEventListener("scroll", hideTip, { passive: true });

const rate = (c, { pm = false, span } = {}) =>
  h("td", { colspan: span }, `${c.pct}%`, pm ? ` ±${c.pm}` : null);
const table = (caption, head, rows) => h("table", {}, h("caption", {}, caption),
  h("thead", {}, h("tr", {}, head.map(t => h("th", { scope: "col" }, t)))), h("tbody", {}, rows));
const row = (name, ...cells) => h("tr", {}, h("th", { scope: "row" }, name), cells);

function golHorizons() {
  const G = R.gol;
  return table("Game of Life solve rate by the number of frames ahead",
    ["Frames ahead", ...G.backbones.flatMap(b => ["direct", "joint", "ar"].map(k =>
      `${b.name}, ${SCHEME[k].label}`))],
    G.horizons.map(x => row(String(x), G.backbones.flatMap(b => ["direct", "joint", "ar"].map(k =>
      rate(G.rates[`${b.id}|${x}|${k}`]))))));
}

function golSteps() {
  const S = R.gol_steps;
  return table("Game of Life solve rate of LingBot-Video 1.3B joint generation by the number " +
               "of denoising steps, beside AR with 5 steps per frame",
    ["Frames ahead", ...S.steps.map(st => `Joint, ${st} steps`), "AR"],
    S.horizons.map(x => row(String(x), S.steps.map(st => rate(S.joint[`${x}|${st}`])),
                            rate(S.ar[String(x)]))));
}

function controls() {
  const C = R.controls;
  return table("Akari solve rate of models trained on altered videos",
    ["Training videos", "Joint", "AR"],
    [...C.rows.map(r => row(r.label, rate(r.joint, { pm: true }),
                            r.ar ? rate(r.ar, { pm: true }) : h("td", {}, "no model"))),
     row("Direct prediction", rate(C.direct, { pm: true, span: 2 }))]);
}

function puzzleGames() {
  const P = R.puzzles;
  const lead = (d) => h("td", {}, `${signed(d.d)} [${minus(d.lo)}, ${minus(d.hi)}]`);
  return table("Solve rate on ten puzzle games, and the lead of AR over joint generation in " +
               "points on the third of each game's puzzles with the shortest solutions and " +
               "the third with the longest",
    ["Game", "Direct", "Joint", "AR", "Lead, short solutions", "Lead, long solutions"],
    [...P.games, { name: "Mean", ...P.mean }].map(g => row(g.name,
      ["direct", "joint", "ar"].map(k => rate(g[k])), lead(g.short), lead(g.long))));
}

function lengthNumbers(A) {
  return table(`${A.name} solve rate by the number of frames in the solver's solution`,
    ["Frames", "Direct", "Joint", "AR", "AR − joint"],
    A.bins.map((b, i) => row(String(b),
      ["direct", "joint", "ar"].map(k => rate(A.by_bin[k][i], { pm: true })),
      (({ d, lo, hi }) => h("td", {}, `${minus(d)} [${minus(lo)}, ${minus(hi)}]`))(A.ar_minus_joint[i]))));
}

function pickable(svg, { count, at, show, clear, keys = ["ArrowLeft", "ArrowRight"], move }) {
  let active = -1;
  const focus = (i, x, y) => { active = i; show(i, x, y); };
  const off = () => { active = -1; clear(); };
  svg.addEventListener("pointermove", (e) => {
    const i = at(e);
    if (i != null) focus(i, e.clientX, e.clientY);
    else if (document.activeElement !== svg) off();
  });
  svg.addEventListener("pointerdown", (e) => {
    const i = at(e);
    if (i != null) focus(i, e.clientX, e.clientY);
  });
  svg.addEventListener("pointerleave", () => { if (document.activeElement !== svg) off(); });
  svg.addEventListener("focus", () => focus(Math.max(0, active)));
  svg.addEventListener("blur", off);
  svg.addEventListener("keydown", (e) => {
    const step = { [keys[0]]: -1, [keys[1]]: 1 }[e.key];
    const to = move ? move(Math.max(0, active), e.key) : null;
    let i = active;
    if (to != null) i = to;
    else if (step) i = Math.max(0, Math.min(count() - 1, active + step));
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = count() - 1;
    else if (e.key === "Escape") { off(); return; }
    else return;
    e.preventDefault();
    focus(i);
  });
  return { redraw: () => { if (active >= 0) show(active); } };
}
function onWidth(host, draw) {
  let width = 0;
  new ResizeObserver(() => {
    if (Math.round(host.clientWidth) !== width) { width = Math.round(host.clientWidth); draw(); }
  }).observe(host);
}
function sized(svg, W, H) {
  svg.replaceChildren();
  Object.entries({ viewBox: `0 0 ${W} ${H}`, width: W, height: H })
    .forEach(([k, v]) => svg.setAttribute(k, v));
}
function text(svg, cls, x, y, str, attrs = {}) {
  const t = s("text", { class: cls, x, y, ...attrs });
  t.textContent = str;
  svg.append(t);
  return t;
}
const schemeRows = (cells) => h("div", { class: "tip-rows" },
  [...cells].sort((a, b) => b.c.rate - a.c.rate).map(({ key, c, name }) => [
    named(key, name ?? SCHEME[key].label), h("span", { class: "v" }, `${c.pct}%`),
    h("span", { class: "c" }, c.lo ? `${c.lo}–${c.hi}` : "")]));

function rateBar(svg, key, c, { x, y, w, len, across }) {
  const col = SCHEME[key].color, r = Math.min(2.5, w / 2, len);
  if (len > 0.6) {
    const d = across
      ? `M${x} ${y}H${x + len - r}Q${x + len} ${y} ${x + len} ${y + r}` +
        `V${y + w - r}Q${x + len} ${y + w} ${x + len - r} ${y + w}H${x}Z`
      : `M${x} ${y}V${y - len + r}Q${x} ${y - len} ${x + r} ${y - len}` +
        `H${x + w - r}Q${x + w} ${y - len} ${x + w} ${y - len + r}V${y}Z`;
    svg.append(s("path", { class: "hbar", d, fill: `url(#hatch-${key})`, stroke: col }));
  }
  return col;
}

function golTable(root) {
  const G = R.gol, HZ = G.horizons, n = HZ.length, keys = ["direct", "joint", "ar"];
  const host = h("div", { class: "chart" });
  root.append(host);
  const svg = s("svg", { role: "img", tabindex: 0, "aria-label": "Game of Life solve rate of " +
    "direct, joint and AR generation two, five, seven and ten frames ahead, with each video " +
    "model. The numbers follow in a table." });
  host.append(svg);
  let g = null;
  function draw() {
    const W = Math.max(240, Math.round(host.clientWidth));
    const lw = 78, gg = 18, cg = 4, ch = 36, rg = 6, head = 48, gap = 22;
    const wideCw = (W - lw - gg - 2 * (n - 1) * cg) / (2 * n), wide = wideCw >= 34;
    const cw = wide ? wideCw : Math.min(64, (W - lw - (n - 1) * cg) / n);
    const gw = n * cw + (n - 1) * cg, bh = head + 3 * ch + 2 * rg;
    const blocks = wide ? [G.backbones] : G.backbones.map(b => [b]);
    const H = blocks.length * bh + (blocks.length - 1) * gap + 2;
    const cells = [];
    sized(svg, W, H);
    blocks.forEach((bs, bk) => {
      const y0 = bk * (bh + gap);
      text(svg, "tick", 0, y0 + 40, "Frames ahead");
      bs.forEach((b, bi) => {
        const x0 = lw + bi * (gw + gg);
        text(svg, "head", x0 + gw / 2, y0 + 13, b.name, { "text-anchor": "middle" });
        svg.append(s("line", { class: "cmid", x1: x0 + 2, x2: x0 + gw - 2, y1: y0 + 21, y2: y0 + 21 }));
        HZ.forEach((x, j) => text(svg, "tick", x0 + j * (cw + cg) + cw / 2, y0 + 40, x,
                                  { "text-anchor": "middle" }));
      });
      keys.forEach((k, i) => {
        const y = y0 + head + i * (ch + rg);
        const m = shape(SCHEME[k].marker, 6, y + ch / 2, 4.4);
        m.setAttribute("fill", SCHEME[k].color);
        svg.append(m);
        text(svg, "row-name", 16, y + ch / 2 + 4.5, SCHEME[k].label);
        bs.forEach((b, bi) => HZ.forEach((x, j) => {
          const c = G.rates[`${b.id}|${x}|${k}`], cx = lw + bi * (gw + gg) + j * (cw + cg);
          const len = ch * c.rate;
          if (len > 0.5) {
            svg.append(s("rect", { x: cx, y: y + ch - len, width: cw, height: len,
                                   fill: `url(#hatch-${k})` }));
            svg.append(s("line", { class: "level", stroke: SCHEME[k].color, x1: cx + 0.8,
                                   x2: cx + cw - 0.8, y1: y + ch - len, y2: y + ch - len }));
          }
          svg.append(s("rect", { class: "cellbox", x: cx, y, width: cw, height: ch }));
          text(svg, Number(c.pct) < 10 ? "val low" : "val", cx + cw / 2, y + ch / 2 + 4.5, c.pct,
               { "text-anchor": "middle" });
          cells.push({ x: cx, y, w: cw, h: ch, r: bk * 3 + i, col: bi * n + j, b, k, hz: x, c });
        }));
      });
    });
    cells.sort((a, b) => a.r - b.r || a.col - b.col);
    g = { cells, on: s("rect", { class: "cell-on", visibility: "hidden" }),
          hit: s("rect", { class: "hit", x: 0, y: 0, width: W, height: H }) };
    svg.append(g.on, g.hit);
    pick.redraw();
  }
  const pick = pickable(svg, {
    count: () => g.cells.length,
    at: (e) => {
      if (e.target !== g.hit) return null;
      const r = svg.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      const i = g.cells.findIndex(c => px >= c.x - 2 && px <= c.x + c.w + 2 &&
                                       py >= c.y - 3 && py <= c.y + c.h + 3);
      return i < 0 ? null : i;
    },
    move: (i, key) => {
      const c = g.cells[i];
      const dr = { ArrowUp: -1, ArrowDown: 1 }[key] ?? 0, dc = { ArrowLeft: -1, ArrowRight: 1 }[key] ?? 0;
      if (!dr && !dc) return null;
      const j = g.cells.findIndex(o => o.r === c.r + dr && o.col === c.col + dc);
      return j < 0 ? i : j;
    },
    show: (i, x, y) => {
      const c = g.cells[i];
      Object.entries({ x: c.x - 1.5, y: c.y - 1.5, width: c.w + 3, height: c.h + 3, visibility: "visible" })
        .forEach(([k, v]) => g.on.setAttribute(k, v));
      if (x == null) {
        const r = svg.getBoundingClientRect();
        x = r.left + c.x + c.w; y = r.top + c.y + c.h;
      }
      showTip([line(h("b", {}, `${SCHEME[c.k].label}, ${c.b.name}, ${c.hz} frames ahead`)),
               ...countLines(c.c)], x, y);
    },
    clear: () => { g.on.setAttribute("visibility", "hidden"); hideTip(); },
  });
  onWidth(host, draw);
}

function rowBars(host, spec) {
  const { rows } = spec, top = !!spec.namesAbove;
  const svg = s("svg", { role: "img", tabindex: 0, "aria-label": spec.label });
  host.append(svg);
  let g = null;
  function draw() {
    const W = Math.max(240, Math.round(host.clientWidth));
    const ml = top ? 8 : (spec.ml ?? 70), mr = 36, mt = spec.ref ? 26 : 6, mb = 44;
    const bh = spec.bh ?? 11, bgap = 3, name = top ? 18 : 0, pad = top ? 10 : 11, sepGap = 14;
    const heights = rows.map(r => {
      const k = r.cells.length + (r.missing ? 1 : 0);
      return name + k * bh + (k - 1) * bgap + pad;
    });
    const ys = [];
    let y = mt;
    rows.forEach((r, i) => { if (r.gapBefore) y += sepGap; ys.push(y); y += heights[i]; });
    const ph = y - mt, H = Math.round(y + mb);
    const X = (v) => ml + (W - ml - mr) * v / 100;
    g = { ys, heights, W };
    sized(svg, W, H);
    svg.append(g.band = s("rect", { class: "band", x: 0, width: W, visibility: "hidden" }));
    for (let v = 0; v <= 100; v += 10)
      svg.append(s("line", { class: "rule", x1: X(v), x2: X(v), y1: mt, y2: mt + ph }));
    for (let v = 0; v <= 100; v += 20) text(svg, "tick", X(v), mt + ph + 17, v, { "text-anchor": "middle" });
    text(svg, "axis", (X(0) + X(100)) / 2, mt + ph + 38, "Solved (%)", { "text-anchor": "middle" });
    svg.append(s("line", { class: "base", x1: X(0), x2: X(0), y1: mt, y2: mt + ph }));
    if (spec.ref) {
      const { key, c, name: refName } = spec.ref, x = X(100 * c.rate);
      svg.append(s("line", { class: "ref", x1: x, x2: x, y1: mt - 6, y2: mt + ph,
                             stroke: SCHEME[key].color }));
      const m = shape(SCHEME[key].marker, x, mt - 13, 4);
      m.setAttribute("fill", SCHEME[key].color);
      m.setAttribute("class", "dot");
      svg.append(m);
      text(svg, "end", x + 8, mt - 9, refName);
    }
    rows.forEach((r, i) => {
      const by = ys[i] + name + pad / 2;
      if (top) text(svg, "row-name halo", ml, ys[i] + pad / 2 + 13, r.name);
      else text(svg, "row-name", ml - 10, by + (r.cells.length * (bh + bgap) - bgap) / 2 + 4.5, r.name,
                { "text-anchor": "end" });
      r.cells.forEach(({ key, c }, j) => {
        const yy = by + j * (bh + bgap), v = 100 * c.rate;
        rateBar(svg, key, c, { x: X(0), y: yy, w: bh, len: X(v) - X(0), across: true });
        text(svg, "val small", X(v) + 5, yy + bh / 2 + 4, c.pct);
      });
      if (r.missing) text(svg, "missing", X(0) + 6, by + (bh + bgap) + bh / 2 + 4, r.missing);
    });
    svg.append(g.hit = s("rect", { class: "hit", x: 0, y: mt, width: W, height: ph }));
    pick.redraw();
  }
  const pick = pickable(svg, {
    count: () => rows.length,
    keys: ["ArrowUp", "ArrowDown"],
    at: (e) => {
      if (e.target !== g.hit) return null;
      const py = e.clientY - svg.getBoundingClientRect().top;
      let best = 0;
      g.ys.forEach((y, i) => {
        const d = (k) => Math.abs(g.ys[k] + g.heights[k] / 2 - py);
        if (d(i) < d(best)) best = i;
      });
      return best;
    },
    show: (i, x, y) => {
      g.band.setAttribute("y", g.ys[i]);
      g.band.setAttribute("height", g.heights[i]);
      g.band.setAttribute("visibility", "visible");
      if (x == null) {
        const r = svg.getBoundingClientRect();
        x = r.left + g.W * 0.55; y = r.top + g.ys[i] + g.heights[i];
      }
      showTip(spec.tipAt(i), x, y);
    },
    clear: () => { g.band.setAttribute("visibility", "hidden"); hideTip(); },
  });
  onWidth(host, draw);
}

function golStepsChart(root) {
  const S = R.gol_steps, x = 10, ar = S.ar[String(x)], total = Math.round(ar.total_nfe);
  const host = h("div", { class: "chart" });
  root.append(h("p", { class: "legend" }, named("joint"), named("ar", "AR, 5 per frame")),
              h("div", { class: "chart-panel" }, h("p", { class: "chart-name" },
                "LingBot-Video 1.3B, ten frames ahead"), host));
  const rows = [
    ...S.steps.map(st => ({ name: `${st} steps`, cells: [{ key: "joint", c: S.joint[`${x}|${st}`] }] })),
    { name: `${total} steps`, cells: [{ key: "ar", c: ar }], gapBefore: true },
  ];
  rowBars(host, {
    label: "Game of Life solve rate ten frames ahead: joint generation with 10 to 100 " +
           `denoising steps, and AR with ${total} steps in all. The numbers follow in a table.`,
    rows, ml: 74,
    tipAt: (i) => {
      const r = rows[i], { key, c } = r.cells[0];
      return [line(h("b", {}, key === "ar" ? `AR, 5 steps per frame, ${total} in all`
                                           : `Joint, ${r.name}`)),
              ...countLines(c)];
    },
  });
}

function controlsChart(root) {
  const C = R.controls;
  const rows = C.rows.map((r, i) => ({
    name: r.label,
    cells: [{ key: "joint", c: r.joint }, ...(r.ar ? [{ key: "ar", c: r.ar }] : [])],
    missing: r.ar ? null : "no AR model",
    gapBefore: i === 0 ? false : !r.ar && !!C.rows[i - 1].ar,
  }));
  root.append(h("p", { class: "legend" }, named("joint"), named("ar")));
  const host = h("div", { class: "chart" });
  root.append(host);
  rowBars(host, {
    label: "Akari solve rate of joint and AR models trained on altered videos, beside " +
           "direct prediction. The numbers follow in a table.",
    rows, namesAbove: true, bh: 9,
    ref: { key: "direct", c: C.direct, name: `Direct prediction` },
    tipAt: (i) => {
      const r = rows[i];
      return [line(h("b", {}, r.name)),
              schemeRows([...r.cells, { key: "direct", c: C.direct }]),
              r.missing ? line("No AR model") : null].filter(Boolean);
    },
  });
}

const WRONG = "#a94e9b";
const ROW_NAME = {
  joint: ["Joint generation", "every frame updated at each step"],
  ar: ["Autoregressive (AR) generation", "one frame finished at a time"],
};
function rollout(fig) {
  const game = fig.dataset.game, D = RO[game], L = D.lines;
  const n = D.frames.joint.length - 1;
  const src = (m, t) => `data/rollouts/${game}/${m}/f${String(t).padStart(2, "0")}.png`;
  const print = (m, t, alt) => {
    const sheet = h("div", { class: "sheet" },
      h("img", { src: src(m, t), width: D.size, height: D.size, alt, loading: "lazy", decoding: "async" }));
    const loops = D.frames[m][t].loops;
    if (loops.length) {
      const svg = s("svg", { class: "ro-wrong", viewBox: `0 0 ${D.size} ${D.size}`, "aria-hidden": "true" });
      svg.append(s("path", { stroke: WRONG, d: loops.map(lp =>
        "M" + lp.map(([c, r]) => `${L[c]} ${L[r]}`).join("L") + "Z").join("") }));
      sheet.append(svg);
    }
    return sheet;
  };
  const wrongText = (w) => (w ? `${w} wrong cell${w > 1 ? "s" : ""}` : "no wrong cells");
  const grid = h("div", { class: "ro", style: `--n: ${n}` },
    h("div", { class: "ro-input" }, print("joint", 0, "Frame 0, the input"),
      h("p", { class: "ro-n" }, h("b", {}, "0"), " input")),
    ["joint", "ar"].map(m => h("div", { class: `ro-row ro-${m}` },
      h("p", { class: "ro-label" }, named(m, ROW_NAME[m][0]), " ", h("span", { class: "gloss" }, ROW_NAME[m][1])),
      h("ol", { "aria-label": `${SCHEME[m].label} frames` }, Array.from({ length: n }, (_, i) => {
        const t = i + 1;
        return h("li", { "data-t": t },
          print(m, t, `${SCHEME[m].label}, frame ${t}, ${wrongText(D.frames[m][t].wrong)}`),
          h("span", { class: "ro-n", "aria-hidden": "true" }, String(t)));
      })))),
    h("ol", { class: "ro-nums", "aria-hidden": "true" },
      Array.from({ length: n }, (_, i) => h("li", {}, String(i + 1)))));
  fig.prepend(grid);

  let on = [];
  const lift = (t) => {
    on.forEach(e => e.classList.remove("on"));
    on = t ? [...grid.querySelectorAll(`li[data-t="${t}"]`)] : [];
    on.forEach(e => e.classList.add("on"));
  };
  grid.addEventListener("pointermove", (e) => {
    const li = e.target.closest && e.target.closest("li[data-t]");
    if (!li) { lift(null); hideTip(); return; }
    const t = Number(li.dataset.t);
    lift(t);
    showTip([line(h("b", {}, `Frame ${t}`)),
      h("div", { class: "tip-rows tip-rows--2" }, ["joint", "ar"].map(m => [
        named(m), h("span", { class: "c" }, wrongText(D.frames[m][t].wrong))]))],
      e.clientX, e.clientY);
  });
  grid.addEventListener("pointerleave", () => { lift(null); hideTip(); });
}

const GAME_ID = { "Double Choco": "double_choco", "Guide Arrow": "guidearrow" };
function leadChart(root) {
  const P = R.puzzles, lo = -5, hi = 35;
  const rows = [...P.games].sort((a, b) => Number(b.long.d) - Number(a.long.d));
  rows.push({ name: "Mean of ten", ...P.mean, mean: true });
  const key = (cls, label) => h("span", { class: "named" }, h("i", { class: cls, "aria-hidden": "true" }), label);
  root.append(h("p", { class: "legend" }, key("ring-mk", "Short solutions"), key("dot-mk", "Long solutions")));
  const host = h("div", { class: "chart" });
  root.append(host);
  const svg = s("svg", { role: "img", tabindex: 0,
    "aria-label": "Lead of AR over joint generation on each of ten puzzle games, on the third " +
                  "of the puzzles with the shortest solutions and on the third with the longest. " +
                  "The numbers follow in a table." });
  const games = Object.fromEntries(GI.games.map(g => [g.game, g]));
  const prints = rows.filter(r => !r.mean).map(r => {
    const id = GAME_ID[r.name] ?? r.name.toLowerCase(), f = games[id].frames[0] - 1;
    return h("div", { class: "sheet lead-print" }, h("img", { alt: "", width: 384, height: 384,
      loading: "lazy", decoding: "async",
      src: `data/games/${id}/instances/0/frame_${String(f).padStart(3, "0")}.png` }));
  });
  host.append(svg, h("div", { class: "lead-prints", "aria-hidden": "true" }, prints));
  let g = null;
  function draw() {
    const W = Math.max(260, Math.round(host.clientWidth)), thumbs = W >= 320;
    const tw = 24, nx = thumbs ? tw + 10 : 0, ml = nx + 98, mr = 16;
    const mt = 22, rh = 34, gapMean = 18, mb = 46, ph = rh * rows.length + gapMean;
    const X = (v) => ml + (v - lo) / (hi - lo) * (W - ml - mr);
    const RY = (i) => mt + rh * i + rh / 2 + (rows[i].mean ? gapMean : 0);
    g = { RY, rh, X, W };
    sized(svg, W, mt + ph + mb);
    svg.append(g.band = s("rect", { class: "band", x: 0, width: W, height: rh, visibility: "hidden" }));
    for (let v = lo; v <= hi; v += 5)
      if (v) svg.append(s("line", { class: "rule", x1: X(v), x2: X(v), y1: mt, y2: mt + ph }));
    for (const v of [0, 10, 20, 30])
      text(svg, "tick", X(v), mt + ph + 17, v ? `+${v}` : "0", { "text-anchor": "middle" });
    const title = text(svg, "axis", 0, mt + ph + 39, "Lead of AR over joint generation (points)",
                       { "text-anchor": "middle" });
    title.setAttribute("x", Math.min((X(lo) + X(hi)) / 2, W - title.getComputedTextLength() / 2));
    svg.append(s("line", { class: "no-lead", x1: X(0), x2: X(0), y1: mt - 6, y2: mt + ph }));
    text(svg, "tick", X(0), mt - 11, "no lead", { "text-anchor": "middle" });
    const sepY = RY(rows.length - 1) - rh / 2 - gapMean / 2;
    svg.append(s("line", { class: "sep", x1: 0, x2: W, y1: sepY, y2: sepY }));
    rows.forEach((r, i) => {
      const y = RY(i), a = X(Number(r.short.d)), b = X(Number(r.long.d)), m = r.mean ? "mean" : "";
      text(svg, `row-name ${m}`, nx, y + 4.5, r.name);
      svg.append(s("line", { class: `span ${m}`, x1: a, x2: b, y1: y, y2: y }),
                 s("circle", { class: `ring ${m}`, cx: a, cy: y, r: r.mean ? 5.6 : 4.6 }),
                 s("circle", { class: "ink-dot", cx: b, cy: y, r: r.mean ? 4 : 3.2 }));
      if (r.mean) {
        text(svg, "val", a - 4, y - 11, signed(r.short.d));
        text(svg, "val", b, y - 11, signed(r.long.d), { "text-anchor": "middle" });
      }
    });
    prints.forEach((p, i) => { p.style.top = `${RY(i) - tw / 2}px`; });
    host.lastChild.hidden = !thumbs;
    svg.append(g.hit = s("rect", { class: "hit", x: 0, y: mt, width: W, height: ph }));
    pick.redraw();
  }
  const lead = (cls, label, d) => [key(cls, label), h("span", { class: "v" }, signed(d.d)),
                                   h("span", { class: "c" }, `[${minus(d.lo)}, ${minus(d.hi)}]`)];
  const pick = pickable(svg, {
    count: () => rows.length,
    keys: ["ArrowUp", "ArrowDown"],
    at: (e) => {
      if (e.target !== g.hit) return null;
      const py = e.clientY - svg.getBoundingClientRect().top;
      let best = 0;
      rows.forEach((_, i) => { if (Math.abs(g.RY(i) - py) < Math.abs(g.RY(best) - py)) best = i; });
      return best;
    },
    show: (i, x, y) => {
      const r = rows[i];
      g.band.setAttribute("y", g.RY(i) - g.rh / 2);
      g.band.setAttribute("visibility", "visible");
      if (x == null) {
        const b = svg.getBoundingClientRect();
        x = b.left + g.X(Math.max(Number(r.long.d), Number(r.short.d))) + 14; y = b.top + g.RY(i) + 8;
      }
      showTip([line(h("b", {}, r.mean ? "Mean of the ten games" : r.name)),
               h("div", { class: "tip-rows" }, lead("ring-mk", "Short solutions", r.short),
                 lead("dot-mk", "Long solutions", r.long)),
               line(`AR ${r.ar.pct}% and joint ${r.joint.pct}% on all puzzles`)], x, y);
    },
    clear: () => { g.band.setAttribute("visibility", "hidden"); hideTip(); },
  });
  onWidth(host, draw);
}

function lengthChart(host, A) {
  const bins = A.bins, keys = ["direct", "joint", "ar"];
  const dodge = { direct: -5, joint: 0, ar: 5 };
  const ylo = 42, yhi = 102;
  const svg = s("svg", { role: "img", tabindex: 0,
    "aria-label": `${A.name} solve rate of direct, joint and AR generation by the number ` +
                  "of frames in the solver's solution. The numbers follow in a table." });
  host.append(svg);
  let g = null, active = -1;

  function draw() {
    const W = Math.max(280, Math.round(host.clientWidth));
    const ml = 46, mr = 62, mt = 8, mb = 48;
    const cell = (W - ml - mr) / (2 * bins.length);
    const ph = cell * (yhi - ylo) / 5, H = Math.round(mt + ph + mb);
    const X = (i) => ml + cell * (2 * i + 1), Y = (v) => mt + ph * (yhi - v) / (yhi - ylo);
    g = { ml, mt, cell, ph, X, Y };
    svg.replaceChildren();
    Object.entries({ viewBox: `0 0 ${W} ${H}`, width: W, height: H })
      .forEach(([k, v]) => svg.setAttribute(k, v));

    svg.append(g.band = s("rect", { class: "band", y: mt, width: 2 * cell, height: ph,
                                     visibility: "hidden" }));
    for (let k = 0; k <= 2 * bins.length; k++)
      svg.append(s("line", { class: "rule", x1: ml + k * cell, x2: ml + k * cell,
                             y1: mt, y2: mt + ph }));
    for (let v = 45; v <= 100; v += 5)
      svg.append(s("line", { class: "rule", x1: ml, x2: ml + 2 * bins.length * cell,
                             y1: Y(v), y2: Y(v) }));
    for (let v = 50; v <= 100; v += 10) {
      const t = s("text", { class: "tick", x: ml - 7, y: Y(v) + 4, "text-anchor": "end" });
      t.textContent = v;
      svg.append(t);
    }
    bins.forEach((b, i) => {
      const t = s("text", { class: "tick", x: X(i), y: mt + ph + 17, "text-anchor": "middle" });
      t.textContent = b;
      svg.append(t);
    });
    const xt = s("text", { class: "axis", x: ml + bins.length * cell, y: mt + ph + 40,
                           "text-anchor": "middle" });
    xt.textContent = "Frames in the solver's solution";
    const yt = s("text", { class: "axis", "text-anchor": "middle",
                           transform: `translate(13 ${mt + ph / 2}) rotate(-90)` });
    yt.textContent = "Solved (%)";
    svg.append(xt, yt);

    for (const k of keys) {
      const c = SCHEME[k], rows = A.by_bin[k];
      const pts = rows.map((r, i) => [X(i) + dodge[k], Y(100 * r.rate)]);
      svg.append(s("path", { class: "series", stroke: c.color, "stroke-dasharray": c.dash || null,
                             d: "M" + pts.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L") }));
      rows.forEach((r, i) => svg.append(s("line", { class: "bar", stroke: c.color,
        x1: pts[i][0], x2: pts[i][0], y1: Y(r.ci[0]), y2: Y(r.ci[1]) })));
      for (const [x, y] of pts) {
        const m = shape(c.marker, x, y, 4.5);
        m.setAttribute("fill", c.color);
        m.setAttribute("class", "dot");
        svg.append(m);
      }
    }
    const last = bins.length - 1;
    const ends = keys.map(k => ({ k, y: Y(100 * A.by_bin[k][last].rate) }))
      .sort((a, b) => a.y - b.y);
    for (let n = 0; n < 40; n++)
      for (let i = 1; i < ends.length; i++) {
        const d = 15 - (ends[i].y - ends[i - 1].y);
        if (d > 0) { ends[i - 1].y -= d / 2; ends[i].y += d / 2; }
      }
    for (const { k, y } of ends) {
      const t = s("text", { class: "end", x: X(last) + dodge.ar + 11, y: y + 4 });
      t.textContent = SCHEME[k].label;
      svg.append(t);
    }
    svg.append(g.hit = s("rect", { class: "hit", x: ml, y: mt,
                                   width: 2 * bins.length * cell, height: ph }));
    if (active >= 0) focusBin(active);
  }

  function binLines(i) {
    const order = [...keys].sort((a, b) => A.by_bin[b][i].rate - A.by_bin[a][i].rate);
    const d = A.ar_minus_joint[i];
    return [
      line(h("b", {}, `${A.name}, ${bins[i]} frames`)),
      h("div", { class: "tip-rows" }, order.map(k => {
        const c = A.by_bin[k][i];
        return [named(k), h("span", { class: "v" }, `${c.pct}%`),
                h("span", { class: "c" }, `${num(c.solved)} of ${num(c.n)}`)];
      })),
      line(`AR − joint ${minus(d.d)} points [${minus(d.lo)}, ${minus(d.hi)}]`),
    ];
  }
  function focusBin(i, x, y) {
    active = i;
    g.band.setAttribute("x", g.ml + 2 * g.cell * i);
    g.band.setAttribute("visibility", "visible");
    if (x == null) {
      const r = svg.getBoundingClientRect();
      x = r.left + g.X(i) + g.cell; y = r.top + g.mt + 12;
    }
    showTip(binLines(i), x, y);
  }
  function clear() {
    active = -1;
    g.band.setAttribute("visibility", "hidden");
    hideTip();
  }
  const binAt = (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - g.ml) / (2 * g.cell));
    return Math.max(0, Math.min(bins.length - 1, i));
  };
  svg.addEventListener("pointermove", (e) => {
    if (e.target === g.hit) focusBin(binAt(e), e.clientX, e.clientY);
    else if (document.activeElement !== svg) clear();
  });
  svg.addEventListener("pointerdown", (e) => {
    if (e.target === g.hit) focusBin(binAt(e), e.clientX, e.clientY);
  });
  svg.addEventListener("pointerleave", () => { if (document.activeElement !== svg) clear(); });
  svg.addEventListener("focus", () => focusBin(Math.max(0, active)));
  svg.addEventListener("blur", clear);
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    let i = active;
    if (step) i = Math.max(0, Math.min(bins.length - 1, active + step));
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = bins.length - 1;
    else if (e.key === "Escape") { clear(); return; }
    else return;
    e.preventDefault();
    focusBin(i);
  });

  let width = 0;
  new ResizeObserver(() => {
    if (Math.round(host.clientWidth) !== width) { width = Math.round(host.clientWidth); draw(); }
  }).observe(host);
}

const put = (id, node) => { const e = document.getElementById(id); if (e) e.replaceChildren(node); };
for (const [id, draw] of [["c-gol-h", golTable], ["c-gol-steps", golStepsChart],
                         ["c-puzzles", leadChart], ["c-controls", controlsChart]]) {
  const e = document.getElementById(id);
  if (e) draw(e);
}
put("t-gol-h", golHorizons());
put("t-gol-steps", golSteps());
put("t-controls", controls());
document.querySelectorAll("figure.rollout").forEach(rollout);
put("t-puzzles", puzzleGames());
const charts = document.getElementById("length-charts");
if (charts) {
  charts.append(h("p", { class: "legend" }, ["direct", "joint", "ar"].map(k => named(k))));
  for (const A of Object.values(R.puzzles.by_length)) {
    const host = h("div", { class: "chart" });
    charts.append(h("div", { class: "chart-panel" }, h("p", { class: "chart-name" }, A.name), host));
    lengthChart(host, A);
  }
}
document.getElementById("t-length-numbers")
  ?.replaceChildren(...Object.values(R.puzzles.by_length).map(lengthNumbers));
