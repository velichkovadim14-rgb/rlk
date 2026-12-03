// Keyboard + gamepad input.
const keys = new Set();
const pressed = new Set();

window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

let padPrev = {};
const touch = { left: false, right: false, gas: false, brake: false, drift: false };
export const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouch) {
  window.addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('touch');
    if (!box) return;
    box.classList.remove('hidden');
    box.querySelectorAll('.tb').forEach(el => {
      const k = el.dataset.k;
      const on = e => { e.preventDefault(); if (k === 'pause') { pressed.add('Escape'); return; } touch[k] = true; el.classList.add('on'); };
      const off = e => { e.preventDefault(); if (k !== 'pause') { touch[k] = false; el.classList.remove('on'); } };
      el.addEventListener('touchstart', on, { passive: false });
      el.addEventListener('touchend', off, { passive: false });
      el.addEventListener('touchcancel', off, { passive: false });
    });
  });
}

function pad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) if (p && p.connected) return p;
  return null;
}

export const input = {
  // returns true once per key press
  consume(...codes) {
    for (const c of codes) if (pressed.has(c)) { pressed.delete(c); return true; }
    return false;
  },
  endFrame() { pressed.clear(); },

  padButton(i) {
    const p = pad();
    if (!p || !p.buttons[i]) return false;
    const now = p.buttons[i].pressed;
    const was = padPrev[i];
    padPrev[i] = now;
    return now && !was;
  },

  read() {
    let steer = 0, throttle = 0, brake = 0, drift = false, lookBack = false;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) throttle = 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) brake = 1;
    if (keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight')) drift = true;
    if (keys.has('KeyB')) lookBack = true;
    if (touch.left) steer -= 1;
    if (touch.right) steer += 1;
    if (touch.gas) throttle = 1;
    if (touch.brake) brake = 1;
    if (touch.drift) drift = true;
    steer = Math.max(-1, Math.min(1, steer));
    const p = pad();
    if (p) {
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.15) steer = Math.max(-1, Math.min(1, steer + (ax - Math.sign(ax) * 0.15) / 0.85));
      const rt = p.buttons[7] ? p.buttons[7].value : 0;
      const lt = p.buttons[6] ? p.buttons[6].value : 0;
      if (rt > 0.05 || (p.buttons[0] && p.buttons[0].pressed)) throttle = Math.max(throttle, rt > 0.05 ? rt : 1);
      if (lt > 0.05 || (p.buttons[2] && p.buttons[2].pressed)) brake = Math.max(brake, lt > 0.05 ? lt : 1);
      if ((p.buttons[5] && p.buttons[5].pressed) || (p.buttons[4] && p.buttons[4].pressed) || (p.buttons[1] && p.buttons[1].pressed)) drift = true;
      if (p.buttons[3] && p.buttons[3].pressed) lookBack = true;
    }
    return { steer, throttle, brake, drift, lookBack };
  },

  pausePressed() { return this.consume('Escape', 'KeyP') || this.padButton(9); },
  cameraPressed() { return this.consume('KeyC') || this.padButton(8); },
};
