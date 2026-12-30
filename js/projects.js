/* Проекты «Заготовка 3D»: список в браузере, файл проекта, шаги проекта. */
(() => {
  'use strict';

  const PROJECTS_KEY = 'zagotovka3d-projects-v5';
  const STEPS = ['stock', 'fixture', 'coords', 'machining', 'program'];
  const $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function hasContent(st){
    return !!(st && (st.stock || (Array.isArray(st.ops) && st.ops.length) || (Array.isArray(st.tools) && st.tools.length)));
  }
  function downloadText(fileName, content, mime){
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function create(opts){
    const M = window.ZagModel;
    const el = {
      start: $('projectStart'), list: $('projectList'), newBtn: $('newProject'),
      loadProjectBtn: $('loadProjectBtn'), loadProjectFile: $('loadProjectFile'),
      toProjects: $('toProjects'), name: $('projectName'), steps: $('projectSteps'),
      save: $('save'), loadBtn: $('loadBtn'), load: $('load')
    };
    let db = { activeId: null, items: [] };
    let activeStep = 'stock';

    function loadDb(){
      try{
        const o = JSON.parse(localStorage.getItem(PROJECTS_KEY) || 'null');
        if(o && Array.isArray(o.items)){
          const items = o.items.filter(p => p && typeof p.id === 'string' && p.state && typeof p.state === 'object');
          if(items.length) return { activeId: typeof o.activeId === 'string' ? o.activeId : null, items };
        }
      }catch(_){}
      return { activeId: null, items: [] };
    }
    function saveDb(){
      try{ localStorage.setItem(PROJECTS_KEY, JSON.stringify(db)); }catch(_){}
    }
    function current(){
      return db.activeId ? (db.items.find(p => p.id === db.activeId) || null) : null;
    }
    function makeId(){
      let id = 'p' + Date.now().toString(36);
      while(db.items.some(p => p.id === id)) id += 'x';
      return id;
    }
    function nextName(){
      let n = db.items.length + 1;
      let name = 'Проект ' + n;
      while(db.items.some(x => x.name === name)) name = 'Проект ' + (++n);
      return name;
    }
    function hideStart(){ if(el.start) el.start.classList.add('hidden'); }
    function renderList(){
      if(!el.list) return;
      const items = db.items.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
      if(!items.length){
        el.list.innerHTML = '<div class="project-empty">Проектов пока нет. Нажмите «+ Новый проект».</div>';
        return;
      }
      el.list.innerHTML = items.map(p => {
        const when = p.updated ? new Date(p.updated).toLocaleString('ru-RU') : '';
        const hasStock = !!(p.state && p.state.stock);
        return `<div class="project-row${p.id === db.activeId ? ' active' : ''}" data-project="${esc(p.id)}">` +
          `<div class="project-row-info"><span class="project-row-name">${esc(p.name || 'Проект')}</span>` +
          `<span class="project-row-meta">${hasStock ? 'заготовка есть' : 'пустой'}${when ? ' · ' + esc(when) : ''}</span></div>` +
          `<div class="project-row-btns"><button class="mini primary" type="button" data-project-open="${esc(p.id)}">Открыть</button>` +
          `<button class="mini danger" type="button" data-project-del="${esc(p.id)}">Удалить</button></div></div>`;
      }).join('');
      el.list.querySelectorAll('[data-project-open]').forEach(b => b.addEventListener('click', () => openProject(b.dataset.projectOpen)));
      el.list.querySelectorAll('[data-project-del]').forEach(b => b.addEventListener('click', () => deleteProject(b.dataset.projectDel)));
    }
    function showStart(){
      renderList();
      if(el.start) el.start.classList.remove('hidden');
    }
    function updateBar(){
      const p = current();
      if(el.name) el.name.value = p ? p.name : '';
    }
    function applyStep(){
      document.querySelectorAll('#projectSteps button').forEach(b => {
        const on = b.dataset.step === activeStep;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      document.querySelectorAll('.app-shell .card[data-step]').forEach(card => {
        card.classList.toggle('step-off', card.dataset.step !== activeStep);
      });
      const hint = $('startHint');
      if(hint) hint.classList.toggle('step-off', activeStep !== 'stock');
      document.body.dataset.step = activeStep;
    }
    function setStep(step){
      activeStep = STEPS.includes(step) ? step : 'stock';
      applyStep();
    }
    function createFrom(st, quiet){
      const p = { id: makeId(), name: nextName(), updated: Date.now(), state: clone(st) };
      db.items.push(p);
      db.activeId = p.id;
      saveDb();
      if(!quiet){ hideStart(); updateBar(); renderList(); }
      return p;
    }
    function sync(st){
      try{
        let p = current();
        if(!p && hasContent(st)) p = createFrom(st, false);
        if(p){ p.state = clone(st); p.updated = Date.now(); saveDb(); }
      }catch(_){}
    }
    function newProject(){
      const cur = current();
      const st = opts.getState();
      if(cur && st){ cur.state = clone(st); cur.updated = Date.now(); }
      const p = { id: makeId(), name: nextName(), updated: Date.now(), state: M.emptyState() };
      db.items.push(p);
      db.activeId = p.id;
      saveDb();
      hideStart();
      updateBar();
      setStep('stock');
      opts.applyState(M.normalize(p.state));
      renderList();
    }
    function openProject(id){
      const p = db.items.find(x => x.id === id);
      if(!p) return;
      db.activeId = p.id;
      saveDb();
      hideStart();
      updateBar();
      setStep('stock');
      opts.applyState(M.normalize(p.state || M.emptyState()));
    }
    function deleteProject(id){
      const p = db.items.find(x => x.id === id);
      if(!p) return;
      if(!window.confirm(`Удалить проект «${p.name || 'Проект'}»?`)) return;
      db.items = db.items.filter(x => x.id !== id);
      if(db.activeId === id){
        db.activeId = null;
        saveDb();
        opts.applyState(M.normalize(M.emptyState()));
        renderList();
        showStart();
        return;
      }
      saveDb();
      renderList();
    }
    function payload(st){
      const p = current();
      return { tool: 'zagotovka-3d-project', version: 5, name: p ? p.name : 'Проект', state: st };
    }
    function importObject(o, fallbackName){
      let st = null, name = fallbackName || 'Проект из файла';
      if(o && o.tool === 'zagotovka-3d-project' && o.state && typeof o.state === 'object'){
        st = M.normalize(o.state);
        if(typeof o.name === 'string' && o.name.trim()) name = o.name.trim().slice(0, 60);
      } else if(o && (o.stock || Array.isArray(o.ops) || Array.isArray(o.holes) || Array.isArray(o.pockets))){
        st = M.normalize(o);
      } else {
        throw new Error('не похоже на файл проекта Заготовка 3D');
      }
      const p = { id: makeId(), name, updated: Date.now(), state: st };
      db.items.push(p);
      db.activeId = p.id;
      saveDb();
      hideStart();
      updateBar();
      setStep('stock');
      opts.applyState(M.normalize(st));
      renderList();
    }
    function readJsonFile(file, onObject){
      const rd = new FileReader();
      rd.onload = () => {
        try{ onObject(JSON.parse(String(rd.result).replace(/^\uFEFF/, '')), file.name || ''); }
        catch(err){ alert('Не получилось прочитать JSON: ' + err.message); }
      };
      rd.onerror = () => { alert('Не удалось прочитать файл'); };
      rd.readAsText(file);
    }
    function saveFile(){
      const st = opts.getState();
      const p = current();
      const safeName = (p && p.name ? p.name : 'проект').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);
      downloadText(safeName + '.json', JSON.stringify(payload(st), null, 2), 'application/json');
    }
    function loadFromInput(file){
      readJsonFile(file, (o, fileName) => {
        try{
          if(o && o.tool === 'zagotovka-3d-project') importObject(o, fileName.replace(/\.json$/i, ''));
          else if(o && (o.stock || Array.isArray(o.ops) || Array.isArray(o.holes) || Array.isArray(o.pockets))) opts.applyState(M.normalize(o));
          else throw new Error('не похоже на файл Заготовка 3D');
        }catch(err){ alert('Не получилось прочитать JSON: ' + err.message); }
      });
    }

    function bind(){
      if(el.newBtn) el.newBtn.addEventListener('click', newProject);
      if(el.toProjects) el.toProjects.addEventListener('click', () => {
        const st = opts.getState();
        if(st) sync(st);
        showStart();
      });
      if(el.steps) el.steps.querySelectorAll('button[data-step]').forEach(b => {
        b.addEventListener('click', () => setStep(b.dataset.step));
      });
      if(el.name){
        el.name.addEventListener('input', () => {
          const p = current();
          if(!p) return;
          p.name = el.name.value.trim().slice(0, 60) || 'Проект';
          p.updated = Date.now();
          saveDb();
        });
        el.name.addEventListener('change', () => {
          const p = current();
          if(p){
            p.name = el.name.value.trim().slice(0, 60) || 'Проект';
            el.name.value = p.name;
            saveDb();
          }
        });
      }
      if(el.save) el.save.addEventListener('click', saveFile);
      if(el.loadBtn && el.load){
        el.loadBtn.addEventListener('click', () => el.load.click());
        el.load.addEventListener('change', e => {
          const inp = e.target;
          const f = inp.files && inp.files[0];
          if(f) loadFromInput(f);
          inp.value = '';
        });
      }
      if(el.loadProjectBtn && el.loadProjectFile){
        el.loadProjectBtn.addEventListener('click', () => el.loadProjectFile.click());
        el.loadProjectFile.addEventListener('change', e => {
          const inp = e.target;
          const f = inp.files && inp.files[0];
          if(f) loadFromInput(f);
          inp.value = '';
        });
      }
    }

    function boot(st){
      db = loadDb();
      if(db.activeId && !current()) db.activeId = null;
      if(!current() && hasContent(st)) createFrom(st, false);
      else if(current()){
        const p = current();
        p.state = clone(st);
        p.updated = Date.now();
        saveDb();
      }
      updateBar();
      renderList();
      if(current()) hideStart(); else showStart();
      setStep('stock');
    }

    return {
      bind, boot, sync, setStep, payload, importObject,
      showStart, renderList, hasContent
    };
  }

  window.ZagProjects = { create };
})();
