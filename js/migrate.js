const fs = require('fs');
const URL = process.env.SUPABASE_URL;          // https://xxxx.supabase.co
const KEY = process.env.SUPABASE_SERVICE_KEY;  // Project Settings > API > service_role
const b = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const rows = Object.entries(b.data)
  .filter(([k, v]) => v != null)
  .map(([key, v]) => ({ key, value: JSON.parse(v) }));
fetch(`${URL}/rest/v1/app_data?on_conflict=key`, {
  method: 'POST',
  headers: { apikey: KEY, Authorization: `Bearer ${KEY}`,
    'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
  body: JSON.stringify(rows)
}).then(async r => console.log(r.status, await r.text()));