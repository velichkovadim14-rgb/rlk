// Procedurally generated canvas textures (no external image files needed).
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function hex(c) { return '#' + new THREE.Color(c).getHexString(); }

function tex(c, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function speckle(ctx, w, h, count, colors, sizeMin, sizeMax, alpha, rand) {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.4 + rand() * 0.6);
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const s = sizeMin + rand() * (sizeMax - sizeMin);
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

const cache = new Map();
function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

// Asphalt with lane markings painted at the texture edges. u: across road (0..1), v: along road.
export function roadTexture(baseColor, night = false) {
  return cached('road' + baseColor + night, () => {
    const [c, ctx] = canvas(512, 512);
    const rand = rng(7);
    ctx.fillStyle = hex(baseColor);
    ctx.fillRect(0, 0, 512, 512);
    const base = new THREE.Color(baseColor);
    const light = '#' + base.clone().offsetHSL(0, 0, 0.08).getHexString();
    const dark = '#' + base.clone().offsetHSL(0, 0, -0.06).getHexString();
    speckle(ctx, 512, 512, 26000, [light, dark, '#555', '#2a2a2a'], 1, 2.5, 0.5, rand);
    // subtle tyre wear bands where cars drive most
    const g = ctx.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0.0, 'rgba(0,0,0,0)');
    g.addColorStop(0.3, 'rgba(0,0,0,0.12)');
    g.addColorStop(0.4, 'rgba(0,0,0,0)');
    g.addColorStop(0.6, 'rgba(0,0,0,0)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.12)');
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
    // edge lines
    ctx.fillStyle = night ? '#f4f4f4' : '#e9e9e9';
    ctx.fillRect(14, 0, 8, 512);
    ctx.fillRect(490, 0, 8, 512);
    // dashed centre line
    ctx.fillStyle = night ? '#ffd23a' : '#f2f2f2';
    ctx.fillRect(252, 0, 8, 220);
    // cracks
    ctx.strokeStyle = 'rgba(20,20,20,0.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      let x = rand() * 512, y = rand() * 512;
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rand() - 0.5) * 30; y += rand() * 20; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    return tex(c);
  });
}

export function groundTexture(color, color2, kind) {
  return cached('ground' + color + color2 + kind, () => {
    const [c, ctx] = canvas(512, 512);
    const rand = rng(11);
    ctx.fillStyle = hex(color); ctx.fillRect(0, 0, 512, 512);
    // large blotches
    for (let i = 0; i < 70; i++) {
      const x = rand() * 512, y = rand() * 512, r = 20 + rand() * 70;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const col = new THREE.Color(rand() < 0.5 ? color2 : color).offsetHSL(0, 0, (rand() - 0.5) * 0.06);
      g.addColorStop(0, `rgba(${col.r * 255 | 0},${col.g * 255 | 0},${col.b * 255 | 0},0.5)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) ctx.fillRect(x - r + ox, y - r + oy, r * 2, r * 2);
    }
    const b = new THREE.Color(color);
    const cols = [0.07, -0.07, 0.12, -0.1].map(d => '#' + b.clone().offsetHSL(0, 0, d).getHexString());
    if (kind === 'grass') {
      for (let i = 0; i < 30000; i++) {
        ctx.globalAlpha = 0.25 + rand() * 0.4;
        ctx.strokeStyle = cols[Math.floor(rand() * 4)];
        const x = rand() * 512, y = rand() * 512;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 3, y - 2 - rand() * 4); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      speckle(ctx, 512, 512, 30000, cols, 1, 2.2, 0.45, rand);
    }
    return tex(c);
  });
}

export function curbTexture() {
  return cached('curb', () => {
    const [c, ctx] = canvas(64, 256);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#f2f2f2' : '#d4202a';
      ctx.fillRect(0, i * 64, 64, 64);
    }
    const rand = rng(3);
    speckle(ctx, 64, 256, 1500, ['#000', '#888'], 1, 2, 0.15, rand);
    return tex(c);
  });
}

export function barrierTexture(night) {
  return cached('barrier' + night, () => {
    const [c, ctx] = canvas(256, 64);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = night ? (i % 2 ? '#1ad8ff' : '#14161c') : (i % 2 ? '#f5f5f5' : '#2b6fd6');
      ctx.fillRect(i * 32, 0, 32, 64);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 54, 256, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 0, 256, 6);
    return tex(c);
  });
}

export function checkerTexture() {
  return cached('checker', () => {
    const [c, ctx] = canvas(256, 64);
    const n = 16;
    for (let x = 0; x < n; x++) for (let y = 0; y < 4; y++) {
      ctx.fillStyle = (x + y) % 2 ? '#111' : '#f5f5f5';
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
    return tex(c, false);
  });
}

export function boostTexture() {
  return cached('boost', () => {
    const [c, ctx] = canvas(128, 256);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#ff8a00'); g.addColorStop(1, '#ffe600');
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = g;
    for (let i = 0; i < 3; i++) {
      const y = 30 + i * 75;
      ctx.beginPath();
      ctx.moveTo(14, y + 55); ctx.lineTo(64, y); ctx.lineTo(114, y + 55);
      ctx.lineTo(114, y + 75); ctx.lineTo(64, y + 22); ctx.lineTo(14, y + 75);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#ffcc00'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 122, 250);
    return tex(c, false);
  });
}

export function bannerTexture(text, bg = '#c4141c', fg = '#fff') {
  return cached('banner' + text + bg, () => {
    const [c, ctx] = canvas(1024, 128);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 108, 1024, 20);
    ctx.fillStyle = fg;
    ctx.font = 'italic 900 78px Arial Black, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 512, 60);
    return tex(c, false);
  });
}

export function numberTexture(num, color) {
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = hex(color); ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.font = '900 76px Arial Black, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 68);
  return tex(c, false);
}

export function windowTexture(seed) {
  return cached('win' + seed, () => {
    const [c, ctx] = canvas(128, 256);
    const rand = rng(seed);
    ctx.fillStyle = '#0e1016'; ctx.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) {
      const on = rand() < 0.45;
      ctx.fillStyle = on ? ['#ffd88a', '#fff2c4', '#9fd8ff', '#ffb36b'][Math.floor(rand() * 4)] : '#1b1f2a';
      ctx.fillRect(x * 16 + 3, y * 16 + 4, 10, 9);
    }
    return tex(c);
  });
}

export function glowTexture() {
  return cached('glow', () => {
    const [c, ctx] = canvas(64, 64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return tex(c, false);
  });
}

export function smokeTexture() {
  return cached('smoke', () => {
    const [c, ctx] = canvas(64, 64);
    const rand = rng(5);
    for (let i = 0; i < 12; i++) {
      const x = 20 + rand() * 24, y = 20 + rand() * 24, r = 10 + rand() * 14;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    }
    return tex(c, false);
  });
}

export function waterTexture() {
  return cached('water', () => {
    const [c, ctx] = canvas(256, 256);
    const rand = rng(9);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.05 + rand() * 0.1})`;
      ctx.lineWidth = 1 + rand() * 2;
      const x = rand() * 256, y = rand() * 256;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8, y - 3, x + 16 + rand() * 10, y); ctx.stroke();
    }
    return tex(c);
  });
}
