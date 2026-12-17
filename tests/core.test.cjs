// General checks that need no house data. Run with: node --test tests/
// The checks against the family house are in private/house.test.cjs (not in git).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
globalThis.window = globalThis;
for (const f of ['core.js', 'modules/structure.js', 'modules/rooms.js', 'modules/objects.js', 'modules/roof.js', 'modules/terrain.js', 'tools.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), f);
const HD = globalThis.HD;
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
  assert.equal(L.walls.length, 1); assert.equal(L.items.length, 0); assert.ok(h.terrain.z.length <= 3600);
  assert.throws(() => HD.normalise({}));
});
