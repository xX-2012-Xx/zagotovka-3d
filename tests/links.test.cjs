/* Проверка локальных ссылок и подключённых скриптов в HTML-страницах. */
const fs = require('fs');
const path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
let bad = 0, checked = 0;

for (const f of ['index.html', 'app.html', 'help.html']) {
  const html = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const ref = m[1];
    if (/^(https?:|#|data:|mailto:)/.test(ref)) continue;
    checked++;
    const p = path.join(root, ref.split('#')[0]);
    if (!fs.existsSync(p)) { console.log('MISSING', f, '->', ref); bad++; }
  }
}

const app = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
for (const s of ['bg.js', 'tools.js', 'model.js', 'views.js', 'cam.js', 'replay.js', 'exporters.js', 'app.js']) {
  if (!app.includes('src="js/' + s + '"')) { console.log('MISSING SCRIPT in app.html:', s); bad++; }
}

if (bad) { console.log('FAIL links:', bad, 'broken'); process.exit(1); }
console.log(`PASS links: ${checked} local links and all scripts present`);
