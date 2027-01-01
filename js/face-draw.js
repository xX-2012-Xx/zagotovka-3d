/* Отрисовка фасок и скруглений по граням, подсветки выбранных граней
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
  function paintFaces(ctx, faces){
    faces.sort((a, b) => a.depth - b.depth);
    faces.forEach(f => {
      if(!f || !f.pts || f.pts.length < 3) return;
      poly(ctx, f.pts);
      if(f.fill){ ctx.fillStyle = f.fill; ctx.fill(); }
      if(f.stroke){ ctx.strokeStyle = f.stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
    });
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

  /* ---------- заготовка: верхняя наружная кромка ---------- */
  function drawStock3D(ctx, P, g, state){
    const prof = FC.stockCut(state, g, g);
    if(!prof || !g || g.shape === 'revolve') return false;
    const outer = FC.stockLoop(g, 0);
    const faces = [];
    const z0 = g.z0, z1 = g.z1;
    if(prof.kind === 'chamfer'){
      const zLow = z1 - prof.depth;
      const inset = FC.stockLoop(g, prof.width);
      addFace(faces, P, outer, z0, FILL(.37), STROKE);
      addBand(faces, P, outer, z0, outer, zLow, FILL(.42), STROKE);
      addBand(faces, P, outer, zLow, inset, z1, FILL(.42), STROKE);
      addFace(faces, P, inset, z1, FILL(.50), STROKE);
      paintFaces(ctx, faces);
      return true;
    }
    const R = prof.radius;
    const zLow = z1 - R;
    addFace(faces, P, outer, z0, FILL(.37), STROKE);
    addBand(faces, P, outer, z0, outer, zLow, FILL(.42), STROKE);
    let prev = outer;
    let prevZ = zLow;
    const steps = 4;
    for(let k = 1; k <= steps; k++){
      const t = (k / steps) * Math.PI / 2;
      const insetD = R * (1 - Math.cos(t));
      const z = z1 - R + R * Math.sin(t);
      const loop = k === steps ? FC.stockLoop(g, R) : FC.stockLoop(g, insetD);
      addBand(faces, P, prev, prevZ, loop, z, FILL(.42), STROKE);
      prev = loop; prevZ = z;
    }
    addFace(faces, P, FC.stockLoop(g, R), z1, FILL(.50), STROKE);
    paintFaces(ctx, faces);
    return true;
  }

  function hasBossMods(state, i, g, el){
    if(!el || el.kind !== 'boss') return false;
    return !!(FC.elementMod(state, g, i, el) || FC.bossAddRadius(state, i) > 0);
  }

  function drawBoss3D(ctx, P, g, el, label, bad, topZ, state, i){
    const prof = FC.elementMod(state, g, i, el);
    const addR = FC.bossAddRadius(state, i);
    const fillA = bad ? 'rgba(251,113,133,.20)' : FILL(.26);
    const stroke = bad ? '#fb7185' : STROKE;
    const per = FC.elementLoop(el, 0);
    const zLo = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    const zHi = zLo + el.depth;
    const faces = [];
    if(addR > 0){
      let prev = FC.elementLoop(el, -addR);
      let prevZ = zLo;
      addFace(faces, P, prev, prevZ, FILL(.22), STROKE_SOFT);
      const steps = 4;
      for(let k = 1; k <= steps; k++){
        const t = (k / steps) * Math.PI / 2;
        const expansion = addR * (1 - Math.cos(t));
        const z = zLo + addR * Math.sin(t);
        const loop = expansion <= 1e-9 ? per : FC.elementLoop(el, -expansion);
        addBand(faces, P, prev, prevZ, loop, z, FILL(.30), STROKE);
        prev = loop; prevZ = z;
      }
    }
    if(prof && prof.kind === 'chamfer'){
      const zLow = zHi - prof.depth;
      const top = FC.elementLoop(el, prof.width);
      addBand(faces, P, per, zLo, per, zLow, fillA, stroke);
      addBand(faces, P, per, zLow, top, zHi, fillA, stroke);
      addFace(faces, P, top, zHi, fillA, stroke);
    } else if(prof && prof.kind === 'fillet'){
      const R = prof.radius;
      const zLow = zHi - R;
      addBand(faces, P, per, zLo, per, zLow, fillA, stroke);
      let prev = per, prevZ = zLow;
      const steps = 4;
      for(let k = 1; k <= steps; k++){
        const t = (k / steps) * Math.PI / 2;
        const insetD = R * (1 - Math.cos(t));
        const z = zHi - R + R * Math.sin(t);
        const loop = k === steps ? FC.elementLoop(el, R) : FC.elementLoop(el, insetD);
        addBand(faces, P, prev, prevZ, loop, z, fillA, stroke);
        prev = loop; prevZ = z;
      }
      addFace(faces, P, FC.elementLoop(el, R), zHi, fillA, stroke);
    } else {
      addBand(faces, P, per, zLo, per, zHi, fillA, stroke);
      addFace(faces, P, per, zHi, fillA, stroke);
    }
    paintFaces(ctx, faces);
    const c = P({ x: el.x, y: el.y, z: zHi });
    halo(ctx, label, c.x, c.y + 3.5, bad ? '#fb7185' : '#bae6fd');
  }

  /* Вырез: накладка-фаска/скругление по верхней кромке (расширение устья). */
  function drawCutOverlay3D(ctx, P, state, g, el, i, topZ){
    const prof = FC.elementMod(state, g, i, el);
    if(!prof) return;
    const zTop = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    const per = FC.elementLoop(el, 0);
    const faces = [];
    if(prof.kind === 'chamfer'){
      const outer = FC.elementLoop(el, -prof.width);
      addBand(faces, P, outer, zTop, per, zTop - prof.depth, CAV, STROKE_SOFT);
    } else {
      const R = prof.radius;
      let prev = FC.elementLoop(el, -R);
      let prevZ = zTop;
      const steps = 4;
      for(let k = 1; k <= steps; k++){
        const t = (k / steps) * Math.PI / 2;
        const expansion = R * Math.cos(t);
        const z = zTop - R * Math.sin(t);
        const loop = expansion <= 1e-9 ? per : FC.elementLoop(el, -expansion);
        addBand(faces, P, prev, prevZ, loop, z, CAV, STROKE_SOFT);
        prev = loop; prevZ = z;
      }
    }
    paintFaces(ctx, faces);
  }

  /* Отверстие: фаска/скругление по верхней кромке. */
  function drawHoleRim3D(ctx, P, state, g, hole, j, topZ){
    const prof = FC.holeMod(state, g, j);
    if(!prof) return;
    const r = Math.max(0.05, M.stockHoleTopD(hole) / 2);
    const zTop = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    const ring = (rad, z) => ({ pts: P3(P, M.circlePoints(hole.x, hole.y, Math.max(0.05, rad), 36), z), z });
    const faces = [];
    const addRing = (rA, zA, rB, zB) => {
      const A = ring(rA, zA).pts, B = ring(rB, zB).pts;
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
    const prof = FC.stockCut(state, g, g);
    if(!prof || !g || g.shape === 'revolve') return false;
    const outer = FC.stockLoop(g, 0);
    const inset = FC.stockLoop(g, prof.width);
    ctx.save();
    poly(ctx, outer.map(p => T(p.x, p.y)));
    ctx.fillStyle = FILL(.16);
    ctx.fill();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = STROKE_SOFT;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.setLineDash([]);
    poly(ctx, inset.map(p => T(p.x, p.y)));
    ctx.fillStyle = FILL(.42);
    ctx.fill();
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return true;
  }

  function drawElementTop(ctx, T, state, g, el, i){
    const prof = FC.elementMod(state, g, i, el);
    const addR = el.kind === 'boss' ? FC.bossAddRadius(state, i) : 0;
    if(!prof && !(addR > 0)) return;
    const per = FC.elementLoop(el, 0);
    ctx.save();
    if(el.kind === 'cut' && prof){
      const outer = FC.elementLoop(el, -prof.width);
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
      if(prof){
        poly(ctx, FC.elementLoop(el, prof.width).map(p => T(p.x, p.y)));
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
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(1, (r + expand) * (T(1, 0).x - T(0, 0).x)), 0, Math.PI * 2);
    ctx.arc(c.x, c.y, Math.max(0.5, r * (T(1, 0).x - T(0, 0).x)), 0, Math.PI * 2, true);
    ctx.fillStyle = CAV2;
    ctx.fill('evenodd');
    ctx.strokeStyle = STROKE;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- подсветка выбранных граней ---------- */
  function getSelection(){
    try{ return window.ZagFaceTools && window.ZagFaceTools.getSelection ? window.ZagFaceTools.getSelection() : []; }
    catch(_){ return []; }
  }
  function drawSelection3D(ctx, P, state, g){
    const keys = getSelection();
    if(!keys.length || !state || !state.stock || !g) return;
    keys.forEach(key => {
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
  function edgeOpFaceKey(state, g, op){
    return op.faces && op.faces.length ? op.faces : [];
  }
  function drawEdgeOp3D(ctx, P, state, g, op, i, col, fill){
    const keys = edgeOpFaceKey(state, g, op);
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
    const keys = edgeOpFaceKey(state, g, op);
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
