// =============================================================================
//  FRONTLINE - gameplay systems layered on top of game.js: settings & progression,
//  scoring & feedback, enemy types, props, pickups, objectives, weather, menus.
//  Concatenated last, so it shares the global scope of weapons/config/game/ui.
// =============================================================================

// ======================================================= settings / profile ==
const SETTINGS = Object.assign({}, SETTINGS_DEFAULT);
const PROFILE = { kills: 0, missions: 0, wins: 0, bestScore: 0, bestGrade: '-', seen: {} };
function loadJSON(key, into) { try { const s = JSON.parse(localStorage.getItem(key)); if (s && typeof s === 'object') Object.assign(into, s); } catch (e) {} }
function saveSettings() { try { localStorage.setItem('frontline.settings', JSON.stringify(SETTINGS)); localStorage.setItem('frontline.bind', JSON.stringify(BIND)); } catch (e) {} }
function saveProfile() { try { localStorage.setItem('frontline.profile', JSON.stringify(PROFILE)); } catch (e) {} }
loadJSON('frontline.settings', SETTINGS); loadJSON('frontline.profile', PROFILE); loadJSON('frontline.bind', BIND);
if (!DIFFICULTY[SETTINGS.difficulty]) SETTINGS.difficulty = SETTINGS_DEFAULT.difficulty;
if (!WEATHER.order.includes(SETTINGS.weather)) SETTINGS.weather = SETTINGS_DEFAULT.weather;
if (!PROFILE.seen) PROFILE.seen = {};
for (const a in DEFAULT_BIND) if (!Array.isArray(BIND[a]) || !BIND[a].length) BIND[a] = DEFAULT_BIND[a].slice();
const masterVol = () => MASTER_VOL * SETTINGS.volume;
const DIFF = () => DIFFICULTY[SETTINGS.difficulty] || DIFFICULTY.normal;

// ----------------------------------------------------------------- unlocks --
const weaponUnlocked = id => PROFILE.kills >= (UNLOCK.weapons[id] || 0);
const armorUnlocked = k => PROFILE.kills >= (UNLOCK.armor[k] || 0);
const grenUnlocked = i => PROFILE.kills >= (UNLOCK.grenades[i] || 0);
function sanitizeLoadout() {
  const fix = (cfg, fallback) => { if (!WDEF[cfg.id] || !weaponUnlocked(cfg.id)) { const n = newGunCfg(fallback, fallback === 'm4a1' ? { optic: 'reddot' } : {}); cfg.id = n.id; cfg.att = n.att; } };
  fix(LOADOUT.primary, 'm4a1'); fix(LOADOUT.secondary, 'mp5');
  if (!armorUnlocked(LOADOUT.armor)) LOADOUT.armor = 'standard';
  if (!grenUnlocked(LOADOUT.gren)) LOADOUT.gren = 0;
}
sanitizeLoadout();
function unlockText(kind, key) {
  const n = kind === 'weapons' ? UNLOCK.weapons[key] : kind === 'armor' ? UNLOCK.armor[key] : UNLOCK.grenades[key];
  return n ? 'UNLOCKS AT ' + n + ' KILLS' : '';
}

// ------------------------------------------------------------ key naming ----
const KEY_LABELS = { Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'R SHIFT', ControlLeft: 'CTRL', Escape: 'ESC', Tab: 'TAB', Enter: 'ENTER',
  ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Mouse: 'MOUSE', Backspace: 'BKSP' };
const TOUCH_LABELS = { fire: 'FIRE', reload: 'RLD', crouch: 'CRCH', prone: 'PRONE', nade: 'NADE', swap: 'SWAP', jump: 'JUMP', steady: 'STDY', peek: 'PEEK', use: 'USE', strike: 'AIR' };
function codeLabel(c) { return KEY_LABELS[c] || c.replace(/^Key/, '').replace(/^Digit/, '').toUpperCase(); }
function keyName(a) { return TOUCH ? (TOUCH_LABELS[a] || a.toUpperCase()) : codeLabel((BIND[a] || ['?'])[0]); }

// ============================================================ slow motion ====
let timeScale = 1, slowT = 0, slowScale = 1;
function slowmo(scale, secs) {
  if (!SETTINGS.slowmo) return;
  if (slowT <= 0 || scale < slowScale) slowScale = scale;
  slowT = Math.max(slowT, secs);
}
function slowFactor(dt) { if (slowT > 0) { slowT -= dt; return slowScale; } return 1; }

// ====================================================== scoring & feedback ===
let streakMsg = null, bannerMsg = null;
function addScore(n) { stats.score += Math.round(n * DIFF().score); }
function hitMark(x, y, kill) { parts.push({ kind: 'hitm', x, y, life: kill ? FEEDBACK.killLife : FEEDBACK.hitLife, max: kill ? FEEDBACK.killLife : FEEDBACK.hitLife, kill }); }
// one message channel: a single centre banner at a time, queued; threat warnings (red) jump the queue
let bannerQ = [];
const MSG = { gap: 0.25, maxQ: 3, controlsSecs: 6, controlsPlays: 3 };
function bannerPrio(col) { return /^#e0(5|6)/.test(col) ? 2 : 1; }
function banner(txt, secs = 2.2, col = '#e8d8b0') {
  const m = { txt, t: secs, max: secs, col, prio: bannerPrio(col) };
  if (bannerMsg && bannerMsg.txt === txt) { bannerMsg.t = Math.max(bannerMsg.t, secs * 0.6); return; }
  if (bannerQ.some(q => q.txt === txt)) return;
  if (!bannerMsg) { bannerMsg = m; streakMsg = null; return; }
  if (m.prio > bannerMsg.prio && bannerMsg.max - bannerMsg.t > 0.6) { bannerMsg = m; return; }   // a threat warning cuts in
  bannerQ.push(m); bannerQ.sort((a, b) => b.prio - a.prio);
  while (bannerQ.length > MSG.maxQ) bannerQ.pop();
}
let bannerGap = 0;
function updateBanners(dt) {
  if (bannerMsg && (bannerMsg.t -= dt) <= 0) { bannerMsg = null; bannerGap = MSG.gap; }
  if (!bannerMsg && bannerQ.length && (bannerGap -= dt) <= 0) { bannerMsg = bannerQ.shift(); streakMsg = null; }
}
function controlsShowing() { return state === 'play' && PROFILE.controlsSeen !== undefined && PROFILE.controlsSeen <= MSG.controlsPlays && time - stats.start < MSG.controlsSecs; }
function onKill(e, how) {
  const T = e.T, F = FEEDBACK;
  stats.byType[e.type] = (stats.byType[e.type] || 0) + 1;
  PROFILE.kills++;
  stats.streak = time - stats.lastKill < F.streakWindow ? stats.streak + 1 : 1;
  stats.lastKill = time; stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  let pts = T.score;
  if (how.head) { pts += SCORE.headshot; stats.headshots++; }
  if (stats.streak > 1) pts += SCORE.streak * (stats.streak - 1);
  if (how.barrel) { pts += SCORE.barrelKill; stats.barrelKills++; }
  if (how.nade) stats.nadeKills++;
  addScore(pts);
  if (stats.streak >= 2 && !bannerMsg) streakMsg = { txt: F.streakNames[Math.min(stats.streak, F.streakNames.length - 1)], t: F.streakShow, max: F.streakShow };
  hitMark(e.x, e.y - 30, true);
  if (how.head && how.dist > F.slowmo.longHead.range) slowmo(F.slowmo.longHead.scale, F.slowmo.longHead.secs);
}

// ================================================================= hints =====
let hintQ = [], hintCur = null;
function hint(id) {
  if (!SETTINGS.hints || PROFILE.seen[id] || (hintCur && hintCur.id === id) || hintQ.some(h => h.id === id)) return;
  hintQ.push({ id, t: HINT_TIME });
}
function hintText(id) {
  const h = HINTS.find(x => x[0] === id); if (!h) return '';
  return h[1].replace(/\[(\w+)\]/g, (m, a) => '[' + keyName(a) + ']');
}
function updateHints(dt) {
  if (hintCur) { hintCur.t -= dt; if (hintCur.t <= 0) hintCur = null; }
  if (!hintCur && hintQ.length && !bannerMsg && !controlsShowing()) { hintCur = hintQ.shift(); PROFILE.seen[hintCur.id] = 1; saveProfile(); }
}

// ========================================================= player extras =====
function extendPlayer(p) {
  Object.assign(p, { slideT: 0, slideCd: 0, slideDir: 1, shield: 0, boostT: 0, supp: 0, recoil: 0, breath: RECOIL.breath.max, breathLock: 0,
    kickPx: 0, peek: 1, campT: 0, campX: 0, flushCd: 0, holding: false, cover: false, sprintT: 0, swayPhase: Math.random() * 10, lastDmgT: -9, invuln: 0 });
  if (RUN) { p.hpMax = Math.round(p.hpMax * (1 + perkVal('vitality'))); p.hp = p.hpMax; p.nades += perkVal('bandolier'); }
}
let hitStopT = 0;
function hitStop(secs) { if (SETTINGS.slowmo) hitStopT = Math.max(hitStopT, secs); }
function blindNow() { const p = player; return p.cover && p.stance === 'crouch' && p.peek < COVER.hunker.fireAt && Math.abs(p.vx) <= 4; }
function hunkerDrop() {                                    // how far the hitbox sinks while hunkered behind cover
  const p = player; if (!p.cover || p.peek >= 1) return 0;
  return (COVER.hunker.drop[p.stance === 'prone' ? 'prone' : 'crouch'] || 0) * (1 - p.peek);
}
function shove(e, dir, dmg) {                              // bullets push soldiers back a little
  const K = HANDLING.knock; e.kb = clamp((e.kb || 0) + dir * dmg * K.perDmg * (e.T.knock === undefined ? 1 : e.T.knock), -K.max, K.max);
}
function updateShove(dt) {
  const K = HANDLING.knock;
  for (const e of enemies) {
    if (!e.kb) continue;
    if (e.dead || Math.abs(e.kb) < K.stopBelow) { e.kb = 0; continue; }
    const nx = e.x + e.kb * dt;
    if (!boxes.some(b => nx > b.x - 4 && nx < b.x + b.w + 4 && e.y > b.y + 4)) e.x = clamp(nx, 12, LEVEL_END - 12); else e.kb = 0;
    e.kb *= Math.max(0, 1 - K.decay * dt);
  }
}
function coverImpact(p, bl) {                              // bullets chew up cover: chips, sand, sparks and lasting dents
  const cfg = PROPS[p.type] || {}, I = COVER.impact, cols = cfg.debris || ['#555'], dir = -sign(bl.vx);
  if (cfg.impact === 'spark') spark(bl.x, bl.y);
  else if (cfg.impact === 'sand') { dust(bl.x, bl.y, false); for (let i = 0; i < I.sand; i++) parts.push({ kind: 'px', x: bl.x, y: bl.y, vx: dir * rand(10, 60), vy: rand(-60, -10), g: 300, life: rand(0.25, 0.5), col: cols[(Math.random() * cols.length) | 0] }); }
  else for (let i = 0; i < I.chips; i++) parts.push({ kind: 'px', x: bl.x, y: bl.y, vx: dir * rand(20, 100), vy: rand(-110, -20), g: 520, life: rand(0.3, 0.6), col: cols[(Math.random() * cols.length) | 0] });
  (p.dents = p.dents || []).push({ dx: bl.x - p.x, dy: bl.y - p.y }); if (p.dents.length > I.dents) p.dents.shift();
}
function trySlide() {
  const p = player;
  if (p.slideT > 0 || p.slideCd > 0 || p.stance !== 'stand' || !p.ground || !p.sprinting || Math.abs(p.vx) < SLIDE.minSpeed || p.trans || p.reload) return false;
  p.slideT = SLIDE.time; p.slideCd = SLIDE.cooldown + SLIDE.time; p.slideDir = sign(p.vx); p.slideDust = 0;
  p.stance = 'crouch'; p.vx = p.slideDir * SLIDE.speed; SFX.step(1.6); dust(p.x, p.y, true);
  return true;
}
function inCover(p) {
  if (p.stance === 'stand' || p.trans || !p.ground) return false;
  const need = SUPPRESS.coverMin[p.stance] || 0;
  return boxes.some(b => p.y - b.y >= need && p.x > b.x - SUPPRESS.coverRange && p.x < b.x + b.w + SUPPRESS.coverRange);
}
function updatePlayerExtras(dt) {
  const p = player;
  p.slideCd -= dt; p.boostT = Math.max(0, p.boostT - dt); p.invuln = Math.max(0, p.invuln - dt);
  if (p.slideT > 0 && (p.stance !== 'crouch' || p.trans)) p.slideT = 0;
  p.recoil = Math.max(0, p.recoil - RECOIL.recover * dt);
  p.cover = inCover(p);
  p.kickPx = Math.max(0, (p.kickPx || 0) - HANDLING.kick.recover * dt);
  { const H = COVER.hunker;                                                 // hunker behind cover, rise to peek or fire
    const blindable = p.stance === 'crouch', moving = Math.abs(p.vx) > 4;
    const up = !p.cover || moving || act('peek') || (!blindable && (act('fire') || p.fireBuf > 0 || time - p.lastShot < H.hold)) || (!p.lastBlind && time - p.lastShot < H.hold);
    p.peek = clamp(p.peek + (up ? dt / H.up : -dt / H.down), 0, 1);
    if (p.cover) hint('hunker'); }
  { const C = COVER.camp; p.flushCd -= dt;                                  // sitting in one spot of cover too long draws a response
    if (!p.cover || Math.abs(p.x - p.campX) > C.radius) { p.campX = p.x; p.campT = 0; } else p.campT += dt;
    if (p.campT >= C.time && p.flushCd <= 0 && !boss.active && state === 'play') flushCamper(); }
  p.supp = Math.max(0, p.supp - SUPPRESS.decay * dt);
  const B = RECOIL.breath, still = Math.abs(p.vx) < B.stillSpeed && p.ground && !p.sprinting;
  const want = act('steady') && still && p.breathLock <= 0 && p.breath > 0;
  p.holding = want;
  if (want) { p.breath -= dt; if (p.breath <= 0) { p.breath = 0; p.holding = false; p.breathLock = B.cooldown; } }
  else { p.breathLock = Math.max(0, p.breathLock - dt); if (p.breathLock <= 0) p.breath = Math.min(B.max, p.breath + B.regen * dt); }
  p.sprintT = p.sprinting ? p.sprintT + dt : 0;
  if (p.sprintT > 1.2) hint('slide');
  if (p.slideT > 0) {
    p.slideT -= dt;
    p.slideDust = (p.slideDust || 0) - dt;
    if (p.slideDust <= 0 && p.ground) { p.slideDust = SLIDE.dustEvery; dust(p.x - p.slideDir * 6, p.y, false); }
  }
}
function flushCamper() {
  const p = player, C = COVER.camp; p.campT = 0; p.flushCd = C.cooldown;
  spawnFlanker(C.flanker);
  let gave = false;
  for (const e of enemies) {
    if (e.dead || !e.alert || e.x < camX - 40 || e.x > camX + VW + 40) continue;
    if (e.nades <= 0 && !gave && e.T.melee === undefined) { e.nades = C.giveNades; gave = true; }
    if (e.nades > 0) e.nadeCd = Math.min(e.nadeCd || 0, C.nadeCd);
  }
  parts.push({ kind: 'label', x: p.x, y: p.y - 70, txt: C.label, life: 1.4 }); SFX.warn();
}
function aimOffset() {                                     // radians (negative = up) added to every shot and shown by the reticle
  const p = player, g = p.gst, key = p.stance === 'prone' ? 'prone' : p.stance === 'crouch' ? 'crouch' : 'stand';
  let amp = RECOIL.swayAmp[key];
  if (Math.abs(p.vx) > RECOIL.breath.stillSpeed || !p.ground) amp *= RECOIL.swayMove;
  if (g.bipod && key !== 'stand') amp *= RECOIL.swayBipod;
  if (g.look > 0) amp *= RECOIL.swayScope;
  if (p.breathLock > 0) amp *= RECOIL.swayWinded;
  if (p.holding) amp = 0;
  const [f1, f2] = RECOIL.swayFreq;
  const sway = (Math.sin(time * f1 + p.swayPhase) + 0.6 * Math.sin(time * f2 + 1.7 * p.swayPhase)) * amp;
  return sway - p.recoil * RECOIL.climb * RECOIL.stance[key];
}
function currentSpread() {                                  // base spread used for the shot and the reticle ring
  const p = player, st = p.gst, moving = Math.abs(p.vx) > 5;
  let sp = st.spread * (p.stance === 'prone' ? 0.3 : p.stance === 'crouch' ? 0.6 : 1) + (moving ? 0.02 * st.move : 0) + (!p.ground ? 0.035 : 0);
  if (st.bipod && p.stance !== 'stand') sp *= 0.6;
  return sp * (1 + p.recoil * RECOIL.spreadGain) + p.supp * SUPPRESS.spread;
}
function playerDamageMult() { return (player.boostT > 0 ? PICKUPS.boost.mult : 1) * (1 + perkVal('firepower')); }
function drawReticle() {
  if (!SETTINGS.reticle || player.dead || state !== 'play') return;
  const o = aimInfo(), p = player, a = (p.face > 0 ? 0 : Math.PI) + (p.face > 0 ? 1 : -1) * aimOffset();
  const d = RECOIL.reticleDist, cx = o.x + Math.cos(a) * d - camI, cy = o.y + Math.sin(a) * d;
  const R = HANDLING.reticle, r = clamp(currentSpread() * d * R.scale, R.min, R.max);
  if (p.recoil > R.bloomAt) {                                              // bloom ring shows how far the shots will wander
    ctx.fillStyle = RECOIL.reticleColor; ctx.globalAlpha = R.bloomAlpha;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(Math.round(cx + sx * r * 0.75), Math.round(cy + sy * r * 0.75), 1, 1);
  }
  ctx.fillStyle = p.holding ? R.steadyColor : RECOIL.reticleColor; ctx.globalAlpha = 0.75;
  ctx.fillRect(Math.round(cx - r - 2), Math.round(cy), 2, 1); ctx.fillRect(Math.round(cx + r), Math.round(cy), 2, 1);
  ctx.fillRect(Math.round(cx), Math.round(cy - r - 2), 1, 2); ctx.fillRect(Math.round(cx), Math.round(cy + r), 1, 2);
  ctx.fillRect(Math.round(cx), Math.round(cy), 1, 1);
  ctx.globalAlpha = 1;
}
SFX.whiz = function () { sNoise({ type: 'bandpass', freq: rand(2600, 3800), q: 2, gain: 0.07, decay: 0.03, dur: 0.12 }); };
SFX.thunder = function (d = 0) { sNoise({ freq: 220, gain: 0.8, decay: 0.9, dur: 2.6, rate: 0.5, delay: d }); sTone({ freq: 48, slide: 30, gain: 0.5, decay: 0.7, dur: 1.4, delay: d }); };
SFX.crate = function () { sNoise({ type: 'bandpass', freq: 500, gain: 0.35, decay: 0.07, dur: 0.25 }); sNoise({ type: 'highpass', freq: 2200, gain: 0.12, decay: 0.03, dur: 0.1 }); };
SFX.warn = function () { sTone({ freq: 880, gain: 0.07, decay: 0.05, dur: 0.1 }); sTone({ freq: 660, gain: 0.07, decay: 0.05, dur: 0.1, delay: 0.1 }); };

// ============================================================ suppression ====
function nearMissPlayer(bl) {
  const p = player, pb = playerBox();
  const d = Math.hypot(clamp(bl.x, pb.x0, pb.x1) - bl.x, clamp(bl.y, pb.y0, pb.y1) - bl.y);
  if (d < SUPPRESS.radius) { bl.supp = 1; p.supp = Math.min(SUPPRESS.max, p.supp + SUPPRESS.perBullet * (p.cover ? SUPPRESS.coverScale : 1)); SFX.whiz(); }
}
function nearMissEnemies(bl) {
  for (const e of enemies) {
    if (e.dead || (bl.nm && bl.nm.has(e)) || (bl.hit && bl.hit.has(e))) continue;
    const eb = enemyBox(e);
    if (Math.hypot(clamp(bl.x, eb.x0, eb.x1) - bl.x, clamp(bl.y, eb.y0, eb.y1) - bl.y) < AI.nearMiss) {
      (bl.nm = bl.nm || new Set()).add(e);
      e.flinch = AI.flinchTime; wake(e);
      if (e.stance === 'stand' && e.T.crouches && !e.trans && !e.reload && Math.random() < AI.crouchChance) e.wantCrouch = true;
    }
  }
}

// ============================================================ damage hooks ===
function applyDamageToPlayer(d, selfInflicted) {              // difficulty scaling then armor shield; returns the health damage
  const p = player;
  if (!selfInflicted) d *= DIFF().enemyDmg * runMult('dmg');
  if (p.shield > 0) { const a = Math.min(p.shield, d); p.shield -= a; d -= a; }
  stats.damage += d; p.lastDmgT = time;
  return d;
}
function regenStep(dt) {
  const p = player, D = DIFF();
  if (!D.regen) return;
  const delay = (p.cover ? Math.min(D.regenDelay, SUPPRESS.coverRegenDelay) : D.regenDelay) * (1 - perkVal('medic'));
  if (p.noDmg > delay && p.hp < p.hpMax) p.hp = Math.min(p.hpMax, p.hp + 9 * dt);
}

// ================================================================ pickups ====
function spawnPickup(type, x, dir = 1, n = 0) { pickups.push({ x: x + dir * (10 + n * 9), y: GY - 6, vy: -80, type, t: 0 }); }
function dropLoot(e, dir) {
  const D = DIFF();
  let n = 0;
  if (e.nades > 0 && PICKUPS.carriedGrenadeDrop) spawnPickup('nade', e.x, dir, n++);
  for (const [type, chance] of Object.entries(e.T.drop || {})) if (n < 2 && Math.random() < chance * D.drops * runMult('drops')) spawnPickup(type, e.x, dir, n++);
}
function applyPickup(k) {
  const p = player;
  if (k.type === 'ammo') {
    const add = Math.round(Math.max(Math.round(p.gst.mag * 1.5), PICKUPS.ammo.floor) * (1 + perkVal('scav'))), cap = Math.max(p.gst.mag * PICKUPS.ammo.capMags, PICKUPS.ammo.minCap);
    p.reserve = Math.min(cap, p.reserve + add);
    const o = p.guns[1 - p.cur], os = gunStats(o.cfg);                      // the holstered gun gets a share too
    o.reserve = Math.min(Math.max(os.mag * PICKUPS.ammo.capMags, PICKUPS.ammo.minCap), o.reserve + Math.round(add * PICKUPS.ammo.otherShare));
    return '+' + add + ' AMMO';
  }
  if (k.type === 'nade') { p.nades = Math.min(PICKUPS.nade.cap + perkVal('bandolier'), p.nades + 1); return PICKUPS.nade.label; }
  if (k.type === 'armor') { p.shield = Math.min(PICKUPS.armor.max, p.shield + PICKUPS.armor.gain); return PICKUPS.armor.label; }
  if (k.type === 'boost') { p.boostT = PICKUPS.boost.secs; return PICKUPS.boost.label; }
  p.hp = Math.min(p.hpMax, p.hp + PICKUPS.med.heal); return PICKUPS.med.label;
}
function drawExtraPickup(k, x, y) {
  if (k.type === 'armor') {
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 6, y - 10, 12, 10);
    ctx.fillStyle = '#3a5a8a'; ctx.fillRect(x - 5, y - 9, 10, 8); ctx.fillStyle = '#6a8ab8'; ctx.fillRect(x - 5, y - 9, 10, 1);
    ctx.fillStyle = '#c8d8f0'; ctx.fillRect(x - 1, y - 8, 2, 6); ctx.fillRect(x - 3, y - 6, 6, 2);
  } else {
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 6, y - 10, 12, 10);
    ctx.fillStyle = '#8a4a1a'; ctx.fillRect(x - 5, y - 9, 10, 8); ctx.fillStyle = '#e0902a'; ctx.fillRect(x - 5, y - 9, 10, 1);
    ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x - 1, y - 8, 2, 3); ctx.fillRect(x - 3, y - 5, 6, 2); ctx.fillRect(x - 1, y - 3, 2, 1);
  }
}

// ================================================================= props =====
let decals = [], fuses = [];
function propCenter(p) { return { x: p.x + p.w / 2, y: p.y + p.h / 2 }; }
function removeProp(p) {
  const i = props.indexOf(p); if (i >= 0) props.splice(i, 1);
  const bi = boxes.findIndex(b => b.prop === p); if (bi >= 0) boxes.splice(bi, 1);
  for (const q of props) if (q.stackedOn === p) {                          // anything stacked on it drops to the ground
    q.stackedOn = null; q.y = GY - q.h;
    const b = boxes.find(x => x.prop === q), d = PROP_DEF[q.type];
    if (b) { b.y = q.y + d.top; b.h = GY - b.y; }
  }
}
function breakProp(p) {
  const c = propCenter(p), cfg = PROPS[p.type] || {};
  removeProp(p); SFX.crate();
  const cols = cfg.debris || ['#555'];
  for (let i = 0; i < 12; i++) parts.push({ kind: 'px', x: c.x + rand(-p.w / 2, p.w / 2), y: c.y + rand(-p.h / 3, p.h / 3), vx: rand(-90, 90), vy: rand(-170, -40), g: 520, life: rand(0.5, 1.1), col: cols[(Math.random() * cols.length) | 0], stick: true });
  dust(c.x, GY, true);
  if (p.target) { addScore(OPERATION.targets.score); parts.push({ kind: 'label', x: c.x, y: c.y - 24, txt: OPERATION.targets.label, life: 1.2 }); }
  if (cfg.drop && !p.target && Math.random() < cfg.drop * DIFF().drops) spawnPickup(['ammo', 'med', 'armor', 'nade'][(Math.random() * 4) | 0], c.x, 0);
}
function detonateProp(p) {
  const c = propCenter(p), B = (PROPS[p.type] && PROPS[p.type].blast) || PROPS.barrel;
  removeProp(p);
  decals.push({ x: c.x, y: GY });
  explode(c.x, GY - 6, B.radius, B.damage, 'world');
  if (p.type === 'truck') truckExtras(c);
}
function damageProp(p, dmg) {
  if (!p.hpMax || p.dead) return;
  p.hp -= dmg;
  if (p.hp <= 0) {
    p.dead = true;
    if (p.explosive) fuses.push({ p, t: 0.05 }); else breakProp(p);
  }
}
function hitProp(p, bl) { damageProp(p, bl.dmg * (PROPS.damageFrom[bl.owner] || 0)); }
function propBlast(x, y, R, dmg) {                                         // explosion damage to destructible props, chaining barrels
  for (const p of props.slice()) {
    if (!p.hpMax || p.dead) continue;
    const c = propCenter(p), d = Math.hypot(c.x - x, c.y - y);
    if (d > R + p.w / 2) continue;
    const f = 1 - Math.min(1, d / (R + p.w / 2));
    if (p.explosive) { if (!p.dead) { p.dead = true; fuses.push({ p, t: rand(...PROPS.barrel.chainDelay) }); } }
    else damageProp(p, dmg * f * PROPS.blastScale);
  }
}
function updateFuses(dt) {
  for (const f of fuses) { f.t -= dt; if (f.t <= 0 && !f.done) { f.done = true; detonateProp(f.p); } }
  fuses = fuses.filter(f => !f.done);
  for (const p of props) if (p.explosive && !p.dead && p.hp < p.hpMax * 0.6 && Math.random() < PROPS.barrel.smoke) {
    parts.push({ kind: 'px', x: p.x + p.w / 2 + rand(-3, 3), y: p.y + 2, vx: rand(-6, 6), vy: rand(-40, -20), g: -10, life: rand(0.4, 0.9), col: '#5a5654' });
  }
}
function drawPropExtras() {                                                // scorch marks, damage cracks, explosive barrel hazard stripes
  for (const d of decals) {
    const x = Math.floor(d.x) - camI; if (x < -40 || x > VWZ + 40) continue;
    const s = PROPS.scorch; ctx.fillStyle = s.color;
    for (let y = -s.ry; y <= s.ry; y++) { const w = Math.round(s.rx * Math.sqrt(1 - (y * y) / (s.ry * s.ry))); ctx.fillRect(x - w, GY - 2 + y, w * 2, 1); }
  }
  for (const p of props) {
    const x = Math.floor(p.x) - camI; if (x < -70 || x > VWZ + 10) continue;
    if (p.explosive && p.type === 'barrel') {
      ctx.fillStyle = PROPS.stripe[0]; ctx.fillRect(x + 1, p.y + 7, p.w - 2, 6);
      ctx.fillStyle = PROPS.stripe[1]; for (let i = 0; i < p.w - 2; i += 4) ctx.fillRect(x + 1 + i, p.y + 7 + ((i >> 2) % 2) * 3, 2, 3);
    }
    if (p.dents) for (const d of p.dents) {
      const dx = Math.floor(p.x + d.dx) - camI, dy = Math.floor(p.y + d.dy);
      ctx.fillStyle = PROPS.crackColor; ctx.fillRect(dx - 1, dy - 1, 2, 2); ctx.fillStyle = 'rgba(255,230,180,.35)'; ctx.fillRect(dx - 1, dy - 2, 2, 1);
    }
    if (p.hpMax && p.hp < p.hpMax * 0.7) {
      ctx.fillStyle = PROPS.crackColor;
      const k = 1 - p.hp / p.hpMax, n = Math.ceil(k * 5);
      for (let i = 0; i < n; i++) { const cx = x + 3 + ((i * 7 + p.x) % (p.w - 6)) | 0, cy = p.y + 3 + ((i * 5) % Math.max(4, p.h - 8)); ctx.fillRect(cx, cy, 1, 3); ctx.fillRect(cx + 1, cy + 2, 2, 1); }
    }
  }
}

// ============================================================ enemy types ====
const ENEMY_STEP = { max: 30, rise: 260, fall: 320, hw: 5 };       // how tall a prop a soldier can climb, and how fast
function newEnemy(x, kind, patrol, type) {
  type = type || ENEMY_KIND_TYPE[kind] || 'rifle';
  const T = ENEMY_TYPES[type], D = DIFF(), hp = T.hp * D.enemyHp * runMult('hp');
  return { x, y: GY, face: -1, kind, type, T, stance: kind === 'crouch' ? 'crouch' : 'stand', hp, hpMax: hp, home: x, patrol,
    alert: false, vx: 0, phase: Math.random(), cd: rand(0.8, 1.6), burst: 0, burstCd: 0, ammo: 15, reload: null, gun: enemyGun(x, T.gunPool),
    shotT: -9, hurtT: 0, flash: 0, dead: false, deathT: 0, trans: null, lastFrame: -1, idleOff: Math.random() * 3,
    nades: kind === 'stand' && (type === 'rifle' || type === 'flanker') && Math.random() < D.carry ? 1 : 0,
    nadeCd: rand(GRENADE.enemy.cdMin, GRENADE.enemy.cdMax), throwT: null, fleeing: false, fleeReact: null,
    flinch: 0, shoutT: 0, meleeCd: 0, standT: 0, snipe: null, dyn: false };
}
function spawnEnemy(x, type, face, opts = {}) {
  const e = newEnemy(x, 'stand', 0, type);
  e.alert = true; e.cd = rand(0.6, 1.2); e.face = face; e.dyn = true; Object.assign(e, opts);
  enemies.push(e); return e;
}
function wake(e, quiet) {
  if (e.stealth && !e.dead) { raiseAlarm(e); return; }
  if (e.alert || e.dead) return;
  e.alert = true; e.cd = rand(0.5, 1.0);
  if (e.kind === 'stand' && e.T.crouches && Math.random() < 0.35) e.wantCrouch = true;
  if (!quiet && e.T.shout) for (const o of enemies) {
    if (o !== e && !o.dead && !o.alert && !(o.shoutT > 0) && Math.abs(o.x - e.x) < e.T.shout) o.shoutT = rand(...AI.shoutDelay);
  }
}
function sniperMuzzle(e) { return { x: e.x + e.face * 16, y: e.y - 38 }; }
function sniperAngle(e) { const pb = playerBox(), m = sniperMuzzle(e); return Math.atan2((pb.y0 + pb.y1) / 2 - m.y, (pb.x0 + pb.x1) / 2 - m.x); }
function updateSniper(e, dt, onScreen, ad) {
  const S = e.T.snipe;
  e.cd -= dt;
  if (!e.snipe) {
    if (e.cd <= 0 && onScreen && ad >= S.minRange && ad <= e.T.range && e.hurtT <= 0) { e.snipe = { t: 0, a: sniperAngle(e), locked: false }; SFX.warn(); }
    return;
  }
  const s = e.snipe; s.t += dt;
  if (e.hurtT > 0 || player.dead) { e.snipe = null; e.cd = 1; return; }
  s.locked = s.t >= S.aimTime - S.lockTime;
  if (!s.locked) s.a = sniperAngle(e);
  if (s.t >= S.aimTime) {
    const m = sniperMuzzle(e);
    bullets.push({ x: m.x, y: m.y, vx: Math.cos(s.a) * S.speed, vy: Math.sin(s.a) * S.speed, owner: 'e', dmg: e.T.dmg, life: 1.5, trail: S.trail });
    flashAt(m.x, m.y, e.face, true); SFX.shot(ad + 40, 2); e.shotT = time; shake = Math.max(shake, 0.6);
    e.snipe = null; e.cd = rand(...e.T.cd);
  }
}
function enemyGround(e, dt, prevX) {                                // climb low props, get stopped by tall ones, fall off edges
  let top = pitAt(e.x) ? GY + PIT_DEPTH : groundAt(e.x);
  for (const b of boxes) if (e.x + ENEMY_STEP.hw > b.x && e.x - ENEMY_STEP.hw < b.x + b.w && b.y < top) top = b.y;
  for (const q of plats) if (e.x + ENEMY_STEP.hw > q.x && e.x - ENEMY_STEP.hw < q.x + q.w && e.y <= q.y + 2 && q.y < top) top = q.y;
  if (e.y - top > ENEMY_STEP.max) { e.x = prevX; e.vx = 0; return; }
  if (top < e.y) e.y = Math.max(top, e.y - ENEMY_STEP.rise * dt);
  else if (top > e.y) e.y = Math.min(top, e.y + ENEMY_STEP.fall * dt);
}
function updateEnemy(e, dt) {
  e.flash -= dt; e.hurtT -= dt;
  if (e.dead) { e.deathT += dt; return; }
  const p = player, T = e.T;
  const dx = p.x - e.x, ad = Math.abs(dx);
  const onScreen = e.x > camX - 30 && e.x < camX + VW + 30;
  e.flinch = Math.max(0, e.flinch - dt); e.meleeCd -= dt;
  if (e.shoutT > 0) { e.shoutT -= dt; if (e.shoutT <= 0) { wake(e, true); if (onScreen) parts.push({ kind: 'label', x: e.x, y: e.y - 56, txt: AI.shoutLabel, life: 0.7 }); } }
  const sees = T.snipe ? T.range : 230;
  if (e.stealth && !e.alert) stealthSense(e, dt, onScreen);
  if (!e.alert && !p.dead && (e.stealth ? e.hp < e.hpMax : (ad < sees && sign(dx) === e.face || ad < 120 || e.hp < e.hpMax)) && onScreen) wake(e);
  if (e.trans) { e.trans.t += dt; if (e.trans.t >= e.trans.dur) { e.stance = e.trans.to; e.trans = null; } e.vx = 0; }
  else if (e.wantCrouch && !e.reload && e.stance === 'stand') {
    e.wantCrouch = false; const a = anim(META.enemy, 'stand2crouch');
    e.trans = { t: 0, dur: a.n * a.ms / 1000, to: 'crouch' }; e.standT = rand(...AI.standBack);
  } else if (e.stance === 'crouch' && e.kind === 'stand' && !e.reload && e.burst <= 0 && e.throwT === null) {
    e.standT -= dt;
    if (e.standT <= 0 && e.flinch <= 0) { const a = anim(META.enemy, 'stand2crouch'); e.trans = { t: 0, dur: a.n * a.ms / 1000, to: 'stand', rev: true }; }
  }
  if (e.reload) {
    e.reload.t += dt; const k = e.reload.t / e.reload.dur;
    if (k > 0.34 && !e.reload.drop) {
      e.reload.drop = 1;
      const a = anim(META.enemy, e.reload.name); const fr = a.from + Math.min(a.n - 1, Math.floor(k * a.n));
      const f = META.enemy.frames[fr]; const pt = framePoint('enemy', fr, e, f.hx, f.hy);
      droppedMag(pt.x, pt.y + 2, e.face, magSpriteName(e.gun.id, e.gun.att.mag));
      if (onScreen) SFX.magout();
    }
    if (k > 0.72 && !e.reload.in) { e.reload.in = 1; if (onScreen) SFX.magin(); }
    if (e.reload.t >= e.reload.dur) { e.reload = null; e.ammo = 15; }
    e.vx = 0;
  }
  let tv = 0;
  // react to player grenades: standing soldiers drop what they are doing and run from the blast
  const thr = e.stance === 'stand' && !e.trans ? grenadeThreat(e) : null;
  if (!thr) { e.fleeing = false; e.fleeReact = null; }
  else if (!e.fleeing) {
    if (e.fleeReact === null) e.fleeReact = rand(GRENADE.enemy.reactMin, GRENADE.enemy.reactMax);
    else if ((e.fleeReact -= dt) <= 0) {
      e.fleeing = true; wake(e, true); e.alert = true; e.burst = 0; e.reload = null; e.throwT = null; e.snipe = null;
      if (onScreen) parts.push({ kind: 'label', x: e.x, y: e.y - 56, txt: '!', life: 0.7 });
    }
  }
  e.nadeCd -= dt;
  if (e.fleeing) {
    e.face = thr.x === e.x ? e.face : sign(e.x - thr.x);
    tv = e.face * GRENADE.enemy.fleeSpeed;
  } else if (!e.alert) {
    if (e.patrol > 0) {
      tv = e.face * 16;
      if (e.x > e.home + e.patrol) e.face = -1; else if (e.x < e.home - e.patrol) e.face = 1;
    }
  } else if (!p.dead) {
    e.face = sign(dx);
    if (e.throwT !== null) {
      e.throwT -= dt;
      if (e.throwT <= 0) { e.throwT = null; throwEnemyNade(e); e.cd = rand(0.8, 1.4); }
    } else if (wantsToThrow(e, onScreen, ad)) {
      e.throwT = GRENADE.enemy.windup;
      parts.push({ kind: 'label', x: e.x, y: e.y - 56, txt: 'GRENADE!', life: 1.0 });
    }
    if (T.snipe) updateSniper(e, dt, onScreen, ad);
    else {
      if (e.stance === 'stand' && !e.reload && !e.trans && (e.burst <= 0 || T.moveFiring) && e.throwT === null) {
        if (ad > T.hold[1]) tv = e.face * T.advance; else if (ad < T.hold[0]) tv = -e.face * T.retreat;
      }
      e.cd -= dt;
      if (e.cd <= 0 && e.burst <= 0 && e.throwT === null && !e.reload && !e.trans && e.hurtT <= 0 && e.flinch <= 0 && onScreen && ad < T.range) {
        if (e.ammo <= 0) { const name = e.stance === 'crouch' ? 'reloadcrouch' : 'reload'; const a = anim(META.enemy, name); e.reload = { name, t: 0, dur: a.n * a.ms / 1000 }; }
        else { e.burst = T.burst[0] + ((Math.random() * (T.burst[1] - T.burst[0] + 1)) | 0); e.burstCd = 0; e.burstShot = 0; }
      }
      if (e.burst > 0) {
        e.burstCd -= dt; if (!T.moveFiring) tv = 0;
        if (e.burstCd <= 0) {
          e.burst--; e.burstCd = 0.13; e.ammo--;
          fireEnemy(e);
          if (e.burst <= 0 || e.ammo <= 0) { e.burst = 0; e.cd = rand(...T.cd); }
        }
      }
    }
    if (T.melee && ad < T.melee.range && e.meleeCd <= 0 && Math.abs(p.y - e.y) < 30) {
      e.meleeCd = T.melee.cd; damagePlayer(T.melee.dmg, sign(dx)); SFX.flesh(); p.vx += sign(dx) * 60;
    }
  }
  e.vx += clamp(tv - e.vx, -200 * dt, 200 * dt);
  const px = e.x; e.x += e.vx * dt;
  enemyGround(e, dt, px);
  e.phase += e.vx * e.face * dt / anim(META.enemy, 'walk').dist;
}
function killEnemy(e, dir, how = {}) {
  e.dead = true; e.deathT = 0; e.reload = null; e.trans = null; e.snipe = null; e.face = -dir || e.face; stats.kills++;
  e.deathAnim = (how.head || how.nade || how.barrel || Math.random() < 0.5) ? 'death' : 'death2';   // fall back, or crumple forward
  if (how.head) {                                             // helmet pops off, spray from the head
    const hy = e.y - 27;
    for (let i = 0; i < 7; i++) parts.push({ kind: 'px', x: e.x + e.face * 2, y: hy + rand(-2, 2), vx: (dir || 1) * rand(25, 95) + rand(-15, 15), vy: rand(-150, -50), g: 420, life: rand(0.5, 0.9), col: i < 4 ? '#3f4a2c' : '#5a6a3c', stick: true });
    blood(e.x, hy, dir || 1);
  }
  onKill(e, how);
  dropLoot(e, dir);
  if (!how.nade && !how.barrel) hitStop(how.head ? HANDLING.hitStop.head : HANDLING.hitStop.kill);
}

// ================================================================== boss =====
let waves = [];
const bossStage = () => boss.hp / boss.max > BOSS.phases[0] ? 0 : boss.hp / boss.max > BOSS.phases[1] ? 1 : 2;
function pickAttack(stage) {
  const t = BOSS.attacks[stage]; let r = Math.random() * Object.values(t).reduce((a, b) => a + b, 0);
  for (const k in t) { r -= t[k]; if (r <= 0) return k; }
  return 'fire';
}
function spawnAdds() {
  const n = BOSS.adds.count[0] + ((Math.random() * (BOSS.adds.count[1] - BOSS.adds.count[0] + 1)) | 0);
  for (let i = 0; i < n; i++) {
    const type = BOSS.adds.types[(Math.random() * BOSS.adds.types.length) | 0];
    spawnEnemy(camX + VW + BOSS.adds.edge + i * 22, type, -1, { isAdd: true });
  }
}
function hurtBoss(dmg) {
  const b = boss; if (!b.active || b.dead) return;
  if (b.st === 'stagger') dmg *= BOSS.stagger.vuln; else if (b.st === 'recover') dmg *= BOSS.charge.recoverVuln;
  b.hp -= dmg; b.flash = 0.05;
  b.acc += dmg; b.accT = BOSS.stagger.window;
  if (b.hp <= 0) { b.dead = true; b.deathT = 0; b.booms = 0; stats.kills++; slowmo(FEEDBACK.slowmo.boss.scale, FEEDBACK.slowmo.boss.secs); return; }
  const st = bossStage();
  if (st > b.stage) { b.stage = st; spawnAdds(); banner('PHASE ' + (st + 1), 2, '#e05a3a'); SFX.whirr(); }
  if (b.acc >= BOSS.stagger.dmg && b.stagCd <= 0 && b.st !== 'stagger') {
    b.st = 'stagger'; b.t = BOSS.stagger.time; b.vx = 0; b.acc = 0; b.stagCd = BOSS.stagger.cooldown; b.thrown = 0;
    parts.push({ kind: 'label', x: b.x, y: b.y - 74, txt: 'STAGGERED', life: 1.2 }); SFX.impact();
  }
}
function startBossAttack(k) {
  const b = boss;
  if (k === 'fire') { b.st = 'spin'; b.t = 0.55; SFX.whirr(); }
  else if (k === 'slam') { b.st = 'slamTell'; b.t = BOSS.slam.tell; SFX.warn(); parts.push({ kind: 'label', x: b.x, y: b.y - 74, txt: '!', life: BOSS.slam.tell }); hint('boss'); }
  else if (k === 'charge') { b.st = 'chargeTell'; b.t = BOSS.charge.tell; b.dir = sign(player.x - b.x); SFX.warn(); parts.push({ kind: 'label', x: b.x, y: b.y - 74, txt: '!', life: BOSS.charge.tell }); hint('boss'); }
  else { b.st = 'grenade'; b.t = 0.5; b.thrown = 0; }
}
function bossSlam() {
  const b = boss; waves.push({ x: b.x + b.face * 18, dir: b.face, life: BOSS.slam.life, hit: false });
  shake = Math.max(shake, 4); dust(b.x, GY, true); SFX.land(); SFX.boom(300);
}
function updateWaves(dt) {
  const p = player;
  for (const w of waves) {
    w.x += w.dir * BOSS.slam.speed * dt; w.life -= dt;
    if (Math.random() < 0.5) dust(w.x, GY, false);
    if (!w.hit && !p.dead && Math.abs(w.x - p.x) < 9 && p.y > GY - BOSS.slam.height) { w.hit = true; damagePlayer(BOSS.slam.dmg, w.dir); p.vy = -150; p.ground = false; }
  }
  waves = waves.filter(w => w.life > 0);
}
function updateBoss(dt) {
  const b = boss, p = player;
  b.flash -= dt;
  if (!b.active) { if (MISSION.vboss) return; if (p.x > ARENA_L + 40) { b.active = true; b.st = 'walk'; b.t = 1.2; msgT = 2.6; b.stage = 0; } return; }
  if (b.dead) {
    b.deathT += dt;
    if (b.booms < 7 && b.deathT > b.booms * 0.32) { b.booms++; explode(b.x + rand(-26, 26), GY - rand(0, 10), 0, 0, 'player'); }
    if (b.deathT > 3.4 && state === 'play') { state = 'win'; endT = 0; finishMission(true); }
    return;
  }
  const dx = p.x - b.x, ad = Math.abs(dx), S = b.stage;
  if (b.st !== 'charge') b.face = sign(dx);
  b.t -= dt; b.accT -= dt; b.stagCd -= dt; if (b.accT <= 0) b.acc = 0;
  let tv = 0, direct = false;
  if (b.st === 'walk') {
    tv = (ad > 190 ? b.face : ad < 120 ? -b.face : 0) * BOSS.walkSpeed[S];
    if (b.t <= 0) startBossAttack(pickAttack(S));
  } else if (b.st === 'spin') {
    b.spin += dt * 18;
    if (b.t <= 0) { b.st = 'fire'; b.t = BOSS.fireTime[S]; b.fireT = 0; b.aimOff = rand(0, 6); }
  } else if (b.st === 'fire') {
    b.spin += dt * 30; b.fireT -= dt;
    if (b.fireT <= 0) {
      b.fireT = BOSS.fireRate[S]; b.shotT = time;
      const fr = bossFrame(); const mz = muzzle('boss', fr, b);
      const sweep = Math.sin(time * 5 + b.aimOff) * 0.07;
      aimShot(mz.x, mz.y, 'b', 430, 0.05, 3);
      const bl = bullets[bullets.length - 1], c = Math.cos(sweep), s = Math.sin(sweep);
      [bl.vx, bl.vy] = [bl.vx * c - bl.vy * s, bl.vx * s + bl.vy * c]; bl.trail = 10;
      flashAt(mz.x, mz.y, b.face, true);
      if (Math.random() < 0.6) casing(b.x - b.face * 4, b.y - 40, b.face);
      SFX.shot(Math.abs(b.x - p.x) * 0.6, 1); shake = Math.max(shake, 0.8);
    }
    if (b.t <= 0) { b.st = 'walk'; b.t = Math.max(0.7, 1.6 - S * 0.3); }
  } else if (b.st === 'grenade') {
    if (b.t <= 0.25 && b.thrown < (S >= 2 ? 3 : S >= 1 ? 2 : 1)) {
      b.thrown++; b.t = 0.6;
      const tx = p.x + rand(-20, 20), fx = b.x + b.face * 10, fy = b.y - 56;
      const tt = 0.95, vx = (tx - fx) / tt, vy = (GY - fy - 0.5 * GRENADE.gravity * tt * tt) / tt;
      const gr = { x: fx, y: fy, vx, vy, fuse: GRENADE.bossFuse, rot: 0, owner: 'b', blastR: GRENADE.blast.boss.radius };
      gr.land = predictBlast(gr); gr.fuse0 = gr.fuse; grenades.push(gr);
    } else if (b.t <= 0) { b.st = 'walk'; b.t = 1.2; }
  } else if (b.st === 'slamTell') {
    b.flash = Math.floor(time * 14) % 2 ? 0.05 : 0;
    if (b.t <= 0) { bossSlam(); b.st = 'pause'; b.t = BOSS.slam.recover; }
  } else if (b.st === 'pause') {
    if (b.t <= 0) { b.st = 'walk'; b.t = 0.9; }
  } else if (b.st === 'chargeTell') {
    b.flash = Math.floor(time * 14) % 2 ? 0.05 : 0;
    if (b.t <= 0) { b.st = 'charge'; b.t = BOSS.charge.maxTime; b.hitDone = false; }
  } else if (b.st === 'charge') {
    direct = true; b.vx = b.dir * BOSS.charge.speed;
    if (!b.hitDone && !p.dead && Math.abs(b.x - p.x) < BOSS.charge.hitRange && p.y > GY - BOSS.charge.airClear) {
      b.hitDone = true; damagePlayer(BOSS.charge.hit, b.dir); p.vx = b.dir * 170; p.vy = -170; p.ground = false; shake = Math.max(shake, 5);
    }
    const atWall = (b.dir > 0 && b.x >= ARENA_L + VW - 31) || (b.dir < 0 && b.x <= ARENA_L + 61);
    if (b.t <= 0 || atWall) { b.st = 'recover'; b.t = BOSS.charge.recover; shake = Math.max(shake, 3); dust(b.x, GY, true); }
  } else if (b.st === 'recover') {
    if (b.t <= 0) { b.st = 'walk'; b.t = 0.9; }
  } else if (b.st === 'stagger') {
    b.flash = Math.floor(time * 18) % 2 ? 0.05 : 0;
    if (b.t <= 0) { b.st = 'walk'; b.t = 0.8; }
  }
  if (!direct) b.vx += clamp(tv - b.vx, -(b.st === 'recover' ? 400 : 120) * dt, (b.st === 'recover' ? 400 : 120) * dt);
  b.x = clamp(b.x + b.vx * dt, ARENA_L + 60, ARENA_L + VW - 30);
  b.phase += b.vx * b.face * dt / anim(META.boss, 'walk').dist;
  if (!p.dead && Math.abs(b.x - p.x) < 20 && playerStanceNow() !== 'prone') damagePlayer(30 * dt, sign(p.x - b.x));
}

// ================================================================ mission ====
let mission = null, cp = null, endButtons = [];
const clone2 = o => JSON.parse(JSON.stringify(o));
function pickWeather() {
  if (MISSION.weather) return MISSION.weather;
  const w = SETTINGS.weather;
  return w === 'auto' ? WEATHER.autoCycle[PROFILE.missions % WEATHER.autoCycle.length] : w;
}
function missionInit() {
  mission = { i: 0, defendT: 0, waveT: 0, flank: {}, lives: DIFF().lives, weather: pickWeather(), committed: false, killsAtStart: PROFILE.kills, result: null, preview: null, gateHint: 0 };
  cp = null; decals = []; fuses = []; waves = []; hintQ = []; hintCur = null; streakMsg = null; bannerMsg = null; bannerQ = []; bannerGap = 0; PROFILE.controlsSeen = (PROFILE.controlsSeen || 0) + 1; timeScale = 1; slowT = 0;
  weatherInit(); banner(MISSION.name, 2.4, '#c07a50');
}
function systemsReset() {
  Object.assign(stats, { score: 0, headshots: 0, damage: 0, streak: 0, lastKill: -99, bestStreak: 0, byType: {}, barrelKills: 0, nadeKills: 0, respawns: 0, objectives: 0 });
  missionInit();
  if (RUN) runStageStart();
}
const curObj = () => (mission ? MISSION.objectives[mission.i] : null);
function gateLimit() { const o = curObj(); return o && o.gate ? o.gate - 8 : Infinity; }
function objRemaining(o) { return enemies.filter(e => !e.dead && !e.dyn && e.home >= o.zone[0] && e.home <= o.zone[1]).length; }
function objTextBase() {
  const o = curObj(); if (!o) return '';
  if (o.type === 'destroy') return o.text + '  ' + targetsLeft() + ' LEFT';
  if (o.type === 'clear') return o.text + '  ' + objRemaining(o) + ' LEFT';
  if (o.type === 'defend') return o.text + '  ' + Math.max(0, Math.ceil(o.secs - mission.defendT)) + 'S';
  if (['stealth', 'demo', 'hunt', 'vboss', 'convoy'].includes(o.type)) return worldObjText(o);
  return o.text;
}
function saveCheckpoint() {
  const p = player; saveSlot(p);
  cp = { x: p.x, hp: p.hp, shield: p.shield, cur: p.cur, nades: p.nades, guns: clone2(p.guns) };
  parts.push({ kind: 'label', x: p.x, y: p.y - 62, txt: 'CHECKPOINT', life: 1.6 });
}
function completeObjective() {
  const o = curObj(); if (!o) return;
  addScore(o.score); stats.objectives++;
  mission.i++; mission.defendT = 0; mission.waveT = 0;
  SFX.pickup(); banner('OBJECTIVE COMPLETE', 2, '#b8d070');
  if (o.endsStage) stageClear(); else if (o.type !== 'boss') saveCheckpoint();
}
function spawnFlanker(type) { spawnEnemy(camX - 36, type, 1); }
function updateObjectives(dt) {
  const o = curObj(), p = player; if (!o || p.dead) return;
  if (['stealth', 'demo', 'hunt', 'vboss', 'convoy'].includes(o.type)) {
    if (o.type !== 'stealth' && o.type !== 'vboss' && o.type !== 'convoy') for (const f of MISSION.flankers) if (!mission.flank[f.x] && p.x > f.x && !boss.active) { mission.flank[f.x] = 1; spawnFlanker(f.type); }
    if (worldObjective(o, dt)) completeObjective();
    return;
  }
  for (const f of MISSION.flankers) if (!mission.flank[f.x] && p.x > f.x && !boss.active) { mission.flank[f.x] = 1; spawnFlanker(f.type); }
  if (o.type === 'reach') { if (p.x >= o.x) completeObjective(); }
  else if (o.type === 'clear') { if (p.x > o.zone[0] - 80 && objRemaining(o) === 0) completeObjective(); }
  else if (o.type === 'destroy') { if (p.x > o.zone[0] - 80 && targetsLeft() === 0) completeObjective(); }
  else if (o.type === 'defend') {
    if (Math.abs(p.x - o.x) <= o.r) {
      mission.defendT += dt; mission.waveT -= dt;
      const W = o.waves, alive = enemies.filter(e => !e.dead && e.dyn).length;
      if (mission.waveT <= 0) {
        mission.waveT = W.every;
        const n = W.count[0] + ((Math.random() * (W.count[1] - W.count[0] + 1)) | 0);
        for (let i = 0; i < n && alive + i < W.maxAlive; i++) {
          const t = W.types[(Math.random() * W.types.length) | 0], left = Math.random() < 0.4;
          spawnEnemy(left ? camX - 30 - i * 20 : camX + VW + 30 + i * 20, t, left ? 1 : -1);
        }
      }
      if (mission.defendT >= o.secs) completeObjective();
    }
  } else if (o.type === 'boss') { if (boss.dead) completeObjective(); }
}

// ------------------------------------------------------------- respawn ------
function canRespawn() { return !!cp && !!mission && mission.lives > 0 && !boss.dead; }
function respawn() {
  mission.lives--; stats.respawns++; stats.score = Math.max(0, stats.score - SCORE.respawn);
  player = newPlayer(); const p = player;
  p.guns = clone2(cp.guns); loadSlot(p, cp.cur); p.nades = Math.max(cp.nades, 1);
  p.hp = Math.max(cp.hp, p.hpMax * MISSION.checkpointHp); p.shield = cp.shield; p.x = cp.x; p.invuln = MISSION.respawnInvuln;
  bullets = []; grenades = []; waves = []; fuses = [];
  worldOnRespawn();
  for (const e of enemies) if (!e.dead && Math.abs(e.x - cp.x) < MISSION.respawnClear) { e.alert = false; e.burst = 0; e.snipe = null; e.throwT = null; e.fleeing = false; }
  if (boss.active && !boss.dead) {
    boss.active = false; boss.hp = boss.max; boss.st = 'wait'; boss.stage = 0; boss.x = ARENA_L + 380; boss.vx = 0; boss.acc = 0; camLock = 0;
    enemies = enemies.filter(e => !e.isAdd);
  }
  camX = clamp(p.x - VW / 2, 0, LEVEL_END - VW); camLook = 40; endT = 0; mission.preview = null;
  state = 'play'; banner('RESPAWNED   ' + mission.lives + ' LEFT', 2, '#e0b05a');
}
function restartMission() { commitIfNeeded(false); beginRun(); state = 'play'; reset(); stats.start = time; }
function commitIfNeeded(win) { if (!mission.committed) finishMission(win); }

// --------------------------------------------------------- scoring summary --
function summarize(win) {
  const D = DIFF(), secs = Math.floor(stats.time || (time - stats.start));
  const acc = stats.shots ? Math.min(1, stats.hits / stats.shots) : 0;
  const rows = {
    base: Math.round(stats.score),
    accuracy: Math.round(acc * 100 * SCORE.accuracy * D.score),
    time: win ? Math.round(Math.max(0, SCORE.parTime * (runScale() > 1 ? runScale() * OPERATION.parScale : 1) - secs) * SCORE.perSecondUnderPar * D.score) : 0,
    damage: -Math.round(stats.damage * SCORE.perDamageTaken),
  };
  const total = Math.max(0, rows.base + rows.accuracy + rows.time + rows.damage);
  let grade = SCORE.lowest; for (const [g, v] of SCORE.grades) if (total >= v * (runScale() > 1 ? runScale() * OPERATION.gradeScale : 1)) { grade = g; break; }
  return { win, secs, acc: Math.round(acc * 100), rows, total, grade, difficulty: D.n };
}
function finishMission(win) {
  if (mission.committed) return mission.result;
  const r = summarize(win);
  PROFILE.missions++; if (win) PROFILE.wins++;
  if (RUN) runFinish(r, win);
  r.newBest = !RUN && r.total > PROFILE.bestScore;
  if (r.newBest) { PROFILE.bestScore = r.total; PROFILE.bestGrade = win ? r.grade : PROFILE.bestGrade; }
  const unlocked = [];
  for (const [id, n] of Object.entries(UNLOCK.weapons)) if (mission.killsAtStart < n && PROFILE.kills >= n) unlocked.push(WDEF[id].n);
  for (const [k, n] of Object.entries(UNLOCK.armor)) if (mission.killsAtStart < n && PROFILE.kills >= n) unlocked.push(ARMOR[k].n + ' ARMOR');
  for (const [i, n] of Object.entries(UNLOCK.grenades)) if (mission.killsAtStart < n && PROFILE.kills >= n) unlocked.push(GRENADES[i].n);
  r.unlocked = unlocked;
  mission.result = r; mission.committed = true; saveProfile(); saveSettings();
  return r;
}

// ================================================================ weather ====
let rain = [], lightningT = 0, flashT = 0, thunderQ = [], nightCv = null;
function weatherInit() {
  const R = WEATHER.rain;
  rain = Array.from({ length: R.drops }, () => ({ x: rand(0, VW + 80), y: rand(0, VH), v: rand(...R.speed) }));
  lightningT = rand(...R.lightning.every); flashT = 0; thunderQ = [];
}
function updateWeather(dt) {
  if (mission.weather !== 'rain') return;
  const R = WEATHER.rain;
  for (const d of rain) { d.y += d.v * dt; d.x -= d.v * R.slant * dt; if (d.y > VH) { d.y = -6; d.x = rand(0, VW + 80); } }
  lightningT -= dt; flashT = Math.max(0, flashT - dt);
  if (lightningT <= 0) { flashT = R.lightning.flash; lightningT = rand(...R.lightning.every); thunderQ.push(rand(...R.lightning.thunderDelay)); }
  for (const q of thunderQ.keys()) { thunderQ[q] -= dt; if (thunderQ[q] <= 0) { SFX.thunder(); thunderQ[q] = Infinity; shake = Math.max(shake, 1.2); } }
  thunderQ = thunderQ.filter(t => t !== Infinity);
}
function drawNight() {
  if (mission.weather !== 'night') return;
  const N = WEATHER.night;
  if (!nightCv) { nightCv = document.createElement('canvas'); nightCv.width = VWZ + 2; nightCv.height = VHZ; }
  const c = nightCv.getContext('2d');
  c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, nightCv.width, nightCv.height);
  c.fillStyle = `rgba(${N.color[0]},${N.color[1]},${N.color[2]},${N.alpha})`; c.fillRect(0, 0, nightCv.width, nightCv.height);
  c.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => { c.fillStyle = `rgba(0,0,0,${a})`; disc(c, Math.round(x - camI), Math.round(y), r); };
  const p = player;
  hole(p.x, p.y - 22, N.halo, N.haloAlpha); hole(p.x, p.y - 22, N.halo * 0.55, N.haloAlpha * 0.6);
  for (const l of lights) { const k = l.life / l.max; hole(l.x, l.y, l.r * 1.15, 0.85 * k); hole(l.x, l.y, l.r * 0.6, 0.9 * k); }
  for (const g of grenades) hole(g.x, g.y, 12, 0.6);
  for (const k of pickups) hole(k.x, k.y - 5, 11, 0.7);
  for (const e of enemies) if (!e.dead && e.snipe) hole(sniperMuzzle(e).x, sniperMuzzle(e).y, 8, 0.7);
  if (boss.active && !boss.dead) hole(boss.x, boss.y - 30, 30, 0.5);
  if (p.gst && p.gst.light && !p.dead) {
    const o = aimInfo(), dx = Math.cos(o.a), dy = Math.sin(o.a);
    for (let L = 0; L < 3; L++) for (let d = 0; d < 170 - L * 30; d += 3) {
      const half = 2 + d * (0.17 - L * 0.04);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(Math.round(o.x + dx * d - camI), Math.round(o.y + dy * d - half), 3, Math.round(half * 2));
    }
  }
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(nightCv, 0, 0);
}
function drawWeatherFront() {
  const w = mission.weather;
  if (w === 'rain') {
    const R = WEATHER.rain;
    ctx.fillStyle = R.tint; ctx.fillRect(0, ZY, VWZ, VHZ);
    ctx.fillStyle = R.color;
    for (const d of rain) for (let k = 0; k < R.len; k++) ctx.fillRect(Math.round(d.x + k * R.slant), Math.round(d.y - k), 1, 1);
    if (flashT > 0) { ctx.fillStyle = `rgba(220,230,255,${(flashT / WEATHER.rain.lightning.flash * 0.45).toFixed(2)})`; ctx.fillRect(0, ZY, VWZ, VHZ); }
  } else if (w === 'fog') {
    const F = WEATHER.fog, [r, g, b] = F.color;
    ctx.fillStyle = `rgba(${r},${g},${b},${F.base})`; ctx.fillRect(0, ZY, VWZ, VHZ);
    for (let i = 0; i < F.bands; i++) {
      const y = GY - 90 + i * 24, off = (time * F.drift * (1 + i * 0.3) + i * 97) % (VWZ + 200);
      ctx.fillStyle = `rgba(${r},${g},${b},${(0.12 + 0.04 * Math.sin(time * 0.4 + i)).toFixed(3)})`;
      ctx.fillRect(-100 + off - 200, y, 400, 22); ctx.fillRect(-100 + off + 220, y + 6, 360, 18);
    }
  }
}

// ============================================================ per-frame ======
function hintTriggers() {
  const p = player, vis = e => !e.dead && e.x > camX && e.x < camX + VW;
  if (enemies.some(e => vis(e) && e.alert)) hint('enemy');
  if (p.mag === 0 && p.reserve > 0 && !p.reload) hint('reload');
  if (p.supp > 0.3) hint('cover');
  if (p.nades > 0 && enemies.filter(e => vis(e) && e.alert).length >= 3) hint('nade');
  if (props.some(q => q.explosive && !q.dead && q.x > camX && q.x < camX + VW && enemies.some(e => vis(e) && Math.abs(e.x - q.x) < 90))) hint('barrel');
  if (enemies.some(e => e.snipe && vis(e))) hint('sniper');
  if (p.gst && p.gst.look > 0 && stats.shots > 20) hint('steady');
  const g = gateLimit(); if (g < Infinity && Math.abs(p.x - (g + 8)) < 140) hint('gate');
  if (pickups.some(k => k.x > camX && k.x < camX + VW)) hint('pickup');
  if (props.some(q => q.target && q.x > camX && q.x < camX + VW)) hint('target');
}
function systemsUpdate(dt) {
  runUpdate(dt); updateShove(dt); updateFuses(dt); updateWaves(dt); updateObjectives(dt); updateWeather(dt);
  hintTriggers(); updateHints(dt);
  if (streakMsg && (streakMsg.t -= dt) <= 0) streakMsg = null;
  updateBanners(dt);
}

// ======================================================== world overlays =====
function ringDots(cx, cy, rx, ry, step, col, skip = 2) {
  ctx.fillStyle = col;
  const n = Math.round(2 * Math.PI * rx / step);
  for (let i = 0; i < n; i += skip) { const a = i / n * Math.PI * 2; ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1); }
}
function drawRadio(o) {
  const x = Math.floor(o.x) - camI; if (x < -o.r - 20 || x > VW + o.r + 20) return;
  const [r, g, b] = MISSION.radio.color, inside = Math.abs(player.x - o.x) <= o.r, k = mission.defendT / o.secs;
  const cy = GY - 1, rx = o.r, ry = Math.round(o.r * 0.16);
  ctx.fillStyle = `rgba(${r},${g},${b},${(0.08 + 0.2 * k + (inside ? 0.06 : 0)).toFixed(3)})`;
  for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry))); ctx.fillRect(x - w, cy + y, w * 2, 1); }
  ringDots(x, cy, rx, ry, 2, `rgba(${r},${g},${b},${inside ? 0.95 : 0.55})`);
  ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 8, GY - 14, 16, 12); ctx.fillStyle = '#3a4228'; ctx.fillRect(x - 7, GY - 13, 14, 10);
  ctx.fillStyle = '#5a663a'; ctx.fillRect(x - 7, GY - 13, 14, 1); ctx.fillStyle = '#c9a24a'; ctx.fillRect(x - 5, GY - 9, 5, 3);
  ctx.fillStyle = '#0b0a07'; ctx.fillRect(x + 4, GY - 34, 2, 22); ctx.fillStyle = '#8a8a82'; ctx.fillRect(x + 4, GY - 34, 1, 22);
  if (Math.floor(time * 2) % 2) { ctx.fillStyle = inside ? '#7affc0' : '#ff5030'; ctx.fillRect(x + 4, GY - 36, 2, 2); }
}
const COVER_ICON = ['.XXXXX.', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
function drawCoverIcon() {                                                 // green shield while hidden, amber while exposed
  const p = player; if (!p.cover || p.dead || state !== 'play') return;
  const I = COVER.icon, x = Math.floor(p.x) - camI - 3, y = Math.floor(p.y - HEIGHT[playerStanceNow()] - I.lift + Math.sin(time * 4) * I.bob);
  ctx.fillStyle = p.peek < 0.5 ? I.hidden : I.exposed; ctx.globalAlpha = 0.9;
  COVER_ICON.forEach((row, j) => { for (let i = 0; i < 7; i++) if (row[i] === 'X') ctx.fillRect(x + i, y + j, 1, 1); });
  ctx.globalAlpha = 1; ctx.fillStyle = I.rim; ctx.fillRect(x + 3, y + 2, 1, 3);
}
function drawGate(gx) {
  const x = Math.floor(gx) - camI; if (x < -6 || x > VWZ + 6) return;
  const a = 0.55 + 0.25 * Math.sin(time * 5), col = MISSION.gateColor;
  ctx.globalAlpha = a; ctx.fillStyle = col;
  for (let y = GY - 70; y < GY; y += 5) ctx.fillRect(x, y, 1, 3);
  ctx.fillRect(x - 1, GY - 70, 3, 1); ctx.fillRect(x - 1, GY - 1, 3, 1);
  ctx.globalAlpha = 1;
  if (Math.abs(player.x - gx) < 170 && Math.floor(time * 2) % 2) { const t = 'OBJECTIVE'; text(ctx, t, x - (textW(t) >> 1), GY - 82, '#ff8070', 1, '#0b0a07'); }
}
function drawSniperLaser(e) {
  const s = e.snipe, m = sniperMuzzle(e), dx = Math.cos(s.a), dy = Math.sin(s.a), pb = playerBox(), S = e.T.snipe;
  let end = 520;
  for (let d = 4; d < 520; d += 2) {
    const x = m.x + dx * d, y = m.y + dy * d;
    if (y >= groundAt(x) || boxes.some(b => x > b.x && x < b.x + b.w && y > b.y) || inBox(x, y, pb)) { end = d; break; }
  }
  const k = s.t / S.aimTime, step = s.locked ? 1 : 3;
  ctx.fillStyle = s.locked ? 'rgba(255,60,40,.95)' : `rgba(255,90,60,${(0.25 + 0.5 * k).toFixed(2)})`;
  for (let d = 6; d < end; d += step) ctx.fillRect(Math.round(m.x + dx * d - camI), Math.round(m.y + dy * d), 1, 1);
  ctx.fillStyle = '#ffd0c0'; ctx.fillRect(Math.round(m.x + dx * end - camI) - 1, Math.round(m.y + dy * end) - 1, 2, 2);
}
function drawBossTells() {
  const b = boss; if (!b.active || b.dead) return;
  const x = Math.floor(b.x) - camI;
  if (b.st === 'chargeTell' || b.st === 'charge') {
    ctx.fillStyle = `rgba(255,70,50,${(0.5 + 0.3 * Math.sin(time * 20)).toFixed(2)})`;
    for (let d = 20; d < 230; d += 6) ctx.fillRect(x + b.dir * d, GY - 3, 3, 2);
    for (let i = 0; i < 4; i++) { ctx.fillRect(x + b.dir * (232 + i), GY - 4 - i, 1, 1); ctx.fillRect(x + b.dir * (232 + i), GY - 1 + i, 1, 1); }
  } else if (b.st === 'slamTell') {
    const k = 1 - Math.max(0, b.t) / BOSS.slam.tell;
    ringDots(x, GY - 1, 8 + 34 * k, 2 + 4 * k, 2, `rgba(255,70,50,${(0.4 + 0.5 * k).toFixed(2)})`, 1);
  }
}
function drawWaves() {
  for (const w of waves) {
    const x = Math.floor(w.x) - camI, a = Math.min(1, w.life * 2);
    ctx.fillStyle = `rgba(150,128,104,${(0.8 * a).toFixed(2)})`;
    ctx.fillRect(x - 6, GY - 3, 12, 3); ctx.fillRect(x - 4, GY - 6, 8, 3); ctx.fillRect(x - 2, GY - BOSS.slam.height + 3, 4, 3);
    ctx.fillStyle = `rgba(40,30,22,${(0.7 * a).toFixed(2)})`; ctx.fillRect(x - 6, GY - 1, 12, 1);
  }
}
function drawSystemsWorld() {
  const o = curObj();
  if (o && o.type === 'defend') drawRadio(o);
  const g = gateLimit(); if (g < Infinity) drawGate(g + 8);
  for (const e of enemies) if (!e.dead && e.snipe) drawSniperLaser(e);
  if (o && o.endsStage) drawExtract(o.x);
  drawTargets(); drawBossTells(); drawWaves(); drawCoverIcon(); drawReticle();
}

// ================================================================== HUD ======
function drawSystemsHUD() {
  const p = player, c = hctx, cx = VW / 2, lx = TOUCH ? 30 : 10;
  if (p.supp > 0.05) {
    const a = (p.supp * SUPPRESS.vignette).toFixed(3);
    c.fillStyle = `rgba(8,8,10,${a})`; const w = Math.round(16 + 26 * p.supp);
    c.fillRect(0, 0, w, VH); c.fillRect(VW - w, 0, w, VH); c.fillRect(0, 0, VW, Math.round(w / 2)); c.fillRect(0, VH - Math.round(w / 2), VW, Math.round(w / 2));
  }
  if (slowT > 0) { c.fillStyle = 'rgba(180,200,255,.07)'; c.fillRect(0, 0, VW, VH); }
  const sc = 'SCORE ' + stats.score; text(c, sc, cx - (textW(sc) >> 1), 8, '#e8d8b0');
  const o = curObj();
  if (o) {
    text(c, objText(), lx, 18, '#c8d890');
    if (o.type === 'defend') {
      const k = clamp(mission.defendT / o.secs, 0, 1), inside = Math.abs(p.x - o.x) <= o.r;
      c.fillStyle = '#0b0a07'; c.fillRect(lx, 27, 82, 5); c.fillStyle = '#23262b'; c.fillRect(lx + 1, 28, 80, 3);
      c.fillStyle = inside ? '#5ac8a0' : '#c8a03a'; c.fillRect(lx + 1, 28, Math.round(80 * k), 3);
      if (!inside) text(c, 'RETURN TO THE RADIO', lx, 35, '#e0b05a');
    }
  }
  if (mission.lives < 90 && cp) text(c, 'RESPAWNS ' + mission.lives, lx, 44 + (o && o.type === 'defend' ? 0 : -8) + (o && o.type === 'defend' ? 0 : 0), '#7e786a');
  const hx = TOUCH ? VW / 2 - 118 : 10, hy = VH - 18;
  if (p.shield > 0) {
    c.fillStyle = '#0b0a07'; c.fillRect(hx + 11, hy - 9, 62, 5);
    c.fillStyle = '#6a98d0'; c.fillRect(hx + 12, hy - 8, Math.round(60 * p.shield / PICKUPS.armor.max), 3);
    text(c, 'AR', hx, hy - 9, '#8ab0e0');
  }
  let ly = hy - 18;
  if (p.boostT > 0) { text(c, 'BOOST ' + Math.ceil(p.boostT) + 'S', hx, ly, '#e0902a'); ly -= 8; }
  if (p.cover) { text(c, 'IN COVER', hx, ly, '#7ac8a0'); ly -= 8; }
  if (p.holding || p.breath < RECOIL.breath.max - 0.01) {
    const bx = cx - 20, by = VH - 12;
    c.fillStyle = '#0b0a07'; c.fillRect(bx - 1, by - 1, 42, 5); c.fillStyle = '#23262b'; c.fillRect(bx, by, 40, 3);
    c.fillStyle = p.breathLock > 0 ? '#c8503a' : '#9ac0e0'; c.fillRect(bx, by, Math.round(40 * p.breath / RECOIL.breath.max), 3);
  }
  if (hintCur) {
    const t = hintText(hintCur.id), w = textW(t) + 12, a = Math.min(1, hintCur.t, HINT_TIME - hintCur.t + 0.2);
    c.globalAlpha = a; c.fillStyle = 'rgba(8,9,11,.78)'; c.fillRect(cx - (w >> 1), 44, w, 13);
    c.fillStyle = '#9ab04a'; c.fillRect(cx - (w >> 1), 44, w, 1); text(c, t, cx - (textW(t) >> 1), 48, '#f0e8c8'); c.globalAlpha = 1;
  }
  if (streakMsg && !bannerMsg) {
    const a = Math.min(1, streakMsg.t / 0.5), t = streakMsg.txt;
    c.globalAlpha = a; text(c, t, cx - (textW(t, 2) >> 1), 66, '#f0c860', 2, '#1a120c'); c.globalAlpha = 1;
  }
  if (bannerMsg) {
    const a = Math.min(1, bannerMsg.t / 0.5, (bannerMsg.max - bannerMsg.t) / 0.25 + 0.01), t = bannerMsg.txt;
    c.globalAlpha = clamp(a, 0, 1); text(c, t, cx - (textW(t, 2) >> 1), 92, bannerMsg.col, 2, '#1a120c'); c.globalAlpha = 1;
  }
}

// =============================================================== pause menu ==
const PAUSE = { sel: 0 }, KEYS = { sel: 0, wait: null };
function openPause() { PAUSE.sel = 0; for (const k in K) K[k] = false; state = 'pause'; }
function closePause() { saveSettings(); saveProfile(); for (const k in K) K[k] = false; state = 'play'; }
function applyVolume() { if (MASTER) MASTER.gain.value = masterVol(); }
const step10 = (v, d, lo, hi, s) => clamp(Math.round((v + d * s) / s) * s, lo, hi);
const PAUSE_ITEMS = [
  { label: () => 'RESUME', act: () => closePause() },
  { label: () => 'VOLUME  ' + Math.round(SETTINGS.volume * 100) + '%', adj: d => { SETTINGS.volume = step10(SETTINGS.volume, d, 0, 1, 0.1); applyVolume(); SFX.click(); } },
  { label: () => 'SCREEN SHAKE  ' + Math.round(SETTINGS.shake * 100) + '%', adj: d => { SETTINGS.shake = step10(SETTINGS.shake, d, 0, 1.5, 0.25); } },
  { label: () => 'AIM RETICLE  ' + (SETTINGS.reticle ? 'ON' : 'OFF'), adj: () => { SETTINGS.reticle = !SETTINGS.reticle; } },
  { label: () => 'HINTS  ' + (SETTINGS.hints ? 'ON' : 'OFF'), adj: () => { SETTINGS.hints = !SETTINGS.hints; } },
  { label: () => 'SLOW MOTION  ' + (SETTINGS.slowmo ? 'ON' : 'OFF'), adj: () => { SETTINGS.slowmo = !SETTINGS.slowmo; } },
  { label: () => 'CONTROLS', act: () => { KEYS.sel = 0; KEYS.wait = null; state = 'keys'; } },
  { label: () => (RUN ? 'NEW RUN' : 'RESTART MISSION'), act: () => restartMission() },
  { label: () => 'QUIT TO LOADOUT', act: () => { commitIfNeeded(false); uiOpen('loadout'); } },
];
function pauseStep() {
  if (state === 'keys') return keysStep();
  const n = PAUSE_ITEMS.length, it = PAUSE_ITEMS[PAUSE.sel];
  if (actHit('pause')) { closePause(); return; }
  if (hit('ArrowUp', 'KeyW')) { PAUSE.sel = (PAUSE.sel + n - 1) % n; SFX.click(); }
  if (hit('ArrowDown', 'KeyS')) { PAUSE.sel = (PAUSE.sel + 1) % n; SFX.click(); }
  if (it.adj && hit('ArrowLeft', 'KeyA')) it.adj(-1);
  if (it.adj && hit('ArrowRight', 'KeyD')) it.adj(1);
  if (hit('Enter', 'Space')) { if (it.act) it.act(); else if (it.adj) it.adj(1); }
}
function drawPause() {
  const c = hctx; UI.regions = [];
  c.fillStyle = 'rgba(6,7,9,.88)'; c.fillRect(0, 0, VW, VH);
  text(c, 'PAUSED', 16, 12, '#e8d8b0', 2, '#1a120c');
  PAUSE_ITEMS.forEach((it, i) => {
    const y = 36 + i * 19, sel = PAUSE.sel === i;
    c.fillStyle = sel ? '#2c3320' : '#181a1e'; c.fillRect(16, y, 200, 17);
    c.fillStyle = sel ? '#9ab04a' : '#2a2d33'; c.fillRect(16, y, 200, 1); c.fillRect(16, y + 16, 200, 1); c.fillRect(16, y, 1, 17); c.fillRect(215, y, 1, 17);
    text(c, it.label(), 28, y + 6, sel ? '#f0e4c0' : '#a09a88');
    if (it.adj && it.act === undefined && it.label().indexOf('  ') > 0) { arrow(19, y + 5, -1, sel ? '#c8d890' : '#5a5e66'); arrow(206, y + 5, 1, sel ? '#c8d890' : '#5a5e66'); }
    const go = d => () => { PAUSE.sel = i; if (it.adj) it.adj(d); else it.act(); SFX.click(); };
    UI.regions.push({ x: 16, y, w: 100, h: 17, fn: go(-1) }); UI.regions.push({ x: 116, y, w: 100, h: 17, fn: go(1) });
  });
  const x = 244, r = mission.result || summarize(false), t = Math.floor(stats.time || (time - stats.start));
  c.fillStyle = '#101216'; c.fillRect(x - 8, 36, 236, 160); c.fillStyle = '#23262b'; c.fillRect(x - 8, 36, 236, 1);
  const L = [['MISSION', MISSION.name], ['DIFFICULTY', DIFF().n], ['WEATHER', WEATHER.names[mission.weather]], ['OBJECTIVE', curObj() ? curObj().text : 'DONE'],
    ['SCORE', stats.score], ['KILLS', stats.kills], ['HEADSHOTS', stats.headshots], ['ACCURACY', r.acc + '%'], ['TIME', Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')],
    ['BEST STREAK', stats.bestStreak], ['RESPAWNS LEFT', mission.lives > 90 ? 'INFINITE' : mission.lives]];
  L.forEach(([k, v], i) => { text(c, k, x, 44 + i * 13, '#7e786a'); const s = String(v); text(c, s, x + 220 - textW(s), 44 + i * 13, '#e8e0c8'); });
  text(c, 'ESC RESUME   UP DOWN SELECT   LEFT RIGHT CHANGE', 16, 252, '#5a5e66');
}
// ------------------------------------------------------------ key remapping --
const KEY_ROWS = Object.keys(BIND_NAMES);
function bindKey(a, code) {
  const old = BIND[a][0];
  for (const o in BIND) if (o !== a) {
    const i = BIND[o].indexOf(code); if (i < 0) continue;
    if (old && !BIND[o].includes(old)) BIND[o][i] = old; else BIND[o].splice(i, 1);
    if (!BIND[o].length) BIND[o] = DEFAULT_BIND[o].slice();
  }
  BIND[a] = [code]; saveSettings();
}
function keysStep() {
  const n = KEY_ROWS.length + 2;
  if (KEYS.wait) {
    for (const code of Object.keys(P)) {
      if (code === 'Escape') { KEYS.wait = null; return; }
      if (code === 'Mouse') continue;
      bindKey(KEYS.wait, code); KEYS.wait = null; SFX.bolt(); return;
    }
    return;
  }
  if (hit('Escape')) { saveSettings(); state = 'pause'; return; }
  if (hit('ArrowUp', 'KeyW')) { KEYS.sel = (KEYS.sel + n - 1) % n; SFX.click(); }
  if (hit('ArrowDown', 'KeyS')) { KEYS.sel = (KEYS.sel + 1) % n; SFX.click(); }
  if (hit('Backspace') && KEYS.sel < KEY_ROWS.length) { BIND[KEY_ROWS[KEYS.sel]] = DEFAULT_BIND[KEY_ROWS[KEYS.sel]].slice(); saveSettings(); }
  if (hit('Enter')) keysActivate(KEYS.sel);
}
function keysActivate(i) {
  KEYS.sel = i; SFX.click();
  if (i < KEY_ROWS.length) { KEYS.wait = KEY_ROWS[i]; for (const k in P) delete P[k]; }
  else if (i === KEY_ROWS.length) { BIND = JSON.parse(JSON.stringify(DEFAULT_BIND)); saveSettings(); }
  else { saveSettings(); state = 'pause'; }
}
function drawKeys() {
  const c = hctx; UI.regions = [];
  c.fillStyle = 'rgba(6,7,9,.92)'; c.fillRect(0, 0, VW, VH);
  text(c, 'CONTROLS', 16, 10, '#e8d8b0', 2, '#1a120c');
  KEY_ROWS.forEach((a, i) => {
    const col = i < 7 ? 0 : 1, row = i % 7, x = 16 + col * 236, y = 34 + row * 22, sel = KEYS.sel === i, wait = KEYS.wait === a;
    c.fillStyle = sel ? '#2c3320' : '#181a1e'; c.fillRect(x, y, 226, 19);
    c.fillStyle = sel ? '#9ab04a' : '#2a2d33'; c.fillRect(x, y, 226, 1); c.fillRect(x, y + 18, 226, 1); c.fillRect(x, y, 1, 19); c.fillRect(x + 225, y, 1, 19);
    text(c, BIND_NAMES[a], x + 8, y + 7, sel ? '#f0e4c0' : '#a09a88');
    const k = wait ? (Math.floor(time * 4) % 2 ? 'PRESS A KEY' : '') : BIND[a].slice(0, 2).map(codeLabel).join(' / ');
    text(c, k, x + 218 - textW(k), y + 7, wait ? '#e0b05a' : '#e8e0c8');
    UI.regions.push({ x, y, w: 226, h: 19, fn: () => keysActivate(i) });
  });
  uiBtn(16, 200, 110, 18, 'RESET DEFAULTS', () => keysActivate(KEY_ROWS.length), { dim: KEYS.sel !== KEY_ROWS.length });
  uiBtn(VW - 126, 200, 110, 18, 'BACK', () => keysActivate(KEY_ROWS.length + 1), { on: KEYS.sel === KEY_ROWS.length + 1 });
  text(c, KEYS.wait ? 'PRESS THE NEW KEY   ESC CANCEL' : 'ENTER REBIND   BACKSPACE RESET ROW   ESC BACK', 16, 252, '#5a5e66');
  if (TOUCH) text(c, 'ON-SCREEN BUTTONS ALWAYS WORK', 16, 240, '#5a5e66');
}

// ================================================================ end screen ==
function endPrimary() { if (state === 'dead' && canRespawn()) respawn(); else restartMission(); }
function endKeys() {
  if (hit('Enter')) endPrimary();
  else if (hit('KeyR')) restartMission();
  else if (actHit('gear')) { commitIfNeeded(state === 'win'); uiOpen('loadout'); }
}
function drawEnd() {
  const c = hctx; UI.regions = [];
  const a = Math.min(0.78, endT * 0.9);
  c.fillStyle = `rgba(5,5,7,${a})`; c.fillRect(0, 0, VW, VH);
  if (endT < 0.5) return;
  const win = state === 'win', r = mission.result || summarize(win), F = PROFILE;
  const t = RUN ? (RUN.mode === 'daily' ? (win ? 'DAILY COMPLETE' : 'DAILY FAILED') : (win ? 'OPERATION COMPLETE' : 'OPERATION FAILED')) : (win ? 'MISSION COMPLETE' : 'KILLED IN ACTION');
  if (RUN) text(c, RUN.mode === 'daily' ? 'DAILY ' + dailyKey() + '  ' + RUN.name : RUN.name + '  STAGE ' + (RUN.stage + 1) + '/' + RUN.stages + '  SEED ' + RUN.seed, 16, 33, '#c07a50');
  text(c, t, 16, 12, win ? '#b8d070' : '#e05040', 3);
  const gcol = { S: '#f0d060', A: '#b8d070', B: '#8ab0d0', C: '#c8a060', D: '#c86050' }[r.grade] || '#c86050';
  if (win) { text(c, 'GRADE', VW - 70, 4, '#7e786a'); text(c, r.grade, VW - 70, 14, gcol, 6, '#1a120c'); }
  const row = (x, y, k, v, col = '#e8e0c8') => { text(c, k, x, y, '#9a927c'); const s = String(v); text(c, s, x + 200 - textW(s), y, col); };
  const m = Math.floor(r.secs / 60), sc = String(r.secs % 60).padStart(2, '0');
  const left = [['KILLS', stats.kills], ['HEADSHOTS', stats.headshots], ['ACCURACY', r.acc + '%'], ['TIME', m + ':' + sc], ['DAMAGE TAKEN', Math.round(stats.damage)],
    ['BEST STREAK', stats.bestStreak], ['BARREL KILLS', stats.barrelKills], ['GRENADE KILLS', stats.nadeKills], RUN ? ['STAGES CLEARED', RUN.stage + (win ? 1 : 0) + '/' + RUN.stages] : ['OBJECTIVES', stats.objectives + '/' + (MISSION.objectives.length)], ['RESPAWNS', stats.respawns]];
  left.forEach(([k, v], i) => row(16, 48 + i * 11, k, v));
  const R = r.rows, sgn = v => (v < 0 ? '-' : '+') + Math.abs(v);
  const right = [['KILLS AND OBJECTIVES', R.base], ['ACCURACY BONUS', sgn(R.accuracy)], ['TIME BONUS', sgn(R.time)], ['DAMAGE PENALTY', sgn(R.damage)]];
  right.forEach(([k, v], i) => row(236, 48 + i * 11, k, v));
  c.fillStyle = '#3a3e46'; c.fillRect(236, 94, 200, 1);
  row(236, 99, 'TOTAL', r.total, '#f0d060'); text(c, r.difficulty + ' DIFFICULTY', 236, 112, '#7e786a');
  if (r.run && r.run.mode === 'daily') { row(236, 126, 'DAILY BEST', r.dailyBest); if (r.dailyNew) text(c, 'NEW BEST', 236, 138, '#b8d070'); }
  else if (r.run) row(236, 126, 'BEST STAGE', (F.opBest || 0) + '/' + r.run.stages);
  else { row(236, 126, 'BEST SCORE', Math.max(F.bestScore, r.total)); if (r.newBest) text(c, 'NEW BEST', 236, 138, '#b8d070'); }
  row(236, 150, 'CAREER KILLS', F.kills, '#9a927c');
  if (r.unlocked && r.unlocked.length) {
    text(c, 'UNLOCKED', 16, 166, '#f0d060'); text(c, r.unlocked.slice(0, 4).join('   '), 70, 166, '#e8e0c8');
  }
  const can = state === 'dead' && canRespawn(), by = 190;
  if (can) {
    uiBtn(16, by, 150, 22, 'RESPAWN  ' + mission.lives + ' LEFT', endPrimary, { on: true });
    uiBtn(174, by, 130, 22, 'RESTART', restartMission);
    uiBtn(312, by, 150, 22, 'LOADOUT', () => { commitIfNeeded(false); uiOpen('loadout'); });
  } else {
    uiBtn(16, by, 220, 22, RUN ? (RUN.mode === 'daily' ? 'TRY AGAIN' : 'NEW OPERATION') : (win ? 'PLAY AGAIN' : 'REDEPLOY'), endPrimary, { on: true });
    uiBtn(244, by, 220, 22, 'LOADOUT', () => { commitIfNeeded(win); uiOpen('loadout'); });
  }
  if (!TOUCH) text(c, can ? 'ENTER RESPAWN   R RESTART   TAB LOADOUT' : 'ENTER ' + (win ? 'PLAY AGAIN' : 'REDEPLOY') + '   TAB LOADOUT', 16, 222, '#7e786a');
}
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && player && !player.dead) openPause(); });

// ============================================================ enemy tints ====
function tintSheet(img, color, amount) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = amount; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}
function buildTints() {
  for (const [type, T] of Object.entries(ENEMY_TYPES)) if (T.tint) for (const part of ['body', 'fore']) IMG['enemy_' + part + '_' + type] = tintSheet(IMG['enemy_' + part], T.tint[0], T.tint[1]);
}
