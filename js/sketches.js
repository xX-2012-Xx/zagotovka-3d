/* Эскизы на плоскостях XY/XZ/YZ: объекты state.sketches с 2D-контуром в кадре плоскости,
   привязка к сетке/началу/осям, отрисовка в 3D и виде сверху, список в дереве заготовки. */
(() => {
  'use strict';

  const G = window.ZagGeomCore;
  const PLANES = ['xy', 'xz', 'yz'];
  const PLANE_EQ = { xy: 'Z = 0', xz: 'Y = 0', yz: 'X = 0' };
  const PLANE_AXES = { xy: { u: 'X', v: 'Y' }, xz: { u: 'X', v: 'Z' }, yz: { u: 'Y', v: 'Z' } };
  const SIDE_NAMES = { front: 'спереди', back: 'сзади', left: 'слева', right: 'справа' };
  const MAX_SKETCHES = 64;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const round3 = v => Math.round(v * 1000) / 1000;
  const cloneArr = arr => Array.isArray(arr) ? arr.slice(0, 80).map(x => (x && typeof x === 'object' ? Object.assign({}, x) : x)) : [];
  let hooks = null;

  function planeOf(v){ return PLANES.includes(v) ? v : 'xy'; }
  function activePlane(){
    try{
      return planeOf(window.ZagDatum && window.ZagDatum.config ? window.ZagDatum.config().active : 'xy');
    }catch(_){ return 'xy'; }
  }
  function normalizeOne(raw){
    if(!raw || typeof raw !== 'object') return null;
    const plane = planeOf(raw.plane);
    const pts = (Array.isArray(raw.points) ? raw.points : []).map(p => {
      const x = round3(Number(p && p.x)), y = round3(Number(p && p.y));
      return isFinite(x) && isFinite(y) ? { x, y } : null;
    }).filter(Boolean).slice(0, 500);
    if(pts.length < 3) return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : '';
    return {
      id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 40) : '',
      plane,
      points: pts,
      dims: cloneArr(raw.dims),
      cons: cloneArr(raw.cons),
      visible: raw.visible !== false
    };
  }
  function normalizeList(raw){
    if(!Array.isArray(raw)) return [];
    const out = [], seen = new Set();
    raw.forEach((r, i) => {
      const sk = normalizeOne(r);
      if(!sk) return;
      if(!sk.id) sk.id = 'sk-' + (out.length + 1);
      while(seen.has(sk.id)) sk.id = sk.id + '-' + (i + 2);
      seen.add(sk.id);
      if(!sk.name) sk.name = 'Эскиз ' + (out.length + 1);
      out.push(sk);
    });
    return out.slice(0, MAX_SKETCHES);
  }
  function worldPoints(plane, points){
    const f = G.planeFrame(planeOf(plane));
    return (Array.isArray(points) ? points : []).map(p => G.frameToWorld(f, Number(p.x) || 0, Number(p.y) || 0));
  }
  function framePoint(plane, a, b){ return G.frameToWorld(G.planeFrame(planeOf(plane)), a, b); }

  /* Привязка: шаг сетки + магнит к началу координат и осям кадра (в экранных пикселях). */
  function snapPoint(raw, sketch, T){
    if(!raw || !isFinite(raw.x) || !isFinite(raw.y)) return null;
    if(!sketch || !(sketch.snap > 0)) return { x: round3(raw.x), y: round3(raw.y) };
    const s = sketch.snap;
    const q = v => round3(Math.round(v / s) * s);
    if(!T || !(T.scale > 0)) return { x: q(raw.x), y: q(raw.y) };
    const tol = 7 / T.scale;
    if(Math.hypot(raw.x, raw.y) <= tol) return { x: 0, y: 0 };
    const out = { x: q(raw.x), y: q(raw.y) };
    if(Math.abs(raw.y) <= tol) out.y = 0;
    else if(Math.abs(raw.x) <= tol) out.x = 0;
    return out;
  }

  function applyToSketch(sketch, mode, prefill, view){
    if(!sketch) return;
    const badge = $('sketchBadge');
    if(mode !== 'plane'){
      sketch.plane = null;
      sketch.editId = null;
      if(badge) badge.textContent = 'Режим эскиза';
      return;
    }
    const plane = planeOf((prefill && prefill.plane) || activePlane());
    sketch.mode = 'plane';
    sketch.plane = plane;
    sketch.editId = prefill && prefill.id ? String(prefill.id) : null;
    if(prefill && Array.isArray(prefill.points)) sketch.points = prefill.points.map(p => ({ x: round3(Number(p.x) || 0), y: round3(Number(p.y) || 0) }));
    if(prefill && Array.isArray(prefill.dims)) sketch.dims = cloneArr(prefill.dims);
    if(prefill && Array.isArray(prefill.cons)) sketch.cons = cloneArr(prefill.cons);
    if(view && hooks && hooks.getState && window.ZagModel){
      const st = hooks.getState();
      if(st && st.stock){
        const g = window.ZagModel.geom(st);
        const c = plane === 'xy' ? { x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2 }
          : plane === 'xz' ? { x: (g.x0 + g.x1) / 2, y: (g.z1 + g.z0) / 2 }
          : { x: (g.y0 + g.y1) / 2, y: (g.z1 + g.z0) / 2 };
        view.panX = c.x; view.panY = c.y;
      }
    }
    const ax = PLANE_AXES[plane];
    const title = $('sketchTitle'), note = $('sketchNote'), create = $('sketchCreate');
    if(title) title.textContent = 'Эскиз на плоскости ' + plane.toUpperCase();
    if(note) note.textContent = 'Плоскость ' + plane.toUpperCase() + ' (' + PLANE_EQ[plane] + '): вид строго в нормаль к плоскости; оси кадра u = ' + ax.u + ' (вправо), v = ' + ax.v + ' (вверх). Нарисуйте замкнутый контур — он сохранится в проекте и будет показан в 3D.';
    if(create) create.textContent = sketch.editId ? 'Обновить эскиз' : 'Сохранить эскиз';
    ['sketchPrismOpts', 'sketchRevolveOpts', 'sketchSideOpts'].forEach(id => { const el = $(id); if(el) el.classList.add('hidden'); });
    if(badge) badge.textContent = 'Эскиз · ' + plane.toUpperCase();
    if(sketch.editId && hooks && hooks.sketchDims && hooks.sketchDims.renderList) hooks.sketchDims.renderList();
  }

  function commit(state, sketch){
    if(!state || !state.stock || !sketch || sketch.mode !== 'plane') return false;
    const plane = planeOf(sketch.plane);
    const pts = (Array.isArray(sketch.points) ? sketch.points : []).map(p => ({ x: round3(Number(p.x) || 0), y: round3(Number(p.y) || 0) }));
    if(pts.length < 3) return false;
    const list = normalizeList(state.sketches);
    if(sketch.editId){
      const idx = list.findIndex(s => s.id === sketch.editId);
      if(idx >= 0){
        list[idx] = Object.assign({}, list[idx], { plane, points: pts, dims: cloneArr(sketch.dims), cons: cloneArr(sketch.cons) });
        state.sketches = normalizeList(list);
        return true;
      }
    }
    if(list.length >= MAX_SKETCHES) return false;
    let id = 'sk-' + (list.length + 1);
    while(list.some(s => s.id === id)) id += 'x';
    list.push({ id, name: 'Эскиз ' + (list.length + 1), plane, points: pts, dims: cloneArr(sketch.dims), cons: cloneArr(sketch.cons), visible: true });
    state.sketches = normalizeList(list);
    return true;
  }

  function render(state){
    const box = $('stockSketches'), btn = $('addSketchPlane'), cnt = $('sketchesCount');
    const list = state && Array.isArray(state.sketches) ? state.sketches : [];
    if(cnt) cnt.textContent = String(list.length);
    const active = activePlane();
    if(btn){
      btn.disabled = !state || !state.stock || !!(hooks && hooks.isSketch && hooks.isSketch());
      btn.textContent = '+ Эскиз на ' + active.toUpperCase();
      btn.title = 'Эскиз на активной плоскости ' + active.toUpperCase() + ' (' + PLANE_EQ[active] + ')';
    }
    if(!box) return;
    if(!list.length){
      box.innerHTML = '<div class="note sk-empty">Эскизов пока нет. Выберите активную плоскость в «Начало координат» и нажмите «+ Эскиз на …», или двойной клик по грани в 3D → пункт «Эскиз на грани».</div>';
      return;
    }
    box.innerHTML = list.map((s, i) => `<div class="sk-item${s.visible === false ? ' off' : ''}" data-sk="${i}">
      <button type="button" class="sk-eye" data-sk-toggle="${i}" title="${s.visible === false ? 'Показать' : 'Скрыть'} эскиз" aria-label="${s.visible === false ? 'Показать' : 'Скрыть'} эскиз ${i + 1}">${s.visible === false ? '○' : '●'}</button>
      <div class="sk-main"><b>${esc(s.name)}</b><span>${esc(s.plane.toUpperCase())} · ${esc(PLANE_EQ[s.plane] || '')} · ${s.points.length} т.</span></div>
      <button type="button" class="mini sk-btn" data-sk-edit="${i}" title="Редактировать эскиз">✎</button>
      <button type="button" class="mini danger sk-btn" data-sk-del="${i}" title="Удалить эскиз">✕</button>
    </div>`).join('');
  }

  function bind(h){
    hooks = h || null;
    const box = $('stockSketches');
    if(box && !box.dataset.bound){
      box.dataset.bound = '1';
      box.addEventListener('click', e => {
        const state = hooks && hooks.getState ? hooks.getState() : null;
        if(!state || !state.stock) return;
        const list = normalizeList(state.sketches);
        const tg = e.target.closest('[data-sk-toggle]');
        if(tg){
          const i = Number(tg.dataset.skToggle);
          if(list[i]){ list[i].visible = list[i].visible === false; state.sketches = list; if(hooks.refresh) hooks.refresh(); }
          return;
        }
        const ed = e.target.closest('[data-sk-edit]');
        if(ed){
          const sk = list[Number(ed.dataset.skEdit)];
          if(sk && hooks.startSketch) hooks.startSketch('plane', { plane: sk.plane, points: sk.points.map(p => ({ x: p.x, y: p.y })), dims: cloneArr(sk.dims), cons: cloneArr(sk.cons), id: sk.id });
          return;
        }
        const del = e.target.closest('[data-sk-del]');
        if(del){
          const i = Number(del.dataset.skDel);
          if(list[i] && list.length){ list.splice(i, 1); state.sketches = list; if(hooks.refresh) hooks.refresh(); }
        }
      });
    }
    const btn = $('addSketchPlane');
    if(btn && !btn.dataset.bound){
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => {
        const state = hooks && hooks.getState ? hooks.getState() : null;
        if(!state || !state.stock || (hooks.isSketch && hooks.isSketch())) return;
        if(hooks.startSketch) hooks.startSketch('plane', { plane: activePlane() });
      });
    }
  }

  function haloText(ctx, text, x, y, color, align){
    ctx.save();
    ctx.font = 'bold 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4,7,20,.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function draw3D(ctx, P, state){
    const win = document.body && document.body.dataset ? document.body.dataset.window : '';
    if(win && win !== 'stock') return;
    const list = state && Array.isArray(state.sketches) ? state.sketches : [];
    list.forEach((sk, i) => {
      if(sk.visible === false || !Array.isArray(sk.points) || sk.points.length < 2) return;
      const pts = worldPoints(sk.plane, sk.points).map(p => P(p));
      if(!pts.length) return;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((q, k) => { if(k) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
      ctx.closePath();
      ctx.fillStyle = 'rgba(251,191,36,.10)';
      ctx.fill();
      ctx.strokeStyle = sk.plane === 'xy' ? '#fbbf24' : 'rgba(251,191,36,.82)';
      ctx.lineWidth = 1.9;
      ctx.setLineDash(sk.plane === 'xy' ? [] : [6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fde68a';
      pts.forEach(q => { ctx.beginPath(); ctx.arc(q.x, q.y, 2.3, 0, Math.PI * 2); ctx.fill(); });
      let cx = 0, cy = 0;
      pts.forEach(q => { cx += q.x; cy += q.y; });
      haloText(ctx, (sk.name || ('Эскиз ' + (i + 1))) + ' · ' + sk.plane.toUpperCase(), cx / pts.length, cy / pts.length - 7, '#fde68a');
      ctx.restore();
    });
  }

  function drawTop(ctx, T, state){
    const win = document.body && document.body.dataset ? document.body.dataset.window : '';
    if(win && win !== 'stock') return;
    const list = state && Array.isArray(state.sketches) ? state.sketches : [];
    list.forEach(sk => {
      if(sk.visible === false || !Array.isArray(sk.points) || sk.points.length < 2) return;
      const pts = worldPoints(sk.plane, sk.points).map(p => T(p.x, p.y));
      if(!pts.length) return;
      let area = 0;
      for(let i = 0; i < pts.length; i++){
        const a = pts[i], b = pts[(i + 1) % pts.length];
        area += a.x * b.y - b.x * a.y;
      }
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((q, k) => { if(k) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
      ctx.closePath();
      if(Math.abs(area) > 1){
        ctx.fillStyle = 'rgba(251,191,36,.08)';
        ctx.fill();
      }
      ctx.strokeStyle = sk.plane === 'xy' ? '#fbbf24' : 'rgba(251,191,36,.7)';
      ctx.lineWidth = 1.7;
      if(sk.plane !== 'xy') ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.restore();
    });
  }

  window.ZagSketches = {
    normalizeList, snapPoint, applyToSketch, commit, render, bind,
    planeOf, activePlane, worldPoints: (plane, pts) => worldPoints(plane, pts),
    labelFor: (plane, side) => {
      if(plane) return 'плоскость ' + planeOf(plane).toUpperCase() + ' (' + PLANE_EQ[planeOf(plane)] + ')';
      if(side) return 'грань ' + (SIDE_NAMES[side] || side);
      return '';
    }
  };
  window.ZagSketchDraw = { draw3D, drawTop, worldPoints, framePoint };
})();
