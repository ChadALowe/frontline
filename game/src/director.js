// ============================================================================
//  PACING DIRECTOR - runs the fight in waves instead of everything at once:
//    calm -> build -> peak -> relief -> calm ...
//  Big threats (armour, helicopters, gunship runs) wait in a queue while another big
//  threat is alive, during the breather after a peak, and for a minimum gap after the
//  last one. Artillery only falls in calm or build-up, supply drops wait for a lull,
//  and the background battle quietens while you are in a real fight.
// ============================================================================
const DIRECTOR = {
  bigCap: 1,                 // big threats alive at once (a convoy counts as one)
  gap: 10,                   // seconds between big threats starting, at least
  relief: [7, 10],           // breather after a peak ends
  near: 320,                 // infantry this close count toward the intensity
  peakInfantry: 6,           // this many hostiles close by is a peak on its own
  buildInfantry: 3,
  maxWait: 45,
  farAway: 520,              // enemy vehicles further than this from you don't count               // a queued threat never waits longer than this (it still respects the cap)
  bgPeak: 0.3,               // background battle activity during a peak (1 = normal)
};
const BIG_EVENTS = ['strafe', 'etank', 'apc', 'theli', 'lanetank'];
let DIR = null;
function directorLoad() { DIR = { phase: 'calm', t: 0, relief: 0, gap: 5, queue: [], drops: [], big: 0, inf: 0, bg: 1 }; }
function bigThreats() {
  let n = 0, convoy = false;
  for (const v of vehicles) {
    if (v.team !== 'e' || v.dead) continue;
    if (v.k === 'etruck') { convoy = true; continue; }
    if (v.st === 'leave') continue;                                   // a troop helicopter flying off is done
    if (Math.abs(v.x - player.x) > DIRECTOR.farAway) continue;         // left behind or parked far off: not a live threat
    n++;
  }
  if (convoy) n++;
  if (heli && heli.st !== 'dying') n++;
  if (boss.active && !boss.dead) n++;
  return n;
}
function nearInfantry() { let n = 0; for (const e of enemies) if (!e.dead && Math.abs(e.x - player.x) < DIRECTOR.near) n++; return n; }
function directorUpdate(dt) {
  if (!DIR) directorLoad();
  const D = DIRECTOR, big = bigThreats(), inf = nearInfantry();
  DIR.big = big; DIR.inf = inf; DIR.t += dt; DIR.gap -= dt;
  const hot = big > 0 || inf >= D.peakInfantry;
  if (hot) { if (DIR.phase !== 'peak') { DIR.phase = 'peak'; DIR.t = 0; } }
  else if (DIR.phase === 'peak') { DIR.phase = 'relief'; DIR.t = 0; DIR.relief = rand(D.relief[0], D.relief[1]); }
  else if (DIR.phase === 'relief') { if (DIR.t >= DIR.relief) { DIR.phase = inf >= D.buildInfantry ? 'build' : 'calm'; DIR.t = 0; } }
  else DIR.phase = inf >= D.buildInfantry ? 'build' : 'calm';
  // background battle eases off while you are in a real fight
  DIR.bg += ((DIR.phase === 'peak' ? D.bgPeak : 1) - DIR.bg) * Math.min(1, dt * 1.5);
  { const o = typeof curObj === 'function' ? curObj() : null; if (boss.active || (o && (o.type === 'vboss' || o.type === 'boss'))) DIR.queue.length = 0; }   // the boss fight is the boss fight
  // release one queued big threat when the coast is clear (or it has waited too long)
  for (const q of DIR.queue) q.wait += dt;
  if (DIR.queue.length && big < D.bigCap && !player.dead && state === 'play') {
    const q = DIR.queue[0];
    if ((DIR.phase !== 'relief' && DIR.gap <= 0) || q.wait > D.maxWait) { DIR.queue.shift(); DIR.gap = D.gap; q.run(); }
  }
  // supply drops land in a lull, not in the middle of a firefight
  if (DIR.drops.length && DIR.phase !== 'peak') DIR.drops.shift()();
}
function directorBig(run) {                                              // a level event wants to start a big threat
  if (!DIR) directorLoad();
  if (bigThreats() < DIRECTOR.bigCap && DIR.phase !== 'relief' && DIR.gap <= 0 && !DIR.queue.length) { DIR.gap = DIRECTOR.gap; run(); }
  else DIR.queue.push({ run, wait: 0 });
}
function directorDrop(run) { if (!DIR) directorLoad(); if (DIR.phase === 'peak') DIR.drops.push(run); else run(); }
function directorCalm() { return !DIR || DIR.phase === 'calm' || DIR.phase === 'relief'; }
function artilleryAllowed() { return !DIR || ((DIR.phase === 'calm' || DIR.phase === 'build') && DIR.big === 0); }
