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
const C = window.ZagCam;

let ok = 0;
function t(name, fn){
  try{ fn(); ok++; console.log('PASS', name); }
  catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
}

function cylState(dia, h){
  const s = M.emptyState();
  s.stock = M.newStock('cyl');
  s.stock.dia = dia; s.stock.z = h;
  s.origin = { xy: 'center', z: 'top' };
  s.wcs = 'G54';
  return s;
}
function boxState(x, y, z){
  const s = M.emptyState();
  s.stock = M.newStock('box');
  s.stock.x = x; s.stock.y = y; s.stock.z = z;
  s.origin = { xy: 'bl', z: 'top' };
  s.wcs = 'G54';
  return s;
}
const strip = code => code.split('\n').filter(l => l && !l.startsWith('('));

t('emptyState: материал, пост, оснастка по умолчанию', () => {
  const s = M.emptyState();
  assert.strictEqual(s.material, 'steel3');
  assert.strictEqual(s.post, 'fanuc-0i-mf');
  assert.strictEqual(C.MACHINE.clearance, 20, 'безопасная высота по умолчанию — 20 мм');
  assert.deepStrictEqual(s.fixture, {
    type: 'clamps', onParallels: true, parallelH: 10, parallels: [], clamps: [],
    vise: { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, tableX: 700, tableY: 400, offsetX: 50, offsetY: 50, rot: { x: 0, y: 0, z: 0 } },
    chuck: { dia: 160, height: 65, jawH: 35, jawW: 22, posX: 350, posY: 200 }
  });
  const r = C.generate(s, 'fanuc-0i-mf');
  assert.strictEqual(r.ok, false);
  assert(r.errors[0].includes('Заготовка не создана'));
});

t('autoParams: сталь 3, сверло 8.5, метчик M6, торцевая 63, лимиты S/F', () => {
  const s = boxState(100, 60, 12);
  const a = C.autoParams(s, { type: 'hole', d: 8.5, toolId: 'drill-8.5', toolD: 8.5 });
  assert(a.s > 0 && a.s % 10 === 0 && a.s <= C.MACHINE.sMax);
  assert(Math.abs(a.f - Math.round(a.s * 0.10)) <= 1);
  assert(a.q >= 0.5);
  const th = C.autoParams(s, { type: 'thread', d: 6, toolId: 'tap-m6', toolD: 6 });
  assert.strictEqual(th.f, Math.round(th.s * 1.0));
  const fm = C.autoParams(s, { type: 'face', depth: 1, finishAllowance: 0.3, stepover: 0.75, toolId: 'face-63-eap', toolD: 63 });
  assert(fm.s > 0 && fm.f > 0 && fm.ap > 0);
  assert(fm.passes === 1);
  const al = Object.assign({}, s, { material: 'alad31' });
  const am = C.autoParams(al, { type: 'face', depth: 1, toolId: 'face-63-eap', toolD: 63 });
  const am2 = C.autoParams(al, { type: 'slot', depth: 10, toolId: 'mill-6', toolD: 6 });
  assert(am2.s <= C.MACHINE.sMax && am2.f <= C.MACHINE.fMax, 'F/S не должны превышать лимиты');
  assert(am.s <= C.MACHINE.sMax && am.f <= C.MACHINE.fMax);
});

t('effectiveParams: ручные S/F/ap/passes важнее авто', () => {
  const s = boxState(100, 60, 12);
  const p = C.effectiveParams(s, { type: 'slot', depth: 5, toolId: 'mill-10', toolD: 10, s: 1234, f: 555, ap: 1.5, passes: 4 });
  assert.strictEqual(p.s, 1234);
  assert.strictEqual(p.f, 555);
  assert.strictEqual(p.ap, 1.5);
  assert.strictEqual(p.passes, 4);
  const th = C.effectiveParams(s, { type: 'thread', d: 6, toolId: 'tap-m6', toolD: 6, s: 500, f: 999 });
  assert.strictEqual(th.f, 500, 'для резьбы F = S × шаг, ручной F не используется');
});

t('normalizeOp: новые операции, значения по умолчанию и проверки', () => {
  const f = M.normalizeOp({ type: 'face' });
  assert.strictEqual(f.depth, 1);
  assert.strictEqual(f.toolId, 'face-63-eap');
  assert.strictEqual(f.finish, false);
  assert.strictEqual(f.stepover, 0.75);
  const sl = M.normalizeOp({ type: 'slot', y: 25 });
  assert.strictEqual(sl.toolId, 'mill-10');
  assert.strictEqual(sl.y, 25);
  const co = M.normalizeOp({ type: 'chamfer_outer' });
  assert.strictEqual(co.toolId, 'mill-10');
  const ch = M.normalizeOp({ type: 'chamfer_hole', x: 10, y: 20, edgeD: 30 });
  assert.strictEqual(ch.edgeD, 30);
  assert.strictEqual(ch.toolId, 'mill-10');
  assert.strictEqual(M.normalizeOp({ type: 'nonsense' }), null);

  const s = boxState(100, 60, 12);
  s.ops = [
    M.normalizeOp({ type: 'face', depth: 2, finish: true, finishAllowance: 0.5 }),
    M.normalizeOp({ type: 'slot', y: 30, depth: 4 }),
    M.normalizeOp({ type: 'chamfer_outer', depth: 1 })
  ];
  const v = M.validate(s);
  assert.deepStrictEqual(v.opIssues.map(a => a.length), [0, 0, 0], JSON.stringify(v.opIssues));
  const sum = M.summary(s);
  assert(sum.includes('Торцевание'));
  assert(sum.includes('Паз: Y 30'));
  assert(sum.includes('Фаска цилиндра'));
});

t('validate: ловит плохие параметры новых операций', () => {
  const s = boxState(100, 60, 12);
  s.ops = [M.normalizeOp({ type: 'slot', y: 61, depth: 4 })];
  assert(M.validate(s).opIssues[0].some(x => x.includes('вне габарита')));
  s.ops = [M.normalizeOp({ type: 'slot', y: 2, depth: 4, toolId: 'mill-10' })];
  assert(M.validate(s).opIssues[0].some(x => x.includes('по ширине')));
  s.ops = [M.normalizeOp({ type: 'face', depth: 2, finish: true, finishAllowance: 2 })];
  assert(M.validate(s).opIssues[0].some(x => x.includes('Припуск')));
  s.ops = [M.normalizeOp({ type: 'face', depth: 20 })];
  assert(M.validate(s).opIssues[0].some(x => x.includes('больше высоты')));
  s.ops = [M.normalizeOp({ type: 'chamfer_hole', x: 50, y: 30, edgeD: 8.5, toolId: 'mill-10' })];
  assert(M.validate(s).opIssues[0].some(x => x.includes('не помещается')));
  s.ops = [M.normalizeOp({ type: 'chamfer_hole', x: 110, y: 30, edgeD: 30 })];
  assert(M.validate(s).opIssues[0].some(x => x.includes('выходит за габарит')));
});

t('default: валидная УП, старт/конец по post-spec, инструменты T1/T2', () => {
  const s = M.defaultState();
  const r = C.generate(s, 'fanuc-0i-mf');
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const lines = r.code.split('\n');
  assert.strictEqual(lines[0], '%');
  assert(/^O\d{4} \(/.test(lines[1]));
  assert(lines.includes('G21 G17 G40 G49 G80 G90 G94'));
  assert(lines.includes('G91 G28 Z0'));
  assert(lines.includes('G91 G28 X0 Y0'));
  assert(lines.includes('G90'));
  assert(lines.includes('T1 M6') && lines.includes('T2 M6'));
  assert(lines.includes('G54 G0 X0.000 Y0.000'));
  assert(lines.includes('G43 H1 Z20.000 M8') && lines.includes('G43 H2 Z20.000 M8'));
  assert(lines.some(l => l.startsWith('G98 G81 X18.000 Y18.000 Z-13.000 R2.000 F')));
  assert(lines.some(l => l.startsWith('G98 G81 X82.000 Y42.000')));
  assert(lines.includes('M30'));
  assert.strictEqual(lines[lines.length - 2], '%');
  assert(!/\b[AB]\b/.test(r.code.replace(/\([^)]*\)/g, '')), 'нет осей A/B');
  assert(!r.code.includes('M29'));
  assert(!r.code.includes('G5.1') && !r.code.includes('G8.1'));
  /* числа: координаты 3 знака, F 1 знак, десятичная точка всегда */
  const words = r.code.replace(/\([^)]*\)/g, '').split('\n').filter(l => !/G28/.test(l)).join('\n').match(/[XYZRFQIF]\s?-?\d+(?:\.\d*)?/g) || [];
  assert(words.length > 20);
  words.forEach(w => {
    const [, letter, num] = w.match(/([XYZRFQIS])\s*(-?\d+(?:\.\d*)?)/);
    assert(num.includes('.'), 'нет точки: ' + w);
    if(letter === 'F') assert(/^-?\d+\.\d$/.test(num), 'F не 1 знак: ' + w);
    else if(letter !== 'S') assert(/^-?\d+\.\d{3}$/.test(num), 'координата не 3 знака: ' + w);
  });
  assert.strictEqual(r.preview.segments.length > 10, true);
  assert.strictEqual(r.results.length, 5);
  assert(r.results[0].tno !== r.results[4].tno);
});

t('face: зигзаг с подачей, чистовой проход, число проходов по глубине', () => {
  const s = boxState(100, 60, 12);
  s.ops = [Object.assign(M.normalizeOp({ type: 'face', depth: 2, finish: true, finishAllowance: 0.4, stepover: 0.75 }), { s: null, f: null, ap: null, passes: null })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const mv = r.results[0].moves;
  const cuts = mv.filter(m => m.m === 'cut');
  const plunges = cuts.filter(m => m.kind === 'plunge');
  const horiz = cuts.filter(m => m.kind === 'cut');
  assert(cuts.length >= 6);
  /* первый проход: 1-й слой (1.6) и чистовой (2.0) */
  const zs = [...new Set(cuts.map(m => m.z))];
  assert.deepStrictEqual(zs, [-1.6, -2]);
  /* спуск на глубину — только G1 на пониженной подаче, в воздухе вне заготовки; G0 — не ниже R-плоскости (2 мм) */
  const fPlunge = Math.max(5, Math.round(r.results[0].f * 0.3));
  assert.strictEqual(plunges.length, 2, 'по одному врезанию на слой');
  assert.deepStrictEqual(plunges.map(m => m.z), [-1.6, -2]);
  assert.deepStrictEqual(plunges.map(m => [m.x, m.y]), [[-36.5, 0], [-36.5, 60]], 'второй слой начинается в точке окончания первого — без перебежки по XY');
  plunges.forEach(m => {
    assert.strictEqual(m.f, fPlunge);
  });
  assert(!mv.some(m => m.m === 'rapid' && m.z < 2 - 1e-6), 'G0 не опускается ниже R-плоскости');
  const downs = mv.filter(m => m.m === 'rapid' && m.z < 5);
  assert.strictEqual(downs.length, 2);
  assert.deepStrictEqual(downs.map(m => [m.z, m.x]), [[2, -36.5], [2, -36.5]]);
  /* развороты между проходами — дуги у края, а не прямые ступеньки */
  const arcs = mv.filter(m => m.m === 'arc');
  assert.strictEqual(arcs.length, 2, 'по дуге на разворот каждого слоя');
  assert(arcs.every(m => Math.abs(m.x - 136.5) < 1e-6 && m.r === 30));
  assert(arcs.some(m => m.dir === 'G3') && arcs.some(m => m.dir === 'G2'));
  assert(arcs.every(m => m.z === -1.6 || m.z === -2));
  const firstRow = horiz.find(m => m.y === 0 && m.x === 136.5);
  assert(firstRow && firstRow.z === -1.6 && firstRow.f === r.results[0].f, 'первый чистовой рез от края к краю');
  /* горизонтальные строки на полную ширину */
  const full = horiz.filter(m => Math.abs(m.x - 136.5) < 1e-6 || Math.abs(m.x + 36.5) < 1e-6);
  assert(full.length >= 4);
  /* в G-коде: G0 Z2, затем G1 вниз на пониженной подаче, затем рез на рабочей */
  const code = strip(r.code);
  assert(code.includes('G0 Z2.000'));
  assert(code.some(l => l.startsWith('G1 Z-1.600 F' + fPlunge + '.0')));
  assert(!code.some(l => l.startsWith('G0 Z-')), 'нет G0 сразу на глубину резания');
});

t('slot на цилиндре: слева от заготовки вниз, затем G1 слева направо, слои по глубине', () => {
  const s = cylState(60, 30);
  s.origin.z = 'bottom'; /* z0=0, z1=30 */
  s.ops = [Object.assign(M.normalizeOp({ type: 'slot', y: 0, depth: 5, toolId: 'mill-10' }), { s: null, f: null, ap: 2, passes: null })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const res = r.results[0];
  const mv = res.moves;
  assert(r.ok);
  /* X старта = x0 - R - 5 = -30 - 5 - 5 = -40; финиш +40; z1=30, R-плоскость 32 */
  const cuts = mv.filter(m => m.m === 'cut');
  const plunges = cuts.filter(m => m.kind === 'plunge');
  const horiz = cuts.filter(m => m.kind === 'cut');
  assert.deepStrictEqual([...new Set(horiz.map(m => m.z))], [28.333, 26.667, 25]);
  assert.strictEqual(plunges.length, 3);
  assert.deepStrictEqual(plunges.map(m => m.z), [28.333, 26.667, 25]);
  const fPlunge = Math.max(5, Math.round(res.f * 0.3));
  plunges.forEach(m => {
    assert.strictEqual(m.x, -40); assert.strictEqual(m.y, 0);
    assert.strictEqual(m.f, fPlunge, 'врезание на пониженной подаче');
  });
  horiz.forEach(m => { assert.strictEqual(m.x, 40); assert.strictEqual(m.y, 0); assert.strictEqual(m.f, res.f); });
  const down = mv.filter(m => m.m === 'rapid' && m.z < 35);
  assert.strictEqual(down.length, 3);
  down.forEach(m => { assert.strictEqual(m.z, 32, 'G0 только до R-плоскости'); assert.strictEqual(m.x, -40); assert.strictEqual(m.y, 0); });
  /* в G-коде: старт слева, G0 до R-плоскости, G1 вниз на пониженной подаче, затем G1 X40 */
  const code = strip(r.code);
  const iX = code.findIndex(l => l === 'G0 X-40.000');
  assert(iX >= 0, 'нет подхода слева');
  assert(code.some(l => l === 'G0 Z32.000'), 'нет R-плоскости');
  const iPlunge = code.findIndex(l => l.startsWith('G1 Z28.333 F'));
  assert(iPlunge >= 0, 'нет врезания G1');
  assert(code.slice(iPlunge + 1).some(l => l.startsWith('G1 X40.000')));
  assert(!code.some(l => l.startsWith('G0 Z28.333')), 'не должно быть G0 на глубину');
  assert.strictEqual(r.results[0].passesUsed, 3);
});

t('chamfer_outer на цилиндре: две дуги G2, полный оборот, по часовой', () => {
  const s = cylState(60, 30);
  s.ops = [Object.assign(M.normalizeOp({ type: 'chamfer_outer', depth: 1.5, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const mv = r.results[0].moves;
  const arcs = mv.filter(m => m.m === 'arc');
  assert.strictEqual(arcs.length, 2);
  assert.deepStrictEqual(arcs.map(a => a.dir), ['G2', 'G2']);
  assert.deepStrictEqual(arcs.map(a => a.r), [30, 30]);
  assert.deepStrictEqual(arcs.map(a => [a.x, a.y]), [[-30, 0], [30, 0]]);
  const code = strip(r.code);
  const g2 = code.filter(l => l.startsWith('G2 '));
  assert.strictEqual(g2.length, 2);
  assert(g2.every(l => / R30\.000\b/.test(l)));
  /* подвод снаружи: быстрый вниз на X = 30 + 5 + 5 = 40 */
  const down = mv.find(m => m.m === 'rapid' && m.z < 5);
  assert.strictEqual(down.x, 40);
  /* превью дуг: точки на окружности радиуса 30 */
  const pts = r.preview.segments.filter(sg => !sg.rapid && sg.a.x <= 30.001 && sg.b.x <= 30.001);
  assert(pts.length > 30);
  pts.forEach(sg => {
    assert(Math.abs(Math.hypot(sg.b.x, sg.b.y) - 30) < 1e-3, 'точка дуги не на радиусе 30: ' + JSON.stringify(sg.b));
  });
});

t('chamfer_outer на бруске: линейный контур по часовой, без G2', () => {
  const s = boxState(100, 60, 12);
  s.stock.r = 10;
  s.ops = [Object.assign(M.normalizeOp({ type: 'chamfer_outer', depth: 1, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const mv = r.results[0].moves;
  assert(!mv.some(m => m.m === 'arc'));
  const cuts = mv.filter(m => m.m === 'cut');
  assert(cuts.length > 8);
  /* все резы на глубине -1 и не внутри заготовки глубже допуска */
  const g = M.geom(s);
  cuts.forEach(m => {
    assert.strictEqual(m.z, -1);
    const d = M.stockInsideDist(g, m.x, m.y);
    assert(d < 0.2, 'резание внутри заготовки: ' + m.x + ',' + m.y + ' d=' + d);
  });
  /* обход контура по часовой: суммарная площадь знака (шнур) > 0 */
  let a = 0;
  const loop = cuts.slice(1); /* без подвода */
  for(let i = 0; i < loop.length; i++){
    const p = loop[i], q = loop[(i + 1) % loop.length];
    a += p.x * q.y - q.x * p.y;
  }
  assert(a < 0, 'контур не по часовой стрелке: ' + a);
});

t('chamfer_hole: заход внутри отверстия, две G2, без отверстия — ошибка', () => {
  const s = boxState(100, 60, 12);
  s.stock.holes = [{ x: 50, y: 30, d: 30, depth: 0, through: true }];
  s.ops = [Object.assign(M.normalizeOp({ type: 'chamfer_hole', x: 50, y: 30, edgeD: 30, depth: 1, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const mv = r.results[0].moves;
  const arcs = mv.filter(m => m.m === 'arc');
  assert.strictEqual(arcs.length, 2);
  assert.deepStrictEqual(arcs.map(a => a.dir), ['G2', 'G2']);
  assert.deepStrictEqual(arcs.map(a => a.r), [15, 15]);
  /* быстрый вниз — внутри отверстия: точка (50 + 15 - 5 - 0.6, 30) = (59.4, 30) */
  const down = mv.find(m => m.m === 'rapid' && m.z < 5);
  assert.strictEqual(down.x, 59.4);
  assert.strictEqual(down.y, 30);
  assert(Math.hypot(down.x - 50, down.y - 30) + 5 < 15, 'фреза должна целиком входить в отверстие');
  /* без отверстия — ошибка (врезание в материал) */
  const s2 = boxState(100, 60, 12);
  s2.stock.holes = [];
  s2.ops = [M.normalizeOp({ type: 'chamfer_hole', x: 50, y: 30, edgeD: 30, depth: 1, toolId: 'mill-10' })];
  const r2 = C.generate(s2);
  assert.strictEqual(r2.ok, false);
  assert(r2.errors.some(e => e.includes('не найдено среди готовых')));
  /* после сверления — можно */
  s2.ops = [
    M.normalizeOp({ type: 'hole', x: 50, y: 30, d: 30, depth: 0, through: true, toolId: 'custom', toolD: 30 }),
    M.normalizeOp({ type: 'chamfer_hole', x: 50, y: 30, edgeD: 30, depth: 1, toolId: 'mill-10' })
  ];
  const r3 = C.generate(s2);
  assert.strictEqual(r3.ok, true, JSON.stringify(r3.errors));
});

t('резьба: G84 без M29, F = S × шаг; без подготовленного отверстия — ошибка', () => {
  const s = boxState(100, 60, 12);
  s.ops = [M.normalizeOp({ type: 'thread', x: 20, y: 20, d: 6, depth: 10, through: false, toolId: 'tap-m6' })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('отверстие под резьбу Ø6')));
  s.ops.unshift(M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 5, depth: 10, through: false, toolId: 'drill-5' }));
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.errors));
  const th = r2.results[1];
  assert.strictEqual(th.cycle.code, 'G84');
  assert.strictEqual(th.f, Math.round(th.s * 1.0));
  const code = r2.code;
  assert(!code.includes('M29'));
  const line = code.split('\n').find(l => l.startsWith('G98 G84 '));
  assert(line, 'нет кадра G84');
  assert(line.includes('Z-10.000 R2.000 F' + th.f + '.0'));
  /* сквозная резьба: перебег 1 мм ниже низа при подкладках 10 мм */
  s.ops[0].through = true;
  s.ops[0].depth = 0;
  s.ops[1].through = true;
  s.ops[1].depth = 0;
  const r3 = C.generate(s);
  assert.strictEqual(r3.ok, true, JSON.stringify(r3.errors));
  assert.strictEqual(r3.results[1].cycle.z, -13);
});

t('G83 для глубокого отверстия с Q; ручной Q включает G83', () => {
  const s = boxState(100, 60, 40);
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, depth: 0, through: true, toolId: 'drill-8.5' })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert.strictEqual(r.results[0].cycle.code, 'G83');
  const line = r.code.split('\n').find(l => l.includes('G98 G83'));
  assert(line && /Q\d+\.\d{3}\b/.test(line), 'нет Q в G83: ' + line);
  const s2 = boxState(100, 60, 12);
  s2.ops = [Object.assign(M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, depth: 8, through: false, toolId: 'drill-8.5' }), { ap: 2 })];
  const r2 = C.generate(s2);
  assert.strictEqual(r2.results[0].cycle.code, 'G83');
  assert.strictEqual(r2.results[0].cycle.q, 2);
});

t('сквозное отверстие: перебег 1 мм при подкладках; без подкладок — ошибка', () => {
  const s = boxState(100, 60, 12);
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, depth: 0, through: true, toolId: 'drill-8.5' })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.results[0].cycle.z, -13);
  assert.strictEqual(r.breakthrough, 1);
  const s2 = JSON.parse(JSON.stringify(s));
  s2.fixture.onParallels = false;
  const r2 = C.generate(s2);
  assert.strictEqual(r2.ok, false);
  assert(r2.errors.some(e => e.includes('перебег невозможен')));
});

t('прижимы: касание ловится на отрезке (не только в концах), безопасный прижим не мешает', () => {
  const s = boxState(100, 60, 12);
  s.ops = [Object.assign(M.normalizeOp({ type: 'slot', y: 30, depth: 4, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null })];
  s.fixture.clamps = [{ x: 50, y: 30, w: 10, d: 10, zTop: 5 }];
  const r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('задевает прижим/оснастку №1')), JSON.stringify(r.errors));
  /* прижим далеко в стороне */
  s.fixture.clamps = [{ x: 50, y: 100, w: 10, d: 10, zTop: 5 }];
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.errors));
  /* прижим низкий: ниже дна паза — не мешает */
  s.fixture.clamps = [{ x: 50, y: 30, w: 10, d: 10, zTop: -10 }];
  const r3 = C.generate(s);
  assert.strictEqual(r3.ok, true, JSON.stringify(r3.errors));
  /* прижим высокий: безопасная высота поднимается выше него */
  s.fixture.clamps = [{ x: 50, y: 100, w: 10, d: 10, zTop: 40 }];
  const r4 = C.generate(s);
  assert.strictEqual(r4.ok, true, JSON.stringify(r4.errors));
  assert.strictEqual(r4.safeZ, 60);
});

t('лимиты ходов и максимумы S/F: ручной ввод вне лимитов — ошибка', () => {
  const s = boxState(100, 60, 12);
  s.ops = [Object.assign(M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' }), { s: 20000, f: 99999 })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('выше максимума 12000')));
  assert(r.errors.some(e => e.includes('выше максимума 6000')));
  const big = boxState(3000, 60, 12);
  big.ops = [M.normalizeOp({ type: 'hole', x: 2900, y: 20, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' })];
  const rb = C.generate(big);
  assert.strictEqual(rb.ok, false);
  assert(rb.errors.some(e => e.includes('выход за лимиты ходов')));
});

t('лимиты станка из state.machine: переопределение и очистка', () => {
  const s = boxState(100, 60, 12);
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' })];
  s.machine = { xMax: 15 };
  const r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('выход за лимиты ходов')));
  s.machine = { xMax: 50 };
  assert.strictEqual(C.generate(s).ok, true);
  assert.strictEqual(C.machineOf(s).xMax, 50);
  assert.strictEqual(C.machineOf(s).xMin, -1100);
  s.machine = { sMax: 500 };
  assert.strictEqual(C.autoParams(s, s.ops[0]).s, 500, 'авто S упирается в лимит sMax');
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true);
  assert(r2.results[0].s <= 500);
  const n = M.normalize({ stock: { x: 100, y: 60, z: 12 }, origin: { xy: 'bl' }, machine: { xMax: 50, sMax: -5, junk: 1, fMax: '700' } });
  assert.deepStrictEqual(n.machine, { xMax: 50, fMax: 700 });
  assert.deepStrictEqual(M.emptyState().machine, {});
});

t('pocket: слои по глубине, один инструмент — одна смена, повторное использование T', () => {
  const s = boxState(100, 60, 12);
  s.ops = [
    Object.assign(M.normalizeOp({ type: 'pocket', x: 30, y: 30, w: 20, h: 12, r: 4, depth: 5, toolId: 'mill-8' }), { s: null, f: null, ap: 2.5, passes: null }),
    Object.assign(M.normalizeOp({ type: 'slot', y: 15, depth: 3, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null }),
    Object.assign(M.normalizeOp({ type: 'slot', y: 45, depth: 3, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null })
  ];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const zs = [...new Set(r.results[0].moves.filter(m => m.m === 'cut').map(m => m.z))];
  assert.deepStrictEqual(zs, [-2.5, -5]);
  const code = strip(r.code);
  assert.strictEqual(code.filter(l => /^T\d+ M6$/.test(l)).length, 2, 'две смены инструмента');
  assert.strictEqual(r.results[1].tno, r.results[2].tno);
  assert(r.results[0].warnings.some(w => w.includes('врезание вертикальное')));
});

t('неизвестный тип операции пропускается с предупреждением, пустой список — каркас', () => {
  const s = boxState(100, 60, 12);
  s.ops = [{ type: 'contour', depth: 3 }];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.warnings.some(w => w.includes('не поддерживается CAM')));
  assert(r.results.length === 0);
  const empty = boxState(100, 60, 12);
  const re = C.generate(empty);
  assert.strictEqual(re.ok, true);
  assert(re.warnings.some(w => w.includes('Операций нет')));
  assert(re.code.includes('M30'));
  assert(!re.code.includes('T1 M6'));
});

t('неизвестный пост — ошибка', () => {
  const s = boxState(100, 60, 12);
  const r = C.generate(s, 'sinumerik');
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('Неизвестный пост')));
});

t('G-код default.nc: только допустимые слова, нет A/B/C, без G41/G42', () => {
  const s = M.defaultState();
  const r = C.generate(s);
  const body = r.code.split('\n').filter(l => l && !l.startsWith('(') && !l.startsWith('O') && l !== '%');
  const bare = r.code.replace(/\([^)]*\)/g, '');
  assert(!/\b[ABC][-0-9.]/.test(bare), 'оси A/B/C не должны выводиться');
  assert(!/G4[12]\b/.test(bare), 'G41/G42 не должны выводиться без коррекции');
  assert(!/G5\.1|G8\.1|M29|G65/.test(bare));
});

t('библиотека инструмента: свои фрезы/метчики, нормализация, ссылки операций', () => {
  const raw = M.normalize({
    stock: { x: 100, y: 60, z: 12 }, origin: { xy: 'bl', z: 'top' },
    tools: [
      { id: 'u1', kind: 'endmill', name: 'Фреза Ø12 R1', d: 12, rc: 1, flutes: 3, stickout: 70, holderD: 40, holderLen: 45 },
      { id: 'u7', kind: 'tap', d: 6, pitch: 1.0 },
      { id: 'u1', kind: 'drill', d: 5 },
      { id: 'bad', kind: 'nope', d: 5 }
    ],
    ops: [
      { type: 'pocket', x: 50, y: 30, w: 30, h: 20, r: 5, depth: 4, toolId: 'u1' },
      { type: 'thread', x: 20, y: 20, d: 6, depth: 10, through: false, toolId: 'u7' },
      { type: 'hole', x: 10, y: 10, d: 5, depth: 5, through: false, toolId: 'u2' },
      { type: 'slot', y: 30, depth: 3, toolId: 'u7' }
    ]
  });
  assert.strictEqual(raw.tools.length, 3, 'некорректный тип отброшен, дубль id переименован');
  assert.strictEqual(raw.tools[0].id, 'u1');
  assert.strictEqual(raw.tools[0].rc, 1);
  assert.strictEqual(raw.tools[0].stickout, 70);
  assert.strictEqual(raw.tools[0].holderD, 40);
  assert.strictEqual(raw.tools[1].id, 'u7');
  assert.strictEqual(raw.tools[1].pitch, 1);
  assert.strictEqual(raw.tools[1].name, 'Метчик Ø6');
  assert.strictEqual(raw.tools[2].kind, 'drill');
  assert.strictEqual(raw.tools[2].id, 'u2');
  assert.strictEqual(raw.ops[0].toolId, 'u1');
  assert.strictEqual(raw.ops[1].toolId, 'u7');
  assert.strictEqual(raw.ops[2].toolId, 'u2');
  assert.strictEqual(raw.ops[3].toolId, 'custom', 'метчик не годится для паза');
  const t1 = M.toolFor(raw.ops[0], raw.tools);
  assert.strictEqual(t1.key, 'lib:u1');
  assert.strictEqual(t1.kind, 'endmill');
  assert.strictEqual(t1.d, 12);
  assert.strictEqual(t1.rc, 1);
  assert.strictEqual(t1.name, 'Фреза Ø12 R1');
  assert.strictEqual(t1.holderD, 40);
  assert.strictEqual(t1.stickout, 70);
  assert.strictEqual(t1.custom, true);
  const p = M.toolPlan(raw);
  assert.strictEqual(p.list.length, 4);
  assert.strictEqual(p.list[0].tno, 1);
  assert.strictEqual(p.list[0].key, 'lib:u1');
  assert.strictEqual(p.list[1].key, 'lib:u7');
  assert.strictEqual(p.list[2].key, 'lib:u2');
  /* правка библиотеки меняет все операции с этим инструментом */
  raw.tools[0].d = 14;
  assert.strictEqual(M.toolFor(raw.ops[0], raw.tools).d, 14);
  const v = M.validate(raw);
  assert(v.opIssues[0].some(x => x.includes('Скругление')), JSON.stringify(v.opIssues[0]));
  const sum = M.summary(raw);
  assert(sum.includes('Фреза Ø12 R1') && sum.includes('Ø14') && sum.includes('держ. Ø40×45'));
});

t('CAM: свой инструмент в операции — диаметр, T, G-код и пересчёт после правки', () => {
  const s = boxState(100, 60, 12);
  s.tools = M.normalizeTools([
    { id: 'u1', kind: 'endmill', name: 'Фреза Ø12 R1', d: 12, rc: 1, flutes: 3, stickout: 70, holderD: 40, holderLen: 45 },
    { id: 'u2', kind: 'endmill', name: 'Фреза Ø12 R1 (дубль)', d: 12, rc: 1, flutes: 3, stickout: 70, holderD: 40, holderLen: 45 }
  ]);
  s.ops = [
    M.normalizeOp({ type: 'pocket', x: 50, y: 30, w: 40, h: 24, r: 8, depth: 4, toolId: 'u1' }, s.tools),
    M.normalizeOp({ type: 'slot', y: 12, depth: 3, toolId: 'u1' }, s.tools),
    M.normalizeOp({ type: 'slot', y: 48, depth: 3, toolId: 'u2' }, s.tools)
  ];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert.strictEqual(r.results[0].tool.id, 'u1');
  assert.strictEqual(r.results[0].tno, 1);
  assert.strictEqual(r.results[1].tno, 1, 'та же фреза — тот же T');
  assert.strictEqual(r.results[2].tno, 2, 'другой инструмент с тем же Ø — отдельный T');
  assert(r.code.includes('(OP 1 POCKET D12.00)'));
  assert(!r.code.includes('D8.00'));
  /* паз: xStart = x0 - R - 5 = 0 - 6 - 5 = -11 */
  assert(r.results[1].moves.some(m => m.m === 'rapid' && m.x === -11), JSON.stringify(r.results[1].moves[0]));
  assert.strictEqual((r.code.match(/^T\d+ M6$/gm) || []).length, 2);
  /* изменили диаметр в библиотеке — поменялись глубина за проход и траектория */
  const deepSlot = M.normalizeOp({ type: 'slot', y: 12, depth: 20, toolId: 'u1' }, s.tools);
  const oldAp = C.autoParams(s, deepSlot).ap;
  s.tools[0].d = 16;
  const ap2 = C.autoParams(s, deepSlot).ap;
  assert(ap2 > oldAp, 'глубина за проход должна вырасти с диаметром: ' + oldAp + ' → ' + ap2);
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.errors));
  assert(r2.code.includes('(OP 1 POCKET D16.00)'));
  assert.strictEqual(r2.results[0].tool.d, 16);
  assert(r2.results[1].moves.some(m => m.m === 'rapid' && m.x === -13));
  /* свой метчик с шагом: F = S × шаг, T и G84 */
  const s2 = boxState(100, 60, 12);
  s2.tools = M.normalizeTools([{ id: 'u1', kind: 'tap', name: 'Метчик M6 спец', d: 6, pitch: 1.25 }]);
  s2.ops = [
    M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 5, depth: 10, through: false, toolId: 'drill-5' }),
    M.normalizeOp({ type: 'thread', x: 20, y: 20, d: 6, depth: 8, through: false, toolId: 'u1' }, s2.tools)
  ];
  const r3 = C.generate(s2);
  assert.strictEqual(r3.ok, true, JSON.stringify(r3.errors));
  const th = r3.results[1];
  assert.strictEqual(th.tool.key, 'lib:u1');
  assert.strictEqual(th.tool.pitch, 1.25);
  assert.strictEqual(th.f, Math.round(th.s * 1.25));
  assert(r3.code.includes('G98 G84'));
});

t('CAM: статистика, статусы и разметка сегментов для прогона', () => {
  const s = M.defaultState();
  const r = C.generate(s);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.stats.ops, 5);
  assert.strictEqual(r.stats.tools, 2);
  assert.strictEqual(r.stats.toolChanges, 1);
  assert.strictEqual(r.stats.toolLoads, 2);
  assert(r.stats.cutting > 0 && r.stats.rapid > 0 && r.stats.time > 0);
  assert(Math.abs(r.stats.time - r.results.reduce((a, x) => a + x.stats.time, 0)) < 0.06);
  r.results.forEach(res => {
    assert(res.stats && res.stats.cutLen >= 0 && res.stats.time >= 0);
    assert(['ok', 'warn', 'error'].includes(res.status));
    assert(res.moveCount >= 2, 'ходов: ' + res.moveCount);
  });
  assert.strictEqual(r.results[0].status, 'ok');
  assert.strictEqual(r.results[4].status, 'warn');
  assert(r.results[4].checkWarnings.some(w => w.includes('врезание вертикальное')));
  const kinds = new Set(r.preview.segments.map(x => x.kind));
  assert(kinds.has('rapid') && kinds.has('cycle') && kinds.has('plunge') && kinds.has('cut'));
  r.preview.segments.forEach(seg => {
    assert(typeof seg.op === 'number' && typeof seg.seq === 'number' && typeof seg.kind === 'string');
    assert(seg.op === r.results.find(x => x.index === seg.op).index);
  });
  r.preview.points.forEach(p => assert(typeof p.op === 'number'));
  assert.strictEqual(r.results[0].tool.holderD, 40);
  assert.strictEqual(r.results[4].tool.stickout, 60);
  /* ошибка попадает в checkErrors операции */
  const bad = JSON.parse(JSON.stringify(s));
  bad.ops[4].f = 99999;
  const rb = C.generate(bad);
  assert.strictEqual(rb.ok, false);
  const res5 = rb.results.find(x => x.index === 4);
  assert.strictEqual(res5.status, 'error');
  assert(res5.checkErrors.some(e => e.includes('выше максимума')));
});

t('CAM: типы ходов фасок (arc/lead), счётчик ходов и две дуги = два хода', () => {
  const s = cylState(60, 30);
  s.stock.holes = [{ x: 0, y: 0, d: 30, depth: 0, through: true }];
  s.ops = [
    M.normalizeOp({ type: 'chamfer_outer', depth: 1, toolId: 'mill-10' }),
    M.normalizeOp({ type: 'chamfer_hole', x: 0, y: 0, edgeD: 30, depth: 1, toolId: 'mill-10' })
  ];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  [0, 1].forEach(i => {
    const k = new Set(r.results[i].segments.map(x => x.kind));
    assert(k.has('arc') && k.has('lead') && k.has('rapid'), [...k].join(','));
  });
  const arcs = r.results[0].segments.filter(x => x.kind === 'arc');
  assert(arcs.length > 40, 'адаптивное разбиение дуг: ' + arcs.length);
  assert.strictEqual(new Set(arcs.map(x => x.seq)).size, 2, 'две дуги — два хода');
  /* стрелка хорды не больше 0.02 мм на каждом микросегменте дуги */
  const bySeq = new Map();
  arcs.forEach(a => { if(!bySeq.has(a.seq)) bySeq.set(a.seq, []); bySeq.get(a.seq).push(a); });
  bySeq.forEach(list => {
    list.forEach(a => {
      const chord = Math.hypot(a.b.x - a.a.x, a.b.y - a.a.y);
      const sag = 30 - Math.sqrt(Math.max(0, 30 * 30 - (chord / 2) * (chord / 2)));
      assert(sag <= 0.0205, 'стрелка хорды ' + sag + ' больше допуска');
    });
  });
  assert.strictEqual(r.results[0].moveCount, 8, 'подвод на Zsafe, G0 до R-плоскости, G1 врезание, вход, 2 дуги, выход, подъём');
});

t('карман: изнутри наружу, по часовой, отвод вертикальный (многоконтурный)', () => {
  const s = boxState(100, 60, 12);
  s.stock.holes = [];
  s.ops = [Object.assign(M.normalizeOp({ type: 'pocket', x: 50, y: 30, w: 40, h: 30, r: 4, depth: 4, toolId: 'mill-8' }), { s: null, f: null, ap: null, passes: null })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const res = r.results[0];
  const mv = res.moves;
  /* слой 1 (z=-2): врезание, затем 3 контура по 4 точки (12.8×2.8, 22.4×12.4, 32×22) */
  const cuts = mv.filter(m => Math.abs(m.z + 2) < 1e-6 && m.m === 'cut');
  assert.strictEqual(cuts[0].kind, 'plunge', 'сначала вертикальное врезание');
  assert.strictEqual(cuts[0].f, Math.max(5, Math.round(res.f * 0.3)));
  const plunge = cuts[0];
  /* врезание — во внутреннем контуре: полуоси 6.4 и 1.4 */
  assert(Math.abs(plunge.x - 50) <= 6.4 + 1e-6 && Math.abs(plunge.y - 30) <= 1.4 + 1e-6,
    'врезание не во внутреннем контуре: ' + plunge.x + ',' + plunge.y);
  /* первые 4 реза после врезания замыкают внутренний контур по часовой стрелке */
  const pts = [{ x: plunge.x, y: plunge.y }];
  for(let i = 1; i <= 4; i++) pts.push({ x: cuts[i].x, y: cuts[i].y });
  assert(Math.abs(pts[0].x - pts[4].x) < 1e-6 && Math.abs(pts[0].y - pts[4].y) < 1e-6, 'контур должен замкнуться');
  assert(M.signedArea(pts.slice(0, 4)) < -1, 'внутренний контур должен идти по часовой стрелке: ' + M.signedArea(pts.slice(0, 4)));
  const maxInner = Math.max(...pts.slice(0, 4).map(p => Math.hypot(p.x - 50, p.y - 30)));
  assert(maxInner < 7, 'внутренний контур слишком большой: ' + maxInner);
  /* переход на следующий контур — дальше от центра (изнутри наружу) */
  const next = cuts[5];
  const dNext = Math.hypot(next.x - 50, next.y - 30);
  assert(dNext > maxInner, 'контуры должны идти изнутри наружу: ' + dNext + ' vs ' + maxInner);
  /* отвод после слоя — строго вертикальный из точки последнего (внешнего) контура: (34, 19) */
  const ri = mv.findIndex((m, i) => i > 0 && m.m === 'rapid' && m.z === 20 && Math.abs(m.x - 34) < 1e-6 && Math.abs(m.y - 19) < 1e-6);
  assert(ri > 0, 'нет отвода из внешнего контура');
  const prev = mv[ri - 1];
  assert(Math.abs(prev.x - mv[ri].x) < 1e-6 && Math.abs(prev.y - mv[ri].y) < 1e-6, 'отвод должен быть вертикальным');
  assert.deepStrictEqual(res.checkErrors, []);
  assert(!r.code.split('\n').some(l => /^G0 X.*Z-/.test(l)), 'нет G0 по XY одновременно с уходом вниз');
  assert(r.warnings.some(w => w.includes('врезание вертикальное')));
});

t('резьба: M29 только при включённом жёстком нарезании (tapRigid)', () => {
  const s = boxState(100, 60, 12);
  s.ops = [
    M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 5, depth: 10, through: false, toolId: 'drill-5' }),
    M.normalizeOp({ type: 'thread', x: 20, y: 20, d: 6, depth: 8, through: false, toolId: 'tap-m6' })
  ];
  const off = C.generate(s);
  assert.strictEqual(off.ok, true, JSON.stringify(off.errors));
  assert(!off.code.includes('M29'), 'по умолчанию M29 не выводится (патрон с компенсацией)');
  assert.strictEqual(off.stats.tools, 2);
  s.machine = { tapRigid: true };
  assert.strictEqual(C.machineOf(s).tapRigid, true);
  const on = C.generate(s);
  assert.strictEqual(on.ok, true, JSON.stringify(on.errors));
  const lines = on.code.split('\n');
  const i = lines.findIndex(l => l.startsWith('G98 G84 '));
  assert(i > 0, 'нет кадра G84');
  assert.strictEqual(lines[i - 1], `M29 S${Math.round(on.results[1].s)}`);
  assert.strictEqual((on.code.match(/M29/g) || []).length, 1);
  /* настройка сохраняется в machine и нормализуется */
  const n = M.normalize({ stock: { x: 100, y: 60, z: 12 }, origin: { xy: 'bl' }, machine: { tapRigid: true, xMax: 50 } });
  assert.deepStrictEqual(n.machine, { xMax: 50, tapRigid: true });
  assert(!M.normalize({ stock: { x: 100, y: 60, z: 12 }, machine: { tapRigid: false } }).machine.tapRigid);
});

t('готовые отверстия со ступенями: нормализация, проверки и фаска по ссылке', () => {
  const s = boxState(100, 60, 12);
  s.stock.holes = [M.normalizeStockHole({ x: 30, y: 20, d: 10, depth: 0, through: true, steps: [{ d: 14, depth: 3 }, { d: 20, depth: 1 }] })];
  assert.deepStrictEqual(s.stock.holes[0].steps, [{ d: 20, depth: 1 }, { d: 14, depth: 3 }], 'ступени сортируются по глубине от верха');
  let v = M.validate(s);
  assert.deepStrictEqual(v.holeIssues[0], [], JSON.stringify(v.holeIssues[0]));
  assert.strictEqual(M.stockHoleTopD(s.stock.holes[0]), 20);
  assert.strictEqual(M.stockHoleMaxD(s.stock.holes[0]), 20);
  /* невалидные ступени */
  s.stock.holes[0].steps = [{ d: 14, depth: 3 }, { d: 20, depth: 4 }];
  v = M.validate(s);
  assert(v.holeIssues[0].some(x => x.includes('должен быть меньше Ø верхней ступени')), JSON.stringify(v.holeIssues[0]));
  s.stock.holes[0].steps = [{ d: 8, depth: 2 }];
  v = M.validate(s);
  assert(v.holeIssues[0].some(x => x.includes('должен быть больше основного отверстия')), JSON.stringify(v.holeIssues[0]));
  s.stock.holes[0].steps = [{ d: 20, depth: 13 }];
  v = M.validate(s);
  assert(v.holeIssues[0].some(x => x.includes('больше глубины отверстия')), JSON.stringify(v.holeIssues[0]));
  s.stock.holes[0].steps = [{ d: 44, depth: 2 }];
  v = M.validate(s);
  assert(v.holeIssues[0].some(x => x.includes('Выходит за габарит')), JSON.stringify(v.holeIssues[0]));

  /* фаска по ссылке на ступенчатое отверстие: берёт верхний Ø (20) и следует за отверстием */
  s.stock.holes[0] = M.normalizeStockHole({ x: 30, y: 20, d: 10, depth: 0, through: true, steps: [{ d: 20, depth: 2 }, { d: 14, depth: 4 }] });
  s.ops = [M.normalizeOp({ type: 'chamfer_hole', depth: 1, toolId: 'mill-10', holeRef: { kind: 'stock', index: 0 } })];
  M.syncHoleRefs(s);
  assert.strictEqual(s.ops[0].holeRef.kind, 'stock');
  assert.strictEqual(s.ops[0].x, 30);
  assert.strictEqual(s.ops[0].y, 20);
  assert.strictEqual(s.ops[0].edgeD, 20);
  let r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.code.includes('R10.000'), 'фаска должна идти по радиусу верхней ступени Ø20');
  assert(r.code.includes('(OP 1 CHAMFER_HOLE D10.00)'));
  /* отверстие сдвинули и расширили верхнюю ступень — фаска подтянулась */
  s.stock.holes[0].x = 35; s.stock.holes[0].y = 25;
  s.stock.holes[0].steps[0].d = 24;
  M.syncHoleRefs(s);
  assert.strictEqual(s.ops[0].x, 35);
  assert.strictEqual(s.ops[0].y, 25);
  assert.strictEqual(s.ops[0].edgeD, 24);
  const sum = M.summary(s);
  assert(sum.includes('ступени: Ø24×2, Ø14×4'), sum);
  assert(sum.includes('Фаска отверстия: X 35  Y 25  Ø24 (Г1)'), sum);
  r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.code.includes('R12.000'));
  /* убрали верхнюю ступень — фаска переходит на Ø14; убрали все — на основное Ø10 */
  s.stock.holes[0].steps.shift();
  M.syncHoleRefs(s);
  assert.strictEqual(s.ops[0].edgeD, 14);
  s.stock.holes[0].steps = [];
  M.syncHoleRefs(s);
  assert.strictEqual(s.ops[0].edgeD, 10);
  /* источник исчез — ссылка снимается, значения остаются для ручного режима */
  s.ops[0].toolId = 'mill-6'; s.ops[0].toolD = 6;
  s.stock.holes = [];
  M.syncHoleRefs(s);
  assert.strictEqual(s.ops[0].holeRef, null);
  assert.strictEqual(s.ops[0].edgeD, 10);
  r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('не найдено среди готовых')), JSON.stringify(r.errors));
});

t('CAM: внутренняя ступень в отверстии — траектория, проверки, G-код', () => {
  /* по готовому отверстию заготовки */
  const s = boxState(100, 60, 12);
  s.stock.holes = [{ x: 30, y: 20, d: 10, depth: 0, through: true, steps: [] }];
  s.ops = [M.normalizeOp({ type: 'step', holeRef: { kind: 'stock', index: 0 }, stepD: 18, depth: 4, toolId: 'mill-8' })];
  M.syncHoleRefs(s);
  assert.strictEqual(s.ops[0].pilotD, 10);
  assert.strictEqual(s.ops[0].x, 30);
  let v = M.validate(s);
  assert.deepStrictEqual(v.opIssues[0], []);
  let r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const res = r.results[0];
  assert.strictEqual(res.tool.id, 'mill-8');
  assert(r.code.includes('(OP 1 STEP D8.00)'));
  /* врезание в центре отверстия на пониженной подаче, затем полные окружности (по две дуги G2) */
  const mv = res.moves;
  assert.strictEqual(mv[0].m, 'rapid');
  const plunge = mv.find(m => m.kind === 'plunge');
  assert(plunge && plunge.m === 'cut' && plunge.x === 30 && plunge.y === 20);
  assert.strictEqual(plunge.f, Math.max(5, Math.round(res.f * 0.3)));
  const arcs = mv.filter(m => m.m === 'arc');
  assert.strictEqual(arcs.length, 8, 'две орбиты на слой × 2 слоя × 2 дуги');
  assert(arcs.every(a => a.dir === 'G2'), 'ступень фрезеруется по часовой (попутно)');
  const radii = [...new Set(arcs.map(a => a.r))];
  assert.deepStrictEqual(radii, [1, 5], 'орбиты от стенки исходного Ø10 до радиуса 9−4=5');
  assert.deepStrictEqual([...new Set(mv.filter(m => m.m === 'cut' || m.m === 'arc').map(m => m.z))], [-2, -4], 'два слоя по глубине');
  assert.deepStrictEqual(res.checkErrors, []);
  assert(res.stats.cutLen > 20);
  assert.strictEqual(r.stats.tools, 1);
  assert(r.preview.points.some(p => p.r === 9 && p.op === 0), 'маркер ступени Ø18 в превью');

  /* по ранее просверленному отверстию: свой инструмент Ø3, отверстие Ø5 (операция раньше ступени) */
  const s2 = boxState(100, 60, 12);
  s2.ops = [
    M.normalizeOp({ type: 'hole', x: 70, y: 20, d: 5, depth: 10, through: false, toolId: 'drill-5' }),
    M.normalizeOp({ type: 'step', holeRef: { kind: 'op', index: 0 }, stepD: 12, depth: 3, toolId: 'custom', toolD: 3 })
  ];
  M.syncHoleRefs(s2);
  assert.strictEqual(s2.ops[1].pilotD, 5);
  assert.strictEqual(s2.ops[1].x, 70);
  r = C.generate(s2);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert.strictEqual(r.results[1].tno, 2);
  assert(r.code.includes('(OP 2 STEP D3.00)'));
  const radii2 = [...new Set(r.results[1].moves.filter(m => m.m === 'arc').map(a => a.r))];
  assert.strictEqual(radii2[0], 1);
  assert.strictEqual(radii2[radii2.length - 1], 4.5, 'последняя орбита 6−1.5=4.5: ' + radii2.join(','));
  /* отверстие-источник идёт позже по программе — ошибка */
  const s3 = JSON.parse(JSON.stringify(s2));
  s3.ops.reverse();
  r = C.generate(s3);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('не найдено среди готовых или предыдущих операций')), JSON.stringify(r.errors));

  /* ошибки ступени */
  const s4 = boxState(100, 60, 12);
  s4.stock.holes = [{ x: 30, y: 20, d: 8.5, depth: 0, through: true, steps: [] }];
  s4.ops = [M.normalizeOp({ type: 'step', holeRef: { kind: 'stock', index: 0 }, stepD: 14, depth: 3, toolId: 'mill-10' })];
  M.syncHoleRefs(s4);
  assert(M.validate(s4).opIssues[0].some(x => x.includes('не проходит в исходное отверстие')));
  r = C.generate(s4);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('не проходит в исходное отверстие')), JSON.stringify(r.errors));
  s4.ops[0].stepD = 8;
  s4.ops[0].toolId = 'mill-6';
  assert(M.validate(s4).opIssues[0].some(x => x.includes('должен быть больше Ø исходного отверстия')));
  s4.ops[0].stepD = 14;
  s4.stock.holes[0].depth = 2; s4.stock.holes[0].through = false;
  M.syncHoleRefs(s4);
  assert(M.validate(s4).opIssues[0].some(x => x.includes('недостаточно для ступени')), JSON.stringify(M.validate(s4).opIssues[0]));
});

t('номера T: ручные 1–24, авто не занимает чужие, нормализация', () => {
  const s = boxState(100, 60, 12);
  s.tools = M.normalizeTools([{ id: 'u1', kind: 'endmill', d: 10 }]);
  s.ops = [
    M.normalizeOp({ type: 'hole', x: 15, y: 15, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' }, s.tools),
    M.normalizeOp({ type: 'pocket', x: 50, y: 30, w: 30, h: 20, r: 5, depth: 3, toolId: 'u1' }, s.tools),
    M.normalizeOp({ type: 'slot', y: 30, depth: 2, toolId: 'mill-10' }, s.tools)
  ];
  let p = M.toolPlan(s);
  assert.deepStrictEqual(p.list.map(t => [t.key, t.tno]), [['cat:drill-8.5', 1], ['lib:u1', 2], ['cat:mill-10', 3]]);
  /* ручной номер для второго инструмента: остальные авто не занимают 5 */
  s.toolTno = { 'lib:u1': 5 };
  p = M.toolPlan(s);
  assert.deepStrictEqual(p.list.map(t => t.tno), [1, 5, 2], 'T: сверло 1, своя фреза 5, паз — свободный 2');
  assert.strictEqual(p.list[1].manualTno, true);
  assert.strictEqual(p.list[0].manualTno, false);
  /* явный T1 у второго инструмента главнее авто: сверло получает 2, паз 3 */
  s.toolTno = { 'lib:u1': 1 };
  p = M.toolPlan(s);
  assert.deepStrictEqual(p.list.map(t => t.tno), [2, 1, 3], 'явный T1 занимает второй инструмент, авто — свободные');
  /* конфликт двух явных T1: первый по программе сохраняет T1, второй — авто */
  s.toolTno = { 'cat:drill-8.5': 1, 'lib:u1': 1 };
  p = M.toolPlan(s);
  assert.deepStrictEqual(p.list.map(t => t.tno), [1, 2, 3], 'конфликт: первый по программе сохраняет T1');
  assert.strictEqual(p.list[0].manualTno, true);
  assert.strictEqual(p.list[1].manualTno, false, 'конфликтный ручной номер игнорируется');
  /* нормализация toolTno: только ключи инструментов и 1..24 */
  const n = M.normalize({ stock: { x: 100, y: 60, z: 12 }, origin: { xy: 'bl' }, toolTno: { 'lib:u1': 7, 'cat:mill-10': 0, 'cat:drill-8.5': 25, 'cat:mill-8': '3', bad: 4, 'custom:endmill:10': 24 } });
  assert.deepStrictEqual(n.toolTno, { 'lib:u1': 7, 'cat:mill-8': 3, 'custom:endmill:10': 24 });
  /* G-код: ручной T5 и H5 */
  s.toolTno = { 'lib:u1': 5 };
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert.strictEqual(r.results[1].tno, 5);
  assert(r.code.includes('T5 M6'));
  assert(r.code.includes('G43 H5 Z'));
});

t('элементы заготовки: выступ поднимает безопасную высоту, вырез безопасен, конфликт блокирует', () => {
  const s = M.normalize({
    stock: { x:100, y:60, z:12, elements: [
      { kind:'boss', shape:'cyl', x:18, y:30, d:15, depth:5 },
      { kind:'cut', shape:'box', x:75, y:30, w:20, h:12, r:2, depth:4 }
    ] },
    origin: { xy:'bl', z:'top' }, wcs: 'G54',
    ops: [{ type:'hole', x:62, y:30, d:8.5, through:true, toolId:'drill-8.5' }]
  });
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.code.includes('G0 Z25.000') && r.code.includes('G43 H1 Z25.000'), 'безопасная высота Z25 с выступом 5');
  const bad = M.normalize({
    stock: { x:100, y:60, z:12, elements: [{ kind:'boss', shape:'cyl', x:30, y:30, d:12, depth:5 }] },
    origin: { xy:'bl', z:'top' }, wcs: 'G54',
    ops: [{ type:'hole', x:30, y:30, d:8.5, through:true, toolId:'drill-8.5' }]
  });
  const rb = C.generate(bad);
  assert.strictEqual(rb.ok, false);
  assert(rb.errors.some(e => e.includes('проверка модели') && e.includes('задевает выступ заготовки В1')), JSON.stringify(rb.errors));
  const fb = M.normalize({
    stock: { x:100, y:60, z:12, elements: [{ kind:'boss', shape:'cyl', x:30, y:30, d:12, depth:5 }] },
    origin: { xy:'bl', z:'top' }, wcs: 'G54',
    ops: [{ type:'face', depth:1, toolId:'face-63-eap' }]
  });
  const rf = C.generate(fb);
  assert.strictEqual(rf.ok, false);
  assert(rf.errors.some(e => e.includes('несовместимо с выступами заготовки')), JSON.stringify(rf.errors));
});

t('каталог: фасочная фреза в фаске отверстия, типовая концевая в кармане; резьбофреза не идёт в резьбу', () => {
  const raw = M.defaultState(); raw.ops = [
    { type:'chamfer_hole', x:50, y:30, edgeD:20, depth:1, toolId:'chamfer-10-90' },
    { type:'pocket', x:25, y:20, w:20, h:12, r:3, depth:2, toolId:'mill-4' }
  ];
  const s = M.normalize(raw);
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.code.includes('(OP 1 CHAMFER_HOLE D10.00)'), r.code.slice(0, 400));
  assert(r.code.includes('(OP 2 POCKET D4.00)'));
  assert.strictEqual(r.results[0].tool.kind, 'chamfer');
  assert.strictEqual(r.results[1].tool.kind, 'endmill');
  const raw2 = M.defaultState(); raw2.ops = [{ type:'thread', x:20, y:20, d:6, through:true, depth:5, toolId:'threadmill-m6' }];
  const s2 = M.normalize(raw2);
  assert.strictEqual(s2.ops[0].toolId, 'custom');
  /* типовая фреза Ø3 в кармане R3 не проходит (R меньше радиуса фрезы) — модель ловит */
  const raw3 = M.defaultState(); raw3.ops = [{ type:'pocket', x:25, y:20, w:20, h:12, r:3, depth:2, toolId:'mill-3' }];
  const r3 = C.generate(M.normalize(raw3));
  assert.strictEqual(r3.ok, true, JSON.stringify(r3.errors));
  assert(r3.code.includes('(OP 1 POCKET D3.00)'));
});

t('аудит: резьба по отверстию с глубиной, фаска по ступени, карман в диаметр фрезы, 24 инструмента', () => {
  const mk = (holes, ops) => {
    const raw = M.emptyState(); raw.stock = M.newStock('box'); raw.stock.holes = holes || [];
    raw.origin = { xy:'bl', z:'top' }; raw.wcs = 'G54'; raw.ops = ops || [];
    return M.normalize(raw);
  };
  /* резьба M6 по готовому сквозному отверстию Ø5 */
  let r = C.generate(mk([{ x:30, y:30, d:5, through:true, depth:0, steps:[] }],
    [{ type:'thread', x:30, y:30, d:6, through:true, depth:5, toolId:'tap-m6' }]));
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.code.includes('G98 G84'), r.code.slice(0, 250));
  /* мелкое готовое отверстие под резьбу — блок */
  r = C.generate(mk([{ x:30, y:30, d:5, through:false, depth:4, steps:[] }],
    [{ type:'thread', x:30, y:30, d:6, through:false, depth:6, toolId:'tap-m6' }]));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('недостаточно для резьбы') || e.includes('недостаточной глубины')), JSON.stringify(r.errors));
  /* сверло раньше просверлило глубже/мельче резьбы */
  r = C.generate(mk([], [
    { type:'hole', x:30, y:30, d:5, through:false, depth:4, toolId:'drill-5' },
    { type:'thread', x:30, y:30, d:6, through:false, depth:6, toolId:'tap-m6' }
  ]));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('недостаточной глубины')), JSON.stringify(r.errors));
  r = C.generate(mk([], [
    { type:'hole', x:30, y:30, d:5, through:false, depth:8, toolId:'drill-5' },
    { type:'thread', x:30, y:30, d:6, through:false, depth:6, toolId:'tap-m6' }
  ]));
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));

  /* фаска не влезает в глубину источника / верхней ступени */
  r = C.generate(mk([{ x:30, y:30, d:20, through:false, depth:0.5, steps:[] }],
    [{ type:'chamfer_hole', x:30, y:30, edgeD:20, depth:3, holeRef:{ kind:'stock', index:0 }, toolId:'mill-10' }]));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('недостаточно для фаски 3 мм')), JSON.stringify(r.errors));
  r = C.generate(mk([{ x:30, y:30, d:10, through:true, depth:0, steps:[{ d:30, depth:1 }] }],
    [{ type:'chamfer_hole', x:30, y:30, edgeD:30, depth:3, holeRef:{ kind:'stock', index:0 }, toolId:'mill-10' }]));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('недостаточно для фаски 3 мм')), JSON.stringify(r.errors));

  /* карман ровно в диаметр фрезы: строка и круг — траектория не пустая */
  for(const [w, h] of [[10, 20], [10, 10]]){
    r = C.generate(mk([], [{ type:'pocket', x:50, y:30, w, h, r:5, depth:2, toolId:'mill-10' }]));
    assert.strictEqual(r.ok, true, w + '×' + h + ': ' + JSON.stringify(r.errors));
    assert(r.results[0].segments.length > 0, `карман ${w}×${h} дал пустую траекторию`);
    assert(r.results[0].moves.some(m => m.m === 'cut'), `карман ${w}×${h}: нет резания`);
  }

  /* карман на теле вращения блокируется */
  const revRaw = M.emptyState();
  revRaw.stock = M.stockFromSketch('revolve', [{ x:0, y:0 }, { x:40, y:0 }, { x:40, y:20 }, { x:0, y:20 }], { axis:'x' });
  revRaw.origin = { xy:'sketch', z:'axis' }; revRaw.wcs = 'G54';
  revRaw.ops = [{ type:'pocket', x:20, y:0, w:20, h:10, r:3, depth:2, toolId:'mill-6' }];
  r = C.generate(M.normalize(revRaw));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('Карман недоступен для тела вращения')), JSON.stringify(r.errors));

  /* 25 разных инструментов: T25/H25 больше не выдаются как валидная УП */
  const raw = M.emptyState(); raw.stock = M.newStock('box'); raw.stock.holes = [];
  raw.origin = { xy:'bl', z:'top' }; raw.wcs = 'G54'; raw.tools = []; raw.ops = [];
  for(let i = 0; i < 25; i++){
    raw.tools.push({ id:'u' + (i + 1), kind:'drill', name:'D' + (i + 1), d:5, flutes:2, stickout:50, holderD:40, holderLen:50 });
    raw.ops.push({ type:'hole', x:5 + (i % 20) * 4, y:15 + Math.floor(i / 20) * 20, d:5, through:true, depth:5, toolId:'u' + (i + 1) });
  }
  r = C.generate(M.normalize(raw));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('25 разных инструментов') && e.includes('24 позиций')), JSON.stringify(r.errors));

  /* ошибки геометрии заготовки (отверстие/элемент вне габарита) блокируют УП */
  r = C.generate(mk([{ x:95, y:30, d:20, through:true, depth:0, steps:[] }],
    [{ type:'hole', x:20, y:20, d:8.5, through:true, depth:0, toolId:'drill-8.5' }]));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('Готовое отверстие Г1') && e.includes('Выходит за габарит')), JSON.stringify(r.errors));
  r = C.generate(mk([{ x:30, y:30, d:10, through:true, depth:0, steps:[] }, { x:32, y:30, d:10, through:true, depth:0, steps:[] }], []));
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('Готовые отверстия Г1 и Г2 пересекаются')), JSON.stringify(r.errors));
  const elState = mk([], [{ type:'hole', x:20, y:20, d:8.5, through:true, depth:0, toolId:'drill-8.5' }]);
  elState.stock.elements = [M.normalizeStockElement({ kind:'boss', shape:'cyl', x:98, y:30, d:10, depth:5 })];
  r = C.generate(elState);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('Элемент заготовки В1') && e.includes('выходит за габарит')), JSON.stringify(r.errors));
});

t('шапка УП: имя программы, переходы и инструменты, магазин, минимальный Z', () => {
  const s = M.defaultState();
  s.programNo = 42; s.programName = 'Плита крепёжная';
  s.magazine = Array(24).fill(null); s.magazine[0] = 'cat:mill-8'; s.magazine[4] = 'cat:drill-8.5';
  s.toolTno = { 'cat:mill-8': 10 };
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const lines = r.code.split('\n');
  assert.strictEqual(lines[0], '%');
  assert.strictEqual(lines[1], 'O0042 (PLITA KREPEZHNAYA)');
  assert.strictEqual(lines[2], '(FANUC 0I-MF PLUS WCS G54 MM/MIN)');
  const head = lines.slice(0, 10);
  assert(head.includes('(OPS 1 DRILL T1; 2 DRILL T1; 3 DRILL T1)'), head.join(' | '));
  assert(head.includes('(OPS 4 DRILL T1; 5 POCKET T10)'), head.join(' | '));
  assert(head.includes('(TOOLS T1/S5 DRILL D8.50)'), head.join(' | '));
  assert(head.includes('(TOOLS T10/S1 ENDMILL D8.00)'), head.join(' | '));
  assert(head.includes('(MIN Z -13.000)'), head.join(' | '));
  lines.filter(l => l.startsWith('(') && l.endsWith(')')).forEach(l => assert(l.length <= 40, 'комментарий длиннее 40 знаков: ' + l));
  assert(lines.includes('G21 G17 G40 G49 G80 G90 G94'));

  /* без магазина — без /S, но сводка и мин. Z на месте */
  const s2 = M.defaultState(); s2.programName = 'Test'; s2.programNo = 1; s2.magazine = Array(24).fill(null);
  const r2 = C.generate(s2);
  const head2 = r2.code.split('\n').slice(0, 10);
  assert(head2.includes('O0001 (TEST)'), head2.join(' | '));
  assert(head2.some(l => l.startsWith('(TOOLS ') && l.includes('T1 DRILL D8.50') && !l.includes('/S')), head2.join(' | '));
  assert(head2.includes('(MIN Z -13.000)'));

  /* пустая программа: OPS/TOOLS NONE, минимальный Z = безопасная высота */
  const s3 = M.defaultState(); s3.ops = [];
  const r3 = C.generate(s3);
  const head3 = r3.code.split('\n').slice(0, 9);
  assert(head3.includes('(OPS NONE)') && head3.includes('(TOOLS NONE)') && head3.includes('(MIN Z 20.000)'), head3.join(' | '));

  /* имя программы: кириллица транслитерируется, скобки/спецсимволы вычищаются, номер O — 4 цифры */
  const s4 = M.defaultState(); s4.programName = 'Деталь (тест) №1'; s4.programNo = 120;
  const r4 = C.generate(s4);
  assert.strictEqual(r4.code.split('\n')[1], 'O0120 (DETAL TEST 1)');
});

t('державка/цанга/шпиндель: короткий вылет ловит столкновение с заготовкой, длинный — нет', () => {
  const mk = stick => {
    const s = boxState(100, 60, 12);
    s.tools = M.normalizeTools([{ id: 'u1', kind: 'drill', name: 'Сверло Ø8.5', d: 8.5, flutes: 2, stickout: stick, holderD: 40, holderLen: 55 }]);
    s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, through: true, toolId: 'u1', toolD: 8.5 }, s.tools)];
    return s;
  };
  const bad = C.generate(mk(5));
  assert.strictEqual(bad.ok, false);
  assert(bad.errors.some(e => e.includes('державка/шпиндель') && e.includes('увеличьте вылет')), JSON.stringify(bad.errors));
  const good = C.generate(mk(50));
  assert.strictEqual(good.ok, true, JSON.stringify(good.errors));
  assert(!good.errors.some(e => e.includes('державка')));
});

t('подкладки: зона в плане блокирует сквозное сверление над ней независимо от высоты; в стороне — можно', () => {
  const s = boxState(100, 60, 12);
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 8, d: 8.5, through: true, toolId: 'drill-8.5' })];
  s.fixture.parallels = [{ x: 50, y: 8, w: 100, d: 12 }];
  s.fixture.parallelH = 0.2; /* высота подкладок не важна: зазор под деталью считается не меньше 1.5 мм */
  assert(M.validate(s).warnings.some(w => w.includes('подкладк')), JSON.stringify(M.validate(s).warnings));
  const r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('подкладку №1')), JSON.stringify(r.errors));
  assert.strictEqual(r.breakthrough, 1);
  /* отверстие в стороне от подкладки — можно */
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 40, d: 8.5, through: true, toolId: 'drill-8.5' })];
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.errors));
  /* без заданных зон проверка по подкладкам не мешает */
  s.fixture.parallels = [];
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 8, d: 8.5, through: true, toolId: 'drill-8.5' })];
  assert.strictEqual(C.generate(s).ok, true);
  /* глухое отверстие не доходит до подкладки — не мешает, даже если зона под ним */
  s.fixture.parallels = [{ x: 50, y: 8, w: 100, d: 12 }];
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 8, d: 8.5, depth: 6, through: false, toolId: 'drill-8.5' })];
  const r4 = C.generate(s);
  assert.strictEqual(r4.ok, true, JSON.stringify(r4.errors));
});

t('мощность шпинделя: тяжёлый режим блокируется, около предела — предупреждение, лимит из state.machine', () => {
  const s = boxState(100, 60, 40);
  s.material = 'ss304';
  const op = () => M.normalizeOp({ type: 'face', depth: 5, toolId: 'face-63-eap' });
  s.ops = [Object.assign(op(), { s: 3000, f: 3000, ap: 5, passes: 1 })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('расчётная мощность резания') && e.includes('выше мощности шпинделя') && e.includes('11.00')), JSON.stringify(r.errors));
  assert(r.results[0].powerKw > C.MACHINE.powerKw);
  /* около предела (85…100 %) — предупреждение, не ошибка */
  s.ops = [Object.assign(op(), { s: 300, f: 550, ap: 5, passes: 1 })];
  const rw = C.generate(s);
  assert.strictEqual(rw.ok, true, JSON.stringify(rw.errors));
  assert(rw.warnings.some(w => w.includes('близка к мощности шпинделя')), JSON.stringify(rw.warnings));
  /* свой лимит мощности снимает ошибку */
  s.ops = [Object.assign(op(), { s: 3000, f: 3000, ap: 5, passes: 1 })];
  s.machine = { powerKw: 80 };
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.errors));
  assert.strictEqual(C.machineOf(s).powerKw, 80);
  /* нормализация machine: powerKw сохраняется, мусор отбрасывается */
  const n = M.normalize({ stock: { x: 100, y: 60, z: 12 }, machine: { powerKw: 15, junk: 1 } });
  assert.strictEqual(n.machine.powerKw, 15);
  const n2 = M.normalize({ stock: { x: 100, y: 60, z: 12 }, machine: { powerKw: -3 } });
  assert.strictEqual(n2.machine.powerKw, undefined);
});

t('снятие материала: торцевание опускает верх для следующих операций (УП, проверки, фаски, отверстия)', () => {
  const s = boxState(100, 60, 12);
  s.ops = [
    M.normalizeOp({ type: 'face', depth: 2, toolId: 'face-63-eap' }),
    M.normalizeOp({ type: 'hole', x: 20, y: 30, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' }),
    M.normalizeOp({ type: 'chamfer_outer', depth: 1, toolId: 'mill-10' }),
    M.normalizeOp({ type: 'slot', y: 10, depth: 4, toolId: 'mill-10' })
  ];
  const tops = M.opTopOffsets(s);
  assert.strictEqual(tops.topAfter, -2);
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert.strictEqual(r.results[1].topZ, -2);
  /* отверстие после торцевания: R-плоскость и дно отсчитываются от нового верха Z-2;
     глубина по умолчанию — по низу диаметра, кончик сверла уходит ниже на высоту конуса (118°) */
  assert(Math.abs(r.results[1].cycle.r - 0) < 1e-9, 'R-плоскость: ' + r.results[1].cycle.r);
  const coneH = 4.25 / Math.tan(118 * Math.PI / 360);
  assert(Math.abs(r.results[1].cycle.z - (-2 - 5 - coneH)) < 1e-3, 'дно: ' + r.results[1].cycle.z);
  /* фаска наружного контура — на новом верхе: Z = -2 - 1 = -3 */
  assert(r.results[2].segments.some(sg => Math.abs(sg.b.z - (-3)) < 1e-9), 'фаска должна быть на Z-3');
  /* паз после торцевания: слои от Z-2 вниз, последний Z-6 */
  const slotZs = r.results[3].moves.filter(m => m.m === 'cut' || m.m === 'plunge').map(m => m.z);
  assert.strictEqual(Math.min(...slotZs), -6, 'дно паза: ' + Math.min(...slotZs));
  /* проверка модели: глубина больше оставшейся высоты после торцевания */
  s.ops = [
    M.normalizeOp({ type: 'face', depth: 10, toolId: 'face-63-eap' }),
    M.normalizeOp({ type: 'hole', x: 20, y: 30, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' })
  ];
  const v = M.validate(s);
  assert(v.opIssues[1].some(x => x.includes('больше высоты заготовки 2') && x.includes('снятого слоя')), JSON.stringify(v.opIssues));
  assert.strictEqual(C.generate(s).ok, false);
  /* источник-отверстие: верхняя ступень Ø16 срезана торцеванием на 2 мм — фаска переходит на Ø12 */
  const raw = M.emptyState();
  raw.stock = M.newStock('box');
  raw.stock.holes = [{ x: 30, y: 30, d: 8, depth: 10, through: false, steps: [{ d: 16, depth: 2 }, { d: 12, depth: 5 }] }];
  raw.origin = { xy: 'bl', z: 'top' }; raw.wcs = 'G54';
  raw.ops = [
    { type: 'face', depth: 2, toolId: 'face-63-eap' },
    { type: 'chamfer_hole', x: 30, y: 30, edgeD: 16, depth: 1, toolId: 'mill-10', holeRef: { kind: 'stock', index: 0 } }
  ];
  const sn = M.normalize(raw);
  M.syncHoleRefs(sn);
  assert.strictEqual(sn.ops[1].edgeD, 12, 'фаска должна перейти на Ø12 после снятия верхней ступени Ø16');
  const info = M.holeSourceInfo(sn, { kind: 'stock', index: 0 }, M.geom(sn), 1);
  assert.strictEqual(info.topD, 12);
  assert.strictEqual(info.topAvail, 3);
  const rn = C.generate(sn);
  assert.strictEqual(rn.ok, true, JSON.stringify(rn.errors));
  assert(rn.results[1].segments.some(sg => Math.abs(sg.b.z - (-3)) < 1e-9), 'фаска отверстия на Z-3');
  /* отверстие, полностью срезанное торцеванием, считается отсутствующим */
  raw.stock.holes = [{ x: 70, y: 30, d: 8, depth: 2, through: false, steps: [] }];
  raw.ops = [
    { type: 'face', depth: 2, toolId: 'face-63-eap' },
    { type: 'chamfer_hole', x: 70, y: 30, edgeD: 8, depth: 1, toolId: 'mill-10', holeRef: { kind: 'stock', index: 0 } }
  ];
  const sn2 = M.normalize(raw);
  M.syncHoleRefs(sn2);
  const info2 = M.holeSourceInfo(sn2, { kind: 'stock', index: 0 }, M.geom(sn2), 1);
  assert.strictEqual(info2.found, false);
  assert.strictEqual(info2.topAvail, 0);
  const rn2 = C.generate(sn2);
  assert.strictEqual(rn2.ok, false);
  assert(rn2.errors.some(e => e.includes('недостаточно') || e.includes('не найдено')), JSON.stringify(rn2.errors));
});

t('CAM: длина режущей части ограничивает глубину за проход и глубину кармана', () => {
  const s = boxState(100, 60, 20);
  s.tools = M.normalizeTools([{ id: 'u1', kind: 'endmill', subtype: 'mill-end-solid', name: 'Короткая Ø10', d: 10, rc: 0.5, flutes: 4, cutLen: 8, stickout: 40, holderD: 42, holderLen: 50 }]);
  const pocket = M.normalizeOp({ type: 'pocket', x: 50, y: 30, w: 30, h: 20, r: 5, depth: 12, toolId: 'u1' }, s.tools);
  const ap = C.autoParams(s, pocket).ap;
  assert(ap <= 8 + 1e-9 && ap > 0, 'авто-глубина за проход не больше длины режущей части: ' + ap);
  /* глубина кармана 12 > длины режущей части 8 — ошибка (хвостовик трёт стенки) */
  s.ops = [pocket];
  let r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('длины режущей части')), JSON.stringify(r.errors));
  /* мелкий карман 6 ≤ 8 — можно */
  s.ops = [M.normalizeOp({ type: 'pocket', x: 50, y: 30, w: 30, h: 20, r: 5, depth: 6, toolId: 'u1' }, s.tools)];
  r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  /* ручная глубина за проход больше длины режущей части — ошибка */
  s.ops = [Object.assign(M.normalizeOp({ type: 'pocket', x: 50, y: 30, w: 30, h: 20, r: 5, depth: 6, toolId: 'u1' }, s.tools), { ap: 10 })];
  r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('заданная глубина за проход') && e.includes('длины режущей части')), JSON.stringify(r.errors));
  /* паз глубже длины режущей части — тоже ошибка */
  s.ops = [M.normalizeOp({ type: 'slot', y: 30, depth: 10, toolId: 'u1' }, s.tools)];
  r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('длины режущей части')), JSON.stringify(r.errors));
  /* торцевание (открытая поверхность) той же фрезой глубже длины режущей части — можно за несколько проходов */
  s.ops = [M.normalizeOp({ type: 'face', depth: 12, toolId: 'u1' }, s.tools)];
  r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.results[0].passesUsed >= 2, 'проходов: ' + r.results[0].passesUsed);
});

t('CAM: торцевая фреза — глубина за проход по пластинке и материалу, а не по диаметру', () => {
  const s = boxState(120, 80, 20);
  s.ops = [M.normalizeOp({ type: 'face', depth: 5, toolId: 'face-63-eap' })];
  const st = C.autoParams(s, s.ops[0]);
  assert(st.ap <= 3 && st.ap >= 1, 'сталь: глубина за проход ' + st.ap);
  assert(st.passes === Math.ceil(5 / st.ap), 'проходы: ' + st.passes + ' при ap ' + st.ap);
  s.material = 'al6061';
  const al = C.autoParams(s, s.ops[0]);
  assert(al.ap > st.ap && al.ap <= 3.5, `алюминий быстрее: ${st.ap} → ${al.ap}`);
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.results[0].passesUsed >= 2, 'проходов по глубине: ' + r.results[0].passesUsed);
  /* ручная глубина больше длины режущей части торцевой (12 мм) — ошибка */
  s.ops = [Object.assign(M.normalizeOp({ type: 'face', depth: 20, toolId: 'face-63-eap' }), { ap: 15 })];
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, false);
  assert(r2.errors.some(e => e.includes('длины режущей части')), JSON.stringify(r2.errors));
});

t('CAM: материал инструмента, полный паз и длинный вылет меняют режимы', () => {
  const s = boxState(100, 60, 12);
  const base = { id: 'u1', kind: 'endmill', subtype: 'mill-end-solid', name: 'Фреза', d: 10, cutLen: 25, stickout: 40, holderD: 42, holderLen: 50 };
  const mk = extra => M.normalizeTools([Object.assign({}, base, extra)])[0];
  const pocketRaw = { type: 'pocket', x: 50, y: 30, w: 30, h: 20, r: 5, depth: 3, toolId: 'u1' };
  s.tools = [mk({ toolMat: 'carbide' })];
  const aC = C.autoParams(s, M.normalizeOp(pocketRaw, s.tools));
  s.tools = [mk({ toolMat: 'hss' })];
  const aH = C.autoParams(s, M.normalizeOp(pocketRaw, s.tools));
  assert(aH.s < aC.s && aH.f < aC.f, `HSS медленнее: S ${aC.s}→${aH.s}, F ${aC.f}→${aH.f}`);
  /* полный паз той же фрезой — подача ниже, чем у кармана */
  s.tools = [mk({ toolMat: 'carbide' })];
  const aSlot = C.autoParams(s, M.normalizeOp({ type: 'slot', y: 30, depth: 3, toolId: 'u1' }, s.tools));
  assert(aSlot.f < aC.f, `паз медленнее: ${aSlot.f} vs ${aC.f}`);
  /* длинный вылет (80 мм при Ø10 = 8 диаметров): подача и глубина ниже + предупреждение */
  s.tools = [mk({ toolMat: 'carbide', stickout: 80 })];
  s.ops = [M.normalizeOp(pocketRaw, s.tools)];
  const aL = C.autoParams(s, s.ops[0]);
  assert(aL.ap < aC.ap && aL.f < aC.f, `длинный вылет снижает: ap ${aC.ap}→${aL.ap}, F ${aC.f}→${aL.f}`);
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.warnings.some(w => w.includes('длинный вылет')), JSON.stringify(r.warnings));
  /* твёрдосплавное сверло того же диаметра быстрее HSS */
  const s2 = boxState(100, 60, 12);
  const aHss = C.autoParams(s2, M.normalizeOp({ type: 'hole', x: 50, y: 30, d: 8.5, depth: 4, through: false, toolId: 'drill-8.5' }));
  s2.tools = M.normalizeTools([{ id: 'u1', kind: 'drill', subtype: 'drill-solid', name: 'Твёрдосплавное', d: 8.5, flutes: 2, tipAngle: 118, tipR: 0, toolMat: 'carbide', cutLen: 50, stickout: 50, holderD: 40, holderLen: 55 }]);
  const opC = M.normalizeOp({ type: 'hole', x: 50, y: 30, d: 8.5, depth: 4, through: false, toolId: 'u1' }, s2.tools);
  const aCarb = C.autoParams(s2, opC);
  assert(aCarb.s > aHss.s, `твёрдосплавное сверло быстрее: ${aHss.s} → ${aCarb.s}`);
});

t('CAM: глубина глухого отверстия — по низу диаметра или по кончику сверла', () => {
  const s = boxState(100, 60, 12);
  s.ops = [M.normalizeOp({ type: 'hole', x: 50, y: 30, d: 8.5, depth: 5, through: false, depthMode: 'cyl', toolId: 'drill-8.5' })];
  const rc = C.generate(s);
  assert.strictEqual(rc.ok, true, JSON.stringify(rc.errors));
  const coneH = 4.25 / Math.tan(118 * Math.PI / 360);
  assert(Math.abs(rc.results[0].cycle.z - (-5 - coneH)) < 1e-3, 'по низу диаметра Z: ' + rc.results[0].cycle.z);
  s.ops[0].depthMode = 'tip';
  const rt = C.generate(s);
  assert.strictEqual(rt.ok, true, JSON.stringify(rt.errors));
  assert(Math.abs(rt.results[0].cycle.z - (-5)) < 1e-6, 'по кончику Z: ' + rt.results[0].cycle.z);
  /* по кончику глубина меньше высоты конуса — предупреждение */
  s.ops[0].depth = 2;
  const rw = C.generate(s);
  assert(rw.warnings.some(w => w.includes('меньше высоты конуса')), JSON.stringify(rw.warnings));
  /* по низу диаметра глухое выходит за низ заготовки — ошибка */
  s.stock.z = 6;
  s.ops[0] = M.normalizeOp({ type: 'hole', x: 50, y: 30, d: 8.5, depth: 5, through: false, depthMode: 'cyl', toolId: 'drill-8.5' });
  const re = C.generate(s);
  assert.strictEqual(re.ok, false);
  assert(re.errors.some(e => e.includes('выходит за низ заготовки')), JSON.stringify(re.errors));
  /* по кончику та же глубина 5 в 6 мм — проходит */
  s.ops[0].depthMode = 'tip';
  const ro = C.generate(s);
  assert.strictEqual(ro.ok, true, JSON.stringify(ro.errors));
});

t('тиски: зазор 0 запрещает сквозной проход вниз, подъём разрешает до платформы; губки ловят фрезу', () => {
  const s = boxState(100, 60, 12);
  s.fixture.type = 'vise';
  s.fixture.vise.gap = 0;
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, depth: 0, through: true, toolId: 'drill-8.5' })];
  const r0 = C.generate(s);
  assert.strictEqual(r0.ok, false);
  assert(r0.errors.some(e => e.includes('перебег невозможен')), JSON.stringify(r0.errors));
  s.fixture.vise.gap = 10;
  const r1 = C.generate(s);
  assert.strictEqual(r1.ok, true, JSON.stringify(r1.errors));
  assert.strictEqual(r1.results[0].cycle.z, -13);
  assert.strictEqual(r1.breakthrough, 1);
  assert.strictEqual(r1.safeZ, 53, 'безопасная высота выше губок: платформа -22 + 55 + 20');
  s.fixture.vise.gap = 1.2;
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.errors));
  assert.strictEqual(r2.results[0].cycle.z, -12.7);

  const s2 = boxState(100, 60, 12);
  s2.fixture.type = 'vise';
  s2.ops = [Object.assign(M.normalizeOp({ type: 'slot', y: 30, depth: 4, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null })];
  const rs = C.generate(s2);
  assert.strictEqual(rs.ok, false);
  assert(rs.errors.some(e => e.includes('задевает губку тисков')), JSON.stringify(rs.errors));

  s2.fixture.vise.orientation = 'y';
  const ry = C.generate(s2);
  assert.strictEqual(ry.ok, true, JSON.stringify(ry.errors));
});

t('тиски: прижимы поверх заготовки и поворот по X/Y/Z учитываются в безопасной высоте и столкновениях', () => {
  const s = boxState(100, 60, 12);
  s.fixture.type = 'vise';
  s.fixture.clamps = [{ x: 85, y: 45, w: 20, d: 20, zTop: 80 }];
  s.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 20, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert.strictEqual(r.safeZ, 100, 'прижим выше губок поднимает безопасную высоту');
  s.fixture.clamps = [];
  const r0 = C.generate(s);
  assert.strictEqual(r0.safeZ, 63, 'без прижимов безопасная высота по верху губок 43 + 20');

  const s2 = boxState(100, 60, 12);
  s2.fixture.type = 'vise';
  s2.fixture.clamps = [{ x: 50, y: 30, w: 20, d: 20, zTop: 20 }];
  s2.ops = [Object.assign(M.normalizeOp({ type: 'slot', y: 30, depth: 4, toolId: 'mill-10' }), { s: null, f: null, ap: null, passes: null })];
  const rs = C.generate(s2);
  assert.strictEqual(rs.ok, false);
  assert(rs.errors.some(e => e.includes('задевает прижим/оснастку №1')), JSON.stringify(rs.errors));

  /* поворот заготовки вокруг X на 90°: высота 12 → 60, платформа уходит на новый низ */
  const s3 = boxState(100, 60, 12);
  s3.fixture.type = 'vise';
  s3.fixture.vise.rot = { x: 90, y: 0, z: 0 };
  s3.ops = [M.normalizeOp({ type: 'hole', x: 20, y: 6, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' })];
  const rr = C.generate(s3);
  assert.strictEqual(rr.safeZ, 44, 'верх повёрнутой заготовки Z24 выше губок Z19 → безопасная Z44');
});

t('тиски: подкладки под заготовкой поднимают её и блокируют проход сквозь зону подкладки', () => {
  const s = boxState(100, 60, 12);
  s.fixture.type = 'vise';
  s.fixture.parallels = [{ x: 50, y: 30, w: 40, d: 30 }];
  s.fixture.parallelH = 20;
  s.fixture.vise.gap = 0;
  s.ops = [M.normalizeOp({ type: 'hole', x: 50, y: 30, d: 8.5, depth: 0, through: true, toolId: 'drill-8.5' })];
  const r = C.generate(s);
  assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes('подкладку №1')), JSON.stringify(r.errors));
  s.ops = [M.normalizeOp({ type: 'hole', x: 15, y: 15, d: 8.5, depth: 0, through: true, toolId: 'drill-8.5' })];
  const r2 = C.generate(s);
  assert.strictEqual(r2.ok, true, JSON.stringify(r2.errors));
  assert.strictEqual(r2.breakthrough, 1, 'подкладки подняли деталь на 20 мм — перебег 1 мм возможен');
  assert.strictEqual(r2.safeZ, 43, 'платформа опущена на 20 мм: верх губок Z23 + 20 = 43');
});

console.log(ok + ' tests passed');
