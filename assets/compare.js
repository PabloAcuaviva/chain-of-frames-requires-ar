const DATA = "data/compare/";
const CMP = await fetch(DATA + "compare.json").then(r => r.json());
const GAMES = CMP.games;
const BY_ID = Object.fromEntries(GAMES.map(g => [g.id, g]));
const SCHEMES = ["joint", "ar"];
const SCHEME = {
  joint: { label: "Joint", long: "Joint generation", color: "#3d64b3", marker: "circle" },
  ar: { label: "AR", long: "AR generation", color: "#c65a2e", marker: "triangle" },
};
const WRONG = "#a94e9b";
const NS = "http://www.w3.org/2000/svg";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const PACE = reduced ? 1500 : 800;

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const c of kids.flat(Infinity)) if (c != null) e.append(c);
  return e;
}
function s(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
function mark(key) {
  const svg = s("svg", { class: "mk", viewBox: "0 0 12 12", width: 11, height: 11, "aria-hidden": "true" });
  const t = 1.16 * 4.4, cx = 6, cy = 6.4;
  const m = SCHEME[key].marker === "circle" ? s("circle", { cx, cy, r: 4.4 })
    : s("path", { d: `M${cx} ${cy - t}L${cx + 0.98 * t} ${cy + 0.7 * t}L${cx - 0.98 * t} ${cy + 0.7 * t}Z` });
  m.setAttribute("fill", SCHEME[key].color);
  svg.append(m);
  return svg;
}
const named = (key, text = SCHEME[key].long) => h("span", { class: "named" }, mark(key), text);

const last = (g, m) => g.frames[m].length - 1;
const span = (g) => Math.max(last(g, "joint"), last(g, "ar"));
const src = (g, m, t) => (t ? `${DATA}${g.id}/${m}/f${String(t).padStart(2, "0")}.png` : `${DATA}${g.id}/input.png`);
const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
const wrongText = (f) => {
  const parts = Object.entries(f.parts).map(([k, n]) => plural(n, `wrong ${k}`));
  return parts.length ? parts.join(", ") : "nothing wrong";
};
const at = (L, v) => {
  const k = Math.floor(v);
  return v === k ? L[k] : L[k] + (L[k + 1] - L[k]) * (v - k);
};

const loaded = new Set();
function preload(g) {
  if (loaded.has(g.id)) return;
  loaded.add(g.id);
  for (const m of SCHEMES) for (let t = 0; t <= last(g, m); t++) {
    const i = new Image();
    i.src = src(g, m, t);
    i.decode().catch(() => {});
  }
}

function print(m) {
  const img = h("img", { alt: "", width: 384, height: 384, decoding: "async" });
  const svg = s("svg", { class: "cmp-wrong", "aria-hidden": "true" });
  const path = s("path", { stroke: WRONG });
  svg.append(path);
  const el = h("div", { class: "sheet" }, img, svg);
  el.show = (g, t) => {
    const k = Math.min(t, last(g, m)), f = g.frames[m][k], X = g.x, Y = g.y;
    img.src = src(g, m, k);
    img.alt = k ? `${SCHEME[m].label}, frame ${k} of ${last(g, m)}, ${wrongText(f)}`
      : `${g.name} puzzle, frame 0, the input`;
    svg.setAttribute("viewBox", `0 0 ${g.size} ${g.size}`);
    path.setAttribute("d",
      f.loops.map(lp => "M" + lp.map(([c, r]) => `${X[c]} ${Y[r]}`).join("L") + "Z").join("") +
      f.edges.map(([c0, r0, c1, r1]) => `M${at(X, c0)} ${at(Y, r0)}L${at(X, c1)} ${at(Y, r1)}`).join(""));
  };
  return el;
}

function build(fig) {
  const state = { game: BY_ID.akari ? "akari" : GAMES[0].id, t: 0 };
  const game = () => BY_ID[state.game];
  state.t = span(game());

  const tabBar = h("div", { class: "cmp-tabs", role: "tablist", "aria-label": "Game" });
  const tabs = GAMES.map(g => {
    const b = h("button", { type: "button", role: "tab", "data-game": g.id },
      h("span", { class: "cmp-thumb", "aria-hidden": "true" },
        h("img", { alt: "", src: src(g, "ar", last(g, "ar")), width: 384, height: 384, loading: "lazy", decoding: "async" })),
      g.name);
    b.addEventListener("click", () => pick(g.id));
    return b;
  });
  tabBar.append(...tabs);
  tabBar.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
    if (!d) return;
    const now = GAMES.findIndex(g => g.id === state.game);
    const i = d === -Infinity ? 0 : d === Infinity ? GAMES.length - 1 : (now + d + GAMES.length) % GAMES.length;
    pick(GAMES[i].id);
    tabs[i].focus();
    e.preventDefault();
  });

  const prints = {};
  const boards = h("div", { class: "cmp-boards" }, SCHEMES.map(m => {
    prints[m] = print(m);
    return h("div", { class: `cmp-board cmp-${m}` },
      h("p", { class: "cmp-name" }, named(m)),
      h("div", { class: "cmp-pin" }, h("span", { class: "tape", "aria-hidden": "true" }), prints[m]));
  }));

  const btn = (label, cls = "") => h("button", { type: "button", class: cls }, label);
  const prev = btn("prev"), play = btn("play", "primary"), next = btn("next");
  play.setAttribute("aria-pressed", "false");
  const tl = h("div", { class: "cmp-tl", role: "slider", tabindex: 0, "aria-label": "Frame", "aria-valuemin": 0 });
  const readout = h("p", { class: "cmp-readout", "aria-live": "polite" });
  const transport = h("div", { class: "note note--sky cmp-transport" },
    h("div", { class: "cmp-buttons" }, prev, play, next), tl, readout);

  fig.prepend(tabBar, h("div", { class: "cmp-body" }, boards, transport));

  let timer = null;
  const stop = () => {
    clearInterval(timer); timer = null;
    play.textContent = "play"; play.setAttribute("aria-pressed", "false");
  };
  const go = (t) => { state.t = Math.max(0, Math.min(span(game()), t)); draw(); };
  const toggle = () => {
    if (timer) return stop();
    if (state.t >= span(game())) go(0);
    play.textContent = "pause"; play.setAttribute("aria-pressed", "true");
    timer = setInterval(() => (state.t >= span(game()) ? stop() : go(state.t + 1)), PACE);
  };
  function pick(id) {
    if (id === state.game) return;
    stop();
    state.game = id;
    preload(game());
    state.t = span(game());
    drawTimeline();
    draw();
  }

  function drawTimeline() {
    const g = game(), n = span(g);
    tl.style.setProperty("--cols", n + 1);
    tl.setAttribute("aria-valuemax", n);
    tl.replaceChildren(
      ...SCHEMES.map(m => h("div", { class: `cmp-tl-row cmp-tl-${m}` },
        h("span", { class: "cmp-tl-mk" }, mark(m)),
        Array.from({ length: n + 1 }, (_, t) => {
          if (t > last(g, m)) return h("span", { class: "cell none", "data-t": t });
          const f = g.frames[m][t];
          return h("span", { class: "cell" + (f.loops.length || f.edges.length ? " bad" : ""), "data-t": t });
        }))),
      h("div", { class: "cmp-tl-row cmp-tl-nums", "aria-hidden": "true" }, h("span", { class: "cmp-tl-mk" }),
        Array.from({ length: n + 1 }, (_, t) => h("span", { class: "num", "data-t": t }, String(t)))));
  }

  function draw() {
    const g = game(), t = state.t;
    for (const m of SCHEMES) prints[m].show(g, t);
    for (const b of tabs) {
      const on = b.dataset.game === state.game;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    tl.querySelectorAll(".current").forEach(e => e.classList.remove("current"));
    tl.querySelectorAll(`[data-t="${t}"]`).forEach(e => e.classList.add("current"));
    const text = t ? `frame ${t} of ${span(g)}` : "frame 0, the input";
    tl.setAttribute("aria-valuenow", t);
    tl.setAttribute("aria-valuetext", text);
    readout.textContent = text;
  }

  prev.addEventListener("click", () => { stop(); go(state.t - 1); });
  next.addEventListener("click", () => { stop(); go(state.t + 1); });
  play.addEventListener("click", toggle);
  tl.addEventListener("click", (e) => {
    const c = e.target.closest("[data-t]");
    if (c) { stop(); go(Number(c.dataset.t)); }
  });
  fig.addEventListener("keydown", (e) => {
    if (e.target.closest(".cmp-tabs") || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === " " && e.target === tl) { toggle(); e.preventDefault(); return; }
    const to = { ArrowLeft: state.t - 1, ArrowRight: state.t + 1, Home: 0, End: span(game()) }[e.key];
    if (to === undefined) return;
    stop(); go(to); e.preventDefault();
  });

  preload(game());
  drawTimeline();
  draw();
}

document.querySelectorAll("figure.compare").forEach(build);
