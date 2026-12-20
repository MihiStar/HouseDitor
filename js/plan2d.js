/* 2D plan view: draws the active level as SVG from the modules, with pan, zoom and dimension chains. */
(function (HD) {
  'use strict';
  const S = HD.state;
  let svg, box = { x: -3000, y: -3000, w: 17000, h: 19000 }, raf = 0, fitted = false;
  const px = () => { const r = svg.getBoundingClientRect(); return r.width ? Math.max(box.w / r.width, box.h / r.height) : 10; };
  const pt = (e) => { const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 }; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return { x: p.x, y: p.y }; };

  function chains(L, out) {
    const b = HD.bounds(L), full = L.walls.filter((w) => !w.h || w.h >= 1500), near = 700;
    const dim = (a, c, at, v) => { // centimetres, like the original drawings
      const t = Math.round((c - a) / 10), k = 70, m = (a + c) / 2, off = c - a < 420 ? 260 : 70;
      out.push(v ? `<path d="M${at} ${a}V${c}M${at - k} ${a + k}L${at + k} ${a - k}M${at - k} ${c + k}L${at + k} ${c - k}" class="dim"/><text transform="translate(${at - off} ${m}) rotate(-90)" class="t-dim">${t}</text>`
        : `<path d="M${a} ${at}H${c}M${a - k} ${at + k}L${a + k} ${at - k}M${c - k} ${at + k}L${c + k} ${at - k}" class="dim"/><text x="${m}" y="${at - off}" class="t-dim">${t}</text>`);
    };
    const faces = (vert, side) => { // wall faces that meet one outer side
      const s = new Set();
      full.forEach((w) => {
        const v = Math.abs(w.x1 - w.x2) < 2; if (v !== vert || (!v && Math.abs(w.y1 - w.y2) > 2)) return;
        const lo = v ? Math.min(w.y1, w.y2) : Math.min(w.x1, w.x2), hi = v ? Math.max(w.y1, w.y2) : Math.max(w.x1, w.x2), c = v ? w.x1 : w.y1, e = v ? [b.y0, b.y1] : [b.x0, b.x1];
        if (side ? hi > e[1] - near : lo < e[0] + near) { s.add(c - w.t / 2); s.add(c + w.t / 2); }
      });
      return [...s].sort((p, q) => p - q);
    };
    const run = (l, at, v) => { for (let i = 0; i + 1 < l.length; i++) if (l[i + 1] - l[i] > 15) dim(l[i], l[i + 1], at, v); };
    run(faces(true, 0), b.y0 - 900, false); dim(b.x0, b.x1, b.y0 - 1600, false);
    run(faces(false, 0), b.x0 - 900, true); dim(b.y0, b.y1, b.x0 - 1600, true);
    run(faces(false, 1), b.x1 + 1200, true);
  }

  function render(live) {
    if (!S.house || !svg) return;
    const L = HD.level(), k = px(), c = { L, sel: S.sel, px: k, live, labels: k < 24, mode: S.tool, bottom: [], out: [], top: [] };
    const mods = HD.active().filter((m) => m.draw2d);
    let siteGhosts = [];
    if (S.roof) { // Roof tab: the plan of the top level faded, the roof on top
      const oc = { L, sel: null, px: k, live: false, labels: false, mode: 'overlay', bottom: [], out: [], top: [], mid: () => {} };
      mods.filter((m) => m.id === 'structure').forEach((m) => m.draw2d(oc)); c.out.push(`<g class="overlay" opacity="0.45">${oc.bottom.concat(oc.out).join('')}</g>`);
      mods.filter((m) => m.id === 'roof').forEach((m) => m.draw2d(c));
    } else if (S.site) { // Site tab: ground, every level faded (walls and outdoor parts, not clickable), then the lot on top
      c.sel = null; c.mid = () => {};
      mods.filter((m) => m.id === 'terrain').forEach((m) => m.draw2d(c));
      const hm = HD.siteHouse || 'outline';
      if (hm === 'outline') siteGhosts = S.house.levels.map((o) => { // the outer walls only, as a light footprint; outdoor parts faint
        const ws = o.walls.filter((w) => w.ext).length ? o.walls.filter((w) => w.ext) : o.walls, oc = { L: o, sel: null, px: k, live: false, labels: false, mode: 'overlay', bottom: [], out: [], top: [] };
        mods.filter((m) => m.id === 'outdoor').forEach((m) => m.draw2d(oc));
        return `<g class="overlay"><g opacity="${o === L ? 0.55 : 0.25}">${ws.map((w) => `<line x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke-width="${w.t}" class="house-outline"/>`).join('')}</g><g opacity="0.4">${oc.out.join('')}</g></g>`;
      });
      else if (hm === 'faded') siteGhosts = S.house.levels.map((o) => {
        const oc = { L: o, sel: null, px: k, live: false, labels: false, mode: 'overlay', bottom: [], out: [], top: [] }, om = mods.filter((m) => m.id === 'structure' || m.id === 'outdoor');
        oc.mid = () => om.filter((m) => m.under).forEach((m) => m.draw2d(oc)); om.filter((m) => !m.under).forEach((m) => m.draw2d(oc));
        return `<g class="overlay" opacity="${o === L ? 0.75 : 0.3}">${oc.bottom.concat(oc.out, oc.top).join('')}</g>`;
      });
      c.sel = S.sel; mods.filter((m) => m.id === 'site').forEach((m) => m.draw2d(c));
    } else {
      c.mid = () => mods.filter((m) => m.under).forEach((m) => m.draw2d(c));
      mods.filter((m) => !m.under).forEach((m) => m.draw2d(c));
    }
    // other levels shown over this one (Layers button): faded, and clicks go through them
    const over = S.site || S.roof ? siteGhosts : S.house.levels.filter((o) => o !== L && HD.overlay[o.id] != null).map((o) => {
      const oc = { L: o, sel: null, px: k, live: false, labels: false, mode: 'overlay', bottom: [], out: [], top: [] }, om = mods.filter((m) => !m.global);
      oc.mid = () => om.filter((m) => m.under).forEach((m) => m.draw2d(oc));
      om.filter((m) => !m.under).forEach((m) => m.draw2d(oc));
      return `<g class="overlay" opacity="${HD.overlay[o.id]}">${oc.bottom.concat(oc.out, oc.top).join('')}</g>`;
    });
    if (HD.layers.dims !== false && !S.site && !S.roof) chains(L, c.top);
    const r = k * (S.site || S.roof ? 9 : 6); // bigger handles on the Site and Roof tabs
    if (S.sel && (!S.sel.level || S.sel.level === L.id) && !HD.tool.modal()) HD.handlesOf(k * 30).filter((hd) => !hd.only3d).forEach((hd) => {
      if (hd.mid) c.top.push(`<circle cx="${hd.x}" cy="${hd.y}" r="${r * 0.8}" class="handle mid" data-h="${hd.h}"><title>${hd.title || 'Drag to add a corner'}</title></circle>`);
      else if (hd.stem) c.top.push(`<path d="M${hd.stem.x} ${hd.stem.y}L${hd.x} ${hd.y}" class="stem"/><circle cx="${hd.x}" cy="${hd.y}" r="${r * 1.2}" class="handle rot" data-h="${hd.h}"><title>${hd.h === 'lotrot' ? 'Drag to turn the whole lot (1° steps, Alt: any angle)' : 'Drag to turn (Alt: any angle)'}</title></circle>`);
      else if (hd.move) c.top.push(`<g class="handle-move" data-h="${hd.h}"><circle cx="${hd.x}" cy="${hd.y}" r="${r * 1.6}" class="handle move"/><path d="M${hd.x - r * 1.1} ${hd.y}H${hd.x + r * 1.1}M${hd.x} ${hd.y - r * 1.1}V${hd.y + r * 1.1}" class="move-cross"/><title>${hd.title || 'Drag to move the whole lot'}</title></g>`);
      else if (S.sel.type === 'wall') c.top.push(`<circle cx="${hd.x}" cy="${hd.y}" r="${r}" class="handle" data-h="${hd.h}"/>`);
      else { const q = HD.find(S.sel); c.top.push(`<rect x="${hd.x - r}" y="${hd.y - r}" width="${2 * r}" height="${2 * r}" class="handle" data-h="${hd.h}"${q.rot ? ` transform="rotate(${q.rot} ${hd.x} ${hd.y})"` : ''}/>`); }
    });
    const pp = HD.previewPoly; // outdoor floor being drawn: outline, closing edge and its area so far
    if (pp && pp.pts.length) {
      const d = pp.pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''), f = pp.pts[0];
      c.top.push(`<path d="${d}" class="preview-poly"/>`);
      if (pp.pts.length > 2) { const a = Math.abs(HD.polyArea(pp.pts)) / 1e6, m = pp.pts.reduce((s, p) => ({ x: s.x + p.x / pp.pts.length, y: s.y + p.y / pp.pts.length }), { x: 0, y: 0 }); c.top.push(`<path d="M${pp.pts[pp.pts.length - 1].x} ${pp.pts[pp.pts.length - 1].y}L${f.x} ${f.y}" class="preview-poly close"/><text x="${m.x}" y="${m.y}" class="t-prev" style="font-size:${k * 14}px">${a.toFixed(1)} m²</text>`); }
      const l = pp.pts.length > 1 ? pp.pts[pp.pts.length - 2] : null, e = pp.pts[pp.pts.length - 1];
      if (l) c.top.push(`<text x="${(l.x + e.x) / 2}" y="${(l.y + e.y) / 2 - k * 12}" class="t-prev" style="font-size:${k * 13}px">${pp.typed ? HD.esc(pp.typed) + ' cm ⏎' : HD.len(Math.hypot(e.x - l.x, e.y - l.y))}</text>`);
      c.top.push(`<circle cx="${f.x}" cy="${f.y}" r="${k * 7}" class="handle"/>`);
    }
    const mq = HD.marquee;
    if (mq) c.top.push(`<rect x="${mq.x0}" y="${mq.y0}" width="${mq.x1 - mq.x0}" height="${mq.y1 - mq.y0}" class="marquee"/>`);
    const p = HD.preview;
    if (p) c.top.push(`<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke-width="${p.t || 100}" class="preview"/><text x="${(p.x1 + p.x2) / 2}" y="${(p.y1 + p.y2) / 2 - k * 14}" class="t-prev" style="font-size:${k * 13}px">${HD.len(Math.hypot(p.x2 - p.x1, p.y2 - p.y1))}</text>`);
    svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
    svg.innerHTML = c.bottom.concat(c.out, over, c.top).join('');
  }
  let full = false, liveNow = false;
  const frame = () => { raf = 0; if (full) { full = false; render(liveNow); } else svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`); };
  const queue = (live) => { full = true; liveNow = !!live; if (!raf) raf = requestAnimationFrame(frame); };
  const slide = () => { if (!raf) raf = requestAnimationFrame(frame); }; // panning only moves the picture, nothing is drawn again
  const fit = () => {
    const b = S.site && HD.siteBounds ? HD.siteBounds() : HD.bounds(HD.level()), p = S.roof ? 3000 : 2300;
    box = { x: b.x0 - p, y: b.y0 - p - 1000, w: b.x1 - b.x0 + 2 * p, h: b.y1 - b.y0 + 2 * p + 1000 }; queue(); // extra room on top for the level tabs
  };
  const zoom = (f, at) => { f = HD.clamp(box.w * f, 800, 300000) / box.w; box = { x: at.x - (at.x - box.x) * f, y: at.y - (at.y - box.y) * f, w: box.w * f, h: box.h * f }; queue(); };

  HD.overlay = {}; // level id -> opacity (0..1) of levels shown over the active one
  HD.plan = {
    fit, zoomBy: (f) => zoom(f, { x: box.x + box.w / 2, y: box.y + box.h / 2 }),
    init(el) {
      svg = el;
      const P = new Map(); let mode = null, start = null, pinch = null;
      const pack = (e, target) => {
        const q = pt(e), find = (s) => (target && target.closest ? target.closest(s) : null), n = find('[data-ref]'), h = find('[data-h]'), r = n ? n.getAttribute('data-ref').split('|') : null;
        return { x: q.x, y: q.y, sx: e.clientX, sy: e.clientY, px: px(), shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, mouse: e.pointerType !== 'touch', hit: r ? Object.assign({ type: r[0], id: r[1] }, r[2] ? { level: r[2] } : {}) : null, handle: h ? h.getAttribute('data-h') : null, view: '2d' };
      };
      const spread = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mid: { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 } }; };
      svg.addEventListener('pointerdown', (e) => {
        if (HD.tool.modal()) { e.preventDefault(); if (e.button === 0) HD.tool.confirm(); else HD.tool.abort(); return; } // G / R / S running
        svg.setPointerCapture(e.pointerId); P.set(e.pointerId, e);
        if (P.size === 2) { if (mode === 'tool') HD.tool.cancel(); mode = 'pinch'; pinch = spread().d; return; }
        if (e.button === 0 && HD.tool.down(pack(e, e.target))) mode = 'tool';
        else { mode = 'pan'; start = { cx: e.clientX, cy: e.clientY, x: box.x, y: box.y, k: px(), moved: false, left: e.button === 0 }; }
      });
      svg.addEventListener('pointermove', (e) => {
        if (P.has(e.pointerId)) P.set(e.pointerId, e);
        if (mode !== 'pinch' && mode !== 'pan') HD.tool.pointer(pack(e, null));
        if (mode === 'pinch') { if (P.size === 2) { const s = spread(); if (s.d > 10) { zoom(pinch / s.d, pt(s.mid)); pinch = s.d; } } return; }
        if (mode === 'pan') { const dx = e.clientX - start.cx, dy = e.clientY - start.cy; if (Math.hypot(dx, dy) > 4) start.moved = true; box.x = start.x - dx * start.k; box.y = start.y - dy * start.k; slide(); return; }
        HD.tool.move(pack(e, mode === 'tool' ? null : e.target));
      });
      const end = (e) => {
        P.delete(e.pointerId);
        if (mode === 'tool') HD.tool.up();
        else if (mode === 'pan' && !start.moved && start.left) HD.select(null);
        if (!P.size) mode = null;
      };
      svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
      svg.addEventListener('contextmenu', (e) => e.preventDefault());
      svg.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012), pt(e)); }, { passive: false });
      new ResizeObserver(() => { if (!fitted && svg.clientWidth) { fitted = true; fit(); } else queue(); }).observe(svg);
      HD.on('change', (o) => queue(o && o.live));
      ['select', 'level', 'tool', 'layers', 'preview', 'modal'].forEach((ev) => HD.on(ev, () => queue()));
      HD.on('load', fit);
      let was = ''; HD.on('level', () => { const now = S.site ? 'site' : S.roof ? 'roof' : ''; if (now !== was) { was = now; fit(); } }); // entering or leaving the Site or Roof tab fits the view
    },
  };
})(window.HD);
