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
      setback: num(s.setback, 3000, 0, 50000),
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
  HD.setSideLength = (i, len) => { const s = site(), a = s.pts[i], b = s.pts[(i + 1) % s.pts.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; b.x = Math.round(a.x + (b.x - a.x) / l * len); b.y = Math.round(a.y + (b.y - a.y) / l * len); HD.fitGround(); };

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
      if (on) out.push(`<path d="M${e.a.x} ${e.a.y}L${e.b.x} ${e.b.y}" class="hit side${i === sel ? ' sel' : ''}" stroke-width="${Math.max(300, c.px * 14)}" data-ref="side|${i}|"/>`);
      if (on || c.labels) { const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, inside = HD.inPoly(s.pts, m.x + g.nx * 50, m.y + g.ny * 50) ? -1 : 1; c.top.push(`<text x="${m.x + g.nx * 380 * inside}" y="${m.y + g.ny * 380 * inside + 60}" class="t-open halo lot-len">${HD.m(e.len)}</text>`); }
    });
    if (on) {
      info.angles.forEach((a, i) => { const p = s.pts[i]; if (Math.abs(a - 90) > 0.5) c.top.push(`<text x="${p.x}" y="${p.y - 260}" class="t-open halo lot-ang">${a.toFixed(1)}°</text>`); });
      const m = s.pts.reduce((a, p) => ({ x: a.x + p.x / s.pts.length, y: a.y + p.y / s.pts.length }), { x: 0, y: 0 });
      c.top.push(`<text x="${m.x}" y="${HD.bounds(HD.level()).y0 - 2600}" class="t-room halo lot-area">Lot ${info.area.toFixed(0)} m²</text>`);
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
      f.info('', 'Drag a corner (square) to move it; drag the round handle in the middle of a side to add a corner; drop a corner on its neighbour to remove it.');
    }
    if (ref.type === 'path') {
      f.select('Surface', q.mat, PATHMATS, (v) => { q.mat = v; });
      f.info('Area', `${(Math.abs(HD.polyArea(q.pts)) / 1e6).toFixed(2)} m², ${q.pts.length} corners`);
    }
  }
  // the Site tab's panel when nothing is selected
  HD.sitePanel = (f, box, h) => {
    const s = site(), info = HD.lotInfo();
    if (!info) {
      f.info('', 'No lot yet. Draw it corner by corner with the Lot tool (L), or start with a rectangle around the house and adjust it.');
      f.button('Rectangle around the house (+5 m)', () => { const b = HD.houseBounds(); HD.setLot([{ x: b.x0 - 5000, y: b.y0 - 5000 }, { x: b.x1 + 5000, y: b.y0 - 5000 }, { x: b.x1 + 5000, y: b.y1 + 5000 }, { x: b.x0 - 5000, y: b.y1 + 5000 }]); });
    } else {
      f.info('Lot area', `${info.area.toFixed(1)} m²`); f.info('Boundary length', `${info.perimeter.toFixed(2)} m`);
      f.table(['Side', 'Length', 'Corner', 'On it'], info.edges.map((e, i) => [String(i + 1), `${HD.m(e.len)} m`, `${info.angles[i].toFixed(1)}°`, SIDEKINDS[s.sides[i].kind].split(' (')[0] + (s.sides[i].gates.length ? ` + ${s.sides[i].gates.length} gate${s.sides[i].gates.length > 1 ? 's' : ''}` : '')]), (i) => HD.select({ type: 'side', id: String(i) }));
      f.info('', 'Click a side (in the plan or the list) to set its length, fence, wall, hedge or gates.');
    }
    f.num('Setback from the boundary', s.setback, (v) => { s.setback = v; }, 0, 50000);
    const bad = HD.siteViolations();
    if (info) { if (bad.length) box.append(h('div', { className: 'note' }, 'Crossing the setback line: ' + bad.map((v) => v.what).join(', ') + '. Marked red in the plan.')); else f.info('', s.setback ? 'The house, pools and gazebos keep the setback.' : 'No setback set.'); }
    if (s.paths.length) f.table(['Path / driveway', 'Surface', 'Area'], s.paths.map((q, i) => [`Path ${i + 1}`, PATHMATS[q.mat], `${(Math.abs(HD.polyArea(q.pts)) / 1e6).toFixed(1)} m²`]), (i) => HD.select({ type: 'path', id: s.paths[i].id }));
    f.info('', 'The ground grows by itself to cover the lot plus 6 m.');
    if (info) f.button('Remove the lot boundary', () => { s.pts = []; s.sides = []; });
  };
  HD.register({ id: 'site', title: 'Lot, fences and paths', global: true, normalise, draw2d, build3d, fields, find, remove, types: ['lot', 'side', 'path'] });
})(window.HD);
