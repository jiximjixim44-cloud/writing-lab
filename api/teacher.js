// Writing Lab — o'quvchi kirishi va ustoz statistikasi.
import { hasDB, cmd, pipe, norm, clean, classCode, resetCodeCache, dayKey, hashPw, checkPw } from './_db.js';

const body = req => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}));

export default async function handler(req, res) {
  try {
    const b = req.method === 'POST' ? body(req) : {};
    const action = req.query?.action || b.action;

    // Sayt ochilganda: kirish kerakmi?
    if (action === 'gate') {
      const code = await classCode().catch(() => null);
      return res.status(200).json({ db: hasDB(), required: !!code });
    }
    if (!hasDB()) return res.status(503).json({ code: 'no_db', error: 'Ombor ulanmagan' });

    // O'quvchi kirishi: ism + sinf kodi
    if (action === 'login') {
      const code = await classCode();
      const name = clean(b.name);
      if (name.split(' ').filter(Boolean).length < 2) return res.status(400).json({ code: 'need_full_name' });
      if (code && norm(b.code) !== norm(code)) return res.status(401).json({ code: 'bad_code' });
      return res.status(200).json({ ok: true, name });
    }

    // Ustoz: birinchi marta parol o'rnatish
    const pwStored = await cmd('GET', 'cfg:pw');
    if (action === 'status') return res.status(200).json({ setup: !!pwStored });
    if (action === 'setup') {
      if (pwStored) return res.status(409).json({ code: 'already' });
      if (String(b.password || '').length < 6) return res.status(400).json({ code: 'short_pw' });
      await cmd('SET', 'cfg:pw', hashPw(b.password));
      return res.status(200).json({ ok: true });
    }

    // Qolgan hamma amallar faqat ustoz paroli bilan
    if (!checkPw(b.password, pwStored)) return res.status(401).json({ code: 'bad_pw' });

    if (action === 'setcode') {
      const c = clean(b.newCode, 40);
      if (c) await cmd('SET', 'cfg:code', c); else await cmd('DEL', 'cfg:code');
      resetCodeCache();
      return res.status(200).json({ ok: true, code: c || null });
    }
    if (action === 'setpw') {
      if (String(b.newPassword || '').length < 6) return res.status(400).json({ code: 'short_pw' });
      await cmd('SET', 'cfg:pw', hashPw(b.newPassword));
      return res.status(200).json({ ok: true });
    }
    if (action === 'stats') {
      const days = [...Array(14)].map((_, i) => dayKey(Date.now() - i * 86400e3));
      const r = await pipe([
        ['GET', 'cfg:code'], ['HGETALL', 'cnt'], ['HGETALL', 'last'], ['LRANGE', 'log', 0, 299], ['LLEN', 'log'],
        ...days.flatMap(d => [['GET', 'day:' + d], ['SCARD', 'dayu:' + d]])
      ]);
      const pairs = a => { const o = {}; for (let i = 0; i < (a || []).length; i += 2) o[a[i]] = a[i + 1]; return o; };
      const cnt = pairs(r[1]), last = pairs(r[2]);
      const students = Object.keys(cnt).map(n => ({ name: n, count: +cnt[n], last: +last[n] || 0 })).sort((x, y) => y.last - x.last);
      const log = (r[3] || []).map(s => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
      const daily = days.map((d, i) => ({ day: d, checks: +r[5 + i * 2] || 0, students: +r[6 + i * 2] || 0 })).reverse();
      return res.status(200).json({ code: r[0] || null, students, log, total: students.reduce((s, x) => s + x.count, 0), daily });
    }
    if (action === 'clear') {
      await pipe([['DEL', 'log'], ['DEL', 'cnt'], ['DEL', 'last']]);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ code: 'bad_action' });
  } catch (e) {
    console.error(e.message);
    return res.status(502).json({ code: 'error', error: e.message });
  }
}
