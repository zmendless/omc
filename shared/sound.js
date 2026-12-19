// Each note has a starting frequency, duration in ms, peak level, ending
// frequency and delay. A shorter overtone gives the soft mallet attack.
const sounds = {
  tick:   [[920, 48, .075, 690]],
  detent: [[760, 32, .047, 560]],
  pop:    [[510, 88, .105, 300]],
  select: [[440, 105, .09, 494], [740, 110, .054, 740, 28]],
  grade:  [[659, 235, .092], [988, 175, .046, 988, 12]],
  join:   [[494, 230, .09], [659, 255, .085, 659, 61], [988, 310, .065, 988, 126]],
  bubble: [[395, 119, .084, 785]],
};
const KEY = 'omc-sound';
let ctx, output;
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch {}

function start() {
  if (!on) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    if (!ctx) {
      ctx = new AC();
      output = ctx.createGain();
      output.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { /* Audio may be blocked by browser settings. */ }
}

function note(at, rate, hz, ms, level, end = hz, delay = 0) {
  const time = at + delay / 1000;
  for (const ratio of [1, 2.76]) {
    const fundamental = ratio === 1;
    const duration = ms / 1000 * (fundamental ? 1 : .34);
    const tone = ctx.createOscillator();
    const envelope = ctx.createGain();
    tone.frequency.setValueAtTime(hz * rate * ratio, time);
    tone.frequency.exponentialRampToValueAtTime(end * rate * ratio, time + duration * .55);
    const gain = envelope.gain;
    gain.setValueAtTime(0, time);
    gain.linearRampToValueAtTime(level * (fundamental ? 1 : .16), time + .002);
    gain.exponentialRampToValueAtTime(.0001, time + duration);
    gain.linearRampToValueAtTime(0, time + duration + .002);
    tone.connect(envelope).connect(output);
    tone.start(time);
    tone.stop(time + duration + .003);
  }
}

const last = {};
export function play(name, rate = 1) {
  if (!on || !output || !sounds[name]) return;
  const now = performance.now();
  if (now - last[name] < (name === 'detent' ? 65 : 45)) return;
  last[name] = now;
  const at = ctx.currentTime;
  for (const params of sounds[name]) note(at, rate, ...params);
}

function setOn(v, btn) {
  on = v;
  if (output) output.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, .004);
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
    btn.addEventListener('click', () => { setOn(!on, btn); if (on) { start(); play('tick'); } });
  }
  // the first tap anywhere unlocks audio
  addEventListener('pointerdown', start, { capture: true });
  addEventListener('keydown', start, { capture: true });

  // what makes which sound: decided here, by what was touched, so the demos need no changes
  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('button, a, [role="radio"], [role="tab"]');
    if (!t || t === btn) return;
    if (t.matches('.btn-join')) play('join');
    else if (t.matches('.grades [data-v="9"], .grades [data-v="10"], .grades [data-v="11"], .grades [data-v="12"]')) play('grade', [1, 1.122, 1.189, 1.498][Number(t.dataset.v) - 9]);
    else if (t.matches('[role="radio"]')) play('tick');
    else if (t.matches('[role="tab"]')) play('select');
    else if (t.matches('button, .btn')) play('pop');
  });
  // sliders and drags: a tick per step
  // Capture before demos emit their own snap for the same input.
  document.addEventListener('input', ({ target }) => {
    if (target.type !== 'range') return;
    const min = Number(target.min);
    const span = Number(target.max || 100) - min;
    const position = span > 0 ? (target.valueAsNumber - min) / span : .5;
    play('detent', 2 ** (position - .5));
  }, true);
  document.addEventListener('snap', () => play('detent'));
  document.addEventListener('chat-message', () => play('bubble'));
}
