/* Roof module: gable roof over a rectangle, with rectangular openings. Walls are cut off under it. */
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
      ridgeZ: num(r.ridgeZ, zt + 3000), eaveZ: num(r.eaveZ, zt), over: num(r.over, 500, 0, 5000), side: num(r.side, 300, 0, 5000), t: num(r.t, 250, 50, 1000),
      holes: list(r.holes, 50).map((q) => ({ x: num(q.x, 0), y: num(q.y, 0), w: num(q.w, 1000, 50), d: num(q.d, 1000, 50) })),
    });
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
    c.add(geo, 'roof', { type: 'roof', id: 'roof' });
  }
  function fields(ref, r, f) {
    f.check('This house has a roof', r.on, (v) => { r.on = v; });
    f.num('Ridge height', r.ridgeZ, (v) => { r.ridgeZ = v; }); f.num('Eaves height', r.eaveZ, (v) => { r.eaveZ = v; });
    f.num('Overhang at the eaves', r.over, (v) => { r.over = v; }, 0, 5000); f.num('Overhang at the gables', r.side, (v) => { r.side = v; }, 0, 5000);
    f.num('Thickness', r.t, (v) => { r.t = v; }, 50, 1000);
    f.select('Ridge runs', r.ridge, { x: 'Left to right', y: 'Back to street' }, (v) => { r.ridge = v; });
    f.rect(r);
    f.info('Pitch', (Math.atan2(r.ridgeZ - r.eaveZ, (r.ridge === 'x' ? r.d : r.w) / 2 + r.over) * 180 / Math.PI).toFixed(1) + '°');
  }
  HD.register({ id: 'roof', title: 'Roof', global: true, normalise, draw2d, build3d, fields, types: ['roof'], find: (ref) => (ref.type === 'roof' ? roof() : null) });
})(window.HD);
