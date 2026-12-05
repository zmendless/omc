// Clear glass, iOS style: no frost, no dye; a bevel bends what is behind it.
//
// With a GPU (WebGPU/WebGL), liquidGL (MIT, vendored) draws the real thing: a
// pane refracting a snapshot of the page. Each glass element gets an empty
// .lens layer behind its own content, so text stays crisp DOM and clickable.
// Without a GPU, an SVG displacement filter bends the backdrop at the edges
// instead (Chromium); other browsers keep the plain CSS glass.
//
// Phones keep the plain frosted CSS glass: the GPU glass captures the whole page when it starts
// (the longest freeze the page had) and would share the phone's GPU with the hero's fluid.
// On computers the library (290 KB) is fetched only now, when the glass starts, not with the page.
export async function liquid() {
  if (matchMedia('(max-width: 819px), (pointer: coarse)').matches) return;
  const hosts = [...document.querySelectorAll('.nav')];
  if (hasGl() && await load(new URL('./vendor/liquidgl/liquidGL.js', import.meta.url).href) && window.liquidGL) gpuGlass(hosts);
  else svgGlass(hosts);
}
const load = (src) => new Promise((ok) => {
  const s = Object.assign(document.createElement('script'), { src });
  s.onload = () => ok(true);
  s.onerror = () => ok(false);
  document.head.append(s);
});

// WebGL is the test: liquidGL prefers WebGPU, but every device that can run it
// also has WebGL, while a WebGPU adapter request can hang where the GPU is off.
function hasGl() {
  const c = document.createElement('canvas');
  return !!(c.getContext('webgl2') || c.getContext('webgl'));
}

function gpuGlass(hosts) {
  const lgl = window.liquidGL;
  for (const host of hosts) {
    const lens = document.createElement('span');
    lens.className = 'lens';
    lens.setAttribute('aria-hidden', 'true');
    host.prepend(lens);
    // the host's own content is drawn by the DOM above the glass, so keep it out of the snapshot
    for (const child of host.children) if (child !== lens) child.setAttribute('data-liquid-ignore', '');
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // edge: clear glass with a thin bevel and a bright rim (picked from the styles page)
  const base = {
    resolution: 1,   // the page capture at 1×, not the library's 2×: a quarter of the work, and the bevel hides the difference
    refraction: 0.047, bevelDepth: 0.136, bevelWidth: 0.076, frost: 0,
    aberration: 0.04,   // a hint of colour at the rim; more read as rainbow fringes over the hero shadow: true, specular: !still, reveal: 'none', tint: null,
    on: { init: () => document.documentElement.classList.add('liquid') },
  };
  // the canvas sits one below the lens's z-index: 39, under the fixed nav
  lgl({ ...base, target: '.nav > .lens', zIndex: 40 });
}

// ---- no GPU: SVG backdrop refraction -------------------------------------
const NS = 'http://www.w3.org/2000/svg';

// A displacement map for a rounded rectangle: neutral grey in the flat middle,
// and toward the rim it pushes samples outward along the edge normal, the way
// a convex bevel magnifies what lies just outside it.
function bevelMap(w, h, r, bevel) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const sdf = (x, y) => {
    const qx = Math.abs(x - w / 2) - (w / 2 - r), qy = Math.abs(y - h / 2) - (h / 2 - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5, py = y + 0.5;
      const d = -sdf(px, py);                 // distance inside the edge
      let dx = 0, dy = 0;
      if (d < bevel) {
        const t = 1 - Math.max(d, 0) / bevel, m = t * t * t;
        const gx = sdf(px + 1, py) - sdf(px - 1, py), gy = sdf(px, py + 1) - sdf(px, py - 1);
        const len = Math.hypot(gx, gy) || 1;
        dx = (gx / len) * m; dy = (gy / len) * m;
      }
      const i = (y * w + x) * 4;
      img.data[i] = 128 + dx * 127; img.data[i + 1] = 128 + dy * 127; img.data[i + 2] = 128; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function svgGlass(hosts) {
  if (!CSS.supports('backdrop-filter', 'url(#x)')) return;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.append(svg);
  hosts.forEach((host, n) => {
    const id = 'clear-glass-' + n;
    const filter = document.createElementNS(NS, 'filter');
    filter.id = id;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.setAttribute('x', '0'); filter.setAttribute('y', '0');
    filter.setAttribute('width', '100%'); filter.setAttribute('height', '100%');
    const map = document.createElementNS(NS, 'feImage');
    map.setAttribute('result', 'map');
    map.setAttribute('preserveAspectRatio', 'none');
    const disp = document.createElementNS(NS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic'); disp.setAttribute('in2', 'map');
    disp.setAttribute('xChannelSelector', 'R'); disp.setAttribute('yChannelSelector', 'G');
    filter.append(map, disp);
    svg.append(filter);
    const draw = () => {
      const w = Math.round(host.offsetWidth), h = Math.round(host.offsetHeight);
      if (!w || !h) return;
      const r = Math.min(parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0, w / 2, h / 2);
      const bevel = Math.min(26, h * 0.35);
      map.setAttribute('width', w); map.setAttribute('height', h);
      map.setAttribute('href', bevelMap(w, h, r, bevel));
      disp.setAttribute('scale', String(Math.round(bevel * 1.6)));
      host.style.backdropFilter = `url(#${id})`;
    };
    new ResizeObserver(draw).observe(host);
  });
  document.documentElement.classList.add('clear-css');
}
