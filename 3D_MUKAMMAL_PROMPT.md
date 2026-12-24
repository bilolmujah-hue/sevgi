# SEVGI SHAHRI: 6-topshiriq — 3D sifatni mukammal darajaga olib chiqish

Sen tajribali Three.js / WebGL o'yin dasturchisi va texnik rassomsan. Loyiha: `bilolmujah-hue/sevgi`, o'yin `game/` papkasida (Three.js 0.187, Vite, Rapier, pmndrs postprocessing, N8AO). Bu Telegram Mini App ichida ishlaydigan ikki kishilik 3D hayot o'yini.

O'yin allaqachon 3D va ko'p funksiyasi ishlaydi. Vazifang uni noldan yozish emas. Vazifang: **ko'rinishini, personajlarini, kamerasini va tezligini tayyor mahsulot darajasiga olib chiqish**.

## 1. Maqsad

O'yinni birinchi marta ochgan odam 10 soniya ichida "bu haqiqiy o'yin" deyishi kerak. Buning uchun:

- odamlar odamga o'xshaydi: yuzi, sochi, qo'li, kiyimi joyida;
- kamera hech qachon devor yoki shkafga qarab qolmaydi;
- shahar va uy bir xil uslubda, yorug'ligi ishonarli;
- telefonda silliq ishlaydi.

Uslub: **iliq, yengil stilizatsiyalangan realizm**. GTA 6 darajasidagi fotorealizm brauzerda imkonsiz, unga urinma. Yaxshi yorug'lik, to'g'ri nisbatlar va silliq harakat ko'p poligondan muhimroq.

## 2. Ishni boshlashdan oldin

1. `git status` va `git log -5` ni ko'r. Commit qilinmagan o'zgarish bo'lsa, unga tegma va menga ayt.
2. `3d-mukammal` nomli yangi branch och. `main` ga push va deploy qilma: buni men ruxsat berganimdan keyin qilasan.
3. `GAME_SPEC.md`, `PROGRESS.md`, `ASSETS_LICENSES.md`, `O'YIN_QOLLANMA.md` va `game/docs/` dagi skrinshotlarni o'qib chiq.
4. O'yinni lokal ishga tushir: `tests/dev_server.py` (API) va `game/` ichida `npm run dev`. Sinov skriptlari `tests/sim/` da.
5. Quyidagi 10 ta nazorat kadrini hozirgi holatda olib, `game/docs/3d/oldin/` ga saqla. Har bosqichdan keyin xuddi shu kadrlarni qayta olasan:
   - yigit yuzi yaqindan, qiz yuzi yaqindan, ikkalasi to'liq bo'y bilan;
   - bulvar 18:42, neon ko'cha 22:30, park 12:30;
   - mehmonxona, divanda bag'riga bosib o'tirish, birga uxlash;
   - balkondan quyosh botishi.

   Har kadr kompyuterda 1280×720 va telefonda 390×844 o'lchamida bo'lsin.

## 3. Aniqlangan nuqsonlar

Bular kod va skrinshotlarni tekshirib topilgan. "Sabab" ustunidagi "tekshir" degan joylar hali isbotlanmagan, avval o'zing tasdiqla.

| № | Nuqson | Qayerda ko'rinadi | Sabab |
|---|---|---|---|
| 1 | Yigit yuzida ikkita qora dog' bor, ko'zoynak soch ustida turibdi | `docs/realizm/keyin/personaj_yaqin.jpg`, `docs/uy/3-uy-hayoti/5-kozgu.jpg` | `player/avatar/apply.js` bosh o'lchamini `HeadTop_End` suyagidan oladi. U yigit modelida haqiqiy bosh tepasidan baland (1.865 m, mesh tepasi 1.833 m). Natijada mo'ylov 1.71 m da, ya'ni burun-ko'z balandligida turadi (haqiqiy lab zonasi taxminan 1.64–1.68 m), chekkalari burunning ikki yonidan chiqib qoladi |
| 2 | Soch dubulg'aga o'xshaydi | barcha yigit kadrlari | Soch `parts.js` da shar va silindrdan yasalgan. Radiusi ~0.12 m, boshning yarim eni esa 0.089 m |
| 3 | Qizning sochi, kiyimi va terisi buzuq: yubka sariq shim ustida, soch ustida soch, ko'ylak qobig'i ajralib turibdi | `docs/uy/7-yakuniy-sinov/1-uyda-paydo-bolish.jpg` | `qiz.glb` bitta mesh va bitta material (`Ch03_Body`, ~28 000 uchburchak). Soch va kiyim ichiga "pishirilgan", almashtirib bo'lmaydi |
| 4 | Teri bo'rdek oq yoki qop-qora chiqadi | `personaj_yaqin.jpg`, `1-uyda-paydo-bolish.jpg` | `makeRecolorable` dagi `uTint * (0.3 + 1.4 * lum)` formulasi va yorug'lik. Tekshir |
| 5 | "Birga uxlash" paytida kamera shkafga tiralib qoladi, personajlar ko'rinmaydi | `docs/uy/7-yakuniy-sinov/7a-birga-uxlash.jpg` | `home/life.js` da kamera faqat ko'zgu, selfi, bezash va quyosh botishi uchun bor. Karavot va divan uchun maxsus kadr yo'q |
| 6 | "Bag'riga bosib o'tirish"da faqat boshning orqasi ko'rinadi | `docs/uy/4-juftlik/1-bagriga-bosib.jpg` | 5-nuqson bilan bir xil |
| 7 | Shomda osmon hali pushti, lekin to'liq tun: hamma yulduz, chiroq va deraza yongan | `docs/realizm/keyin/bulvar_shom.jpg` | `world/timeOfDay.js` da `night` 18:42 da allaqachon 1.0 ga yetadi |
| 8 | Telefonda shomda yo'l qor yoqqandek oppoq | `docs/realizm/keyin_telefon/bulvar_shom.jpg` | Asfalt PBR yoki environment aksi "O'rta" rejimda. Tekshir |
| 9 | Balkondan shahar qora qutilarga sariq kvadrat yopishtirilgandek | `docs/uy/7-yakuniy-sinov/5-balkon-quyosh-botishi.jpg` | Uy manzarasi alohida, juda sodda sahna |
| 10 | Yulduzlar katta oq kvadratlar, chiroq ustunida osilgan kulrang uchburchak bor | `bulvar_shom.jpg`, `neon_tun.jpg` | `world/sky.js`, `world/city/props.js`. Tekshir |
| 11 | Uy devorlari iflos betondek, xona qorong'i va bo'sh | `docs/uy/6-sifat/mehmonxona-1080p.jpg` | Material tanlovi va yorug'lik |
| 12 | Ovqat va choy uchun animatsiya yo'q, telefonda yugurish tugmasi yo'q | `PROGRESS.md`, `O'YIN_QOLLANMA.md` | Qilinmagan |
| 13 | Uyda 300–350 draw call, 1080p Yuqori rejimda ~28 FPS | `PROGRESS.md` | Har mebel alohida chiziladi |

## 4. Bosqichlar

Tartibni o'zgartirma. Har bosqich oxirida commit qil.

### A. Personajlar (eng muhimi)

1. Yangi yigit va qiz modelini tayyorla. Tavsiya: **Blender + MPFB2 (MakeHuman)**, uning ichki assetlari CC0. Blender bor-yo'qligini tekshir. Bo'lmasa, menga o'rnatish buyrug'ini berib ruxsat so'ra. Bu yo'l chiqmasa, mendan `game/assets-src/MIXAMO.md` bo'yicha Mixamo fayllarini so'ra. Hisob ochish yoki kirishni o'zing qilma.
2. Model talablari:
   - bir xil skelet, `mixamorig` suyak nomlariga mos;
   - tana, bosh, ko'z, kiprik, soch, ust kiyim, pastki kiyim va oyoq kiyim **alohida mesh va alohida material**;
   - kiyim ostidagi tana qismi yashiriladi, teri kiyimdan chiqib qolmaydi;
   - ko'z yumish, tabassum va og'iz ochish uchun morph target;
   - o'yinchi uchun 15–25 ming uchburchak, yengil LOD uchun 3–5 ming.
3. Soch: alpha-tested soch kartalari yoki tayyor soch mesh'i. Yigitga kamida 4 ta, qizga kamida 5 ta turmak. Shar va silindrdan yasalgan sochni olib tashla.
4. Kiyim haqiqiy skinned mesh bo'lsin: yigitga kamida 3 ta ust va 2 ta past, qizga kamida 3 ta ust va 3 ta past (yubka va ko'ylak bilan). Do'ppi va ro'mol saqlanadi, boshga to'g'ri o'tiradi.
5. Aksessuarlarni `HeadTop_End` ga emas, har model uchun `manifest.json` da yozilgan aniq nuqtalarga biriktir: ko'z, quloq, lab, bosh tepasi, bilak.
6. Eski saqlangan `avatar_json` lar ishlashda davom etsin: eski qiymatlarni yangi variantlarga moslaydigan jadval yoz. Server narx katalogini ham moslashtir.
7. Jonlilik: 2–6 soniyada bir ko'z pirpiratish, nafas olish, bosh sherik tomonga yumshoq burilishi, qadam yerda sirpanmasligi. Yurish, yugurish va to'xtash orasida silliq o'tish.
8. Yangi animatsiyalar: ovqatlanish, choy ichish, qo'l silkitish, telefon ko'rish. Quchoqlash va qo'l ushlashda qo'llar sherikka aniq tegsin (IK), tanalar bir-biriga kirib ketmasin.

**Qabul mezoni:** bosh to'rt tomondan yaqin kadrda olinadi. Yuzda ortiqcha narsa yo'q, soch va ko'zoynak joyida, teri tabiiy rangda. Barcha soch × aksessuar × kiyim birikmalari avtomatik kontakt-varaqqa olinib, ko'z bilan tekshirilgan.

**Agar yangi modelni hozir olish imkoni bo'lmasa:** 1, 2 va 4-nuqsonlarni mavjud yigit modelida tuzat, qizni esa menga ochiq ayt. B bosqichga o'taver, kutib turma.

### B. Kamera

1. Karavot, divan, stol, quchoqlash va raqs uchun maxsus kadrlar yoz. Har biriga 3–4 ta nomzod nuqta ber. Kamera ikkala yuzni ko'radigan va hech narsa to'smagan nuqtani nur bilan tekshirib tanlasin.
2. Kadrga o'tish 0.5–0.8 soniya, yumshoq. O'yinchi barmog'i bilan burasa, kadr unga bo'ysunadi.
3. Personaj bilan kamera orasiga kirgan mebel va devor shaffoflashsin. Personaj kameraga juda yaqin qolsa, u ham shaffoflashsin.
4. Oddiy yurish kamerasida titrash va sakrash bo'lmasin.

**Qabul mezoni:** har o'tirish va yotish joyida, bittadan va ikkitadan o'yinchi bilan avtomatik skrinshot olinadi. Barchasida yuz yoki tana ochiq ko'rinadi.

### C. Yorug'lik, osmon va ob-havo

1. `night` ni uchta qiymatga ajrat: ko'cha chiroqlari, derazalar, yulduzlar. Chiroqlar quyosh botishida asta yonsin, derazalar birin-ketin, yulduzlar faqat osmon qoraygach chiqsin.
2. Shom: quyosh tomonda iliq, qarama-qarshi tomonda salqin osmon, yengil bulutlar, uzun soyalar. Yulduzlar kichik va yumaloq bo'lsin.
3. Telefondagi oppoq yo'l xatosini tuzat. Bir xil soatda telefon va kompyuter ranglari bir-biriga yaqin bo'lsin.
4. Yaqin joyda aniq, uzoqda arzon soya: Yuqori va Ultra'da 2–3 kaskad, O'rta rejimda bitta xarita. Personaj tagida har rejimda yumshoq soya bo'lsin.
5. Yomg'ir qo'sh: tomchilar, ho'l asfalt, ko'lmakda neon aksi, oynada tomchi, uy ichida eshitiladigan ovoz. Ob-havo ikkala o'yinchida bir xil.

### D. Shahar

1. Asosiy bulvarni namunali qil: vitrinalarda haqiqiy do'kon ko'rinishi, o'zbekcha neon yozuvlar, kafe oldida stollar, gulzor, reklama ustunlari, sim va konditsionerlar. Bo'sh joy qolmasin.
2. Toshkentga xos kamida 3 ta taniqli unsur qo'sh, masalan ayvon naqshi, moviy koshinli peshtoq, favvora. Haqiqiy brend logotipini ishlatma.
3. Trotuar plitasi, bordyur va asfaltga dog', yoriq va lyuk uchun decal qo'sh, bir xil takrorlanish sezilmasin.
4. Chiroq ustuni, skameyka va boshqa jihozlarni yaqindan tekshir: yerga botmagan, havoda osilib turmagan, to'g'ri burilgan bo'lsin.
5. Mashinalar: kuzov chetlari yumaloq, oynasi shaffof, faralari shaklli, g'ildiraklari aylanadi. Haqiqiy model topilsa, faqat aniq ochiq litsenziyali va brend belgisisiz bo'lsin.
6. Balkondan ko'rinadigan shahar haqiqiy shahar binolarining soddalashtirilgan ko'rinishidan qilinsin.

### E. Uy

1. Zamonaviy va iliq Toshkent kvartirasi: toza yorug' devor, plintus, eshik kesakisi, parda, rozetka, kitob, gul, adyol, idish-tovoq. Milliy naqshli gilam va so'zana qolsin.
2. Xonada uch qatlam yorug'lik: deraza, umumiy chiroq, torsher. Kechqurun iliq, lekin yuz va mebel aniq ko'rinsin.
3. Statik mebelni material bo'yicha birlashtir. Bezash rejimida ko'chiriladigan mebel ko'chirilganda birlashma qayta quriladi.

### F. Boshqaruv va effektlar

1. Telefonda yugurish: joystikni chetigacha surish yoki alohida tugma. Barmoq uchun tugmalar kamida 44 px, Telegram xavfsiz hududidan (safe area) tashqariga chiqmasin.
2. Quchoqlashda mayda yurakchalar, qadamda chang yoki suv sachrashi, choyda bug'. Hammasi yengil va me'yorida.
3. Interfeys bitta uslubda bo'lsin. Kerak bo'lmagan paytda juftlik kadrlarida HUD yashirinadi.

### G. Tezlik

1. GLB teksturalarini KTX2'ga o'tkaz, geometriya meshopt bilan siqilsin.
2. Uzoqdagi va ko'rinmaydigan narsa chizilmasin. Uyda shahar simulyatsiyasi kamaytirilsin.
3. Kadr ichida yangi obyekt yaratishni kamaytir. Uyga 10 marta kirib-chiqqanda xotira o'sib ketmasligini tekshir.
4. WebGL konteksti yo'qolsa (telefonda uchraydi), o'yin qora ekranda qolmasin, o'zini tiklasin.

### H. 4K sifat (faqat kompyuter)

1. Sozlamalarga **"4K"** rejimini qo'sh. U faqat kompyuterda va foydalanuvchi o'zi tanlaganda yoqiladi, telefonda ko'rinmaydi. `core/renderer.js` dagi pixelRatio chegarasi bu rejimga xalaqit bermasin.
2. 4K ekranda chiqish o'lchami 3840×2160 bo'lsin. Ichki chizish o'lchami FPS'ga qarab 50–100% orasida o'zgarsin, keyin sifatli kattalashtirish va o'tkirlash (FSR 1 uslubida) qo'llansin. Interfeys har doim to'liq 4K'da aniq tursin.
3. Kameraga yaqin turadigan narsalar (yuz, kiyim, asosiy mebel, yo'l va devor) uchun 2K tekstura, faqat haqiqatan farq bersa 4K. Ular fonda, faqat shu rejimda yuklansin. Anizotrop filtr maksimal bo'lsin.
4. **4K foto rejimi:** o'yin to'xtaydi, kamera erkin aylanadi, bitta kadr haqiqiy 3840×2160 da eng yuqori soya va AO bilan chiziladi va rasm sifatida saqlanadi. Katta kadrni bo'laklab chiz, zaif videokartada o'yin yopilib qolmasin.
5. Hisobotda ichki chizish o'lchamini ochiq yoz. Kattalashtirilgan tasvirni "haqiqiy 4K" deb atama.

## 5. Tezlik mezoni

| Qurilma | Rejim | FPS | Draw call | Uchburchak |
|---|---|---|---|---|
| O'rta Android telefon | O'rta | 30+ | ≤ 150 | ≤ 300 ming |
| RTX 3050 darajasidagi noutbuk, 1080p | Yuqori | 60 | ≤ 250 | ≤ 700 ming |
| RTX 3050 darajasidagi noutbuk, 4K ekran | 4K (kattalashtirish bilan) | 30+ | ≤ 250 | ≤ 700 ming |

Birinchi kirishda yuklanadigan hajm ≤ 15 MB, qolgani fonda. Haqiqiy telefonda o'lchab bo'lmasa, "telefonda sinalmagan" deb yoz va menga tekshirish uchun 3 qadamli qisqa yo'riqnoma ber. Kompyuterdagi telefon o'lchamini haqiqiy telefon natijasi deb ko'rsatma.

## 6. Buzilmasligi shart

- Taklif qilish, xonaga kirish, real vaqtli sinxronizatsiya va qayta ulanish.
- Pul, uy, mashina va xaridlar faqat serverda hisoblanadi.
- Juftlik harakatlari faqat sherik "Qabul" bosgandan keyin boshlanadi, mazmuni odobli.
- Mavjud 42 ta backend testi va `tests/sim/` stsenariylari o'tadi.
- Bot (`bot.py`, `main.py`) va messenjer (`index.html`) ga kerak bo'lmasa tegma.
- `.env`, token va kalitlarni o'qib chiqarma, commit qilma.

## 7. Ish qoidalari

- Har bosqichda tartib: qisqa reja → kod → ishga tushirish → skrinshotni **o'zing ochib ko'rish** → xatoni tuzatish → commit. Skrinshotni ko'rmasdan "tayyor" dema.
- Kod ishlagani yetarli emas. Kadr xunuk chiqsa, bosqich tugamagan.
- Skrinshotda o'zingga savol ber: yuz tabiiymi, biror narsa havoda turibdimi, bir narsa ikkinchisiga kirib ketganmi, rang kuyganmi, kamera to'silganmi?
- Soxta tugma va ishlamaydigan funksiya qo'yma. Imkonsiz narsani ochiq ayt va eng yaqin muqobilini qil.
- Har yangi model, tekstura va ovoz litsenziyasi bilan `ASSETS_LICENSES.md` ga yoziladi. Faqat CC0, CC-BY, MIT yoki shartlari o'yinda ishlatishga ruxsat beradigan manba. Litsenziyasi noaniq yigit modeli (Ready Player Me) yangi model kelgach repodan olib tashlanadi.
- Yangi kutubxonani faqat haqiqiy zarurat bo'lsa qo'sh. Three.js'dan boshqa dvigatelga o'tma.
- Mendan faqat uch holatda so'ra: dastur o'rnatish, hisob yoki fayl kerak bo'lsa, qaytarib bo'lmaydigan qaror bo'lsa. Qolganini o'zing hal qil va davom et. `GAME_SPEC.md` dagi "har bosqichda tasdiq kut" qoidasi bu topshiriqda amal qilmaydi.
- Kontekst tugab qolsa, ish yo'qolmasin: har bosqichdan keyin `PROGRESS.md` ga nima qilingani, o'lchovlar va keyingi qadamni yoz.

## 8. Yakuniy topshirish

Ish quyidagilar bajarilganda tugaydi:

1. 3-bo'limdagi 13 ta nuqsonning har biri "tuzatildi" yoki sababi bilan "qoldi" deb belgilangan.
2. 10 ta nazorat kadrining oldingi va keyingi holati `game/docs/3d/README.md` da yonma-yon turibdi.
3. FPS, draw call, uchburchak va yuklash hajmi jadvali bor: oldin va keyin.
4. Ikki brauzerda to'liq oqim sinalgan: taklif → uyda uchrashish → kiyim almashtirish → birga ovqat → ko'chaga chiqish → mashina → uyga qaytish → birga uxlash. Konsolda xato yo'q.
5. `npm run build` va barcha testlar o'tgan.
6. Menga o'zbek tilida qisqa hisobot: nima o'zgardi, nima qoldi, `main` ga qo'shishga tayyormi.

**Hozir boshla:** 2-bo'limni bajar, keyin to'g'ridan-to'g'ri A bosqichga o't.
