# Writing Lab — Teacher Mukhammadkhuja Shokirov

IELTS Writing Task 1 / Task 2 va boshlovchilar uchun gap tekshiruvchi sayt.
Feedbackni Google Gemini (bepul tarif) tayyorlaydi. Talabalarga Claude yoki boshqa hisob kerak emas.

## Papkada nima bor

- `index.html` — saytning o'zi (dizayn, Task 1, Task 2, Gap tekshirish)
- `api/check.js` — server qismi: matnni Gemini'ga yuboradi va javobni qaytaradi. API kalit shu yerda yashirin turadi, talabalar uni ko'rmaydi.
- `package.json` — Vercel uchun kerakli kichik fayl

## 1-qadam. Bepul Gemini API kalitini olish

1. https://aistudio.google.com/apikey saytiga Google hisobingiz bilan kiring.
2. **Create API key** tugmasini bosing.
3. Chiqqan kalitni nusxalab oling (`AIza...` bilan boshlanadi). Uni hech kimga bermang va chatga yozmang.

Billing (karta) ulamang: ulanmasa, hisob bepul tarifda qoladi va pul yechilmaydi.

## 2-qadam. GitHub'ga yuklash

1. https://github.com saytida **New repository** → nomi `writing-lab` → **Create**.
2. **uploading an existing file** havolasini bosing.
3. Shu papkadagi hamma narsani (`index.html`, `package.json`, `README.md` va `api` papkasini) sudrab tashlang → **Commit changes**.

## 3-qadam. Vercel'da ishga tushirish

1. https://vercel.com → **Add New… → Project** → `writing-lab` repozitoriyasini **Import** qiling.
2. **Environment Variables** bo'limida qo'shing:
   - Name: `GEMINI_API_KEY`
   - Value: 1-qadamda olgan kalitingiz
3. **Deploy** tugmasini bosing. Bir daqiqadan keyin `writing-lab-....vercel.app` havolasi tayyor bo'ladi — shuni talabalarga yuborasiz.

Keyinroq faylni o'zgartirib GitHub'ga qayta yuklasangiz, Vercel saytni o'zi yangilaydi.

## O'z kompyuteringizda sinab ko'rish (ixtiyoriy)

```
npm i -g vercel
vercel dev
```
Birinchi marta `vercel dev` kalitni so'raydi yoki Vercel'dagi sozlamani tortib oladi. Keyin http://localhost:3000 ni oching.

## Bilish kerak bo'lgan narsalar

- **Bepul tarif limiti.** Gemini bepul tarifda daqiqasiga va kuniga so'rovlar soni cheklangan, limit butun sayt uchun bitta. Juda ko'p talaba bir vaqtda bossa, "So'rovlar ko'p, biroz kuting" xabari chiqadi. Limitlarni https://aistudio.google.com/rate-limit sahifasida ko'rasiz.
- **Maxfiylik.** Bepul tarifda Google yuborilgan matnlardan o'z mahsulotlarini yaxshilash uchun foydalanishi mumkin. Talabalarga inshoga shaxsiy ma'lumot yozmaslikni ayting.
- **Model nomi.** Sayt avval `gemini-3.8-flash`, ishlamasa `gemini-3.5-flash`, keyin `gemini-2.5-flash` modelini sinaydi. Google model nomlarini o'zgartirsa, Vercel'da `GEMINI_MODEL` o'zgaruvchisini qo'shib, yangi nomni yozing (bir nechtasini vergul bilan yozish mumkin).
- **Logo.** Hozir `index.html` ichida "WL" belgisi chizilgan. O'z logotipingizni qo'ymoqchi bo'lsangiz, rasmni Claude'ga yuboring — almashtirib beradi.
