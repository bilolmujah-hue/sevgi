"""
CC0 teksturalarni yuklab olish (manbalar va litsenziyalar ASSETS_LICENSES.md da).
Natija: game/assets-src/textures/<nom>/ (gitignore'da). Keyin `npm run assets` ularni
o'yin uchun siqib public/textures/ ga yozadi.

    python game/scripts/fetch_textures.py

Manbalar (hammasi CC0):
  ambientCG  https://ambientcg.com  — barg atlaslari (LeafSet), yer teksturalari
  Poly Haven https://polyhaven.com  — po'stloq teksturalari
"""

import io
import json
import os
import sys
import urllib.request
import zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets-src", "textures")
UA = {"User-Agent": "sevgi-shahri-asset-fetch/1.0"}

# ambientCG: (asset_id, nima uchun)
AMBIENTCG = [
    ("LeafSet010", "chinor barglari (panjasimon)"),
    ("LeafSet004", "terak barglari (yuraksimon)"),
    ("LeafSet013", "majnuntol barglari (ingichka)"),
    ("LeafSet019", "archa ninalari"),
    ("LeafSet005", "akatsiya barglari (murakkab)"),
    ("LeafSet024", "buta barglari"),
    ("LeafSet027", "kuzgi tushgan barglar (yerga)"),
    ("Grass004", "o't"),
    ("Ground111", "tuproq"),
    ("Gravel043", "shag'al"),
]

# Poly Haven: (asset_id, nima uchun)
POLYHAVEN = [
    ("bark_platanus", "chinor po'stlog'i (Platanus)"),
    ("bark_willow_02", "majnuntol po'stlog'i"),
    ("pine_bark", "archa po'stlog'i"),
    ("bark_brown_02", "terak/akatsiya po'stlog'i"),
]

# Poly Haven PBR materiallari (shahar): albedo + normal (GL) + ARM (AO/roughness/metal), 2K.
# Keyin: node game/scripts/pbr.mjs (1K va 2K webp)
PBR = [
    ("red_brick", "g'isht fasad"),
    ("white_plaster_02", "suvoq (mehmonxona, panel uy)"),
    ("concrete_wall_003", "beton (ofis, bordyur)"),
    ("concrete_tile_facade", "beton plitali fasad"),
    ("asphalt_02", "asfalt"),
    ("precast_stone_paving", "trotuar plitasi"),
    ("metal_plate", "metall (ustun, quti)"),
    ("wood_planks", "yog'och (skameyka)"),
    # uy interyeri (5-topshiriq)
    ("rectangular_parquet", "uy: parket"),
    ("floor_tiles_06", "uy: oshxona/hammom kafeli"),
    ("marble_01", "uy: marmar (stol usti, hammom devori)"),
    ("plastered_wall_04", "uy: devor suvog'i"),
    ("velour_velvet", "uy: divan matosi"),
    ("rough_linen", "uy: choyshab, parda"),
    ("poly_wool_herringbone", "uy: gilam (jun to'qima)"),
    ("kitchen_wood", "uy: shkaf, oshxona mebeli"),
]

# Poly Haven modellari (CC0), glTF 1K. Keyin: node game/scripts/models.mjs (soddalashtirish + siqish)
MODELS = [
    ("painted_wooden_bench", "skameyka"),
    ("street_lamp_02", "ko'cha chiroq ustuni"),
    ("metal_trash_can", "chiqindi qutisi"),
    ("planter_box_01", "gul qutisi"),
    ("concrete_road_barrier_02", "yo'l to'sig'i"),
    # uy mebeli (5-topshiriq)
    ("sofa_02", "uy: divan (oddiy)"),
    ("sofa_03", "uy: divan (katta)"),
    ("ArmChair_01", "uy: kreslo"),
    ("coffee_table_round_01", "uy: jurnal stoli (dumaloq)"),
    ("modern_coffee_table_01", "uy: jurnal stoli (zamonaviy)"),
    ("round_wooden_table_01", "uy: ovqatlanish stoli"),
    ("dining_chair_02", "uy: stul"),
    ("potted_plant_04", "uy: tuvakdagi gul"),
    ("fancy_picture_frame_01", "uy: devordagi rasm"),
    ("standing_picture_frame_01", "uy: selfi ramkasi"),
    ("boombox", "uy: musiqa markazi"),
    ("ornate_mirror_01", "uy: ko'zgu"),
    ("vintage_electric_kettle", "uy: choynak"),
    ("painted_wooden_nightstand", "uy: tumbochka"),
    ("throw_pillows_01", "uy: yostiqchalar"),
    ("modern_wooden_cabinet", "uy: TV tumbasi"),
    ("pot_enamel_01", "uy: qozon (ovqat pishirish)"),
    ("ceramic_vase_01", "uy: guldon (sovg'a gul)"),
    ("wall_clock", "uy: devor soati"),
]

# Poly Haven HDRI'lari (IBL): (asset_id, nima uchun). Keyin: node game/scripts/hdri.mjs
HDRIS = [
    ("canary_wharf", "kunduzgi shahar osmoni"),
    ("sunset_jhbcentral", "shomgi shahar"),
    ("shanghai_bund", "tungi shahar"),
]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def fetch_ambientcg(asset):
    out = os.path.join(ROOT, asset)
    if os.path.isdir(out) and os.listdir(out):
        return f"{asset}: bor"
    data = get(f"https://ambientcg.com/get?file={asset}_1K-JPG.zip")
    os.makedirs(out, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name in z.namelist():
            if name.lower().endswith((".jpg", ".png")) and "preview" not in name.lower():
                with open(os.path.join(out, os.path.basename(name)), "wb") as f:
                    f.write(z.read(name))
    return f"{asset}: {len(os.listdir(out))} fayl"


def fetch_polyhaven(asset):
    out = os.path.join(ROOT, asset)
    if os.path.isdir(out) and os.listdir(out):
        return f"{asset}: bor"
    files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    os.makedirs(out, exist_ok=True)
    n = 0
    for key, short in (("Diffuse", "diff"), ("nor_gl", "nor_gl"), ("Rough", "rough")):
        url = files.get(key, {}).get("1k", {}).get("jpg", {}).get("url")
        if url:
            with open(os.path.join(out, f"{asset}_{short}_1k.jpg"), "wb") as f:
                f.write(get(url))
            n += 1
    return f"{asset}: {n} fayl"


def fetch_pbr(asset):
    out = os.path.join(ROOT, "..", "pbr", asset)
    if os.path.isdir(out) and len(os.listdir(out)) >= 3:
        return f"{asset}: bor"
    os.makedirs(out, exist_ok=True)
    files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    n = 0
    for key, short in (("Diffuse", "diff"), ("nor_gl", "nor"), ("arm", "arm")):
        url = files.get(key, {}).get("2k", {}).get("jpg", {}).get("url")
        if url:
            with open(os.path.join(out, f"{short}.jpg"), "wb") as f:
                f.write(get(url))
            n += 1
    return f"{asset}: {n} fayl"


def fetch_model(asset):
    out = os.path.join(ROOT, "..", "models", asset)
    if os.path.isdir(out) and os.listdir(out):
        return f"{asset}: bor"
    os.makedirs(out, exist_ok=True)
    files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    g = files["gltf"]["1k"]["gltf"]
    with open(os.path.join(out, f"{asset}.gltf"), "wb") as f:
        f.write(get(g["url"]))
    for rel, info in g.get("include", {}).items():
        dst = os.path.join(out, *rel.split("/"))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "wb") as f:
            f.write(get(info["url"]))
    return f"{asset}: {1 + len(g.get('include', {}))} fayl"


def fetch_hdri(asset):
    out = os.path.join(ROOT, "..", "hdri")
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, f"{asset}_1k.hdr")
    if os.path.exists(path):
        return f"{asset}: bor"
    files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    with open(path, "wb") as f:
        f.write(get(files["hdri"]["1k"]["hdr"]["url"]))
    return f"{asset}: yuklandi"


if __name__ == "__main__":
    os.makedirs(ROOT, exist_ok=True)
    for asset, why in AMBIENTCG:
        print(f"ambientCG  {fetch_ambientcg(asset):28} — {why}")
    for asset, why in POLYHAVEN:
        print(f"Poly Haven {fetch_polyhaven(asset):28} — {why}")
    for asset, why in PBR:
        print(f"PBR        {fetch_pbr(asset):28} — {why}")
    for asset, why in MODELS:
        print(f"Model      {fetch_model(asset):28} — {why}")
    for asset, why in HDRIS:
        print(f"HDRI       {fetch_hdri(asset):28} — {why}")
    sys.exit(0)
