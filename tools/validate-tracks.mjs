// Checks track layouts for overlaps / too-tight corners and writes an SVG preview.
import { writeFileSync } from 'node:fs';
import { TRACKS } from '../src/data.js';
import { TrackPath, SHOULDER } from '../src/trackPath.js';

let ok = true;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="800" style="background:#222">`;
TRACKS.forEach((def, n) => {
  const p = new TrackPath(def);
  const clear = def.width + 2 * SHOULDER + 4;
  let minSep = Infinity, minR = Infinity;
  const skip = Math.ceil((clear * 2.5) / p.ds);
  for (let i = 0; i < p.N; i++) {
    minR = Math.min(minR, 1 / Math.max(1e-6, Math.abs(p.curv[i])));
    for (let j = i + skip; j < p.N; j++) {
      if (p.N - (j - i) < skip) continue;
      const d = Math.hypot(p.px[i] - p.px[j], p.pz[i] - p.pz[j]);
      if (d < minSep) minSep = d;
    }
  }
  let maxSlope = 0; for (let i = 0; i < p.N; i++) maxSlope = Math.max(maxSlope, Math.abs(p.slope[i]));
  const bad = minSep < clear || minR < 14;
  if (bad) ok = false;
  console.log(`${bad ? 'BAD ' : 'ok  '} ${def.name.padEnd(16)} len=${p.length.toFixed(0)}m  minSep=${minSep.toFixed(1)} (need ${clear})  minRadius=${minR.toFixed(1)}  maxSlope=${maxSlope.toFixed(3)}`);
  const b = p.bounds();
  const sc = 360 / Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  const ox = (n % 4) * 400 + 20, oy = Math.floor(n / 4) * 400 + 20;
  let d = '';
  for (let i = 0; i <= p.N; i++) {
    const k = i % p.N;
    d += `${i ? 'L' : 'M'}${(ox + (p.px[k] - b.minX) * sc).toFixed(1)},${(oy + (p.pz[k] - b.minZ) * sc).toFixed(1)}`;
  }
  svg += `<path d="${d}" fill="none" stroke="#888" stroke-width="${def.width * sc}"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1"/>`;
  svg += `<circle cx="${ox + (p.px[0] - b.minX) * sc}" cy="${oy + (p.pz[0] - b.minZ) * sc}" r="5" fill="red"/>`;
  svg += `<text x="${ox}" y="${oy + 375}" fill="#fff" font-size="16">${def.name}</text>`;
});
svg += '</svg>';
if (process.argv[2]) writeFileSync(process.argv[2], svg);
process.exit(ok ? 0 : 1);
