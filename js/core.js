/* HouseDitor core: state, undo, events, module registry, geometry helpers, storage and share codes.
 * Plain scripts on one global (HD), like the container configurator, so index.html also opens by double-click.
 * All model values are whole millimetres. See README.md for the data model and how to add a module.
 */
window.HD = { modules: [], builtins: [], locked: [] };
(function (HD) {
  'use strict';

  // ---------- events ----------
  const subs = {};
  HD.on = (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); };
  HD.emit = (ev, data) => (subs[ev] || []).forEach((fn) => fn(data));

  // ---------- modules ----------
  // { id, title, toggle, normalise(house), draw2d(ctx), build3d(ctx), panel(box), fields(ref, el), checks(house) } - all optional
  HD.register = (m) => { HD.modules.push(m); HD.layers[m.id] = true; };
  HD.layers = {};
  HD.active = () => HD.modules.filter((m) => HD.layers[m.id] !== false);

  // ---------- small helpers ----------
  HD.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  HD.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  HD.round = (v, s) => Math.round(v / s) * s;
  HD.uid = (p) => p + Math.random().toString(36).slice(2, 8);
  HD.m = (mm, d) => (mm / 1000).toFixed(d == null ? 2 : d);
  // lengths are shown in centimetres everywhere (like the drawings); areas in m², height marks as ±0.00 in metres
  HD.cm = (mm) => { const v = Math.round(mm / 10 * 10) / 10; return String(Number.isInteger(v) ? v : v.toFixed(1)); };
  HD.len = (mm) => HD.cm(mm) + ' cm';
  HD.z = (mm) => (mm === 0 ? '±' : mm > 0 ? '+' : '−') + HD.m(Math.abs(mm));

  // ---------- geometry ----------
  HD.wallGeo = (w) => {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = Math.hypot(dx, dy) || 1;
    return { len, ux: dx / len, uy: dy / len, nx: -dy / len, ny: dx / len };
  };
  HD.project = (w, x, y) => {
    const g = HD.wallGeo(w);
    return { u: (x - w.x1) * g.ux + (y - w.y1) * g.uy, v: (x - w.x1) * g.nx + (y - w.y1) * g.ny, g };
  };
  HD.nearestWall = (L, x, y, tol) => {
    let best = null;
    L.walls.forEach((w) => {
      const p = HD.project(w, x, y), d = Math.hypot(p.v, p.u < 0 ? p.u : p.u > p.g.len ? p.u - p.g.len : 0) - w.t / 2;
      if (d < tol && (!best || d < best.d)) best = { wall: w, d, u: p.u };
    });
    return best;
  };
  HD.bounds = (L) => { // outer faces of the house walls on a level
    let b = null;
    const src = L.walls.filter((w) => w.ext).length ? L.walls.filter((w) => w.ext) : L.walls;
    src.forEach((w) => [[w.x1, w.y1], [w.x2, w.y2]].forEach(([x, y]) => {
      const h = w.t / 2;
      if (!b) b = { x0: x - h, x1: x + h, y0: y - h, y1: y + h };
      b.x0 = Math.min(b.x0, x - h); b.x1 = Math.max(b.x1, x + h); b.y0 = Math.min(b.y0, y - h); b.y1 = Math.max(b.y1, y + h);
    }));
    return b || { x0: 0, x1: 10000, y0: 0, y1: 8000 };
  };

  // Enclosed area (m2) around each room label: flood fill on a 20 mm grid between the walls.
  HD.roomAreas = (L) => {
    const out = {};
    if (!L.walls.length || !L.rooms.length) return out;
    const { grid, nx, ny, X0, Y0, G } = wallGrid(L);
    const size = [0], open = [false];
    L.rooms.forEach((r) => {
      const i = Math.floor((r.x - X0) / G), j = Math.floor((r.y - Y0) / G);
      if (i < 0 || j < 0 || i >= nx || j >= ny) return;
      const s = j * nx + i;
      if (grid[s] === -1) return;
      if (!grid[s]) { const f = fill(grid, nx, ny, s, size.length); size.push(f.count * G * G / 1e6); open.push(f.edge); }
      out[r.id] = open[grid[s]] ? null : size[grid[s]]; // null = not enclosed
    });
    return out;
  };
  // fills one space from cell s with the number id; edge = it leaks out of the plan (not enclosed)
  function fill(grid, nx, ny, s, id, cells) {
    const st = [s]; let count = 0, edge = false; grid[s] = id;
    while (st.length) {
      const k = st.pop(), a = k % nx, c = (k - a) / nx; count++; if (cells) cells.push(k);
      if (a === 0 || c === 0 || a === nx - 1 || c === ny - 1) { edge = true; continue; }
      for (const q of [k - 1, k + 1, k - nx, k + nx]) if (!grid[q]) { grid[q] = id; st.push(q); }
    }
    return { count, edge };
  }
  // the plan as a 20 mm grid: -1 = wall or floor opening, 0 = free
  function wallGrid(L) {
    const G = 20, b = HD.bounds(L), pad = 200, X0 = b.x0 - pad, Y0 = b.y0 - pad;
    const nx = Math.min(3000, Math.ceil((b.x1 - b.x0 + 2 * pad) / G)), ny = Math.min(3000, Math.ceil((b.y1 - b.y0 + 2 * pad) / G));
    const grid = new Int32Array(nx * ny);
    L.walls.forEach((w) => {
      const g = HD.wallGeo(w), e = w.t / 2;
      const i0 = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - e - X0) / G)), i1 = Math.min(nx - 1, Math.ceil((Math.max(w.x1, w.x2) + e - X0) / G));
      const j0 = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - e - Y0) / G)), j1 = Math.min(ny - 1, Math.ceil((Math.max(w.y1, w.y2) + e - Y0) / G));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = X0 + (i + 0.5) * G - w.x1, y = Y0 + (j + 0.5) * G - w.y1;
        const u = x * g.ux + y * g.uy, v = x * g.nx + y * g.ny;
        if (Math.abs(v) < e && u > -1 && u < g.len + 1) grid[j * nx + i] = -1;
      }
    });
    L.zones.filter((z) => z.kind === 'hole').forEach((z) => { // an opening in the floor is not floor area
      const pts = z.pts && HD.shapeOf(z);
      for (let j = Math.max(0, Math.floor((z.y - Y0) / G)); j < Math.min(ny, (z.y + z.d - Y0) / G); j++) for (let i = Math.max(0, Math.floor((z.x - X0) / G)); i < Math.min(nx, (z.x + z.w - X0) / G); i++) if (!pts || HD.inPoly(pts, X0 + (i + 0.5) * G, Y0 + (j + 0.5) * G)) grid[j * nx + i] = -1;
    });
    return { grid, nx, ny, X0, Y0, G };
  }

  // Recalculate the rooms of a level from its walls: every enclosed space (from 0.8 m²) gets a name (new spaces get
  // one guessed from the objects in it), every name gets its measured area as its area. Names stay where they are.
  const GUESS = [[['bath', 'wc', 'basin'], 'Bathroom'], [['counter'], 'Kitchen'], [['bed'], 'Bedroom'], [['sofa', 'fireplace'], 'Living room'], [['stairs'], 'Stairs'], [['table'], 'Dining room']];
  HD.recalcRooms = (L) => {
    const res = { added: [], updated: 0, shared: [], open: [] };
    if (!L.walls.length) return res;
    const { grid, nx, ny, X0, Y0, G } = wallGrid(L), cellOf = (x, y) => { const i = Math.floor((x - X0) / G), j = Math.floor((y - Y0) / G); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; };
    const spaces = [null]; // id -> { area, edge, cells }
    for (let s = 0; s < grid.length; s++) if (!grid[s]) { const cells = [], f = fill(grid, nx, ny, s, spaces.length, cells); spaces.push({ area: f.count * G * G / 1e6, edge: f.edge, cells }); }
    const names = new Set(L.rooms.map((r) => r.name)), byId = new Map();
    L.rooms.forEach((r) => { const k = cellOf(r.x, r.y), id = k < 0 ? 0 : grid[k]; if (id > 0 && !spaces[id].edge) { if (!byId.has(id)) byId.set(id, []); byId.get(id).push(r); } else res.open.push(r.name); });
    const T = (s) => (HD.t ? HD.t(s) : s), room = T('Room'); // names in the chosen language
    const numbered = () => { let n = 1; while (names.has(room + ' ' + n)) n++; return room + ' ' + n; };
    spaces.forEach((sp, id) => {
      if (!sp || sp.edge || sp.area < 0.8) return;
      let rs = byId.get(id);
      if (!rs) { // a space without a name: label it near its middle, named after what stands in it
        let cx = 0, cy = 0; sp.cells.forEach((k) => { cx += k % nx; cy += Math.floor(k / nx); }); cx /= sp.cells.length; cy /= sp.cells.length;
        let best = sp.cells[0], bd = Infinity; const mid = Math.round(cy) * nx + Math.round(cx);
        if (grid[mid] === id) best = mid; else sp.cells.forEach((k) => { const d = (k % nx - cx) ** 2 + (Math.floor(k / nx) - cy) ** 2; if (d < bd) { bd = d; best = k; } });
        const kinds = new Set(L.items.filter((q) => { const k = cellOf(q.x + q.w / 2, q.y + q.d / 2); return k >= 0 && grid[k] === id; }).map((q) => q.kind));
        const g = GUESS.find(([ks]) => ks.some((k) => kinds.has(k))); let name = g ? T(g[1]) : numbered();
        if (g && g[1] === 'Bathroom' && !kinds.has('bath') && kinds.has('wc') && sp.area < 3) name = T('Toilet');
        if (g && names.has(name)) { let n = 2; while (names.has(`${name} ${n}`)) n++; name = `${name} ${n}`; }
        names.add(name);
        const r = { id: HD.uid('r'), name, x: Math.round(X0 + (best % nx + 0.5) * G), y: Math.round(Y0 + (Math.floor(best / nx) + 0.5) * G), area: null };
        L.rooms.push(r); rs = [r]; res.added.push(name);
      } else if (rs.length > 1) res.shared.push(rs.map((r) => r.name).join(' + '));
      const a = Math.round(sp.area * 100) / 100;
      rs.forEach((r) => { if (r.area !== a) { r.area = a; res.updated++; } });
    });
    return res;
  };

  // ---------- polygons (outdoor floors) ----------
  HD.polyArea = (pts) => { let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }); return a / 2; }; // signed, mm2
  HD.inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
  // ear clipping: triangles as index triples; works for any simple outline (no crossing edges)
  HD.triangulate = (pts) => {
    const n = pts.length; if (n < 3) return [];
    const idx = [...Array(n).keys()], s = Math.sign(HD.polyArea(pts)) || 1, out = [];
    const cross = (a, b, c) => ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) * s;
    const inTri = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      let cut = false;
      for (let i = 0; i < idx.length; i++) {
        const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = pts[ia], b = pts[ib], c = pts[ic];
        if (cross(a, b, c) <= 0) continue;
        if (idx.some((k) => k !== ia && k !== ib && k !== ic && inTri(pts[k], a, b, c))) continue;
        out.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) break; // crossing edges: give up on the rest
    }
    if (idx.length === 3) out.push(idx.slice());
    return out;
  };

  // ---------- model: check and clean anything that comes from outside (codes, files, storage) ----------
  const num = (v, d, lo, hi) => { v = Number(v); return Number.isFinite(v) ? HD.clamp(Math.round(v), lo == null ? -1e6 : lo, hi == null ? 1e6 : hi) : d; };
  const str = (v, d, max) => (typeof v === 'string' ? v.slice(0, max || 120) : d);
  const list = (v, max) => (Array.isArray(v) ? v.slice(0, max || 2000).filter((q) => q && typeof q === 'object') : []);
  const ID = (v, p) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : HD.uid(p));
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const flags = (s, o) => { if (s.est) o.est = true; if (s.note) o.note = str(s.note, '', 400); return o; };
  HD.clean = { num, str, list, ID, flags };
  HD.OPENINGS = { door: 'Door', double: 'Double door', garage: 'Garage door', window: 'Window', glass: 'Glass wall / sliding door', panorama: 'Panorama window', terrace: 'Terrace door', opening: 'Open passage' };
  HD.ITEMS = {
    stairs: ['Stairs', 1000, 3000], column: ['Column', 300, 300, 0], chimney: ['Chimney', 480, 1150, 0], fireplace: ['Fireplace', 700, 350, 1100],
    bath: ['Bath', 750, 1700, 550], basin: ['Basin', 600, 500, 850], wc: ['Toilet', 400, 600, 420], counter: ['Kitchen counter', 2000, 600, 900],
    wardrobe: ['Wardrobe', 600, 2000, 2200], table: ['Table', 900, 1600, 750], bed: ['Bed', 1600, 2000, 500], sofa: ['Sofa', 2200, 850, 750], radiator: ['Radiator', 1000, 120, 600], boiler: ['Boiler', 900, 650, 1100],
  };
  HD.ZONES = { floor: 'Floor slab', hole: 'Floor opening', foundation: 'Foundation' };

  HD.normalise = (src) => {
    if (!src || typeof src !== 'object' || !Array.isArray(src.levels) || !src.levels.length) throw new Error('This is not a HouseDitor house.');
    const h = { v: 1, name: str(src.name, 'House', 80) };
    h.levels = list(src.levels, 20).map((L) => {
      const o = { id: ID(L.id, 'l'), name: str(L.name, 'Level', 60), z: num(L.z, 0), h: num(L.h, 2600, 500, 20000), slab: num(L.slab, 300, 50, 2000) };
      o.walls = list(L.walls).map((w) => {
        const q = flags(w, { id: ID(w.id, 'w'), x1: num(w.x1, 0), y1: num(w.y1, 0), x2: num(w.x2, 0), y2: num(w.y2, 0), t: num(w.t, 100, 20, 1500) });
        if (w.ext) q.ext = true; if (w.toRoof) q.toRoof = true; if (w.h) q.h = num(w.h, 1000, 100, 20000);
        return q;
      }).filter((w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1) >= 50);
      const ids = new Set(o.walls.map((w) => w.id));
      o.openings = list(L.openings).filter((p) => ids.has(p.wall)).map((p) => Object.assign(flags(p, {
        id: ID(p.id, 'o'), wall: p.wall, type: has(HD.OPENINGS, p.type) ? p.type : 'door', pos: num(p.pos, 0), w: num(p.w, 900, 100, 20000), h: num(p.h, 2100, 100, 20000), sill: num(p.sill, 0, 0, 20000),
        hinge: p.hinge === 1 ? 1 : -1, swing: p.swing === -1 ? -1 : 1,
      }), p.type === 'terrace' ? { slide: p.slide !== false } : {})); // terrace door: sliding (default) or swinging
      o.rooms = list(L.rooms).map((r) => flags(r, { id: ID(r.id, 'r'), name: str(r.name, 'Room', 60), x: num(r.x, 0), y: num(r.y, 0), area: Number.isFinite(r.area) ? r.area : null }));
      o.items = list(L.items).filter((i) => has(HD.ITEMS, i.kind)).map((i) => {
        const q = flags(i, { id: ID(i.id, 'i'), kind: i.kind, x: num(i.x, 0), y: num(i.y, 0), w: num(i.w, 600, 20, 30000), d: num(i.d, 600, 20, 30000), rot: Number.isFinite(+i.rot) ? ((Math.round(+i.rot * 10) / 10) % 360 + 360) % 360 : 0 }); // degrees, clockwise in the plan
        if (i.label) q.label = str(i.label, '', 60);
        if (i.h != null && Number.isFinite(+i.h)) q.h = num(i.h, 1000, 20, 20000); // own height; without it the table in HD.ITEMS is used
        if (i.kind === 'stairs') Object.assign(q, { z0: num(i.z0, 0), z1: num(i.z1, o.h + o.slab), dir: ['n', 's', 'e', 'w'].includes(i.dir) ? i.dir : 'n', steps: num(i.steps, 15, 1, 60) });
        return q;
      });
      o.outdoor = HD.normOutdoor ? HD.normOutdoor(L.outdoor) : []; // terraces, pools, gazebos... (outdoor module)
      o.zones = list(L.zones).filter((z) => has(HD.ZONES, z.kind)).map((z) => { const q = flags(z, { id: ID(z.id, 'z'), kind: z.kind, x: num(z.x, 0), y: num(z.y, 0), w: num(z.w, 1000, 50), d: num(z.d, 1000, 50) }); if (z.kind === 'foundation') q.depth = num(z.depth, 1000, 100, 20000); const pts = HD.cleanPts(z.pts); if (pts) q.pts = pts; return q; });
      return o;
    });
    const seen = new Set(); // ids must be unique or selection would hit the wrong thing
    h.levels.forEach((L) => { if (seen.has(L.id)) L.id = HD.uid('l'); seen.add(L.id); });
    h.levels.sort((a, b) => a.z - b.z);
    HD.modules.forEach((m) => { if (m.normalise) m.normalise(h, src); });
    return h;
  };

  HD.empty = () => HD.normalise({ name: 'New house', levels: [{ id: 'ground', name: 'Ground floor', z: 0, h: 2600, zones: [] }] });

  // ---------- state + undo ----------
  const S = HD.state = { house: null, level: null, site: false, roof: false, sel: null, group: [], tool: 'select', toolArg: null, dirty: false }; // group: several selected (sel = the last one)
  const undo = [], redo = [];
  const snap = () => JSON.stringify(S.house);
  HD.level = (id) => S.house.levels.find((L) => L.id === (id || S.level)) || S.house.levels[0];
  const KEYS = { wall: 'walls', opening: 'openings', item: 'items', room: 'rooms', zone: 'zones', out: 'outdoor' };
  HD.find = (ref) => {
    if (!ref) return null;
    if (KEYS[ref.type]) { const L = S.house.levels.find((q) => q.id === ref.level); return L ? L[KEYS[ref.type]].find((q) => q.id === ref.id) || null : null; }
    if (ref.type === 'level') return S.house.levels.find((q) => q.id === ref.id) || null;
    for (const m of HD.modules) if (m.find) { const r = m.find(ref); if (r) return r; }
    return null;
  };
  HD.same = (a, b) => !!a && !!b && a.type === b.type && a.id === b.id && (a.level || '') === (b.level || '');
  let before = null;
  HD.begin = () => { before = snap(); };                       // start of a drag
  HD.live = () => HD.emit('change', { live: true });           // during it
  HD.commit = () => {                                          // end of it
    if (before && before !== snap()) { undo.push(before); if (undo.length > 100) undo.shift(); redo.length = 0; S.dirty = true; }
    before = null; HD.emit('change', {});
  };
  HD.cancel = () => { if (before) S.house = JSON.parse(before); before = null; HD.emit('change', {}); };
  HD.edit = (fn) => { HD.begin(); fn(S.house); HD.commit(); };
  const step = (from, to) => { if (!from.length) return; to.push(snap()); S.house = JSON.parse(from.pop()); S.dirty = true; S.group = S.group.filter(HD.find); if (S.group.length < 2) S.group = []; if (!HD.find(S.sel)) S.sel = null; if (!S.house.levels.some((L) => L.id === S.level)) S.level = S.house.levels[0].id; HD.emit('change', {}); HD.emit('select'); };
  HD.undo = () => step(undo, redo);
  HD.redo = () => step(redo, undo);
  HD.canUndo = () => undo.length > 0;
  HD.canRedo = () => redo.length > 0;
  const SITEONLY = ['lot', 'path', 'terrain']; // tools of the Site tab
  const tabLeft = () => { const gone = S.site ? SITEONLY.includes(S.tool) : S.roof && S.tool === 'skylight'; S.site = false; S.roof = false; if (gone) HD.setTool('select'); };
  const toRoof = () => { tabLeft(); S.roof = true; S.level = S.house.levels[S.house.levels.length - 1].id; HD.emit('level'); }; // the walls of the top level are what the roof snaps to
  HD.select = (ref) => {
    S.sel = ref || null; S.group = [];
    if (ref && ref.level && (ref.level !== S.level || S.site || S.roof)) { S.level = ref.level; tabLeft(); HD.emit('level'); }
    if (ref && ['lot', 'side', 'path'].includes(ref.type) && !S.site) { tabLeft(); S.site = true; HD.emit('level'); }
    if (ref && ['roof', 'rhole'].includes(ref.type) && !S.roof && HD.find(ref)) toRoof();
    HD.emit('select');
  };
  // several at once: only elements of one level (and terrain ramps/pits) can be grouped; terrain points only with each other
  HD.groupable = (ref) => !!ref && (!!KEYS[ref.type] || ref.type === 'cut' || ref.type === 'path' || ref.type === 'tpoint');
  const pointish = (r) => r.type === 'tpoint';
  HD.selection = () => (S.group.length ? S.group : S.sel ? [S.sel] : []);
  HD.picked = (ref) => HD.selection().some((r) => HD.same(r, ref));
  HD.selectMany = (refs) => {
    let l = refs.filter(HD.find); const last = l[l.length - 1];
    if (last) l = l.filter((r) => pointish(r) === pointish(last)); // never terrain points mixed with other things
    if (l.length < 2) { HD.select(l[0]); return; }
    S.group = l; S.sel = l[l.length - 1];
    const lv = l.find((r) => r.level); if (lv && lv.level !== S.level) { S.level = lv.level; HD.emit('level'); }
    HD.emit('select');
  };
  HD.toggle = (ref) => { // Ctrl-click: add to or take out of the selection
    if (!HD.groupable(ref)) { HD.select(ref); return; }
    let l = HD.selection().filter(HD.groupable);
    const i = l.findIndex((r) => HD.same(r, ref));
    if (i >= 0) l.splice(i, 1); else { if ((ref.level && ref.level !== S.level) || (l.length && pointish(l[0]) !== pointish(ref))) l = []; l.push(ref); }
    HD.selectMany(l);
  };
  HD.setLevel = (id) => { S.level = id; S.sel = null; S.group = []; tabLeft(); HD.emit('level'); HD.emit('select'); };
  // the Site tab: the whole lot from above (lot, fences, paths, ground); levels are shown faded
  HD.setSite = (on) => { S.site = !!on; S.roof = false; S.sel = null; S.group = []; HD.setTool('select'); HD.emit('level'); HD.emit('select'); };
  // the Roof tab: the roof from above, over the faded walls of the top level
  HD.setRoof = () => { HD.setTool('select'); if (!S.roof) toRoof(); HD.select({ type: 'roof', id: 'roof' }); };
  HD.setTool = (t, arg) => { S.tool = t; S.toolArg = arg || null; HD.emit('tool'); };
  HD.removeMany = (refs) => {
    if (refs.length < 2) { HD.remove(refs[0]); return; }
    HD.edit(() => refs.forEach((ref) => {
      if (!KEYS[ref.type]) { const m = HD.modules.find((q) => q.remove && q.find && q.find(ref)); if (m) m.remove(ref); return; }
      const L = HD.level(ref.level), k = KEYS[ref.type];
      L[k] = L[k].filter((q) => q.id !== ref.id);
      if (ref.type === 'wall') L.openings = L.openings.filter((p) => p.wall !== ref.id);
    }));
    HD.select(null);
  };
  HD.remove = (ref) => {
    if (!ref || !KEYS[ref.type]) { const m = HD.modules.find((q) => q.remove && q.find && q.find(ref)); if (m) { HD.edit(() => m.remove(ref)); HD.select(null); } return; }
    HD.edit(() => {
      const L = HD.level(ref.level), k = KEYS[ref.type];
      L[k] = L[k].filter((q) => q.id !== ref.id);
      if (ref.type === 'wall') L.openings = L.openings.filter((p) => p.wall !== ref.id);
    });
    HD.select(null);
  };
  // ---------- clipboard (Ctrl+C / Ctrl+X / Ctrl+V), inside this page ----------
  // Doors and windows go with their wall. Pasting on the level they came from shifts them by 50 cm each time;
  // on another level they land in the same place, so walls can be carried from floor to floor.
  HD.clip = null;
  HD.copy = () => {
    const refs = HD.selection().filter((r) => KEYS[r.type]); if (!refs.length) return 0;
    const L = HD.level(refs[0].level), got = (t) => refs.filter((r) => r.type === t && r.level === L.id).map(HD.find).filter(Boolean);
    const walls = got('wall'), ids = new Set(walls.map((w) => w.id));
    const openings = L.openings.filter((p) => ids.has(p.wall));
    const clip = JSON.parse(JSON.stringify({ walls, openings, items: got('item'), rooms: got('room'), zones: got('zone'), outdoor: got('out') }));
    const n = clip.walls.length + clip.items.length + clip.rooms.length + clip.zones.length + clip.outdoor.length;
    if (!n) return 0;
    HD.clip = Object.assign(clip, { from: L.id, times: {} });
    return n + clip.openings.length;
  };
  HD.cut = () => { const n = HD.copy(); if (n) HD.removeMany(HD.selection().filter((r) => KEYS[r.type])); return n; };
  HD.paste = () => {
    const c = HD.clip; if (!c) return 0;
    const L = HD.level(), t = c.times[L.id] = (c.times[L.id] || 0) + 1, d = 500 * (L.id === c.from ? t : t - 1), refs = [], map = {};
    const add = (type, list, fn) => list.forEach((o) => { const q = JSON.parse(JSON.stringify(o)); q.id = HD.uid(type[0]); map[o.id] = q.id; fn(q); L[KEYS[type]].push(q); if (type !== 'opening') refs.push({ type, id: q.id, level: L.id }); });
    HD.edit(() => {
      add('wall', c.walls, (q) => { q.x1 += d; q.y1 += d; q.x2 += d; q.y2 += d; });
      add('opening', c.openings, (q) => { q.wall = map[q.wall]; });
      ['item', 'room', 'zone', 'out'].forEach((type) => add(type, c[KEYS[type]] || [], (q) => { q.x += d; q.y += d; }));
    });
    HD.selectMany(refs);
    return refs.length;
  };

  HD.load = (house, opt) => {
    const h = HD.normalise(house);
    undo.length = 0; redo.length = 0;
    S.house = h; S.sel = null; S.group = []; S.dirty = !!(opt && opt.dirty);
    const g = h.levels.find((L) => L.id === 'ground') || h.levels.reduce((a, L) => (Math.abs(L.z) < Math.abs(a.z) ? L : a));
    S.level = g.id; S.roof = false;
    HD.emit('load'); HD.emit('level'); HD.emit('select'); HD.emit('change', {});
  };

  // ---------- share code: HDH1. + base64url(deflate(JSON)) ----------
  const PREFIX = 'HDH1.', MAX = 5e6;
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const pipe = async (u8, stream) => {
    const rd = new Blob([u8]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > MAX) { rd.cancel(); throw new Error('too big'); } parts.push(value); }
    const out = new Uint8Array(n); let o = 0; parts.forEach((p) => { out.set(p, o); o += p.length; });
    return out;
  };
  HD.encode = async (house) => PREFIX + b64(await pipe(new TextEncoder().encode(JSON.stringify(house)), new CompressionStream('deflate-raw')));
  // accepts a bare code, or a whole link / message that contains one
  HD.decode = async (text) => {
    let found = false;
    // first as written, then without line breaks (mail and chat programs may wrap a long code)
    for (const t of [String(text), String(text).replace(/\s+/g, '')]) {
      const hit = t.match(/HDH1\.([\w-]+)/);
      if (!hit) continue;
      found = true;
      let obj;
      try { obj = JSON.parse(new TextDecoder().decode(await pipe(unb64(hit[1]), new DecompressionStream('deflate-raw')))); } catch (e) { continue; }
      return HD.normalise(obj);
    }
    throw new Error(found ? 'The code is damaged or incomplete. Copy the whole code and try again.' : 'No house code found. A code starts with ' + PREFIX);
  };

  // ---------- copy attributes: how one element is made (size, height, type, material…) onto others of the same kind,
  // never where they are. Same kind = same type, and the same opening type or object / outdoor / floor kind.
  const PLACE = { wall: ['x1', 'y1', 'x2', 'y2'], opening: ['wall', 'pos'], item: ['x', 'y', 'rot'], zone: ['x', 'y'], out: ['x', 'y', 'rot', 'pts'], cut: ['x', 'y'], path: ['pts'] };
  HD.attrKind = (ref, q) => (q && PLACE[ref.type] ? ref.type + ':' + (ref.type === 'opening' ? q.type : ['item', 'out', 'zone'].includes(ref.type) ? q.kind : '') : null);
  const attrSkip = (ref, q) => new Set(['id', 'est', 'note', 'name'].concat(PLACE[ref.type], ref.type === 'out' && q.kind === 'floor' ? ['w', 'd'] : [])); // a drawn floor's size is its outline
  HD.attrsOf = (ref) => {
    const q = HD.find(ref), kind = HD.attrKind(ref, q); if (!kind) return null;
    const skip = attrSkip(ref, q), a = {}; Object.keys(q).forEach((k) => { if (!skip.has(k)) a[k] = JSON.parse(JSON.stringify(q[k])); });
    return { kind, a, ref };
  };
  HD.applyAttrs = (src, ref) => { // true = changed; rectangles keep their centre, openings stay inside their wall
    const q = HD.find(ref); if (!src || !q || HD.attrKind(ref, q) !== src.kind || (src.ref && HD.same(src.ref, ref))) return false;
    const skip = attrSkip(ref, q), c = q.w != null && q.x != null ? { x: q.x + q.w / 2, y: q.y + q.d / 2 } : null;
    Object.keys(q).forEach((k) => { if (!skip.has(k) && !(k in src.a)) delete q[k]; }); // optional settings the source does not have
    Object.assign(q, JSON.parse(JSON.stringify(src.a)));
    if (c && !skip.has('w')) { q.x = Math.round(c.x - q.w / 2); q.y = Math.round(c.y - q.d / 2); }
    if (ref.type === 'opening') { const w = HD.level(ref.level).walls.find((k) => k.id === q.wall), len = HD.wallGeo(w).len; q.w = Math.min(q.w, Math.floor(len)); q.pos = Math.round(HD.clamp(q.pos, q.w / 2, len - q.w / 2)); }
    return true;
  };

  // ---------- QR codes: a long code is cut into numbered parts that fit in an easy-to-scan QR code ----------
  // A part reads HDQ1.<set>.<i>.<n>.<piece>: set = a short fingerprint of the whole code (so parts of different
  // shares never mix), i of n (from 1), piece = that slice of the code. base = a web address to put in front (optional),
  // so a phone's normal camera opens HouseDitor with that part.
  HD.QR_MAX = 1000;
  const fingerprint = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(36).padStart(7, '0').slice(-6); };
  HD.qrParts = (code, base, max) => {
    const m = max || HD.QR_MAX, n = Math.max(1, Math.ceil(code.length / m)), size = Math.ceil(code.length / n), set = fingerprint(code), out = [];
    for (let i = 0; i < n; i++) out.push(`${base ? base + '#' : ''}HDQ1.${set}.${i + 1}.${n}.${code.slice(i * size, (i + 1) * size)}`);
    return out;
  };
  HD.qrRead = (text) => { const m = String(text).match(/HDQ1\.([0-9a-z]{6})\.(\d{1,3})\.(\d{1,3})\.([\w.-]+)/); if (!m) return null; const i = +m[2], n = +m[3]; return i >= 1 && i <= n ? { set: m[1], i, n, piece: m[4] } : null; };
  // adds a scanned part to a collection { set, n, got: { i: piece } }; returns what happened
  HD.qrAdd = (col, text) => {
    const p = HD.qrRead(text); if (!p) return { col, kind: 'none' };
    let kind = 'new';
    if (!col || col.set !== p.set || col.n !== p.n) { kind = col && Object.keys(col.got).length ? 'restart' : 'new'; col = { set: p.set, n: p.n, got: {} }; }
    else if (col.got[p.i]) kind = 'again';
    col.got[p.i] = p.piece;
    return { col, kind, i: p.i };
  };
  HD.qrMissing = (col) => { const l = []; for (let i = 1; i <= col.n; i++) if (!col.got[i]) l.push(i); return l; };
  HD.qrJoin = (col) => { if (HD.qrMissing(col).length) return null; let s = ''; for (let i = 1; i <= col.n; i++) s += col.got[i]; return fingerprint(s) === col.set ? s : null; };

  // ---------- online share: the code is encrypted here with a random key (AES-GCM, 128 bit), only the scrambled
  // text goes to a paste service; the key travels in the link after the #, which browsers never send to a server.
  // Link: <site>#HDS1.<service letter>.<paste id>.<key>
  HD.sealShare = async (code) => {
    const raw = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(code)));
    const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
    return { key: b64(raw), data: 'HDE1.' + b64(all) };
  };
  HD.openShare = async (data, key) => {
    try {
      const m = String(data).match(/HDE1\.([\w-]+)/), all = unb64(m[1]), raw = unb64(key); if (raw.length !== 16) throw new Error('key');
      const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, k, all.slice(12)));
    } catch (e) { throw new Error('The shared house could not be opened: the link is incomplete or the online copy was changed.'); }
  };
  HD.shareLink = (text) => { const m = String(text).match(/HDS1\.([a-z])\.([\w-]{3,40})\.([\w-]{22})/); return m ? { svc: m[1], id: m[2], key: m[3] } : null; };

  // ---------- locked presets: AES-GCM, key from the password with PBKDF2-SHA256 ----------
  // Only the locked copy is published; the readable house stays in private/ (see tools/lock-house.cjs).
  const keyFrom = async (password, salt, iter) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  HD.lock = async (house, password, iter = 600000) => {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = await pipe(new TextEncoder().encode(JSON.stringify(house)), new CompressionStream('deflate-raw'));
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt, iter), plain));
    return { iter, salt: b64(salt), iv: b64(iv), data: b64(data) };
  };
  HD.unlock = async (locked, password) => {
    if (!(window.crypto && crypto.subtle)) throw new Error('This browser cannot unlock here. Open HouseDitor through its web address or Start HouseDitor.cmd.');
    let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(locked.iv) }, await keyFrom(String(password), unb64(locked.salt), locked.iter), unb64(locked.data)); } catch (e) { throw new Error('Wrong password.'); }
    return HD.normalise(JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(plain), new DecompressionStream('deflate-raw')))));
  };

  // ---------- storage: the house being edited + the preset library (this browser only) ----------
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  HD.store = {
    current: () => read('hd.current'),
    saveCurrent: () => write('hd.current', { house: S.house, dirty: S.dirty }),
    presets: () => { const l = read('hd.presets'); return Array.isArray(l) ? l.filter((p) => p && p.house) : []; },
    savePreset: (name, house) => {
      const l = HD.store.presets(), ok = write('hd.presets', [{ id: HD.uid('p'), name, saved: new Date().toISOString(), house }].concat(l));
      return ok;
    },
    // put another house in a saved preset: same name and place in the list, new date; false when it is gone or the storage is full
    overwritePreset: (id, house) => {
      const l = HD.store.presets(), p = l.find((q) => q.id === id); if (!p) return false;
      p.house = house; p.saved = new Date().toISOString(); return write('hd.presets', l);
    },
    removePreset: (id) => write('hd.presets', HD.store.presets().filter((p) => p.id !== id)),
  };
})(window.HD);
