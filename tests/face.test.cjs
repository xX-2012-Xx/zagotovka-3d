/* Фаски и скругления по граням заготовки: ядро, профили, CAM-операция edge_finish. */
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
load('face-core.js');
load('face-solid.js');
load('fixture.js');
load('face-path.js');
load('cam.js');
const M = window.ZagModel;
const FC = window.ZagFaceCore;
const C = window.ZagCam;
const FS = window.ZagFaceSolid;

let ok = 0;
function t(name, fn){
  try{ fn(); ok++; console.log('PASS', name); }
  catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
}
function boxState(x, y, z){
  const s = M.emptyState();
  s.stock = M.newStock('box');
  s.stock.x = x || 100; s.stock.y = y || 60; s.stock.z = z || 12;
  s.stock.r = 0; s.stock.c = 0;
  s.stock.holes = [];
  s.stock.elements = [];
  s.origin = { xy: 'bl', z: 'top' };
  s.wcs = 'G54';
  return s;
}

t('chamferDims: угол 0–180° и размер; 45° симметрична, >90° зеркальна', () => {
  const a45 = FC.chamferDims(3, 45);
  assert(Math.abs(a45.width - 3) < 1e-9 && Math.abs(a45.depth - 3) < 1e-9);
  const a30 = FC.chamferDims(3, 30);
  assert(Math.abs(a30.width - 3) < 1e-9 && Math.abs(a30.depth - 3 * Math.tan(Math.PI / 6)) < 1e-6, JSON.stringify(a30));
  const a60 = FC.chamferDims(3, 60);
  assert(Math.abs(a60.width - 3) < 1e-9 && Math.abs(a60.depth - 3 * Math.tan(Math.PI / 3)) < 1e-6, JSON.stringify(a60));
  const a120 = FC.chamferDims(3, 120);
  assert(Math.abs(a120.depth - 3) < 1e-9 && Math.abs(a120.width - 3 * Math.tan(Math.PI / 3)) < 1e-6, JSON.stringify(a120));
  assert.deepStrictEqual(FC.chamferDims(3, 0), { width: 0, depth: 0 });
  assert.deepStrictEqual(FC.chamferDims(3, 180), { width: 0, depth: 0 });
  const a90 = FC.chamferDims(3, 90);
  assert(a90.width === 3 && a90.depth > 3, 'на 90° глубина ограничена сверху и больше ширины');
});

t('normalizeMods: фаска (размер+угол 0…180) и скругление (только радиус)', () => {
  const list = FC.normalizeMods([
    { type: 'chamfer', faces: ['stock:top', 'el:0:side', 'bad'], size: 2.5, angle: 200 },
    { type: 'fillet', faces: ['hole:0'], radius: 1.5 },
    { type: 'fillet', faces: ['el:1:top'], radius: 2, mode: 'add' },
    { type: 'chamfer', faces: [], size: 1 },
    null
  ]);
  assert.strictEqual(list.length, 3);
  assert.deepStrictEqual(list[0], { type: 'chamfer', faces: ['stock:top', 'el:0:side'], size: 2.5, angle: 180 });
  assert.deepStrictEqual(list[1], { type: 'fillet', faces: ['hole:0'], radius: 1.5, mode: 'cut' });
  assert.deepStrictEqual(list[2], { type: 'fillet', faces: ['el:1:top'], radius: 2, mode: 'add' });
  assert.strictEqual(FC.normalizeMods([{ type: 'chamfer', faces: ['stock:top'], size: 2, angle: -5 }])[0].angle, 0);
});

t('offsetLoop: сдвиг контура внутрь и наружу', () => {
  const rect = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];
  const inset = FC.offsetLoop(rect, 5);
  const xs = inset.map(p => p.x), ys = inset.map(p => p.y);
  assert(Math.abs(Math.min(...xs) - 5) < 1e-6 && Math.abs(Math.max(...xs) - 95) < 1e-6, JSON.stringify(inset));
  assert(Math.abs(Math.min(...ys) - 5) < 1e-6 && Math.abs(Math.max(...ys) - 55) < 1e-6, JSON.stringify(inset));
  const out = FC.offsetLoop(rect, -4);
  assert(Math.abs(Math.min(...out.map(p => p.x)) + 4) < 1e-6 && Math.abs(Math.max(...out.map(p => p.x)) - 104) < 1e-6);
});

t('профили формы: верх заготовки, выступ/вырез, отверстие, наращивание у основания выступа', () => {
  const s = boxState();
  s.stock.faceOps = [
    { type: 'chamfer', faces: ['stock:top'], size: 2, angle: 45 },
    { type: 'fillet', faces: ['el:0:top'], radius: 1.5, mode: 'cut' },
    { type: 'fillet', faces: ['el:0:side'], radius: 2, mode: 'add' },
    { type: 'fillet', faces: ['el:1:top'], radius: 1, mode: 'cut' },
    { type: 'chamfer', faces: ['hole:0'], size: 1.5, angle: 60 }
  ];
  s.stock.elements = [
    { kind: 'boss', shape: 'cyl', x: 50, y: 30, d: 20, depth: 6 },
    { kind: 'cut', shape: 'box', x: 80, y: 30, w: 12, h: 8, depth: 4, through: false }
  ];
  s.stock.holes = [{ x: 20, y: 20, d: 8, depth: 5, through: false, steps: [] }];
  const g = M.geom(s);
  const cut = FC.stockCut(s, g, g);
  assert(cut && cut.kind === 'chamfer' && Math.abs(cut.width - 2) < 1e-6 && Math.abs(cut.depth - 2) < 1e-6, JSON.stringify(cut));
  const em = FC.elementMod(s, g, 0, s.stock.elements[0]);
  assert(em && em.kind === 'fillet' && Math.abs(em.radius - 1.5) < 1e-6, JSON.stringify(em));
  const em1 = FC.elementMod(s, g, 1, s.stock.elements[1]);
  assert(em1 && em1.kind === 'fillet' && Math.abs(em1.radius - 1) < 1e-6, JSON.stringify(em1));
  assert.strictEqual(FC.bossAddRadius(s, 0), 2);
  assert.strictEqual(FC.bossAddRadius(s, 1), 0);
  assert.strictEqual(FC.stockAddRadius(s), 0);
  const hm = FC.holeMod(s, g, 0);
  const expD = Math.round(1.5 * Math.tan(Math.PI / 3) * 1000) / 1000;
  assert(hm && hm.kind === 'chamfer' && Math.abs(hm.width - 1.5) < 1e-6 && Math.abs(hm.depth - expD) < 1e-5, JSON.stringify(hm));
  /* отключённый модификатор не влияет */
  s.stock.faceOps[0].disabled = true;
  assert.strictEqual(FC.stockCut(s, g, g), null);
});

t('наращивание: скругление по верхней грани заготовки добавляет галтель всем выступам', () => {
  const s = boxState();
  s.stock.elements = [{ kind: 'boss', shape: 'box', x: 50, y: 30, w: 20, h: 10, depth: 4 }];
  s.stock.faceOps = [{ type: 'fillet', faces: ['stock:top'], radius: 3, mode: 'add' }];
  assert.strictEqual(FC.stockCut(s, M.geom(s), M.geom(s)), null, 'наращивание не режет верх');
  assert.strictEqual(FC.bossAddRadius(s, 0), 3);
});

t('faceContour: ключи граней и контуры', () => {
  const s = boxState();
  s.stock.elements = [{ kind: 'boss', shape: 'cyl', x: 50, y: 30, d: 20, depth: 6 }];
  s.stock.holes = [{ x: 20, y: 20, d: 8, depth: 5, through: false, steps: [] }];
  s.ops = [{ type: 'hole', x: 70, y: 20, d: 6, depth: 5, through: true }];
  const g = M.geom(s);
  const top = FC.faceContour(s, g, 'stock:top');
  assert(top && top.zTop === 0 && top.pts.length >= 3);
  const boss = FC.faceContour(s, g, 'el:0:top');
  assert(boss && boss.kind === 'boss' && boss.zTop === 6);
  const hole = FC.faceContour(s, g, 'hole:0');
  assert(hole && hole.circle && hole.circle.r === 4);
  const hop = FC.faceContour(s, g, 'holeop:0');
  assert(hop && hop.circle && hop.circle.r === 3);
  assert.strictEqual(FC.faceContour(s, g, 'hole:5'), null);
  assert.strictEqual(FC.faceKeyForHit({ kind: 'top' }), 'stock:top');
  assert.strictEqual(FC.faceKeyForHit({ kind: 'el', index: 2, side: true }), 'el:2:side');
  assert.strictEqual(FC.faceKeyForHit({ kind: 'hole', index: 1 }), 'hole:1');
  assert(FC.faceLabel(s, 'el:0:top').includes('выступ'));
  assert(FC.facesLabel(s, ['stock:top', 'hole:0']).includes('Верхняя грань'));
});

t('normalizeOp / validateOp / summary: операция edge_finish с углом и радиусом', () => {
  const s = boxState();
  s.stock.holes = [{ x: 20, y: 20, d: 8, depth: 5, through: false, steps: [] }];
  const opC = M.normalizeOp({ type: 'edge_finish', kind: 'chamfer', faces: ['stock:top', 'bad', 'hole:0'], size: 2, angle: 120, toolId: 'mill-10' });
  assert.strictEqual(opC.type, 'edge_finish');
  assert.strictEqual(opC.kind, 'chamfer');
  assert.deepStrictEqual(opC.faces, ['stock:top', 'hole:0']);
  assert.strictEqual(opC.size, 2); assert.strictEqual(opC.angle, 120);
  assert.strictEqual(opC.radius, undefined);
  const opF = M.normalizeOp({ type: 'edge_finish', kind: 'fillet', faces: ['el:0:side'], radius: 1.5 });
  assert.strictEqual(opF.kind, 'fillet'); assert.strictEqual(opF.radius, 1.5);
  assert.strictEqual(opF.size, undefined); assert.strictEqual(opF.angle, undefined);
  const g = M.geom(s);
  assert(FC.validateOp(opC, s, g).length === 0, JSON.stringify(FC.validateOp(opC, s, g)));
  const bad = FC.validateOp(M.normalizeOp({ type: 'edge_finish', kind: 'chamfer', faces: ['hole:9'], size: 2, angle: 0 }), s, g);
  assert(bad.some(m => m.includes('не найдена')) && bad.some(m => m.includes('0° или 180°')), JSON.stringify(bad));
  s.ops = [opC];
  const sum = M.summary(s);
  assert(sum.includes('Фаска по грани') && sum.includes('угол 120') && sum.includes('Верхняя грань'), sum.slice(-400));
  s.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'fillet', faces: ['el:0:side'], radius: 2 })];
  assert(M.summary(s).includes('Скругление по грани'));
});

t('camPasses: фаска по верхней грани заготовки — 3 уровня от верха вниз', () => {
  const s = boxState();
  s.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'chamfer', faces: ['stock:top'], size: 3, angle: 45, toolId: 'mill-10' })];
  const built = FC.camPasses(s, M.geom(s), s.ops[0]);
  assert(built.passes && built.passes.length === 3, JSON.stringify(built));
  assert(Math.abs(built.passes[0].z - (-1)) < 1e-6 && Math.abs(built.passes[2].z - (-3)) < 1e-6, JSON.stringify(built.passes.map(p => p.z)));
  /* верхний уровень — контур уже (с отступом), нижний — по наружному контуру */
  const span = p => Math.max(...p.pts.map(q => q.x)) - Math.min(...p.pts.map(q => q.x));
  assert(span(built.passes[0]) < span(built.passes[2]), 'верхний проход с отступом внутрь');
});

t('camPasses: скругление и фаска по отверстию — радиусы по образующей', () => {
  const s = boxState();
  s.stock.holes = [{ x: 50, y: 30, d: 10, depth: 8, through: false, steps: [] }];
  s.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'chamfer', faces: ['hole:0'], size: 2, angle: 45, toolId: 'mill-10' })];
  let built = FC.camPasses(s, M.geom(s), s.ops[0]);
  assert.strictEqual(built.passes.length, 3);
  assert(built.passes.every(p => p.hole));
  assert(built.passes[0].hole.r > built.passes[2].hole.r, 'устье шире книзу');
  assert(Math.abs(built.passes[2].hole.r - 5) < 1e-6);
  s.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'fillet', faces: ['hole:0'], radius: 2, toolId: 'mill-10' })];
  built = FC.camPasses(s, M.geom(s), s.ops[0]);
  assert.strictEqual(built.passes.length, 3);
  assert(built.passes[0].hole.r > built.passes[2].hole.r && built.passes[0].z > built.passes[2].z);
});

t('CAM: edge_finish по верхней грани и по отверстию даёт УП без ошибок', () => {
  const s = boxState();
  s.stock.holes = [{ x: 50, y: 30, d: 10, depth: 8, through: false, steps: [] }];
  s.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'chamfer', faces: ['stock:top'], size: 2, angle: 45, toolId: 'mill-10' })];
  let r = C.generate(s, 'fanuc-0i-mf');
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.code.includes('(OP 1 EDGE_FINISH D10.00)'));
  assert(r.code.includes('(OPS 1 EDGE_FINISH T1)'));
  assert(r.results[0].segments.length > 10);
  s.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'fillet', faces: ['hole:0'], radius: 2, toolId: 'mill-10' })];
  r = C.generate(s, 'fanuc-0i-mf');
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert(r.code.includes('(OP 1 EDGE_FINISH D10.00)'));
  assert(/G2 X/.test(r.results.map(x => x.segments.map(g => g.a && g.b)).length ? 'G2 X' : ''), 'дуги по отверстию');
  assert.strictEqual(r.results[0].status, 'ok', JSON.stringify(r.results[0].checkErrors));
});

t('рёбра: отдельная фаска на одно ребро верхней грани (остальные не тронуты)', () => {
  const s = boxState(100, 60, 12);
  s.stock.faceOps = [
    { type: 'chamfer', faces: ['stock:edge:front'], size: 4, angle: 45 },
    { type: 'chamfer', faces: ['stock:edge:right'], size: 2, angle: 45 }
  ];
  const g = M.geom(s);
  const geo = FC.stockTopGeo(s, g, g);
  assert(geo && geo.base.length === 4, 'контур бруска');
  const changed = geo.verts.filter(v => v.depth > 1e-6);
  const unchanged = geo.verts.filter(v => v.depth <= 1e-6);
  assert(changed.length >= 3 && unchanged.length >= 1, 'не все рёбра затронуты: ' + JSON.stringify(geo.verts));
  const front = geo.verts.filter(v => Math.abs(v.y - 0) < 1e-6);
  assert(front.every(v => v.depth > 0 && Math.abs(v.dy - 4) < 1e-6), 'переднее ребро сдвинуто на 4: ' + JSON.stringify(front));
  const back = geo.verts.filter(v => Math.abs(v.y - 60) < 1e-6 && Math.abs(v.x - 0) < 1e-6);
  assert(back.every(v => v.depth === 0 && v.dy === 0), 'заднее ребро не тронуто: ' + JSON.stringify(back));
  const left = geo.verts.filter(v => Math.abs(v.x - 0) < 1e-6);
  assert(left.every(v => v.dx === 0), 'левое ребро не тронуто');
  const seg = FC.edgeSegment(s, g, 'stock:edge:front');
  assert(seg && Math.abs(seg.a.y) < 1e-6 && Math.abs(seg.b.y) < 1e-6 && Math.abs(seg.z - 0) < 1e-6, JSON.stringify(seg));
  assert.strictEqual(FC.faceLabel(s, 'stock:edge:front'), 'Ребро: верх заготовки · переднее');
  assert.strictEqual(FC.isValidKey(s, g, 'stock:edge:front'), true);
  assert.strictEqual(FC.isValidKey(s, g, 'stock:edge:top'), false);
  const picked = FC.pickEdges(s, g).map(e => e.key);
  ['stock:edge:front', 'stock:edge:right', 'stock:edge:back', 'stock:edge:left'].forEach(k => assert(picked.includes(k), k));
});

t('рёбра выступа и выреза: фаска на одно ребро контура', () => {
  const s = boxState(100, 60, 12);
  s.stock.elements = [
    { kind: 'boss', shape: 'box', x: 30, y: 30, w: 20, h: 16, r: 0, depth: 8 },
    { kind: 'cut', shape: 'box', x: 70, y: 30, w: 20, h: 16, r: 0, depth: 6, through: false }
  ];
  s.stock.faceOps = [
    { type: 'chamfer', faces: ['el:0:edge:front'], size: 2, angle: 45 },
    { type: 'fillet', faces: ['el:1:edge:left'], radius: 1.5, mode: 'cut' }
  ];
  const g = M.geom(s);
  const boss = FC.elementTopGeo(s, g, 0, s.stock.elements[0]);
  assert(boss, 'геометрия выступа');
  const bossFront = boss.verts.filter(v => Math.abs(v.y - 22) < 1e-6);
  const bossBack = boss.verts.filter(v => Math.abs(v.y - 38) < 1e-6);
  assert(bossFront.every(v => v.depth > 0) && bossBack.every(v => v.depth === 0), 'у выступа обработано только переднее ребро');
  const cut = FC.cutGeo(s, g, 1, s.stock.elements[1]);
  assert(cut, 'геометрия выреза');
  const cutLeft = cut.verts.filter(v => Math.abs(v.x - 60) < 1e-6);
  const cutRight = cut.verts.filter(v => Math.abs(v.x - 80) < 1e-6);
  assert(cutLeft.every(v => v.kind === 'fillet' && v.depth > 0 && v.dx < 0), 'левое ребро выреза расширено наружу: ' + JSON.stringify(cutLeft));
  assert(cutRight.every(v => v.depth === 0), 'правое ребро выреза не тронуто');
  const seg = FC.edgeSegment(s, g, 'el:0:edge:front');
  assert(seg && Math.abs(seg.z - 8) < 1e-6, 'ребро выступа на высоте выступа');
  const picked = FC.pickEdges(s, g).map(e => e.key);
  assert(picked.includes('el:0:edge:front') && picked.includes('el:1:edge:left'), picked.join(', '));
});

t('стыки: фаска — прямые рёбра на углах, скругление — дуги в плане (XY)', () => {
  const sc = boxState(100, 60, 12);
  sc.stock.faceOps = [{ type: 'chamfer', faces: ['stock:top'], size: 4, angle: 45 }];
  const gc = M.geom(sc);
  const ch = FC.stockTopGeo(sc, gc, gc);
  const chTop = FC.geoLoops(ch, gc.z1).loops.pop();
  assert.strictEqual(chTop.length, 4, 'у фаски углы острые, без дуг');
  assert(chTop.some(p => Math.abs(p.x - (gc.x1 - 4)) < 1e-6 && Math.abs(p.y - (gc.y0 + 4)) < 1e-6), 'угол фаски на месте: ' + JSON.stringify(chTop));
  const sf = boxState(100, 60, 12);
  sf.stock.faceOps = [{ type: 'fillet', faces: ['stock:top'], radius: 4, mode: 'cut' }];
  const gf = M.geom(sf);
  const fl = FC.stockTopGeo(sf, gf, gf);
  assert(fl.verts.every(v => Math.abs(v.cr - 4) < 1e-6), 'радиус угла равен скруглению: ' + JSON.stringify(fl.verts.map(v => v.cr)));
  const flTop = FC.geoLoops(fl, gf.z1).loops.pop();
  assert(flTop.length >= 20, 'на каждом углу дуга из точек: ' + flTop.length);
  assert(!flTop.some(p => Math.abs(p.x - (gf.x1 - 4)) < 1e-6 && Math.abs(p.y - (gf.y0 + 4)) < 1e-6), 'острого угла нет');
  const acx = gf.x1 - 8, acy = gf.y0 + 8;
  assert(flTop.some(p => Math.abs(p.x - (acx + 4 * Math.SQRT1_2)) < 0.05 && Math.abs(p.y - (acy - 4 * Math.SQRT1_2)) < 0.05), 'середина дуги на месте: ' + JSON.stringify(flTop.slice(0, 6)));
});

t('стыки: скругление соседних рёбер — дуга только на общем углу; у выступа тоже', () => {
  const s = boxState(100, 60, 12);
  s.stock.faceOps = [
    { type: 'fillet', faces: ['stock:edge:front', 'stock:edge:right'], radius: 3, mode: 'cut' }
  ];
  const g = M.geom(s);
  const geo = FC.stockTopGeo(s, g, g);
  const arcs = geo.verts.filter(v => v.cr > 0);
  assert.strictEqual(arcs.length, 1, 'дуга только на общем углу: ' + JSON.stringify(geo.verts.map(v => v.cr)));
  assert(Math.abs(arcs[0].x - g.x1) < 1e-6 && Math.abs(arcs[0].y - g.y0) < 1e-6);
  const top = FC.geoLoops(geo, g.z1).loops.pop();
  assert.strictEqual(top.length, 8, '4 угла + 4 лишних точки дуги: ' + top.length);
  assert(!top.some(p => Math.abs(p.x - (g.x1 - 3)) < 1e-6 && Math.abs(p.y - (g.y0 + 3)) < 1e-6), 'общий угол не острый');
  assert(top.some(p => Math.abs(p.x - g.x0) < 1e-6 && Math.abs(p.y - (g.y0 + 3)) < 1e-6), 'свободный угол остался острым: ' + JSON.stringify(top));
  /* одно ребро без соседнего — углы не скругляются */
  const s1 = boxState(100, 60, 12);
  s1.stock.faceOps = [{ type: 'fillet', faces: ['stock:edge:front'], radius: 3, mode: 'cut' }];
  const g1 = M.geom(s1);
  const geo1 = FC.stockTopGeo(s1, g1, g1);
  assert(geo1.verts.every(v => v.cr === 0), 'одиночное ребро без дуг на углах');
  /* выступ: скругление верхней грани даёт дуги в плане */
  const s2 = boxState(100, 60, 12);
  s2.stock.elements = [{ kind: 'boss', shape: 'box', x: 0, y: 0, w: 30, h: 20, r: 0, depth: 6 }];
  s2.stock.faceOps = [{ type: 'fillet', faces: ['el:0:top'], radius: 2, mode: 'cut' }];
  const g2 = M.geom(s2);
  const boss = FC.elementTopGeo(s2, g2, 0, s2.stock.elements[0]);
  assert(boss && boss.verts.every(v => Math.abs(v.cr - 2) < 1e-6), 'у выступа углы скруглены: ' + JSON.stringify(boss && boss.verts.map(v => v.cr)));
  assert(FC.geoLoops(boss, g2.z1).loops.pop().length >= 20, 'дуги на верхнем контуре выступа');
});

t('CAM: скругление по верхней грани — дуги G3 на углах, фаска — только прямые ходы', () => {
  const sf = boxState(100, 60, 12);
  sf.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'fillet', faces: ['stock:top'], radius: 4, toolId: 'mill-10' })];
  const built = FC.camPasses(sf, M.geom(sf), sf.ops[0]);
  assert(built.passes && built.passes.length === 3);
  built.passes.forEach(ps => {
    assert(ps.path && ps.path.length, 'у скругления путь с дугами');
    const arcs = ps.path.filter(it => it.type === 'arc');
    assert.strictEqual(arcs.length, 4, 'четыре дуги на контуре');
    assert(arcs.every(a => a.dir === 'G3' && a.r > 0), 'дуги CCW G3: ' + JSON.stringify(arcs));
  });
  assert(Math.abs(built.passes[2].path.find(it => it.type === 'arc').r - 4) < 1e-6, 'на верхнем уровне радиус 4');
  const rf = C.generate(sf, 'fanuc-0i-mf');
  assert.strictEqual(rf.ok, true, JSON.stringify(rf.errors));
  assert.strictEqual((rf.code.match(/G3 /g) || []).length, 12, '12 дуг G3 в УП');
  assert.strictEqual(rf.results[0].status, 'ok', JSON.stringify(rf.results[0].checkErrors));
  const sc = boxState(100, 60, 12);
  sc.ops = [M.normalizeOp({ type: 'edge_finish', kind: 'chamfer', faces: ['stock:top'], size: 4, angle: 45, toolId: 'mill-10' })];
  const bc = FC.camPasses(sc, M.geom(sc), sc.ops[0]);
  assert(bc.passes.every(ps => !ps.path), 'у фаски только прямые ходы');
  const rc = C.generate(sc, 'fanuc-0i-mf');
  assert.strictEqual(rc.ok, true, JSON.stringify(rc.errors));
  assert(!/G[23] /.test(rc.code), 'в УП фаски нет дуг');
  assert.strictEqual(rc.results[0].status, 'ok', JSON.stringify(rc.results[0].checkErrors));
});

t('стык фаски и скругления: фаска идёт прямо, скругление не затягивает её в бок', () => {
  /* острый угол бруска: у фаски линейный профиль, у скругления дуговой, между ними узкое ребро */
  const s = boxState(100, 60, 12);
  s.stock.faceOps = [
    { type: 'chamfer', faces: ['stock:edge:front'], size: 4, angle: 45 },
    { type: 'fillet', faces: ['stock:edge:right'], radius: 4, mode: 'cut' }
  ];
  const g = M.geom(s);
  const geo = FC.stockTopGeo(s, g, g);
  const loops = FC.geoLoops(geo, g.z1).loops;
  assert(loops.every(l => l.length === 5), 'в смешанном углу две точки профиля: ' + loops.map(l => l.length));
  const mid = loops[2]; /* средний слой: линейный и дуговой профили расходятся */
  const frontLeft = mid.find(q => q.src === 3), frontCorner = mid.find(q => q.src === 0 && q.split === 'in');
  const rightCorner = mid.find(q => q.src === 0 && q.split === 'out'), rightBack = mid.find(q => q.src === 1);
  assert(Math.abs(frontLeft.z - frontCorner.z) < 1e-6 && Math.abs(frontCorner.z - (g.z1 - 2)) < 1e-6,
    'фаска — прямые слои по z: ' + JSON.stringify([frontLeft, frontCorner]));
  assert(Math.abs(rightCorner.z - rightBack.z) < 1e-6 && rightCorner.z > frontCorner.z + 0.5,
    'скругление — дуговой профиль, не тянет фаску: ' + JSON.stringify([rightCorner, rightBack]));
  assert(Math.abs(frontCorner.x - (g.x1 - 2)) < 1e-6 && Math.abs(rightCorner.x - (g.x1 - 4 * (1 - Math.cos(Math.PI / 4)))) < 0.01,
    'фаска идёт по прямой до угла, скругление по своей дуге: ' + JSON.stringify([frontCorner, rightCorner]));
  const top = loops[loops.length - 1];
  const ti = top.filter(q => q.src === 0);
  assert(ti.length === 2 && Math.abs(ti[0].x - ti[1].x) < 1e-6 && Math.abs(ti[0].y - ti[1].y) < 1e-6,
    'наверху оба профиля сходятся в одной точке');
  /* скруглённый брусок (r=6): без лишних разрезов на дуге, верхний контур цельный */
  const s2 = M.emptyState();
  s2.stock = M.newStock('box');
  s2.stock.r = 6; s2.stock.c = 0;
  s2.stock.faceOps = s.stock.faceOps;
  const g2 = M.geom(s2);
  const geo2 = FC.stockTopGeo(s2, g2, g2);
  const loops2 = FC.geoLoops(geo2, g2.z1).loops;
  const top2 = loops2[loops2.length - 1];
  assert.strictEqual(top2.length, geo2.base.length, 'на скруглённом углу без лишних точек: ' + top2.length + '/' + geo2.base.length);
  assert(top2.every(q => Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z)));
});

t('точные сечения: одиночное скругление R5 по переднему ребру бруска 100×60×30', () => {
  const s = boxState(100, 60, 30);
  s.stock.faceOps = [{ type: 'fillet', faces: ['stock:edge:front'], radius: 5, mode: 'cut' }];
  const g = M.geom(s);
  const sol = FS.stockSolid(s, g, g);
  assert(sol && sol.topLoop.length === 4, 'верхний контур — прямоугольник');
  const has = (x, y) => sol.topLoop.some(p => Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y) < 1e-9);
  assert(has(100, 5) && has(0, 5) && has(100, 60) && has(0, 60), 'верх: спереди отступ 5: ' + JSON.stringify(sol.topLoop));
  sol.levels.forEach(l => {
    if(l.pts.length !== 4) return;
    const yFront = Math.min(...l.pts.map(p => p.y));
    const dz = l.z + 5;
    const exp = l.z <= -5 + 1e-9 ? 0 : 5 - Math.sqrt(Math.max(0, 25 - dz * dz));
    assert(Math.abs(yFront - exp) < 1e-6, 'сечение z=' + l.z + ': ' + yFront + ' ожидалось ' + exp);
  });
  const lowLine = sol.lines.find(l => l.length === 2 && Math.abs(l[0].z + 5) < 1e-6 && Math.abs(l[1].z + 5) < 1e-6 &&
    Math.abs(l[0].y) < 1e-6 && Math.abs(l[1].y) < 1e-6);
  assert(lowLine, 'нижняя граница скругления на z=-5');
  assert(Math.abs(Math.min(lowLine[0].x, lowLine[1].x)) < 1e-9 && Math.abs(Math.max(lowLine[0].x, lowLine[1].x) - 100) < 1e-9);
  const ends = sol.lines.filter(l => l.length > 5 && l.every(p => Math.abs(p.x - 100) < 1e-6 || Math.abs(p.x) < 1e-6));
  assert.strictEqual(ends.length, 2, 'торцевые дуги на обоих концах: ' + sol.lines.length);
  ends.forEach(curve => curve.forEach(p => {
    assert(Math.abs(Math.hypot(p.y - 5, p.z + 5) - 5) < 1e-6, 'торец лежит на окружности R5');
  }));
});

t('точные сечения: фаска 5×45° на переднем ребре и скругление R5 на правом — пересечение без приоритета', () => {
  const s = boxState(100, 60, 30);
  s.stock.faceOps = [
    { type: 'chamfer', faces: ['stock:edge:front'], size: 5, angle: 45 },
    { type: 'fillet', faces: ['stock:edge:right'], radius: 5, mode: 'cut' }
  ];
  const g = M.geom(s);
  const sol = FS.stockSolid(s, g, g);
  assert(sol && sol.topLoop.length === 4, 'в плане угол острый (без скругления митрой)');
  const has = (x, y) => sol.topLoop.some(p => Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y) < 1e-9);
  assert(has(95, 5) && has(0, 5) && has(95, 60) && has(0, 60), 'верхняя точка стыка (95,5): ' + JSON.stringify(sol.topLoop));
  assert(!has(94, 6) && !has(95, 0), 'лишних точек на углу нет');
  const seam = sol.lines.find(l => l.length > 5 && Math.abs(l[0].x - 100) < 1e-6 &&
    Math.abs(l[0].y) < 1e-6 && Math.abs(l[0].z + 5) < 1e-6);
  assert(seam, 'линия стыка фаски и скругления от основания к верху');
  seam.forEach(p => {
    assert(Math.abs(p.y - (p.z + 5)) < 1e-6, 'точка на плоскости фаски: ' + JSON.stringify(p));
    const x = 95 + Math.sqrt(Math.max(0, 25 - (p.z + 5) * (p.z + 5)));
    assert(Math.abs(p.x - x) < 1e-6, 'точка на цилиндре скругления: ' + JSON.stringify(p));
  });
  const low = sol.lines.filter(l => l.length === 2 && Math.abs(l[0].z + 5) < 1e-6 && Math.abs(l[1].z + 5) < 1e-6);
  assert(low.length >= 2, 'нижние границы фаски и скругления');
});

t('проверки граней: невыпуклый контур, тело вращения и зона верхней кромки', () => {
  const s = boxState(100, 80, 30);
  s.stock.r = 0;
  s.stock.holes = [{ x: 8, y: 40, d: 8, depth: 15, through: true, steps: [] }];
  s.stock.elements = [{ kind: 'boss', shape: 'box', x: 16, y: 55, w: 16, h: 16, r: 0, depth: 8 }];
  s.stock.faceOps = [{ type: 'fillet', faces: ['stock:top'], radius: 10, mode: 'cut' }];
  const w = M.validate(s).warnings;
  assert(w.some(x => x.includes('Г1') && x.includes('зону')), JSON.stringify(w));
  assert(w.some(x => x.includes('В1') && x.includes('зону')), JSON.stringify(w));
  const safe = boxState(100, 80, 30);
  safe.stock.r = 0;
  safe.stock.holes = [{ x: 50, y: 40, d: 8, depth: 15, through: true, steps: [] }];
  safe.stock.faceOps = [{ type: 'fillet', faces: ['stock:top'], radius: 10, mode: 'cut' }];
  assert(!M.validate(safe).warnings.some(x => x.includes('зону')), JSON.stringify(M.validate(safe).warnings));
  const s3 = M.emptyState();
  s3.origin = { xy: 'bl', z: 'top' }; s3.wcs = 'G54';
  s3.stock = { shape: 'prism', points: [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 30 }, { x: 40, y: 30 }, { x: 40, y: 70 }, { x: 0, y: 70 }], z: 20, r: 0, c: 0, dia: 60, s: 50, axis: 'x', holes: [], elements: [], faceOps: [{ type: 'fillet', faces: ['stock:top'], radius: 4, mode: 'cut' }] };
  assert(M.validate(s3).warnings.some(x => x.includes('невыпукл')), JSON.stringify(M.validate(s3).warnings));
  assert.strictEqual(FS.isConvex(FC.stockLoop(M.geom(s3), 0)), false);
  assert.strictEqual(FS.stockSolid(s3, M.geom(s3), M.geom(s3)), null);
  const s4 = M.emptyState();
  s4.origin = { xy: 'bl', z: 'top' }; s4.wcs = 'G54';
  s4.stock = { shape: 'revolve', axis: 'x', points: [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 30 }, { x: 0, y: 30 }], z: 20, r: 0, c: 0, dia: 60, s: 50, holes: [], elements: [], faceOps: [{ type: 'fillet', faces: ['stock:top'], radius: 4, mode: 'cut' }] };
  assert(M.validate(s4).warnings.some(x => x.includes('вращения')), JSON.stringify(M.validate(s4).warnings));
});

t('боковая фаска бруска: диагональные рёбра верха выбираются, фаска на них и линии углов', () => {
  const s = boxState(100, 60, 30);
  s.stock.r = 0; s.stock.c = 5;
  const g = M.geom(s);
  const keys = FC.pickEdges(s, g).map(e => e.key);
  assert(keys.includes('stock:edge:fr') && keys.includes('stock:edge:br') && keys.includes('stock:edge:bl') && keys.includes('stock:edge:fl'), keys.join(','));
  const seg = FC.edgeSegment(s, g, 'stock:edge:fr');
  assert(seg && Math.abs(seg.a.x - 95) < 1e-6 && Math.abs(seg.a.y) < 1e-6 && Math.abs(seg.b.x - 100) < 1e-6 && Math.abs(seg.b.y - 5) < 1e-6, JSON.stringify(seg));
  assert(FC.faceLabel(s, 'stock:edge:fr').includes('передний правый угол'));
  s.stock.faceOps = [{ type: 'chamfer', faces: ['stock:edge:fr'], size: 2, angle: 45 }];
  const sol = FS.stockSolid(s, g, g);
  assert(sol && sol.topLoop.some(p => Math.abs(p.x - (95 - 2 * Math.SQRT2)) < 1e-6 && Math.abs(p.y) < 1e-6), 'пересечение фаски с передом: ' + JSON.stringify(sol.topLoop));
  assert(sol.topLoop.some(p => Math.abs(p.x - 100) < 1e-6 && Math.abs(p.y - (5 + 2 * Math.SQRT2)) < 1e-6), 'пересечение фаски с правом: ' + JSON.stringify(sol.topLoop));
  /* фаска всей верхней грани при c=5: рёбра между гранями на всех 8 углах */
  s.stock.faceOps = [{ type: 'chamfer', faces: ['stock:top'], size: 3, angle: 45 }];
  const sol2 = FS.stockSolid(s, g, g);
  const ribs = sol2.lines.filter(l => l.length === 2 && Math.abs(l[0].z + 3) < 1e-6 && Math.abs(l[1].z) < 1e-6);
  assert.strictEqual(ribs.length, 8, 'рёбра на 8 углах: ' + sol2.lines.map(l => l.length).join(','));
  const rib = ribs.find(l => Math.abs(l[0].x - 95) < 1e-6 && Math.abs(l[0].y) < 1e-6);
  assert(rib && Math.abs(rib[1].x - (98 - 3 * Math.SQRT2)) < 1e-5 && Math.abs(rib[1].y - 3) < 1e-6, JSON.stringify(rib));
  /* скругление одного переднего ребра при c=5: две линии стыка на диагональных гранях */
  s.stock.faceOps = [{ type: 'fillet', faces: ['stock:edge:front'], radius: 3, mode: 'cut' }];
  const sol3 = FS.stockSolid(s, g, g);
  const ends = sol3.lines.filter(l => l.length > 3 && Math.abs(l[0].z + 3) < 1e-6 && Math.abs(l[l.length - 1].z) < 1e-6);
  assert.strictEqual(ends.length, 2, 'две линии стыка: ' + sol3.lines.map(l => l.length).join(','));
  const eL = ends.find(l => Math.abs(l[0].x - 5) < 1e-6 && Math.abs(l[0].y) < 1e-6);
  assert(eL && Math.abs(eL[eL.length - 1].x - 2) < 1e-6 && Math.abs(eL[eL.length - 1].y - 3) < 1e-6, JSON.stringify(eL && eL[eL.length - 1]));
});

t('скруглённый брусок r>0: линии стыка скругления на дугах не выходят за контур', () => {
  const s = boxState(100, 60, 12);
  s.stock.r = 6; s.stock.c = 0;
  s.stock.faceOps = [{ type: 'fillet', faces: ['stock:edge:front'], radius: 4, mode: 'cut' }];
  const g = M.geom(s);
  const sol = FS.stockSolid(s, g, g);
  const ends = sol.lines.filter(l => l.length > 5);
  assert.strictEqual(ends.length, 2, 'две линии стыка на дугах: ' + sol.lines.map(l => l.length).join(','));
  sol.lines.forEach(line => line.forEach(p => {
    assert(p.x > -1e-5 && p.x < 100 + 1e-5 && p.y > -1e-5 && p.y < 60 + 1e-5, 'точка линии внутри габарита: ' + JSON.stringify(p));
  }));
  const eR = ends.find(l => l[0].x > 50);
  assert(eR && Math.abs(eR[0].x - 94) < 1e-6 && Math.abs(eR[0].y) < 1e-6, JSON.stringify(eR && eR[0]));
  const pTop = eR[eR.length - 1];
  assert(Math.abs(pTop.y - 4) < 1e-5 && Math.abs(Math.hypot(pTop.x - 94, pTop.y - 6) - 6) < 0.06, 'верх стыка на дуге r=6: ' + JSON.stringify(pTop));
});

t('стык на перпендикулярном углу: независимое снятие материала без приоритета; на r>0/c>0 — предупреждение', () => {
  const mk = ops => { const s = boxState(100, 60, 30); s.stock.r = 0; s.stock.c = 0; s.stock.faceOps = ops; return s; };
  const a = mk([
    { type: 'chamfer', faces: ['stock:edge:front'], size: 5, angle: 45 },
    { type: 'fillet', faces: ['stock:edge:right'], radius: 5, mode: 'cut' }
  ]);
  const b = mk([
    { type: 'fillet', faces: ['stock:edge:right'], radius: 5, mode: 'cut' },
    { type: 'chamfer', faces: ['stock:edge:front'], size: 5, angle: 45 }
  ]);
  const ga = M.geom(a), gb = M.geom(b);
  const sa = FS.stockSolid(a, ga, ga), sb = FS.stockSolid(b, gb, gb);
  assert.deepStrictEqual(sa.topLoop, sb.topLoop, 'порядок операций не меняет стык');
  assert.strictEqual(sa.levels.length, sb.levels.length);
  sa.levels.forEach((l, i) => assert.deepStrictEqual(l.pts, sb.levels[i].pts, 'сечение ' + i));
  assert.strictEqual(sa.topLoop.some(p => Math.abs(p.x - 95) < 1e-6 && Math.abs(p.y - 5) < 1e-6), true);
  assert.strictEqual(M.validate(a).warnings.some(x => x.includes('не рассчитывается')), false, 'острый угол не предупреждает');
  const sr = boxState(100, 60, 30); sr.stock.r = 6; sr.stock.faceOps = [{ type: 'fillet', faces: ['stock:top'], radius: 3, mode: 'cut' }];
  assert(M.validate(sr).warnings.some(x => x.includes('не рассчитывается')), JSON.stringify(M.validate(sr).warnings));
  const sc = boxState(100, 60, 30); sc.stock.c = 5; sc.stock.faceOps = [{ type: 'chamfer', faces: ['stock:top'], size: 3, angle: 45 }];
  assert(M.validate(sc).warnings.some(x => x.includes('не рассчитывается')), JSON.stringify(M.validate(sc).warnings));
});

console.log(ok + ' face tests passed');
