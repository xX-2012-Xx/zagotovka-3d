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
  /* 6 метчиков по акту (M4–M14) + 4 типовых (M3, M5, M16, M20) */
  assert.strictEqual(window.ZagTools.listFor('thread').length, 10);
  const op = M.normalizeOp({ type:'thread', x:70, y:45, d:6, depth:12, through:false, toolId:'tap-m6' });
  assert.strictEqual(op.type, 'thread');
  assert.strictEqual(op.toolId, 'tap-m6');
  const tt = M.toolFor(op); assert.strictEqual(tt.kind, 'tap'); assert.strictEqual(tt.d, 6);
  const st = M.defaultState(); st.ops = [op]; st.magazine[2] = 'cat:tap-m6';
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

t('элементы заготовки: выступы и вырезы — нормализация, геометрия, проверки', () => {
  const raw = M.defaultState();
  raw.stock.holes = [];
  raw.ops = [];
  raw.stock.elements = [
    { kind:'boss', shape:'cyl', x:20, y:30, d:16, depth:5 },
    { kind:'cut', shape:'box', x:80, y:30, w:20, h:12, r:2, depth:4, through:false },
    { kind:'boss', shape:'hex', x:0, y:0 },
    { kind:'cut', shape:'box', x:0, y:0, w:-5, depth:-2 }
  ];
  const n = M.normalize(raw);
  assert.strictEqual(n.stock.elements.length, 3, 'неизвестная форма отброшена');
  assert.deepStrictEqual(n.stock.elements[0], { kind:'boss', shape:'cyl', x:20, y:30, depth:5, through:false, d:16 });
  assert.strictEqual(n.stock.elements[1].through, false);
  assert.strictEqual(n.stock.elements[2].depth, 0.1);
  assert.strictEqual(n.stock.elements[2].w, 0.1);
  const g = M.geom(n);
  assert.strictEqual(g.zMax, 5);
  assert.strictEqual(g.bosses.length, 1);
  assert.strictEqual(g.cuts.length, 2);
  assert.strictEqual(M.elementLabel(g.elements, 0), 'В1');
  assert.strictEqual(M.elementLabel(g.elements, 1), 'У1');
  assert.strictEqual(M.elementLabel(g.elements, 2), 'У2');

  /* корректная пара без пересечений */
  n.stock.elements = [
    { kind:'boss', shape:'cyl', x:20, y:30, d:16, depth:5 },
    { kind:'cut', shape:'box', x:80, y:30, w:20, h:12, r:2, depth:4 }
  ].map(M.normalizeStockElement);
  let v = M.validate(n);
  assert.deepStrictEqual(v.elementIssues, [[], []]);
  assert.deepStrictEqual(v.warnings, []);
  const txt = M.summary(n);
  assert(txt.includes('Элементы заготовки (выступы и вырезы):'));
  assert(txt.includes('В1. Выступ: X 20  Y 30  Ø16  высота 5'));
  assert(txt.includes('У1. Вырез: X 80  Y 30  20×12 R2  глуб. 4'));
  assert(txt.includes('(с выступами до Z5)'));

  /* проверки: выходит за габарит, глубже высоты, пересечения с отверстием и между собой */
  const bad = M.defaultState(); bad.ops = [];
  bad.stock.elements = [
    { kind:'boss', shape:'box', x:95, y:30, w:20, h:10, r:0, depth:5 },
    { kind:'cut', shape:'box', x:50, y:30, w:20, h:10, r:0, depth:13 },
    { kind:'boss', shape:'cyl', x:50, y:30, d:8, depth:2 },
    { kind:'boss', shape:'cyl', x:50, y:30, d:8, depth:2 }
  ].map(M.normalizeStockElement);
  v = M.validate(bad);
  assert(v.elementIssues[0].some(m => m.includes('выходит за габарит')), JSON.stringify(v.elementIssues[0]));
  assert(v.elementIssues[1].some(m => m.includes('больше высоты заготовки')), JSON.stringify(v.elementIssues[1]));
  assert(v.elementIssues[2].some(m => m.includes('пересекается с готовым отверстием Г1')), JSON.stringify(v.elementIssues[2]));
  assert(v.elementIssues[2].some(m => m.includes('пересекается с элементом У1')), JSON.stringify(v.elementIssues[2]));
  assert(v.elementIssues[3].some(m => m.includes('пересекается с элементом В2')), JSON.stringify(v.elementIssues[3]));
  assert(v.warnings.some(w => w.startsWith('Элемент заготовки В1:')));

  /* тело вращения — элементы недоступны */
  const rev = M.emptyState(); rev.stock = M.newStock('revolve'); rev.origin = { xy:'center', z:'axis' }; rev.wcs = 'G54';
  rev.stock.elements = [M.normalizeStockElement({ kind:'boss', shape:'cyl', x:0, y:0, d:4, depth:2 })];
  assert(M.validate(rev).elementIssues[0].some(m => m.includes('недоступны для тела вращения')));

  /* операции, задевающие выступ, ловятся проверкой */
  const opsState = M.defaultState(); opsState.ops = []; opsState.stock.holes = [];
  opsState.stock.elements = [M.normalizeStockElement({ kind:'boss', shape:'cyl', x:4, y:30, d:6, depth:5 })];
  const addOp = o => opsState.ops.push(M.normalizeOp(o));
  addOp({ type:'hole', x:4, y:30, d:8.5, through:true, toolId:'drill-8.5' });
  addOp({ type:'pocket', x:4, y:30, w:20, h:20, r:5, depth:3, toolId:'mill-10' });
  addOp({ type:'face', depth:1, toolId:'face-63-eap' });
  addOp({ type:'slot', y:30, depth:2, toolId:'mill-10' });
  addOp({ type:'chamfer_hole', x:4, y:30, edgeD:20, depth:1, toolId:'mill-10' });
  addOp({ type:'step', x:4, y:30, pilotD:8.5, stepD:14, depth:2, toolId:'mill-6' });
  addOp({ type:'chamfer_outer', depth:1, toolId:'mill-10' });
  v = M.validate(opsState);
  assert(v.opIssues[0].some(m => m.includes('задевает выступ заготовки В1')), JSON.stringify(v.opIssues[0]));
  assert(v.opIssues[1].some(m => m.includes('задевает выступ заготовки В1')), JSON.stringify(v.opIssues[1]));
  assert(v.opIssues[2].some(m => m.includes('несовместимо с выступами заготовки')), JSON.stringify(v.opIssues[2]));
  assert(v.opIssues[3].some(m => m.includes('задевает выступ заготовки В1')), JSON.stringify(v.opIssues[3]));
  assert(v.opIssues[4].some(m => m.includes('задевает выступ заготовки В1')), JSON.stringify(v.opIssues[4]));
  assert(v.opIssues[5].some(m => m.includes('задевает выступ заготовки В1')), JSON.stringify(v.opIssues[5]));
  assert(v.opIssues[6].some(m => m.includes('задевает выступ заготовки В1')), JSON.stringify(v.opIssues[6]));
});

t('каталог инструмента: расширен, источники, фасочные фрезы, резьбофрезы', () => {
  const T = window.ZagTools;
  assert.strictEqual(T.CATALOG.length, 58);
  const act = T.CATALOG.filter(t => !t.src || t.src === 'act');
  const typ = T.CATALOG.filter(t => t.src === 'typical');
  const stock = T.CATALOG.filter(t => t.src === 'stock');
  assert.deepStrictEqual([act.length, typ.length, stock.length], [26, 27, 5]);
  assert.strictEqual(new Set(T.CATALOG.map(t => t.id)).size, T.CATALOG.length, 'id уникальны');
  ['eap300r-16','eap300r-20','mill-3','mill-4','mill-5','mill-25','drill-2.5','drill-4.2','tap-m3','tap-m16','chamfer-10-90','threadmill-m6']
    .forEach(id => assert(T.byId[id], 'нет в каталоге: ' + id));
  assert.strictEqual(T.byId['eap300r-16'].flutes, 2);
  assert.strictEqual(T.byId['eap300r-16'].code, 'EAP300R-C16-16-120L-2T');
  assert.strictEqual(T.sourceLabel(T.byId['mill-10']), '');
  assert.strictEqual(T.sourceLabel(T.byId['mill-3']), 'типовой · проверить');
  assert.strictEqual(T.sourceLabel(T.byId['threadmill-m6']), 'склад · не закреплён');
  assert.strictEqual(T.sourceShort(T.byId['mill-10']), 'по акту');
  assert.strictEqual(T.sourceShort(T.byId['drill-4.2']), 'типовой');
  assert.strictEqual(T.sourceShort(T.byId['threadmill-m6']), 'склад');
  const tm = T.byId['threadmill-m6'];
  assert.strictEqual(tm.d, 4.8);
  assert.strictEqual(tm.pitch, 1.0);
  assert(tm.code.includes('D3MT060480D13-1.00ISO'), tm.code);
  assert.strictEqual(T.byId['threadmill-m12'].d, 11.6);
  /* фасочные фрезы допустимы для фасок, но не для кармана/паза/ступени */
  assert(T.kindsFor('chamfer_hole').includes('chamfer') && T.kindsFor('chamfer_outer').includes('chamfer'));
  assert(!T.kindsFor('pocket').includes('chamfer') && !T.kindsFor('step').includes('chamfer') && !T.kindsFor('slot').includes('chamfer'));
  /* резьбофрезы пока не участвуют в операциях */
  assert(!T.kindsFor('thread').includes('threadmill'));
  assert.strictEqual(T.listFor('thread').length, 10);
  assert(!T.USER_KINDS.includes('threadmill') && T.USER_KINDS.includes('chamfer'));
  /* свой инструмент типа «фасочная фреза» нормализуется и работает в фаске */
  const s = M.defaultState(); s.ops = [];
  s.tools = M.normalizeTools([{ id:'u1', kind:'chamfer', name:'Фасочная Ø10 своя', d:10, flutes:2, stickout:55, holderD:42, holderLen:50 }]);
  assert.strictEqual(s.tools[0].kind, 'chamfer');
  assert.strictEqual(s.tools[0].flutes, 2);
  const op = M.normalizeOp({ type:'chamfer_hole', x:50, y:30, edgeD:20, depth:1, toolId:'u1' }, s.tools);
  assert.strictEqual(op.toolId, 'u1');
  const tf = M.toolFor(op, s.tools);
  assert.strictEqual(tf.kind, 'chamfer');
  assert.strictEqual(tf.library, true);
  const chOp = M.normalizeOp({ type:'chamfer_hole', x:50, y:30, edgeD:20, depth:1, toolId:'chamfer-10-90' });
  assert.strictEqual(chOp.toolId, 'chamfer-10-90');
  assert.strictEqual(M.normalizeOp({ type:'chamfer_hole', x:50, y:30, edgeD:20, depth:1, toolId:'threadmill-m6' }).toolId, 'custom');
  assert.strictEqual(M.normalizeOp({ type:'pocket', x:50, y:30, w:30, h:20, r:5, depth:3, toolId:'chamfer-10-90' }).toolId, 'custom');
  const catT = M.toolFor(M.normalizeOp({ type:'hole', x:20, y:20, d:4.2, through:true, toolId:'drill-4.2' }));
  assert.strictEqual(catT.src, 'typical');
  assert.strictEqual(T.sourceLabel(catT), 'типовой · проверить');
});

t('аудит: резьба в готовом отверстии, фаска по ступени, карман на вращении, >24 инструментов', () => {
  const mk = (holes, ops) => {
    const raw = M.emptyState(); raw.stock = M.newStock('box'); raw.stock.holes = holes || [];
    raw.origin = { xy:'bl', z:'top' }; raw.wcs = 'G54'; raw.ops = ops || [];
    return M.normalize(raw);
  };
  /* резьба M6 по готовому отверстию Ø5 (отверстие под метчик) разрешена */
  let s = mk([{ x:30, y:30, d:5, through:true, depth:0, steps:[] }],
    [{ type:'thread', x:30, y:30, d:6, through:true, depth:5, toolId:'tap-m6' }]);
  assert.deepStrictEqual(M.validate(s).opIssues, [[]], JSON.stringify(M.validate(s).opIssues));
  /* слишком мелкое отверстие под резьбу — ошибка глубины */
  s = mk([{ x:30, y:30, d:5, through:false, depth:4, steps:[] }],
    [{ type:'thread', x:30, y:30, d:6, through:false, depth:6, toolId:'tap-m6' }]);
  assert(M.validate(s).opIssues[0].some(m => m.includes('глубина готового отверстия Г1 недостаточна для резьбы глубиной 6 мм')), JSON.stringify(M.validate(s).opIssues[0]));
  /* резьба в большом готовом отверстии (Ø20) по-прежнему ловится как «уже есть» */
  s = mk([{ x:50, y:30, d:20, through:true, depth:0, steps:[] }],
    [{ type:'thread', x:50, y:30, d:6, through:true, depth:5, toolId:'tap-m6' }]);
  assert(M.validate(s).opIssues[0].some(m => m.includes('уже есть в готовом отверстии Г1')), JSON.stringify(M.validate(s).opIssues[0]));

  /* фаска по ступенчатому отверстию: глубина ограничена верхней ступенью */
  s = mk([{ x:30, y:30, d:10, through:true, depth:0, steps:[{ d:30, depth:1 }] }],
    [{ type:'chamfer_hole', x:30, y:30, edgeD:30, depth:3, holeRef:{ kind:'stock', index:0 }, toolId:'mill-10' }]);
  assert(M.validate(s).opIssues[0].some(m => m.includes('недостаточно для фаски 3 мм') && m.includes('верхний Ø30')), JSON.stringify(M.validate(s).opIssues[0]));
  const info = M.holeSourceInfo(s, { kind:'stock', index:0 });
  assert.strictEqual(info.avail, 12);
  assert.strictEqual(info.topAvail, 1);
  s = mk([{ x:30, y:30, d:10, through:true, depth:0, steps:[{ d:30, depth:3 }] }],
    [{ type:'chamfer_hole', x:30, y:30, edgeD:30, depth:3, holeRef:{ kind:'stock', index:0 }, toolId:'mill-10' }]);
  assert.deepStrictEqual(M.validate(s).opIssues, [[]]);
  /* фаска по глухому отверстию глубже его глубины */
  s = mk([{ x:30, y:30, d:20, through:false, depth:0.5, steps:[] }],
    [{ type:'chamfer_hole', x:30, y:30, edgeD:20, depth:3, holeRef:{ kind:'stock', index:0 }, toolId:'mill-10' }]);
  assert(M.validate(s).opIssues[0].some(m => m.includes('недостаточно для фаски 3 мм')));

  /* карман на теле вращения запрещён */
  const rev = M.emptyState();
  rev.stock = M.stockFromSketch('revolve', [{ x:0, y:0 }, { x:40, y:0 }, { x:40, y:20 }, { x:0, y:20 }], { axis:'x' });
  rev.origin = { xy:'sketch', z:'axis' }; rev.wcs = 'G54';
  rev.ops = [M.normalizeOp({ type:'pocket', x:20, y:0, w:20, h:10, r:3, depth:2, toolId:'mill-6' })];
  assert(M.validate(rev).opIssues[0].some(m => m.includes('Карман недоступен для тела вращения')));

  /* больше 24 разных инструментов — предупреждение модели */
  const raw = M.emptyState(); raw.stock = M.newStock('box'); raw.stock.holes = [];
  raw.origin = { xy:'bl', z:'top' }; raw.wcs = 'G54'; raw.tools = []; raw.ops = [];
  for(let i = 0; i < 25; i++){
    raw.tools.push({ id:'u' + (i + 1), kind:'drill', name:'D' + (i + 1), d:5, flutes:2, stickout:50, holderD:40, holderLen:50 });
    raw.ops.push({ type:'hole', x:5 + (i % 20) * 4, y:15 + Math.floor(i / 20) * 20, d:5, through:true, depth:5, toolId:'u' + (i + 1) });
  }
  const many = M.normalize(raw);
  assert(M.validate(many).warnings.some(m => m.includes('25 разных инструментов') && m.includes('24 позиции')), JSON.stringify(M.validate(many).warnings.slice(0, 3)));
});

t('справочник типов инструмента, магазин 24 ячейки и центровочное сверло', () => {
  const T = window.ZagTools;
  assert.strictEqual(T.TOOL_GROUPS.length, 4);
  assert.strictEqual(T.TOOL_TYPES.length, 10);
  assert.strictEqual(new Set(T.TOOL_TYPES.map(x => x.id)).size, 10, 'id подтипов уникальны');
  ['mill-end-solid','mill-end-index','mill-face-index','mill-chamfer-90','drill-solid','drill-index','drill-center','tap-machine','tap-spiral','threadmill-solid']
    .forEach(id => assert(T.getToolType(id), 'нет подтипа ' + id));
  T.TOOL_TYPES.forEach(tt => {
    assert(T.TOOL_GROUPS.some(g => g.id === tt.group), tt.id + ': группа');
    assert(T.KIND_META[tt.kind], tt.id + ': kind');
    assert(tt.defaults && tt.defaults.d > 0, tt.id + ': defaults.d');
    assert((tt.fields || []).includes('d'), tt.id + ': fields.d');
  });
  assert.strictEqual(T.getToolType('drill-center').flags.center, true);
  assert.strictEqual(T.toolTypeLabel({ kind:'endmill', subtype:'mill-end-index' }), 'Фреза · Концевая корпусная');
  assert.strictEqual(T.toolAscii('endmill'), 'ENDMILL');
  /* подтип своего инструмента сохраняется; чужой/отсутствующий заменяется на подтип по kind */
  const tools = M.normalizeTools([
    { id:'u1', kind:'endmill', name:'Фреза', d:10, subtype:'mill-end-index' },
    { id:'u2', kind:'drill', name:'Сверло', d:5, subtype:'mill-end-solid' },
    { id:'u3', kind:'tap', name:'Метчик', d:6, pitch:1 }
  ]);
  assert.strictEqual(tools[0].subtype, 'mill-end-index');
  assert.strictEqual(tools[1].subtype, 'drill-solid');
  assert.strictEqual(tools[2].subtype, 'tap-machine');

  /* состояние: номер/название программы и магазин */
  const raw = M.emptyState();
  raw.stock = M.newStock('box'); raw.origin = { xy:'bl', z:'top' }; raw.wcs = 'G54';
  raw.tools = tools; raw.programNo = 42; raw.programName = '  Плита 12  ';
  raw.magazine = Array(26).fill(null);
  raw.magazine[0] = 'lib:u1'; raw.magazine[1] = 'lib:u2'; raw.magazine[2] = 'lib:u1'; /* дубль */
  raw.magazine[3] = 'cat:mill-10'; raw.magazine[4] = 'bad'; raw.magazine[5] = 'lib:u999';
  raw.magazine[6] = 'custom:endmill:12'; raw.magazine[23] = 'lib:u3';
  const n = M.normalize(raw);
  assert.strictEqual(n.programNo, 42);
  assert.strictEqual(n.programName, 'Плита 12');
  assert.strictEqual(n.magazine.length, 24);
  assert.strictEqual(n.magazine[0], 'lib:u1');
  assert.strictEqual(n.magazine[2], null, 'дубль инструмента в магазине убран');
  assert.strictEqual(n.magazine[3], 'cat:mill-10');
  assert.strictEqual(n.magazine[4], null);
  assert.strictEqual(n.magazine[5], null);
  assert.strictEqual(n.magazine[6], 'custom:endmill:12');
  assert.strictEqual(n.magazine[23], 'lib:u3');
  const n2 = M.normalize({ stock:{ x:10, y:10, z:5 }, origin:{ xy:'bl' }, wcs:'G54', programNo: 99999, programName: '   ', magazine: [] });
  assert.strictEqual(n2.programNo, 9999);
  assert.strictEqual(n2.programName, 'ZAGOTOVKA 3D');
  assert.strictEqual(n2.magazine.length, 24);
  assert(n2.magazine.every(x => x === null));

  /* magazinePlan: ячейка → инструмент и T-номер; T и ячейка независимы */
  const s = M.defaultState();
  s.magazine = Array(24).fill(null); s.magazine[0] = 'cat:mill-8';
  const p = M.toolPlan(s);
  const mp = M.magazinePlan(s, p);
  assert.strictEqual(mp.length, 24);
  assert.strictEqual(mp[0].slot, 1);
  assert.strictEqual(mp[0].key, 'cat:mill-8');
  assert.strictEqual(mp[0].tno, 2, 'mill-8 в defaultState — T2');
  assert.strictEqual(mp[0].info.name, 'Концевая фреза Ø8');
  assert.strictEqual(mp[0].info.subtype, 'mill-end-solid');
  assert.strictEqual(mp[1].info, null);
  /* предупреждение о неразмещённых — только если магазин уже заполняется */
  assert(!M.validate(M.defaultState()).warnings.some(w => w.includes('не назначен в ячейку магазина')));
  const vPart = M.validate(s);
  assert(vPart.warnings.some(w => w.includes('Инструмент T1') && w.includes('не назначен в ячейку магазина')), JSON.stringify(vPart.warnings));

  /* центровочное сверло: сквозное отверстие запрещено */
  const raw2 = M.emptyState(); raw2.stock = M.newStock('box'); raw2.stock.holes = [];
  raw2.origin = { xy:'bl', z:'top' }; raw2.wcs = 'G54';
  raw2.tools = M.normalizeTools([{ id:'u1', kind:'drill', subtype:'drill-center', name:'Центровочное', d:5 }]);
  raw2.ops = [{ type:'hole', x:30, y:30, d:5, through:true, depth:5, toolId:'u1' }];
  const v2 = M.validate(M.normalize(raw2));
  assert(v2.opIssues[0].some(m => m.includes('Центровочное сверло не для сквозных отверстий')), JSON.stringify(v2.opIssues[0]));
});

t('fixture: подкладки — зоны в плане (x, y, w, d), высота и мусор не влияют', () => {
  /* по умолчанию подкладок нет, но флаг «на подкладках» и зазор есть */
  const e = M.emptyState();
  assert.deepStrictEqual(e.fixture.parallels, []);
  assert.strictEqual(e.fixture.onParallels, true);
  /* нормализация и сохранение только нужных полей */
  const raw = { stock: { x: 100, y: 60, z: 12 }, origin: { xy: 'bl', z: 'top' }, wcs: 'G54',
    fixture: { onParallels: true, parallelH: 8, parallels: [
      { x: 10, y: '5', w: 40, d: 12, h: 99, zTop: 3 },
      { x: 50, y: 50, w: -5, d: 0.01 }
    ], clamps: [] } };
  const n = M.normalize(raw);
  assert.strictEqual(n.fixture.parallels.length, 2);
  assert.deepStrictEqual(n.fixture.parallels[0], { x: 10, y: 5, w: 40, d: 12 });
  assert(n.fixture.parallels[1].w > 0.05 && n.fixture.parallels[1].d > 0.05, 'некорректные размеры ограничиваются снизу');
  /* старый JSON без parallels загружается */
  const old = M.normalize({ stock: { x: 100, y: 60, z: 12 }, fixture: { onParallels: true, parallelH: 10, clamps: [] } });
  assert.deepStrictEqual(old.fixture.parallels, []);
});

t('снятие торцеванием: верх для проверок и источников отверстий зависит от порядка операций', () => {
  const s = M.emptyState();
  s.stock = M.newStock('box');
  s.origin = { xy: 'bl', z: 'top' }; s.wcs = 'G54';
  s.stock.holes = [{ x: 30, y: 30, d: 8, depth: 10, through: false, steps: [{ d: 16, depth: 2 }, { d: 12, depth: 5 }] }];
  s.ops = [M.normalizeOp({ type: 'face', depth: 2, toolId: 'face-63-eap' })];
  const raw = M.normalize(s);
  const g = M.geom(raw);
  /* до торцевания верхний Ø16 доступен на 2 мм */
  const before = M.holeSourceInfo(raw, { kind: 'stock', index: 0 }, g, 0);
  assert.strictEqual(before.topD, 16);
  assert.strictEqual(before.topAvail, 2);
  /* верхняя ступень срезана: остаётся Ø12 на 3 мм */
  const after = M.holeSourceInfo(raw, { kind: 'stock', index: 0 }, g, 1);
  assert.strictEqual(after.topD, 12);
  assert.strictEqual(after.topAvail, 3);
  assert.strictEqual(after.avail, 8);
  /* торцевание глубже верха отверстия: отверстие исчезает, а операция сверления уже не помещается */
  raw.ops = [
    M.normalizeOp({ type: 'face', depth: 11, toolId: 'face-63-eap' }),
    M.normalizeOp({ type: 'hole', x: 70, y: 30, d: 8.5, depth: 5, through: false, toolId: 'drill-8.5' })
  ];
  const gone = M.holeSourceInfo(raw, { kind: 'stock', index: 0 }, g, 1);
  assert.strictEqual(gone.found, false);
  assert.strictEqual(gone.topAvail, 0);
  const v = M.validate(raw);
  assert(v.opIssues[1].some(m => m.includes('больше высоты заготовки 1') && m.includes('снятого слоя')), JSON.stringify(v.opIssues[1]));
});

t('реальные параметры формы инструмента: R скругления/пластины, угол фаски, угол и радиус вершины', () => {
  const T = window.ZagTools;
  /* значения по умолчанию по виду и подтипу */
  assert.strictEqual(T.defaultsForKind('chamfer', 'mill-chamfer-90').angle, 90);
  assert.strictEqual(T.defaultsForKind('endmill', 'mill-end-solid').rc, 0.5);
  assert.strictEqual(T.defaultsForKind('endmill', 'mill-end-index').rc, 0.8);
  assert.strictEqual(T.defaultsForKind('facemill', 'mill-face-index').rc, 0.8);
  const dc = T.getToolType('drill-center');
  assert.strictEqual(T.defaultsForKind('drill', 'drill-center').tipAngle, 60);
  assert.strictEqual(T.defaultsForKind('drill', 'drill-center').tipR, 0.2);
  assert.strictEqual(T.defaultsForKind('drill', 'drill-solid').tipAngle, 118);
  assert.strictEqual(T.defaultsForKind('drill', 'drill-solid').tipR, 0);
  assert.strictEqual(T.defaultsForKind('drill', 'drill-index').tipAngle, 140);
  assert.strictEqual(T.defaultsForKind('drill', 'drill-index').tipR, 0.4);
  assert(dc.fields.includes('tipAngle') && dc.fields.includes('tipR'));
  assert.strictEqual(T.fieldLabel(dc, 'tipR'), 'Радиус на кончике, мм');
  assert(T.getToolType('mill-chamfer-90').fields.includes('angle'));
  assert.strictEqual(T.fieldLabel(T.getToolType('mill-end-index'), 'rc'), 'R пластины при вершине, мм');
  /* каталог: фасочные 90°, свёрла 118°/140°, пластины корпусных фрез */
  assert.strictEqual(T.byId['chamfer-10-90'].angle, 90);
  assert.strictEqual(T.byId['drill-8.5'].tipAngle, 118);
  assert.strictEqual(T.byId['drill-8.5'].tipR, 0);
  assert.strictEqual(T.byId['drill-13'].tipAngle, 140);
  assert.strictEqual(T.byId['drill-13'].tipR, 0.4);
  assert.strictEqual(T.byId['eap300r-16'].rc, 0.8);
  assert.strictEqual(T.byId['eap300r-16'].subtype, 'mill-end-index');

  /* нормализация своих инструментов: значения сохраняются и ограничиваются */
  const tools = M.normalizeTools([
    { id:'u1', kind:'drill', subtype:'drill-center', d:5, tipAngle:90, tipR:0.35 },
    { id:'u2', kind:'chamfer', subtype:'mill-chamfer-90', d:12, angle:60 },
    { id:'u3', kind:'drill', subtype:'drill-solid', d:6, tipAngle:400, tipR:9 },
    { id:'u4', kind:'chamfer', subtype:'mill-chamfer-90', d:10, angle:5 }
  ]);
  assert.strictEqual(tools[0].tipAngle, 90);
  assert.strictEqual(tools[0].tipR, 0.35);
  assert.strictEqual(tools[1].angle, 60);
  assert.strictEqual(tools[2].tipAngle, 180, 'угол при вершине ограничен 180°');
  assert.strictEqual(tools[2].tipR, 3, 'радиус при вершине ограничен Ø/2');
  assert.strictEqual(tools[3].angle, 20, 'угол фаски ограничен 20°');
  assert.strictEqual(tools[0].rc, undefined);
  assert.strictEqual(tools[0].angle, undefined);
  /* инструмент из операции и каталога несёт реальные параметры формы */
  const op = { type:'hole', toolId:'u1' };
  const own = M.toolFor(op, tools);
  assert.strictEqual(own.tipAngle, 90);
  assert.strictEqual(own.tipR, 0.35);
  assert.strictEqual(M.toolFor({ type:'face', toolId:'face-63-eap' }, []).rc, 0.8);
  assert.strictEqual(M.toolFor({ type:'slot', toolId:'mill-8' }, []).rc, 0.5, 'у концевой монолитной R по умолчанию 0.5');
  assert.strictEqual(M.toolFor({ type:'hole', toolId:'custom', toolD:8.5 }, []).tipAngle, 118);
  assert.strictEqual(M.toolFor({ type:'hole', toolId:'custom', toolD:8.5 }, []).tipR, 0);
  const ownChamfer = M.toolFor({ type:'chamfer_outer', toolId:'u2' }, tools);
  assert.strictEqual(ownChamfer.kind, 'chamfer');
  assert.strictEqual(ownChamfer.angle, 60);
  /* описание и вид (SVG) отражают параметры */
  assert(T.describeTool(tools[0]).includes('∠90°') && T.describeTool(tools[0]).includes('R при вершине 0.35'), T.describeTool(tools[0]));
  assert(T.describeTool(tools[1]).includes('∠60°'), T.describeTool(tools[1]));
  assert(T.describeTool(M.toolFor({ type:'face', toolId:'face-63-eap' }, [])).includes('R0.8'));
  assert.strictEqual(T.toolSvg(null), '');
  const icon = T.toolSvg(tools[0], { size: 40 });
  assert(icon.startsWith('<svg') && icon.includes('viewBox="50 16 116 186"'), icon.slice(0, 120));
  const detail = T.toolSvg(tools[1], { size: 120, labels: true });
  assert(detail.includes('viewBox="0 0 250 210"') && detail.includes('∠60°') && detail.includes('Ø12'), 'подробный вид с подписями');
  const radiusView = T.toolSvg(tools[0], { size: 140, labels: true });
  assert(radiusView.includes('R0.35') && radiusView.includes('∠90°'), radiusView.slice(0, 400));
});

t('материал инструмента, длина режущей части и режим глубины отверстия', () => {
  const T = window.ZagTools;
  assert.strictEqual(T.fieldLabel({ kind: 'endmill' }, 'cutLen'), 'Длина режущей части, мм');
  assert(T.TOOL_MATERIALS.carbide && T.TOOL_MATERIALS.hss, 'материалы инструмента');
  assert(T.TOOL_MATERIALS.carbide.millVc > T.TOOL_MATERIALS.hss.millVc, 'твёрдый сплав быстрее HSS');
  assert.strictEqual(T.defaultToolMat('mill-face-index', 'facemill'), 'carbide');
  assert.strictEqual(T.defaultToolMat('drill-solid', 'drill'), 'hss');
  assert.strictEqual(T.defaultToolMat('drill-index', 'drill'), 'carbide');
  const u = M.normalizeTools([
    { id: 'u1', kind: 'drill', subtype: 'drill-solid', name: 'Сверло', d: 8.5, cutLen: 70, toolMat: 'carbide' },
    { id: 'u2', kind: 'endmill', subtype: 'mill-end-solid', name: 'Фреза', d: 10, toolMat: 'xxx' },
    { id: 'u3', kind: 'tap', subtype: 'tap-machine', name: 'Метчик', d: 6, pitch: 1 }
  ]);
  assert.strictEqual(u[0].cutLen, 70);
  assert.strictEqual(u[0].toolMat, 'carbide');
  assert.strictEqual(u[0].stickout, 50, 'вылет по умолчанию не сломан');
  assert.strictEqual(u[1].cutLen, 25);
  assert.strictEqual(u[1].toolMat, 'carbide');
  assert.strictEqual(u[2].toolMat, 'hss', 'метчик по умолчанию — HSS');
  assert.strictEqual(u[2].cutLen, 25);
  const f = M.toolFor({ type: 'hole', toolId: 'u1' }, u);
  assert.strictEqual(f.toolMat, 'carbide');
  assert.strictEqual(f.cutLen, 70);
  assert.strictEqual(M.toolFor({ type: 'face', toolId: 'face-63-eap' }, []).toolMat, 'carbide');
  assert.strictEqual(M.toolFor({ type: 'hole', toolId: 'drill-13' }, []).toolMat, 'carbide');
  assert.strictEqual(M.toolFor({ type: 'hole', toolId: 'drill-8.5' }, []).toolMat, 'hss');
  const h = M.normalizeOp({ type: 'hole', x: 10, y: 10, d: 5, depth: 8, through: false, depthMode: 'tip' });
  assert.strictEqual(h.depthMode, 'tip');
  assert.strictEqual(M.normalizeOp({ type: 'hole', x: 10, y: 10, d: 5, depth: 8, through: false }).depthMode, 'cyl');
  assert.strictEqual(M.normalizeOp({ type: 'hole', x: 10, y: 10, d: 5, depth: 8, through: true, depthMode: 'tip' }).depthMode, 'tip');
  assert.strictEqual(M.normalizeOp({ type: 'thread', x: 10, y: 10, d: 6, depth: 8, through: false }).depthMode, undefined, 'у резьбы нет режима глубины сверла');
});

t('зажим: старые состояния без типа → прижимы, тиски нормализуются', () => {
  const withFixture = fixture => ({ stock: M.newStock('box'), origin: { xy: 'bl', z: 'top' }, fixture });
  const old = M.normalize(withFixture({ onParallels: false, parallelH: 20 }));
  assert.strictEqual(old.fixture.type, 'clamps');
  assert.strictEqual(old.fixture.onParallels, false);
  assert.strictEqual(old.fixture.vise.orientation, 'x');
  assert.strictEqual(old.fixture.vise.jawL, 155);
  const v = M.normalize(withFixture({ type: 'vise', vise: { orientation: 'y', gap: -5, jawW: 0, jawL: 200, jawH: 60, platformH: 15 } }));
  assert.strictEqual(v.fixture.type, 'vise');
  assert.strictEqual(v.fixture.vise.orientation, 'y');
  assert.strictEqual(v.fixture.vise.gap, 0);
  assert.strictEqual(v.fixture.vise.jawW, 1);
  assert.strictEqual(v.fixture.vise.jawL, 200);
  assert.strictEqual(v.fixture.vise.jawH, 60);
  assert.strictEqual(v.fixture.vise.platformH, 15);
  assert.strictEqual(v.fixture.vise.tableX, 400);
  assert.strictEqual(v.fixture.vise.tableY, 700);
  assert.strictEqual(M.normalize(withFixture({ type: 'chuck' })).fixture.type, 'chuck');
});

t('элемент заготовки по контуру: нормализация, контур, проверка и сводка', () => {
  const s = M.defaultState();
  s.stock.elements = [{ kind: 'cut', shape: 'prism', depth: 3, points: [{ x: 15, y: 40 }, { x: 35, y: 40 }, { x: 35, y: 52 }, { x: 15, y: 52 }] }];
  const n = M.normalize(JSON.parse(JSON.stringify(s)));
  const el = n.stock.elements[0];
  assert.strictEqual(el.shape, 'prism');
  assert.strictEqual(el.points.length, 4);
  assert.strictEqual(M.elementFootprint(el, 24).length, 4);
  assert(M.elementInsideDist(el, 25, 46) > 0);
  assert(M.elementInsideDist(el, 50, 46) < 0);
  assert.deepStrictEqual(M.elementBounds(el), { x0: 15, x1: 35, y0: 40, y1: 52 });
  assert(M.validate(n).elementIssues[0].length === 0);
  assert(M.summary(n).includes('4 точек (контур)'));
});

t('origin.zShift: заготовка сдвигается по Z вверх и вниз', () => {
  const s = M.defaultState();
  s.origin.zShift = 15;
  let g = M.geom(s);
  assert.strictEqual(g.z0, 3);
  assert.strictEqual(g.z1, 15);
  s.origin.zShift = -10;
  g = M.geom(s);
  assert.strictEqual(g.z0, -22);
  assert.strictEqual(g.z1, -10);
  const n = M.normalize(Object.assign({}, s, { origin: { xy: 'bl', z: 'top', zShift: 25 } }));
  assert.strictEqual(n.origin.zShift, 25);
  assert.strictEqual(M.normalize(M.defaultState()).origin.zShift, undefined);
});

t('выключенный элемент дерева не участвует в проверках, геометрии и сводке', () => {
  const s = M.defaultState();
  s.stock.elements = [{ kind: 'cut', shape: 'prism', disabled: true, depth: 3, points: [{ x: 200, y: 200 }, { x: 220, y: 200 }, { x: 220, y: 210 }, { x: 200, y: 210 }] }];
  const n = M.normalize(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(n.stock.elements[0].disabled, true);
  assert.strictEqual(M.validate(n).elementIssues[0].length, 0, 'выключенный элемент не проверяется');
  const g = M.geom(n);
  assert.strictEqual(g.elements.length, 1);
  assert.strictEqual(g.cuts.length, 0);
  assert(!M.summary(n).includes('Вырез'));
});

t('боковые элементы заготовки: нормализация, выключение и сводка', () => {
  const raw = M.defaultState();
  raw.stock.sideFeatures = [
    { kind: 'cut', side: 'front', depth: 4, points: [{ x: 10, y: -10 }, { x: 30, y: -10 }, { x: 30, y: 0 }, { x: 10, y: 0 }] },
    { kind: 'boss', side: 'left', depth: 5, points: [{ x: 20, y: -8 }, { x: 40, y: -8 }, { x: 40, y: 0 }, { x: 20, y: 0 }] },
    { kind: 'cut', side: 'back', depth: 2, disabled: true, through: true, points: [{ x: 1, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 4 }] },
    { kind: 'cut', side: 'right', points: [{ x: 1, y: 2 }, { x: 3, y: 2 }] },
    { kind: 'nope', points: [] }
  ];
  const n = M.normalize(JSON.parse(JSON.stringify(raw)));
  assert.strictEqual(n.stock.sideFeatures.length, 3, JSON.stringify(n.stock.sideFeatures));
  const a = n.stock.sideFeatures[0], b = n.stock.sideFeatures[1], c = n.stock.sideFeatures[2];
  assert.strictEqual(a.axis, 'y'); assert.strictEqual(a.through, false); assert.strictEqual(a.depth, 4);
  assert.strictEqual(b.kind, 'boss'); assert.strictEqual(b.axis, 'x');
  assert.strictEqual(c.disabled, true); assert.strictEqual(c.through, true);
  const txt = M.summary(n);
  assert(txt.includes('Боковые элементы заготовки'), txt);
  assert(txt.includes('БУ1. Вырез спереди: 4 точек, глуб. 4'));
  assert(txt.includes('БВ1. Выступ слева: 4 точек, высота 5'));
  assert(!txt.includes('БУ2'), 'выключенный боковой элемент не в сводке');
  const no = M.normalize({ stock: { x: 10, y: 10, z: 5 }, origin: { xy: 'bl' }, sideFeatures: [] });
  assert.strictEqual(no.stock.sideFeatures, undefined);
});

t('фаска и скругление рёбер бруска: нормализация, геометрия, контур и сводка', () => {
  const s = M.defaultState();
  s.stock.c = 5; s.stock.r = 6;
  const n = M.normalize(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(n.stock.c, 5);
  assert.strictEqual(n.stock.r, 0, 'фаска вытесняет скругление');
  const g = M.geom(n);
  assert.strictEqual(g.c, 5);
  assert.strictEqual(g.rEff, 0);
  const per = M.stockPerimeterPoints(g);
  assert.strictEqual(per.length, 8, 'контур бруска с фаской — 8 точек');
  assert.strictEqual(M.stockInsideDist(g, 1, 1) < 0, true, 'угол срезан фаской');
  assert.strictEqual(M.stockInsideDist(g, 50, 30) > 0, true);
  assert(M.summary(n).includes(', C5'), M.summary(n));
  s.stock.c = 0; s.stock.r = 6;
  const n2 = M.normalize(JSON.parse(JSON.stringify(s)));
  const g2 = M.geom(n2);
  assert.strictEqual(g2.c, 0); assert.strictEqual(g2.rEff, 6);
  assert(M.stockPerimeterPoints(g2).length > 8);
  const big = M.defaultState(); big.stock.c = 80; big.stock.r = 0; big.stock.holes = [];
  const nb = M.normalize(JSON.parse(JSON.stringify(big)));
  assert.strictEqual(M.geom(nb).c, 30, 'фаска ограничена половиной меньшей стороны');
  const w = M.validate(nb).warnings;
  assert(w.some(x => x.includes('Фаска заготовки')), JSON.stringify(w));
});

console.log(ok + ' tests passed');
