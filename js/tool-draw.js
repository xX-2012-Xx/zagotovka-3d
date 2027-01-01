/* Инструмент в 3D и виде сверху: только важные части и цвет по типу.
   Режущая часть (цилиндр / конус / цилиндр с конусом; у торцевой — диск),
   затем нережущая (до конца вылета), затем державка (начало цанги/патрона).
   Вылет на рисунке пропорционально укорочен, чтобы инструмент влезал в кадр. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const ZT = window.ZagTools;
  const SHOW_STICKOUT = 26;   /* мм вылета на рисунке (длиннее — сжимаем пропорционально) */
  const SHOW_HOLDER = 20;     /* видимая часть державки (начало патрона) */

  function hexToRgb(hex){
    const h = String(hex || '#a78bfa').replace('#', '');
    const s = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const n = parseInt(s, 16);
    if(!Number.isFinite(n)) return [167, 139, 250];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a){
    const rgb = hexToRgb(hex);
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
  }
  function accentOf(tool){
    const kind = tool && tool.kind || 'endmill';
    return ZT && ZT.kindAccent ? ZT.kindAccent(kind) : '#a78bfa';
  }

  /* Размеры и форма частей инструмента. Всё в мм; z отсчитывается от кончика (0). */
  function profileOf(tool){
    const t = tool || {};
    const kind = t.kind || 'endmill';
    const d = Math.max(0.2, Number(t.d) || 10);
    const r = d / 2;
    const stickout = Math.max(0.5, Number(t.stickout) || 50);
    const holderR = Math.max(0.2, (Number(t.holderD) || d * 2) / 2);
    const holderLen = Math.max(0, Number(t.holderLen) || 0);
    const cutLen = Math.max(0.1, Number(t.cutLen) || 25);
    const moderate = Math.min(1, SHOW_STICKOUT / stickout);
    const showStickout = stickout * moderate;
    const cutShown = cutLen * moderate;
    const angle = Math.max(20, Math.min(160, Number(t.angle) || 90));
    const tipAngle = Math.max(20, Math.min(180, Number(t.tipAngle) || 118));
    const pr = {
      kind, accent: accentOf(t), d, r, stickout, stickoutShown: showStickout, cutLen, cutShown,
      holderR, holderLen, hLen: Math.min(holderLen, SHOW_HOLDER),
      nutR: Math.min(holderR, Math.max(1.5, holderR * 0.55)),
      angle, tipAngle, shape: 'endmill',
      coneH: 0, coneR: r, cuttingEnd: Math.min(showStickout, cutShown), rShank: r,
      rCut: r
    };
    if(kind === 'facemill'){
      pr.shape = 'facemill';
      pr.cuttingEnd = Math.min(showStickout, Math.max(1.2, cutShown));
      pr.rShank = Math.max(1.2, Math.min(r * 0.42, holderR * 0.45));
      pr.coneH = 0;
    } else if(kind === 'drill'){
      pr.shape = 'drill';
      const half = pr.tipAngle * Math.PI / 360;
      pr.coneH = Math.min(pr.cuttingEnd || showStickout, r / Math.max(0.12, Math.tan(half)));
      pr.cuttingEnd = Math.max(pr.coneH, Math.min(showStickout, cutShown));
      pr.rShank = r;
    } else if(kind === 'chamfer'){
      pr.shape = 'chamfer';
      const half = pr.angle * Math.PI / 360;
      pr.coneH = Math.min(showStickout, r / Math.max(0.12, Math.tan(half)));
      pr.coneR = Math.min(r, pr.coneH * Math.tan(half));
      pr.cuttingEnd = Math.min(showStickout, Math.max(pr.coneH, cutShown));
      pr.rShank = r;
    } else if(kind === 'tap'){
      pr.shape = 'tap';
      pr.cuttingEnd = Math.min(showStickout, Math.max(0.8, cutShown));
      pr.rShank = r * 0.8;
    } else if(kind === 'threadmill'){
      pr.shape = 'threadmill';
      pr.cuttingEnd = Math.min(showStickout, Math.max(0.8, cutShown));
      pr.rShank = r;
    } else {
      pr.shape = 'endmill';
      pr.cuttingEnd = Math.min(showStickout, Math.max(0.8, cutShown));
      pr.rShank = r;
    }
    pr.cuttingEnd = Math.max(0.8, Math.min(showStickout, pr.cuttingEnd));
    return pr;
  }

  function poly(ctx, pts){
    if(!pts || !pts.length) return;
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
  }
  function ringPts(P, cx, cy, r, z){
    return M.circlePoints(cx, cy, Math.max(0.01, r), 20).map(p => P({ x: p.x, y: p.y, z }));
  }
  function projExtremes(pts){
    let minI = 0, maxI = 0;
    for(let i = 1; i < pts.length; i++){
      if(pts[i].x < pts[minI].x) minI = i;
      if(pts[i].x > pts[maxI].x) maxI = i;
    }
    return { min: minI, max: maxI };
  }
  /* Усечённый конус/цилиндр: нижний радиус r0 на z0, верхний r1 на z1; r0≈0 — конус от вершины. */
  function drawFrustum(ctx, P, cx, cy, r0, z0, r1, z1, fill, stroke, opts){
    opts = opts || {};
    const b = r0 > 0.02 ? ringPts(P, cx, cy, r0, z0) : null;
    const t = r1 > 0.02 ? ringPts(P, cx, cy, r1, z1) : null;
    if(!b && !t) return;
    ctx.save();
    ctx.lineJoin = 'round';
    if(b && t){
      const eb = projExtremes(b), et = projExtremes(t);
      ctx.beginPath();
      ctx.moveTo(b[eb.min].x, b[eb.min].y);
      ctx.lineTo(t[et.min].x, t[et.min].y);
      ctx.lineTo(t[et.max].x, t[et.max].y);
      ctx.lineTo(b[eb.max].x, b[eb.max].y);
      ctx.closePath();
      if(fill){ ctx.fillStyle = fill; ctx.fill(); }
      if(stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = opts.lw || 1.25; ctx.stroke(); }
      poly(ctx, t);
      if(fill){ ctx.fillStyle = fill; ctx.fill(); }
      if(stroke){ ctx.strokeStyle = stroke; ctx.stroke(); }
      if(opts.bottomRing){
        poly(ctx, b);
        if(stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = (opts.lw || 1.25) * 0.8; ctx.stroke(); }
      }
    } else if(t){
      const apex = P({ x: cx, y: cy, z: z0 });
      const et = projExtremes(t);
      ctx.beginPath();
      ctx.moveTo(apex.x, apex.y);
      ctx.lineTo(t[et.min].x, t[et.min].y);
      ctx.lineTo(t[et.max].x, t[et.max].y);
      ctx.closePath();
      if(fill){ ctx.fillStyle = fill; ctx.fill(); }
      if(stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = opts.lw || 1.25; ctx.stroke(); }
      poly(ctx, t);
      if(fill){ ctx.fillStyle = fill; ctx.fill(); }
      if(stroke){ ctx.strokeStyle = stroke; ctx.stroke(); }
    } else if(b){
      poly(ctx, b);
      if(fill){ ctx.fillStyle = fill; ctx.fill(); }
      if(stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = opts.lw || 1.25; ctx.stroke(); }
    }
    ctx.restore();
  }
  function drawHolder(ctx, P, x, y, zBase, pr){
    const h = pr.hLen;
    if(!(h > 0.2)) return;
    const h1 = h * 0.32, h2 = h * 0.28, h3 = h - h1 - h2;
    const fill = 'rgba(148,163,184,.14)';
    const stroke = 'rgba(203,213,225,.78)';
    drawFrustum(ctx, P, x, y, pr.nutR, zBase, pr.nutR, zBase + h1, fill, stroke);
    drawFrustum(ctx, P, x, y, pr.nutR, zBase + h1, pr.holderR, zBase + h1 + h2, fill, stroke);
    if(h3 > 0.05) drawFrustum(ctx, P, x, y, pr.holderR, zBase + h1 + h2, pr.holderR, zBase + h, fill, stroke);
  }

  function draw3D(ctx, P, anim){
    if(!anim || !anim.tool) return;
    const pr = profileOf(anim.tool);
    const x = anim.x, y = anim.y, z = anim.z;
    const accent = pr.accent;
    const cutFill = rgba(accent, .22), cutFillHi = rgba(accent, .30), cutStroke = rgba(accent, .95);
    const shankFill = rgba(accent, .08), shankStroke = rgba(accent, .50);
    if(anim.showTool !== false){
      const showS = pr.stickoutShown, cutE = pr.cuttingEnd;
      /* державка начинается там, где заканчивается вылет (инструмент уходит в цангу) */
      drawHolder(ctx, P, x, y, z + showS, pr);
      /* нережущая часть — от конца режущей до конца вылета */
      if(showS > cutE + 0.05){
        const rSh = pr.shape === 'facemill' ? pr.rShank : pr.rShank;
        drawFrustum(ctx, P, x, y, rSh, z + cutE, rSh, z + showS, shankFill, shankStroke);
      }
      /* режущая часть */
      if(pr.shape === 'facemill'){
        drawFrustum(ctx, P, x, y, pr.r, z, pr.r, z + cutE, cutFill, cutStroke, { bottomRing: true });
      } else if(pr.shape === 'drill'){
        if(cutE > pr.coneH + 0.05) drawFrustum(ctx, P, x, y, pr.r, z + pr.coneH, pr.r, z + cutE, cutFill, cutStroke);
        drawFrustum(ctx, P, x, y, 0.02, z, pr.r, z + pr.coneH, cutFillHi, cutStroke);
      } else if(pr.shape === 'chamfer'){
        if(cutE > pr.coneH + 0.05) drawFrustum(ctx, P, x, y, pr.r, z + pr.coneH, pr.r, z + cutE, cutFill, cutStroke);
        drawFrustum(ctx, P, x, y, 0.02, z, pr.coneR, z + pr.coneH, cutFillHi, cutStroke);
        if(pr.coneR < pr.r - 0.05) drawFrustum(ctx, P, x, y, pr.coneR, z + pr.coneH, pr.r, z + pr.coneH + 0.3, cutFill, cutStroke);
      } else {
        drawFrustum(ctx, P, x, y, pr.r, z, pr.r, z + cutE, cutFill, cutStroke, { bottomRing: true });
      }
    }
    const c = P({ x, y, z });
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, anim.showTool !== false ? 4 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,12,28,.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if(anim.showTool !== false){
      ctx.beginPath();
      ctx.arc(c.x, c.y, 6.2, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(accent, .85);
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTop(ctx, Tf, anim, scale){
    if(!anim || !anim.tool) return;
    const pr = profileOf(anim.tool);
    const accent = pr.accent;
    const c = Tf(anim.x, anim.y);
    const sc = Number(scale) || 1;
    const rpx = Math.max(3, pr.r * sc);
    ctx.save();
    if(anim.showTool !== false){
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(6, pr.holderR * sc), 0, Math.PI * 2);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(148,163,184,.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, rpx, 0, Math.PI * 2);
      ctx.fillStyle = rgba(accent, .16);
      ctx.fill();
      ctx.strokeStyle = rgba(accent, .95);
      ctx.lineWidth = 1.7;
      ctx.stroke();
      if(pr.shape === 'facemill'){
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(2, pr.rShank * sc), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(148,163,184,.16)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(203,213,225,.75)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(c.x, c.y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.restore();
  }

  window.ZagToolDraw = { draw3D, drawTop, profileOf, accentOf };
})();
