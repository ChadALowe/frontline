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

-- ------------------------------------------------ helicopters (native pixels) ----
--  drawn at full resolution: profiled fuselages with dithered cylindrical shading, framed glass,
--  translucent rotor blur with the blades turning frame to frame. Nose on the left.
local BAYER = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } }
local function dith(x, y) return (BAYER[y % 4 + 1][x % 4 + 1] + 0.5) / 16 end
local function has(img, x, y) return x >= 0 and y >= 0 and x < img.width and y < img.height and alphaOf(img:getPixel(x, y)) > 0 end
local function curve(pts)
  return function(x)
    if x <= pts[1][1] then return pts[1][2] end
    for i = 1, #pts - 1 do
      local a, b = pts[i], pts[i + 1]
      if x <= b[1] then local t = (x - a[1]) / (b[1] - a[1]); t = (1 - cos(t * pi)) / 2; return a[2] + (b[2] - a[2]) * t end
    end
    return pts[#pts][2]
  end
end
local function camoBlob(x, y, s) return sin(x * 0.083 + y * 0.051 + s) + sin(x * 0.047 - y * 0.127 + s * 2.1) + 0.5 * sin(x * 0.19 + s * 3) > 1.05 end
local function body(img, x0, x1, top, bot, ramp, camo, seed)                 -- cylindrical shading, light from the upper left
  for x = x0, x1 do
    local t, b = top(x), bot(x)
    if b > t + 0.5 then
      for y = floor(t + 0.5), floor(b + 0.5) do
        local v = (y - t) / math.max(1, b - t)
        local L = 4.75 - v * 3.5 + 0.35 * (1 - (x - x0) / math.max(1, x1 - x0))
        if v < 0.1 then L = L + 0.5 end
        local i = math.max(1, math.min(5, floor(L + dith(x, y) - 0.5)))
        local r = (camo and camoBlob(x, y, seed or 0)) and camo or ramp
        px(img, x, y, r[i])
      end
    end
  end
end
local function seam(img, pts, ramp)                                          -- engraved panel line with a lit lip
  for i = 1, #pts - 1 do
    local a, b = pts[i], pts[i + 1]; local n = math.max(1, math.max(abs(b[1] - a[1]), abs(b[2] - a[2])))
    for k = 0, n do
      local x, y = floor(a[1] + (b[1] - a[1]) * k / n + 0.5), floor(a[2] + (b[2] - a[2]) * k / n + 0.5)
      if has(img, x, y) then px(img, x, y, ramp[1]) end
      if has(img, x, y + 1) and abs(b[1] - a[1]) >= abs(b[2] - a[2]) then px(img, x, y + 1, ramp[4]) end
      if has(img, x + 1, y) and abs(b[1] - a[1]) < abs(b[2] - a[2]) then px(img, x + 1, y, ramp[4]) end
    end
  end
end
local function rivets(img, x0, x1, y, step, c) for x = x0, x1, step do if has(img, x, y) then px(img, x, y, c) end end end
local function glassFill(img, x0, x1, top, bot)
  for x = x0, x1 do
    local t, b = floor(top(x) + 0.5), floor(bot(x) + 0.5)
    for y = t, b do
      local v = (y - t) / math.max(1, b - t)
      local i = v < 0.22 and 4 or v < 0.62 and 3 or 2
      if ((x + (y - t) * 2) % 19) < 2 and v < 0.75 then i = 5 end              -- glare streaks
      if y == t then i = 5 end
      px(img, x, y, RAMP.glass[i])
    end
  end
end
local function vbar(img, x, top, bot, c) for y = floor(top(x) + 0.5), floor(bot(x) + 0.5) do px(img, x, y, c) end end
local function tube(img, x0, x1, y, c1, c2) for x = x0, x1 do px(img, x, y, c1); px(img, x, y + 1, c2) end end
local function rgba(h, a) local c = hex(h); return app.pixelColor.rgba(app.pixelColor.rgbaR(c), app.pixelColor.rgbaG(c), app.pixelColor.rgbaB(c), a) end
local function mainRotor(img, cx, y, span, f)                                -- 4 blades, foreshortened; translucent blur band
  for x = cx - span, cx + span do
    local e = abs(x - cx) / span
    px(img, x, y, rgba("#1a1b1f", floor(130 - e * 50))); px(img, x, y + 1, rgba("#0e0f12", floor(80 - e * 40))); if e < 0.97 then px(img, x, y - 1, rgba("#2a2c33", floor(45 - e * 30))) end
  end
  for k = 0, 3 do
    local th = f * pi / 8 + k * pi / 2 + 0.2; local len = span * cos(th); local dy = sin(th) * 1.2
    local n = floor(abs(len))
    for s = 0, n do
      local x = cx + (len < 0 and -s or s); local yy = floor(y + dy * s / math.max(1, n) + 0.5)
      px(img, x, yy, s > n - 3 and hex("#4a4d55") or hex("#121317"))
      if s < n * 0.5 then px(img, x, yy + 1, rgba("#08090b", 150)) end
    end
  end
end
local function tailRotor(img, cx, cy, r, f)
  for yy = -r, r do for xx = -r, r do local d = xx * xx + yy * yy
    if d <= r * r then px(img, cx + xx, cy + yy, rgba("#1c1d22", d > (r - 1.5) ^ 2 and 75 or 32)) end end end
  for k = 0, 1 do
    local th = f * pi / 4 + k * pi
    for s = 1, r do px(img, cx + cos(th) * s, cy + sin(th) * s, hex(s > r - 2 and "#5c616c" or "#17191d")) end
  end
  disc(img, cx, cy, 1, RAMP.metal[4])
end
local function skids(img, x0, x1, y, struts, bodyBot)
  for _, sx in ipairs(struts) do
    for yy = floor(bodyBot(sx)) - 1, y - 1 do px(img, sx, yy, RAMP.metal[3]); px(img, sx + 1, yy, RAMP.metal[2]) end
  end
  tube(img, x0 + 3, x1, y, RAMP.metal[4], RAMP.metal[2])
  px(img, x0 + 2, y - 1, RAMP.metal[4]); px(img, x0 + 1, y - 2, RAMP.metal[4]); px(img, x0 + 2, y, RAMP.metal[2]); px(img, x0 + 1, y - 1, RAMP.metal[2])
end
local GREY = R{ "#0c0e0f", "#1c2023", "#30363a", "#4a5157", "#6b737a" }

-- attack gunship: tandem canopy, chin cannon, stub wings with rocket pods and missiles (173 x 72)
for f = 0, 3 do
  local W, H = 173, 72
  local img = newImg(W, H)
  local top = curve({ { 14, 47 }, { 20, 41 }, { 30, 37 }, { 64, 35 }, { 72, 28 }, { 110, 27 }, { 121, 32 }, { 132, 34 }, { 158, 35 } })
  local bot = curve({ { 14, 51 }, { 24, 55 }, { 40, 58 }, { 92, 57 }, { 110, 51 }, { 124, 42 }, { 158, 39 } })
  -- fin and stabiliser behind the boom
  body(img, 148, 166, curve({ { 148, 34 }, { 156, 18 }, { 166, 13 } }), curve({ { 148, 39 }, { 166, 39 } }), RAMP.olive, GREY, 1)
  body(img, 132, 150, curve({ { 132, 36 }, { 150, 36 } }), curve({ { 132, 39 }, { 150, 39 } }), RAMP.olive)
  -- airframe
  body(img, 14, 158, top, bot, RAMP.olive, GREY, 1)
  -- engine housing, intake, exhaust
  body(img, 70, 112, curve({ { 70, 29 }, { 76, 24 }, { 104, 23 }, { 112, 27 } }), curve({ { 70, 31 }, { 112, 30 } }), RAMP.olive, GREY, 1)
  for y = 26, 31 do for x = 75, 80 do if (x - 77.5) ^ 2 / 9 + (y - 28.5) ^ 2 / 7 <= 1 then px(img, x, y, (y < 28) and RAMP.black[2] or RAMP.black[3]) end end end
  px(img, 76, 27, RAMP.metal[3]); px(img, 77, 27, RAMP.metal[3])
  for y = 25, 30 do for x = 104, 113 do if y - 25 <= (x - 104) * 0.7 then px(img, x, y, (y == 25 or x == 113) and RAMP.metal[4] or RAMP.black[2]) end end end
  for x = 106, 112, 2 do px(img, x, 29, RAMP.metal[3]) end
  -- tandem canopy: gunner low and forward, pilot raised behind
  local ct = curve({ { 26, 37 }, { 32, 31 }, { 44, 29 }, { 48, 30 }, { 53, 25 }, { 64, 23 }, { 71, 28 } })
  local cb = function(x) return top(x) + 1 end
  glassFill(img, 27, 70, ct, cb)
  for _, bx in ipairs({ 36, 47, 52, 62 }) do vbar(img, bx, ct, cb, RAMP.metal[2]) end
  for x = 27, 70 do px(img, x, floor(ct(x) + 0.5), RAMP.metal[3]) end
  -- panel seams, rivets, tail band, exhaust soot
  seam(img, { { 22, 46 }, { 64, 45 }, { 96, 46 }, { 110, 44 } }, RAMP.olive)
  seam(img, { { 66, 36 }, { 66, 55 } }, RAMP.olive); seam(img, { { 96, 33 }, { 96, 54 } }, RAMP.olive); seam(img, { { 118, 33 }, { 118, 44 } }, RAMP.olive)
  rivets(img, 70, 94, 50, 4, RAMP.olive[5]); rivets(img, 124, 156, 36, 5, RAMP.olive[5])
  for y = 33, 39 do for x = 136, 139 do if has(img, x, y) then px(img, x, y, RAMP.red[(y < 35) and 4 or 3]) end end end
  for x = 114, 126 do if has(img, x, 28 + (x - 114) // 3) then px(img, x, 28 + (x - 114) // 3, RAMP.black[3]) end end
  -- stub wing with pylons, rocket pod and a missile rail
  body(img, 64, 100, curve({ { 64, 44 }, { 100, 44 } }), curve({ { 64, 47 }, { 100, 47 } }), GREY)
  rect(img, 73, 48, 75, 51, RAMP.metal[2]); rect(img, 90, 48, 92, 50, RAMP.metal[2])
  body(img, 63, 86, curve({ { 63, 51 }, { 66, 50 }, { 86, 50 } }), curve({ { 63, 57 }, { 66, 58 }, { 86, 58 } }), RAMP.olive)
  rect(img, 63, 51, 65, 58, RAMP.black[2])
  for _, ry in ipairs({ 52, 55 }) do for _, rx in ipairs({ 63, 64 }) do px(img, rx, ry, RAMP.red[4]) end end
  seam(img, { { 70, 50 }, { 70, 58 } }, RAMP.olive); seam(img, { { 81, 50 }, { 81, 58 } }, RAMP.olive)
  for k = 0, 1 do
    local my = 50 + k * 3
    rect(img, 88, my, 101, my + 2, RAMP.tan[4]); rect(img, 88, my + 1, 101, my + 2, RAMP.tan[3])
    px(img, 87, my, RAMP.black[3]); px(img, 87, my + 1, RAMP.black[3]); px(img, 101, my, RAMP.metal[3])
  end
  -- chin cannon turret
  disc(img, 30, 57, 4, GREY[3]); disc(img, 29, 56, 2, GREY[4]); px(img, 28, 55, GREY[5])
  tube(img, 12, 27, 57, RAMP.metal[4], RAMP.metal[2]); rect(img, 12, 56, 15, 60, RAMP.metal[2]); px(img, 12, 57, RAMP.black[2])
  -- skids
  skids(img, 36, 110, 64, { 48, 98 }, bot)
  -- mast and hub
  body(img, 83, 89, curve({ { 83, 13 }, { 89, 13 } }), curve({ { 83, 24 }, { 89, 24 } }), GREY)
  body(img, 78, 94, curve({ { 78, 11 }, { 86, 9 }, { 94, 11 } }), curve({ { 78, 14 }, { 94, 14 } }), GREY)
  polish(img); finish(img)
  mainRotor(img, 86, 10, 84, f); tailRotor(img, 160, 24, 9, f)
  add("heli_" .. f, img)
end

-- troop transport: big cabin, open door with a squad aboard, slid-back door panel (187 x 76)
for f = 0, 3 do
  local W, H = 187, 76
  local img = newImg(W, H)
  local top = curve({ { 10, 42 }, { 16, 33 }, { 30, 26 }, { 50, 23 }, { 118, 23 }, { 128, 28 }, { 138, 33 }, { 176, 35 } })
  local bot = curve({ { 10, 47 }, { 18, 55 }, { 32, 59 }, { 116, 59 }, { 126, 50 }, { 138, 41 }, { 176, 39 } })
  body(img, 164, 182, curve({ { 164, 34 }, { 172, 14 }, { 182, 9 } }), curve({ { 164, 39 }, { 182, 39 } }), RAMP.tan, RAMP.olive, 4)
  body(img, 146, 164, curve({ { 146, 36 }, { 164, 36 } }), curve({ { 146, 39 }, { 164, 39 } }), RAMP.tan)
  body(img, 10, 176, top, bot, RAMP.tan, RAMP.olive, 4)
  body(img, 48, 116, curve({ { 48, 24 }, { 56, 16 }, { 104, 15 }, { 116, 23 } }), curve({ { 48, 25 }, { 116, 25 } }), RAMP.tan, RAMP.olive, 4)
  for y = 18, 23 do for x = 58, 64 do if (x - 61) ^ 2 / 10 + (y - 20.5) ^ 2 / 7 <= 1 then px(img, x, y, (y < 20) and RAMP.black[2] or RAMP.black[3]) end end end
  for y = 17, 23 do for x = 108, 119 do if y - 17 <= (x - 108) * 0.6 then px(img, x, y, (y == 17 or x == 119) and RAMP.metal[4] or RAMP.black[2]) end end end
  -- windscreen, chin window, side window
  local wt = function(x) return top(x) + 1 end
  local wb = curve({ { 12, 45 }, { 24, 41 }, { 40, 38 } })
  glassFill(img, 13, 40, wt, wb); vbar(img, 26, wt, wb, RAMP.metal[2]); for x = 13, 40 do px(img, x, floor(wb(x) + 0.5), RAMP.metal[2]) end
  glassFill(img, 20, 32, curve({ { 20, 48 }, { 32, 47 } }), curve({ { 20, 53 }, { 32, 55 } }))
  glassFill(img, 42, 54, curve({ { 42, 29 }, { 54, 28 } }), curve({ { 42, 37 }, { 54, 37 } })); vbar(img, 48, curve({ { 48, 28 } }), curve({ { 48, 37 } }), RAMP.metal[2])
  -- open cargo door: dark cabin, three enemy soldiers on the sill
  for y = 28, 56 do for x = 60, 110 do px(img, x, y, (y < 31) and RAMP.black[3] or RAMP.black[2]) end end
  for x = 60, 110 do px(img, x, 56, RAMP.metal[4]); px(img, x, 57, RAMP.metal[2]) end
  for _, sx in ipairs({ 69, 87, 104 }) do
    rect(img, sx - 3, 35, sx + 4, 46, GREY[3]); rect(img, sx - 3, 35, sx - 1, 46, GREY[4])          -- torso
    rect(img, sx - 2, 46, sx + 3, 52, GREY[2]); rect(img, sx - 2, 52, sx + 4, 55, RAMP.black[4])     -- legs, boots
    disc(img, sx, 32, 3, hex("#b98c68")); rect(img, sx - 3, 28, sx + 4, 31, GREY[4]); rect(img, sx - 4, 30, sx + 5, 31, GREY[3])   -- face, helmet
    px(img, sx - 1, 32, RAMP.black[2])
    for k = 0, 8 do px(img, sx + 3 - k, 44 - k // 2, RAMP.black[4]) end                                    -- rifle across the chest
  end
  body(img, 111, 129, curve({ { 111, 26 }, { 129, 27 } }), curve({ { 111, 57 }, { 129, 55 } }), RAMP.tan, RAMP.olive, 4)
  glassFill(img, 115, 125, curve({ { 115, 31 }, { 125, 31 } }), curve({ { 115, 38 }, { 125, 38 } }))
  for x = 111, 129 do px(img, x, 27, RAMP.metal[2]) end
  seam(img, { { 111, 26 }, { 111, 57 } }, RAMP.tan)
  -- seams, rivets, tail band
  seam(img, { { 20, 50 }, { 58, 50 } }, RAMP.tan); seam(img, { { 58, 24 }, { 58, 58 } }, RAMP.tan); seam(img, { { 130, 30 }, { 130, 46 } }, RAMP.tan)
  rivets(img, 36, 56, 44, 4, RAMP.tan[5]); rivets(img, 134, 172, 36, 5, RAMP.tan[5])
  for y = 33, 40 do for x = 150, 153 do if has(img, x, y) then px(img, x, y, RAMP.red[(y < 35) and 4 or 3]) end end end
  for x = 120, 134 do if has(img, x, 22 + (x - 120) // 3) then px(img, x, 22 + (x - 120) // 3, RAMP.black[3]) end end
  skids(img, 28, 122, 68, { 42, 106 }, bot)
  body(img, 82, 88, curve({ { 82, 8 }, { 88, 8 } }), curve({ { 82, 16 }, { 88, 16 } }), GREY)
  body(img, 77, 93, curve({ { 77, 6 }, { 85, 4 }, { 93, 6 } }), curve({ { 77, 9 }, { 93, 9 } }), GREY)
  polish(img); finish(img)
  mainRotor(img, 85, 5, 90, f); tailRotor(img, 176, 22, 10, f)
  add("theli_" .. f, img)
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

-- ------------------------------------------------ jeep + tanks (native pixels) ----
--  same sizes and pivots as before so the game geometry still lines up; jeep and tanks face right.
local function plate(img, x0, x1, top, bot, ramp, base, camo, seed)          -- flat armour plate: lit top edge, darker toward the ground
  for x = x0, x1 do
    local t, b = top(x), bot(x)
    if b > t + 0.4 then
      for y = floor(t + 0.5), floor(b + 0.5) do
        local v = (y - t) / math.max(1, b - t)
        local L = base + 0.55 - v * 1.3 + 0.25 * (1 - (x - x0) / math.max(1, x1 - x0))
        if y == floor(t + 0.5) then L = L + 1 end
        local i = math.max(1, math.min(5, floor(L + (dith(x, y) - 0.5) * 0.55)))
        px(img, x, y, ((camo and camoBlob(x, y, seed or 0)) and camo or ramp)[i])
      end
    end
  end
end
local function flat(y) return function() return y end end
local function ring(img, cx, cy, r0, r1, c) for yy = -r1, r1 do for xx = -r1, r1 do local d = xx * xx + yy * yy; if d <= r1 * r1 + r1 * 0.5 and d >= r0 * r0 then px(img, cx + xx, cy + yy, c) end end end end
local function tyre(img, cx, cy, r, f, rim)
  rim = rim or RAMP.olive                                       -- block-tread tyre, steel rim, turning lug nuts
  disc(img, cx, cy, r, RAMP.black[3])
  for k = 0, 23 do local a = k * pi / 12 + f * pi / 24; if k % 2 == 0 then
    px(img, cx + cos(a) * r, cy + sin(a) * r, RAMP.black[1]); px(img, cx + cos(a) * (r - 1), cy + sin(a) * (r - 1), RAMP.black[2]) end end
  ring(img, cx, cy, r - 3, r - 2, RAMP.black[4])
  disc(img, cx, cy, r - 4, rim[3]); disc(img, cx - 1, cy - 1, r - 6, rim[4])
  ring(img, cx, cy, r - 4, r - 4, rim[2])
  disc(img, cx, cy, 2, RAMP.metal[4]); px(img, cx - 1, cy - 1, RAMP.metal[5])
  for k = 0, 4 do local a = k * 2 * pi / 5 + f * pi / 5; px(img, cx + cos(a) * 3.6, cy + sin(a) * 3.6, RAMP.black[2]) end
  px(img, cx - r + 2, cy - r + 4, RAMP.black[5]); px(img, cx - r + 3, cy - r + 3, RAMP.black[5])
end

-- jeep: 96 x 51, wheels on the ground at row 50
for f = 0, 1 do
  local W, H = 96, 51
  local img = newImg(W, H)
  -- chassis shadow between the wheels
  rect(img, 14, 37, 84, 41, RAMP.black[2])
  -- tub and rear, hood, flat fenders
  plate(img, 10, 64, flat(24), flat(38), RAMP.olive, 3, RAMP.tan, 2)
  plate(img, 62, 90, curve({ { 62, 22 }, { 70, 21 }, { 88, 22 } }), flat(31), RAMP.olive, 4, RAMP.tan, 2)
  plate(img, 60, 90, flat(31), curve({ { 60, 34 }, { 66, 31 }, { 88, 31 } }), RAMP.olive, 3)
  plate(img, 10, 34, flat(31), flat(33), RAMP.olive, 3)
  for x = 10, 63 do px(img, x, 24, RAMP.olive[5]); px(img, x, 25, RAMP.olive[2]) end               -- tub rim
  -- grille, headlight, bumper, tow hook
  for y = 22, 34 do for x = 89, 92 do px(img, x, y, (y % 2 == 0 and x > 89) and RAMP.black[2] or RAMP.olive[3]) end end
  disc(img, 90, 25, 2, RAMP.metal[2]); px(img, 90, 25, RAMP.yellow[5]); px(img, 89, 24, hex("#fff6c8"))
  rect(img, 84, 35, 95, 38, RAMP.metal[3]); rect(img, 84, 35, 95, 36, RAMP.metal[4]); rect(img, 92, 38, 94, 40, RAMP.metal[2])
  for x = 86, 93, 3 do px(img, x, 37, RAMP.tan[5]) end                                          -- stencil code on the bumper
  -- hood details: hinge seam, tie-down, blackout lamp
  seam(img, { { 66, 23 }, { 66, 30 } }, RAMP.olive); seam(img, { { 64, 27 }, { 88, 27 } }, RAMP.olive)
  rect(img, 74, 21, 80, 22, RAMP.metal[3])
  -- fold-down windshield frame with glass
  for y = 9, 22 do local x = 58 + (22 - y) // 4; px(img, x, y, RAMP.metal[3]); px(img, x + 1, y, RAMP.metal[2]); if y > 10 and y < 21 then px(img, x - 1, y, RAMP.glass[(y < 13) and 5 or 3]); px(img, x - 2, y, RAMP.glass[(y < 14) and 4 or 2]) end end
  rect(img, 58, 9, 63, 10, RAMP.metal[4])
  -- seats and roll bar
  plate(img, 30, 36, flat(15), flat(24), RAMP.tan, 3); plate(img, 44, 50, flat(15), flat(24), RAMP.tan, 3)
  body(img, 12, 28, curve({ { 12, 23 }, { 14, 18 }, { 20, 16 }, { 26, 17 }, { 28, 23 } }), flat(24), RAMP.tan)     -- folded canvas top
  for x = 15, 25, 5 do seam(img, { { x, 18 }, { x, 23 } }, RAMP.tan) end
  for y = 0, 22 do px(img, 13, y, (y < 2) and RAMP.metal[5] or RAMP.black[3]) end; rect(img, 12, 20, 15, 24, RAMP.metal[2])   -- radio aerial
  -- side: shovel and axe on the tub, step, seams
  for x = 22, 46 do px(img, x, 30, RAMP.wood[4]); px(img, x, 31, RAMP.wood[2]) end
  rect(img, 46, 28, 52, 33, RAMP.metal[3]); rect(img, 46, 28, 52, 29, RAMP.metal[4])
  for _, sx in ipairs({ 25, 42 }) do rect(img, sx, 29, sx + 2, 32, RAMP.black[3]) end
  seam(img, { { 40, 26 }, { 40, 37 } }, RAMP.olive); seam(img, { { 12, 35 }, { 62, 35 } }, RAMP.olive)
  rivets(img, 14, 60, 26, 6, RAMP.olive[5])
  -- rear: jerry can and spare wheel
  tyre(img, 8, 27, 7, 0); rect(img, 13, 25, 16, 29, RAMP.metal[2])
  -- wheels
  tyre(img, 24, 40, 10, f); tyre(img, 74, 40, 10, f)
  for x = 12, 36 do local y = 30 + abs(x - 24) // 6; if x < 14 or x > 34 then else px(img, x, 29, RAMP.olive[2]) end end
  polish(img); finish(img); add("jeep_" .. f, img)
end
do  -- mounted M2-style machine gun, pivot at (3, 5)
  local img = newImg(35, 13)
  rect(img, 0, 3, 3, 8, RAMP.metal[2]); px(img, 0, 2, RAMP.metal[3]); px(img, 0, 8, RAMP.metal[3])     -- spade grips
  plate(img, 3, 15, flat(1), flat(8), RAMP.metal, 3)                                                    -- receiver
  for x = 4, 14 do px(img, x, 1, RAMP.metal[5]) end; rect(img, 6, 0, 12, 1, RAMP.metal[4])                -- feed cover
  plate(img, 5, 13, flat(8), flat(12), RAMP.olive, 3); rect(img, 5, 8, 13, 9, RAMP.olive[5])              -- ammo can
  plate(img, 15, 26, flat(2), flat(7), RAMP.metal, 2)                                                   -- perforated barrel jacket
  for x = 16, 25, 2 do px(img, x, 4, RAMP.black[1]) end
  for x = 26, 33 do px(img, x, 4, RAMP.metal[4]); px(img, x, 5, RAMP.metal[2]) end                        -- barrel
  rect(img, 31, 3, 35, 7, RAMP.metal[2]); px(img, 34, 4, RAMP.black[1]); px(img, 31, 2, RAMP.metal[4])   -- flash hider, front sight
  polish(img); finish(img); add("jeep_mg", img)
end
do  -- crew bust: helmet with goggles, face, collar, shoulders (16 x 18)
  local img = newImg(16, 18)
  plate(img, 2, 14, flat(10), flat(17), RAMP.olive, 3)
  rect(img, 6, 9, 11, 11, RAMP.olive[2])
  disc(img, 8, 7, 3, hex("#c79a74")); rect(img, 5, 8, 11, 10, hex("#b08460")); px(img, 10, 6, RAMP.black[1]); px(img, 11, 8, hex("#8a6448"))
  body(img, 3, 13, curve({ { 3, 4 }, { 6, 1 }, { 10, 1 }, { 13, 4 } }), flat(5), RAMP.olive)
  for x = 2, 14 do px(img, x, 5, RAMP.olive[2]) end
  rect(img, 5, 3, 11, 4, RAMP.tan[2]); px(img, 9, 3, RAMP.glass[4]); px(img, 10, 3, RAMP.glass[3])        -- goggles on the helmet
  polish(img); finish(img); add("crew", img)
end

-- main battle tank: hull frames, turret, gun (pivot at turret (40, 18) / gun sprite (11, 5))
local function mbt(prefix, pal, camo, mark)
  for f = 0, 1 do
    local W, H = 151, 61
    local img = newImg(W, H)
    -- track belt around idler (rear) and sprocket (front)
    local function inTrack(x, y)
      if x >= 14 and x <= 136 then return y >= 36 and y <= 60 end
      local cx, r = (x < 14) and 14 or 136, (x < 14) and 11 or 12
      return (x - cx) ^ 2 + (y - 47) ^ 2 <= r * r
    end
    for y = 33, 60 do for x = 1, 149 do if inTrack(x, y) then
      local edge = not inTrack(x, y - 2) or not inTrack(x, y + 2) or not inTrack(x - 2, y) or not inTrack(x + 2, y)
      if edge then px(img, x, y, ((x + y + f * 2) % 4 < 2) and RAMP.metal[3] or RAMP.black[2]) else px(img, x, y, RAMP.black[3]) end
    end end end
    for x = 16, 134 do if (x + f * 2) % 4 == 0 then px(img, x, 58, RAMP.metal[4]); px(img, x, 37, RAMP.metal[4]) end end
    -- road wheels, idler, sprocket
    for _, wx in ipairs({ 30, 48, 66, 84, 102, 120 }) do
      disc(img, wx, 50, 8, RAMP.black[3]); disc(img, wx, 50, 7, GREY[2]); disc(img, wx, 50, 5, GREY[3]); disc(img, wx - 1, 49, 3, GREY[4])
      disc(img, wx, 50, 1, RAMP.metal[5])
      for k = 0, 5 do local a = k * pi / 3 + f * pi / 6; px(img, wx + cos(a) * 3.5, 50 + sin(a) * 3.5, RAMP.black[2]) end
    end
    disc(img, 14, 47, 8, GREY[2]); disc(img, 14, 47, 6, GREY[3]); disc(img, 13, 46, 3, GREY[4]); px(img, 14, 47, RAMP.black[1])
    disc(img, 136, 47, 9, GREY[2]); disc(img, 136, 47, 7, GREY[3]); disc(img, 136, 47, 3, GREY[4])
    for k = 0, 9 do local a = k * pi / 5 + f * pi / 10; px(img, 136 + cos(a) * 9, 47 + sin(a) * 9, RAMP.metal[4]); px(img, 136 + cos(a) * 5, 47 + sin(a) * 5, RAMP.black[2]) end
    for x = 6, 146 do if (x * 7 + f * 3) % 9 == 0 and inTrack(x, 59) then px(img, x, 59, RAMP.tan[2]) end end   -- mud
    -- hull: sloped rear plate, deck, long glacis
    plate(img, 4, 146, curve({ { 4, 30 }, { 10, 21 }, { 126, 20 }, { 146, 33 } }), curve({ { 4, 34 }, { 146, 35 } }), pal, 3, camo, 7)
    for x = 126, 146 do local y = floor(20 + (x - 126) * 13 / 20 + 0.5); px(img, x, y, pal[5]); if has(img, x, y + 1) then px(img, x, y + 1, pal[4]) end end
    -- side skirts in five bolted plates, wear on the lower edge
    for k = 0, 4 do
      local x0 = 20 + k * 22
      plate(img, x0, x0 + 20, flat(27), curve({ { x0, 40 }, { x0 + 20, 40 } }), pal, 3, camo, 7)
      for x = x0, x0 + 20 do px(img, x, 27, pal[5]) end
      px(img, x0 + 2, 29, pal[5]); px(img, x0 + 18, 29, pal[5]); px(img, x0 + 2, 38, pal[1]); px(img, x0 + 18, 38, pal[1])
      for x = x0, x0 + 20 do if (x * 13 + k) % 5 == 0 then px(img, x, 40, RAMP.metal[4]) end end
    end
    for x = 20, 130 do px(img, x, 41, RAMP.black[1]) end
    -- deck: engine grilles, exhaust, stowage, driver hatch, headlights, spare track links
    for x = 14, 40 do px(img, x, 20, (x % 3 == 0) and RAMP.black[1] or RAMP.metal[3]); px(img, x, 21, RAMP.black[2]) end
    rect(img, 4, 23, 10, 29, RAMP.black[2]); rect(img, 5, 24, 9, 25, RAMP.metal[3])
    plate(img, 44, 52, flat(16), flat(21), RAMP.olive, 3); rect(img, 44, 16, 52, 17, RAMP.metal[4])         -- jerry cans
    plate(img, 53, 61, flat(16), flat(21), RAMP.olive, 3); rect(img, 53, 16, 61, 17, RAMP.metal[4])
    plate(img, 108, 122, flat(17), flat(21), pal, 3); rect(img, 112, 15, 118, 17, RAMP.glass[3]); px(img, 113, 15, RAMP.glass[5])
    for k = 0, 2 do rect(img, 128 + k * 5, 23 + k * 3, 132 + k * 5, 26 + k * 3, RAMP.black[3]); px(img, 128 + k * 5, 23 + k * 3, RAMP.metal[4]) end
    disc(img, 141, 29, 2, RAMP.metal[2]); px(img, 141, 29, RAMP.yellow[5]); rect(img, 138, 26, 144, 27, RAMP.metal[3])
    -- tow cable and seams along the hull
    for x = 12, 124 do if (x + 1) % 3 ~= 0 then px(img, x, 24, RAMP.black[3]) end end
    seam(img, { { 10, 26 }, { 126, 26 } }, pal)
    rivets(img, 14, 124, 22, 7, pal[5])
    if mark then for i = 0, 4 do px(img, 74 + i, 33 - i // 2, mark); px(img, 74 + i, 34 - i // 2, mark) end end
    polish(img); finish(img); add(prefix .. "_" .. f, img)
  end
  -- turret 54 x 27
  local t = newImg(54, 27)
  plate(t, 2, 52, curve({ { 2, 13 }, { 8, 6 }, { 22, 4 }, { 40, 4 }, { 50, 9 }, { 52, 13 } }), curve({ { 2, 21 }, { 30, 22 }, { 52, 20 } }), pal, 3, camo, 3)
  for x = 8, 48 do local y = floor((curve({ { 2, 13 }, { 8, 6 }, { 22, 4 }, { 40, 4 }, { 50, 9 }, { 52, 13 } }))(x) + 0.5); px(t, x, y, pal[5]) end
  for x = 6, 46 do px(t, x, 23, RAMP.black[2]); px(t, x, 24, RAMP.black[3]) end                                 -- turret ring
  -- bustle stowage basket at the rear
  for y = 9, 19 do for x = 0, 5 do if (x + y) % 3 == 0 or x == 0 or y == 9 or y == 19 then px(t, x, y, RAMP.metal[3]) else px(t, x, y, (y > 14) and RAMP.tan[3] or RAMP.olive[3]) end end end
  -- mantlet around the gun pivot (40, 18)
  plate(t, 38, 53, curve({ { 38, 11 }, { 53, 13 } }), curve({ { 38, 23 }, { 53, 22 } }), pal, 2, camo, 3)
  for y = 12, 22 do px(t, 53, y, pal[1]) end
  -- commander cupola with periscopes (hatch where the crew bust sits), loader hatch, smoke dischargers, aerial
  plate(t, 13, 29, curve({ { 13, 4 }, { 16, 1 }, { 26, 1 }, { 29, 4 } }), flat(5), pal, 3)
  for x = 16, 26, 3 do px(t, x, 2, RAMP.glass[4]) end
  plate(t, 31, 38, flat(3), flat(5), pal, 3)
  for k = 0, 2 do rect(t, 42 + k * 3, 7 - k, 44 + k * 3, 9 - k, RAMP.black[3]); px(t, 42 + k * 3, 7 - k, RAMP.metal[4]) end
  for y = 0, 6 do px(t, 9, y, RAMP.metal[3]) end
  seam(t, { { 8, 12 }, { 38, 12 } }, pal); rivets(t, 10, 36, 16, 6, pal[5])
  if mark then for k = -2, 2 do px(t, 24 + k, 15, mark); px(t, 24, 15 + k, mark) end end
  polish(t); finish(t); add(prefix .. "_turret", t)
  -- gun 72 x 11: breech (under the turret), barrel with fume extractor, muzzle brake
  local g = newImg(72, 11)
  plate(g, 0, 22, flat(2), flat(9), RAMP.metal, 2)
  for x = 22, 64 do px(g, x, 4, RAMP.metal[5]); px(g, x, 5, RAMP.metal[3]); px(g, x, 6, RAMP.metal[2]) end
  plate(g, 36, 46, curve({ { 36, 4 }, { 38, 3 }, { 44, 3 }, { 46, 4 } }), curve({ { 36, 6 }, { 38, 7 }, { 44, 7 }, { 46, 6 } }), RAMP.metal, 3)
  seam(g, { { 30, 4 }, { 30, 6 } }, RAMP.metal); seam(g, { { 54, 4 }, { 54, 6 } }, RAMP.metal)
  plate(g, 64, 71, flat(2), flat(8), RAMP.metal, 3); rect(g, 67, 3, 69, 8, RAMP.black[2]); px(g, 71, 5, RAMP.black[1])
  polish(g); finish(g); add(prefix .. "_gun", g)
end
mbt("tankp", RAMP.olive, RAMP.tan, nil)
mbt("tanke", GREY, RAMP.metal, RAMP.red[4])


-- APC: 8x8 boat hull, four wheels a side visible, rear ramp, one-man cannon turret (130 x 61, faces right)
for f = 0, 1 do
  local W, H = 130, 61
  local img = newImg(W, H)
  local P, C = GREY, RAMP.metal
  -- arch shadows behind the wheels
  for _, wx in ipairs({ 22, 50, 82, 108 }) do disc(img, wx, 48, 13, RAMP.black[2]) end
  -- upper hull (angled sides), lower hull (sloping in toward the wheels), long glacis with trim vane
  plate(img, 2, 128, curve({ { 2, 15 }, { 8, 10 }, { 96, 9 }, { 106, 12 }, { 128, 29 } }), curve({ { 2, 30 }, { 128, 31 } }), P, 3, C, 5)
  plate(img, 2, 128, flat(31), curve({ { 2, 43 }, { 12, 45 }, { 112, 45 }, { 128, 34 } }), P, 2, C, 5)
  for x = 4, 126 do px(img, x, 30, P[1]); px(img, x, 31, P[4]) end
  for x = 8, 96 do px(img, x, floor(curve({ { 2, 15 }, { 8, 10 }, { 96, 9 } })(x) + 0.5), P[5]) end
  for x = 108, 126 do local y = floor(15 + (x - 108) * 0.8 + 0.5); px(img, x, y, P[5]); px(img, x, y + 1, P[2]) end
  -- rear ramp door (opens in the game at x 11..33, y 24..46)
  plate(img, 11, 33, flat(16), flat(45), P, 2)
  for y = 16, 45 do px(img, 11, y, P[1]); px(img, 33, y, P[1]) end
  for x = 11, 33 do px(img, x, 16, P[4]) end
  rect(img, 19, 22, 25, 25, RAMP.black[3]); rect(img, 20, 22, 24, 23, RAMP.glass[4])
  for _, hy in ipairs({ 20, 40 }) do rect(img, 11, hy, 14, hy + 2, RAMP.metal[4]) end
  rect(img, 28, 32, 31, 33, RAMP.metal[4])
  -- firing ports with vision blocks
  for _, sx in ipairs({ 44, 58, 72 }) do
    rect(img, sx, 21, sx + 6, 27, P[1]); disc(img, sx + 3, 25, 1, RAMP.black[1]); rect(img, sx + 1, 18, sx + 5, 19, RAMP.glass[4]); px(img, sx + 1, 18, RAMP.glass[5])
  end
  -- engine grille and exhaust, side stowage, tactical mark
  for x = 86, 98 do for y = 14, 20 do px(img, x, y, (x % 2 == 0) and RAMP.black[2] or P[3]) end end
  rect(img, 100, 20, 104, 27, RAMP.black[3]); for y = 20, 26 do px(img, 100, y, RAMP.metal[3]) end
  plate(img, 36, 42, flat(33), flat(41), RAMP.olive, 3); rect(img, 36, 33, 42, 34, RAMP.metal[4])
  for x = 46, 76 do px(img, x, 35, RAMP.wood[4]); px(img, x, 36, RAMP.wood[2]) end; rect(img, 76, 33, 81, 38, RAMP.metal[3])
  for i = 0, 4 do for j = 0, 4 - i do px(img, 88 + i + j // 2, 33 + j, RAMP.red[4 - (j > 2 and 1 or 0)]) end end
  -- driver hatch and periscopes, headlights, tow hooks, smoke dischargers
  plate(img, 94, 104, flat(6), flat(9), P, 3); rect(img, 98, 4, 101, 6, P[4])
  for k = 0, 2 do px(img, 108 + k * 3, 12 + k * 2, RAMP.glass[4]); px(img, 109 + k * 3, 12 + k * 2, RAMP.glass[3]) end
  disc(img, 123, 31, 2, RAMP.metal[2]); px(img, 123, 31, RAMP.yellow[5]); rect(img, 120, 28, 126, 29, RAMP.metal[3])
  rect(img, 125, 36, 128, 38, RAMP.metal[3]); rect(img, 2, 38, 5, 40, RAMP.metal[3])
  for k = 0, 1 do rect(img, 110 + k * 4, 8 + k, 112 + k * 4, 11 + k, RAMP.black[3]); px(img, 110 + k * 4, 8 + k, RAMP.metal[4]) end
  -- roof: turret ring, rolled tarp and ammo boxes, aerials
  for x = 50, 68 do px(img, x, 8, RAMP.black[2]) end
  body(img, 14, 34, curve({ { 14, 8 }, { 16, 5 }, { 32, 5 }, { 34, 8 } }), flat(9), RAMP.tan)
  for x = 18, 30, 6 do seam(img, { { x, 5 }, { x, 8 } }, RAMP.tan) end
  plate(img, 36, 46, flat(5), flat(9), RAMP.olive, 3); rect(img, 36, 5, 46, 6, RAMP.metal[4])
  for y = 0, 9 do px(img, 6, y, (y < 1) and RAMP.red[4] or RAMP.black[3]); px(img, 92, y + 1, (y < 1) and RAMP.metal[5] or RAMP.black[3]) end
  seam(img, { { 40, 12 }, { 40, 29 } }, P); seam(img, { { 84, 11 }, { 84, 29 } }, P); rivets(img, 36, 100, 33, 8, P[5])
  -- wheels
  for _, wx in ipairs({ 22, 50, 82, 108 }) do tyre(img, wx, 49, 11, f, GREY) end
  polish(img); finish(img); add("apc_" .. f, img)
end
do  -- one-man cannon turret, pivot at (11, 7)
  local t = newImg(36, 18)
  plate(t, 1, 21, curve({ { 1, 6 }, { 5, 3 }, { 17, 3 }, { 21, 6 } }), curve({ { 1, 13 }, { 21, 13 } }), GREY, 3, RAMP.metal, 5)
  for x = 3, 19 do px(t, x, 14, RAMP.black[2]); px(t, x, 15, RAMP.black[3]) end
  plate(t, 6, 12, flat(0), flat(3), GREY, 3); rect(t, 7, 1, 11, 2, RAMP.glass[4]); px(t, 7, 1, RAMP.glass[5])
  plate(t, 18, 23, flat(4), flat(11), GREY, 2)
  for x = 23, 33 do px(t, x, 6, RAMP.metal[5]); px(t, x, 7, RAMP.metal[3]); px(t, x, 8, RAMP.metal[2]) end
  rect(t, 32, 5, 36, 10, RAMP.metal[3]); px(t, 35, 7, RAMP.black[1]); seam(t, { { 33, 5 }, { 33, 9 } }, RAMP.metal)
  for x = 23, 27 do px(t, x, 10, RAMP.metal[3]) end
  for k = 0, 1 do rect(t, 2 + k * 3, 8, 4 + k * 3, 11, RAMP.black[3]) end
  polish(t); finish(t); add("apc_turret", t)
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
