/*
 * Общий прогресс всех режимов: сколько пройдено, звёзды, опыт, монеты.
 * Чистые функции (тестируются в Node): читают то, что режимы сами пишут в localStorage.
 */
(function (root) {
  'use strict';
  const PUZZLE_KEY = 'sobery-skhemu-v1', PUZZLES = 43;
  const parse = (get, k) => { try { const v = JSON.parse(get(k)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const vals = (o) => Object.values(o || {});

  // get(key) -> строка из хранилища; totals — сколько всего заданий в каждом режиме
  function summary(get, totals) {
    totals = totals || {};
    const les = parse(get, 'ea_progress_v1').done || {}, camp = parse(get, 'ea_camp_v1'), rp = parse(get, 'ea_repair_v1'), mm = parse(get, 'ea_mm_v1'), pz = parse(get, PUZZLE_KEY).done || {}, quiz = parse(get, 'ea_quiz_v1').topics || {};
    const count = (o) => vals(o).filter(Boolean).length, sum = (a) => a.reduce((s, x) => s + (+x || 0), 0);
    const sec = {
      lessons: { done: count(les), total: totals.lessons || 0 },
      tests: { done: vals(quiz).filter((r) => r && r.passed).length, total: totals.tests || 0 },
      repair: { done: Object.keys(rp.done || {}).length, total: totals.repair || 0 },
      meter: { done: count(mm.done), total: totals.meter || 0 },
      puzzle: { done: count(pz), total: PUZZLES },
    };
    const stars = sum(vals(camp.k)) + sum(vals(rp.done).map((r) => r && r.stars)) + sum(vals(pz));
    return { sec, stars, coins: rp.coins === undefined ? 50 : rp.coins, diag: (rp.stats && rp.stats.diag) || 0 };
  }
  const puzzleXP = (get) => { const d = vals(parse(get, PUZZLE_KEY).done || {}).filter(Boolean); return { now: d.reduce((a, s) => a + 10 + 5 * Math.min(3, +s || 0), 0), max: PUZZLES * 25 }; };
  const meterXP = (get, total) => { const n = vals(parse(get, 'ea_mm_v1').done || {}).filter(Boolean).length; return { now: n * 15, max: (total || n) * 15 }; };

  const get = (k) => { try { return root.localStorage.getItem(k); } catch (e) { return null; } };
  const api = { PUZZLE_KEY, PUZZLES, summary, puzzleXP, meterXP, get };
  root.Progress = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
