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
  const Sound = {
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
  ['pointerdown', 'keydown'].forEach((ev) => root.addEventListener(ev, () => Sound.unlock(), { once: true, capture: true }));
})(typeof self !== 'undefined' ? self : this);
