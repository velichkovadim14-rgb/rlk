// Builds the 3D world for a track: road, curbs, barriers, terrain, scenery, sky and lights.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TrackPath, SHOULDER } from './trackPath.js';
import { THEMES } from './data.js';
import * as TX from './textures.js';

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function rng(seedStr) {
  let s = 0;
  for (const ch of seedStr) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Builds a ribbon mesh following the centre line between lateral offsets.
function ribbon(path, latA, latB, yA, yB, vScale, filter = null) {
  const pos = [], uv = [], idx = [];
  const N = path.N;
  let rowStart = -1, prevOk = false;
  for (let i = 0; i <= N; i++) {
    const k = i % N;
    const ok = !filter || filter(k);
    if (!ok) { prevOk = false; continue; }
    const s = i * path.ds;
    const la = typeof latA === 'function' ? latA(k) : latA;
    const lb = typeof latB === 'function' ? latB(k) : latB;
    const x = path.px[k], y = path.py[k], z = path.pz[k], rx = path.rx[k], rz = path.rz[k];
    pos.push(x + rx * la, y + yA, z + rz * la, x + rx * lb, y + yB, z + rz * lb);
    uv.push(0, s / vScale, 1, s / vScale);
    const row = pos.length / 6 - 1;
    if (prevOk) {
      const a = (row - 1) * 2, b = row * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    prevOk = true;
    if (rowStart < 0) rowStart = row;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- scenery prefab geometry (merged, vertex coloured) ----------
function colorize(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!geo.index) {
    const ix = []; for (let i = 0; i < n; i++) ix.push(i);
    geo.setIndex(ix);
  }
  return geo;
}
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  geo = geo.index ? geo : geo;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  geo.applyMatrix4(m);
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  return colorize(geo, color);
}
function merged(parts) { return mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)).map(p => { p.setIndex(null); return p; }), false); }

const PREFABS = {
  tree: () => merged([
    part(new THREE.CylinderGeometry(0.25, 0.4, 3, 7), 0x5a3d22, 0, 1.5, 0),
    part(new THREE.IcosahedronGeometry(2.2, 1), 0x3f7a2a, 0, 4.2, 0, 0, 0, 0, 1, 1.1, 1),
    part(new THREE.IcosahedronGeometry(1.6, 1), 0x4c8c32, 0.9, 5.4, 0.3),
    part(new THREE.IcosahedronGeometry(1.4, 1), 0x356b24, -0.8, 5.0, -0.5),
  ]),
  autumn: () => merged([
    part(new THREE.CylinderGeometry(0.25, 0.4, 3, 7), 0x4a3320, 0, 1.5, 0),
    part(new THREE.IcosahedronGeometry(2.2, 1), 0xffffff, 0, 4.2, 0, 0, 0, 0, 1, 1.1, 1),
    part(new THREE.IcosahedronGeometry(1.6, 1), 0xeeeeee, 0.9, 5.4, 0.3),
    part(new THREE.IcosahedronGeometry(1.4, 1), 0xdddddd, -0.8, 5.0, -0.5),
  ]),
  pine: () => merged([
    part(new THREE.CylinderGeometry(0.2, 0.35, 2, 6), 0x4a3320, 0, 1, 0),
    part(new THREE.ConeGeometry(2.4, 3.4, 8), 0x24502e, 0, 3.2, 0),
    part(new THREE.ConeGeometry(1.9, 3.0, 8), 0x2a5a34, 0, 4.9, 0),
    part(new THREE.ConeGeometry(1.3, 2.6, 8), 0x2f6438, 0, 6.5, 0),
  ]),
  snowpine: () => merged([
    part(new THREE.CylinderGeometry(0.2, 0.35, 2, 6), 0x4a3320, 0, 1, 0),
    part(new THREE.ConeGeometry(2.4, 3.4, 8), 0x23463a, 0, 3.2, 0),
    part(new THREE.ConeGeometry(1.9, 3.0, 8), 0x284f40, 0, 4.9, 0),
    part(new THREE.ConeGeometry(1.3, 2.6, 8), 0xf4f8ff, 0, 6.5, 0),
    part(new THREE.ConeGeometry(2.0, 0.8, 8), 0xf0f4fa, 0, 4.4, 0),
  ]),
  bush: () => merged([
    part(new THREE.IcosahedronGeometry(1.2, 1), 0x3d6e26, 0, 0.7, 0, 0, 0, 0, 1.3, 0.8, 1),
    part(new THREE.IcosahedronGeometry(0.9, 1), 0x4a7e2c, 0.8, 0.6, 0.3),
  ]),
  rock: () => merged([part(new THREE.DodecahedronGeometry(1.2, 0), 0x8a8580, 0, 0.5, 0, 0.3, 0.5, 0.1, 1.3, 0.8, 1)]),
  snowrock: () => merged([
    part(new THREE.DodecahedronGeometry(1.2, 0), 0x7d828a, 0, 0.5, 0, 0.3, 0.5, 0.1, 1.3, 0.8, 1),
    part(new THREE.DodecahedronGeometry(1.0, 0), 0xf4f7fb, 0, 0.95, 0, 0.3, 0.5, 0.1, 1.2, 0.35, 0.9),
  ]),
  lavarock: () => merged([
    part(new THREE.DodecahedronGeometry(1.4, 0), 0x2b2321, 0, 0.6, 0, 0.3, 0.5, 0.1, 1.2, 1.0, 1),
    part(new THREE.DodecahedronGeometry(0.9, 0), 0x3a2a24, 0.9, 0.4, 0.4),
  ]),
  deadtree: () => merged([
    part(new THREE.CylinderGeometry(0.15, 0.3, 4, 6), 0x2a2420, 0, 2, 0),
    part(new THREE.CylinderGeometry(0.06, 0.12, 2, 5), 0x2a2420, 0.6, 3.4, 0, 0, 0, -0.8),
    part(new THREE.CylinderGeometry(0.06, 0.12, 1.6, 5), 0x2a2420, -0.5, 2.8, 0.2, 0.2, 0, 0.9),
  ]),
  cactus: () => merged([
    part(new THREE.CylinderGeometry(0.45, 0.5, 5, 9), 0x3f7a3a, 0, 2.5, 0),
    part(new THREE.SphereGeometry(0.45, 9, 6), 0x3f7a3a, 0, 5, 0),
    part(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 8), 0x3f7a3a, 0.8, 2.2, 0, 0, 0, Math.PI / 2),
    part(new THREE.CylinderGeometry(0.3, 0.3, 1.8, 8), 0x3f7a3a, 1.3, 3.0, 0),
    part(new THREE.CylinderGeometry(0.28, 0.28, 1.0, 8), 0x3f7a3a, -0.7, 3.0, 0, 0, 0, Math.PI / 2),
    part(new THREE.CylinderGeometry(0.28, 0.28, 1.4, 8), 0x3f7a3a, -1.1, 3.6, 0),
  ]),
  mesa: () => merged([part(new THREE.CylinderGeometry(14, 20, 26, 9), 0xb5643a, 0, 13, 0),
    part(new THREE.CylinderGeometry(20.5, 21, 3, 9), 0x9a4f2c, 0, 4, 0)]),
  palm: () => {
    const parts = [];
    for (let i = 0; i < 6; i++) parts.push(part(new THREE.CylinderGeometry(0.22, 0.28, 1.3, 7), 0x8a6a44, i * 0.18, 0.65 + i * 1.25, 0, 0, 0, -0.12 - i * 0.02));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      parts.push(part(new THREE.BoxGeometry(3.6, 0.06, 0.8), 0x3e8a2e, 1.1 + Math.cos(a) * 1.6, 7.5, Math.sin(a) * 1.6, 0, -a, -0.45));
    }
    parts.push(part(new THREE.SphereGeometry(0.4, 7, 5), 0x6a4a2a, 1.1, 7.6, 0));
    return merged(parts);
  },
  hut: () => merged([
    part(new THREE.BoxGeometry(4, 2.6, 3.4), 0xd9b98a, 0, 1.3, 0),
    part(new THREE.ConeGeometry(3.6, 2, 4), 0xa0603a, 0, 3.6, 0, 0, Math.PI / 4),
  ]),
  snowman: () => merged([
    part(new THREE.SphereGeometry(0.9, 12, 9), 0xf8fbff, 0, 0.8, 0),
    part(new THREE.SphereGeometry(0.65, 12, 9), 0xf8fbff, 0, 2.0, 0),
    part(new THREE.SphereGeometry(0.45, 12, 9), 0xf8fbff, 0, 2.95, 0),
    part(new THREE.ConeGeometry(0.08, 0.5, 6), 0xff7a00, 0, 2.95, 0.6, Math.PI / 2, 0, 0),
    part(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 10), 0x111111, 0, 3.5, 0),
  ]),
  fence: () => merged([ // hay bale
    part(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 12), 0xd8b45a, 0, 0.75, 0, 0, 0, Math.PI / 2),
  ]),
};

function makeStars() {
  const g = new THREE.BufferGeometry();
  const pos = [];
  for (let i = 0; i < 2500; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.random() * 0.45 * Math.PI;
    const r = 1800;
    pos.push(Math.cos(u) * Math.cos(v) * r, Math.sin(v) * r + 50, Math.sin(u) * Math.cos(v) * r);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false }));
}

export class TrackWorld {
  constructor(def, quality) {
    this.def = def;
    this.theme = THEMES[def.theme];
    this.quality = quality;
    this.path = new TrackPath(def);
    this.group = new THREE.Group();
    this.animated = [];
    this.rand = rng(def.id);
    this.wallLat = this.path.half + SHOULDER;
    this.build();
  }

  terrainHeight(x, z, near) {
    const p = this.path, th = this.theme;
    const { d, idx } = near || p.nearest(x, z);
    const ty = p.py[idx];
    const inner = this.wallLat + 4;
    const t = smoothstep(inner, inner + 70, d);
    let hills = Math.sin(x * 0.012 + 1.3) * Math.cos(z * 0.010 + 0.4) * 1.0 + Math.sin(x * 0.027 - z * 0.023) * 0.45 + Math.cos(z * 0.041 + x * 0.013) * 0.2;
    let amp = 8, base = ty;
    switch (def_theme(th)) {
      case 'snow': amp = 16; base = ty + 6; break;
      case 'desert': amp = 6; base = ty + 1; break;
      case 'night': amp = 0; break;
      case 'volcano': amp = 12; base = ty + 3; break;
      case 'water': amp = 3; base = ty - 9 * smoothstep(60, 170, d); break;
      default: amp = 9; base = ty + 2;
    }
    const far = base + hills * amp * smoothstep(inner, inner + 120, d);
    return THREE.MathUtils.lerp(ty - 0.35, far, t);
  }

  build() {
    const p = this.path, th = this.theme, def = this.def, half = p.half;
    const night = th.time === 'night';
    const g = this.group;

    // ---- road ----
    const roadTex = TX.roadTexture(th.road, night);
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: night ? 0.55 : 0.85, metalness: 0.0 });
    const road = new THREE.Mesh(ribbon(p, -half, half, 0.05, 0.05, 14), roadMat);
    road.receiveShadow = true;
    g.add(road);

    // ---- shoulders (off-road strip up to the barrier, then beyond) ----
    const shTex = TX.groundTexture(th.shoulder, th.ground, night ? 'dirt' : (def.theme === 'meadow' || def.theme === 'forest' ? 'grass' : 'dirt'));
    shTex.repeat.set(1, 1);
    const shMat = new THREE.MeshStandardMaterial({ map: shTex, roughness: 1 });
    const outer = this.wallLat + 6;
    for (const side of [-1, 1]) {
      const geo = side < 0 ? ribbon(p, -outer, -half, -0.25, 0.02, 10) : ribbon(p, half, outer, 0.02, -0.25, 10);
      // world-space style UVs across
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (outer - half) / 10);
      const m = new THREE.Mesh(geo, shMat);
      m.receiveShadow = true;
      g.add(m);
    }

    // ---- curbs on corners ----
    const curbFlag = new Uint8Array(p.N);
    for (let i = 0; i < p.N; i++) if (Math.abs(p.curvSmooth[i]) > 0.007) for (let k = -6; k <= 6; k++) curbFlag[p.wrap(i + k)] = 1;
    const curbMat = new THREE.MeshStandardMaterial({ map: TX.curbTexture(), roughness: 0.7 });
    for (const side of [-1, 1]) {
      const a = side < 0 ? -half - 1.3 : half, b = side < 0 ? -half : half + 1.3;
      const geo = ribbon(p, a, b, side < 0 ? 0.02 : 0.1, side < 0 ? 0.1 : 0.02, 4, k => curbFlag[k]);
      const m = new THREE.Mesh(geo, curbMat);
      m.receiveShadow = true;
      g.add(m);
    }

    // ---- barriers ----
    const barTex = TX.barrierTexture(night);
    const barMat = new THREE.MeshStandardMaterial({ map: barTex, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide, emissive: night ? 0x0a5a70 : 0x000000, emissiveMap: night ? barTex : null, emissiveIntensity: night ? 1.2 : 0 });
    const wl = this.wallLat;
    for (const side of [-1, 1]) {
      const L = side * wl;
      const wall = ribbonVertical(p, L, -0.3, 1.1, 4);
      const m = new THREE.Mesh(wall, barMat);
      m.castShadow = this.quality.shadows; m.receiveShadow = true;
      g.add(m);
      const cap = new THREE.Mesh(ribbon(p, L - 0.25, L + 0.25, 1.1, 1.1, 4), new THREE.MeshStandardMaterial({ color: night ? 0x22262e : 0xdddddd, roughness: 0.4, metalness: 0.5 }));
      g.add(cap);
    }

    // ---- start / finish line ----
    const chk = new THREE.Mesh(new THREE.PlaneGeometry(p.width, 2.4), new THREE.MeshStandardMaterial({ map: TX.checkerTexture(), roughness: 0.7 }));
    const sp = p.pointAt(0, 0);
    chk.rotation.x = -Math.PI / 2;
    chk.rotation.z = p.headingAt(0) + Math.PI; // align across track
    chk.position.set(sp.x, sp.y + 0.07, sp.z);
    chk.receiveShadow = true;
    g.add(chk);
    this.buildGantry();
    this.buildGrandstand();

    // ---- boost pads ----
    this.boostPads = [];
    const padTex = TX.boostTexture();
    const padMat = new THREE.MeshStandardMaterial({ map: padTex, emissive: 0xff8a00, emissiveMap: padTex, emissiveIntensity: 1.3, roughness: 0.4 });
    for (const f of def.boosts || []) {
      const s = f * p.length;
      const i = p.wrap(Math.round(s / p.ds));
      const lat = THREE.MathUtils.clamp(p.line[i] * 0.8, -half + 3, half - 3);
      const pt = p.pointAt(s, lat);
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6), padMat);
      pad.rotation.order = 'YXZ';
      pad.rotation.y = p.headingAt(s) + Math.PI;
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(pt.x, pt.y + 0.08, pt.z);
      g.add(pad);
      this.boostPads.push({ s, lat, halfW: 1.9, halfL: 3.2 });
    }

    // ---- terrain ----
    this.buildTerrain();
    // ---- water / lava ----
    const b = p.bounds();
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    if (th.water) {
      const wt = TX.waterTexture(); wt.repeat.set(60, 60);
      const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: th.water, roughness: 0.08, metalness: 0.4, normalMap: null, map: wt, transparent: true, opacity: 0.92 }));
      water.rotation.x = -Math.PI / 2;
      water.position.set(cx, -2.2, cz);
      g.add(water);
      this.animated.push(t => { wt.offset.set(t * 0.01, t * 0.006); });
    }
    if (th.lava) {
      const lt = TX.waterTexture(); lt.repeat.set(30, 30);
      const lavaMat = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff4a00, emissiveIntensity: 1.6, emissiveMap: lt, roughness: 0.6 });
      const lava = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), lavaMat);
      lava.rotation.x = -Math.PI / 2;
      lava.position.set(cx, -1.2, cz);
      g.add(lava);
      this.animated.push(t => { lt.offset.set(t * 0.004, -t * 0.003); lavaMat.emissiveIntensity = 1.4 + Math.sin(t * 1.3) * 0.3; });
      // volcano cone in the distance
      const cone = new THREE.Mesh(new THREE.ConeGeometry(260, 300, 24, 6, true), new THREE.MeshStandardMaterial({ color: 0x2a201c, roughness: 1, flatShading: true }));
      jitter(cone.geometry, 18, this.rand);
      cone.position.set(cx + (b.maxX - b.minX) * 0.5 + 450, 120, cz - 500);
      g.add(cone);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(70, 16, 8), new THREE.MeshBasicMaterial({ color: 0xff5a10, fog: false }));
      glow.position.copy(cone.position).add(new THREE.Vector3(0, 150, 0));
      glow.scale.y = 0.3;
      g.add(glow);
    }

    this.buildMountains();
    this.buildScenery();
    if (night) this.buildLamps();
  }

  buildGantry() {
    const p = this.path, g = this.group;
    const s = 0, h = p.headingAt(s);
    const base = p.pointAt(s, 0);
    const gantry = new THREE.Group();
    gantry.position.copy(base);
    gantry.rotation.y = h;
    const mat = new THREE.MeshStandardMaterial({ color: 0x30343a, metalness: 0.7, roughness: 0.35 });
    const span = p.width + 4;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8, 0.8), mat);
      post.position.set(side * span / 2, 4, 0);
      post.castShadow = true;
      gantry.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.8, 1.6, 1.0), mat);
    beam.position.set(0, 7.6, 0); beam.castShadow = true;
    gantry.add(beam);
    const bt = TX.bannerTexture('TURBO CIRCUIT');
    const bm = new THREE.MeshStandardMaterial({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.35, roughness: 0.6 });
    for (const side of [-1, 1]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(span, 1.4), bm);
      banner.position.set(0, 7.6, side * 0.52);
      if (side < 0) banner.rotation.y = Math.PI;
      gantry.add(banner);
    }
    // start lights
    this.startLights = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0x000000, roughness: 0.3 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), m);
      bulb.position.set((i - 2) * 1.0, 6.3, -0.4);
      gantry.add(bulb);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.4), mat);
      box.position.set((i - 2) * 1.0, 6.3, -0.15);
      gantry.add(box);
      this.startLights.push(m);
    }
    g.add(gantry);
  }

  setStartLights(n, green = false) {
    this.startLights.forEach((m, i) => {
      if (green) { m.color.set(0x002200); m.emissive.set(0x22ff44); m.emissiveIntensity = 3; }
      else if (i < n) { m.color.set(0x330000); m.emissive.set(0xff1a1a); m.emissiveIntensity = 3; }
      else { m.color.set(0x220000); m.emissive.set(0x000000); }
    });
  }

  buildGrandstand() {
    const p = this.path, g = this.group;
    const s = 30, side = 1;
    const lat = this.wallLat + 8;
    const base = p.pointAt(s, lat * side);
    const stand = new THREE.Group();
    stand.position.copy(base);
    stand.rotation.y = p.headingAt(s) + Math.PI / 2 * side;
    const concrete = new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: 0.9 });
    const len = 46;
    for (let r = 0; r < 6; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8 * (r + 1), 1.6), concrete);
      step.position.set(0, 0.4 * (r + 1) - 0.3, -r * 1.6);
      step.castShadow = true; step.receiveShadow = true;
      stand.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.3, 11), new THREE.MeshStandardMaterial({ color: 0xc4141c, roughness: 0.5 }));
    roof.position.set(0, 9, -4.5); roof.rotation.x = 0.08; roof.castShadow = true;
    stand.add(roof);
    for (const x of [-len / 2, 0, len / 2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9, 0.4), concrete);
      col.position.set(x, 4.5, -9); stand.add(col);
    }
    // crowd
    const crowdCount = Math.floor(260 * this.quality.scenery) + 40;
    const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.22, 0.5, 2, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), crowdCount);
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < crowdCount; i++) {
      const r = Math.floor(this.rand() * 6);
      m4.makeTranslation((this.rand() - 0.5) * (len - 2), 0.8 * (r + 1) + 0.15, -r * 1.6 + (this.rand() - 0.5) * 0.6);
      crowd.setMatrixAt(i, m4);
      crowd.setColorAt(i, c.setHSL(this.rand(), 0.6, 0.45 + this.rand() * 0.2));
    }
    stand.add(crowd);
    this.crowd = crowd;
    g.add(stand);
  }

  buildTerrain() {
    const p = this.path, th = this.theme;
    const b = p.bounds();
    const margin = 320;
    const w = b.maxX - b.minX + margin * 2, h = b.maxZ - b.minZ + margin * 2;
    const seg = Math.round(Math.min(200, Math.max(100, Math.max(w, h) / 7)));
    const geo = new THREE.PlaneGeometry(w, h, seg, seg);
    geo.rotateX(-Math.PI / 2);
    geo.translate((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c1 = new THREE.Color(1, 1, 1);
    // coarse nearest: test every 3rd sample then refine
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let best = 0, bd = Infinity;
      for (let k = 0; k < p.N; k += 3) {
        const d = (x - p.px[k]) ** 2 + (z - p.pz[k]) ** 2;
        if (d < bd) { bd = d; best = k; }
      }
      for (let k = -3; k <= 3; k++) {
        const j = p.wrap(best + k);
        const d = (x - p.px[j]) ** 2 + (z - p.pz[j]) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      const y = this.terrainHeight(x, z, { d: Math.sqrt(bd), idx: best });
      pos.setY(i, y);
      const n = 0.85 + 0.15 * Math.sin(x * 0.05) * Math.cos(z * 0.043) + (Math.random() - 0.5) * 0.04;
      colors[i * 3] = c1.r * n; colors[i * 3 + 1] = c1.g * n; colors[i * 3 + 2] = c1.b * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const kind = (this.def.theme === 'meadow' || this.def.theme === 'forest') ? 'grass' : 'dirt';
    const tex = TX.groundTexture(th.ground, th.ground2, kind).clone();
    tex.needsUpdate = true;
    tex.repeat.set(w / 14, h / 14);
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 1 }));
    terrain.receiveShadow = true;
    this.group.add(terrain);
    this.terrainBounds = { minX: b.minX - margin, maxX: b.maxX + margin, minZ: b.minZ - margin, maxZ: b.maxZ + margin };
  }

  buildMountains() {
    const t = this.def.theme;
    if (t === 'night' || t === 'beach' || t === 'sunset') return;
    const p = this.path, b = p.bounds();
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const R = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 700;
    const col = { meadow: 0x6a7f5a, desert: 0xa8673e, snow: 0xe8eef5, volcano: 0x2c2420, forest: 0x5a6a4a }[t] || 0x777777;
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 1, flatShading: true });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + this.rand() * 0.2;
      const hgt = 160 + this.rand() * 220;
      const geo = new THREE.ConeGeometry(180 + this.rand() * 120, hgt, 9, 4);
      jitter(geo, 22, this.rand);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(cx + Math.cos(a) * R * (1 + this.rand() * 0.3), hgt / 2 - 30, cz + Math.sin(a) * R * (1 + this.rand() * 0.3));
      this.group.add(m);
      if (t === 'snow' || t === 'meadow' || t === 'forest') {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(geo.parameters.radius * 0.36, hgt * 0.36, 9, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }));
        cap.position.copy(m.position).add(new THREE.Vector3(0, hgt * 0.33, 0));
        this.group.add(cap);
      }
    }
  }

  buildScenery() {
    const p = this.path, th = this.theme, q = this.quality;
    const types = th.scenery.map(t => (t === 'pine' && this.def.theme === 'snow') ? 'snowpine' : t);
    const tb = this.terrainBounds;
    const counts = {};
    const night = th.time === 'night';
    const total = Math.floor((night ? 260 : 700) * q.scenery);
    const placements = {};
    let tries = 0;
    while (tries++ < total * 6 && Object.values(placements).reduce((a, v) => a + v.length, 0) < total) {
      const x = tb.minX + this.rand() * (tb.maxX - tb.minX);
      const z = tb.minZ + this.rand() * (tb.maxZ - tb.minZ);
      const near = p.nearest(x, z);
      const type = types[Math.floor(this.rand() * types.length)];
      const minD = type === 'mesa' ? 90 : type === 'building' ? this.wallLat + 24 : this.wallLat + 3;
      const maxD = type === 'mesa' ? 300 : night ? 120 : 230;
      if (near.d < minD || near.d > maxD) continue;
      const y = this.terrainHeight(x, z, near);
      if ((th.water) && y < -1.6) continue;
      if (th.lava && y < -0.8) continue;
      (placements[type] = placements[type] || []).push({ x, y, z });
    }
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), v3 = new THREE.Vector3(), c = new THREE.Color();
    for (const [type, list] of Object.entries(placements)) {
      if (type === 'building') { this.buildBuildings(list); continue; }
      if (type === 'lamp') continue;
      const geo = PREFABS[type]();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: type !== 'cactus' });
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((pt, i) => {
        const sc = type === 'mesa' ? 0.7 + this.rand() * 0.8 : 0.75 + this.rand() * 0.6;
        q4.setFromAxisAngle(v3.set(0, 1, 0), this.rand() * Math.PI * 2);
        s3.set(sc, sc * (0.85 + this.rand() * 0.3), sc);
        m4.compose(v3.set(pt.x, pt.y - 0.1, pt.z), q4, s3);
        inst.setMatrixAt(i, m4);
        if (type === 'autumn') inst.setColorAt(i, c.setHSL(0.02 + this.rand() * 0.11, 0.85, 0.42 + this.rand() * 0.1));
        else inst.setColorAt(i, c.setHSL(0, 0, 0.85 + this.rand() * 0.25));
      });
      inst.castShadow = q.shadows && type !== 'mesa';
      inst.receiveShadow = true;
      this.group.add(inst);
      counts[type] = list.length;
    }
  }

  buildBuildings(list) {
    const mats = [1, 2, 3].map(seed => {
      const t = TX.windowTexture(seed);
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.6, metalness: 0.2 });
    });
    const roof = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const per = [[], [], []];
    list.forEach((pt, i) => per[i % 3].push(pt));
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), v3 = new THREE.Vector3();
    per.forEach((pts, k) => {
      if (!pts.length) return;
      const inst = new THREE.InstancedMesh(box, [mats[k], mats[k], roof, roof, mats[k], mats[k]], pts.length);
      pts.forEach((pt, i) => {
        const w = 12 + this.rand() * 14, d = 12 + this.rand() * 14, h = 18 + this.rand() * 70;
        q4.setFromAxisAngle(v3.set(0, 1, 0), Math.floor(this.rand() * 4) * Math.PI / 2 + (this.rand() - 0.5) * 0.3);
        m4.compose(v3.set(pt.x, pt.y - 0.5, pt.z), q4, s3.set(w, h, d));
        inst.setMatrixAt(i, m4);
      });
      inst.castShadow = this.quality.shadows;
      inst.receiveShadow = true;
      this.group.add(inst);
    });
  }

  buildLamps() {
    const p = this.path;
    const spacing = 36;
    const n = Math.floor(p.length / spacing);
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7, 6); poleGeo.translate(0, 3.5, 0);
    const armGeo = new THREE.BoxGeometry(2.2, 0.15, 0.15); armGeo.translate(-1.0, 7, 0);
    const pole = merged([part(poleGeo, 0x444a55), part(armGeo, 0x444a55)]);
    const poles = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4 }), n * 2);
    const glowTex = TX.glowTexture();
    const bulbs = [];
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1);
    let k = 0;
    const glowGeo = new THREE.BufferGeometry();
    const gp = [];
    for (let i = 0; i < n; i++) {
      const s = i * spacing + 10;
      for (const side of [-1, 1]) {
        const lat = side * (this.wallLat + 1.2);
        const pt = p.pointAt(s, lat);
        const hdg = p.headingAt(s);
        q4.setFromAxisAngle(v3.set(0, 1, 0), side > 0 ? hdg + Math.PI : hdg);
        m4.compose(v3.copy(pt), q4, s3);
        poles.setMatrixAt(k++, m4);
        const lp = p.pointAt(s, side * (this.wallLat - 0.9));
        gp.push(lp.x, lp.y + 6.85, lp.z);
      }
    }
    glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    const glow = new THREE.Points(glowGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffd9a0, size: 4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.group.add(poles, glow);
    // light pools on the road (cheap fake lighting)
    const poolTex = TX.glowTexture();
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xc09050, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 });
    const poolGeo = new THREE.PlaneGeometry(16, 16); poolGeo.rotateX(-Math.PI / 2);
    const pools = new THREE.InstancedMesh(poolGeo, poolMat, n * 2);
    k = 0;
    for (let i = 0; i < n; i++) {
      const s = i * spacing + 10;
      for (const side of [-1, 1]) {
        const lp = p.pointAt(s, side * (this.wallLat - 4));
        m4.makeTranslation(lp.x, lp.y + 0.12, lp.z);
        pools.setMatrixAt(k++, m4);
      }
    }
    this.group.add(pools);
  }

  // Sky, fog, lights, environment map.
  setupEnvironment(scene, renderer) {
    const th = this.theme;
    const lights = new THREE.Group();
    const hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2] * (th.time === 'night' ? 1.3 : 0.55));
    lights.add(hemi);
    const sun = new THREE.DirectionalLight(th.sunColor, th.sunIntensity);
    const q = this.quality;
    sun.castShadow = q.shadows;
    if (q.shadows) {
      sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      const S = 70;
      Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 });
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
    }
    lights.add(sun, sun.target);
    this.sun = sun;
    this.lights = lights;
    scene.add(lights);

    const sunDir = new THREE.Vector3();
    if (th.sky) {
      const sky = new Sky();
      sky.scale.setScalar(10000);
      const u = sky.material.uniforms;
      u.turbidity.value = th.sky.turbidity;
      u.rayleigh.value = th.sky.rayleigh;
      u.mieCoefficient.value = 0.005;
      u.mieDirectionalG.value = 0.8;
      const phi = THREE.MathUtils.degToRad(90 - th.sky.elevation);
      const theta = THREE.MathUtils.degToRad(th.sky.azimuth);
      sunDir.setFromSphericalCoords(1, phi, theta);
      u.sunPosition.value.copy(sunDir);
      // environment map from the sky
      const pm = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      const sky2 = sky.clone(); envScene.add(sky2);
      this.envMap = pm.fromScene(envScene, 0, 0.1, 20000).texture;
      pm.dispose();
      scene.environment = this.envMap;
      scene.environmentIntensity = th.time === 'sunset' ? 0.35 : 0.45;
      scene.background = null;
      scene.add(sky);
      this.sky = sky;
    } else {
      sunDir.set(-0.4, 0.8, 0.3).normalize();
      scene.background = new THREE.Color(th.skyColor);
      const stars = makeStars();
      scene.add(stars);
      this.sky = stars;
      // dim city-glow environment
      const pm = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x1a2033);
      this.envMap = pm.fromScene(envScene).texture;
      pm.dispose();
      scene.environment = this.envMap;
      scene.environmentIntensity = 0.6;
      // moon
      const moon = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false }));
      moon.position.copy(sunDir).multiplyScalar(1500);
      this.sky.add(moon);
    }
    this.sunDir = sunDir.clone().normalize();
    scene.fog = new THREE.FogExp2(th.fog, th.fogDensity);
  }

  // keep the shadow camera centred on the focus point
  updateLights(focus) {
    if (!this.sun) return;
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDir.y > 0.15 ? this.sunDir : new THREE.Vector3(this.sunDir.x, 0.35, this.sunDir.z).normalize(), 200);
    if (this.sky && this.sky.isPoints) this.sky.position.set(focus.x, 0, focus.z);
  }

  update(t) {
    for (const f of this.animated) f(t);
  }

  dispose() {
    this.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    if (this.envMap) this.envMap.dispose();
  }
}

function def_theme(th) {
  if (th.water) return 'water';
  if (th.lava) return 'volcano';
  if (th.time === 'night') return 'night';
  if (th.scenery.includes('cactus')) return 'desert';
  if (th.scenery.includes('snowman')) return 'snow';
  return 'default';
}

function jitter(geo, amt, rand) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > -geo.parameters.height / 2 + 1) {
      pos.setX(i, pos.getX(i) + (rand() - 0.5) * amt);
      pos.setZ(i, pos.getZ(i) + (rand() - 0.5) * amt);
      pos.setY(i, pos.getY(i) + (rand() - 0.5) * amt * 0.5);
    }
  }
  geo.computeVertexNormals();
}

function ribbonVertical(path, lat, y0, y1, vScale) {
  const pos = [], uv = [], idx = [];
  const N = path.N;
  for (let i = 0; i <= N; i++) {
    const k = i % N;
    const x = path.px[k] + path.rx[k] * lat, z = path.pz[k] + path.rz[k] * lat, y = path.py[k];
    pos.push(x, y + y0, z, x, y + y1, z);
    const s = i * path.ds;
    uv.push(s / vScale, 0, s / vScale, 1);
    if (i > 0) { const a = (i - 1) * 2, b = i * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
