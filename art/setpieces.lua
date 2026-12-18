-- ============================================================================
--  FRONTLINE - level set pieces, drawn in Aseprite:
--  elevated platforms (steel scaffold + ruined concrete slab), ladders, mines,
--  fuel truck, attack helicopter, demolition plant sites, rope bridge planks.
--    aseprite -b --script-param out=<dir> --script setpieces.lua
--  Writes  setpieces.png (atlas), setpieces.aseprite, setpieces.meta.json
-- ============================================================================
local OUT = app.params.out or "."
local floor, ceil, sin, cos, pi, sqrt, abs = math.floor, math.ceil, math.sin, math.cos, math.pi, math.sqrt, math.abs
local function hex(s)
  local r, g, b = s:match("#(%x%x)(%x%x)(%x%x)")
  return app.pixelColor.rgba(tonumber(r, 16), tonumber(g, 16), tonumber(b, 16), 255)
end
local function R(t) local r = {} for i, s in ipairs(t) do r[i] = hex(s) end return r end
local OUTLINE = hex("#050506")
local RAMP = {
  metal  = R{ "#08090b", "#17191d", "#282b31", "#3d414a", "#5c616c" },
  rust   = R{ "#1a0d06", "#3a1c0c", "#5e2e14", "#82401c", "#a85a2a" },
  wood   = R{ "#150d06", "#2c1b0d", "#472b15", "#66411f", "#855a2e" },
  tan    = R{ "#17140c", "#342d1c", "#544a30", "#766945", "#9a8a5c" },
  conc   = R{ "#14130f", "#2a2822", "#46433a", "#686456", "#8a8574" },
  brick  = R{ "#1a0c09", "#3a1a14", "#5e2a20", "#823a2c", "#a64c3a" },
  olive  = R{ "#10130b", "#222a16", "#353f22", "#4b5832", "#667646" },
  brass  = R{ "#1a1206", "#3d2c10", "#6a4f1c", "#9a7629", "#c49d3c" },
  red    = R{ "#2a0806", "#5a120d", "#8c1f16", "#b8301f", "#e0482e" },
  orange = R{ "#2a1204", "#6a3008", "#b0560e", "#e07a1c", "#ffa640" },
  yellow = R{ "#2a2204", "#6a5608", "#b09418", "#e0c030", "#fff070" },
  glass  = R{ "#0b1a22", "#173744", "#25596b", "#3f8aa3", "#7fc4d8" },
  black  = R{ "#050506", "#0b0b0d", "#131316", "#1c1c20", "#26262b" },
}
local function newImg(w, h) return Image(w, h, ColorMode.RGB) end
local function px(img, x, y, c) x, y = floor(x), floor(y); if x >= 0 and y >= 0 and x < img.width and y < img.height then img:drawPixel(x, y, c) end end
local function rect(img, x0, y0, x1, y1, c) for y = y0, y1 - 1 do for x = x0, x1 - 1 do px(img, x, y, c) end end end
local function shadeIdx(f, th)
  if th < 1.6 then return f < 0.5 and 4 or 3 end
  if f < 0.24 then return 5 elseif f < 0.55 then return 4 elseif f < 0.8 then return 3 else return 2 end
end
-- vertical-lit block: lit from above, optional left-hand highlight
local function block(img, x0, y0, x1, y1, r, shift)
  local h = y1 - y0
  for y = y0, y1 - 1 do
    local ci = math.max(2, math.min(5, shadeIdx((y - y0) / h, h) - (shift or 0)))
    for x = x0, x1 - 1 do px(img, x, y, r[ci]) end
  end
end
local function disc(img, cx, cy, rad, c) for y = -rad, rad do for x = -rad, rad do if x * x + y * y <= rad * rad + rad * 0.6 then px(img, cx + x, cy + y, c) end end end end
local function alphaOf(c) return app.pixelColor.rgbaA(c) end
local function finish(img)
  local add = {}
  for y = 0, img.height - 1 do for x = 0, img.width - 1 do
    if alphaOf(img:getPixel(x, y)) == 0 then
      local function a(xx, yy) return xx >= 0 and yy >= 0 and xx < img.width and yy < img.height and alphaOf(img:getPixel(xx, yy)) > 0 end
      if a(x - 1, y) or a(x + 1, y) or a(x, y - 1) or a(x, y + 1) then add[#add + 1] = { x, y } end
    end
  end end
  for _, q in ipairs(add) do img:drawPixel(q[1], q[2], OUTLINE) end
end
-- like finish() but only along the top and bottom (for horizontally tiling decks)
local function finishTB(img)
  for x = 0, img.width - 1 do
    for y = 0, img.height - 1 do
      if alphaOf(img:getPixel(x, y)) == 0 then
        local up = y > 0 and alphaOf(img:getPixel(x, y - 1)) > 0
        local dn = y < img.height - 1 and alphaOf(img:getPixel(x, y + 1)) > 0
        if up or dn then img:drawPixel(x, y, OUTLINE) end
      end
    end
  end
end

local items = {}
local function add(name, img) items[#items + 1] = { name = name, img = img } end

-- ------------------------------------------------------------ platforms ----
-- steel scaffold deck: 16 wide tile, 9 tall (1px margin rows hold the outline)
do
  local img = newImg(16, 9)
  for x = 0, 15 do
    px(img, x, 1, RAMP.metal[5]); px(img, x, 2, RAMP.metal[4]); px(img, x, 3, RAMP.metal[3])
    px(img, x, 4, RAMP.metal[2]); px(img, x, 5, RAMP.metal[3]); px(img, x, 6, RAMP.metal[2]); px(img, x, 7, RAMP.metal[1])
  end
  for _, sx in ipairs({ 0, 8 }) do for y = 1, 3 do px(img, sx, y, RAMP.metal[2]) end end         -- plank seams
  for _, rx in ipairs({ 3, 11 }) do px(img, rx, 2, RAMP.metal[5]); px(img, rx, 5, RAMP.metal[4]) end   -- rivets
  for x = 2, 13 do if x % 3 == 0 then px(img, x, 6, RAMP.rust[3]) end end                       -- rust streaks
  finishTB(img); add("plat_scaf_top", img)
end
-- scaffold legs: tile that repeats downwards (posts + cross brace)
do
  local img = newImg(8, 12)
  for y = 0, 11 do
    px(img, 1, y, RAMP.metal[4]); px(img, 2, y, RAMP.metal[3]); px(img, 5, y, RAMP.metal[3]); px(img, 6, y, RAMP.metal[2])
    px(img, 0, y, OUTLINE); px(img, 3, y, RAMP.metal[1]); px(img, 4, y, RAMP.metal[1]); px(img, 7, y, OUTLINE)
  end
  for i = 0, 11 do
    local x = 3 + floor(i / 12 * 2.0 + 0.5) - 1
    local bx = 2 + floor(i * 3 / 11 + 0.5)
    px(img, bx, i, RAMP.metal[2]); px(img, 7 - bx, i, RAMP.metal[2])
  end
  add("plat_scaf_leg", img)
end
-- ruined concrete slab deck (16x10): cracked top, hanging rebar, jagged underside
do
  local img = newImg(16, 10)
  local jag = { 0, 1, 1, 2, 1, 0, 1, 2, 2, 1, 0, 1, 2, 1, 1, 0 }
  for x = 0, 15 do
    px(img, x, 1, RAMP.conc[5]); px(img, x, 2, RAMP.conc[4]); px(img, x, 3, RAMP.conc[4])
    px(img, x, 4, RAMP.conc[3]); px(img, x, 5, RAMP.conc[3]); px(img, x, 6, RAMP.conc[2])
    for y = 7, 7 + jag[x + 1] do px(img, x, y, y == 7 and RAMP.conc[2] or RAMP.conc[1]) end
  end
  for _, cx in ipairs({ 4, 12 }) do px(img, cx, 2, RAMP.conc[1]); px(img, cx, 3, RAMP.conc[2]); px(img, cx + 1, 4, RAMP.conc[1]) end
  px(img, 7, 8, RAMP.rust[4]); px(img, 7, 9, RAMP.rust[3]); px(img, 8, 9, RAMP.rust[2])        -- rebar
  finishTB(img); add("plat_slab_top", img)
end
-- brick pillars for the slab (repeats downwards)
do
  local img = newImg(10, 12)
  for y = 0, 11 do
    local row = floor(y / 3)
    for x = 1, 8 do
      local bx = (x + (row % 2) * 2) % 5
      local mortar = (y % 3 == 2) or bx == 0
      px(img, x, y, mortar and RAMP.brick[1] or RAMP.brick[(x < 4) and 4 or 3])
      if not mortar and (x + y) % 7 == 0 then px(img, x, y, RAMP.brick[2]) end
    end
    px(img, 0, y, OUTLINE); px(img, 9, y, OUTLINE)
  end
  add("plat_slab_leg", img)
end
-- ladder: repeats downwards
do
  local img = newImg(10, 8)
  for y = 0, 7 do
    px(img, 0, y, OUTLINE); px(img, 9, y, OUTLINE)
    px(img, 1, y, RAMP.metal[4]); px(img, 2, y, RAMP.metal[2])
    px(img, 7, y, RAMP.metal[4]); px(img, 8, y, RAMP.metal[2])
  end
  for x = 3, 6 do px(img, x, 3, RAMP.metal[5]); px(img, x, 4, RAMP.metal[2]); px(img, x, 2, OUTLINE) ; px(img, x, 5, OUTLINE) end
  add("ladder", img)
end

-- ----------------------------------------------------------------- mines ----
for f = 0, 1 do
  local img = newImg(11, 7)
  block(img, 3, 2, 8, 3, RAMP.olive, 0); block(img, 2, 3, 9, 4, RAMP.olive, 0); block(img, 1, 4, 10, 6, RAMP.olive, 1)
  px(img, 5, 2, f == 0 and RAMP.red[5] or RAMP.red[2])
  px(img, 3, 4, RAMP.olive[5]); px(img, 6, 3, RAMP.olive[5])
  finish(img); add("mine_" .. f, img)
end
-- warning sign on a stake
do
  local img = newImg(16, 24)
  rect(img, 7, 11, 9, 24, RAMP.wood[3]); rect(img, 7, 11, 8, 24, RAMP.wood[4])
  for y = 0, 9 do
    local half = floor(y * 0.75) + 1
    for x = 8 - half, 7 + half do px(img, x, y + 1, (x == 8 - half or x == 7 + half or y == 9) and RAMP.black[2] or RAMP.yellow[y < 4 and 5 or 4]) end
  end
  px(img, 7, 4, RAMP.black[2]); px(img, 8, 4, RAMP.black[2]); px(img, 7, 5, RAMP.black[2]); px(img, 8, 5, RAMP.black[2]); px(img, 7, 7, RAMP.black[2]); px(img, 8, 7, RAMP.black[2])
  finish(img); add("minesign", img)
end

-- ----------------------------------------------------------- fuel truck ----
do
  local W, H = 66, 32
  local img = newImg(W, H)
  rect(img, 1, 24, 63, 27, RAMP.metal[2])                                   -- chassis
  block(img, 4, 6, 44, 23, RAMP.olive, 0)                                   -- tank
  for _, bx in ipairs({ 14, 30 }) do block(img, bx, 6, bx + 2, 23, RAMP.metal, 0) end
  block(img, 19, 3, 27, 6, RAMP.metal, 0)                                   -- hatch
  px(img, 23, 2, RAMP.metal[5]); px(img, 22, 2, RAMP.metal[4])
  for x = 5, 43 do px(img, x, 15, RAMP.orange[(x % 6 < 3) and 4 or 3]) ; px(img, x, 16, RAMP.black[3]) end   -- hazard band
  for y = 9, 13 do px(img, 8 + (y - 9) % 2, y, RAMP.red[4]) end             -- flame icon
  px(img, 9, 8, RAMP.red[5]); px(img, 9, 9, RAMP.orange[5]); px(img, 8, 10, RAMP.red[4]); px(img, 10, 10, RAMP.red[3]); px(img, 9, 11, RAMP.orange[4])
  block(img, 46, 9, 60, 24, RAMP.olive, 0)                                  -- cab
  block(img, 60, 16, 65, 24, RAMP.olive, 1)                                 -- hood
  rect(img, 51, 11, 59, 17, RAMP.glass[3]); rect(img, 51, 11, 59, 12, RAMP.glass[5]); rect(img, 55, 11, 56, 17, RAMP.glass[2])
  rect(img, 62, 22, 66, 24, RAMP.metal[3]); px(img, 64, 18, RAMP.yellow[5])  -- bumper + lamp
  rect(img, 46, 22, 47, 24, RAMP.red[3])
  for _, wx in ipairs({ 12, 24, 52 }) do disc(img, wx, 27, 5, RAMP.black[2]); disc(img, wx, 27, 3, RAMP.black[4]); disc(img, wx, 27, 1, RAMP.metal[4]) end
  finish(img); add("truck", img)
end

-- ----------------------------------------------------------- helicopter ----
for f = 0, 3 do
  local W, H = 96, 40
  local img = newImg(W, H)
  -- tail boom + fin (tail on the right, nose on the left)
  block(img, 52, 16, 90, 21, RAMP.olive, 1)
  block(img, 84, 8, 90, 17, RAMP.olive, 1)
  -- fuselage
  block(img, 20, 11, 58, 29, RAMP.olive, 0)
  block(img, 12, 15, 24, 28, RAMP.olive, 1)                                   -- nose
  rect(img, 13, 17, 25, 24, RAMP.glass[3]); rect(img, 13, 17, 25, 19, RAMP.glass[5]); rect(img, 18, 17, 19, 24, RAMP.glass[2])   -- canopy
  rect(img, 28, 14, 36, 21, RAMP.glass[2])
  rect(img, 40, 25, 56, 26, RAMP.black[3])                                    -- panel line
  rect(img, 33, 29, 35, 30, RAMP.metal[3])
  -- stub wings with rocket pods
  block(img, 38, 27, 54, 29, RAMP.metal, 0)
  block(img, 36, 29, 52, 33, RAMP.olive, 2)
  for i = 0, 3 do px(img, 37 + i * 4, 31, RAMP.black[1]); px(img, 38 + i * 4, 31, RAMP.red[4]) end
  -- skids
  rect(img, 22, 34, 54, 35, RAMP.metal[3]); rect(img, 22, 34, 54, 34, RAMP.metal[4])
  for _, sx in ipairs({ 28, 48 }) do rect(img, sx, 29, sx + 1, 34, RAMP.metal[2]) end
  -- mast + main rotor (blurred, animated by frame)
  rect(img, 38, 5, 42, 11, RAMP.metal[3]); rect(img, 38, 5, 39, 11, RAMP.metal[4])
  for x = 2, 78 do
    local on = ((x + f * 3) % 6) < 4
    if on then px(img, x + 1, 4, RAMP.metal[(x % 12 < 6) and 3 or 2]); if x > 14 and x < 66 then px(img, x + 1, 5, RAMP.black[3]) end end
  end
  -- tail rotor
  disc(img, 91, 14, 4, RAMP.black[3]); disc(img, 91, 14, 2, (f % 2 == 0) and RAMP.metal[3] or RAMP.black[2])
  -- shade belly
  for x = 22, 56 do px(img, x, 28, RAMP.olive[2]) end
  finish(img); add("heli_" .. f, img)
end

-- --------------------------------------------------- demolition plant site ----
do
  local img = newImg(18, 6)
  for x = 0, 17 do for y = 1, 4 do px(img, x, y, ((x + y) % 4 < 2) and RAMP.yellow[4] or RAMP.black[3]) end end
  for x = 0, 17 do px(img, x, 1, ((x % 4) < 2) and RAMP.yellow[5] or RAMP.black[4]) end
  finish(img); add("site_empty", img)
end
for f = 0, 1 do
  local img = newImg(16, 11)
  block(img, 2, 3, 14, 9, RAMP.olive, 0)
  rect(img, 4, 4, 6, 8, RAMP.tan[4]); rect(img, 8, 4, 10, 8, RAMP.tan[4])     -- straps
  rect(img, 11, 4, 13, 6, RAMP.black[4])                                      -- detonator
  px(img, 12, 5, f == 0 and RAMP.red[5] or RAMP.red[2])
  px(img, 13, 2, RAMP.metal[4]); px(img, 14, 1, RAMP.metal[3])                -- wire
  finish(img); add("charge_" .. f, img)
end

-- ---------------------------------------------------------- rope bridge ----
do
  local img = newImg(12, 7)
  for x = 0, 11 do
    px(img, x, 1, RAMP.wood[5]); px(img, x, 2, RAMP.wood[4]); px(img, x, 3, RAMP.wood[3]); px(img, x, 4, RAMP.wood[2]); px(img, x, 5, RAMP.wood[1])
  end
  for _, sx in ipairs({ 0, 6 }) do for y = 1, 4 do px(img, sx, y, RAMP.wood[1]) end end
  px(img, 3, 2, RAMP.metal[4]); px(img, 9, 2, RAMP.metal[4])
  finishTB(img); add("bridge_plank", img)
end
do
  local img = newImg(6, 18)
  block(img, 1, 0, 5, 18, RAMP.wood, 0)
  rect(img, 1, 2, 5, 3, RAMP.tan[4])
  finish(img); add("bridge_post", img)
end

-- --------------------------------------------------------------- pack ----
local AW = 384
local x, y, rowH = 1, 1, 0
local place = {}
for _, it in ipairs(items) do
  local w, h = it.img.width, it.img.height
  if x + w + 1 > AW then x = 1; y = y + rowH + 1; rowH = 0 end
  place[it.name] = { x = x, y = y, w = w, h = h }
  x = x + w + 1; rowH = math.max(rowH, h)
end
local AH = y + rowH + 2
local atlas = newImg(AW, AH)
for _, it in ipairs(items) do atlas:drawImage(it.img, Point(place[it.name].x, place[it.name].y)) end
local spr = Sprite(AW, AH, ColorMode.RGB)
spr.cels[1].image = atlas
spr.layers[1].name = "setpieces"
spr:saveAs(OUT .. "/setpieces.aseprite")
spr:saveCopyAs(OUT .. "/setpieces.png")

local o = {}
for k, v in pairs(place) do o[#o + 1] = string.format('"%s":{"x":%d,"y":%d,"w":%d,"h":%d}', k, v.x, v.y, v.w, v.h) end
table.sort(o)
local f = io.open(OUT .. "/setpieces.meta.json", "w")
f:write('{"items":{' .. table.concat(o, ",") .. '}}'); f:close()
