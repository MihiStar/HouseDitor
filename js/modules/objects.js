/* Objects module: stairs, columns, chimney, sanitary ware, furniture. x / y is the corner before rotation around the centre. */
(function (HD) {
  'use strict';
  function draw2d(c) {
    const { L, out, sel } = c, lv = HD.state.house.levels, under = lv[lv.indexOf(L) - 1];
    // stairs that arrive here from the level below: shown, but edited on their own level
    if (under) under.items.filter((q) => q.kind === 'stairs' && Math.abs(under.z + Math.max(q.z0, q.z1) - L.z) < 100).forEach((q) => {
      const v = q.dir === 'n' || q.dir === 's'; let d = `M${q.x} ${q.y}h${q.w}v${q.d}h${-q.w}z`;
      for (let i = 1; i < q.steps; i++) d += v ? `M${q.x} ${q.y + (q.d * i) / q.steps}h${q.w}` : `M${q.x + (q.w * i) / q.steps} ${q.y}v${q.d}`;
      out.push(`<path d="${d}" class="thin arriving"/>`);
    });
    L.items.forEach((q) => {
      const on = HD.picked({ type: 'item', id: q.id, level: L.id }), s = [], { x, y, w, d } = q, cx = x + w / 2, cy = y + d / 2;
      s.push(`<rect x="${x}" y="${y}" width="${w}" height="${d}" class="it${q.kind === 'column' || q.kind === 'chimney' ? ' it-solid' : ''}"/>`);
      if (q.kind === 'stairs') {
        const v = q.dir === 'n' || q.dir === 's';
        for (let i = 1; i < q.steps; i++) s.push(v ? `<path d="M${x} ${y + (d * i) / q.steps}h${w}" class="thin"/>` : `<path d="M${x + (w * i) / q.steps} ${y}v${d}" class="thin"/>`);
        const [ex, ey] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[q.dir], l = (v ? d : w) / 2 - 80, k = 130, tx = cx + ex * l, ty = cy + ey * l;
        s.push(`<path d="M${cx - ex * l} ${cy - ey * l}L${tx} ${ty}M${tx - ex * k - ey * k} ${ty - ey * k - ex * k}L${tx} ${ty}L${tx - ex * k + ey * k} ${ty - ey * k + ex * k}" class="leaf"/>`);
        if (q.label && c.labels) s.push(`<text x="${cx}" y="${cy}" class="t-open halo"${v ? ` transform="rotate(-90 ${cx} ${cy})"` : ''}>${HD.esc(q.label)}</text>`);
      } else if (q.kind === 'bath') s.push(`<rect x="${x + 70}" y="${y + 70}" width="${Math.max(10, w - 140)}" height="${Math.max(10, d - 140)}" rx="${Math.min(w, d) / 3}" class="it"/>`);
      else if (q.kind === 'basin' || q.kind === 'wc') s.push(`<ellipse cx="${cx}" cy="${cy}" rx="${w * 0.34}" ry="${d * 0.34}" class="it"/>`);
      else if (q.kind === 'wardrobe') s.push(`<path d="M${x} ${y}l${w} ${d}M${x + w} ${y}l${-w} ${d}" class="thin"/>`);
      else if (q.kind === 'bed') s.push(`<path d="M${x} ${y + 450}h${w}" class="thin"/>`);
      out.push(`<g class="item${on ? ' sel' : ''}${q.est ? ' est' : ''}" data-ref="item|${HD.esc(q.id)}|${HD.esc(L.id)}"${q.rot ? ` transform="rotate(${q.rot} ${cx} ${cy})"` : ''}>${s.join('')}</g>`);
    });
  }
  // height of an object above its floor: its own, else the usual one for its kind (0 there = the full room height)
  HD.itemH = (q, L) => q.h || HD.ITEMS[q.kind][3] || L.h;
  const MAT = { column: 'plaster', chimney: 'brick', fireplace: 'brick', bath: 'white', basin: 'white', wc: 'white', radiator: 'white', boiler: 'dark' };
  function build3d(c) {
    const { L } = c;
    L.items.forEach((q) => {
      const g = c.solid(), ref = { type: 'item', id: q.id, level: L.id };
      if (q.kind === 'stairs') {
        const n = q.steps, up = q.z1 >= q.z0, dir = up ? q.dir : { n: 's', s: 'n', e: 'w', w: 'e' }[q.dir]; // always build upwards
        const lo = L.z + Math.min(q.z0, q.z1), rise = Math.abs(q.z1 - q.z0) / n;
        for (let i = 0; i < n; i++) {
          const z1 = lo + rise * (i + 1), z0 = Math.max(lo, z1 - rise - 180);
          if (dir === 'n' || dir === 's') { const t = q.d / n; g.box(q.x, dir === 's' ? q.y + i * t : q.y + q.d - (i + 1) * t, q.w, t, z0, z1); }
          else { const t = q.w / n; g.box(dir === 'e' ? q.x + i * t : q.x + q.w - (i + 1) * t, q.y, t, q.d, z0, z1); }
        }
        g.spin(q.x + q.w / 2, q.y + q.d / 2, q.rot); c.add(g, 'concrete', ref);
        return;
      }
      const { x, y, w, d } = q, roof = HD.state.house.roof; // built upright, then turned around the centre
      let h = HD.itemH(q, L);
      if (q.kind === 'chimney' && !q.h) h = c.last && roof && roof.on ? HD.roofTop() + 800 - L.z : L.h + L.slab; // ends 0.80 m above the ridge
      if (q.kind === 'table') {
        g.box(x, y, w, d, L.z + h - 40, L.z + h);
        for (const a of [0, 1]) for (const b of [0, 1]) g.box(x + 60 + a * (w - 180), y + 60 + b * (d - 180), 60, 60, L.z, L.z + h - 40);
      } else g.box(x, y, w, d, L.z, L.z + h);
      g.spin(x + w / 2, y + d / 2, q.rot); c.add(g, MAT[q.kind] || 'wood', ref);
    });
  }
  function fields(ref, q, f) {
    if (q.kind !== 'stairs') {
      const kinds = {}; Object.keys(HD.ITEMS).filter((k) => k !== 'stairs').forEach((k) => { kinds[k] = HD.ITEMS[k][0]; });
      f.select('Object', q.kind, kinds, (v) => { q.kind = v; });
    }
    f.rect(q);
    if (q.kind !== 'stairs') f.num('Height', HD.itemH(q, HD.level(ref.level)), (v) => { q.h = v; }, 20, 20000);
    f.num('Angle (°)', q.rot, (v) => { q.rot = ((v % 360) + 360) % 360; }, -3600, 3600, true);
    f.button('Rotate 90°', () => { q.rot = (q.rot + 90) % 360; });
    if (q.kind === 'stairs') {
      f.select('Walking direction', q.dir, { n: 'Towards the back', s: 'Towards the street', e: 'To the right', w: 'To the left' }, (v) => { q.dir = v; });
      f.num('Start height, from this floor', q.z0, (v) => { q.z0 = v; }); f.num('End height, from this floor', q.z1, (v) => { q.z1 = v; });
      f.num('Steps', q.steps, (v) => { q.steps = Math.round(v); }, 1, 60, true);
      f.info('Each step', `${Math.round(Math.abs(q.z1 - q.z0) / q.steps)} mm high, ${Math.round((q.dir === 'n' || q.dir === 's' ? q.d : q.w) / q.steps)} mm deep`);
      f.text('Label', q.label || '', (v) => { if (v) q.label = v; else delete q.label; });
    }
  }
  HD.register({ id: 'objects', title: 'Stairs and furniture', draw2d, build3d, fields, types: ['item'], under: true });
})(window.HD);
