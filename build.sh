#!/usr/bin/env bash
# Rebuild all art in Aseprite, then pack it into the single-file game.
set -e
cd "$(dirname "$0")"
A="${ASEPRITE:-$LOCALAPPDATA/Programs/Aseprite/aseprite.exe}"
"$A" -b --script-param out=art/out --script art/rig.lua
"$A" -b --script-param out=art/out --script art/env.lua
for n in player enemy boss; do
  "$A" -b art/out/$n.aseprite --sheet art/out/${n}_sheet.png --sheet-columns 16 >/dev/null
done
python build.py
