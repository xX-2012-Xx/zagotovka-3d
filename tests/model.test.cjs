const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = process.argv[2] || path.join(__dirname, '..', 'js');
global.window = global;
eval(fs.readFileSync(path.join(root, 'tools.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'model.js'), 'utf8'));
const M = window.ZagModel;

let ok = 0;
function t(name, fn){ try{ fn(); ok++; console.log('PASS', name); }catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; } }

t('default: валидна, есть готовое отверстие и 5 операций', () => {
  const s = M.defaultState();
  const v = M.validate(s);
  assert.deepStrictEqual(v.warnings, []);
  assert(v.opIssues.every(a => a.length === 0));
  assert(v.holeIssues.every(a => a.length === 0));
  assert.strictEqual(s.stock.holes.length, 1);
  assert.strictEqual(s.ops.length, 5);
});

t('geom box bl/top', () => {
  const g = M.geom(M.defaultState());
  assert.strictEqual(g.shape, 'box');
  assert.strictEqual(g.x0, 0); assert.strictEqual(g.x1, 100);
  assert.strictEqual(g.y0, 0); assert.strictEqual(g.y1, 60);
  assert.strictEqual(g.z0, -12); assert.strictEqual(g.z1, 0);
  assert.strictEqual(g.rEff, 6);
});

t('geom box center/bottom', () => {
  const s = M.defaultState(); s.origin = { xy:'center', z:'bottom' };
  const g = M.geom(s);
  assert.strictEqual(g.x0, -50); assert.strictEqual(g.x1, 50);
  assert.strictEqual(g.y0, -30); assert.strictEqual(g.y1, 30);
  assert.strictEqual(g.z0, 0); assert.strictEqual(g.z1, 12);
});

t('geom cyl center & edge', () => {
  const s = M.defaultState(); s.stock.shape = 'cyl'; s.origin.xy = 'center';
  let g = M.geom(s);
  assert.strictEqual(g.shape, 'cyl'); assert.strictEqual(g.R, 30); assert.strictEqual(g.cx, 0); assert.strictEqual(g.cy, 0);
  s.origin.xy = 'edge';
  g = M.geom(s);
  assert.strictEqual(g.cx, 30); assert.strictEqual(g.x0, 0); assert.strictEqual(g.x1, 60);
});

t('geom hex center & flat', () => {
  const s = M.defaultState(); s.stock.shape = 'hex'; s.stock.s = 50; s.origin.xy = 'center';
  let g = M.geom(s);
  const R = 50 / Math.sqrt(3);
  assert.strictEqual(g.shape, 'hex'); assert(Math.abs(g.R - R) < 1e-9);
  assert(Math.abs(g.x0 + R) < 1e-9); assert(Math.abs(g.x1 - R) < 1e-9);
  assert.strictEqual(g.y0, -25); assert.strictEqual(g.y1, 25);
  s.origin.xy = 'flat';
  g = M.geom(s);
  assert.strictEqual(g.cy, 25); assert.strictEqual(g.y0, 0); assert.strictEqual(g.y1, 50);
});

t('hex: расстояние до границ', () => {
  const s = M.defaultState(); s.stock.shape = 'hex'; s.stock.s = 50; s.origin.xy = 'center';
  const g = M.geom(s);
  assert(Math.abs(M.stockInsideDist(g, 0, 0) - 25) < 1e-6);
  assert(Math.abs(M.stockInsideDist(g, 0, 25)) < 1e-6);
  assert(M.stockInsideDist(g, 30, 0) < 0);
  const pts = M.hexPoints(g.cx, g.cy, g.S);
  assert.strictEqual(pts.length, 6);
});

t('tool plan default', () => {
  const p = M.toolPlan(M.defaultState());
  assert.strictEqual(p.list.length, 2);
  assert.strictEqual(p.list[0].tno, 1); assert.strictEqual(p.list[0].d, 8.5); assert.strictEqual(p.list[0].count, 4);
  assert.strictEqual(p.list[1].tno, 2); assert.strictEqual(p.list[1].d, 8); assert.strictEqual(p.list[1].count, 1);
});

t('custom tools share number only within kind', () => {
  const s = M.defaultState();
  s.ops = [
    { type:'hole', x:10, y:10, d:5, depth:5, through:true, toolId:'custom', toolD:5 },
    { type:'pocket', x:50, y:30, w:20, h:20, r:3, depth:2, toolId:'custom', toolD:5 },
    { type:'hole', x:20, y:10, d:5, depth:5, through:true, toolId:'custom', toolD:5 }
  ];
  const p = M.toolPlan(s);
  assert.strictEqual(p.list.length, 2);
  assert.strictEqual(p.list[0].tno, 1); assert.strictEqual(p.list[0].count, 2);
  assert.strictEqual(p.list[1].tno, 2); assert.strictEqual(p.list[1].count, 1);
});

t('roundedRectPoints counts', () => {
  assert.strictEqual(M.roundedRectPoints(0, 0, 20, 10, 0, 3).length, 4);
  assert.strictEqual(M.roundedRectPoints(0, 0, 20, 10, 2, 3).length, 16);
});

t('stockInsideDist box & cyl', () => {
  const s = M.defaultState();
  const g = M.geom(s);
  assert(Math.abs(M.stockInsideDist(g, 50, 30) - 30) < 1e-6);
  assert(M.stockInsideDist(g, 0, 0) < 0);
  assert(M.stockInsideDist(g, 0.5, 0.5) < 0);
  s.stock.shape = 'cyl'; s.origin.xy = 'center';
  const gc = M.geom(s);
  assert(Math.abs(M.stockInsideDist(gc, 0, 0) - 30) < 1e-6);
  assert(M.stockInsideDist(gc, 30, 0) < 1e-6);
  assert(M.stockInsideDist(gc, 40, 0) < 0);
});

t('warnings операций (Ø, глубина, R, фреза, габарит)', () => {
  const s = M.defaultState();
  s.stock.holes = [];
  s.ops = [
    { type:'hole', x:50, y:30, d:8, depth:20, through:false, toolId:'drill-8.5', toolD:8 },
    { type:'hole', x:1, y:1, d:10, depth:0, through:true, toolId:'custom', toolD:10 },
    { type:'pocket', x:50, y:30, w:20, h:20, r:2, depth:4, toolId:'mill-10', toolD:10 },
    { type:'pocket', x:50, y:30, w:4, h:4, r:0, depth:4, toolId:'mill-10', toolD:10 },
    { type:'pocket', x:1, y:1, w:20, h:10, r:0, depth:4, toolId:'mill-6', toolD:6 }
  ];
  const v = M.validate(s);
  const txt = v.warnings.join('\n');
  assert(txt.includes('Операция 1:') && txt.includes('не совпадает'));
  assert(txt.includes('Глубина 20'));
  assert(txt.includes('Операция 2:') && txt.includes('выходит за габарит'));
  assert(v.opIssues[2].some(x => x.includes('меньше радиуса фрезы')));
  assert(v.opIssues[3].some(x => x.includes('больше меньшей стороны')));
  assert(v.opIssues[4].some(x => x.includes('выходит за габарит')));
});

t('готовые отверстия: проверки и пересечения с обработкой', () => {
  const s = M.defaultState();
  // готовое Ø20 в центре (50,30), сквозное; операции:
  s.ops = [
    { type:'hole', x:50, y:30, d:20, depth:0, through:true, toolId:'drill-20', toolD:20 },        // уже есть
    { type:'hole', x:50, y:30, d:22, depth:0, through:true, toolId:'custom', toolD:22 },          // пересекается (больше)
    { type:'hole', x:58, y:30, d:8.5, depth:0, through:true, toolId:'drill-8.5', toolD:8.5 },     // частично пересекается
    { type:'pocket', x:50, y:20, w:20, h:10, r:3, depth:4, toolId:'mill-8', toolD:8 }              // касается/пересекает круг
  ];
  const v = M.validate(s);
  assert(v.opIssues[0].some(x => x.includes('уже есть')), 'не поймано «уже есть»: ' + v.opIssues[0]);
  assert(v.opIssues[1].some(x => x.includes('пересекается')), 'не поймано пересечение Ø22');
  assert(v.opIssues[2].some(x => x.includes('пересекается')), 'не поймано частичное пересечение');
  assert(v.opIssues[3].some(x => x.includes('пересекает готовое отверстие')), 'не поймано пересечение кармана');

  // глубина и габарит готового отверстия
  const s2 = M.defaultState();
  s2.stock.holes = [
    { x:50, y:30, d:20, depth:99, through:false },
    { x:2, y:2, d:20, depth:0, through:true },
    { x:50, y:30, d:20, depth:0, through:true },
    { x:55, y:30, d:10, depth:0, through:true }
  ];
  s2.ops = [];
  const v2 = M.validate(s2);
  assert(v2.holeIssues[0].some(x => x.includes('больше высоты')));
  assert(v2.holeIssues[1].some(x => x.includes('габарит')));
  assert(v2.warnings.some(x => x.includes('Готовые отверстия Г3 и Г4 пересекаются')));
});

t('готовое отверстие в цилиндре: глубина/габарит', () => {
  const s = M.defaultState();
  s.stock.shape = 'cyl'; s.origin.xy = 'center';
  s.stock.holes = [{ x:0, y:0, d:20, depth:3, through:false }]; // d<=D, глубина меньше H
  s.ops = [];
  s.stock.dia = 30; s.stock.z = 10;
  let v = M.validate(s);
  assert.deepStrictEqual(v.warnings, []);
  s.stock.holes[0].x = 12; // 12 + 10 > 15 — выходит
  v = M.validate(s);
  assert(v.holeIssues[0].some(x => x.includes('габарит')));
});

t('normalize old v1 format', () => {
  const old = {
    stock: { x:100, y:60, z:12 }, origin: { xy:'bl', z:'top' }, activeWcs:'G57',
    holes: [{ x:20, y:20, d:8.5, depth:0, through:true }],
    pockets: [{ x:50, y:30, w:20, h:10, depth:3 }]
  };
  const s = M.normalize(old);
  assert.strictEqual(s.wcs, 'G57');
  assert.strictEqual(s.ops.length, 2);
  assert.strictEqual(s.ops[0].type, 'hole');
  assert.strictEqual(s.ops[0].toolId, 'drill-8.5');
  assert.strictEqual(s.ops[1].type, 'pocket');
  assert.strictEqual(s.ops[1].toolId, 'custom');
  assert.deepStrictEqual(s.stock.holes, []);
});

t('normalize roundtrip + пустой старт', () => {
  const s = M.defaultState();
  const r = M.normalize(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(r, s);
  const g = M.normalize({ foo: 1 });
  assert.strictEqual(g.stock, null);
  assert.deepStrictEqual(g.ops, []);
  assert.strictEqual(M.normalize(null).stock, null);
  const e = M.emptyState();
  assert.strictEqual(e.stock, null);
  assert.strictEqual(e.origin, null);
  assert.strictEqual(e.wcs, null);
});

t('newStock: примитивы и их размеры по умолчанию', () => {
  const b = M.newStock('box'); assert.strictEqual(b.shape, 'box'); assert.strictEqual(b.x, 100);
  const c = M.newStock('cyl'); assert.strictEqual(c.shape, 'cyl'); assert.strictEqual(c.dia, 60); assert.strictEqual(c.z, 40);
  const h = M.newStock('hex'); assert.strictEqual(h.shape, 'hex'); assert.strictEqual(h.s, 50); assert.strictEqual(h.z, 40);
  assert.strictEqual(M.newStock('prism').shape, 'prism');
  assert.strictEqual(M.newStock('revolve').shape, 'revolve');
});

t('заготовка по эскизу: вытяжка (prism)', () => {
  const pts = [{x:0,y:0},{x:60,y:0},{x:60,y:20},{x:30,y:20},{x:30,y:40},{x:0,y:40}];
  const st = M.stockFromSketch('prism', pts, { h: 15 });
  assert.strictEqual(st.shape, 'prism'); assert.strictEqual(st.z, 15); assert.strictEqual(st.points.length, 6);
  const s = { stock: st, origin: { xy:'sketch', z:'top' }, wcs:'G54', ops: [] };
  let g = M.geom(s);
  assert.strictEqual(g.shape, 'prism');
  assert.strictEqual(g.x0, 0); assert.strictEqual(g.x1, 60);
  assert.strictEqual(g.y0, 0); assert.strictEqual(g.y1, 40);
  assert.strictEqual(g.z0, -15); assert.strictEqual(g.z1, 0);
  assert(M.stockInsideDist(g, 15, 10) > 0);
  assert(M.stockInsideDist(g, 50, 30) < 0, 'точка в вырезе должна быть вне');
  // центр габарита
  s.origin = { xy:'center', z:'bottom' };
  g = M.geom(s);
  assert.strictEqual(g.x0, -30); assert.strictEqual(g.x1, 30);
  assert.strictEqual(g.y0, -20); assert.strictEqual(g.y1, 20);
  assert.strictEqual(g.z0, 0); assert.strictEqual(g.z1, 15);
  // угловой ноль
  s.origin = { xy:'bl', z:'top' };
  g = M.geom(s);
  assert.strictEqual(g.x0, 0); assert.strictEqual(g.y0, 0);
  // валидация отверстия в вырезе
  s.ops = [{ type:'hole', x:50, y:30, d:5, depth:0, through:true, toolId:'custom', toolD:5 }];
  const v = M.validate(s);
  assert(v.opIssues[0].some(x => x.includes('выходит за габарит')));
});

t('заготовка по эскизу: вращение (revolve) вокруг X и Y', () => {
  // ось X: профиль ступенчатого вала: x 0..80, r 0..20
  const pts = [{x:0,y:0},{x:80,y:0},{x:80,y:12},{x:40,y:12},{x:40,y:20},{x:0,y:20}];
  const st = M.stockFromSketch('revolve', pts, { axis:'x' });
  assert.strictEqual(st.shape, 'revolve'); assert.strictEqual(st.axis, 'x');
  const s = { stock: st, origin: { xy:'sketch', z:'axis' }, wcs:'G55', ops: [] };
  let g = M.geom(s);
  assert.strictEqual(g.shape, 'revolve'); assert.strictEqual(g.axis, 'x');
  assert.strictEqual(g.aMin, 0); assert.strictEqual(g.aMax, 80);
  assert(Math.abs(g.Rmax - 20) < 1e-9);
  assert.strictEqual(g.x0, 0); assert.strictEqual(g.x1, 80);
  assert.strictEqual(g.y0, -20); assert.strictEqual(g.y1, 20);
  assert.strictEqual(g.z0, -20); assert.strictEqual(g.z1, 20);
  assert(g.footprint.length >= 8);
  assert(M.stockInsideDist(g, 20, 0) > 0, 'центр вала внутри');
  assert(M.stockInsideDist(g, 20, 25) < 0, 'вне радиуса');
  assert(M.stockInsideDist(g, 90, 0) < 0, 'вне длины');
  // центр по оси X
  s.origin = { xy:'center', z:'axis' };
  g = M.geom(s);
  assert.strictEqual(g.x0, -40); assert.strictEqual(g.x1, 40);
  assert.strictEqual(g.y0, -20); assert.strictEqual(g.y1, 20);
  // ось Y: профиль (r=x, координата y)
  const stY = M.stockFromSketch('revolve', [{x:0,y:0},{x:15,y:0},{x:15,y:30},{x:0,y:30}], { axis:'y' });
  const sy = { stock: stY, origin: { xy:'sketch', z:'axis' }, wcs:'G54', ops: [] };
  const gy = M.geom(sy);
  assert.strictEqual(gy.axis, 'y');
  assert(Math.abs(gy.Rmax - 15) < 1e-9);
  assert.strictEqual(gy.y0, 0); assert.strictEqual(gy.y1, 30);
  assert.strictEqual(gy.x0, -15); assert.strictEqual(gy.x1, 15);
  assert.strictEqual(gy.z0, -15); assert.strictEqual(gy.z1, 15);
  // глубина операции для тела вращения считается от габарита Z (2R = 40)
  sy.ops = [{ type:'hole', x:0, y:15, d:5, depth:41, through:false, toolId:'custom', toolD:5 }];
  const v = M.validate(sy);
  assert(v.opIssues[0].some(x => x.includes('больше высоты заготовки')));
  assert.strictEqual(M.summary(s).includes('вокруг оси X'), true);
  assert.strictEqual(M.summary(sy).includes('вокруг оси Y'), true);
});

t('эскиз: нормализация отрицательных радиусов при вращении', () => {
  const st = M.stockFromSketch('revolve', [{x:0,y:0},{x:20,y:0},{x:20,y:-10},{x:0,y:-10}], { axis:'x' });
  assert(st.points.every(p => p.y >= 0));
});

t('normalize invalid tool ids / shape hex / origin', () => {
  const s = M.normalize({ stock:{ shape:'hex', s:40, z:30, holes:[{x:0,y:0,d:5,through:true}] }, origin:{ xy:'flat', z:'bottom' }, wcs:'G55', ops:[
    { type:'hole', d:6, toolId:'mill-10' },
    { type:'pocket', w:10, h:10, depth:2, toolId:'drill-5' },
    { type:'unknown' }
  ]});
  assert.strictEqual(s.stock.shape, 'hex');
  assert.strictEqual(s.stock.s, 40);
  assert.strictEqual(s.stock.holes.length, 1);
  assert.strictEqual(s.origin.xy, 'flat');
  assert.strictEqual(s.ops.length, 2);
  assert.strictEqual(s.ops[0].toolId, 'custom');
  assert.strictEqual(s.ops[1].toolId, 'custom');
  // для бруска flat недопустим → bl
  const b = M.normalize({ stock:{ shape:'box' }, origin:{ xy:'flat' }, ops:[] });
  assert.strictEqual(b.origin.xy, 'bl');
});

t('резьба: метчики, нормализация, проверки', () => {
  assert.strictEqual(window.ZagTools.listFor('thread').length, 6);
  const op = M.normalizeOp({ type:'thread', x:70, y:45, d:6, depth:12, through:false, toolId:'tap-m6' });
  assert.strictEqual(op.type, 'thread');
  assert.strictEqual(op.toolId, 'tap-m6');
  const tt = M.toolFor(op); assert.strictEqual(tt.kind, 'tap'); assert.strictEqual(tt.d, 6);
  const st = M.defaultState(); st.ops = [op];
  const v = M.validate(st);
  assert.deepStrictEqual(v.warnings, []);
  assert(M.summary(st).includes('Резьба: X 70  Y 45  Ø6  глуб. 12'));
  const mismatch = M.normalizeOp({ type:'thread', x:70, y:45, d:10, depth:12, through:false, toolId:'tap-m6' });
  const vm = M.validate(Object.assign({}, st, { ops:[mismatch] }));
  assert(vm.opIssues[0].some(x => x.includes('Ø резьбы')));
  const wrongTool = M.normalizeOp({ type:'thread', d:6, toolId:'drill-6.8', through:true });
  assert.strictEqual(wrongTool.toolId, 'custom');
  const p = M.toolPlan(Object.assign({}, st, { ops:[M.normalizeOp({ type:'hole', x:10,y:10,d:8.5,through:true,toolId:'drill-8.5' }), op] }));
  assert.strictEqual(p.list.length, 2);
  assert.strictEqual(p.list[1].name, 'Метчик M6×1,0');
});
t('summary: заготовка, готовые отверстия, обработка', () => {
  const s = M.defaultState();
  const txt = M.summary(s);
  assert(txt.includes('Заготовка: 100 × 60 × 12'));
  assert(txt.includes('Готовые отверстия в заготовке (уже есть):'));
  assert(txt.includes('Г1. X 50  Y 30  Ø20  сквозное'));
  assert(txt.includes('Обработка:'));
  assert(txt.includes('Сверление: X 18  Y 18'));
  assert(txt.includes('Карман: X 50  Y 10  30×12  R4'));
  assert(txt.includes('T1') && txt.includes('T2'));
  const sh = M.defaultState(); sh.stock.shape = 'hex'; sh.stock.s = 42;
  assert(M.summary(sh).includes('шестигранник S42 (под ключ)'));
});

t('аудит: выход кармана за скруглённую заготовку ловится', () => {
  const s = M.defaultState();
  s.stock = { shape:'box', x:128.348, y:89.095, z:12, r:40.702, dia:60, s:50, holes:[] };
  s.origin = { xy:'bl', z:'top' };
  s.ops = [{ type:'pocket', x:81.866, y:59.641, w:56.612, h:58.067, r:16.835, depth:4, toolId:'mill-6', toolD:6 }];
  const v = M.validate(s);
  assert(v.warnings.some(w => w.includes('выходит за габарит')), 'выход не пойман');
});

t('аудит: ограничения экстремальных значений и fmt', () => {
  const n = M.normalize({ stock:{ x:1e20, y:1, z:-5 }, origin:{xy:'bl'}, ops:[{ type:'hole', x:1e20, y:0, d:8.5, toolId:'drill-8.5' }] });
  assert.strictEqual(n.stock.x, M.MAX_COORD);
  assert.strictEqual(n.stock.y, 1);
  assert.strictEqual(n.stock.z, 0.1);
  assert.strictEqual(n.ops[0].x, M.MAX_COORD);
  assert.notStrictEqual(M.fmt(1e308), 'Infinity');
});

console.log(ok + ' tests passed');
