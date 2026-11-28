# Assetlar va litsenziyalar

O'yinga qo'shiladigan har bir tashqi asset (model, tekstura, HDRI, ovoz, musiqa, shrift)
shu yerga yoziladi. Litsenziyasi aniq bo'lmagan narsa ishlatilmaydi. GTA va boshqa
o'yinlardan model, logo va musiqa olinmaydi.

Ruxsat etilgan manbalar: Kenney (CC0), Quaternius (CC0), Poly Pizza (CC0 / CC-BY),
Mixamo (bepul, Adobe shartlari), ambientCG va Poly Haven (CC0).

| Asset | Fayl (repoda) | Manba (URL) | Muallif | Litsenziya | Qo'shilgan sana |
|---|---|---|---|---|---|
| Michelle (personaj, vaqtincha) | `game/public/models/characters/qiz.glb` | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (Michelle.glb) | Mixamo (Adobe), three.js misollari orqali | Mixamo shartlari: o'yin ichida bepul ishlatish; xom faylni alohida tarqatish mumkin emas | 2026-11-29 |
| Idle/Walk/Run animatsiyalari | `game/public/models/anims/base.glb` | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (Soldier.glb, faqat animatsiyalar) | Mixamo (Adobe), three.js misollari orqali | Mixamo shartlari (yuqoridagidek) | 2026-11-29 |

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
| glTF-Transform, meshoptimizer, sharp (faqat asset quvuri) | MIT / MIT / Apache-2.0 |
