/* Structure module: walls, doors, windows, floor slabs, floor openings and foundations. */
(function (HD) {
  'use strict';
  const { esc } = HD;

  // ---------- cutaway ("x-ray"), like in the Sims: for every room, the wall between it and the camera is built low ----------
  // On a 5 cm grid: walls are drawn in (low walls such as railings are not, they hide nothing), everything that cannot be
  // reached from the outside is inside the house. From points inside, a line goes towards the camera; the first wall it
  // meets is that room's front wall.
  HD.XRAY_H = 800; // height of a cut-away wall above its floor
  const xgrid = {};
  function xrayGrid(L) {
    const walls = L.walls.filter((w) => !(w.h && w.h < 1500)), key = JSON.stringify(walls.map((w) => [w.id, w.x1, w.y1, w.x2, w.y2, w.t]));
    if (xgrid[L.id] && xgrid[L.id].key === key) return xgrid[L.id];
    const G = 50, out = { key, G, walls, nx: 0, ny: 0 };
    if (walls.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      walls.forEach((w) => { x0 = Math.min(x0, w.x1, w.x2); y0 = Math.min(y0, w.y1, w.y2); x1 = Math.max(x1, w.x1, w.x2); y1 = Math.max(y1, w.y1, w.y2); });
      const X0 = x0 - 1000, Y0 = y0 - 1000, nx = Math.min(1500, Math.ceil((x1 - x0 + 2000) / G)), ny = Math.min(1500, Math.ceil((y1 - y0 + 2000) / G));
      const wid = new Int32Array(nx * ny), state = new Uint8Array(nx * ny); // wid: wall index + 1; state 1 = outside
      walls.forEach((w, k) => {
        const g = HD.wallGeo(w), e = Math.max(w.t / 2, G * 0.75);
        const i0 = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - e - X0) / G)), i1 = Math.min(nx - 1, Math.ceil((Math.max(w.x1, w.x2) + e - X0) / G));
        const j0 = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - e - Y0) / G)), j1 = Math.min(ny - 1, Math.ceil((Math.max(w.y1, w.y2) + e - Y0) / G));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = X0 + (i + 0.5) * G - w.x1, y = Y0 + (j + 0.5) * G - w.y1, u = x * g.ux + y * g.uy, v = x * g.nx + y * g.ny;
          if (Math.abs(v) < e && u > -e && u < g.len + e) wid[j * nx + i] = k + 1;
        }
      });
      const st = [];
      for (let i = 0; i < nx; i++) st.push(i, (ny - 1) * nx + i);
      for (let j = 0; j < ny; j++) st.push(j * nx, j * nx + nx - 1);
      while (st.length) {
        const k = st.pop(); if (state[k] || wid[k]) continue; state[k] = 1;
        const a = k % nx, c = (k - a) / nx;
        if (a > 0) st.push(k - 1); if (a < nx - 1) st.push(k + 1); if (c > 0) st.push(k - nx); if (c < ny - 1) st.push(k + nx);
      }
      Object.assign(out, { X0, Y0, nx, ny, wid, state, x0, y0, x1, y1 });
    }
    return (xgrid[L.id] = out);
  }
  // ids of the walls to cut on level L when the camera stands at plan point C (mm)
  HD.frontWalls = (L, C) => {
    const f = xrayGrid(L), hit = new Set();
    if (!f.nx || !C || (C.x > f.x0 && C.x < f.x1 && C.y > f.y0 && C.y < f.y1)) return hit; // seen from above: nothing to cut
    const { G, X0, Y0, nx, ny, wid, state } = f;
    for (let j = 1; j < ny; j += 3) for (let i = 1; i < nx; i += 3) {
      const k = j * nx + i; if (wid[k] || state[k]) continue; // only from inside the house
      let x = X0 + (i + 0.5) * G, y = Y0 + (j + 0.5) * G;
      const dx = C.x - x, dy = C.y - y, len = Math.hypot(dx, dy), sx = (dx / len) * G / 2, sy = (dy / len) * G / 2;
      for (let n = 0; n < 4 * (nx + ny); n++) {
        x += sx; y += sy;
        const a = Math.floor((x - X0) / G), b = Math.floor((y - Y0) / G);
        if (a < 0 || b < 0 || a >= nx || b >= ny) break;
        const q = wid[b * nx + a]; if (q) { hit.add(f.walls[q - 1].id); break; }
      }
    }
    return hit;
  };

  // top of a wall at plan point (x, y), as an absolute height
  const wallTop = (L, w, x, y) => {
    const roof = HD.roofUnder ? HD.roofUnder(x, y) : Infinity;
    if (w.h) return L.z + w.h;
    if ((w.toRoof || (w.ext && HD.roofFills && HD.roofFills(L))) && roof < Infinity) return Math.max(L.z + 50, roof);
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
  // the part of wall w (from, to along it) that is not inside the walls meeting its ends, minus a 5 cm frame
  HD.clearSpan = (L, w) => {
    const len = HD.wallGeo(w).len, inset = [0, 0];
    L.walls.forEach((k) => {
      if (k === w) return;
      [[w.x1, w.y1, 0], [w.x2, w.y2, 1]].forEach(([x, y, n]) => {
        const p = HD.project(k, x, y), lk = p.g.len;
        if (Math.abs(p.v) < k.t / 2 + 10 && p.u > -k.t / 2 - 10 && p.u < lk + k.t / 2 + 10) inset[n] = Math.max(inset[n], k.t / 2);
      });
    });
    return [Math.round(inset[0] + 50), Math.round(len - inset[1] - 50)];
  };
  // turn the part a..b of wall w into one panorama window: windows there go, doors there become terrace doors
  HD.makePanorama = (L, w, a, b) => {
    const [lo, hi] = HD.clearSpan(L, w); a = Math.max(lo, Math.min(a, b)); b = Math.min(hi, Math.max(a, b));
    if (b - a < 300) return null;
    const over = (p) => p.pos + p.w / 2 > a && p.pos - p.w / 2 < b, id = HD.uid('o');
    L.openings = L.openings.filter((p) => !(p.wall === w.id && over(p) && ['window', 'glass', 'panorama', 'opening'].includes(p.type)));
    L.openings.filter((p) => p.wall === w.id && over(p) && (p.type === 'door' || p.type === 'double')).forEach((p) => { p.type = 'terrace'; p.slide = true; p.sill = 0; p.h = L.h; p.w = Math.min(Math.max(p.w, 1600), b - a); p.pos = Math.round(HD.clamp(p.pos, a + p.w / 2, b - p.w / 2)); });
    L.openings.unshift({ id, wall: w.id, type: 'panorama', pos: Math.round((a + b) / 2), w: Math.round(b - a), h: L.h, sill: 0, hinge: -1, swing: 1 });
    return id;
  };

  function draw2d(c) {
    const { L, out, sel } = c;
    const cls = (type, q) => (HD.picked({ type, id: q.id, level: L.id }) ? ' sel' : '') + (q.est ? ' est' : '');
    const ref = (type, q) => `data-ref="${type}|${esc(q.id)}|${esc(L.id)}"`;
    const form = (z) => (z.pts ? `path d="${HD.pathOf(HD.shapeOf(z))}"` : `rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.d}"`);
    L.zones.filter((z) => z.kind === 'floor').forEach((z) => out.push(`<${form(z)} class="floor${cls('zone', z)}" ${c.mode === 'zone' ? ref('zone', z) : ''}/>`));
    L.zones.filter((z) => z.kind !== 'floor').forEach((z) => {
      out.push(`<${form(z)} class="zone z-${z.kind}${cls('zone', z)}" ${z.kind === 'hole' || c.mode === 'zone' ? ref('zone', z) : ''}/>`);
      if (z.kind === 'hole' && !z.pts) out.push(`<path d="M${z.x} ${z.y}L${z.x + z.w} ${z.y + z.d}M${z.x + z.w} ${z.y}L${z.x} ${z.y + z.d}" class="thin"/>`);
    });
    L.zones.forEach((z) => { if (HD.picked({ type: 'zone', id: z.id, level: L.id })) c.top.push(HD.sideLabels(HD.shapeOf(z), c.px)); });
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
      HD.openingsOf(L, w).slice().sort((p, q) => (q.type === 'panorama') - (p.type === 'panorama')).forEach((p) => { // panoramas first, so terrace doors in them stay clickable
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
        else if (p.type === 'panorama') { s.push(`<path d="M${a} ${-h}H${b}M${a} ${h}H${b}" class="win"/><path d="M${a} 0H${b}" class="glass pano"/>`); for (let u = a + 1000; u < b - 300; u += 1000) s.push(`<path d="M${u} ${-h}V${h}" class="jamb"/>`); }
        else if (p.type === 'terrace' && p.slide) { // sliding: the moving panel in front of the fixed one, arrow shows the way it opens
          const m = (a + b) / 2, k = h / 3, dir = p.hinge < 0 ? 1 : -1, ax = m + dir * p.w / 4;
          s.push(`<path d="M${a} ${-k}H${m + 40}M${m - 40} ${k}H${b}" class="leaf"/><path d="M${a} ${-k}H${m}M${m} ${k}H${b}" class="glass"/>`);
          s.push(`<path d="M${m - dir * p.w / 4} ${-h - 120}H${ax}M${ax - dir * 110} ${-h - 200}L${ax} ${-h - 120}L${ax - dir * 110} ${-h - 40}" class="swing"/>`);
        } else if (p.type === 'terrace') { leaf(p.hinge < 0 ? a : b, -p.hinge, p.w); s.push(`<path d="M${a} 0H${b}" class="glass"/>`); }
        else s.push(`<path d="M${a} ${-h}H${b}M${a} ${h}H${b}" class="win"/><path d="M${a} ${-h / 4}H${b}M${a} ${h / 4}H${b}" class="glass"/>`);
        if (c.labels) s.push(`<text x="${p.pos}" y="${-h - 70}" class="t-open halo">${Math.round(p.w / 10)}/${Math.round(p.h / 10)}</text>`);
        s.push(`<rect x="${a}" y="${-hh}" width="${p.w}" height="${2 * hh}" class="ophit${cls('opening', p)}" ${ref('opening', p)}/>`);
        out.push(`<g transform="translate(${w.x1} ${w.y1}) rotate(${ang})">${s.join('')}</g>`);
      });
    });
  }

  function build3d(c) {
    const { L } = c, front = c.xray ? HD.frontWalls(L, c.xray) : null;
    L.walls.forEach((w) => {
      const g = HD.wallGeo(w), u0 = -cornerExt(L, w, 1), u1 = g.len + cornerExt(L, w, 2), geo = c.solid(), low = front && front.has(w.id);
      const top = (u) => { const t = wallTop(L, w, w.x1 + g.ux * u, w.y1 + g.uy * u); return Math.min(t, low ? L.z + HD.XRAY_H : Infinity, c.trim ? L.z + L.h : Infinity); }; // trim: nothing above the rooms, for looking into the top level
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
        if (p.type === 'terrace') { // glass door: glass in a sturdy frame, set off the wall line so it sits in front of a panorama
          const off = (p.slide ? 70 : 40) * p.swing, sh = Object.assign({}, w, { x1: w.x1 + g.nx * off, y1: w.y1 + g.ny * off, x2: w.x2 + g.nx * off, y2: w.y2 + g.ny * off });
          const pc = (s, t, ua, ub, lo, hi) => clipped(s, Object.assign({}, sh, { t }), g, ua, ub, lo, Math.min(hi, top(ua)), Math.min(hi, top(ub)));
          const gl = c.solid(), fr = c.solid(), fw = 80, parts = p.slide ? [[a, (a + b) / 2 + 30]] : [[a, b]];
          if (p.slide) { // fixed half in the wall line, moving half in front
            const m = (a + b) / 2, fx = c.solid(), fg = c.solid(); piece(fg, 24, m - 30, b, z0, z1); piece(fx, 70, m - 30, m + fw - 30, z0, z1); piece(fx, 70, b - fw, b, z0, z1); piece(fx, 70, m - 30, b, z0, z0 + fw); piece(fx, 70, m - 30, b, z1 - fw, z1); c.add(fg, 'glass', r); c.add(fx, 'door', r);
          }
          parts.forEach(([ua, ub]) => { pc(gl, 24, ua, ub, z0, z1); pc(fr, 80, ua, ua + fw, z0, z1); pc(fr, 80, ub - fw, ub, z0, z1); pc(fr, 80, ua, ub, z0, z0 + fw); pc(fr, 80, ua, ub, z1 - fw, z1); });
          c.add(gl, 'glass', r); c.add(fr, 'door', r);
          return;
        }
        if (p.type === 'window' || p.type === 'glass' || p.type === 'panorama') {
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
    const cuts = holes.map(HD.shapeOf), slab = (l, ref) => { const geo = c.solid(); geo.shape(HD.region(l.map(HD.shapeOf), cuts), () => L.z, () => L.z - L.slab); c.add(geo, 'slab', ref); };
    if (HD.state.tool === 'zone') floors.forEach((z) => slab([z], { type: 'zone', id: z.id, level: L.id })); // Floors tool: each one can be clicked
    else if (floors.length) slab(floors, null);
    L.zones.filter((z) => z.kind === 'foundation').forEach((z) => {
      const geo = c.solid(); if (z.pts) geo.poly(HD.tidy(HD.shapeOf(z)), L.z - L.slab - z.depth, L.z - L.slab); else geo.box(z.x, z.y, z.w, z.d, L.z - L.slab - z.depth, L.z - L.slab);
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
        if (v === 'panorama') { q.sill = 0; q.h = L.h; }
        if (v === 'terrace') { q.sill = 0; if (q.slide == null) q.slide = true; } else delete q.slide;
      });
      if (q.type === 'terrace') f.select('Opens', q.slide ? 'slide' : 'swing', { slide: 'Sliding', swing: 'Swinging' }, (v) => { q.slide = v === 'slide'; });
      f.num('Width', q.w, (v) => { q.w = Math.min(v, Math.round(len)); fit(); }, 100); f.num('Height', q.h, (v) => { q.h = v; }, 100);
      f.num('Sill above floor', q.sill, (v) => { q.sill = v; }, 0);
      f.num('Centre, from wall start', q.pos, (v) => { q.pos = v; fit(); }, 0);
      if (q.type === 'door' || q.type === 'terrace') f.button(q.slide ? 'Slide the other way' : 'Swap hinge side', () => { q.hinge = -q.hinge; });
      if (q.type === 'door' || q.type === 'double' || (q.type === 'terrace' && !q.slide)) f.button('Open to the other side', () => { q.swing = -q.swing; });
      if (q.type === 'terrace' && q.slide) f.button('Panel on the other side', () => { q.swing = -q.swing; });
    } else if (ref.type === 'zone') {
      f.select('Type', q.kind, HD.ZONES, (v) => { q.kind = v; if (v === 'foundation') q.depth = q.depth || 1000; });
      f.rect(q); HD.shapeFields(q, f, 'A floor area');
      if (q.kind === 'foundation') f.num('Depth', q.depth, (v) => { q.depth = v; }, 100);
    }
  }
  HD.register({ id: 'structure', title: 'Walls and openings', fixed: true, draw2d, build3d, fields, types: ['wall', 'opening', 'zone'] });
})(window.HD);
