# Vizual realizm: oldin va keyin

Bir xil 4 nuqta (bir xil soat, joy va yo'nalish), RTX 3050 Ti Laptop, headless Chrome, 1280×720.
`oldin/` — 4-topshiriqdan oldin, `keyin/` — Ultra, `keyin_telefon/` — O'rta, 390×844.
Pozalar: `poza/` (idle, yurish, yugurish; `*_oldin` bilan).

| Nuqta | Soat | Oldin | Keyin (Ultra) | Telefon (O'rta) |
|---|---|---|---|---|
| Bulvar shomda | 18:42 | `oldin/bulvar_shom.jpg` | `keyin/bulvar_shom.jpg` | `keyin_telefon/bulvar_shom.jpg` |
| Neon ko'cha tunda | 22:30 | `oldin/neon_tun.jpg` | `keyin/neon_tun.jpg` | `keyin_telefon/neon_tun.jpg` |
| Park kunduzi | 12:30 | `oldin/park_kun.jpg` | `keyin/park_kun.jpg` | `keyin_telefon/park_kun.jpg` |
| Personaj yaqindan | 17:12 | `oldin/personaj_yaqin.jpg` | `keyin/personaj_yaqin.jpg` | `keyin_telefon/personaj_yaqin.jpg` |

## Unumdorlik (FPS / draw call / uchburchak)

| Nuqta | Oldin, Ultra | Keyin, Ultra (barcha effektlar, `?q=ultra`) | Keyin, telefon O'rta 390×844 |
|---|---|---|---|
| Bulvar shomda | 73 / 293 / 422k | 37 / 337 / 632k | 136 / 201 / 326k |
| Neon ko'cha tunda | 144 / 181 / 265k | 58 / 220 / 327k | 144 / 132 / 193k |
| Park kunduzi | 53 / 282 / 655k | 35 / 325 / 849k | 116 / 188 / 376k |
| Personaj yaqindan | 78 / 249 / 424k | 45 / 285 / 573k | 101 / 166 / 287k |

Halol xulosa:
- **Ultra barcha effektlar bilan 60 FPS ga yetmaydi** (shu noutbukda 35–58). Narx: N8AO ~4 ms, DOF ~3 ms,
  PBR fasad + modellar ~2 ms. Shuning uchun Ultra'da FPS 55 dan past tushsa avval DOF, keyin AO avtomatik
  o'chiriladi (`core/adaptive.js`). Avto rejimda (bu kompyuter "Yuqori"ni tanlaydi) 59–74 FPS.
- **Telefon O'rta**: kompyuterda telefon o'lchamida 100–144 FPS (ekran tezligi chegarasi), draw call 132–201.
  Haqiqiy Redmi Note 10 da o'lchanmagan — buni haqiqiy telefonda tekshirish kerak.
- Draw call byudjeti (≤150) va uchburchak (≤300k) Ultra/Yuqori'da avvaldan oshgan edi, endi ko'proq oshdi.
