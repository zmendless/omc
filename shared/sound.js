// Small interface sounds (Kenney "Interface Sounds", CC0; see sounds/LICENSE.txt).
// On by default; the speaker toggle in the bar turns them off, and the choice is remembered
// on this device. Browsers only allow audio after a tap, so the sounds are fetched and decoded
// on the first one, and anything before that stays silent. Only deliberate choices make a
// sound (joining, picking a grade, switching a tab), and quietly: ordinary buttons, sliders
// and the chat stay silent, because constant clicks read as noise.
const FILES = { tick: 'tick', select: 'select', join: 'join' };
const VOLUME = { tick: 0.14, select: 0.16, join: 0.22 };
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
  if (now - (last[name] || 0) < 45) return;   // quick repeats ring once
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
    else if (t.matches('[role="radio"]')) play('tick');
    else if (t.matches('[role="tab"]')) play('select');
  });
}
