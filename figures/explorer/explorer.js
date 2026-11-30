const DATA = "../../data/games";
const TECH_COLORS = ["#c65a2e", "#3d64b3", "#3e8f52", "#a94e9b",
                     "#8c6a3e", "#5e7c3a", "#b93a5e", "#586b8a"];
const MAX_COLS = 32;

const $ = (id) => document.getElementById(id);
const index = await (await fetch(`${DATA}/index.json`)).json();
const games = index.games;
const NAMES = {
  castle: "Castle Wall", circlesquare: "Circles and Squares", firefly: "Firefly (Hotaru Beam)",
  guidearrow: "Guide Arrow", lits: "LITS", nurimaze: "Nuri-Maze", ripple: "Ripple Effect",
  slalom: "Slalom (Suraromu)", starbattle: "Star Battle", yinyang: "Yin-Yang",
};
const pretty = (g) => NAMES[g] || g.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");

let G = null, gname = null;
let inst = 0, meta = null, fidx = 0, exploded = false;
let playTimer = null, decodeTimer = null, decoding = false;
let baseW = 384, scaleMax = 1;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function postHeight() {
  requestAnimationFrame(() =>
    parent.postMessage({ figureHeight: document.body.scrollHeight, figure: "explorer" }, "*"));
}

function techColor(tid) {
  const ids = (G.techniques || []).map(t => t.technique_id);
  const i = ids.indexOf(tid);
  return TECH_COLORS[(i >= 0 ? i : ids.length) % TECH_COLORS.length];
}
function stepLabel(f) {
  if (f === 0) return "initial position";
  const titles = new Map();
  for (const t of G.techniques || []) {
    titles.set(t.technique_id, t.title);
    titles.set(t.technique_id.split(".").pop(), t.title);
  }
  const parts = meta.steps[f].label.split("; ")
    .map(part => titles.get(part.replace(/ /g, "_")) || part.replace(/_/g, " "));
  return [...new Set(parts)].join("; ");
}
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const gapIndex = () => (exploded ? meta.gaps.length - 1 : 0);
const fsrc = (i) => {
  const g = meta.gaps[gapIndex()];
  return `${DATA}/${gname}/instances/${inst}/frame_${String(i).padStart(3, "0")}` +
    (g ? `_gap_${g}.png` : ".png");
};

function slotBounds(sr, sc) {
  const table = meta.slot_bounds && meta.slot_bounds[gapIndex()];
  if (!table || !table[sr] || !table[sr][sc]) return null;
  const [l, t, w, h] = table[sr][sc];
  return { left: l, top: t, width: w, height: h };
}

async function loadGame(name) {
  gname = name;
  stopPlay(); stopDecode();
  G = await (await fetch(`${DATA}/${name}/game.json`)).json();
  for (const b of $("games").children)
    b.classList.toggle("active", b.dataset.g === name);
  $("game-title").textContent = pretty(name);
  $("rules-objective").innerHTML = G.rules
    ? `<span class="runin">Goal.</span> ${G.rules.objective ?? ""}`
    : `<span class="empty">No rules text for this game.</span>`;
  $("rules-list").innerHTML = (G.rules?.rules ?? []).map(r => `<li>${r}</li>`).join("");
  const chips = $("tech-chips");
  chips.innerHTML = "";
  G.techniques.forEach((t) => {
    const b = document.createElement("button");
    b.innerHTML = `<span class="swatch" aria-hidden="true"></span>${t.title}`;
    b.dataset.title = t.title;
    b.style.setProperty("--tc", techColor(t.technique_id));
    b.addEventListener("click", () => showTech(t));
    chips.appendChild(b);
  });
  if (G.techniques.length) showTech(G.techniques[0]);
  else {
    $("tech-prose").innerHTML = `<p class="empty">No techniques listed for this game.</p>`;
    $("tech-pair").hidden = true;
  }
  const ic = $("instances");
  ic.innerHTML = "";
  G.instances.forEach((_, i) => {
    const b = document.createElement("button");
    b.textContent = String(i + 1);
    b.setAttribute("aria-label", `Example ${i + 1}`);
    b.dataset.i = i;
    b.addEventListener("click", () => loadInstance(i));
    ic.appendChild(b);
  });
  await loadInstance(0);
  postHeight();
}

function showTech(t) {
  for (const b of $("tech-chips").children)
    b.classList.toggle("active", b.dataset.title === t.title);
  $("tech-prose").innerHTML = `
    <p><b>${t.title}.</b> ${t.summary}</p>
    <p><b class="runin">When.</b> ${t.when}</p>
    <p><b class="runin">Why.</b> ${t.why}</p>
    <p><b class="runin">In this example.</b> ${t.in_this_case}</p>`;
  $("tech-pair").hidden = !t.images;
  if (t.images) {
    $("tech-before").src = `${DATA}/${gname}/techniques/${t.technique_id}_before.png`;
    $("tech-after").src = `${DATA}/${gname}/techniques/${t.technique_id}_after.png`;
  }
}

const gridShape = (g, rows, cols) =>
  Array.isArray(g) && g.length === rows && Array.isArray(g[0]) && g[0].length === cols;

function edgesJoinCells(state) {
  const rows = state.vertical_edges.length, cols = state.horizontal_edges[0].length;
  return ![state.cells, state.clues, meta && meta.record_grid].some(g => gridShape(g, rows, cols));
}

function stateDims(state) {
  if (Array.isArray(state)) return [state.length, state[0].length];
  if (state && state.horizontal_edges)
    return edgesJoinCells(state)
      ? [state.horizontal_edges.length, state.vertical_edges[0].length]
      : [state.vertical_edges.length, state.horizontal_edges[0].length];
  if (state && state.horizontal_walls)
    return [state.vertical_walls.length, state.horizontal_walls[0].length];
  if (state && state.bridges && meta && meta.rows) return [meta.rows, meta.cols];
  return null;
}

async function loadInstance(i) {
  stopPlay(); stopDecode();
  inst = i;
  meta = await (await fetch(`${DATA}/${gname}/instances/${i}/meta.json`)).json();
  for (const b of $("instances").children)
    b.classList.toggle("active", Number(b.dataset.i) === i);
  const dims = stateDims(meta.steps[0].state);
  $("game-sub").textContent =
    `example ${i + 1} of ${G.instances.length}${dims ? `, ${dims[0]}×${dims[1]} grid` : ""}`;
  $("btn-gap").disabled = meta.gaps.length === 1;
  $("ex-given").src = `${DATA}/${gname}/instances/${i}/frame_000.png`;
  $("ex-solved").src = `${DATA}/${gname}/instances/${i}/frame_${String(meta.frames - 1).padStart(3, "0")}.png`;
  exploded = false;
  $("btn-gap").setAttribute("aria-pressed", "false");

  const maxGap = Math.max(...meta.gaps);
  await new Promise((res) => {
    const p0 = new Image();
    p0.onload = () => {
      baseW = p0.naturalWidth;
      if (maxGap) {
        const pN = new Image();
        pN.onload = () => { scaleMax = pN.naturalWidth / baseW; res(); };
        pN.onerror = () => { scaleMax = 1; res(); };
        pN.src = `${DATA}/${gname}/instances/${i}/frame_000_gap_${maxGap}.png`;
      } else { scaleMax = 1; res(); }
    };
    p0.src = `${DATA}/${gname}/instances/${i}/frame_000.png`;
  });
  for (let j = 0; j < meta.frames; j++)
    new Image().src = `${DATA}/${gname}/instances/${i}/frame_${String(j).padStart(3, "0")}.png`;
  buildNative();
  showFrame(0);
}

let tlKey = null;
function renderTimeline() {
  const tl = $("timeline");
  const key = `${gname}/${inst}`;
  if (tlKey !== key) {
    tl.innerHTML = "";
    const n = meta.frames;
    const rows = Math.ceil(n / MAX_COLS);
    tl.style.setProperty("--cols", Math.ceil(n / rows));
    for (let f = 0; f < n; f++) {
      const b = document.createElement("button");
      b.className = "cell";
      b.dataset.f = f;
      b.tabIndex = -1;
      const t = (meta.steps[f].techniques || [])[0];
      if (t) b.style.setProperty("--dc", techColor(t));
      b.title = `frame ${f}: ${stepLabel(f)}`;
      b.setAttribute("aria-label", b.title);
      b.addEventListener("click", () => { stopPlay(); showFrame(f); });
      tl.appendChild(b);
    }
    tlKey = key;
  }
  for (const b of tl.children) {
    const f = Number(b.dataset.f);
    b.classList.toggle("done", f > 0 && f <= fidx);
    b.classList.toggle("current", f === fidx);
  }
}
function followWindow() {}

let zeroEmpty = false;

const ARROWS = { left: "←", right: "→", up: "↑", down: "↓" };
const TRIANGLES = { triangle_nw: "◤", triangle_ne: "◥", triangle_se: "◢", triangle_sw: "◣" };
const SHAPES = { square: "□", triangle: "△", circle: "○" };

function givenDisplay(g) {
  if (g === null || g === undefined || g === "empty") return null;
  if (typeof g === "object") {
    const dir = g.direction ? ARROWS[g.direction] || "" : "";
    const num = g.count ?? g.size ?? g.value ?? g.number ?? null;
    if (g.kind === "circle") return { t: "○" + (num ?? ""), cls: "given" };
    const t = dir + (num === null ? "" : String(num));
    if (g.color === "black") return { t, cls: "wall" };
    return { t, cls: g.color ? "box" : "given" };
  }
  if (g === "#" || g === "wall" || g === "black") return { t: "", cls: "wall" };
  if (g === "white") return { t: "○", cls: "given" };
  if (ARROWS[g]) return { t: ARROWS[g], cls: "given" };
  if (typeof g === "number") return zeroEmpty && g === 0 ? null : { t: String(g), cls: "given" };
  return { t: String(g).slice(0, 3), cls: "given" };
}

function cellDisplay(v, given) {
  const gd = givenDisplay(given);
  const gtext = gd ? gd.t : "";
  const blank = gd || { t: "", cls: "" };
  if (v === false || v === null || v === undefined || v === "UNKNOWN" ||
      v === "undecided" || v === "unknown" || v === "clue")
    return blank;
  if (gname === "yinyang") {
    if (v === "black") return { t: "●", cls: given === v ? "given" : "" };
    if (v === "white") return { t: "○", cls: given === v ? "given" : "" };
  }
  if (v === "empty") return { t: "×", cls: "mark" };
  if (v === "loop") return { t: "∘", cls: "" };
  if (v === true || v === "black" || v === "shaded") return { t: gtext, cls: "shaded" };
  if (v === "FILLED") return { t: "", cls: "filled" };
  if (v === "EMPTY") return { t: "×", cls: "mark" };
  if (v === "white" || v === "unshaded") return gd || { t: "·", cls: "mark" };
  if (v === "water") return { t: "", cls: "water" };
  if (v === "land") return gd || { t: "·", cls: "mark" };
  if (v === "#" || v === "wall") return { t: gtext, cls: "wall" };
  if (gname === "akari" && typeof v === "number")
    return { t: String(v), cls: "wall" };
  if (v === "BULB") return { t: "●", cls: "" };
  if (TRIANGLES[v]) return { t: TRIANGLES[v], cls: "" };
  if (SHAPES[v]) return { t: SHAPES[v], cls: "" };
  if (ARROWS[v]) return { t: ARROWS[v], cls: "" };
  if (typeof v === "object") {
    if (gd) return gd;
    if (v.kind === "circle") return { t: "○" + (v.size ?? ""), cls: "" };
    if (v.direction) return { t: ARROWS[v.direction] || "◦", cls: "" };
    return { t: "◦", cls: "" };
  }
  if (typeof v === "number") {
    if (zeroEmpty && v === 0) return blank;
    return { t: String(v), cls: given !== null && given === v ? "given" : "" };
  }
  return { t: String(v).slice(0, 3), cls: "" };
}
function edgeDisplay(v, horizontal) {
  if (v === true || v === "loop" || v === "beam") return { t: horizontal ? "─" : "│", cls: "" };
  if (v === "excluded") return { t: "×", cls: "mark" };
  return { t: "", cls: "" };
}
const TIPS = { left: "◀", up: "▲", right: "▶", down: "▼" };

function pencilsLattice(state, gv) {
  const HW = state.horizontal_walls, VW = state.vertical_walls;
  const HL = state.horizontal_lines || [], VL = state.vertical_lines || [];
  const R = VW.length, C = HW[0].length, LR = 2 * R + 1, LC = 2 * C + 1;
  const hl = (r, c) => !!(HL[r] && HL[r][c]);
  const vl = (r, c) => !!(VL[r] && VL[r][c]);
  const g = Array.from({ length: LR }, () => new Array(LC).fill(null));
  for (let r = 0; r < LR; r++)
    for (let c = 0; c < LC; c++) {
      if (r % 2 === 0 && c % 2 === 0) { g[r][c] = { t: "·", cls: "" }; continue; }
      if (r % 2 === 0) {
        const er = r / 2, ec = (c - 1) / 2;
        if (HW[er] && HW[er][ec]) g[r][c] = { t: "━", cls: "heavy" };
        else if (er > 0 && vl(er - 1, ec)) g[r][c] = { t: "│", cls: "" };
        else g[r][c] = { t: "", cls: "" };
        continue;
      }
      if (c % 2 === 0) {
        const er = (r - 1) / 2, ec = c / 2;
        if (VW[er] && VW[er][ec]) g[r][c] = { t: "┃", cls: "heavy" };
        else if (ec > 0 && hl(er, ec - 1)) g[r][c] = { t: "─", cls: "" };
        else g[r][c] = { t: "", cls: "" };
        continue;
      }
      const cr = (r - 1) / 2, cc = (c - 1) / 2;
      const tip = state.cells && state.cells[cr] ? state.cells[cr][cc] : null;
      const given = gv(cr, cc);
      if (tip && TIPS[tip]) { g[r][c] = { t: TIPS[tip], cls: given === tip ? "given" : "" }; continue; }
      if (given && TIPS[given]) { g[r][c] = { t: TIPS[given], cls: "given" }; continue; }
      const h = hl(cr, cc) || hl(cr, cc - 1), v = vl(cr, cc) || vl(cr - 1, cc);
      g[r][c] = { t: h && v ? "┼" : h ? "─" : v ? "│" : "", cls: "" };
    }
  return { kind: "lattice", rows: LR, cols: LC, cells: g };
}

function bridgesGrid(state) {
  const R = meta.rows, C = meta.cols;
  const g = Array.from({ length: R }, () => Array.from({ length: C }, () => ({ t: "", cls: "" })));
  (meta.edges || []).forEach(([r1, c1, r2, c2], i) => {
    const v = state.bridges[i];
    if (v === "unknown" || v === undefined) return;
    const horizontal = r1 === r2;
    const t = v === "double" ? (horizontal ? "═" : "║")
            : v === "single" ? (horizontal ? "─" : "│") : "×";
    const cls = v === "none" ? "mark" : "";
    if (horizontal) for (let c = Math.min(c1, c2) + 1; c < Math.max(c1, c2); c++) g[r1][c] = { t, cls };
    else for (let r = Math.min(r1, r2) + 1; r < Math.max(r1, r2); r++) g[r][c1] = { t, cls };
  });
  for (const [r, c, clue] of meta.islands || []) g[r][c] = { t: String(clue), cls: "island" };
  return { kind: "cells", rows: R, cols: C, cells: g };
}

function latticeOf(state, recordGrid) {
  if (!state) return null;
  const gv = (r, c) => (recordGrid && recordGrid[r] ? recordGrid[r][c] : null);
  if (state.bridges && meta && meta.islands) return bridgesGrid(state);
  if (state.horizontal_walls && state.vertical_walls) return pencilsLattice(state, gv);
  if (Array.isArray(state)) {
    const R = state.length, C = state[0].length;
    if (gridShape(recordGrid, R + 1, C + 1)) {
      const LR = 2 * R + 1, LC = 2 * C + 1;
      const g = Array.from({ length: LR }, () => new Array(LC).fill(null));
      for (let r = 0; r < LR; r++)
        for (let c = 0; c < LC; c++) {
          if (r % 2 === 0 && c % 2 === 0) g[r][c] = givenDisplay(gv(r / 2, c / 2)) || { t: "·", cls: "" };
          else if (r % 2 === 1 && c % 2 === 1) g[r][c] = cellDisplay(state[(r - 1) / 2][(c - 1) / 2], null);
          else g[r][c] = { t: "", cls: "" };
        }
      return { kind: "lattice", rows: LR, cols: LC, cells: g };
    }
    return { kind: "cells", rows: R, cols: C,
      cells: state.map((row, r) => row.map((v, c) => cellDisplay(v, gv(r, c)))) };
  }
  const H = state.horizontal_edges, V = state.vertical_edges;
  if (!H || !V) return null;
  const R = V.length, C = H[0].length;
  const LR = 2 * R + 1, LC = 2 * C + 1;
  const g = Array.from({ length: LR }, () => new Array(LC).fill(null));
  const onPoints = edgesJoinCells(state);
  const pointCells = onPoints &&
    [state.cells, recordGrid].some(grid => gridShape(grid, R + 1, C + 1));
  for (let r = 0; r < LR; r++)
    for (let c = 0; c < LC; c++) {
      if (r % 2 === 0 && c % 2 === 0) {
        if (pointCells) {
          const cell = state.cells ? state.cells[r / 2][c / 2] : null;
          g[r][c] = cellDisplay(cell, gv(r / 2, c / 2));
          continue;
        }
        const pearl = meta && meta.nodes ? meta.nodes[r / 2][c / 2] : null;
        g[r][c] = pearl === "black" ? { t: "●", cls: "given" }
          : pearl === "white" ? { t: "○", cls: "given" } : { t: "·", cls: "" };
      }
      else if (r % 2 === 0) g[r][c] = edgeDisplay(H[r / 2][(c - 1) / 2], true);
      else if (c % 2 === 0) g[r][c] = edgeDisplay(V[(r - 1) / 2][c / 2], false);
      else if (onPoints) g[r][c] = { t: "", cls: "" };
      else {
        const cell = state.cells ? state.cells[(r - 1) / 2][(c - 1) / 2] : null;
        g[r][c] = cellDisplay(cell, gv((r - 1) / 2, (c - 1) / 2));
      }
    }
  return { kind: "lattice", rows: LR, cols: LC, cells: g, pointCells };
}

function applyDisplay(span, d) {
  span.textContent = d.t;
  span.className = span.dataset.base + (d.cls ? " " + d.cls : "");
}

let nativeSpans = [], lat0 = null, slotMap = { dr: 0, dc: 0 };

function slotMapOf(lat) {
  const table = meta.slot_bounds && meta.slot_bounds[0];
  if (table && lat.kind === "lattice") {
    const SR = table.length, SC = table[0].length;
    if (SR === lat.rows && SC === lat.cols) return { dr: 0, dc: 0 };
    if (SR === lat.rows + 2 && SC === lat.cols + 2) return { dr: 1, dc: 1 };
    if (2 * SR - 1 === lat.rows && 2 * SC - 1 === lat.cols) return { pointsOnly: true };
  }
  const [dr, dc] = meta.lattice_offset || [0, 0];
  return { dr, dc };
}

function buildNative() {
  const el = $("logical");
  el.innerHTML = "";
  nativeSpans = [];
  const s0 = meta.steps[0].state;
  zeroEmpty = Array.isArray(s0) &&
    s0.every(row => row.every(v => v !== null)) &&
    s0.some(row => row.includes(0));
  lat0 = latticeOf(s0, meta.record_grid);
  $("logical-note").hidden = !!lat0;
  $("btn-decode").disabled = !lat0;
  if (!lat0) { el.hidden = true; return; }
  el.hidden = false;
  slotMap = slotMapOf(lat0);
  const cellParity = lat0.pointCells ? 0 : 1;
  const tracks = [];
  for (let c = 0; c < lat0.cols; c++)
    tracks.push(lat0.kind === "lattice" && c % 2 !== cellParity ? "0.3fr" : "1fr");
  el.style.gridTemplateColumns = tracks.join(" ");
  el.classList.toggle("latticeview", lat0.kind === "lattice");
  for (let r = 0; r < lat0.rows; r++)
    for (let c = 0; c < lat0.cols; c++) {
      const s = document.createElement("span");
      s.dataset.base = lat0.kind === "lattice"
        ? (r % 2 === cellParity && c % 2 === cellParity ? "cellslot" : "edge") : "";
      s.className = s.dataset.base;
      el.appendChild(s);
      nativeSpans.push(s);
    }
}

function paintNative() {
  const lat = latticeOf(meta.steps[fidx].state, meta.record_grid);
  if (!lat) return;
  let k = 0;
  for (let r = 0; r < lat.rows; r++)
    for (let c = 0; c < lat.cols; c++) {
      const s = nativeSpans[k++];
      applyDisplay(s, lat.cells[r][c]);
      s.classList.remove("pending", "now");
    }
}

function latticeSlot(r, c) {
  if (slotMap.pointsOnly) return r % 2 === 0 && c % 2 === 0 ? [r / 2, c / 2] : null;
  const { dr, dc } = slotMap;
  if (lat0 && lat0.kind === "lattice") return [r + dr, c + dc];
  return [2 * r + 1 + dr, 2 * c + 1 + dc];
}

function drawOverlays() {
  const inner = $("imginner");
  for (const el of inner.querySelectorAll(".overlay")) el.remove();
  if (decoding) return;
  for (const ov of meta.steps[fidx].overlays || []) {
    const b = slotBounds(ov.slot[0], ov.slot[1]);
    if (!b) continue;
    const color = techColor(ov.technique);
    const d = document.createElement("div");
    d.className = "overlay";
    d.style.setProperty("--ov-color", color);
    d.style.setProperty("--ov-fill", rgba(color, 0.17));
    Object.assign(d.style, {
      left: `${b.left}%`, top: `${b.top}%`,
      width: `${b.width}%`, height: `${b.height}%`,
    });
    inner.appendChild(d);
  }
}

function showFrame(i) {
  stopDecode();
  fidx = Math.max(0, Math.min(i, meta.frames - 1));
  applyGap();
  $("step-label").textContent =
    `frame ${fidx} of ${meta.frames - 1}: ${stepLabel(fidx)}`;
  followWindow();
  renderTimeline();
  paintNative();
}

function applyGap() {
  const img = $("frame-img");
  img.src = fsrc(fidx);
  const box = $("imgbox");
  const avail = Math.min(box.clientWidth, box.clientHeight) - 32;
  const disp = Math.max(180, avail) / scaleMax;
  const probe = new Image();
  probe.onload = () => {
    $("imginner").style.width = `${disp * (probe.naturalWidth / baseW)}px`;
    drawOverlays();
  };
  probe.src = img.src;
}

function stopDecode() {
  if (decodeTimer) { clearTimeout(decodeTimer); decodeTimer = null; }
  if (decoding) { decoding = false; drawOverlays(); }
  $("decode-cursor").hidden = true;
  $("decode-progress").textContent = "";
}

function runDecode() {
  stopDecode();
  const lat = latticeOf(meta.steps[fidx].state, meta.record_grid);
  if (!lat || !meta.slot_bounds) {
    $("decode-progress").textContent = "matches the recorded state";
    return;
  }
  decoding = true;
  drawOverlays();
  for (const s of nativeSpans) {
    s.className = s.dataset.base + " pending";
    s.textContent = "";
  }
  const order = [];
  for (let r = 0; r < lat.rows; r++)
    for (let c = 0; c < lat.cols; c++) {
      const slot = latticeSlot(r, c);
      if (slot) order.push({ idx: r * lat.cols + c, slot, disp: lat.cells[r][c] });
    }
  if (reduced) { decoding = false; paintNative(); drawOverlays(); return; }
  const cursor = $("decode-cursor");
  cursor.hidden = false;
  const interval = Math.max(16, Math.min(55, 4200 / order.length));
  let i = 0;
  const tick = () => {
    if (i > 0) nativeSpans[order[i - 1].idx].classList.remove("now");
    if (i >= order.length) {
      cursor.hidden = true;
      decoding = false;
      $("decode-progress").textContent = `all ${order.length} read`;
      paintNative();
      drawOverlays();
      return;
    }
    const o = order[i];
    const b = slotBounds(o.slot[0], o.slot[1]);
    if (b) {
      cursor.hidden = false;
      Object.assign(cursor.style, {
        left: `${b.left}%`, top: `${b.top}%`,
        width: `${b.width}%`, height: `${b.height}%`,
      });
    } else cursor.hidden = true;
    const span = nativeSpans[o.idx];
    applyDisplay(span, o.disp);
    span.classList.add("now");
    $("decode-progress").textContent = `reading ${i + 1} of ${order.length}`;
    i += 1;
    decodeTimer = setTimeout(tick, interval);
  };
  tick();
}

function stopPlay() {
  if (playTimer) { clearInterval(playTimer); playTimer = null; $("play").textContent = "play"; }
}

let hoveredSpan = null;

function clearHover() {
  $("hover-box").hidden = true;
  if (hoveredSpan) { hoveredSpan.classList.remove("hovered"); hoveredSpan = null; }
}

function slotToNativeSpan(sr, sc) {
  if (!lat0) return null;
  const { dr, dc } = slotMap;
  let lr, lc;
  if (slotMap.pointsOnly) { lr = 2 * sr; lc = 2 * sc; }
  else if (lat0.kind === "lattice") { lr = sr - dr; lc = sc - dc; }
  else {
    if ((sr - dr) % 2 === 0 || (sc - dc) % 2 === 0) return null;
    lr = (sr - dr - 1) / 2; lc = (sc - dc - 1) / 2;
  }
  if (lr < 0 || lc < 0 || lr >= lat0.rows || lc >= lat0.cols) return null;
  return nativeSpans[lr * lat0.cols + lc] || null;
}

function leanRadians() {
  const v = getComputedStyle($("imgbox")).getPropertyValue("--lean-print").trim();
  const deg = v.endsWith("rad") ? parseFloat(v) * 180 / Math.PI : parseFloat(v) || 0;
  return deg * Math.PI / 180;
}
function pointerPercent(e) {
  const inner = $("imginner");
  const r = inner.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const w = inner.offsetWidth, h = inner.offsetHeight;
  const th = -leanRadians();
  const dx = e.clientX - cx, dy = e.clientY - cy;
  const px = dx * Math.cos(th) - dy * Math.sin(th);
  const py = dx * Math.sin(th) + dy * Math.cos(th);
  return [((px + w / 2) / w) * 100, ((py + h / 2) / h) * 100];
}

function onHover(e) {
  if (decoding || !meta || !meta.slot_bounds) { clearHover(); return; }
  const table = meta.slot_bounds[gapIndex()];
  if (!table) { clearHover(); return; }
  const [x, y] = pointerPercent(e);
  let hit = null;
  for (let r = 0; r < table.length && !hit; r++) {
    const [, top, , hgt] = table[r][0];
    if (y < top || y > top + hgt) continue;
    for (let c = 0; c < table[r].length; c++) {
      const [left, t2, w, h2] = table[r][c];
      if (x >= left && x <= left + w && y >= t2 && y <= t2 + h2) {
        hit = { r, c, left, top: t2, w, h: h2 };
        break;
      }
    }
  }
  if (!hit) { clearHover(); return; }
  const box = $("hover-box");
  Object.assign(box.style, {
    left: `${hit.left}%`, top: `${hit.top}%`,
    width: `${hit.w}%`, height: `${hit.h}%`,
  });
  box.hidden = false;
  const span = slotToNativeSpan(hit.r, hit.c);
  if (span !== hoveredSpan) {
    if (hoveredSpan) hoveredSpan.classList.remove("hovered");
    hoveredSpan = span;
    if (hoveredSpan) hoveredSpan.classList.add("hovered");
  }
}

$("side-count").textContent = `${games.length} games`;
for (const g of games) {
  const b = document.createElement("button");
  b.dataset.g = g.game;
  b.innerHTML = `<span class="thumb sheet"><img alt="" src="${DATA}/${g.game}/instances/0/frame_000.png"></span>` +
    `<span class="name">${pretty(g.game)}</span>`;
  b.addEventListener("click", () => loadGame(g.game));
  $("games").appendChild(b);
}
for (const t of document.querySelectorAll(".tabs button")) {
  t.addEventListener("click", () => {
    for (const x of document.querySelectorAll(".tabs button")) {
      x.classList.toggle("active", x === t);
      x.setAttribute("aria-selected", String(x === t));
    }
    for (const pane of document.querySelectorAll(".tabpane"))
      pane.hidden = pane.id !== `tab-${t.dataset.tab}`;
  });
}
$("btn-gap").addEventListener("click", () => {
  exploded = !exploded;
  $("btn-gap").setAttribute("aria-pressed", String(exploded));
  stopDecode();
  applyGap();
});
$("btn-decode").addEventListener("click", runDecode);
$("prev").addEventListener("click", () => { stopPlay(); showFrame(fidx - 1); });
$("next").addEventListener("click", () => { stopPlay(); showFrame(fidx + 1); });
$("play").addEventListener("click", () => {
  if (playTimer) { stopPlay(); return; }
  stopDecode();
  $("play").textContent = "pause";
  if (fidx >= meta.frames - 1) showFrame(0);
  playTimer = setInterval(() => {
    if (fidx >= meta.frames - 1) stopPlay();
    else showFrame(fidx + 1);
  }, reduced ? 1500 : 800);
});
$("timeline").addEventListener("keydown", (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
  if (step === undefined) return;
  e.preventDefault();
  stopPlay();
  showFrame(step === -Infinity ? 0 : step === Infinity ? meta.frames - 1 : fidx + step);
});
$("imginner").addEventListener("mousemove", onHover);
$("imginner").addEventListener("mouseleave", clearHover);
window.addEventListener("resize", () => applyGap());

await loadGame(games[0].game);
