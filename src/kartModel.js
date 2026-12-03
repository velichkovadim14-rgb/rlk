// Procedural kart + driver models.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { numberTexture } from './textures.js';

const shared = {};
function mats() {
  if (shared.tire) return shared;
  shared.tire = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.92 });
  shared.tread = new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 1 });
  shared.rim = new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 1, roughness: 0.22 });
  shared.chrome = new THREE.MeshStandardMaterial({ color: 0xeeeeee, metalness: 1, roughness: 0.12 });
  shared.carbon = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.45, metalness: 0.3 });
  shared.frame = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.4, metalness: 0.8 });
  shared.seat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.7 });
  shared.visor = new THREE.MeshPhysicalMaterial({ color: 0x0a0a12, metalness: 0.9, roughness: 0.05, clearcoat: 1 });
  shared.skin = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
  shared.engine = new THREE.MeshStandardMaterial({ color: 0x5a5d63, metalness: 0.8, roughness: 0.35 });
  shared.light = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d8, emissiveIntensity: 2 });
  shared.tail = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1010, emissiveIntensity: 1.2 });
  return shared;
}

function paint(color) {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 });
}

function mesh(geo, mat, x = 0, y = 0, z = 0, parent = null) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

function tube(a, b, r, mat, parent) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  parent.add(m);
  return m;
}

function wheel(radius, width, M) {
  const g = new THREE.Group();
  const tire = mesh(new THREE.CylinderGeometry(radius, radius, width, 24, 1), M.tire);
  tire.rotation.z = Math.PI / 2;
  g.add(tire);
  // sidewall bulge
  const tor = new THREE.TorusGeometry(radius - 0.035, 0.045, 8, 24);
  for (const s of [-1, 1]) {
    const t = mesh(tor, M.tire, s * width / 2, 0, 0);
    t.rotation.y = Math.PI / 2;
    g.add(t);
  }
  // tread blocks to show rotation
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const b = mesh(new THREE.BoxGeometry(width * 0.9, 0.03, 0.06), M.tread, 0, Math.cos(a) * radius, Math.sin(a) * radius);
    b.rotation.x = -a;
    g.add(b);
  }
  for (const s of [-1, 1]) {
    const rim = mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.02, 18), M.rim, s * (width / 2 + 0.005), 0, 0);
    rim.rotation.z = Math.PI / 2;
    g.add(rim);
    for (let i = 0; i < 5; i++) {
      const sp = mesh(new THREE.BoxGeometry(0.03, radius * 1.1, 0.05), M.chrome, s * (width / 2 + 0.015), 0, 0);
      sp.rotation.x = (i / 5) * Math.PI;
      g.add(sp);
    }
    const hub = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), M.chrome, s * (width / 2 + 0.03), 0, 0);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
  }
  return g;
}

export function buildKart(def, number = 1) {
  const M = mats();
  const P = paint(def.color);
  const A = paint(def.accent);
  const suit = new THREE.MeshStandardMaterial({ color: def.suit, roughness: 0.75 });
  const style = def.style;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wide = style === 'muscle' ? 1.12 : 1;
  const tall = style === 'buggy' ? 0.1 : 0;
  const rf = style === 'buggy' ? 0.3 : 0.24, rr = style === 'buggy' ? 0.34 : style === 'muscle' ? 0.31 : 0.28;
  const track = 0.62 * wide;
  const wbF = style === 'formula' ? 0.78 : 0.68, wbR = -0.62;

  // chassis frame & floor
  mesh(new RoundedBoxGeometry(0.95 * wide, 0.06, 1.75, 2, 0.02), M.carbon, 0, 0.16 + tall, -0.02, body);
  tube([-0.5 * wide, 0.2 + tall, wbF + 0.25], [0.5 * wide, 0.2 + tall, wbF + 0.25], 0.03, M.chrome, body);
  tube([-0.62 * wide, 0.22 + tall, -1.0], [0.62 * wide, 0.22 + tall, -1.0], 0.035, M.chrome, body);
  tube([-0.62 * wide, 0.22 + tall, -1.0], [-0.62 * wide, 0.22 + tall, -0.78], 0.03, M.chrome, body);
  tube([0.62 * wide, 0.22 + tall, -1.0], [0.62 * wide, 0.22 + tall, -0.78], 0.03, M.chrome, body);
  // axles
  tube([-track, rr, wbR], [track, rr, wbR], 0.03, M.frame, root);

  // nose
  const noseLen = style === 'formula' ? 0.95 : 0.7;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(noseLen, 0);
  shape.quadraticCurveTo(noseLen + 0.12, 0.05, noseLen * 0.9, 0.16);
  shape.lineTo(0.05, 0.3);
  shape.lineTo(0, 0.3);
  shape.closePath();
  const noseW = style === 'formula' ? 0.45 : 0.78 * wide;
  const noseGeo = new THREE.ExtrudeGeometry(shape, { depth: noseW, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 8 });
  noseGeo.translate(0, 0, -noseW / 2);
  noseGeo.rotateY(-Math.PI / 2);
  const nose = mesh(noseGeo, P, 0, 0.19 + tall, 0.32, body);
  // number plate
  const plate = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), new THREE.MeshStandardMaterial({ map: numberTexture(number, def.color), roughness: 0.5 }));
  plate.position.set(0, 0.43 + tall, 0.62);
  plate.rotation.x = -1.05;
  body.add(plate);
  // stripe on nose
  const stripe = mesh(new THREE.BoxGeometry(0.12, 0.02, noseLen * 0.85), A, 0, 0.47 + tall, 0.62, body);
  stripe.rotation.x = 0.36;
  stripe.position.y = 0.36 + tall;
  stripe.position.z = 0.55;
  stripe.visible = style !== 'formula';

  // side pods
  const podW = style === 'muscle' ? 0.32 : 0.24;
  for (const s of [-1, 1]) {
    const pod = mesh(new RoundedBoxGeometry(podW, 0.26, 0.95, 3, 0.08), P, s * (0.47 * wide + podW / 2 - 0.08), 0.3 + tall, -0.12, body);
    const acc = mesh(new RoundedBoxGeometry(podW + 0.01, 0.07, 0.7, 2, 0.03), A, 0, 0.06, 0.05, pod);
    acc.castShadow = false;
  }

  // front wing (formula)
  if (style === 'formula') {
    mesh(new RoundedBoxGeometry(1.25, 0.04, 0.26, 2, 0.015), A, 0, 0.17, 1.22, body);
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.03, 0.14, 0.3), P, s * 0.62, 0.22, 1.22, body);
  } else {
    // front bumper
    tube([-0.55 * wide, 0.22 + tall, 1.12], [0.55 * wide, 0.22 + tall, 1.12], 0.04, style === 'buggy' ? M.frame : A, body);
    tube([-0.55 * wide, 0.22 + tall, 1.12], [-0.4, 0.2 + tall, 0.85], 0.03, M.frame, body);
    tube([0.55 * wide, 0.22 + tall, 1.12], [0.4, 0.2 + tall, 0.85], 0.03, M.frame, body);
  }
  // headlights for buggy / muscle
  if (style === 'buggy' || style === 'muscle') {
    for (const s of [-1, 1]) {
      const hl = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), M.light, s * 0.26, 0.38 + tall, 1.0, body);
      hl.rotation.x = Math.PI / 2;
    }
  }

  // seat
  const seat = mesh(new RoundedBoxGeometry(0.46, 0.5, 0.12, 3, 0.05), M.seat, 0, 0.45 + tall, -0.5, body);
  seat.rotation.x = -0.25;
  mesh(new RoundedBoxGeometry(0.46, 0.1, 0.42, 3, 0.04), M.seat, 0, 0.24 + tall, -0.32, body);

  // engine + exhaust
  const eng = mesh(new RoundedBoxGeometry(0.34, 0.3, 0.36, 2, 0.04), M.engine, 0.32, 0.36 + tall, -0.78, body);
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.36, 0.02, 0.3), M.carbon, 0, 0.08 + i * 0.05, 0, eng);
  const exhausts = [];
  for (const s of (style === 'muscle' ? [-1, 1] : [1])) {
    const ex = mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), M.chrome, s * 0.3, 0.42 + tall, -1.02, body);
    ex.rotation.x = Math.PI / 2 - 0.35;
    const tip = new THREE.Object3D();
    tip.position.set(s * 0.3, 0.5 + tall, -1.23);
    body.add(tip);
    exhausts.push(tip);
  }
  // rear engine cover / bodywork
  if (style !== 'buggy') {
    const cover = mesh(new RoundedBoxGeometry(0.62 * wide, 0.16, 0.36, 3, 0.07), P, -0.05, 0.3 + tall, -0.85, body);
    cover.rotation.x = 0.1;
  }
  // tail lights
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), M.tail, s * 0.42 * wide, 0.28 + tall, -1.02, body);

  // rear wing
  if (style === 'formula' || style === 'muscle') {
    const wingY = style === 'formula' ? 0.95 : 0.8;
    const w = mesh(new RoundedBoxGeometry(1.1 * wide, 0.05, 0.3, 2, 0.02), A, 0, wingY, -1.05, body);
    w.rotation.x = -0.15;
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.03, 0.22, 0.36), P, s * 0.55 * wide, wingY, -1.05, body);
      tube([s * 0.25, 0.4 + tall, -0.98], [s * 0.25, wingY - 0.02, -1.03], 0.025, M.frame, body);
    }
  }
  // buggy roll cage
  if (style === 'buggy') {
    const c = [
      [[-0.32, 0.25 + tall, -0.62], [-0.3, 1.25 + tall, -0.62]],
      [[0.32, 0.25 + tall, -0.62], [0.3, 1.25 + tall, -0.62]],
      [[-0.3, 1.25 + tall, -0.62], [0.3, 1.25 + tall, -0.62]],
      [[-0.3, 1.25 + tall, -0.62], [-0.38, 0.28 + tall, 0.15]],
      [[0.3, 1.25 + tall, -0.62], [0.38, 0.28 + tall, 0.15]],
      [[-0.3, 1.2 + tall, -0.62], [-0.3, 0.3 + tall, -1.0]],
      [[0.3, 1.2 + tall, -0.62], [0.3, 0.3 + tall, -1.0]],
    ];
    for (const [a, b] of c) tube(a, b, 0.03, A, body);
    // spare tyre on back
    const sp = wheel(0.22, 0.14, M);
    sp.position.set(-0.15, 0.55 + tall, -1.02);
    sp.rotation.y = Math.PI / 2;
    body.add(sp);
  }
  // muscle hood scoop
  if (style === 'muscle') {
    mesh(new RoundedBoxGeometry(0.3, 0.1, 0.3, 2, 0.03), M.carbon, 0, 0.47 + tall, 0.62, body);
  }

  // steering
  tube([0, 0.3 + tall, 0.55], [0, 0.6 + tall, 0.18], 0.02, M.frame, body);
  const sw = new THREE.Group();
  sw.position.set(0, 0.61 + tall, 0.16);
  sw.rotation.x = -0.9;
  const swRing = mesh(new THREE.TorusGeometry(0.13, 0.02, 8, 20), M.carbon);
  sw.add(swRing);
  mesh(new THREE.BoxGeometry(0.24, 0.03, 0.02), M.carbon, 0, 0, 0, sw);
  body.add(sw);

  // driver
  const driver = new THREE.Group();
  driver.position.set(0, 0.28 + tall, -0.38);
  body.add(driver);
  const torso = mesh(new THREE.CapsuleGeometry(0.17, 0.28, 4, 10), suit, 0, 0.38, -0.04, driver);
  torso.rotation.x = -0.25;
  // legs forward
  for (const s of [-1, 1]) {
    const leg = mesh(new THREE.CapsuleGeometry(0.075, 0.55, 4, 8), suit, s * 0.11, 0.08, 0.38, driver);
    leg.rotation.x = Math.PI / 2 - 0.15;
  }
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0.02);
  driver.add(head);
  mesh(new THREE.SphereGeometry(0.16, 20, 14), P, 0, 0, 0, head);
  const stripeH = mesh(new THREE.TorusGeometry(0.155, 0.02, 6, 24, Math.PI), A, 0, 0, 0, head);
  stripeH.rotation.y = Math.PI / 2;
  const visor = mesh(new THREE.SphereGeometry(0.163, 20, 10, -0.95, 1.9, 1.05, 0.7), M.visor, 0, 0, 0, head);
  visor.rotation.y = 0;
  // arms reaching the wheel
  const arms = [];
  for (const s of [-1, 1]) {
    const upper = tube([s * 0.2, 0.55, -0.02], [s * 0.17, 0.38, 0.28], 0.055, suit, driver);
    const fore = tube([s * 0.17, 0.38, 0.28], [s * 0.11, 0.35, 0.52], 0.045, suit, driver);
    const glove = mesh(new THREE.SphereGeometry(0.05, 10, 8), M.skin, s * 0.11, 0.35, 0.53, driver);
    arms.push(upper, fore, glove);
  }

  // wheels
  const wheels = [];
  const mk = (x, z, r, w, front) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    const wh = wheel(r, w, M);
    pivot.add(wh);
    root.add(pivot);
    wheels.push({ pivot, wheel: wh, front, r });
  };
  mk(-track, wbF, rf, 0.2, true);
  mk(track, wbF, rf, 0.2, true);
  mk(-track - 0.04, wbR, rr, style === 'muscle' ? 0.32 : 0.27, false);
  mk(track + 0.04, wbR, rr, style === 'muscle' ? 0.32 : 0.27, false);

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });

  return { root, body, wheels, steeringWheel: sw, head, exhausts, paint: P };
}

// Converts a kart model into a translucent ghost.
export function ghostify(model) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.32, depthWrite: false, emissive: 0x3388ff, emissiveIntensity: 0.6 });
  model.root.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; } });
}
