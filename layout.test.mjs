import assert from 'node:assert/strict';
import { divide, openParts, overlaps } from './src/layout.js';
const rect = { x: 0.05, y: 0.05, w: 5.1, h: 2.7 }, holes = [{ x: 3.2, y: 1, w: 1.3, h: 1.2 }, { x: 0.6, y: 0.05, w: 0.95, h: 2 }];
for (let seed = 1; seed <= 500; seed++) {
  const p = { x: 0.1 + (seed * 37 % 500) / 100, y: 0.1 + (seed * 13 % 260) / 100 };
  const a = divide(rect, p, { seed, holes }), b = divide(rect, p, { seed, holes });
  assert.deepEqual(a, b);                                                        // same touch, same drawing
  const area = a.cells.reduce((s, c) => s + c.w * c.h, 0);
  assert.ok(Math.abs(area - rect.w * rect.h) < 1e-6);                            // cells tile the wall
  for (let i = 0; i < a.cells.length; i++) for (let j = 0; j < i; j++) assert.ok(!overlaps(a.cells[i], a.cells[j]));
  for (const c of a.cells) if (c.colour !== undefined) assert.ok(!holes.some(h => overlaps(c, h)));  // no colour on windows
  for (const cut of a.cuts) for (const [s0, s1] of openParts(cut, holes)) {      // no line on windows
    const m = (s0 + s1) / 2, x = cut.x0 + (cut.x1 - cut.x0) * m, y = cut.y0 + (cut.y1 - cut.y0) * m;
    assert.ok(!holes.some(h => x > h.x + 1e-3 && x < h.x + h.w - 1e-3 && y > h.y + 1e-3 && y < h.y + h.h - 1e-3));
  }
}
console.log('layout ok: 500 touches');
