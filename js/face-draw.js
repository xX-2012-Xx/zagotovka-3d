/* Отрисовка фасок и скруглений по граням и рёбрам, подсветки выбранных граней/рёбер
   и добавленных поверхностей цветом заготовки. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const FC = window.ZagFaceCore;
  const STROKE = 'rgba(147,197,253,.95)';
  const STROKE_SOFT = 'rgba(147,197,253,.55)';
  const FILL = a => `rgba(125,211,252,${a})`;
  const CAV = 'rgba(12,44,84,.86)';
  const CAV2 = 'rgba(10,34,70,.95)';
  const SEL_COL = '#fde68a';
  const SEL_FILL = 'rgba(253,230,138,.16)';

  function poly(ctx, pts){
    if(!pts || !pts.length) return;
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
  }
  function P3(P, loop, z){ return loop.map(p => P({ x: p.x, y: p.y, z })); }
  function addFace(list, P, loop, z, fill, stroke){
    if(!loop || loop.length < 3) return;
    const pts = P3(P, loop, z);
    list.push({ pts, fill, stroke, depth: pts.reduce((a, p) => a + p.d, 0) / pts.length });
  }
  function addBand(list, P, loopA, zA, loopB, zB, fill, stroke){
    if(!loopA || !loopB || loopA.length !== loopB.length) return;
    const n = loopA.length;
    const A = P3(P, loopA, zA), B = P3(P, loopB, zB);
    for(let i = 0; i < n; i++){
      const j = (i + 1) % n;
      const pts = [A[i], A[j], B[j], B[i]];
      list.push({ pts, fill, stroke, depth: pts.reduce((a, p) => a + p.d, 0) / 4 });
    }
  }
  /* Грань по 3D-точкам {x,y,z}. */
  function addFace3(list, P, pts3, fill, stroke){
    if(!pts3 || pts3.length < 3) return;
    const pts = pts3.map(q => P({ x: q.x, y: q.y, z: q.z }));
    list.push({ pts, fill, stroke, depth: pts.reduce((a, p) => a + p.d, 0) / pts.length });
  }
  function addBand3(list, P, A, B, fill, stroke){
    if(!A || !B || A.length !== B.length) return;
    for(let i = 0; i < A.length; i++){
      const j = (i + 1) % A.length;
      const a1 = A[i], a2 = A[j], b1 = B[i], b2 = B[j];
      if(Math.abs(a1.x - b1.x) + Math.abs(a1.y - b1.y) + Math.abs(a1.z - b1.z) < 1e-7 &&
         Math.abs(a2.x - b2.x) + Math.abs(a2.y - b2.y) + Math.abs(a2.z - b2.z) < 1e-7) continue;
      const pts = [
        P({ x: a1.x, y: a1.y, z: a1.z }), P({ x: a2.x, y: a2.y, z: a2.z }),
        P({ x: b2.x, y: b2.y, z: b2.z }), P({ x: b1.x, y: b1.y, z: b1.z })
      ];
      list.push({ pts, fill, stroke, depth: pts.reduce((a, p) => a + p.d, 0) / 4 });
    }
  }
  function topLoopOf(geo, zTop){
    if(!geo) return null;
    const b = FC.geoLoops(geo, zTop);
    return b.loops[b.loops.length - 1];
  }
  function ptBySrc(loop, src){
    for(let i = 0; i < loop.length; i++) if(loop[i].src === src) return loop[i];
    return null;
  }
  function distXY(a, b){ return Math.hypot(a.x - b.x, a.y - b.y); }
  /* Чистые контуры фаски/скругления: верх, низ, нижняя граница и рёбра фасок на углах. */
  function strokeBevel3(ctx, P, geo, loops, stroke, dim){
    const base = geo.base, verts = geo.verts, n = base.length;
    const top = loops[loops.length - 1], low = loops[0];
    strokeLoop3(ctx, P, top, stroke, 1.3);
    /* нижняя граница фаски/скругления по сегментам, где профиль есть */
    for(let k = 0; k < low.length; k++){
      const a = low[k], b = low[(k + 1) % low.length];
      if((a.depth || 0) > 1e-6 && (b.depth || 0) > 1e-6 && distXY(a, b) > 1e-5){
        strokeSeg3(ctx, P, a, b, dim, 1.0);
      }
    }
    /* переходы к нетронутым сторонам: короткие линии на стыке */
    for(let i = 0; i < n; i++){
      const v = verts[i], a = verts[(i - 1 + n) % n], c = verts[(i + 1) % n];
      if(v.depth > 1e-6 && (!a.depth || !c.depth)){
        const lb = ptBySrc(low, i), lt = ptBySrc(top, i);
        if(lb && lt && distXY(lb, lt) > 1e-5) strokeSeg3(ctx, P, lb, lt, dim, 1.0);
      }
    }
    /* рёбра (митры) фаски только на острых углах: на скруглённых углах бруска
       и на дугах профиля рёбер нет */
    for(let i = 0; i < n; i++){
      const v = verts[i], a = verts[(i - 1 + n) % n], c = verts[(i + 1) % n];
      if(v.kind !== 'chamfer' || !(v.depth > 1e-6) || !(a.depth > 1e-6) || !(c.depth > 1e-6)) continue;
      const tm = FC.loopTurn(base, i);
      if(!tm || Math.abs(tm.turn) < 0.3) continue;
      const lb = ptBySrc(low, i), lt = ptBySrc(top, i);
      if(lb && lt && distXY(lb, lt) > 1e-5) strokeSeg3(ctx, P, lb, lt, dim, 1.0);
    }
  }
  function strokeLoop3(ctx, P, pts, color, lw, dash){
    if(!pts || pts.length < 2) return;
    ctx.save();
    if(dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 1.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((q, i) => {
      const p = P({ x: q.x, y: q.y, z: q.z });
      if(i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  function strokeSeg3(ctx, P, a, b, color, lw, dash){
    if(!a || !b) return;
    ctx.save();
    if(dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const pa = P({ x: a.x, y: a.y, z: a.z });
    const pb = P({ x: b.x, y: b.y, z: b.z });
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.restore();
  }
  function paintFaces(ctx, faces){
    faces.sort((a, b) => a.depth - b.depth);
    faces.forEach(f => {
      if(!f || !f.pts || f.pts.length < 3) return;
      poly(ctx, f.pts);
      if(f.fill){ ctx.fillStyle = f.fill; ctx.fill(); }
      /* без контура — запечатываем швы между полупрозрачными гранями цветом заливки */
      const st = f.stroke || f.fill;
      if(st){
        ctx.strokeStyle = st;
        ctx.lineWidth = f.stroke ? 1.1 : 0.8;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    });
  }
  /* Полупрозрачная заготовка/выступ без швов: непрозрачные грани на отдельном холсте,
     затем один раз с общей прозрачностью на основной холст. */
  let offCanvas = null, offContext = null;
  function compositeOffscreen(ctx, drawFn, alpha){
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    if(!offCanvas){
      offCanvas = document.createElement('canvas');
      offContext = offCanvas.getContext('2d');
    }
    if(offCanvas.width !== cw || offCanvas.height !== ch){
      offCanvas.width = cw; offCanvas.height = ch;
    }
    const tr = ctx.getTransform ? ctx.getTransform() : null;
    const sx = tr && tr.a ? tr.a : 1, sy = tr && tr.d ? tr.d : 1;
    offContext.setTransform(1, 0, 0, 1, 0, 0);
    offContext.clearRect(0, 0, cw, ch);
    offContext.setTransform(sx, 0, 0, sy, 0, 0);
    drawFn(offContext);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(offCanvas, 0, 0);
    ctx.restore();
  }
  function halo(ctx, text, x, y, color, align){
    ctx.save();
    ctx.font = 'bold 10.5px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4,6,18,.92)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /* ---------- заготовка: верхняя наружная кромка (грань целиком или отдельные рёбра) ---------- */
  function drawStock3D(ctx, P, g, state){
    const geo = FC.stockTopGeo(state, g, g);
    if(!geo || !g || g.shape === 'revolve') return false;
    const z0 = g.z0;
    const { loops, steps } = FC.geoLoops(geo, g.z1);
    const faces = [];
    const bot = loops[0].map(q => ({ x: q.x, y: q.y, z: z0 }));
    addFace3(faces, P, bot, 'rgb(66,118,152)', null);
    addBand3(faces, P, bot, loops[0], 'rgb(86,150,188)', null);
    for(let s = 0; s < loops.length - 1; s++){
      const t = (s + 0.5) / Math.max(1, steps);
      const r = Math.round(86 + (125 - 86) * t), g2 = Math.round(150 + (211 - 150) * t), b = Math.round(188 + (252 - 188) * t);
      addBand3(faces, P, loops[s], loops[s + 1], `rgb(${r},${g2},${b})`, null);
    }
    const top = loops[loops.length - 1];
    addFace3(faces, P, top, 'rgb(125,211,252)', null);
    compositeOffscreen(ctx, oc => paintFaces(oc, faces), 0.55);
    strokeBevel3(ctx, P, geo, loops, STROKE, 'rgba(147,197,253,.85)');
    return true;
  }

  function hasBossMods(state, i, g, el){
    if(!el || el.kind !== 'boss') return false;
    return !!(FC.elementTopGeo(state, g, i, el) || FC.bossAddRadius(state, i) > 0);
  }

  function drawBoss3D(ctx, P, g, el, label, bad, topZ, state, i){
    const geo = FC.elementTopGeo(state, g, i, el);
    const addR = FC.bossAddRadius(state, i);
    const fillA = bad ? 'rgb(160,70,88)' : 'rgb(95,165,205)';
    const fillHi = bad ? 'rgb(251,113,133)' : 'rgb(125,211,252)';
    const stroke = bad ? '#fb7185' : STROKE;
    const per = FC.elementLoop(el, 0);
    const zLo = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    const zHi = zLo + el.depth;
    const faces = [];
    if(addR > 0){
      const steps = 4;
      let prev = FC.elementLoop(el, -addR), prevZ = zLo;
      for(let k = 1; k <= steps; k++){
        const t = (k / steps) * Math.PI / 2;
        const expansion = addR * Math.cos(t);
        const z = zLo + addR * Math.sin(t);
        const loop = expansion <= 1e-9 ? per : FC.elementLoop(el, -expansion);
        addBand(faces, P, prev, prevZ, loop, z, bad ? 'rgb(150,72,88)' : 'rgb(108,180,218)', null);
        prev = loop; prevZ = z;
      }
    }
    let geoLoops = null;
    if(geo){
      const bv = FC.geoLoops(geo, zHi);
      geoLoops = bv.loops;
      const geomTop = geoLoops[geoLoops.length - 1];
      const bot = geoLoops[0].map(p => ({ x: p.x, y: p.y, z: zLo }));
      addBand3(faces, P, bot, geoLoops[0], fillA, null);
      for(let s = 0; s < geoLoops.length - 1; s++){
        const t = (s + 0.5) / Math.max(1, bv.steps);
        const r = bad ? Math.round(160 + (251 - 160) * t) : Math.round(95 + (125 - 95) * t);
        const g2 = bad ? Math.round(70 + (113 - 70) * t) : Math.round(165 + (211 - 165) * t);
        const b = bad ? Math.round(88 + (133 - 88) * t) : Math.round(205 + (252 - 205) * t);
        addBand3(faces, P, geoLoops[s], geoLoops[s + 1], `rgb(${r},${g2},${b})`, null);
      }
      addFace3(faces, P, geomTop, fillHi, null);
    } else {
      addBand(faces, P, per, zLo, per, zHi, fillA, null);
      addFace(faces, P, per, zHi, fillHi, null);
    }
    compositeOffscreen(ctx, oc => paintFaces(oc, faces), 0.55);
    if(geo && geoLoops){
      if(bad){
        const top = geoLoops[geoLoops.length - 1];
        strokeLoop3(ctx, P, top, stroke, 1.3);
        const low = geoLoops[0];
        for(let k = 0; k < low.length; k++){
          const a = low[k], b = low[(k + 1) % low.length];
          if((a.depth || 0) > 1e-6 && (b.depth || 0) > 1e-6 && distXY(a, b) > 1e-5) strokeSeg3(ctx, P, a, b, stroke, 0.95);
        }
      } else {
        strokeBevel3(ctx, P, geo, geoLoops, stroke, stroke);
      }
    } else {
      strokeLoop3(ctx, P, per.map(p => ({ x: p.x, y: p.y, z: zHi })), stroke, 1.3);
    }
    const c = P({ x: el.x, y: el.y, z: zHi });
    halo(ctx, label, c.x, c.y + 3.5, bad ? '#fb7185' : '#bae6fd');
  }

  /* Вырез: накладка-фаска/скругление по верхней кромке (расширение устья; грань или ребро). */
  function drawCutOverlay3D(ctx, P, state, g, el, i, topZ){
    const geo = FC.cutGeo(state, g, i, el);
    if(!geo) return;
    const zTop = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    const { loops, steps } = FC.geoLoops(geo, zTop);
    const faces = [];
    for(let s = 0; s < loops.length - 1; s++){
      const t = (s + 0.35) / Math.max(1, steps);
      const r = Math.round(10 + 14 * t), g2 = Math.round(34 + 26 * t), b = Math.round(70 + 36 * t);
      addBand3(faces, P, loops[s], loops[s + 1], `rgb(${r},${g2},${b})`, null);
    }
    paintFaces(ctx, faces);
    const top = loops[loops.length - 1];
    strokeLoop3(ctx, P, top, 'rgba(147,197,253,.85)', 1.15);
  }

  /* Отверстие: фаска/скругление по верхней кромке. */
  function drawHoleRim3D(ctx, P, state, g, hole, j, topZ){
    const prof = FC.holeMod(state, g, j);
    if(!prof) return;
    const r = Math.max(0.05, M.stockHoleTopD(hole) / 2);
    const zTop = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    const ring = (rad, z) => P3(P, M.circlePoints(hole.x, hole.y, Math.max(0.05, rad), 36), z);
    const faces = [];
    const addRing = (rA, zA, rB, zB) => {
      const A = ring(rA, zA), B = ring(rB, zB);
      for(let i = 0; i < A.length; i++){
        const j2 = (i + 1) % A.length;
        const pts = [A[i], A[j2], B[j2], B[i]];
        faces.push({ pts, fill: CAV, stroke: STROKE_SOFT, depth: pts.reduce((a, p) => a + p.d, 0) / 4 });
      }
    };
    if(prof.kind === 'chamfer'){
      addRing(r + prof.width, zTop, r, zTop - prof.depth);
    } else {
      const R = prof.radius;
      const steps = 4;
      let prevR = r + R, prevZ = zTop;
      for(let k = 1; k <= steps; k++){
        const t = (k / steps) * Math.PI / 2;
        const rad = r + R * Math.cos(t);
        const z = zTop - R * Math.sin(t);
        addRing(prevR, prevZ, rad, z);
        prevR = rad; prevZ = z;
      }
    }
    paintFaces(ctx, faces);
  }

  /* ---------- вид сверху: накладки ---------- */
  function drawStockTop(ctx, T, state, g){
    const geo = FC.stockTopGeo(state, g, g);
    if(!geo || !g || g.shape === 'revolve') return false;
    const outer = geo.base;
    const top = topLoopOf(geo, g.z1);
    ctx.save();
    poly(ctx, outer.map(p => T(p.x, p.y)));
    ctx.fillStyle = FILL(.16);
    ctx.fill();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = STROKE_SOFT;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.setLineDash([]);
    poly(ctx, top.map(p => T(p.x, p.y)));
    ctx.fillStyle = FILL(.42);
    ctx.fill();
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    ctx.stroke();
    /* рёбра фасок на углах в плане */
    const verts = geo.verts, n = verts.length;
    for(let i = 0; i < n; i++){
      const v = verts[i], a = verts[(i - 1 + n) % n], c = verts[(i + 1) % n];
      if(v.kind !== 'chamfer' || !(v.depth > 1e-6) || !(a.depth > 1e-6) || !(c.depth > 1e-6)) continue;
      const tmc = FC.loopTurn(outer, i);
      if(!tmc || Math.abs(tmc.turn) < 0.3) continue;
      const lt = ptBySrc(top, i);
      if(!lt) continue;
      const p0 = T(outer[i].x, outer[i].y), p1 = T(lt.x, lt.y);
      ctx.strokeStyle = 'rgba(147,197,253,.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  function drawElementTop(ctx, T, state, g, el, i){
    const pBoss = el.kind === 'boss' ? FC.elementTopGeo(state, g, i, el) : null;
    const pCut = el.kind === 'cut' ? FC.cutGeo(state, g, i, el) : null;
    const addR = el.kind === 'boss' ? FC.bossAddRadius(state, i) : 0;
    if(!pBoss && !pCut && !(addR > 0)) return;
    const per = FC.elementLoop(el, 0);
    ctx.save();
    if(el.kind === 'cut' && pCut){
      const outer = topLoopOf(pCut, g.z1);
      const a = outer.map(p => T(p.x, p.y));
      const b = per.slice().reverse().map(p => T(p.x, p.y));
      ctx.beginPath();
      a.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.closePath();
      b.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.closePath();
      ctx.fillStyle = CAV2;
      ctx.fill('evenodd');
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = STROKE;
      ctx.lineWidth = 1.6;
      poly(ctx, a); ctx.stroke();
      ctx.setLineDash([]);
      poly(ctx, per.map(p => T(p.x, p.y)));
      ctx.strokeStyle = STROKE_SOFT;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else if(el.kind === 'boss'){
      if(addR > 0){
        poly(ctx, FC.elementLoop(el, -addR).map(p => T(p.x, p.y)));
        ctx.fillStyle = FILL(.12);
        ctx.fill();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = STROKE_SOFT;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if(pBoss){
        const top = topLoopOf(pBoss, g.z1 + el.depth).map(p => T(p.x, p.y));
        poly(ctx, top);
        ctx.fillStyle = FILL(.30);
        ctx.fill();
        ctx.strokeStyle = STROKE;
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHoleTop(ctx, T, state, g, hole, j){
    const prof = FC.holeMod(state, g, j);
    if(!prof) return;
    const r = Math.max(0.05, M.stockHoleTopD(hole) / 2);
    const expand = prof.kind === 'chamfer' ? prof.width : prof.radius;
    const c = T(hole.x, hole.y);
    const sc = Math.hypot(T(1, 0).x - T(0, 0).x, T(1, 0).y - T(0, 0).y) || 1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(1, (r + expand) * sc), 0, Math.PI * 2);
    ctx.arc(c.x, c.y, Math.max(0.5, r * sc), 0, Math.PI * 2, true);
    ctx.fillStyle = CAV2;
    ctx.fill('evenodd');
    ctx.strokeStyle = STROKE;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- подсветка выбранных граней и рёбер ---------- */
  function getSelection(){
    try{ return window.ZagFaceTools && window.ZagFaceTools.getSelection ? window.ZagFaceTools.getSelection() : []; }
    catch(_){ return []; }
  }
  function drawEdgeSel3D(ctx, P, seg){
    const a = P({ x: seg.a.x, y: seg.a.y, z: seg.z });
    const b = P({ x: seg.b.x, y: seg.b.y, z: seg.z });
    ctx.save();
    ctx.strokeStyle = SEL_COL;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(4,6,18,.9)';
    ctx.lineWidth = 1.2;
    [a, b].forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, 4.6, 0, Math.PI * 2); ctx.stroke(); });
    ctx.restore();
  }
  function drawEdgeSelTop(ctx, T, seg){
    const a = T(seg.a.x, seg.a.y), b = T(seg.b.x, seg.b.y);
    ctx.save();
    ctx.strokeStyle = SEL_COL;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.fillStyle = SEL_COL;
    [a, b].forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
  }
  function drawSelection3D(ctx, P, state, g){
    const keys = getSelection();
    if(!keys.length || !state || !state.stock || !g) return;
    keys.forEach(key => {
      const pk = FC.parseKey(key);
      if(pk && pk.kind === 'edge'){
        const seg = FC.edgeSegment(state, g, key);
        if(seg) drawEdgeSel3D(ctx, P, seg);
        return;
      }
      const fc = FC.faceContour(state, g, key);
      if(!fc) return;
      const pts = (fc.pts || []).map(p => P({ x: p.x, y: p.y, z: fc.zTop }));
      if(pts.length < 3) return;
      ctx.save();
      poly(ctx, pts);
      ctx.fillStyle = SEL_FILL;
      ctx.fill();
      ctx.strokeStyle = SEL_COL;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });
  }
  function drawSelectionTop(ctx, T, state, g){
    const keys = getSelection();
    if(!keys.length || !state || !state.stock || !g) return;
    keys.forEach(key => {
      const pk = FC.parseKey(key);
      if(pk && pk.kind === 'edge'){
        const seg = FC.edgeSegment(state, g, key);
        if(seg) drawEdgeSelTop(ctx, T, seg);
        return;
      }
      const p = FC.parseKey(key);
      if(p && p.kind === 'stock' && p.part === 'side') return;
      const fc = FC.faceContour(state, g, key);
      if(!fc) return;
      const pts = (fc.pts || []).map(q => T(q.x, q.y));
      if(pts.length < 3) return;
      ctx.save();
      poly(ctx, pts);
      ctx.fillStyle = SEL_FILL;
      ctx.fill();
      ctx.strokeStyle = SEL_COL;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });
  }

  /* ---------- операция CAM «обработка грани» ---------- */
  function drawEdgeOp3D(ctx, P, state, g, op, i, col, fill){
    const keys = op.faces && op.faces.length ? op.faces : [];
    keys.forEach(key => {
      const fc = FC.faceContour(state, g, key);
      if(!fc) return;
      const pts = (fc.pts || []).map(p => P({ x: p.x, y: p.y, z: fc.zTop }));
      if(pts.length < 3) return;
      ctx.save();
      poly(ctx, pts);
      ctx.fillStyle = `rgba(${fill},.08)`;
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    });
  }
  function drawEdgeOpTop(ctx, T, state, g, op, i, col, hovered){
    const keys = op.faces && op.faces.length ? op.faces : [];
    let cx = 0, cy = 0, cn = 0;
    keys.forEach(key => {
      const fc = FC.faceContour(state, g, key);
      if(!fc) return;
      const pts = (fc.pts || []).map(p => T(p.x, p.y));
      if(pts.length < 3) return;
      ctx.save();
      poly(ctx, pts);
      ctx.fillStyle = hovered ? 'rgba(253,230,138,.2)' : 'rgba(251,191,36,.10)';
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = hovered ? '#fde68a' : col;
      ctx.lineWidth = hovered ? 2.4 : 1.6;
      ctx.stroke();
      ctx.restore();
      const bx = fc.pts.reduce((a, p) => a + p.x, 0) / fc.pts.length;
      const by = fc.pts.reduce((a, p) => a + p.y, 0) / fc.pts.length;
      const c = T(bx, by);
      cx += c.x; cy += c.y; cn++;
    });
    if(cn) halo(ctx, String(i + 1), cx / cn, cy / cn, hovered ? '#fde68a' : col);
  }

  window.ZagFaceDraw = {
    drawStock3D, hasBossMods, drawBoss3D, drawCutOverlay3D, drawHoleRim3D,
    drawStockTop, drawElementTop, drawHoleTop,
    drawSelection3D, drawSelectionTop, drawEdgeOp3D, drawEdgeOpTop
  };
})();
