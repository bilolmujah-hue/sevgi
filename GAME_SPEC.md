# SEVGI SHAHRI: to'liq texnik topshiriq (Claude Code uchun)

> Bu fayl `sevgi` repozitoriyasining ildizida turadi. Claude Code: ishni boshlashdan oldin shu faylni to'liq o'qi, keyin 0-bosqichdan boshla. Har bir bosqich oxirida menga nima qilinganini, qanday sinaganingni va keyingi bosqichni qisqa yozib ber.

---

## 1. Loyiha nima

**Sevgi Shahri**: Toshkentda bo'ladigan, GTA uslubidagi, **ikki kishilik** 3D hayot o'yini. U mavjud `sevgi` Telegram botining yashirin chatiga ulanadi.

- Foydalanuvchi chatda boshqa foydalanuvchi profilini ochadi va **"O'yinga taklif qilish"** tugmasini bosadi. Ikkinchi odam qabul qilsa, ikkalasi bitta o'yin dunyosiga kiradi va bir-birini real vaqtda ko'radi.
- O'yin **Telegram Mini App** ichida ishlaydi va **to'liq ekranga** ochiladi (`Telegram.WebApp.expand()` va `requestFullscreen()`).
- Asosiy g'oya: **juftlik birga yashaydi**: yuradi, mashina haydaydi, pul ishlaydi, uy oladi, kechasi klubga boradi, qirg'oqda quyosh botishini tomosha qiladi.

### Mo'ljal (halol)
GTA 6 darajasidagi grafika (haqiqiy odam yuzlari, millionlab poligon, ray-tracing) brauzer va telefonda **imkonsiz**. Bizning mo'ljal: **telefon brauzerida ishlaydigan eng chiroyli stilizatsiyalangan-realistik 3D o'yin**. GTA 6 suratlaridan **ruhi, kompozitsiyasi, yorug'ligi va mazmuni** olinadi: neon, shom ranglari, tirik ko'chalar, mashinalar, klub. Har bir texnik qarorda **tezlik grafikadan muhimroq**: o'rtacha Android telefonda (masalan, Redmi Note 10) **30+ FPS** bo'lishi shart.

---

## 2. Mavjud holat (boshlang'ich nuqta)

**Repo:** `sevgi`. FastAPI (`main.py`), aiogram bot (`bot.py`), PostgreSQL (`database.py`), WebSocket (`/ws/{token}`), Telegram Web App (`index.html`, GitHub Pages). Railway'da `generous-wonder` loyihasida ishlaydi.

**Prototip:** `prototype/sevgi-shahri.html` (men alohida beraman). Three.js r128, ichida quyidagilar ishlaydi:
- Mixamo/ReadyPlayerMe rigli 2 personaj, Soldier.glb'dan qayta bog'langan (retarget) Idle/Walk/Run animatsiyalari
- Suyaklarni protsedural aylantirib qilingan quchoqlash, o'pish, o'tirish va uxlash pozalari
- Kun/tun sikli, gradient osmon, bloom, ACES tone mapping
- Taksi ishi, pul (localStorage'da), uy sotib olish, yo'l harakati, politsiya vertolyoti

Prototipdan **mantiq va g'oyalarni** ol, lekin kodni toza modulli arxitekturada **qaytadan yoz**. Prototip bitta katta fayl, yakuniy o'yin bunday bo'lmaydi.

Model manbalari (prototipda ishlatilgan):
`https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/{Soldier.glb, Michelle.glb, readyplayer.me.glb}`

---

## 3. ⚠️ Xavfsizlik (0-bosqichda birinchi navbatda bajariladi)

1. `config.py` ichidagi barcha kalitlarni (BOT_TOKEN, API_HASH, JWT_SECRET, telefon) **olib tashla**. Ular faqat environment variable'dan o'qilsin, standart qiymat bo'lmasin. Kalit topilmasa, server aniq xato bilan to'xtasin.
2. `userbot_session.session`, `__pycache__/`, `.idea/` fayllarini repodan o'chir va `.gitignore`ga qo'sh.
3. `/api/auth/verify`: `telegram_id`ni klientdan qabul qilma, faqat tekshirilgan `init_data`dan ol.
4. Yangi o'yin API'larida har bir so'rov JWT bilan tekshiriladi. O'yin holati (pul, uy, mashina) **faqat serverda** hisoblanadi: klient "menga pul qo'sh" deya olmaydi, faqat "missiyani tugatdim" deydi, server esa tekshiradi.
5. `ANTHROPIC_API_KEY` faqat serverda saqlanadi.

---

## 4. Texnologiya

| Qism | Tanlov |
|---|---|
| 3D dvigatel | **Three.js (eng so'nggi barqaror versiya, ES modullar)** + Vite. Babylon.js ham mumkin, lekin bitta tanla va asoslab ber |
| Fizika | Rapier (`@dimforge/rapier3d-compat`): mashinalar va to'qnashuvlar |
| Grafika | PBR materiallar, KTX2/Basis teksturalar, Draco/Meshopt siqish, instancing, LOD, CSM soyalar, postprocessing (bloom, SMAA, vignette, color grading LUT) |
| Multiplayer | Mavjud FastAPI WebSocket'ni kengaytirish: `game_rooms`, 15–20 Hz holat sinxronizatsiyasi, interpolyatsiya |
| Baza | PostgreSQL: yangi jadvallar (5-bo'limga qara) |
| AI personaj | Claude API (vision): foto → personaj parametrlari JSON |
| Assetlar | Faqat **litsenziyasi aniq** bepul manbalar: Kenney (CC0), Quaternius (CC0), Poly Pizza (CC0/CC-BY), Mixamo (bepul), ambientCG/Poly Haven (CC0 tekstura/HDRI). Har bir asset `ASSETS_LICENSES.md`ga yoziladi |
| Joylashtirish | Frontend: Railway static yoki Cloudflare Pages; assetlar CDN orqali. Mini App URL'i botda yangilanadi |

**Unumdorlik byudjeti (majburiy):** boshlang'ich yuklanish ≤ 15 MB, qolgani fonda yuklanadi; ekranda ≤ 150 draw call; ≤ 300k uchburchak; mobilda pixelRatio ≤ 1.5. Sozlamalarda **Past / O'rta / Yuqori** grafika rejimi bo'lsin, telefon kuchiga qarab avtomatik tanlansin.

---

## 5. Ma'lumotlar bazasi (yangi jadvallar)

- `players`: chat_id, avatar_json, money, bank, level, xp, energy, last_pos, created_at
- `properties`: id, type (kvartira/hovli/villa/biznes), district, price, owner_chat_id, co_owner_chat_id (juftlik birga egalik qilishi uchun), furniture_json
- `vehicles`: id, owner_chat_id, model, color, tuning_json, fuel
- `game_rooms`: id, player_a, player_b, status, created_at
- `invites`: from_chat, to_chat, room_id, status, expires_at
- `transactions`: chat_id, amount, reason, created_at (har bir pul o'zgarishi shu yerga yoziladi)
- `jobs_log`: chat_id, job_type, reward, started_at, finished_at (aldovni aniqlash uchun)

---

## 6. Dunyo: Toshkent (GTA 6 suratlaridan moslashtirilgan)

Xarita taxminan 1.5×1.5 km. Zonalarga bo'lingan, har bir zona alohida yuklanadi (streaming).

| Zona | GTA 6'dagi ilhom | Toshkentda nima bo'ladi |
|---|---|---|
| **Toshkent Siti** | Neon ko'cha, mehmonxonalar, kechki mashinalar (Ocean Drive) | Shisha osmono'par binolar, neon vivesklar ("HILTON", "TASHKENT CITY", kafelar), keng trotuar, kechasi odam to'la ko'cha, qimmat mashinalar turadi |
| **Amir Temur xiyoboni** | Palma qatorlari, kechki yorug'lik | Chinorlar, Temur haykali, favvoralar, kurantlar. Juftliklar sayr qiladigan joy |
| **Chilonzor** | Turar-joy mahallasi (velosiped va mototsikl sahnasi) | 9 qavatli panel uylar, hovlilar, o'rindiqlar, garajlar, elektr simlari va ustunlar, Damas va Nexia'lar, bolalar maydonchasi |
| **Eski shahar / Chorsu** | Mahalliy rang, savdo | Chorsu bozori gumbazi, Ko'kaldosh madrasasi, rastalar, savdogar NPC'lar |
| **Chorvoq qirg'og'i** (shahar chetida, yo'l orqali) | Dengiz, ko'prik, qayiqlar, plyaj, quyosh botishi | Ko'l, uzun ko'prik, tez qayiqlar (haydasa bo'ladi), qumli plyaj, soyabonlar, dam oluvchi NPC'lar, tog' fonida quyosh botishi |
| **Sanoat zonasi / temir yo'l** | Port, kranlar, konteynerlar | Yuk terminali, konteynerlar, kranlar, yuk mashinalari: kuryer va yuk tashish ishlari shu yerda |
| **Avtomobil uchrashuvi** (tunda) | Chorrahada drift, tutun, olomon | Tunda chorrahada "avto-tusovka": drift, g'ildirak tutuni (particles), tomoshabin olomon, fara nurlari |
| **Klub "Neon"** (interyer) | Tungi klub, DJ, raqs | Kirish, DJ pulti, raqs maydoni, chiroq effektlari (ranglar o'zgaradi), bar. Juftlik birga raqsga tushadi (raqs animatsiyalari) |
| **Uylar** (interyer) | — | Kvartira, hovli uy, villa: yotoqxona, oshxona, mehmonxona, mebel joylash |

**Atmosfera (suratlardagi eng muhim narsa):**
- Shomda pushti-to'q sariq osmon, quyosh nuri, havoda tuman (height fog), bulutlar (2D qatlamlar yoki shader)
- Tunda neon vivesklar (emissive + bloom), ho'l asfaltda aks (SSR o'rniga arzon "planar reflection" yoki env-map trick)
- Kunduzi o'tkir soyalar va issiq ranglar
- Ob-havo: quyoshli, bulutli, yomg'ir (yomg'irda asfalt yaltiraydi), qor (qishda)
- Ko'chada piyodalar (NPC: yuradi, telefonda gaplashadi, o'tiradi), yo'l harakati (svetofor bilan), qushlar, osmonda samolyot, politsiya vertolyoti

---

## 7. Personajlar

### 7.1 Foto orqali personaj yaratish (Claude API)
1. O'yinga birinchi kirishda bot **rasm** so'raydi, keyin **jins**ni (yigit/qiz).
2. Server rasmni Claude API'ga (vision) yuboradi. Prompt quyidagi JSON'ni qaytarsin:
   `{skin_tone, hair_color, hair_style, hair_length, facial_hair, eye_color, face_shape, glasses, body_type, age_range, style_suggestion}`
3. Personaj modulli rigli modeldan yig'iladi: tana + bosh variantlari + soch + kiyim, rang parametrlari bilan. Bitta skelet, Mixamo bilan mos.
4. Foydalanuvchi natijani ko'radi va qo'lda o'zgartira oladi (soch, kiyim, rang).
5. **Maxfiylik:** rasm faqat tahlil uchun ishlatiladi, saqlanmaydi. Faqat JSON saqlanadi. Bu foydalanuvchiga aytiladi.

> Eslatma: Claude rasm **chizmaydi**, faqat tahlil qiladi. Chizilgan portret kerak bo'lsa, alohida rasm yaratish API'si kerak. Bu ixtiyoriy, keyinroq qo'shiladi.

### 7.2 Animatsiyalar (Mixamo)
Idle, yurish, yugurish, sakrash, o'tirish (skameyka, divan, mashina), yotish va uxlash, raqs (3–5 xil), telefonda gaplashish, qo'l silkitish, ovqatlanish, mashinaga o'tirish va tushish, suzish, qayiq haydash, mototsikl.

### 7.3 Juftlik harakatlari
- Qo'l ushlab yurish, quchoqlash, yonoqdan o'pish, birga o'tirish, birga raqs, birga uxlash (karavotda yonma-yon yotish), selfi
- **Har bir juftlik harakati ikkinchi o'yinchining roziligi bilan bo'ladi:** biri taklif qiladi, ikkinchisida "Qabul / Rad" chiqadi
- Hammasi **samimiy va odobli**: ochiq-oydin yoki jinsiy kontent yo'q

### 7.4 Ehtiyojlar (Sims elementi)
Energiya (uyquda tiklanadi), ochlik (kafe yoki oshxonada ovqatlanish), kayfiyat (birga vaqt o'tkazish, klub va sayr bilan oshadi). Bu ko'rsatkichlar ishdan topiladigan daromadga ta'sir qiladi.

---

## 8. Iqtisod va hayot

**Pul ishlash (missiyalar):**
- Taksi (Yandex uslubida, yo'lovchi va manzil bilan)
- Kuryer: oziq-ovqat yetkazish, mototsikl yoki skuterda
- Yuk tashish: sanoat zonasidan, yuk mashinasida
- Ofitsiant yoki barista: kafeda kichik mini-o'yin
- DJ: klubda ritm mini-o'yini
- Qayiq ijarasi: Chorvoqda turistlarni sayr qildirish
- Ko'cha poygasi: tungi avto-tusovkada, pul tikib
- Har kuni beriladigan vazifalar va bonuslar

**Sarflash:**
- Ko'chmas mulk: kvartira (Chilonzor), hovli uy, Toshkent Siti'da penthaus, Chorvoqda dacha. Juftlik **birgalikda** sotib olishi mumkin (co-owner)
- Mashinalar: Damas, Nexia, Cobalt, Gentra, Malibu, Tracker; keyin sport mashinalar; mototsikl, kvadrotsikl, qayiq
- Tuning: rang, disk, neon pastki chiroq, tonirovka
- Mebel: uy ichini bezash (ro'yxatdan tanlab joylash)
- Kiyim do'koni
- Kafe va restoranda ovqat, klubga kirish chiptasi

**Mashina haydash:** arkada fizikasi (Rapier raycast vehicle): drift, qo'l tormozi, g'ildirak tutuni, tormoz izlari, ichki va tashqi kamera, radio (o'zbek radiosi uslubida, litsenziyasi bor musiqa yoki o'zimiz yaratgan musiqa).

**Politsiya (yengil):** qizil chiroqdan o'tish yoki tez yurishda "yulduzcha" tushadi va politsiya ta'qib qiladi. Qo'lga tushsa, jarima to'lanadi. **Qurol yoki otishma yo'q.**

---

## 9. Multiplayer (2 kishi)

1. Chat profilida "O'yinga taklif" tugmasi → `invites` jadvaliga yoziladi → ikkinchi odamga botdan xabar va Mini App tugmasi boradi.
2. Ikkalasi bitta `game_room`ga ulanadi. Server holatni sinxronlaydi: pozitsiya, aylanish, animatsiya holati, mashina holati, juftlik harakatlari.
3. Klientda interpolyatsiya va bashorat (prediction). Uzilib qolsa, qayta ulanadi.
4. O'yin ichida ovozli yoki matnli chat: avval matn, ovozli keyinroq.
5. Ikkinchi o'yinchi chiqib ketsa, birinchisi yolg'iz o'ynashda davom etadi.

---

## 10. UI/UX

- Mobil uchun: chapda joystik, o'ngda vaziyatga qarab chiqadigan tugmalar (yaqinlashganda paydo bo'ladi). Kamerani barmoq bilan aylantirish.
- HUD: soat va ob-havo, pul, mini-xarita (marshrut chizig'i bilan), vazifa matni, ehtiyojlar.
- Telefon menyusi (GTA'dagidek): xarita, missiyalar, banking, ko'chmas mulk sotib olish ilovasi, kamera (selfi), sozlamalar.
- Til: **o'zbekcha (lotin)**. Keyinroq rus tili.
- Yuklash ekranida yuklanish chizig'i va maslahatlar.

---

## 11. Bosqichlar (har biri tugallangan, sinalgan, deploy qilingan bo'lsin)

**0-bosqich: Asos va xavfsizlik.** 3-bo'limni bajar. Vite + Three.js loyihasini `game/` papkasida och. Railway'ga deploy. Bo'sh sahna Telegram'da to'liq ekranda ochilsin.
*Qabul mezoni:* repoda maxfiy kalit yo'q; o'yin Telegram ichida ochiladi; telefonda 60 FPS.

**1-bosqich: Bitta tuman (Toshkent Siti) yuqori sifatda.** Personaj boshqaruvi, kamera, kun/tun, shom va tun atmosferasi, neon, NPC piyodalar, yo'l harakati.
*Qabul mezoni:* GTA 6 neon ko'cha suratiga **kompozitsiya va kayfiyat** jihatidan o'xshaydigan skrinshot; o'rta telefonda 30+ FPS.

**2-bosqich: Mashinalar.** Fizika, 4–5 o'zbek mashinasi, drift, tutun, radio.

**3-bosqich: Iqtisod va uylar.** Server tomonda pul, taksi va kuryer ishlari, kvartira sotib olish, uyga kirish, uxlash, mebel.

**4-bosqich: Personaj yaratish.** Foto → Claude → avatar, kiyim do'koni.

**5-bosqich: Multiplayer va chatga ulash.** Taklif tugmasi, xonalar, sinxronizatsiya, roziligi bilan bo'ladigan juftlik harakatlari.

**6-bosqich: Dunyoni kengaytirish.** Chilonzor, Amir Temur xiyoboni, Chorsu, Chorvoq (qayiqlar, plyaj, ko'prik), "Neon" klubi, tungi avto-tusovka, mototsikllar.

**7-bosqich: Sayqal.** Ob-havo, ovoz va musiqa, ehtiyojlar, kunlik vazifalar, reyting, Telegram Stars orqali ixtiyoriy xaridlar (faqat kosmetika).

---

## 12. Ish qoidalari (Claude Code uchun)

- Har bir bosqichdan oldin qisqa reja yoz va mendan tasdiq kut.
- Kod modulli bo'lsin: `world/`, `player/`, `vehicles/`, `net/`, `ui/`, `economy/`, `assets/`.
- Har bir bosqichdan keyin telefon o'lchamida (390×844) skrinshot olib, unumdorlikni tekshir (FPS, draw call, xotira).
- Asset qo'shsang, litsenziyasini `ASSETS_LICENSES.md`ga yoz. Litsenziyasi noaniq narsani ishlatma (GTA'dan va boshqa o'yinlardan model, logo, musiqa olinmaydi).
- Maxfiy kalitlarni hech qachon commit qilma.
- Commit'lar kichik va tushunarli bo'lsin, o'zbek yoki ingliz tilida.
- Biror narsa imkonsiz yoki juda og'ir bo'lsa, ochiq ayt va eng yaqin muqobilini taklif qil.
