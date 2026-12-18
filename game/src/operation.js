// =============================================================================
//  FRONTLINE - operation and daily modes: seeded mission generator, run state,
//  upgrade choices between stages. Concatenated after systems.js (shared scope).
//  Every tunable lives in OPERATION / PERKS (config.js).
// =============================================================================

// ------------------------------------------------------------------ seeds ----
function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function opName(seed) { const r = makeRng(seed), W = OPERATION.words; return W.adj[(r() * W.adj.length) | 0] + ' ' + W.noun[(r() * W.noun.length) | 0]; }
function dailyKey() { return new Date().toISOString().slice(0, 10); }
function dailySeed() { return Number(dailyKey().replace(/-/g, '')); }
function weightedPick(r, list) {                      // list of [item, weight]
  let t = 0; for (const [, w] of list) t += w;
  let x = r() * t; for (const [it, w] of list) { x -= w; if (x <= 0) return it; }
  return list[list.length - 1][0];
}

// -------------------------------------------------------------- generator ----
function genMission(run) {
  const O = OPERATION, st = run.stage, r = makeRng((run.seed * 31 + st * 7919 + 17) >>> 0);
  const isFinal = st === run.stages - 1;
  const mut = (st >= O.mutatorFrom || run.mode === 'daily') ? O.mutators[(r() * O.mutators.length) | 0] : null;
  const mk = k => (mut && mut[k]) || 0;
  const nSeg = O.segments[Math.min(st, O.segments.length - 1)];
  const entry = Math.round(O.entry[0] + r() * (O.entry[1] - O.entry[0]));
  const bounds = [entry];
  for (let i = 1; i <= nSeg; i++) bounds.push(Math.round(entry + (O.corridorEnd - entry) * i / nSeg + (i < nSeg ? (r() - 0.5) * O.boundJitter : 0)));

  const types = []; let defends = 0;
  for (let i = 0; i < nSeg; i++) {
    let t = weightedPick(r, Object.entries(O.segWeights).filter(([k]) => st >= (O.segFrom[k] || 0)));
    if (types.length && t === types[types.length - 1] && t !== 'clear') t = 'clear';          // no two of the same special type in a row
    if (t === 'defend' && defends) t = 'clear';
    if (t === 'defend') defends++;
    types.push(t);
  }
  const used = {}, txt = k => { const l = O.objText[k]; for (let i = 0; i < 8; i++) { const t = l[(r() * l.length) | 0]; if (!used[t]) { used[t] = 1; return t; } } return l[0]; };
  const objectives = [{ id: 'in', type: 'reach', x: entry, text: txt('reach'), score: O.score.reach }];
  types.forEach((t, i) => {
    const a = bounds[i], b = bounds[i + 1], o = { id: 's' + i, type: t, gate: b, text: txt(t), score: O.score[t] };
    if (t === 'defend') Object.assign(o, { x: (a + b) >> 1, r: O.defend.r, secs: Math.round(O.defend.secs + st * O.defend.perStage),
      waves: { every: O.defend.every, count: [1, st > 1 ? 3 : 2], maxAlive: O.defend.maxAlive, types: O.waveTypes[Math.min(st, O.waveTypes.length - 1)] } });
    else o.zone = [a, b];
    if (t === 'convoy') o.n = 2 + (st >= 3 ? 1 : 0) + (r() < 0.4 ? 1 : 0);
    objectives.push(o);
  });
  objectives.push({ id: 'arena', type: 'reach', x: O.extractX, text: isFinal ? O.objText.arena : O.objText.extract, score: 400, endsStage: !isFinal });
  if (isFinal) {                                                     // the final fight: the commander, a heavy tank or a gunship
    const k = r();
    if (k < 0.34) objectives.push(Object.assign({}, MISSION_CLASSIC.objectives.find(o => o.type === 'boss')));
    else objectives.push({ id: 'boss', type: 'vboss', kind: k < 0.67 ? 'btank' : 'gboss', text: k < 0.67 ? 'DESTROY THE HEAVY TANK' : 'BRING DOWN THE GUNSHIP', score: 2500 });
  }

  // ---- props: targets first, then cover scattered along the whole corridor
  const L = O.layout, props = [], occ = [];
  const fits = (x, w) => !occ.some(([a, b]) => x < b + L.pad && x + w > a - L.pad);
  const put = (t, x, top, o) => { const w = PROP_DEF[t].w; if (!top) { if (!fits(x, w)) return false; occ.push([x, x + w]); } props.push([t, x, top, o]); return true; };
  types.forEach((t, i) => {
    if (t !== 'destroy') return;
    const a = bounds[i], b = bounds[i + 1], n = O.targets.count[0] + ((r() * (O.targets.count[1] - O.targets.count[0] + 1)) | 0);
    for (let j = 0; j < n; j++) {
      const x = Math.round(a + 110 + (b - a - 220) * (j + 0.5) / n + (r() - 0.5) * 60);
      if (put('crate', x, false, { target: true }) && r() < O.targets.barrelBesideChance) put('barrel', x + 34, false, { explosive: true });
    }
  });
  // ---- demolition sites, set pieces (mines, fuel truck, collapsing bridge, gunship) and platforms
  const G = WORLD.gen, plats = [], pits = [], events = [], extraEnemies = [], rnd = (a, b) => a + r() * (b - a), irnd = (a, b) => (rnd(a, b + 1)) | 0;
  const reserve = (a, b) => { if (!fits(a, b - a)) return false; occ.push([a, b]); return true; };
  types.forEach((t, i) => {
    if (t !== 'demo') return;
    const a = bounds[i], b = bounds[i + 1], n = WORLD.demo.sites;
    for (let j = 0; j < n; j++) put('site', Math.round(a + 110 + (b - a - 380) * (j + 0.5) / n), false);
  });
  const platAt = (x, e, w, enemyType, ladder) => {
    if (plats.some(q => x < q.x + q.w + 40 && x + w > q.x - 40)) return false;
    if (pits.some(q => x < q.x1 + 30 && x + w > q.x0 - 30)) return false;
    const lad = e > 38 ? (ladder || (r() < 0.5 ? -1 : 1)) : 0;
    plats.push({ x, w, e, s: r() < 0.5 ? 'scaf' : 'slab', lad });
    if (enemyType) extraEnemies.push([Math.round(x + w / 2 + (r() - 0.5) * (w - 24)), 'stand', 0, enemyType, e]);
    return true;
  };
  types.forEach((t, i) => {
    const a = bounds[i], b = bounds[i + 1];
    if (t === 'defend') return;
    if (t === 'hunt') {                                             // officer on a command platform, a sniper nest beside it
      const ox = Math.round(b - 190 - r() * 120), e = G.platElev[2 + ((r() * 2) | 0)];
      platAt(ox, e, 64, null, -1);
      extraEnemies.push([ox + 32, 'stand', 0, 'armor', e, true]);
      platAt(ox - 190, G.platElev[1], 48, 'sniper');
      platAt(ox + 150, G.platElev[0], 48, 'rifle');
      return;
    }
    // one set piece per segment
    const pw = G.pieceWeights.filter(([k]) => st >= (G.pieceFrom[k] || 0));
    const piece = t === 'stealth' || t === 'demo' ? 'none' : weightedPick(r, pw);
    if (piece === 'mines') {
      const n = irnd(G.mineCount[0], G.mineCount[1]); let x = Math.round(a + 240 + r() * Math.max(10, (b - a) - 560 - n * 30));
      reserve(x - 46, x + n * 30 + 46); props.push(['minesign', x - 38, false]);
      for (let j = 0; j < n; j++) { props.push(['mine', x, false]); x += irnd(G.mineGap[0], G.mineGap[1]); }
      props.push(['minesign', x + 24, false]);
    } else if (piece === 'truck') {
      const x = Math.round(a + 260 + r() * Math.max(10, (b - a) - 560)); if (reserve(x - 14, x + 80)) props.push(['truck', x, false]);
    } else if (piece === 'bridge') {
      const w = WORLD.bridge.width, x0 = Math.round(a + 280 + r() * Math.max(10, (b - a) - 560 - w)); if (reserve(x0 - 36, x0 + w + 36)) pits.push({ x0, x1: x0 + w });
    } else if (piece === 'strafe') {
      events.push({ t: 'strafe', x: Math.round(a + 160 + r() * Math.max(10, (b - a) - 420)) });
    }
    // rooftop / scaffold with a shooter on it
    if (r() < G.platChance) {
      const w = G.platWidths[(r() * G.platWidths.length) | 0], e = G.platElev[(r() * G.platElev.length) | 0];
      platAt(Math.round(a + 160 + r() * Math.max(10, (b - a) - 360)), e, w, r() < G.platEnemyChance ? (t !== 'stealth' && st >= 1 && r() < 0.3 ? 'sniper' : 'rifle') : null);
    }
  });

  // ---- structures, armour, vehicles and support
  const structs = [], vehicles = [], hills = [], lanes = [], V = WORLD.gen.v;
  types.forEach((t, i) => {
    const a = bounds[i], b = bounds[i + 1], span = b - a;
    for (let n = 0; n < 2; n++) if (r() < V.hill) {                       // earth mounds to fight over
      const h = Math.round(rnd(18, 40)), w = Math.round(h * 2.6 * 2 + rnd(40, 120)), x = Math.round(a + 160 + r() * Math.max(10, span - w - 260));
      if (!plats.some(q => x - 20 < q.x + q.w && x + w + 20 > q.x) && reserve(x - 8, x + w + 8)) hills.push({ x, w, h });
    }
    if (t === 'stealth' || t === 'defend' || t === 'convoy') return;
    const roll = r();
    if (roll < V.building && span > 520) {
      const x = Math.round(a + 210 + r() * Math.max(10, span - 480));
      if (!plats.some(q => x - 20 < q.x + q.w && x + 180 > q.x) && reserve(x - 14, x + 174)) { structs.push({ t: 'bld', x }); extraEnemies.push([x + 60, 'stand', 0, 'rifle', 74], [x + 104, 'stand', 0, r() < 0.5 ? 'sniper' : 'rifle', 146]); }
    } else if (roll < V.building + V.train && st >= 1 && span > 760) {
      const x = Math.round(a + 210 + r() * Math.max(10, span - 800));
      if (!plats.some(q => x - 40 < q.x + q.w && x + 580 > q.x) && reserve(x - 40, x + 570)) { structs.push({ t: 'train', x, cars: ['loco', 'railcar', 'flatcar'] }); extraEnemies.push([x + 60, 'stand', 0, 'rifle', 64], [x + 250, 'stand', 0, 'rifle', 64], [x + 300, 'stand', 0, 'rusher', 64], [x + 450, 'stand', 0, 'rifle', 22]); }
    }
    if (t !== 'hunt' && r() < V.armor + st * 0.08) {
      const kind = weightedPick(r, st >= 1 ? V.armorLate : V.armorEarly);
      events.push({ t: kind, x: Math.round(a + 140 + r() * 200), side: 'right' });
      if (kind === 'lanetank' && !structs.some(q => q.x < b && q.x + 600 > a)) lanes.push({ x0: a + 40, x1: b - 40 });
      if ((kind === 'etank' || kind === 'lanetank') && r() < V.tankGift) vehicles.push(['tank', Math.round(a + 60 + r() * 50), 'p']);
    }
    if (r() < V.drop) events.push({ t: 'drop', x: Math.round(a + span * (0.3 + r() * 0.4)) });
  });
  if (st === 0 || r() < V.jeep) vehicles.push(['jeep', entry + 70, 'p']);
  if (st >= 1 || r() < 0.4) events.push({ t: 'mate', x: entry + 20 });

  const wl = L.weights.map(([t, w]) => [t, t === 'barrel' ? w * (mk('barrels') || 1) : w]);
  for (let x = L.start; x < 3900;) {
    const t = weightedPick(r, wl), w = PROP_DEF[t].w;
    if (t === 'crate' && r() < L.stackChance) {
      if (fits(x, 62)) { put('crate', x, false); put('crate', x + 32, false); put('crate', x + 16, true); }
      x += 62;
    } else {
      put(t, x, false, t === 'barrel' ? { explosive: r() < L.barrelChance * (mk('barrels') || 1) } : undefined);
      x += w;
    }
    x += L.gap[0] + r() * (L.gap[1] - L.gap[0]);
  }
  if (isFinal) for (const [t, x] of L.arenaProps) put(t, x, false);

  // ---- enemies
  const D = O.density, enemies = [], ex = [];
  const weights = st2 => O.enemyWeights.filter(e => st2 >= e[1]).map(e => [e[0], (e[2] + e[3] * (st2 - e[1])) * (e[0] === 'armor' ? 1 + mk('armor') : 1)]);
  const wt = weights(st), snipMax = O.maxSnipers + mk('snipers');
  const addEnemies = (a, b, n) => {
    let snipers = 0;
    for (let i = 0; i < n; i++) {
      let type = weightedPick(r, wt);
      if (type === 'sniper') { if (snipers >= snipMax) type = 'rifle'; else snipers++; }
      let x = null;
      for (let k = 0; k < 14 && x === null; k++) {
        const c = a + r() * (b - a);
        if (ex.every(v => Math.abs(v - c) > D.gap) && !occ.some(([p, q]) => c > p - 14 && c < q + 14)) x = c;
      }
      if (x === null) continue;
      ex.push(x);
      const crouch = type === 'rifle' && r() < D.crouch;
      enemies.push([Math.round(x), crouch ? 'crouch' : 'stand', crouch || type === 'sniper' ? 0 : Math.round(r() * 50), type]);
    }
  };
  addEnemies(380, entry - 40, D.intro[0] + ((r() * (D.intro[1] - D.intro[0] + 1)) | 0));
  types.forEach((t, i) => {
    const a = bounds[i], b = bounds[i + 1];
    addEnemies(a + 50, b - 50, Math.max(1, Math.round((D.base + st * D.perStage + (b - a) * D.perPx) * D.weights[t] * (mut && mut.enemies ? mut.enemies : 1))));
  });

  for (const t of extraEnemies) enemies.push(t);

  // ---- flankers that appear behind the player as the corridor is crossed
  const F = O.flankers, fn = Math.min(F.max, F.base + F.perStage * st) + mk('flankers'), flankers = [];
  for (let i = 0; i < fn; i++) {
    flankers.push({ x: Math.round(entry + (O.corridorEnd - entry) * (i + 0.6) / fn), type: st >= F.rusherFrom && r() < F.rusherChance ? 'rusher' : 'flanker' });
  }

  const name = O.names[run.mode] + run.name + (run.mode === 'operation' ? '  ' + (st + 1) + '/' + run.stages : '');
  return { level: { props, enemies, plats, pits, events, structs, vehicles, hills, lanes }, mission: Object.assign({}, MISSION_CLASSIC, { vboss: objectives.some(o => o.type === 'vboss'), name, objectives, flankers, mutator: mut, weather: mut && mut.weather, stage: st, isFinal }) };
}

// -------------------------------------------------------------- run state ----
let RUN = null, STAGE_UI = null;
const perkN = id => (RUN && RUN.perks[id]) || 0;
const perkVal = id => perkN(id) * PERKS[id].per;
function runMult(k) {
  if (!RUN) return 1;
  const O = OPERATION, st = RUN.stage;
  if (k === 'hp') return 1 + st * O.hpPerStage;
  if (k === 'dmg') return 1 + st * O.dmgPerStage;
  if (k === 'boss') return 1 + st * O.bossPerStage;
  if (k === 'drops') return (RUN.mut && RUN.mut.drops) || 1;
  return 1;
}
const runScale = () => (RUN && RUN.mode === 'operation' ? RUN.stages : 1);
function beginRun() {
  const m = MODES.order.includes(SETTINGS.mode) ? SETTINGS.mode : 'classic';
  if (m === 'classic') { RUN = null; return; }
  const seed = m === 'daily' ? dailySeed() : 100000 + ((Math.random() * 900000) | 0);
  RUN = { mode: m, seed, name: opName(seed), stage: m === 'daily' ? OPERATION.dailyStage : 0, stages: m === 'daily' ? OPERATION.dailyStage + 1 : OPERATION.stages,
    perks: {}, carry: null, bank: null, lives: DIFF().lives, killsAtStart: PROFILE.kills, mut: null };
}
function selectLevel() {                                  // called first thing in reset()
  if (RUN) { const g = genMission(RUN); LEVEL = g.level; MISSION = g.mission; RUN.mut = g.mission.mutator; }
  else { LEVEL = LEVEL_CLASSIC; MISSION = MISSION_CLASSIC; }
}
function runStageStart() {                                // called at the end of reset() when a run is active
  const p = player, O = OPERATION, c = RUN.carry;
  mission.lives = RUN.lives; mission.killsAtStart = RUN.killsAtStart;
  if (RUN.bank) for (const k in RUN.bank) stats[k] = RUN.bank[k];
  if (c) {
    p.guns = clone2(c.guns);
    for (const g of p.guns) { const s = gunStats(g.cfg), cap = Math.max(s.mag * PICKUPS.ammo.capMags, PICKUPS.ammo.minCap); g.reserve = Math.min(cap, g.reserve + Math.round(cap * O.ammoBetween)); g.mag = s.mag; }
    loadSlot(p, c.cur);
    p.hp = Math.min(p.hpMax, Math.round((c.hp / c.hpMax + O.healBetween + perkVal('medic')) * p.hpMax));
    p.shield = c.shield; p.nades = Math.min(PICKUPS.nade.cap + perkVal('bandolier'), c.nades + O.nadesBetween);
  }
  p.shield = Math.max(p.shield, perkVal('plating'));
  saveCheckpoint();
  mission.mutT = RUN.mut ? O.mutDelay : 0;
  banner(MISSION.name, 2.4, '#c07a50');
}
function runUpdate(dt) {
  if (mission.mutT > 0 && (mission.mutT -= dt) <= 0 && RUN && RUN.mut) banner(RUN.mut.n + '  ' + RUN.mut.d, 3.4, '#e0b05a');
}
function objText() {
  const pre = RUN && RUN.mode === 'operation' ? (RUN.stage + 1) + '/' + RUN.stages + '  ' : '';
  return pre + objTextBase();
}
function targetsLeft() { return props.filter(p => p.target).length; }

function stageClear() {
  const p = player; addScore(OPERATION.stageBonus * (RUN.stage + 1));
  saveSlot(p);
  RUN.bank = Object.assign({}, stats);
  RUN.carry = { guns: clone2(p.guns), cur: p.cur, hp: p.hp, hpMax: p.hpMax, shield: p.shield, nades: p.nades };
  RUN.lives = mission.lives;
  STAGE_UI = { offers: pickOffers(), sel: 0, t: 0, next: genMission(Object.assign({}, RUN, { stage: RUN.stage + 1 })).mission };
  for (const k in K) K[k] = false;
  state = 'stage'; SFX.pickup();
}
function pickOffers() {
  const ids = Object.keys(PERKS).filter(k => perkN(k) < PERKS[k].max);
  for (let i = ids.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.slice(0, OPERATION.perkChoices);
}
function choosePerk(id) {
  if (id) RUN.perks[id] = perkN(id) + 1;
  if (id === 'second') RUN.lives += PERKS.second.per;
  SFX.bolt(); RUN.stage++; STAGE_UI = null;
  state = 'play'; reset();
  for (const k in K) K[k] = false;
}
function stageStep(dt) {
  const U = STAGE_UI, n = U.offers.length; U.t += dt;
  if (!n) { if (U.t > 0.6 && hit('Enter', 'Space')) choosePerk(null); return; }
  if (hit('ArrowLeft', 'KeyA')) { U.sel = (U.sel + n - 1) % n; SFX.click(); }
  if (hit('ArrowRight', 'KeyD')) { U.sel = (U.sel + 1) % n; SFX.click(); }
  for (let i = 0; i < n; i++) if (hit('Digit' + (i + 1))) { U.sel = i; if (U.t > 0.4) choosePerk(U.offers[i]); }
  if (U.t > 0.4 && hit('Enter', 'Space')) choosePerk(U.offers[U.sel]);
}
function runFinish(r, win) {                              // called from finishMission when a run is active
  r.run = { name: RUN.name, mode: RUN.mode, stage: RUN.stage + 1, stages: RUN.stages, seed: RUN.seed, win };
  if (RUN.mode === 'operation') {
    PROFILE.opBest = Math.max(PROFILE.opBest || 0, RUN.stage + (win ? 1 : 0));
    if (win) PROFILE.opWins = (PROFILE.opWins || 0) + 1;
    PROFILE.opBestScore = Math.max(PROFILE.opBestScore || 0, r.total);
  } else {
    const d = PROFILE.daily = PROFILE.daily || {}, k = dailyKey(), prev = d[k] || 0;
    r.dailyBest = Math.max(prev, r.total); r.dailyNew = r.total > prev; d[k] = r.dailyBest;
    for (const old of Object.keys(d).sort().slice(0, -OPERATION.dailyKeep)) delete d[old];
  }
}

// ---------------------------------------------------------- world overlays ----
function drawTargets() {
  const T = OPERATION.targets;
  for (const p of props) {
    if (!p.target) continue;
    const x = Math.floor(p.x + p.w / 2) - camI; if (x < -10 || x > VW + 10) continue;
    const y = Math.floor(p.y - 10 + Math.sin(time * 5) * T.bob);
    ctx.fillStyle = '#0b0a07'; ctx.fillRect(x - 4, y - 1, 9, 2); ctx.fillRect(x - 3, y + 1, 7, 2); ctx.fillRect(x - 2, y + 3, 5, 2); ctx.fillRect(x - 1, y + 5, 3, 1);
    ctx.fillStyle = T.color; ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x - 2, y + 1, 5, 1); ctx.fillRect(x - 1, y + 2, 3, 1); ctx.fillRect(x, y + 3, 1, 1);
    ctx.fillStyle = T.color; ctx.fillRect(Math.floor(p.x) - camI + 2, p.y + 4, p.w - 4, 2);
  }
}
function drawExtract(gx) {
  const x = Math.floor(gx) - camI; if (x < -6 || x > VW + 6) return;
  const a = 0.5 + 0.3 * Math.sin(time * 4);
  ctx.globalAlpha = a; ctx.fillStyle = OPERATION.extractColor;
  for (let y = GY - 80; y < GY; y += 4) ctx.fillRect(x, y, 1, 2);
  ctx.fillRect(x - 3, GY - 80, 7, 1); ctx.fillRect(x - 1, GY - 82, 3, 2);
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ stage screen ----
function drawStage() {
  const c = hctx, U = STAGE_UI; UI.regions = [];
  c.fillStyle = 'rgba(6,7,9,.96)'; c.fillRect(0, 0, VW, VH);
  text(c, 'STAGE ' + (RUN.stage + 1) + ' CLEARED', 16, 10, '#b8d070', 3, '#1a120c');
  text(c, RUN.name + '   SEED ' + RUN.seed, 16, 32, '#c07a50');
  const cr = RUN.carry, row = (x, k, v) => { text(c, k, x, 46, '#7e786a'); text(c, String(v), x + textW(k) + 5, 46, '#e8e0c8'); };
  row(16, 'KILLS', stats.kills); row(96, 'SCORE', stats.score); row(190, 'HEALTH', Math.round(cr.hp) + '/' + cr.hpMax); row(300, 'RESPAWNS', RUN.lives > 90 ? 'INF' : RUN.lives);
  text(c, 'CHOOSE AN UPGRADE', 16, 64, '#e0b05a');
  U.offers.forEach((id, i) => {
    const P = PERKS[id], x = 13 + i * 154, y = 76, w = 146, h = 76, on = U.sel === i;
    UI.regions.push({ x, y, w, h, fn: () => { U.sel = i; if (U.t > 0.4) choosePerk(id); } });
    c.fillStyle = on ? '#2c3320' : '#181a1e'; c.fillRect(x, y, w, h);
    c.fillStyle = on ? '#9ab04a' : '#2a2d33'; c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
    text(c, (i + 1) + '  ' + P.n, x + 8, y + 8, on ? '#f0e4c0' : '#a09a88', 1);
    text(c, 'LEVEL ' + (perkN(id) + 1) + ' OF ' + P.max, x + 8, y + 19, on ? '#c8d890' : '#6a6a64');
    wrapText(P.d, 30).forEach((l, j) => text(c, l, x + 8, y + 34 + j * 9, on ? '#e8e0c8' : '#8a8478'));
  });
  const nx = U.next, mut = nx.mutator;
  text(c, 'NEXT  ' + nx.name, 16, 164, '#c07a50');
  if (mut) { text(c, mut.n + '  ' + mut.d, 16, 175, '#e0b05a'); }
  const owned = Object.keys(RUN.perks).filter(k => RUN.perks[k]).map(k => PERKS[k].n + ' ' + RUN.perks[k]).join('   ');
  text(c, 'PERKS', 16, 194, '#7e786a');
  wrapText(owned || 'NONE YET', 70).forEach((l, i) => text(c, l, 56, 194 + i * 9, '#a8a290'));
  text(c, TOUCH ? 'TAP AN UPGRADE TO CONTINUE' : 'LEFT RIGHT OR 1 2 3 CHOOSE   ENTER CONFIRM', 16, 252, '#5a5e66');
}
