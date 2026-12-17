"""Pack Aseprite exports + game source into one self-contained HTML file."""
import base64, json, pathlib

ROOT = pathlib.Path(__file__).parent
OUT = ROOT / "art" / "out"
IMAGES = {
    "player": "player_sheet.png", "enemy": "enemy_sheet.png", "boss": "boss_sheet.png",
    "sky": "bg_sky.png", "far": "bg_far.png", "mid": "bg_mid.png", "near": "bg_near.png",
    "ground": "ground.png", "weeds": "fg_weeds.png",
    "crate": "prop_crate.png", "sandbags": "prop_sandbags.png", "barrel": "prop_barrel.png",
    "barrier": "prop_barrier.png", "hedgehog": "prop_hedgehog.png", "wire": "prop_wire.png",
    "muzzle": "fx_muzzle.png", "explosion": "fx_explosion.png", "dust": "fx_dust.png", "spark": "fx_spark.png",
}
assets = {k: "data:image/png;base64," + base64.b64encode((OUT / f).read_bytes()).decode() for k, f in IMAGES.items()}
meta = {k: json.loads((OUT / f"{k}.meta.json").read_text()) for k in ("player", "enemy", "boss")}
src = (ROOT / "game" / "src" / "game.js").read_text(encoding="utf8")
tpl = (ROOT / "game" / "src" / "template.html").read_text(encoding="utf8")
html = tpl.replace("/*DATA*/", "window.ASSETS=" + json.dumps(assets) + ";\nwindow.META=" + json.dumps(meta) + ";").replace("/*GAME*/", src)
(ROOT / "game" / "index.html").write_text(html, encoding="utf8")
print("built game/index.html", round(len(html) / 1024), "KB")
