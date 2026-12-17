// =============================================================================
//  FRONTLINE - loadout / gunsmith screen (keyboard, mouse and touch).
//  Concatenated after game.js, so it shares its scope (state, hctx, text, ...).
// =============================================================================
const UI = { tab: 0, row: 0, t: 0, regions: [], gearReturn: false };
const TABS = ['PRIMARY', 'SECONDARY', 'GEAR'];
const ATT_ROWS = ['weapon', 'muzzle', 'optic', 'under', 'side', 'mag'];

function uiOpen(mode) {
  UI.t = 0; UI.row = 0; UI.mode = mode;
  if (mode === 'gear') UI.tab = player && player.cur === 1 ? 1 : 0;
  for (const k in K) K[k] = false;
  state = mode;
}
function uiCfg() { return UI.tab === 0 ? LOADOUT.primary : LOADOUT.secondary; }
function uiRowCount() { return UI.tab === 2 ? 5 : 6; }
function uiOptions(cfg, slot) {
  const al = allowedAtt(cfg.id, slot);
  return slot === 'mag' ? al.slice() : [null, ...al];
}
function uiCycle(dir) {
  if (UI.tab === 2) {
    const next = (n, cur, ok) => { let i = cur; for (let k = 0; k < n; k++) { i = (i + dir + n) % n; if (ok(i)) return i; } return cur; };
    if (UI.row === 0) { const i = next(ARMOR_ORDER.length, ARMOR_ORDER.indexOf(LOADOUT.armor), j => armorUnlocked(ARMOR_ORDER[j])); LOADOUT.armor = ARMOR_ORDER[i]; }
    else if (UI.row === 1) LOADOUT.gren = next(GRENADES.length, LOADOUT.gren, grenUnlocked);
    else if (UI.row === 2) SETTINGS.difficulty = DIFFICULTY.order[next(DIFFICULTY.order.length, DIFFICULTY.order.indexOf(SETTINGS.difficulty), () => true)];
    else if (UI.row === 3) SETTINGS.weather = WEATHER.order[next(WEATHER.order.length, WEATHER.order.indexOf(SETTINGS.weather), () => true)];
    else SETTINGS.mode = MODES.order[next(MODES.order.length, MODES.order.indexOf(SETTINGS.mode), () => true)];
    SFX.click(); saveLoadout(); saveSettings(); return;
  }
  const cfg = uiCfg();
  if (UI.row === 0) {
    let i = WORDER.indexOf(cfg.id);
    for (let k = 0; k < WORDER.length; k++) { i = (i + dir + WORDER.length) % WORDER.length; if (weaponUnlocked(WORDER[i])) break; }
    uiSetWeapon(i); return;
  }
  const slot = ATT_ROWS[UI.row], opts = uiOptions(cfg, slot);
  if (opts.length <= 1) return;
  let i = opts.indexOf(cfg.att[slot]); if (i < 0) i = 0;
  cfg.att[slot] = opts[(i + dir + opts.length) % opts.length];
  SFX.magin(); saveLoadout();
}
function uiSetWeapon(i) {
  const cfg = uiCfg(), id = WORDER[i];
  if (!weaponUnlocked(id)) { SFX.click(); return; }
  if (cfg.id !== id) {
    cfg.id = id;
    for (const sl of SLOTS) { const v = cfg.att[sl]; if (v && !allowedAtt(id, sl).includes(v)) cfg.att[sl] = sl === 'mag' ? 'std' : null; }
    SFX.bolt();
  }
  saveLoadout();
}
function uiDeploy() {
  saveLoadout();
  if (state === 'gear') { applyLoadout(); state = 'play'; for (const k in K) K[k] = false; SFX.bolt(); }
  else { beginRun(); state = 'play'; reset(); stats.start = time; SFX.bolt(); }
}

// ------------------------------------------------------------------ input ---
function uiStep(dt) {
  UI.t += dt;
  if (hit('ArrowUp', 'KeyW')) UI.row = (UI.row + uiRowCount() - 1) % uiRowCount();
  if (hit('ArrowDown', 'KeyS')) UI.row = (UI.row + 1) % uiRowCount();
  if (hit('ArrowLeft', 'KeyA')) uiCycle(-1);
  if (hit('ArrowRight', 'KeyD')) uiCycle(1);
  if (hit('Tab', 'KeyE')) { UI.tab = (UI.tab + 1) % 3; UI.row = 0; SFX.click(); }
  if (hit('KeyQ')) { UI.tab = (UI.tab + 2) % 3; UI.row = 0; SFX.click(); }
  if (UI.row >= uiRowCount()) UI.row = 0;
  if (hit('Enter')) uiDeploy();
  if (hit('Escape', 'KeyL') && state === 'gear') uiDeploy();
}
function uiPointer(vx, vy) {
  for (let i = UI.regions.length - 1; i >= 0; i--) {
    const r = UI.regions[i];
    if (vx >= r.x && vx < r.x + r.w && vy >= r.y && vy < r.y + r.h) { r.fn(vx, vy); return true; }
  }
  return false;
}

// ---------------------------------------------------------------- drawing ---
function uiBtn(x, y, w, h, label, fn, o = {}) {
  UI.regions.push({ x, y, w, h, fn });
  const c = hctx;
  c.fillStyle = o.on ? '#4a5a2a' : (o.dim ? '#16171a' : '#23262b');
  c.fillRect(x, y, w, h);
  c.fillStyle = o.on ? '#9ab04a' : '#3a3e46'; c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
  if (label) {
    const sc = o.sc || 1, tw = textW(label, sc);
    text(c, label, x + ((w - tw) >> 1), y + ((h - 5 * sc) >> 1), o.dim ? '#5a5a58' : (o.on ? '#f0ffc8' : '#d8d0b8'), sc);
  }
}
function arrow(x, y, dir, col) {
  hctx.fillStyle = col;
  for (let i = 0; i < 4; i++) hctx.fillRect(dir > 0 ? x + i : x + 3 - i, y + i, 1, 7 - i * 2);
}
function wrapText(s, n) {
  const out = []; let line = '';
  for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) out.push(line); return out;
}
function drawGunAt(cfg, cx, cy, sc, magState = 'in') {
  const g = gunCanvas(cfg, magState);
  hctx.drawImage(g, 0, 0, GC_W, GC_H, Math.round(cx - GC_PX * sc), Math.round(cy - GC_PY * sc), GC_W * sc, GC_H * sc);
}
const STAT_DEFS = [
  ['DAMAGE', s => s.dmg * s.pel * (s.pierce ? 1.2 : 1), 8, v => v.toFixed(1)],
  ['FIRE RATE', s => 60 / s.cd, 1150, v => Math.round(v)],
  ['RANGE', s => s.range, 1.6, v => Math.round(v * 100)],
  ['ACCURACY', s => 1 - s.spread / 0.1, 1, v => Math.round(v * 100)],
  ['CONTROL', s => 1 - s.kick / 4, 1, v => Math.round(v * 100)],
  ['MOBILITY', s => (s.ms - 0.7) / 0.45, 1, v => Math.round(v * 100)],
  ['CAPACITY', s => s.mag, 100, v => Math.round(v)],
];
function drawStatBars(cfg, x, y, step = 10) {
  const cur = gunStats(cfg), base = gunStats(newGunCfg(cfg.id, { mag: 'std' }));
  STAT_DEFS.forEach(([lab, f, mx, fmt], i) => {
    const yy = y + i * step;
    const a = f(cur), b = f(base);
    text(hctx, lab, x, yy, '#9a927c');
    const bx = x + 56, bw = 84;
    hctx.fillStyle = '#0b0a07'; hctx.fillRect(bx - 1, yy - 1, bw + 2, 7);
    hctx.fillStyle = '#25282c'; hctx.fillRect(bx, yy, bw, 5);
    const wa = clamp(a / mx, 0, 1) * bw, wb = clamp(b / mx, 0, 1) * bw;
    hctx.fillStyle = '#9a927c'; hctx.fillRect(bx, yy, Math.round(Math.min(wa, wb)), 5);
    if (wa > wb + 0.5) { hctx.fillStyle = '#7ac040'; hctx.fillRect(bx + Math.round(wb), yy, Math.round(wa - wb), 5); }
    else if (wb > wa + 0.5) { hctx.fillStyle = '#c84030'; hctx.fillRect(bx + Math.round(wa), yy, Math.round(wb - wa), 5); }
    text(hctx, fmt(a), bx + bw + 5, yy, '#e8e0c8');
  });
}
function drawSoldierPreview(cfg, gx, gy) {
  const m = META.player, c = hctx;
  const t = time % 2.6, fireT = t - 1.7;
  let name = 'idle', idx = 0, flash = false;
  if (fireT > 0) {
    const ph = fireT / 0.13;
    if (ph < 5 && ph % 1 < 0.35) { name = 'fire'; idx = Math.floor((ph % 1) / 0.35 * 3); flash = true; }
  }
  const a = anim(m, name);
  if (name === 'idle') idx = Math.floor(time * 1000 / a.ms) % a.n;
  const fr = a.from + Math.min(a.n - 1, idx);
  c.save(); c.scale(2, 2);
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(gx / 2 - 16, gy / 2 - 1, 32, 2);
  drawChar(c, 'player', fr, gx / 2, gy / 2, 1, false, undefined, cfg);
  const st = gunStats(cfg);
  if (flash && !st.quiet) {
    const mz = gunPoint('player', fr, { x: gx / 2, y: gy / 2, face: 1 }, gunMuzzleLocal(cfg).x, gunMuzzleLocal(cfg).y);
    const sc = st.flash < 0.6 ? 0.5 : 1;
    c.drawImage(IMG.muzzle, ((time * 20) | 0) % 4 * 24, 0, 24, 16, Math.round(mz.x), Math.round(mz.y - 8 * sc), 24 * sc, 16 * sc);
  }
  c.restore();
}
function uiDraw() {
  const c = hctx;
  UI.regions = [];
  c.fillStyle = state === 'gear' ? 'rgba(6,7,9,.93)' : 'rgba(6,7,9,.96)'; c.fillRect(0, 0, VW, VH);
  c.fillStyle = '#14161a'; c.fillRect(0, 0, VW, 22); c.fillStyle = '#2a2d33'; c.fillRect(0, 22, VW, 1);
  text(c, state === 'gear' ? 'FIELD GEAR' : 'LOADOUT', 8, 8, '#e8d8b0', 1, '#1a120c');
  const tx0 = 120;
  TABS.forEach((t, i) => uiBtn(tx0 + i * 76, 4, 72, 14, t, () => { UI.tab = i; UI.row = 0; SFX.click(); }, { on: UI.tab === i }));
  if (state === 'gear') uiBtn(VW - 86, 4, 78, 14, 'CLOSE', uiDeploy);

  if (UI.tab === 2) return uiDrawGear();
  const cfg = uiCfg(), st = gunStats(cfg), w = WDEF[cfg.id];
  // ---- attachment rows
  ATT_ROWS.slice(1).forEach((slot, i) => {
    const ri = i + 1, y = 26 + i * 23, sel = UI.row === ri;
    const opts = uiOptions(cfg, slot), none = opts.length <= 1;
    const cur = cfg.att[slot], an = cur ? ATT[cur].n : 'NONE';
    c.fillStyle = sel ? '#2c3320' : '#181a1e'; c.fillRect(8, y, 140, 21);
    c.fillStyle = sel ? '#9ab04a' : '#2a2d33'; c.fillRect(8, y, 140, 1); c.fillRect(8, y + 20, 140, 1); c.fillRect(8, y, 1, 21); c.fillRect(147, y, 1, 21);
    text(c, SLOTN[slot], 24, y + 4, none ? '#4a4a48' : '#7e786a');
    text(c, none ? 'NOT AVAILABLE' : an, 24, y + 12, none ? '#4a4a48' : (cur ? '#e8e0c8' : '#8a8478'));
    UI.regions.push({ x: 8, y, w: 140, h: 21, fn: () => { UI.row = ri; if (!none) uiCycle(1); } });
    if (!none) {
      UI.regions.push({ x: 8, y, w: 16, h: 21, fn: () => { UI.row = ri; uiCycle(-1); } });
      UI.regions.push({ x: 132, y, w: 16, h: 21, fn: () => { UI.row = ri; uiCycle(1); } });
      arrow(11, y + 7, -1, sel ? '#c8d890' : '#5a5e66'); arrow(135, y + 7, 1, sel ? '#c8d890' : '#5a5e66');
    }
  });
  // selected attachment description
  const rs = ATT_ROWS[UI.row];
  let desc = UI.row === 0 ? w.tag : (cfg.att[rs] ? ATT[cfg.att[rs]].d : 'NO ATTACHMENT');
  wrapText(desc, 34).forEach((l, i) => text(c, l, 10, 143 + i * 8, '#a8a290'));
  // ---- preview
  c.fillStyle = '#101216'; c.fillRect(156, 26, 166, 58); c.fillStyle = '#23262b'; c.fillRect(156, 26, 166, 1); c.fillRect(156, 83, 166, 1);
  const bob = Math.round(Math.sin(time * 1.6) * 1);
  const wm = META.weapons.weapons[cfg.id], mlen = cfg.att.muzzle ? META.weapons.atts[cfg.att.muzzle].len : 0;
  drawGunAt(cfg, 239 - ((wm.bare[0] + mlen - 16) / 2) * 2, 56 + bob, 2);
  text(c, w.n, 239 - (textW(w.n, 2) >> 1), 88, '#f0e4c0', 2);
  const sub = w.cls + '  -  ' + w.tag;
  text(c, sub, 239 - (textW(sub) >> 1), 101, '#c07a50');
  drawStatBars(cfg, 158, 112, 8);
  // ---- soldier preview (shows the real in-game look)
  c.fillStyle = '#101216'; c.fillRect(330, 26, 142, 134); c.fillStyle = '#23262b'; c.fillRect(330, 26, 142, 1); c.fillRect(330, 159, 142, 1);
  drawSoldierPreview(cfg, 400, 150);
  text(c, 'IN-GAME VIEW', 401 - (textW('IN-GAME VIEW') >> 1), 30, '#5a5e66');
  // ---- weapon grid
  text(c, UI.tab === 0 ? 'PRIMARY WEAPON' : 'SECONDARY WEAPON', 9, 169, '#7e786a');
  WORDER.forEach((id, i) => {
    const col = i % 6, row = (i / 6) | 0, x = 9 + col * 77, y = 178 + row * 33, sel = cfg.id === id;
    UI.regions.push({ x, y, w: 75, h: 31, fn: () => { UI.row = 0; uiSetWeapon(i); } });
    c.fillStyle = sel ? '#2c3320' : '#181a1e'; c.fillRect(x, y, 75, 31);
    c.fillStyle = sel ? '#9ab04a' : '#2a2d33'; c.fillRect(x, y, 75, 1); c.fillRect(x, y + 30, 75, 1); c.fillRect(x, y, 1, 31); c.fillRect(x + 74, y, 1, 31);
    { const bw = META.weapons.weapons[id].bare[0], gsc = (bw + 16) * 1.5 <= 71 ? 1.5 : 1;
      drawGunAt(newGunCfg(id), x + 37.5 - ((bw - 16) / 2) * gsc, y + 13, gsc); }
    text(c, WDEF[id].n.replace(' SAW', ''), x + 3, y + 23, sel ? '#f0e4c0' : '#8a8478');
    if (!weaponUnlocked(id)) {
      c.fillStyle = 'rgba(8,9,11,.78)'; c.fillRect(x + 1, y + 1, 73, 29);
      text(c, 'LOCKED', x + 37 - (textW('LOCKED') >> 1), y + 8, '#c86050');
      const r = UNLOCK.weapons[id] + ' KILLS'; text(c, r, x + 37 - (textW(r) >> 1), y + 18, '#8a8478');
    }
    if (UI.row === 0 && sel) { c.fillStyle = '#c8d890'; c.fillRect(x + 1, y + 1, 3, 1); c.fillRect(x + 1, y + 1, 1, 3); }
  });
  uiFooter();
}
function uiDrawGear() {
  const c = hctx;
  // one row of option boxes: items = [{n, d, locked, lock}], returns nothing; clicking a box picks it
  const grp = (label, y, items, sel, rowI, pick, o = {}) => {
    const h = o.h || 44, w = o.w || 102, step = o.step || w + 4, focus = UI.row === rowI;
    text(c, label, 8, y, focus ? '#c8d890' : '#7e786a');
    items.forEach((it, i) => {
      const x = 8 + i * step, on = sel === i;
      UI.regions.push({ x, y: y + 10, w, h, fn: () => { UI.row = rowI; if (it.locked) { SFX.click(); return; } pick(i); SFX.click(); saveLoadout(); saveSettings(); } });
      c.fillStyle = on ? '#2c3320' : '#181a1e'; c.fillRect(x, y + 10, w, h);
      c.fillStyle = on ? '#9ab04a' : (focus ? '#3a4228' : '#2a2d33'); c.fillRect(x, y + 10, w, 1); c.fillRect(x, y + 9 + h, w, 1); c.fillRect(x, y + 10, 1, h); c.fillRect(x + w - 1, y + 10, 1, h);
      text(c, it.n, x + 6, y + 17, it.locked ? '#5a5a58' : on ? '#f0e4c0' : '#a09a88', 1);
      if (it.locked) text(c, it.lock, x + 6, y + 27, '#c86050');
      else if (it.d) wrapText(it.d, 24).forEach((l, j) => text(c, l, x + 6, y + 29 + j * 8, on ? '#c8d890' : '#6a6a64'));
    });
  };
  grp('ARMOR', 22, ARMOR_ORDER.map(k => ({ n: ARMOR[k].n, d: ARMOR[k].d, locked: !armorUnlocked(k), lock: unlockText('armor', k) })), ARMOR_ORDER.indexOf(LOADOUT.armor), 0, i => { LOADOUT.armor = ARMOR_ORDER[i]; });
  grp('GRENADES', 78, GRENADES.map((g, i) => ({ n: g.n, d: g.c ? g.c + ' FRAGMENTATION GRENADES' : 'NO GRENADES, EXTRA AMMO', locked: !grenUnlocked(i), lock: unlockText('grenades', i) })), LOADOUT.gren, 1, i => { LOADOUT.gren = i; });
  grp('DIFFICULTY', 134, DIFFICULTY.order.map(k => ({ n: DIFFICULTY[k].n })), DIFFICULTY.order.indexOf(SETTINGS.difficulty), 2, i => { SETTINGS.difficulty = DIFFICULTY.order[i]; }, { h: 18, w: 76, step: 80 });
  grp('WEATHER', 166, WEATHER.order.map(k => ({ n: WEATHER.names[k] })), WEATHER.order.indexOf(SETTINGS.weather), 3, i => { SETTINGS.weather = WEATHER.order[i]; }, { h: 18, w: 60, step: 64 });
  grp('MODE', 198, MODES.order.map(k => ({ n: MODES.names[k] })), MODES.order.indexOf(SETTINGS.mode), 4, i => { SETTINGS.mode = MODES.order[i]; }, { h: 18, w: 76, step: 80 });
  const desc = UI.row === 4 ? MODES.desc[SETTINGS.mode] : UI.row === 3 ? WEATHER.desc[SETTINGS.weather] : DIFFICULTY[SETTINGS.difficulty].d;
  wrapText(desc, 70).forEach((l, i) => text(c, l, 8, 232 + i * 8, '#a8a290'));
  c.fillStyle = '#101216'; c.fillRect(330, 26, 142, 134); c.fillStyle = '#23262b'; c.fillRect(330, 26, 142, 1); c.fillRect(330, 159, 142, 1);
  drawSoldierPreview(LOADOUT.primary, 400, 150);
  text(c, 'PRIMARY ' + WDEF[LOADOUT.primary.id].n, 332, 168, '#8a8478');
  text(c, 'SECONDARY ' + WDEF[LOADOUT.secondary.id].n, 332, 178, '#8a8478');
  text(c, 'SPEED X' + (ARMOR[LOADOUT.armor].speed).toFixed(2), 332, 188, '#8a8478');
  text(c, 'CAREER KILLS ' + PROFILE.kills, 332, 196, '#9a927c');
  text(c, 'BEST SCORE ' + PROFILE.bestScore, 332, 206, '#9a927c');
  text(c, 'MISSIONS ' + PROFILE.missions + '  WON ' + PROFILE.wins, 332, 216, '#9a927c');
  text(c, 'BEST OPERATION STAGE ' + (PROFILE.opBest || 0) + '/' + OPERATION.stages, 332, 226, '#9a927c');
  { const d = (PROFILE.daily || {})[dailyKey()]; text(c, 'DAILY BEST ' + (d || '-'), 332, 236, '#9a927c'); }
  uiFooter();
}
function uiFooter() {
  const c = hctx, g = state === 'gear';
  uiBtn(VW - 180, 248, 172, 18, g ? 'RESUME' : 'DEPLOY', uiDeploy, { on: true, sc: 2 });
  if (!TOUCH) text(c, 'TAB TABS   UP DOWN ROW   LEFT RIGHT CHANGE   ENTER ' + (g ? 'RESUME' : 'DEPLOY'), 9, 254, '#5a5e66');
  else text(c, 'TAP A ROW TO CHANGE IT', 9, 254, '#5a5e66');
}
