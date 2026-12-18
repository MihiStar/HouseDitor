/* Outdoor module: terraces (decks), pools, gazebos / pergolas, outdoor kitchen and lounge furniture.
 * Stored per level in L.outdoor. Like objects, x / y / w / d describe them upright and rot turns them around the centre.
 * Height: z (absolute, from the ±0.00 mark) when set; without it they sit on what is below them, automatically:
 * a deck on the sloping ground (or on a floor slab of its level), a pool sunk into the ground, the rest on a deck,
 * a floor slab of the level, or the ground. */
(function (HD) {
  'use strict';
  const { num, list, ID, flags, str } = HD.clean;
  // kind: [name, width, depth]
  const KINDS = HD.OUTDOOR = {
    deck: ['Terrace / deck', 4000, 3000], pool: ['Pool', 3500, 7000], gazebo: ['Gazebo / pergola', 3500, 3500],
    okitchen: ['Outdoor kitchen', 2400, 700], lounge: ['Lounge sofa', 2600, 2000], lounger: ['Sun lounger', 700, 2000],
    dining: ['Dining set', 2000, 1800], umbrella: ['Umbrella', 2800, 2800], firepit: ['Fire pit', 1000, 1000],
  };
  const SIDES = { '': 'No steps', n: 'Top side (in the plan)', s: 'Bottom side', e: 'Right side', w: 'Left side' };

  HD.normOutdoor = (l) => list(l, 500).filter((o) => Object.prototype.hasOwnProperty.call(KINDS, o.kind)).map((o) => {
    const q = flags(o, { id: ID(o.id, 'u'), kind: o.kind, x: num(o.x, 0), y: num(o.y, 0), w: num(o.w, 1000, 50, 60000), d: num(o.d, 1000, 50, 60000), rot: Number.isFinite(+o.rot) ? ((Math.round(+o.rot * 10) / 10) % 360 + 360) % 360 : 0 });
    if (o.z != null && Number.isFinite(+o.z)) q.z = num(o.z, 0);
    if (o.label) q.label = str(o.label, '', 60);
    if (q.kind === 'deck') { q.mat = o.mat === 'stone' ? 'stone' : 'wood'; q.rail = !!o.rail; q.steps = Object.prototype.hasOwnProperty.call(SIDES, o.steps) ? o.steps : ''; }
    if (q.kind === 'pool') q.depth = num(o.depth, 1500, 300, 4000);
    if (q.kind === 'gazebo') { q.h = num(o.h, 2600, 1800, 6000); q.roof = o.roof === 'solid' ? 'solid' : 'slats'; }
    return q;
  });

  // ---------- heights ----------
  const ground = (x, y) => (HD.groundAt && HD.state.house.terrain ? HD.groundAt(x, y) : 0);
  const centre = (q) => ({ x: q.x + q.w / 2, y: q.y + q.d / 2 });
  const inside = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.d; // upright rectangles (floor slabs)
  const onDeck = (L, q, x, y) => L.outdoor.filter((k) => k !== q && k.kind === 'deck' && HD.corners && insideTurned(k, x, y));
  function insideTurned(k, x, y) { const f = HD.frame(k), dx = x - f.cx, dy = y - f.cy, u = dx * f.ux + dy * f.uy, v = dx * f.vx + dy * f.vy; return Math.abs(u) < k.w / 2 && Math.abs(v) < k.d / 2; }
  const slab = (L, x, y) => L.zones.some((z) => z.kind === 'floor' && inside(z, x, y));
  // deck: its top; pool: its rim; everything else: where it stands
  HD.outBase = (L, q, seen) => {
    if (q.z != null) return q.z;
    const c = centre(q);
    if (q.kind === 'deck') return slab(L, c.x, c.y) ? L.z + 150 : Math.round(Math.max(...HD.corners(q).map((p) => ground(p.x, p.y))) + 150);
    if (q.kind === 'pool') return Math.round(ground(c.x, c.y));
    seen = seen || new Set([q]);
    const decks = onDeck(L, q, c.x, c.y).filter((k) => !seen.has(k));
    if (decks.length) return Math.max(...decks.map((k) => { seen.add(k); return HD.outBase(L, k, seen); }));
    if (slab(L, c.x, c.y)) return L.z;
    return Math.round(ground(c.x, c.y));
  };
  // ground is lowered inside sunk pools (terrain module asks for these); turned pools cut their outer box
  HD.groundHoles = () => {
    const out = [];
    HD.state.house.levels.forEach((L) => (L.outdoor || []).filter((q) => q.kind === 'pool').forEach((q) => {
      const c = centre(q), rim = HD.outBase(L, q); if (rim > ground(c.x, c.y) + 100) return; // raised pool: ground stays
      const ps = HD.corners(q), xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
      out.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys), z: rim - q.depth - 200 });
    }));
    return out;
  };

  // ---------- 2D ----------
  function draw2d(c) {
    const { L, out } = c;
    (L.outdoor || []).forEach((q) => {
      const on = HD.picked({ type: 'out', id: q.id, level: L.id }), { x, y, w, d } = q, cx = x + w / 2, cy = y + d / 2, s = [];
      const R = (a, b, ww, dd, k) => s.push(`<rect x="${a}" y="${b}" width="${ww}" height="${dd}" class="${k || 'od'}"/>`);
      if (q.kind === 'deck') {
        R(x, y, w, d, 'od od-deck' + (q.mat === 'stone' ? ' stone' : ''));
        let p = ''; if (q.mat === 'stone') { for (let u = x + 600; u < x + w; u += 600) p += `M${u} ${y}v${d}`; for (let v = y + 600; v < y + d; v += 600) p += `M${x} ${v}h${w}`; } else for (let u = x + 150; u < x + w; u += 150) p += `M${u} ${y}v${d}`;
        s.push(`<path d="${p}" class="od-thin"/>`);
        if (q.rail) R(x + 30, y + 30, w - 60, d - 60, 'od od-rail');
        if (q.steps) { const sw = Math.min(1200, (q.steps === 'n' || q.steps === 's' ? w : d) - 200), n = 3; for (let i = 0; i < n; i++) { const k = 300 * i; if (q.steps === 'n') R(cx - sw / 2, y - 300 - k, sw, 300); if (q.steps === 's') R(cx - sw / 2, y + d + k, sw, 300); if (q.steps === 'e') R(x + w + k, cy - sw / 2, 300, sw); if (q.steps === 'w') R(x - 300 - k, cy - sw / 2, 300, sw); } }
      } else if (q.kind === 'pool') { R(x, y, w, d, 'od od-stone'); R(x + 300, y + 300, Math.max(10, w - 600), Math.max(10, d - 600), 'od od-water'); }
      else if (q.kind === 'gazebo') {
        R(x, y, w, d, 'od od-dash'); [[x, y], [x + w - 150, y], [x + w - 150, y + d - 150], [x, y + d - 150]].forEach(([a, b]) => R(a, b, 150, 150, 'od od-post'));
        if (q.roof === 'slats') { let p = ''; for (let u = x + 300; u < x + w - 100; u += 300) p += `M${u} ${y}v${d}`; s.push(`<path d="${p}" class="od-thin"/>`); } else s.push(`<path d="M${x} ${y}L${x + w} ${y + d}M${x + w} ${y}L${x} ${y + d}" class="od-thin"/>`);
      } else if (q.kind === 'okitchen') { R(x, y, w, d); R(x + w - Math.min(800, w / 2) - 50, y + 80, Math.min(800, w / 2), Math.max(10, d - 160), 'od od-dark'); R(x + 300, y + 120, Math.min(600, w / 3), Math.max(10, d - 240)); }
      else if (q.kind === 'lounge') { R(x, y, w, Math.min(850, d)); R(x, y, Math.min(850, w), d); R(x + w * 0.45, y + d * 0.45, w * 0.35, d * 0.3); }
      else if (q.kind === 'lounger') { R(x, y, w, d); R(x + 50, y + 50, w - 100, Math.min(650, d / 3)); }
      else if (q.kind === 'dining') {
        const tw = w * 0.6, td = d * 0.45; R(cx - tw / 2, cy - td / 2, tw, td);
        for (let i = 0; i < 3; i++) { const u = cx - tw / 2 + tw * (i + 0.5) / 3 - 225; R(u, cy - td / 2 - 520, 450, 450); R(u, cy + td / 2 + 70, 450, 450); }
      } else if (q.kind === 'umbrella') s.push(`<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${d / 2}" class="od od-dash"/><path d="M${x} ${cy}H${x + w}M${cx} ${y}V${y + d}" class="od-thin"/><circle cx="${cx}" cy="${cy}" r="60" class="od"/>`);
      else if (q.kind === 'firepit') s.push(`<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${d / 2}" class="od od-stone"/><ellipse cx="${cx}" cy="${cy}" rx="${w / 2 - 150}" ry="${d / 2 - 150}" class="od od-dark"/>`);
      if (c.labels && ['deck', 'pool', 'gazebo'].includes(q.kind)) s.push(`<text x="${cx}" y="${cy + 60}" class="t-open halo">${HD.esc(q.label || KINDS[q.kind][0].split(' /')[0])} ${HD.z(HD.outBase(L, q))}</text>`);
      out.push(`<g class="outd${on ? ' sel' : ''}${q.est ? ' est' : ''}" data-ref="out|${HD.esc(q.id)}|${HD.esc(L.id)}"${q.rot ? ` transform="rotate(${q.rot} ${cx} ${cy})"` : ''}>${s.join('')}</g>`);
    });
  }

  // ---------- 3D ----------
  function build3d(c) {
    const { L } = c;
    (L.outdoor || []).forEach((q) => {
      const ref = { type: 'out', id: q.id, level: L.id }, parts = {}, P = (m) => (parts[m] = parts[m] || c.solid());
      const { x, y, w, d } = q, cx = x + w / 2, cy = y + d / 2, b = HD.outBase(L, q), f = HD.frame(q);
      const W = (lx, ly) => ({ x: f.cx + f.ux * (lx - cx) + f.vx * (ly - cy), y: f.cy + f.uy * (lx - cx) + f.vy * (ly - cy) }); // upright point -> real point
      const gr = (lx, ly) => { const p = W(lx, ly); return ground(p.x, p.y); };
      const ring = (m, a, bb, ww, dd, t, z0, z1) => { P(m).box(a, bb, ww, t, z0, z1); P(m).box(a, bb + dd - t, ww, t, z0, z1); P(m).box(a, bb + t, t, dd - 2 * t, z0, z1); P(m).box(a + ww - t, bb + t, t, dd - 2 * t, z0, z1); };
      if (q.kind === 'deck') {
        const T = b, mat = q.mat === 'stone' ? 'stone' : 'wood'; P(mat).box(x, y, w, d, T - 150, T);
        const nx = Math.max(1, Math.ceil(w / 2000)), ny = Math.max(1, Math.ceil(d / 2000));
        for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const px = x + 60 + (w - 120) * i / nx, py = y + 60 + (d - 120) * j / ny, g = gr(px, py); if (g < T - 170) P(mat === 'stone' ? 'concrete' : 'wood').box(px - 60, py - 60, 120, 120, g - 100, T - 150); }
        if (q.steps) {
          const vert = q.steps === 'n' || q.steps === 's', sw = Math.min(1200, (vert ? w : d) - 200), out = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[q.steps];
          const ex = q.steps === 'e' ? x + w : q.steps === 'w' ? x : cx, ey = q.steps === 's' ? y + d : q.steps === 'n' ? y : cy, fall = T - gr(ex + out[0] * 600, ey + out[1] * 600);
          const n = fall > 100 ? Math.ceil(fall / 175) : 0, rise = fall / Math.max(1, n);
          for (let i = 0; i < n; i++) {
            const top = T - rise * (i + 1), a = 300 * i, bx = vert ? cx - sw / 2 : out[0] > 0 ? ex + a : ex - a - 300, by = vert ? (out[1] > 0 ? ey + a : ey - a - 300) : cy - sw / 2;
            P(mat).box(bx, by, vert ? sw : 300, vert ? 300 : sw, Math.min(top - 150, gr(bx + 150, by + 150) - 50), top);
          }
        }
        if (q.rail) {
          const side = (k) => k !== q.steps, H = T + 1000, rails = [['n', x, y, w, 0], ['s', x, y + d, w, 0], ['w', x, y, 0, d], ['e', x + w, y, 0, d]];
          rails.filter(([k]) => side(k)).forEach(([, a, bb, lw, ld]) => {
            const len = lw || ld, n = Math.max(1, Math.ceil(len / 1500));
            for (let i = 0; i <= n; i++) { const px = a + (lw ? lw * i / n : 0), py = bb + (ld ? ld * i / n : 0); P('rail').box(px - 30, py - 30, 60, 60, T, H); }
            P('rail').box(a - 30, bb - 30, (lw || 0) + 60, (ld || 0) + 60, H - 60, H);
          });
        }
      } else if (q.kind === 'pool') {
        const Rz = b, D = q.depth, k = 300, raised = Rz > ground(cx, cy) + 100;
        ring('stone', x, y, w, d, k, Rz - 60, Rz + 40); // edge
        ring('tile', x + k, y + k, w - 2 * k, d - 2 * k, 150, Rz - D, Rz - 60); // basin walls
        P('tile').box(x + k, y + k, w - 2 * k, d - 2 * k, Rz - D - 200, Rz - D); // floor
        P('water').box(x + k + 150, y + k + 150, w - 2 * k - 300, d - 2 * k - 300, Rz - D, Rz - 150);
        if (raised) { const g = Math.min(...[[x, y], [x + w, y], [x + w, y + d], [x, y + d]].map(([a, bb]) => gr(a, bb))); ring('stone', x, y, w, d, k, g - 100, Rz - 60); }
      } else if (q.kind === 'gazebo') {
        const H = b + q.h;
        [[x, y], [x + w - 150, y], [x + w - 150, y + d - 150], [x, y + d - 150]].forEach(([a, bb]) => P('wood').box(a, bb, 150, 150, Math.min(b, gr(a + 75, bb + 75)), H));
        ring('wood', x, y, w, d, 120, H - 180, H);
        if (q.roof === 'slats') for (let u = x + 150; u < x + w - 150; u += 300) P('wood').box(u, y - 150, 60, d + 300, H, H + 140);
        else P('roof').box(x - 200, y - 200, w + 400, d + 400, H, H + 140);
      } else if (q.kind === 'okitchen') {
        P('stone').box(x, y, w, d, b, b + 860); P('concrete').box(x - 20, y - 20, w + 40, d + 40, b + 860, b + 900);
        const gw = Math.min(800, w / 2); P('dark').box(x + w - gw - 50, y + 80, gw, Math.max(50, d - 160), b + 900, b + 1050);
      } else if (q.kind === 'lounge') {
        const t = Math.min(850, d), u = Math.min(850, w);
        P('fabric').box(x, y, w, t, b, b + 420); P('fabric').box(x, y + t, u, d - t, b, b + 420);
        P('fabric').box(x, y, w, 180, b + 420, b + 780); P('fabric').box(x, y + 180, 180, d - 180, b + 420, b + 780);
        P('wood').box(x + w * 0.45, y + d * 0.45, w * 0.35, d * 0.3, b, b + 380);
      } else if (q.kind === 'lounger') {
        P('wood').box(x, y, w, d, b + 150, b + 330); P('fabric').box(x + 40, y + 40, w - 80, Math.min(650, d / 3), b + 330, b + 700);
      } else if (q.kind === 'dining') {
        const tw = w * 0.6, td = d * 0.45; P('wood').box(cx - tw / 2, cy - td / 2, tw, td, b + 720, b + 760); P('wood').box(cx - 60, cy - 60, 120, 120, b, b + 720);
        for (let i = 0; i < 3; i++) { const u = cx - tw / 2 + tw * (i + 0.5) / 3 - 225; [[cy - td / 2 - 520, cy - td / 2 - 520], [cy + td / 2 + 70, cy + td / 2 + 470]].forEach(([v, back]) => { P('wood').box(u, v, 450, 450, b, b + 450); P('wood').box(u, back, 450, 50, b + 450, b + 900); }); }
      } else if (q.kind === 'umbrella') {
        P('frame').box(cx - 30, cy - 30, 60, 60, b, b + 2400); P('fabric').box(x, y, w, d, b + 2300, b + 2350); P('stone').box(cx - 250, cy - 250, 500, 500, b, b + 80);
      } else if (q.kind === 'firepit') {
        ring('stone', x, y, w, d, 150, b, b + 400); P('dark').box(x + 150, y + 150, w - 300, d - 300, b, b + 250);
      }
      Object.entries(parts).forEach(([m, g]) => { g.spin(cx, cy, q.rot); c.add(g, m, ref); });
    });
  }

  // ---------- Edit tab ----------
  function fields(ref, q, f) {
    const L = HD.level(ref.level), kinds = {}; Object.keys(KINDS).forEach((k) => { kinds[k] = KINDS[k][0]; });
    f.select('Kind', q.kind, kinds, (v) => { q.kind = v; Object.assign(q, HD.normOutdoor([q])[0]); });
    f.rect(q);
    f.num('Angle (°)', q.rot, (v) => { q.rot = ((v % 360) + 360) % 360; }, -3600, 3600, true);
    const what = q.kind === 'deck' ? 'Top of the deck' : q.kind === 'pool' ? 'Top of the pool edge' : 'Stands at';
    f.check('Sits on the ground / deck below by itself', q.z == null, (v) => { if (v) delete q.z; else q.z = HD.outBase(L, q); });
    f.num(what + ', from ±0.00', HD.outBase(L, q), (v) => { q.z = v; });
    if (q.kind === 'deck') {
      f.select('Surface', q.mat, { wood: 'Wooden boards', stone: 'Stone tiles' }, (v) => { q.mat = v; });
      f.check('Railing', q.rail, (v) => { q.rail = v; });
      f.select('Steps down', q.steps, SIDES, (v) => { q.steps = v; });
    }
    if (q.kind === 'pool') f.num('Water depth', q.depth, (v) => { q.depth = v; }, 300, 4000);
    if (q.kind === 'gazebo') { f.num('Height', q.h, (v) => { q.h = v; }, 1800, 6000); f.select('Roof', q.roof, { slats: 'Pergola slats', solid: 'Solid roof' }, (v) => { q.roof = v; }); }
    f.text('Label', q.label || '', (v) => { if (v) q.label = v; else delete q.label; });
    f.button('Rotate 90°', () => { q.rot = (q.rot + 90) % 360; });
  }
  HD.register({ id: 'outdoor', title: 'Terrace, pool and garden', draw2d, build3d, fields, types: ['out'], under: true });
})(window.HD);
