// Headset mode. Finds the real walls, hands each one a drawing, and turns touches into cuts.
import * as THREE from 'three';
import { WallDrawing } from './wall.js';

const UP = new THREE.Vector3(0, 1, 0);
const HOLES = /window|door|art|screen/;

export class ARWalls {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    this.root = new THREE.Group(); scene.add(this.root);
    this.walls = new Map(); this.occluders = new Map(); this.near = new Map();
    this.checked = -1; this.started = 0; this.asked = false;
    this.ray = new THREE.Ray(); this.dots = new Map();
  }
  async start() {
    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['local-floor', 'plane-detection'],
      optionalFeatures: ['mesh-detection', 'hand-tracking'],
    });
    this.session = session; this.started = performance.now();
    this.renderer.xr.setReferenceSpaceType('local-floor');
    await this.renderer.xr.setSession(session);
    session.addEventListener('select', e => this.select(e));
    session.addEventListener('squeeze', () => this.lift());
    return session;
  }
  lift() { for (const w of this.walls.values()) w.drawing.lift(); }

  poseMatrix(frame, space, out = new THREE.Matrix4()) {
    const pose = frame.getPose(space, this.renderer.xr.getReferenceSpace());
    return pose ? out.fromArray(pose.transform.matrix) : null;
  }
  points(plane, matrix) { return plane.polygon.map(p => new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(matrix)); }

  // Walls are fitted once, then follow their plane if the headset corrects its tracking.
  scan(frame) {
    const planes = [...(frame.detectedPlanes ?? [])].map(plane => ({ plane, label: (plane.semanticLabel ?? '').toLowerCase(), m: this.poseMatrix(frame, plane.planeSpace) })).filter(p => p.m);
    const holes = planes.filter(p => HOLES.test(p.label)).map(p => this.points(p.plane, p.m));
    for (const { plane, label, m } of planes) {
      if (!/^wall$|^$/.test(label) || plane.orientation === 'horizontal' || this.walls.has(plane)) continue;
      const normal = new THREE.Vector3().setFromMatrixColumn(m, 1).normalize();
      if (Math.abs(normal.y) > 0.2) continue;
      const origin = new THREE.Vector3().setFromMatrixPosition(m);
      const eye = this.renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
      if (normal.dot(eye.sub(origin)) < 0) normal.negate();          // face the person
      normal.y = 0; normal.normalize();
      const right = new THREE.Vector3().crossVectors(UP, normal).normalize();
      const flat = pts => {
        const xs = pts.map(p => p.clone().sub(origin).dot(right)), ys = pts.map(p => p.y - origin.y);
        return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      };
      const r = flat(this.points(plane, m));
      if (r.w < 0.5 || r.h < 0.5) continue;
      const mine = holes.filter(pts => pts.every(p => Math.abs(p.clone().sub(origin).dot(normal)) < 0.3)).map(flat)
        .map(h => ({ x: h.x - r.x, y: h.y - r.y, w: h.w, h: h.h })).filter(h => h.x < r.w && h.x + h.w > 0);
      const corner = origin.clone().addScaledVector(right, r.x).addScaledVector(UP, r.y).addScaledVector(normal, 0.006);
      const world = new THREE.Matrix4().makeBasis(right, UP, normal).setPosition(corner);
      const drawing = new WallDrawing(r.w, r.h, mine, this.walls.size + 1);
      drawing.object.matrixAutoUpdate = false;
      this.root.add(drawing.object);
      this.walls.set(plane, { drawing, local: m.clone().invert().multiply(world), world });
    }
    // furniture hides the drawing behind it
    for (const mesh of frame.detectedMeshes ?? []) {
      if (this.occluders.has(mesh) || /global|wall|floor|ceiling|window|door/.test((mesh.semanticLabel ?? '').toLowerCase())) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mesh.vertices), 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.indices), 1));
      const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
      o.renderOrder = -1; o.matrixAutoUpdate = false; this.root.add(o); this.occluders.set(mesh, o);
    }
  }
  hit(ray) {
    let best = null;
    for (const wall of this.walls.values()) {
      const inv = wall.world.clone().invert(), o = ray.origin.clone().applyMatrix4(inv), d = ray.direction.clone().transformDirection(inv);
      if (d.z > -1e-3) continue;
      const t = -o.z / d.z; if (t < 0 || (best && t > best.t)) continue;
      const p = o.addScaledVector(d, t);
      if (p.x >= 0 && p.y >= 0 && p.x <= wall.drawing.width && p.y <= wall.drawing.height) best = { t, wall, x: p.x, y: p.y };
    }
    return best;
  }
  aim(frame, source) {
    const m = this.poseMatrix(frame, source.targetRaySpace); if (!m) return null;
    this.ray.origin.setFromMatrixPosition(m); this.ray.direction.set(0, 0, -1).transformDirection(m);
    return this.hit(this.ray);
  }
  select(e) { const h = this.aim(e.frame, e.inputSource); if (h) h.wall.drawing.touch(h.x, h.y); }

  // A fingertip on the wall counts as a touch. It has to leave the wall before it can touch again.
  fingers(frame) {
    for (const source of this.session.inputSources) {
      const joint = source.hand?.get('index-finger-tip'); if (!joint) continue;
      const pose = frame.getJointPose(joint, this.renderer.xr.getReferenceSpace()); if (!pose) continue;
      const tip = new THREE.Vector3().copy(pose.transform.position); let on = null;
      for (const wall of this.walls.values()) {
        const p = tip.clone().applyMatrix4(wall.world.clone().invert());
        if (Math.abs(p.z) < (this.near.get(source) ? 0.06 : 0.025) && p.x >= 0 && p.y >= 0 && p.x <= wall.drawing.width && p.y <= wall.drawing.height) on = { wall, p };
      }
      if (on && !this.near.get(source)) on.wall.drawing.touch(on.p.x, on.p.y);
      this.near.set(source, !!on);
    }
  }
  pointers(frame) {
    const seen = new Set();
    for (const source of this.session.inputSources) {
      const h = this.aim(frame, source); if (!h) continue;
      let dot = this.dots.get(source);
      if (!dot) { dot = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.016, 32), new THREE.MeshBasicMaterial({ color: '#22211F' })); dot.renderOrder = 3; this.root.add(dot); this.dots.set(source, dot); }
      dot.position.set(h.x, h.y, 0.004).applyMatrix4(h.wall.world); dot.quaternion.setFromRotationMatrix(h.wall.world); seen.add(source);
    }
    for (const [s, d] of this.dots) d.visible = seen.has(s);
  }
  update(time, frame) {
    if (time - this.checked > 1000) { this.checked = time; this.scan(frame); }
    for (const [plane, wall] of this.walls) {
      const m = this.poseMatrix(frame, plane.planeSpace); if (m) wall.world.multiplyMatrices(m, wall.local);
      wall.drawing.object.matrix.copy(wall.world); wall.drawing.object.matrixWorldNeedsUpdate = true; wall.drawing.update();
    }
    for (const [mesh, o] of this.occluders) { const m = this.poseMatrix(frame, mesh.meshSpace); if (m) { o.matrix.copy(m); o.matrixWorldNeedsUpdate = true; } }
    // no scanned room yet: ask the headset to scan one
    if (!this.walls.size && !this.asked && performance.now() - this.started > 3000) { this.asked = true; this.session.initiateRoomCapture?.().catch(() => {}); }
    this.fingers(frame); this.pointers(frame);
  }
  dispose() { for (const w of this.walls.values()) w.drawing.dispose(); this.scene.remove(this.root); }
}
