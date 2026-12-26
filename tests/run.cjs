#!/usr/bin/env node
/* Запуск автотестов «Заготовка 3D».
   По умолчанию — быстрые unit-тесты. С --ui / --all — ещё и UI-тест в Edge (headless, CDP). */
const { spawnSync } = require('child_process');
const path = require('path');

const args = process.argv.slice(2);
const withUi = args.includes('--ui') || args.includes('--all');
const testsDir = __dirname;
const files = ['links.test.cjs', 'model.test.cjs', 'cam.test.cjs', 'export.test.cjs'];
if (withUi) files.push('ui.test.cjs');

let failed = 0;
for (const f of files) {
  console.log(`\n=== ${f} ===`);
  const r = spawnSync(process.execPath, [path.join(testsDir, f)], {
    stdio: 'inherit',
    cwd: path.join(testsDir, '..')
  });
  if (r.status !== 0) failed++;
}
if (!withUi) console.log('\nUI-тест (Edge) пропущен: запустите `npm run test:ui` или `node tests/run.cjs --ui`.');
if (failed) { console.error(`\n${failed} test file(s) failed`); process.exit(1); }
console.log('\nAll test files passed');
