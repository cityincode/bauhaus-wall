import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clock } from './wall.js';
import { buildRoom } from './room.js';
import { ARWalls } from './ar.js';

const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene(), paper = new THREE.Color('#EEECE7');
scene.background = paper;
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
const orbit = new OrbitControls(camera, renderer.domElement);
Object.assign(orbit, { enableDamping: true, minDistance: 1.2, maxDistance: 15, maxPolarAngle: 1.62, minPolarAngle: 0.9, minAzimuthAngle: 0.05, maxAzimuthAngle: 1.3, enablePan: false });

const query = new URLSearchParams(location.search);
const { room, walls } = buildRoom(scene);
let ar = null, device = null;

function resize() {
  const w = innerWidth, h = innerHeight, tall = w / h < 1;
  if (!renderer.xr.isPresenting) renderer.setSize(w, h);
  camera.aspect = w / h; camera.fov = tall ? 62 : 45; camera.updateProjectionMatrix();
}
const home = () => { const far = innerWidth / innerHeight < 1 ? 1.85 : 1.06; orbit.target.set(-0.1, 0.95, 1.3); camera.position.set(3.5 * far, 0.95 + 1.5 * far, 1.3 + 6.0 * far); orbit.update(); };
home();
addEventListener('resize', resize); resize();

// a click touches the wall, a drag looks around
const ray = new THREE.Raycaster(); let down = null;
function touchAt(px, py) {
  ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), camera);
  let best = null;
  for (const w of walls) {
    const o = w.group.worldToLocal(ray.ray.origin.clone()), q = w.group.worldToLocal(ray.ray.origin.clone().add(ray.ray.direction)), d = q.sub(o);
    if (d.z > -1e-4) continue;
    const t = -o.z / d.z, p = o.clone().addScaledVector(d, t);
    if (p.x >= 0 && p.y >= 0 && p.x <= w.drawing.width && p.y <= w.drawing.height && (!best || t < best.t)) best = { t, w, p };
  }
  return best ? best.w.drawing.touch(best.p.x, best.p.y) : false;
}
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (down && !ar && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) touchAt(e.clientX, e.clientY);
  down = null;
});
const lift = () => ar ? ar.lift() : walls.forEach(w => w.drawing.lift());
$('clear').onclick = lift;
addEventListener('keydown', e => { if (e.key === 'c' && !e.ctrlKey && !e.metaKey) lift(); });

const supported = () => navigator.xr?.isSessionSupported('immersive-ar').catch(() => false) ?? Promise.resolve(false);
const real = supported();
real.then(ok => { $('ar').textContent = ok ? 'Draw on your wall' : 'Try the simulated headset'; $('ar').hidden = false; });

$('ar').onclick = async () => {
  $('ar').disabled = true; $('note').textContent = '';
  try {
    if (!device && !(await real)) {
      $('note').textContent = 'Loading the simulated room';
      device = await (await import('./simulator.js')).startSimulator(query.get('room') ?? 'open_studio', !query.has('clean'));
      window.__device = device; $('note').textContent = '';
    }
    const next = new ARWalls(renderer, scene), session = await next.start();
    ar = next; window.__ar = ar; room.visible = false; scene.background = null; orbit.enabled = false; document.body.classList.add('in-ar');
    session.addEventListener('end', () => {
      ar.dispose(); ar = null; room.visible = true; scene.background = paper; orbit.enabled = true; document.body.classList.remove('in-ar');
      camera.scale.set(1, 1, 1); resize(); home();
    });
  } catch (err) { console.error(err); $('note').textContent = 'Headset mode could not start: ' + err.message; }
  $('ar').disabled = false;
};

let start = null;
renderer.setAnimationLoop((time, frame) => {
  start ??= time; clock.value = (time - start) / 1000;
  if (ar && frame) ar.update(time, frame);
  else if (!ar) {
    for (const w of walls) w.drawing.update();
    if (!window.__opened && clock.value > 0.6) { window.__opened = true; if (walls[0].drawing.empty) walls[0].drawing.touch(2.05, 1.62); }
    orbit.update();
  }
  renderer.render(scene, camera);
});
Object.assign(window, { __walls: walls, __clock: clock, __touchAt: touchAt });
