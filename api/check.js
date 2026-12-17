// Writing Lab — server qismi (Vercel Edge). Gemini API kaliti faqat Vercel sozlamalarida saqlanadi.
import { essayPrompt, essayPromptLines, sentPrompt } from '../prompts.js';

export const config = { runtime: 'edge' };

const env = k => (typeof process !== 'undefined' && process.env ? process.env[k] : undefined);
const MODELS = (env('GEMINI_MODEL') || 'gemini-3.8-flash,gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite')
  .split(',').map(s => s.trim()).filter(Boolean);
// Oddiy gap uchun eng tez model birinchi
const SENT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', ...MODELS];

const wc = t => (String(t).trim().match(/\S+/g) || []).length;
const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

// Tezlik: Gemini 3 modellarida "o'ylash"ni eng past darajaga qo'yamiz
const thinking = (model, level) => model.startsWith('gemini-2.5') ? { thinkingBudget: 0 } : { thinkingLevel: level };

// Modellarni navbat bilan sinaydi: 404 (eskirgan), 429 (limit), 5xx (band) bo'lsa keyingisiga o'tadi
async function gemini(prompt, image, { models, stream, jsonMode }) {
  const key = env('GEMINI_API_KEY');
  if (!key) throw Object.assign(new Error('no key'), { code: 'no_key' });
  const parts = [{ text: prompt }];
  if (image) parts.push({ inline_data: { mime_type: 'image/jpeg', data: image } });
  const tried = [];
  let lastBody = '';
  for (const model of models) {
    let status = 0;
    for (const think of [thinking(model, 'minimal'), null]) {
      const gen = { temperature: 0.2 };
      if (jsonMode) gen.responseMimeType = 'application/json';
      if (think) gen.thinkingConfig = think;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: gen })
      });
      if (r.ok) return r;
      status = r.status;
      lastBody = await r.text();
      tried.push(model + ':' + status);
      if (status !== 400) break; // 400 = sozlama mos kelmadi -> thinkingConfig'siz qayta
    }
    if (![400, 404, 429, 500, 503].includes(status)) break;
  }
  const limited = tried.some(t => t.endsWith(':429')) && tried.every(t => /:(429|404)$/.test(t));
  throw Object.assign(new Error('gemini'), { code: limited ? 'rate_limited' : 'error', detail: tried.join(', ') + ' | ' + lastBody.slice(0, 200) });
}

const textOf = d => (d.candidates?.[0]?.content?.parts || []).filter(x => !x.thought).map(x => x.text || '').join('');
const pickJSON = t => { const m = String(t).match(/\{[\s\S]*\}/); return JSON.parse(m ? m[0] : t); };

// Gemini SSE oqimini NDJSON (har qatorda bitta xato) ga aylantiradi.
// Javob darhol boshlanadi (Vercel 25 soniya kutmasligi uchun), Gemini esa ichkarida kutiladi.
function ndjsonStream(open) {
  const dec = new TextDecoder(), enc = new TextEncoder();
  return new ReadableStream({
    async start(ctrl) {
      const send = o => { try { ctrl.enqueue(enc.encode(typeof o === 'string' ? o + '\n' : JSON.stringify(o) + '\n')); } catch {} };
      send({ type: 'ping' });
      const iv = setInterval(() => send({ type: 'ping' }), 5000);
      let sse = '', buf = '';
      const emit = l => {
        l = l.trim().replace(/^```(json)?/, '').replace(/```$/, '').trim();
        if (!l.startsWith('{')) return;
        try { JSON.parse(l); send(l); } catch {}
      };
      const take = data => {
        try { buf += textOf(JSON.parse(data)); } catch { return; }
        let j;
        while ((j = buf.indexOf('\n')) >= 0) { emit(buf.slice(0, j)); buf = buf.slice(j + 1); }
      };
      try {
        const r = await open();
        const rd = r.body.getReader();
        while (true) {
          const { value, done } = await rd.read();
          if (done) break;
          sse += dec.decode(value, { stream: true });
          let i;
          while ((i = sse.indexOf('\n')) >= 0) {
            const line = sse.slice(0, i).replace(/\r$/, ''); sse = sse.slice(i + 1);
            if (line.startsWith('data:')) take(line.slice(5));
          }
        }
        if (sse.startsWith('data:')) take(sse.slice(5));
        emit(buf);
      } catch (e) {
        send({ type: 'error', code: e.code || 'error', detail: String(e.detail || e.message) });
      }
      clearInterval(iv);
      ctrl.close();
    }
  });
}

export default async function handler(request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' });
  try {
    let b = {};
    try { b = await request.json(); } catch {}
    const lang = b.lang === 'en' ? 'en' : 'uz';
    const text = String(b.text || '').slice(0, 12000);
    if (!text.trim()) return json(400, { code: 'empty', error: 'empty' });
    if (wc(text) > 1000) return json(400, { code: 'too_long', error: 'too long' });

    if (b.kind === 'sentence') {
      const r = await gemini(sentPrompt(text.slice(0, 1500), lang), null, { models: SENT_MODELS, jsonMode: true });
      return json(200, pickJSON(textOf(await r.json())));
    }

    const task = b.task === 1 ? 1 : 2;
    const image = task === 1 && typeof b.image === 'string' && b.image.length < 4_000_000 ? b.image : null;
    const q = String(b.q || '').slice(0, 2000);

    if (b.stream) {
      const prompt = essayPromptLines(task, q, text, lang, !!image);
      return new Response(ndjsonStream(() => gemini(prompt, image, { models: MODELS, stream: true })), {
        status: 200,
        headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }
      });
    }
    const r = await gemini(essayPrompt(task, q, text, lang, !!image), image, { models: MODELS, jsonMode: true });
    return json(200, pickJSON(textOf(await r.json())));
  } catch (e) {
    console.error(e.message, e.detail || '');
    return json(e.code === 'rate_limited' ? 429 : e.code === 'no_key' ? 500 : 502, { code: e.code || 'error', error: e.message, detail: e.detail || String(e.message) });
  }
}
