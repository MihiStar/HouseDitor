/* Structure module: walls, doors, windows, floor slabs, floor openings and foundations. */
(function (HD) {
  'use strict';
  const { esc } = HD;

  // top of a wall at plan point (x, y), as an absolute height
  const wallTop = (L, w, x, y) => {
    const roof = HD.roofUnder ? HD.roofUnder(x, y) : Infinity;
    if (w.h) return L.z + w.h;
    if (w.toRoof && roof < Infinity) return Math.max(L.z + 50, roof);
    return Math.max(L.z + 50, Math.min(L.z + L.h, roof));
  };
  // a wall that meets the end of another one at a corner is drawn on to the outer face
  const cornerExt = (L, w, end) => {
    const x = end === 1 ? w.x1 : w.x2, y = end === 1 ? w.y1 : w.y2, g = HD.wallGeo(w);
    let e = 0;
    L.walls.forEach((q) => {
      if (q === w) return;
      const k = HD.wallGeo(q);
      if (Math.abs(g.ux * k.uy - g.uy * k.ux) < 0.2) return;
      if (Math.hypot(q.x1 - x, q.y1 - y) < 20 || Math.hypot(q.x2 - x, q.y2 - y) < 20) e = Math.max(e, q.t / 2);
    });
    return e;
  };
  // prism from height lo up to a sloping top; where the top drops below lo the piece is cut short
  const clipped = (geo, w, g, a, b, lo, ha, hb) => {
    if (Math.max(ha, hb) <= lo + 5) return;
    if (ha < lo) { a += ((b - a) * (lo - ha)) / (hb - ha); ha = lo; } else if (hb < lo) { b -= ((b - a) * (lo - hb)) / (ha - hb); hb = lo; }
    geo.prism(w, g, a, b, lo, ha, hb);
  };
  HD.openingsOf = (L, w) => L.openings.filter((p) => p.wall === w.id);

  function draw2d(c) {
    const { L, out, sel } = c;
    const cls = (type, q) => (HD.same(sel, { type, id: q.id, level: L.id }) ? ' sel' : '') + (q.est ? ' est' : '');
    const ref = (type, q) => `data-ref="${type}|${esc(q.id)}|${esc(L.id)}"`;
    const rect = (z) => `x="${z.x}" y="${z.y}" width="${z.w}" height="${z.d}"`;
    L.zones.filter((z) => z.kind === 'floor').forEach((z) => out.push(`<rect ${rect(z)} class="floor${cls('zone', z)}" ${c.mode === 'zone' ? ref('zone', z) : ''}/>`));
    L.zones.filter((z) => z.kind !== 'floor').forEach((z) => {
      out.push(`<rect ${rect(z)} class="zone z-${z.kind}${cls('zone', z)}" ${z.kind === 'hole' || c.mode === 'zone' ? ref('zone', z) : ''}/>`);
      if (z.kind === 'hole') out.push(`<path d="M${z.x} ${z.y}L${z.x + z.w} ${z.y + z.d}M${z.x + z.w} ${z.y}L${z.x} ${z.y + z.d}" class="thin"/>`);
    });
    c.mid(); // objects are drawn under the walls
    const line = (w, width, k) => {
      const g = HD.wallGeo(w), a = cornerExt(L, w, 1), b = cornerExt(L, w, 2);
      return `<line x1="${w.x1 - g.ux * a}" y1="${w.y1 - g.uy * a}" x2="${w.x2 + g.ux * b}" y2="${w.y2 + g.uy * b}" stroke-width="${width}" class="${k}"`;
    };
    const low = (w) => w.h && w.h < 1500, o = 24;
    L.walls.forEach((w) => out.push(line(w, w.t, low(w) ? 'wl-low' : 'wl-ink') + '/>'));
    L.walls.forEach((w) => out.push(line(w, Math.max(8, w.t - 2 * o), (low(w) ? 'wl-lowfill' : 'wl-fill') + cls('wall', w)) + '/>'));
    L.walls.forEach((w) => out.push(line(w, Math.max(w.t, c.px * 12), 'hit') + ` ${ref('wall', w)}/>`));
    L.walls.forEach((w) => {
      const g = HD.wallGeo(w), ang = Math.atan2(g.uy, g.ux) * 180 / Math.PI, h = w.t / 2;
      HD.openingsOf(L, w).forEach((p) => {
        const a = p.pos - p.w / 2, b = p.pos + p.w / 2, s = [], hh = Math.max(h, c.px * 8);
        s.push(`<rect x="${a}" y="${-h - 4}" width="${p.w}" height="${w.t + 8}" class="gap"/>`);
        s.push(`<path d="M${a} ${-h}V${h}M${b} ${-h}V${h}" class="jamb"/>`);
        const leaf = (hu, dir, len) => {
          const v0 = p.swing * h, v1 = p.swing * (h + len), sweep = (dir > 0) === (p.swing > 0) ? 0 : 1;
          s.push(`<path d="M${hu} ${v0}V${v1}" class="leaf"/><path d="M${hu} ${v1}A${len} ${len} 0 0 ${sweep} ${hu + dir * len} ${v0}" class="swing"/>`);
        };
        if (p.type === 'door') leaf(p.hinge < 0 ? a : b, -p.hinge, p.w);
        else if (p.type === 'double') { leaf(a, 1, p.w / 2); leaf(b, -1, p.w / 2); }
        else if (p.type === 'garage') s.push(`<path d="M${a} 0H${b}" class="leaf"/>`);
        else if (p.type === 'opening') s.push(`<path d="M${a} ${-h}H${b}M${a} ${h}H${b}" class="swing"/>`);
        else s.push(`<path d="M${a} ${-h}H${b}M${a} ${h}H${b}" class="win"/><path d="M${a} ${-h / 4}H${b}M${a} ${h / 4}H${b}" class="glass"/>`);
        if (c.labels) s.push(`<text x="${p.pos}" y="${-h - 70}" class="t-open halo">${Math.round(p.w / 10)}/${Math.round(p.h / 10)}</text>`);
        s.push(`<rect x="${a}" y="${-hh}" width="${p.w}" height="${2 * hh}" class="ophit${cls('opening', p)}" ${ref('opening', p)}/>`);
        out.push(`<g transform="translate(${w.x1} ${w.y1}) rotate(${ang})">${s.join('')}</g>`);
      });
    });
  }

  function build3d(c) {
    const { L } = c;
    L.walls.forEach((w) => {
      const g = HD.wallGeo(w), u0 = -cornerExt(L, w, 1), u1 = g.len + cornerExt(L, w, 2), geo = c.solid();
      const top = (u) => wallTop(L, w, w.x1 + g.ux * u, w.y1 + g.uy * u);
      const ops = HD.openingsOf(L, w), cuts = [u0, u1];
      ops.forEach((p) => cuts.push(p.pos - p.w / 2, p.pos + p.w / 2));
      if (HD.roofUnder && !w.h) {
        for (let u = u0 + 50; u < u1; u += 50) { // bends where the roof cuts the wall
          const a = Math.max(u0, u - 50), b = Math.min(u1, u + 50);
          if (Math.abs(top(a) + ((top(b) - top(a)) * (u - a)) / (b - a) - top(u)) > 3) cuts.push(u);
        }
      }
      const us = [...new Set(cuts.map((u) => Math.round(HD.clamp(u, u0, u1))))].sort((a, b) => a - b);
      for (let i = 0; i < us.length - 1; i++) {
        const a = us[i], b = us[i + 1], m = (a + b) / 2, ta = top(a), tb = top(b);
        let z = L.z;
        ops.filter((p) => Math.abs(p.pos - m) < p.w / 2).sort((p, q) => p.sill - q.sill).forEach((p) => {
          const s = L.z + p.sill;
          if (s > z + 5) clipped(geo, w, g, a, b, z, Math.min(s, ta), Math.min(s, tb));
          z = Math.max(z, s + p.h);
        });
        clipped(geo, w, g, a, b, z, ta, tb);
      }
      c.add(geo, w.h && w.h < 1500 && w.t < 100 ? 'rail' : L.z < 0 && w.ext ? 'stone' : w.ext ? 'plaster' : 'inner', { type: 'wall', id: w.id, level: L.id });
      ops.forEach((p) => {
        if (p.type === 'opening') return;
        const a = p.pos - p.w / 2, b = p.pos + p.w / 2, z0 = L.z + p.sill, z1 = z0 + p.h, r = { type: 'opening', id: p.id, level: L.id };
        const thin = (t) => Object.assign({}, w, { t }), f = 60;
        // a piece between heights lo and hi, cut off where the roof is lower
        const piece = (s, t, ua, ub, lo, hi) => clipped(s, thin(t), g, ua, ub, lo, Math.min(hi, top(ua)), Math.min(hi, top(ub)));
        if (p.type === 'window' || p.type === 'glass') {
          const gl = c.solid(), fr = c.solid(), n = Math.max(1, Math.round(p.w / 1000));
          piece(gl, 24, a, b, z0, z1); c.add(gl, 'glass', r);
          piece(fr, 70, a, b, z0, z0 + f); piece(fr, 70, a, b, z1 - f, z1);
          for (let i = 0; i <= n; i++) { const u = a + f / 2 + ((p.w - f) * i) / n; piece(fr, 70, u - f / 2, u + f / 2, z0, z1); }
          c.add(fr, 'frame', r);
        } else {
          const d = c.solid();
          if (p.type === 'double') { piece(d, 50, a, p.pos - 6, z0, z1); piece(d, 50, p.pos + 6, b, z0, z1); } else piece(d, 50, a, b, z0, z1);
          c.add(d, p.type === 'garage' ? 'frame' : 'door', r);
        }
      });
    });
    const floors = L.zones.filter((z) => z.kind === 'floor'), holes = L.zones.filter((z) => z.kind === 'hole');
    const inside = (list, x, y) => list.some((z) => x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.d);
    if (floors.length) {
      const xs = [], ys = [], geo = c.solid();
      floors.concat(holes).forEach((z) => { xs.push(z.x, z.x + z.w); ys.push(z.y, z.y + z.d); });
      geo.sheet(xs, ys, (x, y) => inside(floors, x, y) && !inside(holes, x, y), () => L.z, () => L.z - L.slab);
      c.add(geo, 'slab', null);
    }
    L.zones.filter((z) => z.kind === 'foundation').forEach((z) => {
      const geo = c.solid(); geo.box(z.x, z.y, z.w, z.d, L.z - L.slab - z.depth, L.z - L.slab);
      c.add(geo, 'concrete', { type: 'zone', id: z.id, level: L.id });
    });
  }

  function fields(ref, q, f) {
    const L = HD.level(ref.level);
    if (ref.type === 'wall') {
      const g = HD.wallGeo(q);
      f.num('Length', Math.round(g.len), (v) => { q.x2 = Math.round(q.x1 + g.ux * v); q.y2 = Math.round(q.y1 + g.uy * v); }, 50);
      f.num('Thickness', q.t, (v) => { q.t = v; }, 20, 1500);
      f.num('Own height (0 = level height)', q.h || 0, (v) => { if (v >= 100) { q.h = v; delete q.toRoof; } else delete q.h; }, 0, 20000);
      f.check('Outer wall', q.ext, (v) => { if (v) q.ext = true; else delete q.ext; });
      f.check('Reaches up to the roof', q.toRoof, (v) => { if (v) { q.toRoof = true; delete q.h; } else delete q.toRoof; });
      f.num('Start x', q.x1, (v) => { q.x1 = v; }); f.num('Start y', q.y1, (v) => { q.y1 = v; });
      f.num('End x', q.x2, (v) => { q.x2 = v; }); f.num('End y', q.y2, (v) => { q.y2 = v; });
    } else if (ref.type === 'opening') {
      const len = HD.wallGeo(L.walls.find((k) => k.id === q.wall)).len, fit = () => { q.pos = Math.round(HD.clamp(q.pos, q.w / 2, len - q.w / 2)); };
      f.select('Type', q.type, HD.OPENINGS, (v) => {
        const glazed = v === 'window', was = q.type === 'window'; q.type = v;
        if (glazed && !was) { q.sill = 900; q.h = Math.min(q.h, 1500); } else if (!glazed && was) { q.h = q.h + q.sill; q.sill = 0; }
      });
      f.num('Width', q.w, (v) => { q.w = Math.min(v, Math.round(len)); fit(); }, 100); f.num('Height', q.h, (v) => { q.h = v; }, 100);
      f.num('Sill above floor', q.sill, (v) => { q.sill = v; }, 0);
      f.num('Centre, from wall start', q.pos, (v) => { q.pos = v; fit(); }, 0);
      if (q.type === 'door') f.button('Swap hinge side', () => { q.hinge = -q.hinge; });
      if (q.type === 'door' || q.type === 'double') f.button('Open to the other side', () => { q.swing = -q.swing; });
    } else if (ref.type === 'zone') {
      f.select('Type', q.kind, HD.ZONES, (v) => { q.kind = v; if (v === 'foundation') q.depth = q.depth || 1000; });
      f.rect(q);
      if (q.kind === 'foundation') f.num('Depth', q.depth, (v) => { q.depth = v; }, 100);
    }
  }
  HD.register({ id: 'structure', title: 'Walls and openings', fixed: true, draw2d, build3d, fields, types: ['wall', 'opening', 'zone'] });
})(window.HD);
