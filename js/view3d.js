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
      // turn everything built so far around plan point (cx, cy), clockwise in the plan like SVG rotate()
      spin(cx, cy, deg) {
        if (!deg) return;
        const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), X = cx * K, Y = cy * K;
        for (let i = 0; i < v.length; i += 3) { const dx = v[i] - X, dy = v[i + 2] - Y; v[i] = X + dx * c - dy * s; v[i + 2] = Y + dx * s + dy * c; }
      },
      // a flat slab with any outline (plan points), from z0 to z1
      poly(pts, z0, z1) {
        const tri = HD.triangulate(pts); if (!tri.length) return;
        const P = (p, z) => [p.x, p.y, z], t3 = (a, b, c, z, flip) => { for (const p of flip ? [a, c, b] : [a, b, c]) v.push(p.x * K, z * K, p.y * K); };
        tri.forEach(([a, b, c]) => { t3(pts[a], pts[b], pts[c], z1, false); t3(pts[a], pts[b], pts[c], z0, true); });
        pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; quad(P(p, z0), P(q, z0), P(q, z1), P(p, z1)); });
      },
      // a region from HD.region: flat pieces at top(x, y), the same at bot(x, y), and the sides around them
      shape(reg, top, bot) {
        const P = (p, f) => [p.x, p.y, f(p.x, p.y)], t3 = (a, b, c) => { for (const p of [a, b, c]) v.push(p[0] * K, p[2] * K, p[1] * K); };
        reg.cells.forEach((c) => [top, bot].forEach((f, side) => { for (let i = 1; i + 1 < c.length; i++) { const t = [P(c[0], f), P(c[i], f), P(c[i + 1], f)]; if (side) t3(t[0], t[2], t[1]); else t3(...t); } }));
        reg.edges.forEach(([a, b]) => quad(P(a, bot), P(b, bot), P(b, top), P(a, top)));
      },
      box(x, y, w, d, z0, z1) { const c = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]; hexa(c.map((p) => [...p, z0]), c.map((p) => [...p, z1])); },
      // piece of a wall between u = a and b; the top may slope from za to zb, the bottom from z to zc
      prism(w, g, a, b, z, za, zb, zc) {
        const h = w.t / 2, p = (u, s) => [w.x1 + g.ux * u + g.nx * s, w.y1 + g.uy * u + g.ny * s], c = [p(a, -h), p(b, -h), p(b, h), p(a, h)], t = [za, zb, zb, za], k = zc == null ? z : zc, l = [z, k, k, z];
        hexa(c.map((q, i) => [...q, l[i]]), c.map((q, i) => [...q, t[i]]));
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
      plaster: m('#efe9dc', 0.95), inner: m('#f6f4ef', 0.95), stone: m('#b5ada0', 1), concrete: m('#a5a7a6', 1), slab: m('#cdbfa6', 0.85), roof: m('#9c4a34', 0.9), slate: m('#5a453a', 0.85), brick: m('#a5604a', 1), grass: m('#7f9a5c', 1),
      rail: m('#6b5440', 0.8), door: m('#7b5636', 0.7), frame: m('#f7f7f5', 0.6), wood: m('#b98f62', 0.8), white: m('#fbfcfc', 0.4), glass: m('#9cc9e6', 0.1, { transparent: true, opacity: 0.38, depthWrite: false }), dot: m('#e2762b', 0.6), dotOn: m('#1d5fbf', 0.5),
      tile: m('#cfe6ee', 0.5), gravel: m('#d6ccb6', 1), hedge: m('#4f7a3a', 1), water: m('#3c9fd6', 0.05, { transparent: true, opacity: 0.6, depthWrite: false }), dark: m('#34383c', 0.6), fabric: m('#d9d0bf', 1),
    };
  }

  // 3D layers: every level, the roof and the ground can be hidden or see-through (Layers button in the 3D view)
  HD.vis3d = {}; // id -> { on, o }; 'gable': the walls of the top level above its rooms, up to the roof
  const vis = (id) => Object.assign({ on: true, o: 1 }, HD.vis3d[id]);
  const ghostMats = {};
  const matFor = (mat, o) => {
    if (o >= 1) return mats[mat];
    const k = mat + '@' + o;
    if (!ghostMats[k]) { const m = mats[mat].clone(); m.transparent = true; m.opacity = (mats[mat].transparent ? mats[mat].opacity : 1) * o; m.depthWrite = false; ghostMats[k] = m; }
    return ghostMats[k];
  };
  const sky = () => (document.documentElement.dataset.theme === 'dark' ? '#1b2733' : '#cfdfea');
  const kept = new Map(); // ref type -> { key, geo }
  const refOf = (h) => (h.object.userData.refs ? h.object.userData.refs[h.instanceId] : h.object.userData.ref);
  let hgroup = null; // handles of the selection, drawn on top of everything
  function build() {
    if (group) { scene.remove(group); group.traverse((o) => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); if (o.userData.own) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
    group = new THREE.Group();
    const lv = S.house.levels, cut = !!HD.cut3d && !S.roof, idx = lv.indexOf(HD.level());
    const addFor = (o) => (geo, mat, ref) => {
      if (!geo.v.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(geo.v, 3)); g.computeVertexNormals();
      let m = matFor(mat, o), own = false;
      if (o >= 1 && ref && ref.type !== 'terrain' && HD.picked(ref)) { m = m.clone(); m.emissive = new THREE.Color('#1d5fbf'); m.emissiveIntensity = ref.type === 'roof' ? 0.2 : 0.55; own = true; }
      const mesh = new THREE.Mesh(g, m); mesh.userData = { ref, own, ghost: o < 1 }; mesh.castShadow = o >= 1 && mat !== 'glass' && mat !== 'grass'; mesh.receiveShadow = o >= 1; if (o < 1) mesh.renderOrder = 2; group.add(mesh);
    };
    const add = addFor(1);
    // a surface that is made again only when its key changes (the ground)
    const keepFor = (o) => (key, make, mat, ref) => {
      let e = kept.get(ref.type);
      if (!e || e.key !== key) {
        if (e) e.geo.dispose();
        const q = solid(); make(q); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(q.v, 3)); geo.computeVertexNormals(); kept.set(ref.type, e = { key, geo });
      }
      const mesh = new THREE.Mesh(e.geo, matFor(mat, o)); mesh.userData = { ref, keep: true, ghost: o < 1 }; mesh.receiveShadow = o >= 1; if (o < 1) mesh.renderOrder = 2; group.add(mesh);
    };
    // many small balls (terrain points) drawn in one go: one mesh for the plain ones, one for the selected ones
    const balls = (list) => [false, true].forEach((on) => {
      const l = list.filter((p) => !!p.on === on); if (!l.length) return;
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(on ? 0.26 : 0.18, 10, 7), on ? mats.dotOn : mats.dot, l.length), m = new THREE.Matrix4();
      l.forEach((p, n) => mesh.setMatrixAt(n, m.makeTranslation(p.x * K, p.z * K, p.y * K)));
      mesh.frustumCulled = false; mesh.userData = { refs: l.map((p) => p.ref) }; group.add(mesh);
    });
    const mods = HD.active().filter((m) => m.build3d);
    const xray = HD.xray ? eye() : null;
    lv.forEach((L, i) => { const v = vis(L.id); if (v.on && (!cut || i <= idx)) mods.filter((m) => !m.global).forEach((m) => m.build3d({ L, cut, xray, last: !cut && i === lv.length - 1, trim: i === lv.length - 1 && !vis('gable').on, solid, add: addFor(v.o), keep: keepFor(v.o), balls })); });
    mods.filter((m) => m.global).forEach((m) => { const v = vis(m.id); if (v.on) m.build3d({ L: null, cut, xray, solid, add: addFor(v.o), keep: keepFor(v.o), balls }); });
    const p = HD.preview;
    if (p && Math.hypot(p.x2 - p.x1, p.y2 - p.y1) > 10) { const w = { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, t: p.t || 100 }, g = HD.wallGeo(w), z = HD.level().z, s = solid(); s.prism(w, g, 0, g.len, z, z + 300, z + 300); add(s, 'dotOn', null); }
    const pp = HD.previewPoly; // an outline being drawn: on the floor, the ground or the roof
    if (pp) {
      const s = solid(), z = (q) => (S.roof ? HD.roofOver(q.x, q.y) : S.site && HD.groundAt && S.house.terrain ? HD.groundAt(q.x, q.y) : HD.level().z), r = 45;
      pp.pts.forEach((a, i) => { const b = pp.pts[i + 1]; s.box(a.x - r * 2, a.y - r * 2, r * 4, r * 4, z(a), z(a) + 120); if (!b || Math.hypot(b.x - a.x, b.y - a.y) < 10) return; const w = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: r * 2 }, g = HD.wallGeo(w); s.prism(w, g, 0, g.len, z(a), z(a) + 70, z(b) + 70, z(b)); });
      add(s, 'dotOn', null);
    }
    scene.add(group);
    handles();
  }
  // corner, side and turn handles in 3D: same list as in 2D, at floor height, always visible
  function handles() {
    if (hgroup) { scene.remove(hgroup); hgroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    hgroup = new THREE.Group(); hgroup.renderOrder = 10;
    const sel = S.sel, q = HD.find(sel);
    if (q && !HD.tool.modal()) {
      const z = sel.type === 'cut' ? Math.max(q.z0, q.z1) + 30 : sel.type === 'out' ? HD.outBase(HD.level(sel.level), q) + 30 : (sel.level ? HD.level(sel.level).z : 0) + 30, s = sel.type === 'roof' ? 0.32 : sel.type === 'rhole' ? 0.2 : 0.13;
      HD.handlesOf(450).forEach((hd) => {
        const geo = hd.stem || hd.move ? new THREE.SphereGeometry(s * 0.75, 16, 12) : /up$/.test(hd.h) ? new THREE.ConeGeometry(s * 0.7, s * 1.6, 16) : new THREE.BoxGeometry(s, s, s), mesh = new THREE.Mesh(geo, mats.handle), hz = hd.z != null ? hd.z : z;
        mesh.position.set(hd.x * K, hz * K, hd.y * K); mesh.renderOrder = 10; mesh.userData = { handle: hd.h, z: hz }; hgroup.add(mesh); // up: a cone on top, for the height
        if (hd.stem) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(hd.stem.x * K, z * K, hd.stem.y * K), mesh.position.clone()]), mats.stem); l.renderOrder = 10; hgroup.add(l); }
      });
    }
    scene.add(hgroup);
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

  // ---------- cameras: perspective, and orthographic (Blender: numpad 5) ----------
  let pcam, ocam;
  const fitOrtho = () => { const a = el.clientWidth / Math.max(1, el.clientHeight); ocam.left = ocam.bottom * a; ocam.right = ocam.top * a; ocam.updateProjectionMatrix(); };
  const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; ren.setSize(w, h); pcam.aspect = w / h; pcam.updateProjectionMatrix(); fitOrtho(); if (!framed) { framed = true; look('street'); } queue(); };
  const span = () => (cam.isOrthographicCamera ? (cam.top - cam.bottom) / cam.zoom : 2 * Math.tan(pcam.fov * Math.PI / 360) * cam.position.distanceTo(ctl.target)); // visible height at the target, m
  function setOrtho(on) {
    if (on === !!cam.isOrthographicCamera) return;
    const h = span(), dir = cam.position.clone().sub(ctl.target).normalize();
    if (on) { ocam.top = h / 2; ocam.bottom = -h / 2; ocam.zoom = 1; fitOrtho(); ocam.position.copy(ctl.target).addScaledVector(dir, 80); cam = ocam; } // far back: nothing is clipped
    else { pcam.position.copy(ctl.target).addScaledVector(dir, h / (2 * Math.tan(pcam.fov * Math.PI / 360))); cam = pcam; }
    cam.updateProjectionMatrix(); ctl.object = cam; ctl.update(); stale = true; queue(); HD.emit('camera');
  }
  const place = (dir, dist) => { // camera looks at the target from direction dir
    dir = dir.clone().normalize(); const d = dist == null ? Math.max(1, cam.position.distanceTo(ctl.target)) : dist; // measure before moving
    cam.position.copy(ctl.target).addScaledVector(dir, cam.isOrthographicCamera ? 80 : d);
    ctl.update(); queue();
  };
  // fit a box (plan mm + heights) into the view, keeping the direction
  function frameBox(b) {
    const c = new THREE.Vector3((b.x0 + b.x1) / 2 * K, (b.z0 + b.z1) / 2 * K, (b.y0 + b.y1) / 2 * K), r = Math.max(0.5, Math.hypot(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) * K / 2) * 1.15;
    const dir = cam.position.clone().sub(ctl.target).normalize(); ctl.target.copy(c);
    if (cam.isOrthographicCamera) { cam.zoom = (cam.top - cam.bottom) / (2 * r); cam.updateProjectionMatrix(); place(dir); }
    else place(dir, r / Math.sin(pcam.fov * Math.PI / 360) / Math.min(1, pcam.aspect));
  }
  const houseBox = () => {
    const lv = S.house.levels, bs = lv.map(HD.bounds), r = S.house.roof;
    return { x0: Math.min(...bs.map((b) => b.x0)), x1: Math.max(...bs.map((b) => b.x1)), y0: Math.min(...bs.map((b) => b.y0)), y1: Math.max(...bs.map((b) => b.y1)), z0: lv[0].z, z1: r && r.on ? HD.roofTop() : lv[lv.length - 1].z + lv[lv.length - 1].h };
  };
  const selBox = () => {
    const pts = [];
    HD.selection().forEach((ref) => {
      const q = HD.find(ref), L = ref.level ? HD.level(ref.level) : null; if (!q) return;
      const base = ref.type === 'out' ? HD.outBase(L, q) : ref.type === 'cut' ? Math.min(q.z0, q.z1) : L ? L.z : 0, z0 = ref.type === 'out' && q.kind === 'pool' ? base - q.depth : base, z1 = ref.type === 'out' ? base + (q.h || 1000) : L ? L.z + L.h : base + 500; // outdoor parts at their own height
      const at = (x, y) => pts.push([x, y, z0], [x, y, z1]);
      if (ref.type === 'roof' || ref.type === 'rhole') HD.corners(q).forEach((p) => pts.push([p.x, p.y, HD.roofOver(p.x, p.y)]));
      else if (ref.type === 'wall') { at(q.x1, q.y1); at(q.x2, q.y2); }
      else if (['item', 'zone', 'cut', 'out'].includes(ref.type)) HD.corners(q).forEach((p) => at(p.x, p.y));
      else if (ref.type === 'opening') { const w = L.walls.find((k) => k.id === q.wall), g = HD.wallGeo(w); at(w.x1 + g.ux * q.pos, w.y1 + g.uy * q.pos); }
      else if (q.x != null) at(q.x, q.y);
    });
    if (!pts.length) return null;
    const m = (i, f) => f(...pts.map((p) => p[i]));
    return { x0: m(0, Math.min), x1: m(0, Math.max), y0: m(1, Math.min), y1: m(1, Math.max), z0: m(2, Math.min), z1: m(2, Math.max) };
  };
  const look = (where) => {
    const lv = S.house.levels, b = HD.bounds(lv[lv.length - 1]), cx = (b.x0 + b.x1) / 2 * K, cz = (b.y0 + b.y1) / 2 * K, r = Math.max(b.x1 - b.x0, b.y1 - b.y0) * K;
    const at = { street: [0.75, 0.75, 1.75], back: [-0.9, 0.5, -1.75], top: [0, 2.4, 0.01], side: [2.2, 0.3, 0.02] }[where], y = 1.5, f = pcam.aspect < 1 ? 1.3 / Math.max(0.5, pcam.aspect) : 1.1;
    ctl.target.set(cx, y, cz); const pos = new THREE.Vector3(cx + at[0] * r * f, y + at[1] * r * f, cz + at[2] * r * f);
    if (cam.isOrthographicCamera) { cam.zoom = 1; cam.top = r * f * 0.9; cam.bottom = -cam.top; fitOrtho(); place(pos.sub(ctl.target)); } else { cam.position.copy(pos); ctl.update(); queue(); }
  };
  // Blender's numpad: 1 front (street), 3 right, 7 top; Ctrl = the opposite side; 2 4 6 8 turn by 15°; 9 turns around;
  // 5 perspective / orthographic; . zooms to the selection; Home shows the whole house
  function key(code, ctrl) {
    const n = code.replace(/^(Numpad|Digit)/, ''), D = { 1: [0, 0, 1], 3: [1, 0, 0], 7: [0, 1, 0.0001] };
    if (D[n]) { const d = new THREE.Vector3(...D[n]); place(ctrl ? d.negate() : d); return true; }
    if ('2468'.includes(n) && n.length === 1) {
      const off = cam.position.clone().sub(ctl.target), sp = new THREE.Spherical().setFromVector3(off), st = Math.PI / 12;
      if (n === '4') sp.theta -= st; if (n === '6') sp.theta += st; if (n === '8') sp.phi -= st; if (n === '2') sp.phi += st;
      sp.phi = HD.clamp(sp.phi, 0.0001, Math.PI - 0.0001); place(new THREE.Vector3().setFromSpherical(sp), off.length()); return true;
    }
    if (n === '9') { place(ctl.target.clone().sub(cam.position)); return true; }
    if (n === '5') { setOrtho(!cam.isOrthographicCamera); HD.toast(cam.isOrthographicCamera ? 'Orthographic view (5 switches back)' : 'Perspective view'); return true; }
    if (code === 'NumpadDecimal' || code === 'Period') { frameBox(selBox() || houseBox()); return true; }
    if (code === 'Home') { frameBox(houseBox()); return true; }
    return false;
  }

  HD.view3d = {
    look: () => {}, snapshot: () => null, key: () => false, shown: () => !!(el && el.clientWidth), ortho: () => !!(cam && cam.isOrthographicCamera),
    init(node) {
      el = node;
      const fail = (t) => { const p = document.createElement('p'); p.className = 'no3d'; p.textContent = t; el.appendChild(p); };
      if (!window.THREE || !THREE.OrbitControls) return fail('The 3D view could not load. Check your internet connection and reload the page.');
      try { ren = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false }); } catch (e) { return fail('This browser cannot show 3D because WebGL is turned off.'); }
      ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.outputEncoding = THREE.sRGBEncoding;
      el.appendChild(ren.domElement);
      scene = new THREE.Scene(); scene.background = new THREE.Color(sky()); HD.on('theme', () => { scene.background.set(sky()); queue(); }); mats = materials();
      mats.handle = new THREE.MeshBasicMaterial({ color: '#1d5fbf', depthTest: false, transparent: true, opacity: 0.95 });
      mats.stem = new THREE.LineBasicMaterial({ color: '#1d5fbf', depthTest: false, transparent: true });
      pcam = cam = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
      ocam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
      scene.add(new THREE.HemisphereLight('#eaf3fb', '#8b8672', 0.75));
      const sun = new THREE.DirectionalLight('#fff3dd', 0.85); sun.position.set(22, 30, 26); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
      Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 110 }); sun.target.position.set(5, 0, 6); scene.add(sun, sun.target);
      ctl = new THREE.OrbitControls(cam, ren.domElement); ctl.addEventListener('change', () => queue()); ctl.maxDistance = 150;
      // Blender: middle-drag orbits, Shift+middle pans, Ctrl+middle zooms, wheel zooms. Right-drag pans.
      // Left is for selecting; Alt+left orbits (Blender's "emulate 3 button mouse", for touchpads). One finger orbits on touch.
      const MB = THREE.MOUSE, NONE = -1;
      ctl.mouseButtons = { LEFT: NONE, MIDDLE: MB.ROTATE, RIGHT: MB.PAN };
      HD.view3d.look = look; HD.view3d.key = key;
      HD.view3d.state = () => ({ ortho: !!cam.isOrthographicCamera, pos: cam.position.toArray().map((v) => +v.toFixed(2)), target: ctl.target.toArray().map((v) => +v.toFixed(2)), zoom: cam.zoom, top: cam.top, near: cam.near, far: cam.far }); // for checks
      HD.view3d.snapshot = () => { build(); ren.render(scene, cam); return ren.domElement.toDataURL('image/png'); };

      const ray = new THREE.Raycaster(), dom = ren.domElement; let press = null, grab = null;
      const mq = document.createElement('div'); mq.className = 'marquee3d'; mq.hidden = true; el.appendChild(mq);
      dom.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no auto-scroll on middle click
      const picking = () => S.tool === 'select' || S.tool === 'terrain';
      const pxAt = (dist) => (cam.isOrthographicCamera ? (cam.top - cam.bottom) / cam.zoom : 2 * Math.tan(pcam.fov * Math.PI / 360) * dist) / dom.clientHeight / K;
      const pack = (e, z) => { // z given: follow that height; otherwise pick what is under the pointer
        const r = dom.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
        let hit = null, at = null, handle = null, hz = null;
        if (z == null && hgroup) { const h = ray.intersectObjects(hgroup.children, false).find((q) => q.object.userData.handle); if (h) { handle = h.object.userData.handle; hz = h.object.userData.z; } }
        if (z == null && !handle) { const h = ray.intersectObjects(group.children, false).find((q) => refOf(q) && !q.object.userData.ghost); if (h) { hit = refOf(h); at = { x: h.point.x / K, y: h.point.z / K, z: h.point.y / K }; } }
        const o = new THREE.Vector3(), zp = hz != null ? hz : z == null ? HD.level().z : z, pl = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -zp * K), o) ? { x: o.x / K, y: o.z / K } : null;
        const q = at && (picking() || (hit.type === 'wall' && ['door', 'window', 'panorama'].includes(S.tool)) || (S.roof && ['roof', 'rhole'].includes(hit.type))) ? at : pl || at; if (!q) return null;
        const dist = at ? cam.position.distanceTo(new THREE.Vector3(at.x * K, at.z * K, at.y * K)) : cam.position.distanceTo(ctl.target);
        return { x: q.x, y: q.y, sx: e.clientX, sy: e.clientY, px: pxAt(dist), shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, mouse: e.pointerType !== 'touch', hit, at, handle, hz, view: '3d' };
      };
      const box = (e) => { const r = el.getBoundingClientRect(); return { x0: Math.min(press.x, e.clientX) - r.left, y0: Math.min(press.y, e.clientY) - r.top, x1: Math.max(press.x, e.clientX) - r.left, y1: Math.max(press.y, e.clientY) - r.top }; };
      // capture: runs before OrbitControls, so it can decide what each press does
      el.addEventListener('pointerdown', (e) => {
        if (!group) return;
        if (HD.tool.modal()) { e.stopPropagation(); e.preventDefault(); if (e.button === 0) HD.tool.confirm(); else HD.tool.abort(); return; } // G / R / S running
        ctl.mouseButtons.LEFT = e.altKey ? MB.ROTATE : NONE; ctl.mouseButtons.MIDDLE = e.ctrlKey || e.metaKey ? MB.DOLLY : MB.ROTATE;
        if (e.button !== 0 || !e.isPrimary || e.altKey) return;
        const p = pack(e); press = { x: e.clientX, y: e.clientY, p, box: false }; if (!p) return;
        const take = (z) => { grab = { z }; e.stopPropagation(); dom.setPointerCapture(e.pointerId); };
        if (p.handle) { if (HD.tool.down(p)) take(p.hz); return; }
        if (picking()) {
          if (!p.ctrl && p.hit && (HD.picked(p.hit) || p.hit.type === 'tpoint') && p.hit.type !== 'roof' && p.hit.type !== 'terrain') { if (HD.tool.down(p)) take(p.at ? p.at.z : HD.level().z); return; }
          if (p.mouse && (S.tool === 'select' || !p.hit || p.hit.type === 'terrain' || p.ctrl)) { press.box = true; e.stopPropagation(); dom.setPointerCapture(e.pointerId); return; } // drag = box, click = select (on release)
          if (p.mouse) ctl.mouseButtons.LEFT = MB.ROTATE; // terrain tool: left-drag on the house still orbits
          return;
        }
        if (HD.tool.down(p)) take(HD.level().z);
      }, true);
      dom.addEventListener('pointermove', (e) => {
        if (HD.tool.modal() || !e.buttons) { const p = pack(e, HD.level().z); if (p) HD.tool.pointer(p); }
        if (grab) { const p = pack(e, grab.z); if (p) HD.tool.move(p); }
        else if (press && press.box) { const b = box(e); Object.assign(mq.style, { left: b.x0 + 'px', top: b.y0 + 'px', width: b.x1 - b.x0 + 'px', height: b.y1 - b.y0 + 'px' }); mq.hidden = Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5; }
        else if (!e.buttons && !picking() && group) { const p = pack(e); if (p) HD.tool.move(p); }
      });
      const end = (e) => {
        const moved = press && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 5;
        if (grab) { grab = null; HD.tool.up(); }
        else if (press && press.box && moved) { // screen-space box: an element counts when all its points are inside and in front of the camera
          mq.hidden = true; const b = box(e), r = dom.getBoundingClientRect(), er = el.getBoundingClientRect(), v = new THREE.Vector3();
          HD.tool.boxSelect((x, y, z) => { v.set(x * K, z * K, y * K).project(cam); const sx = (v.x + 1) / 2 * r.width + r.left - er.left, sy = (1 - v.y) / 2 * r.height + r.top - er.top; return v.z < 1 && sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1; }, press.p.ctrl);
        } else if (press && press.p && !moved) { mq.hidden = true; if (press.p.ctrl && (S.tool === 'select' || (press.p.hit && press.p.hit.type === 'tpoint'))) { if (press.p.hit) HD.toggle(press.p.hit); } else HD.select(S.tool === 'terrain' && press.p.hit && (press.p.hit.level || press.p.hit.type === 'roof') ? null : press.p.hit); } // the Terrain tool leaves the house alone
        press = null;
      };
      dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
      new ResizeObserver(size).observe(el);
      ['change', 'select', 'level', 'tool', 'layers', 'preview', 'modal'].forEach((ev) => HD.on(ev, () => queue(true)));
      HD.on('load', () => { framed = false; size(); }); // a hidden pane is framed when it is first shown
    },
  };
})(window.HD);
