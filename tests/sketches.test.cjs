/* Эскизы на плоскостях: нормализация state.sketches, кадры плоскостей, привязка и сохранение. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = process.argv[2] || path.join(__dirname, '..', 'js');
global.window = global;
global.document = { getElementById: () => null, body: { dataset: { window: 'stock' } } };
function load(file){
  const full = path.join(root, file);
  vm.runInThisContext(fs.readFileSync(full, 'utf8'), { filename: full });
}
load('tools.js');
load('model.js');
load('geom-core.js');
load('sketches.js');
const M = window.ZagModel;
const S = window.ZagSketches;
const SD = window.ZagSketchDraw;

let ok = 0;
function t(name, fn){
  try{ fn(); ok++; console.log('PASS', name); }
  catch(e){ console.log('FAIL', name, '::', e.message); process.exitCode = 1; }
}

t('эскизы: нормализация списка, плоскости и точки', () => {
  const raw = [
    { plane: 'xz', id: 'a', points: [{ x: 10.1234, y: -5.5555 }, { x: 20, y: 0 }, { x: 30, y: 0 }], dims: [{ kind: 'len', i: 0, value: 10 }], cons: [{ kind: 'h', i: 0 }], visible: false },
    { plane: 'bad', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }] },
    { plane: 'xy', points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
    { plane: 'yz', points: [{ x: NaN, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }] },
    null
  ];
  const list = S.normalizeList(raw);
  assert.strictEqual(list.length, 2);
  assert.strictEqual(list[0].id, 'a');
  assert.strictEqual(list[0].plane, 'xz');
  assert.deepStrictEqual(list[0].points[0], { x: 10.123, y: -5.555 });
  assert.strictEqual(list[0].visible, false);
  assert.strictEqual(list[0].dims.length, 1);
  assert.strictEqual(list[0].cons.length, 1);
  assert.strictEqual(list[0].name, 'Эскиз 1');
  assert.strictEqual(list[1].plane, 'xy');
  assert.strictEqual(list[1].id, 'sk-2');
  assert.strictEqual(list[1].name, 'Эскиз 2');
  assert.deepStrictEqual(S.normalizeList(null), []);
});

t('эскизы: кадры XY/XZ/YZ и перевод 2D → 3D', () => {
  assert.deepStrictEqual(S.worldPoints('xy', [{ x: 10, y: 5 }]), [{ x: 10, y: 5, z: 0 }]);
  assert.deepStrictEqual(S.worldPoints('xz', [{ x: 10, y: 5 }]), [{ x: 10, y: 0, z: 5 }]);
  assert.deepStrictEqual(S.worldPoints('yz', [{ x: 10, y: 5 }]), [{ x: 0, y: 10, z: 5 }]);
  assert.deepStrictEqual(SD.framePoint('yz', 3, 4), { x: 0, y: 3, z: 4 });
  assert.deepStrictEqual(S.worldPoints('bad', [{ x: 1, y: 2 }]), [{ x: 1, y: 2, z: 0 }]);
});

t('эскизы: привязка к сетке, началу и осям кадра', () => {
  const sk = { snap: 1 };
  assert.deepStrictEqual(S.snapPoint({ x: 12.4, y: 7.6 }, sk, { scale: 2 }), { x: 12, y: 8 });
  assert.deepStrictEqual(S.snapPoint({ x: 1, y: -1 }, sk, { scale: 2 }), { x: 0, y: 0 });
  assert.deepStrictEqual(S.snapPoint({ x: 12.4, y: 1.2 }, sk, { scale: 2 }), { x: 12, y: 0 });
  assert.deepStrictEqual(S.snapPoint({ x: -1.2, y: 7.6 }, sk, { scale: 2 }), { x: 0, y: 8 });
  assert.deepStrictEqual(S.snapPoint({ x: 12.345, y: 7.678 }, { snap: 0 }, { scale: 2 }), { x: 12.345, y: 7.678 });
  assert.strictEqual(S.snapPoint({ x: NaN, y: 1 }, sk, { scale: 2 }), null);
});

t('эскизы: сохранение в state, правка и нормализация', () => {
  const st = M.emptyState();
  st.stock = M.newStock('box');
  const sketch = { mode: 'plane', plane: 'xz', points: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 20 }], dims: [{ kind: 'len', i: 0, value: 40 }], cons: [] };
  assert.strictEqual(S.commit(st, sketch), true);
  assert.strictEqual(st.sketches.length, 1);
  assert.strictEqual(st.sketches[0].plane, 'xz');
  assert.strictEqual(st.sketches[0].id, 'sk-1');
  assert.strictEqual(st.sketches[0].name, 'Эскиз 1');
  sketch.editId = 'sk-1';
  sketch.points = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 20 }, { x: 0, y: 20 }];
  assert.strictEqual(S.commit(st, sketch), true);
  assert.strictEqual(st.sketches.length, 1);
  assert.strictEqual(st.sketches[0].points.length, 4);
  const norm = M.normalize(JSON.parse(JSON.stringify(st)));
  assert.strictEqual(norm.sketches.length, 1);
  assert.strictEqual(norm.sketches[0].id, 'sk-1');
  assert.strictEqual(S.commit(st, { mode: 'plane', plane: 'yz', points: [{ x: 0, y: 0 }] }), false);
  assert.strictEqual(S.commit(M.emptyState(), sketch), false);
});

console.log(ok + ' sketches tests passed');
