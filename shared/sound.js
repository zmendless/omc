// Small interface sounds (Kenney "Interface Sounds", CC0; see sounds/LICENSE.txt).
// On by default; the speaker toggle in the bar turns them off, and the choice is remembered
// on this device. Browsers only allow audio after a tap, so the sounds are fetched and decoded
// on the first one, and anything before that stays silent. Everything is quiet, so it reads as
// feel rather than noise:
//   - joining, switching a tab: join, select
//   - picking a grade: grade (a short glass ding) for 9 to 12, the ones that can join; tick for another school
//   - other buttons: pop
//   - sliders, and drags in the demos: a detent tick on every step (the demos send `snap`)
//   - the chat, when the visitor replays it: a bubble as each message lands
const FILES = { tick: 'tick', select: 'select', join: 'join', pop: 'pop', detent: 'detent', grade: 'grade', bubble: 'bubble' };
const VOLUME = { tick: 0.14, select: 0.16, join: 0.22, pop: 0.16, detent: 0.1, grade: 0.16, bubble: 0.14 };
const GAP = { detent: 60 };   // ms before the same sound may ring again; sliders step fast
const KEY = 'omc-sound';

let ctx, buffers = {}, loading;
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch {}

function start() {
  if (loading) return loading;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return (loading = Promise.resolve());
  ctx = new AC();
  loading = Promise.all(Object.entries(FILES).map(async ([name, file]) => {
    try {
      const res = await fetch(new URL(`./sounds/${file}.mp3`, import.meta.url));
      buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
    } catch { /* a missing sound just stays quiet */ }
  }));
  return loading;
}

const last = {};
export function play(name) {
  if (!on || !ctx || !buffers[name]) return;
  if (ctx.state === 'suspended') ctx.resume();
  const now = performance.now();
  if (now - (last[name] || 0) < (GAP[name] ?? 45)) return;   // quick repeats ring once
  last[name] = now;
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  gain.gain.value = VOLUME[name] ?? 0.3;
  src.buffer = buffers[name];
  src.connect(gain).connect(ctx.destination);
  src.start();
}

function setOn(v, btn) {
  on = v;
  try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {}
  if (btn) {
    btn.setAttribute('aria-pressed', String(v));
    btn.setAttribute('aria-label', v ? 'sesi kapat' : 'sesi aç');
  }
}

export function wireSound() {
  const btn = document.querySelector('.sound-toggle');
  if (btn) {
    btn.hidden = false;
    setOn(on, btn);
    btn.addEventListener('click', () => { setOn(!on, btn); if (on) start().then(() => play('tick')); });
  }
  // the first tap anywhere unlocks audio
  addEventListener('pointerdown', () => start(), { once: true, capture: true });
  addEventListener('keydown', () => start(), { once: true, capture: true });

  // what makes which sound: decided here, by what was touched, so the demos need no changes
  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('button, a, [role="radio"], [role="tab"]');
    if (!t || t === btn) return;
    if (t.matches('.btn-join')) play('join');
    else if (t.matches('.grades [data-v="9"], .grades [data-v="10"], .grades [data-v="11"], .grades [data-v="12"]')) play('grade');
    else if (t.matches('[role="radio"]')) play('tick');
    else if (t.matches('[role="tab"]')) play('select');
    else if (t.matches('button, .btn')) play('pop');
  });
  // sliders and drags: a tick per step
  document.addEventListener('input', (e) => { if (e.target.type === 'range') play('detent'); });
  document.addEventListener('snap', () => play('detent'));
  document.addEventListener('chat-message', () => play('bubble'));
}
