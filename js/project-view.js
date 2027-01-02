/* Окно проекта: витрины заготовки и зажимов, список установов и переходы в окна. */
(() => {
  'use strict';
  const M = window.ZagModel;
  const Z = window.ZagSetups;
  const V = window.ZagViews;
  const $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let hooks = null;
  const stockView = { az: -55, el: 28, zoom: 1 };
  const fixtureView = { az: -55, el: 28, zoom: 1 };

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
      const r = c.getBoundingClientRect();
      const z0 = view.zoom, z1 = Math.max(0.5, Math.min(2.5, z0 * (e.deltaY < 0 ? 1.1 : 0.9)));
      const ratio = z1 / z0, nx = (e.clientX - r.left) - r.width / 2, ny = (e.clientY - r.top) - r.height / 2;
      view.panX = nx - (nx - (view.panX || 0)) * ratio;
      view.panY = ny - (ny - (view.panY || 0)) * ratio;
      view.zoom = z1;
      drawFn(state());
    }, { passive: false });
    c.addEventListener('dblclick', () => {
      view.az = -55; view.el = 28; view.zoom = 1; view.panX = 0; view.panY = 0;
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
        <button type="button" class="mini" data-po-setup-coords="${i}" title="Открыть окно установов на координатах и нулях">Координаты и нули</button>
        <button type="button" class="mini primary" data-po-setup-machining="${i}" title="Открыть окно установов на обработке">Обработка</button>
      </div>
    </div>`;
  }

  function setNotice(text){
    const el = $('poNotice');
    if(!el) return;
    if(text){ el.textContent = text; el.classList.remove('hidden'); }
    else { el.textContent = ''; el.classList.add('hidden'); }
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
    const openBtn = $('poOpenSetups');
    if(openBtn){
      const canOpen = hasStock(s) && setups.length > 0;
      openBtn.disabled = !canOpen;
      openBtn.title = canOpen ? 'Открыть окно «Установы»' : 'Сначала создайте заготовку и установ';
    }
  }

  function onAddSetup(){
    const s = state();
    if(!s || !hasStock(s)) return;
    if(Z.count(s) === 0){
      if(Z.createFirst(s)){
        save();
        setNotice('Установ 1 создан. Откройте его и задайте координаты, нули и обработку.');
        render();
      }
      return;
    }
    const res = Z.add(s);
    save();
    const n = Z.count(s);
    const notes = res && res.notes && res.notes.length ? ' ' + res.notes.join(' ') : '';
    setNotice(`Создан установ ${n}. Обработка предыдущего установа стала реальными поверхностями заготовки.${notes}`);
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
    const openBtn = $('poOpenSetups');
    if(openBtn) openBtn.addEventListener('click', () => {
      const s = state();
      if(!s || !hasStock(s) || Z.count(s) === 0) return;
      if(hooks.openEditor) hooks.openEditor('machining');
    });
    const setupsEl = $('poSetups');
    if(setupsEl) setupsEl.addEventListener('click', e => {
      const coords = e.target.closest('[data-po-setup-coords]');
      const mach = e.target.closest('[data-po-setup-machining]');
      if(!coords && !mach) return;
      const i = +(coords ? coords.dataset.poSetupCoords : mach.dataset.poSetupMachining);
      if(hooks.openSetup) hooks.openSetup(i, coords ? 'coords' : 'machining');
    });
    bindPreview('poStockCanvas', stockView, s => drawStockPreview(s));
    bindPreview('poFixtureCanvas', fixtureView, s => drawFixturePreview(s));
    window.addEventListener('resize', () => {
      const ov = $('projectOverview');
      if(ov && !ov.classList.contains('hidden')) render();
    });
  }

  window.ZagProjectView = { bind, render, refresh: render };
})();
