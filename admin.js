/* Noteit: super admin page and the view-only screen for other users.
 * The database (supabase/admin.sql) enforces who sees what; this file is only the screens.
 * Uses helpers from index.html ($, esc, modal, toast, SB, S ...), so nothing here runs on load. */
let ROLE = 'owner';            // 'owner' until admin.sql is installed, then 'admin' | 'member' | 'none'
let ADM = { list: null, err: '' };

async function myRole() {
  const r = await SB.rpc('my_access');
  if (!r.error) return r.data;
  if (r.error.code === 'PGRST202' || r.error.code === '42883') return 'owner';   // setup not run yet
  throw new Error(r.error.message);
}

const PERM = [
  ['categories', 'Category', t => String(t.category || '')],
  ['creators', 'Created by', t => String(t.createdBy || '')],
  ['assignees', 'Assigned to', t => String(t.assignee || '')],
  ['clients', 'Client', t => String(t.clientId || '')],
];
/* Must match member_view() in admin.sql. */
function memberSees(t, m) {
  if ((m.ids || []).includes(String(t.ref || ''))) return true;
  return PERM.some(([k]) => (m[k] || []).length) && PERM.every(([k, , v]) => !(m[k] || []).length || m[k].includes(v(t)));
}
const seesCount = m => S.tickets.filter(t => memberSees(t, m)).length;

/* ---------- admin page ---------- */
function vAdmin() {
  return `<div class="head"><h1>Admin</h1><span class="sub">Who can sign in, and which issues each person sees</span>
    <div class="r"><button class="btn p" id="adm-add">+ New user</button></div></div><div id="adm-list" class="card sec">Loading…</div>`;
}
async function adminLoad() {
  $('#adm-add').onclick = adminAdd;
  const r = await SB.from('members').select('*').order('email');
  ADM = r.error ? { list: null, err: r.error.message } : { list: r.data, err: '' };
  adminList();
}
function adminList() {
  const el = $('#adm-list'); if (!el) return;
  if (ADM.err) { el.innerHTML = `<p class="late">${esc(ADM.err)}</p>`; return; }
  if (!ADM.list.length) { el.innerHTML = '<div class="empty">No users yet. Add one with “+ New user”.</div>'; return; }
  el.innerHTML = ADM.list.map((m, i) => `<div class="row" style="cursor:default"><div style="flex:1"><div class="tt">${esc(m.email)}</div>
    <div class="sm mut">${m.active ? 'Sees ' + seesCount(m) + ' of ' + S.tickets.length + ' issues' : 'Turned off'}</div></div>
    <button class="btn s" data-edit="${i}">Permissions</button> <button class="btn s d" data-del="${i}">Remove</button></div>`).join('');
  el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => adminEdit(ADM.list[+b.dataset.edit]));
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => adminRemove(ADM.list[+b.dataset.del]));
}
async function adminRemove(m) {
  if (!confirm('Remove ' + m.email + '? They will no longer see any issue.')) return;
  const r = await SB.from('members').delete().eq('user_id', m.user_id);
  if (r.error) { toast('Could not remove: ' + r.error.message); return; }
  toast('User removed'); adminLoad();
}
function adminAdd() {
  curForm = null;
  modal(`<h2>New user</h2>
    <p class="mut sm">Enter their email and a temporary password, and share the password with them yourself. Leave the password empty if you already created the account in Supabase.</p>
    <label class="adm-l" for="adm-em">Email</label><input type="email" id="adm-em" class="adm-i" placeholder="name@company.com" autocomplete="off">
    <label class="adm-l" for="adm-pw">Temporary password (at least 8 characters)</label><input type="password" id="adm-pw" class="adm-i" autocomplete="new-password">
    <p class="late" id="adm-err" role="alert"></p>
    <div class="fa"><button class="btn" data-a="close">Cancel</button><button class="btn p" id="adm-go">Add user</button></div>`);
  $('#adm-em').focus();
  $('#adm-go').onclick = async () => {
    const email = $('#adm-em').value.trim().toLowerCase(), pw = $('#adm-pw').value, err = $('#adm-err'), btn = $('#adm-go');
    if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Enter a valid email.'; return; }
    if (pw && pw.length < 8) { err.textContent = 'The password needs at least 8 characters.'; return; }
    if (email === String(SBUSER.email || '').toLowerCase()) { err.textContent = 'That is your own super admin account.'; return; }
    btn.disabled = true; err.textContent = '';
    let signErr = '';
    if (pw) {
      // a separate client, so creating the account does not replace your own sign-in
      const other = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'nt.newuser' } });
      const r = await other.auth.signUp({ email, password: pw });
      if (r.error) signErr = r.error.message;
    }
    const f = await SB.rpc('admin_find_user', { p_email: email });
    if (f.error || !f.data) {
      btn.disabled = false;
      err.textContent = f.error ? f.error.message : 'No account was created' + (signErr ? ' (' + signErr + ')' : '') + '. In Supabase, open Authentication > Users > Add user, then add the email here without a password.';
      return;
    }
    const m = { user_id: f.data, email, active: true, categories: [], creators: [], assignees: [], clients: [], ids: [] };
    const u = await SB.from('members').upsert(m, { onConflict: 'user_id', ignoreDuplicates: true });
    if (u.error) { btn.disabled = false; err.textContent = u.error.message; return; }
    await adminLoad();
    adminEdit((ADM.list || []).find(x => x.user_id === m.user_id) || m);
  };
}
function adminEdit(m) {
  curForm = null;
  const d = JSON.parse(JSON.stringify(m));
  const cols = PERM.map(([k, label, v]) => {
    const n = new Map(); S.tickets.forEach(t => n.set(v(t), (n.get(v(t)) || 0) + 1));
    (d[k] || []).forEach(x => { if (!n.has(x)) n.set(x, 0); });
    const name = x => k === 'clients' ? (S.clients.find(c => c.id === x) || {}).name || x || '(blank)' : x || '(blank)';
    const opts = [...n.keys()].sort((a, b) => name(a).localeCompare(name(b)));
    return `<div class="adm-col"><h5>${label}</h5><input type="search" placeholder="Search…" data-find="${k}">
      <div class="adm-opts">${opts.map(x => `<label data-name="${esc(name(x).toLowerCase())}"><input type="checkbox" data-k="${k}" value="${esc(x)}" ${(d[k] || []).includes(x) ? 'checked' : ''}> <span>${esc(name(x))}</span> <small class="mut">${n.get(x)}</small></label>`).join('')}</div></div>`;
  }).join('');
  modal(`<h2>${esc(d.email)}</h2>
    <p class="mut sm">Tick what this person may see. Several ticks in one column mean “any of these”; ticks in different columns must all match. Nothing ticked and no IDs means they see nothing.</p>
    <div class="adm-cols">${cols}</div>
    <label class="adm-l" for="adm-ids">Also show these issue IDs (paste any number)</label><textarea id="adm-ids" class="code adm-i" style="min-height:60px">${esc((d.ids || []).join(', '))}</textarea>
    <label class="adm-on"><input type="checkbox" id="adm-act" ${d.active ? 'checked' : ''}> This user can sign in and see issues</label>
    <p id="adm-sum" role="status"></p>
    <div class="fa"><button class="btn" data-a="close">Cancel</button><button class="btn p" id="adm-save">Save permissions</button></div>`);
  $('.box').classList.add('wide');
  const read = () => {
    PERM.forEach(([k]) => { d[k] = [...document.querySelectorAll(`#modal input[data-k="${k}"]:checked`)].map(e => e.value); });
    d.ids = [...new Set($('#adm-ids').value.match(/\d{3,9}/g) || [])];
    d.active = $('#adm-act').checked;
    const list = S.tickets.filter(t => memberSees(t, d));
    $('#adm-sum').innerHTML = `<b>${d.active ? list.length : 0}</b> of ${S.tickets.length} issues will be visible` +
      (d.active && list.length ? `: <span class="mut sm">${esc(list.slice(0, 12).map(t => t.ref).join(', '))}${list.length > 12 ? ' …' : ''}</span>` : '');
  };
  $('#modal .box').oninput = e => {
    const k = e.target.dataset.find;
    if (k) { const q = e.target.value.toLowerCase(); e.target.nextElementSibling.querySelectorAll('label').forEach(l => { l.style.display = l.dataset.name.includes(q) ? '' : 'none'; }); return; }
    read();
  };
  $('#modal .box').onchange = read;
  read();
  $('#adm-save').onclick = async () => {
    read();
    const row = { active: d.active, ids: d.ids, updated_at: new Date().toISOString() };
    PERM.forEach(([k]) => { row[k] = d[k]; });
    const r = await SB.from('members').update(row).eq('user_id', d.user_id).select();
    if (r.error || !r.data.length) { toast('Not saved: ' + (r.error ? r.error.message : 'user not found')); return; }
    closeModal(); toast('Permissions saved'); adminLoad();
  };
}

/* ---------- screen for other users (view only) ---------- */
function plainScreen(html) {
  const a = document.getElementById('auth'); if (a) a.remove();
  $('.app').style.display = 'none';
  let m = document.getElementById('member');
  if (!m) { m = document.createElement('main'); m.id = 'member'; document.body.appendChild(m); }
  m.innerHTML = `<header class="mem-h">${LOGO}<b>Noteit</b><span class="mut sm">${esc(SBUSER.email || '')}</span>
    <span class="mem-r">${themeBtn()}<button class="btn s" id="mem-pw">Change password</button><button class="btn s" id="mem-out">Sign out</button></span></header>${html}`;
  $('#mem-pw').onclick = chPw;
  $('#mem-out').onclick = async () => { await SB.auth.signOut(); location.reload(); };
  return m;
}
const noAccess = () => plainScreen('<div class="card empty">Your account has no access yet. Ask your Noteit admin.</div>');
async function memberStart() {
  plainScreen('<div class="card empty">Loading your issues…</div>');
  const r = await SB.rpc('member_view');
  if (r.error || !r.data) { plainScreen(`<div class="card empty">Could not load your issues. ${esc(r.error ? r.error.message : '')}</div>`); return; }
  const { tickets, clients, hdBase } = r.data;
  const cname = id => (clients.find(c => c.id === id) || {}).name || '';
  const base = /^https:\/\//i.test(hdBase || '') ? hdBase.replace(/\/+$/, '') : '';
  const COL = [['ref', 'Issue ID'], ['title', 'Description'], ['client', 'Client'], ['category', 'Category'], ['status', 'Status'],
    ['priority', 'Priority'], ['assignee', 'Assigned to'], ['createdBy', 'Created by'], ['created', 'Created'], ['due', 'Target date']];
  const rows = tickets.map(t => ({ ...t, client: cname(t.clientId), created: String(t.created || '').slice(0, 10) }));
  const filt = ['client', 'category', 'status', 'assignee', 'createdBy'];
  const label = k => COL.find(c => c[0] === k)[1];
  plainScreen(`<div class="mem-t"><input type="search" id="mem-q" placeholder="Search…">
    ${filt.map(k => `<select data-k="${k}" aria-label="${label(k)}"><option value="">${label(k)}: all</option>${[...new Set(rows.map(x => x[k]).filter(Boolean))].sort().map(v => `<option>${esc(v)}</option>`).join('')}</select>`).join('')}
    </div><div class="mem-w"><table class="mem-tb"><thead><tr>${COL.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody id="mem-b"></tbody></table></div><div class="tcount" id="mem-n" role="status"></div>`);
  const draw = () => {
    const q = $('#mem-q').value.trim().toLowerCase(), sel = [...document.querySelectorAll('#member select')];
    const list = rows.filter(x => sel.every(s => !s.value || x[s.dataset.k] === s.value) && (!q || COL.some(([k]) => String(x[k] || '').toLowerCase().includes(q))));
    $('#mem-b').innerHTML = list.map(x => `<tr>${COL.map(([k]) => `<td>${k === 'ref' && base && /^\d+$/.test(x.ref) ? `<a class="idpill" href="${esc(base)}/edit_bug.aspx?id=${esc(x.ref)}" target="_blank" rel="noopener">${esc(x.ref)}</a>` : esc(x[k] || '')}</td>`).join('')}</tr>`).join('');
    $('#mem-n').innerHTML = `<span>Showing <b>${list.length}</b> of <b>${rows.length}</b> issues</span>`;
  };
  $('#mem-q').oninput = draw;
  document.querySelectorAll('#member select').forEach(s => s.onchange = draw);
  draw();
}
