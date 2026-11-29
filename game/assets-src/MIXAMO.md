# Mixamo: yuklab olinadigan personajlar va animatsiyalar

Mixamo (https://www.mixamo.com) bepul, lekin Adobe akkaunti bilan kiriladi.
Hammasi **bitta Mixamo skeleti**da (`mixamorig*` suyaklar), shuning uchun har qanday
animatsiya har qanday personajga tushadi (spec 7.1, 7.2).

> Mixamo shartlari: o'yin ichida ishlatish mumkin, lekin xom fayllarni alohida tarqatish
> mumkin emas. Shuning uchun `assets-src/mixamo/` **gitignore'da**, repoga faqat o'yin
> uchun siqilgan `.glb` fayllar tushadi.

## Fayllarni qayerga qo'yish

```
game/assets-src/mixamo/characters/   ← personajlar (.fbx)
game/assets-src/mixamo/anims/        ← animatsiyalar (.fbx)
```

Fayl nomi jadvaldagi **"Fayl nomi"** ustuni bilan bir xil bo'lsin (masalan `Walk.fbx`).
Keyin `npm run assets` ularni `.glb`ga o'girib, siqib, `public/models/`ga yozadi.

---

## 1. Personajlar

**Sozlamalar:** Format: `FBX Binary (.fbx)` · Pose: `T-pose` · Skin: `With Skin`

Oddiy, zamonaviy kiyimdagi (harbiy, fantastik, zombi emas) personajlarni tanlang.
Agar nomi topilmasa, tavsifga mos boshqasini oling.

| Fayl nomi | Mixamo'da qidirish | Kim | Ustuvorlik |
|---|---|---|---|
| `Yigit.fbx` | **Remy** (yoki Josh, Bryce) | Asosiy yigit: kundalik kiyim, 20–30 yosh | **1-bosqich uchun kerak** |
| `Qiz.fbx` | **Sophie** (yoki Kaya, Megan) | Asosiy qiz: kundalik kiyim, 20–30 yosh | **1-bosqich uchun kerak** |
### NPC piyodalar (keyinroq: 4–6 ta)

Har bir NPC o'yinda tasodifiy bo'y, gavda, soch, kiyim ranglari va aksessuar oladi
(seed bilan, ekranda ikki bir xil odam chiqmaydi). Shuning uchun asos modellar **bir-biridan
iloji boricha farq qilsin**: yoshi, gavdasi, kiyim uslubi.

| Fayl nomi | Mixamo'da qidirish | Kim | Nega kerak |
|---|---|---|---|
| `NPC_1.fbx` | **Malcolm** | O'rta yoshli erkak, kostyum | Ofis xodimi, ertalab ishga shoshilganlar |
| `NPC_2.fbx` | **Claire** | Ayol, ko'ylak yoki yubka | Yubkali/ko'ylakli siluet |
| `NPC_3.fbx` | **Leonard** | Kattaroq yoshli erkak | Keksa yoshdagi piyodalar (otaxonlar) |
| `NPC_4.fbx` | **Shannon** (yoki Jody) | Yosh ayol, sport/kundalik kiyim | Yoshlar, kechki bulvar |
| `NPC_5.fbx` | **Brian** (yoki Big Vegas, Bryce) | To'laroq gavdali erkak | Gavda xilma-xilligi |
| `NPC_6.fbx` | **Elizabeth** (yoki Kate, Megan) | O'rta yoshli ayol | Opa-singillar, onalar |

Agar shu nomlar topilmasa: o'sha tavsifga mos, **oddiy zamonaviy kiyimdagi** boshqa personajni
oling (harbiy, fantastik, zombi, robot emas).

### Muhim: modelda qismlar alohida bo'lsin

Yuklashdan oldin Mixamo oynasida personajni aylantirib ko'ring. Soch, ust kiyim, shim va oyoq
kiyim **alohida qism** (alohida material) bo'lgani yaxshi: o'yinda ularning rangi alohida
o'zgartiriladi. Sochi tana bilan bitta bo'lgan modelda soch turini almashtirib bo'lmaydi
(yangi soch eskisining ustiga tushadi). Fayl kelgach men qismlarini tekshirib, xabar beraman.

---

## 2. Animatsiyalar

**Sozlamalar:** Format: `FBX Binary (.fbx)` · Skin: **`Without Skin`** · Frames per second: `30` · Keyframe Reduction: `none`

**In Place** belgisi bor animatsiyalarda uni **yoqing** (personaj joyida qoladi,
harakatni o'yin kodi boshqaradi). Animatsiyani yuklashdan oldin istalgan personajni tanlab
qo'yish mumkin: skelet bir xil.

### 1-bosqich uchun (birinchi navbatda)

| Fayl nomi | Mixamo'da qidirish | In Place |
|---|---|---|
| `Idle.fbx` | Breathing Idle | – |
| `Idle2.fbx` | Happy Idle (yoki Looking Around) | – |
| `Walk.fbx` | Walking | ✅ |
| `Run.fbx` | Running | ✅ |
| `Sprint.fbx` | Fast Run | ✅ |
| `Jump.fbx` | Jump | ✅ |
| `WalkBack.fbx` | Walking Backwards | ✅ |
| `TurnL.fbx` | Left Turn | – |
| `TurnR.fbx` | Right Turn | – |
| `Phone.fbx` | Talking On Phone | – |
| `Texting.fbx` | Texting While Standing | – |
| `SitIdle.fbx` | Sitting Idle | – |
| `StandToSit.fbx` | Stand To Sit | – |
| `SitToStand.fbx` | Sit To Stand | – |
| `Wave.fbx` | Waving | – |

### Keyingi bosqichlar uchun (shoshilinch emas)

| Fayl nomi | Mixamo'da qidirish | Qaysi bosqich |
|---|---|---|
| `CarEnter.fbx` | Entering Car | 2 (mashinalar) |
| `CarExit.fbx` | Exiting Car | 2 |
| `Drive.fbx` | Driving | 2 |
| `LieDown.fbx` | Laying Down (yoki Lying Down) | 3 (uy, uxlash) |
| `Sleep.fbx` | Sleeping Idle | 3 |
| `SitSofa.fbx` | Sitting (divanda, "Sitting" / "Sitting Talking") | 3 |
| `Eat.fbx` | Eating | 3 |
| `Dance1.fbx` | Hip Hop Dancing | 6 (klub) |
| `Dance2.fbx` | Salsa Dancing | 6 |
| `Dance3.fbx` | Samba Dancing | 6 |
| `Dance4.fbx` | Swing Dancing | 6 |
| `Dance5.fbx` | Silly Dancing | 6 |
| `Swim.fbx` | Swimming | 6 (Chorvoq) |
| `Tread.fbx` | Treading Water | 6 |
| `Selfie.fbx` | Selfie (topilsa) | 5 |

Quchoqlash, o'pish va qo'l ushlash Mixamo'da juftlik uchun yo'q: ular prototipdagidek
suyaklarni protsedural aylantirib qilinadi.

---

## Hozircha nima ishlatiladi

Siz yuklaguningizcha o'yin three.js repozitoriyasidagi modellardan foydalanadi:
- **Yigit:** `readyplayer.me.glb` (Ready Player Me, Mixamo nomli skelet; soch, soqol, kiyim alohida qism)
- **Qiz:** `Michelle.glb` (Mixamo)
- Animatsiyalar: `Soldier.glb` (Idle/Walk/Run) va Michelle'ning raqsi

Animatsiyalar har modelga **rest pozaga nisbatan** bog'lanadi (`src/player/character.js`), shuning
uchun suyaklarining boshlang'ich burilishi Mixamo'dan farq qiladigan model ham to'g'ri harakatlanadi.

## Remy / Sophie kelganda (kod o'zgarmaydi)

1. Mixamo'dan FBX yuklang (yuqoridagi sozlamalar bilan).
2. Blender'da: File → Import → FBX, keyin File → Export → glTF 2.0, format **glTF Binary (.glb)**.
3. Faylni `game/assets-src/mixamo/characters/Yigit.glb` (yoki `Qiz.glb`) qilib qo'ying.
4. `cd game && npm run assets` — skript `.glb` ni avtomatik oladi (readyplayer.me / Michelle o'rniga),
   siqadi, piyodalar uchun yengil LOD yasaydi va `public/models/manifest.json` ni yangilaydi.

Manba tartibi `scripts/assets.mjs` dagi `CHARACTERS` ro'yxatida. Bo'y ham shu yerda (yigit 1.78 m, qiz 1.68 m).
