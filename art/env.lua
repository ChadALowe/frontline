-- ============================================================================
--  FRONTLINE - environment, props and FX, painted procedurally in Aseprite.
--  Dusk over a ruined town. Light comes from the low sun on the upper-left,
--  matching the character rig.   aseprite -b --script-param out=<dir> --script env.lua
-- ============================================================================
local OUT = app.params.out or "."
local floor, sin, cos, pi, sqrt, abs = math.floor, math.sin, math.cos, math.pi, math.sqrt, math.abs
local function clamp(v, a, b) return v < a and a or (v > b and b or v) end
local function hex(s)
  local r, g, b = s:match("#(%x%x)(%x%x)(%x%x)")
  return app.pixelColor.rgba(tonumber(r, 16), tonumber(g, 16), tonumber(b, 16), 255)
end
local function hexa(s, a)
  local r, g, b = s:match("#(%x%x)(%x%x)(%x%x)")
  return app.pixelColor.rgba(tonumber(r, 16), tonumber(g, 16), tonumber(b, 16), a)
end
local BAYER = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } }
local function bayer(x, y) return (BAYER[y % 4 + 1][x % 4 + 1] + 0.5) / 16 end

local seed = 1234
local function rnd() seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 end
local function hash(x, y) local h = sin(x * 127.1 + y * 311.7) * 43758.5453; return h - floor(h) end
local function vnoise(x, y, px)  -- value noise, periodic in x with period px (in lattice units)
  local x0, y0 = floor(x), floor(y)
  local fx, fy = x - x0, y - y0
  fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
  local function h(i, j) if px then i = i % px end; return hash(i, j) end
  local a, b = h(x0, y0), h(x0 + 1, y0)
  local c, d = h(x0, y0 + 1), h(x0 + 1, y0 + 1)
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy
end

local function save(img, name)
  local s = Sprite(img.width, img.height, ColorMode.RGB)
  s.cels[1].image = img
  s:saveAs(OUT .. "/" .. name .. ".png")
  s:close()
end
local function put(img, x, y, c)
  if x >= 0 and y >= 0 and x < img.width and y < img.height then img:drawPixel(x, y, c) end
end
local function putw(img, x, y, c) put(img, x % img.width, y, c) end
local function rect(img, x, y, w, h, c) for j = y, y + h - 1 do for i = x, x + w - 1 do put(img, i, j, c) end end end
local function get(img, x, y)
  if x < 0 or y < 0 or x >= img.width or y >= img.height then return 0 end
  return img:getPixel(x, y)
end
local function alpha(c) return app.pixelColor.rgbaA(c) end
local function outline(img, col)
  local add = {}
  for y = 0, img.height - 1 do for x = 0, img.width - 1 do
    if alpha(get(img, x, y)) == 0 then
      if alpha(get(img, x - 1, y)) > 0 or alpha(get(img, x + 1, y)) > 0 or alpha(get(img, x, y - 1)) > 0 or alpha(get(img, x, y + 1)) > 0 then
        add[#add + 1] = { x, y }
      end
    end
  end end
  for _, p in ipairs(add) do img:drawPixel(p[1], p[2], col) end
end
-- pick from a ramp with ordered dithering
local function dramp(R, t, x, y)
  t = clamp(t, 0, 0.9999) * (#R - 1)
  local i = floor(t); local f = t - i
  if f > bayer(x, y) then i = i + 1 end
  return R[clamp(i + 1, 1, #R)]
end
local function R(list) local r = {} for i, s in ipairs(list) do r[i] = hex(s) end return r end

-- ------------------------------------------------------------------ SKY --
do
  local W, H = 480, 270
  local img = Image(W, H, ColorMode.RGB)
  local sky = R{ "#151a26", "#1d2331", "#28293a", "#3a3242", "#553d46", "#76494a", "#9a5a4c", "#bd7253", "#d68f5e", "#e6a96c" }
  local sx, sy = 118, 176
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      local t = (y / 200) ^ 1.25
      local d = sqrt((x - sx) ^ 2 + ((y - sy) * 1.6) ^ 2)
      t = t + clamp(0.35 - d / 520, 0, 0.35)
      img:drawPixel(x, y, dramp(sky, t, x, y))
    end
  end
  -- sun
  local sun = R{ "#f0b878", "#f6d098", "#fbe6bc" }
  for y = sy - 16, sy + 16 do for x = sx - 16, sx + 16 do
    local d = sqrt((x - sx) ^ 2 + (y - sy) ^ 2)
    if d < 11.5 then img:drawPixel(x, y, d < 8 and sun[3] or sun[2])
    elseif d < 14 and bayer(x, y) > (d - 11.5) / 2.5 then img:drawPixel(x, y, sun[1]) end
  end end
  -- long cloud streaks, under-lit by the sun
  local cl = R{ "#2a2737", "#3e3141", "#6b4448", "#a8604f", "#d88a5e" }
  for band = 1, 9 do
    local cy = 20 + band * 15 + floor(rnd() * 8)
    local cx0 = floor(rnd() * W)
    local len = 80 + floor(rnd() * 180)
    local th = 2 + floor(rnd() * 4)
    for i = 0, len do
      local x = (cx0 + i) % W
      local prof = sin(pi * i / len)
      local h = th * prof * (0.7 + 0.3 * vnoise(i / 9, band, nil))
      for j = -floor(h), floor(h * 0.6) do
        local y = cy + j
        if y >= 0 and y < H then
          local lit = clamp(1 - abs(x - sx) / 300, 0, 1) * 0.6 + (j > 0 and 0.3 or 0) + (y / H) * 0.5
          if (abs(j) < h - 0.6) or bayer(x, y) > 0.5 then img:drawPixel(x, y, dramp(cl, lit, x, y)) end
        end
      end
    end
  end
  save(img, "bg_sky")
end

-- ------------------------------------------------------- FAR MOUNTAINS --
do
  local W, H = 960, 130
  local img = Image(W, H, ColorMode.RGB)
  local function ridge(x, k, amp, base)
    local u = x / W * 2 * pi
    return base - amp * (0.55 * sin(u * 2 + k) + 0.28 * sin(u * 5 + k * 2.1) + 0.14 * sin(u * 11 + k * 3.7) + 0.07 * sin(u * 23 + k))
  end
  local layers = {
    { k = 1.0, amp = 34, base = 64, cols = R{ "#5a4a57", "#665360", "#74606a" } },
    { k = 2.6, amp = 24, base = 84, cols = R{ "#463e4d", "#4f4555", "#5c4f5f" } },
  }
  for _, L in ipairs(layers) do
    for x = 0, W - 1 do
      local top = floor(ridge(x, L.k, L.amp, L.base))
      local slope = ridge(x + 1, L.k, L.amp, L.base) - ridge(x - 1, L.k, L.amp, L.base)
      for y = math.max(0, top), H - 1 do
        local c = L.cols[2]
        if y - top < 2 and slope > 0 then c = L.cols[3] end           -- sunlit (left-facing) slopes
        if slope < -0.4 and y - top < 6 and bayer(x, y) > 0.5 then c = L.cols[1] end
        img:drawPixel(x, y, c)
      end
    end
  end
  -- distant town silhouette with a few spires and smoke stacks
  local town = R{ "#3a3443", "#433b4b" }
  local x = 0
  while x < W do
    local w = 6 + floor(rnd() * 16)
    local h = 6 + floor(rnd() * 16)
    if rnd() < 0.12 then h = h + 14 end
    local base = 112
    for i = x, math.min(W - 1, x + w) do
      for y = base - h, H - 1 do img:drawPixel(i, y, (i == x) and town[2] or town[1]) end
    end
    if rnd() < 0.15 then rect(img, x + floor(w / 2), base - h - 8, 2, 8, town[1]) end
    x = x + w + floor(rnd() * 4)
  end
  save(img, "bg_far")
end

-- ---------------------------------------------------------- MID RUINS --
do
  local W, H = 960, 170
  local img = Image(W, H, ColorMode.RGB)
  local wall = R{ "#1f1e25", "#2a2830", "#34313a", "#433e46" }
  local win = hex("#141319")
  local glow = R{ "#7a3a2a", "#b5603a", "#e39250" }
  local x = 6
  while x < W - 40 do
    local w = 34 + floor(rnd() * 46)
    local h = 60 + floor(rnd() * 80)
    local base = H
    -- jagged broken roofline
    local tops = {}
    for i = 0, w - 1 do
      local broken = vnoise(i / 5 + x, 3, nil)
      tops[i] = base - h + floor(broken * 18 * (rnd() < 0.5 and 1 or 0.6))
      if i > 0 and abs(tops[i] - tops[i - 1]) > 4 then tops[i] = tops[i - 1] + (tops[i] > tops[i - 1] and 3 or -3) end
    end
    for i = 0, w - 1 do
      for y = tops[i], base - 1 do
        local c = wall[2]
        if i < 2 then c = wall[4] elseif i < 4 then c = wall[3] end              -- sunlit left edge
        if y - tops[i] < 1 then c = wall[3] end
        if i > w - 3 then c = wall[1] end
        -- brick texture
        if (y % 5 == 0) and bayer(x + i, y) > 0.7 then c = wall[1] end
        img:drawPixel((x + i) % W, y, c)
      end
    end
    -- windows grid
    local floors = floor(h / 18)
    for f = 0, floors - 1 do
      for wi = 0, floor((w - 10) / 10) do
        local wx, wy = x + 6 + wi * 10, base - h + 14 + f * 18
        if wy > tops[clamp(wx - x, 0, w - 1)] + 4 and wy + 8 < base then
          local lit = rnd() < 0.08
          for j = 0, 7 do for i = 0, 4 do
            local c = win
            if lit then c = glow[clamp(3 - floor(j / 3), 1, 3)] end
            img:drawPixel(wx + i, wy + j, c)
          end end
          rect(img, wx, wy + 8, 5, 1, wall[3])  -- sill
        end
      end
    end
    -- shell holes
    for k = 1, floor(rnd() * 3) do
      local hx, hy, hr = x + 6 + floor(rnd() * (w - 12)), base - floor(rnd() * h * 0.7) - 10, 3 + floor(rnd() * 5)
      for j = -hr, hr do for i = -hr, hr do
        if i * i + j * j < hr * hr * (0.6 + 0.4 * hash(i, j)) and hy + j > tops[clamp(hx - x + i, 0, w - 1)] then
          put(img, hx + i, hy + j, (i < -hr * 0.5) and wall[1] or win)
        end
      end end
    end
    x = x + w + 10 + floor(rnd() * 40)
  end
  -- telephone poles + sagging wires
  local pole = hex("#17161b")
  local px = {}
  for i = 0, 7 do px[#px + 1] = 40 + i * 120 + floor(rnd() * 20) end
  for _, p in ipairs(px) do
    rect(img, p, H - 92, 2, 92, pole); rect(img, p - 6, H - 88, 14, 1, pole); rect(img, p - 4, H - 82, 10, 1, pole)
  end
  for i = 1, #px do
    local a, b = px[i], (i < #px) and px[i + 1] or (px[1] + W)
    for _, yo in ipairs({ -88, -82 }) do
      for xx = a, b do
        local t = (xx - a) / (b - a)
        putw(img, xx, H + yo + 1 + floor(9 * 4 * t * (1 - t)), pole)
      end
    end
  end
  -- ruined low walls + rubble mounds closing every gap down to the ground
  local rub = R{ "#18171c", "#201f25", "#2a2830", "#36333b" }
  local low = R{ "#1c1b21", "#26242b", "#302d35", "#3c3840" }
  local lx = 0
  while lx < W do                                   -- broken low walls / fences
    local w = 20 + floor(rnd() * 50); local h = 16 + floor(rnd() * 22)
    if rnd() < 0.75 then
      for i = 0, w - 1 do
        local th = h - floor(vnoise((lx + i) / 4, 11, nil) * 9)
        for y = H - th, H - 1 do
          local c = low[2]
          if i < 2 then c = low[4] elseif y == H - th then c = low[3] elseif i > w - 2 then c = low[1] end
          if (y % 6 == 0 or (y % 12 < 6 and (lx + i) % 9 == 0) or (y % 12 >= 6 and (lx + i + 4) % 9 == 0)) and bayer(lx + i, y) > 0.4 then c = low[1] end
          putw(img, lx + i, y, c)
        end
      end
    end
    lx = lx + w + floor(rnd() * 16)
  end
  for xx = 0, W - 1 do                               -- rubble mounds (periodic noise)
    local h = floor(8 + 16 * vnoise(xx / 18, 5, W / 18) + 7 * vnoise(xx / 5, 9, W / 5))
    for y = H - h, H - 1 do
      local t = (y - (H - h)) / h
      local c = rub[clamp(4 - floor(t * 3 + bayer(xx, y) * 1.2), 1, 4)]
      if hash(xx, y) > 0.93 then c = rub[4] end
      img:drawPixel(xx, y, c)
    end
  end
  save(img, "bg_mid")
end

-- ------------------------------------------------------- NEAR TREES -----
do
  local W, H = 960, 140
  local img = Image(W, H, ColorMode.RGB)
  local c1, c2, c3 = hex("#131512"), hex("#1b1e19"), hex("#262a22")
  local function branch(x, y, ang, len, th)
    for i = 0, len do
      local bx, by = x + cos(ang) * i, y + sin(ang) * i
      local t = th * (1 - i / (len + 1))
      for j = -floor(t), floor(t) do putw(img, floor(bx + j * 0.5), floor(by), (j <= -floor(t) + 0) and c3 or c2) end
      putw(img, floor(bx), floor(by), c2)
    end
    if len > 6 then
      local ex, ey = x + cos(ang) * len, y + sin(ang) * len
      branch(ex, ey, ang - 0.5 - rnd() * 0.3, floor(len * 0.6), th * 0.6)
      branch(ex, ey, ang + 0.4 + rnd() * 0.3, floor(len * 0.55), th * 0.6)
    end
  end
  for i = 0, 6 do
    local tx = 60 + i * 140 + floor(rnd() * 40)
    branch(tx, H - 1, -pi / 2 + (rnd() - 0.5) * 0.15, 34 + floor(rnd() * 20), 3.2)
  end
  -- scrub / bushes along the base
  for xx = 0, W - 1 do
    local h = floor(6 + 10 * vnoise(xx / 14, 1, W / 14) + 6 * vnoise(xx / 5, 7, W / 5))
    for y = H - h, H - 1 do
      local c = c1
      if y == H - h then c = c3 elseif y < H - h + 3 then c = c2 end
      img:drawPixel(xx, y, c)
    end
  end
  -- broken fence
  for fx = 0, W - 1, 22 do
    if rnd() < 0.7 then
      local h = 14 + floor(rnd() * 6)
      rect(img, fx, H - h - 4, 2, h, c2); put(img, fx, H - h - 4, c3)
    end
  end
  save(img, "bg_near")
end

-- -------------------------------------------------------- GROUND TILE ---
do
  local W, H = 256, 64
  local img = Image(W, H, ColorMode.RGB)
  local dirt = R{ "#1a140e", "#241b13", "#2f2419", "#3b2d1f", "#4a3826", "#5a4530" }
  local grass = R{ "#1f2714", "#2c3619", "#3a4520", "#4e5a2a", "#6a7536" }
  local top = 6
  for y = top, H - 1 do
    for x = 0, W - 1 do
      local n = vnoise(x / 6, y / 4, W / 6) * 0.55 + vnoise(x / 2, y / 2, W / 2) * 0.25
      local t = 0.82 - (y - top) / (H - top) * 0.65 + (n - 0.4) * 0.45
      img:drawPixel(x, y, dramp(dirt, t, x, y))
    end
  end
  -- strata
  for _, sy in ipairs({ 22, 37, 52 }) do
    for x = 0, W - 1 do
      local y = sy + floor(2.5 * sin(x / W * 2 * pi * 3 + sy))
      putw(img, x, y, dirt[2]); if hash(x, sy) > 0.6 then putw(img, x, y - 1, dirt[4]) end
    end
  end
  -- pebbles
  for i = 1, 70 do
    local x, y = floor(rnd() * W), top + 4 + floor(rnd() * (H - top - 6))
    local r = rnd() < 0.2 and 2 or 1
    for j = -r, r - 1 do for k = -r, r do
      if j * j + k * k <= r * r then putw(img, x + k, y + j, (j < 0 and k < 1) and hex("#6a5c4c") or hex("#3d342b")) end
    end end
    putw(img, x - 1, y - 1, hex("#857560"))
  end
  -- grass band + tufts poking up
  for x = 0, W - 1 do
    local g = 3 + floor(3 * vnoise(x / 5, 2, W / 5))
    for y = top - 1, top + g do putw(img, x, y, (y == top - 1) and grass[4] or dramp(grass, 0.75 - (y - top) / 7, x, y)) end
    putw(img, x, top + g + 1, dirt[2])
    if hash(x, 9) > 0.55 then
      local h = 1 + floor(hash(x, 4) * 5)
      for y = top - 1 - h, top - 1 do putw(img, x, y, y == top - 1 - h and grass[5] or grass[3]) end
    end
  end
  save(img, "ground")
end

-- ---------------------------------------------------------------- PROPS --
local function shadeBox(img, x, y, w, h, ramp, opts)
  for j = 0, h - 1 do for i = 0, w - 1 do
    local t = 0.55
    if i == 0 or j == 0 then t = 0.9 elseif i == w - 1 or j == h - 1 then t = 0.15 end
    put(img, x + i, y + j, dramp(ramp, t + (opts and opts.bias or 0), x + i, y + j))
  end end
end
local OUTL = hex("#0b0907")
do -- wooden ammo crate 30x26 (top face 4px)
  local img = Image(30, 26, ColorMode.RGB)
  local wood = R{ "#2a1c10", "#3c2916", "#52391f", "#6a4b2a", "#86623a", "#a07a4a" }
  local metal = R{ "#1a1c1f", "#2d3035", "#474b52", "#686d75" }
  -- top face
  for j = 1, 4 do for i = 1 + (4 - j), 28 - (4 - j) * 0 do put(img, i, j, dramp(wood, 0.95 - j * 0.04, i, j)) end end
  -- front
  for j = 5, 24 do for i = 1, 28 do
    local plank = floor((j - 5) / 5)
    local t = 0.62 - (j - 5) / 60 + ((j - 5) % 5 == 0 and -0.35 or 0) + (hash(i, plank) - 0.5) * 0.1
    if (i + plank * 7) % 13 == 0 and j % 5 ~= 0 then t = t - 0.15 end -- grain
    put(img, i, j, dramp(wood, t, i, j))
  end end
  -- side darker
  for j = 5, 24 do put(img, 1, j, wood[2]) end
  -- metal corners & stencil
  for _, c in ipairs({ { 1, 5 }, { 25, 5 }, { 1, 21 }, { 25, 21 } }) do shadeBox(img, c[1], c[2], 4, 4, metal) end
  local st = hex("#c9b88a")
  for _, p in ipairs({ { 10, 12 }, { 11, 12 }, { 12, 12 }, { 14, 12 }, { 16, 12 }, { 17, 12 }, { 18, 12 }, { 10, 14 }, { 12, 14 }, { 14, 14 }, { 16, 14 }, { 18, 14 }, { 10, 16 }, { 11, 16 }, { 12, 16 }, { 14, 16 }, { 15, 16 }, { 16, 16 }, { 18, 16 } }) do
    if hash(p[1], p[2]) > 0.25 then put(img, p[1], p[2], st) end
  end
  outline(img, OUTL); save(img, "prop_crate")
end
do -- sandbag wall 50x24
  local img = Image(50, 24, ColorMode.RGB)
  local sand = R{ "#2e2618", "#4a3d27", "#665536", "#85704a", "#a08a5e", "#b8a272" }
  local rows = { { y = 15, n = 5, x0 = 1 }, { y = 8, n = 4, x0 = 6 }, { y = 1, n = 3, x0 = 11 } }
  for _, r in ipairs(rows) do
    for b = 0, r.n - 1 do
      local bx, by = r.x0 + b * 10, r.y
      for j = 0, 8 do for i = 0, 10 do
        local nx, ny = (i - 5) / 5.6, (j - 4) / 4.6
        local d = nx * nx + ny * ny * 1.2
        if d < 1 then
          local nz = sqrt(1 - math.min(1, d))
          local I = -0.45 * nx - 0.7 * ny + 0.5 * nz
          if i == 5 and j < 3 then I = I - 0.4 end -- tie seam
          put(img, bx + i, by + j, dramp(sand, I * 0.8 + 0.25, bx + i, by + j))
        end
      end end
    end
  end
  outline(img, OUTL); save(img, "prop_sandbags")
end
do -- oil drum 16x22
  local img = Image(16, 22, ColorMode.RGB)
  local rust = R{ "#1c1410", "#33221a", "#4d3022", "#6b412b", "#8a5636", "#a86c44" }
  for j = 1, 20 do for i = 1, 14 do
    local nx = (i - 7.5) / 6.5
    local I = 0.75 - nx * 0.6 - abs(nx) * 0.3
    if j == 4 or j == 11 or j == 17 then I = I + 0.25 end
    if hash(i, j) > 0.85 then I = I - 0.3 end
    put(img, i, j, dramp(rust, I, i, j))
  end end
  for i = 2, 13 do put(img, i, 1, rust[5]) end
  outline(img, OUTL); save(img, "prop_barrel")
end
do -- concrete jersey barrier 40x22
  local img = Image(40, 22, ColorMode.RGB)
  local con = R{ "#2a2a2c", "#3c3c3f", "#525256", "#6a6a6e", "#828287", "#9a9a9e" }
  for j = 1, 20 do
    local inset = j < 10 and floor((10 - j) * 0.5) or 0
    for i = 1 + inset, 38 - inset do
      local t = 0.6 - j / 60 + (hash(i, j) - 0.5) * 0.18
      if j < 10 and i < 1 + inset + 2 then t = t + 0.3 end
      if j == 1 then t = 0.95 end
      if (i == 13 or i == 27) and j > 3 then t = t - 0.3 end
      put(img, i, j, dramp(con, t, i, j))
    end
  end
  -- hazard stripes
  for i = 3, 36 do if floor((i + 0) / 3) % 2 == 0 then put(img, i, 14, hex("#b8952e")); put(img, i, 15, hex("#8a6e20")) end end
  outline(img, OUTL); save(img, "prop_barrier")
end
do -- czech hedgehog 28x22 (decor)
  local img = Image(28, 22, ColorMode.RGB)
  local st = R{ "#141516", "#232528", "#383b40", "#53575d" }
  local function beam(x0, y0, x1, y1)
    local n = 40
    for i = 0, n do local x, y = x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n
      put(img, floor(x), floor(y), st[3]); put(img, floor(x) + 1, floor(y), st[2]); put(img, floor(x), floor(y) - 1, st[4]) end
  end
  beam(2, 20, 24, 3); beam(4, 4, 25, 20); beam(13, 1, 14, 21)
  outline(img, OUTL); save(img, "prop_hedgehog")
end
do -- barbed wire 60x16 (decor)
  local img = Image(60, 16, ColorMode.RGB)
  local w1, w2, post = hex("#55585c"), hex("#2c2e31"), hex("#3a2a1a")
  rect(img, 2, 2, 2, 14, post); rect(img, 56, 3, 2, 13, post)
  for i = 0, 240 do
    local t = i / 240
    local x = 4 + t * 52 + sin(t * 2 * pi * 9) * 3
    local y = 9 + cos(t * 2 * pi * 9) * 5
    put(img, floor(x), floor(y), (cos(t * 2 * pi * 9) < 0) and w1 or w2)
  end
  save(img, "prop_wire")
end
do -- foreground weeds 128x26 (drawn in front, dark)
  local img = Image(128, 26, ColorMode.RGB)
  local a, b = hex("#0b0c09"), hex("#141710")
  for x = 0, 127 do
    if hash(x, 3) > 0.35 then
      local h = floor(4 + hash(x, 5) * 20 * vnoise(x / 9, 1, 128 / 9))
      local lean = (hash(x, 8) - 0.5) * 0.4
      for j = 0, h do putw(img, floor(x + lean * j), 25 - j, (j > h - 2) and b or a) end
    end
  end
  save(img, "fg_weeds")
end

-- ------------------------------------------------------------------ FX --
do -- muzzle flash: 4 frames of 24x16, origin at (0,8)
  local W, H, N = 24, 16, 4
  local img = Image(W * N, H, ColorMode.RGB)
  local fl = { hexa("#fff8dc", 255), hexa("#ffe08a", 255), hexa("#ffaa44", 255), hexa("#e0602a", 255) }
  for f = 0, N - 1 do
    local len = ({ 20, 15, 22, 11 })[f + 1]
    for y = 0, H - 1 do for x = 0, W - 1 do
      local dx, dy = x, y - 7.5
      local core = (dx / len) ^ 1.2 + (abs(dy) / (3.2 - dx / len * 2.4)) ^ 2
      local star = 0
      for k = 0, 2 do
        local ang = (k - 1) * (0.7 + f * 0.08)
        local ax, ay = cos(ang), sin(ang)
        local along = dx * ax + dy * ay
        local perp = abs(-dx * ay + dy * ax)
        if along > 0 and along < len * (k == 1 and 1 or 0.45) and perp < 1.2 - along / (len * 1.3) then star = 1 end
      end
      local c
      if core < 0.25 then c = fl[1] elseif core < 0.55 then c = fl[2] elseif core < 0.95 then c = fl[3]
      elseif star == 1 then c = fl[3] elseif core < 1.25 and bayer(x, y) > 0.5 then c = fl[4] end
      if c then img:drawPixel(f * W + x, y, c) end
    end end
  end
  save(img, "fx_muzzle")
end
do -- explosion 10 frames 64x64
  local W, N = 64, 10
  local img = Image(W * N, W, ColorMode.RGB)
  local fire = { hex("#fff4cc"), hex("#ffd36a"), hex("#ff9a3a"), hex("#d8542a"), hex("#8a2e1e") }
  local smoke = { hex("#1a1716"), hex("#2b2624"), hex("#3e3734"), hex("#544b45") }
  for f = 0, N - 1 do
    local t = f / (N - 1)
    local rad = 8 + 22 * t ^ 0.6
    for y = 0, W - 1 do for x = 0, W - 1 do
      local dx, dy = x - 32, y - 36 + t * 8
      local d = sqrt(dx * dx + dy * dy)
      local n = vnoise(x / 5 + f * 0.7, y / 5, nil)
      local r = rad * (0.75 + 0.45 * n)
      if d < r then
        local k = d / r
        local heat = (1 - k) * (1.2 - t * 1.3) + n * 0.25
        local c
        if heat > 0.85 then c = fire[1] elseif heat > 0.65 then c = fire[2] elseif heat > 0.45 then c = fire[3]
        elseif heat > 0.28 then c = fire[4] elseif heat > 0.15 then c = fire[5]
        else
          local s = 0.5 + 0.5 * (-dy / r) + n * 0.4 - t * 0.2
          c = smoke[clamp(floor(s * 4) + 1, 1, 4)]
        end
        if t > 0.7 and bayer(x, y) < (t - 0.7) * 3 then c = nil end
        if c then img:drawPixel(f * W + x, y, c) end
      end
    end end
  end
  save(img, "fx_explosion")
end
do -- dust puff 6 frames 20x12, impact spark 4 frames 10x10
  local img = Image(20 * 6, 12, ColorMode.RGB)
  local d = { hexa("#6e5f4c", 255), hexa("#8c7a62", 255), hexa("#a89478", 255) }
  for f = 0, 5 do
    local t = f / 5
    for k = 0, 4 do
      local cx, cy, r = 10 + (k - 2) * (2 + t * 4), 9 - t * 4 - (k % 2) * 2, 2.2 + t * 2.5 - abs(k - 2) * 0.4
      for y = 0, 11 do for x = 0, 19 do
        local dd = sqrt((x - cx) ^ 2 + (y - cy) ^ 2)
        if dd < r and bayer(x, y) > t * 0.9 then img:drawPixel(f * 20 + x, y, d[clamp(3 - floor(dd / r * 2.5) - (y > cy and 1 or 0), 1, 3)]) end
      end end
    end
  end
  save(img, "fx_dust")
  local sp = Image(10 * 4, 10, ColorMode.RGB)
  local sc = { hex("#fff4cc"), hex("#ffcf6a"), hex("#ff8a3a") }
  for f = 0, 3 do
    for a = 0, 5 do
      local ang = a / 6 * 2 * pi + f
      for r = 0, 4 - f do
        local x, y = floor(5 + cos(ang) * (r + f)), floor(5 + sin(ang) * (r + f))
        if x >= 0 and x < 10 and y >= 0 and y < 10 then sp:drawPixel(f * 10 + x, y, sc[clamp(r + 1 - (f > 1 and 0 or 1), 1, 3)]) end
      end
    end
    if f < 2 then sp:drawPixel(f * 10 + 5, 5, sc[1]) end
  end
  save(sp, "fx_spark")
end
