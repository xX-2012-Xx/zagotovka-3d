/* Боковые выступы и вырезы заготовки: хранение в stock.sideFeatures, отрисовка в 3D и список в дереве. */
(() => {
  'use strict';
  const M = window.ZagModel;
  const $ = id => document.getElementById(id);
  const FONT = '"Segoe UI", system-ui, sans-serif';
  let hooks = null;
  let lastState = null;
  const SIDE_NAMES = { front: 'спереди', back: 'сзади', left: 'слева', right: 'справа' };
  const poly = (ctx, pts) => {
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
  };
  const label = (ctx, text, x, y, color) => {
    ctx.save();
    ctx.font = 'bold 10.5px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,7,20,.9)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.restore();
  };

  function geo(g, f){
    const side = f.side;
    if(side === 'front' || side === 'back'){
      return { plane: side === 'front' ? g.y0 : g.y1, dir: side === 'front' ? -1 : 1, axis: 'y', thickness: g.y1 - g.y0 };
    }
    return { plane: side === 'left' ? g.x0 : g.x1, dir: side === 'left' ? -1 : 1, axis: 'x', thickness: g.x1 - g.x0 };
  }
  function point(g, f, u, v, d){
    const q = geo(g, f);
    if(q.axis === 'y') return { x: u, y: q.plane + q.dir * d, z: v };
    return { x: q.plane + q.dir * d, y: u, z: v };
  }
  function projPoly(P, g, f, d){
    return f.points.map(p => P(point(g, f, p.x, p.y, d)));
  }

  function draw3D(ctx, P, state, g){
    const feats = Array.isArray(state && state.stock && state.stock.sideFeatures) ? state.stock.sideFeatures : [];
    feats.forEach((f, fi) => {
      if(f.disabled || !f.points || f.points.length < 3) return;
      const q = geo(g, f);
      const isBoss = f.kind === 'boss';
      const depth = Math.min(Math.max(0.1, Number(f.depth) || 1), isBoss ? 10000 : Math.max(0.1, f.through ? q.thickness : q.thickness));
      const dEnd = isBoss ? depth : (f.through ? q.thickness : depth);
      const base = projPoly(P, g, f, 0);
      const far = projPoly(P, g, f, isBoss ? depth : -dEnd);
      const col = '#93c5fd';
      ctx.save();
      if(isBoss){
        for(let i = 0; i < base.length; i++){
          const j = (i + 1) % base.length;
          ctx.beginPath(); ctx.moveTo(base[i].x, base[i].y); ctx.lineTo(base[j].x, base[j].y); ctx.lineTo(far[j].x, far[j].y); ctx.lineTo(far[i].x, far[i].y); ctx.closePath();
          ctx.fillStyle = 'rgba(125,211,252,.32)'; ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 1.1; ctx.stroke();
        }
        poly(ctx, far); ctx.fillStyle = 'rgba(125,211,252,.52)'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
        const c = far.reduce((a, p) => ({ x: a.x + p.x / far.length, y: a.y + p.y / far.length }), { x: 0, y: 0 });
        label(ctx, 'БВ' + (fi + 1), c.x, c.y, '#bae6fd');
      } else {
        poly(ctx, base); ctx.fillStyle = 'rgba(8,28,56,.86)'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.7; ctx.stroke();
        poly(ctx, far); ctx.fillStyle = f.through ? 'rgba(4,14,32,.78)' : 'rgba(10,34,70,.95)'; ctx.fill();
        ctx.strokeStyle = 'rgba(125,211,252,.65)'; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
        for(let i = 0; i < base.length; i++){
          const j = (i + 1) % base.length;
          ctx.beginPath(); ctx.moveTo(base[i].x, base[i].y); ctx.lineTo(far[i].x, far[i].y); ctx.lineTo(far[j].x, far[j].y); ctx.lineTo(base[j].x, base[j].y); ctx.closePath();
          ctx.fillStyle = 'rgba(14,46,88,.55)'; ctx.fill();
        }
        poly(ctx, base); ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
        const c = base.reduce((a, p) => ({ x: a.x + p.x / base.length, y: a.y + p.y / base.length }), { x: 0, y: 0 });
        label(ctx, 'БУ' + (fi + 1), c.x, c.y, '#bae6fd');
      }
      ctx.restore();
    });
  }

  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function parsePts(txt){
    const out = [];
    String(txt || '').split(';').forEach(part => {
      const t = part.trim();
      if(!t) return;
      const m = t.split(/[,\s]+/).filter(Boolean).map(v => parseFloat(String(v).replace(',', '.')));
      if(m.length >= 2 && isFinite(m[0]) && isFinite(m[1])){
        out.push({ x: Math.round(m[0] * 1000) / 1000, y: Math.round(m[1] * 1000) / 1000 });
      }
    });
    return out;
  }

  function render(state){
    lastState = state;
    const box = $('stockSideFeatures');
    if(!box) return;
    const feats = state && state.stock && Array.isArray(state.stock.sideFeatures) ? state.stock.sideFeatures : [];
    if(!feats.length){ box.innerHTML = '<div class="note" style="margin-top:4px">Боковых вырезов и выступов нет.</div>'; return; }
    box.innerHTML = feats.map((f, i) => {
      const isBoss = f.kind === 'boss';
      const nm = (isBoss ? 'БВ' : 'БУ') + (feats.slice(0, i + 1).filter(x => (x.kind === 'boss') === isBoss).length);
      const sideOpts = ['front', 'back', 'left', 'right'].map(sd =>
        `<option value="${sd}"${f.side === sd ? ' selected' : ''}>${SIDE_NAMES[sd] || sd}</option>`).join('');
      const profTxt = (f.points || []).map(p => `${p.x}, ${p.y}`).join('; ');
      return `<div class="op-card sh-card el-card side-card${f.disabled ? ' off' : ''}" data-si="${i}">
        <div class="op-head">
          <span class="op-no">${nm}</span>
          <span class="op-name">${isBoss ? 'Боковой выступ' : 'Боковой вырез'}</span>
          <span class="op-type">${SIDE_NAMES[f.side] || f.side}</span>
          <button class="icon-btn move" type="button" data-sup title="Выше"${i === 0 ? ' disabled' : ''}>↑</button>
          <button class="icon-btn move" type="button" data-sdown title="Ниже"${i === feats.length - 1 ? ' disabled' : ''}>↓</button>
          <button class="icon-btn tree-eye" type="button" data-stoggle title="${f.disabled ? 'Включить' : 'Выключить'}">${f.disabled ? '○' : '●'}</button>
          <button class="icon-btn" type="button" data-sdel title="Удалить">✕</button>
        </div>
        <div class="grid2">
          <div class="fld"><label>Грань</label><select data-sk="side" aria-label="Боковая грань ${nm}">${sideOpts}</select></div>
          <div class="fld"><label>${isBoss ? 'Высота, мм' : 'Глубина, мм'}</label><input data-sk="depth" type="number" min="0.1" step="0.5" value="${f.depth}"${!isBoss && f.through ? ' disabled' : ''} aria-label="Глубина бокового элемента ${nm}"></div>
        </div>
        ${isBoss ? '' : `<label class="chk"><input type="checkbox" data-sk="through"${f.through ? ' checked' : ''}> Сквозной</label>`}
        <div class="fld"><label>Профиль: u, Z; …</label><textarea class="el-points" data-sk="points" aria-label="Профиль ${nm}">${esc(profTxt)}</textarea></div>
        <div class="tool-meta">${(f.points || []).length} точек · ${isBoss ? 'высота ' + M.fmt(f.depth) : (f.through ? 'сквозной' : 'глубина ' + M.fmt(f.depth))} мм</div>
      </div>`;
    }).join('');
  }

  function bind(h){
    hooks = h;
    const box = $('stockSideFeatures');
    if(!box) return;
    box.addEventListener('click', e => {
      const card = e.target.closest('[data-si]');
      if(!card || !lastState || !lastState.stock) return;
      const feats = lastState.stock.sideFeatures || [];
      const i = +card.dataset.si;
      const f = feats[i];
      if(!f) return;
      if(e.target.closest('[data-sdel]')) feats.splice(i, 1);
      else if(e.target.closest('[data-stoggle]')){ if(f.disabled) delete f.disabled; else f.disabled = true; }
      else if(e.target.closest('[data-sup]') && i > 0) feats.splice(i - 1, 0, feats.splice(i, 1)[0]);
      else if(e.target.closest('[data-sdown]') && i < feats.length - 1) feats.splice(i + 1, 0, feats.splice(i, 1)[0]);
      else return;
      render(lastState);
      if(hooks && hooks.refresh) hooks.refresh();
    });
    const getFeat = t => {
      const card = t.closest && t.closest('[data-si]');
      if(!card || !lastState || !lastState.stock) return null;
      const feats = lastState.stock.sideFeatures || [];
      const f = feats[+card.dataset.si];
      return f || null;
    };
    box.addEventListener('input', e => {
      const t = e.target;
      if(!t.matches || !t.matches('[data-sk="depth"]')) return;
      const f = getFeat(t); if(!f) return;
      const v = parseFloat(String(t.value).replace(',', '.'));
      if(isFinite(v) && v > 0 && v <= M.MAX_COORD){
        f.depth = Math.round(v * 1000) / 1000;
        if(hooks && hooks.refresh) hooks.refresh();
      }
    });
    box.addEventListener('change', e => {
      const t = e.target;
      if(!t.matches || !t.matches('[data-sk]')) return;
      const f = getFeat(t); if(!f) return;
      const k = t.dataset.sk;
      if(k === 'side'){
        if(!SIDE_NAMES[t.value]) return;
        f.side = t.value;
        f.axis = (f.side === 'left' || f.side === 'right') ? 'x' : 'y';
      } else if(k === 'through'){
        if(f.kind === 'boss') return;
        f.through = !!t.checked;
      } else if(k === 'depth'){
        const v = parseFloat(String(t.value).replace(',', '.'));
        if(isFinite(v) && v > 0 && v <= M.MAX_COORD) f.depth = Math.round(v * 1000) / 1000;
      } else if(k === 'points'){
        const pts = parsePts(t.value);
        if(pts.length >= 3) f.points = pts;
      } else return;
      render(lastState);
      if(hooks && hooks.refresh) hooks.refresh();
    });
  }

  window.ZagSideFeatures = { bind, render, draw3D };
})();
