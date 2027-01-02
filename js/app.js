/* Интерфейс конструктора «Заготовка 3D» (v4: пустой старт, эскиз, вытяжка/вращение). */
(() => {
  'use strict';
  const M = window.ZagModel;
  const V = window.ZagViews;
  const T = window.ZagTools;
  const L = window.ZagToolLib;
  const KEY = 'zagotovka3d-v4';
  const $ = id => document.getElementById(id);
  const els = {
    cardFixture: $('cardFixture'), projectOverview: $('projectOverview'), appShell: $('appShell'), viseRotate: $('viseRotate'), viseGap: $('viseGap'),
    startHint: $('startHint'),
    cardCoords: $('cardCoords'), cardOps: $('cardOps'), cardSummary: $('cardSummary'), cardStock: $('cardStock'),
    stockNormal: $('stockNormal'), stockHolesBlock: $('stockHolesBlock'), removeStockWrap: $('removeStockWrap'), removeStock: $('removeStock'),
    boxFields: $('boxFields'), cylFields: $('cylFields'), hexFields: $('hexFields'),
    prismFields: $('prismFields'), revolveFields: $('revolveFields'),
    sx: $('sx'), sy: $('sy'), sz: $('sz'),
    sdia: $('sdia'), shz: $('shz'), ss: $('ss'), shzHex: $('shzHex'),
    prismH: $('prismH'), prismPts: $('prismPts'), redrawPrism: $('redrawPrism'),
    revolveAxis: $('revolveAxis'), revolveR: $('revolveR'), redrawRevolve: $('redrawRevolve'),
    shapeNote: $('shapeNote'), stockSum: $('stockSum'), opsSum: $('opsSum'),
    stockHoles: $('stockHoles'), addStockHole: $('addStockHole'), treeBaseLabel: $('treeBaseLabel'), treeEdges: $('treeEdges'), treeFillet: $('treeFillet'), treeChamfer: $('treeChamfer'), addContourBoss: $('addContourBoss'), addContourCut: $('addContourCut'),
    stockElementsBlock: $('stockElementsBlock'), stockElements: $('stockElements'), addBoss: $('addBoss'), addCutout: $('addCutout'),
    wcs: $('wcs'), oxy: $('oxy'), oz: $('oz'), zShift: $('zShift'),
    ops: $('ops'), opsPlay: $('opsPlay'), opsMotion: $('opsMotion'), addHole: $('addHole'), addThread: $('addThread'), addPocket: $('addPocket'),
    addFace: $('addFace'), addSlot: $('addSlot'), addChamferOuter: $('addChamferOuter'), addChamferHole: $('addChamferHole'), addStep: $('addStep'),
    summary: $('summary'), warn: $('warn'), copy: $('copy'),
    exportStep: $('exportStep'),
    cardTools: $('cardTools'), toolsSum: $('toolsSum'), toolsList: $('toolsList'),
    toolsEmpty: $('toolsEmpty'), toolsMagSum: $('toolsMagSum'),
    progNo: $('progNo'), progName: $('progName'),
    cardCam: $('cardCam'), camSum: $('camSum'), material: $('material'), post: $('post'),
    onParallels: $('onParallels'), parallelH: $('parallelH'), parallels: $('parallels'), addParallel: $('addParallel'),
    clamps: $('clamps'), addClamp: $('addClamp'), rigidTap: $('rigidTap'),
    showResult: $('showResult'), resultNote: $('resultNote'),
    camGenerate: $('camGenerate'), camDownload: $('camDownload'), camMsg: $('camMsg'), gcodePreview: $('gcodePreview'),
    camStats: $('camStats'), camLegend: $('camLegend'), replayBox: $('replayBox'),
    replayPlay: $('replayPlay'), replayPrev: $('replayPrev'), replayNext: $('replayNext'),
    replaySpeed: $('replaySpeed'), replayScope: $('replayScope'), replayPos: $('replayPos'),
    replayInfo: $('replayInfo'), replayTool: $('replayTool'),
    preset: $('preset'), clear: $('clear'),
    c3d: $('c3d'), ctop: $('ctop'), view3d: $('view3d'), viewTop: $('viewTop'), tip: $('tip'), faceMenu: $('faceMenu'),
    viewBtn: $('viewBtn'), viewBtnLabel: $('viewBtnLabel'), viewHint2d: $('viewHint2d'),
    sketchBadge: $('sketchBadge'), emptyBadge: $('emptyBadge'),
    empty3d: $('empty3d'), empty2d: $('empty2d'),
    sketchPanel: $('sketchPanel'), sketchTitle: $('sketchTitle'), sketchNote: $('sketchNote'),
    sketchPrismOpts: $('sketchPrismOpts'), sketchRevolveOpts: $('sketchRevolveOpts'),
    sketchH: $('sketchH'), sketchAxis: $('sketchAxis'), sketchMsg: $('sketchMsg'),
    sketchCreate: $('sketchCreate'), sketchUndo: $('sketchUndo'), sketchCancel: $('sketchCancel'),
    sketchTool: $('sketchTool'), sketchSnap: $('sketchSnap'), sketchPoints: $('sketchPoints'), sketchPtsCount: $('sketchPtsCount'),
    sketchZoom: $('sketchZoom'), sketchSide: $('sketchSide'), sketchSideOpts: $('sketchSideOpts'), addSideCut: $('addSideCut'), addSideBoss: $('addSideBoss'), sketchZoomIn: $('sketchZoomIn'), sketchZoomOut: $('sketchZoomOut'), sketchZoomFit: $('sketchZoomFit')
  };
  const shapeTiles = Array.from(document.querySelectorAll('.shape-tiles .tile'));
  const EMPTY_3D = '<div class="es-ico">▦</div><h3>Заготовка ещё не создана</h3><p>Выберите форму в карточке «Заготовка» слева или нарисуйте эскиз — здесь появится объём.</p>';
  const EMPTY_2D = '<div class="es-ico">✎</div><h3>Пока пусто</h3><p>Создайте заготовку: выберите форму слева или нарисуйте контур по эскизу.</p>';
  const SKETCH_3D = '<div class="es-ico">✎</div><h3>Режим эскиза</h3><p>Нарисуйте контур в окне справа (вид сверху). После создания заготовки здесь появится 3D-вид.</p>';
  const view = { az: -55, el: 28, zoom: 1, panX: 0, panY: 0 };
  const VIEW_ORDER = ['top', 'front', 'left'];
  const VIEW_LABELS = { top: 'Вид сверху', front: 'Вид спереди', left: 'Вид слева' };
  const VIEW_HINTS = {
    top: 'X → вправо · Y ↑ вверх · наведи на элемент · двойной клик по грани — меню',
    front: 'Спереди: X → вправо · Z ↑ вверх · пунктир — полости',
    left: 'Слева: Y ← влево · Z ↑ вверх · пунктир — полости'
  };
  const SKETCH_HINT = 'Клик — точка · тащи — двигать · ПКМ/Shift — сдвиг · колесо — масштаб';
  let state = null;
  let viewMode = 'top';
  let topT = null;
  let view3dInfo = null;
  let hover = null;
  let menuHit = null;
  let validation = { warnings: [], opIssues: [], holeIssues: [], elementIssues: [] };
  let plan = { list: [], map: new Map() };
  let summaryCopy = '';
  let camResult = null;
  const sketch = {
    active: false, mode: 'prism', featureKind: null, axis: 'x', points: [], cursor: null,
    selected: null, snap: 1, tool: 'poly', draft: null, plane: null, editId: null
  };
  const sketchDims = window.ZagSketchDims.create({
    getSketch: () => sketch,
    getT: () => sketchT,
    redraw: pointsToo => { if(pointsToo !== false) renderSketchPoints(); syncSketchUI(); redrawSketch(); }
  });
  const sketchView = { zoom: 1, panX: 0, panY: 0 };
  let sketchT = null;
  let sketchDrag = null;
  const round3 = v => Math.round(v * 1000) / 1000;
  function withFixtureShift(fn, all){
    const g0 = state && state.stock ? M.geom(state) : null;
    fn();
    const g1 = state && state.stock ? M.geom(state) : null;
    if(!g0 || !g1) return;
    const dx = round3((g1.x0 + g1.x1 - g0.x0 - g0.x1) / 2);
    const dy = round3((g1.y0 + g1.y1 - g0.y0 - g0.y1) / 2);
    const dzTop = round3(g1.z1 - g0.z1);
    if(all !== false && window.ZagSetups) window.ZagSetups.shiftGeometry(state, dx, dy, dzTop);
    if(state.fixture){
      (state.fixture.parallels || []).forEach(p => { p.x = round3(p.x + dx); p.y = round3(p.y + dy); });
      (state.fixture.clamps || []).forEach(c => { c.x = round3(c.x + dx); c.y = round3(c.y + dy); c.zTop = round3(c.zTop + dzTop); });
    }
  }
  const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const replayCtl = window.ZagReplay.create({
    els, getCam: () => camResult, redraw: () => drawAll()
  });
  const projects = window.ZagProjects.create({
    getState: () => state,
    applyState: next => applyState(next),
    onStepChange: step => { if(!state) return; if(els.projectOverview && !els.projectOverview.classList.contains('hidden')) showEditorScreen(); if(step === 'machining') refresh(); else drawAll(); },
    onProjectOpen: () => showProjectOverview(),
    onProjectsOpen: () => showProjectsScreen()
  });
  const fixtureUi = window.ZagFixtureUI.create({
    getState: () => state,
    refresh: () => refresh(),
    getTopT: () => topT
  });
  function renderFixture(){ fixtureUi.render(state); }
  function renderFixtureLists(){ fixtureUi.renderLists(state); }
  /* ---------- состояние ---------- */
  function loadState(){
    try{
      const raw = localStorage.getItem(KEY);
      if(raw){
        const o = JSON.parse(raw);
        if(o && typeof o === 'object') return window.ZagSetups ? window.ZagSetups.normalize(o) : M.normalize(o);
      }
    }catch(_){}
    return M.emptyState();
  }
  function saveLocal(){
    try{ if(window.ZagSetups) window.ZagSetups.sync(state); localStorage.setItem(KEY, JSON.stringify(state)); projects.sync(state); }catch(_){}
  }
  /* ---------- подписи и поля ---------- */
  /* ---------- инструменты из магазина станка ---------- */
  function magArray(){
    if(!Array.isArray(state.magazine)) state.magazine = Array(M.MAG_SLOTS).fill(null);
    while(state.magazine.length < M.MAG_SLOTS) state.magazine.push(null);
    if(state.magazine.length > M.MAG_SLOTS) state.magazine.length = M.MAG_SLOTS;
    return state.magazine;
  }
  function magFreeSlot(){
    const mag = magArray();
    for(let i = mag.length - 1; i >= 0; i--) if(!mag[i]) return i;
    return -1;
  }
  function magEnsureKey(key){
    if(!key) return -1;
    const mag = magArray();
    let idx = mag.indexOf(key);
    if(idx >= 0) return idx;
    idx = magFreeSlot();
    if(idx < 0) return -1;
    mag[idx] = key;
    return idx;
  }
  function magToolList(type){
    const kinds = T.kindsFor(type);
    const p = M.toolPlan(state);
    const out = [];
    magArray().forEach((key, idx) => {
      if(!key) return;
      const info = M.toolByKey(state, key, p);
      if(info && kinds.includes(info.kind)) out.push({ slot: idx + 1, key, info, entry: p.map.get(key) || null });
    });
    return out;
  }
  function magApplyKey(op, key){
    const info = M.toolByKey(state, key);
    if(!info) return false;
    if(info.id === 'custom'){ op.toolId = 'custom'; op.toolD = info.d; }
    else { op.toolId = info.id; if(op.type === 'hole' || op.type === 'thread') op.toolD = info.d; }
    return true;
  }
  function ensureOpToolInMagazine(op){
    if(!op) return false;
    const t = M.toolFor(op, state.tools);
    return magEnsureKey(t.key) >= 0;
  }
  function toolOptions(type, op){
    const selectedId = op.toolId;
    const list = magToolList(type);
    const pieces = [];
    let matched = false;
    list.forEach(({ slot, key, info, entry }) => {
      const isSel = info.id === selectedId && (info.id !== 'custom' || Math.abs(info.d - (Number(op.toolD) || 0)) < 0.02);
      if(isSel) matched = true;
      const tn = entry ? 'T' + entry.tno + ' · ' : '';
      pieces.push(`<option value="${esc(info.id === 'custom' ? 'custom' : info.id)}" data-magkey="${esc(key)}"${isSel ? ' selected' : ''}>Ячейка ${slot} · ${tn}${esc(info.name)}${info.code ? ' · ' + esc(info.code) : ''}</option>`);
    });
    if(!list.length) pieces.push('<option value="" disabled>В магазине нет подходящего инструмента</option>');
    if(!matched && selectedId){
      const t = M.toolFor(op, state.tools);
      pieces.push(`<option value="${esc(selectedId)}" data-magkey="" selected>⚠ не в магазине: ${esc(t.name)} — добавьте в «Магазин станка»</option>`);
    }
    pieces.push(`<option value="custom"${selectedId === 'custom' && !matched ? ' selected' : ''}>Свой инструмент по диаметру…</option>`);
    return pieces.join('');
  }
  function fillOriginOptions(){
    if(!state.stock){ els.oxy.innerHTML = ''; return; }
    const shape = state.stock.shape;
    const labels = M.ORIGIN_LABELS[shape] || M.ORIGIN_LABELS.box;
    const keys = shape === 'cyl' ? M.CYL_ORIGINS
      : shape === 'hex' ? M.HEX_ORIGINS
      : shape === 'prism' ? M.PRISM_ORIGINS
      : shape === 'revolve' ? M.REVOLVE_ORIGINS
      : M.BOX_ORIGINS;
    els.oxy.innerHTML = keys.map(k => `<option value="${k}">${esc(labels[k])}</option>`).join('');
    els.oxy.value = state.origin.xy;
  }
  function syncOriginZ(){
    const shape = state.stock ? state.stock.shape : null;
    if(shape === 'revolve'){
      els.oz.innerHTML = '<option value="axis">Ось вращения (Z=0)</option>';
      els.oz.value = 'axis';
    } else {
      els.oz.innerHTML = '<option value="top">Верхняя грань заготовки (Z=0 сверху)</option><option value="bottom">Низ заготовки / стол (Z=0 снизу)</option>';
      els.oz.value = state.origin.z === 'bottom' ? 'bottom' : 'top';
    }
    els.oz.disabled = !shape;
  }
  function stockLabel(){
    if(!state.stock) return 'не создана';
    const st = state.stock;
    if(st.shape === 'cyl') return `Цилиндр Ø${M.fmt(st.dia)}×${M.fmt(st.z)}`;
    if(st.shape === 'hex') return `Шестигранник S${M.fmt(st.s)}×${M.fmt(st.z)}`;
    if(st.shape === 'prism') return `Вытяжка · H${M.fmt(st.z)} · ${st.points.length} точек`;
    if(st.shape === 'revolve'){
      const g = M.geom(state);
      return `Вращение (${st.axis.toUpperCase()}) · R${M.fmt(g ? g.Rmax : 0)}`;
    }
    return `Брусок ${M.fmt(st.x)}×${M.fmt(st.y)}×${M.fmt(st.z)}${st.c > 0 ? ', C' + M.fmt(st.c) : (st.r > 0 ? ', R' + M.fmt(st.r) : '')}`;
  }
  function shapeNoteText(shape){
    if(shape === 'cyl') return 'Цилиндр: диаметр Ø и высота Z. Ноль можно поставить в центр (ось) или на левый край.';
    if(shape === 'hex') return 'Шестигранник: размер под ключ S (между гранями) и высота Z.';
    if(shape === 'prism') return 'Вытяжка по эскизу: контур из вида сверху вытянут на высоту Z. Эскиз можно перерисовать.';
    if(shape === 'revolve') return 'Тело вращения: контур из вида сверху вращается вокруг оси X или Y на 360°. Z=0 на оси вращения.';
    if(shape === 'box') return 'R — скругление наружных рёбер бруска, C — фаска 45° на тех же рёбрах (в дереве ниже, одно из двух).';
    return 'Выберите форму заготовки или создайте её по эскизу.';
  }
  function syncUI(){
    const has = !!state.stock;
    if(has){
      const st = state.stock;
      if(st.shape === 'revolve'){ if(state.origin.z !== 'axis') state.origin.z = 'axis'; }
      else if(state.origin.z !== 'top' && state.origin.z !== 'bottom') state.origin.z = 'top';
    }
    els.startHint.classList.toggle('hidden', has || sketch.active);
    els.stockSum.textContent = stockLabel();
    if(els.treeBaseLabel) els.treeBaseLabel.textContent = stockLabel();
    els.opsSum.textContent = `операций: ${state.ops ? state.ops.length : 0}`;
    els.cardFixture.classList.toggle('hidden', !has);
    els.cardCoords.classList.toggle('hidden', !has);
    els.cardTools.classList.toggle('hidden', !has);
    els.cardOps.classList.toggle('hidden', !has);
    els.cardCam.classList.toggle('hidden', !has);
    els.cardSummary.classList.toggle('hidden', !has);
    els.stockNormal.classList.toggle('hidden', sketch.active);
    els.sketchPanel.classList.toggle('hidden', !sketch.active);
    els.viewTop.classList.toggle('sketching', sketch.active);
    els.clear.disabled = !has;
    els.view3d.classList.toggle('sketching', sketch.active);
    if(has){
      const st = state.stock;
      shapeTiles.forEach(btn => {
        btn.setAttribute('aria-pressed', btn.dataset.shape === st.shape ? 'true' : 'false');
      });
      els.boxFields.classList.toggle('hidden', st.shape !== 'box');
      els.cylFields.classList.toggle('hidden', st.shape !== 'cyl');
      els.hexFields.classList.toggle('hidden', st.shape !== 'hex');
      els.prismFields.classList.toggle('hidden', st.shape !== 'prism');
      els.revolveFields.classList.toggle('hidden', st.shape !== 'revolve');
      if(els.treeEdges) els.treeEdges.classList.toggle('hidden', st.shape !== 'box');
      if(els.treeFillet && document.activeElement !== els.treeFillet) els.treeFillet.value = st.r || 0;
      if(els.treeChamfer && document.activeElement !== els.treeChamfer) els.treeChamfer.value = st.c || 0;
      els.sx.value = st.x; els.sy.value = st.y; els.sz.value = st.z;
      els.sdia.value = st.dia; els.shz.value = st.z;
      els.ss.value = st.s; els.shzHex.value = st.z;
      els.prismH.value = st.z;
      els.prismPts.value = String(st.points.length);
      if(st.shape === 'revolve'){
        const g = M.geom(state);
        els.revolveAxis.value = (st.axis || 'x').toUpperCase();
        els.revolveR.value = g ? M.fmt(g.Rmax) : '0';
      }
      els.stockHolesBlock.classList.remove('hidden');
      els.stockElementsBlock.classList.remove('hidden');
      els.removeStockWrap.classList.remove('hidden');
      els.shapeNote.textContent = shapeNoteText(st.shape);
      fillOriginOptions();
      syncOriginZ();
      els.wcs.value = state.wcs || 'G54';
      if(els.zShift) els.zShift.value = state.origin.zShift != null ? state.origin.zShift : 0;
      els.material.value = state.material || 'steel3';
      els.post.value = state.post || 'fanuc-0i-mf';
      if(els.progNo) els.progNo.value = state.programNo != null ? state.programNo : 1;
      if(els.progName) els.progName.value = state.programName != null ? state.programName : 'ZAGOTOVKA 3D';
      els.onParallels.checked = state.fixture.type !== 'vise' && !!state.fixture.onParallels;
      els.parallelH.value = state.fixture.parallelH;
      els.parallelH.disabled = !(state.fixture.type !== 'vise' && state.fixture.onParallels);
      if(els.rigidTap) els.rigidTap.checked = !!(state.machine && state.machine.tapRigid === true);
      renderFixtureLists();
      renderMachineLimits();
      const mat = window.ZagCam.getMaterial(state.material);
      els.camSum.textContent = `${mat.name} · Fanuc`;
    } else {
      shapeTiles.forEach(btn => btn.setAttribute('aria-pressed', 'false'));
      ['boxFields', 'cylFields', 'hexFields', 'prismFields', 'revolveFields'].forEach(k => els[k].classList.add('hidden'));
      els.stockHolesBlock.classList.add('hidden');
      els.stockElementsBlock.classList.add('hidden');
      els.removeStockWrap.classList.add('hidden');
      els.shapeNote.textContent = shapeNoteText(null);
      els.oxy.innerHTML = '';
      els.oz.innerHTML = '';
      els.oz.disabled = true;
    }
    renderFixture();
    if(window.ZagSetups) window.ZagSetups.renderUI(state);
    if(window.ZagFaceTools) window.ZagFaceTools.refresh();
    if(sketch.active){
      els.cardStock.classList.add('open');
      const head = els.cardStock.querySelector('.acc-head');
      if(head) head.setAttribute('aria-expanded', 'true');
    }
  }
  function validFieldValue(op, k, v){
    if(!isFinite(v)) return false;
    const MAX = M.MAX_COORD;
    if(k === 's' || k === 'f') return v > 0 && v <= 10000000;
    if(k === 'ap') return v > 0 && v <= MAX;
    if(k === 'passes') return v >= 1 && v <= 1000;
    if(k === 'x' || k === 'y') return v >= -MAX && v <= MAX;
    if(k === 'r') return v >= 0 && v <= MAX;
    if(k === 'stepover') return v > 0 && v <= 1;
    if(k === 'through' || k === 'finish') return true;
    if(k === 'depth'){
      if(op.type === 'hole' || op.type === 'thread') return v >= 0 && v <= MAX;
      return v > 0 && v <= MAX;
    }
    if(k === 'd' || k === 'edgeD' || k === 'pilotD' || k === 'stepD' || k === 'w' || k === 'h' || k === 'toolD') return v >= 0.1 && v <= MAX;
    if(k === 'finishAllowance') return v >= 0.01 && v <= MAX;
    if(k === 'size' || k === 'radius') return v > 0 && v <= MAX;
    if(k === 'angle') return v >= 0 && v <= 180;
    return false;
  }
  /* ---------- готовые отверстия заготовки ---------- */
  function renderStockHoles(){
    els.stockHoles.innerHTML = '';
    if(!state.stock) return;
    const holes = state.stock.holes;
    if(!holes.length){
      const d = document.createElement('div');
      d.className = 'note';
      d.textContent = 'Готовых отверстий нет — заготовка сплошная.';
      els.stockHoles.appendChild(d);
      return;
    }
    holes.forEach((h, j) => {
      const card = document.createElement('div');
      card.className = 'op-card sh-card';
      card.dataset.i = j;
      card.innerHTML = `
        <div class="op-head">
          <span class="op-no">Г${j + 1}</span>
          <span class="op-name">Готовое отверстие</span>
          <span class="op-type">часть заготовки</span>
          <button class="icon-btn move" type="button" data-hup title="Выше" aria-label="Переместить отверстие Г${j + 1} выше"${j === 0 ? ' disabled' : ''}>↑</button>
          <button class="icon-btn move" type="button" data-hdown title="Ниже" aria-label="Переместить отверстие Г${j + 1} ниже"${j === holes.length - 1 ? ' disabled' : ''}>↓</button>
          <button class="icon-btn" data-del title="Удалить готовое отверстие" aria-label="Удалить готовое отверстие Г${j + 1}">✕</button>
        </div>
        <div class="grid4">
          <div class="fld"><label>X</label><input data-k="x" type="number" step="1" value="${h.x}" aria-label="X готового отверстия Г${j + 1}"></div>
          <div class="fld"><label>Y</label><input data-k="y" type="number" step="1" value="${h.y}" aria-label="Y готового отверстия Г${j + 1}"></div>
          <div class="fld"><label>Ø</label><input data-k="d" type="number" min="0.1" step="0.5" value="${h.d}" aria-label="Диаметр готового отверстия Г${j + 1}"></div>
          <div class="fld"><label>Глуб.</label><input data-k="depth" type="number" min="0" step="0.5" value="${h.depth}" aria-label="Глубина готового отверстия Г${j + 1}"${h.through ? ' disabled' : ''}></div>
        </div>
        <label class="chk"><input type="checkbox" data-k="through"${h.through ? ' checked' : ''}> Сквозное</label>
        <div class="hole-steps">
          <div class="hole-steps-head"><span>Ступени сверху вниз</span><button class="mini" type="button" data-add-step>+ Ступень</button></div>
          <div class="hole-steps-list"></div>
          <div class="tune-hint">Цилиндрические ступени (цековки) от верхней грани: верхняя — самая большая по Ø, глубже — меньше; глубина ступени считается от верха заготовки.</div>
        </div>`;
      if(!Array.isArray(h.steps)) h.steps = [];
      const listEl = card.querySelector('.hole-steps-list');
      const renderSteps = () => {
        listEl.innerHTML = '';
        if(!h.steps.length){
          const em = document.createElement('div');
          em.className = 'hole-steps-empty';
          em.textContent = 'Ступеней нет — простое отверстие.';
          listEl.appendChild(em);
          return;
        }
        h.steps.forEach((st, k) => {
          const row = document.createElement('div');
          row.className = 'hole-step-row';
          row.innerHTML = `
            <div class="fld"><label>Ø ступени ${k + 1}, мм</label><input data-sk="d" type="number" min="0.1" step="0.5" value="${st.d}" aria-label="Диаметр ступени ${k + 1} отверстия Г${j + 1}"></div>
            <div class="fld"><label>Глуб. ${k + 1}, мм</label><input data-sk="depth" type="number" min="0" step="0.5" value="${st.depth}" aria-label="Глубина ступени ${k + 1} отверстия Г${j + 1}"></div>
            <button class="icon-btn" type="button" data-sdel title="Удалить ступень" aria-label="Удалить ступень ${k + 1} отверстия Г${j + 1}">✕</button>`;
          row.querySelector('[data-sdel]').addEventListener('click', () => {
            h.steps.splice(k, 1);
            renderSteps();
            refresh();
          });
          row.querySelectorAll('[data-sk]').forEach(inp => {
            const key = inp.dataset.sk;
            const okVal = v => isFinite(v) && (key === 'd' ? v >= 0.1 : v >= 0) && v <= M.MAX_COORD;
            inp.addEventListener('input', () => {
              const v = parseFloat(inp.value.replace(',', '.'));
              if(okVal(v)){ st[key] = v; refresh(); }
            });
            inp.addEventListener('blur', () => {
              const v = parseFloat(inp.value.replace(',', '.'));
              if(inp.value.trim() === '' || !okVal(v)) inp.value = st[key];
            });
          });
          listEl.appendChild(row);
        });
      };
      renderSteps();
      card.querySelector('[data-add-step]').addEventListener('click', () => {
        const g = M.geom(state);
        const H = g.z1 - g.z0;
        const totalDepth = h.through ? H : Math.min(H, Math.max(0, h.depth));
        const last = h.steps[h.steps.length - 1];
        const lastDepth = last ? last.depth : 0;
        const lastD = last ? last.d : h.d;
        const nd = last ? Math.max(h.d + 0.5, Math.round((lastD - 3) * 2) / 2) : Math.max(h.d + 4, Math.round((h.d + 4) * 2) / 2);
        let ndep = Math.min(totalDepth - 0.2, lastDepth + 2);
        if(!(ndep > lastDepth + 0.05)) ndep = lastDepth + Math.max(0.2, Math.min(1, (totalDepth - lastDepth) / 2));
        ndep = Math.round(Math.max(0.2, ndep) * 10) / 10;
        h.steps.push({ d: nd, depth: ndep });
        renderSteps();
        renderOps();
        refresh();
      });
      const moveHole = dir => {
        const k = j + dir;
        if(k < 0 || k >= state.stock.holes.length) return;
        const tmp = state.stock.holes[j]; state.stock.holes[j] = state.stock.holes[k]; state.stock.holes[k] = tmp;
        remapHoleRefsForStockMove(j, k);
        hover = null; renderStockHoles(); renderOps(); refresh();
      };
      card.querySelector('[data-hup]').addEventListener('click', () => moveHole(-1));
      card.querySelector('[data-hdown]').addEventListener('click', () => moveHole(1));
      card.querySelector('[data-del]').addEventListener('click', () => {
        state.stock.holes.splice(j, 1);
        remapHoleRefsForStockDelete(j);
        hover = null;
        renderStockHoles();
        renderOps();
        refresh();
      });
      card.querySelectorAll('[data-k]').forEach(inp => {
        const k = inp.dataset.k;
        const evt = inp.type === 'checkbox' ? 'change' : 'input';
        inp.addEventListener(evt, () => {
          if(k === 'through'){
            h.through = inp.checked;
            const dInp = card.querySelector('[data-k="depth"]');
            if(dInp) dInp.disabled = h.through;
          } else {
            const v = parseFloat(inp.value.replace(',', '.'));
            if(validFieldValue({ type: 'hole' }, k, v)) h[k] = v;
          }
          refresh();
        });
        if(inp.type !== 'checkbox'){
          inp.addEventListener('blur', () => {
            const v = parseFloat(inp.value.replace(',', '.'));
            if(inp.value.trim() === '' || !validFieldValue({ type: 'hole' }, k, v)){
              inp.value = h[k];
            }
          });
        }
      });
      els.stockHoles.appendChild(card);
    });
  }
  /* ---------- элементы заготовки: выступы и вырезы ---------- */
  function renderStockElements(){
    if(window.ZagSideFeatures) window.ZagSideFeatures.render(state);
    els.stockElements.innerHTML = '';
    if(!state.stock) return;
    state.stock.elements = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    const list = state.stock.elements;
    const isRev = state.stock.shape === 'revolve';
    [els.addBoss, els.addCutout, els.addContourBoss, els.addContourCut].forEach(b => { if(b) b.disabled = isRev; });
    if(!list.length){
      const d = document.createElement('div');
      d.className = 'note';
      d.textContent = isRev
        ? 'Для тела вращения элементы заготовки недоступны (верх не плоский).'
        : 'Элементов нет: заготовка сплошная по контуру. Двойной клик по верхней грани на 3D-виде или виде сверху добавит выступ/вырез или обработку.';
      els.stockElements.appendChild(d);
      return;
    }
    const okVal = (k, v) => {
      if(!isFinite(v)) return false;
      if(k === 'x' || k === 'y') return v >= -M.MAX_COORD && v <= M.MAX_COORD;
      if(k === 'depth') return v > 0 && v <= M.MAX_COORD;
      if(k === 'r') return v >= 0 && v <= M.MAX_COORD;
      if(k === 'd' || k === 'w' || k === 'h') return v >= 0.1 && v <= M.MAX_COORD;
      return false;
    };
    list.forEach((el, i) => {
      const label = M.elementLabel(list, i);
      const isBoss = el.kind === 'boss';
      const card = document.createElement('div');
      card.className = 'op-card sh-card el-card' + (isBoss ? '' : ' cut-el') + (el.disabled ? ' off' : '');
      card.dataset.i = i;
      const dims = el.shape === 'cyl'
        ? `<div class="fld"><label>Ø, мм</label><input data-k="d" type="number" min="0.1" step="0.5" value="${el.d}" aria-label="Диаметр ${esc(label)}"></div>`
        : el.shape === 'prism'
          ? `<div class="fld" style="grid-column:1/-1"><label>Контур: X,Y; X,Y; …</label><textarea class="el-points" data-k="points" aria-label="Точки контура ${esc(label)}">${esc((el.points || []).map(p => `${p.x}, ${p.y}`).join('; '))}</textarea></div>`
          : `<div class="fld"><label>Ш, мм</label><input data-k="w" type="number" min="0.1" step="0.5" value="${el.w}" aria-label="Ширина ${esc(label)}"></div>
           <div class="fld"><label>Дл, мм</label><input data-k="h" type="number" min="0.1" step="0.5" value="${el.h}" aria-label="Длина ${esc(label)}"></div>
           <div class="fld"><label>R угла</label><input data-k="r" type="number" min="0" step="0.5" value="${el.r || 0}" aria-label="Скругление ${esc(label)}"></div>`;
      card.innerHTML = `
        <div class="op-head">
          <span class="op-no">${esc(label)}</span>
          <span class="op-name">${isBoss ? 'Выступ' : 'Вырез'}</span>
          <span class="op-type">выдавливание</span>
          <button class="icon-btn move" type="button" data-eup title="Выше" aria-label="Переместить элемент ${esc(label)} выше"${i === 0 ? ' disabled' : ''}>↑</button>
          <button class="icon-btn move" type="button" data-edown title="Ниже" aria-label="Переместить элемент ${esc(label)} ниже"${i === list.length - 1 ? ' disabled' : ''}>↓</button>
          <button class="icon-btn tree-eye" type="button" data-etoggle title="${el.disabled ? 'Включить элемент' : 'Выключить элемент'}" aria-label="${el.disabled ? 'Включить' : 'Выключить'} элемент ${esc(label)}">${el.disabled ? '○' : '●'}</button>
          <button class="icon-btn" data-del title="Удалить ${isBoss ? 'выступ' : 'вырез'}" aria-label="Удалить элемент ${esc(label)}">✕</button>
        </div>
        <div class="grid4">
          <div class="fld"><label>X</label><input data-k="x" type="number" step="1" value="${el.x}" aria-label="X элемента ${esc(label)}"></div>
          <div class="fld"><label>Y</label><input data-k="y" type="number" step="1" value="${el.y}" aria-label="Y элемента ${esc(label)}"></div>
          <div class="fld"><label>${isBoss ? 'Выс.' : 'Глуб.'}</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${el.depth}"${el.kind === 'cut' && el.through ? ' disabled' : ''} aria-label="Глубина элемента ${esc(label)}"></div>
          <div class="fld"><label>Форма</label><select data-k="shape" aria-label="Форма элемента ${esc(label)}">
            <option value="cyl"${el.shape === 'cyl' ? ' selected' : ''}>Цилиндр</option>
            <option value="box"${el.shape === 'box' ? ' selected' : ''}>Брусок</option>
            <option value="prism"${el.shape === 'prism' ? ' selected' : ''}>Контур</option>
          </select></div>
        </div>
        <div class="el-dims">${dims}</div>
        ${isBoss ? '' : `<label class="chk"><input type="checkbox" data-k="through"${el.through ? ' checked' : ''}> Сквозной (на всю высоту)</label>`}
        <div class="tune-hint">${isBoss ? 'Выступ поднят над верхней гранью на высоту; безопасная высота быстрых ходов учитывает его.' : 'Вырез уходит вниз от верхней грани; обработка, попадающая на выступ, блокируется проверкой.'}</div>`;
      const moveEl = dir => {
        const k = i + dir;
        if(k < 0 || k >= list.length) return;
        const tmp = state.stock.elements[i]; state.stock.elements[i] = state.stock.elements[k]; state.stock.elements[k] = tmp;
        hover = null; renderStockElements(); refresh();
      };
      card.querySelector('[data-eup]').addEventListener('click', () => moveEl(-1));
      card.querySelector('[data-edown]').addEventListener('click', () => moveEl(1));
      card.querySelector('[data-etoggle]').addEventListener('click', () => {
        if(el.disabled) delete el.disabled; else el.disabled = true;
        hover = null; renderStockElements(); refresh();
      });
      card.querySelector('[data-del]').addEventListener('click', () => {
        state.stock.elements.splice(i, 1);
        hover = null;
        renderStockElements();
        refresh();
      });
      const shapeSel = card.querySelector('[data-k="shape"]');
      shapeSel.addEventListener('change', () => {
        const ns = shapeSel.value === 'box' ? 'box' : (shapeSel.value === 'prism' ? 'prism' : 'cyl');
        if(ns === el.shape) return;
        const fp = M.elementFootprint(el, 24);
        const xs = fp.map(p => p.x), ys = fp.map(p => p.y);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if(ns === 'prism'){
          el.shape = 'prism';
          el.points = fp.map(p => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
          delete el.d; delete el.w; delete el.h; delete el.r;
        } else if(ns === 'cyl'){
          el.shape = 'cyl';
          el.d = Math.min(x1 - x0, y1 - y0);
          delete el.w; delete el.h; delete el.r; delete el.points;
        } else {
          el.shape = 'box';
          el.w = x1 - x0; el.h = y1 - y0; el.r = el.r || 0;
          delete el.d; delete el.points;
        }
        renderStockElements();
        refresh();
      });
      card.querySelectorAll('[data-k]').forEach(inp => {
        const k = inp.dataset.k;
        if(k === 'shape') return;
        if(k === 'points'){
          inp.addEventListener('change', () => {
            const pts = inp.value.split(/[;\n]+/).map(x => x.trim()).filter(Boolean).map(x => {
              const m = x.match(/^(-?\d+(?:[.,]\d+)?)\s*[, ]\s*(-?\d+(?:[.,]\d+)?)$/);
              return m ? { x: parseFloat(m[1].replace(',', '.')), y: parseFloat(m[2].replace(',', '.')) } : null;
            }).filter(p => p && isFinite(p.x) && isFinite(p.y) && Math.abs(p.x) <= M.MAX_COORD && Math.abs(p.y) <= M.MAX_COORD);
            if(pts.length >= 3){ el.points = pts; refresh(); }
            else inp.value = (el.points || []).map(p => `${p.x}, ${p.y}`).join('; ');
          });
          return;
        }
        if(inp.type === 'checkbox'){
          inp.addEventListener('change', () => {
            el.through = inp.checked;
            const dInp = card.querySelector('[data-k="depth"]');
            if(dInp) dInp.disabled = el.through;
            refresh();
          });
          return;
        }
        inp.addEventListener('input', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          if(okVal(k, v)){ el[k] = v; refresh(); }
        });
        inp.addEventListener('blur', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          if(inp.value.trim() === '' || !okVal(k, v)) inp.value = String(el[k] == null ? '' : el[k]);
        });
      });
      els.stockElements.appendChild(card);
    });
  }
  /* ---------- отверстия-источники для фасок и ступеней ---------- */
  function remapHoleRefsForOpDelete(delIdx){
    (state.ops || []).forEach(o => {
      if(!o || !o.holeRef || o.holeRef.kind !== 'op') return;
      if(o.holeRef.index === delIdx) o.holeRef = null;
      else if(o.holeRef.index > delIdx) o.holeRef.index--;
    });
  }
  function remapHoleRefsForOpMove(i, j){
    (state.ops || []).forEach(o => {
      if(!o || !o.holeRef || o.holeRef.kind !== 'op') return;
      if(o.holeRef.index === i) o.holeRef.index = j;
      else if(o.holeRef.index === j) o.holeRef.index = i;
    });
  }
  function remapHoleRefsForStockMove(i, j){
    (state.ops || []).forEach(o => {
      if(!o || !o.holeRef || o.holeRef.kind !== 'stock') return;
      if(o.holeRef.index === i) o.holeRef.index = j;
      else if(o.holeRef.index === j) o.holeRef.index = i;
    });
  }
  function remapHoleRefsForStockDelete(delIdx){
    (state.ops || []).forEach(o => {
      if(!o || !o.holeRef || o.holeRef.kind !== 'stock') return;
      if(o.holeRef.index === delIdx) o.holeRef = null;
      else if(o.holeRef.index > delIdx) o.holeRef.index--;
    });
  }
  /* Список отверстий-источников: готовые отверстия заготовки + подходящие предыдущие операции. */
  function availableHoleSources(opType, forOpIndex){
    const list = [];
    if(!state || !state.stock) return list;
    const stockHoles = Array.isArray(state.stock.holes) ? state.stock.holes : [];
    stockHoles.forEach((h, j) => {
      if(!h) return;
      const topD = M.stockHoleTopD(h);
      const steps = Array.isArray(h.steps) ? h.steps : [];
      const desc = steps.length ? `ступень Ø${M.fmt(topD)} / отв. Ø${M.fmt(h.d)}` : `Ø${M.fmt(h.d)}`;
      list.push({
        ref: { kind: 'stock', index: j }, x: h.x, y: h.y, topD, baseD: h.d,
        label: `Г${j + 1} · ${desc} · X ${M.fmt(h.x)} Y ${M.fmt(h.y)}`
      });
    });
    state.ops.forEach((o, i) => {
      if(!o || i === forOpIndex) return;
      const eligible = o.type === 'hole' || (opType === 'chamfer_hole' && o.type === 'thread');
      if(!eligible) return;
      if(forOpIndex != null && i > forOpIndex) return;
      list.push({
        ref: { kind: 'op', index: i }, x: o.x, y: o.y, topD: o.d, baseD: o.d,
        label: `Оп ${i + 1} · ${o.type === 'thread' ? 'резьба' : 'сверление'} Ø${M.fmt(o.d)} · X ${M.fmt(o.x)} Y ${M.fmt(o.y)}`
      });
    });
    return list;
  }
  function holeRefSelectHTML(op, i){
    const list = availableHoleSources(op.type, i);
    const cur = op.holeRef ? `${op.holeRef.kind}:${op.holeRef.index}` : '';
    let curValid = !cur;
    if(cur){
      const src = M.holeSourceInfo(state, op.holeRef);
      if(src){
        curValid = true;
        if(!list.some(s => `${s.ref.kind}:${s.ref.index}` === cur)){
          list.push({
            ref: op.holeRef, x: src.x, y: src.y, topD: src.topD, baseD: src.baseD,
            label: `${src.label} · X ${M.fmt(src.x)} Y ${M.fmt(src.y)} (позже в программе)`
          });
        }
      }
    }
    let html = `<option value=""${!curValid || cur === '' ? ' selected' : ''}>Вручную (координаты ниже)</option>`;
    list.forEach(s => {
      const v = `${s.ref.kind}:${s.ref.index}`;
      html += `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(s.label)}</option>`;
    });
    return { html };
  }
  function pickChamferTool(edgeD){
    const maxD = edgeD - 1;
    if(maxD >= 9.999) return { toolId: 'mill-10', toolD: 10 };
    const cat = T.listFor('pocket').filter(t => t.d <= maxD + 1e-9).sort((a, b) => b.d - a.d);
    if(cat.length) return { toolId: cat[0].id, toolD: cat[0].d };
    const d = Math.max(0.5, Math.floor(maxD * 2) / 2);
    return { toolId: 'custom', toolD: Math.min(d, Math.max(0.5, edgeD - 0.5)) };
  }
  function pickStepTool(pilotD, stepD){
    const maxD = Math.min(pilotD - 1, stepD - 0.5);
    const cat = T.listFor('pocket').filter(t => t.d <= maxD + 1e-9).sort((a, b) => b.d - a.d);
    if(cat.length) return { toolId: cat[0].id, toolD: cat[0].d };
    const d = Math.max(0.5, Math.floor(Math.max(0.5, maxD) * 2) / 2);
    return { toolId: 'custom', toolD: Math.min(d, Math.max(0.5, stepD - 0.5)) };
  }
  /* ---------- операции обработки ---------- */
  function opHeadHTML(i, name, tag){
    return `
      <div class="op-head">
        <span class="op-no">${i + 1}</span>
        <span class="op-dot" aria-hidden="true"></span>
        <span class="op-name">${name}</span>
        <span class="op-type">${tag}</span>
        <span class="tbadge">T?</span>
        <button class="icon-btn move" type="button" data-up title="Выше в программе" aria-label="Переместить операцию ${i + 1} выше"${i === 0 ? ' disabled' : ''}>↑</button>
        <button class="icon-btn move" type="button" data-down title="Ниже в программе" aria-label="Переместить операцию ${i + 1} ниже"${i === state.ops.length - 1 ? ' disabled' : ''}>↓</button>
        <button class="icon-btn" type="button" data-del title="Удалить операцию" aria-label="Удалить операцию ${i + 1}">✕</button>
      </div>`;
  }
  function toolRowHTML(type, label, op, i){
    return `
      <div class="toolrow">
        <div class="fld"><label>${label}</label><select data-k="toolId" aria-label="${label} для операции ${i + 1}">${toolOptions(type, op)}</select></div>
        ${op.toolId === 'custom' ? `<div class="fld tool-custom"><label>Ø инстр.</label><input data-k="toolD" type="number" min="0.1" step="0.5" value="${op.toolD}" aria-label="Диаметр своего инструмента для операции ${i + 1}"></div>` : ''}
      </div>
      <div class="tool-meta"></div>`;
  }
  function tuneHTML(op){
    const f = [];
    f.push(`<div class="fld"><label>S, об/мин</label><input data-k="s" type="number" min="1" step="10" value="${op.s ?? ''}" placeholder="авто" aria-label="Обороты S"></div>`);
    if(op.type !== 'thread'){
      f.push(`<div class="fld"><label>F, мм/мин</label><input data-k="f" type="number" min="1" step="10" value="${op.f ?? ''}" placeholder="авто" aria-label="Подача F"></div>`);
    }
    if(['hole', 'pocket', 'slot', 'face', 'step'].includes(op.type)){
      f.push(`<div class="fld"><label>${op.type === 'hole' ? 'Q (шаг), мм' : 'Глуб./проход'}</label><input data-k="ap" type="number" min="0.1" step="0.5" value="${op.ap ?? ''}" placeholder="авто" aria-label="Глубина за проход или шаг Q"></div>`);
    }
    if(['pocket', 'slot', 'face', 'step'].includes(op.type)){
      f.push(`<div class="fld"><label>Проходов</label><input data-k="passes" type="number" min="1" step="1" value="${op.passes ?? ''}" placeholder="авто" aria-label="Число проходов"></div>`);
    }
    return `<details class="tune"><summary>Режимы и проходы</summary><div class="grid4">${f.join('')}</div><div class="tune-hint"></div></details>`;
  }
  const OPTIONAL_KEYS = ['s', 'f', 'ap', 'passes'];
  function renderOps(){
    els.ops.innerHTML = '';
    if(!state.stock) return;
    if(!state.ops.length){
      const d = document.createElement('div');
      d.className = 'note';
      d.textContent = 'Операций пока нет. Добавьте операцию кнопками выше — инструмент выбирается из магазина станка (24 ячейки).';
      els.ops.appendChild(d);
      return;
    }
    state.ops.forEach((op, i) => {
      const card = document.createElement('div');
      card.className = 'op-card';
      card.dataset.i = i;
      if(op.type === 'hole' || op.type === 'thread'){
        const isThread = op.type === 'thread';
        const typeName = isThread ? 'Резьба' : 'Сверление';
        const typeTag = isThread ? 'метчик' : 'отверстие';
        const toolLabel = isThread ? 'Метчик' : 'Инструмент';
        card.innerHTML = `${opHeadHTML(i, typeName, typeTag)}
          <div class="grid4">
            <div class="fld"><label>X</label><input data-k="x" type="number" step="1" value="${op.x}" aria-label="${isThread ? 'X резьбы' : 'X отверстия'} ${i + 1}"></div>
            <div class="fld"><label>Y</label><input data-k="y" type="number" step="1" value="${op.y}" aria-label="${isThread ? 'Y резьбы' : 'Y отверстия'} ${i + 1}"></div>
            <div class="fld"><label>${isThread ? 'Ø резьбы' : 'Ø отв.'}</label><input data-k="d" type="number" min="0.1" step="0.5" value="${op.d}" aria-label="${isThread ? 'Диаметр резьбы' : 'Диаметр отверстия'} ${i + 1}"></div>
            <div class="fld"><label>Глуб.</label><input data-k="depth" type="number" min="0" step="0.5" value="${op.depth}" aria-label="${isThread ? 'Глубина резьбы' : 'Глубина отверстия'} ${i + 1}"${op.through ? ' disabled' : ''}></div>
          </div>
          <label class="chk"><input type="checkbox" data-k="through"${op.through ? ' checked' : ''}> Сквозное</label>
          ${!isThread ? `<div class="fld" style="margin-top:6px;max-width:340px"><label>Глубина глухого отверстия</label><select data-k="depthMode" aria-label="Способ задания глубины отверстия ${i + 1}"${op.through ? ' disabled' : ''}><option value="cyl"${op.depthMode !== 'tip' ? ' selected' : ''}>по низу диаметра (кончик не считаем)</option><option value="tip"${op.depthMode === 'tip' ? ' selected' : ''}>по кончику сверла</option></select></div>` : ''}
          ${toolRowHTML(op.type, toolLabel, op, i)}
          ${tuneHTML(op)}`;
      } else if(op.type === 'pocket'){
        card.innerHTML = `${opHeadHTML(i, 'Карман', 'фрезеровка')}
          <div class="grid3">
            <div class="fld"><label>X центра</label><input data-k="x" type="number" step="1" value="${op.x}" aria-label="X центра кармана ${i + 1}"></div>
            <div class="fld"><label>Y центра</label><input data-k="y" type="number" step="1" value="${op.y}" aria-label="Y центра кармана ${i + 1}"></div>
            <div class="fld"><label>Глуб.</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${op.depth}" aria-label="Глубина кармана ${i + 1}"></div>
            <div class="fld"><label>Ширина X</label><input data-k="w" type="number" min="0.1" step="1" value="${op.w}" aria-label="Ширина кармана ${i + 1}"></div>
            <div class="fld"><label>Высота Y</label><input data-k="h" type="number" min="0.1" step="1" value="${op.h}" aria-label="Высота кармана ${i + 1}"></div>
            <div class="fld"><label>Скругл. R</label><input data-k="r" type="number" min="0" step="0.5" value="${op.r}" aria-label="Скругление углов кармана ${i + 1}"></div>
          </div>
          ${toolRowHTML('pocket', 'Инструмент', op, i)}
          <div class="op-hint"></div>
          ${tuneHTML(op)}`;
      } else if(op.type === 'face'){
        card.innerHTML = `${opHeadHTML(i, 'Торцевание', 'верхняя грань')}
          <div class="grid2">
            <div class="fld"><label>Глубина, мм</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${op.depth}" aria-label="Глубина торцевания ${i + 1}"></div>
            <div class="fld"><label>Перекрытие (0.1–1)</label><input data-k="stepover" type="number" min="0.1" max="1" step="0.05" value="${op.stepover}" aria-label="Шаг перекрытия ${i + 1}"></div>
          </div>
          <label class="chk"><input type="checkbox" data-k="finish"${op.finish ? ' checked' : ''}> Чистовой проход</label>
          <div class="fld" style="margin-top:6px"><label>Припуск на чистовой, мм</label><input data-k="finishAllowance" type="number" min="0.01" step="0.05" value="${op.finishAllowance}"${op.finish ? '' : ' disabled'} aria-label="Припуск на чистовой проход ${i + 1}"></div>
          ${toolRowHTML('face', 'Фреза', op, i)}
          ${tuneHTML(op)}`;
      } else if(op.type === 'slot'){
        card.innerHTML = `${opHeadHTML(i, 'Паз', 'открытый, вдоль X')}
          <div class="grid2">
            <div class="fld"><label>Y центра паза</label><input data-k="y" type="number" step="1" value="${op.y}" aria-label="Y центра паза ${i + 1}"></div>
            <div class="fld"><label>Глубина, мм</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${op.depth}" aria-label="Глубина паза ${i + 1}"></div>
          </div>
          ${toolRowHTML('slot', 'Фреза', op, i)}
          ${tuneHTML(op)}`;
      } else if(op.type === 'chamfer_outer'){
        card.innerHTML = `${opHeadHTML(i, 'Фаска цилиндра', 'по часовой')}
          <div class="fld"><label>Глубина, мм</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${op.depth}" aria-label="Глубина фаски ${i + 1}"></div>
          ${toolRowHTML('chamfer_outer', 'Фреза', op, i)}
          ${tuneHTML(op)}`;
      } else if(op.type === 'chamfer_hole'){
        const src = holeRefSelectHTML(op, i);
        const refOn = !!op.holeRef;
        card.innerHTML = `${opHeadHTML(i, 'Фаска отверстия', 'по часовой')}
          <div class="fld hole-src"><label>Отверстие-источник</label><select data-k="holeRef" aria-label="Отверстие-источник для фаски ${i + 1}">${src.html}</select></div>
          <div class="grid4">
            <div class="fld"><label>X</label><input data-k="x" type="number" step="1" value="${op.x}"${refOn ? ' disabled' : ''} aria-label="X отверстия ${i + 1}"></div>
            <div class="fld"><label>Y</label><input data-k="y" type="number" step="1" value="${op.y}"${refOn ? ' disabled' : ''} aria-label="Y отверстия ${i + 1}"></div>
            <div class="fld"><label>Ø отв.</label><input data-k="edgeD" type="number" min="0.1" step="0.5" value="${op.edgeD}"${refOn ? ' disabled' : ''} aria-label="Диаметр отверстия ${i + 1}"></div>
            <div class="fld"><label>Глуб.</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${op.depth}" aria-label="Глубина фаски ${i + 1}"></div>
          </div>
          <div class="tool-meta hole-src-hint">${refOn ? 'Координаты и Ø берутся из отверстия-источника; правка — в его карточке.' : 'Источник не выбран — координаты и Ø задаются вручную.'}</div>
          ${toolRowHTML('chamfer_hole', 'Фреза', op, i)}
          ${tuneHTML(op)}`;
      } else if(op.type === 'step'){
        const src = holeRefSelectHTML(op, i);
        const refOn = !!op.holeRef;
        card.innerHTML = `${opHeadHTML(i, 'Ступень отверстия', 'внутренняя расточка')}
          <div class="fld hole-src"><label>Отверстие-источник</label><select data-k="holeRef" aria-label="Отверстие-источник для ступени ${i + 1}">${src.html}</select></div>
          <div class="grid4">
            <div class="fld"><label>X</label><input data-k="x" type="number" step="1" value="${op.x}"${refOn ? ' disabled' : ''} aria-label="X ступени ${i + 1}"></div>
            <div class="fld"><label>Y</label><input data-k="y" type="number" step="1" value="${op.y}"${refOn ? ' disabled' : ''} aria-label="Y ступени ${i + 1}"></div>
            <div class="fld"><label>Ø исх.</label><input data-k="pilotD" type="number" min="0.1" step="0.5" value="${op.pilotD}"${refOn ? ' disabled' : ''} aria-label="Диаметр исходного отверстия ${i + 1}"></div>
            <div class="fld"><label>Ø ступени</label><input data-k="stepD" type="number" min="0.1" step="0.5" value="${op.stepD}" aria-label="Диаметр ступени ${i + 1}"></div>
            <div class="fld"><label>Глуб. ступени</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${op.depth}" aria-label="Глубина ступени ${i + 1}"></div>
          </div>
          <div class="tool-meta hole-src-hint">${refOn ? 'Координаты и Ø исходного отверстия берутся из источника; фреза входит в него и расширяет до Ø ступени.' : 'Источник не выбран — координаты и Ø исходного отверстия задаются вручную.'}</div>
          ${toolRowHTML('step', 'Фреза', op, i)}
          ${tuneHTML(op)}`;
      } else if(op.type === 'edge_finish' && window.ZagFaceTools){
        card.innerHTML = window.ZagFaceTools.opCardHTML(op, i, { head: opHeadHTML, tool: toolRowHTML, tune: tuneHTML, esc });
      }
      card.insertAdjacentHTML('beforeend', '<div class="op-stats"></div>');
      card.querySelector('[data-del]').addEventListener('click', () => {
        remapHoleRefsForOpDelete(i);
        state.ops.splice(i, 1);
        hover = null;
        renderOps();
        refresh();
      });
      const moveOp = delta => {
        const j = i + delta;
        if(j < 0 || j >= state.ops.length) return;
        const tmp = state.ops[i];
        state.ops[i] = state.ops[j];
        state.ops[j] = tmp;
        remapHoleRefsForOpMove(i, j);
        hover = null;
        renderOps();
        refresh();
        const moved = els.ops.querySelectorAll('.op-card')[j];
        if(moved && moved.scrollIntoView) moved.scrollIntoView({ block: 'nearest' });
      };
      const upBtn = card.querySelector('[data-up]');
      if(upBtn) upBtn.addEventListener('click', () => moveOp(-1));
      const downBtn = card.querySelector('[data-down]');
      if(downBtn) downBtn.addEventListener('click', () => moveOp(1));
      card.querySelectorAll('[data-k]').forEach(inp => {
        const k = inp.dataset.k;
        const evt = (inp.tagName === 'SELECT' || inp.type === 'checkbox') ? 'change' : 'input';
        inp.addEventListener(evt, () => {
          if(k === 'through'){
            op.through = inp.checked;
            const dInp = card.querySelector('[data-k="depth"]');
            if(dInp) dInp.disabled = op.through;
            const dmInp = card.querySelector('[data-k="depthMode"]');
            if(dmInp) dmInp.disabled = op.through;
          } else if(k === 'depthMode'){
            op.depthMode = inp.value === 'tip' ? 'tip' : 'cyl';
          } else if(k === 'finish'){
            op.finish = inp.checked;
            const fa = card.querySelector('[data-k="finishAllowance"]');
            if(fa) fa.disabled = !op.finish;
          } else if(k === 'holeRef'){
            const v = inp.value;
            if(!v){
              op.holeRef = null;
            } else {
              const parts = v.split(':');
              op.holeRef = { kind: parts[0] === 'stock' ? 'stock' : 'op', index: parseInt(parts[1], 10) || 0 };
            }
            M.syncHoleRefs(state);
            if(op.type === 'step' && op.holeRef && op.stepD <= op.pilotD + 0.1){
              op.stepD = Math.round((op.pilotD + 5) * 2) / 2;
            }
            renderOps();
            refresh();
            const nc = els.ops.querySelectorAll('.op-card')[i];
            const ns = nc && nc.querySelector('select[data-k="holeRef"]');
            if(ns) ns.focus();
            return;
          } else if(k === 'toolId'){
            const prevId = op.toolId;
            const opt = inp.selectedOptions && inp.selectedOptions[0];
            const mkey = opt && opt.dataset ? opt.dataset.magkey : '';
            if(mkey && M.toolByKey(state, mkey)){
              magApplyKey(op, mkey);
            } else {
              op.toolId = inp.value;
              if(op.toolId === 'custom'){
                if(op.type === 'hole' || op.type === 'thread'){
                  op.toolD = op.d;
                } else {
                  const prevOwn = (state.tools || []).find(t => t.id === prevId);
                  const prev = T.byId[prevId] || prevOwn;
                  op.toolD = prev ? prev.d : (op.type === 'face' ? 63 : op.type === 'step' ? 6 : 10);
                }
              }
            }
            ensureOpToolInMagazine(op);
            renderOps();
            refresh();
            const newCard = els.ops.querySelectorAll('.op-card')[i];
            const newSel = newCard && newCard.querySelector('select[data-k="toolId"]');
            if(newSel) newSel.focus();
            return;
          } else {
            if(OPTIONAL_KEYS.includes(k) && inp.value.trim() === ''){
              op[k] = null;
            } else {
              const v = parseFloat(inp.value.replace(',', '.'));
              if(validFieldValue(op, k, v)){
                op[k] = k === 'passes' ? Math.round(v) : v;
                if((op.type === 'hole' || op.type === 'thread') && k === 'd' && op.toolId === 'custom'){
                  op.toolD = op[k];
                  const tInp = card.querySelector('[data-k="toolD"]');
                  if(tInp) tInp.value = op[k];
                  ensureOpToolInMagazine(op);
                }
              }
            }
          }
          refresh();
        });
        if(inp.type !== 'checkbox' && inp.tagName !== 'SELECT'){
          inp.addEventListener('blur', () => {
            if(OPTIONAL_KEYS.includes(k)){
              inp.value = op[k] === null || op[k] === undefined ? '' : op[k];
              return;
            }
            const v = parseFloat(inp.value.replace(',', '.'));
            if(inp.value.trim() === '' || !validFieldValue(op, k, v)){
              inp.value = op[k];
            }
          });
        }
      });
      els.ops.appendChild(card);
    });
  }
  /* ---------- библиотека инструмента (каталог + свои, в духе NX) ---------- */
  function fmtLen(mm){
    return mm >= 1000 ? (mm / 1000).toFixed(2).replace('.', ',') + ' м' : Math.round(mm) + ' мм';
  }
  function fmtMin(min){
    if(!(min > 0)) return '0 с';
    const sec = Math.round(min * 60);
    if(sec < 60) return sec + ' с';
    return Math.floor(sec / 60) + ' мин ' + String(sec % 60).padStart(2, '0') + ' с';
  }
  function camResForOp(i){
    return camResult ? camResult.results.find(r => r.index === i) || null : null;
  }
  function toolStatsText(toolKey){
    if(!camResult) return '';
    const rs = camResult.results.filter(r => r.tool.key === toolKey);
    if(!rs.length) return '';
    const cut = rs.reduce((a, r) => a + (r.stats ? r.stats.cutLen : 0), 0);
    const time = rs.reduce((a, r) => a + (r.stats ? r.stats.time : 0), 0);
    const cutTime = rs.reduce((a, r) => a + (r.stats ? r.stats.cutTime : 0), 0);
    return `траектория: резание ${fmtLen(cut)} · оценка ${fmtMin(time)} (в т.ч. резание ${fmtMin(cutTime)})`;
  }
  /* «Сделать своим»: копия каталожного/разового инструмента в библиотеку + привязка операций и ячейки. */
  function copyToolToLibrary(t){
    L.copyToolToLibrary(state, t);
    renderOps();
    refresh();
  }
  function renderTools(){
    if(!state.stock) return;
    const own = Array.isArray(state.tools) ? state.tools : [];
    const p = plan;
    els.toolsSum.textContent = p.list.length
      ? `${p.list.length} в программе${own.length ? ' · своих ' + own.length : ''}`
      : (own.length ? 'своих: ' + own.length : 'не назначены');
    els.toolsEmpty.textContent = 'Инструменты для операций берутся из магазина станка (24 ячейки ATC). Свои инструменты создаются и правятся на странице «Магазин станка» и сохраняются вместе с проектом. Номер T в программе можно задать вручную (1–24) — по умолчанию он назначается по порядку.';
    const magSet = new Set(Array.isArray(state.magazine) ? state.magazine.filter(Boolean) : []);
    const magOcc = magSet.size;
    const placed = p.list.filter(t => magSet.has(t.key)).length;
    if(els.toolsMagSum){
      els.toolsMagSum.textContent = magOcc
        ? `Магазин: ${magOcc}/${M.MAG_SLOTS} ячеек · в программе размещено ${placed}/${p.list.length}${placed < p.list.length ? ' · есть неразмещённые — откройте «Магазин станка»' : ''}`
        : (p.list.length ? 'Магазин пуст — добавьте инструменты на странице «Магазин станка»' : 'Магазин пуст');
    }
    /* инструменты, используемые в программе */
    els.toolsList.innerHTML = '';
    if(!p.list.length){
      const d = document.createElement('div');
      d.className = 'note';
      d.textContent = 'Пока не назначено ни одного инструмента — добавьте операцию, и инструмент появится здесь.';
      els.toolsList.appendChild(d);
    } else {
      p.list.forEach(t => {
        const row = document.createElement('div');
        row.className = 'tool-row';
        row.dataset.tkey = t.key;
        const tag = t.library ? 'свой' : (t.custom ? 'по диаметру' : 'магазин');
        const magIdx = magArray().indexOf(t.key);
        const magNote = magIdx >= 0 ? 'ячейка ' + (magIdx + 1) : 'не в магазине';
        const tSrc = (!t.library && !t.custom) ? T.sourceLabel(t) : '';
        row.innerHTML = `
          <input class="tno-input tool-t" data-tno="${esc(t.key)}" type="number" min="1" max="${M.TOOL_TNO_MAX}" step="1" value="${t.tno}" aria-label="Номер T инструмента ${esc(t.name)}" title="${t.manualTno ? 'Номер T задан вручную' : 'Номер T по порядку'} (1–${M.TOOL_TNO_MAX}); пусто — автоматически">
          <span class="tool-ico" title="${esc(T.toolTypeLabel(t))}">${T.toolSvg(t, { size: 34 })}</span>
          <div class="tool-main">
            <div class="tool-name">${esc(t.name)}<span class="tool-tag${t.library ? ' own' : ''}">${tag}</span></div>
            <div class="tool-meta">${esc(T.describeTool(t))}${t.code ? ' · ' + esc(t.code) : ''} · ${esc(T.toolTypeLabel(t))}${tSrc ? ' · ' + esc(tSrc) : ''} · ${esc(magNote)}</div>
            <div class="tool-use">${t.ops.map(i => 'оп. ' + (i + 1)).join(', ')} · H${t.tno} / D${t.tno}${t.manualTno ? ' · T вручную' : ''}</div>
            <div class="tool-path-stats">${esc(toolStatsText(t.key))}</div>
            ${t.library ? '' : `<div class="tool-row-actions"><button class="mini tool-own-btn" type="button" data-toown title="Скопировать в «Мои инструменты» и привязать эти операции — потом можно менять параметры и тип">Сделать своим</button></div>`}
          </div>`;
        const tInp = row.querySelector('[data-tno]');
        tInp.addEventListener('change', () => {
          state.toolTno = state.toolTno || {};
          const raw = tInp.value.trim();
          if(raw === ''){
            delete state.toolTno[t.key];
            refresh();
            return;
          }
          const v = parseInt(raw, 10);
          if(!(v >= 1 && v <= M.TOOL_TNO_MAX)){
            window.alert(`Номер T должен быть от 1 до ${M.TOOL_TNO_MAX} (магазин ATC V24).`);
            tInp.value = String(t.tno);
            return;
          }
          const other = p.list.find(e => e.key !== t.key && e.tno === v);
          if(other){
            window.alert(`Номер T${v} уже занят инструментом «${other.name}».`);
            tInp.value = String(t.tno);
            return;
          }
          state.toolTno[t.key] = v;
          refresh();
        });
        tInp.addEventListener('keydown', e => {
          if(e.key === 'Enter'){ e.preventDefault(); tInp.blur(); }
        });
        const ownBtn = row.querySelector('[data-toown]');
        if(ownBtn) ownBtn.addEventListener('click', () => copyToolToLibrary(t));
        els.toolsList.appendChild(row);
      });
    }
  }
  /* ---------- оснастка и CAM-UI ---------- */
  function renderMachineLimits(){
    document.querySelectorAll('[data-ml]').forEach(inp => {
      const k = inp.dataset.ml;
      inp.value = state.machine && state.machine[k] != null ? state.machine[k] : '';
      inp.placeholder = String(window.ZagCam.MACHINE[k]);
    });
  }
  function updateTuneHints(){
    const ZC = window.ZagCam;
    const mat = ZC.getMaterial(state.material);
    els.ops.querySelectorAll('.op-card').forEach(card => {
      const i = +card.dataset.i;
      const op = state.ops[i];
      const tune = card.querySelector('details.tune');
      if(!op || !tune) return;
      const a = ZC.autoParams(state, op);
      const autoMap = { s: Math.round(a.s), f: Math.round(a.f), ap: a.ap, passes: a.passes };
      tune.querySelectorAll('input[data-k]').forEach(inp => {
        const k = inp.dataset.k;
        if(!(k in autoMap)) return;
        const v = autoMap[k];
        inp.placeholder = 'авто ' + (k === 's' || k === 'f' || k === 'passes' ? Math.round(v) : M.fmt(v));
      });
      const hint = tune.querySelector('.tune-hint');
      if(hint){
        const parts = [`S ${Math.round(a.s)}`, `F ${Math.round(a.f)}`];
        if(['hole', 'pocket', 'slot', 'face', 'step'].includes(op.type)){
          parts.push(`${op.type === 'hole' ? 'Q' : 'глуб./проход'} ${M.fmt(a.ap)} мм`);
        }
        if(['pocket', 'slot', 'face', 'step'].includes(op.type)) parts.push(`проходов ${a.passes}`);
        hint.textContent = `Авто (${mat.name}): ${parts.join(' · ')}` + (a.note ? `. ${a.note}` : '');
      }
    });
  }
  /* ---------- статусы операций и прогон траектории ---------- */
  function updateOpStatuses(){
    els.ops.querySelectorAll('.op-card').forEach(card => {
      const i = +card.dataset.i;
      const op = state.ops[i];
      if(!op) return;
      const dot = card.querySelector('.op-dot');
      const statsEl = card.querySelector('.op-stats');
      if(!dot) return;
      dot.className = 'op-dot';
      dot.removeAttribute('title');
      if(statsEl) statsEl.textContent = '';
      const modelIssues = (validation.opIssues[i] || []);
      if(!camResult){
        if(modelIssues.length){ dot.classList.add('warn'); dot.title = 'Проверка модели: ' + modelIssues.join('; '); }
        else dot.title = 'УП ещё не рассчитана';
        return;
      }
      const res = camResForOp(i);
      const errs = [], warns = modelIssues.slice();
      if(res){ errs.push(...res.checkErrors); warns.push(...res.checkWarnings); }
      if(errs.length){ dot.classList.add('err'); dot.title = 'Ошибки: ' + errs.join('; '); }
      else if(warns.length){ dot.classList.add('warn'); dot.title = 'Предупреждения: ' + warns.join('; '); }
      else { dot.classList.add('ok'); dot.title = 'Траектория рассчитана'; }
      if(statsEl && res && res.stats){
        statsEl.textContent = `Траектория: ходов ${res.moveCount || 0} · путь ${fmtLen(res.stats.length)} (резание ${fmtLen(res.stats.cutLen)}) · оценка ${fmtMin(res.stats.time)}`;
      }
    });
  }
  function toolHintText(op, t, entry){
    const parts = [T.describeTool(t)];
    if(op.type === 'pocket') parts.push(`скругление R кармана ≥ R${M.fmt(t.d / 2)}`);
    return `Инструмент${entry ? ' T' + entry.tno : ''}: ${parts.join(' · ')}` + (op.toolId === 'custom' ? ' (по диаметру)' : '');
  }
  function runCam(){
    const res = ZC.generate(state, state.post || 'fanuc-0i-mf');
    if(window.ZagSetups && window.ZagSetups.generateProgram){
      const multi = window.ZagSetups.generateProgram(state, state.post || 'fanuc-0i-mf');
      if(multi){ res.code = multi.code; res.ok = multi.ok; res.errors = multi.errors; res.warnings = multi.warnings; res.stats = multi.stats; }
    }
    return res;
  }
  function computeCamPreview(){
    if(!state.stock) return null;
    camResult = runCam();
    if(camResult) replayCtl.setup();
    return camResult;
  }
  function invalidateCam(){
    replayCtl.reset();
    camResult = null;
    els.gcodePreview.textContent = '';
    els.gcodePreview.classList.add('hidden');
    els.camMsg.textContent = '';
    els.camMsg.classList.add('hidden');
    els.camDownload.disabled = true;
    els.camStats.textContent = '';
    els.camStats.className = 'cam-stats hidden';
    els.camLegend.classList.add('hidden');
    els.replayBox.classList.add('hidden');
  }
  function updateCamStats(){
    const st = camResult.stats;
    const errs = camResult.errors.length;
    const warns = camResult.warnings.length;
    els.camStats.className = 'cam-stats' + (errs ? ' bad' : (warns ? ' warn' : ''));
    const icon = errs ? '✖' : (warns ? '⚠' : '✓');
    const title = errs ? 'УП с ошибками' : (warns ? 'УП рассчитана с предупреждениями' : 'УП рассчитана');
    els.camStats.innerHTML =
      `${icon} <b>${title}</b> · операций: ${st.ops} · инструментов: ${st.tools} · смен инструмента: ${st.toolChanges}` +
      `<br>резание ${fmtLen(st.cutting)} · быстрые ходы ${fmtLen(st.rapid)} · оценка времени ${fmtMin(st.time)} <span class="tool-meta">(без смены инструмента)</span>`;
    els.camStats.classList.remove('hidden');
    els.camLegend.classList.remove('hidden');
  }
  function updateCamUI(){
    if(!camResult){ invalidateCam(); return; }
    replayCtl.reset();
    const msgs = [];
    camResult.errors.forEach(e => msgs.push('✖ ' + e));
    camResult.warnings.forEach(w => msgs.push('⚠ ' + w));
    if(msgs.length){
      els.camMsg.textContent = msgs.join('\n');
      els.camMsg.classList.remove('hidden');
    } else {
      els.camMsg.textContent = '';
      els.camMsg.classList.add('hidden');
    }
    els.gcodePreview.textContent = camResult.code;
    els.gcodePreview.classList.remove('hidden');
    els.camDownload.disabled = !camResult.ok;
    updateCamStats();
    replayCtl.setup();
    updateOpStatuses();
    renderTools();
  }
  /* ---------- отрисовка ---------- */
  function clearCanvas(canvas){
    const { ctx, W, H } = V.fitCanvas(canvas);
    ctx.clearRect(0, 0, W, H);
  }
  function resultModeOn(){
    return !!(els.showResult && els.showResult.checked);
  }
  function updateResultNote(){
    if(!els.resultNote) return;
    if(!state.stock){ els.resultNote.textContent = ''; return; }
    const ZC = window.ZagCam;
    const tops = M.opTopOffsets(state);
    const g = M.geom(state);
    if(tops.removed > 1e-6){
      els.resultNote.textContent = `Торцевание снимает ${ZC.fmt(tops.removed, 2)} мм: верх заготовки станет Z ${ZC.fmt(tops.topAfter, 2)} (было Z ${ZC.fmt(g.z1, 2)}). В режиме результата верх опускается, а полностью срезанные элементы скрываются.`;
    } else {
      els.resultNote.textContent = 'Торцевания нет — снятого сверху слоя нет; отверстия, карманы, пазы и фаски уже показаны на видах.';
    }
  }
  function drawMain3D(rm){
    if(projects.getWindow() === 'fixture' && window.ZagFixtureView) return window.ZagFixtureView.draw3D(els.c3d, state, view);
    return V.draw3D(els.c3d, state, view, validation, replayCtl.camView(), rm);
  }
  function drawAll(){
    updateResultNote();
    if(els.opsPlay) els.opsPlay.textContent = replayCtl.state.playing ? '⏸ Пауза (движение)' : '▶ Движение инструмента';
    const has = !!state.stock;
    if(sketch.active){
      clearCanvas(els.c3d);
      els.empty3d.innerHTML = SKETCH_3D;
      els.empty3d.classList.remove('hidden');
      els.empty2d.classList.add('hidden');
      els.viewBtn.classList.add('hidden');
      els.sketchBadge.classList.remove('hidden');
      els.emptyBadge.classList.add('hidden');
      els.sketchZoom.classList.remove('hidden');
      els.viewHint2d.textContent = SKETCH_HINT;
      sketchT = V.drawSketch(els.ctop, {
        mode: sketch.mode === 'revolve' ? 'revolve' : (sketch.mode === 'plane' ? 'plane' : 'prism'), axis: sketch.axis, points: sketch.points, cursor: sketch.cursor,
        tool: sketch.tool, selected: sketch.selected, draft: sketch.draft, view: sketchView, plane: sketch.plane || null, side: sketch.mode === 'side' ? sketch.side : null,
        bg: ((sketch.mode === 'plane' && sketch.plane === 'xy') || sketch.mode === 'feature' || sketch.mode === 'side') && state.stock ? M.geom(state) : null, bg2d: sketch.mode === 'side' ? sideProjection() : null
      });
      topT = null;
      view3dInfo = null;
      return;
    }
    if(!has){
      clearCanvas(els.c3d);
      clearCanvas(els.ctop);
      topT = null;
      view3dInfo = null;
      sketchT = null;
      els.empty3d.innerHTML = EMPTY_3D;
      els.empty3d.classList.remove('hidden');
      els.empty2d.innerHTML = EMPTY_2D;
      els.empty2d.classList.remove('hidden');
      els.viewBtn.classList.add('hidden');
      els.sketchBadge.classList.add('hidden');
      els.emptyBadge.classList.remove('hidden');
      els.sketchZoom.classList.add('hidden');
      els.viewHint2d.textContent = 'Заготовка не создана';
      return;
    }
    els.empty3d.classList.add('hidden');
    els.empty2d.classList.add('hidden');
    els.sketchBadge.classList.add('hidden');
    els.emptyBadge.classList.add('hidden');
    els.sketchZoom.classList.add('hidden');
    els.viewBtn.classList.remove('hidden');
    els.view3d.classList.remove('sketching');
    topT = null;
    sketchT = null;
    updateViewButton();
    const rm = resultModeOn();
    view3dInfo = drawMain3D(rm);
    if(viewMode === 'top'){
      topT = V.drawTop(els.ctop, state, hover, validation, replayCtl.camView(), rm);
    } else {
      V.drawSide(els.ctop, state, validation, viewMode, rm);
    }
  }
  function redraw2d(){
    if(!state.stock || sketch.active) return;
    const rm = resultModeOn();
    if(viewMode === 'top') topT = V.drawTop(els.ctop, state, hover, validation, replayCtl.camView(), rm);
    else V.drawSide(els.ctop, state, validation, viewMode, rm);
  }
  function updateViewButton(){
    const i = VIEW_ORDER.indexOf(viewMode);
    const next = VIEW_ORDER[(i + 1) % VIEW_ORDER.length];
    els.viewBtnLabel.textContent = VIEW_LABELS[viewMode];
    els.viewHint2d.textContent = VIEW_HINTS[viewMode];
    els.viewBtn.title = `Нажми, чтобы переключить на «${VIEW_LABELS[next]}»`;
    els.viewBtn.setAttribute('aria-label', `${VIEW_LABELS[viewMode]} — нажми, чтобы переключить на «${VIEW_LABELS[next]}»`);
    els.ctop.setAttribute('aria-label', `${VIEW_LABELS[viewMode]}: заготовка, готовые отверстия, операции и оси координат`);
  }
  /* Обновляет поля привязанных фаски/ступени на месте, не перерисовывая карточки:
     иначе правка координат отверстия-источника теряла бы фокус в поле ввода на каждом символе. */
  function syncLinkedOpInputs(){
    els.ops.querySelectorAll('.op-card').forEach(card => {
      const i = +card.dataset.i;
      const op = state.ops[i];
      if(!op || (op.type !== 'chamfer_hole' && op.type !== 'step')) return;
      ['x', 'y', 'edgeD', 'pilotD'].forEach(k => {
        const inp = card.querySelector(`[data-k="${k}"]`);
        if(inp && document.activeElement !== inp) inp.value = String(op[k]);
      });
      const sel = card.querySelector('select[data-k="holeRef"]');
      if(sel && document.activeElement !== sel && op.holeRef){
        sel.innerHTML = holeRefSelectHTML(op, i).html;
        sel.value = `${op.holeRef.kind}:${op.holeRef.index}`;
      }
    });
  }
  function refresh(){
    invalidateCam();
    if(window.ZagSketches) window.ZagSketches.render(state);
    if(!state.stock){
      validation = { warnings: [], opIssues: [], holeIssues: [], elementIssues: [] };
      plan = { list: [], map: new Map() };
      summaryCopy = '';
      els.summary.textContent = '';
      els.warn.textContent = '';
      els.warn.classList.add('hidden');
      els.tip.style.display = 'none';
      if(els.opsPlay) els.opsPlay.disabled = true;
      renderFixture();
      drawAll();
      saveLocal();
      if(window.ZagProjectView && els.projectOverview && !els.projectOverview.classList.contains('hidden')) window.ZagProjectView.refresh();
      return;
    }
    const linkedSnap = () => state.ops.map(o =>
      o && (o.type === 'chamfer_hole' || o.type === 'step')
        ? { x: o.x, y: o.y, edgeD: o.edgeD, pilotD: o.pilotD, ref: o.holeRef ? `${o.holeRef.kind}:${o.holeRef.index}` : '' }
        : null);
    const beforeLinked = linkedSnap();
    M.syncHoleRefs(state);
    const afterLinked = linkedSnap();
    let linkedChanged = false, linkedStructure = false;
    afterLinked.forEach((a, idx) => {
      const b = beforeLinked[idx];
      if(!a || !b) return;
      if(a.x !== b.x || a.y !== b.y || a.edgeD !== b.edgeD || a.pilotD !== b.pilotD || a.ref !== b.ref){
        linkedChanged = true;
        if(a.ref !== b.ref) linkedStructure = true;
      }
    });
    /* все инструменты операций должны быть в магазине станка; недостающие ставим в свободные ячейки */
    state.ops.forEach(op => ensureOpToolInMagazine(op));
    plan = M.toolPlan(state);
    validation = M.validate(state);
    if(linkedStructure) renderOps();
    else if(linkedChanged) syncLinkedOpInputs();
    const baseSummary = M.summary(state, plan);
    els.summary.textContent = baseSummary;
    const w = validation.warnings;
    if(w.length){
      els.warn.textContent = w.map(x => '⚠ ' + x).join('\n');
      els.warn.classList.remove('hidden');
    } else {
      els.warn.textContent = '';
      els.warn.classList.add('hidden');
    }
    summaryCopy = baseSummary + (w.length ? '\n\nВНИМАНИЕ:\n' + w.map(x => '⚠ ' + x).join('\n') : '');
    els.stockSum.textContent = stockLabel();
    if(els.treeBaseLabel) els.treeBaseLabel.textContent = stockLabel();
    els.opsSum.textContent = `операций: ${state.ops.length}`;
    if(state.stock.shape === 'revolve'){
      const g = M.geom(state);
      els.revolveR.value = g ? M.fmt(g.Rmax) : '0';
      els.revolveAxis.value = (state.stock.axis || 'x').toUpperCase();
    }
    if(state.stock.shape === 'prism') els.prismPts.value = String(state.stock.points.length);
    els.ops.querySelectorAll('.op-card').forEach(card => {
      const i = +card.dataset.i;
      const op = state.ops[i];
      if(!op) return;
      const t = M.toolFor(op, state.tools);
      const entry = plan.map.get(t.key);
      const badge = card.querySelector('.tbadge');
      if(badge && entry) badge.textContent = 'T' + entry.tno;
      const bad = !!(validation.opIssues[i] && validation.opIssues[i].length);
      card.classList.toggle('bad', bad);
      const metaEl = card.querySelector('.tool-meta');
      if(metaEl) metaEl.textContent = toolHintText(op, t, entry);
      const hint = card.querySelector('.op-hint');
      if(hint && op.type === 'pocket'){
        const tr = M.fmt(t.d / 2);
        hint.textContent = `Фреза: радиус R${tr} мм — скругление углов кармана не меньше R${tr}`;
      }
    });
    updateTuneHints();
    updateOpStatuses();
    renderTools();
    els.stockHoles.querySelectorAll('.op-card').forEach(card => {
      const j = +card.dataset.i;
      if(!state.stock.holes[j]) return;
      const bad = !!(validation.holeIssues[j] && validation.holeIssues[j].length);
      card.classList.toggle('bad', bad);
    });
    if(els.stockElements){
      els.stockElements.querySelectorAll('.op-card').forEach(card => {
        const j = +card.dataset.i;
        if(!state.stock.elements || !state.stock.elements[j]) return;
        const bad = !!(validation.elementIssues && validation.elementIssues[j] && validation.elementIssues[j].length);
        card.classList.toggle('bad', bad);
      });
    }
    if(hover){
      if(hover.kind === 'op' && hover.index >= state.ops.length) hover = null;
      if(hover.kind === 'sh' && hover.index >= state.stock.holes.length) hover = null;
      if(hover.kind === 'el' && hover.index >= (state.stock.elements || []).length) hover = null;
    }
    els.tip.style.display = 'none';
    if(projects.getWindow() === 'setups' && state.ops.length){
      computeCamPreview();
      updateOpStatuses();
    }
    if(els.opsPlay) els.opsPlay.disabled = !state.ops.length;
    renderFixture();
    drawAll();
    saveLocal();
    if(window.ZagFaceTools) window.ZagFaceTools.refresh();
    if(window.ZagProjectView && els.projectOverview && !els.projectOverview.classList.contains('hidden')) window.ZagProjectView.refresh();
  }
  function showProjectsScreen(){ if(els.appShell) els.appShell.classList.add('hidden'); if(els.projectOverview) els.projectOverview.classList.add('hidden'); }
  function showProjectOverview(){ if(els.projectStart) els.projectStart.classList.add('hidden'); if(els.appShell) els.appShell.classList.add('hidden'); if(els.projectOverview) els.projectOverview.classList.remove('hidden'); if(window.ZagProjectView) window.ZagProjectView.refresh(); }
  function showEditorScreen(){ if(els.projectStart) els.projectStart.classList.add('hidden'); if(els.projectOverview) els.projectOverview.classList.add('hidden'); if(els.appShell) els.appShell.classList.remove('hidden'); }
  function enterEditor(step){ showEditorScreen(); syncUI(); renderStockHoles(); renderStockElements(); renderOps(); if(step) projects.setStep(step); refresh(); }
  function openSetupEditor(i, step){ if(state && state.stock && window.ZagSetups && window.ZagSetups.switchTo(state, i)){ /* active switched */ } enterEditor(step); }
  function applyState(next){
    closeFaceMenu();
    state = next;
    sketch.active = false;
    sketch.points = [];
    sketch.cursor = null;
    sketchT = null;
    hover = null;
    viewMode = 'top';
    els.tip.style.display = 'none';
    syncUI();
    renderStockHoles();
    renderStockElements();
    renderOps();
    refresh();
    if(window.ZagProjectView && els.projectOverview && !els.projectOverview.classList.contains('hidden')) window.ZagProjectView.refresh();
  }
  /* ---------- заготовка: создание, форма, размеры ---------- */
  els.wcs.innerHTML = M.WCS_LIST.map(k => `<option value="${k}">${k}</option>`).join('');
  function ensureOriginDefaults(shape){
    const valid = shape === 'cyl' ? M.CYL_ORIGINS
      : shape === 'hex' ? M.HEX_ORIGINS
      : shape === 'prism' ? M.PRISM_ORIGINS
      : shape === 'revolve' ? M.REVOLVE_ORIGINS
      : M.BOX_ORIGINS;
    if(!valid.includes(state.origin.xy)) state.origin.xy = shape === 'box' ? 'bl' : shape === 'prism' || shape === 'revolve' ? 'sketch' : 'center';
    state.origin.z = shape === 'revolve' ? 'axis' : (state.origin.z === 'bottom' ? 'bottom' : 'top');
  }
  function onTileClick(shapeName){
    if(shapeName === 'prism' || shapeName === 'revolve'){
      const existing = state.stock && state.stock.shape === shapeName ? state.stock : null;
      startSketch(shapeName, existing ? {
        points: existing.points.map(p => ({ x: p.x, y: p.y })),
        h: existing.z,
        axis: existing.axis || 'x'
      } : null);
      return;
    }
    if(!state.stock){
      const st = M.newStock(shapeName);
      state = M.emptyState();
      state.setups = []; state.activeSetup = 0;
      state.stock = st;
      state.origin = { xy: shapeName === 'box' ? 'bl' : 'center', z: 'top' };
      state.wcs = 'G54';
      syncUI();
      renderStockHoles();
      renderStockElements();
      renderOps();
      refresh();
      return;
    }
    if(state.stock.shape === shapeName) return;
    const keepZShift = state.origin && state.origin.zShift;
    const fresh = M.newStock(shapeName);
    withFixtureShift(() => {
      ['shape', 'x', 'y', 'z', 'r', 'c', 'dia', 's', 'axis', 'points'].forEach(k => { state.stock[k] = fresh[k]; });
      state.origin = { xy: shapeName === 'box' ? 'bl' : (shapeName === 'prism' || shapeName === 'revolve') ? 'sketch' : 'center', z: shapeName === 'revolve' ? 'axis' : 'top' };
      if(keepZShift) state.origin.zShift = keepZShift;
    });
    syncUI();
    renderStockHoles();
    renderStockElements();
    renderOps();
    refresh();
  }
  shapeTiles.forEach(btn => btn.addEventListener('click', () => onTileClick(btn.dataset.shape)));
  function syncHeights(v, except){
    [els.sz, els.shz, els.shzHex].forEach(inp => { if(inp && inp !== except) inp.value = v; });
  }
  [
    ['sx', 'x'], ['sy', 'y'], ['sz', 'z'],
    ['sdia', 'dia'], ['shz', 'z'], ['ss', 's'], ['shzHex', 'z']
  ].forEach(([id, key]) => {
    const el = els[id];
    const min = 0.1;
    el.addEventListener('input', () => {
      if(!state.stock) return;
      const v = parseFloat(el.value.replace(',', '.'));
      if(isFinite(v) && v >= min && v <= M.MAX_COORD){
        withFixtureShift(() => { state.stock[key] = v; if(key === 'z') syncHeights(v, el); }, false);
        refresh();
      }
    });
    el.addEventListener('blur', () => {
      if(!state.stock) return;
      const v = parseFloat(el.value.replace(',', '.'));
      if(!(isFinite(v) && v >= min && v <= M.MAX_COORD)){
        el.value = state.stock[key];
        if(key === 'z') syncHeights(state.stock.z, null);
      }
    });
  });
  const bindEdgeField = (el, key, other) => {
    if(!el) return;
    el.addEventListener('input', () => {
      if(!state.stock || state.stock.shape !== 'box') return;
      const v = parseFloat(el.value.replace(',', '.'));
      if(!(isFinite(v) && v >= 0 && v <= M.MAX_COORD)) return;
      state.stock[key] = v;
      if(v > 0) state.stock[other] = 0;
      syncUI(); refresh();
    });
    el.addEventListener('blur', () => {
      if(!state.stock) return;
      el.value = state.stock[key] || 0;
    });
  };
  bindEdgeField(els.treeFillet, 'r', 'c');
  bindEdgeField(els.treeChamfer, 'c', 'r');
  els.prismH.addEventListener('input', () => {
    if(!state.stock || state.stock.shape !== 'prism') return;
    const v = parseFloat(els.prismH.value.replace(',', '.'));
    if(isFinite(v) && v >= 0.1 && v <= M.MAX_COORD){
      withFixtureShift(() => { state.stock.z = v; }, false);
      refresh();
    }
  });
  els.prismH.addEventListener('blur', () => {
    if(!state.stock || state.stock.shape !== 'prism') return;
    const v = parseFloat(els.prismH.value.replace(',', '.'));
    if(!(isFinite(v) && v >= 0.1 && v <= M.MAX_COORD)) els.prismH.value = state.stock.z;
  });
  els.oxy.addEventListener('change', () => { withFixtureShift(() => { state.origin.xy = els.oxy.value; }); refresh(); });
  els.oz.addEventListener('change', () => { withFixtureShift(() => { state.origin.z = els.oz.value; }); refresh(); });
  if(els.zShift){
    els.zShift.addEventListener('input', () => {
      if(!state.stock) return;
      const v = parseFloat(els.zShift.value.replace(',', '.'));
      if(isFinite(v) && Math.abs(v) <= M.MAX_COORD){
        withFixtureShift(() => { if(v) state.origin.zShift = v; else delete state.origin.zShift; });
        refresh();
      }
    });
    els.zShift.addEventListener('blur', () => {
      if(!state.stock) return;
      els.zShift.value = state.origin.zShift != null ? state.origin.zShift : 0;
    });
  }
  els.wcs.addEventListener('change', () => { state.wcs = els.wcs.value; refresh(); });
  els.removeStock.addEventListener('click', () => {
    state = M.emptyState();
    hover = null;
    sketch.active = false;
    sketch.points = [];
    sketch.cursor = null;
    viewMode = 'top';
    els.tip.style.display = 'none';
    syncUI();
    renderStockHoles();
    renderStockElements();
    renderOps();
    refresh();
  });
  /* ---------- эскиз ---------- */
  function startSketch(mode, prefill){
    const isFeat = mode === 'cut' || mode === 'boss';
    const isSide = mode === 'side-cut' || mode === 'side-boss';
    sketch.active = true;
    sketch.mode = isSide ? 'side' : (isFeat ? 'feature' : (mode === 'revolve' ? 'revolve' : 'prism'));
    sketch.featureKind = isSide ? (mode === 'side-boss' ? 'boss' : 'cut') : (isFeat ? mode : null); sketch.side = prefill && prefill.side ? prefill.side : 'front';
    sketch.points = prefill && Array.isArray(prefill.points) ? prefill.points.map(p => ({ x: p.x, y: p.y })) : [];
    sketch.cursor = null;
    sketch.selected = null;
    sketch.draft = null;
    sketch.tool = 'poly';
    sketch.snap = 1;
    sketch.axis = prefill && prefill.axis === 'y' ? 'y' : 'x'; sketch.dims = []; sketch.cons = []; sketch.selLine = -1; sketch.selPoint = -1;
    sketchView.zoom = 1;
    sketchView.panX = 0;
    sketchView.panY = 0;
    if(isFeat && state.stock){ const g0 = M.geom(state); sketchView.panX = (g0.x0 + g0.x1) / 2; sketchView.panY = (g0.y0 + g0.y1) / 2; }
    if(isSide && state.stock){ const sc = sideCenter(); sketchView.panX = sc.x; sketchView.panY = sc.y; }
    sketchDrag = null;
    els.sketchH.value = prefill && prefill.h ? prefill.h : (isFeat || isSide ? 3 : 12);
    els.sketchAxis.value = sketch.axis;
    els.sketchTool.value = 'poly';
    els.sketchSnap.value = '1';
    if(els.sketchSide) els.sketchSide.value = sketch.side;
    sketchDims.reset();
    hover = null;
    els.tip.style.display = 'none';
    els.sketchTitle.textContent = sketch.mode === 'prism' ? 'Эскиз → вытяжка' : (sketch.mode === 'revolve' ? 'Эскиз → вращение' : (sketch.mode === 'side' ? (sketch.featureKind === 'boss' ? 'Боковой выступ' : 'Боковой вырез') : (sketch.featureKind === 'boss' ? 'Выступ по контуру' : 'Вырез по контуру')));
    els.sketchNote.textContent = sketch.mode === 'prism'
      ? 'Нарисуйте замкнутый контур в виде сверху: кликами, прямоугольником или кругом. Затем задайте высоту и нажмите «Создать заготовку».'
      : sketch.mode === 'revolve' ? 'Нарисуйте профиль с одной стороны оси вращения. Ось X — горизонтальная линия (контур выше, Y ≥ 0); ось Y — вертикальная (контур справа, X ≥ 0).'
      : sketch.mode === 'side' ? 'Нарисуйте замкнутый контур на выбранной боковой грани (вокруг синего контура проекции грани). Глубина ≥ толщины заготовки — сквозной вырез.'
      : 'Нарисуйте замкнутый контур поверх синего контура заготовки (в координатах X/Y): кликами, прямоугольником или кругом. Затем задайте глубину/высоту и нажмите «Добавить в дерево».';
    els.sketchPrismOpts.classList.toggle('hidden', sketch.mode !== 'prism' && sketch.mode !== 'feature' && sketch.mode !== 'side');
    els.sketchRevolveOpts.classList.toggle('hidden', sketch.mode !== 'revolve');
    if(els.sketchSideOpts) els.sketchSideOpts.classList.toggle('hidden', sketch.mode !== 'side');
    const hLab = els.sketchH.closest('.fld') && els.sketchH.closest('.fld').querySelector('label');
    if(hLab) hLab.textContent = sketch.mode === 'feature' || sketch.mode === 'side' ? (sketch.featureKind === 'boss' ? 'Высота выступа, мм' : (sketch.mode === 'side' ? 'Глубина выреза (≥ толщины — сквозной), мм' : 'Глубина выреза, мм')) : 'Высота вытяжки Z, мм';
    els.sketchCreate.textContent = sketch.mode === 'feature' || sketch.mode === 'side' ? 'Добавить в дерево' : 'Создать заготовку';
    if(window.ZagSketches) window.ZagSketches.applyToSketch(sketch, mode, prefill, sketchView);
    renderSketchPoints();
    syncUI();
    syncSketchUI();
    drawAll();
  }
  function sketchCheck(){
    if(sketch.draft){
      return { ok: false, msg: 'Завершите фигуру вторым кликом или нажмите Esc, чтобы сбросить начало.' };
    }
    const pts = sketch.points;
    if(pts.length < 3){
      return { ok: false, msg: pts.length === 0 ? '' : `Точек пока ${pts.length} — нужно минимум 3.` };
    }
    if(Math.abs(M.signedArea(pts)) < 1){
      return { ok: false, msg: 'Контур слишком маленький или вырожденный (площадь ~0).' };
    }
    if(sketch.mode === 'plane') return state.stock ? { ok: true, msg: '' } : { ok: false, msg: 'Сначала создайте заготовку.' };
    if((sketch.mode === 'feature' || sketch.mode === 'side') && !state.stock) return { ok: false, msg: 'Сначала создайте основу заготовки.' };
    if(sketch.mode === 'prism' || sketch.mode === 'feature' || sketch.mode === 'side'){
      const h = parseFloat(String(els.sketchH.value).replace(',', '.'));
      if(!(isFinite(h) && h >= 0.1 && h <= M.MAX_COORD)){
        return { ok: false, msg: 'Высота/глубина должна быть от 0.1 до 100000 мм.' };
      }
    } else {
      const axis = sketch.axis;
      const bad = pts.some(p => axis === 'y' ? p.x < -1e-9 : p.y < -1e-9);
      if(bad){
        return {
          ok: false,
          msg: axis === 'y'
            ? 'Для вращения вокруг оси Y контур должен быть справа от оси (X ≥ 0).'
            : 'Для вращения вокруг оси X контур должен быть выше оси (Y ≥ 0).'
        };
      }
      const maxR = Math.max(...pts.map(p => axis === 'y' ? p.x : p.y));
      if(!(maxR > 1e-9)) return { ok: false, msg: 'Нулевой радиус: контур лежит на оси вращения.' };
    }
    return { ok: true, msg: '' };
  }
  function syncSketchUI(){
    if(!sketch.active) return;
    const chk = sketchCheck();
    els.sketchCreate.disabled = !chk.ok;
    els.sketchUndo.disabled = !sketch.points.length && !sketch.draft && sketch.selected === null;
    els.sketchPtsCount.textContent = String(sketch.points.length);
    if(chk.msg){
      els.sketchMsg.textContent = '⚠ ' + chk.msg;
      els.sketchMsg.classList.remove('hidden');
    } else {
      els.sketchMsg.textContent = '';
      els.sketchMsg.classList.add('hidden');
    }
  }
  function redrawSketch(){
    if(!sketch.active) return;
    sketchT = V.drawSketch(els.ctop, {
      mode: sketch.mode === 'revolve' ? 'revolve' : (sketch.mode === 'plane' ? 'plane' : 'prism'), axis: sketch.axis, points: sketch.points, cursor: sketch.cursor,
      tool: sketch.tool, selected: sketch.selected, draft: sketch.draft, view: sketchView, plane: sketch.plane || null, side: sketch.mode === 'side' ? sketch.side : null,
      bg: ((sketch.mode === 'plane' && sketch.plane === 'xy') || sketch.mode === 'feature' || sketch.mode === 'side') && state.stock ? M.geom(state) : null, bg2d: sketch.mode === 'side' ? sideProjection() : null
    });
  }
  function snapScalar(v){
    const s = sketch.snap;
    if(!(s > 0)) return round3(Math.round(v * 10) / 10);
    return round3(Math.round(v / s) * s);
  }
  function snapPoint(w){
    return { x: snapScalar(w.x), y: snapScalar(w.y) };
  }
  function sketchPointFromEvent(e){
    if(!sketchT) return null;
    const r = els.ctop.getBoundingClientRect();
    const raw = sketchT.inv(e.clientX - r.left, e.clientY - r.top);
    if(!isFinite(raw.x) || !isFinite(raw.y)) return null;
    const pt = window.ZagSketches ? window.ZagSketches.snapPoint(raw, sketch, sketchT) : snapPoint(raw);
    if(Math.abs(pt.x) > M.MAX_COORD || Math.abs(pt.y) > M.MAX_COORD) return null;
    return pt;
  }
  function screenOfPoint(e){
    const r = els.ctop.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function sketchPointAt(sx, sy){
    if(!sketchT) return -1;
    let best = -1, bestD = 11;
    sketch.points.forEach((p, i) => {
      const s = sketchT.T(p.x, p.y);
      const d = Math.hypot(s.x - sx, s.y - sy);
      if(d <= bestD){ bestD = d; best = i; }
    });
    return best;
  }
  function renderSketchPoints(){
    els.sketchPoints.innerHTML = '';
    els.sketchPtsCount.textContent = String(sketch.points.length);
    if(!sketch.points.length){
      const d = document.createElement('div');
      d.className = 'pt-empty';
      d.textContent = 'Точек пока нет — кликните по виду сверху (или выберите прямоугольник / круг).';
      els.sketchPoints.appendChild(d);
      return;
    }
    sketch.points.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'pt-row' + (sketch.selected === i ? ' selected' : '');
      row.dataset.i = i;
      row.innerHTML = `<span class="pt-no">${i + 1}</span>
        <input data-px="x" type="number" step="0.5" value="${p.x}" aria-label="X точки ${i + 1}">
        <input data-px="y" type="number" step="0.5" value="${p.y}" aria-label="Y точки ${i + 1}">
        <button class="icon-btn" data-pdel type="button" title="Удалить точку ${i + 1}" aria-label="Удалить точку ${i + 1}">✕</button>`;
      row.addEventListener('pointerdown', e => {
        if(e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
        selectSketchPoint(i);
      });
      row.querySelectorAll('input').forEach(inp => {
        const ax = inp.dataset.px;
        inp.addEventListener('focus', () => selectSketchPoint(i));
        inp.addEventListener('input', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          if(isFinite(v) && Math.abs(v) <= M.MAX_COORD){
            if(ax === 'x') p.x = round3(v); else p.y = round3(v);
            syncSketchUI();
            redrawSketch();
          }
        });
        inp.addEventListener('blur', () => {
          inp.value = ax === 'x' ? p.x : p.y;
        });
      });
      row.querySelector('[data-pdel]').addEventListener('click', () => removeSketchPoint(i));
      els.sketchPoints.appendChild(row);
    });
  }

  function syncSketchPointInputs(i){
    const row = els.sketchPoints.querySelector(`.pt-row[data-i="${i}"]`);
    if(!row) return;
    const p = sketch.points[i];
    if(!p) return;
    const ix = row.querySelector('[data-px="x"]');
    const iy = row.querySelector('[data-px="y"]');
    if(ix) ix.value = p.x;
    if(iy) iy.value = p.y;
  }

  function selectSketchPoint(i){
    const idx = typeof i === 'number' && i >= 0 && i < sketch.points.length ? i : null;
    if(sketch.selected === idx) return;
    sketch.selected = idx;
    els.sketchPoints.querySelectorAll('.pt-row').forEach(r => {
      r.classList.toggle('selected', Number(r.dataset.i) === sketch.selected);
    });
    redrawSketch();
  }

  function removeSketchPoint(i){
    if(i < 0 || i >= sketch.points.length) return;
    sketch.points.splice(i, 1);
    if(sketch.selected === i) sketch.selected = null;
    else if(sketch.selected !== null && sketch.selected > i) sketch.selected--;
    renderSketchPoints();
    syncSketchUI();
    redrawSketch();
  }

  function undoSketchPoint(){
    if(!sketch.active) return;
    if(sketch.draft){
      sketch.draft = null;
      syncSketchUI();
      redrawSketch();
      return;
    }
    if(sketch.selected !== null){
      removeSketchPoint(sketch.selected);
      return;
    }
    if(!sketch.points.length) return;
    sketch.points.pop();
    renderSketchPoints();
    syncSketchUI();
    redrawSketch();
  }

  function finishSketchUI(){
    sketch.active = false; sketch.points = []; sketch.cursor = null; sketch.selected = null; sketch.draft = null;
    sketch.tool = 'poly'; sketchDrag = null; sketchT = null; sketch.plane = null; sketch.editId = null;
    hover = null; els.tip.style.display = 'none'; els.sketchMsg.textContent = ''; els.sketchMsg.classList.add('hidden');
  }
  function cancelSketch(){
    if(!sketch.active) return;
    finishSketchUI();
    syncUI();
    refresh();
  }

  function createFromSketch(){
    if(!sketch.active) return;
    const chk = sketchCheck();
    if(!chk.ok){ syncSketchUI(); return; }
    const pts = sketch.points.map(p => ({ x: p.x, y: p.y }));
    if(sketch.mode === 'plane'){
      if(!window.ZagSketches || !window.ZagSketches.commit(state, sketch)){ syncSketchUI(); return; }
      finishSketchUI(); syncUI(); refresh(); return;
    }
    if(sketch.mode === 'side'){
      if(!state.stock){ syncSketchUI(); return; }
      const depth = parseFloat(String(els.sketchH.value).replace(',', '.'));
      const g = M.geom(state);
      const side = sketch.side || 'front';
      const axis = side === 'left' || side === 'right' ? 'x' : 'y';
      const thick = axis === 'x' ? g.x1 - g.x0 : g.y1 - g.y0;
      const kind = sketch.featureKind === 'boss' ? 'boss' : 'cut';
      state.stock.sideFeatures = Array.isArray(state.stock.sideFeatures) ? state.stock.sideFeatures : [];
      state.stock.sideFeatures.push({ kind, shape: 'side', side, axis, points: pts.map(p => ({ x: round3(p.x), y: round3(p.y) })), depth, through: kind === 'cut' && depth >= thick - 1e-6 });
      finishSketchUI(); syncUI(); renderStockElements(); renderOps(); refresh(); return;
    }

    if(sketch.mode === 'feature'){
      if(!state.stock){ syncSketchUI(); return; }
      const depth = parseFloat(String(els.sketchH.value).replace(',', '.'));
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      state.stock.elements = Array.isArray(state.stock.elements) ? state.stock.elements : [];
      state.stock.elements.push({
        kind: sketch.featureKind === 'boss' ? 'boss' : 'cut', shape: 'prism',
        x: round3((Math.min(...xs) + Math.max(...xs)) / 2), y: round3((Math.min(...ys) + Math.max(...ys)) / 2),
        points: pts.map(p => ({ x: round3(p.x), y: round3(p.y) })), depth, through: false
      });
      finishSketchUI(); syncUI(); renderStockElements(); renderOps(); refresh(); return;
    }
    let stock;
    let origin;
    if(sketch.mode === 'prism'){
      const h = parseFloat(String(els.sketchH.value).replace(',', '.'));
      stock = M.stockFromSketch('prism', pts, { h });
      origin = { xy: 'sketch', z: 'top' };
    } else {
      stock = M.stockFromSketch('revolve', pts, { axis: sketch.axis });
      origin = { xy: 'sketch', z: 'axis' };
    }
    if(!stock){ syncSketchUI(); return; }

    /* при перерисовке эскиза сохраняем готовые отверстия и элементы заготовки (раньше они молча терялись) */
    const prevStock = state.stock;
    const prevHoles = prevStock && Array.isArray(prevStock.holes)
      ? prevStock.holes.map(h => JSON.parse(JSON.stringify(h)))
      : [];
    const prevElements = prevStock && Array.isArray(prevStock.elements)
      ? prevStock.elements.map(el => Object.assign({}, el))
      : [];
    const wasEmpty = !prevStock;
    if(wasEmpty){ state = M.emptyState(); state.setups = []; state.activeSetup = 0; }
    state.stock = stock;
    if(prevHoles.length) state.stock.holes = prevHoles;
    if(prevElements.length) state.stock.elements = prevElements;
    state.origin = origin;
    state.wcs = state.wcs || 'G54';
    if(!Array.isArray(state.ops)) state.ops = [];

    finishSketchUI();
    viewMode = 'top';
    syncUI();
    renderStockHoles();
    renderStockElements();
    renderOps();
    refresh();
  }

  function finishRectDraft(draft, pt){
    const x1 = Math.min(draft.x, pt.x), x2 = Math.max(draft.x, pt.x);
    const y1 = Math.min(draft.y, pt.y), y2 = Math.max(draft.y, pt.y);
    if(!(x2 - x1 > 1e-9 && y2 - y1 > 1e-9)) return false;
    sketch.points = [
      { x: round3(x1), y: round3(y1) },
      { x: round3(x2), y: round3(y1) },
      { x: round3(x2), y: round3(y2) },
      { x: round3(x1), y: round3(y2) }
    ];
    return true;
  }

  function finishCircleDraft(draft, pt){
    let r = Math.hypot(pt.x - draft.x, pt.y - draft.y);
    if(sketch.snap > 0) r = Math.round(r / sketch.snap) * sketch.snap;
    r = round3(r);
    if(!(r > 1e-9)) return false;
    const n = 48;
    sketch.points = [];
    for(let k = 0; k < n; k++){
      const a = Math.PI * 2 * k / n;
      sketch.points.push({ x: round3(draft.x + r * Math.cos(a)), y: round3(draft.y + r * Math.sin(a)) });
    }
    return true;
  }

  function handleSketchDown(e){
    if(e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey && e.pointerType === 'mouse')){
      sketchDrag = {
        kind: 'pan', id: e.pointerId,
        x: e.clientX, y: e.clientY,
        panX: sketchView.panX, panY: sketchView.panY
      };
      try{ els.ctop.setPointerCapture(e.pointerId); }catch(_){}
      e.preventDefault();
      return;
    }
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const pt = sketchPointFromEvent(e);
    if(!pt) return;
    sketch.cursor = pt;

    if(sketch.tool === 'poly'){
      const sc = screenOfPoint(e);
      const hit = sketchPointAt(sc.x, sc.y);
      if(hit >= 0){
        selectSketchPoint(hit);
        sketchDrag = { kind: 'point', id: e.pointerId, index: hit, moved: false };
        try{ els.ctop.setPointerCapture(e.pointerId); }catch(_){}
        redrawSketch();
        return;
      }
      const last = sketch.points[sketch.points.length - 1];
      if(!last || last.x !== pt.x || last.y !== pt.y){
        if(sketch.points.length < 500) sketch.points.push(pt);
      }
      sketch.selected = sketch.points.length - 1;
      renderSketchPoints();
      syncSketchUI();
      redrawSketch();
      return;
    }

    if(!sketch.draft){
      sketch.draft = pt;
      sketch.selected = null;
      selectSketchPoint(null);
      syncSketchUI();
      redrawSketch();
      return;
    }

    let done = false;
    if(sketch.tool === 'rect') done = finishRectDraft(sketch.draft, pt);
    else if(sketch.tool === 'circle') done = finishCircleDraft(sketch.draft, pt);
    if(!done) return;
    sketch.draft = null;
    sketch.selected = null;
    sketch.tool = 'poly';
    els.sketchTool.value = 'poly';
    renderSketchPoints();
    syncSketchUI();
    redrawSketch();
  }

  function handleSketchMove(e){
    if(sketchDrag && sketchDrag.id === e.pointerId){
      if(sketchDrag.kind === 'pan'){
        if(!sketchT) return;
        const dx = e.clientX - sketchDrag.x;
        const dy = e.clientY - sketchDrag.y;
        sketchView.panX = sketchDrag.panX - dx / sketchT.scale;
        sketchView.panY = sketchDrag.panY + dy / sketchT.scale;
        redrawSketch();
        return;
      }
      if(sketchDrag.kind === 'point'){
        const pt = sketchPointFromEvent(e);
        if(!pt) return;
        const i = sketchDrag.index;
        if(sketch.points[i]) sketch.points[i] = pt;
        sketchDrag.moved = true;
        sketch.cursor = pt;
        syncSketchPointInputs(i);
        syncSketchUI();
        redrawSketch();
        return;
      }
    }
    const pt = sketchPointFromEvent(e);
    if(!pt) return;
    if(!sketch.cursor || sketch.cursor.x !== pt.x || sketch.cursor.y !== pt.y){
      sketch.cursor = pt;
      redrawSketch();
    }
  }

  function endSketchDrag(e){
    if(sketchDrag && (e.pointerId === undefined || sketchDrag.id === e.pointerId)){
      try{ els.ctop.releasePointerCapture(sketchDrag.id); }catch(_){}
      sketchDrag = null;
    }
  }

  function zoomSketchAt(sx, sy, factor){
    if(!sketchT) return;
    const before = sketchT.inv(sx, sy);
    sketchView.zoom = clampNum(sketchView.zoom * factor, 0.35, 8);
    const ns = sketchT.baseScale * sketchView.zoom;
    sketchView.panX = before.x - (sx - sketchT.W / 2) / ns;
    sketchView.panY = before.y - (sketchT.H / 2 - sy) / ns;
    redrawSketch();
  }

  function fitSketchView(){
    if(!sketch.active) return;
    const r = els.ctop.getBoundingClientRect();
    const base = Math.max(0.8, Math.min(r.width, r.height) / 220);
    if(sketch.points.length >= 2){
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      sketch.points.forEach(p => {
        if(p.x < x0) x0 = p.x;
        if(p.x > x1) x1 = p.x;
        if(p.y < y0) y0 = p.y;
        if(p.y > y1) y1 = p.y;
      });
      const bw = Math.max(x1 - x0, 10), bh = Math.max(y1 - y0, 10);
      const need = Math.min((r.width - 100) / bw, (r.height - 130) / bh);
      sketchView.zoom = clampNum(need / base, 0.35, 8);
      sketchView.panX = (x0 + x1) / 2;
      sketchView.panY = (y0 + y1) / 2;
    } else {
      sketchView.zoom = 1;
      sketchView.panX = 0;
      sketchView.panY = 0;
    }
    redrawSketch();
  }

  els.sketchH.addEventListener('input', () => { if(sketch.active) syncSketchUI(); });
  els.sketchAxis.addEventListener('change', () => {
    if(!sketch.active) return;
    sketch.axis = els.sketchAxis.value === 'y' ? 'y' : 'x';
    syncSketchUI();
    redrawSketch();
  });
  els.sketchTool.addEventListener('change', () => {
    if(!sketch.active) return;
    const v = els.sketchTool.value;
    sketch.tool = v === 'rect' || v === 'circle' ? v : 'poly';
    sketch.draft = null;
    syncSketchUI();
    redrawSketch();
  });
  els.sketchSnap.addEventListener('change', () => {
    if(!sketch.active) return;
    const v = parseFloat(els.sketchSnap.value);
    sketch.snap = isFinite(v) && v > 0 ? v : 0;
    redrawSketch();
  });
  if(els.sketchSide) els.sketchSide.addEventListener('change', () => {
    if(!sketch.active || sketch.mode !== 'side') return;
    sketch.side = els.sketchSide.value;
    let sc = sideCenter();
    sketchView.panX = sc.x; sketchView.panY = sc.y;
    redrawSketch();
  });
  els.sketchCreate.addEventListener('click', createFromSketch);
  els.sketchUndo.addEventListener('click', undoSketchPoint);
  els.sketchCancel.addEventListener('click', cancelSketch);

  els.sketchZoomIn.addEventListener('click', () => {
    if(!sketch.active || !sketchT) return;
    zoomSketchAt(sketchT.W / 2, sketchT.H / 2, 1.25);
  });
  els.sketchZoomOut.addEventListener('click', () => {
    if(!sketch.active || !sketchT) return;
    zoomSketchAt(sketchT.W / 2, sketchT.H / 2, 0.8);
  });
  els.sketchZoomFit.addEventListener('click', fitSketchView);

  document.addEventListener('keydown', e => {
    if(!sketch.active) return;
    const tag = e.target && e.target.tagName;
    if(tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if(e.key === 'Enter'){
      e.preventDefault();
      if(!els.sketchCreate.disabled) createFromSketch();
    } else if(e.key === 'Backspace' || e.key === 'Delete'){
      e.preventDefault();
      if(sketch.selected !== null) removeSketchPoint(sketch.selected);
      else undoSketchPoint();
    } else if(e.key === 'Escape'){
      e.preventDefault();
      if(sketch.draft){
        sketch.draft = null;
        syncSketchUI();
        redrawSketch();
      } else {
        cancelSketch();
      }
    } else if(sketch.selected !== null && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')){
      e.preventDefault();
      const step = sketch.snap > 0 ? sketch.snap : 1;
      const p = sketch.points[sketch.selected];
      if(!p) return;
      if(e.key === 'ArrowLeft') p.x = round3(p.x - step);
      if(e.key === 'ArrowRight') p.x = round3(p.x + step);
      if(e.key === 'ArrowUp') p.y = round3(p.y + step);
      if(e.key === 'ArrowDown') p.y = round3(p.y - step);
      syncSketchPointInputs(sketch.selected);
      syncSketchUI();
      redrawSketch();
    }
  });

  els.redrawPrism.addEventListener('click', () => {
    if(!state.stock || state.stock.shape !== 'prism') return;
    startSketch('prism', { points: state.stock.points.map(p => ({ x: p.x, y: p.y })), h: state.stock.z });
  });
  els.redrawRevolve.addEventListener('click', () => {
    if(!state.stock || state.stock.shape !== 'revolve') return;
    startSketch('revolve', { points: state.stock.points.map(p => ({ x: p.x, y: p.y })), axis: state.stock.axis || 'x' });
  });

  /* ---------- добавление элементов ---------- */

  function stockCenter(){
    if(!state.stock) return { x: 0, y: 0, w: 0, h: 0 };
    const g = M.geom(state);
    return {
      x: Math.round(((g.x0 + g.x1) / 2) * 10) / 10,
      y: Math.round(((g.y0 + g.y1) / 2) * 10) / 10,
      w: g.x1 - g.x0,
      h: g.y1 - g.y0
    };
  }
  function sideProjection(){
    if(!state.stock) return null;
    const g = M.geom(state); if(!g) return null;
    const side = sketch.side || 'front';
    const u0 = side === 'left' || side === 'right' ? g.y0 : g.x0;
    const u1 = side === 'left' || side === 'right' ? g.y1 : g.x1;
    return [{ x: u0, y: g.z0 }, { x: u1, y: g.z0 }, { x: u1, y: g.z1 }, { x: u0, y: g.z1 }];
  }
  function sideCenter(){
    const p = sideProjection();
    if(!p) return { x: 0, y: 0 };
    return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[2].y) / 2 };
  }

  els.addStockHole.addEventListener('click', () => {
    if(!state.stock) return;
    const c = stockCenter();
    state.stock.holes.push({ x: c.x, y: c.y, d: 20, depth: 5, through: true, steps: [] });
    hover = null;
    renderStockHoles();
    refresh();
    const last = els.stockHoles.lastElementChild;
    if(last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
  });

  els.addHole.addEventListener('click', () => {
    if(!state.stock) return;
    const c = stockCenter();
    state.ops.push({
      type: 'hole', x: c.x, y: c.y, d: 8.5, depth: 5, through: true,
      toolId: 'drill-8.5', toolD: 8.5
    });
    ensureOpToolInMagazine(state.ops[state.ops.length - 1]);
    hover = null;
    renderOps();
    refresh();
    const last = els.ops.lastElementChild;
    if(last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
  });

  els.addThread.addEventListener('click', () => {
    if(!state.stock) return;
    const c = stockCenter();
    state.ops.push({
      type: 'thread', x: c.x, y: c.y, d: 6, depth: 5, through: true,
      toolId: 'tap-m6', toolD: 6
    });
    ensureOpToolInMagazine(state.ops[state.ops.length - 1]);
    hover = null;
    renderOps();
    refresh();
    const last = els.ops.lastElementChild;
    if(last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
  });

  els.addPocket.addEventListener('click', () => {
    if(!state.stock) return;
    const c = stockCenter();
    const w = Math.round(Math.max(5, Math.min(40, c.w * 0.4)) * 10) / 10;
    const h = Math.round(Math.max(5, Math.min(24, c.h * 0.4)) * 10) / 10;
    state.ops.push({
      type: 'pocket', x: c.x, y: c.y, w, h, r: Math.min(5, w / 2, h / 2),
      depth: 4, toolId: 'mill-10', toolD: 10
    });
    ensureOpToolInMagazine(state.ops[state.ops.length - 1]);
    hover = null;
    renderOps();
    refresh();
    const last = els.ops.lastElementChild;
    if(last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
  });

  function pushOp(op){
    const item = Object.assign({ s: null, f: null, ap: null, passes: null }, op);
    state.ops.push(item);
    ensureOpToolInMagazine(item);
    hover = null;
    renderOps();
    refresh();
    const last = els.ops.lastElementChild;
    if(last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
  }

  els.addFace.addEventListener('click', () => {
    if(!state.stock) return;
    pushOp({ type: 'face', depth: 1, finish: false, finishAllowance: 0.3, stepover: 0.75, toolId: 'face-63-eap', toolD: 63 });
  });

  els.addSlot.addEventListener('click', () => {
    if(!state.stock) return;
    const c = stockCenter();
    pushOp({ type: 'slot', y: c.y, depth: 4, toolId: 'mill-10', toolD: 10 });
  });

  els.addChamferOuter.addEventListener('click', () => {
    if(!state.stock) return;
    pushOp({ type: 'chamfer_outer', depth: 1, toolId: 'mill-10', toolD: 10 });
  });

  els.addChamferHole.addEventListener('click', () => {
    if(!state.stock) return;
    const sources = availableHoleSources('chamfer_hole', null);
    const c = stockCenter();
    if(sources.length){
      const src = sources[sources.length - 1];
      const tool = pickChamferTool(src.topD);
      const info = M.holeSourceInfo(state, src.ref);
      const depth = info ? Math.round(Math.max(0.1, Math.min(1, info.topAvail)) * 10) / 10 : 1;
      pushOp({
        type: 'chamfer_hole', x: src.x, y: src.y, edgeD: src.topD, depth,
        holeRef: src.ref, toolId: tool.toolId, toolD: tool.toolD
      });
    } else {
      pushOp({ type: 'chamfer_hole', x: c.x, y: c.y, edgeD: 20, depth: 1, holeRef: null, toolId: 'mill-10', toolD: 10 });
    }
  });
  els.addStep.addEventListener('click', () => {
    if(!state.stock) return;
    const sources = availableHoleSources('step', null);
    const c = stockCenter();
    const g = M.geom(state);
    const H = g.z1 - g.z0;
    if(sources.length){
      const src = sources[sources.length - 1];
      const pilotD = src.baseD;
      const stepD = Math.max(Math.round((src.topD + 5) * 2) / 2, Math.round((pilotD + 5) * 2) / 2);
      const tool = pickStepTool(pilotD, stepD);
      const info = M.holeSourceInfo(state, src.ref);
      const avail = info ? info.avail : H;
      const depth = Math.round(Math.min(3, Math.max(0.5, H * 0.3), Math.max(0.5, avail - 0.2)) * 10) / 10;
      pushOp({
        type: 'step', x: src.x, y: src.y, pilotD, stepD, depth,
        holeRef: src.ref, toolId: tool.toolId, toolD: tool.toolD
      });
    } else {
      const pilotD = 8.5, stepD = 14;
      const tool = pickStepTool(pilotD, stepD);
      pushOp({ type: 'step', x: c.x, y: c.y, pilotD, stepD, depth: 3, holeRef: null, toolId: tool.toolId, toolD: tool.toolD });
    }
  });
  /* ---------- элементы заготовки: добавление, размещение ---------- */
  function elementSpec(kind, shape, g){
    const W = Math.max(1, g.x1 - g.x0), H = Math.max(1, g.y1 - g.y0);
    const stockH = Math.max(0.1, g.z1 - g.z0);
    const depth = kind === 'boss'
      ? Math.min(5, Math.max(0.1, stockH * 0.8))
      : Math.min(3, Math.max(0.1, stockH * 0.8));
    const base = { kind, shape, depth: Math.round(depth * 10) / 10, through: false };
    if(shape === 'cyl'){
      const d = Math.round(Math.max(2, Math.min(16, W * 0.25, H * 0.25)) * 2) / 2;
      return Object.assign(base, { d });
    }
    const w = Math.round(Math.max(4, Math.min(24, W * 0.3)) * 10) / 10;
    const h = Math.round(Math.max(4, Math.min(16, H * 0.3)) * 10) / 10;
    return Object.assign(base, { w, h, r: Math.min(2, w / 2, h / 2) });
  }
  function elementFits(g, el){
    if(g.shape === 'revolve') return false;
    return M.elementFootprint(el, 24).every(p => M.stockInsideDist(g, p.x, p.y) >= 0.2);
  }
  /* Если контур не влезает в заготовку в точке клика — сдвигаем точку по отрезку
     к центру заготовки до первого вписывания (с округлением до 0.1 мм). */
  function fitPointInside(g, x, y, fits){
    const r1 = v => Math.round(v * 10) / 10;
    if(fits(x, y)) return { x: r1(x), y: r1(y) };
    const cx = g.cx, cy = g.cy;
    if(!fits(cx, cy)) return { x: r1(x), y: r1(y) };
    let lo = 0, hi = 1, best = { x: cx, y: cy };
    for(let k = 0; k < 28; k++){
      const mid = (lo + hi) / 2;
      const px = cx + (x - cx) * mid, py = cy + (y - cy) * mid;
      if(fits(px, py)){ lo = mid; best = { x: px, y: py }; }
      else hi = mid;
    }
    return { x: r1(best.x), y: r1(best.y) };
  }
  function pickEndmillFor(minSide){
    const fits = T.listFor('pocket').filter(t => t.d <= minSide + 1e-9);
    if(fits.length){
      const best = fits[fits.length - 1];
      return { toolId: best.id, toolD: best.d };
    }
    return { toolId: 'custom', toolD: Math.max(0.5, Math.round(Math.min(minSide, 10) * 2) / 2) };
  }
  function addElementAt(kind, shape, wx, wy){
    if(!state.stock) return;
    const g = M.geom(state);
    if(g.shape === 'revolve'){
      window.alert('Элементы заготовки недоступны для тела вращения (верх не плоский).');
      return;
    }
    const el = elementSpec(kind, shape, g);
    const pos = fitPointInside(g, wx, wy, (px, py) => elementFits(g, Object.assign({}, el, { x: px, y: py })));
    el.x = pos.x; el.y = pos.y;
    state.stock.elements = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    state.stock.elements.push(el);
    hover = null;
    renderStockElements();
    refresh();
    const last = els.stockElements.lastElementChild;
    if(last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
  }
  if(els.addContourBoss) els.addContourBoss.addEventListener('click', () => startSketch('boss', { h: 3 }));
  if(els.addContourCut) els.addContourCut.addEventListener('click', () => startSketch('cut', { h: 3 }));
  if(els.addSideCut) els.addSideCut.addEventListener('click', () => startSketch('side-cut', { h: 4 }));
  if(els.addSideBoss) els.addSideBoss.addEventListener('click', () => startSketch('side-boss', { h: 4 }));
  els.addBoss.addEventListener('click', () => {
    if(!state.stock) return;
    const g = M.geom(state);
    addElementAt('boss', 'cyl', g.cx, g.cy);
  });
  els.addCutout.addEventListener('click', () => {
    if(!state.stock) return;
    const g = M.geom(state);
    addElementAt('cut', 'box', g.cx, g.cy);
  });
  /* ---------- фаска/ступень по выбранному источнику ---------- */
  function addChamferForSource(ref){
    const info = M.holeSourceInfo(state, ref, M.geom(state));
    if(!info) return;
    const tool = pickChamferTool(info.topD);
    const depth = Math.round(Math.max(0.1, Math.min(1, info.topAvail)) * 10) / 10;
    pushOp({
      type: 'chamfer_hole', x: info.x, y: info.y, edgeD: info.topD, depth,
      holeRef: ref, toolId: tool.toolId, toolD: tool.toolD
    });
  }
  function addStepForSource(ref){
    const g = M.geom(state);
    const info = M.holeSourceInfo(state, ref, g);
    if(!info || !(info.baseD > 0)) return;
    const H = g.z1 - g.z0;
    const pilotD = info.baseD;
    const stepD = Math.max(Math.round((info.topD + 5) * 2) / 2, Math.round((pilotD + 5) * 2) / 2);
    const tool = pickStepTool(pilotD, stepD);
    const depth = Math.round(Math.min(3, Math.max(0.5, H * 0.3), Math.max(0.5, info.avail - 0.2)) * 10) / 10;
    pushOp({
      type: 'step', x: info.x, y: info.y, pilotD, stepD, depth,
      holeRef: ref, toolId: tool.toolId, toolD: tool.toolD
    });
  }
  /* ---------- меню по двойному клику на грань ---------- */
  function closeFaceMenu(){
    if(!els.faceMenu) return;
    els.faceMenu.classList.add('hidden');
    els.faceMenu.innerHTML = '';
    menuHit = null;
  }
  function openFaceMenu(hit, clientX, clientY){
    if(!hit || !state.stock) return;
    closeFaceMenu();
    menuHit = hit;
    const menu = els.faceMenu;
    const g = M.geom(state);
    const addHead = (title, sub) => {
      const h = document.createElement('div');
      h.className = 'fm-head';
      h.innerHTML = `<div class="fm-title">${esc(title)}</div>${sub ? `<div class="fm-sub">${sub}</div>` : ''}`;
      menu.appendChild(h);
    };
    const addSec = text => {
      const s = document.createElement('div');
      s.className = 'fm-sec';
      s.textContent = text;
      menu.appendChild(s);
    };
    const addNote = text => {
      const n = document.createElement('div');
      n.className = 'fm-note';
      n.textContent = text;
      menu.appendChild(n);
    };
    const addBtn = (label, hint, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-item';
      b.setAttribute('role', 'menuitem');
      b.innerHTML = esc(label) + (hint ? `<small>${esc(hint)}</small>` : '');
      if(!fn) b.disabled = true;
      else b.addEventListener('click', () => { closeFaceMenu(); fn(); });
      menu.appendChild(b);
      return b;
    };
    const elements = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    if(hit.kind === 'hole' || hit.kind === 'holeop'){
      const ref = hit.kind === 'hole' ? { kind: 'stock', index: hit.index } : { kind: 'op', index: hit.index };
      const info = M.holeSourceInfo(state, ref, g);
      if(!info){ closeFaceMenu(); return; }
      const what = hit.kind === 'hole'
        ? `Готовое отверстие Г${hit.index + 1}`
        : (info.opType === 'thread' ? `Резьба · операция ${hit.index + 1}` : `Сверление · операция ${hit.index + 1}`);
      addHead(`${what} · Ø${M.fmt(info.topD)}`,
        `X ${M.fmt(info.x)} · Y ${M.fmt(info.y)} · ${info.through ? 'сквозное' : 'глуб. ' + M.fmt(info.avail)}${info.topD !== info.baseD ? ` · основание Ø${M.fmt(info.baseD)}` : ''}`);
      addSec('Обработка по отверстию');
      const short = hit.kind === 'hole' ? 'Г' + (hit.index + 1) : 'оп. ' + (hit.index + 1);
      addBtn(`Фаска по отверстию (${short})`, 'по верхней кромке; фреза подберётся сама', () => addChamferForSource(ref));
      if(hit.kind === 'hole' || info.opType === 'hole'){
        addBtn('Ступень в отверстии', 'внутренняя цилиндрическая ступень; фреза входит в отверстие', () => addStepForSource(ref));
      } else {
        addNote('Ступень по резьбе не делается — только по отверстию.');
      }
      addNote('Координаты и Ø операции привязаны к отверстию-источнику.');
    } else if(hit.kind === 'el'){
      const el = elements[hit.index];
      if(!el){ closeFaceMenu(); return; }
      const label = M.elementLabel(elements, hit.index);
      const isBoss = el.kind === 'boss';
      const dims = el.shape === 'cyl'
        ? `Ø${M.fmt(el.d)}`
        : `${M.fmt(el.w)}×${M.fmt(el.h)}${el.r > 0 ? ' R' + M.fmt(el.r) : ''}`;
      addHead(`${isBoss ? 'Выступ' : 'Вырез'} ${label}${hit.side ? ' · боковая грань' : ''}`,
        `X ${M.fmt(el.x)} · Y ${M.fmt(el.y)} · ${dims} · ${isBoss ? 'высота ' + M.fmt(el.depth) : (el.through ? 'сквозной' : 'глуб. ' + M.fmt(el.depth))}`);
      addSec('Элемент заготовки');
      addBtn(`Удалить ${isBoss ? 'выступ' : 'вырез'} ${label}`, 'вернуть заготовку без этого элемента', () => {
        state.stock.elements.splice(hit.index, 1);
        hover = null;
        renderStockElements();
        refresh();
      });
      addNote('Параметры — в карточке «Заготовка» → «Элементы заготовки».');
    } else if(hit.kind === 'side'){
      addHead('Боковая грань заготовки', 'наружный контур');
      addSec('Обработка');
      if(g.shape === 'revolve'){
        addNote('Для тела вращения наружная фаска недоступна.');
      } else {
        addBtn('Фаска наружного контура', 'проход по наружному контуру, фреза Ø10', () => {
          pushOp({ type: 'chamfer_outer', depth: 1, toolId: 'mill-10', toolD: 10 });
        });
      }
      if(g.shape === 'revolve') addNote('Для тела вращения эскиз на боковой грани недоступен.');
      else {
      addSec('Эскиз на боковой грани');
      const dF = g.y0 - hit.y, dB = hit.y - g.y1, dL = g.x0 - hit.x, dR = hit.x - g.x1;
      const sMax = Math.max(dF, dB, dL, dR); const sName = sMax <= 0 ? 'front' : (sMax === dF ? 'front' : sMax === dB ? 'back' : sMax === dL ? 'left' : 'right');
      const sRu = { front: 'спереди', back: 'сзади', left: 'слева', right: 'справа' }[sName];
      addBtn('Вырез по эскизу на грани', 'контур на грани ' + sRu + '; глубина/сквозной — в эскизе', () => startSketch('side-cut', { h: 4, side: sName }));
      addBtn('Выступ по эскизу на грани', 'контур на грани ' + sRu + '; выступ от грани', () => startSketch('side-boss', { h: 4, side: sName }));
      addNote('Грани: спереди/сзади/слева/справа. Ориентир выбран по точке клика — при необходимости смените грань в панели эскиза.');
      }
    } else if(hit.kind === 'top'){
      const bosses = elements.filter(el => el.kind === 'boss');
      const pt = { x: hit.x, y: hit.y };
      addHead('Верхняя грань заготовки', `X ${M.fmt(hit.x)} · Y ${M.fmt(hit.y)}`);
      addSec('Обработка в этой точке');
      addBtn('Торцевание верхней грани',
        bosses.length ? 'сначала уберите выступы заготовки' : 'вся верхняя грань, глубина 1 мм',
        bosses.length ? null : () => pushOp({ type: 'face', depth: 1, finish: false, finishAllowance: 0.3, stepover: 0.75, toolId: 'face-63-eap', toolD: 63 }));
      addBtn('Сверление Ø8.5 здесь', 'сквозное отверстие, сверло Ø8.5', () => {
        const pos = fitPointInside(g, pt.x, pt.y, (px, py) => M.stockInsideDist(g, px, py) >= 8.5 / 2 + 0.2);
        pushOp({ type: 'hole', x: pos.x, y: pos.y, d: 8.5, depth: 5, through: true, toolId: 'drill-8.5', toolD: 8.5 });
      });
      addBtn('Карман здесь', 'карман до 40×24 R5, глубина 4, фреза подберётся по размеру', () => {
        const c = stockCenter();
        const w = Math.round(Math.max(5, Math.min(40, c.w * 0.4)) * 10) / 10;
        const h = Math.round(Math.max(5, Math.min(24, c.h * 0.4)) * 10) / 10;
        const r = Math.min(5, w / 2, h / 2);
        const tool = pickEndmillFor(Math.min(w, h));
        const pos = fitPointInside(g, pt.x, pt.y, (px, py) =>
          M.roundedRectPoints(px, py, w, h, r, 16).every(q => M.stockInsideDist(g, q.x, q.y) >= 0.2));
        pushOp({ type: 'pocket', x: pos.x, y: pos.y, w, h, r, depth: 4, toolId: tool.toolId, toolD: tool.toolD });
      });
      if(g.shape === 'revolve'){
        addSec('Элемент заготовки');
        addNote('Для тела вращения выступы и вырезы недоступны (верх не плоский).');
      } else {
        addSec('Элемент заготовки · выдавливание');
        addBtn('Выступ цилиндром', 'вверх от верхней грани; Ø и высота — в карточке', () => addElementAt('boss', 'cyl', pt.x, pt.y));
        addBtn('Выступ бруском', 'вверх от верхней грани; размеры — в карточке', () => addElementAt('boss', 'box', pt.x, pt.y));
        addBtn('Вырез цилиндром', 'вниз в тело заготовки; Ø и глубина — в карточке', () => addElementAt('cut', 'cyl', pt.x, pt.y));
        addBtn('Вырез бруском', 'вниз в тело заготовки; размеры — в карточке', () => addElementAt('cut', 'box', pt.x, pt.y));
        addSec('Эскиз на верхней грани');
        addBtn('Вырез по эскизу на грани', 'контур на грани; глубина — в эскизе', () => startSketch('cut', { h: 6 }));
        addBtn('Выступ по эскизу на грани', 'контур на грани; выступ вверх', () => startSketch('boss', { h: 3 }));
      }
      addNote('Элементы — часть заготовки; операции, задевающие выступ, блокируются проверкой.');
    } else {
      closeFaceMenu();
      return;
    }
    menu.classList.remove('hidden');
    const vw = window.innerWidth || 1200, vh = window.innerHeight || 800;
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    const topMin = 54;
    let left = clientX + 8, top = clientY + 8;
    if(left + mw > vw - 8) left = Math.max(8, clientX - mw - 8);
    if(top + mh > vh - 8) top = clientY - mh - 8;
    left = Math.max(8, Math.min(left, vw - mw - 8));
    top = Math.max(topMin, Math.min(top, Math.max(topMin, vh - mh - 8)));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    els.tip.style.display = 'none';
  }
  /* ---------- кнопки ---------- */
  els.preset.addEventListener('click', () => applyState(M.defaultState()));
  els.clear.addEventListener('click', () => {
    if(!state.stock) return;
    state.ops = [];
    hover = null;
    renderOps();
    refresh();
  });
  els.copy.addEventListener('click', async () => {
    const done = () => {
      els.copy.textContent = 'Скопировано';
      setTimeout(() => { els.copy.textContent = 'Копировать'; }, 1200);
    };
    const fail = () => {
      els.copy.textContent = 'Не удалось';
      setTimeout(() => { els.copy.textContent = 'Копировать'; }, 1600);
    };
    try{
      await navigator.clipboard.writeText(summaryCopy);
      done();
    }catch(_){
      const ta = document.createElement('textarea');
      ta.value = summaryCopy;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try{ ok = document.execCommand('copy'); }catch(__){ ok = false; }
      ta.remove();
      if(ok) done(); else fail();
    }
  });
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
  els.exportStep.addEventListener('click', () => {
    if(!state.stock) return;
    try{
      const res = window.ZagExport.buildSTEP(state);
      downloadText(res.fileName, res.text, 'model/step');
      if(res.skipped && res.skipped.length){
        alert('STEP сохранён, но часть элементов не вошла: ' + res.skipped.join('; '));
      }
    }catch(err){
      alert('Не удалось собрать STEP: ' + err.message);
    }
  });
  /* ---------- 3D: вращение и масштаб ---------- */
  let raf3d = 0;
  function schedule3D(){
    if(!state.stock || sketch.active) return;
    if(raf3d) return;
    raf3d = window.requestAnimationFrame(() => {
      raf3d = 0;
      if(state.stock && !sketch.active) view3dInfo = drawMain3D(resultModeOn());
    });
  }
  function resetView3D(){ view.az = -55; view.el = 28; view.zoom = 1; view.panX = 0; view.panY = 0; schedule3D(); }
  let drag = null;
  els.c3d.addEventListener('pointerdown', e => {
    if(!state.stock || sketch.active) return;
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try{ els.c3d.setPointerCapture(e.pointerId); }catch(_){}
    els.c3d.style.cursor = 'grabbing';
  });
  els.c3d.addEventListener('pointermove', e => {
    if(!drag || e.pointerId !== drag.id) return;
    const dxp = e.clientX - drag.x;
    const dyp = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    view.az -= dxp * 0.45;
    view.el = Math.max(-85, Math.min(85, view.el + dyp * 0.4));
    schedule3D();
  });
  function endDrag(){
    if(drag){
      try{ els.c3d.releasePointerCapture(drag.id); }catch(_){}
      drag = null;
      els.c3d.style.cursor = 'grab';
    }
  }
  els.c3d.addEventListener('pointerup', endDrag);
  els.c3d.addEventListener('pointercancel', endDrag);
  els.c3d.addEventListener('wheel', e => {
    if(!state.stock || sketch.active) return;
    e.preventDefault();
    const r = els.c3d.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const z0 = view.zoom, z1 = Math.max(0.45, Math.min(3.5, z0 * Math.exp(-e.deltaY * 0.0012)));
    const ratio = z1 / z0, nx = mx - r.width / 2, ny = my - r.height / 2;
    view.panX = nx - (nx - (view.panX || 0)) * ratio; view.panY = ny - (ny - (view.panY || 0)) * ratio;
    view.zoom = z1; schedule3D();
  }, { passive: false });
  els.c3d.addEventListener('dblclick', e => {
    if(!state.stock || sketch.active) return;
    closeFaceMenu();
    const r = els.c3d.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const hit = view3dInfo && view3dInfo.pick ? view3dInfo.pick(mx, my) : null;
    if(hit){
      e.preventDefault();
      openFaceMenu(hit, e.clientX, e.clientY);
    } else {
      resetView3D();
    }
  });
  els.c3d.addEventListener('keydown', e => {
    if(!state.stock || sketch.active) return;
    let used = true;
    if(e.key === 'ArrowLeft') view.az += 6;
    else if(e.key === 'ArrowRight') view.az -= 6;
    else if(e.key === 'ArrowUp') view.el = Math.max(-85, view.el - 4);
    else if(e.key === 'ArrowDown') view.el = Math.min(85, view.el + 4);
    else if(e.key === '+' || e.key === '=') view.zoom = Math.min(3.5, view.zoom * 1.1);
    else if(e.key === '-' || e.key === '_') view.zoom = Math.max(0.45, view.zoom / 1.1);
    else if(e.key === '0' || e.key === 'Home'){ view.az = -55; view.el = 28; view.zoom = 1; view.panX = 0; view.panY = 0; }
    else used = false;
    if(used){ e.preventDefault(); schedule3D(); }
  });
  /* ---------- переключатель вида 2D ---------- */
  els.viewBtn.addEventListener('click', () => {
    if(!state.stock || sketch.active) return;
    closeFaceMenu();
    const i = VIEW_ORDER.indexOf(viewMode);
    viewMode = VIEW_ORDER[(i + 1) % VIEW_ORDER.length];
    hover = null;
    els.tip.style.display = 'none';
    updateViewButton();
    redraw2d();
  });
  /* ---------- наведение и подсказки (вид сверху) ---------- */
  function hitAt(mx, my){
    if(!topT || !state.stock || topT.locked) return null;
    const rx = (mx - topT.ox) / topT.scale, ry = (topT.oy - my) / topT.scale;
    const mp = topT.inv ? topT.inv(rx, ry) : { x: rx, y: ry };
    const wx = mp.x, wy = mp.y;
    const tol = 6 / topT.scale;
    const g = M.geom(state);
    for(let i = state.ops.length - 1; i >= 0; i--){
      const op = state.ops[i];
      const t = M.toolFor(op, state.tools);
      if(op.type === 'hole' || op.type === 'thread'){
        if(Math.hypot(wx - op.x, wy - op.y) <= Math.max(op.d / 2, tol)) return { kind: 'op', index: i };
      } else if(op.type === 'pocket'){
        const rr = M.effectivePocketRadius(op);
        const qx = Math.abs(wx - op.x) - (op.w / 2 - rr);
        const qy = Math.abs(wy - op.y) - (op.h / 2 - rr);
        const sdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
        if(sdf <= 0) return { kind: 'op', index: i };
      } else if(op.type === 'face'){
        const d = M.stockInsideDist(g, wx, wy);
        if(Math.abs(d) <= Math.max(t.d / 2, tol)) return { kind: 'op', index: i };
      } else if(op.type === 'slot'){
        const half = t.d / 2;
        if(wy >= op.y - half - tol && wy <= op.y + half + tol && wx >= g.x0 - tol && wx <= g.x1 + tol) return { kind: 'op', index: i };
      } else if(op.type === 'chamfer_outer'){
        const d = M.stockInsideDist(g, wx, wy);
        if(d >= 0 && d <= Math.max(t.d / 2, tol)) return { kind: 'op', index: i };
      } else if(op.type === 'chamfer_hole'){
        if(Math.hypot(wx - op.x, wy - op.y) <= Math.max(op.edgeD / 2, tol)) return { kind: 'op', index: i };
      } else if(op.type === 'step'){
        if(Math.hypot(wx - op.x, wy - op.y) <= Math.max(op.stepD / 2, tol)) return { kind: 'op', index: i };
      }
    }
    const elList = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    for(let i = elList.length - 1; i >= 0; i--){
      if(M.elementInsideDist(elList[i], wx, wy) >= -tol) return { kind: 'el', index: i };
    }
    const holes = state.stock.holes;
    for(let j = holes.length - 1; j >= 0; j--){
      const h = holes[j];
      if(Math.hypot(wx - h.x, wy - h.y) <= Math.max(M.stockHoleMaxD(h) / 2, 6 / topT.scale)) return { kind: 'sh', index: j };
    }
    return null;
  }
  function sameHover(a, b){
    if(!a || !b) return a === b;
    return a.kind === b.kind && a.index === b.index;
  }
  function showTip(h, mx, my, vr){
    if(!h || h.index < 0 || !state.stock){
      els.tip.style.display = 'none';
      return;
    }
    const lines = [];
    if(h.kind === 'sh'){
      const sh = state.stock.holes[h.index];
      if(!sh){ els.tip.style.display = 'none'; return; }
      const issues = validation.holeIssues[h.index] || [];
      const steps = Array.isArray(sh.steps) ? sh.steps : [];
      lines.push(`<b>Готовое отверстие Г${h.index + 1}</b>`);
      lines.push(`<span class="tip-stock">часть заготовки — уже есть</span>`);
      lines.push(`X ${M.fmt(sh.x)} · Y ${M.fmt(sh.y)}<br>Ø${M.fmt(sh.d)} · ${sh.through ? 'сквозное' : 'глубина ' + M.fmt(sh.depth)}`);
      if(steps.length){
        lines.push(`ступени: ${steps.map(st => `Ø${M.fmt(st.d)}×${M.fmt(st.depth)}`).join(', ')}`);
      }
      issues.forEach(msg => lines.push(`<span class="bad">! ${esc(msg)}</span>`));
    } else if(h.kind === 'el'){
      const list = Array.isArray(state.stock.elements) ? state.stock.elements : [];
      const el = list[h.index];
      if(!el){ els.tip.style.display = 'none'; return; }
      const isBoss = el.kind === 'boss';
      const dims = el.shape === 'cyl'
        ? `Ø${M.fmt(el.d)}`
        : `${M.fmt(el.w)}×${M.fmt(el.h)}${el.r > 0 ? ' R' + M.fmt(el.r) : ''}`;
      lines.push(`<b>${isBoss ? 'Выступ' : 'Вырез'} ${M.elementLabel(list, h.index)}</b>`);
      lines.push(`<span class="tip-el">элемент заготовки — выдавливание</span>`);
      lines.push(`X ${M.fmt(el.x)} · Y ${M.fmt(el.y)} · ${dims}<br>${isBoss ? 'высота ' + M.fmt(el.depth) + ' вверх' : (el.through ? 'сквозной' : 'глуб. ' + M.fmt(el.depth) + ' вниз')}`);
      const eIssues = (validation.elementIssues && validation.elementIssues[h.index]) || [];
      eIssues.forEach(msg => lines.push(`<span class="bad">! ${esc(msg)}</span>`));
    } else {
      const op = state.ops[h.index];
      if(!op){ els.tip.style.display = 'none'; return; }
      const t = M.toolFor(op, state.tools);
      const entry = plan.map.get(t.key);
      const issues = validation.opIssues[h.index] || [];
      const opKind = (window.ZagCam.OP_LABELS[op.type] || 'Операция');
      lines.push(`<b>Операция ${h.index + 1} · ${opKind}</b>`);
      if(op.type === 'hole' || op.type === 'thread'){
        lines.push(`X ${M.fmt(op.x)} · Y ${M.fmt(op.y)}<br>Ø${M.fmt(op.d)} · ${op.through ? 'сквозное' : 'глубина ' + M.fmt(op.depth)}`);
      } else if(op.type === 'pocket'){
        const rr = M.effectivePocketRadius(op);
        lines.push(`X ${M.fmt(op.x)} · Y ${M.fmt(op.y)}<br>${M.fmt(op.w)}×${M.fmt(op.h)} · R${M.fmt(rr)} · глуб. ${M.fmt(op.depth)}`);
      } else if(op.type === 'face'){
        lines.push(`Верхняя грань · глуб. ${M.fmt(op.depth)}${op.finish ? ' + чистовой (припуск ' + M.fmt(op.finishAllowance) + ')' : ''}`);
      } else if(op.type === 'slot'){
        lines.push(`Y ${M.fmt(op.y)} · глуб. ${M.fmt(op.depth)} · вдоль X`);
      } else if(op.type === 'chamfer_outer'){
        lines.push(`Наружный контур · глуб. ${M.fmt(op.depth)} · по часовой`);
      } else if(op.type === 'chamfer_hole'){
        lines.push(`X ${M.fmt(op.x)} · Y ${M.fmt(op.y)}<br>Ø${M.fmt(op.edgeD)} · глуб. ${M.fmt(op.depth)} · по часовой`);
      } else if(op.type === 'step'){
        lines.push(`X ${M.fmt(op.x)} · Y ${M.fmt(op.y)}<br>Ø${M.fmt(op.pilotD)} → Ø${M.fmt(op.stepD)} · глуб. ${M.fmt(op.depth)} · по часовой`);
      }
      lines.push(`<span class="tip-tool">T${entry ? entry.tno : '?'} · ${esc(t.name)}</span>`);
      issues.forEach(msg => lines.push(`<span class="bad">! ${esc(msg)}</span>`));
    }
    els.tip.innerHTML = lines.join('<br>');
    els.tip.style.display = 'block';
    const tw = els.tip.offsetWidth;
    const th = els.tip.offsetHeight;
    let left = mx + 14;
    let top = my + 14;
    if(left + tw > vr.width - 6) left = mx - tw - 14;
    if(top + th > vr.height - 6) top = my - th - 14;
    els.tip.style.left = Math.max(6, left) + 'px';
    els.tip.style.top = Math.max(6, top) + 'px';
  }
  function onTopPointer(e){
    if(sketch.active || viewMode !== 'top' || !state.stock || !topT) return;
    const r = els.ctop.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const hit = hitAt(mx, my);
    if(!sameHover(hit, hover)){
      hover = hit;
      redraw2d();
    }
    const vr = els.viewTop.getBoundingClientRect();
    showTip(hover, e.clientX - vr.left, e.clientY - vr.top, vr);
  }
  function hideTopTip(){
    if(hover){
      hover = null;
      if(viewMode === 'top' && state.stock && !sketch.active) redraw2d();
    }
    els.tip.style.display = 'none';
    if(sketch.active && sketch.cursor){
      sketch.cursor = null;
      redrawSketch();
    }
  }
  els.ctop.addEventListener('pointerdown', e => {
    if(sketch.active){ handleSketchDown(e); return; }
    onTopPointer(e);
  });
  els.ctop.addEventListener('pointermove', e => {
    if(sketch.active){ handleSketchMove(e); return; }
    onTopPointer(e);
  });
  els.ctop.addEventListener('pointerup', e => {
    if(sketch.active) endSketchDrag(e);
  });
  els.ctop.addEventListener('pointercancel', e => {
    if(sketch.active){ endSketchDrag(e); return; }
    hideTopTip();
  });
  els.ctop.addEventListener('pointerleave', () => {
    if(sketch.active){
      if(sketchDrag) return;
      if(sketch.cursor){ sketch.cursor = null; redrawSketch(); }
      return;
    }
    hideTopTip();
  });
  els.ctop.addEventListener('contextmenu', e => { if(sketch.active) e.preventDefault(); });
  els.ctop.addEventListener('dblclick', e => {
    if(sketch.active || viewMode !== 'top' || !state.stock || !topT || topT.locked) return;
    const r = els.ctop.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const rx = (mx - topT.ox) / topT.scale, ry = (topT.oy - my) / topT.scale;
    const mp = topT.inv ? topT.inv(rx, ry) : { x: rx, y: ry };
    const hit = V.classifyPoint(state, M.geom(state), mp.x, mp.y);
    e.preventDefault();
    if(!hit || hit.kind === 'side'){ closeFaceMenu(); return; }
    openFaceMenu(hit, e.clientX, e.clientY);
  });
  document.addEventListener('pointerdown', e => {
    if(menuHit && els.faceMenu && !els.faceMenu.contains(e.target)) closeFaceMenu();
  }, true);
  window.addEventListener('keydown', e => {
    if(e.key === 'Escape' && menuHit) closeFaceMenu();
  });
  window.addEventListener('scroll', e => {
    if(menuHit && !(els.faceMenu && els.faceMenu.contains(e.target))) closeFaceMenu();
  }, true);
  els.ctop.addEventListener('wheel', e => {
    if(!sketch.active || !sketchT) return;
    e.preventDefault();
    const r = els.ctop.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    zoomSketchAt(sx, sy, Math.exp(-e.deltaY * 0.0014));
  }, { passive: false });
  /* ---------- аккордеоны ---------- */
  document.querySelectorAll('.acc-head').forEach(btn => {
    btn.addEventListener('click', () => {
      const card = btn.closest('.acc');
      const open = card.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });
  /* ---------- размеры окна ---------- */
  function onResize(){
    if(sketch.active){
      drawAll();
      return;
    }
    if(!state.stock){
      drawAll();
      return;
    }
    topT = null;
    closeFaceMenu();
    const rmR = resultModeOn();
    view3dInfo = drawMain3D(rmR);
    if(viewMode === 'top') topT = V.drawTop(els.ctop, state, hover, validation, replayCtl.camView(), rmR);
    else V.drawSide(els.ctop, state, validation, viewMode, rmR);
  }
  if(window.ResizeObserver){
    const ro = new ResizeObserver(() => onResize());
    ro.observe(els.view3d);
    ro.observe(els.viewTop);
  } else {
    window.addEventListener('resize', onResize);
  }
  /* ---------- CAM: материал, оснастка, генерация ---------- */
  const ZC = window.ZagCam;
  els.material.innerHTML = ZC.MATERIALS.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
  els.post.innerHTML = ZC.POSTS.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  els.material.addEventListener('change', () => {
    state.material = els.material.value;
    const mat = ZC.getMaterial(state.material);
    els.camSum.textContent = `${mat.name} · Fanuc`;
    refresh();
  });
  els.post.addEventListener('change', () => {
    state.post = els.post.value;
    refresh();
  });
  if(els.progNo) els.progNo.addEventListener('input', () => {
    const v = parseInt(els.progNo.value, 10);
    if(Number.isFinite(v) && v >= 1 && v <= 9999){
      state.programNo = v;
      refresh();
    }
  });
  if(els.progNo) els.progNo.addEventListener('blur', () => {
    els.progNo.value = state.programNo != null ? state.programNo : 1;
  });
  if(els.progName) els.progName.addEventListener('input', () => {
    state.programName = els.progName.value.slice(0, 40);
    refresh();
  });
  if(els.progName) els.progName.addEventListener('blur', () => {
    els.progName.value = state.programName != null ? state.programName : 'ZAGOTOVKA 3D';
  });
  document.querySelectorAll('[data-ml]').forEach(inp => {
    const k = inp.dataset.ml;
    const limitOk = v => isFinite(v) && ((k === 'sMax' || k === 'fMax') ? (v > 0 && v <= 1000000) : (k === 'powerKw' ? (v > 0 && v <= 1000) : Math.abs(v) <= M.MAX_COORD));
    inp.addEventListener('input', () => {
      state.machine = state.machine || {};
      const raw = inp.value.trim();
      if(raw === ''){
        delete state.machine[k];
        refresh();
        return;
      }
      const v = parseFloat(raw.replace(',', '.'));
      if(limitOk(v)){
        state.machine[k] = v;
        refresh();
      }
    });
    inp.addEventListener('blur', () => {
      const raw = inp.value.trim();
      if(raw === ''){
        if(state.machine) delete state.machine[k];
        inp.value = '';
        return;
      }
      const v = parseFloat(raw.replace(',', '.'));
      if(!limitOk(v)) inp.value = state.machine && state.machine[k] != null ? state.machine[k] : '';
    });
  });
  if(els.rigidTap) els.rigidTap.addEventListener('change', () => {
    state.machine = state.machine || {};
    if(els.rigidTap.checked) state.machine.tapRigid = true;
    else delete state.machine.tapRigid;
    refresh();
  });
  if(els.showResult) els.showResult.addEventListener('change', () => {
    updateResultNote();
    drawAll();
  });
  if(els.opsPlay) els.opsPlay.addEventListener('click', () => {
    if(!state.stock || !state.ops.length) return;
    if(!camResult || !replayCtl.state.list.length){
      computeCamPreview();
      updateOpStatuses();
    }
    replayCtl.toggle();
    drawAll();
  });
  els.camGenerate.addEventListener('click', () => {
    if(!state.stock) return;
    camResult = runCam();
    updateCamUI();
    drawAll();
  });
  els.camDownload.addEventListener('click', () => {
    if(!camResult || !camResult.ok) return;
    const blob = new Blob([camResult.code], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const no = String(Math.max(1, Math.min(9999, Math.round(Number(state.programNo) || 1)))).padStart(4, '0');
    a.href = url;
    a.download = 'O' + no + '.nc';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  /* ---------- прогон траектории ---------- */
  replayCtl.bind();
  /* ---------- старт ---------- */
  projects.bind();
  fixtureUi.bind();
  if(window.ZagFixtureConfig) window.ZagFixtureConfig.bind({ getState: () => state, onChange: () => { renderFixtureLists(); refresh(); } });
  if(window.ZagProjectView) window.ZagProjectView.bind({
    getState: () => state, saveState: () => saveLocal(), stockLabel: () => stockLabel(),
    openEditor: step => enterEditor(step), openSetup: (i, step) => openSetupEditor(i, step),
    projectName: () => projects.getName(), renameProject: name => projects.rename(name),
    showProjects: () => { saveLocal(); projects.showStart(); }
  });
  const toOverview = document.getElementById('toProjectOverview');
  if(toOverview) toOverview.addEventListener('click', () => { saveLocal(); showProjectOverview(); });
  if(window.ZagFaceTools) window.ZagFaceTools.bind({
    getState: () => state, getWindow: () => projects.getWindow(),
    pick: (mx, my) => view3dInfo && view3dInfo.pick ? view3dInfo.pick(mx, my) : null,
    pickEdge: (mx, my) => view3dInfo && view3dInfo.pickEdge ? view3dInfo.pickEdge(mx, my) : null,
    isSketch: () => sketch.active,
    save: () => saveLocal(), refresh: () => refresh(), renderOps: () => renderOps()
  });
  if(window.ZagStockTree) window.ZagStockTree.bind(document.getElementById('modelTree'));
  window.ZagSideFeatures.bind({ refresh: () => refresh() });
  if(window.ZagDatum) window.ZagDatum.bind({ onChange: () => refresh() });
  if(window.ZagSketches) window.ZagSketches.bind({ getState: () => state, startSketch, refresh: () => refresh(), isSketch: () => sketch.active, sketchDims });
  function reloadSetups(){
    closeFaceMenu();
    hover = null;
    syncUI();
    renderStockHoles();
    renderStockElements();
    renderOps();
    refresh();
  }
  if(window.ZagSetups) window.ZagSetups.bind({ getState: () => state, reload: reloadSetups });
  function reloadState(){
    state = loadState();
    projects.boot(state);
    syncUI();
    renderStockHoles();
    renderStockElements();
    renderOps();
    refresh();
  }
  window.addEventListener('pageshow', e => { if(e.persisted) reloadState(); });
  window.addEventListener('storage', e => { if(e.key === KEY) reloadState(); });
  reloadState();
})();
