/* Loading placeholders ("skeletons"). On a reload the page frame shows first, and the numbers, charts and lists
   are drawn only after the data has downloaded (supabase-sync.js), so they used to vanish and pop back.
   This runs before that download: every empty stats row, chart panel and table gets grey placeholder shapes.
   The page's own scripts replace them when they draw; anything left over is removed once the page has loaded.
   Load it as the FIRST script at the end of <body>, before supabase-js. Styles: css/theme.css (.sk). */
(function () {
'use strict';
const b = document.body;
if (!b) return;
b.classList.add('sk-loading');
const empty = el => !el.children.length && !el.textContent.trim();
const card = n => Array.from({ length: n }, () => '<div class="sk sk-stat" aria-hidden="true"><i class="sk sk-l"></i><i class="sk sk-n"></i></div>').join('');
const panel = '<div class="sk-p" aria-hidden="true"><i class="sk sk-h"></i><i class="sk sk-l"></i><i class="sk sk-box"></i></div>';
const rows = n => Array.from({ length: n }, (_, i) => `<tr class="sk-row" aria-hidden="true"><td colspan="20"><i class="sk sk-line" style="width:${70 + (i * 37) % 30}%"></i></td></tr>`).join('');
document.querySelectorAll('main .stats').forEach(el => { if (empty(el)) el.innerHTML = card(6); });
document.querySelectorAll('main .panel, main .offs').forEach(el => { if (empty(el)) el.innerHTML = panel; });
document.querySelectorAll('main tbody').forEach(el => { if (empty(el)) el.innerHTML = rows(8); });
const live = document.createElement('span');
live.className = 'sk-sr'; live.setAttribute('role', 'status'); live.textContent = 'Loading…';
b.appendChild(live);
/* after every page script has run: drop what was not replaced */
function done() {
  document.querySelectorAll('.sk-stat, .sk-p, .sk-row').forEach(e => e.remove());
  b.classList.remove('sk-loading'); live.remove();
}
document.addEventListener('DOMContentLoaded', () => setTimeout(done, 0));
})();
