/* «Начало координат» модели: точка 0, стандартные плоскости XY/XZ/YZ и оси X/Y/Z.
   Видимость/активная плоскость — пользовательская настройка (localStorage),
   отрисовка — в 3D и виде сверху; выбор плоскости для эскиза подключается дальше. */
(() => {
  'use strict';

  const KEY = 'zagotovka3d-datum-v1';
  const DEFAULT = {
    point: true,
    planes: { xy: true, xz: true, yz: true },
    axes: { x: true, y: true, z: true },
    active: 'xy'
  };
  const COLORS = {
    xy: { stroke: 'rgba(45,212,191,.55)', fill: 'rgba(45,212,191,.055)', label: '#5eead4', name: 'XY' },
    xz: { stroke: 'rgba(251,113,133,.5)', fill: 'rgba(251,113,133,.045)', label: '#fda4af', name: 'XZ' },
    yz: { stroke: 'rgba(96,165,250,.55)', fill: 'rgba(96,165,250,.05)', label: '#93c5fd', name: 'YZ' }
  };

  let cfg = load();
  let hooks = null;

  function normalize(raw){
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {
      point: src.point !== false,
      planes: { xy: !src.planes || src.planes.xy !== false, xz: !src.planes || src.planes.xz !== false, yz: !src.planes || src.planes.yz !== false },
      axes: { x: !src.axes || src.axes.x !== false, y: !src.axes || src.axes.y !== false, z: !src.axes || src.axes.z !== false },
      active: ['xy', 'xz', 'yz'].includes(src.active) ? src.active : 'xy'
    };
    return out;
  }
  function load(){
    try{
      const raw = localStorage.getItem(KEY);
      return normalize(raw ? JSON.parse(raw) : null);
    }catch(_){ return normalize(null); }
  }
  function save(){
    try{ localStorage.setItem(KEY, JSON.stringify(cfg)); }catch(_){}
  }
  function syncUI(){
    document.querySelectorAll('[data-datum-plane]').forEach(el => {
      el.checked = cfg.planes[el.dataset.datumPlane] !== false;
      const label = el.closest('.datum-chip');
      if(label) label.classList.toggle('off', !el.checked);
    });
    document.querySelectorAll('[data-datum-axis]').forEach(el => {
      el.checked = cfg.axes[el.dataset.datumAxis] !== false;
      const label = el.closest('.datum-chip');
      if(label) label.classList.toggle('off', !el.checked);
    });
    document.querySelectorAll('[data-datum-point]').forEach(el => { el.checked = cfg.point !== false; });
    document.querySelectorAll('[data-datum-active]').forEach(btn => {
      const on = btn.dataset.datumActive === cfg.active;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const lbl = document.getElementById('datumActiveLabel');
    if(lbl) lbl.textContent = cfg.active.toUpperCase();
  }
  function changed(){
    save();
    syncUI();
    if(hooks && hooks.onChange) hooks.onChange();
  }
  function bind(h){
    hooks = h || null;
    cfg = load();
    syncUI();
    document.querySelectorAll('[data-datum-plane]').forEach(el => {
      if(el.dataset.bound) return;
      el.dataset.bound = '1';
      el.addEventListener('change', () => { cfg.planes[el.dataset.datumPlane] = !!el.checked; changed(); });
    });
    document.querySelectorAll('[data-datum-axis]').forEach(el => {
      if(el.dataset.bound) return;
      el.dataset.bound = '1';
      el.addEventListener('change', () => { cfg.axes[el.dataset.datumAxis] = !!el.checked; changed(); });
    });
    document.querySelectorAll('[data-datum-point]').forEach(el => {
      if(el.dataset.bound) return;
      el.dataset.bound = '1';
      el.addEventListener('change', () => { cfg.point = !!el.checked; changed(); });
    });
    document.querySelectorAll('[data-datum-active]').forEach(btn => {
      if(btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => { cfg.active = btn.dataset.datumActive; changed(); });
    });
  }

  function isStockWindow(){ return document.body.dataset.window === 'stock'; }
  function showPlane(k){ return cfg.planes[k] !== false; }
  function showAxis(k){ return cfg.axes[k] !== false; }
  function showPoint(){ return cfg.point !== false; }

  function planeCorners(frame, h){
    const p = (a, b) => window.ZagGeomCore.frameToWorld(frame, a, b);
    return [p(-h, -h), p(h, -h), p(h, h), p(-h, h)];
  }
  function drawPoly3(ctx, P, pts, fill, stroke, lw, dash){
    if(!pts || pts.length < 3) return;
    ctx.save();
    ctx.beginPath();
    pts.forEach((q, i) => {
      const s = P(q);
      if(i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
    if(fill){ ctx.fillStyle = fill; ctx.fill(); }
    if(stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; if(dash) ctx.setLineDash(dash); ctx.stroke(); }
    ctx.restore();
  }
  function drawLabel3(ctx, P, pt, text, color){
    const s = P(pt);
    ctx.save();
    ctx.font = 'bold 10px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(6,10,18,.85)';
    ctx.strokeText(text, s.x, s.y);
    ctx.fillStyle = color;
    ctx.fillText(text, s.x, s.y);
    ctx.restore();
  }

  function draw3D(ctx, P, state, g){
    if(!isStockWindow() || !g || !window.ZagGeomCore) return;
    const span = Math.max(g.x1 - g.x0, g.y1 - g.y0, g.z1 - g.z0, 12);
    const h = Math.max(12, span * 0.36);
    const order = ['xy', 'xz', 'yz'];
    order.forEach(k => {
      if(!showPlane(k)) return;
      const frame = window.ZagGeomCore.planeFrame(k);
      const col = COLORS[k];
      const active = cfg.active === k;
      const corners = planeCorners(frame, h);
      drawPoly3(ctx, P, corners, col.fill, active ? col.stroke.replace(/\.\d+\)$/, '.75)') : col.stroke, active ? 1.35 : 1.0, active ? null : [5, 4]);
      const labelPt = window.ZagGeomCore.frameToWorld(frame, h * 0.86, h * 0.86);
      drawLabel3(ctx, P, labelPt, col.name, col.label);
    });
    if(showPoint()){
      const o = P({ x: 0, y: 0, z: 0 });
      ctx.save();
      ctx.beginPath();
      ctx.arc(o.x, o.y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#0a0f17';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawTop(ctx, T, state, g, scale){
    if(!isStockWindow() || !g || !window.ZagGeomCore) return;
    const span = Math.max(g.x1 - g.x0, g.y1 - g.y0, g.z1 - g.z0, 12);
    const h = Math.max(12, span * 0.36);
    if(showPlane('xy')){
      const col = COLORS.xy;
      const pts = [{ x: -h, y: -h }, { x: h, y: -h }, { x: h, y: h }, { x: -h, y: h }].map(p => T(p.x, p.y));
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.closePath();
      ctx.fillStyle = col.fill;
      ctx.fill();
      ctx.strokeStyle = col.stroke;
      ctx.lineWidth = cfg.active === 'xy' ? 1.25 : 0.9;
      if(cfg.active !== 'xy') ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.restore();
    }
    if(showPlane('xz') || showPlane('yz')){
      ctx.save();
      ctx.lineWidth = 1.1;
      if(showPlane('xz')){
        const a = T(-h, 0), b = T(h, 0);
        ctx.strokeStyle = COLORS.xz.stroke;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      if(showPlane('yz')){
        const a = T(0, -h), b = T(0, h);
        ctx.strokeStyle = COLORS.yz.stroke;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.restore();
    }
  }

  window.ZagDatum = { bind, normalize, config: () => cfg, syncUI };
  window.ZagDatumDraw = { draw3D, drawTop, showPlane, showAxis, showPoint };
})();
