/* Торцевание: зигзаг с дугами разворота у краёв и без холостых перебегов между слоями. */
(() => {
  'use strict';

  function gen(res, state, g, fi, api){
    const { mvRapid, mvCut, mvArc, r3, MACHINE, layerCount, M } = api;
    const op = res.op, R = res.toolR, f = res.f;
    const x0 = g.x0, x1 = g.x1, y0 = g.y0, y1 = g.y1;
    const xStart = x0 - R - MACHINE.xyMargin;
    const xEnd = x1 + R + MACHINE.xyMargin;
    const step = Math.max(0.5, 2 * R * (op.stepover || 0.75));
    const lines = Math.max(1, Math.ceil((y1 - y0 - 1e-6) / step));
    const ys = [];
    if(lines === 1) ys.push((y0 + y1) / 2);
    else for(let i = 0; i < lines; i++) ys.push(y0 + (y1 - y0) * i / (lines - 1));

    const roughDepth = op.finish ? Math.max(0, op.depth - op.finishAllowance) : op.depth;
    const layers = [];
    if(roughDepth > 1e-6){
      const n = layerCount(roughDepth, res.ap, op.passes);
      const dStep = roughDepth / n;
      for(let i = 1; i <= n; i++) layers.push({ z: r3(g.z1 - Math.min(op.depth, i * dStep)), finish: false });
    }
    if(op.finish) layers.push({ z: r3(g.z1 - op.depth), finish: true });

    const rPlane = r3(g.z1 + MACHINE.rClearance);
    const fPlunge = Math.max(5, Math.round(f * 0.3));

    let sideLeft = true;   /* на первом слое начинаем слева */
    let curX = xStart, curY = ys[0];
    let first = true;
    layers.forEach((layer, li) => {
      const order = li % 2 === 0 ? ys : ys.slice().reverse();
      if(first){
        curX = sideLeft ? xStart : xEnd;
        curY = order[0];
        mvRapid(res, curX, curY, fi.safeZ);
        mvRapid(res, curX, curY, rPlane);
        mvCut(res, curX, curY, layer.z, fPlunge, 'plunge');
        first = false;
      } else {
        /* новый слой начинается в той же точке, где закончился предыдущий: без перебежки по XY */
        mvRapid(res, curX, curY, fi.safeZ);
        mvRapid(res, curX, curY, rPlane);
        mvCut(res, curX, curY, layer.z, fPlunge, 'plunge');
      }
      for(let k = 0; k < order.length; k++){
        const y = order[k];
        if(k > 0){
          const prevY = order[k - 1];
          const dy = y - prevY;
          const xSide = sideLeft ? xStart : xEnd;
          const r = Math.abs(dy) / 2;
          if(r > 1e-6){
            /* полуокружность у края заготовки, выпуклая наружу: плавный разворот вместо прямой ступеньки */
            const dir = sideLeft ? (dy > 0 ? 'G2' : 'G3') : (dy > 0 ? 'G3' : 'G2');
            mvArc(res, dir, xSide, y, layer.z, r, f);
          }
        }
        const xOther = sideLeft ? xEnd : xStart;
        mvCut(res, xOther, y, layer.z, f);
        sideLeft = !sideLeft;
        curX = xOther;
        curY = y;
      }
    });
    if(!first) mvRapid(res, curX, curY, fi.safeZ);
    res.note = `${layers.length} прох.${op.finish ? ' (+ чистовой)' : ''}, ширина ${M.fmt(step)}`;
    res.passesUsed = layers.length;
  }

  window.ZagFacePath = { gen };
})();
