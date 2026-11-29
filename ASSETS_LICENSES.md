# Assetlar va litsenziyalar

O'yinga qo'shiladigan har bir tashqi asset (model, tekstura, HDRI, ovoz, musiqa, shrift)
shu yerga yoziladi. Litsenziyasi aniq bo'lmagan narsa ishlatilmaydi. GTA va boshqa
o'yinlardan model, logo va musiqa olinmaydi.

Ruxsat etilgan manbalar: Kenney (CC0), Quaternius (CC0), Poly Pizza (CC0 / CC-BY),
Mixamo (bepul, Adobe shartlari), ambientCG va Poly Haven (CC0).

| Asset | Fayl (repoda) | Manba (URL) | Muallif | Litsenziya | Qo'shilgan sana |
|---|---|---|---|---|---|
| Michelle (personaj, vaqtincha) | `game/public/models/characters/qiz.glb` | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (Michelle.glb) | Mixamo (Adobe), three.js misollari orqali | Mixamo shartlari: o'yin ichida bepul ishlatish; xom faylni alohida tarqatish mumkin emas | 2026-11-29 |
| Yigit: Ready Player Me avatari (vaqtincha) | `game/public/models/characters/yigit.glb`, `yigit_lod.glb` | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (readyplayer.me.glb) | Ready Player Me, three.js misollari orqali | three.js reposida alohida litsenziya ko'rsatilmagan (Ready Player Me shartlari). Faqat vaqtincha: Mixamo Remy kelganda almashtiriladi (MIXAMO.md) | 2026-11-29 |
| Idle/Walk/Run animatsiyalari | `game/public/models/anims/base.glb` | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (Soldier.glb, faqat animatsiyalar) | Mixamo (Adobe), three.js misollari orqali | Mixamo shartlari (yuqoridagidek) | 2026-11-29 |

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
> (`game/assets-src/MIXAMO.md`) vaqtinchalik modellar almashtiriladi.

## Kod kutubxonalari

| Kutubxona | Litsenziya |
|---|---|
| three.js | MIT |
| Vite (faqat build) | MIT |
| serve (static server) | MIT |
| Rapier (`@dimforge/rapier3d-compat`) | Apache-2.0 |
| postprocessing (pmndrs) | Zlib |
| n8ao (N8AO ambient occlusion, N8python) | ISC |
| glTF-Transform, meshoptimizer, sharp (faqat asset quvuri) | MIT / MIT / Apache-2.0 |
| ez-tree (daraxt geometriyasi generatori, `game/src/world/trees/eztree/`, o'zgartirilgan nusxa) | MIT, © 2024 Daniel Greenheck. Paket ichidagi teksturalar ishlatilmaydi (barglarning manbasi ko'rsatilmagan, qayin/qarag'ay po'stlog'i texturecan.com'dan) |
