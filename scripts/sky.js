const canvas = document.querySelector(".sky-canvas");
const context = canvas.getContext("2d");
const toggle = document.querySelector(".celestial-toggle");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let width = 0;
let height = 0;
let sunX = 0;
let horizonY = 0;
let clouds = [];
let stars = [];
let frame = 0;
let night = 0;
let from = 0;
let target = 0;
let started = 0;
let themeTimer = 0;
let override = null;
const transitionDuration = 1600;

function blend(day, dark, amount) {
  if (amount === 0) return day;
  if (amount === 1) return dark;
  const channel = (offset) => Math.round(
    parseInt(day.slice(offset, offset + 2), 16) * (1 - amount) +
    parseInt(dark.slice(offset, offset + 2), 16) * amount
  );
  return `rgb(${channel(1)}, ${channel(3)}, ${channel(5)})`;
}

function setTheme(theme, animate) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const action = dark ? "Switch to daylight mode" : "Switch to night mode";
  toggle.setAttribute("aria-label", action);
  toggle.title = action;
  from = night;
  target = dark ? 1 : 0;
  started = performance.now();
  if (!animate || reducedMotion.matches) night = target;
  if (width && height) {
    placeToggle();
    window.cancelAnimationFrame(frame);
    draw(started);
  }
}

function placeToggle() {
  const x = target === 1 ? width - sunX : sunX;
  toggle.style.left = `${x / width * 100}%`;
  toggle.style.top = `${horizonY / height * 100}%`;
}

function themeAt(date) {
  const hour = date.getHours();
  return hour >= 6 && hour < 18 ? "light" : "dark";
}

function refreshAutomaticTheme() {
  window.clearTimeout(themeTimer);
  if (override) return;
  const now = new Date();
  const theme = themeAt(now);
  if (document.documentElement.dataset.theme !== theme) setTheme(theme, true);
  const next = new Date(now);
  const hour = now.getHours();
  if (hour < 6) next.setHours(6, 0, 0, 0);
  else if (hour < 18) next.setHours(18, 0, 0, 0);
  else {
    next.setDate(next.getDate() + 1);
    next.setHours(6, 0, 0, 0);
  }
  themeTimer = window.setTimeout(refreshAutomaticTheme, Math.max(1000, next.getTime() - now.getTime()));
}

function resize() {
  const scale = 3;
  canvas.width = Math.ceil(window.innerWidth / scale);
  canvas.height = Math.ceil(window.innerHeight / scale);
  width = canvas.width;
  height = canvas.height;
  const compact = window.innerWidth <= 900;
  sunX = Math.round(compact ? width * 0.9 : Math.max(width * 0.79, width / 2 + 130));
  horizonY = Math.round(compact ? 12 : height * 0.19);
  placeToggle();
  clouds = [
    { x: width * 0.08, y: height * 0.2, size: 1.1, speed: 0.08, tone: "#ffffff" },
    { x: width * 0.55, y: height * 0.13, size: 0.8, speed: 0.045, tone: "#f7fbff" },
    { x: width * 0.82, y: height * 0.37, size: 1.45, speed: 0.06, tone: "#ffffff" },
    { x: width * 0.28, y: height * 0.59, size: 0.7, speed: 0.035, tone: "#f7fbff" },
  ];
  stars = Array.from({ length: Math.min(160, Math.round(width * height / 900)) }, () => ({
    x: Math.floor(Math.random() * width),
    y: Math.floor(Math.random() * height * 0.9),
    size: Math.random() < 0.16 ? 2 : 1,
    phase: Math.random() * Math.PI * 2,
  }));
  window.cancelAnimationFrame(frame);
  draw(performance.now());
}

function cloud(x, y, size, tone) {
  const s = Math.max(2, Math.round(size * 3));
  const rows = [[2, 5], [1, 8], [0, 10], [0, 10]];
  context.fillStyle = "rgba(74, 137, 191, .15)";
  rows.forEach(([start, end], row) => context.fillRect(Math.round(x) + start * s, Math.round(y) + (row + 1) * s, (end - start) * s, s));
  context.fillStyle = blend(tone, "#52648b", night);
  rows.forEach(([start, end], row) => context.fillRect(Math.round(x) + start * s, Math.round(y) + row * s, (end - start) * s, s));
  context.fillRect(Math.round(x) + 3 * s, Math.round(y) - s, 3 * s, s);
}

function moon(x, y) {
  context.globalAlpha = night;
  context.fillStyle = "rgba(190, 210, 255, .16)";
  context.fillRect(x - 8, y - 8, 18, 18);
  context.fillStyle = "#e1ebff";
  context.fillRect(x - 3, y - 3, 8, 8);
  context.globalAlpha = 1;
}

function draw(now = performance.now()) {
  if (night !== target) {
    const progress = Math.min(1, Math.max(0, (now - started) / transitionDuration));
    const eased = progress * progress * (3 - 2 * progress);
    night = from + (target - from) * eased;
  }
  toggle.disabled = night !== target;
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, blend("#6db7ed", "#101831", night));
  sky.addColorStop(0.56, blend("#b5dcf6", "#243556", night));
  sky.addColorStop(1, blend("#e7f3fc", "#415275", night));
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  if (night > 0) {
    context.fillStyle = "#e1ebff";
    stars.forEach((star) => {
      const twinkle = reducedMotion.matches ? 0.8 : 0.75 + 0.2 * Math.sin(now / 900 + star.phase);
      context.globalAlpha = night * twinkle;
      context.fillRect(star.x, star.y, star.size, star.size);
    });
    context.globalAlpha = 1;
  }

  const sunY = Math.round(horizonY + night * height * 0.85);
  context.globalAlpha = 1 - night;
  context.fillStyle = "rgba(255, 243, 196, .22)";
  context.fillRect(sunX - 8, sunY - 8, 18, 18);
  context.fillStyle = "#fff3c4";
  context.fillRect(sunX - 3, sunY - 3, 8, 8);
  context.globalAlpha = 1;
  if (night > 0) moon(width - sunX, Math.round(horizonY + (1 - night) * height * 0.85));

  clouds.forEach((item) => {
    cloud(item.x, item.y, item.size, item.tone);
    if (!reducedMotion.matches) {
      item.x += item.speed;
      if (item.x > width + 30) item.x = -34;
    }
  });
  if (!reducedMotion.matches) frame = window.requestAnimationFrame(draw);
}

try {
  const saved = localStorage.getItem("themeOverride");
  if (saved === "dark" || saved === "light") override = saved;
} catch {}
setTheme(override || themeAt(new Date()), false);
resize();
refreshAutomaticTheme();
toggle.addEventListener("click", () => {
  override = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("themeOverride", override); } catch {}
  window.clearTimeout(themeTimer);
  setTheme(override, true);
});
window.addEventListener("resize", resize, { passive: true });
document.addEventListener("visibilitychange", refreshAutomaticTheme);
reducedMotion.addEventListener?.("change", () => {
  window.cancelAnimationFrame(frame);
  if (reducedMotion.matches) night = target;
  draw(performance.now());
});
