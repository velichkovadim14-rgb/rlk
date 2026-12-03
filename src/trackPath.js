// Pure track geometry: centre line sampling, projection and racing line.
import * as THREE from 'three';

export const SHOULDER = 7;      // off-road strip width beyond the road edge on each side
export const SAMPLE_SPACING = 2; // metres between centre-line samples

export function controlPoints(def) {
  const pts = [];
  if (def.polar) {
    const { R, sx = 1, sz = 1, harm, elev } = def.polar;
    const N = 80;
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      let r = 1;
      for (const [k, a, ph] of harm) r += a * Math.sin(k * th + ph);
      let y = 0;
      for (const [k, a, ph] of elev) y += a * Math.sin(k * th + ph);
      pts.push(new THREE.Vector3(Math.cos(th) * R * r * sx, y, -Math.sin(th) * R * r * sz));
    }
  } else {
    const s = def.scale || 6;
    for (const [x, z, y] of def.points) pts.push(new THREE.Vector3(x * s, y * 1.6, z * s));
  }
  // normalise elevation so the lowest point sits at y = 0
  let minY = Infinity;
  for (const p of pts) minY = Math.min(minY, p.y);
  for (const p of pts) p.y -= minY;
  return pts;
}

export class TrackPath {
  constructor(def) {
    this.def = def;
    this.width = def.width;
    this.half = def.width / 2;
    this.curve = new THREE.CatmullRomCurve3(controlPoints(def), true, 'centripetal', 0.5);
    this.length = this.curve.getLength();
    const N = Math.max(100, Math.round(this.length / SAMPLE_SPACING));
    this.N = N;
    this.ds = this.length / N;
    const sp = this.curve.getSpacedPoints(N);
    this.px = new Float32Array(N); this.py = new Float32Array(N); this.pz = new Float32Array(N);
    for (let i = 0; i < N; i++) { this.px[i] = sp[i].x; this.py[i] = sp[i].y; this.pz[i] = sp[i].z; }
    this.tx = new Float32Array(N); this.tz = new Float32Array(N);   // horizontal unit tangent
    this.rx = new Float32Array(N); this.rz = new Float32Array(N);   // right vector
    this.slope = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      let dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      this.tx[i] = dx; this.tz[i] = dz;
      this.rx[i] = -dz; this.rz[i] = dx;
      this.slope[i] = (this.py[b] - this.py[a]) / (2 * this.ds);
    }
    // signed curvature (positive = turning right), per metre
    this.curv = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 2 + N) % N, b = (i + 2) % N;
      const cr = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b];
      const dot = this.tx[a] * this.tx[b] + this.tz[a] * this.tz[b];
      this.curv[i] = Math.atan2(cr, dot) / (4 * this.ds);
    }
    this.buildRacingLine();
  }

  wrap(i) { return ((i % this.N) + this.N) % this.N; }

  buildRacingLine() {
    const N = this.N;
    const smooth = (src, w) => {
      const out = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let s = 0;
        for (let k = -w; k <= w; k++) s += src[this.wrap(i + k)];
        out[i] = s / (2 * w + 1);
      }
      return out;
    };
    const k = smooth(this.curv, 10);
    this.curvSmooth = k;
    const lim = this.half - 2.4;
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const inside = k[i] * 260;           // ~ inside of corner at apex
      const ahead = k[this.wrap(i + 22)] * 160; // swing outside before entering
      raw[i] = Math.max(-lim, Math.min(lim, inside - 0.6 * ahead));
    }
    this.line = smooth(raw, 12);
  }

  // Projects a world (x,z) position onto the centre line.
  // hint: previous sample index (or -1 for a full search).
  project(x, z, hint = -1, out = {}) {
    const N = this.N;
    let best = -1, bestD = Infinity;
    if (hint < 0) {
      for (let i = 0; i < N; i++) {
        const d = (x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    } else {
      for (let k = -25; k <= 25; k++) {
        const i = this.wrap(hint + k);
        const d = (x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    // choose the segment (best-1,best) or (best,best+1)
    let i0 = best, i1 = this.wrap(best + 1);
    let ex = this.px[i1] - this.px[i0], ez = this.pz[i1] - this.pz[i0];
    let t = ((x - this.px[i0]) * ex + (z - this.pz[i0]) * ez) / (ex * ex + ez * ez);
    if (t < 0) {
      i1 = i0; i0 = this.wrap(best - 1);
      ex = this.px[i1] - this.px[i0]; ez = this.pz[i1] - this.pz[i0];
      t = ((x - this.px[i0]) * ex + (z - this.pz[i0]) * ez) / (ex * ex + ez * ez);
    }
    t = Math.max(0, Math.min(1, t));
    const cx = this.px[i0] + ex * t, cz = this.pz[i0] + ez * t;
    const rx = this.rx[i0] * (1 - t) + this.rx[i1] * t;
    const rz = this.rz[i0] * (1 - t) + this.rz[i1] * t;
    const rl = Math.hypot(rx, rz) || 1;
    out.idx = i0;
    out.t = t;
    out.s = (i0 + t) * this.ds;
    out.rx = rx / rl; out.rz = rz / rl;
    out.lateral = (x - cx) * out.rx + (z - cz) * out.rz;
    out.y = this.py[i0] * (1 - t) + this.py[i1] * t;
    out.slope = this.slope[i0] * (1 - t) + this.slope[i1] * t;
    out.tx = this.tx[i0] * (1 - t) + this.tx[i1] * t;
    out.tz = this.tz[i0] * (1 - t) + this.tz[i1] * t;
    return out;
  }

  // World position at distance s along the track and lateral offset.
  pointAt(s, lateral = 0, out = new THREE.Vector3()) {
    const f = (((s / this.ds) % this.N) + this.N) % this.N;
    const i0 = Math.floor(f), i1 = (i0 + 1) % this.N, t = f - i0;
    const x = this.px[i0] * (1 - t) + this.px[i1] * t;
    const z = this.pz[i0] * (1 - t) + this.pz[i1] * t;
    const y = this.py[i0] * (1 - t) + this.py[i1] * t;
    const rx = this.rx[i0] * (1 - t) + this.rx[i1] * t;
    const rz = this.rz[i0] * (1 - t) + this.rz[i1] * t;
    return out.set(x + rx * lateral, y, z + rz * lateral);
  }

  headingAt(s) {
    const i = this.wrap(Math.round(s / this.ds));
    return Math.atan2(this.tx[i], this.tz[i]);
  }

  // distance to closest centre-line sample (brute force, for scenery placement)
  nearest(x, z) {
    let bestD = Infinity, best = 0;
    for (let i = 0; i < this.N; i += 1) {
      const d = (x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { d: Math.sqrt(bestD), idx: best };
  }

  bounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < this.N; i++) {
      minX = Math.min(minX, this.px[i]); maxX = Math.max(maxX, this.px[i]);
      minZ = Math.min(minZ, this.pz[i]); maxZ = Math.max(maxZ, this.pz[i]);
    }
    return { minX, maxX, minZ, maxZ };
  }
}
