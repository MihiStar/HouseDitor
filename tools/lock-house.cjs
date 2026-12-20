// Makes js/presets/family-house.locked.js from private/family-house.js, encrypted with REPO_PASSWORD from .env.
// Run after changing the private house: node tools/lock-house.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const env = fs.readFileSync(path.join(root, '.env'), 'utf8').match(/^REPO_PASSWORD=(.*)$/m);
if (!env || !env[1].trim()) throw new Error('REPO_PASSWORD is missing in .env');
globalThis.window = globalThis;
for (const f of ['js/core.js', 'js/shapes.js', 'js/modules/terrain.js', 'js/modules/structure.js', 'js/modules/objects.js', 'js/modules/outdoor.js', 'js/modules/roof.js', 'js/modules/rooms.js', 'js/modules/site.js', 'private/family-house.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), f);
const b = globalThis.HD.builtins[0];
globalThis.HD.lock(globalThis.HD.normalise(b.house), env[1].trim()).then((locked) => {
  const entry = Object.assign({ id: b.id, name: b.name }, locked);
  fs.writeFileSync(path.join(root, 'js/presets/family-house.locked.js'),
    '/* The family house, encrypted (AES-GCM). It opens with the password. Made by tools/lock-house.cjs. */\n' +
    'window.HD.locked.push(' + JSON.stringify(entry) + ');\n');
  console.log('locked', b.name, entry.data.length, 'characters');
});
