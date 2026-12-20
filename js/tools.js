/* Editing tools, shared by the 2D and 3D views. Each view turns the pointer into a plan point and calls HD.tool.*
 * p = { x, y (mm), hit (element under the pointer), handle, px (mm per screen pixel), sx, sy, shift, alt, ctrl, mouse, view } */
(function (HD) {
  'use strict';
  const S = HD.state, R = Math.round;
  const grid = (v, p) => (p.alt ? R(v) : HD.round(v, 50));
  let drag = null, from = null;

  // snap to wall ends, then a 50 mm grid. org = keep horizontal / vertical from there (Shift = any angle, Alt = no snapping)
  // o.diag: 45° lines too. o.pts: more points to line up with. o.faces: the faces of straight walls count as well
  function snap(p, org, skip, o) {
    o = o || {};
    const tol = p.px * 10; let { x, y } = p, bx = null, by = null, lockX = false, lockY = false, dg = null;
    if (org && !p.shift && o.diag && Math.round(Math.atan2(y - org.y, x - org.x) / (Math.PI / 4)) % 2) { // nearest to a 45° line
      const m = (Math.abs(x - org.x) + Math.abs(y - org.y)) / 2; dg = { sx: Math.sign(x - org.x), sy: Math.sign(y - org.y) }; x = org.x + dg.sx * m; y = org.y + dg.sy * m;
    } else if (org && !p.shift) { if (Math.abs(x - org.x) > Math.abs(y - org.y)) { y = org.y; lockY = true; } else { x = org.x; lockX = true; } }
    const near = (a, b) => {
      const dx = Math.abs(a - x), dy = Math.abs(b - y);
      if (dx < tol && (!bx || dx < bx.d)) bx = { v: a, d: dx };
      if (dy < tol && (!by || dy < by.d)) by = { v: b, d: dy };
    };
    if (!p.alt) HD.level().walls.forEach((w) => {
      if (w === skip) return;
      near(w.x1, w.y1); near(w.x2, w.y2);
      if (o.faces) { if (Math.abs(w.x1 - w.x2) < 2) [-1, 1].forEach((s) => near(w.x1 + s * w.t / 2, Infinity)); else if (Math.abs(w.y1 - w.y2) < 2) [-1, 1].forEach((s) => near(Infinity, w.y1 + s * w.t / 2)); }
    });
    if (!p.alt) (o.pts || []).forEach((k) => near(k.x, k.y));
    if (dg) { // stay on the line: the nearer of the two snaps decides how far
      const m = bx && (!by || bx.d <= by.d) ? Math.abs(bx.v - org.x) : by ? Math.abs(by.v - org.y) : Math.abs(grid(x, p) - org.x);
      return { x: R(org.x + dg.sx * m), y: R(org.y + dg.sy * m) };
    }
    return { x: lockX ? x : bx ? bx.v : grid(x, p), y: lockY ? y : by ? by.v : grid(y, p) };
  }

  function mover(ref, x0, y0, sy0, px) { // returns a function that moves the element to follow the pointer
    const q = HD.find(ref); if (!q) return null;
    const L = ref.level ? HD.level(ref.level) : null;
    if (ref.type === 'wall') { // moves sideways; walls that end on it stretch along
      const o = Object.assign({}, q), g = HD.wallGeo(o), touch = [];
      L.walls.forEach((w) => {
        const k = HD.wallGeo(w); if (w === q || Math.abs(k.ux * g.nx + k.uy * g.ny) < 0.7) return;
        [1, 2].forEach((n) => {
          const s = HD.project(o, w['x' + n], w['y' + n]);
          if (Math.abs(s.v) < o.t / 2 + 20 && s.u > -o.t && s.u < g.len + o.t) touch.push({ w, n, x: w['x' + n], y: w['y' + n], k, ops: n === 1 ? HD.openingsOf(L, w).map((z) => [z, z.pos]) : [] });
        });
      });
      return (c) => {
        const d = grid((c.x - x0) * g.nx + (c.y - y0) * g.ny, c), dx = R(g.nx * d), dy = R(g.ny * d);
        q.x1 = o.x1 + dx; q.y1 = o.y1 + dy; q.x2 = o.x2 + dx; q.y2 = o.y2 + dy;
        touch.forEach((t) => {
          t.w['x' + t.n] = t.x + dx; t.w['y' + t.n] = t.y + dy;
          t.ops.forEach(([z, pos]) => { z.pos = R(pos - (dx * t.k.ux + dy * t.k.uy)); }); // openings stay where they are in the house
        });
      };
    }
    if (ref.type === 'opening') {
      const w = L.walls.find((k) => k.id === q.wall), len = HD.wallGeo(w).len, u0 = HD.project(w, x0, y0).u, p0 = q.pos;
      return (c) => { q.pos = R(HD.clamp(grid(p0 + HD.project(w, c.x, c.y).u - u0, c), q.w / 2, Math.max(q.w / 2, len - q.w / 2))); };
    }
    if (ref.type === 'path') return groupMover([ref], x0, y0);
    if (ref.type === 'tpoint') { const z0 = q.z; return (c) => { q.z = HD.round(z0 + (sy0 - c.sy) * px, c.alt ? 10 : 50); }; }
    if (['item', 'room', 'zone', 'cut', 'out', 'rhole'].includes(ref.type)) { const ox = q.x, oy = q.y; return (c) => { q.x = grid(ox + c.x - x0, c); q.y = grid(oy + c.y - y0, c); }; }
    return null;
  }
  // an edge of a rectangle: snaps to wall faces and ends, then to the 50 mm grid
  function edge(v, ax, p) {
    if (p.alt) return R(v);
    let best = null; const tol = p.px * 10, other = ax === 'x' ? 'y' : 'x';
    HD.level().walls.forEach((w) => {
      const c = [w[ax + 1], w[ax + 2]]; if (Math.abs(w[other + 1] - w[other + 2]) > 2 && Math.abs(w[ax + 1] - w[ax + 2]) < 2) c.push(w[ax + 1] - w.t / 2, w[ax + 1] + w.t / 2);
      c.forEach((k) => { const d = Math.abs(k - v); if (d < tol && (!best || d < best.d)) best = { v: k, d }; });
    });
    return best ? best.v : HD.round(v, 50);
  }
  // rectangles (floors, openings in the floor, objects, ramps): a handle on every corner and side.
  // Objects can be turned: x / y / w / d describe them upright, rot (degrees, clockwise) turns them around the centre.
  const SHAPED = ['zone', 'rhole']; // elements that can have their own outline (js/shapes.js)
  HD.HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const LOCAL = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
  HD.frame = (q) => { const a = (q.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { cx: q.x + q.w / 2, cy: q.y + q.d / 2, ux: c, uy: s, vx: -s, vy: c }; };
  HD.corners = (q) => { const f = HD.frame(q); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: f.cx + (f.ux * a * q.w + f.vx * b * q.d) / 2, y: f.cy + (f.uy * a * q.w + f.vy * b * q.d) / 2 })); };
  // handles of the selection, in plan millimetres; off = how far the turn handle sits outside (mm)
  HD.handlesOf = (off) => {
    const q = HD.find(S.sel); if (!q || S.group.length > 1 || ['slab', 'knife', 'skylight'].includes(S.tool)) return []; // not in the way while drawing
    if (S.sel.type === 'terrain' && HD.groundBox) { // the green area: corners and sides, at ground height
      const b = HD.groundBox(), gz = (x, y) => HD.groundAt(x, y) + 80, X = { w: b.x0, e: b.x1 }, Y = { n: b.y0, s: b.y1 };
      return HD.HANDLES.map((d) => { const x = d.includes('w') ? X.w : d.includes('e') ? X.e : (b.x0 + b.x1) / 2, y = d.includes('n') ? Y.n : d.includes('s') ? Y.s : (b.y0 + b.y1) / 2; return { h: 'g' + d, x, y, z: gz(x, y) }; });
    }
    if (['side', 'path'].includes(S.sel.type)) { // lot or path: square corners, round handles in the middle of each side (drag = new corner)
      const lot = S.sel.type === 'side', st = HD.state.house.site, pts = lot ? st.pts : q.pts, gz = (x, y) => (HD.groundAt && HD.state.house.terrain ? HD.groundAt(x, y) : 0) + 60;
      const out = pts.map((p, i) => ({ h: 'p' + i, x: p.x, y: p.y, z: gz(p.x, p.y) })).filter((hd) => !(lot && st.pinned && hd.h === 'p0')) // pinned: corner 1 stays
        .concat(pts.map((p, i) => { const k = pts[(i + 1) % pts.length], x = (p.x + k.x) / 2, y = (p.y + k.y) / 2; return { h: 'm' + i, x, y, z: gz(x, y), mid: true }; }));
      if (lot && !st.pinned) { // move and turn the whole lot
        const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 }), ys = pts.map((p) => p.y), r = Math.max(off * 2, (Math.max(...ys) - Math.min(...ys)) / 4);
        out.push({ h: 'lotmove', x: c.x, y: c.y, z: gz(c.x, c.y), move: true }, { h: 'lotrot', x: c.x, y: c.y - r, z: gz(c.x, c.y - r), stem: { x: c.x, y: c.y } });
      }
      return out;
    }
    if (S.sel.type === 'roof') return HD.roofHandles();
    if (S.sel.type === 'wall') return [1, 2].map((n) => ({ h: String(n), x: q['x' + n], y: q['y' + n] }));
    if (!['item', 'zone', 'cut', 'out', 'rhole'].includes(S.sel.type)) return [];
    const hz = (x, y) => (S.sel.type === 'rhole' ? { z: HD.roofOver(x, y) + 60 } : {}); // roof cutouts: on the slope
    if (SHAPED.includes(S.sel.type) && q.pts) { // its own outline: the corners, and round handles in the middle of the sides (drag = new corner)
      const l = HD.shapeOf(q);
      return l.map((p, i) => ({ h: 'p' + i, x: p.x, y: p.y, ...hz(p.x, p.y) })).concat(l.map((p, i) => { const k = l[(i + 1) % l.length], x = (p.x + k.x) / 2, y = (p.y + k.y) / 2; return { h: 'm' + i, x, y, mid: true, ...hz(x, y) }; }));
    }
    if (S.sel.type === 'out' && q.kind === 'floor') { // its own corners, plus the turn handle
      const f = HD.frame(q), top = { x: f.cx + f.vx * (-q.d / 2 - off), y: f.cy + f.vy * (-q.d / 2 - off) };
      return HD.outPoly(q).map((p, i) => ({ h: 'p' + i, x: p.x, y: p.y })).concat([{ h: 'rot', x: top.x, y: top.y, stem: { x: f.cx + f.vx * -q.d / 2, y: f.cy + f.vy * -q.d / 2 } }]);
    }
    const f = HD.frame(q), at = (a, b, extra) => ({ x: f.cx + (f.ux * a * q.w + f.vx * (b * q.d + (extra || 0))) / 2, y: f.cy + (f.uy * a * q.w + f.vy * (b * q.d + (extra || 0))) / 2 });
    const out = HD.HANDLES.map((h) => { const a = at(...LOCAL[h]); return Object.assign({ h }, a, hz(a.x, a.y)); });
    if (S.sel.type === 'item' || S.sel.type === 'out') out.push(Object.assign({ h: 'rot', stem: at(0, -1) }, at(0, -1, -2 * off)));
    if (S.sel.type === 'item' && q.kind !== 'stairs' && HD.itemH) { const L = HD.level(S.sel.level); out.push({ h: 'up', x: f.cx, y: f.cy, z: L.z + HD.itemH(q, L) + 30, only3d: true }); } // height: 3D only
    return out;
  };
  const turn = (deg, p) => ((Math.round((p.alt ? deg : HD.round(deg, 15)) * 10) / 10) % 360 + 360) % 360; // Alt: any angle, else 15° steps
  function rectResizer(q, handle) {
    if (handle === 'rot') { const f = HD.frame(q); return (c) => { q.rot = turn(Math.atan2(c.y - f.cy, c.x - f.cx) * 180 / Math.PI + 90, c); }; }
    const M = 50;
    if (!q.rot) { // upright: edges snap to wall faces
      const x0 = q.x, y0 = q.y, x1 = q.x + q.w, y1 = q.y + q.d;
      return (c) => {
        if (handle.includes('w')) { const x = Math.min(edge(c.x, 'x', c), x1 - M); q.x = x; q.w = x1 - x; }
        if (handle.includes('e')) q.w = Math.max(edge(c.x, 'x', c), x0 + M) - x0;
        if (handle.includes('n')) { const y = Math.min(edge(c.y, 'y', c), y1 - M); q.y = y; q.d = y1 - y; }
        if (handle.includes('s')) q.d = Math.max(edge(c.y, 'y', c), y0 + M) - y0;
      };
    }
    const f = HD.frame(q), w0 = q.w, d0 = q.d, [a, b] = LOCAL[handle]; // turned: work along its own sides, the opposite side stays
    return (c) => {
      const dx = c.x - f.cx, dy = c.y - f.cy, lu = dx * f.ux + dy * f.uy, lv = dx * f.vx + dy * f.vy, size = (v) => Math.max(M, grid(v, c));
      let l = -w0 / 2, r = w0 / 2, t = -d0 / 2, bt = d0 / 2;
      if (a > 0) r = l + size(lu - l); if (a < 0) l = r - size(r - lu);
      if (b > 0) bt = t + size(lv - t); if (b < 0) t = bt - size(bt - lv);
      const cl = (l + r) / 2, ct = (t + bt) / 2, cx = f.cx + f.ux * cl + f.vx * ct, cy = f.cy + f.uy * cl + f.vy * ct;
      q.w = R(r - l); q.d = R(bt - t); q.x = R(cx - q.w / 2); q.y = R(cy - q.d / 2);
    };
  }
  // several selected elements move together, as one piece (walls keep their doors and windows).
  // Terrain points go up or down together, following the pointer up or down the screen (at = the press: sy, px).
  function groupMover(refs, x0, y0, at) {
    const walls = new Set(refs.filter((r) => r.type === 'wall').map((r) => r.id)), parts = [], ups = [];
    refs.forEach((ref) => {
      const q = HD.find(ref); if (!q) return;
      if (ref.type === 'wall') { const o = Object.assign({}, q); parts.push((dx, dy) => { q.x1 = o.x1 + dx; q.y1 = o.y1 + dy; q.x2 = o.x2 + dx; q.y2 = o.y2 + dy; }); }
      else if (ref.type === 'opening') {
        if (walls.has(q.wall)) return;
        const w = HD.level(ref.level).walls.find((k) => k.id === q.wall), g = HD.wallGeo(w), p0 = q.pos;
        parts.push((dx, dy) => { q.pos = R(HD.clamp(p0 + dx * g.ux + dy * g.uy, q.w / 2, Math.max(q.w / 2, g.len - q.w / 2))); });
      } else if (ref.type === 'path') { const o = q.pts.map((p) => ({ x: p.x, y: p.y })); parts.push((dx, dy) => q.pts.forEach((p, i) => { p.x = o[i].x + dx; p.y = o[i].y + dy; })); }
      else if (['item', 'room', 'zone', 'cut', 'out', 'rhole', 'roof'].includes(ref.type)) { const ox = q.x, oy = q.y; parts.push((dx, dy) => { q.x = ox + dx; q.y = oy + dy; }); }
      else if (ref.type === 'tpoint' && at) ups.push([q, q.z]);
    });
    return (c) => {
      const dx = grid(c.x - x0, c), dy = grid(c.y - y0, c); parts.forEach((f) => f(dx, dy));
      if (ups.length) { const dz = HD.round((at.sy - c.sy) * at.px, c.alt ? 10 : 50); ups.forEach(([q, z0]) => { q.z = z0 + dz; }); }
    };
  }
  // what lies completely inside a selection box on the active level (only layers that are shown).
  // test(x, y, z) says whether a point is in the box: in 2D a plan rectangle, in 3D a screen rectangle.
  function inBox(test) {
    if (S.tool === 'terrain') { const t = S.house.terrain, out = []; if (t) t.z.forEach((z, k) => { if (test(t.x0 + (k % t.nx) * t.step, t.y0 + Math.floor(k / t.nx) * t.step, z)) out.push({ type: 'tpoint', id: 'p' + k }); }); return out; }
    if (S.roof) return [];
    if (HD.state.site) return HD.state.house.site.paths.filter((q) => q.pts.every((p) => test(p.x, p.y, HD.groundAt ? HD.groundAt(p.x, p.y) : 0))).map((q) => ({ type: 'path', id: q.id }));
    const L = HD.level(), on = (type) => { const m = HD.modules.find((k) => k.types && k.types.includes(type)); return !m || HD.layers[m.id] !== false; };
    const out = [], ref = (type, q) => out.push({ type, id: q.id, level: L.id }), z = L.z, zw = L.z + Math.min(L.h, 1200);
    const rectIn = (q) => HD.corners(q).every((p) => test(p.x, p.y, z));
    if (on('wall')) {
      L.walls.forEach((w) => { if (test(w.x1, w.y1, zw) && test(w.x2, w.y2, zw)) ref('wall', w); });
      L.openings.forEach((p) => { const w = L.walls.find((k) => k.id === p.wall), g = w && HD.wallGeo(w); if (g && test(w.x1 + g.ux * p.pos, w.y1 + g.uy * p.pos, z + p.sill + p.h / 2)) ref('opening', p); });
    }
    if (on('zone')) L.zones.forEach((q) => { if (rectIn(q)) ref('zone', q); });
    if (on('item')) L.items.forEach((q) => { if (rectIn(q)) ref('item', q); });
    if (on('room')) L.rooms.forEach((r) => { if (test(r.x, r.y, z)) ref('room', r); });
    if (on('out')) (L.outdoor || []).forEach((q) => { if (rectIn(q)) ref('out', q); });
    return out;
  }
  const boxSelect = (test, add) => {
    const got = inBox(test);
    if (add) { const l = HD.selection().filter(HD.groupable); got.forEach((r) => { if (!l.some((k) => HD.same(k, r))) l.push(r); }); HD.selectMany(l); } else HD.selectMany(got);
  };
  function boxer(p) {
    const a = { x: p.x, y: p.y };
    return {
      fn: (c) => { HD.marquee = { x0: Math.min(a.x, c.x), y0: Math.min(a.y, c.y), x1: Math.max(a.x, c.x), y1: Math.max(a.y, c.y) }; HD.emit('preview'); },
      end: (moved) => {
        const b = HD.marquee; HD.marquee = null; HD.emit('preview');
        if (!moved || !b) { if (!p.ctrl) HD.select(null); return; }
        boxSelect((x, y) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1, p.ctrl);
      },
    };
  }
  function resizer(handle, p) {
    const q = HD.find(S.sel); if (!q) return null;
    if (handle === 'up') { // drag up or down on the screen; 5 cm steps, Alt: 1 cm
      const L = HD.level(S.sel.level), h0 = HD.itemH(q, L), sy0 = p.sy, k = p.px;
      return (c) => { q.h = Math.max(20, HD.round(h0 + (sy0 - c.sy) * k, c.alt ? 10 : 50)); };
    }
    if (handle === 'lotmove' || handle === 'lotrot') { // the whole lot: shift in 5 cm steps, or turn in 1° steps (Alt: free) around its middle
      const st = HD.state.house.site, orig = st.pts.map((p) => ({ x: p.x, y: p.y })), c = orig.reduce((a, k) => ({ x: a.x + k.x / orig.length, y: a.y + k.y / orig.length }), { x: 0, y: 0 }), a0 = Math.atan2(p.y - c.y, p.x - c.x);
      return (m) => {
        if (handle === 'lotmove') { const dx = grid(m.x - p.x, m), dy = grid(m.y - p.y, m); st.pts.forEach((k, i) => { k.x = orig[i].x + dx; k.y = orig[i].y + dy; }); }
        else { let d = (Math.atan2(m.y - c.y, m.x - c.x) - a0) * 180 / Math.PI; if (!m.alt) d = Math.round(d); const r = d * Math.PI / 180, co = Math.cos(r), si = Math.sin(r); st.pts.forEach((k, i) => { const dx = orig[i].x - c.x, dy = orig[i].y - c.y; k.x = Math.round(c.x + dx * co - dy * si); k.y = Math.round(c.y + dx * si + dy * co); }); }
        HD.fitGround();
      };
    }
    if (/^g[nsew]{1,2}$/.test(handle)) { // ground edge: whole grid steps; the start state is put back before each step so nothing piles up
      const t = HD.state.house.terrain, orig = JSON.parse(JSON.stringify(t)), st = t.step, b = HD.groundBox(), d = handle.slice(1);
      return (c) => {
        Object.assign(t, JSON.parse(JSON.stringify(orig)));
        const n = orig.nx, m = orig.ny; // never smaller than 2 x 2 points, never inside out
        const l = d.includes('w') ? Math.max(2 - n, Math.round((b.x0 - c.x) / st)) : 0, r = d.includes('e') ? Math.max(2 - n, Math.round((c.x - b.x1) / st)) : 0;
        const tp = d.includes('n') ? Math.max(2 - m, Math.round((b.y0 - c.y) / st)) : 0, bt = d.includes('s') ? Math.max(2 - m, Math.round((c.y - b.y1) / st)) : 0;
        if (!HD.growGround(l, r, tp, bt)) Object.assign(t, JSON.parse(JSON.stringify(orig)));
      };
    }
    if (/^[pm]\d+$/.test(handle) && ['side', 'path'].includes(S.sel.type)) { // lot or path corner; m = add a corner in the middle of a side
      const lot = S.sel.type === 'side'; let i = +handle.slice(1), add = handle[0] === 'm';
      const fn = (c) => { // runs inside the drag, so the new corner is part of the same undo step
        const st = HD.state.house.site, pts = lot ? st.pts : HD.find(S.sel).pts;
        if (add) { add = false; const k = (i + 1) % pts.length; pts.splice(i + 1, 0, { x: Math.round((pts[i].x + pts[k].x) / 2), y: Math.round((pts[i].y + pts[k].y) / 2) }); if (lot) st.sides.splice(i + 1, 0, JSON.parse(JSON.stringify(st.sides[i]))); i += 1; }
        const p = snap(c); pts[i].x = p.x; pts[i].y = p.y; if (lot) HD.fitGround();
      };
      fn.cleanup = () => { const st = HD.state.house.site, pts = lot ? st.pts : HD.find(S.sel).pts; HD.mergeCorners(pts, lot ? st.sides : null); if (lot && +S.sel.id >= pts.length) S.sel = { type: 'side', id: '0' }; };
      return fn;
    }
    if (handle[0] === 'R') return HD.roofDrag(handle, p, edge, grid);
    if (/^[pm]\d+$/.test(handle) && SHAPED.includes(S.sel.type)) { // a corner of a floor or cutout; m = a new one in the middle of a side. Lines up with the other corners
      let i = +handle.slice(1), base = HD.shapeOf(q); if (handle[0] === 'm') { base = HD.polySplit(base, i); i += 1; }
      const others = base.filter((_, k) => k !== i).concat(S.roof ? HD.roofPoints().filter((k) => !base.some((b) => b.x === k.x && b.y === k.y)) : []);
      const fn = (c) => { const w = base.slice(); w[i] = snap(c, null, null, { pts: others, faces: true }); HD.setShape(q, w); };
      fn.cleanup = () => { const l = HD.tidy(HD.shapeOf(q)), was = l.length; HD.mergeCorners(l); if (l.length < was) HD.setShape(q, l); if (HD.crosses(HD.shapeOf(q))) HD.toast('The edges cross each other; the shape may look wrong in 3D.'); };
      return fn;
    }
    if (/^p\d+$/.test(handle)) { // a corner of an outdoor floor: snaps like wall ends, the rest of the outline stays
      const i = +handle.slice(1), world = HD.outPoly(q);
      return (c) => { const s = snap(c); const w = world.slice(); w[i] = { x: s.x, y: s.y }; HD.setPoly(q, w); };
    }
    if (HD.HANDLES.includes(handle) || handle === 'rot') return rectResizer(q, handle);
    const n = +handle, org = { x: q['x' + (3 - n)], y: q['y' + (3 - n)] }, ops = HD.openingsOf(HD.level(), q).map((z) => [z, z.pos]), ox = q['x' + n], oy = q['y' + n], g = HD.wallGeo(q);
    return (c) => {
      const s = snap(c, org, q); if (Math.hypot(s.x - org.x, s.y - org.y) < 100) return;
      q['x' + n] = s.x; q['y' + n] = s.y;
      if (n === 1) ops.forEach(([z, pos]) => { z.pos = R(pos - ((s.x - ox) * g.ux + (s.y - oy) * g.uy)); });
    };
  }

  // ---------- drawing an outdoor floor ----------
  // Lines are straight: level, upright or 45° (Shift: any angle). Typing a number gives the next side its exact length.
  const POLY = ['outfloor', 'lot', 'path', 'slab', 'knife'];
  let poly = null, typed = '', aim = null, press = null; // aim: where the pointer is, snapped; press: the last click on the screen
  const polySnap = (p) => snap(p, poly && poly[poly.length - 1], null, { diag: true, faces: ['slab', 'knife'].includes(S.tool), pts: (poly || []).concat(S.roof ? HD.roofPoints() : ['slab', 'knife'].includes(S.tool) ? HD.level().zones.flatMap(HD.shapeOf) : []) });
  const typedPoint = () => { const a = poly[poly.length - 1], l = aim ? Math.hypot(aim.x - a.x, aim.y - a.y) : 0, v = parseFloat(typed) * 10; return l > 1 && v >= 10 ? { x: R(a.x + (aim.x - a.x) / l * v), y: R(a.y + (aim.y - a.y) / l * v) } : null; };
  function polyPreview(cur) { if (cur) aim = cur; const t = poly && typed ? typedPoint() : null; HD.previewPoly = poly ? { pts: poly.concat(t || cur || (typed && aim) || []), typed } : null; HD.emit('preview'); }
  // the Cut tool: a closed outline is cut out of the floor slabs or the roof; a single line splits what it crosses
  function cutOut(pts) {
    if (S.roof) { let ref = null; HD.edit(() => { ref = HD.addRoofHole(pts); }); if (!ref) { HD.toast('That is not on the roof.'); return; } HD.setTool('select'); HD.select(ref); return; }
    const L = HD.level();
    if (!L.zones.some((z) => z.kind === 'floor' && HD.overlap(HD.shapeOf(z), pts) > 1e4)) { HD.toast('There is no floor slab of this level there. To cut the roof, open the Roof tab.'); return; }
    const q = { id: HD.uid('z'), kind: 'hole' }; HD.setShape(q, pts); HD.edit(() => L.zones.push(q)); HD.setTool('zone'); HD.select({ type: 'zone', id: q.id, level: L.id });
  }
  function splitAlong(a, b) {
    if (S.roof) { HD.toast('On the roof, draw a closed shape: click its corners, then the first one again.'); return; }
    const L = HD.level(), made = [], copy = (q, p) => Object.assign(JSON.parse(JSON.stringify(q)), { id: HD.uid(p) });
    // floors first (slabs and drawn outdoor floors); a line across a floor does not cut the walls standing on it
    const floors = L.zones.filter((z) => z.kind === 'floor').map((q) => ({ q, l: HD.splitShape(HD.shapeOf(q), a, b) })).filter((k) => k.l.length > 1);
    const outs = (L.outdoor || []).filter((q) => q.kind === 'floor').map((q) => ({ q, l: HD.splitShape(HD.outPoly(q), a, b) })).filter((k) => k.l.length > 1);
    const walls = [], blocked = [];
    if (!floors.length && !outs.length) L.walls.forEach((w) => {
      const p = HD.project(w, a.x, a.y), q = HD.project(w, b.x, b.y), g = p.g; if (p.v * q.v > 0 || Math.abs(p.v - q.v) < 1) return;
      const u = R(p.u + (q.u - p.u) * p.v / (p.v - q.v)); if (u < 100 || u > g.len - 100) return;
      (HD.openingsOf(L, w).some((o) => Math.abs(o.pos - u) < o.w / 2) ? blocked : walls).push({ w, u, g });
    });
    if (!floors.length && !outs.length && !walls.length) { HD.toast(blocked.length ? 'The line goes through a door or window. Cut beside it.' : 'Nothing to split there. Draw the line right across a floor slab or a wall.'); return; }
    HD.edit(() => {
      floors.forEach(({ q, l }) => l.forEach((pts, i) => { const k = i ? copy(q, 'z') : q; HD.setShape(k, pts); if (i) { L.zones.push(k); made.push({ type: 'zone', id: k.id, level: L.id }); } }));
      outs.forEach(({ q, l }) => l.forEach((pts, i) => { const k = i ? copy(q, 'u') : q; HD.setPoly(k, pts); if (i) { L.outdoor.push(k); made.push({ type: 'out', id: k.id, level: L.id }); } }));
      walls.forEach(({ w, u, g }) => {
        const k = copy(w, 'w'), x = R(w.x1 + g.ux * u), y = R(w.y1 + g.uy * u); k.x1 = x; k.y1 = y; w.x2 = x; w.y2 = y; L.walls.push(k); made.push({ type: 'wall', id: k.id, level: L.id });
        HD.openingsOf(L, w).forEach((o) => { if (o.pos > u) { o.wall = k.id; o.pos = R(o.pos - u); } });
      });
    });
    HD.setTool(floors.length ? 'zone' : 'select'); HD.selectMany(made);
    HD.toast(floors.length || outs.length ? 'Floor split. The new piece is selected.' : 'Wall split. The new piece is selected.');
  }
  function finishPoly() {
    const pts = poly; poly = null; typed = ''; aim = null; HD.previewPoly = null; HD.emit('preview');
    if (S.tool === 'knife' && pts && pts.length === 2) { splitAlong(pts[0], pts[1]); return; }
    if (!pts || pts.length < 3 || Math.abs(HD.polyArea(pts)) < 1e5) { HD.toast('Too small: it needs at least 3 corners and 0.1 m².'); return; }
    if ((S.tool === 'knife' || S.tool === 'slab') && HD.crosses(pts)) { HD.toast('The lines cross each other. Draw the shape again without crossing lines.'); return; }
    if (S.tool === 'knife') { cutOut(pts); return; }
    if (S.tool === 'slab') { const L = HD.level(), q = { id: HD.uid('z'), kind: 'floor' }; HD.setShape(q, pts); HD.edit(() => L.zones.push(q)); HD.setTool('zone'); HD.select({ type: 'zone', id: q.id, level: L.id }); return; }
    if (S.tool === 'lot') { const had = HD.state.house.site.pts.length; HD.edit(() => HD.setLot(pts)); HD.setTool('select'); HD.select({ type: 'side', id: '0' }); if (had) HD.toast('Lot boundary replaced. Ctrl+Z brings the old one back.'); return; }
    if (S.tool === 'path') { let id; HD.edit(() => { id = HD.addPath(pts); }); HD.setTool('select'); HD.select({ type: 'path', id }); return; }
    if (!HD.triangulate(pts).length || HD.triangulate(pts).length < pts.length - 2) HD.toast('The edges cross each other; the floor may look wrong in 3D.');
    const L = HD.level(), q = HD.normOutdoor([{ id: HD.uid('u'), kind: 'floor', x: 0, y: 0, w: 1000, d: 1000, mat: 'stone' }])[0];
    HD.setPoly(q, pts); HD.edit(() => L.outdoor.push(q)); HD.setTool('select'); HD.select({ type: 'out', id: q.id, level: L.id });
  }

  // ---------- G / R / S, like Blender: move, rotate, scale the selection with the mouse ----------
  // X or Y locks the direction (G, S); typing a number gives an exact value (cm for G, degrees for R, a factor for S);
  // click or Enter confirms, Esc or right-click cancels. Alt turns snapping off.
  let modal = null, last = null;
  const RECT = ['item', 'zone', 'cut', 'out', 'rhole'];
  function modalStart(kind) {
    if (drag || modal) return false;
    const all = HD.selection();
    if (all.length && all.every((r) => r.type === 'tpoint')) { HD.toast('Terrain points: drag them up or down, or type a height in the panel.'); return true; }
    const refs = kind === 'g' ? all.filter((r) => HD.groupable(r) || r.type === 'rhole' || r.type === 'roof') : kind === 'r' ? all.filter((r) => r.type === 'item' || r.type === 'out') : all.filter((r) => RECT.includes(r.type));
    if (!refs.length) { HD.toast(kind === 'g' ? 'Select something to move first.' : kind === 'r' ? 'Select an object (furniture, stairs…) to rotate.' : 'Select a floor, object or ramp to scale.'); return true; }
    const qs = refs.map(HD.find), cs = qs.map((q, i) => (refs[i].type === 'wall' ? { x: (q.x1 + q.x2) / 2, y: (q.y1 + q.y2) / 2 } : RECT.includes(refs[i].type) || refs[i].type === 'roof' ? { x: q.x + q.w / 2, y: q.y + q.d / 2 } : { x: q.x, y: q.y }));
    const mid = { x: cs.reduce((a, c) => a + c.x, 0) / cs.length, y: cs.reduce((a, c) => a + c.y, 0) / cs.length };
    const from = last ? { x: last.x, y: last.y } : { x: mid.x + 1000, y: mid.y };
    HD.begin();
    modal = { kind, refs, qs, mid, from, axis: null, typed: '', alt: false, orig: qs.map((q) => Object.assign({}, q)), move: kind === 'g' ? groupMover(refs, from.x, from.y) : null };
    apply(); return true;
  }
  function apply() {
    const m = modal, p = last || m.from, num = m.typed && m.typed !== '-' && m.typed !== '.' ? parseFloat(m.typed) : null, alt = !!(p.alt || num != null);
    if (m.kind === 'g') {
      let dx = p.x - m.from.x, dy = p.y - m.from.y;
      if (num != null) { if (m.axis === 'y') { dx = 0; dy = num * 10; } else { dx = num * 10; dy = 0; } }
      if (m.axis === 'x') dy = 0; if (m.axis === 'y') dx = 0;
      m.move({ x: m.from.x + dx, y: m.from.y + dy, alt }); m.text = `Move ${HD.len(grid(dx, { alt }))}, ${HD.len(grid(dy, { alt }))}`;
    } else if (m.kind === 'r') {
      const a0 = Math.atan2(m.from.y - m.mid.y, m.from.x - m.mid.x), a1 = Math.atan2(p.y - m.mid.y, p.x - m.mid.x);
      const d = num != null ? num : turn((a1 - a0) * 180 / Math.PI, { alt });
      m.qs.forEach((q, i) => { q.rot = ((Math.round((m.orig[i].rot + d) * 10) / 10) % 360 + 360) % 360; }); m.text = `Rotate ${Math.round(d * 10) / 10}° (each around its own centre)`;
    } else {
      const r0 = Math.hypot(m.from.x - m.mid.x, m.from.y - m.mid.y) || 1, f = num != null ? num : Math.max(0.01, Math.round((Math.hypot(p.x - m.mid.x, p.y - m.mid.y) / r0) * 100) / 100);
      m.qs.forEach((q, i) => {
        const o = m.orig[i], cx = o.x + o.w / 2, cy = o.y + o.d / 2;
        if (m.axis === 'z') { if (m.refs[i].type === 'item' && q.kind !== 'stairs') q.h = Math.max(20, R(HD.itemH(o, HD.level(m.refs[i].level)) * f)); return; } // Z: only the height
        if (m.axis !== 'y') q.w = Math.max(50, R(o.w * f)); if (m.axis !== 'x') q.d = Math.max(50, R(o.d * f));
        q.x = R(cx - q.w / 2); q.y = R(cy - q.d / 2);
      });
      m.text = `Scale × ${f}`;
    }
    HD.live(); HD.emit('modal');
  }
  function modalEnd(ok) { if (!modal) return; modal = null; if (ok) HD.commit(); else HD.cancel(); HD.emit('select'); HD.emit('modal'); }

  const setPreview = (v) => { if (v || HD.preview) { HD.preview = v; HD.emit('preview'); } };
  function placeOpening(p, win) {
    const L = HD.level(), near = p.hit && p.hit.type === 'wall' && p.hit.level === L.id ? { wall: HD.find(p.hit) } : HD.nearestWall(L, p.x, p.y, p.px * 25);
    if (!near) { HD.toast('Click on a wall of this level to place it.'); return; }
    const w = near.wall, len = HD.wallGeo(w).len, id = HD.uid('o'), q = Object.assign({ id, wall: w.id, hinge: -1, swing: 1 }, win ? { type: 'window', w: 1200, h: 1500, sill: 900 } : { type: 'door', w: 900, h: 2100, sill: 0 });
    q.w = Math.min(q.w, Math.floor(len)); q.pos = R(HD.clamp(grid(HD.project(w, p.x, p.y).u, p), q.w / 2, len - q.w / 2));
    const pano = !win && HD.openingsOf(L, w).find((o) => o.type === 'panorama' && Math.abs(o.pos - q.pos) < o.w / 2);
    if (pano) { // a door on a panorama wall is a terrace door (sliding; can be changed to swinging)
      Object.assign(q, { type: 'terrace', slide: true, sill: 0, h: pano.h, w: Math.min(1800, pano.w) });
      q.pos = R(HD.clamp(q.pos, pano.pos - pano.w / 2 + q.w / 2, pano.pos + pano.w / 2 - q.w / 2));
    }
    HD.edit(() => L.openings.push(q)); HD.select({ type: 'opening', id, level: L.id });
  }
  const begin = (p, fn, more) => { drag = Object.assign({ fn, sx: p.sx, sy: p.sy, on: false }, more); return true; };

  HD.tool = {
    down(p) { // true = the tool uses this press; false = the view may pan or turn
      const t = S.tool, L = HD.level();
      if (t === 'select' || t === 'terrain' || (t === 'zone' && (p.handle || (p.hit && p.hit.type === 'zone')))) {
        if (p.handle) { const fn = resizer(p.handle, p); return begin(p, fn, fn && fn.cleanup ? { cleanup: fn.cleanup } : {}); }
        if (p.ctrl && p.hit && (t === 'select' || p.hit.type === 'tpoint')) { HD.toggle(p.hit); return true; }
        if (!p.hit) { // select or terrain tool, mouse, 2D: drag a box over empty space
          if (t === 'zone' || p.view !== '2d' || !p.mouse) return false;
          const b = boxer(p); return begin(p, b.fn, { box: true, end: b.end });
        }
        if (S.group.length > 1 && HD.picked(p.hit)) { const hit = p.hit; return begin(p, groupMover(S.group, p.x, p.y, p), { click: () => HD.select(hit) }); }
        HD.select(p.hit);
        const fn = mover(p.hit, p.x, p.y, p.sy, p.px);
        return fn ? begin(p, fn) : p.view === '2d';
      }
      if (t === 'wall') {
        const s = snap(p, from);
        if (from && Math.hypot(s.x - from.x, s.y - from.y) >= 100) { const a = from, id = HD.uid('w'); HD.edit(() => L.walls.push({ id, x1: a.x, y1: a.y, x2: s.x, y2: s.y, t: 100 })); HD.select({ type: 'wall', id, level: L.id }); }
        from = s; return true;
      }
      if (['door', 'window', 'panorama'].includes(t) && p.hit && p.hit.type === 'opening') { // on an existing door or window: select it (and drag it along its wall)
        HD.select(p.hit); const fn = mover(p.hit, p.x, p.y, p.sy, p.px); return fn ? begin(p, fn) : true;
      }
      if (t === 'match') { // copy attributes: the first click (or Shift-click) takes them, every next click gives them
        if (!p.hit) return false;
        const pick = () => { const a = HD.attrsOf(p.hit); if (!a) { HD.toast('This has no attributes to copy. Pick a wall, door, window, object, floor, outdoor part, ramp or path.'); return; } HD.match = a; HD.select(p.hit); HD.emit('match'); };
        if (!HD.match || p.shift || !HD.find(HD.match.ref)) { pick(); return true; }
        if (HD.same(HD.match.ref, p.hit)) return true;
        let ok = false; const src = HD.attrsOf(HD.match.ref) || HD.match; HD.edit(() => { ok = HD.applyAttrs(src, p.hit); }); // as the source is now
        if (!ok) HD.toast(`Only onto the same kind (${HD.matchName ? HD.matchName(HD.match) : 'same kind'}). Shift-click to copy from this one instead.`);
        return true;
      }
      if (t === 'door' || t === 'window') { placeOpening(p, t === 'window'); return true; }
      if (t === 'panorama') { // press on a wall and drag along it; a click glazes the whole wall
        const near = p.hit && p.hit.type === 'wall' && p.hit.level === L.id ? { wall: HD.find(p.hit) } : HD.nearestWall(L, p.x, p.y, p.px * 25);
        if (!near) { HD.toast('Press on a wall of this level and drag along it.'); return true; }
        const w = near.wall, g = HD.wallGeo(w), u0 = HD.project(w, p.x, p.y).u, span = (u) => { const [lo, hi] = HD.clearSpan(L, w); return [HD.clamp(Math.min(u0, u), lo, hi), HD.clamp(Math.max(u0, u), lo, hi)]; };
        let last = u0;
        return begin(p, (c) => {
          last = grid(HD.project(w, c.x, c.y).u, c); const [a, b] = span(last);
          setPreview({ x1: w.x1 + g.ux * a, y1: w.y1 + g.uy * a, x2: w.x1 + g.ux * b, y2: w.y1 + g.uy * b, t: w.t + 80 });
        }, { box: true, end: (moved) => {
          setPreview(null);
          const [a, b] = moved ? span(last) : HD.clearSpan(L, w); let id = null;
          HD.edit(() => { id = HD.makePanorama(L, w, a, b); });
          if (id) HD.select({ type: 'opening', id, level: L.id }); else HD.toast('Too short for a panorama window.');
        } });
      }
      if (t === 'room') { const id = HD.uid('r'); HD.edit(() => L.rooms.push({ id, name: HD.t ? HD.t('Room') : 'Room', x: R(p.x), y: R(p.y), area: null })); HD.setTool('select'); HD.select({ type: 'room', id, level: L.id }); return true; }
      if (t === 'skylight') { // a roof window, its long side down the slope
        let ref = null; HD.edit(() => { ref = HD.addRoofHole(HD.roofWindow(p.x, p.y), true); }); if (ref) { HD.setTool('select'); HD.select(ref); } else HD.toast('That is not on the roof.'); return true;
      }
      if (POLY.includes(t)) { // click corner by corner; click the first one again, double-click or Enter to finish
        const first = poly && poly[0], lastP = poly && poly[poly.length - 1];
        if (poly && poly.length >= 3 && Math.hypot(p.x - first.x, p.y - first.y) < p.px * 14) { finishPoly(); return true; }
        const s = polySnap(p), again = lastP && press && Math.hypot(p.sx - press.x, p.sy - press.y) < 4; typed = ''; press = { x: p.sx, y: p.sy };
        if (lastP && (again || Math.hypot(s.x - lastP.x, s.y - lastP.y) < 20)) { if (poly.length >= (t === 'knife' ? 2 : 3)) finishPoly(); return true; } // double-click
        poly = (poly || []).concat([s]); polyPreview(null); return true;
      }
      if (t === 'outdoor') { // centred on the click
        const k = S.toolArg, d = HD.OUTDOOR[k], id = HD.uid('u'), q = { id, kind: k, x: HD.round(p.x - d[1] / 2, 50), y: HD.round(p.y - d[2] / 2, 50), w: d[1], d: d[2], rot: 0 };
        HD.edit(() => L.outdoor.push(HD.normOutdoor([q])[0])); HD.setTool('select'); HD.select({ type: 'out', id, level: L.id }); return true;
      }
      if (t === 'item') {
        const k = S.toolArg, d = HD.ITEMS[k], id = HD.uid('i'), it = { id, kind: k, x: HD.round(p.x - d[1] / 2, 50), y: HD.round(p.y - d[2] / 2, 50), w: d[1], d: d[2], rot: 0 };
        if (k === 'stairs') Object.assign(it, { z0: 0, z1: L.h + L.slab, dir: 'n', steps: R((L.h + L.slab) / 180) });
        HD.edit(() => L.items.push(it)); HD.setTool('select'); HD.select({ type: 'item', id, level: L.id }); return true;
      }
      return false;
    },
    move(p) {
      if (drag) {
        if (!drag.on) { if (Math.hypot(p.sx - drag.sx, p.sy - drag.sy) < 4) return; drag.on = true; if (!drag.box) HD.begin(); }
        drag.fn(p); if (!drag.box) HD.live();
      } else if (S.tool === 'wall' && from) { const s = snap(p, from); setPreview({ x1: from.x, y1: from.y, x2: s.x, y2: s.y, t: 100 }); }
      else if (POLY.includes(S.tool) && poly) polyPreview(polySnap(p));
    },
    up() {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.box) d.end(d.on);
      else if (d.on) { if (d.cleanup) d.cleanup(); HD.commit(); HD.emit('select'); } else if (d.click) d.click();
    },
    cancel() { poly = null; typed = ''; aim = null; HD.previewPoly = null; if (drag && drag.on && !drag.box) HD.cancel(); if (HD.marquee) { HD.marquee = null; HD.emit('preview'); } drag = null; from = null; setPreview(null); },
    // the pointer moved (any button state), from either view: G / R / S follow it
    pointer(p) { last = p; if (modal) apply(); },
    modal: () => (modal ? { kind: modal.kind, text: `${modal.text}${modal.axis ? ` · only ${modal.axis.toUpperCase()}` : ''}${modal.typed ? ` · typed ${modal.typed}` : ''}` } : null),
    start: modalStart,
    confirm: () => modalEnd(true),
    abort: () => modalEnd(false),
    key(k) { // keys while G / R / S runs; true = used
      if (!modal) return false;
      if (k === 'enter') modalEnd(true); else if (k === 'escape') modalEnd(false);
      else if ((k === 'x' || k === 'y' || (k === 'z' && modal.kind === 's')) && modal.kind !== 'r') { modal.axis = modal.axis === k ? null : k; apply(); }
      else if (/^[0-9.]$/.test(k) || (k === '-' && !modal.typed)) { modal.typed += k; apply(); }
      else if (k === 'backspace') { modal.typed = modal.typed.slice(0, -1); apply(); }
      return true;
    },
    boxSelect,
    polyKey(k) { // while drawing an outline: a number is the length of this side (cm), Enter sets it or finishes, Backspace takes the last corner back
      if (!POLY.includes(S.tool) || !poly) return false;
      if (/^[0-9.,]$/.test(k)) { if (typed.length < 8) typed += k === ',' ? '.' : k; polyPreview(null); return true; }
      if (typed && k === 'backspace') { typed = typed.slice(0, -1); polyPreview(null); return true; }
      if (typed && k === 'enter') { const s = typedPoint(); if (!s) { HD.toast('Point the mouse in the direction of the line first, then type its length.'); return true; } poly = poly.concat([s]); typed = ''; aim = null; press = null; polyPreview(null); return true; }
      if (k === 'enter') { if (poly.length >= (S.tool === 'knife' ? 2 : 3)) finishPoly(); return true; }
      if (k === 'backspace') { poly = poly.slice(0, -1); if (!poly.length) poly = null; polyPreview(null); return true; }
      return false;
    },
    nudge(dx, dy) { // arrow keys: 50 mm
      if (!S.sel) return false;
      const fn = S.group.length > 1 ? groupMover(S.group, 0, 0, { sy: 0, px: 1 }) : mover(S.sel, 0, 0, 0, 1); if (!fn) return false;
      HD.edit(() => fn({ x: dx * 50, y: dy * 50, sy: dy * 50, alt: true })); HD.emit('select'); return true;
    },
  };
  HD.on('tool', () => { if (S.tool === 'match') { HD.match = S.sel && S.group.length < 2 ? HD.attrsOf(S.sel) : null; HD.emit('match'); } else HD.match = null; from = null; setPreview(null); poly = null; typed = ''; aim = null; if (HD.previewPoly) { HD.previewPoly = null; HD.emit('preview'); } });
  HD.on('level', () => { from = null; setPreview(null); });
})(window.HD);
