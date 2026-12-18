"""Pack Aseprite exports + game source into one self-contained HTML file."""
import base64, json, pathlib

ROOT = pathlib.Path(__file__).parent
OUT = ROOT / "art" / "out"
IMAGES = {
    "player_body": "player_body.png", "player_fore": "player_fore.png",
    "enemy_body": "enemy_body.png", "enemy_fore": "enemy_fore.png",
    "boss_body": "boss_body.png", "boss_fore": "boss_fore.png", "wa": "weapons.png", "sp": "setpieces.png",
    "sky": "bg_sky.png", "far": "bg_far.png", "mid": "bg_mid.png", "near": "bg_near.png",
    "ground": "ground.png", "weeds": "fg_weeds.png",
    "crate": "prop_crate.png", "sandbags": "prop_sandbags.png", "barrel": "prop_barrel.png",
    "barrier": "prop_barrier.png", "hedgehog": "prop_hedgehog.png", "wire": "prop_wire.png",
    "muzzle": "fx_muzzle.png", "explosion": "fx_explosion.png", "dust": "fx_dust.png", "spark": "fx_spark.png",
}
assets = {k: "data:image/png;base64," + base64.b64encode((OUT / f).read_bytes()).decode() for k, f in IMAGES.items()}
meta = {k: json.loads((OUT / f"{k}.meta.json").read_text()) for k in ("player", "enemy", "boss")}
meta["weapons"] = json.loads((OUT / "weapons.meta.json").read_text())
meta["sp"] = json.loads((OUT / "setpieces.meta.json").read_text())
# game code = weapons data + core game + loadout UI, concatenated in one script scope
src = "\n".join((ROOT / "game" / "src" / f).read_text(encoding="utf8") for f in ("weapons.js", "config.js", "game.js", "ui.js", "systems.js", "operation.js", "world.js", "vehicles.js", "support.js", "warfx.js", "director.js"))
tpl = (ROOT / "game" / "src" / "template.html").read_text(encoding="utf8")
html = tpl.replace("/*DATA*/", "window.ASSETS=" + json.dumps(assets) + ";\nwindow.META=" + json.dumps(meta) + ";").replace("/*GAME*/", src)
(ROOT / "game" / "index.html").write_text(html, encoding="utf8")
print("built game/index.html", round(len(html) / 1024), "KB")
