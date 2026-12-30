#!/usr/bin/env node
/* Покрытие строк ядра (js/tools.js, model.js, cam.js, exporters.js) через встроенный
   NODE_V8_COVERAGE, без внешних зависимостей. Запуск: npm run coverage.
   Порог: не ниже baseline (храповик только вверх) и общий минимум.
   Обновить baseline: node tests/coverage.cjs --update-baseline */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const TARGETS = ['js/tools.js', 'js/model.js', 'js/cam.js', 'js/exporters.js'];
const baselinePath = path.join(root, 'coverage-baseline.json');
const update = process.argv.includes('--update-baseline');
const MIN_OVERALL = 85;
const tmp = path.join(root, '.coverage-tmp');

function fail(msg, code = 2){
  console.error(msg);
  process.exit(code);
}

fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });

const run = spawnSync(process.execPath, [path.join(__dirname, 'run.cjs')], {
  cwd: root,
  env: Object.assign({}, process.env, { NODE_V8_COVERAGE: tmp }),
  encoding: 'utf8'
});
if(run.status !== 0){
  if(run.stdout) console.error(run.stdout);
  if(run.stderr) console.error(run.stderr);
  fail('Тесты упали — покрытие не считается', 1);
}

function walk(dir, out){
  for(const e of fs.readdirSync(dir, { withFileTypes: true })){
    const p = path.join(dir, e.name);
    if(e.isDirectory()) walk(p, out);
    else if(e.name.endsWith('.json')) out.push(p);
  }
  return out;
}

/* Диапазоны исполнения V8 по каждому целевому файлу. Каждый тестовый процесс грузит модуль
   заново, поэтому храним наборы диапазонов ПО ПРОЦЕССАМ отдельно (иначе счётчики разных
   процессов перемешиваются) и объединяем уже покрытые строки. */
const rangesByTarget = {};
TARGETS.forEach(t => { rangesByTarget[t] = []; });
for(const f of walk(tmp, [])){
  let data;
  try{ data = JSON.parse(fs.readFileSync(f, 'utf8')); }catch(_){ continue; }
  for(const script of (data.result || [])){
    let url = String(script.url || '').replace(/\\/g, '/');
    try{ url = decodeURIComponent(url); }catch(_){}
    const target = TARGETS.find(t => url.endsWith('/' + t));
    if(!target) continue;
    const ranges = [];
    for(const fn of (script.functions || [])){
      for(const rg of (fn.ranges || [])){
        ranges.push({ start: rg.startOffset, end: rg.endOffset, count: rg.count });
      }
    }
    if(ranges.length) rangesByTarget[target].push(ranges);
  }
}

function lineStats(target){
  const src = fs.readFileSync(path.join(root, target), 'utf8');
  const lines = src.split('\n');
  const starts = [];
  let off = 0;
  for(const l of lines){ starts.push(off); off += l.length + 1; }
  const instances = rangesByTarget[target];
  /* Самый внутренний (минимальный по длине) диапазон V8 в одном процессе: его счётчик и есть
     покрытие этой точки (внешний диапазон верхнего уровня всегда count=1 и не должен всё «крыть»). */
  function countAt(ranges, pos){
    let cnt = -1, bestLen = Infinity;
    for(const rg of ranges){
      if(rg.start <= pos && pos < rg.end){
        const len = rg.end - rg.start;
        if(len < bestLen){ bestLen = len; cnt = rg.count; }
      }
    }
    return cnt;
  }
  let nTot = 0, nCov = 0;
  for(let i = 0; i < lines.length; i++){
    const line = lines[i];
    const t = line.trim();
    if(!t || /^(\/\/|\/\*|\*|\*\/)/.test(t)) continue;
    const pos = starts[i] + line.indexOf(t[0]);
    let executable = false, covered = false;
    for(const ranges of instances){
      const cnt = countAt(ranges, pos);
      if(cnt >= 0){ executable = true; if(cnt > 0) covered = true; }
    }
    if(!executable) continue;
    nTot++;
    if(covered) nCov++;
  }
  return { covered: nCov, total: nTot, pct: nTot ? Math.round(nCov / nTot * 10000) / 100 : 0 };
}

const current = {};
let allCov = 0, allTot = 0;
for(const t of TARGETS){
  const st = lineStats(t);
  if(!st.total) fail('Нет данных покрытия для ' + t + ' — тесты не загрузили модуль?');
  current[t] = st;
  allCov += st.covered; allTot += st.total;
}
const overall = { covered: allCov, total: allTot, pct: allTot ? Math.round(allCov / allTot * 10000) / 100 : 0 };
const report = { files: current, overall };

fs.rmSync(tmp, { recursive: true, force: true });

if(update){
  fs.writeFileSync(baselinePath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('coverage-baseline.json обновлён:');
  for(const t of TARGETS) console.log(`  ${t}: ${current[t].covered}/${current[t].total} (${current[t].pct}%)`);
  console.log(`  всего: ${overall.covered}/${overall.total} (${overall.pct}%)`);
  process.exit(0);
}

if(!fs.existsSync(baselinePath)) fail('Нет coverage-baseline.json: запустите node tests/coverage.cjs --update-baseline');
const base = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
const problems = [];
for(const t of TARGETS){
  const cur = current[t], b = base.files && base.files[t];
  console.log(`${t}: ${cur.covered}/${cur.total} (${cur.pct}%)${b ? ' · baseline ' + b.pct + '%' : ''}`);
  if(!b) problems.push(t + ': нет в baseline');
  else if(cur.pct + 0.005 < b.pct) problems.push(`${t}: покрытие упало ${b.pct}% → ${cur.pct}%`);
}
console.log(`Всего: ${overall.covered}/${overall.total} (${overall.pct}%)`);
if(base.overall && overall.pct + 0.005 < base.overall.pct) problems.push(`общее покрытие упало ${base.overall.pct}% → ${overall.pct}%`);
if(overall.pct < MIN_OVERALL) problems.push(`общее покрытие ${overall.pct}% ниже минимума ${MIN_OVERALL}%`);
if(problems.length){
  console.error('\nПокрытие ниже порога:\n  ' + problems.join('\n  '));
  process.exit(2);
}
console.log('Покрытие в норме.');
