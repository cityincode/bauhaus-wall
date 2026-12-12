// The film, shot by shot. Times in seconds, distances in metres.
const S = (a, b, t) => { const f = Math.min(1, Math.max(0, (t - a) / (b - a))); return f * f * f * (f * (f * 6 - 15) + 10); };
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
const FIRST = [1.98, 1.52];

// a fingertip comes in, meets the wall square on at `at`, rests, and leaves
function reach(p, side, [x, y], at, t, off = [0.35, -0.55, 0.5]) {
  const inn = 1 - S(at - 1.1, at - 0.25, t), out = S(at + 0.45, at + 1.3, t), k = Math.max(inn, out);
  if (t < at - 1.1 || t > at + 1.3) return null;
  const push = 0.06 * (1 - S(at - 0.3, at, t)) + 0.06 * S(at + 0.3, at + 0.5, t);
  return p(side, x + off[0] * k, y + off[1] * k, 0.008 + push + off[2] * k);
}
const drawn = [[-1, 'back', ...FIRST]];
const WIDE = { eye: [-0.15, 1.5, 2.3], look: [-0.15, 1.28, -3.29] };

export const SHOTS = {
  touch: {
    room: 'open_studio', duration: 8.6, fov: 0.9,
    camera: t => {
      const near = { eye: [-0.62, 1.64, -2.84], look: [-1.08, 1.49, -3.29] }, a = S(-0.6, 2.2, t), b = S(3.0, 8.0, t);
      const eye = mix(mix([0.1, 1.55, 0.4], near.eye, a), WIDE.eye, b), look = mix(mix([-0.6, 1.4, -3.29], near.look, a), WIDE.look, b);
      return { eye, look };
    },
    hand: (t, p) => { const tip = reach(p, 'back', FIRST, 2.5, t); return tip && { tip, fingers: [-0.45, 0.6, -0.6], palm: [-0.2, -0.75, -0.6] }; },
  },
  again: {
    room: 'open_studio', duration: 4.8, fov: 0.85, touches: drawn,
    camera: t => ({ eye: mix([0.02, 1.85, -2.55], [0.5, 1.72, -1.75], S(0.9, 4.8, t)), look: mix([-0.68, 1.85, -3.29], [-0.9, 1.65, -3.29], S(0.6, 5.4, t)) }),
    hand: (t, p) => { const tip = reach(p, 'back', [2.4, 1.95], 1.1, t); return tip && { tip, fingers: [-0.45, 0.6, -0.6], palm: [-0.2, -0.75, -0.6] }; },
  },
  point: {
    room: 'open_studio', duration: 6, fov: 0.95, touches: drawn, pinch: 1.3,
    camera: t => ({ eye: [-1.2, 1.55, 0.9], look: mix([1.4, 1.35, -3.2], [2.99, 1.35, -1.6], S(0, 4.8, t)) }),
    aim: (t, p) => ({ from: [-0.62, 1.3 - 0.4 * (1 - S(-0.1, 0.8, t)) - 0.5 * S(2.0, 2.8, t), 0.35], to: p('right', 1.4, 1.44) }),
  },
  window: {
    room: 'open_studio', duration: 5, pre: 1.4, fov: 0.95, touches: [...drawn, [-0.5, 'left', 4.9, 1.38]],
    camera: t => ({ eye: mix([0.6, 1.5, -0.6], [1.5, 1.5, 0.5], S(-1, 6, t)), look: mix([-3, 1.35, -1.6], [-3, 1.35, -1.1], S(-1, 6, t)) }),
  },
  clear: {
    room: 'open_studio', duration: 5.6, fov: 0.95, touches: [...drawn, [-1, 'right', 1.4, 1.44], [-1, 'left', 4.9, 1.38]], lift: 1.2, end: 1.9,
    camera: t => ({ eye: mix(WIDE.eye, [-0.15, 1.5, 2.0], S(-1, 6, t)), look: WIDE.look }),
  },
};
