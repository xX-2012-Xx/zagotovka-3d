/* Каталог инструмента VMC1160 (по документации станка) + библиотека своих инструментов. */
(() => {
  'use strict';

  const KIND_META = {
    drill:      { label: 'Сверло',           short: 'сверло',      rc: false, pitch: false },
    tap:        { label: 'Метчик',           short: 'метчик',      rc: false, pitch: true  },
    endmill:    { label: 'Концевая фреза',   short: 'фреза',       rc: true,  pitch: false },
    facemill:   { label: 'Торцевая фреза',   short: 'торцевая',    rc: true,  pitch: false },
    chamfer:    { label: 'Фасочная фреза',   short: 'фасочная',    rc: false, pitch: false },
    threadmill: { label: 'Резьбофреза',      short: 'резьбофреза', rc: false, pitch: true  }
  };
  /* Типы, которые пользователь может создать в «Моих инструментах» (резьбофреза пока только в каталоге). */
  const USER_KINDS = ['endmill', 'facemill', 'drill', 'tap', 'chamfer'];

  const OP_KINDS = {
    hole: ['drill'],
    thread: ['tap'],
    pocket: ['endmill'],
    slot: ['endmill'],
    chamfer_outer: ['endmill', 'chamfer'],
    chamfer_hole: ['endmill', 'chamfer'],
    step: ['endmill'],
    face: ['facemill', 'endmill'],
    contour: ['endmill']
  };
  function kindsFor(opType){ return OP_KINDS[opType] || ['endmill']; }

  /* Геометрия каталога: вылет и державка — ориентировочные (для показа и прогона). */
  /* src: не указан / 'act' — из акта VMC1160; 'typical' — типовой размер (наличие проверить);
     'stock' — есть по складу, но за станком не закреплён. */
  const CATALOG = [
    /* Свёрла — комплект станка (акт) */
    { id:'drill-3.3',  kind:'drill',   d:3.3,  flutes:2, name:'Сверло Ø3,3',  code:'TTW05033D6' },
    { id:'drill-5',    kind:'drill',   d:5,    flutes:2, name:'Сверло Ø5',    code:'TTW05050D6' },
    { id:'drill-6.8',  kind:'drill',   d:6.8,  flutes:2, name:'Сверло Ø6,8',  code:'TTW05068D8' },
    { id:'drill-8.5',  kind:'drill',   d:8.5,  flutes:2, name:'Сверло Ø8,5',  code:'TTW05085D10' },
    { id:'drill-10.3', kind:'drill',   d:10.3, flutes:2, name:'Сверло Ø10,3', code:'TTW05103D12' },
    { id:'drill-12',   kind:'drill',   d:12,   flutes:2, name:'Сверло Ø12',   code:'TTW05120D12' },
    { id:'drill-13',   kind:'drill',   d:13,   flutes:2, name:'Сверло Ø13',   code:'ZD04-13.0-XP25-SP05-02' },
    { id:'drill-20',   kind:'drill',   d:20,   flutes:2, name:'Сверло Ø20',   code:'ZD05-20.0-XP25-SP06-02' },

    /* Свёрла типовые (наличие на складе проверить) */
    { id:'drill-2.5',  kind:'drill', d:2.5,  flutes:2, name:'Сверло Ø2,5',  src:'typical' },
    { id:'drill-3',    kind:'drill', d:3,    flutes:2, name:'Сверло Ø3',    src:'typical' },
    { id:'drill-4.2',  kind:'drill', d:4.2,  flutes:2, name:'Сверло Ø4,2',  src:'typical' },
    { id:'drill-5.5',  kind:'drill', d:5.5,  flutes:2, name:'Сверло Ø5,5',  src:'typical' },
    { id:'drill-6.5',  kind:'drill', d:6.5,  flutes:2, name:'Сверло Ø6,5',  src:'typical' },
    { id:'drill-7',    kind:'drill', d:7,    flutes:2, name:'Сверло Ø7',    src:'typical' },
    { id:'drill-9',    kind:'drill', d:9,    flutes:2, name:'Сверло Ø9',    src:'typical' },
    { id:'drill-10',   kind:'drill', d:10,   flutes:2, name:'Сверло Ø10',   src:'typical' },
    { id:'drill-11',   kind:'drill', d:11,   flutes:2, name:'Сверло Ø11',   src:'typical' },
    { id:'drill-14.5', kind:'drill', d:14.5, flutes:2, name:'Сверло Ø14,5', src:'typical' },
    { id:'drill-16',   kind:'drill', d:16,   flutes:2, name:'Сверло Ø16',   src:'typical' },
    { id:'drill-18',   kind:'drill', d:18,   flutes:2, name:'Сверло Ø18',   src:'typical' },

    /* Концевые фрезы: типовые малые и большая */
    { id:'mill-3',  kind:'endmill', d:3,  flutes:4, name:'Концевая фреза Ø3',  src:'typical' },
    { id:'mill-4',  kind:'endmill', d:4,  flutes:4, name:'Концевая фреза Ø4',  src:'typical' },
    { id:'mill-5',  kind:'endmill', d:5,  flutes:4, name:'Концевая фреза Ø5',  src:'typical' },

    /* Концевые монолитные фрезы TOTIME48 — комплект станка (акт) */
    { id:'mill-6',  kind:'endmill', d:6,  flutes:4, name:'Концевая фреза Ø6',  code:'TOTIME48-060S' },
    { id:'mill-8',  kind:'endmill', d:8,  flutes:4, name:'Концевая фреза Ø8',  code:'TOTIME48-080S' },
    { id:'mill-10', kind:'endmill', d:10, flutes:4, name:'Концевая фреза Ø10', code:'TOTIME48-100S' },
    { id:'mill-12', kind:'endmill', d:12, flutes:4, name:'Концевая фреза Ø12', code:'TOTIME48-120S' },
    { id:'mill-14', kind:'endmill', d:14, flutes:4, name:'Концевая фреза Ø14', code:'TOTIME48-140S' },
    { id:'mill-16', kind:'endmill', d:16, flutes:4, name:'Концевая фреза Ø16', code:'TOTIME48-160S' },
    { id:'mill-18', kind:'endmill', d:18, flutes:4, name:'Концевая фреза Ø18', code:'TOTIME48-180S' },
    { id:'mill-20', kind:'endmill', d:20, flutes:4, name:'Концевая фреза Ø20', code:'TOTIME48-200S' },

    /* Концевые корпусные EAP300R — комплект станка (акт), 2 пластины APMT1135 */
    { id:'eap300r-16', kind:'endmill', d:16, flutes:2, name:'Концевая корпусная Ø16 EAP300R', code:'EAP300R-C16-16-120L-2T' },
    { id:'eap300r-20', kind:'endmill', d:20, flutes:2, name:'Концевая корпусная Ø20 EAP300R', code:'EAP300R-C20-20-150L-2T' },
    { id:'mill-25', kind:'endmill', d:25, flutes:4, name:'Концевая фреза Ø25', src:'typical' },

    /* Торцевые корпусные — комплект станка (акт) */
    { id:'face-63-eap', kind:'facemill', d:63, flutes:4, rc:0.8, name:'Торцевая фреза Ø63 EAP400R', code:'EAP400R-63-22-4T' },
    { id:'face-63-tse', kind:'facemill', d:63, flutes:5, rc:0.8, name:'Торцевая фреза Ø63 TSE45',   code:'TSE45-63R05SE12M22' },
    /* Торцевые типовые */
    { id:'face-50-eap', kind:'facemill', d:50, flutes:4, rc:0.8, name:'Торцевая фреза Ø50 EAP400R', src:'typical' },
    { id:'face-80-eap', kind:'facemill', d:80, flutes:5, rc:0.8, name:'Торцевая фреза Ø80 EAP400R', src:'typical' },

    /* Фасочные фрезы 90° — типовые */
    { id:'chamfer-6-90',  kind:'chamfer', d:6,  flutes:2, name:'Фасочная фреза Ø6 90°',  src:'typical' },
    { id:'chamfer-8-90',  kind:'chamfer', d:8,  flutes:2, name:'Фасочная фреза Ø8 90°',  src:'typical' },
    { id:'chamfer-10-90', kind:'chamfer', d:10, flutes:2, name:'Фасочная фреза Ø10 90°', src:'typical' },
    { id:'chamfer-12-90', kind:'chamfer', d:12, flutes:2, name:'Фасочная фреза Ø12 90°', src:'typical' },
    { id:'chamfer-16-90', kind:'chamfer', d:16, flutes:2, name:'Фасочная фреза Ø16 90°', src:'typical' },

    /* Метчики TOTIME TAJ — комплект станка (акт), патрон BT40-M3-M14 с осевой компенсацией */
    { id:'tap-m4',  kind:'tap', d:4,  pitch:0.7,  name:'Метчик M4×0,7',  code:'TOTIME TAJ' },
    { id:'tap-m6',  kind:'tap', d:6,  pitch:1.0,  name:'Метчик M6×1,0',  code:'TOTIME TAJ' },
    { id:'tap-m8',  kind:'tap', d:8,  pitch:1.25, name:'Метчик M8×1,25', code:'TOTIME TAJ' },
    { id:'tap-m10', kind:'tap', d:10, pitch:1.5,  name:'Метчик M10×1,5', code:'TOTIME TAJ' },
    { id:'tap-m12', kind:'tap', d:12, pitch:1.75, name:'Метчик M12×1,75', code:'TOTIME TAJ' },
    { id:'tap-m14', kind:'tap', d:14, pitch:2.0,  name:'Метчик M14×2,0', code:'TOTIME TAJ' },
    /* Метчики типовые (M16/M20 — вне патрона M3–M14: нужен другой патрон) */
    { id:'tap-m3',  kind:'tap', d:3,  pitch:0.5,  name:'Метчик M3×0,5',  src:'typical' },
    { id:'tap-m5',  kind:'tap', d:5,  pitch:0.8,  name:'Метчик M5×0,8',  src:'typical' },
    { id:'tap-m16', kind:'tap', d:16, pitch:2.0,  name:'Метчик M16×2,0', src:'typical' },
    { id:'tap-m20', kind:'tap', d:20, pitch:2.5,  name:'Метчик M20×2,5', src:'typical' },

    /* Резьбофрезы D3MT — есть по складу, за станком не закреплены.
       Операция резьбофрезерования пока не реализована: в выборе инструмента не участвуют,
       показаны в каталоге (d — диаметр резания по маркировке). */
    { id:'threadmill-m6',    kind:'threadmill', d:4.8,  pitch:1.0,  name:'Резьбофреза M6×1,0 D3MT',    code:'D3MT060480D13-1.00ISO BR205', src:'stock' },
    { id:'threadmill-m8-1',  kind:'threadmill', d:6.7,  pitch:1.0,  name:'Резьбофреза M8×1,0 D3MT',    code:'D3MT080670D17-1.00ISO BR205', src:'stock' },
    { id:'threadmill-m8-125',kind:'threadmill', d:6.5,  pitch:1.25, name:'Резьбофреза M8×1,25 D3MT',   code:'D3MT080650D17-1.25ISO BR205', src:'stock' },
    { id:'threadmill-m10',   kind:'threadmill', d:10,   pitch:1.5,  name:'Резьбофреза M10×1,5 D3MT',   code:'D3MT101000D25-1.50ISO BR205', src:'stock' },
    { id:'threadmill-m12',   kind:'threadmill', d:11.6, pitch:2.0,  name:'Резьбофреза M12×2,0 D3MT',   code:'D3MT121160D29-2.00ISO BR205', src:'stock' }
  ];

  const GEOM = {
    drill:      { stickout: 50, holderD: 40, holderLen: 55 },
    tap:        { stickout: 55, holderD: 45, holderLen: 65 },
    endmill:    { stickout: 60, holderD: 42, holderLen: 50 },
    facemill:   { rc: 0.8, stickout: 40, holderD: 50, holderLen: 60 },
    chamfer:    { stickout: 55, holderD: 42, holderLen: 50 },
    threadmill: { stickout: 55, holderD: 42, holderLen: 50 }
  };
  function defaultsForKind(kind){
    const g = GEOM[kind] || GEOM.endmill;
    const flutes = kind === 'facemill' ? 4 : kind === 'endmill' ? 4 : kind === 'drill' ? 2 : kind === 'chamfer' ? 2 : 1;
    const out = { stickout: g.stickout, holderD: g.holderD, holderLen: g.holderLen, flutes };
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

  /* ---------- справочник типов инструмента (по складу/актам приёмки) ----------
     Не отдельные позиции склада, а общие типы и подтипы: конкретный диаметр,
     зубья, вылет и державку оператор задаёт при создании инструмента. */
  const TOOL_GROUPS = [
    { id:'mill',       label:'Фреза' },
    { id:'drill',      label:'Сверло' },
    { id:'tap',        label:'Метчик' },
    { id:'threadmill', label:'Резьбофреза' }
  ];

  const TOOL_TYPES = [
    {
      id:'mill-end-solid', group:'mill', label:'Концевая монолитная', kind:'endmill',
      source:'Склад (приёмка)', material:'Твёрдый сплав (монолитная)',
      note:'Карманы, пазы, уступы, фаски и внутренние ступени. Малые диаметры от Ø3. Зубья — z фрезы.',
      fields:['d','flutes','rc','stickout','holderD','holderLen'],
      defaults:{ d:10, flutes:4, rc:0.5, stickout:60, holderD:42, holderLen:50 },
      ops:['pocket','slot','face','chamfer_outer','chamfer_hole','step']
    },
    {
      id:'mill-end-index', group:'mill', label:'Концевая корпусная', kind:'endmill',
      source:'Склад (приёмка, EAP300R)', material:'Корпус со сменными пластинами APMT',
      note:'Концевая фреза со сменными пластинами; «зубья» — число пластин (обычно 2).',
      fields:['d','flutes','rc','stickout','holderD','holderLen'],
      defaults:{ d:16, flutes:2, rc:0.8, stickout:63, holderD:42, holderLen:50 },
      ops:['pocket','slot','face','chamfer_outer','chamfer_hole','step']
    },
    {
      id:'mill-face-index', group:'mill', label:'Торцевая корпусная', kind:'facemill',
      source:'Склад (приёмка, EAP400R/TSE45)', material:'Корпус со сменными пластинами APMT/SEKT',
      note:'Торцевание верхней грани; «зубья» — число пластин.',
      fields:['d','flutes','rc','stickout','holderD','holderLen'],
      defaults:{ d:63, flutes:4, rc:0.8, stickout:40, holderD:50, holderLen:60 },
      ops:['face']
    },
    {
      id:'mill-chamfer-90', group:'mill', label:'Фасочная 90°', kind:'chamfer',
      source:'Типовая (в актах не закреплена)', material:'Твёрдый сплав',
      note:'Фаски 90° по верхней кромке отверстий и наружному контуру. В комплекте по акту фасочных фрез нет — проверьте наличие.',
      fields:['d','flutes','stickout','holderD','holderLen'],
      defaults:{ d:10, flutes:2, stickout:55, holderD:42, holderLen:50 },
      ops:['chamfer_outer','chamfer_hole']
    },
    {
      id:'drill-solid', group:'drill', label:'Монолитное', kind:'drill',
      source:'Склад (приёмка)', material:'Твёрдый сплав / HSS-Co',
      note:'Стандартные отверстия и отверстия под резьбу; в т.ч. Ø3,3/5/6,8/8,5/10,3 под M4–M12.',
      fields:['d','flutes','stickout','holderD','holderLen'],
      defaults:{ d:8.5, flutes:2, stickout:50, holderD:40, holderLen:55 },
      ops:['hole']
    },
    {
      id:'drill-index', group:'drill', label:'Корпусное со сменными пластинами', kind:'drill',
      source:'Склад (лист «Сверла»)', material:'Корпус со сменными пластинами SPMX',
      note:'Крупные отверстия (Ø13–30), корпусные свёрла ZD/DSCNC; «зубья» — число режущих кромок.',
      fields:['d','flutes','stickout','holderD','holderLen'],
      defaults:{ d:20, flutes:2, stickout:50, holderD:40, holderLen:55 },
      ops:['hole']
    },
    {
      id:'drill-center', group:'drill', label:'Центровочное', kind:'drill',
      source:'Склад (лист «Сверла»)', material:'HSS / HSSCo8',
      note:'Только засверливание/центрование под последующую обработку; не для сквозных и глубоких отверстий.',
      fields:['d','flutes','stickout','holderD','holderLen'],
      defaults:{ d:5, flutes:2, stickout:50, holderD:40, holderLen:55 },
      ops:['hole'], flags:{ center:true }
    },
    {
      id:'tap-machine', group:'tap', label:'Машинный', kind:'tap',
      source:'Склад (приёмка, TOTIME TAJ)', material:'HSS-E',
      note:'Резьба метчиком в патроне с осевой компенсацией; шаг резьбы задаётся вручную (M4–M14).',
      fields:['d','pitch','stickout','holderD','holderLen'],
      defaults:{ d:6, pitch:1.0, stickout:55, holderD:45, holderLen:65 },
      ops:['thread']
    },
    {
      id:'tap-spiral', group:'tap', label:'Машинный, спиральная канавка', kind:'tap',
      source:'Склад (позиция вне актов)', material:'HSS-E / TiN',
      note:'Для глухих отверстий: стружка отводится вверх по канавкам; проверьте наличие на складе.',
      fields:['d','pitch','stickout','holderD','holderLen'],
      defaults:{ d:8, pitch:1.25, stickout:55, holderD:45, holderLen:65 },
      ops:['thread']
    },
    {
      id:'threadmill-solid', group:'threadmill', label:'Твердосплавная', kind:'threadmill',
      source:'Склад (лист «Резьбофрезы», D3MT)', material:'Твёрдый сплав',
      note:'Резьбофрезерование пока не поддерживается: инструмент сохраняется в библиотеке, но в операциях не выбирается. Ø — диаметр резания по маркировке, шаг — шаг резьбы.',
      fields:['d','pitch','stickout','holderD','holderLen'],
      defaults:{ d:6.7, pitch:1.0, stickout:55, holderD:42, holderLen:50 },
      ops:[]
    }
  ];
  const toolTypeById = Object.create(null);
  TOOL_TYPES.forEach(t => { toolTypeById[t.id] = t; });
  const DEFAULT_SUBTYPE = {
    endmill: 'mill-end-solid', facemill: 'mill-face-index', drill: 'drill-solid',
    tap: 'tap-machine', chamfer: 'mill-chamfer-90', threadmill: 'threadmill-solid'
  };
  function getToolType(id){ return toolTypeById[id] || null; }
  function defaultSubtypeForKind(kind){ return DEFAULT_SUBTYPE[kind] || null; }
  function groupLabel(id){ const g = TOOL_GROUPS.find(x => x.id === id); return g ? g.label : ''; }
  function toolTypeLabel(t){
    const tt = t && t.subtype ? toolTypeById[t.subtype] : null;
    if(tt) return `${groupLabel(tt.group)} · ${tt.label}`;
    return (KIND_META[t && t.kind] || KIND_META.endmill).label;
  }
  function toolAscii(kind){
    return ({ endmill:'ENDMILL', facemill:'FACEMILL', drill:'DRILL', tap:'TAP',
      chamfer:'CHAMFER', threadmill:'THREADMILL' })[kind] || 'TOOL';
  }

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

  /* Пометка происхождения для выпадающих списков: пусто для комплекта по акту и своих. */
  function sourceLabel(t){
    if(!t) return '';
    if(t.src === 'typical') return 'типовой · проверить';
    if(t.src === 'stock') return 'склад · не закреплён';
    return '';
  }
  function sourceShort(t){
    if(t && t.src === 'typical') return 'типовой';
    if(t && t.src === 'stock') return 'склад';
    return 'по акту';
  }

  window.ZagTools = {
    CATALOG, byId, listFor, KIND_META, USER_KINDS, kindsFor, defaultsForKind, describeTool,
    sourceLabel, sourceShort,
    TOOL_GROUPS, TOOL_TYPES, getToolType, defaultSubtypeForKind, groupLabel, toolTypeLabel, toolAscii
  };
})();
