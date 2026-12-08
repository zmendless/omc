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
export const snapped = (el) => el.dispatchEvent(new Event('snap', { bubbles: true }));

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

  // "typing…" is its own small bubble with three bouncing dots, shown on the sender's side
  // before each message, as in a messaging app; it never takes the size of what is coming
  const dots = h('li', { class: 'typing-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));

  // keep the room the finished conversation needs, so the card does not grow as messages arrive
  let lastW = 0;
  const fit = () => {
    const showing = msgs.map((m) => m.classList.contains('shown'));
    const dotsIn = dots.isConnected; dots.remove();
    list.style.minHeight = ''; list.classList.add('measure');
    list.style.minHeight = list.offsetHeight + 'px';
    list.classList.remove('measure');
    msgs.forEach((m, i) => m.classList.toggle('shown', showing[i]));
    if (dotsIn) list.append(dots);
  };
  new ResizeObserver(() => { if (el.offsetWidth !== lastW) { lastW = el.offsetWidth; fit(); } }).observe(el);
  window.omcMath?.then(fit);

  let timers = [];
  const at = (ms, f) => timers.push(setTimeout(f, ms));
  // `replay`: the visitor asked for it, so each message lands with a sound (shared/sound.js
  // listens for `chat-message`); the first, automatic play stays silent
  function play(replay) {
    timers.forEach(clearTimeout); timers = [];
    dots.remove();
    msgs.forEach((m) => m.classList.remove('shown'));
    if (reduce) { msgs.forEach((m) => m.classList.add('shown')); return; }
    let t = 300;
    msgs.forEach((m, i) => {
      const [who, said] = lines[i], len = said.photo ? 60 + said.text.length : said.length;
      const sameSender = i > 0 && lines[i - 1][0] === who;
      t += sameSender ? 500 : 900;                       // reading the last message before answering
      at(t, () => { dots.className = 'typing-dots ' + who; list.append(dots); });
      t += Math.min(3400, 1100 + len * 26);              // typing time grows with the message
      at(t, () => {
        dots.remove(); m.classList.add('shown');
        if (replay) m.dispatchEvent(new Event('chat-message', { bubbles: true }));
      });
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
    h('p', { class: 'cap note' }, 'boyanmayan parça hep yarıya iner ama hiç bitmez.'));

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

// ---------- formulas and their proofs: the soda can that needs the least metal ----------
// 330 ml in a cylinder: h = V/(πr²), so the metal is A(r) = 2πr² + 2V/r. Where the tangent of A
// is flat, A'(r) = 4πr − 2V/r² = 0, so r³ = V/(2π) and h = 2r: as tall as it is wide.
export function sodaCan(el) {
  const V = 330, A = (r) => 2 * Math.PI * r * r + 2 * V / r, dA = (r) => 4 * Math.PI * r - 2 * V / (r * r);
  const R0 = 2, R1 = 7, A0 = 240, A1 = 420;
  const gx = (r) => 150 + (r - R0) / (R1 - R0) * 160, gy = (a) => 196 - (a - A0) / (A1 - A0) * 180;
  const svg = s('svg', { class: 'fig drag', viewBox: '0 0 320 234', role: 'img' });
  // the can, on the left, standing on y = 200
  const k = 7, cx = 62, base = 200;
  const body = s('path', { class: 'can' }, svg), lid = s('ellipse', { class: 'can-lid' }, svg);
  const lr = svgTex(svg, 'axis'), lh = svgTex(svg, 'axis');
  // A(r), on the right, with its tangent
  const axes = s('g', { class: 'axes' }, svg);
  s('line', { x1: gx(R0), y1: 200, x2: gx(R1), y2: 200 }, axes);
  s('line', { x1: gx(R0), y1: 200, x2: gx(R0), y2: 10 }, axes);
  for (const r of [2, 3, 4, 5]) { const t = s('text', { x: gx(r), y: 212 }, axes); t.textContent = r; }
  { const t = s('text', { x: gx(R1), y: 212, class: 'end' }, axes); t.textContent = 'r (cm)'; }
  { const t = s('text', { x: gx(R0) + 4, y: 12, class: 'start' }, axes); t.textContent = 'malzeme A'; }
  let d = '';
  for (let i = 0; i <= 100; i++) { const r = R0 + i / 100 * (R1 - R0); d += (i ? 'L' : 'M') + gx(r).toFixed(1) + ' ' + gy(A(r)).toFixed(1); }
  s('path', { class: 'curve', d }, svg);
  const tan = s('line', { class: 'tan' }, svg);
  const pt = s('circle', { class: 'handle', r: 7 }, svg);

  const r = range(tex('r'), R0, R1, 5.5, 0.05, 'yarıçap r, santimetre');
  const eq = h('p', { class: 'readout big' }), der = h('p', { class: 'readout big' });
  const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' });
  r.input.addEventListener('input', () => { draw(); tick(); });
  el.append(h('p', { class: 'cap' }, '330 ml’lik kutunun yarıçapını değiştirin, hacim aynı kalır'), svg, eq, der, verdict, r.row);

  // a click each quarter centimetre, like a slider's detent
  let lastTick = Math.round(+r.input.value * 4);
  const tick = () => { const t = Math.round(+r.input.value * 4); if (t !== lastTick) { lastTick = t; snapped(svg); } };
  let drag = false;
  const set = (e) => {
    const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 320;
    if (x < 130) return;
    r.input.value = Math.max(R0, Math.min(R1, R0 + (x - 150) / 160 * (R1 - R0)));
    draw(); tick();
  };
  svg.addEventListener('pointerdown', (e) => { drag = true; svg.setPointerCapture(e.pointerId); set(e); });
  svg.addEventListener('pointermove', (e) => { if (drag) set(e); });
  svg.addEventListener('pointerup', () => { drag = false; });

  function draw() {
    const rr = +r.input.value, hh = V / (Math.PI * rr * rr), a = A(rr), slope = dA(rr);
    const w = rr * k, top = base - hh * k, e = w * 0.28;
    body.setAttribute('d', `M${cx - w} ${top}V${base}A${w} ${e} 0 0 0 ${cx + w} ${base}V${top}Z`);
    lid.setAttribute('cx', cx); lid.setAttribute('cy', top); lid.setAttribute('rx', w); lid.setAttribute('ry', e);
    lr.set(`r = ${tn(rr)}`); lr.at(cx, Math.min(base + e + 11, 224));
    lh.set(`h = ${tn(hh)}`); lh.at(cx, Math.max(top - e - 9, 6));
    const px = gx(rr), py = gy(a), m = -slope * (180 / (A1 - A0)) / (160 / (R1 - R0)), ang = Math.atan(m), L = 46;
    tan.setAttribute('x1', px - Math.cos(ang) * L); tan.setAttribute('y1', py - Math.sin(ang) * L);
    tan.setAttribute('x2', px + Math.cos(ang) * L); tan.setAttribute('y2', py + Math.sin(ang) * L);
    pt.setAttribute('cx', px); pt.setAttribute('cy', py);
    r.out.textContent = rr.toFixed(2).replace('.', ',') + ' cm';
    svg.setAttribute('aria-label', `yarıçap ${tn(rr).replace('{,}', ',')} cm, yükseklik ${tn(hh).replace('{,}', ',')} cm, ${tn(a, 1).replace('{,}', ',')} santimetrekare malzeme`);
    setTex(eq, `A = 2\\pi r^2 + \\frac{660}{r} = \\mathbf{${tn(a, 1)}}\\ \\text{cm}^2`);
    setTex(der, `A'(r) = 4\\pi r - \\frac{660}{r^2} = ${tn(slope)}`);
    const flat = Math.abs(slope) < 0.6;
    verdict.className = 'verdict' + (flat ? ' yes' : '');
    verdict.replaceChildren(...rich(flat
      ? 'türev sıfır, teğet yatay: en az malzeme burada. en ekonomik kutunun yüksekliği çapına eşit, $h = 2r$.'
      : slope < 0 ? 'türev negatif: kutuyu genişletmek malzemeyi azaltır.' : 'türev pozitif: kutuyu daraltmak malzemeyi azaltır.'));
  }
  draw();
}

// ---------- olympiad topics: the birthday paradox ----------
// With n people, P(two share a birthday) = 1 − (365/365)(364/365)…((366 − n)/365): past 50% at 23.
export function birthday(el) {
  const P = (n) => { let q = 1; for (let i = 0; i < n; i++) q *= (365 - i) / 365; return 1 - q; };
  const N1 = 60, gx = (n) => 30 + (n - 1) / (N1 - 1) * 280, gy = (p) => 122 - p * 110;
  const svg = s('svg', { class: 'fig', viewBox: '0 0 320 140', role: 'img' });
  const axes = s('g', { class: 'axes' }, svg);
  s('line', { x1: gx(1), y1: gy(0), x2: gx(N1), y2: gy(0) }, axes);
  s('line', { x1: gx(1), y1: gy(0), x2: gx(1), y2: gy(1) }, axes);
  for (const n of [1, 23, 40, 60]) { const t = s('text', { x: gx(n), y: gy(0) + 13 }, axes); t.textContent = n; }
  for (const [p, lbl] of [[0.5, '%50'], [1, '%100']]) { const t = s('text', { x: gx(1) - 4, y: gy(p), class: 'v' }, axes); t.textContent = lbl; }
  s('line', { class: 'level', x1: gx(1), y1: gy(0.5), x2: gx(N1), y2: gy(0.5) }, svg);
  let d = '';
  for (let n = 1; n <= N1; n++) d += (n > 1 ? 'L' : 'M') + gx(n).toFixed(1) + ' ' + gy(P(n)).toFixed(1);
  s('path', { class: 'curve', d }, svg);
  const guide = s('line', { class: 'now' }, svg), dot = s('circle', { class: 'dot p', r: 4.5 }, svg);
  const big = h('p', { class: 'bday-p' });
  const n = range('kişi', 2, N1, 23, 1, 'kişi sayısı');
  const why = h('p', { class: 'cap note' });
  n.input.addEventListener('input', () => { draw(); snapped(svg); });
  el.append(h('p', { class: 'cap' }, 'aynı gün doğmuş iki kişi olma ihtimali'), big, svg, n.row, why);

  function draw() {
    const k = +n.input.value, p = P(k), pct = (p * 100).toFixed(1).replace('.', ',');
    n.out.textContent = k;
    big.textContent = '%' + pct;
    why.textContent = `${k} kişi ${k * (k - 1) / 2} farklı ikili oluşturur; ihtimal bu yüzden sanıldığından büyük.`;
    guide.setAttribute('x1', gx(k)); guide.setAttribute('x2', gx(k)); guide.setAttribute('y1', gy(0)); guide.setAttribute('y2', gy(p));
    dot.setAttribute('cx', gx(k)); dot.setAttribute('cy', gy(p));
    svg.setAttribute('aria-label', `${k} kişide aynı gün doğmuş iki kişi olma ihtimali yüzde ${pct}`);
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

  function plot(pane, X0, X1, Y0, Y1, label, xName = 'x', yName = 'y') {
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label }, pane);
    const sx = (x) => pad + (x - X0) / (X1 - X0) * (W - 2 * pad);
    const sy = (y) => H - pad - (y - Y0) / (Y1 - Y0) * (H - 2 * pad);
    const grid = s('g', { class: 'grid' }, svg);
    for (let x = Math.ceil(X0); x <= X1; x++) s('line', { x1: sx(x), y1: pad, x2: sx(x), y2: H - pad }, grid);
    for (let y = Math.ceil(Y0); y <= Y1; y++) s('line', { x1: pad, y1: sy(y), x2: W - pad, y2: sy(y) }, grid);
    if (Y0 <= 0) s('line', { class: 'axis0', x1: pad, y1: sy(0), x2: W - pad, y2: sy(0) }, grid);
    if (X0 <= 0) s('line', { class: 'axis0', x1: sx(0), y1: pad, x2: sx(0), y2: H - pad }, grid);
    svgText(svg, W - pad - 4, H - pad - 8, xName, 'lbl soft');
    svgText(svg, pad + 12, pad + 6, yName, 'lbl soft');
    const trace = (f) => { let d = ''; for (let i = 0; i <= 160; i++) { const x = X0 + (i / 160) * (X1 - X0); d += (i ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(f(x)).toFixed(1); } return d; };
    const k = ((H - 2 * pad) / (Y1 - Y0)) / ((W - 2 * pad) / (X1 - X0));   // screen slope per unit slope
    // lines that could run past the plot (a tangent, guides) go in `clip`, which stops at its edge
    const id = 'clip-' + pane.id;
    s('rect', { x: pad, y: pad, width: W - 2 * pad, height: H - 2 * pad }, s('clipPath', { id }, s('defs', {}, svg)));
    const clip = s('g', { 'clip-path': `url(#${id})` }, svg);
    return { svg, clip, sx, sy, trace, k, ux: (px) => X0 + (px - pad) / (W - 2 * pad) * (X1 - X0) };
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
    const guides = s('g', { class: 'guides' }, P.clip);
    s('path', { class: 'curve', d: P.trace(f), pathLength: 1 }, P.svg);
    const fx = svgTex(P.svg, 'fx'); fx.set('f(x) = \\dfrac{x^2 - 1}{x - 1}'); fx.at(112, 34);
    // where x goes (1) and where f(x) goes (2), lit up once the points are close
    const t1 = svgText(P.svg, P.sx(1), H - pad + 11, '1', 'lbl tick'), t2 = svgText(P.svg, pad - 8, P.sy(2), '2', 'lbl tick');
    const left = s('circle', { class: 'dot p', r: 4.5 }, P.svg), right = s('circle', { class: 'dot', r: 4.5 }, P.svg);
    s('circle', { class: 'hole', cx: P.sx(1), cy: P.sy(2), r: 5.5 }, P.svg);   // on top: the hole stays visible as the points close in
    svgText(P.svg, P.sx(1) + 11, P.sy(2) + 13, '?', 'lbl q');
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
      const near = d < 0.05;
      t1.classList.toggle('hot', near); t2.classList.toggle('hot', near);
    };
    r.input.addEventListener('input', draw); draw();
    // the first time the window comes into view, the two points walk in towards x = 1 by themselves
    let touched = false;
    r.input.addEventListener('pointerdown', () => { touched = true; });
    if (!reduce) new IntersectionObserver((es, io) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      const t0 = performance.now(), end = 82;
      const step = (now) => {
        if (touched || panes.limit.hidden) return;
        const q = Math.min(1, (now - t0) / 2600), e = 1 - (1 - q) ** 3;
        r.input.value = Math.round(e * end); draw();
        if (q < 1) requestAnimationFrame(step);
      };
      setTimeout(() => requestAnimationFrame(step), 500);
    }, { threshold: 0.6 }).observe(panes.limit);
  }

  // derivative: drag the point, the slope is the derivative
  {
    const f = (x) => 0.18 * x ** 3 - 0.9 * x ** 2 + 0.6 * x + 2.2;
    const df = (x) => 0.54 * x ** 2 - 1.8 * x + 0.6;
    const X0 = -1, X1 = 4.6;
    const P = plot(panes.turev, X0, X1, -0.2, 4, 'eğri ve teğet; noktayı sürükle ya da ok tuşlarını kullan', 't', 'konum');
    const tan = s('line', { class: 'tan' }, P.clip);
    s('path', { class: 'curve', d: P.trace(f), pathLength: 1 }, P.svg);
    const hit = s('circle', { class: 'handle-hit', r: 24 }, P.svg), handle = s('circle', { class: 'handle', r: 8 }, P.svg);
    const out = h('span', { class: 'readout' });
    const sense = h('span', { class: 'cap' });
    foots.turev.append(out, sense);
    let kx = -0.3;   // start on a climb, so the slope is plain to see
    const place = (x) => {
      x = Math.min(Math.max(x, X0 + 0.15), X1 - 0.15);
      if (Math.round(x * 10) !== Math.round(kx * 10)) snapped(P.svg);   // each tenth of x
      kx = x;
      const px = P.sx(x), py = P.sy(f(x));
      lineAt(tan, px, py, df(x), P.k, 70);
      const v = df(x);
      sense.textContent = Math.abs(v) < 0.08 ? 'eğim 0: o an duruyor' : v > 0 ? 'eğim pozitif: ileri gidiyor' : 'eğim negatif: geri dönüyor';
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
    const P = plot(panes.integral, X0, X1, 0, 4, 'eğrinin altındaki alan, dikdörtgenlerle toplanıyor', 't', 'hız');
    s('path', { class: 'under', d: P.trace(f) + `L${P.sx(X1)} ${P.sy(0)}L${P.sx(X0)} ${P.sy(0)}Z` }, P.svg);
    const slats = s('g', {}, P.svg);
    let exact = 0; for (let i = 0; i < 4000; i++) exact += f(X0 + (i + 0.5) * (X1 - X0) / 4000) * (X1 - X0) / 4000;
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
      setTex(out, `\\text{alan} \\approx ${tn(sum)} \\;\\to\\; \\textstyle\\int_0^5 v\\,dt = ${tn(exact)}`);
    };
    r.input.addEventListener('input', draw); draw();
  }

  show(tabs[0]);
}
