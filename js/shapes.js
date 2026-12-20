/* Shapes: outlines with any number of corners for floor slabs, floor openings and roof cutouts, and the cutting maths.
 * Such an element keeps its box (x, y, w, d), like a rectangle; pts holds its corners as fractions of that box (0..1),
 * so moving and scaling need nothing extra. Without pts it is the plain rectangle. */
(function (HD) {
  'use strict';
  const R = Math.round, MIN = 100; // pieces smaller than this (mm2) do not count

  // ---------- an element's outline ----------
  HD.shapeOf = (q) => (q.pts ? q.pts.map(([u, v]) => ({ x: R(q.x + u * q.w), y: R(q.y + v * q.d) })) : [{ x: q.x, y: q.y }, { x: q.x + q.w, y: q.y }, { x: q.x + q.w, y: q.y + q.d }, { x: q.x, y: q.y + q.d }]);
  HD.setShape = (q, pts) => { // back to a plain rectangle when it is one
    const xs = pts.map((p) => R(p.x)), ys = pts.map((p) => R(p.y)), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(50, Math.max(...xs) - x), d = Math.max(50, Math.max(...ys) - y);
    Object.assign(q, { x, y, w, d });
    const t = HD.tidy(pts.map((p, i) => ({ x: xs[i], y: ys[i] })));
    if (t.length === 4 && t.every((p) => (p.x === x || p.x === x + w) && (p.y === y || p.y === y + d))) delete q.pts;
    else q.pts = xs.map((v, i) => [R(((v - x) / w) * 1e6) / 1e6, R(((ys[i] - y) / d) * 1e6) / 1e6]);
  };
  // pts from outside (files, codes): a clean list or nothing
  HD.cleanPts = (l) => {
    if (!Array.isArray(l)) return null;
    const out = l.slice(0, 200).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map((p) => [HD.clamp(+p[0], 0, 1), HD.clamp(+p[1], 0, 1)]);
    return out.length >= 3 ? out : null;
  };
  HD.inShape = (q, x, y) => (q.pts ? HD.inPoly(HD.shapeOf(q), x, y) : x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.d);
  HD.shapeArea = (q) => Math.abs(HD.polyArea(HD.shapeOf(q))) / 1e6; // m2

  // ---------- outlines ----------
  // without double corners and corners in the middle of a straight side
  HD.tidy = (pts) => {
    let l = pts.slice(), again = true;
    while (again && l.length > 3) {
      again = false;
      for (let i = 0; i < l.length && l.length > 3; i++) {
        const a = l[(i + l.length - 1) % l.length], p = l[i], b = l[(i + 1) % l.length], len = Math.hypot(b.x - a.x, b.y - a.y);
        if (Math.hypot(p.x - a.x, p.y - a.y) < 1 || (len > 1 && Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len < 0.5 && (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y) <= 0)) { l.splice(i, 1); i--; again = true; }
      }
    }
    return l;
  };
  HD.crosses = (pts) => { // some of its edges cross or touch each other
    const t = HD.tidy(pts), n = t.length, side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = t[i], b = t[i + 1], c = t[j], d = t[(j + 1) % n]; if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0 && (side(a, b, c) || side(a, b, d))) return true;
    }
    return false;
  };
  const area = (p) => Math.abs(HD.polyArea(p));
  // the part of a convex outline where the linear function f is not negative
  const clip = (poly, f) => {
    const out = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], fa = f(a.x, a.y), fb = f(b.x, b.y);
      if (fa >= 0) out.push(a);
      if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
    });
    return out;
  };
  HD.clipPoly = clip;
  const convex = (pts) => { // the outline as convex parts, all turning the same way
    const t = HD.tidy(pts), s = Math.sign(HD.polyArea(t)) || 1, turn = (a, b, c) => ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) * s;
    const ok = t.length === 3 || (t.every((p, i) => turn(p, t[(i + 1) % t.length], t[(i + 2) % t.length]) >= 0) && HD.triangulate(t).length === t.length - 2);
    return (ok ? [t] : HD.triangulate(t).map((k) => k.map((i) => t[i]))).filter((p) => area(p) > MIN).map((p) => (HD.polyArea(p) < 0 ? p.slice().reverse() : p));
  };
  const sides = (c) => c.map((a, i) => { const b = c[(i + 1) % c.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l; return (x, y) => (x - a.x) * nx + (y - a.y) * ny; }); // inside: positive
  const common = (p, fs) => fs.reduce((q, f) => (q.length ? clip(q, f) : q), p);
  HD.overlap = (a, b) => { let s = 0; convex(a).forEach((p) => convex(b).forEach((q) => { s += area(common(p, sides(q))); })); return s; }; // mm2 two outlines share
  const minus = (p, c) => { // convex p without convex c, in convex pieces
    const fs = sides(c); if (area(common(p, fs)) < MIN) return [p];
    const out = []; let rest = p;
    for (const f of fs) { const o = clip(rest, (x, y) => -f(x, y)); if (area(o) > MIN) out.push(o); rest = clip(rest, f); if (area(rest) < MIN) break; }
    return out;
  };

  // all adds together, without the cuts, in flat convex pieces and the edges around them.
  // lines: linear functions; pieces and edges are also divided where one of them is 0 (the ridge of a roof)
  HD.region = (adds, cuts, lines) => {
    lines = lines || []; adds = adds.map(HD.tidy); cuts = cuts.map(HD.tidy);
    const cut = cuts.flatMap(convex), done = []; let cells = [];
    adds.forEach((a) => {
      const own = convex(a); let l = own;
      cut.concat(done).forEach((c) => { l = l.flatMap((p) => minus(p, c)); });
      cells = cells.concat(l); done.push(...own);
    });
    lines.forEach((f) => { cells = cells.flatMap((p) => [clip(p, f), clip(p, (x, y) => -f(x, y))].filter((q) => area(q) > MIN)); });
    const solid = (x, y) => adds.some((p) => HD.inPoly(p, x, y)) && !cuts.some((p) => HD.inPoly(p, x, y));
    const segs = adds.concat(cuts).flatMap((p) => p.map((a, i) => [a, p[(i + 1) % p.length]])), edges = [], seen = new Set();
    segs.forEach(([a, b]) => {
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); if (len < 1) return;
      const ts = [0, 1];
      segs.forEach(([c, d]) => {
        const ex = d.x - c.x, ey = d.y - c.y, k = dx * ey - dy * ex;
        if (Math.abs(k) > 1e-6) { const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / k, u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / k; if (u > -1e-6 && u < 1 + 1e-6) ts.push(t); }
        [c, d].forEach((p) => { if (Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len < 1) ts.push(((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len)); });
      });
      lines.forEach((f) => { const fa = f(a.x, a.y), fb = f(b.x, b.y); if (fa * fb < 0) ts.push(fa / (fa - fb)); });
      const l = ts.filter((t) => t >= 0 && t <= 1).sort((p, q) => p - q), at = (t) => ({ x: a.x + dx * t, y: a.y + dy * t }), nx = (-dy / len) * 2, ny = (dx / len) * 2;
      for (let i = 0; i + 1 < l.length; i++) {
        if ((l[i + 1] - l[i]) * len < 1) continue;
        const m = at((l[i] + l[i + 1]) / 2); if (solid(m.x + nx, m.y + ny) === solid(m.x - nx, m.y - ny)) continue;
        const p = at(l[i]), q = at(l[i + 1]), key = [p, q].map((k) => `${R(k.x)},${R(k.y)}`).sort().join('|');
        if (!seen.has(key)) { seen.add(key); edges.push([p, q]); }
      }
    });
    return { cells, edges };
  };

  // ---------- splitting along a straight line ----------
  // the outline in two or more pieces where the line a-b goes right across it; one piece when it does not
  HD.splitShape = (pts, a, b, depth) => {
    const l = HD.tidy(pts), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); if (len < 1 || (depth || 0) > 20) return [l];
    const hits = [], give = 60 / len; // the line may end just short of the edge
    l.forEach((p, i) => {
      const q = l[(i + 1) % l.length], ex = q.x - p.x, ey = q.y - p.y, k = dx * ey - dy * ex; if (Math.abs(k) < 1e-6) return;
      const t = ((p.x - a.x) * ey - (p.y - a.y) * ex) / k, u = ((p.x - a.x) * dy - (p.y - a.y) * dx) / k;
      if (u < -1e-9 || u > 1 + 1e-9 || t < -give || t > 1 + give || hits.some((h) => Math.abs(h.t - t) * len < 1)) return;
      hits.push({ t, i, p: { x: R(a.x + dx * t), y: R(a.y + dy * t) } });
    });
    hits.sort((p, q) => p.t - q.t);
    for (let n = 0; n + 1 < hits.length; n++) {
      const p = hits[n], q = hits[n + 1], m = { x: (p.p.x + q.p.x) / 2, y: (p.p.y + q.p.y) / 2 }, nx = (-dy / len) * 3, ny = (dx / len) * 3;
      if (!HD.inPoly(l, m.x + nx, m.y + ny) || !HD.inPoly(l, m.x - nx, m.y - ny)) continue;
      const ring = (s, e) => { const out = [s.p]; for (let i = (s.i + 1) % l.length, g = 0; g++ < l.length; i = (i + 1) % l.length) { out.push(l[i]); if (i === e.i) break; } return HD.tidy(out.concat([e.p])); };
      const parts = p.i === q.i ? [] : [ring(p, q), ring(q, p)].filter((r) => r.length > 2 && area(r) > 1e4);
      if (parts.length === 2) return parts.flatMap((r) => HD.splitShape(r, a, b, (depth || 0) + 1));
    }
    return [l];
  };

  // lengths written along the sides (2D), outside the outline
  HD.sideLabels = (pts, px) => { // px: mm per screen pixel, so they stay readable when zoomed out
    const fs = Math.max(115, (px || 0) * 11), o = fs * 0.4 + Math.max(130, (px || 0) * 18), s = Math.sign(HD.polyArea(pts)) || 1;
    return pts.map((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q.x - p.x, q.y - p.y); return l < 200 ? '' : `<text x="${(p.x + q.x) / 2 + ((q.y - p.y) / l) * o * s}" y="${(p.y + q.y) / 2 - ((q.x - p.x) / l) * o * s + fs * 0.35}" class="t-open halo side-len" style="font-size:${fs}px">${HD.cm(l)}</text>`; }).join('');
  };
  HD.pathOf = (pts) => 'M' + pts.map((p) => `${R(p.x)} ${R(p.y)}`).join('L') + 'Z';
  // the part of the panel every such element has
  HD.shapeFields = (q, f, what) => {
    f.info('Area', `${HD.shapeArea(q).toFixed(2)} m²`);
    if (q.pts) {
      if (HD.cornerTable) HD.cornerTable(f, HD.shapeOf(q), (pts) => HD.setShape(q, pts), what);
      f.info('', 'Drag a square corner to move it, or a round handle in the middle of a side to add a corner there.');
      f.button('Make it a plain rectangle', () => { delete q.pts; });
    } else f.button('Change its shape (add corners)', () => { q.pts = [[0, 0], [1, 0], [1, 1], [0, 1]]; });
  };
})(window.HD);
