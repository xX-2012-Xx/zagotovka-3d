/* Страница «Магазин станка»: 24 ячейки ATC, мини-окно создания/правки инструмента. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const T = window.ZagTools;
  const L = window.ZagToolLib;

  const KEY = 'zagotovka3d-v4';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const els = {
    toolsSummary: $('toolsSummary'), magTopSum: $('magTopSum'),
    magBody: $('magBody'), magDrum: $('magDrum'), magPrev: $('magPrev'), magNext: $('magNext'),
    magSlotLabel: $('magSlotLabel'), magInfo: $('magInfo'), magActions: $('magActions'),
    magDlg: $('magDialog'), magDlgTitle: $('magDlgTitle'), magDlgBody: $('magDlgBody'), magDlgClose: $('magDlgClose')
  };

  const MAG_SLOTS = M.MAG_SLOTS;
  const MAG_STEP = 360 / MAG_SLOTS;

  let state = null;

  /* ---------- состояние (общее с app.html через localStorage) ---------- */

  function loadState(){
    try{
      const raw = localStorage.getItem(KEY);
      if(raw){
        const o = JSON.parse(raw);
        if(o && typeof o === 'object') return M.normalize(o);
      }
    }catch(_){}
    return M.emptyState();
  }

  function saveLocal(){
    try{ localStorage.setItem(KEY, JSON.stringify(state)); }catch(_){}
  }

  function renderAll(){
    renderSummary();
    renderMagazine();
  }

  function renderSummary(){
    if(!state) return;
    const plan = M.toolPlan(state);
    const magOcc = Array.isArray(state.magazine) ? state.magazine.filter(Boolean).length : 0;
    if(els.toolsSummary) els.toolsSummary.textContent = `В программе: ${plan.list.length} · в магазине: ${magOcc}/${MAG_SLOTS}`;
    if(els.magTopSum) els.magTopSum.textContent = `Занято ${magOcc} из ${MAG_SLOTS}`;
  }

  /* ---------- магазин станка: цилиндр Ø300 × 100 в прямоугольной диметрии, 24 паза ----------
     Торец цилиндра обращён к зрителю; ось X — 7°10′ к горизонту, вертикаль без искажения,
     глубина (ось цилиндра) — 41°25′ с коэффициентом 0.5 (ГОСТ 2.317). Инструменты —
     тела вращения параллельно оси цилиндра, режущей частью наружу. */

  let magSel = 0;
  let magRot = 180;    /* целевой угол поворота кольца пазов (накапливается); 180° — выбранный паз внизу */
  let magShown = 180;  /* показанный угол при анимации */
  let magRaf = 0;
  let magMoveFrom = null; /* ячейка-источник в режиме «Переставить» */

  const MG = {
    VBX: 150, VBY: 60, VBW: 600, VBH: 600,    /* видимая рамка viewBox (квадрат) */
    R: 150, D: 100, FZ: 50,                   /* Ø300 × 100 (3:1) */
    AXX: 7.1667 * Math.PI / 180, AXY: 41.25 * Math.PI / 180,
    KD: 0.5, S: 1.35,
    SLOT_R: 125, SLOT_A: 11, SLOT_RR: 3, SLOT_D: 15, /* 24 паза 22×22, R3, глубина 15, окружность Ø250 */
    HOLE_R: 50,                               /* центральное отверстие Ø100 */
    TOOL_SEAT: 2                              /* инструмент утоплен в паз на 2 мм */
  };

  function mgRaw(x, y, z){
    return {
      x: x * Math.cos(MG.AXX) - z * MG.KD * Math.cos(MG.AXY),
      y: x * Math.sin(MG.AXX) - y + z * MG.KD * Math.sin(MG.AXY)
    };
  }
  const MG_F0 = mgRaw(0, 0, MG.FZ);
  const MG_TX = 412 - MG_F0.x * MG.S, MG_TY = 352 - MG_F0.y * MG.S;
  function mgP(x, y, z){
    const p = mgRaw(x, y, z);
    return [MG_TX + p.x * MG.S, MG_TY + p.y * MG.S];
  }
  /* локальные координаты относительно центра паза на переднем торце; dz=0 — торец, плюс — к зрителю */
  function mgL(lx, ly, dz){
    return [
      MG.S * (lx * Math.cos(MG.AXX) - dz * MG.KD * Math.cos(MG.AXY)),
      MG.S * (lx * Math.sin(MG.AXX) - ly + dz * MG.KD * Math.sin(MG.AXY))
    ];
  }
  const mgNum = v => Number(v).toFixed(1);
  const mgPath = pts => pts.map((p, i) => (i ? 'L' : 'M') + mgNum(p[0]) + ' ' + mgNum(p[1])).join(' ') + ' Z';
  function mgHull(points){
    const pts = points.map(p => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for(const p of pts){ while(lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for(let i = pts.length - 1; i >= 0; i--){ const p = pts[i]; while(up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  /* окружность радиуса r в сечении на расстоянии dz от торца (в локальных координатах) */
  function mgRing(r, dz, n = 40){
    const out = [];
    for(let i = 0; i < n; i++){
      const a = Math.PI * 2 * i / n;
      out.push(mgL(r * Math.cos(a), r * Math.sin(a), dz));
    }
    return out;
  }
  function mgSlotPts(scale){
    const a = MG.SLOT_A * scale, r = MG.SLOT_RR * scale, seg = 6;
    const out = [];
    const corners = [[a - r, a - r, 0], [-(a - r), a - r, 90], [-(a - r), -(a - r), 180], [a - r, -(a - r), 270]];
    for(const [ox, oy, start] of corners){
      for(let i = 0; i <= seg; i++){
        const ang = (start + 90 * i / seg) * Math.PI / 180;
        out.push(mgL(ox + r * Math.cos(ang), oy + r * Math.sin(ang), 0));
      }
    }
    return out;
  }
  const MG_V = [mgL(0, 0, -MG.SLOT_D)[0], mgL(0, 0, -MG.SLOT_D)[1]];  /* смещение дна паза на экране */

  function mgPocketSvg(k){
    const pts = mgSlotPts(1);
    const d = mgPath(pts);
    const floor = pts.map(p => [p[0] + MG_V[0], p[1] + MG_V[1]]);
    let s = `<defs><clipPath id="mgpc${k}"><path d="${d}"/></clipPath></defs>`;
    s += `<path d="${d}" fill="#04060f"/>`;
    s += `<g clip-path="url(#mgpc${k})">`;
    s += `<path d="${mgPath(floor)}" fill="#1b1250" stroke="#8b6ff0" stroke-opacity=".9" stroke-width="1.1"/>`;
    for(let i = 0; i < pts.length; i++){
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if(-mx * MG_V[0] - my * MG_V[1] > 0.01){
        const q = [a, b, [b[0] + MG_V[0], b[1] + MG_V[1]], [a[0] + MG_V[0], a[1] + MG_V[1]]];
        s += `<path d="${mgPath(q)}" fill="#42309e" stroke="#6d28d9" stroke-opacity=".6" stroke-width=".8"/>`;
      }
    }
    s += `</g>`;
    s += `<path d="${d}" fill="none" stroke="#6d28d9" stroke-width="1.8" stroke-linejoin="round"/>`;
    return s;
  }

  /* инструмент — тело вращения вдоль оси цилиндра (локально от центра паза) */
  const MG_BASE_SIDE = '#0a0e26', MG_BASE_CAP = '#111739';
  function mgSolid(d, col, cap, sw){
    const base = cap ? MG_BASE_CAP : MG_BASE_SIDE;
    const op = cap ? '.52' : '.24';
    return `<path d="${d}" fill="${base}"/>` +
      `<path d="${d}" fill="${col}" fill-opacity="${op}" stroke="${col}" stroke-width="${sw || 2}" stroke-linejoin="round"/>`;
  }
  function mgCyl(r, z0, z1, col){
    const silPts = mgHull(mgRing(r, z0).concat(mgRing(r, z1)));
    return mgSolid(mgPath(silPts), col, false, 2) + mgSolid(mgPath(mgRing(r, z1)), col, true, 1.5);
  }
  function mgCone(z0, z1, r0, r1, col){
    const silPts = mgHull(mgRing(r0, z0).concat(mgRing(r1, z1)));
    let s = mgSolid(mgPath(silPts), col, true, 2);
    if(r1 > 0.6) s += mgSolid(mgPath(mgRing(r1, z1)), col, true, 1.2);
    return s;
  }
  function mgToolSvg(info, uid){
    const kind = info.kind || 'endmill';
    const col = T.kindAccent(kind);
    /* в магазине инструменты рисуются в половину реального размера (Ø63 — как Ø31.5),
       чтобы помещались в паз и большие фрезы не перекрывали соседние ячейки */
    const MG_TOOL_K = 0.5;
    const dReal = Math.max(0.1, Number(info.d) || 10);
    const d = dReal * MG_TOOL_K;
    const r = d / 2;
    const stick = Math.max(1, Number(info.stickout) || 50) * MG_TOOL_K;
    const zb = -2 - MG.TOOL_SEAT;
    const zt = Math.max(zb + 2, stick - MG.TOOL_SEAT);
    let s = '';
    if(kind === 'facemill'){
      /* хвостовик + чашка-цилиндр, в центре торца вырезан цилиндр (пластин в центре нет) */
      const headH = Math.max(6, Math.min(26, d * 0.42));
      const shankR = Math.max(2.5, Math.min(14, d * 0.24));
      const zHB = zt - headH;
      s += mgCyl(shankR, zb, Math.max(zb + 1, zHB), col);
      const silPts = mgHull(mgRing(r, zHB).concat(mgRing(r, zt)));
      s += mgSolid(mgPath(silPts), col, false, 2);
      const boreR = Math.min(r * 0.32, 9), boreD = Math.min(12, headH);
      const open = mgPath(mgRing(boreR, zt));
      s += `<defs><clipPath id="mgb${uid}"><path d="${open}"/></clipPath></defs>`;
      s += `<path d="${open}" fill="#03050f"/>`;
      s += `<g clip-path="url(#mgb${uid})"><path d="${mgPath(mgRing(boreR, zt - boreD))}" fill="#1b1250" stroke="#8b6ff0" stroke-opacity=".8" stroke-width="1"/></g>`;
      const ringD = `${mgPath(mgRing(r, zt))} ${open}`;
      s += `<path d="${ringD}" fill-rule="evenodd" fill="${MG_BASE_CAP}"/>`;
      s += `<path d="${ringD}" fill-rule="evenodd" fill="${col}" fill-opacity=".52" stroke="${col}" stroke-width="1.6" stroke-linejoin="round"/>`;
    } else if(kind === 'drill' || kind === 'chamfer'){
      /* сверло — цилиндр + конус; фасочная — цилиндр + конус угла фаски */
      let coneH, tipR = 0.3;
      if(kind === 'drill'){
        const ang = Math.max(20, Math.min(180, Number(info.tipAngle) || 118));
        tipR = Math.max(0, Math.min(r * 0.9, Number(info.tipR) || 0));
        coneH = (r - tipR) / Math.tan(ang * Math.PI / 360);
      } else {
        const ang = Math.max(20, Math.min(160, Number(info.angle) || 90));
        coneH = (r - tipR) / Math.tan(ang * Math.PI / 360);
      }
      coneH = Math.max(0.2, Math.min(coneH, stick * 0.85));
      s += mgCyl(r, zb, zt - coneH, col);
      s += mgCone(zt - coneH, zt, r, Math.max(tipR, 0.3), col);
    } else if(kind === 'tap' || kind === 'threadmill'){
      /* метчик: цилиндр с фаской и кольцами-витками */
      const coneH = Math.min(2, stick * 0.2);
      s += mgCyl(r, zb, zt - coneH, col);
      s += mgCone(zt - coneH, zt, r, r * 0.82, col);
      for(let i = 0; i < 5; i++){
        const z = zb + (zt - coneH - zb) * (0.35 + i * 0.12);
        s += `<path d="${mgPath(mgRing(r, z))}" fill="none" stroke="${col}" stroke-opacity=".45" stroke-width="1"/>`;
      }
    } else if(kind === 'endmill' && Number(info.rc) >= dReal / 2 - 1e-6){
      /* сферическая концевая: цилиндр + полусфера на кончике */
      s += mgCyl(r, zb, zt - r, col);
      s += mgSolid(mgPath(mgRing(r, zt - r)), col, true, 1.6);
    } else {
      /* концевая/корпусная фреза — цилиндр */
      s += mgCyl(r, zb, zt, col);
    }
    return s;
  }

  const mgPctX = x => (((x - MG.VBX) / MG.VBW) * 100).toFixed(2) + '%';
  const mgPctY = y => (((y - MG.VBY) / MG.VBH) * 100).toFixed(2) + '%';

  /* центры пазов на экране при угле поворота кольца angleDeg */
  function mgCenters(angleDeg){
    const out = [];
    for(let k = 0; k < MAG_SLOTS; k++){
      const rad = (k * MAG_STEP + angleDeg) * Math.PI / 180;
      out.push(mgP(MG.SLOT_R * Math.sin(rad), MG.SLOT_R * Math.cos(rad), MG.FZ));
    }
    return out;
  }

  function mgBuildSvg(plan, centers){
    const front = mgRing(MG.R, 0, 160), back = mgRing(MG.R, -MG.D, 160);
    const c0 = mgP(0, 0, MG.FZ);
    let s = `<g class="mag-cyl" transform="translate(${mgNum(c0[0])} ${mgNum(c0[1])})">` +
      `<path d="${mgPath(mgHull(front.concat(back)))}" fill="#4b0082" fill-opacity=".22" stroke="#5b21b6" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="${mgPath(front)}" fill="#4b0082" fill-opacity=".12" stroke="#6d28d9" stroke-width="3.2"/></g>`;
    /* центральное отверстие Ø100 в середине торца: видна внутренняя стенка и дальний проём */
    const holeR = MG.HOLE_R;
    const hFront = mgRing(holeR, 0, 96), hBack = mgRing(holeR, -MG.D, 96);
    const holeD = mgPath(hFront);
    s += `<g class="mag-hole" transform="translate(${mgNum(c0[0])} ${mgNum(c0[1])})">` +
      `<defs><clipPath id="mgHoleClip"><path d="${holeD}"/></clipPath></defs>` +
      `<path d="${holeD}" fill="#03040c"/>` +
      `<g clip-path="url(#mgHoleClip)">` +
      `<path d="${mgPath(mgHull(hFront.concat(hBack)))}" fill="#1b1250"/>` +
      `<path d="${mgPath(hBack)}" fill="#03040c" stroke="#6d28d9" stroke-opacity=".55" stroke-width="1.2"/>` +
      `</g>` +
      `<path d="${holeD}" fill="none" stroke="#6d28d9" stroke-width="3"/></g>`;
    s += `<g class="mag-pockets">`;
    for(let k = 0; k < MAG_SLOTS; k++){
      s += `<g data-mg="${k}" transform="translate(${mgNum(centers[k][0])} ${mgNum(centers[k][1])})">${mgPocketSvg(k)}</g>`;
    }
    s += `</g>`;
    const occ = [];
    for(let k = 0; k < MAG_SLOTS; k++){
      const key = state.magazine[k] || null;
      const info = key ? M.toolByKey(state, key, plan) : null;
      if(info) occ.push({ k, info });
    }
    /* нижние инструменты рисуем раньше: верхние выступают вперёд и перекрывают их */
    occ.sort((a, b) => centers[b.k][1] - centers[a.k][1]);
    s += `<g class="mag-tools">`;
    for(const o of occ){
      s += `<g data-mg="${o.k}" data-kind="${esc(o.info.kind || 'endmill')}" transform="translate(${mgNum(centers[o.k][0])} ${mgNum(centers[o.k][1])})">${mgToolSvg(o.info, o.k)}</g>`;
    }
    s += `</g>`;
    /* выбранный паз — золотой контур и пунктирное кольцо поверх */
    s += `<g class="mag-sel" data-mgsel="${magSel}" transform="translate(${mgNum(centers[magSel][0])} ${mgNum(centers[magSel][1])})">` +
      `<path d="${mgPath(mgSlotPts(1.26))}" fill="none" stroke="#fbbf24" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="4 4"/>` +
      `<path d="${mgPath(mgSlotPts(1))}" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-linejoin="round"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MG.VBX} ${MG.VBY} ${MG.VBW} ${MG.VBH}" role="img" aria-label="Магазин ATC: цилиндр Ø300, 24 паза">${s}</svg>`;
  }

  /* двигает уже нарисованные группы при анимации поворота кольца (без пересборки SVG) */
  function mgApplyCenters(){
    if(!els.magBody || !els.magDrum) return;
    const centers = mgCenters(magShown);
    els.magBody.querySelectorAll('[data-mg]').forEach(g => {
      const k = +g.dataset.mg;
      if(centers[k]) g.setAttribute('transform', `translate(${mgNum(centers[k][0])} ${mgNum(centers[k][1])})`);
    });
    const sel = els.magBody.querySelector('[data-mgsel]');
    if(sel && centers[magSel]) sel.setAttribute('transform', `translate(${mgNum(centers[magSel][0])} ${mgNum(centers[magSel][1])})`);
    els.magDrum.querySelectorAll('.mag-slot').forEach(b => {
      const k = +b.dataset.slot;
      if(!centers[k]) return;
      b.style.left = mgPctX(centers[k][0]);
      b.style.top = mgPctY(centers[k][1]);
    });
    els.magBody.dataset.angle = magShown.toFixed(1);
  }

  /* выбранный паз стоит на станции смены внизу: при повороте кольца на 180° − slot·15° его угол = 180°. */
  function targetAngle(slot){
    const base = 180 - slot * MAG_STEP;
    return base + Math.round((magRot - base) / 360) * 360;
  }

  function animateDrum(to){
    cancelAnimationFrame(magRaf);
    const from = magShown;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(reduce || Math.abs(to - from) < 0.01){
      magShown = to;
      renderMagazine();
      return;
    }
    const dur = 380, t0 = performance.now();
    const tick = now => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      magShown = from + (to - from) * e;
      mgApplyCenters();
      if(t < 1) magRaf = requestAnimationFrame(tick);
      else { magShown = to; renderMagazine(); }
    };
    magRaf = requestAnimationFrame(tick);
  }

  function updateMagSelection(){
    if(!els.magDrum) return;
    els.magDrum.querySelectorAll('.mag-slot').forEach(b => {
      const on = +b.dataset.slot === magSel;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    fillMagInfo(M.toolPlan(state));
    renderActions();
  }

  function renderMagazine(){
    if(!els.magBody || !els.magDrum) return;
    if(!Array.isArray(state.magazine)) state.magazine = Array(MAG_SLOTS).fill(null);
    while(state.magazine.length < MAG_SLOTS) state.magazine.push(null);
    if(state.magazine.length > MAG_SLOTS) state.magazine.length = MAG_SLOTS;
    if(magSel < 0 || magSel >= MAG_SLOTS) magSel = 0;
    const plan = M.toolPlan(state);
    const centers = mgCenters(magShown);
    els.magBody.innerHTML = mgBuildSvg(plan, centers);
    els.magBody.dataset.angle = magShown.toFixed(1);
    els.magDrum.innerHTML = '';
    for(let slot = 0; slot < MAG_SLOTS; slot++){
      const key = state.magazine[slot] || null;
      const info = key ? M.toolByKey(state, key, plan) : null;
      const entry = key ? plan.map.get(key) : null;
      const tno = entry ? entry.tno : null;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mag-slot' + (info ? ' occupied' : '') + (slot === magSel ? ' selected' : '') +
        (info ? ' kd-' + (info.kind || 'endmill') : '');
      b.dataset.slot = String(slot);
      b.dataset.kind = info ? (info.kind || 'endmill') : '';
      b.setAttribute('aria-pressed', slot === magSel ? 'true' : 'false');
      const label = info
        ? `Ячейка ${slot + 1}: ${info.name}${tno ? ', T' + tno : ', T не назначен'}`
        : `Ячейка ${slot + 1}: пусто`;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.style.left = mgPctX(centers[slot][0]);
      b.style.top = mgPctY(centers[slot][1]);
      b.innerHTML = `<span class="mag-num">ЯЧ. ${slot + 1}</span>` +
        (info ? `<span class="mag-t">${tno ? 'T' + tno : 'без T'}</span>` : '') +
        `<span class="mag-name">${info ? esc(info.name) : 'пусто'}</span>`;
      b.addEventListener('click', () => onSlotClick(slot));
      els.magDrum.appendChild(b);
    }
    fillMagInfo(plan);
    renderActions();
  }

  function fillMagInfo(plan){
    if(!els.magSlotLabel) return;
    els.magSlotLabel.textContent = `Ячейка ${magSel + 1}`;
    if(!els.magInfo) return;
    const key = (state.magazine && state.magazine[magSel]) || '';
    const info = key ? M.toolByKey(state, key, plan) : null;
    if(!info){ els.magInfo.textContent = 'Ячейка свободна.'; return; }
    const entry = plan.map.get(key);
    const tText = entry
      ? `T${entry.tno}${entry.manualTno ? ' (вручную)' : ' (авто)'} · ${entry.ops.map(i => 'оп. ' + (i + 1)).join(', ')}`
      : 'не используется в программе';
    const cut = info.cutLen != null ? ` · L реж. ${M.fmt(info.cutLen)}` : '';
    els.magInfo.textContent = `${info.name} — ${T.toolTypeLabel(info)} · Ø${M.fmt(info.d)}${cut} · ${tText}`;
  }

  function rotateToSlot(slot){
    slot = ((Math.round(slot) % MAG_SLOTS) + MAG_SLOTS) % MAG_SLOTS;
    const target = targetAngle(slot);
    magSel = slot;
    magRot = target;
    updateMagSelection();
    animateDrum(target);
  }

  function stepMagazine(dir){
    rotateToSlot(magSel + dir);
  }

  function onSlotClick(slot){
    slot = ((Math.round(slot) % MAG_SLOTS) + MAG_SLOTS) % MAG_SLOTS;
    if(magMoveFrom != null){ handleMoveTarget(slot); return; }
    rotateToSlot(slot);
  }

  function setMagazineSlot(slot, key){
    if(!Array.isArray(state.magazine)) state.magazine = Array(MAG_SLOTS).fill(null);
    while(state.magazine.length < MAG_SLOTS) state.magazine.push(null);
    if(key){
      for(let i = 0; i < state.magazine.length; i++) if(state.magazine[i] === key) state.magazine[i] = null;
    }
    state.magazine[slot] = key || null;
    saveLocal();
    renderAll();
  }

  function renderActions(){
    if(!els.magActions) return;
    renderDialog();
    const key = (state.magazine && state.magazine[magSel]) || null;
    const plan = M.toolPlan(state);
    const info = key ? M.toolByKey(state, key, plan) : null;
    if(magMoveFrom != null){
      const fromKey = state.magazine[magMoveFrom] || null;
      const fromInfo = fromKey ? M.toolByKey(state, fromKey, plan) : null;
      els.magActions.innerHTML = `<div class="mag-move-hint">Переставить «${esc(fromInfo ? fromInfo.name : 'инструмент')}»: выберите другую ячейку на барабане. Если она занята — поменяем инструменты местами.</div>` +
        `<button class="mini" type="button" id="magMoveCancel">Отмена</button>`;
      const c = $('magMoveCancel');
      if(c) c.addEventListener('click', () => { magMoveFrom = null; renderActions(); });
      return;
    }
    if(info){
      els.magActions.innerHTML = `<button class="mini primary" type="button" id="magEditTool">Изменить инструмент</button>` +
        `<button class="mini" type="button" id="magMoveTool">Переставить</button>`;
      $('magEditTool').addEventListener('click', openEditDialog);
      $('magMoveTool').addEventListener('click', () => { magMoveFrom = magSel; magDlg = null; renderActions(); });
    } else {
      els.magActions.innerHTML = `<button class="mini primary" type="button" id="magAddTool">Добавить инструмент</button>`;
      $('magAddTool').addEventListener('click', openAddDialog);
    }
  }

  function handleMoveTarget(dst){
    if(magMoveFrom == null) return;
    const src = magMoveFrom;
    if(dst === src){ magMoveFrom = null; renderActions(); return; }
    if(!Array.isArray(state.magazine)) return;
    const plan = M.toolPlan(state);
    const srcKey = state.magazine[src] || null;
    if(!srcKey){ magMoveFrom = null; renderActions(); return; }
    const dstKey = state.magazine[dst] || null;
    if(dstKey){
      const dstInfo = M.toolByKey(state, dstKey, plan);
      const nm = dstInfo ? dstInfo.name : 'другой инструмент';
      if(!window.confirm(`Ячейка ${dst + 1} занята инструментом «${nm}». Поменять инструменты местами?`)) return;
      state.magazine[src] = dstKey;
      state.magazine[dst] = srcKey;
    } else {
      state.magazine[dst] = srcKey;
      state.magazine[src] = null;
    }
    magMoveFrom = null;
    magSel = dst;
    magRot = targetAngle(dst);
    saveLocal();
    renderAll();
    animateDrum(magRot);
  }

  /* ---------- мини-окно «Добавить / Изменить инструмент»: тип → подтип → параметры ---------- */

  let magDlg = null;  /* { mode:'add'|'edit', step:1|2|3, group, subtype, values, orig? } */

  const DLG_FIELD_ATTRS = {
    d: ' min="0.1" step="0.5"',
    cutLen: ' min="0.1" step="1"',
    flutes: ' min="1" max="12" step="1"',
    rc: ' min="0" step="0.05"',
    pitch: ' min="0.05" step="0.05"',
    angle: ' min="20" max="160" step="1"',
    tipAngle: ' min="20" max="180" step="1"',
    tipR: ' min="0" step="0.05"',
    stickout: ' min="1" step="5"',
    holderD: ' min="0.1" step="1"',
    holderLen: ' min="0" step="5"'
  };

  function toolDefaults(tpl){
    const kindDef = T.defaultsForKind(tpl.kind, tpl.id);
    const d = Object.assign({}, tpl.defaults || {}, kindDef);
    return {
      name: '',
      d: d.d != null ? d.d : 10,
      cutLen: d.cutLen != null ? d.cutLen : 25,
      toolMat: (d.toolMat === 'hss' || d.toolMat === 'carbide') ? d.toolMat : T.defaultToolMat(tpl.id, tpl.kind),
      flutes: d.flutes != null ? d.flutes : 4,
      rc: d.rc != null ? d.rc : 0,
      pitch: d.pitch != null ? d.pitch : 1,
      angle: d.angle != null ? d.angle : 90,
      tipAngle: d.tipAngle != null ? d.tipAngle : 118,
      tipR: d.tipR != null ? d.tipR : 0,
      stickout: d.stickout != null ? d.stickout : 50,
      holderD: d.holderD != null ? d.holderD : 40,
      holderLen: d.holderLen != null ? d.holderLen : 50,
      code: ''
    };
  }

  function valuesFromInfo(info){
    const tpl = T.getToolType(info.subtype) || null;
    const base = tpl ? toolDefaults(tpl) : toolDefaults({ kind: info.kind, id: info.subtype, defaults: {} });
    return {
      name: info.name || '',
      d: info.d != null ? info.d : base.d,
      cutLen: info.cutLen != null ? info.cutLen : base.cutLen,
      toolMat: (info.toolMat === 'hss' || info.toolMat === 'carbide') ? info.toolMat : base.toolMat,
      flutes: info.flutes != null ? info.flutes : base.flutes,
      rc: info.rc != null ? info.rc : base.rc,
      pitch: info.pitch != null ? info.pitch : base.pitch,
      angle: info.angle != null ? info.angle : base.angle,
      tipAngle: info.tipAngle != null ? info.tipAngle : base.tipAngle,
      tipR: info.tipR != null ? info.tipR : base.tipR,
      stickout: info.stickout != null ? info.stickout : base.stickout,
      holderD: info.holderD != null ? info.holderD : base.holderD,
      holderLen: info.holderLen != null ? info.holderLen : base.holderLen,
      code: info.code || ''
    };
  }

  function defaultToolName(tpl, v){
    if(tpl.kind === 'tap') return `Метчик M${M.fmt(v.d)}×${M.fmt(v.pitch)}`;
    if(tpl.kind === 'threadmill') return `Резьбофреза Ø${M.fmt(v.d)}`;
    return `${tpl.label} Ø${M.fmt(v.d)}`;
  }

  function dlgFieldHtml(k, label, value, attrs){
    return `<div class="fld"><label for="dlg_${k}">${esc(label)}</label>` +
      `<input id="dlg_${k}" data-dlg="${k}" type="number" value="${esc(String(value))}"${attrs || ''}></div>`;
  }

  function captureDlg(){
    if(!magDlg || magDlg.step !== 3) return;
    const vals = Object.assign({}, magDlg.values || {});
    els.magDlgBody.querySelectorAll('[data-dlg]').forEach(inp => {
      const k = inp.dataset.dlg;
      if(k === 'name' || k === 'code' || k === 'toolMat'){ vals[k] = inp.value; return; }
      const num = parseFloat(String(inp.value).replace(',', '.'));
      if(isFinite(num)) vals[k] = num;
    });
    magDlg.values = vals;
  }

  function readDlgForm(){
    const v = {};
    els.magDlgBody.querySelectorAll('[data-dlg]').forEach(inp => {
      const k = inp.dataset.dlg;
      if(k === 'name' || k === 'code' || k === 'toolMat'){ v[k] = inp.value.trim(); return; }
      v[k] = parseFloat(String(inp.value).replace(',', '.'));
    });
    return v;
  }

  function validateDlgValues(v, tpl){
    const meta = T.KIND_META[tpl.kind] || {};
    if(!(v.d >= 0.1 && v.d <= M.MAX_COORD)) return `Ø должен быть от 0.1 до ${M.MAX_COORD} мм.`;
    if(!(v.cutLen >= 0.1 && v.cutLen <= M.MAX_COORD)) return `Длина режущей части — от 0.1 до ${M.MAX_COORD} мм.`;
    if(v.toolMat !== 'carbide' && v.toolMat !== 'hss') return 'Выберите материал инструмента.';
    if(v.flutes != null && !(v.flutes >= 1 && v.flutes <= 12)) return 'Число зубьев / пластин — от 1 до 12.';
    if(meta.rc && !(v.rc >= 0 && v.rc <= v.d / 2 + 1e-9)) return 'R скругления — от 0 до Ø/2.';
    if(meta.pitch && !(v.pitch >= 0.05 && v.pitch <= 20)) return 'Шаг резьбы — от 0.05 до 20 мм.';
    if(meta.angle && !(v.angle >= 20 && v.angle <= 160)) return 'Угол фаски — от 20 до 160°.';
    if(meta.tip){
      if(!(v.tipAngle >= 20 && v.tipAngle <= 180)) return 'Угол при вершине — от 20 до 180°.';
      if(!(v.tipR >= 0 && v.tipR <= v.d / 2 + 1e-9)) return 'Радиус при вершине — от 0 до Ø/2.';
    }
    if(!(v.stickout >= 1 && v.stickout <= M.MAX_COORD)) return 'Вылет — не меньше 1 мм.';
    if(!(v.holderD >= 0.1 && v.holderD <= M.MAX_COORD)) return 'Ø державки — от 0.1 мм.';
    if(!(v.holderLen >= 0 && v.holderLen <= M.MAX_COORD)) return 'Длина державки — от 0 мм.';
    return '';
  }

  function closeDlg(){
    magDlg = null;
    renderActions();
  }

  function openAddDialog(){
    magMoveFrom = null;
    magDlg = { mode: 'add', step: 1, group: '', subtype: '', values: null };
    renderActions();
  }

  function openEditDialog(){
    const key = (state.magazine && state.magazine[magSel]) || '';
    const info = key ? M.toolByKey(state, key, M.toolPlan(state)) : null;
    const tpl = info ? (T.getToolType(info.subtype) || T.TOOL_TYPES.find(x => x.kind === info.kind) || null) : null;
    if(!info || !tpl){ magDlg = null; renderActions(); return; }
    const values = valuesFromInfo(info);
    magMoveFrom = null;
    magDlg = {
      mode: 'edit', step: 3, group: tpl.group, subtype: tpl.id,
      values: Object.assign({}, values),
      orig: { subtype: tpl.id, values: Object.assign({}, values) }
    };
    renderActions();
  }

  function renderDialog(){
    if(!els.magDlg) return;
    if(!magDlg){ els.magDlg.classList.add('hidden'); els.magDlgBody.innerHTML = ''; return; }
    els.magDlg.classList.remove('hidden');
    const mode = magDlg.mode;
    if(magDlg.step === 1){
      els.magDlgTitle.textContent = (mode === 'edit' ? 'Сменить тип' : 'Добавить инструмент') + ` · ячейка ${magSel + 1}`;
      els.magDlgBody.innerHTML =
        `<div class="dlg-step">Шаг 1 из 3 · тип инструмента</div>` +
        `<div class="dlg-list">` + T.TOOL_GROUPS.map(g => {
          const cnt = T.TOOL_TYPES.filter(x => x.group === g.id).length;
          const word = cnt === 1 ? 'подтип' : (cnt < 5 ? 'подтипа' : 'подтипов');
          return `<button type="button" class="dlg-choice${magDlg.group === g.id ? ' active' : ''}" data-dlg-group="${esc(g.id)}">` +
            `<b>${esc(g.label)}</b><span>${cnt} ${word}</span></button>`;
        }).join('') +
        `</div>` +
        `<div class="dlg-foot"><button class="mini" type="button" data-dlg-cancel>Отмена</button></div>`;
      els.magDlgBody.querySelectorAll('[data-dlg-group]').forEach(b => b.addEventListener('click', () => {
        magDlg.group = b.dataset.dlgGroup;
        magDlg.subtype = '';
        magDlg.values = null;
        magDlg.step = 2;
        renderDialog();
      }));
    } else if(magDlg.step === 2){
      els.magDlgTitle.textContent = `${T.groupLabel(magDlg.group)} · уточните тип`;
      const subs = T.TOOL_TYPES.filter(x => x.group === magDlg.group);
      els.magDlgBody.innerHTML =
        `<div class="dlg-step">Шаг 2 из 3 · подтип инструмента</div>` +
        `<div class="dlg-list">` + subs.map(x =>
          `<button type="button" class="dlg-choice${magDlg.subtype === x.id ? ' active' : ''}" data-dlg-sub="${esc(x.id)}">` +
          `<b>${esc(x.label)}</b><span>${esc(x.material || '')}</span></button>`).join('') +
        `</div>` +
        `<div class="dlg-foot"><button class="mini" type="button" data-dlg-back>← Назад</button>` +
        `<button class="mini" type="button" data-dlg-cancel>Отмена</button></div>`;
      els.magDlgBody.querySelectorAll('[data-dlg-sub]').forEach(b => b.addEventListener('click', () => {
        const tpl = T.getToolType(b.dataset.dlgSub);
        if(!tpl) return;
        magDlg.subtype = tpl.id;
        const sameAsOrig = mode === 'edit' && magDlg.orig && magDlg.orig.subtype === tpl.id;
        magDlg.values = sameAsOrig ? Object.assign({}, magDlg.orig.values) : toolDefaults(tpl);
        magDlg.step = 3;
        renderDialog();
      }));
      const back = els.magDlgBody.querySelector('[data-dlg-back]');
      if(back) back.addEventListener('click', () => { magDlg.step = 1; magDlg.subtype = ''; magDlg.values = null; renderDialog(); });
    } else {
      const tpl = T.getToolType(magDlg.subtype);
      if(!tpl){ closeDlg(); return; }
      if(!magDlg.values) magDlg.values = toolDefaults(tpl);
      const v = magDlg.values;
      els.magDlgTitle.textContent = `${T.groupLabel(tpl.group)} · ${tpl.label} · ячейка ${magSel + 1}`;
      const fields = (tpl.fields || ['d', 'cutLen']).slice();
      if(!fields.includes('cutLen')) fields.splice(1, 0, 'cutLen');
      const advKeys = ['stickout', 'holderD', 'holderLen'];
      const basic = fields.filter(k => !advKeys.includes(k));
      const defName = defaultToolName(tpl, v);
      els.magDlgBody.innerHTML =
        `<div class="dlg-step">Шаг 3 из 3 · параметры · ${esc(T.groupLabel(tpl.group))} · ${esc(tpl.label)}</div>` +
        `<div class="fld dlg-name"><label for="dlg_name">Название</label>` +
        `<input id="dlg_name" data-dlg="name" type="text" maxlength="60" value="${esc(v.name || '')}" placeholder="${esc(defName)}"></div>` +
        `<div class="grid2 dlg-grid">` +
        `<div class="fld"><label for="dlg_toolMat">Материал инструмента</label><select id="dlg_toolMat" data-dlg="toolMat">` +
        `<option value="carbide"${v.toolMat !== 'hss' ? ' selected' : ''}>Твёрдый сплав</option>` +
        `<option value="hss"${v.toolMat === 'hss' ? ' selected' : ''}>Быстрорежущая сталь</option></select></div>` +
        basic.map(k => dlgFieldHtml(k, T.fieldLabel(tpl, k), v[k], DLG_FIELD_ATTRS[k])).join('') + `</div>` +
        `<details class="adv-params"><summary>Вылет и державка</summary><div class="grid2 dlg-grid">` +
        advKeys.map(k => dlgFieldHtml(k, T.fieldLabel(tpl, k), v[k], DLG_FIELD_ATTRS[k])).join('') +
        `<div class="fld"><label for="dlg_code">Код / артикул</label><input id="dlg_code" data-dlg="code" type="text" maxlength="60" value="${esc(v.code || '')}"></div>` +
        `</div></details>` +
        `<div id="dlgMsg" class="dlg-msg" role="status"></div>` +
        `<div class="dlg-foot">` +
        `<button class="mini" type="button" data-dlg-back>← Назад</button>` +
        (mode === 'edit' ? `<button class="mini danger" type="button" data-dlg-remove title="Убрать инструмент из ячейки; в библиотеке он останется">Удалить из ячейки</button>` : '') +
        `<button class="mini primary" type="button" data-dlg-save>${mode === 'edit' ? 'Сохранить' : 'Добавить в ячейку ' + (magSel + 1)}</button>` +
        `<button class="mini" type="button" data-dlg-cancel>Отмена</button></div>`;
      const back = els.magDlgBody.querySelector('[data-dlg-back]');
      if(back) back.addEventListener('click', () => { captureDlg(); magDlg.step = 2; renderDialog(); });
      els.magDlgBody.querySelector('[data-dlg-save]').addEventListener('click', saveDialog);
      const rem = els.magDlgBody.querySelector('[data-dlg-remove]');
      if(rem) rem.addEventListener('click', () => {
        magDlg = null;
        renderActions();
        setMagazineSlot(magSel, null);
      });
    }
    const cancel = els.magDlgBody.querySelector('[data-dlg-cancel]');
    if(cancel) cancel.addEventListener('click', closeDlg);
  }

  function saveDialog(){
    if(!magDlg) return;
    const tpl = T.getToolType(magDlg.subtype);
    if(!tpl) return;
    const v = readDlgForm();
    const err = validateDlgValues(v, tpl);
    const msg = t => { const el = $('dlgMsg'); if(el) el.textContent = t; };
    if(err){ msg(err); return; }
    const meta = T.KIND_META[tpl.kind] || {};
    let u = null;
    if(magDlg.mode === 'edit'){
      const key = (state.magazine && state.magazine[magSel]) || '';
      if(key.startsWith('lib:')){
        const id = key.slice(4);
        u = (state.tools || []).find(t => t.id === id) || null;
      }
      if(!u){
        const info = key ? M.toolByKey(state, key, M.toolPlan(state)) : null;
        if(!info){ msg('Инструмент не найден.'); return; }
        const nid = L.copyToolToLibrary(state, info);
        u = (state.tools || []).find(t => t.id === nid) || null;
      }
      if(!u){ msg('Не удалось сохранить инструмент.'); return; }
      if(u.kind !== tpl.kind) L.changeUserToolKind(state, u, tpl.kind);
    } else {
      state.tools = state.tools || [];
      u = { id: L.nextOwnToolId(state) };
      state.tools.push(u);
    }
    u.kind = tpl.kind;
    u.subtype = tpl.id;
    u.name = (v.name || defaultToolName(tpl, v)).slice(0, 60);
    const def = T.defaultsForKind(tpl.kind, tpl.id);
    u.d = v.d;
    u.cutLen = v.cutLen;
    u.toolMat = v.toolMat === 'hss' ? 'hss' : 'carbide';
    u.flutes = Math.round(isFinite(v.flutes) ? v.flutes : (def.flutes || 1));
    u.stickout = v.stickout;
    u.holderD = v.holderD;
    u.holderLen = v.holderLen;
    delete u.rc; delete u.pitch; delete u.angle; delete u.tipAngle; delete u.tipR;
    if(meta.rc) u.rc = v.rc;
    if(meta.pitch) u.pitch = v.pitch;
    if(meta.angle) u.angle = v.angle;
    if(meta.tip){ u.tipAngle = v.tipAngle; u.tipR = v.tipR; }
    if(v.code) u.code = v.code.slice(0, 60); else delete u.code;
    state.magazine[magSel] = 'lib:' + u.id;
    magDlg = null;
    saveLocal();
    renderAll();
  }

  /* ---------- инициализация и обработчики ---------- */

  els.magPrev.addEventListener('click', () => stepMagazine(-1));
  els.magNext.addEventListener('click', () => stepMagazine(1));
  els.magDlgClose.addEventListener('click', closeDlg);
  els.magDlg.addEventListener('click', e => {
    if(e.target === els.magDlg) closeDlg();
  });

  window.addEventListener('keydown', e => {
    if(e.key === 'Escape' && (magDlg || magMoveFrom != null)){
      magDlg = null;
      magMoveFrom = null;
      renderActions();
      return;
    }
    if(magDlg) return;
    if(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if(t && t.closest && t.closest('input, select, textarea')) return;
    if(e.key === 'ArrowLeft'){ e.preventDefault(); stepMagazine(-1); }
    else if(e.key === 'ArrowRight'){ e.preventDefault(); stepMagazine(1); }
  });

  window.addEventListener('pageshow', e => {
    if(!e.persisted) return;
    state = loadState();
    magDlg = null;
    magMoveFrom = null;
    renderAll();
  });
  window.addEventListener('storage', e => {
    if(e.key !== KEY) return;
    state = loadState();
    magDlg = null;
    magMoveFrom = null;
    renderAll();
  });

  state = loadState();
  renderAll();
})();
