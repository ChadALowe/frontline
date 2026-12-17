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
| S | Crouch / stand |
| C | Go prone |
| J or click | Fire |
| R | Reload |
| M | Mute |
| F | Fullscreen |

**Mobile:** tap to deploy. The game goes fullscreen and locks to landscape where the browser allows it, and shows a rotate prompt in portrait.
Drag the left thumb to move (push far to sprint). The right-hand buttons are FIRE (hold), JUMP, CRCH, PRONE and RLD.
On iPhone, use *Share > Add to Home Screen* for true fullscreen.

## How the art is made

`art/rig.lua` builds every character frame from a jointed puppet:

- two-bone IK keeps the hands on the weapon and the feet planted on the ground
- each limb is a lit capsule whose 3D normal is reduced to a 4-tone material ramp, with inner lines and an outline
- walk cycles advance by distance travelled, so feet never slide

Animations: idle, walk, sprint, crouch, crouch-walk, prone, crawl, stance transitions,
reload (stand, crouch, prone, with a magazine drop), firing recoil, jump, landing and death.
The enemy and the minigun boss come off the same rig.

`art/env.lua` paints the dusk sky, parallax ruins, ground, props and effects.

## Building

Requires Aseprite and Python 3.

```
bash build.sh
```

This runs both Aseprite scripts, exports the sprite sheets and packs everything into `game/index.html`.
Game code lives in `game/src/game.js`. `art/preview.lua` renders contact sheets of chosen frames.
