'use strict';
// =============================================================================
//  FRONTLINE - weapon data: stats, attachments, loadout maths.
//  (Sprites live in art/weapons.lua and are composed live by drawGun().)
// =============================================================================
const WDEF = {
  //            class   dmg   cd     mag  spread kick  life  pellets mode    speed reload ms   desc
  m4a1:   { n: 'M4A1',    cls: 'AR',  dmg: 1.0, cd: 0.092, mag: 30,  spread: 0.020, kick: 0.7, range: 0.90, pel: 1, mode: 'auto', rl: 1.0,  ms: 1.00, loud: 1.0, tag: 'BALANCED' },
  ak47:   { n: 'AK-47',   cls: 'AR',  dmg: 1.35, cd: 0.105, mag: 30, spread: 0.028, kick: 1.1, range: 0.95, pel: 1, mode: 'auto', rl: 1.05, ms: 0.97, loud: 1.2, tag: 'HEAVY HITTER' },
  g3:     { n: 'G3',      cls: 'BR',  dmg: 1.9, cd: 0.125, mag: 20,  spread: 0.022, kick: 1.3, range: 1.10, pel: 1, mode: 'auto', rl: 1.1,  ms: 0.95, loud: 1.3, tag: 'HARD HITTING' },
  mp5:    { n: 'MP5',     cls: 'SMG', dmg: 0.72, cd: 0.070, mag: 30, spread: 0.018, kick: 0.45, range: 0.55, pel: 1, mode: 'auto', rl: 0.85, ms: 1.05, loud: 0.8, tag: 'STEADY SMG' },
  vector: { n: 'VECTOR',  cls: 'SMG', dmg: 0.62, cd: 0.052, mag: 25, spread: 0.032, kick: 0.55, range: 0.50, pel: 1, mode: 'auto', rl: 0.8,  ms: 1.06, loud: 0.9, tag: 'RAPID FIRE' },
  p90:    { n: 'P90',     cls: 'SMG', dmg: 0.60, cd: 0.060, mag: 50, spread: 0.022, kick: 0.45, range: 0.55, pel: 1, mode: 'auto', rl: 1.0,  ms: 1.04, loud: 0.8, tag: '50 ROUNDS' },
  m870:   { n: 'M870',    cls: 'SG',  dmg: 0.85, cd: 0.80,  mag: 6,  spread: 0.085, kick: 2.2, range: 0.26, pel: 8, mode: 'semi', rl: 1.15, ms: 0.98, loud: 1.4, tag: 'PUMP SHOTGUN' },
  aa12:   { n: 'AA-12',   cls: 'SG',  dmg: 0.62, cd: 0.15,  mag: 8,  spread: 0.080, kick: 1.9, range: 0.24, pel: 6, mode: 'auto', rl: 1.2,  ms: 0.92, loud: 1.4, tag: 'AUTO SHOTGUN' },
  m249:   { n: 'M249 SAW', cls: 'LMG', dmg: 1.0, cd: 0.075, mag: 100, spread: 0.034, kick: 0.9, range: 0.95, pel: 1, mode: 'auto', rl: 1.75, ms: 0.84, loud: 1.3, tag: '100 ROUND BELT' },
  m24:    { n: 'M24',     cls: 'SR',  dmg: 4.2, cd: 0.95,  mag: 5,  spread: 0.004, kick: 2.4, range: 1.60, pel: 1, mode: 'semi', rl: 1.15, ms: 0.93, loud: 1.3, tag: 'BOLT-ACTION', speed: 1000 },
  m14:    { n: 'M14',     cls: 'DMR', dmg: 2.5, cd: 0.22,  mag: 20, spread: 0.010, kick: 1.5, range: 1.30, pel: 1, mode: 'semi', rl: 1.05, ms: 0.97, loud: 1.2, tag: 'MARKSMAN', speed: 800 },
  m82:    { n: 'M82',     cls: 'SR',  dmg: 6.5, cd: 1.10,  mag: 5,  spread: 0.006, kick: 3.6, range: 1.60, pel: 1, mode: 'semi', rl: 1.3,  ms: 0.80, loud: 1.7, tag: 'ANTI-MATERIEL', pierce: 3, speed: 1100 },
};
const WORDER = ['m4a1', 'ak47', 'g3', 'mp5', 'vector', 'p90', 'm870', 'aa12', 'm249', 'm24', 'm14', 'm82'];

// attachment catalogue ---------------------------------------------------------
// every modifier multiplies a stat (or adds for flags); `d` is the loadout-screen description
const ATT = {
  // muzzle
  sup:    { n: 'SUPPRESSOR',     slot: 'muzzle', dmg: 0.92, range: 0.9, flash: 0, loud: 0.12, quiet: 1, d: 'SILENT SHOTS, NO MUZZLE FLASH' },
  fh:     { n: 'FLASH HIDER',    slot: 'muzzle', flash: 0.4, kick: 0.9, d: 'SMALLER FLASH, STEADIER' },
  comp:   { n: 'COMPENSATOR',    slot: 'muzzle', kick: 0.6, spread: 0.92, d: 'LESS RECOIL' },
  brake:  { n: 'MUZZLE BRAKE',   slot: 'muzzle', kick: 0.5, flash: 1.5, loud: 1.2, d: 'MUCH LESS RECOIL, LOUD' },
  // optics
  reddot: { n: 'RED DOT',        slot: 'optic', spread: 0.88, d: 'TIGHTER GROUPING' },
  holo:   { n: 'HOLO SIGHT',     slot: 'optic', spread: 0.82, d: 'CLEAN SIGHT PICTURE' },
  acog:   { n: 'ACOG 4X',        slot: 'optic', spread: 0.75, look: 28, d: 'LONGER VIEW AHEAD' },
  scope4: { n: 'SCOPE 6X',       slot: 'optic', spread: 0.6, look: 55, d: 'PRECISE, SEE FURTHER' },
  scope8: { n: 'SNIPER 10X',     slot: 'optic', spread: 0.4, look: 90, ms: 0.96, d: 'EXTREME RANGE VIEW' },
  // underbarrel
  vgrip:  { n: 'VERTICAL GRIP',  slot: 'under', kick: 0.75, d: 'LESS RECOIL' },
  agrip:  { n: 'ANGLED GRIP',    slot: 'under', kick: 0.9, move: 0.55, d: 'BETTER ACCURACY ON THE MOVE' },
  bipod:  { n: 'BIPOD',          slot: 'under', bipod: 1, d: 'CROUCHED/PRONE: BIG ACCURACY + RECOIL GAIN' },
  // rail
  laser:  { n: 'LASER SIGHT',    slot: 'side', move: 0.7, spread: 0.92, laser: 1, d: 'VISIBLE BEAM, FASTER AIM' },
  light:  { n: 'TAC LIGHT',      slot: 'side', light: 1, d: 'LIGHTS UP THE AREA AHEAD' },
  // magazines
  std:    { n: 'STANDARD MAG',   slot: 'mag', d: 'STOCK CAPACITY' },
  ext:    { n: 'EXTENDED MAG',   slot: 'mag', magx: 1.5, rl: 1.08, d: '+50% ROUNDS, SLOWER RELOAD' },
  fast:   { n: 'FAST MAG',       slot: 'mag', rl: 0.72, d: 'MUCH FASTER RELOADS' },
  drum:   { n: 'DRUM MAG',       slot: 'mag', magx: 2.5, rl: 1.3, ms: 0.97, d: '+150% ROUNDS, HEAVY' },
};
const SLOTS = ['muzzle', 'optic', 'under', 'side', 'mag'];
const SLOTN = { muzzle: 'MUZZLE', optic: 'OPTIC', under: 'UNDERBARREL', side: 'RAIL', mag: 'MAGAZINE' };

// what each weapon class can mount
const CLASS_OPT = {
  AR:  { muzzle: ['sup', 'fh', 'comp', 'brake'], optic: ['reddot', 'holo', 'acog', 'scope4'], under: ['vgrip', 'agrip', 'bipod'], side: ['laser', 'light'], mag: ['std', 'ext', 'fast', 'drum'] },
  BR:  { muzzle: ['sup', 'fh', 'comp', 'brake'], optic: ['reddot', 'holo', 'acog', 'scope4'], under: ['vgrip', 'agrip', 'bipod'], side: ['laser', 'light'], mag: ['std', 'ext', 'fast'] },
  SMG: { muzzle: ['sup', 'fh', 'comp'], optic: ['reddot', 'holo', 'acog'], under: ['vgrip', 'agrip'], side: ['laser', 'light'], mag: ['std', 'ext', 'fast', 'drum'] },
  SG:  { muzzle: ['comp', 'brake'], optic: ['reddot', 'holo'], under: [], side: ['laser', 'light'], mag: ['std'] },
  LMG: { muzzle: ['fh', 'comp', 'brake'], optic: ['reddot', 'holo', 'acog'], under: ['vgrip', 'bipod'], side: ['laser', 'light'], mag: ['std', 'fast'] },
  DMR: { muzzle: ['sup', 'fh', 'comp'], optic: ['reddot', 'acog', 'scope4', 'scope8'], under: ['vgrip', 'bipod'], side: ['laser', 'light'], mag: ['std', 'ext', 'fast'] },
  SR:  { muzzle: ['sup', 'comp', 'brake'], optic: ['acog', 'scope4', 'scope8'], under: ['bipod'], side: ['light'], mag: ['std', 'ext', 'fast'] },
};
// per-weapon overrides of the class rules
const W_OVERRIDE = {
  p90: { mag: ['std', 'fast'], under: ['vgrip', 'agrip'] },
  aa12: { mag: ['std', 'ext'] },
  m24: { mag: ['std', 'fast'] },
  m82: { mag: ['std', 'fast'], optic: ['scope4', 'scope8', 'acog'] },
};
function allowedAtt(wid, slot) {
  const w = WDEF[wid];
  return (W_OVERRIDE[wid] && W_OVERRIDE[wid][slot]) || CLASS_OPT[w.cls][slot];
}

// loadout ------------------------------------------------------------------------
const ARMOR = {
  light:    { n: 'LIGHT',    hp: 80,  speed: 1.10, d: '80 HP, FASTEST' },
  standard: { n: 'STANDARD', hp: 100, speed: 1.00, d: '100 HP' },
  heavy:    { n: 'HEAVY',    hp: 135, speed: 0.90, d: '135 HP, SLOWER' },
};
const ARMOR_ORDER = ['light', 'standard', 'heavy'];
// player grenade throw tuning (hold the throw key to charge, release to throw)
const GRENADE = {
  chargeTime: 0.9,        // seconds to reach full power
  minSpeed: 150,          // launch speed of a quick tap (short lob)
  maxSpeed: 360,          // launch speed at full charge
  angle: 0.75,            // launch angle above horizontal (rad)
  carry: 0.6,             // share of the thrower's run speed added to the throw
  proneScale: 0.6,        // throw strength multiplier when prone
  gravity: 700,
  fuse: 1.5,
  handX: 8, handY: 0.8,   // spawn offset: forward px, fraction of stance height
  releaseDelay: 0.2,      // wind-up between releasing the key and the grenade leaving the hand
  cooldown: 0.32,         // lockout after the grenade leaves the hand
  floorDamp: { vy: -0.3, vx: 0.5, minBounceVy: 80, rest: 0.9 },
  wallBounce: { vx: -0.4, lock: 0.15 },
  blast: {
    player: { radius: 66, damage: 12 },    // grenades the player throws
    boss:   { radius: 56, damage: 42 },    // grenades the boss throws
    enemy:  { radius: 56, damage: 38 },    // grenades soldiers throw
    selfScale: 0.5,         // share of damage your own grenade does to you
    bossHitScale: 1.6,      // extra damage vs the boss
    bossEdgeKeep: 0.4,      // boss damage kept at the very edge of the blast
    coverScale: 0.35,       // damage that gets through a crate or barricade
    originLift: 4,          // blast origin sits this far above the surface
  },
  bossFuse: 1.25,           // fuse on grenades the boss throws
  enemy: {                  // soldier behaviour around grenades
    fleeMargin: 24,         // run once a player grenade is this far inside (blast radius + margin)
    fleeSpeed: 85, reactMin: 0.12, reactMax: 0.35,
    carryChance: 0.4,       // chance a standing soldier carries a grenade
    throwMin: 110, throwMax: 280, windup: 0.55, aimError: 24,
    cdMin: 3.5, cdMax: 7,   // time between throws (also the initial wait)
    flightMin: 0.8, flightMax: 1.3, flightPerPx: 1.4 / 230, fuseAfterLand: 0.3,   // flight time lobs high so the grenade clears cover
    handX: 10, handY: 40,   // where the grenade leaves the soldier's hand
    coverOnly: true,        // only throw when the player is behind a crate or barricade
  },
  fx: {                     // explosion shake and sound, scaled by distance from the player
    shake: { far: 5, near: 9, nearRange: 60, range: 460, floor: 0.12 },   // px of screen shake (far = at the edge of range)
    sound: { range: 760, minVol: 0.1, speed: 1100, cutoffNear: 420, cutoffFar: 150, crackRange: 220 },   // speed = px/s of the sound delay
    ring: { range: 75, freq: 7200, gain: 0.05, secs: 2.4, duck: 0.6, duckSecs: 1.6 },   // ears ringing and muffled hearing when very close
  },
  marker: {                 // warning ring drawn where an enemy grenade will explode
    color: [255, 80, 48], squash: 0.16, step: 2,   // ring is dashed, one pixel every N
    fillAlpha: 0.22, ringAlpha: 0.9, blinkFuse: 0.4, blinkRate: 14,
  },
  preview: { dots: 3, maxTime: 1.6, step: 1 / 60 },   // arc dots every N sim steps
};
const GRENADES = [{ n: 'FRAG x3', c: 3 }, { n: 'FRAG x5', c: 5, ms: 0.97 }, { n: 'NONE (+MAG)', c: 0 }];

function newGunCfg(id, att) { return { id, att: Object.assign({ muzzle: null, optic: null, under: null, side: null, mag: 'std' }, att || {}) }; }
const LOADOUT = {
  primary: newGunCfg('m4a1', { optic: 'reddot' }),
  secondary: newGunCfg('mp5', {}),
  armor: 'standard',
  gren: 0,
};
try {
  const s = JSON.parse(localStorage.getItem('frontline.loadout') || 'null');
  if (s && WDEF[s.primary.id] && WDEF[s.secondary.id]) {
    for (const k of ['primary', 'secondary']) {
      const g = newGunCfg(s[k].id, s[k].att);
      for (const sl of SLOTS) { const v = g.att[sl]; if (v && !allowedAtt(g.id, sl).includes(v)) g.att[sl] = sl === 'mag' ? 'std' : null; }
      LOADOUT[k] = g;
    }
    if (ARMOR[s.armor]) LOADOUT.armor = s.armor;
    if (GRENADES[s.gren]) LOADOUT.gren = s.gren;
  }
} catch (e) {}
function saveLoadout() { try { localStorage.setItem('frontline.loadout', JSON.stringify(LOADOUT)); } catch (e) {} }

// combine base weapon + attachments into the numbers the game uses ------------------
function gunStats(cfg) {
  const w = WDEF[cfg.id];
  const S = {
    id: cfg.id, name: w.n, dmg: w.dmg, cd: w.cd, mag: w.mag, spread: w.spread, kick: w.kick, range: w.range,
    pel: w.pel, mode: w.mode, rl: w.rl, ms: w.ms, loud: w.loud, speed: w.speed || 640, pierce: w.pierce || 0,
    flash: 1, quiet: 0, look: 0, move: 1, bipod: 0, laser: 0, light: 0,
  };
  for (const sl of SLOTS) {
    const a = cfg.att[sl] && ATT[cfg.att[sl]]; if (!a) continue;
    for (const k of ['dmg', 'range', 'kick', 'spread', 'rl', 'ms', 'loud', 'flash', 'move']) if (a[k] !== undefined) S[k] *= a[k];
    if (a.magx) S.mag = Math.round(S.mag * a.magx);
    if (a.quiet) S.quiet = 1;
    if (a.look) S.look = Math.max(S.look, a.look);
    if (a.bipod) S.bipod = 1; if (a.laser) S.laser = 1; if (a.light) S.light = 1;
  }
  S.rate = Math.round(60 / w.cd);
  return S;
}

// ----------------------------------------------------------------------- sprites --
// The atlas is meta.weapons.items[name] = {x,y,w,h}; each weapon sprite's pivot is (cell.px, cell.py).
function atlasDraw(c, name, dx, dy, pivotX, pivotY, flipY) {   // draw atlas item with its pivot at (dx,dy)
  const it = META.weapons.items[name]; if (!it) return;
  c.drawImage(IMG.wa, it.x, it.y, it.w, it.h, Math.round(dx - pivotX), Math.round(dy - pivotY), it.w, it.h);
}
function magSpriteName(wid, magId) {
  const kind = WDEF[wid] && META.weapons.weapons[wid].mag;
  if (magId === 'drum') return 'mag_drum_std';
  const n = `mag_${kind}_${magId}`;
  if (META.weapons.items[n]) return n;
  return `mag_${kind}_std`;
}
// Draw a whole gun (weapon + attachments + magazine) in the current canvas transform.
// Local frame: origin = weapon pivot, +x forward. `magState` 'in' | 'hand' | 'none'.
function drawGunLocal(c, cfg, opts = {}) {
  const wid = cfg.id, M = META.weapons, wm = M.weapons[wid], cell = M.cell;
  const px = cell.px, py = cell.py;
  const at = (name, lx, ly, ax, ay) => {           // place atlas item whose anchor (ax,ay) sits at weapon-local (lx,ly)
    const it = M.items[name]; if (!it) return;
    c.drawImage(IMG.wa, it.x, it.y, it.w, it.h, Math.round(lx - ax), Math.round(ly - ay), it.w, it.h);
  };
  const A = cfg.att;
  // magazine goes behind the gun body
  if (opts.mag !== 'none' && opts.mag !== 'hand') {
    const mn = magSpriteName(wid, A.mag), mi = M.mags[mn];
    if (mi) at(mn, wm.mag_at[0], wm.mag_at[1], mi.ax, mi.ay);
  }
  if (A.under) { const a = M.atts[A.under]; at('a_' + A.under, wm.und[0], wm.und[1], a.ax, a.ay); }
  // body
  const bi = M.items['w_' + wid];
  c.drawImage(IMG.wa, bi.x, bi.y, bi.w, bi.h, Math.round(-px), Math.round(-py), bi.w, bi.h);
  if (A.muzzle) { const a = M.atts[A.muzzle]; at('a_' + A.muzzle, wm.tip[0], wm.tip[1], a.ax, a.ay); }
  if (A.optic) { const a = M.atts[A.optic]; at('a_' + A.optic, wm.opt[0], wm.opt[1], a.ax, a.ay); }
  if (A.side) { const a = M.atts[A.side]; at('a_' + A.side, wm.side[0], wm.side[1], a.ax, a.ay); }
}
// helper: where is the muzzle / ejection port in weapon-local coords (accounts for a muzzle device)
function gunMuzzleLocal(cfg) {
  const wm = META.weapons.weapons[cfg.id];
  const m = cfg.att.muzzle && META.weapons.atts[cfg.att.muzzle];
  const len = m ? (m.len || 0) : 0;
  return { x: wm.tip[0] + len, y: wm.tip[1] };
}

// cached, un-rotated render of a complete gun: pivot at (GC_PX, GC_PY)
const GC_W = 128, GC_H = 64, GC_PX = 64, GC_PY = 32, gunCache = new Map();
function gunCanvas(cfg, magState) {
  const k = cfg.id + '|' + SLOTS.map(s => cfg.att[s] || '-').join('|') + '|' + (magState === 'in' ? 1 : 0);
  let cv = gunCache.get(k);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = GC_W; cv.height = GC_H;
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.translate(GC_PX, GC_PY);
    drawGunLocal(c, cfg, { mag: magState === 'in' ? 'in' : 'none' });
    gunCache.set(k, cv);
  }
  return cv;
}
