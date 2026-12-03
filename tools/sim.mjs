// Headless AI simulation for tuning: node tools/sim.mjs [trackId] [seconds]
import { TRACKS, KARTS, DIFFICULTIES } from '../src/data.js';
import { TrackPath, SHOULDER } from '../src/trackPath.js';
import { Kart } from '../src/kart.js';
import { AIDriver } from '../src/ai.js';
const id = process.argv[2] || 'meadows', secs = +(process.argv[3] || 120);
const def = TRACKS.find(t => t.id === id);
const path = new TrackPath(def);
const world = { path, wallLat: path.half + SHOULDER, boostPads: [] };
const karts = [], ais = [];
for (let i = 0; i < 8; i++) {
  const k = new Kart(KARTS[i], null, world, {});
  k.reset(path.length - 8 - Math.floor(i / 2) * 7, (i % 2 ? 1 : -1) * path.half * 0.42);
  karts.push(k); ais.push(new AIDriver(k, Math.random(), DIFFICULTIES[2]));
}
let t = 0, walls = 0, off = 0, n = 0;
const dt = 1 / 120;
while (t < secs) {
  for (const a of ais) a.update(dt, karts, 0, null);
  for (const k of karts) { k.update(dt, t); for (const e of k.events) if (e.type === 'wall') walls++; k.events.length = 0; if (k.offroad) off++; n++; }
  t += dt;
  if (Math.abs(t - Math.round(t)) < dt / 2 && Math.round(t) % 10 === 0 && Math.round(t) <= 20) console.log(Math.round(t), karts.slice(0, 3).map(k => `lat=${k.lateral.toFixed(1)} v=${k.speed.toFixed(1)} line=${path.line[k.idx].toFixed(1)}`).join(' | '));
}
console.log(`${def.name}: L=${path.length.toFixed(0)} walls=${walls} offroad=${(100 * off / n).toFixed(1)}%`);
karts.forEach(k => console.log(k.name.padEnd(8), 'laps', k.lap, 'best', k.bestLap.toFixed(2), 'avg v', (k.progress / secs).toFixed(1)));
