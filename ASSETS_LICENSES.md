# Assetlar va litsenziyalar

O'yinga qo'shiladigan har bir tashqi asset (model, tekstura, HDRI, ovoz, musiqa, shrift)
shu yerga yoziladi. Litsenziyasi aniq bo'lmagan narsa ishlatilmaydi. GTA va boshqa
o'yinlardan model, logo va musiqa olinmaydi.

Ruxsat etilgan manbalar: Kenney (CC0), Quaternius (CC0), Poly Pizza (CC0 / CC-BY),
Mixamo (bepul, Adobe shartlari), ambientCG va Poly Haven (CC0).

| Asset | Fayl (repoda) | Manba (URL) | Muallif | Litsenziya | Qo'shilgan sana |
|---|---|---|---|---|---|
| Walk/Run animatsiyalari | `game/public/models/anims/base.glb` | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (Soldier.glb, faqat yurish/yugurish) | Mixamo (Adobe), three.js misollari orqali | Mixamo shartlari: o'yin ichida bepul ishlatish; xom faylni alohida tarqatish mumkin emas | 2026-11-29 |
| Raqs animatsiyasi | `game/public/models/anims/dance.glb` | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (Michelle.glb, faqat animatsiya; model ishlatilmaydi) | Mixamo (Adobe), three.js misollari orqali | Mixamo shartlari (yuqoridagidek) | 2026-11-29 |

| Barg atlaslari: LeafSet010 (chinor), LeafSet004 (terak), LeafSet013 (tol), LeafSet019 (archa), LeafSet005 (akatsiya), LeafSet024 (buta), LeafSet027 (tushgan barglar) | `game/public/textures/trees/*_leaves.webp`, `game/public/textures/leaves_fallen.webp` (qayta yig'ilgan "barg to'dalari") | https://ambientcg.com/list?q=LeafSet | ambientCG (Lennart Demes) | CC0 1.0 | 2026-11-29 |
| Yer: Grass004, Ground111, Gravel043 | `game/public/textures/ground/*.webp` | https://ambientcg.com | ambientCG | CC0 1.0 | 2026-11-29 |
| HDRI: canary_wharf (kun), sunset_jhbcentral (shom), shanghai_bund (tun) | `game/public/hdri/*.hdr` (512×256 ga kichraytirilgan, `scripts/hdri.mjs`) | https://polyhaven.com/hdris | Poly Haven (Andreas Mischok, Greg Zaal va b.) | CC0 1.0 | 2026-11-29 |
| Shahar PBR (albedo + normal + ARM): red_brick, white_plaster_02, concrete_wall_003, concrete_tile_facade, asphalt_02, precast_stone_paving, metal_plate, wood_planks | `game/public/textures/pbr/*_{1k,2k}.webp` (`scripts/pbr.mjs`) | https://polyhaven.com/textures | Poly Haven | CC0 1.0 | 2026-11-29 |
| Ko'cha jihozlari: painted_wooden_bench (skameyka), street_lamp_02 (chiroq boshi va qo'li), metal_trash_can (chiqindi qutisi), planter_box_01 (gul qutisi), concrete_road_barrier_02 (beton to'siq) | `game/public/models/props/*.glb` (meshopt bilan soddalashtirilgan va siqilgan, `scripts/models.mjs`) | https://polyhaven.com/models | Poly Haven | CC0 1.0 | 2026-11-29 |
| Po'stloq: bark_platanus (chinor), bark_willow_02, pine_bark, bark_brown_02 | `game/public/textures/trees/bark_*.webp` | https://polyhaven.com/textures/bark | Poly Haven | CC0 1.0 | 2026-11-29 |
| Uy mebeli (5-topshiriq): sofa_02, sofa_03, ArmChair_01, coffee_table_round_01, modern_coffee_table_01, round_wooden_table_01, dining_chair_02, potted_plant_04, fancy_picture_frame_01, standing_picture_frame_01, boombox, ornate_mirror_01, vintage_electric_kettle, painted_wooden_nightstand, throw_pillows_01, modern_wooden_cabinet, pot_enamel_01, ceramic_vase_01, wall_clock | `game/public/models/home/*.glb` (meshoptimizer bilan soddalashtirilgan, teksturalar 512–1024 px WebP; `scripts/models.mjs`) | https://polyhaven.com/models | Poly Haven mualliflari | CC0 1.0 | 2026-11-29 |
| Uy PBR (albedo + normal + ARM): rectangular_parquet, floor_tiles_06, marble_01, plastered_wall_04, velour_velvet, rough_linen, poly_wool_herringbone, kitchen_wood | `game/public/textures/pbr/*_{1k,2k}.webp` (`scripts/pbr.mjs`) | https://polyhaven.com/textures | Poly Haven mualliflari | CC0 1.0 | 2026-11-29 |
| Uy ovozlari va musiqasi (TV kanallari, 3 kuy: "Toshkent oqshomi", "Bahor raqsi", "Sevgi valsi"), shahar fon shovqini | kodda sintez qilinadi (`game/src/home/media.js`, `game/src/audio/ambience.js`) | — | loyiha (o'zimiz yaratgan) | loyiha litsenziyasi | 2026-11-29 |

> Teksturalar `python game/scripts/fetch_textures.py` bilan yuklab olinadi va `npm run textures` bilan
> o'yin uchun tayyorlanadi (qayta yaratsa bo'ladi).

> Xom fayllar (`game/assets-src/`) repoga qo'yilmaydi. Mixamo'dan yangi personajlar kelganda
> (`game/assets-src/MIXAMO.md`) ular ham shu jadvalga yoziladi.

## Personajlar (6-topshiriq, A bosqich, 2026-12-24)

Yigit va qiz MakeHuman tanasidan Blender 4.5 + MPFB 2.0.18 da yig'ilgan (`game/scripts/blender/`), keyin
`npm run odam` bilan siqilgan. Fayllar: `game/public/models/odam/{m,f}/`. Tana, teri, ko'z, kiprik, qosh, tish,
skelet va yuz morflari (`base.glb`, `lod.glb`) — MakeHuman system assets va MPFB faceunits01, CC0 1.0
(https://static.makehumancommunity.org/assets/assetpacks.html). Soqollar, do'ppi, ro'mol, sumka, soat, telefon,
piyola va qoshiq — loyihaniki (kodda yaratilgan). "Turish" va hamma juftlik/yeyish harakatlari ham loyihaniki.

**O'zgartirishlar (CC-BY talabi):** tanaga moslab kiydirilgan, uchburchaklari kamaytirilgan, teksturasi
kulrangga keltirilib o'yinda bo'yaladi, ba'zi qismlari olib tashlangan.

| Asl nomi | Fayl | Manba | Muallif | Litsenziya |
|---|---|---|---|---|
| short04 | `m/soch_kirpi.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| short01 | `m/soch_qisqa.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| short02 | `m/soch_toqli.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| short03 | `m/soch_yon.glb`, `f/soch_yon.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| afro01 | `m/soch_jingalak.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| culturalibre_hair_02 | `m/soch_taroq.glb` | http://www.makehumancommunity.org/node/2892 | culturalibre | CC0 1.0 |
| elvs_maxwell_hair | `m/soch_tik.glb` | http://www.makehumancommunity.org/node/1639 | Elvaerwyn | CC-BY |
| long01 | `f/soch_uzun.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| ponytail01 | `f/soch_dum.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| toigo_blunt_bob_with_bangs | `f/soch_kare.glb` | http://www.makehumancommunity.org/node/1681 | MargaretToigo | CC0 1.0 |
| rehmanpolanski_hair_bun_brown | `f/soch_tugun.glb` | http://www.makehumancommunity.org/node/2477 | RehmanPolanski | CC0 1.0 |
| braid01 | `f/soch_orim.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| elvs_daisy_hair | `f/soch_tolqin.glb` | http://www.makehumancommunity.org/node/1859 | Elvaerwyn | CC-BY |
| elvs_wavy_bob | `f/soch_buyra.glb` | http://www.makehumancommunity.org/node/1551 | Elvaerwyn | CC-BY |
| elvs_crude_t-shirt_male | `m/futbolka.glb` | http://www.makehumancommunity.org/node/1416 | Elvaerwyn | CC0 1.0 |
| elvs_male_shirt_untucked_bd1 | `m/koylak_yoqali.glb` | http://www.makehumancommunity.org/node/1800 | Elvaerwyn | CC-BY |
| toigo_fisherman_sweater | `m/sviter.glb` | http://www.makehumancommunity.org/node/1187 | MargaretToigo | CC0 1.0 |
| namuhekam_male_polo_shirt | `m/polo.glb` | http://www.makehumancommunity.org/node/2909 | namuhekam | CC0 1.0 |
| punkduck_male_classic_jeans | `m/jinsi.glb` | http://www.makehumancommunity.org/node/1655 | punkduck | CC-BY |
| mindfront_male_trousers_1 | `m/shim_klassik.glb` | http://www.makehumancommunity.org/node/746 | Mindfront | CC-BY |
| male_casualsuit05 | `m/kurtka.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| punkduck_winter_coat | `m/palto.glb`, `f/palto.glb` | http://www.makehumancommunity.org/node/443 | punkduck | CC-BY |
| joepal_crude_t-shirt_female | `f/futbolka.glb` | http://www.makehumancommunity.org/node/894 | Joel Palmius | CC0 1.0 |
| mindfront_knitted_sweater_01 | `f/sviter.glb` | http://www.makehumancommunity.org/node/660 | Mindfront | CC-BY |
| elvs_ruffle_sleeve_peasant_blouse_1 | `f/bluzka.glb` | http://www.makehumancommunity.org/node/1256 | Elvaerwyn | CC-BY |
| punkduck_female_tight_jeans | `f/jinsi.glb` | http://www.makehumancommunity.org/node/391 | punkduck | CC-BY |
| mindfront_female_trousers_1 | `f/shim_klassik.glb` | http://www.makehumancommunity.org/node/790 | Mindfront | CC-BY |
| toigo_long_full_skirt | `f/yubka_uzun.glb` | http://www.makehumancommunity.org/node/1727 | MargaretToigo | CC0 1.0 |
| punkduck_retro_polka_dot_skirt | `f/yubka_midi.glb` | http://www.makehumancommunity.org/node/780 | punkduck | CC-BY |
| wdg_mycenaean_tunic | `f/koylak_atlas.glb` | http://www.makehumancommunity.org/node/1763 | WDG | CC0 1.0 |
| aethelraed_flapper_dress | `f/koylak_yengil.glb` | http://www.makehumancommunity.org/node/581 | Aethelraed_Unraed | CC0 1.0 |
| elvs_hooded_sweat_jacket1 | `f/kurtka.glb` | http://www.makehumancommunity.org/node/1450 | Elvaerwyn | CC-BY |
| shoes05 | `m/krossovka.glb`, `f/krossovka.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| shoes04 | `m/tufli.glb` | http://www.makehumancommunity.org | MakeHuman jamoasi | CC0 1.0 |
| toigo_ankle_boots_female | `f/etik.glb` | http://www.makehumancommunity.org/node/1738 | MargaretToigo | CC0 1.0 |
| toigo_ballet_flats | `f/balet.glb` | http://www.makehumancommunity.org/node/1734 | MargaretToigo | CC0 1.0 |
| toigo_round_glasses_leopard | `m/koz_dumaloq.glb`, `f/koz_dumaloq.glb` | http://www.makehumancommunity.org/node/1070 | MargaretToigo | CC0 1.0 |
| spamrakuen_tbm_glasses_frames_01 | `m/koz_tort.glb`, `f/koz_tort.glb` | http://www.makehumancommunity.org/node/3330 | spamrakuen | CC0 1.0 |
| frankyaye_glasses_library_male | `m/koz_quyosh.glb`, `f/koz_quyosh.glb` | http://www.makehumancommunity.org/node/153 | frankyaye | CC0 1.0 |

## Kod kutubxonalari

| Kutubxona | Litsenziya |
|---|---|
| Blender 4.5, MPFB2 (faqat asset yig'ish; o'yinga kirmaydi) | GPL-3.0 (natijaviy modellar CC0) |
| three.js | MIT |
| Vite (faqat build) | MIT |
| serve (static server) | MIT |
| Rapier (`@dimforge/rapier3d-compat`) | Apache-2.0 |
| postprocessing (pmndrs) | Zlib |
| n8ao (N8AO ambient occlusion, N8python) | ISC |
| glTF-Transform, meshoptimizer, sharp (faqat asset quvuri) | MIT / MIT / Apache-2.0 |
| ez-tree (daraxt geometriyasi generatori, `game/src/world/trees/eztree/`, o'zgartirilgan nusxa) | MIT, © 2024 Daniel Greenheck. Paket ichidagi teksturalar ishlatilmaydi (barglarning manbasi ko'rsatilmagan, qayin/qarag'ay po'stlog'i texturecan.com'dan) |

## Microsoft Rocketbox (A2 namuna, 2026-12-24)

| Asl nomi | Fayl | Manba | Muallif | Litsenziya |
|---|---|---|---|---|
| Male_Adult_02 (A3 yigit: bosh shakli, yuz va kiyim teksturasi o'zgartirilgan), Female_Adult_05 va harakatlar (idle_neutral_01, walk_neutral, run_neutral, sit_chair_breathe_01) | `game/public/models/rb/` | https://github.com/microsoft/Microsoft-Rocketbox | Microsoft | MIT |

O'zgartirishlar: suyak nomlari o'yinga moslangan, yuz morflari 4 taga jamlangan, teksturalar WebP ga siqilgan
(`game/scripts/blender/rocketbox.sh`, `game/scripts/rocketbox.mjs`). Litsenziya matni:

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## A3 yigit (2026-12-24)

- Yuz teksturasi: foydalanuvchi bergan portret (`game/docs/3d/namuna/yigit-yuz.jpg`, Astra) proyeksiyasi + Rocketbox terisi (MIT). Portretning o'z litsenziyasi foydalanuvchidan.
- Soch, mo'ylov, yoqa, botinka tagi, trikotaj va jinsi to'qimasi: o'zimiz yaratgan (`game/scripts/blender/yigit/`), tashqi asset yo'q.

## A5 (foydalanuvchi bergan namuna rasmlardan o'zimiz qurganlar)

| Fayl | Manba |
|---|---|
| `game/public/models/mashina/*` | geometriya: `game/scripts/blender/mashina/` (o'zimizniki); atlas: foydalanuvchining A5 rasmlaridan, brend belgilarisiz |
| `game/public/textures/a5/*` | foydalanuvchining A5 rasmlaridan choksiz qilingan plitkalar (`game/scripts/kocha_tex.*`) |
| Juftlik kiyimi, soch relyefi, mato plitkalari | o'zimiz qurgan, A5 rasmlari asosida |

A5 rasmlarining asl muallifi/litsenziyasi noma'lum (foydalanuvchi bergan).

## A6 (2026-12-25)

Hammom jihozlari, ilgich va javon — loyiha uchun yozilgan protsedural Three.js geometriyasi
(`game/src/home/bathroom.js`). Materiallar mavjud uy to'plamidan. Tashqi model qo'shilmadi.

A6 eshik, kalit, lift, zina, podyezd, oziq-ovqat va paket modellari loyiha uchun Three.js orqali yaratildi. Tashqi audio Git'ga kiritilmaydi.
