/* Зажим: геометрия тисков, проверки столкновений с губками/платформой и схема стола. */
(() => {
  'use strict';

  const fmt = (v, n) => {
    if(!isFinite(v)) return '0';
    const r = Math.round(v * Math.pow(10, n)) / Math.pow(10, n);
    return (Object.is(r, -0) ? 0 : r).toFixed(n);
  };
  const distBox = (p, bx) => Math.hypot(
    Math.max(bx.x0 - p.x, 0, p.x - bx.x1),
    Math.max(bx.y0 - p.y, 0, p.y - bx.y1)
  );

  function qrot(v){ return ((Math.round(Number(v) / 90) % 4) + 4) % 4; }
  function rotXYZ(x, y, z, rot){
    const RX = qrot(rot && rot.x), RY = qrot(rot && rot.y), RZ = qrot(rot && rot.z);
    const C = [1, 0, -1, 0], S = [0, 1, 0, -1];
    let nx = x, ny = y * C[RX] - z * S[RX], nz = y * S[RX] + z * C[RX];
    x = nx; y = ny; z = nz;
    nx = x * C[RY] + z * S[RY]; nz = -x * S[RY] + z * C[RY];
    x = nx; y = ny; z = nz;
    nx = x * C[RZ] - y * S[RZ]; ny = x * S[RZ] + y * C[RZ];
    return { x: nx, y: ny, z: nz };
  }
  /* Габариты заготовки в станке после поворота в тисках (вокруг центра). */
  function orientedBounds(g, rot){
    const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2, cz = (g.z0 + g.z1) / 2;
    const pts = [];
    for(const x of [g.x0, g.x1]) for(const y of [g.y0, g.y1]) for(const z of [g.z0, g.z1]){
      const p = rotXYZ(x - cx, y - cy, z - cz, rot);
      pts.push({ x: p.x + cx, y: p.y + cy, z: p.z + cz });
    }
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), zs = pts.map(p => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z0: Math.min(...zs), z1: Math.max(...zs), cx, cy, cz, rot };
  }

  /* Патрон: корпус-цилиндр на столе, 3 кулачка через 120° вокруг заготовки. */
  function chuckGeometry(c, g){
    const dia = Math.max(20, Number(c && c.dia) || 160);
    const R = dia / 2;
    const H = Math.max(1, Number(c && c.height) || 65);
    const jawH = Math.max(0, Number(c && c.jawH) || 35);
    const jawW = Math.max(1, Number(c && c.jawW) || 22);
    const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2;
    const z1 = g.z0, z0 = z1 - H, jawTop = Math.min(g.z1, z1 + jawH);
    const innerR = Math.max(4, Math.min(R * 0.45, Math.max(4, R - jawW)));
    const outerR = Math.max(innerR + 4, R * 0.84);
    const jaws = [];
    for(let k = 0; k < 3; k++){
      const a = (k * 120 + 90) * Math.PI / 180;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pts = [[innerR, -jawW / 2], [outerR, -jawW / 2], [outerR, jawW / 2], [innerR, jawW / 2]]
        .map(([r, t]) => ({ x: cx + r * ca - t * sa, y: cy + r * sa + t * ca }));
      jaws.push({ points: pts, angle: a });
    }
    const numOr = (v, d) => Number.isFinite(Number(v)) ? Number(v) : d;
    return { cx, cy, R, dia, height: H, jawH, jawW, z0, z1, jawTop, innerR, outerR, jaws, posX: numOr(c && c.posX, 350), posY: numOr(c && c.posY, 200) };
  }

  /* orientation 'x' — зажим вдоль X (губки слева/справа, длиной вдоль Y);
     orientation 'y' — зажим вдоль Y (губки сверху/снизу, длиной вдоль X);
     gap — расстояние от верха платформы до низа детали. */
  function viseGeometry(v, g){
    const jawW = Math.max(1, Number(v.jawW) || 50);
    const jawL = Math.max(1, Number(v.jawL) || 155);
    const jawH = Math.max(1, Number(v.jawH) || 55);
    const platformH = Math.max(0, Number(v.platformH) || 10);
    const gap = Math.max(0, Number(v.gap) || 0);
    const gb = orientedBounds(g, v.rot);
    const platformTop = gb.z0 - gap;
    const platformBottom = platformTop - platformH;
    const jawTop = platformTop + jawH;
    const cx = (gb.x0 + gb.x1) / 2, cy = (gb.y0 + gb.y1) / 2;
    const jaws = [];
    let platform;
    if(v.orientation === 'y'){
      const jx0 = cx - jawL / 2, jx1 = cx + jawL / 2;
      jaws.push({ name: 'верхняя', x0: jx0, x1: jx1, y0: gb.y0 - jawW, y1: gb.y0, z0: platformTop, z1: jawTop });
      jaws.push({ name: 'нижняя', x0: jx0, x1: jx1, y0: gb.y1, y1: gb.y1 + jawW, z0: platformTop, z1: jawTop });
      platform = { x0: jx0, x1: jx1, y0: gb.y0 - jawW, y1: gb.y1 + jawW, z0: platformBottom, z1: platformTop };
    } else {
      const jy0 = cy - jawL / 2, jy1 = cy + jawL / 2;
      jaws.push({ name: 'левая', x0: gb.x0 - jawW, x1: gb.x0, y0: jy0, y1: jy1, z0: platformTop, z1: jawTop });
      jaws.push({ name: 'правая', x0: gb.x1, x1: gb.x1 + jawW, y0: jy0, y1: jy1, z0: platformTop, z1: jawTop });
      platform = { x0: gb.x0 - jawW, x1: gb.x1 + jawW, y0: jy0, y1: jy1, z0: platformBottom, z1: platformTop };
    }
    return { jaws, platform, platformTop, platformBottom, jawTop, gap, stock: gb, center: { x: cx, y: cy, z: gb.cz } };
  }

  /* Эффективные параметры тисков: подкладки под заготовкой поднимают её над платформой. */
  function viseEffective(fx){
    const v = fx && fx.vise ? fx.vise : {};
    const onPar = !fx || fx.onParallels !== false;
    const parallels = onPar && fx && Array.isArray(fx.parallels) ? fx.parallels : [];
    const padH = onPar && parallels.length ? Math.max(0, Number(fx.parallelH) || 0) : 0;
    return { v: Object.assign({}, v, { gap: Math.max(0, Number(v.gap) || 0, padH) }), parallels, padH };
  }

  function fixtureInfo(state, g, clearance, breakthroughMax){
    const fx = state.fixture || { onParallels: true, parallelH: 10, parallels: [], clamps: [] };
    const type = fx.type === 'vise' ? 'vise' : (fx.type === 'chuck' ? 'chuck' : 'clamps');
    const onPar = fx.onParallels !== false;
    let parallelH, tableZ, clamps, parallels, vise = null, chuck = null;
    if(type === 'vise' && fx.vise){
      const ve = viseEffective(fx);
      vise = viseGeometry(ve.v, g);
      clamps = Array.isArray(fx.clamps) ? fx.clamps : [];
      parallels = ve.parallels; parallelH = ve.padH;
      tableZ = vise.platformTop;
    } else if(type === 'chuck' && fx.chuck){
      chuck = chuckGeometry(fx.chuck, g);
      clamps = Array.isArray(fx.clamps) ? fx.clamps : [];
      parallels = onPar && Array.isArray(fx.parallels) ? fx.parallels : [];
      parallelH = 0;
      tableZ = chuck.z1;
    } else {
      /* высота подкладок не важна для проверки зон; для стола/перебега достаточно ≥1.5 мм при наличии подкладок */
      parallelH = onPar ? Math.max(Math.max(0, Number(fx.parallelH) || 0), 1.5) : 0;
      tableZ = g.z0 - parallelH;
      clamps = Array.isArray(fx.clamps) ? fx.clamps : [];
      parallels = onPar && Array.isArray(fx.parallels) ? fx.parallels : [];
    }
    let top = Math.max(g.z1, g.zMax != null ? g.zMax : g.z1, vise ? vise.stock.z1 : -Infinity, chuck ? chuck.jawTop : -Infinity);
    clamps.forEach(c => { if(c.zTop > top) top = c.zTop; });
    if(vise && vise.jawTop > top) top = vise.jawTop;
    if(chuck && chuck.jawTop > top) top = chuck.jawTop;
    const safeZ = r3(top + clearance);
    const available = vise ? Math.max(0, vise.gap - 0.5) : (chuck ? 0 : (onPar ? Math.max(0, g.z0 - tableZ - 0.5) : 0));
    const breakthrough = Math.min(breakthroughMax, available);
    return { type, tableZ, clamps, parallels, vise, chuck, safeZ, breakthrough, onParallels: onPar, parallelH };
  }

  function testViseSegment(fi, a, b, toolR, toolD){
    if(!fi.vise) return null;
    const v = fi.vise;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.min(200, Math.ceil(len / 0.5)));
    for(let k = 0; k <= steps; k++){
      const t = k / steps;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
      if(p.z >= v.jawTop - 0.01) continue;
      for(const j of v.jaws){
        if(distBox(p, j) < Math.max(0, toolR - 0.02)){
          return `инструмент Ø${fmt(toolD, 2)} задевает губку тисков (${j.name}) — поднимите деталь выше губок, разведите тиски или уменьшите заход в стороны`;
        }
      }
    }
    return null;
  }

  function holderViseHits(fi, p, hb, holderR, stick, reported){
    const out = [];
    if(!fi.vise) return out;
    const v = fi.vise;
    if(hb < v.jawTop - 0.01){
      v.jaws.forEach((j, ji) => {
        const key = 'j' + ji;
        if(reported.has(key)) return;
        if(distBox(p, j) < Math.max(0, holderR - 0.02)){
          reported.add(key);
          out.push(`державка/цанга Ø${fmt(holderR * 2)} задевает губку тисков (${j.name}) — увеличьте вылет инструмента (${fmt(stick)} мм) или поднимите деталь выше губок`);
        }
      });
    }
    if(hb < v.platformTop - 0.01 && !reported.has('platform') && distBox(p, v.platform) < Math.max(0, holderR - 0.02)){
      reported.add('platform');
      out.push(`державка/цанга Ø${fmt(holderR * 2)} задевает платформу тисков — увеличьте вылет инструмента (${fmt(stick)} мм)`);
    }
    return out;
  }


  function renderFixture(state){
    const card = document.getElementById('cardFixture');
    if(!card) return;
    const fx = state && state.fixture ? state.fixture : { type: 'clamps', vise: { orientation: 'x', gap: 0 } };
    const type = fx.type === 'vise' ? 'vise' : (fx.type === 'chuck' ? 'chuck' : 'clamps');
    card.querySelectorAll('[data-fixture]').forEach(b => {
      const on = b.dataset.fixture === type;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const wrapVise = document.getElementById('fixtureVise');
    const wrapChuck = document.getElementById('fixtureChuck');
    const wrapClamps = document.getElementById('fixtureClamps');
    if(wrapVise) wrapVise.classList.toggle('hidden', type !== 'vise');
    if(wrapChuck) wrapChuck.classList.toggle('hidden', type !== 'chuck');
    if(wrapClamps) wrapClamps.classList.toggle('hidden', type !== 'clamps');
    const v = fx.vise || {};
    const gapInput = document.getElementById('viseGap');
    if(gapInput && document.activeElement !== gapInput) gapInput.value = v.gap != null ? v.gap : 0;
    const rot = document.getElementById('viseRotate');
    if(rot) rot.textContent = '⟳ Повернуть тиски: зажим вдоль ' + (v.orientation === 'y' ? 'Y' : 'X');
    const pv = document.getElementById('visePreview');
    if(pv) pv.innerHTML = type === 'vise' ? visePreviewSvg(state) : '';
  }

  const r3 = v => Math.round(v * 1000) / 1000;

  function visePreviewSvg(state){
    const M = window.ZagModel;
    const v = state && state.fixture && state.fixture.vise ? state.fixture.vise : { orientation: 'x', gap: 0, jawW: 50, jawL: 155 };
    const TX = Math.max(100, Number(v.tableX) || 700);
    const TY = Math.max(100, Number(v.tableY) || 400);
    const jawW = Math.max(1, Number(v.jawW) || 50);
    const jawL = Math.max(1, Number(v.jawL) || 155);
    const gap = Math.max(0, Number(v.gap) || 0);
    let stockW = 40, stockH = 40, hasStock = false;
    if(state && state.stock){
      try{ const g = M.geom(state); const ob = orientedBounds(g, v.rot); stockW = Math.max(1, ob.x1 - ob.x0); stockH = Math.max(1, ob.y1 - ob.y0); hasStock = true; }catch(_){}
    }
    const tx = 16, ty = 16;
    const numOr = (z, d) => Number.isFinite(Number(z)) ? Number(z) : d;
    const offX = Math.max(0, Math.min(TX, numOr(v.offsetX, 50)));
    const offY = Math.max(0, Math.min(TY, numOr(v.offsetY, 50)));
    const left = tx + offX, bottom = ty + TY - offY;
    const parts = [];
    parts.push(`<rect x="${tx}" y="${ty}" width="${TX}" height="${TY}" rx="8" fill="#0b1030" stroke="#4c3f9e" stroke-width="2"/>`);
    const platformFill = 'fill="#171b47" stroke="#6d5bd0" stroke-width="1.5"';
    const jawFill = 'fill="#2a2f66" stroke="#a79bff" stroke-width="2"';
    const stockFill = 'fill="rgba(96,165,250,.32)" stroke="#60a5fa" stroke-width="2"';
    if(v.orientation === 'y'){
      const pw = jawL, ph = jawW * 2 + stockH;
      const jx = left, jyTop = bottom - ph, jyBot = bottom;
      parts.push(`<rect x="${jx}" y="${jyTop}" width="${pw}" height="${ph}" rx="3" ${platformFill}/>`);
      parts.push(`<rect x="${jx}" y="${jyTop}" width="${pw}" height="${jawW}" rx="3" ${jawFill}/>`);
      parts.push(`<rect x="${jx}" y="${(jyBot - jawW).toFixed(1)}" width="${pw}" height="${jawW}" rx="3" ${jawFill}/>`);
      if(hasStock) parts.push(`<rect x="${(jx + pw / 2 - stockW / 2).toFixed(1)}" y="${(jyTop + jawW + stockH / 2 - stockH / 2).toFixed(1)}" width="${stockW}" height="${stockH}" rx="2" ${stockFill}/>`);
      parts.push(`<text x="${jx + 4}" y="${Math.max(ty + 12, jyTop - 5)}" font-size="11" fill="#c4b5fd">зажим вдоль Y · губки ${jawL} мм</text>`);
    } else {
      const pw = jawW * 2 + stockW, ph = jawL;
      const jx0 = left, jy0 = bottom - ph;
      const jx1 = jx0 + jawW, sx1 = jx1 + stockW;
      parts.push(`<rect x="${jx0}" y="${jy0}" width="${pw}" height="${ph}" rx="3" ${platformFill}/>`);
      parts.push(`<rect x="${jx0}" y="${jy0}" width="${jawW}" height="${ph}" rx="3" ${jawFill}/>`);
      parts.push(`<rect x="${sx1.toFixed(1)}" y="${jy0}" width="${jawW}" height="${ph}" rx="3" ${jawFill}/>`);
      if(hasStock) parts.push(`<rect x="${jx1}" y="${(jy0 + ph / 2 - stockH / 2).toFixed(1)}" width="${stockW}" height="${stockH}" rx="2" ${stockFill}/>`);
      parts.push(`<text x="${jx0 + 4}" y="${Math.max(ty + 12, jy0 - 5)}" font-size="11" fill="#c4b5fd">зажим вдоль X · губки ${jawL} мм</text>`);
    }
    parts.push(`<text x="${tx + TX / 2}" y="${ty + TY - 10}" text-anchor="middle" font-size="12" fill="#7f92bd">Стол ${TX} × ${TY} мм (X × Y) · зазор под деталью ${M.fmt(gap)} мм${hasStock ? '' : ' · заготовка не создана'}</text>`);
    const axX = tx + TX - 52, axY = ty + TY - 26;
    parts.push(`<g font-size="10" font-weight="700"><line x1="${axX}" y1="${axY}" x2="${axX + 28}" y2="${axY}" stroke="#fb7185" stroke-width="2"/><text x="${axX + 33}" y="${axY + 4}" fill="#fb7185">X</text><line x1="${axX}" y1="${axY}" x2="${axX}" y2="${axY - 28}" stroke="#4ade80" stroke-width="2"/><text x="${axX - 4}" y="${axY - 34}" fill="#4ade80">Y</text></g>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TX + 32} ${TY + 32}" role="img" aria-label="Схема стола и тисков">${parts.join('')}</svg>`;
  }

  window.ZagFixture = { viseGeometry, chuckGeometry, viseEffective, fixtureInfo, testViseSegment, holderViseHits, visePreviewSvg, renderFixture, orientedBounds, rotXYZ, qrot };
})();
