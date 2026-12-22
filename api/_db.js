// Writing Lab — ma'lumotlar ombori (Vercel'dagi bepul Upstash Redis).
// Ombor ulanmagan bo'lsa, sayt avvalgidek ishlaydi: kirish ham, statistika ham o'chiq.
import crypto from 'node:crypto';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const hasDB = () => !!(URL_ && TOKEN);

async function call(path, body) {
  const r = await fetch(URL_ + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const d = await r.json();
  if (!r.ok || d.error) throw new Error('db: ' + (d.error || r.status));
  return d;
}
export const cmd = async (...args) => (await call('', args.map(String))).result;
export const pipe = async cmds => (await call('/pipeline', cmds.map(c => c.map(String)))).map(x => x.result);

export const norm = s => String(s ?? '').trim().toLowerCase();
export const clean = (s, n = 60) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// Sinf kodi: 30 soniya xotirada saqlanadi, har so'rovda omborga bormaslik uchun
let codeCache = { v: undefined, at: 0 };
export async function classCode() {
  if (!hasDB()) return null;
  if (codeCache.v !== undefined && Date.now() - codeCache.at < 30000) return codeCache.v;
  const v = (await cmd('GET', 'cfg:code')) || null;
  codeCache = { v, at: Date.now() };
  return v;
}
export const resetCodeCache = () => { codeCache = { v: undefined, at: 0 }; };

// Toshkent vaqti bo'yicha sana: 2026-12-22
export const dayKey = (t = Date.now()) => new Date(t + 5 * 3600e3).toISOString().slice(0, 10);

export async function logUse(e) {
  if (!hasDB()) return;
  const day = dayKey(e.t), name = e.name || 'Nomsiz', ttl = 86400 * 90;
  await pipe([
    ['LPUSH', 'log', JSON.stringify(e)], ['LTRIM', 'log', 0, 1999],
    ['HINCRBY', 'cnt', name, 1], ['HSET', 'last', name, e.t],
    ['INCR', 'day:' + day], ['EXPIRE', 'day:' + day, ttl],
    ['SADD', 'dayu:' + day, name], ['EXPIRE', 'dayu:' + day, ttl]
  ]);
}

// Ustoz paroli: tuz (salt) bilan PBKDF2, parolning o'zi hech qayerda saqlanmaydi
export function hashPw(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return salt + ':' + crypto.pbkdf2Sync(String(pw), salt, 120000, 32, 'sha256').toString('hex');
}
export function checkPw(pw, stored) {
  if (!stored || !pw) return false;
  const [salt, h] = String(stored).split(':');
  const a = Buffer.from(hashPw(pw, salt).split(':')[1], 'hex'), b = Buffer.from(h || '', 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
