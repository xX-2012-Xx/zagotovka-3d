/* Отрисовка: 3D, вид сверху, проекции спереди/слева, режим эскиза. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const SV = window.ZagSetupView;
  const F = window.ZagFixture;

  const COL = {
    stock: '#93c5fd',
    stockFill: '125,211,252',
    stockHole: '#2dd4bf',
    stockHoleFill: '45,212,191',
    boss: '#93c5fd',
    bossFill: '125,211,252',
    cut: '#f0abfc',
    cutFill: '240,171,252',
    op: '#fbbf24',
    opFill: '251,191,36',
    thread: '#e879f9',
    threadFill: '232,121,249',
    bad: '#fb7185',
    badFill: '251,113,133',
    axisX: '#fb7185',
    axisY: '#4ade80',
    axisZ: '#60a5fa',
    mutable: '#c084fc',
    muted: '#8b9bc7',
    white: '#f8fafc',
    halo: 'rgba(4,6,18,.92)'
  };

  const UI_FONT = 'system-ui, "Segoe UI", sans-serif';
  const BOLD = 'bold 10.5px ' + UI_FONT;
  /* В окне «Заготовка» оснастка (тиски/патрон/подкладки/прижимы) не показывается. */
  function fixtureOff(){ try{ return typeof document !== 'undefined' && document.body && document.body.dataset && document.body.dataset.window === 'stock'; }catch(_){ return false; } }

  /* ---------- траектории CAM: цвета и прогон инструмента ---------- */

  const CAM_STYLE = {
    rapid:  { stroke: 'rgba(251,191,36,.82)',  width: 1.05, dash: [4, 4] },
    cut:    { stroke: 'rgba(34,211,238,.95)',  width: 1.7 },
    arc:    { stroke: 'rgba(96,165,250,.98)',  width: 1.85 },
    plunge: { stroke: 'rgba(251,146,60,.98)',  width: 1.8 },
    lead:   { stroke: 'rgba(74,222,128,.95)',  width: 1.55 },
    cycle:  { stroke: 'rgba(192,132,252,.98)', width: 1.75 }
  };
  const CAM_DRAW_ORDER = ['cut', 'plunge', 'lead', 'cycle', 'arc', 'rapid'];
  const camKindOf = seg => (seg && seg.kind) || (seg && seg.rapid ? 'rapid' : 'cut');

  function drawCamPaths(ctx, proj, cam, minPx){
    if(!cam || !cam.segments) return;
    CAM_DRAW_ORDER.forEach(kind => {
      const st = CAM_STYLE[kind] || CAM_STYLE.cut;
      cam.segments.forEach(seg => {
        if(camKindOf(seg) !== kind) return;
        const a = proj(seg.a), b = proj(seg.b);
        if(Math.hypot(a.x - b.x, a.y - b.y) < minPx) return;
        ctx.save();
        if(st.dash) ctx.setLineDash(st.dash);
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = st.width;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      });
    });
    const anim = cam.anim;
    if(anim && anim.seg){
      const a = proj(anim.seg.a), b = proj(anim.seg.b);
      ctx.save();
      ctx.strokeStyle = 'rgba(248,250,252,.95)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* Реальная геометрия и цвет инструмента — модуль js/tool-draw.js. */
  function drawTool3D(ctx, P, anim){
    if(window.ZagToolDraw) window.ZagToolDraw.draw3D(ctx, P, anim);
  }

  function drawToolTop(ctx, T, anim, scale){
    if(window.ZagToolDraw) window.ZagToolDraw.drawTop(ctx, T, anim, scale);
  }

  /* ---------- canvas helpers ---------- */

  function fitCanvas(canvas){
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(1, rect.width);
    const H = Math.max(1, rect.height);
    const cw = Math.round(W * dpr);
    const ch = Math.round(H * dpr);
    if(canvas.width !== cw || canvas.height !== ch){
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W, H };
  }

  function haloText(ctx, text, x, y, color, font, align = 'left'){
    ctx.save();
    ctx.font = font || ('12px ' + UI_FONT);
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = COL.halo;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function arrowScreen(ctx, x1, y1, x2, y2, color, hl){
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - hl * Math.cos(ang - 0.42), y2 - hl * Math.sin(ang - 0.42));
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - hl * Math.cos(ang + 0.42), y2 - hl * Math.sin(ang + 0.42));
    ctx.stroke();
  }

  function polygonPath(ctx, pts){
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
  }

  function gridStep(scale){
    return Math.pow(10, Math.ceil(Math.log10(Math.max(34 / scale, 1e-9))));
  }

  function drawStockFaces(ctx, per2d, g, P){
    const top = per2d.map(p => P({ x: p.x, y: p.y, z: g.z1 }));
    const bot = per2d.map(p => P({ x: p.x, y: p.y, z: g.z0 }));
    const n = per2d.length;
    const faces = [{ pts: top, alpha: 0.50, cap: true }, { pts: bot, alpha: 0.37, cap: true }];
    for(let i = 0; i < n; i++){
      const j = (i + 1) % n;
      faces.push({ pts: [bot[i], bot[j], top[j], top[i]], alpha: 0.42 });
    }
    faces.forEach(f => { f.depth = f.pts.reduce((a, p) => a + p.d, 0) / f.pts.length; });
    faces.sort((a, b) => a.depth - b.depth);
    const fillCol = a => 'rgba(56,120,180,' + a + ')';
    const edgeCol = 'rgba(147,197,253,.92)';
    faces.forEach(f => {
      polygonPath(ctx, f.pts);
      ctx.fillStyle = fillCol(f.alpha);
      ctx.fill();
      if(f.cap){
        ctx.strokeStyle = edgeCol;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    });
    /* видимые боковые рёбра/силуэт: без линий на каждой грани скругления */
    const o = P({ x: 0, y: 0, z: 0 });
    const ex = P({ x: 1, y: 0, z: 0 }), ey = P({ x: 0, y: 1, z: 0 });
    const vx = ex.d - o.d, vy = ey.d - o.d;
    const orient = M.signedArea(per2d) >= 0 ? 1 : -1;
    const normals = [];
    for(let i = 0; i < n; i++){
      const a = per2d[i], b = per2d[(i + 1) % n];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      normals.push({ x: orient > 0 ? dy / l : -dy / l, y: orient > 0 ? -dx / l : dx / l });
    }
    const vis = normals.map(nm => nm.x * vx + nm.y * vy > 1e-6);
    ctx.save();
    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for(let i = 0; i < n; i++){
      if(!vis[i]) continue;
      const a = bot[i], b = bot[(i + 1) % n];
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for(let i = 0; i < n; i++){
      const prev = (i - 1 + n) % n;
      if(!vis[i] && !vis[prev]) continue;
      const dot = normals[prev].x * normals[i].x + normals[prev].y * normals[i].y;
      if(vis[i] === vis[prev] && dot > Math.cos(0.35)) continue;
      const a = bot[i], b = top[i];
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- результат обработки: снятый торцеванием слой ---------- */

  /* Сводка по снятому слою: null, если торцевания нет (тогда вид результата совпадает с обычным). */
  function resultInfo(state, g){
    if(!state || !state.stock || !g) return null;
    const tops = M.opTopOffsets(state);
    if(!(tops.removed > 1e-6)) return null;
    return { topZ: tops.topAfter, topBefore: tops.topBefore, removed: tops.removed };
  }

  /* Верх и дно операции с учётом снятого слоя: top — видимый верх заготовки,
     bot — фактическое дно от верха на момент операции; exists — полость ещё осталась. */
  function opGeomAt(op, i, g, ri){
    if(!ri) return { top: g.z1, bot: Math.max(g.z0, g.z1 - Math.max(0, Number(op.depth) || 0)), exists: true };
    const opTop = ri.topBefore[i] != null ? ri.topBefore[i] : g.z1;
    const top = Math.min(opTop, ri.topZ);
    const through = (op.type === 'hole' || op.type === 'thread') ? !!op.through : false;
    const bot = through ? g.z0 : Math.max(g.z0, opTop - Math.max(0, Number(op.depth) || 0));
    return { top, bot, opTop, exists: bot < top - 1e-6 };
  }

  function resultBadge(ctx, ri, W){
    /* по центру верхнего поля ниже строки бейджей: не перекрывает бейдж вида слева и кнопку смены вида справа */
    haloText(ctx, `РЕЗУЛЬТАТ ОБРАБОТКИ · снято торцеванием ${M.fmt(ri.removed)} мм · верх Z ${M.fmt(ri.topZ)}`,
      W / 2, 40, '#86efac', 'bold 11px ' + UI_FONT, 'center');
  }

  /* ---------- 3D ---------- */

  /* Цилиндрические участки отверстия сверху вниз: верхние ступени (если есть) и основное отверстие.
     topZ — если верх заготовки уже срезан торцеванием, секции обрезаются по нему. */
  function holeSections(hole, g, topZ){
    const z1 = g.z1;
    const zLim = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    const baseBot = hole.through ? g.z0 : Math.max(g.z0, z1 - Math.max(0, Number(hole.depth) || 0));
    const steps = (Array.isArray(hole.steps) ? hole.steps : [])
      .filter(st => st && st.d > 0.1 && st.depth > 0)
      .slice().sort((a, b) => a.depth - b.depth);
    const out = [];
    let top = z1;
    steps.forEach(st => {
      const bot = Math.max(g.z0, z1 - st.depth);
      /* ступень на всю глубину отверстия (bot == baseBot) тоже рисуется — иначе верхний Ø терялся */
      if(bot < top - 1e-6 && bot >= baseBot - 1e-6){
        out.push({ d: st.d, zTop: top, zBot: bot });
        top = bot;
      }
    });
    if(top > baseBot + 1e-6) out.push({ d: hole.d, zTop: top, zBot: baseBot });
    if(!out.length) out.push({ d: hole.d, zTop: z1, zBot: Math.min(z1, baseBot) });
    if(topZ == null) return out;
    const clipped = [];
    out.forEach(sec => {
      if(sec.zBot >= zLim - 1e-6) return;
      const zt = Math.min(sec.zTop, zLim);
      if(zt > sec.zBot + 1e-6) clipped.push({ d: sec.d, zTop: zt, zBot: sec.zBot });
    });
    return clipped;
  }

  function stockPerimeter(g){ return M.stockPerimeterPoints ? M.stockPerimeterPoints(g) : null; }
  function stockTopPath(ctx, map, g, z){
    const per = stockPerimeter(g);
    if(!per) return false;
    polygonPath(ctx, per.map(p => map(p.x, p.y, z)));
    return true;
  }

  function punchCut(ctx, pathFn, through, redraw, clipFn){
    ctx.save();
    if(clipFn){ clipFn(); ctx.clip(); }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    pathFn(); ctx.fill();
    ctx.restore();
    ctx.save();
    if(clipFn){ clipFn(); ctx.clip(); }
    pathFn(); ctx.clip();
    if(through){ if(redraw) redraw(); }
    else { pathFn(); ctx.fillStyle = 'rgba(12,44,84,.86)'; ctx.fill(); }
    ctx.restore();
  }
  function cutHole3D(ctx, P, g, hole, topZ, through, redraw){
    const secs = holeSections(hole, g, topZ);
    if(!secs.length) return;
    const r = Math.max(0.01, secs[0].d / 2), z = secs[0].zTop;
    punchCut(ctx, () => { polygonPath(ctx, M.circlePoints(hole.x, hole.y, r, 36).map(p => P({ x: p.x, y: p.y, z }))); }, through, redraw);
  }

  function cavityWalls(ctx, top, bot, cTop, cBot){
    const n = Math.min(top.length, bot.length);
    if(n < 2) return;
    const ys = top.concat(bot).map(p => p.y);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const gr = ctx.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, cTop); gr.addColorStop(1, cBot);
    ctx.save();
    polygonPath(ctx, top); ctx.clip();
    ctx.fillStyle = gr;
    for(let k = 0; k < n; k++){
      const q = (k + 1) % n;
      polygonPath(ctx, [top[k], top[q], bot[q], bot[k]]);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHole3D(ctx, P, g, hole, color, fill, label, topZ){
    const secs = holeSections(hole, g, topZ);
    if(!secs.length) return;
    const zLabel = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    secs.forEach((sec, si) => {
      const r = Math.max(0.01, sec.d / 2);
      const top = M.circlePoints(hole.x, hole.y, r, 36).map(p => P({ x: p.x, y: p.y, z: sec.zTop }));
      const bot = M.circlePoints(hole.x, hole.y, r, 36).map(p => P({ x: p.x, y: p.y, z: sec.zBot }));
      if(!hole.through){
        polygonPath(ctx, bot);
        ctx.fillStyle = 'rgba(10,34,70,.95)';
        ctx.fill();
      }
      cavityWalls(ctx, top, bot, 'rgba(22,62,110,.82)', 'rgba(6,20,44,.94)');
      ctx.strokeStyle = `rgba(${fill},.36)`;
      ctx.lineWidth = 1;
      for(let k = 0; k < 4; k++){
        const a = Math.PI / 2 * k;
        const ax = hole.x + r * Math.cos(a), ay = hole.y + r * Math.sin(a);
        const p1 = P({ x: ax, y: ay, z: sec.zTop });
        const p2 = P({ x: ax, y: ay, z: sec.zBot });
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([4, 3]);
      polygonPath(ctx, bot);
      ctx.strokeStyle = `rgba(${fill},.55)`;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.restore();
      polygonPath(ctx, top);
      if(si === 0){
        ctx.fillStyle = 'rgba(0,0,0,0)';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      }
    });
    const c = P({ x: hole.x, y: hole.y, z: zLabel });
    haloText(ctx, label, c.x, c.y + 3.5, color, BOLD, 'center');
  }

  /* ---------- элементы заготовки: 3D, сверху, наложение ---------- */

  function drawElement3D(ctx, P, g, el, label, bad, topZ, redraw, state, idx){
    if(el.kind === 'boss' && window.ZagFaceDraw && window.ZagFaceDraw.hasBossMods(state, idx, g, el)){ window.ZagFaceDraw.drawBoss3D(ctx, P, g, el, label, bad, topZ, state, idx); return; }
    const per = M.elementFootprint(el, 36);
    const isBoss = el.kind === 'boss';
    const col = bad ? COL.bad : (isBoss ? COL.boss : COL.cut);
    const fill = bad ? COL.badFill : (isBoss ? COL.bossFill : COL.cutFill);
    const zTop = topZ != null ? Math.min(g.z1, topZ) : g.z1;
    if(isBoss){
      const zLo = zTop, zHi = zTop + el.depth;
      const top = per.map(p => P({ x: p.x, y: p.y, z: zHi }));
      const bot = per.map(p => P({ x: p.x, y: p.y, z: zLo }));
      const faces = [];
      for(let i = 0; i < per.length; i++){
        const j = (i + 1) % per.length;
        const pts = [bot[i], bot[j], top[j], top[i]];
        faces.push({ pts, depth: pts.reduce((a, p) => a + p.d, 0) / 4 });
      }
      faces.sort((a, b) => a.depth - b.depth);
      faces.forEach(f => {
        polygonPath(ctx, f.pts);
        ctx.fillStyle = `rgba(${fill},.15)`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${fill},.7)`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      });
      polygonPath(ctx, top);
      ctx.fillStyle = `rgba(${fill},.22)`;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      const c = P({ x: el.x, y: el.y, z: zHi });
      haloText(ctx, label, c.x, c.y + 3.5, col, BOLD, 'center');
    } else {
      const zBot = el.through ? g.z0 : Math.max(g.z0, g.z1 - el.depth);
      if(zTop <= zBot + 1e-6) return; /* вырез полностью срезан торцеванием */
      const top = per.map(p => P({ x: p.x, y: p.y, z: zTop }));
      const bot = per.map(p => P({ x: p.x, y: p.y, z: zBot }));
      punchCut(ctx, () => polygonPath(ctx, top), !!el.through, redraw, () => { stockTopPath(ctx, (x, y, z) => P({ x, y, z }), g, zTop); });
      if(!el.through){
        polygonPath(ctx, bot);
        ctx.fillStyle = 'rgba(10,34,70,.95)';
        ctx.fill();
      }
      cavityWalls(ctx, top, bot, 'rgba(22,62,110,.82)', 'rgba(6,20,44,.94)');
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      polygonPath(ctx, top);
      ctx.stroke();
      ctx.strokeStyle = `rgba(${fill},.5)`;
      ctx.lineWidth = 1;
      polygonPath(ctx, bot);
      ctx.stroke();
      for(let k = 0; k < 4; k++){
        const idx = Math.floor(k * per.length / 4);
        ctx.beginPath();
        ctx.moveTo(top[idx].x, top[idx].y);
        ctx.lineTo(bot[idx].x, bot[idx].y);
        ctx.stroke();
      }
      ctx.restore();
      const c = P({ x: el.x, y: el.y, z: zTop });
      haloText(ctx, label, c.x, c.y + 3.5, col, BOLD, 'center');
    }
  }

  function drawElementTop(ctx, T, el, label, bad, hovered, g){
    const per = M.elementFootprint(el, 40);
    const isBoss = el.kind === 'boss';
    const col = bad ? COL.bad : (isBoss ? COL.boss : COL.cut);
    const fill = bad ? COL.badFill : (isBoss ? COL.bossFill : COL.cutFill);
    ctx.save();
    if(!isBoss) ctx.setLineDash([5, 4]);
    if(!isBoss && stockTopPath(ctx, (x, y) => T(x, y), g, 0)) ctx.clip();
    polygonPath(ctx, per.map(p => T(p.x, p.y)));
    ctx.fillStyle = isBoss ? (hovered ? `rgba(${fill},.28)` : `rgba(${fill},.12)`) : (el.through ? 'rgba(0,0,0,0)' : (hovered ? 'rgba(40,32,8,.25)' : 'rgba(12,44,84,.80)'));
    ctx.fill();
    ctx.strokeStyle = hovered ? '#f5d0fe' : col;
    ctx.lineWidth = hovered ? 2.4 : 1.7;
    ctx.stroke();
    ctx.restore();
    const c = T(el.x, el.y);
    haloText(ctx, label, c.x, c.y + 3.5, hovered ? '#f5d0fe' : col, BOLD, 'center');
  }

  /* Точка в плане → что под ней: операция-отверстие, готовое отверстие, элемент,
     верхняя грань или боковая грань/вне заготовки. */
  function classifyPoint(state, g, wx, wy){
    const ops = Array.isArray(state.ops) ? state.ops : [];
    for(let i = ops.length - 1; i >= 0; i--){
      const op = ops[i];
      if((op.type === 'hole' || op.type === 'thread') && Math.hypot(wx - op.x, wy - op.y) <= op.d / 2 + 1e-9){
        return { kind: 'holeop', index: i, x: wx, y: wy };
      }
    }
    const holes = Array.isArray(state.stock.holes) ? state.stock.holes : [];
    for(let j = holes.length - 1; j >= 0; j--){
      const h = holes[j];
      if(Math.hypot(wx - h.x, wy - h.y) <= M.stockHoleMaxD(h) / 2 + 1e-9){
        return { kind: 'hole', index: j, x: wx, y: wy };
      }
    }
    const els = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    for(let i = els.length - 1; i >= 0; i--){
      if(els[i].disabled) continue;
      if(M.elementInsideDist(els[i], wx, wy) >= -1e-9) return { kind: 'el', index: i, x: wx, y: wy, side: false };
    }
    if(M.stockInsideDist(g, wx, wy) >= -1e-9) return { kind: 'top', x: wx, y: wy };
    return { kind: 'side', x: wx, y: wy };
  }

  function convexHull(pts){
    const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    if(p.length <= 2) return p;
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lo = [];
    for(const q of p){
      while(lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
      lo.push(q);
    }
    const up = [];
    for(let i = p.length - 1; i >= 0; i--){
      const q = p[i];
      while(up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
      up.push(q);
    }
    lo.pop(); up.pop();
    return lo.concat(up);
  }

  function pointInConvex(px, py, poly){
    if(!poly || poly.length < 3) return false;
    let sign = 0;
    for(let i = 0; i < poly.length; i++){
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const cr = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
      if(Math.abs(cr) < 1e-9) continue;
      const s = cr > 0 ? 1 : -1;
      if(sign === 0) sign = s;
      else if(s !== sign) return false;
    }
    return true;
  }

  function draw3D(canvas, state, view, validation, cam, resultMode){
    const { ctx, W, H } = fitCanvas(canvas);
    ctx.clearRect(0, 0, W, H);
    if(!state.stock) return;

    const g = M.geom(state);
    const ri = resultMode ? resultInfo(state, g) : null;
    const gD = ri ? Object.assign({}, g, { z1: ri.topZ, zMax: Math.max(ri.topZ, g.zMax) }) : g;
    const issues = (validation && validation.opIssues) || [];
    const holeIssues = (validation && validation.holeIssues) || [];
    const elementIssues = (validation && validation.elementIssues) || [];
    const stockHoles = Array.isArray(state.stock.holes) ? state.stock.holes : [];
    const stockEls = Array.isArray(state.stock.elements) ? state.stock.elements : [];

    const scx = (g.x0 + g.x1) / 2;
    const scy = (g.y0 + g.y1) / 2;
    const scz = (g.z0 + g.z1) / 2;
    const rot = SV ? SV.activeRot(state) : null;
    const rotPt = p => rot ? SV.rotPoint(g, rot, p) : p;

    const az = view.az * Math.PI / 180;
    const el = Math.max(-85, Math.min(85, view.el)) * Math.PI / 180;
    const dx = Math.cos(el) * Math.cos(az);
    const dy = Math.cos(el) * Math.sin(az);
    const dz = Math.sin(el);
    const rx = -Math.sin(az), ry = Math.cos(az);
    const ux = -dz * Math.cos(az), uy = -dz * Math.sin(az), uz = Math.cos(el);

    const loc = p => {
      const qx = p.x - scx, qy = p.y - scy, qz = p.z - scz;
      return {
        u: qx * rx + qy * ry,
        v: qx * ux + qy * uy + qz * uz,
        d: qx * dx + qy * dy + qz * dz
      };
    };

    const axisLen = Math.max(g.x1 - g.x0, g.y1 - g.y0, g.z1 - g.z0) * 0.42;
    const fitPts = [
      { x: g.x0, y: g.y0, z: g.z0 }, { x: g.x1, y: g.y0, z: g.z0 },
      { x: g.x1, y: g.y1, z: g.z0 }, { x: g.x0, y: g.y1, z: g.z0 },
      { x: g.x0, y: g.y0, z: g.z1 }, { x: g.x1, y: g.y0, z: g.z1 },
      { x: g.x1, y: g.y1, z: g.z1 }, { x: g.x0, y: g.y1, z: g.z1 }
    ].map(rotPt).concat([
      { x: 0, y: 0, z: 0 },
      { x: axisLen, y: 0, z: 0 }, { x: 0, y: axisLen, z: 0 }, { x: 0, y: 0, z: axisLen }
    ]);
    const fd = window.ZagFixtureDraw.plan(state, g);
    if(!fixtureOff()) window.ZagFixtureDraw.fit3D(fd).forEach(p => fitPts.push(p));
    stockEls.forEach(be => {
      if(be.kind !== 'boss' || be.disabled) return;
      M.elementFootprint(be, 12).forEach(p => {
        fitPts.push(rotPt({ x: p.x, y: p.y, z: g.z1 }));
        fitPts.push(rotPt({ x: p.x, y: p.y, z: g.z1 + be.depth }));
      });
    });
    /* траектории и точки CAM вписываем в кадр (по полной программе, чтобы вид не «прыгал» при прогоне) */
    const fitSegs3 = (cam && (cam.fitSegments || cam.segments)) || [];
    fitSegs3.forEach(sg => { fitPts.push(rotPt(sg.a), rotPt(sg.b)); });
    const fitPts3 = (cam && (cam.fitPoints || cam.points)) || [];
    fitPts3.forEach(p => {
      const r = Math.max(p.r || 0, 1);
      fitPts.push(rotPt({ x: p.x + r, y: p.y, z: g.z1 }), rotPt({ x: p.x - r, y: p.y, z: g.z1 }),
        rotPt({ x: p.x, y: p.y + r, z: g.z1 }), rotPt({ x: p.x, y: p.y - r, z: g.z1 }));
    });

    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    fitPts.forEach(p => {
      const l = loc(p);
      if(l.u < minU) minU = l.u;
      if(l.u > maxU) maxU = l.u;
      if(l.v < minV) minV = l.v;
      if(l.v > maxV) maxV = l.v;
    });
    const spanU = Math.max(1e-6, maxU - minU);
    const spanV = Math.max(1e-6, maxV - minV);
    const scale = Math.min(Math.max(40, W - 56) / spanU, Math.max(40, H - 56) / spanV) * view.zoom;
    const ox = W / 2 - ((minU + maxU) / 2) * scale + (Number(view.panX) || 0);
    const oy = H / 2 + ((minV + maxV) / 2) * scale + (Number(view.panY) || 0);
    const Praw = p => {
      const l = loc(p);
      return { x: ox + l.u * scale, y: oy - l.v * scale, d: l.d };
    };
    const P = p => Praw(rotPt(p));

    const redrawBase = () => { if(!fixtureOff()) window.ZagFixtureDraw.draw3DBase(ctx, Praw, state, g, fd); };
    redrawBase();

    if(window.ZagDatumDraw && window.ZagDatumDraw.draw3D) window.ZagDatumDraw.draw3D(ctx, P, state, g);
    /* ---- заготовка (в режиме результата — с опущенным торцеванием верхом) ---- */
    if(window.ZagFaceDraw && window.ZagFaceDraw.drawStock3D(ctx, P, gD, state)){ /* фаски/скругления по граням */ }
    else if(g.shape === 'box'){
      const per = stockPerimeter(g);
      drawStockFaces(ctx, per, gD, P);
    } else if(g.shape === 'hex'){
      drawStockFaces(ctx, M.hexPoints(g.cx, g.cy, g.S), gD, P);
    } else if(g.shape === 'prism'){
      drawStockFaces(ctx, g.points, gD, P);
    } else if(g.shape === 'revolve'){
      const prof = g.profile;
      const n = 30;
      const pt3 = (p, th) => g.axis === 'x'
        ? { x: p.a, y: p.r * Math.cos(th), z: p.r * Math.sin(th) }
        : { x: p.r * Math.cos(th), y: p.a, z: p.r * Math.sin(th) };
      const faces = [];
      for(let i = 0; i < prof.length; i++){
        const p = prof[i], q = prof[(i + 1) % prof.length];
        for(let k = 0; k < n; k++){
          const t0 = Math.PI * 2 * k / n, t1 = Math.PI * 2 * (k + 1) / n;
          const pts = [P(pt3(p, t0)), P(pt3(q, t0)), P(pt3(q, t1)), P(pt3(p, t1))];
          const depth = pts.reduce((a, v) => a + v.d, 0) / 4;
          faces.push({ pts, depth });
        }
      }
      faces.sort((a, b) => a.depth - b.depth);
      faces.forEach(f => {
        polygonPath(ctx, f.pts);
        ctx.fillStyle = `rgba(${COL.stockFill},.45)`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(147,197,253,.25)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      });
    } else {
      /* цилиндр */
      const top = M.circlePoints(g.cx, g.cy, g.R, 56).map(p => P({ x: p.x, y: p.y, z: gD.z1 }));
      const bot = M.circlePoints(g.cx, g.cy, g.R, 56).map(p => P({ x: p.x, y: p.y, z: g.z0 }));
      polygonPath(ctx, bot);
      ctx.fillStyle = `rgba(${COL.stockFill},.38)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(147,197,253,.62)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.strokeStyle = `rgba(${COL.stockFill},.66)`;
      ctx.lineWidth = 1;
      for(let k = 0; k < 24; k++){
        const a = Math.PI * 2 * k / 24;
        const x = g.cx + g.R * Math.cos(a), y = g.cy + g.R * Math.sin(a);
        const a1 = P({ x, y, z: gD.z1 });
        const b1 = P({ x, y, z: g.z0 });
        ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(b1.x, b1.y); ctx.stroke();
      }
      polygonPath(ctx, top);
      ctx.fillStyle = `rgba(${COL.stockFill},.51)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(147,197,253,.95)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    /* исходный верх заготовки до торцевания — пунктиром, чтобы видеть снятый слой */
    if(ri){
      const perOld = g.shape === 'cyl' ? M.circlePoints(g.cx, g.cy, g.R, 56)
        : g.shape === 'hex' ? M.hexPoints(g.cx, g.cy, g.S)
        : g.shape === 'prism' ? g.points
        : g.shape === 'box' ? stockPerimeter(g) : null;
      if(perOld){
        ctx.save();
        ctx.setLineDash([5, 5]);
        polygonPath(ctx, perOld.map(p => P({ x: p.x, y: p.y, z: g.z1 })));
        ctx.strokeStyle = 'rgba(148,163,184,.42)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }
    }


    /* ---- элементы заготовки: выступы и вырезы ---- */
    stockEls.forEach((be, i) => {
      if(be.disabled) return;
      const bad = !!(elementIssues[i] && elementIssues[i].length);
      drawElement3D(ctx, P, g, be, M.elementLabel(stockEls, i), bad, ri ? ri.topZ : undefined, redrawBase, state, i);
      if(be.kind === 'cut' && window.ZagFaceDraw) window.ZagFaceDraw.drawCutOverlay3D(ctx, P, state, g, be, i, ri ? ri.topZ : undefined);
    });

    /* ---- готовые отверстия заготовки ---- */
    stockHoles.forEach((h, j) => {
      cutHole3D(ctx, P, g, h, ri ? ri.topZ : undefined, !!h.through, redrawBase);
      const bad = !!(holeIssues[j] && holeIssues[j].length);
      drawHole3D(ctx, P, g, h,
        bad ? COL.bad : COL.stockHole,
        bad ? COL.badFill : COL.stockHoleFill,
        'Г' + (j + 1), ri ? ri.topZ : undefined);
      if(window.ZagFaceDraw) window.ZagFaceDraw.drawHoleRim3D(ctx, P, state, g, h, j, ri ? ri.topZ : undefined);
    });

    if(window.ZagSideFeatures) window.ZagSideFeatures.draw3D(ctx, P, state, g);

    /* ---- операции обработки ---- */
    state.ops.forEach((op, i) => {
      const bad = !!(issues[i] && issues[i].length);
      const isThread = op.type === 'thread';
      const col = bad ? COL.bad : (isThread ? COL.thread : COL.op);
      const fill = bad ? COL.badFill : (isThread ? COL.threadFill : COL.opFill);
      /* в режиме результата операция могла быть полностью срезана последующим торцеванием */
      const rg = opGeomAt(op, i, g, ri);
      if(ri && !rg.exists) return;
      const zTop = rg.top, zBotOp = rg.bot;
      const gOp = ri ? Object.assign({}, g, { z1: zTop }) : g;

      if(op.type === 'pocket'){
        const rr = M.effectivePocketRadius(op);
        const per = M.roundedRectPoints(op.x, op.y, op.w, op.h, rr, 3);
        const zBot = zBotOp;
        const top = per.map(p => P({ x: p.x, y: p.y, z: zTop }));
        const bot = per.map(p => P({ x: p.x, y: p.y, z: zBot }));
        punchCut(ctx, () => polygonPath(ctx, top), false, redrawBase, () => { stockTopPath(ctx, (x, y, z) => P({ x, y, z }), g, zTop); });

        ctx.strokeStyle = `rgba(${fill},.38)`;
        ctx.lineWidth = 1;
        for(let k = 0; k < top.length; k++){
          ctx.beginPath();
          ctx.moveTo(top[k].x, top[k].y);
          ctx.lineTo(bot[k].x, bot[k].y);
          ctx.stroke();
        }
        polygonPath(ctx, bot);
        ctx.fillStyle = 'rgba(10,34,70,.95)';
        ctx.fill();
        cavityWalls(ctx, top, bot, 'rgba(22,62,110,.82)', 'rgba(6,20,44,.94)');
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.7;
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([5, 4]);
        polygonPath(ctx, top);
        ctx.strokeStyle = `rgba(${fill},.55)`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
        const c = P({ x: op.x, y: op.y, z: zBot });
        haloText(ctx, String(i + 1), c.x, c.y + 3.5, col, BOLD, 'center');
      } else if(op.type === 'face' || op.type === 'chamfer_outer'){
        const per2 = g.shape === 'cyl' ? M.circlePoints(g.cx, g.cy, g.R, 56)
          : g.shape === 'hex' ? M.hexPoints(g.cx, g.cy, g.S)
          : g.shape === 'prism' ? g.points
          : g.shape === 'box' ? stockPerimeter(g)
          : null;
        if(per2){
          const z = op.type === 'face' ? zTop : zBotOp;
          ctx.save();
          ctx.setLineDash([7, 5]);
          polygonPath(ctx, per2.map(p => P({ x: p.x, y: p.y, z })));
          ctx.strokeStyle = `rgba(${fill},.9)`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
          const c = P({ x: g.cx, y: g.cy, z });
          haloText(ctx, String(i + 1), c.x, c.y + 3.5, col, BOLD, 'center');
        }
      } else if(op.type === 'slot'){
        const z = zBotOp;
        const slotR = Math.max(0.5, (M.toolFor(op, state.tools).d || 10) / 2);
        punchCut(ctx, () => polygonPath(ctx, [P({ x: g.x0, y: op.y - slotR, z: zTop }), P({ x: g.x1, y: op.y - slotR, z: zTop }), P({ x: g.x1, y: op.y + slotR, z: zTop }), P({ x: g.x0, y: op.y + slotR, z: zTop })]), false, redrawBase, () => { stockTopPath(ctx, (x, y, z) => P({ x, y, z }), g, zTop); });
        const sTop = [P({ x: g.x0, y: op.y - slotR, z: zTop }), P({ x: g.x1, y: op.y - slotR, z: zTop }), P({ x: g.x1, y: op.y + slotR, z: zTop }), P({ x: g.x0, y: op.y + slotR, z: zTop })];
        const sBot = [P({ x: g.x0, y: op.y - slotR, z: z }), P({ x: g.x1, y: op.y - slotR, z: z }), P({ x: g.x1, y: op.y + slotR, z: z }), P({ x: g.x0, y: op.y + slotR, z: z })];
        cavityWalls(ctx, sTop, sBot, 'rgba(22,62,110,.82)', 'rgba(6,20,44,.94)');
        polygonPath(ctx, sBot); ctx.fillStyle = 'rgba(10,34,70,.95)'; ctx.fill();
        const a1 = P({ x: g.x0, y: op.y, z: zTop }), b1 = P({ x: g.x1, y: op.y, z: zTop });
        const a2 = P({ x: g.x0, y: op.y, z }), b2 = P({ x: g.x1, y: op.y, z });
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(a1.x, a1.y); ctx.lineTo(b1.x, b1.y);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = `rgba(${fill},.75)`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y);
        ctx.stroke();
        ctx.restore();
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y);
        ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y);
        ctx.stroke();
        const c = P({ x: (g.x0 + g.x1) / 2, y: op.y, z: zTop });
        haloText(ctx, String(i + 1), c.x, c.y - 6, col, BOLD, 'center');
      } else if(op.type === 'step'){
        const zBot = zBotOp;
        const Rs = Math.max(0.1, op.stepD / 2);
        const top = M.circlePoints(op.x, op.y, Rs, 32).map(p => P({ x: p.x, y: p.y, z: zTop }));
        const bot = M.circlePoints(op.x, op.y, Rs, 32).map(p => P({ x: p.x, y: p.y, z: zBot }));
        const inner = M.circlePoints(op.x, op.y, Math.max(0.05, op.pilotD / 2), 28).map(p => P({ x: p.x, y: p.y, z: zTop }));
        ctx.strokeStyle = `rgba(${fill},.42)`;
        ctx.lineWidth = 1;
        for(let k = 0; k < 4; k++){
          const a = Math.PI / 2 * k, ax = op.x + Rs * Math.cos(a), ay = op.y + Rs * Math.sin(a);
          const p1 = P({ x: ax, y: ay, z: zTop }), p2 = P({ x: ax, y: ay, z: zBot });
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
        ctx.save(); ctx.setLineDash([4, 3]); polygonPath(ctx, bot);
        ctx.strokeStyle = `rgba(${fill},.6)`; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
        polygonPath(ctx, top);
        ctx.fillStyle = `rgba(${fill},.13)`; ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.save(); ctx.setLineDash([3, 3]); polygonPath(ctx, inner);
        ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.stroke(); ctx.restore();
        const c = P({ x: op.x, y: op.y, z: zBot });
        haloText(ctx, String(i + 1), c.x, c.y + 3.5, col, BOLD, 'center');
      } else if(op.type === 'chamfer_hole'){
        cutHole3D(ctx, P, gOp, { x: op.x, y: op.y, d: op.edgeD, depth: Math.max(0.001, zTop - zBotOp), through: false }, zTop, false, redrawBase);
        drawHole3D(ctx, P, gOp, { x: op.x, y: op.y, d: op.edgeD, depth: Math.max(0.001, zTop - zBotOp), through: false }, col, fill, String(i + 1));
      } else if(op.type === 'edge_finish'){
        if(window.ZagFaceDraw) window.ZagFaceDraw.drawEdgeOp3D(ctx, P, state, g, op, i, col, fill);
      } else {
        cutHole3D(ctx, P, gOp, op.through ? op : Object.assign({}, op, { depth: Math.max(0.001, zTop - zBotOp) }), zTop, !!op.through, redrawBase);
        drawHole3D(ctx, P, gOp, op.through ? op : Object.assign({}, op, { depth: Math.max(0.001, zTop - zBotOp) }), col, fill, String(i + 1));
      }
    });

    if(!fixtureOff()) window.ZagFixtureDraw.draw3DClamps(ctx, Praw, state, g, fd);

    /* ---- траектории CAM ---- */
    if(cam && cam.segments){
      drawCamPaths(ctx, p => P(p), cam, 0.15);
      (cam.points || []).forEach(p => {
        const s = P({ x: p.x, y: p.y, z: g.z1 });
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(34,211,238,.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(4, (p.r || 4) * scale), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
    }

    if(window.ZagSketchDraw) window.ZagSketchDraw.draw3D(ctx, P, state);
    if(window.ZagFaceDraw) window.ZagFaceDraw.drawSelection3D(ctx, P, state, g);
    /* ---- оси активной WCS: направления привязаны к G53/столу и не вращаются с заготовкой ---- */
    const O = Praw({ x: 0, y: 0, z: 0 });
    const axes = [
      [{ x: axisLen, y: 0, z: 0 }, COL.axisX, 'X'],
      [{ x: 0, y: axisLen, z: 0 }, COL.axisY, 'Y'],
      [{ x: 0, y: 0, z: axisLen }, COL.axisZ, 'Z']
    ];
    const dShowAxis = k => !window.ZagDatumDraw || window.ZagDatumDraw.showAxis(k);
    const dShowPoint = () => !window.ZagDatumDraw || window.ZagDatumDraw.showPoint();
    axes.forEach(([to, color, label]) => {
      if(!dShowAxis(label)) return;
      const tp = Praw(to);
      const ang = Math.atan2(tp.y - O.y, tp.x - O.x);
      arrowScreen(ctx, O.x, O.y, tp.x, tp.y, color, 9);
      haloText(ctx, label, tp.x + 9 * Math.cos(ang), tp.y + 9 * Math.sin(ang) + 4, color,
        'bold 13px ' + UI_FONT, 'center');
    });
    if(dShowPoint()){
      ctx.beginPath();
      ctx.arc(O.x, O.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = COL.white;
      ctx.fill();
      ctx.strokeStyle = '#050814';
      ctx.lineWidth = 2;
      ctx.stroke();
      haloText(ctx, state.wcs, O.x + 9, O.y - 8, COL.white, 'bold 11px ' + UI_FONT);
    }

    if(ri) resultBadge(ctx, ri, W);
    /* инструмент в точке прогона — поверх всего */
    drawTool3D(ctx, P, cam && cam.anim);

    /* выбор грани по экранной точке (для меню по двойному клику) */
    const det = rx * uy - ry * ux;
    const invZ = (mx, my, z) => {
      const U = (mx - ox) / scale;
      const V = (oy - my) / scale;
      const qz = z - scz;
      const b = V - qz * uz;
      const qx = (U * uy - ry * b) / det;
      const qy = (rx * b - U * ux) / det;
      return { x: scx + qx, y: scy + qy, z };
    };
    const invM = p => rot ? SV.invRotPoint(g, rot, p) : p;
    const pick = (mx, my) => {
      if(!state.stock || !(det > 0.08)) return null;
      if(rot && (rot.x || rot.y)) return null;
      const ops = Array.isArray(state.ops) ? state.ops : [];
      const els = Array.isArray(state.stock.elements) ? state.stock.elements : [];
      /* выступы: силуэт = выпуклая оболочка проекций основания и верха */
      for(let i = els.length - 1; i >= 0; i--){
        const be = els[i];
        if(be.kind !== 'boss' || be.disabled) continue;
        const per = M.elementFootprint(be, 24);
        const zHi = g.z1 + be.depth;
        const hull = convexHull(
          per.map(p => P({ x: p.x, y: p.y, z: g.z1 }))
            .concat(per.map(p => P({ x: p.x, y: p.y, z: zHi })))
        );
        if(!pointInConvex(mx, my, hull)) continue;
        const topPt = invM(invZ(mx, my, zHi));
        if(topPt && M.elementInsideDist(be, topPt.x, topPt.y) >= -1e-6){
          return { kind: 'el', index: i, x: topPt.x, y: topPt.y, side: false };
        }
        return { kind: 'el', index: i, x: be.x, y: be.y, side: true };
      }
      const p1 = invM(invZ(mx, my, g.z1));
      if(!p1) return null;
      for(let i = ops.length - 1; i >= 0; i--){
        const op = ops[i];
        if((op.type === 'hole' || op.type === 'thread') && Math.hypot(p1.x - op.x, p1.y - op.y) <= op.d / 2 + 1e-9){
          return { kind: 'holeop', index: i, x: p1.x, y: p1.y };
        }
      }
      for(let j = stockHoles.length - 1; j >= 0; j--){
        const h = stockHoles[j];
        if(Math.hypot(p1.x - h.x, p1.y - h.y) <= M.stockHoleTopD(h) / 2 + 1e-9){
          return { kind: 'hole', index: j, x: p1.x, y: p1.y };
        }
      }
      for(let i = els.length - 1; i >= 0; i--){
        const be = els[i];
        if(be.kind === 'cut' && M.elementInsideDist(be, p1.x, p1.y) >= -1e-9){
          return { kind: 'el', index: i, x: p1.x, y: p1.y, side: false };
        }
      }
      if(M.stockInsideDist(g, p1.x, p1.y) >= -1e-9) return { kind: 'top', x: p1.x, y: p1.y };
      const out = -M.stockInsideDist(g, p1.x, p1.y);
      const span = Math.max(g.x1 - g.x0, g.y1 - g.y0, 1);
      const maxOut = (g.z1 - g.z0) / Math.max(0.08, Math.tan(el)) + Math.max(6, span * 0.12);
      if(out <= maxOut) return { kind: 'side', x: p1.x, y: p1.y };
      return null;
    };
    const edgePts = window.ZagFaceCore && window.ZagFaceCore.pickEdges ? window.ZagFaceCore.pickEdges(state, g) : [];
    const edgeSegs = edgePts.map(e => {
      const a = P({ x: e.a.x, y: e.a.y, z: e.z }), b = P({ x: e.b.x, y: e.b.y, z: e.z });
      return { key: e.key, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    });
    const pickEdge = (mx, my) => {
      let best = null, bd = 8.5;
      edgeSegs.forEach(sg => {
        const dx = sg.x2 - sg.x1, dy = sg.y2 - sg.y1;
        const l2 = dx * dx + dy * dy;
        const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((mx - sg.x1) * dx + (my - sg.y1) * dy) / l2)) : 0;
        const d = Math.hypot(mx - (sg.x1 + dx * t), my - (sg.y1 + dy * t));
        if(d < bd){ bd = d; best = sg.key; }
      });
      return best;
    };
    return { W, H, pick, pickEdge };
  }

  /* ---------- вид сверху ---------- */

  function drawTop(canvas, state, hover, validation, cam, resultMode){
    const { ctx, W, H } = fitCanvas(canvas);
    ctx.clearRect(0, 0, W, H);
    if(!state.stock) return null;

    const g = M.geom(state);
    const rot = SV ? SV.activeRot(state) : null;
    if(rot && SV.hasXY(rot)) return SV.drawTopProjected(ctx, { W, H, state, g, rot, validation, cam });
    const ri = resultMode ? resultInfo(state, g) : null;
    const issues = (validation && validation.opIssues) || [];
    const holeIssues = (validation && validation.holeIssues) || [];
    const stock = state.stock;
    const stockHoles = Array.isArray(stock.holes) ? stock.holes : [];
    const stockEls = Array.isArray(stock.elements) ? stock.elements : [];
    const elementIssues = (validation && validation.elementIssues) || [];
    const rb = rot ? F.orientedBounds(g, rot) : g;
    const fd = window.ZagFixtureDraw.plan(state, g);
    let bx0 = rot ? Math.min(rb.x0, 0) : rb.x0, bx1 = rot ? Math.max(rb.x1, 0) : rb.x1;
    let by0 = rot ? Math.min(rb.y0, 0) : rb.y0, by1 = rot ? Math.max(rb.y1, 0) : rb.y1;
    const grow = (x, y) => {
      if(x < bx0) bx0 = x;
      if(x > bx1) bx1 = x;
      if(y < by0) by0 = y;
      if(y > by1) by1 = y;
    };
    if(!fixtureOff()) window.ZagFixtureDraw.topPoints(fd).forEach(p => grow(p.x, p.y));
    const rotZ = (p, z) => rot ? SV.rotPoint(g, rot, { x: p.x, y: p.y, z: z != null ? z : g.z1 }) : p;
    const padCam = cam ? Math.max(0, Number(cam.fitRadius) || 0) : 0;
    const fitSegsT = (cam && (cam.fitSegments || cam.segments)) || [];
    fitSegsT.forEach(sg => {
      const a = rotZ(sg.a, sg.a.z), b = rotZ(sg.b, sg.b.z);
      grow(a.x - padCam, a.y - padCam); grow(a.x + padCam, a.y + padCam);
      grow(b.x - padCam, b.y - padCam); grow(b.x + padCam, b.y + padCam);
    });
    const fitPtsT = (cam && (cam.fitPoints || cam.points)) || [];
    fitPtsT.forEach(p => {
      const r = Math.max(p.r || 0, 1) + padCam;
      const q = rotZ(p, g.z1);
      grow(q.x - r, q.y - r);
      grow(q.x + r, q.y + r);
    });
    const bw = Math.max(1e-6, bx1 - bx0);
    const bh = Math.max(1e-6, by1 - by0);

    const padL = 58, padR = 70, padT = 64, padB = 46;
    const availW = Math.max(40, W - padL - padR);
    const availH = Math.max(40, H - padT - padB);
    const scale = Math.min(availW / bw, availH / bh);
    const x0s = padL + (availW - bw * scale) / 2;
    const yTopS = padT + (availH - bh * scale) / 2;
    const ox = x0s - bx0 * scale;
    const oy = yTopS + by1 * scale;
    const Traw = (x, y) => ({ x: ox + x * scale, y: oy - y * scale });
    const T = rot ? (x, y) => { const q = SV.rot2(g, rot, x, y); return Traw(q.x, q.y); } : Traw;

    /* сетка */
    const wxMin = (0 - ox) / scale, wxMax = (W - ox) / scale;
    const wyMin = (oy - H) / scale, wyMax = oy / scale;
    const step = gridStep(scale);
    ctx.strokeStyle = 'rgba(148,163,184,.075)';
    ctx.lineWidth = 1;
    if(isFinite(step) && step > 0){
      ctx.beginPath();
      for(let x = Math.ceil(wxMin / step) * step; x <= wxMax; x += step){
        const p = Traw(x, 0);
        ctx.moveTo(p.x, 0); ctx.lineTo(p.x, H);
      }
      for(let y = Math.ceil(wyMin / step) * step; y <= wyMax; y += step){
        const p = Traw(0, y);
        ctx.moveTo(0, p.y); ctx.lineTo(W, p.y);
      }
      ctx.stroke();
    }

    if(window.ZagDatumDraw && window.ZagDatumDraw.drawTop) window.ZagDatumDraw.drawTop(ctx, Traw, state, g, scale);
    /* заготовка */
    if(g.shape === 'box'){
      polygonPath(ctx, stockPerimeter(g).map(p => T(p.x, p.y)));
      ctx.fillStyle = 'rgba(125,211,252,.41)';
      ctx.fill();
      ctx.strokeStyle = COL.stock;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if(g.shape === 'hex'){
      polygonPath(ctx, M.hexPoints(g.cx, g.cy, g.S).map(p => T(p.x, p.y)));
      ctx.fillStyle = 'rgba(125,211,252,.41)';
      ctx.fill();
      ctx.strokeStyle = COL.stock;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if(g.shape === 'prism'){
      polygonPath(ctx, g.points.map(p => T(p.x, p.y)));
      ctx.fillStyle = 'rgba(125,211,252,.41)';
      ctx.fill();
      ctx.strokeStyle = COL.stock;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if(g.shape === 'revolve'){
      polygonPath(ctx, g.footprint.map(p => T(p.x, p.y)));
      ctx.fillStyle = 'rgba(125,211,252,.41)';
      ctx.fill();
      ctx.strokeStyle = COL.stock;
      ctx.lineWidth = 2;
      ctx.stroke();
      /* ось вращения */
      ctx.save();
      ctx.setLineDash([9, 4, 2, 4]);
      ctx.strokeStyle = 'rgba(192,132,252,.6)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if(g.axis === 'x'){
        const a = T(g.x0 - 8, 0), b = T(g.x1 + 8, 0);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      } else {
        const a = T(0, g.y0 - 8), b = T(0, g.y1 + 8);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      const c = T(g.cx, g.cy);
      const r = g.R * scale;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(125,211,252,.41)';
      ctx.fill();
      ctx.strokeStyle = COL.stock;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(147,197,253,.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(c.x - r - 14, c.y); ctx.lineTo(c.x + r + 14, c.y);
      ctx.moveTo(c.x, c.y - r - 14); ctx.lineTo(c.x, c.y + r + 14);
      ctx.stroke();
      ctx.restore();
    }

    if(g.shape === 'cyl' || g.shape === 'hex'){
      const c = T(g.cx, g.cy);
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(147,197,253,.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if(g.shape === 'cyl'){
        ctx.moveTo(c.x - g.R * scale, c.y); ctx.lineTo(c.x + g.R * scale, c.y);
        ctx.moveTo(c.x, c.y + g.R * scale); ctx.lineTo(c.x, c.y - g.R * scale);
      } else {
        const R = g.R;
        ctx.moveTo(c.x - R * scale, c.y); ctx.lineTo(c.x + R * scale, c.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    if(window.ZagFaceDraw) window.ZagFaceDraw.drawStockTop(ctx, T, state, g);
    if(!fixtureOff()) window.ZagFixtureDraw.drawTopBase(ctx, Traw, state, g, fd);

    /* элементы заготовки: выступы и вырезы */
    stockEls.forEach((be, i) => {
      if(be.disabled) return;
      const bad = !!(elementIssues[i] && elementIssues[i].length);
      const hov = !!(hover && hover.kind === 'el' && hover.index === i);
      drawElementTop(ctx, T, be, M.elementLabel(stockEls, i), bad, hov, g);
      if(window.ZagFaceDraw) window.ZagFaceDraw.drawElementTop(ctx, T, state, g, be, i);
    });

    /* готовые отверстия заготовки */
    stockHoles.forEach((h, j) => {
      const bad = !!(holeIssues[j] && holeIssues[j].length);
      const col = bad ? COL.bad : COL.stockHole;
      const fill = bad ? COL.badFill : COL.stockHoleFill;
      const p = T(h.x, h.y);
      const secs = holeSections(h, g, ri ? ri.topZ : undefined);
      if(!secs.length) return; /* отверстие полностью срезано торцеванием */
      const outerD = secs[0] ? secs[0].d : h.d;
      const rp = Math.max(3, outerD / 2 * scale);
      const hov = hover && hover.kind === 'sh' && hover.index === j;
      secs.forEach((sec, si) => {
        const rr = Math.max(2.5, sec.d / 2 * scale);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
        if(si === 0){
          ctx.fillStyle = hov ? 'rgba(94,234,212,.23)' : (h.through ? 'rgba(0,0,0,0)' : 'rgba(12,44,84,.80)');
          ctx.fill();
          ctx.strokeStyle = hov ? '#99f6e4' : col;
          ctx.lineWidth = hov ? 2.4 : 1.7;
          ctx.stroke();
        } else {
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = hov ? '#99f6e4' : col;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
      });
      const label = 'Г' + (j + 1);
      const ty = rp >= 12 ? p.y + 3.5 : p.y - rp - 4;
      haloText(ctx, label, p.x, ty, hov ? '#99f6e4' : col, BOLD, 'center');
      if(window.ZagFaceDraw) window.ZagFaceDraw.drawHoleTop(ctx, T, state, g, h, j);
    });

    /* операции обработки */
    state.ops.forEach((op, i) => {
      if(ri && !opGeomAt(op, i, g, ri).exists) return; /* срезано последующим торцеванием */
      const bad = !!(issues[i] && issues[i].length);
      const isThread = op.type === 'thread';
      const col = bad ? COL.bad : (isThread ? COL.thread : COL.op);
      const fill = bad ? COL.badFill : (isThread ? COL.threadFill : COL.opFill);
      const hov = hover && hover.kind === 'op' && hover.index === i;
      const ccol = hov ? '#fde68a' : col;

      if(op.type === 'pocket'){
        const rr = M.effectivePocketRadius(op);
        polygonPath(ctx, M.roundedRectPoints(op.x, op.y, op.w, op.h, rr, 4).map(p => T(p.x, p.y)));
        ctx.fillStyle = hov ? 'rgba(253,230,138,.2)' : 'rgba(12,44,84,.80)';
        ctx.fill();
        ctx.strokeStyle = ccol;
        ctx.lineWidth = hov ? 2.4 : 1.7;
        ctx.stroke();
        const pc = T(op.x, op.y);
        haloText(ctx, String(i + 1), pc.x, pc.y + 3.5, ccol, BOLD, 'center');
      } else if(op.type === 'face'){
        const tl = T(g.x0, g.y1);
        let any = true;
        if(g.shape === 'box'){
          polygonPath(ctx, stockPerimeter(g).map(p => T(p.x, p.y)));
        } else {
          const per = g.shape === 'cyl' ? M.circlePoints(g.cx, g.cy, g.R, 64)
            : g.shape === 'hex' ? M.hexPoints(g.cx, g.cy, g.S)
            : g.shape === 'prism' ? g.points : null;
          if(per) polygonPath(ctx, per.map(p => T(p.x, p.y)));
          else any = false;
        }
        if(any){
          ctx.save();
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = hov ? '#fde68a' : `rgba(${fill},.95)`;
          ctx.lineWidth = hov ? 2.6 : 2;
          ctx.stroke();
          ctx.restore();
        }
        haloText(ctx, String(i + 1), tl.x + 8, tl.y + 14, ccol, BOLD);
      } else if(op.type === 'slot'){
        const R = M.toolFor(op, state.tools).d / 2;
        const c1 = T(g.x0, op.y - R), c2 = T(g.x1, op.y - R), c3 = T(g.x1, op.y + R), c4 = T(g.x0, op.y + R);
        ctx.save();
        if(stockTopPath(ctx, (x, y) => T(x, y), g, 0)) ctx.clip();
        polygonPath(ctx, [c1, c2, c3, c4]);
        ctx.fillStyle = hov ? 'rgba(253,230,138,.2)' : 'rgba(12,44,84,.80)';
        ctx.fill();
        ctx.restore();
        const a = T(g.x0, op.y), b = T(g.x1, op.y);
        ctx.save();
        ctx.strokeStyle = ccol;
        ctx.lineWidth = hov ? 2.2 : 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y);
        ctx.moveTo(c4.x, c4.y); ctx.lineTo(c3.x, c3.y);
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = `rgba(${fill},.9)`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const lab = T((g.x0 + g.x1) / 2, op.y);
        haloText(ctx, String(i + 1), lab.x, lab.y - Math.max(6, R * scale + 4), ccol, BOLD, 'center');
      } else if(op.type === 'chamfer_outer'){
        const per = g.shape === 'cyl' ? M.circlePoints(g.cx, g.cy, g.R, 64)
          : g.shape === 'hex' ? M.hexPoints(g.cx, g.cy, g.S)
          : g.shape === 'prism' ? g.points
          : g.shape === 'box' ? stockPerimeter(g) : null;
        if(per){
          polygonPath(ctx, per.map(p => T(p.x, p.y)));
          ctx.save();
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = ccol;
          ctx.lineWidth = hov ? 2.6 : 2;
          ctx.stroke();
          ctx.restore();
        }
        const c = T(g.cx, g.y0);
        haloText(ctx, String(i + 1), c.x, c.y + 15, ccol, BOLD, 'center');
      } else if(op.type === 'step'){
        const p = T(op.x, op.y);
        const rp = Math.max(4, op.stepD / 2 * scale);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rp, 0, Math.PI * 2);
        ctx.fillStyle = hov ? 'rgba(253,230,138,.2)' : 'rgba(12,44,84,.80)';
        ctx.fill();
        ctx.strokeStyle = ccol;
        ctx.lineWidth = hov ? 2.4 : 1.7;
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = ccol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(3, op.pilotD / 2 * scale), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        const ty = rp >= 9 ? p.y + 3.5 : p.y - rp - 4;
        haloText(ctx, String(i + 1), p.x, ty, ccol, BOLD, 'center');
      } else if(op.type === 'edge_finish'){
        if(window.ZagFaceDraw) window.ZagFaceDraw.drawEdgeOpTop(ctx, T, state, g, op, i, ccol, hov);
      } else {
        const d = op.type === 'chamfer_hole' ? op.edgeD : op.d;
        const p = T(op.x, op.y);
        const rp = Math.max(3, d / 2 * scale);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rp, 0, Math.PI * 2);
        ctx.fillStyle = hov ? 'rgba(253,230,138,.22)' : (op.through ? 'rgba(0,0,0,0)' : 'rgba(12,44,84,.80)');
        ctx.fill();
        ctx.strokeStyle = ccol;
        ctx.lineWidth = hov ? 2.4 : 1.7;
        ctx.stroke();
        if(isThread && rp > 3.5){
          ctx.save();
          ctx.setLineDash([3.5, 2.5]);
          ctx.strokeStyle = hov ? '#fde68a' : `rgba(${fill},.75)`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rp * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        const ty = rp >= 9 ? p.y + 3.5 : p.y - rp - 4;
        haloText(ctx, String(i + 1), p.x, ty, ccol, BOLD, 'center');
      }
    });

    if(!fixtureOff()) window.ZagFixtureDraw.drawTopClamps(ctx, Traw, state, g, fd);

    /* траектории CAM */
    if(cam && cam.segments){
      drawCamPaths(ctx, p => T(p.x, p.y), cam, 0.3);
      (cam.points || []).forEach(p => {
        const c = T(p.x, p.y);
        const rr = Math.max(4, (p.r || 4) * scale);
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(34,211,238,.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
    }

    if(window.ZagSketchDraw) window.ZagSketchDraw.drawTop(ctx, T, state);
    if(window.ZagFaceDraw) window.ZagFaceDraw.drawSelectionTop(ctx, T, state, g);
    /* оси: направления и начало привязаны к G53/столу, а не к повороту заготовки */
    const O = Traw(0, 0);
    const alen = 42;
    const axp = Traw(1, 0), ayp = Traw(0, 1);
    const axl = Math.hypot(axp.x - O.x, axp.y - O.y) || 1, ayl = Math.hypot(ayp.x - O.x, ayp.y - O.y) || 1;
    const axx = (axp.x - O.x) / axl, axy = (axp.y - O.y) / axl;
    const ayx = (ayp.x - O.x) / ayl, ayy = (ayp.y - O.y) / ayl;
    const dtAxis = k => !window.ZagDatumDraw || window.ZagDatumDraw.showAxis(k);
    const dtPoint = () => !window.ZagDatumDraw || window.ZagDatumDraw.showPoint();
    if(dtAxis('x')){
      arrowScreen(ctx, O.x, O.y, O.x + axx * alen, O.y + axy * alen, COL.axisX, 8);
      haloText(ctx, 'X', O.x + axx * (alen + 12), O.y + axy * (alen + 12) + 4, COL.axisX, 'bold 12px ' + UI_FONT, 'center');
    }
    if(dtAxis('y')){
      arrowScreen(ctx, O.x, O.y, O.x + ayx * alen, O.y + ayy * alen, COL.axisY, 8);
      haloText(ctx, 'Y', O.x + ayx * (alen + 14), O.y + ayy * (alen + 14) + 4, COL.axisY, 'bold 12px ' + UI_FONT, 'center');
    }
    if(dtPoint()){
      ctx.beginPath();
      ctx.arc(O.x, O.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = COL.white;
      ctx.fill();
      ctx.strokeStyle = '#050814';
      ctx.lineWidth = 2;
      ctx.stroke();
      haloText(ctx, state.wcs, O.x + 8, O.y + 16, COL.white, 'bold 11px ' + UI_FONT, 'left');
    }

    /* размеры / подпись */
    const br = T(g.x1, g.y0);
    const tl = T(g.x0, g.y1);
    const midX = T((g.x0 + g.x1) / 2, g.y0);
    if(g.shape === 'box'){
      haloText(ctx, `X = ${M.fmt(stock.x)} мм`, midX.x, br.y + 26, COL.muted, '12px ' + UI_FONT, 'center');
      ctx.save();
      ctx.translate(tl.x - 24, (tl.y + br.y) / 2);
      ctx.rotate(-Math.PI / 2);
      haloText(ctx, `Y = ${M.fmt(stock.y)} мм`, 0, 4, COL.muted, '12px ' + UI_FONT, 'center');
      ctx.restore();
    } else if(g.shape === 'hex'){
      haloText(ctx, `S = ${M.fmt(stock.s)} мм (под ключ)`, midX.x, br.y + 26, COL.muted, '12px ' + UI_FONT, 'center');
    } else if(g.shape === 'prism'){
      haloText(ctx, `Эскиз: ${stock.points.length} точек`, midX.x, br.y + 26, COL.muted, '12px ' + UI_FONT, 'center');
    } else if(g.shape === 'revolve'){
      haloText(ctx, `R = ${M.fmt(g.Rmax)} мм · ось ${g.axis.toUpperCase()}`, midX.x, br.y + 26, COL.muted, '12px ' + UI_FONT, 'center');
    } else {
      haloText(ctx, `Ø = ${M.fmt(stock.dia)} мм`, midX.x, br.y + 26, COL.muted, '12px ' + UI_FONT, 'center');
    }

    if(ri) resultBadge(ctx, ri, W);
    /* инструмент в точке прогона — поверх всего */
    drawToolTop(ctx, T, cam && cam.anim, scale);

    return { scale, ox, oy, W, H, inv: rot ? ((x, y) => SV.invRot2(g, rot, x, y)) : null };
  }

  /* ---------- проекционные виды: спереди / слева ---------- */

  function sideBounds(g, front){
    if(g.shape === 'revolve'){
      const R = g.Rmax;
      return front
        ? { uMin: g.x0, uMax: g.x1, zMin: -R, zMax: R }
        : { uMin: -R, uMax: R, zMin: -R, zMax: R };
    }
    return {
      uMin: front ? g.x0 : -g.y1,
      uMax: front ? g.x1 : -g.y0,
      zMin: g.z0,
      zMax: g.z1
    };
  }

  function drawRevolveSilhouette(ctx, g, front, U, V){
    const R = g.Rmax;
    ctx.fillStyle = 'rgba(125,211,252,.41)';
    ctx.strokeStyle = COL.stock;
    ctx.lineWidth = 2;

    if(g.axis === 'x'){
      if(front){
        /* профиль радиуса вокруг оси X: (x, ±r) */
        const s = g.samples;
        if(!s.length) return;
        ctx.beginPath();
        s.forEach((p, i) => {
          const x = U(p.a), y = V(-p.r);
          if(i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        });
        for(let i = s.length - 1; i >= 0; i--){
          ctx.lineTo(U(s[i].a), V(s[i].r));
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([9, 4, 2, 4]);
        ctx.strokeStyle = 'rgba(192,132,252,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(U(g.aMin), V(0));
        ctx.lineTo(U(g.aMax), V(0));
        ctx.stroke();
        ctx.restore();
      } else {
        /* вид вдоль X — круг радиуса R */
        const cx = U(0), cy = V(0), r = R * (U(1) - U(0));
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([9, 4, 2, 4]);
        ctx.strokeStyle = 'rgba(192,132,252,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - r - 12, cy); ctx.lineTo(cx + r + 12, cy);
        ctx.moveTo(cx, cy - r - 12); ctx.lineTo(cx, cy + r + 12);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      if(front){
        /* ось Y: вид спереди — круг радиуса R */
        const cx = U(0), cy = V(0), r = R * (U(1) - U(0));
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([9, 4, 2, 4]);
        ctx.strokeStyle = 'rgba(192,132,252,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - r - 12, cy); ctx.lineTo(cx + r + 12, cy);
        ctx.moveTo(cx, cy - r - 12); ctx.lineTo(cx, cy + r + 12);
        ctx.stroke();
        ctx.restore();
      } else {
        /* ось Y: вид слева — u = -y, профиль (y, ±r) */
        const s = g.samples;
        if(!s.length) return;
        ctx.beginPath();
        s.forEach((p, i) => {
          const x = U(-p.a), y = V(-p.r);
          if(i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        });
        for(let i = s.length - 1; i >= 0; i--){
          ctx.lineTo(U(-s[i].a), V(s[i].r));
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([9, 4, 2, 4]);
        ctx.strokeStyle = 'rgba(192,132,252,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(U(-g.aMax), V(0));
        ctx.lineTo(U(-g.aMin), V(0));
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawSide(canvas, state, validation, side, resultMode){
    const { ctx, W, H } = fitCanvas(canvas);
    ctx.clearRect(0, 0, W, H);
    if(!state.stock) return;

    const g = M.geom(state);
    const rot = SV ? SV.activeRot(state) : null;
    if(rot) return SV.drawSideProjected(ctx, { W, H, state, g, rot, side, validation, resultMode });
    const ri = resultMode ? resultInfo(state, g) : null;
    const gD = ri ? Object.assign({}, g, { z1: ri.topZ }) : g;
    const stock = state.stock;
    const issues = (validation && validation.opIssues) || [];
    const holeIssues = (validation && validation.holeIssues) || [];
    const stockHoles = Array.isArray(stock.holes) ? stock.holes : [];
    const elements = Array.isArray(stock.elements) ? stock.elements : [];
    const elementIssues = (validation && validation.elementIssues) || [];
    const front = side !== 'left';

    const b = sideBounds(gD, front);
    let zFitMax = b.zMax;
    elements.forEach(el => { if(el.kind === 'boss') zFitMax = Math.max(zFitMax, gD.z1 + el.depth); });
    const spanU = Math.max(1e-6, b.uMax - b.uMin);
    const spanV = Math.max(1e-6, zFitMax - b.zMin);

    const padL = 64, padR = 70, padT = 64, padB = 50;
    const availW = Math.max(40, W - padL - padR);
    const availH = Math.max(40, H - padT - padB);
    const scale = Math.min(availW / spanU, availH / spanV);
    const uLeft = padL + (availW - spanU * scale) / 2;
    const vTop = padT + (availH - spanV * scale) / 2;
    const ox = uLeft - b.uMin * scale;
    const oy = vTop + zFitMax * scale;
    const U = u => ox + u * scale;
    const V = z => oy - z * scale;
    const P2 = (u, z) => ({ x: U(u), y: V(z) });

    /* сетка */
    const wuMin = (0 - ox) / scale, wuMax = (W - ox) / scale;
    const wvMin = (oy - H) / scale, wvMax = oy / scale;
    const step = gridStep(scale);
    ctx.strokeStyle = 'rgba(148,163,184,.075)';
    ctx.lineWidth = 1;
    if(isFinite(step) && step > 0){
      ctx.beginPath();
      for(let u = Math.ceil(wuMin / step) * step; u <= wuMax; u += step){
        const x = U(u);
        ctx.moveTo(x, 0); ctx.lineTo(x, H);
      }
      for(let z = Math.ceil(wvMin / step) * step; z <= wvMax; z += step){
        const y = V(z);
        ctx.moveTo(0, y); ctx.lineTo(W, y);
      }
      ctx.stroke();
    }

    /* силуэт заготовки */
    if(g.shape === 'revolve'){
      drawRevolveSilhouette(ctx, g, front, U, V);
    } else {
      const xL = U(b.uMin), xR = U(b.uMax);
      const yT = V(b.zMax), yB = V(b.zMin);
      ctx.fillStyle = 'rgba(125,211,252,.41)';
      ctx.fillRect(xL, yT, xR - xL, yB - yT);
      ctx.strokeStyle = COL.stock;
      ctx.lineWidth = 2;
      ctx.strokeRect(xL, yT, xR - xL, yB - yT);

      if(g.shape === 'cyl'){
        const uC = front ? g.cx : -g.cy;
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(147,197,253,.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(U(uC), yT); ctx.lineTo(U(uC), yB);
        ctx.stroke();
        ctx.restore();
      } else if(g.shape === 'hex'){
        ctx.strokeStyle = 'rgba(147,197,253,.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if(front){
          const u1 = g.cx - g.R / 2, u2 = g.cx + g.R / 2;
          ctx.moveTo(U(u1), yT); ctx.lineTo(U(u1), yB);
          ctx.moveTo(U(u2), yT); ctx.lineTo(U(u2), yB);
        } else {
          const uRidge = -g.cy;
          ctx.moveTo(U(uRidge), yT); ctx.lineTo(U(uRidge), yB);
        }
        ctx.stroke();
      } else if(g.shape === 'prism'){
        /* вертикальные рёбра в координатах вершин эскиза */
        ctx.strokeStyle = 'rgba(147,197,253,.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const seen = new Set();
        g.points.forEach(p => {
          const u = front ? p.x : -p.y;
          const key = u.toFixed(4);
          if(seen.has(key)) return;
          seen.add(key);
          ctx.moveTo(U(u), yT);
          ctx.lineTo(U(u), yB);
        });
        ctx.stroke();
      }
    }

    /* элементы заготовки: выступы над верхом, вырезы — скрытыми линиями */
    elements.forEach((el, ei) => {
      const bad = !!(elementIssues[ei] && elementIssues[ei].length);
      const isBoss = el.kind === 'boss';
      const col = bad ? COL.bad : (isBoss ? COL.boss : COL.cut);
      const fill = bad ? COL.badFill : (isBoss ? COL.bossFill : COL.cutFill);
      const uC = front ? el.x : -el.y;
      const halfW = el.shape === 'cyl' ? el.d / 2 : (front ? el.w : el.h) / 2;
      const zTop = gD.z1;
      const zBot = isBoss ? zTop + el.depth : (el.through ? g.z0 : Math.max(g.z0, g.z1 - el.depth));
      const xa = U(uC - halfW), xb = U(uC + halfW);
      const yA = V(Math.max(zTop, zBot)), yB = V(Math.min(zTop, zBot));
      ctx.fillStyle = `rgba(${fill},${isBoss ? '.20' : '.08'})`;
      ctx.fillRect(xa, yA, xb - xa, yB - yA);
      ctx.save();
      if(!isBoss) ctx.setLineDash([5, 4]);
      ctx.strokeStyle = col;
      ctx.lineWidth = isBoss ? 1.5 : 1.35;
      ctx.strokeRect(xa, yA, xb - xa, yB - yA);
      ctx.restore();
    });

    /* скрытые контуры полостей */
    const drawHidden = (uC, halfW, zBot, color, fill) => {
      const xa = U(uC - halfW), xb = U(uC + halfW);
      const yt = V(b.zMax), yb = V(zBot);
      ctx.fillStyle = `rgba(${fill},.09)`;
      ctx.fillRect(xa, yt, xb - xa, yb - yt);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xa, yt);
      ctx.lineTo(xa, yb);
      ctx.lineTo(xb, yb);
      ctx.lineTo(xb, yt);
      ctx.stroke();
      ctx.restore();
    };

    /* ступенчатое отверстие в проекции: стенки и полки каждой цилиндрической секции */
    const drawHiddenHole = (uC, hole, color, fill, topZ) => {
      holeSections(hole, g, topZ).forEach(sec => {
        const xa = U(uC - sec.d / 2), xb = U(uC + sec.d / 2);
        const yt = V(sec.zTop), yb = V(sec.zBot);
        ctx.fillStyle = `rgba(${fill},.08)`;
        ctx.fillRect(xa, yt, xb - xa, yb - yt);
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(xa, yt); ctx.lineTo(xa, yb);
        ctx.moveTo(xb, yt); ctx.lineTo(xb, yb);
        ctx.moveTo(xa, yb); ctx.lineTo(xb, yb);
        ctx.stroke();
        ctx.restore();
      });
    };

    stockHoles.forEach((h, j) => {
      const bad = !!(holeIssues[j] && holeIssues[j].length);
      const uC = front ? h.x : -h.y;
      drawHiddenHole(uC, h, bad ? COL.bad : COL.stockHole, bad ? COL.badFill : COL.stockHoleFill, ri ? ri.topZ : undefined);
    });

    state.ops.forEach((op, i) => {
      if(ri && op.type === 'face') return; /* торцевание уже отражено в силуэте */
      const rg = opGeomAt(op, i, g, ri);
      if(ri && !rg.exists) return;
      const bad = !!(issues[i] && issues[i].length);
      const isThread = op.type === 'thread';
      const color = bad ? COL.bad : (isThread ? COL.thread : COL.op);
      const fill = bad ? COL.badFill : (isThread ? COL.threadFill : COL.opFill);
      const zBot = rg.bot;
      if(op.type === 'pocket'){
        const uC = front ? op.x : -op.y;
        const halfW = (front ? op.w : op.h) / 2;
        drawHidden(uC, halfW, zBot, color, fill);
      } else if(op.type === 'slot'){
        if(front){
          drawHidden((g.x0 + g.x1) / 2, (g.x1 - g.x0) / 2, zBot, color, fill);
        } else {
          drawHidden(-op.y, M.toolFor(op, state.tools).d / 2, zBot, color, fill);
        }
      } else if(op.type === 'chamfer_hole'){
        const uC = front ? op.x : -op.y;
        drawHidden(uC, op.edgeD / 2, zBot, color, fill);
      } else if(op.type === 'step'){
        const uC = front ? op.x : -op.y;
        drawHidden(uC, op.stepD / 2, zBot, color, fill);
        drawHidden(uC, op.pilotD / 2, g.z0, color, fill);
      } else if(op.type === 'chamfer_outer'){
        /* наружная фаска в проекции почти не видна — показываем только в 3D и сверху */
      } else {
        const uC = front ? op.x : -op.y;
        drawHidden(uC, op.d / 2, zBot, color, fill);
      }
    });

    /* оси активной WCS */
    const O = P2(0, 0);
    const alen = 42;
    if(front){
      arrowScreen(ctx, O.x, O.y, O.x + alen, O.y, COL.axisX, 8);
      haloText(ctx, 'X', O.x + alen + 9, O.y + 4, COL.axisX, 'bold 12px ' + UI_FONT, 'left');
    } else {
      arrowScreen(ctx, O.x, O.y, O.x - alen, O.y, COL.axisY, 8);
      haloText(ctx, 'Y', O.x - alen - 9, O.y + 4, COL.axisY, 'bold 12px ' + UI_FONT, 'right');
    }
    arrowScreen(ctx, O.x, O.y, O.x, O.y - alen, COL.axisZ, 8);
    haloText(ctx, 'Z', O.x, O.y - alen - 8, COL.axisZ, 'bold 12px ' + UI_FONT, 'center');
    ctx.beginPath();
    ctx.arc(O.x, O.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = COL.white;
    ctx.fill();
    ctx.strokeStyle = '#050814';
    ctx.lineWidth = 2;
    ctx.stroke();
    haloText(ctx, state.wcs, O.x + 8, O.y + 16, COL.white, 'bold 11px ' + UI_FONT, 'left');

    /* размеры */
    const midX = U((b.uMin + b.uMax) / 2);
    const bottomY = V(b.zMin);
    const leftX = U(b.uMin);
    let label;
    if(g.shape === 'revolve') label = `R = ${M.fmt(g.Rmax)} мм`;
    else if(g.shape === 'cyl') label = `Ø = ${M.fmt(stock.dia)} мм`;
    else if(g.shape === 'hex') label = `S = ${M.fmt(stock.s)} мм (под ключ)`;
    else if(g.shape === 'prism') label = `${front ? 'X' : 'Y'} = ${M.fmt(front ? (g.x1 - g.x0) : (g.y1 - g.y0))} мм`;
    else label = `${front ? 'X' : 'Y'} = ${M.fmt(front ? stock.x : stock.y)} мм`;
    haloText(ctx, label, midX, bottomY + 26, COL.muted, '12px ' + UI_FONT, 'center');

    ctx.save();
    ctx.translate(leftX - 24, (V(b.zMax) + V(b.zMin)) / 2);
    ctx.rotate(-Math.PI / 2);
    const zLabel = g.shape === 'revolve'
      ? `Z = ±${M.fmt(g.Rmax)} мм`
      : `Z = ${M.fmt(gD.z1 - gD.z0)} мм`;
    haloText(ctx, zLabel, 0, 4, COL.muted, '12px ' + UI_FONT, 'center');
    ctx.restore();
    if(ri) resultBadge(ctx, ri, W);
  }

  /* ---------- режим рисования эскиза ---------- */

  function numClamp(v, a, b, d){
    const n = Number(v);
    return isFinite(n) ? Math.max(a, Math.min(b, n)) : d;
  }

  function niceStep(raw){
    const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
    for(const m of [1, 2, 5, 10]) if(m * p >= raw) return m * p;
    return 10 * p;
  }

  function drawSketch(canvas, sketch){
    const { ctx, W, H } = fitCanvas(canvas);
    ctx.clearRect(0, 0, W, H);

    const baseScale = Math.max(0.8, Math.min(W, H) / 220);
    const vw = sketch.view || { zoom: 1, panX: 0, panY: 0 };
    const zoom = numClamp(vw.zoom, 0.25, 12, 1);
    const scale = baseScale * zoom;
    const panX = isFinite(vw.panX) ? Number(vw.panX) : 0;
    const panY = isFinite(vw.panY) ? Number(vw.panY) : 0;
    const T = (x, y) => ({ x: W / 2 + (x - panX) * scale, y: H / 2 - (y - panY) * scale });
    const inv = (sx, sy) => ({ x: panX + (sx - W / 2) / scale, y: panY + (H / 2 - sy) / scale });
    const tr = { scale, baseScale, panX, panY, W, H, T, inv };
    const plane = sketch.plane || null;
    const side = sketch.side || null;
    const uLbl = plane === 'yz' || side === 'left' || side === 'right' ? 'Y' : 'X';
    const vLbl = plane === 'xz' || plane === 'yz' || side ? 'Z' : 'Y';
    const uCol = uLbl === 'X' ? COL.axisX : uLbl === 'Y' ? COL.axisY : COL.axisZ;
    const vCol = vLbl === 'X' ? COL.axisX : vLbl === 'Y' ? COL.axisY : COL.axisZ;
    const planeTxt = plane
      ? 'плоскость ' + plane.toUpperCase() + ' · ' + ({ xy: 'Z = 0', xz: 'Y = 0', yz: 'X = 0' }[plane] || '')
      : (side ? 'грань ' + ({ front: 'спереди', back: 'сзади', left: 'слева', right: 'справа' }[side] || side) : '');

    /* видимая область мира и адаптивная сетка */
    const xMin = panX - (W / 2) / scale, xMax = panX + (W / 2) / scale;
    const yMin = panY - (H / 2) / scale, yMax = panY + (H / 2) / scale;
    const step = niceStep(44 / scale);

    ctx.strokeStyle = 'rgba(148,163,184,.085)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for(let x = Math.ceil(xMin / step) * step; x <= xMax; x += step){
      const p = T(x, 0);
      ctx.moveTo(p.x, 0); ctx.lineTo(p.x, H);
    }
    for(let y = Math.ceil(yMin / step) * step; y <= yMax; y += step){
      const p = T(0, y);
      ctx.moveTo(0, p.y); ctx.lineTo(W, p.y);
    }
    ctx.stroke();

    if(sketch.bg){
      const per = sketch.bg2d || stockPerimeter(sketch.bg);
      if(per){
        ctx.save();
        polygonPath(ctx, per.map(p => T(p.x, p.y)));
        ctx.fillStyle = 'rgba(125,211,252,.16)'; ctx.fill();
        ctx.strokeStyle = 'rgba(125,211,252,.85)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
      }
    }

    /* подписи сетки */
    const labFont = '10px ' + UI_FONT;
    for(let x = Math.ceil(xMin / step) * step; x <= xMax; x += step){
      if(Math.abs(x) < 1e-9) continue;
      const p = T(x, 0);
      if(p.x > 30 && p.x < W - 30){
        haloText(ctx, M.fmt(Math.round(x * 100) / 100), p.x, H - 8, 'rgba(140,156,196,.85)', labFont, 'center');
      }
    }
    for(let y = Math.ceil(yMin / step) * step; y <= yMax; y += step){
      if(Math.abs(y) < 1e-9) continue;
      const p = T(0, y);
      if(p.y > 30 && p.y < H - 24){
        haloText(ctx, M.fmt(Math.round(y * 100) / 100), 6, p.y + 3.5, 'rgba(140,156,196,.85)', labFont, 'left');
      }
    }

    if(planeTxt) haloText(ctx, planeTxt, W / 2, 24, '#fde68a', 'bold 11px ' + UI_FONT, 'center');
    /* оси координат */
    const O = T(0, 0);
    if(O.y >= 0 && O.y <= H){
      ctx.strokeStyle = 'rgba(251,113,133,.28)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, O.y); ctx.lineTo(W, O.y); ctx.stroke();
    }
    if(O.x >= 0 && O.x <= W){
      ctx.strokeStyle = 'rgba(74,222,128,.24)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(O.x, 0); ctx.lineTo(O.x, H); ctx.stroke();
    }
    if(O.x > -80 && O.x < W + 80 && O.y > -80 && O.y < H + 80){
      arrowScreen(ctx, O.x, O.y, O.x + 46, O.y, uCol, 8);
      haloText(ctx, uLbl, O.x + 54, O.y + 4, uCol, 'bold 12px ' + UI_FONT, 'left');
      arrowScreen(ctx, O.x, O.y, O.x, O.y - 46, vCol, 8);
      haloText(ctx, vLbl, O.x, O.y - 54, vCol, 'bold 12px ' + UI_FONT, 'center');
      ctx.beginPath();
      ctx.arc(O.x, O.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = COL.white;
      ctx.fill();
      ctx.strokeStyle = '#050814';
      ctx.lineWidth = 2;
      ctx.stroke();
      haloText(ctx, '0', O.x + 8, O.y + 15, COL.white, 'bold 11px ' + UI_FONT, 'left');
    }

    /* ось вращения */
    if(sketch.mode === 'revolve'){
      ctx.save();
      ctx.setLineDash([9, 5]);
      ctx.strokeStyle = 'rgba(192,132,252,.9)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      if(sketch.axis === 'y'){ ctx.moveTo(O.x, 0); ctx.lineTo(O.x, H); }
      else { ctx.moveTo(0, O.y); ctx.lineTo(W, O.y); }
      ctx.stroke();
      ctx.restore();
      const ax = sketch.axis === 'y' ? 'Y' : 'X';
      haloText(ctx, `ось вращения ${ax}`, W - 14, 44, COL.mutable, 'bold 11px ' + UI_FONT, 'right');
    }

    const pts = sketch.points || [];
    const tool = sketch.tool || 'poly';
    const cursor = sketch.cursor;
    const selected = typeof sketch.selected === 'number' ? sketch.selected : -1;
    const badPoint = p => sketch.mode === 'revolve' && (
      sketch.axis === 'y' ? p.x < -1e-9 : p.y < -1e-9
    );
    const dimExisting = tool !== 'poly' && !!sketch.draft;

    /* существующий контур */
    if(pts.length){
      if(pts.length >= 3){
        ctx.save();
        ctx.globalAlpha = dimExisting ? 0.4 : 1;
        ctx.beginPath();
        pts.forEach((p, i) => {
          const s = T(p.x, p.y);
          if(i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
        });
        ctx.closePath();
        ctx.fillStyle = 'rgba(251,191,36,.09)';
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = dimExisting ? 0.45 : 1;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => {
        const s = T(p.x, p.y);
        if(i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
      });
      ctx.stroke();
      if(pts.length >= 3){
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(251,191,36,.65)';
        ctx.lineWidth = 1.4;
        const a = T(pts[pts.length - 1].x, pts[pts.length - 1].y);
        const b = T(pts[0].x, pts[0].y);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.restore();
    }
    /* превью прямоугольника / круга / сегмента контура */
    if(tool === 'rect' && sketch.draft){
      const a = sketch.draft;
      const b = cursor || a;
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
      const y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
      const p1 = T(x1, y2), p2 = T(x2, y1);
      const w = Math.max(0, x2 - x1), h = Math.max(0, y2 - y1);
      if(w > 0 && h > 0){
        ctx.fillStyle = 'rgba(251,191,36,.12)';
        ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.7;
        ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
        ctx.restore();
        haloText(ctx, `${M.fmt(w)} × ${M.fmt(h)} мм`, (p1.x + p2.x) / 2, p1.y - 10, '#fde68a', 'bold 11px ' + UI_FONT, 'center');
      }
      const sp = T(a.x, a.y);
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#050814';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if(tool === 'circle' && sketch.draft){
      const a = sketch.draft;
      const c = T(a.x, a.y);
      if(cursor){
        const rWorld = Math.hypot(cursor.x - a.x, cursor.y - a.y);
        const r = rWorld * scale;
        ctx.fillStyle = 'rgba(251,191,36,.11)';
        ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
        const e = T(cursor.x, cursor.y);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke();
        ctx.restore();
        haloText(ctx, `R = ${M.fmt(rWorld)} мм`, c.x, c.y - r - 10, '#fde68a', 'bold 11px ' + UI_FONT, 'center');
        ctx.beginPath(); ctx.arc(e.x, e.y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
      }
      ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#050814';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if(tool === 'poly' && cursor && pts.length){
      const last = T(pts[pts.length - 1].x, pts[pts.length - 1].y);
      const cur = T(cursor.x, cursor.y);
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(251,191,36,.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(cur.x, cur.y); ctx.stroke();
      if(pts.length >= 2){
        const first = T(pts[0].x, pts[0].y);
        ctx.strokeStyle = 'rgba(251,191,36,.3)';
        ctx.beginPath(); ctx.moveTo(cur.x, cur.y); ctx.lineTo(first.x, first.y); ctx.stroke();
      }
      ctx.restore();
    }
    /* вершины */
    pts.forEach((p, i) => {
      const s = T(p.x, p.y);
      const bad = badPoint(p);
      const isSel = i === selected;
      if(isSel){
        ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253,230,138,.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(s.x, s.y, isSel ? 5 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = bad ? 'rgba(251,113,133,.95)' : (isSel ? '#fef08a' : '#fbbf24');
      ctx.fill();
      ctx.strokeStyle = '#050814';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      haloText(ctx, String(i + 1), s.x + 7, s.y - 7, bad ? COL.bad : '#fde68a', 'bold 10px ' + UI_FONT, 'left');
    });
    /* призрак курсора в режиме контура */
    if(tool === 'poly' && cursor){
      const c = T(cursor.x, cursor.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(253,230,138,.55)';
      ctx.fill();
    }
    /* координаты курсора */
    if(cursor){
      haloText(ctx, `X ${M.fmt(cursor.x)} · Y ${M.fmt(cursor.y)} · точек: ${pts.length}`, W - 14, 24,
        COL.muted, '11.5px ' + UI_FONT, 'right');
    } else {
      haloText(ctx, `точек: ${pts.length}`, W - 14, 24, COL.muted, '11.5px ' + UI_FONT, 'right');
    }
    if(window.ZagSketchDims) window.ZagSketchDims.draw(ctx, T, sketch);
    return tr;
  }
  window.ZagViews = { draw3D, drawTop, drawSide, drawSketch, fitCanvas, classifyPoint, holeSections };
})();
