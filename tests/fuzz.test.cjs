/* Fuzz-тест «Заготовка 3D»: случайные заготовки, операции, инструменты и магазин.
   Проверяем: normalize идемпотентна и не падает, validate/summary не бросают,
   CAM не падает на мусорных комбинациях, а если УП собрана — она проходит
   инварианты Fanuc 0i-MF (без A/B/C, G41/G42, G5.1/G8.1; разряды и точка). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = process.argv[2] || path.join(__dirname, '..', 'js');
global.window = global;
function load(file){
  const full = path.join(root, file);
  vm.runInThisContext(fs.readFileSync(full, 'utf8'), { filename: full });
}
load('tools.js');
load('model.js');
load('fixture.js');
load('face-path.js');
load('cam.js');
const M = window.ZagModel;
const T = window.ZagTools;
const C = window.ZagCam;

let ok = 0;
function t(name, fn){
  try{ fn(); ok++; console.log('PASS', name); }
  catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
}

let seed = 0x5EED1234;
function rnd(){
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const rf = (a, b) => Math.round((a + rnd() * (b - a)) * 100) / 100;

const ALLOWED_G = new Set(['0', '1', '2', '3', '17', '21', '28', '40', '43', '49', '54', '55', '56', '57', '58', '59', '80', '81', '83', '84', '90', '91', '94', '98']);
const COORD = new Set(['X', 'Y', 'Z', 'I', 'J', 'K', 'R', 'Q']);
const INT = new Set(['G', 'M', 'S', 'T', 'H', 'D', 'N', 'O', 'P', 'L']);

/* Возвращает список нарушений формата/правил Fanuc в готовой УП. */
function checkGcode(code){
  const bad = [];
  const lines = String(code).split('\n');
  if(lines[0].trim() !== '%' || lines[lines.length - 1] !== '%' && lines[lines.length - 2].trim() !== '%') bad.push('нет строк % в начале/конце');
  lines.forEach((raw, idx) => {
    const s = raw.trim();
    if(!s || s === '%') return;
    if(/^\(/.test(s)){
      if(!/\)$/.test(s)) bad.push('L' + (idx + 1) + ': комментарий не закрыт');
      if(s.length > 40) bad.push('L' + (idx + 1) + ': комментарий длиннее 40 знаков');
      if(/[^\x20-\x7E]/.test(s)) bad.push('L' + (idx + 1) + ': не-ASCII в комментарии');
      return;
    }
    const line = s.replace(/\([^)]*\)/g, '').trim();
    if(!line) return;
    if(/[^A-Z0-9. \-]/.test(line)){ bad.push('L' + (idx + 1) + ': лишние символы: ' + line); return; }
    /* возврат в ноль G91 G28 Z0 / X0 Y0 — штатно целыми нулями, без точки */
    if(/^G91 G28 (Z0|X0 Y0)$/.test(line)) return;
    const words = [...line.matchAll(/([A-Z])(-?\d*\.?\d+)/g)];
    if(words.map(m => m[0]).join('') !== line.replace(/ /g, '')){
      bad.push('L' + (idx + 1) + ': не разобраны слова: ' + line);
      return;
    }
    for(const m of words){
      const letter = m[1], val = m[2];
      if(COORD.has(letter)){
        if(!/^-?\d+\.\d{3}$/.test(val)) bad.push('L' + (idx + 1) + ': ' + m[0] + ' — нужно 3 знака после точки');
      } else if(letter === 'F'){
        if(!/^-?\d+\.\d$/.test(val)) bad.push('L' + (idx + 1) + ': ' + m[0] + ' — нужен 1 знак после точки');
      } else if(INT.has(letter)){
        if(!/^-?\d+$/.test(val)) bad.push('L' + (idx + 1) + ': ' + m[0] + ' — должно быть целое');
        if(letter === 'G' && !ALLOWED_G.has(String(Number(val)))) bad.push('L' + (idx + 1) + ': запрещённый/неизвестный код ' + m[0]);
      } else {
        bad.push('L' + (idx + 1) + ': запрещённая буква ' + letter + ' (' + m[0] + ')');
      }
    }
  });
  return bad;
}

function genOps(s){
  const ops = [];
  const hasHole = s.stock.holes.length > 0;
  const kinds = ['hole', 'thread', 'hole', 'pocket', 'slot', 'face', 'chamfer_outer'];
  if(hasHole) kinds.push('chamfer_hole', 'step');
  const n = ri(0, hasHole ? 4 : 3);
  for(let i = 0; i < n; i++){
    const kind = pick(kinds);
    const p = { x: rf(25, 55), y: rf(18, 38) };
    if(kind === 'hole') ops.push({ type: 'hole', x: p.x, y: p.y, d: rf(3, 8), depth: pick([0, rf(2, 6)]), through: rnd() < 0.4, steps: [] });
    else if(kind === 'thread') ops.push({ type: 'thread', x: p.x, y: p.y, d: pick([6, 8]), pitch: pick([1, 1.25]), depth: 0, through: true });
    else if(kind === 'pocket') ops.push({ type: 'pocket', x: rf(38, 52), y: rf(24, 34), w: rf(10, 20), h: rf(8, 14), r: rf(0, 3), depth: rf(1, 3) });
    else if(kind === 'slot') ops.push({ type: 'slot', x: rf(25, 40), y: rf(24, 34), w: rf(12, 22), h: rf(4, 8), depth: rf(1, 3), angle: pick([0, 45, 90]) });
    else if(kind === 'face') ops.push({ type: 'face', depth: rf(0.5, 1.5), finishAllowance: rf(0.1, 0.3), stepover: rf(0.4, 0.8) });
    else if(kind === 'chamfer_outer') ops.push({ type: 'chamfer_outer', depth: rf(0.5, 1) });
    else if(kind === 'chamfer_hole'){
      const h = s.stock.holes[0];
      ops.push({ type: 'chamfer_hole', x: h.x, y: h.y, edgeD: h.d, depth: rf(0.5, 1), holeRef: { kind: 'stock', index: 0 } });
    } else {
      const h = s.stock.holes[0];
      ops.push({ type: 'step', x: h.x, y: h.y, pilotD: Math.max(4, h.d - 2), stepD: h.d + 4, depth: rf(1, 2), holeRef: { kind: 'stock', index: 0 } });
    }
  }
  return ops;
}

function randomRaw(){
  const s = M.defaultState();
  /* заготовка: чаще брусок с рабочими размерами, иногда другие формы */
  if(rnd() < 0.65){
    s.stock = M.newStock('box');
    s.stock.x = ri(70, 120); s.stock.y = ri(45, 90); s.stock.z = ri(10, 30); s.stock.r = rf(0, 8);
  } else {
    const shape = pick(['cyl', 'hex', 'prism', 'revolve']);
    s.stock = M.newStock(shape);
    if(shape === 'cyl'){ s.stock.dia = ri(40, 110); s.stock.z = ri(10, 40); }
    else if(shape === 'hex'){ s.stock.s = ri(30, 90); s.stock.z = ri(10, 40); }
    else if(shape === 'prism'){ const w = ri(40, 90), h = ri(25, 70); s.stock.points = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; s.stock.z = ri(8, 30); }
    else { const L = ri(30, 70), r = ri(12, 35); s.stock.axis = pick(['x', 'y']); s.stock.points = [{ x: 0, y: r }, { x: L, y: r }, { x: L, y: Math.max(4, r - 8) }, { x: 0, y: Math.max(4, r - 8) }]; s.stock.z = r; }
  }
  /* готовые отверстия: внутри разумной зоны, чтобы чаще получалась валидная УП */
  s.stock.holes = [];
  for(let i = ri(0, 2); i > 0; i--){
    s.stock.holes.push({ x: rf(20, 55), y: rf(18, 38), d: rf(5, 12), depth: pick([0, rf(4, 8)]), through: rnd() < 0.4, steps: [] });
  }
  if(rnd() < 0.2) s.stock.holes[0] = { x: 40, y: 30, d: 10, depth: 5, through: false, steps: [{ d: 16, depth: 2 }] };
  const isBox = s.stock.shape === 'box';
  s.origin = { xy: isBox ? 'bl' : pick(['bl', 'br', 'center', 'tl', 'tr']), z: pick(['top', 'bottom']) };
  s.wcs = pick(['G54', 'G55', 'G56', 'G57', 'G58', 'G59']);
  s.material = pick(Object.keys(C.MATERIALS));
  s.programNo = pick([1, 7, 999, 99999, 0]);
  s.programName = pick(['Деталь', 'PLATE 12', '<b>test</b>', '', 'Очень длинное название программы для проверки обрезки']);
  s.ops = genOps(s);
  /* свои инструменты (в программу не подставляем, чтобы не ломать совместимость типов — только для магазина/плана) */
  if(rnd() < 0.6){
    const kind = pick(['endmill', 'facemill', 'drill', 'tap', 'chamfer']);
    const sub = T.defaultSubtypeForKind(kind);
    const def = T.defaultsForKind(kind, sub);
    const d = rf(3, 20);
    const u = Object.assign({ id: 'u1', kind, subtype: sub, name: 'Свой ' + kind, d }, def);
    if(u.rc != null) u.rc = Math.min(u.rc, d / 2);
    if(u.tipR != null) u.tipR = Math.min(u.tipR, d / 2);
    s.tools = [u];
  }
  /* магазин и ручные T */
  s.magazine = Array(M.MAG_SLOTS).fill(null);
  const keys = ['cat:mill-8', 'cat:drill-8.5', 'cat:tap-m6', 'cat:face-63-eap', 'cat:chamfer-10-90', 'cat:nope', 'lib:u1', 'custom:endmill:10', null];
  for(let i = 0; i < 4; i++) s.magazine[ri(0, M.MAG_SLOTS - 1)] = pick(keys);
  s.toolTno = rnd() < 0.3 ? { 'cat:mill-8': pick([0, 1, 10, 24, 25, 99]), 'lib:u1': 7 } : {};
  /* прижимы/подкладки и лимиты станка */
  s.fixture.clamps = rnd() < 0.15 ? [{ x: ri(50, 70), y: ri(5, 20), w: ri(10, 20), h: ri(5, 15) }] : [];
  s.fixture.parallels = rnd() < 0.15 ? [{ x: ri(50, 70), y: ri(35, 45), w: ri(15, 25), d: ri(8, 14) }] : [];
  s.machine = rnd() < 0.3 ? { sMax: pick([5000, 12000]), tapRigid: rnd() < 0.5 } : {};
  return s;
}

let generated = 0, rejected = 0;
function runIteration(i){
  let raw;
  try{ raw = randomRaw(); }catch(e){ throw new Error('генерация состояния #' + i + ': ' + e.stack); }
  let s;
  try{ s = M.normalize(raw); }catch(e){ throw new Error('normalize упал #' + i + ': ' + e.message); }
  const again = M.normalize(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(again, s, 'normalize не идемпотентна #' + i);
  let v;
  try{ v = M.validate(s); }catch(e){ throw new Error('validate упал #' + i + ': ' + e.message); }
  assert(Array.isArray(v.warnings) && Array.isArray(v.opIssues) && Array.isArray(v.holeIssues), 'validate: структура #' + i);
  assert.strictEqual(typeof M.summary(s), 'string');
  const plan = M.toolPlan(s);
  assert(plan && Array.isArray(plan.list));
  let r;
  try{ r = C.generate(s, 'fanuc-0i-mf'); }catch(e){ throw new Error('generate упал #' + i + ': ' + e.message + '\n' + JSON.stringify({ shape: s.stock.shape, ops: s.ops.map(o => o.type) })); }
  assert.strictEqual(typeof r.ok, 'boolean');
  assert(Array.isArray(r.errors) && Array.isArray(r.warnings));
  if(r.ok){
    generated++;
    assert(typeof r.code === 'string' && r.code.length > 20, 'ok, но УП пустая #' + i);
    const bad = checkGcode(r.code);
    assert.strictEqual(bad.length, 0, 'Fanuc-инварианты #' + i + ': ' + bad.slice(0, 4).join('; '));
    if(i % 5 === 0){
      const r2 = C.generate(s, 'fanuc-0i-mf');
      assert.strictEqual(r2.code, r.code, 'генерация недетерминирована #' + i);
    }
  } else {
    rejected++;
    assert(r.errors.length > 0, 'ok=false без ошибок #' + i);
  }
}

t('fuzz: 80 случайных состояний — normalize/validate/generate без падений, УП по правилам Fanuc', () => {
  for(let i = 0; i < 80; i++) runIteration(i);
  console.log('   собрано УП: ' + generated + ', отклонено с ошибками: ' + rejected);
  assert(generated > 5, 'слишком мало успешных генераций: ' + generated);
});

t('fuzz: пустое состояние и мусорный JSON переживают normalize/generate', () => {
  const cases = [
    M.emptyState(),
    {},
    { stock: null, ops: null },
    { stock: { shape: 'box' }, ops: [null, { type: 'nope' }, { type: 'hole', x: 'abc', y: NaN, d: -5 }] },
    { version: 1, stock: { x: 100, y: 60, z: 12 }, ops: [{ type: 'pocket', x: 50, y: 30, w: 'x' }] }
  ];
  for(const c of cases){
    const s = M.normalize(c);
    assert.strictEqual(typeof M.summary(s), 'string');
    M.validate(s);
    const r = C.generate(s, 'fanuc-0i-mf');
    assert.strictEqual(typeof r.ok, 'boolean');
  }
});

console.log(ok + ' fuzz tests passed');
