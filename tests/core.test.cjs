// General checks that need no house data. Run with: node --test tests/
// The checks against the family house are in private/house.test.cjs (not in git).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
globalThis.window = globalThis;
for (const f of ['core.js', 'shapes.js', 'modules/structure.js', 'modules/rooms.js', 'modules/objects.js', 'modules/outdoor.js', 'modules/roof.js', 'modules/terrain.js', 'modules/site.js', 'tools.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), f);
const HD = globalThis.HD; HD.toast = () => {};
const sample = () => { const h = HD.empty(); h.levels[0].walls.push({ id: 'w1', x1: 0, y1: 0, x2: 5000, y2: 0, t: 300 }, { id: 'w2', x1: 5000, y1: 0, x2: 5000, y2: 4000, t: 300 }); h.levels[0].openings.push({ id: 'o1', wall: 'w1', type: 'window', pos: 2500, w: 1200, h: 1400, sill: 900 }); return HD.normalise(h); };

test('share code survives a round trip, inside a link, and wrapped by a mail program', async () => {
  const house = sample(), code = await HD.encode(house);
  assert.deepEqual(await HD.decode(code), house);
  assert.deepEqual(await HD.decode(`Look: https://x.example/#${code} bye`), house);
  assert.deepEqual(await HD.decode(code.match(/.{1,20}/g).join('\r\n')), house);
  await assert.rejects(HD.decode('hello'), /No house code/);
  await assert.rejects(HD.decode(code.slice(0, code.length - 12)), /damaged/);
});

test('a locked house opens only with the right password', async () => {
  const house = sample(), locked = await HD.lock(house, 'right one', 1000);
  assert.ok(!JSON.stringify(locked).includes('window'));
  assert.deepEqual(await HD.unlock(locked, 'right one'), house);
  await assert.rejects(HD.unlock(locked, 'wrong'), /Wrong password/);
  await assert.rejects(HD.unlock({ ...locked, data: locked.data.slice(0, -4) + 'AAAA' }, 'right one'), /Wrong password/);
});

test('hostile input is cleaned', () => {
  const h = HD.normalise({ name: 5, levels: [{ id: '"><img>', name: '<b>', z: 'x', walls: [{ id: '" onload="', x1: 0, y1: 0, x2: 1000, y2: 0, t: 1e99 }, null, { x1: 0, x2: 0 }], items: [{ kind: 'constructor' }], openings: [{ wall: 'none' }] }], terrain: { nx: 1e9, z: 'no' } }), L = h.levels[0];
  assert.match(L.id, /^[\w-]+$/); assert.match(L.walls[0].id, /^[\w-]+$/);
  assert.equal(L.walls.length, 1); assert.equal(L.items.length, 0); assert.ok(h.terrain.z.length <= 6400);
  assert.throws(() => HD.normalise({}));
});

// a small two-level house for the editing tests
const two = () => HD.normalise({ name: 'Two', levels: [
  { id: 'g', name: 'Ground', z: 0, h: 2600, walls: [{ id: 'w1', x1: 0, y1: 0, x2: 5000, y2: 0, t: 300 }, { id: 'w2', x1: 5000, y1: 0, x2: 5000, y2: 4000, t: 300 }], openings: [{ id: 'o1', wall: 'w1', type: 'window', pos: 2500, w: 1200, h: 1400, sill: 900 }],
    items: [{ id: 'i1', kind: 'table', x: 1000, y: 1000, w: 900, d: 1600 }], rooms: [{ id: 'r1', name: 'Hall', x: 2500, y: 2000 }], zones: [{ id: 'z1', kind: 'hole', x: 3000, y: 2500, w: 1000, d: 1000 }] },
  { id: 'u', name: 'Upper', z: 2900, h: 2500 }] });
const P = (x, y, more) => Object.assign({ x, y, sx: x / 10, sy: y / 10, px: 1, view: '2d', mouse: true }, more);
const drag = (a, b) => { HD.tool.down(a); HD.tool.move(b); HD.tool.up(); };

test('rectangles resize from every corner and side', () => {
  HD.load(two()); HD.state.tool = 'select';
  const ref = { type: 'zone', id: 'z1', level: 'g' }, z = () => HD.find(ref);
  HD.select(ref); drag(P(3000, 2500, { handle: 'nw' }), P(2500, 2000, { handle: 'nw' }));
  assert.deepEqual([z().x, z().y, z().w, z().d], [2500, 2000, 1500, 1500]);
  drag(P(4000, 2750, { handle: 'e' }), P(4600, 2750));
  assert.deepEqual([z().x, z().w], [2500, 2100]);
  drag(P(3550, 2000, { handle: 'n' }), P(3550, 9000)); // past the other side: stops 5 cm before it
  assert.deepEqual([z().y, z().d], [3450, 50]);
  drag(P(2500, 3500, { handle: 'sw' }), P(4975, 3500)); // snaps to the inner face of wall w2 (x 4850) when close... else grid
  assert.ok(z().x <= 4550 && z().w >= 50);
});

test('box select, move together, Ctrl-click out, undo', () => {
  HD.load(two()); HD.state.tool = 'select';
  drag(P(-500, -500), P(5500, 4500)); // whole ground floor
  const sel = HD.selection().map((r) => r.type + ':' + r.id).sort();
  assert.deepEqual(sel, ['item:i1', 'opening:o1', 'room:r1', 'wall:w1', 'wall:w2', 'zone:z1']);
  const before = JSON.stringify(HD.state.house);
  drag(P(2500, 2000, { hit: { type: 'room', id: 'r1', level: 'g' } }), P(3500, 3000));
  const L = HD.level('g');
  assert.deepEqual([L.walls[0].x1, L.walls[0].y1, L.items[0].x, L.rooms[0].y, L.zones[0].x, L.openings[0].pos], [1000, 1000, 2000, 3000, 4000, 2500]); // the window rides on its wall
  HD.undo(); assert.equal(JSON.stringify(HD.state.house), before);
  HD.selectMany([{ type: 'wall', id: 'w1', level: 'g' }, { type: 'item', id: 'i1', level: 'g' }, { type: 'room', id: 'r1', level: 'g' }]);
  HD.tool.down(P(0, 0, { ctrl: true, hit: { type: 'item', id: 'i1', level: 'g' } })); HD.tool.up();
  assert.deepEqual(HD.selection().map((r) => r.id), ['w1', 'r1']);
  HD.tool.down(P(-900, -900)); HD.tool.up(); // click on empty space clears it
  assert.equal(HD.selection().length, 0);
});

test('copy, paste on the same and another level, cut', () => {
  HD.load(two());
  HD.selectMany([{ type: 'wall', id: 'w1', level: 'g' }, { type: 'item', id: 'i1', level: 'g' }]);
  assert.equal(HD.copy(), 3); // wall + its window + table
  assert.equal(HD.paste(), 2);
  let L = HD.level('g'); assert.equal(L.walls.length, 3); assert.equal(L.openings.length, 2);
  const w = L.walls[2]; assert.deepEqual([w.x1, w.y1], [500, 500]); assert.notEqual(w.id, 'w1');
  assert.equal(L.openings[1].wall, w.id);
  HD.setLevel('u'); HD.paste(); L = HD.level('u');
  assert.deepEqual([L.walls[0].x1, L.walls[0].y1, L.items[0].x], [0, 0, 1000]); // same place on another level
  HD.paste(); assert.equal(L.walls[1].x1, 500);
  HD.setLevel('g'); HD.select({ type: 'item', id: 'i1', level: 'g' }); assert.equal(HD.cut(), 1);
  assert.equal(HD.level('g').items.length, 1); HD.undo(); assert.equal(HD.level('g').items.length, 2);
  HD.select({ type: 'opening', id: 'o1', level: 'g' }); assert.equal(HD.copy(), 0); // a window alone is not copied
});

test('cutaway: each room loses the wall between it and the camera, nothing else', () => {
  // two rooms side by side: x 0..8000, y 0..4000, split at x 4000; a low railing in front does not count
  const L = HD.normalise({ levels: [{ id: 'g', walls: [
    { id: 'N', x1: 0, y1: 0, x2: 8000, y2: 0, t: 300 }, { id: 'S', x1: 0, y1: 4000, x2: 8000, y2: 4000, t: 300 },
    { id: 'W', x1: 0, y1: 0, x2: 0, y2: 4000, t: 300 }, { id: 'E', x1: 8000, y1: 0, x2: 8000, y2: 4000, t: 300 },
    { id: 'M', x1: 4000, y1: 0, x2: 4000, y2: 4000, t: 120 }, { id: 'R', x1: 0, y1: 5000, x2: 8000, y2: 5000, t: 50, h: 1000 }] }] }).levels[0];
  const cut = (x, y) => [...HD.frontWalls(L, { x, y })].sort().join(' ');
  assert.equal(cut(4000, 30000), 'S'); // from the street: only the front wall
  assert.equal(cut(4000, -30000), 'N');
  assert.equal(cut(40000, 2000), 'E M'); // from the right: the outer wall of the right room, the middle wall of the left one
  assert.equal(cut(4000, 2000), ''); // from above
});

test('objects turn to any angle and resize along their own sides', () => {
  HD.load(two()); HD.state.tool = 'select';
  const ref = { type: 'item', id: 'i1', level: 'g' }, q = () => HD.find(ref); // table 900 x 1600 at (1000, 1000), centre (1450, 1800)
  HD.select(ref);
  drag(P(1450, 500, { handle: 'rot' }), P(2450, 1800)); // pointer to the right of the centre: 90°
  assert.equal(q().rot, 90);
  drag(P(0, 0, { handle: 'rot' }), P(2450, 1700, { alt: true })); // Alt: any angle
  assert.ok(q().rot > 80 && q().rot < 90 && q().rot % 15 !== 0);
  q().rot = 90; const c0 = HD.corners(q());
  // turned 90°: its own "east" side now faces the street (+y); dragging it 400 mm further makes it 400 mm longer
  drag(P(1450, 2250, { handle: 'e' }), P(1450, 2650));
  assert.equal(q().w, 1300); assert.equal(q().d, 1600);
  const c1 = HD.corners(q()); // the opposite side did not move
  assert.ok(Math.abs(c1[0].x - c0[0].x) < 1 && Math.abs(c1[0].y - c0[0].y) < 1, JSON.stringify([c0[0], c1[0]]));
  assert.equal(HD.normalise({ levels: [{ items: [{ kind: 'bed', rot: -30 }] }] }).levels[0].items[0].rot, 330);
});

test('G, R and S follow the pointer, lock to X or Y, take typed values, and Esc undoes', () => {
  HD.load(two()); const L = () => HD.level('g'), item = () => L().items[0];
  HD.select({ type: 'item', id: 'i1', level: 'g' });
  HD.tool.pointer(P(0, 0)); HD.tool.start('g'); HD.tool.pointer(P(730, 410));
  assert.deepEqual([item().x, item().y], [1750, 1400]); // 5 cm grid
  HD.tool.key('y'); assert.deepEqual([item().x, item().y], [1000, 1400]);
  HD.tool.key('1'); HD.tool.key('2'); HD.tool.key('5'); assert.deepEqual([item().x, item().y], [1000, 2250]); // typed 125 cm along Y
  HD.tool.key('escape'); assert.deepEqual([item().x, item().y], [1000, 1000]); assert.equal(HD.tool.modal(), null);
  HD.tool.start('r'); HD.tool.key('4'); HD.tool.key('5'); HD.tool.key('enter'); assert.equal(item().rot, 45);
  HD.tool.start('s'); HD.tool.key('x'); HD.tool.key('2'); HD.tool.key('enter');
  assert.deepEqual([item().w, item().d, item().x + item().w / 2], [1800, 1600, 1450]); // twice as wide, same centre
  HD.undo(); assert.equal(item().w, 900); HD.undo(); assert.equal(item().rot, 0);
  HD.select({ type: 'wall', id: 'w1', level: 'g' }); HD.tool.start('r'); assert.equal(HD.tool.modal(), null); // walls do not rotate
});

test('box selection works with any test, so the 3D view can use screen boxes', () => {
  HD.load(two());
  HD.tool.boxSelect((x, y) => x < 2600 && y < 3000, false); // left half
  assert.deepEqual(HD.selection().map((r) => r.id).sort(), ['i1', 'o1', 'r1']);
  HD.tool.boxSelect((x, y) => x > 2600, true); // add the right part
  assert.deepEqual(HD.selection().map((r) => r.id).sort(), ['i1', 'o1', 'r1', 'w2', 'z1']);
});

test('objects have their own height: handle in 3D, S then Z, and the usual height until changed', () => {
  HD.load(two()); HD.state.tool = 'select';
  const ref = { type: 'item', id: 'i1', level: 'g' }, q = () => HD.find(ref), L = HD.level('g');
  assert.equal(HD.itemH(q(), L), 750); assert.equal(q().h, undefined); // a table is 75 cm unless changed
  HD.select(ref);
  const up = HD.handlesOf(450).find((hd) => hd.h === 'up'); assert.equal(up.z, 780); assert.ok(up.only3d);
  drag(P(0, 0, { handle: 'up', sy: 500, px: 2 }), P(0, 0, { sy: 400, px: 2 })); // 100 px up, 2 mm per px
  assert.equal(q().h, 950);
  HD.tool.start('s'); HD.tool.key('z'); HD.tool.key('2'); HD.tool.key('enter');
  assert.deepEqual([q().h, q().w, q().d], [1900, 900, 1600]); // only the height
  assert.equal(HD.normalise({ levels: [{ items: [{ kind: 'wardrobe', h: 2600 }] }] }).levels[0].items[0].h, 2600);
  HD.undo(); HD.undo(); assert.equal(q().h, undefined);
});

// fake 3D context: counts what a module builds, so building can be checked without a browser
const build = (L, id) => { const got = []; const solid = () => { const v = []; return { v, box(...a) { v.push(...a); }, prism(...a) { v.push(1); }, sheet() { v.push(1); }, shape() { v.push(1); }, poly(pts) { v.push(...pts); }, spin() {} }; }; HD.modules.find((m) => m.id === id).build3d({ L, solid, add: (g, mat, ref) => got.push([mat, ref && ref.type, g.v.length]) }); return got; };

test('panorama: drag along a wall, windows there go, doors become terrace doors; a door placed on it is a terrace door', () => {
  HD.load(two()); const L = HD.level('g'); HD.state.tool = 'panorama';
  L.openings.push({ id: 'd1', wall: 'w1', type: 'door', pos: 4000, w: 900, h: 2100, sill: 0, hinge: -1, swing: 1 });
  HD.tool.down(P(500, 0, { hit: { type: 'wall', id: 'w1', level: 'g' } })); HD.tool.move(P(4600, 0)); HD.tool.up();
  const pano = L.openings.find((p) => p.type === 'panorama');
  assert.deepEqual([pano.pos - pano.w / 2, pano.pos + pano.w / 2, pano.sill, pano.h], [500, 4600, 0, 2600]);
  assert.ok(!L.openings.some((p) => p.id === 'o1')); // the window in that part is gone
  const d = L.openings.find((p) => p.id === 'd1'); assert.equal(d.type, 'terrace'); assert.equal(d.slide, true); assert.equal(d.h, 2600);
  HD.undo(); assert.ok(HD.level('g').openings.some((p) => p.id === 'o1'));
  HD.tool.down(P(2500, 0, { hit: { type: 'wall', id: 'w1', level: 'g' } })); HD.tool.up(); // a click: the whole wall, minus the wall at its end
  const all = HD.level('g').openings.find((p) => p.type === 'panorama');
  assert.deepEqual([all.pos - all.w / 2, all.pos + all.w / 2], [50, 4800]); // w2 (30 cm) meets the end at 5000
  HD.state.tool = 'door'; HD.tool.down(P(2000, 0, { hit: { type: 'wall', id: 'w1', level: 'g' } }));
  const t = HD.find(HD.state.sel); assert.equal(t.type, 'terrace'); assert.equal(t.w, 1800);
  assert.ok(build(HD.level('g'), 'structure').some(([m, type]) => m === 'door' && type === 'opening'));
  assert.equal(HD.normalise({ levels: [{ walls: [{ id: 'a', x1: 0, y1: 0, x2: 4000, y2: 0 }], openings: [{ wall: 'a', type: 'terrace', slide: false }] }] }).levels[0].openings[0].slide, false);
});

test('outdoor: deck on the slope, furniture on the deck, sunk pool cuts the ground, copy and 3D', () => {
  const h = two(); h.terrain = { x0: -6000, y0: -6000, step: 3000, nx: 6, ny: 6, z: Array.from({ length: 36 }, (_, k) => -Math.floor(k / 6) * 300), cuts: [] }; // falls 10 cm per metre towards +y
  h.levels[0].outdoor = [{ id: 'dk', kind: 'deck', x: 0, y: 6000, w: 4000, d: 3000, steps: 's', rail: true }, { id: 'ln', kind: 'lounger', x: 1000, y: 7000, w: 700, d: 2000 }, { id: 'pl', kind: 'pool', x: 6000, y: 6000, w: 3000, d: 6000 }, { id: 'bad', kind: 'rocket' }];
  HD.load(h); const L = HD.level('g'), q = (id) => L.outdoor.find((k) => k.id === id);
  assert.deepEqual(L.outdoor.map((k) => k.id), ['dk', 'ln', 'pl']);
  assert.equal(HD.groundAt(0, 6000), -1200); assert.equal(HD.outBase(L, q('dk')), -1200 + 150); // highest corner + 15 cm
  assert.equal(HD.outBase(L, q('ln')), -1050); // stands on the deck
  q('dk').z = 500; assert.equal(HD.outBase(L, q('ln')), 500); delete q('dk').z;
  const hole = HD.groundHoles()[0]; assert.deepEqual([hole.x, hole.w, hole.z], [6000, 3000, Math.round(HD.groundAt(7500, 9000)) - 1500 - 200]);
  const parts = build(L, 'outdoor'); ['wood', 'rail', 'water', 'stone', 'tile'].forEach((m) => assert.ok(parts.some((p) => p[0] === m), m));
  HD.selectMany([{ type: 'out', id: 'dk', level: 'g' }, { type: 'out', id: 'ln', level: 'g' }]); assert.equal(HD.copy(), 2);
  HD.setLevel('u'); HD.paste(); assert.equal(HD.level('u').outdoor.length, 2);
  HD.setLevel('g'); HD.select({ type: 'out', id: 'pl', level: 'g' }); HD.tool.start('r'); HD.tool.key('3'); HD.tool.key('0'); HD.tool.key('enter'); assert.equal(q('pl').rot, 30);
});

test('the ground can be extended and keeps its slope', () => {
  const h = two(); h.terrain = { x0: 0, y0: 0, step: 3000, nx: 3, ny: 3, z: [0, 0, 0, -300, -300, -300, -600, -600, -600], cuts: [] };
  HD.load(h); assert.ok(HD.extendGround(1)); const t = HD.state.house.terrain;
  assert.deepEqual([t.x0, t.y0, t.nx, t.ny], [-3000, -3000, 5, 5]);
  assert.equal(HD.groundAt(3000, -3000), 300); assert.equal(HD.groundAt(3000, 9000), -900); assert.equal(HD.groundAt(-3000, 3000), -300);
});

test('outdoor floor: drawn corner by corner, any outline, area and side lengths, corners move, totals and estimate', () => {
  const h = two(); h.terrain = { x0: -9000, y0: -9000, step: 3000, nx: 8, ny: 8, z: Array(64).fill(-1000), cuts: [] };
  HD.load(h); HD.state.tool = 'outfloor'; const L = HD.level('g');
  // an L shape behind the house: 6 corners, 4 x 3 m minus a 2 x 1.5 m notch = 9 m2
  [[0, -4000], [4000, -4000], [4000, -1000], [2000, -1000], [2000, -2500], [0, -2500]].forEach(([x, y]) => HD.tool.down(P(x, y, { px: 10, shift: true })));
  assert.ok(HD.previewPoly && HD.previewPoly.pts.length === 6);
  HD.tool.down(P(5, -3995, { px: 10 })); // click on the first corner: done
  const q = L.outdoor[0]; assert.equal(q.kind, 'floor'); assert.equal(q.pts.length, 6);
  assert.equal(HD.outArea(q).toFixed(2), '9.00'); assert.deepEqual(HD.outPoly(q).map((p) => [p.x, p.y])[3], [2000, -1000]);
  assert.equal(HD.outBase(L, q), -850); // ground -1.00 + 15 cm
  assert.equal(HD.triangulate(HD.outLocal(q)).length, 4);
  // drag the notch corner: area grows
  HD.select({ type: 'out', id: q.id, level: 'g' }); HD.state.tool = 'select';
  drag(P(2000, -2500, { handle: 'p4' }), P(2000, -2000)); assert.equal(HD.outArea(q).toFixed(2), '9.50');
  // turned 90°: same area, corners still in their places relative to each other
  q.rot = 90; assert.equal(HD.outArea(q).toFixed(2), '9.50');
  // a raised wooden one: posts, railing, estimate with waste
  q.rot = 0; q.mat = 'wood'; q.rail = true; q.z = 1200;
  HD.state.house.calc = { waste: 10 };
  const c = HD.outdoorCalc(HD.state.house);
  assert.equal(c.rows.length, 1); assert.equal(c.tot.wood.area.toFixed(2), '9.50'); assert.ok(c.tot.wood.posts >= 6); assert.ok(Math.abs(c.tot.wood.rail - (4 + 3 + 2 + 1 + Math.hypot(2000, 500) / 1000 + 1.5)) < 0.05);
  assert.deepEqual(c.est.find((e) => e[0].startsWith('Deck boards')), ['Deck boards (14.5 cm)', Math.ceil(9.5 / 0.15 * 1.1), 'm']);
  const got = build(L, 'outdoor'); assert.ok(got.some(([m]) => m === 'wood') && got.some(([m]) => m === 'rail'));
  assert.equal(HD.normalise(Object.assign(JSON.parse(JSON.stringify(HD.state.house)), { calc: { waste: 15 } })).calc.waste, 15);
  // Backspace and Enter while drawing
  HD.state.tool = 'outfloor'; [[6000, 0], [8000, 0], [8000, 2000], [7000, 2500]].forEach(([x, y]) => HD.tool.down(P(x, y, { px: 10, shift: true })));
  assert.ok(HD.tool.polyKey('backspace')); assert.equal(HD.previewPoly.pts.length, 3); assert.ok(HD.tool.polyKey('enter'));
  assert.equal(HD.outArea(L.outdoor[1]).toFixed(2), '2.00');
});

test('stone floors on a slope get a solid base, not posts', () => {
  const h = two(); h.terrain = { x0: -9000, y0: -9000, step: 3000, nx: 8, ny: 8, z: Array.from({ length: 64 }, (_, k) => -Math.floor(k / 8) * 300), cuts: [] };
  h.levels[0].outdoor = [{ id: 's1', kind: 'floor', x: 0, y: -6000, w: 4000, d: 3000, mat: 'stone' }];
  HD.load(h); const L = HD.level('g'), q = L.outdoor[0];
  assert.equal(HD.outPosts(L, q).length, 0);
  const f = HD.outFill(L, q); assert.ok(f && f.z1 === HD.outBase(L, q) - 150 && f.m3 > 0);
  const c = HD.outdoorCalc(HD.state.house); assert.ok(c.est.some((e) => e[0].startsWith('Base under')));
  assert.ok(build(L, 'outdoor').some(([m]) => m === 'concrete'));
});

test('site: lot drawn, numbers, corners added and removed, typed side length, setback check, ground follows, fences and paths', () => {
  const h = two(); h.terrain = { x0: -6000, y0: -6000, step: 3000, nx: 6, ny: 6, z: Array(36).fill(0), cuts: [] };
  HD.load(h); HD.setSite(true); assert.equal(HD.state.site, true);
  HD.state.tool = 'lot'; // 20 x 15 m around the house
  [[-5000, -5000], [15000, -5000], [15000, 10000], [-5000, 10000]].forEach(([x, y]) => HD.tool.down(P(x, y, { px: 10, shift: true }))); HD.tool.polyKey('enter');
  const s = HD.state.house.site, info = HD.lotInfo();
  assert.equal(s.pts.length, 4); assert.equal(info.area, 300); assert.deepEqual(info.edges.map((e) => e.len), [20000, 15000, 20000, 15000]); assert.ok(info.angles.every((a) => Math.abs(a - 90) < 1e-6));
  const t = HD.state.house.terrain; assert.ok(t.x0 <= -11000 && t.x0 + (t.nx - 1) * t.step >= 21000 && t.y0 + (t.ny - 1) * t.step >= 16000); // ground covers lot + 6 m
  assert.deepEqual(HD.state.sel, { type: 'side', id: '0' }); HD.state.tool = 'select';
  drag(P(5000, -5000, { handle: 'm0', px: 10 }), P(5000, -7000, { px: 10 })); // pull out a new corner in the middle of side 1
  assert.equal(s.pts.length, 5); assert.equal(s.sides.length, 5); assert.equal(HD.lotInfo().area, 320);
  HD.undo(); assert.equal(HD.state.house.site.pts.length, 4);
  HD.select({ type: 'side', id: '0' }); drag(P(15000, -5000, { handle: 'p1', px: 10 }), P(15000, 9950, { px: 10 })); // drop corner 2 onto corner 3: removed
  assert.equal(HD.state.house.site.pts.length, 3); HD.undo();
  HD.edit(() => HD.setSideLength(0, 25000)); assert.equal(HD.state.house.site.pts[1].x, 20000);
  assert.deepEqual(HD.siteViolations(), []); HD.edit(() => { HD.state.house.site.setback = 6000; }); // house x 0..5000: 6 m from the left boundary at -5000 is too close
  assert.ok(HD.siteViolations().some((v) => v.what.startsWith('House walls')));
  const sd = HD.state.house.site.sides[0]; HD.edit(() => { sd.kind = 'fence'; sd.gates.push({ pos: 3000, w: 3500, car: true }); });
  HD.state.tool = 'path'; [[0, 9000], [3000, 9000], [3000, 4500], [0, 4500]].forEach(([x, y]) => HD.tool.down(P(x, y, { px: 10, shift: true }))); HD.tool.down(P(0, 9000, { px: 10 }));
  assert.equal(HD.state.house.site.paths.length, 1); assert.equal(HD.state.sel.type, 'path');
  const got = build(null, 'site'); assert.ok(got.some(([m, type]) => m === 'rail' && type === 'side') && got.some(([m]) => m === 'door') && got.some(([m, type]) => m === 'gravel' && type === 'path'));
  const again = HD.normalise(JSON.parse(JSON.stringify(HD.state.house))).site; assert.equal(again.sides[0].gates[0].car, true); assert.equal(again.paths[0].pts.length, 4);
  HD.setLevel('g'); assert.equal(HD.state.site, false);
});

test('lengths in cm; a typed corner angle turns the next side, keeps lengths and closes the lot', () => {
  assert.equal(HD.cm(4250), '425'); assert.equal(HD.len(4255), '425.5 cm'); assert.equal(HD.cm(-300), '-30');
  const h = two(); h.site = { pts: [{ x: 0, y: 0 }, { x: 20000, y: 0 }, { x: 20000, y: 15000 }, { x: 0, y: 15000 }] };
  HD.load(h); const s = HD.state.house.site;
  HD.edit(() => HD.setCornerAngle(1, 100)); // corner 2: was 90°
  let info = HD.lotInfo();
  assert.ok(Math.abs(info.angles[1] - 100) < 0.05, String(info.angles[1]));
  assert.ok(Math.abs(info.edges[0].len - 20000) < 1 && Math.abs(info.edges[1].len - 15000) < 1 && Math.abs(info.edges[2].len - 20000) < 1); // kept
  assert.deepEqual([s.pts[0], s.pts[1]], [{ x: 0, y: 0 }, { x: 20000, y: 0 }]); // corners before it stay
  HD.undo(); assert.equal(HD.state.house.site.pts[2].x, 20000);
  [0, 3].forEach((i) => { HD.edit(() => HD.setCornerAngle(i, 80)); info = HD.lotInfo(); assert.ok(Math.abs(info.angles[i] - 80) < 0.05, `corner ${i + 1}: ${info.angles[i]}`); HD.undo(); }); // first and last corner exact too
  assert.equal(HD.setCornerAngle(1, 400), false);
});

test('corners can be added and removed: lot (gates follow), paths, outdoor floors; never below 3; Delete does not wipe the lot', () => {
  const h = two(); h.site = { pts: [{ x: 0, y: 0 }, { x: 20000, y: 0 }, { x: 20000, y: 15000 }, { x: 0, y: 15000 }], sides: [{ kind: 'fence', gates: [{ pos: 15000, w: 1000 }] }],
    paths: [{ id: 'pa1', pts: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 2000 }, { x: 0, y: 2000 }] }] };
  h.levels[0].outdoor = [{ id: 'f1', kind: 'floor', x: 0, y: -4000, w: 4000, d: 3000, mat: 'wood' }];
  HD.load(h); const s = () => HD.state.house.site;
  HD.edit(() => HD.splitLotSide(0)); // side 1 (20 m, gate at 15 m) split at 10 m
  assert.equal(s().pts.length, 5); assert.deepEqual(s().pts[1], { x: 10000, y: 0 });
  assert.equal(s().sides[0].gates.length, 0); assert.deepEqual([s().sides[1].kind, s().sides[1].gates[0].pos], ['fence', 5000]); // the gate went with its half
  HD.edit(() => HD.removeLotCorner(1)); // and back
  assert.equal(s().pts.length, 4); assert.deepEqual(s().sides[0].gates.map((g) => g.pos), [15000]);
  HD.edit(() => HD.removeLotCorner(2)); assert.equal(s().pts.length, 3); assert.equal(HD.removeLotCorner(0), false); // 3 is the minimum
  HD.undo(); HD.undo(); HD.undo(); assert.equal(s().pts.length, 4);
  const p = s().paths[0]; HD.edit(() => { p.pts = HD.polySplit(p.pts, 1); }); assert.equal(p.pts.length, 5); assert.deepEqual(p.pts[2], { x: 4000, y: 1000 });
  HD.edit(() => { p.pts = HD.polyRemove(p.pts, 0); }); assert.equal(p.pts.length, 4); assert.equal(HD.polyRemove(HD.polyRemove(p.pts, 0), 0).length, 3);
  const q = HD.level('g').outdoor[0]; HD.edit(() => HD.setPoly(q, HD.polySplit(HD.outPoly(q), 0))); assert.equal(q.pts.length, 5); assert.equal(HD.outArea(q).toFixed(2), '12.00');
  HD.edit(() => HD.setPoly(q, HD.polyRemove(HD.outPoly(q), 2))); assert.equal(q.pts.length, 4); assert.equal(HD.outArea(q).toFixed(2), '9.00'); // the corner at (4 m, 0) goes: a 2 x 3 m triangle (3 m²) is cut off
});

test('the ground can be resized with its handles (grow and cut back, in grid steps), made smaller, and fitted', () => {
  const h = two(); h.terrain = { x0: -6000, y0: -6000, step: 3000, nx: 6, ny: 6, z: Array.from({ length: 36 }, (_, k) => -Math.floor(k / 6) * 300), cuts: [] };
  HD.load(h); HD.setSite(true); HD.state.tool = 'select'; const t = () => HD.state.house.terrain;
  HD.select({ type: 'terrain', id: 'terrain' });
  const hs = HD.handlesOf(450); assert.equal(hs.length, 8); assert.deepEqual(hs.find((k) => k.h === 'ge'), { h: 'ge', x: 9000, y: 1500, z: HD.groundAt(9000, 1500) + 80 });
  drag(P(9000, 1500, { handle: 'ge', px: 10 }), P(15400, 1500, { px: 10 })); // 6.4 m out: 2 steps
  assert.deepEqual([t().x0, t().nx], [-6000, 8]);
  drag(P(-6000, -6000, { handle: 'gnw', px: 10 }), P(0, -3000, { px: 10 })); // top-left corner in: 2 steps right, 1 down
  assert.deepEqual([t().x0, t().y0, t().nx, t().ny], [0, -3000, 6, 5]);
  assert.equal(HD.groundAt(3000, 0), -600); // heights where the ground stayed are unchanged
  drag(P(15000, 1500, { handle: 'ge', px: 10 }), P(-50000, 1500, { px: 10 })); // too far: it stops at the smallest size, never inverts
  assert.equal(t().nx, 2); assert.equal(t().x0, 0); // stops at the smallest size, left edge stays
  HD.undo(); HD.undo(); HD.undo(); assert.deepEqual([t().x0, t().nx, t().ny], [-6000, 6, 6]);
  HD.edit(() => HD.extendGround(-1)); assert.deepEqual([t().nx, t().ny], [4, 4]);
  HD.edit(() => HD.fitGroundTo({ x0: 0, y0: 0, x1: 5000, y1: 4000 }, 6000)); const b = HD.groundBox();
  assert.ok(b.x0 <= -6000 && b.x0 > -9000 && b.x1 >= 11000 && b.x1 < 14000 && b.y1 >= 10000 && b.y1 < 13000, JSON.stringify(b));
});

test('the lot keeps corner 1 and side 1 when lengths and angles are typed; it can be moved, turned, placed and pinned', () => {
  const h = two(); h.site = { pts: [{ x: 0, y: 0 }, { x: 20000, y: 0 }, { x: 20000, y: 15000 }, { x: 0, y: 15000 }] };
  HD.load(h); const s = () => HD.state.house.site, pl = () => HD.lotPlacement();
  // many edits in a row: corner 1 and side 1's direction never move
  for (const [i, v] of [[1, 18000], [2, 95], [0, 22000], [3, 85], [2, 16000], [0, 100], [3, 12000]]) HD.edit(() => (v > 360 ? HD.setSideLength(i, v) : HD.setCornerAngle(i, v)));
  assert.deepEqual([pl().x, pl().y, pl().deg], [0, 0, 0]);
  // a typed length moves only the corners after it, without turning any other side
  const before = HD.lotInfo().edges.map((e) => Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x)); HD.edit(() => HD.setSideLength(1, 10000));
  const after = HD.lotInfo().edges.map((e) => Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x)); [0, 1, 2].forEach((k) => assert.ok(Math.abs(after[k] - before[k]) < 1e-3, 'side ' + (k + 1)));
  assert.ok(Math.abs(HD.lotInfo().edges[1].len - 10000) < 2);
  // placed by numbers: corner 1 at (1000, 2000), side 1 pointing down (90°): shape unchanged
  const area = HD.lotInfo().area; HD.edit(() => HD.placeLot(1000, 2000, 90)); assert.deepEqual([pl().x, pl().y, pl().deg], [1000, 2000, 90]); assert.ok(Math.abs(HD.lotInfo().area - area) < 0.05);
  // handles: move and turn the whole lot
  HD.state.tool = 'select'; HD.select({ type: 'side', id: '0' });
  let hs = HD.handlesOf(450); const mv = hs.find((k) => k.h === 'lotmove'); assert.ok(mv && hs.some((k) => k.h === 'lotrot'));
  drag(P(mv.x, mv.y, { handle: 'lotmove', px: 10 }), P(mv.x + 3000, mv.y - 1000, { px: 10 })); assert.deepEqual([pl().x, pl().y], [4000, 1000]);
  const rt = HD.handlesOf(450).find((k) => k.h === 'lotrot'), c = { x: rt.stem.x, y: rt.stem.y }, rr = Math.hypot(rt.x - c.x, rt.y - c.y);
  drag(P(rt.x, rt.y, { handle: 'lotrot', px: 10 }), P(c.x + rr, c.y, { px: 10 })); // a quarter turn clockwise
  assert.ok(Math.abs(pl().deg - 180) < 0.01, String(pl().deg)); assert.ok(Math.abs(HD.lotInfo().area - area) < 0.1);
  // pinned: no move / turn handles and corner 1 has no handle
  HD.edit(() => { s().pinned = true; }); hs = HD.handlesOf(450);
  assert.ok(!hs.some((k) => k.h === 'lotmove' || k.h === 'lotrot' || k.h === 'p0'));
  assert.equal(HD.normalise(JSON.parse(JSON.stringify(HD.state.house))).site.pinned, true);
});

test('terrain points: box select, Ctrl-click, drag them up together, arrow keys, never mixed with other things', () => {
  const h = two(); h.terrain = { x0: -6000, y0: -6000, step: 3000, nx: 6, ny: 6, z: Array(36).fill(0), cuts: [] };
  HD.load(h); HD.setLevel('g'); HD.state.tool = 'terrain'; const z = () => HD.state.house.terrain.z, tp = (k) => ({ type: 'tpoint', id: 'p' + k });
  // a box over the 2 x 2 points around (-6000..-3000, -6000..-3000)
  drag(P(-6500, -6500), P(-2500, -2500));
  assert.deepEqual(HD.selection().map((r) => r.id).sort(), ['p0', 'p1', 'p6', 'p7']);
  HD.tool.down(P(0, 0, { hit: tp(8), ctrl: true })); HD.tool.up(); assert.equal(HD.selection().length, 5); // Ctrl-click adds
  HD.tool.down(P(0, 0, { hit: tp(8), ctrl: true })); HD.tool.up(); assert.equal(HD.selection().length, 4); // and takes out
  // drag one of them 50 px up the screen (px = 10 mm): all four go up 50 cm, the rest stays
  drag(P(-6000, -6000, { hit: tp(0), px: 10 }), P(-6000, -6500, { px: 10 }));
  assert.deepEqual([0, 1, 6, 7, 2, 8].map((k) => z()[k]), [500, 500, 500, 500, 0, 0]);
  HD.tool.nudge(0, -1); assert.equal(z()[7], 550); // arrow up: 5 cm higher
  HD.undo(); HD.undo(); assert.equal(z()[0], 0);
  // never a wall and terrain points in one selection
  HD.toggle({ type: 'wall', id: 'w1', level: 'g' }); assert.ok(HD.selection().every((r) => r.type === 'wall'));
  HD.selectMany([tp(0), { type: 'wall', id: 'w1', level: 'g' }, { type: 'wall', id: 'w2', level: 'g' }]); assert.deepEqual(HD.selection().map((r) => r.type), ['wall', 'wall']);
});

test('QR parts: a long code is cut into numbered parts, scanned in any order, and joined; other shares never mix in', async () => {
  const h = sample(); h.levels[0].rooms.push(...Array.from({ length: 300 }, (_, k) => ({ id: 'r' + k, name: 'Room ' + k + ' ' + Math.random().toString(36), x: k * 37, y: k * 91 })));
  const code = await HD.encode(HD.normalise(h)), parts = HD.qrParts(code, 'https://x.example/app/');
  assert.ok(parts.length >= 2 && parts.every((p) => p.length <= HD.QR_MAX + 60), String(parts.length));
  assert.match(parts[0], /^https:\/\/x\.example\/app\/#HDQ1\.[0-9a-z]{6}\.1\./);
  let col = null, r;
  parts.slice().reverse().forEach((p, k) => { r = HD.qrAdd(col, p); col = r.col; assert.equal(r.kind, 'new'); assert.equal(HD.qrMissing(col).length, parts.length - k - 1); });
  assert.equal(HD.qrAdd(col, parts[0]).kind, 'again');
  assert.deepEqual(await HD.decode(HD.qrJoin(col)), HD.normalise(h));
  // a part of another share starts a new collection; a broken piece is caught when joining
  const other = HD.qrParts(code + 'x')[0]; r = HD.qrAdd(col, other); assert.equal(r.kind, 'restart'); assert.deepEqual(HD.qrMissing(r.col).length, r.col.n - 1);
  const bad = { set: col.set, n: col.n, got: Object.assign({}, col.got, { 1: col.got[1].slice(0, -1) + (col.got[1].endsWith('A') ? 'B' : 'A') }) };
  assert.equal(HD.qrJoin(bad), null);
  assert.equal(HD.qrAdd(null, 'hello').kind, 'none'); assert.equal(HD.qrRead('HDQ1.abcdef.3.2.xx'), null);
  assert.deepEqual(HD.qrParts('HDH1.abc').length, 1);
});

test('online share: encrypted with a random key, only the link opens it, a changed copy is refused', async () => {
  const code = await HD.encode(sample()), s = await HD.sealShare(code);
  assert.match(s.key, /^[\w-]{22}$/); assert.ok(s.data.startsWith('HDE1.') && !s.data.includes(code.slice(5, 40)));
  assert.equal(await HD.openShare(s.data, s.key), code);
  const other = await HD.sealShare(code); assert.notEqual(other.data, s.data); // a new key and iv every time
  await assert.rejects(HD.openShare(s.data, other.key), /could not be opened/);
  await assert.rejects(HD.openShare(s.data.slice(0, -3) + 'AAA', s.key), /could not be opened/);
  assert.deepEqual(HD.shareLink(`https://x.example/app/#HDS1.d.3ZTJADBBE.${s.key}`), { svc: 'd', id: '3ZTJADBBE', key: s.key });
  assert.equal(HD.shareLink('https://x.example/#HDS1.d.abc.short'), null);
});

test('copy attributes: same kind only, place kept, optional settings follow; the tool and the door tool', () => {
  const h = two(), L = h.levels[0];
  L.walls.push({ id: 'w3', x1: 0, y1: 4000, x2: 5000, y2: 4000, t: 120 });
  L.openings.push({ id: 'o2', wall: 'w2', type: 'window', pos: 1000, w: 800, h: 1000, sill: 1200 }, { id: 'o3', wall: 'w3', type: 'door', pos: 1000, w: 900, h: 2100, sill: 0 });
  L.items.push({ id: 's1', kind: 'stairs', x: 0, y: 0, w: 1000, d: 3000, rot: 0, z0: 0, z1: 2900, dir: 'n', steps: 16 }, { id: 's2', kind: 'stairs', x: 3000, y: 500, w: 800, d: 2400, rot: 90, z0: 0, z1: 2500, dir: 's', steps: 12 });
  HD.load(HD.normalise(h)); HD.setLevel('g'); const f = (type, id) => HD.find({ type, id, level: 'g' }), R = (type, id) => ({ type, id, level: 'g' });
  // window onto window: size and sill, not its wall or place
  assert.ok(HD.applyAttrs(HD.attrsOf(R('opening', 'o1')), R('opening', 'o2')));
  assert.deepEqual([f('opening', 'o2').w, f('opening', 'o2').h, f('opening', 'o2').sill, f('opening', 'o2').wall, f('opening', 'o2').pos], [1200, 1400, 900, 'w2', 1000]);
  assert.equal(HD.applyAttrs(HD.attrsOf(R('opening', 'o1')), R('opening', 'o3')), false); // a window never onto a door
  assert.equal(HD.applyAttrs(HD.attrsOf(R('item', 'i1')), R('item', 's1')), false); // a table never onto stairs
  // stairs: size, heights, steps, direction; the centre and turn stay
  const c = (q) => [q.x + q.w / 2, q.y + q.d / 2], c0 = c(f('item', 's2'));
  assert.ok(HD.applyAttrs(HD.attrsOf(R('item', 's1')), R('item', 's2'))); const s2 = f('item', 's2');
  assert.deepEqual([s2.w, s2.d, s2.z1, s2.steps, s2.dir, s2.rot], [1000, 3000, 2900, 16, 'n', 90]); assert.deepEqual(c(s2), c0);
  // walls: thickness, own height and outer wall; the line stays
  HD.edit(() => { Object.assign(f('wall', 'w1'), { h: 1000, ext: true }); });
  assert.ok(HD.applyAttrs(HD.attrsOf(R('wall', 'w1')), R('wall', 'w3'))); const w3 = f('wall', 'w3');
  assert.deepEqual([w3.t, w3.h, w3.ext, w3.x1, w3.y1, w3.x2, w3.y2], [300, 1000, true, 0, 4000, 5000, 4000]);
  HD.edit(() => { delete f('wall', 'w1').h; }); HD.applyAttrs(HD.attrsOf(R('wall', 'w1')), R('wall', 'w3')); assert.equal(f('wall', 'w3').h, undefined); // optional setting removed too
  // the tool: selection = source, clicks give, one undo step each; Shift-click takes a new source
  HD.select(R('opening', 'o1')); HD.setTool('match'); assert.ok(HD.match && HD.same(HD.match.ref, R('opening', 'o1')));
  HD.edit(() => { Object.assign(f('opening', 'o2'), { w: 500 }); });
  HD.tool.down(P(0, 0, { hit: R('opening', 'o2') })); HD.tool.up(); assert.equal(f('opening', 'o2').w, 1200);
  HD.undo(); assert.equal(f('opening', 'o2').w, 500);
  HD.tool.down(P(0, 0, { hit: R('item', 'i1'), shift: true })); HD.tool.up(); assert.ok(HD.same(HD.match.ref, R('item', 'i1')));
  HD.setTool('select'); assert.equal(HD.match, null);
  // door tool on an existing door: selects it, adds nothing
  HD.setTool('door'); const n = HD.level().openings.length;
  HD.tool.down(P(1000, 4000, { hit: R('opening', 'o3') })); HD.tool.up();
  assert.equal(HD.level().openings.length, n); assert.ok(HD.same(HD.state.sel, R('opening', 'o3')));
  HD.tool.down(P(2500, 4000, { hit: R('wall', 'w3') })); HD.tool.up(); assert.equal(HD.level().openings.length, n + 1); // on the wall itself: a new door
  HD.setTool('select');
});

test('recalculate rooms: new spaces get a guessed name, all names get their measured area, open ones are reported', () => {
  // a 6 x 4 m box (walls 200 thick, measured inside), split at x = 3000; Hall on the left, a bed on the right
  const W = (id, x1, y1, x2, y2) => ({ id, x1, y1, x2, y2, t: 200 });
  const h = HD.normalise({ name: 'Box', levels: [{ id: 'g', name: 'G', z: 0, h: 2600,
    walls: [W('a', 0, 0, 6000, 0), W('b', 6000, 0, 6000, 4000), W('c', 6000, 4000, 0, 4000), W('d', 0, 4000, 0, 0), W('m', 3000, 0, 3000, 4000)],
    rooms: [{ id: 'r1', name: 'Hall', x: 1500, y: 2000, area: 20 }, { id: 'r2', name: 'Garden', x: 9000, y: 2000 }],
    items: [{ id: 'i1', kind: 'bed', x: 4000, y: 1000, w: 1400, d: 2000 }] }] });
  HD.load(h); const L = HD.level('g');
  const r = HD.recalcRooms(L), a = (x) => +(x.toFixed(2));
  assert.deepEqual(r.added, ['Bedroom']); assert.deepEqual(r.open, ['Garden']); assert.equal(r.updated, 2);
  const hall = L.rooms.find((q) => q.name === 'Hall'), bed = L.rooms.find((q) => q.name === 'Bedroom');
  assert.ok(Math.abs(hall.area - 2.8 * 3.8) < 0.05, String(hall.area)); assert.ok(Math.abs(bed.area - 2.8 * 3.8) < 0.05);
  assert.ok(bed.x > 3100 && bed.x < 5900 && bed.y > 100 && bed.y < 3900); // its name sits inside the new room
  // nothing changed: nothing to do; a second partition makes a numbered room
  assert.deepEqual(HD.recalcRooms(L), { added: [], updated: 0, shared: [], open: ['Garden'] });
  L.walls.push(W('n', 0, 1000, 3000, 1000));
  const r2 = HD.recalcRooms(L); assert.deepEqual(r2.added, ['Room 1']); assert.ok(Math.abs(hall.area - a(2.8 * 2.8)) < 0.05);
});

test('languages: English is unchanged; Hungarian translates labels, patterns and pieces, never names from the house', () => {
  const ctx = { window: null, HD: {}, localStorage: { getItem: () => 'hu', setItem() {} }, navigator: { language: 'en' } }; ctx.window = ctx;
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/i18n.js'), 'utf8'), ctx);
  const t = ctx.HD.t; assert.equal(ctx.HD.lang(), 'hu');
  assert.equal(t('Wall (W)'), 'Fal (W)'); assert.equal(t('Thickness (cm)'), 'Vastagság (cm)'); assert.equal(t('7 selected'), '7 kijelölve');
  assert.equal(t('Level: Földszint (ground floor)'), 'Szint: Földszint (ground floor)'); assert.equal(t('Földszint (ground floor)'), 'Földszint (ground floor)');
  assert.equal(t('Delete “Kitchen”'), '„Kitchen” törlése'); // a name stays as typed
  assert.equal(t('4 × Wall, 3 × Wardrobe. Ctrl-click takes one out.').startsWith('4 × Fal, 3 × Szekrény'), true);
  assert.equal(t('Room'), 'Helyiség'); assert.equal(t('  Share '), '  Megosztás '); assert.equal(t('123 × 456'), '123 × 456');
  // every pattern has as many holes in Hungarian as in English
  Object.entries(ctx.HD.HU).forEach(([k, v]) => assert.equal((k.match(/\{=?\}/g) || []).join(), (v.match(/\{=?\}/g) || []).join(), k));
  // English: the same text back
  const en = { window: null, HD: {}, localStorage: { getItem: () => 'en', setItem() {} }, navigator: {} }; en.window = en;
  vm.createContext(en); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/i18n.js'), 'utf8'), en);
  assert.equal(en.HD.t('Wall (W)'), 'Wall (W)');
});

test('roof: covering and cladding are optional, old houses stay as they were', () => {
  const r = (x) => HD.normalise(Object.assign(HD.empty(), { roof: Object.assign({ on: true }, x) })).roof;
  assert.equal(r({}).cover, 'tile'); assert.ok(!('skirtZ' in r({}))); assert.equal(r({ cover: 'slate', skirtZ: 1200 }).cover, 'slate'); assert.equal(r({ skirtZ: 1200 }).skirtZ, 1200); assert.ok(!('skirtZ' in r({ skirtZ: 'x' })));
});

test('the toolbar listens to tool changes, and no comment swallows a listener', () => {
  for (const f of ['ui.js', 'tools.js', 'plan2d.js', 'view3d.js', 'core.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');
    src.split('\n').forEach((l, i) => assert.ok(!/(^|\s)\/\/ .*HD\.(on|emit)\(.*\);/.test(l), `${f}:${i + 1} has code inside a comment`));
    if (f === 'ui.js') assert.match(src, /^\s*HD\.on\('tool', tools\);/m);
  }
});

test('presets: overwrite keeps name, id and place, changes only that one, and fails safely', () => {
  const had = globalThis.localStorage, m = {}; let full = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { if (full) throw new Error('full'); m[k] = v; } } });
  try {
    HD.store.savePreset('A', { name: 'a' }); HD.store.savePreset('B', { name: 'b' }); const [b, a] = HD.store.presets();
    assert.equal(HD.store.overwritePreset(a.id, { name: 'new' }), true);
    const l = HD.store.presets(); assert.deepEqual(l.map((p) => [p.id, p.name, p.house.name]), [[b.id, 'B', 'b'], [a.id, 'A', 'new']]);
    assert.equal(HD.store.overwritePreset('gone', {}), false); full = true; assert.equal(HD.store.overwritePreset(b.id, { name: 'x' }), false); assert.equal(HD.store.presets()[0].house.name, 'b');
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: had }); }
});

test('terrain tool belongs to the Site tab: leaving the tab puts it away', () => {
  HD.load(HD.empty()); const lv = HD.state.house.levels[0].id;
  HD.setSite(true); HD.setTool('terrain'); HD.setLevel(lv); assert.equal(HD.state.tool, 'select'); assert.equal(HD.state.site, false);
});

const areaOf = (reg) => reg.cells.reduce((s, c) => s + Math.abs(HD.polyArea(c)), 0) / 1e6;
const perim = (reg) => reg.edges.reduce((s, [a, b]) => s + Math.hypot(b.x - a.x, b.y - a.y), 0) / 1000;
const pts = (...l) => l.map(([x, y]) => ({ x, y }));

test('shapes: cut, joined, split; areas and edges add up', () => {
  const sq = pts([0, 0], [4000, 0], [4000, 4000], [0, 4000]), L = pts([0, 0], [4000, 0], [4000, 2000], [2000, 2000], [2000, 4000], [0, 4000]);
  let r = HD.region([sq], [pts([1000, 1000], [2000, 1000], [2000, 2000], [1000, 2000])]); assert.equal(areaOf(r).toFixed(3), '15.000'); assert.equal(perim(r).toFixed(2), '20.00');
  r = HD.region([sq], [pts([3000, -500], [5000, 1500], [5000, -500])]); assert.equal(areaOf(r).toFixed(3), '15.875'); // a slanted corner cut off
  r = HD.region([sq, pts([2000, 0], [6000, 0], [6000, 4000], [2000, 4000])], []); assert.equal(areaOf(r).toFixed(3), '24.000'); assert.equal(perim(r).toFixed(2), '20.00'); // overlap counted once
  r = HD.region([L], [L]); assert.equal(areaOf(r), 0); assert.equal(r.edges.length, 0);
  r = HD.region([L], [pts([500, 500], [3500, 500], [3500, 1500], [1500, 1500], [1500, 3500], [500, 3500])]); assert.equal(areaOf(r).toFixed(3), '7.000'); // an L hole in an L
  const ps = HD.splitShape(L, { x: 1000, y: -50 }, { x: 1000, y: 4050 }); assert.equal(ps.length, 2); assert.equal(ps.reduce((s, p) => s + Math.abs(HD.polyArea(p)), 0), 12e6);
  const u = pts([0, 0], [5000, 0], [5000, 3000], [4000, 3000], [4000, 1000], [1000, 1000], [1000, 3000], [0, 3000]);
  assert.equal(HD.splitShape(u, { x: -100, y: 2000 }, { x: 5100, y: 2000 }).length, 3); // both legs of a U
  assert.equal(HD.splitShape(sq, { x: 1000, y: 1000 }, { x: 3000, y: 1000 }).length, 1); // a line inside splits nothing
  assert.equal(HD.splitShape(sq, { x: 0, y: 0 }, { x: 4000, y: 4000 }).length, 2); // corner to corner
  assert.ok(HD.crosses(pts([0, 0], [2000, 2000], [2000, 0], [0, 2000]))); assert.ok(!HD.crosses(L));
});

test('floor slabs: drawn with straight and 45° lines, exact lengths, corners added, saved and loaded, plain again when square', () => {
  const h = two(); h.levels[0].zones = []; HD.load(h); HD.setLevel('g'); const L = HD.level('g');
  HD.setTool('slab'); const down = (x, y, m) => HD.tool.down(P(x, y, Object.assign({ px: 1 }, m)));
  down(10000, 10000); HD.tool.move(P(12000, 10100)); // nearly level: becomes level
  for (const k of '312.5') assert.ok(HD.tool.polyKey(k)); assert.equal(HD.previewPoly.pts[1].x, 13125); assert.ok(HD.tool.polyKey('enter'));
  down(14100, 11080); // nearly 45°
  const p = HD.previewPoly.pts; assert.deepEqual(p[1], { x: 13125, y: 10000 }); assert.equal(p[2].x - p[1].x, p[2].y - p[1].y); assert.ok(p[2].x > 13900);
  down(p[2].x, 13000); down(10000, 13000); assert.ok(HD.tool.polyKey('enter'));
  const z = L.zones[0]; assert.equal(L.zones.length, 1); assert.equal(z.kind, 'floor'); assert.equal(z.pts.length, 5); assert.deepEqual(HD.shapeOf(z), [p[0], p[1], p[2], { x: p[2].x, y: 13000 }, { x: 10000, y: 13000 }]);
  assert.equal(HD.state.tool, 'zone'); assert.equal(HD.state.sel.id, z.id);
  assert.deepEqual(HD.shapeOf(HD.normalise(JSON.parse(JSON.stringify(HD.state.house))).levels.find((k) => k.id === 'g').zones[0]), HD.shapeOf(z));
  // a round handle adds a corner, a square one moves; both line up with the others
  assert.equal(HD.handlesOf(100).length, 10); drag(P(10000, 11500, { handle: 'm4' }), P(9000, 11500)); assert.equal(HD.find(HD.state.sel).pts.length, 6);
  HD.undo(); assert.equal(HD.find({ type: 'zone', id: z.id, level: 'g' }).pts.length, 5);
  const q = { id: 'x', kind: 'floor' }; HD.setShape(q, pts([0, 0], [2000, 0], [2000, 1000], [0, 1000])); assert.ok(!q.pts); assert.equal(q.w, 2000);
  assert.ok(!('pts' in HD.normalise({ levels: [{ zones: [{ kind: 'floor', pts: 'x' }] }] }).levels[0].zones[0]));
});

test('Cut tool: a shape becomes an opening, a line splits a floor or a wall (doors go with their part), never through a door', () => {
  const h = two(); h.levels[0].zones = [{ id: 'f', kind: 'floor', x: 0, y: 0, w: 5000, d: 4000 }]; HD.load(h); HD.setLevel('g'); const L = () => HD.level('g');
  HD.setTool('knife'); [[1000, 1000], [2000, 1000], [3000, 2000], [1000, 2000]].forEach(([x, y]) => HD.tool.down(P(x, y))); HD.tool.down(P(1003, 1002));
  assert.equal(L().zones.length, 2); assert.equal(L().zones[1].kind, 'hole'); assert.equal(HD.shapeArea(L().zones[1]).toFixed(2), '1.50');
  const n = L().zones.length; HD.setTool('knife'); [[9000, 9000], [9900, 9000], [9900, 9900]].forEach(([x, y]) => HD.tool.down(P(x, y))); HD.tool.polyKey('enter'); assert.equal(L().zones.length, n); // no floor there
  HD.setTool('knife'); HD.tool.down(P(2500, -400)); HD.tool.down(P(2500, 4400)); HD.tool.down(P(2500, 4400)); // double-click ends the line
  const fl = L().zones.filter((z) => z.kind === 'floor'); assert.deepEqual(fl.map((z) => [z.x, z.w, z.d]).sort((a, b) => a[0] - b[0]), [[0, 2500, 4000], [2500, 2500, 4000]]); assert.equal(L().walls.length, 2);
  HD.undo(); assert.equal(L().zones.filter((z) => z.kind === 'floor').length, 1);
  L().zones = []; const cut = (x) => { HD.setTool('knife'); HD.tool.down(P(x, -600, { alt: true })); HD.tool.down(P(x, 600, { alt: true })); HD.tool.polyKey('enter'); };
  cut(2500); assert.equal(L().walls.length, 2); // through the window (1900 to 3100)
  cut(1000); assert.equal(L().walls.length, 3); const w = L().walls[2], o = L().openings[0];
  assert.deepEqual([L().walls[0].x2, w.x1, w.x2, w.t], [1000, 1000, 5000, 300]); assert.deepEqual([o.wall, o.pos], [w.id, 1500]); assert.ok(HD.same(HD.state.sel, { type: 'wall', id: w.id, level: 'g' }));
  HD.setTool('select');
});

const roofed = (x) => { const h = two(); h.roof = Object.assign({ on: true, x: 0, y: 0, w: 10000, d: 8000, ridge: 'x', ridgeZ: 9000, eaveZ: 5000, over: 500, side: 300 }, x); HD.load(HD.normalise(h)); return HD.state.house.roof; };
test('roof shapes: gable with the ridge off the middle, hip, single slope, flat', () => {
  const top = (x, y) => Math.round(HD.roofOver(x, y));
  roofed({}); assert.deepEqual([top(5000, 4000), top(5000, -500), top(5000, 8500), top(-300, 4000)], [9000, 5000, 5000, 9000]);
  const r = roofed({ off: 1500 }); assert.deepEqual([top(5000, 5500), top(5000, -500), top(5000, 8500)], [9000, 5000, 5000]); assert.ok(top(5000, 4000) < 9000);
  assert.equal(HD.normalise(JSON.parse(JSON.stringify(HD.state.house))).roof.off, 1500); assert.equal(r.shape, undefined);
  roofed({ shape: 'hip' }); assert.deepEqual([top(5000, 4000), top(-500, 4000), top(10500, 4000), top(5000, -500)], [9000, 5000, 5000, 5000]);
  roofed({ shape: 'mono' }); assert.deepEqual([top(0, -500), top(0, 8500)], [9000, 5000]); roofed({ shape: 'mono', flip: true }); assert.deepEqual([top(0, -500), top(0, 8500)], [5000, 9000]);
  roofed({ shape: 'flat' }); assert.equal(top(0, 0), 2900 + 2500 + 250); assert.equal(HD.roofArea().toFixed(1), '99.0');
  roofed({ shape: 'hip' }); const k = Math.hypot(1, 4000 / 4500); assert.equal(HD.roofArea().toFixed(1), (99 * k).toFixed(1)); // every slope equally steep
  for (const shape of ['gable', 'hip', 'mono', 'flat']) for (const ridge of ['x', 'y']) { roofed({ shape, ridge, skirtZ: 4000, holes: [{ x: 2000, y: 1000, w: 1000, d: 1000, glass: true }] }); HD.setRoof(); const got = build(null, 'roof'); assert.ok(got.some(([m]) => m === 'roof') && got.some(([m]) => m === 'glass'), shape); assert.ok(HD.roofHandles().every((q) => Number.isFinite(q.x + q.y + q.z))); HD.setLevel('g'); }
});

test('Roof tab: handles, cutouts drawn, moved, deleted; roof windows; undo', () => {
  roofed({}); const r = () => HD.state.house.roof; HD.setRoof(); assert.ok(HD.state.roof && HD.state.level === 'u' && HD.state.sel.type === 'roof');
  drag(P(10300, 4000, { handle: 'Re' }), P(12300, 4000)); assert.deepEqual([r().x, r().w], [0, 12000]);
  drag(P(5000, 4000, { handle: 'Rridge' }), P(5000, 5000)); assert.equal(r().off, 1000); drag(P(5000, 5000, { handle: 'Rridge' }), P(5000, 4005)); assert.equal(r().off, undefined); // stops in the middle
  drag(P(0, 0, { handle: 'Rtop-up', sy: 500, px: 10 }), P(0, 0, { sy: 400, px: 10 })); assert.equal(r().ridgeZ, 10000);
  drag(P(0, 0, { handle: 'Reave-up', sy: 500, px: 10 }), P(0, 0, { sy: -900, px: 10 })); assert.equal(r().eaveZ, 10000); HD.undo(); assert.equal(r().eaveZ, 5000); // never above the ridge
  HD.setTool('knife'); [[2000, 1000], [4000, 1000], [4000, 3000], [3000, 3000]].forEach(([x, y]) => HD.tool.down(P(x, y, { shift: true }))); HD.tool.down(P(2002, 1001));
  assert.equal(r().holes.length, 1); const ref = HD.state.sel; assert.equal(ref.type, 'rhole'); assert.equal(HD.shapeArea(r().holes[0]).toFixed(2), '3.00');
  drag(P(3500, 1500, { hit: ref }), P(4500, 1500)); assert.equal(HD.find(ref).x, 3000);
  HD.setTool('knife'); [[90000, 1000], [94000, 1000], [94000, 3000]].forEach(([x, y]) => HD.tool.down(P(x, y))); HD.tool.polyKey('enter'); assert.equal(r().holes.length, 1); // not on the roof
  HD.setTool('skylight'); HD.tool.down(P(8000, 2000)); assert.equal(r().holes.length, 2); assert.deepEqual([r().holes[1].glass, r().holes[1].w, r().holes[1].d], [true, 800, 1200]);
  const back = HD.normalise(JSON.parse(JSON.stringify(HD.state.house))).roof; assert.deepEqual(back, r());
  HD.remove(ref); assert.equal(r().holes.length, 1); HD.undo(); assert.equal(r().holes.length, 2);
  HD.setTool('skylight'); HD.setLevel('g'); assert.equal(HD.state.tool, 'select'); assert.equal(HD.state.roof, false);
  HD.select(ref); assert.equal(HD.state.roof, true); HD.setSite(true); assert.equal(HD.state.roof, false); HD.setLevel('g');
});

test('the walls above the rooms of the top level can be left out, openings included', () => {
  const h = HD.normalise({ levels: [{ id: 'a', z: 0, h: 2500, walls: [{ id: 'g', x1: 0, y1: 0, x2: 0, y2: 8000, t: 300, ext: true, toRoof: true }, { id: 'own', x1: 3000, y1: 0, x2: 3000, y2: 8000, t: 100, h: 900 }], openings: [{ wall: 'g', type: 'window', pos: 4000, w: 1000, h: 1500, sill: 1800 }] }], roof: { on: true, x: 0, y: 0, w: 6000, d: 8000, ridgeZ: 6000, eaveZ: 1500 } });
  HD.load(h);
  const tops = (trim) => { const out = {}; HD.modules.find((m) => m.id === 'structure').build3d({ L: HD.level(), trim, solid: () => { const v = []; return { v, box() {}, shape() {}, poly() {}, prism(w, g, a, b, lo, ha, hb) { v.push(ha, hb); } }; }, add(geo, mat, ref) { if (ref && geo.v.length) out[ref.type + ref.id] = Math.max(out[ref.type + ref.id] || 0, ...geo.v); } }); return out; };
  const all = tops(false), cut = tops(true);
  assert.ok(all.wallg > 5000); assert.equal(cut.wallg, 2500); assert.equal(cut.wallown, 900);
  assert.ok(Object.entries(cut).every(([, z]) => z <= 2500));
});
