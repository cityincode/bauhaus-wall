// The rule: divide each rectangle, colour two cells.
// Pure layout, in wall metres with the origin at the bottom left. No three.js in here.
export const MIN = 0.2;            // no cell gets narrower than this
const SPEED = 1.7;                 // metres of line per second

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EPS = 1e-4;
export const overlaps = (a, b) =>
  a.x < b.x + b.w - EPS && a.x + a.w > b.x + EPS && a.y < b.y + b.h - EPS && a.y + a.h > b.y + EPS;

// The parts of a straight cut that stay on the wall, as [from, to] fractions of its length.
export function openParts(cut, holes) {
  const vertical = Math.abs(cut.x1 - cut.x0) < EPS;
  const from = vertical ? cut.y0 : cut.x0, to = vertical ? cut.y1 : cut.x1, at = vertical ? cut.x0 : cut.y0;
  const len = to - from;
  if (Math.abs(len) < EPS) return [];
  const blocked = [];
  for (const h of holes) {
    const [side, size, lo, hi] = vertical ? [h.x, h.w, h.y, h.y + h.h] : [h.y, h.h, h.x, h.x + h.w];
    if (at <= side + EPS || at >= side + size - EPS) continue;
    const a = (lo - from) / len, b = (hi - from) / len;
    blocked.push([Math.max(0, Math.min(a, b)), Math.min(1, Math.max(a, b))]);
  }
  blocked.sort((p, q) => p[0] - q[0]);
  const open = []; let s = 0;
  for (const [a, b] of blocked) { if (b <= a) continue; if (a > s + EPS) open.push([s, a]); s = Math.max(s, b); }
  if (s < 1 - EPS) open.push([s, 1]);
  return open;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const duration = len => 0.35 + Math.abs(len) / SPEED;

// Split one rectangle again and again. Each cut starts at the end nearest the touch.
function split(rect, touch, depth, t, r, cuts, leaves) {
  const wide = rect.w >= rect.h, long = wide ? rect.w : rect.h;
  if (depth === 0 || long < MIN * 2 || (depth < 2 && r() < 0.22)) { leaves.push({ ...rect, t }); return; }
  const ratio = [0.5, 0.5, 0.38, 0.62, 0.25, 0.75][Math.floor(r() * 6)];
  const d = clamp(long * ratio, MIN, long - MIN);
  let a, b, cut;
  if (wide) {
    const x = rect.x + d, up = Math.abs(rect.y - touch.y) <= Math.abs(rect.y + rect.h - touch.y);
    cut = { x0: x, x1: x, y0: up ? rect.y : rect.y + rect.h, y1: up ? rect.y + rect.h : rect.y };
    a = { x: rect.x, y: rect.y, w: d, h: rect.h }; b = { x, y: rect.y, w: rect.w - d, h: rect.h };
  } else {
    const y = rect.y + d, right = Math.abs(rect.x - touch.x) <= Math.abs(rect.x + rect.w - touch.x);
    cut = { y0: y, y1: y, x0: right ? rect.x : rect.x + rect.w, x1: right ? rect.x + rect.w : rect.x };
    a = { x: rect.x, y: rect.y, w: rect.w, h: d }; b = { x: rect.x, y, w: rect.w, h: rect.h - d };
  }
  cut.t = t; cut.dur = duration(wide ? rect.h : rect.w);
  cuts.push(cut);
  const next = t + cut.dur * 0.62;
  split(a, touch, depth - 1, next + r() * 0.2, r, cuts, leaves);
  split(b, touch, depth - 1, next + r() * 0.2, r, cuts, leaves);
}

// Touch a rectangle at a point. Returns the cuts, the new cells and which of them take colour.
export function divide(rect, point, { seed = 1, depth = 3, holes = [], colours = 4, last = -1 } = {}) {
  const r = rng(seed);
  const p = {
    x: rect.w < MIN * 2 ? null : clamp(point.x, rect.x + MIN, rect.x + rect.w - MIN),
    y: rect.h < MIN * 2 ? null : clamp(point.y, rect.y + MIN, rect.y + rect.h - MIN),
  };
  if (p.x === null && p.y === null) return null;
  const from = { x: p.x ?? point.x, y: p.y ?? point.y }, cuts = [];
  const add = (x0, y0, x1, y1) => cuts.push({ x0, y0, x1, y1, t: 0, dur: duration(Math.abs(x1 - x0) + Math.abs(y1 - y0)) });
  // the first cuts leave the fingertip and run to the edges of the rectangle
  if (p.x !== null) { add(p.x, from.y, p.x, rect.y); add(p.x, from.y, p.x, rect.y + rect.h); }
  if (p.y !== null) { add(from.x, p.y, rect.x, p.y); add(from.x, p.y, rect.x + rect.w, p.y); }
  const xs = p.x === null ? [[rect.x, rect.w]] : [[rect.x, p.x - rect.x], [p.x, rect.x + rect.w - p.x]];
  const ys = p.y === null ? [[rect.y, rect.h]] : [[rect.y, p.y - rect.y], [p.y, rect.y + rect.h - p.y]];
  const cells = []; let colour = last;
  for (const [x, w] of xs) for (const [y, h] of ys) {
    const leaves = [];
    split({ x, y, w, h }, from, depth, 0.45 + r() * 0.3, r, cuts, leaves);
    const free = leaves.filter(c => !holes.some(o => overlaps(c, o)));
    // a rectangle cut into enough cells colours two, a small one colours one
    const want = leaves.length >= 5 ? 2 : leaves.length >= 2 ? 1 : 0;
    for (let i = 0; i < want && free.length; i++) {
      const c = free.splice(Math.floor(r() * free.length), 1)[0];
      colour = (colour + 1 + (r() < 0.25 ? 1 : 0)) % colours;
      c.colour = colour; c.lined = i === 0;
    }
    cells.push(...leaves);
  }
  const end = Math.max(...cuts.map(c => c.t + c.dur));
  cells.filter(c => c.colour !== undefined).forEach((c, i) => {
    c.fillAt = end * 0.72 + i * 0.16;
    c.side = c.w >= c.h ? (c.x + c.w / 2 > from.x ? 0 : 1) : (c.y + c.h / 2 > from.y ? 2 : 3);
  });
  return { cuts, cells, last: colour, end };
}
