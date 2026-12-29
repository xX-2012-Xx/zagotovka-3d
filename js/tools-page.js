/* Страница «Каталог и магазин»: каталог типов, своя библиотека и визуальный магазин станка. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const T = window.ZagTools;
  const L = window.ZagToolLib;

  const KEY = 'zagotovka3d-v4';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const els = {
    catalogSum: $('catalogSum'), ntGroups: $('ntGroups'), ntSubtypes: $('ntSubtypes'), ntInfo: $('ntInfo'),
    ntPreview: $('ntPreview'), ntPreviewInfo: $('ntPreviewInfo'),
    ntName: $('ntName'), ntD: $('ntD'), ntRc: $('ntRc'), ntFlutes: $('ntFlutes'), ntPitch: $('ntPitch'),
    ntAngle: $('ntAngle'), ntTipAngle: $('ntTipAngle'), ntTipR: $('ntTipR'),
    ntStick: $('ntStick'), ntHd: $('ntHd'), ntHl: $('ntHl'), ntCode: $('ntCode'),
    ntAdd: $('ntAdd'), ntReset: $('ntReset'), ntMsg: $('ntMsg'),
    librarySum: $('librarySum'), toolsOwn: $('toolsOwn'), addTool: $('addTool'), toolForm: $('toolForm'),
    tfKind: $('tfKind'), tfName: $('tfName'), tfD: $('tfD'), tfRc: $('tfRc'), tfFlutes: $('tfFlutes'),
    tfPitch: $('tfPitch'), tfAngle: $('tfAngle'), tfTipAngle: $('tfTipAngle'), tfTipR: $('tfTipR'),
    tfStick: $('tfStick'), tfHd: $('tfHd'), tfHl: $('tfHl'), tfAdd: $('tfAdd'), tfCancel: $('tfCancel'),
    toolsSummary: $('toolsSummary'), magTopSum: $('magTopSum'),
    magBody: $('magBody'), magDrum: $('magDrum'), magPrev: $('magPrev'), magNext: $('magNext'),
    magSlotLabel: $('magSlotLabel'), magPanelTitle: $('magPanelTitle'), magPreview: $('magPreview'),
    magInfo: $('magInfo'), magUnplaced: $('magUnplaced'), magActions: $('magActions'),
    magPicker: $('magPicker'), magEditor: $('magEditor')
  };

  const MAG_SLOTS = M.MAG_SLOTS;
  const MAG_STEP = 360 / MAG_SLOTS;

  let state = null;
  /* каталог открывается на первом типе из справочника: 1 Метчик → 2 Сверло → 3 Фреза → 4 Резьбофреза */
  let catalogGroup = T.TOOL_GROUPS[0] ? T.TOOL_GROUPS[0].id : 'tap';
  let catalogSubtype = ((T.TOOL_TYPES.find(x => x.group === catalogGroup) || T.TOOL_TYPES[0] || {}).id) || '';
  let catalogInitialized = false;

  /* ---------- состояние (общее с app.html через localStorage) ---------- */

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

  function renderAll(openToolId){
    renderSummary();
    renderOwn(openToolId);
    renderMagazine();
  }

  function commit(openToolId){
    saveLocal();
    renderAll(openToolId);
  }

  function renderSummary(){
    if(!state) return;
    const plan = M.toolPlan(state);
    const own = Array.isArray(state.tools) ? state.tools.length : 0;
    const magOcc = Array.isArray(state.magazine) ? state.magazine.filter(Boolean).length : 0;
    els.toolsSummary.textContent = `В программе: ${plan.list.length} · своих: ${own} · в магазине: ${magOcc}/${MAG_SLOTS}`;
    els.magTopSum.textContent = `Занято ${magOcc} из ${MAG_SLOTS}`;
    els.librarySum.textContent = own ? `${own} шт.` : 'пусто';
    if(els.catalogSum) els.catalogSum.textContent = `${T.TOOL_GROUPS.length} типа · ${T.TOOL_TYPES.length} подтипов`;
  }

  /* ---------- каталог типов ---------- */

  function fillTemplateForm(tpl){
    if(!tpl) return;
    const def = tpl.defaults || {};
    const fields = tpl.fields || [];
    els.ntName.value = `${tpl.label} Ø${M.fmt(def.d != null ? def.d : 10)}`.slice(0, 60);
    els.ntD.value = def.d != null ? def.d : 10;
    els.ntRc.value = def.rc != null ? def.rc : 0;
    els.ntFlutes.value = def.flutes != null ? def.flutes : 4;
    els.ntPitch.value = def.pitch != null ? def.pitch : 1;
    els.ntAngle.value = def.angle != null ? def.angle : 90;
    els.ntTipAngle.value = def.tipAngle != null ? def.tipAngle : 118;
    els.ntTipR.value = def.tipR != null ? def.tipR : 0;
    els.ntStick.value = def.stickout != null ? def.stickout : 50;
    els.ntHd.value = def.holderD != null ? def.holderD : 40;
    els.ntHl.value = def.holderLen != null ? def.holderLen : 50;
    els.ntCode.value = '';
    document.querySelectorAll('#cardCatalog [data-nt]').forEach(el => {
      el.classList.toggle('hidden', !fields.includes(el.dataset.nt));
    });
    document.querySelectorAll('#cardCatalog [data-ntl]').forEach(el => {
      el.textContent = T.fieldLabel(tpl, el.dataset.ntl);
    });
    updateNtPreview(tpl);
  }

  /* Текущие параметры формы каталога → образ инструмента для предпросмотра. */
  function catalogSample(tpl){
    const def = tpl.defaults || {};
    const num = (el, fb) => { const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) ? v : fb; };
    const meta = T.KIND_META[tpl.kind] || {};
    const d = Math.max(0.1, num(els.ntD, def.d != null ? def.d : 10));
    const s = { kind: tpl.kind, subtype: tpl.id, d, flutes: Math.round(num(els.ntFlutes, def.flutes != null ? def.flutes : 4)) };
    if(meta.rc) s.rc = Math.max(0, Math.min(d / 2, num(els.ntRc, def.rc != null ? def.rc : 0)));
    if(meta.pitch) s.pitch = num(els.ntPitch, def.pitch != null ? def.pitch : 1);
    if(meta.angle) s.angle = Math.max(20, Math.min(160, num(els.ntAngle, def.angle != null ? def.angle : 90)));
    if(meta.tip){
      s.tipAngle = Math.max(20, Math.min(180, num(els.ntTipAngle, def.tipAngle != null ? def.tipAngle : 118)));
      s.tipR = Math.max(0, Math.min(d / 2, num(els.ntTipR, def.tipR != null ? def.tipR : 0)));
    }
    return s;
  }

  function updateNtPreview(tpl){
    tpl = tpl || T.getToolType(catalogSubtype);
    if(!tpl || !els.ntPreview) return;
    const sample = catalogSample(tpl);
    els.ntPreview.innerHTML = T.toolSvg(sample, { size: 148, labels: true });
    els.ntPreviewInfo.innerHTML = `<b>${esc(T.toolTypeLabel(sample))}</b><br><span class="tool-meta">${esc(T.describeTool(sample))}</span><br><span class="note" style="margin-top:4px">Вид схематичный, по текущим параметрам формы (не в масштабе).</span>`;
  }

  function renderCatalog(){
    const tpl = T.getToolType(catalogSubtype) || T.TOOL_TYPES[0];
    if(!tpl) return;
    if(!T.TOOL_TYPES.some(x => x.group === catalogGroup)) catalogGroup = tpl.group;
    els.ntGroups.innerHTML = T.TOOL_GROUPS.map(g =>
      `<button type="button" class="nt-chip${g.id === catalogGroup ? ' active' : ''}" data-ntgroup="${esc(g.id)}" aria-pressed="${g.id === catalogGroup ? 'true' : 'false'}">${esc(g.label)}</button>`).join('');
    els.ntGroups.querySelectorAll('[data-ntgroup]').forEach(b => b.addEventListener('click', () => {
      const gid = b.dataset.ntgroup;
      const first = T.TOOL_TYPES.find(x => x.group === gid);
      if(!first) return;
      catalogGroup = gid; catalogSubtype = first.id;
      fillTemplateForm(first);
      els.ntMsg.textContent = '';
      renderCatalog();
    }));
    const list = T.TOOL_TYPES.filter(x => x.group === catalogGroup);
    els.ntSubtypes.innerHTML = list.map(x =>
      `<button type="button" class="nt-chip${x.id === catalogSubtype ? ' active' : ''}" data-ntsub="${esc(x.id)}" aria-pressed="${x.id === catalogSubtype ? 'true' : 'false'}">${esc(x.label)}</button>`).join('');
    els.ntSubtypes.querySelectorAll('[data-ntsub]').forEach(b => b.addEventListener('click', () => {
      const tt = T.getToolType(b.dataset.ntsub);
      if(!tt) return;
      catalogSubtype = tt.id; catalogGroup = tt.group;
      fillTemplateForm(tt);
      els.ntMsg.textContent = '';
      renderCatalog();
    }));
    const labels = window.ZagCam.OP_LABELS || {};
    const ops = (tpl.ops || []).map(o => labels[o] || o);
    els.ntInfo.innerHTML = `
      <div><b>${esc(T.groupLabel(tpl.group))} · ${esc(tpl.label)}</b><span class="nt-src">${esc(tpl.source || '')}</span></div>
      <div>Материал / исполнение: ${esc(tpl.material || '—')}</div>
      <div>Совместимые операции: ${ops.length ? esc(ops.join(', ')) : 'нет — резьбофрезерование пока не поддерживается'}</div>
      <div class="nt-note">${esc(tpl.note || '')}</div>`;
  }

  function initCatalog(){
    if(catalogInitialized) return;
    const tpl = T.getToolType(catalogSubtype) || T.TOOL_TYPES[0];
    if(tpl){ catalogGroup = tpl.group; catalogSubtype = tpl.id; fillTemplateForm(tpl); }
    catalogInitialized = true;
    renderCatalog();
  }

  function addToolFromCatalog(){
    const tpl = T.getToolType(catalogSubtype);
    if(!tpl) return;
    const d = parseFloat(els.ntD.value.replace(',', '.'));
    if(!(d >= 0.1 && d <= M.MAX_COORD)){ els.ntMsg.textContent = 'Ø должен быть от 0.1 до 100000 мм.'; els.ntD.focus(); return; }
    const num = (el, fb) => { const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) ? v : fb; };
    const def = T.defaultsForKind(tpl.kind, tpl.id);
    const meta = T.KIND_META[tpl.kind] || {};
    const stickout = num(els.ntStick, def.stickout);
    const holderD = num(els.ntHd, def.holderD);
    const holderLen = num(els.ntHl, def.holderLen);
    const flutes = Math.round(num(els.ntFlutes, def.flutes || 4));
    const rc = num(els.ntRc, def.rc != null ? def.rc : 0);
    const pitch = num(els.ntPitch, def.pitch != null ? def.pitch : 1);
    const angle = num(els.ntAngle, def.angle != null ? def.angle : 90);
    const tipAngle = num(els.ntTipAngle, def.tipAngle != null ? def.tipAngle : 118);
    const tipR = num(els.ntTipR, def.tipR != null ? def.tipR : 0);
    const shapeOk = (!meta.rc || (rc >= 0 && rc <= d / 2 + 1e-9)) &&
      (!meta.pitch || (pitch >= 0.05 && pitch <= 20)) &&
      (!meta.angle || (angle >= 20 && angle <= 160)) &&
      (!meta.tip || ((tipAngle >= 20 && tipAngle <= 180) && tipR >= 0 && tipR <= d / 2 + 1e-9));
    if(!(stickout >= 1 && stickout <= M.MAX_COORD) || !(holderD >= 0.1 && holderD <= M.MAX_COORD) ||
       !(holderLen >= 0 && holderLen <= M.MAX_COORD) || !(flutes >= 1 && flutes <= 12) || !shapeOk){
      els.ntMsg.textContent = 'Проверьте параметры: вылет (≥1), державка, зубья (1…12), R угла (0…Ø/2), угол (20…160°), угол при вершине (20…180°) и радиус при вершине (0…Ø/2).';
      return;
    }
    const tools = state.tools = state.tools || [];
    const id = L.nextOwnToolId(state);
    const fields = tpl.fields || [];
    const tool = {
      id, kind: tpl.kind, subtype: tpl.id,
      name: (els.ntName.value.trim() || `${tpl.label} Ø${M.fmt(d)}`).slice(0, 60),
      d, flutes, stickout, holderD, holderLen
    };
    if(fields.includes('rc')) tool.rc = rc;
    if(fields.includes('pitch')) tool.pitch = pitch;
    if(fields.includes('angle')) tool.angle = angle;
    if(fields.includes('tipAngle')) tool.tipAngle = tipAngle;
    if(fields.includes('tipR')) tool.tipR = tipR;
    const code = els.ntCode.value.trim();
    if(code) tool.code = code.slice(0, 60);
    tools.push(tool);
    saveLocal();
    renderAll();
    els.ntMsg.textContent = `Добавлено в «Мои инструменты»: ${tool.name} (${T.toolTypeLabel(tool)}).`;
  }

  /* ---------- мои инструменты ---------- */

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
      const show = (k === 'rc' && meta.rc) || (k === 'pitch' && meta.pitch) || (k === 'flutes' && !meta.pitch) ||
        (k === 'angle' && meta.angle) || ((k === 'tipAngle' || k === 'tipR') && meta.tip);
      el.classList.toggle('hidden', !show);
    });
    els.toolForm.querySelectorAll('[data-tfl]').forEach(el => {
      el.textContent = T.fieldLabel({ kind }, el.dataset.tfl);
    });
    const sub = T.defaultSubtypeForKind(kind);
    const def = T.defaultsForKind(kind, sub);
    els.tfD.value = kind === 'facemill' ? 63 : kind === 'drill' ? 8.5 : kind === 'tap' ? 6 : 10;
    els.tfRc.value = def.rc != null ? def.rc : 0;
    els.tfFlutes.value = def.flutes || 4;
    els.tfPitch.value = def.pitch != null ? def.pitch : 1;
    els.tfAngle.value = def.angle != null ? def.angle : 90;
    els.tfTipAngle.value = def.tipAngle != null ? def.tipAngle : 118;
    els.tfTipR.value = def.tipR != null ? def.tipR : 0;
    els.tfStick.value = def.stickout;
    els.tfHd.value = def.holderD;
    els.tfHl.value = def.holderLen;
  }

  function addOwnToolFromForm(){
    const kind = els.tfKind.value;
    const meta = T.KIND_META[kind];
    if(!meta) return;
    const d = parseFloat(els.tfD.value.replace(',', '.'));
    if(!(d >= 0.1 && d <= M.MAX_COORD)){ els.tfD.focus(); return; }
    const sub = T.defaultSubtypeForKind(kind);
    const def = T.defaultsForKind(kind, sub);
    const num = (el, fb) => { const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) ? v : fb; };
    const stickout = num(els.tfStick, def.stickout);
    const holderD = num(els.tfHd, def.holderD);
    const holderLen = num(els.tfHl, def.holderLen);
    const flutes = Math.round(num(els.tfFlutes, def.flutes || 4));
    const rc = num(els.tfRc, def.rc != null ? def.rc : 0);
    const pitch = num(els.tfPitch, def.pitch != null ? def.pitch : 1);
    const angle = num(els.tfAngle, def.angle != null ? def.angle : 90);
    const tipAngle = num(els.tfTipAngle, def.tipAngle != null ? def.tipAngle : 118);
    const tipR = num(els.tfTipR, def.tipR != null ? def.tipR : 0);
    const shapeOk = (!meta.rc || (rc >= 0 && rc <= d / 2 + 1e-9)) &&
      (!meta.pitch || (pitch >= 0.05 && pitch <= 20)) &&
      (!meta.angle || (angle >= 20 && angle <= 160)) &&
      (!meta.tip || ((tipAngle >= 20 && tipAngle <= 180) && tipR >= 0 && tipR <= d / 2 + 1e-9));
    if(!(stickout >= 1 && stickout <= M.MAX_COORD) || !(holderD >= 0.1 && holderD <= M.MAX_COORD) ||
       !(holderLen >= 0 && holderLen <= M.MAX_COORD) || !(flutes >= 1 && flutes <= 12) || !shapeOk) return;
    const tools = state.tools = state.tools || [];
    const id = L.nextOwnToolId(state);
    const tool = {
      id, kind, subtype: sub,
      name: (els.tfName.value.trim() || `${meta.label} Ø${M.fmt(d)}`).slice(0, 60),
      d, flutes, stickout, holderD, holderLen
    };
    if(meta.rc) tool.rc = rc;
    if(meta.pitch) tool.pitch = pitch;
    if(meta.angle) tool.angle = angle;
    if(meta.tip){ tool.tipAngle = tipAngle; tool.tipR = tipR; }
    tools.push(tool);
    els.toolForm.classList.add('hidden');
    commit(id);
    const det = els.toolsOwn.querySelector(`.tool-edit[data-tool-id="${id}"]`);
    if(det && det.scrollIntoView) det.scrollIntoView({ block: 'nearest' });
  }

  function renderOwn(openToolId){
    const own = Array.isArray(state.tools) ? state.tools : [];
    const plan = M.toolPlan(state);
    const openIds = new Set();
    els.toolsOwn.querySelectorAll('.tool-edit[open]').forEach(d => openIds.add(d.dataset.toolId));
    if(openToolId) openIds.add(openToolId);
    els.toolsOwn.innerHTML = '';
    if(!own.length){
      const d = document.createElement('div');
      d.className = 'note';
      d.textContent = 'Своих инструментов нет. «+ Инструмент» добавит фрезу, сверло или метчик с нужными Ø, R, вылетом и державкой — потом его можно выбрать в операции.';
      els.toolsOwn.appendChild(d);
      return;
    }
    own.forEach(u => {
      const meta = T.KIND_META[u.kind] || T.KIND_META.endmill;
      const entry = plan.list.find(e => e.key === 'lib:' + u.id);
      const det = document.createElement('details');
      det.className = 'tool-edit';
      det.dataset.toolId = u.id;
      if(openIds.has(u.id)) det.open = true;
      const lab = (k, fb) => {
        const l = T.fieldLabel({ kind: u.kind, subtype: u.subtype }, k);
        return l && l !== k ? l : fb;
      };
      const fields = [
        ['name', 'Название', 'text', u.name, { maxlength: 60 }],
        ['d', 'Ø, мм', 'number', u.d, { min: 0.1, step: 0.5 }]
      ];
      if(meta.rc) fields.push(['rc', lab('rc', 'R угла, мм'), 'number', u.rc != null ? u.rc : 0, { min: 0, step: 0.05 }]);
      if(meta.angle) fields.push(['angle', lab('angle', 'Угол фаски, °'), 'number', u.angle != null ? u.angle : 90, { min: 20, max: 160, step: 1 }]);
      if(meta.tip){
        fields.push(['tipAngle', lab('tipAngle', 'Угол при вершине, °'), 'number', u.tipAngle != null ? u.tipAngle : 118, { min: 20, max: 180, step: 1 }]);
        fields.push(['tipR', lab('tipR', 'Радиус при вершине, мм'), 'number', u.tipR != null ? u.tipR : 0, { min: 0, step: 0.05 }]);
      }
      if(meta.pitch) fields.push(['pitch', 'Шаг резьбы, мм', 'number', u.pitch != null ? u.pitch : 1, { min: 0.05, step: 0.05 }]);
      fields.push(['flutes', 'Зубьев', 'number', u.flutes, { min: 1, max: 12, step: 1 }]);
      const advFields = [
        ['stickout', 'Вылет, мм', 'number', u.stickout, { min: 1, step: 5 }],
        ['holderD', 'Ø державки, мм', 'number', u.holderD, { min: 0.1, step: 1 }],
        ['holderLen', 'Длина державки, мм', 'number', u.holderLen, { min: 0, step: 5 }]
      ];
      const fieldHtml = ([key, label, type, val, attrs]) =>
        `<div class="fld"><label>${label}</label><input data-uk="${key}" type="${type}" value="${esc(String(val))}"${Object.entries(attrs).map(([a, v]) => ` ${a}="${v}"`).join('')} aria-label="${esc(label)}: ${esc(u.name)}"></div>`;
      const ownKinds = T.USER_KINDS.includes(u.kind) ? T.USER_KINDS : T.USER_KINDS.concat([u.kind]);
      const kindOpts = ownKinds.map(k =>
        `<option value="${k}"${k === u.kind ? ' selected' : ''}>${esc(T.KIND_META[k].label)}</option>`).join('');
      const stateText = entry ? `T${entry.tno} · ${entry.ops.map(i => 'оп. ' + (i + 1)).join(', ')}` : 'не используется';
      det.innerHTML = `
        <summary>
          <span class="tool-ico">${T.toolSvg(u, { size: 34 })}</span>
          <span class="tool-name">${esc(u.name)}</span>
          <span class="tool-tag own">${esc(meta.label)}</span>
          <span class="tool-state">${esc(stateText)}</span>
        </summary>
        <div class="tool-preview">
          <div class="tool-preview-img">${T.toolSvg(u, { size: 118, labels: true })}</div>
          <div class="tool-preview-info">
            <b>${esc(T.toolTypeLabel(u))}</b><br>
            <span class="tool-meta">${esc(T.describeTool(u))}${u.code ? ' · ' + esc(u.code) : ''}</span>
          </div>
        </div>
        <div class="grid2 tool-edit-grid">
          <div class="fld"><label>Тип</label><select data-uk="kind" aria-label="Тип инструмента: ${esc(u.name)}">${kindOpts}</select></div>
          ${fields.map(fieldHtml).join('')}
        </div>
        <details class="adv-params">
          <summary>Вылет и державка</summary>
          <div class="grid2 tool-edit-grid">${advFields.map(fieldHtml).join('')}</div>
        </details>
        <div class="tool-edit-foot">
          <span class="tool-meta">${esc(T.describeTool(u))}${u.code ? ' · ' + esc(u.code) : ''} · ${esc(T.toolTypeLabel(u))}</span>
          <button class="mini danger" type="button" data-tudel title="${entry ? 'Удалить; операции будут переведены на замену (резьба — ближайший метчик каталога)' : 'Удалить инструмент'}">Удалить</button>
        </div>`;
      det.querySelectorAll('[data-uk]').forEach(inp => {
        inp.addEventListener('change', () => {
          const k = inp.dataset.uk;
          if(k === 'kind'){
            if(T.KIND_META[inp.value] && inp.value !== u.kind){
              L.changeUserToolKind(state, u, inp.value);
              commit(u.id);
            }
            return;
          }
          const raw = inp.value.trim();
          if(k === 'name'){
            if(raw) u.name = raw.slice(0, 60);
            else inp.value = u.name;
          } else {
            const v = parseFloat(raw.replace(',', '.'));
            const ok = L.normUserField(u, k, v);
            if(ok === null) inp.value = String(u[k] == null ? '' : u[k]);
            else u[k] = ok;
            if(k === 'd'){
              if(u.rc != null && u.rc > u.d / 2) u.rc = u.d / 2;
              if(u.tipR != null && u.tipR > u.d / 2) u.tipR = u.d / 2;
            }
          }
          commit(u.id);
        });
      });
      const delBtn = det.querySelector('[data-tudel]');
      if(delBtn) delBtn.addEventListener('click', () => {
        if(!L.deleteUserTool(state, u, entry)) return;
        commit();
      });
      els.toolsOwn.appendChild(det);
    });
  }

  /* ---------- магазин станка: цилиндр Ø300 × 100 в прямоугольной диметрии, 24 паза ----------
     Торец цилиндра обращён к зрителю; ось X — 7°10′ к горизонту, вертикаль без искажения,
     глубина (ось цилиндра) — 41°25′ с коэффициентом 0.5 (ГОСТ 2.317). Инструменты —
     тела вращения параллельно оси цилиндра, режущей частью наружу. */

  let magSel = 0;
  let magRot = 180;    /* целевой угол поворота кольца пазов (накапливается); 180° — выбранный паз внизу */
  let magShown = 180;  /* показанный угол при анимации */
  let magRaf = 0;
  let magDialog = null;   /* null | 'add' | 'edit' */
  let magMoveFrom = null; /* ячейка-источник в режиме «Переставить» */

  const MG = {
    VBX: 150, VBY: 60, VBW: 600, VBH: 600,    /* видимая рамка viewBox (квадрат) */
    R: 150, D: 100, FZ: 50,                   /* Ø300 × 100 (3:1) */
    AXX: 7.1667 * Math.PI / 180, AXY: 41.25 * Math.PI / 180,
    KD: 0.5, S: 1.35,
    SLOT_R: 125, SLOT_A: 11, SLOT_RR: 3, SLOT_D: 15, /* 24 паза 22×22, R3, глубина 15, окружность Ø250 */
    HOLE_R: 50,                               /* центральное отверстие Ø100 */
    TOOL_SEAT: 2                              /* инструмент утоплен в паз на 2 мм */
  };

  function mgRaw(x, y, z){
    return {
      x: x * Math.cos(MG.AXX) - z * MG.KD * Math.cos(MG.AXY),
      y: x * Math.sin(MG.AXX) - y + z * MG.KD * Math.sin(MG.AXY)
    };
  }
  const MG_F0 = mgRaw(0, 0, MG.FZ);
  const MG_TX = 412 - MG_F0.x * MG.S, MG_TY = 352 - MG_F0.y * MG.S;
  function mgP(x, y, z){
    const p = mgRaw(x, y, z);
    return [MG_TX + p.x * MG.S, MG_TY + p.y * MG.S];
  }
  /* локальные координаты относительно центра паза на переднем торце; dz=0 — торец, плюс — к зрителю */
  function mgL(lx, ly, dz){
    return [
      MG.S * (lx * Math.cos(MG.AXX) - dz * MG.KD * Math.cos(MG.AXY)),
      MG.S * (lx * Math.sin(MG.AXX) - ly + dz * MG.KD * Math.sin(MG.AXY))
    ];
  }
  const mgNum = v => Number(v).toFixed(1);
  const mgPath = pts => pts.map((p, i) => (i ? 'L' : 'M') + mgNum(p[0]) + ' ' + mgNum(p[1])).join(' ') + ' Z';
  function mgHull(points){
    const pts = points.map(p => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for(const p of pts){ while(lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for(let i = pts.length - 1; i >= 0; i--){ const p = pts[i]; while(up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  /* окружность радиуса r в сечении на расстоянии dz от торца (в локальных координатах) */
  function mgRing(r, dz, n = 40){
    const out = [];
    for(let i = 0; i < n; i++){
      const a = Math.PI * 2 * i / n;
      out.push(mgL(r * Math.cos(a), r * Math.sin(a), dz));
    }
    return out;
  }
  function mgSlotPts(scale){
    const a = MG.SLOT_A * scale, r = MG.SLOT_RR * scale, seg = 6;
    const out = [];
    const corners = [[a - r, a - r, 0], [-(a - r), a - r, 90], [-(a - r), -(a - r), 180], [a - r, -(a - r), 270]];
    for(const [ox, oy, start] of corners){
      for(let i = 0; i <= seg; i++){
        const ang = (start + 90 * i / seg) * Math.PI / 180;
        out.push(mgL(ox + r * Math.cos(ang), oy + r * Math.sin(ang), 0));
      }
    }
    return out;
  }
  const MG_V = [mgL(0, 0, -MG.SLOT_D)[0], mgL(0, 0, -MG.SLOT_D)[1]];  /* смещение дна паза на экране */

  function mgPocketSvg(k){
    const pts = mgSlotPts(1);
    const d = mgPath(pts);
    const floor = pts.map(p => [p[0] + MG_V[0], p[1] + MG_V[1]]);
    let s = `<defs><clipPath id="mgpc${k}"><path d="${d}"/></clipPath></defs>`;
    s += `<path d="${d}" fill="#04060f"/>`;
    s += `<g clip-path="url(#mgpc${k})">`;
    s += `<path d="${mgPath(floor)}" fill="#1b1250" stroke="#8b6ff0" stroke-opacity=".9" stroke-width="1.1"/>`;
    for(let i = 0; i < pts.length; i++){
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if(-mx * MG_V[0] - my * MG_V[1] > 0.01){
        const q = [a, b, [b[0] + MG_V[0], b[1] + MG_V[1]], [a[0] + MG_V[0], a[1] + MG_V[1]]];
        s += `<path d="${mgPath(q)}" fill="#42309e" stroke="#6d28d9" stroke-opacity=".6" stroke-width=".8"/>`;
      }
    }
    s += `</g>`;
    s += `<path d="${d}" fill="none" stroke="#6d28d9" stroke-width="1.8" stroke-linejoin="round"/>`;
    return s;
  }

  /* инструмент — тело вращения вдоль оси цилиндра (локально от центра паза) */
  const MG_BASE_SIDE = '#0a0e26', MG_BASE_CAP = '#111739';
  function mgSolid(d, col, cap, sw){
    const base = cap ? MG_BASE_CAP : MG_BASE_SIDE;
    const op = cap ? '.52' : '.24';
    return `<path d="${d}" fill="${base}"/>` +
      `<path d="${d}" fill="${col}" fill-opacity="${op}" stroke="${col}" stroke-width="${sw || 2}" stroke-linejoin="round"/>`;
  }
  function mgCyl(r, z0, z1, col){
    const silPts = mgHull(mgRing(r, z0).concat(mgRing(r, z1)));
    return mgSolid(mgPath(silPts), col, false, 2) + mgSolid(mgPath(mgRing(r, z1)), col, true, 1.5);
  }
  function mgCone(z0, z1, r0, r1, col){
    const silPts = mgHull(mgRing(r0, z0).concat(mgRing(r1, z1)));
    let s = mgSolid(mgPath(silPts), col, true, 2);
    if(r1 > 0.6) s += mgSolid(mgPath(mgRing(r1, z1)), col, true, 1.2);
    return s;
  }
  function mgToolSvg(info, uid){
    const kind = info.kind || 'endmill';
    const col = T.kindAccent(kind);
    /* в магазине инструменты рисуются в половину реального размера (Ø63 — как Ø31.5),
       чтобы помещались в паз и большие фрезы не перекрывали соседние ячейки */
    const MG_TOOL_K = 0.5;
    const dReal = Math.max(0.1, Number(info.d) || 10);
    const d = dReal * MG_TOOL_K;
    const r = d / 2;
    const stick = Math.max(1, Number(info.stickout) || 50) * MG_TOOL_K;
    const zb = -2 - MG.TOOL_SEAT;
    const zt = Math.max(zb + 2, stick - MG.TOOL_SEAT);
    let s = '';
    if(kind === 'facemill'){
      /* хвостовик + чашка-цилиндр, в центре торца вырезан цилиндр (пластин в центре нет) */
      const headH = Math.max(6, Math.min(26, d * 0.42));
      const shankR = Math.max(2.5, Math.min(14, d * 0.24));
      const zHB = zt - headH;
      s += mgCyl(shankR, zb, Math.max(zb + 1, zHB), col);
      const silPts = mgHull(mgRing(r, zHB).concat(mgRing(r, zt)));
      s += mgSolid(mgPath(silPts), col, false, 2);
      const boreR = Math.min(r * 0.32, 9), boreD = Math.min(12, headH);
      const open = mgPath(mgRing(boreR, zt));
      s += `<defs><clipPath id="mgb${uid}"><path d="${open}"/></clipPath></defs>`;
      s += `<path d="${open}" fill="#03050f"/>`;
      s += `<g clip-path="url(#mgb${uid})"><path d="${mgPath(mgRing(boreR, zt - boreD))}" fill="#1b1250" stroke="#8b6ff0" stroke-opacity=".8" stroke-width="1"/></g>`;
      const ringD = `${mgPath(mgRing(r, zt))} ${open}`;
      s += `<path d="${ringD}" fill-rule="evenodd" fill="${MG_BASE_CAP}"/>`;
      s += `<path d="${ringD}" fill-rule="evenodd" fill="${col}" fill-opacity=".52" stroke="${col}" stroke-width="1.6" stroke-linejoin="round"/>`;
    } else if(kind === 'drill' || kind === 'chamfer'){
      /* сверло — цилиндр + конус; фасочная — цилиндр + конус угла фаски */
      let coneH, tipR = 0.3;
      if(kind === 'drill'){
        const ang = Math.max(20, Math.min(180, Number(info.tipAngle) || 118));
        tipR = Math.max(0, Math.min(r * 0.9, Number(info.tipR) || 0));
        coneH = (r - tipR) / Math.tan(ang * Math.PI / 360);
      } else {
        const ang = Math.max(20, Math.min(160, Number(info.angle) || 90));
        coneH = (r - tipR) / Math.tan(ang * Math.PI / 360);
      }
      coneH = Math.max(0.2, Math.min(coneH, stick * 0.85));
      s += mgCyl(r, zb, zt - coneH, col);
      s += mgCone(zt - coneH, zt, r, Math.max(tipR, 0.3), col);
    } else if(kind === 'tap' || kind === 'threadmill'){
      /* метчик: цилиндр с фаской и кольцами-витками */
      const coneH = Math.min(2, stick * 0.2);
      s += mgCyl(r, zb, zt - coneH, col);
      s += mgCone(zt - coneH, zt, r, r * 0.82, col);
      for(let i = 0; i < 5; i++){
        const z = zb + (zt - coneH - zb) * (0.35 + i * 0.12);
        s += `<path d="${mgPath(mgRing(r, z))}" fill="none" stroke="${col}" stroke-opacity=".45" stroke-width="1"/>`;
      }
    } else if(kind === 'endmill' && Number(info.rc) >= dReal / 2 - 1e-6){
      /* сферическая концевая: цилиндр + полусфера на кончике */
      s += mgCyl(r, zb, zt - r, col);
      s += mgSolid(mgPath(mgRing(r, zt - r)), col, true, 1.6);
    } else {
      /* концевая/корпусная фреза — цилиндр */
      s += mgCyl(r, zb, zt, col);
    }
    return s;
  }

  const mgPctX = x => (((x - MG.VBX) / MG.VBW) * 100).toFixed(2) + '%';
  const mgPctY = y => (((y - MG.VBY) / MG.VBH) * 100).toFixed(2) + '%';

  /* центры пазов на экране при угле поворота кольца angleDeg */
  function mgCenters(angleDeg){
    const out = [];
    for(let k = 0; k < MAG_SLOTS; k++){
      const rad = (k * MAG_STEP + angleDeg) * Math.PI / 180;
      out.push(mgP(MG.SLOT_R * Math.sin(rad), MG.SLOT_R * Math.cos(rad), MG.FZ));
    }
    return out;
  }

  function mgBuildSvg(plan, centers){
    const front = mgRing(MG.R, 0, 160), back = mgRing(MG.R, -MG.D, 160);
    const c0 = mgP(0, 0, MG.FZ);
    let s = `<g class="mag-cyl" transform="translate(${mgNum(c0[0])} ${mgNum(c0[1])})">` +
      `<path d="${mgPath(mgHull(front.concat(back)))}" fill="#4b0082" fill-opacity=".22" stroke="#5b21b6" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="${mgPath(front)}" fill="#4b0082" fill-opacity=".12" stroke="#6d28d9" stroke-width="3.2"/></g>`;
    /* центральное отверстие Ø100 в середине торца: видна внутренняя стенка и дальний проём */
    const holeR = MG.HOLE_R;
    const hFront = mgRing(holeR, 0, 96), hBack = mgRing(holeR, -MG.D, 96);
    const holeD = mgPath(hFront);
    s += `<g class="mag-hole" transform="translate(${mgNum(c0[0])} ${mgNum(c0[1])})">` +
      `<defs><clipPath id="mgHoleClip"><path d="${holeD}"/></clipPath></defs>` +
      `<path d="${holeD}" fill="#03040c"/>` +
      `<g clip-path="url(#mgHoleClip)">` +
      `<path d="${mgPath(mgHull(hFront.concat(hBack)))}" fill="#1b1250"/>` +
      `<path d="${mgPath(hBack)}" fill="#03040c" stroke="#6d28d9" stroke-opacity=".55" stroke-width="1.2"/>` +
      `</g>` +
      `<path d="${holeD}" fill="none" stroke="#6d28d9" stroke-width="3"/></g>`;
    s += `<g class="mag-pockets">`;
    for(let k = 0; k < MAG_SLOTS; k++){
      s += `<g data-mg="${k}" transform="translate(${mgNum(centers[k][0])} ${mgNum(centers[k][1])})">${mgPocketSvg(k)}</g>`;
    }
    s += `</g>`;
    const occ = [];
    for(let k = 0; k < MAG_SLOTS; k++){
      const key = state.magazine[k] || null;
      const info = key ? M.toolByKey(state, key, plan) : null;
      if(info) occ.push({ k, info });
    }
    /* нижние инструменты рисуем раньше: верхние выступают вперёд и перекрывают их */
    occ.sort((a, b) => centers[b.k][1] - centers[a.k][1]);
    s += `<g class="mag-tools">`;
    for(const o of occ){
      s += `<g data-mg="${o.k}" data-kind="${esc(o.info.kind || 'endmill')}" transform="translate(${mgNum(centers[o.k][0])} ${mgNum(centers[o.k][1])})">${mgToolSvg(o.info, o.k)}</g>`;
    }
    s += `</g>`;
    /* выбранный паз — золотой контур и пунктирное кольцо поверх */
    s += `<g class="mag-sel" data-mgsel="${magSel}" transform="translate(${mgNum(centers[magSel][0])} ${mgNum(centers[magSel][1])})">` +
      `<path d="${mgPath(mgSlotPts(1.26))}" fill="none" stroke="#fbbf24" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="4 4"/>` +
      `<path d="${mgPath(mgSlotPts(1))}" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-linejoin="round"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MG.VBX} ${MG.VBY} ${MG.VBW} ${MG.VBH}" role="img" aria-label="Магазин ATC: цилиндр Ø300, 24 паза">${s}</svg>`;
  }

  /* двигает уже нарисованные группы при анимации поворота кольца (без пересборки SVG) */
  function mgApplyCenters(){
    if(!els.magBody || !els.magDrum) return;
    const centers = mgCenters(magShown);
    els.magBody.querySelectorAll('[data-mg]').forEach(g => {
      const k = +g.dataset.mg;
      if(centers[k]) g.setAttribute('transform', `translate(${mgNum(centers[k][0])} ${mgNum(centers[k][1])})`);
    });
    const sel = els.magBody.querySelector('[data-mgsel]');
    if(sel && centers[magSel]) sel.setAttribute('transform', `translate(${mgNum(centers[magSel][0])} ${mgNum(centers[magSel][1])})`);
    els.magDrum.querySelectorAll('.mag-slot').forEach(b => {
      const k = +b.dataset.slot;
      if(!centers[k]) return;
      b.style.left = mgPctX(centers[k][0]);
      b.style.top = mgPctY(centers[k][1]);
    });
    els.magBody.dataset.angle = magShown.toFixed(1);
  }

  /* выбранный паз стоит на станции смены внизу: при повороте кольца на 180° − slot·15° его угол = 180°. */
  function targetAngle(slot){
    const base = 180 - slot * MAG_STEP;
    return base + Math.round((magRot - base) / 360) * 360;
  }

  function animateDrum(to){
    cancelAnimationFrame(magRaf);
    const from = magShown;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(reduce || Math.abs(to - from) < 0.01){
      magShown = to;
      renderMagazine();
      return;
    }
    const dur = 380, t0 = performance.now();
    const tick = now => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      magShown = from + (to - from) * e;
      mgApplyCenters();
      if(t < 1) magRaf = requestAnimationFrame(tick);
      else { magShown = to; renderMagazine(); }
    };
    magRaf = requestAnimationFrame(tick);
  }

  function fillMagPanel(plan){
    els.magPanelTitle.textContent = `Ячейка ${magSel + 1}`;
    els.magSlotLabel.textContent = `Ячейка ${magSel + 1}`;
    const curKey = state.magazine[magSel] || '';
    const info = curKey ? M.toolByKey(state, curKey, plan) : null;
    els.magInfo.innerHTML = '';
    if(!curKey || !info){
      els.magInfo.textContent = 'Ячейка свободна.';
      if(els.magPreview) els.magPreview.innerHTML = '<div class="mag-preview-empty">Пусто — нажмите «Добавить инструмент».</div>';
      return;
    }
    const entry = plan.map.get(curKey);
    const tText = entry
      ? `T${entry.tno}${entry.manualTno ? ' (вручную)' : ' (авто)'} · ${entry.ops.map(i => 'оп. ' + (i + 1)).join(', ')}`
      : 'не используется в программе — номер T появится, когда добавите операцию';
    els.magInfo.innerHTML = `${esc(T.toolTypeLabel(info))} · Ø${M.fmt(info.d)}<br>${esc(tText)}` +
      (curKey.startsWith('custom:') ? '<br>Разовый «свой по диаметру».' : '');
    if(els.magPreview){
      els.magPreview.innerHTML = `<div class="mag-preview-img">${T.toolSvg(info, { size: 118, labels: true })}</div>` +
        `<div class="mag-preview-info"><b>${esc(info.name)}</b><br><span class="tool-meta">${esc(T.describeTool(info))}</span></div>`;
    }
  }

  function updateMagSelection(){
    if(!els.magDrum) return;
    els.magDrum.querySelectorAll('.mag-slot').forEach(b => {
      const on = +b.dataset.slot === magSel;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    fillMagPanel(M.toolPlan(state));
    renderMagActions();
  }

  function renderMagazine(){
    if(!els.magBody || !els.magDrum) return;
    if(!Array.isArray(state.magazine)) state.magazine = Array(MAG_SLOTS).fill(null);
    while(state.magazine.length < MAG_SLOTS) state.magazine.push(null);
    if(state.magazine.length > MAG_SLOTS) state.magazine.length = MAG_SLOTS;
    if(magSel < 0 || magSel >= MAG_SLOTS) magSel = 0;
    const plan = M.toolPlan(state);
    const centers = mgCenters(magShown);
    els.magBody.innerHTML = mgBuildSvg(plan, centers);
    els.magBody.dataset.angle = magShown.toFixed(1);
    els.magDrum.innerHTML = '';
    for(let slot = 0; slot < MAG_SLOTS; slot++){
      const key = state.magazine[slot] || null;
      const info = key ? M.toolByKey(state, key, plan) : null;
      const entry = key ? plan.map.get(key) : null;
      const tno = entry ? entry.tno : null;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mag-slot' + (info ? ' occupied' : '') + (slot === magSel ? ' selected' : '') +
        (info ? ' kd-' + (info.kind || 'endmill') : '');
      b.dataset.slot = String(slot);
      b.dataset.kind = info ? (info.kind || 'endmill') : '';
      b.setAttribute('aria-pressed', slot === magSel ? 'true' : 'false');
      const label = info
        ? `Ячейка ${slot + 1}: ${info.name}${tno ? ', T' + tno : ', T не назначен'}`
        : `Ячейка ${slot + 1}: пусто`;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.style.left = mgPctX(centers[slot][0]);
      b.style.top = mgPctY(centers[slot][1]);
      b.innerHTML = `<span class="mag-num">ЯЧ. ${slot + 1}</span>` +
        (info ? `<span class="mag-t">${tno ? 'T' + tno : 'без T'}</span>` : '') +
        `<span class="mag-name">${info ? esc(info.name) : 'пусто'}</span>`;
      b.addEventListener('click', () => onSlotClick(slot));
      els.magDrum.appendChild(b);
    }
    fillMagPanel(plan);
    renderMagActions();
    renderUnplaced(plan);
  }

  function renderUnplaced(plan){
    const inMag = new Set(state.magazine.filter(Boolean));
    const missing = plan.list.filter(t => !inMag.has(t.key));
    if(!plan.list.length){
      els.magUnplaced.innerHTML = '<div class="note">В программе пока нет инструментов — добавьте операции на странице обработки или создайте инструменты в каталоге.</div>';
    } else if(!missing.length){
      els.magUnplaced.innerHTML = '<div class="note">Все инструменты программы размещены в магазине.</div>';
    } else {
      els.magUnplaced.innerHTML = missing.map(t =>
        `<div class="mag-unplaced-row"><span><b>T${t.tno}</b> · ${esc(t.name)}</span><button class="mini" type="button" data-magplace="${esc(t.key)}">В свободную ячейку</button></div>`).join('');
      els.magUnplaced.querySelectorAll('[data-magplace]').forEach(btn => btn.addEventListener('click', () => {
        const key = btn.dataset.magplace;
        const free = state.magazine.findIndex(k => !k);
        if(free < 0){ window.alert(`Все ${MAG_SLOTS} ячеек магазина заняты — освободите ячейку.`); return; }
        state.magazine[free] = key;
        magSel = free;
        magRot = targetAngle(free);
        magDialog = null;
        magMoveFrom = null;
        saveLocal();
        renderAll();
        animateDrum(magRot);
      }));
    }
  }

  function rotateToSlot(slot){
    slot = ((Math.round(slot) % MAG_SLOTS) + MAG_SLOTS) % MAG_SLOTS;
    const target = targetAngle(slot);
    magSel = slot;
    magRot = target;
    updateMagSelection();
    animateDrum(target);
  }

  function stepMagazine(dir){
    rotateToSlot(magSel + dir);
  }

  function onSlotClick(slot){
    slot = ((Math.round(slot) % MAG_SLOTS) + MAG_SLOTS) % MAG_SLOTS;
    if(magMoveFrom != null){ handleMoveTarget(slot); return; }
    magDialog = null;
    rotateToSlot(slot);
  }

  function setMagazineSlot(slot, key){
    if(!Array.isArray(state.magazine)) state.magazine = Array(MAG_SLOTS).fill(null);
    while(state.magazine.length < MAG_SLOTS) state.magazine.push(null);
    if(key){
      for(let i = 0; i < state.magazine.length; i++) if(state.magazine[i] === key) state.magazine[i] = null;
    }
    state.magazine[slot] = key || null;
    saveLocal();
    renderAll();
  }

  /* Кандидаты «Добавить инструмент»: программа, свои, затем готовый каталог VMC1160. */
  function pickerCandidates(plan){
    const base = L.magazineCandidates(state, plan);
    const seen = new Set(base.map(c => c.key));
    const cat = [];
    T.CATALOG.forEach(t => {
      const key = 'cat:' + t.id;
      if(seen.has(key)) return;
      seen.add(key);
      const info = M.toolByKey(state, key, plan);
      if(info) cat.push({ key, info, group: 'catalog', tno: null });
    });
    return base.concat(cat);
  }

  function renderPicker(){
    if(!els.magPicker) return;
    if(magDialog !== 'add'){ els.magPicker.classList.add('hidden'); els.magPicker.innerHTML = ''; return; }
    els.magPicker.classList.remove('hidden');
    const plan = M.toolPlan(state);
    const cands = pickerCandidates(plan);
    const groupHtml = (g, title) => {
      const rows = cands.filter(c => c.group === g);
      if(!rows.length) return '';
      return `<div class="mag-pick-group">${title}</div>` + rows.map(c => {
        const info = c.info;
        return `<button type="button" class="mag-pick-row" data-magpick="${esc(c.key)}">` +
          `<span class="tool-ico">${T.toolSvg(info, { size: 32 })}</span>` +
          `<span class="mag-pick-name">${esc(info.name)}</span>` +
          `<span class="mag-pick-meta">${c.tno ? 'T' + c.tno + ' · ' : ''}${esc(T.toolTypeLabel(info))}</span></button>`;
      }).join('');
    };
    els.magPicker.innerHTML = `<div class="mag-pop-head"><b>Добавить инструмент в ячейку ${magSel + 1}</b>` +
      `<button class="icon-btn" type="button" id="magPickClose" title="Закрыть" aria-label="Закрыть выбор инструмента">✕</button></div>` +
      `<div class="mag-pick-list">${groupHtml('program', 'В программе')}${groupHtml('own', 'Мои инструменты')}${groupHtml('catalog', 'Каталог VMC1160')}</div>`;
    const close = $('magPickClose');
    if(close) close.addEventListener('click', () => { magDialog = null; renderMagActions(); });
    els.magPicker.querySelectorAll('[data-magpick]').forEach(btn => btn.addEventListener('click', () => {
      const key = btn.dataset.magpick;
      magDialog = null;
      magMoveFrom = null;
      setMagazineSlot(magSel, key);
    }));
  }

  function editFieldHtml(id, label, type, value, attrs){
    return `<div class="fld"><label>${label}</label><input id="${id}" type="${type}" value="${esc(String(value))}"${attrs || ''}></div>`;
  }

  function renderEditor(){
    if(!els.magEditor) return;
    if(magDialog !== 'edit'){ els.magEditor.classList.add('hidden'); els.magEditor.innerHTML = ''; return; }
    const key = state.magazine[magSel];
    const plan = M.toolPlan(state);
    const info = key ? M.toolByKey(state, key, plan) : null;
    if(!info){ magDialog = null; els.magEditor.classList.add('hidden'); els.magEditor.innerHTML = ''; return; }
    els.magEditor.classList.remove('hidden');
    const meta = T.KIND_META[info.kind] || T.KIND_META.endmill;
    const copyNote = key.startsWith('lib:')
      ? 'Параметры своего инструмента обновятся для всех операций.'
      : 'Инструмент из каталога/разовый: при сохранении будет создана своя копия в «Моих инструментах» (каталог не меняется).';
    const rows = [];
    rows.push(editFieldHtml('meName', 'Название', 'text', info.name, ' maxlength="60"'));
    rows.push(editFieldHtml('meD', 'Ø, мм', 'number', info.d, ' min="0.1" step="0.5"'));
    if(meta.rc) rows.push(editFieldHtml('meRc', T.fieldLabel({ kind: info.kind, subtype: info.subtype }, 'rc'), 'number', info.rc != null ? info.rc : 0, ' min="0" step="0.05"'));
    if(meta.angle) rows.push(editFieldHtml('meAngle', T.fieldLabel({ kind: info.kind, subtype: info.subtype }, 'angle'), 'number', info.angle != null ? info.angle : 90, ' min="20" max="160" step="1"'));
    if(meta.tip){
      rows.push(editFieldHtml('meTipAngle', T.fieldLabel({ kind: info.kind, subtype: info.subtype }, 'tipAngle'), 'number', info.tipAngle != null ? info.tipAngle : 118, ' min="20" max="180" step="1"'));
      rows.push(editFieldHtml('meTipR', T.fieldLabel({ kind: info.kind, subtype: info.subtype }, 'tipR'), 'number', info.tipR != null ? info.tipR : 0, ' min="0" step="0.05"'));
    }
    if(meta.pitch) rows.push(editFieldHtml('mePitch', 'Шаг резьбы, мм', 'number', info.pitch != null ? info.pitch : 1, ' min="0.05" step="0.05"'));
    rows.push(editFieldHtml('meFlutes', 'Зубьев / пластин', 'number', info.flutes || 4, ' min="1" max="12" step="1"'));
    const advRows = [
      editFieldHtml('meStick', 'Вылет, мм', 'number', info.stickout != null ? info.stickout : 50, ' min="1" step="5"'),
      editFieldHtml('meHd', 'Ø державки, мм', 'number', info.holderD != null ? info.holderD : 40, ' min="0.1" step="1"'),
      editFieldHtml('meHl', 'Длина державки, мм', 'number', info.holderLen != null ? info.holderLen : 50, ' min="0" step="5"')
    ];
    els.magEditor.innerHTML = `<div class="mag-pop-head"><b>Изменить инструмент в ячейке ${magSel + 1}</b>` +
      `<button class="icon-btn" type="button" id="magEditClose" title="Закрыть" aria-label="Закрыть редактирование">✕</button></div>` +
      `<div class="tune-hint">${esc(copyNote)}</div>` +
      `<div class="grid2 tool-edit-grid mag-edit-grid">${rows.join('')}</div>` +
      `<details class="adv-params"><summary>Вылет и державка</summary><div class="grid2 tool-edit-grid">${advRows.join('')}</div></details>` +
      `<div class="mag-edit-actions"><button class="mini primary" type="button" id="meSave">Сохранить</button>` +
      `<button class="mini" type="button" id="meCancel">Отмена</button>` +
      `<button class="mini danger" type="button" id="meRemove" title="Убрать инструмент из ячейки; в библиотеке и программе он останется">Удалить из ячейки</button></div>` +
      `<div id="meMsg" class="tune-hint" role="status"></div>`;
    const cancel = () => { magDialog = null; renderMagActions(); };
    $('magEditClose').addEventListener('click', cancel);
    $('meCancel').addEventListener('click', cancel);
    $('meRemove').addEventListener('click', () => {
      magDialog = null;
      setMagazineSlot(magSel, null);
    });
    $('meSave').addEventListener('click', saveMagEditor);
  }

  function saveMagEditor(){
    const key = state.magazine[magSel];
    if(!key) return;
    const plan = M.toolPlan(state);
    const info = M.toolByKey(state, key, plan);
    if(!info) return;
    const meta = T.KIND_META[info.kind] || T.KIND_META.endmill;
    const val = id => { const el = $(id); return el ? parseFloat(String(el.value).replace(',', '.')) : NaN; };
    const msg = m => { const el = $('meMsg'); if(el) el.textContent = m; };
    const name = ($('meName').value || '').trim().slice(0, 60);
    const d = val('meD');
    if(!(d >= 0.1 && d <= M.MAX_COORD)){ msg('Ø должен быть от 0.1 мм.'); return; }
    const flutes = Math.round(val('meFlutes'));
    if(!(flutes >= 1 && flutes <= 12)){ msg('Число зубьев/пластин — от 1 до 12.'); return; }
    const stickout = val('meStick'), holderD = val('meHd'), holderLen = val('meHl');
    if(!(stickout >= 1 && stickout <= M.MAX_COORD) || !(holderD >= 0.1 && holderD <= M.MAX_COORD) || !(holderLen >= 0 && holderLen <= M.MAX_COORD)){
      msg('Проверьте вылет (≥1) и державку.'); return;
    }
    const shape = {};
    if(meta.rc){ const v = val('meRc'); if(!(v >= 0 && v <= d / 2 + 1e-9)){ msg('R скругления — от 0 до Ø/2.'); return; } shape.rc = v; }
    if(meta.angle){ const v = val('meAngle'); if(!(v >= 20 && v <= 160)){ msg('Угол фаски — от 20 до 160°.'); return; } shape.angle = v; }
    if(meta.tip){
      const ta = val('meTipAngle'), tr = val('meTipR');
      if(!(ta >= 20 && ta <= 180)){ msg('Угол при вершине — от 20 до 180°.'); return; }
      if(!(tr >= 0 && tr <= d / 2 + 1e-9)){ msg('Радиус при вершине — от 0 до Ø/2.'); return; }
      shape.tipAngle = ta; shape.tipR = tr;
    }
    if(meta.pitch){ const v = val('mePitch'); if(!(v >= 0.05 && v <= 20)){ msg('Шаг резьбы — от 0.05 до 20 мм.'); return; } shape.pitch = v; }

    let newKey = key;
    let u = null;
    if(key.startsWith('lib:')){
      const id = key.slice(4);
      u = (state.tools || []).find(t => t.id === id) || null;
    }
    if(!u){
      /* каталог или разовый «свой по диаметру»: делаем свою копию и переводим на неё операции и ячейку */
      const newId = L.copyToolToLibrary(state, info);
      u = (state.tools || []).find(t => t.id === newId) || null;
      newKey = 'lib:' + newId;
      state.magazine[magSel] = newKey;
    }
    if(!u){ msg('Не удалось изменить инструмент.'); return; }
    u.name = name || u.name;
    u.d = d;
    u.flutes = flutes;
    u.stickout = stickout;
    u.holderD = holderD;
    u.holderLen = holderLen;
    ['rc', 'angle', 'tipAngle', 'tipR', 'pitch'].forEach(k => { delete u[k]; });
    Object.assign(u, shape);
    magDialog = null;
    saveLocal();
    renderAll();
  }

  function renderMagActions(){
    if(!els.magActions) return;
    renderPicker();
    renderEditor();
    const key = (state.magazine && state.magazine[magSel]) || null;
    const plan = M.toolPlan(state);
    const info = key ? M.toolByKey(state, key, plan) : null;
    if(magMoveFrom != null){
      const fromKey = state.magazine[magMoveFrom] || null;
      const fromInfo = fromKey ? M.toolByKey(state, fromKey, plan) : null;
      els.magActions.innerHTML = `<div class="mag-move-hint">Переставить «${esc(fromInfo ? fromInfo.name : 'инструмент')}»: выберите другую ячейку на барабане. Если она занята — поменяем инструменты местами.</div>` +
        `<button class="mini" type="button" id="magMoveCancel">Отмена</button>`;
      const c = $('magMoveCancel');
      if(c) c.addEventListener('click', () => { magMoveFrom = null; renderMagActions(); });
      return;
    }
    if(info){
      els.magActions.innerHTML = `<button class="mini primary" type="button" id="magEditTool">Изменить инструмент</button>` +
        `<button class="mini" type="button" id="magMoveTool">Переставить</button>`;
      $('magEditTool').addEventListener('click', () => { magDialog = 'edit'; magMoveFrom = null; renderMagActions(); });
      $('magMoveTool').addEventListener('click', () => { magMoveFrom = magSel; magDialog = null; renderMagActions(); });
    } else {
      els.magActions.innerHTML = `<button class="mini primary" type="button" id="magAddTool">Добавить инструмент</button>`;
      $('magAddTool').addEventListener('click', () => { magDialog = 'add'; magMoveFrom = null; renderMagActions(); });
    }
  }

  function handleMoveTarget(dst){
    if(magMoveFrom == null) return;
    const src = magMoveFrom;
    if(dst === src){ magMoveFrom = null; renderMagActions(); return; }
    if(!Array.isArray(state.magazine)) return;
    const plan = M.toolPlan(state);
    const srcKey = state.magazine[src] || null;
    if(!srcKey){ magMoveFrom = null; renderMagActions(); return; }
    const dstKey = state.magazine[dst] || null;
    if(dstKey){
      const dstInfo = M.toolByKey(state, dstKey, plan);
      const nm = dstInfo ? dstInfo.name : 'другой инструмент';
      if(!window.confirm(`Ячейка ${dst + 1} занята инструментом «${nm}». Поменять инструменты местами?`)) return;
      state.magazine[src] = dstKey;
      state.magazine[dst] = srcKey;
    } else {
      state.magazine[dst] = srcKey;
      state.magazine[src] = null;
    }
    magMoveFrom = null;
    magDialog = null;
    magSel = dst;
    magRot = targetAngle(dst);
    saveLocal();
    renderAll();
    animateDrum(magRot);
  }

  /* ---------- инициализация и обработчики ---------- */

  const cardCatalog = $('cardCatalog');
  if(cardCatalog){
    cardCatalog.addEventListener('input', e => {
      if(e.target && e.target.closest && e.target.closest('.nt-form')) updateNtPreview();
    });
  }
  els.ntAdd.addEventListener('click', addToolFromCatalog);
  els.ntReset.addEventListener('click', () => {
    const tpl = T.getToolType(catalogSubtype);
    if(tpl) fillTemplateForm(tpl);
    els.ntMsg.textContent = '';
  });

  els.addTool.addEventListener('click', () => {
    els.toolForm.classList.toggle('hidden');
    if(!els.toolForm.classList.contains('hidden')){
      resetToolForm();
      els.tfName.focus();
    }
  });
  els.tfCancel.addEventListener('click', () => els.toolForm.classList.add('hidden'));
  els.tfKind.addEventListener('change', syncToolFormFields);
  els.tfAdd.addEventListener('click', addOwnToolFromForm);

  els.magPrev.addEventListener('click', () => stepMagazine(-1));
  els.magNext.addEventListener('click', () => stepMagazine(1));

  window.addEventListener('keydown', e => {
    if(e.key === 'Escape' && (magDialog || magMoveFrom != null)){
      magDialog = null;
      magMoveFrom = null;
      renderMagActions();
      return;
    }
    if(magDialog) return;
    if(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if(t && t.closest && t.closest('input, select, textarea')) return;
    if(e.key === 'ArrowLeft'){ e.preventDefault(); stepMagazine(-1); }
    else if(e.key === 'ArrowRight'){ e.preventDefault(); stepMagazine(1); }
  });

  window.addEventListener('pageshow', e => {
    if(!e.persisted) return;
    state = loadState();
    magDialog = null;
    magMoveFrom = null;
    renderAll();
  });
  window.addEventListener('storage', e => {
    if(e.key !== KEY) return;
    state = loadState();
    magDialog = null;
    magMoveFrom = null;
    renderAll();
  });

  state = loadState();
  initCatalog();
  renderAll();
})();
