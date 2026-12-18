/* Site module: the lot (property boundary), what stands on its sides (fence, wall, hedge, gates), the setback line
 * that buildings must keep from the boundary, and paths / driveways lying on the ground.
 * Stored in house.site, plan millimetres like everything else. Edited in the Site tab (HD.state.site). */
(function (HD) {
  'use strict';
  const { num, list, ID } = HD.clean, S = HD.state;
  const SIDEKINDS = HD.SIDEKINDS = { none: 'Nothing (boundary only)', fence: 'Fence', wall: 'Wall', hedge: 'Hedge' };
  const PATHMATS = HD.PATHMATS = { gravel: 'Gravel', concrete: 'Concrete', pavers: 'Pavers' };
  const site = () => S.house && S.house.site;
  const ground = (x, y) => (HD.groundAt && S.house.terrain ? HD.groundAt(x, y) : 0);
  const pt = (p) => ({ x: num(p && p.x, 0), y: num(p && p.y, 0) });

  function normalise(h, src) {
    const s = src.site || {}, pts = list(s.pts, 200).map(pt);
    h.site = {
      pts: pts.length >= 3 ? pts : [],
      setback: num(s.setback, 3000, 0, 50000), pinned: !!s.pinned, // pinned: the lot cannot be moved or turned, corner 1 stays
      sides: (pts.length >= 3 ? pts : []).map((_, i) => side((Array.isArray(s.sides) && s.sides[i]) || {})),
      paths: list(s.paths, 200).map((q) => ({ id: ID(q.id, 'pa'), pts: list(q.pts, 200).map(pt), mat: Object.prototype.hasOwnProperty.call(PATHMATS, q.mat) ? q.mat : 'gravel' })).filter((q) => q.pts.length >= 3),
    };
  }
  const side = (o) => ({ kind: Object.prototype.hasOwnProperty.call(SIDEKINDS, o.kind) ? o.kind : 'none', h: num(o.h, 1500, 200, 4000), gates: list(o.gates, 20).map((g) => ({ pos: num(g.pos, 1000, 0), w: num(g.w, 1000, 500, 10000), car: !!g.car })) });

  // ---------- numbers ----------
  const edges = (pts) => pts.map((p, i) => { const k = pts[(i + 1) % pts.length]; return { a: p, b: k, len: Math.hypot(k.x - p.x, k.y - p.y) }; });
  // inside angle at each corner, degrees
  const angles = (pts) => { const s = Math.sign(HD.polyArea(pts)) || 1; return pts.map((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], v1 = Math.atan2(a.y - p.y, a.x - p.x), v2 = Math.atan2(b.y - p.y, b.x - p.x); let d = (v1 - v2) * 180 / Math.PI * s; d = ((d % 360) + 360) % 360; return d; }); };
  HD.lotInfo = () => {
    const s = site(); if (!s || s.pts.length < 3) return null;
    return { area: Math.abs(HD.polyArea(s.pts)) / 1e6, edges: edges(s.pts), angles: angles(s.pts), perimeter: edges(s.pts).reduce((a, e) => a + e.len, 0) / 1000 };
  };
  // the boundary moved inward by d: each side shifted, neighbours meet again
  HD.insetPoly = (pts, d) => {
    if (!d || pts.length < 3) return pts.slice();
    const s = Math.sign(HD.polyArea(pts)) || 1, L = pts.map((p, i) => { const k = pts[(i + 1) % pts.length], l = Math.hypot(k.x - p.x, k.y - p.y) || 1, nx = -(k.y - p.y) / l * s, ny = (k.x - p.x) / l * s; return { x: p.x + nx * d, y: p.y + ny * d, dx: k.x - p.x, dy: k.y - p.y }; });
    return L.map((b, i) => { const a = L[(i + L.length - 1) % L.length], den = a.dx * b.dy - a.dy * b.dx; if (Math.abs(den) < 1e-6) return { x: b.x, y: b.y }; const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / den; return { x: a.x + a.dx * t, y: a.y + a.dy * t }; });
  };
  // the house, pools and gazebos must stay inside the setback line
  HD.siteViolations = () => {
    const s = site(); if (!s || s.pts.length < 3) return [];
    const ok = s.setback ? HD.insetPoly(s.pts, s.setback) : s.pts, out = [];
    S.house.levels.forEach((L) => {
      const ws = L.walls.filter((w) => w.ext).length ? L.walls.filter((w) => w.ext) : L.walls, bad = [];
      ws.forEach((w) => [[w.x1, w.y1], [w.x2, w.y2]].forEach(([x, y]) => { if (!HD.inPoly(ok, x, y)) bad.push({ x, y }); }));
      if (bad.length) out.push({ what: 'House walls · ' + L.name, pts: bad });
      (L.outdoor || []).filter((q) => q.kind === 'pool' || q.kind === 'gazebo').forEach((q) => { const b = HD.outPoly(q).filter((p) => !HD.inPoly(ok, p.x, p.y)); if (b.length) out.push({ what: HD.OUTDOOR[q.kind][0] + ' · ' + L.name, pts: b, ref: { type: 'out', id: q.id, level: L.id } }); });
    });
    return out;
  };
  // outer box of all levels together
  HD.houseBounds = () => { const bs = S.house.levels.filter((L) => L.walls.length).map(HD.bounds); if (!bs.length) return HD.bounds(HD.level()); return { x0: Math.min(...bs.map((b) => b.x0)), x1: Math.max(...bs.map((b) => b.x1)), y0: Math.min(...bs.map((b) => b.y0)), y1: Math.max(...bs.map((b) => b.y1)) }; };
  // what the Site tab shows when fitted: the lot, or the house with room around it
  HD.siteBounds = () => { const s = site(); if (s && s.pts.length >= 3) { const xs = s.pts.map((p) => p.x), ys = s.pts.map((p) => p.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; } const b = HD.houseBounds(); return { x0: b.x0 - 8000, x1: b.x1 + 8000, y0: b.y0 - 8000, y1: b.y1 + 8000 }; };
  // the ground always covers the lot plus 6 m
  HD.fitGround = () => { const s = site(); if (!s || s.pts.length < 3 || !HD.coverGround) return; const xs = s.pts.map((p) => p.x), ys = s.pts.map((p) => p.y); HD.coverGround({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }, 6000); };
  HD.setLot = (pts) => { const s = site(); s.pts = pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })); s.sides = s.pts.map((_, i) => s.sides[i] || side({})); HD.fitGround(); };
  HD.addPath = (pts) => { const id = HD.uid('pa'); site().paths.push({ id, pts: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })), mat: 'gravel' }); return id; };
  // corners of the lot or a path after a drag: points that landed on a neighbour are merged (that removes a corner)
  HD.mergeCorners = (pts, sides) => {
    for (let i = 0; i < pts.length && pts.length > 3; i++) { const k = (i + 1) % pts.length; if (Math.hypot(pts[k].x - pts[i].x, pts[k].y - pts[i].y) < 150) { pts.splice(k, 1); if (sides) sides.splice(k, 1); i--; } }
  };
  // a side's length typed in: its end corner moves along the side, the others stay
  // ---------- placement: corner 1 and the direction of side 1 hold the lot in place ----------
  const dirOf = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  // turn and shift the whole lot so corner 1 is at (x, y) and side 1 points at deg (0° = to the right in the plan, 90° = down, towards the street)
  HD.placeLot = (x, y, deg) => {
    const st = site(), p0 = st.pts[0], rot = deg * Math.PI / 180 - dirOf(st.pts[0], st.pts[1]), c = Math.cos(rot), s = Math.sin(rot), ox = p0.x, oy = p0.y;
    st.pts.forEach((p) => { const dx = p.x - ox, dy = p.y - oy; p.x = Math.round(x + dx * c - dy * s); p.y = Math.round(y + dx * s + dy * c); });
    HD.fitGround();
  };
  HD.lotPlacement = () => { const st = site(); if (!st || st.pts.length < 3) return null; let d = dirOf(st.pts[0], st.pts[1]) * 180 / Math.PI; d = ((d % 360) + 360) % 360; return { x: st.pts[0].x, y: st.pts[0].y, deg: Math.round(d * 100) / 100 }; };
  // run an edit, then put corner 1 and side 1's direction back: typed lengths and angles never shift or turn the lot
  const keep = (fn) => { const before = HD.lotPlacement(); const r = fn(); if (before && r !== false) HD.placeLot(before.x, before.y, before.deg); return r; };
  // a side's length typed in: the corners after it move along that side, so no other side turns; the last side closes
  HD.setSideLength = (i, len) => keep(() => {
    const s = site(), n = s.pts.length, a = s.pts[i], b = s.pts[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / l * (len - l), dy = (b.y - a.y) / l * (len - l);
    if (i === n - 1) { s.pts[i].x = Math.round(s.pts[i].x - dx); s.pts[i].y = Math.round(s.pts[i].y - dy); return true; } // the last side: its start corner moves back along it
    for (let k = i + 1; k < n; k++) { s.pts[k].x = Math.round(s.pts[k].x + dx); s.pts[k].y = Math.round(s.pts[k].y + dy); }
    return true;
  });

  // a corner angle typed in: the side after the corner turns (lengths stay), the corners after it follow,
  // and the side back to the start closes the lot. At the first and last corner the side before them closes instead.
  HD.setCornerAngle = (i, deg) => keep(() => cornerAngle(i, deg));
  const cornerAngle = (i, deg) => {
    const st = site(), n = st.pts.length; if (n < 3 || !(deg > 1 && deg < 359)) return false;
    const shift = i === 0 ? 2 : i === n - 1 ? 1 : 0; // turn the list so the corner is not first or last
    const P = st.pts.slice(shift).concat(st.pts.slice(0, shift)), j = (i - shift + n) % n, s0 = Math.sign(HD.polyArea(P)) || 1;
    const len = P.map((p, k) => Math.hypot(P[(k + 1) % n].x - p.x, P[(k + 1) % n].y - p.y)), dir = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    const turn = P.map((p, k) => { const a = dir(P[(k + n - 1) % n], p), b = dir(p, P[(k + 1) % n]); let t = b - a; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; return t; }); // turning at each corner
    turn[j] = s0 * (Math.PI - deg * Math.PI / 180); // inside angle -> turn
    let a = dir(P[j - 1], P[j]);
    for (let k = j; k < n - 1; k++) { a += turn[k]; P[k + 1] = { x: Math.round(P[k].x + Math.cos(a) * len[k]), y: Math.round(P[k].y + Math.sin(a) * len[k]) }; }
    const back = P.slice(n - shift).concat(P.slice(0, n - shift)); back.forEach((p, k) => { st.pts[k].x = p.x; st.pts[k].y = p.y; });
    HD.fitGround(); return true;
  };
  // ---------- adding and removing corners (buttons in the panels) ----------
  // lot: remove corner i (the side before it now runs to the next corner and keeps its fence / gates)
  HD.removeLotCorner = (i) => {
    const st = site(), n = st.pts.length; if (n <= 3) return false;
    const before = (i + n - 1) % n, gates = st.sides[i].gates, offset = Math.hypot(st.pts[i].x - st.pts[before].x, st.pts[i].y - st.pts[before].y);
    st.sides[before].gates.push(...gates.map((g) => Object.assign({}, g, { pos: Math.round(g.pos + offset) }))); // gates of the removed side move over
    st.pts.splice(i, 1); st.sides.splice(i, 1); return true;
  };
  // lot: split side i in the middle; the new corner can then be dragged or its angle typed
  HD.splitLotSide = (i) => {
    const st = site(), n = st.pts.length, a = st.pts[i], b = st.pts[(i + 1) % n], half = Math.hypot(b.x - a.x, b.y - a.y) / 2, sd = st.sides[i];
    const second = { kind: sd.kind, h: sd.h, gates: sd.gates.filter((g) => g.pos > half).map((g) => Object.assign({}, g, { pos: Math.round(g.pos - half) })) };
    sd.gates = sd.gates.filter((g) => g.pos <= half);
    st.pts.splice(i + 1, 0, { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }); st.sides.splice(i + 1, 0, second); return true;
  };
  // the same for any outline (paths, outdoor floors): pts in, new pts out
  HD.polyRemove = (pts, i) => (pts.length <= 3 ? pts : pts.filter((_, k) => k !== i));
  HD.polySplit = (pts, i) => { const a = pts[i], b = pts[(i + 1) % pts.length]; return pts.slice(0, i + 1).concat([{ x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }], pts.slice(i + 1)); };
  // small buttons for the tables, made here because the panel helpers only make whole rows
  const mini = (text, title, fn, off) => { const b = document.createElement('button'); b.className = 'mini'; b.textContent = text; b.title = title; b.setAttribute('aria-label', title); b.disabled = !!off; b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  const pair = (...kids) => { const d = document.createElement('span'); d.className = 'mini-pair'; d.append(...kids); return d; };
  // a table of the sides of an outline with + (add a corner in the middle) and − (remove the corner where it starts)
  HD.cornerTable = (f, pts, set, what) => {
    f.table(['Side', 'Length', ''], pts.map((p, i) => { const k = pts[(i + 1) % pts.length]; return [String(i + 1), HD.len(Math.hypot(k.x - p.x, k.y - p.y)), pair(
      mini('＋', `Add a corner in the middle of side ${i + 1}`, () => HD.edit(() => set(HD.polySplit(pts, i)))),
      mini('－', pts.length <= 3 ? `${what} needs at least 3 corners` : `Remove corner ${i + 1}`, () => HD.edit(() => set(HD.polyRemove(pts, i))), pts.length <= 3))]; }));
  };

  // how the house shows on the Site tab: outline (default), faded plans, or hidden
  HD.siteHouse = (() => { try { return localStorage.getItem('hd.siteHouse') || 'outline'; } catch (e) { return 'outline'; } })();

  // ---------- 2D ----------
  const path = (pts) => 'M' + pts.map((p) => `${Math.round(p.x)} ${Math.round(p.y)}`).join('L') + 'Z';
  function draw2d(c) {
    const s = site(); if (!s) return;
    const on = !!S.site, out = on ? c.out : c.bottom;
    s.paths.forEach((q) => out.push(`<path d="${path(q.pts)}" class="path-${q.mat}${HD.picked({ type: 'path', id: q.id }) ? ' sel' : ''}"${on ? ` data-ref="path|${HD.esc(q.id)}|"` : ' style="pointer-events:none"'}/>`));
    if (s.pts.length < 3) return;
    const info = HD.lotInfo(), sel = S.sel && S.sel.type === 'side' ? +S.sel.id : -1;
    if (s.setback) out.push(`<path d="${path(HD.insetPoly(s.pts, s.setback))}" class="setback"/>`);
    out.push(`<path d="${path(s.pts)}" class="lot${on ? '' : ' faint'}"/>`);
    info.edges.forEach((e, i) => {
      const sd = s.sides[i], g = HD.wallGeo({ x1: e.a.x, y1: e.a.y, x2: e.b.x, y2: e.b.y });
      if (sd.kind !== 'none') { // what stands on the side, with gaps for gates
        const cuts = [0, e.len]; sd.gates.forEach((gt) => cuts.push(HD.clamp(gt.pos - gt.w / 2, 0, e.len), HD.clamp(gt.pos + gt.w / 2, 0, e.len))); cuts.sort((a, b) => a - b);
        for (let k = 0; k + 1 < cuts.length; k++) { const a = cuts[k], b = cuts[k + 1], mid = (a + b) / 2; if (b - a < 1 || sd.gates.some((gt) => Math.abs(gt.pos - mid) < gt.w / 2)) continue; out.push(`<path d="M${e.a.x + g.ux * a} ${e.a.y + g.uy * a}L${e.a.x + g.ux * b} ${e.a.y + g.uy * b}" class="sd-${sd.kind}"/>`); }
        sd.gates.forEach((gt) => { const a = gt.pos - gt.w / 2, p = { x: e.a.x + g.ux * a, y: e.a.y + g.uy * a }; out.push(`<path d="M${p.x} ${p.y}l${g.ux * gt.w} ${g.uy * gt.w}" class="gate${gt.car ? ' car' : ''}"/>`); });
      }
      if (on) out.push(`<path d="M${e.a.x} ${e.a.y}L${e.b.x} ${e.b.y}" class="hit side${i === sel ? ' sel' : ''}" stroke-width="${Math.max(400, c.px * 26)}" data-ref="side|${i}|"><title>Side ${i + 1}: ${HD.len(e.len)}. Click to edit.</title></path>`);
      if (on || c.labels) { const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, inside = HD.inPoly(s.pts, m.x + g.nx * 50, m.y + g.ny * 50) ? -1 : 1; c.top.push(`<text x="${m.x + g.nx * 380 * inside}" y="${m.y + g.ny * 380 * inside + 60}" class="t-open halo lot-len">${HD.cm(e.len)}</text>`); }
    });
    if (on) {
      info.angles.forEach((a, i) => { // inside the corner, along the line that halves it
        const p = s.pts[i], A = s.pts[(i + s.pts.length - 1) % s.pts.length], B = s.pts[(i + 1) % s.pts.length], la = Math.hypot(A.x - p.x, A.y - p.y) || 1, lb = Math.hypot(B.x - p.x, B.y - p.y) || 1;
        let bx = (A.x - p.x) / la + (B.x - p.x) / lb, by = (A.y - p.y) / la + (B.y - p.y) / lb; const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
        if (!HD.inPoly(s.pts, p.x + bx * 100, p.y + by * 100)) { bx = -bx; by = -by; }
        const d = c.px * 34; c.top.push(`<text x="${p.x + bx * d}" y="${p.y + by * d + c.px * 4}" class="t-open halo lot-ang" style="font-size:${c.px * 11}px">${a.toFixed(1)}°</text>`);
      });
      const ys = s.pts.map((p) => p.y), xs = s.pts.map((p) => p.x);
      c.top.push(`<text x="${(Math.min(...xs) + Math.max(...xs)) / 2}" y="${Math.max(...ys) - c.px * 22}" class="t-room halo lot-area" style="font-size:${c.px * 15}px">Lot ${info.area.toFixed(1)} m²</text>`);
      HD.siteViolations().forEach((v) => v.pts.forEach((p) => c.top.push(`<circle cx="${p.x}" cy="${p.y}" r="${c.px * 9}" class="violation"><title>${HD.esc(v.what)} crosses the setback line</title></circle>`)));
    }
  }

  // ---------- 3D ----------
  function build3d(c) {
    const s = site(); if (!s) return;
    s.paths.forEach((q) => { // a thin layer lying on the ground
      const xs = q.pts.map((p) => p.x), ys = q.pts.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), gx = [], gy = [], st = 250;
      for (let x = x0; x < x1; x += st) gx.push(x); gx.push(x1); for (let y = y0; y < y1; y += st) gy.push(y); gy.push(y1);
      const g = c.solid(); g.sheet(gx, gy, (x, y) => HD.inPoly(q.pts, x, y), (x, y, mx, my) => ground(mx, my) + 40, (x, y, mx, my) => ground(mx, my) - 40);
      c.add(g, { gravel: 'gravel', concrete: 'concrete', pavers: 'stone' }[q.mat], { type: 'path', id: q.id });
    });
    if (s.pts.length < 3) return;
    edges(s.pts).forEach((e, i) => {
      const sd = s.sides[i], w = { x1: e.a.x, y1: e.a.y, x2: e.b.x, y2: e.b.y, t: { fence: 40, wall: 200, hedge: 700, none: 60 }[sd.kind] }, g = HD.wallGeo(w), ref = { type: 'side', id: String(i) };
      const gr = (u) => ground(e.a.x + g.ux * u, e.a.y + g.uy * u), parts = {}, P = (m) => (parts[m] = parts[m] || c.solid());
      if (sd.kind === 'none') { P('white').prism(Object.assign({}, w, { t: 60 }), g, 0, 60, gr(0) - 100, gr(0) + 500, gr(0) + 500); } // a stake at each corner
      else {
        const inGate = (u) => sd.gates.find((gt) => Math.abs(gt.pos - u) < gt.w / 2), mat = { fence: 'rail', wall: 'stone', hedge: 'hedge' }[sd.kind];
        for (let u = 0; u < e.len; u += 500) {
          const b = Math.min(e.len, u + 500), mid = (u + b) / 2, gt = inGate(mid), lo = Math.min(gr(u), gr(b)) - 100;
          if (gt) { const hh = Math.min(sd.h, gt.car ? 1800 : 1600); P('door').prism(Object.assign({}, w, { t: 40 }), g, u, b, gr(mid) + 60, gr(u) + hh, gr(b) + hh); continue; }
          if (sd.kind === 'fence') { P(mat).prism(w, g, u, b, gr(mid) + 100, gr(u) + sd.h, gr(b) + sd.h); if (Math.round(u) % 2000 === 0) P('wood').prism(Object.assign({}, w, { t: 90 }), g, u, Math.min(b, u + 90), lo, gr(u) + sd.h + 50, gr(u) + sd.h + 50); }
          else P(mat).prism(w, g, u, b, lo, gr(u) + sd.h, gr(b) + sd.h);
        }
      }
      Object.entries(parts).forEach(([m, sol]) => c.add(sol, m, ref));
    });
  }

  // ---------- selection ----------
  const find = (ref) => {
    const s = site(); if (!s || !ref) return null;
    if (ref.type === 'lot') return s.pts.length >= 3 ? s : null;
    if (ref.type === 'side') { const i = +ref.id; return i >= 0 && i < s.sides.length ? s.sides[i] : null; }
    if (ref.type === 'path') return s.paths.find((q) => q.id === ref.id) || null;
    return null;
  };
  const remove = (ref) => { const s = site(); if (ref.type === 'path') s.paths = s.paths.filter((q) => q.id !== ref.id); if (ref.type === 'side' || ref.type === 'lot') { s.pts = []; s.sides = []; } };

  function fields(ref, q, f) {
    const s = site();
    if (ref.type === 'side') {
      const i = +ref.id, e = edges(s.pts)[i];
      f.info('Side', `${i + 1} of ${s.pts.length}, from corner ${i + 1} to ${((i + 1) % s.pts.length) + 1}`);
      f.num('Length', Math.round(e.len), (v) => HD.setSideLength(i, v), 100, 1e6);
      f.select('On this side', q.kind, SIDEKINDS, (v) => { q.kind = v; });
      if (q.kind !== 'none') f.num('Height', q.h, (v) => { q.h = v; }, 200, 4000);
      q.gates.forEach((g, k) => {
        f.info(g.car ? `Car gate ${k + 1}` : `Gate ${k + 1}`, '');
        f.num('Centre, from the side start', g.pos, (v) => { g.pos = HD.clamp(v, g.w / 2, e.len - g.w / 2); }, 0, 1e6); f.num('Width', g.w, (v) => { g.w = v; }, 500, 10000);
        f.button('Remove this gate', () => { q.gates.splice(k, 1); });
      });
      f.button('Add a gate', () => { q.gates.push({ pos: Math.round(e.len / 2), w: 1000, car: false }); }); f.button('Add a car gate', () => { q.gates.push({ pos: Math.round(e.len / 2), w: 3500, car: true }); });
      const n = s.pts.length;
      f.button('Add a corner in the middle', () => HD.splitLotSide(i));
      if (n > 3) { f.button(`Remove corner ${i + 1}`, () => HD.removeLotCorner(i)); f.button(`Remove corner ${((i + 1) % n) + 1}`, () => HD.removeLotCorner((i + 1) % n)); }
      f.info('', n > 3 ? 'Corner ' + (i + 1) + ' is where this side starts. You can also drag a square to move a corner, drag a round handle to add one, or drop a corner on its neighbour.' : 'A lot needs at least 3 corners. Drag a square to move a corner, or a round handle to add one.');
    }
    if (ref.type === 'path') {
      f.select('Surface', q.mat, PATHMATS, (v) => { q.mat = v; });
      f.info('Area', `${(Math.abs(HD.polyArea(q.pts)) / 1e6).toFixed(2)} m², ${q.pts.length} corners`);
      HD.cornerTable(f, q.pts, (pts) => { q.pts = pts; }, 'A path');
    }
  }
  // the Site tab's panel when nothing is selected
  HD.sitePanel = (f, box, h) => {
    const s = site(), info = HD.lotInfo();
    if (!info) {
      f.info('', 'No lot yet. Draw it corner by corner with the Lot tool (L), or start with a rectangle around the house and adjust it.');
      f.button('Rectangle around the house (+500 cm)', () => { const b = HD.houseBounds(); HD.setLot([{ x: b.x0 - 5000, y: b.y0 - 5000 }, { x: b.x1 + 5000, y: b.y0 - 5000 }, { x: b.x1 + 5000, y: b.y1 + 5000 }, { x: b.x0 - 5000, y: b.y1 + 5000 }]); });
    } else {
      f.info('Lot area', `${info.area.toFixed(1)} m²`); f.info('Boundary length', HD.len(info.perimeter * 1000));
      // one table to edit every side: length (cm), the angle at its start corner, what stands on it
      const inp = (v, step, set, label) => { const i = h('input', { type: 'number', step, value: String(v), 'aria-label': label, className: 'cell' }); i.onchange = () => { const x = parseFloat(i.value); if (Number.isFinite(x)) HD.edit(() => set(x)); }; return i; };
      const sel = S.sel && S.sel.type === 'side' ? +S.sel.id : -1;
      f.table(['Side', 'Length (cm)', 'Angle (°)', 'On it', ''], info.edges.map((e, i) => {
        const k = h('select', { className: 'cell', 'aria-label': `What stands on side ${i + 1}` }); Object.keys(SIDEKINDS).forEach((v) => k.append(h('option', { value: v, selected: s.sides[i].kind === v }, SIDEKINDS[v].split(' (')[0])));
        k.onchange = () => HD.edit(() => { s.sides[i].kind = k.value; });
        const g = s.sides[i].gates.length;
        return [h('button', { className: 'cell-btn' + (i === sel ? ' on' : ''), title: g ? `Side ${i + 1} with ${g} gate${g > 1 ? 's' : ''}: select it (gates, height)` : `Select side ${i + 1} (gates, height)`, onclick: () => HD.select({ type: 'side', id: String(i) }) }, String(i + 1) + (g ? ` +${g}` : '')),
          inp(HD.cm(e.len), 'any', (x) => HD.setSideLength(i, x * 10), `Length of side ${i + 1} in cm`), inp(info.angles[i].toFixed(1), 'any', (x) => HD.setCornerAngle(i, x), `Angle at corner ${i + 1}`), k,
          pair(mini('＋', `Add a corner in the middle of side ${i + 1}`, () => HD.edit(() => HD.splitLotSide(i))), mini('－', s.pts.length <= 3 ? 'A lot needs at least 3 corners' : `Remove corner ${i + 1} (where side ${i + 1} starts)`, () => HD.edit(() => HD.removeLotCorner(i)), s.pts.length <= 3))];
      }));
      f.info('', 'Angle = the inside angle where the side starts. Changing it turns that side; lengths stay and the last side closes the lot. ＋ adds a corner in the middle of a side, － removes the corner where it starts. Click a side number for its height and gates.');
    }
    if (info) { // where the lot lies: corner 1 and the direction of side 1, as absolute values
      const pl = HD.lotPlacement(); box.append(h('h3', {}, 'Placement'));
      f.num('Corner 1, across (x)', pl.x, (v) => HD.placeLot(v, pl.y, pl.deg));
      f.num('Corner 1, back to street (y)', pl.y, (v) => HD.placeLot(pl.x, v, pl.deg));
      f.num('Side 1 direction (°)', pl.deg, (v) => HD.placeLot(pl.x, pl.y, ((v % 360) + 360) % 360), -3600, 3600, true);
      f.button('Turn the lot 90°', () => HD.placeLot(pl.x, pl.y, (pl.deg + 90) % 360));
      f.check('Pin the lot (no moving or turning; corner 1 stays)', s.pinned, (v) => { s.pinned = v; });
      f.info('', 'Direction: 0° = to the right in the plan, 90° = down, towards the street. Typing lengths and angles in the table never moves corner 1 or turns side 1. ' + (s.pinned ? 'Unpin to move or turn the lot by hand.' : 'Select a side to get the move (✛) and turn (○) handles in the middle of the lot.'));
    }
    f.num('Setback from the boundary', s.setback, (v) => { s.setback = v; }, 0, 50000);
    const hs = h('select', { 'aria-label': 'How the house shows on the Site tab' }); [['outline', 'Outline'], ['faded', 'Faded plans'], ['hidden', 'Hidden']].forEach(([v, t]) => hs.append(h('option', { value: v, selected: HD.siteHouse === v }, t)));
    hs.onchange = () => { HD.siteHouse = hs.value; try { localStorage.setItem('hd.siteHouse', hs.value); } catch (e) { /* private mode */ } HD.emit('layers'); };
    box.append(h('label', { className: 'f wide' }, h('span', {}, 'House on this tab'), hs));
    const bad = HD.siteViolations();
    if (info) { if (bad.length) box.append(h('div', { className: 'note' }, 'Crossing the setback line: ' + bad.map((v) => v.what).join(', ') + '. Marked red in the plan.')); else f.info('', s.setback ? 'The house, pools and gazebos keep the setback.' : 'No setback set.'); }
    if (s.paths.length) f.table(['Path / driveway', 'Surface', 'Area'], s.paths.map((q, i) => [`Path ${i + 1}`, PATHMATS[q.mat], `${(Math.abs(HD.polyArea(q.pts)) / 1e6).toFixed(1)} m²`]), (i) => HD.select({ type: 'path', id: s.paths[i].id }));
    f.info('', 'The ground grows by itself to cover the lot plus 600 cm. To resize it yourself, click the edge of the green area.');
    f.button('Edit the ground area', () => HD.select({ type: 'terrain', id: 'terrain' }));
    if (info) f.button('Remove the lot boundary', () => { s.pts = []; s.sides = []; });
  };
  HD.register({ id: 'site', title: 'Lot, fences and paths', global: true, normalise, draw2d, build3d, fields, find, remove, types: ['lot', 'side', 'path'] });
})(window.HD);
