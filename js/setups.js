/* Установы проекта: список установов, перенос обработки в реальные поверхности,
   привязка координат к заготовке и общая УП с остановкой M00 между установами. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const r3 = v => Math.round(v * 1000) / 1000;

  function snapshot(s){
    return {
      stock: s && s.stock ? clone(s.stock) : null,
      origin: s && s.origin ? clone(s.origin) : null,
      wcs: (s && s.wcs) || 'G54',
      ops: clone(s && Array.isArray(s.ops) ? s.ops : []),
      fixture: s && s.fixture ? clone(s.fixture) : null
    };
  }
  function count(s){
    if(!s) return 0;
    if(Array.isArray(s.setups)) return s.setups.length;
    return s.stock ? 1 : 0;
  }
  function activeIndex(s){
    return s && Array.isArray(s.setups) && s.setups.length ? Math.max(0, Math.min(s.setups.length - 1, Number(s.activeSetup) || 0)) : 0;
  }
  function list(s){
    const n = count(s);
    if(!n) return [];
    const hasList = Array.isArray(s.setups) && s.setups.length > 0;
    const active = activeIndex(s);
    const out = [];
    for(let i = 0; i < n; i++){
      out.push(hasList ? (i === active ? snapshot(s) : clone(s.setups[i])) : snapshot(s));
    }
    return out;
  }
  function createFirst(s){
    if(!s || !s.stock) return false;
    if(Array.isArray(s.setups) && s.setups.length) return false;
    s.setups = [snapshot(s)];
    s.activeSetup = 0;
    return true;
  }
  function ensure(s){
    if(!s) return;
    if(!Array.isArray(s.setups)) s.setups = [];
    if(!Number.isInteger(s.activeSetup)) s.activeSetup = 0;
  }
  function sync(s){
    if(!s || !s.stock || !Array.isArray(s.setups) || !s.setups.length) return;
    s.activeSetup = activeIndex(s);
    s.setups[s.activeSetup] = snapshot(s);
  }
  function applySnap(s, snap){
    if(!s || !snap || !snap.stock) return false;
    s.stock = clone(snap.stock);
    s.origin = clone(snap.origin);
    s.wcs = snap.wcs || 'G54';
    s.ops = clone(Array.isArray(snap.ops) ? snap.ops : []);
    s.fixture = clone(snap.fixture);
    return true;
  }
  function switchTo(s, idx){
    if(!s || !Array.isArray(s.setups) || !s.setups.length) return false;
    const i = Math.round(Number(idx));
    if(!(i >= 0 && i < s.setups.length) || i === activeIndex(s)) return false;
    sync(s);
    if(!applySnap(s, s.setups[i])) return false;
    s.activeSetup = i;
    return true;
  }
  /* Нормализация состояния с установами: корневые поля — активный установ,
     inactive-снимки нормализуются отдельно через M.normalize. */
  function normalize(raw){
    if(!raw || typeof raw !== 'object') return M.normalize(raw);
    const hasSetupsProp = Array.isArray(raw.setups);
    const rawSetups = hasSetupsProp ? raw.setups.filter(x => x && typeof x === 'object') : [];
    if(!rawSetups.length && !hasSetupsProp) return M.normalize(raw);
    const activeRaw = rawSetups.length ? Math.max(0, Math.min(rawSetups.length - 1, Math.round(Number(raw.activeSetup) || 0))) : 0;
    const rootRaw = Object.assign({}, raw);
    delete rootRaw.setups; delete rootRaw.activeSetup;
    const root = M.normalize(rootRaw);
    if(!rawSetups.length){
      root.setups = [];
      root.activeSetup = 0;
      return root;
    }
    if(!root.stock) return root;
    const setups = [];
    for(let i = 0; i < rawSetups.length; i++){
      if(i === activeRaw){ setups.push(snapshot(root)); continue; }
      const src = Object.assign({}, raw, rawSetups[i]);
      delete src.setups; delete src.activeSetup;
      const n = M.normalize(src);
      setups.push(n.stock ? snapshot(n) : snapshot(root));
    }
    root.setups = setups;
    root.activeSetup = activeRaw;
    return root;
  }

  /* Сдвиг всех привязанных к заготовке координат при смене её нуля/ориентации:
     операции, готовые отверстия, элементы, боковые элементы (u — X или Y, v — Z). */
  function shiftGeometry(s, dx, dy, dzTop){
    if(!s) return;
    const mx = r3(dx || 0), my = r3(dy || 0), mz = r3(dzTop || 0);
    if(!mx && !my && !mz) return;
    (Array.isArray(s.ops) ? s.ops : []).forEach(op => {
      if(!op) return;
      if(op.x != null) op.x = r3(op.x + mx);
      if(op.y != null) op.y = r3(op.y + my);
    });
    if(!s.stock) return;
    (Array.isArray(s.stock.holes) ? s.stock.holes : []).forEach(h => {
      if(!h) return;
      h.x = r3(h.x + mx); h.y = r3(h.y + my);
    });
    (Array.isArray(s.stock.elements) ? s.stock.elements : []).forEach(el => {
      if(!el) return;
      el.x = r3(el.x + mx); el.y = r3(el.y + my);
      if(el.shape === 'prism' && Array.isArray(el.points)){
        el.points.forEach(p => { p.x = r3(p.x + mx); p.y = r3(p.y + my); });
      }
    });
    (Array.isArray(s.stock.sideFeatures) ? s.stock.sideFeatures : []).forEach(f => {
      if(!f || !Array.isArray(f.points)) return;
      const du = (f.side === 'left' || f.side === 'right') ? my : mx;
      f.points.forEach(p => { p.x = r3(p.x + du); p.y = r3(p.y + mz); });
    });
  }

  function findHoleNear(holes, x, y){
    let best = null, bestD = 1.0;
    holes.forEach(h => {
      const d = Math.hypot(h.x - x, h.y - y);
      if(d < bestD){ bestD = d; best = h; }
    });
    return best;
  }
  function cleanSteps(hole, stockHeight){
    const total = hole.through ? stockHeight : Math.min(stockHeight, Math.max(0, Number(hole.depth) || 0));
    const raw = (Array.isArray(hole.steps) ? hole.steps : [])
      .filter(st => st && st.d > hole.d + 0.01 && st.depth > 0 && st.depth <= total + 1e-6)
      .sort((a, b) => a.depth - b.depth);
    const out = [];
    let prevD = hole.d, prevDepth = 0;
    raw.forEach(st => {
      if(st.depth <= prevDepth + 1e-6) return;
      if(st.d >= prevD - 1e-6) return;
      out.push({ d: r3(st.d), depth: r3(st.depth) });
      prevD = st.d; prevDepth = st.depth;
    });
    hole.steps = out.slice(0, 8);
  }

  /* Что сделано в текущем установе, превращается в реальные поверхности заготовки
     для следующего устава. Возвращает новый stock и подсказки о неточностях. */
  function convertOpsToStock(srcState){
    const st = clone(srcState.stock);
    if(!Array.isArray(st.holes)) st.holes = [];
    if(!Array.isArray(st.elements)) st.elements = [];
    const notes = [];
    const g = M.geom(srcState);
    const zH = Math.max(1e-6, g.z1 - g.z0);
    let stockHeight = Number(st.z) || zH;
    const ops = Array.isArray(srcState.ops) ? srcState.ops : [];
    const tops = M.opTopOffsets(srcState);
    if(tops.removed > 1e-6){
      const removed = Math.min(stockHeight - 0.1, tops.removed);
      if(removed > 1e-6){
        stockHeight -= removed;
        st.z = r3(Math.max(0.1, stockHeight));
        notes.push(`Торцевание ${M.fmt(removed)} мм учтено в высоте заготовки.`);
      }
    }
    ops.forEach((op, i) => {
      if(!op) return;
      if(op.type === 'hole'){
        st.holes.push({ x: r3(op.x), y: r3(op.y), d: op.d, depth: op.through ? 0 : op.depth, through: !!op.through, steps: [] });
      } else if(op.type === 'thread'){
        if(!findHoleNear(st.holes, op.x, op.y)){
          st.holes.push({ x: r3(op.x), y: r3(op.y), d: op.d, depth: op.through ? 0 : op.depth, through: !!op.through, steps: [] });
        }
      } else if(op.type === 'pocket'){
        st.elements.push({
          kind: 'cut', shape: 'box', x: r3(op.x), y: r3(op.y),
          w: op.w, h: op.h, r: M.effectivePocketRadius(op),
          depth: r3(op.depth), through: op.depth >= zH - 1e-6
        });
      } else if(op.type === 'slot'){
        const d = Math.max(0.1, (M.toolFor(op, srcState.tools).d || 10));
        const w = Math.max(d, g.x1 - g.x0);
        st.elements.push({
          kind: 'cut', shape: 'box', x: r3((g.x0 + g.x1) / 2), y: r3(op.y),
          w: r3(w), h: r3(d), r: r3(d / 2),
          depth: r3(op.depth), through: op.depth >= zH - 1e-6
        });
      } else if(op.type === 'face'){
        /* уже учтено в общей высоте */
      } else if(op.type === 'chamfer_outer'){
        notes.push(`Операция ${i + 1}: наружная фаска верхней кромки не перенесена в 2.5D-модель заготовки.`);
      } else if(op.type === 'step' || op.type === 'chamfer_hole'){
        const hole = findHoleNear(st.holes, op.x, op.y);
        if(hole){
          const d = op.type === 'step' ? op.stepD : op.edgeD;
          if(d > hole.d + 0.01) hole.steps.push({ d, depth: op.depth });
          cleanSteps(hole, stockHeight);
          if(op.type === 'chamfer_hole') notes.push(`Операция ${i + 1}: фаска отверстия перенесена как ступень Ø${M.fmt(op.edgeD)}.`);
        } else {
          notes.push(`Операция ${i + 1}: не найдено отверстие для переноса ступени/фаски.`);
        }
      }
    });
    return { stock: st, notes };
  }

  function add(s){
    if(!s || !s.stock) return { index: 0, notes: [] };
    ensure(s);
    if(!s.setups.length){ s.setups = [snapshot(s)]; s.activeSetup = 0; }
    sync(s);
    const res = convertOpsToStock(s);
    const next = {
      stock: res.stock,
      origin: clone(s.origin),
      wcs: s.wcs || 'G54',
      ops: [],
      fixture: clone(s.fixture)
    };
    s.setups.push(next);
    s.activeSetup = s.setups.length - 1;
    applySnap(s, next);
    return { index: s.activeSetup, notes: res.notes };
  }

  function setupStates(s){
    const n = count(s);
    const active = activeIndex(s);
    const out = [];
    for(let i = 0; i < n; i++){
      const snap = (Array.isArray(s.setups) && s.setups.length)
        ? (i === active ? snapshot(s) : clone(s.setups[i]))
        : snapshot(s);
      const st = Object.assign({}, s, {
        stock: snap.stock, origin: snap.origin, wcs: snap.wcs, ops: snap.ops, fixture: snap.fixture
      });
      delete st.setups; delete st.activeSetup;
      out.push(st);
    }
    return out;
  }

  function splitCode(code){
    const lines = String(code || '').replace(/\r\n/g, '\n').trimEnd().split('\n');
    let bodyStart = 0;
    for(let i = 0; i < lines.length - 1; i++){
      if(lines[i].trim() === 'G91 G28 X0 Y0' && lines[i + 1].trim() === 'G90'){ bodyStart = i + 2; break; }
    }
    let m30 = lines.length - 1;
    for(let i = lines.length - 1; i >= 0; i--){ if(lines[i].trim() === 'M30'){ m30 = i; break; } }
    const body = bodyStart && m30 - 5 > bodyStart ? lines.slice(bodyStart, m30 - 5) : [];
    return { head: lines.slice(0, bodyStart), body };
  }

  /* Общая УП по всем установам: между секциями M00 и комментарий перезанулить WCS. */
  function generateProgram(s, postId){
    const C = window.ZagCam;
    if(!s || !s.stock || !C || count(s) < 2) return null;
    const states = setupStates(s);
    const allOps = [];
    states.forEach(st => (st.ops || []).forEach(op => allOps.push(op)));
    const plan = M.toolPlan(Object.assign({}, s, { ops: allOps }));
    const toolTno = {};
    plan.list.forEach(t => { toolTno[t.key] = t.tno; });
    const errors = [], warnings = [], sections = [];
    const stats = { ops: 0, tools: plan.list.length, toolChanges: 0, segments: 0, length: 0, cutting: 0, rapid: 0, cutTime: 0, rapidTime: 0, time: 0 };
    if(plan.list.length > M.TOOL_TNO_MAX){
      errors.push(`В программе ${plan.list.length} разных инструментов — магазин ATC VMC1160 на ${M.TOOL_TNO_MAX} позиций; номера T выше ${M.TOOL_TNO_MAX} недопустимы`);
    }
    states.forEach((st, i) => {
      if(!Array.isArray(st.ops) || !st.ops.length) return;
      st.toolTno = Object.assign({}, toolTno);
      const res = C.generate(st, postId || s.post || 'fanuc-0i-mf');
      (res.errors || []).forEach(e => errors.push(`Установ ${i + 1}: ${e}`));
      (res.warnings || []).forEach(w => warnings.push(`Установ ${i + 1}: ${w}`));
      const rs = res.stats || {};
      stats.ops += rs.ops || 0;
      stats.toolChanges += rs.toolChanges || 0;
      stats.segments += rs.segments || 0;
      stats.length = r3(stats.length + (rs.length || 0));
      stats.cutting = r3(stats.cutting + (rs.cutting || 0));
      stats.rapid = r3(stats.rapid + (rs.rapid || 0));
      stats.cutTime = Math.round((stats.cutTime + (rs.cutTime || 0)) * 100) / 100;
      stats.rapidTime = Math.round((stats.rapidTime + (rs.rapidTime || 0)) * 100) / 100;
      stats.time = Math.round((stats.time + (rs.time || 0)) * 100) / 100;
      sections.push({ i, st, res, parts: splitCode(res.code) });
    });
    if(!sections.length) return null;
    if(sections.length > 1) stats.toolChanges += sections.length - 1;
    const firstHead = sections[0].parts.head.length ? sections[0].parts.head : ['%', 'O0001'];
    const head = firstHead.map(l => /^\(FANUC 0I-MF PLUS/.test(l) ? '(FANUC 0I-MF PLUS MULTI-SETUP)' : l);
    const opItems = [], toolItems = [], seenTools = new Set();
    let minZ = Infinity;
    sections.forEach(sec => {
      (sec.res.results || []).forEach(res => {
        opItems.push(`U${sec.i + 1}.${res.index + 1} ${res.ascii} T${res.tno}`);
        if(!seenTools.has(res.tool.key)){
          seenTools.add(res.tool.key);
          toolItems.push(`T${res.tno} ${String(res.tool.kind || '').toUpperCase()} D${res.tool.d.toFixed(2)}`);
        }
      });
      ((sec.res.preview && sec.res.preview.segments) || []).forEach(sg => {
        minZ = Math.min(minZ, sg.a.z, sg.b.z);
      });
    });
    const wrap = (tag, items) => {
      const lines = [];
      let cur = tag;
      items.forEach(it => {
        const part = cur === tag ? ` ${it}` : `; ${it}`;
        if((cur + part).length > 38){ lines.push(cur); cur = '  ' + it; }
        else cur += part;
      });
      lines.push(cur);
      return lines.map(l => `(${l.replace(/[()]/g, ' ').toUpperCase()})`);
    };
    const opsAt = head.findIndex(l => /^\(OPS\b/i.test(l));
    const minAt = head.findIndex(l => /^\(MIN Z\b/i.test(l));
    if(opsAt >= 0 && minAt > opsAt){
      const repl = [].concat(wrap('OPS', opItems), wrap('TOOLS', toolItems));
      if(isFinite(minZ)) repl.push(`(MIN Z ${minZ.toFixed(3)})`);
      head.splice(opsAt, minAt - opsAt + (isFinite(minZ) ? 1 : 0), ...repl);
    }
    const out = head.slice();
    sections.forEach((sec, k) => {
      const ws = sec.st.wcs || 'G54';
      if(k > 0){
        out.push('M9', 'M5', 'G91 G28 Z0', 'G91 G28 X0 Y0', 'G90');
        out.push(`(REZERO ${ws} FOR SETUP ${sec.i + 1})`);
        out.push('M00');
      }
      out.push(`(SETUP ${sec.i + 1} WCS ${ws})`);
      sec.parts.body.forEach(l => out.push(l));
    });
    out.push('M9', 'M5', 'G91 G28 Z0', 'G91 G28 X0 Y0', 'G90', 'M30', '%');
    return { ok: errors.length === 0, errors, warnings, code: out.join('\n') + '\n', stats, sections: sections.length };
  }

  function renderUI(s){
    const bar = $('setupBar'), tabs = $('setupTabs'), addBtn = $('addSetup');
    if(!bar || !tabs) return;
    const n = count(s);
    if(!s || !s.stock || !n){
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const active = activeIndex(s);
    const hasList = Array.isArray(s.setups) && s.setups.length > 0;
    let html = '';
    for(let i = 0; i < n; i++){
      const snap = hasList ? (i === active ? snapshot(s) : s.setups[i]) : snapshot(s);
      const wcs = snap.wcs || 'G54';
      const opsCount = snap.ops ? snap.ops.length : 0;
      html += `<button type="button" class="setup-tab${i === active ? ' active' : ''}" data-setup="${i}" role="tab" aria-selected="${i === active ? 'true' : 'false'}" title="Установ ${i + 1} · ${wcs} · операций: ${opsCount}">Установ ${i + 1}<span class="setup-tab-meta">${wcs} · оп. ${opsCount}</span></button>`;
    }
    tabs.innerHTML = html;
    if(addBtn){
      addBtn.textContent = '+ Установ ' + (n + 1);
      addBtn.title = 'Новый установ: обработка текущего станет реальными поверхностями заготовки';
    }
  }

  function bind(hooks){
    const tabs = $('setupTabs'), addBtn = $('addSetup'), notice = $('setupNotice');
    if(tabs) tabs.addEventListener('click', e => {
      const b = e.target.closest('[data-setup]');
      if(!b) return;
      const st = hooks.getState();
      if(!st) return;
      if(switchTo(st, +b.dataset.setup)){
        if(notice){ notice.textContent = ''; notice.classList.add('hidden'); }
        hooks.reload();
      }
    });
    if(addBtn) addBtn.addEventListener('click', () => {
      const st = hooks.getState();
      if(!st || !st.stock) return;
      const res = add(st);
      if(notice){
        if(res.notes && res.notes.length){
          notice.textContent = res.notes.join(' ');
          notice.classList.remove('hidden');
        } else {
          notice.textContent = '';
          notice.classList.add('hidden');
        }
      }
      hooks.reload(true);
    });
  }

  window.ZagSetups = {
    snapshot, sync, count, activeIndex, list, createFirst, switchTo, normalize, shiftGeometry,
    convertOpsToStock, add, setupStates, generateProgram, renderUI, bind
  };
})();
