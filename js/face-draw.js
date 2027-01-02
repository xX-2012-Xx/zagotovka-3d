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

  function solidFaces(sol, P, low, high){
    const out = [];
    sol.faces.forEach(f => {
      if(!f || f.length < 3) return;
      let za = 0; f.forEach(q => { za += q.z; }); za /= f.length;
      const t = Math.max(0, Math.min(1, (za - sol.bevelStartZ) / sol.bevelDepth));
      const r = Math.round(low[0] + (high[0] - low[0]) * t);
      const g2 = Math.round(low[1] + (high[1] - low[1]) * t);
      const b = Math.round(low[2] + (high[2] - low[2]) * t);
      const pts = f.map(q => P(q));
      out.push({ pts, fill: `rgb(${r},${g2},${b})`, stroke: null, depth: pts.reduce((a, q) => a + q.d, 0) / pts.length });
    });
    return out;
  }
  function strokePoly3(ctx, P, pts, color, lw){
    if(!pts || pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 1.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((q, i) => {
      const p = P(q);
      if(i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }
  function strokeSolidLines(ctx, P, sol, color, lw){
    if(!sol || !sol.lines) return;
    sol.lines.forEach(line => strokePoly3(ctx, P, line, color, lw));
  }
  /* ---------- заготовка: точные сечения по Z (фаски/скругления на рёбрах) ---------- */
  function addCap3(faces, P, loop, z, fill){
    const pts3 = loop.map(p => ({ x: p.x, y: p.y, z }));
    addFace3(faces, P, pts3, fill, null);
  }
  /* Силуэт тела (граница «заготовка/фон»): рёбра между видимыми и невидимыми гранями. */
  function strokeSilhouette(ctx, P, faces3, center, color, lw, includeTop, includeBottom){
    const o = P({ x: 0, y: 0, z: 0 });
    const ex = P({ x: 1, y: 0, z: 0 }), ey = P({ x: 0, y: 1, z: 0 }), ez = P({ x: 0, y: 0, z: 1 });
    const vx = ex.d - o.d, vy = ey.d - o.d, vz = ez.d - o.d;
    const polys = [];
    faces3.forEach(f => { if(f && f.length >= 3) polys.push(f); });
    if(includeTop) polys.push(includeTop);
    if(includeBottom) polys.push(includeBottom);
    const vis = new Array(polys.length);
    polys.forEach((fp, idx) => {
      let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
      for(let i = 0; i < fp.length; i++){
        const a = poly[i], b = poly[(i + 1) % fp.length];
        nx += (a.y - b.y) * (a.z + b.z);
        ny += (a.z - b.z) * (a.x + b.x);
        nz += (a.x - b.x) * (a.y + b.y);
        cx += a.x; cy += a.y; cz += a.z;
      }
      cx /= fp.length; cy /= fp.length; cz /= fp.length;
      if(nx * (cx - center.x) + ny * (cy - center.y) + nz * (cz - center.z) < 0){ nx = -nx; ny = -ny; nz = -nz; }
      vis[idx] = nx * vx + ny * vy + nz * vz > 1e-7;
    });
    const keyOf = p => Math.round(p.x * 1e4) + "," + Math.round(p.y * 1e4) + "," + Math.round(p.z * 1e4);
    const edgeMap = new Map();
    polys.forEach((fp, idx) => {
      for(let i = 0; i < fp.length; i++){
        const a = poly[i], b = poly[(i + 1) % fp.length];
        const ka = keyOf(a), kb = keyOf(b);
        if(ka === kb) continue;
        const key = ka < kb ? ka + "|" + kb : kb + "|" + ka;
        let arr = edgeMap.get(key);
        if(!arr){ arr = []; edgeMap.set(key, arr); }
        arr.push({ vis: vis[idx], a, b });
      }
    });
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 1.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    edgeMap.forEach(arr => {
      if(arr.length < 2) return;
      const anyVis = arr.some(e => e.vis), anyHid = arr.some(e => !e.vis);
      if(!(anyVis && anyHid)) return;
      const a = P(arr[0].a), b = P(arr[0].b);
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  /* Видимые рёбра боковой поверхности: нижние рёбра видимых сторон и вертикальные рёбра/силуэт. */
  function strokeBodyOutline(ctx, P, sol, color, lw){
    const base = sol.base, z0 = sol.bottomZ;
    if(!base || base.length < 3 || !sol.baseHeights) return;
    const o = P({ x: 0, y: 0, z: 0 });
    const ex = P({ x: 1, y: 0, z: 0 }), ey = P({ x: 0, y: 1, z: 0 });
    const vx = ex.d - o.d, vy = ey.d - o.d;
    const orient = FC.signedArea(base) >= 0 ? 1 : -1;
    const n = base.length;
    const normals = [];
    for(let i = 0; i < n; i++){
      const a = base[i], b = base[(i + 1) % n];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      const nx = orient > 0 ? dy / l : -dy / l;
      const ny = orient > 0 ? -dx / l : dx / l;
      normals.push({ x: nx, y: ny });
    }
    const vis = normals.map(nm => nm.x * vx + nm.y * vy > 1e-6);
    for(let i = 0; i < n; i++){
      if(!vis[i]) continue;
      const a = base[i], b = base[(i + 1) % n];
      strokePoly3(ctx, P, [{ x: a.x, y: a.y, z: z0 }, { x: b.x, y: b.y, z: z0 }], color, lw);
    }
    for(let i = 0; i < n; i++){
      const prev = (i - 1 + n) % n;
      if(!vis[i] && !vis[prev]) continue;
      const n1 = normals[prev], n2 = normals[i];
      const dot = n1.x * n2.x + n1.y * n2.y;
      const silhouette = vis[i] !== vis[prev];
      if(!silhouette && dot > Math.cos(0.35)) continue;
      const p = base[i];
      const h = sol.baseHeights[i] != null ? sol.baseHeights[i] : sol.topZ;
      strokePoly3(ctx, P, [{ x: p.x, y: p.y, z: z0 }, { x: p.x, y: p.y, z: h }], color, lw);
    }
  }
  function drawStock3D(ctx, P, g, state){
    if(!g || g.shape === 'revolve' || !window.ZagFaceSolid) return false;
    const sol = window.ZagFaceSolid.stockSolid(state, g, g);
    if(!sol) return false;
    const faces = solidFaces(sol, P, [86, 150, 188], [125, 211, 252]);
    const bot = sol.levels[0];
    const top = sol.levels[sol.levels.length - 1];
    const botC = P({ x: (sol.base.length ? sol.base.reduce((a, p) => a + p.x, 0) / sol.base.length : 0), y: (sol.base.length ? sol.base.reduce((a, p) => a + p.y, 0) / sol.base.length : 0), z: bot.z });
    const topC = P({ x: top.pts.reduce((a, p) => a + p.x, 0) / top.pts.length, y: top.pts.reduce((a, p) => a + p.y, 0) / top.pts.length, z: top.z });
    if(topC.d >= botC.d) addCap3(faces, P, top.pts, top.z, 'rgb(125,211,252)');
    else addCap3(faces, P, bot.pts, bot.z, 'rgb(66,118,152)');
    compositeOffscreen(ctx, oc => paintFaces(oc, faces), 0.55);
    strokeLoop3(ctx, P, top.pts.map(p => ({ x: p.x, y: p.y, z: top.z })), STROKE, 1.3);
    strokeBodyOutline(ctx, P, sol, 'rgba(147,197,253,.88)', 1.15);
    const solidCenter = { x: sol.base.reduce((a, q) => a + q.x, 0) / sol.base.length, y: sol.base.reduce((a, q) => a + q.y, 0) / sol.base.length, z: (sol.bottomZ + sol.topZ) / 2 };
    strokeSilhouette(ctx, P, sol.faces, solidCenter, 'rgba(147,197,253,.95)', 1.25, top.pts.map(p => ({ x: p.x, y: p.y, z: top.z })), sol.levels[0].pts.map(p => ({ x: p.x, y: p.y, z: sol.levels[0].z })));
    strokeSolidLines(ctx, P, sol, 'rgba(147,197,253,.78)', 1.0);
    return true;
  }

  function hasBossMods(state, i, g, el){
    if(!el || el.kind !== 'boss') return false;
    return !!(FC.elementTopGeo(state, g, i, el) || FC.bossAddRadius(state, i) > 0);
  }

  function drawBoss3D(ctx, P, g, el, label, bad, topZ, state, i){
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
    const sol = window.ZagFaceSolid ? window.ZagFaceSolid.elementSolid(state, g, i, el, { bottomZ: zLo, topZ: zHi }) : null;
    if(sol){
      const lo = bad ? [160, 70, 88] : [95, 165, 205];
      const hi = bad ? [251, 113, 133] : [125, 211, 252];
      solidFaces(sol, P, lo, hi).forEach(f => faces.push(f));
      const top = sol.levels[sol.levels.length - 1];
      addCap3(faces, P, top.pts, top.z, fillHi);
    } else {
      addBand(faces, P, per, zLo, per, zHi, fillA, null);
      addFace(faces, P, per, zHi, fillHi, null);
    }
    compositeOffscreen(ctx, oc => paintFaces(oc, faces), 0.55);
    if(sol){
      const top = sol.levels[sol.levels.length - 1];
      strokeLoop3(ctx, P, top.pts.map(p => ({ x: p.x, y: p.y, z: top.z })), stroke, 1.3);
      const bc = { x: sol.base.reduce((a, q) => a + q.x, 0) / sol.base.length, y: sol.base.reduce((a, q) => a + q.y, 0) / sol.base.length, z: (sol.bottomZ + sol.topZ) / 2 };
      strokeSilhouette(ctx, P, sol.faces, bc, stroke, 1.2, top.pts.map(p => ({ x: p.x, y: p.y, z: top.z })), null);
      strokeSolidLines(ctx, P, sol, stroke, 1.0);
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
    if(!g || g.shape === 'revolve' || !window.ZagFaceSolid) return false;
    const sol = window.ZagFaceSolid.stockSolid(state, g, g);
    if(!sol) return false;
    const outer = sol.base;
    const top = sol.topLoop;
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
    if(sol.lines){
      ctx.strokeStyle = 'rgba(147,197,253,.78)';
      ctx.lineWidth = 1.0;
      ctx.lineJoin = 'round';
      sol.lines.forEach(line => {
        if(!line || line.length < 2) return;
        ctx.beginPath();
        line.forEach((q, k) => { const p = T(q.x, q.y); if(k) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
        ctx.stroke();
      });
    }
    ctx.restore();
    return true;
  }

  function drawElementTop(ctx, T, state, g, el, i){
    const pBoss = el.kind === 'boss' ? FC.elementTopGeo(state, g, i, el) : null;
    const pCut = el.kind === 'cut' ? FC.cutGeo(state, g, i, el) : null;
    const addR = el.kind === 'boss' ? FC.bossAddRadius(state, i) : 0;
    const bSol = el.kind === 'boss' && window.ZagFaceSolid
      ? window.ZagFaceSolid.elementSolid(state, g, i, el, { bottomZ: g.z1, topZ: g.z1 + el.depth }) : null;
    if(!pBoss && !pCut && !(addR > 0) && !bSol) return;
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
      if(pBoss || bSol){
        const top = (bSol ? bSol.topLoop : topLoopOf(pBoss, g.z1 + el.depth)).map(p => T(p.x, p.y));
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
