/* Модель данных, геометрия и проверки «Заготовка 3D» (v4). */
(() => {
  'use strict';
  const WCS_LIST = ['G54', 'G55', 'G56', 'G57', 'G58', 'G59'];
  const EPS = 1e-6;
  const MAX_COORD = 100000;
  const TOOL_TNO_MAX = 24; /* магазин ATC VMC1160 — 24 позиции */
  const MAG_SLOTS = 24;    /* ячеек магазина столько же */
  const ORIGIN_LABELS = {
    box: {
      bl: 'левый нижний угол',
      br: 'правый нижний угол',
      tl: 'левый верхний угол',
      tr: 'правый верхний угол',
      center: 'центр заготовки'
    },
    cyl: {
      center: 'центр (ось заготовки)',
      edge: 'левый край, Y по оси'
    },
    hex: {
      center: 'центр (ось заготовки)',
      flat: 'нижняя грань (Y=0), X по центру'
    },
    prism: {
      sketch: 'как нарисовано (0,0 эскиза)',
      bl: 'левый нижний угол',
      br: 'правый нижний угол',
      tl: 'левый верхний угол',
      tr: 'правый верхний угол',
      center: 'центр габарита'
    },
    revolve: {
      sketch: 'как нарисовано (ось на 0)',
      center: 'центр по оси вращения'
    }
  };
  const BOX_ORIGINS = Object.keys(ORIGIN_LABELS.box);
  const CYL_ORIGINS = Object.keys(ORIGIN_LABELS.cyl);
  const HEX_ORIGINS = Object.keys(ORIGIN_LABELS.hex);
  const PRISM_ORIGINS = Object.keys(ORIGIN_LABELS.prism);
  const REVOLVE_ORIGINS = Object.keys(ORIGIN_LABELS.revolve);
  const num = (v, d) => {
    const n = parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : d;
  };
  const fmt = n => {
    if(!isFinite(n)) return '0';
    const r = Math.round(n * 1000) / 1000;
    if(!isFinite(r)) return String(Math.round(n));
    return String(Object.is(r, -0) ? 0 : r);
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lim = (v, d, min, max) => clamp(num(v, d), min, max);
  /* ---------- состояния ---------- */
  function emptyState(){
    return {
      version: 4, stock: null, origin: null, wcs: null, ops: [], sketches: [],
      material: 'steel3', post: 'fanuc-0i-mf',
      programNo: 1, programName: 'ZAGOTOVKA 3D',
      fixture: { type: 'clamps', onParallels: true, parallelH: 10, parallels: [], clamps: [], vise: { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, tableX: 700, tableY: 400, offsetX: 50, offsetY: 50, rot: { x: 0, y: 0, z: 0 } }, chuck: { dia: 160, height: 65, jawH: 35, jawW: 22, posX: 350, posY: 200 } },
      machine: {},
      tools: [],
      toolTno: {},
      magazine: Array(MAG_SLOTS).fill(null)
    };
  }
  function newStock(shape){
    const base = {
      shape: 'box', x: 100, y: 60, z: 12, r: 6, c: 0, dia: 60, s: 50,
      axis: 'x', points: [], holes: [], elements: []
    };
    if(shape === 'cyl') return Object.assign(base, { shape: 'cyl', z: 40 });
    if(shape === 'hex') return Object.assign(base, { shape: 'hex', z: 40 });
    if(shape === 'prism') return Object.assign(base, { shape: 'prism', z: 12 });
    if(shape === 'revolve') return Object.assign(base, { shape: 'revolve', axis: 'x', z: 20 });
    return base;
  }
  function defaultState(){
    return {
      version: 4,
      stock: {
        shape: 'box', x: 100, y: 60, z: 12, r: 6, c: 0, dia: 60, s: 50,
        axis: 'x', points: [],
        holes: [{ x: 50, y: 30, d: 20, depth: 0, through: true, steps: [] }],
        elements: []
      },
      origin: { xy: 'bl', z: 'top' },
      wcs: 'G54',
      material: 'steel3',
      post: 'fanuc-0i-mf',
      sketches: [],
      programNo: 1, programName: 'ZAGOTOVKA 3D',
      fixture: { type: 'clamps', onParallels: true, parallelH: 10, parallels: [], clamps: [], vise: { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, tableX: 700, tableY: 400, offsetX: 50, offsetY: 50, rot: { x: 0, y: 0, z: 0 } }, chuck: { dia: 160, height: 65, jawH: 35, jawW: 22, posX: 350, posY: 200 } },
      machine: {},
      tools: [],
      toolTno: {},
      magazine: ['cat:drill-8.5', 'cat:mill-8', ...Array(MAG_SLOTS - 2).fill(null)],
      ops: [
        { type: 'hole', x: 18, y: 18, d: 8.5, depth: 0, through: true, depthMode: 'cyl', toolId: 'drill-8.5', toolD: 8.5, s: null, f: null, ap: null, passes: null },
        { type: 'hole', x: 82, y: 18, d: 8.5, depth: 0, through: true, depthMode: 'cyl', toolId: 'drill-8.5', toolD: 8.5, s: null, f: null, ap: null, passes: null },
        { type: 'hole', x: 18, y: 42, d: 8.5, depth: 0, through: true, depthMode: 'cyl', toolId: 'drill-8.5', toolD: 8.5, s: null, f: null, ap: null, passes: null },
        { type: 'hole', x: 82, y: 42, d: 8.5, depth: 0, through: true, depthMode: 'cyl', toolId: 'drill-8.5', toolD: 8.5, s: null, f: null, ap: null, passes: null },
        { type: 'pocket', x: 50, y: 10, w: 30, h: 12, r: 4, depth: 4, toolId: 'mill-8', toolD: 8, s: null, f: null, ap: null, passes: null }
      ]
    };
  }
  const optNum = v => {
    if(v === null || v === undefined || v === '') return null;
    const n = parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : null;
  };
  const optPos = v => {
    const n = optNum(v);
    return n !== null && n > 0 ? n : null;
  };
  const optPasses = v => {
    const n = optNum(v);
    return n !== null && n >= 1 ? Math.round(n) : null;
  };
  function normalizeClamp(c){
    if(!c || typeof c !== 'object') return null;
    return {
      x: lim(c.x, 0, -MAX_COORD, MAX_COORD),
      y: lim(c.y, 0, -MAX_COORD, MAX_COORD),
      w: lim(c.w, 20, 0.1, MAX_COORD),
      d: lim(c.d, 20, 0.1, MAX_COORD),
      zTop: lim(c.zTop, 0, -MAX_COORD, MAX_COORD)
    };
  }
  function normalizeParallel(z){
    if(!z || typeof z !== 'object') return null;
    return {
      x: lim(z.x, 0, -MAX_COORD, MAX_COORD),
      y: lim(z.y, 0, -MAX_COORD, MAX_COORD),
      w: lim(z.w, 40, 0.1, MAX_COORD),
      d: lim(z.d, 12, 0.1, MAX_COORD)
    };
  }
  const VISE_DEFAULTS = { jawW: 50, jawL: 155, jawH: 55, platformH: 10, tableX: 700, tableY: 400, offsetX: 50, offsetY: 50 }, CHUCK_DEFAULTS = { dia: 160, height: 65, jawH: 35, jawW: 22, posX: 350, posY: 200 }, rotQ = v => (((Math.round(Number(v) / 90) * 90) % 360) + 360) % 360;
  function normalizeVise(v){
    const s = v && typeof v === 'object' ? v : {}, D = VISE_DEFAULTS;
    return { orientation: s.orientation === 'y' ? 'y' : 'x', gap: lim(s.gap, 0, 0, MAX_COORD),
      jawW: lim(s.jawW, D.jawW, 1, MAX_COORD), jawL: lim(s.jawL, D.jawL, 1, MAX_COORD), jawH: lim(s.jawH, D.jawH, 1, MAX_COORD),
      platformH: lim(s.platformH, D.platformH, 0, MAX_COORD), tableX: D.tableX, tableY: D.tableY, offsetX: lim(s.offsetX, D.offsetX, 0, MAX_COORD), offsetY: lim(s.offsetY, D.offsetY, 0, MAX_COORD), rot: { x: rotQ(s.rot && s.rot.x), y: rotQ(s.rot && s.rot.y), z: rotQ(s.rot && s.rot.z) } };
  }
  function normalizeChuck(c){
    const x = c && typeof c === 'object' ? c : {}, D = CHUCK_DEFAULTS;
    return { dia: lim(x.dia, D.dia, 20, MAX_COORD), height: lim(x.height, D.height, 1, MAX_COORD), jawH: lim(x.jawH, D.jawH, 0, MAX_COORD), jawW: lim(x.jawW, D.jawW, 1, MAX_COORD), posX: lim(x.posX, D.posX, 0, MAX_COORD), posY: lim(x.posY, D.posY, 0, MAX_COORD) };
  }
  function normalizeFixture(f){
    const s = f && typeof f === 'object' ? f : {};
    return { type: s.type === 'vise' || s.type === 'chuck' ? s.type : 'clamps',
      onParallels: s.onParallels !== false, parallelH: lim(s.parallelH, 10, 0, MAX_COORD),
      parallels: Array.isArray(s.parallels) ? s.parallels.map(normalizeParallel).filter(Boolean) : [],
      clamps: Array.isArray(s.clamps) ? s.clamps.map(normalizeClamp).filter(Boolean) : [], vise: normalizeVise(s.vise), chuck: normalizeChuck(s.chuck), ...(s.configured ? { configured: true } : {}) };
  }
  const MACHINE_LIMIT_KEYS = ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax', 'sMax', 'fMax', 'powerKw'];
  function normalizeMachine(m){
    const out = {};
    if(!m || typeof m !== 'object') return out;
    MACHINE_LIMIT_KEYS.forEach(k => {
      const v = optNum(m[k]);
      if(v === null) return;
      if(k === 'sMax' || k === 'fMax'){
        if(v > 0 && v <= 1000000) out[k] = v;
      } else if(k === 'powerKw'){
        if(v > 0 && v <= 1000) out[k] = v;
      } else if(Math.abs(v) <= MAX_COORD){
        out[k] = v;
      }
    });
    if(m.tapRigid === true) out.tapRigid = true;
    return out;
  }
  /* ---------- своя библиотека инструмента ---------- */
  function normalizeTools(arr){
    const out = [];
    const used = new Set();
    const nextId = () => {
      let n = 1;
      while(used.has('u' + n) || out.some(t => t.id === 'u' + n)) n++;
      return 'u' + n;
    };
    (Array.isArray(arr) ? arr : []).forEach(raw => {
      if(!raw || typeof raw !== 'object') return;
      const tools = window.ZagTools;
      const meta = tools.KIND_META[raw.kind];
      if(!meta) return;
      const kind = raw.kind;
      let id = typeof raw.id === 'string' && /^u\d+$/.test(raw.id) ? raw.id : '';
      if(!id || used.has(id)) id = nextId();
      used.add(id);
      const d = lim(raw.d, 10, 0.1, MAX_COORD);
      let subtype = typeof raw.subtype === 'string' ? raw.subtype : '';
      const tt = tools.getToolType(subtype);
      if(!tt || tt.kind !== kind) subtype = tools.defaultSubtypeForKind(kind) || '';
      const def = tools.defaultsForKind(kind, subtype);
      const t = {
        id, kind, subtype,
        name: (typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `${meta.label} Ø${fmt(d)}`).slice(0, 80),
        d,
        flutes: Math.round(lim(raw.flutes, def.flutes || 4, 1, 12)),
        cutLen: lim(raw.cutLen, def.cutLen != null ? def.cutLen : 25, 0.1, MAX_COORD),
        toolMat: (raw.toolMat === 'carbide' || raw.toolMat === 'hss') ? raw.toolMat : (def.toolMat || tools.defaultToolMat(subtype, kind)),
        stickout: lim(raw.stickout, def.stickout, 1, MAX_COORD),
        holderD: lim(raw.holderD, def.holderD, 0.1, MAX_COORD),
        holderLen: lim(raw.holderLen, def.holderLen, 0, MAX_COORD)
      };
      if(meta.rc) t.rc = lim(raw.rc, def.rc || 0, 0, d / 2);
      if(meta.pitch) t.pitch = lim(raw.pitch, def.pitch || 1, 0.05, 20);
      if(meta.angle) t.angle = lim(raw.angle, def.angle != null ? def.angle : 90, 20, 160);
      if(meta.tip){
        t.tipAngle = lim(raw.tipAngle, def.tipAngle != null ? def.tipAngle : 118, 20, 180);
        t.tipR = lim(raw.tipR, def.tipR != null ? def.tipR : 0, 0, d / 2);
      }
      if(typeof raw.code === 'string' && raw.code.trim()) t.code = raw.code.trim().slice(0, 60);
      out.push(t);
    });
    return out;
  }
  /* Явные номера T (1…TOOL_TNO_MAX) по ключу инструмента; остальные получают свободные по порядку. */
  function normalizeToolTno(raw){    const out = {};
    if(!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach(k => {
      if(typeof k !== 'string' || !/^(cat|lib|custom):/.test(k)) return;
      const v = optNum(raw[k]);
      if(v === null) return;
      const n = Math.round(v);
      if(n >= 1 && n <= TOOL_TNO_MAX) out[k] = n;
    });
    return out;
  }
  /* Ячейки магазина: массив из MAG_SLOTS элементов — ключ инструмента или null.
     Один инструмент занимает одну ячейку; номер T и ячейка независимы. */
  function validMagazineKey(key, ownIds){
    if(typeof key !== 'string' || !key) return false;
    const T = window.ZagTools;
    if(key.startsWith('cat:')) return !!T.byId[key.slice(4)];
    if(key.startsWith('lib:')) return ownIds.has(key.slice(4));
    if(key.startsWith('custom:')){
      const m = /^custom:(endmill|facemill|drill|tap|chamfer|threadmill):(.+)$/.exec(key);
      const d = m ? parseFloat(m[2]) : NaN;
      return !!(m && T.KIND_META[m[1]] && isFinite(d) && d > 0.05);
    }
    return false;
  }
  function normalizeMagazine(raw, tools){
    const out = Array(MAG_SLOTS).fill(null);
    if(!Array.isArray(raw)) return out;
    const ownIds = new Set((tools || []).map(t => t.id));
    const seen = new Set();
    for(let i = 0; i < MAG_SLOTS; i++){
      const key = raw[i];
      if(!validMagazineKey(key, ownIds) || seen.has(key)) continue;
      out[i] = key;
      seen.add(key);
    }
    return out;
  }
  function normalizeProgramNo(v){
    const n = Math.round(num(v, 1));
    return isFinite(n) ? clamp(n, 1, 9999) : 1;
  }
  function normalizeProgramName(v){
    const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
    return (s || 'ZAGOTOVKA 3D').slice(0, 40);
  }
  const ownTool = (userTools, id) => (Array.isArray(userTools) ? userTools.find(t => t && t.id === id) || null : null);
  const toolAllowedFor = (opType, id, userTools) => {
    const kinds = window.ZagTools.kindsFor(opType);
    const t = ownTool(userTools, id) || window.ZagTools.byId[id];
    return !!(t && kinds.includes(t.kind));
  };
  /* ---------- нормализация ---------- */
  function normalizeHoleStep(st){
    if(!st || typeof st !== 'object') return null;
    return { d: lim(st.d, 14, 0.1, MAX_COORD), depth: lim(st.depth, 2, 0, MAX_COORD) };
  }
  function normalizeStockHole(h){
    if(!h || typeof h !== 'object') return null;
    const steps = (Array.isArray(h.steps) ? h.steps : []).map(normalizeHoleStep).filter(Boolean).slice(0, 8);
    steps.sort((a, b) => a.depth - b.depth);
    return {
      x: lim(h.x, 0, -MAX_COORD, MAX_COORD),
      y: lim(h.y, 0, -MAX_COORD, MAX_COORD),
      d: lim(h.d, 20, 0.1, MAX_COORD),
      depth: lim(h.depth, 0, 0, MAX_COORD),
      through: !!h.through,
      steps
    };
  }
  function normalizeHoleRef(r){
    if(!r || typeof r !== 'object') return null;
    if(r.kind !== 'stock' && r.kind !== 'op') return null;
    const idx = optNum(r.index);
    if(idx === null || idx < 0) return null;
    return { kind: r.kind, index: Math.round(idx) };
  }
  /* Верхний диаметр отверстия (у ступенчатого — первая ступень) и максимальный наружный диаметр. */
  function stockHoleTopD(h){
    if(!h) return 0;
    return Array.isArray(h.steps) && h.steps.length ? h.steps[0].d : (h.d || 0);
  }
  function stockHoleMaxD(h){
    if(!h) return 0;
    let m = h.d || 0;
    if(Array.isArray(h.steps)) h.steps.forEach(st => { if(st && st.d > m) m = st.d; });
    return m;
  }
  /* Сечения готового отверстия с учётом снятого сверху слоя (topZ): верхняя ступень могла быть срезана. */
  function stockHoleSectionsAt(h, g, topZ){
    const origTop = g.z1;
    const zLim = topZ != null ? Math.min(origTop, Math.max(g.z0, topZ)) : origTop;
    const baseBot = h.through ? g.z0 : Math.max(g.z0, origTop - Math.max(0, Number(h.depth) || 0));
    const steps = (Array.isArray(h.steps) ? h.steps : [])
      .filter(st => st && st.d > 0.1 && st.depth > 0).slice().sort((a, b) => a.depth - b.depth);
    const raw = [];
    let top = origTop;
    steps.forEach(st => {
      const bot = Math.max(g.z0, origTop - st.depth);
      if(bot < top - 1e-6 && bot >= baseBot - 1e-6){ raw.push({ d: st.d, zTop: top, zBot: bot }); top = bot; }
    });
    if(top > baseBot + 1e-6) raw.push({ d: h.d, zTop: top, zBot: baseBot });
    if(!raw.length) raw.push({ d: h.d, zTop: origTop, zBot: Math.min(origTop, baseBot) });
    const out = [];
    raw.forEach(sec => {
      if(sec.zBot >= zLim - 1e-6) return;
      const zt = Math.min(sec.zTop, zLim);
      if(zt > sec.zBot + 1e-6) out.push({ d: sec.d, zTop: zt, zBot: sec.zBot });
    });
    const bottomMost = raw.reduce((m, sec) => Math.min(m, sec.zBot), origTop);
    return { sections: out, bottomMost };
  }
  function stockHoleInfoAt(h, g, topZ){
    const zLim = topZ != null ? Math.min(g.z1, Math.max(g.z0, topZ)) : g.z1;
    const { sections, bottomMost } = stockHoleSectionsAt(h, g, zLim);
    if(!sections.length){
      return { found:false, topD: stockHoleTopD(h), baseD: h.d, topAvail:0, avail:0, zBot: bottomMost };
    }
    return {
      found:true, topD: sections[0].d, baseD: h.d,
      topAvail: sections[0].zTop - sections[0].zBot,
      avail: Math.max(0, zLim - bottomMost), zBot: bottomMost
    };
  }
  /* Последовательный учёт снятого материала: каждая операция торцевания (face) опускает
     верхнюю поверхность заготовки на свою глубину для всех следующих операций. */
  function opTopOffsets(s){
    const g = geom(s);
    if(!g) return { topBefore: [], topAfter: 0, removed: 0 };
    let top = g.z1;
    const topBefore = [];
    (Array.isArray(s && s.ops) ? s.ops : []).forEach(op => {
      topBefore.push(top);
      if(op && op.type === 'face'){
        const d = Math.max(0, num(op.depth, 0));
        top = Math.max(g.z0, top - d);
      }
    });
    return { topBefore, topAfter: top, removed: g.z1 - top };
  }
  /* Источник-отверстие по ссылке holeRef ({kind:'stock'|'op', index}).
     opIndex — позиция операции-потребителя (для учёта ранее снятого торцеванием слоя);
     без opIndex глубина считается от исходного верха заготовки. */
  function holeSourceInfo(state, ref, g, opIndex){
    if(!ref || typeof ref !== 'object' || !state || !state.stock) return null;
    g = g || geom(state);
    const idx = Math.round(num(ref.index, -1));
    if(idx < 0) return null;
    const tops = opTopOffsets(state);
    let topZ = g.z1;
    if(opIndex != null){
      const oi = Math.round(Number(opIndex));
      topZ = isFinite(oi) ? (oi >= tops.topBefore.length ? tops.topAfter : tops.topBefore[Math.max(0, oi)]) : g.z1;
    }
    if(ref.kind === 'stock'){
      const h = (state.stock.holes || [])[idx];
      if(!h) return null;
      const info = stockHoleInfoAt(h, g, topZ);
      return {
        kind: 'stock', index: idx, x: h.x, y: h.y,
        topD: info.topD, baseD: h.d, zBot: info.zBot, avail: info.avail, topAvail: info.topAvail,
        through: !!h.through, found: info.found, label: 'Г' + (idx + 1)
      };
    }
    if(ref.kind === 'op'){
      const o = state.ops && state.ops[idx];
      if(!o || (o.type !== 'hole' && o.type !== 'thread')) return null;
      const srcTop = tops.topBefore[idx] != null ? tops.topBefore[idx] : g.z1;
      const zBot = o.through ? g.z0 : Math.max(g.z0, srcTop - Math.max(0, num(o.depth, 0)));
      const avail = Math.max(0, topZ - zBot);
      return {
        kind: 'op', index: idx, x: o.x, y: o.y,
        topD: o.d, baseD: o.d, zBot, avail, topAvail: avail,
        through: !!o.through, opType: o.type, found: avail > 1e-6 || o.through,
        label: `Оп ${idx + 1} · ${o.type === 'thread' ? 'резьба' : 'сверление'} Ø${fmt(o.d)}`
      };
    }
    return null;
  }
  /* Привязка операций к отверстиям-источникам: координаты и Ø подтягиваются за отверстием.
     Если источник исчез — ссылка снимается, остаются последние сохранённые значения (ручной режим). */
  function syncHoleRefs(state){
    if(!state || !state.stock || !Array.isArray(state.ops)) return;
    const g = geom(state);
    state.ops.forEach((op, idx) => {
      if(!op || (op.type !== 'chamfer_hole' && op.type !== 'step')) return;
      if(!op.holeRef) return;
      const src = holeSourceInfo(state, op.holeRef, g, idx);
      if(!src){ op.holeRef = null; return; }
      if(op.type === 'step' && src.kind === 'op' && src.opType !== 'hole'){
        op.holeRef = null;
        return;
      }
      op.x = src.x;
      op.y = src.y;
      if(op.type === 'chamfer_hole') op.edgeD = src.topD;
      else op.pilotD = src.baseD;
    });
  }
  function normalizePoints(arr){
    if(!Array.isArray(arr)) return [];
    const pts = arr.map(p => ({
      x: lim(p && p.x, 0, -MAX_COORD, MAX_COORD),
      y: lim(p && p.y, 0, -MAX_COORD, MAX_COORD)
    }));
    return pts.length >= 3 ? pts : [];
  }
  /* Элемент заготовки — выступ (boss, выдавливание вверх от верхней грани)
     или вырез (cut, выдавливание вниз в тело). Форма — цилиндр (d) или брусок (w×h, r). */
  function normalizeStockElement(e){
    if(!e || typeof e !== 'object') return null;
    const kind = e.kind === 'cut' ? 'cut' : (e.kind === 'boss' ? 'boss' : null);
    const shape = e.shape === 'cyl' ? 'cyl' : (e.shape === 'box' ? 'box' : (e.shape === 'prism' ? 'prism' : null));
    if(!kind || !shape) return null;
    const out = {
      kind, shape,
      x: lim(e.x, 0, -MAX_COORD, MAX_COORD),
      y: lim(e.y, 0, -MAX_COORD, MAX_COORD),
      depth: lim(e.depth, 3, 0.1, MAX_COORD),
      through: false
    };
    if(kind === 'cut') out.through = !!e.through;
    if(e.disabled) out.disabled = true;
    if(shape === 'cyl'){
      out.d = lim(e.d, 16, 0.1, MAX_COORD);
    } else if(shape === 'prism'){
      out.points = normalizePoints(e.points);
      if(out.points.length < 3) return null;
    } else {
      out.w = lim(e.w, 20, 0.1, MAX_COORD);
      out.h = lim(e.h, 12, 0.1, MAX_COORD);
      out.r = lim(e.r, 0, 0, MAX_COORD);
    }
    return out;
  }
  function normalizeSideFeature(e){
    if(!e || typeof e !== 'object') return null;
    const kind = e.kind === 'boss' ? 'boss' : (e.kind === 'cut' ? 'cut' : null);
    if(!kind) return null;
    const side = ['front', 'back', 'left', 'right'].includes(e.side) ? e.side : 'front';
    const points = (Array.isArray(e.points) ? e.points : []).map(p => ({ x: lim(p && p.x, 0, -MAX_COORD, MAX_COORD), y: lim(p && p.y, 0, -MAX_COORD, MAX_COORD) }));
    if(points.length < 3) return null;
    return { kind, shape: 'side', side, axis: side === 'left' || side === 'right' ? 'x' : 'y', points, depth: lim(e.depth, 3, 0.1, MAX_COORD), through: kind === 'cut' ? !!e.through : false, ...(e.disabled ? { disabled: true } : {}) };
  }
  function normalizeStock(st){
    if(!st || typeof st !== 'object') return null;
    const shapeSet = ['box', 'cyl', 'hex', 'prism', 'revolve'];
    let shape = shapeSet.includes(st.shape) ? st.shape : 'box';
    let points = normalizePoints(st.points);
    if((shape === 'prism' || shape === 'revolve') && points.length < 3) shape = 'box';
    const axis = st.axis === 'y' ? 'y' : 'x';
    if(shape === 'revolve'){
      points = points.map(p => axis === 'x'
        ? { x: p.x, y: Math.abs(p.y) }
        : { x: Math.abs(p.x), y: p.y });
    }
    return {
      shape,
      x: lim(st.x, 100, 0.1, MAX_COORD),
      y: lim(st.y, 60, 0.1, MAX_COORD),
      z: lim(st.z, 12, 0.1, MAX_COORD),
      r: lim(st.c, 0, 0, MAX_COORD) > 0 ? 0 : lim(st.r, 0, 0, MAX_COORD), c: lim(st.c, 0, 0, MAX_COORD),
      dia: lim(st.dia, 60, 0.1, MAX_COORD),
      s: lim(st.s, 50, 0.1, MAX_COORD),
      axis,
      points: (shape === 'prism' || shape === 'revolve') ? points : [],
      holes: Array.isArray(st.holes) ? st.holes.map(normalizeStockHole).filter(Boolean) : [],
      elements: Array.isArray(st.elements) ? st.elements.map(normalizeStockElement).filter(Boolean).slice(0, 100) : [],
      ...(Array.isArray(st.sideFeatures) && st.sideFeatures.length ? { sideFeatures: st.sideFeatures.map(normalizeSideFeature).filter(Boolean).slice(0, 100) } : {}),
      ...(Array.isArray(st.faceOps) && st.faceOps.length ? { faceOps: (window.ZagFaceCore && window.ZagFaceCore.normalizeMods) ? window.ZagFaceCore.normalizeMods(st.faceOps) : [] } : {})
    };
  }
  function normalizeOp(o, userTools){
    if(!o || typeof o !== 'object') return null;
    const tools = window.ZagTools;
    const opt = () => ({
      s: optPos(o.s), f: optPos(o.f), ap: optPos(o.ap), passes: optPasses(o.passes)
    });
    const toolAllowed = (type, id) => toolAllowedFor(type, id, userTools);
    const pickNewTool = (type, defaultId) => {
      if(o.toolId === 'custom') return 'custom';
      if(toolAllowed(type, o.toolId)) return o.toolId;
      if(!o.toolId) return defaultId;
      return 'custom';
    };
    if(o.type === 'hole' || o.type === 'thread'){
      const isTap = o.type === 'thread';
      const dd = lim(o.d, isTap ? 6 : 8.5, 0.1, MAX_COORD);
      let toolId = typeof o.toolId === 'string' ? o.toolId : 'custom';
      if(toolId !== 'custom' && !toolAllowed(isTap ? 'thread' : 'hole', toolId)) toolId = 'custom';
      const out = Object.assign({
        type: isTap ? 'thread' : 'hole',
        x: lim(o.x, 0, -MAX_COORD, MAX_COORD),
        y: lim(o.y, 0, -MAX_COORD, MAX_COORD),
        d: dd,
        depth: lim(o.depth, 0, 0, MAX_COORD),
        through: !!o.through,
        toolId,
        toolD: lim(o.toolD, dd, 0.1, MAX_COORD)
      }, opt());
      if(!isTap) out.depthMode = o.depthMode === 'tip' ? 'tip' : 'cyl';
      return out;
    }
    if(o.type === 'pocket'){
      const w = lim(o.w, 20, 0.1, MAX_COORD);
      const h = lim(o.h, 10, 0.1, MAX_COORD);
      let toolId = typeof o.toolId === 'string' ? o.toolId : 'custom';
      if(toolId !== 'custom' && !toolAllowed('pocket', toolId)) toolId = 'custom';
      return Object.assign({
        type: 'pocket',
        x: lim(o.x, 0, -MAX_COORD, MAX_COORD),
        y: lim(o.y, 0, -MAX_COORD, MAX_COORD),
        w, h,
        r: lim(o.r, 0, 0, MAX_COORD),
        depth: lim(o.depth, 4, 0.1, MAX_COORD),
        toolId,
        toolD: lim(o.toolD, 10, 0.1, MAX_COORD)
      }, opt());
    }
    if(o.type === 'face'){
      const toolId = pickNewTool('face', 'face-63-eap');
      const defD = tools.byId[toolId] ? tools.byId[toolId].d : 63;
      return Object.assign({
        type: 'face',
        depth: lim(o.depth, 1, 0.1, MAX_COORD),
        finish: !!o.finish,
        finishAllowance: lim(o.finishAllowance, 0.3, 0.01, MAX_COORD),
        stepover: lim(o.stepover, 0.75, 0.1, 1),
        toolId,
        toolD: lim(o.toolD, defD, 0.1, MAX_COORD)
      }, opt());
    }
    if(o.type === 'slot'){
      const toolId = pickNewTool('slot', 'mill-10');
      const defD = tools.byId[toolId] ? tools.byId[toolId].d : 10;
      return Object.assign({
        type: 'slot',
        y: lim(o.y, 0, -MAX_COORD, MAX_COORD),
        depth: lim(o.depth, 4, 0.1, MAX_COORD),
        toolId,
        toolD: lim(o.toolD, defD, 0.1, MAX_COORD)
      }, opt());
    }
    if(o.type === 'chamfer_outer'){
      const toolId = pickNewTool('chamfer_outer', 'mill-10');
      const defD = tools.byId[toolId] ? tools.byId[toolId].d : 10;
      return Object.assign({
        type: 'chamfer_outer',
        depth: lim(o.depth, 1, 0.1, MAX_COORD),
        toolId,
        toolD: lim(o.toolD, defD, 0.1, MAX_COORD)
      }, opt());
    }
    if(o.type === 'chamfer_hole'){
      const toolId = pickNewTool('chamfer_hole', 'mill-10');
      const defD = tools.byId[toolId] ? tools.byId[toolId].d : 10;
      return Object.assign({
        type: 'chamfer_hole',
        x: lim(o.x, 0, -MAX_COORD, MAX_COORD),
        y: lim(o.y, 0, -MAX_COORD, MAX_COORD),
        edgeD: lim(o.edgeD, 20, 0.1, MAX_COORD),
        depth: lim(o.depth, 1, 0.1, MAX_COORD),
        holeRef: normalizeHoleRef(o.holeRef),
        toolId,
        toolD: lim(o.toolD, defD, 0.1, MAX_COORD)
      }, opt());
    }
    if(o.type === 'step'){
      const toolId = pickNewTool('step', 'mill-6');
      const defD = tools.byId[toolId] ? tools.byId[toolId].d : 6;
      const pilotD = lim(o.pilotD, 8.5, 0.1, MAX_COORD);
      const defStep = Math.round((pilotD + 4) * 2) / 2;
      return Object.assign({
        type: 'step',
        x: lim(o.x, 0, -MAX_COORD, MAX_COORD),
        y: lim(o.y, 0, -MAX_COORD, MAX_COORD),
        pilotD,
        stepD: lim(o.stepD, defStep, 0.1, MAX_COORD),
        depth: lim(o.depth, 3, 0.1, MAX_COORD),
        holeRef: normalizeHoleRef(o.holeRef),
        toolId,
        toolD: lim(o.toolD, defD, 0.1, MAX_COORD)
      }, opt());
    }
    if(o.type === 'edge_finish') return (window.ZagFaceCore && window.ZagFaceCore.normalizeOp) ? window.ZagFaceCore.normalizeOp(o, opt(), pickNewTool) : null;
    return null;
  }
  function normalize(raw){
    if(!raw || typeof raw !== 'object') return emptyState();
    const stock = normalizeStock(raw.stock);
    if(!stock) return emptyState();
    const shape = stock.shape;
    const validOrigins = shape === 'cyl' ? CYL_ORIGINS
      : shape === 'hex' ? HEX_ORIGINS
      : shape === 'prism' ? PRISM_ORIGINS
      : shape === 'revolve' ? REVOLVE_ORIGINS
      : BOX_ORIGINS;
    const org = raw.origin || {};
    const defaultOrigin = shape === 'box' ? 'bl'
      : shape === 'prism' ? 'sketch'
      : shape === 'revolve' ? 'sketch'
      : 'center';
    const originZ = shape === 'revolve' ? 'axis' : (org.z === 'bottom' ? 'bottom' : 'top');
    const out = {
      version: 4,
      stock,
      origin: {
        xy: validOrigins.includes(org.xy) ? org.xy : defaultOrigin,
        z: originZ, ...(org.zShift ? { zShift: lim(org.zShift, 0, -MAX_COORD, MAX_COORD) } : {})
      },
      wcs: 'G54',
      material: typeof raw.material === 'string' ? raw.material : 'steel3',
      post: typeof raw.post === 'string' ? raw.post : 'fanuc-0i-mf',
      programNo: normalizeProgramNo(raw.programNo),
      programName: normalizeProgramName(raw.programName),
      fixture: normalizeFixture(raw.fixture),
      machine: normalizeMachine(raw.machine),
      tools: normalizeTools(raw.tools),
      toolTno: normalizeToolTno(raw.toolTno),
      magazine: [],
      ops: [],
      sketches: window.ZagSketches ? window.ZagSketches.normalizeList(raw.sketches) : []
    };
    out.magazine = normalizeMagazine(raw.magazine, out.tools);
    if(WCS_LIST.includes(raw.wcs)) out.wcs = raw.wcs;
    else if(WCS_LIST.includes(raw.activeWcs)) out.wcs = raw.activeWcs;
    if(Array.isArray(raw.ops)){
      out.ops = raw.ops.map(o => normalizeOp(o, out.tools)).filter(Boolean);
    } else if(Array.isArray(raw.holes) || Array.isArray(raw.pockets)){
      /* Конвертация старого формата v1 (holes/pockets без инструмента). */
      const ops = [];
      (Array.isArray(raw.holes) ? raw.holes : []).forEach(h => {
        const dd = Math.max(0.1, num(h.d, 8.5));
        const match = window.ZagTools.listFor('hole').find(t => Math.abs(t.d - dd) < 0.05);
        ops.push(normalizeOp({
          type: 'hole', x: h.x, y: h.y, d: dd,
          depth: h.through ? 0 : Math.max(0, num(h.depth, 5)),
          through: !!h.through,
          toolId: match ? match.id : 'custom', toolD: match ? match.d : dd
        }));
      });
      (Array.isArray(raw.pockets) ? raw.pockets : []).forEach(p => {
        const w = Math.max(0.1, num(p.w, 20));
        const hh = Math.max(0.1, num(p.h, 10));
        ops.push(normalizeOp({
          type: 'pocket', x: p.x, y: p.y, w, h: hh, r: 0,
          depth: Math.max(0.1, num(p.depth, 3)),
          toolId: 'custom', toolD: Math.max(0.1, Math.min(10, w, hh))
        }));
      });
      out.ops = ops.filter(Boolean);
    }
    syncHoleRefs(out);
    return out;
  }
  /* ---------- геометрия ---------- */
  function signedArea(pts){
    let a = 0;
    for(let i = 0; i < pts.length; i++){
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }
  function ensureCCW(pts){
    return signedArea(pts) < 0 ? pts.slice().reverse() : pts.slice();
  }
  function pointBounds(pts){
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    pts.forEach(p => {
      if(p.x < x0) x0 = p.x;
      if(p.x > x1) x1 = p.x;
      if(p.y < y0) y0 = p.y;
      if(p.y > y1) y1 = p.y;
    });
    return { x0, x1, y0, y1 };
  }
  /* Профиль вращения: (a, r) — координата вдоль оси и радиус. */
  function revolveProfile(points, axis){
    return points.map(p => axis === 'x'
      ? { a: p.x, r: Math.abs(p.y) }
      : { a: p.y, r: Math.abs(p.x) });
  }
  /* Огибающая радиуса r(a) по замкнутому профилю (a, r). */
  function revolveEnvelope(profile, count){
    const aMin = Math.min(...profile.map(p => p.a));
    const aMax = Math.max(...profile.map(p => p.a));
    if(!(aMax - aMin > EPS)) return { aMin, aMax, Rmax: 0, samples: [] };
    const n = count || 96;
    const samples = [];
    let Rmax = 0;
    for(let i = 0; i < n; i++){
      const a = aMin + (aMax - aMin) * (i + 0.5) / n;
      let rMax = 0;
      let found = false;
      for(let k = 0; k < profile.length; k++){
        const p = profile[k], q = profile[(k + 1) % profile.length];
        if((p.a <= a && q.a > a) || (q.a <= a && p.a > a)){
          const t = (a - p.a) / (q.a - p.a);
          const r = p.r + t * (q.r - p.r);
          if(r > rMax){ rMax = r; found = true; }
        }
      }
      if(found){
        samples.push({ a, r: rMax });
        if(rMax > Rmax) Rmax = rMax;
      }
    }
    if(!samples.length){
      const best = Math.max(...profile.map(p => p.r));
      samples.push({ a: (aMin + aMax) / 2, r: best });
      Rmax = best;
    }
    /* крайние точки профиля тоже важны для габарита */
    Rmax = Math.max(Rmax, ...profile.map(p => p.r));
    return { aMin, aMax, Rmax, samples };
  }
  function geomBase(s){
    const st = s.stock;
    if(!st) return null;
    const origin = s.origin || { xy: 'center', z: 'top' };
    const zs = origin.zShift || 0;

    if(st.shape === 'cyl'){
      const R = st.dia / 2;
      const top = origin.z === 'top';
      const edge = origin.xy === 'edge';
      const cx = edge ? R : 0, cy = 0;
      const z0 = (top ? -st.z : 0) + zs;
      const z1 = (top ? 0 : st.z) + zs;
      return { shape: 'cyl', cx, cy, R, dia: st.dia, H: st.z, x0: cx - R, x1: cx + R, y0: cy - R, y1: cy + R, z0, z1 };
    }

    if(st.shape === 'hex'){
      const S = st.s;
      const R = S / Math.sqrt(3);
      const H = st.z;
      const top = origin.z === 'top';
      const flat = origin.xy === 'flat';
      const cx = 0, cy = flat ? S / 2 : 0;
      const z0 = (top ? -H : 0) + zs;
      const z1 = (top ? 0 : H) + zs;
      return {
        shape: 'hex', cx, cy, S, R, H,
        x0: cx - R, x1: cx + R, y0: cy - S / 2, y1: cy + S / 2, z0, z1
      };
    }

    if(st.shape === 'prism'){
      const raw = st.points && st.points.length >= 3 ? st.points : [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];
      const b = pointBounds(raw);
      let dx = 0, dy = 0;
      switch(origin.xy){
        case 'bl': dx = -b.x0; dy = -b.y0; break;
        case 'br': dx = -b.x1; dy = -b.y0; break;
        case 'tl': dx = -b.x0; dy = -b.y1; break;
        case 'tr': dx = -b.x1; dy = -b.y1; break;
        case 'center': dx = -(b.x0 + b.x1) / 2; dy = -(b.y0 + b.y1) / 2; break;
        default: dx = 0; dy = 0; /* sketch */
      }
      const pts = raw.map(p => ({ x: p.x + dx, y: p.y + dy }));
      const bb = pointBounds(pts);
      const top = origin.z === 'top';
      const H = st.z;
      const z0 = (top ? -H : 0) + zs;
      const z1 = (top ? 0 : H) + zs;
      return {
        shape: 'prism', points: ensureCCW(pts), rawPoints: raw, H,
        x0: bb.x0, x1: bb.x1, y0: bb.y0, y1: bb.y1,
        cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2,
        z0, z1
      };
    }

    if(st.shape === 'revolve'){
      const axis = st.axis === 'y' ? 'y' : 'x';
      const raw = st.points && st.points.length >= 3 ? st.points : [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 20 }, { x: 0, y: 20 }];
      let prof = revolveProfile(raw, axis);
      const aMinRaw = Math.min(...prof.map(p => p.a));
      const aMaxRaw = Math.max(...prof.map(p => p.a));
      const shiftA = origin.xy === 'center' ? -(aMinRaw + aMaxRaw) / 2 : 0;
      prof = prof.map(p => ({ a: p.a + shiftA, r: p.r }));
      const env = revolveEnvelope(prof, 96);
      const Rmax = Math.max(env.Rmax, EPS);
      const aMin = Math.min(...prof.map(p => p.a));
      const aMax = Math.max(...prof.map(p => p.a));

      /* проекция сверху (вид вдоль Z): симметричная полоса по радиусу */
      const footprint = [];
      if(axis === 'x'){
        env.samples.forEach(pt => footprint.push({ x: pt.a, y: -pt.r }));
        for(let i = env.samples.length - 1; i >= 0; i--) footprint.push({ x: env.samples[i].a, y: env.samples[i].r });
      } else {
        env.samples.forEach(pt => footprint.push({ x: pt.r, y: pt.a }));
        for(let i = env.samples.length - 1; i >= 0; i--) footprint.push({ x: -env.samples[i].r, y: env.samples[i].a });
      }
      const profilePts = raw.map(p => axis === 'x'
        ? { x: p.x + shiftA, y: p.y }
        : { x: p.x, y: p.y + shiftA });
      const fb = pointBounds(footprint);
      const x0 = axis === 'x' ? aMin : -Rmax;
      const x1 = axis === 'x' ? aMax : Rmax;
      const y0 = axis === 'x' ? -Rmax : aMin;
      const y1 = axis === 'x' ? Rmax : aMax;
      return {
        shape: 'revolve', axis, profile: prof, profilePts, samples: env.samples,
        footprint: ensureCCW(footprint),
        aMin, aMax, Rmax, H: 2 * Rmax,
        x0: Math.min(x0, fb.x0), x1: Math.max(x1, fb.x1),
        y0: Math.min(y0, fb.y0), y1: Math.max(y1, fb.y1),
        cx: (x0 + x1) / 2, cy: (y0 + y1) / 2,
        z0: -Rmax + zs, z1: Rmax + zs
      };
    }

    /* box */
    const SX = st.x, SY = st.y, SZ = st.z;
    const cCh = clamp(st.c || 0, 0, Math.min(SX, SY) / 2);
    let x0, x1, y0, y1;
    switch(origin.xy){
      case 'br': x0 = -SX; x1 = 0;  y0 = 0;   y1 = SY;  break;
      case 'tl': x0 = 0;   x1 = SX; y0 = -SY; y1 = 0;   break;
      case 'tr': x0 = -SX; x1 = 0;  y0 = -SY; y1 = 0;   break;
      case 'center': x0 = -SX / 2; x1 = SX / 2; y0 = -SY / 2; y1 = SY / 2; break;
      default: x0 = 0; x1 = SX; y0 = 0; y1 = SY;
    }
    const top = origin.z === 'top';
    const z0 = (top ? -SZ : 0) + zs;
    const z1 = (top ? 0 : SZ) + zs;
    return {
      shape: 'box', x0, x1, y0, y1, z0, z1,
      cx: (x0 + x1) / 2, cy: (y0 + y1) / 2,
      w: x1 - x0, h: y1 - y0,
      c: cCh, rEff: cCh > 0 ? 0 : clamp(st.r, 0, Math.min(SX, SY) / 2)
    };
  }

  /* Геометрия заготовки + элементы (выступы/вырезы). z1/z0 — базовый верх/низ;
     zMax — верх с учётом выступов (для безопасной высоты и вписывания видов). */
  function geom(s){
    const g = geomBase(s);
    if(!g) return null;
    const els = s && s.stock && Array.isArray(s.stock.elements) ? s.stock.elements : [];
    g.elements = els;
    g.bosses = els.filter(e => e.kind === 'boss' && !e.disabled);
    g.cuts = els.filter(e => e.kind === 'cut' && !e.disabled);
    let top = g.z1;
    g.bosses.forEach(e => { if(e.depth > 0) top = Math.max(top, g.z1 + e.depth); });
    g.zMax = top;
    return g;
  }

  function stockFromSketch(kind, points, opts){
    const base = newStock(kind === 'revolve' ? 'revolve' : 'prism');
    const pts = (Array.isArray(points) ? points : []).map(p => ({
      x: Math.round(num(p.x, 0) * 1000) / 1000,
      y: Math.round(num(p.y, 0) * 1000) / 1000
    }));
    base.points = pts;
    if(base.shape === 'prism'){
      base.z = lim(opts && opts.h, 12, 0.1, MAX_COORD);
    } else {
      base.axis = opts && opts.axis === 'y' ? 'y' : 'x';
    }
    return normalizeStock(base);
  }

  /* ---------- инструмент ---------- */

  /* Реальные параметры формы (R скругления кромки/пластины, угол и радиус вершины и т.п.):
     берутся из src, иначе — значения по умолчанию вида/подтипа. pitchNull — для «своего по диаметру»
     у метчика шаг не задаётся (резьба им невозможна, как и раньше). */
  function shapeFields(src, kind, subtype, d, pitchNull){
    const tools = window.ZagTools;
    const meta = tools.KIND_META[kind] || {};
    const def = tools.defaultsForKind(kind, subtype);
    const out = {};
    const val = k => src && src[k] != null && src[k] !== '' && isFinite(Number(src[k])) ? Number(src[k]) : null;
    if(meta.rc) out.rc = val('rc') != null ? Math.max(0, Math.min(d / 2, val('rc'))) : (def.rc != null ? def.rc : 0);
    if(meta.angle) out.angle = val('angle') != null ? Math.max(20, Math.min(160, val('angle'))) : (def.angle != null ? def.angle : 90);
    if(meta.tip){
      out.tipAngle = val('tipAngle') != null ? Math.max(20, Math.min(180, val('tipAngle'))) : (def.tipAngle != null ? def.tipAngle : 118);
      out.tipR = val('tipR') != null ? Math.max(0, Math.min(d / 2, val('tipR'))) : (def.tipR != null ? def.tipR : 0);
    }
    if(meta.pitch){
      out.pitch = pitchNull ? null : (val('pitch') != null ? Math.max(0.05, Math.min(20, val('pitch'))) : (def.pitch != null ? def.pitch : 1));
    }
    return out;
  }

  function toolFor(op, userTools){
    const tools = window.ZagTools;
    const allowed = tools.kindsFor(op.type);
    const kind = allowed[0];
    if(op.toolId && op.toolId !== 'custom'){
      const u = ownTool(userTools, op.toolId);
      if(u && allowed.includes(u.kind)){
        const sub = u.subtype || tools.defaultSubtypeForKind(u.kind);
        return Object.assign({
          key: 'lib:' + u.id, id: u.id, kind: u.kind, subtype: sub,
          d: u.d, name: u.name, code: u.code || '',
          flutes: u.flutes || 4,
          cutLen: u.cutLen, toolMat: u.toolMat || tools.defaultToolMat(sub, u.kind),
          stickout: u.stickout, holderD: u.holderD, holderLen: u.holderLen,
          custom: true, library: true
        }, shapeFields(u, u.kind, sub, u.d));
      }
      const t = tools.byId[op.toolId];
      if(t && allowed.includes(t.kind)){
        const sub = t.subtype || tools.defaultSubtypeForKind(t.kind);
        return Object.assign({
          key: 'cat:' + t.id, id: t.id, kind: t.kind, subtype: sub,
          d: t.d, name: t.name, code: t.code || '',
          src: t.src || 'act',
          flutes: t.flutes || 4,
          cutLen: t.cutLen, toolMat: t.toolMat || tools.defaultToolMat(sub, t.kind),
          stickout: t.stickout, holderD: t.holderD, holderLen: t.holderLen,
          custom: false
        }, shapeFields(t, t.kind, sub, t.d));
      }
    }
    const fallbackD = op.type === 'pocket' ? 10
      : op.type === 'face' ? 63
      : op.type === 'hole' ? 8.5
      : op.type === 'thread' ? 6
      : op.type === 'step' ? 6
      : 10;
    const dd = Math.max(0.1, Math.min(MAX_COORD, num(op.toolD, fallbackD)));
    const sub = tools.defaultSubtypeForKind(kind);
    const def = tools.defaultsForKind(kind, sub);
    return Object.assign({
      key: 'custom:' + kind + ':' + dd,
      id: 'custom', kind, subtype: sub, d: dd,
      name: `Свой инструмент Ø${fmt(dd)}`,
      code: '', flutes: def.flutes || (op.type === 'hole' ? 2 : 4),
      cutLen: def.cutLen, toolMat: def.toolMat || tools.defaultToolMat(sub, kind),
      stickout: def.stickout, holderD: def.holderD, holderLen: def.holderLen,
      custom: true
    }, shapeFields(null, kind, sub, dd, true));
  }

  function toolPlan(s){
    const map = new Map();
    const list = [];
    s.ops.forEach((op, idx) => {
      const t = toolFor(op, s.tools);
      let e = map.get(t.key);
      if(!e){
        e = Object.assign({}, t, { tno: null, manualTno: false, count: 0, ops: [] });
        map.set(t.key, e);
        list.push(e);
      }
      e.count++;
      e.ops.push(idx);
    });
    /* явные номера T из state.toolTno: при конфликте первый по программе сохраняет номер, остальные — авто */
    const ov = s.toolTno && typeof s.toolTno === 'object' ? s.toolTno : {};
    const used = new Set();
    list.forEach(e => {
      const n = ov[e.key];
      const v = typeof n === 'number' ? Math.round(n) : NaN;
      if(v >= 1 && v <= TOOL_TNO_MAX && !used.has(v)){
        e.tno = v;
        e.manualTno = true;
        used.add(v);
      }
    });
    let next = 1;
    list.forEach(e => {
      if(e.tno) return;
      while(used.has(next) && next <= TOOL_TNO_MAX) next++;
      if(next > TOOL_TNO_MAX){
        /* магазин 24: если явные номера заняли всё, всё равно даём свободный минимальный (проверка покажет) */
        next = 1;
        while(used.has(next)) next++;
      }
      e.tno = next;
      used.add(next);
    });
    return { list, map };
  }

  /* Данные инструмента по ключу (cat:/lib:/custom:) даже если его нет в текущем плане. */
  function toolByKey(s, key, plan){
    if(!key) return null;
    if(plan && plan.map && plan.map.has(key)) return plan.map.get(key);
    const T = window.ZagTools;
    if(key.startsWith('cat:')){
      const t = T.byId[key.slice(4)];
      if(!t) return null;
      const sub = t.subtype || T.defaultSubtypeForKind(t.kind);
      return Object.assign({
        key, id: t.id, kind: t.kind, subtype: sub,
        d: t.d, name: t.name, code: t.code || '', src: t.src || 'act',
        flutes: t.flutes || 4,
        cutLen: t.cutLen, toolMat: t.toolMat || T.defaultToolMat(sub, t.kind),
        stickout: t.stickout, holderD: t.holderD, holderLen: t.holderLen,
        custom: false, library: false, tno: null, manualTno: false, count: 0, ops: []
      }, shapeFields(t, t.kind, sub, t.d));
    }
    if(key.startsWith('lib:')){
      const id = key.slice(4);
      const u = ownTool(s && s.tools, id);
      if(!u) return null;
      const sub = u.subtype || T.defaultSubtypeForKind(u.kind);
      return Object.assign({
        key, id, kind: u.kind, subtype: sub,
        d: u.d, name: u.name, code: u.code || '',
        flutes: u.flutes || 4,
        cutLen: u.cutLen, toolMat: u.toolMat || T.defaultToolMat(sub, u.kind),
        stickout: u.stickout, holderD: u.holderD, holderLen: u.holderLen,
        custom: true, library: true, tno: null, manualTno: false, count: 0, ops: []
      }, shapeFields(u, u.kind, sub, u.d));
    }
    if(key.startsWith('custom:')){
      const m = /^custom:(endmill|facemill|drill|tap|chamfer|threadmill):(.+)$/.exec(key);
      if(!m || !T.KIND_META[m[1]]) return null;
      const kind = m[1], dd = parseFloat(m[2]);
      if(!(dd > 0.05)) return null;
      const sub = T.defaultSubtypeForKind(kind);
      const def = T.defaultsForKind(kind, sub);
      return Object.assign({
        key, id: 'custom', kind, subtype: sub, d: dd,
        name: `Свой инструмент Ø${fmt(dd)}`, code: '',
        flutes: def.flutes || (kind === 'drill' ? 2 : 4),
        cutLen: def.cutLen, toolMat: def.toolMat || T.defaultToolMat(sub, kind),
        stickout: def.stickout, holderD: def.holderD, holderLen: def.holderLen,
        custom: true, library: false, tno: null, manualTno: false, count: 0, ops: []
      }, shapeFields(null, kind, sub, dd, true));
    }
    return null;
  }

  /* Содержимое магазина: 24 ячейки с инструментами и их T-номерами (если инструмент в программе). */
  function magazinePlan(s, plan){
    plan = plan || toolPlan(s);
    const raw = Array.isArray(s && s.magazine) ? s.magazine : [];
    const out = [];
    for(let i = 0; i < MAG_SLOTS; i++){
      const key = raw[i] || null;
      const entry = key ? (plan.map.get(key) || null) : null;
      const info = key ? (entry || toolByKey(s, key, plan)) : null;
      out.push({
        slot: i + 1, key: key || null, info, entry,
        tno: entry ? entry.tno : null, manualTno: entry ? !!entry.manualTno : false
      });
    }
    return out;
  }

  function effectivePocketRadius(op){
    return clamp(num(op.r, 0), 0, Math.min(op.w, op.h) / 2);
  }

  /* ---------- геометрические примитивы ---------- */

  function roundedRectPoints(cx, cy, w, h, r, seg = 4){
    const hw = w / 2, hh = h / 2;
    r = clamp(r, 0, Math.min(hw, hh));
    if(r <= 1e-9){
      return [
        { x: cx + hw, y: cy - hh },
        { x: cx + hw, y: cy + hh },
        { x: cx - hw, y: cy + hh },
        { x: cx - hw, y: cy - hh }
      ];
    }
    const pts = [];
    const corners = [
      [cx + hw - r, cy - hh + r, -Math.PI / 2, 0],
      [cx + hw - r, cy + hh - r, 0, Math.PI / 2],
      [cx - hw + r, cy + hh - r, Math.PI / 2, Math.PI],
      [cx - hw + r, cy - hh + r, Math.PI, Math.PI * 1.5]
    ];
    corners.forEach(([ox, oy, a0, a1]) => {
      for(let k = 0; k <= seg; k++){
        const a = a0 + (a1 - a0) * k / seg;
        pts.push({ x: ox + r * Math.cos(a), y: oy + r * Math.sin(a) });
      }
    });
    return pts;
  }

  function circlePoints(cx, cy, r, n = 48){
    const out = [];
    for(let i = 0; i < n; i++){
      const a = Math.PI * 2 * i / n;
      out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return out;
  }

  function hexPoints(cx, cy, S){
    const R = S / Math.sqrt(3);
    const pts = [];
    for(let k = 0; k < 6; k++){
      const a = Math.PI / 3 * k;
      pts.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
    }
    return pts;
  }

  function roundRectSDF(px, py, cx, cy, w, h, r){
    const hw = w / 2, hh = h / 2;
    const rr = clamp(r, 0, Math.min(hw, hh));
    const qx = Math.abs(px - cx) - (hw - rr);
    const qy = Math.abs(py - cy) - (hh - rr);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
  }

  function polygonInsideDist(px, py, pts){
    let inside = true;
    let minD2 = Infinity;
    for(let i = 0; i < pts.length; i++){
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ex = b.x - a.x, ey = b.y - a.y;
      if(ex * (py - a.y) - ey * (px - a.x) < 0) inside = false;
      const len2 = ex * ex + ey * ey;
      const t = len2 > 0 ? clamp(((px - a.x) * ex + (py - a.y) * ey) / len2, 0, 1) : 0;
      const dx = px - (a.x + t * ex), dy = py - (a.y + t * ey);
      const d2 = dx * dx + dy * dy;
      if(d2 < minD2) minD2 = d2;
    }
    const dist = Math.sqrt(minD2);
    return inside ? dist : -dist;
  }

  function stockPerimeterPoints(g){
    if(g.shape !== 'box') return g.shape === 'hex' ? hexPoints(g.cx, g.cy, g.S) : g.shape === 'prism' ? g.points : g.shape === 'revolve' ? g.footprint : circlePoints(g.cx, g.cy, g.R, 64);
    if(!(g.c > 0)) return roundedRectPoints(g.cx, g.cy, g.w, g.h, g.rEff, 6);
    const x0 = g.cx - g.w / 2, x1 = g.cx + g.w / 2, y0 = g.cy - g.h / 2, y1 = g.cy + g.h / 2, c = Math.min(g.c, g.w / 2, g.h / 2);
    return [{ x: x0 + c, y: y0 }, { x: x1 - c, y: y0 }, { x: x1, y: y0 + c }, { x: x1, y: y1 - c }, { x: x1 - c, y: y1 }, { x: x0 + c, y: y1 }, { x: x0, y: y1 - c }, { x: x0, y: y0 + c }];
  }

  /* Расстояние от точки до границы заготовки внутрь (>0 — внутри). */
  function stockInsideDist(g, x, y){
    if(!g) return -Infinity;
    if(g.shape === 'cyl') return g.R - Math.hypot(x - g.cx, y - g.cy);
    if(g.shape === 'hex') return polygonInsideDist(x, y, hexPoints(g.cx, g.cy, g.S));
    if(g.shape === 'prism') return polygonInsideDist(x, y, g.points);
    if(g.shape === 'revolve') return polygonInsideDist(x, y, g.footprint);
    if(g.shape === 'box' && g.c > 0) return polygonInsideDist(x, y, stockPerimeterPoints(g));
    return -roundRectSDF(x, y, g.cx, g.cy, g.w, g.h, g.rEff);
  }

  /* ---------- элементы заготовки: выступы и вырезы ---------- */

  function elementFootprint(el, n){
    const cnt = Math.max(8, n || 32);
    if(el.shape === 'cyl') return circlePoints(el.x, el.y, el.d / 2, cnt);
    if(el.shape === 'prism') return el.points.map(p => ({ x: p.x, y: p.y }));
    const rr = clamp(el.r || 0, 0, Math.min(el.w, el.h) / 2);
    return roundedRectPoints(el.x, el.y, el.w, el.h, rr, Math.max(1, Math.min(6, Math.round(cnt / 8))));
  }

  /* Расстояние со знаком до контура элемента внутрь (>0 — внутри). */
  function elementInsideDist(el, px, py){
    if(el.shape === 'cyl') return el.d / 2 - Math.hypot(px - el.x, py - el.y);
    if(el.shape === 'prism') return polygonInsideDist(px, py, el.points);
    const rr = clamp(el.r || 0, 0, Math.min(el.w, el.h) / 2);
    return -roundRectSDF(px, py, el.x, el.y, el.w, el.h, rr);
  }

  function elementBounds(el){
    if(el.shape === 'prism'){
      const xs = el.points.map(p => p.x), ys = el.points.map(p => p.y);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    }
    if(el.shape === 'cyl'){
      const r = el.d / 2;
      return { x0: el.x - r, x1: el.x + r, y0: el.y - r, y1: el.y + r };
    }
    return { x0: el.x - el.w / 2, x1: el.x + el.w / 2, y0: el.y - el.h / 2, y1: el.y + el.h / 2 };
  }

  /* Обозначение элемента: В1, В2… для выступов, У1, У2… для вырезов. */
  function elementLabel(els, idx){
    const e = els && els[idx];
    if(!e) return '?';
    const prefix = e.kind === 'boss' ? 'В' : 'У';
    let n = 0;
    for(let k = 0; k <= idx; k++) if(els[k] && els[k].kind === e.kind) n++;
    return prefix + n;
  }

  function segCross(a, b, c, d){
    const cr = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const d1 = cr(a, b, c), d2 = cr(a, b, d), d3 = cr(c, d, a), d4 = cr(c, d, b);
    const e = 1e-9;
    return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
  }

  function polygonsOverlap(A, B){
    if(!A || !B || !A.length || !B.length) return false;
    /* касание/совпадение контуров тоже считаем пересечением (допуск на округление) */
    if(A.some(p => polygonInsideDist(p.x, p.y, B) >= -1e-7)) return true;
    if(B.some(p => polygonInsideDist(p.x, p.y, A) >= -1e-7)) return true;
    for(let i = 0; i < A.length; i++){
      const a = A[i], b = A[(i + 1) % A.length];
      for(let j = 0; j < B.length; j++){
        const c = B[j], d = B[(j + 1) % B.length];
        if(segCross(a, b, c, d)) return true;
      }
    }
    return false;
  }

  function elementsOverlap(a, b){
    return polygonsOverlap(elementFootprint(a, 32), elementFootprint(b, 32));
  }

  /* ---------- проверки ---------- */

  function validate(s){
    if(!s || !s.stock) return { warnings: [], opIssues: [], holeIssues: [], elementIssues: [] };
    const g = geom(s);
    const st = s.stock;
    const zH = g.z1 - g.z0;
    const tops = opTopOffsets(s);
    const warnings = [];
    if(window.ZagFaceSolid && window.ZagFaceSolid.warnings){ const fw = window.ZagFaceSolid.warnings(s, g); if(fw.length) warnings.push(...fw); }
    const opIssues = s.ops.map(() => []);
    const stockHoles = Array.isArray(st.holes) ? st.holes : [];
    const holeIssues = stockHoles.map(() => []);
    const elements = Array.isArray(st.elements) ? st.elements : [];
    const elementIssues = elements.map(() => []);

    if(st.shape === 'box'){
      const maxR = Math.min(st.x, st.y) / 2;
      if(st.r > maxR + EPS) warnings.push(`Скругление заготовки R${fmt(st.r)} больше половины меньшей стороны — при расчёте ограничено до R${fmt(maxR)}`);
      if(st.c > maxR + EPS) warnings.push(`Фаска заготовки C${fmt(st.c)} больше половины меньшей стороны — при расчёте ограничено до C${fmt(maxR)}`);
    }

    /* --- готовые отверстия заготовки (включая внутренние цилиндрические ступени) --- */
    stockHoles.forEach((h, j) => {
      const add = msg => { holeIssues[j].push(msg); };
      if(h.d <= 0) add('Диаметр должен быть больше 0');
      if(!h.through){
        if(h.depth <= 0) add('Глубина должна быть больше 0');
        else if(h.depth > zH + EPS) add(`Глубина ${fmt(h.depth)} мм больше высоты заготовки ${fmt(zH)} мм`);
      }
      const steps = Array.isArray(h.steps) ? h.steps : [];
      const maxD = stockHoleMaxD(h);
      if(stockInsideDist(g, h.x, h.y) + EPS < maxD / 2){
        add('Выходит за габарит заготовки');
      }
      const totalDepth = h.through ? zH : Math.min(zH, Math.max(0, h.depth));
      let prevD = h.d, prevDepth = 0;
      steps.forEach((st, k) => {
        const n = k + 1;
        if(!(st.d > 0.1)) add(`Ступень ${n}: диаметр должен быть больше 0`);
        if(!(st.depth > 0)) add(`Ступень ${n}: глубина должна быть больше 0`);
        else if(st.depth > totalDepth + EPS) add(`Ступень ${n}: глубина ${fmt(st.depth)} мм больше глубины отверстия ${fmt(totalDepth)} мм`);
        if(st.d > 0.1 && st.d <= h.d + EPS) add(`Ступень ${n}: Ø${fmt(st.d)} должен быть больше основного отверстия Ø${fmt(h.d)}`);
        if(k > 0){
          if(st.depth <= prevDepth + EPS) add(`Ступень ${n}: глубина должна быть больше глубины верхней ступени`);
          if(st.d >= prevD - EPS) add(`Ступень ${n}: Ø${fmt(st.d)} должен быть меньше Ø верхней ступени ${fmt(prevD)} (ступени сужаются книзу)`);
        }
        prevD = st.d; prevDepth = st.depth;
      });
      holeIssues[j].forEach(msg => warnings.push(`Готовое отверстие Г${j + 1}: ${msg}`));
    });
    for(let a = 0; a < stockHoles.length; a++){
      for(let b2 = a + 1; b2 < stockHoles.length; b2++){
        const A = stockHoles[a], B = stockHoles[b2];
        if(Math.hypot(A.x - B.x, A.y - B.y) < stockHoleMaxD(A) / 2 + stockHoleMaxD(B) / 2 - EPS){
          warnings.push(`Готовые отверстия Г${a + 1} и Г${b2 + 1} пересекаются`);
        }
      }
    }

    /* --- элементы заготовки: выступы (boss) и вырезы (cut) --- */
    elements.forEach((el, ei) => {
      if(el.disabled) return;
      const add = msg => { elementIssues[ei].push(msg); };
      if(g.shape === 'revolve') add('элементы заготовки недоступны для тела вращения (верх не плоский)');
      if(!(el.depth > 0)) add('глубина должна быть больше 0');
      if(el.kind === 'cut' && !el.through && el.depth > zH + EPS){
        add(`глубина ${fmt(el.depth)} мм больше высоты заготовки ${fmt(zH)} мм`);
      }
      if(el.shape === 'prism'){
        /* контур проверяется по габариту/пересечениям ниже */
      } else if(el.shape === 'box'){
        if(!(el.w > 0.1) || !(el.h > 0.1)) add('размеры бруска должны быть больше 0');
        const maxR = Math.min(el.w, el.h) / 2;
        if((el.r || 0) > maxR + EPS){
          /* как и у скругления заготовки: при расчёте ограничивается, УП не блокирует */
          warnings.push(`Элемент заготовки ${elementLabel(elements, ei)}: скругление R${fmt(el.r)} больше половины меньшей стороны — при расчёте ограничено до R${fmt(maxR)}`);
        }
      } else if(el.shape === 'cyl' && !(el.d > 0.1)){
        add('диаметр должен быть больше 0');
      }
      const fp = elementFootprint(el, 24);
      if(fp.some(p => stockInsideDist(g, p.x, p.y) < -EPS)) add('выходит за габарит заготовки');
      stockHoles.forEach((h, j) => {
        if(elementInsideDist(el, h.x, h.y) > -stockHoleMaxD(h) / 2 + EPS){
          add(`пересекается с готовым отверстием Г${j + 1}`);
        }
      });
      for(let k = 0; k < ei; k++){
        if(!elements[k].disabled && elementsOverlap(el, elements[k])) add(`пересекается с элементом ${elementLabel(elements, k)}`);
      }
      elementIssues[ei].forEach(msg => warnings.push(`Элемент заготовки ${elementLabel(elements, ei)}: ${msg}`));
    });

    const addBossIssues = (add, fp) => {
      elements.forEach((el, ei) => {
        if(el.kind !== 'boss' || el.disabled) return;
        if(polygonsOverlap(fp, elementFootprint(el, 24))){
          add(`задевает выступ заготовки ${elementLabel(elements, ei)} — уберите выступ или перенесите операцию`);
        }
      });
    };

    /* подкладки под заготовкой: важны зоны в плане (x, y, w, d), а не высота.
       Подсказываем заранее, если сквозная/на всю глубину операция идёт над подкладкой. */
    const fxP = s.fixture && s.fixture.onParallels !== false && Array.isArray(s.fixture.parallels) ? s.fixture.parallels : [];
    const parallelUnder = (x, y, r) => {
      for(let pi = 0; pi < fxP.length; pi++){
        const pz = fxP[pi];
        if(!pz) continue;
        const dx = Math.max(Math.abs(x - pz.x) - pz.w / 2, 0);
        const dy = Math.max(Math.abs(y - pz.y) - pz.d / 2, 0);
        if(Math.hypot(dx, dy) < r + 0.05 - 1e-6) return pi + 1;
      }
      return 0;
    };

    /* --- операции обработки --- */
    s.ops.forEach((op, i) => {
      const add = msg => { opIssues[i].push(msg); };
      const t = toolFor(op, s.tools);
      /* верх заготовки на момент этой операции с учётом ранее снятого торцеванием слоя */
      const topZ = tops.topBefore[i] != null ? tops.topBefore[i] : g.z1;
      const zHcur = Math.max(0, topZ - g.z0);
      if(op.s !== null && op.s !== undefined && !(op.s > 0)) add('Обороты S должны быть больше 0');
      if(op.f !== null && op.f !== undefined && !(op.f > 0)) add('Подача F должна быть больше 0');
      if(op.ap !== null && op.ap !== undefined && !(op.ap > 0)) add('Глубина за проход должна быть больше 0');
      if(op.passes !== null && op.passes !== undefined && !(op.passes >= 1)) add('Число проходов должно быть не меньше 1');

      if(op.type === 'hole' || op.type === 'thread'){
        const isThread = op.type === 'thread';
        const noun = isThread ? 'резьба' : 'отверстие';
        const Noun = isThread ? 'Резьба' : 'Отверстие';
        if(op.d <= 0) add(isThread ? 'Диаметр резьбы должен быть больше 0' : 'Диаметр отверстия должен быть больше 0');
        if(Math.abs(t.d - op.d) > 0.05){
          add(`Ø инструмента ${fmt(t.d)} мм не совпадает с Ø ${isThread ? 'резьбы' : 'отверстия'} ${fmt(op.d)} мм`);
        }
        const tpl = window.ZagTools.getToolType(t.subtype);
        if(!isThread && tpl && tpl.flags && tpl.flags.center){
          if(op.through) add('Центровочное сверло не для сквозных отверстий — выберите монолитное или корпусное сверло');
          else if(op.depth > 2 * op.d + EPS) add(`Центровочное сверло: глубина ${fmt(op.depth)} мм больше 2·Ø${fmt(op.d)} — только засверливание/центрование`);
        }
        if(!op.through){
          if(op.depth <= 0) add('Глубина должна быть больше 0');
          else if(op.depth > zHcur + EPS) add(`Глубина ${fmt(op.depth)} мм больше высоты заготовки ${fmt(zHcur)} мм (с учётом снятого слоя)`);
        }
        if(stockInsideDist(g, op.x, op.y) + EPS < op.d / 2){
          add(`${Noun} выходит за габарит заготовки`);
        }
        const opBot = op.through ? g.z0 : Math.max(g.z0, topZ - Math.max(0, op.depth));
        if(zHcur > EPS && (op.through || opBot <= g.z0 + 0.05)){
          const hitP = parallelUnder(op.x, op.y, Math.max(op.d, t.d) / 2);
          if(hitP) warnings.push(`Операция ${i + 1}: ${noun} на всю глубину над подкладкой №${hitP} — инструмент заденет подкладку, перенесите отверстие или подкладку`);
        }
        stockHoles.forEach((sh, j) => {
          const dist = Math.hypot(op.x - sh.x, op.y - sh.y);
          if(dist >= op.d / 2 + sh.d / 2 - EPS) return;
          const shBot = sh.through ? g.z0 : Math.max(g.z0, g.z1 - Math.max(0, sh.depth));
          if(isThread){
            /* резьба по готовому отверстию: оно должно быть отверстием под метчик (меньше номинала,
               но не меньше минимального диаметра под резьбу); глубина — не меньше глубины резьбы */
            const pitch = t.pitch > 0 ? t.pitch : 0;
            const pilotMin = op.d - 1.25 * pitch - 0.05;
            const pilot = dist < 0.6 && sh.d < op.d - EPS && sh.d >= pilotMin - EPS;
            if(pilot){
              if(shBot > opBot + EPS){
                add(`глубина готового отверстия Г${j + 1} недостаточна для резьбы глубиной ${fmt(op.through ? zHcur : op.depth)} мм`);
              }
              return;
            }
          }
          if(dist + op.d / 2 <= sh.d / 2 + EPS && opBot >= shBot - EPS){
            add(`${noun} уже есть в готовом отверстии Г${j + 1} — материал удалён`);
          } else {
            add(`пересекается с готовым отверстием Г${j + 1} в заготовке`);
          }
        });
        addBossIssues(add, circlePoints(op.x, op.y, Math.max(op.d, t.d) / 2, 24));
      } else if(op.type === 'pocket'){
        const halfMin = Math.min(op.w, op.h) / 2;
        const rr = effectivePocketRadius(op);
        if(g.shape === 'revolve') add('Карман недоступен для тела вращения (верх не плоский)');
        if(op.w <= 0 || op.h <= 0) add('Размеры кармана должны быть больше 0');
        if(op.r > halfMin + EPS){
          add(`Скругление R${fmt(op.r)} больше половины меньшей стороны (макс. R${fmt(halfMin)})`);
        }
        if(t.d > Math.min(op.w, op.h) + EPS){
          add(`Фреза Ø${fmt(t.d)} больше меньшей стороны кармана (${fmt(Math.min(op.w, op.h))})`);
        }
        if(rr + EPS < t.d / 2){
          const extra = Math.abs(rr - op.r) > EPS ? ` (эффективное R${fmt(rr)})` : '';
          add(`Скругление R${fmt(op.r)}${extra} меньше радиуса фрезы Ø${fmt(t.d)} — нужно R ≥ ${fmt(t.d / 2)}`);
        }
        if(op.depth <= 0) add('Глубина должна быть больше 0');
        else if(op.depth > zHcur + EPS) add(`Глубина ${fmt(op.depth)} мм больше высоты заготовки ${fmt(zHcur)} мм (с учётом снятого слоя)`);
        const pts = roundedRectPoints(op.x, op.y, op.w, op.h, rr, 64);
        if(pts.some(p => stockInsideDist(g, p.x, p.y) < -EPS)){
          add('Карман выходит за габарит заготовки');
        }
        stockHoles.forEach((sh, j) => {
          const sdf = roundRectSDF(sh.x, sh.y, op.x, op.y, op.w, op.h, rr);
          if(sdf <= sh.d / 2 + EPS){
            add(`пересекает готовое отверстие Г${j + 1} в заготовке`);
          }
        });
        addBossIssues(add, roundedRectPoints(op.x, op.y, op.w, op.h, rr, 12));
      } else if(op.type === 'face'){
        if(g.shape === 'revolve') add('Торцевание недоступно для тела вращения (верх не плоский)');
        if(!(op.depth > 0)) add('Глубина торцевания должна быть больше 0');
        else if(op.depth > zHcur + EPS) add(`Глубина ${fmt(op.depth)} мм больше высоты заготовки ${fmt(zHcur)} мм (с учётом снятого слоя)`);
        if(op.finish && op.finishAllowance >= op.depth - EPS){
          add('Припуск на чистовой проход должен быть меньше общей глубины');
        }
        if(!(t.d > 0.1)) add('Некорректный диаметр фрезы');
        if(elements.some(el => el.kind === 'boss')) add('торцевание всей верхней грани несовместимо с выступами заготовки — уберите выступы или обработайте грань иначе');
      } else if(op.type === 'slot'){
        if(g.shape === 'revolve') add('Паз недоступен для тела вращения (верх не плоский)');
        if(!(op.depth > 0)) add('Глубина паза должна быть больше 0');
        else if(op.depth > zHcur + EPS) add(`Глубина ${fmt(op.depth)} мм больше высоты заготовки ${fmt(zHcur)} мм (с учётом снятого слоя)`);
        if(op.y < g.y0 - EPS || op.y > g.y1 + EPS) add('Линия паза вне габарита заготовки по Y');
        if(stockInsideDist(g, g.cx, op.y) + EPS < t.d / 2) add('Паз выходит за габарит заготовки по ширине');
        addBossIssues(add, roundedRectPoints((g.x0 + g.x1) / 2, op.y, (g.x1 - g.x0) + 2 * t.d, t.d, 0, 1));
      } else if(op.type === 'chamfer_outer'){
        if(g.shape === 'revolve') add('Фаска наружного контура недоступна для тела вращения');
        if(!(op.depth > 0)) add('Глубина фаски должна быть больше 0');
        else if(op.depth > zHcur + EPS) add(`Глубина ${fmt(op.depth)} мм больше высоты заготовки ${fmt(zHcur)} мм (с учётом снятого слоя)`);
        elements.forEach((el, ei) => {
          if(el.kind !== 'boss') return;
          if(elementFootprint(el, 24).some(p => stockInsideDist(g, p.x, p.y) < t.d / 2 - EPS)){
            add(`задевает выступ заготовки ${elementLabel(elements, ei)} у наружного контура — уберите выступ или уменьшите фрезу`);
          }
        });
      } else if(op.type === 'chamfer_hole'){
        if(!(op.edgeD > 0.1)) add('Диаметр отверстия под фаску должен быть больше 0');
        if(!(op.depth > 0)) add('Глубина фаски должна быть больше 0');
        else if(op.depth > zHcur + EPS) add(`Глубина ${fmt(op.depth)} мм больше высоты заготовки ${fmt(zHcur)} мм (с учётом снятого слоя)`);
        if(stockInsideDist(g, op.x, op.y) + EPS < op.edgeD / 2) add('Отверстие под фаску выходит за габарит заготовки');
        if(op.edgeD - t.d < 1 - EPS) add(`Фреза Ø${fmt(t.d)} не помещается в отверстие Ø${fmt(op.edgeD)} для захода`);
        const chSrc = op.holeRef ? holeSourceInfo(s, op.holeRef, g, i) : null;
        if(op.holeRef && !chSrc) add('Источник отверстия не найден — выберите отверстие заново');
        else if(chSrc && chSrc.topAvail + EPS < op.depth){
          add(`Отверстие-источник глубиной ${fmt(chSrc.topAvail)} мм (верхний Ø${fmt(chSrc.topD)}) недостаточно для фаски ${fmt(op.depth)} мм`);
        }
        addBossIssues(add, circlePoints(op.x, op.y, op.edgeD / 2 + t.d / 2, 24));
      } else if(op.type === 'step'){
        if(op.holeRef && !holeSourceInfo(s, op.holeRef, g, i)) add('Источник отверстия не найден — выберите отверстие заново');
        if(!(op.pilotD > 0.1)) add('Диаметр исходного отверстия должен быть больше 0');
        if(!(op.stepD > 0.1)) add('Диаметр ступени должен быть больше 0');
        if(op.stepD <= op.pilotD + 0.1) add(`Ø ступени ${fmt(op.stepD)} должен быть больше Ø исходного отверстия ${fmt(op.pilotD)}`);
        if(!(op.depth > 0)) add('Глубина ступени должна быть больше 0');
        else if(op.depth > zHcur + EPS) add(`Глубина ступени ${fmt(op.depth)} мм больше высоты заготовки ${fmt(zHcur)} мм (с учётом снятого слоя)`);
        if(stockInsideDist(g, op.x, op.y) + EPS < op.stepD / 2) add('Ступень выходит за габарит заготовки');
        if(op.pilotD - t.d < 1 - EPS) add(`Фреза Ø${fmt(t.d)} не проходит в исходное отверстие Ø${fmt(op.pilotD)} — нужен зазор не меньше 1 мм`);
        if(t.d + 0.1 >= op.stepD) add(`Фреза Ø${fmt(t.d)} должна быть меньше Ø ступени ${fmt(op.stepD)}`);
        const src = holeSourceInfo(s, op.holeRef, g, i);
        if(src){
          if(src.kind === 'op' && src.opType !== 'hole') add('Ступень делается только по отверстию (не по резьбе)');
          else if(src.avail + EPS < op.depth) add(`Отверстие-источник глубиной ${fmt(src.avail)} мм недостаточно для ступени ${fmt(op.depth)} мм`);
        }
        addBossIssues(add, circlePoints(op.x, op.y, Math.max(op.stepD, op.pilotD) / 2, 24));
      } else if(op.type === 'edge_finish'){
        if(window.ZagFaceCore && window.ZagFaceCore.validateOp) window.ZagFaceCore.validateOp(op, s, g).forEach(add);
        else add('модуль граней не загружен');
      }
    });

    opIssues.forEach((arr, i) => {
      arr.forEach(msg => warnings.push(`Операция ${i + 1}: ${msg}`));
    });

    /* магазин ATC VMC1160 — 24 позиции: больше 24 разных инструментов в одной УП недопустимо */
    const toolKeys = new Set();
    s.ops.forEach(op => toolKeys.add(toolFor(op, s.tools).key));
    if(toolKeys.size > TOOL_TNO_MAX){
      warnings.push(`В программе ${toolKeys.size} разных инструментов, а магазин ATC VMC1160 — ${TOOL_TNO_MAX} позиции: номера T выше ${TOOL_TNO_MAX} недопустимы`);
    }

    /* если магазин уже заполняется — напоминаем, какие инструменты программы ещё не поставлены в ячейки */
    const magUsed = Array.isArray(s.magazine) ? s.magazine.filter(Boolean) : [];
    if(magUsed.length){
      const p = toolPlan(s);
      const inMag = new Set(magUsed);
      p.list.forEach(t => {
        if(!inMag.has(t.key)) warnings.push(`Инструмент T${t.tno} «${t.name}» не назначен в ячейку магазина`);
      });
    }

    return { warnings, opIssues, holeIssues, elementIssues };
  }

  /* ---------- итог ---------- */

  function summary(s, plan){
    if(!s || !s.stock) return 'Заготовка ещё не создана.';
    const g = geom(s);
    const st = s.stock;
    const p = plan || toolPlan(s);
    const stockHoles = Array.isArray(st.holes) ? st.holes : [];
    const out = [];

    if(st.shape === 'cyl'){
      out.push(`Заготовка: цилиндр Ø${fmt(st.dia)} × H${fmt(st.z)} мм`);
    } else if(st.shape === 'hex'){
      out.push(`Заготовка: шестигранник S${fmt(st.s)} (под ключ) × H${fmt(st.z)} мм`);
    } else if(st.shape === 'prism'){
      out.push(`Заготовка: вытяжка по эскизу (${st.points.length} точек) × H${fmt(st.z)} мм`);
    } else if(st.shape === 'revolve'){
      out.push(`Заготовка: вращение по эскизу вокруг оси ${g.axis.toUpperCase()} (${st.points.length} точек), R${fmt(g.Rmax)} мм, Z ±${fmt(g.Rmax)} мм`);
    } else {
      out.push(`Заготовка: ${fmt(st.x)} × ${fmt(st.y)} × ${fmt(st.z)} мм (прямоугольник${st.c > 0 ? `, C${fmt(st.c)}` : st.r > 0 ? `, R${fmt(st.r)}` : ''})`);
    }
    out.push(`Система координат: ${s.wcs}`);
    const labels = ORIGIN_LABELS[st.shape] || ORIGIN_LABELS.box;
    const zText = st.shape === 'revolve'
      ? 'Z=0 на оси вращения'
      : (s.origin.z === 'top' ? 'Z=0 сверху' : 'Z=0 снизу');
    out.push(`Ноль: ${labels[s.origin.xy] || s.origin.xy}; ${zText}`);
    out.push(`Габарит в ${s.wcs}: X ${fmt(g.x0)}…${fmt(g.x1)} | Y ${fmt(g.y0)}…${fmt(g.y1)} | Z ${fmt(g.z0)}…${fmt(g.z1)}${g.zMax > g.z1 + EPS ? ` (с выступами до Z${fmt(g.zMax)})` : ''}`);

    out.push('');
    if(stockHoles.length){
      out.push('Готовые отверстия в заготовке (уже есть):');
      stockHoles.forEach((h, i) => {
        const steps = Array.isArray(h.steps) ? h.steps : [];
        const stText = steps.length ? `  ступени: ${steps.map(st => `Ø${fmt(st.d)}×${fmt(st.depth)}`).join(', ')}` : '';
        out.push(`  Г${i + 1}. X ${fmt(h.x)}  Y ${fmt(h.y)}  Ø${fmt(h.d)}${stText}  ${h.through ? 'сквозное' : 'глуб. ' + fmt(h.depth)}`);
      });
    } else {
      out.push('Готовые отверстия в заготовке: нет');
    }

    const elements = Array.isArray(st.elements) ? st.elements : [];
    if(elements.length){
      out.push('');
      out.push('Элементы заготовки (выступы и вырезы):');
      elements.forEach((el, i) => {
        if(el.disabled) return;
        const dims = el.shape === 'prism' ? `${el.points.length} точек (контур)` : el.shape === 'cyl'
          ? `Ø${fmt(el.d)}`
          : `${fmt(el.w)}×${fmt(el.h)}${el.r > 0 ? ` R${fmt(el.r)}` : ''}`;
        if(el.kind === 'boss'){
          out.push(`  ${elementLabel(elements, i)}. Выступ: X ${fmt(el.x)}  Y ${fmt(el.y)}  ${dims}  высота ${fmt(el.depth)}`);
        } else {
          out.push(`  ${elementLabel(elements, i)}. Вырез: X ${fmt(el.x)}  Y ${fmt(el.y)}  ${dims}  ${el.through ? 'сквозной' : 'глуб. ' + fmt(el.depth)}`);
        }
      });
    }
    out.push('');
    const sideF = Array.isArray(st.sideFeatures) ? st.sideFeatures.filter(f => !f.disabled) : [];
    if(sideF.length){
      out.push('');
      out.push('Боковые элементы заготовки:');
      sideF.forEach((f, fi) => {
        const sn = { front: 'спереди', back: 'сзади', left: 'слева', right: 'справа' }[f.side] || f.side;
        const num = sideF.slice(0, fi + 1).filter(x => x.kind === f.kind).length;
        out.push(`  ${f.kind === 'boss' ? 'БВ' : 'БУ'}${num}. ${f.kind === 'boss' ? 'Выступ' : 'Вырез'} ${sn}: ${f.points.length} точек, ${f.kind === 'boss' ? 'высота ' + fmt(f.depth) : (f.through ? 'сквозной' : 'глуб. ' + fmt(f.depth))}`);
      });
    }
    out.push('Обработка:');
    if(p.list.length){
      out.push('  Инструмент:');
      p.list.forEach(t => {
        const meta = window.ZagTools.describeTool(t);
        out.push(`    T${t.tno}  ${t.name}${t.code ? ' (' + t.code + ')' : ''}${meta ? ' · ' + meta : ''} — операций: ${t.count}`);
      });
    } else {
      out.push('  Инструмент: не назначен');
    }
    out.push('');
    if(s.ops.length){
      out.push('  Операции:');
      s.ops.forEach((op, i) => {
        const t = toolFor(op, s.tools);
        const entry = p.map.get(t.key);
        const tno = entry ? entry.tno : '?';
        if(op.type === 'pocket'){
          const rr = effectivePocketRadius(op);
          out.push(`  ${i + 1}. Карман: X ${fmt(op.x)}  Y ${fmt(op.y)}  ${fmt(op.w)}×${fmt(op.h)}  R${fmt(rr)}  глуб. ${fmt(op.depth)}  [T${tno}]`);
        } else if(op.type === 'hole' || op.type === 'thread'){
          const verb = op.type === 'thread' ? 'Резьба' : 'Сверление';
          out.push(`  ${i + 1}. ${verb}: X ${fmt(op.x)}  Y ${fmt(op.y)}  Ø${fmt(op.d)}  ${op.through ? 'сквозное' : 'глуб. ' + fmt(op.depth)}  [T${tno}]`);
        } else if(op.type === 'face'){
          out.push(`  ${i + 1}. Торцевание: глуб. ${fmt(op.depth)}${op.finish ? ' + чистовой' : ''}  [T${tno}]`);
        } else if(op.type === 'slot'){
          out.push(`  ${i + 1}. Паз: Y ${fmt(op.y)}  глуб. ${fmt(op.depth)}  [T${tno}]`);
        } else if(op.type === 'chamfer_outer'){
          out.push(`  ${i + 1}. Фаска цилиндра: глуб. ${fmt(op.depth)}  [T${tno}]`);
        } else if(op.type === 'chamfer_hole'){
          const src = holeSourceInfo(s, op.holeRef, g);
          out.push(`  ${i + 1}. Фаска отверстия: X ${fmt(op.x)}  Y ${fmt(op.y)}  Ø${fmt(op.edgeD)}${src ? ' (' + src.label + ')' : ''}  глуб. ${fmt(op.depth)}  [T${tno}]`);
        } else if(op.type === 'step'){
          const src = holeSourceInfo(s, op.holeRef, g);
          out.push(`  ${i + 1}. Ступень отверстия: X ${fmt(op.x)}  Y ${fmt(op.y)}  Ø${fmt(op.pilotD)} → Ø${fmt(op.stepD)}${src ? ' (' + src.label + ')' : ''}  глуб. ${fmt(op.depth)}  [T${tno}]`);
        } else if(op.type === 'edge_finish'){
          out.push(`  ${i + 1}. ${window.ZagFaceCore && window.ZagFaceCore.opSummary ? window.ZagFaceCore.opSummary(op, s) : 'Обработка грани'}  [T${tno}]`);
        }
      });
    } else {
      out.push('  Операции: нет');
    }
    return out.join('\n');
  }
  window.ZagModel = {
    WCS_LIST, ORIGIN_LABELS,
    BOX_ORIGINS, CYL_ORIGINS, HEX_ORIGINS, PRISM_ORIGINS, REVOLVE_ORIGINS,
    MAX_COORD, TOOL_TNO_MAX, MAG_SLOTS,
    num, fmt, clamp,
    MACHINE_LIMIT_KEYS,
    emptyState, defaultState, newStock, stockFromSketch,
    normalize, normalizeStock, normalizeOp, normalizeStockHole, normalizeStockElement, normalizeTools, normalizeToolTno,
    normalizeMagazine, normalizeProgramNo, normalizeProgramName,
    geom, toolFor, toolPlan, toolByKey, magazinePlan, effectivePocketRadius,
    roundedRectPoints, circlePoints, hexPoints, stockInsideDist, stockPerimeterPoints,
    elementFootprint, elementInsideDist, elementBounds, elementLabel, elementsOverlap, polygonsOverlap,
    revolveProfile, revolveEnvelope, signedArea,
    stockHoleTopD, stockHoleMaxD, stockHoleInfoAt, stockHoleSectionsAt, opTopOffsets,
    holeSourceInfo, syncHoleRefs, normalizeHoleRef,
    validate, summary
  };
})();
