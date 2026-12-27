/* Noteit helpdesk sync (Vercel function). READ ONLY: it only GETs issue pages and returns tracker
 * fields, never comments. The session cookie is used for this request only; nothing is stored or logged.
 * Only a signed-in Noteit user can call it, and it can only reach the one allowed helpdesk host. */
const SB_URL = 'https://tsqbxdjwopojgufwyyfq.supabase.co';
const SB_KEY = 'sb_publishable_WKO7shb6lX2Ly1FYxloJaA_wIuPrpYi'; // public key, same as config.js
const HOST_SHA256 = 'c7feb0b3ec3311de332b1e7e879b842bf93acb4fabfdc8460d073b33a8ceb26a';

const unent = s => String(s).replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  e = e.toLowerCase();
  if (e[0] === '#') { const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return n <= 0x10ffff ? String.fromCodePoint(n) : m; }
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[e];
});
const attr = (tag, n) => { const m = tag.match(new RegExp('\\s' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i')); return m ? unent(m[1] !== undefined ? m[1] : m[2]) : null; };

function field(html, name) {
  const sel = /<select\b[^>]*>/gi; let m;
  while ((m = sel.exec(html))) {
    if (attr(m[0], 'name') !== name) continue;
    const body = html.slice(sel.lastIndex, html.indexOf('</select>', sel.lastIndex));
    const opts = [...body.matchAll(/<option\b([^>]*)>([^<]*)/gi)];
    const o = opts.find(x => /\sselected\b/i.test(x[1])) || opts[0];
    return o ? unent(o[2]).trim() : '';
  }
  for (const t of html.match(/<input\b[^>]*>/gi) || []) if (attr(t, 'name') === name) return (attr(t, 'value') || '').trim();
  return null;
}

const clean = v => { v = (v || '').trim(); return v === 'Select' || v === '0' || /^\[.*\]$/.test(v) ? '' : v; };
const date = v => { const m = String(v || '').match(/^(\d{4})-\d\d-\d\d/); return m && +m[1] >= 2000 ? m[0] : ''; };

function parseIssue(id, html) {
  if (field(html, 'status') === null) return null;
  const text = unent(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  const made = text.match(/Created by (.{1,60}?) on (\d{4}-\d\d-\d\d)/) || [];
  const f = n => clean(field(html, n));
  return [String(id), f('Reference No.'), f('short_desc'), f('project'), f('org'), f('category'), f('Build No.'), f('priority'),
    f('assigned_to'), f('status'), date(f('Target Delivery Date')), (made[1] || '').trim(), made[2] || '', f('ServerType'),
    f('Repeated Point ID'), f('Reference IssueID'), f('Dev Responsibility'), date(f('Target Dev Date')),
    f('Zone Baseline Patch No.-Test') || f('Zone Baseline Patch No.-Stage'), f('IMPL Reference No'), date(f('IMPL Delivery Date'))];
}

function cleanCookie(raw) {
  let s = String(raw || '').trim().replace(/^cookie\s*:\s*/i, '');
  s = s.replace(/["']\s*\+\s*["']/g, '').replace(/[\r\n]+/g, '').replace(/^["']+|["'+\s]+$/g, '');
  return s.length >= 10 && s.length <= 8000 && /=/.test(s) && /^[\x20-\x7e]+$/.test(s) ? s : '';
}

async function sha256(s) {
  const b = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, body) => res.status(code).json(body);
  if (req.method !== 'POST') return send(405, { error: 'POST only' });
  const auth = String(req.headers.authorization || '');
  if (!/^Bearer \S+$/.test(auth)) return send(401, { error: 'Sign in to Noteit first.' });
  try {
    const u = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_KEY, Authorization: auth } });
    if (!u.ok) return send(401, { error: 'Your Noteit sign-in has expired. Sign in again.' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    let base; try { base = new URL(body.base); } catch (e) { return send(400, { error: 'Set your helpdesk address in Settings.' }); }
    if (base.protocol !== 'https:' || base.port || (await sha256(base.hostname)) !== HOST_SHA256) return send(400, { error: 'That helpdesk address is not allowed.' });
    const cookie = cleanCookie(body.cookie);
    if (!cookie) return send(400, { error: 'That does not look like a cookie.', expired: true });
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter(x => /^\d{3,9}$/.test(x)).slice(0, 8);
    if (!ids.length) return send(400, { error: 'No issue IDs.' });

    const rows = [], failed = []; let expired = false;
    await Promise.all(ids.map(async id => {
      try {
        const r = await fetch(base.origin + '/edit_bug.aspx?id=' + id, { method: 'GET', redirect: 'manual', headers: { cookie, 'user-agent': 'Mozilla/5.0 Noteit-sync' }, signal: AbortSignal.timeout(25000) });
        if (r.status === 401 || (r.status >= 300 && r.status < 400 && /default\.aspx|log[io]n/i.test(r.headers.get('location') || ''))) { expired = true; return; }
        if (r.status !== 200) { failed.push({ id, why: 'helpdesk answered ' + r.status }); return; }
        const html = await r.text(), row = parseIssue(id, html);
        if (row) rows.push(row);
        else if (/type=["']password["']/i.test(html)) expired = true;
        else failed.push({ id, why: 'not found or no access' });
      } catch (e) { failed.push({ id, why: 'helpdesk did not answer' }); }
    }));
    return send(200, { rows, failed, expired });
  } catch (e) {
    return send(500, { error: 'Sync failed on the server.' });
  }
}

module.exports = handler;
module.exports.config = { maxDuration: 60 };
module.exports.parseIssue = parseIssue;
module.exports.cleanCookie = cleanCookie;
