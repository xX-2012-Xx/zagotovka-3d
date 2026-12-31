const fs = require('fs'), path = require('path'), assert = require('assert');
const root = process.argv[2] || path.join(__dirname, '..', 'js');
global.window = global;
const vm = require('vm');
function load(file){
  const full = path.join(root, file);
  vm.runInThisContext(fs.readFileSync(full, 'utf8'), { filename: full });
}
load('tools.js');
load('model.js');
load('exporters.js');
const M = window.ZagModel, E = window.ZagExport;
let ok = 0;
function t(name, fn){ try{ fn(); ok++; console.log('PASS', name); }catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; } }

function checkStepSyntax(text){
  assert(text.startsWith('ISO-10303-21;'), 'header');
  assert(text.includes('END-ISO-10303-21;'), 'trailer');
  const data = text.split('DATA;')[1].split('ENDSEC;')[0];
  const ents = data.split('\n').filter(l => l.trim());
  const ids = new Set();
  for(const l of ents){
    const m = l.match(/^#(\d+)\s*=\s*(.*);\s*$/);
    assert(m, 'bad entity line: ' + l.slice(0,80));
    ids.add(+m[1]);
  }
  for(let i=1;i<=ids.size;i++) assert(ids.has(i), 'missing id #'+i);
  // все ссылки #N существуют
  for(const m of text.matchAll(/#(\d+)/g)){
    if(!ids.has(+m[1])) throw new Error('bad ref #'+m[1]);
  }
  // баланс скобок в DATA (игнорируя строки в кавычках)
  let depth = 0, inStr = false;
  for(const ch of data){
    if(ch === "'") inStr = !inStr;
    else if(!inStr){
      if(ch === '(') depth++;
      if(ch === ')') depth--;
      assert(depth >= 0, 'negative paren depth');
    }
  }
  assert.strictEqual(depth, 0, 'unbalanced parens: ' + depth);
  assert(!inStr, 'unclosed string');
}

function testState(name, s){
  const v = M.validate(s);
  // export должен строиться, даже если есть предупреждения операций
  const info = E.checkSTEP(s);
  assert(info.ok, name + ': ' + info.errors.join('; '));
  assert(info.volume > 0, name + ': volume=' + info.volume);
  const stp = E.buildSTEP(s);
  checkStepSyntax(stp.text);
  assert(stp.text.includes('MANIFOLD_SOLID_BREP'), 'no solid');
  assert(stp.text.includes('ADVANCED_FACE'), 'no faces');
  assert(stp.text.length > 1000);
  const dxf = E.dxfText(s);
  assert(dxf.text.includes('SECTION') && dxf.text.trim().endsWith('EOF'));
  console.log('  ', name, '->', info.shape, 'V', info.vertices, 'E', info.edges, 'F', info.faces, 'vol', info.volume.toFixed(1), 'step', Math.round(stp.text.length/1024)+'KB', 'skipped', info.skipped.length);
}

t('STEP: все формы без дыр', () => {
  for(const shape of ['box','cyl','hex']){
    const s = M.emptyState(); s.stock = M.newStock(shape); s.stock.holes = [];
    s.origin = { xy: shape === 'box' ? 'bl' : 'center', z:'top' }; s.wcs = 'G54';
    if(shape === 'box'){ s.stock.r = 6; }
    testState(shape + ' без дыр', s);
  }
  // эскиз-вытяжка (вогнутый контур)
  const pts = [{x:0,y:0},{x:60,y:0},{x:60,y:20},{x:30,y:20},{x:30,y:40},{x:0,y:40}];
  const st = M.stockFromSketch('prism', pts, {h:15});
  const sp = { version:4, stock: st, origin:{xy:'sketch', z:'top'}, wcs:'G54', ops:[] };
  testState('prism без дыр', sp);
  // вращение
  const sr = M.stockFromSketch('revolve', [{x:0,y:0},{x:70,y:0},{x:70,y:12},{x:40,y:12},{x:40,y:22},{x:0,y:22}], {axis:'x'});
  const ss = { version:4, stock: sr, origin:{xy:'sketch', z:'axis'}, wcs:'G54', ops:[] };
  testState('revolve X', ss);
  const sy = M.stockFromSketch('revolve', [{x:0,y:0},{x:15,y:0},{x:15,y:30},{x:0,y:30}], {axis:'y'});
  const syy = { version:4, stock: sy, origin:{xy:'sketch', z:'axis'}, wcs:'G54', ops:[] };
  testState('revolve Y', syy);
  const sc = M.emptyState(); sc.stock = M.newStock('box'); sc.stock.r = 0; sc.stock.c = 4; sc.stock.holes = [];
  sc.origin = { xy:'bl', z:'top' }; sc.wcs = 'G54';
  testState('box с фаской C4', sc);
});

t('STEP: готовые отверстия (сквозное, глухое, несколько) + операции не ломают', () => {
  const s = M.defaultState();
  s.stock.holes = [
    { x:20, y:30, d:12, depth:0, through:true },
    { x:80, y:30, d:10, depth:5, through:false }
  ];
  testState('brick с готовыми отверстиями', s);

  const c = M.emptyState(); c.stock = M.newStock('cyl'); c.stock.holes = [{ x:0, y:0, d:20, depth:0, through:true }];
  c.origin = { xy:'center', z:'top' }; c.wcs = 'G54';
  testState('cylinder с центр. отверстием', c);

  const h = M.emptyState(); h.stock = M.newStock('hex'); h.stock.holes = [{ x:0, y:0, d:12, depth:8, through:false }];
  h.origin = { xy:'center', z:'top' }; h.wcs = 'G54';
  testState('hex с глухим отверстием', h);

  const pr = M.emptyState(); pr.stock = M.stockFromSketch('prism', [{x:0,y:0},{x:80,y:0},{x:80,y:60},{x:0,y:60}], {h:20});
  pr.stock.holes = [{ x:40, y:30, d:16, depth:0, through:true }];
  pr.origin = { xy:'sketch', z:'top' }; pr.wcs = 'G54';
  testState('prism с отверстием', pr);

  // конфликтующие отверстия пропускаются
  const bad = M.defaultState();
  bad.stock.holes = [
    { x:50, y:30, d:20, depth:0, through:true },
    { x:52, y:30, d:10, depth:0, through:true }
  ];
  const info = E.checkSTEP(bad);
  assert(info.ok && info.skipped.length === 1, 'конфликтующее отверстие должно пропускаться: ' + info.skipped);
});

t('STEP/DXF: ступенчатые отверстия и ступень операции', () => {
  const s = M.emptyState(); s.stock = M.newStock('box'); s.stock.r = 0;
  s.origin = { xy:'bl', z:'top' }; s.wcs = 'G54';
  s.stock.holes = [M.normalizeStockHole({ x:30, y:20, d:10, depth:0, through:true, steps:[{d:20, depth:3}] })];
  const info = E.checkSTEP(s);
  assert.strictEqual(info.ok, true, JSON.stringify(info.errors));
  assert(info.skipped.some(x => x.includes('Г1') && x.includes('ступенчатое отверстие не отражено в STEP')), JSON.stringify(info.skipped));
  /* ступень-операция в STEP пока не входит — пропускается с сообщением */
  s.ops = [M.normalizeOp({ type:'step', x:30, y:20, pilotD:10, stepD:20, depth:3, toolId:'mill-6' })];
  const info2 = E.checkSTEP(s);
  assert.strictEqual(info2.ok, true, JSON.stringify(info2.errors));
  assert(info2.skipped.some(x => x.includes('Операция 1') && x.includes('ступень не отражена в STEP')), JSON.stringify(info2.skipped));
  const d = E.dxfText(s);
  const circles = d.text.split('\n').filter(l => l === 'CIRCLE').length;
  assert(circles >= 4, 'ожидались окружности ступеней в DXF: ' + circles);
});

t('DXF содержит слои, контур, операции и оси', () => {
  const s = M.defaultState();
  const d = E.dxfText(s);
  assert(d.text.includes('LAYER') && d.text.includes('STOCK') && d.text.includes('OPERATIONS') && d.text.includes('STOCK_HOLES'));
  assert(d.text.includes('CIRCLE') && d.text.includes('LINE') && d.text.includes('TEXT'));
  assert(d.text.includes('$INSUNITS'));
  const lines = d.text.split('\n');
  const nonEmpty = lines.filter(l => l !== ''); assert(nonEmpty[nonEmpty.length - 2] === '0' && nonEmpty[nonEmpty.length - 1] === 'EOF');
});

t('STEP/DXF: элементы заготовки пропускаются в STEP с сообщением и рисуются в DXF', () => {
  const s = M.emptyState(); s.stock = M.newStock('box'); s.stock.r = 0; s.stock.holes = [];
  s.origin = { xy:'bl', z:'top' }; s.wcs = 'G54';
  s.stock.elements = [
    { kind:'boss', shape:'cyl', x:30, y:30, d:16, depth:5 },
    { kind:'cut', shape:'box', x:75, y:30, w:20, h:12, r:2, depth:4 }
  ].map(M.normalizeStockElement);
  const info = E.checkSTEP(s);
  assert.strictEqual(info.ok, true, JSON.stringify(info.errors));
  assert(info.skipped.some(x => x.includes('В1') && x.includes('выступ не отражён в STEP')), JSON.stringify(info.skipped));
  assert(info.skipped.some(x => x.includes('У1') && x.includes('вырез не отражён в STEP')), JSON.stringify(info.skipped));
  const stp = E.buildSTEP(s);
  checkStepSyntax(stp.text);
  assert(stp.skipped.some(x => x.includes('выступ не отражён в STEP')));
  const d = E.dxfText(s);
  assert(d.text.includes('STOCK_ELEMENTS'), 'слой элементов в DXF');
  assert(d.text.includes('V1') && d.text.includes('U1'), 'подписи элементов в DXF латиницей (V1/U1)');
});

console.log(ok + ' export tests passed');

