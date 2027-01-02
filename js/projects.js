/* Проекты «Заготовка 3D»: список в браузере, файл проекта, шаги проекта. */
(() => {
  'use strict';

  const PROJECTS_KEY = 'zagotovka3d-projects-v5';
  const STEPS = ['stock', 'fixture', 'coords', 'machining', 'program'];
  const STEP_INFO = {
    stock: ['Шаг 1 · Заготовка', 'Создайте форму заготовки или нарисуйте эскиз. Справа — объём и вид сверху.'],
    fixture: ['Шаг 2 · Зажим', 'Выберите тиски или прижимы. В диметрии видны стол, тиски и заготовка; поворачивайте заготовку по X/Y/Z и рисуйте прижимы поверх заготовки на виде сверху.'],
    coords: ['Шаг 3 · Координаты', 'Выберите систему G54–G59 и положение нуля. Справа видно, где находится ноль.'],
    machining: ['Шаг 4 · Обработка', 'Назначьте инструменты и добавьте операции. Справа — заготовка, траектории и вид сверху.'],
    program: ['Шаг 5 · Программа', 'Проверьте лимиты станка и оснастку, сгенерируйте УП Fanuc, прогоните траекторию и скачайте .nc.']
  };
  /* Три отдельных окна: Заготовка / Зажимы / Установы.
     Внутри «Установов» собраны координаты и нули, инструменты, обработка и программа. */
  const WINDOW_OF = { stock: 'stock', fixture: 'fixture', coords: 'setups', machining: 'setups', program: 'setups' };
  const WINDOW_CARDS = {
    stock: ['stock'],
    fixture: ['fixture'],
    setups: ['coords', 'machining', 'program']
  };
  const WINDOW_INFO = {
    stock: ['Заготовка', 'Форма, размеры, скругления и фаски, эскиз, готовые отверстия, выступы/вырезы и боковые грани заготовки.'],
    fixture: ['Зажимы', 'Тиски, патрон или прижимы: размеры и положение, поворот заготовки, подкладки и зоны столкновений.'],
    setups: ['Установы', 'Выбор установа: координаты и нули, инструменты, обработка (операции) и программа (CAM и УП) внизу окна.']
  };
  function windowOf(step){ return WINDOW_OF[step] || 'stock'; }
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
    const norm = raw => (window.ZagSetups && window.ZagSetups.normalize) ? window.ZagSetups.normalize(raw) : M.normalize(raw);
    const el = {
      start: $('projectStart'), list: $('projectList'), newBtn: $('newProject'),
      loadProjectBtn: $('loadProjectBtn'), loadProjectFile: $('loadProjectFile'),
      toProjects: $('toProjects'), name: $('projectName'), steps: $('projectSteps'),
      save: $('save'), loadBtn: $('loadBtn'), load: $('load'),
      stepIntro: $('stepIntro'), stepBack: $('stepBack'), stepNext: $('stepNext'), stepCount: $('stepCount'),
      shellNav: $('windowNav'), shellSub: $('windowSubnav'), shellWcs: $('shellWcs'), shellCtx: $('shellCtx'),
      windowKicker: $('windowKicker')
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
      if(opts.onProjectsOpen) opts.onProjectsOpen();
    }
    function updateBar(){
      const p = current();
      if(el.name) el.name.value = p ? p.name : '';
      updateShell();
    }
    function updateShell(st){
      const cur = st || (opts.getState ? opts.getState() : null);
      const win = windowOf(activeStep);
      const wi = WINDOW_INFO[win] || WINDOW_INFO.stock;
      if(el.shellWcs) el.shellWcs.textContent = (cur && cur.wcs) || 'G54';
      const setups = cur && Array.isArray(cur.setups) ? cur.setups : [];
      const ai = cur && Number.isInteger(cur.activeSetup) ? cur.activeSetup : 0;
      const setupNo = setups.length ? Math.min(Math.max(ai, 0), setups.length - 1) + 1 : 0;
      const stepNames = { stock: 'Заготовка', fixture: 'Зажимы', coords: 'Координаты и нули', machining: 'Обработка', program: 'Программа' };
      if(el.shellCtx){
        el.shellCtx.textContent = win === 'setups'
          ? (stepNames[activeStep] || 'Установы') + (setupNo ? ' · Установ ' + setupNo : ' · нет установа')
          : (stepNames[activeStep] || wi[0]);
      }
      if(el.windowKicker) el.windowKicker.textContent = 'Окно проекта · ' + wi[0];
    }
    function applyStep(){
      const win = windowOf(activeStep);
      document.querySelectorAll('#windowNav [data-win-tab]').forEach(b => {
        const on = b.dataset.winTab === win;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      document.querySelectorAll('#windowSubnav [data-sub-step]').forEach(b => {
        const on = b.dataset.subStep === activeStep;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if(el.shellSub) el.shellSub.classList.toggle('hidden', win !== 'setups');
      updateShell();
      document.querySelectorAll('#projectSteps button').forEach(b => {
        const on = b.dataset.step === activeStep;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      const visibleCards = WINDOW_CARDS[win] || WINDOW_CARDS.stock;
      document.querySelectorAll('.app-shell .card[data-step]').forEach(card => {
        card.classList.toggle('step-off', !visibleCards.includes(card.dataset.step));
      });
      const hint = $('startHint');
      if(hint) hint.classList.toggle('step-off', win !== 'stock');
      const idx = STEPS.indexOf(activeStep);
      const info = STEP_INFO[activeStep] || STEP_INFO.stock;
      if(el.stepIntro) el.stepIntro.innerHTML = '<b>' + info[0] + '</b><span>' + info[1] + '</span>';
      if(el.stepBack) el.stepBack.disabled = idx <= 0;
      if(el.stepNext) el.stepNext.disabled = idx >= STEPS.length - 1;
      if(el.stepCount) el.stepCount.textContent = 'Шаг ' + (idx + 1) + ' из ' + STEPS.length;
      const wi = WINDOW_INFO[win] || WINDOW_INFO.stock;
      const wt = $('windowTitle'), wn = $('windowNote');
      if(wt) wt.textContent = wi[0];
      if(wn) wn.textContent = wi[1];
      const vh = document.querySelector('#view3d .vhint');
      if(vh) vh.textContent = win === 'fixture'
        ? 'ЛКМ — вращать вид диметрии · колесо — масштаб · X/Y/Z — поворот заготовки в тисках'
        : 'ЛКМ или касание — вращать · колесо — масштаб · двойной клик по грани — меню, по пустому — сброс';
      document.body.dataset.step = activeStep;
      document.body.dataset.window = win;
    }
    function setStep(step){
      activeStep = STEPS.includes(step) ? step : 'stock';
      applyStep();
      if(opts.onStepChange) opts.onStepChange(activeStep);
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
        updateShell(st);
      }catch(_){}
    }
    function newProject(){
      const cur = current();
      const st = opts.getState();
      if(cur && st){ cur.state = clone(st); cur.updated = Date.now(); }
      const fresh = M.emptyState(); fresh.setups = []; fresh.activeSetup = 0;
      const p = { id: makeId(), name: nextName(), updated: Date.now(), state: fresh };
      db.items.push(p);
      db.activeId = p.id;
      saveDb();
      hideStart();
      updateBar();
      opts.applyState(norm(p.state));
      setStep('stock');
      if(opts.onProjectOpen) opts.onProjectOpen();
      renderList();
    }
    function openProject(id){
      const p = db.items.find(x => x.id === id);
      if(!p) return;
      db.activeId = p.id;
      saveDb();
      hideStart();
      updateBar();
      opts.applyState(norm(p.state || M.emptyState()));
      setStep('stock');
      if(opts.onProjectOpen) opts.onProjectOpen();
    }
    function deleteProject(id){
      const p = db.items.find(x => x.id === id);
      if(!p) return;
      if(!window.confirm(`Удалить проект «${p.name || 'Проект'}»?`)) return;
      db.items = db.items.filter(x => x.id !== id);
      if(db.activeId === id){
        db.activeId = null;
        saveDb();
        opts.applyState(norm(M.emptyState()));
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
        st = norm(o.state);
        if(typeof o.name === 'string' && o.name.trim()) name = o.name.trim().slice(0, 60);
      } else if(o && (o.stock || Array.isArray(o.ops) || Array.isArray(o.holes) || Array.isArray(o.pockets))){
        st = norm(o);
      } else {
        throw new Error('не похоже на файл проекта Заготовка 3D');
      }
      const p = { id: makeId(), name, updated: Date.now(), state: st };
      db.items.push(p);
      db.activeId = p.id;
      saveDb();
      hideStart();
      updateBar();
      opts.applyState(norm(st));
      setStep('stock');
      if(opts.onProjectOpen) opts.onProjectOpen();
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
          else if(o && (o.stock || Array.isArray(o.ops) || Array.isArray(o.holes) || Array.isArray(o.pockets))) opts.applyState(norm(o));
          else throw new Error('не похоже на файл Заготовка 3D');
        }catch(err){ alert('Не получилось прочитать JSON: ' + err.message); }
      });
    }

    function bind(){
      if(el.shellNav){
        el.shellNav.addEventListener('click', e => {
          const b = e.target.closest('[data-win-tab]');
          if(!b) return;
          const win = b.dataset.winTab;
          if(win === 'stock') setStep('stock');
          else if(win === 'fixture') setStep('fixture');
          else setStep(windowOf(activeStep) === 'setups' ? activeStep : 'machining');
        });
      }
      if(el.shellSub){
        el.shellSub.addEventListener('click', e => {
          const b = e.target.closest('[data-sub-step]');
          if(!b) return;
          setStep(b.dataset.subStep);
        });
      }
      if(el.newBtn) el.newBtn.addEventListener('click', newProject);
      if(el.toProjects) el.toProjects.addEventListener('click', () => {
        const st = opts.getState();
        if(st) sync(st);
        showStart();
      });
      if(el.steps) el.steps.querySelectorAll('button[data-step]').forEach(b => {
        b.addEventListener('click', () => setStep(b.dataset.step));
      });
      if(el.stepBack) el.stepBack.addEventListener('click', () => {
        const i = STEPS.indexOf(activeStep);
        if(i > 0) setStep(STEPS[i - 1]);
      });
      if(el.stepNext) el.stepNext.addEventListener('click', () => {
        const i = STEPS.indexOf(activeStep);
        if(i >= 0 && i < STEPS.length - 1) setStep(STEPS[i + 1]);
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
      if(!current() && hasContent(st)) createFrom(st, true);
      else if(current()){
        const p = current();
        p.state = clone(st);
        p.updated = Date.now();
        saveDb();
      }
      updateBar();
      renderList();
      showStart();
      setStep('stock');
    }

    function rename(name){
      const p = current();
      if(!p) return;
      p.name = String(name == null ? '' : name).trim().slice(0, 60) || 'Проект';
      p.updated = Date.now();
      saveDb();
      if(el.name && document.activeElement !== el.name) el.name.value = p.name;
      updateShell();
    }
    function getName(){ const p = current(); return p ? p.name : ''; }
    return {
      bind, boot, sync, setStep, payload, importObject, rename, getName,
      showStart, renderList, hasContent, getStep: () => activeStep, getWindow: () => windowOf(activeStep)
    };
  }

  window.ZagProjects = { create };
})();
