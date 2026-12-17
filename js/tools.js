/* Editing tools, shared by the 2D and 3D views. Each view turns the pointer into a plan point and calls HD.tool.*
 * p = { x, y (mm), hit (element under the pointer), handle, px (mm per screen pixel), sx, sy, shift, alt, view } */
(function (HD) {
  'use strict';
  const S = HD.state, R = Math.round;
  const grid = (v, p) => (p.alt ? R(v) : HD.round(v, 50));
  let drag = null, from = null;

  // snap to wall ends, then a 50 mm grid. org = keep horizontal / vertical from there (Shift = any angle, Alt = no snapping)
  function snap(p, org, skip) {
    const tol = p.px * 10; let { x, y } = p, bx = null, by = null, lockX = false, lockY = false;
    if (org && !p.shift) { if (Math.abs(x - org.x) > Math.abs(y - org.y)) { y = org.y; lockY = true; } else { x = org.x; lockX = true; } }
    if (!p.alt) HD.level().walls.forEach((w) => {
      if (w === skip) return;
      [[w.x1, w.y1], [w.x2, w.y2]].forEach(([a, b]) => {
        const dx = Math.abs(a - x), dy = Math.abs(b - y);
        if (dx < tol && (!bx || dx < bx.d)) bx = { v: a, d: dx };
        if (dy < tol && (!by || dy < by.d)) by = { v: b, d: dy };
      });
    });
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
    if (ref.type === 'tpoint') { const z0 = q.z; return (c) => { q.z = HD.round(z0 + (sy0 - c.sy) * px, c.alt ? 10 : 50); }; }
    if (['item', 'room', 'zone', 'cut'].includes(ref.type)) { const ox = q.x, oy = q.y; return (c) => { q.x = grid(ox + c.x - x0, c); q.y = grid(oy + c.y - y0, c); }; }
    return null;
  }
  function resizer(handle) {
    const q = HD.find(S.sel); if (!q) return null;
    if (handle === 'size') return (c) => { q.w = Math.max(50, grid(c.x - q.x, c)); q.d = Math.max(50, grid(c.y - q.y, c)); };
    const n = +handle, org = { x: q['x' + (3 - n)], y: q['y' + (3 - n)] }, ops = HD.openingsOf(HD.level(), q).map((z) => [z, z.pos]), ox = q['x' + n], oy = q['y' + n], g = HD.wallGeo(q);
    return (c) => {
      const s = snap(c, org, q); if (Math.hypot(s.x - org.x, s.y - org.y) < 100) return;
      q['x' + n] = s.x; q['y' + n] = s.y;
      if (n === 1) ops.forEach(([z, pos]) => { z.pos = R(pos - ((s.x - ox) * g.ux + (s.y - oy) * g.uy)); });
    };
  }
  const setPreview = (v) => { if (v || HD.preview) { HD.preview = v; HD.emit('preview'); } };
  function placeOpening(p, win) {
    const L = HD.level(), near = p.hit && p.hit.type === 'wall' && p.hit.level === L.id ? { wall: HD.find(p.hit) } : HD.nearestWall(L, p.x, p.y, p.px * 25);
    if (!near) { HD.toast('Click on a wall of this level to place it.'); return; }
    const w = near.wall, len = HD.wallGeo(w).len, id = HD.uid('o'), q = Object.assign({ id, wall: w.id, hinge: -1, swing: 1 }, win ? { type: 'window', w: 1200, h: 1500, sill: 900 } : { type: 'door', w: 900, h: 2100, sill: 0 });
    q.w = Math.min(q.w, Math.floor(len)); q.pos = R(HD.clamp(grid(HD.project(w, p.x, p.y).u, p), q.w / 2, len - q.w / 2));
    HD.edit(() => L.openings.push(q)); HD.select({ type: 'opening', id, level: L.id });
  }
  const begin = (p, fn) => { drag = { fn, sx: p.sx, sy: p.sy, on: false }; return true; };

  HD.tool = {
    down(p) { // true = the tool uses this press; false = the view may pan or turn
      const t = S.tool, L = HD.level();
      if (t === 'select' || t === 'terrain' || (t === 'zone' && (p.handle || (p.hit && p.hit.type === 'zone')))) {
        if (p.handle) return begin(p, resizer(p.handle));
        if (!p.hit) return false;
        HD.select(p.hit);
        const fn = mover(p.hit, p.x, p.y, p.sy, p.px);
        return fn ? begin(p, fn) : p.view === '2d';
      }
      if (t === 'wall') {
        const s = snap(p, from);
        if (from && Math.hypot(s.x - from.x, s.y - from.y) >= 100) { const a = from, id = HD.uid('w'); HD.edit(() => L.walls.push({ id, x1: a.x, y1: a.y, x2: s.x, y2: s.y, t: 100 })); HD.select({ type: 'wall', id, level: L.id }); }
        from = s; return true;
      }
      if (t === 'door' || t === 'window') { placeOpening(p, t === 'window'); return true; }
      if (t === 'room') { const id = HD.uid('r'); HD.edit(() => L.rooms.push({ id, name: 'Room', x: R(p.x), y: R(p.y), area: null })); HD.setTool('select'); HD.select({ type: 'room', id, level: L.id }); return true; }
      if (t === 'item') {
        const k = S.toolArg, d = HD.ITEMS[k], id = HD.uid('i'), it = { id, kind: k, x: HD.round(p.x - d[1] / 2, 50), y: HD.round(p.y - d[2] / 2, 50), w: d[1], d: d[2], rot: 0 };
        if (k === 'stairs') Object.assign(it, { z0: 0, z1: L.h + L.slab, dir: 'n', steps: R((L.h + L.slab) / 180) });
        HD.edit(() => L.items.push(it)); HD.setTool('select'); HD.select({ type: 'item', id, level: L.id }); return true;
      }
      return false;
    },
    move(p) {
      if (drag) {
        if (!drag.on) { if (Math.hypot(p.sx - drag.sx, p.sy - drag.sy) < 4) return; drag.on = true; HD.begin(); }
        drag.fn(p); HD.live();
      } else if (S.tool === 'wall' && from) { const s = snap(p, from); setPreview({ x1: from.x, y1: from.y, x2: s.x, y2: s.y, t: 100 }); }
    },
    up() { if (drag) { const on = drag.on; drag = null; if (on) { HD.commit(); HD.emit('select'); } } },
    cancel() { if (drag && drag.on) HD.cancel(); drag = null; from = null; setPreview(null); },
    nudge(dx, dy) { // arrow keys: 50 mm
      if (!S.sel) return false;
      const fn = mover(S.sel, 0, 0, 0, 1); if (!fn) return false;
      HD.edit(() => fn({ x: dx * 50, y: dy * 50, sy: dy * 50, alt: true })); HD.emit('select'); return true;
    },
  };
  HD.on('tool', () => { from = null; setPreview(null); });
  HD.on('level', () => { from = null; setPreview(null); });
})(window.HD);
