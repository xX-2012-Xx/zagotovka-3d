/* Ядро работы с гранями заготовки: ключи граней, фаски/скругления по граням,
   контуры, профили (угол + размер у фаски, радиус у скругления) и траектории CAM. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const r3 = v => Math.round(v * 1000) / 1000;
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- ключи граней ---------- */
  function parseKey(key){
    if(typeof key !== 'string') return null;
    if(key === 'stock:top' || key === 'stock:side' || key === 'stock:bottom'){
      return { kind: 'stock', part: key.slice(6) };
    }
    let m = /^stock:edge:(front|back|left|right|fr|br|bl|fl)$/.exec(key);
    if(m) return { kind: 'edge', owner: 'stock', side: m[1] };
    m = /^el:(\d+):edge:([a-z]+|\d+)$/.exec(key);
    if(m) return { kind: 'edge', owner: 'el', index: +m[1], part: m[2] };
    m = /^el:(\d+):(top|side)$/.exec(key);
    if(m) return { kind: 'el', index: +m[1], part: m[2] };
    m = /^hole:(\d+)$/.exec(key);
    if(m) return { kind: 'hole', index: +m[1] };
    m = /^holeop:(\d+)$/.exec(key);
    if(m) return { kind: 'holeop', index: +m[1] };
    return null;
  }
  function normalizeFaceKeys(arr){
    const out = [];
    (Array.isArray(arr) ? arr : []).forEach(k => {
      if(typeof k !== 'string') return;
      if(!parseKey(k)) return;
      if(!out.includes(k)) out.push(k);
    });
    return out.slice(0, 32);
  }
  function faceKeyForHit(hit){
    if(!hit) return null;
    if(hit.kind === 'top') return 'stock:top';
    if(hit.kind === 'side') return 'stock:side';
    if(hit.kind === 'el') return 'el:' + hit.index + ':' + (hit.side ? 'side' : 'top');
    if(hit.kind === 'hole') return 'hole:' + hit.index;
    if(hit.kind === 'holeop') return 'holeop:' + hit.index;
    return null;
  }
  function elementsOf(state){
    return state && state.stock && Array.isArray(state.stock.elements) ? state.stock.elements : [];
  }
  function faceLabel(state, key){
    const p = parseKey(key);
    if(!p) return 'грань';
    if(p.kind === 'stock'){
      if(p.part === 'side') return 'Боковая грань заготовки';
      if(p.part === 'bottom') return 'Нижняя грань заготовки';
      return 'Верхняя грань заготовки';
    }
    if(p.kind === 'el'){
      const els = elementsOf(state);
      const el = els[p.index];
      const lbl = el ? M.elementLabel(els, p.index) : ('#' + (p.index + 1));
      const what = el && el.kind === 'boss' ? 'выступ ' + lbl : (el ? 'вырез ' + lbl : 'элемент ' + lbl);
      return p.part === 'side' ? 'Боковая грань: ' + what : 'Верх: ' + what;
    }
    if(p.kind === 'hole') return 'Отверстие Г' + (p.index + 1);
    if(p.kind === 'edge'){
      const names = { front: 'переднее', back: 'заднее', right: 'правое', left: 'левое', fr: 'передний правый угол', br: 'задний правый угол', bl: 'задний левый угол', fl: 'передний левый угол' };
      if(p.owner === 'stock') return 'Ребро: верх заготовки · ' + (names[p.side] || p.side);
      const els = elementsOf(state);
      const el = els[p.index];
      const lbl = el ? M.elementLabel(els, p.index) : ('#' + (p.index + 1));
      const what = el && el.kind === 'boss' ? 'выступ ' : (el ? 'вырез ' : 'элемент ');
      const part = /^\d+$/.test(p.part) ? ('участок ' + (+p.part + 1)) : (names[p.part] || p.part);
      return 'Ребро: ' + what + lbl + ' · ' + part;
    }
    return 'Отверстие оп. ' + (p.index + 1);
  }
  function facesLabel(state, keys){
    return normalizeFaceKeys(keys).map(k => faceLabel(state, k)).join(', ');
  }
  function availableFaces(state, g){
    const keys = ['stock:top', 'stock:side'];
    elementsOf(state).forEach((el, i) => {
      if(el && !el.disabled){ keys.push('el:' + i + ':top', 'el:' + i + ':side'); }
    });
    const holes = state && state.stock && Array.isArray(state.stock.holes) ? state.stock.holes : [];
    holes.forEach((h, i) => { if(h) keys.push('hole:' + i); });
    const ops = state && Array.isArray(state.ops) ? state.ops : [];
    ops.forEach((o, i) => { if(o && (o.type === 'hole' || o.type === 'thread')) keys.push('holeop:' + i); });
    return keys;
  }

  /* ---------- нормализация модификаторов формы заготовки ---------- */
  function normalizeMod(raw){
    if(!raw || typeof raw !== 'object') return null;
    const type = raw.type === 'fillet' ? 'fillet' : 'chamfer';
    const faces = normalizeFaceKeys(raw.faces);
    if(!faces.length) return null;
    if(type === 'chamfer'){
      return Object.assign({
        type, faces,
        size: r3(clamp(num(raw.size, 2), 0.1, M.MAX_COORD)),
        angle: r3(clamp(num(raw.angle, 45), 0, 180))
      }, raw.disabled ? { disabled: true } : {});
    }
    return Object.assign({
      type, faces,
      radius: r3(clamp(num(raw.radius, 2), 0.1, M.MAX_COORD)),
      mode: raw.mode === 'add' ? 'add' : 'cut'
    }, raw.disabled ? { disabled: true } : {});
  }
  function normalizeMods(arr){
    return (Array.isArray(arr) ? arr : []).map(normalizeMod).filter(Boolean).slice(0, 100);
  }
  function modsOf(stock){ return normalizeMods(stock && stock.faceOps); }
  function ensureMods(stock){
    if(!stock) return [];
    if(!Array.isArray(stock.faceOps)) stock.faceOps = [];
    return stock.faceOps;
  }

  /* ---------- размеры фаски: угол 0…180° и размер ---------- */
  /* Угол измеряется от выбранной грани. 45° — симметричная фаска (ширина = глубина).
     При угле > 90° размер откладывается по перпендикуляру, а ширина = size·tan(180°−angle). */
  function chamferDims(size, angle){
    const s = Math.max(0, num(size, 0));
    const A = clamp(num(angle, 45), 0, 180);
    if(!(s > 0) || A <= 0.05 || A >= 179.95) return { width: 0, depth: 0 };
    if(A <= 90){
      const t = Math.min(6, Math.tan(A * Math.PI / 180));
      return { width: s, depth: s * t };
    }
    const t = Math.min(6, Math.tan((180 - A) * Math.PI / 180));
    return { width: s * t, depth: s };
  }

  /* ---------- геометрия контуров ---------- */
  function signedArea(pts){
    let a = 0;
    for(let i = 0; i < pts.length; i++){
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }
  /* Сдвиг замкнутого контура по нормали: d > 0 — внутрь, d < 0 — наружу. */
  function offsetLoop(pts, d){
    const n = pts ? pts.length : 0;
    if(!n) return [];
    if(Math.abs(d) < 1e-9) return pts.map(p => ({ x: p.x, y: p.y }));
    const ccw = signedArea(pts) >= 0;
    const normals = [];
    for(let i = 0; i < n; i++){
      const a = pts[i], b = pts[(i + 1) % n];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      normals.push(ccw ? { x: -dy / l, y: dx / l } : { x: dy / l, y: -dx / l });
    }
    const lines = [];
    for(let i = 0; i < n; i++){
      const a = pts[i], b = pts[(i + 1) % n];
      lines.push({
        ax: a.x + normals[i].x * d, ay: a.y + normals[i].y * d,
        dx: b.x - a.x, dy: b.y - a.y
      });
    }
    const out = [];
    for(let i = 0; i < n; i++){
      const l1 = lines[(i - 1 + n) % n], l2 = lines[i];
      const den = l1.dx * l2.dy - l1.dy * l2.dx;
      if(Math.abs(den) < 1e-9){ out.push({ x: l2.ax, y: l2.ay }); continue; }
      const t = ((l2.ax - l1.ax) * l2.dy - (l2.ay - l1.ay) * l2.dx) / den;
      out.push({ x: l1.ax + l1.dx * t, y: l1.ay + l1.dy * t });
    }
    return out;
  }
  /* Поворот в вершине полигона: единичные направления сторон и знаковый угол. */
  function loopTurn(pts, i){
    const n = pts.length;
    const pp = pts[(i - 1 + n) % n], p = pts[i], pn = pts[(i + 1) % n];
    const ax = p.x - pp.x, ay = p.y - pp.y, bx = pn.x - p.x, by = pn.y - p.y;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if(la < 1e-9 || lb < 1e-9) return null;
    const u1 = { x: ax / la, y: ay / la }, u2 = { x: bx / lb, y: by / lb };
    const cross = u1.x * u2.y - u1.y * u2.x;
    const dot = u1.x * u2.x + u1.y * u2.y;
    return { u1, u2, turn: Math.atan2(cross, dot), l1: la, l2: lb };
  }
  function inwardNormals(tm, orient){
    return {
      n1: orient > 0 ? { x: -tm.u1.y, y: tm.u1.x } : { x: tm.u1.y, y: -tm.u1.x },
      n2: orient > 0 ? { x: -tm.u2.y, y: tm.u2.x } : { x: tm.u2.y, y: -tm.u2.x }
    };
  }
  /* Тип профиля сегмента контура: у смешанного угла (фаска + скругление) соседние рёбра
     интерполируются каждое по своему закону, а между ними остаётся узкая переходная грань. */
  function edgeProfileType(verts, i, j){
    const a = verts[i], b = verts[j];
    if(!a || !b || !(a.depth > 1e-6) || !(b.depth > 1e-6)) return null;
    const bothFil = !!(a.fil && b.fil), bothCh = !!(a.ch && b.ch);
    if(bothFil && !bothCh) return 'fillet';
    if(bothCh && !bothFil) return 'chamfer';
    if(bothFil && bothCh) return 'chamfer';
    if(a.kind === 'fillet' && b.kind === 'fillet') return 'fillet';
    return 'chamfer';
  }
  function profilePointAt(v, topZ, t, type){
    if(type === 'fillet'){
      const w = 1 - Math.cos(t * Math.PI / 2), zm = Math.sin(t * Math.PI / 2);
      return { x: v.x + v.dx * w, y: v.y + v.dy * w, z: topZ - v.depth * (1 - zm), w };
    }
    return { x: v.x + v.dx * t, y: v.y + v.dy * t, z: topZ - v.depth * (1 - t), w: t };
  }
  /* Слои фаски/скругления: base + verts (сдвиг/глубина) + дуги в плане на углах скругления. */
  function geoLoops(geo, topZ){
    const base = geo.base, verts = geo.verts, n = base.length;
    const anyFil = verts.some(v => v.depth > 1e-6 && v.kind === 'fillet');
    const steps = anyFil ? 4 : 1;
    const orient = signedArea(base) >= 0 ? 1 : -1;
    const plan = base.map((p, i) => {
      const cr = verts[i] && verts[i].cr > 0 ? verts[i].cr : 0;
      if(!(cr > 0)) return null;
      const tm = loopTurn(base, i);
      if(!tm) return null;
      const absT = Math.abs(tm.turn);
      if(tm.turn * orient <= 0 || absT > Math.PI * 0.94) return null;
      return { cr, turn: tm.turn, segs: Math.max(2, Math.ceil(absT / (Math.PI / 8))) };
    });
    const loops = [];
    for(let sIdx = 0; sIdx <= steps; sIdx++){
      const t = sIdx / steps;
      const raw = verts.map((v, i) => {
        if(!(v.depth > 1e-6)) return { x: v.x, y: v.y, z: topZ, depth: 0, kind: 'chamfer', w: t, src: i };
        if(v.kind === 'fillet'){
          const w = 1 - Math.cos(t * Math.PI / 2), zm = Math.sin(t * Math.PI / 2);
          return { x: v.x + v.dx * w, y: v.y + v.dy * w, z: topZ - v.depth * (1 - zm), depth: v.depth, kind: 'fillet', w, src: i };
        }
        return { x: v.x + v.dx * t, y: v.y + v.dy * t, z: topZ - v.depth * (1 - t), depth: v.depth, kind: 'chamfer', w: t, src: i };
      });
      const loop = [];
      for(let i = 0; i < n; i++){
        const v = verts[i];
        const pl = plan[i];
        if(!pl && !(v.depth > 1e-6)){
          loop.push(Object.assign({}, raw[i]));
          continue;
        }
        if(pl){
          const C = raw[i];
          const tm = loopTurn(raw, i);
          if(!tm){
            loop.push(Object.assign({}, C));
            continue;
          }
          const rho = pl.cr * C.w;
          const absT = Math.abs(tm.turn);
          if(!(rho > 1e-5) || absT < 0.05 || absT > Math.PI * 0.94){
            for(let k = 0; k <= pl.segs; k++) loop.push({ x: C.x, y: C.y, z: C.z, depth: C.depth, kind: C.kind, src: i, corner: k === 0 });
            continue;
          }
          const nn = inwardNormals(tm, orient);
          const den = 1 + nn.n1.x * nn.n2.x + nn.n1.y * nn.n2.y;
          if(den < 1e-4){
            for(let k = 0; k <= pl.segs; k++) loop.push({ x: C.x, y: C.y, z: C.z, depth: C.depth, kind: C.kind, src: i, corner: k === 0 });
            continue;
          }
          const O = { x: C.x + rho * (nn.n1.x + nn.n2.x) / den, y: C.y + rho * (nn.n1.y + nn.n2.y) / den };
          const T1 = { x: O.x - nn.n1.x * rho, y: O.y - nn.n1.y * rho };
          const a1 = Math.atan2(T1.y - O.y, T1.x - O.x);
          for(let k = 0; k <= pl.segs; k++){
            const a = a1 + tm.turn * (k / pl.segs);
            loop.push({
              x: O.x + rho * Math.cos(a), y: O.y + rho * Math.sin(a), z: C.z,
              depth: C.depth, kind: C.kind, src: i, corner: k === 0 || k === pl.segs
            });
          }
          continue;
        }
        const prevI = (i - 1 + n) % n, nextI = (i + 1) % n;
        const vp = verts[prevI], vn = verts[nextI];
        const tin = (vp.depth > 1e-6 && v.depth > 1e-6) ? edgeProfileType(verts, prevI, i) : null;
        const tout = (vn.depth > 1e-6 && v.depth > 1e-6) ? edgeProfileType(verts, i, nextI) : null;
        const tmix = loopTurn(base, i);
        const sharpMix = !!(tmix && Math.abs(tmix.turn) > 0.3 && tmix.turn * orient > 0);
        if(tin && tout && tin !== tout && sharpMix){
          /* смешанный острый угол: у ребра фаски свой линейный профиль, у ребра скругления — дуговой */
          const pin = profilePointAt(v, topZ, t, tin);
          const pout = profilePointAt(v, topZ, t, tout);
          loop.push({ x: pin.x, y: pin.y, z: pin.z, depth: v.depth, kind: tin, src: i, split: 'in' });
          loop.push({ x: pout.x, y: pout.y, z: pout.z, depth: v.depth, kind: tout, src: i, split: 'out' });
        } else {
          const tp = v.kind === 'fillet' ? 'fillet' : 'chamfer';
          const pp = profilePointAt(v, topZ, t, tp);
          loop.push({ x: pp.x, y: pp.y, z: pp.z, depth: v.depth, kind: tp, src: i });
        }
      }
      loops.push(loop);
    }
    return { loops, steps };
  }
  /* Контур со скруглёнными углами + траектория с дугами G2/G3 (для CAM). */
  function roundLoopPath(pts, radius){
    const n = pts ? pts.length : 0;
    if(n < 3) return null;
    const orient = signedArea(pts) >= 0 ? 1 : -1;
    const info = pts.map((p, i) => {
      if(!(radius > 0.02)) return null;
      const tm = loopTurn(pts, i);
      if(!tm) return null;
      const turn = tm.turn, absT = Math.abs(turn);
      if(turn * orient <= 0.30 || absT > Math.PI * 0.94) return null;
      const nn = inwardNormals(tm, orient);
      const den = 1 + nn.n1.x * nn.n2.x + nn.n1.y * nn.n2.y;
      if(den < 1e-4) return null;
      const rho = Math.min(radius, 0.45 * Math.min(tm.l1, tm.l2) * Math.tan(absT / 2));
      if(!(rho > 0.01)) return null;
      const C = p;
      const O = { x: C.x + rho * (nn.n1.x + nn.n2.x) / den, y: C.y + rho * (nn.n1.y + nn.n2.y) / den };
      const T1 = { x: O.x - nn.n1.x * rho, y: O.y - nn.n1.y * rho };
      const T2 = { x: O.x - nn.n2.x * rho, y: O.y - nn.n2.y * rho };
      const a1 = Math.atan2(T1.y - O.y, T1.x - O.x);
      return { T1, T2, O, rho, turn, a1, dir: turn > 0 ? 'G3' : 'G2' };
    });
    let hasArc = false;
    const path = [];
    const sampled = [];
    let start = null, cur = null;
    const pushPt = p => { sampled.push({ x: p.x, y: p.y }); };
    for(let i = 0; i < n; i++){
      const inf = info[i];
      const st = inf ? inf.T1 : pts[i];
      if(i === 0){
        start = { x: st.x, y: st.y }; cur = start; pushPt(start);
      } else if(Math.hypot(st.x - cur.x, st.y - cur.y) > 1e-6){
        path.push({ type: 'line', x: r3(st.x), y: r3(st.y) });
        cur = { x: st.x, y: st.y }; pushPt(cur);
      }
      if(inf){
        hasArc = true;
        path.push({ type: 'arc', dir: inf.dir, x: r3(inf.T2.x), y: r3(inf.T2.y), r: r3(inf.rho) });
        const segs = Math.max(2, Math.ceil(Math.abs(inf.turn) / (Math.PI / 8)));
        for(let k = 1; k <= segs; k++){
          const a = inf.a1 + inf.turn * (k / segs);
          pushPt({ x: inf.O.x + inf.rho * Math.cos(a), y: inf.O.y + inf.rho * Math.sin(a) });
        }
        cur = { x: inf.T2.x, y: inf.T2.y };
      }
    }
    if(!start) return null;
    if(Math.hypot(cur.x - start.x, cur.y - start.y) > 1e-6){
      path.push({ type: 'line', x: r3(start.x), y: r3(start.y) });
    }
    return { start: { x: r3(start.x), y: r3(start.y) }, path, pts: sampled, hasArc };
  }
  function stockLoop(g, inset){
    if(!g) return [];
    if(g.shape === 'cyl') return M.circlePoints(g.cx, g.cy, Math.max(0.05, g.R - (inset || 0)), 48);
    const base = M.stockPerimeterPoints(g) || [];
    return Math.abs(inset || 0) < 1e-9 ? base : offsetLoop(base, inset);
  }
  function elementLoop(el, inset){
    if(!el) return [];
    if(el.shape === 'cyl') return M.circlePoints(el.x, el.y, Math.max(0.05, el.d / 2 - (inset || 0)), 36);
    const base = M.elementFootprint(el, 36);
    return Math.abs(inset || 0) < 1e-9 ? base : offsetLoop(base, inset);
  }
  function combineProfiles(list){
    let width = 0, depth = 0, hasChamfer = false, maxR = 0;
    list.forEach(p => {
      if(p.kind === 'chamfer'){ width += p.width; depth += p.depth; hasChamfer = true; }
      else { width += p.width; depth += p.depth; maxR = Math.max(maxR, p.width); }
    });
    if(!(width > 1e-6 && depth > 1e-6)) return null;
    if(!hasChamfer){
      const r = r3(maxR || width);
      return { kind: 'fillet', radius: r, width: r, depth: r };
    }
    return { kind: 'chamfer', width: r3(width), depth: r3(depth) };
  }
  function clampProfile(prof, maxW, maxD){
    if(!prof) return null;
    const mw = Math.max(0.01, maxW), md = Math.max(0.01, maxD);
    if(prof.kind === 'fillet'){
      const R = Math.min(prof.radius, mw, md);
      if(!(R > 0.02)) return null;
      return { kind: 'fillet', radius: r3(R), width: r3(R), depth: r3(R) };
    }
    const k = Math.min(1, mw / prof.width, md / prof.depth);
    if(!(k > 1e-6)) return null;
    return { kind: 'chamfer', width: r3(prof.width * k), depth: r3(prof.depth * k) };
  }
  function bboxDims(g){
    return {
      w: Math.max(0.1, g.x1 - g.x0),
      h: Math.max(0.1, g.y1 - g.y0),
      z: Math.max(0.1, g.z1 - g.z0)
    };
  }

  /* Фаска/скругление верхней наружной кромки заготовки (грани stock:top / stock:side). */
  function stockCut(state, g, gd){
    const gg = gd || g;
    if(!gg) return null;
    const list = [];
    modsOf(state && state.stock).forEach(m => {
      if(m.disabled || m.mode === 'add') return;
      if(!m.faces.some(k => k === 'stock:top' || k === 'stock:side')) return;
      if(m.type === 'chamfer'){
        const dm = chamferDims(m.size, m.angle);
        if(dm.width > 0 && dm.depth > 0) list.push({ kind: 'chamfer', width: dm.width, depth: dm.depth });
      } else {
        list.push({ kind: 'fillet', width: m.radius, depth: m.radius, radius: m.radius });
      }
    });
    if(!list.length) return null;
    const b = bboxDims(gg);
    return clampProfile(combineProfiles(list), Math.min(b.w, b.h) * 0.45, b.z * 0.9);
  }
  /* Скругление «с наращиванием» (вогнутый стык): радиус по верхней грани заготовки (все выступы). */
  function stockAddRadius(state){
    let R = 0;
    modsOf(state && state.stock).forEach(m => {
      if(m.disabled || m.type !== 'fillet' || m.mode !== 'add') return;
      if(m.faces.includes('stock:top')) R = Math.max(R, m.radius);
    });
    return R;
  }
  /* Боковой (вогнутый) радиус у основания конкретного выступа. */
  function bossAddRadius(state, index){
    let R = stockAddRadius(state);
    modsOf(state && state.stock).forEach(m => {
      if(m.disabled || m.type !== 'fillet' || m.mode !== 'add') return;
      if(m.faces.includes('el:' + index + ':top') || m.faces.includes('el:' + index + ':side')) R = Math.max(R, m.radius);
    });
    return R;
  }
  /* Фаска/скругление верхней кромки элемента заготовки (выступ/вырез). */
  function elementMod(state, g, index, el){
    const els = elementsOf(state);
    const e = el || els[index];
    if(!e) return null;
    const list = [];
    modsOf(state && state.stock).forEach(m => {
      if(m.disabled || m.mode === 'add') return;
      if(!m.faces.includes('el:' + index + ':top') && !m.faces.includes('el:' + index + ':side')) return;
      if(m.type === 'chamfer'){
        const dm = chamferDims(m.size, m.angle);
        if(dm.width > 0 && dm.depth > 0) list.push({ kind: 'chamfer', width: dm.width, depth: dm.depth });
      } else {
        list.push({ kind: 'fillet', width: m.radius, depth: m.radius, radius: m.radius });
      }
    });
    if(!list.length) return null;
    const b = M.elementBounds(e);
    const h = e.kind === 'boss' ? e.depth : (e.through ? (g.z1 - g.z0) : e.depth);
    return clampProfile(combineProfiles(list), Math.min(b.x1 - b.x0, b.y1 - b.y0) * 0.45, Math.max(0.1, h) * 0.85);
  }
  function elementAddRadius(state, index){
    let r = 0;
    modsOf(state && state.stock).forEach(m => {
      if(m.disabled || m.type !== 'fillet' || m.mode !== 'add') return;
      if(m.faces.includes('el:' + index + ':top') || m.faces.includes('el:' + index + ':side')) r = Math.max(r, m.radius);
    });
    return r;
  }
  /* Фаска/скругление верхней кромки готового отверстия заготовки. */
  function holeMod(state, g, index){
    const holes = state && state.stock && Array.isArray(state.stock.holes) ? state.stock.holes : [];
    const h = holes[index];
    if(!h) return null;
    const list = [];
    modsOf(state && state.stock).forEach(m => {
      if(m.disabled || m.mode === 'add' || !m.faces.includes('hole:' + index)) return;
      if(m.type === 'chamfer'){
        const dm = chamferDims(m.size, m.angle);
        if(dm.width > 0 && dm.depth > 0) list.push({ kind: 'chamfer', width: dm.width, depth: dm.depth });
      } else {
        list.push({ kind: 'fillet', width: m.radius, depth: m.radius, radius: m.radius });
      }
    });
    if(!list.length) return null;
    const r = Math.max(0.5, M.stockHoleTopD(h) / 2);
    return clampProfile(combineProfiles(list), r * 1.5, (g.z1 - g.z0) * 0.5);
  }

  /* ---------- контур грани для CAM и подсветки ---------- */
  function faceContour(state, g, key){
    const p = parseKey(key);
    if(!p || !state || !state.stock || !g) return null;
    if(p.kind === 'stock'){
      if(p.part === 'bottom') return null;
      return { key, kind: 'stock', zTop: g.z1, pts: stockLoop(g, 0) };
    }
    if(p.kind === 'el'){
      const el = elementsOf(state)[p.index];
      if(!el || el.disabled) return null;
      const pts = elementLoop(el, 0);
      if(el.kind === 'boss') return { key, kind: 'boss', zTop: g.z1 + el.depth, pts, el };
      return { key, kind: 'cut', zTop: g.z1, pts, el };
    }
    if(p.kind === 'hole'){
      const h = state.stock.holes && state.stock.holes[p.index];
      if(!h) return null;
      const r = Math.max(0.05, M.stockHoleTopD(h) / 2);
      return { key, kind: 'hole', zTop: g.z1, circle: { cx: h.x, cy: h.y, r }, pts: M.circlePoints(h.x, h.y, r, 36) };
    }
    if(p.kind === 'holeop'){
      const op = state.ops && state.ops[p.index];
      if(!op || (op.type !== 'hole' && op.type !== 'thread')) return null;
      const r = Math.max(0.05, op.d / 2);
      return { key, kind: 'holeop', zTop: g.z1, circle: { cx: op.x, cy: op.y, r }, pts: M.circlePoints(op.x, op.y, r, 36) };
    }
    return null;
  }
  function loopAt(fc, inset){
    if(fc.circle) return M.circlePoints(fc.circle.cx, fc.circle.cy, Math.max(0.05, fc.circle.r - inset), 36);
    return offsetLoop(fc.pts, inset);
  }
  function passFromLoop(fc, inset, z, fromInside, cornerR){
    if(fc.circle){
      return { hole: { cx: fc.circle.cx, cy: fc.circle.cy, r: Math.max(0.05, fc.circle.r - inset) }, z };
    }
    const pts = offsetLoop(fc.pts, inset);
    if(cornerR > 0.02){
      const rp = roundLoopPath(pts, cornerR);
      if(rp && rp.hasArc){
        return { pts: rp.pts, path: rp.path, start: rp.start, z, inside: !!fromInside, rounded: true };
      }
    }
    return { pts, z, inside: !!fromInside };
  }
  /* Проходы CAM по выбранным граням: несколько уровней по образующей фаски/скругления. */
  function camPasses(state, g, op){
    const keys = normalizeFaceKeys(op.faces);
    if(!keys.length) return { error: 'не выбраны грани' };
    const passes = [];
    const N = 3;
    keys.forEach(key => {
      const fc = faceContour(state, g, key);
      if(!fc) return;
      const innerKind = fc.kind === 'hole' || fc.kind === 'holeop' || fc.kind === 'cut';
      if(op.kind === 'fillet'){
        const R = Math.max(0, num(op.radius, 0));
        if(!(R > 0)) return;
        for(let k = 1; k <= N; k++){
          const t = (k / N) * Math.PI / 2;
          if(innerKind){
            const expand = R * Math.cos(t);
            const z = r3(fc.zTop - R * Math.sin(t));
            passes.push(passFromLoop(fc, -expand, z, true, expand));
          } else {
            const inset = R * (1 - Math.cos(t));
            const z = r3(fc.zTop - R * (1 - Math.sin(t)));
            passes.push(passFromLoop(fc, inset, z, false, inset));
          }
        }
      } else {
        const dm = chamferDims(op.size, op.angle);
        if(!(dm.width > 1e-6 && dm.depth > 1e-6)) return;
        for(let k = 1; k <= N; k++){
          const f = k / N;
          const z = r3(fc.zTop - dm.depth * f);
          const inset = dm.width * (1 - f);
          passes.push(passFromLoop(fc, innerKind ? -inset : inset, z, innerKind));
        }
      }
    });
    if(!passes.length) return { error: 'не удалось построить траекторию по выбранным граням' };
    return { passes };
  }

  /* ---------- нормализация и проверка CAM-операции edge_finish ---------- */
  function normalizeOp(o, opt, pickNewTool){
    const T = window.ZagTools;
    const kind = o.kind === 'fillet' ? 'fillet' : 'chamfer';
    const faces = normalizeFaceKeys(o.faces);
    const toolId = pickNewTool ? pickNewTool('edge_finish', 'mill-10') : (typeof o.toolId === 'string' ? o.toolId : 'mill-10');
    const base = T && T.byId[toolId] ? T.byId[toolId] : (T && T.byId[o.toolId] ? T.byId[o.toolId] : null);
    const defD = base ? base.d : 10;
    const out = Object.assign({
      type: 'edge_finish', kind, faces,
      toolId, toolD: r3(clamp(num(o.toolD, defD), 0.1, M.MAX_COORD))
    }, opt || {});
    if(kind === 'chamfer'){
      out.size = r3(clamp(num(o.size, 2), 0.1, M.MAX_COORD));
      out.angle = r3(clamp(num(o.angle, 45), 0, 180));
    } else {
      out.radius = r3(clamp(num(o.radius, 2), 0.1, M.MAX_COORD));
    }
    return out;
  }
  function validateOp(op, state, g){
    const msgs = [];
    const keys = normalizeFaceKeys(op && op.faces);
    if(!keys.length) msgs.push('не выбраны грани');
    keys.forEach(k => {
      if(!faceContour(state, g, k)) msgs.push('грань «' + faceLabel(state, k) + '» не найдена');
    });
    if(op.kind === 'fillet'){
      if(!(Number(op.radius) > 0)) msgs.push('радиус скругления должен быть больше 0');
    } else {
      if(!(Number(op.size) > 0)) msgs.push('размер фаски должен быть больше 0');
      const a = Number(op.angle);
      if(!(a >= 0 && a <= 180)) msgs.push('угол фаски должен быть от 0 до 180°');
      else {
        const dm = chamferDims(op.size, op.angle);
        if(!(dm.width > 1e-6 && dm.depth > 1e-6)) msgs.push('угол фаски 0° или 180° не снимает материал');
      }
    }
    return msgs;
  }
  function opSummary(op, state){
    const kind = op.kind === 'fillet' ? 'Скругление по грани' : 'Фаска по грани';
    const prm = op.kind === 'fillet'
      ? `R${M.fmt(op.radius)}`
      : `размер ${M.fmt(op.size)} · угол ${M.fmt(op.angle)}°`;
    return `${kind}: ${prm} · ${facesLabel(state, op.faces)}`;
  }

  /* ---------- рёбра граней: отдельная фаска/скругление на одно ребро ---------- */
  const SIDES = ['front', 'right', 'back', 'left'];
  const SIDE_LABEL = { front: 'переднее', back: 'заднее', right: 'правое', left: 'левое' };
  const EDGE_TOL = 1e-4;
  function modProfile(m){
    if(!m) return null;
    if(m.type === 'chamfer'){
      const dm = chamferDims(m.size, m.angle);
      return (dm.width > 1e-6 && dm.depth > 1e-6) ? { kind: 'chamfer', width: dm.width, depth: dm.depth } : null;
    }
    const R = Math.max(0, num(m.radius, 0));
    return R > 1e-6 ? { kind: 'fillet', width: R, depth: R, radius: R } : null;
  }
  function sideIn(side){
    if(side === 'front') return { x: 0, y: 1 };
    if(side === 'back') return { x: 0, y: -1 };
    if(side === 'right') return { x: -1, y: 0 };
    if(side === 'left') return { x: 1, y: 0 };
    return { x: 0, y: 0 };
  }
  function sideOut(side){ const v = sideIn(side); return { x: -v.x, y: -v.y }; }
  function sideIndices(loop, b, side){
    const out = [];
    loop.forEach((p, i) => {
      if(side === 'front' && Math.abs(p.y - b.y0) < EDGE_TOL) out.push(i);
      else if(side === 'back' && Math.abs(p.y - b.y1) < EDGE_TOL) out.push(i);
      else if(side === 'left' && Math.abs(p.x - b.x0) < EDGE_TOL) out.push(i);
      else if(side === 'right' && Math.abs(p.x - b.x1) < EDGE_TOL) out.push(i);
    });
    return out;
  }
  function sideSegment(loop, b, side){
    const idxs = sideIndices(loop, b, side);
    if(idxs.length < 2) return null;
    const pts = idxs.map(i => loop[i]);
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    if(side === 'front' || side === 'back'){
      const y = side === 'front' ? Math.min(...ys) : Math.max(...ys);
      return { a: { x: Math.min(...xs), y }, b: { x: Math.max(...xs), y } };
    }
    const x = side === 'right' ? Math.max(...xs) : Math.min(...xs);
    return { a: { x, y: Math.min(...ys) }, b: { x, y: Math.max(...ys) } };
  }
  function edgeSegment(state, g, key){
    const p = parseKey(key);
    if(!p || p.kind !== 'edge') return null;
    if(p.owner === 'stock'){
      if(!g || g.shape !== 'box') return null;
      const loop = stockLoop(g, 0);
      const diag = { fr: 1, br: 3, bl: 5, fl: 7 };
      if(diag[p.side] != null){
        if(!(Number(g.c) > 1e-6) || loop.length !== 8) return null;
        const i = diag[p.side], a = loop[i], b = loop[(i + 1) % loop.length];
        return { key, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, z: g.z1, owner: 'stock', side: p.side };
      }
      const seg = sideSegment(loop, g, p.side);
      if(!seg) return null;
      return { key, a: seg.a, b: seg.b, z: g.z1, owner: 'stock', side: p.side };
    }
    const el = elementsOf(state)[p.index];
    if(!el || el.disabled) return null;
    const z = g.z1 + (el.kind === 'boss' ? el.depth : 0);
    if(el.shape === 'box'){
      const loop = elementLoop(el, 0);
      const b = M.elementBounds(el);
      const seg = sideSegment(loop, b, p.part);
      if(!seg) return null;
      return { key, a: seg.a, b: seg.b, z, owner: 'el', index: p.index, part: p.part, el };
    }
    if(el.shape === 'prism' && Array.isArray(el.points)){
      const k = +p.part;
      const pts = el.points;
      if(!Number.isInteger(k) || k < 0 || k >= pts.length) return null;
      const a = pts[k], b = pts[(k + 1) % pts.length];
      if(Math.hypot(b.x - a.x, b.y - a.y) < 0.05) return null;
      return { key, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, z, owner: 'el', index: p.index, part: String(k), el };
    }
    return null;
  }
  function pickEdges(state, g){
    const out = [];
    if(!state || !state.stock || !g) return out;
    if(g.shape === 'box'){
      const loop = stockLoop(g, 0);
      SIDES.forEach(side => {
        const seg = sideSegment(loop, g, side);
        if(seg) out.push({ key: 'stock:edge:' + side, a: seg.a, b: seg.b, z: g.z1 });
      });
      if(Number(g.c) > 1e-6 && loop.length === 8){
        const diag = { fr: 1, br: 3, bl: 5, fl: 7 };
        Object.keys(diag).forEach(side => {
          const i = diag[side], a = loop[i], b = loop[(i + 1) % loop.length];
          out.push({ key: 'stock:edge:' + side, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, z: g.z1 });
        });
      }
    }
    elementsOf(state).forEach((el, i) => {
      if(!el || el.disabled) return;
      const z = g.z1 + (el.kind === 'boss' ? el.depth : 0);
      if(el.shape === 'box'){
        const loop = elementLoop(el, 0);
        const b = M.elementBounds(el);
        SIDES.forEach(side => {
          const seg = sideSegment(loop, b, side);
          if(seg) out.push({ key: 'el:' + i + ':edge:' + side, a: seg.a, b: seg.b, z });
        });
      } else if(el.shape === 'prism' && Array.isArray(el.points)){
        const pts = el.points;
        for(let k = 0; k < pts.length; k++){
          const a = pts[k], b = pts[(k + 1) % pts.length];
          if(Math.hypot(b.x - a.x, b.y - a.y) < 0.05) continue;
          out.push({ key: 'el:' + i + ':edge:' + k, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, z });
        }
      }
    });
    return out;
  }
  function isValidKey(state, g, key){
    return !!(faceContour(state, g, key) || edgeSegment(state, g, key));
  }
  function sideWeight(p, b, side, r){
    const rr = Math.max(0, Number(r) || 0);
    const cl = v => clamp(v, 0, 1);
    if(side === 'front'){
      if(rr > 1e-9) return cl((b.y0 + rr - p.y) / rr);
      return Math.abs(p.y - b.y0) < EDGE_TOL ? 1 : 0;
    }
    if(side === 'back'){
      if(rr > 1e-9) return cl((p.y - (b.y1 - rr)) / rr);
      return Math.abs(p.y - b.y1) < EDGE_TOL ? 1 : 0;
    }
    if(side === 'right'){
      if(rr > 1e-9) return cl((p.x - (b.x1 - rr)) / rr);
      return Math.abs(p.x - b.x1) < EDGE_TOL ? 1 : 0;
    }
    if(rr > 1e-9) return cl(((b.x0 + rr) - p.x) / rr);
    return Math.abs(p.x - b.x0) < EDGE_TOL ? 1 : 0;
  }
  function pushEdgeMods(mods, verts, state, g, opts){
    /* opts: {owner:'stock'|'el', index, el, base, dir:'in'|'out'} */
    mods.forEach(m => {
      if(m.disabled || m.mode === 'add') return;
      const prof = modProfile(m);
      if(!prof) return;
      m.faces.forEach(key => {
        const pk = parseKey(key);
        if(!pk || pk.kind !== 'edge') return;
        if(opts.owner === 'stock'){
          if(pk.owner !== 'stock' || g.shape !== 'box') return;
          const v = opts.dir === 'out' ? sideOut(pk.side) : sideIn(pk.side);
          const rEff = g.shape === 'box' ? Math.max(0, Number(g.rEff) || 0) : 0;
          opts.base.forEach((p, i) => {
            const w = sideWeight(p, g, pk.side, rEff);
            if(w <= 1e-6) return;
            verts[i].dx += v.x * prof.width * w;
            verts[i].dy += v.y * prof.width * w;
            verts[i].depth = Math.max(verts[i].depth, prof.depth * w);
            if(prof.kind === 'fillet'){ verts[i].hasFil = true; verts[i].filR = Math.max(verts[i].filR || 0, prof.width * w); } else verts[i].hasCh = true;
          });
        } else {
          if(pk.owner !== 'el' || pk.index !== opts.index) return;
          const el = opts.el;
          let idxs = [];
          let v = null;
          if(el.shape === 'box'){
            const b = M.elementBounds(el);
            const rEff = Math.max(0, Math.min(Number(el.r) || 0, Math.min(b.x1 - b.x0, b.y1 - b.y0) / 2));
            v = opts.dir === 'out' ? sideOut(pk.part) : sideIn(pk.part);
            opts.base.forEach((p, i) => {
              const w = sideWeight(p, b, pk.part, rEff);
              if(w <= 1e-6) return;
              verts[i].dx += v.x * prof.width * w;
              verts[i].dy += v.y * prof.width * w;
              verts[i].depth = Math.max(verts[i].depth, prof.depth * w);
              if(prof.kind === 'fillet'){ verts[i].hasFil = true; verts[i].filR = Math.max(verts[i].filR || 0, prof.width * w); } else verts[i].hasCh = true;
            });
            return;
          } else if(el.shape === 'prism' && Array.isArray(el.points)){
            const n = opts.base.length;
            const k = +pk.part;
            if(!Number.isInteger(k) || k < 0 || k >= n) return;
            const a = opts.base[k], b2 = opts.base[(k + 1) % n];
            const dx = b2.x - a.x, dy = b2.y - a.y, l = Math.hypot(dx, dy) || 1;
            const ccw = signedArea(opts.base) >= 0;
            let nx = ccw ? -dy / l : dy / l, ny = ccw ? dx / l : -dx / l;
            if(opts.dir === 'out'){ nx = -nx; ny = -ny; }
            v = { x: nx, y: ny };
            idxs = [k, (k + 1) % n];
          }
          if(!v || !idxs.length) return;
          idxs.forEach(i => {
            verts[i].dx += v.x * prof.width; verts[i].dy += v.y * prof.width;
            verts[i].depth = Math.max(verts[i].depth, prof.depth);
            if(prof.kind === 'fillet'){ verts[i].hasFil = true; verts[i].filR = Math.max(verts[i].filR || 0, prof.width); } else verts[i].hasCh = true;
          });
        }
      });
    });
  }
  function finalizeGeo(base, verts, maxX, maxY, maxD){
    let any = false;
    verts.forEach(v => {
      v.dx = clamp(v.dx, -maxX, maxX);
      v.dy = clamp(v.dy, -maxY, maxY);
      v.depth = clamp(v.depth, 0, maxD);
      if(v.depth <= 1e-6 || Math.abs(v.dx) + Math.abs(v.dy) <= 1e-7){
        v.dx = 0; v.dy = 0; v.depth = 0;
      }
      v.kind = (v.hasFil && !v.hasCh) ? 'fillet' : 'chamfer';
      v.fil = !!v.hasFil; v.ch = !!v.hasCh;
      delete v.hasFil; delete v.hasCh;
      v.cr = 0;
      if(v.depth > 1e-6) any = true;
    });
    const n = base.length;
    const orient = signedArea(base) >= 0 ? 1 : -1;
    for(let i = 0; i < n; i++){
      const v = verts[i];
      if(v.kind !== 'fillet' || !(v.depth > 1e-6)) continue;
      const vp = verts[(i - 1 + n) % n], vn = verts[(i + 1) % n];
      if(!(vp.depth > 1e-6 && vn.depth > 1e-6)) continue;
      const tm = loopTurn(base, i);
      if(!tm) continue;
      const absT = Math.abs(tm.turn);
      if(tm.turn * orient <= 0.30 || absT > Math.PI * 0.94) continue;
      const nn = inwardNormals(tm, orient);
      const s1 = v.dx * nn.n1.x + v.dy * nn.n1.y;
      const s2 = v.dx * nn.n2.x + v.dy * nn.n2.y;
      if(!(s1 * s2 > 0) || Math.abs(s1) < 1e-4 || Math.abs(s2) < 1e-4) continue;
      let rho = Math.min(v.filR || v.depth, Math.abs(s1), Math.abs(s2));
      rho = Math.min(rho, 0.45 * Math.min(tm.l1, tm.l2) * Math.tan(absT / 2));
      if(rho > 0.05) v.cr = rho;
    }
    return any ? { base, verts } : null;
  }
  /* Верх заготовки: равномерная фаска/скругление по грани + отдельные рёбра stock:edge:* */
  function stockTopGeo(state, g, gd){
    if(!g || g.shape === 'revolve') return null;
    const base = stockLoop(g, 0);
    const verts = base.map(p => ({ x: p.x, y: p.y, dx: 0, dy: 0, depth: 0, hasCh: false, hasFil: false }));
    const mods = modsOf(state && state.stock);
    const uni = stockCut(state, g, gd || g);
    if(uni){
      const inset = stockLoop(g, uni.width);
      for(let i = 0; i < base.length; i++){
        verts[i].dx += inset[i].x - base[i].x;
        verts[i].dy += inset[i].y - base[i].y;
        verts[i].depth = Math.max(verts[i].depth, uni.depth);
        if(uni.kind === 'fillet'){ verts[i].hasFil = true; verts[i].filR = Math.max(verts[i].filR || 0, uni.radius || uni.width); } else verts[i].hasCh = true;
      }
    }
    pushEdgeMods(mods, verts, state, g, { owner: 'stock', base, dir: 'in' });
    const b = bboxDims(g);
    return finalizeGeo(base, verts, b.w * 0.45, b.h * 0.45, b.z * 0.85);
  }
  /* Верх выступа (снятие материала по кромке) */
  function elementTopGeo(state, g, index, el){
    if(!el || el.disabled || el.kind !== 'boss') return null;
    const base = elementLoop(el, 0);
    const verts = base.map(p => ({ x: p.x, y: p.y, dx: 0, dy: 0, depth: 0, hasCh: false, hasFil: false }));
    const uni = elementMod(state, g, index, el);
    if(uni){
      const inset = elementLoop(el, uni.width);
      for(let i = 0; i < base.length; i++){
        verts[i].dx += inset[i].x - base[i].x;
        verts[i].dy += inset[i].y - base[i].y;
        verts[i].depth = Math.max(verts[i].depth, uni.depth);
        if(uni.kind === 'fillet'){ verts[i].hasFil = true; verts[i].filR = Math.max(verts[i].filR || 0, uni.radius || uni.width); } else verts[i].hasCh = true;
      }
    }
    pushEdgeMods(modsOf(state && state.stock), verts, state, g, { owner: 'el', index, el, base, dir: 'in' });
    const b = M.elementBounds(el);
    return finalizeGeo(base, verts, (b.x1 - b.x0) * 0.45, (b.y1 - b.y0) * 0.45, Math.max(0.1, el.depth) * 0.85);
  }
  /* Устье выреза: расширение кромки наружу */
  function cutGeo(state, g, index, el){
    if(!el || el.disabled || el.kind !== 'cut') return null;
    const base = elementLoop(el, 0);
    const verts = base.map(p => ({ x: p.x, y: p.y, dx: 0, dy: 0, depth: 0, hasCh: false, hasFil: false }));
    const uni = elementMod(state, g, index, el);
    if(uni){
      const outer = elementLoop(el, -uni.width);
      for(let i = 0; i < base.length; i++){
        verts[i].dx += outer[i].x - base[i].x;
        verts[i].dy += outer[i].y - base[i].y;
        verts[i].depth = Math.max(verts[i].depth, uni.depth);
        if(uni.kind === 'fillet'){ verts[i].hasFil = true; verts[i].filR = Math.max(verts[i].filR || 0, uni.radius || uni.width); } else verts[i].hasCh = true;
      }
    }
    pushEdgeMods(modsOf(state && state.stock), verts, state, g, { owner: 'el', index, el, base, dir: 'out' });
    const b = M.elementBounds(el);
    const maxD = el.through ? (g.z1 - g.z0) * 0.85 : Math.max(0.1, el.depth) * 0.85;
    return finalizeGeo(base, verts, (b.x1 - b.x0) * 0.45, (b.y1 - b.y0) * 0.45, maxD);
  }

  window.ZagFaceCore = {
    parseKey, normalizeFaceKeys, faceKeyForHit, faceLabel, facesLabel, availableFaces,
    normalizeMod, normalizeMods, modsOf, ensureMods,
    chamferDims, signedArea, offsetLoop, stockLoop, elementLoop, loopTurn, geoLoops, roundLoopPath,
    stockCut, stockAddRadius, bossAddRadius, elementMod, elementAddRadius, holeMod,
    faceContour, loopAt, camPasses, normalizeOp, validateOp, opSummary,
    edgeSegment, pickEdges, isValidKey, stockTopGeo, elementTopGeo, cutGeo, modProfile
  };
})();
