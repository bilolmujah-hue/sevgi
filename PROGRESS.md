# Sevgi Shahri: ish hisoboti

Har qadamdan keyin 2-3 qatorlik hisobot (eng yangisi pastda).

## 3-topshiriq

### 1. Yigit personaji (2026-11-29)
"Yigit" endi to'liq ishlaydi: three.js'dagi Ready Player Me modeli (soch, soqol, kiyim alohida qism) Soldier animatsiyalariga rest pozaga nisbatan qayta bog'landi (oddiy nusxalashda tana egilib qolardi). Yaratish ekranida yigit/qiz tanlanadi; yigitga yubka/ro'mol chiqmaydi.
Piyodalar endi ikki jinsda (har jins uchun alohida model pool'i), har biri seed bilan noyob. Remy/Sophie kelsa: `assets-src/mixamo/characters/Yigit.glb` + `npm run assets`, kod o'zgarmaydi.
Tuzatilgan eski xatolar: yaratish ekranida jins almashganda model ko'rinmasdi; kadr bosh suyagini emas, `Wolf3D_Head` mesh'ini olardi.

### 2. Mashinalar (2026-11-29)
Istalgan mashinaga (yo'l chetidagi ~300 ta, svetoforda turgan, o'zing qoldirgan) yaqinlashib E / "Mashinaga o'tirish" — haydash (Rapier raycast-vehicle: osma, rul, drift, qo'l tormozi), fara, signal, 2 kamera (orqadan/salondan), tutun, dvigatel ovozi, tushish. 9 model protsedural: Damas, Nexia, Cobalt, Gentra, Malibu, Spark, taksi, avtobus, yuk mashinasi — hammasi bitta BatchedMesh'da (~6 draw call).
Avtobuslar bulvardagi 8 bekatda to'xtaydi, yo'l harakati svetoforga va o'yinchi mashinasiga bo'ysunadi, piyodalar mashinadan qochadi. Multiplayer: sherik mashinangni ko'radi, yo'lovchi o'rindig'iga o'tiradi, birga ketasizlar (2 brauzerda sinaldi, farq ~1 m).
