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
    ntName: $('ntName'), ntD: $('ntD'), ntRc: $('ntRc'), ntFlutes: $('ntFlutes'), ntPitch: $('ntPitch'),
    ntStick: $('ntStick'), ntHd: $('ntHd'), ntHl: $('ntHl'), ntCode: $('ntCode'),
    ntAdd: $('ntAdd'), ntReset: $('ntReset'), ntMsg: $('ntMsg'),
    librarySum: $('librarySum'), toolsOwn: $('toolsOwn'), addTool: $('addTool'), toolForm: $('toolForm'),
    tfKind: $('tfKind'), tfName: $('tfName'), tfD: $('tfD'), tfRc: $('tfRc'), tfFlutes: $('tfFlutes'),
    tfPitch: $('tfPitch'), tfStick: $('tfStick'), tfHd: $('tfHd'), tfHl: $('tfHl'), tfAdd: $('tfAdd'), tfCancel: $('tfCancel'),
    toolsSummary: $('toolsSummary'), magTopSum: $('magTopSum'), magDrum: $('magDrum'), magPrev: $('magPrev'), magNext: $('magNext'),
    magSlotLabel: $('magSlotLabel'), magJump: $('magJump'), magPanelTitle: $('magPanelTitle'),
    magToolSelect: $('magToolSelect'), magClear: $('magClear'), magInfo: $('magInfo'), magUnplaced: $('magUnplaced')
  };

  const MAG_SLOTS = M.MAG_SLOTS;
  const MAG_STEP = 360 / MAG_SLOTS;

  let state = null;
  let catalogGroup = 'mill';
  let catalogSubtype = 'mill-end-solid';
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
    els.ntStick.value = def.stickout != null ? def.stickout : 50;
    els.ntHd.value = def.holderD != null ? def.holderD : 40;
    els.ntHl.value = def.holderLen != null ? def.holderLen : 50;
    els.ntCode.value = '';
    document.querySelectorAll('#cardCatalog [data-nt]').forEach(el => {
      el.classList.toggle('hidden', !fields.includes(el.dataset.nt));
    });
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
    const id = L.nextOwnToolId(state);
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

  function addOwnToolFromForm(){
    const kind = els.tfKind.value;
    const meta = T.KIND_META[kind];
    if(!meta) return;
    const d = parseFloat(els.tfD.value.replace(',', '.'));
    if(!(d >= 0.1 && d <= M.MAX_COORD)){ els.tfD.focus(); return; }
    const def = T.defaultsForKind(kind);
    const num = (el, fb) => { const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) ? v : fb; };
    const stickout = num(els.tfStick, def.stickout);
    const holderD = num(els.tfHd, def.holderD);
    const holderLen = num(els.tfHl, def.holderLen);
    const flutes = Math.round(num(els.tfFlutes, def.flutes || 4));
    const rc = num(els.tfRc, def.rc || 0);
    const pitch = num(els.tfPitch, def.pitch || 1);
    if(!(stickout >= 1 && stickout <= M.MAX_COORD) || !(holderD >= 0.1 && holderD <= M.MAX_COORD) ||
       !(holderLen >= 0 && holderLen <= M.MAX_COORD) || !(flutes >= 1 && flutes <= 12)) return;
    const tools = state.tools = state.tools || [];
    const id = L.nextOwnToolId(state);
    const tool = {
      id, kind, subtype: T.defaultSubtypeForKind(kind),
      name: (els.tfName.value.trim() || `${meta.label} Ø${M.fmt(d)}`).slice(0, 60),
      d, flutes, stickout, holderD, holderLen
    };
    if(meta.rc) tool.rc = Math.max(0, Math.min(d / 2, rc));
    if(meta.pitch) tool.pitch = Math.max(0.05, Math.min(20, pitch));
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

  /* ---------- магазин станка: визуальный барабан на 24 ячейки ---------- */

  let magSel = 0;
  let magRot = 0;   /* целевой угол барабана (может накапливаться) */
  let magShown = 0; /* текущий показанный угол при анимации */
  let magRaf = 0;

  function targetAngle(slot){
    return slot * MAG_STEP + Math.round((magRot - slot * MAG_STEP) / 360) * 360;
  }

  function applyDrumTransform(angle = magShown){
    if(els.magDrum) els.magDrum.style.transform = `rotateY(${-angle}deg)`;
  }

  function animateDrum(to){
    cancelAnimationFrame(magRaf);
    const from = magShown;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(reduce || Math.abs(to - from) < 0.01){
      magShown = to;
      applyDrumTransform(magShown);
      return;
    }
    const dur = 430, t0 = performance.now();
    const tick = now => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      magShown = from + (to - from) * e;
      applyDrumTransform(magShown);
      if(t < 1) magRaf = requestAnimationFrame(tick);
      else { magShown = to; applyDrumTransform(magShown); }
    };
    magRaf = requestAnimationFrame(tick);
  }

  function fillMagPanel(plan){
    els.magPanelTitle.textContent = `Ячейка ${magSel + 1}`;
    els.magSlotLabel.textContent = `Ячейка ${magSel + 1}`;
    const curKey = state.magazine[magSel] || '';
    const cands = L.magazineCandidates(state, plan);
    if(curKey && !cands.some(c => c.key === curKey)){
      const info = M.toolByKey(state, curKey, plan);
      if(info) cands.push({ key: curKey, tno: plan.map.get(curKey) ? plan.map.get(curKey).tno : null, info, group: 'other' });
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
      const info = M.toolByKey(state, curKey, plan);
      const entry = plan.map.get(curKey);
      if(info){
        const tText = entry
          ? `T${entry.tno}${entry.manualTno ? ' (вручную)' : ' (авто)'} · ${entry.ops.map(i => 'оп. ' + (i + 1)).join(', ')}`
          : 'не используется в программе — номер T появится, когда добавите операцию';
        els.magInfo.innerHTML = `${esc(T.toolTypeLabel(info))} · Ø${M.fmt(info.d)}<br>${esc(tText)}` +
          (curKey.startsWith('custom:') ? '<br>Разовый «свой по диаметру» — лучше скопировать его в «Мои инструменты».' : '');
      }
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
    if(els.magJump) els.magJump.value = String(magSel);
  }

  function renderMagazine(){
    if(!els.magDrum) return;
    if(!Array.isArray(state.magazine)) state.magazine = Array(MAG_SLOTS).fill(null);
    while(state.magazine.length < MAG_SLOTS) state.magazine.push(null);
    if(state.magazine.length > MAG_SLOTS) state.magazine.length = MAG_SLOTS;
    if(magSel < 0 || magSel >= MAG_SLOTS) magSel = 0;
    const plan = M.toolPlan(state);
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
      b.style.setProperty('--a', (slot * MAG_STEP) + 'deg');
      b.setAttribute('aria-pressed', slot === magSel ? 'true' : 'false');
      const label = info
        ? `Ячейка ${slot + 1}: ${info.name}${tno ? ', T' + tno : ', T не назначен'}`
        : `Ячейка ${slot + 1}: пусто`;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.innerHTML = `<span class="mag-num">ЯЧ. ${slot + 1}</span>` + (info
        ? `<span class="mag-name">${esc(info.name)}</span>${tno ? `<span class="mag-t">T${tno}</span>` : '<span class="mag-empty">T не назначен</span>'}`
        : '<span class="mag-empty">пусто</span>');
      b.addEventListener('click', () => rotateToSlot(slot));
      els.magDrum.appendChild(b);
    }
    applyDrumTransform(magShown);
    fillMagPanel(plan);
    renderUnplaced(plan);
    if(els.magJump) els.magJump.value = String(magSel);
  }

  function renderUnplaced(plan){
    const inMag = new Set(state.magazine.filter(Boolean));
    const missing = plan.list.filter(t => !inMag.has(t.key));
    if(!plan.list.length){
      els.magUnplaced.innerHTML = '<div class="note">В программе пока нет инструментов — добавьте операции на странице обработки или создайте инструменты в «Каталоге типов».</div>';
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

  /* ---------- инициализация и обработчики ---------- */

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
  els.magToolSelect.addEventListener('change', () => setMagazineSlot(magSel, els.magToolSelect.value || null));
  els.magClear.addEventListener('click', () => setMagazineSlot(magSel, null));
  els.magJump.addEventListener('change', () => rotateToSlot(parseInt(els.magJump.value, 10) || 0));

  window.addEventListener('keydown', e => {
    if(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if(t && t.closest && t.closest('input, select, textarea')) return;
    if(e.key === 'ArrowLeft'){ e.preventDefault(); stepMagazine(-1); }
    else if(e.key === 'ArrowRight'){ e.preventDefault(); stepMagazine(1); }
  });

  window.addEventListener('pageshow', e => {
    if(!e.persisted) return;
    state = loadState();
    renderAll();
  });
  window.addEventListener('storage', e => {
    if(e.key !== KEY) return;
    state = loadState();
    renderAll();
  });

  /* быстрый переход по 24 ячейкам */
  els.magJump.innerHTML = Array.from({ length: MAG_SLOTS }, (_, i) => `<option value="${i}">Ячейка ${i + 1}</option>`).join('');

  state = loadState();
  initCatalog();
  renderAll();
})();
