# SEVGI SHAHRI: 2-topshiriq (Claude Code uchun)

> Bu faylni to'liq o'qi. GAME_SPEC.md amalda qoladi; bu fayl uning ustiga qo'yiladigan **yangi ustuvorliklar**. Hozirgi ishingni (ko'lmak va asfalt sozlamalari) tugat va commit qil, keyin shu faylga o't.

Men o'yinni ochib ko'rdim. Shom va neon chiroyli chiqqan, lekin quyidagilar menga yoqmadi va **albatta** tuzatilishi kerak.

---

## 0. Ish qoidalari (qat'iy)

- Mavjud kodni o'chirib, noldan boshlama. Ishlayotgan narsani buzma.
- **Soxta funksiya yo'q.** Bosilganda ishlamaydigan tugma, kirib bo'lmaydigan "eshik", yurmaydigan "NPC" bo'lmasin. Har bir funksiya haqiqatan ishlashi va sinalgan bo'lishi kerak.
- Bu **brauzer o'yini** (Three.js, Telegram Mini App). Brauzer qila olmaydigan narsani qila oladi deb da'vo qilma. Imkonsiz narsa bo'lsa, ochiq ayt va eng yaqin muqobilini qil.
- Ikki xil qurilma uchun optimallashtiriladi:
  - **Telefon** (Telegram mobil, o'rta Android): **30+ FPS**, "Past" yoki "O'rta" rejim.
  - **Kompyuter** (Telegram Desktop yoki brauzer; Ryzen 7, RTX 3050, 16 GB RAM): **60 FPS**, "Yuqori" yoki "Ultra" rejim.
  - Grafika rejimlari: **Past / O'rta / Yuqori / Ultra**, qurilmaga qarab avtomatik tanlanadi, sozlamalardan qo'lda ham o'zgartirsa bo'ladi.
- Har bir bo'lim tugagach: commit, deploy, telefon (390×844) va kompyuter (1920×1080) o'lchamlarida skrinshot, FPS va draw call o'lchovi, keyin menga qisqa hisobot.
- Har bir yangi asset litsenziyasi bilan `ASSETS_LICENSES.md`ga yoziladi (faqat CC0, MIT yoki shunga o'xshash ochiq litsenziyalar).

---

## 1. Kirishda personaj tanlash (hozir chiqmayapti)

Prototipda bor edi, yangi versiyada yo'qolgan. Tiklanishi kerak:
- Birinchi kirishda chiroyli ekran chiqadi: **"Siz kimsiz? Yigit / Qiz"**, personajning 3D ko'rinishi aylanib turadi, ostida soch, teri va kiyim rangini tanlash.
- Tanlov serverga (`players.avatar_json`) saqlanadi. Keyingi kirishlarda bu ekran chiqmaydi, lekin sozlamalardan o'zgartirsa bo'ladi.
- Keyinroq (GAME_SPEC 7.1) shu ekranga "Rasmdan yaratish" (Claude vision) tugmasi qo'shiladi. Hozir joyini tayyorlab qo'y, lekin ishlamaydigan tugma qo'yma.

---

## 2. ❤️ Eng muhimi: sevgan insonim bilan birga o'ynash

Men o'yinni **yolg'iz emas, sevgan insonim bilan** o'ynamoqchiman. Hozir `/oyin` yozilsa, yolg'iz kirib ketyapti. Kerakli oqim:

1. **Web App chatida** (mavjud `index.html` messenjeri) biror suhbatga kiraman → tepadagi ismni bosib **profilga** o'taman → **"🎮 Birga o'ynash"** tugmasi chiqadi.
2. Bosganimda:
   - Serverga `POST /api/game/invite` ketadi (JWT bilan; `invites` jadvaliga `from`, `to`, `room_id`, `expires_at` = 5 daqiqa yoziladi).
   - Men darhol o'yinga kiraman va "Sherigingiz kutilmoqda…" holatida bo'laman (bu vaqtda yolg'iz yura olaman).
   - **Ikkinchi odamga xabar boradi**, ikki joyga:
     - a) Agar u Web App'da bo'lsa: WebSocket orqali chiroyli oyna chiqadi: "**[Ism] sizni o'yinga taklif qilmoqda 💌**", tugmalari **Qabul qilish / Rad etish**.
     - b) Bot orqali Telegram xabari: "[Ism] sizni Sevgi Shahri o'yiniga taklif qilmoqda", ostida **"O'yinga kirish"** Web App tugmasi (to'g'ridan-to'g'ri o'sha xonaga ochiladi).
3. U qabul qilsa, ikkalamiz **bitta dunyoda** bo'lamiz va bir-birimizni real vaqtda ko'ramiz: yurish, yugurish, animatsiya, mashinada birga o'tirish (biri haydaydi, biri yonida).
4. Rad etsa yoki 5 daqiqada javob bermasa, menga xabar chiqadi va yolg'iz davom etaman.
5. Juftlik harakatlari (qo'l ushlash, quchoqlash, yonoqdan o'pish, birga o'tirish, raqs, birga uxlash) **ikkinchi o'yinchining roziligi bilan**: taklif → "Qabul / Rad". Hammasi samimiy va odobli.
6. Texnik talablar: mavjud FastAPI WebSocket'da `game_room` kanallari, 15–20 Hz holat almashinuvi, klientda interpolyatsiya, uzilganda qayta ulanish, bitta xonada faqat taklif qilingan 2 kishi bo'ladi (begona kira olmaydi, server tekshiradi).
7. `/oyin` buyrug'i qoladi, lekin faqat yolg'iz sinov rejimi sifatida. Asosiy kirish yo'li: chat profili.

**Sinov:** ikkita alohida brauzer oynasi va ikkita test akkaunt bilan taklif → qabul → birga yurish → mashina, butun oqimni sinab, video yoki skrinshotlar bilan ko'rsat.

---

## 3. 🌳 Realistik daraxtlar (hozirgilari "tosh"ga o'xshaydi)

Hozirgi ikosaedr-sharsimon daraxtlar butunlay almashtiriladi. Maqsad: haqiqiy eman yoki chinor kabi, aniq tanasi, tarmoqlanib ketgan shoxlari, minglab barglari bor, siluetida bo'shliqlar ko'rinadigan daraxt.

**Texnik yo'l (brauzerda realistik daraxt shunday qilinadi):**
- **`@dgreenheck/ez-tree`** (MIT, Three.js uchun protsedural daraxt generatori) yoki shunga teng yondashuv: shoxlar haqiqiy geometriya, barglar alpha-tested "leaf card" to'plamlari (barg teksturasi bilan).
- Tana uchun haqiqiy **po'stloq teksturasi** (albedo + normal + roughness, ambientCG yoki Poly Haven'dan, CC0).
- Barg teksturasi: haqiqiy barg fotosi asosidagi atlas (CC0). Barglarda bir nechta yashil tus, pastki qatlamlari qoraroq (oddiy AO), quyosh tomonda "subsurface" kabi yorug'lik (translucency trick).
- **Turlar (Toshkentga mos):** chinor (asosiy, katta), terak (baland, ingichka), tol (majnuntol, ariq bo'yida), archa (park va bulvarda), akatsiya yoki manzarali shahar daraxti, butalar, gulzorlar. Har bir turdan **5–8 xil variant** (seed bilan), bir xil daraxt qatorasiga takrorlanmasin; balandligi va burilishi tasodifiy.
- **Shamol:** vertex shader'da shoxlar va barglar yengil tebranadi, ob-havoga qarab kuchayadi.
- **Unumdorlik:**
  - LOD0: to'liq geometriya (yaqinda, ≤ 30 m)
  - LOD1: soddalashtirilgan
  - LOD2: **impostor/billboard** (uzoqda; 8 yo'nalishdan pishirilgan tekstura)
  - Instancing majburiy. "Past" rejimda barg zichligi kamayadi.
- **Yer qoplami:** tekis yashil maydon emas. Instanced o't (shader bilan tebranadi, faqat kameraga yaqin joyda), gulzorlar, butalar, trotuar chetida o't, kuzda tushgan barglar (decal). Har xil yer teksturalari: tuproq, o't, shag'al.
- **Sinov:** men bergan ma'lumot-rasmdagidek keng shoxli yolg'iz eman yoki chinorni bog'ga qo'yib, yaqindan va uzoqdan skrinshot ol, menga ko'rsat.

---

## 4. 🚗👥 Tirik ko'chalar (hozir odam ham, mashina ham yo'q)

1.5 va 1.6-qadamlarni hozir bajar. Telefondagi FPS'ga qarab sonini avtomatik moslashtir (grafika rejimiga bog'la).

**Yo'l harakati:**
- Yo'llar grafi bo'ylab harakat, **ishlaydigan svetoforlar** (qizilda to'xtaydi), chorrahada navbat, oldidagi mashinaga urilmaslik, o'yinchi oldida tormoz berish, qator almashtirish.
- Turlari: Damas, Nexia, Cobalt, Gentra, Malibu, Spark, taksi (sariq shashkali), **avtobus** (bekatda to'xtaydi), yuk mashinasi, mototsikl. Yo'l chetida **to'xtab turgan mashinalar**.
- Tunda faralar va orqa chiroqlar, asfaltda nur dog'i. Tovush: dvigatel, signal.
- O'yinchi istalgan mashinaga yaqinlashib **o'tira oladi** (E yoki tugma), haydaydi, tushadi, farani yoqadi, kamerani almashtiradi.

**Piyodalar (NPC):**
- Har xil model va kiyim, har xil tezlik va yo'nalish (hammasi bir tomonga yurmasin).
- Trotuarda yuradi, **zebra va svetoforda yo'l kesib o'tadi**, do'kon va kafelarga kiradi va chiqadi, skameykada o'tiradi, telefonda gaplashadi, ikki-uch kishi to'planib suhbatlashadi.
- **Kun tartibi:** ertalab ishga shoshilish, kunduzi do'konlar, kechqurun bulvar va kafelarda ko'p odam, tunda kam (lekin klub oldida olomon).
- O'yinchiga reaksiya: mashina yaqinlashsa qochadi, o'yinchi yonidan aylanib o'tadi.
- Unumdorlik: yaqindagilar to'liq skelet animatsiyasi bilan, uzoqdagilar arzon usulda (GAME_SPEC'dagi reja), umumiy limit grafika rejimiga qarab belgilanadi.

**Sinov:** 30 soniyalik o'tish videosi yoki ketma-ket skrinshotlar: svetoforda to'xtagan mashinalar, zebradan o'tayotgan odamlar.

---

## 5. 🚪 Uylarga kirish (haqiqiy interyerlar)

Hozir binolar faqat tashqi qobiq. Kerakli narsa: eshikka yaqinlashganda **"Kirish"** tugmasi chiqadi, bosganda qisqa qorayish (fade) va **haqiqiy 3D ichki makon** yuklanadi. Chiqishda tashqariga, o'sha eshik oldiga qaytasan. Interyerlar alohida sahna sifatida kerak bo'lganda yuklanadi (GTA'dagidek), shu bilan unumdorlik saqlanadi.

Birinchi to'plam (har biri to'liq, jihozlangan, yorug'ligi bilan):
1. **Kvartira (o'yinchining uyi):** yo'lak, mehmonxona (divan, TV, gilam), oshxona (plita, muzlatgich, stol), yotoqxona (karavot: **uxlash** ishlaydi), hammom. Divanga o'tirish, TV yoqish, chiroqni yoqish va o'chirish.
2. **Ko'p qavatli uy podyezdi:** zinapoya, **lift** (tugma bosiladi, qavat tanlanadi), yo'lak, kvartira eshiklari (o'yinchinikigina ochiladi).
3. **"Oqshom" kafesi:** stollar, stullarga **o'tirish** (juftlik qarama-qarshi o'tiradi), bar, ofitsiant NPC, iliq yorug'lik, fon musiqasi; ovqat buyurish (pul bilan, ochlik kamayadi).
4. **Savdo markazi ("Navro'z"):** avtomatik eshik, 2 qavat, eskalator yoki lift, 3–4 do'kon (kiyim do'koni ishlaydi: kiyim almashtirish), food-court.
5. **Ofis binosi lobbisi:** resepshn, lift, bitta ofis qavati (keyinchalik ish missiyalari uchun).

Qoidalar:
- Kirib bo'lmaydigan binoga "kirish" yozuvini qo'yma.
- Ichkarida tovush boshqacha bo'ladi (ko'cha shovqini pasayadi).
- Multiplayer: ikkalamiz bitta interyerga kira olamiz va bir-birimizni ko'ramiz.

---

## 6. Qo'shimcha sayqal (shu bosqich davomida)

- **Binolar oddiy quti bo'lib ko'rinmasin:** fasadda chuqurlik (parallax yoki haqiqiy chiqiqlar), balkonlar, konditsionerlar, birinchi qavatda do'kon vitrinalari va ichi ko'rinadigan oynalar (interior mapping shader), tom ustida jihozlar. Materiallar: beton, shisha, metall, g'isht, tosh (PBR teksturalar).
- **Ko'cha jihozlari:** chiqindi qutilari, bekatlar, yo'l belgilari, ko'cha nomlari (o'zbekcha), velosiped turargohi, gul tuvaklari.
- **Bloom va to'yinganlikni haddan oshirma:** tabiiy ko'rinsin.
- **Ovoz:** qushlar (kunduzi), shamol, transport shovqini, qadam tovushi (yer turiga qarab), odamlar g'o'ng'irlashi, yomg'ir. Ichkarida va tashqarida ovoz boshqacha.
- **UI:** pauza menyusi, sozlamalar (grafika, ovoz, kamera sezgirligi), o'zaro ta'sir yozuvlari ("Kirish", "O'tirish", "Mashinaga o'tirish"). Hammasi o'zbek tilida.

---

## 7. Bajarish tartibi

1. **Personaj tanlash** ekrani (kichik, tez)
2. **Birga o'ynash**: taklif, xabar, 2 kishilik sinxronizatsiya (eng muhimi)
3. **Realistik daraxtlar** va yer qoplami
4. **Yo'l harakati va piyodalar**
5. **Interyerlar** (avval kvartira va kafe, keyin podyezd va lift, keyin savdo markazi va ofis)
6. Sayqal (6-bo'lim)

Har bir qadamdan oldin 5–10 qatorlik reja yoz, men "ha" desam bajar. Har bir qadamdan keyin skrinshot bilan hisobot ber.
