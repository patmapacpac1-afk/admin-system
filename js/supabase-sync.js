(function () {
  const URL = 'https://lnokpwsvctavfrtwexec.supabase.co';
  const KEY = 'sb_publishable_IVC4wI1uvtVrlw2LgvgI-Q_A1mqXYKB';
  const KEYS = ['wm_subscribers_v1','wm_municipal_v1','wm_complaints_v1',
                'wm_cards_v1','wm_tariff_v1','wm_inventory_v1','wm_notifs_v1'];

  // Patch Storage.prototype (works in every browser; patching localStorage.setItem directly does not)
  const rawSet = Storage.prototype.setItem;
  const rawGet = Storage.prototype.getItem;
  const lsSet = (k, v) => rawSet.call(localStorage, k, v);
  const lsGet = k => rawGet.call(localStorage, k);

  /* ---------- the logged-in user's login ----------
     Every request carries the user's access token, so Supabase sees a logged-in staff member
     (role "authenticated") and Row Level Security on app_data can shut everyone else out.
     The publishable key still goes as "apikey"; it must never be sent as "Authorization: Bearer"
     (it is not a JWT, and Supabase rejects it there). The user's token is a JWT, so that is fine.
     The session is saved by supabase-js (login.html / auth.js) under this key. */
  const SBK = 'sb-' + URL.replace(/^https?:\/\//, '').split('.')[0] + '-auth-token';
  const session = () => { try { const s = JSON.parse(lsGet(SBK)); return s && s.access_token ? s : null; } catch (e) { return null; } };
  const fresh = s => !!s && s.expires_at * 1000 > Date.now() + 60000;   // good for at least another minute

  // This file runs before auth.js, so if the saved login has expired (e.g. the computer was off overnight)
  // renew it here and save it back where supabase-js will find it.
  function renew(s) {
    try {
      const x = new XMLHttpRequest();
      x.open('POST', URL + '/auth/v1/token?grant_type=refresh_token', false);
      x.setRequestHeader('apikey', KEY);
      x.setRequestHeader('Content-Type', 'application/json');
      x.send(JSON.stringify({ refresh_token: s.refresh_token }));
      if (x.status !== 200) { console.warn('[sync] could not renew login', x.status); return null; }
      const n = JSON.parse(x.responseText);
      if (!n.expires_at) n.expires_at = Math.floor(Date.now() / 1000) + (n.expires_in || 3600);
      lsSet(SBK, JSON.stringify(n));
      return n;
    } catch (e) { console.warn('[sync] could not renew login', e); return null; }
  }
  function loginAtStart() {
    const s = session();
    if (fresh(s)) return s.access_token;
    const n = s && s.refresh_token ? renew(s) : null;
    return fresh(n) ? n.access_token : null;
  }
  const token = () => { const s = session(); return s ? s.access_token : null; };   // auth.js keeps it renewed while the page is open
  const H = tok => ({ apikey: KEY, Authorization: 'Bearer ' + tok });
  // For other tables (not app_data), e.g. the phone readings in card.js: the address and the logged-in headers.
  window.SB_REST = { url: URL + '/rest/v1/', headers: () => { const t = token(); return t ? H(t) : null; } };

  let pulled = false;

  // "dirty" flag = this browser has a save the server may not have received yet.
  // On the next page load, dirty data is uploaded instead of being overwritten by the server copy.
  const DIRTY = k => '_wm_sync_dirty_' + k;
  const isDirty = k => lsGet(DIRTY(k)) !== null;
  const stamp = {};            // latest save number per key

  /* ---------- small status badge (css/theme.css puts it bottom-right). Delete this block if you don't want it ---------- */
  let badgeEl = null;
  function badge(ok, msg) {
    const make = () => {
      if (!badgeEl) {
        badgeEl = document.createElement('div');
        badgeEl.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;padding:3px 9px;' +
          'border-radius:12px;font:12px sans-serif;color:#fff;opacity:.9;pointer-events:none';
        const st = document.createElement('style');
        st.textContent = '@media print{.sync-badge{display:none!important}}';
        badgeEl.className = 'sync-badge';
        document.head.appendChild(st);
        document.body.appendChild(badgeEl);
      }
      badgeEl.style.background = ok ? '#16a34a' : '#dc2626';
      badgeEl.textContent = (ok ? '● ' : '● ') + msg;
    };
    if (document.body) make(); else document.addEventListener('DOMContentLoaded', make);
  }

  // key order in JSON can differ after a round-trip through Postgres, so compare in a stable form
  const norm = v => JSON.stringify(v, (k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.keys(x).sort().reduce((o, n) => (o[n] = x[n], o), {}) : x);

  /* ---------- notices: combine copies instead of replacing ----------
     Every save sends the WHOLE list, and the last save wins. For most lists one person edits at a time, but the
     bell's notice list (wm_notifs_v1) is written by everyone, often at the same moment. So for that list the two
     copies are combined, notice by notice (matched by id), whenever they meet: at page load, before each save,
     and when another computer's save arrives. Rules: a decided delete request beats "waiting"; seen / read /
     hidden marks are added together; the list is cut the same way everywhere (every waiting request plus the 300
     newest of the rest - keep in step with trim in auth.js). The result is the same whichever copy comes first,
     so the computers stop sending once they agree. */
  const uni = (x, y) => [...new Set([...(x || []), ...(y || [])])].sort();
  const decided = n => n.status === 'approved' || n.status === 'rejected';
  function mergeNotifs(a, b) {
    const m = new Map();
    [].concat(Array.isArray(a) ? a : [], Array.isArray(b) ? b : []).forEach(n => {
      if (!n || !n.id) return;
      const o = m.get(n.id);
      if (!o) { m.set(n.id, { ...n }); return; }
      const r = { ...o, ...n };
      const w = decided(o) && decided(n) ? ((o.decidedAt || '') >= (n.decidedAt || '') ? o : n) : decided(o) ? o : n;
      r.status = w.status; if (w.decidedAt) r.decidedAt = w.decidedAt; else delete r.decidedAt;
      ['seenBy', 'readBy', 'hiddenBy'].forEach(f => { const u = uni(o[f], n[f]); if (u.length) r[f] = u; else delete r[f]; });
      if (o.seen || n.seen) r.seen = true;
      m.set(n.id, r);
    });
    const all = [...m.values()].map(n => { ['seenBy', 'readBy', 'hiddenBy'].forEach(f => { if (n[f]) n[f] = uni(n[f]); }); return n; })
      .sort((x, y) => (y.at || '').localeCompare(x.at || '') || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
    const old = all.filter(n => n.status !== 'pending').slice(0, 300);
    return all.filter(n => n.status === 'pending' || old.includes(n));
  }
  const MERGE = { wm_notifs_v1: mergeNotifs };
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  const changed = () => window.dispatchEvent(new Event('wm-notifs'));   // refresh the bell (only the notice list is combined)

  /* ---------- push (debounced per key so saves arrive in order) ---------- */
  const timers = {};
  // for a combined list: fetch the server copy, combine it with ours, keep the result here too, then send it
  function combined(k, tok) {
    return fetch(URL + '/rest/v1/app_data?select=value&key=eq.' + encodeURIComponent(k), { headers: H(tok) })
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(rows => {
        const local = parse(lsGet(k)), val = MERGE[k](local, rows[0] ? rows[0].value : []);
        if (norm(val) !== norm(local)) { lsSet(k, JSON.stringify(val)); changed(k); }
        return val;
      })
      .catch(e => { console.warn('[sync] could not read the server copy before saving', k, e); return parse(lsGet(k)); });
  }
  function push(k, v) {
    if (!pulled) return;                       // never overwrite the server with stale data
    const mine = stamp[k] = (stamp[k] || 0) + 1;
    clearTimeout(timers[k]);
    timers[k] = setTimeout(async () => {
      let val;
      try { val = JSON.parse(v); } catch (e) { return; }
      const tok = token();
      if (!tok) { badge(false, 'Not saved to server - not logged in'); return; }   // stays "dirty", uploaded on the next load
      if (MERGE[k]) { val = await combined(k, tok); if (stamp[k] !== mine) return; }   // a newer save took over
      fetch(URL + '/rest/v1/app_data?on_conflict=key', {
        method: 'POST',
        headers: { ...H(tok), 'Content-Type': 'application/json',
                   Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: k, value: val, updated_at: new Date().toISOString() })
      }).then(r => {
        if (r.ok) {
          if (stamp[k] === mine) localStorage.removeItem(DIRTY(k));   // nothing newer waiting
          badge(true, 'Synced'); return;
        }
        r.text().then(t => {
          console.warn('[sync] save failed', r.status, t);
          badge(false, 'Save failed (' + r.status + ') - see Console');
        });
      }).catch(e => {
        console.warn('[sync] save failed', e);
        badge(false, 'Save failed - no connection');
      });
    }, 250);
  }

  /* ---------- 1) pull from Supabase BEFORE app.js runs ---------- */
  const tok0 = loginAtStart();
  if (!tok0) {
    // not logged in (auth.js sends the user to the login page), or the login could not be renewed (offline)
    console.warn('[sync] no valid login, using local data');
    badge(false, 'Not syncing - not logged in');
  } else try {
    const x = new XMLHttpRequest();
    x.open('GET', URL + '/rest/v1/app_data?select=key,value', false);
    Object.entries(H(tok0)).forEach(([a, b]) => x.setRequestHeader(a, b));
    x.send();
    if (x.status === 200) {
      const have = new Set();
      JSON.parse(x.responseText).forEach(r => {
        have.add(r.key);
        if (!KEYS.includes(r.key)) return;
        if (isDirty(r.key) && lsGet(r.key) !== null) {         // unsent local save wins...
          if (MERGE[r.key]) lsSet(r.key, JSON.stringify(MERGE[r.key](parse(lsGet(r.key)), r.value)));   // ...but notices are combined
          return;
        }
        lsSet(r.key, JSON.stringify(r.value));
      });
      pulled = true;
      badge(true, 'Synced');
      // upload anything the server doesn't have yet, and any unsent local saves
      KEYS.forEach(k => {
        const v = lsGet(k);
        if (v && (!have.has(k) || isDirty(k))) push(k, v);
      });
    } else {
      console.warn('[sync] could not load data', x.status, x.responseText);
      badge(false, 'Not syncing (' + x.status + ') - see Console');
    }
  } catch (e) {
    console.warn('[sync] Supabase unreachable, using local data', e);
    badge(false, 'Not syncing - offline');
  }

  /* ---------- 2) push every save ---------- */
  Storage.prototype.setItem = function (k, v) {
    rawSet.call(this, k, v);
    if (this === localStorage && KEYS.includes(k)) {
      rawSet.call(localStorage, DIRTY(k), '1');
      push(k, v);
    }
  };

  /* ---------- 3) live feed from other devices ---------- */
  // The live feed also has to carry the user's login (Row Level Security applies to it too),
  // and be given the new one each time auth.js renews it (about once an hour).
  if (tok0) try {
    const live = window.supabase.createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });   // live feed only; login is handled in auth.js
    let liveTok = null;
    const liveAuth = () => {
      const t = token();
      if (t && t !== liveTok) { liveTok = t; try { live.realtime.setAuth(t); } catch (e) { console.warn('[sync] live feed login', e); } }
    };
    liveAuth();
    setInterval(liveAuth, 60000);
    live.channel('app_data_live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_data' }, p => {
        const r = p.new;
        if (!r || !KEYS.includes(r.key)) return;
        let local = null;
        try { local = JSON.parse(lsGet(r.key)); } catch (e) {}
        if (norm(local) === norm(r.value)) return;   // our own save echoing back
        if (MERGE[r.key]) {                          // combine, and send back anything the other copy was missing
          const val = MERGE[r.key](local, r.value);
          if (norm(val) !== norm(local)) { lsSet(r.key, JSON.stringify(val)); changed(r.key); }
          if (norm(val) !== norm(r.value)) { lsSet(DIRTY(r.key), '1'); push(r.key, JSON.stringify(val)); }
          return;
        }
        lsSet(r.key, JSON.stringify(r.value));
        if (r.key === 'wm_notifs_v1') { window.dispatchEvent(new Event('wm-notifs')); return; }   // just refresh the bell
        location.reload();
      })
      .subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')
          console.warn('[sync] live feed problem:', status);
      });
  } catch (e) {
    console.warn('[sync] live feed not started', e);
  }
})();
