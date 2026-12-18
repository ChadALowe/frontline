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

-- ------------------------------------------------- scaled drawing environment ----
-- The older vehicle code was drawn in a small coordinate space; scaledEnv(K) returns drawing helpers that
-- multiply every coordinate by K (filling gaps so lines stay continuous) and add a weathering pass, so the
-- vehicles end up proportionate to the 50px soldier (about 28px per metre).
local function lerpc(c, r2, g2, b2, k)
  local r, g, b = app.pixelColor.rgbaR(c), app.pixelColor.rgbaG(c), app.pixelColor.rgbaB(c)
  return app.pixelColor.rgba(floor(r + (r2 - r) * k), floor(g + (g2 - g) * k), floor(b + (b2 - b) * k), 255)
end
local function polish(img)
  local W, H, out = img.width, img.height, {}
  for y = 0, H - 1 do for x = 0, W - 1 do
    local c = img:getPixel(x, y)
    if alphaOf(c) > 0 then
      local up = y > 0 and alphaOf(img:getPixel(x, y - 1)) > 0
      local dn = y < H - 1 and alphaOf(img:getPixel(x, y + 1)) > 0
      local h = ((x * 73856093) ~ (y * 19349663)) % 1000
      local n = c
      if not up then n = lerpc(n, 255, 255, 235, 0.20) end
      if not dn then n = lerpc(n, 0, 0, 0, 0.30) end
      if h < 10 then n = lerpc(n, 0, 0, 0, 0.18) elseif h < 17 then n = lerpc(n, 255, 255, 230, 0.12) end
      if y > H * 0.84 and h % 7 < 2 and not ((y == H - 1)) then n = lerpc(n, 112, 92, 60, 0.30) end
      out[#out + 1] = { x, y, n }
    end
  end end
  for _, q in ipairs(out) do img:drawPixel(q[1], q[2], q[3]) end
end
local function scaledEnv(K)
  local function sx(v) return floor(v * K + 0.5) end
  local function nImg(w, h) return Image(sx(w), sx(h), ColorMode.RGB) end
  local function sp(img, x, y, c)
    local x0, y0 = sx(x), sx(y); local x1, y1 = math.max(sx(x + 1), x0 + 1), math.max(sx(y + 1), y0 + 1)
    for yy = y0, y1 - 1 do for xx = x0, x1 - 1 do px(img, xx, yy, c) end end
  end
  local function sr(img, x0, y0, x1, y1, c)
    local X0, Y0 = sx(x0), sx(y0); rect(img, X0, Y0, math.max(sx(x1), X0 + 1), math.max(sx(y1), Y0 + 1), c)
  end
  local function sb(img, x0, y0, x1, y1, r, shift)
    local X0, Y0 = sx(x0), sx(y0); block(img, X0, Y0, math.max(sx(x1), X0 + 1), math.max(sx(y1), Y0 + 1), r, shift)
  end
  local function sd(img, cx, cy, rad, c) disc(img, sx(cx), sx(cy), math.max(1, sx(rad)), c) end
  local function sf(img) polish(img); finish(img) end
  local function wheel(img, cx, cy, r, f)
    local X, Y, Rr = sx(cx), sx(cy), math.max(3, sx(r))
    disc(img, X, Y, Rr, RAMP.black[2]); disc(img, X, Y, Rr - 2, RAMP.black[3])
    for k = 0, 15 do local a = k * pi / 8 + f * pi / 16; if k % 2 == 0 then px(img, X + cos(a) * (Rr - 0.5), Y + sin(a) * (Rr - 0.5), RAMP.black[1]) end end   -- tread lugs
    disc(img, X, Y, math.max(1, Rr // 2), RAMP.metal[3]); disc(img, X, Y, math.max(1, Rr // 4), RAMP.metal[5])
    for k = 0, 4 do local a = k * 2 * pi / 5 + f * pi / 6; px(img, X + cos(a) * (Rr // 2 + 0.4), Y + sin(a) * (Rr // 2 + 0.4), RAMP.black[2]) end
  end
  return nImg, sp, sr, sb, sd, sf, wheel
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

do
  local newImg, px, rect, block, disc, finish, wheelSpokes = scaledEnv(1.8)
-- ----------------------------------------------------------- fuel truck ----
for f = 0, 2 do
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
  for _, wx in ipairs({ 12, 24, 52 }) do rect(img, wx - 6, 21, wx + 6, 22, RAMP.black[2]); wheelSpokes(img, wx, 27, 5, f) end   -- mudguards + wheels
  finish(img); add(f == 2 and "truck" or ("etruck_" .. f), img)
end


end

do
  local newImg, px, rect, block, disc, finish, wheelSpokes = scaledEnv(1.8)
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

do
  local newImg, px, rect, block, disc, finish, wheelSpokes = scaledEnv(1.6)
-- jeep ------------------------------------------------------------------
for f = 0, 1 do
  local W, H = 60, 32
  local img = newImg(W, H)
  block(img, 5, 15, 55, 23, RAMP.olive, 0)                                   -- tub
  block(img, 38, 12, 57, 20, RAMP.olive, 1)                                  -- hood
  rect(img, 40, 12, 56, 13, RAMP.olive[5])
  rect(img, 6, 21, 54, 24, RAMP.metal[2])                                    -- sill
  for x = 8, 12 do px(img, x, 17, RAMP.black[2]) end                         -- vents
  rect(img, 33, 6, 35, 15, RAMP.metal[3]); rect(img, 33, 6, 40, 7, RAMP.metal[3]); rect(img, 35, 8, 39, 14, RAMP.glass[3]) ; rect(img, 35, 8, 39, 9, RAMP.glass[5])  -- windshield
  block(img, 17, 9, 31, 16, RAMP.olive, 2)                                   -- seat back
  rect(img, 4, 13, 8, 16, RAMP.metal[3]); rect(img, 4, 7, 6, 13, RAMP.metal[3])   -- rear rollbar post
  rect(img, 4, 6, 20, 7, RAMP.metal[3])                                      -- rollbar
  block(img, 56, 15, 59, 22, RAMP.metal, 1); px(img, 58, 16, RAMP.yellow[5]) -- bumper + lamp
  rect(img, 1, 17, 6, 22, RAMP.black[3]); rect(img, 2, 18, 5, 21, RAMP.black[2])   -- spare
  rect(img, 22, 17, 30, 18, RAMP.red[3]); px(img, 26, 18, RAMP.yellow[4])        -- number plate hint
  wheelSpokes(img, 14, 25, 6, f); wheelSpokes(img, 46, 25, 6, f)
  finish(img); add("jeep_" .. f, img)
end
do  -- mounted machine gun (pivot at its left end)
  local img = newImg(22, 8)
  rect(img, 0, 3, 4, 7, RAMP.metal[2]); rect(img, 3, 2, 12, 5, RAMP.metal[3]); rect(img, 3, 2, 12, 2, RAMP.metal[5])
  rect(img, 12, 3, 21, 4, RAMP.metal[4]); rect(img, 12, 3, 21, 3, RAMP.metal[5]); rect(img, 19, 2, 21, 5, RAMP.metal[2])
  rect(img, 5, 5, 8, 7, RAMP.olive[3])
  finish(img); add("jeep_mg", img)
end
do  -- driver bust (drawn while occupied)
  local img = newImg(10, 11)
  block(img, 2, 5, 8, 11, RAMP.olive, 1)
  rect(img, 3, 2, 7, 6, hex("#c79a74")); rect(img, 3, 5, 7, 6, hex("#a47a58"))
  block(img, 2, 0, 8, 3, RAMP.olive, 0); rect(img, 1, 3, 9, 4, RAMP.olive[2])
  px(img, 6, 4, RAMP.black[1])
  finish(img); add("crew", img)
end

end

do
  local newImg, px, rect, block, disc, finish, wheelSpokes = scaledEnv(1.8)
-- tanks -------------------------------------------------------------------
local function tank(prefix, pal, mark)
  for f = 0, 1 do
    local W, H = 84, 34
    local img = newImg(W, H)
    -- running gear: track belt, return roller, road wheels, drive sprocket + idler
    for x = 3, 80 do for y = 20, 31 do px(img, x, y, RAMP.black[(y == 20 or y == 31) and 2 or 3]) end end
    for x = 4, 79 do if (x + f * 2) % 4 < 2 then px(img, x, 21, RAMP.metal[3]); px(img, x, 30, RAMP.metal[3]) end end
    for _, wx in ipairs({ 14, 24, 34, 44, 54, 64 }) do disc(img, wx, 26, 4, RAMP.metal[2]); disc(img, wx, 26, 2, RAMP.metal[4]); px(img, wx, 26, RAMP.black[2]); px(img, wx - 1, 24, RAMP.metal[5]) end
    disc(img, 6, 25, 5, RAMP.metal[2]); disc(img, 6, 25, 3, RAMP.metal[3]); px(img, 6, 25, RAMP.black[2])         -- idler (rear)
    disc(img, 77, 25, 5, RAMP.metal[2]); disc(img, 77, 25, 3, RAMP.metal[3]); px(img, 77, 25, RAMP.black[2])     -- sprocket (front)
    for k = 0, 7 do local a = k * pi / 4 + f * pi / 8; px(img, 77 + cos(a) * 4, 25 + sin(a) * 4, RAMP.metal[4]) end
    for x = 14, 66, 4 do px(img, x, 21, RAMP.metal[4]) end
    -- side skirt over the upper track
    for sx = 8, 60, 14 do                                                                                -- skirt plates with gaps showing the wheels
      rect(img, sx, 19, sx + 11, 23, pal[2]); rect(img, sx, 19, sx + 11, 19, pal[4]); rect(img, sx, 22, sx + 11, 23, pal[1])
      px(img, sx + 2, 21, pal[4]); px(img, sx + 9, 21, pal[4]); px(img, sx, 21, pal[1]); px(img, sx + 11, 21, pal[1])
    end
    for x = 5, 78, 3 do if (x * 7 + f) % 5 == 0 then px(img, x, 30, RAMP.tan[2]) end end                  -- mud on the tracks
    -- hull: sloped rear plate, flat deck, long glacis
    for y = 11, 19 do
      local xl, xr = 10 - (y - 11) // 2, 66 + (y - 11) * 3 // 2
      local ci = (y == 11) and 5 or (y < 14 and 4 or (y < 17 and 3 or 2))
      for x = xl, xr do px(img, x, y, pal[ci]) end
    end
    for x = 66, 79 do px(img, x, 12 + (x - 66) * 7 // 13, pal[5]) end                                  -- glacis highlight
    rect(img, 12, 14, 62, 15, pal[3]); rect(img, 12, 16, 62, 16, pal[2])                               -- fender step
    -- engine deck grille, exhaust and stowage
    rect(img, 11, 8, 25, 11, RAMP.black[3]); rect(img, 11, 8, 25, 8, RAMP.metal[4])
    for x = 12, 24, 2 do px(img, x, 9, RAMP.black[1]); px(img, x, 10, RAMP.black[2]) end
    rect(img, 7, 12, 10, 16, RAMP.black[2]); px(img, 7, 12, RAMP.metal[4])
    block(img, 56, 8, 66, 11, pal, 1); rect(img, 56, 8, 66, 8, pal[5]); rect(img, 60, 6, 64, 8, pal[3])  -- driver hatch
    rect(img, 33, 9, 36, 11, RAMP.olive[3]); rect(img, 33, 9, 36, 9, RAMP.metal[4])                       -- jerry can
    -- tow cable + rivets + lamp + vision slit
    for x = 12, 60, 3 do px(img, x, 17, RAMP.black[2]) end
    for x = 14, 62, 8 do px(img, x, 12, pal[5]) end
    px(img, 76, 17, RAMP.yellow[5]); px(img, 75, 17, RAMP.yellow[4]); rect(img, 70, 14, 73, 15, RAMP.black[2])
    if mark then for i = 0, 3 do px(img, 44 + i, 17 + i // 2, mark) end end
    finish(img); add(prefix .. "_" .. f, img)
  end
  local t = newImg(30, 15)
  block(t, 3, 4, 27, 13, pal, 0)                                                                         -- turret body
  for i = 0, 3 do rect(t, 3 + i, 3 - i // 2 + 1, 27 - i, 4, pal[4 - (i > 1 and 1 or 0)]) end                -- sloped roof
  rect(t, 3, 4, 27, 4, pal[5]); rect(t, 5, 2, 24, 3, pal[4])
  block(t, 7, 0, 13, 3, pal, 1); rect(t, 8, 1, 12, 2, RAMP.glass[3]); rect(t, 8, 1, 12, 1, RAMP.glass[5])   -- commander cupola
  rect(t, 17, 0, 18, 3, RAMP.metal[3]); px(t, 17, 0, RAMP.metal[5])                                       -- AA mg post
  rect(t, 22, 6, 29, 11, pal[2]); rect(t, 23, 7, 28, 10, RAMP.black[3]); rect(t, 22, 6, 29, 6, pal[4])     -- gun mantlet
  rect(t, 3, 11, 24, 12, pal[2]); for x = 5, 22, 6 do px(t, x, 8, pal[5]); px(t, x, 10, pal[2]) end        -- bustle + rivets
  rect(t, 1, 6, 3, 12, RAMP.black[3]); rect(t, 1, 6, 3, 6, RAMP.metal[4])                                  -- turret rear stowage
  if mark then px(t, 14, 8, mark); px(t, 13, 7, mark); px(t, 15, 7, mark); px(t, 13, 9, mark); px(t, 15, 9, mark) end
  finish(t); add(prefix .. "_turret", t)
  local g = newImg(40, 6)
  rect(g, 0, 1, 40, 5, RAMP.metal[3]); rect(g, 0, 1, 40, 2, RAMP.metal[5]); rect(g, 0, 4, 40, 5, RAMP.metal[2])
  rect(g, 26, 0, 32, 6, RAMP.metal[2]); rect(g, 26, 0, 32, 1, RAMP.metal[4])
  rect(g, 36, 0, 40, 6, RAMP.metal[4]); rect(g, 36, 0, 40, 1, RAMP.metal[5]); rect(g, 38, 2, 40, 4, RAMP.black[2])
  finish(g); add(prefix .. "_gun", g)
end
tank("tankp", RAMP.olive, nil)
tank("tanke", RAMP.metal, RAMP.red[4])

end

do
  local newImg, px, rect, block, disc, finish, wheelSpokes = scaledEnv(1.8)
-- APC ----------------------------------------------------------------------
for f = 0, 1 do
  local W, H = 72, 34
  local img = newImg(W, H)
  -- hull: low sloped roof, steep glacis, angled sides
  for y = 8, 26 do
    local xr = y < 14 and (52 + (y - 8) * 2) or (y < 20 and (64 + (y - 14)) or 70 - (y > 24 and 2 or 0))
    local xl = 4 + (y < 11 and (11 - y) or 0)
    local ci = (y == 8) and 5 or (y < 12 and 4 or (y < 19 and 3 or 2))
    for x = xl, xr do px(img, x, y, RAMP.metal[ci]) end
  end
  rect(img, 6, 9, 52, 9, RAMP.metal[5])
  rect(img, 6, 22, 68, 23, RAMP.metal[1]); rect(img, 6, 21, 68, 21, RAMP.metal[3])            -- lower belt
  for x = 8, 66, 6 do px(img, x, 24, RAMP.metal[4]); px(img, x, 12, RAMP.metal[4]) end         -- bolts
  rect(img, 6, 13, 18, 21, RAMP.metal[2]); rect(img, 7, 14, 17, 20, RAMP.metal[3]); rect(img, 12, 13, 12, 21, RAMP.black[2]); px(img, 15, 17, RAMP.metal[5])  -- rear ramp
  for _, sx in ipairs({ 24, 33, 42 }) do rect(img, sx, 14, sx + 4, 16, RAMP.black[3]); rect(img, sx, 14, sx + 4, 14, RAMP.metal[2]) end  -- firing ports
  rect(img, 58, 15, 64, 17, RAMP.black[3]); rect(img, 59, 15, 63, 15, RAMP.glass[4])           -- driver slit
  rect(img, 48, 5, 51, 8, RAMP.metal[3]); rect(img, 48, 4, 51, 4, RAMP.metal[5])               -- roof hatch
  rect(img, 10, 4, 10, 9, RAMP.metal[4]); px(img, 10, 3, RAMP.red[4])                         -- antenna
  px(img, 69, 20, RAMP.yellow[5]); px(img, 68, 20, RAMP.yellow[4]); rect(img, 64, 18, 66, 19, RAMP.black[2])
  rect(img, 6, 25, 66, 26, RAMP.metal[1])
  for _, wx in ipairs({ 14, 30, 46, 60 }) do disc(img, wx, 27, 7, RAMP.black[1]); wheelSpokes(img, wx, 28, 5, f); for k = -6, 6 do px(img, wx + k, 21 + (abs(k) > 4 and 1 or 0), RAMP.metal[2]) end end
  rect(img, 20, 10, 24, 11, RAMP.metal[2]); rect(img, 36, 10, 44, 11, RAMP.metal[3])                       -- roof panels
  for y = 12, 20 do px(img, 50, y, RAMP.metal[2]) end                                                    -- crew door seam
  rect(img, 50, 17, 52, 17, RAMP.metal[5])
  finish(img); add("apc_" .. f, img)
  if f == 0 then
    local t = newImg(20, 10)
    block(t, 3, 3, 12, 9, RAMP.metal, 0); rect(t, 3, 3, 12, 3, RAMP.metal[5]); rect(t, 12, 4, 19, 6, RAMP.metal[4]); rect(t, 12, 4, 19, 4, RAMP.metal[5]); rect(t, 18, 3, 19, 7, RAMP.metal[2]); rect(t, 5, 1, 9, 3, RAMP.metal[3]); px(t, 7, 5, RAMP.glass[4])
    finish(t); add("apc_turret", t)
  end
end

end

do
  local newImg, px, rect, block, disc, finish, wheelSpokes = scaledEnv(1.8)
-- troop helicopter (faces left like the gunship; tan, open side door) --------
for f = 0, 3 do
  local W, H = 104, 42
  local img = newImg(W, H)
  block(img, 56, 16, 98, 22, RAMP.tan, 1); block(img, 92, 8, 98, 18, RAMP.tan, 1)
  block(img, 18, 10, 64, 30, RAMP.tan, 0); block(img, 10, 15, 24, 29, RAMP.tan, 1)
  rect(img, 11, 17, 24, 25, RAMP.glass[3]); rect(img, 11, 17, 24, 19, RAMP.glass[5]); rect(img, 16, 17, 17, 25, RAMP.glass[2])
  rect(img, 30, 14, 56, 28, RAMP.black[2])                                  -- open cargo door
  rect(img, 31, 15, 55, 17, RAMP.black[3])
  for k = 0, 2 do local hx = 34 + k * 8; rect(img, hx, 20, hx + 4, 28, RAMP.olive[3]); rect(img, hx + 1, 17, hx + 3, 20, hex("#b98c68")); rect(img, hx, 16, hx + 4, 17, RAMP.olive[4]) end
  rect(img, 22, 35, 62, 36, RAMP.metal[3]); for _, sx in ipairs({ 30, 54 }) do rect(img, sx, 30, sx + 1, 35, RAMP.metal[2]) end
  rect(img, 38, 6, 43, 11, RAMP.metal[3])
  for x = 2, 84 do if ((x + f * 3) % 6) < 4 then px(img, x + 1, 5, RAMP.metal[(x % 12 < 6) and 3 or 2]); if x > 14 and x < 72 then px(img, x + 1, 6, RAMP.black[3]) end end end
  disc(img, 99, 14, 4, RAMP.black[3]); disc(img, 99, 14, 2, (f % 2 == 0) and RAMP.metal[3] or RAMP.black[2])
  finish(img); add("theli_" .. f, img)
end

end

-- jet, bomb, airdrop ---------------------------------------------------------
do
  do
  local newImg, px, rect, block, disc, finish = scaledEnv(2)
  local img = newImg(64, 18)
  block(img, 6, 6, 56, 12, RAMP.metal, 0)                                    -- fuselage (faces right)
  for k = 0, 7 do rect(img, 56 + k, 8 + k // 3, 57 + k, 12, RAMP.metal[3]) end
  block(img, 22, 11, 42, 14, RAMP.metal, 1); block(img, 8, 1, 16, 7, RAMP.metal, 1); block(img, 12, 12, 22, 14, RAMP.metal, 2)
  rect(img, 44, 5, 52, 7, RAMP.glass[3]); rect(img, 3, 8, 7, 10, RAMP.orange[4]); rect(img, 0, 8, 3, 10, RAMP.yellow[5])
  finish(img); add("jet", img)
  end
  local b = newImg(7, 14)
  block(b, 1, 3, 6, 13, RAMP.olive, 0); rect(b, 2, 0, 5, 3, RAMP.metal[3]); rect(b, 1, 6, 6, 7, RAMP.yellow[4])
  finish(b); add("bomb", b)
  local c = newImg(18, 16)
  block(c, 1, 4, 17, 15, RAMP.wood, 0); rect(c, 1, 8, 17, 9, RAMP.wood[2]); rect(c, 8, 4, 10, 15, RAMP.red[3]); rect(c, 6, 9, 12, 11, RAMP.red[4]); rect(c, 8, 7, 10, 13, RAMP.yellow[4])
  rect(c, 6, 9, 12, 11, RAMP.red[3]); rect(c, 8, 8, 10, 12, RAMP.yellow[5])
  finish(c); add("airdrop", c)
  local p = newImg(30, 16)
  for x = 0, 29 do local h = floor(7 * sin(x / 29 * pi) + 0.5); for y = 8 - h, 8 do px(p, x, y, RAMP.tan[(x // 5) % 2 == 0 and 4 or 3]) end end
  for _, x in ipairs({ 1, 9, 15, 20, 28 }) do for y = 9, 15 do px(p, x + (15 - y) // 8 * (x < 15 and 1 or -1), y, RAMP.black[4]) end end
  finish(p); add("chute", p)
end
do
  local newImg, px, rect, block, disc, finish, wheelSpokes = scaledEnv(1.9)
-- train ----------------------------------------------------------------------
do
  local img = newImg(100, 44)                                               -- locomotive (faces right)
  block(img, 4, 10, 62, 34, RAMP.black, 0); rect(img, 4, 10, 62, 11, RAMP.metal[3])
  block(img, 62, 4, 96, 34, RAMP.black, 1); rect(img, 62, 4, 96, 5, RAMP.metal[4])
  rect(img, 66, 12, 80, 22, RAMP.glass[2]); rect(img, 66, 12, 80, 13, RAMP.glass[4]); rect(img, 72, 12, 73, 22, RAMP.black[2])
  rect(img, 6, 2, 12, 10, RAMP.black[3]); rect(img, 4, 0, 14, 3, RAMP.black[4]); rect(img, 92, 8, 96, 14, RAMP.red[3])
  rect(img, 4, 20, 62, 22, RAMP.red[3]); rect(img, 4, 20, 62, 20, RAMP.red[4])
  rect(img, 90, 24, 100, 34, RAMP.metal[3]); for k = 0, 5 do rect(img, 90 + k, 28 + k, 100, 34, RAMP.metal[2]) end   -- cowcatcher
  for _, wx in ipairs({ 16, 28, 40, 58, 78 }) do disc(img, wx, 36, wx == 58 and 5 or 6, RAMP.black[2]); disc(img, wx, 36, 3, RAMP.metal[3]); px(img, wx, 36, RAMP.red[4]) end
  rect(img, 14, 36, 80, 37, RAMP.metal[3])
  px(img, 98, 20, RAMP.yellow[5])
  finish(img); add("loco", img)
  local car = newImg(88, 38)                                                -- armoured boxcar
  block(car, 2, 4, 86, 31, RAMP.rust, 1); rect(car, 2, 4, 86, 5, RAMP.rust[5])
  for x = 6, 82, 7 do rect(car, x, 6, x + 1, 30, RAMP.rust[2]) end
  rect(car, 36, 8, 52, 29, RAMP.rust[2]); rect(car, 37, 9, 51, 28, RAMP.rust[3]); rect(car, 43, 9, 44, 28, RAMP.black[2])
  rect(car, 10, 10, 22, 14, RAMP.black[2]); rect(car, 62, 10, 76, 14, RAMP.black[2])     -- loopholes
  for _, wx in ipairs({ 12, 22, 66, 76 }) do disc(car, wx, 34, 4, RAMP.black[2]); disc(car, wx, 34, 2, RAMP.metal[3]) end
  rect(car, 8, 35, 80, 36, RAMP.metal[3])
  finish(car); add("railcar", car)
  local fl = newImg(88, 28)                                                 -- flatcar with cargo crates
  rect(fl, 2, 18, 86, 22, RAMP.metal[2]); rect(fl, 2, 18, 86, 18, RAMP.metal[4])
  block(fl, 8, 4, 30, 18, RAMP.wood, 0); rect(fl, 8, 10, 30, 11, RAMP.wood[2]); rect(fl, 18, 4, 20, 18, RAMP.wood[2])
  block(fl, 36, 8, 52, 18, RAMP.olive, 0); rect(fl, 36, 12, 52, 13, RAMP.olive[2])
  block(fl, 58, 2, 82, 18, RAMP.wood, 1); rect(fl, 58, 9, 82, 10, RAMP.wood[2]); rect(fl, 68, 2, 70, 18, RAMP.wood[2])
  for _, wx in ipairs({ 14, 24, 64, 74 }) do disc(fl, wx, 24, 4, RAMP.black[2]); disc(fl, wx, 24, 2, RAMP.metal[3]) end
  finish(fl); add("flatcar", fl)
end

end

do
  local rl = newImg(16, 6)
  rect(rl, 0, 0, 16, 1, RAMP.metal[4]); rect(rl, 0, 1, 16, 2, RAMP.metal[2])
  for x = 1, 15, 5 do rect(rl, x, 2, x + 3, 5, RAMP.wood[3]); rect(rl, x, 2, x + 3, 3, RAMP.wood[4]) end
  add("rail", rl)
end

-- buildings: two-storey cutaway, drawn at the soldiers' scale (a storey is about 1.2 soldier heights) --
do
  local W, H = 160, 150
  local img = newImg(W, H)
  local floorY, roofY = 76, 4
  -- back wall: plaster over brick, lit from the left, with damage
  for y = roofY + 10, H - 1 do for x = 8, W - 9 do
    local brick = ((y // 4) % 2 == 0) and (x % 10 == 0) or ((y // 4) % 2 == 1) and (x % 10 == 5) or (y % 4 == 0)
    local c = brick and RAMP.conc[2] or RAMP.conc[3]
    if ((x * 7 + y * 13) % 53) == 0 then c = RAMP.conc[4] end
    px(img, x, y, c)
  end end
  for _, hole in ipairs({ { 40, 40, 9 }, { 118, 112, 7 }, { 92, 30, 5 } }) do                     -- shell holes showing bricks
    disc(img, hole[1], hole[2], hole[3], RAMP.brick[2]); disc(img, hole[1], hole[2], hole[3] - 2, RAMP.brick[3])
    for k = 0, hole[3] * 3 do local a = k * 0.9; px(img, hole[1] + cos(a) * (hole[3] - 1), hole[2] + sin(a) * (hole[3] - 1), RAMP.brick[4]) end
  end
  -- windows in the back wall with a dim glow
  for _, wx in ipairs({ 22, 66, 112 }) do for _, wy in ipairs({ 24, 96 }) do
    rect(img, wx, wy, wx + 22, wy + 30, RAMP.black[2]); rect(img, wx + 2, wy + 2, wx + 20, wy + 28, RAMP.glass[1])
    rect(img, wx + 2, wy + 2, wx + 20, wy + 10, hex("#3a3424")); rect(img, wx + 10, wy + 2, wx + 12, wy + 28, RAMP.black[2]); rect(img, wx + 2, wy + 14, wx + 20, wy + 16, RAMP.black[2])
    rect(img, wx - 1, wy + 30, wx + 23, wy + 32, RAMP.conc[4])
  end end
  -- side walls (thick brick piers)
  for _, sx in ipairs({ 0, W - 9 }) do
    for y = roofY + 4, H - 1 do for x = sx, sx + 8 do
      local c = ((y // 3) % 2 == 0 and x % 4 == 0) or y % 3 == 0 and RAMP.brick[2] or RAMP.brick[sx == 0 and 4 or 3]
      px(img, x, y, c)
    end end
    rect(img, sx + (sx == 0 and 8 or 0), roofY + 4, sx + (sx == 0 and 9 or 1), H, RAMP.black[2])
  end
  -- broken front wall stubs (cutaway edge)
  for y = H - 18, H - 1 do for x = 9, 9 + (H - y) // 3 do px(img, x, y, RAMP.brick[3]) end end
  for y = H - 26, H - 1 do for x = W - 10 - (H - y) // 4, W - 10 do px(img, x, y, RAMP.brick[3]) end end
  -- upper floor slab with beams, roof slab with parapet and sandbag nest
  block(img, 4, floorY, W - 4, floorY + 7, RAMP.conc, 0); rect(img, 4, floorY, W - 4, floorY + 1, RAMP.conc[5])
  for x = 14, W - 14, 18 do rect(img, x, floorY + 7, x + 4, floorY + 10, RAMP.conc[2]) end
  rect(img, 4, floorY + 7, W - 4, floorY + 8, RAMP.black[2])
  block(img, 0, roofY, W, roofY + 10, RAMP.conc, 1); rect(img, 0, roofY, W, roofY + 1, RAMP.conc[5])
  for x = 0, W - 1, 12 do rect(img, x, roofY - 4, x + 7, roofY, RAMP.conc[3]); rect(img, x, roofY - 4, x + 7, roofY - 3, RAMP.conc[5]) end
  rect(img, 30, roofY + 10, 34, roofY + 16, RAMP.metal[2])                                            -- dangling rebar
  for k = 0, 4 do px(img, 31 + k % 2, roofY + 16 + k, RAMP.rust[3]) end
  -- furniture: overturned table and crates downstairs, mattress upstairs
  block(img, 120, H - 14, 146, H - 2, RAMP.wood, 0); rect(img, 120, H - 9, 146, H - 8, RAMP.wood[2])
  block(img, 18, H - 12, 34, H - 1, RAMP.olive, 0); rect(img, 18, H - 7, 34, H - 6, RAMP.olive[2])
  block(img, 26, floorY - 6, 56, floorY, RAMP.tan, 1)
  -- rubble at the base
  for i = 0, 40 do local x = 4 + (i * 37) % (W - 8); local h = 1 + (i * 13) % 3; rect(img, x, H - h, x + 2 + i % 3, H, (i % 2 == 0) and RAMP.conc[3] or RAMP.brick[3]) end
  polish(img); finish(img); add("building", img)
end

-- --------------------------------------------------------------- pack ----
local AW = 768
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
local base = {}
for _, it in ipairs(items) do
  local by = 0
  for y = it.img.height - 1, 0, -1 do local hit = false; for x = 0, it.img.width - 1 do if alphaOf(it.img:getPixel(x, y)) > 0 then hit = true; break end end; if hit then by = y; break end end
  base[it.name] = by
end
for k, v in pairs(place) do o[#o + 1] = string.format('"%s":{"x":%d,"y":%d,"w":%d,"h":%d,"by":%d}', k, v.x, v.y, v.w, v.h, base[k]) end
table.sort(o)
local f = io.open(OUT .. "/setpieces.meta.json", "w")
f:write('{"items":{' .. table.concat(o, ",") .. '}}'); f:close()
