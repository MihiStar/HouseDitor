/* Roof module: a gable, hip, single-slope or flat roof over a rectangle, with cutouts of any outline that are open or
 * filled with a roof window. Walls are cut off under it.
 * Optional cladding (skirtZ): the roof covering goes on down the outside of the top floor, along the eaves and the gables, to that height.
 * Optional fields, left out of the data when they are the usual ones: shape (gable), off (ridge in the middle), flip (single slope: high at the back / left). */
(function (HD) {
  'use strict';
  const { num, list, flags, ID } = HD.clean;
  const S = HD.state, roof = () => S.house && S.house.roof;
  const SHAPES = { gable: 'Gable (two slopes)', hip: 'Hip (slopes on all four sides)', mono: 'Single slope', flat: 'Flat' };
  const kind = (r) => r.shape || 'gable', allRound = (r) => kind(r) === 'hip' || kind(r) === 'flat'; // the same overhang on every side
  const topLevel = () => { const lv = S.house.levels; return lv[lv.length - 1]; };

  // ---------- the roof surface: flat planes, z = a x + b y + c; the lowest one counts ----------
  const outline = (r) => { const sx = allRound(r) || r.ridge === 'y' ? r.over : r.side, sy = allRound(r) || r.ridge === 'x' ? r.over : r.side; return { x0: r.x - sx, x1: r.x + r.w + sx, y0: r.y - sy, y1: r.y + r.d + sy }; };
  const outPts = (r) => { const o = outline(r); return [{ x: o.x0, y: o.y0 }, { x: o.x1, y: o.y0 }, { x: o.x1, y: o.y1 }, { x: o.x0, y: o.y1 }]; };
  const offMax = (r) => Math.max(0, (r.ridge === 'x' ? r.d : r.w) / 2 - 300);
  const ridgeAt = (r) => (r.ridge === 'x' ? r.y + r.d / 2 : r.x + r.w / 2) + HD.clamp(r.off || 0, -offMax(r), offMax(r)); // y (ridge left to right) or x
  let memo = { key: null };
  function planes(r) {
    const key = [r.shape, r.x, r.y, r.w, r.d, r.ridge, r.ridgeZ, r.eaveZ, r.flatZ, r.over, r.side, r.off, r.flip].join();
    if (memo.key === key) return memo;
    const k = kind(r), o = outline(r), X = r.ridge === 'x', lo = X ? o.y0 : o.x0, hi = X ? o.y1 : o.x1, u0 = X ? o.x0 : o.y0, u1 = X ? o.x1 : o.y1, rise = r.ridgeZ - r.eaveZ, l = [];
    const across = (at, s, z) => l.push(X ? { a: 0, b: s, c: z - s * at } : { a: s, b: 0, c: z - s * at }), along = (at, s, z) => l.push(X ? { a: s, b: 0, c: z - s * at } : { a: 0, b: s, c: z - s * at });
    if (k === 'flat') l.push({ a: 0, b: 0, c: r.flatZ });
    else if (k === 'mono') { const s = rise / (hi - lo); if (r.flip) across(hi, s, r.ridgeZ); else across(lo, -s, r.ridgeZ); }
    else {
      const c = ridgeAt(r); across(lo, rise / (c - lo), r.eaveZ); across(hi, -rise / (hi - c), r.eaveZ);
      if (k === 'hip') { const s = rise / Math.min((hi - lo) / 2, (u1 - u0) / 2); along(u0, s, r.eaveZ); along(u1, -s, r.eaveZ); }
    }
    return (memo = { key, l, pick: rise < 0 && k !== 'mono' ? Math.max : Math.min });
  }
  const topAt = (r, x, y) => { const p = planes(r); let z = null; for (const q of p.l) { const v = q.a * x + q.b * y + q.c; z = z == null ? v : p.pick(z, v); } return z; };
  // where two planes meet: linear functions that are 0 there
  const bends = (r) => { const { l } = planes(r), out = []; l.forEach((p, i) => l.slice(i + 1).forEach((q) => out.push((x, y) => (p.a - q.a) * x + (p.b - q.b) * y + p.c - q.c))); return out; };
  // the outline of every slope
  const slopes = (r) => { const { l, pick } = planes(r), s = pick === Math.min ? 1 : -1; return l.map((p) => l.reduce((poly, q) => (q === p || !poly.length ? poly : HD.clipPoly(poly, (x, y) => s * ((q.a - p.a) * x + (q.b - p.b) * y + q.c - p.c))), outPts(r))).map((pts, i) => ({ pts, p: l[i] })).filter((q) => q.pts.length > 2); };
  const deg = (p) => Math.atan(Math.hypot(p.a, p.b)) * 180 / Math.PI;

  HD.roofUnder = (x, y) => { const r = roof(); return r && r.on ? topAt(r, x, y) - r.t : Infinity; };
  HD.roofOver = (x, y) => { const r = roof(); return r ? topAt(r, x, y) : 0; };
  HD.roofTop = () => { const r = roof(); return r && r.on ? (kind(r) === 'flat' ? r.flatZ : r.ridgeZ) : null; };
  // under a single slope or a flat roof the outer walls of the top floor always go up to it, or there would be a gap
  HD.roofFills = (L) => { const r = roof(); return !!r && r.on && ['mono', 'flat'].includes(kind(r)) && L === topLevel(); };
  HD.roofPoints = () => { const r = roof(); if (!r || !r.on) return []; const c = ridgeAt(r), X = r.ridge === 'x'; return outPts(r).concat(HD.corners({ x: r.x, y: r.y, w: r.w, d: r.d }), ['gable', 'hip'].includes(kind(r)) ? [X ? { x: r.x + r.w / 2, y: c } : { x: c, y: r.y + r.d / 2 }] : [], r.holes.flatMap(HD.shapeOf)); }; // to snap to
  // area of the covering, along the slopes, without the cutouts (m2)
  HD.roofArea = () => { const r = roof(); return slopes(r).reduce((s, q) => s + HD.region([q.pts], r.holes.map(HD.shapeOf)).cells.reduce((t, c) => t + Math.abs(HD.polyArea(c)), 0) * Math.sqrt(1 + q.p.a ** 2 + q.p.b ** 2), 0) / 1e6; };

  // ---------- cutouts ----------
  HD.addRoofHole = (pts, glass) => { // false = not on the roof
    const r = roof(); if (!r || !r.on || HD.overlap(pts, outPts(r)) < 1e4) return null;
    const q = { id: HD.uid('h'), x: 0, y: 0, w: 1000, d: 1000 }; HD.setShape(q, pts); if (glass) q.glass = true; r.holes.push(q); return { type: 'rhole', id: q.id };
  };
  // one in the middle of the biggest slope
  const newHole = (glass) => {
    const r = roof(), s = slopes(r).sort((a, b) => Math.abs(HD.polyArea(b.pts)) - Math.abs(HD.polyArea(a.pts)))[0]; if (!s) return;
    const n = s.pts.length, c = s.pts.reduce((a, p) => ({ x: a.x + p.x / n, y: a.y + p.y / n }), { x: 0, y: 0 }); S.sel = HD.addRoofHole(HD.roofWindow(c.x, c.y, glass ? null : [2000, 1500]), glass) || S.sel;
  };
  HD.roofWindow = (x, y, size) => { const [w, d] = size || (roof().ridge === 'x' ? [800, 1200] : [1200, 800]), x0 = HD.round(x - w / 2, 50), y0 = HD.round(y - d / 2, 50); return [{ x: x0, y: y0 }, { x: x0 + w, y: y0 }, { x: x0 + w, y: y0 + d }, { x: x0, y: y0 + d }]; };

  function normalise(h, src) {
    const r = src.roof || {}, top = h.levels[h.levels.length - 1], b = HD.bounds(top), zt = top.z + top.h, ids = new Set();
    h.roof = flags(r, {
      on: !!r.on, x: num(r.x, b.x0), y: num(r.y, b.y0), w: num(r.w, b.x1 - b.x0, 500), d: num(r.d, b.y1 - b.y0, 500), ridge: r.ridge === 'y' ? 'y' : 'x',
      ridgeZ: num(r.ridgeZ, zt + 3000), eaveZ: num(r.eaveZ, zt), over: num(r.over, 500, 0, 5000), side: num(r.side, 300, 0, 5000), t: num(r.t, 250, 50, 1000), cover: r.cover === 'slate' ? 'slate' : 'tile',
      holes: list(r.holes, 50).map((q, i) => {
        const o = { id: ID(q.id || 'h' + i, 'h'), x: num(q.x, 0), y: num(q.y, 0), w: num(q.w, 1000, 50), d: num(q.d, 1000, 50) }, pts = HD.cleanPts(q.pts);
        while (ids.has(o.id)) o.id = HD.uid('h'); ids.add(o.id); if (pts) o.pts = pts; if (q.glass) o.glass = true; return o;
      }),
    });
    if (['hip', 'mono', 'flat'].includes(r.shape)) h.roof.shape = r.shape;
    if (num(r.off, 0)) h.roof.off = num(r.off, 0);
    if (r.flip) h.roof.flip = true;
    if (r.flatZ != null || r.shape === 'flat') h.roof.flatZ = num(r.flatZ, zt + h.roof.t);
    if (r.skirtZ != null && Number.isFinite(+r.skirtZ)) h.roof.skirtZ = num(r.skirtZ, 0);
  }

  // ---------- 2D: dashed over the top level; on the Roof tab the roof itself, to edit ----------
  function draw2d(c) {
    const r = roof();
    if (!r || !r.on || (!S.roof && c.L !== topLevel())) return;
    const sl = slopes(r);
    if (!S.roof || c.mode === 'overlay') { c.out.push(`<path d="${sl.map((q) => HD.pathOf(q.pts)).join('') + r.holes.map((h) => HD.pathOf(HD.shapeOf(h))).join('')}" class="roofline"/>`); return; }
    const on = HD.picked({ type: 'roof', id: 'roof' }), fs = Math.max(115, c.px * 11), fz = `style="font-size:${fs}px"`, gap = c.px * 16 + fs * 1.6; // readable at any zoom
    sl.forEach((q) => c.out.push(`<path d="${HD.pathOf(q.pts)}" class="roof-face${on ? ' sel' : ''}" data-ref="roof|roof|"/>`));
    r.holes.forEach((h) => {
      const p = HD.shapeOf(h), sel = HD.picked({ type: 'rhole', id: h.id }), m = p.reduce((a, k) => ({ x: a.x + k.x / p.length, y: a.y + k.y / p.length }), { x: 0, y: 0 });
      c.out.push(`<path d="${HD.pathOf(p)}" class="roof-hole${h.glass ? ' glazed' : ''}${sel ? ' sel' : ''}" data-ref="rhole|${HD.esc(h.id)}|"/>`);
      if (h.w > fs * 4) c.out.push(`<text x="${m.x}" y="${m.y + 40}" class="t-open halo" ${fz}>${HD.shapeArea(h).toFixed(1)} m²</text>`);
      if (sel) c.top.push(HD.sideLabels(p, c.px));
    });
    sl.forEach((q) => { // how steep, with an arrow pointing down the slope
      const l = Math.hypot(q.p.a, q.p.b), n = q.pts.length, m = q.pts.reduce((a, k) => ({ x: a.x + k.x / n, y: a.y + k.y / n }), { x: 0, y: 0 }); if (l < 0.001) return;
      const ux = -q.p.a / l, uy = -q.p.b / l, e = { x: m.x + ux * 900, y: m.y + uy * 900 };
      c.out.push(`<path d="M${m.x} ${m.y}L${e.x} ${e.y}M${e.x - ux * 220 - uy * 130} ${e.y - uy * 220 + ux * 130}L${e.x} ${e.y}L${e.x - ux * 220 + uy * 130} ${e.y - uy * 220 - ux * 130}" class="roof-arrow"/><text x="${m.x - ux * (fs + 60)}" y="${m.y - uy * (fs + 60) + fs * 0.35}" class="t-open halo" ${fz}>${deg(q.p).toFixed(1)}°</text>`);
    });
    const o = outline(r); c.top.push(HD.sideLabels(outPts(r), c.px) + `<text x="${o.x1 + gap}" y="${o.y0 + 45}" class="t-open halo roof-z" ${fz}>${HD.z(Math.round(topAt(r, o.x1, o.y0)))}</text>`);
    if (['gable', 'hip'].includes(kind(r))) { const v = ridgeAt(r), X = r.ridge === 'x'; c.top.push(`<text x="${X ? o.x1 + gap : v + fs * 3}" y="${X ? v - fs * 1.2 : o.y1 + gap}" class="t-open halo roof-z" ${fz}>${HD.z(r.ridgeZ)}</text>`); }
    else c.top.push(`<text x="${o.x1 + gap}" y="${o.y1 + 45}" class="t-open halo roof-z" ${fz}>${HD.z(Math.round(topAt(r, o.x1, o.y1)))}</text>`);
  }

  // ---------- 3D ----------
  function build3d(c) {
    const r = roof();
    if (!r || !r.on || c.cut) return;
    const holes = r.holes.map(HD.shapeOf), lines = bends(r), top = (x, y) => topAt(r, x, y), geo = c.solid();
    geo.shape(HD.region([outPts(r)], holes, lines), top, (x, y) => top(x, y) - r.t);
    const mat = r.cover === 'slate' ? 'slate' : 'roof', ref = { type: 'roof', id: 'roof' };
    c.add(geo, mat, ref);
    r.holes.forEach((h, i) => { // roof window: a pane and a frame; an open one gets a thin rim on the Roof tab, so it can be picked
      if (!h.glass && !S.roof) return;
      const me = { type: 'rhole', id: h.id }, g = HD.region([outPts(r)], [holes[i]], lines).edges.filter(([a, b]) => HD.inPoly(outPts(r), (a.x + b.x) / 2, (a.y + b.y) / 2)), fr = c.solid(), t = h.glass ? 90 : 60;
      g.forEach(([a, b]) => { const w = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, t }, k = HD.wallGeo(w), za = top(a.x, a.y), zb = top(b.x, b.y); fr.prism(w, k, 0, k.len, za - 60, za + 50, zb + 50, zb - 60); });
      c.add(fr, h.glass ? 'frame' : 'wood', me);
      if (h.glass) { const gl = c.solid(), inner = HD.region([holes[i]], [], lines); gl.shape({ cells: inner.cells.map((p) => outline4(r).reduce((q, f) => (q.length ? HD.clipPoly(q, f) : q), p)).filter((p) => p.length > 2), edges: [] }, (x, y) => top(x, y) - 10, (x, y) => top(x, y) - 34); c.add(gl, 'glass', me); }
    });
    if (r.skirtZ != null && !c.xray) { const s = c.solid(); skirt(r, outline(r), s); c.add(s, mat, ref); } // left out in the cutaway view, it would hide the rooms
  }
  const outline4 = (r) => { const o = outline(r); return [(x) => x - o.x0, (x) => o.x1 - x, (x, y) => y - o.y0, (x, y) => o.y1 - y]; };
  // cladding: a box as deep as the overhang on each of the four sides, open where windows and doors of the walls behind it are
  function skirt(r, o, geo) {
    const z0 = r.skirtZ, lines = bends(r);
    const run = (w, len, top, bends) => {
      const g = HD.wallGeo(w), cuts = [0, len, ...bends], ops = [];
      HD.state.house.levels.forEach((L) => L.walls.filter((k) => !k.h).forEach((k) => {
        const kg = HD.wallGeo(k); if (Math.abs(g.ux * kg.uy - g.uy * kg.ux) > 0.02) return;
        if (Math.abs((k.x1 - w.x1) * g.nx + (k.y1 - w.y1) * g.ny) > w.t / 2 + k.t / 2 + 50) return; // not the wall right behind
        HD.openingsOf(L, k).forEach((p) => {
          const u = (k.x1 + kg.ux * p.pos - w.x1) * g.ux + (k.y1 + kg.uy * p.pos - w.y1) * g.uy, q = { a: u - p.w / 2, b: u + p.w / 2, lo: L.z + p.sill, hi: L.z + p.sill + p.h };
          if (q.hi > z0 + 5 && q.b > 0 && q.a < len) { if (p.sill < 50) q.lo = Math.min(q.lo, z0); ops.push(q); cuts.push(q.a, q.b); }
        });
      }));
      // an opening never cuts through the slope: a band as thick as the roof stays above it, so its corner is cut off like the window's
      const hi = (q, u) => Math.min(q.hi, top(u) - r.t);
      ops.forEach((q) => { for (let u = Math.max(q.a, 0) + 50; u < Math.min(q.b, len); u += 50) if ((top(u - 50) - r.t < q.hi) !== (top(u) - r.t < q.hi)) cuts.push(u - 50 + 50 * (q.hi + r.t - top(u - 50)) / (top(u) - top(u - 50))); });
      const us = [...new Set(cuts.map((u) => Math.round(HD.clamp(u, 0, len))))].sort((a, b) => a - b);
      for (let i = 0; i + 1 < us.length; i++) {
        const a = us[i], b = us[i + 1], ta = top(a), tb = top(b), m = (a + b) / 2; let z = z0, zb = z0;
        const put = (la, lb, ha, hb) => { if (ha > la + 5 && hb > lb + 5) geo.prism(w, g, a, b, la, ha, hb, lb); };
        ops.filter((q) => q.a < m && q.b > m).sort((p, q) => p.lo - q.lo).forEach((q) => { put(z, zb, Math.min(q.lo, ta), Math.min(q.lo, tb)); z = Math.max(z, hi(q, a)); zb = Math.max(zb, hi(q, b)); });
        put(z, zb, ta, tb);
      }
    };
    // one box per side of the outline, between the wall and the edge of the roof; its top stays under the covering
    const side = (p, q, nx, ny, t) => { // p-q: the edge of the roof, (nx, ny): towards the wall
      if (t < 50) return;
      const len = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / len, uy = (q.y - p.y) / len, at = (u, v) => [p.x + ux * u + nx * v, p.y + uy * u + ny * v];
      const level = Math.abs(topAt(r, ...at(0, 0)) - topAt(r, ...at(len, 0))) < 1 && Math.abs(topAt(r, ...at(len / 2, 0)) - topAt(r, ...at(0, 0))) < 1; // an eave
      const top = (u) => Math.max(z0, Math.min(topAt(r, ...at(u, 0)), topAt(r, ...at(u, t))) - (level ? 20 : 60)), b = [];
      lines.forEach((f) => { const fa = f(...at(0, 0)), fb = f(...at(len, 0)); if (fa * fb < 0) b.push(len * fa / (fa - fb)); });
      run({ x1: p.x + nx * t / 2, y1: p.y + ny * t / 2, x2: q.x + nx * t / 2, y2: q.y + ny * t / 2, t }, len, top, b);
    };
    const [A, B, C, D] = outPts(r);
    side(A, B, 0, 1, r.y - o.y0); side(D, C, 0, -1, r.y - o.y0); side(A, D, 1, 0, r.x - o.x0); side(B, C, -1, 0, r.x - o.x0);
  }

  // ---------- handles: corners and sides, the ridge, and (3D) cones for the heights ----------
  HD.roofHandles = () => {
    const r = roof(); if (!r || !r.on) return [];
    const o = outline(r), k = kind(r), mx = (o.x0 + o.x1) / 2, my = (o.y0 + o.y1) / 2, z = (x, y) => topAt(r, x, y) + 60, X = r.ridge === 'x', out = [];
    HD.HANDLES.forEach((d) => { const x = d.includes('w') ? o.x0 : d.includes('e') ? o.x1 : mx, y = d.includes('n') ? o.y0 : d.includes('s') ? o.y1 : my; out.push({ h: 'R' + d, x, y, z: z(x, y) }); });
    const cx = X ? o.x0 + (o.x1 - o.x0) * 0.35 : mx, cy = X ? my : o.y0 + (o.y1 - o.y0) * 0.35; out.push({ h: 'Rmove', x: cx, y: cy, z: z(cx, cy), move: true, title: 'Drag to move the whole roof' });
    if (k === 'gable' || k === 'hip') {
      const c = ridgeAt(r), rx = X ? o.x0 + (o.x1 - o.x0) * 0.6 : c, ry = X ? c : o.y0 + (o.y1 - o.y0) * 0.6;
      out.push({ h: 'Rridge', x: rx, y: ry, z: z(rx, ry), mid: true, title: 'Drag to move the ridge sideways (it stops in the middle)' }, { h: 'Rtop-up', x: X ? mx : c, y: X ? c : my, z: z(X ? mx : c, X ? c : my) + 150, only3d: true });
    } else { const hx = k === 'flat' ? mx : X ? mx : r.flip ? o.x1 : o.x0, hy = k === 'flat' ? my : X ? (r.flip ? o.y1 : o.y0) : my; out.push({ h: 'Rtop-up', x: hx, y: hy, z: z(hx, hy) + 300, only3d: true }); }
    if (k !== 'flat') { const ex = X ? mx + (o.x1 - o.x0) * 0.12 : k === 'mono' && r.flip ? o.x0 : o.x1, ey = X ? (k === 'mono' && r.flip ? o.y0 : o.y1) : my + (o.y1 - o.y0) * 0.12; out.push({ h: 'Reave-up', x: ex, y: ey, z: z(ex, ey) + 150, only3d: true }); }
    return out;
  };
  HD.roofDrag = (handle, p, edge, grid) => {
    const r = roof(), o = Object.assign({}, r), b = outline(r), X = r.ridge === 'x', M = 1000;
    if (handle === 'Rmove') return (c) => { r.x = grid(o.x + c.x - p.x, c); r.y = grid(o.y + c.y - p.y, c); };
    if (handle === 'Rridge') return (c) => { const v = (X ? c.y - r.y - r.d / 2 : c.x - r.x - r.w / 2), f = Math.abs(v) < c.px * 10 && !c.alt ? 0 : HD.clamp(grid(v, c), -offMax(r), offMax(r)); if (f) r.off = Math.round(f); else delete r.off; };
    if (handle.endsWith('-up')) { // drag up or down on the screen; 5 cm steps, Alt: 1 cm
      const key = handle === 'Reave-up' ? 'eaveZ' : kind(r) === 'flat' ? 'flatZ' : 'ridgeZ';
      return (c) => { const v = HD.round(o[key] + (p.sy - c.sy) * p.px, c.alt ? 10 : 50); r[key] = key === 'eaveZ' ? Math.min(v, r.ridgeZ) : key === 'ridgeZ' ? Math.max(v, r.eaveZ) : v; };
    }
    const d = handle.slice(1), sx = r.x - b.x0, sy = r.y - b.y0; // a side: the edge of the roof follows, the overhang stays; it snaps to the walls under it
    return (c) => {
      if (d.includes('w')) { const x = Math.min(edge(c.x + sx, 'x', c), o.x + o.w - M); r.x = x; r.w = o.x + o.w - x; }
      if (d.includes('e')) r.w = Math.max(edge(c.x - sx, 'x', c), o.x + M) - o.x;
      if (d.includes('n')) { const y = Math.min(edge(c.y + sy, 'y', c), o.y + o.d - M); r.y = y; r.d = o.y + o.d - y; }
      if (d.includes('s')) r.d = Math.max(edge(c.y - sy, 'y', c), o.y + M) - o.y;
    };
  };

  function fields(ref, q, f) {
    if (ref.type === 'rhole') {
      f.select('Filled with', q.glass ? 'glass' : 'open', { open: 'Nothing (open to the sky)', glass: 'A roof window' }, (v) => { if (v === 'glass') q.glass = true; else delete q.glass; });
      f.rect(q); HD.shapeFields(q, f, 'A roof cutout'); f.info('', 'Sizes are measured in the plan, seen from above.');
      return;
    }
    const r = q, k = kind(r), def = (key, v) => { if (v) r[key] = v; else delete r[key]; };
    f.check('This house has a roof', r.on, (v) => { r.on = v; });
    f.select('Shape', k, SHAPES, (v) => { def('shape', v === 'gable' ? null : v); if (v === 'flat' && r.flatZ == null) { const L = topLevel(); r.flatZ = L.z + L.h + r.t; } });
    if (k === 'flat') f.num('Roof height', r.flatZ, (v) => { r.flatZ = v; });
    else { f.num(k === 'mono' ? 'Height of the high side' : 'Ridge height', r.ridgeZ, (v) => { r.ridgeZ = v; }); f.num(k === 'mono' ? 'Height of the low side' : 'Eaves height', r.eaveZ, (v) => { r.eaveZ = v; }); }
    if (k === 'mono') f.select('High side', r.ridge === 'x' ? (r.flip ? 's' : 'n') : r.flip ? 'e' : 'w', { n: 'Back', s: 'Street', w: 'Left', e: 'Right' }, (v) => { r.ridge = v === 'n' || v === 's' ? 'x' : 'y'; def('flip', v === 's' || v === 'e'); });
    if (k === 'gable' || k === 'hip') { f.select('Ridge runs', r.ridge, { x: 'Left to right', y: 'Back to street' }, (v) => { r.ridge = v; }); f.num('Ridge off the middle', r.off || 0, (v) => { def('off', v); }, -offMax(r), offMax(r)); }
    if (allRound(r)) f.num('Overhang all around', r.over, (v) => { r.over = v; }, 0, 5000);
    else { f.num('Overhang at the eaves', r.over, (v) => { r.over = v; }, 0, 5000); f.num('Overhang at the gables', r.side, (v) => { r.side = v; }, 0, 5000); }
    f.num('Thickness', r.t, (v) => { r.t = v; }, 50, 1000);
    f.select('Covering', r.cover, { tile: 'Red tiles', slate: 'Dark brown slate' }, (v) => { r.cover = v; });
    const low = k === 'flat' ? r.flatZ : r.eaveZ;
    f.check('Cladding around the top floor', r.skirtZ != null, (v) => { if (v) r.skirtZ = low - 1500; else delete r.skirtZ; });
    if (r.skirtZ != null) f.num('Cladding goes down to', r.skirtZ, (v) => { r.skirtZ = Math.min(v, low - 100); });
    f.rect(r);
    if (k !== 'flat') f.info('Pitch', [...new Set(planes(r).l.map((p) => deg(p).toFixed(1) + '°'))].join(' / '));
    f.info('Roof surface', `${HD.roofArea().toFixed(1)} m²`);
    if (r.holes.length) f.table(['Cutout', 'Size', 'Area'], r.holes.map((h, i) => [`${i + 1} · ${HD.t ? HD.t(h.glass ? 'Roof window' : 'Open cutout') : ''}`, `${HD.cm(h.w)} × ${HD.len(h.d)}`, `${HD.shapeArea(h).toFixed(1)} m²`]), (i) => HD.select({ type: 'rhole', id: r.holes[i].id }));
    if (r.on) { f.button('Add a cutout', () => newHole(false)); f.button('Add a roof window', () => newHole(true)); }
  }
  const find = (ref) => { const r = roof(); return !r ? null : ref.type === 'roof' ? r : ref.type === 'rhole' ? r.holes.find((h) => h.id === ref.id) || null : null; };
  const remove = (ref) => { if (ref.type === 'rhole') roof().holes = roof().holes.filter((h) => h.id !== ref.id); };
  HD.register({ id: 'roof', title: 'Roof', global: true, normalise, draw2d, build3d, fields, types: ['roof', 'rhole'], find, remove });
})(window.HD);
