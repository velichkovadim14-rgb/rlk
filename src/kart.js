// Arcade kart physics, lap tracking and model animation.
import * as THREE from 'three';

const tmpProj = {};

export class Kart {
  constructor(def, model, world, { isPlayer = false, name = '' } = {}) {
    this.def = def;
    this.model = model;
    this.world = world;
    this.path = world.path;
    this.isPlayer = isPlayer;
    this.name = name || def.driver;
    this.maxSpeed = 25 + def.speed * 1.8;
    this.accel = 8.5 + def.accel * 2.2;
    this.grip = 6 + def.handling * 1.1;
    this.steerRate = 1.75 + def.handling * 0.12;
    this.mass = 1 + def.weight * 0.25;
    this.radius = 1.05;
    this.speedMul = 1;    // used by AI difficulty / rubber banding
    this.events = [];     // queued events: {type, ...}
    this.reset(0, 0);
  }

  reset(s, lateral) {
    const p = this.pointOn(s, lateral);
    this.x = p.x; this.z = p.z; this.y = p.y;
    this.heading = this.path.headingAt(s);
    this.vx = 0; this.vz = 0;
    this.vF = 0; this.vR = 0;
    this.yawRate = 0;
    this.steerVis = 0;
    this.drifting = false; this.driftDir = 0; this.driftTime = 0; this.driftLevel = 0;
    this.boostTime = 0; this.boostPower = 1;
    this.padCooldown = 0;
    this.offroad = false;
    this.hop = 0; this.hopV = 0;
    this.roll = 0; this.pitch = 0;
    this.wheelSpin = 0;
    this.idx = -1;
    const pr = this.path.project(this.x, this.z, -1, tmpProj);
    this.idx = pr.idx; this.s = pr.s; this.lateral = pr.lateral;
    this.lap = 0; this.nextCp = 4;
    this.lapStart = 0; this.lapTimes = []; this.bestLap = Infinity;
    this.finished = false; this.finishTime = 0;
    this.eliminated = false;
    this.wallHit = 0;
    this.throttle = 0;
    this.rank = 0;
    this.input = { throttle: 0, brake: 0, steer: 0, drift: false };
  }

  pointOn(s, lateral) { return this.path.pointAt(s, lateral); }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get progress() { return (this.lap - 1) * this.path.length + this.s; }

  startBoost(time, power = 1.3) {
    this.boostTime = Math.max(this.boostTime, time);
    this.boostPower = Math.max(power, this.boostTime > 0 ? this.boostPower : 1);
    this.events.push({ type: 'boost', power });
  }

  update(dt, raceTime, frozen = false) {
    const inp = this.input;
    const path = this.path, world = this.world;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = -fz, rz = fx;
    let vF = this.vx * fx + this.vz * fz;
    let vR = this.vx * rx + this.vz * rz;

    if (frozen) { inp.steer = 0; }
    const throttle = frozen ? 0 : inp.throttle;
    const brake = frozen ? 0 : inp.brake;
    this.throttle = throttle;

    // off-road?
    const halfRoad = path.half;
    this.offroad = Math.abs(this.lateral) > halfRoad + 0.4;
    let maxS = this.maxSpeed * this.speedMul;
    let accel = this.accel;
    if (this.boostTime > 0) {
      this.boostTime -= dt;
      maxS *= this.boostPower;
      accel += 22;
    }
    if (this.offroad) maxS *= this.boostTime > 0 ? 0.85 : 0.55;

    // engine & brakes
    if (throttle > 0 && vF < maxS) {
      const k = Math.max(0.08, 1 - Math.pow(Math.max(0, vF) / maxS, 1.6));
      vF += accel * throttle * k * dt;
    }
    if (vF > maxS) vF -= (vF - maxS) * (this.offroad ? 2.4 : 1.4) * dt;
    if (brake > 0) {
      if (vF > 0.5) vF -= 30 * brake * dt;
      else if (vF > -9) vF -= 11 * brake * dt;
    }
    if (throttle === 0 && brake === 0) vF -= Math.sign(vF) * Math.min(Math.abs(vF), (2.2 + Math.abs(vF) * 0.06) * dt);
    if (this.offroad) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 3 * dt);
    // slope (gravity)
    const along = fx * path.tx[this.idx] + fz * path.tz[this.idx];
    vF -= 9.8 * path.slope[this.idx] * along * 0.7 * dt;

    // drifting
    const steer = inp.steer;
    const absV = Math.abs(vF);
    if (inp.drift && !this.drifting && Math.abs(steer) > 0.25 && vF > 11 && this.hop <= 0.001) {
      this.drifting = true;
      this.driftDir = Math.sign(steer);
      this.driftTime = 0; this.driftLevel = 0;
      this.hopV = 3.2;
      this.events.push({ type: 'hop' });
    }
    if (this.drifting) {
      if (!inp.drift || vF < 7 || this.offroad && vF < 12) {
        // release
        if (this.driftLevel > 0 && inp.drift === false) {
          const t = [0, 0.55, 1.0, 1.5][this.driftLevel];
          this.startBoost(t, 1.22 + this.driftLevel * 0.04);
        }
        this.drifting = false; this.driftDir = 0; this.driftLevel = 0; this.driftTime = 0;
      } else {
        const tight = 0.6 + 0.6 * Math.max(0, steer * this.driftDir);
        this.driftTime += dt * tight * (this.offroad ? 0.3 : 1);
        const lvl = this.driftTime > 2.6 ? 3 : this.driftTime > 1.6 ? 2 : this.driftTime > 0.8 ? 1 : 0;
        if (lvl > this.driftLevel) { this.driftLevel = lvl; this.events.push({ type: 'driftLevel', level: lvl }); }
      }
    }

    // steering
    const speedFactor = Math.min(1, absV / 5) * (1 - 0.28 * Math.min(1, absV / this.maxSpeed));
    let steerAmt;
    if (this.drifting) steerAmt = this.driftDir * 0.85 + steer * 0.5;
    else steerAmt = steer;
    const targetYaw = -steerAmt * this.steerRate * speedFactor * Math.sign(vF || 1);
    this.yawRate += (targetYaw - this.yawRate) * Math.min(1, dt * 12);
    this.heading += this.yawRate * dt;

    // lateral grip
    let grip = this.grip * (this.drifting ? 0.32 : 1) * (this.offroad ? 0.6 : 1);
    vR *= Math.exp(-grip * dt);
    // drifting pushes outward slightly
    if (this.drifting) vR += this.driftDir * -1.2 * dt * 0;

    // rebuild velocity in new frame
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    const nrx = -nfz, nrz = nfx;
    this.vx = nfx * vF + nrx * vR;
    this.vz = nfz * vF + nrz * vR;
    this.vF = vF; this.vR = vR;

    // integrate
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // project, walls
    const prevS = this.s;
    const pr = path.project(this.x, this.z, this.idx, tmpProj);
    const limit = world.wallLat - 0.75;
    if (Math.abs(pr.lateral) > limit) {
      const sgn = Math.sign(pr.lateral);
      const over = pr.lateral - sgn * limit;
      this.x -= pr.rx * over; this.z -= pr.rz * over;
      const vOut = this.vx * pr.rx + this.vz * pr.rz;
      if (vOut * sgn > 0) {
        this.vx -= pr.rx * vOut * 1.35;
        this.vz -= pr.rz * vOut * 1.35;
        const impact = Math.abs(vOut);
        const scrape = 1 - Math.min(0.25, 0.012 * impact + 0.01);
        this.vx *= scrape; this.vz *= scrape;
        if (impact > 2) { this.events.push({ type: 'wall', impact }); this.wallHit = 0.3; }
        if (this.drifting && impact > 4) { this.drifting = false; this.driftLevel = 0; }
        // steer the nose back along the wall
        const tH = Math.atan2(pr.tx, pr.tz);
        let d = tH - this.heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < Math.PI / 2) this.heading += d * Math.min(1, dt * 6);
      }
      pr.lateral = sgn * limit;
    }
    this.idx = pr.idx; this.s = pr.s; this.lateral = pr.lateral;
    this.groundY = pr.y;

    // boost pads
    this.padCooldown -= dt;
    if (this.padCooldown <= 0) {
      for (const pad of world.boostPads) {
        let ds = this.s - pad.s;
        if (ds > path.length / 2) ds -= path.length;
        if (ds < -path.length / 2) ds += path.length;
        if (Math.abs(ds) < pad.halfL && Math.abs(this.lateral - pad.lat) < pad.halfW + 0.7) {
          this.startBoost(1.3, 1.38);
          this.padCooldown = 0.6;
          this.events.push({ type: 'pad' });
        }
      }
    }

    // lap tracking
    const L = path.length;
    for (let c = 1; c <= 3; c++) {
      if (this.nextCp === c && this.s > (c * L) / 4 && this.s < (c * L) / 4 + L / 5) { this.nextCp++; this.events.push({ type: 'checkpoint', cp: c }); }
    }
    if (prevS > L * 0.75 && this.s < L * 0.25) {
      if (this.nextCp >= 4) {
        this.lap++;
        this.nextCp = 1;
        if (this.lap >= 2) {
          const lt = raceTime - this.lapStart;
          this.lapTimes.push(lt);
          if (lt < this.bestLap) this.bestLap = lt;
          this.lapStart = raceTime;
        } else this.lapStart = raceTime;
        this.events.push({ type: 'lap', lap: this.lap });
      }
    } else if (prevS < L * 0.25 && this.s > L * 0.75) {
      if (this.nextCp === 1) { this.lap--; this.nextCp = 4; }
    }

    // vertical: hop + ground following
    this.hopV -= 22 * dt;
    this.hop = Math.max(0, this.hop + this.hopV * dt);
    if (this.hop === 0) this.hopV = 0;
    this.y = pr.y + this.hop;

    // visual attitude
    const slopeAlong = path.slope[this.idx] * along;
    this.pitch += (-Math.atan(slopeAlong) - this.pitch) * Math.min(1, dt * 8);
    const latAcc = this.yawRate * vF;
    const rollT = THREE.MathUtils.clamp(latAcc * 0.006, -0.09, 0.09);
    this.roll += (rollT - this.roll) * Math.min(1, dt * 6);
    this.steerVis += (steer - this.steerVis) * Math.min(1, dt * 10);
    this.wheelSpin += vF * dt;
    this.wallHit = Math.max(0, this.wallHit - dt);
  }

  syncModel(time) {
    const m = this.model;
    m.root.position.set(this.x, this.y, this.z);
    const driftYaw = this.drifting ? this.driftDir * -0.38 : 0;
    this.visDrift = (this.visDrift || 0) + (driftYaw - (this.visDrift || 0)) * 0.15;
    m.root.rotation.set(0, this.heading + this.visDrift, 0);
    // body attitude + engine vibration
    const vib = Math.sin(time * 60 + this.x) * 0.004 * (0.3 + this.throttle);
    m.body.rotation.set(this.pitch, 0, this.roll + (this.offroad ? Math.sin(time * 37) * 0.02 * Math.min(1, this.speed / 10) : 0));
    m.body.position.y = vib + (this.offroad ? Math.abs(Math.sin(time * 29)) * 0.03 * Math.min(1, this.speed / 10) : 0);
    for (const w of m.wheels) {
      w.wheel.rotation.x = this.wheelSpin / w.r;
      if (w.front) w.pivot.rotation.y = -this.steerVis * 0.45;
    }
    m.steeringWheel.rotation.z = this.steerVis * 1.2;
    m.head.rotation.y = -this.steerVis * 0.3;
  }
}
