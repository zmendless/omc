// The page's motion, after lusion.co: a loader that counts while the page really loads and
// lifts away like a curtain; the hero opening out of a smaller window; headings rising line by
// line from behind a mask; cards opening from the bottom; the hero photo drifting under the
// page and the closing photo growing to full size as it arrives; button labels rolling.
//
// Everything is visible by default. The page's head script adds `motion` to <html> (not with
// reduced motion), and only then does the CSS hold elements back for their entrance. If this
// module never runs, the head script takes `motion` away again after a few seconds.
import { odometer } from './demos.js?v=3';

const root = document.documentElement;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(r));

// ---------- words behind masks ----------
// Each word is wrapped twice: an outer clip and an inner span that rises into it. Words keep
// their natural wrapping (they are inline-blocks), and the delay follows the line a word sits
// on, so a heading rises line by line.
function split(el, base = 0) {
  if (el.dataset.split) return;
  el.dataset.split = '1';
  el.setAttribute('aria-label', el.textContent.trim());
  const words = [];
  for (const node of [...el.childNodes]) {
    if (node.nodeType !== 3) continue;
    const parts = node.textContent.split(/(\s+)/);
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { frag.append(part); continue; }
      const inner = document.createElement('span');
      inner.className = 'wi';
      inner.textContent = part;
      const outer = document.createElement('span');
      outer.className = 'w';
      outer.setAttribute('aria-hidden', 'true');
      outer.append(inner);
      frag.append(outer);
      words.push(outer);
    }
    node.replaceWith(frag);
  }
  let line = -1, top = null, inLine = 0;
  for (const w of words) {
    if (top === null || Math.abs(w.offsetTop - top) > 4) { line++; top = w.offsetTop; inLine = 0; }
    w.firstChild.style.transitionDelay = `${base + line * 90 + inLine++ * 22}ms`;
  }
}

// ---------- the hero logo, lit once ----------
// The white OMC carries an SVG lighting filter (bevel, sheen, shadow). Browsers recompute that
// filter whenever the logo moves, which made the first screen stutter while scrolling. So each
// letter is drawn through the filter once, into an image of the same place and size, and the
// images replace the live filter. The look is identical; moving it is now just moving a picture.
async function bakeMark() {
  const svg = document.querySelector('.hero .mark-white');
  const g = svg?.querySelector('g[filter]'), filter = svg?.querySelector('filter');
  if (!g || !filter) return;
  const vb = svg.viewBox.baseVal, pad = 120;   // room around each letter for its soft shadow
  const px = Math.min(2, devicePixelRatio || 1) * svg.getBoundingClientRect().width / vb.width;   // image pixels per logo unit
  const paths = [...g.querySelectorAll('path')];
  // each letter is drawn only over its own box: a third of the area, a third of the work
  const boxes = paths.map((p) => { const b = p.getBBox(); return [b.x - pad, b.y - pad, b.width + 2 * pad, b.height + 2 * pad]; });
  const urls = await Promise.all(paths.map(async (p, i) => {
    const box = boxes[i], W = Math.ceil(box[2] * px), H = Math.ceil(box[3] * px);
    const src = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${box.join(' ')}">`
      + `<defs>${filter.outerHTML}</defs><g filter="url(#${filter.id})" fill="#fff"><path d="${p.getAttribute('d')}"/></g></svg>`;
    const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      c.getContext('2d').drawImage(im, 0, 0);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      return URL.createObjectURL(blob);
    } finally { URL.revokeObjectURL(url); }
  }));
  const NS = 'http://www.w3.org/2000/svg';
  g.replaceWith(...urls.map((href, i) => {
    const im = document.createElementNS(NS, 'image');
    im.setAttribute('href', href);
    im.setAttribute('class', `letter l${i + 1}`);
    ['x', 'y', 'width', 'height'].forEach((k, j) => im.setAttribute(k, boxes[i][j]));
    im.setAttribute('preserveAspectRatio', 'none');
    return im;
  }));
}

// ---------- labels that roll on hover ----------
function roll(btn) {
  const host = btn.querySelector(':scope > span') || btn;
  const text = host.textContent.trim();
  if (!text) return;
  host.replaceChildren();
  const r = document.createElement('span');
  r.className = 'roll';
  const a = document.createElement('span'); a.className = 'roll-a'; a.textContent = text;
  const b = document.createElement('span'); b.className = 'roll-b'; b.textContent = text; b.setAttribute('aria-hidden', 'true');
  r.append(a, b);
  host.append(r);
}

// ---------- the loader ----------
// Counts to 90 on its own, and only to 100 once the fonts and the hero photo are in. It is
// short (visitors from the poster are on a phone, waiting), and a tap or a key skips it.
async function loader() {
  const box = document.querySelector('.loader');
  if (!box) return;
  const odo = odometer();
  box.querySelector('.loader-num').append(odo.el);
  odo.set('000');
  const img = document.querySelector('.hero .panel img');
  const ready = Promise.all([
    document.fonts.ready,
    img && !img.complete ? new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }) : null,
  ]);
  let done = false, skip = false;
  ready.then(() => { done = true; });
  const skipIt = () => { skip = true; };
  addEventListener('pointerdown', skipIt, { once: true });
  addEventListener('keydown', skipIt, { once: true });
  // the count takes at least 0,6 s (eased out), and stops at 90 until the page is ready
  const t0 = performance.now();
  let shown = 0;
  while (shown < 100 && !skip) {
    await wait(45);
    const p = Math.min(1, (performance.now() - t0) / 600), eased = 1 - (1 - p) ** 3;
    shown = Math.round(100 * eased);
    if (!done && performance.now() - t0 < 2500) shown = Math.min(90, shown);   // never hold the page back for long
    odo.set(String(shown).padStart(3, '0'), true);
  }
  removeEventListener('pointerdown', skipIt);
  removeEventListener('keydown', skipIt);
  if (skip) odo.set('100', true);
  await wait(skip ? 120 : 260);
  box.classList.add('out');
  await wait(260);   // the curtain is still lifting when the hero begins
}

// ---------- scroll-linked: hero drift and blocks rising out of the distance ----------
function scrollLinks() {
  const hero = document.querySelector('.hero'), img = document.querySelector('.hero .panel img');
  const mark = document.querySelector('.hero .mark-white');
  const panel = document.querySelector('.hero .panel'), title = document.querySelector('.hero h1'), actions = document.querySelector('.hero .actions');
  // Blocks that come up out of the distance as they scroll in. Progress is tied to where a
  // block is on screen (0 at the bottom edge, 1 once its top is just above the middle), so the
  // reveal plays as you go and runs back when you scroll up. `lag` holds a block back behind
  // its neighbour, so a card arrives just after its text, in layers.
  const depth = [
    ['.info > div:first-child', 0], ['.info > div:last-child', 0.12],
    ['.act-text', 0], ['.act .demo', 0.14], ['.scene', 0.05],
  ].flatMap(([sel, lag]) => [...document.querySelectorAll(sel)].map((el) => {
    el.classList.add('depth');
    return { el, lag, top: 0 };
  }));
  // positions come from layout (offsetTop ignores transforms), so tilting a block never moves
  // the point it is measured from
  const measure = () => {
    for (const d of depth) { let y = 0; for (let n = d.el; n; n = n.offsetParent) y += n.offsetTop; d.top = y; }
  };
  let queued = false;
  const update = () => {
    queued = false;
    const vh = innerHeight;
    for (const d of depth) {
      const p = clamp((vh - (d.top - scrollY)) / (vh * 0.55) - d.lag, 0, 1);
      const e = (1 - (1 - p) ** 3).toFixed(3);
      if (e !== d.last) { d.last = e; d.el.style.setProperty('--p', e); }   // unchanged: no restyle
    }
    if (hero && img) {
      const p = clamp(scrollY / Math.max(1, hero.offsetHeight), 0, 1);
      img.style.translate = `0 ${(p * 22).toFixed(2)}%`;
      if (mark) mark.style.transform = `translateY(${(-p * 40).toFixed(2)}%)`;   // its `translate` centres it
      // the hero falls back into the distance as you leave it
      const q = p * p;
      if (panel) panel.style.transform = `perspective(1400px) rotateX(${(q * 18).toFixed(2)}deg) scale(${(1 - q * 0.14).toFixed(3)})`;
      if (title) title.style.transform = `perspective(900px) translate3d(0, ${(q * -30).toFixed(1)}px, ${(q * -160).toFixed(1)}px)`;
      if (title) title.style.opacity = (1 - q * 0.85).toFixed(3);
      if (actions) actions.style.opacity = (1 - q).toFixed(3);
    }
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', () => { measure(); update(); });
  new ResizeObserver(() => { measure(); update(); }).observe(document.body);   // images and fonts settle the layout
  measure();
  update();
}

// ---------- pages: 01 → 05 ----------
// The page is five pages: the hero and the four sections marked data-page. A pager in the
// corner rolls its digits to the page you are on and fills a line as you go through it.
const pageEls = () => [...document.querySelectorAll('[data-page]')];
const pageTop = (el) => {
  if (el.classList.contains('hero')) return 0;
  const pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  return Math.max(0, el.getBoundingClientRect().top + scrollY - pad);
};
function pager() {
  const els = pageEls();
  if (!els.length) return;
  const names = { '01': 'omc', '02': 'bilgiler', '03': 'neler oluyor', '04': 'kalkülüs', '05': 'katıl' };
  const box = document.createElement('div');
  box.className = 'pager';
  box.setAttribute('aria-hidden', 'true');
  const odo = odometer();
  const of = document.createElement('span'); of.className = 'of'; of.textContent = `/ ${String(els.length).padStart(2, '0')}`;
  const name = document.createElement('span'); name.className = 'name';
  const bar = document.createElement('span'); bar.className = 'bar'; bar.append(document.createElement('i'));
  box.append(odo.el, of, name, bar);
  document.body.append(box);
  let cur = null, queued = false;
  const show = (n) => {
    const prev = name.querySelector('span:not(.old)');
    const next = document.createElement('span');
    next.textContent = names[n] || '';
    next.className = 'new';
    name.append(next);
    next.getBoundingClientRect();
    next.className = '';
    if (prev) { prev.className = 'old'; setTimeout(() => prev.remove(), 650); }
  };
  const update = () => {
    queued = false;
    const line = innerHeight * 0.45;
    let i = 0;
    els.forEach((el, k) => { if (el.getBoundingClientRect().top <= line) i = k; });
    const el = els[i], n = el.dataset.page;
    if (n !== cur) { odo.set(n, i > els.indexOf(els.find((e) => e.dataset.page === cur))); cur = n; show(n); }
    // how far through this page: from its top to the next page's top
    const top = pageTop(el), end = els[i + 1] ? pageTop(els[i + 1]) : document.documentElement.scrollHeight - innerHeight;
    box.style.setProperty('--f', clamp((scrollY - top) / Math.max(1, end - top), 0, 1).toFixed(3));
  };
  odo.set('01');
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
}

// ---------- pins: each page holds still while scrolling plays it in ----------
// A pin is a screen taller than its sticky stage. Progress t runs from the moment the stage is
// nearly at the top to the end of the hold, so the number is already rising as it arrives;
// each phase is its own slice of t, eased, and runs back when you scroll up.
function pins() {
  const list = [...document.querySelectorAll('.pin')].map((el) => ({ el, top: 0, hold: 0, last: '' }));
  if (!list.length) return;
  const slice = (t, a, b) => { const x = clamp((t - a) / (b - a), 0, 1); return 1 - (1 - x) ** 3; };
  const measure = () => {
    for (const p of list) { let y = 0; for (let n = p.el; n; n = n.offsetParent) y += n.offsetTop; p.top = y; p.hold = p.el.offsetHeight - innerHeight; }
  };
  let queued = false;
  const update = () => {
    queued = false;
    const lead = innerHeight * 0.15;
    for (const p of list) {
      const t = clamp((scrollY - p.top + lead) / Math.max(1, p.hold + lead), 0, 1);
      const v = [slice(t, 0, 0.38), slice(t, 0.08, 0.46), slice(t, 0.32, 0.62), slice(t, 0.55, 0.78), slice(t, 0.8, 1)].map((n) => n.toFixed(3));
      const key = v.join();
      if (key === p.last) continue;   // unchanged: no restyle
      p.last = key;
      ['--a', '--a2', '--b', '--c', '--e'].forEach((k, i) => p.el.style.setProperty(k, v[i]));
    }
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', () => { measure(); update(); });
  new ResizeObserver(() => { measure(); update(); }).observe(document.body);
  measure();
  update();
}

// ---------- momentum: the page glides ----------
// Mouse wheel and trackpad scrolling ease toward where you are heading instead of stepping
// there, like lusion.co. The page still scrolls natively (positions, links and observers all
// keep working); only the wheel's steps are smoothed. Touch, keys, the scrollbar, Ctrl+zoom,
// sideways swipes and an open photo viewer are left alone, and any of them takes over at once.
function momentum() {
  if (!matchMedia('(pointer: fine)').matches) return;
  let target = scrollY, current = scrollY, running = false, ours = -1;
  const max = () => document.documentElement.scrollHeight - innerHeight;
  const step = () => {
    current += (target - current) * 0.085;
    if (Math.abs(target - current) < 0.5) current = target;
    ours = current;
    scrollTo(0, current);
    if (running && current !== target) requestAnimationFrame(step);
    else running = false;
  };
  const glide = (y) => {
    target = clamp(y, 0, max());
    if (!running) { running = true; current = scrollY; requestAnimationFrame(step); }
  };
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
    glide((running ? target : scrollY) + dy);
  }, { passive: false });
  // a scroll we did not make (keys, scrollbar, find in page) wins
  addEventListener('scroll', () => {
    if (Math.abs(scrollY - ours) > 3) { running = false; target = current = scrollY; ours = -1; }
  }, { passive: true });
  // links within the page glide to their section too
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || a.getAttribute('href').length < 2) return;
    const to = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));
    if (!to) return;
    e.preventDefault();
    const pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    glide(to.getBoundingClientRect().top + scrollY - pad);
    history.pushState(null, '', a.getAttribute('href'));
    if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
    to.focus({ preventScroll: true });
  });
}

// ---------- speed: the content answers how fast you scroll ----------
// --sv (−1 … 1, down is positive) and --sa (its size) follow the scroll's speed with a little
// inertia and settle back to 0 when the page stops; the CSS bends, trails and swells with them.
// Mouse and trackpad only: they are set on <html>, so every scroll frame restyles the whole page,
// which a phone pays for in dropped frames (and its own momentum scroll is enough motion).
function speed() {
  if (!matchMedia('(pointer: fine)').matches) return;
  let last = scrollY, v = 0, running = false;
  let shown = '';
  const set = (sv) => {
    const v = sv.toFixed(3);
    if (v === shown) return;   // unchanged: no restyle
    shown = v;
    root.style.setProperty('--sv', v);
    root.style.setProperty('--sa', Math.abs(sv).toFixed(3));
  };
  const tick = () => {
    const raw = scrollY - last;
    last = scrollY;
    v += (raw - v) * 0.16;
    if (Math.abs(v) < 0.05 && raw === 0) { running = false; v = 0; set(0); return; }
    set(clamp(v / 40, -1, 1));
    requestAnimationFrame(tick);
  };
  addEventListener('scroll', () => { if (!running) { running = true; requestAnimationFrame(tick); } }, { passive: true });
}

// ---------- the marquee: the club's topics, moving with the scroll ----------
// After advanced.team: a band of big words that always drifts, runs faster the faster you scroll,
// and turns around when you scroll back up. The words are copied until they fill the band
// twice over, so the loop never shows a seam. It only runs while on screen.
function marquee() {
  document.querySelectorAll('.marquee').forEach((band) => {
    const track = band.querySelector('.marquee-track');
    const unit = [...track.children];
    while (track.scrollWidth < band.clientWidth * 2.2) unit.forEach((n) => track.append(n.cloneNode(true)));
    const loop = () => track.scrollWidth / 2;   // the track holds the words twice; half of it is one lap
    let x = 0, dir = 1, last = scrollY, on = false, raf = 0;
    const tick = () => {
      const dy = scrollY - last;
      last = scrollY;
      if (dy) dir = dy > 0 ? 1 : -1;
      x -= dir * (0.6 + Math.min(Math.abs(dy), 80) * 0.45);
      const L = loop();
      if (x <= -L) x += L;
      if (x > 0) x -= L;
      track.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      raf = on ? requestAnimationFrame(tick) : 0;
    };
    new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !raf) { last = scrollY; raf = requestAnimationFrame(tick); } }).observe(band);
  });
}

// ---------- the cursor ring (mouse and trackpad only) ----------
// A ring follows the pointer with a little lag and opens up over anything you can press or
// drag. The real cursor stays, so nothing is harder to aim.
function cursorRing() {
  if (!matchMedia('(pointer: fine)').matches) return;
  const ring = document.createElement('div');
  ring.className = 'cursor';
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(ring);
  let x = -100, y = -100, tx = -100, ty = -100, raf = 0;
  const live = 'a, button, input, label, [role="tab"], [role="radio"], svg[tabindex], .shot';
  const tick = () => {
    x += (tx - x) * 0.2; y += (ty - y) * 0.2;
    ring.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(tick) : 0;
  };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    tx = e.clientX; ty = e.clientY;
    ring.classList.add('on');
    ring.classList.toggle('over', !!e.target.closest?.(live));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
  document.addEventListener('pointerleave', () => ring.classList.remove('on'));
  addEventListener('pointerdown', () => ring.classList.add('press'));
  addEventListener('pointerup', () => ring.classList.remove('press'));
}

// ---------- reveals on scroll ----------
function reveals() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.05 });
  const mark = (sel, cls) => document.querySelectorAll(sel).forEach((el, i) => { el.classList.add('rv', cls); io.observe(el); });
  document.querySelectorAll('.act h3, .info h3, .cta h2').forEach((el) => { split(el); el.classList.add('rv', 'rv-words'); io.observe(el); });
  mark('.cta p, .cta .actions', 'rv-up');
  io.observe(document.querySelector('.sum'));
  mark('.act', 'rv-line');
}

async function run() {
  window.__motionReady = true;
  await document.fonts.ready;
  split(document.querySelector('.hero h1'), 520);
  document.querySelectorAll('.nav .btn, .hero .btn, .cta .btn').forEach(roll);
  reveals();
  root.classList.add('split');
  // the logo is baked while the loader (or the first frames) cover it; if that fails or runs
  // long, the live filter simply stays
  await Promise.race([bakeMark().catch(() => {}), wait(1500)]);
  if (root.classList.contains('intro')) await loader();
  await frame();
  root.classList.add('go');
  scrollLinks();
  momentum();
  pins();
  pager();
  speed();
  marquee();
  cursorRing();
  await wait(1700);   // the hero has settled
  root.classList.add('settled');
}

window.omcIntro = root.classList.contains('motion') ? run() : Promise.resolve();
