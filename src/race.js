// A race session: world, karts, game-mode rules, camera, effects and HUD.
import * as THREE from 'three';
import { TrackWorld } from './track.js';
import { buildKart, ghostify } from './kartModel.js';
import { Kart } from './kart.js';
import { AIDriver } from './ai.js';
import { Particles } from './particles.js';
import { KARTS, DIFFICULTIES, TRACKS } from './data.js';
import { settings, QUALITY, getRecord, setRecord } from './settings.js';
import { audio } from './audio.js';
import { input } from './input.js';

const STEP = 1 / 120;
const $ = id => document.getElementById(id);

export function fmtTime(t) {
  if (!isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const C_BLUE = new THREE.Color(0x3aa0ff), C_ORANGE = new THREE.Color(0xff8a1a), C_PURPLE = new THREE.Color(0xd04aff);
const C_SPARK = new THREE.Color(0xffd27a), C_FLAME = new THREE.Color(0xff7a2a), C_FLAME2 = new THREE.Color(0x66aaff);

export class Race {
  constructor(app, cfg) {
    this.app = app;
    this.cfg = cfg;
    this.mode = cfg.mode;
    this.attract = !!cfg.attract;
    this.renderer = app.renderer;
    this.quality = QUALITY[settings.quality];
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.1, 6000);
    this.def = TRACKS.find(t => t.id === cfg.trackId);
    this.world = new TrackWorld(this.def, this.quality);
    this.scene.add(this.world.group);
    this.world.setupEnvironment(this.scene, this.renderer);
    this.path = this.world.path;
    this.particles = new Particles(this.scene, Math.floor(700 * this.quality.particles));
    this.difficulty = DIFFICULTIES.find(d => d.id === settings.difficulty) || DIFFICULTIES[1];
    this.laps = this.mode === 'elimination' || this.mode === 'checkpoint' ? Infinity : (this.attract ? Infinity : settings.laps);
    this.time = -4;       // countdown runs from -4 to 0
    this.clock = 0;
    this.acc = 0;
    this.finished = false;
    this.endTimer = 0;
    this.paused = false;
    this.finishOrder = [];
    this.elimOrder = [];
    this.messages = [];
    this.camShake = 0;
    this.camMode = settings.cameraMode;
    this.shownFinalLap = false;
    this.lastPlayerRank = 0;
    this.createKarts();
    this.setupMode();
    this.camYaw = this.player ? this.player.heading : 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.cinematic = { target: 0, timer: 0, shot: 0 };
    this.placeCameraInstant();
    if (!this.attract) this.setupHud();
  }

  // ---------------- setup ----------------
  createKarts() {
    this.karts = [];
    this.ais = [];
    const solo = this.mode === 'timetrial' || this.mode === 'checkpoint';
    const nOpp = this.attract ? 8 : solo ? 0 : Math.max(1, Math.min(11, settings.opponents));
    const playerDef = this.attract ? null : KARTS.find(k => k.id === this.cfg.kartId) || KARTS[0];
    const pool = KARTS.filter(k => k !== playerDef);
    // shuffle deterministic per race
    let seed = this.cfg.seed != null ? this.cfg.seed : Math.floor(Math.random() * 1e9);
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const entries = [];
    for (let i = 0; i < nOpp; i++) entries.push({ def: pool[i % pool.length], ai: true });
    // player starts at the back in races (or in grid slot by GP standing), alone in solo modes
    if (playerDef) {
      const slot = solo ? 0 : (this.cfg.gridSlot != null ? Math.min(this.cfg.gridSlot, entries.length) : entries.length);
      entries.splice(slot, 0, { def: playerDef, ai: false });
    }
    entries.forEach((e, i) => {
      const model = buildKart(e.def, i + 1);
      this.scene.add(model.root);
      const kart = new Kart(e.def, model, this.world, { isPlayer: !e.ai, name: e.ai ? e.def.driver : settings.playerName || 'You' });
      const row = Math.floor(i / 2), col = i % 2;
      const s = this.path.length - 8 - row * 7 - col * 3.5;
      const lat = solo ? 0 : (col === 0 ? -1 : 1) * this.path.half * 0.42;
      kart.reset(s, lat);
      kart.syncModel(0);
      this.karts.push(kart);
      if (e.ai) {
        const ai = new AIDriver(kart, rand(), this.attract ? DIFFICULTIES[2] : this.difficulty, rand);
        this.ais.push(ai);
      } else {
        this.player = kart;
      }
      if (this.world.theme.time === 'night' || this.world.theme.time === 'sunset') this.addHeadlight(kart, !e.ai);
    });
  }

  addHeadlight(kart, real) {
    // a real spotlight for the player only, emissive glow for everyone
    if (real) {
      const spot = new THREE.SpotLight(0xfff0d0, 60, 45, 0.6, 0.5, 1.2);
      spot.position.set(0, 0.7, 0.9);
      spot.target.position.set(0, 0, 12);
      kart.model.root.add(spot, spot.target);
    }
  }

  setupMode() {
    this.modeState = {};
    if (this.mode === 'timetrial' && this.player) {
      const rec = getRecord(this.def.id);
      this.ghostData = rec.ghost || null;
      this.ghostRec = [];
      if (this.ghostData) {
        const gdef = KARTS.find(k => k.id === rec.ghostKart) || this.player.def;
        this.ghost = buildKart(gdef, 0);
        ghostify(this.ghost);
        this.ghost.root.visible = false;
        this.scene.add(this.ghost.root);
      }
    }
    if (this.mode === 'elimination') {
      this.modeState.nextElim = 30;
      this.modeState.interval = 20;
    }
    if (this.mode === 'checkpoint') {
      const L = this.path.length;
      this.modeState.timeLeft = 32;
      this.modeState.bonus = Math.max(9, (L / 4) / 25);
      this.modeState.cps = 0;
      // gates at each quarter
      this.gates = [];
      for (let c = 0; c < 4; c++) this.gates.push(this.makeGate((c * L) / 4 + (c === 0 ? 0 : 0)));
    }
  }

  makeGate(s) {
    const g = new THREE.Group();
    const p = this.path;
    const pt = p.pointAt(s, 0);
    g.position.copy(pt);
    g.rotation.y = p.headingAt(s);
    const mat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 1.5, transparent: true, opacity: 0.85 });
    const span = p.width + 1;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 5, 10), mat);
      post.position.set(side * span / 2, 2.5, 0);
      g.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(span, 0.35, 0.35), mat);
    bar.position.y = 5;
    g.add(bar);
    this.scene.add(g);
    return { group: g, mat };
  }

  // ---------------- HUD ----------------
  setupHud() {
    $('hud').classList.remove('hidden');
    $('hud-mode').textContent = '';
    $('hud-minimap').style.display = settings.showMinimap ? '' : 'none';
    $('hud-fps').style.display = settings.showFps ? '' : 'none';
    $('hud-standings').style.display = (this.mode === 'timetrial' || this.mode === 'checkpoint') ? 'none' : '';
    $('hud-pos').parentElement.style.display = (this.mode === 'timetrial' || this.mode === 'checkpoint') ? 'none' : '';
    this.prepareMinimap();
    this.fpsAcc = 0; this.fpsFrames = 0;
  }

  prepareMinimap() {
    const cv = $('hud-minimap');
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const p = this.path, b = p.bounds();
    const sc = Math.min((W - 24) / (b.maxX - b.minX), (H - 24) / (b.maxZ - b.minZ));
    const ox = (W - (b.maxX - b.minX) * sc) / 2, oy = (H - (b.maxZ - b.minZ) * sc) / 2;
    // map: x -> screen x, z -> screen y (z grows downwards). Mirror so it matches the driving view.
    this.mm = { ctx, W, H, map: (x, z) => [ox + (x - b.minX) * sc, oy + (z - b.minZ) * sc] };
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const o = off.getContext('2d');
    o.lineJoin = 'round';
    const trace = () => {
      o.beginPath();
      for (let i = 0; i <= p.N; i += 2) {
        const [x, y] = this.mm.map(p.px[i % p.N], p.pz[i % p.N]);
        i ? o.lineTo(x, y) : o.moveTo(x, y);
      }
      o.closePath();
    };
    o.strokeStyle = 'rgba(0,0,0,0.55)'; o.lineWidth = 9; trace(); o.stroke();
    o.strokeStyle = 'rgba(255,255,255,0.9)'; o.lineWidth = 4; trace(); o.stroke();
    const [sx, sy] = this.mm.map(p.px[0], p.pz[0]);
    o.fillStyle = '#ff3b3b'; o.fillRect(sx - 4, sy - 4, 8, 8);
    this.mmBg = off;
  }

  drawMinimap() {
    if (!settings.showMinimap || !this.mm) return;
    const { ctx, W, H, map } = this.mm;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.mmBg, 0, 0);
    if (this.gates) {
      ctx.fillStyle = '#00e5ff';
      for (let c = 0; c < 4; c++) {
        const pt = this.path.pointAt((c * this.path.length) / 4);
        const [x, y] = map(pt.x, pt.z);
        ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
      }
    }
    for (const k of this.karts) {
      if (k.eliminated || k === this.player) continue;
      const [x, y] = map(k.x, k.z);
      ctx.fillStyle = '#' + new THREE.Color(k.def.color).getHexString();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (this.ghost && this.ghost.root.visible) {
      const [x, y] = map(this.ghost.root.position.x, this.ghost.root.position.z);
      ctx.fillStyle = 'rgba(120,200,255,0.8)';
      ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
    }
    if (this.player) {
      const [x, y] = map(this.player.x, this.player.z);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffcc00';
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
    }
  }

  showMessage(text, dur = 1.5, cls = '') {
    const el = $('hud-msg');
    el.textContent = text;
    el.className = 'show ' + cls;
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => { el.className = ''; }, dur * 1000);
  }

  updateHud(dt) {
    const pl = this.player;
    if (!pl) return;
    const n = this.activeKarts().length;
    if (pl.rank !== this.lastPlayerRank) {
      $('hud-pos').innerHTML = `${pl.rank}<sup>${ordinal(pl.rank).slice(-2)}</sup><span>/${n}</span>`;
      $('hud-pos').classList.remove('bump'); void $('hud-pos').offsetWidth; $('hud-pos').classList.add('bump');
      this.lastPlayerRank = pl.rank;
    }
    const lapShown = Math.max(1, Math.min(pl.lap, this.laps));
    $('hud-lap').textContent = this.laps === Infinity ? `LAP ${Math.max(1, pl.lap)}` : `LAP ${lapShown}/${this.laps}`;
    const t = Math.max(0, pl.finished ? pl.finishTime : this.time);
    $('hud-time').textContent = fmtTime(t);
    const cur = pl.lap >= 1 && !pl.finished ? this.time - pl.lapStart : 0;
    $('hud-lapcur').textContent = 'LAP ' + fmtTime(Math.max(0, cur));
    $('hud-lapbest').textContent = 'BEST ' + fmtTime(pl.bestLap);
    const sp = pl.speed * (settings.speedUnits === 'mph' ? 2.237 : 3.6);
    $('hud-speed').textContent = Math.round(sp);
    $('hud-speed-unit').textContent = settings.speedUnits === 'mph' ? 'MPH' : 'KM/H';
    const ratio = Math.min(1, pl.speed / (pl.maxSpeed * 1.38));
    $('hud-speedbar').style.setProperty('--v', ratio.toFixed(3));
    // drift / boost meter
    const dm = $('hud-drift');
    if (pl.drifting) {
      dm.style.opacity = 1;
      const lv = pl.driftLevel;
      dm.style.setProperty('--v', Math.min(1, pl.driftTime / 2.6).toFixed(3));
      dm.dataset.level = lv;
    } else if (pl.boostTime > 0) {
      dm.style.opacity = 1; dm.dataset.level = 'boost'; dm.style.setProperty('--v', Math.min(1, pl.boostTime / 1.5).toFixed(3));
    } else dm.style.opacity = 0;
    // wrong way
    const ang = Math.atan2(this.path.tx[pl.idx], this.path.tz[pl.idx]);
    let d = ang - pl.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
    $('hud-wrong').style.display = this.time > 0 && !pl.finished && Math.abs(d) > 2.1 && pl.speed > 3 ? '' : 'none';
    // mode-specific
    const hm = $('hud-mode');
    if (this.mode === 'elimination' && this.time > 0 && !this.finished) {
      const left = Math.max(0, this.modeState.nextElim - this.time);
      hm.innerHTML = `<b>ELIMINATION IN</b> <span class="${left < 5 ? 'warn' : ''}">${left.toFixed(1)}s</span>`;
    } else if (this.mode === 'checkpoint') {
      const left = Math.max(0, this.modeState.timeLeft);
      hm.innerHTML = `<b>TIME</b> <span class="${left < 8 ? 'warn' : ''}">${left.toFixed(1)}</span><b> CHECKPOINTS</b> ${this.modeState.cps}`;
    } else if (this.mode === 'timetrial') {
      const rec = getRecord(this.def.id);
      hm.innerHTML = rec.bestLap ? `<b>RECORD</b> ${fmtTime(rec.bestLap)}` : '<b>NO RECORD YET</b>';
    } else hm.textContent = '';
    // standings
    const sorted = this.standings();
    let html = '';
    sorted.slice(0, 8).forEach((k, i) => {
      html += `<div class="${k.isPlayer ? 'me' : ''}${k.eliminated ? ' out' : ''}"><i style="background:#${new THREE.Color(k.def.color).getHexString()}"></i>${i + 1}. ${k.name}</div>`;
    });
    if (pl.rank > 8) html += `<div class="me">${pl.rank}. ${pl.name}</div>`;
    if (html !== this.lastStandingsHtml) { $('hud-standings').innerHTML = html; this.lastStandingsHtml = html; }
    // fps
    if (settings.showFps) {
      this.fpsAcc += dt; this.fpsFrames++;
      if (this.fpsAcc > 0.5) { $('hud-fps').textContent = Math.round(this.fpsFrames / this.fpsAcc) + ' FPS'; this.fpsAcc = 0; this.fpsFrames = 0; }
    }
    this.drawMinimap();
  }

  // ---------------- simulation ----------------
  activeKarts() { return this.karts.filter(k => !k.eliminated); }

  standings() {
    const fin = this.finishOrder.slice();
    const racing = this.karts.filter(k => !k.finished && !k.eliminated).sort((a, b) => b.progress - a.progress);
    const out = this.elimOrder.slice().reverse();
    return [...fin, ...racing, ...out];
  }

  update(dt) {
    if (this.paused) return;
    dt = Math.min(dt, 0.1);
    this.clock += dt;
    // fixed-step physics
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < 20) {
      this.step(STEP);
      this.acc -= STEP;
      steps++;
    }
    for (const k of this.karts) k.syncModel(this.clock);
    this.updateGhost();
    this.world.update(this.clock);
    this.particles.update(dt);
    this.updateCamera(dt);
    if (this.player) this.world.updateLights(this.player.model.root.position);
    else this.world.updateLights(this.camLook);
    if (!this.attract) {
      this.updateHud(dt);
      if (input.cameraPressed()) {
        this.camMode = this.camMode === 'chase' ? 'hood' : 'chase';
      }
      // engine sound
      const pl = this.player;
      if (pl) audio.updateEngine(pl.speed / pl.maxSpeed, this.time < 0 ? (input.read().throttle ? 1 : 0) : pl.throttle, pl.drifting, pl.boostTime > 0, pl.offroad, pl.speed);
    }
  }

  step(dt) {
    const prevTime = this.time;
    this.time += dt;
    const racing = this.time >= 0;

    // countdown
    if (!this.attract && prevTime < 0) {
      for (const [mark, lights, txt] of [[-3, 2, '3'], [-2, 4, '2'], [-1, 5, '1']]) {
        if (prevTime < mark && this.time >= mark) { this.world.setStartLights(lights); this.showMessage(txt, 0.9, 'count'); audio.play('count'); }
      }
      if (this.time >= 0) {
        this.world.setStartLights(0, true);
        this.showMessage('GO!', 1.0, 'go');
        audio.play('go');
        // rocket start
        const pl = this.player;
        if (pl && this.startPressAt != null) {
          const dtp = -this.startPressAt;
          if (dtp < 0.6) { pl.startBoost(1.2, 1.35); this.showMessage('ROCKET START!', 1.2, 'go'); }
          else if (dtp > 1.6) { pl.stallTime = 0.8; }
        }
      }
    } else if (this.attract && prevTime < 0 && this.time >= 0) this.world.setStartLights(0, true);

    // inputs
    if (this.player) {
      const pl = this.player;
      const r = input.read();
      if (!racing && r.throttle && this.startPressAt == null) this.startPressAt = this.time;
      if (!racing && !r.throttle) this.startPressAt = null;
      let throttle = r.throttle;
      if (settings.autoAccelerate && !r.brake) throttle = 1;
      let steer = r.steer;
      if (settings.steeringAssist && racing) {
        // gently keep the kart away from the walls
        const lim = this.path.half + 2;
        if (Math.abs(pl.lateral) > lim) steer += -Math.sign(pl.lateral) * Math.min(0.6, (Math.abs(pl.lateral) - lim) * 0.15);
        steer = Math.max(-1, Math.min(1, steer));
      }
      if (pl.stallTime > 0) { pl.stallTime -= dt; throttle = 0; }
      if (pl.finished || pl.eliminated) {
        // auto-drive after finishing
        pl.input.throttle = 0.6; pl.input.brake = 0; pl.input.drift = false;
        this.autoSteer(pl);
      } else {
        pl.input.throttle = throttle; pl.input.brake = r.brake; pl.input.steer = steer; pl.input.drift = r.drift;
      }
      this.lookBack = r.lookBack;
    }
    const leader = this.karts.reduce((m, k) => Math.max(m, k.progress), -Infinity);
    for (const ai of this.ais) {
      if (ai.kart.eliminated) { ai.kart.input.throttle = 0; ai.kart.input.brake = 1; continue; }
      ai.update(dt, this.karts, leader, this.player && !this.player.finished ? this.player.progress : null);
      if (!racing) { ai.kart.input.throttle = 0; ai.kart.input.drift = false; }
    }

    for (const k of this.karts) {
      if (k.eliminated) { k.vx *= 0.95; k.vz *= 0.95; }
      k.update(dt, this.time, !racing);
    }
    this.collide();
    for (const k of this.karts) this.handleEvents(k);
    this.emitParticles(dt);

    if (racing && !this.attract) this.modeRules(dt);
    this.rank();

    if (this.finished) {
      this.endTimer -= dt;
      if (this.endTimer <= 0 && !this.ended) { this.ended = true; this.app.onRaceEnd(this.results()); }
    }
  }

  autoSteer(k) {
    const p = this.path;
    const ti = p.wrap(k.idx + 8);
    const tx = p.px[ti] + p.rx[ti] * p.line[ti], tz = p.pz[ti] + p.rz[ti] * p.line[ti];
    let d = Math.atan2(tx - k.x, tz - k.z) - k.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    k.input.steer = Math.max(-1, Math.min(1, -d * 2.5));
  }

  collide() {
    const ks = this.karts;
    for (let i = 0; i < ks.length; i++) {
      const a = ks[i];
      if (a.eliminated) continue;
      for (let j = i + 1; j < ks.length; j++) {
        const b = ks[j];
        if (b.eliminated) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz, r = a.radius + b.radius;
        if (d2 < r * r && d2 > 1e-6) {
          const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
          const over = r - d;
          const wa = b.mass / (a.mass + b.mass), wb = a.mass / (a.mass + b.mass);
          a.x -= nx * over * wa; a.z -= nz * over * wa;
          b.x += nx * over * wb; b.z += nz * over * wb;
          const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (rv < 0) {
            const imp = -(1 + 0.4) * rv / (1 / a.mass + 1 / b.mass);
            a.vx -= imp * nx / a.mass; a.vz -= imp * nz / a.mass;
            b.vx += imp * nx / b.mass; b.vz += imp * nz / b.mass;
            if (-rv > 2 && (a.isPlayer || b.isPlayer)) {
              audio.play('bump', -rv);
              if (settings.cameraShake) this.camShake = Math.max(this.camShake, Math.min(0.4, -rv * 0.04));
            }
          }
        }
      }
    }
  }

  handleEvents(k) {
    const pl = k === this.player;
    for (const e of k.events) {
      if (e.type === 'wall') {
        if (pl) { audio.play('wall', e.impact); if (settings.cameraShake) this.camShake = Math.max(this.camShake, Math.min(0.6, e.impact * 0.05)); }
        for (let i = 0; i < 10; i++) this.particles.spawn(true, k.x, k.y + 0.4, k.z, (Math.random() - 0.5) * 8, Math.random() * 5, (Math.random() - 0.5) * 8, 0.4, 0.25, -0.3, C_SPARK, 1, 1, 12);
      }
      if (!pl || this.attract) continue;
      switch (e.type) {
        case 'boost': audio.play('boost'); break;
        case 'pad': this.showMessage('BOOST!', 0.6, 'small'); break;
        case 'driftLevel': audio.play('drift', e.level); break;
        case 'hop': audio.play('hop'); break;
        case 'lap':
          if (this.mode === 'timetrial') this.onTimeTrialLap(k);
          if (e.lap > 1 && e.lap <= this.laps) {
            if (e.lap === this.laps && !this.shownFinalLap) { this.shownFinalLap = true; this.showMessage('FINAL LAP!', 2, 'final'); audio.play('finallap'); }
            else { this.showMessage(`LAP ${e.lap}  ·  ${fmtTime(k.lapTimes[k.lapTimes.length - 1])}`, 1.6, 'small'); audio.play('lap'); }
          } else if (e.lap > 1 && this.laps === Infinity) {
            this.showMessage(`LAP ${e.lap}  ·  ${fmtTime(k.lapTimes[k.lapTimes.length - 1])}`, 1.6, 'small'); audio.play('lap');
          }
          break;
        case 'checkpoint': break;
      }
    }
    // finishing
    for (const e of k.events) {
      if (e.type === 'lap' && e.lap > this.laps && !k.finished) {
        k.finished = true;
        k.finishTime = this.time;
        this.finishOrder.push(k);
        if (pl) this.onPlayerFinish();
      }
    }
    // checkpoint rush
    if (this.mode === 'checkpoint' && pl && !this.finished) {
      for (const e of k.events) {
        if (e.type === 'checkpoint' || (e.type === 'lap' && e.lap > 1)) {
          this.modeState.timeLeft += this.modeState.bonus;
          this.modeState.cps++;
          audio.play('checkpoint');
          this.showMessage(`+${this.modeState.bonus.toFixed(1)}s`, 0.9, 'small cp');
        }
      }
    }
    k.events.length = 0;
  }

  onTimeTrialLap(k) {
    if (k.lap >= 2) {
      const lt = k.lapTimes[k.lapTimes.length - 1];
      const rec = getRecord(this.def.id);
      if (!rec.bestLap || lt < rec.bestLap) {
        setRecord(this.def.id, { bestLap: lt, ghost: this.ghostRec, ghostKart: k.def.id });
        this.ghostData = this.ghostRec;
        if (!this.ghost) {
          this.ghost = buildKart(k.def, 0); ghostify(this.ghost); this.scene.add(this.ghost.root);
        }
        this.newRecord = true;
        setTimeout(() => this.showMessage('NEW LAP RECORD!', 2, 'final'), 1700);
      }
    }
    this.ghostRec = [];
    this.ghostStart = this.time;
  }

  updateGhost() {
    if (this.mode !== 'timetrial' || !this.player) return;
    const pl = this.player;
    if (pl.lap >= 1 && !pl.finished) {
      // record at 20 Hz
      const t = this.time - pl.lapStart;
      if (this.ghostRec.length === 0 || t >= this.ghostRec.length / 20) {
        this.ghostRec.push(+pl.x.toFixed(2), +pl.y.toFixed(2), +pl.z.toFixed(2), +pl.heading.toFixed(3));
      }
    }
    if (this.ghost && this.ghostData && pl.lap >= 1 && !pl.finished) {
      const t = (this.time - pl.lapStart) * 20;
      const n = this.ghostData.length / 4;
      const i = Math.floor(t);
      if (i < n - 1) {
        const f = t - i, g = this.ghostData;
        const a = i * 4, b = (i + 1) * 4;
        this.ghost.root.visible = true;
        this.ghost.root.position.set(g[a] + (g[b] - g[a]) * f, g[a + 1] + (g[b + 1] - g[a + 1]) * f, g[a + 2] + (g[b + 2] - g[a + 2]) * f);
        let dh = g[b + 3] - g[a + 3]; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        this.ghost.root.rotation.y = g[a + 3] + dh * f;
      } else this.ghost.root.visible = false;
    } else if (this.ghost) this.ghost.root.visible = false;
  }

  modeRules(dt) {
    const pl = this.player;
    if (this.mode === 'elimination' && !this.finished) {
      if (this.time >= this.modeState.nextElim) {
        this.modeState.nextElim += this.modeState.interval;
        const active = this.standings().filter(k => !k.eliminated);
        const last = active[active.length - 1];
        last.eliminated = true;
        this.elimOrder.push(last);
        last.model.root.visible = false;
        for (let i = 0; i < 40; i++) this.particles.spawn(false, last.x, last.y + 0.6, last.z, (Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6, 1.6, 1.5, 2.5, new THREE.Color(0x444444), 0.8, 1.2, -1);
        if (last === pl) {
          audio.play('eliminated');
          this.showMessage('ELIMINATED!', 3, 'final');
          this.finish(3);
        } else {
          audio.play('checkpoint');
          this.showMessage(`${last.name} ELIMINATED`, 1.8, 'small');
          if (active.length - 1 <= 1) {
            this.showMessage('YOU WIN!', 3, 'final');
            audio.play('finish');
            this.finish(3.5);
          }
        }
      }
    }
    if (this.mode === 'checkpoint' && !this.finished) {
      this.modeState.timeLeft -= dt;
      if (this.modeState.timeLeft <= 0) {
        this.modeState.timeLeft = 0;
        this.showMessage('TIME UP!', 3, 'final');
        audio.play('eliminated');
        pl.eliminated = false;
        pl.finished = true;
        this.finish(3);
      }
    }
  }

  onPlayerFinish() {
    const pl = this.player;
    audio.play('finish');
    const pos = this.finishOrder.indexOf(pl) + 1;
    if (this.mode === 'timetrial') this.showMessage('FINISHED!', 3, 'final');
    else this.showMessage(pos === 1 ? '🏆 YOU WIN! 🏆' : `FINISHED ${ordinal(pos).toUpperCase()}`, 3, 'final');
    // record best lap
    const rec = getRecord(this.def.id);
    if (pl.bestLap < (rec.bestLap || Infinity) && this.mode !== 'timetrial') setRecord(this.def.id, { bestLap: pl.bestLap });
    if (!rec.bestRace || pl.finishTime < rec.bestRace) setRecord(this.def.id, { bestRace: pl.finishTime });
    this.finish(4);
  }

  finish(delay) {
    if (this.finished) return;
    this.finished = true;
    this.endTimer = delay;
  }

  rank() {
    const s = this.standings();
    s.forEach((k, i) => { k.rank = i + 1; });
  }

  results() {
    const s = this.standings();
    return {
      mode: this.mode,
      trackId: this.def.id,
      laps: this.laps,
      checkpoints: this.modeState.cps || 0,
      newRecord: !!this.newRecord,
      rows: s.map((k, i) => {
        let time = k.finished ? k.finishTime : null;
        if (!k.finished && !k.eliminated && this.laps !== Infinity) {
          const remaining = this.laps * this.path.length - k.progress;
          const avg = Math.max(12, k.progress / Math.max(1, this.time));
          time = this.time + remaining / avg;
        }
        return { pos: i + 1, name: k.name, def: k.def, isPlayer: k.isPlayer, time, bestLap: k.bestLap, eliminated: k.eliminated, estimated: !k.finished };
      }),
    };
  }

  // ---------------- effects ----------------
  emitParticles(dt) {
    const q = this.quality.particles;
    for (const k of this.karts) {
      if (k.eliminated) continue;
      const near = !this.player || Math.hypot(k.x - this.player.x, k.z - this.player.z) < 80;
      if (!near) continue;
      const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
      const rx = -fz, rz = fx;
      const sp = k.speed;
      if (k.drifting && Math.random() < q * 0.9) {
        const col = k.driftLevel >= 3 ? C_PURPLE : k.driftLevel === 2 ? C_ORANGE : k.driftLevel === 1 ? C_BLUE : null;
        for (const side of [-1, 1]) {
          const wx = k.x - fx * 0.7 + rx * side * 0.65, wz = k.z - fz * 0.7 + rz * side * 0.65;
          if (col) this.particles.spawn(true, wx, k.y + 0.15, wz, (Math.random() - 0.5) * 3 - fx * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 3 - fz * 2, 0.25, 0.32, -0.4, col, 1, 2, 9);
          if (Math.random() < 0.5) this.particles.spawn(false, wx, k.y + 0.2, wz, (Math.random() - 0.5) * 1.5, 0.6, (Math.random() - 0.5) * 1.5, 0.9, 0.7, 2.2, this.world.theme.time === 'night' ? new THREE.Color(0x777777) : new THREE.Color(0xdddddd), 0.35);
        }
      }
      if (k.offroad && sp > 4 && Math.random() < q * 0.7) {
        const c = new THREE.Color(this.world.theme.shoulder).multiplyScalar(1.1);
        this.particles.spawn(false, k.x - fx * 0.9 + rx * (Math.random() - 0.5) * 1.2, k.y + 0.2, k.z - fz * 0.9 + rz * (Math.random() - 0.5) * 1.2, -fx * 2 + (Math.random() - 0.5) * 2, 1 + Math.random(), -fz * 2 + (Math.random() - 0.5) * 2, 0.9, 0.6, 2.5, c, 0.55);
      }
      if (k.boostTime > 0) {
        for (const tip of k.model.exhausts) {
          const wp = tip.getWorldPosition(new THREE.Vector3());
          for (let i = 0; i < 2; i++) this.particles.spawn(true, wp.x, wp.y, wp.z, -fx * 6 + (Math.random() - 0.5), Math.random() * 0.8, -fz * 6 + (Math.random() - 0.5), 0.16, 0.45, -1.2, i ? C_FLAME : C_FLAME2, 1, 3);
        }
      } else if (k.throttle > 0 && Math.random() < 0.05 * q) {
        const tip = k.model.exhausts[0];
        const wp = tip.getWorldPosition(new THREE.Vector3());
        this.particles.spawn(false, wp.x, wp.y, wp.z, -fx, 0.5, -fz, 0.7, 0.2, 0.8, new THREE.Color(0x888888), 0.25);
      }
    }
  }

  // ---------------- camera ----------------
  placeCameraInstant() {
    const t = this.player || this.karts[0];
    const f = new THREE.Vector3(Math.sin(t.heading), 0, Math.cos(t.heading));
    this.camPos.set(t.x, t.y + 3, t.z).addScaledVector(f, -7);
    this.camLook.set(t.x, t.y + 1, t.z);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  updateCamera(dt) {
    const cam = this.camera;
    if (this.attract || (this.player && (this.player.finished || this.player.eliminated) && this.finished)) {
      this.cinematicCamera(dt);
      return;
    }
    const k = this.player;
    const dist = { close: 4.2, normal: 5.4, far: 7.2 }[settings.cameraDistance] || 5.4;
    const hgt = { close: 1.7, normal: 2.15, far: 2.8 }[settings.cameraDistance] || 2.15;
    // follow the velocity direction a bit during drifts for a nicer view
    let targetYaw = k.heading + (k.visDrift || 0) * 0.5;
    let d = targetYaw - this.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.camYaw += d * Math.min(1, dt * 7);
    const back = this.lookBack ? -1 : 1;
    const fx = Math.sin(this.camYaw) * back, fz = Math.cos(this.camYaw) * back;
    const speedK = Math.min(1, k.speed / k.maxSpeed);
    if (this.camMode === 'hood' && !this.lookBack) {
      const hf = Math.sin(k.heading), hz = Math.cos(k.heading);
      cam.position.set(k.x + hf * 0.1, k.y + 1.12, k.z + hz * 0.1);
      this.camLook.set(k.x + hf * 12, k.y + 0.9 + k.pitch * -8, k.z + hz * 12);
      k.model.root.visible = false;
    } else {
      k.model.root.visible = true;
      const dd = dist + speedK * 0.8 + (k.boostTime > 0 ? 0.6 : 0);
      const tx = k.x - fx * dd, tz = k.z - fz * dd;
      const ty = k.y + hgt;
      this.camPos.x = tx; this.camPos.z = tz;
      this.camPos.y += (ty - this.camPos.y) * Math.min(1, dt * 6);
      // stay above terrain/road
      this.camPos.y = Math.max(this.camPos.y, k.groundY + 1.0);
      cam.position.copy(this.camPos);
      this.camLook.set(k.x + fx * 3, k.y + 1.0, k.z + fz * 3);
    }
    if (this.camShake > 0) {
      cam.position.x += (Math.random() - 0.5) * this.camShake;
      cam.position.y += (Math.random() - 0.5) * this.camShake;
      this.camShake = Math.max(0, this.camShake - dt * 1.5);
    }
    cam.lookAt(this.camLook);
    const fov = settings.fov + speedK * 8 + (k.boostTime > 0 ? 8 : 0);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
    this.particles.setScale(this.renderer.getPixelRatio() * innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)));
  }

  cinematicCamera(dt) {
    const c = this.cinematic;
    c.timer -= dt;
    const pool = this.player ? [this.player] : this.karts;
    if (c.timer <= 0) {
      c.timer = 5 + Math.random() * 3;
      c.target = this.player ? 0 : Math.floor(Math.random() * pool.length);
      c.shot = Math.floor(Math.random() * 4);
      c.side = Math.random() < 0.5 ? -1 : 1;
      c.fixed = null;
    }
    const k = pool[c.target % pool.length];
    const cam = this.camera;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const rx = -fz, rz = fx;
    const look = new THREE.Vector3(k.x, k.y + 0.8, k.z);
    let pos;
    if (c.shot === 0) { // orbit
      const a = this.clock * 0.35;
      pos = new THREE.Vector3(k.x + Math.cos(a) * 7, k.y + 2.5, k.z + Math.sin(a) * 7);
    } else if (c.shot === 1) { // low side tracking
      pos = new THREE.Vector3(k.x + rx * c.side * 4.5 + fx * 2, k.y + 0.9, k.z + rz * c.side * 4.5 + fz * 2);
    } else if (c.shot === 2) { // trackside fixed camera
      if (!c.fixed) {
        const p = this.path, s = k.s + 60;
        c.fixed = p.pointAt(s, c.side * (this.world.wallLat + 2));
        c.fixed.y += 3;
      }
      pos = c.fixed.clone();
      if (pos.distanceTo(look) > 110) c.timer = 0;
    } else { // high chase
      pos = new THREE.Vector3(k.x - fx * 11, k.y + 6, k.z - fz * 11);
    }
    if (!c.smoothPos || c.fixed || c.timer > c.lastTimer) c.smoothPos = pos.clone();
    c.smoothPos.lerp(pos, Math.min(1, dt * 5));
    c.lastTimer = c.timer;
    cam.position.copy(c.smoothPos);
    this.camLook.lerp(look, Math.min(1, dt * 8));
    cam.lookAt(this.camLook);
    cam.fov += (settings.fov - cam.fov) * Math.min(1, dt * 3);
    cam.updateProjectionMatrix();
    this.particles.setScale(this.renderer.getPixelRatio() * innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)));
    for (const kk of this.karts) if (!kk.eliminated) kk.model.root.visible = true;
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.world.dispose();
    this.particles.dispose(this.scene);
    this.scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    $('hud').classList.add('hidden');
  }
}
