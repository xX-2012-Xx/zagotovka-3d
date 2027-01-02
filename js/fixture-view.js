/* Диметрический вид шага «Зажим»: стол, тиски, заготовка (с поворотом по X/Y/Z), прижимы. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const F = window.ZagFixture;
  const FONT = '"Segoe UI", system-ui, sans-serif';

  function poly(ctx, pts){
    ctx.beginPath();
    pts.forEach((p, i) => { if(i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    ctx.closePath();
  }

  function boxFaces(list, x0, x1, y0, y1, z0, z1, style){
    const v = [
      { x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x0, y: y1, z: z0 },
      { x: x0, y: y0, z: z1 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }
    ];
    const idx = [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [0, 3, 2, 1]];
    idx.forEach((f, fi) => {
      list.push({
        pts: f.map(i => v[i]),
        fill: fi === 0 ? style.top : style.side,
        stroke: style.stroke, line: style.line || 1, alpha: style.alpha == null ? 1 : style.alpha
      });
    });
  }

  function prismFaces(list, basePts, z0, z1, transform, style){
    const tp = (p, z) => transform ? transform({ x: p.x, y: p.y, z }) : { x: p.x, y: p.y, z };
    const top = basePts.map(p => tp(p, z1));
    const bot = basePts.map(p => tp(p, z0));
    list.push({ pts: top, fill: style.top, stroke: style.stroke, line: style.line || 1, alpha: style.alpha == null ? 1 : style.alpha });
    list.push({ pts: bot, fill: style.side, stroke: style.stroke, line: style.line || 1, alpha: style.alpha == null ? 1 : style.alpha });
    for(let i = 0; i < basePts.length; i++){
      const j = (i + 1) % basePts.length;
      list.push({ pts: [bot[i], bot[j], top[j], top[i]], fill: style.side, stroke: style.stroke, line: style.line || 1, alpha: style.alpha == null ? 1 : style.alpha });
    }
  }

  function stockBasePoints(g){
    if(g.shape === 'box') return M.stockPerimeterPoints(g).map(p => ({ x: p.x, y: p.y }));
    if(g.shape === 'cyl') return M.circlePoints(g.cx, g.cy, g.R, 28).map(p => ({ x: p.x, y: p.y }));
    if(g.shape === 'hex') return M.hexPoints(g.cx, g.cy, g.S).map(p => ({ x: p.x, y: p.y }));
    if(g.shape === 'prism') return g.points.map(p => ({ x: p.x, y: p.y }));
    if(g.shape === 'revolve') return g.footprint.map(p => ({ x: p.x, y: p.y }));
    return [];
  }

  function draw3D(canvas, state, view){
    const V = window.ZagViews;
    const fit = V.fitCanvas(canvas);
    const ctx = fit.ctx, W = fit.W, H = fit.H;
    ctx.clearRect(0, 0, W, H);
    if(!state || !state.stock) return null;
    const g = M.geom(state);
    const fx = state.fixture || {};
    const type = fx.type === 'vise' ? 'vise' : (fx.type === 'chuck' ? 'chuck' : 'clamps');
    const v = fx.vise || {};
    const rot = v.rot || { x: 0, y: 0, z: 0 };
    let vis = null, chk = null, gb = g, pads = [];
    if(type === 'vise'){
      const ve = F.viseEffective(fx);
      vis = F.viseGeometry(ve.v, g);
      pads = ve.parallels;
      gb = vis.stock;
    } else if(type === 'chuck' && fx.chuck){
      chk = F.chuckGeometry(fx.chuck, g);
    }
    const clamps = Array.isArray(fx.clamps) ? fx.clamps : [];
    const parallels = type === 'clamps' && fx.onParallels !== false && Array.isArray(fx.parallels) ? fx.parallels : [];
    const tableFaces = [], faces = [];
    const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2, cz = (g.z0 + g.z1) / 2;
    const rotPt = p => {
      const q = F.rotXYZ(p.x - cx, p.y - cy, p.z - cz, rot);
      return { x: q.x + cx, y: q.y + cy, z: q.z + cz };
    };

    /* стол: X длиннее Y (700 × 400); тиски/патрон ставятся по своим отступам от краёв */
    const TX = Math.max(100, Number(v.tableX) || 700);
    const TY = Math.max(100, Number(v.tableY) || 400);
    let tableTop, tableX0, tableYc;
    const numOr = (z, d) => Number.isFinite(Number(z)) ? Number(z) : d;
    if(type === 'vise'){
      const offX = Math.max(0, numOr(v.offsetX, 50)), offY = Math.max(0, numOr(v.offsetY, 50));
      tableTop = vis.platformBottom;
      tableX0 = vis.platform.x0 - offX;
      tableYc = vis.platform.y0 - offY + TY / 2;
    } else if(type === 'chuck' && chk){
      tableTop = chk.z0;
      tableX0 = chk.cx - chk.posX;
      tableYc = chk.cy - chk.posY + TY / 2;
    } else {
      const parH = fx.onParallels !== false ? Math.max(0, Number(fx.parallelH) || 0) : 0;
      tableTop = g.z0 - parH;
      tableX0 = cx - TX / 2;
      tableYc = cy;
    }
    const tableY0 = tableYc - TY / 2;
    boxFaces(tableFaces, tableX0, tableX0 + TX, tableY0, tableY0 + TY, tableTop - 24, tableTop,
      { top: '#111a33', side: '#080c20', stroke: 'rgba(100,116,139,.55)', line: 1.2, alpha: 0.9 });

    if(type === 'vise'){
      boxFaces(faces, vis.platform.x0, vis.platform.x1, vis.platform.y0, vis.platform.y1, vis.platform.z0, vis.platform.z1,
        { top: 'rgba(234,179,8,.24)', side: 'rgba(161,98,7,.15)', stroke: 'rgba(253,224,71,.42)', line: 1.2, alpha: 0.6 });
      vis.jaws.forEach(j => boxFaces(faces, j.x0, j.x1, j.y0, j.y1, j.z0, j.z1,
        { top: 'rgba(253,224,71,.50)', side: 'rgba(202,138,4,.30)', stroke: '#fef9c3', line: 1.5, alpha: 0.62 }));
      pads.forEach(pr => boxFaces(faces, pr.x - pr.w / 2, pr.x + pr.w / 2, pr.y - pr.d / 2, pr.y + pr.d / 2, vis.platformTop, vis.stock.z0,
        { top: 'rgba(74,222,128,.58)', side: 'rgba(22,163,74,.44)', stroke: '#86efac', line: 1.5, alpha: 0.9 }));
    } else if(type === 'chuck' && chk){
      prismFaces(faces, M.circlePoints(chk.cx, chk.cy, chk.R, 28), chk.z0, chk.z1, null,
        { top: 'rgba(234,179,8,.24)', side: 'rgba(161,98,7,.15)', stroke: 'rgba(253,224,71,.25)', line: 1, alpha: 0.62 });
      chk.jaws.forEach(j => prismFaces(faces, j.points, chk.z1, chk.jawTop, null,
        { top: 'rgba(253,224,71,.50)', side: 'rgba(202,138,4,.30)', stroke: '#fef9c3', line: 1.5, alpha: 0.66 }));
    } else {
      parallels.forEach(pr => boxFaces(faces, pr.x - pr.w / 2, pr.x + pr.w / 2, pr.y - pr.d / 2, pr.y + pr.d / 2, tableTop, g.z0,
        { top: 'rgba(74,222,128,.55)', side: 'rgba(22,163,74,.42)', stroke: '#86efac', line: 1.4, alpha: 0.9 }));
    }

    /* прижимы: от основания (стол/платформа) до Z верха */
    const clampBase = type === 'vise' ? vis.platformTop : (type === 'chuck' && chk ? chk.z1 : tableTop);
    clamps.forEach(c => boxFaces(faces, c.x - c.w / 2, c.x + c.w / 2, c.y - c.d / 2, c.y + c.d / 2,
      Math.min(clampBase, c.zTop - 0.5), c.zTop,
      { top: 'rgba(196,181,253,.55)', side: 'rgba(124,58,237,.45)', stroke: '#ddd6fe', line: 1.5, alpha: 0.85 }));

    /* заготовка: повёрнутая призма/цилиндр */
    const stockXf = (type === 'vise' || type === 'chuck') ? rotPt : null;
    prismFaces(faces, stockBasePoints(g), g.z0, g.z1, stockXf,
      { top: 'rgba(56,189,248,.80)', side: 'rgba(2,132,199,.68)', stroke: '#bae6fd', line: 1.8, alpha: 1 });

    /* выступы заготовки — часть модели, цветом заготовки (как в 3D-виде) */
    const elements = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    elements.forEach(el => {
      if(!el || el.disabled || el.kind !== 'boss') return;
      const per = M.elementFootprint(el, 24).map(p => ({ x: p.x, y: p.y }));
      const depth = Math.max(0.1, Number(el.depth) || 0);
      prismFaces(faces, per, g.z1, g.z1 + depth, stockXf,
        { top: 'rgba(56,189,248,.80)', side: 'rgba(2,132,199,.68)', stroke: '#bae6fd', line: 1.5, alpha: 1 });
    });

    /* камера как в основном 3D-виде */
    const az = view.az * Math.PI / 180;
    const el = Math.max(-85, Math.min(85, view.el)) * Math.PI / 180;
    const dx = Math.cos(el) * Math.cos(az), dy = Math.cos(el) * Math.sin(az), dz = Math.sin(el);
    const rx = -Math.sin(az), ry = Math.cos(az);
    const ux = -dz * Math.cos(az), uy = -dz * Math.sin(az), uz = Math.cos(el);
    const scx = gb.cx, scy = gb.cy, scz = (gb.z0 + gb.z1) / 2;
    const loc = p => {
      const qx = p.x - scx, qy = p.y - scy, qz = p.z - scz;
      return { u: qx * rx + qy * ry, v: qx * ux + qy * uy + qz * uz, d: qx * dx + qy * dy + qz * dz };
    };
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    tableFaces.concat(faces).forEach(f => f.pts.forEach(p => {
      const l = loc(p);
      if(l.u < minU) minU = l.u; if(l.u > maxU) maxU = l.u;
      if(l.v < minV) minV = l.v; if(l.v > maxV) maxV = l.v;
    }));
    const spanU = Math.max(1e-6, maxU - minU), spanV = Math.max(1e-6, maxV - minV);
    const scale = Math.min(Math.max(40, W - 56) / spanU, Math.max(40, H - 64) / spanV) * view.zoom;
    const ox = W / 2 - ((minU + maxU) / 2) * scale + (Number(view.panX) || 0);
    const oy = H / 2 + ((minV + maxV) / 2) * scale + (Number(view.panY) || 0);
    const P = p => {
      const l = loc(p);
      return { x: ox + l.u * scale, y: oy - l.v * scale, d: l.d };
    };

    const prep = arr => {
      arr.forEach(f => { f.proj = f.pts.map(P); f.depth = f.proj.reduce((a, q) => a + q.d, 0) / f.proj.length; });
      arr.sort((a, b) => a.depth - b.depth);
      return arr;
    };
    const paint = arr => arr.forEach(f => {
      ctx.save();
      ctx.globalAlpha = f.alpha;
      poly(ctx, f.proj);
      ctx.fillStyle = f.fill;
      ctx.fill();
      ctx.strokeStyle = f.stroke;
      ctx.lineWidth = f.line;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    });
    prep(tableFaces); prep(faces);
    /* стол — отдельный нижний слой (сверху камеры он всегда позади оснастки и заготовки) */
    if(Math.sin(el) >= 0){ paint(tableFaces); paint(faces); }
    else { paint(faces); paint(tableFaces); }

    /* G53: машинный ноль в левом ближнем углу стола */
    const g53 = { x: tableX0, y: tableY0, z: tableTop };
    const o53 = P(g53);
    const axL = 46;
    const axis53 = [
      [{ x: g53.x + axL, y: g53.y, z: g53.z }, '#fb7185', 'X'],
      [{ x: g53.x, y: g53.y + axL, z: g53.z }, '#4ade80', 'Y'],
      [{ x: g53.x, y: g53.y, z: g53.z + axL }, '#60a5fa', 'Z']
    ];
    ctx.save();
    axis53.forEach(([to, color, name]) => {
      const p = P(to);
      const a = Math.atan2(p.y - o53.y, p.x - o53.x);
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(o53.x, o53.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 8 * Math.cos(a - 0.42), p.y - 8 * Math.sin(a - 0.42));
      ctx.lineTo(p.x - 8 * Math.cos(a + 0.42), p.y - 8 * Math.sin(a + 0.42));
      ctx.closePath(); ctx.fill();
      ctx.font = 'bold 11px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,7,20,.9)';
      const lx = p.x + 10 * Math.cos(a), ly = p.y + 10 * Math.sin(a);
      ctx.strokeText(name, lx, ly); ctx.fillStyle = color; ctx.fillText(name, lx, ly);
    });
    ctx.beginPath(); ctx.arc(o53.x, o53.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#050814'; ctx.stroke();
    ctx.font = 'bold 11px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,7,20,.9)'; ctx.strokeText('G53 · X0 Y0 Z0', o53.x + 10, o53.y + 18);
    ctx.fillStyle = '#fde68a'; ctx.fillText('G53 · X0 Y0 Z0', o53.x + 10, o53.y + 18);
    ctx.restore();

    /* подписи */
    const label = type === 'vise'
      ? `Стол ${TX} × ${TY} (X × Y) · тиски: зажим вдоль ${v.orientation === 'y' ? 'Y' : 'X'} · зазор ${M.fmt(v.gap || 0)} мм`
      : (type === 'chuck' && chk
        ? `Стол ${TX} × ${TY} (X × Y) · патрон Ø${M.fmt(chk.dia)} · X ${M.fmt(chk.posX)} Y ${M.fmt(chk.posY)}`
        : `Стол ${TX} × ${TY} (X × Y) · прижимы`);
    const leg = [['заготовка', '#7dd3fc'], ['подкладки', '#86efac'], [type === 'chuck' ? 'патрон' : 'тиски', '#fde047'], ['прижимы', '#c4b5fd']];
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'left';
    let lx = 18;
    leg.forEach(([name, col]) => {
      const w = ctx.measureText(name).width;
      ctx.fillStyle = 'rgba(7,10,26,.72)';
      ctx.fillRect(lx - 4, H - 62, w + 24, 18);
      ctx.fillStyle = col;
      ctx.fillRect(lx, H - 57, 9, 9);
      ctx.fillStyle = '#e2e8f5';
      ctx.fillText(name, lx + 13, H - 48);
      lx += w + 30;
    });
    ctx.font = '11.5px ' + FONT;
    ctx.fillStyle = 'rgba(7,10,26,.72)';
    const tw = ctx.measureText(label).width + 16;
    ctx.fillRect(12, H - 34, tw, 24);
    ctx.fillStyle = '#c4b5fd';
    ctx.fillText(label, 20, H - 18);
    return { W, H, pick: () => null, table: { x: TX, y: TY, x0: tableX0, y0: tableY0 }, viseX0: type === 'vise' ? vis.platform.x0 : null, viseY0: type === 'vise' ? vis.platform.y0 : null, chuck: chk ? { cx: chk.cx, cy: chk.cy, dia: chk.dia, posX: chk.posX, posY: chk.posY } : null, g53: { x: g53.x, y: g53.y, z: g53.z, sx: o53.x, sy: o53.y } };
  }

  window.ZagFixtureView = { draw3D };
})();
