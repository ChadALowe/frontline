-- ============================================================================
--  FRONTLINE  -  skeletal pixel-art rig for Aseprite
--  Builds every character frame from a jointed puppet:
--    * forward kinematics for spine / head
--    * two-bone IK for arms (hands lock onto the weapon) and legs (feet lock
--      onto the ground)  -> no foot sliding, realistic weight
--    * every limb is a lit capsule; the 3D normal is quantised to a 4-tone
--      material ramp, then inner lines + a silhouette outline are added
--  Run:  aseprite -b --script-param out=<dir> --script rig.lua
-- ============================================================================
local OUT = app.params.out or "."
local sin, cos, sqrt, floor, abs, pi = math.sin, math.cos, math.sqrt, math.floor, math.abs, math.pi
local function clamp(v, a, b) return v < a and a or (v > b and b or v) end
local function lerp(a, b, t) return a + (b - a) * t end
local function smooth(t) t = clamp(t, 0, 1); return t * t * (3 - 2 * t) end

local function hexc(s)
  local r, g, b = s:match("#(%x%x)(%x%x)(%x%x)")
  return app.pixelColor.rgba(tonumber(r, 16), tonumber(g, 16), tonumber(b, 16), 255)
end
local function ramp(t) local r = {} for i, s in ipairs(t) do r[i] = hexc(s) end return r end

-- light: from the upper-left, slightly toward the viewer
local LX, LY, LZ = -0.42, -0.72, 0.55
do local l = sqrt(LX * LX + LY * LY + LZ * LZ); LX, LY, LZ = LX / l, LY / l, LZ / l end

-- ---------------------------------------------------------------- palettes --
-- ramp = { line, dark, mid, light, highlight }
local PAL = {
  player = {
    uniform = ramp{ "#1a1e13", "#2c331f", "#414b2b", "#5a663a", "#76834c" },
    vest    = ramp{ "#272117", "#463b28", "#655638", "#84724b", "#a08d5f" },
    helmet  = ramp{ "#181c11", "#2d341f", "#434d2d", "#5c683d", "#788550" },
    skin    = ramp{ "#3a2417", "#6a412d", "#935e46", "#ba8263", "#d8a585" },
    glove   = ramp{ "#1b1612", "#332a20", "#4b3e30", "#645441", "#7c6a52" },
    boot    = ramp{ "#0e0c0a", "#1d1915", "#2d2721", "#40382e", "#544a3d" },
    metal   = ramp{ "#0b0c0e", "#18191d", "#272a30", "#3b3f47", "#585d67" },
    poly    = ramp{ "#0d0d0c", "#1b1b19", "#2b2a27", "#3e3c37", "#53504a" },
    strap   = ramp{ "#18130d", "#2a2217", "#3b3021", "#50422d", "#64543a" },
    pack    = ramp{ "#171b10", "#283020", "#3a4430", "#4e5a40", "#667254" },
    accent  = ramp{ "#141008", "#2a2416", "#47412a", "#6b6440", "#8f8858" }, -- helmet band
    lens    = hexc("#7fc4d8"), eye = hexc("#120d0a"), outline = hexc("#0b0a07"),
    backpack = true, band = true, kneepad = true,
  },
  enemy = {
    uniform = ramp{ "#121519", "#22272e", "#353c46", "#4a5361", "#64707f" },
    vest    = ramp{ "#151617", "#26282b", "#383b3f", "#4d5157", "#656a71" },
    helmet  = ramp{ "#111316", "#20242a", "#30353d", "#454c56", "#5d6570" },
    skin    = ramp{ "#35221a", "#61402f", "#8a5d48", "#b07f65", "#cca085" },
    glove   = ramp{ "#101012", "#1e1f22", "#2e3034", "#414449", "#565a60" },
    boot    = ramp{ "#0c0b0a", "#1a1816", "#2a2622", "#3c3731", "#4f4940" },
    metal   = ramp{ "#0b0c0e", "#18191d", "#272a30", "#3b3f47", "#585d67" },
    poly    = ramp{ "#120d0a", "#2a1d14", "#45301f", "#61442b", "#7c5a3a" },  -- wood furniture
    strap   = ramp{ "#141210", "#24211c", "#36312a", "#4a4339", "#5e5649" },
    pack    = ramp{ "#121519", "#22272e", "#353c46", "#4a5361", "#64707f" },
    accent  = ramp{ "#2a0806", "#5a120d", "#8c1f16", "#b8301f", "#d9492f" }, -- red armband
    lens    = hexc("#b0503a"), eye = hexc("#120d0a"), outline = hexc("#08090b"),
    backpack = false, band = false, kneepad = false, armband = true,
  },
  boss = {
    uniform = ramp{ "#101114", "#1d2025", "#2c3038", "#3e444f", "#565d6a" },
    vest    = ramp{ "#121316", "#252830", "#3a3f4a", "#545b69", "#717a8a" },  -- plate armour
    helmet  = ramp{ "#0d0e10", "#1b1d22", "#2b2e35", "#40444e", "#5b606c" },
    skin    = ramp{ "#33201a", "#5e3d2f", "#875a47", "#ad7c64", "#c99c82" },
    glove   = ramp{ "#0e0e10", "#1c1c1f", "#2b2b30", "#3d3d44", "#525259" },
    boot    = ramp{ "#0a0908", "#181614", "#27231f", "#38332c", "#4a443b" },
    metal   = ramp{ "#0b0c0e", "#1a1c20", "#2c2f35", "#454a53", "#6a707b" },
    poly    = ramp{ "#1a1206", "#3d2c10", "#6a4f1c", "#9a7629", "#c49d3c" },   -- brass ammo
    strap   = ramp{ "#141210", "#24211c", "#36312a", "#4a4339", "#5e5649" },
    pack    = ramp{ "#101114", "#1d2025", "#2c3038", "#3e444f", "#565d6a" },
    accent  = ramp{ "#2a0806", "#5a120d", "#8c1f16", "#b8301f", "#d9492f" },
    lens    = hexc("#ff5a3a"), eye = hexc("#ff5a3a"), outline = hexc("#060607"),
    backpack = false, band = false, kneepad = true, armband = true, visor = true,
  },
}

-- ----------------------------------------------------------- frame buffer --
local FW, FH, AX, GY, K, RM -- frame size, anchor x, ground y, scale, radius mult
local buf, pid
local function newBuf() buf, pid = {}, {} end
local function idx(x, y) return y * FW + x end

-- project pose-space (designed in a 96x64 frame, anchor 48, ground 62) into frame space
local function P2(x, y) return AX + (x - 48) * K, GY + (y - 62) * K end

local partCounter = 0
local function commit(pixels, r, lines)
  partCounter = partCounter + 1
  local mine = {}
  for _, p in ipairs(pixels) do mine[idx(p[1], p[2])] = true end
  for _, p in ipairs(pixels) do
    local x, y, c = p[1], p[2], p[3]
    if lines then
      for _, d in ipairs({ { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }) do
        local nx, ny = x + d[1], y + d[2]
        local j = idx(nx, ny)
        if not mine[j] and buf[j] and pid[j] ~= partCounter then c = r[1]; break end
      end
    end
    buf[idx(x, y)] = c; pid[idx(x, y)] = partCounter
  end
end

local function shadeIndex(I, shift)
  local i
  if I < 0.12 then i = 2 elseif I < 0.48 then i = 3 elseif I < 0.80 then i = 4 else i = 5 end
  return math.max(2, i - (shift or 0))
end

-- lit capsule a->b with radius r1..r2 (pose space)
local function capsule(ax, ay, bx, by, r1, r2, r, shift, lines, clip)
  ax, ay = P2(ax, ay); bx, by = P2(bx, by); r1, r2 = r1 * K * RM, r2 * K * RM
  local R = math.max(r1, r2)
  local x0, x1 = floor(math.min(ax, bx) - R - 1), floor(math.max(ax, bx) + R + 1)
  local y0, y1 = floor(math.min(ay, by) - R - 1), floor(math.max(ay, by) + R + 1)
  local dx, dy = bx - ax, by - ay
  local l2 = dx * dx + dy * dy
  local px = {}
  for y = math.max(0, y0), math.min(FH - 1, y1) do
    for x = math.max(0, x0), math.min(FW - 1, x1) do
      local cx, cy = x + 0.5, y + 0.5
      local t = l2 > 0 and clamp(((cx - ax) * dx + (cy - ay) * dy) / l2, 0, 1) or 0
      local qx, qy = ax + dx * t, ay + dy * t
      local rr = r1 + (r2 - r1) * t
      local ox, oy = cx - qx, cy - qy
      local d2 = ox * ox + oy * oy
      if d2 <= rr * rr and (not clip or clip(cx, cy)) then
        local nx, ny = ox / rr, oy / rr
        local nz = sqrt(math.max(0, 1 - nx * nx - ny * ny))
        local I = nx * LX + ny * LY + nz * LZ
        px[#px + 1] = { x, y, r[shadeIndex(I, shift)] }
      end
    end
  end
  commit(px, r, lines)
end

-- rigid "model" made of skewed boxes in a local frame (origin ox,oy  angle a)
-- piece = { x0,x1,y0,y1, ramp, skew=, shift=, flat= }
local function model(ox, oy, a, pieces, lines, scale)
  local s = (scale or 1)
  local Ox, Oy = P2(ox, oy)
  local ca, sa = cos(a), sin(a)
  local R = 0
  for _, p in ipairs(pieces) do
    for _, v in ipairs({ p[1], p[2] }) do for _, w in ipairs({ p[3], p[4] }) do
      R = math.max(R, sqrt(v * v + w * w) + abs(p.skew or 0) * abs(p[4] - p[3]))
    end end
  end
  R = R * K * s + 2
  local px = {}
  for y = math.max(0, floor(Oy - R)), math.min(FH - 1, floor(Oy + R)) do
    for x = math.max(0, floor(Ox - R)), math.min(FW - 1, floor(Ox + R)) do
      local cx, cy = x + 0.5 - Ox, y + 0.5 - Oy
      local lx = (cx * ca + cy * sa) / (K * s)
      local ly = (-cx * sa + cy * ca) / (K * s)
      for i = #pieces, 1, -1 do
        local p = pieces[i]
        if ly >= p[3] and ly < p[4] then
          local sx = lx - (p.skew or 0) * (ly - p[3])
          if sx >= p[1] and sx < p[2] then
            local f = (ly - p[3]) / (p[4] - p[3])
            local ci
            if p.flat then ci = p.flat
            elseif f < 0.22 then ci = 5 elseif f < 0.5 then ci = 4 elseif f < 0.8 then ci = 3 else ci = 2 end
            -- light tilts with the object's rotation
            if not p.flat and a < -0.6 then ci = math.max(2, ci - 1) end
            ci = math.max(2, ci - (p.shift or 0))
            local col = p.pix and p.pix(sx, ly) or p[5][ci]
            px[#px + 1] = { x, y, col }
            break
          end
        end
      end
    end
  end
  commit(px, pieces[1][5], lines)
end

local function dot(x, y, col)
  local fx, fy = P2(x, y); fx, fy = floor(fx), floor(fy)
  if fx >= 0 and fx < FW and fy >= 0 and fy < FH and buf[idx(fx, fy)] then buf[idx(fx, fy)] = col end
end

local function outline(col)
  local add = {}
  for y = 0, FH - 1 do for x = 0, FW - 1 do
    if not buf[idx(x, y)] then
      if (x > 0 and buf[idx(x - 1, y)]) or (x < FW - 1 and buf[idx(x + 1, y)]) or
         (y > 0 and buf[idx(x, y - 1)]) or (y < FH - 1 and buf[idx(x, y + 1)]) then
        add[#add + 1] = idx(x, y)
      end
    end
  end end
  for _, i in ipairs(add) do buf[i] = col end
end

-- ------------------------------------------------------------------- IK --
local function ik(ax, ay, tx, ty, l1, l2, sign)
  local dx, dy = tx - ax, ty - ay
  local d0 = sqrt(dx * dx + dy * dy)
  if d0 < 1e-4 then d0 = 1e-4 end
  local ux, uy = dx / d0, dy / d0
  local d = clamp(d0, abs(l1 - l2) + 0.05, l1 + l2 - 0.02)
  local a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  local h = sqrt(math.max(0, l1 * l1 - a * a))
  local mx, my = ax + ux * a, ay + uy * a
  return mx + uy * h * sign, my - ux * h * sign, ax + ux * d, ay + uy * d
end

-- ----------------------------------------------------- weapon grip points --
-- Weapons are NOT baked into the sprites: the hands grip these points on the
-- weapon's local frame and the game draws the real gun (art/weapons.lua) there.
local RIFLE = { rear = { -1.6, 3.4 }, front = { 7.2, 1.6 }, muzzle = { 19.2, -0.5 }, well = { 1.8, 3.2 }, bolt = { -1.5, -1.4 } }
local MINIGUN = { rear = { -4.8, 5.4 }, front = { 4.0, -5.0 }, muzzle = { 30.0, -0.3 }, well = { 0, 3 }, bolt = { 0, -3 } }

-- --------------------------------------------------------- pose / build --
local LEG1, LEG2, ARM1, ARM2, SPINE = 11.5, 11.5, 8.6, 8.2, 15

local function rot(x, y, a) return x * cos(a) - y * sin(a), x * sin(a) + y * cos(a) end

-- Pose fields (pose space): px,py pelvis; lean torso tilt (rad, + = forward);
-- hx,hy head offset from chest; ha head tilt; nax,nay,nfa near ankle/foot angle;
-- fax,fay,ffa far ankle; rx,ry,ra weapon origin rel. chest & angle;
-- nhx,nhy,nhw / fhx,fhy,fhw free-hand target rel. chest + weight; nkn/fkn knee sign
-- mag: "in"|"hand"|"none"
local NUMERIC = { "px","py","lean","hx","hy","ha","nax","nay","nfa","fax","fay","ffa","rx","ry","ra",
                  "nhx","nhy","nhw","fhx","fhy","fhw","dropx","dropy","dropa","dropw" }
local function mix(A, B, t)
  local P = {}
  for _, k in ipairs(NUMERIC) do P[k] = lerp(A[k] or 0, B[k] or 0, t) end
  P.mag = (t < 0.5) and (A.mag or "in") or (B.mag or "in")
  P.drop = (t < 0.5) and A.drop or B.drop
  P.handPath = (t < 0.5) and A.handPath or B.handPath
  return P
end
local function copy(A, over)
  local P = {}
  for k, v in pairs(A) do P[k] = v end
  for k, v in pairs(over or {}) do P[k] = v end
  return P
end

local CHAR, WEAP, WM -- current palette, weapon spec, weapon model fn
local SPIN = 0

local function build(P)
  newBuf()
  for _, k in ipairs(NUMERIC) do P[k] = P[k] or 0 end
  local Pl = CHAR
  local lean = P.lean
  local ux, uy = sin(lean), -cos(lean)            -- spine up
  local vx, vy = -uy, ux                          -- body front
  local px, py = P.px, P.py
  local cx, cy = px + ux * SPINE, py + uy * SPINE -- chest (neck base)
  local hx, hy = cx + P.hx, cy + P.hy
  local nSx, nSy = cx + vx * 2.0 - ux * 2.6, cy + vy * 2.0 - uy * 2.6
  local fSx, fSy = cx - vx * 1.0 - ux * 2.6, cy - vy * 1.0 - uy * 2.6
  local nHipX, nHipY = px + vx * 0.6, py + vy * 0.6
  local fHipX, fHipY = px - vx * 0.6, py - vy * 0.6

  -- weapon
  local wx, wy, wa = cx + P.rx, cy + P.ry, P.ra
  local function W(lx, ly) local a, b = rot(lx, ly, wa); return wx + a, wy + b end
  local rgx, rgy = W(WEAP.rear[1], WEAP.rear[2])
  local fgx, fgy = W(WEAP.front[1], WEAP.front[2])
  -- free hand targets / reload paths
  local nTx, nTy = lerp(fgx, cx + P.nhx, P.nhw), lerp(fgy, cy + P.nhy, P.nhw)
  local fTx, fTy = lerp(rgx, cx + P.fhx, P.fhw), lerp(rgy, cy + P.fhy, P.fhw)
  if P.handPath then nTx, nTy = P.handPath(W, cx, cy, ux, uy, vx, vy) end

  -- legs (ankles locked to targets)
  local function leg(hx0, hy0, ax, ay, fa, sign)
    local kx, ky, ex, ey = ik(hx0, hy0, ax, ay, LEG1, LEG2, sign)
    if ky > 60.6 then ky = 60.6 end
    local tx, ty = rot(4.4, 1.5, fa); local hlx, hly = rot(-1.3, 1.4, fa)
    return { kx = kx, ky = ky, ax = ex, ay = ey, tx = ex + tx, ty = ey + ty, hx = ex + hlx, hy = ey + hly }
  end
  local nL = leg(nHipX, nHipY, P.nax, P.nay, P.nfa, P.nkn or 1)
  local fL = leg(fHipX, fHipY, P.fax, P.fay, P.ffa, P.fkn or 1)
  local function arm(sx, sy, tx, ty)
    local ex, ey, wx2, wy2 = ik(sx, sy, tx, ty, ARM1, ARM2, -1)
    return { sx = sx, sy = sy, ex = ex, ey = ey, wx = wx2, wy = wy2 }
  end
  local nA = arm(nSx, nSy, nTx, nTy)
  local fA = arm(fSx, fSy, fTx, fTy)

  local function drawLeg(L, hipx, hipy, shift, pad)
    capsule(hipx, hipy, L.kx, L.ky, 3.1, 2.5, Pl.uniform, shift, true)
    local bx, by = lerp(L.kx, L.ax, 0.6), lerp(L.ky, L.ay, 0.6)
    capsule(L.kx, L.ky, bx, by, 2.4, 2.1, Pl.uniform, shift, true)
    capsule(bx, by, L.ax, L.ay, 2.2, 2.0, Pl.boot, shift, true)
    capsule(L.hx, L.hy, L.tx, L.ty, 1.75, 1.55, Pl.boot, shift, true)
    if pad then
      local kx, ky = L.kx + (L.kx - hipx) * 0.02 + 0.6, L.ky
      capsule(kx, ky - 0.3, kx, ky + 0.6, 1.7, 1.5, Pl.vest, shift, true)
    end
  end
  local function drawArm(A, shift)
    capsule(A.sx, A.sy, A.ex, A.ey, 2.3, 1.9, Pl.uniform, shift, true)
    capsule(A.ex, A.ey, A.wx, A.wy, 1.9, 1.55, Pl.uniform, shift, true)
    capsule(A.wx, A.wy, A.wx, A.wy, 1.65, 1.65, Pl.glove, shift, true)
  end

  -- ------------------------------------------------ draw back to front --
  -- backpack
  if Pl.backpack then
    local bpx, bpy = cx - vx * 5.2 - ux * 5.0, cy - vy * 5.2 - uy * 5.0
    capsule(bpx + ux * 3, bpy + uy * 3, bpx - ux * 3.2, bpy - uy * 3.2, 3.4, 3.6, Pl.pack, 1, true)
    capsule(bpx + ux * 4.4 - vx * 0.6, bpy + uy * 4.4 - vy * 0.6, bpx + ux * 4.4 + vx * 1.4, bpy + uy * 4.4 + vy * 1.4, 1.7, 1.7, Pl.strap, 1, true)
  end
  drawLeg(fL, fHipX, fHipY, 1, false)
  drawArm(fA, 1)
  -- dropped / held weapon behind the body when free
  -- torso
  capsule(px, py, cx - ux * 1.0, cy - uy * 1.0, 4.4, 5.0, Pl.uniform, 0, true)
  drawLeg(nL, nHipX, nHipY, 0, Pl.kneepad)
  -- vest + pouches + belt (torso local box)
  local function torsoPiece(fx0, fx1, d0, d1, r, shift)
    -- build quad as a model in a frame aligned to the spine
    local ang = math.atan(vy, vx)
    model(cx, cy, ang, { { fx0, fx1, d0, d1, r, shift = shift } }, true)
  end
  -- spine-aligned frame: local x = body front (v), local y = down the spine (-u)
  local ang = math.atan(vy, vx)
  model(cx, cy, ang, {
    { -5.4, 5.6, 0.6, 12.2, Pl.vest },
  }, true)
  model(cx, cy, ang, {
    { 3.8, 6.6, 4.8, 8.2, Pl.vest, shift = 1 },
    { 3.8, 6.6, 8.6, 11.9, Pl.vest, shift = 1 },
  }, true)
  model(cx, cy, ang, { { -5.2, 5.4, 12.0, 13.6, Pl.strap } }, true)
  if Pl.armband then
    model(cx, cy, ang, { { 1.0, 4.0, 3.2, 5.0, Pl.accent } }, false)
  end

  -- weapon (may be detached / falling)
  local wpx, wpy, wpa = wx, wy, wa
  if P.dropw and P.dropw > 0 then
    wpx, wpy, wpa = lerp(wx, P.dropx, P.dropw), lerp(wy, P.dropy, P.dropw), lerp(wa, P.dropa, P.dropw)
  end
  local splitId = partCounter   -- everything committed after this is drawn in FRONT of the weapon

  -- head
  local ha = P.ha
  local function H(lx, ly) local a, b = rot(lx, ly, ha); return hx + a, hy + b end
  local nkx, nky = H(-0.6, 3.2)
  capsule(cx + ux * 0.5, cy + uy * 0.5, nkx, nky, 1.8, 1.6, Pl.skin, 1, false)
  capsule(hx, hy, hx, hy, 3.9, 3.9, Pl.skin, 0, true)
  local fx, fy
  fx, fy = H(3.7, 0.9); capsule(fx, fy, fx, fy, 0.8, 0.8, Pl.skin, 0, false)          -- nose
  fx, fy = H(2.0, -0.2); dot(fx, fy, Pl.eye)                                           -- eye
  fx, fy = H(-0.4, 0.6); dot(fx, fy, Pl.skin[2])                                       -- ear
  fx, fy = H(2.6, 2.6); dot(fx, fy, Pl.skin[2])                                        -- mouth
  -- helmet: sphere clipped in head space
  local hcx, hcy = H(-0.5, -1.2)
  local hcxP, hcyP = P2(hx, hy)
  local function clipHelmet(sx, sy)
    local lx, ly = (sx - hcxP) / K, (sy - hcyP) / K
    lx, ly = rot(lx, ly, -ha)
    if lx > 3.2 then return ly < -0.4 end
    if lx < -2.0 then return ly < 2.2 end
    return ly < -0.2 + (lx < 0 and 0.6 or 0)
  end
  capsule(hcx, hcy, hcx, hcy, 5.0, 5.0, Pl.helmet, 0, true, clipHelmet)
  fx, fy = H(4.2, -0.6); local bx2, by2 = H(-4.6, 0.2)
  capsule(bx2, by2, fx, fy, 0.75, 0.75, Pl.helmet, 1, false)                         -- rim
  if Pl.band then
    local a1x, a1y = H(-4.8, -2.2); local a2x, a2y = H(2.6, -2.6)
    capsule(a1x, a1y, a2x, a2y, 0.7, 0.7, Pl.accent, 0, false)
  end
  if Pl.visor then
    local a1x, a1y = H(1.5, -0.6); local a2x, a2y = H(3.9, -0.4)
    capsule(a1x, a1y, a2x, a2y, 0.9, 0.9, Pl.metal, 0, false)
    fx, fy = H(3.0, -0.6); dot(fx, fy, Pl.lens)
  end
  -- strap
  fx, fy = H(0.4, 1.0); local s2x, s2y = H(1.2, 3.6)
  capsule(fx, fy, s2x, s2y, 0.45, 0.45, Pl.strap, 0, false)

  drawArm(nA, 0)

  outline(Pl.outline)

  -- metadata in frame pixels: weapon transform, near-hand position, magazine state
  local wX, wY = P2(wpx, wpy)
  local hX, hY = P2(nA.wx, nA.wy)
  return { wx = wX, wy = wY, wa = wpa, hx = hX, hy = hY, mag = P.mag or "in", split = splitId }
end

-- ============================================================== POSES ====
local STAND = { px = 46, py = 37.6, lean = 0.06, hx = 2.3, hy = -5.4, ha = 0.06,
  nax = 49.5, nay = 58.6, nfa = 0, fax = 42.2, fay = 58.6, ffa = 0.05,
  rx = 12.4, ry = 1.9, ra = 0, nhw = 0, fhw = 0, mag = "in" }
local CROUCH = { px = 46, py = 47.4, lean = 0.34, hx = 2.9, hy = -4.6, ha = 0.14,
  nax = 52.6, nay = 58.6, nfa = 0, fax = 37.4, fay = 57.2, ffa = 0.92,
  rx = 12.0, ry = 1.6, ra = 0, nhw = 0, fhw = 0, mag = "in" }
local PRONE = { px = 34, py = 56.8, lean = 1.36, hx = 4.6, hy = -5.2, ha = 0.32,
  nax = 13.5, nay = 58.0, nfa = 1.35, fax = 14.6, fay = 58.6, ffa = 1.45,
  rx = 7.2, ry = -1.2, ra = 0, nhw = 0, fhw = 0, mag = "in" }

local function walkLeg(phase, A, S, lift, base)
  if phase < S then
    local s = phase / S
    local x = A - 2 * A * s
    local fa, y = 0, 58.6
    if s < 0.14 then fa = -0.28 * (1 - s / 0.14); y = 58.6 - sin(-fa) * 1.3
    elseif s > 0.72 then fa = 0.55 * ((s - 0.72) / 0.28) ^ 1.4; y = 58.6 - sin(fa) * 4.4 end
    return base + x, y, fa
  else
    local s = (phase - S) / (1 - S)
    local e = smooth(s)
    local x = -A + 2 * A * e
    local y = 58.6 - sin(4.4 * 0.55) * (1 - s) * 0.0 - lift * sin(pi * (s ^ 0.85))
    if s < 0.25 then y = y - sin(0.55) * 4.4 * (1 - s / 0.25) end
    local fa = lerp(0.55, -0.28, smooth(s * 1.1))
    return base + x, y, fa
  end
end

local ANIMS = {}
local function add(name, n, dur, fn, extra)
  ANIMS[#ANIMS + 1] = { name = name, n = n, dur = dur, fn = fn, extra = extra or {} }
end

-- idle (breathing, weight shift)
add("idle", 24, 90, function(t)
  local b = sin(2 * pi * t)
  return copy(STAND, { py = STAND.py + 0.45 * b, ry = STAND.ry - 0.25 * b, hy = STAND.hy + 0.2 * sin(2 * pi * t - 0.5),
    lean = STAND.lean + 0.015 * sin(2 * pi * t + 1), ra = 0.012 * sin(2 * pi * t + 0.6) })
end)

-- walk (aim while walking, 16 frames, foot-locked)
local WALK_A, WALK_S = 10, 0.6
add("walk", 16, 42, function(t)
  local bob = 0.75 * cos(4 * pi * t)
  local P = copy(STAND, { py = 38.0 + bob, lean = 0.1, ry = STAND.ry - 0.55 * bob, hy = STAND.hy - 0.1 * bob })
  P.nax, P.nay, P.nfa = walkLeg(t % 1, WALK_A, WALK_S, 4.6, 46)
  P.fax, P.fay, P.ffa = walkLeg((t + 0.5) % 1, WALK_A, WALK_S, 4.6, 46)
  return P
end, { dist = (2 * WALK_A) / WALK_S })

-- sprint (low ready)
local RUN_A, RUN_S = 12, 0.38
add("run", 14, 40, function(t)
  local bob = 1.3 * cos(4 * pi * (t - 0.08))
  local P = copy(STAND, { py = 39.0 + bob, lean = 0.32, hx = 3.2, hy = -4.8, ha = 0.12,
    rx = 7.5, ry = 5.5 - 0.5 * bob, ra = 0.62 + 0.04 * sin(4 * pi * t) })
  P.nax, P.nay, P.nfa = walkLeg(t % 1, RUN_A, RUN_S, 9.5, 47)
  P.fax, P.fay, P.ffa = walkLeg((t + 0.5) % 1, RUN_A, RUN_S, 9.5, 47)
  return P
end, { dist = (2 * RUN_A) / RUN_S })

add("crouch", 16, 110, function(t)
  local b = sin(2 * pi * t)
  return copy(CROUCH, { py = CROUCH.py + 0.35 * b, ry = CROUCH.ry - 0.2 * b, hy = CROUCH.hy + 0.15 * b })
end)

-- hunkered behind cover: folded low, rifle held upright; blind fire: rifle pushed up over the top
local HUNKER = copy(CROUCH, { py = 51.0, lean = 0.9, hx = 3.2, hy = -3.0, ha = 0.55, rx = 3.0, ry = 2.0, ra = -1.25 })
add("hunker", 6, 40, function(t) return mix(CROUCH, HUNKER, smooth(t * 1.2)) end)
local BLIND = copy(HUNKER, { rx = 4.5, ry = -9.5, ra = -0.08, ha = 0.7 })
add("blindfire", 3, 35, function(t)
  local k = (t < 0.34) and 1 or 0
  return copy(BLIND, { rx = BLIND.rx - 1.6 * k, ry = BLIND.ry + 0.6 * k, ra = BLIND.ra - 0.08 * k })
end)

local CW_A, CW_S = 6, 0.65
add("crouchwalk", 16, 52, function(t)
  local bob = 0.5 * cos(4 * pi * t)
  local P = copy(CROUCH, { py = 46.6 + bob, lean = 0.36, ry = CROUCH.ry - 0.4 * bob })
  P.nax, P.nay, P.nfa = walkLeg(t % 1, CW_A, CW_S, 2.8, 47)
  P.fax, P.fay, P.ffa = walkLeg((t + 0.5) % 1, CW_A, CW_S, 2.8, 45)
  return P
end, { dist = (2 * CW_A) / CW_S })

add("prone", 16, 120, function(t)
  local b = sin(2 * pi * t)
  return copy(PRONE, { py = PRONE.py - 0.25 * b, hy = PRONE.hy + 0.2 * b, ry = PRONE.ry + 0.15 * b })
end)

add("crawl", 20, 60, function(t)
  local s1 = sin(2 * pi * t)
  local P = copy(PRONE, { px = PRONE.px + 0.9 * s1, py = PRONE.py - 0.3 * abs(s1),
    rx = PRONE.rx + 1.6 * sin(2 * pi * t + 0.8), ry = PRONE.ry + 0.4 * abs(cos(2 * pi * t)),
    hy = PRONE.hy + 0.4 * sin(4 * pi * t) })
  local function cl(ph, base)
    local d = 0.5 - 0.5 * cos(2 * pi * ph)              -- 0 extended .. 1 drawn up
    return base + 8.0 * d, 58.4 - 1.6 * d, 1.35 - 0.35 * d
  end
  P.nax, P.nay, P.nfa = cl(t, 13.5)
  P.fax, P.fay, P.ffa = cl(t + 0.5, 14.6)
  return P
end, { dist = 15 })

-- stance transitions
add("stand2crouch", 5, 40, function(t) return mix(STAND, CROUCH, smooth(t * 1.25)) end)
local KNEEL = copy(CROUCH, { py = 51.5, px = 42, lean = 0.95, hx = 3.8, hy = -4.6, ha = 0.25,
  nax = 46.0, nay = 58.6, nfa = 0.9, fax = 33.5, fay = 57.4, ffa = 1.1, rx = 10, ry = 3, ra = 0.15 })
add("crouch2prone", 10, 45, function(t)
  local s = t * 1.12
  if s < 0.5 then return mix(CROUCH, KNEEL, smooth(s / 0.5)) end
  return mix(KNEEL, PRONE, smooth((s - 0.5) / 0.5))
end)

-- reload (per stance)
local function reloadAnim(BASE, dur)
  return function(t)
    local P = copy(BASE)
    local rk = smooth(t / 0.1) * (1 - smooth((t - 0.86) / 0.12))
    P.rx = BASE.rx - 3.2 * rk; P.ry = BASE.ry + 1.0 * rk; P.ra = BASE.ra - 0.38 * rk
    -- small bump when the mag seats, slap on the bolt
    if t > 0.70 and t < 0.76 then P.ra = P.ra - 0.06 end
    if t > 0.80 and t < 0.85 then P.rx = P.rx - 0.8 end
    P.mag = (t < 0.27) and "in" or (t < 0.34 and "hand" or (t < 0.5 and "none" or (t < 0.71 and "hand" or "in")))
    local way = {
      { 0.00, "grip" }, { 0.12, "grip" },
      { 0.22, "rifle", 1.6, 5.6 }, { 0.27, "rifle", 1.6, 5.6 },
      { 0.34, "rifle", 2.2, 11.0 },
      { 0.46, "torso", 6.8, 9.5 }, { 0.52, "torso", 6.8, 9.5 },
      { 0.63, "rifle", 2.0, 11.5 }, { 0.71, "rifle", 1.6, 5.4 },
      { 0.78, "rifle", -1.2, -2.4 }, { 0.83, "rifle", -1.6, -1.4 },
      { 0.95, "grip" }, { 1.01, "grip" },
    }
    P.handPath = function(W, cx, cy, ux, uy, vx, vy)
      local function pos(w)
        if w[2] == "grip" then return W(WEAP.front[1], WEAP.front[2])
        elseif w[2] == "rifle" then return W(w[3], w[4])
        else return cx + vx * w[3] - ux * w[4], cy + vy * w[3] - uy * w[4] end
      end
      for i = 1, #way - 1 do
        local a, b = way[i], way[i + 1]
        if t >= a[1] and t < b[1] then
          local s = smooth((t - a[1]) / (b[1] - a[1]))
          local ax, ay = pos(a); local bx, by = pos(b)
          -- arc slightly away from the body
          local arc = sin(pi * s) * 1.2
          return lerp(ax, bx, s) + arc * 0.3, lerp(ay, by, s) + arc
        end
      end
      return W(WEAP.front[1], WEAP.front[2])
    end
    return P
  end
end
add("reload", 32, 50, reloadAnim(STAND), { magdrop = 0.34 })
add("reloadcrouch", 32, 50, reloadAnim(CROUCH), { magdrop = 0.34 })
add("reloadprone", 32, 55, reloadAnim(PRONE), { magdrop = 0.34 })

-- firing recoil (3 frames per stance)
local function fireAnim(BASE)
  return function(t)
    local k = ({ 1.0, 0.55, 0.18 })[floor(t * 3 + 0.001) + 1]
    return copy(BASE, { rx = BASE.rx - 1.6 * k, ra = BASE.ra - 0.07 * k, lean = BASE.lean - 0.03 * k, hy = BASE.hy + 0.25 * k })
  end
end
add("fire", 3, 35, fireAnim(STAND))
add("firecrouch", 3, 35, fireAnim(CROUCH))
add("fireprone", 3, 35, fireAnim(PRONE))

-- ----------------------------------------------------- keyed pose helper --
local function keyed(keys, t)
  for i = 1, #keys - 1 do
    local a, b = keys[i], keys[i + 1]
    if t >= a[1] and t <= b[1] then return mix(a[2], b[2], smooth((t - a[1]) / math.max(1e-6, b[1] - a[1]))) end
  end
  return copy(keys[#keys][2])
end

-- hand path along weapon-local / torso waypoints. kinds: grip, rifle(lx,ly), front(dx,dy rel. fore-grip), torso(fwd,down)
local function wayPath(P, t, way)
  P.handPath = function(W, cx, cy, ux, uy, vx, vy)
    local function pos(w)
      if w[2] == "grip" then return W(WEAP.front[1], WEAP.front[2])
      elseif w[2] == "front" then return W(WEAP.front[1] + w[3], WEAP.front[2] + w[4])
      elseif w[2] == "rifle" then return W(w[3], w[4])
      else return cx + vx * w[3] - ux * w[4], cy + vy * w[3] - uy * w[4] end
    end
    for i = 1, #way - 1 do
      local a, b = way[i], way[i + 1]
      if t >= a[1] and t < b[1] then
        local s = smooth((t - a[1]) / (b[1] - a[1]))
        local ax, ay = pos(a); local bx, by = pos(b)
        local arc = sin(pi * s) * 0.8
        return lerp(ax, bx, s) + arc * 0.3, lerp(ay, by, s) + arc
      end
    end
    return W(WEAP.front[1], WEAP.front[2])
  end
  return P
end

-- grenade throw: draw-back, overhand, follow-through. The wind-up pose is also held while the key charges.
-- (game: frame 0.30 = held while charging, grenade leaves the hand at 0.57)
local function throwAnim(BASE, amp, lean)
  local gun = { rx = BASE.rx - 2.5, ry = BASE.ry + 2.6, ra = BASE.ra + 0.75 * (lean > 0.5 and 0.4 or 1) }
  local function K(dl, nx, ny, hy, ha) return copy(BASE, { lean = BASE.lean + dl * amp, nhw = 1, nhx = nx, nhy = ny, fhw = 0,
    rx = gun.rx, ry = gun.ry, ra = gun.ra, hy = BASE.hy + hy, ha = BASE.ha + ha * amp }) end
  local keys = {
    { 0.00, K(0.00, 3.5, 3.0, 0, 0) },
    { 0.30, K(-0.2, -7.5, -9.0, 0.1, -0.14) },
    { 0.57, K(0.32, 11.5, -9.5, -0.2, 0.2) },
    { 0.78, K(0.38, 8.0, 3.5, -0.1, 0.2) },
    { 1.00, K(0.00, 3.5, 3.0, 0, 0) },
  }
  return function(t) local P = keyed(keys, t); P.mag = "in"; return P end
end
add("throw", 12, 62, throwAnim(STAND, 1.0, 0))
add("throwcrouch", 12, 62, throwAnim(CROUCH, 0.6, 0))
add("throwprone", 12, 62, throwAnim(PRONE, 0.3, 1))

-- ladder climb: both hands free, hand-over-hand, knees alternate; rifle slung low
add("climb", 8, 70, function(t)
  local a = 2 * pi * t
  local l1, l2 = math.max(0, sin(a)), math.max(0, sin(a + pi))
  return copy(STAND, { py = STAND.py - 0.6 * abs(sin(a)), lean = 0.08, hx = 2.6, hy = -5.2, ha = -0.12,
    rx = -1.5, ry = 7.5, ra = 1.35,
    nhw = 1, nhx = 7.5, nhy = -8.5 + 5.5 * sin(a), fhw = 1, fhx = 6.0, fhy = -8.5 + 5.5 * sin(a + pi),
    nax = 49.5, nay = 58.6 - 5.0 * l1, nfa = -0.15 * l1, fax = 46.5, fay = 58.6 - 5.0 * l2, ffa = -0.15 * l2, mag = "in" })
end)

-- pump-action rack (hand slides the fore-end back then forward)
local function pumpAnim(BASE)
  return function(t)
    local P = copy(BASE)
    local k = (t < 0.4) and smooth(t / 0.4) or (t < 0.52 and 1 or 1 - smooth((t - 0.52) / 0.48))
    P.rx = BASE.rx - 0.7 * (t > 0.55 and sin(pi * clamp((t - 0.55) / 0.3, 0, 1)) or 0)
    P.ra = BASE.ra - 0.06 * k
    return wayPath(P, t, { { 0, "front", 0, 0 }, { 0.4, "front", -5.0, 0 }, { 0.52, "front", -5.0, 0 }, { 0.99, "front", 0, 0 }, { 1.01, "front", 0, 0 } })
  end
end
add("pump", 10, 40, pumpAnim(STAND))
add("pumpcrouch", 10, 40, pumpAnim(CROUCH))
add("pumpprone", 10, 40, pumpAnim(PRONE))

-- bolt-action cycle (support hand reaches back to the bolt handle, lifts, pulls, pushes, drops)
local function boltAnim(BASE)
  return function(t)
    local P = copy(BASE)
    local k = smooth(t / 0.15) * (1 - smooth((t - 0.88) / 0.1))
    P.ra = BASE.ra - 0.05 * k; P.rx = BASE.rx - 0.6 * k
    return wayPath(P, t, {
      { 0.00, "grip" }, { 0.16, "rifle", -0.5, -2.2 }, { 0.28, "rifle", -0.5, -4.4 },
      { 0.50, "rifle", -4.2, -4.2 }, { 0.62, "rifle", -4.2, -4.2 }, { 0.78, "rifle", 0.2, -4.2 },
      { 0.88, "rifle", 0.2, -2.2 }, { 0.99, "grip" }, { 1.01, "grip" } })
  end
end
add("bolt", 12, 50, boltAnim(STAND))
add("boltcrouch", 12, 50, boltAnim(CROUCH))
add("boltprone", 12, 50, boltAnim(PRONE))

-- loading one shell into a tube magazine (the game loops this once per shell)
local function shellAnim(BASE)
  return function(t)
    local P = copy(BASE)
    local up = smooth(t / 0.2) * (1 - smooth((t - 0.85) / 0.15))
    P.rx = BASE.rx - 1.0 * up; P.ry = BASE.ry + 1.4 * up; P.ra = BASE.ra - 0.55 * up
    P.mag = (t > 0.18 and t < 0.66) and "shell" or "in"
    return wayPath(P, t, {
      { 0.00, "torso", 6.8, 9.5 }, { 0.20, "torso", 6.8, 9.5 }, { 0.62, "rifle", 3.2, 3.4 },
      { 0.74, "rifle", 3.2, 3.4 }, { 0.98, "torso", 6.8, 9.5 }, { 1.01, "torso", 6.8, 9.5 } })
  end
end
add("shell", 10, 45, shellAnim(STAND))
add("shellcrouch", 10, 45, shellAnim(CROUCH))
add("shellprone", 10, 45, shellAnim(PRONE))

-- airborne: frame index picked by vertical speed in game (0 = rising fast, 7 = falling)
local AIR_RISE = copy(STAND, { py = 36.0, lean = 0.12, nax = 51.0, nay = 51.5, nfa = -0.25, fax = 40.5, fay = 57.0, ffa = 0.7 })
local AIR_APEX = copy(STAND, { py = 36.0, lean = 0.1, nax = 50.5, nay = 53.0, nfa = 0.1, fax = 44.0, fay = 54.5, ffa = 0.45 })
local AIR_FALL = copy(STAND, { py = 36.4, lean = 0.06, nax = 50.0, nay = 57.6, nfa = -0.18, fax = 43.0, fay = 58.0, ffa = 0.25 })
add("air", 8, 60, function(t)
  local k = t * 8 / 7
  if k < 0.5 then return mix(AIR_RISE, AIR_APEX, smooth(k / 0.5)) end
  return mix(AIR_APEX, AIR_FALL, smooth((k - 0.5) / 0.5))
end)
add("land", 5, 45, function(t)
  local d = ({ 4.0, 3.0, 1.8, 0.8, 0.2 })[math.min(5, floor(t * 4 + 0.001) + 1)]
  return copy(STAND, { py = STAND.py + d, lean = STAND.lean + d * 0.04, ry = STAND.ry - d * 0.2 })
end)

-- death: shot, stagger back, collapse
local D1 = copy(STAND, { px = 45, py = 39, lean = -0.36, hx = 1.0, hy = -5.6, ha = -0.25, rx = 9, ry = -1.5, ra = -0.8 })
local D2 = copy(STAND, { px = 42, py = 46.5, lean = -0.8, hx = -0.5, hy = -5.6, ha = -0.6,
  nax = 49.5, nay = 58.6, nfa = -0.2, fax = 42.2, fay = 58.6, ffa = 0.1, rx = 9, ry = -6, ra = -1.5,
  nhw = 1, nhx = 7, nhy = -6, fhw = 1, fhx = 3, fhy = -4,
  dropw = 0.25, dropx = 60, dropy = 56, dropa = -0.6 })
local D3 = copy(STAND, { px = 36, py = 56.0, lean = -1.6, hx = -5.6, hy = -0.6, ha = -1.45,
  nax = 55.0, nay = 57.4, nfa = -0.9, fax = 50.0, fay = 55.6, ffa = -0.6,
  nhw = 1, nhx = -5.0, nhy = 2.8, fhw = 1, fhx = 3.0, fhy = 2.6,
  dropw = 1, dropx = 62, dropy = 59.6, dropa = 0.12, rx = 9, ry = -6, ra = -1.5 })
local D4 = copy(D3, { px = 35, py = 57.4, lean = -1.58, nax = 56.5, nay = 58.6, nfa = -1.25, fax = 53.5, fay = 57.4, ffa = -0.75,
  hy = -0.2, nhx = -6, nhy = 3.6, fhx = 3.6, fhy = 3.4 })
add("death", 18, 55, function(t)
  if t < 0.17 then return mix(STAND, D1, smooth(t / 0.17)) end
  if t < 0.42 then return mix(D1, D2, smooth((t - 0.17) / 0.25)) end
  if t < 0.72 then return mix(D2, D3, ((t - 0.42) / 0.3) ^ 1.6) end
  local s = (t - 0.72) / 0.28
  local bounce = sin(pi * clamp(s * 1.6, 0, 1)) * 1.2
  local P = mix(D3, D4, smooth(s)); P.py = P.py - bounce; return P
end, { hold = true })


-- death (variant): legs buckle, sink to the knees, fall forward onto the face
local F1 = copy(STAND, { px = 47, py = 40.5, lean = 0.42, hx = 3.4, hy = -4.8, ha = 0.3, rx = 8, ry = 3, ra = 0.5,
  dropw = 0.2, dropx = 58, dropy = 50, dropa = 0.4 })
local F2 = copy(KNEEL, { px = 46.5, py = 51, lean = 1.0, hx = 4.4, hy = -4.4, ha = 0.55, nhw = 1, nhx = 5, nhy = 6, fhw = 1, fhx = 3, fhy = 6,
  dropw = 0.7, dropx = 61, dropy = 57.5, dropa = 0.1 })
local F3 = copy(PRONE, { px = 33.5, py = 56.8, lean = 1.52, hx = 5.2, hy = -4.8, ha = 0.45, nhw = 1, nhx = 10, nhy = 3, fhw = 1, fhx = 8, fhy = 2,
  dropw = 1, dropx = 65, dropy = 59.6, dropa = 0.1 })
add("death2", 18, 58, function(t)
  if t < 0.2 then return mix(STAND, F1, smooth(t / 0.2)) end
  if t < 0.5 then return mix(F1, F2, smooth((t - 0.2) / 0.3)) end
  local s = (t - 0.5) / 0.5
  local P = mix(F2, F3, s ^ 1.5); P.py = P.py - sin(pi * clamp(s * 1.5, 0, 1)) * 0.8; return P
end, { hold = true })

-- ============================================================ GENERATE ===
local function generate(name, pal, opts)
  CHAR = pal
  FW, FH, AX, GY, K, RM = opts.fw, opts.fh, opts.ax, opts.gy, opts.k, opts.rm
  WEAP = opts.weapon == "minigun" and MINIGUN or RIFLE
  local spr = Sprite(FW, FH, ColorMode.RGB)
  spr.filename = name
  local layer = spr.layers[1]; layer.name = "body"
  local fore = spr:newLayer(); fore.name = "fore"     -- head, near arm: drawn over the weapon
  local meta = {}
  local fi = 0
  local tags = {}
  local sheetsB, sheetsF = {}, {}
  for _, A in ipairs(ANIMS) do
    if not opts.only or opts.only[A.name] then
      local first = fi + 1
      for i = 0, A.n - 1 do
        fi = fi + 1
        if fi > 1 then spr:newEmptyFrame() end
        SPIN = i
        local t = A.n > 1 and i / A.n or 0
        if A.name == "death" or A.name:find("2") or A.name == "air" or A.name == "land" then t = A.n > 1 and i / (A.n - 1) or 0 end
        if A.name:find("^fire") then t = i / A.n end
        local P = A.fn(t)
        if opts.pose then P = opts.pose(P, A.name) end
        local m = build(P)
        local img, imgF = Image(FW, FH, ColorMode.RGB), Image(FW, FH, ColorMode.RGB)
        for k2, c in pairs(buf) do
          local x, y = k2 % FW, floor(k2 / FW)
          local id = pid[k2]
          if id and id > m.split then imgF:drawPixel(x, y, c)
          else
            img:drawPixel(x, y, c)
            if not id then   -- silhouette outline: also on the front layer where it hugs front pixels
              for _, d in ipairs({ { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }) do
                local nx, ny = x + d[1], y + d[2]
                local nid = (nx >= 0 and nx < FW and ny >= 0 and ny < FH) and pid[idx(nx, ny)] or nil
                if nid and nid > m.split then imgF:drawPixel(x, y, c); break end
              end
            end
          end
        end
        spr:newCel(layer, fi, img, Point(0, 0))
        spr:newCel(fore, fi, imgF, Point(0, 0))
        sheetsB[fi], sheetsF[fi] = img, imgF
        spr.frames[fi].duration = A.dur / 1000
        local ev = ""
        if A.extra.magdrop and P.mag == "none" and (i == 0 or A.fn((i - 1) / A.n).mag == "hand") then ev = "magdrop" end
        if (A.name == "walk" or A.name == "run" or A.name == "crouchwalk") then
          -- footstep when a foot lands
          local tp = (i - 1) / A.n
          if (t % 0.5) < (1 / A.n) then ev = "step" end
        end
        meta[#meta + 1] = string.format('{"wx":%.1f,"wy":%.1f,"wa":%.3f,"hx":%.1f,"hy":%.1f,"mag":"%s","ev":"%s"}',
          m.wx, m.wy, m.wa, m.hx, m.hy, m.mag, ev)
      end
      local tg = spr:newTag(first, fi); tg.name = A.name
      tags[#tags + 1] = string.format('"%s":{"from":%d,"n":%d,"ms":%d,"dist":%.3f,"hold":%s}', A.name, first - 1, A.n, A.dur,
        (A.extra.dist or 0) * K, A.extra.hold and "true" or "false")
    end
  end
  spr:saveAs(OUT .. "/" .. name .. ".aseprite")
  -- sprite sheets for the game: 16 columns, one sheet for the body layer and one for the front layer
  local COLS = 16
  local rows = math.ceil(fi / COLS)
  for _, pair in ipairs({ { "body", sheetsB }, { "fore", sheetsF } }) do
    local sheet = Image(COLS * FW, rows * FH, ColorMode.RGB)
    for i = 1, fi do sheet:drawImage(pair[2][i], Point(((i - 1) % COLS) * FW, floor((i - 1) / COLS) * FH)) end
    local ss = Sprite(sheet.width, sheet.height, ColorMode.RGB)
    ss.cels[1].image = sheet
    ss:saveCopyAs(OUT .. "/" .. name .. "_" .. pair[1] .. ".png")
    ss:close()
  end
  local f = io.open(OUT .. "/" .. name .. ".meta.json", "w")
  f:write(string.format('{"fw":%d,"fh":%d,"ax":%d,"gy":%d,"scale":%.3f,"anims":{%s},"frames":[%s]}',
    FW, FH, AX, GY, K, table.concat(tags, ","), table.concat(meta, ",")))
  f:close()
  spr:close()
end

local which = app.params.which or "all"
if which == "all" or which == "player" then
  generate("player", PAL.player, { fw = 96, fh = 64, ax = 48, gy = 62, k = 1, rm = 1 })
end
if which == "all" or which == "enemy" then
  generate("enemy", PAL.enemy, { fw = 96, fh = 64, ax = 48, gy = 62, k = 1, rm = 1,
    only = { idle = 1, walk = 1, crouch = 1, stand2crouch = 1, reload = 1, reloadcrouch = 1, fire = 1, firecrouch = 1, death = 1, death2 = 1 } })
end
if which == "all" or which == "boss" then
  generate("boss", PAL.boss, { fw = 128, fh = 88, ax = 62, gy = 86, k = 1.32, rm = 1.22, weapon = "minigun",
    only = { idle = 1, walk = 1, fire = 1, death = 1 },
    pose = function(P, name)
      -- heavy gunner holds the minigun low at the hip
      if not (P.dropw and P.dropw > 0.5) then P.rx = 6.5; P.ry = 9.5; P.ra = P.ra * 0.3 end
      P.lean = P.lean - 0.04
      return P
    end })
end
