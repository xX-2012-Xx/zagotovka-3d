/* Экспорт заготовки в STEP (AP214, полиэдральный solid) и чертежа/эскиза в DXF R12. */
(() => {
  'use strict';

  const M = window.ZagModel;

  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  });
  const len = a => Math.hypot(a.x, a.y, a.z);
  const norm = a => {
    const l = len(a);
    return l > 1e-12 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 1 };
  };
  const keyOf = p => {
    const q = v => { const r = Math.round(v * 1e4) / 1e4; return Object.is(r, -0) ? 0 : r; };
    return `${q(p.x)},${q(p.y)},${q(p.z)}`;
  };

  /* ---------- построитель планарного B-rep ---------- */

  function createBuilder(){
    const faces = [];

    function cleanLoop(loop){
      const out = [];
      for(const p of loop || []){
        const q = { x: Number(p.x), y: Number(p.y), z: Number(p.z) };
        if(!isFinite(q.x) || !isFinite(q.y) || !isFinite(q.z)) continue;
        const last = out[out.length - 1];
        if(!last || Math.hypot(q.x - last.x, q.y - last.y, q.z - last.z) > 1e-6) out.push(q);
      }
      while(out.length > 2 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y, out[0].z - out[out.length - 1].z) <= 1e-6){
        out.pop();
      }
      return out;
    }

    function basisFor(n){
      let ref = { x: 1, y: 0, z: 0 };
      if(Math.abs(n.z) <= 0.9 && Math.abs(n.x) > 0.9) ref = { x: 0, y: 1, z: 0 };
      const u = norm(cross(ref, n));
      const v = cross(n, u);
      return { u, v };
    }

    function loopArea2(loop, origin, u, v){
      let a = 0;
      for(let i = 0; i < loop.length; i++){
        const p = loop[i], q = loop[(i + 1) % loop.length];
        const px = dot(sub(p, origin), u), py = dot(sub(p, origin), v);
        const qx = dot(sub(q, origin), u), qy = dot(sub(q, origin), v);
        a += px * qy - qx * py;
      }
      return a / 2;
    }

    function addFace(normal, outer, inners){
      const n = norm(normal);
      const o = cleanLoop(outer);
      if(o.length < 3) return false;
      const origin = o[0];
      const { u, v } = basisFor(n);
      const aOuter = loopArea2(o, origin, u, v);
      if(Math.abs(aOuter) < 1e-8) return false;
      const outerO = aOuter > 0 ? o : o.slice().reverse();
      const inn = [];
      (inners || []).forEach(raw => {
        const l = cleanLoop(raw);
        if(l.length < 3) return;
        const a = loopArea2(l, origin, u, v);
        if(Math.abs(a) < 1e-8) return;
        inn.push(a < 0 ? l : l.slice().reverse());
      });
      faces.push({ normal: n, origin: origin, ref: u, loops: [outerO, ...inn] });
      return true;
    }

    function buildTopology(){
      const vertexMap = new Map();
      const vertices = [];
      const getVertex = p => {
        const k = keyOf(p);
        let id = vertexMap.get(k);
        if(id === undefined){
          id = vertices.length;
          vertices.push({ x: p.x, y: p.y, z: p.z });
          vertexMap.set(k, id);
        }
        return id;
      };

      const edgeMap = new Map();
      const edges = [];
      const faceLoops = [];

      faces.forEach((f, fi) => {
        const loops = f.loops.map(loop => loop.map(getVertex));
        faceLoops.push(loops);
        loops.forEach((ids, li) => {
          for(let k = 0; k < ids.length; k++){
            const a = ids[k], b = ids[(k + 1) % ids.length];
            if(a === b) continue;
            const key = a < b ? a + '-' + b : b + '-' + a;
            let e = edgeMap.get(key);
            if(!e){
              e = { uses: [] };
              edges.push(e);
              edgeMap.set(key, e);
            }
            e.uses.push({ fi, li, from: a, to: b });
          }
        });
      });

      const errors = [];
      edges.forEach((e, idx) => {
        if(e.uses.length !== 2){
          errors.push(`Ребро ${idx}: использований ${e.uses.length} (должно быть 2)`);
          return;
        }
        const u0 = e.uses[0], u1 = e.uses[1];
        if(!(u0.from === u1.to && u0.to === u1.from)){
          errors.push(`Ребро ${idx}: направления обхода не противоположны`);
        }
      });

      const edgeRecords = edges.map(e => {
        const first = e.uses[0];
        return { start: first.from, end: first.to, uses: e.uses };
      });

      let vol = 0;
      faces.forEach(f => {
        f.loops.forEach(loop => {
          const a = loop[0];
          for(let i = 1; i < loop.length - 1; i++){
            vol += dot(a, cross(loop[i], loop[i + 1])) / 6;
          }
        });
      });

      return { vertices, edgeRecords, faces, faceLoops, errors, volume: vol };
    }

    return { addFace, buildTopology, get faces(){ return faces; } };
  }

  /* ---------- проверки геометрии ---------- */

  function polygonArea(pts){
    let a = 0;
    for(let i = 0; i < pts.length; i++){
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }

  function circle2D(cx, cy, r, n){
    const out = [];
    for(let i = 0; i < n; i++){
      const a = Math.PI * 2 * i / n;
      out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return out;
  }

  function roundRectSDF(px, py, cx, cy, w, h, r){
    const hw = w / 2, hh = h / 2;
    const rr = Math.max(0, Math.min(r, hw, hh));
    const qx = Math.abs(px - cx) - (hw - rr);
    const qy = Math.abs(py - cy) - (hh - rr);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
  }

  function cutBBox(c){
    if(c.kind === 'hole') return { x0: c.x - c.r, x1: c.x + c.r, y0: c.y - c.r, y1: c.y + c.r };
    return { x0: c.x - c.w / 2, x1: c.x + c.w / 2, y0: c.y - c.h / 2, y1: c.y + c.h / 2 };
  }

  function cutsConflict(a, b){
    const m = 0.1;
    const A = cutBBox(a), B = cutBBox(b);
    if(A.x1 + m <= B.x0 || B.x1 + m <= A.x0 || A.y1 + m <= B.y0 || B.y1 + m <= A.y0) return false;
    if(a.kind === 'hole' && b.kind === 'hole') return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + m;
    if(a.kind === 'hole' && b.kind === 'pocket') return roundRectSDF(a.x, a.y, b.x, b.y, b.w, b.h, b.r) <= a.r + m;
    if(a.kind === 'pocket' && b.kind === 'hole') return roundRectSDF(b.x, b.y, a.x, a.y, a.w, a.h, a.r) <= b.r + m;
    return true;
  }

  function cutInsideStock(c, g){
    if(c.kind === 'hole'){
      return M.stockInsideDist(g, c.x, c.y) >= c.r + 0.15;
    }
    return c.rim.every(p => M.stockInsideDist(g, p.x, p.y) >= 0.05);
  }

  /* Готовые отверстия заготовки + операции обработки как вертикальные вырезы сверху. */
  function selectCuts(state, g, isRevolve){
    const included = [];
    const skipped = [];
    const stockHoles = Array.isArray(state.stock.holes) ? state.stock.holes : [];
    const elements = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    const ops = Array.isArray(state.ops) ? state.ops : [];
    const skipElements = () => elements.forEach((el, i) => {
      const label = M.elementLabel(elements, i);
      const what = el.kind === 'boss' ? 'выступ' : 'вырез';
      skipped.push(`${label} (${what} не отражён в STEP)`);
    });

    if(isRevolve){
      stockHoles.forEach((h, i) => skipped.push(`Г${i + 1} (тело вращения)`));
      ops.forEach((op, i) => skipped.push(`Операция ${i + 1} (тело вращения)`));
      skipElements();
      return { included, skipped };
    }

    skipElements();

    const tryAdd = c => {
      if(!cutInsideStock(c, g)){
        skipped.push(`${c.label} (не помещается в заготовку с запасом)`);
        return;
      }
      const clash = included.find(o => cutsConflict(c, o));
      if(clash){
        skipped.push(`${c.label} (пересекается с «${clash.label}»)`);
        return;
      }
      included.push(c);
    };

    stockHoles.forEach((h, i) => {
      const label = `Г${i + 1}`;
      if(!h || !(h.d > 0.1)){ skipped.push(`${label} (некорректный диаметр)`); return; }
      if(Array.isArray(h.steps) && h.steps.length){
        skipped.push(`${label} (ступенчатое отверстие не отражено в STEP)`);
        return;
      }
      const r = h.d / 2;
      if(!h.through && !(h.depth > 0)){ skipped.push(`${label} (нулевая глубина)`); return; }
      let zBot = h.through ? g.z0 : Math.max(g.z0, g.z1 - Math.max(0, h.depth));
      const through = !!h.through || zBot <= g.z0 + 1e-9;
      if(through) zBot = g.z0;
      tryAdd({ kind: 'hole', label, x: h.x, y: h.y, r, zBot, through, rim: circle2D(h.x, h.y, r, HOLE_N) });
    });

    const SKIP_STEP = {
      face: 'торцевание не отражено в STEP',
      slot: 'паз не отражён в STEP',
      chamfer_outer: 'фаска не отражена в STEP',
      chamfer_hole: 'фаска не отражена в STEP',
      step: 'ступень не отражена в STEP'
    };

    ops.forEach((op, i) => {
      const label = `Операция ${i + 1}`;
      if(op.type === 'pocket'){
        if(!(op.w > 0.1 && op.h > 0.1) || !(op.depth > 0.1)){ skipped.push(`${label} (некорректные размеры)`); return; }
        const rr = M.effectivePocketRadius(op);
        let zBot = Math.max(g.z0, g.z1 - op.depth);
        const through = zBot <= g.z0 + 1e-9;
        if(through) zBot = g.z0;
        tryAdd({
          kind: 'pocket', label, x: op.x, y: op.y, w: op.w, h: op.h, r: rr, zBot, through,
          rim: M.roundedRectPoints(op.x, op.y, op.w, op.h, rr, 8)
        });
      } else if(op.type === 'hole' || op.type === 'thread'){
        if(!(op.d > 0.1)){ skipped.push(`${label} (некорректный диаметр)`); return; }
        const r = op.d / 2;
        if(!op.through && !(op.depth > 0)){ skipped.push(`${label} (нулевая глубина)`); return; }
        let zBot = op.through ? g.z0 : Math.max(g.z0, g.z1 - Math.max(0, op.depth));
        const through = !!op.through || zBot <= g.z0 + 1e-9;
        if(through) zBot = g.z0;
        tryAdd({ kind: 'hole', label, x: op.x, y: op.y, r, zBot, through, rim: circle2D(op.x, op.y, r, HOLE_N) });
      } else {
        skipped.push(`${label} (${SKIP_STEP[op.type] || 'тип не отражён в STEP'})`);
      }
    });

    return { included, skipped };
  }

  /* ---------- заготовка: призматические формы + вырезы ---------- */

  const ROUND_SEG = 10;
  const CYL_N = 64;
  const HOLE_N = 32;
  const REVOLVE_N = 36;

  function outlineFor(state, g){
    if(g.shape === 'box') return M.roundedRectPoints(g.cx, g.cy, g.w, g.h, g.rEff, ROUND_SEG);
    if(g.shape === 'cyl') return circle2D(g.cx, g.cy, g.R, CYL_N);
    if(g.shape === 'hex') return M.hexPoints(g.cx, g.cy, g.S);
    if(g.shape === 'prism') return g.points.map(p => ({ x: p.x, y: p.y }));
    return null;
  }

  function buildPrismatic(state, g, outline){
    const b = createBuilder();
    let out = outline.map(p => ({ x: p.x, y: p.y }));
    if(polygonArea(out) < 0) out.reverse();

    const z0 = g.z0, z1 = g.z1;
    const cutsSel = selectCuts(state, g, false);
    const cuts = cutsSel.included;

    const topOuter = out.map(p => ({ x: p.x, y: p.y, z: z1 }));
    const botOuter = out.map(p => ({ x: p.x, y: p.y, z: z0 }));
    const topInner = cuts.map(c => c.rim.map(p => ({ x: p.x, y: p.y, z: z1 })));
    const botInner = cuts.filter(c => c.through).map(c => c.rim.map(p => ({ x: p.x, y: p.y, z: z0 })));

    b.addFace({ x: 0, y: 0, z: 1 }, topOuter, topInner);
    b.addFace({ x: 0, y: 0, z: -1 }, botOuter, botInner);

    /* боковые стенки заготовки */
    for(let i = 0; i < out.length; i++){
      const p = out[i], q = out[(i + 1) % out.length];
      const dx = q.x - p.x, dy = q.y - p.y;
      if(Math.hypot(dx, dy) < 1e-7) continue;
      const n = norm({ x: dy, y: -dx, z: 0 });
      b.addFace(n, [
        { x: p.x, y: p.y, z: z1 }, { x: q.x, y: q.y, z: z1 },
        { x: q.x, y: q.y, z: z0 }, { x: p.x, y: p.y, z: z0 }
      ]);
    }

    /* стенки и донья вырезов (готовые отверстия + операции) */
    cuts.forEach(c => {
      const rim = c.rim;
      const nRim = rim.length;
      for(let k = 0; k < nRim; k++){
        const p0 = rim[k], p1 = rim[(k + 1) % nRim];
        let n;
        if(c.kind === 'hole'){
          const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
          n = norm({ x: c.x - mx, y: c.y - my, z: 0 });
        } else {
          const dx = p1.x - p0.x, dy = p1.y - p0.y;
          n = norm({ x: -dy, y: dx, z: 0 });
        }
        b.addFace(n, [
          { x: p0.x, y: p0.y, z: z1 }, { x: p1.x, y: p1.y, z: z1 },
          { x: p1.x, y: p1.y, z: c.zBot }, { x: p0.x, y: p0.y, z: c.zBot }
        ]);
      }
      if(!c.through){
        b.addFace({ x: 0, y: 0, z: 1 }, rim.map(p => ({ x: p.x, y: p.y, z: c.zBot })));
      }
    });

    return { builder: b, skipped: cutsSel.skipped };
  }

  /* ---------- заготовка: тело вращения (триангулированная поверхность) ---------- */

  function buildRevolve(state, g){
    const b = createBuilder();
    let prof = g.profile.map(p => ({ a: p.a, r: Math.max(0, p.r) }));
    /* профиль CCW в плоскости (a, r) */
    let area = 0;
    for(let i = 0; i < prof.length; i++){
      const p = prof[i], q = prof[(i + 1) % prof.length];
      area += p.a * q.r - q.a * p.r;
    }
    if(area < 0) prof.reverse();

    const p3 = (p, th) => g.axis === 'x'
      ? { x: p.a, y: p.r * Math.cos(th), z: p.r * Math.sin(th) }
      : { x: p.r * Math.cos(th), y: p.a, z: p.r * Math.sin(th) };

    const polys = [];
    for(let i = 0; i < prof.length; i++){
      const p = prof[i], q = prof[(i + 1) % prof.length];
      if(p.r < 1e-9 && q.r < 1e-9) continue; /* ребро на оси вращения */
      for(let k = 0; k < REVOLVE_N; k++){
        const t0 = Math.PI * 2 * k / REVOLVE_N;
        const t1 = Math.PI * 2 * (k + 1) / REVOLVE_N;
        const raw = [p3(p, t0), p3(q, t0), p3(q, t1), p3(p, t1)];
        const pts = [];
        raw.forEach(pt => {
          const last = pts[pts.length - 1];
          if(!last || Math.hypot(pt.x - last.x, pt.y - last.y, pt.z - last.z) > 1e-7) pts.push(pt);
        });
        if(pts.length > 1){
          const a0 = pts[0], a1 = pts[pts.length - 1];
          if(Math.hypot(a0.x - a1.x, a0.y - a1.y, a0.z - a1.z) <= 1e-7) pts.pop();
        }
        if(pts.length === 3){
          polys.push(pts);
        } else if(pts.length === 4){
          polys.push([pts[0], pts[1], pts[2]]);
          polys.push([pts[0], pts[2], pts[3]]);
        }
      }
    }

    const triArea = (a, c, d) => len(cross(sub(c, a), sub(d, a))) / 2;
    let tris = polys.filter(p => p.length === 3 && triArea(p[0], p[1], p[2]) > 1e-8);

    /* ориентация по знаку объёма */
    let vol = 0;
    tris.forEach(p => { vol += dot(p[0], cross(p[1], p[2])) / 6; });
    if(vol < 0){
      tris = tris.map(p => [p[0], p[2], p[1]]);
      vol = -vol;
    }

    tris.forEach(p => {
      const n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
      b.addFace(n, p);
    });

    return { builder: b, skipped: selectCuts(state, g, true).skipped };
  }

  function prepareSolid(state){
    if(!state || !state.stock) throw new Error('Заготовка не создана');
    const g = M.geom(state);
    if(!g) throw new Error('Не удалось построить геометрию');
    if(g.shape === 'revolve'){
      const r = buildRevolve(state, g);
      return { g, builder: r.builder, skipped: r.skipped };
    }
    const outline = outlineFor(state, g);
    if(!outline || outline.length < 3) throw new Error('Не удалось построить контур заготовки');
    const r = buildPrismatic(state, g, outline);
    return { g, builder: r.builder, skipped: r.skipped };
  }

  function checkSTEP(state){
    const prep = prepareSolid(state);
    const topo = prep.builder.buildTopology();
    return {
      ok: topo.errors.length === 0,
      errors: topo.errors,
      vertices: topo.vertices.length,
      edges: topo.edgeRecords.length,
      faces: topo.faces.length,
      volume: topo.volume,
      shape: prep.g.shape,
      skipped: prep.skipped
    };
  }

  /* ---------- запись STEP ---------- */

  function stepNum(v){
    const q = Math.round(v * 1e6) / 1e6;
    let s = Object.is(q, -0) ? '0' : String(q);
    if(!s.includes('.') && !s.includes('e') && !s.includes('E')) s += '.';
    return s;
  }
  function stepStr(s){
    return "'" + String(s).replace(/'/g, "''") + "'";
  }
  function pt3(p){
    return `${stepNum(p.x)},${stepNum(p.y)},${stepNum(p.z)}`;
  }
  function escStepName(s){
    return String(s).replace(/[^A-Za-z0-9_\-]+/g, '_').replace(/^_+|_+$/g, '') || 'zagotovka';
  }

  function buildSTEP(state){
    const prep = prepareSolid(state);
    const topo = prep.builder.buildTopology();
    if(topo.errors.length){
      throw new Error('оболочка не замкнута: ' + topo.errors[0]);
    }
    if(!(topo.vertices.length > 0 && topo.faces.length > 0)) throw new Error('пустая оболочка');

    const shapeTag = prep.g.shape === 'box' ? 'brick'
      : prep.g.shape === 'cyl' ? 'cylinder'
      : prep.g.shape === 'hex' ? 'hex'
      : prep.g.shape === 'prism' ? 'extrude'
      : 'revolve';
    const name = escStepName('zagotovka_' + shapeTag);

    const lines = [];
    const emit = s => { lines.push(s); return '#' + lines.length; };

    /* product */
    const appCtx = emit(`APPLICATION_CONTEXT('core data for automotive mechanical design processes')`);
    emit(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${appCtx})`);
    const prodCtx = emit(`PRODUCT_CONTEXT('',${appCtx},'mechanical')`);
    const product = emit(`PRODUCT(${stepStr(name)},${stepStr(name)},'',(${prodCtx}))`);
    const formation = emit(`PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE('','',${product},.NOT_KNOWN.)`);
    const defCtx = emit(`PRODUCT_DEFINITION_CONTEXT('part definition',${appCtx},'design')`);
    const prodDef = emit(`PRODUCT_DEFINITION('design','',${formation},${defCtx})`);
    const prodShape = emit(`PRODUCT_DEFINITION_SHAPE('','',${prodDef})`);
    emit(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${product}))`);

    /* вершины */
    const vpIds = topo.vertices.map(v => {
      const cp = emit(`CARTESIAN_POINT('',(${pt3(v)}))`);
      return emit(`VERTEX_POINT('',${cp})`);
    });

    /* рёбра */
    const edgeIndex = new Map();
    topo.edgeRecords.forEach((e, i) => {
      const key = e.start < e.end ? e.start + '-' + e.end : e.end + '-' + e.start;
      edgeIndex.set(key, i);
    });
    const edgeIds = topo.edgeRecords.map(e => {
      const a = topo.vertices[e.start], b = topo.vertices[e.end];
      const d = norm(sub(b, a));
      const cp = emit(`CARTESIAN_POINT('',(${pt3(a)}))`);
      const dc = emit(`DIRECTION('',(${stepNum(d.x)},${stepNum(d.y)},${stepNum(d.z)}))`);
      const vec = emit(`VECTOR('',${dc},1.)`);
      const line = emit(`LINE('',${cp},${vec})`);
      return emit(`EDGE_CURVE('',${vpIds[e.start]},${vpIds[e.end]},${line},.T.)`);
    });

    /* грани */
    const faceIds = [];
    topo.faces.forEach((f, fi) => {
      const bounds = [];
      topo.faceLoops[fi].forEach((ids, li) => {
        const oedges = [];
        for(let k = 0; k < ids.length; k++){
          const a = ids[k], b = ids[(k + 1) % ids.length];
          const key = a < b ? a + '-' + b : b + '-' + a;
          const ei = edgeIndex.get(key);
          if(ei === undefined) throw new Error('потеряно ребро грани');
          const rec = topo.edgeRecords[ei];
          const same = rec.start === a && rec.end === b;
          oedges.push(emit(`ORIENTED_EDGE('',*,*,${edgeIds[ei]},${same ? '.T.' : '.F.'})`));
        }
        const loop = emit(`EDGE_LOOP('',(${oedges.join(',')}))`);
        bounds.push(emit(li === 0
          ? `FACE_OUTER_BOUND('',${loop},.T.)`
          : `FACE_BOUND('',${loop},.T.)`));
      });
      const cp = emit(`CARTESIAN_POINT('',(${pt3(f.origin)}))`);
      const dz = emit(`DIRECTION('',(${stepNum(f.normal.x)},${stepNum(f.normal.y)},${stepNum(f.normal.z)}))`);
      const dx = emit(`DIRECTION('',(${stepNum(f.ref.x)},${stepNum(f.ref.y)},${stepNum(f.ref.z)}))`);
      const ax = emit(`AXIS2_PLACEMENT_3D('',${cp},${dz},${dx})`);
      const plane = emit(`PLANE('',${ax})`);
      faceIds.push(emit(`ADVANCED_FACE('',(${bounds.join(',')}),${plane},.T.)`));
    });

    const shell = emit(`CLOSED_SHELL('',(${faceIds.join(',')}))`);
    const solid = emit(`MANIFOLD_SOLID_BREP(${stepStr(name)},${shell})`);

    /* единицы измерения и контекст */
    const lenUnit = emit(`( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )`);
    const angUnit = emit(`( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )`);
    const solUnit = emit(`( NAMED_UNIT(*) SOLID_ANGLE_UNIT() SI_UNIT($,.STERADIAN.) )`);
    const unc = emit(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-5),${lenUnit},'DISTANCE_ACCURACY_VALUE','')`);
    const geomCtx = emit(`( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc})) GLOBAL_UNIT_ASSIGNED_CONTEXT((${lenUnit},${angUnit},${solUnit})) REPRESENTATION_CONTEXT('','') )`);

    const o0 = emit(`CARTESIAN_POINT('',(0.,0.,0.))`);
    const z0 = emit(`DIRECTION('',(0.,0.,1.))`);
    const x0 = emit(`DIRECTION('',(1.,0.,0.))`);
    const idPlace = emit(`AXIS2_PLACEMENT_3D('',${o0},${z0},${x0})`);
    const rep = emit(`ADVANCED_BREP_SHAPE_REPRESENTATION(${stepStr(name)},(${solid},${idPlace}),${geomCtx})`);
    emit(`SHAPE_DEFINITION_REPRESENTATION(${prodShape},${rep})`);

    const pad2 = n => String(n).padStart(2, '0');
    const now = new Date();
    const stamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;

    const out = [];
    out.push('ISO-10303-21;');
    out.push('HEADER;');
    out.push(`FILE_DESCRIPTION(('Zagotovka 3D - stock model (${prep.g.shape})'),'2;1');`);
    out.push(`FILE_NAME('${name}.stp','${stamp}',(''),(''),'Zagotovka 3D','Zagotovka 3D','');`);
    out.push(`FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));`);
    out.push('ENDSEC;');
    out.push('DATA;');
    lines.forEach((s, i) => out.push(`#${i + 1} = ${s};`));
    out.push('ENDSEC;');
    out.push('END-ISO-10303-21;');
    return {
      text: out.join('\n') + '\n',
      fileName: `${name}.stp`,
      skipped: prep.skipped,
      stats: { vertices: topo.vertices.length, edges: topo.edgeRecords.length, faces: topo.faces.length, volume: topo.volume }
    };
  }

  /* ---------- DXF R12: вид сверху со всеми операциями ---------- */

  function dxfNum(v){
    const q = Math.round(v * 1e6) / 1e6;
    return Object.is(q, -0) ? '0' : String(q);
  }

  function dxfText(state){
    if(!state || !state.stock) throw new Error('Заготовка не создана');
    const g = M.geom(state);
    const st = state.stock;
    const stock = state.stock;
    const stockHoles = Array.isArray(stock.holes) ? stock.holes : [];
    const elements = Array.isArray(stock.elements) ? stock.elements : [];
    const L = [];

    const pair = (code, val) => { L.push(String(code)); L.push(String(val)); };
    const line = (layer, x1, y1, x2, y2) => {
      pair(0, 'LINE'); pair(8, layer);
      pair(10, dxfNum(x1)); pair(20, dxfNum(y1)); pair(30, '0');
      pair(11, dxfNum(x2)); pair(21, dxfNum(y2)); pair(31, '0');
    };
    const circle = (layer, x, y, r) => {
      pair(0, 'CIRCLE'); pair(8, layer);
      pair(10, dxfNum(x)); pair(20, dxfNum(y)); pair(30, '0'); pair(40, dxfNum(r));
    };
    const text = (layer, x, y, h, s) => {
      pair(0, 'TEXT'); pair(8, layer);
      pair(10, dxfNum(x)); pair(20, dxfNum(y)); pair(30, '0');
      pair(40, dxfNum(h)); pair(1, s);
    };
    const poly = (layer, pts) => {
      for(let i = 0; i < pts.length; i++){
        const a = pts[i], b = pts[(i + 1) % pts.length];
        line(layer, a.x, a.y, b.x, b.y);
      }
    };

    pair(0, 'SECTION'); pair(2, 'HEADER');
    pair(9, '$ACADVER'); pair(1, 'AC1009');
    pair(9, '$INSUNITS'); pair(70, '4');
    pair(9, '$MEASUREMENT'); pair(70, '1');
    pair(0, 'ENDSEC');

    const layers = [['STOCK', 4], ['STOCK_HOLES', 3], ['STOCK_ELEMENTS', 6], ['OPERATIONS', 2], ['AXES', 1], ['TEXT', 7]];
    pair(0, 'SECTION'); pair(2, 'TABLES');
    pair(0, 'TABLE'); pair(2, 'LAYER'); pair(70, String(layers.length));
    layers.forEach(([name, color]) => {
      pair(0, 'LAYER'); pair(2, name); pair(70, '0'); pair(62, String(color)); pair(6, 'CONTINUOUS');
    });
    pair(0, 'ENDTAB');
    pair(0, 'ENDSEC');

    pair(0, 'SECTION'); pair(2, 'ENTITIES');

    /* контур заготовки */
    if(g.shape === 'box'){
      poly('STOCK', M.roundedRectPoints(g.cx, g.cy, g.w, g.h, g.rEff, 16));
    } else if(g.shape === 'cyl'){
      circle('STOCK', g.cx, g.cy, g.R);
    } else if(g.shape === 'hex'){
      poly('STOCK', M.hexPoints(g.cx, g.cy, g.S));
    } else if(g.shape === 'prism'){
      poly('STOCK', g.points);
    } else if(g.shape === 'revolve'){
      poly('STOCK', g.footprint);
    }

    /* готовые отверстия заготовки */
    stockHoles.forEach((h, i) => {
      circle('STOCK_HOLES', h.x, h.y, h.d / 2);
      (Array.isArray(h.steps) ? h.steps : []).forEach(st => circle('STOCK_HOLES', h.x, h.y, st.d / 2));
      const outerD = M.stockHoleMaxD(h);
      text('TEXT', h.x - 1.2, h.y - 1.2, Math.max(1.5, Math.min(3.5, outerD * 0.18)), 'G' + (i + 1));
    });

    /* элементы заготовки: выступы и вырезы (подписи латиницей — DXF R12 без кодовой страницы) */
    elements.forEach((el, i) => {
      const lbl = M.elementLabel(elements, i).replace('В', 'V').replace('У', 'U');
      if(el.shape === 'cyl'){
        const r = el.d / 2;
        circle('STOCK_ELEMENTS', el.x, el.y, r);
        text('TEXT', el.x - 1.2, el.y - 1.2, Math.max(1.5, Math.min(3.5, el.d * 0.18)), lbl);
      } else {
        poly('STOCK_ELEMENTS', M.elementFootprint(el, 16));
        text('TEXT', el.x - el.w / 2 + 1.5, el.y + el.h / 2 - 3.5, 2.5, lbl);
      }
    });

    /* операции обработки */
    state.ops.forEach((op, i) => {
      if(op.type === 'hole' || op.type === 'thread'){
        circle('OPERATIONS', op.x, op.y, op.d / 2);
        text('TEXT', op.x - 1.2, op.y - 1.2, Math.max(1.5, Math.min(3.5, op.d * 0.2)), String(i + 1));
      } else if(op.type === 'pocket'){
        const rr = M.effectivePocketRadius(op);
        poly('OPERATIONS', M.roundedRectPoints(op.x, op.y, op.w, op.h, rr, 12));
        text('TEXT', op.x - op.w / 2 + 1.5, op.y + op.h / 2 - 3.5, 2.5, String(i + 1));
      } else if(op.type === 'slot'){
        line('OPERATIONS', g.x0, op.y, g.x1, op.y);
        text('TEXT', g.x0 + 1.5, op.y + 1.5, 2.5, String(i + 1));
      } else if(op.type === 'chamfer_hole'){
        circle('OPERATIONS', op.x, op.y, op.edgeD / 2);
        text('TEXT', op.x - 1.2, op.y - 1.2, Math.max(1.5, Math.min(3.5, op.edgeD * 0.18)), String(i + 1));
      } else if(op.type === 'step'){
        circle('OPERATIONS', op.x, op.y, op.stepD / 2);
        circle('OPERATIONS', op.x, op.y, op.pilotD / 2);
        text('TEXT', op.x - 1.2, op.y - 1.2, Math.max(1.5, Math.min(3.5, op.stepD * 0.18)), String(i + 1));
      }
    });

    /* оси координат */
    const pad = Math.max(5, Math.max(g.x1 - g.x0, g.y1 - g.y0) * 0.06);
    line('AXES', g.x0 - pad, 0, g.x1 + pad, 0);
    line('AXES', 0, g.y0 - pad, 0, g.y1 + pad);
    text('TEXT', g.x1 + pad - 12, 1.5, 3, 'X');
    text('TEXT', 1.5, g.y1 + pad - 4, 3, 'Y');

    pair(0, 'ENDSEC');
    pair(0, 'EOF');

    return {
      text: L.join('\n') + '\n',
      fileName: 'zagotovka_top.dxf'
    };
  }

  window.ZagExport = { checkSTEP, buildSTEP, dxfText };
})();
