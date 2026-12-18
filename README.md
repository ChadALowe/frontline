# FRONTLINE

A side-scrolling infantry shooter with realistic, rotoscope-style motion in crisp pixel art.
Every sprite, background, prop and effect is generated inside **Aseprite** by Lua scripts.

**Play:** open `game/index.html` in a browser. It's a single self-contained file that works offline.

## Controls

| Key | Action |
|---|---|
| A / D | Move |
| Shift | Sprint |
| Space | Jump |
| S | Crouch / stand (while sprinting: slide) |
| C | Go prone |
| J or click | Fire |
| R | Reload |
| Q | Swap primary / secondary |
| G | Hold to charge and aim the grenade arc, release to throw (tap = short lob) |
| F | Climb into a jeep or tank you are standing next to / jump out; elsewhere, hop up onto the far road (and back down) where there is one |
| V | Call an airstrike (earned with kills and from supply drops) |
| E | Peek: crouched behind cover you duck down; hold E to rise and aim over it. Firing while ducked blind-fires over the top (you stay hidden, but the shots go wild). Prone, firing still rises you |
| B | Hold to steady your breath (stops sway, only while still) |
| Tab | Field gear (change attachments mid-mission) |
| Esc / P | Pause menu: volume, shake, reticle, hints, slow motion, key remapping, restart |
| M | Mute |
| F | Fullscreen |

**Mobile:** tap to open the loadout screen, then DEPLOY. The game goes fullscreen and locks to landscape where the browser allows it, and shows a rotate prompt in portrait.
Drag the left thumb to move (push far to sprint). The right-hand buttons are FIRE (hold), JUMP, CRCH, PRONE, RLD, NADE (hold to aim, release to throw) and SWAP; GEAR (top-left) opens the gunsmith.
On iPhone, use *Share > Add to Home Screen* for true fullscreen.

## Weapons and loadout

Choose a **primary** and **secondary** from 12 weapons before every mission, plus armor (light / standard / heavy) and grenades.

**Vehicles and war:** park-side jeeps (mounted MG, run infantry down) and tanks (cannon on fire, coax MG on the grenade key) appear along the route, and the camera pulls back while you drive. Enemy armour arrives as tanks, APCs that drop a squad off the back ramp, troop helicopters that rope soldiers down, and tanks on the far road that lob shells and can only be reached with blasts. Two-storey buildings and armoured trains give you floors and roofs to fight across. Earth hills rise and fall under you, tilt the vehicles and stop bullets. Some stretches have a raised far road you can hop up onto: no cover there, but your rounds reach the armour on it. Convoy objectives send fuel trucks through with an APC escort; any that get past circle back. A squadmate follows you and returns fire; supply drops parachute in health, ammo and airstrikes. The final stage can end against the commander, a heavy tank or a gunship. Behind it all the battle carries on: artillery on the horizon, tracer fire, flares, far-off squads, jets, incoming shells with a whistle, and radio chatter. Vehicle art lives in `art/setpieces.lua`; tuning in `game/src/vehicles.js`, `support.js` and `warfx.js`.

**Grenades:** explosion shake and sound scale with distance (muffled and delayed when far, a crack and ringing ears when very close). standing soldiers run from a grenade that lands near them, and some carry one of their own and lob it over cover at a player hiding behind a crate (a "GRENADE!" warning and a ground ring show where it lands). the boss's grenades show a red ring on the ground where they will go off, filling in as the fuse burns. the grenade leaves your hand a split second after you release the key. The blast is measured in 2D (jumping clear of it works), crates and barricades absorb most of it, and your own grenade can hurt you at half strength. All tuning lives in the `GRENADE` block in `game/src/weapons.js`.
Every weapon takes attachments, and each one changes both the stats and how the gun looks on the soldier:

| Slot | Options |
|---|---|
| Muzzle | suppressor (silent, no flash, no alert), flash hider, compensator, muzzle brake |
| Optic | red dot, holo, ACOG 4x, 6x scope, 10x sniper scope (optics also push the camera further ahead) |
| Underbarrel | vertical grip, angled grip, bipod (big bonus when crouched or prone) |
| Rail | laser sight (visible beam), tactical light (lights the area ahead) |
| Magazine | standard, extended, fast, drum (what's allowed depends on the weapon) |

Weapons: M4A1, AK-47, G3, MP5, VECTOR, P90, M870 and AA-12 shotguns, M249 SAW, M24, M14 and M82 (pierces).
Headshots do double damage. Unsuppressed fire wakes nearby enemies.

## Mission, enemies and systems

All of this is code-only and tuned from named keys in `game/src/config.js` (and `weapons.js` for grenades); `game/src/systems.js` holds the logic.

- **Mission flow:** six objectives (advance, clear the roadblock, defend the radio, clear the compound, reach the arena, destroy the boss) with gates that hold you until each zone is done, checkpoints after each objective, and limited respawns.
- **Enemy types:** rifleman, armored (head shots matter), rusher (melee), flanker (comes in behind you) and sniper (laser tell, then a heavy shot, so keep moving or get low). They take cover, suppress, shout for help and react to grenades.
- **Boss:** three phases with telegraphed slam and charge attacks, a stagger window when you burst it down, and reinforcements.
- **Combat feel:** hit markers, kill-streak banners, slow motion on headshot-streaks, grenade multi-kills and the boss kill, recoil build-up, sway and breath hold, near-miss suppression, and cover from crouching or prone behind crates and sandbags.
- **Gun feel:** the weapon sprite kicks back along the barrel on every shot, a brighter muzzle light, a brief freeze-frame on kills, headshots and big-bore hits, bullets shove soldiers back (armor resists), and the reticle widens with recoil and turns green while you hold your breath.
- **Cover:** crouched or prone behind a low wall you stay hunkered (green shield icon, smaller hitbox); firing or holding E rises you over it (amber icon). Bullets chip crates, spray sand from sandbags, spark off barrels and leave dents. Camp in one spot of cover too long and the enemy flushes you out with a flanker and grenades.
- **World:** explosive barrels that chain, breakable crates, armor plates, damage boost and matched-ammo pickups, a slide, and weather (clear, rain, fog, night) that rotates automatically or can be fixed on the gear screen.
- **Progression:** difficulty (easy, normal, hard, veteran with no regen or respawns), a scored end screen with a grade, career stats, and weapons, armor and grenades unlocked by lifetime kills. Settings, key bindings and profile persist in `localStorage`.

## Operation and daily modes

Pick a **MODE** on the gear screen's GEAR tab (default CLASSIC, the hand-built Duskfall mission).

- **OPERATION:** a random four-stage run built from a seed (shown on the stage and end screens). Each stage has its own layout, 3-4 objectives (clear, defend the radio, or destroy the marked supply caches), cover, enemy mix and flanker timing, and the later stages add a mutator such as AMBUSH, IRON LINE, SNIPER ALLEY, POWDER KEG, FOG BANK, BLACKOUT, DOWNPOUR or SUPPLY RUN. Enemies get tougher each stage. Health, ammo, grenades, armor and respawns carry over (with a partial refill) and you pick one of three **upgrades** after every stage: vitality, hard hitter, quick hands, steady aim, light feet, bandolier, plating, second wind, field medic or scavenger. The final stage ends at the commander. Die with no respawns left and the run is over.
- **DAILY:** one generated mission with a boss. The layout is the same for everyone on a given date, and your best score for the day is kept locally.

Everything about generation, scaling, mutators and perks is a named key in `OPERATION` / `PERKS` in `game/src/config.js`; the generator and run logic are in `game/src/operation.js`.

## How the art is made

`art/rig.lua` builds every character frame from a jointed puppet:

- two-bone IK keeps the hands on the weapon and the feet planted on the ground
- each limb is a lit capsule whose 3D normal is reduced to a 4-tone material ramp, with inner lines and an outline
- walk cycles advance by distance travelled, so feet never slide

Animations: idle, walk, sprint, crouch, crouch-walk, prone, crawl, stance transitions,
reload (stand, crouch, prone, with a magazine drop), firing recoil, jump, landing and death.
The enemy and the minigun boss come off the same rig.

`art/weapons.lua` draws every gun, optic, muzzle device, grip, rail accessory and magazine as its own sprite.
The soldiers are drawn weaponless on two layers (body, and head + near arm), and the game composes the chosen gun between them, so any combination shows up on the character.

`art/env.lua` paints the dusk sky, parallax ruins, ground, props and effects.

## Building

Requires Aseprite and Python 3.

```
bash build.sh
```

This runs both Aseprite scripts, exports the sprite sheets and packs everything into `game/index.html`.
Game code lives in `game/src/` (`weapons.js`, `config.js`, `game.js`, `ui.js`, `systems.js`, `operation.js`, packed in that order). `art/preview.lua` renders contact sheets of chosen frames.
