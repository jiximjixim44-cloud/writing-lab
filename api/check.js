// Writing Lab — server qismi. Gemini API kaliti faqat shu yerda (Vercel sozlamalarida) saqlanadi.
const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.8-flash,gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite')
  .split(',').map(s => s.trim()).filter(Boolean);

const LANG=l=>l==='en'?'simple, clear English':'Uzbek (Latin script), using simple words; put the English grammar term in brackets, e.g. "Artikl (article)"';


function essayPrompt(task,q,text,lang,hasImg){
  return `You are an experienced IELTS Writing teacher and former examiner giving feedback to a student.
Task: IELTS Academic Writing Task ${task}.${task===1?' The student describes visual information (chart, graph, table, map or process).'+(hasImg?' The task image is attached: also check that the figures and trends the student reports match it.':''):''}
Question: """${q||'(not given)'}"""
Student's answer: """${text}"""

Find EVERY grammar mistake (tenses, articles, prepositions, subject-verb agreement, plurals, countable/uncountable, word order, comparatives, passive, fragments, run-on sentences, punctuation that changes meaning) and EVERY vocabulary problem (wrong word, wrong collocation, wrong word form, spelling, informal or too simple wording, repetition${task===1?', inaccurate data language':''}). Do NOT give a band score.
Write the summary, strengths, explanations and tips in ${LANG(lang)}. Explanations: 1-2 short, friendly sentences that say WHY it is wrong and name the rule.
Rules:
- "original" must be copied EXACTLY, character for character, from the student's answer: the shortest phrase (1-8 words) that contains the problem.
- List each mistake once; items must not overlap. Do not flag anything that is already correct.
- For vocabulary, "better" gives 1-2 natural, IELTS-appropriate alternatives separated by " / ".
- Personal examples and the student's own ideas are allowed in IELTS: never mark them as mistakes.
- Keep every explanation under 25 words.
Output format: JSON Lines. Write ONE JSON object per line, nothing else: no markdown, no array, no code fences, no blank lines.
First, one line for each grammar mistake, in the order they appear in the text:
{"type":"grammar","original":"","corrected":"","rule":"short rule name","explanation":""}
Then one line for each vocabulary problem, in text order:
{"type":"vocabulary","original":"","better":"","issue":"short label","explanation":""}
Then one line: {"type":"summary","text":"2-3 sentences of overall feedback"}
Then 1-3 lines: {"type":"strength","text":"something done well"}
Then 2-4 lines: {"type":"tip","text":"short tip about ${task===1?'the overview, key features, comparisons or data accuracy':'answering every part of the question, a clear position, paragraphing or developing ideas'}"}`;
}

function sentPrompt(text,lang){
  return `You check English sentences written by beginner learners (A1-B1 level), most of them Uzbek speakers.
Text: """${text}"""
Split it into sentences (at most 5). For each sentence decide if it is correct. If not, correct it, changing as little as possible (grammar, word choice, spelling, punctuation). Explain each mistake very simply in ${LANG(lang)}: one short sentence that names the rule. Also give the Uzbek (Latin script) meaning of the correct sentence.
"wrong" must be copied exactly from the original sentence (the shortest wrong part); "right" is what it should be.
Return only JSON:
{"sentences":[{"original":"","is_correct":false,"corrected":"","mistakes":[{"wrong":"","right":"","explanation":""}],"meaning_uz":""}],"tip":"one short, encouraging tip"}`;
}


const wc = t => (String(t).trim().match(/\S+/g) || []).length;

// Tezlik: Gemini 3 modellarida "o'ylash" darajasini pasaytiramiz (standart MEDIUM sekin)
function thinking(model, level) {
  if (model.startsWith('gemini-2.5')) return { thinkingBudget: level === 'minimal' ? 0 : 512 };
  return { thinkingLevel: level };
}

async function callGemini(prompt, image, level = 'low') {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { const e = new Error('no key'); e.code = 'no_key'; throw e; }
  const parts = [{ text: prompt }];
  if (image) parts.push({ inline_data: { mime_type: 'image/jpeg', data: image } });
  let last; const tried = [];
  for (const model of MODELS) {
    for (const think of [thinking(model, level), null]) {
      const gen = { responseMimeType: 'application/json', temperature: 0.2 };
      if (think) gen.thinkingConfig = think;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: gen })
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
  e.code = tried.every(t => t.endsWith(':429') || t.endsWith(':404')) && tried.some(t => t.endsWith(':429')) ? 'rate_limited' : 'error';
  e.detail = tried.join(', ') + ' | ' + (last?.body || '').slice(0, 200);
  throw e;
}

// Inshoni oqim (stream) bilan yuboramiz: har bir xato tayyor bo'lishi bilan saytda chiqadi
async function openGeminiStream(prompt, image, level) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { const e = new Error('no key'); e.code = 'no_key'; throw e; }
  const parts = [{ text: prompt }];
  if (image) parts.push({ inline_data: { mime_type: 'image/jpeg', data: image } });
  let last; const tried = [];
  for (const model of MODELS) {
    for (const think of [thinking(model, level), null]) {
      const gen = { temperature: 0.2 };
      if (think) gen.thinkingConfig = think;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: gen })
      });
      if (r.ok) return r.body;
      last = { status: r.status, model, body: await r.text() }; tried.push(model + ':' + r.status);
      if (r.status !== 400) break;
    }
    if (![400, 404, 429, 500, 503].includes(last.status)) break;
  }
  const e = new Error('gemini ' + last?.status);
  e.code = tried.every(t => t.endsWith(':429') || t.endsWith(':404')) && tried.some(t => t.endsWith(':429')) ? 'rate_limited' : 'error';
  e.detail = tried.join(', ') + ' | ' + (last?.body || '').slice(0, 200);
  throw e;
}

function toNdjson(body) {
  const dec = new TextDecoder(), enc = new TextEncoder();
  let sse = '', buf = '';
  return new ReadableStream({
    async start(ctrl) {
      const emit = l => {
        l = l.trim().replace(/^```(json)?/, '').replace(/```$/, '').trim();
        if (!l.startsWith('{')) return;
        try { JSON.parse(l); ctrl.enqueue(enc.encode(l + '\n')); } catch {}
      };
      const take = data => {
        try {
          const d = JSON.parse(data);
          buf += (d.candidates?.[0]?.content?.parts || []).filter(x => !x.thought).map(x => x.text || '').join('');
        } catch { return; }
        let j;
        while ((j = buf.indexOf('\n')) >= 0) { emit(buf.slice(0, j)); buf = buf.slice(j + 1); }
      };
      try {
        const rd = body.getReader();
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
        ctrl.enqueue(enc.encode(JSON.stringify({ type: 'error', code: 'error', detail: String(e.message) }) + '\n'));
      }
      ctrl.close();
    }
  });
}

const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

export async function POST(request) {
  try {
    let b = {};
    try { b = await request.json(); } catch {}
    const lang = b.lang === 'en' ? 'en' : 'uz';
    const text = String(b.text || '').slice(0, 12000);
    if (!text.trim()) return json(400, { code: 'empty', error: 'empty' });
    if (wc(text) > 1000) return json(400, { code: 'too_long', error: 'too long' });
    if (b.kind === 'sentence') {
      return json(200, await callGemini(sentPrompt(text.slice(0, 1500), lang), null, 'minimal'));
    }
    const task = b.task === 1 ? 1 : 2;
    const image = task === 1 && typeof b.image === 'string' && b.image.length < 4_000_000 ? b.image : null;
    const body = await openGeminiStream(essayPrompt(task, String(b.q || '').slice(0, 2000), text, lang, !!image), image, process.env.THINKING || 'minimal');
    return new Response(toNdjson(body), {
      status: 200,
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }
    });
  } catch (e) {
    console.error(e.message, e.detail || '');
    return json(e.code === 'rate_limited' ? 429 : e.code === 'no_key' ? 500 : 502, { code: e.code || 'error', error: e.message, detail: e.detail || String(e.message) });
  }
}

export function GET() { return json(405, { error: 'POST only' }); }
