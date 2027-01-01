/* Инструмент на видах: режущая часть, нережущая, державка; цвет по типу. */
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
load('tool-draw.js');
const TD = window.ZagToolDraw;
const T = window.ZagTools;

let ok = 0;
function t(name, fn){
  try{ fn(); ok++; console.log('PASS', name); }
  catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
}

t('цвета инструментов разные по типам и совпадают с палитрой каталога', () => {
  const kinds = ['endmill', 'facemill', 'drill', 'tap', 'chamfer', 'threadmill'];
  const colors = kinds.map(k => TD.accentOf({ kind: k }));
  assert.strictEqual(new Set(colors).size, kinds.length, 'у каждого типа свой цвет: ' + colors.join(', '));
  kinds.forEach((k, i) => assert.strictEqual(colors[i], T.kindAccent(k)));
  assert.strictEqual(TD.accentOf({}), T.kindAccent('endmill'));
  assert.strictEqual(TD.accentOf(null), T.kindAccent('endmill'));
});

t('концевая фреза: режущая часть цилиндром, потом нережущая до конца вылета, потом державка', () => {
  const p = TD.profileOf({ kind: 'endmill', d: 10, flutes: 4, cutLen: 25, stickout: 60, holderD: 42, holderLen: 50 });
  assert.strictEqual(p.shape, 'endmill');
  assert.strictEqual(p.r, 5);
  assert(Math.abs(p.stickoutShown - 26) < 1e-6, 'вылет укорочен пропорционально до 26 мм');
  assert(Math.abs(p.cuttingEnd - 25 * 26 / 60) < 1e-6, 'режущая часть пропорциональна cutLen');
  assert(p.cuttingEnd > 0 && p.cuttingEnd < p.stickoutShown, 'есть нережущая часть между режущей и державкой');
  assert.strictEqual(p.rShank, 5);
  assert(p.hLen > 0 && p.hLen <= 20);
});

t('длинный вылет сжимается пропорционально, державка начинается в конце вылета', () => {
  const a = TD.profileOf({ kind: 'endmill', d: 8, cutLen: 20, stickout: 40 });
  const b = TD.profileOf({ kind: 'endmill', d: 8, cutLen: 20, stickout: 80 });
  assert(Math.abs(a.stickoutShown - 26) < 1e-6 && Math.abs(b.stickoutShown - 26) < 1e-6);
  assert(Math.abs(a.cuttingEnd - 20 * 26 / 40) < 1e-6);
  assert(Math.abs(b.cuttingEnd - 20 * 26 / 80) < 1e-6);
});

t('торцевая фреза: режущая часть — диск, потом тонкий хвостовик (нережущая) до державки', () => {
  const f = TD.profileOf({ kind: 'facemill', d: 63, flutes: 4, rc: 0.8, cutLen: 12, stickout: 40, holderD: 50, holderLen: 60 });
  assert.strictEqual(f.shape, 'facemill');
  assert.strictEqual(f.r, 31.5);
  assert(f.rShank > 0 && f.rShank < f.r, 'хвостовик тоньше диска');
  assert(Math.abs(f.cuttingEnd - 12 * 26 / 40) < 1e-6);
  assert(Math.abs(f.stickoutShown - 26) < 1e-6);
  assert(f.stickoutShown > f.cuttingEnd);
  assert.strictEqual(f.holderR, 25);
});

t('сверло: режущая часть — конус вершины + цилиндр; угол при вершине', () => {
  const d118 = TD.profileOf({ kind: 'drill', d: 12, tipAngle: 118, cutLen: 50, stickout: 50 });
  assert.strictEqual(d118.shape, 'drill');
  const exp118 = d118.r / Math.tan(118 * Math.PI / 360);
  assert(Math.abs(d118.coneH - exp118) < 1e-6, d118.coneH + ' vs ' + exp118);
  assert(d118.coneH < d118.cuttingEnd, 'есть цилиндр после конуса');
  const d140 = TD.profileOf({ kind: 'drill', d: 12, tipAngle: 140, cutLen: 50, stickout: 50 });
  assert(d140.coneH < d118.coneH, '140° — конус ниже, чем 118°');
  assert.strictEqual(d118.coneH, d118.r / Math.tan(118 * Math.PI / 360));
});

t('фасочная фреза: режущая часть — конус по углу фаски и цилиндр', () => {
  const c90 = TD.profileOf({ kind: 'chamfer', d: 10, angle: 90, cutLen: 12, stickout: 55 });
  assert.strictEqual(c90.shape, 'chamfer');
  assert(Math.abs(c90.coneH - 5) < 1e-6, '90°: высота конуса = радиусу');
  assert(Math.abs(c90.coneR - 5) < 1e-6);
  assert(c90.cuttingEnd >= c90.coneH);
  const c60 = TD.profileOf({ kind: 'chamfer', d: 10, angle: 60, cutLen: 12, stickout: 55 });
  assert(Math.abs(c60.coneH - 5 / Math.tan(Math.PI / 6)) < 1e-6, '60°: конус выше');
  assert(c60.coneH > c90.coneH && c60.cuttingEnd >= c60.coneH);
});

t('метчик и резьбофреза: цилиндр режущей части, шейка и державка', () => {
  const tap = TD.profileOf({ kind: 'tap', d: 10, pitch: 1.5, cutLen: 25, stickout: 55 });
  assert.strictEqual(tap.shape, 'tap');
  assert(Math.abs(tap.cuttingEnd - 25 * 26 / 55) < 1e-6);
  assert(tap.rShank < tap.r);
  assert(Math.abs(tap.rShank - 4) < 1e-6);
  const tm = TD.profileOf({ kind: 'threadmill', d: 10, cutLen: 15, stickout: 55 });
  assert.strictEqual(tm.shape, 'threadmill');
  assert(tm.cuttingEnd > 0 && tm.cuttingEnd < tm.stickoutShown);
  assert.strictEqual(tm.rShank, 5);
});

t('пустой/неизвестный инструмент не роняет профиль', () => {
  const p = TD.profileOf({});
  assert.strictEqual(p.kind, 'endmill');
  assert.strictEqual(p.shape, 'endmill');
  assert(p.r > 0 && p.stickoutShown > 0 && p.cuttingEnd > 0 && p.hLen >= 0);
});

console.log(ok + ' tool-draw tests passed');
