/* Проверка локальных ссылок и подключённых скриптов в HTML-страницах. */
const fs = require('fs');
const path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
let bad = 0, checked = 0;

for (const f of ['index.html', 'app.html', 'tools.html', 'help.html']) {
  const html = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const ref = m[1];
    if (/^(https?:|#|data:|mailto:)/.test(ref)) continue;
    checked++;
    const p = path.join(root, ref.split(/[?#]/)[0]);
    if (!fs.existsSync(p)) { console.log('MISSING', f, '->', ref); bad++; }
  }
}

const scripts = {
  'app.html': ['bg.js', 'tools.js', 'model.js', 'views.js', 'cam.js', 'tool-library.js', 'replay.js', 'exporters.js', 'app.js'],
  'tools.html': ['bg.js', 'tools.js', 'model.js', 'cam.js', 'tool-library.js', 'tools-page.js']
};
for (const [page, list] of Object.entries(scripts)) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const srcs = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1].split(/[?#]/)[0]);
  for (const s of list) {
    if (!srcs.includes('js/' + s)) { console.log('MISSING SCRIPT in ' + page + ':', s); bad++; }
  }
}

/* навигация: «Магазин станка» — отдельная страница, ссылка есть в шапке всех страниц */
for (const f of ['index.html', 'app.html', 'tools.html', 'help.html']) {
  const html = fs.readFileSync(path.join(root, f), 'utf8');
  if (!/href="tools\.html"/.test(html)) { console.log('NO LINK to tools.html in', f); bad++; }
}
const app = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
if (app.includes('id="toolOverlay"')) { console.log('OLD MODAL still in app.html'); bad++; }

if (bad) { console.log('FAIL links:', bad, 'broken'); process.exit(1); }
console.log(`PASS links: ${checked} local links and all scripts present`);
