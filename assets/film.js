const stage = document.getElementById("film");
const video = stage.querySelector("video");
const play = stage.querySelector(".film-play");
const bar = stage.querySelector(".film-bar");
const toggle = bar.querySelector(".fb-toggle");
const sound = bar.querySelector(".fb-sound");
const full = bar.querySelector(".fb-full");
const seek = bar.querySelector(".fb-seek");
const time = bar.querySelector(".fb-time");

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function show() {
  const d = video.duration || +seek.max, t = video.currentTime;
  seek.value = t;
  seek.style.setProperty("--p", `${(100 * t) / d}%`);
  seek.setAttribute("aria-valuetext", `${clock(t)} of ${clock(d)}`);
  time.textContent = `${clock(t)} / ${clock(d)}`;
  toggle.textContent = video.ended ? "Play again" : video.paused ? "Play" : "Pause";
}
const run = () => { show(); if (!video.paused) requestAnimationFrame(run); };

const start = () => { stage.classList.add("playing"); };
const flip = () => { if (video.paused) video.play().catch(() => {}); else video.pause(); };

stage.classList.add("film-ready");
video.controls = false;
play.hidden = false;
bar.hidden = false;

function reveal() {
  const r = stage.getBoundingClientRect();
  const over = Math.min(r.bottom + 8 - innerHeight, r.top);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (over > 0) scrollBy({ top: over, behavior: calm ? "auto" : "smooth" });
}

play.addEventListener("click", () => { start(); flip(); toggle.focus({ preventScroll: true }); reveal(); });
video.addEventListener("click", () => { start(); flip(); });
toggle.addEventListener("click", flip);
sound.addEventListener("click", () => { video.muted = !video.muted; });
full.addEventListener("click", () => {
  if (video.requestFullscreen) video.requestFullscreen();
  else video.webkitEnterFullscreen?.();
});
seek.addEventListener("input", () => { video.currentTime = +seek.value; show(); });

video.addEventListener("play", () => { start(); run(); });
for (const e of ["pause", "ended", "seeked"]) video.addEventListener(e, show);
video.addEventListener("durationchange", () => { seek.max = video.duration; show(); });
video.addEventListener("volumechange", () => {
  sound.textContent = video.muted ? "Sound on" : "Sound off";
});
document.addEventListener("fullscreenchange", () => {
  video.controls = document.fullscreenElement === video;
});
