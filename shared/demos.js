// The working pieces of the page: one for each thing the club does, plus the grade check.
// Each builds its own markup into the element it is given.
const NS = 'http://www.w3.org/2000/svg';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const k in attrs) {
    if (k === 'class') n.className = attrs[k];
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
    else n.setAttribute(k, attrs[k]);
  }
  n.append(...kids);
  return n;
}
export function s(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
}
// a Lucide icon (ISC, see icons/LICENSE.txt), drawn inline so it takes the text colour
const ICONS = { 'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>' };
export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}
// Replays a one-off CSS animation: drop the class, let the browser notice, add it back.
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

// A step a drag has snapped to (a grid point, a tenth along the curve). shared/sound.js listens
// for it and clicks, like a slider's detent; the demos only say that it happened.
const snapped = (el) => el.dispatchEvent(new Event('snap', { bubbles: true }));

// a slider row; `label` may be text or a node (a formula), `name` is what screen readers hear
export function range(label, min, max, value, step = 1, name = label) {
  const input = h('input', { type: 'range', min, max, value, step, 'aria-label': name });
  const out = h('output', {});
  return { input, out, row: h('label', { class: 'ctl' }, h('span', { class: 'cap' }, label), input, out) };
}

// Math is always set as LaTeX, rendered by KaTeX (loaded by the page). If KaTeX could not load,
// the LaTeX source shows as plain text instead.
//
// Typesetting every formula at once on load blocked the page for most of a second (and made
// the glass's capture of the page slower too). So while the page starts, formulas wait in a
// queue and are set in small slices when the browser is idle, the ones nearest the screen
// first; window.omcMath resolves once the queue is empty. After that, and for anything the
// visitor changes, formulas are set at once.
const pending = new Map();   // element → latest LaTeX
let booting = true;
const render = (el, src) => {
  if (window.katex) window.katex.render(src, el, { throwOnError: false });
  else el.textContent = src;
};
export function setTex(el, src) {
  if (!booting) return render(el, src);
  if (!pending.has(el)) el.textContent = src;   // the plain source holds the place until it is set
  pending.set(el, src);
}
// KaTeX itself (its stylesheet and script, from the CDN) is fetched only once the page has
// loaded: no formula is on the first screen, and in the head its stylesheet held up the first
// paint. Until it arrives, formulas wait in the queue (or show their source, if it never does).
const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
const loadKatex = () => new Promise((ok) => {
  const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: KATEX + 'katex.min.css', crossOrigin: 'anonymous' });
  const js = Object.assign(document.createElement('script'), { src: KATEX + 'katex.min.js', crossOrigin: 'anonymous' });
  js.onload = () => ok(true);
  js.onerror = () => ok(false);
  document.head.append(css, js);
});
const afterLoad = () => new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true })));
window.omcMath = new Promise((done) => {
  const idle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 12 }), 30));
  const slice = (deadline) => {
    // nearest the viewport first
    const order = [...pending.keys()].sort((a, b) => Math.abs(a.getBoundingClientRect().top) - Math.abs(b.getBoundingClientRect().top));
    for (const el of order) {
      if (deadline.timeRemaining() < 4) break;
      render(el, pending.get(el));
      pending.delete(el);
    }
    if (pending.size) idle(slice, { timeout: 300 });
    else { booting = false; done(); }
  };
  afterLoad().then(loadKatex).then(() => idle(slice, { timeout: 300 }));
});
export const tex = (src, cls = 'tex') => { const n = h('span', { class: cls }); setTex(n, src); return n; };
// text with inline math between $…$
export const rich = (str) => str.split(/\$(.+?)\$/).map((part, i) => (i % 2 ? tex(part) : part));
// a number in LaTeX with a decimal comma
const tn = (v, d = 2) => v.toFixed(d).replace('.', '{,}');
// LaTeX inside an SVG figure: a foreignObject centred on (x, y)
export function svgTex(parent, cls = '') {
  const fo = s('foreignObject', { width: 160, height: 28, class: ('fo ' + cls).trim() }, parent);
  const div = document.createElement('div');
  fo.append(div);
  return {
    fo, set: (src) => setTex(div, src),
    at: (x, y) => { fo.setAttribute('x', x - 80); fo.setAttribute('y', y - 14); },
  };
}

// a plain SVG text label, centred on (x, y)
export const svgText = (parent, x, y, text, cls = 'lbl') => { const t = s('text', { x, y, class: cls }, parent); t.textContent = text; return t; };

// ---------- who can join: pick your grade ----------
export function gradeCheck(el) {
  const options = [['9', '9. sınıf'], ['10', '10. sınıf'], ['11', '11. sınıf'], ['12', '12. sınıf'], ['x', 'başka okul']];
  const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' }, 'sınıfınızı seçin.');
  const group = h('div', { class: 'grades', role: 'radiogroup', 'aria-label': 'sınıfın' });
  const buttons = options.map(([v, label], i) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': 'false', tabindex: i ? '-1' : '0', 'data-v': v, 'aria-label': label,
    onclick: () => pick(i),
  }, v === 'x' ? 'başka okul' : v));
  group.append(...buttons);
  group.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = Math.max(0, buttons.findIndex((b) => b.tabIndex === 0));
    pick((i + d + buttons.length) % buttons.length, true);
  });
  function pick(i, focus) {
    buttons.forEach((b, j) => { b.setAttribute('aria-checked', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
    if (focus) buttons[i].focus();
    const v = options[i][0];
    verdict.className = 'verdict';
    replay(verdict, 'swap');   // the new answer eases in, so a second pick reads as a change
    if (v === 'x') verdict.textContent = 'kulüp sadece orhangazi fen lisesi öğrencileri için.';
    else if (v === '12') verdict.textContent = 'kulübe sadece 9., 10. ve 11. sınıf öğrencileri katılabilir.';
    else {
      verdict.classList.add('yes');
      verdict.replaceChildren('katılabilirsiniz. ', h('a', { href: '#katil', 'data-join': '' }, 'başvur'));
      el.dispatchEvent(new CustomEvent('join-link', { bubbles: true }));
    }
  }
  el.append(group, verdict);
}

// ---------- learning by discussion: a conversation plays out ----------
export function discussion(el) {
  const lines = [
    ['a', 'sence $\\dfrac{1}{0}$ kaça eşittir?'],
    ['b', 'bir sayıyı daha küçük bir sayıya böldüğümüzde büyük bir sonuç elde ederiz, bu yüzden sonsuz.'],
    ['b', '$\\dfrac{1}{0{,}1} = 10, \\quad \\dfrac{1}{0{,}01} = 100$'],
    ['a', 'ama peki negatif sayılardan bölerek 0’a yaklaşsaydık?'],
    ['a', '$\\dfrac{1}{-0{,}1} = -10, \\quad \\dfrac{1}{-0{,}01} = -100$'],
    ['b', { photo: oneOverX, text: 'elimizde iki farklı sonuç olduğuna göre $\\dfrac{1}{0}$ tanımsızdır.' }],
  ];
  const list = h('ol', { class: 'chat', 'aria-label': 'örnek tartışma' });
  const msgs = lines.map(([who, t]) => h('li', { class: 'msg ' + who + (t.photo ? ' photo' : '') },
    h('span', { class: 'who' }, who === 'a' ? 'öğrenci 1' : 'öğrenci 2'),
    // a photo goes out with its caption in the same message, as in a messaging app
    ...(t.photo ? [h('button', { type: 'button', class: 'shot', 'aria-label': 'fotoğrafı büyüt', onclick: () => viewPhoto(t.photo) }, t.photo()), h('span', { class: 't' }, ...rich(t.text))]
      : [h('span', { class: 't' }, ...rich(t))])));
  list.append(...msgs);
  const again = h('button', { type: 'button', class: 'btn btn-light btn-sm', onclick: () => play(true) }, icon('rotate-ccw'), h('span', {}, 'baştan oynat'));
  el.append(h('p', { class: 'cap' }, 'örnek tartışma'), list, h('div', { class: 'ctl end' }, again));

  let timers = [];
  // `replay`: the visitor asked for it, so each message lands with a sound (shared/sound.js
  // listens for `chat-message`); the first, automatic play stays silent
  function play(replay) {
    timers.forEach(clearTimeout); timers = [];
    if (reduce) { msgs.forEach((m) => m.className = m.className.replace(/ (typing|shown)/g, '') + ' shown'); return; }
    msgs.forEach((m) => m.classList.remove('typing', 'shown'));
    let t = 200;
    msgs.forEach((m) => {
      timers.push(setTimeout(() => m.classList.add('typing'), t));
      const said = lines[msgs.indexOf(m)][1];
      t += 700 + (said.photo ? 40 + said.text.length : said.length) * 12;
      timers.push(setTimeout(() => {
        m.classList.remove('typing'); m.classList.add('shown');
        if (replay) m.dispatchEvent(new Event('chat-message', { bubbles: true }));
      }, t));
      t += 350;
    });
  }
  new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); play(); } }, { threshold: 0.4 }).observe(el);
}

// A photo from the chat, opened full size: a native <dialog>, so Esc, focus and the backdrop
// come with it. Tapping outside the picture or the × closes it.
let viewer;
function viewPhoto(draw) {
  if (!viewer) {
    viewer = h('dialog', { class: 'viewer', 'aria-label': 'fotoğraf' });
    viewer.addEventListener('click', (e) => { if (e.target === viewer) closeViewer(); });
    viewer.addEventListener('cancel', (e) => { e.preventDefault(); closeViewer(); });   // Esc leaves the same way
    document.body.append(viewer);
  }
  viewer.replaceChildren(
    h('button', { type: 'button', class: 'viewer-x', 'aria-label': 'kapat', onclick: closeViewer }, '×'),
    h('div', { class: 'viewer-pic' }, draw()),
  );
  viewer.classList.remove('closing');
  viewer.showModal();
}
// it leaves a little faster than it came, then really closes
function closeViewer() {
  if (!viewer.open || viewer.classList.contains('closing')) return;
  if (reduce) return viewer.close();
  viewer.classList.add('closing');
  // `done` unhooks itself, so a late animationend cannot close the next opening
  const done = () => { clearTimeout(timer); viewer.removeEventListener('animationend', done); viewer.classList.remove('closing'); viewer.close(); };
  const timer = setTimeout(done, 400);   // if the animation never reports its end, still close
  viewer.addEventListener('animationend', done, { once: true });
}

// The graph student 2 sends in the chat: y = 1/x, rising to +∞ on the right of 0 and
// falling to −∞ on the left.
function oneOverX() {
  const W = 260, H = 170, X0 = -1.2, X1 = 1.2, Y = 10;
  const sx = (x) => 14 + (x - X0) / (X1 - X0) * (W - 28), sy = (y) => H - 10 - (y + Y) / (2 * Y) * (H - 20);
  const svg = s('svg', { class: 'fig', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'y = 1/x grafiği: sağdan 0’a yaklaşırken +∞’a, soldan yaklaşırken −∞’a gidiyor' });
  const axes = s('g', { class: 'axes' }, svg);
  s('line', { x1: sx(X0), y1: sy(0), x2: sx(X1), y2: sy(0) }, axes);
  s('line', { class: 'asym', x1: sx(0), y1: sy(-Y), x2: sx(0), y2: sy(Y) }, axes);
  const branch = (from, to) => {
    let d = '';
    for (let i = 0; i <= 120; i++) { const x = from + (to - from) * i / 120; d += (i ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(1 / x).toFixed(1); }
    return d;
  };
  s('path', { class: 'curve', d: branch(1 / Y, X1) }, svg);
  s('path', { class: 'curve', d: branch(X0, -1 / Y) }, svg);
  const label = (src, x, y, cls) => { const t = svgTex(svg, cls); t.set(src); t.at(x, y); };
  label('+\\infty', sx(0) + 24, sy(Y) + 8, 'axis');
  label('-\\infty', sx(0) - 24, sy(-Y) - 8, 'axis');
  label('y = \\dfrac{1}{x}', sx(0.75), sy(4.2));
  return svg;
}

// ---------- mathematical thinking: 1 + 2 + … + n, seen as half a rectangle ----------
export function staircase(el) {
  const svg = s('svg', { class: 'fig', viewBox: '0 0 240 250', role: 'img' });
  const g = s('g', {}, svg);
  const n = range(tex('n'), 2, 10, 5, 1, 'n');
  const toggle = h('button', { type: 'button', class: 'btn btn-light btn-sm', 'aria-pressed': 'false' }, 'ikinci kopyayı ekle');
  const sum = h('p', { class: 'readout big' });
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-pressed', String(toggle.getAttribute('aria-pressed') !== 'true'));
    toggle.textContent = toggle.getAttribute('aria-pressed') === 'true' ? 'kopyayı kaldır' : 'ikinci kopyayı ekle';
    draw();
  });
  n.input.addEventListener('input', draw);
  el.append(h('p', { class: 'cap' }, ...rich('$1 + 2 + \\dots + n$ toplamı')), svg, sum, n.row, h('div', { class: 'ctl end' }, toggle));

  function draw() {
    const k = +n.input.value, copy = toggle.getAttribute('aria-pressed') === 'true';
    n.out.textContent = k;
    const c = Math.min(220 / k, 230 / (k + 1)), x0 = (240 - c * k) / 2, y0 = 240 - c * (k + 1);
    g.replaceChildren();
    for (let j = 1; j <= k; j++) {
      for (let r = 0; r < k + 1; r++) {
        const mine = r < j, x = x0 + (j - 1) * c, y = y0 + (k - r) * c;
        if (mine) s('rect', { class: 'cell', x: x + 1, y: y + 1, width: c - 2, height: c - 2, rx: 3 }, g);
        else if (copy) s('rect', { class: 'cell copy', x: x + 1, y: y + 1, width: c - 2, height: c - 2, rx: 3 }, g);
      }
    }
    const total = k * (k + 1) / 2;
    svg.setAttribute('aria-label', `1'den ${k}'e kadar ${total} kare` + (copy ? `; iki kopya ${k}×${k + 1} dikdörtgen yapar` : ''));
    setTex(sum, `1 + 2 + \\dots + ${k} = ` + (copy ? `\\dfrac{${k} \\cdot ${k + 1}}{2} = ` : '') + `\\mathbf{${total}}`);
  }
  draw();
}

// ---------- mathematical thinking: ½ + ¼ + ⅛ + … = 1: halve what is left of a square, again and again
export function halving(el) {
  const S = 220, o = 10;
  const svg = s('svg', { class: 'fig', viewBox: '0 0 240 240', role: 'img' });
  const g = s('g', {}, svg);
  const n = range('terim', 1, 10, 3, 1, 'terim sayısı');
  const sum = h('p', { class: 'readout big' });
  n.input.addEventListener('input', draw);
  let shown = 0;   // pieces painted last time: only a new piece grows in, a removed one just goes
  el.append(h('p', { class: 'cap' }, 'her adımda kalan parçanın yarısını boyuyoruz'), svg, sum, n.row,
    h('p', { class: 'cap note' }, 'boyanmayan parça her adımda yarıya iner, ama hiç bitmez. toplam 1’e yaklaşır.'));

  function draw() {
    const k = +n.input.value;
    n.out.textContent = k;
    g.replaceChildren();
    let x = 0, y = 0, w = 1, hh = 1;
    for (let i = 0; i < k; i++) {
      let p;
      if (i % 2 === 0) { p = { x, y, w: w / 2, h: hh }; x += w / 2; w /= 2; }
      else { p = { x, y, w, h: hh / 2 }; y += hh / 2; hh /= 2; }
      // the newest piece is painted into the half of what remained: it grows from the cut edge
      const grow = i === k - 1 && k > shown && shown > 0 && !reduce ? ' grow ' + (i % 2 ? 'down' : 'across') : '';
      s('rect', { class: 'cell' + (i % 2 ? ' alt' : '') + grow, x: o + p.x * S + 1, y: o + p.y * S + 1, width: p.w * S - 2, height: p.h * S - 2, rx: 3 }, g);
      if (p.w * S >= 30 && p.h * S >= 24) {
        const t = svgTex(g, 'mid' + (i % 2 ? '' : ' on-dark'));
        t.set(`\\dfrac{1}{${2 ** (i + 1)}}`); t.at(o + (p.x + p.w / 2) * S, o + (p.y + p.h / 2) * S);
      }
    }
    s('rect', { class: 'gap', x: o + x * S + 1, y: o + y * S + 1, width: w * S - 2, height: hh * S - 2, rx: 3 }, g);
    if (w * S >= 40 && hh * S >= 24) svgText(g, o + (x + w / 2) * S, o + (y + hh / 2) * S, 'kalan', 'lbl soft');
    const terms = k <= 4 ? Array.from({ length: k }, (_, i) => `\\tfrac{1}{${2 ** (i + 1)}}`).join(' + ')
      : `\\tfrac{1}{2} + \\tfrac{1}{4} + \\dots + \\tfrac{1}{${2 ** k}}`;
    shown = k;
    svg.setAttribute('aria-label', `${k} parça boyandı, kalan 1/${2 ** k}`);
    setTex(sum, `${terms} = 1 - \\tfrac{1}{${2 ** k}}`);
  }
  draw();
}

// ---------- formulas and where they come from: x = v₀t + ½gt² as the area under v–t ----------
export function freeFall(el) {
  const G = 10, T = 5, V = 20 + G * T;   // g taken as 10 m/s²; axes fit the largest v₀ and t
  const L = 36, R = 290, B = 196, TOP = 14;
  const sx = (t) => L + t / T * (R - L), sy = (v) => B - v / V * (B - TOP);
  const svg = s('svg', { class: 'fig', viewBox: '0 0 300 224', role: 'img' });
  const axes = s('g', { class: 'axes' }, svg);
  s('line', { x1: L, y1: B, x2: R, y2: B }, axes);
  s('line', { x1: L, y1: B, x2: L, y2: TOP }, axes);
  for (let t = 0; t <= T; t++) { const x = s('text', { x: sx(t), y: B + 14 }, axes); x.textContent = t; }
  for (let v = 0; v <= V; v += 20) { const y = s('text', { x: L - 6, y: sy(v), class: 'v' }, axes); y.textContent = v; }
  const tAxis = svgTex(axes, 'axis'), vAxis = svgTex(axes, 'axis');
  tAxis.set('t\\,(\\text{s})'); tAxis.at(R - 14, B + 28);
  vAxis.set('v\\,(\\text{m/s})'); vAxis.at(L + 18, TOP - 6);
  const rect = s('rect', { class: 'area-v0' }, svg), tri = s('polygon', { class: 'area-g' }, svg);
  const vline = s('line', { class: 'vline' }, svg), now = s('line', { class: 'now' }, svg);
  const lr = svgTex(svg, 'on-dark'), lt = svgTex(svg);
  const v0 = range(tex('v_0'), 0, 20, 10, 1, 'ilk hız v₀ (m/s)'), t = range(tex('t'), 1, 5, 3, 1, 'süre t (s)');
  const eq = h('p', { class: 'readout big' });
  [v0, t].forEach((r) => r.input.addEventListener('input', draw));
  el.append(h('p', { class: 'cap' }, ...rich('hız–zaman grafiğinin altındaki alan, gidilen yoldur ($g \\approx 10\\,\\text{m/s}^2$)')), svg, eq, v0.row, t.row);

  function draw() {
    const a = +v0.input.value, tt = +t.input.value, rectA = a * tt, triA = G * tt * tt / 2;
    setTex(v0.out, `${a}\\,\\text{m/s}`); setTex(t.out, `${tt}\\,\\text{s}`);
    rect.setAttribute('x', sx(0)); rect.setAttribute('y', sy(a));
    rect.setAttribute('width', sx(tt) - sx(0)); rect.setAttribute('height', sy(0) - sy(a));
    tri.setAttribute('points', `${sx(0)},${sy(a)} ${sx(tt)},${sy(a)} ${sx(tt)},${sy(a + G * tt)}`);
    vline.setAttribute('x1', sx(0)); vline.setAttribute('y1', sy(a)); vline.setAttribute('x2', sx(T)); vline.setAttribute('y2', sy(a + G * T));
    now.setAttribute('x1', sx(tt)); now.setAttribute('y1', sy(0)); now.setAttribute('x2', sx(tt)); now.setAttribute('y2', sy(a + G * tt));
    lr.set(`v_0t = ${rectA}`); lr.at((sx(0) + sx(tt)) / 2, (sy(0) + sy(a)) / 2);
    lr.fo.style.display = sy(0) - sy(a) < 16 ? 'none' : '';
    lt.set(`\\tfrac{1}{2}gt^2 = ${triA}`); lt.at(sx(0) + (sx(tt) - sx(0)) * 0.62, sy(a + G * tt * 0.4) + 4);
    svg.setAttribute('aria-label', `v₀ = ${a} m/s, t = ${tt} s: dikdörtgen ${rectA}, üçgen ${triA}, toplam yol ${rectA + triA} metre`);
    setTex(eq, `x = ${rectA} + ${triA} = \\mathbf{${rectA + triA}\\,\\text{m}}`);
  }
  draw();
}

// Rolling digits: each digit is a strip of 0–9 twice, shown through a one-digit window.
// Counting down, the strip slides down to the next digit; counting up (set(text, true)) it
// slides up. A digit that wraps (0 → 9 down, 9 → 0 up) rolls on into the strip's second copy,
// then quietly snaps back to the first, so it always keeps rolling the same way.
export function odometer() {
  const el = h('span', { class: 'odo', 'aria-hidden': 'true' });
  let digits = [];
  const move = (d, pos, animate) => {
    d.pos = pos;
    d.strip.style.transition = animate ? '' : 'none';
    d.strip.style.transform = `translateY(${-pos}em)`;
  };
  const set = (text, up = false) => {
    if (digits.length !== text.length) {
      digits = [...text].map(() => {
        const d = { v: null, pos: 0 };
        d.strip = h('span', { class: 'strip' }, ...Array.from({ length: 20 }, (_, i) => h('span', {}, String(i % 10))));
        d.strip.addEventListener('transitionend', () => { if (d.pos >= 10) move(d, d.pos - 10, false); });
        d.box = h('span', { class: 'digit' }, d.strip);
        return d;
      });
      el.replaceChildren(...digits.map((d) => d.box));
    }
    [...text].forEach((ch, i) => {
      const d = digits[i], v = +ch;
      if (v === d.v) return;
      if (d.v === null || reduce) move(d, v, false);
      else if (up) move(d, v < d.v ? v + 10 : v, true);
      else {
        if (v > d.v) { move(d, d.v + 10, false); d.strip.getBoundingClientRect(); }
        move(d, v, true);
      }
      d.v = v;
    });
  };
  return { el, set };
}

// ---------- special days: how long until the next one ----------
export function mathDays(el) {
  const days = [
    { m: 3, d: 14, name: 'pi günü ve uluslararası matematik günü', why: '\\pi \\approx 3{,}14' },
    { m: 7, d: 22, name: 'pi yaklaşım günü', why: '\\tfrac{22}{7} \\approx 3{,}14' },
  ];
  const months = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const next = days.map((x) => {
    let at = new Date(today.getFullYear(), x.m - 1, x.d);
    if (at < today) at = new Date(today.getFullYear() + 1, x.m - 1, x.d);
    return { ...x, at, left: Math.round((at - today) / 864e5) };   // `at` is the day's first moment, local time
  }).sort((p, q) => p.left - q.left);
  const [first, ...rest] = next;
  const date = (x) => `${x.d} ${months[x.m - 1]}`;
  // days, hours, minutes, seconds, each smaller than the last; ticks every second
  const units = [['gün', 864e5], ['saat', 36e5], ['dakika', 6e4], ['saniye', 1e3]];
  const cells = units.map(([label]) => {
    const n = odometer();
    return { n, box: h('div', { class: 'unit' }, h('b', {}, n.el), h('span', {}, label)) };
  });
  const count = h('div', { class: 'count', role: 'timer', 'aria-label': first.left ? `${date(first)} tarihine ${first.left} gün kaldı` : 'bugün' }, ...cells.map((c) => c.box));
  el.append(
    h('p', { class: 'cap' }, 'sıradaki özel gün'),
    count,
    h('p', { class: 'day-name' }, first.name),
    h('p', { class: 'cap' }, `${date(first)} · `, tex(first.why)),
    h('ul', { class: 'day-list' }, ...rest.map((x) => h('li', {}, h('span', {}, x.name), h('span', { class: 'cap' }, `${date(x)} · ${x.left} gün`)))),
  );
  const tick = () => {
    let ms = first.at - Date.now();
    if (ms <= 0) { count.replaceChildren(h('div', { class: 'unit' }, h('b', {}, 'bugün'))); return; }
    cells.forEach((c, i) => {
      const v = Math.floor(ms / units[i][1]);
      ms -= v * units[i][1];
      c.n.set(i ? String(v).padStart(2, '0') : String(v));
    });
    setTimeout(tick, 1000 - (Date.now() % 1000));
  };
  tick();
}

// ---------- olympiad topics: the pigeonhole principle, with your own numbers ----------
export function pigeonhole(el) {
  const start = [7, 12, 25, 3, 18];
  const inputs = start.map((v, i) => h('input', { type: 'number', inputmode: 'numeric', step: '1', value: v, 'aria-label': `${i + 1}. sayı` }));
  const holes = [0, 1, 2, 3].map((k) => h('div', { class: 'hole' }, h('span', { class: 'cap' }, `kalan ${k}`), h('div', { class: 'chips' })));
  const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' });
  const shuffle = h('button', { type: 'button', class: 'btn btn-light btn-sm', onclick: () => {
    inputs.forEach((i) => i.value = Math.floor(Math.random() * 99) + 1); draw();
  } }, 'rastgele sayılar');
  inputs.forEach((i) => i.addEventListener('input', draw));
  el.append(
    h('p', { class: 'problem' }, 'herhangi 5 tam sayı arasında, farkı 4’e bölünen iki sayı her zaman bulunur mu?'),
    h('div', { class: 'nums' }, ...inputs),
    h('div', { class: 'holes' }, ...holes),
    verdict,
    h('div', { class: 'ctl end' }, shuffle),
  );
  function draw() {
    const nums = inputs.map((i) => i.value.trim() === '' ? null : Math.trunc(+i.value)).filter((v) => v !== null && Number.isFinite(v));
    const by = [[], [], [], []];
    nums.forEach((v) => by[((v % 4) + 4) % 4].push(v));
    holes.forEach((hole, k) => {
      hole.classList.toggle('hit', by[k].length > 1);
      hole.querySelector('.chips').replaceChildren(...by[k].map((v) => h('span', { class: 'chip' }, String(v))));
    });
    const hit = by.find((x) => x.length > 1);
    if (nums.length < 5) verdict.textContent = 'beş sayı girin.';
    else if (hit) {
      const [p, q] = [Math.max(hit[0], hit[1]), Math.min(hit[0], hit[1])];
      verdict.replaceChildren(tex(`${p} - ${q} = ${p - q} = 4 \\cdot ${(p - q) / 4}`), `, 4’e bölünür. 4 kalan ve 5 sayı olduğu için en az iki sayı aynı kutuya düşer (güvercin yuvası ilkesi).`);
    }
  }
  draw();
}

// ---------- formulas and their proofs: a parabola's peak, found without a derivative ----------
// The largest rectangle with perimeter 20: A = x(10 − x). Two widths x and 10 − x give the same
// area (the same rectangle, turned), so the parabola is symmetric and its top sits halfway, x = 5.
export function parabolaPeak(el) {
  const L = 26, R = 190, B = 196, T = 16, Amax = 26;
  const sx = (x) => L + x / 10 * (R - L), sy = (a) => B - a / Amax * (B - T);
  const svg = s('svg', { class: 'fig', viewBox: '0 0 320 220', role: 'img' });
  const axes = s('g', { class: 'axes' }, svg);
  s('line', { x1: L, y1: B, x2: R + 4, y2: B }, axes);
  s('line', { x1: L, y1: B, x2: L, y2: T - 4 }, axes);
  for (const x of [0, 5, 10]) { const t = s('text', { x: sx(x), y: B + 14 }, axes); t.textContent = x; }
  for (const a of [0, 25]) { const t = s('text', { x: L - 6, y: sy(a), class: 'v' }, axes); t.textContent = a; }
  let d = '';
  for (let i = 0; i <= 100; i++) { const x = i / 10; d += (i ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(x * (10 - x)).toFixed(1); }
  s('line', { class: 'sym', x1: sx(5), y1: B, x2: sx(5), y2: T - 2 }, svg);
  s('path', { class: 'curve', d }, svg);
  const level = s('line', { class: 'level' }, svg);
  const top = s('circle', { class: 'dot', cx: sx(5), cy: sy(25), r: 4.5 }, svg);
  const p = s('circle', { class: 'dot p', r: 5 }, svg), q = s('circle', { class: 'dot', r: 5 }, svg);
  // the rectangle itself, on the right: x wide, 10 − x tall
  const RX = 216, RB = 196, k = 8.6;
  const rect = s('rect', { class: 'room' }, svg);
  const lw = svgTex(svg, 'axis'), lh = svgTex(svg, 'axis'), la = svgTex(svg, 'on-dark');
  const x = range(tex('x'), 0.5, 9.5, 3, 0.5, 'genişlik x');
  const eq = h('p', { class: 'readout big' }), sq = h('p', { class: 'readout big' });
  x.input.addEventListener('input', draw);
  el.append(h('p', { class: 'cap' }, ...rich('çevresi 20 olan dikdörtgenler: genişlik $x$, yükseklik $10 - x$')),
    svg, eq, sq, x.row,
    h('p', { class: 'cap note' }, ...rich('aynı alanı veren iki genişlik $x$ ve $10 - x$: aynı dikdörtgen, yan yatmış. parabol bu yüzden simetrik ve tepe noktası ikisinin tam ortasında, $x = 5$. genel olarak $ax^2 + bx + c$ için $x = -\\tfrac{b}{2a}$.')));

  function draw() {
    const w = +x.input.value, hh = 10 - w, A = w * hh;
    const n = (v) => String(+v.toFixed(2)).replace('.', '{,}');
    setTex(x.out, n(w));
    p.setAttribute('cx', sx(w)); p.setAttribute('cy', sy(A));
    q.setAttribute('cx', sx(hh)); q.setAttribute('cy', sy(A));
    level.setAttribute('x1', L); level.setAttribute('x2', R); level.setAttribute('y1', sy(A)); level.setAttribute('y2', sy(A));
    top.style.opacity = w === 5 ? 0 : 1;
    rect.setAttribute('x', RX); rect.setAttribute('y', RB - hh * k); rect.setAttribute('width', w * k); rect.setAttribute('height', hh * k);
    lw.set(`x = ${n(w)}`); lw.at(RX + w * k / 2, RB + 12);
    lh.set(n(hh)); lh.at(RX + w * k + 16, RB - hh * k / 2);
    la.set(n(A)); la.at(RX + w * k / 2, RB - hh * k / 2);
    la.fo.style.display = w * k < 46 || hh * k < 18 ? 'none' : '';
    svg.setAttribute('aria-label', `genişlik ${w}, yükseklik ${hh}, alan ${A}; aynı alan genişlik ${hh} ile de elde edilir`);
    setTex(eq, `A = x(10 - x) = ${n(w)} \\cdot ${n(hh)} = ${n(A)}`);
    setTex(sq, `A = 25 - (x - 5)^2 \\le \\mathbf{25}`);
  }
  draw();
}

// ---------- olympiad topics: the Cauchy–Schwarz inequality, as two arrows ----------
// (a₁b₁ + a₂b₂)² ≤ (a₁² + a₂²)(b₁² + b₂²). The gap between the two sides is exactly the square of
// the area of the parallelogram the arrows span (Lagrange): equality when they point the same way.
export function cauchy(el) {
  const W = 240, M = 4.5, k = W / (2 * M);
  const sx = (x) => W / 2 + x * k, sy = (y) => W / 2 - y * k;
  const svg = s('svg', { class: 'fig plane', viewBox: `0 0 ${W} ${W}`, role: 'group', 'aria-label': 'iki vektör; uçlarını sürükleyin ya da ok tuşlarıyla taşıyın' });
  const grid = s('g', { class: 'grid' }, svg);
  for (let i = -4; i <= 4; i++) {
    s('line', { x1: sx(i), y1: sy(-M), x2: sx(i), y2: sy(M), class: i ? '' : 'axis0' }, grid);
    s('line', { x1: sx(-M), y1: sy(i), x2: sx(M), y2: sy(i), class: i ? '' : 'axis0' }, grid);
  }
  const para = s('polygon', { class: 'para' }, svg);
  const vecs = [{ c: [3, 1], cls: 'va', name: 'a' }, { c: [1, 2], cls: 'vb', name: 'b' }];
  for (const v of vecs) {
    v.line = s('line', { class: 'vec ' + v.cls, x1: sx(0), y1: sy(0) }, svg);
    v.tip = s('circle', { class: 'tip ' + v.cls, r: 7, tabindex: 0, role: 'slider' }, svg);
    v.lbl = svgTex(svg, 'vlbl');
    v.tip.addEventListener('keydown', (e) => {
      const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!d) return;
      e.preventDefault();
      move(v, [v.c[0] + d[0], v.c[1] + d[1]]);
    });
  }
  const bar = h('div', { class: 'cs-bar', 'aria-hidden': 'true' }, h('span', { class: 'dot2' }), h('span', { class: 'area2' }));
  const legend = h('p', { class: 'legend cap' });
  const eq = h('p', { class: 'readout big' }), verdict = h('p', { class: 'verdict', 'aria-live': 'polite' });
  el.append(h('p', { class: 'cap' }, 'iki vektörün uçlarını sürükleyin'), svg, eq, bar, legend, verdict);

  let drag = null;
  const toC = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width * W - W / 2) / k, (W / 2 - (e.clientY - r.top) / r.height * W) / k]; };
  svg.addEventListener('pointerdown', (e) => {
    const [x, y] = toC(e);
    const near = vecs.map((v) => Math.hypot(v.c[0] - x, v.c[1] - y)), i = near[0] <= near[1] ? 0 : 1;
    if (near[i] > 1) return;
    drag = vecs[i]; svg.setPointerCapture(e.pointerId); e.preventDefault();
  });
  svg.addEventListener('pointermove', (e) => { if (drag) move(drag, toC(e).map(Math.round)); });
  svg.addEventListener('pointerup', () => { drag = null; });
  function move(v, c) {
    c = c.map((t) => Math.max(-4, Math.min(4, t)));
    if (!c[0] && !c[1]) return;   // an arrow needs a length
    if (c[0] === v.c[0] && c[1] === v.c[1]) return;
    v.c = c; draw();
    snapped(svg);
  }
  function draw() {
    const [[a1, a2], [b1, b2]] = vecs.map((v) => v.c);
    for (const v of vecs) {
      const [x, y] = v.c, len = Math.hypot(x, y);
      v.line.setAttribute('x2', sx(x)); v.line.setAttribute('y2', sy(y));
      v.tip.setAttribute('cx', sx(x)); v.tip.setAttribute('cy', sy(y));
      v.tip.setAttribute('aria-label', `${v.name} vektörü (${x}, ${y})`);
      v.lbl.set(`${v.name} = (${x},\\,${y})`); const side = v.name === 'a' ? 1 : -1, nx = side * y / len, ny = -side * x / len;   // a's label on its right, b's on its left
      v.lbl.at(sx(x + x / len * 0.5 + nx * 0.8), sy(y + y / len * 0.5 + ny * 0.8));
    }
    para.setAttribute('points', [[0, 0], [a1, a2], [a1 + b1, a2 + b2], [b1, b2]].map(([x, y]) => `${sx(x)},${sy(y)}`).join(' '));
    const dot = a1 * b1 + a2 * b2, cross = a1 * b2 - a2 * b1, A = a1 * a1 + a2 * a2, B = b1 * b1 + b2 * b2;
    const p = (t) => (t < 0 ? `(${t})` : t);
    setTex(eq, `(${p(a1)} \\cdot ${p(b1)} + ${p(a2)} \\cdot ${p(b2)})^2 = ${dot * dot} \\;${cross ? '<' : '='}\\; ${A} \\cdot ${B} = ${A * B}`);
    bar.children[0].style.width = (dot * dot / (A * B) * 100) + '%';
    bar.children[1].style.width = (cross * cross / (A * B) * 100) + '%';
    legend.replaceChildren(h('i', { class: 'k1' }), tex(`(a_1b_1 + a_2b_2)^2 = ${dot * dot}`), h('i', { class: 'k2' }), tex(`\\text{alan}^2 = ${cross * cross}`));
    verdict.className = 'verdict' + (cross ? '' : ' yes');
    verdict.replaceChildren(...rich(cross
      ? `iki taraf arasındaki fark tam olarak paralelkenarın alanının karesi: $${A * B} - ${dot * dot} = ${Math.abs(cross)}^2$. alan negatif olamayacağı için eşitsizlik hep doğru.`
      : 'vektörler aynı doğrultuda: paralelkenar düzleşti, alan 0, eşitlik sağlandı.'));
  }
  draw();
}

// ---------- calculus: limit, derivative, integral on one plot ----------
export function calculus(el) {
  const W = 340, H = 210, pad = 18;
  const tabs = [
    { id: 'limit', label: 'limit', note: '$f(1)$ tanımsız, ama $x$ 1’e yaklaştıkça $f(x)$ 2’ye yaklaşır.' },
    { id: 'turev', label: 'türev', note: 'konum–zaman grafiğinde eğim, o anki hızdır.' },
    { id: 'integral', label: 'integral', note: 'hız–zaman grafiğinin altındaki alan, gidilen yoldur.' },
  ];
  const seg = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'kavram seç' });
  // one white pill that slides to the chosen tab, instead of each tab lighting up on its own
  const pill = h('span', { class: 'seg-pill', 'aria-hidden': 'true' });
  seg.append(pill);
  const note = h('p', { class: 'cap note' });
  const panes = {}, foots = {};
  for (const t of tabs) {
    t.btn = h('button', { role: 'tab', id: 't-' + t.id, 'aria-controls': 'p-' + t.id, 'aria-selected': 'false', tabindex: '-1', onclick: () => show(t) }, t.label);
    seg.append(t.btn);
    panes[t.id] = h('div', { class: 'pane', id: 'p-' + t.id, role: 'tabpanel', 'aria-labelledby': 't-' + t.id, hidden: '' });
    foots[t.id] = h('div', { class: 'winfoot', hidden: '' });
  }
  seg.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const i = tabs.findIndex((t) => t.btn.getAttribute('aria-selected') === 'true');
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    show(next); next.btn.focus();
  });
  el.append(seg, ...Object.values(panes), note, ...Object.values(foots));

  let current = null;
  const placePill = () => { if (current) { pill.style.width = current.btn.offsetWidth + 'px'; pill.style.translate = `${current.btn.offsetLeft - 4}px 0`; } };
  new ResizeObserver(placePill).observe(seg);   // fonts settling change the tabs' widths
  function show(t) {
    const switched = current && current !== t;
    current = t;
    for (const o of tabs) {
      const on = o === t;
      o.btn.setAttribute('aria-selected', on); o.btn.tabIndex = on ? 0 : -1;
      panes[o.id].hidden = !on; foots[o.id].hidden = !on;
    }
    note.replaceChildren(...rich(t.note));
    placePill();
    if (!switched) return requestAnimationFrame(() => seg.classList.add('ready'));   // the first placing does not slide
    // the concept is drawn for you: the curve traces itself, then what it explains settles in
    if (!reduce) replay(panes[t.id], 'enter');
  }

  function plot(pane, X0, X1, Y0, Y1, label) {
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label }, pane);
    const sx = (x) => pad + (x - X0) / (X1 - X0) * (W - 2 * pad);
    const sy = (y) => H - pad - (y - Y0) / (Y1 - Y0) * (H - 2 * pad);
    const grid = s('g', { class: 'grid' }, svg);
    for (let x = Math.ceil(X0); x <= X1; x++) s('line', { x1: sx(x), y1: pad, x2: sx(x), y2: H - pad }, grid);
    for (let y = Math.ceil(Y0); y <= Y1; y++) s('line', { x1: pad, y1: sy(y), x2: W - pad, y2: sy(y) }, grid);
    const trace = (f) => { let d = ''; for (let i = 0; i <= 160; i++) { const x = X0 + (i / 160) * (X1 - X0); d += (i ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(f(x)).toFixed(1); } return d; };
    const k = ((H - 2 * pad) / (Y1 - Y0)) / ((W - 2 * pad) / (X1 - X0));   // screen slope per unit slope
    return { svg, sx, sy, trace, k, ux: (px) => X0 + (px - pad) / (W - 2 * pad) * (X1 - X0) };
  }
  // a line through (px, py) with slope m, drawn L px each way
  const lineAt = (line, px, py, m, k, L = 90) => {
    const a = Math.atan(-m * k);
    line.setAttribute('x1', px - Math.cos(a) * L); line.setAttribute('y1', py - Math.sin(a) * L);
    line.setAttribute('x2', px + Math.cos(a) * L); line.setAttribute('y2', py + Math.sin(a) * L);
  };

  // limit: f(x) = (x² − 1)/(x − 1) has a hole at x = 1; from both sides f(x) still approaches 2
  {
    const f = (x) => x + 1;   // (x² − 1)/(x − 1), wherever x ≠ 1
    const P = plot(panes.limit, -0.5, 3, 0, 4, 'f(x) = (x² − 1)/(x − 1) grafiği; x = 1 noktasında delik var, x 1’e yaklaştıkça f(x) 2’ye yaklaşıyor');
    s('path', { class: 'curve', d: P.trace(f), pathLength: 1 }, P.svg);
    const guides = s('g', { class: 'guides' }, P.svg);
    const left = s('circle', { class: 'dot p', r: 4.5 }, P.svg), right = s('circle', { class: 'dot p', r: 4.5 }, P.svg);
    s('circle', { class: 'hole', cx: P.sx(1), cy: P.sy(2), r: 5.5 }, P.svg);   // on top: the hole stays visible as the points close in
    const r = range('1’e uzaklık', 0, 100, 0, 1, 'x’in 1’e uzaklığı');
    const table = h('span', { class: 'readout lim' });
    foots.limit.append(r.row, table);
    const draw = () => {
      const d = 10 ** (-3 * +r.input.value / 100);   // 1 down to 0,001
      setTex(r.out, `\\lvert x - 1 \\rvert = ${tn(d, 3)}`);
      guides.replaceChildren();
      for (const [dot, x] of [[left, 1 - d], [right, 1 + d]]) {
        dot.setAttribute('cx', P.sx(x)); dot.setAttribute('cy', P.sy(f(x)));
        s('line', { x1: P.sx(x), y1: P.sy(0), x2: P.sx(x), y2: P.sy(f(x)) }, guides);
        s('line', { x1: P.sx(-0.5), y1: P.sy(f(x)), x2: P.sx(x), y2: P.sy(f(x)) }, guides);
      }
      table.replaceChildren(tex(`f(${tn(1 - d, 3)}) = ${tn(f(1 - d), 3)}`), tex(`f(${tn(1 + d, 3)}) = ${tn(f(1 + d), 3)}`));
    };
    r.input.addEventListener('input', draw); draw();
  }

  // derivative: drag the point, the slope is the derivative
  {
    const f = (x) => 0.18 * x ** 3 - 0.9 * x ** 2 + 0.6 * x + 2.2;
    const df = (x) => 0.54 * x ** 2 - 1.8 * x + 0.6;
    const X0 = -1, X1 = 4.6;
    const P = plot(panes.turev, X0, X1, -0.2, 4, 'eğri ve teğet; noktayı sürükle ya da ok tuşlarını kullan');
    s('path', { class: 'curve', d: P.trace(f), pathLength: 1 }, P.svg);
    const tan = s('line', { class: 'tan' }, P.svg);
    const hit = s('circle', { class: 'handle-hit', r: 24 }, P.svg), handle = s('circle', { class: 'handle', r: 8 }, P.svg);
    const out = h('span', { class: 'readout' });
    foots.turev.append(out, h('span', { class: 'cap' }, 'noktayı sürükle'));
    let kx = 0.5;
    const place = (x) => {
      x = Math.min(Math.max(x, X0 + 0.15), X1 - 0.15);
      if (Math.round(x * 10) !== Math.round(kx * 10)) snapped(P.svg);   // each tenth of x
      kx = x;
      const px = P.sx(x), py = P.sy(f(x));
      lineAt(tan, px, py, df(x), P.k, 70);
      for (const c of [handle, hit]) { c.setAttribute('cx', px); c.setAttribute('cy', py); }
      setTex(out, `f'(${tn(x)}) = ${tn(df(x))}`);
    };
    let drag = false;
    const toX = (e) => { const r = P.svg.getBoundingClientRect(); return P.ux((e.clientX - r.left) / r.width * W); };
    P.svg.addEventListener('pointerdown', (e) => { drag = true; P.svg.setPointerCapture(e.pointerId); place(toX(e)); });
    P.svg.addEventListener('pointermove', (e) => { if (drag) place(toX(e)); });
    P.svg.addEventListener('pointerup', () => { drag = false; });
    P.svg.tabIndex = 0;
    P.svg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); place(kx + (e.key === 'ArrowRight' ? 0.1 : -0.1)); } });
    place(kx);
  }

  // integral: more rectangles, closer to the area
  {
    const f = (x) => 1.6 + Math.sin(x * 1.1) * 1.1 + x * 0.25;
    const X0 = 0, X1 = 5;
    const P = plot(panes.integral, X0, X1, 0, 4, 'eğrinin altındaki alan, dikdörtgenlerle toplanıyor');
    const slats = s('g', {}, P.svg);
    s('path', { class: 'curve', d: P.trace(f), pathLength: 1 }, P.svg);
    const r = range('dikdörtgen', 1, 7, 2);
    const out = h('span', { class: 'readout' });
    foots.integral.append(r.row, out);
    const draw = () => {
      const n = 2 ** +r.input.value, dx = (X1 - X0) / n;
      let sum = 0;
      slats.replaceChildren();
      for (let i = 0; i < n; i++) {
        const y = f(X0 + (i + 0.5) * dx); sum += y * dx;
        const l = P.sx(X0 + i * dx), rr = P.sx(X0 + (i + 1) * dx);
        s('rect', { class: 'slat', x: l, y: P.sy(y), width: rr - l, height: P.sy(0) - P.sy(y), ...(n > 32 ? { 'stroke-width': 0 } : {}) }, slats);
      }
      r.out.textContent = n;
      r.input.setAttribute('aria-valuetext', `${n} dikdörtgen`);
      setTex(out, `\\text{alan} \\approx ${tn(sum)}`);
    };
    r.input.addEventListener('input', draw); draw();
  }

  show(tabs[0]);
}
