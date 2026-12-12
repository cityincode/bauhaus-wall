// Filming page. Plays one shot in a simulated room; scripts/film.cjs steps it frame by frame.
// The hand really touches the wall: the drawing is started by the same code as in the headset.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { XRHandMeshModel } from 'three/addons/webxr/XRHandMeshModel.js';
import { clock } from './wall.js';
import { ARWalls } from './ar.js';
import { startSimulator } from './simulator.js';
import { SHOTS } from './shots.js';

const V = (...a) => new THREE.Vector3(...a);
// the wrist looks down -Z along the fingers, with +Y out of the back of the hand
function wrist(fingers, palm) {
  const z = V(...fingers).normalize().negate(), x = V(...palm).negate().cross(z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z));
}
const name = new URLSearchParams(location.search).get('shot') ?? Object.keys(SHOTS)[0], shot = SHOTS[name];
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); renderer.xr.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
scene.add(new THREE.HemisphereLight('#FFFFFF', '#8F857A', 2.1));
const sun = new THREE.DirectionalLight('#FFFFFF', 1.6); sun.position.set(-2, 4, 3); scene.add(sun);

const device = await startSimulator(shot.room, false);
device.stereoEnabled = false; device.fovy = shot.fov ?? 0.95;
device.primaryInputMode = 'hand'; device.hands.left.connected = false;
const hand = device.hands.right; hand.poseId = 'point';

const ar = new ARWalls(renderer, scene); await ar.start(); if (!shot.aim) ar.pointers = () => {};
const label = Object.assign(document.createElement('div'), { className: 'label', textContent: 'Simulated Quest room' });
const end = Object.assign(document.createElement('div'), { className: 'end', innerHTML: '<b>Bauhaus Wall</b><br>Divide each rectangle, colour two cells.<br><br>Designed for Quest, filmed in a simulator.' });
document.body.append(label, end);

// the visible hand follows the simulated joints
const controller = new THREE.Group(), joints = {}; controller.joints = joints; scene.add(controller);
const model = new THREE.Group(); scene.add(model);
let mesh = null;
new XRHandMeshModel(model, controller, '/hand/', 'right', new GLTFLoader().setPath('/hand/'), () => {
  model.traverse(o => { if (o.isSkinnedMesh) { mesh = o; o.frustumCulled = false; o.material = new THREE.MeshStandardMaterial({ color: '#D9D5CE', roughness: 0.75 }); } });
});
function poseHand(frame) {
  const source = [...ar.session.inputSources].find(s => s.hand); if (!source || !mesh) return;
  for (const [n, space] of source.hand) {
    const p = frame.getJointPose(space, renderer.xr.getReferenceSpace()), bone = model.getObjectByName(n) ?? mesh.skeleton.bones.find(b => b.name === n);
    if (p && bone) { bone.position.copy(p.transform.position); bone.quaternion.copy(p.transform.orientation); }
  }
}

let start = null, go = false, t = 0;
const info = () => [...ar.walls.values()].map((w, i) => ({ i, at: w.world.elements.slice(12, 15).map(v => +v.toFixed(2)), right: w.world.elements.slice(0, 3).map(v => +v.toFixed(1)), w: +w.drawing.width.toFixed(2), h: +w.drawing.height.toFixed(2), holes: w.drawing.holes.map(h => [h.x, h.y, h.w, h.h].map(v => +v.toFixed(2))) }));
// walls are named by the way they face, so shots don't depend on the order they were found in
const side = n => [...ar.walls.values()].find(w => { const e = w.world.elements; return { back: e[10] > 0.9, front: e[10] < -0.9, left: e[8] > 0.9, right: e[8] < -0.9 }[n]; });
const point = (n, x, y, z = 0) => V(x, y, z).applyMatrix4(side(n).world);
const done = new Set();

function apply(time) {
  t = time;
  const { eye, look } = shot.camera(t), m = new THREE.Matrix4().lookAt(V(...eye), V(...look), V(0, 1, 0)), q = new THREE.Quaternion().setFromRotationMatrix(m);
  device.position.set(...eye); device.quaternion.set(q.x, q.y, q.z, q.w);
  end.style.opacity = shot.end === undefined ? 0 : Math.min(1, Math.max(0, (t - shot.end) / 0.6));
  if (shot.aim) {                              // pointing from across the room, then a pinch
    const { from, to } = shot.aim(t, point), a = V(...from);
    const r = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(a, to, V(0, 1, 0)));
    hand.poseId = 'default'; hand.position.set(a.x, a.y, a.z); hand.quaternion.set(r.x, r.y, r.z, r.w);
    const p = Math.max(0, Math.min(1, (t - shot.pinch + 0.2) / 0.2) - Math.max(0, Math.min(1, (t - shot.pinch - 0.2) / 0.25)));
    hand.updatePinchValue(p); model.visible = true;
  } else {
    const h = shot.hand?.(t, point); model.visible = !!h;
    if (h) hand.setPin({ anchor: 'index-tip', target: h.tip.toArray(), wristRotation: wrist(h.fingers, h.palm).toArray() });
    else hand.setPin({ anchor: 'index-tip', target: [0, -3, 0] });
  }
  (shot.touches ?? []).forEach(([at, n, x, y], i) => { if (t >= at && !done.has(i)) { done.add(i); console.log(name, 'touch', i, side(n).drawing.touch(x, y)); } });
  if (shot.lift !== undefined && t >= shot.lift && !done.has('lift')) { done.add('lift'); ar.lift(); }
}
renderer.setAnimationLoop((time, frame) => {
  start ??= time; clock.value = (time - start) / 1000;
  if (frame) { ar.update(time, frame); poseHand(frame); }
  renderer.render(scene, camera);
});
window.film = { shot: name, duration: shot.duration, pre: shot.pre ?? 0, apply, info, touches: () => [...ar.walls.values()].map(w => w.drawing.touches), ready: () => !!mesh && ar.walls.size >= 4 };
