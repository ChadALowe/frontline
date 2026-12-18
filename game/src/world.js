// =============================================================================
//  FRONTLINE - world features. Concatenated last (shared scope).
//   * elevated platforms + ladders (climb, drop through, enemies on rooftops)
//   * vertical aim assist so you can shoot up at / down on other levels
//   * pits with a rope bridge that collapses under you
//   * mines, fuel truck, gunship strafing run
//   * three extra mission types: stealth, demolition, hunt
//  All tunables live in WORLD (config.js).
// =============================================================================
const PIT_DEPTH = 70;
let plats = [], ladders = [], pits = [], evts = [], heli = null, fires = [], dropUntil = 0, aimPitch = 0;

const spItem = n => META.sp.items[n];
function spDraw(c, name, x, y, flip) {
  const it = spItem(name); if (!it) return;
  if (flip) { c.save(); c.translate(Math.round(x) + it.w, Math.round(y)); c.scale(-1, 1); c.drawImage(IMG.sp, it.x, it.y, it.w, it.h, 0, 0, it.w, it.h); c.restore(); }
  else c.drawImage(IMG.sp, it.x, it.y, it.w, it.h, Math.round(x), Math.round(y), it.w, it.h);
}
function spTileV(c, name, x, y0, y1) {                         // repeat a tile downwards from y0 to y1
  const it = spItem(name); if (!it) return;
  for (let y = y0; y < y1; y += it.h) { const h = Math.min(it.h, y1 - y); c.drawImage(IMG.sp, it.x, it.y, it.w, h, Math.round(x), Math.round(y), it.w, h); }
}
function spTileH(c, name, x, y, w) {
  const it = spItem(name); if (!it) return;
  for (let xx = 0; xx < w; xx += it.w) { const ww = Math.min(it.w, w - xx); c.drawImage(IMG.sp, it.x, it.y, ww, it.h, Math.round(x + xx), Math.round(y), ww, it.h); }
}

// ------------------------------------------------------------------ load ----
function pitAt(x) { for (const p of pits) if (x > p.x0 && x < p.x1) return p; return null; }
function worldLoad() {                                          // called from reset() once the props are placed
  plats = []; ladders = []; pits = []; evts = []; heli = null; fires = []; dropUntil = 0; aimPitch = 0;
  for (const q of (LEVEL.plats || [])) {
    const pl = { x: q.x, w: q.w, y: GY - q.e, e: q.e, s: q.s || 'scaf' }; plats.push(pl);
    if (q.lad === -1 || q.lad === 2) ladders.push({ x: q.x - 3, y0: pl.y, dir: -1, plat: pl });
    if (q.lad === 1 || q.lad === 2) ladders.push({ x: q.x + q.w + 3, y0: pl.y, dir: 1, plat: pl });
  }
  for (const pt of (LEVEL.pits || [])) {
    const pit = { x0: pt.x0, x1: pt.x1, planks: [], falling: [], collapse: null, gone: false, goneT: 0 };
    for (let x = pt.x0; x < pt.x1; x += 12) { const pl = { x, w: 12, y: GY, plank: true }; pit.planks.push(pl); plats.push(pl); }
    pits.push(pit);
  }
  for (const e of (LEVEL.events || [])) evts.push({ t: e.t, x: e.x, side: e.side, done: false });
  directorLoad(); mateJoined = false; hillsLoad(); lanesLoad(); structLoad(); vehiclesLoad(); supportLoad(); warLoad();
}
function worldPostSpawn() {                                     // after enemies exist: rooftop positions, officers, stealth flags
  LEVEL.enemies.forEach((t, i) => {
    const e = enemies[i]; if (!e) return;
    if (t[4]) { e.y = GY - t[4]; e.elev = t[4]; }
    if (t[5]) { e.mark = true; e.hp = e.hpMax = Math.round(e.hpMax * WORLD.hunt.hpMult); }
  });
  for (const o of MISSION.objectives) if (o.type === 'stealth') {
    o.alarm = false;
    for (const e of enemies) if (e.home >= o.zone[0] && e.home <= o.zone[1] && !e.mark) { e.stealth = true; e.detect = 0; if (!e.elev) e.face = Math.random() < 0.5 ? 1 : -1; }
  }
  for (const o of MISSION.objectives) if (o.type === 'demo') { o.fuseT = null; o.beep = 0; }
}
function worldOnRespawn() {                                     // a fresh attempt: reset half-finished demolition jobs
  player.lane = 0; player.laneHop = false;
  for (const o of MISSION.objectives) if (o.type === 'demo') {
    o.fuseT = null;
    for (const q of props) if (q.type === 'site' && q.x >= o.zone[0] && q.x <= o.zone[1]) { q.planted = false; q.plant = 0; }
  }
  heli = null; vehiclesOnRespawn(); strikeRun = null; bombs = [];
}

// ---------------------------------------------------------- ladders / climb ----
function ladderNear(x, y) {
  if (player.lane) return null;
  for (const l of ladders) if (Math.abs(x - l.x) <= WORLD.ladderGrab && y >= l.y0 - 2 && y <= (l.from || GY) + 1) return l;
  return null;
}
function standingOnPlat(p) { return plats.some(q => !q.plank && Math.abs(p.y - q.y) < 1.5 && p.x > q.x - 2 && p.x < q.x + q.w + 2); }
function worldPlayerClimb(dt) {                                 // returns true while the soldier is on a ladder (skips normal movement)
  const p = player;
  if (p.dead) { p.climb = null; return false; }
  if (!p.climb) {
    if (p.stance === 'crouch' && p.ground && act('crouch') && standingOnPlat(p)) {     // hold crouch on a platform to drop through
      p.dropT = (p.dropT || 0) + dt;
      if (p.dropT > WORLD.dropHold) { dropUntil = time + 0.28; p.ground = false; p.y += 2; p.dropT = 0; dust(p.x, p.y); }
    } else p.dropT = 0;
    if (p.trans || p.reload || p.throwAnim || p.nadeAim !== null || state !== 'play' || p.stance !== 'stand') return false;
    const l = ladderNear(p.x, p.y);
    if (!l) return false;
    const top = p.y <= l.y0 + 1.5;
    if ((!top && actHit('jump')) || (top && actHit('crouch'))) {
      p.climb = l; p.x = l.x; p.vx = 0; p.vy = 0; p.ground = false; p.climbPh = 0; p.rack = null; p.jheld = true;
      if (top) p.y = l.y0 + 3; else p.y = p.y - 1;
      hint('ladder'); SFX.bolt(); return true;
    }
    return false;
  }
  const l = p.climb, up = act('jump'), dn = act('crouch'), dir = (act('right') ? 1 : 0) - (act('left') ? 1 : 0);
  p.vx = 0; p.vy = 0; p.ground = false; p.jheld = up; p.noDmg += 0;
  const mv = (up ? -1 : 0) + (dn ? 1 : 0);
  if (dir && !mv) { p.climb = null; p.vx = dir * 55; p.face = dir; return false; }  // step off sideways
  p.y += mv * WORLD.climbSpeed * dt; p.climbPh += mv * dt * 6;
  if (mv && Math.floor(p.climbPh) !== Math.floor(p.climbPh - mv * dt * 6) && Math.random() < 0.5) SFX.step(0.5);
  if (p.y <= l.y0) {                                            // reached the top: step onto the deck
    p.climb = null; p.x = l.landX !== undefined ? l.landX : l.plat.x + (l.dir < 0 ? 6 : l.plat.w - 6); p.y = l.y0; p.ground = true; p.vy = 0; return true;
  }
  const bot = l.from || GY;
  if (p.y >= bot && mv >= 0) { p.y = bot; if (mv > 0) { p.climb = null; p.ground = true; } return true; }
  return true;
}

// -------------------------------------------------------------- vertical aim ----
function worldAimUpdate(dt) {
  const p = player, A = WORLD.aim, my = p.y - HEIGHT[playerStanceNow() === 'air' ? 'stand' : playerStanceNow()] * 0.6;
  let sameD = 1e9, hiD = 1e9, hi = null;
  for (const e of enemies) {
    if (e.dead || e.x < camX - 10 || e.x > camX + VW + 10) continue;
    const dx = (e.x - p.x) * p.face; if (dx < 20 || dx > A.range) continue;
    const b = enemyBox(e), dy = (b.y0 + b.y1) / 2 - my;
    if (Math.abs(dy) < A.minDiff) { if (dx < sameD) sameD = dx; } else if (dx < hiD) { hiD = dx; hi = { dx, dy }; }
  }
  const want = hi && hiD < sameD ? clamp(Math.atan2(hi.dy, hi.dx), -A.maxPitch, A.maxPitch) : 0;
  aimPitch += (want - aimPitch) * (1 - Math.exp(-dt * 12));
  if (Math.abs(aimPitch) < 0.004) aimPitch = 0;
}

// ------------------------------------------------------------------- pits ----
function pitFall(p) {
  const pit = pitAt(p.x) || pits.reduce((a, b) => (!a || Math.abs(b.x0 - p.x) < Math.abs(a.x0 - p.x) ? b : a), null);
  damagePlayer(WORLD.bridge.fallDmg, 0, true);
  if (p.dead || !pit) return;
  const far = pit.collapse || pit.gone;
  p.x = far ? pit.x1 + 30 : pit.x0 - 30; p.y = GY; p.vy = 0; p.vx = 0; p.ground = true; p.invuln = Math.max(p.invuln, 1.0);
  parts.push({ kind: 'label', x: p.x, y: p.y - 62, txt: far ? 'MADE IT ACROSS' : 'FELL', life: 1.2 });
}
function restoreBridge(pit) {
  pit.gone = false; pit.goneT = 0; pit.collapse = null; pit.falling = [];
  for (const pl of pit.planks) { pl.fell = false; plats.push(pl); }
  parts.push({ kind: 'label', x: pit.x0 - 10, y: GY - 40, txt: 'BRIDGE REPAIRED', life: 1.4 });
}
function updatePits(dt) {
  const p = player;
  for (const pit of pits) {
    for (const f of pit.falling) { f.vy += 700 * dt; f.y += f.vy * dt; f.r += f.vr * dt; }
    pit.falling = pit.falling.filter(f => f.y < VH + 20);
    const onBridge = !p.dead && p.ground && Math.abs(p.y - GY) < 1.5 && p.x > pit.x0 + 4 && p.x < pit.x1 - 4;
    if (!pit.collapse && !pit.gone && onBridge) {
      pit.collapse = { t: -WORLD.bridge.delay, front: pit.x0 }; hint('bridge');
      parts.push({ kind: 'label', x: p.x, y: p.y - 62, txt: 'BRIDGE COLLAPSING!', life: 1.4 }); SFX.warn();
    }
    if (pit.collapse) {
      const c = pit.collapse; c.t += dt;
      if (c.t > 0) {
        c.front += WORLD.bridge.front * dt; shake = Math.max(shake, 0.5);
        for (const pl of pit.planks) if (!pl.fell && pl.x + 6 < c.front) {
          pl.fell = true; const i = plats.indexOf(pl); if (i >= 0) plats.splice(i, 1);
          pit.falling.push({ x: pl.x, y: GY, vy: rand(0, 60), r: 0, vr: rand(-4, 4) }); dust(pl.x + 6, GY, false);
          if (Math.random() < 0.4) SFX.crate();
        }
        if (c.front > pit.x1 + 12) { pit.collapse = null; pit.gone = true; pit.goneT = 0; }
      }
    }
    if (pit.gone) { pit.goneT += dt; if (p.x < pit.x0 - 4 && pit.goneT > WORLD.bridge.respawn) restoreBridge(pit); }   // never strand the player on the near side
  }
  if (!p.dead && p.y > GY + 26) pitFall(p);
  for (let i = enemies.length - 1; i >= 0; i--) { const e = enemies[i]; if (!e.dead && e.y > GY + 26) enemies.splice(i, 1); }
}

// ------------------------------------------------------------ mines + truck ----
function updateMines(dt) {
  for (const q of props) if (q.type === 'truck' && !q.dead)       // tall target: a standing shooter's rounds clear the cab, so count the whole silhouette
    for (const b of bullets) if (b.owner === 'p' && b.life > 0 && b.y > GY - 70 && b.y <= q.y + 1 && b.x > q.x && b.x < q.x + q.w) { b.life = 0; coverImpact(q, b); hitProp(q, b); }
  const p = player, M = WORLD.mine;
  for (const q of props.slice()) {
    if (q.type !== 'mine' || q.dead) continue;
    const cx = q.x + q.w / 2;
    let go = !p.dead && p.ground && Math.abs(p.y - GY) < 2 && Math.abs(p.x - cx) < M.trigger;
    if (!go) for (const e of enemies) if (!e.dead && Math.abs(e.y - GY) < 2 && Math.abs(e.x - cx) < M.trigger) { go = true; break; }
    if (!go) for (const b of bullets) if (b.owner === 'p' && b.life > 0 && b.y > GY - 40 && b.y < GY + 2 && Math.abs(b.x - cx) < Math.abs(b.vx) / 60 + 5) { go = true; b.life = 0; spark(b.x, b.y); break; }
    if (go) { damageProp(q, 99); if (Math.abs(p.x - cx) < M.trigger + 30) stats.mines = (stats.mines || 0) + 1; }
  }
  if (!p.dead && p.ground) for (const q of props) if (q.type === 'mine' && !q.dead && Math.abs(q.x + q.w / 2 - p.x) < 150) { hint('mine'); break; }
}
function truckExtras(c) {                                       // a fuel truck keeps burning and pops secondary blasts
  explode(c.x - 40, GY - 8, 78, 26, 'world'); explode(c.x + 40, GY - 8, 78, 26, 'world');
  fires.push({ x: c.x, t: WORLD.truck.burn, w: 42 });
  for (let i = 0; i < 16; i++) parts.push({ kind: 'px', x: c.x + rand(-30, 30), y: GY - rand(6, 26), vx: rand(-120, 120), vy: rand(-280, -80), g: 520, life: rand(0.6, 1.4), col: Math.random() < 0.5 ? '#ffb040' : '#3a3a3c' });
}
function updateFires(dt) {
  for (const f of fires) {
    f.t -= dt; f.s = (f.s || 0) - dt;
    if (f.s <= 0) {
      f.s = 0.05;
      parts.push({ kind: 'px', x: f.x + rand(-f.w, f.w), y: GY - rand(3, 14), vx: rand(-8, 8), vy: rand(-70, -30), g: -30, life: rand(0.25, 0.55), col: ['#ffb040', '#ff7020', '#c03810', '#ffd070'][(Math.random() * 4) | 0] });
      if (Math.random() < 0.4) parts.push({ kind: 'px', x: f.x + rand(-f.w, f.w), y: GY - rand(10, 20), vx: rand(-6, 10), vy: rand(-50, -24), g: -12, life: rand(0.8, 1.6), col: '#2b2829' });
    }
    if (Math.random() < dt * 8) lights.push({ x: f.x, y: GY - 12, r: 52, life: 0.14, max: 0.14, col: '#ff8030', gy: GY });
  }
  fires = fires.filter(f => f.t > 0);
}

// ------------------------------------------------------------------ gunship ----
function startStrafe() {
  const dir = Math.random() < 0.5 ? -1 : 1;
  heli = { x: dir < 0 ? camX + VW + 130 : camX - 130, y: GY - WORLD.heli.alt, dir, hp: WORLD.heli.hp, st: 'warn', t: 0, pass: 1, fireT: 0, fr: 0, rt: 0, flash: 0 };
  banner('GUNSHIP INBOUND   TAKE COVER', 2.6, '#e05040'); SFX.warn(); hint('gunship');
}
function updateHeli(dt) {
  const h = heli, H = WORLD.heli; if (!h) return;
  h.t += dt; h.fr += dt * 26; h.flash -= dt; h.rt -= dt;
  if (h.rt <= 0) { h.rt = 0.085; const d = Math.abs(h.x - player.x); SFX.rotor(clamp(1 - d / 520, 0.08, 1)); }
  if (h.st === 'warn') { h.x += h.dir * 150 * dt; if (h.t > H.warn) { h.st = 'strafe'; h.t = 0; } }
  else if (h.st === 'strafe') {
    h.x += h.dir * H.speed * dt; h.fireT -= dt;
    const onScr = h.x > camX - 20 && h.x < camX + VW + 20;
    if (h.fireT <= 0 && onScr) {
      h.fireT = H.fireEvery;
      const mx = h.x + h.dir * 74, my = h.y + 21, tx = h.x + h.dir * H.ahead, a = Math.atan2(GY - 6 - my, tx - mx) + rand(-0.025, 0.025);
      bullets.push({ x: mx, y: my, vx: Math.cos(a) * H.bulletSpeed, vy: Math.sin(a) * H.bulletSpeed, owner: 'e', dmg: H.dmg, life: 0.8, trail: 9 });
      parts.push({ kind: 'px', x: mx, y: my, vx: 0, vy: 0, g: 0, life: 0.05, col: '#ffe9a0' });
      if (Math.random() < 0.35) SFX.shot(160, 0.6);
    }
    if ((h.dir < 0 && h.x < camX - 150) || (h.dir > 0 && h.x > camX + VW + 150)) {
      if (h.pass < H.passes) { h.pass++; h.dir = -h.dir; h.st = 'warn'; h.t = 0; h.y = GY - H.alt - rand(0, 14); }
      else heli = null;
    }
  } else if (h.st === 'dying') {
    h.vy += 260 * dt; h.y += h.vy * dt; h.x += h.dir * 70 * dt; h.spin = (h.spin || 0) + dt * 6;
    if (Math.random() < dt * 30) parts.push({ kind: 'px', x: h.x + rand(-10, 10), y: h.y + rand(-4, 8), vx: rand(-10, 10), vy: rand(-30, -10), g: -10, life: rand(0.5, 1.1), col: Math.random() < 0.5 ? '#2b2829' : '#ff7020' });
    if (h.y >= GY - 12) {
      explode(h.x, GY - 8, 72, 30, 'world'); fires.push({ x: h.x, t: 5, w: 18 }); addScore(H.score);
      parts.push({ kind: 'label', x: h.x, y: GY - 56, txt: 'GUNSHIP DOWN', life: 1.6 }); stats.gunships = (stats.gunships || 0) + 1; heli = null;
    }
    return;
  }
  if (heli && h.st !== 'dying') {
    for (const b of bullets) {
      if (b.owner !== 'p' || b.life <= 0) continue;
      if (Math.abs(b.x - h.x) < 64 && Math.abs(b.y - h.y) < 22) {
        h.hp -= b.dmg * H.bodyMult; h.flash = 0.06; b.life = 0; spark(b.x, b.y); SFX.impact(); stats.hits++; hitMark(b.x, b.y, false);
        if (h.hp <= 0) { h.st = 'dying'; h.vy = 0; banner('GUNSHIP HIT', 1.4, '#b8d070'); }
      }
    }
  }
}

// ------------------------------------------------- stealth / demolition / hunt ----
function stealthObj() { return MISSION.objectives.find(o => o.type === 'stealth' && !o.done && o.zone && player.x > o.zone[0] - 220 && player.x < o.zone[1] + 20); }
function raiseAlarm(src) {
  const o = MISSION.objectives.find(q => q.type === 'stealth' && src.home >= q.zone[0] && src.home <= q.zone[1]);
  if (!o || o.alarm) { src.stealth = false; return; }
  o.alarm = true;
  for (const e of enemies) if (e.stealth && e.home >= o.zone[0] && e.home <= o.zone[1]) { e.stealth = false; if (!e.dead && !e.alert) { e.alert = true; e.cd = rand(0.3, 0.9); } }
  banner('ALARM RAISED', 2.2, '#e05040'); SFX.warn();
  const S = WORLD.stealth;
  for (let i = 0; i < S.reinforce + (RUN ? RUN.stage > 1 ? 1 : 0 : 0); i++) spawnEnemy(camX + VW + 30 + i * 22, ['rifle', 'rifle', 'rusher', 'flanker'][i % 4], -1);
}
function stealthSense(e, dt, onScreen) {
  const p = player, S = WORLD.stealth, dx = p.x - e.x, ad = Math.abs(dx);
  const st = playerStanceNow(), base = S.sight[st === 'air' ? 'stand' : st] || S.sight.stand;
  const range = base * (p.sprinting ? 1.25 : 1) * (p.stance === 'prone' && Math.abs(p.vx) < 4 ? 0.8 : 1);
  const front = sign(dx) === e.face || ad < S.hear;
  const lit = Math.abs(p.y - e.y) < 70;
  if (!p.dead && onScreen && lit && ad < range && front && !(p.stance === 'prone' && ad > 30 && coverBlocks(e, p))) e.detect += dt * (1 + (1 - ad / range) * 1.4);
  else e.detect = Math.max(0, e.detect - dt * 0.7);
  if (e.detect >= S.detect) raiseAlarm(e);
}
function coverBlocks(e, p) { return boxes.some(b => b.x > Math.min(e.x, p.x) && b.x + b.w < Math.max(e.x, p.x) && b.y < p.y - 14); }
function demoSites(o) { return props.filter(q => q.type === 'site' && q.x >= o.zone[0] && q.x <= o.zone[1]); }
function worldObjective(o, dt) {                                // returns true when a stealth / demo / hunt objective is done
  const p = player;
  if (o.type === 'vboss') return vbossObjective(o, dt);
  if (o.type === 'convoy') return convoyObjective(o, dt);
  if (o.type === 'stealth') {
    if (p.x >= o.gate - 36) { if (!o.alarm) { addScore(WORLD.stealth.bonus); parts.push({ kind: 'label', x: p.x, y: p.y - 62, txt: 'GHOST BONUS', life: 1.6 }); stats.ghost = (stats.ghost || 0) + 1; } o.done = true; return true; }
    if (p.x > o.zone[0] - 160) hint('stealth');
    return false;
  }
  if (o.type === 'hunt') {
    if (p.x > o.zone[0] - 100 && !enemies.some(e => e.mark && !e.dead && e.home >= o.zone[0] - 40 && e.home <= o.zone[1] + 40)) { addScore(WORLD.hunt.bonus); parts.push({ kind: 'label', x: p.x, y: p.y - 62, txt: 'OFFICER DOWN', life: 1.6 }); return true; }
    return false;
  }
  if (o.type === 'demo') {
    const sites = demoSites(o), D = WORLD.demo;
    if (o.fuseT === null) {
      let near = null;
      for (const s of sites) if (!s.planted && Math.abs(p.x - (s.x + s.w / 2)) < D.range && p.ground && Math.abs(p.y - GY) < 3) near = s;
      for (const s of sites) if (s !== near && !s.planted) s.plant = Math.max(0, (s.plant || 0) - dt * 1.5);
      if (near) {
        hint('plant');
        if (act('peek') && !act('fire') && !p.dead) {
          near.plant = (near.plant || 0) + dt / D.plantTime;
          if (Math.random() < dt * 10) SFX.click();
          if (near.plant >= 1) { near.planted = true; near.plant = 1; SFX.bolt(); parts.push({ kind: 'label', x: near.x + near.w / 2, y: GY - 30, txt: 'CHARGE SET', life: 1.2 }); }
        } else near.plant = Math.max(0, (near.plant || 0) - dt * 1.5);
      }
      if (sites.length && sites.every(s => s.planted)) { o.fuseT = D.fuse; o.beep = 0; banner('CHARGES SET   GET CLEAR', 2.4, '#e05040'); SFX.warn(); }
      return false;
    }
    o.fuseT -= dt;
    if (Math.ceil(o.fuseT) !== o.beep) { o.beep = Math.ceil(o.fuseT); SFX.click(); if (o.fuseT < 6) SFX.warn(); }
    if (o.fuseT <= 0) {
      for (const s of sites) { const c = propCenter(s); removeProp(s); decals.push({ x: c.x, y: GY }); explode(c.x, GY - 8, D.radius, D.damage, 'world'); }
      shake = Math.max(shake, 5); addScore(D.bonus); return true;
    }
    return false;
  }
  return false;
}
function worldObjText(o) {
  if (o.type === 'stealth') return o.text + (o.alarm ? '  ALARM' : '  UNSEEN');
  if (o.type === 'hunt') return o.text;
  if (o.type === 'convoy') return o.text + (o.list ? '  ' + o.list.filter(v => !v.dead).length + ' LEFT' : '');
  if (o.type === 'vboss') return o.text + (o.v && !o.v.dead ? '  ' + Math.ceil(o.v.hp / o.v.hpMax * 100) + '%' : '');
  if (o.type === 'demo') {
    const s = demoSites(o), n = s.filter(q => q.planted).length;
    return o.fuseT === null ? o.text + '  ' + n + '/' + s.length : 'GET CLEAR  ' + Math.max(0, o.fuseT).toFixed(1) + 'S';
  }
  return o.text;
}

// ------------------------------------------------------------------- update ----
function worldUpdate(dt) {                                      // once per frame, after the player and enemies moved
  laneUpdate(dt); directorUpdate(dt);
  vehiclesUpdate(dt); supportUpdate(dt); warUpdate(dt); updatePits(dt); updateMines(dt); updateFires(dt); updateHeli(dt);
  for (const ev of evts) if (!ev.done && player.x > ev.x && !player.dead) { ev.done = true; if (ev.t === 'strafe') directorBig(() => { if (!heli) startStrafe(); }); else if (ev.t === 'lanetank') directorBig(() => { if (lanes.length) hint('laneRoad'); spawnVehicleEvent('etank', ev.side || 'right', { lane: 1 }); }); else if (['etank', 'apc', 'theli'].includes(ev.t)) directorBig(() => spawnVehicleEvent(ev.t, ev.side || 'right')); else if (ev.t === 'drop') directorDrop(() => spawnDrop(clamp(player.x + player.face * 90, camX + 40, camX + VW - 40))); else if (ev.t === 'mate' && !mate) spawnMate(); }
  if (ladders.length && !player.dead && ladders.some(l => Math.abs(l.x - player.x) < 130)) hint('ladder');
  for (const e of enemies) if (e.elev && !e.dead && !(e.y < GY - 1)) e.elev = 0;
}

// -------------------------------------------------------------------- draw ----
function drawPits() {                                           // after the ground layer, before props
  drawLanes(); drawLaneVehicles(); if (player.lane && !player.veh) drawPlayerSprite(); drawHills();
  for (const pit of pits) {
    const x0 = Math.floor(pit.x0) - camI, x1 = Math.floor(pit.x1) - camI; if (x1 < -6 || x0 > VWZ + 6) continue;
    ctx.fillStyle = '#08070a'; ctx.fillRect(x0, GY - 6, x1 - x0, VHZ - GY + 6);
    ctx.fillStyle = '#14100f'; for (let y = GY + 2; y < VHZ; y += 5) { ctx.fillRect(x0 + 3 + ((y * 7) % 5), y, 3, 2); ctx.fillRect(x1 - 7 - ((y * 5) % 4), y + 2, 3, 2); }
    ctx.fillStyle = '#3a2c20'; ctx.fillRect(x0 - 2, GY - 6, 3, 6); ctx.fillRect(x1 - 1, GY - 6, 3, 6);
    for (let y = GY; y < VHZ; y += 3) { ctx.fillStyle = (y % 6 < 3) ? '#2a2018' : '#1c1612'; ctx.fillRect(x0 - 2 + ((y * 3) % 3), y, 3, 3); ctx.fillRect(x1 - 1 - ((y * 5) % 3), y, 3, 3); }
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x0 - 3, GY - 7, 5, 1); ctx.fillRect(x1 - 2, GY - 7, 5, 1);
  }
}
function drawPlats() {                                          // structures, ladders, bridges: behind the characters
  drawStructs();
  for (const q of plats) {
    if (q.s === 'none') continue;
    const x = Math.floor(q.x) - camI; if (x < -q.w - 12 || x > VWZ + 12) continue;
    if (q.plank) { spDraw(ctx, 'bridge_plank', x, q.y - 1); continue; }
    const slab = q.s === 'slab', leg = slab ? 'plat_slab_leg' : 'plat_scaf_leg', lw = slab ? 10 : 8, deckH = slab ? 9 : 8;
    spTileV(ctx, leg, x + 2, q.y + deckH, GY);
    spTileV(ctx, leg, x + q.w - 2 - lw, q.y + deckH, GY);
    if (q.w >= 64) spTileV(ctx, leg, x + ((q.w - lw) >> 1), q.y + deckH, GY);
    spTileH(ctx, slab ? 'plat_slab_top' : 'plat_scaf_top', x, q.y - 1, q.w);
  }
  for (const l of ladders) {
    const x = Math.floor(l.x) - camI; if (x < -12 || x > VWZ + 12) continue;
    spTileV(ctx, 'ladder', x - 5, l.y0 - 8, l.from || GY);
  }
  for (const pit of pits) {
    const x0 = Math.floor(pit.x0) - camI, x1 = Math.floor(pit.x1) - camI; if (x1 < -6 || x0 > VWZ + 6) continue;
    spDraw(ctx, 'bridge_post', x0 - 4, GY - 17); spDraw(ctx, 'bridge_post', x1 - 2, GY - 17);
    if (!pit.collapse && !pit.gone) { ctx.fillStyle = '#7a5a34'; ctx.fillRect(x0 + 1, GY - 15, x1 - x0 - 2, 1); ctx.fillStyle = '#3a2a16'; for (let x = x0 + 8; x < x1 - 8; x += 12) ctx.fillRect(x, GY - 14, 1, 6); }
    for (const f of pit.falling) {
      ctx.save(); ctx.translate(Math.floor(f.x) - camI + 6, f.y); ctx.rotate(f.r); spDraw(ctx, 'bridge_plank', -6, -3); ctx.restore();
    }
  }
}
function drawSpProps() {                                        // props that use the set-piece atlas
  for (const q of props) {
    const x = Math.floor(q.x) - camI; if (x < -80 || x > VWZ + 12) continue;
    if (q.type === 'truck') spDraw(ctx, 'truck', x, q.y);
    else if (q.type === 'mine') spDraw(ctx, 'mine_' + (((time * 2.2 + q.x * 0.37) | 0) % 2), x, q.y);
    else if (q.type === 'minesign') spDraw(ctx, 'minesign', x, q.y);
    else if (q.type === 'site') {
      if (q.planted) { spDraw(ctx, 'charge_' + (((time * 3) | 0) % 2), x + 1, q.y - 6); }
      else {
        spDraw(ctx, 'site_empty', x, q.y);
        const a = 0.55 + 0.35 * Math.sin(time * 5 + q.x);
        ctx.globalAlpha = a; ctx.fillStyle = '#ffe070'; const cx = x + 9, cy = Math.floor(q.y - 12 + Math.sin(time * 4) * 2);
        ctx.fillRect(cx - 3, cy, 7, 1); ctx.fillRect(cx - 2, cy + 1, 5, 1); ctx.fillRect(cx - 1, cy + 2, 3, 1); ctx.fillRect(cx, cy + 3, 1, 1); ctx.globalAlpha = 1;
      }
    }
  }
}
function drawWorldOver() {                                      // on top of characters: heli, meters, markers, plant bars
  drawSupport();
  for (const e of enemies) {                                    // stealth awareness meter
    if (e.dead || !e.stealth || e.detect < 0.04) continue;
    const x = Math.floor(e.x) - camI, y = Math.floor(e.y - HEIGHT.stand - 9), k = clamp(e.detect / WORLD.stealth.detect, 0, 1);
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 6, y, 13, 4);
    ctx.fillStyle = k > 0.7 ? '#e05040' : '#e0c050'; ctx.fillRect(x - 5, y + 1, Math.round(11 * k), 2);
    text(ctx, '?', x - 1, y - 8, k > 0.7 ? '#e05040' : '#e0c050', 1);
  }
  for (const e of enemies) if (e.mark && !e.dead) {              // officer marker
    const x = Math.floor(e.x) - camI, y = Math.floor(e.y - HEIGHT.stand - 14 + Math.sin(time * 5) * 2);
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 4, y - 1, 9, 2); ctx.fillRect(x - 3, y + 1, 7, 2); ctx.fillRect(x - 2, y + 3, 5, 2); ctx.fillRect(x - 1, y + 5, 3, 1);
    ctx.fillStyle = '#e05040'; ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x - 2, y + 1, 5, 1); ctx.fillRect(x - 1, y + 2, 3, 1); ctx.fillRect(x, y + 3, 1, 1);
  }
  for (const q of props) if (q.type === 'site' && !q.planted && (q.plant || 0) > 0.02) {   // plant progress
    const x = Math.floor(q.x + q.w / 2) - camI, y = Math.floor(q.y - 16);
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 11, y, 23, 5); ctx.fillStyle = '#e0c050'; ctx.fillRect(x - 10, y + 1, Math.round(21 * clamp(q.plant, 0, 1)), 3);
  }
  const h = heli;
  if (h) {
    const x = Math.floor(h.x) - camI, y = Math.floor(h.y), fr = Math.floor(h.fr) % 4;
    shadow(x, GY, 44, 0.55);
    ctx.save();
    if (h.st === 'dying') { ctx.translate(x, y); ctx.rotate((h.spin || 0) * h.dir * 0.4); spDraw(ctx, 'heli_' + fr, -86, -36, h.dir > 0); }
    else spDraw(ctx, 'heli_' + fr, x - 86, y - 36, h.dir > 0);
    ctx.restore();
    if (h.flash > 0) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff'; ctx.fillRect(x - 30, y - 8, 60, 14); ctx.globalAlpha = 1; }
    if (h.st === 'warn' && Math.floor(time * 6) % 2 === 0) {      // sweep warning
      const sx = h.dir < 0 ? VWZ - 14 : 6; text(ctx, '!', sx, GY - 70, '#e05040', 3);
    }
  }
}
function drawWorldHUD() {                                       // in the HUD layer
  const o = curObj(), c = hctx;
  drawVehicleHUD(); drawSupportHUD(); drawWarHUD();
  if (o && o.type === 'demo' && o.fuseT !== null) {
    const t = Math.max(0, o.fuseT), s = t.toFixed(1), w = textW(s, 3);
    c.fillStyle = 'rgba(10,6,6,.7)'; c.fillRect(VW / 2 - w / 2 - 8, 34, w + 16, 26);
    text(c, s, VW / 2 - w / 2, 39, Math.floor(time * (t < 6 ? 8 : 3)) % 2 ? '#ffb090' : '#e05040', 3);
    text(c, 'DETONATION', VW / 2 - textW('DETONATION') / 2, 26, '#e05040');
  }
  if (o && o.type === 'hunt') {                                 // pointer to the officer when he is off screen
    const e = enemies.find(q => q.mark && !q.dead); if (e) {
      const dx = e.x - (camX + VW / 2);
      if (e.x < camX + 10 || e.x > camX + VW - 10) {
        const right = dx > 0, ax = right ? VW - 22 : 8, ay = 150;
        c.fillStyle = '#e05040'; for (let i = 0; i < 5; i++) c.fillRect(right ? ax + 8 - i : ax + i, ay - 4 + i, 1, 9 - i * 2);
        text(c, Math.round(Math.abs(e.x - player.x) / 10) + 'M', right ? ax - 6 : ax + 6, ay + 8, '#e05040');
      }
    }
  }
}

// ------------------------------------------------ structures: buildings + armoured train ----
//  {t:'bld', x}   two storeys, ladders inside, a floor and a roof to fight from
//  {t:'train', x, cars:[...]}   loco / railcar / flatcar: solid walls of steel with roofs to climb onto
let structs = [];
const STRUCT = {
  bld: { floorE: 74, roofE: 146 },
  car: { loco: { roof: [[8, 118, 64], [118, 182, 74]], lad: 6 }, railcar: { roof: [[4, 163, 64]], lad: 6 }, flatcar: { roof: [[4, 163, 22]], lad: -1 } },
  rail: 3,
};
function structLoad() {
  structs = [];
  for (const s of (LEVEL.structs || [])) {
    if (s.t === 'bld') {
      const it = spItem('building'), W = it.w, B = STRUCT.bld, x = s.x;
      structs.push({ spr: 'building', x, y: GY - (it.by + 1) });
      const floor = { x: x + 9, w: W - 18, y: GY - B.floorE, e: B.floorE, s: 'none' }, roof = { x: x + 1, w: W - 2, y: GY - B.roofE, e: B.roofE, s: 'none' };
      plats.push(floor, roof);
      ladders.push({ x: x + 22, y0: floor.y, plat: floor, landX: x + 32 });
      ladders.push({ x: x + W - 22, y0: roof.y, plat: roof, landX: x + W - 32, from: floor.y });
    } else if (s.t === 'train') {
      let x = s.x; const cars = s.cars || ['loco', 'railcar', 'flatcar'];
      structs.push({ rail: true, x: x - 20, w: 0 });
      for (const k of cars) {
        const it = spItem(k), C = STRUCT.car[k], y = GY - (it.by + 1) - STRUCT.rail;
        structs.push({ spr: k, x, y });
        for (const [a, b, e] of C.roof) {
          const pl = { x: x + a, w: b - a, y: GY - e, e, s: 'none' }; plats.push(pl);
          boxes.push({ x: x + a + 1, y: GY - e + 2, w: b - a - 2, h: e - 2, train: true });
          if (C.lad >= 0 && a === C.roof[0][0]) ladders.push({ x: x + C.lad - 9, y0: pl.y, plat: pl, landX: x + a + 10 });
        }
        x += it.w + 6;
      }
      structs[structs.findIndex(q => q.rail && q.w === 0)].w = x - s.x + 40;
    }
  }
}
function drawStructs() {
  for (const s of structs) {
    if (s.rail) { const x0 = Math.floor(s.x) - camI; if (x0 > VWZ || x0 + s.w < 0) continue; spTileH(ctx, 'rail', x0, GY - 5, s.w); continue; }
    const it = spItem(s.spr), x = Math.floor(s.x) - camI; if (x > VWZ + 10 || x + it.w < -10) continue;
    spDraw(ctx, s.spr, x, s.y);
  }
}

// ------------------------------------------------------------------ hills ----
//  {x, w, h, s}: an earth mound with sloped sides. Everything that walks follows it, bullets bury in it
let hills = [];
function hillH(x) {
  let h = 0;
  for (const q of hills) {
    if (x <= q.x || x >= q.x + q.w) continue;
    const t = Math.min(1, (x - q.x) / q.s, (q.x + q.w - x) / q.s), y = q.h * t * t * (3 - 2 * t);
    if (y > h) h = y;
  }
  return h;
}
function groundAt(x) { return GY - hillH(x); }
function hillSlope(x, d) { return Math.atan2(groundAt(x + d) - groundAt(x - d), 2 * d); }
function hillsLoad() {
  hills = (LEVEL.hills || []).map(q => Object.assign({ s: Math.max(60, q.h * 2.6) }, q));
  for (const q of hills) q.img = renderHill(q);
}
function renderHill(q) {                                                       // pre-rendered pixel mound: grass lip, strata, stones, crater pocks
  const c = document.createElement('canvas'); c.width = q.w; c.height = q.h + 8;
  const g = c.getContext('2d'), base = q.h + 6, hsh = (a, b) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 97;
  const dirt = ['#2b2019', '#33271d', '#3c2e22', '#47372a'], grass = ['#2f3a1c', '#46532a', '#5d6b34', '#76844a'];
  for (let x = 0; x < q.w; x++) {
    const top = Math.round(base - hillH(q.x + x + 0.5)), sl = groundAt(q.x + x + 2) - groundAt(q.x + x - 2);
    if (top >= base) continue;
    for (let y = top; y < base + 2; y++) {
      const d = y - top, n = hsh(x, y);
      let k = d < 6 ? 3 : d < 14 ? 2 : d < 26 ? 1 : 0;
      if (n < 9) k = Math.max(0, k - 1); else if (n > 91) k = Math.min(3, k + 1);
      if (((y + (x >> 3)) % 9) === 0 && n < 50) k = Math.max(0, k - 1);              // strata lines
      if (sl > 0.6) k = Math.max(0, k - 1);                                          // falling slope faces away from the light
      g.fillStyle = dirt[k]; g.fillRect(x, y, 1, 1);
    }
    // grass lip, tufts sticking up
    const lit = sl < -0.5 ? 3 : sl > 0.5 ? 1 : 2;
    g.fillStyle = grass[lit]; g.fillRect(x, top, 1, 2);
    g.fillStyle = grass[0]; g.fillRect(x, top + 2, 1, 1);
    if (hsh(x, 7) < 22) { g.fillStyle = grass[Math.min(3, lit + 1)]; g.fillRect(x, top - 1 - (hsh(x, 3) % 3), 1, 1 + (hsh(x, 3) % 3)); }
  }
  for (let i = 0; i < q.w / 14; i++) {                                         // stones and pocks
    const x = 6 + hsh(i, 1) % Math.max(1, q.w - 12), top = base - hillH(q.x + x), y = Math.round(top + 6 + hsh(i, 2) % Math.max(1, base - top - 6));
    if (y >= base) continue;
    if (i % 3) { g.fillStyle = '#5a5248'; g.fillRect(x, y, 3, 2); g.fillStyle = '#7a7064'; g.fillRect(x, y, 2, 1); g.fillStyle = '#1e1712'; g.fillRect(x, y + 2, 3, 1); }
    else { g.fillStyle = '#1e1712'; g.fillRect(x, y, 4, 2); g.fillStyle = '#2b2019'; g.fillRect(x + 1, y + 2, 3, 1); }
  }
  return c;
}
function drawHills() {
  for (const q of hills) { const x = Math.floor(q.x) - camI; if (x > VWZ || x + q.w < 0) continue; ctx.drawImage(q.img, x, GY - q.h - 6); }
}

// ------------------------------------------------------------- the far road ----
//  {x0, x1}: a raised road behind the fighting line. F hops you up onto it: no cover there, but your
//  bullets reach the armour on that road, and the props down front no longer stop them
const LANE_DY = 18;
let lanes = [];
function lanesLoad() { lanes = (LEVEL.lanes || []).map(z => Object.assign({}, z)); for (const z of lanes) z.img = renderLane(z); }
function laneAt(x) { for (const z of lanes) if (x > z.x0 + 14 && x < z.x1 - 14) return z; return null; }
function laneToggle() {
  const p = player;
  if (p.lane) { p.lane = 0; p.laneHop = false; p.vy = -70; p.ground = false; SFX.step(1.2); return true; }
  const z = laneAt(p.x); if (!z || p.climb) return false;
  p.lane = 1; p.laneZone = z; p.laneHop = true; p.vy = -200; p.ground = false; SFX.step(1.5); dust(p.x, p.y); hint('laneStep');
  return true;
}
function laneUpdate(dt) {
  const p = player; if (!p.lane) return;
  const z = p.laneZone; p.x = clamp(p.x, z.x0 + 12, z.x1 - 12);
  if (p.ground) p.laneHop = false;
  for (const v of vehicles) if (v.lane && !v.dead) {                            // the far-road armour is solid to you up there
    const hw = VEH[v.k].hw + 4; if (Math.abs(p.x - v.x) < hw) p.x = v.x + Math.sign(p.x - v.x || 1) * hw;
  }
}
function renderLane(z) {                                                          // embanked road: kerb, cracked asphalt, rubble retaining wall
  const w = Math.round(z.x1 - z.x0), h = LANE_DY + 2, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), hsh = (a, b) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 97;
  for (let x = 0; x < w; x++) {
    const edge = Math.min(x, w - 1 - x), ramp = edge < 16 ? Math.round((16 - edge) * 0.9) : 0;   // rubble slopes at both ends
    for (let y = ramp; y < h; y++) {
      const n = hsh(x, y); let col;
      if (y === ramp) col = edge < 16 ? '#5a5048' : '#7a7468';
      else if (y === ramp + 1 && edge >= 16) col = '#4e4a44';
      else if (y < 7 && edge >= 16) col = n < 6 ? '#1a1a1e' : (x + y * 3) % 23 === 0 ? '#2e2e34' : n < 50 ? '#28282d' : '#242428';
      else { const bx = ((x + (((y - 7) / 4) | 0) * 5) % 10); col = (y % 4 === 0 || bx === 0) ? '#1e1814' : n < 30 ? '#4a3e34' : n < 70 ? '#3e342c' : '#5a4c40'; }
      g.fillStyle = col; g.fillRect(x, y, 1, 1);
    }
    if (edge >= 16 && x % 26 < 12 && hsh(x, 1) % 5) { g.fillStyle = '#6a6250'; g.fillRect(x, 4, 1, 1); }   // faded centre line
  }
  for (let i = 0; i < w / 40; i++) { const x = 18 + hsh(i, 5) % Math.max(1, w - 36); g.fillStyle = '#121214'; g.fillRect(x, 2 + hsh(i, 6) % 3, 4 + hsh(i, 7) % 6, 1); }   // cracks
  return c;
}
function drawLanes() {
  for (const z of lanes) { const x = Math.floor(z.x0) - camI; if (x > VWZ || x + z.img.width < 0) continue; ctx.drawImage(z.img, x, GY - LANE_DY); }
}
