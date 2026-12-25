// Foydalanish statistikasi: faqat sonlar saqlanadi (ism, matn yoki shaxsiy ma'lumot yo'q).
// Bepul ochiq hisoblagich xizmati ishlatiladi: abacus.jasoncameron.dev
const NS = 'wlab-mshokirov';
const BASE = 'https://abacus.jasoncameron.dev';
const EV = ['new', 'day', 'c1', 'c2', 'c3', 'c4'];
const day = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(d).replace(/-/g, '');

async function get(key) {
  try {
    const r = await fetch(`${BASE}/get/${NS}/${key}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return 0;
    return (await r.json()).value || 0;
  } catch { return 0; }
}
async function hit(key) {
  try { await fetch(`${BASE}/hit/${NS}/${key}`, { signal: AbortSignal.timeout(6000) }); } catch {}
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'POST') {
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
    const list = [].concat(b?.e || []).filter(e => EV.includes(e)).slice(0, 3);
    const d = day();
    await Promise.all(list.flatMap(e => [hit(e), hit(`${e}-${d}`)]));
    return res.status(200).json({ ok: true });
  }
  // GET: jami va oxirgi 14 kun
  const days = [...Array(14)].map((_, i) => day(new Date(Date.now() - i * 864e5)));
  const [tot, per] = await Promise.all([
    Promise.all(EV.map(get)),
    Promise.all(days.map(d => Promise.all(EV.map(e => get(`${e}-${d}`)))))
  ]);
  const total = Object.fromEntries(EV.map((e, i) => [e, tot[i]]));
  const daily = days.map((d, i) => ({ date: d, ...Object.fromEntries(EV.map((e, j) => [e, per[i][j]])) }));
  res.status(200).json({ total, daily });
}
