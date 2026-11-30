const links = [...document.querySelectorAll(".flags a")];
const targets = links.map(a => document.getElementById(a.hash.slice(1)));
const parts = targets.map(t => [...t.querySelectorAll("[data-flag]")]);

let queued = false;
function mark() {
  queued = false;
  const line = Math.min(window.innerHeight * 0.3, 260);
  const passed = el => el.getBoundingClientRect().top <= line;
  let cur = -1;
  targets.forEach((t, i) => { if (passed(t)) cur = i; });
  const root = document.documentElement;
  const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 4;
  if (atEnd) cur = targets.length - 1;
  links.forEach((a, i) => {
    const sub = a.querySelector(".sub");
    if (i !== cur) { a.removeAttribute("aria-current"); return; }
    a.setAttribute("aria-current", "location");
    const r = targets[i].getBoundingClientRect();
    const read = atEnd ? 1 : Math.max(0, Math.min(1, (line - r.top) / r.height));
    a.style.setProperty("--read", read.toFixed(3));
    const at = atEnd ? parts[i].at(-1) : parts[i].filter(passed).at(-1);
    const name = at ? at.dataset.flag : "";
    if (sub && sub.textContent !== name) sub.textContent = name;
  });
}
const queue = () => {
  if (!queued) { queued = true; requestAnimationFrame(mark); }
};
window.addEventListener("scroll", queue, { passive: true });
window.addEventListener("resize", queue);
new ResizeObserver(queue).observe(document.body);
mark();
