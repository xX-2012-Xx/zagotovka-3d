/* Отрисовка оснастки в рабочих видах: тиски (губки/платформа), подкладки и прижимы.
   Цвета специально разные: заготовка — синяя, подкладки — малиновые, тиски — стальные, прижимы — оранжевые. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const F = window.ZagFixture;
  const FONT = '"Segoe UI", system-ui, sans-serif';

  function plan(state, g){
    const fx = state.fixture || {};
    const type = fx.type === 'vise' ? 'vise' : (fx.type === 'chuck' ? 'chuck' : 'clamps');
    if(type === 'vise' && fx.vise){
      const ve = F.viseEffective(fx);
      const vis = F.viseGeometry(ve.v, g);
      const clamps = Array.isArray(fx.clamps) ? fx.clamps : [];
      const parallels = ve.parallels;
      return {
        type, vise: vis, parallels, clamps, baseZ: vis.platformTop, padTop: vis.stock.z0, padH: ve.padH
      };
    }
    if(type === 'chuck' && fx.chuck){
      const chk = F.chuckGeometry(fx.chuck, g);
      const clamps = Array.isArray(fx.clamps) ? fx.clamps : [];
      return {
        type: 'chuck', vise: null, chuck: chk, parallels: [], clamps, baseZ: chk.z0, padTop: g.z0, padH: 0
      };
    }
    const parallels = fx.onParallels !== false && Array.isArray(fx.parallels) ? fx.parallels : [];
    const padH = fx.onParallels !== false ? Math.max(0, Number(fx.parallelH) || 0) : 0;
    return {
      type: 'clamps', vise: null,
      parallels, clamps: Array.isArray(fx.clamps) ? fx.clamps : [],
      baseZ: g.z0 - padH, padTop: g.z0, padH
    };
  }

  function rectPts(out, x0, x1, y0, y1, z0, z1){
    out.push(
      { x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x0, y: y1, z: z0 },
      { x: x0, y: y0, z: z1 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }
    );
  }
  function fit3D(fd){
    const out = [];
    if(fd.vise){
      const p = fd.vise.platform;
      rectPts(out, p.x0, p.x1, p.y0, p.y1, p.z0, p.z1);
      fd.vise.jaws.forEach(j => rectPts(out, j.x0, j.x1, j.y0, j.y1, j.z0, j.z1));
    }
    if(fd.chuck){
      const c = fd.chuck;
      rectPts(out, c.cx - c.R, c.cx + c.R, c.cy - c.R, c.cy + c.R, c.z0, Math.max(c.z1, c.jawTop));
    }
    fd.parallels.forEach(pr => rectPts(out, pr.x - pr.w / 2, pr.x + pr.w / 2, pr.y - pr.d / 2, pr.y + pr.d / 2, fd.baseZ, fd.padTop));
    fd.clamps.forEach(c => rectPts(out, c.x - c.w / 2, c.x + c.w / 2, c.y - c.d / 2, c.y + c.d / 2, fd.baseZ, Math.max(c.zTop, fd.baseZ + 1)));
    return out;
  }
  function topPoints(fd){
    const out = [];
    const addRect = (x0, x1, y0, y1) => out.push({ x: x0, y: y0 }, { x: x1, y: y1 });
    if(fd.vise){
      const p = fd.vise.platform;
      addRect(p.x0, p.x1, p.y0, p.y1);
    }
    if(fd.chuck){
      const c = fd.chuck;
      addRect(c.cx - c.R, c.cx + c.R, c.cy - c.R, c.cy + c.R);
    }
    fd.parallels.forEach(pr => addRect(pr.x - pr.w / 2, pr.x + pr.w / 2, pr.y - pr.d / 2, pr.y + pr.d / 2));
    fd.clamps.forEach(c => addRect(c.x - c.w / 2, c.x + c.w / 2, c.y - c.d / 2, c.y + c.d / 2));
    return out;
  }

  function poly(ctx, pts){
    ctx.beginPath();
    pts.forEach((p, i) => { if(i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    ctx.closePath();
  }
  function text(ctx, str, x, y, color){
    ctx.save();
    ctx.font = 'bold 10px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4,7,20,.85)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function drawBox(ctx, P, x0, x1, y0, y1, z0, z1, style){
    if(z1 - z0 < 0.05) return;
    const v = [
      P({ x: x0, y: y0, z: z0 }), P({ x: x1, y: y0, z: z0 }), P({ x: x1, y: y1, z: z0 }), P({ x: x0, y: y1, z: z0 }),
      P({ x: x0, y: y0, z: z1 }), P({ x: x1, y: y0, z: z1 }), P({ x: x1, y: y1, z: z1 }), P({ x: x0, y: y1, z: z1 })
    ];
    const faces = [[0, 3, 2, 1], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]];
    ctx.save();
    ctx.lineJoin = 'round';
    faces.forEach((f, fi) => {
      const pts = f.map(i => v[i]);
      poly(ctx, pts);
      ctx.fillStyle = fi === 5 ? (style.top || style.fill) : style.fill;
      ctx.fill();
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.line || 1.2;
      ctx.stroke();
    });
    ctx.restore();
    if(style.label){
      const top = [v[4], v[5], v[6], v[7]];
      const cx = (top[0].x + top[1].x + top[2].x + top[3].x) / 4;
      const cy = (top[0].y + top[1].y + top[2].y + top[3].y) / 4;
      text(ctx, style.label, cx, cy, style.labelColor || '#f8fafc');
    }
  }

  function drawPrism(ctx, P, basePts, z0, z1, style){
    const top = basePts.map(p => P({ x: p.x, y: p.y, z: z1 }));
    const bot = basePts.map(p => P({ x: p.x, y: p.y, z: z0 }));
    const faces = [{ pts: top, top: true }, { pts: bot }];
    for(let i = 0; i < basePts.length; i++){
      const j = (i + 1) % basePts.length;
      faces.push({ pts: [bot[i], bot[j], top[j], top[i]] });
    }
    faces.forEach(f => { f.depth = f.pts.reduce((a, p) => a + (p.d || 0), 0) / f.pts.length; });
    faces.sort((a, b) => a.depth - b.depth);
    ctx.save();
    ctx.lineJoin = 'round';
    faces.forEach(f => {
      poly(ctx, f.pts);
      ctx.fillStyle = f.top ? (style.top || style.fill) : style.fill;
      ctx.fill();
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.line || 1.2;
      ctx.stroke();
    });
    ctx.restore();
  }
  function draw3DBase(ctx, P, state, g, fd){
    if(fd.chuck){
      const c = fd.chuck;
      drawPrism(ctx, P, M.circlePoints(c.cx, c.cy, c.R, 28), c.z0, c.z1, {
        fill: 'rgba(202,138,4,.11)', top: 'rgba(253,224,71,.16)', stroke: 'rgba(253,224,71,.25)', line: 1
      });
      c.jaws.forEach(j => drawPrism(ctx, P, j.points, c.z1, c.jawTop, {
        fill: 'rgba(250,204,21,.24)', top: 'rgba(253,224,71,.30)', stroke: 'rgba(254,249,195,.95)', line: 1.4
      }));
      const lb = P({ x: c.cx, y: c.cy, z: Math.max(c.z1, c.jawTop) });
      text(ctx, 'Патрон', lb.x, lb.y, '#fef9c3');
    }
    if(fd.vise){
      const v = fd.vise;
      const p = v.platform;
      drawBox(ctx, P, p.x0, p.x1, p.y0, p.y1, p.z0, p.z1, {
        fill: 'rgba(202,138,4,.11)', top: 'rgba(253,224,71,.16)', stroke: 'rgba(253,224,71,.45)', line: 1.1
      });
      v.jaws.forEach(j => drawBox(ctx, P, j.x0, j.x1, j.y0, j.y1, j.z0, j.z1, {
        fill: 'rgba(250,204,21,.24)', top: 'rgba(253,224,71,.30)', stroke: 'rgba(254,249,195,.95)', line: 1.5,
        label: 'Губка', labelColor: '#fef9c3'
      }));
    }
    fd.parallels.forEach((pr, pi) => drawBox(ctx, P, pr.x - pr.w / 2, pr.x + pr.w / 2, pr.y - pr.d / 2, pr.y + pr.d / 2,
      fd.baseZ, fd.padTop, {
        fill: 'rgba(34,197,94,.40)', top: 'rgba(74,222,128,.50)', stroke: 'rgba(134,239,172,.95)', line: 1.4,
        label: 'Под.' + (pi + 1), labelColor: '#bbf7d0'
      }));
  }

  function draw3DClamps(ctx, P, state, g, fd){
    fd.clamps.forEach((c, ci) => drawBox(ctx, P, c.x - c.w / 2, c.x + c.w / 2, c.y - c.d / 2, c.y + c.d / 2,
      fd.baseZ, Math.max(c.zTop, fd.baseZ + 1), {
        fill: 'rgba(124,58,237,.26)', top: 'rgba(196,181,253,.32)', stroke: 'rgba(221,214,254,.95)', line: 1.4,
        label: 'П' + (ci + 1), labelColor: '#ede9fe'
      }));
  }

  function drawTopBase(ctx, T, state, g, fd){
    ctx.save();
    ctx.lineJoin = 'round';
    if(fd.chuck){
      const c = fd.chuck;
      poly(ctx, M.circlePoints(c.cx, c.cy, c.R, 48).map(p => T(p.x, p.y)));
      ctx.fillStyle = 'rgba(253,224,71,.07)';
      ctx.strokeStyle = 'rgba(253,224,71,.55)';
      ctx.lineWidth = 1.4;
      ctx.fill(); ctx.stroke();
      c.jaws.forEach(j => {
        poly(ctx, j.points.map(p => T(p.x, p.y)));
        ctx.fillStyle = 'rgba(250,204,21,.28)';
        ctx.strokeStyle = 'rgba(254,249,195,.95)';
        ctx.lineWidth = 1.5;
        ctx.fill(); ctx.stroke();
      });
      const cc = T(c.cx, c.cy);
      text(ctx, 'Патрон', cc.x, cc.y, '#fef9c3');
    }
    if(fd.vise){
      const p = fd.vise.platform;
      const a = T(p.x0, p.y1), b = T(p.x1, p.y0);
      ctx.setLineDash([7, 4]);
      ctx.fillStyle = 'rgba(253,224,71,.07)';
      ctx.strokeStyle = 'rgba(253,224,71,.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      fd.vise.jaws.forEach(j => {
        const q = T(j.x0, j.y1), r = T(j.x1, j.y0);
        ctx.fillStyle = 'rgba(250,204,21,.28)';
        ctx.strokeStyle = 'rgba(254,249,195,.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.rect(q.x, q.y, r.x - q.x, r.y - q.y); ctx.fill(); ctx.stroke();
        text(ctx, 'Губка', (q.x + r.x) / 2, (q.y + r.y) / 2, '#fef9c3');
      });
    }
    fd.parallels.forEach((pr, pi) => {
      const a = T(pr.x - pr.w / 2, pr.y + pr.d / 2), b = T(pr.x + pr.w / 2, pr.y - pr.d / 2);
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = 'rgba(34,197,94,.40)';
      ctx.strokeStyle = 'rgba(134,239,172,.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'Под.' + (pi + 1), (a.x + b.x) / 2, (a.y + b.y) / 2, '#bbf7d0');
    });
    ctx.restore();
  }

  function drawTopClamps(ctx, T, state, g, fd){
    ctx.save();
    fd.clamps.forEach((c, ci) => {
      const a = T(c.x - c.w / 2, c.y + c.d / 2), b = T(c.x + c.w / 2, c.y - c.d / 2);
      ctx.fillStyle = 'rgba(124,58,237,.16)';
      ctx.strokeStyle = 'rgba(221,214,254,.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.fill(); ctx.stroke();
      text(ctx, 'П' + (ci + 1), (a.x + b.x) / 2, (a.y + b.y) / 2, '#ede9fe');
    });
    ctx.restore();
  }

  window.ZagFixtureDraw = { plan, fit3D, topPoints, draw3DBase, draw3DClamps, drawTopBase, drawTopClamps };
})();
