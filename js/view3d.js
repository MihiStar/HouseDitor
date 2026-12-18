/* 3D view (three.js 0.147, same version as the container configurator). Rebuilds from the model after each change.
 * Metres, Y up: plan x -> X, plan y -> Z, height -> Y. Modules build geometry in millimetres through ctx.solid(). */
(function (HD) {
  'use strict';
  const S = HD.state, K = 0.001;
  let el, scene, cam, ren, ctl, group, raf = 0, stale = false, framed = false, mats;

  // a bag of triangles with helpers for the shapes a house needs
  function solid() {
    const v = [], quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) v.push(p[0] * K, p[2] * K, p[1] * K); };
    const hexa = (b, t) => { quad(...b); quad(...t); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(b[i], b[j], t[j], t[i]); } };
    return {
      v,
      box(x, y, w, d, z0, z1) { const c = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]; hexa(c.map((p) => [...p, z0]), c.map((p) => [...p, z1])); },
      // piece of a wall between u = a and b; the top may slope from za to zb
      prism(w, g, a, b, z, za, zb) {
        const h = w.t / 2, p = (u, s) => [w.x1 + g.ux * u + g.nx * s, w.y1 + g.uy * u + g.ny * s], c = [p(a, -h), p(b, -h), p(b, h), p(a, h)], t = [za, zb, zb, za];
        hexa(c.map((q) => [...q, z]), c.map((q, i) => [...q, t[i]]));
      },
      // closed sheet over the cells of a grid; top / bottom give heights per corner (mx, my = cell centre)
      sheet(xs, ys, inside, top, bot) {
        const sort = (l) => [...new Set(l.map(Math.round))].sort((a, b) => a - b); xs = sort(xs); ys = sort(ys);
        const nx = xs.length - 1, ny = ys.length - 1, mid = (l, i) => (l[i] + l[i + 1]) / 2, on = [];
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) on.push(inside(mid(xs, i), mid(ys, j)));
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          if (!on[j * nx + i]) continue;
          const mx = mid(xs, i), my = mid(ys, j), c = [[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]];
          const A = c.map(([x, y]) => [x, y, top(x, y, mx, my)]), B = c.map(([x, y]) => [x, y, bot(x, y, mx, my)]);
          quad(...A); quad(...B);
          [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([di, dj], e) => {
            const a = i + di, b = j + dj, f = (e + 1) % 4;
            if (!(a >= 0 && b >= 0 && a < nx && b < ny && on[b * nx + a])) { quad(A[e], A[f], B[f], B[e]); return; }
            const n = [e, f].map((q) => [c[q][0], c[q][1], top(c[q][0], c[q][1], mid(xs, a), mid(ys, b))]);
            if (A[e][2] > n[0][2] + 1 || A[f][2] > n[1][2] + 1) quad(A[e], A[f], n[1], n[0]);
          });
        }
      },
    };
  }

  function materials() {
    const m = (c, r, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, side: THREE.DoubleSide }, o || {}));
    return {
      plaster: m('#efe9dc', 0.95), inner: m('#f6f4ef', 0.95), stone: m('#b5ada0', 1), concrete: m('#a5a7a6', 1), slab: m('#cdbfa6', 0.85), roof: m('#9c4a34', 0.9), brick: m('#a5604a', 1), grass: m('#7f9a5c', 1),
      rail: m('#6b5440', 0.8), door: m('#7b5636', 0.7), frame: m('#f7f7f5', 0.6), wood: m('#b98f62', 0.8), white: m('#fbfcfc', 0.4), glass: m('#9cc9e6', 0.1, { transparent: true, opacity: 0.38, depthWrite: false }), dot: m('#e2762b', 0.6), dotOn: m('#1d5fbf', 0.5),
    };
  }

  function build() {
    if (group) { scene.remove(group); group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.userData.own) o.material.dispose(); }); }
    group = new THREE.Group();
    const lv = S.house.levels, cut = !!HD.cut3d, idx = lv.indexOf(HD.level());
    const add = (geo, mat, ref) => {
      if (!geo.v.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(geo.v, 3)); g.computeVertexNormals();
      let m = mats[mat], own = false;
      if (ref && ref.type !== 'terrain' && HD.picked(ref)) { m = m.clone(); m.emissive = new THREE.Color('#1d5fbf'); m.emissiveIntensity = 0.55; own = true; }
      const mesh = new THREE.Mesh(g, m); mesh.userData = { ref, own }; mesh.castShadow = mat !== 'glass' && mat !== 'grass'; mesh.receiveShadow = true; group.add(mesh);
    };
    const ball = (x, y, z, ref) => {
      const on = HD.same(S.sel, ref), mesh = new THREE.Mesh(new THREE.SphereGeometry(on ? 0.26 : 0.18, 14, 10), on ? mats.dotOn : mats.dot);
      mesh.position.set(x * K, z * K, y * K); mesh.userData = { ref }; group.add(mesh);
    };
    const mods = HD.active().filter((m) => m.build3d);
    const xray = HD.xray ? eye() : null;
    lv.forEach((L, i) => { if (!cut || i <= idx) mods.filter((m) => !m.global).forEach((m) => m.build3d({ L, cut, xray, last: !cut && i === lv.length - 1, solid, add, ball })); });
    mods.filter((m) => m.global).forEach((m) => m.build3d({ L: null, cut, solid, add, ball }));
    const p = HD.preview;
    if (p && Math.hypot(p.x2 - p.x1, p.y2 - p.y1) > 10) { const w = { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, t: p.t || 100 }, g = HD.wallGeo(w), z = HD.level().z, s = solid(); s.prism(w, g, 0, g.len, z, z + 300, z + 300); add(s, 'dotOn', null); }
    scene.add(group);
  }
  const eye = () => ({ x: cam.position.x / K, y: cam.position.z / K }); // camera as a plan point (mm)
  let xkey = '';
  const xrayKey = () => (HD.xray && HD.frontWalls ? S.house.levels.map((L) => [...HD.frontWalls(L, eye())].join(',')).join('|') : '');
  const draw = () => {
    raf = 0; if (!el.clientWidth) return;
    const k = xrayKey(); if (k !== xkey) { xkey = k; stale = true; } // turning the view changes which walls are in front
    if (stale) { stale = false; build(); } ren.render(scene, cam);
  };
  const queue = (rebuild) => { if (rebuild) stale = true; if (!raf) raf = requestAnimationFrame(draw); };
  const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); if (!framed) { framed = true; look('street'); } queue(); };
  const look = (where) => {
    const lv = S.house.levels, b = HD.bounds(lv[lv.length - 1]), cx = (b.x0 + b.x1) / 2 * K, cz = (b.y0 + b.y1) / 2 * K, r = Math.max(b.x1 - b.x0, b.y1 - b.y0) * K;
    const at = { street: [0.75, 0.75, 1.75], back: [-0.9, 0.5, -1.75], top: [0, 2.4, 0.01], side: [2.2, 0.3, 0.02] }[where], y = 1.5, f = cam.aspect < 1 ? 1.3 / Math.max(0.5, cam.aspect) : 1.1;
    ctl.target.set(cx, y, cz); cam.position.set(cx + at[0] * r * f, y + at[1] * r * f, cz + at[2] * r * f); ctl.update(); queue();
  };

  HD.view3d = {
    look: () => {}, snapshot: () => null,
    init(node) {
      el = node;
      const fail = (t) => { const p = document.createElement('p'); p.className = 'no3d'; p.textContent = t; el.appendChild(p); };
      if (!window.THREE || !THREE.OrbitControls) return fail('The 3D view could not load. Check your internet connection and reload the page.');
      try { ren = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { return fail('This browser cannot show 3D because WebGL is turned off.'); }
      ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.outputEncoding = THREE.sRGBEncoding;
      el.appendChild(ren.domElement);
      scene = new THREE.Scene(); scene.background = new THREE.Color('#cfdfea'); mats = materials();
      cam = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
      scene.add(new THREE.HemisphereLight('#eaf3fb', '#8b8672', 0.75));
      const sun = new THREE.DirectionalLight('#fff3dd', 0.85); sun.position.set(22, 30, 26); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
      Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 110 }); sun.target.position.set(5, 0, 6); scene.add(sun, sun.target);
      ctl = new THREE.OrbitControls(cam, ren.domElement); ctl.addEventListener('change', () => queue()); ctl.maxDistance = 150;
      HD.view3d.look = look;
      HD.view3d.snapshot = () => { build(); ren.render(scene, cam); return ren.domElement.toDataURL('image/png'); };

      const ray = new THREE.Raycaster(), dom = ren.domElement; let press = null, grab = null;
      const picking = () => S.tool === 'select' || S.tool === 'terrain';
      const pack = (e, z) => { // z given: follow that height; otherwise pick what is under the pointer
        const r = dom.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
        let hit = null, at = null;
        if (z == null) { const h = ray.intersectObjects(group.children, false).find((q) => q.object.userData.ref); if (h) { hit = h.object.userData.ref; at = { x: h.point.x / K, y: h.point.z / K, z: h.point.y / K }; } }
        const o = new THREE.Vector3(), zp = z == null ? HD.level().z : z, pl = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -zp * K), o) ? { x: o.x / K, y: o.z / K } : null;
        const q = at && (picking() || (hit.type === 'wall' && (S.tool === 'door' || S.tool === 'window'))) ? at : pl || at; if (!q) return null;
        const dist = at ? cam.position.distanceTo(new THREE.Vector3(at.x * K, at.z * K, at.y * K)) : cam.position.distanceTo(ctl.target);
        return { x: q.x, y: q.y, sx: e.clientX, sy: e.clientY, px: (2 * Math.tan(cam.fov * Math.PI / 360) * dist) / dom.clientHeight / K, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, hit, at, view: '3d' };
      };
      // capture: runs before OrbitControls, so dragging a selected element does not turn the view
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary || !group) return;
        const p = pack(e); press = { x: e.clientX, y: e.clientY, p }; if (!p) return;
        if (picking() && (p.ctrl || !(p.hit && (HD.picked(p.hit) || p.hit.type === 'tpoint') && p.hit.type !== 'roof' && p.hit.type !== 'terrain'))) return; // Ctrl-click is handled on release
        if (HD.tool.down(p)) { grab = { z: picking() && p.at ? p.at.z : HD.level().z }; e.stopPropagation(); dom.setPointerCapture(e.pointerId); }
      }, true);
      dom.addEventListener('pointermove', (e) => {
        if (grab) { const p = pack(e, grab.z); if (p) HD.tool.move(p); } else if (!e.buttons && !picking() && group) { const p = pack(e); if (p) HD.tool.move(p); }
      });
      const end = (e) => {
        if (grab) { grab = null; HD.tool.up(); }
        else if (press && press.p && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) { if (press.p.ctrl && S.tool === 'select') { if (press.p.hit) HD.toggle(press.p.hit); } else HD.select(press.p.hit); }
        press = null;
      };
      dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
      new ResizeObserver(size).observe(el);
      ['change', 'select', 'level', 'tool', 'layers', 'preview'].forEach((ev) => HD.on(ev, () => queue(true)));
      HD.on('load', () => { framed = false; size(); }); // a hidden pane is framed when it is first shown
    },
  };
})(window.HD);
