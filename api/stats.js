// Foydalanish statistikasi: faqat sonlar saqlanadi (ism, matn yoki shaxsiy ma'lumot yo'q).
// Bepul ochiq hisoblagich xizmati ishlatiladi: abacus.jasoncameron.dev
const NS = 'wlab-mshokirov';
const BASE = 'https://abacus.jasoncameron.dev';
const EV = ['new', 'day', 'c1', 'c2', 'c3', 'c4'];
// Xizmat 3 belgidan qisqa nomni qabul qilmaydi, shuning uchun c1 → chk1
const K = e => (e[0] === 'c' ? 'chk' + e.slice(1) : e);
const day = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(d).replace(/-/g, '');

async function get(key, n = 0) {
  try {
    const r = await fetch(`${BASE}/get/${NS}/${key}`, { signal: AbortSignal.timeout(6000) });
    if (r.status === 429 && n < 3) { await new Promise(t => setTimeout(t, 800)); return get(key, n + 1); }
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
    await Promise.all(list.flatMap(e => [hit(K(e)), hit(`${K(e)}-${d}`)]));
    return res.status(200).json({ ok: true });
  }
  // GET: jami va oxirgi 14 kun
  const days = [...Array(14)].map((_, i) => day(new Date(Date.now() - i * 864e5)));
  // Xizmat bir vaqtda ko'p so'rovni rad etadi, shuning uchun 8 tadan navbat bilan so'raymiz
  const keys = [...EV.map(K), ...days.flatMap(d => EV.map(e => `${K(e)}-${d}`))];
  const vals = [];
  for (let i = 0; i < keys.length; i += 8) vals.push(...await Promise.all(keys.slice(i, i + 8).map(get)));
  const tot = vals.slice(0, EV.length);
  const per = days.map((_, i) => vals.slice(EV.length * (i + 1), EV.length * (i + 2)));
  const total = Object.fromEntries(EV.map((e, i) => [e, tot[i]]));
  const daily = days.map((d, i) => ({ date: d, ...Object.fromEntries(EV.map((e, j) => [e, per[i][j]])) }));
  res.status(200).json({ total, daily });
}
