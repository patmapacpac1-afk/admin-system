(function () {
  const URL = 'https://lnokpwsvctavfrtwexec.supabase.co';
  const KEY = 'sb_publishable_IVC4wI1uvtVrlw2LgvgI-Q_A1mqXYKB';
  const KEYS = ['wm_subscribers_v1','wm_municipal_v1','wm_complaints_v1',
                'wm_cards_v1','wm_tariff_v1','wm_inventory_v1'];

  // New-style publishable keys are NOT JWTs, so send them as "apikey" only
  // (sending them as "Authorization: Bearer ..." makes Supabase reject the request).
  const H = { apikey: KEY };

  // Patch Storage.prototype (works in every browser; patching localStorage.setItem directly does not)
  const rawSet = Storage.prototype.setItem;
  const rawGet = Storage.prototype.getItem;
  const lsSet = (k, v) => rawSet.call(localStorage, k, v);
  const lsGet = k => rawGet.call(localStorage, k);

  let pulled = false;

  /* ---------- small status badge (bottom-left). Delete this block if you don't want it ---------- */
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

  /* ---------- push (debounced per key so saves arrive in order) ---------- */
  const timers = {};
  function push(k, v) {
    if (!pulled) return;                       // never overwrite the server with stale data
    clearTimeout(timers[k]);
    timers[k] = setTimeout(() => {
      let val;
      try { val = JSON.parse(v); } catch (e) { return; }
      fetch(URL + '/rest/v1/app_data?on_conflict=key', {
        method: 'POST',
        headers: { ...H, 'Content-Type': 'application/json',
                   Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: k, value: val, updated_at: new Date().toISOString() })
      }).then(r => {
        if (r.ok) { badge(true, 'Synced'); return; }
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
  try {
    const x = new XMLHttpRequest();
    x.open('GET', URL + '/rest/v1/app_data?select=key,value', false);
    Object.entries(H).forEach(([a, b]) => x.setRequestHeader(a, b));
    x.send();
    if (x.status === 200) {
      const have = new Set();
      JSON.parse(x.responseText).forEach(r => {
        have.add(r.key);
        if (KEYS.includes(r.key)) lsSet(r.key, JSON.stringify(r.value));
      });
      pulled = true;
      badge(true, 'Synced');
      // first run: upload whatever this browser already has
      KEYS.forEach(k => { const v = lsGet(k); if (v && !have.has(k)) push(k, v); });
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
    if (this === localStorage && KEYS.includes(k)) push(k, v);
  };

  /* ---------- 3) live feed from other devices ---------- */
  try {
    window.supabase.createClient(URL, KEY)
      .channel('app_data_live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_data' }, p => {
        const r = p.new;
        if (!r || !KEYS.includes(r.key)) return;
        let local = null;
        try { local = JSON.parse(lsGet(r.key)); } catch (e) {}
        if (norm(local) === norm(r.value)) return;   // our own save echoing back
        lsSet(r.key, JSON.stringify(r.value));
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
