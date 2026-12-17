/*
 * ClientDesk helpdesk grabber (readable version)
 *
 * Run this on your helpdesk page while signed in (browser console, or as a bookmarklet).
 * It reads each issue's edit page from YOUR signed-in browser session, so no login,
 * cookie or password is ever stored or sent anywhere. The result is copied to your
 * clipboard, and you paste it into ClientDesk (Tickets -> "Get from helpdesk" -> Step 3).
 *
 * The same script, minified and prefixed with "javascript:", is built into ClientDesk
 * (see the GRAB constant in index.html) so the app can hand it to you.
 *
 * Field ids below (short_desc, org, project, ...) match a BugTracker.NET-style helpdesk
 * issue page. If your helpdesk uses different element ids, adjust the val(...) calls.
 */
(async () => {
  const H = /helpdesk|bugs\.aspx|edit_bug/i;
  if (!H.test(location.href)) { alert('Open your helpdesk (and sign in) first, then run this again.'); return; }

  let raw = prompt('Issue IDs to fetch (comma or space separated).\nLeave empty to use the IDs listed on this page.', '');
  if (raw === null) return;
  let ids = raw.split(/[\s,;]+/).map(s => s.replace(/\D/g, '')).filter(Boolean);
  if (!ids.length) {
    ids = [...document.querySelectorAll('a[href*="edit_bug.aspx?id="]')]
      .map(a => (a.href.match(/id=(\d+)/) || [])[1]).filter(Boolean);
  }
  ids = [...new Set(ids)];
  if (!ids.length) { alert('No issue IDs found.'); return; }

  // small progress panel (no % or # characters, so it also works as a bookmarklet)
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:12px;right:12px;width:380px;z-index:2147483647;background:rgb(255,255,255);color:rgb(28,35,48);border:1px solid rgb(200,204,220);border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.35);padding:14px;font:13px system-ui,sans-serif';
  const msg = document.createElement('div'); msg.style.marginBottom = '8px';
  const ta = document.createElement('textarea'); ta.readOnly = true;
  ta.style.cssText = 'box-sizing:border-box;width:350px;height:90px;font:11px monospace;display:none';
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:8px;margin-top:8px;justify-content:flex-end';
  const mk = (t, f) => {
    const b = document.createElement('button'); b.textContent = t;
    b.style.cssText = 'padding:6px 12px;border:1px solid rgb(150,150,170);border-radius:8px;background:rgb(244,245,248);cursor:pointer';
    b.onclick = f; return b;
  };
  box.append(msg, ta, bar); document.body.appendChild(box);
  bar.append(mk('Close', () => box.remove()));
  msg.textContent = 'Reading ' + ids.length + ' issue(s)...';

  // placeholders like "[none]" / "Select" become empty
  const clean = v => { v = (v || '').trim(); return (/^\[.*\]$/.test(v) || v === 'Select') ? '' : v; };
  const val = (d, k) => {
    const e = d.getElementById(k); if (!e) return '';
    return clean(e.tagName === 'SELECT' ? (e.options[e.selectedIndex] || {}).text : e.value);
  };

  const out = [], bad = [];
  let next = 0, n = 0;
  const one = async id => {
    try {
      const r = await fetch('/edit_bug.aspx?id=' + id, { credentials: 'include' });
      if (!r.ok) throw 0;
      const d = new DOMParser().parseFromString(await r.text(), 'text/html');
      if (!d.getElementById('short_desc')) throw 0;               // not an issue page (e.g. signed out)
      const m = d.body.textContent.replace(/\s+/g, ' ').match(/Created by (\S+) on (\d{4}-\d{2}-\d{2})/);
      out.push({
        id: id,
        desc: val(d, 'short_desc'),
        'reported on': m ? m[2] : '',
        'created by': m ? m[1] : '',
        project: val(d, 'project'),
        organization: val(d, 'org'),
        category: val(d, 'category'),
        priority: val(d, 'priority'),
        'assigned to': val(d, 'assigned_to'),
        status: val(d, 'status'),
        ServerType: val(d, 'ServerType'),
        'Repeated Point ID': val(d, 'RepeatedPointID'),
        'Reference IssueID': val(d, 'ReferenceIssueID'),
        'Reference No.': val(d, 'ReferenceNo.'),
        'Dev Responsibility': val(d, 'DevResponsibility'),
        'Target Dev Date': val(d, 'TargetDevDate'),
        'Target Delivery Date': val(d, 'TargetDeliveryDate'),
        'IMPL Reference No': val(d, 'IMPLReferenceNo'),
        'Targated Date From IMPL': val(d, 'IMPLDeliveryDate'),
        BuildNo: val(d, 'BuildNo.'),
        'Zone Patch': val(d, 'ZoneBaselinePatchNo.-Test') || val(d, 'ZoneBaselinePatchNo.-Stage')
      });
    } catch (e) { bad.push(id); }
    n++; msg.textContent = 'Reading ' + n + ' of ' + ids.length + '...';
  };
  const worker = async () => { while (next < ids.length) await one(ids[next++]); };
  await Promise.all([worker(), worker(), worker()]);         // 3 at a time, to be gentle on the server

  out.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const text = 'CLIENTDESK-HD1\n' + JSON.stringify(out);
  msg.textContent = 'Done: ' + out.length + ' read' +
    (bad.length ? ', ' + bad.length + ' failed (' + bad.slice(0, 8).join(', ') + ') - are you signed in?' : '') +
    '. Click Copy, then paste into ClientDesk.';
  ta.value = text; ta.style.display = 'block';
  bar.prepend(mk('Copy', async () => {
    try { await navigator.clipboard.writeText(text); msg.textContent = 'Copied! Paste it into ClientDesk.'; }
    catch (e) { ta.select(); document.execCommand('copy'); msg.textContent = 'Copied (or press Ctrl+C). Paste it into ClientDesk.'; }
  }));
})();
