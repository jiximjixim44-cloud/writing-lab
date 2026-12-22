// Writing Lab — uyga vazifani ustozning Telegram'iga yuborish.
// Vercel sozlamalarida kerak: TELEGRAM_BOT_TOKEN (BotFather bergan kalit) va TELEGRAM_CHAT_ID (ustozning chat raqami).

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const wc = t => (String(t).trim().match(/\S+/g) || []).length;

// Telegram bitta xabarga 4096 belgigacha oladi: uzun matnni bo'laklarga bo'lamiz
function chunks(text, size = 3800) {
  const out = [];
  let rest = text;
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\s+/, '');
  }
  if (rest) out.push(rest);
  return out;
}

async function send(token, chat, text) {
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true })
  });
  if (!r.ok) throw Object.assign(new Error('telegram ' + r.status), { detail: (await r.text()).slice(0, 200) });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return res.status(500).json({ code: 'not_setup', error: 'Telegram sozlanmagan' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const first = clean(b.first, 40), last = clean(b.last, 40), group = clean(b.group, 40);
    const task = b.task === 1 ? 1 : 2;
    const q = String(b.q || '').trim().slice(0, 2000);
    const text = String(b.text || '').trim().slice(0, 12000);
    if (!first || !last) return res.status(400).json({ code: 'no_name', error: 'Ism va familiya kerak' });
    if (wc(text) < 20) return res.status(400).json({ code: 'short', error: 'Matn juda qisqa' });

    const now = new Date().toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const fb = b.feedback && typeof b.feedback === 'object' ? b.feedback : null;
    let head = `📝 <b>Yangi uyga vazifa — Task ${task}</b>\n` +
      `👤 <b>${esc(first)} ${esc(last)}</b>${group ? ' · ' + esc(group) : ''}\n` +
      `🕒 ${esc(now)} · ${wc(text)} so'z\n`;
    if (q) head += `\n<b>Savol:</b>\n<i>${esc(q)}</i>\n`;
    if (fb) head += `\n🤖 AI tekshiruvi: grammatika — ${Number(fb.g) || 0}, lug'at — ${Number(fb.v) || 0} ta xato` + (fb.summary ? `\n${esc(String(fb.summary).slice(0, 500))}` : '') + '\n';

    const parts = chunks(text, 3000);
    const firstMsg = head + `\n<b>Javob${parts.length > 1 ? ' (1/' + parts.length + ')' : ''}:</b>\n${esc(parts[0])}`;
    if (firstMsg.length <= 4000) await send(token, chat, firstMsg);
    else { await send(token, chat, head.slice(0, 4000)); await send(token, chat, `<b>Javob${parts.length > 1 ? ' (1/' + parts.length + ')' : ''}:</b>\n${esc(parts[0])}`); }
    for (let i = 1; i < parts.length; i++) await send(token, chat, `<b>${esc(first)} ${esc(last)} — davomi (${i + 1}/${parts.length}):</b>\n${esc(parts[i])}`);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e.message, e.detail || '');
    res.status(502).json({ code: 'error', error: e.message, detail: e.detail || '' });
  }
}
