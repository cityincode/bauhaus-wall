// One wall's drawing: two instanced meshes, one for lines and one for colour.
import * as THREE from 'three';
import { divide, openParts } from './layout.js';

export const COLOURS = ['#E9AFBB', '#8ED8B0', '#C59DC4', '#EFD58E'].map(c => new THREE.Color(c));
const LINE = new THREE.Color('#77736C');
const MARGIN = 0.05, MAX_LINES = 3000, MAX_FILLS = 600;
export const clock = { value: 0 };

const EASE = 'float ease(float f){ f = clamp(f, 0.0, 1.0); return f < 0.5 ? 4.0*f*f*f : 1.0 - pow(-2.0*f + 2.0, 3.0) / 2.0; }';

const lineMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: clock, uColor: { value: LINE } }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec4 aSeg; attribute vec4 aClock; attribute vec2 aStyle; uniform float uTime; varying float vOn; ${EASE}
    void main(){
      float pen = ease((uTime - aClock.x) / aClock.y);
      float p = clamp((pen - aClock.z) / max(aClock.w - aClock.z, 1e-5), 0.0, 1.0);
      float lift = aStyle.y < 0.0 ? 0.0 : ease((uTime - aStyle.y) / 0.6);
      vOn = step(1e-4, p) * (1.0 - lift);
      vec2 a = aSeg.xy, d = aSeg.zw - aSeg.xy, n = normalize(vec2(-d.y, d.x));
      vec2 q = a + d * p * position.x + n * position.y * aStyle.x;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 0.002, 1.0);
    }`,
  fragmentShader: `uniform vec3 uColor; varying float vOn;
    void main(){ if (vOn <= 0.0) discard; gl_FragColor = vec4(uColor, vOn);
      #include <colorspace_fragment>
    }`,
});

const fillMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: clock, uLine: { value: LINE } }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec4 aRect; attribute vec4 aFill; attribute vec3 aColor; uniform float uTime;
    varying vec2 vUv2; varying vec2 vSize; varying vec3 vColor; varying float vGrow, vLift, vSide, vLined; ${EASE}
    void main(){
      vUv2 = position.xy; vSize = aRect.zw; vColor = aColor; vSide = aFill.z; vLined = aFill.w;
      vGrow = ease((uTime - aFill.x) / 1.0);
      vLift = aFill.y < 0.0 ? 0.0 : ease((uTime - aFill.y) / 0.6);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(aRect.xy + position.xy * aRect.zw, 0.0, 1.0);
    }`,
  fragmentShader: `uniform vec3 uLine; varying vec2 vUv2; varying vec2 vSize; varying vec3 vColor; varying float vGrow, vLift, vSide, vLined;
    void main(){
      float along = vSide < 0.5 ? vUv2.x : vSide < 1.5 ? 1.0 - vUv2.x : vSide < 2.5 ? vUv2.y : 1.0 - vUv2.y;
      if (along > vGrow || vLift >= 1.0) discard;
      vec3 col = vColor;
      if (vLined > 0.5) {                       // fine parallel lines along the long side
        float m = vSide < 1.5 ? vUv2.y * vSize.y : vUv2.x * vSize.x;
        float span = vSide < 1.5 ? vSize.y : vSize.x;
        float gap = span / max(2.0, floor(span / 0.045 + 0.5));
        float d = abs(fract(m / gap + 0.5) - 0.5) * gap, aa = fwidth(m);
        float fine = smoothstep(0.3, 0.55, aa / gap);      // too far to see single lines: use their average
        float ink = mix(1.0 - smoothstep(0.0014, 0.0014 + aa, d), 0.16, fine);
        col = mix(col, uLine, 0.6 * ink * step(0.5 * gap, m) * step(m, span - 0.5 * gap));
      }
      gl_FragColor = vec4(col, 0.8 * (1.0 - vLift));
      #include <colorspace_fragment>
    }`,
});

function instanced(quad, spec, max) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(quad, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of Object.entries(spec)) {
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  g.instanceCount = 0;
  return g;
}

export class WallDrawing {
  // holes: windows, doors and pictures, as rectangles in wall metres
  constructor(width, height, holes = [], seed = 1) {
    this.width = width; this.height = height; this.seed = seed;
    const frame = { x: MARGIN, y: MARGIN, w: width - 2 * MARGIN, h: height - 2 * MARGIN };
    this.frame = frame;
    this.holes = holes.map(h => {
      const x0 = Math.max(frame.x, h.x - MARGIN), y0 = Math.max(frame.y, h.y - MARGIN);
      const x1 = Math.min(frame.x + frame.w, h.x + h.w + MARGIN), y1 = Math.min(frame.y + frame.h, h.y + h.h + MARGIN);
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }).filter(h => h.w > 0.02 && h.h > 0.02);
    this.object = new THREE.Group();
    this.lineGeo = instanced([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0], { aSeg: 4, aClock: 4, aStyle: 2 }, MAX_LINES);
    this.fillGeo = instanced([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], { aRect: 4, aFill: 4, aColor: 3 }, MAX_FILLS);
    const fills = new THREE.Mesh(this.fillGeo, fillMaterial), lines = new THREE.Mesh(this.lineGeo, lineMaterial);
    fills.renderOrder = 1; lines.renderOrder = 2;
    for (const m of [fills, lines]) { m.frustumCulled = false; this.object.add(m); }
    this.reset();
  }
  reset() {
    this.cells = [{ ...this.frame }]; this.last = -1; this.touches = 0; this.outlined = false; this.lifting = false;
    this.lineGeo.instanceCount = 0; this.fillGeo.instanceCount = 0;
  }
  get empty() { return this.touches === 0; }
  blocked(x, y) {
    const f = this.frame;
    return x < f.x || y < f.y || x > f.x + f.w || y > f.y + f.h || this.holes.some(h => x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.h);
  }
  addCut(cut, t, width = 0.0035) {
    const g = this.lineGeo;
    for (const [s0, s1] of openParts(cut, this.holes)) {
      const i = g.instanceCount; if (i >= MAX_LINES) return;
      const X = f => cut.x0 + (cut.x1 - cut.x0) * f, Y = f => cut.y0 + (cut.y1 - cut.y0) * f;
      g.attributes.aSeg.setXYZW(i, X(s0), Y(s0), X(s1), Y(s1));
      g.attributes.aClock.setXYZW(i, t + cut.t, cut.dur, s0, s1);
      g.attributes.aStyle.setXY(i, width, -1);
      g.instanceCount++;
    }
  }
  addOutline(rect, t, inFrame) {
    const { x, y, w, h } = rect, e = 1e-3, f = this.frame;
    const sides = [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];
    for (const [x0, y0, x1, y1] of sides) {
      // a door's lower edge is the floor, so there is no line to draw there
      if (inFrame && ((y0 === y1 && (y0 <= f.y + e || y0 >= f.y + f.h - e)) || (x0 === x1 && (x0 <= f.x + e || x0 >= f.x + f.w - e)))) continue;
      this.addCut({ x0, y0, x1, y1, t: 0, dur: 1.8 }, t);
    }
  }
  touch(x, y) {
    if (this.lifting || this.blocked(x, y)) return false;
    const i = this.cells.findIndex(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    if (i < 0) return false;
    const now = clock.value, first = this.empty, cell = this.cells[i];
    const out = divide(cell, { x, y }, {
      seed: this.seed * 7919 + this.touches * 104729 + Math.round(x * 50) * 31 + Math.round(y * 50),
      depth: first ? 3 : 2, holes: this.holes, colours: COLOURS.length, last: this.last,
    });
    if (!out) return false;                    // too small to divide again
    if (first) {
      this.addOutline(this.frame, now + 0.5, false);
      for (const h of this.holes) this.addOutline(h, now + 0.5, true);
    }
    if (cell.fill !== undefined) { this.fillGeo.attributes.aFill.setY(cell.fill, now); }
    for (const cut of out.cuts) this.addCut(cut, now);
    for (const c of out.cells) if (c.colour !== undefined) this.addFill(c, now);
    this.cells.splice(i, 1, ...out.cells);
    this.last = out.last; this.touches++;
    this.flush();
    return true;
  }
  addFill(c, now) {
    const g = this.fillGeo, i = g.instanceCount; if (i >= MAX_FILLS) return;
    g.attributes.aRect.setXYZW(i, c.x, c.y, c.w, c.h);
    g.attributes.aFill.setXYZW(i, now + c.fillAt, -1, c.side, c.lined ? 1 : 0);
    const k = COLOURS[c.colour]; g.attributes.aColor.setXYZ(i, k.r, k.g, k.b);
    c.fill = i; g.instanceCount++;
  }
  lift() {                                      // the drawing fades and the wall is bare again
    if (this.empty || this.lifting) return;
    const now = clock.value;
    for (let i = 0; i < this.lineGeo.instanceCount; i++) this.lineGeo.attributes.aStyle.setY(i, now);
    for (let i = 0; i < this.fillGeo.instanceCount; i++) if (this.fillGeo.attributes.aFill.getY(i) < 0) this.fillGeo.attributes.aFill.setY(i, now);
    this.flush(); this.lifting = true; this.liftEnd = now + 0.7;
  }
  update() { if (this.lifting && clock.value >= this.liftEnd) this.reset(); }
  flush() { for (const g of [this.lineGeo, this.fillGeo]) for (const k in g.attributes) if (k !== 'position') g.attributes[k].needsUpdate = true; }
  dispose() { this.lineGeo.dispose(); this.fillGeo.dispose(); }
}
