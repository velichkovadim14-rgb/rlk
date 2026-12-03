// AI driver: follows the racing line, brakes for corners, drifts, avoids other karts.
export class AIDriver {
  constructor(kart, skill, difficulty, rand = Math.random) {
    this.kart = kart;
    this.skill = skill;            // 0..1 personal skill variation
    this.diff = difficulty;
    this.rand = rand;
    this.offset = (rand() - 0.5) * 3; // personal lateral preference
    this.offsetTarget = this.offset;
    this.wobble = 0;
    this.mistakeTimer = 3 + rand() * 6;
    this.mistake = 0;
    this.driftHold = 0;
  }

  update(dt, karts, leaderProgress, playerProgress) {
    const k = this.kart, p = k.path;
    const inp = k.input;
    const speed = Math.max(0, k.vF);

    // difficulty scaling + rubber banding relative to the player
    let mul = this.diff.ai * (0.965 + this.skill * 0.05);
    if (playerProgress != null) {
      const gap = k.progress - playerProgress; // + ahead of player
      const rb = this.diff.rubber;
      mul *= 1 - Math.max(-1, Math.min(1, gap / 120)) * rb;
    }
    k.speedMul = mul;

    // occasionally change preferred lane
    if (this.rand() < dt * 0.15) this.offsetTarget = (this.rand() - 0.5) * 4;
    this.offset += (this.offsetTarget - this.offset) * dt * 0.5;

    // avoidance: look for karts just ahead
    let avoid = 0;
    for (const o of karts) {
      if (o === k || o.eliminated) continue;
      let ds = o.s - k.s;
      if (ds < -p.length / 2) ds += p.length;
      if (ds > p.length / 2) ds -= p.length;
      if (ds > 0 && ds < 14) {
        const dl = o.lateral - k.lateral;
        if (Math.abs(dl) < 2.4) avoid += (dl > 0 ? -1 : 1) * (1 - ds / 14) * 3.2;
      }
    }

    // mistakes
    this.mistakeTimer -= dt;
    if (this.mistakeTimer < 0) {
      this.mistakeTimer = 4 + this.rand() * 8;
      if (this.rand() < this.diff.mistakes) this.mistake = 0.6 + this.rand() * 0.8;
    }
    if (this.mistake > 0) this.mistake -= dt;

    // target point ahead on racing line
    const look = 7 + speed * 0.55;
    const ti = p.wrap(k.idx + Math.round(look / p.ds));
    const lim = p.half - 1.4;
    const lat = Math.max(-lim, Math.min(lim, p.line[ti] * 0.7 - p.curvSmooth[ti] * 60 + this.offset * 0.5 + avoid));
    const tx = p.px[ti] + p.rx[ti] * lat, tz = p.pz[ti] + p.rz[ti] * lat;
    const dx = tx - k.x, dz = tz - k.z;
    const desired = Math.atan2(dx, dz);
    let diff = desired - k.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    let steer = -diff * 2.6;
    if (this.mistake > 0) steer += Math.sin(this.mistake * 9) * 0.6;
    steer = Math.max(-1, Math.min(1, steer));

    // speed control: max curvature over the upcoming stretch
    let maxC = 0;
    const span = Math.round((12 + speed * 1.1) / p.ds);
    for (let j = 2; j < span; j += 2) maxC = Math.max(maxC, Math.abs(p.curvSmooth[p.wrap(k.idx + j)]));
    const grip = 0.75 + k.def.handling * 0.05;
    const vMax = Math.sqrt((15 * grip) / Math.max(maxC, 0.0008));
    let throttle = 1, brake = 0;
    if (speed > vMax + 2) { throttle = 0; brake = Math.min(1, (speed - vMax) / 6); }
    else if (speed > vMax) throttle = 0.3;

    // drifting through long corners (better AI drifts more)
    const curNow = p.curvSmooth[p.wrap(k.idx + 6)];
    const wantDrift = this.diff.ai >= 0.94 && Math.abs(curNow) > 0.012 && speed > 15;
    if (wantDrift && !k.drifting && Math.abs(steer) > 0.3 && this.driftHold <= 0) this.driftHold = 0.8 + this.rand() * 1.4 * this.skill + (this.diff.ai > 1 ? 1 : 0);
    this.driftHold -= dt;
    if (k.drifting && (steer * k.driftDir < -0.25 || Math.abs(curNow) < 0.004 || (Math.sign(curNow) !== k.driftDir && Math.abs(curNow) > 0.008))) this.driftHold = Math.min(this.driftHold, 0);
    inp.drift = this.driftHold > 0;
    if (this.driftHold < 0) this.driftHold = 0;

    // recover if pointing the wrong way / stuck on a wall
    if (Math.abs(diff) > 1.8 && speed < 6) { steer = -steer; throttle = 0; brake = 1; }

    inp.steer = steer;
    inp.throttle = throttle;
    inp.brake = brake;
  }
}
