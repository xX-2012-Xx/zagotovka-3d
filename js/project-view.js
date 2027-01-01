/* Окно проекта: витрина заготовки, зажимов, установов и создание/скачивание программы. */
(() => {
  'use strict';
  const M = window.ZagModel;
  const Z = window.ZagSetups;
  const C = window.ZagCam;
  const V = window.ZagViews;
  const $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let hooks = null;
  const stockView = { az: -55, el: 28, zoom: 1 };
  const fixtureView = { az: -55, el: 28, zoom: 1 };
  let progResult = null;
  let progSig = '';

  function state(){
    return hooks && hooks.getState ? hooks.getState() : null;
  }
  function save(){
    if(hooks && hooks.saveState) hooks.saveState();
  }
  function hasStock(s){ return !!(s && s.stock); }
  function fixtureLabel(s){
    const t = s.fixture && s.fixture.type;
    return t === 'chuck' ? 'Патрон' : (t === 'vise' ? 'Тиски' : 'Прижимы');
  }
  function hasFixture(s){
    if(!hasStock(s) || !s.fixture) return false;
    if(s.fixture.configured === true) return true;
    if(s.fixture.type === 'vise' || s.fixture.type === 'chuck') return true;
    return (Array.isArray(s.fixture.clamps) && s.fixture.clamps.length > 0) ||
      (Array.isArray(s.fixture.parallels) && s.fixture.parallels.length > 0);
  }
  function defaultFixture(){
    return {
      type: 'clamps', onParallels: true, parallelH: 0, parallels: [], clamps: [], configured: false,
      vise: { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, tableX: 700, tableY: 400, offsetX: 50, offsetY: 50, rot: { x: 0, y: 0, z: 0 } },
      chuck: { dia: 160, height: 65, jawH: 35, jawW: 22, posX: 350, posY: 200 }
    };
  }
  function previewStockState(s){
    const p = clone(s);
    p.ops = [];
    p.fixture = defaultFixture();
    delete p.setups; delete p.activeSetup;
    return p;
  }
  function drawStockPreview(s){
    const canvas = $('poStockCanvas');
    if(!canvas || !s || !s.stock) return;
    try{ V.draw3D(canvas, previewStockState(s), stockView, null, null, false); }catch(_){}
  }
  function drawFixturePreview(s){
    const canvas = $('poFixtureCanvas');
    if(!canvas || !s || !s.stock) return;
    try{ if(window.ZagFixtureView) window.ZagFixtureView.draw3D(canvas, s, fixtureView); }catch(_){}
  }
  function bindPreview(canvasId, view, drawFn){
    const c = $(canvasId);
    if(!c) return;
    let drag = null;
    c.addEventListener('pointerdown', e => {
      if(e.button != null && e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, az: view.az, el: view.el };
      try{ c.setPointerCapture(e.pointerId); }catch(_){}
      e.preventDefault();
    });
    c.addEventListener('pointermove', e => {
      if(!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      view.az = drag.az - dx * 0.4;
      view.el = Math.max(-85, Math.min(85, drag.el + dy * 0.4));
      drawFn(state());
    });
    const end = () => { drag = null; };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', e => {
      e.preventDefault();
      view.zoom = Math.max(0.5, Math.min(2.5, view.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
      drawFn(state());
    }, { passive: false });
    c.addEventListener('dblclick', () => {
      view.az = -55; view.el = 28; view.zoom = 1;
      drawFn(state());
    });
  }

  function originText(snap){
    const shape = (snap.stock && snap.stock.shape) || 'box';
    const labels = (M.ORIGIN_LABELS && M.ORIGIN_LABELS[shape]) || {};
    const org = snap.origin || {};
    const xy = labels[org.xy] || org.xy || '';
    const z = org.z === 'bottom' ? 'низ (Z=0 снизу)' : (org.z === 'axis' ? 'ось (Z=0)' : 'верх (Z=0 сверху)');
    const sh = org.zShift ? ` · сдвиг Z ${M.fmt(org.zShift)}` : '';
    return `${xy} · ${z}${sh}`;
  }
  function setupCardHTML(snap, i, active){
    const wcs = snap.wcs || 'G54';
    const ops = Array.isArray(snap.ops) ? snap.ops.length : 0;
    return `<div class="po-setup${i === active ? ' active' : ''}" data-po-setup="${i}">
      <div class="po-setup-main"><b>Установ ${i + 1}</b>${i === active ? '<span class="po-badge">активный</span>' : ''}
        <span class="tool-meta">${esc(wcs)} · ноль: ${esc(originText(snap))} · операций: ${ops}</span></div>
      <div class="po-setup-actions">
        <button type="button" class="mini" data-po-setup-coords="${i}">Координаты и нули</button>
        <button type="button" class="mini primary" data-po-setup-machining="${i}">Обработка</button>
      </div>
    </div>`;
  }

  function setNotice(text){
    const el = $('poNotice');
    if(!el) return;
    if(text){ el.textContent = text; el.classList.remove('hidden'); }
    else { el.textContent = ''; el.classList.add('hidden'); }
  }
  function programSignature(s){
    return JSON.stringify(s);
  }
  function setProgMessage(text, bad){
    const el = $('poProgMsg');
    if(!el) return;
    if(text){
      el.textContent = text;
      el.classList.remove('hidden');
      el.classList.toggle('bad', !!bad);
    } else {
      el.textContent = '';
      el.classList.add('hidden');
    }
  }
  function updateProgramUI(s){
    const dl = $('poDownload');
    const prev = $('poProgPreview');
    const det = $('poProgDetails');
    const count = s ? Z.count(s) : 0;
    if(progResult && progSig === programSignature(s)){
      if(dl) dl.disabled = !progResult.ok;
      if(prev) prev.textContent = progResult.code || '';
      if(det) det.classList.toggle('hidden', !progResult.code);
      setProgMessage(progResult.message || '', !progResult.ok);
      return;
    }
    progResult = null;
    if(dl) dl.disabled = true;
    if(prev) prev.textContent = '';
    if(det) det.classList.add('hidden');
    setProgMessage(count ? 'Программа ещё не создана.' : 'Сначала создайте установ.', false);
  }

  function render(){
    const s = state();
    if(!s) return;
    const pn = $('poProjectName');
    const pname = hooks && hooks.projectName ? hooks.projectName() : '';
    if(pn && document.activeElement !== pn) pn.value = pname;
    const crumb = $('poCrumbName');
    if(crumb) crumb.textContent = pname || 'Проект';

    const stockEmpty = $('poStockEmpty'), stockPresent = $('poStockPresent'), stockName = $('poStockName');
    if(hasStock(s)){
      if(stockEmpty) stockEmpty.classList.add('hidden');
      if(stockPresent) stockPresent.classList.remove('hidden');
      if(stockName) stockName.textContent = hooks && hooks.stockLabel ? hooks.stockLabel() : 'Заготовка';
      drawStockPreview(s);
    } else {
      if(stockEmpty) stockEmpty.classList.remove('hidden');
      if(stockPresent) stockPresent.classList.add('hidden');
      if(stockName) stockName.textContent = '';
    }

    const fxEmpty = $('poFixtureEmpty'), fxPresent = $('poFixturePresent'), fxName = $('poFixtureName');
    if(hasFixture(s)){
      if(fxEmpty) fxEmpty.classList.add('hidden');
      if(fxPresent) fxPresent.classList.remove('hidden');
      if(fxName) fxName.textContent = fixtureLabel(s);
      drawFixturePreview(s);
    } else {
      if(fxEmpty) fxEmpty.classList.remove('hidden');
      if(fxPresent) fxPresent.classList.add('hidden');
      if(fxName) fxName.textContent = '';
      const btn = $('poFixtureEmptyBtn');
      if(btn){
        btn.disabled = !hasStock(s);
        btn.title = hasStock(s) ? 'Задать тиски, патрон или прижимы' : 'Сначала задайте заготовку';
      }
    }

    const setups = Z.list(s);
    const active = Z.activeIndex(s);
    const listEl = $('poSetups');
    if(listEl){
      listEl.innerHTML = setups.length
        ? setups.map((snap, i) => setupCardHTML(snap, i, active)).join('')
        : '<div class="po-empty-inline">Установов пока нет — создайте первый установ.</div>';
    }
    const meta = $('poSetupsMeta');
    if(meta) meta.textContent = setups.length ? `установов: ${setups.length}` : '';
    const addBtn = $('poAddSetup');
    if(addBtn){
      addBtn.disabled = !hasStock(s);
      addBtn.textContent = setups.length ? `+ Создать установ ${setups.length + 1}` : 'Создать установ';
      addBtn.title = !hasStock(s) ? 'Сначала задайте заготовку' :
        (setups.length ? 'Новый установ: обработка текущего станет реальными поверхностями заготовки' : 'Создать первый установ');
    }

    const pno = $('poProgNo'), pnameInput = $('poProgName');
    if(pno && document.activeElement !== pno) pno.value = String(s.programNo != null ? s.programNo : 1);
    if(pnameInput && document.activeElement !== pnameInput) pnameInput.value = s.programName != null ? s.programName : 'ZAGOTOVKA 3D';
    updateProgramUI(s);
  }

  function createProgram(){
    const s = state();
    if(!s) return;
    const count = Z.count(s);
    if(!count){ setProgMessage('Сначала создайте установ в разделе «Обработка».', true); return; }
    if(Z.sync) Z.sync(s);
    const postId = s.post || 'fanuc-0i-mf';
    let res = null;
    try{
      res = count >= 2 ? Z.generateProgram(s, postId) : null;
      if(!res) res = C.generate(s, postId);
    }catch(err){
      res = { ok: false, errors: [String(err && err.message || err)], warnings: [], code: '', stats: {} };
    }
    if(!res){ setProgMessage('Не удалось создать программу.', true); return; }
    const errs = res.errors || [], warns = res.warnings || [];
    const stats = res.stats || {};
    let msg = res.ok
      ? `✓ Программа создана. Операций: ${stats.ops || 0}, инструментов: ${stats.tools || 0}.`
      : '✖ Программа с ошибками — исправьте замечания и создайте заново.';
    if(res.code){
      const lines = res.code.split('\n');
      const oLine = lines.find(l => /^O\d{4}/.test(l)) || lines[1] || '';
      if(oLine) msg += `\nСтанок прочитает шапку файла: ${oLine}`;
    }
    if(errs.length) msg += '\n' + errs.map(e => '✖ ' + e).join('\n');
    if(warns.length) msg += '\n' + warns.map(w => '⚠ ' + w).join('\n');
    progResult = { ok: !!res.ok, code: res.code || '', message: msg, stats };
    progSig = programSignature(s);
    save();
    renderProgramResult();
  }
  function renderProgramResult(){
    if(!progResult) return;
    const dl = $('poDownload'), prev = $('poProgPreview'), det = $('poProgDetails');
    if(dl) dl.disabled = !progResult.ok;
    if(prev) prev.textContent = progResult.code;
    if(det) det.classList.toggle('hidden', !progResult.code);
    setProgMessage(progResult.message, !progResult.ok);
  }
  function downloadProgram(){
    const s = state();
    if(!progResult || !progResult.ok || !s) return;
    const no = String(Math.max(1, Math.min(9999, Math.round(Number(s.programNo) || 1)))).padStart(4, '0');
    const blob = new Blob([progResult.code], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = `O${no}.nc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function onAddSetup(){
    const s = state();
    if(!s || !hasStock(s)) return;
    if(Z.count(s) === 0){
      if(Z.createFirst(s)){
        save();
        setNotice('Установ 1 создан. Задайте рабочие координаты и нули, затем обработку.');
        render();
      }
      return;
    }
    const res = Z.add(s);
    save();
    const n = Z.count(s);
    const notes = res && res.notes && res.notes.length ? ' ' + res.notes.join(' ') : '';
    setNotice(`Создан установ ${n}. Обработка предыдущего устава стала реальными поверхностями заготовки.${notes}`);
    render();
  }

  function bind(h){
    hooks = h;
    const back = $('poBackProjects');
    if(back) back.addEventListener('click', () => { if(hooks.showProjects) hooks.showProjects(); });
    const pn = $('poProjectName');
    if(pn){
      pn.addEventListener('input', () => {
        if(hooks.renameProject) hooks.renameProject(pn.value);
        const crumb = $('poCrumbName');
        if(crumb) crumb.textContent = (hooks.projectName && hooks.projectName()) || 'Проект';
      });
      pn.addEventListener('change', () => {
        if(hooks.renameProject) hooks.renameProject(pn.value);
        if(hooks.projectName) pn.value = hooks.projectName() || 'Проект';
      });
    }
    document.querySelectorAll('[data-po="stock-edit"]').forEach(b => b.addEventListener('click', () => {
      if(hooks.openEditor) hooks.openEditor('stock');
    }));
    const fxEmptyBtn = $('poFixtureEmptyBtn');
    if(fxEmptyBtn) fxEmptyBtn.addEventListener('click', () => {
      const s = state();
      if(!s || !hasStock(s)) return;
      s.fixture.configured = true;
      save();
      if(hooks.openEditor) hooks.openEditor('fixture');
    });
    const fxEdit = $('poFixtureEdit');
    if(fxEdit) fxEdit.addEventListener('click', () => { if(hooks.openEditor) hooks.openEditor('fixture'); });
    const addBtn = $('poAddSetup');
    if(addBtn) addBtn.addEventListener('click', onAddSetup);
    const setupsEl = $('poSetups');
    if(setupsEl) setupsEl.addEventListener('click', e => {
      const coords = e.target.closest('[data-po-setup-coords]');
      const mach = e.target.closest('[data-po-setup-machining]');
      if(!coords && !mach) return;
      const i = +(coords ? coords.dataset.poSetupCoords : mach.dataset.poSetupMachining);
      if(hooks.openSetup) hooks.openSetup(i, coords ? 'coords' : 'machining');
    });
    const pno = $('poProgNo');
    if(pno) pno.addEventListener('input', () => {
      const s = state();
      if(!s) return;
      const v = parseInt(pno.value, 10);
      if(!(v >= 1 && v <= 9999)) return;
      s.programNo = v;
      save();
      progResult = null;
      updateProgramUI(s);
    });
    const pname = $('poProgName');
    if(pname) pname.addEventListener('input', () => {
      const s = state();
      if(!s) return;
      s.programName = pname.value.slice(0, 40);
      save();
      progResult = null;
      updateProgramUI(s);
    });
    const createBtn = $('poCreateProgram');
    if(createBtn) createBtn.addEventListener('click', createProgram);
    const dl = $('poDownload');
    if(dl) dl.addEventListener('click', downloadProgram);
    bindPreview('poStockCanvas', stockView, s => drawStockPreview(s));
    bindPreview('poFixtureCanvas', fixtureView, s => drawFixturePreview(s));
    window.addEventListener('resize', () => {
      const ov = $('projectOverview');
      if(ov && !ov.classList.contains('hidden')) render();
    });
  }

  window.ZagProjectView = { bind, render, refresh: render, createProgram };
})();
