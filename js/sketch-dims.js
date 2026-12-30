/* Размеры и связи эскиза в духе КОМПАС: длина/горизонтальный/вертикальный/угол, горизонталь/вертикаль/оси/фиксация. */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const round2 = v => Math.round(v * 100) / 100;
  const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };
  const fmtVal = v => String(Math.round(v * 100) / 100);

  function create(hooks){
    const els = {
      btnDim: $('skDimTool'), btnH: $('skConsH'), btnV: $('skConsV'),
      btnX: $('skConsX'), btnY: $('skConsY'), btnFix: $('skConsFix'), btnClear: $('skClearCons'),
      defined: $('skDefined'), list: $('skDimList'), ctop: $('ctop'), toolSel: $('sketchTool'),
      pointsBox: $('sketchPoints')
    };
    let drag = null;
    let angleFirst = null;

    const sk = () => hooks.getSketch();
    function ensure(s){
      if(!Array.isArray(s.dims)) s.dims = [];
      if(!Array.isArray(s.cons)) s.cons = [];
      if(typeof s.selLine !== 'number') s.selLine = -1;
      if(typeof s.selPoint !== 'number') s.selPoint = -1;
    }
    function sanitize(s){
      ensure(s);
      const n = s.points.length;
      s.dims = s.dims.filter(d => d && (
        (d.kind === 'angle' && d.a < n && d.b < n) ||
        (d.kind !== 'angle' && d.i < n)
      ));
      s.cons = s.cons.filter(c => c && c.i < n && (c.kind === 'h' || c.kind === 'v' ? (c.i + 1) % n < n : true));
      if(s.selLine >= n) s.selLine = -1;
      if(s.selPoint >= n) s.selPoint = -1;
    }

    function applyDim(s, d){
      const n = s.points.length;
      if(n < 2) return;
      const P = i => s.points[((i % n) + n) % n];
      if(d.kind === 'len' || d.kind === 'h' || d.kind === 'v'){
        const a = P(d.i), b = P(d.i + 1);
        const dx = b.x - a.x, dy = b.y - a.y;
        if(d.kind === 'len'){
          const l = Math.hypot(dx, dy);
          const u = l > 1e-9 ? { x: dx / l, y: dy / l } : { x: 1, y: 0 };
          b.x = a.x + u.x * d.value;
          b.y = a.y + u.y * d.value;
        } else if(d.kind === 'h'){
          const sg = dx < -1e-9 ? -1 : 1;
          b.x = a.x + sg * d.value;
        } else {
          const sg = dy < -1e-9 ? -1 : 1;
          b.y = a.y + sg * d.value;
        }
      } else if(d.kind === 'angle'){
        const a0 = P(d.a), a1 = P(d.a + 1), b0 = P(d.b), b1 = P(d.b + 1);
        const base = Math.atan2(a1.y - a0.y, a1.x - a0.x);
        const len = Math.max(0.1, Math.hypot(b1.x - b0.x, b1.y - b0.y));
        const ang = base + (d.sign || 1) * (d.value * Math.PI / 180);
        b1.x = b0.x + Math.cos(ang) * len;
        b1.y = b0.y + Math.sin(ang) * len;
      }
    }
    function solve(s){
      if(!s || !Array.isArray(s.points) || s.points.length < 2) return;
      sanitize(s);
      const applyCons = () => {
        for(const c of s.cons){
          const n = s.points.length;
          if(c.kind === 'h' || c.kind === 'v'){
            const a = s.points[c.i], b = s.points[(c.i + 1) % n];
            if(c.kind === 'h') b.y = a.y; else b.x = a.x;
          } else if(c.kind === 'axisX'){ s.points[c.i].y = 0; }
          else if(c.kind === 'axisY'){ s.points[c.i].x = 0; }
          else if(c.kind === 'fix'){ s.points[c.i].x = c.x; s.points[c.i].y = c.y; }
        }
      };
      for(let pass = 0; pass < 4; pass++){
        applyCons();
        s.dims.forEach(d => applyDim(s, d));
      }
      applyCons();
    }

    function stats(s){
      ensure(s);
      const n = s.points.length;
      let got = 0;
      s.cons.forEach(c => { got += c.kind === 'fix' ? 2 : 1; });
      got += s.dims.length;
      const need = 2 * n;
      return { got, need, full: n > 0 && got >= need };
    }
    function updateDefined(){
      const s = sk();
      if(!els.defined || !s) return;
      ensure(s);
      const st = stats(s);
      els.defined.textContent = st.full
        ? `Полностью определён · связей ${st.got}/${st.need}`
        : `Недостаточно связей: ${st.got} из ${st.need} (не хватает ${Math.max(0, st.need - st.got)})`;
      els.defined.classList.toggle('full', st.full);
    }
    function renderList(){
      const s = sk();
      if(!els.list) return;
      if(!s){ els.list.innerHTML = ''; return; }
      ensure(s);
      const parts = [];
      s.dims.forEach((d, i) => {
        const nm = d.kind === 'len' ? 'Длина' : d.kind === 'h' ? 'Гориз. размер' : d.kind === 'v' ? 'Верт. размер' : 'Угол';
        const val = d.kind === 'angle' ? d.value : d.value;
        parts.push(`<div class="sk-dim-row" data-di="${i}"><span class="sk-dim-kind">${nm}</span><input class="sk-dim-val" data-di="${i}" type="number" step="0.1" min="0.1" value="${fmtVal(val)}" aria-label="${nm} ${i + 1}"><button class="icon-btn" type="button" data-ddel="${i}" title="Удалить размер">✕</button></div>`);
      });
      s.cons.forEach((c, i) => {
        const nm = c.kind === 'h' ? 'Горизонтально' : c.kind === 'v' ? 'Вертикально' : c.kind === 'axisX' ? 'Точка на оси X' : c.kind === 'axisY' ? 'Точка на оси Y' : 'Точка зафиксирована';
        parts.push(`<div class="sk-dim-row sk-con-row"><span class="sk-dim-kind">${nm}</span><span class="sk-dim-pin">связь</span><button class="icon-btn" type="button" data-cdel="${i}" title="Удалить связь">✕</button></div>`);
      });
      els.list.innerHTML = parts.join('');
      els.list.querySelectorAll('input.sk-dim-val').forEach(inp => {
        const di = +inp.dataset.di;
        inp.addEventListener('input', () => {
          const v = parseFloat(inp.value.replace(',', '.'));
          const d = sk().dims[di];
          if(!d || !isFinite(v) || v <= 0 || v >= 100000) return;
          d.value = d.kind === 'angle' ? Math.min(179.9, v) : v;
          solve(sk());
          updateDefined();
          hooks.redraw();
        });
        inp.addEventListener('change', () => {
          renderList();
          updateDefined();
          if(sk().dims[di]) solve(sk());
          hooks.redraw();
        });
      });
      els.list.querySelectorAll('[data-ddel]').forEach(b => b.addEventListener('click', () => {
        sk().dims.splice(+b.dataset.ddel, 1);
        solve(sk()); renderList(); updateDefined(); hooks.redraw();
      }));
      els.list.querySelectorAll('[data-cdel]').forEach(b => b.addEventListener('click', () => {
        sk().cons.splice(+b.dataset.cdel, 1);
        solve(sk()); renderList(); updateDefined(); hooks.redraw();
      }));
      updateDefined();
    }

    function lineDist(tr, mx, my, i){
      const s = sk(), n = s.points.length;
      const a = tr.T(s.points[i].x, s.points[i].y);
      const b = tr.T(s.points[(i + 1) % n].x, s.points[(i + 1) % n].y);
      const ex = b.x - a.x, ey = b.y - a.y;
      const l2 = ex * ex + ey * ey;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((mx - a.x) * ex + (my - a.y) * ey) / l2)) : 0;
      const px = a.x + ex * t, py = a.y + ey * t;
      return { d: Math.hypot(mx - px, my - py), a, b };
    }
    function pickAt(e){
      const s = sk(), tr = hooks.getT();
      if(!s || !tr || !s.points.length) return null;
      const r = els.ctop.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      let point = -1, pd = 12;
      s.points.forEach((p, i) => {
        const q = tr.T(p.x, p.y);
        const d = Math.hypot(q.x - mx, q.y - my);
        if(d < pd){ pd = d; point = i; }
      });
      let line = -1, ld = 13;
      for(let i = 0; i < s.points.length; i++){
        const q = lineDist(tr, mx, my, i);
        if(q.d < ld){ ld = q.d; line = i; }
      }
      return { point, line, mx, my, scale: tr.scale };
    }

    function addLinearDim(dr, e, pick){
      const s = sk(), n = s.points.length;
      const i = dr.line;
      if(i < 0 || i >= n) return;
      const a = s.points[i], b = s.points[(i + 1) % n];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dwx = (e.clientX - dr.x0) / pick.scale;
      const dwy = -(e.clientY - dr.y0) / pick.scale;
      const sdx = e.clientX - dr.x0, sdy = e.clientY - dr.y0;
      let kind;
      const slant = Math.min(Math.abs(dx), Math.abs(dy)) > 0.35 * Math.max(Math.abs(dx), Math.abs(dy));
      if(!slant) kind = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
      else if(Math.abs(sdx) > 1.8 * Math.abs(sdy)) kind = 'h';
      else if(Math.abs(sdy) > 1.8 * Math.abs(sdx)) kind = 'v';
      else kind = 'len';
      let value, off;
      if(kind === 'h'){
        value = Math.abs(dx);
        off = dwy;
        if(Math.abs(off) < 4) off = dy >= 0 ? 8 : -8;
      } else if(kind === 'v'){
        value = Math.abs(dy);
        off = dwx;
        if(Math.abs(off) < 4) off = dx >= 0 ? 8 : -8;
      } else {
        value = Math.hypot(dx, dy);
        const u = norm(dx, dy);
        const nx = -u.y, ny = u.x;
        off = dwx * nx + dwy * ny;
        if(Math.abs(off) < 4) off = 8;
      }
      if(!(value >= 0.1)) return;
      /* не плодим одинаковый размер на ту же линию */
      s.dims = s.dims.filter(d => !(d.kind === kind && d.i === i));
      s.dims.push({ kind, i, value: round2(value), off: round2(off) });
      renderList(); updateDefined(); hooks.redraw();
    }
    function addAngleDim(l1, l2){
      const s = sk(), n = s.points.length;
      if(l1 === l2 || l1 < 0 || l2 < 0) return;
      const a0 = s.points[l1], a1 = s.points[(l1 + 1) % n];
      const b0 = s.points[l2], b1 = s.points[(l2 + 1) % n];
      const ua = norm(a1.x - a0.x, a1.y - a0.y);
      const ub = norm(b1.x - b0.x, b1.y - b0.y);
      const dot = Math.max(-1, Math.min(1, ua.x * ub.x + ua.y * ub.y));
      const ang = Math.acos(dot) * 180 / Math.PI;
      if(!(ang > 0.1)) return;
      const cross = ua.x * ub.y - ua.y * ub.x;
      s.dims = s.dims.filter(d => !(d.kind === 'angle' && d.a === l1 && d.b === l2));
      s.dims.push({ kind: 'angle', a: l1, b: l2, value: round2(ang), sign: cross >= 0 ? 1 : -1 });
      renderList(); updateDefined(); hooks.redraw();
    }

    function toggleDimTool(force){
      const s = sk();
      if(!s) return;
      const on = force != null ? force : s.tool !== 'dim';
      s.tool = on ? 'dim' : 'poly';
      if(els.toolSel) els.toolSel.value = 'poly';
      if(els.btnDim) els.btnDim.classList.toggle('active', on);
      s.draft = null;
      angleFirst = null;
      drag = null;
      hooks.redraw();
    }

    function bind(){
      if(els.btnDim) els.btnDim.addEventListener('click', () => toggleDimTool());
      if(els.toolSel) els.toolSel.addEventListener('change', () => {
        if(els.btnDim) els.btnDim.classList.remove('active');
        angleFirst = null; drag = null;
      });
      const addLineCons = kind => {
        const s = sk(); ensure(s);
        if(s.selLine < 0 || s.selLine >= s.points.length){ window.alert('Выберите линию: нажмите «Размер» и кликните по линии на виде сверху.'); return; }
        s.cons = s.cons.filter(c => !(c.kind === kind && c.i === s.selLine));
        s.cons.push({ kind, i: s.selLine });
        solve(s); renderList(); updateDefined(); hooks.redraw();
      };
      if(els.btnH) els.btnH.addEventListener('click', () => addLineCons('h'));
      if(els.btnV) els.btnV.addEventListener('click', () => addLineCons('v'));
      const addPointCons = kind => {
        const s = sk(); ensure(s);
        if(s.selPoint < 0 || s.selPoint >= s.points.length){ window.alert('Выберите точку: нажмите «Размер» и кликните по вершине контура.'); return; }
        const p = s.points[s.selPoint];
        s.cons = s.cons.filter(c => !(c.kind === kind && c.i === s.selPoint));
        if(kind === 'fix') s.cons.push({ kind, i: s.selPoint, x: p.x, y: p.y });
        else s.cons.push({ kind, i: s.selPoint });
        solve(s); renderList(); updateDefined(); hooks.redraw();
      };
      if(els.btnX) els.btnX.addEventListener('click', () => addPointCons('axisX'));
      if(els.btnY) els.btnY.addEventListener('click', () => addPointCons('axisY'));
      if(els.btnFix) els.btnFix.addEventListener('click', () => addPointCons('fix'));
      if(els.btnClear) els.btnClear.addEventListener('click', () => {
        const s = sk(); if(!s) return; ensure(s); s.dims = []; s.cons = []; renderList(); updateDefined(); hooks.redraw();
      });

      if(els.ctop){
        els.ctop.addEventListener('pointerdown', e => {
          const s = sk();
          if(!s || !s.active || s.tool !== 'dim') return;
          e.preventDefault(); e.stopImmediatePropagation();
          ensure(s);
          const pick = pickAt(e);
          if(!pick) return;
          if(pick.point >= 0 && pick.line < 0){ s.selPoint = pick.point; s.selLine = -1; drag = null; }
          else if(pick.point >= 0 && pick.line >= 0){ s.selPoint = pick.point; s.selLine = -1; drag = null; }
          else if(pick.line >= 0){ s.selLine = pick.line; s.selPoint = -1; drag = { line: pick.line, x0: e.clientX, y0: e.clientY, moved: false }; }
          else { s.selPoint = -1; s.selLine = -1; drag = null; }
          try{ els.ctop.setPointerCapture(e.pointerId); }catch(_){}
          hooks.redraw();
        }, true);
        els.ctop.addEventListener('pointermove', e => {
          const s = sk();
          if(!s || !s.active || s.tool !== 'dim') return;
          e.preventDefault(); e.stopImmediatePropagation();
          if(drag && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
        }, true);
        els.ctop.addEventListener('pointerup', e => {
          const s = sk();
          if(!s || !s.active || s.tool !== 'dim') return;
          e.preventDefault(); e.stopImmediatePropagation();
          try{ els.ctop.releasePointerCapture(e.pointerId); }catch(_){}
          if(!drag) return;
          const dr = drag; drag = null;
          const pick = pickAt(e);
          if(!pick) return;
          if(dr.moved){
            angleFirst = null;
            addLinearDim(dr, e, pick);
          } else if(s.selLine >= 0){
            if(angleFirst == null) angleFirst = s.selLine;
            else if(angleFirst !== s.selLine){ addAngleDim(angleFirst, s.selLine); angleFirst = null; }
          }
          hooks.redraw();
        }, true);
        els.ctop.addEventListener('pointercancel', e => {
          const s = sk();
          if(s && s.active && s.tool === 'dim'){ drag = null; e.stopImmediatePropagation(); }
        }, true);
      }
      if(els.pointsBox){
        els.pointsBox.addEventListener('input', () => {
          const s = sk(); if(!s || !s.active) return;
          solve(s); updateDefined(); hooks.redraw(false);
        });
      }
    }

    function reset(){
      angleFirst = null; drag = null;
      const s = sk();
      if(s){ ensure(s); s.selLine = -1; s.selPoint = -1; }
      if(els.btnDim) els.btnDim.classList.remove('active');
      renderList();
    }

    bind();
    return { reset, renderList, updateDefined, solve: () => solve(sk()) };
  }

  function draw(ctx, T, s){
    if(!s || !Array.isArray(s.points) || s.points.length < 2) return;
    ensureShape(s);
    const n = s.points.length;
    const label = (text, x, y, color) => {
      ctx.save();
      ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,7,20,.9)'; ctx.strokeText(text, x, y);
      ctx.fillStyle = color; ctx.fillText(text, x, y);
      ctx.restore();
    };
    /* выбранная линия/точка */
    if(s.selLine >= 0 && s.selLine < n){
      const a = T(s.points[s.selLine].x, s.points[s.selLine].y);
      const b = T(s.points[(s.selLine + 1) % n].x, s.points[(s.selLine + 1) % n].y);
      ctx.save(); ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    }
    if(s.selPoint >= 0 && s.selPoint < n){
      const p = T(s.points[s.selPoint].x, s.points[s.selPoint].y);
      ctx.save(); ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    /* связи */
    (s.cons || []).forEach(c => {
      if(c.kind === 'h' || c.kind === 'v'){
        if(c.i >= n) return;
        const a = T(s.points[c.i].x, s.points[c.i].y), b = T(s.points[(c.i + 1) % n].x, s.points[(c.i + 1) % n].y);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        ctx.save(); ctx.strokeStyle = 'rgba(134,239,172,.95)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); if(c.kind === 'h'){ ctx.moveTo(mx - 7, my); ctx.lineTo(mx + 7, my); } else { ctx.moveTo(mx, my - 7); ctx.lineTo(mx, my + 7); }
        ctx.stroke(); ctx.restore();
      } else if(c.i < n){
        const p = T(s.points[c.i].x, s.points[c.i].y);
        ctx.save(); ctx.strokeStyle = 'rgba(134,239,172,.95)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.stroke();
        if(c.kind === 'fix'){ ctx.beginPath(); ctx.moveTo(p.x - 5, p.y - 5); ctx.lineTo(p.x + 5, p.y + 5); ctx.moveTo(p.x + 5, p.y - 5); ctx.lineTo(p.x - 5, p.y + 5); ctx.stroke(); }
        ctx.restore();
      }
    });
    /* размеры */
    (s.dims || []).forEach(d => {
      if(d.kind === 'angle'){
        if(d.a >= n || d.b >= n) return;
        const a0 = T(s.points[d.a].x, s.points[d.a].y), a1 = T(s.points[(d.a + 1) % n].x, s.points[(d.a + 1) % n].y);
        const b0 = T(s.points[d.b].x, s.points[d.b].y), b1 = T(s.points[(d.b + 1) % n].x, s.points[(d.b + 1) % n].y);
        const ang1 = Math.atan2(a1.y - a0.y, a1.x - a0.x), ang2 = Math.atan2(b1.y - b0.y, b1.x - b0.x);
        const cx = b0.x, cy = b0.y, R = 24;
        ctx.save(); ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.arc(cx, cy, R, ang1, ang2, false); ctx.stroke(); ctx.restore();
        const mid = (ang1 + ang2) / 2;
        label(fmtVal(d.value) + '°', cx + Math.cos(mid) * (R + 12), cy + Math.sin(mid) * (R + 12), '#fde68a');
        return;
      }
      if(d.i >= n) return;
      const pa = s.points[d.i], pb = s.points[(d.i + 1) % n];
      const off = d.off || 8;
      let A, B, extA, extB;
      if(d.kind === 'h'){
        const y = (pa.y + pb.y) / 2 + off;
        A = { x: pa.x, y }; B = { x: pb.x, y };
        extA = { x: pa.x, y: pa.y }; extB = { x: pb.x, y: pb.y };
      } else if(d.kind === 'v'){
        const x = (pa.x + pb.x) / 2 + off;
        A = { x, y: pa.y }; B = { x, y: pb.y };
        extA = { x: pa.x, y: pa.y }; extB = { x: pb.x, y: pb.y };
      } else {
        const u = norm(pb.x - pa.x, pb.y - pa.y);
        const nx = -u.y, ny = u.x;
        A = { x: pa.x + nx * off, y: pa.y + ny * off };
        B = { x: pb.x + nx * off, y: pb.y + ny * off };
        extA = { x: pa.x, y: pa.y }; extB = { x: pb.x, y: pb.y };
      }
      const pA = T(A.x, A.y), pB = T(B.x, B.y), pEA = T(extA.x, extA.y), pEB = T(extB.x, extB.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(251,191,36,.5)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(pEA.x, pEA.y); ctx.lineTo(pA.x, pA.y); ctx.moveTo(pEB.x, pEB.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
      const drawTick = (q, dx, dy) => {
        const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        const px = -uy, py = ux;
        ctx.beginPath(); ctx.moveTo(q.x - ux * 4 + px * 4, q.y - uy * 4 + py * 4); ctx.lineTo(q.x + ux * 4 - px * 4, q.y + uy * 4 - py * 4); ctx.stroke();
      };
      drawTick(pA, pB.x - pA.x, pB.y - pA.y); drawTick(pB, pB.x - pA.x, pB.y - pA.y);
      ctx.restore();
      const mx = (pA.x + pB.x) / 2, my = (pA.y + pB.y) / 2;
      let lx = mx, ly = my;
      if(d.kind === 'len'){
        const u = norm(pb.x - pa.x, pb.y - pa.y);
        const sign = off >= 0 ? 1 : -1;
        lx += -u.y * sign * 13; ly += u.x * sign * 13;
      } else if(d.kind === 'h'){ ly += off >= 0 ? -12 : 12; }
      else { lx += off >= 0 ? 18 : -18; }
      label(fmtVal(d.value), lx, ly, '#fde68a');
    });
  }
  function ensureShape(s){
    if(!Array.isArray(s.dims)) s.dims = [];
    if(!Array.isArray(s.cons)) s.cons = [];
    if(typeof s.selLine !== 'number') s.selLine = -1;
    if(typeof s.selPoint !== 'number') s.selPoint = -1;
  }

  window.ZagSketchDims = { create, draw };
})();
