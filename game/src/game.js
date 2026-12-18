'use strict';
// =============================================================================
//  FRONTLINE — side-scrolling infantry game.  All art is generated in Aseprite
//  (art/rig.lua, art/env.lua) and packed in by build.py.
// =============================================================================
const VW = 480, VH = 270, GY = 226;
const ZMIN = 0.68; let ZOOM = 1, VWZ = VW, VHZ = VH, ZY = 0;     // camera zoom: pulls back while driving            // virtual resolution, ground line
const LEVEL_END = 4460, ARENA_L = 3980;
const A = window.ASSETS, META = window.META;
const COLS = 16;

// ----------------------------------------------------------------- canvases --
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const world = document.createElement('canvas'); world.width = Math.ceil(VW / ZMIN) + 4; world.height = Math.ceil(VH / ZMIN) + 2;
const ctx = world.getContext('2d');
const hud = document.createElement('canvas'); hud.width = VW; hud.height = VH;
const hctx = hud.getContext('2d');
let S = 1, DPR = 1;
let TOUCH = matchMedia('(pointer: coarse)').matches;
const isPortrait = () => TOUCH && innerHeight > innerWidth;
function resize() {
  DPR = window.devicePixelRatio || 1;
  document.body.classList.toggle('touch', TOUCH);
  document.body.classList.toggle('portrait', isPortrait());
  let s = Math.min(innerWidth / VW, innerHeight / VH);
  if (s >= 2 && !TOUCH) s = Math.floor(s);       // phones: fill the screen; desktops: crisp integer scale
  S = s;
  screen.style.width = Math.round(VW * s) + 'px';
  screen.style.height = Math.round(VH * s) + 'px';
  screen.width = Math.round(VW * s * DPR);
  screen.height = Math.round(VH * s * DPR);
  sctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 120));
document.addEventListener('fullscreenchange', resize); document.addEventListener('webkitfullscreenchange', resize);
resize();
for (const c of [ctx, hctx]) c.imageSmoothingEnabled = false;

// ------------------------------------------------------------------- assets --
const IMG = {};
function loadImg(src) { return new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; }); }
function whiteVersion(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  return c;
}

// -------------------------------------------------------------------- utils --
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const sign = v => v < 0 ? -1 : 1;
function anim(m, name) { return m.anims[name]; }

// -------------------------------------------------------------------- input --
const K = {}, P = {};
const BLOCK = ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ControlLeft'];
addEventListener('keydown', e => { if (!K[e.code]) P[e.code] = true; K[e.code] = true; if (BLOCK.includes(e.code)) e.preventDefault(); audioInit(); });
addEventListener('keyup', e => { K[e.code] = false; });
let menuClickT = 0;
screen.addEventListener('mousedown', e => { if (TOUCH || state !== 'play' || performance.now() - menuClickT < 300) return; K.Mouse = true; P.Mouse = true; audioInit(); e.preventDefault(); });
addEventListener('mouseup', () => { K.Mouse = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
const held = (...c) => c.some(k => K[k]);
const hit = (...c) => c.some(k => P[k]);
let BIND = JSON.parse(JSON.stringify(DEFAULT_BIND));
const bindKeys = a => (BIND[a] || []).concat(BIND_ALWAYS[a] || [], 'T_' + a);      // bound keys + fixed inputs + the on-screen button
const act = a => held(...bindKeys(a));
const actHit = a => hit(...bindKeys(a));

// ------------------------------------------------- fullscreen + landscape --
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function lockLandscape() {
  try { const o = window.screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (e) {}
}
function enterFullscreen() {
  const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!rq || isFull()) { lockLandscape(); return; }
  try { const pr = rq.call(el, { navigationUI: 'hide' }); if (pr && pr.then) pr.then(lockLandscape, () => {}); else lockLandscape(); } catch (e) {}
}
function toggleFullscreen() {
  if (isFull()) { const ex = document.exitFullscreen || document.webkitExitFullscreen; if (ex) ex.call(document); }
  else enterFullscreen();
}
addEventListener('keydown', e => { if (e.code === 'KeyF') toggleFullscreen(); });

// ------------------------------------------------------------ touch input --
function enableTouch() { if (!TOUCH) { TOUCH = true; resize(); } }
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') enableTouch();
  audioInit();
  if (e.target.closest && e.target.closest('#fs, #gearbtn, #pausebtn')) return;
  if (TOUCH && !isFull()) enterFullscreen();           // first tap: fullscreen + landscape on phones
  if (state !== 'play' && e.target === screen) {
    const r = screen.getBoundingClientRect();
    menuPointer((e.clientX - r.left) / r.width * VW, (e.clientY - r.top) / r.height * VH);
  }
}, true);
function menuPointer(vx, vy) {
  menuClickT = performance.now();
  if (state === 'title') { uiOpen('loadout'); SFX.click(); }
  else if (state === 'loadout' || state === 'gear' || state === 'pause' || state === 'keys' || state === 'stage') uiPointer(vx, vy);
  else if ((state === 'dead' || state === 'win') && endT > 1) uiPointer(vx, vy);
}
document.getElementById('pausebtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (state === 'play' && !player.dead) openPause(); });
document.getElementById('gearbtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (state === 'play' && !player.dead) uiOpen('gear'); });
document.getElementById('fs').addEventListener('pointerdown', e => { e.preventDefault(); toggleFullscreen(); });
for (const ev of ['touchmove', 'gesturestart', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
addEventListener('contextmenu', e => e.preventDefault());
for (const b of document.querySelectorAll('#touch .btn')) {
  const code = b.dataset.key;
  const up = () => { K[code] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (_) {}
    K[code] = true; P[code] = true; b.classList.add('on');
    if (navigator.vibrate) navigator.vibrate(code === 'T_fire' ? 6 : 10);
  });
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
}
// floating thumb-stick: drag left/right to move, push far to sprint
{
  const zone = document.getElementById('stickZone'), base = document.getElementById('stickBase'), knob = document.getElementById('stickKnob');
  let id = null, x0 = 0, y0 = 0;
  const R = 52;
  const release = () => { id = null; K.T_left = K.T_right = K.T_sprint = false; base.classList.remove('on'); knob.style.transform = ''; knob.classList.remove('sprint'); };
  zone.addEventListener('pointerdown', e => {
    if (id !== null || (TOUCH && state !== 'play')) return;
    e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch (_) {}
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY;
    base.style.left = x0 + 'px'; base.style.top = y0 + 'px'; base.classList.add('on');
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - x0, dy = e.clientY - y0;
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    K.T_right = dx > 12; K.T_left = dx < -12;
    K.T_sprint = Math.abs(dx) > R * 0.85;
    knob.classList.toggle('sprint', K.T_sprint);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, e => { if (e.pointerId === id) release(); });
}

// -------------------------------------------------------------------- audio --
const MASTER_VOL = 0.45;
let AC = null, MASTER = null, NOISE = null, muted = false;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    MASTER = AC.createGain(); MASTER.gain.value = masterVol();
    const comp = AC.createDynamicsCompressor(); MASTER.connect(comp); comp.connect(AC.destination);
    NOISE = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function sNoise(o) {
  if (!AC || muted) return;
  const t = AC.currentTime + (o.delay || 0);
  const s = AC.createBufferSource(); s.buffer = NOISE; s.playbackRate.value = o.rate || 1;
  const f = AC.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.value = o.freq || 1000; f.Q.value = o.q || 0.7;
  const g = AC.createGain(); g.gain.setValueAtTime(o.gain || 0.3, t); g.gain.setTargetAtTime(0.0001, t + (o.hold || 0), o.decay || 0.05);
  s.connect(f); f.connect(g); g.connect(MASTER);
  s.start(t, Math.random() * 0.5); s.stop(t + (o.dur || 0.4));
}
function sTone(o) {
  if (!AC || muted) return;
  const t = AC.currentTime + (o.delay || 0);
  const s = AC.createOscillator(); s.type = o.wave || 'sine'; s.frequency.setValueAtTime(o.freq, t);
  if (o.slide) s.frequency.exponentialRampToValueAtTime(o.slide, t + (o.dur || 0.2));
  const g = AC.createGain(); g.gain.setValueAtTime(o.gain || 0.2, t); g.gain.setTargetAtTime(0.0001, t, o.decay || 0.05);
  s.connect(g); g.connect(MASTER); s.start(t); s.stop(t + (o.dur || 0.2) + 0.1);
}
const SFX = {
  shot(dist = 0, heavy = 0) {
    const v = clamp(1 - dist / 700, 0.08, 1);
    sNoise({ freq: 3200 - dist * 2, gain: 0.5 * v, decay: 0.035, dur: 0.25, rate: rand(0.9, 1.1) });
    sNoise({ freq: 420 + heavy * -150, gain: 0.7 * v, decay: 0.09 + heavy * 0.05, dur: 0.5 });
    sTone({ freq: 140, slide: 45, gain: 0.35 * v, decay: 0.06, dur: 0.15 });
    if (dist < 200) sNoise({ type: 'bandpass', freq: 900, gain: 0.08 * v, decay: 0.25, delay: 0.05, dur: 0.6 }); // reverb tail
  },
  sup() { sNoise({ freq: 700, gain: 0.22, decay: 0.03, dur: 0.14 }); sTone({ freq: 110, slide: 55, gain: 0.18, decay: 0.04, dur: 0.1 }); sNoise({ type: 'highpass', freq: 4000, gain: 0.05, decay: 0.01, dur: 0.04 }); },
  pump() { sNoise({ type: 'bandpass', freq: 900, gain: 0.3, decay: 0.03, delay: 0.18, dur: 0.1 }); sNoise({ type: 'bandpass', freq: 1500, gain: 0.3, decay: 0.03, delay: 0.3, dur: 0.1 }); },
  shellin() { sNoise({ type: 'bandpass', freq: 1900, gain: 0.2, decay: 0.02, dur: 0.05 }); sTone({ freq: 700, wave: 'square', gain: 0.03, decay: 0.03, dur: 0.06 }); },
  rotor(v) { sNoise({ type: 'lowpass', freq: 220, gain: 0.2 * v, decay: 0.06, dur: 0.12 }); },
  clink() { sTone({ freq: rand(3600, 4800), wave: 'triangle', gain: 0.025, decay: 0.03, dur: 0.08 }); },
  step(v = 1) { sNoise({ type: 'bandpass', freq: rand(250, 400), q: 1.2, gain: 0.09 * v, decay: 0.025, dur: 0.1 }); },
  click() { sNoise({ type: 'highpass', freq: 3000, gain: 0.18, decay: 0.012, dur: 0.05 }); },
  magout() { sNoise({ type: 'bandpass', freq: 1800, gain: 0.2, decay: 0.03, dur: 0.1 }); },
  magin() { sNoise({ type: 'bandpass', freq: 1400, gain: 0.28, decay: 0.02, dur: 0.08 }); sNoise({ type: 'highpass', freq: 2500, gain: 0.15, decay: 0.015, delay: 0.04, dur: 0.06 }); },
  bolt() { sNoise({ type: 'bandpass', freq: 2200, gain: 0.25, decay: 0.02, dur: 0.06 }); sNoise({ type: 'bandpass', freq: 1500, gain: 0.25, decay: 0.03, delay: 0.07, dur: 0.1 }); },
  impact() { sNoise({ type: 'bandpass', freq: rand(1500, 3000), gain: 0.07, decay: 0.02, dur: 0.06 }); },
  flesh() { sNoise({ type: 'lowpass', freq: 600, gain: 0.25, decay: 0.04, dur: 0.1 }); },
  hurt() { sNoise({ type: 'lowpass', freq: 300, gain: 0.5, decay: 0.08, dur: 0.2 }); sTone({ freq: 90, slide: 50, gain: 0.3, decay: 0.1 }); },
  boom(dist = 0) {                                       // quieter, duller and later the further away it is
    const S = GRENADE.fx.sound, v = clamp(1 - dist / S.range, S.minVol, 1), d = dist / S.speed;
    const cut = lerp(S.cutoffFar, S.cutoffNear, v);
    sNoise({ freq: cut, gain: 1.0 * v, decay: 0.45, dur: 2.0, rate: 0.6, delay: d });
    sTone({ freq: 70, slide: 28, gain: 0.7 * v, decay: 0.3, dur: 0.8, delay: d });
    if (dist < S.crackRange) sNoise({ type: 'highpass', freq: 2500, gain: 0.45 * (1 - dist / S.crackRange), decay: 0.04, dur: 0.25, delay: d });   // sharp crack up close
  },
  ring(k) {                                              // k 0..1: ears ringing and everything else muffled
    if (!AC || muted) return;
    const R = GRENADE.fx.ring, t = AC.currentTime;
    sTone({ freq: R.freq, gain: R.gain * k, decay: R.secs * 0.4, dur: R.secs });
    MASTER.gain.cancelScheduledValues(t); MASTER.gain.setValueAtTime(masterVol() * (1 - R.duck * k), t);
    MASTER.gain.linearRampToValueAtTime(masterVol(), t + R.duckSecs);
  },
  whirr() { sTone({ freq: 60, slide: 220, wave: 'sawtooth', gain: 0.05, decay: 0.3, dur: 0.5 }); },
  pickup() { sTone({ freq: 660, gain: 0.08, decay: 0.05 }); sTone({ freq: 990, gain: 0.08, decay: 0.06, delay: 0.06 }); },
  land() { sNoise({ type: 'lowpass', freq: 260, gain: 0.25, decay: 0.05, dur: 0.15 }); },
};

// --------------------------------------------------------------- pixel font --
const GLYPH = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111',
  '9': '111101111001110', '/': '001001010100100', '-': '000000111000000', '.': '000000000000010', ':': '000010000010000',
  '!': '010010010000010', '+': '000010111010000', ',': '000000000010100', "'": '010010000000000', '%': '101001010100101',
  ' ': '000000000000000', '(': '010100100100010', ')': '010001001001010', '[': '110100100100110', ']': '011001001001011',
};
function text(c, s, x, y, col, sc = 1, shadow = '#000') {
  s = String(s).toUpperCase();
  const draw = (ox, oy, colr) => {
    c.fillStyle = colr;
    for (let i = 0; i < s.length; i++) {
      const g = GLYPH[s[i]] || GLYPH[' '];
      for (let j = 0; j < 15; j++) if (g[j] === '1') c.fillRect(ox + (i * 4 + (j % 3)) * sc, oy + Math.floor(j / 3) * sc, sc, sc);
    }
  };
  if (shadow) draw(x + sc, y + sc, shadow);
  draw(x, y, col);
}
const textW = (s, sc = 1) => String(s).length * 4 * sc - sc;

// ---------------------------------------------------------- pixel helpers ---
function disc(c, x, y, r) {
  x = Math.round(x); y = Math.round(y); r = Math.round(r);
  for (let j = -r; j <= r; j++) { const w = Math.floor(Math.sqrt(r * r - j * j)); c.fillRect(x - w, y + j, w * 2 + 1, 1); }
}
function pline(c, x0, y0, x1, y1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
  for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; c.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1); }
}

// =================================================================== LEVEL ==
const PROP_DEF = {
  crate: { w: 30, h: 26, top: 3, solid: true },
  sandbags: { w: 50, h: 24, top: 2, solid: true },
  barrel: { w: 16, h: 22, top: 1, solid: true },
  barrier: { w: 40, h: 22, top: 1, solid: true },
  hedgehog: { w: 28, h: 22, top: 0, solid: false },
  wire: { w: 60, h: 16, top: 0, solid: false },
  truck: { w: 119, h: 58, top: 7, solid: true },
  mine: { w: 11, h: 7, top: 0, solid: false },
  minesign: { w: 16, h: 24, top: 0, solid: false },
  site: { w: 18, h: 6, top: 0, solid: false },
};
let props = [], boxes = [];
function addProp(type, x, onTop, opts) {
  const d = PROP_DEF[type];
  let base = GY, under = null;
  if (onTop) { const b = boxes.find(b => x + d.w / 2 > b.x && x + d.w / 2 < b.x + b.w); if (b) { base = b.y + 1; under = b.prop; } }
  const p = { type, x, y: base - d.h, w: d.w, h: d.h, stackedOn: under };
  if ((opts && opts.explosive) || type === 'truck' || type === 'mine') p.explosive = true;
  const cfg = PROPS[type];
  p.hpMax = (p.explosive && type === 'barrel') ? PROPS.explosiveBarrelHp : (cfg && cfg.hp) || (p.explosive ? PROPS.explosiveBarrelHp : 0); p.hp = p.hpMax;
  if (opts && opts.target) { p.target = true; p.hpMax = p.hp = OPERATION.targets.hp; }
  props.push(p);
  if (d.solid) boxes.push({ x: x + 1, y: p.y + d.top, w: d.w - 2, h: GY - (p.y + d.top), prop: p });
  return p;
}
const LEVEL_CLASSIC = {
  props: [                                   // [type, x, stacked-on-top, options]
    ['hedgehog', 210], ['wire', 300], ['crate', 430],
    ['barrel', 600, false, { explosive: true }], ['crate', 700],
    ['sandbags', 760], ['barrel', 980], ['barrel', 997, false, { explosive: true }],
    ['crate', 1070], ['barrel', 1160, false, { explosive: true }], ['barrier', 1250],
    ['crate', 1420], ['crate', 1452], ['crate', 1434, true], ['sandbags', 1520], ['barrel', 1620, false, { explosive: true }], ['wire', 1760],
    ['sandbags', 1880], ['hedgehog', 2010], ['barrel', 2232, false, { explosive: true }],
    ['barrier', 2290], ['crate', 2430], ['sandbags', 2520],
    ['crate', 2780], ['crate', 2810], ['crate', 2795, true], ['barrel', 2870, false, { explosive: true }],
    ['barrel', 3160, false, { explosive: true }], ['sandbags', 3300], ['barrier', 3480], ['barrel', 3420, false, { explosive: true }], ['wire', 3745], ['hedgehog', 3830],
    ['sandbags', 4080], ['barrel', 4230],
    ['minesign', 2574], ['mine', 2594], ['mine', 2620], ['mine', 2648], ['mine', 2674], ['minesign', 2700],
    ['truck', 3085],
  ],
  enemies: [                                 // [x, kind, patrol, type]
    [520, 'stand', 20], [640, 'stand', 50], [815, 'crouch', 0],
    [1130, 'stand', 40], [1305, 'crouch', 0], [1450, 'stand', 0, 'rusher'], [1580, 'stand', 30, 'armor'], [1680, 'stand', 30], [1745, 'stand', 0, 'sniper'],
    [1945, 'crouch', 0], [2245, 'stand', 30], [2345, 'crouch', 0], [2735, 'crouch', 0], [2760, 'stand', 30],
    [2960, 'stand', 40], [3060, 'stand', 30], [3250, 'stand', 0, 'sniper'], [3365, 'crouch', 0], [3450, 'stand', 30, 'armor'], [3535, 'crouch', 0],
    [3750, 'stand', 30], [3790, 'stand', 0, 'rusher'],
    [1040, 'stand', 0, 'rifle', 34], [1630, 'stand', 0, 'sniper', 62], [2260, 'stand', 0, 'rifle', 44], [3180, 'stand', 0, 'rifle', 34],
  ],
  plats: [                                   // {x, w, e: height above ground, s: 'scaf'|'slab', lad: -1 left, 1 right, 2 both, 0 none}
    { x: 1000, w: 64, e: 34, s: 'scaf', lad: 0 }, { x: 1600, w: 64, e: 62, s: 'slab', lad: -1 },
    { x: 2230, w: 64, e: 44, s: 'scaf', lad: 1 }, { x: 3150, w: 48, e: 34, s: 'slab', lad: 0 },
  ],
  pits: [{ x0: 3560, x1: 3710 }],
  events: [{ t: 'strafe', x: 2050 }, { t: 'theli', x: 1250, side: 'right' }, { t: 'apc', x: 2600, side: 'right' }, { t: 'etank', x: 3250, side: 'right' }, { t: 'drop', x: 900 }, { t: 'drop', x: 2400 }, { t: 'mate', x: 420 }, { t: 'lanetank', x: 2380, side: 'right' }],
  vehicles: [['jeep', 230, 'p'], ['tank', 1850, 'p']],
  hills: [{ x: 1286, w: 126, h: 20 }, { x: 2040, w: 176, h: 32 }],
  lanes: [{ x0: 2300, x1: 3450 }],
};

let LEVEL = LEVEL_CLASSIC;                  // swapped for a generated level in operation and daily modes

// =================================================================== STATE ==
let state = 'title', time = 0, camX = 0, camLook = 0, camLock = 0, shake = 0, hurtFlash = 0;
let expFlash = 0;
let player, enemies, bullets, parts, lights, pickups, grenades, boss, stats, msgT, endT;

function enemyGun(x, poolOverride) {
  const pool = poolOverride || (x < 1500 ? ['ak47', 'ak47', 'mp5', 'vector'] : ['ak47', 'g3', 'mp5', 'm4a1', 'p90', 'm14']);
  const id = pool[(Math.random() * pool.length) | 0], g = newGunCfg(id);
  for (const sl of ['muzzle', 'optic', 'under', 'side']) {
    const o = allowedAtt(id, sl);
    if (o.length && Math.random() < 0.28) g.att[sl] = o[(Math.random() * o.length) | 0];
  }
  return g;
}
const clone = o => JSON.parse(JSON.stringify(o));
function mkSlot(cfg) {
  const st = gunStats(cfg);
  return { cfg: clone(cfg), mag: st.mag, reserve: Math.max(st.mag * 4, 24) + (LOADOUT.gren === 2 ? st.mag : 0) };
}
function loadSlot(p, i) { const g = p.guns[i]; p.cur = i; p.gun = g.cfg; p.gst = gunStats(g.cfg); p.mag = g.mag; p.reserve = g.reserve; }
function saveSlot(p) { const g = p.guns[p.cur]; g.mag = p.mag; g.reserve = p.reserve; }
function swapGun() {
  const p = player;
  if (p.dead || p.trans || state !== 'play') return;
  saveSlot(p); p.reload = null; p.rack = null; loadSlot(p, 1 - p.cur); p.swapT = 0.4; p.fireCd = 0.4; SFX.bolt();
  parts.push({ kind: 'label', x: p.x, y: p.y - 62, txt: p.gst.name, life: 1.0 });
}
function applyLoadout() {                                 // from the in-mission gear screen
  const p = player; saveSlot(p);
  [LOADOUT.primary, LOADOUT.secondary].forEach((cfg, i) => {
    const g = p.guns[i], st = gunStats(cfg);
    if (g.cfg.id !== cfg.id) p.guns[i] = mkSlot(cfg);
    else { g.cfg = clone(cfg); g.mag = Math.min(g.mag, st.mag); }
  });
  const arm = ARMOR[LOADOUT.armor]; p.hpMax = Math.round(arm.hp * (1 + perkVal('vitality'))); p.armorSpd = arm.speed; p.hp = Math.min(p.hp, p.hpMax);
  p.nades = Math.max(p.nades, GRENADES[LOADOUT.gren].c);
  p.reload = null; loadSlot(p, p.cur);
}
function canThrowNade() {
  const p = player;
  return !(p.dead || p.nades <= 0 || p.trans || p.throwT > 0 || state !== 'play');
}
function nadePower(c) { return lerp(GRENADE.minSpeed, GRENADE.maxSpeed, c); }
function makeNade(c) {                                    // grenade launched at charge c (0..1)
  const p = player, k = p.stance === 'prone' ? GRENADE.proneScale : 1, sp = nadePower(c) * k;
  return { x: p.x + p.face * GRENADE.handX, y: p.y - HEIGHT[playerStanceNow()] * GRENADE.handY,
    vx: p.face * (sp * Math.cos(GRENADE.angle) + Math.abs(p.vx) * GRENADE.carry * k), vy: -sp * Math.sin(GRENADE.angle),
    fuse: GRENADE.fuse, rot: 0, owner: 'p' };
}
function throwNade(c) {                                  // release key: start the wind-up, the grenade leaves the hand after releaseDelay
  const p = player;
  if (!canThrowNade()) return;
  p.nades--; p.throwT = GRENADE.releaseDelay + GRENADE.cooldown; p.reload = null; SFX.click();
  p.nadeWind = { c, t: GRENADE.releaseDelay };
  const total = (GRENADE.releaseDelay + GRENADE.cooldown) / (1 - THROW_WIND);
  p.throwAnim = { name: 'throw' + stanceSuf(p), t: THROW_WIND * total, dur: total };
}
function updateNadeCharge(dt) {                           // hold to charge, release to throw
  const p = player, down = act('nade');
  if (p.nadeWind) {
    if (p.dead) p.nadeWind = null;
    else if ((p.nadeWind.t -= dt) <= 0) { grenades.push(makeNade(p.nadeWind.c)); p.nadeWind = null; }
  }
  if (p.nadeAim === null) {
    if (actHit('nade') && canThrowNade()) { p.nadeAim = 0; SFX.click(); }
  } else if (p.dead || state !== 'play') p.nadeAim = null;
  else if (down) p.nadeAim = Math.min(1, p.nadeAim + dt / GRENADE.chargeTime);
  else { const c = p.nadeAim; p.nadeAim = null; throwNade(c); }
}
function newPlayer() {
  const arm = ARMOR[LOADOUT.armor];
  const p = { x: 80, y: GY, vx: 0, vy: 0, face: 1, ground: true, stance: 'stand', trans: null, tq: [], reload: null,
    hp: arm.hp, hpMax: arm.hp, armorSpd: arm.speed, mag: 0, reserve: 0, fireCd: 0, lastShot: -9, phase: 0, land: 0, coyote: 0, jbuf: 0, jheld: false,
    dead: false, deathT: 0, noDmg: 9, sprintBlock: 0, lastFrame: -1, aimLock: 0, fireBuf: 0, swapT: 0, throwT: 0, nadeAim: null, nadeWind: null,
    nades: GRENADES[LOADOUT.gren].c, cur: 0, guns: [mkSlot(LOADOUT.primary), mkSlot(LOADOUT.secondary)] };
  loadSlot(p, 0); extendPlayer(p);
  return p;
}
function reset() {
  selectLevel();
  props = []; boxes = [];
  for (const [t, x, top, o] of LEVEL.props) addProp(t, x, top, o);
  worldLoad();
  player = newPlayer();
  enemies = LEVEL.enemies.map(([x, k, p, t]) => newEnemy(x, k, p, t));
  worldPostSpawn();
  bullets = []; parts = []; lights = []; pickups = []; grenades = [];
  { const bhp = Math.round(BOSS.hp * DIFF().bossHp * runMult('boss'));
    boss = { x: ARENA_L + 380, y: GY, face: -1, hp: bhp, max: bhp, active: false, st: 'wait', t: 0, phase: 0, stage: 0, acc: 0, accT: 0, stagCd: 0, dir: 1,
      shotT: -9, spin: 0, flash: 0, dead: false, deathT: 0, vx: 0, fireT: 0, booms: 0, aimOff: 0 }; }
  stats = { kills: 0, shots: 0, hits: 0, start: time };
  camX = 0; camLook = 40; camLock = 0; msgT = 0; endT = 0;
  systemsReset();
}

// ============================================================== SPRITES ====
function charXform(c, m, x, y, face) {          // after this, character-frame pixels map 1:1 onto the canvas
  c.save();
  if (face < 0) { c.translate(x, 0); c.scale(-1, 1); c.translate(-m.ax - 1, y - m.gy); }
  else c.translate(x - m.ax, y - m.gy);
}
// gun = weapon cfg {id, att} (player / enemies) or {mini: spinFrame} (boss minigun)
let heldKick = 0, heldTilt = 0, heldDy = 0;                                         // set around the player's draw call only
function drawHeldGun(c, key, f, gun) {
  const W = META.weapons;
  c.save(); c.translate(Math.round(f.wx), Math.round(f.wy)); c.rotate(f.wa);
  if (heldTilt) c.rotate(heldTilt);                                       // muzzle climb / swap dip
  if (heldDy) c.translate(0, Math.round(heldDy));
  if (heldKick > 0) c.translate(-Math.round(heldKick), 0);                // recoil pulls the weapon back along its barrel
  if (gun.mini !== undefined) {
    const it = W.items['w_minigun_' + (gun.mini % 3)], mp = W.minigun;
    c.drawImage(IMG.wa, it.x, it.y, it.w, it.h, -mp.px, -mp.py, it.w, it.h);
  } else c.drawImage(gunCanvas(gun, f.mag === 'shell' || f.mag === 'nade' ? 'in' : f.mag), -GC_PX, -GC_PY);
  c.restore();
  if (f.mag === 'shell') {                              // shell being fed into the tube
    c.fillStyle = '#8a2a1c'; c.fillRect(Math.round(f.hx) - 1, Math.round(f.hy) - 1, 3, 2); c.fillStyle = '#c9a24a'; c.fillRect(Math.round(f.hx) + 1, Math.round(f.hy) - 1, 1, 2);
  }
  if (f.mag === 'hand' && gun.id) {                     // magazine being pulled / seated by the near hand
    const mn = magSpriteName(gun.id, gun.att.mag), mi = W.mags[mn], it = W.items[mn];
    c.save(); c.translate(Math.round(f.hx), Math.round(f.hy)); c.rotate(f.wa + 0.15);
    c.drawImage(IMG.wa, it.x, it.y, it.w, it.h, -Math.round(mi.gx), -Math.round(mi.gy), it.w, it.h);
    c.restore();
  }
}
function drawChar(c, key, frame, x, y, face, white, alpha, gun, skin) {
  const m = META[key], f = m.frames[frame];
  const sx = (frame % COLS) * m.fw, sy = Math.floor(frame / COLS) * m.fh;
  const sfx = white ? '_w' : skin ? '_' + skin : '';
  if (alpha !== undefined) c.globalAlpha = alpha;
  charXform(c, m, x, y, face);
  c.drawImage(IMG[key + '_body' + sfx], sx, sy, m.fw, m.fh, 0, 0, m.fw, m.fh);   // body, far arm, legs
  if (gun && !white) drawHeldGun(c, key, f, gun);                                   // the weapon
  c.drawImage(IMG[key + '_fore' + sfx], sx, sy, m.fw, m.fh, 0, 0, m.fw, m.fh);   // head + near arm over the weapon
  c.restore();
  c.globalAlpha = 1;
}
function framePoint(key, frame, ent, px, py) {          // frame-space point -> world
  const m = META[key];
  return { x: ent.x + ent.face * (px - m.ax) + (ent.face < 0 ? 1 : 0), y: ent.y - (m.gy - py) };
}
function gunPoint(key, frame, ent, lx, ly) {             // weapon-local point -> world (follows the weapon's pose)
  const f = META[key].frames[frame], c = Math.cos(f.wa), s = Math.sin(f.wa);
  return framePoint(key, frame, ent, f.wx + lx * c - ly * s, f.wy + lx * s + ly * c);
}
function muzzle(key, frame, ent) {
  if (key === 'boss') { const mm = META.weapons.minigun.muzzle; return gunPoint(key, frame, ent, mm[0], mm[1]); }
  const m = gunMuzzleLocal(ent.gun), pt = gunPoint(key, frame, ent, m.x, m.y);
  if (ent === player && aimPitch) {                       // the gun tilts toward enemies on another level: swing the muzzle about the grip
    const pv = gunPoint(key, frame, ent, 0, 0), a = aimPitch * ent.face, c = Math.cos(a), sn = Math.sin(a), dx = pt.x - pv.x, dy = pt.y - pv.y;
    return { x: pv.x + dx * c - dy * sn, y: pv.y + dx * sn + dy * c };
  }
  return pt;
}
function ejectOf(key, frame, ent) {
  if (key === 'boss') return gunPoint(key, frame, ent, -4, -4);
  const pt = META.weapons.weapons[ent.gun.id].port; return gunPoint(key, frame, ent, pt[0], pt[1]);
}
function aimInfo() {                                     // player's muzzle + the world angle the gun points
  const p = player, fr = playerFrame(), f = META.player.frames[fr], mz = muzzle('player', fr, p);
  return { x: mz.x, y: mz.y, a: p.face > 0 ? f.wa + aimPitch : Math.PI - f.wa - aimPitch };
}

// ============================================================ PARTICLES ====
function addFx(img, x, y, fw, n, ms, opts = {}) {
  parts.push({ kind: 'fx', img, x, y, fw, n, ms, t: 0, ...opts });
}
function dust(x, y, big) { addFx('dust', x - 10, y - 11, 20, 6, big ? 75 : 55, { vx: rand(-6, 6) }); }
function spark(x, y) { addFx('spark', x - 5, y - 5, 10, 4, 35); for (let i = 0; i < 3; i++) parts.push({ kind: 'px', x, y, vx: rand(-70, 70), vy: rand(-90, -20), g: 300, life: rand(0.15, 0.3), col: '#ffcf6a' }); }
function blood(x, y, dir) {
  for (let i = 0; i < 6; i++) parts.push({ kind: 'px', x, y, vx: dir * rand(20, 90) + rand(-20, 20), vy: rand(-70, 10), g: 420, life: rand(0.3, 0.7), col: Math.random() < 0.5 ? '#5a1410' : '#7a1c14', stick: true });
}
function casing(x, y, dir, shell) {
  parts.push({ kind: 'casing', x, y, vx: -dir * rand(35, 75), vy: rand(-120, -70), g: 620, life: 6, rot: 0, bounces: 0, shell: !!shell });
}
function droppedMag(x, y, dir, spr) {
  parts.push({ kind: 'mag', x, y, vx: dir * rand(-10, 15), vy: rand(-20, 10), g: 600, life: 12, rot: 0, bounces: 0, spr });
}
function flashAt(x, y, dir, big, sc = 1) {
  const small = sc < 0.6;
  parts.push({ kind: 'muzzle', x, y, dir, f: (Math.random() * 4) | 0, life: big ? 0.05 : 0.04, sc: small ? 0.5 : 1 });
  const ML = HANDLING.muzzleLight, lf = 0.06 * ML.life;
  lights.push({ x: x + dir * 6, y, r: (big || sc > 1.2 ? 46 : 34) * (small ? 0.65 : 1) * ML.radius, life: lf, max: lf, col: '#ffb060', cone: dir, gy: supportY(x, 0, y) });
}
function segHitsBox(x0, y0, x1, y1, b) {                  // does the segment pass through a solid box?
  let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q, lo, hi] of [[dx, x0, b.x, b.x + b.w], [dy, y0, b.y, b.y + b.h]]) {
    if (Math.abs(p) < 1e-9) { if (q < lo || q > hi) return false; continue; }
    let ta = (lo - q) / p, tb = (hi - q) / p; if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return false;
  }
  return true;
}
function blastFactor(x, y, box, R) {                      // 0..1: distance falloff from the nearest point of the hitbox, reduced by cover
  const nx = clamp(x, box.x0, box.x1), ny = clamp(y, box.y0, box.y1), d = Math.hypot(nx - x, ny - y);
  if (d >= R) return 0;
  let f = 1 - d / R;
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  if (boxes.some(b => segHitsBox(x, y, cx, cy, b))) f *= GRENADE.blast.coverScale;
  return f;
}
function explode(x, y, dmgR = 52, dmg = 45, src = 'boss') {   // src: 'player' (your grenade), 'world' (barrels), 'boss' (enemy grenades)
  addFx('explosion', x - 32, y - 50, 64, 10, 60);
  lights.push({ x, y: y - 14, r: 110, life: 0.5, max: 0.5, col: '#ff9040', gy: GY });
  lights.push({ x, y: y - 6, r: 56, life: 1.7, max: 1.7, col: '#ff6a24', gy: GY });   // embers keep glowing after the blast
  for (let i = 0; i < 14; i++) parts.push({ kind: 'px', x, y: y - 4, vx: rand(-160, 160), vy: rand(-260, -60), g: 500, life: rand(0.5, 1.2), col: Math.random() < 0.5 ? '#3a2d1f' : '#1a1410', stick: true });
  for (let i = 0; i < 4; i++) dust(x + rand(-20, 20), y, true);
  const pc = playerBox(), dist = Math.hypot((pc.x0 + pc.x1) / 2 - x, (pc.y0 + pc.y1) / 2 - y), FX = GRENADE.fx;
  const sk = dist < FX.shake.nearRange ? lerp(FX.shake.near, FX.shake.far, dist / FX.shake.nearRange) : FX.shake.far * clamp(1 - dist / FX.shake.range, FX.shake.floor, 1);
  shake = Math.max(shake, sk); SFX.boom(dist);
  expFlash = Math.max(expFlash, clamp(1 - dist / 260, 0, 1));
  if (dist < FX.ring.range && !player.dead) SFX.ring(1 - dist / FX.ring.range);
  if (dmgR <= 0) return;
  vehBlast(x, y, dmgR, dmg, src);
  const BL = GRENADE.blast, oy = y - BL.originLift, k0 = stats.kills;
  if (!player.dead) {
    const f = blastFactor(x, oy, playerBox(), dmgR);
    if (f > 0) damagePlayer(dmg * f * (src === 'player' ? BL.selfScale : 1), sign(player.x - x), src === 'player');
  }
  if (src === 'player' || src === 'world') {
    for (const e of enemies) {
      if (e.dead) continue;
      const f = blastFactor(x, oy, enemyBox(e), dmgR);
      if (f > 0) {
        e.hp -= dmg * f; wake(e); e.flash = 0.08; e.hurtT = 0.4; if (src === 'player') stats.hits++;
        if (e.hp <= 0) killEnemy(e, sign(e.x - x), { nade: src === 'player', barrel: src === 'world', dist: 0 }); else blood(e.x, e.y - 24, sign(e.x - x));
      }
    }
    if (boss.active && !boss.dead) {
      const f = blastFactor(x, oy, bossBox(), dmgR);
      if (f > 0) { hurtBoss(dmg * (src === 'world' ? PROPS.barrel.bossScale : BL.bossHitScale) * (BL.bossEdgeKeep + (1 - BL.bossEdgeKeep) * f)); stats.hits++; }
    }
  }
  propBlast(x, oy, dmgR, dmg);
  const n = stats.kills - k0, M = FEEDBACK.slowmo.multiKill;
  if (n >= M.kills) { slowmo(M.scale, M.secs); addScore(SCORE.multiKill * (n - M.kills + 1)); }
}

// ============================================================ PLAYER =======
const PSPEED = { walk: 54, run: 118, crouch: 26, prone: 15 };
const HEIGHT = { stand: 50, crouch: 38, prone: 15, air: 46 };
function playerStanceNow() {
  const p = player;
  if (p.trans) return p.trans.t > p.trans.dur * 0.5 ? p.trans.to : p.stance;
  return p.ground ? p.stance : 'air';
}
function playerBox() {
  const p = player, st = playerStanceNow();
  if (st === 'prone') { const y0 = p.y - 15 + hunkerDrop(); return p.face > 0 ? { x0: p.x - 24, x1: p.x + 20, y0, y1: p.y } : { x0: p.x - 20, x1: p.x + 24, y0, y1: p.y }; }
  return { x0: p.x - 7, x1: p.x + 7, y0: p.y - HEIGHT[st] + hunkerDrop(), y1: p.y };
}
function startTrans(seq) {
  const p = player; if (!seq.length) return;
  const [name, rev, to] = seq[0];
  const a = anim(META.player, name);
  p.trans = { name, rev, to, t: 0, dur: a.n * a.ms / 1000 };
  p.tq = seq.slice(1);
}
function goStance(target) {
  const p = player;
  if (p.trans || !p.ground || p.stance === target) return;
  p.reload = null;
  const s = p.stance, T = {
    'stand>crouch': [['stand2crouch', false, 'crouch']],
    'stand>prone': [['stand2crouch', false, 'crouch'], ['crouch2prone', false, 'prone']],
    'crouch>stand': [['stand2crouch', true, 'stand']],
    'crouch>prone': [['crouch2prone', false, 'prone']],
    'prone>crouch': [['crouch2prone', true, 'crouch']],
    'prone>stand': [['crouch2prone', true, 'crouch'], ['stand2crouch', true, 'stand']],
  }[s + '>' + target];
  if (T) { startTrans(T); SFX.step(1.4); }
}
const TUBE = { m870: 1 };                                 // tube-fed: loaded one shell at a time
const RACK = { m870: 'pump', m24: 'bolt', m82: 'bolt' };  // action cycled after every shot
const THROW_REL = 0.57, THROW_WIND = 0.30;                // fraction of the throw clip: grenade leaves the hand / held while charging
const stanceSuf = p => p.stance === 'crouch' ? 'crouch' : p.stance === 'prone' ? 'prone' : '';
function startReload() {
  const p = player;
  if (p.reload || p.trans || p.mag >= p.gst.mag || p.reserve <= 0 || !p.ground) return;
  p.rack = null;
  if (TUBE[p.gst.id]) {
    const nm = 'shell' + stanceSuf(p), a = anim(META.player, nm), per = a.n * a.ms / 1000 * p.gst.rl * (1 - perkVal('quick'));
    const n = Math.min(p.gst.mag - p.mag, p.reserve);
    p.reload = { kind: 'shell', name: nm, t: 0, per, n, done: 0, dur: per * n + 0.4, ev: {} };
    return;
  }
  const name = p.stance === 'crouch' ? 'reloadcrouch' : p.stance === 'prone' ? 'reloadprone' : 'reload';
  const a = anim(META.player, name);
  p.reload = { name, t: 0, dur: a.n * a.ms / 1000 * p.gst.rl * (1 - perkVal('quick')), ev: {} };
}
function damagePlayer(d, dir, self) {
  const p = player; if (p.dead || state !== 'play') return;
  if (p.veh && !p.veh.dead) { if (!self || d > 0) vehDamage(p.veh, d * 0.8); return; }
  if (p.invuln > 0) return;
  d = applyDamageToPlayer(d, self);
  if (d <= 0) { p.noDmg = 0; hurtFlash = Math.max(hurtFlash, 0.15); SFX.impact(); return; }
  p.hp -= d; p.noDmg = 0; hurtFlash = 0.35; SFX.hurt(); shake = Math.max(shake, 2);
  blood(p.x, p.y - HEIGHT[playerStanceNow()] * 0.6, dir);
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.deathT = 0; p.trans = null; p.reload = null; p.vx = dir * 30;
    if (p.stance !== 'stand') p.stance = 'stand';
  }
}
function supportY(x, hw, y, lane) {      // highest surface under feet
  if (lane) return GY - LANE_DY;
  let best = pitAt(x) ? GY + PIT_DEPTH : groundAt(x);
  for (const b of boxes) if (x + hw > b.x && x - hw < b.x + b.w && y <= b.y + 2 && b.y < best) best = b.y;
  if (time >= dropUntil) for (const q of plats) if (x + hw > q.x && x - hw < q.x + q.w && y <= q.y + 2 && q.y < best) best = q.y;   // one-way: land from above only
  return best;
}
function updatePlayer(dt) {
  const p = player;
  p.noDmg += dt; p.fireCd -= dt; p.sprintBlock -= dt; p.land = Math.max(0, p.land - dt);
  if (p.dead) {
    p.deathT += dt; p.vx *= Math.pow(0.02, dt); p.x += p.vx * dt; return;
  }
  updatePlayerExtras(dt); regenStep(dt);
  worldAimUpdate(dt);
  if (worldPlayerClimb(dt)) return;

  const L = act('left'), R = act('right');
  const dir = (R ? 1 : 0) - (L ? 1 : 0);
  const fireHeld = act('fire'), firing = fireHeld, gst = p.gst;
  if (actHit('fire')) p.fireBuf = 0.14; else p.fireBuf -= dt;
  p.swapT -= dt; p.throwT -= dt;
  if (actHit('swap')) swapGun();
  updateNadeCharge(dt);
  if (p.throwAnim && ((p.throwAnim.t += dt) >= p.throwAnim.dur)) p.throwAnim = null;
  // stance input
  if (actHit('crouch')) { if (!trySlide()) goStance(p.stance === 'crouch' ? 'stand' : 'crouch'); }
  if (actHit('prone')) goStance(p.stance === 'prone' ? 'crouch' : 'prone');
  if (actHit('reload')) startReload();
  // jump
  if (act('jump')) { if (!p.jheld) p.jbuf = 0.13; p.jheld = true; } else { p.jheld = false; if (p.vy < -90 && !p.laneHop) p.vy *= 0.55; }
  p.jbuf -= dt; p.coyote = p.ground ? 0.09 : p.coyote - dt;
  if (p.jbuf > 0 && !p.trans) {
    if (p.slideT > 0) p.slideT = 0;
    if (p.stance === 'prone') { goStance('crouch'); p.jbuf = 0; }
    else if (p.stance === 'crouch') { goStance('stand'); p.jbuf = 0; }
    else if (p.coyote > 0 && !p.reload) { p.vy = -258; p.ground = false; p.coyote = 0; p.jbuf = 0; SFX.step(1.5); dust(p.x, p.y); }
  }
  // transitions
  if (p.trans) {
    p.trans.t += dt;
    if (p.trans.t >= p.trans.dur) { p.stance = p.trans.to; p.trans = null; if (p.tq.length) startTrans(p.tq); }
  }
  // reload progress + timed sounds / magazine drop
  if (p.rack) {                                           // pump / bolt cycle after a shot
    const r = p.rack; r.t += dt;
    if (!r.ev && r.t > r.dur * 0.35) { r.ev = true; const ej = ejectOf('player', playerFrame(), p); casing(ej.x, ej.y, p.face, WDEF[p.gst.id].cls === 'SG'); }
    if (r.t >= r.dur || p.reload) p.rack = null;
  }
  if (p.reload && p.reload.kind === 'shell') {
    const r = p.reload; r.t += dt; const shellT = r.per * r.n;
    if (r.t < shellT) {
      const idx = Math.floor(r.t / r.per);
      if ((r.t % r.per) / r.per > 0.66 && r.done <= idx) { r.done = idx + 1; p.mag++; p.reserve--; SFX.shellin(); }
      if (p.mag > 0 && actHit('fire')) { p.reload = null; p.fireBuf = 0.14; }            // shoot with a round in the tube: cancels the reload
    } else if (!r.ev.pump) { r.ev.pump = 1; SFX.pump(); }
    if (p.reload && r.t >= r.dur) p.reload = null;
  } else if (p.reload) {
    const r = p.reload; r.t += dt; const k = r.t / r.dur;
    if (k > 0.27 && !r.ev.out) { r.ev.out = 1; SFX.magout(); }
    if (k > 0.34 && !r.ev.drop) {
      r.ev.drop = 1;
      const a = anim(META.player, r.name); const fr = a.from + Math.min(a.n - 1, Math.floor(k * a.n));
      const f = META.player.frames[fr]; const pt = framePoint('player', fr, p, f.hx, f.hy);
      droppedMag(pt.x, pt.y + 2, p.face, magSpriteName(p.gun.id, p.gun.att.mag));
    }
    if (k > 0.71 && !r.ev.in) { r.ev.in = 1; SFX.magin(); }
    if (k > 0.81 && !r.ev.bolt) { r.ev.bolt = 1; SFX.bolt(); }
    if (r.t >= r.dur) { const take = Math.min(p.gst.mag - p.mag, p.reserve); p.mag += take; p.reserve -= take; p.reload = null; }
  }
  // horizontal movement
  const locked = p.trans || (p.reload && p.ground);
  const sprint = act('sprint') && p.stance === 'stand' && !firing && p.sprintBlock <= 0 && dir !== 0;
  let target = 0;
  if (!locked && dir) {
    target = dir * p.armorSpd * (1 + perkVal('sprint')) * p.gst.ms * (p.stance === 'crouch' ? PSPEED.crouch : p.stance === 'prone' ? PSPEED.prone : sprint ? PSPEED.run : PSPEED.walk);
    if (p.land > 0.12) target *= 0.4;
  }
  if (p.slideT > 0) target = p.slideDir * SLIDE.speed * (0.35 + 0.65 * Math.max(0, p.slideT) / SLIDE.time);
  p.sprinting = sprint && p.ground;
  const acc = p.ground ? (p.stance === 'prone' ? 220 : sprint ? 520 : 620) : 340;
  p.vx += clamp(target - p.vx, -acc * dt, acc * dt);
  // facing: holding fire lets you back-pedal while keeping aim
  if (dir && !locked && p.slideT <= 0) { if (!firing || p.aimLock <= 0) p.face = dir; }
  p.aimLock = firing ? 0.25 : p.aimLock - dt;

  // integrate X with prop collision
  const hw = 6;
  const ox = p.x;
  p.x += p.vx * dt;
  for (const b of boxes) {
    if (p.lane) break;
    if (p.y > b.y + 1 && p.x + hw > b.x && p.x - hw < b.x + b.w) {
      if (ox <= b.x + b.w / 2) p.x = b.x - hw; else p.x = b.x + b.w + hw;
      p.vx = 0;
    }
  }
  const minX = boss.active ? camX + 12 : 12, maxX = boss.active ? camX + VW - 12 : LEVEL_END - 12;
  p.x = clamp(p.x, minX, Math.min(maxX, gateLimit()));
  // integrate Y
  const wasGround = p.ground, oy = p.y;
  p.vy += 780 * dt; if (p.vy > 520) p.vy = 520;
  p.y += p.vy * dt;
  const sup = supportY(p.x, hw, oy, p.lane && !(p.laneHop && p.vy < 0));
  if (wasGround && p.vy >= 0 && p.y < sup && sup - p.y < 7) p.y = sup;            // stay planted walking down a slope
  if (p.y >= sup) {
    if (!wasGround && p.vy > 160) { p.land = 0.24; SFX.land(); dust(p.x, sup, p.vy > 300); shake = Math.max(shake, p.vy > 360 ? 1.5 : 0.6); }
    p.y = sup; p.vy = 0; p.ground = true;
  } else p.ground = false;

  // fire
  const trigger = gst.mode === 'auto' || gst.cd >= 0.4 ? fireHeld : p.fireBuf > 0;   // fast semi-autos need a click per shot
  if (trigger && (p.peek >= COVER.hunker.fireAt || blindNow()) && !p.trans && !p.reload && p.fireCd <= 0 && p.swapT <= 0 && p.throwT <= 0 && p.nadeAim === null) {
    if (p.mag > 0) { firePlayer(); p.fireBuf = 0; }
    else if (p.fireCd <= -0.25 || actHit('fire')) { SFX.click(); p.fireCd = 0.3; startReload(); }
  }
  if (fireHeld) p.sprintBlock = 0.35;
}
function playerFrame() {
  const p = player, m = META.player;
  const F = (name, i) => { const a = anim(m, name); return a.from + clamp(i, 0, a.n - 1); };
  if (p.dead) { const a = anim(m, 'death'); return F('death', Math.floor(p.deathT * 1000 / a.ms)); }
  if (p.climb) { const a = anim(m, 'climb'); return a.from + (((Math.floor(p.climbPh || 0) % a.n) + a.n) % a.n); }
  if (p.trans) { const a = anim(m, p.trans.name); let i = Math.floor(p.trans.t / p.trans.dur * a.n); if (p.trans.rev) i = a.n - 1 - i; return F(p.trans.name, i); }
  if (p.ground && (p.nadeAim !== null || p.throwAnim)) {
    const nm = p.throwAnim ? p.throwAnim.name : 'throw' + stanceSuf(p), a = anim(m, nm);
    const prog = p.throwAnim ? p.throwAnim.t / p.throwAnim.dur : THROW_WIND * clamp(p.nadeAim / 0.15, 0, 1);
    return F(nm, Math.floor(prog * a.n));
  }
  if (p.reload && p.reload.kind === 'shell') {
    const r = p.reload, shellT = r.per * r.n, a = anim(m, r.name);
    if (r.t >= shellT) { const pa = anim(m, 'pump' + r.name.slice(5)); return pa.from + clamp(Math.floor((r.t - shellT) / (r.dur - shellT) * pa.n), 0, pa.n - 1); }
    return a.from + clamp(Math.floor((r.t % r.per) / r.per * a.n), 0, a.n - 1);
  }
  if (p.reload) { const a = anim(m, p.reload.name); return F(p.reload.name, Math.floor(p.reload.t / p.reload.dur * a.n)); }
  if (p.rack && p.rack.t >= 0 && p.ground && !p.trans && Math.abs(p.vx) <= 4) { const nm = p.rack.kind + stanceSuf(p), a = anim(m, nm); return F(nm, Math.floor(p.rack.t / p.rack.dur * a.n)); }
  if (!p.ground) { const k = clamp((p.vy + 258) / (258 + 300), 0, 1); return F('air', Math.round(k * 7)); }
  if (p.slideT > 0) return F('crouch', 2);
  const since = time - p.lastShot;
  const moving = Math.abs(p.vx) > 4;
  const st = p.stance;
  if (st === 'stand') {
    if (moving) {
      const name = p.sprinting && Math.abs(p.vx) > 70 ? 'run' : 'walk';
      const a = anim(m, name); return a.from + (((Math.floor(p.phase * a.n) % a.n) + a.n) % a.n);
    }
    if (p.land > 0) return F('land', Math.floor((0.24 - p.land) / 0.045));
    if (since < 0.105) return F('fire', Math.floor(since / 0.035));
    const a = anim(m, 'idle'); return a.from + Math.floor(time * 1000 / a.ms) % a.n;
  }
  if (st === 'crouch') {
    if (moving) { const a = anim(m, 'crouchwalk'); return a.from + (((Math.floor(p.phase * a.n) % a.n) + a.n) % a.n); }
    if (p.cover && !p.lane) {                                              // behind cover: blind fire or the hunker pose
      if (p.lastBlind && since < 0.105) return F('blindfire', Math.floor(since / 0.035));
      if (p.peek < 0.98) return F('hunker', Math.round((1 - p.peek) * 5));
    }
    if (since < 0.105) return F('firecrouch', Math.floor(since / 0.035));
    const a = anim(m, 'crouch'); return a.from + Math.floor(time * 1000 / a.ms) % a.n;
  }
  if (moving) { const a = anim(m, 'crawl'); return a.from + (((Math.floor(p.phase * a.n) % a.n) + a.n) % a.n); }
  if (since < 0.105) return F('fireprone', Math.floor(since / 0.035));
  const a = anim(m, 'prone'); return a.from + Math.floor(time * 1000 / a.ms) % a.n;
}
function advancePlayerPhase(dt) {
  const p = player, m = META.player;
  if (!p.ground || p.trans || p.reload) return;
  const name = p.stance === 'crouch' ? 'crouchwalk' : p.stance === 'prone' ? 'crawl' : (p.sprinting && Math.abs(p.vx) > 70 ? 'run' : 'walk');
  p.phase += p.vx * p.face * dt / anim(m, name).dist;      // distance-locked: feet never slide
}
function firePlayer() {
  const p = player, st = p.gst, w = WDEF[st.id];
  const blind = blindNow();
  p.fireCd = st.cd; p.mag--; p.lastShot = time; p.lastBlind = blind;
  const fr = playerFrame();
  const mz = muzzle('player', fr, p);
  const moving = Math.abs(p.vx) > 5;
  const sp = blind ? currentSpread() * COVER.blind.spreadMul + COVER.blind.spreadAdd : currentSpread(), off = blind ? -rand(-0.05, 0.12) : aimOffset();
  let kick = st.kick;
  if (st.bipod && p.stance !== 'stand') kick *= 0.4;
  kick *= 1 - perkVal('steady');
  for (let i = 0; i < st.pel; i++) {
    const a = (st.pel > 1 ? rand(-1, 1) * sp : rand(-sp, sp)) + off + (blind ? 0 : aimPitch);
    const life = st.range * (st.pel > 1 ? rand(0.75, 1.1) : 1);
    bullets.push({ lane: p.lane || 0, x: mz.x, y: mz.y, vx: Math.cos(a) * st.speed * p.face, vy: Math.sin(a) * st.speed, owner: 'p', heavy: st.kick >= HANDLING.hitStop.heavyKick, dmg: st.dmg * playerDamageMult(), life, trail: st.pel > 1 ? 6 : 12, pierce: st.pierce, q: st.quiet });
    stats.shots++;
  }
  p.recoil = Math.min(RECOIL.max, p.recoil + kick * RECOIL.perKick);
  p.kickPx = Math.min(HANDLING.kick.max, (p.kickPx || 0) + kick * HANDLING.kick.px);
  if (!st.quiet) flashAt(mz.x, mz.y, p.face, st.loud > 1.25, st.flash);
  const ej = ejectOf('player', fr, p);
  if (!RACK[st.id]) casing(ej.x, ej.y, p.face, w.cls === 'SG');
  if (st.quiet) SFX.sup(); else SFX.shot(0, clamp((st.loud - 1) * 2.5, -0.4, 2));
  if (RACK[st.id]) { p.rack = { kind: RACK[st.id], t: -0.1, dur: Math.max(0.3, st.cd * 0.8), ev: false }; SFX.pump(); }
  shake = Math.max(shake, 0.7 * kick);
  if (p.stance === 'stand' && p.ground) p.vx -= p.face * 4 * kick;
  if (!st.quiet) {                                         // gunfire wakes up nearby enemies
    for (const e of enemies) if (!e.alert && !e.dead && Math.abs(e.x - p.x) < 190 * st.loud && e.x > camX - 20 && e.x < camX + VW + 20) wake(e);
  }
}

// ============================================================ ENEMIES ======
function enemyBox(e) {
  const h = e.stance === 'crouch' ? 38 : 50;
  return { x0: e.x - 7, x1: e.x + 7, y0: e.y - h, y1: e.y };
}
function grenadeThreat(e) {                             // nearest live player grenade whose blast would reach this soldier
  const E = GRENADE.enemy, reach = GRENADE.blast.player.radius + E.fleeMargin;
  let best = null, bd = reach;
  for (const g of grenades) {
    if (g.owner !== 'p' || g.dead) continue;
    const d = Math.abs(g.x - e.x);
    if (d < bd && Math.abs(g.y - e.y) < 60) { best = g; bd = d; }
  }
  return best;
}
function wantsToThrow(e, onScreen, ad) {
  const E = GRENADE.enemy, p = player;
  if (e.nades <= 0 || e.nadeCd > 0 || e.stance !== 'stand' || e.reload || e.trans || e.burst > 0 || e.hurtT > 0 || p.dead || !onScreen) return false;
  if (ad < E.throwMin || ad > E.throwMax) return false;
  if (!E.coverOnly) return true;
  const pb = playerBox();
  return boxes.some(b => segHitsBox(e.x, e.y - 30, (pb.x0 + pb.x1) / 2, (pb.y0 + pb.y1) / 2, b));
}
function throwEnemyNade(e) {
  const E = GRENADE.enemy, p = player;
  const fx = e.x + e.face * E.handX, fy = e.y - E.handY;
  const tx = p.x + rand(-E.aimError, E.aimError), tt = clamp(Math.abs(tx - fx) * E.flightPerPx, E.flightMin, E.flightMax);
  const gr = { x: fx, y: fy, vx: (tx - fx) / tt, vy: (GY - fy - 0.5 * GRENADE.gravity * tt * tt) / tt, fuse: tt + E.fuseAfterLand, rot: 0, owner: 'e', blastR: GRENADE.blast.enemy.radius };
  gr.land = predictBlast(gr); gr.fuse0 = gr.fuse; grenades.push(gr);
  e.nades--; e.nadeCd = rand(E.cdMin, E.cdMax); SFX.click();
}
function enemyFrame(e) {
  const m = META.enemy, F = (n, i) => { const a = anim(m, n); return a.from + clamp(i, 0, a.n - 1); };
  if (e.dead) { const dn = e.deathAnim || 'death'; return F(dn, Math.floor(e.deathT * 1000 / anim(m, dn).ms)); }
  if (e.trans) { const a = anim(m, 'stand2crouch'); let i = Math.floor(e.trans.t / e.trans.dur * a.n); if (e.trans.rev) i = a.n - 1 - i; return F('stand2crouch', i); }
  if (e.reload) { const a = anim(m, e.reload.name); return F(e.reload.name, Math.floor(e.reload.t / e.reload.dur * a.n)); }
  const since = time - e.shotT;
  if (e.stance === 'crouch') {
    if (since < 0.105) return F('firecrouch', Math.floor(since / 0.035));
    const a = anim(m, 'crouch'); return a.from + Math.floor((time + e.idleOff) * 1000 / a.ms) % a.n;
  }
  if (Math.abs(e.vx) > 3) { const a = anim(m, 'walk'); return a.from + (((Math.floor(e.phase * a.n) % a.n) + a.n) % a.n); }
  if (since < 0.105) return F('fire', Math.floor(since / 0.035));
  const a = anim(m, 'idle'); return a.from + Math.floor((time + e.idleOff) * 1000 / a.ms) % a.n;
}
function aimShot(fromX, fromY, owner, spd, err, dmg, key) {
  const p = player, st = playerStanceNow();
  const dr = hunkerDrop(), top = p.y - HEIGHT[st] + dr;
  let tx = p.x, ty = p.y - HEIGHT[st] * 0.55 + dr * 0.5;
  // shooters can only aim at what they can see: find cover close to the player on the shooter's side
  const dirS = sign(fromX - p.x);
  for (const b of boxes) {
    const near = dirS > 0 ? b.x - p.x : p.x - (b.x + b.w);
    if (near > -4 && near < 52 && (dirS > 0 ? b.x < fromX : b.x + b.w > fromX) && b.y < p.y) {
      if (b.y <= top + 2) { tx = dirS > 0 ? b.x + 2 : b.x + b.w - 2; ty = b.y + 3; }  // fully hidden: suppress the cover
      else { ty = (top + b.y) / 2; err *= 1.5; }                                      // only head/shoulders exposed
      break;
    }
  }
  let a = Math.atan2(ty - fromY, tx - fromX);
  const d = Math.hypot(tx - fromX, ty - fromY);
  a += rand(-err, err) * (0.6 + d / 300) + (st === 'prone' ? rand(-0.04, 0.03) : 0);
  // clamp near-horizontal so shots read as aimed fire
  const fwd = Math.cos(a) >= 0 ? 0 : Math.PI;
  let rel = a - fwd; while (rel > Math.PI) rel -= 2 * Math.PI; while (rel < -Math.PI) rel += 2 * Math.PI;
  rel = clamp(rel, -0.85, 0.85); a = fwd + rel;
  bullets.push({ x: fromX, y: fromY, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, owner, dmg, life: 1.4, trail: 9 });
}
function fireEnemy(e) {
  e.shotT = time;
  const fr = enemyFrame(e);
  const mz = muzzle('enemy', fr, e);
  aimShot(mz.x, mz.y, 'e', 400, (e.T.err + (e.burstShot || 0) * 0.04) * DIFF().enemyErr, e.T.dmg); e.burstShot = (e.burstShot || 0) + 1;
  const quiet = e.gun.att.muzzle === 'sup';
  if (!quiet) flashAt(mz.x, mz.y, e.face, false, e.gun.att.muzzle === 'fh' ? 0.4 : 1);
  const ej = ejectOf('enemy', fr, e); casing(ej.x, ej.y, e.face);
  if (quiet) SFX.sup(); else SFX.shot(Math.abs(e.x - player.x) + 120);
}
// =============================================================== BOSS ======
function bossBox() { return { x0: boss.x - 15, x1: boss.x + 15, y0: boss.y - 66, y1: boss.y }; }
function bossFrame() {
  const m = META.boss, b = boss, F = (n, i) => { const a = anim(m, n); return a.from + clamp(i, 0, a.n - 1); };
  if (b.dead) return F('death', Math.floor(b.deathT * 1000 / anim(m, 'death').ms));
  if (b.st === 'spin' || b.st === 'fire') return F('fire', Math.floor(b.spin) % 3);
  if (Math.abs(b.vx) > 2) { const a = anim(m, 'walk'); return a.from + (((Math.floor(b.phase * a.n) % a.n) + a.n) % a.n); }
  const a = anim(m, 'idle'); return a.from + Math.floor(time * 1000 / a.ms) % a.n;
}
// ============================================================ BULLETS ======
function inBox(x, y, b) { return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; }
function updateBullets(dt) {
  for (const bl of bullets) {
    const sp = Math.hypot(bl.vx, bl.vy);
    const n = Math.max(1, Math.ceil(sp * dt / 3));
    for (let i = 0; i < n && bl.life > 0; i++) {
      bl.x += bl.vx * dt / n; bl.y += bl.vy * dt / n;
      const gy = bl.lane ? GY : groundAt(bl.x); if (bl.y >= gy) { bl.life = 0; spark(bl.x, gy - 1); dust(bl.x, gy); break; }
      if (!bl.lane) for (const b of boxes) if (bl.x > b.x && bl.x < b.x + b.w && bl.y > b.y) { bl.life = 0; if (b.prop) coverImpact(b.prop, bl); else spark(bl.x, bl.y); if (Math.random() < 0.4) SFX.impact(); if (b.prop) hitProp(b.prop, bl); break; }
      if (bl.life <= 0) break;
      if (bl.owner === 'p') nearMissEnemies(bl); else if (!bl.supp && !player.dead) nearMissPlayer(bl);
      if (bl.owner === 'p') {
        for (const e of enemies) if (!e.dead && !(bl.hit && bl.hit.has(e)) && inBox(bl.x, bl.y, enemyBox(e))) {
          const eb = enemyBox(e), head = bl.y < eb.y0 + 11, dmg = bl.dmg * (head ? e.T.head : e.T.body);
          e.hp -= dmg; e.flash = 0.06; e.hurtT = 0.3; wake(e); stats.hits++;
          shove(e, sign(bl.vx), dmg); if (bl.heavy) hitStop(HANDLING.hitStop.heavy);
          if (e.hp > 0) hitMark(bl.x, bl.y, false);
          blood(bl.x, bl.y, sign(bl.vx)); SFX.flesh();
          if (head && dmg >= 1.4) parts.push({ kind: 'label', x: e.x, y: eb.y0 - 6, txt: 'HEADSHOT', life: 0.8 });
          if (e.hp <= 0) killEnemy(e, sign(bl.vx), { head, dist: Math.abs(player.x - e.x) });
          if (bl.pierce > 0) { bl.pierce--; bl.dmg *= 0.75; (bl.hit = bl.hit || new Set()).add(e); } else bl.life = 0;
          break;
        }
        if (bl.life > 0 && boss.active && !boss.dead && !(bl.hit && bl.hit.has('boss')) && inBox(bl.x, bl.y, bossBox())) {
          hurtBoss(bl.dmg); stats.hits++; spark(bl.x, bl.y); SFX.impact(); hitMark(bl.x, bl.y, false);
          if (bl.pierce > 0) { bl.pierce--; bl.dmg *= 0.75; (bl.hit = bl.hit || new Set()).add('boss'); } else bl.life = 0;
        }
      } else if (!player.dead && inBox(bl.x, bl.y, playerBox())) {
        bl.life = 0; damagePlayer(bl.dmg, sign(bl.vx));
      }
    }
    bl.life -= dt;
  }
  bullets = bullets.filter(b => b.life > 0 && b.x > camX - 60 && b.x < camX + VWZ + 60);
}
function stepGrenade(g, dt) {                             // shared by real grenades and the aim preview
  const oy = g.y, B = GRENADE.wallBounce, F = GRENADE.floorDamp;
  g.vy += GRENADE.gravity * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.rot += dt * 14; g.fuse -= dt;
  for (const b of boxes) if (g.y > b.y + 3 && g.x > b.x && g.x < b.x + b.w && g.y < GY - 1 && !g.bnc) { g.vx *= B.vx; g.bnc = B.lock; }   // bounce off crate sides
  if (g.bnc) g.bnc = Math.max(0, g.bnc - dt);
  const fl = supportY(g.x, 0, oy) - 2;
  if (g.y >= fl) {
    g.y = fl;
    if (g.vy > F.minBounceVy) { g.vy *= F.vy; g.vx *= F.vx; g.landed = true; return 'bounce'; }
    g.vy = 0; g.vx *= F.rest; g.landed = true;
  }
  return null;
}
function updateGrenades(dt) {
  for (const g of grenades) {
    if (stepGrenade(g, dt) === 'bounce') SFX.clink();
    if (g.fuse <= 0) { g.dead = true; if (g.owner === 'p') explode(g.x, g.y + 2, GRENADE.blast.player.radius, GRENADE.blast.player.damage, 'player'); else { const B = g.owner === 'e' ? GRENADE.blast.enemy : GRENADE.blast.boss; explode(g.x, GY, B.radius, B.damage); } }
  }
  grenades = grenades.filter(g => !g.dead);
}
function predictBlast(g) {                               // where a grenade will be when its fuse runs out (same physics as the real one)
  const c = { x: g.x, y: g.y, vx: g.vx, vy: g.vy, fuse: g.fuse, rot: 0 };
  for (let n = 0; c.fuse > 0 && n < 600; n++) stepGrenade(c, GRENADE.preview.step);
  return c.x;
}
function drawBlastMarker(g) {                             // dashed ground ring at the blast radius, filling in as the fuse burns
  const M = GRENADE.marker, R = g.blastR, rx = Math.round(R), ry = Math.round(R * M.squash);
  const cx = Math.floor(g.land) - camI, cy = GY - 1, k = 1 - Math.max(0, g.fuse) / g.fuse0;
  const blink = g.fuse < M.blinkFuse && Math.floor(g.fuse * M.blinkRate) % 2 === 0;
  const [r, gg, b] = M.color, col = a => `rgba(${r},${gg},${b},${a})`;
  if (cx + rx < 0 || cx - rx > VW) return;
  ctx.fillStyle = col(M.fillAlpha * (blink ? 2 : 1));
  const fr = Math.max(1, Math.round(rx * k)), fy = Math.max(1, Math.round(ry * k));
  for (let y = -fy; y <= fy; y++) { const w = Math.round(fr * Math.sqrt(1 - (y * y) / (fy * fy))); ctx.fillRect(cx - w, cy + y, w * 2 + 1, 1); }
  ctx.fillStyle = col(blink ? 1 : M.ringAlpha);
  const steps = Math.round(2 * Math.PI * rx / M.step);
  for (let i = 0; i < steps; i += 2) { const a = i / steps * Math.PI * 2; ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1); }
  ctx.fillRect(cx, cy - 1, 1, 3); ctx.fillRect(cx - 1, cy, 3, 1);
}
function nadePreview() {                                  // dotted arc up to the first landing
  const g = makeNade(player.nadeAim), pts = [], P = GRENADE.preview;
  for (let t = 0, i = 0; t < P.maxTime; t += P.step, i++) {
    stepGrenade(g, P.step);
    if (i % P.dots === 0) pts.push({ x: g.x, y: g.y });
    if (g.landed) return { pts, end: { x: g.x, y: g.y } };
  }
  return { pts, end: null };
}
function updatePickups(dt) {
  for (const k of pickups) {
    k.t += dt; k.vy += 600 * dt; k.y += k.vy * dt;
    if (k.y >= groundAt(k.x)) { k.y = groundAt(k.x); k.vy = 0; }
    if (!player.dead && Math.abs(k.x - player.x) < 14 && k.t > 0.4) {
      k.dead = true; SFX.pickup();
      const txt = applyPickup(k);
      parts.push({ kind: 'label', x: k.x, y: GY - 30, txt, life: 1.2 });
    }
  }
  pickups = pickups.filter(k => !k.dead);
}
function updateParts(dt) {
  for (const q of parts) {
    if (q.kind === 'fx') { q.t += dt * 1000; if (q.vx) q.x += q.vx * dt; if (q.t >= q.ms * q.n) q.dead = true; continue; }
    if (q.kind === 'muzzle' || q.kind === 'label' || q.kind === 'hitm') { q.life -= dt; if (q.kind === 'label') q.y -= 14 * dt; if (q.life <= 0) q.dead = true; continue; }
    q.life -= dt; if (q.life <= 0) { q.dead = true; continue; }
    if (q.resting) continue;
    q.vy += (q.g || 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.rot !== undefined) q.rot += q.vx * dt * 0.6;
    const floor = supportY(q.x, 0, q.y - q.vy * dt) - (q.kind === 'mag' ? 1 : 0);
    if (q.y >= floor) {
      q.y = floor;
      if (q.kind === 'casing' || q.kind === 'mag') {
        if (Math.abs(q.vy) > 40 && q.bounces < 3) { q.vy *= -0.35; q.vx *= 0.55; q.bounces++; if (q.kind === 'casing') SFX.clink(); else SFX.impact(); }
        else { q.vy = 0; q.vx = 0; q.resting = true; }
      } else if (q.stick) { q.vy = 0; q.vx = 0; q.resting = true; q.life = Math.min(q.life, 1.5); }
      else q.dead = true;
    }
  }
  parts = parts.filter(q => !q.dead);
  if (parts.length > 500) parts.splice(0, parts.length - 500);
  for (const l of lights) l.life -= dt;
  expFlash = Math.max(0, expFlash - dt * 5);
  lights = lights.filter(l => l.life > 0);
}

// ========================================================== ATMOSPHERE =====
const ASH = Array.from({ length: 70 }, () => ({ x: Math.random() * VW, y: Math.random() * VH, d: rand(0.3, 1.2), ember: Math.random() < 0.12, s: Math.random() * 6 }));
const PLUMES = [{ x: 170 }, { x: 520 }, { x: 790 }];   // in mid-layer space (period 960)
let smoke = [];
let hazeCanvas = null, vignette = null;
function buildOverlays() {
  hazeCanvas = document.createElement('canvas'); hazeCanvas.width = VW; hazeCanvas.height = VH;
  const h = hazeCanvas.getContext('2d');
  for (let y = 110; y < GY + 4; y++) {
    const t = (y - 110) / (GY - 110);
    h.fillStyle = `rgba(190,120,90,${(0.05 + 0.2 * t * t).toFixed(3)})`; h.fillRect(0, y, VW, 1);
  }
  vignette = document.createElement('canvas'); vignette.width = VW; vignette.height = VH;
  const v = vignette.getContext('2d');
  const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  v.fillStyle = '#05060a';
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
    const dx = (x - VW / 2) / (VW / 2), dy = (y - VH / 2) / (VH / 2);
    const d = Math.sqrt(dx * dx * 0.55 + dy * dy) - 0.92;
    if (d > 0 && d * 1.6 > (B[y % 4][x % 4] + 0.5) / 16) v.fillRect(x, y, 1, 1);
  }
}
function updateAtmos(dt, camDelta) {
  for (const a of ASH) {
    a.x -= camDelta * a.d - (8 + 6 * a.d) * dt; a.y += (5 + 7 * a.d) * dt; a.s += dt;
    a.x += Math.sin(a.s) * 4 * dt;
    if (a.x < -2) a.x += VW + 4; if (a.x > VW + 2) a.x -= VW + 4; if (a.y > VH) { a.y = -2; a.x = Math.random() * VW; }
  }
  for (const p of PLUMES) if (Math.random() < dt * 4) smoke.push({ x: p.x + rand(-3, 3), y: 0, r: rand(2, 4), life: 0, max: rand(5, 8), vx: rand(5, 9) });
  for (const s of smoke) { s.life += dt; s.y -= 9 * dt; s.x += s.vx * dt; s.r += dt * 2.2; }
  smoke = smoke.filter(s => s.life < s.max);
}

// ============================================================== RENDER =====
let camI = 0;
function layer(img, par, y) {
  const w = img.width;
  let off = Math.floor(camX * par) % w; if (off < 0) off += w;
  for (let x = -off; x < VWZ + 2; x += w) ctx.drawImage(img, x, y);
}
function drawWorld() {
  camI = Math.floor(camX);
  ctx.setTransform(1, 0, 0, 1, 0, -ZY);
  if (ZY < 0) { ctx.fillStyle = SKY_TOP(); ctx.fillRect(0, ZY, VWZ + 2, -ZY + 1); }
  for (let x = 0; x < VWZ + 2; x += IMG.sky.width) ctx.drawImage(IMG.sky, x, 0);
  layer(IMG.far, 0.08, GY - 170);
  ctx.fillStyle = '#3a3443'; ctx.fillRect(0, GY - 41, VWZ + 2, 41);
  // smoke plumes behind the ruins layer
  const midOff = camX * 0.3;
  for (const s of smoke) {
    const a = Math.min(1, s.life / 1.2) * (1 - s.life / s.max);
    let x = s.x - midOff; x = ((x % 960) + 960) % 960; if (x > VWZ + 40) x -= 960;
    ctx.fillStyle = `rgba(28,24,26,${(0.55 * a).toFixed(3)})`;
    disc(ctx, x, GY - 70 + s.y, s.r);
  }
  layer(IMG.mid, 0.3, GY - 168);
  for (let x = 0; x < VWZ + 2; x += VW) ctx.drawImage(hazeCanvas, x, 0);
  layer(IMG.near, 0.62, GY - 136);
  // ground
  if (state === 'play' || state === 'dead') drawWarBack();
  layer(IMG.ground, 1, GY - 6);
  drawPits();
  // props
  for (const p of props) {
    const x = Math.floor(p.x) - camI; if (x < -70 || x > VWZ + 10) continue;
    if (IMG[p.type]) ctx.drawImage(IMG[p.type], x, p.y);
  }
  drawPropExtras();
  drawPlats(); drawSpProps();
  // pickups
  for (const k of pickups) {
    const x = Math.floor(k.x) - camI, y = Math.floor(k.y);
    if (k.type === 'ammo') {
      ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 6, y - 8, 12, 8);
      ctx.fillStyle = '#3c4428'; ctx.fillRect(x - 5, y - 7, 10, 6); ctx.fillStyle = '#5a663a'; ctx.fillRect(x - 5, y - 7, 10, 1);
      ctx.fillStyle = '#c9a24a'; ctx.fillRect(x - 3, y - 5, 6, 2);
    } else if (k.type === 'nade') {
      ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 4, y - 9, 9, 9); ctx.fillStyle = '#3f4a2a'; ctx.fillRect(x - 3, y - 7, 7, 7);
      ctx.fillStyle = '#5a6a3a'; ctx.fillRect(x - 3, y - 7, 2, 7); ctx.fillStyle = '#8a8a82'; ctx.fillRect(x - 1, y - 10, 3, 2);
    } else if (k.type === 'armor' || k.type === 'boost') { drawExtraPickup(k, x, y);
    } else {
      ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 6, y - 9, 12, 9);
      ctx.fillStyle = '#d8d4c8'; ctx.fillRect(x - 5, y - 8, 10, 7);
      ctx.fillStyle = '#b02a20'; ctx.fillRect(x - 1, y - 7, 2, 5); ctx.fillRect(x - 3, y - 5, 6, 1);
    }
    if (Math.floor(time * 3) % 2) { ctx.fillStyle = 'rgba(255,240,180,.5)'; ctx.fillRect(x - 6, y - 10, 12, 1); }
  }
  // resting debris (casings, mags, blood) under characters
  drawParts(true);
  // dead enemies first, then living
  const order = enemies.slice().sort((a, b) => (b.dead ? 1 : 0) - (a.dead ? 1 : 0));
  for (const e of order) {
    const x = Math.floor(e.x) - camI; if (x < -60 || x > VWZ + 60) continue;
    shadow(x, e.y, 9);
    const fr = enemyFrame(e);
    const fade = e.dead && e.deathT > 25 ? Math.max(0, 1 - (e.deathT - 25) / 3) : 1;
    drawChar(ctx, 'enemy', fr, x, e.y, e.face, false, fade, e.gun, e.T.tint ? e.type : undefined);
    if (e.flash > 0) drawChar(ctx, 'enemy', fr, x, e.y, e.face, true, 0.75);
  }
  if (boss.active || boss.dead) {
    const x = Math.floor(boss.x) - camI; shadow(x, boss.y, 16);
    const fr = bossFrame();
    drawChar(ctx, 'boss', fr, x, boss.y, boss.face, false, boss.dead && boss.deathT > 3 ? Math.max(0, 1 - (boss.deathT - 3)) : 1, { mini: Math.floor(boss.spin) });
    if (boss.flash > 0) drawChar(ctx, 'boss', fr, x, boss.y, boss.face, true, 0.7);
  }
  drawVehicles();
  // player
  if (!player.veh && !player.lane) drawPlayerSprite();
  for (const g of grenades) if (g.land !== undefined) drawBlastMarker(g);
  drawShells();
  drawSystemsWorld();
  // grenade aim arc + charge meter
  if (player.nadeAim !== null && !player.dead) {
    const pv = nadePreview(), pc = player.nadeAim;
    pv.pts.forEach((q, i) => { ctx.fillStyle = `rgba(255,236,170,${(0.9 - i / (pv.pts.length + 2) * 0.6).toFixed(2)})`; ctx.fillRect(Math.floor(q.x) - camI, Math.floor(q.y), 2, 2); ctx.fillStyle = 'rgba(11,10,7,.5)'; ctx.fillRect(Math.floor(q.x) - camI, Math.floor(q.y) + 2, 2, 1); });
    if (pv.end) {
      const ex = Math.floor(pv.end.x) - camI, ey = Math.floor(pv.end.y);
      ctx.fillStyle = '#ffec9a'; ctx.fillRect(ex - 3, ey + 1, 7, 1); ctx.fillRect(ex - 1, ey + 2, 3, 1);
    }
    const bx = Math.floor(player.x) - camI - 10, by = Math.floor(player.y) - HEIGHT[playerStanceNow()] - 10;
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(bx - 1, by - 1, 22, 5);
    ctx.fillStyle = '#2c331f'; ctx.fillRect(bx, by, 20, 3);
    ctx.fillStyle = pc >= 1 ? '#ff7a40' : '#ffd070'; ctx.fillRect(bx, by, Math.round(20 * pc), 3);
  }
  // grenades
  for (const g of grenades) {
    const x = Math.floor(g.x) - camI, y = Math.floor(g.y);
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 2, y - 2, 5, 5); ctx.fillStyle = '#3a4228'; ctx.fillRect(x - 1, y - 1, 3, 3);
    if (Math.floor(g.fuse * 10) % 2) { ctx.fillStyle = '#ff5030'; ctx.fillRect(x, y - 2, 1, 1); }
  }
  // bullets as tracers
  for (const b of bullets) {
    const sp = Math.hypot(b.vx, b.vy), ux = b.vx / sp, uy = b.vy / sp;
    const x = b.x - camI, y = b.y;
    const pl = b.owner === 'p';
    ctx.fillStyle = pl ? (b.q ? 'rgba(255,210,120,.2)' : 'rgba(255,210,120,.45)') : 'rgba(255,110,60,.45)';
    pline(ctx, x - ux * b.trail, y - uy * b.trail, x - ux * 4, y - uy * 4);
    ctx.fillStyle = pl ? '#fff2c0' : '#ffb080';
    pline(ctx, x - ux * 4, y - uy * 4, x, y);
  }
  drawWorldOver();
  drawParts(false);
  if (state === 'play' || state === 'dead') drawWarFront();
  drawNight();
  // lighting (additive, stepped rings so it stays pixel-crisp)
  ctx.globalCompositeOperation = 'lighter';
  if (player.gst && player.gst.light && !player.dead) {          // tactical light: stepped cone in front of the muzzle
    const o = aimInfo(), dx = Math.cos(o.a), dy = Math.sin(o.a);
    ctx.fillStyle = '#ffe6a8';
    for (let L = 0; L < 3; L++) {
      ctx.globalAlpha = 0.028;
      for (let d = 0; d < 150 - L * 30; d += 3) {
        const half = 2 + d * (0.17 - L * 0.04);
        ctx.fillRect(Math.round(o.x + dx * d - camI), Math.round(o.y + dy * d - half), 3, Math.round(half * 2));
      }
    }
    const hitPt = traceBeam(o, 150);
    ctx.fillStyle = '#ffe6a8';
    ctx.globalAlpha = 0.07; ctx.fillRect(Math.round(hitPt.x - camI) - 6, Math.round(hitPt.y) - 5, 12, 10);
    ctx.globalAlpha = 0.10; ctx.fillRect(Math.round(hitPt.x - camI) - 3, Math.round(hitPt.y) - 3, 6, 6);
    ctx.globalAlpha = 1;
  }
  for (const l of lights) {
    const k = l.life / l.max;
    const x = l.x - camI;
    ctx.fillStyle = l.col;
    ctx.globalAlpha = 0.05 * k; disc(ctx, x, l.y, l.r);
    ctx.globalAlpha = 0.07 * k; disc(ctx, x, l.y, l.r * 0.62);
    ctx.globalAlpha = 0.10 * k; disc(ctx, x, l.y, l.r * 0.3);
    if (l.gy !== undefined && l.gy - l.y < l.r) {                // flat pool of light on the ground beneath
      const w = l.r * Math.sqrt(Math.max(0, 1 - Math.pow((l.gy - l.y) / l.r, 2)));
      for (let r = 0; r < 3; r++) { ctx.globalAlpha = 0.05 * k; ctx.fillRect(Math.round(x - w * (1 - r * 0.28)), Math.round(l.gy) - 2 + r, Math.round(2 * w * (1 - r * 0.28)), 3 - r); }
    }
    if (l.cone) {                                                // flash throws a stepped wedge forward
      ctx.globalAlpha = 0.045 * k;
      for (let d = 0; d < l.r * 1.5; d += 3) { const half = 1 + d * 0.22; ctx.fillRect(Math.round(x + l.cone * d - (l.cone < 0 ? 3 : 0)), Math.round(l.y - half), 3, Math.round(half * 2)); }
    }
  }
  for (const g of grenades) if (Math.floor(g.fuse * 10) % 2) { ctx.fillStyle = '#ff4020'; ctx.globalAlpha = 0.13; disc(ctx, Math.floor(g.x) - camI, g.y - 1, 8); ctx.globalAlpha = 0.2; disc(ctx, Math.floor(g.x) - camI, g.y - 1, 3); }
  if (expFlash > 0) { ctx.fillStyle = '#ffe0b0'; ctx.globalAlpha = expFlash * 0.4; ctx.fillRect(0, ZY, VWZ, VHZ); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // foreground weeds (parallax > 1, dark)
  layer(IMG.weeds, 1.25, VHZ - 26);
  // ash & embers
  for (const a of ASH) {
    ctx.fillStyle = a.ember ? (Math.sin(a.s * 7) > 0 ? '#ffa050' : '#c05a30') : (a.d > 0.9 ? '#8a817a' : '#5e5753');
    ctx.fillRect(Math.floor(a.x), Math.floor(a.y), a.d > 1.05 ? 2 : 1, 1);
  }
  drawWeatherFront();
  ctx.drawImage(vignette, 0, ZY, VWZ + 2, VHZ);
}
function traceBeam(o, maxD) {                                       // where a ray from the muzzle first hits something
  const dx = Math.cos(o.a), dy = Math.sin(o.a);
  let x = o.x, y = o.y;
  for (let d = 3; d < maxD; d += 2) {
    x = o.x + dx * d; y = o.y + dy * d;
    if (y >= groundAt(x)) break;
    let stop = false;
    for (const b of boxes) if (x > b.x && x < b.x + b.w && y > b.y) { stop = true; break; }
    if (!stop) for (const e of enemies) if (!e.dead && inBox(x, y, enemyBox(e))) { stop = true; break; }
    if (!stop && boss.active && !boss.dead && inBox(x, y, bossBox())) stop = true;
    if (stop) break;
  }
  return { x, y };
}
function drawLaser() {
  const o = aimInfo(), dx = Math.cos(o.a), dy = Math.sin(o.a);
  let x = o.x, y = o.y, stop = false;
  for (let d = 3; d < 260 && !stop; d += 1) {
    x = o.x + dx * d; y = o.y + dy * d;
    if (y >= groundAt(x)) stop = true;
    for (const b of boxes) if (!stop && x > b.x && x < b.x + b.w && y > b.y) stop = true;
    for (const e of enemies) if (!stop && !e.dead && inBox(x, y, enemyBox(e))) stop = true;
    if (!stop && boss.active && !boss.dead && inBox(x, y, bossBox())) stop = true;
    if (!stop && d % 5 === 0) { ctx.fillStyle = 'rgba(255,70,50,.6)'; ctx.fillRect(Math.round(x - camI), Math.round(y), 1, 1); }
  }
  ctx.fillStyle = '#ff7a5a'; ctx.fillRect(Math.round(x - camI) - 1, Math.round(y) - 1, 2, 2);
}
function drawPlayerSprite() {
  const p = player, x = Math.floor(p.x) - camI;
  const sy = supportY(p.x, 6, p.y, p.lane && !p.laneHop); shadow(x, sy, playerStanceNow() === 'prone' ? 18 : 8, p.ground ? 1 : clamp(1 - (sy - p.y) / 60, 0.2, 1));
  const fr = playerFrame();
  heldKick = p.kickPx || 0;
  const sw = p.swapT > 0 ? Math.sin(Math.PI * (1 - p.swapT / 0.4)) : 0;
  heldTilt = -(p.kickPx || 0) * 0.03 + sw * 0.45 + aimPitch; heldDy = sw * 3 + (p.land > 0 ? p.land * 8 : 0);
  drawChar(ctx, 'player', fr, x, Math.floor(p.y), p.face, false, undefined, p.gun); heldKick = 0; heldTilt = 0; heldDy = 0;
  if (!p.dead && p.ground && (p.nadeAim !== null || (p.throwAnim && p.throwAnim.t / p.throwAnim.dur < THROW_REL))) {   // grenade in the throwing hand
    const f = META.player.frames[fr], pt = framePoint('player', fr, p, f.hx, f.hy), gx = Math.round(pt.x) - camI, gy = Math.round(pt.y);
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(gx - 2, gy - 3, 4, 5); ctx.fillStyle = '#4a5530'; ctx.fillRect(gx - 1, gy - 2, 2, 3);
    ctx.fillStyle = '#7a8450'; ctx.fillRect(gx - 1, gy - 2, 1, 1); ctx.fillStyle = '#c9a24a'; ctx.fillRect(gx, gy - 4, 1, 1);
  }
  if (p.gst.laser && !p.dead && state === 'play') drawLaser();
  if (p.noDmg < 0.06 && !p.dead) drawChar(ctx, 'player', fr, x, Math.floor(p.y), p.face, true, 0.6);
}
function shadow(x, y, w, a = 1) {
  ctx.fillStyle = `rgba(10,8,6,${(0.35 * a).toFixed(2)})`;
  ctx.fillRect(x - w, y - 1, w * 2, 2); ctx.fillRect(x - w + 2, y - 2, w * 2 - 4, 1);
}
function drawParts(resting) {
  for (const q of parts) {
    const isRest = !!q.resting;
    if (resting !== isRest && q.kind !== 'fx' && q.kind !== 'muzzle' && q.kind !== 'label' && q.kind !== 'hitm') continue;
    if (resting && (q.kind === 'fx' || q.kind === 'muzzle' || q.kind === 'label' || q.kind === 'hitm')) continue;
    const x = Math.floor(q.x) - camI, y = Math.floor(q.y);
    if (q.kind === 'fx') {
      const f = Math.min(q.n - 1, Math.floor(q.t / q.ms)), img = IMG[q.img];
      ctx.drawImage(img, f * q.fw, 0, q.fw, img.height, x, y, q.fw, img.height);
    } else if (q.kind === 'muzzle') {
      const img = IMG.muzzle, sc = q.sc || 1;
      if (q.dir > 0) ctx.drawImage(img, q.f * 24, 0, 24, 16, x, y - 8 * sc, 24 * sc, 16 * sc);
      else { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(img, q.f * 24, 0, 24, 16, 0, y - 8 * sc, 24 * sc, 16 * sc); ctx.restore(); }
    } else if (q.kind === 'casing') {
      const r = Math.floor(q.rot * 3) % 2;
      if (q.shell) { ctx.fillStyle = '#b8301f'; ctx.fillRect(x, y - 2, r ? 2 : 3, r ? 3 : 2); ctx.fillStyle = '#c9a24a'; ctx.fillRect(x, y - 2, 1, r ? 1 : 2); }
      else { ctx.fillStyle = '#c9a24a'; ctx.fillRect(x, y - 1, r ? 1 : 2, r ? 2 : 1); }
    } else if (q.kind === 'mag') {
      const it = META.weapons.items[q.spr], mi = META.weapons.mags[q.spr];
      if (it) {
        ctx.save(); ctx.translate(x, y - (q.resting ? 2 : 4));
        ctx.rotate(q.resting ? Math.PI / 2 : q.rot * 0.9);
        ctx.drawImage(IMG.wa, it.x, it.y, it.w, it.h, -Math.round(mi.gx), -Math.round(mi.gy), it.w, it.h);
        ctx.restore();
      }
    } else if (q.kind === 'px') {
      ctx.fillStyle = q.col; ctx.fillRect(x, y, 1, 1);
    } else if (q.kind === 'hitm') {
      const sz = q.kill ? FEEDBACK.killSize : FEEDBACK.hitSize;
      ctx.globalAlpha = Math.min(1, q.life / q.max * 1.6); ctx.fillStyle = q.kill ? '#ff5a40' : '#ffffff';
      for (let i = 2; i <= sz; i++) { ctx.fillRect(x + i, y + i, 1, 1); ctx.fillRect(x - i, y + i, 1, 1); ctx.fillRect(x + i, y - i, 1, 1); ctx.fillRect(x - i, y - i, 1, 1); }
      ctx.globalAlpha = 1;
    } else if (q.kind === 'label') {
      const w = textW(q.txt); text(ctx, q.txt, x - (w >> 1), y, '#e8e0b0', 1, '#0b0a07');
    }
  }
}

// ================================================================= HUD =====
function drawHUD() {
  hctx.clearRect(0, 0, VW, VH);
  const p = player;
  if (hurtFlash > 0) {
    hctx.fillStyle = `rgba(150,10,5,${(hurtFlash * 0.9).toFixed(2)})`;
    hctx.fillRect(0, 0, VW, 3); hctx.fillRect(0, VH - 3, VW, 3); hctx.fillRect(0, 0, 3, VH); hctx.fillRect(VW - 3, 0, 3, VH);
  }
  if (p.hp < 35 && !p.dead) {
    const a = (0.12 + 0.08 * Math.sin(time * 6)) * (1 - p.hp / 35);
    hctx.fillStyle = `rgba(120,0,0,${a.toFixed(3)})`; hctx.fillRect(0, 0, VW, VH);
  }
  if (state === 'title') return drawTitle();
  if (state === 'loadout' || state === 'gear') return uiDraw();
  // health
  const hx = TOUCH ? VW / 2 - 118 : 10, hy = VH - 18;
  text(hctx, 'HP', hx, hy, '#c8c0a8');
  hctx.fillStyle = '#0b0a07'; hctx.fillRect(hx + 11, hy - 1, 62, 7);
  const segs = 20, lit = Math.ceil(p.hp / p.hpMax * segs);
  for (let i = 0; i < segs; i++) {
    hctx.fillStyle = i < lit ? (p.hp / p.hpMax > 0.6 ? '#7a9a3a' : p.hp / p.hpMax > 0.3 ? '#c8a03a' : '#c83a2a') : '#2a2620';
    hctx.fillRect(hx + 12 + i * 3, hy, 2, 5);
  }
  // ammo
  const ax = TOUCH ? VW / 2 + 118 : VW - 12;
  const magS = String(p.mag).padStart(2, '0');
  text(hctx, magS, ax - 62, VH - 22, p.mag <= 5 ? '#e05a3a' : '#e8e0c8', 2);
  text(hctx, '/' + p.reserve, ax - 36, VH - 16, '#9a927c');
  const gs = p.gst, pips = Math.min(30, gs.mag), litP = Math.ceil(p.mag / gs.mag * pips);
  for (let i = 0; i < pips; i++) {
    hctx.fillStyle = i < litP ? '#c9a24a' : '#2e2a22';
    hctx.fillRect(ax - 61 + i * 2, VH - 9, 1, 3);
  }
  const gl = gs.name + (gs.quiet ? ' [SUPP]' : '');
  text(hctx, gl, ax - textW(gl), VH - 38, '#e8d8b0');
  const sl2 = (gs.mode === 'auto' ? 'AUTO' : 'SEMI') + '   FRAG ' + p.nades;
  text(hctx, sl2, ax - textW(sl2), VH - 30, '#8a8478');
  const stance = p.dead ? '' : playerStanceNow() === 'air' ? 'AIRBORNE' : (p.trans ? p.trans.to : p.stance) === 'stand' ? 'STANDING' : (p.trans ? p.trans.to : p.stance) === 'crouch' ? 'CROUCHED' : 'PRONE';
  if (!TOUCH) text(hctx, stance, ax - 62 - textW(stance) - 8, VH - 16, '#7e786a');
  else text(hctx, stance, VW / 2 - textW(stance) / 2, VH - 30, '#7e786a');
  if (p.reload) text(hctx, 'RELOADING', VW / 2 - textW('RELOADING') / 2, VH - 40, '#e8e0c8');
  else if (p.mag === 0 && p.reserve === 0) text(hctx, 'NO AMMO', VW / 2 - textW('NO AMMO') / 2, VH - 40, '#e05a3a');
  else if (p.mag <= 6 && Math.floor(time * 3) % 2) { const t = TOUCH ? 'TAP RLD' : 'R  RELOAD'; text(hctx, t, VW / 2 - textW(t) / 2, VH - 40, '#e0b05a'); }
  // kills / objective
  text(hctx, 'KILLS ' + stats.kills, TOUCH ? 30 : 10, 8, '#c8c0a8');
  const prog = clamp(p.x / ARENA_L, 0, 1);
  hctx.fillStyle = '#0b0a07'; hctx.fillRect(VW - 112, 8, 102, 5);
  hctx.fillStyle = '#2a2620'; hctx.fillRect(VW - 111, 9, 100, 3);
  hctx.fillStyle = '#9ab04a'; hctx.fillRect(VW - 111, 9, Math.round(100 * prog), 3);
  text(hctx, 'ADVANCE', VW - 112 - textW('ADVANCE') - 6, 8, '#7e786a');
  // boss
  if (boss.active && !boss.dead) {
    const w = 200, x = VW / 2 - w / 2;
    text(hctx, 'HEAVY GUNNER', VW / 2 - textW('HEAVY GUNNER') / 2, 20, '#e07050');
    hctx.fillStyle = '#0b0a07'; hctx.fillRect(x - 1, 28, w + 2, 6);
    hctx.fillStyle = '#3a1410'; hctx.fillRect(x, 29, w, 4);
    hctx.fillStyle = boss.hp < boss.max / 2 ? '#e0602a' : '#c83a2a'; hctx.fillRect(x, 29, Math.round(w * boss.hp / boss.max), 4);
    hctx.fillStyle = 'rgba(255,255,255,.25)'; hctx.fillRect(x, 29, Math.round(w * boss.hp / boss.max), 1);
  }
  if (msgT > 0) {
    const s = 'CONTACT - HEAVY GUNNER', a = Math.min(1, msgT);
    hctx.globalAlpha = a; text(hctx, s, VW / 2 - textW(s, 2) / 2, 60, '#e8c080', 2); hctx.globalAlpha = 1;
  }
  if (controlsShowing()) {
    hctx.globalAlpha = clamp(MSG.controlsSecs - (time - stats.start), 0, 1);
    const lines = TOUCH ? ['LEFT THUMB - DRAG TO MOVE, PUSH FAR TO SPRINT', 'RIGHT THUMB - FIRE  JUMP  CROUCH  PRONE  RELOAD', 'SWAP GUN  -  NADE  -  GEAR (CHANGE ATTACHMENTS)']
      : ['A D MOVE   SHIFT SPRINT   SPACE JUMP', 'S CROUCH / SLIDE   C PRONE   J FIRE   R RELOAD', 'Q SWAP   HOLD G GRENADE   B STEADY   TAB GEAR   ESC PAUSE'];
    lines.forEach((l, i) => text(hctx, l, VW / 2 - textW(l) / 2, 46 + i * 9, '#d8d0b8'));
    hctx.globalAlpha = 1;
  }
  drawSystemsHUD();
  if (state === 'dead' || state === 'win') drawEnd();
  else if (state === 'pause') drawPause();
  else if (state === 'keys') drawKeys();
  else if (state === 'stage') drawStage();
}
function drawTitle() {
  hctx.fillStyle = 'rgba(6,6,8,.45)'; hctx.fillRect(0, 0, VW, VH);
  text(hctx, 'FRONTLINE', VW / 2 - textW('FRONTLINE', 5) / 2, 52, '#e8d8b0', 5, '#1a120c');
  text(hctx, 'OPERATION DUSKFALL', VW / 2 - textW('OPERATION DUSKFALL', 2) / 2, 92, '#c07a50', 2);
  const lines = TOUCH ? [
    ['LEFT THUMB', 'DRAG TO MOVE'], ['PUSH FAR', 'SPRINT'], ['FIRE', 'HOLD TO SHOOT'], ['JUMP', 'JUMP / STAND UP'],
    ['CRCH', 'CROUCH / STAND'], ['PRONE', 'GO PRONE'], ['RLD', 'RELOAD'], ['SWAP', 'SWITCH WEAPON'], ['NADE', 'HOLD TO AIM, RELEASE TO THROW'], ['GEAR', 'CHANGE ATTACHMENTS'],
  ] : [
    ['A / D', 'MOVE'], ['SHIFT', 'SPRINT'], ['SPACE', 'JUMP'], ['S', 'CROUCH / STAND'],
    ['C', 'GO PRONE'], ['J OR CLICK', 'FIRE'], ['R', 'RELOAD'], ['Q', 'SWAP WEAPON'], ['G', 'THROW FRAG'], ['TAB', 'FIELD GEAR'], ['F / M', 'FULLSCREEN / MUTE'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 108 + i * 9;
    text(hctx, k, VW / 2 - 8 - textW(k), y, '#e0b05a'); text(hctx, v, VW / 2 + 8, y, '#c8c0a8');
  });
  if (Math.floor(time * 2) % 2) { const t = TOUCH ? 'TAP FOR LOADOUT' : 'PRESS ENTER FOR LOADOUT'; text(hctx, t, VW / 2 - textW(t, 2) / 2, 222, '#ffffff', 2); }
}
// ================================================================ LOOP =====
let last = 0;
function frame(ts) {
  const dt = Math.min(1 / 30, (ts - last) / 1000 || 0); last = ts;
  if (!window.__manual) {
    if (isPortrait()) { for (const k in K) K[k] = false; }   // paused until the phone is turned sideways
    else if (hitStopT > 0) hitStopT -= dt;                   // freeze-frame
    else step(dt * slowFactor(dt));
    present();
  }
  requestAnimationFrame(frame);
}
function step(dt) {
  if (state === 'stage') { stageStep(dt); for (const c in P) delete P[c]; return; }
  if (state === 'pause' || state === 'keys') { pauseStep(); for (const c in P) delete P[c]; return; }
  time += dt;
  if (actHit('mute')) muted = !muted;
  const prevCam = camX;
  if (state === 'title') {
    if (hit('Enter', 'Space')) uiOpen('loadout');
  } else if (state === 'loadout' || state === 'gear') {
    uiStep(dt);                                           // world is paused while choosing gear
    for (const c in P) delete P[c];
    return;
  } else {
    if (state === 'play' && !player.dead && actHit('pause')) { openPause(); for (const c in P) delete P[c]; return; }
    if (state === 'play' && !player.dead && actHit('gear')) { uiOpen('gear'); for (const c in P) delete P[c]; return; }
    if (state === 'play' || state === 'dead' || state === 'win') {
      if (player.veh && !player.dead) driveStep(dt); else { updatePlayer(dt); advancePlayerPhase(dt); }
      // footsteps on step frames
      const fr = playerFrame();
      if (fr !== player.lastFrame) {
        const f = META.player.frames[fr];
        if (f && f.ev === 'step' && player.ground && Math.abs(player.vx) > 4) {
          SFX.step(player.stance === 'prone' ? 0.5 : player.sprinting ? 1.3 : 0.9);
          if (player.sprinting) dust(player.x - player.face * 4, player.y);
        }
        player.lastFrame = fr;
      }
      for (const e of enemies) updateEnemy(e, dt);
      updateBoss(dt); updateBullets(dt); updateGrenades(dt); updatePickups(dt); updateParts(dt);
      if (state === 'play') { worldUpdate(dt); systemsUpdate(dt); }
    }
    if (state === 'play' && player.dead && player.deathT > 1.6) { state = 'dead'; endT = 0; stats.time = time - stats.start; mission.preview = summarize(false); if (!canRespawn()) finishMission(false); }
    if (state === 'win' && !stats.time) stats.time = time - stats.start;
    if (state === 'dead' || state === 'win') { endT += dt; if (endT > 1) endKeys(); }
  }
  // camera: frac(cam) tracks the player so the hero never jitters against the scroll
  const p = player;
  const look = p.gst ? p.gst.look * (Math.abs(p.vx) < 12 ? 1 : 0.4) : 0;
  const want = clamp(p.face * (60 + look) + p.vx * 0.35, -90 - look, 90 + look);
  camLook += (want - camLook) * (1 - Math.exp(-dt * 2.2));
  { const zt = player.veh ? (player.veh.k === 'tank' ? 0.72 : 0.8) : 1; ZOOM += (zt - ZOOM) * (1 - Math.exp(-dt * 2.2)); if (Math.abs(zt - ZOOM) < 0.002) ZOOM = zt; VWZ = Math.round(VW / ZOOM); VHZ = Math.round(VH / ZOOM); ZY = VH - VHZ; }
  let cx = p.x - VWZ / 2 + Math.round(camLook);
  if (boss.active && !boss.dead || (boss.dead && camLock > 0)) camLock = Math.min(1, camLock + dt * 0.8);
  if (camLock > 0) cx = lerp(cx, ARENA_L, smoothstep(camLock));
  camX = clamp(cx, 0, LEVEL_END - VWZ);
  shake = Math.max(0, shake - dt * 10); hurtFlash = Math.max(0, hurtFlash - dt); msgT = Math.max(0, msgT - dt);
  updateAtmos(dt, camX - prevCam);
  for (const c in P) delete P[c];
}
let skyTop = null;
function SKY_TOP() {
  if (!skyTop) { const c = document.createElement('canvas'); c.width = 1; c.height = 1; const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(IMG.sky, 0, 0, IMG.sky.width, 3, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; skyTop = `rgb(${d[0]},${d[1]},${d[2]})`; }
  return skyTop;
}
function present() {
  document.body.classList.toggle('menu', state !== 'play');
  drawWorld(); drawHUD(); if (state === 'play' && mission) drawWorldHUD();
  // present: whole-world sub-pixel scroll + shake, HUD on top
  const k = S * DPR;
  const sx = (Math.random() - 0.5) * shake * SETTINGS.shake, sy = (Math.random() - 0.5) * shake * SETTINGS.shake;
  sctx.fillStyle = '#000'; sctx.fillRect(0, 0, screen.width, screen.height);
  const kz = k * VW / VWZ;
  sctx.drawImage(world, 0, 0, VWZ + 2, VHZ, Math.round((-(camX - camI) + sx) * kz), Math.round(sy * k), Math.round((VWZ + 2) * kz), Math.round(VH * k));
  sctx.drawImage(hud, 0, 0, VW, VH, 0, 0, Math.round(VW * k), Math.round(VH * k));
}
// test hook: advance the simulation deterministically (used for automated playtests)
window.__sim = (secs, keys = {}, presses = []) => {
  window.__manual = true;
  for (const k in K) K[k] = false;
  Object.assign(K, keys);
  for (const p of presses) P[p] = true;
  const n = Math.round(secs * 60);
  for (let i = 0; i < n; i++) step(1 / 60);
  present();
  return { state, x: Math.round(player.x), y: Math.round(player.y), hp: Math.round(player.hp), mag: player.mag, res: player.reserve,
    stance: player.stance, kills: stats.kills, cam: Math.round(camX), boss: boss.active ? boss.hp : null,
    gun: player.gun.id, nades: player.nades };
};
window.__deploy = () => { state = 'play'; beginRun(); reset(); stats.start = time; };
function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

// =============================================================== BOOT ======
(async function boot() {
  const keys = Object.keys(A);
  const imgs = await Promise.all(keys.map(k => loadImg(A[k])));
  keys.forEach((k, i) => IMG[k] = imgs[i]);
  for (const k of ['player_body', 'player_fore', 'enemy_body', 'enemy_fore', 'boss_body', 'boss_fore']) IMG[k + '_w'] = whiteVersion(IMG[k]);
  buildTints();
  buildOverlays();
  reset();
  requestAnimationFrame(frame);
})();
