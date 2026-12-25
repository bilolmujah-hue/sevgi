# SEVGI SHAHRI: A3 — o'yinni namuna rasmlarga o'xshatish

Namuna rasmlar: `C:\Users\User\Desktop\A3`. O'yinning ko'rinishi **shu rasmlarga iloji boricha yaqin** bo'lsin. Boshqa uslub o'ylab topma.

## 1. Boshlash

1. `git status`, `git log -10` va `PROGRESS.md` ni o'qi. Ish `3d-mukammal` branch'ida. Commit qilinmagan tayyor ish bo'lsa, tekshirib commit qil. Hech narsani o'chirib noldan boshlama.
2. `REALISTIK_ODAMLAR_PROMPT.md` va `3D_MUKAMMAL_PROMPT.md` ni o'qi: texnik talablar va "buzilmasligi shart" ro'yxati amalda qoladi. Farq bo'lsa, **shu fayl ustun**.
3. A3 papkasidagi **har bir rasmni ochib ko'r**. Siqilgan nusxasini `game/docs/3d/namuna/` ga qo'y. Har rasm uchun `NAMUNA.md` ga yoz: ranglar, yorug'lik, kiyim, materiallar, narsalar, kamera.
4. Rasmlar faqat **namuna**. Ularni o'yinda fon, tekis surat yoki odam o'rniga qo'yma: hammasi haqiqiy 3D bo'lsin.

## 2. Personajlar

Rocketbox modellari qoladi (yuzi va harakatlari yaxshi chiqdi), lekin ko'rinishi namunadagi juftlikka o'tkaziladi.

**Yigit.** Eng yaqin asos: `Male_Adult_02` (sviter va qora shimi bor).
- To'q ko'k trikotaj sviter: dumaloq yoqa, yoqa, yeng va etakda rezinka to'qima.
- Qora jinsi, qora bog'ichli botinka.
- Qisqa, to'lqinli qora soch, orqasi va yonlari kalta. Uzun sochini qisqartir yoki `Male_Adult_08` / `Male_Adult_20` boshidan foydalan.
- Jigarrang ko'z, yengil soqol soyasi, tabiiy qora mo'ylov. Mo'ylov teksturada va mayda soch kartalarida bo'lsin, qora to'rtburchak emas. Uni o'chirish mumkin bo'lsin.

**Qiz.** Eng yaqin asoslar: `Female_Adult_17` (yosh yuz, sochi tugun qilib yig'ilgan) va `Female_Adult_02` (sviter va yubkali tana).
- Mis-qizil soch, baland tugun, yuz yonida ikki tomonda ingichka tolalar.
- Jigarrang ko'z, yengil sepkil, mayin tabassum.
- Pushti-atirgul rang sviter, xuddi shunday rezinka to'qimali.
- To'q olcha rang plisse yubka, tizzadan pastgacha. Yubka haqiqiy mesh: taxlari geometriya va normal xaritada. Yurganda tebransin (yubka suyaklari yoki yengil spring), oyoq ichidan chiqmasin, o'tirganda to'g'ri buklansin.
- Oq krossovka.

**Kiyim to'plamlari** rasmidagi 6 ta obraz shkafga tushadi: har jinsga 3 ta. Kiyim almashganda yuz va soch o'zgarmaydi.

**A2 dan qolgan xatolarni ham tuzat:**
- Quchoqlashda qizning qo'li singandek bukilgan, yuzlar bir-biriga kirib ketgan.
- Divanda qo'llar tizzada qotib turibdi.
- Ko'z atrofi qizg'ish va qoraygan.
- Ko'k ko'ylakda bulutsimon dog'lar: normal, siqish yoki soya xatosi. Sababini topib, yangi kiyimda takrorlama.

Yurishda ikkalasi yengil jilmaysin, vaqti-vaqti bilan bir-biriga qarasin, qo'l ushlashi namunadagidek tabiiy bo'lsin.

## 3. Chinor va ko'katlar

Hozirgi uzoqdagi daraxtlar yashil bo'tqaga o'xshaydi. Bu eng katta nuqson.

- **Tana:** chinorga xos och krem, kulrang-yashil va jigarrang dog'li, ko'chib turgan po'stloq. Yo'g'on tana, pastda ildiz bo'rtmalari, ikki-uchga ayrilgan keng shoxlar.
- **Barg:** panjasimon, tomirlari ko'rinadi, quyoshga qarshi tomondan sarg'ish-yashil yorishadi. Dumaloq tikanli mevalari osilib turadi.
- **Uzoqdagi daraxt:** yangi impostor, kamida 1024 px, barg siluetlari aniq. Mipmap'da alpha saqlansin, chekkasi erib ketgan dog'ga aylanmasin. LOD almashishi ko'zga tashlanmasin.
- Tagida o't, tushgan barglar, butalar, gulli tuvaklar. Yo'lakda daraxt atrofida panjara.
- Ildiz kesimi rasmi faqat ildiz bo'rtmasi shakli uchun. Yer ostini o'yinda qurma.

## 4. Ko'cha: asosiy namuna kadr

Ikki rasmni o'yinda qayta qur: **quyosh botishida qo'l ushlab sayr** va **sariq taksi yonida yurish**.

- G'isht bino: chuqur derazalar, tosh tokcha, ba'zi derazalar arkali, ichida kafe va iliq lampalar ko'rinadi.
- Yo'lak: archasimon terilgan tosh, choklari va mayda notekisligi bilan.
- Skameyka: yog'och taxta va cho'yan yonlar. Klassik fonar, tosh tuvakda oq va pushti gullar, qirqilgan buta qatori.
- Ko'cha oxirida Toshkent teleminorasi va moviy gumbazli peshtoq: uzoqdan ko'rinadigan 3D siluet.
- Sariq taksi va boshqa mashinalar: yumaloq kuzov, shaffof oyna, shaklli fara, disk. Hozirgi quti mashinalar almashadi. Brend belgisi bo'lmasin. Aniq ochiq litsenziyali model top yoki Blender'da yasa.
- Avtobus va do'konlar ham shu darajaga keltirilsin, bo'sh vitrina qolmasin.

**Yorug'lik:** past, oltinrang quyosh; barglar orasidan yo'lakka tushgan dog'-dog' soya; soch va yelka chetida iliq chiziq; uzoqda yengil tuman; osmon sarg'ish-pushti. Yuz soyada qorayib ketmasin.

Park uchun tumanli tong rasmi namuna: daraxtlar orasidan nurlar, yumshoq havo.

## 5. Tartib

1. **Birinchi:** bitta ko'cha bo'lagi (~60 m), juftlik, 5–6 ta chinor, bitta taksi, kechki yorug'lik.
2. Namuna rasm bilan **bir xil kamera va kadrda** skrinshot ol, ikkisini yonma-yon qo'yib o'zing och. Eng katta 5 ta farqni yoz, tuzat, qayta ol. Kamida 4 aylana.
3. Quyidagi kadrlarni `game/docs/3d/A3/` ga namunasi bilan yonma-yon saqla:
   - yigit yuzi, qiz yuzi;
   - ikkalasi to'liq bo'y: old, yon, orqa;
   - quyosh botishida qo'l ushlab yurish;
   - taksi yonida yurish;
   - chinor pastdan yuqoriga va butunicha;
   - quchoqlash va divan.
4. **Shu yerda to'xta va menga ko'rsat.** Men "ma'qul" desam, shu sifatni butun shaharga, parkka, piyodalarga va uyga yoy, keyin `3D_MUKAMMAL_PROMPT.md` dagi qolgan bosqichlarni bajar.

**Mezon:** kichraytirilgan skrinshot namuna rasm bilan yonma-yon turganda joy, odamlar, kiyim va kayfiyat bir xil ekani darrov bilinsin. Yetmagan joyini yashirma, ochiq yoz.

## 6. Tezlik

- Kompyuter (RTX 3050, 1080p, Yuqori): 60 FPS maqsad, 45 dan past bo'lmasin.
- Telefon: 30+ FPS. Telefon uchun alohida yengil tekstura, daraxt va soya. Kompyuter chiroyi telefon hisobiga bo'lmasin, telefon ham kompyuterni cheklab qo'ymasin.
- Bir xil narsa instancing bilan chizilsin. Faqat ko'rinadigan narsa yuklansin.

## 7. Noutbuk qotmasin

- Bir vaqtda faqat bitta og'ir ish: Blender, brauzer yoki build. Parallel agent ishlatma.
- Blender faqat `--background`, bittadan model.
- Bitta brauzer, bitta sahifa. Kadr olingach yop.
- Har og'ir ishdan oldin bo'sh xotirani tekshir: 3 GB dan kam bo'lsa, boshlama va menga ayt.
- O'zing ochgan server va jarayonlarni yop.
- Har kichik qadamdan keyin commit qil va `PROGRESS.md` ga keyingi qadamni yoz: suhbat tozalansa ham ish davom etsin.

## 8. Qoidalar

- `main` ga push va deploy qilma.
- Taklif, sinxronizatsiya, server puli, sherik roziligi va testlar buzilmasin.
- Har yangi asset litsenziyasi `ASSETS_LICENSES.md` ga yozilsin.
- Dastur o'rnatish yoki qaytarib bo'lmaydigan ishdan boshqasini mendan so'rama, o'zing hal qil.
