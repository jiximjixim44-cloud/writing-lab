// Writing Lab — server qismi. Gemini API kaliti faqat shu yerda (Vercel sozlamalarida) saqlanadi.
const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.8-flash,gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite')
  .split(',').map(s => s.trim()).filter(Boolean);
// Oddiy gap uchun eng tez model birinchi
const SENT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', ...MODELS];

import { essayPrompt, sentPrompt } from '../prompts.js';
import { classCode, logUse, norm, clean } from './_db.js';

const wc = t => (String(t).trim().match(/\S+/g) || []).length;

// Tezlik: Gemini 3 modellarida "o'ylash" darajasini pasaytiramiz (standart MEDIUM sekin)
function thinking(model, level) {
  if (model.startsWith('gemini-2.5')) return { thinkingBudget: level === 'minimal' ? 0 : 512 };
  return { thinkingLevel: level };
}

async function callGemini(prompt, image, level = 'low', models = MODELS, signal) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { const e = new Error('no key'); e.code = 'no_key'; throw e; }
  const parts = [{ text: prompt }];
  if (image) parts.push({ inline_data: { mime_type: 'image/jpeg', data: image } });
  let last; const tried = [];
  for (const model of models) {
    for (const think of [thinking(model, level), null]) {
      const gen = { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 3000 };
      if (think) gen.thinkingConfig = think;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: gen }),
        signal
      });
      if (r.ok) {
        const d = await r.json();
        const text = (d.candidates?.[0]?.content?.parts || []).filter(x => !x.thought).map(x => x.text || '').join('');
        const m = text.match(/\{[\s\S]*\}/);
        return JSON.parse(m ? m[0] : text);
      }
      last = { status: r.status, model, body: await r.text() }; tried.push(model + ':' + r.status);
      // 400: sozlama mos kelmadi -> shu modelni thinkingConfig'siz qayta urinamiz
      if (r.status !== 400) break;
    }
    // 404 = model nomi eskirgan, 429 = limit, 5xx = band: keyingi modelga o'tamiz
    if (![400, 404, 429, 500, 503].includes(last.status)) break;
  }
  const e = new Error('gemini ' + last?.status);
  e.code = tried.some(t => t.endsWith(':429')) && tried.every(t => /:(429|404)$/.test(t)) ? 'rate_limited' : 'error';
  e.detail = tried.join(', ') + ' | ' + (last?.body || '').slice(0, 200);
  throw e;
}

// Poyga: bir vaqtda ikki model guruhiga yuboramiz, qaysi biri birinchi javob bersa o'sha olinadi.
// Har bir modelning tekin limiti alohida, shuning uchun bu limitni ikki baravar tez tugatmaydi.
async function race(prompt, image, level, groups) {
  const ctrls = groups.map(() => new AbortController());
  const runs = groups.map((g, i) => callGemini(prompt, image, level, g, ctrls[i].signal).then(v => {
    ctrls.forEach((c, j) => { if (j !== i) c.abort(); });
    return v;
  }));
  try { return await Promise.any(runs); }
  catch (agg) {
    const errs = (agg.errors || []).filter(e => e && e.name !== 'AbortError');
    const limited = errs.length && errs.every(e => e.code === 'rate_limited');
    const e = new Error('gemini');
    e.code = limited ? 'rate_limited' : (errs[0]?.code || 'error');
    e.detail = errs.map(x => x.detail || x.message).join(' || ');
    throw e;
  }
}
const FAST = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const STRONG = MODELS.filter(m => !FAST.includes(m));

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const lang = b.lang === 'en' ? 'en' : 'uz';
    const text = String(b.text || '').slice(0, 12000);
    if (!text.trim()) return res.status(400).json({ code: 'empty', error: 'empty' });
    if (wc(text) > 1000) return res.status(400).json({ code: 'too_long', error: 'too long' });
    // Sinf kodi qo'yilgan bo'lsa, faqat kirgan o'quvchilar tekshira oladi
    const name = clean(b.name);
    const code = await classCode().catch(() => null);
    if (code && (norm(b.code) !== norm(code) || !name)) return res.status(401).json({ code: 'need_login', error: 'Kirish kerak' });
    let out;
    if (b.kind === 'sentence') {
      out = await race(sentPrompt(text.slice(0, 1500), lang), null, 'minimal', [FAST, STRONG]);
    } else {
      const task = b.task === 1 ? 1 : 2;
      const image = task === 1 && typeof b.image === 'string' && b.image.length < 4_000_000 ? b.image : null;
      out = await race(essayPrompt(task, String(b.q || '').slice(0, 2000), text, lang, !!image), image, process.env.THINKING || 'minimal', [STRONG, FAST]);
    }
    // Ustoz statistikasi uchun yozib qo'yamiz (xato bo'lsa ham o'quvchiga javob boraveradi)
    try {
      await logUse({ t: Date.now(), name: name || 'Nomsiz', kind: b.kind === 'sentence' ? 'gap' : 'task' + (b.task === 1 ? 1 : 2),
        words: wc(text), q: String(b.q || '').slice(0, 300), text: text.slice(0, 4000),
        g: out?.grammar?.length ?? out?.sentences?.reduce?.((s, x) => s + (x.mistakes?.length || 0), 0) ?? 0, v: out?.vocabulary?.length ?? 0 });
    } catch (e) { console.error('log', e.message); }
    res.status(200).json(out);
  } catch (e) {
    console.error(e.message, e.detail || '');
    res.status(e.code === 'rate_limited' ? 429 : e.code === 'no_key' ? 500 : 502).json({ code: e.code || 'error', error: e.message, detail: e.detail || String(e.message) });
  }
}
