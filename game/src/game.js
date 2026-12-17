'use strict';
// =============================================================================
//  FRONTLINE — side-scrolling infantry game.  All art is generated in Aseprite
//  (art/rig.lua, art/env.lua) and packed in by build.py.
// =============================================================================
const VW = 480, VH = 270, GY = 226;            // virtual resolution, ground line
const LEVEL_END = 4460, ARENA_L = 3980;
const A = window.ASSETS, META = window.META;
const COLS = 16;

// ----------------------------------------------------------------- canvases --
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const world = document.createElement('canvas'); world.width = VW + 2; world.height = VH;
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
const BLOCK = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ControlLeft'];
addEventListener('keydown', e => { if (!K[e.code]) P[e.code] = true; K[e.code] = true; if (BLOCK.includes(e.code)) e.preventDefault(); audioInit(); });
addEventListener('keyup', e => { K[e.code] = false; });
screen.addEventListener('mousedown', e => { if (TOUCH) return; K.Mouse = true; P.Mouse = true; audioInit(); e.preventDefault(); });
addEventListener('mouseup', () => { K.Mouse = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
const held = (...c) => c.some(k => K[k]);
const hit = (...c) => c.some(k => P[k]);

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
  if (e.target.id === 'fs') return;
  // a tap starts / restarts the mission and, on phones, goes fullscreen + landscape
  if (TOUCH && state !== 'play') { P.Enter = true; enterFullscreen(); }
}, true);
document.getElementById('fs').addEventListener('pointerdown', e => { e.preventDefault(); toggleFullscreen(); });
for (const ev of ['touchmove', 'gesturestart', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
addEventListener('contextmenu', e => e.preventDefault());
for (const b of document.querySelectorAll('#touch .btn')) {
  const code = b.dataset.key;
  const up = () => { K[code] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (_) {}
    K[code] = true; P[code] = true; b.classList.add('on');
    if (navigator.vibrate) navigator.vibrate(code === 'KeyJ' ? 6 : 10);
  });
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
}
// floating thumb-stick: drag left/right to move, push far to sprint
{
  const zone = document.getElementById('stickZone'), base = document.getElementById('stickBase'), knob = document.getElementById('stickKnob');
  let id = null, x0 = 0, y0 = 0;
  const R = 52;
  const release = () => { id = null; K.KeyA = K.KeyD = K.ShiftLeft = false; base.classList.remove('on'); knob.style.transform = ''; knob.classList.remove('sprint'); };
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
    K.KeyD = dx > 12; K.KeyA = dx < -12;
    K.ShiftLeft = Math.abs(dx) > R * 0.85;
    knob.classList.toggle('sprint', K.ShiftLeft);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, e => { if (e.pointerId === id) release(); });
}

// -------------------------------------------------------------------- audio --
let AC = null, MASTER = null, NOISE = null, muted = false;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    MASTER = AC.createGain(); MASTER.gain.value = 0.45;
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
  clink() { sTone({ freq: rand(3600, 4800), wave: 'triangle', gain: 0.025, decay: 0.03, dur: 0.08 }); },
  step(v = 1) { sNoise({ type: 'bandpass', freq: rand(250, 400), q: 1.2, gain: 0.09 * v, decay: 0.025, dur: 0.1 }); },
  click() { sNoise({ type: 'highpass', freq: 3000, gain: 0.18, decay: 0.012, dur: 0.05 }); },
  magout() { sNoise({ type: 'bandpass', freq: 1800, gain: 0.2, decay: 0.03, dur: 0.1 }); },
  magin() { sNoise({ type: 'bandpass', freq: 1400, gain: 0.28, decay: 0.02, dur: 0.08 }); sNoise({ type: 'highpass', freq: 2500, gain: 0.15, decay: 0.015, delay: 0.04, dur: 0.06 }); },
  bolt() { sNoise({ type: 'bandpass', freq: 2200, gain: 0.25, decay: 0.02, dur: 0.06 }); sNoise({ type: 'bandpass', freq: 1500, gain: 0.25, decay: 0.03, delay: 0.07, dur: 0.1 }); },
  impact() { sNoise({ type: 'bandpass', freq: rand(1500, 3000), gain: 0.07, decay: 0.02, dur: 0.06 }); },
  flesh() { sNoise({ type: 'lowpass', freq: 600, gain: 0.25, decay: 0.04, dur: 0.1 }); },
  hurt() { sNoise({ type: 'lowpass', freq: 300, gain: 0.5, decay: 0.08, dur: 0.2 }); sTone({ freq: 90, slide: 50, gain: 0.3, decay: 0.1 }); },
  boom() { sNoise({ freq: 380, gain: 1.0, decay: 0.45, dur: 2.0, rate: 0.6 }); sTone({ freq: 70, slide: 28, gain: 0.7, decay: 0.3, dur: 0.8 }); },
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
};
let props = [], boxes = [];
function addProp(type, x, onTop) {
  const d = PROP_DEF[type];
  let base = GY;
  if (onTop) { const b = boxes.find(b => x + d.w / 2 > b.x && x + d.w / 2 < b.x + b.w); if (b) base = b.y + 1; }
  const p = { type, x, y: base - d.h, w: d.w, h: d.h };
  props.push(p);
  if (d.solid) boxes.push({ x: x + 1, y: p.y + d.top, w: d.w - 2, h: GY - (p.y + d.top), prop: p });
  return p;
}
const LEVEL = {
  props: [
    ['hedgehog', 210], ['wire', 300], ['crate', 430],
    ['sandbags', 760], ['barrel', 980], ['barrel', 997], ['barrier', 1250],
    ['crate', 1420], ['crate', 1452], ['crate', 1434, true], ['wire', 1760],
    ['sandbags', 1880], ['hedgehog', 2010], ['crate', 2120], ['barrel', 2152],
    ['barrier', 2290], ['sandbags', 2520], ['crate', 2780], ['crate', 2810], ['crate', 2795, true],
    ['barrel', 3160], ['sandbags', 3300], ['barrier', 3480], ['wire', 3700], ['hedgehog', 3830],
    ['sandbags', 4080], ['barrel', 4230],
  ],
  enemies: [
    [640, 'stand', 50], [815, 'crouch', 0], [1130, 'stand', 40], [1305, 'crouch', 0],
    [1580, 'stand', 30], [1680, 'stand', 30], [1945, 'crouch', 0], [2245, 'stand', 30], [2345, 'crouch', 0],
    [2585, 'crouch', 0], [2660, 'stand', 30], [2960, 'stand', 40], [3060, 'stand', 30],
    [3365, 'crouch', 0], [3535, 'crouch', 0], [3610, 'stand', 30],
  ],
};

// =================================================================== STATE ==
let state = 'title', time = 0, camX = 0, camLook = 0, camLock = 0, shake = 0, hurtFlash = 0;
let player, enemies, bullets, parts, lights, pickups, grenades, boss, stats, msgT, endT;

function newPlayer() {
  return { x: 80, y: GY, vx: 0, vy: 0, face: 1, ground: true, stance: 'stand', trans: null, tq: [], reload: null,
    hp: 100, mag: 30, reserve: 150, fireCd: 0, lastShot: -9, phase: 0, land: 0, coyote: 0, jbuf: 0, jheld: false,
    dead: false, deathT: 0, noDmg: 9, sprintBlock: 0, lastFrame: -1, aimLock: 0 };
}
function newEnemy(x, kind, patrol) {
  return { x, y: GY, face: -1, kind, stance: kind === 'crouch' ? 'crouch' : 'stand', hp: 4, home: x, patrol,
    alert: false, vx: 0, phase: Math.random(), cd: rand(0.8, 1.6), burst: 0, burstCd: 0, ammo: 15, reload: null,
    shotT: -9, hurtT: 0, flash: 0, dead: false, deathT: 0, trans: null, lastFrame: -1, idleOff: Math.random() * 3 };
}
function reset() {
  props = []; boxes = [];
  for (const [t, x, top] of LEVEL.props) addProp(t, x, top);
  player = newPlayer();
  enemies = LEVEL.enemies.map(([x, k, p]) => newEnemy(x, k, p));
  bullets = []; parts = []; lights = []; pickups = []; grenades = [];
  boss = { x: ARENA_L + 380, y: GY, face: -1, hp: 140, max: 140, active: false, st: 'wait', t: 0, phase: 0,
    shotT: -9, spin: 0, flash: 0, dead: false, deathT: 0, vx: 0, fireT: 0, booms: 0, aimOff: 0 };
  stats = { kills: 0, shots: 0, hits: 0, start: time };
  camX = 0; camLook = 40; camLock = 0; msgT = 0; endT = 0;
}

// ============================================================== SPRITES ====
function drawChar(c, key, frame, x, y, face, white, alpha) {
  const m = META[key];
  const sx = (frame % COLS) * m.fw, sy = Math.floor(frame / COLS) * m.fh;
  const img = white ? IMG[key + '_w'] : IMG[key];
  if (alpha !== undefined) c.globalAlpha = alpha;
  if (face < 0) {
    c.save(); c.translate(x, 0); c.scale(-1, 1);
    c.drawImage(img, sx, sy, m.fw, m.fh, -m.ax - 1, y - m.gy, m.fw, m.fh);
    c.restore();
  } else c.drawImage(img, sx, sy, m.fw, m.fh, x - m.ax, y - m.gy, m.fw, m.fh);
  c.globalAlpha = 1;
}
function framePoint(key, frame, ent, px, py) {          // frame-space point -> world
  const m = META[key];
  return { x: ent.x + ent.face * (px - m.ax), y: ent.y - (m.gy - py) };
}
function muzzle(key, frame, ent) { const f = META[key].frames[frame]; return framePoint(key, frame, ent, f.mx, f.my); }

// ============================================================ PARTICLES ====
function addFx(img, x, y, fw, n, ms, opts = {}) {
  parts.push({ kind: 'fx', img, x, y, fw, n, ms, t: 0, ...opts });
}
function dust(x, y, big) { addFx('dust', x - 10, y - 11, 20, 6, big ? 75 : 55, { vx: rand(-6, 6) }); }
function spark(x, y) { addFx('spark', x - 5, y - 5, 10, 4, 35); for (let i = 0; i < 3; i++) parts.push({ kind: 'px', x, y, vx: rand(-70, 70), vy: rand(-90, -20), g: 300, life: rand(0.15, 0.3), col: '#ffcf6a' }); }
function blood(x, y, dir) {
  for (let i = 0; i < 6; i++) parts.push({ kind: 'px', x, y, vx: dir * rand(20, 90) + rand(-20, 20), vy: rand(-70, 10), g: 420, life: rand(0.3, 0.7), col: Math.random() < 0.5 ? '#5a1410' : '#7a1c14', stick: true });
}
function casing(x, y, dir) {
  parts.push({ kind: 'casing', x, y, vx: -dir * rand(35, 75), vy: rand(-120, -70), g: 620, life: 6, rot: 0, bounces: 0 });
}
function droppedMag(x, y, dir, col = '#202226') {
  parts.push({ kind: 'mag', x, y, vx: dir * rand(-10, 15), vy: rand(-20, 10), g: 600, life: 10, rot: 0, bounces: 0, col });
}
function flashAt(x, y, dir, big) {
  parts.push({ kind: 'muzzle', x, y, dir, f: (Math.random() * 4) | 0, life: big ? 0.05 : 0.04 });
  lights.push({ x: x + dir * 6, y, r: big ? 46 : 34, life: 0.06, max: 0.06, col: '#ffb060' });
}
function explode(x, y, dmgR = 52, dmg = 45, src = 'boss') {
  addFx('explosion', x - 32, y - 50, 64, 10, 60);
  lights.push({ x, y: y - 14, r: 110, life: 0.35, max: 0.35, col: '#ff9040' });
  for (let i = 0; i < 14; i++) parts.push({ kind: 'px', x, y: y - 4, vx: rand(-160, 160), vy: rand(-260, -60), g: 500, life: rand(0.5, 1.2), col: Math.random() < 0.5 ? '#3a2d1f' : '#1a1410', stick: true });
  for (let i = 0; i < 4; i++) dust(x + rand(-20, 20), y, true);
  shake = Math.max(shake, 5); SFX.boom();
  if (src !== 'player' && !player.dead) {
    const d = Math.abs(player.x - x);
    if (d < dmgR) damagePlayer(dmg * (1 - d / dmgR), sign(player.x - x));
  }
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
  if (st === 'prone') return p.face > 0 ? { x0: p.x - 24, x1: p.x + 20, y0: p.y - 15, y1: p.y } : { x0: p.x - 20, x1: p.x + 24, y0: p.y - 15, y1: p.y };
  return { x0: p.x - 7, x1: p.x + 7, y0: p.y - HEIGHT[st], y1: p.y };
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
function startReload() {
  const p = player;
  if (p.reload || p.trans || p.mag >= 30 || p.reserve <= 0 || !p.ground) return;
  const name = p.stance === 'crouch' ? 'reloadcrouch' : p.stance === 'prone' ? 'reloadprone' : 'reload';
  const a = anim(META.player, name);
  p.reload = { name, t: 0, dur: a.n * a.ms / 1000, ev: {} };
}
function damagePlayer(d, dir) {
  const p = player; if (p.dead || state !== 'play') return;
  p.hp -= d; p.noDmg = 0; hurtFlash = 0.35; SFX.hurt(); shake = Math.max(shake, 2);
  blood(p.x, p.y - HEIGHT[playerStanceNow()] * 0.6, dir);
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.deathT = 0; p.trans = null; p.reload = null; p.vx = dir * 30;
    if (p.stance !== 'stand') p.stance = 'stand';
  }
}
function supportY(x, hw, y) {      // highest surface under feet
  let best = GY;
  for (const b of boxes) if (x + hw > b.x && x - hw < b.x + b.w && y <= b.y + 2 && b.y < best) best = b.y;
  return best;
}
function updatePlayer(dt) {
  const p = player;
  p.noDmg += dt; p.fireCd -= dt; p.sprintBlock -= dt; p.land = Math.max(0, p.land - dt);
  if (p.dead) {
    p.deathT += dt; p.vx *= Math.pow(0.02, dt); p.x += p.vx * dt; return;
  }
  if (p.noDmg > 4 && p.hp < 100) p.hp = Math.min(100, p.hp + 9 * dt);

  const L = held('KeyA', 'ArrowLeft'), R = held('KeyD', 'ArrowRight');
  const dir = (R ? 1 : 0) - (L ? 1 : 0);
  const firing = held('KeyJ', 'Mouse', 'KeyK');
  // stance input
  if (hit('KeyS', 'ArrowDown')) goStance(p.stance === 'crouch' ? 'stand' : 'crouch');
  if (hit('KeyC', 'ControlLeft', 'KeyZ')) goStance(p.stance === 'prone' ? 'crouch' : 'prone');
  if (hit('KeyR')) startReload();
  // jump
  if (held('Space', 'KeyW', 'ArrowUp')) { if (!p.jheld) p.jbuf = 0.13; p.jheld = true; } else { p.jheld = false; if (p.vy < -90) p.vy *= 0.55; }
  p.jbuf -= dt; p.coyote = p.ground ? 0.09 : p.coyote - dt;
  if (p.jbuf > 0 && !p.trans) {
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
  if (p.reload) {
    const r = p.reload; r.t += dt; const k = r.t / r.dur;
    if (k > 0.27 && !r.ev.out) { r.ev.out = 1; SFX.magout(); }
    if (k > 0.34 && !r.ev.drop) {
      r.ev.drop = 1;
      const a = anim(META.player, r.name); const fr = a.from + Math.min(a.n - 1, Math.floor(k * a.n));
      const f = META.player.frames[fr]; const pt = framePoint('player', fr, p, f.hx, f.hy);
      droppedMag(pt.x, pt.y + 2, p.face);
    }
    if (k > 0.71 && !r.ev.in) { r.ev.in = 1; SFX.magin(); }
    if (k > 0.81 && !r.ev.bolt) { r.ev.bolt = 1; SFX.bolt(); }
    if (r.t >= r.dur) { const take = Math.min(30 - p.mag, p.reserve); p.mag += take; p.reserve -= take; p.reload = null; }
  }
  // horizontal movement
  const locked = p.trans || (p.reload && p.ground);
  const sprint = held('ShiftLeft', 'ShiftRight') && p.stance === 'stand' && !firing && p.sprintBlock <= 0 && dir !== 0;
  let target = 0;
  if (!locked && dir) {
    target = dir * (p.stance === 'crouch' ? PSPEED.crouch : p.stance === 'prone' ? PSPEED.prone : sprint ? PSPEED.run : PSPEED.walk);
    if (p.land > 0.12) target *= 0.4;
  }
  p.sprinting = sprint && p.ground;
  const acc = p.ground ? (p.stance === 'prone' ? 220 : sprint ? 520 : 620) : 340;
  p.vx += clamp(target - p.vx, -acc * dt, acc * dt);
  // facing: holding fire lets you back-pedal while keeping aim
  if (dir && !locked) { if (!firing || p.aimLock <= 0) p.face = dir; }
  p.aimLock = firing ? 0.25 : p.aimLock - dt;

  // integrate X with prop collision
  const hw = 6;
  const ox = p.x;
  p.x += p.vx * dt;
  for (const b of boxes) {
    if (p.y > b.y + 1 && p.x + hw > b.x && p.x - hw < b.x + b.w) {
      if (ox <= b.x + b.w / 2) p.x = b.x - hw; else p.x = b.x + b.w + hw;
      p.vx = 0;
    }
  }
  const minX = boss.active ? camX + 12 : 12, maxX = boss.active ? camX + VW - 12 : LEVEL_END - 12;
  p.x = clamp(p.x, minX, maxX);
  // integrate Y
  const wasGround = p.ground, oy = p.y;
  p.vy += 780 * dt; if (p.vy > 520) p.vy = 520;
  p.y += p.vy * dt;
  const sup = supportY(p.x, hw, oy);
  if (p.y >= sup) {
    if (!wasGround && p.vy > 160) { p.land = 0.24; SFX.land(); dust(p.x, sup, p.vy > 300); shake = Math.max(shake, p.vy > 360 ? 1.5 : 0.6); }
    p.y = sup; p.vy = 0; p.ground = true;
  } else p.ground = false;

  // fire
  if (firing && !p.trans && !p.reload && p.fireCd <= 0) {
    if (p.mag > 0) firePlayer();
    else if (p.fireCd <= -0.25 || hit('KeyJ', 'Mouse', 'KeyK')) { SFX.click(); p.fireCd = 0.3; startReload(); }
  }
  if (firing) p.sprintBlock = 0.35;
}
function playerFrame() {
  const p = player, m = META.player;
  const F = (name, i) => { const a = anim(m, name); return a.from + clamp(i, 0, a.n - 1); };
  if (p.dead) { const a = anim(m, 'death'); return F('death', Math.floor(p.deathT * 1000 / a.ms)); }
  if (p.trans) { const a = anim(m, p.trans.name); let i = Math.floor(p.trans.t / p.trans.dur * a.n); if (p.trans.rev) i = a.n - 1 - i; return F(p.trans.name, i); }
  if (p.reload) { const a = anim(m, p.reload.name); return F(p.reload.name, Math.floor(p.reload.t / p.reload.dur * a.n)); }
  if (!p.ground) { const k = clamp((p.vy + 258) / (258 + 300), 0, 1); return F('air', Math.round(k * 7)); }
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
  const p = player;
  p.fireCd = 0.092; p.mag--; p.lastShot = time; stats.shots++;
  const fr = playerFrame();
  const mz = muzzle('player', fr, p);
  const moving = Math.abs(p.vx) > 5;
  const spread = (p.stance === 'prone' ? 0.006 : p.stance === 'crouch' ? 0.012 : 0.02) + (moving ? 0.02 : 0) + (!p.ground ? 0.035 : 0);
  const a = rand(-spread, spread);
  bullets.push({ x: mz.x, y: mz.y, vx: Math.cos(a) * 620 * p.face, vy: Math.sin(a) * 620, owner: 'p', dmg: 1, life: 0.9, trail: 12 });
  flashAt(mz.x, mz.y, p.face, false);
  const f = META.player.frames[fr]; const ej = framePoint('player', fr, p, f.ex, f.ey);
  casing(ej.x, ej.y, p.face);
  SFX.shot(0); shake = Math.max(shake, 0.7);
  if (p.stance === 'stand' && p.ground) p.vx -= p.face * 4;
}

// ============================================================ ENEMIES ======
function enemyBox(e) {
  const h = e.stance === 'crouch' ? 38 : 50;
  return { x0: e.x - 7, x1: e.x + 7, y0: e.y - h, y1: e.y };
}
function updateEnemy(e, dt) {
  e.flash -= dt; e.hurtT -= dt;
  if (e.dead) { e.deathT += dt; return; }
  const p = player;
  const dx = p.x - e.x, ad = Math.abs(dx);
  const onScreen = e.x > camX - 30 && e.x < camX + VW + 30;
  if (!e.alert && !p.dead && (ad < 230 && sign(dx) === e.face || ad < 120 || e.hp < 4) && onScreen) {
    e.alert = true; e.cd = rand(0.5, 1.0);
    if (e.kind === 'stand' && Math.random() < 0.35) e.wantCrouch = true;
  }
  if (e.trans) { e.trans.t += dt; if (e.trans.t >= e.trans.dur) { e.stance = e.trans.to; e.trans = null; } e.vx = 0; }
  else if (e.wantCrouch && !e.reload) {
    e.wantCrouch = false; const a = anim(META.enemy, 'stand2crouch');
    e.trans = { t: 0, dur: a.n * a.ms / 1000, to: 'crouch' };
  }
  if (e.reload) {
    e.reload.t += dt; const k = e.reload.t / e.reload.dur;
    if (k > 0.34 && !e.reload.drop) {
      e.reload.drop = 1;
      const a = anim(META.enemy, e.reload.name); const fr = a.from + Math.min(a.n - 1, Math.floor(k * a.n));
      const f = META.enemy.frames[fr]; const pt = framePoint('enemy', fr, e, f.hx, f.hy);
      droppedMag(pt.x, pt.y + 2, e.face, '#2a1d14');
      if (onScreen) SFX.magout();
    }
    if (k > 0.72 && !e.reload.in) { e.reload.in = 1; if (onScreen) SFX.magin(); }
    if (e.reload.t >= e.reload.dur) { e.reload = null; e.ammo = 15; }
    e.vx = 0;
  }
  let tv = 0;
  if (!e.alert) {
    if (e.patrol > 0) {
      tv = e.face * 16;
      if (e.x > e.home + e.patrol) e.face = -1; else if (e.x < e.home - e.patrol) e.face = 1;
    }
  } else if (!p.dead) {
    e.face = sign(dx);
    if (e.stance === 'stand' && !e.reload && !e.trans && e.burst <= 0) {
      if (ad > 240) tv = e.face * 30; else if (ad < 90) tv = -e.face * 22;
    }
    // shooting: bursts of 2-4
    e.cd -= dt;
    if (e.cd <= 0 && e.burst <= 0 && !e.reload && !e.trans && e.hurtT <= 0 && onScreen && ad < 300) {
      if (e.ammo <= 0) { const name = e.stance === 'crouch' ? 'reloadcrouch' : 'reload'; const a = anim(META.enemy, name); e.reload = { name, t: 0, dur: a.n * a.ms / 1000 }; }
      else { e.burst = 2 + (Math.random() * 2 | 0); e.burstCd = 0; e.burstShot = 0; }
    }
    if (e.burst > 0) {
      e.burstCd -= dt; tv = 0;
      if (e.burstCd <= 0) {
        e.burst--; e.burstCd = 0.13; e.ammo--;
        fireEnemy(e);
        if (e.burst <= 0 || e.ammo <= 0) { e.burst = 0; e.cd = rand(1.3, 2.4); }
      }
    }
  }
  e.vx += clamp(tv - e.vx, -200 * dt, 200 * dt);
  e.x += e.vx * dt;
  e.phase += e.vx * e.face * dt / anim(META.enemy, 'walk').dist;
}
function enemyFrame(e) {
  const m = META.enemy, F = (n, i) => { const a = anim(m, n); return a.from + clamp(i, 0, a.n - 1); };
  if (e.dead) return F('death', Math.floor(e.deathT * 1000 / anim(m, 'death').ms));
  if (e.trans) { const a = anim(m, 'stand2crouch'); return F('stand2crouch', Math.floor(e.trans.t / e.trans.dur * a.n)); }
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
  const top = p.y - HEIGHT[st];
  let tx = p.x, ty = p.y - HEIGHT[st] * 0.55;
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
  rel = clamp(rel, -0.3, 0.3); a = fwd + rel;
  bullets.push({ x: fromX, y: fromY, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, owner, dmg, life: 1.4, trail: 9 });
}
function fireEnemy(e) {
  e.shotT = time;
  const fr = enemyFrame(e);
  const mz = muzzle('enemy', fr, e);
  aimShot(mz.x, mz.y, 'e', 400, 0.2 + (e.burstShot || 0) * 0.04, 9); e.burstShot = (e.burstShot || 0) + 1;
  flashAt(mz.x, mz.y, e.face, false);
  const f = META.enemy.frames[fr]; const ej = framePoint('enemy', fr, e, f.ex, f.ey); casing(ej.x, ej.y, e.face);
  SFX.shot(Math.abs(e.x - player.x) + 120);
}
function killEnemy(e, dir) {
  e.dead = true; e.deathT = 0; e.reload = null; e.trans = null; e.face = -dir || e.face; stats.kills++;
  const r = Math.random();
  if (r < 0.45) pickups.push({ x: e.x + dir * 10, y: GY - 6, vy: -80, type: 'ammo', t: 0 });
  else if (r < 0.6) pickups.push({ x: e.x + dir * 10, y: GY - 6, vy: -80, type: 'med', t: 0 });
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
function updateBoss(dt) {
  const b = boss, p = player;
  b.flash -= dt;
  if (!b.active) { if (p.x > ARENA_L + 40) { b.active = true; b.st = 'walk'; b.t = 1.2; msgT = 2.6; } return; }
  if (b.dead) {
    b.deathT += dt;
    if (b.booms < 7 && b.deathT > b.booms * 0.32) { b.booms++; explode(b.x + rand(-26, 26), GY - rand(0, 10), 0, 0, 'player'); }
    if (b.deathT > 3.4 && state === 'play') { state = 'win'; endT = 0; }
    return;
  }
  const dx = p.x - b.x, ad = Math.abs(dx), p2 = b.hp < b.max * 0.5;
  b.face = sign(dx);
  b.t -= dt;
  let tv = 0;
  if (b.st === 'walk') {
    tv = (ad > 190 ? b.face : ad < 120 ? -b.face : 0) * (p2 ? 30 : 22);
    if (b.t <= 0) {
      if (p2 && Math.random() < 0.4) { b.st = 'grenade'; b.t = 0.5; b.thrown = 0; }
      else { b.st = 'spin'; b.t = 0.55; SFX.whirr(); }
    }
  } else if (b.st === 'spin') {
    b.spin += dt * 18;
    if (b.t <= 0) { b.st = 'fire'; b.t = p2 ? 2.6 : 1.8; b.fireT = 0; b.aimOff = rand(0, 6); }
  } else if (b.st === 'fire') {
    b.spin += dt * 30; b.fireT -= dt;
    if (b.fireT <= 0) {
      b.fireT = p2 ? 0.065 : 0.085; b.shotT = time;
      const fr = bossFrame(); const mz = muzzle('boss', fr, b);
      const sweep = Math.sin(time * 5 + b.aimOff) * 0.07;
      aimShot(mz.x, mz.y, 'b', 430, 0.05, 3);
      const bl = bullets[bullets.length - 1], c = Math.cos(sweep), s = Math.sin(sweep);
      [bl.vx, bl.vy] = [bl.vx * c - bl.vy * s, bl.vx * s + bl.vy * c]; bl.trail = 10;
      flashAt(mz.x, mz.y, b.face, true);
      if (Math.random() < 0.6) casing(b.x - b.face * 4, b.y - 40, b.face);
      SFX.shot(Math.abs(b.x - p.x) * 0.6, 1); shake = Math.max(shake, 0.8);
    }
    if (b.t <= 0) { b.st = 'walk'; b.t = p2 ? 1.0 : 1.6; }
  } else if (b.st === 'grenade') {
    if (b.t <= 0.25 && b.thrown < (p2 ? 2 : 1)) {
      b.thrown++; b.t = 0.6;
      const tx = p.x + rand(-20, 20), fx = b.x + b.face * 10, fy = b.y - 56;
      const tt = 0.95, vx = (tx - fx) / tt, vy = (GY - fy - 0.5 * 700 * tt * tt) / tt;
      grenades.push({ x: fx, y: fy, vx, vy, fuse: 1.25, rot: 0 });
    } else if (b.t <= 0) { b.st = 'walk'; b.t = 1.2; }
  }
  b.vx += clamp(tv - b.vx, -120 * dt, 120 * dt);
  b.x = clamp(b.x + b.vx * dt, ARENA_L + 60, ARENA_L + VW - 30);
  b.phase += b.vx * b.face * dt / anim(META.boss, 'walk').dist;
  if (!p.dead && Math.abs(b.x - p.x) < 20 && playerStanceNow() !== 'prone') damagePlayer(30 * dt, sign(p.x - b.x));
}

// ============================================================ BULLETS ======
function inBox(x, y, b) { return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; }
function updateBullets(dt) {
  for (const bl of bullets) {
    const sp = Math.hypot(bl.vx, bl.vy);
    const n = Math.max(1, Math.ceil(sp * dt / 3));
    for (let i = 0; i < n && bl.life > 0; i++) {
      bl.x += bl.vx * dt / n; bl.y += bl.vy * dt / n;
      if (bl.y >= GY) { bl.life = 0; spark(bl.x, GY - 1); dust(bl.x, GY); break; }
      for (const b of boxes) if (bl.x > b.x && bl.x < b.x + b.w && bl.y > b.y) { bl.life = 0; spark(bl.x, bl.y); if (Math.random() < 0.4) SFX.impact(); break; }
      if (bl.life <= 0) break;
      if (bl.owner === 'p') {
        for (const e of enemies) if (!e.dead && inBox(bl.x, bl.y, enemyBox(e))) {
          bl.life = 0; e.hp--; e.flash = 0.06; e.hurtT = 0.3; e.alert = true; stats.hits++;
          blood(bl.x, bl.y, sign(bl.vx)); SFX.flesh();
          if (e.hp <= 0) killEnemy(e, sign(bl.vx));
          break;
        }
        if (bl.life > 0 && boss.active && !boss.dead && inBox(bl.x, bl.y, bossBox())) {
          bl.life = 0; boss.hp--; boss.flash = 0.05; stats.hits++; spark(bl.x, bl.y); SFX.impact();
          if (boss.hp <= 0) { boss.dead = true; boss.deathT = 0; boss.booms = 0; stats.kills++; }
        }
      } else if (!player.dead && inBox(bl.x, bl.y, playerBox())) {
        bl.life = 0; damagePlayer(bl.dmg, sign(bl.vx));
      }
    }
    bl.life -= dt;
  }
  bullets = bullets.filter(b => b.life > 0 && b.x > camX - 60 && b.x < camX + VW + 60);
}
function updateGrenades(dt) {
  for (const g of grenades) {
    g.vy += 700 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.rot += dt * 14; g.fuse -= dt;
    if (g.y >= GY - 2) { g.y = GY - 2; if (g.vy > 80) { g.vy *= -0.3; g.vx *= 0.5; SFX.clink(); } else { g.vy = 0; g.vx *= 0.9; } }
    if (g.fuse <= 0) { g.dead = true; explode(g.x, GY, 56, 42); }
  }
  grenades = grenades.filter(g => !g.dead);
}
function updatePickups(dt) {
  for (const k of pickups) {
    k.t += dt; k.vy += 600 * dt; k.y += k.vy * dt;
    if (k.y >= GY) { k.y = GY; k.vy = 0; }
    if (!player.dead && Math.abs(k.x - player.x) < 14 && k.t > 0.4) {
      k.dead = true; SFX.pickup();
      if (k.type === 'ammo') player.reserve = Math.min(300, player.reserve + 60); else player.hp = Math.min(100, player.hp + 40);
      parts.push({ kind: 'label', x: k.x, y: GY - 30, txt: k.type === 'ammo' ? '+60 AMMO' : '+40 HP', life: 1.2 });
    }
  }
  pickups = pickups.filter(k => !k.dead);
}
function updateParts(dt) {
  for (const q of parts) {
    if (q.kind === 'fx') { q.t += dt * 1000; if (q.vx) q.x += q.vx * dt; if (q.t >= q.ms * q.n) q.dead = true; continue; }
    if (q.kind === 'muzzle' || q.kind === 'label') { q.life -= dt; if (q.kind === 'label') q.y -= 14 * dt; if (q.life <= 0) q.dead = true; continue; }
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
  for (let x = -off; x < VW + 2; x += w) ctx.drawImage(img, x, y);
}
function drawWorld() {
  camI = Math.floor(camX);
  ctx.drawImage(IMG.sky, 0, 0);
  layer(IMG.far, 0.08, GY - 170);
  ctx.fillStyle = '#3a3443'; ctx.fillRect(0, GY - 41, VW + 2, 41);
  // smoke plumes behind the ruins layer
  const midOff = camX * 0.3;
  for (const s of smoke) {
    const a = Math.min(1, s.life / 1.2) * (1 - s.life / s.max);
    let x = s.x - midOff; x = ((x % 960) + 960) % 960; if (x > VW + 40) x -= 960;
    ctx.fillStyle = `rgba(28,24,26,${(0.55 * a).toFixed(3)})`;
    disc(ctx, x, GY - 70 + s.y, s.r);
  }
  layer(IMG.mid, 0.3, GY - 168);
  ctx.drawImage(hazeCanvas, 0, 0);
  layer(IMG.near, 0.62, GY - 136);
  // ground
  layer(IMG.ground, 1, GY - 6);
  // props
  for (const p of props) {
    const x = Math.floor(p.x) - camI; if (x < -70 || x > VW + 10) continue;
    ctx.drawImage(IMG[p.type], x, p.y);
  }
  // pickups
  for (const k of pickups) {
    const x = Math.floor(k.x) - camI, y = Math.floor(k.y);
    if (k.type === 'ammo') {
      ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 6, y - 8, 12, 8);
      ctx.fillStyle = '#3c4428'; ctx.fillRect(x - 5, y - 7, 10, 6); ctx.fillStyle = '#5a663a'; ctx.fillRect(x - 5, y - 7, 10, 1);
      ctx.fillStyle = '#c9a24a'; ctx.fillRect(x - 3, y - 5, 6, 2);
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
    const x = Math.floor(e.x) - camI; if (x < -60 || x > VW + 60) continue;
    shadow(x, e.y, 9);
    const fr = enemyFrame(e);
    const fade = e.dead && e.deathT > 25 ? Math.max(0, 1 - (e.deathT - 25) / 3) : 1;
    drawChar(ctx, 'enemy', fr, x, e.y, e.face, false, fade);
    if (e.flash > 0) drawChar(ctx, 'enemy', fr, x, e.y, e.face, true, 0.75);
  }
  if (boss.active || boss.dead) {
    const x = Math.floor(boss.x) - camI; shadow(x, boss.y, 16);
    const fr = bossFrame();
    drawChar(ctx, 'boss', fr, x, boss.y, boss.face, false, boss.dead && boss.deathT > 3 ? Math.max(0, 1 - (boss.deathT - 3)) : 1);
    if (boss.flash > 0) drawChar(ctx, 'boss', fr, x, boss.y, boss.face, true, 0.7);
  }
  // player
  {
    const p = player, x = Math.floor(p.x) - camI;
    shadow(x, supportY(p.x, 6, p.y), playerStanceNow() === 'prone' ? 18 : 8, p.ground ? 1 : clamp(1 - (supportY(p.x, 6, p.y) - p.y) / 60, 0.2, 1));
    const fr = playerFrame();
    drawChar(ctx, 'player', fr, x, Math.floor(p.y), p.face);
    if (p.noDmg < 0.06 && !p.dead) drawChar(ctx, 'player', fr, x, Math.floor(p.y), p.face, true, 0.6);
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
    ctx.fillStyle = pl ? 'rgba(255,210,120,.45)' : 'rgba(255,110,60,.45)';
    pline(ctx, x - ux * b.trail, y - uy * b.trail, x - ux * 4, y - uy * 4);
    ctx.fillStyle = pl ? '#fff2c0' : '#ffb080';
    pline(ctx, x - ux * 4, y - uy * 4, x, y);
  }
  drawParts(false);
  // lighting (additive, stepped rings so it stays pixel-crisp)
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    const k = l.life / l.max;
    const x = l.x - camI;
    ctx.fillStyle = l.col;
    ctx.globalAlpha = 0.05 * k; disc(ctx, x, l.y, l.r);
    ctx.globalAlpha = 0.07 * k; disc(ctx, x, l.y, l.r * 0.62);
    ctx.globalAlpha = 0.10 * k; disc(ctx, x, l.y, l.r * 0.3);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // foreground weeds (parallax > 1, dark)
  layer(IMG.weeds, 1.25, VH - 26);
  // ash & embers
  for (const a of ASH) {
    ctx.fillStyle = a.ember ? (Math.sin(a.s * 7) > 0 ? '#ffa050' : '#c05a30') : (a.d > 0.9 ? '#8a817a' : '#5e5753');
    ctx.fillRect(Math.floor(a.x), Math.floor(a.y), a.d > 1.05 ? 2 : 1, 1);
  }
  ctx.drawImage(vignette, 0, 0);
}
function shadow(x, y, w, a = 1) {
  ctx.fillStyle = `rgba(10,8,6,${(0.35 * a).toFixed(2)})`;
  ctx.fillRect(x - w, y - 1, w * 2, 2); ctx.fillRect(x - w + 2, y - 2, w * 2 - 4, 1);
}
function drawParts(resting) {
  for (const q of parts) {
    const isRest = !!q.resting;
    if (resting !== isRest && q.kind !== 'fx' && q.kind !== 'muzzle' && q.kind !== 'label') continue;
    if (resting && (q.kind === 'fx' || q.kind === 'muzzle' || q.kind === 'label')) continue;
    const x = Math.floor(q.x) - camI, y = Math.floor(q.y);
    if (q.kind === 'fx') {
      const f = Math.min(q.n - 1, Math.floor(q.t / q.ms)), img = IMG[q.img];
      ctx.drawImage(img, f * q.fw, 0, q.fw, img.height, x, y, q.fw, img.height);
    } else if (q.kind === 'muzzle') {
      const img = IMG.muzzle;
      if (q.dir > 0) ctx.drawImage(img, q.f * 24, 0, 24, 16, x, y - 8, 24, 16);
      else { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(img, q.f * 24, 0, 24, 16, 0, y - 8, 24, 16); ctx.restore(); }
    } else if (q.kind === 'casing') {
      ctx.fillStyle = '#c9a24a'; const r = Math.floor(q.rot * 3) % 2;
      ctx.fillRect(x, y - 1, r ? 1 : 2, r ? 2 : 1);
    } else if (q.kind === 'mag') {
      ctx.fillStyle = '#0b0a07'; const r = q.resting ? 1 : Math.floor(q.rot * 2) % 2;
      if (r) { ctx.fillRect(x - 3, y - 2, 6, 3); ctx.fillStyle = q.col; ctx.fillRect(x - 2, y - 1, 4, 1); }
      else { ctx.fillRect(x - 1, y - 5, 3, 6); ctx.fillStyle = q.col; ctx.fillRect(x, y - 4, 1, 4); }
    } else if (q.kind === 'px') {
      ctx.fillStyle = q.col; ctx.fillRect(x, y, 1, 1);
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
  // health
  const hx = TOUCH ? VW / 2 - 118 : 10, hy = VH - 18;
  text(hctx, 'HP', hx, hy, '#c8c0a8');
  hctx.fillStyle = '#0b0a07'; hctx.fillRect(hx + 11, hy - 1, 62, 7);
  const segs = 20, lit = Math.ceil(p.hp / 100 * segs);
  for (let i = 0; i < segs; i++) {
    hctx.fillStyle = i < lit ? (p.hp > 60 ? '#7a9a3a' : p.hp > 30 ? '#c8a03a' : '#c83a2a') : '#2a2620';
    hctx.fillRect(hx + 12 + i * 3, hy, 2, 5);
  }
  // ammo
  const ax = TOUCH ? VW / 2 + 118 : VW - 12;
  const magS = String(p.mag).padStart(2, '0');
  text(hctx, magS, ax - 62, VH - 22, p.mag <= 5 ? '#e05a3a' : '#e8e0c8', 2);
  text(hctx, '/' + p.reserve, ax - 36, VH - 16, '#9a927c');
  for (let i = 0; i < 30; i++) {
    hctx.fillStyle = i < p.mag ? '#c9a24a' : '#2e2a22';
    hctx.fillRect(ax - 61 + i * 2, VH - 9, 1, 3);
  }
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
  if (time - stats.start < 7 && state === 'play') {
    const lines = TOUCH ? ['LEFT THUMB - DRAG TO MOVE, PUSH FAR TO SPRINT', 'RIGHT THUMB - FIRE  JUMP  CROUCH  PRONE  RELOAD']
      : ['A D MOVE   SHIFT SPRINT   SPACE JUMP', 'S CROUCH   C PRONE   J FIRE   R RELOAD'];
    lines.forEach((l, i) => text(hctx, l, VW / 2 - textW(l) / 2, 46 + i * 9, '#d8d0b8'));
  }
  if (state === 'dead' || state === 'win') drawEnd();
}
function drawTitle() {
  hctx.fillStyle = 'rgba(6,6,8,.45)'; hctx.fillRect(0, 0, VW, VH);
  text(hctx, 'FRONTLINE', VW / 2 - textW('FRONTLINE', 5) / 2, 52, '#e8d8b0', 5, '#1a120c');
  text(hctx, 'OPERATION DUSKFALL', VW / 2 - textW('OPERATION DUSKFALL', 2) / 2, 92, '#c07a50', 2);
  const lines = TOUCH ? [
    ['LEFT THUMB', 'DRAG TO MOVE'], ['PUSH FAR', 'SPRINT'], ['FIRE', 'HOLD TO SHOOT'], ['JUMP', 'JUMP / STAND UP'],
    ['CRCH', 'CROUCH / STAND'], ['PRONE', 'GO PRONE'], ['RLD', 'RELOAD'],
  ] : [
    ['A / D', 'MOVE'], ['SHIFT', 'SPRINT'], ['SPACE', 'JUMP'], ['S', 'CROUCH / STAND'],
    ['C', 'GO PRONE'], ['J OR CLICK', 'FIRE'], ['R', 'RELOAD'], ['F / M', 'FULLSCREEN / MUTE'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 122 + i * 10;
    text(hctx, k, VW / 2 - 8 - textW(k), y, '#e0b05a'); text(hctx, v, VW / 2 + 8, y, '#c8c0a8');
  });
  if (Math.floor(time * 2) % 2) { const t = TOUCH ? 'TAP TO DEPLOY' : 'PRESS ENTER TO DEPLOY'; text(hctx, t, VW / 2 - textW(t, 2) / 2, 216, '#ffffff', 2); }
}
function drawEnd() {
  const a = Math.min(0.6, endT * 0.6);
  hctx.fillStyle = `rgba(5,5,7,${a})`; hctx.fillRect(0, 0, VW, VH);
  if (endT < 0.5) return;
  const win = state === 'win';
  const t = win ? 'MISSION COMPLETE' : 'KILLED IN ACTION';
  text(hctx, t, VW / 2 - textW(t, 3) / 2, 90, win ? '#b8d070' : '#e05040', 3);
  const acc = stats.shots ? Math.round(stats.hits / stats.shots * 100) : 0;
  const secs = Math.floor(stats.time || 0);
  const rows = [['KILLS', stats.kills], ['ACCURACY', acc + '%'], ['TIME', Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')]];
  rows.forEach(([k, v], i) => { text(hctx, k, VW / 2 - 70, 130 + i * 11, '#9a927c'); text(hctx, String(v), VW / 2 + 70 - textW(String(v)), 130 + i * 11, '#e8e0c8'); });
  if (Math.floor(time * 2) % 2) { const t = TOUCH ? 'TAP TO CONTINUE' : 'PRESS ENTER'; text(hctx, t, VW / 2 - textW(t, 2) / 2, 186, '#ffffff', 2); }
}

// ================================================================ LOOP =====
let last = 0;
function frame(ts) {
  const dt = Math.min(1 / 30, (ts - last) / 1000 || 0); last = ts;
  if (!window.__manual) {
    if (isPortrait()) { for (const k in K) K[k] = false; }   // paused until the phone is turned sideways
    else step(dt);
    present();
  }
  requestAnimationFrame(frame);
}
function step(dt) {
  time += dt;
  if (hit('KeyM')) muted = !muted;
  const prevCam = camX;
  if (state === 'title') {
    if (hit('Enter', 'Space')) { state = 'play'; reset(); stats.start = time; }
  } else {
    if (state === 'play' || state === 'dead' || state === 'win') {
      updatePlayer(dt); advancePlayerPhase(dt);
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
    }
    if (state === 'play' && player.dead && player.deathT > 1.6) { state = 'dead'; endT = 0; stats.time = time - stats.start; }
    if (state === 'win' && !stats.time) stats.time = time - stats.start;
    if (state === 'dead' || state === 'win') { endT += dt; if (endT > 1 && hit('Enter')) { state = 'play'; reset(); stats.start = time; } }
  }
  // camera: frac(cam) tracks the player so the hero never jitters against the scroll
  const p = player;
  const want = clamp(p.face * 60 + p.vx * 0.35, -90, 90);
  camLook += (want - camLook) * (1 - Math.exp(-dt * 2.2));
  let cx = p.x - VW / 2 + Math.round(camLook);
  if (boss.active && !boss.dead || (boss.dead && camLock > 0)) camLock = Math.min(1, camLock + dt * 0.8);
  if (camLock > 0) cx = lerp(cx, ARENA_L, smoothstep(camLock));
  camX = clamp(cx, 0, LEVEL_END - VW);
  shake = Math.max(0, shake - dt * 10); hurtFlash = Math.max(0, hurtFlash - dt); msgT = Math.max(0, msgT - dt);
  updateAtmos(dt, camX - prevCam);
  for (const c in P) delete P[c];
}
function present() {
  drawWorld(); drawHUD();
  // present: whole-world sub-pixel scroll + shake, HUD on top
  const k = S * DPR;
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  sctx.fillStyle = '#000'; sctx.fillRect(0, 0, screen.width, screen.height);
  sctx.drawImage(world, 0, 0, VW + 2, VH, Math.round((-(camX - camI) + sx) * k), Math.round(sy * k), Math.round((VW + 2) * k), Math.round(VH * k));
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
    stance: player.stance, kills: stats.kills, cam: Math.round(camX), boss: boss.active ? boss.hp : null };
};
function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

// =============================================================== BOOT ======
(async function boot() {
  const keys = Object.keys(A);
  const imgs = await Promise.all(keys.map(k => loadImg(A[k])));
  keys.forEach((k, i) => IMG[k] = imgs[i]);
  for (const k of ['player', 'enemy', 'boss']) IMG[k + '_w'] = whiteVersion(IMG[k]);
  buildOverlays();
  reset();
  requestAnimationFrame(frame);
})();
