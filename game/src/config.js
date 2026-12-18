// =============================================================================
//  FRONTLINE - gameplay tuning.  Every number the new gameplay systems use is a
//  named key here (nothing is hard-coded in game.js / systems.js).
//  Concatenated after weapons.js and before game.js.
// =============================================================================

// ----------------------------------------------------------- enemy types ----
// hold = [too-close, too-far] range band (px): inside it the soldier stands and shoots,
// outside it he retreats / advances.  burst = shots per burst.  head = headshot multiplier.
const ENEMY_TYPES = {
  rifle:   { n: 'RIFLEMAN', hp: 4,  advance: 30, retreat: 22, hold: [90, 240], range: 300, burst: [2, 4], cd: [1.3, 2.4], dmg: 9, err: 0.2, body: 1,   head: 2,
             tint: null, score: 100, gunPool: null, moveFiring: false, crouches: true,  shout: 170, drop: { ammo: 0.45, med: 0.15, nade: 0.12 } },
  armor:   { n: 'HEAVY',    hp: 12, advance: 24, retreat: 10, hold: [70, 200], range: 280, burst: [3, 5], cd: [1.0, 1.8], dmg: 10, err: 0.22, body: 0.55, head: 1.6,
             tint: ['#4a6a9a', 0.42], score: 250, gunPool: ['m249', 'g3', 'ak47'], moveFiring: false, crouches: false, shout: 190, drop: { armor: 0.7, ammo: 0.4, med: 0.25 }, knock: 0.3 },
  rusher:  { n: 'RUSHER',   hp: 5,  advance: 92, retreat: 0,  hold: [10, 22],  range: 190, burst: [2, 3], cd: [0.7, 1.3], dmg: 7, err: 0.3, body: 1,   head: 2,
             tint: ['#b0602a', 0.45], score: 150, gunPool: ['mp5', 'vector', 'p90'], moveFiring: true, crouches: false, shout: 130, melee: { range: 16, dmg: 18, cd: 0.7 }, drop: { med: 0.3, ammo: 0.3 } },
  flanker: { n: 'FLANKER',  hp: 5,  advance: 56, retreat: 18, hold: [50, 210], range: 280, burst: [2, 4], cd: [1.1, 2.0], dmg: 9, err: 0.2, body: 1,   head: 2,
             tint: ['#3a8a62', 0.4],  score: 200, gunPool: ['ak47', 'm4a1', 'mp5'], moveFiring: false, crouches: true,  shout: 150, drop: { ammo: 0.4, boost: 0.15 } },
  sniper:  { n: 'SNIPER',   hp: 4,  advance: 0,  retreat: 0,  hold: [0, 9999], range: 420, burst: [1, 1], cd: [2.4, 3.6], dmg: 34, err: 0, body: 1,  head: 2,
             tint: ['#8a7a2e', 0.42], score: 300, gunPool: ['m24'], moveFiring: false, crouches: false, shout: 0,
             snipe: { minRange: 150, aimTime: 1.15, lockTime: 0.4, speed: 780, trail: 24 }, drop: { ammo: 0.8, boost: 0.35, med: 0.2 } },
};
const ENEMY_KIND_TYPE = { stand: 'rifle', crouch: 'rifle' };      // level 'kind' -> default type

// --------------------------------------------------------- AI behaviours ----
const AI = {
  flinchTime: 0.8,           // a near miss makes a soldier flinch this long
  crouchChance: 0.5,         // chance a near miss makes a standing soldier drop into a crouch
  nearMiss: 14,              // bullet closer than this to a soldier counts as a near miss
  standBack: [2.5, 4.5],     // seconds a soldier stays crouched before standing again
  shoutDelay: [0.25, 0.6],   // time before shouted-at soldiers join the fight
  shoutLabel: '!',
};

// ----------------------------------------------- suppression and cover ------
const SUPPRESS = {
  radius: 20,                // enemy bullet passing this close adds suppression
  perBullet: 0.1, max: 1, decay: 0.35,
  spread: 0.05,              // extra aim spread at full suppression
  vignette: 0.4,             // screen-edge darkness at full suppression
  coverScale: 0.5,           // share of suppression that gets through while in cover
  coverRange: 24,            // distance to a low wall that counts as cover (crouched or prone)
  coverMin: { crouch: 18, prone: 10 },   // wall height needed to count as cover for each stance
  coverRegenDelay: 2,        // seconds before health regenerates while in cover
};

// --------------------------------------------------- hit feedback ----------
const FEEDBACK = {
  hitLife: 0.14, killLife: 0.3, hitSize: 3, killSize: 5,
  streakWindow: 2.6, streakShow: 1.6,
  streakNames: ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'RAMPAGE'],
  slowmo: {
    multiKill: { kills: 3, scale: 0.35, secs: 0.7 },    // one blast kills this many
    longHead:  { range: 250, scale: 0.45, secs: 0.5 },  // headshot kill from this far
    boss:      { scale: 0.25, secs: 1.4 },
  },
};

// ------------------------------------------------- recoil, sway, breath -----
const RECOIL = {
  perKick: 0.55, max: 2.2, recover: 3.2,   // recoil builds with each shot and recovers over time
  climb: 0.022,                             // rad of upward muzzle climb per recoil point
  spreadGain: 0.25,                         // extra spread multiplier per recoil point
  stance: { stand: 1, crouch: 0.75, prone: 0.5 },
  swayAmp: { stand: 0.014, crouch: 0.009, prone: 0.004 },
  swayMove: 2.0, swayBipod: 0.3, swayScope: 1.5, swayWinded: 1.7,
  swayFreq: [1.9, 3.1],
  breath: { max: 2.5, cooldown: 1.6, regen: 0.8, stillSpeed: 8 },
  reticleDist: 120, reticleColor: '#ffe9a0',
};

// ------------------------------------------- weapon handling and feel -------
const HANDLING = {
  kick: { px: 2.4, max: 7, recover: 46 },            // the gun sprite pulls back this many px per kick point, then settles
  muzzleLight: { radius: 1.6, life: 1.5 },           // multipliers on the flash light
  hitStop: { kill: 0.04, head: 0.075, heavy: 0.05, heavyKick: 2.0 },   // freeze-frame secs on kills, headshots and big-bore hits
  knock: { perDmg: 38, max: 90, decay: 7, stopBelow: 4 },              // px/s shove per point of damage, and how fast it fades
  reticle: { scale: 1.9, min: 2, max: 24, steadyColor: '#9affa0', bloomAt: 0.35, bloomAlpha: 0.4 },
};

// ------------------------------------------------------------- cover --------
const COVER = {
  hunker: { drop: { crouch: 14, prone: 5 }, up: 0.1, down: 0.22, hold: 0.35, fireAt: 0.7 },
  blind: { spreadMul: 3, spreadAdd: 0.1 },   // firing while hunkered (crouched) sprays over the top unaimed   // lowered hitbox px, peek speeds, grace after firing
  icon: { hidden: '#8fd48a', exposed: '#e0b05a', rim: '#0b0a07', bob: 1.2, lift: 12 },
  camp: { radius: 46, time: 7, cooldown: 15, label: 'FLANKED!', flanker: 'flanker', nadeCd: 0.6, giveNades: 1 },
  impact: { chips: 5, dents: 9, dentLife: 1, sand: 4 },
};

// ------------------------------------------------------------- slide --------
const SLIDE = { speed: 150, time: 0.6, cooldown: 0.8, minSpeed: 70, dustEvery: 0.06 };

// ------------------------------------------------- props: hp / drops --------
const PROPS = {
  crate:    { impact: 'splinter', hp: 28,  drop: 0.5,  debris: ['#6a4a2a', '#8a6a3a', '#3e2c18'] },
  sandbags: { impact: 'sand', hp: 110, drop: 0,    debris: ['#8a7a58', '#6a5e42', '#4a4030'] },
  barrel:   { impact: 'spark', hp: 18,  drop: 0,    debris: ['#4a4e52', '#6a6e72', '#2a2c30'] },
  explosiveBarrelHp: 5,
  truck: { impact: 'spark', hp: 36, drop: 0, debris: ['#3a4228', '#5a6a3a', '#2a2c30'], blast: { radius: 120, damage: 64 } },
  mine:  { impact: 'spark', hp: 1,  drop: 0, debris: ['#4b5832', '#222a16'], blast: { radius: 46, damage: 40 } },
  damageFrom: { p: 1, e: 0.15, b: 0.15 },   // bullet damage scale by owner
  blastScale: 1.4,                           // prop damage per point of explosion damage
  barrel: { radius: 74, damage: 46, chainDelay: [0.1, 0.28], bossScale: 0.6, smoke: 0.12 },
  crackColor: '#1c130b', stripe: ['#b02a20', '#e0b03a'],
  scorch: { rx: 26, ry: 4, color: 'rgba(12,9,7,.45)' },
};

// -------------------------------------------------------- pickups -----------
const PICKUPS = {
  armor: { gain: 25, max: 50, label: '+25 ARMOR' },
  boost: { mult: 1.5, secs: 12, label: 'DAMAGE BOOST' },
  med:   { heal: 40, label: '+40 HP' },
  nade:  { cap: 6, label: '+1 FRAG' },
  ammo:  { otherShare: 0.5, capMags: 8, floor: 15, minCap: 48 },
  carriedGrenadeDrop: 1,        // a soldier killed while still carrying a grenade always drops one
};

// ---------------------------------------------------------- difficulty ------
const DIFFICULTY = {
  order: ['easy', 'normal', 'hard', 'veteran'],
  easy:    { n: 'EASY',    d: 'LESS DAMAGE, MORE DROPS, INFINITE RESPAWNS', enemyHp: 0.75, enemyDmg: 0.6, enemyErr: 1.3, drops: 1.4, regen: true,  regenDelay: 3, lives: 99, score: 0.6, carry: 0.25, bossHp: 0.8 },
  normal:  { n: 'NORMAL',  d: 'THE INTENDED FIGHT, 3 RESPAWNS',             enemyHp: 1,    enemyDmg: 1,   enemyErr: 1,   drops: 1,   regen: true,  regenDelay: 4, lives: 3,  score: 1,   carry: 0.4,  bossHp: 1 },
  hard:    { n: 'HARD',    d: 'TOUGHER AND ACCURATE, 1 RESPAWN',            enemyHp: 1.3,  enemyDmg: 1.3, enemyErr: 0.75, drops: 0.8, regen: true,  regenDelay: 6, lives: 1,  score: 1.5, carry: 0.55, bossHp: 1.25 },
  veteran: { n: 'VETERAN', d: 'NO HEALTH REGEN, NO RESPAWNS',               enemyHp: 1.5,  enemyDmg: 1.6, enemyErr: 0.6, drops: 0.65, regen: false, regenDelay: 0, lives: 0,  score: 2.2, carry: 0.7,  bossHp: 1.5 },
};

// ----------------------------------------------------------- weather --------
const WEATHER = {
  order: ['auto', 'clear', 'rain', 'fog', 'night'],
  names: { auto: 'AUTO', clear: 'CLEAR', rain: 'RAIN', fog: 'FOG', night: 'NIGHT' },
  desc:  { auto: 'CHANGES EVERY MISSION', clear: 'DUSK, GOOD VISIBILITY', rain: 'HEAVY RAIN AND THUNDER', fog: 'THICK FOG, SHORT SIGHT LINES', night: 'DARK. FLASHES AND LIGHTS ONLY' },
  autoCycle: ['clear', 'rain', 'night', 'fog'],
  rain: { drops: 150, speed: [250, 340], slant: 0.3, len: 5, color: 'rgba(170,190,215,.55)', tint: 'rgba(30,40,60,.18)',
          lightning: { every: [6, 14], flash: 0.35, thunderDelay: [0.5, 1.8] } },
  fog:  { color: [150, 150, 162], base: 0.32, drift: 8, bands: 4 },
  night:{ color: [5, 9, 22], alpha: 0.66, halo: 34, haloAlpha: 0.55 },
};

// -------------------------------------------------------------- boss --------
const BOSS = {
  hp: 140,
  phases: [0.66, 0.33],                        // hp fractions that start phase 2 and 3
  attacks: [                                   // weighted attack choice per phase
    { fire: 70, slam: 30 },
    { fire: 35, slam: 20, charge: 25, grenade: 20 },
    { fire: 30, slam: 20, charge: 30, grenade: 20 },
  ],
  charge: { tell: 0.9, speed: 215, maxTime: 1.1, hit: 40, hitRange: 24, airClear: 28, recover: 1.0, recoverVuln: 1.3 },
  slam:   { tell: 0.7, speed: 170, life: 1.8, dmg: 25, height: 12, recover: 0.7 },
  stagger:{ dmg: 26, window: 1.6, time: 1.4, vuln: 1.5, cooldown: 6 },
  adds:   { count: [3, 3], types: ['rifle', 'rusher', 'rifle', 'flanker'], edge: 36 },
  fireRate: [0.085, 0.07, 0.06], fireTime: [1.8, 2.3, 2.6], walkSpeed: [22, 28, 34],
};

// ------------------------------------------------------ mission / scoring ---
const MISSION_CLASSIC = {
  name: 'OPERATION DUSKFALL',
  objectives: [
    { id: 'road',   type: 'reach',  x: 900,  text: 'ADVANCE TO THE ROAD',          score: 300 },
    { id: 'block',  type: 'clear',  zone: [900, 1800],  gate: 1800, text: 'CLEAR THE ROADBLOCK',   score: 500 },
    { id: 'radio',  type: 'defend', x: 2500, r: 90, secs: 24, gate: 2700, text: 'HOLD THE RADIO POST', score: 800,
      waves: { every: 5.5, count: [1, 2], maxAlive: 6, types: ['rifle', 'rifle', 'rusher', 'flanker'] } },
    { id: 'ruins',  type: 'clear',  zone: [2700, 3800], gate: 3800, text: 'SECURE THE RUINS',      score: 600 },
    { id: 'arena',  type: 'reach',  x: 3940, text: 'REACH THE COMMAND POST',       score: 400 },
    { id: 'boss',   type: 'boss',   text: 'ELIMINATE THE COMMANDER',                score: 2500 },
  ],
  gateColor: '#e05040', radio: { color: [90, 200, 160] },
  flankers: [                                   // spawn behind the player when this x is crossed
    { x: 1250, type: 'flanker' }, { x: 2050, type: 'flanker' }, { x: 3050, type: 'flanker' }, { x: 3350, type: 'rusher' },
  ],
  respawnInvuln: 1.6,                           // seconds of invulnerability after a respawn
  checkpointHp: 0.7,                            // health restored to at least this on respawn
  respawnClear: 200,                            // soldiers this close to a checkpoint stand down
};

const SCORE = {
  headshot: 50, streak: 25, multiKill: 100, barrelKill: 75, boss: 0,
  perDamageTaken: 1.2, respawn: 750, accuracy: 8, parTime: 420, perSecondUnderPar: 6,
  grades: [['S', 10500], ['A', 8000], ['B', 5800], ['C', 3600]], lowest: 'D',
};

// --------------------------------------------------------- progression ------
const UNLOCK = {                                  // total career kills needed; anything missing is unlocked from the start
  weapons: { vector: 8, g3: 20, m14: 35, p90: 50, aa12: 75, m249: 110, m24: 150, m82: 220 },
  armor:   { heavy: 30 },
  grenades:{ 1: 15 },
};

// -------------------------------------------------------- settings / keys ---
let MISSION = MISSION_CLASSIC;                  // swapped for a generated mission in operation and daily modes
const SETTINGS_DEFAULT = { mode: 'classic', volume: 1, shake: 1, reticle: true, hints: true, slowmo: true, difficulty: 'normal', weather: 'auto' };
const DEFAULT_BIND = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['Space', 'KeyW', 'ArrowUp'],
  crouch: ['KeyS', 'ArrowDown'], prone: ['KeyC', 'ControlLeft', 'KeyZ'], sprint: ['ShiftLeft', 'ShiftRight'],
  fire: ['KeyJ', 'KeyK'], reload: ['KeyR'], swap: ['KeyQ'], nade: ['KeyG'], steady: ['KeyB'], peek: ['KeyE'],
  gear: ['Tab', 'KeyL'], pause: ['Escape', 'KeyP'], mute: ['KeyM'], use: ['KeyF'], strike: ['KeyV'],
};
const BIND_NAMES = {
  left: 'MOVE LEFT', right: 'MOVE RIGHT', jump: 'JUMP', crouch: 'CROUCH / SLIDE', prone: 'PRONE', sprint: 'SPRINT',
  fire: 'FIRE', reload: 'RELOAD', swap: 'SWAP GUN', nade: 'GRENADE', steady: 'STEADY AIM', peek: 'PEEK OVER COVER', gear: 'GEAR', pause: 'PAUSE', mute: 'MUTE', use: 'DRIVE / EXIT VEHICLE', strike: 'CALL AIRSTRIKE',
};
const BIND_ALWAYS = { fire: ['Mouse'] };              // inputs that always work in addition to the bound key

// ------------------------------------------------------------- hints --------
const HINT_TIME = 4.2;
const HINTS = [
  ['enemy',   'HOSTILES AHEAD. [fire] TO ENGAGE'],
  ['reload',  'MAGAZINE EMPTY. [reload] TO RELOAD'],
  ['cover',   'UNDER FIRE. CROUCH [crouch] OR GO PRONE [prone] BEHIND COVER'],
  ['hunker',  'IN COVER YOU DUCK DOWN. FIRE TO BLIND-FIRE OVER THE TOP, HOLD [peek] TO RISE AND AIM'],
  ['nade',    'HOLD [nade] TO AIM A GRENADE, RELEASE TO THROW'],
  ['slide',   'SPRINT THEN PRESS [crouch] TO SLIDE'],
  ['barrel',  'RED BARRELS EXPLODE. SHOOT ONE NEAR ENEMIES'],
  ['sniper',  'SNIPER LASER. BREAK THE LINE OF SIGHT OR MOVE'],
  ['steady',  'HOLD [steady] TO STEADY YOUR AIM WHILE STILL'],
  ['gate',    'OBJECTIVE ZONE. COMPLETE IT TO OPEN THE ROAD'],
  ['boss',    'THE COMMANDER TELEGRAPHS HIS BIG ATTACKS. WATCH FOR THE WARNING'],
  ['pickup',  'WALK OVER DROPS TO COLLECT THEM'],
  ['target',  'RED MARKERS ARE TARGETS. SHOOT THEM OR BLOW THEM UP'],
  ['ladder',  'PRESS [jump] AT A LADDER TO CLIMB, [crouch] TO GO DOWN. HOLD [crouch] ON A PLATFORM TO DROP'],
  ['bridge',  'THE BRIDGE IS GIVING WAY. KEEP RUNNING'],
  ['mine',    'MINES AHEAD. SHOOT OR GRENADE THEM, OR JUMP OVER'],
  ['gunship', 'GUNSHIP. GET BEHIND COVER, OR SHOOT IT DOWN'],
  ['stealth', 'STAY LOW AND UNSEEN. SUPPRESSED SHOTS DO NOT RAISE THE ALARM'],
  ['plant',   'HOLD [peek] TO PLANT THE CHARGE'],
  ['strike',  'AIRSTRIKE CALLED. BOMBS FALL AHEAD OF YOU. STAY BACK'],
  ['drop',    'SUPPLY DROP. WALK OVER THE CRATE FOR HEALTH, AMMO AND AN AIRSTRIKE'],
  ['vehicle', 'A VEHICLE. STAND NEXT TO IT AND PRESS [use] TO CLIMB IN'],
  ['drive',   'DRIVE INTO INFANTRY TO RUN THEM DOWN. PRESS [use] TO JUMP OUT'],
  ['etank',   'ENEMY TANK. BULLETS BARELY SCRATCH IT. USE GRENADES, A TANK OR AN AIRSTRIKE'],
  ['convoy',  'FUEL TRUCKS ARE COMING THROUGH. DESTROY THEM ALL. ANY THAT GET PAST WILL CIRCLE BACK'],
  ['laneRoad', 'ARMOUR ON THE FAR ROAD. HOP UP ONTO IT WITH USE TO SHOOT IT, OR HIT IT WITH BLASTS'],
  ['laneStep', 'NO COVER UP HERE. YOUR ROUNDS REACH THE FAR ROAD NOW. USE AGAIN TO DROP DOWN'],
  ['lane',    'ARMOUR ON THE FAR ROAD. ONLY BLASTS REACH IT: GRENADES OR AN AIRSTRIKE'],
  ['vwreck',  'VEHICLE FAILING. [use] TO BAIL OUT BEFORE IT BLOWS'],
];

// ============================================ operation / daily modes ========
const MODES = {
  order: ['classic', 'operation', 'daily'],
  names: { classic: 'CLASSIC', operation: 'OPERATION', daily: 'DAILY' },
  desc: {
    classic: 'THE HAND BUILT MISSION, DUSKFALL',
    operation: 'A RANDOM RUN OF LINKED STAGES. HEALTH AND AMMO CARRY OVER, PICK AN UPGRADE AFTER EACH STAGE, DIE AND THE RUN ENDS',
    daily: 'ONE GENERATED MISSION WITH A BOSS. EVERYONE GETS THE SAME LAYOUT TODAY. TRY TO BEAT YOUR BEST SCORE',
  },
};
// ---------------------------------------- world features: platforms, set pieces, mission types
const WORLD = {
  climbSpeed: 56, ladderGrab: 7, dropHold: 0.4,
  aim: { range: 330, minDiff: 14, maxPitch: 0.85 },                       // vertical aim assist toward enemies on another level
  bridge: { delay: 0.35, front: 105, respawn: 3.5, fallDmg: 24, width: 150 },
  mine: { trigger: 6 },
  truck: { burn: 9 },
  heli: { hp: 70, speed: 220, alt: 130, fireEvery: 0.045, dmg: 10, ahead: 84, passes: 2, warn: 1.5, score: 400, bulletSpeed: 520, bodyMult: 1 },
  stealth: { sight: { stand: 135, crouch: 85, prone: 48 }, hear: 28, detect: 0.7, bonus: 400, reinforce: 3 },
  demo: { plantTime: 2.4, range: 22, fuse: 24, bonus: 300, radius: 96, damage: 80, sites: 3 },
  hunt: { hpMult: 1.6, bonus: 400 },
  gen: {                                                                  // generator: structures and set pieces per segment
    platChance: 0.75, platWidths: [48, 64, 80], platElev: [26, 34, 44, 62, 78], platEnemyChance: 0.8,
    pieceWeights: [['none', 3], ['mines', 3], ['truck', 3], ['bridge', 2], ['strafe', 2]], pieceFrom: { bridge: 1, strafe: 1 },
    mineCount: [5, 8], mineGap: [20, 32],
    v: { hill: 0.45, building: 0.3, train: 0.2, armor: 0.42, tankGift: 0.7, drop: 0.35, jeep: 0.5,
         armorEarly: [['apc', 2], ['theli', 3]], armorLate: [['etank', 2], ['apc', 3], ['theli', 3], ['lanetank', 2]] },
  },
};
const OPERATION = {
  stages: 4,                              // length of a run; the last stage ends at the commander
  dailyStage: 2,                          // difficulty tier of the daily mission (0 is the first stage of a run)
  hpPerStage: 0.14, dmgPerStage: 0.08, bossPerStage: 0.1,   // enemy scaling per stage
  healBetween: 0.45, ammoBetween: 0.5,    // share of max health and of ammo cap restored between stages
  nadesBetween: 1, mutDelay: 2.8, dailyKeep: 14, extractColor: '#7affc0',
  stageBonus: 600,                        // score per cleared stage, times the stage number
  perkChoices: 3,
  gradeScale: 0.85, parScale: 0.85,       // grade thresholds and par time per stage, relative to the single mission
  segments: [3, 3, 4, 4],                 // objective segments by stage index
  entry: [620, 900], corridorEnd: 3800, extractX: 3940, boundJitter: 120,
  segWeights: { clear: 5, defend: 2, destroy: 3, stealth: 2.5, demo: 2.5, hunt: 2, convoy: 2 },
  segFrom: { stealth: 0, demo: 1, hunt: 1, convoy: 1 },          // first stage index each type can appear
  objText: {
    reach: ['ADVANCE TO THE ROAD', 'MOVE UP TO THE LINE', 'PUSH INTO THE VILLAGE', 'CROSS THE BRIDGE'],
    clear: ['CLEAR THE ROADBLOCK', 'SECURE THE RUINS', 'CLEAR THE CHECKPOINT', 'TAKE THE COMPOUND', 'CLEAR THE STREET'],
    defend: ['HOLD THE RADIO POST', 'DEFEND THE BEACON', 'HOLD THE RELAY'],
    destroy: ['DESTROY THE SUPPLY CACHES', 'BLOW THE AMMO STORES', 'SABOTAGE THE DEPOT'],
    stealth: ['SLIP PAST THE CAMP UNSEEN', 'INFILTRATE THE OUTPOST', 'SNEAK THROUGH THE YARD'],
    demo: ['PLANT CHARGES ON THE BUNKERS', 'RIG THE BRIDGE ABUTMENTS', 'MINE THE AMMO DUMP'],
    convoy: ['STOP THE FUEL CONVOY', 'AMBUSH THE CONVOY', 'HALT THE SUPPLY TRUCKS'],
    hunt: ['ELIMINATE THE OFFICER', 'TAKE OUT THE COMMANDER', 'FIND AND KILL THE CAPTAIN'],
    extract: 'REACH THE EXTRACTION POINT', arena: 'REACH THE COMMAND POST',
  },
  score: { reach: 300, clear: 500, defend: 800, destroy: 650, stealth: 700, demo: 900, hunt: 800, convoy: 900 },
  defend: { r: 90, secs: 20, perStage: 2.5, every: 5.5, maxAlive: 6 },
  targets: { count: [3, 4], hp: 45, score: 120, label: 'TARGET DESTROYED', color: '#e05040', bob: 2, barrelBesideChance: 0.5 },
  density: { base: 4, perStage: 1.1, perPx: 0.0055, intro: [1, 2], weights: { clear: 1, defend: 0.6, destroy: 0.9, stealth: 0.8, demo: 0.9, hunt: 0.7 }, crouch: 0.35, gap: 56 },
  enemyWeights: [                         // [type, first stage, weight at first stage, extra weight per stage]
    ['rifle', 0, 6, 0], ['rusher', 0, 1.2, 0.8], ['armor', 1, 1.2, 0.8], ['sniper', 1, 0.8, 0.25],
  ],
  maxSnipers: 1,                          // per segment, plus any mutator bonus
  waveTypes: [['rifle', 'rifle', 'rusher'], ['rifle', 'rusher', 'flanker'], ['rifle', 'rusher', 'flanker', 'armor']],
  flankers: { base: 1, perStage: 1, max: 4, rusherFrom: 2, rusherChance: 0.4 },
  layout: { start: 160, gap: [70, 170], stackChance: 0.14, barrelChance: 0.2, pad: 10, arenaProps: [['sandbags', 4080], ['crate', 4150], ['barrel', 4230]],
    weights: [['crate', 4], ['sandbags', 3], ['barrel', 1.5], ['barrier', 2], ['hedgehog', 1.2], ['wire', 1.2]] },
  mutatorFrom: 1,                         // first stage index that gets a mutator
  mutators: [
    { id: 'ambush',  n: 'AMBUSH',      d: 'EXTRA FLANKERS BEHIND YOU', flankers: 3 },
    { id: 'iron',    n: 'IRON LINE',   d: 'MANY MORE ARMORED SOLDIERS', armor: 3 },
    { id: 'alley',   n: 'SNIPER ALLEY', d: 'EXTRA SNIPERS IN EVERY ZONE', snipers: 2 },
    { id: 'keg',     n: 'POWDER KEG',  d: 'EXPLOSIVE BARRELS EVERYWHERE', barrels: 2.5 },
    { id: 'fog',     n: 'FOG BANK',    d: 'THICK FOG, SHORT SIGHT LINES', weather: 'fog' },
    { id: 'black',   n: 'BLACKOUT',    d: 'NIGHT FIGHTING, USE YOUR LIGHT', weather: 'night' },
    { id: 'storm',   n: 'DOWNPOUR',    d: 'HEAVY RAIN, SLICK GROUND', weather: 'rain' },
    { id: 'supply',  n: 'SUPPLY RUN',  d: 'FEWER ENEMIES, MORE DROPS', enemies: 0.8, drops: 1.7 },
  ],
  words: {
    adj: ['IRON', 'CRIMSON', 'SILENT', 'BROKEN', 'HOLLOW', 'PALE', 'BLACK', 'GREY', 'COLD', 'RUSTED', 'SCARLET', 'LONELY'],
    noun: ['VIPER', 'HAMMER', 'LANTERN', 'WIDOW', 'COMPASS', 'HARVEST', 'TIDE', 'ANVIL', 'FALCON', 'ORCHARD', 'DAGGER', 'MERIDIAN'],
  },
  names: { operation: 'OP ', daily: 'DAILY ' },
};
const PERKS = {                           // per = effect per stack
  vitality:  { n: 'VITALITY',    d: '+20% MAX HEALTH',                         per: 0.2,  max: 3 },
  firepower: { n: 'HARD HITTER', d: '+15% BULLET DAMAGE',                      per: 0.15, max: 3 },
  quick:     { n: 'QUICK HANDS', d: '-20% RELOAD TIME',                        per: 0.2,  max: 2 },
  steady:    { n: 'STEADY AIM',  d: '-20% RECOIL BUILD-UP',                    per: 0.2,  max: 2 },
  sprint:    { n: 'LIGHT FEET',  d: '+8% MOVE SPEED',                          per: 0.08, max: 3 },
  bandolier: { n: 'BANDOLIER',   d: '+2 GRENADES AND A HIGHER CARRY CAP',      per: 2,    max: 2 },
  plating:   { n: 'PLATING',     d: 'START EACH STAGE WITH +25 ARMOR',         per: 25,   max: 2 },
  second:    { n: 'SECOND WIND', d: '+1 RESPAWN FOR THE REST OF THE RUN',      per: 1,    max: 2 },
  medic:     { n: 'FIELD MEDIC', d: 'HEAL MORE BETWEEN STAGES, REGEN SOONER',  per: 0.15, max: 2 },
  scav:      { n: 'SCAVENGER',   d: 'AMMO DROPS GIVE +50%',                    per: 0.5,  max: 2 },
};
