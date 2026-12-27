/* Интерфейс конструктора «Заготовка 3D» (v4: пустой старт, эскиз, вытяжка/вращение). */
(() => {
  'use strict';

  const M = window.ZagModel;
  const V = window.ZagViews;
  const T = window.ZagTools;

  const KEY = 'zagotovka3d-v4';
  const $ = id => document.getElementById(id);

  const els = {
    startHint: $('startHint'),
    cardCoords: $('cardCoords'), cardOps: $('cardOps'), cardSummary: $('cardSummary'), cardStock: $('cardStock'),
    stockNormal: $('stockNormal'), stockHolesBlock: $('stockHolesBlock'), removeStockWrap: $('removeStockWrap'), removeStock: $('removeStock'),
    boxFields: $('boxFields'), cylFields: $('cylFields'), hexFields: $('hexFields'),
    prismFields: $('prismFields'), revolveFields: $('revolveFields'),
    sx: $('sx'), sy: $('sy'), sz: $('sz'), sr: $('sr'),
    sdia: $('sdia'), shz: $('shz'), ss: $('ss'), shzHex: $('shzHex'),
    prismH: $('prismH'), prismPts: $('prismPts'), redrawPrism: $('redrawPrism'),
    revolveAxis: $('revolveAxis'), revolveR: $('revolveR'), redrawRevolve: $('redrawRevolve'),
    shapeNote: $('shapeNote'), stockSum: $('stockSum'), opsSum: $('opsSum'),
    stockHoles: $('stockHoles'), addStockHole: $('addStockHole'),
    stockElementsBlock: $('stockElementsBlock'), stockElements: $('stockElements'), addBoss: $('addBoss'), addCutout: $('addCutout'),
    wcs: $('wcs'), oxy: $('oxy'), oz: $('oz'),
    ops: $('ops'), addHole: $('addHole'), addThread: $('addThread'), addPocket: $('addPocket'),
    addFace: $('addFace'), addSlot: $('addSlot'), addChamferOuter: $('addChamferOuter'), addChamferHole: $('addChamferHole'), addStep: $('addStep'),
    summary: $('summary'), warn: $('warn'), copy: $('copy'),
    exportStep: $('exportStep'), exportDxf: $('exportDxf'),
    cardTools: $('cardTools'), toolsSum: $('toolsSum'), toolsList: $('toolsList'), toolsOwn: $('toolsOwn'),
    toolsEmpty: $('toolsEmpty'), toolsMagSum: $('toolsMagSum'), openToolWindow: $('openToolWindow'),
    addTool: $('addTool'), toolForm: $('toolForm'),
    tfKind: $('tfKind'), tfName: $('tfName'), tfD: $('tfD'), tfRc: $('tfRc'), tfFlutes: $('tfFlutes'), tfPitch: $('tfPitch'),
    tfStick: $('tfStick'), tfHd: $('tfHd'), tfHl: $('tfHl'), tfAdd: $('tfAdd'), tfCancel: $('tfCancel'),
    toolOverlay: $('toolOverlay'), toolWindow: $('toolWindow'), toolWindowClose: $('toolWindowClose'),
    toolTabCatalog: $('toolTabCatalog'), toolTabLibrary: $('toolTabLibrary'), toolTabMagazine: $('toolTabMagazine'),
    ntGroups: $('ntGroups'), ntSubtypes: $('ntSubtypes'), ntInfo: $('ntInfo'), ntName: $('ntName'), ntD: $('ntD'),
    ntRc: $('ntRc'), ntFlutes: $('ntFlutes'), ntPitch: $('ntPitch'), ntStick: $('ntStick'), ntHd: $('ntHd'), ntHl: $('ntHl'),
    ntCode: $('ntCode'), ntAdd: $('ntAdd'), ntReset: $('ntReset'), ntMsg: $('ntMsg'),
    magGrid: $('magGrid'), magPanelTitle: $('magPanelTitle'), magToolSelect: $('magToolSelect'), magClear: $('magClear'),
    magInfo: $('magInfo'), magUnplaced: $('magUnplaced'), magUnplacedCount: null,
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
    preset: $('preset'), clear: $('clear'), save: $('save'), load: $('load'), loadBtn: $('loadBtn'),
    c3d: $('c3d'), ctop: $('ctop'), view3d: $('view3d'), viewTop: $('viewTop'), tip: $('tip'), faceMenu: $('faceMenu'),
    viewBtn: $('viewBtn'), viewBtnLabel: $('viewBtnLabel'), viewHint2d: $('viewHint2d'),
    sketchBadge: $('sketchBadge'), emptyBadge: $('emptyBadge'),
    empty3d: $('empty3d'), empty2d: $('empty2d'),
    sketchPanel: $('sketchPanel'), sketchTitle: $('sketchTitle'), sketchNote: $('sketchNote'),
    sketchPrismOpts: $('sketchPrismOpts'), sketchRevolveOpts: $('sketchRevolveOpts'),
    sketchH: $('sketchH'), sketchAxis: $('sketchAxis'), sketchMsg: $('sketchMsg'),
    sketchCreate: $('sketchCreate'), sketchUndo: $('sketchUndo'), sketchCancel: $('sketchCancel'),
    sketchTool: $('sketchTool'), sketchSnap: $('sketchSnap'), sketchPoints: $('sketchPoints'), sketchPtsCount: $('sketchPtsCount'),
    sketchZoom: $('sketchZoom'), sketchZoomIn: $('sketchZoomIn'), sketchZoomOut: $('sketchZoomOut'), sketchZoomFit: $('sketchZoomFit')
  };
  const shapeTiles = Array.from(document.querySelectorAll('.shape-tiles .tile'));

  const EMPTY_3D = '<div class="es-ico">▦</div><h3>Заготовка ещё не создана</h3><p>Выберите форму в карточке «Заготовка» слева или нарисуйте эскиз — здесь появится объём.</p>';
  const EMPTY_2D = '<div class="es-ico">✎</div><h3>Пока пусто</h3><p>Создайте заготовку: выберите форму слева или нарисуйте контур по эскизу.</p>';
  const SKETCH_3D = '<div class="es-ico">✎</div><h3>Режим эскиза</h3><p>Нарисуйте контур в окне справа (вид сверху). После создания заготовки здесь появится 3D-вид.</p>';

  const view = { az: -55, el: 28, zoom: 1 };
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
  let toolWindowOpen = false;
  let toolTab = 'catalog';
  let ntGroup = 'mill';
  let ntSubtype = 'mill-end-solid';
  let ntFormInitialized = false;
  let magSel = 0;
  let validation = { warnings: [], opIssues: [], holeIssues: [], elementIssues: [] };
  let plan = { list: [], map: new Map() };
  let summaryCopy = '';
  let camResult = null;



  const sketch = {
    active: false, mode: 'prism', axis: 'x', points: [], cursor: null,
    selected: null, snap: 1, tool: 'poly', draft: null
  };
  const sketchView = { zoom: 1, panX: 0, panY: 0 };
  let sketchT = null;
  let sketchDrag = null;

  const round3 = v => Math.round(v * 1000) / 1000;
  const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));

  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const replayCtl = window.ZagReplay.create({
    els, getCam: () => camResult, redraw: () => drawAll()
  });

  /* ---------- состояние ---------- */

  function loadState(){
    try{
      const raw = localStorage.getItem(KEY);
      if(raw){
        const o = JSON.parse(raw);
        if(o && typeof o === 'object') return M.normalize(o);
      }
    }catch(_){}
    return M.emptyState();
  }

  function saveLocal(){
    try{ localStorage.setItem(KEY, JSON.stringify(state)); }catch(_){}
  }

  /* ---------- подписи и поля ---------- */

  function toolOptions(type, selectedId){
    const kinds = T.kindsFor(type);
    const cat = T.listFor(type).map(t => {
      const note = T.sourceLabel(t);
      return `<option value="${t.id}"${t.id === selectedId ? ' selected' : ''}>${esc(t.name)}${t.code ? ' · ' + esc(t.code) : ''}${note ? ' · ' + esc(note) : ''}</option>`;
    }).join('');
    const own = (state.tools || []).filter(t => kinds.includes(t.kind)).map(t =>
      `<option value="${t.id}"${t.id === selectedId ? ' selected' : ''}>${esc(t.name)} · ${esc(T.describeTool(t))}</option>`
    ).join('');
    let html = `<optgroup label="Каталог VMC1160">${cat}</optgroup>`;
    if(own) html += `<optgroup label="Мои инструменты">${own}</optgroup>`;
    html += `<option value="custom"${selectedId === 'custom' ? ' selected' : ''}>Свой инструмент по диаметру…</option>`;
    return html;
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
    return `Брусок ${M.fmt(st.x)}×${M.fmt(st.y)}×${M.fmt(st.z)}${st.r > 0 ? ', R' + M.fmt(st.r) : ''}`;
  }

  function shapeNoteText(shape){
    if(shape === 'cyl') return 'Цилиндр: диаметр Ø и высота Z. Ноль можно поставить в центр (ось) или на левый край.';
    if(shape === 'hex') return 'Шестигранник: размер под ключ S (между гранями) и высота Z.';
    if(shape === 'prism') return 'Вытяжка по эскизу: контур из вида сверху вытянут на высоту Z. Эскиз можно перерисовать.';
    if(shape === 'revolve') return 'Тело вращения: контур из вида сверху вращается вокруг оси X или Y на 360°. Z=0 на оси вращения.';
    if(shape === 'box') return 'R — скругление наружных углов бруска (можно оставить 0).';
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
    els.opsSum.textContent = `операций: ${state.ops ? state.ops.length : 0}`;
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

      els.sx.value = st.x; els.sy.value = st.y; els.sz.value = st.z; els.sr.value = st.r;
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

      els.material.value = state.material || 'steel3';
      els.post.value = state.post || 'fanuc-0i-mf';
      if(els.progNo) els.progNo.value = state.programNo != null ? state.programNo : 1;
      if(els.progName) els.progName.value = state.programName != null ? state.programName : 'ZAGOTOVKA 3D';
      els.onParallels.checked = !!state.fixture.onParallels;
      els.parallelH.value = state.fixture.parallelH;
      els.parallelH.disabled = !state.fixture.onParallels;
      if(els.rigidTap) els.rigidTap.checked = !!(state.machine && state.machine.tapRigid === true);
      renderParallels();
      renderClamps();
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
    els.stockElements.innerHTML = '';
    if(!state.stock) return;
    state.stock.elements = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    const list = state.stock.elements;
    const isRev = state.stock.shape === 'revolve';
    if(els.addBoss) els.addBoss.disabled = isRev;
    if(els.addCutout) els.addCutout.disabled = isRev;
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
      card.className = 'op-card sh-card el-card' + (isBoss ? '' : ' cut-el');
      card.dataset.i = i;
      const dims = el.shape === 'cyl'
        ? `<div class="fld"><label>Ø, мм</label><input data-k="d" type="number" min="0.1" step="0.5" value="${el.d}" aria-label="Диаметр ${esc(label)}"></div>`
        : `<div class="fld"><label>Ш, мм</label><input data-k="w" type="number" min="0.1" step="0.5" value="${el.w}" aria-label="Ширина ${esc(label)}"></div>
           <div class="fld"><label>Дл, мм</label><input data-k="h" type="number" min="0.1" step="0.5" value="${el.h}" aria-label="Длина ${esc(label)}"></div>
           <div class="fld"><label>R угла</label><input data-k="r" type="number" min="0" step="0.5" value="${el.r || 0}" aria-label="Скругление ${esc(label)}"></div>`;
      card.innerHTML = `
        <div class="op-head">
          <span class="op-no">${esc(label)}</span>
          <span class="op-name">${isBoss ? 'Выступ' : 'Вырез'}</span>
          <span class="op-type">выдавливание</span>
          <button class="icon-btn" data-del title="Удалить ${isBoss ? 'выступ' : 'вырез'}" aria-label="Удалить элемент ${esc(label)}">✕</button>
        </div>
        <div class="grid4">
          <div class="fld"><label>X</label><input data-k="x" type="number" step="1" value="${el.x}" aria-label="X элемента ${esc(label)}"></div>
          <div class="fld"><label>Y</label><input data-k="y" type="number" step="1" value="${el.y}" aria-label="Y элемента ${esc(label)}"></div>
          <div class="fld"><label>${isBoss ? 'Выс.' : 'Глуб.'}</label><input data-k="depth" type="number" min="0.1" step="0.5" value="${el.depth}"${el.kind === 'cut' && el.through ? ' disabled' : ''} aria-label="Глубина элемента ${esc(label)}"></div>
          <div class="fld"><label>Форма</label><select data-k="shape" aria-label="Форма элемента ${esc(label)}">
            <option value="cyl"${el.shape === 'cyl' ? ' selected' : ''}>Цилиндр</option>
            <option value="box"${el.shape === 'box' ? ' selected' : ''}>Брусок</option>
          </select></div>
        </div>
        <div class="el-dims">${dims}</div>
        ${isBoss ? '' : `<label class="chk"><input type="checkbox" data-k="through"${el.through ? ' checked' : ''}> Сквозной (на всю высоту)</label>`}
        <div class="tune-hint">${isBoss ? 'Выступ поднят над верхней гранью на высоту; безопасная высота быстрых ходов учитывает его.' : 'Вырез уходит вниз от верхней грани; обработка, попадающая на выступ, блокируется проверкой.'}</div>`;

      card.querySelector('[data-del]').addEventListener('click', () => {
        state.stock.elements.splice(i, 1);
        hover = null;
        renderStockElements();
        refresh();
      });

      const shapeSel = card.querySelector('[data-k="shape"]');
      shapeSel.addEventListener('change', () => {
        const ns = shapeSel.value === 'box' ? 'box' : 'cyl';
        if(ns === el.shape) return;
        if(ns === 'cyl'){
          el.shape = 'cyl';
          const dd = Math.min(el.w || 16, el.h || 16);
          el.d = el.d || Math.max(2, Math.round(dd * 2) / 2);
          delete el.w; delete el.h; delete el.r;
        } else {
          el.shape = 'box';
          const dd = el.d || 16;
          el.w = el.w || Math.max(4, Math.round(dd * 1.4 * 10) / 10);
          el.h = el.h || Math.max(4, Math.round(dd * 0.8 * 10) / 10);
          el.r = el.r || 0;
          delete el.d;
        }
        renderStockElements();
        refresh();
      });

      card.querySelectorAll('[data-k]').forEach(inp => {
        const k = inp.dataset.k;
        if(k === 'shape') return;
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
        <div class="fld"><label>${label}</label><select data-k="toolId" aria-label="${label} для операции ${i + 1}">${toolOptions(type, op.toolId)}</select></div>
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
      d.textContent = 'Операций пока нет. Добавьте операцию кнопками выше — инструмент выбирается из набора VMC1160 или задаётся свой.';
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

  function normUserField(u, k, v){
    if(!isFinite(v)) return null;
    if(k === 'd') return v >= 0.1 && v <= M.MAX_COORD ? v : null;
    if(k === 'rc') return v >= 0 && v <= u.d / 2 ? v : null;
    if(k === 'flutes') return v >= 1 && v <= 12 ? Math.round(v) : null;
    if(k === 'pitch') return v >= 0.05 && v <= 20 ? v : null;
    if(k === 'stickout') return v >= 1 && v <= M.MAX_COORD ? v : null;
    if(k === 'holderD') return v >= 0.1 && v <= M.MAX_COORD ? v : null;
    if(k === 'holderLen') return v >= 0 && v <= M.MAX_COORD ? v : null;
    return null;
  }

  function nextOwnToolId(){
    const used = new Set((state.tools || []).map(t => t.id));
    let n = 1;
    while(used.has('u' + n)) n++;
    return 'u' + n;
  }

  /* Замена для операций, теряющих свой инструмент (удаление/смена типа):
     резьба — на ближайший метчик каталога (у «своего по диаметру» нет шага), остальное — «свой по диаметру». */
  function fallbackToolForOp(op, u){
    if(op.type === 'thread'){
      const taps = T.listFor('thread');
      let best = taps[0] || null;
      taps.forEach(t => { if(best && Math.abs(t.d - u.d) < Math.abs(best.d - u.d)) best = t; });
      if(best){ op.toolId = best.id; op.toolD = best.d; return; }
    }
    op.toolId = 'custom';
    op.toolD = u.d;
  }

  function changeUserToolKind(u, nk){
    const meta = T.KIND_META[nk];
    if(!meta) return;
    const def = T.defaultsForKind(nk);
    u.kind = nk;
    u.subtype = T.defaultSubtypeForKind(nk);
    u.flutes = def.flutes || 1;
    if(meta.rc) u.rc = def.rc != null ? def.rc : 0;
    else delete u.rc;
    if(meta.pitch) u.pitch = def.pitch != null ? def.pitch : 1;
    else delete u.pitch;
    (state.ops || []).forEach(op => {
      if(!op || op.toolId !== u.id) return;
      if(T.kindsFor(op.type).includes(nk)) return;
      fallbackToolForOp(op, u);
    });
  }

  function deleteUserTool(u, entry){
    if(entry){
      const opsList = entry.ops.map(i => i + 1).join(', ');
      const conv = u.kind === 'tap'
        ? 'Операции резьбы будут переведены на ближайший метчик каталога, остальные — на «свой инструмент по диаметру».'
        : 'Операции будут переведены на «свой инструмент по диаметру» с тем же Ø.';
      if(!window.confirm(`Инструмент «${u.name}» используется в операциях: ${opsList}.\nУдалить его из библиотеки? ${conv}`)) return false;
      (state.ops || []).forEach(op => {
        if(op && op.toolId === u.id) fallbackToolForOp(op, u);
      });
    }
    state.tools = (state.tools || []).filter(x => x.id !== u.id);
    if(Array.isArray(state.magazine)){
      state.magazine = state.magazine.map(k => k === 'lib:' + u.id ? null : k);
    }
    return true;
  }

  /* «Сделать своим»: копия каталожного/разового инструмента в библиотеку + привязка операций к копии. */
  function copyToolToLibrary(t){
    const meta = T.KIND_META[t.kind] || T.KIND_META.endmill;
    const def = T.defaultsForKind(t.kind);
    const id = nextOwnToolId();
    const nt = {
      id, kind: t.kind, subtype: t.subtype || T.defaultSubtypeForKind(t.kind),
      name: (t.name || `${meta.label} Ø${M.fmt(t.d)}`).slice(0, 60),
      d: t.d,
      flutes: t.flutes || def.flutes || 4,
      stickout: t.stickout != null ? t.stickout : def.stickout,
      holderD: t.holderD != null ? t.holderD : def.holderD,
      holderLen: t.holderLen != null ? t.holderLen : def.holderLen
    };
    if(meta.rc) nt.rc = t.rc != null ? Math.min(t.rc, t.d / 2) : (def.rc != null ? def.rc : 0);
    if(meta.pitch) nt.pitch = t.pitch != null ? t.pitch : (def.pitch != null ? def.pitch : 1);
    if(t.code) nt.code = t.code;
    (state.tools = state.tools || []).push(nt);
    if(state.toolTno && state.toolTno[t.key] != null) state.toolTno['lib:' + id] = state.toolTno[t.key];
    (state.ops || []).forEach(op => {
      if(!op) return;
      const cur = M.toolFor(op, state.tools);
      if(cur.key === t.key){
        op.toolId = id;
        op.toolD = t.d;
      }
    });
    if(Array.isArray(state.magazine)){
      state.magazine = state.magazine.map(k => k === t.key ? 'lib:' + id : k);
    }
    renderOps();
    refresh();
    const det = els.toolsOwn.querySelector(`.tool-edit[data-tool-id="${id}"]`);
    if(det){
      det.open = true;
      if(det.scrollIntoView) det.scrollIntoView({ block: 'nearest' });
    }
  }

  /* ---------- окно «Инструменты и магазин станка» ---------- */

  function renderToolWindow(){
    if(!toolWindowOpen) return;
    document.querySelectorAll('.tool-tab').forEach(b => {
      const on = b.dataset.ttab === toolTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const tabs = { catalog: els.toolTabCatalog, library: els.toolTabLibrary, magazine: els.toolTabMagazine };
    Object.keys(tabs).forEach(k => { if(tabs[k]) tabs[k].classList.toggle('hidden', k !== toolTab); });
    if(toolTab === 'catalog') renderToolCatalog();
    else if(toolTab === 'magazine') renderMagazine();
  }

  function openToolWindow(tab){
    if(!state || !state.stock) return;
    if(tab) toolTab = tab;
    toolWindowOpen = true;
    els.toolOverlay.classList.remove('hidden');
    if(!ntFormInitialized){
      const tpl = T.getToolType(ntSubtype) || T.TOOL_TYPES[0];
      if(tpl){ ntSubtype = tpl.id; ntGroup = tpl.group; fillTemplateForm(tpl); }
      ntFormInitialized = true;
    }
    renderToolWindow();
    if(els.toolWindowClose) els.toolWindowClose.focus();
  }

  function closeToolWindow(){
    if(!toolWindowOpen) return;
    toolWindowOpen = false;
    els.toolOverlay.classList.add('hidden');
    if(els.toolForm) els.toolForm.classList.add('hidden');
  }

  function fillTemplateForm(tpl){
    if(!tpl) return;
    const def = tpl.defaults || {};
    const fields = tpl.fields || [];
    els.ntName.value = `${tpl.label} Ø${M.fmt(def.d != null ? def.d : 10)}`.slice(0, 60);
    els.ntD.value = def.d != null ? def.d : 10;
    els.ntRc.value = def.rc != null ? def.rc : 0;
    els.ntFlutes.value = def.flutes != null ? def.flutes : 4;
    els.ntPitch.value = def.pitch != null ? def.pitch : 1;
    els.ntStick.value = def.stickout != null ? def.stickout : 50;
    els.ntHd.value = def.holderD != null ? def.holderD : 40;
    els.ntHl.value = def.holderLen != null ? def.holderLen : 50;
    els.ntCode.value = '';
    els.toolWindow.querySelectorAll('#toolTabCatalog [data-nt]').forEach(el => {
      el.classList.toggle('hidden', !fields.includes(el.dataset.nt));
    });
  }

  function renderToolCatalog(){
    const tpl = T.getToolType(ntSubtype) || T.TOOL_TYPES[0];
    if(!tpl) return;
    if(!T.TOOL_TYPES.some(x => x.group === ntGroup)) ntGroup = tpl.group;
    els.ntGroups.innerHTML = T.TOOL_GROUPS.map(g =>
      `<button type="button" class="nt-chip${g.id === ntGroup ? ' active' : ''}" data-ntgroup="${esc(g.id)}" aria-pressed="${g.id === ntGroup ? 'true' : 'false'}">${esc(g.label)}</button>`).join('');
    els.ntGroups.querySelectorAll('[data-ntgroup]').forEach(b => b.addEventListener('click', () => {
      const gid = b.dataset.ntgroup;
      const first = T.TOOL_TYPES.find(x => x.group === gid);
      if(!first) return;
      ntGroup = gid; ntSubtype = first.id;
      fillTemplateForm(first);
      els.ntMsg.textContent = '';
      renderToolCatalog();
    }));
    const list = T.TOOL_TYPES.filter(x => x.group === ntGroup);
    els.ntSubtypes.innerHTML = list.map(x =>
      `<button type="button" class="nt-chip${x.id === ntSubtype ? ' active' : ''}" data-ntsub="${esc(x.id)}" aria-pressed="${x.id === ntSubtype ? 'true' : 'false'}">${esc(x.label)}</button>`).join('');
    els.ntSubtypes.querySelectorAll('[data-ntsub]').forEach(b => b.addEventListener('click', () => {
      const tt = T.getToolType(b.dataset.ntsub);
      if(!tt) return;
      ntSubtype = tt.id; ntGroup = tt.group;
      fillTemplateForm(tt);
      els.ntMsg.textContent = '';
      renderToolCatalog();
    }));
    const labels = window.ZagCam.OP_LABELS || {};
    const ops = (tpl.ops || []).map(o => labels[o] || o);
    els.ntInfo.innerHTML = `
      <div><b>${esc(T.groupLabel(tpl.group))} · ${esc(tpl.label)}</b><span class="nt-src">${esc(tpl.source || '')}</span></div>
      <div>Материал / исполнение: ${esc(tpl.material || '—')}</div>
      <div>Совместимые операции: ${ops.length ? esc(ops.join(', ')) : 'нет — резьбофрезерование пока не поддерживается'}</div>
      <div class="nt-note">${esc(tpl.note || '')}</div>`;
  }

  function addToolFromCatalog(){
    if(!state.stock) return;
    const tpl = T.getToolType(ntSubtype);
    if(!tpl) return;
    const d = parseFloat(els.ntD.value.replace(',', '.'));
    if(!(d >= 0.1 && d <= M.MAX_COORD)){ els.ntMsg.textContent = 'Ø должен быть от 0.1 до 100000 мм.'; els.ntD.focus(); return; }
    const num = (el, fb) => { const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) ? v : fb; };
    const def = T.defaultsForKind(tpl.kind);
    const stickout = num(els.ntStick, def.stickout);
    const holderD = num(els.ntHd, def.holderD);
    const holderLen = num(els.ntHl, def.holderLen);
    const flutes = Math.round(num(els.ntFlutes, def.flutes || 4));
    const rc = num(els.ntRc, def.rc || 0);
    const pitch = num(els.ntPitch, def.pitch || 1);
    if(!(stickout >= 1 && stickout <= M.MAX_COORD) || !(holderD >= 0.1 && holderD <= M.MAX_COORD) ||
       !(holderLen >= 0 && holderLen <= M.MAX_COORD) || !(flutes >= 1 && flutes <= 12)){
      els.ntMsg.textContent = 'Проверьте вылет (≥1), державку и число зубьев (1…12).';
      return;
    }
    const tools = state.tools = state.tools || [];
    let n = 1;
    while(tools.some(t => t.id === 'u' + n)) n++;
    const id = 'u' + n;
    const fields = tpl.fields || [];
    const tool = {
      id, kind: tpl.kind, subtype: tpl.id,
      name: (els.ntName.value.trim() || `${tpl.label} Ø${M.fmt(d)}`).slice(0, 60),
      d, flutes, stickout, holderD, holderLen
    };
    if(fields.includes('rc')) tool.rc = Math.max(0, Math.min(d / 2, rc));
    if(fields.includes('pitch')) tool.pitch = Math.max(0.05, Math.min(20, pitch));
    const code = els.ntCode.value.trim();
    if(code) tool.code = code.slice(0, 60);
    tools.push(tool);
    els.ntMsg.textContent = `Добавлено в «Мои инструменты»: ${tool.name} (${T.toolTypeLabel(tool)}).`;
    renderOps();
    refresh();
  }

  function magazineCandidates(){
    const p = plan || M.toolPlan(state);
    const list = [];
    const seen = new Set();
    p.list.forEach(t => { seen.add(t.key); list.push({ key: t.key, tno: t.tno, info: t, group: 'program' }); });
    (state.tools || []).forEach(u => {
      const key = 'lib:' + u.id;
      if(seen.has(key)) return;
      const info = M.toolByKey(state, key, p);
      if(!info) return;
      seen.add(key);
      list.push({ key, tno: null, info, group: 'own' });
    });
    return list;
  }

  function renderMagazine(){
    if(!state.magazine || !Array.isArray(state.magazine)) state.magazine = Array(M.MAG_SLOTS).fill(null);
    while(state.magazine.length < M.MAG_SLOTS) state.magazine.push(null);
    const p = plan || M.toolPlan(state);
    if(magSel < 0 || magSel >= M.MAG_SLOTS) magSel = 0;
    els.magGrid.innerHTML = '';
    for(let slot = 0; slot < M.MAG_SLOTS; slot++){
      const key = state.magazine[slot] || null;
      const info = key ? M.toolByKey(state, key, p) : null;
      const entry = key ? p.map.get(key) : null;
      const tno = entry ? entry.tno : null;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mag-cell' + (info ? ' occupied' : '') + (slot === magSel ? ' selected' : '');
      btn.dataset.slot = String(slot);
      btn.setAttribute('aria-pressed', slot === magSel ? 'true' : 'false');
      btn.title = info
        ? `Ячейка ${slot + 1}: ${info.name}${tno ? ', T' + tno : ', T не назначен'} · ${T.toolTypeLabel(info)}`
        : `Ячейка ${slot + 1}: пусто`;
      btn.innerHTML = `<span class="mag-num">ЯЧ. ${slot + 1}</span>` + (info
        ? `<span class="mag-name">${esc(info.name)}</span>${tno ? `<span class="mag-t">T${tno}</span>` : '<span class="mag-empty">T не назначен</span>'}`
        : '<span class="mag-empty">пусто</span>');
      btn.addEventListener('click', () => { magSel = slot; renderToolWindow(); });
      els.magGrid.appendChild(btn);
    }
    /* панель выбранной ячейки */
    els.magPanelTitle.textContent = `Ячейка ${magSel + 1}`;
    const curKey = state.magazine[magSel] || '';
    const cands = magazineCandidates();
    if(curKey && !cands.some(c => c.key === curKey)){
      const info = M.toolByKey(state, curKey, p);
      if(info) cands.push({ key: curKey, tno: p.map.get(curKey) ? p.map.get(curKey).tno : null, info, group: 'other' });
    }
    const optHtml = g => cands.filter(c => c.group === g).map(c => {
      const label = c.group === 'program' ? `T${c.tno} · ${c.info.name}` : c.group === 'own' ? `${c.info.name} · ${T.toolTypeLabel(c.info)}` : c.info.name;
      return `<option value="${esc(c.key)}">${esc(label)}</option>`;
    }).join('');
    let html = `<option value="">— пусто —</option>`;
    if(optHtml('program')) html += `<optgroup label="В программе">${optHtml('program')}</optgroup>`;
    if(optHtml('own')) html += `<optgroup label="Мои инструменты (не в программе)">${optHtml('own')}</optgroup>`;
    if(optHtml('other')) html += `<optgroup label="Прочие">${optHtml('other')}</optgroup>`;
    els.magToolSelect.innerHTML = html;
    els.magToolSelect.value = curKey;
    els.magInfo.innerHTML = '';
    if(!curKey){
      els.magInfo.textContent = 'Ячейка свободна. Выберите инструмент из списка — он появится в магазине.';
    } else {
      const info = M.toolByKey(state, curKey, p);
      const entry = p.map.get(curKey);
      if(info){
        const tText = entry
          ? `T${entry.tno}${entry.manualTno ? ' (вручную)' : ' (авто)'} · ${entry.ops.map(i => 'оп. ' + (i + 1)).join(', ')}`
          : 'не используется в программе — номер T появится, когда добавите операцию';
        els.magInfo.innerHTML = `${esc(T.toolTypeLabel(info))} · Ø${M.fmt(info.d)}<br>${tText}` +
          (curKey.startsWith('custom:') ? '<br>Разовый «свой по диаметру» — лучше скопировать его в «Мои инструменты».' : '');
      }
    }
    /* инструменты программы, не попавшие в магазин */
    const inMag = new Set(state.magazine.filter(Boolean));
    const missing = p.list.filter(t => !inMag.has(t.key));
    if(!p.list.length){
      els.magUnplaced.innerHTML = '<div class="note">В программе пока нет инструментов — добавьте операции или создайте инструменты в «Каталоге типов».</div>';
    } else if(!missing.length){
      els.magUnplaced.innerHTML = '<div class="note">Все инструменты программы размещены в магазине.</div>';
    } else {
      els.magUnplaced.innerHTML = missing.map(t =>
        `<div class="mag-unplaced-row"><span><b>T${t.tno}</b> · ${esc(t.name)}</span><button class="mini" type="button" data-magplace="${esc(t.key)}">В свободную ячейку</button></div>`).join('');
      els.magUnplaced.querySelectorAll('[data-magplace]').forEach(btn => btn.addEventListener('click', () => {
        const key = btn.dataset.magplace;
        const free = state.magazine.findIndex(k => !k);
        if(free < 0){ window.alert(`Все ${M.MAG_SLOTS} ячеек магазина заняты — освободите ячейку.`); return; }
        state.magazine[free] = key;
        magSel = free;
        refresh();
      }));
    }
  }

  function setMagazineSlot(slot, key){
    if(!state.stock) return;
    if(!Array.isArray(state.magazine)) state.magazine = Array(M.MAG_SLOTS).fill(null);
    while(state.magazine.length < M.MAG_SLOTS) state.magazine.push(null);
    if(key){
      for(let i = 0; i < state.magazine.length; i++) if(state.magazine[i] === key) state.magazine[i] = null;
    }
    state.magazine[slot] = key || null;
    refresh();
  }

  function renderTools(){
    if(!state.stock) return;
    const own = Array.isArray(state.tools) ? state.tools : [];
    const p = plan;
    els.toolsSum.textContent = p.list.length
      ? `${p.list.length} в программе${own.length ? ' · своих ' + own.length : ''}`
      : (own.length ? 'своих: ' + own.length : 'не назначены');
    els.toolsEmpty.textContent = 'Свои инструменты сохраняются вместе с проектом (JSON и браузер). Номер T в программе можно задать вручную (1–24, магазин станка) — по умолчанию он назначается по порядку.';
    const magSet = new Set(Array.isArray(state.magazine) ? state.magazine.filter(Boolean) : []);
    const magOcc = magSet.size;
    const placed = p.list.filter(t => magSet.has(t.key)).length;
    if(els.toolsMagSum){
      els.toolsMagSum.textContent = magOcc
        ? `Магазин: ${magOcc}/${M.MAG_SLOTS} ячеек · в программе размещено ${placed}/${p.list.length}${placed < p.list.length ? ' · есть неразмещённые — откройте «Каталог и магазин»' : ''}`
        : (p.list.length ? 'Магазин пуст — назначьте ячейки в окне «Каталог и магазин»' : 'Магазин пуст');
    }

    const openIds = new Set();
    els.toolsOwn.querySelectorAll('.tool-edit[open]').forEach(d => openIds.add(d.dataset.toolId));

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
        const tag = t.library ? 'свой' : (t.custom ? 'по диаметру' : 'каталог');
        const tSrc = (!t.library && !t.custom) ? T.sourceLabel(t) : '';
        row.innerHTML = `
          <input class="tno-input tool-t" data-tno="${esc(t.key)}" type="number" min="1" max="${M.TOOL_TNO_MAX}" step="1" value="${t.tno}" aria-label="Номер T инструмента ${esc(t.name)}" title="${t.manualTno ? 'Номер T задан вручную' : 'Номер T по порядку'} (1–${M.TOOL_TNO_MAX}); пусто — автоматически">
          <div class="tool-main">
            <div class="tool-name">${esc(t.name)}<span class="tool-tag${t.library ? ' own' : ''}">${tag}</span></div>
            <div class="tool-meta">${esc(T.describeTool(t))}${t.code ? ' · ' + esc(t.code) : ''} · ${esc(T.toolTypeLabel(t))}${tSrc ? ' · ' + esc(tSrc) : ''}</div>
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

    /* свои инструменты (редактируемая библиотека) */
    els.toolsOwn.innerHTML = '';
    if(!own.length){
      const d = document.createElement('div');
      d.className = 'note';
      d.textContent = 'Своих инструментов нет. «+ Инструмент» добавит фрезу, сверло или метчик с нужными Ø, R, вылетом и державкой — потом его можно выбрать в операции.';
      els.toolsOwn.appendChild(d);
    } else {
      own.forEach(u => {
        const meta = T.KIND_META[u.kind] || T.KIND_META.endmill;
        const entry = p.list.find(e => e.key === 'lib:' + u.id);
        const det = document.createElement('details');
        det.className = 'tool-edit';
        det.dataset.toolId = u.id;
        if(openIds.has(u.id)) det.open = true;
        const fields = [
          ['name', 'Название', 'text', u.name, { maxlength: 60 }],
          ['d', 'Ø, мм', 'number', u.d, { min: 0.1, step: 0.5 }]
        ];
        if(meta.rc) fields.push(['rc', 'R угла, мм', 'number', u.rc != null ? u.rc : 0, { min: 0, step: 0.5 }]);
        if(meta.pitch) fields.push(['pitch', 'Шаг резьбы, мм', 'number', u.pitch != null ? u.pitch : 1, { min: 0.05, step: 0.05 }]);
        fields.push(['flutes', 'Зубьев', 'number', u.flutes, { min: 1, max: 12, step: 1 }]);
        fields.push(['stickout', 'Вылет, мм', 'number', u.stickout, { min: 1, step: 5 }]);
        fields.push(['holderD', 'Ø державки, мм', 'number', u.holderD, { min: 0.1, step: 1 }]);
        fields.push(['holderLen', 'Длина державки, мм', 'number', u.holderLen, { min: 0, step: 5 }]);
        const ownKinds = T.USER_KINDS.includes(u.kind) ? T.USER_KINDS : T.USER_KINDS.concat([u.kind]);
        const kindOpts = ownKinds.map(k =>
          `<option value="${k}"${k === u.kind ? ' selected' : ''}>${esc(T.KIND_META[k].label)}</option>`).join('');
        const stateText = entry ? `T${entry.tno} · ${entry.ops.map(i => 'оп. ' + (i + 1)).join(', ')}` : 'не используется';
        det.innerHTML = `
          <summary>
            <span class="tool-name">${esc(u.name)}</span>
            <span class="tool-tag own">${esc(meta.label)}</span>
            <span class="tool-state">${esc(stateText)}</span>
          </summary>
          <div class="grid2 tool-edit-grid">
            <div class="fld"><label>Тип</label><select data-uk="kind" aria-label="Тип инструмента: ${esc(u.name)}">${kindOpts}</select></div>
            ${fields.map(([key, label, type, val, attrs]) => `<div class="fld"><label>${label}</label><input data-uk="${key}" type="${type}" value="${esc(String(val))}"${Object.entries(attrs).map(([a, v]) => ` ${a}="${v}"`).join('')} aria-label="${label}: ${esc(u.name)}"></div>`).join('')}
          </div>
          <div class="tool-edit-foot">
            <span class="tool-meta">${esc(T.describeTool(u))}${u.code ? ' · ' + esc(u.code) : ''} · ${esc(T.toolTypeLabel(u))}</span>
            <button class="mini danger" type="button" data-tudel title="${entry ? 'Удалить; операции будут переведены на замену (резьба — ближайший метчик каталога)' : 'Удалить инструмент'}">Удалить</button>
          </div>`;
        det.querySelectorAll('[data-uk]').forEach(inp => {
          inp.addEventListener('change', () => {
            const k = inp.dataset.uk;
            if(k === 'kind'){
              if(T.KIND_META[inp.value] && inp.value !== u.kind){
                changeUserToolKind(u, inp.value);
                renderOps();
                refresh();
              }
              return;
            }
            const raw = inp.value.trim();
            if(k === 'name'){
              if(raw) u.name = raw.slice(0, 60);
              else inp.value = u.name;
            } else {
              const v = parseFloat(raw.replace(',', '.'));
              const ok = normUserField(u, k, v);
              if(ok === null) inp.value = String(u[k] == null ? '' : u[k]);
              else u[k] = ok;
            }
            renderOps();
            refresh();
          });
        });
        const delBtn = det.querySelector('[data-tudel]');
        if(delBtn) delBtn.addEventListener('click', () => {
          if(!deleteUserTool(u, entry)) return;
          renderOps();
          refresh();
        });
        els.toolsOwn.appendChild(det);
      });
    }
  }

  function resetToolForm(){
    els.tfKind.value = 'endmill';
    els.tfName.value = '';
    syncToolFormFields();
  }

  function syncToolFormFields(){
    const kind = els.tfKind.value;
    const meta = T.KIND_META[kind] || T.KIND_META.endmill;
    els.toolForm.querySelectorAll('[data-tf]').forEach(el => {
      const k = el.dataset.tf;
      const show = (k === 'rc' && meta.rc) || (k === 'pitch' && meta.pitch) || (k === 'flutes' && !meta.pitch);
      el.classList.toggle('hidden', !show);
    });
    const def = T.defaultsForKind(kind);
    els.tfD.value = kind === 'facemill' ? 63 : kind === 'drill' ? 8.5 : kind === 'tap' ? 6 : 10;
    els.tfRc.value = def.rc != null ? def.rc : 0;
    els.tfFlutes.value = def.flutes || 4;
    els.tfPitch.value = def.pitch != null ? def.pitch : 1;
    els.tfStick.value = def.stickout;
    els.tfHd.value = def.holderD;
    els.tfHl.value = def.holderLen;
  }

  /* ---------- оснастка и CAM-UI ---------- */

  function renderMachineLimits(){
    document.querySelectorAll('[data-ml]').forEach(inp => {
      const k = inp.dataset.ml;
      inp.value = state.machine && state.machine[k] != null ? state.machine[k] : '';
      inp.placeholder = String(window.ZagCam.MACHINE[k]);
    });
  }

  /* Подкладки под заготовкой: важны только зоны в плане (X, Y, ширина, глубина), не высота. */
  function renderParallels(){
    if(!els.parallels) return;
    els.parallels.innerHTML = '';
    if(!Array.isArray(state.fixture.parallels)) state.fixture.parallels = [];
    const disabled = !(state.fixture && state.fixture.onParallels !== false);
    if(els.addParallel) els.addParallel.disabled = disabled;
    const parallels = state.fixture.parallels;
    if(!parallels.length){
      const d = document.createElement('div');
      d.className = 'clamp-empty';
      d.textContent = disabled ? 'Подкладки отключены.' : 'Подкладки не заданы — проверка по зонам не выполняется.';
      els.parallels.appendChild(d);
      return;
    }
    const labels = { x: 'X', y: 'Y', w: 'Шир.', d: 'Глуб.' };
    parallels.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'clamp-row';
      row.dataset.i = i;
      row.innerHTML = ['x', 'y', 'w', 'd'].map(k =>
        `<div class="fld"><label>${labels[k]}</label><input data-pk="${k}" type="number" step="1" value="${p[k]}" aria-label="${labels[k]} подкладки ${i + 1}"${disabled ? ' disabled' : ''}></div>`
      ).join('') + `<button class="icon-btn" data-pdel title="Удалить подкладку" aria-label="Удалить подкладку ${i + 1}"${disabled ? ' disabled' : ''}>✕</button>`;
      row.querySelector('[data-pdel]').addEventListener('click', () => {
        state.fixture.parallels.splice(i, 1);
        renderParallels();
        refresh();
      });
      row.querySelectorAll('input').forEach(inp => {
        const k = inp.dataset.pk;
        inp.addEventListener('input', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : true);
          if(ok) p[k] = v;
          refresh();
        });
        inp.addEventListener('blur', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : true);
          if(!ok) inp.value = p[k];
        });
      });
      els.parallels.appendChild(row);
    });
  }

  function renderClamps(){
    els.clamps.innerHTML = '';
    const clamps = state.fixture.clamps;
    if(!clamps.length){
      const d = document.createElement('div');
      d.className = 'clamp-empty';
      d.textContent = 'Прижимов и зон оснастки нет.';
      els.clamps.appendChild(d);
      return;
    }
    const labels = { x: 'X', y: 'Y', w: 'Шир.', d: 'Глуб.', zTop: 'Z верха' };
    clamps.forEach((c, i) => {
      const row = document.createElement('div');
      row.className = 'clamp-row';
      row.dataset.i = i;
      row.innerHTML = ['x', 'y', 'w', 'd', 'zTop'].map(k =>
        `<div class="fld"><label>${labels[k]}</label><input data-ck="${k}" type="number" step="1" value="${c[k]}" aria-label="${labels[k]} прижима ${i + 1}"></div>`
      ).join('') + `<button class="icon-btn" data-cdel title="Удалить прижим" aria-label="Удалить прижим ${i + 1}">✕</button>`;
      row.querySelector('[data-cdel]').addEventListener('click', () => {
        state.fixture.clamps.splice(i, 1);
        renderClamps();
        refresh();
      });
      row.querySelectorAll('input').forEach(inp => {
        const k = inp.dataset.ck;
        inp.addEventListener('input', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : true);
          if(ok) c[k] = v;
          refresh();
        });
        inp.addEventListener('blur', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : true);
          if(!ok) inp.value = c[k];
        });
      });
      els.clamps.appendChild(row);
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

  function drawAll(){
    updateResultNote();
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
        mode: sketch.mode, axis: sketch.axis, points: sketch.points, cursor: sketch.cursor,
        tool: sketch.tool, selected: sketch.selected, draft: sketch.draft, view: sketchView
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
    view3dInfo = V.draw3D(els.c3d, state, view, validation, replayCtl.camView(), rm);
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
    if(!state.stock){
      validation = { warnings: [], opIssues: [], holeIssues: [], elementIssues: [] };
      plan = { list: [], map: new Map() };
      summaryCopy = '';
      els.summary.textContent = '';
      els.warn.textContent = '';
      els.warn.classList.add('hidden');
      els.tip.style.display = 'none';
      drawAll();
      saveLocal();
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
    if(toolWindowOpen) renderToolWindow();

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

    drawAll();
    saveLocal();
  }

  function applyState(next){
    closeFaceMenu();
    closeToolWindow();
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
    state.stock.shape = shapeName;
    ensureOriginDefaults(shapeName);
    syncUI();
    renderStockElements();
    refresh();
  }
  shapeTiles.forEach(btn => btn.addEventListener('click', () => onTileClick(btn.dataset.shape)));

  function syncHeights(v, except){
    [els.sz, els.shz, els.shzHex].forEach(inp => { if(inp && inp !== except) inp.value = v; });
  }

  [
    ['sx', 'x'], ['sy', 'y'], ['sz', 'z'], ['sr', 'r'],
    ['sdia', 'dia'], ['shz', 'z'], ['ss', 's'], ['shzHex', 'z']
  ].forEach(([id, key]) => {
    const el = els[id];
    const min = key === 'r' ? 0 : 0.1;
    el.addEventListener('input', () => {
      if(!state.stock) return;
      const v = parseFloat(el.value.replace(',', '.'));
      if(isFinite(v) && v >= min && v <= M.MAX_COORD){
        state.stock[key] = v;
        if(key === 'z') syncHeights(v, el);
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

  els.prismH.addEventListener('input', () => {
    if(!state.stock || state.stock.shape !== 'prism') return;
    const v = parseFloat(els.prismH.value.replace(',', '.'));
    if(isFinite(v) && v >= 0.1 && v <= M.MAX_COORD){
      state.stock.z = v;
      refresh();
    }
  });
  els.prismH.addEventListener('blur', () => {
    if(!state.stock || state.stock.shape !== 'prism') return;
    const v = parseFloat(els.prismH.value.replace(',', '.'));
    if(!(isFinite(v) && v >= 0.1 && v <= M.MAX_COORD)) els.prismH.value = state.stock.z;
  });

  els.oxy.addEventListener('change', () => { state.origin.xy = els.oxy.value; refresh(); });
  els.oz.addEventListener('change', () => { state.origin.z = els.oz.value; refresh(); });
  els.wcs.addEventListener('change', () => { state.wcs = els.wcs.value; refresh(); });

  els.removeStock.addEventListener('click', () => {
    closeToolWindow();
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
    sketch.active = true;
    sketch.mode = mode === 'revolve' ? 'revolve' : 'prism';
    sketch.points = prefill && Array.isArray(prefill.points) ? prefill.points.map(p => ({ x: p.x, y: p.y })) : [];
    sketch.cursor = null;
    sketch.selected = null;
    sketch.draft = null;
    sketch.tool = 'poly';
    sketch.snap = 1;
    sketch.axis = prefill && prefill.axis === 'y' ? 'y' : 'x';
    sketchView.zoom = 1;
    sketchView.panX = 0;
    sketchView.panY = 0;
    sketchDrag = null;
    els.sketchH.value = prefill && prefill.h ? prefill.h : 12;
    els.sketchAxis.value = sketch.axis;
    els.sketchTool.value = 'poly';
    els.sketchSnap.value = '1';
    hover = null;
    els.tip.style.display = 'none';
    els.sketchTitle.textContent = sketch.mode === 'prism' ? 'Эскиз → вытяжка' : 'Эскиз → вращение';
    els.sketchNote.textContent = sketch.mode === 'prism'
      ? 'Нарисуйте замкнутый контур в виде сверху: кликами, прямоугольником или кругом. Затем задайте высоту и нажмите «Создать заготовку».'
      : 'Нарисуйте профиль с одной стороны оси вращения. Ось X — горизонтальная линия (контур выше, Y ≥ 0); ось Y — вертикальная (контур справа, X ≥ 0).';
    els.sketchPrismOpts.classList.toggle('hidden', sketch.mode !== 'prism');
    els.sketchRevolveOpts.classList.toggle('hidden', sketch.mode !== 'revolve');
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
    if(sketch.mode === 'prism'){
      const h = parseFloat(String(els.sketchH.value).replace(',', '.'));
      if(!(isFinite(h) && h >= 0.1 && h <= M.MAX_COORD)){
        return { ok: false, msg: 'Высота вытяжки должна быть от 0.1 до 100000 мм.' };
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
      mode: sketch.mode, axis: sketch.axis, points: sketch.points, cursor: sketch.cursor,
      tool: sketch.tool, selected: sketch.selected, draft: sketch.draft, view: sketchView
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
    const pt = snapPoint(raw);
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

  function cancelSketch(){
    if(!sketch.active) return;
    sketch.active = false;
    sketch.points = [];
    sketch.cursor = null;
    sketch.selected = null;
    sketch.draft = null;
    sketch.tool = 'poly';
    sketchDrag = null;
    sketchT = null;
    els.sketchMsg.textContent = '';
    els.sketchMsg.classList.add('hidden');
    syncUI();
    refresh();
  }

  function createFromSketch(){
    if(!sketch.active) return;
    const chk = sketchCheck();
    if(!chk.ok){ syncSketchUI(); return; }
    const pts = sketch.points.map(p => ({ x: p.x, y: p.y }));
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
    if(wasEmpty) state = M.emptyState();
    state.stock = stock;
    if(prevHoles.length) state.stock.holes = prevHoles;
    if(prevElements.length) state.stock.elements = prevElements;
    state.origin = origin;
    state.wcs = state.wcs || 'G54';
    if(!Array.isArray(state.ops)) state.ops = [];

    sketch.active = false;
    sketch.points = [];
    sketch.cursor = null;
    sketch.selected = null;
    sketch.draft = null;
    sketch.tool = 'poly';
    sketchDrag = null;
    sketchT = null;
    viewMode = 'top';
    hover = null;
    els.tip.style.display = 'none';
    els.sketchMsg.textContent = '';
    els.sketchMsg.classList.add('hidden');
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
    hover = null;
    renderOps();
    refresh();
    const last = els.ops.lastElementChild;
    if(last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
  });

  function pushOp(op){
    state.ops.push(Object.assign({ s: null, f: null, ap: null, passes: null }, op));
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
      addNote('Выдавливание сбоку пока не поддерживается — элементы добавляются от верхней грани.');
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

  els.save.addEventListener('click', () => {
    const payload = Object.assign(
      { tool: 'zagotovka-3d', version: 4 },
      state
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = 'заготовка-3d.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  els.loadBtn.addEventListener('click', () => { els.load.click(); });

  els.load.addEventListener('change', e => {
    const inp = e.target;
    const f = inp.files && inp.files[0];
    if(!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try{
        const text = String(rd.result).replace(/^\uFEFF/, '');
        const o = JSON.parse(text);
        if(!o || (!o.stock && !Array.isArray(o.ops) && !Array.isArray(o.holes) && !Array.isArray(o.pockets))){
          throw new Error('не похоже на файл Заготовка 3D');
        }
        applyState(M.normalize(o));
      }catch(err){
        alert('Не получилось прочитать JSON: ' + err.message);
      }
      inp.value = '';
    };
    rd.onerror = () => {
      alert('Не удалось прочитать файл');
      inp.value = '';
    };
    rd.readAsText(f);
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

  els.exportDxf.addEventListener('click', () => {
    if(!state.stock) return;
    try{
      const res = window.ZagExport.dxfText(state);
      downloadText(res.fileName, res.text, 'image/vnd.dxf');
    }catch(err){
      alert('Не удалось собрать DXF: ' + err.message);
    }
  });

  /* ---------- 3D: вращение и масштаб ---------- */

  let raf3d = 0;
  function schedule3D(){
    if(!state.stock || sketch.active) return;
    if(raf3d) return;
    raf3d = window.requestAnimationFrame(() => {
      raf3d = 0;
      if(state.stock && !sketch.active) view3dInfo = V.draw3D(els.c3d, state, view, validation, replayCtl.camView(), resultModeOn());
    });
  }
  function resetView3D(){
    view.az = -55;
    view.el = 28;
    view.zoom = 1;
    schedule3D();
  }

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
    view.zoom = Math.max(0.45, Math.min(3.5, view.zoom * Math.exp(-e.deltaY * 0.0012)));
    schedule3D();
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
    else if(e.key === '0' || e.key === 'Home'){ view.az = -55; view.el = 28; view.zoom = 1; }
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
    if(!topT || !state.stock) return null;
    const wx = (mx - topT.ox) / topT.scale;
    const wy = (topT.oy - my) / topT.scale;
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
    if(sketch.active || viewMode !== 'top' || !state.stock || !topT) return;
    const r = els.ctop.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const wx = (mx - topT.ox) / topT.scale;
    const wy = (topT.oy - my) / topT.scale;
    const hit = V.classifyPoint(state, M.geom(state), wx, wy);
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
    view3dInfo = V.draw3D(els.c3d, state, view, validation, replayCtl.camView(), rmR);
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
  els.onParallels.addEventListener('change', () => {
    state.fixture.onParallels = els.onParallels.checked;
    els.parallelH.disabled = !state.fixture.onParallels;
    renderParallels();
    refresh();
  });
  els.parallelH.addEventListener('input', () => {
    const v = parseFloat(els.parallelH.value.replace(',', '.'));
    if(isFinite(v) && v >= 0 && v <= M.MAX_COORD){
      state.fixture.parallelH = v;
      refresh();
    }
  });
  els.parallelH.addEventListener('blur', () => { els.parallelH.value = state.fixture.parallelH; });

  els.addClamp.addEventListener('click', () => {
    if(!state.stock) return;
    const g = M.geom(state);
    state.fixture.clamps.push({
      x: Math.round(g.x1 - 10), y: Math.round(g.y0 - 48), w: 20, d: 20, zTop: Math.round(g.z1 + 10)
    });
    renderClamps();
    refresh();
  });

  if(els.addParallel) els.addParallel.addEventListener('click', () => {
    if(!state.stock || state.fixture.onParallels === false) return;
    const g = M.geom(state);
    if(!Array.isArray(state.fixture.parallels)) state.fixture.parallels = [];
    const d = 12;
    const idx = state.fixture.parallels.length;
    const span = Math.max(20, Math.round(Math.min(g.x1 - g.x0, 200)));
    /* первые две — полосы вдоль X у краёв заготовки, дальше по кругу */
    const y = idx % 2 === 0
      ? Math.round(g.y0 + d / 2 + 4)
      : Math.round(g.y1 - d / 2 - 4);
    state.fixture.parallels.push({ x: Math.round((g.x0 + g.x1) / 2), y, w: span, d });
    renderParallels();
    refresh();
  });

  if(els.showResult) els.showResult.addEventListener('change', () => {
    updateResultNote();
    drawAll();
  });

  els.camGenerate.addEventListener('click', () => {
    if(!state.stock) return;
    camResult = ZC.generate(state, state.post || 'fanuc-0i-mf');
    updateCamUI();
    drawAll();
  });

  els.camDownload.addEventListener('click', () => {
    if(!camResult || !camResult.ok) return;
    const blob = new Blob([camResult.code], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = 'program.nc';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  /* ---------- инструменты: окно каталога/магазина и форма нового инструмента ---------- */

  if(els.openToolWindow) els.openToolWindow.addEventListener('click', () => openToolWindow('catalog'));
  if(els.toolWindowClose) els.toolWindowClose.addEventListener('click', closeToolWindow);
  if(els.toolOverlay) els.toolOverlay.addEventListener('pointerdown', e => { if(e.target === els.toolOverlay) closeToolWindow(); });
  document.querySelectorAll('.tool-tab').forEach(b => b.addEventListener('click', () => {
    toolTab = b.dataset.ttab || 'catalog';
    renderToolWindow();
  }));
  if(els.ntAdd) els.ntAdd.addEventListener('click', addToolFromCatalog);
  if(els.ntReset) els.ntReset.addEventListener('click', () => {
    const tpl = T.getToolType(ntSubtype);
    if(tpl) fillTemplateForm(tpl);
    els.ntMsg.textContent = '';
  });
  if(els.magToolSelect) els.magToolSelect.addEventListener('change', () => setMagazineSlot(magSel, els.magToolSelect.value || null));
  if(els.magClear) els.magClear.addEventListener('click', () => setMagazineSlot(magSel, null));
  window.addEventListener('keydown', e => { if(e.key === 'Escape' && toolWindowOpen) closeToolWindow(); });

  els.addTool.addEventListener('click', () => {
    if(!state.stock) return;
    els.toolForm.classList.toggle('hidden');
    if(!els.toolForm.classList.contains('hidden')){
      resetToolForm();
      els.tfName.focus();
    }
  });
  els.tfCancel.addEventListener('click', () => els.toolForm.classList.add('hidden'));
  els.tfKind.addEventListener('change', syncToolFormFields);
  els.tfAdd.addEventListener('click', () => {
    if(!state.stock) return;
    const kind = els.tfKind.value;
    const meta = T.KIND_META[kind];
    if(!meta) return;
    const d = parseFloat(els.tfD.value.replace(',', '.'));
    if(!(d >= 0.1 && d <= M.MAX_COORD)){ els.tfD.focus(); return; }
    const def = T.defaultsForKind(kind);
    const num = (el, fb) => { const v = parseFloat(el.value.replace(',', '.')); return isFinite(v) ? v : fb; };
    const stickout = num(els.tfStick, def.stickout);
    const holderD = num(els.tfHd, def.holderD);
    const holderLen = num(els.tfHl, def.holderLen);
    const flutes = Math.round(num(els.tfFlutes, def.flutes || 4));
    let rc = num(els.tfRc, def.rc || 0);
    let pitch = num(els.tfPitch, def.pitch || 1);
    if(!(stickout >= 1 && stickout <= M.MAX_COORD) || !(holderD >= 0.1 && holderD <= M.MAX_COORD) ||
       !(holderLen >= 0 && holderLen <= M.MAX_COORD) || !(flutes >= 1 && flutes <= 12)) return;
    const tools = state.tools = state.tools || [];
    let n = 1;
    while(tools.some(t => t.id === 'u' + n)) n++;
    const id = 'u' + n;
    const tool = {
      id, kind, subtype: T.defaultSubtypeForKind(kind),
      name: (els.tfName.value.trim() || `${meta.label} Ø${M.fmt(d)}`).slice(0, 60),
      d, flutes, stickout, holderD, holderLen
    };
    if(meta.rc) tool.rc = Math.max(0, Math.min(d / 2, rc));
    if(meta.pitch) tool.pitch = Math.max(0.05, Math.min(20, pitch));
    tools.push(tool);
    els.toolForm.classList.add('hidden');
    renderOps();
    refresh();
    const det = els.toolsOwn.querySelector(`.tool-edit[data-tool-id="${id}"]`);
    if(det){
      det.open = true;
      if(det.scrollIntoView) det.scrollIntoView({ block: 'nearest' });
    }
  });

  /* ---------- прогон траектории ---------- */

  replayCtl.bind();

  /* ---------- старт ---------- */

  state = loadState();
  syncUI();
  renderStockHoles();
  renderStockElements();
  renderOps();
  refresh();
})();
