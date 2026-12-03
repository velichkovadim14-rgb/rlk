// Static game data: karts, themes, tracks, cups and game modes.

export const KARTS = [
  { id: 'blaze',   name: 'Blaze',   driver: 'Rico',   color: 0xd7191c, accent: 0xffffff, suit: 0x222222, style: 'sport',   speed: 3, accel: 3, handling: 3, weight: 3 },
  { id: 'volt',    name: 'Volt',    driver: 'Kai',    color: 0xffd400, accent: 0x111111, suit: 0x1b3a8a, style: 'sport',   speed: 2, accel: 5, handling: 4, weight: 2 },
  { id: 'phantom', name: 'Phantom', driver: 'Nyx',    color: 0x18181c, accent: 0xb3122e, suit: 0x6a0010, style: 'formula', speed: 5, accel: 2, handling: 3, weight: 3 },
  { id: 'frost',   name: 'Frost',   driver: 'Elsa',   color: 0x49c6e5, accent: 0xffffff, suit: 0x0d4f7a, style: 'formula', speed: 3, accel: 3, handling: 5, weight: 2 },
  { id: 'titan',   name: 'Titan',   driver: 'Brock',  color: 0x2e7d32, accent: 0xf2c200, suit: 0x3b2a14, style: 'muscle',  speed: 4, accel: 2, handling: 2, weight: 5 },
  { id: 'viper',   name: 'Viper',   driver: 'Jade',   color: 0x7b1fa2, accent: 0x39ff88, suit: 0x111111, style: 'formula', speed: 4, accel: 3, handling: 4, weight: 2 },
  { id: 'ember',   name: 'Ember',   driver: 'Sol',    color: 0xff6d00, accent: 0x1a1a1a, suit: 0x5d1f00, style: 'buggy',   speed: 3, accel: 4, handling: 3, weight: 3 },
  { id: 'nova',    name: 'Nova',    driver: 'Luna',   color: 0xff4fa3, accent: 0xffffff, suit: 0x4a148c, style: 'sport',   speed: 2, accel: 4, handling: 5, weight: 1 },
  { id: 'cobalt',  name: 'Cobalt',  driver: 'Max',    color: 0x1565c0, accent: 0xff3b3b, suit: 0xeeeeee, style: 'muscle',  speed: 4, accel: 3, handling: 3, weight: 4 },
  { id: 'rogue',   name: 'Rogue',   driver: 'Ash',    color: 0xb0b6bd, accent: 0x111111, suit: 0x37474f, style: 'buggy',   speed: 3, accel: 3, handling: 4, weight: 3 },
  { id: 'inferno', name: 'Inferno', driver: 'Blaise', color: 0x8b0000, accent: 0xffb300, suit: 0x111111, style: 'muscle',  speed: 5, accel: 3, handling: 2, weight: 4 },
  { id: 'mint',    name: 'Mint',    driver: 'Pip',    color: 0x2ee6a6, accent: 0x0b3d2e, suit: 0xffffff, style: 'buggy',   speed: 2, accel: 5, handling: 4, weight: 1 },
];

// Visual themes. sun: elevation/azimuth in degrees. time: 'day' | 'sunset' | 'night'
export const THEMES = {
  meadow:  { ground: 0x5c8f3a, ground2: 0x7aa84a, shoulder: 0x6b7f3a, road: 0x3a3a3e, sky: { turbidity: 6, rayleigh: 1.4, elevation: 42, azimuth: 140 }, fog: 0xbcd3e6, fogDensity: 0.0016, sunColor: 0xfff3dd, sunIntensity: 3.0, hemi: [0xcfe6ff, 0x4d6b2a, 1.1], scenery: ['tree', 'tree', 'bush', 'rock', 'fence'], time: 'day' },
  beach:   { ground: 0xe3cf9a, ground2: 0xd8be82, shoulder: 0xd9c08a, road: 0x47474b, sky: { turbidity: 4, rayleigh: 1.2, elevation: 55, azimuth: 200 }, fog: 0xcfe4f2, fogDensity: 0.0013, sunColor: 0xfff6e5, sunIntensity: 3.2, hemi: [0xd8ecff, 0xbfa36a, 1.2], scenery: ['palm', 'palm', 'rock', 'hut'], water: 0x1d8fb3, time: 'day' },
  desert:  { ground: 0xd09a5a, ground2: 0xc0844a, shoulder: 0xc79257, road: 0x4a423c, sky: { turbidity: 10, rayleigh: 1.0, elevation: 60, azimuth: 120 }, fog: 0xe8d2b0, fogDensity: 0.0018, sunColor: 0xffeccc, sunIntensity: 3.4, hemi: [0xf5e3c8, 0x9b6a36, 1.1], scenery: ['cactus', 'cactus', 'rock', 'mesa'], time: 'day' },
  snow:    { ground: 0xeef3f8, ground2: 0xdfe8f1, shoulder: 0xd5dee8, road: 0x36383d, sky: { turbidity: 3, rayleigh: 2.0, elevation: 22, azimuth: 160 }, fog: 0xdfe8f2, fogDensity: 0.0024, sunColor: 0xfff1e0, sunIntensity: 2.6, hemi: [0xe5f0ff, 0xb0bccc, 1.3], scenery: ['pine', 'pine', 'snowrock', 'snowman'], time: 'day' },
  night:   { ground: 0x1b1d22, ground2: 0x24272e, shoulder: 0x2a2c31, road: 0x26262a, sky: null, skyColor: 0x05070f, fog: 0x0a0d18, fogDensity: 0.0022, sunColor: 0x9fb4ff, sunIntensity: 0.6, hemi: [0x3a4a7a, 0x0b0b10, 0.7], scenery: ['building', 'building', 'lamp'], time: 'night' },
  volcano: { ground: 0x2a2220, ground2: 0x3a2b26, shoulder: 0x3b302c, road: 0x2c2a2a, sky: { turbidity: 18, rayleigh: 3.0, elevation: 4, azimuth: 250 }, fog: 0x6a3a2a, fogDensity: 0.0026, sunColor: 0xff9a5a, sunIntensity: 2.2, hemi: [0xff9a6a, 0x3a1a10, 0.9], scenery: ['lavarock', 'lavarock', 'deadtree', 'rock'], lava: true, time: 'sunset' },
  forest:  { ground: 0x4a6b2a, ground2: 0x6a7a2a, shoulder: 0x6b5a34, road: 0x3c3a38, sky: { turbidity: 7, rayleigh: 1.6, elevation: 28, azimuth: 110 }, fog: 0xc9c2a8, fogDensity: 0.0022, sunColor: 0xffe2b0, sunIntensity: 2.8, hemi: [0xe8dcc0, 0x4a3a1a, 1.1], scenery: ['autumn', 'autumn', 'pine', 'rock', 'bush'], time: 'day' },
  sunset:  { ground: 0xc9a46a, ground2: 0xb88f5a, shoulder: 0xbf9a66, road: 0x403a3a, sky: { turbidity: 8, rayleigh: 2.5, elevation: 3, azimuth: 270 }, fog: 0xe0a080, fogDensity: 0.0017, sunColor: 0xffa060, sunIntensity: 2.6, hemi: [0xffc8a0, 0x6a4a3a, 1.0], scenery: ['palm', 'rock', 'palm', 'hut'], water: 0x2a5a8a, time: 'sunset' },
};

// Track layouts. Either 'points' ([x, z, y] in layout units * scale) or polar 'harmonics'.
export const TRACKS = [
  {
    id: 'meadows', name: 'Sunny Meadows', theme: 'meadow', width: 15, difficulty: 1,
    polar: { R: 150, sx: 1.25, sz: 0.9, harm: [[2, 0.16, 0.0], [3, 0.09, 1.2], [5, 0.025, 0.4]], elev: [[1, 4, 0], [2, 2.5, 1]] },
    boosts: [0.18, 0.55, 0.82],
  },
  {
    id: 'palmbay', name: 'Palm Bay', theme: 'beach', width: 14, difficulty: 1, scale: 6.2,
    points: [[0,0,0],[14,0,0],[26,2,0.4],[34,8,1],[36,18,1.6],[30,26,2],[20,26,2],[14,20,1.5],[6,18,1],[0,24,1],[2,34,1.6],[12,40,2.4],[26,42,3],[38,40,3],[46,32,2.4],[50,20,1.6],[48,6,1],[44,-6,0.6],[34,-12,0.4],[20,-14,0.2],[6,-14,0],[-4,-12,0],[-10,-6,0],[-8,-1,0]],
    boosts: [0.08, 0.45, 0.7],
  },
  {
    id: 'dunes', name: 'Dune Canyon', theme: 'desert', width: 14, difficulty: 2, scale: 5.6,
    points: [[0,0,0],[16,0,0.5],[28,4,1],[36,12,1.6],[36,24,2.4],[28,30,2.6],[18,28,2.4],[10,32,2],[10,42,1.6],[20,48,1.2],[34,48,1.4],[44,54,2],[44,64,2.6],[32,70,3],[14,68,2.6],[0,60,2],[-8,48,1.2],[-12,34,0.6],[-14,20,0.2],[-10,8,0]],
    boosts: [0.05, 0.38, 0.74],
  },
  {
    id: 'forest', name: 'Autumn Forest', theme: 'forest', width: 13, difficulty: 2,
    polar: { R: 160, sx: 1.0, sz: 1.1, harm: [[2, 0.22, 0.8], [3, 0.07, 2.0], [4, 0.07, 0.0]], elev: [[2, 5, 0.5], [1, 3, 2], [3, 1.5, 0]] },
    boosts: [0.12, 0.42, 0.68, 0.9],
  },
  {
    id: 'frostbite', name: 'Frostbite Pass', theme: 'snow', width: 13, difficulty: 3, scale: 5.4,
    points: [[0,0,0],[12,0,0],[22,-4,1],[30,-12,2.5],[40,-14,4],[48,-8,5],[50,2,5.5],[44,10,5],[34,12,4],[28,18,3],[30,28,2.5],[38,34,3],[36,44,4],[24,48,5],[12,44,5],[6,34,4],[-2,28,3],[-12,30,2],[-20,24,1.2],[-20,12,0.6],[-12,4,0.2]],
    boosts: [0.1, 0.35, 0.62, 0.88],
  },
  {
    id: 'neon', name: 'Neon City', theme: 'night', width: 14, difficulty: 3, scale: 5.0,
    points: [[0,0,0],[20,0,0],[30,0,0],[34,4,0],[34,14,0.5],[30,18,1],[20,18,1.5],[16,22,2],[16,32,2.5],[20,36,3],[34,36,3],[38,40,3],[38,50,2.5],[34,54,2],[4,54,1.5],[0,50,1],[0,40,1],[-4,36,1],[-14,36,1],[-18,32,1],[-18,4,0.5],[-14,0,0]],
    boosts: [0.04, 0.3, 0.6, 0.8],
  },
  {
    id: 'magma', name: 'Magma Ridge', theme: 'volcano', width: 13, difficulty: 4,
    polar: { R: 145, sx: 1.1, sz: 1.0, harm: [[3, 0.2, 0.3], [5, 0.06, 2.0], [2, 0.08, 1.0]], elev: [[1, 7, 0], [3, 3, 1]] },
    boosts: [0.2, 0.5, 0.8],
  },
  {
    id: 'sunsetcoast', name: 'Sunset Coast', theme: 'sunset', width: 14, difficulty: 4,
    polar: { R: 120, sx: 1.6, sz: 0.95, harm: [[2, 0.08, 0.0], [3, 0.13, 0.5], [6, 0.035, 1.0], [4, 0.04, 2.2]], elev: [[2, 4, 0.2], [1, 3, 1.5]] },
    boosts: [0.1, 0.3, 0.55, 0.78],
  },
];

export const CUPS = [
  { id: 'bronze', name: 'Bronze Cup', tracks: ['meadows', 'palmbay', 'dunes', 'forest'] },
  { id: 'gold', name: 'Gold Cup', tracks: ['frostbite', 'neon', 'magma', 'sunsetcoast'] },
  { id: 'allstar', name: 'All-Star Cup', tracks: TRACKS.map(t => t.id) },
];

export const GP_POINTS = [15, 12, 10, 8, 6, 5, 4, 3, 2, 1, 0, 0];

export const MODES = [
  { id: 'quick',       name: 'Quick Race',      icon: '🏁', desc: 'Pick a kart and a track and race against AI rivals.' },
  { id: 'grandprix',   name: 'Grand Prix',      icon: '🏆', desc: 'A cup of races. Earn points by finishing high. Win the trophy!' },
  { id: 'timetrial',   name: 'Time Trial',      icon: '⏱️', desc: 'Race alone against the clock and your ghost. Set lap records.' },
  { id: 'elimination', name: 'Elimination',     icon: '💀', desc: 'Every 20 seconds the kart in last place is knocked out. Survive!' },
  { id: 'checkpoint',  name: 'Checkpoint Rush', icon: '⚡', desc: 'Beat the clock! Every checkpoint adds time. How far can you get?' },
];

export const DIFFICULTIES = [
  { id: 'easy',   name: 'Easy',   ai: 0.86, rubber: 0.10, mistakes: 0.7 },
  { id: 'normal', name: 'Normal', ai: 0.94, rubber: 0.06, mistakes: 0.35 },
  { id: 'hard',   name: 'Hard',   ai: 1.00, rubber: 0.04, mistakes: 0.12 },
  { id: 'expert', name: 'Expert', ai: 1.04, rubber: 0.03, mistakes: 0.0 },
];
