/* User interface: toolbar, level tabs, side panel, library, sharing and start-up. */
(function (HD) {
  'use strict';
  const S = HD.state, $ = (id) => document.getElementById(id);
  // tiny element builder: text is always set as text, never as HTML
  const h = (tag, props, ...kids) => { const e = document.createElement(tag); Object.entries(props || {}).forEach(([k, v]) => { if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }); e.append(...kids.filter((k) => k != null)); return e; };
  let tab = 'edit', timer = 0;
  HD.toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 3600); };

  // ---------- tools ----------
  const TOOLS = [['select', 'Select', 'V'], ['wall', 'Wall', 'W'], ['door', 'Door', 'D'], ['window', 'Window', 'N'], ['panorama', 'Panorama', 'P'], ['slab', 'Draw floor', 'B'], ['knife', 'Cut', 'C'], ['zone', 'Floors', 'F'], ['outfloor', 'Outdoor floor', 'O'], ['room', 'Room name', 'M'], ['match', 'Copy attributes', 'A']];
  const HINTS = {
    select: 'Drag over empty space to select several, Ctrl-click adds or removes. G move, R rotate, S scale. 3D: middle-drag or Alt+left-drag orbits.',
    wall: 'Click to start a wall, click again to end it. Shift: any angle. Esc: stop.', door: 'Click a wall to place a door. On a panorama window it becomes a terrace door. Click an existing door or window to select it.', lot: 'Click the lot corners one by one (Shift: any angle). Click the first corner, double-click or press Enter to finish. This replaces the lot boundary.', path: 'Click the corners of a path or driveway; click the first corner, double-click or press Enter to finish. It lies on the ground.', outfloor: 'Click corner by corner (Shift: any angle). Click the first corner, double-click or press Enter to finish; Backspace takes a corner back.', panorama: 'Press on a wall and drag along it to make floor-to-ceiling glass. A click glazes the whole wall.', window: 'Click a wall to place a window.', match: 'Click the one to copy from (a door, window, wall, object…), then click the ones that should be made the same. Their place stays. Shift-click: copy from another one. Esc: done.', room: 'Click inside a room to name it.',
    zone: 'Click a floor slab or floor opening to change it. Draw new ones with Draw floor (B), cut holes with Cut (C).',
    slab: 'Click the corners of the floor slab. Lines run straight or at 45° (Shift: any angle); type a length in cm and press Enter for an exact side. Click the first corner or press Enter to finish.',
    knife: 'Click the corners of a shape, then the first one again, to cut it out of the floor. To split a floor or wall in two: click one side, double-click the other.', skylight: 'Click on the roof to place a roof window.', terrain: 'Drag an orange point up or down, or click it and type a height. Drag a box (or Ctrl-click) to take several; they go up and down together.', item: 'Click where it should go.', outdoor: 'Click where it should go. It sits on the ground, a deck or a floor below it by itself.',
  };
  const SITETOOLS = [['select', 'Select', 'V'], ['lot', 'Lot boundary', 'L'], ['path', 'Path / driveway', ''], ['terrain', 'Terrain', 'T']];
  const ROOFTOOLS = [['select', 'Select', 'V'], ['knife', 'Cut', 'C'], ['skylight', 'Roof window', 'K']];
  const ROOFHINTS = { select: 'Drag a square handle to resize the roof, the round one to shift the ridge. Click a cutout to change it. In 3D, drag the cones for the heights.', knife: 'Click the corners of a shape on the roof, then the first one again, to cut it out. Lines run straight or at 45° (Shift: any angle); type a length in cm and press Enter for an exact side.' };
  const hintOf = () => (S.roof && ROOFHINTS[S.tool]) || HINTS[S.tool] || '';
  function tools() {
    const n = $('tools'); n.replaceChildren();
    if (S.site || S.roof) { (S.site ? SITETOOLS : ROOFTOOLS).forEach(([id, t, k]) => n.append(h('button', { title: k ? `${t} (${k})` : t, 'aria-pressed': String(S.tool === id), onclick: () => HD.setTool(id) }, t))); $('hint').textContent = hintOf(); return; }
    TOOLS.forEach(([id, t, k]) => n.append(h('button', { title: `${t} (${k})`, 'aria-pressed': String(S.tool === id), onclick: () => HD.setTool(id) }, t)));
    const s = h('select', { 'aria-label': 'Add an object', onchange: () => { if (s.value) HD.setTool('item', s.value); } }, h('option', { value: '' }, 'Add…'));
    Object.keys(HD.ITEMS).forEach((k) => s.append(h('option', { value: k, selected: S.tool === 'item' && S.toolArg === k }, HD.ITEMS[k][0])));
    const o = h('select', { 'aria-label': 'Add something outdoors', onchange: () => { if (o.value) HD.setTool('outdoor', o.value); } }, h('option', { value: '' }, 'Outdoor…'));
    Object.keys(HD.OUTDOOR || {}).forEach((k) => o.append(h('option', { value: k, selected: S.tool === 'outdoor' && S.toolArg === k }, HD.OUTDOOR[k][0])));
    n.append(s, o); $('hint').textContent = HINTS[S.tool] || ''; matchHint();
  }
  function levels() {
    $('levels').replaceChildren(h('button', { role: 'tab', className: 'site-tab', 'aria-selected': String(!!S.site), title: 'The whole lot from above: boundary, fences, paths, ground (L draws the lot)', onclick: () => HD.setSite(true) }, 'Site'),
      h('button', { role: 'tab', className: 'site-tab', 'aria-selected': String(!!S.roof), title: 'The roof from above: shape, ridge, cutouts and roof windows', onclick: () => HD.setRoof() }, 'Roof'),
      ...S.house.levels.slice().reverse().map((L) => h('button', { role: 'tab', 'aria-selected': String(!S.site && !S.roof && L.id === S.level), onclick: () => HD.setLevel(L.id) }, L.name, h('small', {}, HD.z(L.z)))));
  }

  // ---------- side panel: form helpers handed to the modules ----------
  function form(box, ref) {
    const run = (fn) => { HD.edit(fn); panel(); };
    const row = (label, input, wide) => box.append(h('label', { className: 'f' + (wide ? ' wide' : '') }, h('span', {}, label), input));
    const f = {
      // lengths are stored in mm and shown in cm, like on the drawings; raw = plain number
      num(label, v, set, lo, hi, raw) {
        const k = raw ? 1 : 10, i = h('input', { type: 'number', step: 'any', value: v == null ? '' : String(+(v / k).toFixed(2)), placeholder: v == null ? 'different' : '' });
        i.onchange = () => { const x = parseFloat(i.value); if (!Number.isFinite(x)) { panel(); return; } run(() => set(HD.clamp(raw ? x : Math.round(x * k), lo == null ? -1e6 : lo, hi == null ? 1e6 : hi))); };
        row(raw ? label : label + ' (cm)', i);
      },
      text(label, v, set) { const i = h('input', { type: 'text', value: v == null ? '' : v, placeholder: v == null ? 'different' : '', maxLength: 60 }); i.onchange = () => run(() => set(i.value.trim())); row(label, i, true); },
      select(label, v, opts, set) { const s = h('select', {}); if (v == null) s.append(h('option', { value: '', selected: true, disabled: true }, '— different —')); Object.keys(opts).forEach((k) => s.append(h('option', { value: k, selected: k === v }, opts[k]))); s.onchange = () => run(() => set(s.value)); row(label, s, true); },
      check(label, v, set) { const i = h('input', { type: 'checkbox', checked: !!v }); i.indeterminate = v == null; i.onchange = () => run(() => set(i.checked)); box.append(h('label', { className: 'chk' }, i, label)); },
      info(label, t) { if (label && t.length < 30) box.append(h('div', { className: 'f' }, h('span', {}, label), h('output', {}, t))); else box.append(h('p', { className: 'info' }, t)); },
      button(label, fn) { let b = box.lastElementChild; if (!b || !b.classList.contains('btns')) { b = h('div', { className: 'btns' }); box.append(b); } b.append(h('button', { onclick: () => run(fn) }, label)); },
      // a small table; click(i) makes rows clickable
      table(head, rows, click) {
        const t = h('table', { className: 'calc' }, h('thead', {}, h('tr', {}, ...head.map((x) => h('th', {}, x)))), h('tbody', {}, ...rows.map((r, i) => h('tr', click ? { className: 'link', onclick: () => click(i), title: 'Select it' } : r[0] === 'All' ? { className: 'sum' } : {}, ...r.map((x) => h('td', {}, x))))));
        box.append(t);
      },
      rect(q) { rectFields(f, q); },
    };
    return f;
  }
  const rectFields = (f, q) => { f.num('Left', q.x, (v) => { q.x = v; }); f.num('Top', q.y, (v) => { q.y = v; }); f.num('Width', q.w, (v) => { q.w = v; }, 50); f.num('Depth', q.d, (v) => { q.d = v; }, 50); };

  // ---------- several selected: the fields they have in common, one kind at a time ----------
  // Each module's own fields are run once per element into a recorder; a field shows when every element has it
  // (same label), with the value when they agree and empty ("different") when not. A change goes to all of them.
  function recordFields(ref) {
    const out = [], seen = {}, m = owner(ref), q = HD.find(ref);
    const put = (k) => (...a) => { const key = k + '|' + a[0]; seen[key] = (seen[key] || 0) + 1; out.push({ k, key: key + '|' + seen[key], a }); };
    const f = { num: put('num'), text: put('text'), select: put('select'), check: put('check'), info: put('info'), button: put('button'), table() {}, rect(r) { rectFields(f, r); } };
    if (m && m.fields && q) m.fields(ref, q, f);
    return out;
  }
  function sharedFields(box, refs) {
    const all = refs.map(recordFields), f = form(box), n = refs.length;
    const same = (l) => (l.every((v) => v === l[0]) ? l[0] : null);
    all[0].forEach((e) => {
      const l = all.map((r) => r.find((x) => x.key === e.key)); if (l.some((x) => !x)) return; // not on every one of them
      const vals = l.map((x) => x.a[1]), every = (i) => (v) => l.forEach((x) => x.a[i](v));
      if (e.k === 'num') f.num(e.a[0], same(vals), every(2), e.a[3], e.a[4], e.a[5]);
      else if (e.k === 'text') f.text(e.a[0], same(vals), every(2));
      else if (e.k === 'select') f.select(e.a[0], same(vals), e.a[2], every(3));
      else if (e.k === 'check') f.check(e.a[0], vals.every((v) => !!v === !!vals[0]) ? !!vals[0] : null, every(2));
      else if (e.k === 'info') { const v = same(vals); if (v != null) f.info(e.a[0], v); else if (e.a[0]) f.info(e.a[0], 'different'); }
      else if (e.k === 'button') f.button(`${e.a[0]} (all ${n})`, () => l.forEach((x) => x.a[1]()));
    });
    const m = owner(refs[0]); if (m && m.groupFields) m.groupFields(refs, f);
  }
  // the kinds in a mixed selection: walls, doors, wardrobes… (rooms all count as rooms), largest first;
  // a type with several kinds also gets an "all kinds" entry (all objects, all openings)
  let groupKind = null;
  function groupKinds(refs) {
    const kinds = new Map(), types = new Map();
    refs.forEach((r) => {
      const q = HD.find(r); if (!q) return;
      const sub = ['opening', 'item', 'zone', 'out'].includes(r.type), title = sub ? titleOf(r, q) : NAMES[r.type] || r.type, key = r.type + (sub ? '|' + title : '');
      if (!kinds.has(key)) kinds.set(key, { key, title, refs: [] }); kinds.get(key).refs.push(r);
      if (!types.has(r.type)) types.set(r.type, new Set()); types.get(r.type).add(key);
    });
    const l = [...kinds.values()];
    types.forEach((keys, type) => { if (keys.size > 1) l.push({ key: type + '|*', title: `${NAMES[type]} (all kinds)`, refs: refs.filter((r) => r.type === type && HD.find(r)) }); });
    return l.sort((a, b) => b.refs.length - a.refs.length);
  }
  function groupTab(box) {
    const kinds = groupKinds(S.group), count = kinds.filter((k) => !k.key.endsWith('|*'));
    const deletable = S.group.some((r) => r.type !== 'tpoint'), copyable = S.group.some((r) => r.level);
    box.append(h('h2', {}, `${S.group.length} selected`), h('p', { className: 'info' }, count.map((k) => `${k.refs.length} × ${k.title}`).join(', ') + (deletable ? '. Drag one of them or use the arrow keys to move them together.' : '. Drag one of them up or down (or use the arrow keys) and they all go up or down together.') + ' Ctrl-click takes one out.'));
    if (deletable) box.append(h('div', { className: 'btns' }, copyable ? h('button', { onclick: doCopy }, 'Copy') : null, copyable ? h('button', { onclick: doCut }, 'Cut') : null, h('button', { className: 'danger', onclick: () => HD.removeMany(S.group) }, 'Delete')));
    if (!kinds.length) return;
    const cur = kinds.find((k) => k.key === groupKind) || kinds[0];
    const s = h('select', { 'aria-label': 'Which of the selected to edit', onchange: () => { groupKind = s.value; panel(); } }, ...kinds.map((k) => h('option', { value: k.key, selected: k === cur }, `${k.refs.length} × ${k.title}`)));
    box.append(h('h2', {}, kinds.length > 1 ? 'Edit together' : `Edit all ${cur.refs.length} together`));
    if (kinds.length > 1) box.append(h('label', { className: 'f wide' }, h('span', {}, 'Which ones'), s));
    sharedFields(box, cur.refs);
    if (kinds.length > 1) box.append(h('div', { className: 'btns' }, h('button', { onclick: () => HD.selectMany(cur.refs) }, `Keep only these ${cur.refs.length} selected`)));
  }
  const NAMES = { wall: 'Wall', opening: 'Opening', item: 'Object', room: 'Room', zone: 'Floor area', cut: 'Ramp or pit', out: 'Outdoor', side: 'Lot side', lot: 'Lot', path: 'Path / driveway', tpoint: 'Terrain point', roof: 'Roof', rhole: 'Roof cutout', terrain: 'Terrain' };
  HD.matchName = (m) => { const q = m && HD.find(m.ref); return q ? titleOf(m.ref, q).toLowerCase() : ''; };
  const matchHint = () => { if (S.tool === 'match' && !S.site) $('hint').textContent = HD.match ? `Copying from this ${HD.matchName(HD.match)}: click others of the same kind to make them the same (their place stays). Shift-click: copy from another one. Esc: done.` : HINTS.match; };
  HD.on('match', matchHint);
  const owner = (ref) => HD.modules.find((m) => m.types && m.types.includes(ref.type));
  const titleOf = (ref, q) => (ref.type === 'opening' ? HD.OPENINGS[q.type] : ref.type === 'item' ? HD.ITEMS[q.kind][0] : ref.type === 'zone' ? HD.ZONES[q.kind] : ref.type === 'out' ? HD.OUTDOOR[q.kind][0] : ref.type === 'room' ? q.name : ref.type === 'rhole' && q.glass ? 'Roof window' : NAMES[ref.type]);
  function noteBox(q) {
    if (!q.note && !q.est) return null;
    const b = h('div', { className: 'note' + (q.est ? '' : ' plain') }, q.note || 'This is an estimate.');
    if (q.est) b.append(h('div', { className: 'btns' }, h('button', { onclick: () => { HD.edit(() => { delete q.est; delete q.note; }); panel(); } }, 'Mark as checked')));
    return b;
  }

  const clipNote = (n) => HD.toast(n ? `${n} copied. Ctrl+V pastes on any level.` : 'Nothing to copy. Doors and windows are copied together with their wall.');
  const doCopy = () => clipNote(HD.copy());
  const doCut = () => { const n = HD.cut(); if (n) HD.toast(`${n} cut. Ctrl+V pastes on any level.`); else clipNote(0); };
  const doPaste = () => { if (!HD.clip) { HD.toast('Copy something first (Ctrl+C).'); return; } if (S.tool !== 'select') HD.setTool('select'); const n = HD.paste(); HD.toast(`${n} pasted on ${HD.level().name}.`); };
  function editTab(box, pin) {
    const sel = pin || S.sel, q = HD.find(sel), L = HD.level();
    if (pin) { // a pinned window: only that element, whatever is selected
      if (!q) { box.append(h('p', { className: 'info' }, 'This element no longer exists.')); return; }
      box.append(h('h2', {}, titleOf(sel, q))); const n = noteBox(q); if (n) box.append(n);
      const m = owner(sel); if (m && m.fields) m.fields(sel, q, form(box, sel));
      return;
    }
    if (S.group.length > 1) groupTab(box);
    else if (q) {
      box.append(h('h2', {}, titleOf(S.sel, q))); const n = noteBox(q); if (n) box.append(n);
      const m = owner(S.sel); if (m && m.fields) m.fields(S.sel, q, form(box, S.sel));
      if (!['roof', 'terrain', 'tpoint', 'side'].includes(S.sel.type)) box.append(h('div', { className: 'btns' }, S.sel.level ? h('button', { onclick: doCopy }, 'Copy') : null, S.sel.level ? h('button', { onclick: doCut }, 'Cut') : null, h('button', { className: 'danger', onclick: () => HD.remove(S.sel) }, 'Delete')));
      if (HD.attrsOf(S.sel) && S.tool !== 'match') box.append(h('div', { className: 'btns' }, h('button', { title: 'Make others of the same kind like this one (A)', onclick: () => HD.setTool('match') }, 'Copy attributes to others…')));
    } else if (S.site) { box.append(h('h2', {}, 'Site')); HD.sitePanel(form(box), box, h); return; }
    else if (S.roof) { const ref = { type: 'roof', id: 'roof' }; box.append(h('h2', {}, 'Roof')); owner(ref).fields(ref, S.house.roof, form(box, ref)); return; }
    else box.append(h('p', { className: 'info' }, 'Click a wall, opening, object or room in either view to edit it. In 3D, click once to select and then drag to move.'));
    if (S.roof && S.sel && S.sel.type === 'rhole') box.append(h('div', { className: 'btns' }, h('button', { onclick: () => HD.select({ type: 'roof', id: 'roof' }) }, 'Back to the whole roof')));
    if (S.site || S.roof) return; // the level settings below do not belong to the Site and Roof tabs
    box.append(h('h2', {}, 'Level: ' + L.name));
    const f = form(box);
    f.text('Name', L.name, (v) => { L.name = v || 'Level'; });
    f.num('Floor height from ±0.00', L.z, (v) => { L.z = v; S.house.levels.sort((a, b) => a.z - b.z); });
    f.num('Room height', L.h, (v) => { L.h = v; }, 500, 20000); f.num('Floor thickness', L.slab, (v) => { L.slab = v; }, 50, 2000);
    const zone = (kind) => { const b = HD.bounds(L), id = HD.uid('z'), whole = kind === 'floor'; L.zones.push({ id, kind, x: Math.round(whole ? b.x0 : (b.x0 + b.x1) / 2 - 500), y: Math.round(whole ? b.y0 : (b.y0 + b.y1) / 2 - 500), w: Math.round(whole ? b.x1 - b.x0 : 1000), d: Math.round(whole ? b.y1 - b.y0 : 1000) }); S.sel = { type: 'zone', id, level: L.id }; };
    f.button('Add floor slab', () => zone('floor')); f.button('Add floor opening', () => zone('hole'));
    box.append(h('div', { className: 'btns' }, h('button', { title: 'Find every space enclosed by walls on this level: new spaces get a name (guessed from the objects in them), every name gets its measured area', onclick: () => {
      let r; HD.edit(() => { r = HD.recalcRooms(L); });
      const t = [`${r.updated} room ${r.updated === 1 ? 'area' : 'areas'} updated`];
      if (r.added.length) t.push(`new: ${r.added.join(', ')}`);
      if (r.shared.length) t.push(`one space, two names: ${r.shared.join('; ')}`);
      if (r.open.length) t.push(`not enclosed by walls (no area): ${r.open.join(', ')}`);
      if (r.added.length) t.push('Click a name to rename it. Ctrl+Z undoes all of it.');
      HD.toast(t.join(' · '));
    } }, 'Recalculate rooms and areas')));
    if (HD.clip) box.append(h('div', { className: 'btns' }, h('button', { onclick: doPaste }, 'Paste here (Ctrl+V)')));
  }

  function houseTab(box) {
    box.append(h('h2', {}, 'Show'));
    const layer = (id, title) => { const i = h('input', { type: 'checkbox', checked: id === 'ghost' ? !!HD.layers.ghost : HD.layers[id] !== false }); i.onchange = () => { HD.layers[id] = i.checked; HD.emit('layers'); }; box.append(h('label', { className: 'chk' }, i, title)); };
    HD.modules.filter((m) => !m.fixed).forEach((m) => layer(m.id, m.title)); layer('dims', 'Dimensions');
    HD.modules.filter((m) => m.housePanel && HD.layers[m.id] !== false).forEach((m) => { box.append(h('h2', {}, m.title)); m.housePanel(form(box)); });
    ['roof', 'terrain'].forEach((t) => { const ref = { type: t, id: t }, q = HD.find(ref), m = owner(ref); if (!q) return; box.append(h('h2', {}, NAMES[t])); const n = noteBox(q); if (n) box.append(n); m.fields(ref, q, form(box, ref)); });
    const t = S.house.terrain; if (t) t.cuts.forEach((c) => box.append(h('button', { className: 'row', onclick: () => { HD.select({ type: 'cut', id: c.id }); show('edit'); } }, c.name, h('small', {}, `${HD.z(c.z0)} to ${HD.z(c.z1)}`))));
    box.append(h('h2', {}, 'Levels')); const f = form(box), lv = S.house.levels;
    f.button('Add a level on top', () => { const a = lv[lv.length - 1], id = HD.uid('l'); lv.push({ id, name: HD.t('New level'), z: a.z + a.h + 300, h: 2600, slab: 300, walls: JSON.parse(JSON.stringify(a.walls.filter((w) => w.ext && !w.h))), openings: [], rooms: [], items: [], zones: JSON.parse(JSON.stringify(a.zones.filter((z) => z.kind === 'floor'))) }); S.level = id; S.sel = null; HD.emit('level'); });
    if (lv.length > 1) f.button('Delete “' + HD.level().name + '”', () => { lv.splice(lv.indexOf(HD.level()), 1); S.level = lv[0].id; S.sel = null; HD.emit('level'); });
  }

  // everything that is an estimate, or a room whose measured area differs from the written one
  function checks() {
    const out = [], KEY = { walls: 'wall', openings: 'opening', items: 'item', rooms: 'room', zones: 'zone' };
    [['terrain', S.house.terrain], ['roof', S.house.roof]].forEach(([t, q]) => { if (q && q.est) out.push({ ref: { type: t, id: t }, title: NAMES[t], note: q.note }); });
    S.house.levels.forEach((L) => Object.keys(KEY).forEach((k) => L[k].filter((q) => q.est).forEach((q) => { const ref = { type: KEY[k], id: q.id, level: L.id }; out.push({ ref, title: `${titleOf(ref, q)} · ${L.name}`, note: q.note }); })));
    return out;
  }
  function checkTab(box) {
    const l = checks();
    box.append(h('h2', {}, 'To check'), h('p', { className: 'info' }, l.length ? 'These values are estimates: they are missing or hard to read on the drawings. They are amber in the plan. Correct a value if needed, then mark it as checked.' : 'Nothing is marked as an estimate.'));
    const by = new Map(); l.forEach((c) => { const k = c.note || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(c); });
    by.forEach((group, note) => { box.append(h('div', { className: 'note' }, note || 'Estimate')); group.forEach((c) => box.append(h('button', { className: 'row', onclick: () => { HD.select(c.ref); show('edit'); } }, c.title))); if (group.length > 1) box.append(h('div', { className: 'btns' }, h('button', { onclick: () => HD.edit(() => group.forEach((c) => { const q = HD.find(c.ref); delete q.est; delete q.note; })) }, `Mark all ${group.length} as checked`))); });
  }
  function panel() {
    const box = $('panel'), y = box.scrollTop, keep = box.dataset.tab === tab; box.replaceChildren(); box.dataset.tab = tab;
    ({ edit: editTab, house: houseTab, check: checkTab })[tab](box); box.scrollTop = keep ? y : 0;
    document.querySelectorAll('[data-tab][role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    $('nCheck').textContent = checks().length || '';
    wins.forEach(drawWin);
  }

  // ---------- floating windows: any panel can be popped out, moved, resized; Pin keeps an Edit window on its element ----------
  const wins = [], WTITLE = { edit: 'Edit', house: 'House', check: 'To check', site: 'Site data', layers2d: 'Layers (2D)', layers3d: 'Layers (3D)' };
  // first size: this wide (px), as high as the content, always completely on the screen. A size set by hand is kept instead.
  const WWIDTH = { edit: 380, house: 480, check: 440, site: 520, layers2d: 460, layers3d: 460 };
  const geo = (() => { try { return JSON.parse(localStorage.getItem('hd.wins2')) || {}; } catch (e) { return {}; } })();
  const saveGeo = () => { try { localStorage.setItem('hd.wins2', JSON.stringify(geo)); } catch (e) { /* private mode */ } };
  let zTop = 60;
  function drawWin(w) {
    const y = w.body.scrollTop; w.body.replaceChildren();
    if (w.kind === 'edit') editTab(w.body, w.pin);
    else if (w.kind === 'house') houseTab(w.body);
    else if (w.kind === 'check') checkTab(w.body);
    else if (w.kind === 'site') HD.sitePanel(form(w.body), w.body, h);
    else if (w.kind === 'layers2d') layersInto(w.body);
    else if (w.kind === 'layers3d') layers3dInto(w.body);
    w.body.scrollTop = y;
    const q = w.pin && HD.find(w.pin); w.title.textContent = w.pin ? `📌 ${w.pin.type === 'room' && q ? q.name : HD.t(q ? titleOf(w.pin, q) : 'Removed')}` : WTITLE[w.kind];
    if (w.pinBtn) { w.pinBtn.setAttribute('aria-pressed', String(!!w.pin)); w.pinBtn.title = w.pin ? 'Unpin: follow the selection again' : 'Pin: keep showing this element'; }
    if (!w.size) { const b = w.body.scrollTop; fitWin(w); w.body.scrollTop = y || b; setTimeout(() => { if (!w.size) { const k = w.body.scrollTop; fitWin(w); w.body.scrollTop = k; } }); } // again once the texts are translated
  }
  // size a window to its content (unless it was resized by hand) and keep all of it on the screen
  function fitWin(w) {
    if (!w.el || !w.el.isConnected) return;
    const st = w.el.style, maxW = innerWidth - 16, maxH = Math.floor(innerHeight * 0.9);
    let W = Math.min(w.size ? w.size.w : WWIDTH[w.kind], maxW), H = Math.min(w.size ? w.size.h : maxH, maxH);
    st.width = W + 'px';
    if (!w.size) { st.height = '120px'; H = HD.clamp(w.el.offsetHeight - w.body.clientHeight + w.body.scrollHeight + 2, 140, maxH); }
    st.height = H + 'px'; w.auto = { w: W, h: H };
    const at = w.want, x = at.right != null ? at.right - W : at.x, y = at.bottom != null ? at.bottom - H : at.y;
    st.left = HD.clamp(x, 8, Math.max(8, innerWidth - W - 8)) + 'px'; st.top = HD.clamp(y, 8, Math.max(8, innerHeight - H - 8)) + 'px';
  }
  window.addEventListener('resize', () => wins.forEach(fitWin));
  const front = (w) => { w.el.style.zIndex = String(++zTop); };
  function closeWin(w) { wins.splice(wins.indexOf(w), 1); w.el.remove(); if (w.onClose) w.onClose(); }
  HD.openWindow = (kind, opt) => {
    opt = opt || {};
    const one = kind !== 'edit' && wins.find((k) => k.kind === kind); if (one) { front(one); return one; } // one of each, except Edit windows
    const g = geo[kind] || {}, off = wins.length * 24; // default place: left of the side panel, each next one a bit lower
    const want = g.x != null ? { x: g.x, y: g.y } : opt.at || { right: innerWidth - (innerWidth > 900 ? 336 : 8) - off, y: 70 + off };
    const title = h('span', { className: 'wt' }), body = h('div', { className: 'wbody' }), w = { kind, pin: opt.pin || null, body, title, want, size: g.w ? { w: g.w, h: g.h } : null, onClose: opt.onClose };
    const pinBtn = kind === 'edit' ? h('button', { className: 'wbtn', onclick: () => { w.pin = w.pin ? null : S.sel && S.group.length < 2 ? Object.assign({}, S.sel) : null; if (!w.pin && !S.sel) HD.toast('Select something first, then pin it.'); drawWin(w); } }, '📌') : null;
    const close = h('button', { className: 'wbtn', title: 'Close', 'aria-label': 'Close window', onclick: () => closeWin(w) }, '×');
    const bar = h('div', { className: 'wbar' }, title, pinBtn, close);
    w.pinBtn = pinBtn;
    w.el = h('section', { className: 'win', role: 'dialog', 'aria-label': WTITLE[kind] }, bar, body);
    document.body.append(w.el); wins.push(w); front(w);
    w.el.addEventListener('pointerdown', () => front(w));
    bar.addEventListener('pointerdown', (e) => { // drag by the title bar
      if (e.target.closest('button')) return;
      const r = w.el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; bar.setPointerCapture(e.pointerId);
      const mv = (ev) => { w.el.style.left = HD.clamp(ev.clientX - ox, -r.width + 80, innerWidth - 80) + 'px'; w.el.style.top = HD.clamp(ev.clientY - oy, 0, innerHeight - 40) + 'px'; };
      const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); const q = w.el.getBoundingClientRect(); w.want = { x: Math.round(q.left), y: Math.round(q.top) }; geo[kind] = Object.assign({}, geo[kind], w.want); saveGeo(); };
      bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
    });
    let t = 0; new ResizeObserver(() => { // only a size dragged by hand is remembered, not the automatic one
      clearTimeout(t); t = setTimeout(() => {
        const r = w.el.getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height);
        if (!w.el.isConnected || !w.auto || (Math.abs(W - w.auto.w) < 3 && Math.abs(H - w.auto.h) < 3)) return;
        w.size = w.auto = { w: W, h: H }; w.want = { x: Math.round(r.left), y: Math.round(r.top) }; geo[kind] = Object.assign({}, w.want, w.size); saveGeo();
      }, 300);
    }).observe(w.el);
    drawWin(w); fitWin(w); return w;
  };
  HD.windows = () => wins.map((w) => ({ kind: w.kind, pin: w.pin }));
  const show = (t) => { tab = t; panel(); };

  // ---------- library and sharing ----------
  const dlg = $('dlg');
  const open = (...kids) => { dlg.replaceChildren(...kids, h('div', { className: 'btns' }, h('button', { onclick: () => dlg.close() }, 'Close'))); if (!dlg.open) dlg.showModal(); };
  const clone = () => JSON.parse(JSON.stringify(S.house));
  const NOSPACE = 'The browser storage is full. Save the house as a file instead.';
  // replacing the open house never loses work: unsaved changes go to "My houses" first
  function replace(house, opt) {
    if (S.house && S.dirty && !HD.store.savePreset(S.house.name + ' (before opening another)', clone())) { HD.toast(NOSPACE); return false; }
    HD.load(house, opt); return true;
  }
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(); };
  // a locked preset: ask for the password, then open it like any other house
  function unlock(b) {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Password' }), msg = h('p', { className: 'info', role: 'status' });
    const go = async () => {
      if (!pw.value) return pw.focus();
      msg.textContent = 'Unlocking…';
      try { const house = await HD.unlock(b, pw.value); if (replace(house)) { dlg.close(); HD.toast('Unlocked. Your changes are saved in this browser only.'); } } catch (e) { msg.textContent = e.message; pw.select(); }
    };
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    open(h('h2', {}, b.name), h('p', {}, 'This house is stored encrypted. Enter the password to open it.'), h('div', { className: 'lib' }, h('span', {}, pw), h('button', { className: 'primary', onclick: go }, 'Unlock')), msg);
    pw.focus();
  }
  function library() {
    const items = HD.store.presets(), list = h('div', {});
    const line = (name, sub, ...btns) => h('div', { className: 'lib' }, h('span', {}, name, h('small', {}, sub)), ...btns);
    const load = (house) => { try { if (replace(house)) dlg.close(); } catch (e) { HD.toast(e.message); } };
    HD.builtins.forEach((b) => list.append(line(b.name, 'Built in', h('button', { onclick: () => load(b.house) }, 'Open'))));
    HD.locked.forEach((b) => list.append(line(b.name, 'Needs the password', h('button', { onclick: () => unlock(b) }, 'Unlock'))));
    const saved = (msg) => { S.dirty = false; HD.store.saveCurrent(); HD.toast(msg); library(); };
    // a button that asks once more before it does something that cannot be undone
    const sure = (text, ask, cls, fn) => h('button', { className: cls, onclick: (e) => { const b = e.currentTarget; if (b.dataset.sure) fn(); else { b.dataset.sure = '1'; b.textContent = ask; } } }, text);
    const over = (p) => { if (HD.store.overwritePreset(p.id, clone())) saved('Overwritten with the open house.'); else HD.toast(NOSPACE); };
    items.forEach((p) => {
      const o = sure('Overwrite', 'Really overwrite?', '', () => over(p)); o.title = 'Replace this saved house with the one that is open now';
      list.append(line(p.name, when(p.saved), h('button', { onclick: () => load(p.house) }, 'Open'), o, sure('Delete', 'Delete for good?', 'danger', () => { HD.store.removePreset(p.id); library(); })));
    });
    list.append(line('Empty house', 'Start from nothing', h('button', { onclick: () => load(HD.empty()) }, 'Open')));
    const name = h('input', { type: 'text', value: S.house.name, maxLength: 80, 'aria-label': 'Preset name' });
    const acts = h('div', { className: 'btns' }), same = h('p', { hidden: true }, 'A saved house already has this name.');
    const saveNew = () => { if (HD.store.savePreset(name.value.trim() || 'House', clone())) saved('Saved as a preset.'); else HD.toast(NOSPACE); };
    const choices = () => { // a name that is already in the list: overwrite that one, or keep both
      const n = (name.value.trim() || 'House').toLowerCase(), p = items.find((q) => String(q.name).toLowerCase() === n); same.hidden = !p;
      acts.replaceChildren(...(p ? [sure('Overwrite', 'Really overwrite?', 'primary', () => over(p)), h('button', { onclick: saveNew }, 'Save as new')] : [h('button', { className: 'primary', onclick: saveNew }, 'Save preset')]));
    };
    name.oninput = choices; choices();
    open(h('h2', {}, 'My houses'), h('p', {}, 'Presets are stored in this browser only. Share a code or save a file to move them elsewhere.'), list,
      h('h3', {}, 'Save the open house as a preset'), name, same, acts);
  }
  const copy = async (text, area) => { try { await navigator.clipboard.writeText(text); } catch (e) { area.focus(); area.select(); document.execCommand('copy'); } HD.toast('Copied.'); };
  const fileName = (ext) => (S.house.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'house') + ext;
  const save = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const isOnline = () => /^https?:$/.test(location.protocol) && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
  const takeHouse = (house, preset) => {
    if (preset) { if (HD.store.savePreset(house.name, house)) { HD.toast('Saved to My houses.'); return true; } HD.toast(NOSPACE); return false; }
    if (replace(house, { dirty: true })) { dlg.close(); HD.toast('House opened.'); return true; }
    return false;
  };

  // ---------- QR codes: the code in numbered parts, shown one at a time; the other device scans them in any order ----------
  // The QR maker and reader are loaded only when needed (jsDelivr, like three.js). Everything happens in the browser.
  const libs = {};
  const need = (src, name) => libs[src] || (libs[src] = new Promise((ok, no) => {
    if (window[name]) { ok(window[name]); return; }
    const t = document.createElement('script'); t.src = src; t.crossOrigin = 'anonymous';
    t.onload = () => (window[name] ? ok(window[name]) : no(new Error('load'))); t.onerror = () => { delete libs[src]; no(new Error('load')); };
    document.head.append(t);
  }));
  const QR_MAKE = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', QR_READ = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
  const OFFLINE = 'The QR tools could not be loaded. They need an internet connection the first time.';
  // ---------- one short QR code: the house goes encrypted to dpaste.com for 1 day, the key stays in the link ----------
  const SITE = () => (isOnline() ? location.href.split('#')[0] : 'https://mihistar.github.io/HouseDitor/');
  const PASTE = { d: { name: 'dpaste.com', url: (id) => `https://dpaste.com/${id}.txt` } };
  async function upload(code) {
    const s = await HD.sealShare(code);
    const r = await fetch('https://dpaste.com/api/v2/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'content=' + encodeURIComponent(s.data) + '&expiry_days=1&syntax=text' });
    if (r.status === 429) throw new Error('busy');
    const id = r.ok ? (await r.text()).trim().split('/').pop() : ''; if (!/^[\w-]{3,40}$/.test(id)) throw new Error('upload');
    return `${SITE()}#HDS1.d.${id}.${s.key}`;
  }
  async function fetchShared(link) {
    const l = HD.shareLink(link), svc = l && PASTE[l.svc]; if (!svc) throw new Error('This is not a HouseDitor share link.');
    let r; try { r = await fetch(svc.url(l.id)); } catch (e) { throw new Error(`Could not reach ${svc.name}. Check the internet connection and try again.`); }
    if (r.status === 429) throw new Error(`${svc.name} is busy right now. Wait a minute and try again.`);
    if (!r.ok) throw new Error('This shared house is no longer online (it is kept for 1 day). Ask for a new QR code.');
    return HD.decode(await HD.openShare(await r.text(), l.key));
  }
  async function shareQR(code) {
    const msg = h('p', { className: 'qrcount', role: 'status' }, 'Encrypting and uploading…'), pic = h('div', { className: 'qr', role: 'img', 'aria-label': 'QR code' }), box = h('div', {});
    open(h('h2', {}, 'QR code'), msg, pic, box, h('div', { className: 'btns' }, h('button', { onclick: share }, '‹ Back to Share')));
    let link;
    try { link = await upload(code); } catch (e) {
      msg.textContent = e.message === 'busy' ? 'dpaste.com allows only a few uploads per minute. Wait a minute and press Try again.' : 'The upload did not work (no internet, or dpaste.com is not answering).'; pic.remove();
      box.replaceChildren(h('div', { className: 'btns' }, h('button', { className: 'primary', onclick: () => shareQR(code) }, 'Try again'), h('button', { onclick: () => qrShow(code) }, `Show ${HD.qrParts(code).length} QR codes instead (no upload)`)));
      return;
    }
    msg.textContent = 'Scan it with a phone camera, or with Share › Scan QR code on another PC.';
    try { const make = await need(QR_MAKE, 'qrcode'), q = make(0, 'M'); q.addData(link); q.make(); pic.innerHTML = q.createSvgTag({ cellSize: 6, margin: 4, scalable: true }); } catch (e) { pic.textContent = OFFLINE; }
    const out = h('textarea', { readOnly: true, value: link, 'aria-label': 'Share link', className: 'short' });
    box.replaceChildren(out, h('div', { className: 'btns' }, h('button', { onclick: () => copy(link, out) }, 'Copy link')),
      h('p', {}, 'The house is encrypted in this browser; dpaste.com only stores scrambled text and deletes it after 1 day. The key is inside this QR code and link, so anyone who has them can open the house during that day.'));
  }

  async function qrShow(code) {
    const parts = HD.qrParts(code, isOnline() ? location.href.split('#')[0] : ''), n = parts.length; let k = 0;
    const pic = h('div', { className: 'qr', role: 'img' }), head = h('h2', {}), dots = h('div', { className: 'qrdots' });
    const prev = h('button', { onclick: () => go(k - 1) }, '‹ Previous'), next = h('button', { className: 'primary', onclick: () => go(k + 1) }, 'Next ›');
    let make = null;
    const go = (i) => {
      k = (i + n) % n; head.textContent = n > 1 ? `QR code ${k + 1} of ${n}` : 'QR code';
      pic.setAttribute('aria-label', head.textContent);
      if (make) { const q = make(0, 'L'); q.addData(parts[k]); q.make(); pic.innerHTML = q.createSvgTag({ cellSize: 4, margin: 4, scalable: true }); }
      dots.replaceChildren(...parts.map((_, j) => h('button', { className: j === k ? 'on' : '', 'aria-label': `QR code ${j + 1}`, onclick: () => go(j) }, String(j + 1))));
      prev.disabled = next.disabled = n < 2;
    };
    open(head, h('p', { className: 'qrcount' }, n > 1 ? `${n} QR codes to scan` : 'One QR code to scan'), pic, n > 1 ? dots : '', h('div', { className: 'btns' }, prev, next),
      h('p', {}, `On the other device: HouseDitor › Share › Scan QR code, then point the camera at ${n > 1 ? `each of the ${n} codes, in any order. It shows which ones are still missing.` : 'the code.'}`),
      isOnline() ? h('p', {}, 'A phone’s normal camera works too: each code opens HouseDitor and counts itself, and the last one opens the house.') : '',
      h('div', { className: 'btns' }, h('button', { onclick: share }, '‹ Back to Share')));
    dlg.onkeydown = (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(k + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(k - 1); } };
    go(0);
    try { make = await need(QR_MAKE, 'qrcode'); go(k); } catch (e) { pic.textContent = OFFLINE; }
  }
  // the parts scanned so far stay in this browser, so codes opened one by one by a phone camera add up
  const QRKEY = 'hd.qr';
  const qrLoad = () => { try { return JSON.parse(localStorage.getItem(QRKEY)); } catch (e) { return null; } };
  const qrSave = (col) => { try { if (col) localStorage.setItem(QRKEY, JSON.stringify(col)); else localStorage.removeItem(QRKEY); } catch (e) { /* private mode */ } };
  let cam = null;
  const stopCam = () => { if (cam) { cam.getTracks().forEach((t) => t.stop()); cam = null; } };
  dlg.addEventListener('close', () => { stopCam(); dlg.onkeydown = null; });
  function qrScan(autoCam, firstText) {
    let col = qrLoad();
    const status = h('p', { className: 'qrcount', role: 'status' }), boxes = h('div', { className: 'qrdots' }), result = h('div', {});
    const video = h('video', { className: 'qrcam', playsInline: true, muted: true, hidden: true }), camMsg = h('p', { className: 'info' });
    const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    const draw = () => {
      if (!col) { status.textContent = 'Point the camera at the QR code. (Several numbered codes: any one first; it tells how many there are.)'; boxes.replaceChildren(); return; }
      const miss = HD.qrMissing(col);
      status.textContent = miss.length ? `${col.n - miss.length} of ${col.n} scanned · still needed: ${miss.join(', ')}` : `All ${col.n} scanned.`;
      boxes.replaceChildren(...Array.from({ length: col.n }, (_, i) => h('span', { className: col.got[i + 1] ? 'on' : '', title: col.got[i + 1] ? 'Scanned' : 'Still needed' }, String(i + 1))));
    };
    const finish = async () => {
      stopCam(); video.hidden = true;
      const code = HD.qrJoin(col);
      if (!code) { col = null; qrSave(null); draw(); HD.toast('One of the codes was misread. Please scan them again.'); return; }
      try { ready(await HD.decode(code)); qrSave(null); } catch (e) { col = null; qrSave(null); draw(); HD.toast(e.message); }
    };
    function ready(house) {
      status.textContent = '';
      result.replaceChildren(h('p', { className: 'qrok' }, `Ready: “${house.name}”`), h('div', { className: 'btns' }, h('button', { className: 'primary', onclick: () => takeHouse(house, false) }, 'Open it'), h('button', { onclick: (e) => { if (takeHouse(house, true)) e.currentTarget.disabled = true; } }, 'Save as preset')));
    }
    let fetching = false;
    const feed = (text) => {
      if (HD.shareLink(text)) { // one short QR code: fetch the online copy
        if (fetching) return true; fetching = true; stopCam(); video.hidden = true; status.textContent = 'Downloading the shared house…'; boxes.replaceChildren();
        fetchShared(text).then(ready, (e) => { status.textContent = e.message; }).finally(() => { fetching = false; });
        return true;
      }
      const r = HD.qrAdd(col, text); if (r.kind === 'none') return false;
      col = r.col; qrSave(col);
      if (r.kind === 'restart') HD.toast('That code belongs to another share. Started again with it.');
      else if (r.kind === 'new') HD.toast(`Code ${r.i} of ${col.n} scanned.`);
      draw(); if (!HD.qrMissing(col).length) finish();
      return true;
    };
    const look = (jsQR, src, w, hgt, hard) => { const cv = document.createElement('canvas'), s = Math.min(1, 1600 / Math.max(w, hgt)); cv.width = Math.round(w * s); cv.height = Math.round(hgt * s); const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, cv.width, cv.height); const r = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: hard ? 'attemptBoth' : 'dontInvert' }); return r && r.data; };
    const startCam = async () => {
      let jsQR;
      try { jsQR = await need(QR_READ, 'jsQR'); } catch (e) { camMsg.textContent = OFFLINE; return; }
      try { stopCam(); cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
      catch (e) { camMsg.textContent = 'No camera here, or it was not allowed. Use “Take a photo” instead.'; return; }
      camMsg.textContent = 'Hold one code at a time in the picture, close enough that it fills most of it.';
      video.srcObject = cam; video.hidden = false; await video.play().catch(() => {});
      const tick = () => { if (!cam || !dlg.open) { stopCam(); return; } if (video.videoWidth) { const t = look(jsQR, video, video.videoWidth, video.videoHeight, false); if (t) feed(t); } setTimeout(tick, 250); };
      tick();
    };
    photo.onchange = async () => {
      const f = photo.files[0]; photo.value = ''; if (!f) return;
      let jsQR; try { jsQR = await need(QR_READ, 'jsQR'); } catch (e) { HD.toast(OFFLINE); return; }
      try { const b = await createImageBitmap(f), t = look(jsQR, b, b.width, b.height, true); if (!t || !feed(t)) HD.toast('No HouseDitor QR code found in that photo. Get closer, so one code fills most of the picture.'); }
      catch (e) { HD.toast('That photo could not be read.'); }
    };
    open(h('h2', {}, 'Scan QR code'), status, boxes, video, camMsg, result,
      h('div', { className: 'btns' }, h('button', { className: 'primary', onclick: startCam }, 'Use the camera'), h('button', { onclick: () => photo.click() }, 'Take a photo'), photo, h('button', { onclick: () => { col = null; qrSave(null); result.replaceChildren(); draw(); } }, 'Start again')));
    draw();
    if (firstText) feed(firstText); // a code opened by a phone's normal camera
    if (autoCam && (!col || HD.qrMissing(col).length)) startCam();
  }
  HD.qrScan = qrScan;

  async function share() {
    dlg.onkeydown = null;
    const code = await HD.encode(S.house), online = isOnline();
    const out = h('textarea', { readOnly: true, value: code, 'aria-label': 'House code' }), inp = h('textarea', { placeholder: 'Paste a code or link here', 'aria-label': 'Code or link to open' });
    const take = async (preset) => {
      try {
        const house = await HD.decode(inp.value);
        if (takeHouse(house, preset) && preset) inp.value = '';
      } catch (e) { HD.toast(e.message); }
    };
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    file.onchange = async () => { try { if (replace(HD.normalise(JSON.parse(await file.files[0].text())), { dirty: true })) { dlg.close(); HD.toast('House opened.'); } } catch (e) { HD.toast('This file is not a HouseDitor house.'); } };
    open(h('h2', {}, 'Share this house'), h('p', {}, 'The code contains the whole house. Whoever opens it gets their own copy to edit; send a new code back to share changes.'), out,
      h('div', { className: 'btns' }, h('button', { className: 'primary', onclick: () => copy(code, out) }, 'Copy code'), h('button', { onclick: () => shareQR(code) }, 'QR code'), h('button', { disabled: !online, onclick: () => copy(location.href.split('#')[0] + '#' + code, out) }, 'Copy link'), h('button', { onclick: () => save(new Blob([JSON.stringify(S.house)], { type: 'application/json' }), fileName('.json')) }, 'Save file'), h('button', { onclick: () => { const d = HD.view3d.snapshot(); if (!d) { HD.toast('The 3D view is not available.'); return; } fetch(d).then((r) => r.blob()).then((b) => save(b, fileName('.png'))); } }, 'Save 3D picture')),
      online ? null : h('p', {}, 'Links work once HouseDitor is on a website. Until then, send the code.'),
      h('h3', {}, 'Open a shared house'), inp, h('div', { className: 'btns' }, h('button', { className: 'primary', onclick: () => take(false) }, 'Open'), h('button', { onclick: () => take(true) }, 'Save as preset'), h('button', { onclick: () => file.click() }, 'Open file'), file, h('button', { onclick: () => qrScan(true) }, 'Scan QR code')));
  }

  // ---------- Layers windows: other levels over the active one in 2D; levels, roof and ground in 3D ----------
  function layersInto(box) {
    const rows = S.house.levels.slice().reverse().map((L) => {
      const act = L.id === S.level && !S.site && !S.roof, v = HD.overlay[L.id], on = act || v != null;
      const pct = h('output', {}, act ? '' : Math.round((v == null ? 0.35 : v) * 100) + '%');
      const r = h('input', { type: 'range', min: '10', max: '100', step: '5', value: String(Math.round((v == null ? 0.35 : v) * 100)), disabled: act || !on, 'aria-label': 'Opacity of ' + L.name });
      const c = h('input', { type: 'checkbox', checked: on, disabled: act });
      c.onchange = () => { if (c.checked) HD.overlay[L.id] = r.value / 100; else delete HD.overlay[L.id]; r.disabled = !c.checked; HD.emit('layers'); };
      r.oninput = () => { HD.overlay[L.id] = r.value / 100; pct.textContent = r.value + '%'; HD.emit('layers'); };
      return h('div', { className: 'lay' }, h('label', {}, c, act ? L.name + ' (editing)' : L.name), act ? h('span', {}) : r, pct);
    });
    box.append(h('p', { className: 'info' }, 'Levels shown over the one you edit. Only the level you edit can be changed; clicks go through the others.'), ...rows);
  }
  function layers3dInto(box) {
    const row = (id, name) => {
      const v = Object.assign({ on: true, o: 1 }, HD.vis3d[id]), set = (k, val) => { HD.vis3d[id] = Object.assign({ on: true, o: 1 }, HD.vis3d[id], { [k]: val }); HD.emit('layers'); };
      const pct = h('output', {}, Math.round(v.o * 100) + '%');
      const r = h('input', { type: 'range', min: '10', max: '100', step: '5', value: String(Math.round(v.o * 100)), disabled: !v.on, 'aria-label': 'Opacity of ' + name });
      const c = h('input', { type: 'checkbox', checked: v.on });
      c.onchange = () => { r.disabled = !c.checked; set('on', c.checked); };
      r.oninput = () => { pct.textContent = r.value + '%'; set('o', r.value / 100); };
      return h('div', { className: 'lay' }, h('label', {}, c, name + (id === S.level ? ' (editing)' : '')), r, pct);
    };
    const rows = [];
    if (S.house.roof) rows.push(row('roof', 'Roof'));
    const gb = h('input', { type: 'checkbox', checked: !HD.vis3d.gable || HD.vis3d.gable.on });
    gb.onchange = () => { HD.vis3d.gable = { on: gb.checked, o: 1 }; HD.emit('layers'); };
    rows.push(h('div', { className: 'lay wide', title: 'Untick to end the walls of the top level at its room height' }, h('label', {}, gb, 'Walls between the top level and the roof')));
    S.house.levels.slice().reverse().forEach((L) => rows.push(row(L.id, L.name)));
    if (S.house.terrain) rows.push(row('terrain', 'Ground'));
    box.append(h('p', { className: 'info' }, 'Untick to hide, slide to see through. See-through parts cannot be clicked.'), ...rows);
  }
  // the Layers buttons open (or close) their window next to the button
  const toggleWin = (kind, btn) => {
    const w = wins.find((k) => k.kind === kind);
    if (w) { closeWin(w); return; }
    const r = btn.getBoundingClientRect();
    HD.openWindow(kind, { at: { x: r.left, bottom: btn.parentElement.getBoundingClientRect().top - 8 }, onClose: () => btn.setAttribute('aria-pressed', 'false') });
    btn.setAttribute('aria-pressed', 'true');
  };
  $('layersBtn').onclick = (e) => toggleWin('layers2d', e.currentTarget);
  $('layers3dBtn').onclick = (e) => toggleWin('layers3d', e.currentTarget);
  $('orthoBtn').onclick = () => { HD.view3d.key('Numpad5'); };
  HD.on('camera', () => $('orthoBtn').setAttribute('aria-pressed', String(HD.view3d.ortho())));

  // ---------- wiring ----------
  function view(v) { $('stage').dataset.view = v; document.querySelectorAll('[data-view]').forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.view === v)); }); }
  document.querySelectorAll('button[data-view]').forEach((b) => { b.onclick = () => view(b.dataset.view); });
  document.querySelectorAll('.tabs button[data-tab]').forEach((b) => { b.onclick = () => show(b.dataset.tab); });
  $('popout').onclick = () => { const w = HD.openWindow(S.site && tab === 'edit' && !S.sel ? 'site' : tab); if (w.kind === 'edit' && S.sel && S.group.length < 2) { w.pin = Object.assign({}, S.sel); drawWin(w); } };
  document.querySelectorAll('[data-cam]').forEach((b) => { b.onclick = () => HD.view3d.look(b.dataset.cam); });
  // light / dark: follows the computer until the button is used; then the choice is kept in this browser
  const root = document.documentElement, saved = () => { try { return localStorage.getItem('hd.theme'); } catch (e) { return null; } };
  const theme = (t) => {
    root.dataset.theme = t; const b = $('theme'), next = t === 'dark' ? 'Light theme' : 'Dark theme';
    b.textContent = t === 'dark' ? '☀' : '☾'; b.title = next; b.setAttribute('aria-label', next); HD.emit('theme', t);
  };
  theme(root.dataset.theme === 'dark' ? 'dark' : 'light');
  $('theme').onclick = () => { const t = root.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('hd.theme', t); } catch (e) { /* private mode */ } theme(t); };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => { if (!saved()) theme(e.matches ? 'dark' : 'light'); });
  const lg = $('lang'); lg.value = HD.lang(); lg.onchange = () => { persist(); HD.setLang(lg.value); };
  $('undo').onclick = HD.undo; $('redo').onclick = HD.redo; $('library').onclick = library; $('share').onclick = share;
  $('zin').onclick = () => HD.plan.zoomBy(0.8); $('zout').onclick = () => HD.plan.zoomBy(1.25); $('zfit').onclick = HD.plan.fit;
  $('cut3d').onchange = (e) => { HD.cut3d = e.target.checked; HD.emit('layers'); };
  const xray = (on) => { HD.xray = on; $('xray').checked = on; HD.emit('layers'); };
  $('xray').onchange = (e) => xray(e.target.checked);
  HD.on('modal', () => { const m = HD.tool.modal(); $('hint').textContent = m ? `${m.text} · ${m.kind === 'r' ? '' : m.kind === 's' ? 'X / Y / Z (height) lock · ' : 'X / Y lock · '}type a number · click or Enter confirms · Esc cancels` : hintOf(); });
  $('houseName').onchange = (e) => { const v = e.target.value.trim() || 'House'; HD.edit((q) => { q.name = v; }); };
  window.addEventListener('keydown', (e) => {
    if (dlg.open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(), arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (HD.tool.modal()) { if (HD.tool.key(k)) e.preventDefault(); return; } // G / R / S running: X / Y / numbers / Enter / Esc
    if (HD.tool.polyKey(k)) { e.preventDefault(); return; } // drawing an outdoor floor
    // Blender's numpad views (top-row digits work too, for laptops); Home and . also fit the 2D plan when 3D is hidden
    if (/^(Numpad\d|Digit\d|NumpadDecimal|Period|Home)$/.test(e.code) && !e.altKey && !e.shiftKey) {
      if (HD.view3d.shown() && HD.view3d.key(e.code, e.ctrlKey || e.metaKey)) { e.preventDefault(); return; }
      if (e.code === 'Home') { HD.plan.fit(); e.preventDefault(); return; }
    }
    if ((k === 'l' || k === 't') && !e.ctrlKey && !e.metaKey) { if (!S.site) HD.setSite(true); HD.setTool(k === 'l' ? 'lot' : 'terrain'); return; } // Site tab tools
    if (!e.ctrlKey && !e.metaKey && ['g', 'r', 's'].includes(k)) { if (HD.tool.start(k)) e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z') { e.preventDefault(); (e.shiftKey ? HD.redo : HD.undo)(); } else if (k === 'y') { e.preventDefault(); HD.redo(); }
      else if (k === 'c' && !String(getSelection())) { e.preventDefault(); doCopy(); } else if (k === 'x') { e.preventDefault(); doCut(); } else if (k === 'v') { e.preventDefault(); doPaste(); }
      return;
    }
    if (k === 'escape') { HD.tool.cancel(); if (S.tool !== 'select') HD.setTool('select'); else HD.select(null); } else if (k === 'delete' || k === 'backspace') { if (S.sel && S.sel.type === 'side') { e.preventDefault(); HD.toast('To remove a corner, use － in the sides table or the Remove corner buttons. The whole boundary goes with “Remove the lot boundary”.'); } else if (S.sel && HD.selection().every((r) => r.type === 'tpoint')) { e.preventDefault(); HD.toast('Terrain points cannot be deleted. Type a height, or change the size of the ground.'); } else if (S.sel) { e.preventDefault(); HD.removeMany(HD.selection()); } } else if (arrows) { if (HD.tool.nudge(...arrows)) e.preventDefault(); } else if (k === 'x') xray(!HD.xray); else { const t = (S.roof ? ROOFTOOLS : S.site ? SITETOOLS : TOOLS).find((q) => q[2].toLowerCase() === k); if (t) HD.setTool(t[0]); }
  });

  let saveT = 0;
  const persist = () => { clearTimeout(saveT); saveT = 0; $('saved').textContent = HD.store.saveCurrent() ? 'Saved in this browser' : 'Not saved: browser storage is full'; };
  HD.on('change', (o) => {
    if (o && o.live) return;
    $('undo').disabled = !HD.canUndo(); $('redo').disabled = !HD.canRedo(); $('houseName').value = S.house.name; document.title = S.house.name + ' – HouseDitor';
    levels(); panel(); clearTimeout(saveT); saveT = setTimeout(persist, 400);
  });
  window.addEventListener('pagehide', () => { if (saveT) persist(); });
  HD.on('select', () => { if (S.sel && tab !== 'edit') tab = 'edit'; panel(); }); HD.on('level', () => { levels(); panel(); tools(); });
  HD.on('tool', tools); // the toolbar also redraws on 'level': it differs on the Site tab

  async function fromLink() { // a shared link: the code sits after the #
    if (HD.shareLink(location.hash)) {
      const t = location.hash; history.replaceState(null, '', location.pathname + location.search); HD.toast('Downloading the shared house…');
      try { const house = await fetchShared(t); if (replace(house, { dirty: true })) { HD.toast('Shared house opened. This is your own copy.'); return true; } } catch (e) { HD.toast(e.message); }
      return true;
    }
    if (/HDQ1\./.test(location.hash)) { const t = location.hash; history.replaceState(null, '', location.pathname + location.search); qrScan(false, t); return true; } // one of several QR codes
    if (!/HDH1\./.test(location.hash)) return false;
    const hash = location.hash; history.replaceState(null, '', location.pathname + location.search); // so a reload keeps later edits
    try { const house = await HD.decode(hash); if (replace(house, { dirty: true })) { HD.toast('Shared house opened. This is your own copy.'); return true; } } catch (e) { HD.toast(e.message); }
    return false;
  }
  window.addEventListener('hashchange', fromLink);

  HD.plan.init($('plan')); HD.view3d.init($('three')); view(window.innerWidth < 900 ? '2d' : 'split');
  const cur = HD.store.current(); let ok = false;
  if (cur && cur.house) { try { HD.load(cur.house, { dirty: !!cur.dirty }); ok = true; } catch (e) { /* damaged storage: start from the built-in house */ } }
  if (!ok) HD.load(HD.builtins.length ? HD.builtins[0].house : HD.empty());
  tools();
  fromLink().then((linked) => { if (!ok && !linked && HD.locked.length) unlock(HD.locked[0]); });
})(window.HD);
