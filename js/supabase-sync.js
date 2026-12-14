(function () {
  const URL = 'https://lnokpwsvctavfrtwexec.supabase.co';
  const KEY = 'sb_publishable_IVC4wI1uvtVrlw2LgvgI-Q_A1mqXYKB';
  const KEYS = ['wm_subscribers_v1','wm_municipal_v1','wm_complaints_v1',
                'wm_cards_v1','wm_tariff_v1','wm_inventory_v1'];
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };

  const rawSet = localStorage.setItem.bind(localStorage);
  const rawGet = localStorage.getItem.bind(localStorage);
  let pulled = false;

  function push(k, v) {
    if (!pulled) return;                       // never overwrite the server with stale data
    fetch(URL + '/rest/v1/app_data', {
      method: 'POST',
      headers: { ...H, 'Content-Type': 'application/json',
                 Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ key: k, value: JSON.parse(v),
                             updated_at: new Date().toISOString() })
    }).catch(e => console.warn('Sync failed', e));
  }

  // 1) Pull from Supabase BEFORE app.js runs (blocking, so no other changes needed)
  try {
    const x = new XMLHttpRequest();
    x.open('GET', URL + '/rest/v1/app_data?select=key,value', false);
    Object.entries(H).forEach(([a, b]) => x.setRequestHeader(a, b));
    x.send();
    if (x.status === 200) {
      const have = new Set();
      JSON.parse(x.responseText).forEach(r => {
        have.add(r.key); rawSet(r.key, JSON.stringify(r.value));
      });
      pulled = true;
      // first run: upload whatever this browser already has
      KEYS.forEach(k => { const v = rawGet(k); if (v && !have.has(k)) push(k, v); });
    }
  } catch (e) { console.warn('Supabase unreachable, using local data', e); }

  // 2) Push every save
  localStorage.setItem = function (k, v) {
    rawSet(k, v);
    if (KEYS.includes(k)) push(k, v);
  };

  // 3) Live feed from other devices
  window.supabase.createClient(URL, KEY)
    .channel('app_data')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_data' }, p => {
      const r = p.new; if (!r || !KEYS.includes(r.key)) return;
      const incoming = JSON.stringify(r.value);
      if (incoming === rawGet(r.key)) return;  // our own save echoing back
      rawSet(r.key, incoming);
      location.reload();
    }).subscribe();
})();
