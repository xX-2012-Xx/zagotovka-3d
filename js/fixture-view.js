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
    if(g.shape === 'box'){
      return [{ x: g.x0, y: g.y0 }, { x: g.x1, y: g.y0 }, { x: g.x1, y: g.y1 }, { x: g.x0, y: g.y1 }];
    }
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
    const type = fx.type === 'vise' ? 'vise' : 'clamps';
    const v = fx.vise || {};
    const rot = v.rot || { x: 0, y: 0, z: 0 };
    let vis = null, gb = g, pads = [];
    if(type === 'vise'){
      const ve = F.viseEffective(fx);
      vis = F.viseGeometry(ve.v, g);
      pads = ve.parallels;
      gb = vis.stock;
    }
    const clamps = Array.isArray(fx.clamps) ? fx.clamps : [];
    const parallels = type !== 'vise' && fx.onParallels !== false && Array.isArray(fx.parallels) ? fx.parallels : [];
    const faces = [];
    const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2, cz = (g.z0 + g.z1) / 2;
    const rotPt = p => {
      const q = F.rotXYZ(p.x - cx, p.y - cy, p.z - cz, rot);
      return { x: q.x + cx, y: q.y + cy, z: q.z + cz };
    };

    /* стол 400 × 700 */
    let tableTop, tableX0;
    const tableYc = type === 'vise' ? (vis.platform.y0 + vis.platform.y1) / 2 : cy;
    if(type === 'vise'){
      tableTop = vis.platformBottom;
      tableX0 = vis.platform.x0;
    } else {
      const parH = fx.onParallels !== false ? Math.max(0, Number(fx.parallelH) || 0) : 0;
      tableTop = g.z0 - parH;
      tableX0 = cx - 200;
    }
    boxFaces(faces, tableX0, tableX0 + 400, tableYc - 350, tableYc + 350, tableTop - 24, tableTop,
      { top: '#101635', side: '#080c20', stroke: 'rgba(109,91,208,.55)', line: 1.2, alpha: 0.96 });

    if(type === 'vise'){
      boxFaces(faces, vis.platform.x0, vis.platform.x1, vis.platform.y0, vis.platform.y1, vis.platform.z0, vis.platform.z1,
        { top: '#1d2354', side: '#141a42', stroke: 'rgba(167,139,250,.75)', line: 1.3 });
      vis.jaws.forEach(j => boxFaces(faces, j.x0, j.x1, j.y0, j.y1, j.z0, j.z1,
        { top: '#3b3f7d', side: '#272b5e', stroke: 'rgba(196,181,253,.85)', line: 1.5 }));
      pads.forEach(pr => boxFaces(faces, pr.x - pr.w / 2, pr.x + pr.w / 2, pr.y - pr.d / 2, pr.y + pr.d / 2, vis.platformTop, vis.stock.z0,
        { top: 'rgba(192,132,252,.34)', side: 'rgba(124,58,237,.30)', stroke: 'rgba(216,180,254,.9)', line: 1.3 }));
    } else {
      parallels.forEach(pr => boxFaces(faces, pr.x - pr.w / 2, pr.x + pr.w / 2, pr.y - pr.d / 2, pr.y + pr.d / 2, tableTop, g.z0,
        { top: 'rgba(167,139,250,.25)', side: 'rgba(124,58,237,.22)', stroke: 'rgba(196,181,253,.55)', line: 1 }));
    }

    /* прижимы: от основания (стол/платформа) до Z верха */
    const clampBase = type === 'vise' ? vis.platformTop : tableTop;
    clamps.forEach(c => boxFaces(faces, c.x - c.w / 2, c.x + c.w / 2, c.y - c.d / 2, c.y + c.d / 2,
      Math.min(clampBase, c.zTop - 0.5), c.zTop,
      { top: 'rgba(251,191,36,.55)', side: 'rgba(217,119,6,.42)', stroke: 'rgba(253,230,138,.9)', line: 1.3 }));

    /* заготовка: повёрнутая призма/цилиндр */
    prismFaces(faces, stockBasePoints(g), g.z0, g.z1, type === 'vise' ? rotPt : null,
      { top: 'rgba(96,165,250,.30)', side: 'rgba(59,130,246,.22)', stroke: 'rgba(147,197,253,.85)', line: 1.4 });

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
    faces.forEach(f => f.pts.forEach(p => {
      const l = loc(p);
      if(l.u < minU) minU = l.u; if(l.u > maxU) maxU = l.u;
      if(l.v < minV) minV = l.v; if(l.v > maxV) maxV = l.v;
    }));
    const spanU = Math.max(1e-6, maxU - minU), spanV = Math.max(1e-6, maxV - minV);
    const scale = Math.min(Math.max(40, W - 56) / spanU, Math.max(40, H - 64) / spanV) * view.zoom;
    const ox = W / 2 - ((minU + maxU) / 2) * scale;
    const oy = H / 2 + ((minV + maxV) / 2) * scale;
    const P = p => {
      const l = loc(p);
      return { x: ox + l.u * scale, y: oy - l.v * scale, d: l.d };
    };

    faces.forEach(f => { f.proj = f.pts.map(P); f.depth = f.proj.reduce((a, q) => a + q.d, 0) / f.proj.length; });
    faces.sort((a, b) => a.depth - b.depth);
    faces.forEach(f => {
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

    /* подписи */
    const label = type === 'vise'
      ? `Стол 400 × 700 · тиски: зажим вдоль ${v.orientation === 'y' ? 'Y' : 'X'} · зазор ${M.fmt(v.gap || 0)} мм`
      : 'Стол 400 × 700 · прижимы';
    ctx.font = '11.5px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(7,10,26,.72)';
    const tw = ctx.measureText(label).width + 16;
    ctx.fillRect(12, H - 34, tw, 24);
    ctx.fillStyle = '#c4b5fd';
    ctx.fillText(label, 20, H - 18);
    return { W, H, pick: () => null };
  }

  window.ZagFixtureView = { draw3D };
})();
