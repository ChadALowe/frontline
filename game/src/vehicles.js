// =============================================================================
//  FRONTLINE - vehicles. Concatenated after world.js (shared scope).
//   player:  jeep (mounted MG, rams infantry) and tank (cannon + coax MG)  - F / USE to climb in and out
//   enemy:   tanks, APCs that unload a squad, troop helicopters that rope them in
//   shells, wrecks, vehicle damage from bullets / blasts / rams
// =============================================================================
let vehicles = [], shells = [], vEng = 0;

const VEH = {
  jeep: { team: 'p', name: 'JEEP',  hw: 40, top: 51, sw: 96, hp: 130, speed: 175, acc: 420, brake: 520, armor: 0.5, score: 0,   spr: 'jeep', frames: 2 },
  tank: { team: 'p', name: 'TANK',  hw: 68, top: 61, sw: 151, hp: 420, speed: 50,  acc: 170, brake: 300, armor: 0.3, score: 0,   spr: 'tankp', frames: 2 },
  etank:{ team: 'e', name: 'TANK',  hw: 68, top: 61, sw: 151, hp: 300, speed: 28,  acc: 90,  brake: 200, armor: 0.2, score: 350, spr: 'tanke', frames: 2, hold: 240 },
  apc:  { team: 'e', name: 'APC',   hw: 58, top: 61, sw: 130, hp: 170, speed: 42,  acc: 120, brake: 220, armor: 0.35, score: 250, spr: 'apc', frames: 2, hold: 200 },
  btank:{ team: 'e', name: 'HEAVY TANK', hw: 68, top: 61, sw: 151, hp: 1300, speed: 22, acc: 70, brake: 200, armor: 0.14, score: 2500, spr: 'tanke', frames: 2, hold: 260, boss: true },
  gboss:{ team: 'e', name: 'GUNSHIP', hw: 64, top: 0, sw: 173, hp: 760, speed: 130, acc: 0, brake: 0, armor: 0.4, score: 2500, spr: 'heli', frames: 4, air: true, boss: true },
  etruck:{ team: 'e', name: 'FUEL TRUCK', hw: 56, top: 58, sw: 119, hp: 120, speed: 78, acc: 60, brake: 200, armor: 0.75, score: 300, spr: 'etruck', frames: 2 },
  theli:{ team: 'e', name: 'HELI',  hw: 60, top: 0,  sw: 187, hp: 90, speed: 150, acc: 0,   brake: 0,   armor: 0.5, score: 300, spr: 'theli', frames: 4, air: true },
};
const VW_CFG = {
  jeep: { mgCd: 0.075, mgDmg: 11, mgSpeed: 560, ramDmg: 90, ramMin: 70 },
  tank: { cannonCd: 1.25, shellDmg: 62, shellR: 50, shellSpeed: 330, coaxCd: 0.09, coaxDmg: 9, crush: true },
  etank: { cannonCd: [2.1, 3.0], shellDmg: 34, shellR: 40, shellSpeed: 250, coaxDmg: 6 },
  btank: { cannonCd: [1.5, 2.1], shellDmg: 40, shellR: 48, shellSpeed: 290, coaxDmg: 7, troopsEvery: 11 },
  gboss: { alt: 128, gunTime: 1.7, mgDmg: 6, rockets: 4, rocketDmg: 28, rocketR: 42 },
  apc: { unload: 5, unloadGap: 0.5, mgDmg: 6 },
  theli: { alt: 120, troops: 5, dropGap: 0.4, stay: 7 },
};

function addVehicle(kind, x, opts = {}) {
  const D = VEH[kind], v = Object.assign({ k: kind, team: D.team, x, y: D.air ? GY - VW_CFG.theli.alt : GY, face: -1, vx: 0, vy: 0, hp: D.hp, hpMax: D.hp, aim: 0, recoil: 0, cd: 1.2, wp: 0,
    occ: false, dead: false, flash: 0, st: 'idle', t: 0, open: 0, unloaded: 0, warn: 0, burst: 0, burstCd: 1.5, burstT: 0, mgT: 0, fr: 0 }, opts);
  vehicles.push(v); return v;
}
const vLocal = (v, lx, ly) => ({ x: v.x + (lx - VEH[v.k].sw / 2) * v.face, y: v.y - VEH[v.k].top + ly });
function vehBox(v) { const D = VEH[v.k]; return { x0: v.x - D.hw, x1: v.x + D.hw, y0: v.y - (D.air ? 20 : D.top - 4), y1: v.y + (D.air ? 18 : 0) }; }
function playerVeh() { return player.veh && !player.veh.dead ? player.veh : null; }

// ------------------------------------------------------------------- damage ----
function vehDamage(v, d, silent) {
  if (v.dead || d <= 0) return;
  v.hp -= d; v.flash = 0.07;
  if (v.occ) { hurtFlash = Math.max(hurtFlash, 0.2); shake = Math.max(shake, 1.5); if (v.hp < v.hpMax * 0.3 && Math.random() < 0.3) hint('vwreck'); }
  if (v.hp <= 0) vehDie(v);
}
function vehDie(v) {
  const D = VEH[v.k]; v.dead = true; v.hp = 0;
  if (v.occ) { vehExit(v, true); }
  const big = v.k === 'tank' || v.k === 'etank' || v.k === 'etruck';
  if (D.air) { v.st = 'dying'; v.vy = 0; v.spin = 0; banner('HELICOPTER HIT', 1.2, '#b8d070'); }
  else {
    v.wreck = true; v.t = 0;
    explode(v.x, GY - 16, big ? 96 : 76, big ? 70 : 50, v.team === 'e' ? 'player' : 'world');
    fires.push({ x: v.x, t: big ? 14 : 9, w: D.hw * 0.7 });
    for (let i = 0; i < 18; i++) parts.push({ kind: 'px', x: v.x + rand(-D.hw, D.hw), y: GY - rand(8, 30), vx: rand(-140, 140), vy: rand(-300, -90), g: 560, life: rand(0.7, 1.6), col: Math.random() < 0.5 ? '#3a3a3c' : '#5e6a3a' });
    if (v.team === 'e') { addScore(D.score); stats.vehicles = (stats.vehicles || 0) + 1; parts.push({ kind: 'label', x: v.x, y: GY - 60, txt: D.name + ' DESTROYED', life: 1.6 }); slowmo(0.5, 0.35); }
  }
}
function vehBlast(x, y, R, dmg, src) {                                      // called from explode()
  for (const v of vehicles) {
    if (v.dead || VEH[v.k].air && false) continue;
    if (v.team === 'p' && src !== 'boss' && src !== 'world') continue;    // your own blasts never hurt your vehicle; the player-box path covers occupied ones
    if (v.team === 'p' && v.occ) continue;                                // damagePlayer() already redirects to the vehicle
    if (v.team === 'e' && src === 'boss') continue;
    const d = v.lane ? Math.abs(v.x - x) : Math.hypot(v.x - x, (v.y - 14) - y), reach = R + VEH[v.k].hw * 0.6;
    if (d < reach) vehDamage(v, dmg * clamp(1 - d / reach, 0.3, 1) * (src === 'world' ? 0.8 : 1.15) * (v.lane ? 0.7 : 1));
  }
}
function vehBulletMult(v, bl) { return VEH[v.k].armor * (bl.heavy ? 2 : 1); }

// ---------------------------------------------------------------- enter / exit ----
function vehEnter(v) {
  const p = player;
  p.veh = v; v.occ = true; v.face = p.face; p.vx = 0; p.stance = 'stand'; p.trans = null; p.reload = null; p.throwAnim = null; p.nadeAim = null; p.climb = null; p.ground = true;
  v.t = 0; SFX.bolt(); hint('drive'); banner(VEH[v.k].name + '   ' + (v.k === 'jeep' ? 'MG: FIRE   RAM: DRIVE INTO THEM' : 'CANNON: FIRE   COAX: GRENADE KEY'), 2.4, '#b8d070');
}
function vehExit(v, forced) {
  const p = player; v.occ = false; p.veh = null; v.vx *= 0.3; p.exitT = time;
  p.x = v.x + (forced ? v.face * 6 : -v.face * (VEH[v.k].hw + 10)); p.y = groundAt(p.x); p.vx = 0; p.vy = forced ? -90 : 0; p.ground = !forced; p.invuln = Math.max(p.invuln, 0.8);
  if (forced) damagePlayer(16, v.face, true);
  SFX.bolt();
}

// -------------------------------------------------------------- player driving ----
function driveBlock(v, nx) {                                                 // true when something solid is in the way; tanks crush light cover
  const D = VEH[v.k], f = Math.sign(nx - v.x) || v.face;
  for (const b of boxes) {
    if (b.y > GY - 6 || nx + D.hw <= b.x || nx - D.hw >= b.x + b.w) continue;
    if (f > 0 ? b.x < v.x + D.hw - 4 : b.x + b.w > v.x - D.hw + 4) continue;   // already inside (just spawned on it)
    if ((v.k === 'tank' || v.k === 'etank' || v.k === 'btank' || v.k === 'apc' || v.k === 'etruck') && b.prop && !b.prop.explosive && b.prop.type !== 'truck') { removeProp(b.prop); dust(b.x + b.w / 2, GY, true); SFX.crate(); stats.crushed = (stats.crushed || 0) + 1; continue; }
    if (b.prop && b.prop.type === 'barrel' && v.k !== 'jeep') { damageProp(b.prop, 99); continue; }       // heavy armour sets barrels off
    return true;
  }
  return false;
}
function ramEnemies(v, dt) {
  if (v.k !== 'jeep' && v.k !== 'tank') return;
  const D = VEH[v.k], C = VW_CFG.jeep, sp = Math.abs(v.vx);
  if (sp < (v.k === 'jeep' ? C.ramMin : 18)) return;
  for (const e of enemies) {
    if (e.dead || Math.abs(e.y - v.y) > 14 || Math.abs(e.x - (v.x + Math.sign(v.vx) * D.hw * 0.7)) > D.hw * 0.45) continue;
    if (Math.sign(e.x - v.x) !== Math.sign(v.vx)) continue;
    e.hp = 0; wake(e); blood(e.x, e.y - 24, Math.sign(v.vx)); blood(e.x, e.y - 16, Math.sign(v.vx));
    killEnemy(e, Math.sign(v.vx), { ram: true, dist: 0 }); stats.rams = (stats.rams || 0) + 1; SFX.flesh(); shake = Math.max(shake, 1.5);
    if (v.k === 'jeep') vehDamage(v, 3);
  }
}
function driveStep(dt) {
  const p = player, v = p.veh, D = VEH[v.k];
  p.noDmg += dt; p.invuln = Math.max(0, p.invuln - dt); p.fireCd -= dt; p.land = 0;
  if (v.dead) { vehExit(v, true); return; }
  if (actHit('use')) { vehExit(v, false); return; }
  worldAimUpdate(dt);
  const L = act('left'), R = act('right'), dir = (R ? 1 : 0) - (L ? 1 : 0), C = VW_CFG[v.k];
  v.t += dt; v.cd -= dt; v.recoil = Math.max(0, v.recoil - dt * 40); v.flash -= dt; v.mgT -= dt;
  const top = D.speed * (act('sprint') ? 1.2 : 1);
  if (dir) { v.face = dir; v.vx += dir * D.acc * dt; if (Math.sign(v.vx) !== dir) v.vx += dir * D.brake * dt; } else v.vx -= Math.sign(v.vx) * Math.min(Math.abs(v.vx), D.brake * 0.6 * dt);
  v.vx = clamp(v.vx, -top, top);
  let nx = v.x + v.vx * dt;
  if (driveBlock(v, nx)) { if (Math.abs(v.vx) > 90) { vehDamage(v, 4); shake = Math.max(shake, 2); SFX.crate(); } v.vx = 0; nx = v.x; }
  nx = clamp(nx, 24, Math.min(LEVEL_END - 24, gateLimit()));
  v.x = nx; v.wp += Math.abs(v.vx) * dt / 9;
  if (Math.abs(v.vx) > 6 && (vEng -= dt) <= 0) { vEng = v.k === 'tank' ? 0.16 : 0.1; sNoise({ type: 'lowpass', freq: v.k === 'tank' ? 110 : 190, gain: 0.1, decay: 0.05, dur: 0.1 }); }
  ramEnemies(v, dt);
  // pits: only an intact bridge will carry you
  const pit = pitAt(v.x);
  if (pit && !plats.some(q => q.plank && v.x > q.x && v.x < q.x + q.w)) { v.y += 160 * dt; if (v.y > GY + 24) { vehDie(v); return; } } else v.y = groundAt(v.x);
  v.tilt = (v.tilt || 0) + (hillSlope(v.x, VEH[v.k].hw * 0.6) - (v.tilt || 0)) * Math.min(1, dt * 8);
  p.x = v.x; p.y = v.y; p.ground = true; p.vx = v.vx; p.vy = 0; p.face = v.face; p.stance = 'stand';
  // weapons
  const muz = vehMuzzle(v);
  if (v.k === 'jeep') {
    if (act('fire') && v.cd <= 0) {
      v.cd = C.mgCd; const a = aimPitch + rand(-0.025, 0.025);
      bullets.push({ x: muz.x, y: muz.y, vx: v.face * Math.cos(a) * C.mgSpeed, vy: Math.sin(a) * C.mgSpeed, owner: 'p', dmg: C.mgDmg, life: 0.9, trail: 8 });
      flashAt(muz.x, muz.y, v.face, false); if (Math.random() < 0.5) SFX.shot(0, 0.1); v.recoil = 1.5;
    }
  } else if (v.k === 'tank') {
    if (act('fire') && v.cd <= 0) {
      v.cd = C.cannonCd; v.recoil = 12; const a = aimPitch;
      shells.push({ x: muz.x, y: muz.y, vx: v.face * Math.cos(a) * C.shellSpeed, vy: Math.sin(a) * C.shellSpeed, owner: 'p', dmg: C.shellDmg, R: C.shellR, life: 2 });
      flashAt(muz.x, muz.y, v.face, true); SFX.shot(0, 1); SFX.boom(40); shake = Math.max(shake, 2.5);
      lights.push({ x: muz.x, y: muz.y, r: 70, life: 0.16, max: 0.16, col: '#ffb060', gy: GY });
    }
    if (act('nade') && v.mgT <= 0) {
      v.mgT = C.coaxCd; const mp = vLocal(v, 126, 22), a = aimPitch + rand(-0.04, 0.04);
      bullets.push({ x: mp.x, y: mp.y, vx: v.face * Math.cos(a) * 520, vy: Math.sin(a) * 520, owner: 'p', dmg: C.coaxDmg, life: 0.8, trail: 7 });
      if (Math.random() < 0.5) SFX.shot(0, 0.05);
    }
  }
}
function vehMuzzle(v) {                                                       // world position of the main gun muzzle
  if (v.k === 'jeep') { const o = vLocal(v, 58, 16), a = aimPitch; return { x: o.x + v.face * Math.cos(a) * 34, y: o.y + Math.sin(a) * 34 }; }
  if (v.k === 'tank' || v.k === 'etank' || v.k === 'btank') { const o = vLocal(v, 83, 13), a = v.occ ? aimPitch : v.aim, L = 68 - v.recoil; return { x: o.x + v.face * Math.cos(a) * L, y: o.y + Math.sin(a) * L }; }
  if (v.k === 'apc') { const o = vLocal(v, 59, 7), a = v.aim; return { x: o.x + v.face * Math.cos(a) * 32, y: o.y + Math.sin(a) * 32 }; }
  return { x: v.x, y: v.y };
}

// ---------------------------------------------------------------------- shells ----
function updateShells(dt) {
  for (const s of shells) {
    const n = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy) * dt / 3));
    for (let i = 0; i < n && s.life > 0; i++) {
      if (s.g) s.vy += s.g * dt / n;
      s.x += s.vx * dt / n; s.y += s.vy * dt / n; let hit = s.y >= groundAt(s.x) - 1;
      if (!hit) for (const b of boxes) if (s.x > b.x && s.x < b.x + b.w && s.y > b.y) { hit = true; break; }
      if (!hit && s.owner === 'p') {
        for (const e of enemies) if (!e.dead && inBox(s.x, s.y, enemyBox(e))) { hit = true; break; }
        if (!hit && boss.active && !boss.dead && inBox(s.x, s.y, bossBox())) hit = true;
        if (!hit) for (const v of vehicles) if (!v.dead && v.team === 'e' && !v.lane && inBox(s.x, s.y, vehBox(v))) { hit = true; break; }
      } else if (!hit && s.owner === 'e') {
        const pv = playerVeh();
        if (!player.dead && (inBox(s.x, s.y, playerBox()) || (pv && inBox(s.x, s.y, vehBox(pv))))) hit = true;
      }
      if (hit) { s.life = 0; explode(s.x, Math.min(s.y, GY - 4), s.R, s.dmg, s.owner === 'p' ? 'player' : 'boss'); break; }
    }
    if (s.life > 0) { s.life -= dt; parts.push({ kind: 'px', x: s.x, y: s.y, vx: rand(-6, 6), vy: rand(-8, 4), g: -10, life: 0.25, col: '#9a9488' }); }
  }
  shells = shells.filter(s => s.life > 0 && s.x > camX - 140 && s.x < camX + VW + 140);
}

// -------------------------------------------------------------------- enemy AI ----
function fireEnemyShell(v, C, big) {
  if (v.lane && !player.lane) return lobShell(v, C);
  const m = vehMuzzle(v), p = player, tx = p.x, ty = p.y - 22, a = clamp(Math.atan2(ty - m.y, Math.abs(tx - m.x)), -0.5, 0.5);
  v.aim = a; v.recoil = 10; v.cd = rand(C.cannonCd[0], C.cannonCd[1]);
  shells.push({ x: m.x, y: m.y, vx: v.face * Math.cos(a) * C.shellSpeed, vy: Math.sin(a) * C.shellSpeed, owner: 'e', dmg: C.shellDmg, R: C.shellR, life: 2.4 });
  flashAt(m.x, m.y, v.face, true); SFX.shot(Math.abs(tx - m.x) * 0.5, 1); shake = Math.max(shake, 1);
  lights.push({ x: m.x, y: m.y, r: 60, life: 0.14, max: 0.14, col: '#ffb060', gy: GY });
}
function lobShell(v, C) {                                                    // armour on the far road lobs rounds over the ruins
  const m = vehMuzzle(v), p = player, g = 260, T = clamp(Math.abs(p.x - m.x) / 230, 0.9, 2.2), tx = p.x + rand(-26, 26), ty = GY - 6;
  v.recoil = 10; v.cd = rand(C.cannonCd[0], C.cannonCd[1]) * 1.4; v.aim = -0.35;
  shells.push({ x: m.x, y: m.y - 16, vx: (tx - m.x) / T, vy: (ty - m.y + 16 - 0.5 * g * T * T) / T, g, owner: 'e', dmg: C.shellDmg * 0.9, R: C.shellR, life: T + 0.6 });
  flashAt(m.x, m.y - 16, v.face, true); SFX.shot(Math.abs(p.x - m.x) * 0.8, 1);
}
function updateGunBoss(v, dt) {                                               // circling gunship: gun runs, rocket salvos, switches sides
  const C = VW_CFG.gboss, p = player, ang = v.hp < v.hpMax / 2;
  v.fr += dt * 26; v.rt = (v.rt || 0) - dt; v.t += dt;
  if (v.rt <= 0) { v.rt = 0.085; SFX.rotor(clamp(1 - Math.abs(v.x - p.x) / 520, 0.15, 1)); }
  if (v.st === 'idle') { v.side = 1; v.st = 'move'; v.tx = p.x + 170; v.ty = GY - C.alt; }
  if (v.st === 'move') {
    const dx = v.tx - v.x, dy = v.ty - v.y; v.x += clamp(dx, -1, 1) * Math.min(Math.abs(dx) * 2 + 30, VEH.gboss.speed * (ang ? 1.3 : 1)) * dt; v.y += dy * Math.min(1, dt * 2);
    v.face = Math.sign(p.x - v.x) || v.face; if (Math.abs(dx) < 6) { v.st = 'gun'; v.t = 0; }
  } else if (v.st === 'gun') {
    v.face = Math.sign(p.x - v.x) || v.face; v.y = v.ty + Math.sin(v.t * 3) * 3; v.mgT = (v.mgT || 0) - dt;
    if (v.mgT <= 0 && !p.dead) {
      v.mgT = ang ? 0.06 : 0.08; const mx = v.x + v.face * 74, my = v.y + 21, a = Math.atan2(p.y - 22 - my, Math.abs(p.x - mx)) + rand(-0.07, 0.07);
      bullets.push({ x: mx, y: my, vx: v.face * Math.cos(a) * 470, vy: Math.sin(a) * 470, owner: 'e', dmg: C.mgDmg, life: 0.9, trail: 8 });
      flashAt(mx, my, v.face, false); if (Math.random() < 0.4) SFX.shot(Math.abs(p.x - v.x) * 0.5, 0.1);
    }
    if (v.t > C.gunTime) { v.st = 'rockets'; v.t = 0; v.n = 0; }
  } else if (v.st === 'rockets') {
    if (v.t > 0.3 + v.n * (ang ? 0.24 : 0.34) && v.n < C.rockets + (ang ? 2 : 0)) {
      v.n++; const mx = v.x + v.face * 23, my = v.y + 18, tx = p.x + rand(-30, 30), a = Math.atan2(GY - 10 - my, Math.max(30, Math.abs(tx - mx)));
      shells.push({ x: mx, y: my, vx: v.face * Math.cos(a) * 260, vy: Math.sin(a) * 260, owner: 'e', dmg: C.rocketDmg, R: C.rocketR, life: 2.4 });
      SFX.shot(Math.abs(p.x - v.x) * 0.5, 0.6);
    }
    if (v.n >= C.rockets + (ang ? 2 : 0) && v.t > 1.6) { v.side = -v.side; v.st = 'move'; v.tx = clamp(p.x + v.side * 175, camX + 60, camX + VWZ - 60); v.ty = GY - C.alt - rand(0, 20); }
  }
}
function convoyObjective(o, dt) {                                             // trucks roll in from the right with an APC behind
  const p = player;
  if (!o.list) {
    if (p.x < o.zone[0] + 120) return false;
    o.list = [];
    for (let i = 0; i < o.n; i++) { const v = spawnVehicleEvent('etruck', 'right', { quiet: true }); v.x += i * 175; v.vx = -VEH.etruck.speed; o.list.push(v); }
    const a = spawnVehicleEvent('apc', 'right', { quiet: true }); a.x += o.n * 175 + 40;
    banner('CONVOY INBOUND', 2.4, '#e05040'); SFX.warn(); hint('convoy');
    return false;
  }
  for (const v of o.list) if (!v.dead && v.x < camX - 260) {                 // got past: circles back round
    v.x = camX + VWZ + 220 + rand(0, 140); v.vx = -VEH.etruck.speed;
    if (!o.warned) { o.warned = 1; banner('A TRUCK GOT THROUGH. IT IS CIRCLING BACK', 2, '#e0a040'); }
  }
  return o.list.every(v => v.dead);
}
function vbossObjective(o, dt) {
  if (!o.v) {
    if (player.x < ARENA_L - 160) return false;
    o.v = spawnVehicleEvent(o.kind, 'right'); o.v.st = 'idle'; o.v.boss = true;
    banner(VEH[o.kind].name, 2.6, '#e05040'); slowmo(0.6, 0.4);
    return false;
  }
  return o.v.dead && !(VEH[o.v.k].air && !o.v.gone);
}
function updateEnemyVehicle(v, dt) {
  const D = VEH[v.k], p = player, dx = p.x - v.x, ad = Math.abs(dx);
  v.t += dt; v.cd -= dt; v.flash -= dt; v.recoil = Math.max(0, v.recoil - dt * 36);
  if (v.k === 'etank' || v.k === 'btank' || v.k === 'apc') {
    const C = VW_CFG[v.k];
    if (!p.dead) v.face = Math.sign(dx) || v.face;
    const onScreen = v.x > camX - 20 && v.x < camX + VW + 20;
    if (v.st === 'idle') v.st = 'drive';
    if (v.st === 'drive') {
      if (ad > D.hold || !onScreen) { v.vx += v.face * D.acc * dt; } else { v.vx -= Math.sign(v.vx) * Math.min(Math.abs(v.vx), D.brake * dt); if (Math.abs(v.vx) < 3 && onScreen) { v.st = v.k === 'apc' ? 'unload' : 'fight'; v.t = 0; } }
      v.vx = clamp(v.vx, -D.speed, D.speed);
    }
    if (v.k === 'btank' && v.st === 'fight' && (v.troopT = (v.troopT || 4) - dt) <= 0) { v.troopT = C.troopsEvery * (v.hp < v.hpMax / 2 ? 0.7 : 1); for (let i = 0; i < 2; i++) spawnEnemy(camX + VW + 30 + i * 20, i ? 'rusher' : 'rifle', -1); }
    if ((v.k === 'etank' || v.k === 'btank') && v.st === 'fight') {
      v.vx -= Math.sign(v.vx) * Math.min(Math.abs(v.vx), D.brake * dt);
      if (ad > D.hold + 70) v.st = 'drive';
      const want = clamp(Math.atan2(p.y - 24 - (v.y - 46), Math.max(40, ad)), -0.5, 0.5); v.aim += (want - v.aim) * (1 - Math.exp(-dt * 5));
      if (v.warn > 0) { v.warn -= dt; if (v.warn <= 0) fireEnemyShell(v, C); }
      else if (v.cd <= 0 && onScreen && !p.dead) { v.warn = 0.45; SFX.click(); }
      v.burstCd -= dt;
      if (v.burstCd <= 0 && ad < 260 && !p.dead) { v.burst = 7; v.burstCd = rand(1.6, 2.6); }
      if (v.burst > 0 && (v.burstT -= dt) <= 0) {
        v.burstT = 0.09; v.burst--; const mp = vLocal(v, 126, 22), a = Math.atan2(p.y - 24 - mp.y, Math.max(30, ad)) + rand(-0.06, 0.06);
        bullets.push({ x: mp.x, y: mp.y, vx: v.face * Math.cos(a) * 430, vy: Math.sin(a) * 430, owner: 'e', dmg: C.coaxDmg, life: 0.9, trail: 6 });
        if (Math.random() < 0.5) SFX.shot(ad * 0.6, 0.05);
      }
    }
    if (v.k === 'apc') {
      if (v.st === 'unload') {
        v.vx = 0; v.open = Math.min(1, v.open + dt * 2.2);
        if (v.open >= 1 && v.t > 0.4 + v.unloaded * C.unloadGap && v.unloaded < C.unload) {
          v.unloaded++; const r = vLocal(v, 18, 54), t = ['rifle', 'rifle', 'rusher', 'rifle', 'grenadier'][v.unloaded % 5];
          spawnEnemy(r.x, ENEMY_TYPES_OK(t), -v.face); dust(r.x, GY);
        }
        if (v.unloaded >= C.unload && v.t > 0.6 + C.unload * C.unloadGap) { v.st = 'fight'; v.t = 0; }
      }
      if (v.st === 'fight') {
        v.vx -= Math.sign(v.vx) * Math.min(Math.abs(v.vx), D.brake * dt); v.open = Math.max(0, v.open - dt * 1.2);
        const want = clamp(Math.atan2(p.y - 24 - (v.y - 54), Math.max(40, ad)), -0.6, 0.6); v.aim += (want - v.aim) * (1 - Math.exp(-dt * 5));
        v.burstCd -= dt;
        if (v.burstCd <= 0 && onScreen && !p.dead) { v.burst = 9; v.burstCd = rand(1.4, 2.2); }
        if (v.burst > 0 && (v.burstT -= dt) <= 0) {
          v.burstT = 0.1; v.burst--; const m = vehMuzzle(v), a = v.aim + rand(-0.05, 0.05);
          bullets.push({ x: m.x, y: m.y, vx: v.face * Math.cos(a) * 440, vy: Math.sin(a) * 440, owner: 'e', dmg: C.mgDmg, life: 0.9, trail: 6 });
          flashAt(m.x, m.y, v.face, false); if (Math.random() < 0.5) SFX.shot(ad * 0.6, 0.05);
        }
        if (ad > D.hold + 110) v.st = 'drive';
      }
    }
    let nx = v.x + v.vx * dt; if (v.lane || !driveBlock(v, nx)) v.x = nx; else v.vx = 0;
    v.wp += Math.abs(v.vx) * dt / 9;
    if (pitAt(v.x) && !plats.some(q => q.plank && v.x > q.x && v.x < q.x + q.w)) { v.y += 160 * dt; if (v.y > GY + 24) { v.dead = true; v.wreck = false; v.gone = true; } }
    else if (!v.lane) { v.y = groundAt(v.x); v.tilt = (v.tilt || 0) + (hillSlope(v.x, VEH[v.k].hw * 0.6) - (v.tilt || 0)) * Math.min(1, dt * 8); }
    if (Math.abs(v.vx) > 6 && ad < 360 && (v.eng = (v.eng || 0) - dt) <= 0) { v.eng = 0.14; sNoise({ type: 'lowpass', freq: 120, gain: 0.07 * clamp(1 - ad / 360, 0.1, 1), decay: 0.05, dur: 0.1 }); }
  } else if (v.k === 'theli') updateTroopHeli(v, dt);
  else if (v.k === 'gboss') updateGunBoss(v, dt);
  else if (v.k === 'etruck') {                                                // the convoy keeps rolling, whatever is in the way
    v.face = -1; v.vx = Math.max(-D.speed, v.vx - D.acc * dt);
    let nx = v.x + v.vx * dt; if (!driveBlock(v, nx)) v.x = nx; else v.vx *= 0.5;
    v.wp += Math.abs(v.vx) * dt / 7;
    if (pitAt(v.x) && !plats.some(q => q.plank && v.x > q.x && v.x < q.x + q.w)) { v.y += 160 * dt; if (v.y > GY + 24) vehDie(v); }
    else { v.y = groundAt(v.x); v.tilt = (v.tilt || 0) + (hillSlope(v.x, D.hw * 0.6) - (v.tilt || 0)) * Math.min(1, dt * 8); }
    v.hitT = (v.hitT || 0) - dt;                                               // don't stand in the road
    if (!p.dead && !p.veh && v.hitT <= 0 && Math.abs(v.x - p.x) < D.hw - 6 && p.y > v.y - 30 && Math.abs(v.vx) > 30) { v.hitT = 3; damagePlayer(18, -1); p.vx = -160; p.vy = -140; p.ground = false; }
    if (ad < 380 && (v.eng = (v.eng || 0) - dt) <= 0) { v.eng = 0.12; sNoise({ type: 'lowpass', freq: 150, gain: 0.06 * clamp(1 - ad / 380, 0.1, 1), decay: 0.05, dur: 0.1 }); }
  }
}
function ENEMY_TYPES_OK(t) { return (typeof ENEMY_TYPES !== 'undefined' && ENEMY_TYPES[t]) ? t : 'rifle'; }
function updateTroopHeli(v, dt) {
  const C = VW_CFG.theli, p = player; v.fr += dt * 24; v.rt = (v.rt || 0) - dt;
  if (v.rt <= 0) { v.rt = 0.085; SFX.rotor(clamp(1 - Math.abs(v.x - p.x) / 520, 0.08, 1)); }
  if (v.st === 'idle') { v.st = 'in'; v.tx = clamp(p.x + v.dir0 * 120, camX + 60, camX + VW - 60); v.t = 0; }
  if (v.st === 'in') { const d = v.tx - v.x; v.x += clamp(d, -1, 1) * Math.min(Math.abs(d) * 2.2 + 20, VEH.theli.speed) * dt; if (Math.abs(d) < 5) { v.st = 'drop'; v.t = 0; v.unloaded = 0; } v.face = Math.sign(p.x - v.x) || v.face; }
  else if (v.st === 'drop') {
    v.open = Math.min(1, v.t * 2);
    if (v.open >= 1 && v.t > 0.5 + v.unloaded * C.dropGap && v.unloaded < C.troops) {
      v.unloaded++; const gx = v.x + (v.unloaded - 3) * 11; spawnEnemy(gx, ['rifle', 'rifle', 'rusher', 'rifle', 'grenadier'][v.unloaded % 5] && ENEMY_TYPES_OK(['rifle', 'rifle', 'rusher', 'rifle', 'grenadier'][v.unloaded % 5]), Math.sign(p.x - gx) || 1); dust(gx, GY); v.rope = true;
    }
    if (v.t > 0.8 + C.troops * C.dropGap + 0.6) { v.st = 'leave'; v.t = 0; }
  } else if (v.st === 'leave') { v.open = Math.max(0, v.open - dt * 2); v.y -= 40 * dt; v.x += v.dir0 * -1 * -1 * 0 + Math.sign(v.x - p.x || 1) * 150 * dt; if (v.t > 4) { v.dead = true; v.gone = true; } }
  else if (v.st === 'dying') {
    v.vy += 260 * dt; v.y += v.vy * dt; v.x += Math.sign(v.x - p.x || 1) * 60 * dt; v.spin = (v.spin || 0) + dt * 6;
    if (Math.random() < dt * 30) parts.push({ kind: 'px', x: v.x + rand(-10, 10), y: v.y + rand(-4, 8), vx: rand(-10, 10), vy: rand(-30, -10), g: -10, life: rand(0.5, 1.1), col: Math.random() < 0.5 ? '#2b2829' : '#ff7020' });
    if (v.y >= GY - 12) { explode(v.x, GY - 8, 76, 40, 'player'); fires.push({ x: v.x, t: 6, w: 20 }); addScore(VEH[v.k].score); stats.vehicles = (stats.vehicles || 0) + 1; parts.push({ kind: 'label', x: v.x, y: GY - 56, txt: VEH[v.k].name + ' DOWN', life: 1.6 }); if (VEH[v.k].boss) { explode(v.x + 30, GY - 8, 70, 30, 'player'); shake = 6; } v.gone = true; v.wreck = false; }
  }
}

// --------------------------------------------------------------------- update ----
function vehiclesUpdate(dt) {
  const p = player;
  if (!p.veh && !p.dead && actHit('use') && p.ground && !p.climb && time - (p.exitT || -9) > 0.25) {
    let best = null, bd = 1e9;
    for (const v of vehicles) if (v.team === 'p' && !v.dead && !v.occ) { const d = Math.abs(v.x - p.x); if (d < VEH[v.k].hw + 16 && d < bd) { best = v; bd = d; } }
    if (best && !p.lane) vehEnter(best); else laneToggle();
  }
  for (const v of vehicles) {
    v.flash -= dt;
    if (v.dead && !v.gone && VEH[v.k].air) { v.fr += dt * 20; updateTroopHeli(v, dt); }
    else if (v.team === 'e' && !v.dead) updateEnemyVehicle(v, dt);
    if (v.wreck) { v.t += dt; if (Math.random() < dt * 4) parts.push({ kind: 'px', x: v.x + rand(-20, 20), y: GY - rand(20, 34), vx: rand(-8, 8), vy: rand(-40, -20), g: -14, life: rand(0.8, 1.6), col: '#2b2829' }); }
    if (!v.occ && v.team === 'p' && !v.dead) { v.vx *= Math.pow(0.05, dt); v.x += v.vx * dt; }
  }
  // bullets against vehicles
  for (const bl of bullets) {
    if (bl.life <= 0) continue;
    if (bl.owner === 'p') {
      for (const v of vehicles) if (!v.dead && v.team === 'e' && (!v.lane || bl.lane) && inBox(bl.x, bl.y, vehBox(v))) {
        vehDamage(v, bl.dmg * vehBulletMult(v, bl)); bl.life = 0; spark(bl.x, bl.y); SFX.impact(); stats.hits++; hitMark(bl.x, bl.y, false); break;
      }
    } else {
      const pv = playerVeh();
      if (pv && inBox(bl.x, bl.y, vehBox(pv))) { vehDamage(pv, bl.dmg * VEH[pv.k].armor); bl.life = 0; spark(bl.x, bl.y); SFX.impact(); }
    }
  }
  updateShells(dt);
  vehicles = vehicles.filter(v => !v.gone && (v.x > -300 && v.x < LEVEL_END + 300));
  if (p.veh && p.veh.dead) vehExit(p.veh, true);
}
function spawnVehicleEvent(kind, side, opts = {}) {                          // enemy armour arrives from off screen
  const left = side === 'left', x = left ? player.x - VWZ / 2 - 90 : player.x + VWZ / 2 + (VEH[kind].boss ? 40 : 90);
  const v = addVehicle(kind, x, Object.assign({ face: left ? 1 : -1, dir0: left ? -1 : 1 }, opts));
  if (kind === 'gboss') { v.y = GY - VW_CFG.gboss.alt; }
  if (opts.lane) v.y = GY - LANE_DY;
  if (kind === 'theli') { v.x = left ? player.x - VWZ / 2 - 120 : player.x + VWZ / 2 + 120; v.y = GY - VW_CFG.theli.alt - rand(0, 10); }
  if (!VEH[kind].boss && !opts.quiet) banner(kind === 'theli' ? 'TROOP HELICOPTER' : kind === 'apc' ? 'APC INBOUND' : opts.lane ? 'ARMOUR ON THE FAR ROAD' : 'ENEMY TANK', 2.2, '#e05040'); SFX.warn(); hint(opts.lane ? 'lane' : kind === 'etank' || kind === 'btank' ? 'etank' : 'vehicle');
  return v;
}
function vehiclesLoad() {
  vehicles = []; shells = [];
  for (const t of (LEVEL.vehicles || [])) {
    const [k, x, team] = t; const v = addVehicle(k, x, { face: team === 'e' ? -1 : 1 });
    if (team === 'e') { v.team = 'e'; if (k === 'etank') v.st = 'fight'; }
  }
}
function vehiclesOnRespawn() { const p = player; if (p) p.veh = null; for (const v of vehicles) v.occ = false; vehicles = vehicles.filter(v => v.team === 'p' || !v.dead); }

// ----------------------------------------------------------------------- draw ----
function drawVehicle(v) {
  const D = VEH[v.k], sx = Math.floor(v.x) - camI; if (sx < -D.sw || sx > VWZ + D.sw) return;
  const fr = D.frames > 2 ? Math.floor(v.fr) % D.frames : Math.floor(v.wp) % D.frames;
  const air = D.air, name = D.spr + (v.k === 'tank' || v.k === 'etank' ? '_' + fr : '_' + fr);
  if (!air) shadow(sx, v.lane ? v.y : groundAt(v.x), D.hw * 0.8, 0.8);
  ctx.save();
  if (!air && v.tilt) { const gy = Math.round(v.y); ctx.translate(sx, gy); ctx.rotate(v.tilt); ctx.translate(-sx, -gy); }
  if (v.wreck) ctx.filter = 'brightness(0.38) saturate(0.4)'; else if (v.lane && !player.lane) ctx.filter = 'brightness(0.55) saturate(0.6)';
  ctx.translate(sx, Math.round(air ? v.y - 36 : v.y - D.top)); if (!air) ctx.scale(v.face, 1);
  else { if (v.st === 'dying') ctx.rotate((v.spin || 0) * v.face * 0.35); ctx.scale(-v.face, 1); }
  const S = D.sw / 2, bob = (!air && !v.wreck && Math.abs(v.vx) > 8) ? ((Math.floor(v.wp * 2) % 2) ? 0 : -1) : 0;
  if (air) {
    spDraw(ctx, name, -S, -(air ? 0 : 0));
    if (v.open > 0 && v.rope) {                                                // ropes hang to the ground
      ctx.fillStyle = '#9a8a5c'; for (const rx of [-24, -6, 10]) ctx.fillRect(rx, 57, 1, Math.max(0, Math.min(GY - v.y - 21, 110 * v.open)));
    }
  } else if (v.k === 'jeep') {
    ctx.translate(0, bob);
    spDraw(ctx, name, -S, 0);
    if (v.occ) spDraw(ctx, 'crew', -S + 34, 8);
    ctx.save(); ctx.translate(-S + 58, 16); ctx.rotate(v.occ ? aimPitch : 0); spDraw(ctx, 'jeep_mg', -3 - v.recoil * 0.6, -5); ctx.restore();
  } else if (v.k === 'tank' || v.k === 'etank' || v.k === 'btank') {
    ctx.translate(0, bob * 0.5);
    spDraw(ctx, name, -S, 0);
    const aim = v.occ ? aimPitch : v.aim, pre = D.spr;
    ctx.save(); ctx.translate(-S + 83, 13); ctx.rotate(aim); spDraw(ctx, pre + '_gun', -11 - v.recoil, -5); ctx.restore();
    spDraw(ctx, pre + '_turret', -S + 43, -5);
    if (v.occ) spDraw(ctx, 'crew', -S + 56, -17);
    if (v.warn > 0) { const m = vLocal(v, 83, 13); ctx.restore(); ctx.save(); ctx.fillStyle = '#ff5030'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 40); ctx.fillRect(Math.round(m.x - camI) - 2, Math.round(m.y) - 2, 4, 4); ctx.restore(); return; }
  } else if (v.k === 'etruck') {
    spDraw(ctx, name, -S, bob);
  } else if (v.k === 'apc') {
    spDraw(ctx, name, -S, 0);
    ctx.save(); ctx.translate(-S + 59, 7); ctx.rotate(v.aim); spDraw(ctx, 'apc_turret', -11, -7); ctx.restore();
    if (v.open > 0.05) { ctx.fillStyle = '#050506'; ctx.fillRect(-S + 11, 24, 22, 22); ctx.fillStyle = '#3d414a'; ctx.beginPath(); ctx.moveTo(-S + 11, 46); ctx.lineTo(-S - 12 * v.open, 60); ctx.lineTo(-S + 22, 60); ctx.lineTo(-S + 33, 46); ctx.fill(); }
  }
  if (v.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4; if (!air && v.k !== 'jeep' && v.k !== 'apc') spDraw(ctx, name, -S, 0); else if (!air) spDraw(ctx, name, -S, 0); else spDraw(ctx, name, -S, 0); }
  ctx.restore();
}
function drawLaneVehicles() { for (const v of vehicles) if (v.lane && (!v.dead || v.wreck)) drawVehicle(v); }
function drawVehicles() { for (const v of vehicles) if (!v.lane && (!v.dead || v.wreck || (VEH[v.k].air && !v.gone))) drawVehicle(v); }
function drawShells() {
  for (const s of shells) {
    const x = Math.floor(s.x) - camI, y = Math.floor(s.y), a = Math.atan2(s.vy, s.vx);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#0b0a07'; ctx.fillRect(-4, -2, 9, 4); ctx.fillStyle = '#ffb040'; ctx.fillRect(-3, -1, 7, 2); ctx.fillStyle = '#fff2b0'; ctx.fillRect(2, -1, 3, 2); ctx.restore();
    lights.push({ x: s.x, y: s.y, r: 30, life: 0.05, max: 0.05, col: '#ffa040', gy: GY });
  }
}
function drawVehicleHUD() {                                                   // HUD layer: own vehicle status, markers on enemy armour
  const c = hctx, pv = playerVeh();
  if (pv) {
    const D = VEH[pv.k], w = 90, x = (VW - w) / 2, y = VH - 20, k = clamp(pv.hp / pv.hpMax, 0, 1);
    c.fillStyle = 'rgba(10,10,8,.65)'; c.fillRect(x - 6, y - 12, w + 12, 26);
    text(c, D.name, x, y - 9, '#c8c0a8'); c.fillStyle = '#0b0a07'; c.fillRect(x - 1, y, w + 2, 7);
    c.fillStyle = k > 0.5 ? '#9ab04a' : k > 0.25 ? '#e0b05a' : '#e05a3a'; c.fillRect(x, y + 1, Math.round(w * k), 5);
    if (pv.k === 'tank') { const rl = clamp(1 - pv.cd / VW_CFG.tank.cannonCd, 0, 1); c.fillStyle = '#2c331f'; c.fillRect(x, y + 8, w, 2); c.fillStyle = rl >= 1 ? '#ffd070' : '#8a7a4a'; c.fillRect(x, y + 8, Math.round(w * rl), 2); }
  } else if (!player.dead) {
    for (const v of vehicles) if (v.team === 'p' && !v.dead && !v.occ && Math.abs(v.x - player.x) < VEH[v.k].hw + 22) {
      const t = (TOUCH ? 'TAP USE' : keyName('use') + '  DRIVE'), sx = Math.floor(v.x) - camX; text(c, t, sx - textW(t) / 2, Math.floor(v.y - VEH[v.k].top - 14 + Math.sin(time * 5) * 2), '#e8e0a8');
    }
    const p = player, nearV = vehicles.some(v => v.team === 'p' && !v.dead && !v.occ && Math.abs(v.x - p.x) < VEH[v.k].hw + 22);
    if (!nearV && p.ground && (p.lane || (laneAt(p.x) && vehicles.some(v => v.lane && !v.dead)))) {
      const t = (TOUCH ? 'USE' : keyName('use')) + (p.lane ? '  DROP DOWN' : '  FAR ROAD'), sx = Math.floor(p.x) - camX;
      text(c, t, sx - textW(t) / 2, Math.floor(p.y - 62 + Math.sin(time * 5) * 1.5), p.lane ? '#c8c0a8' : '#e8e0a8');
    }
  }
  for (const v of vehicles) if (v.team === 'e' && !v.dead && v.x > camX && v.x < camX + VW) {                 // armour health
    const D = VEH[v.k], sx = Math.floor(v.x) - camX, y = Math.floor(v.y - (D.air ? 34 : D.top + 8)), k = clamp(v.hp / v.hpMax, 0, 1);
    c.fillStyle = '#0b0a07'; c.fillRect(sx - 15, y, 31, 5); c.fillStyle = '#e05a3a'; c.fillRect(sx - 14, y + 1, Math.round(29 * k), 3);
  }
}
