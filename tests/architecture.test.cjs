/* Стражи архитектуры «Заготовка 3D»: порядок скриптов, чистота HTML,
   запрет отладочного мусора в рабочем коде и храповик размеров файлов.
   Только чтение файлов, без запуска браузера и eval. */
const fs = require('fs');
const path = require('path');

const root = process.argv[2] || path.join(__dirname, '..');
let ok = 0;
function t(name, fn){
  try{ fn(); ok++; console.log('PASS', name); }
  catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
}

function read(rel){ return fs.readFileSync(path.join(root, rel), 'utf8'); }
function scriptsOf(html){
  return [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(m => m[1].split(/[?#]/)[0]);
}
function idsOf(html){
  return [...html.matchAll(/<[^>]+\bid="([^"]+)"/g)].map(m => m[1]);
}

const EXPECTED_SCRIPTS = {
  'app.html': ['js/bg.js', 'js/tools.js', 'js/model.js', 'js/geom-core.js', 'js/face-core.js', 'js/face-solid.js', 'js/face-draw.js', 'js/face-tools.js', 'js/stock-tree.js', 'js/fixture.js', 'js/fixture-draw.js', 'js/fixture-view.js', 'js/fixture-ui.js', 'js/fixture-config.js', 'js/setup-view.js', 'js/tool-draw.js', 'js/views.js', 'js/datum.js', 'js/sketches.js', 'js/face-path.js', 'js/cam.js', 'js/tool-library.js', 'js/replay.js', 'js/exporters.js', 'js/projects.js', 'js/sketch-dims.js', 'js/side-features.js', 'js/setups.js', 'js/project-view.js', 'js/app.js'],
  'tools.html': ['js/bg.js', 'js/tools.js', 'js/model.js', 'js/fixture.js', 'js/face-path.js', 'js/cam.js', 'js/tool-library.js', 'js/tools-page.js'],
  'index.html': ['js/bg.js'],
  'help.html': ['js/bg.js']
};

t('архитектура: скрипты страниц идут в порядке зависимостей', () => {
  for(const [page, expected] of Object.entries(EXPECTED_SCRIPTS)){
    const got = scriptsOf(read(page));
    if(JSON.stringify(got) !== JSON.stringify(expected)){
      throw new Error(page + ': ' + got.join(', ') + ' (ожидалось ' + expected.join(', ') + ')');
    }
  }
});

t('архитектура: без inline-скриптов и inline-обработчиков, id уникальны', () => {
  for(const page of Object.keys(EXPECTED_SCRIPTS)){
    const html = read(page);
    if(/<script\b(?![^>]*\bsrc=)[^>]*>/i.test(html)) throw new Error(page + ': inline <script>');
    if(/<[a-z][^>]*\son(?:click|change|input|submit|load|error|focus|blur|keydown|keyup|keypress|mouseover|mouseout|mousedown|mouseup)\s*=/i.test(html)){
      throw new Error(page + ': inline-обработчик события');
    }
    const seen = new Set();
    for(const id of idsOf(html)){
      if(seen.has(id)) throw new Error(page + ': повторяется id="' + id + '"');
      seen.add(id);
    }
  }
});

const JS_FILES = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).sort();

t('архитектура: в рабочем коде нет console.*, debugger, eval и new Function', () => {
  const bad = [];
  for(const f of JS_FILES){
    const src = read('js/' + f);
    const re = /console\.(?:log|debug|info|warn|error|trace)\s*\(|\bdebugger\b|\beval\s*\(|new\s+Function\s*\(/g;
    let m;
    while((m = re.exec(src))){
      const line = src.slice(0, m.index).split('\n').length;
      bad.push('js/' + f + ':' + line + ' → ' + m[0].trim());
    }
  }
  if(bad.length) throw new Error('найдено: ' + bad.join(' | '));
});

t('архитектура: размеры больших файлов не растут (храповик)', () => {
  // Файлы больше 1000 строк разрешены только из этого списка и не должны расти.
  // Стало меньше — хорошо (лимит можно опустить вручную); стало больше — выносите код в модуль.
  const LIMITS = {
    'js/app.js': 3065,
    'js/views.js': 2030,
    'js/model.js': 1658,
    'js/cam.js': 1262,
    'js/tools-page.js': 806,
    'js/exporters.js': 720
  };
  const MAX_NEW_FILE = 1000;
  const grew = [];
  for(const f of JS_FILES){
    const rel = 'js/' + f;
    const lines = read(rel).split('\n').length;
    const limit = LIMITS[rel] || MAX_NEW_FILE;
    if(lines > limit) grew.push(rel + ': ' + lines + ' строк > лимита ' + limit);
  }
  if(grew.length) throw new Error('файлы выросли (выносите код в модули): ' + grew.join(' | '));
});

t('архитектура: модули не ссылаются на удалённые части (каталог/«Мои инструменты»)', () => {
  const toolsPage = read('js/tools-page.js');
  for(const dead of ['cardCatalog', 'cardLibrary', 'renderOwn', 'magazineCandidates', 'deleteUserTool', 'normUserField']){
    if(toolsPage.includes(dead)) throw new Error('tools-page.js: остался след удалённого «' + dead + '»');
  }
  if(toolsPage.includes('innerHTML') && !/esc\(/.test(toolsPage)) throw new Error('tools-page.js: innerHTML без экранирования');
});

console.log(ok + ' architecture tests passed');
