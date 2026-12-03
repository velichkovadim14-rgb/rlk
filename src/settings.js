// Persistent settings + records stored in localStorage.
const KEY = 'turbo-circuit-settings-v1';
const REC = 'turbo-circuit-records-v1';

export const DEFAULTS = {
  quality: 'high',        // low | medium | high | ultra
  fov: 70,
  cameraDistance: 'normal', // close | normal | far
  cameraMode: 'chase',    // chase | hood
  cameraShake: true,
  showFps: false,
  showMinimap: true,
  speedUnits: 'kmh',      // kmh | mph
  masterVolume: 0.8,
  musicVolume: 0.5,
  sfxVolume: 0.8,
  difficulty: 'normal',
  laps: 3,
  opponents: 7,
  steeringAssist: false,
  autoAccelerate: false,
  playerName: 'Player',
};

export const settings = { ...DEFAULTS };

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) Object.assign(settings, JSON.parse(raw));
  } catch (e) { /* ignore */ }
  return settings;
}

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
}

export function resetSettings() {
  Object.assign(settings, DEFAULTS);
  saveSettings();
}

let records = {};
try { records = JSON.parse(localStorage.getItem(REC) || '{}'); } catch (e) { records = {}; }

export function getRecord(trackId) { return records[trackId] || {}; }

export function setRecord(trackId, patch) {
  records[trackId] = { ...(records[trackId] || {}), ...patch };
  try { localStorage.setItem(REC, JSON.stringify(records)); } catch (e) {
    // ghost too big? drop it and keep the times
    delete records[trackId].ghost;
    try { localStorage.setItem(REC, JSON.stringify(records)); } catch (e2) { /* ignore */ }
  }
}

export function clearRecords() {
  records = {};
  try { localStorage.removeItem(REC); } catch (e) { /* ignore */ }
}

export const QUALITY = {
  low:    { pixelRatio: 0.75, shadows: false, shadowSize: 0,    scenery: 0.35, particles: 0.4 },
  medium: { pixelRatio: 1.0,  shadows: true,  shadowSize: 1024, scenery: 0.6,  particles: 0.7 },
  high:   { pixelRatio: 1.5,  shadows: true,  shadowSize: 2048, scenery: 1.0,  particles: 1.0 },
  ultra:  { pixelRatio: 2.0,  shadows: true,  shadowSize: 4096, scenery: 1.4,  particles: 1.0 },
};
