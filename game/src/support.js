// =============================================================================
//  FRONTLINE - support: airstrikes, supply drops, and a squad mate.
//  Concatenated after vehicles.js (shared scope).
// =============================================================================
let strikes = 1, strikeRun = null, bombs = [], drops = [], mate = null, mateRespawn = 0, nextStrikeAt = 14;

const SUPPORT = {
  strike: { max: 3, killsPer: 14, bombs: 8, span: 250, lead: 70, speed: 560, alt: 150, warn: 1.1, radius: 56, dmg: 78, gap: 0.045 },
  drop: { fall: 38, health: 60, strikes: 1, pickup: 16 },
  mate: { hp: 14, follow: 46, speed: 82, run: 130, range: 235, cd: [0.45, 0.9], burst: 3, gap: 0.12, dmg: 4.5, respawn: 20 },
};

function supportLoad() { strikes = 1; strikeRun = null; bombs = []; drops = []; mate = null; mateRespawn = 0; nextStrikeAt = SUPPORT.strike.killsPer; }

// ------------------------------------------------------------------ airstrike ----
function callStrike() {
  const S = SUPPORT.strike, p = player;
  if (strikes <= 0 || strikeRun || p.dead || state !== 'play') return false;
  strikes--; const dir = p.face || 1, x0 = p.x + dir * S.lead;
  strikeRun = { dir, x0, x1: x0 + dir * S.span, t: -S.warn, jx: 0, dropped: 0, nextB: 0 };
  banner('AIRSTRIKE INBOUND', 1.8, '#e0b05a'); SFX.warn(); hint('strike');
  return true;
}
function updateStrike(dt) {
  const R = strikeRun, S = SUPPORT.strike; if (!R) return;
  R.t += dt;
  if (R.t < 0) return;
  const startX = R.x0 - R.dir * 340, endX = R.x1 + R.dir * 340, T = Math.abs(endX - startX) / S.speed;
  R.jx = startX + R.dir * S.speed * R.t;
  if (R.t === dt || R.t - dt < 0) sNoise({ type: 'highpass', freq: 900, gain: 0.25, decay: 0.7, dur: 1.4 });
  const bombX = R.x0 + R.dir * (R.dropped * S.span / (S.bombs - 1));
  if (R.dropped < S.bombs && (R.dir > 0 ? R.jx >= bombX : R.jx <= bombX)) {
    bombs.push({ x: R.jx, y: GY - S.alt + 8, vy: 40, vx: R.dir * 40 }); R.dropped++; SFX.click();
  }
  if (R.t > T) strikeRun = null;
}
function updateBombs(dt) {
  const S = SUPPORT.strike;
  for (const b of bombs) {
    b.vy += 520 * dt; b.y += b.vy * dt; b.x += b.vx * dt;
    if (b.y >= groundAt(b.x) - 3) { b.dead = true; explode(b.x, GY - 4, S.radius, S.dmg, 'player'); shake = Math.max(shake, 3); }
    else if (Math.random() < 0.5) parts.push({ kind: 'px', x: b.x, y: b.y - 6, vx: 0, vy: -10, g: 0, life: 0.3, col: '#9a9488' });
  }
  bombs = bombs.filter(b => !b.dead);
}
// ------------------------------------------------------------------- supply drops ----
function spawnDrop(x) {
  drops.push({ x, y: camX < 0 ? -40 : -30, land: false, sway: Math.random() * 6 });
  banner('SUPPLY DROP', 1.6, '#b8d070'); SFX.pickup && SFX.pickup(); hint('drop');
}
function updateDrops(dt) {
  const D = SUPPORT.drop, p = player;
  for (const d of drops) {
    if (!d.land) { d.y += D.fall * dt; d.x += Math.sin(time * 1.5 + d.sway) * 6 * dt; if (d.y >= GY - 14) { d.land = true; d.y = GY - 14; dust(d.x, GY, false); SFX.crate(); } }
    else if (!p.dead && !p.veh && Math.abs(p.x - d.x) < D.pickup && Math.abs(p.y - GY) < 8) {
      d.got = true; p.hp = Math.min(p.hpMax || 100, p.hp + D.health); p.mag = p.gun.mag || p.mag; p.reserve = Math.max(p.reserve, (p.gun.reserve || 120));
      p.nades = Math.min(5, p.nades + 2); strikes = Math.min(SUPPORT.strike.max, strikes + D.strikes);
      parts.push({ kind: 'label', x: p.x, y: p.y - 62, txt: 'SUPPLIES  +STRIKE', life: 1.5 }); SFX.pickup && SFX.pickup();
    }
  }
  drops = drops.filter(d => !d.got);
}
// ------------------------------------------------------------------------ squad ----
let mateJoined = false;
function spawnMate() {
  const e = newEnemy(camX - 24, 'stand', 0, 'rifle'); e.gun = player.gun; e.alert = false; e.hp = e.hpMax = SUPPORT.mate.hp; e.face = 1; e.mate = true; e.vx = 0; e.cdMate = 0.8; e.burstN = 0; e.burstT = 0;
  if (!mateJoined) { mateJoined = true; banner('SQUADMATE JOINED', 1.8, '#b8d070'); } else parts.push({ kind: 'label', x: e.x + 30, y: GY - 60, txt: 'SQUADMATE BACK', life: 1.4 });
  mate = e;
}
function updateMate(dt) {
  const M = SUPPORT.mate, p = player;
  if (!mate) { if (mateRespawn > 0 && (mateRespawn -= dt) <= 0) spawnMate(); return; }
  const e = mate; e.shotT = e.shotT === undefined ? -9 : e.shotT;
  if (e.dead) { e.deathT += dt; if (e.deathT > 3) { mate = null; mateRespawn = M.respawn; } return; }
  if (p.dead) { e.vx = 0; return; }
  e.flash -= dt; e.hurtT -= dt; e.cdMate -= dt;
  // pick a target
  let tgt = null, td = M.range;
  for (const q of enemies) if (!q.dead && q.x > camX - 10 && q.x < camX + VW + 10) { const d = Math.abs(q.x - e.x); if (d < td) { td = d; tgt = q; } }
  const bossT = boss.active && !boss.dead && Math.abs(boss.x - e.x) < M.range ? boss : null;
  let want = e.x;
  if (tgt || bossT) {
    const t = tgt || bossT; e.face = sign(t.x - e.x) || e.face; want = e.x;
    if (Math.abs(t.x - e.x) > 170) want = e.x + e.face * 20;                // close in a little
    if (e.cdMate <= 0 && e.burstN <= 0) { e.burstN = M.burst; e.cdMate = rand(M.cd[0], M.cd[1]); }
    if (e.burstN > 0 && (e.burstT -= dt) <= 0) {
      e.burstT = M.gap; e.burstN--; e.shotT = time;
      const mx = e.x + e.face * 14, my = e.y - 30, a = Math.atan2((t.y - (t === boss ? 36 : 26)) - my, Math.max(20, Math.abs(t.x - mx))) + rand(-0.05, 0.05);
      bullets.push({ x: mx, y: my, vx: e.face * Math.cos(a) * 520, vy: Math.sin(a) * 520, owner: 'p', dmg: M.dmg, life: 0.8, trail: 6, mate: true });
      flashAt(mx, my, e.face, false); if (Math.random() < 0.4) SFX.shot(Math.abs(e.x - p.x) * 0.6, 0.05);
    }
  } else {
    want = p.x - p.face * M.follow; e.face = sign(p.x - e.x) || e.face;
  }
  const dx = want - e.x, ad = Math.abs(dx), far = Math.abs(p.x - e.x) > 140;
  e.vx = ad > 4 && !(tgt && e.burstN > 0) ? sign(dx) * (far ? M.run : M.speed) : 0;
  if (e.vx) e.face = tgt ? e.face : sign(e.vx);
  e.x += e.vx * dt; e.phase += (e.vx ? Math.abs(e.vx) * dt / 22 : 0) * (sign(e.vx) === e.face ? 1 : -1);
  if (!pitAt(e.x)) e.y = groundAt(e.x); else { e.y += 160 * dt; if (e.y > GY + 26) { mate = null; mateRespawn = 6; } }
  if (Math.abs(e.x - p.x) > 360) e.x = p.x - p.face * 90;                        // never get left behind
  // enemy fire
  for (const bl of bullets) if (bl.owner === 'e' && bl.life > 0 && inBox(bl.x, bl.y, enemyBox(e))) {
    bl.life = 0; e.hp -= bl.dmg * 0.8; e.flash = 0.06; blood(bl.x, bl.y, sign(bl.vx));
    if (e.hp <= 0) { e.dead = true; e.deathT = 0; e.deathAnim = 'death'; e.vx = 0; parts.push({ kind: 'label', x: e.x, y: e.y - 56, txt: 'SQUADMATE DOWN', life: 1.4 }); SFX.hurt && SFX.hurt(); }
  }
}
function mateFrame(e) {                                                       // same uniform and rig as the player
  const m = META.player, F = (n, i) => { const a = anim(m, n); return a.from + clamp(i, 0, a.n - 1); };
  if (e.dead) return F('death', Math.floor(e.deathT * 1000 / anim(m, 'death').ms));
  const since = time - (e.shotT || -9);
  if (since < 0.105) return F('fire', Math.floor(since / 0.035));
  if (Math.abs(e.vx) > 3) { const a = anim(m, Math.abs(e.vx) > 100 ? 'run' : 'walk'); return a.from + (((Math.floor(e.phase * a.n) % a.n) + a.n) % a.n); }
  const a = anim(m, 'idle'); return a.from + Math.floor((time + (e.idleOff || 0)) * 1000 / a.ms) % a.n;
}
function drawMate() {
  const e = mate; if (!e || player.veh) return;
  const x = Math.floor(e.x) - camI; if (x < -40 || x > VWZ + 40) return;
  shadow(x, e.y, 9);
  const fr = mateFrame(e), fade = e.dead && e.deathT > 2 ? Math.max(0, 1 - (e.deathT - 2)) : 1;
  drawChar(ctx, 'player', fr, x, Math.floor(e.y), e.face, false, fade, e.gun);
  if (e.flash > 0) drawChar(ctx, 'player', fr, x, Math.floor(e.y), e.face, true, 0.75);
  if (!e.dead) { ctx.fillStyle = '#7fd070'; ctx.fillRect(x - 1, Math.floor(e.y - 62), 3, 1); ctx.fillRect(x, Math.floor(e.y - 61), 1, 1); }   // friendly marker
}
// --------------------------------------------------------------------- hooks ----
function supportUpdate(dt) {
  if (actHit('strike')) callStrike();
  if (stats.kills >= nextStrikeAt) { nextStrikeAt += SUPPORT.strike.killsPer; if (strikes < SUPPORT.strike.max) { strikes++; parts.push({ kind: 'label', x: player.x, y: player.y - 66, txt: '+AIRSTRIKE READY', life: 1.6 }); SFX.pickup && SFX.pickup(); } }
  updateStrike(dt); updateBombs(dt); updateDrops(dt); updateMate(dt);
}
function drawSupport() {                                                      // behind HUD, over characters
  const R = strikeRun;
  if (R && R.t < 0) {                                                        // marker: smoke + target span
    const a = Math.floor(R.x0) - camI, b = Math.floor(R.x1) - camI, lo = Math.min(a, b), hi = Math.max(a, b);
    ctx.fillStyle = Math.floor(time * 8) % 2 ? 'rgba(224,80,60,.55)' : 'rgba(224,80,60,.25)'; ctx.fillRect(lo, GY - 2, hi - lo, 2);
    for (let i = 0; i < 4; i++) parts.length < 900 && parts.push({ kind: 'px', x: R.x0 + R.dir * Math.random() * SUPPORT.strike.span, y: GY - 2, vx: rand(-6, 6), vy: rand(-60, -30), g: -8, life: rand(0.8, 1.5), col: '#c8402c' });
  }
  if (R && R.t >= 0) { const x = Math.floor(R.jx) - camI, y = GY - SUPPORT.strike.alt; if (x > -80 && x < VWZ + 80) { shadow(x, GY, 40, 0.5); spDraw(ctx, 'jet', x - 64, y - 18, R.dir < 0); } }
  for (const b of bombs) { const x = Math.floor(b.x) - camI; ctx.save(); ctx.translate(x, Math.floor(b.y)); ctx.rotate(Math.atan2(b.vy, b.vx) - Math.PI / 2 + Math.PI); spDraw(ctx, 'bomb', -3, -7); ctx.restore(); }
  for (const d of drops) {
    const x = Math.floor(d.x) - camI; if (x < -30 || x > VWZ + 30) continue;
    if (!d.land) spDraw(ctx, 'chute', x - 15, Math.floor(d.y) - 24); spDraw(ctx, 'airdrop', x - 9, Math.floor(d.y) - 2 + (d.land ? 0 : 0));
    if (d.land) { ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 5); ctx.fillStyle = '#b8d070'; ctx.fillRect(x - 1, Math.floor(d.y) - 10, 3, 1); ctx.globalAlpha = 1; }
  }
  drawMate();
}
function drawSupportHUD() {
  const c = hctx, S = SUPPORT.strike;
  const x = TOUCH ? 30 : 10, y = VH - 44;
  text(c, 'AIR', x, y, '#c8c0a8');
  for (let i = 0; i < S.max; i++) { c.fillStyle = '#0b0a07'; c.fillRect(x + 22 + i * 9, y - 1, 8, 8); c.fillStyle = i < strikes ? '#e0b05a' : '#2a2620'; c.fillRect(x + 23 + i * 9, y, 6, 6); }
  if (!TOUCH && strikes > 0) text(c, keyName('strike'), x + 52, y, '#8a8478');
  if (mate && !mate.dead) { const k = clamp(mate.hp / mate.hpMax, 0, 1); text(c, 'SQD', x, y - 11, '#9ac890'); c.fillStyle = '#0b0a07'; c.fillRect(x + 22, y - 10, 26, 5); c.fillStyle = '#7fd070'; c.fillRect(x + 23, y - 9, Math.round(24 * k), 3); }
}
