# Uy hayoti: sinov natijalari (5-topshiriq)

Barcha skrinshotlar avtomatik sinovlardan (headless Chrome, haqiqiy o'yin kodi, lokal dev server —
`tests/dev_server.py`, xotiradagi baza). Har harakat haqiqiy tugma yoki ❤ menyusi orqali bajarilgan.

| Papka | Nima |
|---|---|
| `3-uy-hayoti/` | divan (o'tirish, yonboshlab yotish), TV, chiroq va parda, shkaf (kurtka), ko'zgu kamerasi, muzlatgich, pishirish mini-o'yini, stolda ovqat va choy, balkon, ertalab |
| `4-juftlik/` | bag'riga bosib o'tirish, birga kino, gul sovg'asi (stolda), selfi (ramkada), birga pishirish, birga uxlash |
| `5-bezash/` | bezash rejimi: tanlash, sudrab ko'chirish, katalogdan gul sotib olish |
| `6-sifat/` | mehmonxona 1080p (Yuqori), tor hammomda kamera |
| `7-yakuniy-sinov/` | ikki akkaunt bilan boshidan oxirigacha (pastda) |

## 7. Yakuniy sinov (`tests/sim/uy_yakuniy.mjs`)

Ali — Telegram Desktop (1280×720), Malika — Android telefon (430×860).

| Bosqich | Natija |
|---|---|
| Taklif | Ali messenjerda "Birga o'ynash" → Mini App sozlanmagan (`link: null`) → o'yin shu oynada ochildi (`webview`), bot ikkalasiga web_app tugmali xabar yubordi (43, 42) |
| Mini App havolasi | Malika o'yinni t.me havolasidagidek ochdi: imzolangan initData ichida `start_param=room_…`, URL'da `?room=` YO'Q — xonaga "invitee" bo'lib kirdi |
| Uyda paydo bo'lish | ikkalasi bitta uyda (Alining, id 1), bir-biriga qarab — `1-uyda-paydo-bolish` |
| Shkaf | Malika kurtka rangini almashtirdi → Ali darhol ko'rdi (`[1, 14]`) — `2-shkaf-sherik-kurtkasi-korinadi` |
| Divan va kino | Malika divanda yotdi, Ali o'tirdi, "Birga kino" → ikkala ekranda chiroq pasaydi, TV kino kanali — `3-divanda-yotish-birga-kino` |
| Oshxona | birga lag'mon pishirildi, ikkalasi stulda ovqatlandi (to'qlik 100) — `4-oshxonada-birga-ovqat` |
| Balkon | birga quyosh botishini tomosha qilish — `5-balkon-quyosh-botishi` |
| Ko'chaga chiqib qaytish | kvartira → yo'lak → lift → 1-qavat → ko'cha (`inside: null`), keyin podyezd → lift → 5-qavat → kvartiraga yurib kirdi — `6a`, `6b` |
| Birga uxlash | karavotda yonma-yon → "Birga uxlash" → ikkalasida 07:00, energiya 100 — `7a`, `7b`, `7c` |
| Konsol xatolari | 0 (ikkala sahifada) |
