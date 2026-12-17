-- ============================================================================
--  FRONTLINE - weapon & attachment sprites, drawn in Aseprite.
--  Every gun is a separate sprite so the game can compose any loadout on the
--  soldier at runtime: weapon + muzzle device + optic + underbarrel + rail
--  accessory + magazine.  All coordinates are in the weapon's LOCAL frame:
--  +x forward, +y down, origin = the point the soldier's hands are rigged to
--  (rear grip at (-1.6, 3.4), fore grip at (7.2, 1.6)).
--    aseprite -b --script-param out=<dir> --script weapons.lua
--  Writes  weapons.png (atlas), weapons.aseprite, weapons.meta.json
-- ============================================================================
local OUT = app.params.out or "."
local floor, ceil, sin, cos, pi, sqrt, abs = math.floor, math.ceil, math.sin, math.cos, math.pi, math.sqrt, math.abs
local function clamp(v, a, b) return v < a and a or (v > b and b or v) end
local function hex(s)
  local r, g, b = s:match("#(%x%x)(%x%x)(%x%x)")
  return app.pixelColor.rgba(tonumber(r, 16), tonumber(g, 16), tonumber(b, 16), 255)
end
local function R(t) local r = {} for i, s in ipairs(t) do r[i] = hex(s) end return r end
local OUTLINE = hex("#050506")

local RAMP = {
  metal  = R{ "#08090b", "#17191d", "#282b31", "#3d414a", "#5c616c" },
  poly   = R{ "#0a0a09", "#1a1a18", "#2a2926", "#3b3a36", "#514f4a" },
  wood   = R{ "#150d06", "#2c1b0d", "#472b15", "#66411f", "#855a2e" },
  tan    = R{ "#17140c", "#342d1c", "#544a30", "#766945", "#9a8a5c" },
  olive  = R{ "#10130b", "#222a16", "#353f22", "#4b5832", "#667646" },
  brass  = R{ "#1a1206", "#3d2c10", "#6a4f1c", "#9a7629", "#c49d3c" },
  red    = R{ "#2a0806", "#5a120d", "#8c1f16", "#b8301f", "#e0482e" },
  orange = R{ "#2a1204", "#6a3008", "#b0560e", "#e07a1c", "#ffa640" },
  glass  = R{ "#0b1a22", "#173744", "#25596b", "#3f8aa3", "#7fc4d8" },
  rdot   = R{ "#2a0806", "#5a120d", "#8c1f16", "#d83a2a", "#ff8a6a" },
  lamp   = R{ "#2a2208", "#5c4a14", "#a08a2c", "#e0c850", "#fff0a0" },
}

-- --------------------------------------------------------------- painter --
local function newImg(w, h) return Image(w, h, ColorMode.RGB) end
local function shadeIdx(f, th)
  if th < 1.6 then return f < 0.5 and 4 or 3 end
  if f < 0.24 then return 5 elseif f < 0.55 then return 4 elseif f < 0.8 then return 3 else return 2 end
end
-- pieces: { x0, x1, y0, y1, ramp, skew=, shift=, flat=, pix=function(lx,ly,f)->color|nil }
local function paint(img, pieces, ox, oy, s)
  s = s or 1
  for _, p in ipairs(pieces) do
    local x0, x1, y0, y1, r = p[1], p[2], p[3], p[4], p[5]
    local sk = p.skew or 0
    local lo, hi = math.min(x0, x0 + sk * (y1 - y0)), math.max(x1, x1 + sk * (y1 - y0))
    for py = floor(oy + y0 * s) - 1, ceil(oy + y1 * s) + 1 do
      for px = floor(ox + lo * s) - 1, ceil(ox + hi * s) + 1 do
        if px >= 0 and py >= 0 and px < img.width and py < img.height then
          local lx, ly = (px + 0.5 - ox) / s, (py + 0.5 - oy) / s
          if ly >= y0 and ly < y1 then
            local sx = lx - sk * (ly - y0)
            if sx >= x0 and sx < x1 then
              local f = (ly - y0) / (y1 - y0)
              local ci = p.flat or shadeIdx(f, (y1 - y0) * s)
              ci = clamp(ci - (p.shift or 0), 2, 5)
              local c = r[ci]
              if p.pix then local o = p.pix(sx - x0, ly - y0, f, ci); if o then c = o end end
              img:drawPixel(px, py, c)
            end
          end
        end
      end
    end
  end
end
local function dot(img, ox, oy, x, y, col, s)
  s = s or 1
  local px, py = floor(ox + x * s), floor(oy + y * s)
  if px >= 0 and py >= 0 and px < img.width and py < img.height then img:drawPixel(px, py, col) end
end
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
local function grooves(col, every, off, which)   -- vertical grooves for pix functions
  return function(lx, ly, f, ci) if floor(lx + (off or 0)) % every == 0 then return col end end
end

-- -------------------------------------------------------------- weapons --
-- cell + pivot of every weapon sprite
local CW, CH, PX, PY = 84, 36, 26, 20
local M, P, D, T, O = RAMP.metal, RAMP.poly, RAMP.wood, RAMP.tan, RAMP.olive
local function pistolGrip(r, x, y1, skew) return { x or -2.2, (x or -2.2) + 2.0, 2.1, y1 or 5.2, r or P, skew = skew or -0.38 } end

local WEAPONS = {}
local function W(id, def) def.id = id; WEAPONS[#WEAPONS + 1] = def end

W("m4a1", { name = "M4A1", mag = "stick",
  pieces = {
    { -12.5, -6.5, -1.4, 2.6, P },                        -- stock
    { -12.6, -12.0, -1.6, 2.8, M, shift = 1 },            -- butt pad
    { -6.5, -3.5, -1.0, 0.6, M },                         -- buffer tube
    { -3.5, 5.0, -2.2, 0.2, M },                          -- upper receiver
    { -3.5, 4.0, 0.2, 2.1, M, shift = 1 },                -- lower receiver
    { -3.5, 12.0, -2.9, -2.2, M, shift = 1 },             -- picatinny rail
    { 5.0, 12.0, -2.2, 1.0, P },                          -- handguard
    { 12.0, 17.2, -1.2, 0.2, M },                         -- barrel
    { 10.6, 11.8, -4.4, -2.9, M },                        -- front sight post
    { 17.2, 18.8, -1.7, 0.7, M, shift = 1 },              -- A2 flash hider
    { -3.0, -1.6, -3.7, -2.9, M },                        -- rear sight
    pistolGrip(),
  },
  tip = { 17.2, -0.5 }, bare = { 18.8, -0.5 }, opt = { 1.0, -2.9 }, und = { 8.5, 1.0 }, side = { 9.0, -0.6 },
  mag_at = { 1.7, 2.1 }, port = { 1.0, -1.4 } })

W("ak47", { name = "AK-47", mag = "banana",
  pieces = {
    { -13.6, -6.2, -1.2, 3.0, D, skew = 0.12 },           -- wooden stock
    { -13.8, -13.0, -1.4, 3.4, M, shift = 1 },            -- butt plate
    { -6.2, 4.6, -2.0, 1.3, M },                          -- receiver
    { -5.6, 3.6, -2.7, -2.0, M, shift = 1 },              -- dust cover
    { -1.6, -0.4, -3.6, -2.7, M },                        -- rear sight
    { 4.6, 12.0, -2.4, -1.0, M },                         -- gas tube
    { 4.6, 11.8, -1.0, 2.0, D },                          -- wooden handguard
    { 11.8, 19.0, -1.1, 0.1, M },                         -- barrel
    { 17.2, 18.4, -3.2, -1.1, M },                        -- front sight
    { 12.0, 13.6, -2.6, -1.0, M, shift = 1 },             -- gas block
    { 19.0, 20.8, -1.7, 0.7, M, shift = 1 },              -- muzzle nut
    { -2.4, -0.4, 1.3, 5.2, D, skew = -0.3 },             -- wooden grip
  },
  tip = { 19.0, -0.5 }, bare = { 20.8, -0.5 }, opt = { -0.5, -2.7 }, und = { 8.2, 2.0 }, side = { 8.0, -1.0 },
  mag_at = { 3.2, 1.3 }, port = { 1.0, -1.2 } })

W("g3", { name = "G3", mag = "box",
  pieces = {
    { -14.0, -5.5, -1.6, 2.4, P },                        -- stock
    { -14.2, -13.4, -1.8, 2.6, M, shift = 1 },
    { -5.5, 5.5, -2.2, 1.6, M },                          -- receiver
    { 5.5, 14.5, -2.0, 1.8, P, pix = function(lx, ly, f) if ly > 0.9 and ly < 2.1 and floor(lx) % 2 == 0 then return RAMP.poly[1] end end },
    { 14.5, 20.5, -1.2, 0.2, M },                         -- barrel
    { 20.5, 22.4, -1.6, 0.6, M, shift = 1 },
    { 18.0, 19.2, -3.8, -1.2, M },                        -- front sight
    { -3.2, -1.2, -3.4, -2.2, M },                        -- rear drum sight
    { -4.5, 4.0, -2.9, -2.2, M, shift = 1 },
    pistolGrip(),
  },
  tip = { 20.5, -0.5 }, bare = { 22.4, -0.5 }, opt = { 0.5, -2.9 }, und = { 9.0, 1.8 }, side = { 10.0, -0.2 },
  mag_at = { 1.8, 1.6 }, port = { 1.5, -1.2 } })

W("mp5", { name = "MP5", mag = "curved",
  pieces = {
    { -10.5, -4.0, -0.8, 0.8, M },                        -- skeleton stock
    { -10.8, -9.6, -1.8, 2.4, P },
    { -4.0, 6.0, -2.0, 1.8, M },                          -- receiver
    { 6.0, 12.5, -2.0, 1.6, P },                          -- handguard
    { 12.5, 16.0, -1.0, 0.1, M },                         -- barrel
    { 12.0, 13.6, -3.4, -2.0, M },                        -- front hood
    { -3.2, -1.6, -3.0, -2.0, M },                        -- rear drum
    { -4.0, 6.0, -2.6, -2.0, M, shift = 1 },
    pistolGrip(),
  },
  tip = { 16.0, -0.5 }, bare = { 16.0, -0.5 }, opt = { 0.5, -2.6 }, und = { 8.5, 1.6 }, side = { 9.0, -0.2 },
  mag_at = { 2.6, 1.8 }, port = { 1.0, -1.2 } })

W("vector", { name = "VECTOR", mag = "smg",
  pieces = {
    { -9.5, -5.5, -1.2, 2.4, P, skew = 0.25 },            -- folding stock
    { -5.5, 9.5, -2.6, 2.2, M },                          -- body
    { -6.0, -4.0, -3.4, -2.6, M, shift = 1 },
    { -5.5, 10.0, -3.3, -2.6, M, shift = 1 },             -- rail
    { 9.5, 13.0, -2.4, 1.6, P },                          -- front block
    { 13.0, 15.0, -1.1, 0.3, M },                         -- barrel
    { 3.0, 9.0, -1.8, 1.6, P, shift = 1, pix = function(lx, ly) if floor(lx) % 3 == 0 and ly > 0.6 then return RAMP.poly[1] end end },
    pistolGrip(P, -2.2, 5.4, -0.55),
  },
  tip = { 15.0, -0.4 }, bare = { 15.0, -0.4 }, opt = { 0.5, -3.3 }, und = { 10.5, 1.6 }, side = { 11.0, -0.3 },
  mag_at = { 1.2, 2.2 }, port = { 1.5, -1.6 } })

W("p90", { name = "P90", mag = "p90",
  pieces = {
    { -9.5, 9.5, -0.4, 1.0, P },                          -- body under the top magazine
    { -9.5, -3.4, 1.0, 3.2, P },                          -- rear / butt section
    { -9.8, -8.9, -0.4, 3.6, M, shift = 1 },              -- butt pad
    { 6.8, 9.6, 1.0, 3.8, P },                            -- front pillar of the thumb loop
    { 0.6, 9.6, 2.6, 3.9, P },                            -- bottom beam of the loop (open hole above it)
    { -3.4, 0.6, 1.0, 2.3, M, shift = 1 },                -- ejection / fire-control housing
    { -4.6, -3.6, -0.9, -0.4, M },                        -- rear sight
    { 9.6, 13.8, -0.2, 1.0, M },                          -- barrel
    { 13.8, 15.4, -0.6, 1.4, M, shift = 1 },              -- flash hider
    { 5.0, 6.4, -0.9, -0.4, M },                          -- front sight
    pistolGrip(P, -1.6, 5.4, -0.1),
  },
  tip = { 13.8, 0.4 }, bare = { 15.4, 0.4 }, opt = { 1.0, -3.8 }, und = { 8.2, 3.9 }, side = { 10.5, 0.2 },
  mag_at = { -5.0, -3.8 }, port = { 0.5, 0.4 } })

W("m870", { name = "M870", mag = "shell",
  pieces = {
    { -14.2, -6.0, -1.0, 2.8, D, skew = 0.18 },           -- wooden stock
    { -14.4, -13.6, -1.2, 3.2, M, shift = 1 },
    { -6.0, 2.5, -1.8, 1.4, M },                          -- receiver
    { 2.5, 18.5, -1.3, -0.1, M },                         -- barrel
    { 2.5, 16.5, -0.1, 1.1, M, shift = 1 },               -- magazine tube
    { 5.5, 12.0, 0.4, 2.6, D, pix = function(lx, ly) if floor(lx) % 2 == 0 and ly > 0.4 and ly < 1.9 then return RAMP.wood[2] end end },  -- pump
    { 17.6, 18.4, -2.2, -1.3, M },                        -- bead
    { -2.2, -0.6, 1.4, 4.4, D, skew = -0.2 },             -- grip
    { -3.0, -1.0, -0.2, 0.6, M, flat = 2 },               -- ejection port
  },
  tip = { 18.5, -0.7 }, bare = { 18.5, -0.7 }, opt = { -1.0, -1.8 }, und = { 14.0, 1.1 }, side = { 12.5, 1.1 },
  mag_at = { 6.0, 1.0 }, port = { -1.5, 0.0 } })

W("aa12", { name = "AA-12", mag = "aa12",
  pieces = {
    { -12.8, -5.5, -1.8, 2.8, P },
    { -13.0, -12.2, -2.0, 3.0, M, shift = 1 },
    { -5.5, 6.5, -2.6, 2.2, M },
    { -5.5, 9.0, -3.3, -2.6, M, shift = 1 },
    { 6.5, 14.0, -2.2, 1.8, P, pix = grooves(RAMP.poly[1], 3, 0) },
    { 14.0, 20.0, -1.8, 0.2, M },
    { 20.0, 21.8, -2.2, 0.6, M, shift = 1 },
    { 18.0, 19.0, -3.2, -1.8, M },
    pistolGrip(P, -2.4, 5.6, -0.3),
  },
  tip = { 20.0, -0.8 }, bare = { 21.8, -0.8 }, opt = { 0.5, -3.3 }, und = { 9.5, 1.8 }, side = { 10.0, -0.4 },
  mag_at = { 2.5, 2.2 }, port = { 1.5, -1.6 } })

W("m249", { name = "M249 SAW", mag = "saw",
  pieces = {
    { -13.0, -6.0, -1.4, 3.0, P },
    { -13.2, -12.4, -1.6, 3.2, M, shift = 1 },
    { -6.0, 6.5, -2.6, 2.0, M },
    { -3.0, 4.5, -3.6, -2.6, M, shift = 1 },              -- feed cover
    { -3.5, 5.0, -3.9, -3.5, M, shift = 1 },              -- rail
    { 6.5, 13.0, -2.2, 1.4, M, pix = grooves(RAMP.metal[2], 3, 0) },
    { 13.0, 21.0, -1.8, 0.4, M, pix = function(lx, ly) if floor(lx) % 2 == 0 and ly > 0.6 and ly < 1.4 then return RAMP.metal[1] end end },
    { 21.0, 23.6, -1.6, 0.8, M, shift = 1 },
    { 17.8, 18.8, -3.4, -1.8, M },                        -- front sight
    pistolGrip(P, -2.4, 5.4, -0.3),
  },
  tip = { 21.0, -0.6 }, bare = { 23.6, -0.6 }, opt = { 0.5, -3.9 }, und = { 9.0, 1.4 }, side = { 10.5, -0.4 },
  mag_at = { -0.5, 2.0 }, port = { 1.0, -2.0 } })

W("m24", { name = "M24", mag = "sbox",
  pieces = {
    { -16.0, -6.0, -1.2, 3.4, O },                        -- stock
    { -14.2, -7.4, -2.2, -1.2, O, shift = 1 },            -- cheek riser
    { -16.2, -15.4, -1.4, 3.6, M, shift = 1 },
    { -6.0, 3.0, -1.8, 1.0, M },                          -- action
    { -6.0, 4.0, -2.4, -1.8, M, shift = 1 },              -- rail
    { -3.4, -1.8, 1.0, 2.6, M },                          -- bolt handle
    { -3.0, -1.4, 2.4, 3.4, M, shift = 1 },
    { 3.0, 30.0, -1.1, 0.1, M },                          -- long barrel
    { 3.0, 15.0, 0.1, 1.8, O },                           -- forend
    { 30.0, 31.6, -1.5, 0.5, M, shift = 1 },
    { -2.4, -0.4, 1.0, 5.0, O, skew = -0.3 },
  },
  tip = { 30.0, -0.5 }, bare = { 31.6, -0.5 }, opt = { -0.5, -2.4 }, und = { 11.0, 1.8 }, side = { 10.0, 0.0 },
  mag_at = { 1.0, 1.0 }, port = { -1.0, -1.0 } })

W("m14", { name = "M14", mag = "box",
  pieces = {
    { -14.0, -4.0, -1.2, 3.2, D, skew = 0.1 },
    { -14.2, -13.4, -1.4, 3.4, M, shift = 1 },
    { -4.0, 4.0, -2.0, 1.0, M },
    { 4.0, 14.0, -0.6, 1.8, D },                          -- handguard
    { 5.0, 12.0, -1.8, -0.6, M },                         -- gas cylinder
    { 14.0, 20.5, -1.1, 0.1, M },
    { 16.5, 17.7, -2.4, -1.1, M },                        -- front sight
    { 20.5, 22.2, -1.5, 0.5, M, shift = 1 },
    { -3.0, -1.4, -3.0, -2.0, M },                        -- aperture rear sight
    { -2.4, -0.4, 1.0, 4.8, D, skew = -0.2 },
  },
  tip = { 20.5, -0.5 }, bare = { 22.2, -0.5 }, opt = { 0.5, -2.0 }, und = { 9.0, 1.8 }, side = { 10.0, -0.2 },
  mag_at = { 1.0, 1.0 }, port = { 0.5, -1.0 } })

W("m82", { name = "M82", mag = "box",
  pieces = {
    { -15.0, -7.0, -1.6, 3.0, P },
    { -15.2, -14.4, -1.8, 3.2, M, shift = 1 },
    { -7.0, 8.0, -2.6, 2.0, M },
    { -4.0, 8.0, -3.4, -2.6, M, shift = 1 },
    { -6.0, -1.0, -4.8, -3.4, M },                        -- carry handle
    { 8.0, 32.0, -1.7, 0.6, M, pix = function(lx, ly) if floor(lx) % 4 == 3 and ly > 0.4 and ly < 1.6 then return RAMP.metal[1] end end },
    { 8.0, 18.0, 0.6, 2.2, P },
    { 32.0, 36.2, -2.3, 1.2, M, shift = 1, pix = function(lx, ly) if floor(lx) % 2 == 1 and ly > 0.6 and ly < 2.6 then return RAMP.metal[1] end end },
    { -2.4, -0.4, 2.0, 5.4, P, skew = -0.3 },
  },
  tip = { 32.0, -0.6 }, bare = { 36.2, -0.6 }, opt = { 0.0, -3.4 }, und = { 12.0, 2.2 }, side = { 12.0, 0.6 },
  mag_at = { 3.5, 2.0 }, port = { -1.0, -1.2 } })

-- boss minigun (drawn at 1.32x to match the larger boss) -------------------
local MINI_S = 1.32
local function miniPieces(spin)
  return {
    { -7.0, 6.0, -3.4, 3.4, M },
    { -6.0, -2.0, 3.4, 9.5, RAMP.brass },
    { -6.5, -3.0, 3.4, 7.5, M, skew = -0.3, shift = 1 },
    { 1.0, 7.0, -6.4, -4.4, M, shift = 1 },
    { 6.0, 9.0, -3.8, 3.0, M, shift = 1 },
    { 9.0, 27.0, -2.6, 2.0, M, pix = function(lx, ly)
        local band = floor((ly) * 1.6 + spin) % 3
        return band == 0 and RAMP.metal[5] or (band == 1 and RAMP.metal[3] or RAMP.metal[2]) end },
    { 19.0, 21.0, -3.0, 2.4, M, shift = 1 },
    { 27.0, 29.5, -3.0, 2.4, M, shift = 1 },
  }
end

-- ----------------------------------------------------------- attachments --
local ATTS = {}   -- { id, slot, img, ax, ay, len }
local function A(id, slot, w, h, ax, ay, pieces, extra, len)
  local img = newImg(w, h)
  paint(img, pieces, 0, 0, 1)
  if extra then extra(img) end
  finish(img)
  -- finish() draws an outline 1px outside, so shift anchor by 0 (cells are padded)
  ATTS[#ATTS + 1] = { id = id, slot = slot, img = img, ax = ax, ay = ay, len = len or 0 }
end
local PADW = 2  -- transparent margin so outlines fit; anchors include it
local function Ap(id, slot, w, h, ax, ay, pieces, extra, len)  -- padded version
  local img = newImg(w + 2 * PADW, h + 2 * PADW)
  paint(img, pieces, PADW, PADW, 1)
  if extra then extra(img, PADW) end
  finish(img)
  ATTS[#ATTS + 1] = { id = id, slot = slot, img = img, ax = ax + PADW, ay = ay + PADW, len = len or 0 }
end

-- muzzle devices (anchor = left centre of the device, which sits on the barrel tip)
Ap("sup", "muzzle", 14, 4, 0, 2, {
  { 0, 14, 0, 4, M, pix = function(lx, ly) if floor(lx) % 4 == 3 then return RAMP.metal[1] end end },
  { 0, 1.4, 0.6, 3.4, RAMP.brass },
  { 13, 14, 0.4, 3.6, M, flat = 2 },
}, nil, 14)
Ap("comp", "muzzle", 5, 4, 0, 2, {
  { 0, 5, 0, 4, M, pix = function(lx, ly) if (floor(lx) == 2) and (ly < 1.2 or ly > 2.8) then return RAMP.metal[1] end end },
}, nil, 5)
Ap("fh", "muzzle", 4, 3, 0, 1.5, {
  { 0, 4, 0, 3, M, pix = function(lx, ly) if lx > 1.6 and ly > 1.0 and ly < 2.0 then return RAMP.metal[1] end end },
}, nil, 4)
Ap("brake", "muzzle", 6, 5, 0, 2.5, {
  { 0, 6, 0, 5, M, shift = 0, pix = function(lx, ly)
      if (floor(lx) == 2 or floor(lx) == 4) and (ly < 1.5 or ly > 3.5) then return RAMP.metal[1] end end },
}, nil, 6)

-- optics (anchor = bottom centre, which sits on the rail)
Ap("reddot", "optic", 7, 6, 3.5, 6, {
  { 0, 7, 5, 6, M },
  { 0.6, 6.4, 1.4, 5, M },
  { 5.6, 7, 0.6, 5, P },
  { 6.0, 7, 2.0, 4.4, RAMP.rdot, flat = 4 },
})
Ap("holo", "optic", 9, 8, 4.5, 8, {
  { 0, 9, 7, 8, M },
  { 0.6, 8.4, 1, 7, P },
  { 1.2, 2.6, 2, 6.4, M, flat = 2 },
  { 6.4, 8.0, 1.6, 6.4, RAMP.glass, flat = 3 },
  { 6.4, 8.0, 3.4, 4.6, RAMP.rdot, flat = 4 },
})
Ap("acog", "optic", 13, 8, 6.5, 8, {
  { 0, 13, 7, 8, M },
  { 3, 5, 6, 7, M, shift = 1 }, { 9, 11, 6, 7, M, shift = 1 },
  { 0.6, 12, 2.6, 7, M },
  { 9.6, 13, 1.8, 7.6, M, shift = 1 },
  { 0.2, 2, 3.4, 6.6, P },
  { 12.2, 13, 3.0, 6.4, RAMP.glass, flat = 4 },
  { 3.0, 9.0, 1.4, 2.6, RAMP.orange, flat = 4 },
})
Ap("scope4", "optic", 17, 8, 8.5, 8, {
  { 0, 17, 7, 8, M },
  { 3, 5, 6, 7, M, shift = 1 }, { 12, 14, 6, 7, M, shift = 1 },
  { 1.0, 16, 3.0, 7, M },
  { 0.0, 2.6, 2.0, 7.6, P },
  { 13.4, 17, 1.6, 7.8, M, shift = 1 },
  { 16.2, 17, 2.8, 6.6, RAMP.glass, flat = 4 },
  { 7, 9.4, 1.0, 3.0, M, shift = 1 },
})
Ap("scope8", "optic", 23, 9, 11.5, 9, {
  { 0, 23, 8, 9, M },
  { 5, 7, 7, 8, M, shift = 1 }, { 15, 17, 7, 8, M, shift = 1 },
  { 1.5, 21, 3.4, 8, M },
  { 0.0, 3.4, 2.0, 8.4, P },
  { 18.2, 23, 1.2, 8.8, M, shift = 1 },
  { 22.0, 23, 2.6, 7.4, RAMP.glass, flat = 4 },
  { 9, 12.4, 0.4, 3.4, M, shift = 1 }, { 12.4, 13.4, 1.2, 3.4, M, flat = 2 },
})

-- underbarrel (anchor = top centre / hinge)
Ap("vgrip", "under", 4, 9, 2, 0, {
  { 0, 4, 0, 1.6, M },
  { 0.4, 3.6, 1.6, 9, P, pix = function(lx, ly) if floor(ly) % 2 == 0 and ly > 2.5 and ly < 8.5 then return RAMP.poly[2] end end },
})
Ap("agrip", "under", 8, 8, 2.5, 0, {
  { 0, 5, 0, 1.6, M },
  { 0.6, 4.4, 1.6, 8, P, skew = 0.55, pix = function(lx, ly) if floor(ly) % 2 == 0 and ly > 2.5 then return RAMP.poly[2] end end },
})
Ap("bipod", "under", 13, 6, 1, 0, {
  { 0, 2.6, 0, 2.2, M },
  { 1, 12.6, 1.2, 2.4, M },
  { 2, 11.6, 2.4, 3.6, M, shift = 1 },
  { 11, 12.8, 0.8, 4.6, M, shift = 1 },
  { 0.4, 2.2, 2.2, 4.4, M, shift = 1 },
})

-- rail accessories (anchor = centre)
Ap("laser", "side", 7, 4, 3, 2, {
  { 0, 6, 0.4, 3.4, M },
  { 5.4, 6.8, 0.8, 3.0, RAMP.red, flat = 5 },
  { 1.0, 4.4, 3.4, 4.0, M, shift = 1 },
  { 1.4, 2.4, 0.4, 1.4, RAMP.red, flat = 4 },
})
Ap("light", "side", 9, 4, 4, 2, {
  { 0, 7.4, 0.4, 3.4, M },
  { 6.4, 8.6, 0, 3.8, M, shift = 1 },
  { 8.2, 9, 0.6, 3.2, RAMP.lamp, flat = 5 },
  { 1.0, 4.4, 3.4, 4.0, M, shift = 1 },
})

-- ------------------------------------------------------------- magazines --
-- anchor = insertion point (top centre); grab = where the hand holds it
local MAGS = {}
local MAGKIND = {
  stick  = { w = 3, h = 7, he = 11, curve = 0 },
  curved = { w = 3, h = 8, he = 12, curve = 1.6 },
  banana = { w = 3, h = 9, he = 14, curve = 3.6 },
  box    = { w = 4, h = 8, he = 12, curve = 0 },
  sbox   = { w = 3, h = 4, he = 7, curve = 0 },
  smg    = { w = 3, h = 6, he = 10, curve = 0 },
  aa12   = { w = 6, h = 9, he = 13, curve = 0 },
}
local function drawVMag(img, ox, oy, w, h, curve, tape)
  for y = 0, h - 1 do
    local off = curve * (y / h) ^ 2
    for x = 0, w - 1 do
      local ci = (x == 0) and 4 or ((x == w - 1) and 2 or 3)
      if y % 3 == 2 and x > 0 and x < w - 1 then ci = 2 end                          -- ribs
      local c = RAMP.poly[ci]
      if y == 0 then c = RAMP.metal[ci] end                                            -- feed lips
      if tape and y >= h - 3 then c = RAMP.orange[clamp(ci + 0, 2, 5)] end
      img:drawPixel(floor(ox + x + off + 0.5), oy + y, c)
    end
  end
end
local function addMag(name, w, h, ax, ay, gx, gy, fn)
  local img = newImg(w + 4, h + 4)
  fn(img, 2, 2)
  finish(img)
  MAGS[#MAGS + 1] = { name = name, img = img, ax = ax + 2, ay = ay + 2, gx = gx + 2, gy = gy + 2 }
end
for kind, d in pairs(MAGKIND) do
  local cw = ceil(d.w + d.curve)
  addMag("mag_" .. kind .. "_std", cw, d.h, d.w / 2, 0, d.w / 2 + d.curve * 0.3, d.h * 0.45, function(img, ox, oy) drawVMag(img, ox, oy, d.w, d.h, d.curve, false) end)
  local ce = ceil(d.w + d.curve * 1.7)
  addMag("mag_" .. kind .. "_ext", ce, d.he, d.w / 2, 0, d.w / 2 + d.curve * 0.5, d.he * 0.45, function(img, ox, oy) drawVMag(img, ox, oy, d.w, d.he, d.curve * 1.7, false) end)
  addMag("mag_" .. kind .. "_fast", cw, d.h, d.w / 2, 0, d.w / 2 + d.curve * 0.3, d.h * 0.45, function(img, ox, oy) drawVMag(img, ox, oy, d.w, d.h, d.curve, true) end)
end
addMag("mag_drum_std", 11, 11, 5, 0, 5, 6, function(img, ox, oy)   -- round drum magazine
  for y = 0, 10 do for x = 0, 10 do
    local dx, dy = x - 5, y - 5.2
    local d = sqrt(dx * dx + dy * dy)
    if d <= 5.2 and y >= 1 then
      local I = (-dx * 0.55 - dy * 0.7 + 1) / 2
      local ci = clamp(floor(I * 3.4) + 2, 2, 5)
      local c = RAMP.poly[ci]
      if d > 3.6 and d < 4.2 then c = RAMP.metal[3] end
      if abs(dx) < 1 and abs(dy) < 1 then c = RAMP.metal[4] end
      img:drawPixel(ox + x, oy + y, c)
    end
  end end
  for x = 3, 7 do img:drawPixel(ox + x, oy, RAMP.metal[3]) end
end)
local function p90mag(img, ox, oy, fast)
  for x = 0, 15 do for y = 0, 3 do
    local ci = (y == 0) and 5 or ((y == 3) and 3 or 4)
    local c = RAMP.tan[ci]
    if y > 0 and y < 3 and x % 2 == 1 and x > 0 and x < 15 then c = RAMP.brass[4] end      -- visible rounds
    if fast and x >= 13 then c = RAMP.orange[ci] end
    img:drawPixel(ox + x, oy + y, c)
  end end
end
addMag("mag_p90_std", 16, 4, 0, 0, 7, 2, function(img, ox, oy) p90mag(img, ox, oy, false) end)
addMag("mag_p90_fast", 16, 4, 0, 0, 7, 2, function(img, ox, oy) p90mag(img, ox, oy, true) end)
addMag("mag_saw_std", 10, 8, 4.5, 0, 4.5, 4, function(img, ox, oy)    -- belt box
  for x = 0, 9 do for y = 0, 7 do
    local ci = (x == 0 or y == 0) and 4 or ((x == 9 or y == 7) and 2 or 3)
    local c = RAMP.olive[ci]
    if y == 3 and x > 1 and x < 8 then c = RAMP.olive[2] end
    img:drawPixel(ox + x, oy + y, c)
  end end
  for x = 1, 8 do img:drawPixel(ox + x, oy - 1, (x % 2 == 0) and RAMP.brass[4] or RAMP.brass[3]) end  -- feeding belt
end)
addMag("mag_saw_fast", 10, 8, 4.5, 0, 4.5, 4, function(img, ox, oy)
  for x = 0, 9 do for y = 0, 7 do
    local ci = (x == 0 or y == 0) and 4 or ((x == 9 or y == 7) and 2 or 3)
    local c = RAMP.olive[ci]
    if y >= 5 then c = RAMP.orange[ci] end
    img:drawPixel(ox + x, oy + y, c)
  end end
  for x = 1, 8 do img:drawPixel(ox + x, oy - 1, (x % 2 == 0) and RAMP.brass[4] or RAMP.brass[3]) end
end)
addMag("mag_shell_std", 3, 5, 1, 0, 1, 2, function(img, ox, oy)     -- shotgun shell
  for y = 0, 4 do for x = 0, 1 do img:drawPixel(ox + x, oy + y, (y >= 4) and RAMP.brass[4] or RAMP.red[x == 0 and 4 or 3]) end end
end)

-- -------------------------------------------------------------- build all --
local items = {}      -- { name, img }
local meta = { weapons = {}, atts = {}, mags = {} }

for _, w in ipairs(WEAPONS) do
  local img = newImg(CW, CH)
  paint(img, w.pieces, PX, PY, 1)
  finish(img)
  items[#items + 1] = { name = "w_" .. w.id, img = img }
  meta.weapons[w.id] = {
    name = w.name, mag = w.mag, tip = w.tip, bare = w.bare, opt = w.opt, und = w.und, side = w.side,
    mag_at = w.mag_at, port = w.port,
  }
end

for spin = 0, 2 do
  local img = newImg(CW + 20, CH + 8)
  paint(img, miniPieces(spin * 1.0), PX, PY + 2, MINI_S)
  finish(img)
  items[#items + 1] = { name = "w_minigun_" .. spin, img = img }
end
meta.minigun = { px = PX, py = PY + 2, muzzle = { 29.5 * MINI_S, -0.3 * MINI_S }, port = { -2 * MINI_S, -3 * MINI_S }, scale = MINI_S }

for _, a in ipairs(ATTS) do
  items[#items + 1] = { name = "a_" .. a.id, img = a.img }
  meta.atts[a.id] = { slot = a.slot, ax = a.ax, ay = a.ay, len = a.len, w = a.img.width, h = a.img.height }
end
for _, m in ipairs(MAGS) do
  items[#items + 1] = { name = m.name, img = m.img }
  meta.mags[m.name] = { ax = m.ax, ay = m.ay, gx = m.gx, gy = m.gy, w = m.img.width, h = m.img.height }
end

-- shelf-pack into an atlas
local AW = 640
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
for _, it in ipairs(items) do
  local p = place[it.name]
  atlas:drawImage(it.img, Point(p.x, p.y))
end
meta.items = place
meta.cell = { w = CW, h = CH, px = PX, py = PY }

local spr = Sprite(AW, AH, ColorMode.RGB)
spr.cels[1].image = atlas
spr.layers[1].name = "weapons"
spr:saveAs(OUT .. "/weapons.aseprite")
spr:saveCopyAs(OUT .. "/weapons.png")

-- tiny JSON serialiser
local function json(v)
  local t = type(v)
  if t == "number" then return string.format("%.3f", v):gsub("%.?0+$", "")
  elseif t == "string" then return '"' .. v .. '"'
  elseif t == "boolean" then return tostring(v)
  elseif t == "table" then
    if #v > 0 then
      local o = {}
      for i, e in ipairs(v) do o[i] = json(e) end
      return "[" .. table.concat(o, ",") .. "]"
    else
      local o = {}
      for k, e in pairs(v) do o[#o + 1] = '"' .. k .. '":' .. json(e) end
      table.sort(o)
      return "{" .. table.concat(o, ",") .. "}"
    end
  end
  return "null"
end
local f = io.open(OUT .. "/weapons.meta.json", "w")
f:write(json(meta)); f:close()
