/* Terrain module: a grid of height points (bilinear in between) plus rectangular cuts such as ramps and stair pits.
 * Heights are relative to the +-0.00 mark, like the levels. */
(function (HD) {
  'use strict';
  const { num, str, list, ID, flags } = HD.clean;
  const T = () => HD.state.house && HD.state.house.terrain;
  const heightAt = HD.groundAt = (x, y) => {
    const t = T(), u = HD.clamp((x - t.x0) / t.step, 0, t.nx - 1), v = HD.clamp((y - t.y0) / t.step, 0, t.ny - 1);
    const i = Math.min(t.nx - 2, Math.floor(u)), j = Math.min(t.ny - 2, Math.floor(v)), a = u - i, b = v - j, z = (p, q) => t.z[q * t.nx + p];
    return (z(i, j) * (1 - a) + z(i + 1, j) * a) * (1 - b) + (z(i, j + 1) * (1 - a) + z(i + 1, j + 1) * a) * b;
  };
  const inR = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.d;
  const cutZ = (c, y) => c.z0 + (c.z1 - c.z0) * HD.clamp((y - c.y) / c.d, 0, 1);

  function normalise(h, src) {
    const s = src.terrain || {}, b = HD.bounds(h.levels[0]), step = num(s.step, 3000, 500, 20000);
    const nx = num(s.nx, HD.clamp(Math.ceil((b.x1 - b.x0 + 12000) / step) + 1, 2, 60), 2, 80), ny = num(s.ny, HD.clamp(Math.ceil((b.y1 - b.y0 + 12000) / step) + 1, 2, 60), 2, 80);
    const z = []; for (let i = 0; i < nx * ny; i++) z.push(num(Array.isArray(s.z) ? s.z[i] : 0, 0, -100000, 100000));
    h.terrain = flags(s, {
      x0: num(s.x0, Math.round(b.x0 - 6000)), y0: num(s.y0, Math.round(b.y0 - 6000)), step, nx, ny, z,
      cuts: list(s.cuts, 100).map((c) => flags(c, { id: ID(c.id, 'c'), name: str(c.name, 'Cut', 60), x: num(c.x, 0), y: num(c.y, 0), w: num(c.w, 1000, 50), d: num(c.d, 1000, 50), z0: num(c.z0, 0), z1: num(c.z1, 0) })),
    });
  }

  // add grid steps on each side (left, right, top = back, bottom = street); negative numbers cut the ground back.
  // New points continue the slope the way it runs at the edge.
  HD.growGround = (l, r, tp, b) => {
    const t = T(), nx = t.nx + l + r, ny = t.ny + tp + b; if (nx > 80 || ny > 80 || nx < 2 || ny < 2) return false;
    const at = (i, j) => t.z[HD.clamp(j, 0, t.ny - 1) * t.nx + HD.clamp(i, 0, t.nx - 1)];
    const ext = (i, j) => { // linear: edge value plus the edge slope, for points outside
      const ci = HD.clamp(i, 0, t.nx - 1), cj = HD.clamp(j, 0, t.ny - 1), di = i - ci, dj = j - cj;
      const sx = t.nx > 1 ? (di < 0 ? at(ci, cj) - at(ci + 1, cj) : at(ci, cj) - at(ci - 1, cj)) : 0, sy = t.ny > 1 ? (dj < 0 ? at(ci, cj) - at(ci, cj + 1) : at(ci, cj) - at(ci, cj - 1)) : 0;
      return Math.round(at(ci, cj) + Math.abs(di) * sx + Math.abs(dj) * sy);
    };
    const z = []; for (let j = -tp; j < t.ny + b; j++) for (let i = -l; i < t.nx + r; i++) z.push(ext(i, j));
    Object.assign(t, { x0: t.x0 - l * t.step, y0: t.y0 - tp * t.step, nx, ny, z });
    return true;
  };
  HD.extendGround = (n) => HD.growGround(n, n, n, n);
  // grow the ground until it covers the box (plan mm) plus a margin
  HD.coverGround = (b, margin) => {
    const t = T(); if (!t) return false; const m = margin == null ? 6000 : margin, st = t.step;
    const need = (v) => Math.max(0, Math.ceil(v / st));
    return HD.growGround(need(t.x0 - (b.x0 - m)), need(b.x1 + m - (t.x0 + (t.nx - 1) * st)), need(t.y0 - (b.y0 - m)), need(b.y1 + m - (t.y0 + (t.ny - 1) * st)));
  };
  // make the ground exactly cover a box plus a margin (grows or cuts back)
  HD.fitGroundTo = (b, margin) => {
    const t = T(); if (!t) return false; const m = margin == null ? 6000 : margin, st = t.step;
    return HD.growGround(Math.ceil((t.x0 - (b.x0 - m)) / st), Math.ceil((b.x1 + m - (t.x0 + (t.nx - 1) * st)) / st), Math.ceil((t.y0 - (b.y0 - m)) / st), Math.ceil((b.y1 + m - (t.y0 + (t.ny - 1) * st)) / st));
  };
  HD.groundBox = () => { const t = T(); return t && { x0: t.x0, y0: t.y0, x1: t.x0 + (t.nx - 1) * t.step, y1: t.y0 + (t.ny - 1) * t.step }; };
  const chosen = () => new Set(HD.selection().filter((r) => r.type === 'tpoint').map((r) => r.id));
  const editing = () => HD.state.tool === 'terrain';
  // contour lines of the ground as SVG; kept until the ground changes, panning and selecting reuse them
  const shape = (t) => [t.x0, t.y0, t.step, t.nx, t.ny, t.z.join()].join('|');
  let cont = { key: '', out: [] };
  function contours(t) {
    const key = shape(t); if (cont.key === key) return cont.out;
    const out = [], seg = new Map(), x1 = t.x0 + (t.nx - 1) * t.step, y1 = t.y0 + (t.ny - 1) * t.step;
    // contour lines every 0.5 m
    const s = Math.max(500, t.step / (t.step > 2000 ? 4 : 2)), nx = Math.ceil((x1 - t.x0) / s), ny = Math.ceil((y1 - t.y0) / s);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = t.x0 + i * s, y = t.y0 + j * s, P = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]].map(([a, b]) => [a, b, heightAt(a, b) + 0.5]);
      const zs = P.map((p) => p[2]), lo = Math.ceil(Math.min(...zs) / 500), hi = Math.floor(Math.max(...zs) / 500);
      for (let k = lo; k <= Math.min(hi, lo + 40); k++) {
        const hit = [], l = k * 500;
        for (let e = 0; e < 4; e++) { const a = P[e], b = P[(e + 1) % 4]; if ((a[2] < l) !== (b[2] < l)) { const q = (l - a[2]) / (b[2] - a[2]); hit.push(`${Math.round(a[0] + (b[0] - a[0]) * q)} ${Math.round(a[1] + (b[1] - a[1]) * q)}`); } }
        let d = seg.get(k) || ''; for (let e = 0; e + 1 < hit.length; e += 2) d += `M${hit[e]}L${hit[e + 1]}`; seg.set(k, d);
      }
    }
    seg.forEach((d, k) => {
      const m = d.match(/^M(-?\d+) (-?\d+)/); if (!m) return;
      out.push(`<path d="${d}" class="contour${k % 2 ? '' : ' major'}"/><text x="${+m[1] + 120}" y="${+m[2] - 60}" class="t-contour">${HD.z(k * 500)}</text>`);
    });
    cont = { key, out }; return out;
  }
  function draw2d(c) {
    const t = T(); if (!t) return;
    const x1 = t.x0 + (t.nx - 1) * t.step, y1 = t.y0 + (t.ny - 1) * t.step;
    c.bottom.push(`<rect x="${t.x0}" y="${t.y0}" width="${x1 - t.x0}" height="${y1 - t.y0}" class="ground"/>`);
    if (HD.state.site) c.out.push(`<rect x="${t.x0}" y="${t.y0}" width="${x1 - t.x0}" height="${y1 - t.y0}" class="hit ground-edge${HD.picked({ type: 'terrain', id: 'terrain' }) ? ' sel' : ''}" stroke-width="${Math.max(300, c.px * 22)}" data-ref="terrain|terrain|"><title>Edge of the ground: click to resize it</title></rect>`);
    contours(t).forEach((d) => c.bottom.push(d));
    t.cuts.forEach((q) => c.bottom.push(`<g class="cut${HD.picked({ type: 'cut', id: q.id }) ? ' sel' : ''}" data-ref="cut|${HD.esc(q.id)}|"><rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.d}"/><text x="${q.x + q.w / 2}" y="${q.y + q.d - 250}" class="t-open">${HD.esc(q.name)}</text></g>`));
    if (editing()) { // the points exist only while the Terrain tool is on; heights are written when there is room for them
      const sel = chosen(), room = t.step / c.px >= 40;
      for (let k = 0; k < t.z.length; k++) {
        const x = t.x0 + (k % t.nx) * t.step, y = t.y0 + Math.floor(k / t.nx) * t.step, on = sel.has('p' + k), r = Math.min(c.px * 8, t.step * 0.35);
        c.top.push(`<g class="tp${on ? ' sel' : ''}" data-ref="tpoint|p${k}|"><circle cx="${x}" cy="${y}" r="${r}"/>${room || (on && sel.size === 1) ? `<text x="${x}" y="${y - c.px * 12}" style="font-size:${c.px * 11}px">${HD.z(t.z[k])}</text>` : ''}</g>`);
      }
    }
  }
  function build3d(c) {
    const t = T(); if (!t) return;
    const x1 = t.x0 + (t.nx - 1) * t.step, y1 = t.y0 + (t.ny - 1) * t.step, xs = [x1], ys = [y1], lv = HD.state.house.levels;
    const base = Math.min(...t.z, ...lv.map((L) => L.z)) - 1500, s = Math.max(500, t.step > 2000 ? t.step / 2 : t.step); // one cell per height point is enough: the ground is straight in between
    for (let x = t.x0; x < x1; x += s) xs.push(x);
    for (let y = t.y0; y < y1; y += s) ys.push(y);
    // no ground where a floor or foundation lies below it
    const pits = [];
    lv.forEach((L) => L.zones.filter((z) => z.kind !== 'hole').forEach((z) => { if (Math.max(heightAt(z.x + z.w / 2, z.y + z.d / 2), ...HD.corners(z).map((p) => heightAt(p.x, p.y))) > L.z - L.slab - (z.depth || 0)) pits.push(z); }));
    const holes = HD.groundHoles ? HD.groundHoles() : []; // sunk pools (outdoor module)
    pits.concat(t.cuts, holes).forEach((p) => { xs.push(p.x, p.x + p.w); ys.push(p.y, p.y + p.d); });
    const own = pits.filter((p) => p.pts).map((p) => { // a floor with its own outline: its corners, and finer cells where a side is slanted
      const l = HD.shapeOf(p), n = Math.min(40, Math.ceil(Math.max(p.w, p.d) / 250)); l.forEach((k) => { xs.push(k.x); ys.push(k.y); });
      if (l.some((k, i) => { const m = l[(i + 1) % l.length]; return Math.abs(m.x - k.x) > 2 && Math.abs(m.y - k.y) > 2; })) for (let i = 1; i < n; i++) { xs.push(p.x + p.w * i / n); ys.push(p.y + p.d * i / n); }
      return l;
    }), plain = pits.filter((p) => !p.pts);
    // one light surface, kept until the ground or something dug into it changes
    const key = [shape(t), base, JSON.stringify([pits.map((p) => [p.x, p.y, p.w, p.d, p.pts]), t.cuts, holes])].join('|');
    c.keep(key, (geo) => {
      const within = (l, a, b) => l.filter((v) => v >= a && v <= b);
      geo.sheet(within(xs, t.x0, x1), within(ys, t.y0, y1), (x, y) => !plain.some((p) => inR(p, x, y)) && !own.some((l) => HD.inPoly(l, x, y)), (x, y, mx, my) => {
        const q = t.cuts.find((k) => inR(k, mx, my)), o = holes.find((k) => inR(k, mx, my)), g = heightAt(x, y); return o ? Math.min(o.z, g) : q ? Math.min(cutZ(q, y), g) : g;
      }, () => base);
    }, 'grass', { type: 'terrain', id: 'terrain' });
    t.cuts.forEach((q) => { const g = c.solid(); g.sheet([q.x, q.x + q.w], [q.y, q.y + q.d], () => true, (x, y) => cutZ(q, y) + 15, (x, y) => cutZ(q, y) - 60); c.add(g, 'concrete', { type: 'cut', id: q.id }); });
    if (editing()) { const sel = chosen(); c.balls(t.z.map((z, k) => ({ x: t.x0 + (k % t.nx) * t.step, y: t.y0 + Math.floor(k / t.nx) * t.step, z, on: sel.has('p' + k), ref: { type: 'tpoint', id: 'p' + k } }))); }
  }
  const find = (ref) => {
    const t = T(); if (!t) return null;
    if (ref.type === 'terrain') return t;
    if (ref.type === 'cut') return t.cuts.find((c) => c.id === ref.id) || null;
    if (ref.type === 'tpoint') { const k = +ref.id.slice(1); return k < t.z.length ? { k, get z() { return T().z[k]; }, set z(v) { T().z[k] = v; } } : null; }
    return null;
  };
  function fields(ref, q, f) {
    const t = T();
    if (ref.type === 'tpoint') {
      f.num('Ground height here', q.z, (v) => { q.z = v; });
      if (HD.selection().length < 2) f.info('Position', `x ${HD.len(t.x0 + (q.k % t.nx) * t.step)}, y ${HD.len(t.y0 + Math.floor(q.k / t.nx) * t.step)}`);
      return;
    }
    if (ref.type === 'cut') {
      f.text('Name', q.name, (v) => { q.name = v || 'Cut'; }); f.rect(q);
      f.num('Height at the back edge', q.z0, (v) => { q.z0 = v; }); f.num('Height at the street edge', q.z1, (v) => { q.z1 = v; });
      f.info('Slope', (Math.abs(q.z1 - q.z0) / q.d * 100).toFixed(0) + ' %');
      return;
    }
    const lv = HD.state.house.levels, b = HD.bounds(lv[lv.length - 1]), mid = (b.x0 + b.x1) / 2, back = Math.round(heightAt(mid, b.y0)), front = Math.round(heightAt(mid, b.y1));
    const even = (zb, zf) => { for (let k = 0; k < t.z.length; k++) t.z[k] = Math.round(zb + ((t.y0 + Math.floor(k / t.nx) * t.step - b.y0) / (b.y1 - b.y0)) * (zf - zb)); };
    f.info('Single points', 'Pick the Terrain tool on the Site tab (T), then drag a point up or down in either view, or click it and type a height. Ctrl-click or drag a box (2D, or 3D on the ground) to take several points; drag one of them and they all go up or down together.');
    f.num('Ground at the back wall', back, (v) => even(v, front)); f.num('Ground at the street wall', front, (v) => even(back, v));
    f.info('', 'Changing these two replaces all points with one even slope.');
    f.info('Size', `${HD.cm((t.nx - 1) * t.step)} × ${HD.len((t.ny - 1) * t.step)}`);
    f.info('', `Resize: click the edge of the green area on the Site tab (or the ground in 3D) and drag a square handle. Edges move in steps of ${HD.len(t.step)}, the height grid.`);
    f.button('Make the ground bigger', () => HD.extendGround(1)); // one grid step more on every side
    f.button('Smaller', () => HD.extendGround(-1));
    const lot = HD.state.house.site && HD.state.house.site.pts.length >= 3 ? HD.siteBounds() : null;
    f.button(lot ? 'Fit to the lot (+600 cm)' : 'Fit to the house (+600 cm)', () => HD.fitGroundTo(lot || HD.houseBounds(), 6000));
    f.button('Add a ramp or pit', () => { t.cuts.push({ id: HD.uid('c'), name: 'Cut', x: Math.round(b.x1 + 1000), y: Math.round(b.y0), w: 3000, d: 3000, z0: -4000, z1: -3000 }); });
  }
  // several points selected: shift them all, or make them one height (the shared field "Ground height here" sets each one)
  function groupFields(refs, f) {
    const qs = refs.map((r) => find(r)).filter(Boolean); if (!qs.length || refs[0].type !== 'tpoint') return;
    const zs = qs.map((q) => q.z), lo = Math.min(...zs), hi = Math.max(...zs);
    f.info('Lowest / highest', `${HD.z(lo)} / ${HD.z(hi)}`);
    f.num('Raise (+) or lower (−) all by', 0, (v) => qs.forEach((q) => { q.z += v; }));
    f.button('Level them at the average', () => { const a = Math.round(zs.reduce((x, z) => x + z, 0) / zs.length / 10) * 10; qs.forEach((q) => { q.z = a; }); });
  }
  HD.register({ id: 'terrain', groupFields, title: 'Terrain', global: true, normalise, draw2d, build3d, fields, find, types: ['terrain', 'cut', 'tpoint'], remove: (ref) => { if (ref.type === 'cut') { const t = T(); t.cuts = t.cuts.filter((c) => c.id !== ref.id); } } });
})(window.HD);
