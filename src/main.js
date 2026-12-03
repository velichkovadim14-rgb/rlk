// App entry: renderer, menus, navigation, settings UI, showroom and race flow.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KARTS, TRACKS, CUPS, MODES, THEMES, DIFFICULTIES, GP_POINTS } from './data.js';
import { settings, loadSettings, saveSettings, resetSettings, QUALITY, getRecord, setRecord, clearRecords } from './settings.js';
import { TrackPath } from './trackPath.js';
import { buildKart } from './kartModel.js';
import { Race, fmtTime } from './race.js';
import { audio } from './audio.js';
import { input } from './input.js';

const $ = id => document.getElementById(id);
const hex = c => '#' + new THREE.Color(c).getHexString();
const THEME_LABEL = { meadow: 'Countryside', beach: 'Tropical', desert: 'Desert', snow: 'Alpine', night: 'City · Night', volcano: 'Volcanic · Dusk', forest: 'Forest · Autumn', sunset: 'Coast · Sunset' };

class App {
  constructor() {
    loadSettings();
    this.canvas = $('game');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.85;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.applyQuality();
    this.renderer.setSize(innerWidth, innerHeight);
    addEventListener('resize', () => this.onResize());

    this.stack = [];
    this.sel = { mode: 'quick', kartIdx: 0, trackId: TRACKS[0].id, cupId: CUPS[0].id };
    this.race = null;
    this.state = 'splash';
    this.showroom = null;
    this.settingsTab = 'Graphics';

    this.bindUi();
    this.last = performance.now();
    this.startAttract();
    $('loading').classList.add('hidden');
    requestAnimationFrame(t => this.loop(t));
  }

  applyQuality() {
    const q = QUALITY[settings.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixelRatio));
    this.renderer.shadowMap.enabled = q.shadows;
  }

  onResize() {
    this.renderer.setSize(innerWidth, innerHeight);
    if (this.race) this.race.resize();
    if (this.showroom) { this.showroom.camera.aspect = innerWidth / innerHeight; this.showroom.camera.updateProjectionMatrix(); }
  }

  // ---------------- navigation ----------------
  show(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    if (name) $('screen-' + name).classList.remove('hidden');
    this.current = name;
    this.onEnter(name);
  }
  go(name) { if (this.current) this.stack.push(this.current); this.show(name); audio.play('click'); }
  back() {
    audio.play('back');
    const prev = this.stack.pop();
    if (this.current === 'settings' && this.state === 'paused') { this.show('pause'); return; }
    this.show(prev || 'main');
  }

  onEnter(name) {
    this.showroomActive = name === 'karts';
    if (name === 'modes') this.renderModes();
    if (name === 'karts') this.renderKarts();
    if (name === 'tracks') this.renderTracks();
    if (name === 'settings') this.renderSettings();
    if (name === 'records') this.renderRecords();
  }

  bindUi() {
    document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.go;
      if (t === 'garage') { this.garage = true; this.go('karts'); return; }
      if (t === 'modes') this.garage = false;
      this.go(t);
    }));
    document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => this.back()));
    document.addEventListener('mouseover', e => { if (e.target.closest && e.target.closest('.btn, .card, .kart-chip')) { if (e.target !== this.lastHover) audio.play('hover'); this.lastHover = e.target; } });
    $('btn-start').addEventListener('click', () => this.start());
    $('btn-kart-ok').addEventListener('click', () => {
      if (this.garage) { this.back(); return; }
      this.go('tracks');
    });
    $('kart-prev').addEventListener('click', () => this.pickKart(this.sel.kartIdx - 1));
    $('kart-next').addEventListener('click', () => this.pickKart(this.sel.kartIdx + 1));
    $('btn-resume').addEventListener('click', () => this.resume());
    $('btn-restart').addEventListener('click', () => { audio.play('click'); this.startRace(this.race.cfg); });
    $('btn-pause-settings').addEventListener('click', () => { this.stack = []; this.go('settings'); });
    $('btn-quit').addEventListener('click', () => this.quitToMenu());
    $('btn-reset-settings').addEventListener('click', () => { resetSettings(); this.applyQuality(); audio.applyVolumes(); this.renderSettings(); audio.play('click'); });
    $('btn-clear-records').addEventListener('click', e => {
      const b = e.currentTarget;
      if (!b.dataset.armed) { b.dataset.armed = '1'; b.innerHTML = 'CLICK AGAIN TO DELETE'; setTimeout(() => { delete b.dataset.armed; b.innerHTML = 'CLEAR RECORDS'; }, 3000); return; }
      delete b.dataset.armed; b.innerHTML = 'CLEAR RECORDS';
      clearRecords(); this.renderRecords(); audio.play('back');
    });
    addEventListener('keydown', e => {
      if (this.state === 'splash' && (e.code === 'Enter' || e.code === 'Space')) { this.start(); return; }
      if (e.code === 'Escape' && this.state === 'menu' && this.current !== 'main') this.back();
      if (this.current === 'karts') {
        if (e.code === 'ArrowLeft') this.pickKart(this.sel.kartIdx - 1);
        if (e.code === 'ArrowRight') this.pickKart(this.sel.kartIdx + 1);
        if (e.code === 'Enter') $('btn-kart-ok').click();
      }
    });
  }

  start() {
    if (this.state !== 'splash') return;
    audio.init();
    audio.startMusic('menu');
    this.state = 'menu';
    this.show('main');
  }

  // ---------------- attract mode (menu background) ----------------
  startAttract() {
    if (this.race) this.race.dispose();
    const def = TRACKS[Math.floor(Math.random() * TRACKS.length)];
    this.race = new Race(this, { mode: 'quick', trackId: def.id, attract: true });
    this.race.time = 0;
    this.race.world.setStartLights(0, true);
  }

  // ---------------- mode select ----------------
  renderModes() {
    const box = $('mode-cards');
    box.innerHTML = '';
    for (const m of MODES) {
      const c = document.createElement('div');
      c.className = 'card' + (m.id === this.sel.mode ? ' sel' : '');
      c.innerHTML = `<div class="icon">${m.icon}</div><div class="title">${m.name}</div><div class="desc">${m.desc}</div>`;
      c.onclick = () => { this.sel.mode = m.id; this.go('karts'); };
      box.appendChild(c);
    }
  }

  // ---------------- kart select + showroom ----------------
  ensureShowroom() {
    if (this.showroom) return this.showroom;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d14);
    const pm = new THREE.PMREMGenerator(this.renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.9;
    pm.dispose();
    scene.fog = new THREE.Fog(0x0b0d14, 12, 30);
    const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 100);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.MeshStandardMaterial({ color: 0x1a1d26, metalness: 0.6, roughness: 0.25 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.15, 3.3, 64), new THREE.MeshBasicMaterial({ color: 0xff2a3c }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005;
    scene.add(ring);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x07080c, roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01;
    scene.add(ground);
    const key = new THREE.SpotLight(0xffffff, 120, 30, 0.5, 0.6, 1.5);
    key.position.set(4, 7, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.SpotLight(0xff4060, 40, 30, 0.35, 0.6, 1.5);
    rim.position.set(-5, 3, -4); rim.target.position.set(0, 0.6, 0); scene.add(rim.target);
    scene.add(rim);
    scene.add(new THREE.HemisphereLight(0x8899bb, 0x111111, 0.6));
    const turntable = new THREE.Group();
    scene.add(turntable);
    this.showroom = { scene, camera, turntable, models: {}, angle: 0 };
    return this.showroom;
  }

  renderKarts() {
    this.ensureShowroom();
    $('kart-title').textContent = this.garage ? 'GARAGE' : 'CHOOSE YOUR KART';
    $('btn-kart-ok').innerHTML = this.garage ? 'DONE' : 'SELECT ▶';
    const grid = $('kart-grid');
    grid.innerHTML = '';
    KARTS.forEach((k, i) => {
      const c = document.createElement('div');
      c.className = 'kart-chip' + (i === this.sel.kartIdx ? ' sel' : '');
      c.innerHTML = `<i style="background:${hex(k.color)}"></i>${k.name.toUpperCase()}`;
      c.onclick = () => this.pickKart(i);
      grid.appendChild(c);
    });
    this.pickKart(this.sel.kartIdx, true);
  }

  pickKart(i, silent = false) {
    i = (i + KARTS.length) % KARTS.length;
    this.sel.kartIdx = i;
    if (!silent) audio.play('click');
    const k = KARTS[i];
    $('kart-name').textContent = k.name.toUpperCase();
    $('kart-name').style.color = hex(k.color === 0x18181c ? 0x777777 : k.color);
    $('kart-driver').textContent = `Driver: ${k.driver} · ${k.style.charAt(0).toUpperCase() + k.style.slice(1)} chassis`;
    const stat = (n, v) => `<div class="stat"><span>${n}</span><div class="bar">${[1, 2, 3, 4, 5].map(j => `<i class="${j <= v ? 'on' : ''}"></i>`).join('')}</div></div>`;
    $('kart-stats').innerHTML = stat('SPEED', k.speed) + stat('ACCEL', k.accel) + stat('HANDLING', k.handling) + stat('WEIGHT', k.weight);
    document.querySelectorAll('.kart-chip').forEach((c, j) => c.classList.toggle('sel', j === i));
    const sr = this.ensureShowroom();
    sr.turntable.clear();
    if (!sr.models[k.id]) sr.models[k.id] = buildKart(k, i + 1);
    const m = sr.models[k.id];
    m.root.position.set(0, 0, 0);
    sr.turntable.add(m.root);
  }

  // ---------------- track select ----------------
  renderTracks() {
    const box = $('track-cards');
    box.innerHTML = '';
    const gp = this.sel.mode === 'grandprix';
    $('tracks-title').textContent = gp ? 'SELECT CUP' : 'SELECT TRACK';
    if (gp) {
      for (const cup of CUPS) {
        const c = document.createElement('div');
        c.className = 'card' + (cup.id === this.sel.cupId ? ' sel' : '');
        const icon = cup.id === 'bronze' ? '🥉' : cup.id === 'gold' ? '🥇' : '🌟';
        c.innerHTML = `<div class="icon">${icon}</div><div class="title">${cup.name}</div><div class="desc">${cup.tracks.map(t => TRACKS.find(x => x.id === t).name).join(' · ')}</div><div class="meta">${cup.tracks.length} races</div>`;
        c.onclick = () => { this.sel.cupId = cup.id; box.querySelectorAll('.card').forEach(x => x.classList.remove('sel')); c.classList.add('sel'); audio.play('click'); };
        c.ondblclick = () => this.launchSelected();
        box.appendChild(c);
      }
    } else {
      for (const t of TRACKS) {
        const c = document.createElement('div');
        c.className = 'card' + (t.id === this.sel.trackId ? ' sel' : '');
        const rec = getRecord(t.id);
        const path = this.trackPreviewPath(t);
        c.innerHTML = `<span class="badge">${THEME_LABEL[t.theme]}</span>`;
        c.appendChild(this.trackPreview(t, path));
        c.insertAdjacentHTML('beforeend', `<div class="title">${t.name}</div><div class="stars">${'★'.repeat(t.difficulty)}${'☆'.repeat(4 - t.difficulty)}</div><div class="meta">${(path.length / 1000).toFixed(2)} km · Record ${rec.bestLap ? fmtTime(rec.bestLap) : '—'}</div>`);
        c.onclick = () => { this.sel.trackId = t.id; box.querySelectorAll('.card').forEach(x => x.classList.remove('sel')); c.classList.add('sel'); audio.play('click'); };
        c.ondblclick = () => this.launchSelected();
        box.appendChild(c);
      }
    }
    // options
    const opts = $('track-opts');
    const mode = this.sel.mode;
    const seg = (key, label, values) => {
      const wrap = document.createElement('label');
      wrap.innerHTML = `<span>${label}</span>`;
      const s = document.createElement('div'); s.className = 'seg';
      for (const [v, name] of values) {
        const b = document.createElement('button');
        b.textContent = name;
        if (settings[key] === v) b.classList.add('sel');
        b.onclick = () => { settings[key] = v; saveSettings(); s.querySelectorAll('button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); audio.play('click'); };
        s.appendChild(b);
      }
      wrap.appendChild(s);
      opts.appendChild(wrap);
    };
    opts.innerHTML = '';
    const bk = document.createElement('button');
    bk.className = 'btn back'; bk.innerHTML = '◀ BACK'; bk.onclick = () => this.back();
    opts.appendChild(bk);
    if (mode === 'quick' || mode === 'grandprix' || mode === 'timetrial') seg('laps', 'LAPS', [[1, '1'], [2, '2'], [3, '3'], [5, '5'], [7, '7']]);
    if (mode === 'quick' || mode === 'grandprix' || mode === 'elimination') seg('difficulty', 'AI', DIFFICULTIES.map(d => [d.id, d.name]));
    if (mode === 'quick' || mode === 'elimination') seg('opponents', 'RIVALS', [[3, '3'], [5, '5'], [7, '7'], [9, '9'], [11, '11']]);
    const go = document.createElement('button');
    go.className = 'btn primary';
    go.style.marginLeft = 'auto';
    go.innerHTML = gp ? 'START CUP ▶' : 'START RACE ▶';
    go.onclick = () => this.launchSelected();
    opts.appendChild(go);
  }

  trackPreviewPath(t) {
    this.pathCache = this.pathCache || {};
    if (!this.pathCache[t.id]) this.pathCache[t.id] = new TrackPath(t);
    return this.pathCache[t.id];
  }

  trackPreview(t, p) {
    const cv = document.createElement('canvas');
    cv.width = 260; cv.height = 120;
    const ctx = cv.getContext('2d');
    const th = THEMES[t.theme];
    const g = ctx.createLinearGradient(0, 0, 0, 120);
    g.addColorStop(0, hex(th.ground2)); g.addColorStop(1, hex(th.ground));
    ctx.fillStyle = g; ctx.fillRect(0, 0, 260, 120);
    const b = p.bounds();
    const sc = Math.min(230 / (b.maxX - b.minX), 100 / (b.maxZ - b.minZ));
    const ox = (260 - (b.maxX - b.minX) * sc) / 2, oy = (120 - (b.maxZ - b.minZ) * sc) / 2;
    const map = (x, z) => [ox + (x - b.minX) * sc, oy + (z - b.minZ) * sc];
    const trace = () => { ctx.beginPath(); for (let i = 0; i <= p.N; i += 2) { const [x, y] = map(p.px[i % p.N], p.pz[i % p.N]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); };
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 9; trace(); ctx.stroke();
    ctx.strokeStyle = '#3a3a3e'; ctx.lineWidth = 6; trace(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1; trace(); ctx.stroke();
    const [sx, sy] = map(p.px[0], p.pz[0]);
    ctx.fillStyle = '#ff2a3c'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 7); ctx.fill();
    return cv;
  }

  launchSelected() {
    audio.play('click');
    const kartId = KARTS[this.sel.kartIdx].id;
    if (this.sel.mode === 'grandprix') {
      const cup = CUPS.find(c => c.id === this.sel.cupId);
      this.gp = { cup, index: 0, points: {}, seed: Math.floor(Math.random() * 1e9), kartId };
      this.startGpRace();
    } else {
      this.gp = null;
      this.startRace({ mode: this.sel.mode, trackId: this.sel.trackId, kartId });
    }
  }

  startGpRace() {
    const gp = this.gp;
    // grid: player starts according to current standing (leader on pole)
    let gridSlot = null;
    if (gp.index > 0) {
      const sorted = Object.entries(gp.points).sort((a, b) => b[1].pts - a[1].pts);
      gridSlot = sorted.findIndex(([id]) => id === 'player');
    }
    this.startRace({ mode: 'grandprix', trackId: gp.cup.tracks[gp.index], kartId: gp.kartId, seed: gp.seed, raceIndex: gp.index, gridSlot });
  }

  // ---------------- race flow ----------------
  startRace(cfg) {
    $('loading').classList.remove('hidden');
    $('load-text').textContent = 'BUILDING ' + TRACKS.find(t => t.id === cfg.trackId).name.toUpperCase() + '…';
    this.show(null);
    this.stack = [];
    setTimeout(() => {
      if (this.race) this.race.dispose();
      this.applyQuality();
      this.race = new Race(this, cfg);
      this.state = 'race';
      $('loading').classList.add('hidden');
      audio.startMusic('race');
      audio.startEngine();
      // compile shaders before the countdown so the first frames don't hitch
      this.renderer.compile(this.race.scene, this.race.camera);
    }, 40);
  }

  pause() {
    if (this.state !== 'race' || !this.race || this.race.finished) return;
    this.state = 'paused';
    this.race.paused = true;
    audio.stopEngine();
    this.stack = [];
    this.show('pause');
  }

  resume() {
    audio.play('click');
    this.state = 'race';
    this.race.paused = false;
    this.last = performance.now();
    audio.startEngine();
    this.show(null);
  }

  quitToMenu() {
    audio.play('back');
    audio.stopEngine();
    $('hud').classList.add('hidden');
    this.gp = null;
    this.state = 'menu';
    this.stack = [];
    $('loading').classList.remove('hidden');
    $('load-text').textContent = 'LOADING…';
    setTimeout(() => {
      this.startAttract();
      $('loading').classList.add('hidden');
      audio.startMusic('menu');
      this.show('main');
    }, 40);
  }

  onRaceEnd(res) {
    this.state = 'results';
    audio.stopEngine();
    $('hud').classList.add('hidden');
    this.lastResults = res;
    if (res.mode === 'grandprix' && this.gp) {
      res.rows.forEach((r, i) => {
        const id = r.isPlayer ? 'player' : r.def.id;
        const e = this.gp.points[id] || (this.gp.points[id] = { name: r.name, def: r.def, pts: 0, isPlayer: r.isPlayer });
        e.last = GP_POINTS[i] || 0;
        e.pts += e.last;
      });
    }
    this.renderResults(res);
    this.show('results');
  }

  renderResults(res) {
    const title = $('results-title'), sub = $('results-sub'), table = $('results-table'), btns = $('results-buttons');
    const track = TRACKS.find(t => t.id === res.trackId);
    const me = res.rows.find(r => r.isPlayer);
    const mode = MODES.find(m => m.id === res.mode);
    btns.innerHTML = '';
    let html = '';
    sub.textContent = `${mode.name} · ${track.name}`;
    if (res.mode === 'timetrial') {
      title.textContent = res.newRecord ? 'NEW RECORD!' : 'TIME TRIAL COMPLETE';
      const rec = getRecord(track.id);
      html += `<tr><th>LAP</th><th>TIME</th><th></th></tr>`;
      const best = Math.min(...(this.race.player.lapTimes));
      this.race.player.lapTimes.forEach((t, i) => { html += `<tr class="${t === best ? 'me' : ''}"><td class="pos">${i + 1}</td><td>${fmtTime(t)}</td><td>${t === best ? 'BEST' : ''}</td></tr>`; });
      html += `<tr><td class="pos">Σ</td><td>${fmtTime(me.time)}</td><td>TOTAL</td></tr>`;
      html += `<tr><td class="pos">★</td><td>${fmtTime(rec.bestLap)}</td><td>TRACK RECORD (ghost saved)</td></tr>`;
    } else if (res.mode === 'checkpoint') {
      title.textContent = 'TIME UP!';
      const pl = this.race.player;
      const dist = Math.max(0, pl.progress) / 1000;
      html = `<tr><td><div class="big-stat">${res.checkpoints}<small>CHECKPOINTS</small></div></td><td><div class="big-stat">${dist.toFixed(2)} km<small>DISTANCE</small></div></td><td><div class="big-stat">${fmtTime(pl.bestLap)}<small>BEST LAP</small></div></td></tr>`;
      const rec = getRecord(track.id);
      if (res.checkpoints > (rec.bestCheckpoints || 0)) {
        setRecord(track.id, { bestCheckpoints: res.checkpoints });
        sub.textContent += ' · NEW BEST!';
      } else sub.textContent += ` · Best: ${rec.bestCheckpoints} checkpoints`;
    } else {
      const pos = me ? me.pos : 0;
      if (res.mode === 'elimination') title.textContent = me.eliminated ? `ELIMINATED · ${ordinal(pos)} PLACE` : 'LAST KART STANDING!';
      else title.textContent = pos === 1 ? 'VICTORY!' : `YOU FINISHED ${ordinal(pos).toUpperCase()}`;
      if (pos <= 3 && !me.eliminated) html += `<tr><td colspan="6"><div class="trophy">${['🥇', '🥈', '🥉'][pos - 1]}</div></td></tr>`;
      const gp = res.mode === 'grandprix';
      html += `<tr><th>POS</th><th>DRIVER</th><th>KART</th><th>${res.mode === 'elimination' ? 'STATUS' : 'TIME'}</th><th>BEST LAP</th>${gp ? '<th>PTS</th>' : ''}</tr>`;
      const winner = res.rows[0].time;
      res.rows.forEach((r, i) => {
        let t;
        if (res.mode === 'elimination') t = r.eliminated ? 'OUT' : 'SURVIVOR';
        else t = i === 0 ? fmtTime(r.time) : (r.time ? '+' + (r.time - winner).toFixed(3) + (r.estimated ? '*' : '') : '—');
        html += `<tr class="${r.isPlayer ? 'me' : ''} p${i + 1}"><td class="pos">${i + 1}</td><td><i class="sw" style="background:${hex(r.def.color)}"></i>${r.name}</td><td>${r.def.name}</td><td>${t}</td><td>${fmtTime(r.bestLap)}</td>${gp ? `<td>+${GP_POINTS[i] || 0}</td>` : ''}</tr>`;
      });
    }
    table.innerHTML = html;

    const btn = (label, fn, primary = false) => { const b = document.createElement('button'); b.className = 'btn' + (primary ? ' primary' : ''); b.innerHTML = label; b.onclick = () => { audio.play('click'); fn(); }; btns.appendChild(b); };
    btn('MAIN MENU', () => this.quitToMenu());
    if (res.mode === 'grandprix' && this.gp) {
      btn('STANDINGS ▶', () => this.renderGpStandings(), true);
    } else {
      btn('CHANGE TRACK', () => { audio.stopEngine(); this.state = 'menu'; this.stack = ['main', 'modes', 'karts']; this.show('tracks'); });
      btn('RACE AGAIN ↻', () => this.startRace(this.race.cfg), true);
    }
  }

  renderGpStandings() {
    const gp = this.gp;
    const sorted = Object.values(gp.points).sort((a, b) => b.pts - a.pts);
    const last = gp.index >= gp.cup.tracks.length - 1;
    const title = $('results-title'), sub = $('results-sub'), table = $('results-table'), btns = $('results-buttons');
    const myPos = sorted.findIndex(e => e.isPlayer) + 1;
    title.textContent = last ? (myPos === 1 ? `${gp.cup.name.toUpperCase()} CHAMPION!` : `${gp.cup.name.toUpperCase()} · ${ordinal(myPos).toUpperCase()} OVERALL`) : 'GRAND PRIX STANDINGS';
    sub.textContent = `${gp.cup.name} · after race ${gp.index + 1} of ${gp.cup.tracks.length}`;
    let html = '';
    if (last && myPos <= 3) html += `<tr><td colspan="4"><div class="trophy">🏆</div><div class="big-stat" style="font-size:28px">${['GOLD', 'SILVER', 'BRONZE'][myPos - 1]} TROPHY</div></td></tr>`;
    html += '<tr><th>POS</th><th>DRIVER</th><th>LAST RACE</th><th>POINTS</th></tr>';
    sorted.forEach((e, i) => { html += `<tr class="${e.isPlayer ? 'me' : ''} p${i + 1}"><td class="pos">${i + 1}</td><td><i class="sw" style="background:${hex(e.def.color)}"></i>${e.name}</td><td>+${e.last}</td><td><b>${e.pts}</b></td></tr>`; });
    table.innerHTML = html;
    btns.innerHTML = '';
    const btn = (label, fn, primary = false) => { const b = document.createElement('button'); b.className = 'btn' + (primary ? ' primary' : ''); b.innerHTML = label; b.onclick = () => { audio.play('click'); fn(); }; btns.appendChild(b); };
    btn('QUIT CUP', () => this.quitToMenu());
    if (last) btn('FINISH ▶', () => this.quitToMenu(), true);
    else btn(`NEXT RACE: ${TRACKS.find(t => t.id === gp.cup.tracks[gp.index + 1]).name.toUpperCase()} ▶`, () => { gp.index++; this.startGpRace(); }, true);
  }

  // ---------------- records ----------------
  renderRecords() {
    let html = '<tr><th>TRACK</th><th>BEST LAP</th><th>BEST RACE</th><th>CHECKPOINT RUSH</th></tr>';
    for (const t of TRACKS) {
      const r = getRecord(t.id);
      html += `<tr><td>${t.name}</td><td>${fmtTime(r.bestLap)}</td><td>${fmtTime(r.bestRace)}</td><td>${r.bestCheckpoints || '—'}</td></tr>`;
    }
    $('records-table').innerHTML = html;
  }

  // ---------------- settings ----------------
  renderSettings() {
    const SCHEMA = {
      Graphics: [
        { key: 'quality', label: 'Graphics quality', hint: 'Shadows, resolution and scenery density. Applies on the next race.', type: 'seg', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']] },
        { key: 'fov', label: 'Field of view', type: 'range', min: 55, max: 95, step: 1, fmt: v => v + '°' },
        { key: 'cameraDistance', label: 'Camera distance', type: 'seg', options: [['close', 'Close'], ['normal', 'Normal'], ['far', 'Far']] },
        { key: 'cameraMode', label: 'Default camera', hint: 'Press C in a race to switch.', type: 'seg', options: [['chase', 'Chase'], ['hood', 'Cockpit']] },
        { key: 'cameraShake', label: 'Camera shake', type: 'toggle' },
        { key: 'showMinimap', label: 'Show minimap', type: 'toggle' },
        { key: 'showFps', label: 'Show FPS counter', type: 'toggle' },
      ],
      Audio: [
        { key: 'masterVolume', label: 'Master volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
        { key: 'musicVolume', label: 'Music volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
        { key: 'sfxVolume', label: 'Effects volume', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
      ],
      Gameplay: [
        { key: 'playerName', label: 'Driver name', type: 'text' },
        { key: 'difficulty', label: 'AI difficulty', type: 'seg', options: DIFFICULTIES.map(d => [d.id, d.name]) },
        { key: 'laps', label: 'Laps per race', type: 'range', min: 1, max: 9, step: 1, fmt: v => v },
        { key: 'opponents', label: 'Number of rivals', hint: 'Quick Race and Elimination.', type: 'range', min: 1, max: 11, step: 1, fmt: v => v },
        { key: 'speedUnits', label: 'Speed units', type: 'seg', options: [['kmh', 'km/h'], ['mph', 'mph']] },
        { key: 'steeringAssist', label: 'Steering assist', hint: 'Helps keep you off the walls.', type: 'toggle' },
        { key: 'autoAccelerate', label: 'Auto-accelerate', hint: 'The kart accelerates by itself; hold brake to slow down.', type: 'toggle' },
      ],
      Controls: null,
    };
    const tabs = $('settings-tabs');
    tabs.innerHTML = '';
    for (const name of Object.keys(SCHEMA)) {
      const t = document.createElement('div');
      t.className = 'tab' + (name === this.settingsTab ? ' sel' : '');
      t.textContent = name.toUpperCase();
      t.onclick = () => { this.settingsTab = name; audio.play('click'); this.renderSettings(); };
      tabs.appendChild(t);
    }
    const body = $('settings-body');
    body.innerHTML = '';
    if (this.settingsTab === 'Controls') {
      body.innerHTML = `<table class="keys">
        <tr><td><b>Action</b></td><td><b>Keyboard</b></td><td><b>Gamepad</b></td></tr>
        <tr><td>Accelerate</td><td><kbd>W</kbd> <kbd>↑</kbd></td><td>RT / A</td></tr>
        <tr><td>Brake / Reverse</td><td><kbd>S</kbd> <kbd>↓</kbd></td><td>LT / X</td></tr>
        <tr><td>Steer</td><td><kbd>A</kbd><kbd>D</kbd> <kbd>←</kbd><kbd>→</kbd></td><td>Left stick</td></tr>
        <tr><td>Drift / Hop</td><td><kbd>Space</kbd> <kbd>Shift</kbd></td><td>RB / LB / B</td></tr>
        <tr><td>Look behind</td><td><kbd>B</kbd></td><td>Y</td></tr>
        <tr><td>Camera</td><td><kbd>C</kbd></td><td>Back / View</td></tr>
        <tr><td>Pause</td><td><kbd>Esc</kbd> <kbd>P</kbd></td><td>Start / Menu</td></tr>
      </table>`;
      return;
    }
    for (const s of SCHEMA[this.settingsTab]) {
      const row = document.createElement('div');
      row.className = 'setting';
      row.innerHTML = `<div class="lbl">${s.label}${s.hint ? `<small>${s.hint}</small>` : ''}</div>`;
      let ctl;
      const apply = () => { saveSettings(); this.applySetting(s.key); };
      if (s.type === 'seg') {
        ctl = document.createElement('div'); ctl.className = 'seg';
        for (const [v, name] of s.options) {
          const b = document.createElement('button');
          b.textContent = name;
          if (settings[s.key] === v) b.className = 'sel';
          b.onclick = () => { settings[s.key] = v; ctl.querySelectorAll('button').forEach(x => x.className = ''); b.className = 'sel'; audio.play('click'); apply(); };
          ctl.appendChild(b);
        }
      } else if (s.type === 'range') {
        ctl = document.createElement('div'); ctl.className = 'rng';
        ctl.innerHTML = `<input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${settings[s.key]}"><span>${s.fmt(settings[s.key])}</span>`;
        const inp = ctl.querySelector('input'), lab = ctl.querySelector('span');
        inp.oninput = () => { settings[s.key] = parseFloat(inp.value); lab.textContent = s.fmt(settings[s.key]); apply(); };
      } else if (s.type === 'toggle') {
        ctl = document.createElement('div'); ctl.className = 'toggle' + (settings[s.key] ? ' on' : '');
        ctl.onclick = () => { settings[s.key] = !settings[s.key]; ctl.classList.toggle('on', settings[s.key]); audio.play('click'); apply(); };
      } else if (s.type === 'text') {
        ctl = document.createElement('input'); ctl.type = 'text'; ctl.maxLength = 14; ctl.value = settings[s.key];
        ctl.oninput = () => { settings[s.key] = ctl.value.trim() || 'Player'; apply(); };
        ctl.onkeydown = e => e.stopPropagation();
      }
      row.appendChild(ctl);
      body.appendChild(row);
    }
  }

  applySetting(key) {
    if (key.endsWith('Volume')) audio.applyVolumes();
    if (key === 'quality' && this.state !== 'race' && this.state !== 'paused') this.applyQuality();
    if (key === 'fov' && this.race) { this.race.camera.fov = settings.fov; this.race.camera.updateProjectionMatrix(); }
    if (key === 'cameraMode' && this.race) this.race.camMode = settings.cameraMode;
    if (this.race && !this.race.attract) {
      if (key === 'showMinimap') $('hud-minimap').style.display = settings.showMinimap ? '' : 'none';
      if (key === 'showFps') $('hud-fps').style.display = settings.showFps ? '' : 'none';
    }
  }

  // ---------------- main loop ----------------
  loop(t) {
    requestAnimationFrame(tt => this.loop(tt));
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;

    if (this.state === 'race' && input.pausePressed()) this.pause();
    else if (this.state === 'paused' && input.pausePressed() && this.current === 'pause') this.resume();

    if (this.showroomActive && this.showroom) {
      const sr = this.showroom;
      sr.angle += dt * 0.5;
      sr.turntable.rotation.y = sr.angle;
      const cam = sr.camera;
      const wide = innerWidth / innerHeight;
      const r = wide < 1 ? 9 : 6.2;
      cam.position.set(Math.sin(0.6) * r - 1.2, 2.2, Math.cos(0.6) * r);
      cam.lookAt(-1.4 * Math.min(1, wide / 1.6), 0.45, 0);
      this.renderer.render(sr.scene, cam);
    } else if (this.race) {
      this.race.update(dt);
      this.race.render();
    }
    input.endFrame();
  }
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    window.app = new App();
  } catch (e) {
    console.error(e);
    $('load-text').textContent = 'Could not start: ' + e.message + ' (WebGL is required)';
  }
});
