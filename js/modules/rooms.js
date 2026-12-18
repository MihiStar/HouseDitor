/* Rooms module: names, measured areas, and a comparison with the area written on the drawing. */
(function (HD) {
  'use strict';
  const cache = {}; // per level, so other levels shown in 2D are not measured again on every redraw
  HD.areasOf = (L) => {
    const key = JSON.stringify([L.walls, L.rooms.map((r) => [r.id, r.x, r.y]), L.zones]), c = cache[L.id];
    if (!c || c.key !== key) cache[L.id] = { key, areas: HD.roomAreas(L) };
    return cache[L.id].areas;
  };
  function draw2d(c) {
    const { L, top, sel } = c, areas = c.live && cache[L.id] ? cache[L.id].areas : HD.areasOf(L);
    L.rooms.forEach((r) => {
      const a = areas[r.id], on = HD.picked({ type: 'room', id: r.id, level: L.id });
      const label = a != null ? a.toFixed(1) + ' m²' : r.area != null ? r.area.toFixed(1) + ' m² (written)' : '';
      top.push(`<g class="room${on ? ' sel' : ''}${r.est ? ' est' : ''}" data-ref="room|${HD.esc(r.id)}|${HD.esc(L.id)}"><rect x="${r.x - 500}" y="${r.y - 200}" width="1000" height="420" class="hitbox"/><text x="${r.x}" y="${r.y - 20}" class="t-room">${HD.esc(r.name)}</text><text x="${r.x}" y="${r.y + 170}" class="t-area">${label}</text></g>`);
    });
  }
  function fields(ref, q, f) {
    const a = HD.areasOf(HD.level(ref.level))[q.id];
    f.text('Name', q.name, (v) => { q.name = v || 'Room'; });
    f.info('Measured area', a != null ? a.toFixed(2) + ' m²' : 'Not enclosed by walls');
    f.num('Area on the drawing (m²)', q.area || 0, (v) => { q.area = v || null; }, 0, 10000, true);
  }
  HD.register({ id: 'rooms', title: 'Room names and areas', draw2d, fields, types: ['room'] });
})(window.HD);
