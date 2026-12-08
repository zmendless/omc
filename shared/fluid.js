// The blue fluid behind the whole page.
//
// The simulation is Pavel Dobryakov's WebGL Fluid Simulation, as it stood in May 2019
// (github.com/PavelDoGreat/WebGL-Fluid-Simulation, commit 49d6de715a), run with the settings
// advanced.team uses: the same shaders, the same step, the same splats, the same shaded display.
// What is ours: the ink is the site's blue (--blue) instead of random hues, shown as
// they are (each stroke carries its opacity in the ink's alpha; the library derives it from colour), the canvas is transparent
// over the light page, scrolling carries the ink with the content (the top and bottom of the
// screen, wherever they are, are the walls it runs into), the ?tune panel, and the safety net:
// on phones and tablets (narrow or touch screens), without WebGL, or with reduced motion, a still
// blue glow instead: on a phone the simulation costs battery and frame rate for little gain.
//
// ---------------------------------------------------------------------------------------------
// MIT License
//
// Copyright (c) 2017 Pavel Dobryakov
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
// ---------------------------------------------------------------------------------------------

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 819px), (pointer: coarse)').matches;

// advanced.team's settings. Read on every frame, so the ?tune panel changes them live.
const config = {
  SIM_RESOLUTION: 128,
  DYE_RESOLUTION: 512,
  DENSITY_DISSIPATION: 0.97,
  VELOCITY_DISSIPATION: 0.98,
  PRESSURE_DISSIPATION: 0.8,
  PRESSURE_ITERATIONS: 10,
  CURL: 3,
  SPLAT_RADIUS: 0.2,
  SHADING: !phone,   // they switch shading off on phones too
  INK: 0.29,         // how much ink each stroke lays down: its opacity (the library's is 0.15)
  SATURATION: 1,     // 1: the petals' colours exactly; lower greys them toward their own lightness
  OPACITY: 0.85,     // the most opaque the ink ever gets, however much piles up
};

// if frames run long, the grids step down; if they still do, the still glow takes over
const LEVELS = [{ sim: 128, dye: 512 }, { sim: 96, dye: 384 }, { sim: 64, dye: 256 }];

// the site's own blue, --blue in shared/base.css (#2f6fe0). Strokes carry their amount in the
// ink's alpha, so the colour shows as it is; thin ink is just a lighter tint of it.
const BLUE = [47, 111, 224].map((v) => v / 255);
function generateColor () {
  const grey = 0.2126 * BLUE[0] + 0.7152 * BLUE[1] + 0.0722 * BLUE[2];
  const [r, g, b] = BLUE.map((v) => (grey + (v - grey) * config.SATURATION) * config.INK);   // premultiplied
  return { r, g, b, a: config.INK };
}

// ---------- the live settings panel ----------
// Open the page with ?tune in the address (index.html?tune) and a panel of sliders appears in the
// corner; every change shows at once. "Copy" puts the settings on the clipboard, ready to paste
// over the values in `config` above. Visitors never see it.
const TUNE = [
  ['DENSITY_DISSIPATION', 'ink lasts', 0.9, 1, 0.001], ['VELOCITY_DISSIPATION', 'flow lasts', 0.9, 1, 0.001],
  ['PRESSURE_DISSIPATION', 'pressure kept', 0, 1, 0.01], ['CURL', 'swirl', 0, 50, 1],
  ['SPLAT_RADIUS', 'stroke width', 0.01, 1, 0.01], ['INK', 'stroke brightness', 0.02, 0.6, 0.01],
  ['SATURATION', 'colour strength', 0, 1, 0.01], ['OPACITY', 'max opacity', 0.1, 1, 0.01],
];
function tunePanel () {
  const box = document.createElement('form');
  box.setAttribute('aria-label', 'fluid settings');
  box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9999;width:min(280px,calc(100vw - 32px));padding:12px 14px;border-radius:16px;background:rgb(255 255 255 / 0.92);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:0 10px 30px -12px rgb(10 20 40 / 0.45);font:12px/1.3 system-ui,sans-serif;color:#0b0d12;display:grid;gap:8px;';
  box.addEventListener('submit', (e) => e.preventDefault());
  box.innerHTML = '<strong style="font-size:13px">fluid</strong>';
  for (const [key, label, min, max, step] of TUNE) {
    const row = document.createElement('label');
    row.style.cssText = 'display:grid;grid-template-columns:1fr auto;gap:2px 8px;';
    const out = document.createElement('output');
    const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value: config[key] });
    input.style.cssText = 'grid-column:1/-1;width:100%;accent-color:#2f6fe0;';
    const show = () => { out.textContent = String(config[key]); };
    input.addEventListener('input', () => { config[key] = +input.value; show(); });
    show();
    row.append(Object.assign(document.createElement('span'), { textContent: label }), out, input);
    box.append(row);
  }
  const shade = document.createElement('label');
  shade.style.cssText = 'display:flex;gap:6px;align-items:center;';
  const check = Object.assign(document.createElement('input'), { type: 'checkbox', checked: config.SHADING });
  check.addEventListener('change', () => { config.SHADING = check.checked; });
  shade.append(check, 'shading');
  box.append(shade);
  const copy = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Copy settings' });
  copy.style.cssText = 'padding:6px 10px;border:0;border-radius:999px;background:#0b0d12;color:#fff;font:inherit;font-weight:600;cursor:pointer;';
  copy.addEventListener('click', async () => {
    const text = [...TUNE.map(([k]) => `${k}: ${config[k]}`), `SHADING: ${config.SHADING}`].join(',\n');
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
    catch { prompt('Copy these settings:', text); }
    setTimeout(() => { copy.textContent = 'Copy settings'; }, 1500);
  });
  box.append(copy);
  document.body.append(box);
}

// ---------- shaders (the library's, plus `carry` for the scroll) ----------
const baseVertex = `
  precision highp float;
  attribute vec2 aPosition;
  varying vec2 vUv, vL, vR, vT, vB;
  uniform vec2 texelSize;
  void main () {
    vUv = aPosition * 0.5 + 0.5;
    vL = vUv - vec2(texelSize.x, 0.0);
    vR = vUv + vec2(texelSize.x, 0.0);
    vT = vUv + vec2(0.0, texelSize.y);
    vB = vUv - vec2(0.0, texelSize.y);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }`;
const SHADERS = {
  clear: `
    precision mediump float; precision mediump sampler2D;
    varying highp vec2 vUv; uniform sampler2D uTexture; uniform float value;
    void main () { gl_FragColor = value * texture2D(uTexture, vUv); }`,
  display: `
    precision highp float; precision highp sampler2D;
    varying vec2 vUv; uniform sampler2D uTexture; uniform float opacity;
    void main () {
      vec4 C = texture2D(uTexture, vUv);
      float amount = max(C.a, 1e-5);
      vec3 ink = clamp(C.rgb / amount, 0.0, 1.0);          // the ink's own colour
      float a = opacity * (1.0 - exp(-1.5 * amount));       // more ink, more opaque, never solid
      gl_FragColor = vec4(ink * a, a);
    }`,
  displayShading: `
    precision highp float; precision highp sampler2D;
    varying vec2 vUv, vL, vR, vT, vB; uniform sampler2D uTexture; uniform vec2 texelSize; uniform float opacity;
    void main () {
      float L = texture2D(uTexture, vL).a;
      float R = texture2D(uTexture, vR).a;
      float T = texture2D(uTexture, vT).a;
      float B = texture2D(uTexture, vB).a;
      vec4 C = texture2D(uTexture, vUv);
      float dx = R - L;
      float dy = T - B;
      vec3 n = normalize(vec3(dx, dy, length(texelSize)));
      vec3 l = vec3(0.0, 0.0, 1.0);
      float diffuse = clamp(dot(n, l) + 0.7, 0.7, 1.0);
      float amount = max(C.a, 1e-5);
      vec3 ink = clamp(C.rgb / amount, 0.0, 1.0);
      // on a light page darkening the folds turns them grey; they thin out instead
      float a = opacity * (1.0 - exp(-1.5 * amount)) * diffuse;
      gl_FragColor = vec4(ink * a, a);
    }`,
  splat: `
    precision highp float; precision highp sampler2D;
    varying vec2 vUv; uniform sampler2D uTarget; uniform float aspectRatio, radius; uniform vec4 color; uniform vec2 point;
    void main () {
      vec2 p = vUv - point.xy;
      p.x *= aspectRatio;
      vec4 splat = exp(-dot(p, p) / radius) * color;
      vec4 base = texture2D(uTarget, vUv);
      gl_FragColor = base + splat;
    }`,
  advection: `
    precision highp float; precision highp sampler2D;
    varying vec2 vUv; uniform sampler2D uVelocity, uSource; uniform vec2 texelSize, dyeTexelSize; uniform float dt, dissipation;
    vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
      vec2 st = uv / tsize - 0.5;
      vec2 iuv = floor(st);
      vec2 fuv = fract(st);
      vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
      vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
      vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
      vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
      return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
    }
    void main () {
    #ifdef MANUAL_FILTERING
      vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
      gl_FragColor = dissipation * bilerp(uSource, coord, dyeTexelSize);
    #else
      vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
      gl_FragColor = dissipation * texture2D(uSource, coord);
    #endif
    }`,
  divergence: `
    precision mediump float; precision mediump sampler2D;
    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uVelocity, vL).x;
      float R = texture2D(uVelocity, vR).x;
      float T = texture2D(uVelocity, vT).y;
      float B = texture2D(uVelocity, vB).y;
      vec2 C = texture2D(uVelocity, vUv).xy;
      if (vL.x < 0.0) { L = -C.x; }
      if (vR.x > 1.0) { R = -C.x; }
      if (vT.y > 1.0) { T = -C.y; }
      if (vB.y < 0.0) { B = -C.y; }
      float div = 0.5 * (R - L + T - B);
      gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
    }`,
  curl: `
    precision mediump float; precision mediump sampler2D;
    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uVelocity, vL).y;
      float R = texture2D(uVelocity, vR).y;
      float T = texture2D(uVelocity, vT).x;
      float B = texture2D(uVelocity, vB).x;
      float vorticity = R - L - T + B;
      gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
    }`,
  vorticity: `
    precision highp float; precision highp sampler2D;
    varying vec2 vUv, vL, vR, vT, vB; uniform sampler2D uVelocity, uCurl; uniform float curl, dt;
    void main () {
      float L = texture2D(uCurl, vL).x;
      float R = texture2D(uCurl, vR).x;
      float T = texture2D(uCurl, vT).x;
      float B = texture2D(uCurl, vB).x;
      float C = texture2D(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      force /= length(force) + 0.0001;
      force *= curl * C;
      force.y *= -1.0;
      vec2 vel = texture2D(uVelocity, vUv).xy;
      gl_FragColor = vec4(vel + force * dt, 0.0, 1.0);
    }`,
  pressure: `
    precision mediump float; precision mediump sampler2D;
    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uPressure, uDivergence;
    void main () {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      float divergence = texture2D(uDivergence, vUv).x;
      float pressure = (L + R + B + T - divergence) * 0.25;
      gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
    }`,
  gradientSubtract: `
    precision mediump float; precision mediump sampler2D;
    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uPressure, uVelocity;
    void main () {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      vec2 velocity = texture2D(uVelocity, vUv).xy;
      velocity.xy -= vec2(R - L, T - B);
      gl_FragColor = vec4(velocity, 0.0, 1.0);
    }`,
  // ours, for the scroll: moves a field with the page by dy (a share of the window's height);
  // what scrolls off one edge is gone, and clear water comes in at the other
  carry: `
    precision highp float; precision highp sampler2D;
    varying vec2 vUv; uniform sampler2D uSource; uniform float dy;
    void main () {
      vec2 uv = vUv - vec2(0.0, dy);
      gl_FragColor = uv.y < 0.0 || uv.y > 1.0 ? vec4(0.0) : texture2D(uSource, uv);
    }`,
};

// the library's context setup: half-float textures in the smallest format the GPU can render to
function getWebGLContext (canvas) {
  const params = { alpha: true, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false };
  let gl = canvas.getContext('webgl2', params);
  const isWebGL2 = !!gl;
  if (!isWebGL2) gl = canvas.getContext('webgl', params) || canvas.getContext('experimental-webgl', params);
  if (!gl) return null;
  let halfFloat, supportLinearFiltering;
  if (isWebGL2) {
    gl.getExtension('EXT_color_buffer_float');
    supportLinearFiltering = gl.getExtension('OES_texture_float_linear');
  } else {
    halfFloat = gl.getExtension('OES_texture_half_float');
    supportLinearFiltering = gl.getExtension('OES_texture_half_float_linear');
  }
  const halfFloatTexType = isWebGL2 ? gl.HALF_FLOAT : halfFloat && halfFloat.HALF_FLOAT_OES;
  if (!halfFloatTexType) return null;
  const supportRenderTextureFormat = (internalFormat, format) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, halfFloatTexType, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.deleteFramebuffer(fbo); gl.deleteTexture(texture);
    return ok;
  };
  const getSupportedFormat = (internalFormat, format) => {
    if (supportRenderTextureFormat(internalFormat, format)) return { internalFormat, format };
    if (internalFormat === gl.R16F) return getSupportedFormat(gl.RG16F, gl.RG);
    if (internalFormat === gl.RG16F) return getSupportedFormat(gl.RGBA16F, gl.RGBA);
    return null;
  };
  const formatRGBA = isWebGL2 ? getSupportedFormat(gl.RGBA16F, gl.RGBA) : getSupportedFormat(gl.RGBA, gl.RGBA);
  const formatRG = isWebGL2 ? getSupportedFormat(gl.RG16F, gl.RG) : getSupportedFormat(gl.RGBA, gl.RGBA);
  const formatR = isWebGL2 ? getSupportedFormat(gl.R16F, gl.RED) : getSupportedFormat(gl.RGBA, gl.RGBA);
  if (!formatRGBA || !formatRG || !formatR) return null;
  return { gl, ext: { formatRGBA, formatRG, formatR, halfFloatTexType, supportLinearFiltering: !!supportLinearFiltering } };
}

// Whether the fluid can run here at all, known at once (before the intro), so the page can show
// the still glow from the start instead of swapping it in later. A throwaway context is opened
// and closed again; the mounted fluid opens its own.
export function fluidCanRun() {
  if (reduce || phone) return false;
  const context = getWebGLContext(document.createElement('canvas'));
  if (!context) return false;
  context.gl.getExtension('WEBGL_lose_context')?.loseContext();
  return true;
}

export function mountFluid(canvas, { onFail } = {}) {
  let stopped = false;
  const fail = () => { stopped = true; canvas.remove(); onFail?.(); };
  if (reduce || phone) return fail();
  const context = getWebGLContext(canvas);
  if (!context) return fail();
  const { gl, ext } = context;
  if (!ext.supportLinearFiltering) config.SHADING = false;   // as the library does

  // ---------- programs ----------
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  let P;
  try {
    const vertex = compile(gl.VERTEX_SHADER, baseVertex);
    P = Object.fromEntries(Object.entries(SHADERS).map(([name, src]) => {
      const defines = name === 'advection' && !ext.supportLinearFiltering ? '#define MANUAL_FILTERING\n' : '';
      const program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, defines + src));
      gl.bindAttribLocation(program, 0, 'aPosition');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      const uniforms = {};
      const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) { const u = gl.getActiveUniform(program, i).name; uniforms[u] = gl.getUniformLocation(program, u); }
      return [name, { uniforms, bind: () => gl.useProgram(program) }];
    }));
  } catch (err) { console.warn('fluid: a shader did not compile; showing the still glow instead.', err.message); return fail(); }

  const blit = (() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);
    return (destination) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, destination);
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    };
  })();

  // ---------- framebuffers ----------
  const createFBO = (w, h, internalFormat, format, type, param) => {
    gl.activeTexture(gl.TEXTURE0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return {
      texture, fbo, width: w, height: h,
      attach (id) { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, texture); return id; },
      free () { gl.deleteTexture(texture); gl.deleteFramebuffer(fbo); },
    };
  };
  const createDoubleFBO = (...args) => {
    let fbo1 = createFBO(...args), fbo2 = createFBO(...args);
    return {
      get read () { return fbo1; }, set read (v) { fbo1 = v; },
      get write () { return fbo2; }, set write (v) { fbo2 = v; },
      swap () { [fbo1, fbo2] = [fbo2, fbo1]; },
      free () { fbo1.free(); fbo2.free(); },
    };
  };
  const resizeFBO = (target, ...args) => {
    const fbo = createFBO(...args);
    P.clear.bind();
    gl.uniform1i(P.clear.uniforms.uTexture, target.attach(0));
    gl.uniform1f(P.clear.uniforms.value, 1);
    blit(fbo.fbo);
    target.free();
    return fbo;
  };
  const resizeDoubleFBO = (target, ...args) => {
    target.read = resizeFBO(target.read, ...args);
    target.write.free();
    target.write = createFBO(...args);
    return target;
  };
  const getResolution = (resolution) => {
    let aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (aspectRatio < 1) aspectRatio = 1 / aspectRatio;
    const max = Math.round(resolution * aspectRatio), min = Math.round(resolution);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { width: max, height: min } : { width: min, height: max };
  };

  let level = 0, simWidth, simHeight, dyeWidth, dyeHeight, density, velocity, divergence, curl, pressure;
  const initFramebuffers = () => {
    const simRes = getResolution(LEVELS[level].sim), dyeRes = getResolution(LEVELS[level].dye);
    simWidth = simRes.width; simHeight = simRes.height;
    dyeWidth = dyeRes.width; dyeHeight = dyeRes.height;
    const texType = ext.halfFloatTexType, rgba = ext.formatRGBA, rg = ext.formatRG, r = ext.formatR;
    const filtering = ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;
    density = density ? resizeDoubleFBO(density, dyeWidth, dyeHeight, rgba.internalFormat, rgba.format, texType, filtering)
      : createDoubleFBO(dyeWidth, dyeHeight, rgba.internalFormat, rgba.format, texType, filtering);
    velocity = velocity ? resizeDoubleFBO(velocity, simWidth, simHeight, rg.internalFormat, rg.format, texType, filtering)
      : createDoubleFBO(simWidth, simHeight, rg.internalFormat, rg.format, texType, filtering);
    [divergence, curl, pressure].forEach((t) => t?.free());
    divergence = createFBO(simWidth, simHeight, r.internalFormat, r.format, texType, gl.NEAREST);
    curl = createFBO(simWidth, simHeight, r.internalFormat, r.format, texType, gl.NEAREST);
    pressure = createDoubleFBO(simWidth, simHeight, r.internalFormat, r.format, texType, gl.NEAREST);
  };
  // the canvas is drawn at one pixel per CSS pixel, as theirs is; it follows the window's size
  const resizeCanvas = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width === w && canvas.height === h && density) return;
    canvas.width = w; canvas.height = h;
    initFramebuffers();
  };
  resizeCanvas();

  // ---------- the library's step, splat and render ----------
  const step = (dt) => {
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, simWidth, simHeight);

    P.curl.bind();
    gl.uniform2f(P.curl.uniforms.texelSize, 1 / simWidth, 1 / simHeight);
    gl.uniform1i(P.curl.uniforms.uVelocity, velocity.read.attach(0));
    blit(curl.fbo);

    P.vorticity.bind();
    gl.uniform2f(P.vorticity.uniforms.texelSize, 1 / simWidth, 1 / simHeight);
    gl.uniform1i(P.vorticity.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(P.vorticity.uniforms.uCurl, curl.attach(1));
    gl.uniform1f(P.vorticity.uniforms.curl, config.CURL);
    gl.uniform1f(P.vorticity.uniforms.dt, dt);
    blit(velocity.write.fbo);
    velocity.swap();

    P.divergence.bind();
    gl.uniform2f(P.divergence.uniforms.texelSize, 1 / simWidth, 1 / simHeight);
    gl.uniform1i(P.divergence.uniforms.uVelocity, velocity.read.attach(0));
    blit(divergence.fbo);

    P.clear.bind();
    gl.uniform1i(P.clear.uniforms.uTexture, pressure.read.attach(0));
    gl.uniform1f(P.clear.uniforms.value, config.PRESSURE_DISSIPATION);
    blit(pressure.write.fbo);
    pressure.swap();

    P.pressure.bind();
    gl.uniform2f(P.pressure.uniforms.texelSize, 1 / simWidth, 1 / simHeight);
    gl.uniform1i(P.pressure.uniforms.uDivergence, divergence.attach(0));
    for (let i = 0; i < config.PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(P.pressure.uniforms.uPressure, pressure.read.attach(1));
      blit(pressure.write.fbo);
      pressure.swap();
    }

    P.gradientSubtract.bind();
    gl.uniform2f(P.gradientSubtract.uniforms.texelSize, 1 / simWidth, 1 / simHeight);
    gl.uniform1i(P.gradientSubtract.uniforms.uPressure, pressure.read.attach(0));
    gl.uniform1i(P.gradientSubtract.uniforms.uVelocity, velocity.read.attach(1));
    blit(velocity.write.fbo);
    velocity.swap();

    P.advection.bind();
    gl.uniform2f(P.advection.uniforms.texelSize, 1 / simWidth, 1 / simHeight);
    if (!ext.supportLinearFiltering) gl.uniform2f(P.advection.uniforms.dyeTexelSize, 1 / simWidth, 1 / simHeight);
    const velocityId = velocity.read.attach(0);
    gl.uniform1i(P.advection.uniforms.uVelocity, velocityId);
    gl.uniform1i(P.advection.uniforms.uSource, velocityId);
    gl.uniform1f(P.advection.uniforms.dt, dt);
    gl.uniform1f(P.advection.uniforms.dissipation, config.VELOCITY_DISSIPATION);
    blit(velocity.write.fbo);
    velocity.swap();

    gl.viewport(0, 0, dyeWidth, dyeHeight);
    if (!ext.supportLinearFiltering) gl.uniform2f(P.advection.uniforms.dyeTexelSize, 1 / dyeWidth, 1 / dyeHeight);
    gl.uniform1i(P.advection.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(P.advection.uniforms.uSource, density.read.attach(1));
    gl.uniform1f(P.advection.uniforms.dissipation, config.DENSITY_DISSIPATION);
    blit(density.write.fbo);
    density.swap();
  };

  // transparent over the page (the library's TRANSPARENT mode, without its checkerboard)
  const render = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    const program = config.SHADING ? P.displayShading : P.display;
    program.bind();
    if (config.SHADING) gl.uniform2f(program.uniforms.texelSize, 1 / gl.drawingBufferWidth, 1 / gl.drawingBufferHeight);
    gl.uniform1f(program.uniforms.opacity, config.OPACITY);
    gl.uniform1i(program.uniforms.uTexture, density.read.attach(0));
    blit(null);
  };

  // x, y in CSS pixels from the canvas's top left; dx, dy as the library takes them
  const splat = (x, y, dx, dy, color) => {
    // render() leaves blending on. The library's ink always had alpha 1, so blending into it did
    // nothing; ours carries the ink's amount in alpha, and blending would eat its colour.
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, simWidth, simHeight);
    P.splat.bind();
    gl.uniform1i(P.splat.uniforms.uTarget, velocity.read.attach(0));
    gl.uniform1f(P.splat.uniforms.aspectRatio, canvas.width / canvas.height);
    gl.uniform2f(P.splat.uniforms.point, x / canvas.clientWidth, 1 - y / canvas.clientHeight);
    gl.uniform4f(P.splat.uniforms.color, dx, -dy, 0, 0);
    gl.uniform1f(P.splat.uniforms.radius, config.SPLAT_RADIUS / 100);
    blit(velocity.write.fbo);
    velocity.swap();

    gl.viewport(0, 0, dyeWidth, dyeHeight);
    gl.uniform1i(P.splat.uniforms.uTarget, density.read.attach(0));
    gl.uniform4f(P.splat.uniforms.color, color.r, color.g, color.b, color.a);
    blit(density.write.fbo);
    density.swap();
  };

  // ---------- ours: scrolling carries the ink with the page ----------
  // Every field moves with the content, so the ink stays on its spot in the page. The screen's
  // top and bottom are the walls the fluid runs into wherever they are on the page.
  let lastScroll = scrollY, scrollMoved = 0;
  addEventListener('scroll', () => { scrollMoved += scrollY - lastScroll; lastScroll = scrollY; }, { passive: true });
  const scrolled = (dy) => {   // dy: how far the page moved this frame, as a share of the window's height
    gl.disable(gl.BLEND);
    P.carry.bind();
    gl.uniform1f(P.carry.uniforms.dy, dy);
    for (const [field, w, h] of [[velocity, simWidth, simHeight], [pressure, simWidth, simHeight], [density, dyeWidth, dyeHeight]]) {
      gl.viewport(0, 0, w, h);
      gl.uniform1i(P.carry.uniforms.uSource, field.read.attach(0));
      blit(field.write.fbo);
      field.swap();
    }
    mouse.sy -= dy * canvas.clientHeight;   // where the mouse last stroked has moved with the page
  };

  // ---------- input ----------
  // As the library and advanced.team take it (the mouse stirs from anywhere in the window, 5x the
  // pixels it moved; fingers stir where they touch, 8x), with two changes of ours:
  //   - the mouse is followed against the ink, not the screen: the ink rides with the page, so
  //     scrolling slides the cursor through it, and that stirs it like moving the mouse would.
  //     (A finger that scrolls moves with the page, so for fingers the screen is what counts.)
  //   - each frame's path, from where the last stroke landed to the pointer, is filled with
  //     strokes spaced about one stroke apart, instead of one stroke at the end of it: one per
  //     frame leaves a beaded trail when the hand is fast or the page is scrolling.
  // sx, sy: where the pointer's last stroke landed, in screen pixels (moved along by the scroll)
  const pointer = (gain) => ({ id: -1, x: 0, y: 0, sx: 0, sy: 0, known: false, down: false, gain, color: generateColor() });
  const mouse = pointer(5);
  mouse.down = true;
  const pointers = [mouse];
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const place = (p, x, y) => { p.x = x; p.y = y; if (!p.known) { p.sx = x; p.sy = y; p.known = true; } };
  addEventListener('mousemove', (e) => place(mouse, ...local(e)), { passive: true });
  // the cursor left the window: when it comes back, it starts afresh instead of drawing a line
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) mouse.known = false; }, { passive: true });
  addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      let p = pointers.find((q) => q !== mouse && !q.down);
      if (!p) pointers.push(p = pointer(8));
      Object.assign(p, { id: t.identifier, down: true, known: false, color: generateColor() });
      place(p, ...local(t));
    }
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) { const p = pointers.find((q) => q.id === t.identifier && q.down); if (p) place(p, ...local(t)); }
  }, { passive: true });
  const lift = (e) => { for (const t of e.changedTouches) for (const p of pointers) if (p !== mouse && t.identifier === p.id) { p.down = false; p.known = false; } };
  addEventListener('touchend', lift, { passive: true });
  addEventListener('touchcancel', lift, { passive: true });

  let lastColorChangeTime = Date.now();
  const input = () => {
    const gap = Math.sqrt(config.SPLAT_RADIUS / 100) * canvas.clientHeight * 0.6;   // about a stroke's width
    for (const p of pointers) {
      if (!p.down || !p.known) continue;
      const mx = p.x - p.sx, my = p.y - p.sy, len = Math.hypot(mx, my);
      if (len < 0.5) continue;
      const n = Math.min(16, Math.ceil(len / gap));
      for (let k = 1; k <= n; k++) splat(p.sx + mx * k / n, p.sy + my * k / n, mx * p.gain, my * p.gain, p.color);
      p.sx = p.x; p.sy = p.y;
    }
    if (lastColorChangeTime + 100 < Date.now()) {   // a new blue for every stroke, every 0.1 s
      lastColorChangeTime = Date.now();
      for (const p of pointers) p.color = generateColor();
    }
  };

  // ---------- the loop ----------
  // One library step (0.016 s) per frame, as theirs runs. Paused while the tab is hidden.
  // Timing: ~90 frames are measured once the page has finished its own start-up work (the
  // formulas); the median decides, stepping the grids down and finally handing over to the glow.
  let frames = [], timing = false, last = performance.now();
  Promise.resolve(window.omcMath).then(() => { timing = true; });
  const judge = (ms) => {
    if (!timing) return;
    frames.push(ms);
    if (frames.length < 90) return;
    const median = frames.sort((a, b) => a - b)[frames.length >> 1];
    frames = [];
    if (median < 22) { timing = false; return; }
    if (level < LEVELS.length - 1) { level++; initFramebuffers(); }
    else fail();
  };
  new ResizeObserver(resizeCanvas).observe(canvas);
  const update = (now) => {
    if (stopped) return;
    requestAnimationFrame(update);
    const ms = now - last;
    last = now;
    if (document.hidden) { scrollMoved = 0; return; }
    judge(ms);
    if (scrollMoved) { scrolled(scrollMoved / canvas.clientHeight); scrollMoved = 0; }
    input();
    step(0.016);
    render();
  };
  requestAnimationFrame(update);
  canvas.classList.add('on');
  if (new URLSearchParams(location.search).has('tune')) tunePanel();
}
