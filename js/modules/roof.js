/* Roof module: gable roof over a rectangle, with rectangular openings. Walls are cut off under it.
 * Optional cladding (skirtZ): the roof covering goes on down the outside of the top floor, along the eaves and the gables, to that height. */
(function (HD) {
  'use strict';
  const { num, list, flags } = HD.clean;
  const roof = () => HD.state.house && HD.state.house.roof;
  const topAt = (r, x, y) => {
    const along = r.ridge === 'x', c = along ? r.y + r.d / 2 : r.x + r.w / 2, half = (along ? r.d : r.w) / 2 + r.over;
    return r.ridgeZ - (Math.abs((along ? y : x) - c) / half) * (r.ridgeZ - r.eaveZ);
  };
  const inHole = (r, x, y) => r.holes.some((h) => x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.d);
  HD.roofUnder = (x, y) => { const r = roof(); return r && r.on ? topAt(r, x, y) - r.t : Infinity; };

  function normalise(h, src) {
    const r = src.roof || {}, top = h.levels[h.levels.length - 1], b = HD.bounds(top), zt = top.z + top.h;
    h.roof = flags(r, {
      on: !!r.on, x: num(r.x, b.x0), y: num(r.y, b.y0), w: num(r.w, b.x1 - b.x0, 500), d: num(r.d, b.y1 - b.y0, 500), ridge: r.ridge === 'y' ? 'y' : 'x',
      ridgeZ: num(r.ridgeZ, zt + 3000), eaveZ: num(r.eaveZ, zt), over: num(r.over, 500, 0, 5000), side: num(r.side, 300, 0, 5000), t: num(r.t, 250, 50, 1000), cover: r.cover === 'slate' ? 'slate' : 'tile',
      holes: list(r.holes, 50).map((q) => ({ x: num(q.x, 0), y: num(q.y, 0), w: num(q.w, 1000, 50), d: num(q.d, 1000, 50) })),
    });
    if (r.skirtZ != null && Number.isFinite(+r.skirtZ)) h.roof.skirtZ = num(r.skirtZ, 0);
  }
  const outline = (r) => (r.ridge === 'x' ? { x0: r.x - r.side, x1: r.x + r.w + r.side, y0: r.y - r.over, y1: r.y + r.d + r.over } : { x0: r.x - r.over, x1: r.x + r.w + r.over, y0: r.y - r.side, y1: r.y + r.d + r.side });
  function draw2d(c) {
    const r = roof(), lv = HD.state.house.levels;
    if (!r || !r.on || c.L !== lv[lv.length - 1]) return;
    const o = outline(r);
    c.out.push(`<rect x="${o.x0}" y="${o.y0}" width="${o.x1 - o.x0}" height="${o.y1 - o.y0}" class="roofline"/>`);
    c.out.push(r.ridge === 'x' ? `<path d="M${o.x0} ${r.y + r.d / 2}H${o.x1}" class="roofline"/>` : `<path d="M${r.x + r.w / 2} ${o.y0}V${o.y1}" class="roofline"/>`);
  }
  function build3d(c) {
    const r = roof();
    if (!r || !r.on || c.cut) return;
    const o = outline(r), xs = [o.x0, o.x1], ys = [o.y0, o.y1], geo = c.solid();
    if (r.ridge === 'x') ys.push(r.y + r.d / 2); else xs.push(r.x + r.w / 2);
    r.holes.forEach((h) => { xs.push(h.x, h.x + h.w); ys.push(h.y, h.y + h.d); });
    const cl = (l, a, b) => l.map((v) => HD.clamp(v, a, b));
    geo.sheet(cl(xs, o.x0, o.x1), cl(ys, o.y0, o.y1), (x, y) => !inHole(r, x, y), (x, y) => topAt(r, x, y), (x, y) => topAt(r, x, y) - r.t);
    const mat = r.cover === 'slate' ? 'slate' : 'roof', ref = { type: 'roof', id: 'roof' };
    c.add(geo, mat, ref);
    if (r.skirtZ != null && !c.xray) { const s = c.solid(); skirt(r, o, s); c.add(s, mat, ref); } // left out in the cutaway view, it would hide the rooms
  }
  // cladding: a box as deep as the overhang on each of the four sides, open where windows and doors of the walls behind it are
  function skirt(r, o, geo) {
    const X = r.ridge === 'x', z0 = r.skirtZ, mid = X ? r.y + r.d / 2 : r.x + r.w / 2;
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
    const eave = r.eaveZ - 20, len = X ? o.x1 - o.x0 : o.y1 - o.y0, glen = X ? o.y1 - o.y0 : o.x1 - o.x0, g0 = X ? o.y0 : o.x0;
    const side = (u) => Math.max(z0, (X ? topAt(r, 0, g0 + u) : topAt(r, g0 + u, 0)) - 60);
    if (r.over >= 50) for (const c of [X ? r.y - r.over / 2 : r.x - r.over / 2, X ? r.y + r.d + r.over / 2 : r.x + r.w + r.over / 2]) run(X ? { x1: o.x0, y1: c, x2: o.x1, y2: c, t: r.over } : { x1: c, y1: o.y0, x2: c, y2: o.y1, t: r.over }, len, () => eave, []);
    if (r.side >= 50) for (const c of [X ? r.x - r.side / 2 : r.y - r.side / 2, X ? r.x + r.w + r.side / 2 : r.y + r.d + r.side / 2]) run(X ? { x1: c, y1: o.y0, x2: c, y2: o.y1, t: r.side } : { x1: o.x0, y1: c, x2: o.x1, y2: c, t: r.side }, glen, side, [mid - g0]);
  }
  function fields(ref, r, f) {
    f.check('This house has a roof', r.on, (v) => { r.on = v; });
    f.num('Ridge height', r.ridgeZ, (v) => { r.ridgeZ = v; }); f.num('Eaves height', r.eaveZ, (v) => { r.eaveZ = v; });
    f.num('Overhang at the eaves', r.over, (v) => { r.over = v; }, 0, 5000); f.num('Overhang at the gables', r.side, (v) => { r.side = v; }, 0, 5000);
    f.num('Thickness', r.t, (v) => { r.t = v; }, 50, 1000);
    f.select('Covering', r.cover, { tile: 'Red tiles', slate: 'Dark brown slate' }, (v) => { r.cover = v; });
    f.check('Cladding around the top floor', r.skirtZ != null, (v) => { if (v) r.skirtZ = r.eaveZ - 1500; else delete r.skirtZ; });
    if (r.skirtZ != null) f.num('Cladding goes down to', r.skirtZ, (v) => { r.skirtZ = Math.min(v, r.eaveZ - 100); });
    f.select('Ridge runs', r.ridge, { x: 'Left to right', y: 'Back to street' }, (v) => { r.ridge = v; });
    f.rect(r);
    f.info('Pitch', (Math.atan2(r.ridgeZ - r.eaveZ, (r.ridge === 'x' ? r.d : r.w) / 2 + r.over) * 180 / Math.PI).toFixed(1) + '°');
  }
  HD.register({ id: 'roof', title: 'Roof', global: true, normalise, draw2d, build3d, fields, types: ['roof'], find: (ref) => (ref.type === 'roof' ? roof() : null) });
})(window.HD);
