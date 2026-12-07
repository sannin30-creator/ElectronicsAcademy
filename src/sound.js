/*
 * Звук (Web Audio): зуммер, щелчок выключателя, треск при замыкании, взрыв, гул мотора.
 * AudioContext создаётся только после первого действия пользователя (требование браузера).
 * Sound.state() нужен тестам: звук нельзя «услышать» в автотесте, но можно проверить, что он включён.
 */
(function (root) {
  'use strict';
  let ctx = null, master = null, buzzOsc = null, buzzGain = null, motorOsc = null, motorGain = null, crackleT = 0;
  let enabled = true;
  try { enabled = localStorage.getItem('ea_sound') !== '0'; } catch (e) { /* нет хранилища */ }
  const want = { buzz: 0, motor: 0, short: 0 };

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = enabled ? 0.25 : 0; master.connect(ctx.destination);
      buzzOsc = ctx.createOscillator(); buzzOsc.type = 'square'; buzzOsc.frequency.value = 1800;
      buzzGain = ctx.createGain(); buzzGain.gain.value = 0; buzzOsc.connect(buzzGain); buzzGain.connect(master); buzzOsc.start();
      motorOsc = ctx.createOscillator(); motorOsc.type = 'sawtooth'; motorOsc.frequency.value = 60;
      motorGain = ctx.createGain(); motorGain.gain.value = 0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
      motorOsc.connect(lp); lp.connect(motorGain); motorGain.connect(master); motorOsc.start();
    } catch (e) { ctx = null; }
    return ctx;
  }
  function noise(dur, vol, freq) {
    if (!ensure() || !enabled) return;
    const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master); src.start();
  }
  // короткая нота с огибающей: freq, длительность, тип волны, громкость, «скольжение» до freq2, задержка
  function tone(freq, dur, type, vol, freq2, delay) {
    if (!ensure() || !enabled) return;
    const t0 = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (freq2) o.frequency.exponentialRampToValueAtTime(freq2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  // звуковые эффекты интерфейса и игры: name → набор нот и шумов
  const SFX = {
    tick() { tone(1400, 0.04, 'square', 0.05); },
    snap() { noise(0.05, 0.9, 2500); tone(300, 0.05, 'square', 0.12); },
    screw() { for (let k = 0; k < 4; k++) { noise(0.03, 0.5, 4000); tone(500 + k * 40, 0.04, 'square', 0.05, 0, k * 0.045); } },
    probe() { tone(900, 0.07, 'sine', 0.2); },
    beep() { tone(2000, 0.13, 'square', 0.12); },
    ok() { tone(660, 0.1, 'triangle', 0.25); tone(990, 0.16, 'triangle', 0.25, 0, 0.09); },
    win() { [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.22, 'triangle', 0.28, 0, k * 0.1)); tone(1319, 0.5, 'sine', 0.2, 0, 0.42); },
    bad() { tone(220, 0.22, 'sawtooth', 0.2, 140); },
    coin() { tone(1319, 0.07, 'square', 0.12); tone(1760, 0.22, 'square', 0.12, 0, 0.07); },
    solder() { noise(0.55, 0.5, 6000); },
    power() { tone(80, 0.25, 'sine', 0.35, 220); noise(0.06, 0.8, 1500); },
    off() { tone(220, 0.2, 'sine', 0.25, 70); },
    pop() { noise(0.12, 1.1, 1800); tone(180, 0.1, 'square', 0.15, 60); },
    rank() { [392, 523, 659, 784, 1047, 1319].forEach((f, k) => tone(f, 0.25, 'triangle', 0.25, 0, k * 0.08)); },
  };
  const Sound = {
    sfx(name) { try { if (SFX[name]) SFX[name](); } catch (e) { /* звук не критичен */ } },
    // первый жест пользователя «разблокирует» звук
    unlock() { ensure(); },
    click() { noise(0.04, 0.8, 3000); },
    boom() { noise(0.7, 1.4, 700); },
    update(w) {
      want.buzz = w.buzz ? 1 : 0; want.motor = w.motor || 0; want.short = w.short ? 1 : 0;
      if (!ctx) return;
      const t = ctx.currentTime, on = enabled;
      buzzGain.gain.setTargetAtTime(on && want.buzz ? 0.35 : 0, t, 0.01);
      motorGain.gain.setTargetAtTime(on ? Math.min(0.5, want.motor * 0.5) : 0, t, 0.08);
      motorOsc.frequency.setTargetAtTime(40 + 80 * Math.min(1.3, want.motor), t, 0.1);
      if (on && want.short && t - crackleT > 0.09) { crackleT = t; noise(0.05, 0.6, 5000); }
    },
    setEnabled(v) {
      enabled = !!v;
      try { localStorage.setItem('ea_sound', enabled ? '1' : '0'); } catch (e) { /* не критично */ }
      if (master) master.gain.value = enabled ? 0.25 : 0;
      if (enabled) ensure();
    },
    isEnabled() { return enabled; },
    state() { return { enabled, started: !!ctx, buzz: want.buzz, motor: want.motor, short: want.short }; },
  };
  root.Sound = Sound;
  // тихий «тик» при нажатии на любую кнопку интерфейса (кроме рабочего поля)
  root.addEventListener('click', (e) => { const t = e.target && e.target.closest && e.target.closest('button, .btn'); if (t && !t.disabled && !t.closest('#work')) Sound.sfx('tick'); }, true);
  ['pointerdown', 'keydown'].forEach((ev) => root.addEventListener(ev, () => Sound.unlock(), { once: true, capture: true }));
})(typeof self !== 'undefined' ? self : this);
