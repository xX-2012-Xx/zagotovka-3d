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
load('setup-view.js');
load('face-path.js');
load('cam.js');
load('setups.js');
const M = window.ZagModel, F = window.ZagFixture, S = window.ZagSetupView, Z = window.ZagSetups, C = window.ZagCam;

let ok = 0;
function t(name, fn){ try{ fn(); ok++; console.log('PASS', name); }catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; } }

t('activeRot: только тиски с ненулевым поворотом', () => {
  const s = M.defaultState();
  assert.strictEqual(S.activeRot(s), null);
  s.fixture.type = 'clamps';
  s.fixture.vise.rot = { x: 90, y: 0, z: 0 };
  assert.strictEqual(S.activeRot(s), null, 'при прижимах поворот не применяется');
  s.fixture.type = 'vise';
  s.fixture.vise.rot = { x: 0, y: 0, z: 0 };
  assert.strictEqual(S.activeRot(s), null);
  s.fixture.vise.rot = { x: 450, y: 0, z: 90 };
  assert.deepStrictEqual(S.activeRot(s), { x: 90, y: 0, z: 90 });
  assert.strictEqual(S.hasXY({ x: 0, y: 0, z: 90 }), false);
  assert.strictEqual(S.hasXY({ x: 90, y: 0, z: 0 }), true);
  assert.strictEqual(S.hasXY({ x: 0, y: 270, z: 0 }), true);
});

t('rotPoint / invRotPoint: обратное вращение для всех сочетаний X/Y/Z', () => {
  const g = M.geom(M.defaultState());
  const p = { x: 17, y: 43, z: -5 };
  for(const x of [0, 90, 180, 270]) for(const y of [0, 90, 180, 270]) for(const z of [0, 90, 180, 270]){
    const rot = { x, y, z };
    const q = S.rotPoint(g, rot, p);
    const b = S.invRotPoint(g, rot, q);
    assert(Math.abs(b.x - p.x) < 1e-9 && Math.abs(b.y - p.y) < 1e-9 && Math.abs(b.z - p.z) < 1e-9,
      `${x}/${y}/${z}: ${JSON.stringify(b)}`);
  }
});

t('rot2 / invRot2: поворот плана вокруг Z', () => {
  const g = M.geom(M.defaultState());
  const rot = { x: 0, y: 0, z: 90 };
  const q = S.rot2(g, rot, 10, 20);
  assert(Math.abs(q.x - 60) < 1e-9 && Math.abs(q.y + 10) < 1e-9, JSON.stringify(q));
  const b = S.invRot2(g, rot, q.x, q.y);
  assert(Math.abs(b.x - 10) < 1e-9 && Math.abs(b.y - 20) < 1e-9, JSON.stringify(b));
});

t('поворот X 90°: габариты и выпуклая оболочка проекции', () => {
  const g = M.geom(M.defaultState());
  const rot = { x: 90, y: 0, z: 0 };
  const ob = F.orientedBounds(g, rot);
  assert.strictEqual(ob.x1 - ob.x0, 100);
  assert.strictEqual(ob.y1 - ob.y0, 12);
  assert.strictEqual(ob.z1 - ob.z0, 60);
  const pts = [];
  const per = M.stockPerimeterPoints(g);
  per.forEach(p => {
    [g.z0, g.z1].forEach(z => {
      const q = S.rotPoint(g, rot, { x: p.x, y: p.y, z });
      pts.push({ x: q.x, y: q.y });
    });
  });
  const h = S.hull(pts);
  assert.strictEqual(h.length, 4, 'в плане повёрнутый брусок — прямоугольник');
  const xs = h.map(p => p.x), ys = h.map(p => p.y);
  assert(Math.abs((Math.max(...xs) - Math.min(...xs)) - 100) < 1e-9);
  assert(Math.abs((Math.max(...ys) - Math.min(...ys)) - 12) < 1e-9);
});

t('установ: добавление переносит обработку в реальные поверхности и переключает установы', () => {
  const s = M.defaultState();
  const res = Z.add(s);
  assert.strictEqual(res.index, 1);
  assert.strictEqual(Z.count(s), 2);
  assert.strictEqual(s.activeSetup, 1);
  assert.strictEqual(s.ops.length, 0, 'в новом установе обработка пустая');
  assert.strictEqual(s.setups.length, 2);
  assert.strictEqual(s.setups[0].ops.length, 5, 'обработка первого устава остаётся в его истории');
  assert.strictEqual(s.stock.holes.length, 5, '4 отверстия + исходное готовое отверстие');
  assert.strictEqual(s.stock.elements.length, 1, 'карман стал вырезом');
  assert.strictEqual(s.stock.elements[0].kind, 'cut');
  assert.strictEqual(s.stock.elements[0].shape, 'box');
  assert.strictEqual(s.stock.elements[0].w, 30);
  assert.strictEqual(s.stock.elements[0].depth, 4);
  assert.deepStrictEqual(s.origin, s.setups[0].origin);
  assert.strictEqual(s.wcs, s.setups[0].wcs);
  /* нормализация сохраняет установы и идемпотентна */
  const n = Z.normalize(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(n.setups.length, 2);
  assert.strictEqual(n.activeSetup, 1);
  assert.strictEqual(n.stock.holes.length, 5);
  assert.deepStrictEqual(Z.normalize(JSON.parse(JSON.stringify(n))), n);
  /* переключение на установ 1 возвращает его операции и заготовку */
  assert.strictEqual(Z.switchTo(n, 0), true);
  assert.strictEqual(n.activeSetup, 0);
  assert.strictEqual(n.ops.length, 5);
  assert.strictEqual(n.stock.holes.length, 1);
  assert.strictEqual(Z.switchTo(n, 1), true);
  assert.strictEqual(n.ops.length, 0);
  assert.strictEqual(n.stock.holes.length, 5);
});

t('привязка координат: shiftGeometry двигает операции, отверстия, элементы и боковые вырезы', () => {
  const s = M.defaultState();
  s.stock.elements = [{ kind: 'cut', shape: 'prism', x: 20, y: 20, depth: 2, points: [{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 30 }] }];
  s.stock.sideFeatures = [
    { kind: 'cut', side: 'front', points: [{ x: 10, y: -10 }, { x: 30, y: -10 }, { x: 30, y: 0 }], depth: 3 },
    { kind: 'cut', side: 'left', points: [{ x: 10, y: -10 }, { x: 30, y: -10 }, { x: 30, y: 0 }], depth: 3 }
  ];
  const op0 = s.ops[0];
  Z.shiftGeometry(s, -50, -30, 12);
  assert.strictEqual(op0.x, -32); assert.strictEqual(op0.y, -12);
  assert.strictEqual(s.stock.holes[0].x, 0); assert.strictEqual(s.stock.holes[0].y, 0);
  assert.strictEqual(s.stock.elements[0].x, -30); assert.strictEqual(s.stock.elements[0].y, -10);
  assert.deepStrictEqual(s.stock.elements[0].points[0], { x: -40, y: -20 });
  assert.deepStrictEqual(s.stock.sideFeatures[0].points[0], { x: -40, y: 2 });
  assert.deepStrictEqual(s.stock.sideFeatures[1].points[0], { x: -20, y: 2 });
});

t('общая УП по установам: секции, M00 и перезануление WCS', () => {
  const s = M.defaultState();
  Z.add(s);
  s.wcs = 'G55';
  s.ops = [M.normalizeOp({ type: 'hole', x: 30, y: 30, d: 8.5, depth: 3, through: false, toolId: 'drill-8.5' })];
  const r = Z.generateProgram(s, 'fanuc-0i-mf');
  assert(r && r.ok, JSON.stringify(r && r.errors));
  assert(r.code.startsWith('%') && r.code.trimEnd().endsWith('%'));
  assert(r.code.includes('(SETUP 1 WCS G54)'));
  assert(r.code.includes('(REZERO G55 FOR SETUP 2)'));
  assert(r.code.includes('M00'));
  assert(r.code.includes('(SETUP 2 WCS G55)'));
  assert(r.code.includes('G55 G0 X0.000 Y0.000'));
  assert(r.code.includes('T1 M6') && r.code.includes('T2 M6'));

  assert.strictEqual(Z.generateProgram(M.defaultState(), 'fanuc-0i-mf'), null, 'для одного устава общая УП не нужна');
});

t('патрон: нормализация размеров/положения и геометрия 3-кулачкового', () => {
  const raw = M.defaultState();
  raw.fixture.type = 'chuck';
  raw.fixture.chuck = { dia: 200, height: 80, jawH: 40, jawW: 25, posX: 120, posY: 150 };
  const n = M.normalize(raw);
  assert.strictEqual(n.fixture.type, 'chuck');
  assert.deepStrictEqual(n.fixture.chuck, { dia: 200, height: 80, jawH: 40, jawW: 25, posX: 120, posY: 150 });
  const g = M.geom(n);
  const chk = F.chuckGeometry(n.fixture.chuck, g);
  assert.strictEqual(chk.R, 100);
  assert.strictEqual(chk.jaws.length, 3);
  assert.strictEqual(chk.z1, g.z0, 'верх корпуса под заготовкой');
  assert(chk.jawTop <= g.z1, 'кулачки не выше верха заготовки');
  assert.strictEqual(chk.posX, 120); assert.strictEqual(chk.posY, 150);
  const fi = F.fixtureInfo(n, g, 20, 1);
  assert.strictEqual(fi.type, 'chuck');
  assert.strictEqual(fi.breakthrough, 0, 'сквозной проход в патрон запрещён');
  assert(fi.safeZ >= g.z1 + 20);
});

console.log(ok + ' tests passed');
