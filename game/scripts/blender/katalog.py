"""Qaysi MakeHuman asseti o'yinda nima bo'ladi. slot: hair, beard, top, outer, bottom, dress, shoes."""

MORPHS = {
    "blink": [("eyeBlinkLeft", 1.0), ("eyeBlinkRight", 1.0)],
    "smile": [("mouthSmileLeft", 0.75), ("mouthSmileRight", 0.75), ("cheekSquintLeft", 0.5), ("cheekSquintRight", 0.5), ("eyeSquintLeft", 0.25), ("eyeSquintRight", 0.25)],
    "open": [("jawOpen", 0.6)],
}

HUMANS = {
    "m": {
        "h": 1.78,
        "macro": {"gender": 1.0, "age": 0.5, "muscle": 0.62, "weight": 0.45, "proportions": 0.8, "height": 0.52, "cupsize": 0.5, "firmness": 0.5, "race": {"asian": 0.3, "caucasian": 0.7, "african": 0.0}},
        "detail": {"head/head-oval": 0.3, "chin/chin-width-incr": 0.15, "chin/chin-jaw-drop-decr": 0.2},
        "skin": "young_caucasian_male/young_lightskinned_male_diffuse.png",
        "eyes": "brownlight_eye.png", "lashes": "eyelashes01", "brows": "eyebrow001",
    },
    "f": {
        "h": 1.68,
        "macro": {"gender": 0.0, "age": 0.48, "muscle": 0.45, "weight": 0.44, "proportions": 0.85, "height": 0.52, "cupsize": 0.45, "firmness": 0.6, "race": {"asian": 0.35, "caucasian": 0.65, "african": 0.0}},
        "detail": {"head/head-oval": 0.4, "eyes/l-eye-scale-incr": 0.25, "eyes/r-eye-scale-incr": 0.25, "nose/nose-scale-horiz-decr": 0.2},
        "skin": "young_caucasian_female/young_lightskinned_female_diffuse.png",
        "eyes": "brownlight_eye.png", "lashes": "eyelashes04", "brows": "eyebrow010",
    },
}

ITEMS = [
    # --- soch
    {"id": "soch_kirpi", "g": "m", "slot": "hair", "src": "hair/short04"},
    {"id": "soch_qisqa", "g": "m", "slot": "hair", "src": "hair/short01"},
    {"id": "soch_toqli", "g": "m", "slot": "hair", "src": "hair/short02"},
    {"id": "soch_yon", "g": "mf", "slot": "hair", "src": "hair/short03"},
    {"id": "soch_jingalak", "g": "m", "slot": "hair", "src": "hair/afro01"},
    {"id": "soch_taroq", "g": "m", "slot": "hair", "src": "hair/culturalibre_hair_02"},
    {"id": "soch_tik", "g": "m", "slot": "hair", "src": "hair/elvs_maxwell_hair"},
    {"id": "soch_uzun", "g": "f", "slot": "hair", "src": "hair/long01"},
    {"id": "soch_dum", "g": "f", "slot": "hair", "src": "hair/ponytail01"},
    {"id": "soch_kare", "g": "f", "slot": "hair", "src": "hair/toigo_blunt_bob_with_bangs"},
    {"id": "soch_tugun", "g": "f", "slot": "hair", "src": "hair/rehmanpolanski_hair_bun_brown"},
    {"id": "soch_orim", "g": "f", "slot": "hair", "src": "hair/braid01"},
    {"id": "soch_tolqin", "g": "f", "slot": "hair", "src": "hair/elvs_daisy_hair", "tris": 6500},
    {"id": "soch_buyra", "g": "f", "slot": "hair", "src": "hair/elvs_wavy_bob", "tris": 6000},
    # --- yigit kiyimi
    {"id": "futbolka", "g": "m", "slot": "top", "src": "clothes/elvs_crude_t-shirt_male"},
    {"id": "koylak_yoqali", "g": "m", "slot": "top", "src": "clothes/elvs_male_shirt_untucked_bd1"},
    {"id": "sviter", "g": "m", "slot": "top", "src": "clothes/toigo_fisherman_sweater"},
    {"id": "polo", "g": "m", "slot": "top", "src": "clothes/namuhekam_male_polo_shirt"},
    {"id": "jinsi", "g": "m", "slot": "bottom", "src": "clothes/punkduck_male_classic_jeans"},
    {"id": "shim_klassik", "g": "m", "slot": "bottom", "src": "clothes/mindfront_male_trousers_1"},
    {"id": "kurtka", "g": "m", "slot": "outer", "src": "clothes/male_casualsuit05", "keep": lambda z0, z1, n: z0 > 0.3, "inner": lambda n: 280 < n < 300},
    {"id": "palto", "g": "mf", "slot": "outer", "src": "clothes/punkduck_winter_coat"},
    # --- qiz kiyimi
    {"id": "futbolka", "g": "f", "slot": "top", "src": "clothes/joepal_crude_t-shirt_female"},
    {"id": "sviter", "g": "f", "slot": "top", "src": "clothes/mindfront_knitted_sweater_01"},
    {"id": "bluzka", "g": "f", "slot": "top", "src": "clothes/elvs_ruffle_sleeve_peasant_blouse_1"},
    {"id": "jinsi", "g": "f", "slot": "bottom", "src": "clothes/punkduck_female_tight_jeans"},
    {"id": "shim_klassik", "g": "f", "slot": "bottom", "src": "clothes/mindfront_female_trousers_1"},
    {"id": "yubka_uzun", "g": "f", "slot": "bottom", "src": "clothes/toigo_long_full_skirt"},
    {"id": "yubka_midi", "g": "f", "slot": "bottom", "src": "clothes/punkduck_retro_polka_dot_skirt"},
    {"id": "koylak_atlas", "g": "f", "slot": "dress", "src": "clothes/wdg_mycenaean_tunic"},
    {"id": "koylak_yengil", "g": "f", "slot": "dress", "src": "clothes/aethelraed_flapper_dress", "keep": lambda z0, z1, n: n > 1000},
    {"id": "kurtka", "g": "f", "slot": "outer", "src": "clothes/elvs_hooded_sweat_jacket1", "keep": lambda z0, z1, n: n > 100},
    # --- oyoq kiyim
    {"id": "krossovka", "g": "mf", "slot": "shoes", "src": "clothes/shoes05"},
    {"id": "tufli", "g": "m", "slot": "shoes", "src": "clothes/shoes04"},
    {"id": "etik", "g": "f", "slot": "shoes", "src": "clothes/toigo_ankle_boots_female"},
    {"id": "balet", "g": "f", "slot": "shoes", "src": "clothes/toigo_ballet_flats", "tris": 3000},
    # --- ko'zoynak
    {"id": "koz_dumaloq", "g": "mf", "slot": "glasses", "src": "clothes/toigo_round_glasses_leopard", "tris": 2000, "drop": lambda x, y, z: 0.04 < x < 0.0515 and y < 0.002},
    {"id": "koz_tort", "g": "mf", "slot": "glasses", "src": "clothes/spamrakuen_tbm_glasses_frames_01"},
    {"id": "koz_quyosh", "g": "mf", "slot": "glasses", "src": "clothes/frankyaye_glasses_library_male"},
]
