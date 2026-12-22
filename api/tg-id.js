// Ustozning Telegram chat raqamini topish uchun yordamchi sahifa.
// Faqat TELEGRAM_CHAT_ID hali qo'yilmagan paytda ishlaydi, keyin o'z-o'zidan yopiladi.
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const page = body => `<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Telegram sozlash</title><body style="font:17px/1.6 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px">${body}</body>`;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (process.env.TELEGRAM_CHAT_ID) return res.status(200).send(page('<h2>✅ Telegram sozlangan</h2><p>Uyga vazifalar sizning Telegram\'ingizga keladi. Bu sahifa endi yopiq.</p>'));
  if (!token) return res.status(200).send(page('<h2>1-qadam qolgan</h2><p>Vercel\'da <b>TELEGRAM_BOT_TOKEN</b> hali qo\'shilmagan. Uni qo\'shib, saytni qayta yoqing (Redeploy).</p>'));
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
    const d = await r.json();
    if (!d.ok) return res.status(200).send(page('<h2>Kalit noto\'g\'ri</h2><p>TELEGRAM_BOT_TOKEN ni BotFather bergan kalit bilan solishtirib tekshiring.</p>'));
    const seen = new Map();
    for (const u of d.result || []) {
      const c = u.message?.chat || u.my_chat_member?.chat;
      if (c && c.type === 'private') seen.set(c.id, [c.first_name, c.last_name].filter(Boolean).join(' ') + (c.username ? ' (@' + c.username + ')' : ''));
    }
    if (!seen.size) return res.status(200).send(page('<h2>Botga hali xabar yozilmagan</h2><p>Telegram\'da botingizni oching, <b>Start</b> tugmasini bosing va "salom" deb yozing. Keyin shu sahifani yangilang.</p>'));
    const rows = [...seen].map(([id, name]) => `<li><b>${esc(name)}</b> — chat raqami: <code style="font-size:20px;background:#eee;padding:2px 8px;border-radius:6px">${esc(id)}</code></li>`).join('');
    res.status(200).send(page(`<h2>Chat raqamingiz topildi</h2><ul>${rows}</ul><p>O'zingizning ismingiz yonidagi raqamni nusxalab, Vercel'da <b>TELEGRAM_CHAT_ID</b> nomi bilan qo'shing va saytni qayta yoqing (Redeploy).</p>`));
  } catch (e) {
    res.status(200).send(page('<h2>Xatolik</h2><p>Telegram bilan bog\'lanib bo\'lmadi. Bir daqiqadan keyin qayta urinib ko\'ring.</p>'));
  }
}
