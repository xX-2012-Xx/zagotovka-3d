/* Прогон траектории (в духе Tool Path Animation из NX): состояние, анимация, выборка для видов. */
(() => {
  'use strict';

  const M = window.ZagModel;
  const REPLAY_SPEED = { rapid: 420, cut: 48, arc: 48, plunge: 24, lead: 64, cycle: 28 };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  /* opts: { els, getCam: () => camResult | null, redraw: () => void } */
  function create(opts){
    const els = opts.els;
    const getCam = opts.getCam;
    const redraw = opts.redraw;

    const replay = {
      scope: 'all', list: [], starts: [], lens: [], cum: [], total: 0,
      seg: 0, t: 0, playing: false, raf: 0, lastTs: 0, speed: 1, showTool: true
    };

    function stopReplay(){
      replay.playing = false;
      if(replay.raf){ cancelAnimationFrame(replay.raf); replay.raf = 0; }
      if(els.replayPlay) els.replayPlay.textContent = '▶ Пуск';
    }

    function resetReplay(){
      stopReplay();
      replay.scope = 'all';
      replay.list = []; replay.starts = []; replay.lens = []; replay.cum = []; replay.total = 0;
      replay.seg = 0; replay.t = 0; replay.lastTs = 0;
      replay.showTool = true;
      if(els.replayTool) els.replayTool.checked = true;
      if(els.replaySpeed) replay.speed = parseFloat(els.replaySpeed.value) || 1;
    }

    function buildReplayList(){
      const cam = getCam();
      const preview = cam ? cam.preview : null;
      const all = (preview && preview.segments) || [];
      const list = replay.scope === 'all' ? all.slice() : all.filter(s => s.op === +replay.scope);
      replay.list = list;
      replay.starts = [];
      replay.lens = [];
      replay.cum = [];
      let total = 0, lastSeq = null, lastOp = null;
      list.forEach((seg, i) => {
        if(i === 0 || seg.seq !== lastSeq || seg.op !== lastOp) replay.starts.push(i);
        lastSeq = seg.seq; lastOp = seg.op;
        const len = Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y, seg.b.z - seg.a.z);
        replay.lens.push(len);
        total += len;
        replay.cum.push(total);
      });
      replay.total = total;
      if(replay.seg >= list.length){ replay.seg = Math.max(0, list.length - 1); replay.t = list.length ? 1 : 0; }
      if(!list.length){ replay.seg = 0; replay.t = 0; }
    }

    function replayPoint(){
      const list = replay.list;
      if(!list.length) return null;
      const seg = list[Math.max(0, Math.min(list.length - 1, replay.seg))];
      const t = Math.max(0, Math.min(1, replay.t));
      return {
        x: seg.a.x + (seg.b.x - seg.a.x) * t,
        y: seg.a.y + (seg.b.y - seg.a.y) * t,
        z: seg.a.z + (seg.b.z - seg.a.z) * t
      };
    }

    function replayFrac(){
      if(!replay.list.length || !(replay.total > 0)) return 0;
      const before = replay.seg > 0 ? replay.cum[replay.seg - 1] : 0;
      return Math.max(0, Math.min(1, (before + replay.t * (replay.lens[replay.seg] || 0)) / replay.total));
    }

    function syncReplayUI(){
      const cam = getCam();
      if(!cam) return;
      const list = replay.list;
      els.replayPlay.textContent = replay.playing ? '⏸ Пауза' : '▶ Пуск';
      els.replayPlay.disabled = !list.length;
      els.replayPrev.disabled = !list.length;
      els.replayNext.disabled = !list.length;
      if(!list.length){
        els.replayInfo.textContent = 'Для выбранной области траекторий нет.';
        els.replayPos.value = '0';
        return;
      }
      els.replayPos.value = String(Math.round(replayFrac() * 1000));
      const seg = list[Math.min(replay.seg, list.length - 1)];
      const res = cam.results.find(r => r.index === seg.op) || null;
      const p = replayPoint();
      const move = replay.starts.filter(s => s <= replay.seg).length;
      const head = replay.scope === 'all'
        ? `Вся программа · Оп ${seg.op + 1} ${res ? res.label : ''}`
        : `Оп ${seg.op + 1}${res ? ' · ' + res.label : ''}`;
      const kind = seg.kind || (seg.rapid ? 'rapid' : 'cut');
      const tool = res ? res.tool : null;
      const f3 = v => (Math.round(v * 1000) / 1000).toFixed(3);
      els.replayInfo.textContent =
        `${head} · T${res ? res.tno : '?'}${tool ? ' Ø' + M.fmt(tool.d) : ''}\n` +
        `ход ${move}/${replay.starts.length} · ${(window.ZagCam.MOVE_KIND_LABELS[kind] || kind)} · X ${f3(p.x)} Y ${f3(p.y)} Z ${f3(p.z)}` +
        (seg.f ? ` · F ${Math.round(seg.f)}` : '');
    }

    function setupReplay(){
      const cam = getCam();
      if(!cam) return;
      resetReplay();
      const scopeResults = cam.results.filter(r => r.segments.length > 0);
      els.replayScope.innerHTML = '<option value="all">Вся программа</option>' + scopeResults.map(r =>
        `<option value="${r.index}">Оп ${r.index + 1} · ${esc(r.label)} · T${r.tno} Ø${M.fmt(r.tool.d)}</option>`).join('');
      els.replayScope.value = 'all';
      const has = cam.preview.segments.length > 0;
      els.replayBox.classList.toggle('hidden', !has);
      if(has){
        buildReplayList();
        syncReplayUI();
      }
    }

    function replayStart(){
      if(!getCam() || !replay.list.length) return;
      if(replay.playing){
        stopReplay();
        syncReplayUI();
        return;
      }
      if(replay.seg >= replay.list.length - 1 && replay.t >= 0.999){ replay.seg = 0; replay.t = 0; }
      replay.playing = true;
      replay.lastTs = 0;
      syncReplayUI();
      replay.raf = requestAnimationFrame(replayTick);
    }

    function replayAdvance(dtSec){
      let remain = dtSec;
      while(remain > 0 && replay.seg < replay.list.length){
        const seg = replay.list[replay.seg];
        const len = replay.lens[replay.seg] || 0;
        const kind = seg.kind || (seg.rapid ? 'rapid' : 'cut');
        const speed = Math.max(1, (REPLAY_SPEED[kind] || 48) * replay.speed);
        if(len <= 1e-9){ replay.seg++; replay.t = 0; continue; }
        const left = (1 - replay.t) * len;
        const dist = speed * remain;
        if(dist >= left){
          remain -= left / speed;
          replay.seg++;
          replay.t = 0;
        } else {
          replay.t += dist / len;
          remain = 0;
        }
      }
      if(replay.seg >= replay.list.length){
        replay.seg = replay.list.length - 1;
        replay.t = 1;
        replay.playing = false;
      }
    }

    function replayTick(ts){
      if(!replay.playing || !getCam()){ replay.raf = 0; return; }
      if(!replay.lastTs) replay.lastTs = ts;
      const dt = Math.min(0.1, Math.max(0, (ts - replay.lastTs) / 1000));
      replay.lastTs = ts;
      replayAdvance(dt);
      syncReplayUI();
      redraw();
      if(replay.playing){
        replay.raf = requestAnimationFrame(replayTick);
      } else {
        replay.raf = 0;
        syncReplayUI();
        redraw();
      }
    }

    function replaySeek(frac){
      const list = replay.list;
      if(!list.length) return;
      frac = Math.max(0, Math.min(1, frac));
      const target = frac * replay.total;
      let i = 0;
      while(i < list.length - 1 && replay.cum[i] < target) i++;
      const before = i > 0 ? replay.cum[i - 1] : 0;
      const len = replay.lens[i] || 0.0001;
      replay.seg = i;
      replay.t = Math.max(0, Math.min(1, (target - before) / len));
    }

    function replayStep(dir){
      const list = replay.list;
      if(!list.length) return;
      stopReplay();
      const move = replay.starts.filter(s => s <= replay.seg).length - 1;
      if(dir > 0){
        const next = replay.starts[move + 1];
        if(next == null){ replay.seg = list.length - 1; replay.t = 1; }
        else { replay.seg = next; replay.t = 0; }
      } else {
        const curStart = replay.starts[move];
        if(replay.seg > curStart || replay.t > 0.02){ replay.seg = curStart; replay.t = 0; }
        else if(move > 0){ replay.seg = replay.starts[move - 1]; replay.t = 0; }
        else { replay.seg = 0; replay.t = 0; }
      }
      syncReplayUI();
      redraw();
    }

    /* Представление CAM для отрисовки: область прогона + активная точка инструмента. */
    function camView(){
      const cam = getCam();
      if(!cam) return null;
      const preview = cam.preview;
      const byOp = replay.scope !== 'all' ? +replay.scope : null;
      const segs = byOp === null ? preview.segments : preview.segments.filter(s => s.op === byOp);
      const pts = byOp === null ? preview.points : preview.points.filter(p => p.op === byOp);
      let anim = null;
      if(replay.list.length){
        const seg = replay.list[Math.min(replay.seg, replay.list.length - 1)];
        const p = replayPoint();
        const res = cam.results.find(r => r.index === seg.op) || null;
        anim = { seg, x: p.x, y: p.y, z: p.z, tool: res ? res.tool : null, showTool: replay.showTool };
      }
      let maxHolder = 0;
      cam.results.forEach(r => {
        const h = (r.tool.holderD || r.tool.d * 2 || 0) / 2;
        if(h > maxHolder) maxHolder = h;
      });
      return {
        segments: segs, points: pts,
        fitSegments: preview.segments, fitPoints: preview.points,
        fitRadius: Math.min(maxHolder, 30),
        anim
      };
    }

    function bind(){
      els.replayPlay.addEventListener('click', replayStart);
      els.replayPrev.addEventListener('click', () => replayStep(-1));
      els.replayNext.addEventListener('click', () => replayStep(1));
      els.replaySpeed.addEventListener('change', () => {
        const v = parseFloat(els.replaySpeed.value);
        replay.speed = isFinite(v) && v > 0 ? v : 1;
      });
      els.replayScope.addEventListener('change', () => {
        stopReplay();
        replay.scope = els.replayScope.value;
        replay.seg = 0;
        replay.t = 0;
        buildReplayList();
        syncReplayUI();
        redraw();
      });
      els.replayPos.addEventListener('input', () => {
        stopReplay();
        replaySeek(parseFloat(els.replayPos.value) / 1000);
        syncReplayUI();
        redraw();
      });
      els.replayTool.addEventListener('change', () => {
        replay.showTool = els.replayTool.checked;
        redraw();
      });
    }

    return {
      bind, stop: stopReplay, reset: resetReplay, setup: setupReplay, toggle: replayStart,
      sync: syncReplayUI, camView, state: replay
    };
  }

  window.ZagReplay = { create, REPLAY_SPEED };
})();
