/* Account changes from the phones (Supabase table subscriber_edits: mogpog-waterworks/supabase/004_activity_log.sql).
   A meter reader changes a subscriber's name, line status, meter status, remarks or opening reading in the phone app.
   No approval is needed; the website applies the change and tells the Admin.

   Admin only. On every Admin page:
   - waiting changes are applied to the Municipal list (and the register card's Initial Reading), oldest first:
     when the page opens, every 5 minutes, and at once when a phone sends one (live feed). The list is changed first,
     then the change is marked "applied" on the server (only while it is still waiting, so two office computers never
     both apply it). On the Municipal page this waits while a window (record, card) is open.
   - the bell lists them: name and opening reading in red; "the website had X" when the list already had another value
     (the phone's change still wins: the latest change wins); Undo puts the old value back.
   - every apply and undo is also written to the activity log (website.apply_edit / website.undo_edit).
   Before the SQL is run the table is missing: nothing happens.
   Load AFTER auth.js (and on the Municipal page after card.js and municipal.js). */
(function () {
'use strict';
const A = window.AUTH;
if (!A || !A.isAdmin || !A.user) return;

const PAGE = ((location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '')) || 'index';
const MK = 'wm_municipal_v1', CK = 'wm_cards_v1';
const FIELD = { name: 'Name', line: 'Line status', meter: 'Meter status', remarks: 'Remarks', opening: 'Opening reading' };
const RED = new Set(['name', 'opening']);          /* the name is how people are found; the opening reading changes bills */
const SEENK = 'wm_pe_seen_' + A.user.id;           /* bell items this Admin has seen (this browser only) */
const esc = A.esc, when = A.when;
const S = () => (window.SB_REST && window.SB_REST.headers() ? window.SB_REST : null);
const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const norm = v => String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toUpperCase();
const shown = v => { const t = String(v == null ? '' : v).trim(); return t ? '"' + t + '"' : 'empty'; };
const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });

let PENDING = [], RECENT = [], loaded = false, busy = false;
let STAFF = null;                                   /* login id -> {email, name}; from staff_directory() (005 SQL) */

/* ---------- who sent it: the login's name, not the name typed on the phone (a shared phone keeps one typed name) ---------- */
async function loadStaff() {
  if (STAFF) return STAFF;
  STAFF = {};
  const s = S(); if (!s) return STAFF;
  try {
    const r = await fetch(s.url + 'rpc/staff_directory', { method: 'POST', headers: { ...s.headers(), 'Content-Type': 'application/json' }, body: '{}' });
    if (r.ok) (await r.json()).forEach(u => { STAFF[u.id] = u; });
  } catch (e) { /* not set up yet: the typed name is used */ }
  return STAFF;
}
function who(sentBy, typed) {
  const u = STAFF && STAFF[sentBy];
  const t = String(typed || '').trim();
  if (!u) return t || 'A meter reader';
  return u.name + (t && norm(t) !== norm(u.name) ? ' ("' + t + '" on the phone)' : '');
}

/* ---------- the website's copy of a subscriber ---------- */
const onMuni = () => PAGE === 'municipal' && !!window.MUNI && !!window.RC;
const windowOpen = () => { const m = document.getElementById('m'); return PAGE === 'municipal' && !!(m && m.classList.contains('on')); };
function getSub(id) {
  if (onMuni()) return MUNI.get(id) || null;
  return rd(MK, []).find(r => r && r.id === id) || null;
}
function getOpening(id) {
  if (onMuni()) return RC.initial(id) || '';
  const c = rd(CK, {}); return c && c[id] ? c[id].initial || '' : '';
}
/* change the list (and the card); true when it was saved */
function writeSub(id, patch) {
  if (!Object.keys(patch).length) return true;
  if (onMuni()) {
    if (!MUNI.get(id)) return false;
    MUNI.update(id, patch);                         /* saves and redraws the page */
  } else {
    const L = rd(MK, []), i = L.findIndex(r => r && r.id === id);
    if (i < 0) return false;
    const r = { ...L[i], ...patch };
    Object.keys(patch).forEach(k => { if (r[k] === '' || r[k] == null) delete r[k]; });
    L[i] = r;
    try { localStorage.setItem(MK, JSON.stringify(L)); } catch (e) { return false; }
  }
  const now = rd(MK, []).find(r => r && r.id === id) || {};
  return Object.keys(patch).every(k => norm(now[k]) === norm(patch[k]));
}
function writeOpening(id, v) {
  if (onMuni()) return RC.setInitial(id, v);
  const sub = getSub(id); if (!sub) return false;
  const c = rd(CK, {}), C = c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  C[id] = C[id] || { kind: sub.type || 'Residential', addr: sub.brgy || '', meter: '', installed: '', initial: '', years: {} };
  C[id].initial = v == null ? '' : String(v);
  try { localStorage.setItem(CK, JSON.stringify(C)); return true; } catch (e) { return false; }
}

/* ---------- server ---------- */
async function setStatus(e, status, note) {
  const s = S(); if (!s) return false;
  const was = status === 'undone' ? 'applied' : 'pending';
  const body = { status }; if (note !== undefined) body.note = note;
  try {
    const r = await fetch(s.url + 'subscriber_edits?uuid=eq.' + encodeURIComponent(e.uuid) + '&status=eq.' + was, {
      method: 'PATCH', headers: { ...s.headers(), 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(body) });
    if (!r.ok) { console.warn('[phone edits] could not mark', status, r.status, await r.text()); return false; }
    return (await r.json()).length > 0;             /* empty: another computer already did it */
  } catch (x) { console.warn('[phone edits] could not mark', status, x); return false; }
}
function log(action, e, details) {
  const s = S(); if (!s) return;
  fetch(s.url + 'activity_log', {
    method: 'POST', headers: { ...s.headers(), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ uuid: uuid(), occurred_at: new Date().toISOString(), action, web_id: e.web_id, subscriber_name: e.name,
      details: { edit: e.uuid, ...details }, reader_name: A.user.name, device_id: 'website' })
  }).then(r => { if (!r.ok) r.text().then(t => console.warn('[phone edits] log', r.status, t)); }).catch(() => {});
}

async function load() {
  const s = S(); if (!s) return;
  try {
    const h = s.headers();
    const [a, b] = await Promise.all([
      fetch(s.url + 'subscriber_edits?select=*&status=eq.pending&order=occurred_at.asc&limit=500', { headers: h }),
      fetch(s.url + 'subscriber_edits?select=*&status=neq.pending&order=received_at.desc&limit=30', { headers: h })]);
    if (!a.ok) { if (a.status !== 404) console.warn('[phone edits]', a.status); return; }
    const was = new Set(PENDING.map(e => e.uuid).concat(RECENT.map(e => e.uuid)));
    PENDING = await a.json(); RECENT = b.ok ? await b.json() : [];
    await loadStaff();
    const fresh = PENDING.filter(e => !was.has(e.uuid));
    if (loaded && fresh.length) A.toast('📱 ' + fresh.length + ' account change' + (fresh.length === 1 ? '' : 's') + ' from a phone', '#0e7fc0');
    loaded = true;
    A.badge(); A.refreshPanel();
    applyAll();
  } catch (e) { console.warn('[phone edits]', e); }
}

/* ---------- apply waiting changes, oldest first ---------- */
async function applyAll() {
  if (busy || !PENDING.length || windowOpen()) return;
  busy = true;
  let done = 0, skipped = 0, failed = 0;
  try {
    for (const e of PENDING.slice()) {
      if (windowOpen()) break;
      const sub = getSub(e.web_id);
      if (!sub) {                                   /* deleted from the website meanwhile */
        if (await setStatus(e, 'skipped', 'The subscriber is no longer on the website.')) {
          skipped++; log('website.skip_edit', e, { reason: 'not on the website' });
        }
        continue;
      }
      const patch = {}, had = [];
      let opening;
      Object.entries(e.changes || {}).forEach(([f, c]) => {
        if (!FIELD[f] || !c || typeof c !== 'object') return;
        const now = f === 'opening' ? getOpening(e.web_id) : sub[f];
        /* the list already had another value (not the phone's "before", and not already the phone's new value) */
        if (norm(now) !== norm(c.from) && norm(now) !== norm(c.to)) had.push(FIELD[f] + ': the website had ' + shown(now));
        const to = c.to == null ? '' : String(c.to).trim();
        if (f === 'opening') opening = to; else patch[f] = to;
      });
      const ok = writeSub(e.web_id, patch) && (opening === undefined || writeOpening(e.web_id, opening));
      if (!ok) { failed++; continue; }              /* not saved (storage full?): tried again later */
      const note = had.length ? had.join('; ') : null;
      if (await setStatus(e, 'applied', note)) { done++; log('website.apply_edit', e, { changes: e.changes, note }); }
    }
  } finally { busy = false; }
  if (done || skipped) {
    A.toast('📱 ' + (done ? done + ' change' + (done === 1 ? '' : 's') + ' from a phone applied to the Municipal list' : '') +
      (skipped ? (done ? ' · ' : '') + skipped + ' skipped (subscriber no longer on the list)' : ''), '#16a34a');
    load();
  }
  if (failed) A.toast('Could not save ' + failed + ' change(s) from a phone (browser storage full?). Make a backup; they are tried again later.', '#dc2626');
}

/* ---------- Undo: put the phone's "before" value back, field by field ---------- */
async function undo(id) {
  const e = RECENT.find(x => x.uuid === id) || (window.PE_EXTRA || []).find(x => x.uuid === id);
  if (!e || e.status !== 'applied') return;
  if (windowOpen()) { A.toast('Close the open window first, then Undo.', '#d97706'); return; }
  const sub = getSub(e.web_id);
  if (!sub) { A.toast(e.name + ' is no longer on the Municipal list; nothing to undo.', '#d97706'); return; }
  const back = {}, kept = [];
  let opening;
  Object.entries(e.changes || {}).forEach(([f, c]) => {
    if (!FIELD[f] || !c) return;
    const now = f === 'opening' ? getOpening(e.web_id) : sub[f];
    if (norm(now) !== norm(c.to)) { kept.push(FIELD[f] + ' (changed again since: now ' + shown(now) + ')'); return; }
    const from = c.from == null ? '' : String(c.from).trim();
    if (f === 'opening') opening = from; else back[f] = from;
  });
  if (!Object.keys(back).length && opening === undefined) {
    alert('Nothing to undo: ' + kept.join(', ') + '.'); return;
  }
  const list = Object.keys(back).map(f => FIELD[f] + ' back to ' + shown(back[f]))
    .concat(opening !== undefined ? ['Opening reading back to ' + shown(opening)] : []);
  if (!confirm('Undo the phone change for ' + e.name + '?\n\n' + list.join('\n') + (kept.length ? '\n\nNot undone: ' + kept.join(', ') : ''))) return;
  const ok = writeSub(e.web_id, back) && (opening === undefined || writeOpening(e.web_id, opening));
  if (!ok) { A.toast('Could not save (browser storage full?). Nothing was undone.', '#dc2626'); return; }
  if (!(await setStatus(e, 'undone'))) {
    A.toast('The list was changed back, but the server did not take the Undo (no connection, or already undone on another computer).', '#d97706');
  } else {
    log('website.undo_edit', e, { restored: back, opening: opening === undefined ? undefined : opening, kept });
    A.toast('↩ Undone: ' + e.name, '#16a34a');
  }
  load();
  if (window.PE_AFTER_UNDO) window.PE_AFTER_UNDO();
}

/* ---------- the bell ---------- */
const seen = () => new Set(rd(SEENK, []));
const items = () => PENDING.slice().reverse().concat(RECENT).slice(0, 30);
function unseen() { const s = seen(); return items().filter(e => e.status !== 'undone' && !s.has(e.uuid)).length; }
function seenAll() {
  const s = seen(); items().forEach(e => s.add(e.uuid));
  try { localStorage.setItem(SEENK, JSON.stringify([...s].slice(-500))); } catch (e) {}
  A.badge();
}
const BADGE = {
  pending: '<span class="nbd p">⏳ Not applied yet</span>', applied: '<span class="nbd a">✔ Applied</span>',
  skipped: '<span class="nbd r">✖ Skipped</span>', undone: '<span class="nbd g">↩ Undone</span>'
};
function changeLines(e) {
  return Object.entries(e.changes || {}).filter(([f]) => FIELD[f]).map(([f, c]) =>
    `<li class="${RED.has(f) ? 'pe-red' : ''}"><b>${FIELD[f]}:</b> ${esc(shown(c && c.from))} → ${esc(shown(c && c.to))}</li>`).join('');
}
function card(e, isNew) {
  const red = Object.keys(e.changes || {}).some(f => RED.has(f));
  const fields = Object.keys(e.changes || {}).filter(f => FIELD[f]).map(f => FIELD[f].toLowerCase()).join(', ');
  return `<div class="nc pe${red ? ' pe-redc' : ''}${isNew ? ' new' : ''}">
   <div class="nct"><span><b>${esc(who(e.sent_by, e.reader_name))}</b> <small>(phone app)</small> changed ${esc(fields)}</span><span class="nrt">${BADGE[e.status] || ''}</span></div>
   <div class="ncl">${esc(e.name)}</div><small>${esc(e.brgy)} · ${esc(when(e.occurred_at))}</small>
   <ul class="pech">${changeLines(e)}</ul>
   ${e.note ? `<small class="pe-note">⚠ ${esc(e.note)}</small>` : ''}
   ${e.status === 'pending' ? '<small>Applied automatically in a moment' + (PAGE === 'municipal' ? ' (when no window is open).' : '.') + '</small>' : ''}
   ${e.status === 'applied' ? `<div class="row"><button data-pe-undo="${esc(e.uuid)}">Undo</button></div>` : ''}</div>`;
}
function html() {
  const L = items(); if (!loaded && !L.length) return '';
  const s = seen();
  return `<h3 class="ah">Changes from phones (${L.length})<a class="nclr" href="activity.html#changes">Activity log</a></h3>` +
    (L.map(e => card(e, !s.has(e.uuid) && e.status !== 'undone')).join('') || '<div class="apempty">No changes from phones yet.</div>');
}
function click(t) { if (t && t.dataset && t.dataset.peUndo) undo(t.dataset.peUndo); }

/* ---------- start ---------- */
window.PE = { html, click, unseen, seenAll, undo, load, who, loadStaff, FIELD, RED, shown, items: () => items() };
setTimeout(load, 1200);
setInterval(load, 5 * 60 * 1000);
/* when a window on the Municipal page closes, apply what was waiting */
if (PAGE === 'municipal') { const m = document.getElementById('m'); if (m) new MutationObserver(() => { if (!windowOpen()) setTimeout(applyAll, 600); }).observe(m, { attributes: true, attributeFilter: ['class'] }); }
/* live feed: a phone's change arrives at once (the table is on supabase_realtime) */
try {
  const sb = A.sb();
  if (sb) {
    let t = null;
    sb.channel('subscriber_edits_live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriber_edits' }, () => { clearTimeout(t); t = setTimeout(load, 400); })
      .subscribe(st => { if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') console.warn('[phone edits] live feed:', st); });
  }
} catch (e) { console.warn('[phone edits] live feed not started', e); }
})();
