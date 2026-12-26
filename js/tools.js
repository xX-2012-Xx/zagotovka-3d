/* Каталог инструмента VMC1160 (по документации станка) + библиотека своих инструментов. */
(() => {
  'use strict';

  const KIND_META = {
    drill:    { label: 'Сверло',         short: 'сверло',   rc: false, pitch: false },
    tap:      { label: 'Метчик',         short: 'метчик',   rc: false, pitch: true  },
    endmill:  { label: 'Концевая фреза', short: 'фреза',    rc: true,  pitch: false },
    facemill: { label: 'Торцевая фреза', short: 'торцевая', rc: true,  pitch: false }
  };

  const OP_KINDS = {
    hole: ['drill'],
    thread: ['tap'],
    pocket: ['endmill'],
    slot: ['endmill'],
    chamfer_outer: ['endmill'],
    chamfer_hole: ['endmill'],
    step: ['endmill'],
    face: ['facemill', 'endmill'],
    contour: ['endmill']
  };
  function kindsFor(opType){ return OP_KINDS[opType] || ['endmill']; }

  /* Геометрия каталога: вылет и державка — ориентировочные (для показа и прогона). */
  const CATALOG = [
    /* Свёрла */
    { id:'drill-3.3',  kind:'drill',   d:3.3,  flutes:2, name:'Сверло Ø3,3',  code:'TTW05033D6' },
    { id:'drill-5',    kind:'drill',   d:5,    flutes:2, name:'Сверло Ø5',    code:'TTW05050D6' },
    { id:'drill-6.8',  kind:'drill',   d:6.8,  flutes:2, name:'Сверло Ø6,8',  code:'TTW05068D8' },
    { id:'drill-8.5',  kind:'drill',   d:8.5,  flutes:2, name:'Сверло Ø8,5',  code:'TTW05085D10' },
    { id:'drill-10.3', kind:'drill',   d:10.3, flutes:2, name:'Сверло Ø10,3', code:'TTW05103D12' },
    { id:'drill-12',   kind:'drill',   d:12,   flutes:2, name:'Сверло Ø12',   code:'TTW05120D12' },
    { id:'drill-13',   kind:'drill',   d:13,   flutes:2, name:'Сверло Ø13',   code:'ZD04-13.0' },
    { id:'drill-20',   kind:'drill',   d:20,   flutes:2, name:'Сверло Ø20',   code:'ZD05-20.0' },

    /* Концевые монолитные фрезы */
    { id:'mill-6',  kind:'endmill', d:6,  flutes:4, name:'Концевая фреза Ø6',  code:'TOTIME48-060S' },
    { id:'mill-8',  kind:'endmill', d:8,  flutes:4, name:'Концевая фреза Ø8',  code:'TOTIME48-080S' },
    { id:'mill-10', kind:'endmill', d:10, flutes:4, name:'Концевая фреза Ø10', code:'TOTIME48-100S' },
    { id:'mill-12', kind:'endmill', d:12, flutes:4, name:'Концевая фреза Ø12', code:'TOTIME48-120S' },
    { id:'mill-14', kind:'endmill', d:14, flutes:4, name:'Концевая фреза Ø14', code:'TOTIME48-140S' },
    { id:'mill-16', kind:'endmill', d:16, flutes:4, name:'Концевая фреза Ø16', code:'TOTIME48-160S' },
    { id:'mill-18', kind:'endmill', d:18, flutes:4, name:'Концевая фреза Ø18', code:'TOTIME48-180S' },
    { id:'mill-20', kind:'endmill', d:20, flutes:4, name:'Концевая фреза Ø20', code:'TOTIME48-200S' },

    /* Торцевые фрезы */
    { id:'face-63-eap', kind:'facemill', d:63, flutes:4, rc:0.8, name:'Торцевая фреза Ø63 EAP400R', code:'EAP400R-63-22-4T' },
    { id:'face-63-tse', kind:'facemill', d:63, flutes:5, rc:0.8, name:'Торцевая фреза Ø63 TSE45',   code:'TSE45-63R05SE12M22' },

    /* Метчики */
    { id:'tap-m4',  kind:'tap', d:4,  pitch:0.7,  name:'Метчик M4×0,7',  code:'TOTIME TAJ' },
    { id:'tap-m6',  kind:'tap', d:6,  pitch:1.0,  name:'Метчик M6×1,0',  code:'TOTIME TAJ' },
    { id:'tap-m8',  kind:'tap', d:8,  pitch:1.25, name:'Метчик M8×1,25', code:'TOTIME TAJ' },
    { id:'tap-m10', kind:'tap', d:10, pitch:1.5,  name:'Метчик M10×1,5', code:'TOTIME TAJ' },
    { id:'tap-m12', kind:'tap', d:12, pitch:1.75, name:'Метчик M12×1,75', code:'TOTIME TAJ' },
    { id:'tap-m14', kind:'tap', d:14, pitch:2.0,  name:'Метчик M14×2,0', code:'TOTIME TAJ' }
  ];

  const GEOM = {
    drill:    { stickout: 50, holderD: 40, holderLen: 55 },
    tap:      { stickout: 55, holderD: 45, holderLen: 65 },
    endmill:  { stickout: 60, holderD: 42, holderLen: 50 },
    facemill: { rc: 0.8, stickout: 40, holderD: 50, holderLen: 60 }
  };
  function defaultsForKind(kind){
    const g = GEOM[kind] || GEOM.endmill;
    const out = { stickout: g.stickout, holderD: g.holderD, holderLen: g.holderLen, flutes: kind === 'facemill' ? 4 : kind === 'endmill' ? 4 : kind === 'drill' ? 2 : 1 };
    if(g.rc != null) out.rc = g.rc;
    if(kind === 'tap') out.pitch = 1.0;
    return out;
  }
  CATALOG.forEach(t => {
    const g = GEOM[t.kind] || {};
    if(t.rc == null && g.rc != null) t.rc = g.rc;
    if(t.stickout == null) t.stickout = g.stickout;
    if(t.holderD == null) t.holderD = g.holderD;
    if(t.holderLen == null) t.holderLen = g.holderLen;
  });

  const byId = Object.create(null);
  CATALOG.forEach(t => { byId[t.id] = t; });

  /* Каталог + свои инструменты (если переданы), подходящие для типа операции. */
  function listFor(type, userTools){
    const kinds = kindsFor(type);
    const cat = CATALOG.filter(t => kinds.includes(t.kind));
    const own = Array.isArray(userTools) ? userTools.filter(t => t && kinds.includes(t.kind)) : [];
    return own.length ? cat.concat(own) : cat;
  }

  const fmt = n => {
    if(!isFinite(n)) return '0';
    const r = Math.round(n * 100) / 100;
    return String(Object.is(r, -0) ? 0 : r);
  };
  function describeTool(t){
    if(!t) return '';
    const meta = KIND_META[t.kind] || KIND_META.endmill;
    const parts = [`Ø${fmt(t.d)}`];
    if(meta.rc && t.rc != null) parts.push(`R${fmt(t.rc)}`);
    if(meta.pitch && t.pitch != null) parts.push(`шаг ${fmt(t.pitch)}`);
    else if(t.flutes) parts.push(`z${t.flutes}`);
    if(t.stickout != null) parts.push(`вылет ${fmt(t.stickout)}`);
    if(t.holderD != null) parts.push(`держ. Ø${fmt(t.holderD)}${t.holderLen ? '×' + fmt(t.holderLen) : ''}`);
    return parts.join(' · ');
  }

  window.ZagTools = { CATALOG, byId, listFor, KIND_META, kindsFor, defaultsForKind, describeTool };
})();
