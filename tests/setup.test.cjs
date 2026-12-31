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
const M = window.ZagModel, F = window.ZagFixture, S = window.ZagSetupView;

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

console.log(ok + ' tests passed');
