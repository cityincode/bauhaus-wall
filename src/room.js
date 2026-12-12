// The normal 3D view: a plain corner room with a window, a door and a bench for scale.
import * as THREE from 'three';
import { WallDrawing } from './wall.js';

export function buildRoom(scene) {
  const room = new THREE.Group(), H = 2.8, BACK = 5.2, SIDE = 3.8;
  const flat = (w, h, color) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
  const box = (w, h, d, colors) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), colors.map(color => new THREE.MeshBasicMaterial({ color })));
  const floor = flat(BACK, SIDE, '#CFCBC3'); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, SIDE / 2); room.add(floor);

  const back = new THREE.Group(), side = new THREE.Group();
  back.position.set(-BACK / 2, 0, 0);
  side.position.set(-BACK / 2, 0, SIDE); side.rotation.y = Math.PI / 2;
  const backWall = flat(BACK, H, '#EEECE7'); backWall.position.set(BACK / 2, H / 2, 0); back.add(backWall);
  const sideWall = flat(SIDE, H, '#E4E1DA'); sideWall.position.set(SIDE / 2, H / 2, 0); side.add(sideWall);

  // window on the back wall, door on the side wall: rectangles in wall metres
  const win = { x: 3.35, y: 0.95, w: 1.25, h: 1.3 }, door = { x: 0.55, y: 0, w: 0.9, h: 2.05 };
  const glass = flat(win.w, win.h, '#D5E0E4'); glass.position.set(win.x + win.w / 2, win.y + win.h / 2, 0.004); back.add(glass);
  for (const [w, h, x, y] of [[win.w, 0.035, 0.5, 0], [win.w, 0.035, 0.5, 1], [0.035, win.h, 0, 0.5], [0.035, win.h, 1, 0.5], [0.025, win.h, 0.5, 0.5]]) {
    const bar = box(w, h, 0.05, Array(6).fill('#FAF9F6')); bar.position.set(win.x + x * win.w, win.y + y * win.h, 0.02); back.add(bar);
  }
  const leaf = flat(door.w, door.h, '#D3CFC7'); leaf.position.set(door.x + door.w / 2, door.h / 2, 0.004); side.add(leaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), new THREE.MeshBasicMaterial({ color: '#77736C' }));
  knob.position.set(door.x + door.w - 0.09, 1, 0.03); side.add(knob);

  const bench = new THREE.Group(), tones = ['#A9A59D', '#A9A59D', '#C3BFB7', '#8F8B84', '#B5B1A9', '#9D998F'];
  const seat = box(1.4, 0.06, 0.38, tones); seat.position.y = 0.43; bench.add(seat);
  for (const x of [-0.6, 0.6]) { const leg = box(0.06, 0.4, 0.34, tones); leg.position.set(x, 0.2, 0); bench.add(leg); }
  bench.position.set(-0.6, 0, 1.5); room.add(bench);

  const walls = [
    { group: back, drawing: new WallDrawing(BACK, H, [win], 11) },
    { group: side, drawing: new WallDrawing(SIDE, H, [door], 12) },
  ];
  for (const w of walls) { w.drawing.object.position.z = 0.003; w.group.add(w.drawing.object); room.add(w.group); }
  scene.add(room);
  return { room, walls };
}
