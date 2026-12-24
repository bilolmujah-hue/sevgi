# SEVGI SHAHRI: A2 bosqich — haqiqiy odamga o'xshagan personajlar

A bosqich natijasini ko'rdim, **menga yoqmadi: odamlar realistik emas**. B bosqichga o'tma. Muammo kichik tuzatishda emas, modelning o'zida: MakeHuman terisi silliq plastmassa, kiyim tanaga bo'yalgandek, soch va mo'ylov qirqilgan qog'ozdek.

Shuning uchun **yigit, qiz va piyodalar modelini almashtiramiz**. A bosqichda yozilgan yaxshi narsalar qoladi: quchoqlash va qo'l ushlash (IK), ko'z yumish, sherikka qarash, ovqat, choy, qo'l silkitish.

## 1. Yangi model manbai

**Microsoft Rocketbox**: https://github.com/microsoft/Microsoft-Rocketbox — MIT litsenziya, fotosurat asosidagi teri, soch va kiyim teksturalari, tayyor suyaklar, yuz ifodalari va harakatlar.

Tekshirilgan ma'lumotlar:

- Modellar: `Assets/Avatars/Adults/Male_Adult_XX/` va `Female_Adult_XX/`. `Export/` ichida oddiy `.fbx` (~0.5 MB) va `_facial.fbx` (~2 MB) bor.
- `_facial.fbx` da yuz blendshape'lari bor: `AK_09_EyeBlinkLeft`, `AK_10_EyeBlinkRight` va boshqalar.
- `Textures/` da 2048×2048 TGA: `head` va `body` uchun color, normal, specular, yana `opacity_color` (soch va kiprik).
- **Diqqat:** tekstura prefiksi papka raqamiga doim ham teng emas. Masalan, `Male_Adult_08` ichidagi fayllar `m014_*`. Nomni taxmin qilma, papkadan o'qi.
- Harakatlar: `Assets/Animations/` da yurish, yugurish, to'xtash, turli turishlar, stulga o'tirish va turish, ichish, telefon, raqs, suhbat. Fayl nomi `f_` yoki `m_` bilan boshlanadi.
- Repo katta. Hammasini yuklama:

```
git clone --depth 1 --filter=blob:none --no-checkout https://github.com/microsoft/Microsoft-Rocketbox game/assets-src/rocketbox
```

Keyin faqat kerakli papkalarni `git sparse-checkout` bilan ol. `game/assets-src/rocketbox` ni `.gitignore` ga qo'sh. `ASSETS_LICENSES.md` ga MIT litsenziya matni va mualliflik yozuvini qo'sh.

## 2. Kimlar kerak

- **O'yinchi yigit va qiz:** men xabarda aytgan raqamlar. Aytmagan bo'lsam: `Male_Adult_08` va `Female_Adult_05`.
- **Tanlash uchun variantlar:** yigit 02, 06, 07, 08, 10, 11, 20; qiz 01, 02, 05, 06, 09, 14, 15. Avval faqat ikki asosiy modelni qil, qolganini men tasdiqlagandan keyin qo'sh.
- **Piyodalar:** shu variantlar va boshqa kattalar modellari. Kiyimidagi brend belgisi yoki logotip bo'lsa, teksturadan o'chir.

## 3. Texnik talablar

1. Blender (`--background`) orqali FBX → GLB. O'lcham metrda, oyoq yerda, yuz +Z tomonda. Suyak nomlari `Bip01`, o'yin `mixamorig` nomlarini kutadi: bitta joyda aniq moslash jadvali yoz. Barmoqlar ham harakatlansin.
2. O'yinchi: `_facial.fbx`, faqat kerakli ifodalar (ko'z yumish, qosh, tabassum, og'iz ochish) qoldiriladi. Piyoda: oddiy `.fbx` va soddalashtirilgan LOD.
3. Tekstura: kompyuterda yuz 2K, tana 2K; telefonda 1K. Siqilgan bo'lsin. Yonma-yon solishtir: siqish yuzni xiralashtirmasin.
4. **Teri:** to'g'ri rang fazosi (color — sRGB, normal va specular — linear). Specular xaritasini roughness'ga aylantir. Teri plastmassadek yaltiramasin, arzon subsurface (chekkada iliq yumshoq yorug'lik) qo'sh. Teriga **rang bo'yama**: hozirgi recolor shader'i fotoni buzadi. Teri tusi faqat ±10% oralig'ida o'zgarsin.
5. **Ko'z:** oynadek kichik yorug'lik nuqtasi va qovoq ostida yengil soya. Nigoh sherikka yoki oldinga qarasin.
6. **Soch va kiprik:** `opacity` kanali. Chekkasi arra tishidek bo'lmasin: alpha-to-coverage, hash yoki ikki o'tishli chizish. Qaysi usul tanlanganini yaqin kadrda isbotla.
7. **Kiyim:** normal xarita bilan burma va choklar ko'rinsin. Bitta rangga bo'yalgan tekis kiyim bo'lmasin.
8. Protsedural mo'ylov, soqol, soch, ko'ylak va yubkani o'yinchidan olib tashla. Standart holatda mo'ylov yo'q.
9. **Shkaf:** bu modellarda kiyim tana bilan birga. Shkaf "tayyor obraz" tanlashga o'tadi: shu jinsdagi boshqa Rocketbox tanasi va o'yinchining o'z boshi. Bosh va tana mesh yoki material bo'yicha ajraladimi, avval tekshir. Bo'yindagi chok ko'rinsa, bosh va tanani birga almashtir va menga ochiq ayt. Eski saqlangan avatarlar xatosiz ochilsin. Ishlamaydigan tugma qolmasin.

## 4. Yorug'lik ham shu bosqichda

Yaxshi model ham hozirgi kulrang, tekis yorug'likda sun'iy ko'rinadi. Kadrlarda odamlar yerda soyasiz turibdi.

1. Kunduzi aniq quyosh yo'nalishi, yerda personajning o'z soyasi va oyoq ostida kontakt soya bo'lsin. "O'rta" rejimda ham.
2. Yuzda yorug' va soya tomon ajralsin. Qora ham, oqarib ketgan ham bo'lmasin.
3. Kulrang parda taassurotini yo'qot: ekspozitsiya, kontrast va oq balansni real fotosurat bilan solishtirib sozla.

## 5. Kadrlarda ko'ringan boshqa xatolar

- `hug-1`, `kiss-1`: qizning yelkasida ko'ylak yirtilib, teri chiqib qolgan. Yangi modelda qo'l ko'tarilganda takrorlanmasin.
- `kiss-1`: yonoqdan emas, peshonadan o'pyapti. Lab yonoqqa tegsin.
- `uy-uxlash`: poyabzal va sumka bilan yotishibdi, qo'llar qotgan, adyol yo'q. Uxlaganda sumka yo'qolsin, ustida adyol bo'lsin (poyabzal ham shu bilan yopiladi), bir-biriga qarab tabiiy yotishsin, ko'zlar yumuq.
- `uy-bagriga`, `uy-ovqat`: sumka o'tirganda qo'lda qolib ketgan, stol ustida ovqat ko'rinmaydi.
- `qiz-ong`: yuzi, sochi va kiyimi bir xil qizil piyoda. Uzoqdagi odamlar rangli kegliga o'xshaydi: ularni haqiqiy personajdan olingan rasm (impostor) bilan almashtir.

## 6. Avval kichik namuna

Butun o'yinga ulashdan oldin **faqat ikki kishi bilan namuna** qil: bitta ko'cha joyi, bitta xona. Quyidagi 6 ta kadrni ol:

1. Yigit yuzi yaqindan.
2. Qiz yuzi yaqindan.
3. Ikkalasi to'liq bo'y bilan, ko'chada, kunduzi.
4. Ikkalasi qo'l ushlab yurmoqda.
5. Quchoqlash, yon tomondan.
6. Divanda birga, kechqurun.

Kompyuterda "Yuqori" rejim, 1920×1080. Har kadrni **o'zing ochib ko'r** va Rocketbox papkasidagi asl `.png` rasm bilan solishtir. Model asl rasmdan yomonroq ko'rinsa, material yoki yorug'lik noto'g'ri: tuzat va qayta ol. Kamida 3 marta yaxshilash aylanasini qil.

**Qabul mezoni:** yuzda teri teksturasi ko'rinadi, soch chekkasi yumshoq, kiyimda burma bor, oyoq ostida soya bor, tana hech qayerda yirtilmagan. "Bu MakeHuman'dan yaxshiroq" yetarli emas, asl Rocketbox rasmi darajasida bo'lsin.

**Namuna tayyor bo'lgach to'xta** va 6 ta kadrni `game/docs/3d/A2/` ga saqlab, menga ko'rsat. Men "ma'qul" demagunimcha piyodalar, shkaf va qolgan modellarga o'tma.

## 7. Noutbuk qotmasligi uchun

- Bir vaqtda bitta og'ir ish: Blender, brauzer va build birga ishlamasin. Parallel agent ishlatma.
- Bitta brauzer, bitta sahifa. Kadr olingach yop.
- Har og'ir ishdan oldin bo'sh xotirani tekshir. 3 GB dan kam bo'lsa, boshlama va menga ayt.
- O'zing ochgan server va jarayonlarni yop.
- Har kichik qadamdan keyin `3d-mukammal` branch'ida commit qil, `PROGRESS.md` ga keyingi qadamni yoz.
- `main` ga push va deploy qilma. Taklif, sinxronizatsiya, server puli va testlar buzilmasin.
