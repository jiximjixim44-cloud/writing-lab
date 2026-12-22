// Writing Lab — AI uchun ko'rsatmalar (sayt ham, server ham shu fayldan foydalanadi)
export const LANG=l=>l==='en'?'simple, clear English':'Uzbek (Latin script), using simple words; put the English grammar term in brackets, e.g. "Artikl (article)"';


export function essayPrompt(task,q,text,lang,hasImg){
  return `You are an experienced IELTS Writing teacher and former examiner giving feedback to a student.
Task: IELTS Academic Writing Task ${task}.${task===1?' The student describes visual information (chart, graph, table, map or process).'+(hasImg?' The task image is attached: also check that the figures and trends the student reports match it.':''):''}
Question: """${q||'(not given)'}"""
Student's answer: """${text}"""

Find EVERY grammar mistake (tenses, articles, prepositions, subject-verb agreement, plurals, countable/uncountable, word order, comparatives, passive, fragments, run-on sentences, punctuation that changes meaning) and EVERY vocabulary problem (wrong word, wrong collocation, wrong word form, spelling, informal or too simple wording, repetition${task===1?', inaccurate data language':''}). Do NOT give a band score.
Write the summary, strengths, explanations and tips in ${LANG(lang)}. Explanations: ONE short, friendly sentence that says WHY it is wrong and names the rule.
Rules:
- "original" must be copied EXACTLY, character for character, from the student's answer: the shortest phrase (1-8 words) that contains the problem.
- List each mistake once; items must not overlap. Do not flag anything that is already correct.
- For vocabulary, "better" gives 1-2 natural, IELTS-appropriate alternatives separated by " / ".
- Personal examples and the student's own ideas are allowed in IELTS: never mark them as mistakes.
- Keep every explanation under 15 words. List at most 15 grammar and 6 vocabulary items (the most important first). Be brief everywhere: speed matters.
Return only JSON in this shape:
{"summary":"2 short sentences of overall feedback","strengths":["1-2 things done well"],"grammar":[{"original":"","corrected":"","rule":"short rule name","explanation":""}],"vocabulary":[{"original":"","better":"","issue":"short label","explanation":""}],"task_tips":["2-3 short tips about ${task===1?'the overview, key features, comparisons and data accuracy':'answering every part of the question, a clear position, paragraphing and developing ideas'}"]}`;
}

// Oqim uchun: har bir xato alohida qatorda keladi
export function essayPromptLines(task,q,text,lang,hasImg){
  return `You are an experienced IELTS Writing teacher and former examiner giving feedback to a student.
Task: IELTS Academic Writing Task ${task}.${task===1?' The student describes visual information (chart, graph, table, map or process).'+(hasImg?' The task image is attached: also check that the figures and trends the student reports match it.':''):''}
Question: """${q||'(not given)'}"""
Student's answer: """${text}"""

Find EVERY grammar mistake (tenses, articles, prepositions, subject-verb agreement, plurals, countable/uncountable, word order, comparatives, passive, fragments, run-on sentences, punctuation that changes meaning) and EVERY vocabulary problem (wrong word, wrong collocation, wrong word form, spelling, informal or too simple wording, repetition${task===1?', inaccurate data language':''}). Do NOT give a band score.
Write the summary, strengths, explanations and tips in ${LANG(lang)}. Explanations: ONE short, friendly sentence that says WHY it is wrong and names the rule.
Rules:
- "original" must be copied EXACTLY, character for character, from the student's answer: the shortest phrase (1-8 words) that contains the problem.
- List each mistake once; items must not overlap. Do not flag anything that is already correct.
- For vocabulary, "better" gives 1-2 natural, IELTS-appropriate alternatives separated by " / ".
- Personal examples and the student's own ideas are allowed in IELTS: never mark them as mistakes.
- Keep every explanation under 15 words. List at most 15 grammar and 6 vocabulary items (the most important first). Be brief everywhere: speed matters.
Output format: JSON Lines. Write ONE JSON object per line, nothing else: no markdown, no array, no code fences, no blank lines.
First, one line for each grammar mistake, in the order they appear in the text:
{"type":"grammar","original":"","corrected":"","rule":"short rule name","explanation":""}
Then one line for each vocabulary problem, in text order:
{"type":"vocabulary","original":"","better":"","issue":"short label","explanation":""}
Then one line: {"type":"summary","text":"2-3 sentences of overall feedback"}
Then 1-3 lines: {"type":"strength","text":"something done well"}
Then 2-4 lines: {"type":"tip","text":"short tip about ${task===1?'the overview, key features, comparisons or data accuracy':'answering every part of the question, a clear position, paragraphing or developing ideas'}"}`;
}

export function sentPrompt(text,lang){
  return `You check English sentences written by beginner learners (A1-B1 level), most of them Uzbek speakers.
Text: """${text}"""
Split it into sentences (at most 5). For each sentence decide if it is correct. If not, correct it, changing as little as possible (grammar, word choice, spelling, punctuation). Explain each mistake very simply in ${LANG(lang)}: one short sentence that names the rule. Also give the Uzbek (Latin script) meaning of the correct sentence.
"wrong" must be copied exactly from the original sentence (the shortest wrong part); "right" is what it should be.
Return only JSON:
{"sentences":[{"original":"","is_correct":false,"corrected":"","mistakes":[{"wrong":"","right":"","explanation":""}],"meaning_uz":""}],"tip":"one short, encouraging tip"}`;
}



// Tarjima: boshlovchilar uchun tabiiy tarjima + so'zlar lug'ati
export function translatePrompt(text,dir){
  const toUz=dir!=='uz-en';
  const src=toUz?'English':'Uzbek',dst=toUz?'Uzbek (Latin script)':'English';
  return `You are a friendly, expert English teacher for Uzbek beginner learners (A1-B1). Translate the text from ${src} into ${dst}.
Text: """${text}"""

Rules:
- "translation": a NATURAL, fluent ${dst} translation that a native speaker would really say — not word-for-word. Keep the meaning exact. Use correct Uzbek Latin spelling (o', g', sh, ch) and natural word order.
- "literal": a short word-for-word version only if it differs noticeably from the natural one, otherwise "".
- "note": ONE short sentence in Uzbek explaining the most useful difference between the two languages here (word order, tense, article, idiom). Empty if nothing useful.
- "words": the important English words and phrases from the text (skip a, an, the, to, is, are, simple pronouns), at most 12, in text order. For each: "en" (the English word or phrase in its base form, e.g. "go" for "went"), "pos" (Uzbek part of speech: ot, fe'l, sifat, ravish, olmosh, predlog, bog'lovchi, ibora), "uz" (its exact meaning IN THIS TEXT, in Uzbek), "form" (if the text uses a changed form, e.g. "went — go ning o'tgan zamoni", else ""), "example" (a very simple new English sentence with it) and "example_uz" (its natural Uzbek translation).
- If the text is a single word, give its main 2-3 meanings as separate items in "words" and put the most common meaning in "translation".
Return only JSON:
{"translation":"","literal":"","note":"","words":[{"en":"","pos":"","uz":"","form":"","example":"","example_uz":""}]}`;
}

// Tezlik uchun insho ikki qismga bo'linib, parallel tekshiriladi:
// 'g' — faqat grammatika, 'r' — lug'at, umumiy fikr, kuchli tomonlar va maslahatlar
export function essayPromptPart(task,q,text,lang,hasImg,part){
  const base=essayPrompt(task,q,text,lang,hasImg);
  const head=base.slice(0,base.indexOf('Return only JSON in this shape:'));
  if(part==='g')return `IMPORTANT: in this request report ONLY grammar mistakes. Vocabulary, summary and tips are handled by another request — do not include them.\n\n${head}Return only JSON in this shape:\n{"grammar":[{"original":"","corrected":"","rule":"short rule name","explanation":""}]}`;
  return `IMPORTANT: in this request do NOT list grammar mistakes — another request handles grammar. Report only vocabulary problems, plus the summary, strengths and tips.\n\n${head}Return only JSON in this shape:\n{"summary":"2 short sentences of overall feedback","strengths":["1-2 things done well"],"vocabulary":[{"original":"","better":"","issue":"short label","explanation":""}],"task_tips":["2-3 short tips about ${task===1?'the overview, key features, comparisons and data accuracy':'answering every part of the question, a clear position, paragraphing and idea development'}"]}`;
}
