const assert = require('assert');
const D = require('../src/lib-data.js');
const L = require('../src/lib-story.js');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
t('история есть у каждой детали справочника', () => {
  D.COMPONENTS.forEach((c) => assert(L.STORY[c.type], 'нет истории: ' + c.type));
});
t('структура записи', () => {
  Object.entries(L.STORY).forEach(([k, s]) => {
    assert(D.COMPONENTS.some((c) => c.type === k), 'лишний ключ ' + k);
    assert(s.analogy && s.analogy.title && s.analogy.text.length > 60, k + ' аналогия');
    assert(Array.isArray(s.history) && s.history.length >= 1 && s.history.every((h) => h.length === 2 && h[0] && h[1].length > 20), k + ' история');
    assert(s.facts.length >= 2 && s.quirks.length >= 2, k + ' факты/особенности');
    if (s.anim2) assert(L.ANIM_NAMES.includes(s.anim2), k + ' анимация ' + s.anim2);
  });
});
t('ключевые детали имеют анимацию-аналогию', () => {
  ['battery', 'resistor', 'capacitor', 'diode', 'zener', 'inductor', 'npn'].forEach((k) => assert(L.STORY[k].anim2, k));
});
console.log(n + ' passed');
