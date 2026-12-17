/* Activity Log page (Admin only): Supabase tables activity_log and subscriber_edits
   (mogpog-waterworks/supabase/004_activity_log.sql). Nothing here is kept in app_data.
   - Everything: every line the phones sent (sign in, sync, readings, receipts, account changes, files, settings)
     plus the website's own apply / undo of phone changes. Newest first, 100 a page, filters, CSV.
   - Account changes from phones: the changes themselves, with their status and Undo (js/phone-edits.js).
   Times: "When" is the phone's clock when it happened; "Received" is the server's clock. A phone whose clock is
   wrong shows a ⚠ (it happened more than 10 minutes after it arrived, which is impossible). */
(function () {
'use strict';
const A = window.AUTH, PE = window.PE;
if (!A || !A.isAdmin) return;
const $ = s => document.querySelector(s), esc = A.esc;
const S = () => (window.SB_REST && window.SB_REST.headers() ? window.SB_REST : null);
const PS = 100;

const ACTION = {
  'auth.login': 'Signed in', 'auth.logout': 'Logged out',
  'sync.ok': 'Synced', 'sync.fail': 'Sync failed',
  'reading.save': 'Saved a reading', 'reading.edit': 'Changed a reading', 'reading.delete': 'Deleted a reading',
  'reading.no_reading': 'Marked "No reading"', 'receipt.share': 'Shared a receipt',
  'account.edit': 'Changed account details', 'account.delete': 'Deleted a name made on the phone',
  'account.delete_request': 'Asked to delete a name', 'account.delete_cancel': 'Cancelled a delete request',
  'import.run': 'Loaded a file', 'export.run': 'Exported a file', 'settings.change': 'Changed a setting',
  'website.apply_edit': 'Website applied a phone change', 'website.undo_edit': 'Undid a phone change',
  'website.skip_edit': 'Website skipped a phone change'
};
const GROUPS = [['', 'Everything'], ['auth.', 'Sign in / log out'], ['sync.', 'Sync'], ['reading.', 'Readings'], ['receipt.', 'Receipts'],
  ['account.', 'Account changes and delete requests'], ['import.,export.', 'Files'], ['settings.', 'Settings'], ['website.', 'Website (phone changes)']];
const EDIT_STATUS = [['', 'Any status'], ['pending', 'Not applied yet'], ['applied', 'Applied'], ['undone', 'Undone'], ['skipped', 'Skipped']];

let tab = location.hash === '#changes' ? 'changes' : 'all', page = 0, total = 0, rows = [];

/* ---------- small helpers ---------- */
const t = iso => iso ? new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const v = x => (x === null || x === undefined || x === '' ? '—' : String(x));
const peso = n => '₱' + (+n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clockOff = r => r.received_at && new Date(r.occurred_at) - new Date(r.received_at) > 10 * 60 * 1000;
const FIELD = PE ? PE.FIELD : { name: 'Name', line: 'Line status', meter: 'Meter status', remarks: 'Remarks', opening: 'Opening reading' };
function changes(c) {
  return Object.entries(c || {}).map(([k, x]) => `${FIELD[k] || k}: ${v(x && x.from)} → ${v(x && x.to)}`);
}
/* one line in plain words for each kind of action */
function details(r) {
  const d = r.details || {};
  switch (r.action) {
    case 'reading.save': case 'reading.edit': case 'reading.no_reading':
      return [d.month, d.present != null ? 'present ' + d.present + ' m³' : '', d.consumption != null ? d.consumption + ' m³ used' : '',
        d.amount != null ? peso(d.amount) : '', d.remark && d.remark !== 'No issue' ? d.remark : '',
        d.before ? 'before: ' + v(d.before.present) + ' m³' + (d.before.remark && d.before.remark !== 'No issue' ? ' (' + d.before.remark + ')' : '') : '']
        .filter(Boolean).join(' · ');
    case 'reading.delete': return v(d.month) + ' · present ' + v(d.present) + ' m³';
    case 'receipt.share': return v(d.month) + (d.amount != null ? ' · ' + peso(d.amount) : '');
    case 'account.edit': return changes(d.changes).join(' · ') + (d.onWebsite === false ? ' (name made on the phone; not on the website)' : '');
    case 'sync.ok': return [v(d.sent) + ' sent', d.created ? d.created + ' new names' : '', d.removed ? d.removed + ' removed' : '',
      d.readingsAdded ? d.readingsAdded + ' readings downloaded' : '', d.tariffUpdated ? 'rates updated' : ''].filter(Boolean).join(' · ');
    case 'sync.fail': return v(d.error);
    case 'import.run': return v(d.filename) + ' · ' + v(d.accounts) + ' names';
    case 'export.run': return v(d.barangay) + ' · ' + v(d.year) + (d.accounts != null ? ' · ' + d.accounts + ' names' : '');
    case 'settings.change': return d.field === 'sunlight_mode' ? 'Sunlight mode ' + (d.to ? 'on' : 'off') : d.field === 'reader_name' ? 'Reader name: ' + v(d.from) + ' → ' + v(d.to) : JSON.stringify(d);
    case 'auth.login': return d.role ? 'role: ' + d.role : '';
    case 'website.apply_edit': return changes(d.changes).join(' · ') + (d.note ? ' · ⚠ ' + d.note : '');
    case 'website.undo_edit': return Object.entries(d.restored || {}).map(([k, x]) => (FIELD[k] || k) + ' back to ' + v(x))
      .concat(d.opening !== undefined && d.opening !== null ? ['Opening reading back to ' + v(d.opening)] : [])
      .concat(d.kept && d.kept.length ? ['not undone: ' + d.kept.join(', ')] : []).join(' · ');
    case 'website.skip_edit': return v(d.reason);
    default: return Object.keys(d).length ? JSON.stringify(d) : '';
  }
}
const who = r => PE ? PE.who(r.sent_by, r.reader_name) : v(r.reader_name);

/* ---------- filters ---------- */
function staffList() {
  const S0 = window.PE_STAFF || {};
  return Object.values(S0).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}
function drawFilters() {
  const staff = staffList();
  $('#whoBox').innerHTML = staff.length
    ? `<select id="fWho"><option value="">Everyone</option>${staff.map(u => `<option value="${esc(u.id)}">${esc(u.name)} (${esc(u.email)})</option>`).join('')}</select>`
    : '<input id="fWho" placeholder="Name typed on the phone">';
  const M = (() => { try { return JSON.parse(localStorage.getItem('wm_municipal_v1')) || []; } catch (e) { return []; } })();
  const brgys = [...new Set(M.map(r => String(r.brgy || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  $('#fBrgy').innerHTML = '<option value="">All barangays</option>' + brgys.map(b => `<option>${esc(b)}</option>`).join('');
  drawWhat();
  ['#fWho', '#fBrgy', '#fAct', '#fFrom', '#fTo'].forEach(s => { const e = $(s); if (e) e.onchange = () => { page = 0; load(); }; });
  const w = $('#fWho'); if (w && w.tagName === 'INPUT') { let tm; w.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { page = 0; load(); }, 400); }; }
}
function drawWhat() {
  const L = tab === 'all' ? GROUPS : EDIT_STATUS;
  $('#actBox').firstChild.textContent = tab === 'all' ? 'What' : 'Status';
  $('#fAct').innerHTML = L.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('');
  $('#fAct').onchange = () => { page = 0; load(); };
}
function query() {
  const q = [], who0 = $('#fWho') ? $('#fWho').value.trim() : '', b = $('#fBrgy').value, a = $('#fAct').value, f = $('#fFrom').value, to = $('#fTo').value;
  const timeCol = 'occurred_at';
  if (who0) q.push($('#fWho').tagName === 'SELECT' ? 'sent_by=eq.' + encodeURIComponent(who0) : 'reader_name=ilike.' + encodeURIComponent('*' + who0 + '*'));
  if (b) q.push('brgy=eq.' + encodeURIComponent(b));
  if (a) {
    if (tab === 'all') {
      const parts = a.split(',');
      q.push(parts.length > 1 ? 'or=(' + parts.map(p => 'action.like.' + encodeURIComponent(p + '*')).join(',') + ')' : 'action=like.' + encodeURIComponent(a + '*'));
    } else q.push('status=eq.' + encodeURIComponent(a));
  }
  if (f) q.push(timeCol + '=gte.' + encodeURIComponent(new Date(f + 'T00:00:00').toISOString()));
  if (to) { const d = new Date(to + 'T00:00:00'); d.setDate(d.getDate() + 1); q.push(timeCol + '=lt.' + encodeURIComponent(d.toISOString())); }
  return q.join('&');
}

/* ---------- table ---------- */
function head() {
  $('#th').innerHTML = tab === 'all'
    ? '<tr><th>When</th><th>Received</th><th>Reader</th><th>Barangay</th><th>Subscriber</th><th>What</th><th>Details</th></tr>'
    : '<tr><th>When</th><th>Received</th><th>Reader</th><th>Barangay</th><th>Subscriber</th><th>Change</th><th>Status</th><th></th></tr>';
}
const clock = r => clockOff(r) ? ' <span title="The phone\'s clock was probably wrong: this happened after it arrived.">⚠</span>' : '';
const STATUS = { pending: '⏳ Not applied yet', applied: '✔ Applied', undone: '↩ Undone', skipped: '✖ Skipped' };
function draw() {
  head();
  const cols = tab === 'all' ? 7 : 8;
  $('#tb').innerHTML = rows.map(r => tab === 'all'
    ? `<tr><td class="t">${esc(t(r.occurred_at))}${clock(r)}</td><td class="t">${esc(t(r.received_at))}</td><td>${esc(who(r))}</td>
       <td>${esc(v(r.brgy))}</td><td>${esc(v(r.subscriber_name))}</td><td>${esc(ACTION[r.action] || r.action)}</td><td class="d">${esc(details(r))}</td></tr>`
    : `<tr><td class="t">${esc(t(r.occurred_at))}${clock(r)}</td><td class="t">${esc(t(r.received_at))}</td><td>${esc(who(r))}</td>
       <td>${esc(v(r.brgy))}</td><td>${esc(v(r.name))}</td>
       <td class="d"><ul>${changes(r.changes).map(l => `<li>${esc(l)}</li>`).join('')}</ul>${r.note ? `<small>⚠ ${esc(r.note)}</small>` : ''}</td>
       <td class="t">${esc(STATUS[r.status] || r.status)}${r.applied_at ? `<small>${esc(t(r.applied_at))}</small>` : ''}</td>
       <td>${r.status === 'applied' && PE ? `<button class="sm" data-undo="${esc(r.uuid)}">Undo</button>` : ''}</td></tr>`).join('')
    || `<tr><td colspan="${cols}" class="empty">Nothing found.</td></tr>`;
  const from = total ? page * PS + 1 : 0, to = Math.min(total, (page + 1) * PS);
  $('#info').textContent = total ? `${from.toLocaleString()}–${to.toLocaleString()} of ${total.toLocaleString()}` : '';
  $('#bPrev').disabled = page === 0; $('#bNext').disabled = to >= total;
  $('#tAll').classList.toggle('p', tab === 'all'); $('#tChg').classList.toggle('p', tab === 'changes');
  $('#tAll').setAttribute('aria-selected', tab === 'all'); $('#tChg').setAttribute('aria-selected', tab === 'changes');
}
const table = () => tab === 'all' ? 'activity_log' : 'subscriber_edits';
async function fetchRows(offset, limit) {
  const s = S(); if (!s) throw new Error('Not signed in');
  const q = query();
  const r = await fetch(s.url + table() + '?select=*' + (q ? '&' + q : '') + '&order=occurred_at.desc&offset=' + offset + '&limit=' + limit,
    { headers: { ...s.headers(), Prefer: 'count=exact' } });
  if (!r.ok) {
    const msg = r.status === 404 ? 'The activity log is not set up on the server yet (run 004_activity_log.sql).' : 'Could not load (' + r.status + ').';
    throw new Error(msg);
  }
  const range = r.headers.get('content-range') || '';
  return { list: await r.json(), total: +(range.split('/')[1] || 0) };
}
let seq = 0;
async function load() {
  const mine = ++seq;
  $('#tb').innerHTML = `<tr><td colspan="8" class="empty">Loading…</td></tr>`;
  try {
    const x = await fetchRows(page * PS, PS);
    if (mine !== seq) return;
    rows = x.list; total = x.total || rows.length;
    window.PE_EXTRA = tab === 'changes' ? rows : [];   /* so Undo finds the change on this page */
    draw();
  } catch (e) {
    if (mine !== seq) return;
    rows = []; total = 0; draw();
    $('#tb').innerHTML = `<tr><td colspan="8" class="empty">${esc(e.message)}</td></tr>`;
  }
}

/* ---------- CSV of everything the filters show (up to 20,000 lines) ---------- */
const cell = x => { const s = String(x == null ? '' : x); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
async function csv() {
  try {
    A.toast('Preparing the CSV…', '#0e7fc0');
    let all = [], off = 0;
    for (;;) {
      const x = await fetchRows(off, 1000);
      all = all.concat(x.list); off += 1000;
      if (x.list.length < 1000 || all.length >= 20000) break;
    }
    const iso = d => d ? new Date(d).toLocaleString('sv-SE').replace(' ', ' ') : '';
    const lines = tab === 'all'
      ? [['When (phone)', 'Received (server)', 'Clock warning', 'Reader', 'Name typed on the phone', 'Barangay', 'Subscriber', 'Website ID', 'What', 'Details']]
        .concat(all.map(r => [iso(r.occurred_at), iso(r.received_at), clockOff(r) ? 'yes' : '', who(r), r.reader_name, r.brgy, r.subscriber_name, r.web_id, ACTION[r.action] || r.action, details(r)]))
      : [['When (phone)', 'Received (server)', 'Clock warning', 'Reader', 'Barangay', 'Subscriber', 'Website ID', 'Change', 'Note', 'Status', 'Status time']]
        .concat(all.map(r => [iso(r.occurred_at), iso(r.received_at), clockOff(r) ? 'yes' : '', who(r), r.brgy, r.name, r.web_id, changes(r.changes).join('; '), r.note, STATUS[r.status] || r.status, iso(r.applied_at)]));
    const blob = new Blob(['﻿' + lines.map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (tab === 'all' ? 'activity-log-' : 'phone-account-changes-') + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    A.toast('✔ CSV saved: ' + all.length.toLocaleString() + ' lines' + (all.length >= 20000 ? ' (the first 20,000; narrow the filters for the rest)' : ''), '#16a34a');
  } catch (e) { A.toast(e.message, '#dc2626'); }
}

/* ---------- start ---------- */
function setDark(on) { document.body.classList.toggle('dark', on); $('#dk').textContent = on ? 'Light Mode' : 'Dark Mode'; try { localStorage.setItem('wm_dark', on ? '1' : '0'); } catch (e) {} }
function start() {
  setDark(localStorage.getItem('wm_dark') === '1');
  $('#dk').onclick = () => setDark(!document.body.classList.contains('dark'));
  $('#today').textContent = new Date().toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    tab = b.dataset.tab; page = 0; history.replaceState(null, '', tab === 'changes' ? '#changes' : '#'); drawWhat(); load();
  });
  $('#bRef').onclick = () => load();
  $('#bPrev').onclick = () => { if (page > 0) { page--; load(); } };
  $('#bNext').onclick = () => { if ((page + 1) * PS < total) { page++; load(); } };
  $('#bCsv').onclick = csv;
  $('#tb').addEventListener('click', e => { const b = e.target.closest('[data-undo]'); if (b && PE) PE.undo(b.dataset.undo); });
  window.PE_AFTER_UNDO = () => setTimeout(load, 800);
  drawFilters(); load();
  if (PE) PE.loadStaff().then(st => { window.PE_STAFF = st; if (Object.keys(st).length) { drawFilters(); draw(); } });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
