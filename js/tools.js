/* Каталог инструмента VMC1160 (по документации станка) + библиотека своих инструментов. */
(() => {
  'use strict';

  const KIND_META = {
    drill:      { label: 'Сверло',           short: 'сверло',      rc: false, pitch: false, tip: true  },
    tap:        { label: 'Метчик',           short: 'метчик',      rc: false, pitch: true  },
    endmill:    { label: 'Концевая фреза',   short: 'фреза',       rc: true,  pitch: false },
    facemill:   { label: 'Торцевая фреза',   short: 'торцевая',    rc: true,  pitch: false },
    chamfer:    { label: 'Фасочная фреза',   short: 'фасочная',    rc: false, pitch: false, angle: true },
    threadmill: { label: 'Резьбофреза',      short: 'резьбофреза', rc: false, pitch: true  }
  };
  const KIND_ACCENT = { endmill:'#60a5fa', facemill:'#22d3ee', drill:'#fbbf24', tap:'#f472b6', chamfer:'#4ade80', threadmill:'#c084fc' };
  function kindAccent(kind){ return KIND_ACCENT[kind] || '#a78bfa'; }
  /* Материал инструмента: от него зависят скорость резания и подача.
     Базовые значения материалов в cam.js — для твёрдого сплава (фрезы) и HSS (свёрла/метчики). */
  const TOOL_MATERIALS = {
    carbide: { id:'carbide', label:'Твёрдый сплав',        millVc:1,    millFz:1,    drillVc:2.0, drillFeed:1.1, tapVc:1.4 },
    hss:     { id:'hss',     label:'Быстрорежущая сталь', millVc:0.45, millFz:0.85, drillVc:1,   drillFeed:1,   tapVc:1 }
  };
  const TOOL_MAT_DEFAULT = {
    'mill-end-solid':'carbide', 'mill-end-index':'carbide', 'mill-face-index':'carbide',
    'mill-chamfer-90':'carbide', 'drill-solid':'hss', 'drill-index':'carbide',
    'drill-center':'hss', 'tap-machine':'hss', 'tap-spiral':'hss', 'threadmill-solid':'carbide'
  };
  function defaultToolMat(subtype, kind){
    if(subtype && TOOL_MAT_DEFAULT[subtype]) return TOOL_MAT_DEFAULT[subtype];
    return (kind === 'drill' || kind === 'tap') ? 'hss' : 'carbide';
  }
  /* Реальные параметры формы по типу: подписи полей и значения по умолчанию. */
  const FIELD_LABELS = {
    d: 'Ø, мм', cutLen: 'Длина режущей части, мм', flutes: 'Зубьев / пластин', rc: 'R угла, мм',
    pitch: 'Шаг резьбы, мм', angle: 'Угол фаски, °', tipAngle: 'Угол при вершине, °',
    tipR: 'Радиус при вершине, мм', stickout: 'Вылет, мм', holderD: 'Ø державки, мм',
    holderLen: 'Длина державки, мм', code: 'Код / артикул'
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
    edge_finish: ['endmill', 'chamfer'],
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
    { id:'drill-13',   kind:'drill',   subtype:'drill-index', d:13,   flutes:2, tipAngle:140, tipR:0.4, name:'Сверло Ø13',   code:'ZD04-13.0-XP25-SP05-02' },
    { id:'drill-20',   kind:'drill',   subtype:'drill-index', d:20,   flutes:2, tipAngle:140, tipR:0.4, name:'Сверло Ø20',   code:'ZD05-20.0-XP25-SP06-02' },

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
    { id:'eap300r-16', kind:'endmill', subtype:'mill-end-index', d:16, flutes:2, rc:0.8, name:'Концевая корпусная Ø16 EAP300R', code:'EAP300R-C16-16-120L-2T' },
    { id:'eap300r-20', kind:'endmill', subtype:'mill-end-index', d:20, flutes:2, rc:0.8, name:'Концевая корпусная Ø20 EAP300R', code:'EAP300R-C20-20-150L-2T' },
    { id:'mill-25', kind:'endmill', d:25, flutes:4, name:'Концевая фреза Ø25', src:'typical' },

    /* Торцевые корпусные — комплект станка (акт) */
    { id:'face-63-eap', kind:'facemill', subtype:'mill-face-index', d:63, flutes:4, rc:0.8, name:'Торцевая фреза Ø63 EAP400R', code:'EAP400R-63-22-4T' },
    { id:'face-63-tse', kind:'facemill', subtype:'mill-face-index', d:63, flutes:5, rc:0.8, name:'Торцевая фреза Ø63 TSE45',   code:'TSE45-63R05SE12M22' },
    /* Торцевые типовые */
    { id:'face-50-eap', kind:'facemill', subtype:'mill-face-index', d:50, flutes:4, rc:0.8, name:'Торцевая фреза Ø50 EAP400R', src:'typical' },
    { id:'face-80-eap', kind:'facemill', subtype:'mill-face-index', d:80, flutes:5, rc:0.8, name:'Торцевая фреза Ø80 EAP400R', src:'typical' },

    /* Фасочные фрезы 90° — типовые */
    { id:'chamfer-6-90',  kind:'chamfer', subtype:'mill-chamfer-90', d:6,  flutes:2, name:'Фасочная фреза Ø6 90°',  src:'typical' },
    { id:'chamfer-8-90',  kind:'chamfer', subtype:'mill-chamfer-90', d:8,  flutes:2, name:'Фасочная фреза Ø8 90°',  src:'typical' },
    { id:'chamfer-10-90', kind:'chamfer', subtype:'mill-chamfer-90', d:10, flutes:2, name:'Фасочная фреза Ø10 90°', src:'typical' },
    { id:'chamfer-12-90', kind:'chamfer', subtype:'mill-chamfer-90', d:12, flutes:2, name:'Фасочная фреза Ø12 90°', src:'typical' },
    { id:'chamfer-16-90', kind:'chamfer', subtype:'mill-chamfer-90', d:16, flutes:2, name:'Фасочная фреза Ø16 90°', src:'typical' },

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
    drill:      { tipAngle: 118, tipR: 0, cutLen: 50, stickout: 50, holderD: 40, holderLen: 55 },
    tap:        { cutLen: 25, stickout: 55, holderD: 45, holderLen: 65 },
    endmill:    { cutLen: 25, stickout: 60, holderD: 42, holderLen: 50 },
    facemill:   { rc: 0.8, cutLen: 12, stickout: 40, holderD: 50, holderLen: 60 },
    chamfer:    { angle: 90, cutLen: 12, stickout: 55, holderD: 42, holderLen: 50 },
    threadmill: { cutLen: 15, stickout: 55, holderD: 42, holderLen: 50 }
  };
  /* Значения по умолчанию по виду; subtype (если задан) уточняет форму по подтипу справочника. */
  function defaultsForKind(kind, subtype){
    const g = GEOM[kind] || GEOM.endmill;
    const flutes = kind === 'facemill' ? 4 : kind === 'endmill' ? 4 : kind === 'drill' ? 2 : kind === 'chamfer' ? 2 : 1;
    const out = { cutLen: g.cutLen, toolMat: defaultToolMat(subtype, kind), stickout: g.stickout, holderD: g.holderD, holderLen: g.holderLen, flutes };
    if(g.rc != null) out.rc = g.rc;
    if(g.angle != null) out.angle = g.angle;
    if(g.tipAngle != null) out.tipAngle = g.tipAngle;
    if(g.tipR != null) out.tipR = g.tipR;
    if(kind === 'tap') out.pitch = 1.0;
    if(subtype){
      const tt = toolTypeById && toolTypeById[subtype];
      if(tt && tt.kind === kind && tt.defaults){
        ['cutLen', 'toolMat', 'rc', 'angle', 'tipAngle', 'tipR', 'pitch', 'flutes'].forEach(k => {
          if(tt.defaults[k] != null) out[k] = tt.defaults[k];
        });
      }
    }
    return out;
  }
  CATALOG.forEach(t => {
    const g = GEOM[t.kind] || {};
    if(t.rc == null && g.rc != null) t.rc = g.rc;
    if(t.angle == null && g.angle != null) t.angle = g.angle;
    if(t.tipAngle == null && g.tipAngle != null) t.tipAngle = g.tipAngle;
    if(t.tipR == null && g.tipR != null) t.tipR = g.tipR;
    if(t.cutLen == null) t.cutLen = g.cutLen;
    if(t.toolMat == null) t.toolMat = defaultToolMat(t.subtype || '', t.kind);
    if(t.stickout == null) t.stickout = g.stickout;
    if(t.holderD == null) t.holderD = g.holderD;
    if(t.holderLen == null) t.holderLen = g.holderLen;
  });

  /* ---------- справочник типов инструмента (по складу/актам приёмки) ----------
     Не отдельные позиции склада, а общие типы и подтипы: конкретный диаметр,
     зубья, вылет и державку оператор задаёт при создании инструмента. */
  const TOOL_GROUPS = [
    { id:'tap',        label:'Метчик' },
    { id:'drill',      label:'Сверло' },
    { id:'mill',       label:'Фреза' },
    { id:'threadmill', label:'Резьбофреза' }
  ];

  const TOOL_TYPES = [
    {
      id:'tap-machine', group:'tap', label:'Машинный', kind:'tap',
      source:'Склад (приёмка, TOTIME TAJ)', material:'HSS-E',
      note:'Резьба метчиком в патроне с осевой компенсацией; шаг резьбы задаётся вручную (M4–M14).',
      fields:['d','cutLen','pitch','stickout','holderD','holderLen'],
      defaults:{ cutLen:25, d:6, pitch:1.0, stickout:55, holderD:45, holderLen:65 },
      ops:['thread']
    },
    {
      id:'tap-spiral', group:'tap', label:'Машинный, спиральная канавка', kind:'tap',
      source:'Склад (позиция вне актов)', material:'HSS-E / TiN',
      note:'Для глухих отверстий: стружка отводится вверх по канавкам; проверьте наличие на складе.',
      fields:['d','cutLen','pitch','stickout','holderD','holderLen'],
      defaults:{ cutLen:25, d:8, pitch:1.25, stickout:55, holderD:45, holderLen:65 },
      ops:['thread']
    },
    {
      id:'drill-solid', group:'drill', label:'Монолитное', kind:'drill',
      source:'Склад (приёмка)', material:'Твёрдый сплав / HSS-Co',
      note:'Стандартные отверстия и отверстия под резьбу; в т.ч. Ø3,3/5/6,8/8,5/10,3 под M4–M12. Угол при вершине — 118° (HSS) или 140° (твёрдый сплав); радиус при вершине у монолитного обычно 0.',
      fields:['d','cutLen','flutes','tipAngle','tipR','stickout','holderD','holderLen'],
      defaults:{ cutLen:50, d:8.5, flutes:2, tipAngle:118, tipR:0, stickout:50, holderD:40, holderLen:55 },
      fieldLabels:{ tipAngle:'Угол при вершине, °', tipR:'Радиус при вершине, мм' },
      ops:['hole']
    },
    {
      id:'drill-index', group:'drill', label:'Корпусное со сменными пластинами', kind:'drill',
      source:'Склад (лист «Сверла»)', material:'Корпус со сменными пластинами SPMX',
      note:'Крупные отверстия (Ø13–30), корпусные свёрла ZD/DSCNC; «зубья» — число режущих кромок, радиус при вершине — скругление пластины.',
      fields:['d','cutLen','flutes','tipAngle','tipR','stickout','holderD','holderLen'],
      defaults:{ cutLen:60, d:20, flutes:2, tipAngle:140, tipR:0.4, stickout:50, holderD:40, holderLen:55 },
      fieldLabels:{ tipAngle:'Угол при вершине (пластины), °', tipR:'Радиус пластины при вершине, мм' },
      ops:['hole']
    },
    {
      id:'drill-center', group:'drill', label:'Центровочное', kind:'drill',
      source:'Склад (лист «Сверла»)', material:'HSS / HSSCo8',
      note:'Только засверливание/центрование под последующую обработку; не для сквозных и глубоких отверстий. На кончике — небольшой радиус (по умолчанию 0.2 мм), угол при вершине — 60° (тип A); у некоторых исполнений 90°/120°.',
      fields:['d','cutLen','flutes','tipAngle','tipR','stickout','holderD','holderLen'],
      defaults:{ cutLen:10, d:5, flutes:2, tipAngle:60, tipR:0.2, stickout:50, holderD:40, holderLen:55 },
      fieldLabels:{ tipAngle:'Угол при вершине, °', tipR:'Радиус на кончике, мм' },
      ops:['hole'], flags:{ center:true }
    },
    {
      id:'mill-end-solid', group:'mill', label:'Концевая монолитная', kind:'endmill',
      source:'Склад (приёмка)', material:'Твёрдый сплав (монолитная)',
      note:'Карманы, пазы, уступы, фаски и внутренние ступени. Малые диаметры от Ø3. Зубья — z фрезы; R угла — скругление режущих кромок (R = D/2 — сферическая).',
      fields:['d','cutLen','flutes','rc','stickout','holderD','holderLen'],
      defaults:{ cutLen:25, d:10, flutes:4, rc:0.5, stickout:60, holderD:42, holderLen:50 },
      fieldLabels:{ rc:'R угла (скругление кромки), мм' },
      ops:['pocket','slot','face','chamfer_outer','chamfer_hole','step']
    },
    {
      id:'mill-end-index', group:'mill', label:'Концевая корпусная', kind:'endmill',
      source:'Склад (приёмка, EAP300R)', material:'Корпус со сменными пластинами APMT',
      note:'Концевая фреза со сменными пластинами; «зубья» — число пластин (обычно 2), R угла — радиус при вершине пластины.',
      fields:['d','cutLen','flutes','rc','stickout','holderD','holderLen'],
      defaults:{ cutLen:20, d:16, flutes:2, rc:0.8, stickout:63, holderD:42, holderLen:50 },
      fieldLabels:{ rc:'R пластины при вершине, мм' },
      ops:['pocket','slot','face','chamfer_outer','chamfer_hole','step']
    },
    {
      id:'mill-chamfer-90', group:'mill', label:'Фасочная 90°', kind:'chamfer',
      source:'Типовая (в актах не закреплена)', material:'Твёрдый сплав',
      note:'Фаски по верхней кромке отверстий и наружному контуру. Угол — включённый угол конуса (90° — типовая; бывают 60°/82°/100°/120°); Ø — наибольший диаметр фрезы. В комплекте по акту фасочных фрез нет — проверьте наличие.',
      fields:['d','cutLen','flutes','angle','stickout','holderD','holderLen'],
      defaults:{ cutLen:12, d:10, flutes:2, angle:90, stickout:55, holderD:42, holderLen:50 },
      fieldLabels:{ angle:'Угол фаски (включённый), °' },
      ops:['chamfer_outer','chamfer_hole']
    },
    {
      id:'mill-face-index', group:'mill', label:'Торцевая корпусная', kind:'facemill',
      source:'Склад (приёмка, EAP400R/TSE45)', material:'Корпус со сменными пластинами APMT/SEKT',
      note:'Торцевание верхней грани; «зубья» — число пластин, R угла — радиус при вершине пластины.',
      fields:['d','cutLen','flutes','rc','stickout','holderD','holderLen'],
      defaults:{ cutLen:12, d:63, flutes:4, rc:0.8, stickout:40, holderD:50, holderLen:60 },
      fieldLabels:{ rc:'R пластины при вершине, мм' },
      ops:['face']
    },
    {
      id:'threadmill-solid', group:'threadmill', label:'Твердосплавная', kind:'threadmill',
      source:'Склад (лист «Резьбофрезы», D3MT)', material:'Твёрдый сплав',
      note:'Резьбофрезерование пока не поддерживается: инструмент сохраняется в библиотеке, но в операциях не выбирается. Ø — диаметр резания по маркировке, шаг — шаг резьбы.',
      fields:['d','cutLen','pitch','stickout','holderD','holderLen'],
      defaults:{ cutLen:15, d:6.7, pitch:1.0, stickout:55, holderD:42, holderLen:50 },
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
  function fieldLabel(tpl, key){
    if(tpl && tpl.fieldLabels && tpl.fieldLabels[key]) return tpl.fieldLabels[key];
    if(key === 'rc' && tpl && tpl.kind === 'facemill') return 'R пластины, мм';
    return FIELD_LABELS[key] || key;
  }

  function describeTool(t){
    if(!t) return '';
    const meta = KIND_META[t.kind] || KIND_META.endmill;
    const parts = [`Ø${fmt(t.d)}`];
    if(meta.rc && t.rc != null) parts.push(`R${fmt(t.rc)}`);
    if(meta.angle && t.angle != null) parts.push(`∠${fmt(t.angle)}°`);
    if(meta.tip){
      if(t.tipAngle != null) parts.push(`∠${fmt(t.tipAngle)}°`);
      if(t.tipR != null && t.tipR > 0) parts.push(`R при вершине ${fmt(t.tipR)}`);
    }
    if(meta.pitch && t.pitch != null) parts.push(`шаг ${fmt(t.pitch)}`);
    else if(t.flutes) parts.push(`z${t.flutes}`);
    if(t.stickout != null) parts.push(`вылет ${fmt(t.stickout)}`);
    if(t.holderD != null) parts.push(`держ. Ø${fmt(t.holderD)}${t.holderLen ? '×' + fmt(t.holderLen) : ''}`);
    return parts.join(' · ');
  }

  /* ---------- вид инструмента: SVG-силуэт по типу и реальным параметрам ----------
     opts: { size, labels (показать размеры), accent }. Возвращает строку <svg>. */
  const svgNum = v => {
    const r = Math.round(Number(v) * 100) / 100;
    return String(Object.is(r, -0) ? 0 : r);
  };
  function toolSvg(t, opts){
    if(!t) return '';
    opts = opts || {};
    const size = Math.max(16, Math.round(Number(opts.size) || 96));
    const labels = !!opts.labels;
    const kind = t.kind || 'endmill';
    const accent = opts.accent || kindAccent(kind);
    const subtype = t.subtype || defaultSubtypeForKind(kind) || '';
    const d = Math.max(0.1, Number(t.d) || 10);
    const flutes = Math.max(1, Math.round(Number(t.flutes) || (kind === 'drill' ? 2 : kind === 'facemill' ? 4 : 2)));
    const cx = 108, topY = 30, tipY = 184;
    const holderHalf = Math.max(18, Math.min(36, 18 + Math.sqrt(d) * 3.2));
    const dims = [];
    const extras = [];
    let body = '';
    let dimR = 0;
    const stroke = `fill="${accent}" fill-opacity=".15" stroke="${accent}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
    const line = (x1, y1, x2, y2, op = '.55', w = 1.2) =>
      `<line x1="${svgNum(x1)}" y1="${svgNum(y1)}" x2="${svgNum(x2)}" y2="${svgNum(y2)}" stroke="${accent}" stroke-opacity="${op}" stroke-width="${w}" stroke-linecap="round"/>`;
    const label = (x, y, s, fill = '#cbd5e1', anchor = 'start', weight = 700) =>
      `<text x="${svgNum(x)}" y="${svgNum(y)}" text-anchor="${anchor}" font-family="system-ui,Segoe UI,sans-serif" font-size="11" font-weight="${weight}" fill="${fill}">${String(s).replace(/[<>&"]/g, '')}</text>`;

    if(kind === 'endmill' || kind === 'facemill'){
      const isFace = kind === 'facemill';
      const rc = Math.max(0, Math.min(d / 2, Number(t.rc) || 0));
      const isIndex = isFace || subtype === 'mill-end-index';
      if(isFace){
        const R = Math.max(34, Math.min(46, 30 + Math.sqrt(d) * 2));
        const Rs = Math.max(8, R * 0.23);
        const yShank = topY + 46;
        const yDisc = tipY - 34;
        dimR = R;
        body = `<rect x="${svgNum(cx - Rs)}" y="${topY}" width="${svgNum(Rs * 2)}" height="${svgNum(yShank - topY)}" rx="2" ${stroke}/>` +
          `<rect x="${svgNum(cx - R)}" y="${svgNum(yShank)}" width="${svgNum(R * 2)}" height="${svgNum(yDisc - yShank)}" rx="3" ${stroke}/>`;
        const n = Math.max(2, Math.min(6, flutes));
        const rv = Math.max(1, Math.min(7, rc / (d / 2) * R * 0.7));
        const wIns = 14;
        for(let i = 0; i < n; i++){
          const x = n === 1 ? cx - wIns / 2 : cx - R + 8 + (2 * R - 16 - wIns) * i / (n - 1);
          extras.push(`<rect x="${svgNum(x)}" y="${svgNum(tipY - 22)}" width="${wIns}" height="22" rx="${svgNum(rv)}" fill="${accent}" fill-opacity=".35" stroke="${accent}" stroke-width="1.4"/>`);
          extras.push(`<circle cx="${svgNum(x + wIns / 2)}" cy="${svgNum(tipY - 10)}" r="1.9" fill="${accent}"/>`);
        }
        if(labels){
          dims.push(label(cx + R + 8, tipY - 3, `R${fmt(rc)}`, accent));
        }
      } else {
        const R = holderHalf;
        dimR = R;
        const ball = rc >= d / 2 - 1e-6;
        const rv = ball ? R : Math.min(R, rc / (d / 2) * R);
        const x0 = cx - R, x1 = cx + R;
        if(ball){
          const yb = tipY - R;
          body = `<path d="M${svgNum(x0)} ${topY} L${svgNum(x1)} ${topY} L${svgNum(x1)} ${svgNum(yb)} A${svgNum(R)} ${svgNum(R)} 0 0 1 ${svgNum(x0)} ${svgNum(yb)} Z" ${stroke}/>`;
        } else if(rv > 0.5){
          const yb = tipY - rv;
          body = `<path d="M${svgNum(x0)} ${topY} L${svgNum(x1)} ${topY} L${svgNum(x1)} ${svgNum(yb)} Q${svgNum(x1)} ${tipY} ${svgNum(x1 - rv)} ${tipY} L${svgNum(x0 + rv)} ${tipY} Q${svgNum(x0)} ${tipY} ${svgNum(x0)} ${svgNum(yb)} Z" ${stroke}/>`;
        } else {
          body = `<rect x="${svgNum(x0)}" y="${topY}" width="${svgNum(R * 2)}" height="${svgNum(tipY - topY)}" rx="1.5" ${stroke}/>`;
        }
        const ySh = topY + 28;
        extras.push(line(x0, ySh, x1, ySh, '.4', 1));
        if(isIndex){
          const iw = Math.min(14, R * 0.56), ih = 15;
          extras.push(`<rect x="${svgNum(x0 + 1.5)}" y="${svgNum(tipY - ih - 2)}" width="${svgNum(iw)}" height="${ih}" rx="${svgNum(Math.max(1, Math.min(6, rc / (d / 2) * R * 0.7)))}" fill="${accent}" fill-opacity=".4" stroke="${accent}" stroke-width="1.2"/>`);
          extras.push(`<rect x="${svgNum(x1 - 1.5 - iw)}" y="${svgNum(tipY - ih - 2)}" width="${svgNum(iw)}" height="${ih}" rx="${svgNum(Math.max(1, Math.min(6, rc / (d / 2) * R * 0.7)))}" fill="${accent}" fill-opacity=".4" stroke="${accent}" stroke-width="1.2"/>`);
          extras.push(`<circle cx="${svgNum(x0 + 1.5 + iw / 2)}" cy="${svgNum(tipY - ih / 2 - 2)}" r="2" fill="${accent}"/>`);
          extras.push(`<circle cx="${svgNum(x1 - 1.5 - iw / 2)}" cy="${svgNum(tipY - ih / 2 - 2)}" r="2" fill="${accent}"/>`);
        } else {
          const fl = Math.max(2, Math.min(4, flutes - 1));
          for(let i = 0; i < fl; i++){
            const fx = x0 + (R * 2) * (i + 1) / (fl + 1);
            extras.push(line(fx - 2, tipY - 6, fx + 7, tipY - 40, '.5', 1.3));
            extras.push(line(fx + 5, tipY - 6, fx + 14, tipY - 40, '.35', 1));
          }
        }
        if(labels) dims.push(label(cx + R + 8, tipY - 3, `R${fmt(rc)}`, accent));
      }
    } else if(kind === 'drill'){
      const R0d = 17 + Math.sqrt(d) * 3;
      let R = Math.max(18, Math.min(32, R0d));
      const ang = Math.max(20, Math.min(180, Number(t.tipAngle) || 118));
      const alpha = ang * Math.PI / 360;
      const tanA = Math.tan(alpha);
      const tipR = Math.max(0, Math.min(d / 2, Number(t.tipR) || 0));
      const rv = Math.min(R * 0.85, tipR / (d / 2) * R);
      const tx = rv * Math.cos(alpha);
      const maxCone = tipY - (topY + 36);
      const hNeed = rv > 0 ? (R - tx) / tanA + rv * (1 - Math.sin(alpha)) : R / tanA;
      if(hNeed > maxCone){ R = Math.max(8, (maxCone - rv * (1 - Math.sin(alpha))) * tanA + tx); }
      const rvc = Math.min(R * 0.85, tipR / (d / 2) * R);
      const tyc = tipY - rvc + rvc * Math.sin(alpha);
      const txc = rvc * Math.cos(alpha);
      const ySh = tyc - (R - txc) / tanA;
      dimR = R;
      let dPath = `M${svgNum(cx - R)} ${topY} L${svgNum(cx + R)} ${topY} L${svgNum(cx + R)} ${svgNum(ySh)} L${svgNum(cx + txc)} ${svgNum(tyc)} `;
      if(rvc > 0.08){
        dPath += `A${svgNum(rvc)} ${svgNum(rvc)} 0 0 1 ${svgNum(cx - txc)} ${svgNum(tyc)} `;
      } else {
        dPath += `L${cx} ${tipY} `;
      }
      dPath += `L${svgNum(cx - R)} ${svgNum(ySh)} Z`;
      body = `<path d="${dPath}" ${stroke}/>`;
      const yShank = topY + 26;
      extras.push(line(cx - R, yShank, cx + R, yShank, '.4', 1));
      if(subtype === 'drill-index'){
        const iw = Math.min(12, R * 0.6);
        extras.push(`<rect x="${svgNum(cx - R + 2)}" y="${svgNum(ySh - 18)}" width="${svgNum(iw)}" height="12" rx="2.5" fill="${accent}" fill-opacity=".4" stroke="${accent}" stroke-width="1.1"/>`);
        extras.push(`<rect x="${svgNum(cx + R - 2 - iw)}" y="${svgNum(ySh - 18)}" width="${svgNum(iw)}" height="12" rx="2.5" fill="${accent}" fill-opacity=".4" stroke="${accent}" stroke-width="1.1"/>`);
      } else {
        const fl = subtype === 'drill-center' ? 1 : 2;
        for(let i = 0; i < fl; i++){
          const fx = cx + (i === 0 ? -R * 0.35 : R * 0.25);
          extras.push(line(fx, yShank + 8, fx + 4, Math.max(yShank + 30, ySh - 8), '.45', 1.2));
        }
        if(subtype === 'drill-center'){
          extras.push(line(cx - R, yShank + 14, cx + R, yShank + 14, '.35', 1));
        }
      }
      if(labels){
        dims.push(label(cx + R + 9, ySh + 16, `∠${fmt(ang)}°`, accent));
        if(tipR > 0.001) dims.push(label(cx + R + 9, tipY - 1, `R${fmt(tipR)}`, accent));
      }
    } else if(kind === 'chamfer'){
      const R = Math.max(18, Math.min(32, 15 + Math.sqrt(d) * 3));
      const ang = Math.max(20, Math.min(160, Number(t.angle) || 90));
      const alpha = ang * Math.PI / 360;
      const tanA = Math.tan(alpha);
      let hCone = R / tanA;
      let Rv = R;
      const maxH = tipY - (topY + 36);
      if(hCone > maxH){ hCone = maxH; Rv = Math.min(R, hCone * tanA); }
      const ySh = tipY - hCone;
      dimR = Rv;
      body = `<path d="M${svgNum(cx - Rv)} ${topY} L${svgNum(cx + Rv)} ${topY} L${svgNum(cx + Rv)} ${svgNum(ySh)} L${cx} ${tipY} L${svgNum(cx - Rv)} ${svgNum(ySh)} Z" ${stroke}/>`;
      const yShank = topY + 24;
      extras.push(line(cx - Rv, yShank, cx + Rv, yShank, '.4', 1));
      for(let i = 0; i < 2; i++){
        const fx = cx + (i === 0 ? -Rv * 0.4 : Rv * 0.2);
        extras.push(line(fx, yShank + 8, fx + 5, Math.max(yShank + 20, ySh - 8), '.45', 1.2));
      }
      if(labels) dims.push(label(cx + Rv + 9, ySh + Math.min(34, hCone * 0.55 + 8), `∠${fmt(ang)}°`, accent));
    } else {
      /* метчик / резьбофреза */
      const isTM = kind === 'threadmill';
      const R = (isTM ? 0.66 : 1) * holderHalf;
      dimR = R;
      const Rb = R * 0.62;
      const yCone = tipY - 16;
      body = `<path d="M${svgNum(cx - R)} ${topY} L${svgNum(cx + R)} ${topY} L${svgNum(cx + R)} ${yCone} L${svgNum(cx + Rb)} ${tipY} L${svgNum(cx - Rb)} ${tipY} L${svgNum(cx - R)} ${yCone} Z" ${stroke}/>`;
      const yA = isTM ? yCone - 34 : tipY - 44;
      const yB = isTM ? tipY - 22 : yCone - 20;
      const step = isTM ? 7 : 8;
      for(let y = yB; y >= Math.max(topY + 22, yA); y -= step){
        extras.push(line(cx - R, y, cx + R, y - 2.4, '.55', 1.2));
      }
      extras.push(line(cx - R, topY + 22, cx + R, topY + 22, '.35', 1));
      const pitch = Number(t.pitch);
      if(labels && isFinite(pitch) && pitch > 0) dims.push(label(cx + R + 9, topY + 60, `шаг ${fmt(pitch)}`, accent));
    }

    const parts = [];
    parts.push(`<line x1="${cx}" y1="10" x2="${cx}" y2="200" stroke="rgba(148,163,184,.32)" stroke-width="1" stroke-dasharray="4 4"/>`);
    if(labels && dimR > 0){
      const dimY = 20;
      parts.push(`<line x1="${svgNum(cx - dimR)}" y1="${dimY}" x2="${svgNum(cx + dimR)}" y2="${dimY}" stroke="#94a3b8" stroke-width="1"/>`);
      parts.push(`<line x1="${svgNum(cx - dimR)}" y1="${dimY - 4}" x2="${svgNum(cx - dimR)}" y2="${dimY + 4}" stroke="#94a3b8" stroke-width="1"/>`);
      parts.push(`<line x1="${svgNum(cx + dimR)}" y1="${dimY - 4}" x2="${svgNum(cx + dimR)}" y2="${dimY + 4}" stroke="#94a3b8" stroke-width="1"/>`);
      parts.push(label(cx, dimY - 6, `Ø${fmt(d)}`, accent, 'middle'));
    }
    parts.push(body);
    parts.push(...extras);
    if(labels) parts.push(...dims);
    const plain = `${KIND_META[kind] ? KIND_META[kind].label : kind} Ø${fmt(d)}`;
    /* иконка — плотный кроп вокруг силуэта; подробный вид — с полями под размерные подписи */
    const vb = labels ? '0 0 250 210' : '50 16 116 186';
    const w = size, h = Math.round(size * (labels ? 210 / 250 : 186 / 116));
    return `<svg class="tool-svg${labels ? ' tool-svg-detail' : ''}" viewBox="${vb}" width="${w}" height="${h}" role="img" aria-label="${plain.replace(/"/g, '')}">${parts.join('')}</svg>`;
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
    TOOL_MATERIALS, defaultToolMat,
    fieldLabel, toolSvg, kindAccent, sourceLabel, sourceShort,
    TOOL_GROUPS, TOOL_TYPES, getToolType, defaultSubtypeForKind, groupLabel, toolTypeLabel, toolAscii
  };
})();
