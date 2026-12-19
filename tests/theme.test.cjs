const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function browser({ hour = 12, minute = 0, reduced = false, saved = null } = {}) {
  let now = 0, nextId = 0, stops = [], rectangles = 0, shapes = [];
  const frames = new Map(), timers = new Map(), listeners = {}, attributes = {};
  const root = { dataset: {} };
  const button = {
    style: {}, disabled: false,
    setAttribute: (name, value) => { attributes[name] = value; },
    getAttribute: (name) => attributes[name],
    addEventListener: (name, fn) => { listeners[name] = fn; },
    click: () => { if (!button.disabled) listeners.click?.(); },
  };
  const context = {
    createLinearGradient() {
      stops = [];
      return { addColorStop: (offset, color) => stops.push([offset, color]) };
    },
    fillRect(x, y, width, height) { rectangles++; shapes.push({ x, y, width, height, color: this.fillStyle }); },
  };
  const canvas = { getContext: () => context };
  const motion = { matches: reduced, addEventListener() {} };
  const storage = new Map(saved ? [['themeOverride', saved]] : []);
  const window = {
    innerWidth: 1200, innerHeight: 800,
    matchMedia: () => motion, addEventListener() {},
    requestAnimationFrame(fn) { const id = ++nextId; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(fn, delay) { const id = ++nextId; timers.set(id, { fn, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  const document = {
    documentElement: root, addEventListener() {},
    querySelector: (selector) => selector === '.sky-canvas' ? canvas : button,
  };
  const localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const base = new Date(2026, 11, 19, hour, minute).getTime();
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [base + now])); }
    static now() { return base + now; }
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../scripts/sky.js'), 'utf8'), {
    window, document, localStorage, Date: ClockDate, performance: { now: () => now }, Math,
  });
  return {
    root, button, storage,
    snapshot: () => ({ stops: JSON.stringify(stops), rectangles, shapes, pending: frames.size }),
    advance(ms) {
      now += ms; rectangles = 0; shapes = [];
      for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); }
      const callbacks = [...frames.values()]; frames.clear();
      callbacks.forEach((fn) => fn(now));
    },
  };
}

test('local time selects daylight from 06:00 to 17:59 and night otherwise', () => {
  for (const [hour, minute, theme] of [[5, 59, 'dark'], [6, 0, 'light'], [17, 59, 'light'], [18, 0, 'dark']]) {
    assert.equal(browser({ hour, minute, reduced: true }).root.dataset.theme, theme);
  }
});

test('sun and moon switch themes and remember an explicit choice', () => {
  const page = browser({ hour: 12, reduced: true });
  assert.equal(page.button.getAttribute('aria-label'), 'Switch to night mode');
  assert.ok(parseFloat(page.button.style.left) > 65, 'celestial control is on the right');
  page.button.click();
  assert.equal(page.root.dataset.theme, 'dark');
  assert.ok(parseFloat(page.button.style.left) < 35, 'moon control is on the left');
  assert.ok(page.snapshot().shapes.some((shape) => shape.x < 200 && shape.width === 8 && shape.height === 8 && shape.color === '#e1ebff'), 'moon is a square on the left');
  assert.equal(page.button.getAttribute('aria-label'), 'Switch to daylight mode');
  assert.equal(page.storage.get('themeOverride'), 'dark');
  assert.equal(browser({ hour: 12, reduced: true, saved: 'dark' }).root.dataset.theme, 'dark');
  page.button.click();
  assert.equal(page.root.dataset.theme, 'light');
  assert.ok(parseFloat(page.button.style.left) > 65, 'sun control returns to the right');
});

test('automatic theme changes at the evening boundary unless manually overridden', () => {
  const automatic = browser({ hour: 17, minute: 59, reduced: true });
  automatic.advance(60000);
  assert.equal(automatic.root.dataset.theme, 'dark');
  const manual = browser({ hour: 17, minute: 59, reduced: true });
  manual.button.click(); manual.button.click(); manual.advance(60000);
  assert.equal(manual.root.dataset.theme, 'light');
});

test('sunset remains gradual and reduced motion switches immediately', () => {
  const page = browser({ hour: 12 });
  const day = page.snapshot();
  page.button.click(); page.advance(700);
  const halfway = page.snapshot();
  page.advance(1300);
  const night = page.snapshot();
  assert.notEqual(halfway.stops, day.stops);
  assert.notEqual(halfway.stops, night.stops);
  assert.ok(night.rectangles > day.rectangles);
  const reduced = browser({ hour: 12, reduced: true });
  reduced.button.click();
  assert.equal(reduced.root.dataset.theme, 'dark');
  assert.equal(reduced.snapshot().pending, 0);
});
