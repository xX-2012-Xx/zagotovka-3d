/* Интерфейс шага «Зажим»: тиски, поворот заготовки по X/Y/Z, прижимы и рисование прижимов. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const F = window.ZagFixture;
  const $ = id => document.getElementById(id);
  const round1 = v => Math.round(v * 10) / 10;

  function create(hooks){
    const els = {
      card: $('cardFixture'), viewTop: $('viewTop'), ctop: $('ctop'),
      fixtureVise: $('fixtureVise'), fixtureChuck: $('fixtureChuck'), fixtureClamps: $('fixtureClamps'),
      parallels: $('parallels'), addParallel: $('addParallel'),
      clamps: $('clamps'), addClamp: $('addClamp'), drawClamp: $('drawClamp'), visePads: $('visePads'),
      clampDrawH: $('clampDrawH'), drawHint: $('drawClampHint'), drawBox: $('clampDrawBox'),
      onParallels: $('onParallels'), parallelH: $('parallelH'),
      viseGap: $('viseGap'), viseRotate: $('viseRotate'), stockRotBlock: $('stockRotBlock'),
      rotInfo: $('stockRotInfo'), viseInfo: $('viseInfo'), chuckInfo: $('chuckInfo')
    };
    let drawing = false;
    let drag = null;

    function state(){ return hooks.getState(); }
    function geom(){ const s = state(); return s && s.stock ? M.geom(s) : null; }

    function ensureVise(){
      const s = state();
      if(!s) return null;
      if(!s.fixture) s.fixture = { type: 'clamps', onParallels: true, parallelH: 10, parallels: [], clamps: [], vise: { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, rot: { x: 0, y: 0, z: 0 } } };
      if(!s.fixture.vise) s.fixture.vise = { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, rot: { x: 0, y: 0, z: 0 } };
      if(!s.fixture.vise.rot) s.fixture.vise.rot = { x: 0, y: 0, z: 0 };
      return s.fixture.vise;
    }
    function ensureChuck(){
      const s = state();
      if(!s) return null;
      if(!s.fixture) s.fixture = { type: 'clamps', onParallels: true, parallelH: 10, parallels: [], clamps: [], vise: { orientation: 'x', gap: 0, jawW: 50, jawL: 155, jawH: 55, platformH: 10, tableX: 700, tableY: 400, offsetX: 50, offsetY: 50, rot: { x: 0, y: 0, z: 0 } } };
      if(!s.fixture.chuck) s.fixture.chuck = { dia: 160, height: 65, jawH: 35, jawW: 22, posX: 350, posY: 200 };
      return s.fixture.chuck;
    }

    function renderParallels(){
      if(!els.parallels) return;
      const s = state();
      if(!s) return;
      els.parallels.innerHTML = '';
      if(!Array.isArray(s.fixture.parallels)) s.fixture.parallels = [];
      const disabled = !(s.fixture && s.fixture.onParallels !== false);
      if(els.addParallel) els.addParallel.disabled = disabled;
      const parallels = s.fixture.parallels;
      if(!parallels.length){
        const d = document.createElement('div');
        d.className = 'clamp-empty';
        d.textContent = disabled ? 'Подкладки отключены.' : 'Подкладки не заданы — проверка по зонам не выполняется.';
        els.parallels.appendChild(d);
        return;
      }
      const labels = { x: 'X', y: 'Y', w: 'Шир.', d: 'Глуб.' };
      parallels.forEach((p, i) => {
        const row = document.createElement('div');
        row.className = 'clamp-row';
        row.dataset.i = i;
        row.innerHTML = ['x', 'y', 'w', 'd'].map(k =>
          `<div class="fld"><label>${labels[k]}</label><input data-pk="${k}" type="number" step="1" value="${p[k]}" aria-label="${labels[k]} подкладки ${i + 1}"${disabled ? ' disabled' : ''}></div>`
        ).join('') + `<button class="icon-btn" data-pdel title="Удалить подкладку" aria-label="Удалить подкладку ${i + 1}"${disabled ? ' disabled' : ''}>✕</button>`;
        row.querySelector('[data-pdel]').addEventListener('click', () => {
          state().fixture.parallels.splice(i, 1);
          renderParallels();
          hooks.refresh();
        });
        row.querySelectorAll('input').forEach(inp => {
          const k = inp.dataset.pk;
          inp.addEventListener('input', () => {
            const v = parseFloat(inp.value.replace(',', '.'));
            const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : true);
            if(ok) p[k] = v;
            hooks.refresh();
          });
          inp.addEventListener('blur', () => {
            const v = parseFloat(inp.value.replace(',', '.'));
            const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : true);
            if(!ok) inp.value = p[k];
          });
        });
        els.parallels.appendChild(row);
      });
    }

    function renderClamps(){
      if(!els.clamps) return;
      const s = state();
      if(!s) return;
      els.clamps.innerHTML = '';
      const clamps = s.fixture.clamps;
      if(!clamps.length){
        const d = document.createElement('div');
        d.className = 'clamp-empty';
        d.textContent = 'Прижимов и зон оснастки нет.';
        els.clamps.appendChild(d);
        return;
      }
      const g = geom();
      const top = g ? g.z1 : 0;
      const labels = { x: 'X', y: 'Y', w: 'Шир.', d: 'Глуб.', h: 'Выс. над заг.', zTop: 'Z верха' };
      clamps.forEach((c, i) => {
        const row = document.createElement('div');
        row.className = 'clamp-row';
        row.dataset.i = i;
        const vals = { x: c.x, y: c.y, w: c.w, d: c.d, h: round1(c.zTop - top), zTop: c.zTop };
        row.innerHTML = ['x', 'y', 'w', 'd', 'h', 'zTop'].map(k =>
          `<div class="fld"><label>${labels[k]}</label><input data-ck="${k}" type="number" step="1" value="${vals[k]}" aria-label="${labels[k]} прижима ${i + 1}"></div>`
        ).join('') + `<button class="icon-btn" data-cdel title="Удалить прижим" aria-label="Удалить прижим ${i + 1}">✕</button>`;
        row.querySelector('[data-cdel]').addEventListener('click', () => {
          state().fixture.clamps.splice(i, 1);
          renderClamps();
          hooks.refresh();
        });
        row.querySelectorAll('input').forEach(inp => {
          const k = inp.dataset.ck;
          inp.addEventListener('input', () => {
            const v = parseFloat(inp.value.replace(',', '.'));
            const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : (k === 'h' ? v >= 0 : true));
            if(!ok) return;
            if(k === 'h'){
              c.zTop = round1(top + v);
              const zEl = row.querySelector('[data-ck="zTop"]');
              if(zEl) zEl.value = c.zTop;
            } else {
              c[k] = v;
              if(k === 'zTop'){
                const hEl = row.querySelector('[data-ck="h"]');
                if(hEl) hEl.value = round1(v - top);
              }
            }
            hooks.refresh();
          });
          inp.addEventListener('blur', () => {
            const v = parseFloat(inp.value.replace(',', '.'));
            const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : (k === 'h' ? v >= 0 : true));
            if(!ok) inp.value = k === 'h' ? round1(c.zTop - top) : c[k];
          });
        });
        els.clamps.appendChild(row);
      });
    }

    function padHeight(s){
      return s.fixture.onParallels !== false && Array.isArray(s.fixture.parallels) && s.fixture.parallels.length
        ? Math.max(0, Number(s.fixture.parallelH) || 0) : 0;
    }
    function renderVisePads(){
      if(!els.visePads) return;
      const s = state();
      if(!s) return;
      els.visePads.innerHTML = '';
      const pads = s.fixture.onParallels !== false && Array.isArray(s.fixture.parallels) ? s.fixture.parallels : [];
      if(!pads.length){
        const d = document.createElement('div');
        d.className = 'clamp-empty';
        d.textContent = 'Подкладок нет — заготовка лежит на платформе или поднята на зазор «От верха платформы до низа детали».';
        els.visePads.appendChild(d);
        return;
      }
      const hVal = Math.max(0, Number(s.fixture.parallelH) || 0);
      const labels = { x: 'X', y: 'Y', w: 'Шир.', d: 'Глуб.', h: 'Высота' };
      pads.forEach((p, i) => {
        const row = document.createElement('div');
        row.className = 'clamp-row';
        row.dataset.i = i;
        const vals = { x: p.x, y: p.y, w: p.w, d: p.d, h: hVal };
        row.innerHTML = ['x', 'y', 'w', 'd', 'h'].map(k =>
          `<div class="fld"><label>${labels[k]}</label><input data-pk="${k}" type="number" step="1" value="${vals[k]}" aria-label="${labels[k]} подкладки ${i + 1}"></div>`
        ).join('') + `<button class="icon-btn" data-pdel title="Удалить подкладку" aria-label="Удалить подкладку ${i + 1}">✕</button>`;
        row.querySelector('[data-pdel]').addEventListener('click', () => {
          const st = state();
          st.fixture.parallels.splice(i, 1);
          if(!st.fixture.parallels.length){
            st.fixture.parallelH = 0;
            if(st.fixture.vise) st.fixture.vise.gap = 0;
          }
          renderVisePads();
          hooks.refresh();
        });
        row.querySelectorAll('input').forEach(inp => {
          const k = inp.dataset.pk;
          inp.addEventListener('input', () => {
            const v = parseFloat(inp.value.replace(',', '.'));
            const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : (k === 'h' ? v >= 0 : true));
            if(!ok) return;
            const st = state();
            if(k === 'h'){
              const hh = Math.max(0, v);
              st.fixture.parallelH = hh;
              if(st.fixture.vise) st.fixture.vise.gap = hh;
              const drawH = $('clampDrawH');
              if(drawH) drawH.value = hh;
              els.visePads.querySelectorAll('input[data-pk="h"]').forEach(el => { if(el !== inp) el.value = hh; });
            } else {
              p[k] = v;
            }
            hooks.refresh();
          });
          inp.addEventListener('blur', () => {
            const v = parseFloat(inp.value.replace(',', '.'));
            const ok = isFinite(v) && Math.abs(v) <= M.MAX_COORD && ((k === 'w' || k === 'd') ? v > 0.1 : (k === 'h' ? v >= 0 : true));
            if(!ok) inp.value = k === 'h' ? Math.max(0, Number(state().fixture.parallelH) || 0) : p[k];
          });
        });
        els.visePads.appendChild(row);
      });
    }

    function renderInfo(){
      const s = state();
      if(!s || !els.viseInfo) return;
      const v = s.fixture && s.fixture.vise;
      const g = geom();
      const clear = window.ZagCam && window.ZagCam.MACHINE ? window.ZagCam.MACHINE.clearance : 20;
      if(els.chuckInfo){
        if(s.fixture.type === 'chuck' && s.fixture.chuck && g){
          const chk = F.chuckGeometry(s.fixture.chuck, g);
          const top = Math.max(g.z1, g.zMax != null ? g.zMax : g.z1, chk.jawTop);
          const above = top - chk.jawTop;
          const parts = [];
          parts.push(`<div class="fixture-line"><b>Патрон:</b> Ø${M.fmt(chk.dia)} × H${M.fmt(chk.height)} мм · кулачки 3 × ${M.fmt(chk.jawH)} мм</div>`);
          parts.push(`<div class="fixture-line"><b>Положение на столе:</b> центр X ${M.fmt(chk.posX)} мм от левого края · Y ${M.fmt(chk.posY)} мм от ближнего края</div>`);
          parts.push(`<div class="fixture-line"><b>${above >= 0 ? 'Вылет заготовки над кулачками' : 'Заготовка ниже кулачков'}:</b> ${M.fmt(Math.abs(above))} мм <span class="tool-meta">(верх заготовки Z ${M.fmt(top)} · верх кулачков Z ${M.fmt(chk.jawTop)})</span></div>`);
          parts.push(`<div class="fixture-line"><b>Безопасная высота Z:</b> ${M.fmt(LimSafe(top, chk.jawTop, s, clear))} мм <span class="tool-meta">(верх кулачков/заготовки/прижимов + ${M.fmt(clear)})</span></div>`);
          els.chuckInfo.innerHTML = parts.join('');
        } else els.chuckInfo.innerHTML = '';
      }
      if(s.fixture.type !== 'vise' || !v || !g){ els.viseInfo.innerHTML = ''; return; }
      const ve = F.viseEffective(s.fixture);
      const vis = F.viseGeometry(ve.v, g);
      const pads = ve.parallels;
      const top = Math.max(g.z1, g.zMax != null ? g.zMax : g.z1, vis.stock.z1);
      const above = top - vis.jawTop;
      const clamps = Array.isArray(s.fixture.clamps) ? s.fixture.clamps : [];
      const maxClamp = clamps.reduce((m, c) => Math.max(m, c.zTop), -Infinity);
      const safe = Math.max(top, vis.jawTop, isFinite(maxClamp) ? maxClamp : -Infinity) + clear;
      const parts = [];
      parts.push(`<div class="fixture-line"><b>${above >= 0 ? 'Вылет заготовки над тисками' : 'Заготовка ниже губок'}:</b> ${M.fmt(Math.abs(above))} мм <span class="tool-meta">(верх заготовки Z ${M.fmt(top)} · верх губок Z ${M.fmt(vis.jawTop)})</span></div>`);
      parts.push(`<div class="fixture-line"><b>Безопасная высота Z:</b> ${M.fmt(safe)} мм <span class="tool-meta">(верх губок/заготовки/прижимов + ${M.fmt(clear)})</span></div>`);
      if(pads.length) parts.push(`<div class="fixture-line"><b>Подкладки:</b> ${pads.length} · высота ${M.fmt(ve.padH)} мм — поднимают заготовку над платформой</div>`);
      if(clamps.length) parts.push(`<div class="fixture-line"><b>Прижимов сверху:</b> ${clamps.length} · верхний Z ${M.fmt(maxClamp)}</div>`);
      els.viseInfo.innerHTML = parts.join('');
    }
    function LimSafe(top, jawTop, s, clear){
      const clamps = Array.isArray(s.fixture.clamps) ? s.fixture.clamps : [];
      const maxClamp = clamps.reduce((m, c) => Math.max(m, c.zTop), -Infinity);
      return Math.max(top, jawTop, isFinite(maxClamp) ? maxClamp : -Infinity) + clear;
    }

    function render(s){
      if(!s) return;
      if(s.fixture && s.fixture.type === 'chuck') ensureChuck();
      const vv = s.fixture && s.fixture.vise;
      if(s.fixture && s.fixture.type === 'vise' && vv){
        const padH = padHeight(s);
        if(padH > (Number(vv.gap) || 0)) vv.gap = padH;
      }
      F.renderFixture(s);
      if(els.stockRotBlock) els.stockRotBlock.classList.toggle('hidden', s.fixture.type === 'clamps');
      const v = s.fixture && s.fixture.vise;
      if(els.rotInfo && v) els.rotInfo.textContent = `X ${F.qrot(v.rot && v.rot.x) * 90}° · Y ${F.qrot(v.rot && v.rot.y) * 90}° · Z ${F.qrot(v.rot && v.rot.z) * 90}°`;
      renderInfo();
      if(drawing && document.body.dataset.step !== 'fixture') cancelDraw();
    }

    function renderLists(s){
      if(!s) return;
      render(s);
      renderParallels();
      renderVisePads();
      renderClamps();
    }

    function setDrawUI(){
      const s = state();
      const hintEl = els.drawHint;
      if(hintEl) hintEl.classList.toggle('hidden', !drawing);
      if(els.drawClamp){
        els.drawClamp.classList.toggle('active', drawing);
        els.drawClamp.textContent = drawing ? '✕ Отменить рисование' : '+ Добавить подкладки';
      }
      if(els.viewTop) els.viewTop.classList.toggle('drawing-clamp', drawing);
      if(els.ctop) els.ctop.style.cursor = drawing ? 'crosshair' : '';
      if(!drawing && els.drawBox) els.drawBox.classList.add('hidden');
      if(!s) return;
    }

    function startDraw(){
      if(!state()) return;
      const g = geom();
      if(!g){ alert('Сначала создайте заготовку'); return; }
      if(hooks.getTopT && !hooks.getTopT()){ alert('Откройте вид сверху и повторите'); return; }
      drawing = true;
      setDrawUI();
    }
    function cancelDraw(){
      drawing = false;
      drag = null;
      setDrawUI();
    }
    function toggleDraw(){
      if(drawing) cancelDraw(); else startDraw();
    }
    function isDrawing(){ return drawing; }

    function worldFromClient(clientX, clientY){
      const t = hooks.getTopT ? hooks.getTopT() : null;
      if(!t || !els.ctop) return null;
      const r = els.ctop.getBoundingClientRect();
      return { x: (clientX - r.left - t.ox) / t.scale, y: (t.oy - (clientY - r.top)) / t.scale };
    }
    function updateBox(box){
      if(!els.drawBox || !els.ctop) return;
      const vr = els.viewTop.getBoundingClientRect();
      const x0 = Math.min(box.x0, box.x1) - vr.left;
      const y0 = Math.min(box.y0, box.y1) - vr.top;
      const w = Math.abs(box.x1 - box.x0), h = Math.abs(box.y1 - box.y0);
      els.drawBox.style.left = x0 + 'px';
      els.drawBox.style.top = y0 + 'px';
      els.drawBox.style.width = w + 'px';
      els.drawBox.style.height = h + 'px';
      els.drawBox.classList.remove('hidden');
    }
    function finishDrag(clientX, clientY){
      if(!drag) return;
      drag.x1 = clientX; drag.y1 = clientY;
      const a = drag.a, b = worldFromClient(clientX, clientY);
      cancelDraw();
      if(!a || !b) return;
      const x0 = round1(Math.min(a.x, b.x)), x1 = round1(Math.max(a.x, b.x));
      const y0 = round1(Math.min(a.y, b.y)), y1 = round1(Math.max(a.y, b.y));
      const w = round1(x1 - x0), d = round1(y1 - y0);
      if(w < 1 || d < 1) return;
      const s = state(), g = geom();
      if(!s || !g) return;
      const hRaw = els.clampDrawH ? parseFloat(els.clampDrawH.value.replace(',', '.')) : 10;
      const h = isFinite(hRaw) && hRaw >= 0 ? hRaw : 10;
      const cx = round1((x0 + x1) / 2), cy = round1((y0 + y1) / 2);
      if(s.fixture.type === 'vise'){
        if(!Array.isArray(s.fixture.parallels)) s.fixture.parallels = [];
        s.fixture.onParallels = true;
        s.fixture.parallels.push({ x: cx, y: cy, w, d });
        s.fixture.parallelH = h;
        if(!s.fixture.vise) s.fixture.vise = { orientation: 'x', gap: h, jawW: 50, jawL: 155, jawH: 55, platformH: 10, rot: { x: 0, y: 0, z: 0 } };
        s.fixture.vise.gap = h;
        renderVisePads();
      } else {
        if(!Array.isArray(s.fixture.clamps)) s.fixture.clamps = [];
        s.fixture.clamps.push({ x: cx, y: cy, w, d, zTop: round1(g.z1 + h) });
        renderClamps();
      }
      hooks.refresh();
    }

    function bind(){
      if(els.card) els.card.querySelectorAll('[data-fixture]').forEach(b => {
        b.addEventListener('click', () => {
          const t = b.dataset.fixture;
          if(t !== 'vise' && t !== 'clamps' && t !== 'chuck') return;
          if(t === 'chuck') ensureChuck();
          state().fixture.type = t;
          renderLists(state());
          hooks.refresh();
        });
      });
      if(els.viseRotate) els.viseRotate.addEventListener('click', () => {
        const v = ensureVise();
        v.orientation = v.orientation === 'y' ? 'x' : 'y';
        renderLists(state());
        hooks.refresh();
      });
      if(els.viseGap){
        els.viseGap.addEventListener('input', () => {
          const s = state();
          const v = s && s.fixture && s.fixture.vise;
          const val = parseFloat(els.viseGap.value.replace(',', '.'));
          if(v && isFinite(val) && val >= 0 && val <= M.MAX_COORD){
            v.gap = val;
            if(Array.isArray(s.fixture.parallels) && s.fixture.parallels.length) s.fixture.parallelH = val;
            if(els.drawClamp && $('clampDrawH')) $('clampDrawH').value = val;
            if(els.visePads) els.visePads.querySelectorAll('input[data-pk="h"]').forEach(el => { el.value = val; });
            hooks.refresh();
          }
        });
        els.viseGap.addEventListener('blur', () => {
          const s = state();
          const v = s && s.fixture && s.fixture.vise;
          if(v) els.viseGap.value = v.gap;
        });
      }
      if(els.card) els.card.querySelectorAll('[data-rot]').forEach(b => {
        b.addEventListener('click', () => {
          const v = ensureVise();
          const ax = b.dataset.rot;
          v.rot[ax] = ((F.qrot(v.rot[ax]) + 1) % 4) * 90;
          render(state());
          hooks.refresh();
        });
      });
      const rotReset = $('stockRotReset');
      if(rotReset) rotReset.addEventListener('click', () => {
        const v = ensureVise();
        v.rot = { x: 0, y: 0, z: 0 };
        render(state());
        hooks.refresh();
      });

      if(els.onParallels) els.onParallels.addEventListener('change', () => {
        const s = state();
        s.fixture.onParallels = els.onParallels.checked;
        if(els.parallelH) els.parallelH.disabled = !s.fixture.onParallels;
        renderParallels();
        hooks.refresh();
      });
      if(els.parallelH){
        els.parallelH.addEventListener('input', () => {
          const v = parseFloat(els.parallelH.value.replace(',', '.'));
          const s = state();
          if(isFinite(v) && v >= 0 && v <= M.MAX_COORD){
            s.fixture.parallelH = v;
            hooks.refresh();
          }
        });
        els.parallelH.addEventListener('blur', () => { els.parallelH.value = state().fixture.parallelH; });
      }
      if(els.addClamp) els.addClamp.addEventListener('click', () => {
        const s = state(), g = geom();
        if(!s || !g) return;
        s.fixture.clamps.push({
          x: Math.round(g.x1 - 10), y: Math.round(g.y0 - 48), w: 20, d: 20, zTop: Math.round(g.z1 + 10)
        });
        renderClamps();
        hooks.refresh();
      });
      if(els.addParallel) els.addParallel.addEventListener('click', () => {
        const s = state(), g = geom();
        if(!s || !g || s.fixture.onParallels === false) return;
        if(!Array.isArray(s.fixture.parallels)) s.fixture.parallels = [];
        const d = 12;
        const idx = s.fixture.parallels.length;
        const span = Math.max(20, Math.round(Math.min(g.x1 - g.x0, 200)));
        const y = idx % 2 === 0 ? Math.round(g.y0 + d / 2 + 4) : Math.round(g.y1 - d / 2 - 4);
        s.fixture.parallels.push({ x: Math.round((g.x0 + g.x1) / 2), y, w: span, d });
        renderParallels();
        hooks.refresh();
      });
      const drawH = $('clampDrawH');
      if(drawH) drawH.addEventListener('input', () => {
        const s = state();
        if(!s || s.fixture.type !== 'vise') return;
        const val = parseFloat(drawH.value.replace(',', '.'));
        if(!isFinite(val) || val < 0 || val > M.MAX_COORD) return;
        if(Array.isArray(s.fixture.parallels) && s.fixture.parallels.length){
          s.fixture.parallelH = val;
          if(s.fixture.vise) s.fixture.vise.gap = val;
          if(els.visePads) els.visePads.querySelectorAll('input[data-pk="h"]').forEach(el => { el.value = val; });
          const gapInput = $('viseGap');
          if(gapInput && document.activeElement !== gapInput) gapInput.value = val;
          if(els.viseInfo) renderInfo();
          hooks.refresh();
        }
      });
      if(els.drawClamp) els.drawClamp.addEventListener('click', toggleDraw);

      if(els.ctop){
        els.ctop.addEventListener('pointerdown', e => {
          if(!drawing) return;
          if(e.button != null && e.button !== 0) return;
          const a = worldFromClient(e.clientX, e.clientY);
          if(!a) return;
          e.preventDefault(); e.stopImmediatePropagation();
          drag = { a, x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, id: e.pointerId };
          try{ els.ctop.setPointerCapture(e.pointerId); }catch(_){}
          updateBox(drag);
        }, true);
        els.ctop.addEventListener('pointermove', e => {
          if(!drawing) return;
          e.stopImmediatePropagation();
          if(!drag) return;
          e.preventDefault();
          drag.x1 = e.clientX; drag.y1 = e.clientY;
          updateBox(drag);
        }, true);
        els.ctop.addEventListener('pointerup', e => {
          if(!drawing) return;
          e.preventDefault(); e.stopImmediatePropagation();
          if(drag){
            try{ els.ctop.releasePointerCapture(e.pointerId); }catch(_){}
            finishDrag(e.clientX, e.clientY);
          }
        }, true);
        els.ctop.addEventListener('pointercancel', e => {
          if(!drawing) return;
          e.stopImmediatePropagation();
          cancelDraw();
        }, true);
      }
      window.addEventListener('keydown', e => {
        if(drawing && e.key === 'Escape'){
          e.preventDefault(); e.stopPropagation();
          cancelDraw();
        }
      }, true);
    }

    return { bind, render, renderLists, isDrawing, cancelDraw, startDraw, renderClamps, renderParallels };
  }

  window.ZagFixtureUI = { create };
})();
