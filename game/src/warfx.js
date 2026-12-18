// =============================================================================
//  FRONTLINE - the feel of a war going on around you.
//   distant artillery flashes and smoke on the horizon, tracer fire arcing over the city,
//   illumination flares, far-off soldiers fighting, jets passing, incoming shells with a whistle,
//   ash and embers drifting down, distant gunfire, and radio chatter.
//  Concatenated after support.js (shared scope).
// =============================================================================
const WAR = {
  horizon: 172,                     // screen y of the far battle line
  flashEvery: [0.4, 1.6], tracerEvery: [0.6, 2.4], flareEvery: [9, 18], jetEvery: [20, 40], squadEvery: [4, 9],
  incoming: { every: [22, 36], whistle: 1.25, minDist: 80, radius: 50, dmg: 34 },
  ash: 26,
  radio: { every: [16, 30], show: 5 },
};
const RADIO = [
  'HQ: ALL UNITS, ARMOUR MOVING ON THE EAST ROAD', 'BRAVO 2: TAKING FIRE FROM THE TOWER, NEED SUPPORT', 'HQ: ARTILLERY ADJUSTING, KEEP YOUR HEADS DOWN',
  'CHARLIE 1: MEDIC! MAN DOWN ON THE LEFT FLANK', 'HAWK 3: GUNS HOT, MAKING A PASS NORTH', 'HQ: PUSH FORWARD, DO NOT STOP IN THE OPEN',
  'BRAVO 4: CONTACT FRONT, SQUAD STRENGTH', 'ECHO 6: BRIDGE IS OUT, REROUTING', 'HQ: REINFORCEMENTS EN ROUTE, HOLD THE LINE',
  'DELTA 2: SMOKE OUT, MOVING TO THE TREELINE', 'HAWK 1: ENEMY ARMOUR BURNING ON GRID SEVEN', 'HQ: COUNTERBATTERY FIRE IN TWO MINUTES',
];
let war = null;
function warLoad() {
  war = { flashT: 0.5, tracerT: 1, flareT: rand(3, 8), jetT: rand(8, 16), squadT: 2, incT: rand(12, 20), radioT: rand(4, 8),
    flashes: [], tracers: [], flares: [], smoke: [], jets: [], squads: [], ash: [], inc: null, radio: null };
  for (let i = 0; i < WAR.ash; i++) war.ash.push({ x: Math.random() * VWZ, y: Math.random() * VHZ, vx: rand(-6, 4), vy: rand(6, 16), ember: Math.random() < 0.25, ph: Math.random() * 6 });
  for (let i = 0; i < 4; i++) war.smoke.push({ x: rand(0, VWZ), y: WAR.horizon + rand(-6, 10), r: rand(10, 24), life: rand(6, 14), t: rand(0, 6), px: rand(0.15, 0.35) });
}
const warQuiet = () => { const o = typeof curObj === 'function' ? curObj() : null; return o && o.type === 'stealth' && !o.alarm; };

function warUpdate(dt) {
  if (!war) warLoad();
  const W = war, quiet = warQuiet();
  // horizon artillery
  if ((W.flashT -= dt * (DIR ? DIR.bg : 1)) <= 0) {
    W.flashT = rand(WAR.flashEvery[0], WAR.flashEvery[1]) * (quiet ? 2 : 1);
    const x = rand(-20, VWZ + 20), big = Math.random() < 0.3;
    W.flashes.push({ x, y: WAR.horizon + rand(-4, 8), t: 0, life: big ? 0.5 : 0.25, r: big ? rand(26, 40) : rand(12, 20) });
    if (big) W.smoke.push({ x, y: WAR.horizon + rand(-2, 6), r: rand(6, 10), life: rand(8, 14), t: 0, px: rand(0.15, 0.35) });
    const d = rand(500, 1100); setTimeout(() => { if (!muted && state === 'play') SFX.boom(d); }, d * 2.2);
  }
  // tracer arcs over the city
  if ((W.tracerT -= dt * (DIR ? DIR.bg : 1)) <= 0) {
    W.tracerT = rand(WAR.tracerEvery[0], WAR.tracerEvery[1]) * (quiet ? 2 : 1);
    const n = 3 + (Math.random() * 6 | 0), x0 = rand(-40, VWZ + 40), dir = Math.random() < 0.5 ? -1 : 1, red = Math.random() < 0.5;
    for (let i = 0; i < n; i++) W.tracers.push({ x: x0 + i * dir * 3, y: WAR.horizon - rand(0, 6), vx: dir * rand(70, 110), vy: -rand(55, 85), t: -i * 0.07, life: rand(1.4, 2.2), col: red ? '#ff6a40' : '#9aff80' });
    if (Math.random() < 0.5) setTimeout(() => { if (state === 'play') for (let i = 0; i < 4; i++) setTimeout(() => SFX.shot(700, 0.05), i * 70); }, 400);
  }
  // illumination flares
  if ((W.flareT -= dt * (DIR ? DIR.bg : 1)) <= 0) { W.flareT = rand(WAR.flareEvery[0], WAR.flareEvery[1]); W.flares.push({ x: rand(40, VWZ - 40), y: 20, vy: 6, t: 0, life: rand(10, 14) }); }
  // jets far overhead
  if ((W.jetT -= dt * (DIR ? DIR.bg : 1)) <= 0) { W.jetT = rand(WAR.jetEvery[0], WAR.jetEvery[1]); const dir = Math.random() < 0.5 ? 1 : -1; W.jets.push({ x: dir > 0 ? -40 : VWZ + 40, y: rand(30, 70), dir, sp: rand(160, 220) }); setTimeout(() => sNoise({ type: 'lowpass', freq: 400, gain: 0.12, decay: 1.2, dur: 2.2 }), 300); }
  // far-off infantry skirmishes
  if ((W.squadT -= dt * (DIR ? DIR.bg : 1)) <= 0) {
    W.squadT = rand(WAR.squadEvery[0], WAR.squadEvery[1]) * (quiet ? 3 : 1);
    const dir = Math.random() < 0.5 ? 1 : -1, n = 2 + (Math.random() * 4 | 0), x = dir > 0 ? rand(-30, VWZ * 0.4) : rand(VWZ * 0.6, VWZ + 30);
    for (let i = 0; i < n; i++) W.squads.push({ x: x - dir * i * 7, y: WAR.horizon + 14 + rand(-1, 2), dir, sp: rand(14, 22), t: 0, life: rand(5, 9), fire: rand(0, 1.5), ph: Math.random() * 6 });
  }
  for (const f of W.flashes) f.t += dt;
  W.flashes = W.flashes.filter(f => f.t < f.life);
  for (const s of W.tracers) { s.t += dt; if (s.t > 0) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 30 * dt; } }
  W.tracers = W.tracers.filter(s => s.t < s.life);
  for (const f of W.flares) { f.t += dt; f.y += f.vy * dt; f.x += Math.sin(f.t * 0.8) * 4 * dt; }
  W.flares = W.flares.filter(f => f.t < f.life);
  for (const s of W.smoke) { s.t += dt; s.r += dt * 2.2; s.y -= dt * 2.5; }
  W.smoke = W.smoke.filter(s => s.t < s.life);
  for (const j of W.jets) j.x += j.dir * j.sp * dt;
  W.jets = W.jets.filter(j => j.x > -80 && j.x < VWZ + 80);
  for (const q of W.squads) { q.t += dt; q.x += q.dir * q.sp * dt; q.ph += dt * 10; q.fire -= dt; if (q.fire <= 0) { q.fire = rand(0.5, 2); q.flash = 0.06; } q.flash = (q.flash || 0) - dt; }
  W.squads = W.squads.filter(q => q.t < q.life);
  for (const a of W.ash) { a.x += (a.vx + Math.sin(time + a.ph) * 3) * dt; a.y += a.vy * dt; if (a.y > VHZ) { a.y = -2; a.x = Math.random() * VWZ; } if (a.x < -2) a.x = VWZ; if (a.x > VWZ + 2) a.x = 0; }
  // incoming artillery round with a whistle and a ground marker
  if (!quiet && !player.dead && !(boss.active && !boss.dead)) {
    if (!W.inc && artilleryAllowed() && (W.incT -= dt) <= 0) {
      W.incT = rand(WAR.incoming.every[0], WAR.incoming.every[1]);
      let x = 0, tries = 0;
      do { x = camX + rand(40, VWZ - 40); tries++; } while (Math.abs(x - player.x) < WAR.incoming.minDist && tries < 10);
      W.inc = { x, t: 0 }; whistle();
    }
    if (W.inc && (W.inc.t += dt) >= WAR.incoming.whistle) { explode(W.inc.x, GY - 4, WAR.incoming.radius, WAR.incoming.dmg, 'world'); decals.push({ x: W.inc.x, y: GY }); W.inc = null; }
  }
  // radio chatter
  if ((W.radioT -= dt) <= 0 && !directorCalm()) W.radioT = 2;                  // chatter waits for a lull and a clear screen
  if (W.radioT <= 0 && (bannerMsg || hintCur)) W.radioT = 1.5;
  if (W.radioT <= 0) { W.radioT = rand(WAR.radio.every[0], WAR.radio.every[1]); W.radio = { txt: RADIO[(Math.random() * RADIO.length) | 0], t: 0 }; SFX.click(); setTimeout(() => sNoise({ type: 'bandpass', freq: 1800, gain: 0.05, decay: 0.25, dur: 0.35 }), 60); }
  if (W.radio && (W.radio.t += dt) > WAR.radio.show) W.radio = null;
}
function whistle() {
  if (muted || !AC) return;
  try {
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime, d = WAR.incoming.whistle;
    o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(380, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(MASTER); o.start(t); o.stop(t + d + 0.05);
  } catch (e) {}
}

// ------------------------------------------------------------------- drawing ----
function drawWarBack() {                                    // after the far layers, before the ground
  if (!war) return;
  const W = war, c = ctx;
  for (const s of W.smoke) {                                // drifting columns on the horizon
    const a = Math.min(1, s.t / 1.5) * (1 - s.t / s.life) * 0.5, x = ((s.x - camX * s.px) % (VWZ + 80) + VWZ + 80) % (VWZ + 80) - 40;
    c.fillStyle = `rgba(30,26,28,${a.toFixed(3)})`; dot(c, x, s.y, s.r);
    c.fillStyle = `rgba(52,44,44,${(a * 0.6).toFixed(3)})`; dot(c, x - s.r * 0.3, s.y - s.r * 0.4, s.r * 0.6);
  }
  c.globalCompositeOperation = 'lighter';
  for (const f of W.flashes) {                              // artillery flashes behind the ruins
    const k = 1 - f.t / f.life, g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
    g.addColorStop(0, `rgba(255,190,110,${(0.55 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = g; c.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
  }
  for (const fl of W.flares) {                              // parachute flares light the sky
    const k = Math.min(1, fl.t) * (1 - fl.t / fl.life), g = c.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, 70);
    g.addColorStop(0, `rgba(255,240,200,${(0.22 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = g; c.fillRect(fl.x - 70, fl.y - 70, 140, 140);
  }
  c.globalCompositeOperation = 'source-over';
  for (const fl of W.flares) { c.fillStyle = '#fff6d0'; c.fillRect(Math.round(fl.x), Math.round(fl.y), 1, 1); c.fillStyle = 'rgba(200,190,170,.35)'; c.fillRect(Math.round(fl.x), Math.round(fl.y) - 4, 1, 3); }
  for (const s of W.tracers) if (s.t > 0) { c.fillStyle = s.col; c.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); c.globalAlpha = 0.45; c.fillRect(Math.round(s.x - s.vx * 0.02), Math.round(s.y - s.vy * 0.02), 1, 1); c.globalAlpha = 1; }
  for (const j of W.jets) { c.fillStyle = '#16161a'; const x = Math.round(j.x), y = Math.round(j.y); c.fillRect(x - 5, y, 11, 1); c.fillRect(x - j.dir * 2, y - 1, 3, 1); c.fillRect(x - j.dir * 4, y - 2, 2, 1); c.fillStyle = 'rgba(200,190,180,.18)'; c.fillRect(Math.min(x, x - j.dir * 60), y, 60, 1); }
  for (const q of W.squads) {                               // tiny distant soldiers advancing under fire
    const x = Math.round(q.x), y = Math.round(q.y), leg = Math.floor(q.ph) % 2, k = Math.min(1, q.t) * Math.min(1, (q.life - q.t));
    c.globalAlpha = 0.8 * k; c.fillStyle = '#121014';
    c.fillRect(x, y - 6, 2, 4); c.fillRect(x, y - 7, 2, 1); c.fillRect(x + q.dir, y - 5, 2, 1); c.fillRect(x - leg, y - 2, 1, 2); c.fillRect(x + 1 + leg, y - 2, 1, 2);
    if (q.flash > 0) { c.fillStyle = '#ffd080'; c.fillRect(x + q.dir * 3, y - 5, 1, 1); }
    c.globalAlpha = 1;
  }
}
function dot(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(1, r), 0, Math.PI * 2); c.fill(); }
function drawWarFront() {                                   // over the world: ash, embers, the incoming marker
  if (!war) return;
  const W = war, c = ctx;
  for (const a of W.ash) {
    if (a.ember) { const f = 0.5 + 0.5 * Math.sin(time * 6 + a.ph); c.fillStyle = `rgba(255,${(120 + 60 * f) | 0},60,${(0.5 + 0.4 * f).toFixed(2)})`; }
    else c.fillStyle = 'rgba(150,140,135,.45)';
    c.fillRect(Math.round(a.x), Math.round(a.y), 1, 1);
  }
  if (W.inc) {
    const x = Math.floor(W.inc.x) - camI, k = W.inc.t / WAR.incoming.whistle;
    c.fillStyle = Math.floor(time * 12) % 2 ? 'rgba(224,80,60,.8)' : 'rgba(224,80,60,.35)';
    const w = Math.round(6 + 26 * (1 - k)); c.fillRect(x - w, GY - 1, w * 2, 1);
    c.fillStyle = 'rgba(255,230,200,.85)'; c.fillRect(x, Math.round(GY - 140 * (1 - k)) - 4, 1, 4);   // the falling round
  }
}
function drawWarHUD() {
  if (!war || !war.radio) return;
  const r = war.radio, c = hctx, n = Math.min(r.txt.length, Math.floor(r.t * 40)), s = r.txt.slice(0, n), a = Math.min(1, (WAR.radio.show - r.t) * 2);
  c.globalAlpha = a; const x = TOUCH ? 30 : 10, y = 58;
  c.fillStyle = 'rgba(10,12,8,.55)'; c.fillRect(x - 3, y - 3, textW(r.txt) + 22, 11);
  c.fillStyle = Math.floor(time * 4) % 2 ? '#9ac890' : '#5a7a50'; c.fillRect(x, y, 3, 5);
  text(c, s, x + 8, y, '#b8d0a8'); c.globalAlpha = 1;
}
