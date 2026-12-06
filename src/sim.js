/*
 * Симуляция во времени (обратный метод Эйлера) и запись осциллограмм.
 * Нужна для цепей с конденсаторами, катушками и генератором.
 * Работает в браузере (window.Sim) и в Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const N = 2000; // точек на экран осциллографа

  class Sim {
    constructor(Solver) {
      this.S = Solver;
      this.window = 0.1; // длительность экрана, с
      this.reset();
    }

    get dt() { return this.window / N; }

    reset() {
      this.t = 0;
      this.caps = new Map();
      this.inds = new Map();
      this.dig = new Map(); // цифровое состояние: таймер 555, вентили, триггеры
      this.clearTraces();
      this.avgI = new Map();
      this.avgB = new Map();
      this.rep = null;
    }

    clearTraces() { this.traces = new Map(); }

    setWindow(w) {
      if (w === this.window) return;
      this.window = w;
      this.clearTraces();
    }

    opts(t) { return { t: t === undefined ? this.t : t, dt: this.dt, state: { caps: this.caps, inds: this.inds, dig: this.dig } }; }

    // расчёт без продвижения времени
    peek(items, wires) {
      this.rep = this.S.analyze(items, wires, this.opts());
      return this.rep;
    }

    step(items, wires) {
      const rep = this.S.analyze(items, wires, this.opts());
      const comps = rep.sim.comps, a = Math.min(1, this.dt / (this.window / 8));
      const alive = new Set();
      for (const it of items) {
        const c = comps[it.id];
        alive.add(it.id);
        if (it.type === 'capacitor') this.caps.set(it.id, c.v);
        else if (it.type === 'inductor') this.inds.set(it.id, c.i);
        else if (it.type === 'voltmeter') this._push(it.id, c.v);
        else if (c && c.dnext) this.dig.set(it.id, c.dnext);
        if (c && it.type === 'motor') { // скорость со знаком: направление вращения
          this.avgB.set(it.id, (1 - a) * (this.avgB.get(it.id) || 0) + a * (c.speed || 0));
          this.avgI.set(it.id, (1 - a) * (this.avgI.get(it.id) || 0) + a * Math.abs(c.i));
        } else if (c && (it.type === 'led' || it.type === 'lamp' || it.type === 'buzzer')) {
          this.avgI.set(it.id, (1 - a) * (this.avgI.get(it.id) || 0) + a * Math.abs(c.i));
          this.avgB.set(it.id, (1 - a) * (this.avgB.get(it.id) || 0) + a * (c.brightness || 0));
        } else if (c && Number.isFinite(c.i)) {
          this.avgI.set(it.id, (1 - a) * (this.avgI.get(it.id) || 0) + a * Math.abs(c.i));
        }
      }
      for (const id of [...this.caps.keys()]) if (!alive.has(id)) this.caps.delete(id);
      for (const id of [...this.inds.keys()]) if (!alive.has(id)) this.inds.delete(id);
      for (const id of [...this.dig.keys()]) if (!alive.has(id)) this.dig.delete(id);
      for (const id of [...this.traces.keys()]) if (!alive.has(id)) this.traces.delete(id);
      this.t += this.dt;
      this.rep = rep;
      return rep;
    }

    // продвинуть модельное время на dtSim секунд (но не более maxSteps шагов)
    advance(items, wires, dtSim, maxSteps = 60) {
      const n = Math.max(1, Math.min(maxSteps, Math.round(dtSim / this.dt)));
      for (let k = 0; k < n; k++) this.step(items, wires);
      return this.rep;
    }

    _push(id, v) {
      let tr = this.traces.get(id);
      if (!tr) { tr = { buf: new Float32Array(N), len: 0, head: 0 }; this.traces.set(id, tr); }
      tr.buf[tr.head] = v;
      tr.head = (tr.head + 1) % N;
      if (tr.len < N) tr.len++;
    }

    // значения в порядке времени (старые → новые)
    series(id) {
      const tr = this.traces.get(id);
      if (!tr) return [];
      const out = new Array(tr.len);
      const start = tr.len < N ? 0 : tr.head;
      for (let k = 0; k < tr.len; k++) out[k] = tr.buf[(start + k) % N];
      return out;
    }

    max(id) { const s = this.series(id); return s.length ? Math.max(...s) : 0; }
    min(id) { const s = this.series(id); return s.length ? Math.min(...s) : 0; }
  }

  Sim.N = N;
  return Sim;
});
