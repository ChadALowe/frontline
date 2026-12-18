#!/usr/bin/env bash
# Rebuild all art in Aseprite, then pack it into the single-file game.
set -e
cd "$(dirname "$0")"
A="${ASEPRITE:-$LOCALAPPDATA/Programs/Aseprite/aseprite.exe}"
OUT=art/out
"$A" -b --script-param out=$OUT --script art/rig.lua
"$A" -b --script-param out=$OUT --script art/env.lua
"$A" -b --script-param out=$OUT --script art/weapons.lua
"$A" -b --script-param out=$OUT --script art/setpieces.lua
python build.py
