/* Инструмент «Фаска / Скругление по граням»: панель над 3D-видом, выбор граней
   кликом (Ctrl — несколько), параметры и список модификаторов формы заготовки. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const FC = window.ZagFaceCore;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let hooks = null;
  let tool = null;            /* 'chamfer' | 'fillet' | null */
  let selection = [];
  let msg = '';
  let lastWindow = '';
  let bound = false;
  let down = null;

  function state(){ return hooks && hooks.getState ? hooks.getState() : null; }
  function windowName(){ return hooks && hooks.getWindow ? hooks.getWindow() : 'stock'; }
  function isSketch(){
    try{ return !!(hooks && hooks.isSketch && hooks.isSketch()); }catch(_){ return false; }
  }
  function target(){
    const win = windowName();
    if(win === 'stock') return 'stock';
    if(win === 'setups') return 'cam';
    return null;
  }
  function paramNum(id, fallback){
    const el = $(id);
    const v = el ? parseFloat(String(el.value).replace(',', '.')) : NaN;
    return Number.isFinite(v) ? v : fallback;
  }

  function setMsg(text){ msg = text || ''; }

  function removeFace(key){
    selection = selection.filter(k => k !== key);
    if(hooks && hooks.refresh) hooks.refresh();
  }
  function selectFace(key, additive){
    if(!key) return;
    if(additive){
      if(selection.includes(key)) selection = selection.filter(k => k !== key);
      else selection.push(key);
    } else selection = [key];
    msg = '';
    if(hooks && hooks.refresh) hooks.refresh();
  }
  function clearSelection(){
    selection = [];
    msg = '';
    if(hooks && hooks.refresh) hooks.refresh();
  }
  function setTool(next){
    tool = next;
    msg = '';
    if(hooks && hooks.refresh) hooks.refresh();
  }

  function renderToolbar(){
    const bar = $('faceToolbar');
    if(!bar) return;
    const s = state();
    const tgt = target();
    const win = windowName();
    /* в окне «Заготовка» панель живёт в дереве построений, в «Установах» — компактно над 3D-видом */
    const host = $('stockFaceToolsHost');
    if(win === 'stock' && host){
      if(bar.parentElement !== host) host.appendChild(bar);
      bar.classList.add('face-toolbar--inline');
    } else {
      const home = $('view3d');
      if(home && bar.parentElement !== home){
        const vh = home.querySelector('.vhint');
        home.insertBefore(bar, vh || null);
      }
      bar.classList.remove('face-toolbar--inline');
    }
    const visible = !!(s && s.stock && tgt && !isSketch());
    bar.classList.toggle('hidden', !visible);
    if(!visible){
      if(tgt === null || isSketch()){ selection = []; }
      return;
    }
    if(lastWindow && lastWindow !== win && selection.length) selection = [];
    lastWindow = win;

    const bCh = $('ftChamfer'), bFi = $('ftFillet');
    if(bCh){ bCh.classList.toggle('active', tool === 'chamfer'); bCh.setAttribute('aria-pressed', tool === 'chamfer' ? 'true' : 'false'); }
    if(bFi){ bFi.classList.toggle('active', tool === 'fillet'); bFi.setAttribute('aria-pressed', tool === 'fillet' ? 'true' : 'false'); }
    const tEl = $('ftTarget');
    if(tEl) tEl.textContent = tgt === 'cam' ? '→ операция обработки' : '→ форма заготовки';

    const isCh = tool === 'chamfer', isFi = tool === 'fillet';
    const showParam = isCh || isFi;
    const sizeFld = $('ftSizeFld'), angleFld = $('ftAngleFld'), radiusFld = $('ftRadiusFld'), addFld = $('ftAddFld');
    if(sizeFld) sizeFld.classList.toggle('hidden', !(tool === 'chamfer' || !showParam));
    if(angleFld) angleFld.classList.toggle('hidden', !(tool === 'chamfer' || !showParam));
    if(radiusFld) radiusFld.classList.toggle('hidden', !isFi);
    if(addFld) addFld.classList.toggle('hidden', !(isFi && tgt === 'stock'));
    const hint = $('ftHint');
    if(hint){
      hint.textContent = !tool
        ? 'Кликните ребро (только это ребро) или грань (все её кромки) на 3D-виде. Ctrl — несколько.'
        : (isCh
          ? 'Кликните ребро или грань (Ctrl — несколько). Фаска: размер и угол 0–180°.'
          : 'Кликните ребро или грань (Ctrl — несколько). Скругление: только радиус; «Наращивать» — галтель в вогнутом стыке.');
    }
    const selEl = $('ftSel');
    if(selEl){
      if(!selection.length) selEl.innerHTML = '<span class="tool-meta">Грани не выбраны</span>';
      else selEl.innerHTML = selection.map(k =>
        `<span class="ft-chip">${esc(FC.faceLabel(s, k))}<button type="button" class="ft-chip-x" data-ft-remove="${esc(k)}" aria-label="Убрать грань">✕</button></span>`
      ).join('');
    }
    const applyBtn = $('ftApply');
    if(applyBtn) applyBtn.disabled = !(tool && selection.length);
    const msgEl = $('ftMsg');
    if(msgEl) msgEl.textContent = msg;
  }

  function renderModsList(){
    const box = $('stockFaceOps');
    if(!box) return;
    const s = state();
    if(!s || !s.stock){ box.innerHTML = ''; return; }
    const mods = Array.isArray(s.stock.faceOps) ? s.stock.faceOps : [];
    if(!mods.length){
      box.innerHTML = '<div class="note">Фасок и скруглений по граням пока нет. Выберите инструмент выше и кликните грань в 3D-виде.</div>';
      return;
    }
    box.innerHTML = mods.map((m, i) => {
      const isCh = m.type !== 'fillet';
      const prm = isCh
        ? `<div class="fld"><label>Размер, мм</label><input data-fi-k="size" type="number" min="0.1" step="0.5" value="${esc(m.size)}" aria-label="Размер фаски ${i + 1}"></div>
           <div class="fld"><label>Угол, ° (0–180)</label><input data-fi-k="angle" type="number" min="0" max="180" step="1" value="${esc(m.angle)}" aria-label="Угол фаски ${i + 1}"></div>`
        : `<div class="fld"><label>Радиус, мм</label><input data-fi-k="radius" type="number" min="0.1" step="0.5" value="${esc(m.radius)}" aria-label="Радиус скругления ${i + 1}"></div>
           <div class="fld"><label>Режим</label><select data-fi-k="mode" aria-label="Режим скругления ${i + 1}">
             <option value="cut"${m.mode !== 'add' ? ' selected' : ''}>снимать материал</option>
             <option value="add"${m.mode === 'add' ? ' selected' : ''}>наращивать (вогнутый стык)</option>
           </select></div>`;
      return `<div class="op-card face-mod" data-fi="${i}">
        <div class="op-head">
          <span class="op-no">${i + 1}</span>
          <span class="op-name">${isCh ? 'Фаска по грани' : 'Скругление по грани'}</span>
          <span class="op-type">${isCh ? 'фаска' : 'скругление'}</span>
          <button class="icon-btn move" type="button" data-fi-up title="Выше" aria-label="Переместить выше"${i === 0 ? ' disabled' : ''}>↑</button>
          <button class="icon-btn move" type="button" data-fi-down title="Ниже" aria-label="Переместить ниже"${i === mods.length - 1 ? ' disabled' : ''}>↓</button>
          <label class="chk face-mod-use"><input type="checkbox" data-fi-use${m.disabled ? '' : ' checked'}> вкл</label>
          <button class="icon-btn" type="button" data-fi-del title="Удалить" aria-label="Удалить ${isCh ? 'фаску' : 'скругление'} ${i + 1}">✕</button>
        </div>
        <div class="tool-meta face-mod-faces">Грани/рёбра: ${esc(FC.facesLabel(s, m.faces))}</div>
        <div class="grid2">${prm}</div>
      </div>`;
    }).join('');
  }

  function refresh(){
    renderToolbar();
    renderModsList();
  }

  function apply(){
    const s = state();
    const tgt = target();
    if(!s || !s.stock || !tgt) return;
    if(!tool){ setMsg('Сначала выберите «Фаска» или «Скругление».'); refresh(); return; }
    if(!selection.length){ setMsg('Сначала кликните нужную грань (Ctrl — несколько).'); refresh(); return; }
    if(s.stock.shape === 'revolve'){ setMsg('Фаски и скругления по граням недоступны для тела вращения.'); refresh(); return; }
    const gNow = M.geom(s);
    if(s.stock.shape === 'prism' && selection.some(k => k === 'stock:top' || k === 'stock:side') && window.ZagFaceSolid && !window.ZagFaceSolid.isConvex(FC.stockLoop(gNow, 0))){ setMsg('Для невыпуклого контура заготовки фаски/скругления по граням пока недоступны.'); refresh(); return; }
    let faces = selection.filter(k => FC.isValidKey ? FC.isValidKey(s, gNow, k) : !!(FC.faceContour(s, gNow, k)));
    if(!faces.length){ setMsg('Выбранные грани не найдены в текущей заготовке.'); refresh(); return; }
    if(tool === 'chamfer'){
      const size = paramNum('ftSize', 2), angle = paramNum('ftAngle', 45);
      if(!(size > 0)){ setMsg('Размер фаски должен быть больше 0.'); refresh(); return; }
      if(!(angle >= 0 && angle <= 180)){ setMsg('Угол фаски должен быть от 0 до 180°.'); refresh(); return; }
      const dm = FC.chamferDims(size, angle);
      if(!(dm.width > 1e-6 && dm.depth > 1e-6)){ setMsg('Угол фаски 0° или 180° не снимает материал — задайте угол между 0 и 180°.'); refresh(); return; }
      if(tgt === 'stock'){
        const mods = FC.ensureMods(s.stock);
        mods.push({ type: 'chamfer', faces, size, angle });
        if(hooks.save) hooks.save();
        selection = [];
        setMsg('Фаска добавлена в форму заготовки.');
        if(hooks.refresh) hooks.refresh();
      } else {
        const op = M.normalizeOp({ type: 'edge_finish', kind: 'chamfer', faces, size, angle, toolId: 'mill-10' });
        if(!op){ setMsg('Не удалось создать операцию фаски.'); refresh(); return; }
        s.ops.push(op);
        if(hooks.save) hooks.save();
        selection = [];
        setMsg('Операция «Фаска по грани» добавлена в обработку.');
        if(hooks.refresh) hooks.refresh();
        if(hooks.renderOps) hooks.renderOps();
      }
      return;
    }
    const radius = paramNum('ftRadius', 2);
    if(!(radius > 0)){ setMsg('Радиус скругления должен быть больше 0.'); refresh(); return; }
    if(tgt === 'stock'){
      const addMode = !!($('ftAdd') && $('ftAdd').checked);
      if(addMode){
        const els = Array.isArray(s.stock.elements) ? s.stock.elements : [];
        const ok = faces.filter(k => {
          if(k === 'stock:top') return true;
          const m = /^el:(\d+):(top|side)$/.exec(k);
          return !!(m && els[+m[1]] && els[+m[1]].kind === 'boss');
        });
        if(!ok.length){
          setMsg('Наращивание возможно только для вогнутых стыков: верх заготовки или грань выступа.');
          refresh();
          return;
        }
        faces = ok;
      }
      const mods = FC.ensureMods(s.stock);
      mods.push({ type: 'fillet', faces, radius, mode: addMode ? 'add' : 'cut' });
      if(hooks.save) hooks.save();
      selection = [];
      setMsg(addMode ? 'Скругление с наращиванием добавлено в форму заготовки.' : 'Скругление добавлено в форму заготовки.');
      if(hooks.refresh) hooks.refresh();
    } else {
      const op = M.normalizeOp({ type: 'edge_finish', kind: 'fillet', faces, radius, toolId: 'mill-10' });
      if(!op){ setMsg('Не удалось создать операцию скругления.'); refresh(); return; }
      s.ops.push(op);
      if(hooks.save) hooks.save();
      selection = [];
      setMsg('Операция «Скругление по грани» добавлена в обработку.');
      if(hooks.refresh) hooks.refresh();
      if(hooks.renderOps) hooks.renderOps();
    }
  }

  function bind(h){
    if(bound) return;
    bound = true;
    hooks = h;
    const bCh = $('ftChamfer'), bFi = $('ftFillet'), applyBtn = $('ftApply'), resetBtn = $('ftReset');
    if(bCh) bCh.addEventListener('click', () => setTool('chamfer'));
    if(bFi) bFi.addEventListener('click', () => setTool('fillet'));
    if(applyBtn) applyBtn.addEventListener('click', apply);
    if(resetBtn) resetBtn.addEventListener('click', clearSelection);
    const sel = $('ftSel');
    if(sel) sel.addEventListener('click', e => {
      const b = e.target.closest('[data-ft-remove]');
      if(b) removeFace(b.dataset.ftRemove);
    });
    const box = $('stockFaceOps');
    if(box){
      box.addEventListener('click', e => {
        const del = e.target.closest('[data-fi-del]');
        const up = e.target.closest('[data-fi-up]');
        const down = e.target.closest('[data-fi-down]');
        if(!del && !up && !down) return;
        const card = (del || up || down).closest('[data-fi]');
        const s = state();
        const arr = s && s.stock && Array.isArray(s.stock.faceOps) ? s.stock.faceOps : [];
        const idx = card ? +card.dataset.fi : -1;
        if(idx < 0 || !arr[idx]) return;
        if(del){ arr.splice(idx, 1); }
        else {
          const k = idx + (up ? -1 : 1);
          if(k < 0 || k >= arr.length) return;
          const tmp = arr[idx]; arr[idx] = arr[k]; arr[k] = tmp;
        }
        if(hooks.save) hooks.save();
        if(hooks.refresh) hooks.refresh();
      });
      box.addEventListener('change', e => {
        const s = state();
        const arr = s && s.stock && Array.isArray(s.stock.faceOps) ? s.stock.faceOps : [];
        const card = e.target.closest('[data-fi]');
        if(!card) return;
        const idx = +card.dataset.fi;
        const mod = arr[idx];
        if(!mod) return;
        const t = e.target;
        if(t.matches('[data-fi-use]')){ if(t.checked) delete mod.disabled; else mod.disabled = true; }
        else if(t.matches('[data-fi-k]')){
          const k = t.dataset.fiK;
          const v = parseFloat(String(t.value).replace(',', '.'));
          if(k === 'mode'){ mod.mode = t.value === 'add' ? 'add' : 'cut'; }
          else if(k === 'angle'){ if(v >= 0 && v <= 180) mod.angle = v; }
          else if((k === 'size' || k === 'radius') && v > 0) mod[k] = v;
        }
        if(hooks.save) hooks.save();
        if(hooks.refresh) hooks.refresh();
      });
    }
    const c = $('c3d');
    if(c){
      c.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; }, true);
      c.addEventListener('click', e => {
        if(!tool || !target() || isSketch()) return;
        if(!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
        if(!hooks.pick) return;
        const r = c.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        const tgt = target();
        const ek = hooks.pickEdge ? hooks.pickEdge(mx, my) : null;
        let key = null;
        if(ek && tgt === 'stock') key = ek;
        else {
          const hit = hooks.pick(mx, my);
          key = FC.faceKeyForHit(hit);
          if(!key && ek){
            setMsg('Отдельные рёбра пока поддерживаются для формы заготовки (окно «Заготовка»).');
            renderToolbar();
            return;
          }
        }
        if(!key) return;
        if(tgt === 'stock' && key.startsWith('holeop:')){
          setMsg('Отверстия-операции обрабатываются в окне «Установы».');
          renderToolbar();
          return;
        }
        selectFace(key, e.ctrlKey || e.metaKey);
      });
    }
    refresh();
  }

  function opCardHTML(op, i, h){
    const s = state();
    const isCh = op.kind !== 'fillet';
    const name = isCh ? 'Фаска по грани' : 'Скругление по грани';
    const tag = isCh ? 'фаска' : 'скругление';
    const faces = s ? FC.facesLabel(s, op.faces) : (op.faces || []).join(', ');
    const fields = isCh
      ? `<div class="fld"><label>Размер, мм</label><input data-k="size" type="number" min="0.1" step="0.5" value="${esc(op.size)}" aria-label="Размер фаски ${i + 1}"></div>
         <div class="fld"><label>Угол, ° (0–180)</label><input data-k="angle" type="number" min="0" max="180" step="1" value="${esc(op.angle)}" aria-label="Угол фаски ${i + 1}"></div>`
      : `<div class="fld"><label>Радиус, мм</label><input data-k="radius" type="number" min="0.1" step="0.5" value="${esc(op.radius)}" aria-label="Радиус скругления ${i + 1}"></div>`;
    return `${h.head(i, name, tag)}
      <div class="tool-meta face-op-faces">Грани: ${esc(faces)}</div>
      <div class="grid3">${fields}</div>
      ${h.tool('edge_finish', 'Фреза', op, i)}
      ${h.tune(op)}`;
  }

  window.ZagFaceTools = {
    bind, refresh, getSelection: () => selection.slice(), selectFace, clearSelection, setTool, apply,
    opCardHTML, getTool: () => tool
  };
})();
