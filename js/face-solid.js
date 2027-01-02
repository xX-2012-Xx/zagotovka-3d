/* Точная геометрия заготовки и выступов с фасками/скруглениями по верхним рёбрам.
   Строится как тело из горизонтальных сечений: на каждом уровне z контур — это
   отпечаток, усечённый полуплоскостями профилей (фаска — линейный закон,
   скругление — дуга окружности). Между уровнями — боковые грани; на стыке фаски
   и скругления на одном углу профили просто пересекаются (без приоритета). */
(() => {
  'use strict';

  const M = window.ZagModel;
  const FC = window.ZagFaceCore;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const EPS = 1e-7;

  function isConvex(poly){
    const n = poly ? poly.length : 0;
    if(n < 3) return true;
    let sign = 0;
    for(let i = 0; i < n; i++){
      const a = poly[i], b = poly[(i + 1) % n], c = poly[(i + 2) % n];
      const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if(Math.abs(cr) > 1e-8){ const sg = cr > 0 ? 1 : -1; if(!sign) sign = sg; else if(sg !== sign) return false; }
    }
    return true;
  }
  function bounds(poly){
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    poly.forEach(p => {
      if(p.x < x0) x0 = p.x; if(p.x > x1) x1 = p.x;
      if(p.y < y0) y0 = p.y; if(p.y > y1) y1 = p.y;
    });
    return { x0, x1, y0, y1 };
  }

  function normalizeProfile(p, maxW, maxD){
    if(!p) return null;
    if(p.kind === 'fillet'){
      const r0 = Number(p.radius != null ? p.radius : p.width) || 0;
      const R = Math.min(Math.max(0, r0), maxW, maxD);
      if(!(R > 0.02)) return null;
      return { kind: 'fillet', width: R, depth: R, radius: R };
    }
    const w = Math.max(0, Number(p.width) || 0);
    const d = Math.max(0, Number(p.depth) || 0);
    if(!(w > 1e-6 && d > 1e-6)) return null;
    const k = Math.min(1, maxW / w, maxD / d);
    if(!(k > 1e-6)) return null;
    return { kind: 'chamfer', width: w * k, depth: d * k };
  }

  /* Глубина снятия (отступ контура внутрь) на высоте z для одного профиля. */
  function profileInset(p, z, topZ){
    if(!p) return 0;
    if(p.kind === 'fillet'){
      const R = p.radius;
      if(z <= topZ - R + EPS) return 0;
      if(z >= topZ) return R;
      const dz = z - (topZ - R);
      return R - Math.sqrt(Math.max(0, R * R - dz * dz));
    }
    if(z <= topZ - p.depth + EPS) return 0;
    if(z >= topZ) return p.width;
    return p.width * (z - (topZ - p.depth)) / p.depth;
  }
  function insetOf(profiles, z, topZ){
    let d = 0;
    for(let i = 0; i < profiles.length; i++){
      const v = profileInset(profiles[i], z, topZ);
      if(v > d) d = v;
    }
    return d;
  }
  function levelsOf(profiles, topZ, bottomZ){
    const set = [];
    profiles.forEach(p => {
      if(p.kind === 'fillet'){
        const R = p.radius;
        const n = 12;
        for(let k = 0; k <= n; k++){
          const th = (k / n) * Math.PI / 2;
          set.push(topZ - R + R * Math.sin(th));
        }
      } else {
        set.push(topZ - p.depth);
        set.push(topZ);
      }
    });
    set.push(topZ);
    set.sort((a, b) => a - b);
    const out = [bottomZ];
    set.forEach(z => {
      const zz = clamp(z, bottomZ, topZ);
      if(zz <= bottomZ + EPS) return;
      if(zz > topZ + EPS) return;
      if(Math.abs(zz - out[out.length - 1]) > 1e-5) out.push(zz);
    });
    if(Math.abs(out[out.length - 1] - topZ) > 1e-6) out.push(topZ);
    return out;
  }

  function clipHalf(poly, nx, ny, c){
    const out = [];
    const n = poly.length;
    if(!n) return out;
    for(let i = 0; i < n; i++){
      const a = poly[i], b = poly[(i + 1) % n];
      const da = nx * a.x + ny * a.y - c;
      const db = nx * b.x + ny * b.y - c;
      const ina = da >= -1e-9, inb = db >= -1e-9;
      if(ina) out.push({ x: a.x, y: a.y });
      if(ina !== inb){
        const t = da / (da - db);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    const clean = [];
    out.forEach(p => {
      const q = clean[clean.length - 1];
      if(!q || Math.hypot(p.x - q.x, p.y - q.y) > 1e-6) clean.push(p);
    });
    if(clean.length > 2 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) < 1e-6) clean.pop();
    return clean;
  }

  function inwardNormals(tm, orient){
    if(orient > 0) return { n1: { x: -tm.u1.y, y: tm.u1.x }, n2: { x: -tm.u2.y, y: tm.u2.x } };
    return { n1: { x: tm.u1.y, y: -tm.u1.x }, n2: { x: tm.u2.y, y: -tm.u2.x } };
  }
  /* Скругление выпуклых углов контура (в плане) для пары скруглённых рёбер. */
  function roundCorners(pts, radii){
    const n = pts.length;
    const orient = FC.signedArea(pts) >= 0 ? 1 : -1;
    const out = [];
    for(let i = 0; i < n; i++){
      const rho = radii[i] || 0;
      const C = pts[i];
      if(!(rho > 0.02)){ out.push({ x: C.x, y: C.y }); continue; }
      const tm = FC.loopTurn(pts, i);
      if(!tm){ out.push({ x: C.x, y: C.y }); continue; }
      const turn = tm.turn, absT = Math.abs(turn);
      if(turn * orient <= 0.05 || absT > Math.PI * 0.94){ out.push({ x: C.x, y: C.y }); continue; }
      const r = Math.min(rho, 0.45 * Math.min(tm.l1, tm.l2) * Math.tan(absT / 2));
      if(!(r > 0.02)){ out.push({ x: C.x, y: C.y }); continue; }
      const nn = inwardNormals(tm, orient);
      const den = 1 + nn.n1.x * nn.n2.x + nn.n1.y * nn.n2.y;
      if(den < 1e-4){ out.push({ x: C.x, y: C.y }); continue; }
      const O = { x: C.x + r * (nn.n1.x + nn.n2.x) / den, y: C.y + r * (nn.n1.y + nn.n2.y) / den };
      const T1 = { x: O.x - nn.n1.x * r, y: O.y - nn.n1.y * r };
      const a1 = Math.atan2(T1.y - O.y, T1.x - O.x);
      const segs = Math.max(2, Math.ceil(absT / (Math.PI / 8)));
      for(let k = 0; k <= segs; k++){
        const a = a1 + turn * (k / segs);
        out.push({ x: O.x + r * Math.cos(a), y: O.y + r * Math.sin(a) });
      }
    }
    return out;
  }

  function boxSideConstraints(b, maxX, maxY){
    return {
      front: { nx: 0, ny: 1, c0: b.y0, profiles: [], limit: maxY, side: 'front' },
      right: { nx: -1, ny: 0, c0: -b.x1, profiles: [], limit: maxX, side: 'right' },
      back: { nx: 0, ny: -1, c0: -b.y1, profiles: [], limit: maxY, side: 'back' },
      left: { nx: 1, ny: 0, c0: b.x0, profiles: [], limit: maxX, side: 'left' }
    };
  }
  function sharpSection(box, z, topZ){
    const s = box.sides, b = box.b;
    const ins = k => Math.min(insetOf(s[k].profiles, z, topZ), s[k].limit);
    const dF = ins('front'), dR = ins('right'), dB = ins('back'), dL = ins('left');
    const xA = b.x0 + dL, xB = b.x1 - dR, yA = b.y0 + dF, yB = b.y1 - dB;
    if(!(xB - xA > 1e-4 && yB - yA > 1e-4)) return [];
    const pts = [{ x: xB, y: yA }, { x: xB, y: yB }, { x: xA, y: yB }, { x: xA, y: yA }];
    const onlyFil = k => s[k].profiles.length > 0 && s[k].profiles.every(p => p.kind === 'fillet');
    const f = onlyFil('front'), r = onlyFil('right'), bk = onlyFil('back'), l = onlyFil('left');
    const radii = [
      (f && r && dF > 0.02 && dR > 0.02) ? Math.min(dF, dR) : 0,
      (bk && r && dB > 0.02 && dR > 0.02) ? Math.min(dB, dR) : 0,
      (bk && l && dB > 0.02 && dL > 0.02) ? Math.min(dB, dL) : 0,
      (f && l && dF > 0.02 && dL > 0.02) ? Math.min(dF, dL) : 0
    ];
    return radii.some(v => v > 0.02) ? roundCorners(pts, radii) : pts;
  }
  function genericSection(base, constraints, z, topZ){
    let pts = base.map(p => ({ x: p.x, y: p.y }));
    for(let i = 0; i < constraints.length && pts.length >= 3; i++){
      const con = constraints[i];
      if(!con.profiles.length) continue;
      let d = insetOf(con.profiles, z, topZ);
      if(con.limit) d = Math.min(d, con.limit);
      if(d > EPS) pts = clipHalf(pts, con.nx, con.ny, con.c0 + d);
    }
    return pts;
  }
  function segmentConstraints(base, maxLimit, uniformProfile, extraBySeg){
    const out = [];
    const orient = FC.signedArea(base) >= 0 ? 1 : -1;
    const n = base.length;
    for(let i = 0; i < n; i++){
      const a = base[i], b = base[(i + 1) % n];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
      if(l < 1e-9) continue;
      let nx = -dy / l, ny = dx / l;
      if(orient < 0){ nx = -nx; ny = -ny; }
      const profiles = [];
      if(uniformProfile) profiles.push(uniformProfile);
      const extra = extraBySeg && extraBySeg[i];
      if(extra) extra.forEach(p => profiles.push(p));
      if(!profiles.length) continue;
      out.push({ nx, ny, c0: nx * a.x + ny * a.y, profiles, limit: maxLimit, uniform: !!uniformProfile });
    }
    return out;
  }

  function rayHit(poly, cx, cy, ux, uy){
    let best = null;
    const n = poly.length;
    for(let i = 0; i < n; i++){
      const a = poly[i], b = poly[(i + 1) % n];
      const ex = b.x - a.x, ey = b.y - a.y;
      const den = ux * ey - uy * ex;
      if(Math.abs(den) < 1e-12) continue;
      const ax = a.x - cx, ay = a.y - cy;
      const t = (ax * ey - ay * ex) / den;
      const s = (ax * uy - ay * ux) / den;
      if(t > 1e-9 && s >= -1e-6 && s <= 1 + 1e-6){
        if(!best || t > best.t) best = { t, x: cx + ux * t, y: cy + uy * t };
      }
    }
    return best;
  }
  function bridgeBand(outer, zA, inner, zB){
    const faces = [];
    if(!outer || !inner || outer.length < 3 || inner.length < 3) return faces;
    let cx = 0, cy = 0;
    inner.forEach(p => { cx += p.x; cy += p.y; });
    cx /= inner.length; cy /= inner.length;
    const angs = [];
    const addAng = poly => poly.forEach(p => angs.push(Math.atan2(p.y - cy, p.x - cx)));
    addAng(outer); addAng(inner);
    angs.sort((a, b) => a - b);
    const uniq = [];
    angs.forEach(a => {
      if(!uniq.length || Math.abs(a - uniq[uniq.length - 1]) > 1e-6) uniq.push(a);
    });
    if(uniq.length && Math.abs((uniq[0] + Math.PI * 2) - uniq[uniq.length - 1]) < 1e-6) uniq.pop();
    if(uniq.length < 3) return faces;
    const A = [], B = [];
    for(let i = 0; i < uniq.length; i++){
      const a = uniq[i];
      const ux = Math.cos(a), uy = Math.sin(a);
      const pa = rayHit(outer, cx, cy, ux, uy);
      const pb = rayHit(inner, cx, cy, ux, uy);
      if(!pa || !pb) continue;
      A.push({ x: pa.x, y: pa.y, z: zA });
      B.push({ x: pb.x, y: pb.y, z: zB });
    }
    if(A.length < 3 || A.length !== B.length) return faces;
    for(let i = 0; i < A.length; i++){
      const j = (i + 1) % A.length;
      faces.push([A[i], A[j], B[j], B[i]]);
    }
    return faces;
  }

  function sideLineMatches(base, constraints){
    const n = base.length;
    const orient = FC.signedArea(base) >= 0 ? 1 : -1;
    const out = [];
    for(let i = 0; i < n; i++){
      const a = base[i], b = base[(i + 1) % n];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      const nx = orient > 0 ? -dy / l : dy / l, ny = orient > 0 ? dx / l : -dx / l;
      const c0 = nx * a.x + ny * a.y;
      const list = [];
      constraints.forEach(con => {
        if(Math.abs(con.nx - nx) < 1e-6 && Math.abs(con.ny - ny) < 1e-6 && Math.abs(con.c0 - c0) < 1e-4) list.push(con);
      });
      out.push({ nx, ny, c0, cons: list });
    }
    return out;
  }
  function sideInset(con, z, topZ){
    if(!con.profiles.length) return 0;
    let d = insetOf(con.profiles, z, topZ);
    if(con.limit) d = Math.min(d, con.limit);
    return d;
  }
  function sameCons(a, b){
    if(a.length !== b.length) return false;
    for(let i = 0; i < a.length; i++){
      if(a[i].profiles.length !== b[i].profiles.length) return false;
      for(let k = 0; k < a[i].profiles.length; k++) if(a[i].profiles[k] !== b[i].profiles[k]) return false;
    }
    return true;
  }
  function genericCornerLines(base, constraints, levels, topZ, bevelStart){
    const lines = [];
    const sides = sideLineMatches(base, constraints);
    const n = sides.length;
    if(n < 3) return lines;
    const nearSection = (x, y, pts) => {
      for(let i = 0; i < pts.length; i++){
        if(Math.hypot(pts[i].x - x, pts[i].y - y) < 2e-3) return true;
      }
      return false;
    };
    const insideAll = (x, y, z) => {
      for(let i = 0; i < constraints.length; i++){
        const con = constraints[i];
        if(!con.profiles.length) continue;
        const d = sideInset(con, z, topZ);
        if(con.nx * x + con.ny * y < con.c0 + d - 2e-3) return false;
      }
      return true;
    };
    /* 1) Рёбра/линии стыка профилей: пересечение сдвинутых линий сторон.
       Для соседних сторон с одинаковым профилем — только на острых углах контура
       (равномерная грань на скруглённом бруске остаётся гладкой); для разных
       профилей — в том числе через скруглённый угол (линия стыка идёт по дуге). */
    for(let i = 0; i < n; i++){
      const a = sides[i];
      if(!a.cons.length) continue;
      for(let j = i + 1; j < n; j++){
        const b = sides[j];
        if(!b.cons.length) continue;
        const same = sameCons(a.cons, b.cons);
        const adjacent = j === i + 1 || (i === 0 && j === n - 1);
        if(same){
          if(!adjacent) continue;
          const cornerIdx = (j === i + 1) ? j : i;
          const tm = FC.loopTurn(base, cornerIdx);
          if(!tm || Math.abs(tm.turn) <= 0.3) continue;
        }
        const den = a.nx * b.ny - a.ny * b.nx;
        if(Math.abs(den) < 1e-7) continue;
        const path = [];
        levels.forEach(l => {
          if(l.z < bevelStart - 1e-6) return;
          let da = 0, db = 0;
          a.cons.forEach(c => { const v = sideInset(c, l.z, topZ); if(v > da) da = v; });
          b.cons.forEach(c => { const v = sideInset(c, l.z, topZ); if(v > db) db = v; });
          const ca = a.c0 + da, cb = b.c0 + db;
          const x = (ca * b.ny - a.ny * cb) / den;
          const y = (a.nx * cb - ca * b.nx) / den;
          if(l.pts && nearSection(x, y, l.pts) && insideAll(x, y, l.z)) path.push({ x, y, z: l.z });
        });
        if(path.length >= 2 && Math.hypot(path[0].x - path[path.length - 1].x, path[0].y - path[path.length - 1].y) > 1e-4) lines.push(path);
      }
    }
    /* 2) Торцы/стыки одиночного профиля: пересечение сдвинутой линии стороны с контуром основания */
    for(let i = 0; i < n; i++){
      const side = sides[i];
      if(!side.cons.length) continue;
      const other = sides.findIndex((sd, k) => k !== i && sd.cons.length && sameCons(sd.cons, side.cons));
      if(other >= 0 && !sides.some((sd, k) => k !== i && sd.cons.length && !sameCons(sd.cons, side.cons) && sd.cons.length)) {
        /* все стороны с тем же профилем — это равномерная грань, её рёбра уже в п.1 */
        const allSame = sides.every(sd => !sd.cons.length || sameCons(sd.cons, side.cons));
        if(allSame) continue;
      }
      const a0 = base[i], b0 = base[(i + 1) % n];
      const tx = b0.x - a0.x, ty = b0.y - a0.y, tl = Math.hypot(tx, ty) || 1;
      const ux = tx / tl, uy = ty / tl;
      const left = [], right = [];
      levels.forEach(l => {
        if(l.z < bevelStart - 1e-6) return;
        let d = 0;
        side.cons.forEach(c => { const v = sideInset(c, l.z, topZ); if(v > d) d = v; });
        const c = side.c0 + d;
        const pts = [];
        for(let k = 0; k < n; k++){
          const a = base[k], b = base[(k + 1) % n];
          const dx = b.x - a.x, dy = b.y - a.y;
          const den = side.nx * dx + side.ny * dy;
          if(Math.abs(den) < 1e-9) continue;
          const t = (c - side.nx * a.x - side.ny * a.y) / den;
          if(t < -1e-6 || t > 1 + 1e-6) continue;
          const x = a.x + dx * t, y = a.y + dy * t;
          if(!insideAll(x, y, l.z)) continue;
          let dup = false;
          for(let q = 0; q < pts.length; q++) if(Math.hypot(pts[q].x - x, pts[q].y - y) < 1e-4){ dup = true; break; }
          if(!dup) pts.push({ x, y, z: l.z });
        }
        if(pts.length < 2) return;
        pts.sort((p, q) => (p.x * ux + p.y * uy) - (q.x * ux + q.y * uy));
        const pL = pts[0], pR = pts[pts.length - 1];
        if(Math.hypot(pL.x - pR.x, pL.y - pR.y) < 1e-4) return;
        left.push(pL); right.push(pR);
      });
      if(left.length >= 2 && Math.hypot(left[0].x - left[left.length - 1].x, left[0].y - left[left.length - 1].y) > 1e-4) lines.push(left);
      if(right.length >= 2 && Math.hypot(right[0].x - right[right.length - 1].x, right[0].y - right[right.length - 1].y) > 1e-4) lines.push(right);
    }
    return lines;
  }

  function boundaryHeight(p, topZ, bottomZ, constraints){
    let z = topZ;
    constraints.forEach(con => {
      if(!con.profiles.length) return;
      const s0 = Math.max(0, con.nx * p.x + con.ny * p.y - con.c0);
      con.profiles.forEach(pr => {
        let zmax;
        if(pr.kind === 'fillet'){
          const R = pr.radius;
          if(s0 >= R - 1e-9) zmax = topZ;
          else {
            const rr = Math.max(0, R - s0);
            zmax = topZ - R + Math.sqrt(Math.max(0, R * R - rr * rr));
          }
        } else if(s0 >= pr.width - 1e-9) zmax = topZ;
        else zmax = topZ - pr.depth + s0 * pr.depth / pr.width;
        if(zmax < z) z = zmax;
      });
    });
    return clamp(z, bottomZ, topZ);
  }
  function buildBody(base, constraints, sharpBox, topZ, bottomZ){
    const profiles = [];
    constraints.forEach(con => con.profiles.forEach(p => profiles.push(p)));
    if(!profiles.length) return null;
    const levelsZ = levelsOf(profiles, topZ, bottomZ);
    const levels = [];
    levelsZ.forEach(z => {
      const pts = sharpBox ? sharpSection(sharpBox, z, topZ) : genericSection(base, constraints, z, topZ);
      if(pts && pts.length >= 3) levels.push({ z, pts });
    });
    if(levels.length < 2) return null;
    const faces = [];
    for(let i = 0; i < levels.length - 1; i++){
      bridgeBand(levels[i].pts, levels[i].z, levels[i + 1].pts, levels[i + 1].z).forEach(f => faces.push(f));
    }
    const bevelStart = Math.max(bottomZ, Math.min(...profiles.map(p => topZ - p.depth)));
    const lines = [];
    if(sharpBox){
      const s = sharpBox.sides;
      const touched = [
        s.front.profiles.length > 0 || s.right.profiles.length > 0,
        s.right.profiles.length > 0 || s.back.profiles.length > 0,
        s.back.profiles.length > 0 || s.left.profiles.length > 0,
        s.left.profiles.length > 0 || s.front.profiles.length > 0
      ];
      const curves = [[], [], [], []];
      let four = true;
      levels.forEach(l => {
        if(l.pts.length !== 4){ four = false; return; }
        if(l.z < bevelStart - 1e-6) return;
        for(let k = 0; k < 4; k++) curves[k].push({ x: l.pts[k].x, y: l.pts[k].y, z: l.z });
      });
      if(four){
        for(let k = 0; k < 4; k++){
          if(touched[k] && curves[k].length >= 2) lines.push(curves[k]);
        }
      }
      const edges = [['front', 3, 0], ['right', 0, 1], ['back', 1, 2], ['left', 2, 3]];
      edges.forEach(([name, a, b]) => {
        const ps = s[name].profiles;
        if(!ps.length) return;
        const zLow = Math.max(bottomZ, topZ - Math.max(...ps.map(p => p.depth)));
        const pts = sharpSection(sharpBox, zLow, topZ);
        if(pts.length === 4){
          lines.push([{ x: pts[a].x, y: pts[a].y, z: zLow }, { x: pts[b].x, y: pts[b].y, z: zLow }]);
        }
      });
    } else {
      /* скруглённый/иной контур: нижняя граница по прямым сторонам выбранных рёбер */
      const sideCons = constraints.filter(c => c.side && c.profiles.length);
      sideCons.forEach(con => {
        const zLow = Math.max(bottomZ, topZ - Math.max(...con.profiles.map(p => p.depth)));
        const on = base.filter(p => Math.abs(con.nx * p.x + con.ny * p.y - con.c0) < 1e-4);
        if(on.length >= 2){
          const tx = -con.ny, ty = con.nx;
          let lo = on[0], hi = on[0], lv = -Infinity, hv = Infinity;
          on.forEach(p => {
            const t = p.x * tx + p.y * ty;
            if(t > lv){ lv = t; lo = p; }
            if(t < hv){ hv = t; hi = p; }
          });
          lines.push([{ x: lo.x, y: lo.y, z: zLow }, { x: hi.x, y: hi.y, z: zLow }]);
        }
      });
      genericCornerLines(base, constraints, levels, topZ, bevelStart).forEach(l => lines.push(l));
      /* равномерный профиль по всему контуру — линия по основанию */
      const uniCons = constraints.filter(c => c.uniform && c.profiles.length);
      if(uniCons.length){
        const uniProfs = [];
        uniCons.forEach(c => c.profiles.forEach(p => { if(!uniProfs.includes(p)) uniProfs.push(p); }));
        const zLow = Math.max(bottomZ, topZ - Math.max(...uniProfs.map(p => p.depth)));
        const loop = base.map(p => ({ x: p.x, y: p.y, z: zLow }));
        lines.push(loop.concat([{ x: loop[0].x, y: loop[0].y, z: zLow }]));
      }
    }
    const baseHeights = base.map(p => boundaryHeight(p, topZ, bottomZ, constraints));
    return {
      base, constraints, levels, faces, lines, baseHeights,
      topZ, bottomZ,
      bevelStartZ: bevelStart,
      bevelDepth: Math.max(1e-6, topZ - bevelStart),
      topLoop: levels[levels.length - 1].pts,
      baseLoop: levels[0].pts
    };
  }

  function stockSolid(state, g, gd){
    if(!state || !state.stock || !g || g.shape === 'revolve') return null;
    const base0 = FC.stockLoop(g, 0);
    if(!base0 || base0.length < 3) return null;
    const base = base0.map(p => ({ x: p.x, y: p.y }));
    const bb = bounds(base);
    const bw = Math.max(0.1, bb.x1 - bb.x0), bh = Math.max(0.1, bb.y1 - bb.y0);
    const topZ = g.z1, bottomZ = g.z0;
    const h = Math.max(0.1, topZ - bottomZ);
    const maxW = 0.45 * Math.min(bw, bh), maxD = 0.85 * h;
    const uni = normalizeProfile(FC.stockCut(state, g, gd || g), maxW, maxD);
    const mods = FC.modsOf(state.stock);
    const sideMods = { front: [], right: [], back: [], left: [], fr: [], br: [], bl: [], fl: [] };
    mods.forEach(m => {
      if(m.disabled || m.mode === 'add') return;
      const pr = normalizeProfile(FC.modProfile(m), maxW, maxD);
      if(!pr) return;
      m.faces.forEach(key => {
        const pk = FC.parseKey(key);
        if(pk && pk.kind === 'edge' && pk.owner === 'stock' && sideMods[pk.side]) sideMods[pk.side].push(pr);
      });
    });
    const constraints = [];
    let sharpBox = null;
    if(g.shape === 'box'){
      const isSharp = !(Number(g.rEff) > 1e-6) && !(Number(g.c) > 1e-6);
      const maxX = 0.45 * Math.max(0.1, g.x1 - g.x0);
      const maxY = 0.45 * Math.max(0.1, g.y1 - g.y0);
      const sides = boxSideConstraints({ x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1 }, maxX, maxY);
      if(isSharp){
        if(uni) ['front', 'right', 'back', 'left'].forEach(k => sides[k].profiles.push(uni));
        ['front', 'right', 'back', 'left'].forEach(k => sideMods[k].forEach(p => sides[k].profiles.push(p)));
        ['front', 'right', 'back', 'left'].forEach(k => { if(sides[k].profiles.length) constraints.push(sides[k]); });
        sharpBox = { b: { x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1 }, sides };
      } else {
        if(uni){
          segmentConstraints(base, maxW, uni, null).forEach(c => constraints.push(c));
        }
        ['front', 'right', 'back', 'left'].forEach(k => {
          sideMods[k].forEach(p => sides[k].profiles.push(p));
          if(sides[k].profiles.length) constraints.push(sides[k]);
        });
        if(base.length === 8){
          const diag = { fr: 1, br: 3, bl: 5, fl: 7 };
          const orient = FC.signedArea(base) >= 0 ? 1 : -1;
          Object.keys(diag).forEach(k => {
            if(!sideMods[k].length) return;
            const i = diag[k], a = base[i], b = base[(i + 1) % base.length];
            const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
            const nx = orient > 0 ? -dy / l : dy / l, ny = orient > 0 ? dx / l : -dx / l;
            constraints.push({ nx, ny, c0: nx * a.x + ny * a.y, profiles: sideMods[k], limit: maxW, side: k });
          });
        }
      }
    } else if(uni){
      segmentConstraints(base, maxW, uni, null).forEach(c => constraints.push(c));
    }
    if(!sharpBox && constraints.length && !isConvex(base)) return null;
    return buildBody(base, constraints, sharpBox, topZ, bottomZ);
  }

  function elementSolid(state, g, index, el, opt){
    if(!state || !state.stock || !el || el.disabled || el.kind !== 'boss') return null;
    if(el.shape === 'revolve' || el.shape === 'hex') return null;
    const o = opt || {};
    const bottomZ = o.bottomZ != null ? o.bottomZ : g.z1;
    const topZ = o.topZ != null ? o.topZ : bottomZ + el.depth;
    const base0 = FC.elementLoop(el, 0);
    if(!base0 || base0.length < 3) return null;
    const base = base0.map(p => ({ x: p.x, y: p.y }));
    const b = M.elementBounds(el);
    const bw = Math.max(0.1, b.x1 - b.x0), bh = Math.max(0.1, b.y1 - b.y0);
    const h = Math.max(0.1, topZ - bottomZ);
    const maxW = 0.45 * Math.min(bw, bh), maxD = 0.85 * h;
    const uni = normalizeProfile(FC.elementMod(state, g, index, el), maxW, maxD);
    const mods = FC.modsOf(state.stock);
    const sideMods = { front: [], right: [], back: [], left: [] };
    const segMods = {};
    mods.forEach(m => {
      if(m.disabled || m.mode === 'add') return;
      const pr = normalizeProfile(FC.modProfile(m), maxW, maxD);
      if(!pr) return;
      m.faces.forEach(key => {
        const pk = FC.parseKey(key);
        if(!pk || pk.kind !== 'edge' || pk.owner !== 'el' || pk.index !== index) return;
        if(el.shape === 'box' && sideMods[pk.part]) sideMods[pk.part].push(pr);
        else if(el.shape === 'prism' && /^\d+$/.test(pk.part)){
          const k = +pk.part;
          if(!segMods[k]) segMods[k] = [];
          segMods[k].push(pr);
        }
      });
    });
    const constraints = [];
    let sharpBox = null;
    if(el.shape === 'box'){
      const isSharp = !(Number(el.r) > 1e-6);
      const maxX = 0.45 * Math.max(0.1, b.x1 - b.x0);
      const maxY = 0.45 * Math.max(0.1, b.y1 - b.y0);
      const sides = boxSideConstraints(b, maxX, maxY);
      if(isSharp){
        if(uni) ['front', 'right', 'back', 'left'].forEach(k => sides[k].profiles.push(uni));
        ['front', 'right', 'back', 'left'].forEach(k => sideMods[k].forEach(p => sides[k].profiles.push(p)));
        ['front', 'right', 'back', 'left'].forEach(k => { if(sides[k].profiles.length) constraints.push(sides[k]); });
        sharpBox = { b, sides };
      } else {
        if(uni) segmentConstraints(base, maxW, uni, null).forEach(c => constraints.push(c));
        ['front', 'right', 'back', 'left'].forEach(k => {
          sideMods[k].forEach(p => sides[k].profiles.push(p));
          if(sides[k].profiles.length) constraints.push(sides[k]);
        });
      }
    } else {
      const segs = el.shape === 'prism' ? segMods : null;
      segmentConstraints(base, maxW, uni, segs).forEach(c => constraints.push(c));
    }
    if(!sharpBox && constraints.length && !isConvex(base)) return null;
    return buildBody(base, constraints, sharpBox, topZ, bottomZ);
  }

  function warnings(state, g){
    const out = [];
    if(!state || !state.stock || !g) return out;
    const mods = FC.modsOf(state.stock).filter(m => !m.disabled);
    if(!mods.length) return out;
    const hasStockMod = mods.some(m => m.faces.some(k => /^stock:(top|side|edge:)/.test(k)));
    if(g.shape === 'revolve' && mods.length) out.push('Фаски/скругления по граням недоступны для тела вращения.');
    if(g.shape === 'box' && hasStockMod && ((Number(g.rEff) > 1e-6) || (Number(g.c) > 1e-6))){
      out.push('Стык фасок/скруглений с боковым скруглением или фаской (r>0 / c>0) не рассчитывается — для верхних фасок и скруглений задайте r=0 и c=0.');
    }
    if(g.shape === 'prism' && hasStockMod){
      const base = FC.stockLoop(g, 0);
      if(base && base.length >= 3 && !isConvex(base)) out.push('Фаски/скругления по граням не поддерживаются для невыпуклого контура заготовки.');
    }
    const els = Array.isArray(state.stock.elements) ? state.stock.elements : [];
    els.forEach((el, i) => {
      if(!el || el.disabled) return;
      const hasElMod = mods.some(m => m.faces.some(k => k.startsWith('el:' + i + ':')));
      if(el.shape === 'prism' && el.kind === 'boss' && hasElMod && Array.isArray(el.points) && el.points.length >= 3 && !isConvex(el.points)){
        out.push('Выступ ' + M.elementLabel(els, i) + ': фаски/скругления не поддерживаются для невыпуклого контура элемента.');
      }
    });
    const sol = stockSolid(state, g, g);
    if(sol && sol.constraints && sol.constraints.length){
      const lowered = (x, y) => boundaryHeight({ x, y }, sol.topZ, sol.bottomZ, sol.constraints) < sol.topZ - 1e-4;
      const holes = Array.isArray(state.stock.holes) ? state.stock.holes : [];
      holes.forEach((h, j) => {
        if(!h) return;
        const r = Math.max(0.05, M.stockHoleTopD(h) / 2);
        const pts = M.circlePoints(h.x, h.y, r, 10);
        if(lowered(h.x, h.y) || pts.some(p => lowered(p.x, p.y))){
          out.push('Готовое отверстие Г' + (j + 1) + ' попадает в зону фаски/скругления верхней кромки — верхний контур не на плоскости верха.');
        }
      });
      els.forEach((el, i) => {
        if(!el || el.disabled) return;
        const fp = M.elementFootprint(el, 8);
        if(fp.some(p => lowered(p.x, p.y))){
          out.push('Элемент заготовки ' + M.elementLabel(els, i) + ' попадает в зону фаски/скругления верхней кромки — высота верха там меньше Z верха.');
        }
      });
    }
    return out;
  }

  window.ZagFaceSolid = { stockSolid, elementSolid, warnings, isConvex, profileInset, levelsOf };
})();
