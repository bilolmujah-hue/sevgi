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

### 3. Uylarga kirish — interyerlar (2026-11-29)
4 ta binoda haqiqiy eshik va "Kirish" (boshqa binolarda yozuv yo'q): podyezd (lift bilan 9 qavat, 5-qavatda kvartira: dahliz, mehmonxona — divan, TV yoqiladi, chiroq; oshxona, yotoqxona — karavotda yotish, hammom), "Oqshom" kafesi (stollar, stullar, bar, yuruvchi ofitsiant), "Navro'z" (2 qavat, eskalator, lift, avtomatik eshik, 4 do'kon, food court; kiyim do'konida kiyim almashtirish ishlaydi), ofis lobbisi (qabulxona, lift, ofis qavati).
Har interyer alohida sahna (kirganda shahar chizilmaydi, ~40 draw call), qorayish bilan kiriladi. Ikki o'yinchi bitta interyerda bir-birini ko'radi, o'tirgan/yotgan joyi sinxron (2 brauzerda sinaldi). Ovqat buyurish va narxlar keyingi qadamda (pul serverda).

### 4. Hayot va pul (2026-11-29)
Pul faqat serverda (`game_economy.py`, yangi jadvallar: transactions, jobs_log, properties, vehicles): narx/mukofot server katalogidan, ish vaqti masofaga qarab tekshiriladi (teleport rad etiladi), soatiga limit, har o'zgarish yoziladi; 30 ta backend testi o'tadi. Ishlar: taksi (sariq taksida yo'lovchi), kuryer, "Oqshom"da ofitsiant.
Xaridlar: kafe/food court ovqati (to'qlik oshadi), kvartira (yolg'iz yoki sherik bilan teng ulushda — rozilik bilan), mashina (avtosalon, yoningizga keltiriladi, "Mening mashinalarim"dan chaqiriladi), kiyim (faqat do'konda, pullik). Kvartira eshigi faqat egasiga (yoki xonadagi sheringa) ochiladi, karavotda uxlash energiyani tiklaydi. HUD: pul, energiya/to'qlik, vazifa matni, mini-xarita, 📱 telefon.

## 4-topshiriq: vizual realizm

### 2. Erkak personaj: oyoq va qo'llar (2026-11-29)
Retarget faqat "restdan farq"ni ko'chirardi, rest pozalar esa har xil (RPM A-pozada, Soldier T-pozada): qo'llar oldinga bukilib "yelka qisgan"dek, oyoqlar keng kerilib turardi. Endi har klip 30 kadr/s da "bake" qilinadi: yelka/qo'l/bilak/son/boldir/panja manba suyagi yo'nalishiga buriladi (swing), Soldier'ning "askar" turishi esa har oyoq uchun tabiiy og'ishga keltiriladi (panja yerga tekis qoladi). Runtime xarajat yo'q.
O'lchov (oyoqlar orasi / son bo'g'imlari orasi): idle 3.65 → 2.2, yurish 2.94 → 2.7; qo'llar tanaga yaqin osiladi. Skrinshotlar: `game/docs/realizm/poza/` (idle, yurish, yugurish, qiz, "oldin" bilan).

### 1. Yorug'lik: HDRI va IBL (2026-11-29)
Topilgan asosiy sabab: eski kodda `scene.environment` hech qachon yaratilmagan (vaqt farqi hisobida xato), shuning uchun personaj, mashina va shisha IBL'siz — qop-qora edi. Endi Poly Haven'ning 3 ta HDRI'si (CC0: canary_wharf kun, sunset_jhbcentral shom, shanghai_bund tun; 512×256, har biri 0.5 MB, fonda yuklanadi) quyosh balandligiga qarab aralashtiriladi, HDRI quyoshi o'yindagi quyosh azimutiga buriladi, qaynoq nuqta kesiladi va PMREM orqali environment bo'ladi (har 15 o'yin daqiqasida).
Personaj uchun kamera ortidan yumshoq fill va qarama-qarshi tomondan rim nuri (shomda iliq, tunda ko'kish), RPM materiallari envMapIntensity 1.0. Yarim-sfera yorug'ligi IBL bilan 25% ga tushirildi (ikki marta yoritmasin). Past rejimda IBL o'chiq (avvalgidek).

### 3–4. Fotosurat materiallar va bino geometriyasi (2026-11-29)
Kodda chizilgan devor/yer teksturalari o'rniga Poly Haven (CC0) PBR to'plamlari: g'isht, suvoq, beton, beton plitali fasad, asfalt, trotuar plitasi (+ metall, yog'och — 5-qadam uchun). Har birida albedo + normal + ARM (AO/roughness/metall); telefonda 1K (jami 4.4 MB), Yuqori/Ultra'da 2K; fonda yuklanadi. Siqish: WebP (KTX2 uchun toktx/basisu bu kompyuterda yo'q — keyingi ishda `ktx2-encoder` bilan qilinadi).
Fasad shader'i (bitta material, draw call qo'shilmaydi): derazalar parallax bilan 18 sm botiq — yon/yuqori/pastki qiyaliklar ko'rinadi va soyalanadi, rom chetida AO, tagida qiya tokcha va uning soyasi; yonib turgan oynalar ham chuqurlikda. Birinchi qavat vitrinalarida interior mapping: har do'kon ichida xona (javonlar, mahsulotlar, plitkali pol, shift chiroqlari), shomda yonadi, oynada IBL aksi.
Geometriya: tom chetida parapet, fasad tepasida ikki pog'onali karniz, tosh/g'isht uylarda qavat belbog'i, panel uylarda balkonlar (fasad naqshiga mos), podyezd/eshiklar ustida beton soyabon. Hammasi mavjud chelaklarga birlashadi (draw call o'zgarmadi: ~250–290; uchburchak +~100k, telefon sinovi 8-qadamda).

### 5. Haqiqiy modellar (2026-11-29)
Poly Haven (CC0) modellari: skameyka (painted_wooden_bench), chiroq boshi va qo'li (street_lamp_02, ustun ustiga o'rnatiladi), chiqindi qutisi (metal_trash_can), gul qutisi (planter_box_01 — skameykalar yonida va bulvar trotuarida yangi), beton to'siq (concrete_road_barrier_02 — bulvar ajratgichi uchlarida). Har biri meshoptimizer bilan 500–1600 uchburchakkacha soddalashtirildi, teksturalar 512 px WebP, jami ~700 KB, fonda yuklanadi.
Chizish: BatchedMesh — har nusxa alohida frustum culling va masofa bo'yicha yashirish (telefonda yaqinroq), har material uchun bitta draw call (InstancedMesh bilan butun shahar chizilib 2M uchburchak bo'lardi). Ustunlar metall PBR. Svetofor va avtobus bekati uchun Poly Haven'da CC0 model yo'q: ular protsedural qoldi (keyin litsenziyasi aniq CC-BY model topilsa almashtiriladi).

### 6. Postprocessing (2026-11-29)
pmndrs postprocessing + N8AO: tone mapping endi AgX (filmic, ACES'dan tabiiyroq oq balans), yengil rang grading LUT (32³, kodda yaratiladi: yumshoq S-egri, +10% to'yinganlik, salqin soyalar / iliq yorug'lar), yumshoqroq bloom (tunda ham haddan oshmaydi), vignette. Yuqori: + N8AO (yarim o'lchamda) + SMAA. Ultra: + N8AO kichik radius (kontakt soyalar) + yengil DOF (fokus personajda, faqat uzoq fon xiralashadi). Telefon (O'rta): faqat bloom + AgX + LUT + vignette.
O'lchov (RTX 3050 Ti, headless Chrome, 1280×720): Ultra effektsiz 69 FPS, AO bilan 54, AO+DOF 45. Shuning uchun Ultra'da FPS 55 dan past tushsa avval DOF, keyin AO avtomatik o'chiriladi (pixelRatio pasaytirishdan oldin). Telefon o'lchami (390×844, O'rta): 144 FPS (kompyuterda), 166–202 draw call.

### 7. Kamera (2026-11-29)
Piyoda: GTA uslubida o'ng yelka ortidan (masofa 3.9 m, yelka 0.6 m), FOV 52° (tik ekranda 62°, aks holda gorizontal ko'rish juda tor), yurganda qadam ritmida yengil chayqalish (yuqori-past 3 sm, yon 2 sm; xonada yarmi), yugurganda FOV +4°. Mashina: tezlik oshgan sari orqaga uzoqlashadi (40 m/s da +4 m), biroz pastlaydi va FOV 54° → 64° kengayadi; salon kamerasi 70°. Spawn va eshiklar oldidagi jihozlar olib tashlanadi.

### 8. Sinov (2026-11-29)
Bir xil 4 nuqtada oldin/keyin skrinshotlar va FPS jadvali: `game/docs/realizm/README.md` (kompyuter Ultra va telefon O'rta 390×844). Funksiyalar tekshirildi: mashinaga o'tirish va haydash, "Oqshom" kafesiga kirish — ishlaydi, konsolda xato yo'q.
Halol natija: Ultra barcha effektlar bilan RTX 3050 Ti noutbukda 35–58 FPS (60 ga yetmaydi) — shuning uchun FPS 55 dan tushsa DOF, keyin AO avtomatik o'chadi; avto rejim (Yuqori) 59–74 FPS. Telefon O'rta kompyuterda 100–144 FPS; haqiqiy telefonda hali o'lchanmagan. Qolgan ishlar: KTX2 siqish (hozir WebP), svetofor/avtobus bekati modellari, yuz va soch (RPM avatar qismlari yaqindan sun'iy ko'rinadi), draw call byudjeti.

## 5-topshiriq: uy hayoti

### 1. "Birga o'ynash" xatosi (2026-11-29)
Sabab: server `t.me/<bot>/oyin` havolasini yasardi, `oyin` nomli Mini App esa BotFather'da yo'q ("Bot application not found"). Endi bot nomi getMe'dan olinadi, qisqa nom faqat `GAME_APP_SHORT_NAME` env'dan (berilmasa t.me havolasi umuman ishlatilmaydi). Asosiy yo'l: bot IKKALA tomonga web_app tugmali xabar yuboradi (url = GAME_URL + `?room=...`), messenjer esa Telegram ichida o'yinni shu oynaning o'zida ochadi (imzolangan initData hash orqali o'tadi), o'yin xonani start_param, `?room=` yoki hash'dan o'qiydi.
Sinov (`tests/sim/birga_oynash.mjs`, haqiqiy telegram-web-app.js + imzolangan initData): Telegram Desktop (1280×720, `tdesktop`) va Android (390×844) — ikkalasida taklif qiluvchi xonaga "inviter/waiting" bo'lib kiradi, sherik bot tugmasi bilan "invitee/active", bir-birini ko'radi; ready/expand/fullscreen hodisalari Telegram ko'prigiga yetadi. `GAME_APP_SHORT_NAME` berilsa t.me havolasi `web_app_open_tg_link` bilan ochiladi. 35 backend testi o'tadi.

### 2. O'yin uyda boshlanadi (2026-11-29)
Har o'yinchiga birinchi kirishda bepul kvartira beriladi (server: `properties`, 5-qavat 18-xonadon, narxi 0; eski "sotib olish" endi kerak emas). O'yin ko'chada emas, uyda — mehmonxonada boshlanadi; birga o'ynaganda ikkalasi TAKLIF QILGANNING uyida (server mezbonni xona `player_a` bo'yicha tanlaydi), 1.6 m oraliqda bir-biriga qarab paydo bo'ladi (sinov: A local [12.2,-0.9] yaw 1.57, B [13.8,-0.9] yaw −1.57, ikkalasi bitta uy id, sherik ko'rinadi; mehmonga "Alining uyidasiz"). Uy eshigi → podyezd → lift → ko'cha va qaytish avvalgidek ishlaydi.
Kvartira qaytadan qurildi (`game/src/home/`): mehmonxona 9×7 m, oshxona, yotoqxona, hammom, dahliz, g'arbga qaragan balkon; Poly Haven (CC0) 19 ta mebel modeli (2.9 MB) va 8 ta PBR tekstura faqat uyga kirganda yuklanadi. Kompyuterda (1280×720, Yuqori) uyda 174 draw call, 85k uchburchak, ~90 FPS.

### 3. Uy hayoti (2026-11-29)
Hammasi haqiqiy tugma bilan ishlaydi va sinaldi (`game/docs/uy/3-uy-hayoti/`): divanga o'tirish va yonboshlab yotish (biri yotsa ikkinchisi chetida o'tiradi), TV — 5 kanal (yangiliklar, tabiat, multfilm, "Toshkent tunlari" kinosi, musiqa; ekranda harakatlanuvchi tasvir va o'z ovozi, TV nuri xonaga tushadi), xona-xona chiroq va torsher, parda (ochilib-yopiladi, yopilsa quyosh nuri so'nadi), musiqa markazi (3 kuy — kodda sintez qilingan), shkaf (eshiklari ochiladi, ichida kiyimlar; ust kiyim, shim/yubka, oyoq kiyim, kurtka/palto, aksessuar va ranglar; faqat shkafdagi kiyim bepul, server tekshiradi va sherikka darhol yuboradi), ko'zgu (yuzni old tomondan ko'rsatuvchi kamera, soch turmagi/rangi), karavotda uxlash (vaqt 07:00 ga o'tadi, energiya 100%), muzlatgich (eshigi ochiladi) → plitada mini-o'yin (osh, lag'mon, quymoq) → stolga 2 porsiya → stulda ovqatlanish (to'qlik 97%), choy damlash (bug', 2 piyola) va ichish, dush (suv zarrachalari, kayfiyat +15), balkon (shahar manzarasi, quyosh botishi kamerasi).
Yangi ko'rsatkich — kayfiyat (💗, serverda, sekin kamayadi). Ichkarida ko'cha shovqini pasayadi (past chastota filtri, balkonda kuchliroq), uy ovozlari xona aks-sadosidan o'tadi. Ko'zgu kamerasi uchun tuzatildi: Idle animatsiyada bosh yonga burilgani o'lchanib, yuz ko'zguga qaratiladi.

### 4. Juftlik uchun uy harakatlari (2026-11-29)
Hammasi ❤ menyusidan, sherikda "Qabul / Rad" chiqadi (2 brauzerda sinaldi, `game/docs/uy/4-juftlik/`): divanda bag'riga bosib o'tirish (ikkalasi bir-biriga yaqinlashadi — 0.54 m, tana sherik tomonga og'adi, qo'l yelkasida), birga kino (ikkala ekranda: chiroq 12% gacha pasayadi, TV "Toshkent tunlari", parda yopiladi; 30 s dan keyin kayfiyat), birga ovqat pishirish (sherik plita yonida yordam beradi, sifat +15%), birga uxlash (ikkalasida vaqt 07:00), quchoqlash / yonoqdan o'pish / qo'l ushlash / raqs (avvalgidek, uyda ham).
Sovg'a: gul yoki shokolad Navro'z savdo markazidagi "Gul va shokolad" do'konidan olinadi, uyda sherikka beriladi — jurnal stoliga qo'yiladi va serverda saqlanadi (guldon + atirgullar, shokolad qutisi), ikkalasining kayfiyati oshadi. Birga selfi: kamera ikkalasini old tomondan oladi, rasm (JPEG 360×270) serverga saqlanadi va TV tumbasidagi ramkada ko'rinadi (sherikda ham).

### 5. Uyni bezash (2026-11-29)
"🛋 Uyni bezash" (mehmonxonada yoki 📱 → Mening uyim): xona ustidan kamera, mebelni bosib tanlash (sariq ramka) va sichqoncha/barmoq bilan sudrab ko'chirish (devorga kirmaydi, rasm eng yaqin devorga yopishadi), ↻ 45° burish, ➕ katalogdan sotib olish (divan, kreslo, stol, gilam, gul, rasm, torsher, TV, TV tumbasi, musiqa markazi — narx serverda), 🗑 sotish (narxning 50%; bepul boshlang'ich mebel uchun 0 — pul "ishlab" bo'lmaydi), ✔ saqlash `properties.furniture_json` ga. Uy egasi, sherik-egasi va uydagi sherik o'zgartira oladi; o'zgarish sherikka darhol boradi.
Uy darajasi (1–5) mebel qulayligidan hisoblanadi; yangi mebel darhol kayfiyatga bonus, uy harakatlari (dush, choy, kino...) kayfiyatni +daraja ko'proq oshiradi. Sinov: kreslo sudrab ko'chirildi va 2 marta burildi → saqlandi → sahifa qayta yuklangach o'sha joyda; gul 180 000 ga olindi (daraja 4, qulaylik 52), sotilganda 90 000 qaytdi.

### 6. Interyer sifati (2026-11-29)
Poly Haven (CC0) mebel modellari va PBR teksturalar (parket, kafel, marmar, suvoq, baxmal, zig'ir, jun gilam, oshxona yog'ochi), iliq ichki yorug'lik, mebel ostida kontakt soyalari (Yuqori/Ultra'da + N8AO), derazadan shahar (osmon kun vaqti bilan, tunda derazalar yonadi). Ultra'da quyosh nuri derazadan soya bilan tushadi (soya xaritasi 1.5 s da bir yangilanadi, tunda o'chiq).
Kamera: yelka siljishi ham devorga kirmaydi, xonada minimal masofa 0.18 m, boshdan kameragacha ikkinchi nur tekshiruvi. O'lchov: hammom, dahliz va yotoqxona burchagida 16 yo'nalishda — kamera bilan personaj orasida devor 0/48 (tuzatishdan oldin 3/48). Ovoz: ichkarida ko'cha shovqini past chastota filtridan o'tadi, uy ovozlari xona aks-sadosi bilan.
Unumdorlik (halol, RTX 3050 Ti noutbuk, headless Chrome): avval 9 ta nuqtali nur har pikselda hisoblanardi — 720p Yuqori 30 FPS. Endi "nur puli": o'yinchiga eng ta'sirli 4 ta (Ultra'da 5) chiroq haqiqiy nurga beriladi, quyosh soyasi faqat Ultra'da → 720p Yuqori 54 FPS, O'rta 99 FPS; telefon o'lchami (390×844, O'rta) 144 FPS, 220 draw call. 1920×1080 Yuqori — 28 FPS (60 ga yetmaydi; avtomatik sifat pixelRatio'ni pasaytiradi). Uyda draw call ~300–350 (byudjetdan ko'p: har mebel modeli alohida) — keyingi ishda mebelni birlashtirish kerak.

### 7. Yakuniy sinov (2026-11-30)
Ikki test akkaunt bilan boshidan oxirigacha (`tests/sim/uy_yakuniy.mjs`, natijalar va skrinshotlar: `game/docs/uy/7-yakuniy-sinov/`, jadval `game/docs/uy/README.md`): taklif — Ali (Telegram Desktop) messenjer orqali zaxira yo'l bilan, Malika (Android) t.me Mini App usulida (`start_param`, URL'da `?room=` yo'q) → ikkalasi Alining uyida → Malika shkafda kurtka rangini almashtirdi, Ali darhol ko'rdi → Malika divanda yotdi, birga kino → birga lag'mon pishirib ovqatlanishdi → balkonda quyosh botishi → Ali ko'chaga chiqib qaytdi (lift, podyezd, kvartiraga yurib kirdi) → birga uxlash, ikkalasida 07:00. Konsolda xato yo'q. Shu sinovda topilib tuzatildi: qiz modelida kurtka ko'rinmasdi (material alohida emas — gavdaga kurtka qobig'i qo'shildi), kamera boshqa xonaga qaraganda o'sha xona qorong'i edi (nur puli endi kameraga ham qaraydi).
`O'YIN_QOLLANMA.md` yaratildi (kirish, birga o'ynash, uy, bezash, juftlik harakatlari, boshqaruv). 42 backend testi o'tadi.
Halol cheklovlar: 1920×1080 Yuqori rejimda uyda ~28 FPS (720p — 54, telefon O'rta — 144, kompyuterda o'lchangan; haqiqiy telefonda hali o'lchanmagan); uyda draw call 300–350 (byudjetdan ko'p); Telegram Desktop/mobil ilovasining o'zida emas, simulyatsiyada sinaldi; ovqatlanish/choy uchun alohida animatsiya yo'q (o'tirgan holda).

## 6-topshiriq: 3D mukammal (branch `3d-mukammal`, main ga push/deploy YO'Q)

### A bosqich: personajlar — TUGADI (2026-12-24), foydalanuvchi "davom et" deyishini kutmoqda
- [x] Yigit va qiz: Blender 4.5 + MPFB2 (`game/scripts/blender/qur.sh m|f|mf`, keyin `npm run odam`). Tana 21.7k / 24.4k uchburchak, LOD (piyoda) bitta mesh.
- [x] Soch: yigit 7, qiz 8 tur; soqol 5; ko'zoynak 3; do'ppi, durra. Yigit: 4 ustki, 2 shim, kurtka, palto. Qiz: 3 ustki, 2 shim, 2 yubka, 2 ko'ylak, kurtka, palto.
- [x] Eski `avatar_json` moslash jadvali (`src/player/avatar/options.js`), serverda yangi maydonlar va narxlar.
- [x] Tiriklik (`src/player/alive.js`): ko'z yumish 2–6 s, nafas, sherikka qarash, tabassum. Klip tayyorlash (`src/player/motion.js`): o'zimiz yozgan "turish", qadam tezligi o'lchanadi.
- [x] Quchish, yonoqdan o'pish, qo'l ushlash, divanda bag'riga bosish — qo'l IK. Ovqat, choy, qo'l silkitish, telefon (👋 tugmasi); sherikka `s.e` maydoni bilan boradi.
- [x] Eski Ready Player Me va Michelle modellari olib tashlandi; `ASSETS_LICENSES.md` to'liq (CC0 / CC-BY).
- O'lchov (noutbuk, 1280×720, "O'rta"): bulvar 90–99 FPS, 174–201 chizish, 400–475k uchburchak; uy 144 FPS, 70 chizish, 76k. Yurishda panja sirpanishi ~0.1 m/s (oldin 0.8). Yugurishda alohida raqam olinmagan. Qo'l ushlab yurganda bilaklar orasi ko'pi bilan 0.10–0.12 m.
- Testlar: backend 42/42 (`python tests/test_game_backend.py`, `test_game_home.py`; EconomyTests ilgari fayl to'g'ridan-to'g'ri ishga tushganda bajarilmas edi — tuzatildi). `tests/sim/juft.mjs` (ko'cha, `uy`, `yuz`) — bitta sahifa + WebSocket bot. Build o'tdi.
- Kadrlar: `game/docs/3d/A/`, kombinatsiyalar `game/docs/3d/A/kombinatsiyalar/` (344 ta).
- **Ochiq qolgan:** telefonda sinalmagan. "O'rta" ko'chada 150 chizish / 300k uchburchak chegarasidan oshadi (shahar hisobiga). Dastlabki yuklama ~18 MB asset + JS (chegara 15 MB; personajlar 3 MB, eng kattasi PBR teksturalar 7.9 MB). Polo etagida mayda teshiklar. Ikki sahifali `birga_oynash.mjs` va `uy_yakuniy.mjs` hamda 10 ta nazorat kadri qayta ishga tushirilmadi (bitta sahifa qoidasi).
- **Keyingi qadam:** foydalanuvchi tasdig'i, keyin B bosqich.

### A2: Rocketbox namunasi (2026-12-24) — TAYYOR, foydalanuvchi "ma'qul" deyishini kutmoqda
- [x] Yigit Male_Adult_08, qiz Female_Adult_05: faqat `?namuna` bilan ochiladi, oddiy o'yinda hali A bosqich modellari. Yorug'lik o'zgarishi va yostiq (quchoqda olib qo'yiladi) oddiy o'yinga ham ta'sir qiladi.
- [x] 6 kadr ("Yuqori", 1920×1080): `game/docs/3d/A2/`; `hammasi.jpg` — jamlangan, `solishtirish-asl.jpg` — asl Rocketbox rasmi bilan yonma-yon. Skript: `tests/sim/namuna.mjs`.
- O'lchov (noutbuk): ko'cha "Yuqori" 1080p 31–34 FPS, "O'rta" 720p 82–92 FPS, eski modellar bilan farq yo'q. Uyda "Yuqori" 1080p 25–29 FPS.
- Build o'tdi, backend 42/42. Oddiy rejim (bayroqsiz) quchish va qo'l ushlash qayta tekshirildi.
- **Ochiq:** telefonda sinalmagan; tabassum sust; fon daraxtlari, avtobus va mashinalar eski (B bosqich).
- **Keyingi qadam:** "ma'qul"dan keyin qolgan modellar, garderob va piyodalar (REALISTIK_ODAMLAR_PROMPT.md).

### A3: yigit portretdan (2026-12-24) — TAYYOR, foydalanuvchi "ma'qul" deyishini kutmoqda
- [x] Asos Rocketbox Male_Adult_02 (`?namuna`). Bosh portretning old va yon ko'rinishiga moslandi (ko'pi bilan 37 mm); suyak va UV o'zgarmagan. Blendshape'lar ishlaydi, lekin tinch holat o'zgardi: lablar yumildi, qovoq biroz tushirildi.
- [x] Yuz 2K: old va yon proyeksiya, yorug'lik tekislangan, ko'rinmagan joyi Rocketbox terisi. Soch 2780 karta, mo'ylov kartalari + alohida tekstura (`rig.setMoylov(false)` o'chiradi; garderobga hali ulanmagan).
- [x] Trikotaj sviter, qora jinsi, qora botinka; bel va pocha ham biroz ingichkalashtirildi.
- [x] 4 marta tuzatildi: `game/docs/3d/A3/yigit-yuz-1..4.jpg`; `yigit-ifoda`, `yigit-boy`, `yigit-moylovsiz`, `yigit-oyinda`.
- Qayta yig'ish: `XOM=1 sh scripts/blender/rocketbox.sh m Male_Adult_02`, keyin `sh scripts/blender/yigit/hammasi.sh` (`S=1024` — tez sinov). Kadr: vite + `node tests/sim/portret.mjs <papka>` (`studiya.html`, faqat dev).
- Backend 42/42 (Windows'da chiqish faylga yozilsa `PYTHONUTF8=1` kerak), build o'tdi, o'yin sahnasida konsol xatosi yo'q. Ko'cha "Yuqori" 1080p: 24–29 FPS (A2 da 31–34 edi). Model 39.6k uchburchak.
- **Ochiq:** soch namunadagidek jingalak va mayda tolali emas; tabassum sust; jag' ostida xira chiziq; botinka namunadagidek baland emas; telefonda sinalmagan.
- **Keyingi qadam:** "ma'qul"dan keyin qiz shu usulda, so'ng A3_PROMPT.md 5-bo'limdagi ko'cha va juftlik.

## 7-topshiriq: A5 yakuniy (`Desktop\A5\A5_PROMPT.md`), branch `3d-mukammal`

Qoida: tasdiq kutilmaydi; har qadam commit, har bo'lim push; oxirida PR (merge va deploy yo'q). Tartib: 1 → 4 → 2 → 3 → 5 → 6. "davom et" — keyingi belgilanmagan band.

**0. Boshlash**
- [x] 52 rasm ko'rildi, `game/docs/3d/namuna/ROYXAT.md`

**1. Juftlik**
- [x] 1.1 Yigit yuzi 01–04, 29, 30 dan; mo'ylov qatlami; jag' chizig'i
- [x] 1.2 Yigit sochi (38 atlas; shakl 02, 04, 36)
- [x] 1.3 Qiz yuzi 32–34, 07–08; sochi (39 atlas, tugun, chakka tolalari)
- [x] 1.4 Qiz tanasi: sviter, plisse yubka (tebranadi), krossovka
- [x] 1.5 Ifodalar: ko'z pirpiratish, yumish, yopiq labli tabassum
- [x] 1.6 Quchoqlash (28), qo'l ushlash, o'pish, divan, uxlash
- [x] 1.8 Tuzatish (2026-12-25): yigit sochi (parikka o'xshamaydi, 01–04), quchoqlash yaqinroq (28), uxlash oyoq kiyimsiz, yopinchiq ostida, yuzma-yuz (`tests/sim/juft.mjs <papka> uy uxlash`, ikki tomondan)
- [x] 1.7 Shkafda 6 obraz; yangi juftlik oddiy o'yinda (bayroqsiz)

**4. Brauzerda birga o'ynash**
- [x] 4.1 Server: xona, parol hash, seans, chegara, "Bu men emas", testlar
- [x] 4.2 Bot va messenjer: havola, parol, nusxalash
- [x] 4.3 O'yin: kirish sahifasi, kutish, qayta ulanish
- [x] 4.4 Ikki brauzerda oxirigacha sinov

Izoh (1 va 4): Haqiqiy Telegram bot bilan sinalmagan: bot xabari lokal dev serverda, SQL esa xotiradagi PostgreSQL (PGlite) da tekshirildi.

**2. Ko'cha**
- [x] 2.1 Choksiz teksturalar (yo'lak, g'isht, asfalt) + normal/roughness
- [x] 2.2 Chinor: barg atlasi, po'stloq, uzoqdagi daraxt
- [x] 2.3 Taksi, sedan, avtobus (Blender)
- [x] 2.3b Yangi 3 mashina (53–61): ko'k sport sedan, qora hashamatli sedan, oq elektr fastbek — alohida 3D model, ko'cha harakatiga (Spark, Damas va yuk mashinasiga namuna yo'q: harakatdan olindi; Damas va yuk mashinasi eski quti ko'rinishida, Damas oynasi kuzov rangida ko'rinadi)
- [x] 2.4 Skameyka, fonar, tuvak, buta
- [x] 2.5 Kafe va turar-joy fasadi, vitrinalar
- [x] 2.6 Teleminora, moviy gumbaz
- [x] 2.7 Yorug'lik: kun, shom, tun (ho'l yo'lak)

**3. Uy**
- [x] 3.1 Mehmonxona  - [x] 3.2 Yotoqxona  - [x] 3.3 Oshxona  - [x] 3.4 Balkon
- [x] 3.5 Eski funksiyalar: `tests/sim/uy_yakuniy.mjs` (shkaf, kino, ovqat, balkon, uxlash) va `QISM=buyum` (bezash, xarid, sovg'a, selfi) — ikki brauzer, 0 xato. Yo'lda tuzatildi: yotganda yostiq tanaga kirardi, divanda yuz orqaga qarardi, devor bezagi xona o'rtasida osilib qolardi, selfi ramkasi qora edi

**5. 4K va tezlik**
- [x] 5.1 O'lchov va tezlashtirish  - [x] 5.2 4K rejim, 4K foto  - [x] 5.3 Telefon rejimi  - [x] 5.4 Yuklanish

O'lchov (1080p, yurib, `tests/sim/fps.mjs`). Muhim topilma: brauzer sukut bo'yicha RTX 3050 Ti emas, o'rnatilgan AMD grafikani ishlatadi (Windows → Grafika sozlamalari → Chrome → "Yuqori unumdorlik" bilan RTX ga o'tadi).

| Rejim | AMD (o'rnatilgan) | RTX 3050 Ti |
|---|---|---|
| Ko'cha, kunduz, avtomatik | oldin 24–29 → 45–60 (o'lcham 0.85 → 0.75 ga tushadi) | Ultra 88–101 |
| Ko'cha, tun, avtomatik | 47–50 (o'lcham 0.85) | Ultra ~64 (kadr olish paytida) |
| Uy | 77–84 | o'lchanmagan |
| 4K (3840×2160) ko'cha | tavsiya etilmaydi | 48–50 |
| Telefon ko'rinishi, kompyuterda (412×915): O'rta / Past | 101–110 / 144 | — |

AMD da to'liq 1080p o'lchamda (moslashuvsiz) 60 ga yetmaydi. Telefon rejimi **haqiqiy telefonda sinalmagan**.

Yuklanish (sekin tarmoq, `tests/sim/yuklanish.mjs`): 8 Mbit/s da 41 s → 19 s (33 MB → 12.5 MB), telefon ko'rinishi 4 Mbit/s da 31 s. Oq ekran yo'q, chiziq birinchi yarim soniyada; avval uy ochiladi, shahar fonda keladi va oldindan tayyorlanadi. Shahar yuklanmasdan eshikdan chiqilsa "Shahar yuklanmoqda" yozuvi chiqadi (`tests/sim/chiqish.mjs`). Uydan birinchi chiqishda ~1.3 s tutilish qoladi (oldin 8 s).

**6. Tugatish**
- [x] 6.1 Maxfiylik tekshiruvi, testlar, build (oxirgi tuzatishlardan keyin qayta)  - [x] 6.2 PR: https://github.com/bilolmujah-hue/sevgi/pull/1 (merge qilinmagan)

Tuzatildi (2026-12-25): ikki sahifali uy sinovida sahifalar yiqilib, noutbuk qotgan edi. Eng ehtimolli sabab — xotira: Yuqori rejimda bitta sahifa ~2.7 GB olardi, buning ~0.9 GB'i yangi koddan (uyda turganda butun shahar teksturasi videoxotiraga chiqarilardi, o'rnatilgan grafikada bu oddiy RAM). Endi o'rnatilgan grafikada u eshikdan chiqayotganda chiqariladi. Past rejim, 1280×720, 2 daqiqa: 1 sahifa ~1.5 GB, 2 sahifa ~2.9 GB, o'sish yo'q (`tests/sim/xotira.mjs`); yiqilgan sinov Past rejimda o'tdi. Ikki sahifa Yuqori rejimda qayta sinalmagan; Windows jurnaliga ruxsat yo'q edi.

## A6 · lokal codex-sinov · 2026-12-25

Asos 3d-mukammal / 1febbe2. A5 ishlarini saqlaymiz. Push, PR va deploy yo'q.
Sinov chegaralari 1280×720 Past, brauzer 2 daqiqagacha, kamida 3 GB bo'sh RAM, bir vaqtda bitta og'ir jarayon.

- [x] 1. Hammom, hojatxona, ilgich, xona yo'llari va bezash tekshiruvi
- [x] 2. Kalit, yopiladigan eshiklar, sherik va xavfsiz o'tish
- [x] 4. Lift chaqirish, kabina, panel, 12 qavat, server va sensor
- [x] 3. Podyezd, yo'lak, zinapoya, qavatlarni saralash
- [x] 5. Muzlatkich va uy mahsulotlari, taomlar
- [x] 6. Supermarket, kassa, mebel saloni va ombor (mantiq; javonlar ko'rinishi pastda)
- [ ] 7. Qo'l harakati, bekor qilish va yaqin buyum (ishlaydi, lekin hamma poza va sherikdagi qo'l tekshirilmagan)
- [x] 10. Shaxsiy radio, sinxron vaqt va himoyalangan fayllar
- [x] 8. Balkon manzarasi
- [x] 9. Fasad variantlari va svetofor
- [x] 11. Soch, devor, parda, bezash interfeysi
- [x] 12. Backend va ikki o'yinchili yakuniy sinov, kadrlar, hisobot

Auditda dahlizdagi javon, unitaz va 0.8 m teshik tasdiqlandi. Eshikning ochiqligi kvartiraga kirish huquqiga doimiy bog'langan. Lift qavat almashtirganda teleport ishlatadi. A5 da 4K va yangi juftlik allaqachon bor.

### 1 · Hammom va yurish yo'llari
Dahliz va hammom qayta jihozlandi. Teshiklar 1.04 m, yo'laklar mebel izi bo'yicha klient va serverda tekshiriladi. Xatoda muharrir yopilmaydi. Devor albedosidagi dog'lar olib tashlandi, parda tokchadan oldinga surildi.
`tests/sim/a6.mjs` Past 1280×720, AMD Radeon, 11 buyum bilan 6 xona va dushga Rapier orqali yetdi, konsol xatosi 0. Oflayn Past yig'masi, Vite 8.4.5, Three 0.188.0. Kadrlar game/docs/a6. Ko'zgu yuzasi statik, yaqin kamera tor joyda personajga juda yaqin keladi. Eshik va qayta sinov navbatda.

### 2 · Eshiklar
18-xonadon odatda qulflangan. Tutqich, kalit, qo'l IK va avtomatik yopilish bor. Hammom, yotoqxona va balkon tabaqalari suriladi. Holat uy kanali orqali yuboriladi. Past 720p lokal qayta sinovda uchala ichki eshikdan o'tildi, kvartiradan chiqib qayta kirildi, konsol xatosi 0. 06-landing kadrida oflayn paytda noto'g'ri savdo taklifi topildi, olib tashlandi. Ikki sahifada, sherik bilan qisilib qolmaslik va kalit ovozi sinalmagan. Sound WAV va davom faylini lokal saqlash imkoni bo'lmadi.

### 4 · Lift mantiqi
Uyda 12 ta, Navro'z va ofisda 2 tadan bekat. Ikki tabaqa, tablo, tutqich, tugmalar va uzluksiz ko'tarilish. WS orqali xonaga tegishli buyruqlar va qayta ulanish holati, mustaqil o'yinda lokal vaqt. `tests/test_lift.py` 3/3. AMD Past 720p uyda 5 → 1 → 5, klaviatura va sichqoncha, kirish-chiqish piyoda. Safar orasida Y 7.85 va 4.18 m, konsol xatosi yo'q. Kabina ko'zgusi statik. Savdo markazi, ofis va ikki sahifa hali sinalmagan.

### 3 · Zina va yo'lak
1–12 qavat ikki marsh, maydoncha, panjara, deraza, raqamli yopiq eshiklar va gilamchalar bilan bog'landi. Birinchi qavatga domofon, pochta qutilari, e'lonlar taxtasi va gullar qo'shildi. Faqat yaqin uchta qavat chiziladi. Birinchi yurishda 11 → 12 orasida bosh to'sildi. Yuqoridagi plita olib tashlanib to'siq panjara qo'yildi. `STAIRS_ONLY=1` da 1 → 12 → 1 to'liq piyoda yo'l, har maydonchada X/Y/Z tekshiruvi o'tdi.

### 5 · Muzlatkich
Eski korpus ichini berkitgan, eshik esa korpus ichiga burilgan. Korpus ichi ochildi, yorug'lik kamaydi, 10 tur mahsulotning ko'rinishi uy zaxirasiga bog'landi. Oflayn ko'rish sinovdan o'tdi. Pishirish yakunida retsept bo'yicha miqdor kamayadi. PostgreSQL ustuni yangi, mavjud mebel JSON'i o'zgartirilmaydi. Sof mantiq testlari 4/4, real PostgreSQL va FastAPI bilan hali sinalmadi.

### A6 · 6 — do‘konlar
Uyga yaqin supermarket, yashil xarita belgisi, 10 xil mahsulot, olib qaytarish, kassa va paket. Navro‘z 2-qavatida 17 ko‘rgazma buyumi. Uyda katalog o‘rnida Omborim. Eski mebellarning id va joyi saqlandi. Yangi xaridda stored belgisi joy saqlanganda olinadi.
Past 1280×720 (AMD) Chrome sinovida Olma × 1, jami 3 000 so‘m, kassa, mebel saloni ko‘rildi (14–16). Oflayn rejimda to‘lash o‘chirilgan. Server bilan ombor, paket va sherik sinovi hali bajarilmagan.

### A6 · 7 — qo‘l harakati
Yaqin nishonlarni masofa va qarash burchagi bo‘yicha saralash, kichik yozuv, avtomatik qadam, burilish, IK, ikkala qo‘l bilan parda, harakatni bekor qilish va sherikka nishon yuborish qo‘shildi. Oshxona va hammom jo‘mraklari ishlaydi. Kadrlar 12–13 qayta olindi, Chrome Past testida muzlatkich ochildi va yopildi. Hamma pozalar, sherikda qo‘l va pultning alohida modeli tekshirilmagan. Bir nechta harakatli joylarda (o‘rindiq, eshik) menyu tanlovlari saqlangan.

### A6 · 10 — radio
A5 dagi 3 ta .mp3 kengaytmali fayl aslida 2 ta MPEG-4 audio va bitta WebM/Opus. Bu uch nusxa loyiha tashqarisidagi private-radio/radio.sqlite3 ga, lokal egasi 42 uchun olindi. Asl fayllar o‘zgarmadi. Umumiy upload MP3/M4A/OGG bilan cheklangan. 15 MB va 20 fayl, server vaqti, pauza, keyingi, ovoz va xona tekshiruvi qo‘shildi. Ishga tushirish uchun SEVGI_RADIO_DIR alohida yoziladigan doimiy diskka qarashi kerak. Audio va baza Gitga kirmaydi.
4 mustaqil test o‘tdi (asl fayllar baytma-bayt, begona kutubxona, limit, noto‘g‘ri format, vaqt). HTTP token va ikki brauzerda 0.3 s talabi hali o‘lchanmagan.

### A6 · 8 — balkon
Kunduz, shom, tun 17–19 kadrlarida. Yaqinda maydoncha, chinor, skameyka, gullar, fonarlar, transport va piyoda nusxalari. Uzoqda bino derazalari, tog‘, A5 dagi minora va gumbaz. Barg va tun rangi kadrga qarab ikkinchi marta tuzatildi. Past 720p sinovida uyda 116 draw call. Transport va yo‘lovchilar uzoq fon uchun soddalashtirilgan. 1080p Yuqori sinovdan o‘tmadi.

### A6 · ikki sahifali sinov (Claude, 2026-12-25)
Codex ishi `3d-mukammal` ga fast-forward qo'shildi. `tests/sim/a6_birga.mjs` haqiqiy lokal server, ikki akkaunt, Past 1280×720, qismlari `QISM=eshik|lift|market|mebel|radio`. Beshalasi o'tdi, konsol xatosi 0. Baza xotirada (`fake_db`), haqiqiy PostgreSQL bilan sinalmagan.
- Eshik: yopiq eshikdan o'tib bo'lmaydi, sherik ochilganini ko'radi, ostonada odam tursa yopilmaydi, keyin o'zi qulflanadi, kalit bilan qaytiladi.
- Lift: ikki kishi birga 5 → 1, balandlik farqi 4 sm, 6.1 s. Savdo markazi va ofis liftlari ham yetdi.
- Supermarket: narx to'g'ri, "To'lash" ikki marta bosilsa bitta so'rov, bir chek ikki marta kelsa pul bir marta yechiladi. Paket muzlatkichga tushdi, sherikda ham ko'rindi, birga osh pishirilganda 5 mahsulot bittadan kamaydi.
- Mebel: So'zana → Omborim → devor → sherikda ham bor. Begona odamga 403.
- Radio: ikki sahifa farqi 0.005–0.10 s, qayta kirganda 0.005 s. Begona 403, tokensiz 401.

Topilgan va tuzatilgan xatolar:
- 18-eshik hammomda taklif qilinardi: tanlash faqat masofaga qarardi. Endi xona va qarash yo'nalishi hisobga olinadi. `tests/sim/taklif.mjs` kvartirani 17 228 holatda tekshiradi: oldin 7 xil devor ortidagi taklif, endi 0.
- Sherik kirguncha uy egasiga radio yopiq edi (403).
- Qayta kirganda radio 0.225 s farq qilardi: server soati endi eng tez javobdan olinadi.

### A6 · ko'rinish va yakuniy sinov (Claude, 2026-12-25)
- Balkon: hovli, maydoncha, daraxt va shom osmoni qayta qurildi. 1080p Yuqori, balkonda: 13:00 da 63, 18:36 da 62, 22:00 da 64 FPS (talab 45).
- Ko'cha: uch xil turar joy fasadi (och suvoq, g'isht, oq zamonaviy), har xil rangdagi tungi derazalar, podyezd peshtoqi. Svetofor yangi ustun va qutida, faqat uzoqroqdan ko'rildi.
- Supermarket javonlari to'la. Yo'lak va liftda yangi materiallar, liftda haqiqiy ko'zgu.
- Soch: qora nuqtalar sababi bir pikseldan ingichka tolalar va Past rejimda silliqlash yo'qligi edi. Endi kompyuterda Past rejimda MSAA yoqiq, telefonda avvalgidek o'chiq.
- Parda: ikki tabaqa 7 sm ustma-ust, tokcha va tirqish ko'rinmaydi. "Pardani yopish" tugmasi haqiqiy o'yinchi yo'li bilan tekshirildi. Bezash oynasida belgilar bir uslubda.
- O'rta va Yuqori 720p da ko'rildi (hovli, ko'cha, supermarket; Yuqorida yo'lak va lift ham). Supermarket oqarib ketgani uchun u yerda yorug'lik kamaytirildi.

Yakuniy sinov, Past 1280×720: `a6_birga.mjs` eshik, lift, market, mebel, radio, quchoq o'tdi, konsol xatosi 0. `taklif.mjs` 0 ta devor ortidagi taklif. Zina 1 → 12 → 1 o'tdi. Backend 73 test, 1 tasi o'tkazib yuborilgan. `npm run build` xatosiz.
Kadrlar: `game/docs/a6/korinish`, `game/docs/a6/coop`. O'rta/Yuqori uchun lokal yig'ma: `node game/scripts/build-dev.mjs`.

Sinalmagan: haqiqiy telefon, haqiqiy PostgreSQL, Railway'dagi radio, O'rta/Yuqorida ikki sahifa, quchoqlashdagi soch O'rta/Yuqorida, 4K va Ultra.

### A7 · sifat (Claude, 2026-12-25)
Yangi funksiya yo'q, bor narsaning sifati oshirildi. Oldin/keyin juft kadrlar: `game/docs/a7` (chapda oldin, o'ngda keyin).
- Yorug'lik: xona uchun 3D yorug'lik hajmi, narsa ostida soya, kunduz/shom/tun kayfiyati.
- Juftlik: qo'l va barmoqlar, kiyim burmalari, ko'z nuqtasi, burilishda gavda engashishi.
- Shahar, daraxt, hovli mashinalari va piyodalar, materiallar (`core/sirt.js`), mayda narsalar (`home/mayda.js`, `interiors/marketMayda.js`).
- Ovoz (`audio/tovush.js`, sintez): qadam 5 sirtda, eshik, lift, muzlatgich, har xonaning aks-sadosi. `tests/sim/a7_ovoz.mjs` balandlikni o'lchaydi, quloq bilan eshitilmagan.
- Kamera: uyda bir kadrdagi sakrash 66–78 m/s dan 15–25 m/s ga tushdi, devorga yopishgan kadr 38 dan 0 ga (`tests/sim/a7_kamera.mjs`).
- Uyda birinchi burilishdagi 1.4 s gacha qotish: lift chirog'i ko'rinib yo'qolganda hamma shader qayta tuzilardi. Endi chiroqlar soni o'zgarmaydi, xona shaderlari oldindan tayyorlanadi.
- Ko'cha 1080p (`tests/sim/a7_fps.mjs`): Yuqori RTX 3050 Ti 81–112; Yuqori AMD ichki grafika 49–66, lekin avtomatik moslashuv bilan (kadr o'lchami 0.65–0.75); Past AMD 56–69.

Qolgan: qizning labi va burni ostidagi ingichka oq chiziq; yurishdagi engashish videoda ko'rilmagan; "bordyur" sinovida bir marta o'yinchi sakragan, 9 urinishda takrorlanmadi, sababi aniqlanmagan (surilish cheklandi). Telefon, ikki kishi, 4K va Ultra sinalmagan.

### A8 · Railway radiosi (Claude, 2026-12-25)
`SEVGI_RADIO_DIR` berilmasa qo'shiq va holat PostgreSQL'da: yangi `home_radio_songs`, `home_radio_state` jadvallari (`IF NOT EXISTS`, eski jadvallarga tegilmaydi). Fayl faqat `/api/game/home/radio/file` orqali. Uyga 20 qo'shiq va jami 100 MB, ikkala usulda. Lokal papka avvalgidek.
Test: `tests/test_radio_postgres.py` haqiqiy PostgreSQL'da (`SEVGI_TEST_PG` berilsa; lokal bazada o'tdi). Railway'ning o'zida sinalmagan. Chegara har uyga alohida: umumiy baza hajmi cheklanmagan.
