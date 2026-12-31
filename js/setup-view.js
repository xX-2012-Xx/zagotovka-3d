/* Поворот заготовки в тисках в рабочих видах: перенос ориентации из шага «Зажим» в 3D/сверху/сбоку.
   Для поворотов вокруг X/Y (заготовка ложится на бок) 2D-виды строятся проекцией повёрнутой модели. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const F = window.ZagFixture;
  const FONT = 'bold 10px "Segoe UI", system-ui, sans-serif';
  const UI_FONT = '12px system-ui, "Segoe UI", sans-serif';
  const COL = {
    stock: '#93c5fd', stockFill: '125,211,252',
    hole: '#2dd4bf', holeFill: '45,212,191',
    boss: '#c4b5fd', bossFill: '196,181,253',
    cut: '#f0abfc', cutFill: '240,171,252',
    op: '#fbbf24', opFill: '251,191,36',
    thread: '#e879f9', threadFill: '232,121,249',
    bad: '#fb7185', badFill: '251,113,133',
    X: '#fb7185', Y: '#4ade80', Z: '#60a5fa', muted: '#8b9bc7', white: '#f8fafc'
  };
  const q = v => F.qrot(v);

  function activeRot(state){
    const fx = state && state.fixture;
    if(!fx || (fx.type !== 'vise' && fx.type !== 'chuck') || !fx.vise) return null;
    const r = fx.vise.rot || {};
    const x = q(r.x) * 90, y = q(r.y) * 90, z = q(r.z) * 90;
    return (x || y || z) ? { x, y, z } : null;
  }
  function hasXY(rot){ return !!(rot && (q(rot.x) || q(rot.y))); }
  function center(g){ return { x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2, z: (g.z0 + g.z1) / 2 }; }
  function rotPoint(g, rot, p){
    const c = center(g);
    const r = F.rotXYZ(p.x - c.x, p.y - c.y, p.z - c.z, rot);
    return { x: r.x + c.x, y: r.y + c.y, z: r.z + c.z };
  }
  /* Обратное вращение: R = Rz·Ry·Rx, обратное — Rx⁻¹·Ry⁻¹·Rz⁻¹. */
  function invRotPoint(g, rot, p){
    const c = center(g);
    const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
    const rz = q(rot && rot.z) * Math.PI / 2, ry = q(rot && rot.y) * Math.PI / 2, rx = q(rot && rot.x) * Math.PI / 2;
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const x1 = dx * cz + dy * sz, y1 = -dx * sz + dy * cz;
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const x2 = x1 * cy - dz * sy, z2 = x1 * sy + dz * cy;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const y3 = y1 * cx + z2 * sx, z3 = -y1 * sx + z2 * cx;
    return { x: x2 + c.x, y: y3 + c.y, z: z3 + c.z };
  }
  function rot2(g, rot, x, y){
    const c = center(g);
    const p = rotPoint(g, rot, { x, y, z: c.z });
    return { x: p.x, y: p.y };
  }
  function invRot2(g, rot, x, y){
    const c = center(g);
    const p = invRotPoint(g, rot, { x, y, z: c.z });
    return { x: p.x, y: p.y };
  }

  function hull(pts){
    const p = pts.map(v => ({ x: v.x, y: v.y })).sort((a, b) => a.x - b.x || a.y - b.y);
    if(p.length <= 2) return p;
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lo = [];
    for(const v of p){
      while(lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], v) <= 0) lo.pop();
      lo.push(v);
    }
    const up = [];
    for(let i = p.length - 1; i >= 0; i--){
      const v = p[i];
      while(up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], v) <= 0) up.pop();
      up.push(v);
    }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  function text(ctx, str, x, y, color, font = FONT, align = 'center'){
    ctx.save();
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4,6,18,.92)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function arrow(ctx, x1, y1, x2, y2, color, size = 8){
    const a = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - size * Math.cos(a - 0.42), y2 - size * Math.sin(a - 0.42));
    ctx.lineTo(x2 - size * Math.cos(a + 0.42), y2 - size * Math.sin(a + 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function grid(ctx, T, W, H, scale){
    const step = Math.pow(10, Math.ceil(Math.log10(Math.max(34 / scale, 1e-9))));
    if(!(isFinite(step) && step > 0)) return;
    const ox = T(0, 0).x, oy = T(0, 0).y;
    ctx.strokeStyle = 'rgba(148,163,184,.075)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for(let x = Math.ceil((0 - ox) / scale / step) * step; ox + x * scale <= W; x += step){
      const sx = ox + x * scale;
      ctx.moveTo(sx, 0); ctx.lineTo(sx, H);
    }
    for(let y = Math.ceil((oy - H) / scale / step) * step; oy - y * scale >= 0; y += step){
      const sy = oy - y * scale;
      ctx.moveTo(0, sy); ctx.lineTo(W, sy);
    }
    ctx.stroke();
  }

  function stockHull(g, rot, proj){
    const per = M.stockPerimeterPoints(g);
    const pts = [];
    per.forEach(p => {
      pts.push(proj(rotPoint(g, rot, { x: p.x, y: p.y, z: g.z0 })));
      pts.push(proj(rotPoint(g, rot, { x: p.x, y: p.y, z: g.z1 })));
    });
    return hull(pts);
  }
  function circle3(cx, cy, r, z, n = 18){
    return M.circlePoints(cx, cy, Math.max(0.01, r), n).map(p => ({ x: p.x, y: p.y, z }));
  }

  /* Обобщённая отрисовка повёрнутых элементов: отверстия, выступы/вырезы, операции. */
  function drawFeatures(ctx, T, state, g, rot, proj, validation){
    const hullOf = pts3 => hull(pts3.map(p => proj(rotPoint(g, rot, p))));
    const drawHull = (pts3, col, fill, alpha, dash, label) => {
      const h = hullOf(pts3);
      if(h.length < 3) return;
      ctx.save();
      if(dash) ctx.setLineDash(dash);
      polygonPath(ctx, h);
      ctx.fillStyle = `rgba(${fill},${alpha})`;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      if(label){
        const cx = h.reduce((a, p) => a + p.x, 0) / h.length;
        const cy = h.reduce((a, p) => a + p.y, 0) / h.length;
        const c = T(cx, cy);
        text(ctx, label, c.x, c.y + 3, col);
      }
    };
    const issues = (validation && validation.opIssues) || [];
    const holeIssues = (validation && validation.holeIssues) || [];
    const elIssues = (validation && validation.elementIssues) || [];
    const stockHoles = Array.isArray(state.stock.holes) ? state.stock.holes : [];
    const stockEls = Array.isArray(state.stock.elements) ? state.stock.elements : [];

    stockEls.forEach((el, i) => {
      if(el.disabled || el.kind !== 'boss') return;
      const per = M.elementFootprint(el, 20);
      const pts = per.map(p => ({ x: p.x, y: p.y, z: g.z1 }))
        .concat(per.map(p => ({ x: p.x, y: p.y, z: g.z1 + el.depth })));
      const bad = !!(elIssues[i] && elIssues[i].length);
      drawHull(pts, bad ? COL.bad : COL.boss, bad ? COL.badFill : COL.bossFill, 0.24, null, M.elementLabel(stockEls, i));
    });
    stockEls.forEach((el, i) => {
      if(el.disabled || el.kind !== 'cut') return;
      const per = M.elementFootprint(el, 20);
      const zBot = el.through ? g.z0 : Math.max(g.z0, g.z1 - el.depth);
      const pts = per.map(p => ({ x: p.x, y: p.y, z: g.z1 }))
        .concat(per.map(p => ({ x: p.x, y: p.y, z: zBot })));
      const bad = !!(elIssues[i] && elIssues[i].length);
      drawHull(pts, bad ? COL.bad : COL.cut, bad ? COL.badFill : COL.cutFill, 0.12, [5, 4], M.elementLabel(stockEls, i));
    });
    stockHoles.forEach((h, j) => {
      const d = M.stockHoleMaxD(h);
      const zBot = h.through ? g.z0 : Math.max(g.z0, g.z1 - (h.depth || 0));
      const pts = circle3(h.x, h.y, d / 2, g.z1).concat(circle3(h.x, h.y, d / 2, zBot));
      const bad = !!(holeIssues[j] && holeIssues[j].length);
      drawHull(pts, bad ? COL.bad : COL.hole, bad ? COL.badFill : COL.holeFill, h.through ? 0.06 : 0.32, [5, 4], 'Г' + (j + 1));
    });
    state.ops.forEach((op, i) => {
      if(op.type === 'face' || op.type === 'chamfer_outer') return;
      const bad = !!(issues[i] && issues[i].length);
      const isThread = op.type === 'thread';
      const col = bad ? COL.bad : (isThread ? COL.thread : COL.op);
      const fill = bad ? COL.badFill : (isThread ? COL.threadFill : COL.opFill);
      const zTop = g.z1;
      let zBot, pts;
      if(op.type === 'pocket'){
        const rr = M.effectivePocketRadius(op);
        const per = M.roundedRectPoints(op.x, op.y, op.w, op.h, rr, 3);
        zBot = Math.max(g.z0, zTop - op.depth);
        pts = per.map(p => ({ x: p.x, y: p.y, z: zTop })).concat(per.map(p => ({ x: p.x, y: p.y, z: zBot })));
      } else if(op.type === 'slot'){
        const R = Math.max(0.1, (M.toolFor(op, state.tools).d || 10) / 2);
        zBot = Math.max(g.z0, zTop - op.depth);
        const rp = (x, y) => ({ x, y });
        const per = [rp(g.x0, op.y - R), rp(g.x1, op.y - R), rp(g.x1, op.y + R), rp(g.x0, op.y + R)];
        pts = per.map(p => ({ x: p.x, y: p.y, z: zTop })).concat(per.map(p => ({ x: p.x, y: p.y, z: zBot })));
      } else if(op.type === 'step'){
        zBot = Math.max(g.z0, zTop - op.depth);
        pts = circle3(op.x, op.y, op.stepD / 2, zTop).concat(circle3(op.x, op.y, op.stepD / 2, zBot));
      } else if(op.type === 'chamfer_hole'){
        zBot = Math.max(g.z0, zTop - op.depth);
        pts = circle3(op.x, op.y, op.edgeD / 2, zTop).concat(circle3(op.x, op.y, op.edgeD / 2, zBot));
      } else {
        const d = op.d;
        zBot = op.through ? g.z0 : Math.max(g.z0, zTop - (op.depth || 0));
        pts = circle3(op.x, op.y, d / 2, zTop).concat(circle3(op.x, op.y, d / 2, zBot));
      }
      drawHull(pts, col, fill, 0.22, [5, 4], String(i + 1));
    });
  }

  function polygonPath(ctx, pts){
    ctx.beginPath();
    pts.forEach((p, i) => { if(i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    ctx.closePath();
  }

  function drawRotatedCam(ctx, T, state, g, rot, proj, cam){
    if(!cam || !cam.segments) return;
    const P = p => {
      const rp = rotPoint(g, rot, { x: p.x, y: p.y, z: p.z != null ? p.z : g.z1 });
      return T(rp.x, rp.y);
    };
    const styles = {
      rapid: ['rgba(251,191,36,.82)', 1.05, [4, 4]],
      cut: ['rgba(34,211,238,.95)', 1.6, null],
      arc: ['rgba(96,165,250,.98)', 1.7, null],
      plunge: ['rgba(251,146,60,.98)', 1.7, null],
      lead: ['rgba(74,222,128,.95)', 1.45, null],
      cycle: ['rgba(192,132,252,.98)', 1.6, null]
    };
    cam.segments.forEach(seg => {
      const st = styles[(seg && seg.kind) || (seg && seg.rapid ? 'rapid' : 'cut')] || styles.cut;
      const a = P(seg.a), b = P(seg.b);
      if(Math.hypot(a.x - b.x, a.y - b.y) < 0.4) return;
      ctx.save();
      if(st[2]) ctx.setLineDash(st[2]);
      ctx.strokeStyle = st[0];
      ctx.lineWidth = st[1];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    });
    (cam.points || []).forEach(p => {
      const rp = rotPoint(g, rot, { x: p.x, y: p.y, z: p.z != null ? p.z : g.z1 });
      const c = T(rp.x, rp.y);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(34,211,238,.95)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(3, (p.r || 4) * 2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawAxes(ctx, T, state, g, rot, proj){
    const o3 = rotPoint(g, rot, { x: 0, y: 0, z: 0 });
    const o2 = proj(o3);
    const O = T(o2.x, o2.y);
    const defs = [
      [{ x: 1, y: 0, z: 0 }, COL.X, 'X'],
      [{ x: 0, y: 1, z: 0 }, COL.Y, 'Y'],
      [{ x: 0, y: 0, z: 1 }, COL.Z, 'Z']
    ];
    defs.forEach(([d, col, name]) => {
      const rv = F.rotXYZ(d.x, d.y, d.z, rot);
      const dp = proj({ x: o3.x + rv.x * 10, y: o3.y + rv.y * 10, z: o3.z + rv.z * 10 });
      const dx = dp.x - o2.x, dy = dp.y - o2.y;
      const len = Math.hypot(dx, dy);
      if(len < 0.2) return;
      const ux = dx / len, uy = -dy / len;
      const ex = O.x + ux * 40, ey = O.y + uy * 40;
      arrow(ctx, O.x, O.y, ex, ey, col, 8);
      text(ctx, name, ex + ux * 10, ey + uy * 10, col, 'bold 12px system-ui, "Segoe UI", sans-serif');
    });
    ctx.beginPath();
    ctx.arc(O.x, O.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = COL.white;
    ctx.fill();
    ctx.strokeStyle = '#050814';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, state.wcs || 'G54', O.x + 9, O.y + 16, COL.white, 'bold 11px system-ui, "Segoe UI", sans-serif', 'left');
  }

  function rotBadge(ctx, rot, W, H){
    const s = `Поворот в тисках: X ${rot.x}° · Y ${rot.y}° · Z ${rot.z}°`;
    text(ctx, s, W - 14, 18, '#c4b5fd', FONT, 'right');
  }

  function drawTopProjected(ctx, o){
    const { W, H, state, g, rot, validation, cam } = o;
    const proj = p => ({ x: p.x, y: p.y });
    const stock = stockHull(g, rot, proj);
    const fd = window.ZagFixtureDraw.plan(state, g);
    const fit = [];
    stock.forEach(p => fit.push(p));
    window.ZagFixtureDraw.topPoints(fd).forEach(p => fit.push(p));
    ((cam && (cam.fitSegments || cam.segments)) || []).forEach(sg => {
      [sg.a, sg.b].forEach(p => {
        const rp = rotPoint(g, rot, { x: p.x, y: p.y, z: p.z != null ? p.z : g.z1 });
        fit.push({ x: rp.x, y: rp.y });
      });
    });
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    fit.forEach(p => {
      if(p.x < bx0) bx0 = p.x;
      if(p.x > bx1) bx1 = p.x;
      if(p.y < by0) by0 = p.y;
      if(p.y > by1) by1 = p.y;
    });
    const bw = Math.max(1e-6, bx1 - bx0), bh = Math.max(1e-6, by1 - by0);
    const padL = 58, padR = 70, padT = 64, padB = 46;
    const availW = Math.max(40, W - padL - padR), availH = Math.max(40, H - padT - padB);
    const scale = Math.min(availW / bw, availH / bh);
    const x0s = padL + (availW - bw * scale) / 2, yTopS = padT + (availH - bh * scale) / 2;
    const ox = x0s - bx0 * scale, oy = yTopS + by1 * scale;
    const T = (x, y) => ({ x: ox + x * scale, y: oy - y * scale });

    grid(ctx, T, W, H, scale);
    polygonPath(ctx, stock.map(p => T(p.x, p.y)));
    ctx.fillStyle = `rgba(${COL.stockFill},.41)`;
    ctx.fill();
    ctx.strokeStyle = COL.stock;
    ctx.lineWidth = 2;
    ctx.stroke();
    window.ZagFixtureDraw.drawTopBase(ctx, T, state, g, fd);
    drawFeatures(ctx, T, state, g, rot, proj, validation);
    window.ZagFixtureDraw.drawTopClamps(ctx, T, state, g, fd);
    drawRotatedCam(ctx, T, state, g, rot, proj, cam);
    drawAxes(ctx, T, state, g, rot, proj);
    rotBadge(ctx, rot, W, H);
    return { scale, ox, oy, W, H, locked: true };
  }

  function drawSideProjected(ctx, o){
    const { W, H, state, g, rot, side, validation } = o;
    const front = side !== 'left';
    const proj = front ? (p => ({ x: p.x, y: p.z })) : (p => ({ x: -p.y, y: p.z }));
    const stock = stockHull(g, rot, proj);
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    stock.forEach(p => {
      if(p.x < uMin) uMin = p.x;
      if(p.x > uMax) uMax = p.x;
      if(p.y < vMin) vMin = p.y;
      if(p.y > vMax) vMax = p.y;
    });
    (state.stock.elements || []).forEach(el => {
      if(el.disabled || el.kind !== 'boss') return;
      const per = M.elementFootprint(el, 12);
      per.forEach(p => {
        [g.z1, g.z1 + el.depth].forEach(z => {
          const rp = rotPoint(g, rot, { x: p.x, y: p.y, z });
          const q2 = proj(rp);
          if(q2.x < uMin) uMin = q2.x;
          if(q2.x > uMax) uMax = q2.x;
          if(q2.y < vMin) vMin = q2.y;
          if(q2.y > vMax) vMax = q2.y;
        });
      });
    });
    const spanU = Math.max(1e-6, uMax - uMin), spanV = Math.max(1e-6, vMax - vMin);
    const padL = 64, padR = 70, padT = 64, padB = 50;
    const availW = Math.max(40, W - padL - padR), availH = Math.max(40, H - padT - padB);
    const scale = Math.min(availW / spanU, availH / spanV);
    const uLeft = padL + (availW - spanU * scale) / 2, vTop = padT + (availH - spanV * scale) / 2;
    const ox = uLeft - uMin * scale, oy = vTop + vMax * scale;
    const T = (u, v) => ({ x: ox + u * scale, y: oy - v * scale });

    grid(ctx, T, W, H, scale);
    polygonPath(ctx, stock.map(p => T(p.x, p.y)));
    ctx.fillStyle = `rgba(${COL.stockFill},.41)`;
    ctx.fill();
    ctx.strokeStyle = COL.stock;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawFeatures(ctx, T, state, g, rot, proj, validation);
    drawAxes(ctx, T, state, g, rot, proj);
    text(ctx, `Поворот в тисках: X ${rot.x}° · Y ${rot.y}° · Z ${rot.z}°`, W / 2, H - 16, '#c4b5fd', UI_FONT, 'center');
    return { scale, ox, oy, W, H };
  }

  window.ZagSetupView = {
    activeRot, hasXY, rotPoint, invRotPoint, rot2, invRot2, hull,
    drawTopProjected, drawSideProjected
  };
})();
