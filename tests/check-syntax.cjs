#!/usr/bin/env node
/* Быстрая проверка синтаксиса всех JS-файлов проекта (js/, tests/, конфиг). */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const files = [];
for(const f of fs.readdirSync(path.join(root, 'js')).sort()){
  if(f.endsWith('.js')) files.push(path.join('js', f));
}
for(const f of fs.readdirSync(__dirname).sort()){
  if(/\.(cjs|js)$/.test(f)) files.push(path.join('tests', f));
}
files.push('eslint.config.js');

let bad = 0;
for(const rel of files){
  const full = path.join(root, rel);
  if(!fs.existsSync(full)) continue;
  const r = spawnSync(process.execPath, ['--check', full], { encoding: 'utf8' });
  if(r.status !== 0){
    bad++;
    console.log('FAIL', rel);
    console.log((r.stderr || r.stdout || '').trim());
  }
}
if(bad){
  console.error(`\nСинтаксис: ошибок в файлах — ${bad}`);
  process.exit(1);
}
console.log(`Синтаксис: OK (${files.length} файлов)`);
