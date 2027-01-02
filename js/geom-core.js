/* Точное геометрическое ядро (B-rep-основа): аналитические поверхности, рёбра-кривые,
   грани с петлями и базовая точная заготовка. Единицы — мм, double, без округлений;
   рендер и УП должны брать геометрию только отсюда (тесселяция — отдельно). */
(() => {
  'use strict';

  const EPS = 1e-9;
  const PI = Math.PI;
  const TAU = 2 * PI;

  function v(x, y, z){ return { x, y, z }; }
  function add(a, b){ return v(a.x + b.x, a.y + b.y, a.z + b.z); }
  function sub(a, b){ return v(a.x - b.x, a.y - b.y, a.z - b.z); }
  function mul(a, k){ return v(a.x * k, a.y * k, a.z * k); }
  function dot(a, b){ return a.x * b.x + a.y * b.y + a.z * b.z; }
  function cross(a, b){ return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  function len(a){ return Math.hypot(a.x, a.y, a.z); }
  function dist(a, b){ return len(sub(a, b)); }
  function eq(a, b, eps){ return dist(a, b) <= (eps || 1e-7); }
  function unit(a){
    const l = len(a);
    if(!(l > EPS)) throw new Error('Нулевой вектор');
    return mul(a, 1 / l);
  }

  /* ---------- точные кривые ---------- */
  function line3(a, b){
    const d = sub(b, a);
    const length = len(d);
    if(!(length > EPS)) throw new Error('Нулевой отрезок');
    const dir = mul(d, 1 / length);
    return {
      type: 'line', a: v(a.x, a.y, a.z), b: v(b.x, b.y, b.z), dir, length,
      pointAt(u){ return add(this.a, mul(sub(this.b, this.a), u)); },
      tangentAt(){ return this.dir; }
    };
  }
  function arc3(center, axis, ref, radius, a0, sweep){
    if(!(radius > EPS)) throw new Error('Нулевой радиус дуги');
    const ax = unit(axis);
    let rf = unit(ref);
    const d = dot(ax, rf);
    if(Math.abs(d) > 1e-7) rf = unit(sub(rf, mul(ax, d)));
    const yAx = cross(ax, rf);
    const length = Math.abs(sweep) * radius;
    return {
      type: 'arc', center: v(center.x, center.y, center.z), axis: ax, ref: rf, radius,
      a0, sweep, length, closed: Math.abs(Math.abs(sweep) - TAU) < 1e-9,
      pointAtAngle(a){ return add(this.center, add(mul(this.ref, radius * Math.cos(a)), mul(yAx, radius * Math.sin(a)))); },
      pointAt(u){ return this.pointAtAngle(this.a0 + this.sweep * u); },
      tangentAt(u){
        const a = this.a0 + this.sweep * u;
        const s = Math.sign(this.sweep) || 1;
        return unit(add(mul(this.ref, -Math.sin(a) * s), mul(yAx, Math.cos(a) * s)));
      }
    };
  }
  function circle3(center, axis, ref, radius){
    return arc3(center, axis, ref, radius, 0, TAU);
  }

  /* ---------- точные поверхности ---------- */
  function plane(point, normal){
    const n = unit(normal);
    return {
      type: 'plane', point: v(point.x, point.y, point.z), normal: n,
      signedDistance(p){ return dot(sub(p, this.point), this.normal); },
      project(p){ return sub(p, mul(this.normal, dot(sub(p, this.point), this.normal))); }
    };
  }
  function cylinder(origin, axis, radius){
    const ax = unit(axis);
    return {
      type: 'cylinder', origin: v(origin.x, origin.y, origin.z), axis: ax, radius,
      radial(p){
        const q = sub(p, this.origin);
        const z = dot(q, this.axis);
        const r = sub(q, mul(this.axis, z));
        return { z, r, dist: len(r) - this.radius, radial: r };
      }
    };
  }

  /* ---------- пересечения базовых поверхностей ---------- */
  /* Кадр стандартной плоскости модели: origin + u + v + normal (u×v=normal). */
  function planeFrame(kind){
    const frames = {
      xy: { kind: 'xy', origin: v(0, 0, 0), u: v(1, 0, 0), v: v(0, 1, 0), normal: v(0, 0, 1) },
      xz: { kind: 'xz', origin: v(0, 0, 0), u: v(1, 0, 0), v: v(0, 0, 1), normal: v(0, -1, 0) },
      yz: { kind: 'yz', origin: v(0, 0, 0), u: v(0, 1, 0), v: v(0, 0, 1), normal: v(1, 0, 0) }
    };
    const f = frames[kind] || frames.xy;
    return { kind: f.kind, origin: f.origin, u: f.u, v: f.v, normal: f.normal };
  }
  function frameToWorld(frame, a, b){
    return add(frame.origin, add(mul(frame.u, a), mul(frame.v, b)));
  }
  function worldToFrame(frame, p){
    const q = sub(p, frame.origin);
    return { a: dot(q, frame.u), b: dot(q, frame.v), n: dot(q, frame.normal) };
  }
  function linePlane(line, pl){
    const den = dot(line.dir, pl.normal);
    if(Math.abs(den) < 1e-12) return null;
    const t = dot(sub(pl.point, line.a), pl.normal) / den;
    return { point: add(line.a, mul(line.dir, t)), t };
  }
  function planePlane(p1, p2){
    const dir = cross(p1.normal, p2.normal);
    const l = len(dir);
    if(l < 1e-12) return null;
    const d1 = dot(p1.point, p1.normal);
    const d2 = dot(p2.point, p2.normal);
    /* точка на линии: комбинация нормалей */
    const n1n2 = dot(p1.normal, p2.normal);
    const den = 1 - n1n2 * n1n2;
    if(Math.abs(den) < 1e-12) return null;
    const c1 = (d1 - d2 * n1n2) / den;
    const c2 = (d2 - d1 * n1n2) / den;
    const point = add(mul(p1.normal, c1), mul(p2.normal, c2));
    return line3(point, add(point, mul(dir, 1)));
  }

  /* ---------- точные профили кромок ---------- */
  function chamferDims(size, angleDeg){
    const s = Math.max(0, Number(size) || 0);
    const A = Math.max(0, Math.min(180, Number(angleDeg) || 0));
    if(!(s > 0) || A <= 0.05 || A >= 179.95) return { width: 0, depth: 0 };
    if(A <= 90){
      const t = Math.min(6, Math.tan(A * PI / 180));
      return { width: s, depth: s * t };
    }
    const t = Math.min(6, Math.tan((180 - A) * PI / 180));
    return { width: s * t, depth: s };
  }
  function chamferInset(width, depth, z, topZ){
    if(!(depth > EPS) || !(width > EPS)) return 0;
    const z0 = topZ - depth;
    if(z <= z0 + EPS) return 0;
    if(z >= topZ - EPS) return width;
    return width * (z - z0) / depth;
  }
  function filletInset(radius, z, topZ){
    const R = Math.max(0, Number(radius) || 0);
    if(!(R > EPS) || z <= topZ - R + EPS) return 0;
    if(z >= topZ - EPS) return R;
    const dz = z - (topZ - R);
    return R - Math.sqrt(Math.max(0, R * R - dz * dz));
  }

  /* ---------- B-rep: грани, рёбра, петли ---------- */
  function use(curve, reverse){ return { curve, reverse: !!reverse }; }
  function face(surface, loops, name){
    return {
      surface,
      loops: loops.map(loop => loop.map(u => use(u.curve || u, u.reverse))),
      name: name || ''
    };
  }
  function bboxOf(pts){
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    pts.forEach(p => {
      if(p.x < x0) x0 = p.x; if(p.x > x1) x1 = p.x;
      if(p.y < y0) y0 = p.y; if(p.y > y1) y1 = p.y;
      if(p.z < z0) z0 = p.z; if(p.z > z1) z1 = p.z;
    });
    return { x0, x1, y0, y1, z0, z1 };
  }

  /* ---------- точная заготовка из geom (M.geom) ---------- */
  function stockSolid(g){
    if(!g) return null;
    const x0 = g.x0, x1 = g.x1, y0 = g.y0, y1 = g.y1, z0 = g.z0, z1 = g.z1;
    const h = z1 - z0;
    if(!(h > EPS)) return null;
    const faces = [];
    const edges = [];
    const addEdge = c => { edges.push(c); return c; };

    if(g.shape === 'box'){
      const w = x1 - x0, d = y1 - y0;
      const c = Math.max(0, Number(g.c) || 0);
      const r = c > EPS ? 0 : Math.max(0, Number(g.rEff) || 0);
      if(c <= EPS && r <= EPS){
        const p = {
          b00: v(x0, y0, z0), b10: v(x1, y0, z0), b11: v(x1, y1, z0), b01: v(x0, y1, z0),
          t00: v(x0, y0, z1), t10: v(x1, y0, z1), t11: v(x1, y1, z1), t01: v(x0, y1, z1)
        };
        const eb = {
          f: addEdge(line3(p.b00, p.b10)), r: addEdge(line3(p.b10, p.b11)),
          bk: addEdge(line3(p.b11, p.b01)), l: addEdge(line3(p.b01, p.b00)),
          tf: addEdge(line3(p.t00, p.t10)), tr: addEdge(line3(p.t10, p.t11)),
          tb: addEdge(line3(p.t11, p.t01)), tl: addEdge(line3(p.t01, p.t00)),
          v0: addEdge(line3(p.b00, p.t00)), v1: addEdge(line3(p.b10, p.t10)),
          v2: addEdge(line3(p.b11, p.t11)), v3: addEdge(line3(p.b01, p.t01))
        };
        faces.push(face(plane(p.t00, v(0, 0, 1)), [[use(eb.tf), use(eb.tr), use(eb.tb), use(eb.tl)]], 'top'));
        faces.push(face(plane(p.b00, v(0, 0, -1)), [[use(eb.f), use(eb.v1), use(eb.tr, true), use(eb.v0, true)]], 'bottom'));
        faces.push(face(plane(p.b00, v(0, -1, 0)), [[use(eb.f), use(eb.tf, true), use(eb.v1, true), use(eb.v0)]], 'front'));
        faces.push(face(plane(p.b10, v(1, 0, 0)), [[use(eb.r), use(eb.tr, true), use(eb.v2, true), use(eb.v1)]], 'right'));
        faces.push(face(plane(p.b11, v(0, 1, 0)), [[use(eb.bk), use(eb.tb, true), use(eb.v3, true), use(eb.v2)]], 'back'));
        faces.push(face(plane(p.b01, v(-1, 0, 0)), [[use(eb.l), use(eb.tl, true), use(eb.v0, true), use(eb.v3)]], 'left'));
        return { kind: 'stock', shape: 'box', faces, edges, bbox: bboxOf(Object.values(p)), volume: w * d * h, areaXY: w * d };
      }
      /* контур в плане: точные отрезки/дуги */
      const loop = [];
      if(c > EPS){
        const pts = [
          { x: x0 + c, y: y0 }, { x: x1 - c, y: y0 }, { x: x1, y: y0 + c }, { x: x1, y: y1 - c },
          { x: x1 - c, y: y1 }, { x: x0 + c, y: y1 }, { x: x0, y: y1 - c }, { x: x0, y: y0 + c }
        ];
        for(let i = 0; i < 8; i++) loop.push(pts[i]);
        const areaXY = w * d - 2 * c * c;
        return buildPrismSolid(loop, z0, z1, areaXY, 'box', faces, edges, addEdge);
      }
      const rr = Math.min(r, Math.min(w, d) / 2);
      return roundedBoxSolid(g, faces, edges, addEdge, rr, areaXY_round(w, d, rr), h, x0, x1, y0, y1, z0, z1);
    }

    if(g.shape === 'cyl'){
      const R = g.R, cx = g.cx, cy = g.cy;
      const cB = circle3(v(cx, cy, z0), v(0, 0, 1), v(1, 0, 0), R);
      const cT = circle3(v(cx, cy, z1), v(0, 0, 1), v(1, 0, 0), R);
      addEdge(cB); addEdge(cT);
      faces.push(face(plane(v(cx, cy, z1), v(0, 0, 1)), [[use(cT, true)]], 'top'));
      faces.push(face(plane(v(cx, cy, z0), v(0, 0, -1)), [[use(cB)]], 'bottom'));
      faces.push(face(cylinder(v(cx, cy, z0), v(0, 0, 1), R), [[use(cB)], [use(cT, true)]], 'side'));
      return { kind: 'stock', shape: 'cyl', faces, edges, bbox: bboxOf([v(cx - R, cy - R, z0), v(cx + R, cy + R, z1)]), volume: PI * R * R * h, areaXY: PI * R * R };
    }

    if(g.shape === 'hex'){
      const pts = [];
      const R = g.R, cx = g.cx, cy = g.cy;
      for(let k = 0; k < 6; k++){
        const a = PI / 3 * k;
        pts.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
      }
      return buildPrismSolid(pts, z0, z1, Math.sqrt(3) / 2 * g.S * g.S, 'hex', faces, edges, addEdge);
    }
    if(g.shape === 'prism'){
      const pts = (g.points || []).map(p => ({ x: p.x, y: p.y }));
      if(pts.length < 3) return null;
      let a2 = 0;
      for(let i = 0; i < pts.length; i++){
        const a = pts[i], b = pts[(i + 1) % pts.length];
        a2 += a.x * b.y - b.x * a.y;
      }
      const areaXY = Math.abs(a2) / 2;
      if(a2 < 0) pts.reverse();
      return buildPrismSolid(pts, z0, z1, areaXY, 'prism', faces, edges, addEdge);
    }
    return null;
  }

  function areaXY_round(w, d, r){ return w * d - (4 - PI) * r * r; }

  function roundedBoxSolid(g, faces, edges, addEdge, r, areaXY, h, x0, x1, y0, y1, z0, z1){
    const rr = r;
    if(rr <= EPS) throw new Error('roundedBoxSolid: r<=0');
    /* углы: 0 FR, 1 BR, 2 BL, 3 FL; обход против часовой стрелки из +Z */
    const C = [
      { cx: x1 - rr, cy: y0 + rr, a0: -PI / 2, a1: 0 },
      { cx: x1 - rr, cy: y1 - rr, a0: 0, a1: PI / 2 },
      { cx: x0 + rr, cy: y1 - rr, a0: PI / 2, a1: PI },
      { cx: x0 + rr, cy: y0 + rr, a0: PI, a1: 3 * PI / 2 }
    ];
    /* рёбра контура (верхние/нижние) */
    const topArc = [], botArc = [];
    C.forEach(c => {
      const e = addEdge(arc3(v(c.cx, c.cy, z1), v(0, 0, 1), v(1, 0, 0), rr, c.a0, c.a1 - c.a0));
      topArc.push(e);
      const e2 = addEdge(arc3(v(c.cx, c.cy, z0), v(0, 0, 1), v(1, 0, 0), rr, c.a0, c.a1 - c.a0));
      botArc.push(e2);
    });
    const topLine = [], botLine = [], vert = [];
    /* стороны: 0 front (y0), 1 right (x1), 2 back (y1), 3 left (x0) */
    const sideLinesDef = [
      { a: v(x0 + rr, y0), b: v(x1 - rr, y0) },
      { a: v(x1, y0 + rr), b: v(x1, y1 - rr) },
      { a: v(x1 - rr, y1), b: v(x0 + rr, y1) },
      { a: v(x0, y1 - rr), b: v(x0, y0 + rr) }
    ];
    sideLinesDef.forEach((s, i) => {
      topLine.push(addEdge(line3(v(s.a.x, s.a.y, z1), v(s.b.x, s.b.y, z1))));
      botLine.push(addEdge(line3(v(s.a.x, s.a.y, z0), v(s.b.x, s.b.y, z0))));
      vert.push(addEdge(line3(v(s.a.x, s.a.y, z0), v(s.a.x, s.a.y, z1))));
      vert.push(addEdge(line3(v(s.b.x, s.b.y, z0), v(s.b.x, s.b.y, z1))));
    });
    /* верхняя грань: против часовой стрелки из +Z */
    const topLoop = [
      use(topLine[0]), use(topArc[0]), use(topLine[1]), use(topArc[1]),
      use(topLine[2]), use(topArc[2]), use(topLine[3]), use(topArc[3])
    ];
    faces.push(face(plane(v(0, 0, z1), v(0, 0, 1)), [topLoop], 'top'));
    const botLoop = [
      use(botLine[0], true), use(botArc[3], true), use(botLine[3], true), use(botArc[2], true),
      use(botLine[2], true), use(botArc[1], true), use(botLine[1], true), use(botArc[0], true)
    ];
    faces.push(face(plane(v(0, 0, z0), v(0, 0, -1)), [botLoop], 'bottom'));
    /* боковые плоские грани и цилиндрические углы */
    const sideNormals = [
      { p: v(0, y0, 0), n: v(0, -1, 0) },
      { p: v(x1, 0, 0), n: v(1, 0, 0) },
      { p: v(0, y1, 0), n: v(0, 1, 0) },
      { p: v(x0, 0, 0), n: v(-1, 0, 0) }
    ];
    for(let i = 0; i < 4; i++){
      faces.push(face(plane(sideNormals[i].p, sideNormals[i].n), [[
        use(botLine[i]), use(vert[2 * i + 1]), use(topLine[i], true), use(vert[2 * i], true)
      ]], ['front', 'right', 'back', 'left'][i]));
      const c = C[i];
      faces.push(face(cylinder(v(c.cx, c.cy, z0), v(0, 0, 1), rr), [[
        use(botArc[i]), use(vert[(2 * i + 2) % 8]), use(topArc[i], true), use(vert[2 * i + 1], true)
      ]], 'corner' + i));
    }
    return {
      kind: 'stock', shape: 'box', faces, edges,
      bbox: { x0, x1, y0, y1, z0, z1 },
      volume: areaXY * h, areaXY, radius: rr
    };
  }

  function buildPrismSolid(pts, z0, z1, areaXY, shapeName, faces, edges, addEdge){
    const n = pts.length;
    const h = z1 - z0;
    const bottom = [], top = [], vert = [];
    for(let i = 0; i < n; i++){
      const a = pts[i], b = pts[(i + 1) % n];
      bottom.push(addEdge(line3(v(a.x, a.y, z0), v(b.x, b.y, z0))));
      top.push(addEdge(line3(v(a.x, a.y, z1), v(b.x, b.y, z1))));
      vert.push(addEdge(line3(v(a.x, a.y, z0), v(a.x, a.y, z1))));
    }
    const topLoop = top.map(e => use(e));
    const botLoop = bottom.slice().reverse().map(e => use(e, true));
    faces.push(face(plane(v(0, 0, z1), v(0, 0, 1)), [topLoop], 'top'));
    faces.push(face(plane(v(0, 0, z0), v(0, 0, -1)), [botLoop], 'bottom'));
    for(let i = 0; i < n; i++){
      const a = pts[i], b = pts[(i + 1) % n];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      const nrm = v(dy / l, -dx / l, 0); /* наружу для CCW */
      faces.push(face(plane(v(a.x, a.y, z0), nrm), [[
        use(bottom[i]), use(vert[(i + 1) % n]), use(top[i], true), use(vert[i], true)
      ]], 'side' + i));
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    pts.forEach(p => { if(p.x < x0) x0 = p.x; if(p.x > x1) x1 = p.x; if(p.y < y0) y0 = p.y; if(p.y > y1) y1 = p.y; });
    return {
      kind: 'stock', shape: shapeName, faces, edges,
      bbox: { x0, x1, y0, y1, z0, z1 },
      volume: areaXY * h, areaXY
    };
  }

  window.ZagGeomCore = {
    EPS, v, add, sub, mul, dot, cross, len, dist, eq, unit,
    line3, arc3, circle3, plane, cylinder, planeFrame, frameToWorld, worldToFrame,
    linePlane, planePlane,
    chamferDims, chamferInset, filletInset,
    face, use, stockSolid
  };
})();
