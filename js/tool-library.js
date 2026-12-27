/* Общие операции с библиотекой инструментов и магазином (используются на app.html и tools.html). */
(function(){
  'use strict';

  const T = window.ZagTools;
  const M = window.ZagModel;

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

  function nextOwnToolId(state){
    const used = new Set((state.tools || []).map(t => t.id));
    let n = 1;
    while(used.has('u' + n)) n++;
    return 'u' + n;
  }

  /* Замена для операций, теряющих свой инструмент (удаление/смена типа):
     резьба — на ближайший метчик каталога (у «своего по диаметру» нет шага), остальное — «свой по диаметру». */
  function fallbackToolForOp(state, op, u){
    if(op.type === 'thread'){
      const taps = T.listFor('thread');
      let best = taps[0] || null;
      taps.forEach(t => { if(best && Math.abs(t.d - u.d) < Math.abs(best.d - u.d)) best = t; });
      if(best){ op.toolId = best.id; op.toolD = best.d; return; }
    }
    op.toolId = 'custom';
    op.toolD = u.d;
  }

  function changeUserToolKind(state, u, nk){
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
      fallbackToolForOp(state, op, u);
    });
  }

  function deleteUserTool(state, u, entry){
    if(entry){
      const opsList = entry.ops.map(i => i + 1).join(', ');
      const conv = u.kind === 'tap'
        ? 'Операции резьбы будут переведены на ближайший метчик каталога, остальные — на «свой инструмент по диаметру».'
        : 'Операции будут переведены на «свой инструмент по диаметру» с тем же Ø.';
      if(!window.confirm(`Инструмент «${u.name}» используется в операциях: ${opsList}.\nУдалить его из библиотеки? ${conv}`)) return false;
      (state.ops || []).forEach(op => {
        if(op && op.toolId === u.id) fallbackToolForOp(state, op, u);
      });
    }
    state.tools = (state.tools || []).filter(x => x.id !== u.id);
    if(Array.isArray(state.magazine)){
      state.magazine = state.magazine.map(k => k === 'lib:' + u.id ? null : k);
    }
    return true;
  }

  /* «Сделать своим»: копия каталожного/разового инструмента в библиотеку + привязка операций и ячейки к копии.
     Возвращает id нового инструмента. */
  function copyToolToLibrary(state, t){
    const meta = T.KIND_META[t.kind] || T.KIND_META.endmill;
    const def = T.defaultsForKind(t.kind);
    const id = nextOwnToolId(state);
    const nt = {
      id, kind: t.kind, subtype: t.subtype || T.defaultSubtypeForKind(t.kind),
      name: (t.name || `${meta.label} Ø${t.d}`).slice(0, 60),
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
    return id;
  }

  /* Кандидаты для ячейки магазина: инструменты программы, затем прочие свои инструменты. */
  function magazineCandidates(state, plan){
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

  window.ZagToolLib = {
    normUserField, nextOwnToolId, fallbackToolForOp, changeUserToolKind,
    deleteUserTool, copyToolToLibrary, magazineCandidates
  };
})();
