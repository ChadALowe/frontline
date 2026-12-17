-- usage: --script-param file=out/player.aseprite --script-param frames=1,2,3 --script-param cols=8 --script-param scale=4 --script-param out=out/p.png
local spr = app.open(app.params.file)
local list = {}
for n in app.params.frames:gmatch("%d+") do list[#list+1] = tonumber(n) end
local cols = tonumber(app.params.cols or 8); local sc = tonumber(app.params.scale or 4)
local W, H = spr.width, spr.height
local rows = math.ceil(#list / cols)
local out = Sprite(W * cols, H * rows, ColorMode.RGB)
local img = Image(W * cols, H * rows, ColorMode.RGB)
img:clear(app.pixelColor.rgba(150, 146, 132, 255))
for i, f in ipairs(list) do
  local fr = Image(W, H, ColorMode.RGB); fr:drawSprite(spr, f)
  local x, y = ((i - 1) % cols) * W, math.floor((i - 1) / cols) * H
  -- ground line
  for gx = 0, W - 1 do img:drawPixel(x + gx, y + H - 2, app.pixelColor.rgba(110, 104, 90, 255)) end
  img:drawImage(fr, Point(x, y))
end
out.cels[1].image = img
out:resize(W * cols * sc, H * rows * sc)
out:saveCopyAs(app.params.out)
