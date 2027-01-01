/* CAM: материалы, режимы, траектории, постпроцессор Fanuc 0i-MF Plus, проверка. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const T = window.ZagTools;

  const MACHINE = {
    xMin: -1100, xMax: 1100,
    yMin: -700, yMax: 700,
    zMin: -700, zMax: 700,
    sMax: 12000,
    fMax: 6000,
    clearance: 20,     /* Z выше верха прижимов/заготовки (безопасная высота) */
    xyMargin: 5,       /* запас входа/выхода в XY */
    rClearance: 2,     /* R-плоскость выше верха заготовки */
    breakthrough: 1,   /* перебег сквозного отверстия */
    rapidRate: 10000,  /* скорость быстрых ходов для оценки времени, мм/мин */
    tapRigid: false,   /* жёсткое нарезание: M29 S… перед G84 (по умолчанию выкл. — патрон с компенсацией) */
    powerKw: 11,       /* мощность шпинделя VMC1160 (11/15 кВт; проверка по 11 кВт) */
    powerEff: 0.8      /* КПД привода для оценки потребной мощности */
  };
  /* Марки материалов: стартовые ориентиры, проверять на станке.
     kc — удельная сила резания (Н/мм²) для оценки мощности. */
  const MATERIALS = [
    { id:'steel3',    name:'Ст3',                    vc:70,  fz:0.06, apFactor:0.35, faceAp:2.0, drillVc:22, drillFeedRev:0.10, tapVc:8,  kc:2000 },
    { id:'steel45',   name:'Ст45',                   vc:90,  fz:0.05, apFactor:0.30, faceAp:1.8, drillVc:22, drillFeedRev:0.09, tapVc:7,  kc:2200 },
    { id:'steel09g2s',name:'09Г2С',                  vc:75,  fz:0.055,apFactor:0.32, faceAp:1.8, drillVc:20, drillFeedRev:0.09, tapVc:7,  kc:2100 },
    { id:'steel40x',  name:'40Х',                    vc:85,  fz:0.05, apFactor:0.30, faceAp:1.8, drillVc:20, drillFeedRev:0.09, tapVc:7,  kc:2250 },
    { id:'steel20x',  name:'20Х',                    vc:95,  fz:0.055,apFactor:0.32, faceAp:2.0, drillVc:22, drillFeedRev:0.10, tapVc:8,  kc:2100 },
    { id:'ss304',     name:'12Х18Н10Т (AISI 304)',   vc:45,  fz:0.035,apFactor:0.22, faceAp:1.2, drillVc:12, drillFeedRev:0.06, tapVc:4,  kc:2700 },
    { id:'al6061',    name:'Алюминий 6061',          vc:250, fz:0.12, apFactor:0.60, faceAp:3.0, drillVc:70, drillFeedRev:0.15, tapVc:20, kc:800 },
    { id:'alad31',    name:'Алюминий АД31',          vc:300, fz:0.14, apFactor:0.65, faceAp:3.0, drillVc:80, drillFeedRev:0.16, tapVc:22, kc:700 },
    { id:'al7075',    name:'Алюминий 7075',          vc:200, fz:0.10, apFactor:0.50, faceAp:2.5, drillVc:60, drillFeedRev:0.14, tapVc:16, kc:800 },
    { id:'brassls59', name:'Латунь ЛС59',            vc:150, fz:0.09, apFactor:0.45, faceAp:2.5, drillVc:50, drillFeedRev:0.12, tapVc:12, kc:900 },
    { id:'plastic',   name:'Пластик',                vc:400, fz:0.15, apFactor:0.80, faceAp:4.0, drillVc:90, drillFeedRev:0.18, tapVc:30, kc:120 }
  ];
  const materialById = Object.fromEntries(MATERIALS.map(m => [m.id, m]));
  function getMaterial(id){ return materialById[id] || MATERIALS[0]; }
  const POSTS = [
    { id: 'fanuc-0i-mf', name: 'Fanuc 0i-MF Plus (post-spec)' }
  ];
  const OP_LABELS = {
    hole: 'Сверление', thread: 'Резьба', pocket: 'Карман', face: 'Торцевание',
    slot: 'Паз', chamfer_outer: 'Фаска цилиндра', chamfer_hole: 'Фаска отверстия',
    step: 'Ступень отверстия', edge_finish: 'Обработка грани'
  };
  const OP_ASCII = {
    hole: 'DRILL', thread: 'TAP', pocket: 'POCKET', face: 'FACE',
    slot: 'SLOT', chamfer_outer: 'CHAMFER_OUTER', chamfer_hole: 'CHAMFER_HOLE',
    step: 'STEP', edge_finish: 'EDGE_FINISH'
  };
  const r2 = v => Math.round(v * 100) / 100;
  const r3 = v => Math.round(v * 1000) / 1000;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rpmRound = v => Math.max(50, Math.round(v / 10) * 10);
  function fmt(v, n = 2){
    if(!isFinite(v)) return '0';
    const r = Math.round(v * Math.pow(10, n)) / Math.pow(10, n);
    return (Object.is(r, -0) ? 0 : r).toFixed(n);
  }
  /* ---------- лимиты станка (профиль из state.machine, иначе значения по умолчанию) ---------- */
  function machineOf(state){
    const out = Object.assign({}, MACHINE);
    const m = state && state.machine;
    if(m && typeof m === 'object'){
      M.MACHINE_LIMIT_KEYS.forEach(k => {
        const v = parseFloat(m[k]);
        if(!isFinite(v)) return;
        if(k === 'sMax' || k === 'fMax'){
          if(v > 0 && v <= 1000000) out[k] = v;
        } else if(k === 'powerKw'){
          if(v > 0 && v <= 1000) out[k] = v;
        } else if(Math.abs(v) <= M.MAX_COORD){
          out[k] = v;
        }
      });
    }
    out.tapRigid = !!(state && state.machine && state.machine.tapRigid === true);
    return out;
  }
  /* ---------- автоматические режимы ---------- */
  function autoParams(state, op){
    const mat = getMaterial(state.material);
    const mac = machineOf(state);
    const t = M.toolFor(op, state.tools);
    const tm = (T.TOOL_MATERIALS && (T.TOOL_MATERIALS[t.toolMat] || T.TOOL_MATERIALS.carbide)) ||
      { millVc:1, millFz:1, drillVc:1, drillFeed:1, tapVc:1 };
    const out = { s: 1000, f: 100, ap: 1, passes: 1, q: 1, note: '' };
    if(op.type === 'hole'){
      const n = rpmRound(1000 * mat.drillVc * tm.drillVc / (Math.PI * Math.max(0.1, op.d)));
      out.s = clamp(n, 100, mac.sMax);
      out.f = clamp(Math.round(out.s * mat.drillFeedRev * tm.drillFeed), 5, mac.fMax);
      out.q = Math.max(0.5, r2(Math.max(0.1, op.d) * 1.0));
      return out;
    }
    if(op.type === 'thread'){
      const n = rpmRound(1000 * mat.tapVc * tm.tapVc / (Math.PI * Math.max(0.1, op.d)));
      const nMax = t.pitch > 0 ? Math.min(mac.sMax, Math.floor(mac.fMax / t.pitch / 10) * 10) : mac.sMax;
      out.s = clamp(n, 50, Math.max(50, nMax));
      out.f = Math.round(out.s * (t.pitch || 0));
      out.note = t.pitch ? `F = S × шаг ${fmt(t.pitch, 2)}` : 'Шаг резьбы не задан — выберите метчик из каталога';
      return out;
    }
    /* фрезерные операции: скорость резания и подача на зуб зависят от материала инструмента */
    const n = rpmRound(1000 * mat.vc * tm.millVc / (Math.PI * Math.max(0.1, t.d)));
    out.s = clamp(n, 100, mac.sMax);
    const flutes = t.flutes || 4;
    const fz = mat.fz * tm.millFz * (op.type === 'slot' ? 0.75 : 1); /* полный паз — подачу на зуб снижаем */
    /* длинный вылет (тоньше инструмент относительно вылета): снижаем подачу и глубину */
    const stickout = Math.max(0, Number(t.stickout) || 0);
    const slend = t.d > 0 && stickout > 0 ? stickout / t.d : 0;
    const rigid = slend > 6 ? Math.max(0.75, 6 / slend) : 1;
    out.f = clamp(Math.round(out.s * fz * flutes * rigid), 5, mac.fMax);
    const cutLen = Number(t.cutLen) > 0 ? Number(t.cutLen) : null;
    if(op.type === 'face' && t.kind === 'facemill'){
      /* торцевая фреза: глубина за проход по пластинке и материалу (не по диаметру) */
      const faceAp = mat.faceAp != null ? mat.faceAp : 2;
      let apAuto = faceAp * (tm.millVc < 1 ? 0.7 : 1);
      if(cutLen != null) apAuto = Math.min(apAuto, Math.max(0.1, cutLen * 0.5));
      out.ap = Math.max(0.1, r2(apAuto * rigid));
    } else {
      let apAuto = mat.apFactor * t.d;
      /* не брать за проход больше длины режущей части (с запасом 10 %) */
      if(cutLen != null) apAuto = Math.min(apAuto, cutLen * 0.9);
      out.ap = Math.max(0.1, r2(apAuto * rigid));
    }

    if(op.type === 'pocket' || op.type === 'slot' || op.type === 'step'){
      const total = Math.max(0.1, op.depth);
      out.passes = Math.max(1, Math.ceil(total / out.ap));
      out.ap = Math.min(out.ap, total);
    } else if(op.type === 'face'){
      const rough = op.finish ? Math.max(0, op.depth - op.finishAllowance) : op.depth;
      out.passes = rough > 1e-6 ? Math.max(1, Math.ceil(rough / out.ap)) : 0;
      out.ap = rough > 1e-6 ? Math.min(out.ap, rough) : 0;
    }
    return out;
  }

  function effectiveParams(state, op){
    const auto = autoParams(state, op);
    const t = M.toolFor(op, state.tools);
    const s = op.s != null ? op.s : auto.s;
    let f;
    if(op.type === 'thread'){
      f = Math.round(s * (t.pitch || 0));
    } else {
      f = op.f != null ? op.f : auto.f;
    }
    const ap = op.ap != null ? op.ap : auto.ap;
    const passes = op.passes != null ? op.passes : auto.passes;
    return { auto, s, f, ap, passes, tool: t };
  }

  /* ---------- геометрия заготовки в плане ---------- */

  function stockOutline(g){
    if(g.shape === 'cyl') return { circle: { cx: g.cx, cy: g.cy, r: g.R }, pts: null };
    if(g.shape === 'box') return { circle: null, pts: M.stockPerimeterPoints(g) };
    if(g.shape === 'hex') return { circle: null, pts: M.hexPoints(g.cx, g.cy, g.S) };
    if(g.shape === 'prism') return { circle: null, pts: g.points.map(p => ({ x: p.x, y: p.y })) };
    return null;
  }

  function area(pts){
    let a = 0;
    for(let i = 0; i < pts.length; i++){
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }

  function fixtureInfo(state, g){
    return window.ZagFixture.fixtureInfo(state, g, MACHINE.clearance, MACHINE.breakthrough);
  }

  /* ---------- построение траекторий ---------- */

  function newOpResult(op, idx, state, g, fi, plan){
    const ep = effectiveParams(state, op);
    const t = ep.tool;
    const entry = plan.map.get(t.key);
    return {
      op, index: idx, type: op.type, label: OP_LABELS[op.type] || op.type,
      ascii: OP_ASCII[op.type] || 'OP',
      tool: t, tno: entry ? entry.tno : '?',
      s: ep.s, f: ep.f, ap: ep.ap, passes: ep.passes, auto: ep.auto,
      moves: [], cycle: null, segments: [], points: [],
      toolR: t.d / 2,
      errors: [], warnings: [], checkErrors: [], checkWarnings: [],
      moveCount: 0, stats: null, status: 'none'
    };
  }

  /* Типы отрезков для показа и прогона (как цвета ходов в NX). */
  const MOVE_KIND_LABELS = {
    rapid: 'быстрый ход', cut: 'резание', arc: 'дуга', plunge: 'врезание',
    lead: 'подвод/отвод', cycle: 'цикл'
  };

  function addSeg(res, a, b, rapid, kind, seq, f){
    if(!a || !b) return;
    res.segments.push({
      op: res.index, a, b, rapid: !!rapid,
      kind: kind || (rapid ? 'rapid' : 'cut'),
      seq: seq == null ? 0 : seq,
      f: f == null ? null : Math.round(f)
    });
  }

  function mvRapid(res, x, y, z){
    res.moves.push({ m: 'rapid', x: r3(x), y: r3(y), z: r3(z), kind: 'rapid' });
  }
  function mvCut(res, x, y, z, f, kind){
    res.moves.push({ m: 'cut', x: r3(x), y: r3(y), z: r3(z), f: Math.round(f), kind: kind || 'cut' });
  }
  function mvArc(res, dir, x, y, z, r, f){
    res.moves.push({ m: 'arc', dir, x: r3(x), y: r3(y), z: r3(z), r: r3(r), f: Math.round(f), kind: 'arc' });
  }

  /* Число сегментов дуги: стрелка хорды не больше ARC_TOL, чтобы проверки коллизий не врали на больших радиусах. */
  const ARC_TOL = 0.02;
  function arcSegmentCount(r, sweep){
    const rr = Math.max(1e-6, r);
    let step = rr > ARC_TOL ? 2 * Math.acos(Math.max(-1, Math.min(1, 1 - ARC_TOL / rr))) : Math.PI / 8;
    if(!(step > 1e-5)) step = Math.PI / 8;
    return Math.max(8, Math.min(3600, Math.ceil(Math.abs(sweep) / step)));
  }

  function runMoves(res, state, g, fi){
    let cur = null;
    let seq = 0;
    res.moves.forEach(m => {
      const to = { x: m.x, y: m.y, z: m.z };
      seq++;
      if(m.m === 'rapid' || m.m === 'cut'){
        if(cur) addSeg(res, cur, to, m.m === 'rapid', m.kind || (m.m === 'rapid' ? 'rapid' : 'cut'), seq, m.f);
      } else if(m.m === 'arc'){
        /* разбиваем дугу на сегменты для превью, прогона и проверки коллизий */
        if(cur){
          const cx0 = cur.x, cy0 = cur.y;
          /* для полуокружности R: центр на середине хорды + перпендикуляр */
          const mx = (cx0 + m.x) / 2, my = (cy0 + m.y) / 2;
          const dx = m.x - cx0, dy = m.y - cy0;
          const len = Math.hypot(dx, dy);
          const h = len > 1e-9 ? Math.sqrt(Math.max(0, m.r * m.r - (len / 2) * (len / 2))) : 0;
          const sign = m.dir === 'G3' ? -1 : 1;
          const ox = mx - dy / (len || 1) * h * sign;
          const oy = my + dx / (len || 1) * h * sign;
          const a0 = Math.atan2(cy0 - oy, cx0 - ox);
          let a1 = Math.atan2(m.y - oy, m.x - ox);
          if(m.dir === 'G2'){ while(a1 >= a0) a1 -= Math.PI * 2; }
          else { while(a1 <= a0) a1 += Math.PI * 2; }
          const n = arcSegmentCount(m.r, a1 - a0);
          let prev = cur;
          for(let k = 1; k <= n; k++){
            const a = a0 + (a1 - a0) * k / n;
            const pt = { x: ox + m.r * Math.cos(a), y: oy + m.r * Math.sin(a), z: m.z };
            addSeg(res, prev, pt, false, 'arc', seq, m.f);
            prev = pt;
          }
        }
      }
      cur = to;
    });
    res.moveCount = seq;
  }

  function genHole(res, state, g, fi){
    const op = res.op, f = res.f, s = res.s;
    const through = !!op.through;
    /* высота конуса сверла от полного диаметра до вершины (по углу при вершине и радиусу кончика) */
    const tipR = Math.max(0, Math.min(res.toolR, Number(res.tool.tipR) || 0));
    const tipAngle = Math.max(20, Math.min(180, Number(res.tool.tipAngle) || 118));
    const coneH = Math.max(0, (res.toolR - tipR) / Math.tan(tipAngle * Math.PI / 360));
    const mode = op.depthMode === 'tip' ? 'tip' : 'cyl';
    let zBottom;
    if(through){
      if(fi.breakthrough <= 0.05){
        res.errors.push('Сквозное отверстие: деталь на столе/без запаса под подкладками — перебег невозможен');
        zBottom = g.z0;
      } else {
        zBottom = g.z0 - fi.breakthrough;
      }
    } else if(mode === 'tip'){
      /* глубина по кончику: вершина сверла доходит до заданной глубины */
      zBottom = g.z1 - op.depth;
      if(op.depth <= coneH + 0.05 && coneH > 0.1){
        res.warnings.push(`Глубина ${M.fmt(op.depth)} мм (по кончику) меньше высоты конуса сверла ${M.fmt(coneH, 2)} мм — отверстие не выйдет на полный диаметр`);
      }
    } else {
      /* глубина по низу диаметра: цилиндрическая часть доходит до глубины, кончик уходит ниже на coneH */
      zBottom = g.z1 - op.depth - coneH;
    }
    if(!through && zBottom < g.z0 - 0.05){
      res.errors.push(`Глухое отверстие выходит за низ заготовки (с учётом кончика сверла) — уменьшите глубину или включите «Сквозное»`);
    }
    const rPlane = r3(g.z1 + MACHINE.rClearance);
    const totalDepth = g.z1 - zBottom;
    const q = op.ap != null ? op.ap : res.auto.q;
    const usePeck = totalDepth > Math.max(3 * op.d, 12) || (op.ap != null);
    const code = usePeck ? 'G83' : 'G81';
    res.cycle = {
      code, r: rPlane, z: r3(zBottom), q: usePeck ? r3(Math.max(0.2, Math.min(q, totalDepth))) : null,
      f: Math.round(f), pts: [{ x: r3(op.x), y: r3(op.y) }]
    };
    res.note = `${M.fmt(op.d)} мм, ${through ? 'сквозное' : 'глубина ' + M.fmt(op.depth) + (mode === 'tip' ? ' (по кончику)' : ' (по низу диаметра)')}`;
    /* превью и прогон: быстрый подвод сверху, затем цикл вниз */
    addSeg(res, { x: op.x, y: op.y, z: fi.safeZ }, { x: op.x, y: op.y, z: rPlane }, true, 'rapid', 1);
    addSeg(res, { x: op.x, y: op.y, z: rPlane }, { x: op.x, y: op.y, z: zBottom }, false, 'cycle', 2, res.cycle.f);
    res.points.push({ x: op.x, y: op.y, r: op.d / 2, op: res.index });
    res.moveCount = 2;
    res.s = s;
  }

  function genThread(res, state, g, fi){
    const op = res.op, t = res.tool;
    if(!(t.pitch > 0)){
      res.errors.push('Для резьбы нужен метчик из каталога (не задан шаг резьбы)');
      return;
    }
    if(!op.through){
      const zBottom = g.z1 - op.depth;
      res.cycle = { code: 'G84', r: r3(g.z1 + MACHINE.rClearance), z: r3(zBottom), q: null, f: Math.round(res.f), pts: [{ x: r3(op.x), y: r3(op.y) }] };
    } else {
      if(fi.breakthrough <= 0.05){
        res.errors.push('Сквозная резьба: нет запаса под заготовкой для выхода метчика');
      }
      const zBottom = g.z0 - fi.breakthrough;
      res.cycle = { code: 'G84', r: r3(g.z1 + MACHINE.rClearance), z: r3(zBottom), q: null, f: Math.round(res.f), pts: [{ x: r3(op.x), y: r3(op.y) }] };
    }
    res.note = `${M.fmt(op.d)} мм, шаг ${fmt(t.pitch, 2)}`;
    addSeg(res, { x: op.x, y: op.y, z: fi.safeZ }, { x: op.x, y: op.y, z: res.cycle.r }, true, 'rapid', 1);
    addSeg(res, { x: op.x, y: op.y, z: res.cycle.r }, { x: op.x, y: op.y, z: res.cycle.z }, false, 'cycle', 2, res.cycle.f);
    res.points.push({ x: op.x, y: op.y, r: op.d / 2, op: res.index });
    res.moveCount = 2;
  }

  function layerCount(depth, ap, passesOverride){
    if(passesOverride != null) return Math.max(1, Math.round(passesOverride));
    return Math.max(1, Math.ceil(depth / Math.max(0.05, ap)));
  }

  function genPocket(res, state, g, fi){
    const op = res.op, R = res.toolR, f = res.f, fPlunge = Math.max(5, Math.round(f * 0.3));
    if(op.w < 2 * R - 1e-6 || op.h < 2 * R - 1e-6){
      res.errors.push(`Фреза Ø${M.fmt(res.tool.d)} больше меньшей стороны кармана (${M.fmt(Math.min(op.w, op.h))})`);
      return;
    }
    const rr = M.effectivePocketRadius(op);
    const step = Math.max(0.5, R * 1.2);
    const layers = layerCount(op.depth, res.ap, op.passes);
    const stepZ = op.depth / layers;
    const zTop = g.z1;
    for(let li = 1; li <= layers; li++){
      const z = r3(zTop - Math.min(op.depth, li * stepZ));
      const loops = [];
      for(let k = 0; k < 50; k++){
        const inset = R + k * step;
        const hw = op.w / 2 - inset, hh = op.h / 2 - inset;
        /* размер ровно в диаметр фрезы даёт вырожденный контур (линия/точка) — его тоже режем */
        if(hw < -1e-6 || hh < -1e-6) break;
        loops.push(M.roundedRectPoints(op.x, op.y, 2 * hw, 2 * hh, Math.max(0, rr - inset), 4));
      }
      if(!loops.length) continue;
      /* изнутри наружу; каждый контур — по часовой стрелке (попутное фрезерование с M3) */
      loops.reverse();
      loops.forEach(loop => { if(M.signedArea(loop) > 0) loop.reverse(); });
      const first = loops[0][0];
      mvRapid(res, first.x, first.y, fi.safeZ);
      mvRapid(res, first.x, first.y, r3(zTop + MACHINE.rClearance));
      mvCut(res, first.x, first.y, z, fPlunge, 'plunge');
      loops.forEach((loop, lj) => {
        if(lj > 0) mvCut(res, loop[0].x, loop[0].y, z, f);
        for(let i = 1; i < loop.length; i++) mvCut(res, loop[i].x, loop[i].y, z, f);
        mvCut(res, loop[0].x, loop[0].y, z, f);
      });
      /* отвод строго вверх из последней точки (иначе на многоконтурном кармане был бы быстрый ход по XY внизу) */
      const endPt = loops[loops.length - 1][0];
      mvRapid(res, endPt.x, endPt.y, fi.safeZ);
    }
    res.note = `${M.fmt(op.w)}×${M.fmt(op.h)} R${M.fmt(rr)}, ${layers} прох.`;
    res.passesUsed = layers;
    if(!res.moves.some(m => m.m === 'cut')) res.errors.push('Карман: фреза не оставляет траектории — увеличьте карман или уменьшите диаметр фрезы');
    else res.warnings.push('Карман: врезание вертикальное с пониженной подачей (наклонное/спиральное — позже)');
  }

  function genFace(res, state, g, fi){
    window.ZagFacePath.gen(res, state, g, fi, { mvRapid, mvCut, mvArc, r3, MACHINE, layerCount, M });
  }

  function genSlot(res, state, g, fi){
    const op = res.op, R = res.toolR, f = res.f;
    const xStart = g.x0 - R - MACHINE.xyMargin;
    const xEnd = g.x1 + R + MACHINE.xyMargin;
    const y = op.y;
    const layers = layerCount(op.depth, res.ap, op.passes);
    const stepZ = op.depth / layers;
    const rPlane = r3(g.z1 + MACHINE.rClearance);
    const fPlunge = Math.max(5, Math.round(f * 0.3));
    for(let i = 1; i <= layers; i++){
      const z = r3(g.z1 - Math.min(op.depth, i * stepZ));
      mvRapid(res, xStart, y, fi.safeZ);
      mvRapid(res, xStart, y, rPlane);
      mvCut(res, xStart, y, z, fPlunge, 'plunge');
      mvCut(res, xEnd, y, z, f);
      mvRapid(res, xEnd, y, fi.safeZ);
    }
    res.note = `Y ${M.fmt(y)}, глубина ${M.fmt(op.depth)}, ${layers} прох.`;
    res.passesUsed = layers;
  }

  function genChamferOuter(res, state, g, fi){
    const op = res.op, R = res.toolR, f = res.f;
    const z = r3(g.z1 - op.depth);
    const rPlane = r3(g.z1 + MACHINE.rClearance);
    const fPlunge = Math.max(5, Math.round(f * 0.3));
    const out = stockOutline(g);
    if(!out){ res.errors.push('Не удалось построить наружный контур заготовки'); return; }
    if(out.circle){
      const c = out.circle;
      const r = c.r;
      const approachX = c.cx + r + R + MACHINE.xyMargin;
      mvRapid(res, approachX, c.cy, fi.safeZ);
      mvRapid(res, approachX, c.cy, rPlane);
      mvCut(res, approachX, c.cy, z, fPlunge, 'plunge');
      mvCut(res, c.cx + r, c.cy, z, f, 'lead');
      mvArc(res, 'G2', c.cx - r, c.cy, z, r, f);
      mvArc(res, 'G2', c.cx + r, c.cy, z, r, f);
      mvCut(res, approachX, c.cy, z, f, 'lead');
      mvRapid(res, approachX, c.cy, fi.safeZ);
    } else {
      let pts = out.pts.slice();
      if(area(pts) > 0) pts.reverse(); /* по часовой стрелке */
      const p0 = pts[0];
      const vx = p0.x - g.cx, vy = p0.y - g.cy;
      const vl = Math.hypot(vx, vy) || 1;
      /* отходим от контура, пока фреза целиком не окажется вне заготовки (важно для вогнутых контуров) */
      let dist = R + MACHINE.xyMargin;
      let apx = 0, apy = 0;
      for(let k = 0; k < 20; k++){
        apx = p0.x + vx / vl * dist;
        apy = p0.y + vy / vl * dist;
        if(M.stockInsideDist(g, apx, apy) < -(R + 0.5)) break;
        dist += Math.max(2 * R, 10);
      }
      if(M.stockInsideDist(g, apx, apy) >= -(R + 0.5)){
        res.errors.push('Не удалось найти безопасную точку подвода к наружной фаске');
        return;
      }
      for(let k = 1; k < 20; k++){
        const t = k / 20;
        if(M.stockInsideDist(g, apx + (p0.x - apx) * t, apy + (p0.y - apy) * t) > 0.2){
          res.errors.push('Подвод к наружной фаске проходит через заготовку — контур вогнутый, упростите его');
          return;
        }
      }
      mvRapid(res, apx, apy, fi.safeZ);
      mvRapid(res, apx, apy, rPlane);
      mvCut(res, apx, apy, z, fPlunge, 'plunge');
      mvCut(res, p0.x, p0.y, z, f, 'lead');
      for(let i = 1; i < pts.length; i++) mvCut(res, pts[i].x, pts[i].y, z, f);
      mvCut(res, p0.x, p0.y, z, f);
      mvRapid(res, p0.x, p0.y, fi.safeZ);
    }
    res.note = `глубина ${M.fmt(op.depth)}, по часовой`;
  }

  function genEdgeFinish(res, state, g, fi){
    const op = res.op, R = res.toolR, f = res.f;
    const built = window.ZagFaceCore && window.ZagFaceCore.camPasses ? window.ZagFaceCore.camPasses(state, g, op) : null;
    if(!built || built.error){ res.errors.push((built && built.error) || 'Не удалось построить траекторию по граням'); return; }
    const rPlane = r3(g.z1 + MACHINE.rClearance);
    const fPlunge = Math.max(5, Math.round(f * 0.3));
    built.passes.forEach(ps => {
      if(ps.hole){
        const h = ps.hole;
        const safeR = Math.max(0.1, h.r - R - 0.6);
        const sx = h.cx + safeR, sy = h.cy;
        mvRapid(res, sx, sy, fi.safeZ); mvRapid(res, sx, sy, rPlane);
        mvCut(res, sx, sy, ps.z, fPlunge, 'plunge');
        mvCut(res, h.cx + h.r, h.cy, ps.z, f, 'lead');
        mvArc(res, 'G2', h.cx - h.r, h.cy, ps.z, h.r, f);
        mvArc(res, 'G2', h.cx + h.r, h.cy, ps.z, h.r, f);
        mvCut(res, sx, sy, ps.z, f, 'lead');
        mvRapid(res, sx, sy, fi.safeZ);
        return;
      }
      const pts = ps.pts;
      if(!pts || pts.length < 3) return;
      const c = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
      const p0 = ps.start || pts[0];
      let vx = p0.x - c.x, vy = p0.y - c.y;
      const vl = Math.hypot(vx, vy) || 1;
      if(vl < 1e-6){ vx = 1; vy = 0; } else { vx /= vl; vy /= vl; }
      const lead = R + Math.max(1, MACHINE.xyMargin);
      const sgn = ps.inside ? -1 : 1;
      const lx = p0.x + vx * lead * sgn, ly = p0.y + vy * lead * sgn;
      mvRapid(res, lx, ly, fi.safeZ); mvRapid(res, lx, ly, rPlane);
      mvCut(res, lx, ly, ps.z, fPlunge, 'plunge');
      mvCut(res, p0.x, p0.y, ps.z, f, 'lead');
      if(ps.path && ps.path.length){
        /* скругление: на углах дуги G2/G3; фаска: только прямые ходы */
        ps.path.forEach(it => {
          if(it.type === 'arc') mvArc(res, it.dir, it.x, it.y, ps.z, it.r, f);
          else mvCut(res, it.x, it.y, ps.z, f);
        });
      } else {
        for(let i = 1; i < pts.length; i++) mvCut(res, pts[i].x, pts[i].y, ps.z, f);
        mvCut(res, p0.x, p0.y, ps.z, f);
      }
      mvRapid(res, p0.x, p0.y, fi.safeZ);
      mvRapid(res, lx, ly, fi.safeZ);
    });
    const what = op.kind === 'fillet' ? `скругление R${M.fmt(op.radius)}` : `фаска ${M.fmt(op.size)}×${M.fmt(op.angle)}°`;
    res.note = `${what}, граней: ${(op.faces || []).length}`;
  }

  /* Поиск отверстия-источника в готовых отверстиях заготовки и предыдущих операциях.
     opts.useTop — сравнивать с верхним диаметром (для фаски), иначе с основным Ø отверстия (для ступени).
     topZ — текущий верх заготовки (после ранее снятого торцеванием слоя), priorTops — верх до предыдущих операций.
     Возвращает кандидатов с доступной глубиной от текущего верха. */
  function findSourceHole(state, priorOps, x, y, d, g, opts, topZ, priorTops){
    const useTop = !!(opts && opts.useTop);
    const kinds = (opts && opts.opTypes) || ['hole', 'thread'];
    /* глубины готовых отверстий считаются от исходного верха заготовки, а не от уже срезанного торцеванием */
    const gOrig = M.geom(state);
    const zTop = topZ != null ? topZ : gOrig.z1;
    const stockHoles = Array.isArray(state.stock.holes) ? state.stock.holes : [];
    const cands = [];
    stockHoles.forEach((h, j) => {
      if(!h) return;
      const info = M.stockHoleInfoAt(h, gOrig, zTop);
      const hd = useTop ? info.topD : h.d;
      if(Math.hypot(h.x - x, h.y - y) < 0.6 && Math.abs(hd - d) < 0.6){
        const avail = useTop ? info.topAvail : info.avail;
        if(avail > 1e-6) cands.push({ kind: 'stock', index: j, avail });
      }
    });
    priorOps.forEach((o, i) => {
      if(!o || !kinds.includes(o.type)) return;
      if(Math.hypot(o.x - x, o.y - y) < 0.6 && Math.abs(o.d - d) < 0.6){
        const srcTop = priorTops && priorTops[i] != null ? priorTops[i] : gOrig.z1;
        const bottom = o.through ? gOrig.z0 : Math.max(gOrig.z0, srcTop - Math.max(0, Number(o.depth) || 0));
        const avail = Math.max(0, zTop - bottom);
        if(avail > 1e-6) cands.push({ kind: 'op', index: i, avail });
      }
    });
    return cands;
  }

  function genChamferHole(res, state, g, fi, priorOps, topZ, priorTops){
    const op = res.op, R = res.toolR, f = res.f;
    const eR = op.edgeD / 2;
    const z = r3(g.z1 - op.depth);
    if(eR - R < 0.5){
      res.errors.push('Фреза не помещается в отверстие для захода');
      return;
    }
    /* проверка существования отверстия: готовое (по верхнему Ø, с учётом ступеней) или предыдущая операция */
    const cands = findSourceHole(state, priorOps, op.x, op.y, op.edgeD, g, { useTop: true, opTypes: ['hole', 'thread'] }, topZ, priorTops);
    if(!cands.length){
      res.errors.push(`отверстие Ø${M.fmt(op.edgeD)} в (${M.fmt(op.x)}; ${M.fmt(op.y)}) не найдено среди готовых или предыдущих операций — заход фрезы врезался бы в материал`);
      return;
    }
    if(!cands.some(c => c.avail + 1e-6 >= op.depth)){
      const deep = Math.max(...cands.map(c => c.avail));
      res.errors.push(`отверстие-источник глубиной ${M.fmt(deep)} мм недостаточно для фаски ${M.fmt(op.depth)} мм`);
      return;
    }

    const safeR = eR - R - 0.6; /* точка внутри отверстия, инструмент не касается стенок */
    const pSafeX = op.x + safeR, pSafeY = op.y;
    const x0 = op.x + eR, y0 = op.y;
    const rPlane = r3(g.z1 + MACHINE.rClearance);
    const fPlunge = Math.max(5, Math.round(f * 0.3));
    mvRapid(res, pSafeX, pSafeY, fi.safeZ);
    mvRapid(res, pSafeX, pSafeY, rPlane);
    mvCut(res, pSafeX, pSafeY, z, fPlunge, 'plunge');
    mvCut(res, x0, y0, z, f, 'lead');
    mvArc(res, 'G2', op.x - eR, op.y, z, eR, f);
    mvArc(res, 'G2', x0, y0, z, eR, f);
    mvCut(res, pSafeX, pSafeY, z, f, 'lead');
    mvRapid(res, pSafeX, pSafeY, fi.safeZ);
    res.note = `X ${M.fmt(op.x)} Y ${M.fmt(op.y)} Ø${M.fmt(op.edgeD)}, глубина ${M.fmt(op.depth)}, по часовой`;
  }

  /* Внутренняя цилиндрическая ступень (расточка/цековка) в существующем отверстии:
     концевая фреза входит в исходное отверстие (в воздухе), затем концентрическими
     окружностями по часовой стрелке (попутно) расширяет отверстие до stepD на глубину depth. */
  function genStep(res, state, g, fi, priorOps, topZ, priorTops){
    const op = res.op, R = res.toolR, f = res.f, t = res.tool;
    const fPlunge = Math.max(5, Math.round(f * 0.3));
    if(op.stepD <= op.pilotD + 0.1){
      res.errors.push('Ø ступени должен быть больше Ø исходного отверстия');
      return;
    }
    if(op.pilotD - t.d < 1 - 1e-6){
      res.errors.push(`фреза Ø${M.fmt(t.d)} не проходит в исходное отверстие Ø${M.fmt(op.pilotD)}`);
      return;
    }
    const cands = findSourceHole(state, priorOps, op.x, op.y, op.pilotD, g, { useTop: false, opTypes: ['hole'] }, topZ, priorTops);
    if(!cands.length){
      res.errors.push(`исходное отверстие Ø${M.fmt(op.pilotD)} в (${M.fmt(op.x)}; ${M.fmt(op.y)}) не найдено среди готовых или предыдущих операций — ступень не из чего делать`);
      return;
    }
    if(!cands.some(c => c.avail + 1e-6 >= op.depth)){
      const deep = Math.max(...cands.map(c => c.avail));
      res.errors.push(`отверстие-источник глубиной ${M.fmt(deep)} мм недостаточно для ступени ${M.fmt(op.depth)} мм`);
      return;
    }
    const stepR = op.stepD / 2;
    const rMax = stepR - R;
    if(!(rMax > 0.05)){
      res.errors.push('фреза должна быть меньше диаметра ступени');
      return;
    }
    /* радиусы проходов: от стенки исходного отверстия наружу с шагом 1.2R, последний — на полный Ø ступени */
    const pilotR = op.pilotD / 2;
    const step = Math.max(0.5, R * 1.2);
    const radii = [];
    let rc = Math.max(0, pilotR - R);
    for(let k = 0; k < 200 && rc < rMax - 0.05; k++){
      radii.push(rc);
      rc += step;
    }
    radii.push(rMax);
    const layers = layerCount(op.depth, res.ap, op.passes);
    const stepZ = op.depth / layers;
    const rPlane = r3(g.z1 + MACHINE.rClearance);
    for(let li = 1; li <= layers; li++){
      const z = r3(g.z1 - Math.min(op.depth, li * stepZ));
      mvRapid(res, op.x, op.y, fi.safeZ);
      mvRapid(res, op.x, op.y, rPlane);
      /* врезание в центре исходного отверстия — фреза целиком в отверстии, в воздухе */
      mvCut(res, op.x, op.y, z, fPlunge, 'plunge');
      radii.forEach(r => {
        if(r < 0.05) return;
        mvCut(res, op.x + r, op.y, z, f);
        mvArc(res, 'G2', op.x - r, op.y, z, r, f);
        mvArc(res, 'G2', op.x + r, op.y, z, r, f);
      });
      mvRapid(res, op.x + rMax, op.y, fi.safeZ);
    }
    res.note = `Ø${M.fmt(op.pilotD)} → Ø${M.fmt(op.stepD)}, глубина ${M.fmt(op.depth)}, ${layers} прох.`;
    res.passesUsed = layers;
    res.points.push({ x: op.x, y: op.y, r: stepR, op: res.index });
  }

  /* ---------- проверка траекторий и пост ---------- */

  /* Оценка потребной мощности резания (кВт) по материалу и режимам: консервативно, для проверки. */
  function estimatePowerKw(res, state){
    const mat = getMaterial(state.material);
    const kc = mat.kc || 2000;
    const eff = MACHINE.powerEff || 0.8;
    const op = res.op;
    let pc = 0, label = '';
    if(res.type === 'hole' || res.type === 'thread'){
      const d = Math.max(0.1, op.d || res.tool.d);
      const n = Math.max(1, res.s || 1);
      const frev = Math.max(0, res.f || 0) / n;
      let torque = kc * d * d * frev / 8000; /* Н·м, оценка по объёму стружки */
      if(res.type === 'thread') torque *= 1.5;
      pc = torque * n / 9550;
      label = res.type === 'thread' ? 'резьба' : 'сверление';
    } else {
      const d = Math.max(0.1, res.tool.d);
      const depth = Math.max(0.01, Number(op.depth) || 0.01);
      let ap = Math.max(0.01, res.ap || 1);
      const layers = Math.max(1, res.passesUsed || Math.ceil(depth / Math.max(0.05, ap)));
      if(res.type === 'face'){
        const rough = op.finish ? Math.max(0, depth - (op.finishAllowance || 0)) : depth;
        if(op.finish){
          const rl = Math.max(1, layers - 1);
          ap = rl > 0 ? Math.max(0.01, rough / rl) : 0.01;
        } else {
          ap = Math.max(0.01, rough / layers);
        }
      } else if(res.type === 'pocket' || res.type === 'slot' || res.type === 'step'){
        ap = Math.max(0.01, Math.min(depth, depth / layers));
      } else {
        ap = depth;
      }
      const ae = d; /* консервативно: полная ширина фрезы */
      pc = kc * ap * ae * Math.max(0, res.f || 0) / 60e6;
      label = 'фрезеровка';
    }
    return { powerKw: pc / eff, cutKw: pc, label, kc };
  }

  function checkResults(state, g, fi, results, errors, warnings){
    const seen = new Set();
    const addErr = msg => { if(!seen.has(msg)){ seen.add(msg); errors.push(msg); } };
    const addWarn = msg => { if(!seen.has(msg)){ seen.add(msg); warnings.push(msg); } };
    const mac = machineOf(state);
    const hitsRect = (p, c, R) => {
      const dx = Math.max(Math.abs(p.x - c.x) - c.w / 2, 0);
      const dy = Math.max(Math.abs(p.y - c.y) - c.d / 2, 0);
      return Math.hypot(dx, dy) < R + 0.05 - 1e-6;
    };

    results.forEach(res => {
      const n = res.index + 1;
      const pushErr = msg => {
        if(!res.checkErrors.includes(msg)) res.checkErrors.push(msg);
        addErr(`Операция ${n}: ${msg}`);
      };
      const pushWarn = msg => {
        if(!res.checkWarnings.includes(msg)) res.checkWarnings.push(msg);
        addWarn(`Операция ${n}: ${msg}`);
      };
      res.errors.forEach(pushErr);
      res.warnings.forEach(pushWarn);
      if(!(res.s > 0)) pushErr('S должна быть больше 0');
      if(!(res.f > 0)) pushErr('F должна быть больше 0');
      if(res.s > mac.sMax + 1e-6) pushErr(`S ${Math.round(res.s)} выше максимума ${mac.sMax}`);
      if(res.f > mac.fMax + 1e-6) pushErr(`F ${Math.round(res.f)} выше максимума ${mac.fMax}`);

      /* длина режущей части и длинный вылет (фрезерные операции) */
      const toolInfo = res.tool || {};
      const toolD = Math.max(0.1, Number(toolInfo.d) || 0.1);
      const stickLen = Math.max(0, Number(toolInfo.stickout) || 0);
      const slend = stickLen / toolD;
      const isMillOp = ['pocket', 'slot', 'face', 'step', 'chamfer_outer', 'chamfer_hole'].includes(res.type);
      if(isMillOp && slend > 6.01){
        pushWarn(`длинный вылет ${fmt(stickLen)} мм (${fmt(slend, 1)} Ø) — подача и глубина автоматически снижены; при ручных режимах уменьшите их`);
      }
      const cutLen = Number(toolInfo.cutLen) > 0 ? Number(toolInfo.cutLen) : null;
      if(isMillOp && cutLen != null){
        const op = res.op;
        let layerThk = 0;
        if(res.type === 'face'){
          const rough = op.finish ? Math.max(0, op.depth - (op.finishAllowance || 0)) : op.depth;
          const layers = Math.max(1, res.passesUsed || res.passes || 1);
          const nRough = op.finish ? Math.max(0, layers - 1) : layers;
          layerThk = Math.max(nRough > 0 ? rough / nRough : 0, op.finish ? Math.min(op.finishAllowance || 0, op.depth) : 0);
        } else if(res.type === 'pocket' || res.type === 'slot' || res.type === 'step'){
          layerThk = op.depth / Math.max(1, res.passesUsed || res.passes || 1);
        } else {
          layerThk = op.depth;
        }
        if(op.ap != null && op.ap > cutLen + 1e-6){
          pushErr(`заданная глубина за проход ${fmt(op.ap, 2)} мм больше длины режущей части инструмента ${fmt(cutLen, 2)} мм — уменьшите глубину за проход или возьмите инструмент с большей длиной режущей части`);
        }
        if(layerThk > cutLen + 1e-6){
          pushErr(`глубина за проход ${fmt(layerThk, 2)} мм больше длины режущей части инструмента ${fmt(cutLen, 2)} мм — уменьшите глубину за проход или возьмите инструмент с большей длиной режущей части`);
        }
        if((res.type === 'pocket' || res.type === 'slot' || res.type === 'step') && op.depth > cutLen + 1e-6){
          pushErr(`общая глубина ${fmt(op.depth, 2)} мм больше длины режущей части инструмента ${fmt(cutLen, 2)} мм — хвостовик будет тереться о стенки; нужен инструмент с большей длиной режущей части`);
        }
      }

      /* проверка мощности шпинделя */
      if(res.segments.length){
        const est = estimatePowerKw(res, state);
        res.powerKw = Math.round(est.powerKw * 100) / 100;
        const pLimit = mac.powerKw > 0 ? mac.powerKw : MACHINE.powerKw;
        if(est.powerKw > pLimit + 1e-6){
          pushErr(`расчётная мощность резания ${fmt(est.powerKw, 2)} кВт (${est.label}) выше мощности шпинделя ${fmt(pLimit, 2)} кВт — уменьшите глубину/подачу или выберите меньшую фрезу`);
        } else if(est.powerKw > pLimit * 0.85){
          pushWarn(`расчётная мощность резания ${fmt(est.powerKw, 2)} кВт (${est.label}) близка к мощности шпинделя ${fmt(pLimit, 2)} кВт — проверьте нагрузку и при необходимости уменьшите режим`);
        }
      }

      const testLimits = p => {
        if(p.x < mac.xMin - 1e-6 || p.x > mac.xMax + 1e-6 ||
           p.y < mac.yMin - 1e-6 || p.y > mac.yMax + 1e-6 ||
           p.z < mac.zMin - 1e-6 || p.z > mac.zMax + 1e-6){
          pushErr(`выход за лимиты ходов (${fmt(p.x, 2)}; ${fmt(p.y, 2)}; ${fmt(p.z, 2)})`);
        }
        if(p.z < fi.tableZ + 0.1 - 1e-6){
          if(fi.vise) pushErr(`инструмент ниже платформы тисков (Z ${fmt(p.z, 2)} < ${fmt(fi.tableZ, 2)}) — проверьте зазор под деталью`);
          else pushErr(`инструмент ниже стола/подкладок (Z ${fmt(p.z, 2)} < ${fmt(fi.tableZ, 2)})`);
        }
      };
      const testClamps = (a, b) => {
        fi.clamps.forEach((c, ci) => {
          if(Math.min(a.z, b.z) >= c.zTop - 0.01) return; /* весь отрезок выше верха прижима */
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const steps = Math.max(1, Math.min(200, Math.ceil(len / 0.5)));
          for(let k = 0; k <= steps; k++){
            const t = k / steps;
            const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
            if(p.z < c.zTop - 0.01 && hitsRect(p, c, res.toolR)){
              pushErr(`инструмент задевает прижим/оснастку №${ci + 1}`);
              break;
            }
          }
        });
      };

      const testVise = (a, b) => {
        const msg = window.ZagFixture.testViseSegment(fi, a, b, res.toolR, res.tool.d);
        if(msg) pushErr(msg);
      };

      /* державка/цанга/шпиндель: цилиндр радиуса holderD/2 от верха фрезы (z + вылет) и выше */
      const stick = Math.max(0.5, Number(res.tool.stickout) || 50);
      const holderR = Math.max(0.1, (Number(res.tool.holderD) || res.tool.d * 2) / 2);
      const holderLen = Math.max(0, Number(res.tool.holderLen) || 0);
      const hasHolder = holderLen > 0.01;
      const stockTop = res.topZ != null ? res.topZ : g.z1;
      const bosses = (g.bosses || []).map(be => ({ be, bi: g.elements ? g.elements.indexOf(be) : 0, top: g.z1 + be.depth }));
      let holderMaxTop = stockTop;
      fi.clamps.forEach(c => { if(c.zTop > holderMaxTop) holderMaxTop = c.zTop; });
      bosses.forEach(o => { if(o.top > holderMaxTop) holderMaxTop = o.top; });
      if(fi.vise && fi.vise.jawTop > holderMaxTop) holderMaxTop = fi.vise.jawTop;
      const reportedHolderClamp = new Set(), reportedHolderBoss = new Set(), reportedHolderParallel = new Set();
      const reportedHolderVise = new Set();
      let reportedHolderStock = false;
      const testHolder = (a, b) => {
        if(!hasHolder) return;
        if(Math.min(a.z, b.z) + stick >= holderMaxTop - 0.01) return;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const steps = Math.max(1, Math.min(200, Math.ceil(len / 0.75)));
        for(let k = 0; k <= steps; k++){
          const t = k / steps;
          const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
          const hb = p.z + stick; /* низ державки/цанги */
          if(hb < stockTop - 0.01 && !reportedHolderStock &&
             M.stockInsideDist(g, p.x, p.y) > -holderR + 0.05){
            reportedHolderStock = true;
            pushErr(`державка/шпиндель Ø${fmt(holderR * 2)} задевает заготовку (верх Z ${fmt(stockTop, 2)}) — не хватает вылета инструмента (${fmt(stick)} мм); увеличьте вылет или смените державку`);
          }
          fi.clamps.forEach((c, ci) => {
            if(reportedHolderClamp.has(ci)) return;
            if(hb < c.zTop - 0.01 && hitsRect(p, c, holderR)){
              reportedHolderClamp.add(ci);
              pushErr(`державка/шпиндель Ø${fmt(holderR * 2)} задевает прижим/оснастку №${ci + 1} — увеличьте вылет инструмента (${fmt(stick)} мм) или отодвиньте прижим`);
            }
          });
          bosses.forEach(o => {
            if(reportedHolderBoss.has(o.bi)) return;
            if(hb < o.top - 0.01 && M.elementInsideDist(o.be, p.x, p.y) > -holderR + 0.05){
              reportedHolderBoss.add(o.bi);
              pushErr(`державка/шпиндель Ø${fmt(holderR * 2)} задевает выступ заготовки ${M.elementLabel(g.elements, o.bi)} — увеличьте вылет инструмента (${fmt(stick)} мм) или уберите выступ`);
            }
          });
          fi.parallels.forEach((pl, pi) => {
            if(reportedHolderParallel.has(pi)) return;
            if(hb < g.z0 - 0.01 && hitsRect(p, pl, holderR)){
              reportedHolderParallel.add(pi);
              pushErr(`державка/шпиндель Ø${fmt(holderR * 2)} задевает подкладку №${pi + 1} — увеличьте вылет инструмента (${fmt(stick)} мм) или сдвиньте подкладку`);
            }
          });
          window.ZagFixture.holderViseHits(fi, p, hb, holderR, stick, reportedHolderVise).forEach(pushErr);
        }
      };

      /* подкладки под деталью: прямоугольные зоны в плане; резание на дне/ниже дна заготовки по ним запрещено */
      const reportedParallel = new Set();
      const testParallels = (a, b) => {
        if(!fi.parallels.length) return;
        if(Math.min(a.z, b.z) > g.z0 + 0.05) return;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const steps = Math.max(1, Math.min(400, Math.ceil(len / 0.5)));
        for(let k = 0; k <= steps; k++){
          const t = k / steps;
          const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
          if(p.z > g.z0 + 0.05) continue;
          for(let pi = 0; pi < fi.parallels.length; pi++){
            if(reportedParallel.has(pi)) continue;
            if(hitsRect(p, fi.parallels[pi], res.toolR)){
              reportedParallel.add(pi);
              pushErr(`инструмент задевает подкладку №${pi + 1} под заготовкой (Z ${fmt(p.z, 2)} ≤ дна ${fmt(g.z0, 2)}) — перенесите отверстие/операцию или уберите подкладку из этой зоны`);
            }
          }
        }
      };

      res.segments.forEach(seg => {
        testLimits(seg.a);
        testLimits(seg.b);
        if(seg.rapid && (Math.abs(seg.a.x - seg.b.x) > 1e-6 || Math.abs(seg.a.y - seg.b.y) > 1e-6)){
          if(Math.min(seg.a.z, seg.b.z) < fi.safeZ - 1e-6){
            pushErr(`быстрый ход по XY ниже безопасной высоты Z${fmt(fi.safeZ, 2)}`);
          }
        }
        testClamps(seg.a, seg.b);
        testVise(seg.a, seg.b);
        testHolder(seg.a, seg.b);
        testParallels(seg.a, seg.b);
      });
    });
  }

  /* ASCII-комментарии для Fanuc (кириллица транслитерируется; скобки и служебные символы вычищаются). */
  const RU_TO_LAT = {
    А:'A', Б:'B', В:'V', Г:'G', Д:'D', Е:'E', Ё:'E', Ж:'ZH', З:'Z', И:'I', Й:'J',
    К:'K', Л:'L', М:'M', Н:'N', О:'O', П:'P', Р:'R', С:'S', Т:'T', У:'U', Ф:'F',
    Х:'H', Ц:'C', Ч:'CH', Ш:'SH', Щ:'SCH', Ъ:'', Ы:'Y', Ь:'', Э:'E', Ю:'YU', Я:'YA'
  };
  function commentAscii(s){
    return String(s == null ? '' : s).toUpperCase()
      .split('').map(ch => (RU_TO_LAT[ch] !== undefined ? RU_TO_LAT[ch] : ch)).join('')
      .replace(/[^A-Z0-9 ._\-+\/]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  /* Строки комментария с переносом по словам; каждая строка в скобках — не длиннее 40 знаков. */
  function commentWrap(prefix, items, maxInner){
    const width = maxInner || 38;
    const head = commentAscii(prefix);
    const lines = [];
    let cur = '';
    const flush = () => {
      if(!cur) return;
      lines.push((head + ' ' + cur).slice(0, width).trim());
      cur = '';
    };
    (items || []).forEach(raw => {
      const it = commentAscii(raw);
      if(!it) return;
      if(!cur){ cur = it; return; }
      if((head.length + 1 + cur.length + 2 + it.length) <= width) cur += '; ' + it;
      else { flush(); cur = it; }
    });
    flush();
    if(!lines.length && head) lines.push(head.slice(0, width));
    return lines;
  }

  function postFanuc(state, results, g, fi, errors, warnings){
    const lines = [];
    const out = s => lines.push(s);
    const nc = (v) => fmt(v, 3);
    const fFmt = (v) => fmt(v, 1);
    const comment = s => out(`(${s.replace(/[()]/g, ' ').toUpperCase()})`);
    const wcs = state.wcs || 'G54';

    /* шапка: имя программы для стойки (O-номер + комментарий) и краткое содержание */
    const progNo = String(Math.max(1, Math.min(9999, Math.round(Number(state.programNo) || 1)))).padStart(4, '0');
    const progName = commentAscii(state.programName || 'ZAGOTOVKA 3D').slice(0, 32) || 'ZAGOTOVKA 3D';
    const mag = Array.isArray(state.magazine) ? state.magazine : [];
    const opItems = [], toolItems = [], seenTools = new Set();
    results.forEach(res => {
      opItems.push(`${res.index + 1} ${res.ascii} T${res.tno}`);
      if(!seenTools.has(res.tool.key)){
        seenTools.add(res.tool.key);
        const slotIdx = mag.indexOf(res.tool.key);
        const slot = slotIdx >= 0 ? `/S${slotIdx + 1}` : '';
        toolItems.push(`T${res.tno}${slot} ${T.toolAscii(res.tool.kind)} D${fmt(res.tool.d, 2)}`);
      }
    });
    let minZ = Infinity;
    results.forEach(res => res.segments.forEach(seg => {
      if(seg.a.z < minZ) minZ = seg.a.z;
      if(seg.b.z < minZ) minZ = seg.b.z;
    }));
    if(!isFinite(minZ)) minZ = fi.safeZ;

    out('%');
    out(`O${progNo} (${progName})`);
    out(`(FANUC 0I-MF PLUS WCS ${commentAscii(wcs)} MM/MIN)`);
    const opsLines = opItems.length ? commentWrap('OPS', opItems) : ['OPS NONE'];
    const toolsLines = toolItems.length ? commentWrap('TOOLS', toolItems) : ['TOOLS NONE'];
    opsLines.forEach(l => out(`(${l})`));
    toolsLines.forEach(l => out(`(${l})`));
    out(`(MIN Z ${fmt(minZ, 3)})`);
    out('G21 G17 G40 G49 G80 G90 G94');
    out('G91 G28 Z0');
    out('G91 G28 X0 Y0');
    out('G90');

    let currentToolKey = null, currentS = null;
    let firstTool = true;
    let curX = null, curY = null, curZ = null, curF = null;

    const coordChange = (name, val, cur) => {
      if(cur === null || Math.abs(val - cur) > 0.0005) return { text: name + nc(val), val };
      return { text: '', val: cur };
    };

    results.forEach((res, ri) => {
      const toolKey = res.tool.key;
      const needToolChange = ri === 0 || toolKey !== currentToolKey;

      if(needToolChange){
        if(!firstTool){
          out('M9');
          out('M5');
          out('G91 G28 Z0');
          out('G90');
          out('G49');
        }
        comment(`OP ${res.index + 1} ${res.ascii} D${fmt(res.tool.d, 2)}`);
        out(`T${res.tno} M6`);
        out(`S${Math.round(res.s)} M3`);
        out(`${wcs} G0 X0.000 Y0.000`);
        out(`G43 H${res.tno} Z${nc(fi.safeZ)} M8`);
        currentToolKey = toolKey;
        currentS = Math.round(res.s);
        curX = 0; curY = 0; curZ = fi.safeZ; curF = null;
        firstTool = false;
      } else {
        comment(`OP ${res.index + 1} ${res.ascii} D${fmt(res.tool.d, 2)}`);
        if(Math.round(res.s) !== currentS){
          out(`S${Math.round(res.s)} M3`);
          currentS = Math.round(res.s);
        }
      }

      if(res.cycle){
        const c = res.cycle;
        const p0 = c.pts[0];
        /* M29 — только если в профиле станка включено жёсткое нарезание; по умолчанию G84 с патроном-компенсатором */
        if(c.code === 'G84' && state.machine && state.machine.tapRigid === true){
          out(`M29 S${Math.round(res.s)}`);
        }
        let block;
        if(c.code === 'G83'){
          block = `G98 G83 X${nc(p0.x)} Y${nc(p0.y)} Z${nc(c.z)} R${nc(c.r)} Q${nc(c.q)} F${fFmt(c.f)}`;
        } else {
          block = `G98 ${c.code} X${nc(p0.x)} Y${nc(p0.y)} Z${nc(c.z)} R${nc(c.r)} F${fFmt(c.f)}`;
        }
        out(block);
        for(let i = 1; i < c.pts.length; i++){
          out(`X${nc(c.pts[i].x)} Y${nc(c.pts[i].y)}`);
        }
        out('G80');
        out(`G0 Z${nc(fi.safeZ)}`);
        const lastPt = c.pts[c.pts.length - 1];
        curX = lastPt.x; curY = lastPt.y; curZ = fi.safeZ; curF = c.f;
        return;
      }

      res.moves.forEach(m => {
        if(m.m === 'rapid'){
          const w = [];
          let x = coordChange('X', m.x, curX); if(x.text) w.push(x.text); curX = x.val;
          let y = coordChange('Y', m.y, curY); if(y.text) w.push(y.text); curY = y.val;
          let z = coordChange('Z', m.z, curZ); if(z.text) w.push(z.text); curZ = z.val;
          if(w.length) out('G0 ' + w.join(' '));
        } else if(m.m === 'cut'){
          const w = [];
          let x = coordChange('X', m.x, curX); if(x.text) w.push(x.text); curX = x.val;
          let y = coordChange('Y', m.y, curY); if(y.text) w.push(y.text); curY = y.val;
          let z = coordChange('Z', m.z, curZ); if(z.text) w.push(z.text); curZ = z.val;
          if(curF === null || Math.abs(m.f - curF) > 0.05){
            w.push('F' + fFmt(m.f));
            curF = m.f;
          }
          if(w.length) out('G1 ' + w.join(' '));
        } else if(m.m === 'arc'){
          const w = ['X' + nc(m.x), 'Y' + nc(m.y)];
          curX = m.x; curY = m.y;
          if(curZ === null || Math.abs(m.z - curZ) > 0.0005){ w.push('Z' + nc(m.z)); curZ = m.z; }
          w.push('R' + nc(m.r));
          if(curF === null || Math.abs(m.f - curF) > 0.05){
            w.push('F' + fFmt(m.f));
            curF = m.f;
          }
          out(`${m.dir} ${w.join(' ')}`);
        }
      });
    });

    out('M9');
    out('M5');
    out('G91 G28 Z0');
    out('G91 G28 X0 Y0');
    out('G90');
    out('M30');
    out('%');
    return lines.join('\n') + '\n';
  }

  /* ---------- статистика операции (для карты инструмента и прогона) ---------- */

  function computeResStats(res){
    let cutLen = 0, rapidLen = 0, cutTime = 0, rapidTime = 0;
    res.segments.forEach(seg => {
      const len = Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y, seg.b.z - seg.a.z);
      if(!(len > 1e-9)) return;
      if(seg.kind === 'rapid'){
        rapidLen += len;
        rapidTime += len / MACHINE.rapidRate;
      } else {
        cutLen += len;
        const f = seg.f > 0 ? seg.f : (res.f > 0 ? res.f : 100);
        cutTime += len / f;
      }
    });
    res.stats = {
      cutLen: r3(cutLen), rapidLen: r3(rapidLen), length: r3(cutLen + rapidLen),
      cutTime: Math.round(cutTime * 100) / 100,
      rapidTime: Math.round(rapidTime * 100) / 100,
      time: Math.round((cutTime + rapidTime) * 100) / 100
    };
  }

  /* ---------- главная функция ---------- */

  function generate(state, postId){
    const errors = [], warnings = [];
    if(!state || !state.stock){
      return {
        ok: false, errors: ['Заготовка не создана'], warnings, code: '', preview: { segments: [], points: [] }, results: [],
        stats: { ops: 0, segments: 0, length: 0, cutting: 0, rapid: 0, cutTime: 0, rapidTime: 0, time: 0, tools: 0, toolLoads: 0, toolChanges: 0 }
      };
    }
    if(typeof M.syncHoleRefs === 'function') M.syncHoleRefs(state);
    const g = M.geom(state);
    const fi = fixtureInfo(state, g);
    const tops = M.opTopOffsets(state);
    const plan = M.toolPlan(state);
    const results = [];
    const val = M.validate(state);
    if(plan.list.length > M.TOOL_TNO_MAX){
      errors.push(`В программе ${plan.list.length} разных инструментов — магазин ATC VMC1160 на ${M.TOOL_TNO_MAX} позиций; номера T выше ${M.TOOL_TNO_MAX} недопустимы`);
    }
    /* ошибки геометрии заготовки (пересечения/габарит отверстий и элементов) тоже блокируют УП */
    const stockIssues = [];
    (val.holeIssues || []).forEach((arr, j) => arr.forEach(msg => stockIssues.push(`Готовое отверстие Г${j + 1}: ${msg}`)));
    (val.elementIssues || []).forEach((arr, j) => arr.forEach(msg => stockIssues.push(`Элемент заготовки ${M.elementLabel(state.stock.elements || [], j)}: ${msg}`)));
    const stockIssueSet = new Set(stockIssues);
    val.warnings.forEach(w => {
      const pairOverlap = /^Готовые отверстия Г\d+ и Г\d+ пересекаются$/.test(w);
      if(pairOverlap){
        if(!stockIssueSet.has(w)){ stockIssues.push(w); stockIssueSet.add(w); }
        return;
      }
      if(!stockIssueSet.has(w)) warnings.push('Проверка модели: ' + w);
    });
    stockIssues.forEach(msg => errors.push('Проверка модели: ' + msg));

    state.ops.forEach((op, idx) => {
      if(!OP_LABELS[op.type]){
        warnings.push(`Операция ${idx + 1}: тип ${op.type} пока не поддерживается CAM — пропущена`);
        return;
      }
      /* текущий верх заготовки: торцевание в предыдущих операциях уже сняло слой */
      const topZ = tops.topBefore[idx] != null ? tops.topBefore[idx] : g.z1;
      const gOp = topZ === g.z1 ? g : Object.assign({}, g, { z1: topZ });
      const res = newOpResult(op, idx, state, gOp, fi, plan);
      res.topZ = topZ;
      const priorOps = state.ops.slice(0, idx);
      const priorTops = tops.topBefore.slice(0, idx);
      if(op.type === 'hole') genHole(res, state, gOp, fi);
      else if(op.type === 'thread') genThread(res, state, gOp, fi);
      else if(op.type === 'pocket') genPocket(res, state, gOp, fi);
      else if(op.type === 'face') genFace(res, state, gOp, fi);
      else if(op.type === 'slot') genSlot(res, state, gOp, fi);
      else if(op.type === 'chamfer_outer') genChamferOuter(res, state, gOp, fi);
      else if(op.type === 'chamfer_hole') genChamferHole(res, state, gOp, fi, priorOps, topZ, priorTops);
      else if(op.type === 'step') genStep(res, state, gOp, fi, priorOps, topZ, priorTops);
      else if(op.type === 'edge_finish') genEdgeFinish(res, state, gOp, fi);

      if(res.moves.length) runMoves(res, state, gOp, fi);
      results.push(res);
    });

    /* ошибки проверки модели тоже блокируют УП и попадают в статус операции */
    results.forEach(res => {
      (val.opIssues[res.index] || []).forEach(msg => res.errors.push('проверка модели: ' + msg));
    });

    checkResults(state, g, fi, results, errors, warnings);

    /* резьба: под метчик должно быть готовое или заранее просверленное отверстие */
    state.ops.forEach((op, i) => {
      if(op.type !== 'thread') return;
      const res = results.find(r => r.index === i);
      if(!res || !res.cycle) return;
      const pitch = res.tool.pitch || 0;
      if(!(pitch > 0)) return; /* уже отмечено в genThread */
      const topZ = tops.topBefore[i] != null ? tops.topBefore[i] : g.z1;
      const zHcur = Math.max(0, topZ - g.z0);
      const dMin = op.d - 1.25 * pitch - 0.05;
      const dMax = op.d + 0.1;
      const holeOk = d => d >= dMin && d <= dMax;
      const candHoles = [];
      state.ops.slice(0, i).forEach((o, j) => {
        if(o.type === 'hole' && Math.hypot(o.x - op.x, o.y - op.y) < 0.6 && holeOk(o.d)){
          const srcTop = tops.topBefore[j] != null ? tops.topBefore[j] : g.z1;
          const bottom = o.through ? g.z0 : Math.max(g.z0, srcTop - Math.max(0, Number(o.depth) || 0));
          candHoles.push({ through: !!o.through, bottom });
        }
      });
      (state.stock.holes || []).forEach(h => {
        if(Math.hypot(h.x - op.x, h.y - op.y) < 0.6 && holeOk(h.d)){
          const info = M.stockHoleInfoAt(h, g, topZ);
          if(info.avail > 1e-6) candHoles.push({ through: !!h.through, bottom: info.zBot });
        }
      });
      const deepEnough = c => op.through
        ? (c.through || c.bottom <= g.z0 + 1e-6)
        : (c.through || (topZ - c.bottom) + 1e-6 >= op.depth);
      let msg = null;
      if(!candHoles.length){
        msg = `отверстие под резьбу Ø${M.fmt(op.d)} (сверло Ø${M.fmt(op.d - pitch)} или готовое отверстие) не найдено среди предыдущих операций`;
      } else if(!candHoles.some(deepEnough)){
        msg = `отверстие под резьбу Ø${M.fmt(op.d)} недостаточной глубины для резьбы на ${M.fmt(op.through ? zHcur : op.depth)} мм`;
      }
      if(msg){
        errors.push(`Операция ${i + 1}: ${msg}`);
        res.checkErrors.push(msg);
      }
    });

    /* статусы и статистика по операциям */
    results.forEach(res => {
      computeResStats(res);
      res.moveCount = res.segments.reduce((m, s) => Math.max(m, s.seq || 0), 0);
      res.status = res.checkErrors.length ? 'error' : (res.checkWarnings.length ? 'warn' : 'ok');
    });

    if(results.length === 0 && state.ops.length === 0){
      warnings.push('Операций нет — программа будет пустой (только каркас)');
    }

    let code = '';
    if(postId && postId !== 'fanuc-0i-mf') errors.push('Неизвестный пост: ' + postId);
    code = postFanuc(state, results, g, fi, errors, warnings);

    /* превью (сегменты уже размечены op/kind/seq) */
    const preview = { segments: [], points: [] };
    results.forEach(res => {
      res.segments.forEach(s => preview.segments.push(s));
      res.points.forEach(p => preview.points.push(p));
    });

    /* сводка по программе */
    const toolOrder = [];
    results.forEach(res => { if(!toolOrder.includes(res.tool.key)) toolOrder.push(res.tool.key); });
    const total = results.reduce((a, res) => {
      const st = res.stats;
      a.cutLen += st.cutLen; a.rapidLen += st.rapidLen; a.length += st.length;
      a.cutTime += st.cutTime; a.rapidTime += st.rapidTime; a.time += st.time;
      return a;
    }, { cutLen: 0, rapidLen: 0, length: 0, cutTime: 0, rapidTime: 0, time: 0 });

    return {
      ok: errors.length === 0,
      errors, warnings, code, preview, results,
      safeZ: fi.safeZ, tableZ: fi.tableZ, breakthrough: fi.breakthrough,
      stats: {
        ops: results.length,
        segments: preview.segments.length,
        length: r3(total.length),
        cutting: r3(total.cutLen), rapid: r3(total.rapidLen),
        cutTime: Math.round(total.cutTime * 100) / 100,
        rapidTime: Math.round(total.rapidTime * 100) / 100,
        time: Math.round(total.time * 100) / 100,
        tools: toolOrder.length, toolLoads: toolOrder.length,
        toolChanges: Math.max(0, toolOrder.length - 1)
      }
    };
  }

  window.ZagCam = {
    MACHINE, MATERIALS, POSTS, OP_LABELS, MOVE_KIND_LABELS, fmt,
    getMaterial, machineOf, autoParams, effectiveParams, generate
  };
})();
