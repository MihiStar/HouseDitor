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
    floor: ['Outdoor floor (drawn)', 3000, 3000], deck: ['Terrace / deck', 4000, 3000], pool: ['Pool', 3500, 7000], gazebo: ['Gazebo / pergola', 3500, 3500],
    okitchen: ['Outdoor kitchen', 2400, 700], lounge: ['Lounge sofa', 2600, 2000], lounger: ['Sun lounger', 700, 2000],
    dining: ['Dining set', 2000, 1800], umbrella: ['Umbrella', 2800, 2800], firepit: ['Fire pit', 1000, 1000],
  };
  HD.OUTMATS = { wood: 'Wooden boards', stone: 'Stone tiles', concrete: 'Concrete', grass: 'Grass pavers' };
  const SIDES = { '': 'No steps', n: 'Top side (in the plan)', s: 'Bottom side', e: 'Right side', w: 'Left side' };

  HD.normOutdoor = (l) => list(l, 500).filter((o) => Object.prototype.hasOwnProperty.call(KINDS, o.kind)).map((o) => {
    const q = flags(o, { id: ID(o.id, 'u'), kind: o.kind, x: num(o.x, 0), y: num(o.y, 0), w: num(o.w, 1000, 50, 60000), d: num(o.d, 1000, 50, 60000), rot: Number.isFinite(+o.rot) ? ((Math.round(+o.rot * 10) / 10) % 360 + 360) % 360 : 0 });
    if (o.z != null && Number.isFinite(+o.z)) q.z = num(o.z, 0);
    if (o.label) q.label = str(o.label, '', 60);
    if (q.kind === 'deck') { q.mat = o.mat === 'stone' ? 'stone' : 'wood'; q.rail = !!o.rail; q.steps = Object.prototype.hasOwnProperty.call(SIDES, o.steps) ? o.steps : ''; }
    if (q.kind === 'floor') { // outline: corners as fractions of the box (0..1), so moving, resizing and turning need nothing extra
      const pts = list(Array.isArray(o.pts) ? o.pts.map((p) => (Array.isArray(p) ? { u: p[0], v: p[1] } : p)) : [], 200).map((p) => [HD.clamp(Math.round(+p.u * 1e4) / 1e4 || 0, 0, 1), HD.clamp(Math.round(+p.v * 1e4) / 1e4 || 0, 0, 1)]);
      q.pts = pts.length >= 3 ? pts : [[0, 0], [1, 0], [1, 1], [0, 1]];
      q.mat = Object.prototype.hasOwnProperty.call(HD.OUTMATS, o.mat) ? o.mat : 'stone'; q.rail = !!o.rail;
    }
    if (q.kind === 'pool') q.depth = num(o.depth, 1500, 300, 4000);
    if (q.kind === 'gazebo') { q.h = num(o.h, 2600, 1800, 6000); q.roof = o.roof === 'solid' ? 'solid' : 'slats'; }
    return q;
  });

  // ---------- outlines ----------
  const turnPt = (q, lx, ly) => { const f = HD.frame(q), cx = q.x + q.w / 2, cy = q.y + q.d / 2; return { x: f.cx + f.ux * (lx - cx) + f.vx * (ly - cy), y: f.cy + f.uy * (lx - cx) + f.vy * (ly - cy) }; };
  // corners before turning (plan mm); a deck or other rectangle gives its four corners
  HD.outLocal = (q) => (q.kind === 'floor' ? q.pts.map(([u, v]) => ({ x: q.x + u * q.w, y: q.y + v * q.d })) : [{ x: q.x, y: q.y }, { x: q.x + q.w, y: q.y }, { x: q.x + q.w, y: q.y + q.d }, { x: q.x, y: q.y + q.d }]);
  HD.outPoly = (q) => HD.outLocal(q).map((p) => turnPt(q, p.x, p.y)); // real corners in the plan
  HD.outArea = (q) => Math.abs(HD.polyArea(HD.outLocal(q))) / 1e6; // m2
  // give an outdoor floor new real corners (keeps its turn: the box is fitted in its own direction)
  HD.setPoly = (q, world) => {
    const f = HD.frame(q), loc = world.map((p) => ({ u: (p.x - f.cx) * f.ux + (p.y - f.cy) * f.uy, v: (p.x - f.cx) * f.vx + (p.y - f.cy) * f.vy }));
    const u0 = Math.min(...loc.map((p) => p.u)), u1 = Math.max(...loc.map((p) => p.u)), v0 = Math.min(...loc.map((p) => p.v)), v1 = Math.max(...loc.map((p) => p.v));
    const w = Math.max(50, u1 - u0), d = Math.max(50, v1 - v0), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, cx = f.cx + f.ux * cu + f.vx * cv, cy = f.cy + f.uy * cu + f.vy * cv;
    Object.assign(q, { w: Math.round(w), d: Math.round(d), x: Math.round(cx - w / 2), y: Math.round(cy - d / 2), pts: loc.map((p) => [Math.round(((p.u - u0) / w) * 1e4) / 1e4, Math.round(((p.v - v0) / d) * 1e4) / 1e4]) });
  };

  // ---------- heights ----------
  const ground = (x, y) => (HD.groundAt && HD.state.house.terrain ? HD.groundAt(x, y) : 0);
  const centre = (q) => ({ x: q.x + q.w / 2, y: q.y + q.d / 2 });
  const inside = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.d; // upright rectangles (floor slabs)
  const FLOORS = ['deck', 'floor'];
  const onDeck = (L, q, x, y) => L.outdoor.filter((k) => k !== q && FLOORS.includes(k.kind) && (k.kind === 'floor' ? HD.inPoly(HD.outPoly(k), x, y) : insideTurned(k, x, y)));
  function insideTurned(k, x, y) { const f = HD.frame(k), dx = x - f.cx, dy = y - f.cy, u = dx * f.ux + dy * f.uy, v = dx * f.vx + dy * f.vy; return Math.abs(u) < k.w / 2 && Math.abs(v) < k.d / 2; }
  const slab = (L, x, y) => L.zones.some((z) => z.kind === 'floor' && inside(z, x, y));
  // deck: its top; pool: its rim; everything else: where it stands
  HD.outBase = (L, q, seen) => {
    if (q.z != null) return q.z;
    const c = centre(q);
    if (FLOORS.includes(q.kind)) return slab(L, c.x, c.y) ? L.z + 150 : Math.round(Math.max(...HD.outPoly(q).map((p) => ground(p.x, p.y))) + 150);
    if (q.kind === 'pool') return Math.round(ground(c.x, c.y));
    seen = seen || new Set([q]);
    const decks = onDeck(L, q, c.x, c.y).filter((k) => !seen.has(k));
    if (decks.length) return Math.max(...decks.map((k) => { seen.add(k); return HD.outBase(L, k, seen); }));
    if (slab(L, c.x, c.y)) return L.z;
    return Math.round(ground(c.x, c.y));
  };
  // posts under a raised deck or outdoor floor: on a grid of at most 2 m, inside the outline (points before turning)
  HD.outPosts = (L, q) => {
    if (q.kind === 'floor' && q.mat !== 'wood') return []; // stone, concrete and pavers sit on a solid base instead
    const T = HD.outBase(L, q), loc = HD.outLocal(q), out = [], nx = Math.max(1, Math.ceil(q.w / 2000)), ny = Math.max(1, Math.ceil(q.d / 2000));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const px = q.x + 60 + (q.w - 120) * i / nx, py = q.y + 60 + (q.d - 120) * j / ny, w = turnPt(q, px, py), g = ground(w.x, w.y);
      if (g < T - 170 && (q.kind !== 'floor' || HD.inPoly(loc, px, py))) out.push({ x: px, y: py, g });
    }
    if (q.kind === 'floor') loc.forEach((p) => { // and under every corner
      const cx = q.x + q.w / 2, cy = q.y + q.d / 2, l = Math.hypot(cx - p.x, cy - p.y) || 1, px = p.x + (cx - p.x) / l * 85, py = p.y + (cy - p.y) / l * 85, w = turnPt(q, px, py), g = ground(w.x, w.y);
      if (g < T - 170 && !out.some((k) => Math.hypot(k.x - px, k.y - py) < 500)) out.push({ x: px, y: py, g });
    });
    return out;
  };
  // solid base under a stone / concrete / paver floor: from the lowest ground under it up to the surface layer
  HD.outFill = (L, q) => {
    if (q.kind !== 'floor' || q.mat === 'wood') return null;
    const T = HD.outBase(L, q), th = q.mat === 'grass' ? 80 : 150, w = HD.outPoly(q), gs = w.map((p) => ground(p.x, p.y)), low = Math.min(...gs), avg = gs.reduce((a, b) => a + b, 0) / gs.length;
    if (T - th - low < 30) return null;
    return { z0: low - 100, z1: T - th, m3: Math.max(0, (T - th - avg) / 1000) * HD.outArea(q) };
  };
  const railLen = (q) => { if (!q.rail) return 0; const l = HD.outLocal(q); let s = 0; l.forEach((p, i) => { const k = l[(i + 1) % l.length]; s += Math.hypot(k.x - p.x, k.y - p.y); }); if (q.kind === 'deck' && q.steps) s -= q.steps === 'n' || q.steps === 's' ? q.w : q.d; return s / 1000; };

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

  // where to write the area: the centre of the surface, or of its biggest triangle when that falls outside (L shapes)
  function labelAt(l) {
    let A = 0, x = 0, y = 0;
    l.forEach((p, i) => { const k = l[(i + 1) % l.length], c = p.x * k.y - k.x * p.y; A += c; x += (p.x + k.x) * c; y += (p.y + k.y) * c; });
    const m = A ? { x: x / (3 * A), y: y / (3 * A) } : l[0];
    if (HD.inPoly(l, m.x, m.y)) return m;
    let best = null; HD.triangulate(l).forEach(([a, b, c]) => { const ar = Math.abs(HD.polyArea([l[a], l[b], l[c]])); if (!best || ar > best.ar) best = { ar, x: (l[a].x + l[b].x + l[c].x) / 3, y: (l[a].y + l[b].y + l[c].y) / 3 }; });
    return best || m;
  }
  // ---------- 2D ----------
  function draw2d(c) {
    const { L, out } = c;
    (L.outdoor || []).forEach((q) => {
      const on = HD.picked({ type: 'out', id: q.id, level: L.id }), { x, y, w, d } = q, cx = x + w / 2, cy = y + d / 2, s = [];
      const R = (a, b, ww, dd, k) => s.push(`<rect x="${a}" y="${b}" width="${ww}" height="${dd}" class="${k || 'od'}"/>`);
      const nums = () => { // area in the middle, length along every side
        const l = HD.outLocal(q), m = labelAt(l), fs = Math.max(150, Math.min(230, Math.sqrt(HD.outArea(q)) * 55));
        s.push(`<text x="${m.x}" y="${m.y - fs * 0.35}" class="t-open halo od-name" style="font-size:${fs * 0.8}px">${HD.esc(q.label || KINDS[q.kind][0].split(/ [/(]/)[0])} ${HD.z(HD.outBase(L, q))}</text><text x="${m.x}" y="${m.y + fs * 0.75}" class="t-room halo" style="font-size:${fs}px">${HD.outArea(q).toFixed(1)} m²</text>`);
        if (c.labels) l.forEach((p, i) => { const k = l[(i + 1) % l.length], len = Math.hypot(k.x - p.x, k.y - p.y); if (len < 300) return; const mx = (p.x + k.x) / 2, my = (p.y + k.y) / 2, ox = mx - m.x, oy = my - m.y, ol = Math.hypot(ox, oy) || 1; s.push(`<text x="${mx + ox / ol * 190}" y="${my + oy / ol * 190 + 55}" class="t-open halo od-len">${HD.cm(len)}</text>`); });
      };
      if (q.kind === 'floor') {
        const l = HD.outLocal(q); s.push(`<path d="M${l.map((p) => `${p.x} ${p.y}`).join('L')}Z" class="od od-deck od-${q.mat}"/>`);
        if (q.rail) s.push(`<path d="M${l.map((p) => `${p.x} ${p.y}`).join('L')}Z" class="od od-rail"/>`);
        nums();
      } else if (q.kind === 'deck') {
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
      if (q.kind === 'deck') nums();
      if (c.labels && ['pool', 'gazebo'].includes(q.kind)) s.push(`<text x="${cx}" y="${cy - 200}" class="t-open halo">${HD.esc(q.label || KINDS[q.kind][0].split(/ [/(]/)[0])} ${HD.z(HD.outBase(L, q))}</text>`);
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
        HD.outPosts(L, q).forEach((k) => P(mat === 'stone' ? 'concrete' : 'wood').box(k.x - 60, k.y - 60, 120, 120, k.g - 100, T - 150));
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
      } else if (q.kind === 'floor') {
        const T = b, mat = { wood: 'wood', stone: 'stone', concrete: 'concrete', grass: 'grass' }[q.mat], th = q.mat === 'grass' ? 80 : 150, l = HD.outLocal(q);
        P(mat).poly(l, T - th, T);
        const fill = HD.outFill(L, q); if (fill) P('concrete').poly(l, fill.z0, fill.z1);
        HD.outPosts(L, q).forEach((k) => P(q.mat === 'wood' ? 'wood' : 'concrete').box(k.x - 60, k.y - 60, 120, 120, k.g - 100, T - th));
        if (q.rail) l.forEach((p, i) => {
          const k = l[(i + 1) % l.length], len = Math.hypot(k.x - p.x, k.y - p.y); if (len < 50) return;
          const wl = { x1: p.x, y1: p.y, x2: k.x, y2: k.y, t: 60 }, g = HD.wallGeo(wl), n = Math.max(1, Math.ceil(len / 1500));
          P('rail').prism(wl, g, 0, len, T + 940, T + 1000, T + 1000);
          for (let j = 0; j < n; j++) { const u = len * j / n; P('rail').prism(wl, g, Math.max(0, u - 30), Math.min(len, u + 30), T, T + 1000, T + 1000); }
        });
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
    const what = q.kind === 'deck' ? 'Top of the deck' : q.kind === 'floor' ? 'Top of the floor' : q.kind === 'pool' ? 'Top of the pool edge' : 'Stands at';
    f.check('Sits on the ground / deck below by itself', q.z == null, (v) => { if (v) delete q.z; else q.z = HD.outBase(L, q); });
    f.num(what + ', from ±0.00', HD.outBase(L, q), (v) => { q.z = v; });
    if (q.kind === 'floor') {
      f.select('Surface', q.mat, HD.OUTMATS, (v) => { q.mat = v; });
      f.check('Railing', q.rail, (v) => { q.rail = v; });
      f.info('Area', `${HD.outArea(q).toFixed(2)} m², ${q.pts.length} corners`);
      if (HD.cornerTable) HD.cornerTable(f, HD.outPoly(q), (pts) => HD.setPoly(q, pts), 'An outdoor floor');
      f.info('', 'Drag a corner to move it, ＋ adds a corner in the middle of a side, － removes one. The whole floor moves, turns and scales like other objects.');
    }
    if (q.kind === 'deck') {
      f.info('Area', `${HD.outArea(q).toFixed(2)} m²`);
      f.select('Surface', q.mat, { wood: 'Wooden boards', stone: 'Stone tiles' }, (v) => { q.mat = v; });
      f.check('Railing', q.rail, (v) => { q.rail = v; });
      f.select('Steps down', q.steps, SIDES, (v) => { q.steps = v; });
    }
    if (q.kind === 'pool') f.num('Water depth', q.depth, (v) => { q.depth = v; }, 300, 4000);
    if (q.kind === 'gazebo') { f.num('Height', q.h, (v) => { q.h = v; }, 1800, 6000); f.select('Roof', q.roof, { slats: 'Pergola slats', solid: 'Solid roof' }, (v) => { q.roof = v; }); }
    f.text('Label', q.label || '', (v) => { if (v) q.label = v; else delete q.label; });
    f.button('Rotate 90°', () => { q.rot = (q.rot + 90) % 360; });
  }
  // ---------- quantities: every outdoor floor, totals per surface, and what to order ----------
  // per m2: boards 14.5 cm + 5 mm gap, joists every 40 cm, tiles 60 x 60, pavers 40 x 60, concrete 15 cm thick
  HD.outdoorCalc = (house) => {
    const rows = [], tot = {}, waste = (house.calc && house.calc.waste) != null ? house.calc.waste : 10, k = 1 + waste / 100;
    house.levels.forEach((L) => (L.outdoor || []).filter((q) => FLOORS.includes(q.kind) || q.kind === 'pool').forEach((q) => {
      const area = HD.outArea(q), l = HD.outLocal(q); let edge = 0; l.forEach((p, i) => { const n = l[(i + 1) % l.length]; edge += Math.hypot(n.x - p.x, n.y - p.y) / 1000; });
      const fl = q.kind === 'pool' ? null : HD.outFill(L, q), r = { level: L.name, id: q.id, kind: q.kind, name: q.label || KINDS[q.kind][0].split(/ [/(]/)[0], mat: q.kind === 'pool' ? 'pool' : q.mat, area, edge, z: HD.outBase(L, q), posts: q.kind === 'pool' ? 0 : HD.outPosts(L, q).length, rail: railLen(q), fill: fl ? fl.m3 : 0 };
      if (q.kind === 'pool') { const iw = Math.max(0, q.w - 900) / 1000, id = Math.max(0, q.d - 900) / 1000; r.volume = iw * id * (q.depth - 150) / 1000; }
      rows.push(r);
      if (q.kind !== 'pool') { const t = tot[r.mat] = tot[r.mat] || { area: 0, posts: 0, rail: 0, fill: 0 }; t.area += area; t.posts += r.posts; t.rail += r.rail; t.fill += r.fill; }
    }));
    const est = [], up = (v) => Math.ceil(v * k);
    if (tot.wood) est.push(['Deck boards (14.5 cm)', up(tot.wood.area / 0.15), 'm'], ['Joists (every 40 cm)', up(tot.wood.area / 0.4), 'm']);
    if (tot.stone) est.push(['Stone tiles 60 × 60 cm', up(tot.stone.area / 0.36), 'pieces']);
    if (tot.concrete) est.push(['Concrete, 15 cm thick', Math.ceil(tot.concrete.area * 0.15 * k * 10) / 10, 'm³']);
    if (tot.grass) est.push(['Grass pavers 40 × 60 cm', up(tot.grass.area / 0.24), 'pieces']);
    const fill = Object.values(tot).reduce((a, t) => a + t.fill, 0);
    if (fill) est.push(['Base under stone / concrete (fill)', Math.ceil(fill * k * 10) / 10, 'm³']);
    const posts = Object.values(tot).reduce((a, t) => a + t.posts, 0), rail = Object.values(tot).reduce((a, t) => a + t.rail, 0);
    if (posts) est.push(['Posts 12 × 12 cm', posts, 'pieces']); if (rail) est.push(['Railing', up(rail), 'm']);
    return { rows, tot, est, waste, area: Object.values(tot).reduce((a, t) => a + t.area, 0) };
  };
  function housePanel(f) {
    const c = HD.outdoorCalc(HD.state.house), h = HD.state.house;
    if (!c.rows.length) { f.info('', 'No terraces, decks, outdoor floors or pools yet. Draw one with the Outdoor floor tool (O) or pick it from the Outdoor list.'); return; }
    f.table(['Where', 'Surface', 'Area', 'Height'], c.rows.map((r) => [`${r.name} · ${r.level.split(' (')[0]}`, r.kind === 'pool' ? `Pool, ${r.volume.toFixed(1)} m³` : HD.OUTMATS[r.mat] || r.mat, `${r.area.toFixed(2)} m²`, HD.z(r.z)]), (i) => { const r = c.rows[i], L = h.levels.find((k) => k.name === r.level && k.outdoor.some((q) => q.id === r.id)); if (L) HD.select({ type: 'out', id: r.id, level: L.id }); });
    f.table(['Surface', 'Area', 'Posts', 'Railing'], Object.entries(c.tot).map(([m, t]) => [HD.OUTMATS[m] || m, `${t.area.toFixed(2)} m²`, String(t.posts), t.rail ? HD.len(t.rail * 1000) : '–']).concat([['All', `${c.area.toFixed(2)} m²`, '', '']]));
    f.num('Waste and cutting (%)', c.waste, (v) => { h.calc = Object.assign({}, h.calc, { waste: v }); }, 0, 100, true);
    if (c.est.length) f.table(['To order (estimate)', 'Amount', ''], c.est.map(([a, n, u]) => [a, String(n), u]));
    f.info('', 'A rough estimate from the areas, not a builder\'s quote: check sizes with your supplier.');
  }
  const normalise = (h, src) => { const w = src.calc && Number.isFinite(+src.calc.waste) ? HD.clamp(Math.round(+src.calc.waste), 0, 100) : null; if (w != null) h.calc = { waste: w }; };
  HD.register({ id: 'outdoor', title: 'Terrace, pool and garden', draw2d, build3d, fields, housePanel, normalise, types: ['out'], under: true });
})(window.HD);
