// The page's motion, after lusion.co: a loader that counts while the page really loads and
// lifts away like a curtain; the hero opening out of a smaller window; headings rising line by
// line from behind a mask; cards opening from the bottom; the hero photo drifting under the
// page and the closing photo growing to full size as it arrives; button labels rolling.
//
// Everything is visible by default. The page's head script adds `motion` to <html> (not with
// reduced motion), and only then does the CSS hold elements back for their entrance. If this
// module never runs, the head script takes `motion` away again after a few seconds.
import { odometer } from './demos.js?v=7';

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
// filter whenever the logo moves, which made the first screen stutter while scrolling, and the
// loader's zoom blows the logo up far past any picture of it. So the filter is rebuilt from
// parts that need no live filter: the soft shadow and the soft sheen are drawn through the
// filter once, into images, and the hard parts are vector: the white letters, and the dark rim
// inside their lower right edges (the filter's 8-unit inner ring, moved 4, 6) as a stroke
// clipped to them. Each letter becomes a group, `.letter`, that the loader's zoom copies.
async function bakeMark() {
  const svg = document.querySelector('.hero .mark-white');
  const g = svg?.querySelector('g[filter]'), filter = svg?.querySelector('filter');
  if (!g || !filter) return;
  const vb = svg.viewBox.baseVal, pad = 120;   // room around each letter for its soft shadow
  const px = 2 * svg.getBoundingClientRect().width / vb.width;   // image pixels per logo unit
  const paths = [...g.querySelectorAll('path')];
  // each letter is drawn only over its own box: a third of the area, a third of the work
  const boxes = paths.map((p) => { const b = p.getBBox(); return [b.x - pad, b.y - pad, b.width + 2 * pad, b.height + 2 * pad]; });
  const bake = (f, scale) => Promise.all(paths.map(async (p, i) => {
    const box = boxes[i], W = Math.ceil(box[2] * scale), H = Math.ceil(box[3] * scale);
    const src = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${box.join(' ')}">`
      + `<defs>${f.outerHTML}</defs><g filter="url(#${f.id})" fill="#fff"><path d="${p.getAttribute('d')}"/></g></svg>`;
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
  // the filter with only one of its layers kept
  const only = (part) => {
    const f = filter.cloneNode(true);
    f.id = `${filter.id}-${part}`;
    f.querySelectorAll(`feMergeNode:not([in="${part}"])`).forEach((n) => n.remove());
    return f;
  };
  const [shadows, shines] = await Promise.all([bake(only('shadow'), px / 2), bake(only('shine'), px)]);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, ...kids) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    e.append(...kids);
    return e;
  };
  const image = (href, i) => el('image', { href, x: boxes[i][0], y: boxes[i][1], width: boxes[i][2], height: boxes[i][3], preserveAspectRatio: 'none' });
  const defs = svg.querySelector('defs');
  g.replaceWith(...paths.map((p, i) => {
    const d = p.getAttribute('d'), clip = `${filter.id}-clip-${i}`;
    defs.append(el('clipPath', { id: clip }, el('path', { d })));
    return el('g', { class: `letter l${i + 1}` },
      image(shadows[i], i),
      el('path', { d, fill: '#fff' }),
      el('g', { 'clip-path': `url(#${clip})` },
        // the ring is cut to the letter before it moves, as in the filter
        el('g', { transform: 'translate(4 6)' }, el('g', { 'clip-path': `url(#${clip})` },
          el('path', { d, fill: 'none', stroke: '#4a6a92', 'stroke-opacity': 0.28, 'stroke-width': 16, 'stroke-linejoin': 'round' }))),
        image(shines[i], i)));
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
  root.classList.add('landing');   // under the loader: the hero's photo and logo wait for the zoom (zoomOut)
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
  await zoomOut(box);   // the rest of the first screen comes in as the logo settles
}

// ---------- the loader's dark, zoomed out onto the hero logo ----------
// The dark of the loader is the OMC itself, so close that only the middle of the M fills the
// screen. It zooms out (the scale on a log curve, so every moment feels the same
// speed), turns from the loader's colour to white (if the loader is not white already), and lands exactly on the hero's white OMC, which then takes
// its place. It is drawn by changing the viewBox, so the letters stay sharp at every size.
function zoomOut(box) {
  const mark = document.querySelector('.hero .mark-white'), src = document.querySelector('.nav .mark');
  if (!mark || !src) { root.classList.replace('landing', 'landed'); box.remove(); return Promise.resolve(); }
  // A copy of the hero's own letters (bakeMark rebuilt them from vector outlines and two soft
  // images, so they stay sharp blown up this far), so the landing changes nothing: the copy
  // and the logo it lands on are the same drawing. Their clip paths stay in the hero's <defs>.
  // If they were not rebuilt in time: the flat letters alone.
  const lit = [...mark.querySelectorAll('.letter')];
  const baked = lit.length > 0;
  const svg = src.cloneNode(true);
  if (baked) svg.replaceChildren(...lit.map((l) => { const c = l.cloneNode(true); c.removeAttribute('class'); return c; }));
  svg.setAttribute('class', 'loader-logo');
  svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  box.prepend(svg);
  const W = innerWidth, H = innerHeight;
  // where the hero's logo sits on screen, and its scale (screen pixels per logo unit)
  const vb = mark.viewBox.baseVal, r = mark.getBoundingClientRect();
  const z1 = r.width / vb.width;
  // the centre of the logo: the black V in the middle of the M (its vertices are at y 1256 and
  // 1333), and a scale at which a 60 × 50 box around it (all black) covers the screen
  const P = { x: 1312, y: 1292 };
  const z0 = Math.max(W / 60, H / 50, z1 * 2);
  const end = { x: r.left + (P.x - vb.x) * z1, y: r.top + (P.y - vb.y) * z1 };   // P on screen once landed
  const ink = getComputedStyle(box).backgroundColor.match(/\d+/g).map(Number);
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  const view = (t) => {   // the part of the logo on screen at time t (0..1): x, y, and logo units per pixel
    const e = ease(t);
    const z = Math.exp(Math.log(z0) + (Math.log(z1) - Math.log(z0)) * e);
    const sx = W / 2 + (end.x - W / 2) * e, sy = H / 2 + (end.y - H / 2) * e;   // where P is on screen
    return [P.x - sx / z, P.y - sy / z, 1 / z];
  };
  const draw = (t) => {
    const [x, y, u] = view(t);
    svg.setAttribute('viewBox', `${x} ${y} ${W * u} ${H * u}`);
    const c = clamp((t - 0.45) / 0.5, 0, 1);   // ink to white over the second half
    svg.style.fill = `rgb(${ink.slice(0, 3).map((v) => Math.round(v + (255 - v) * c)).join(' ')})`;
  };
  draw(0);
  box.classList.add('zooming');
  const DUR = 1500, t0 = performance.now();
  // The rest of the first screen comes in so that it is already moving when the zoom uncovers
  // it: find when the heading comes out from behind the letters (it depends on the screen), and
  // start so that its words begin dropping (half a second after the start, see split) a quarter
  // of a second before that. If that is sooner than half a second in, the start is now and the
  // words' own delay is shortened to match.
  const h1 = document.querySelector('.hero h1')?.getBoundingClientRect(), outlines = [...src.querySelectorAll('path')];
  let uncovered = 0.4;
  if (h1) for (let t = 0; t <= 1; t += 0.02) {
    const [x, y, u] = view(t);
    let hit = 0, n = 0;
    for (let fx = 0.05; fx < 1; fx += 0.1) for (let fy = 0.1; fy < 1; fy += 0.2) {
      const p = new DOMPoint(x + (h1.left + h1.width * fx) * u, y + (h1.top + h1.height * fy) * u);
      n++;
      if (outlines.some((o) => o.isPointInFill(p))) hit++;
    }
    if (hit / n < 0.5) { uncovered = t; break; }
  }
  const lead = uncovered * DUR - 250;   // ms into the zoom at which the heading's words begin
  const START = Math.max(0, (lead - 520) / DUR);
  if (lead < 520) {
    const shift = Math.max(0, lead) - 520;
    for (const w of document.querySelectorAll('.hero h1 .wi')) w.style.transitionDelay = `${parseFloat(w.style.transitionDelay) + shift}ms`;
    root.style.setProperty('--intro-shift', `${shift}ms`);   // and what follows it in (the CSS delays add this)
  }
  let landed;
  const done = new Promise((r) => { landed = r; });   // resolved at START
  const step = (now) => {
    const t = Math.min(1, (now - t0) / DUR);
    draw(t);
    if (t >= START) landed();
    if (t < 1) { requestAnimationFrame(step); return; }
    // landed: the hero's own logo appears under the copy; the lit copy looks the same and simply
    // goes, the flat one fades away
    root.classList.replace('landing', 'landed');
    if (baked) { box.remove(); return; }
    svg.style.transition = 'opacity 0.3s ease';
    svg.style.opacity = '0';
    setTimeout(() => box.remove(), 320);
  };
  requestAnimationFrame(step);
  return done;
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
function speed() {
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
  root.style.removeProperty('--intro-shift');   // the intro's timing must not hold back later transitions
}

window.omcIntro = root.classList.contains('motion') ? run() : Promise.resolve();
