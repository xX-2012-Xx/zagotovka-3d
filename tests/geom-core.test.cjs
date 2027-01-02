/* Точное геометрическое ядро: аналитические поверхности/кривые, B-rep заготовок,
   профили кромок и пересечения. Проверяются точные формулы, без тесселяции. */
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
load('geom-core.js');
const M = window.ZagModel;
const G = window.ZagGeomCore;

let ok = 0;
function t(name, fn){
  try{ fn(); ok++; console.log('PASS', name); }
  catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
}
function stateWith(stock){
  const s = M.emptyState();
  s.origin = { xy: 'bl', z: 'top' };
  s.wcs = 'G54';
  s.stock = Object.assign(M.newStock('box'), stock);
  s.stock.holes = [];
  s.stock.elements = [];
  return s;
}
function stockFor(stock){ return G.stockSolid(M.geom(stateWith(stock))); }

t('geom-core: векторы, плоскости и пересечения аналитически', () => {
  const p = G.plane(G.v(5, 0, 0), G.v(1, 0, 0));
  assert(Math.abs(p.normal.x - 1) < 1e-15);
  const hit = G.linePlane(G.line3(G.v(0, 0, 0), G.v(1, 0, 0)), p);
  assert(hit && Math.abs(hit.point.x - 5) < 1e-12 && Math.abs(hit.point.y) < 1e-12 && Math.abs(hit.point.z) < 1e-12);
  const pp = G.planePlane(G.plane(G.v(5, 0, 0), G.v(1, 0, 0)), G.plane(G.v(0, 7, 0), G.v(0, 1, 0)));
  assert(pp && Math.abs(pp.a.x - 5) < 1e-12 && Math.abs(pp.a.y - 7) < 1e-12 && Math.abs(Math.abs(pp.dir.z) - 1) < 1e-12, JSON.stringify(pp && pp.dir));
});

t('geom-core: профили фаски и скругления — точные формулы', () => {
  const dm = G.chamferDims(5, 45);
  assert(Math.abs(dm.width - 5) < 1e-12 && Math.abs(dm.depth - 5) < 1e-12);
  assert(Math.abs(G.chamferInset(5, 3, -1.5, 0) - 2.5) < 1e-15);
  assert.strictEqual(G.chamferInset(5, 3, -3, 0), 0);
  assert.strictEqual(G.chamferInset(5, 3, 0, 0), 5);
  const R = 5, top = 0, z = top - R + R * Math.SQRT1_2;
  const ins = G.filletInset(R, z, top);
  assert(Math.abs(ins - R * (1 - Math.SQRT1_2)) < 1e-12, String(ins));
  assert(Math.abs(Math.hypot(ins - R, z - (top - R)) - R) < 1e-12, 'точка на окружности радиуса R');
  assert.strictEqual(G.filletInset(R, top - R, top), 0);
  assert.strictEqual(G.filletInset(R, top, top), R);
});

t('geom-core: точный B-rep бруска 100×60×30 (r=0, c=0)', () => {
  const sol = stockFor({ shape: 'box', x: 100, y: 60, z: 30, r: 0, c: 0 });
  assert.strictEqual(sol.faces.length, 6);
  assert.strictEqual(sol.edges.length, 12);
  assert(sol.edges.every(e => e.type === 'line'));
  assert.strictEqual(sol.volume, 100 * 60 * 30);
  assert.deepStrictEqual(sol.bbox, { x0: 0, x1: 100, y0: 0, y1: 60, z0: -30, z1: 0 });
  assert(sol.faces.every(f => f.surface.type === 'plane'));
});

t('geom-core: брусок с боковой фаской C5 — точный восьмигранник', () => {
  const sol = stockFor({ shape: 'box', x: 100, y: 60, z: 30, r: 0, c: 5 });
  assert.strictEqual(sol.faces.length, 10);
  assert.strictEqual(sol.edges.length, 24);
  assert(sol.edges.every(e => e.type === 'line'));
  assert.strictEqual(sol.areaXY, 100 * 60 - 2 * 25);
  assert.strictEqual(sol.volume, sol.areaXY * 30);
  const corner = sol.edges.some(e => (Math.abs(e.a.x - 5) < 1e-12 && Math.abs(e.a.y) < 1e-12 && Math.abs(e.b.x - 95) < 1e-12 && Math.abs(e.b.y) < 1e-12));
  assert(corner, 'точное ребро (5;0)-(95;0)');
  const diag = sol.edges.some(e => Math.abs(e.a.x - 95) < 1e-12 && Math.abs(e.a.y) < 1e-12 && Math.abs(e.b.x - 100) < 1e-12 && Math.abs(e.b.y - 5) < 1e-12);
  assert(diag, 'точное диагональное ребро (95;0)-(100;5)');
});

t('geom-core: брусок со скруглёнными углами R6 — точные дуги и цилиндры', () => {
  const sol = stockFor({ shape: 'box', x: 100, y: 60, z: 30, r: 6, c: 0 });
  assert.strictEqual(sol.faces.length, 10);
  assert.strictEqual(sol.edges.length, 24);
  const arcs = sol.edges.filter(e => e.type === 'arc');
  const lines = sol.edges.filter(e => e.type === 'line');
  assert.strictEqual(arcs.length, 8, '4 дуги сверху + 4 снизу: ' + arcs.length);
  assert.strictEqual(lines.length, 16);
  arcs.forEach(a => {
    assert(Math.abs(a.radius - 6) < 1e-12);
    assert(a.sweep > 0 && Math.abs(a.sweep - Math.PI / 2) < 1e-12);
    const p0 = a.pointAt(0), p1 = a.pointAt(1);
    assert(Math.abs(G.dist(p0, a.center) - 6) < 1e-12);
    assert(Math.abs(G.dist(p1, a.center) - 6) < 1e-12);
    assert(Math.abs(G.dist(p0, p1) - 6 * Math.SQRT2) < 1e-12);
  });
  const area = 100 * 60 - (4 - Math.PI) * 36;
  assert(Math.abs(sol.areaXY - area) < 1e-9, String(sol.areaXY));
  assert(Math.abs(sol.volume - area * 30) < 1e-8, String(sol.volume));
  const cyls = sol.faces.filter(f => f.surface.type === 'cylinder');
  assert.strictEqual(cyls.length, 4);
  assert(cyls.every(f => Math.abs(f.surface.radius - 6) < 1e-12));
});

t('geom-core: цилиндр, шестигранник и призма (вкл. невыпуклую) — точные объёмы и рёбра', () => {
  const cyl = stockFor({ shape: 'cyl', dia: 80, z: 30 });
  assert.strictEqual(cyl.faces.length, 3);
  assert.strictEqual(cyl.edges.length, 2);
  assert(cyl.edges.every(e => e.type === 'arc' && e.closed && Math.abs(e.radius - 40) < 1e-12));
  assert(Math.abs(cyl.volume - Math.PI * 40 * 40 * 30) < 1e-9, String(cyl.volume));

  const hex = stockFor({ shape: 'hex', s: 50, z: 40 });
  assert.strictEqual(hex.faces.length, 8);
  assert.strictEqual(hex.edges.length, 18);
  const hexArea = Math.sqrt(3) / 2 * 50 * 50;
  assert(Math.abs(hex.areaXY - hexArea) < 1e-12);
  assert(Math.abs(hex.volume - hexArea * 40) < 1e-10);

  const prism = stockFor({ shape: 'prism', points: [
    { x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 30 }, { x: 40, y: 30 }, { x: 40, y: 70 }, { x: 0, y: 70 }
  ], z: 20 });
  assert.strictEqual(prism.faces.length, 8);
  assert.strictEqual(prism.edges.length, 18);
  assert.strictEqual(prism.areaXY, 80 * 30 + 40 * 40);
  assert.strictEqual(prism.volume, prism.areaXY * 20);
});

t('geom-core: кадры стандартных плоскостей XY/XZ/YZ и перевод координат', () => {
  for(const k of ['xy', 'xz', 'yz']){
    const f = G.planeFrame(k);
    const len = v => Math.hypot(v.x, v.y, v.z);
    assert(Math.abs(len(f.u) - 1) < 1e-12 && Math.abs(len(f.v) - 1) < 1e-12 && Math.abs(len(f.normal) - 1) < 1e-12);
    assert(Math.abs(G.dot(f.u, f.v)) < 1e-12 && Math.abs(G.dot(f.u, f.normal)) < 1e-12 && Math.abs(G.dot(f.v, f.normal)) < 1e-12);
    const cr = G.cross(f.u, f.v);
    assert(Math.abs(cr.x - f.normal.x) < 1e-12 && Math.abs(cr.y - f.normal.y) < 1e-12 && Math.abs(cr.z - f.normal.z) < 1e-12);
    const w = G.frameToWorld(f, 12.5, -7.25);
    const back = G.worldToFrame(f, w);
    assert(Math.abs(back.a - 12.5) < 1e-12 && Math.abs(back.b + 7.25) < 1e-12 && Math.abs(back.n) < 1e-12);
  }
  const fxy = G.planeFrame('xy'), fxz = G.planeFrame('xz'), fyz = G.planeFrame('yz');
  assert(Math.abs(fxy.normal.z - 1) < 1e-12);
  assert(Math.abs(fxz.normal.y + 1) < 1e-12);
  assert(Math.abs(fyz.normal.x - 1) < 1e-12);
  assert.deepStrictEqual(G.frameToWorld(fxz, 3, 4), { x: 3, y: 0, z: 4 });
  assert.deepStrictEqual(G.frameToWorld(fyz, 3, 4), { x: 0, y: 3, z: 4 });
});

console.log(ok + ' geom-core tests passed');
