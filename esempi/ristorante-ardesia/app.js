/* =========================================================
   Ardesia – sito dimostrativo (ristorante immaginario)
   Una sola scena 3D dietro la pagina:
   - fuori: la facciata di notte, le lanterne, la porta che si apre;
   - dentro: la sala a lume di candela e il tavolo in ardesia,
     dove arrivano i piatti (scansioni 3D di piatti veri).
   Lo scorrimento della pagina guida la telecamera.
   Resa fotografica: profondità di campo, luci calde, grana.
   ========================================================= */
(function () {
  'use strict';
  var T = window.THREE;
  var $ = function (s) { return document.querySelector(s); };
  var body = document.body, loader = $('#loader'), enterBtn = $('#enter'), bar = $('#loadbar'), note = $('#loadnote');
  var skipBtn = $('#skipintro'), hdr = $('#hdr');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mob = window.matchMedia('(max-width: 820px)').matches;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  function unlock() {
    body.classList.remove('locked'); hdr.classList.add('on'); loader.classList.add('gone'); skipBtn.classList.remove('on');
    loader.setAttribute('aria-hidden', 'true');
  }
  initForm();

  /* --- senza WebGL il sito resta navigabile, senza la scena --- */
  var canvas = $('#world'), renderer;
  try { if (!T || !T.GLTFLoader) throw 0; renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { note.textContent = ''; enterBtn.disabled = false; enterBtn.onclick = unlock; canvas.style.background = 'radial-gradient(80% 70% at 70% 60%,#3a2412,#0d0b09)'; return; }

  var clamp = function (v, a, b) { return Math.min(b === undefined ? 1 : b, Math.max(a === undefined ? 0 : a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var sstep = function (a, b, x) { var t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  var V = function (x, y, z) { return new T.Vector3(x, y, z); };

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mob ? 1.6 : 2));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;

  var scene = new T.Scene();
  scene.fog = new T.FogExp2(0x0b0907, .035);
  var cam = new T.PerspectiveCamera(36, 1, .05, 80);

  /* --- cielo notturno --- */
  (function () {
    var c = document.createElement('canvas'); c.width = 4; c.height = 256; var g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#05070d'); gr.addColorStop(.55, '#0c0d12'); gr.addColorStop(1, '#140e0a');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; scene.background = t;
  })();

  /* --- ambiente per i riflessi (luci calde di sala) --- */
  (function () {
    var es = new T.Scene(); es.background = new T.Color(0x0a0705);
    var warm = new T.MeshBasicMaterial({ color: new T.Color(3, 2.1, 1.3) });
    [[-3, 3, -2], [3, 3.5, 1], [0, 5, 3], [-2, 2, 4]].forEach(function (p) { var m = new T.Mesh(new T.PlaneGeometry(1.6, .9), warm); m.position.set(p[0], p[1], p[2]); m.lookAt(0, 0, 0); es.add(m); });
    var cool = new T.Mesh(new T.PlaneGeometry(4, 1.5), new T.MeshBasicMaterial({ color: new T.Color(.25, .3, .45) })); cool.position.set(0, 6, -4); cool.lookAt(0, 0, 0); es.add(cool);
    try { scene.environment = new T.PMREMGenerator(renderer).fromScene(es, .04).texture; } catch (e) {}
  })();

  /* --- texture disegnate al volo --- */
  function canvasTex(w, h, draw, srgb, rep) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  function noise(g, w, h, n, a, b, alpha) { for (var i = 0; i < n; i++) { var v = a + Math.random() * (b - a); g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + alpha + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); } }
  // sanpietrini bagnati
  var cobbleCol = canvasTex(512, 512, function (g, w, h) {
    g.fillStyle = '#1b1816'; g.fillRect(0, 0, w, h);
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      var ox = (y % 2) * 32, l = 26 + Math.random() * 16;
      g.fillStyle = 'rgb(' + (l + 8) + ',' + (l + 5) + ',' + l + ')';
      g.beginPath(); g.roundRect ? g.roundRect(x * 64 + ox + 3, y * 64 + 3, 58, 58, 12) : g.rect(x * 64 + ox + 3, y * 64 + 3, 58, 58); g.fill();
    }
    noise(g, w, h, 9000, 10, 70, .25);
  }, true, [14, 10]);
  var cobbleRough = canvasTex(512, 512, function (g, w, h) {
    g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h);
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) { var ox = (y % 2) * 32; g.fillStyle = 'rgb(' + (40 + Math.random() * 60 | 0) + ',0,0)'; g.fillStyle = '#' + ['2a2a2a', '383838', '454545', '303030'][Math.random() * 4 | 0]; g.fillRect(x * 64 + ox + 6, y * 64 + 6, 52, 52); }
  }, false, [14, 10]);
  // parquet scuro
  var floorCol = canvasTex(512, 512, function (g, w, h) {
    for (var i = 0; i < 16; i++) { var l = 30 + Math.random() * 18; g.fillStyle = 'rgb(' + (l + 14) + ',' + (l + 4) + ',' + (l - 6) + ')'; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, i * 32, w, 2); g.fillRect((Math.random() * w) | 0, i * 32, 2, 32); }
    for (var k = 0; k < 1400; k++) { g.strokeStyle = 'rgba(0,0,0,' + (.04 + Math.random() * .08) + ')'; var yy = Math.random() * h; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + 3, w * .6, yy - 3, w, yy + 1); g.stroke(); }
  }, true, [5, 8]);
  // ardesia del tavolo
  var slateCol = canvasTex(1024, 512, function (g, w, h) {
    g.fillStyle = '#26282a'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 70; i++) { var y = Math.random() * h; g.fillStyle = 'rgba(' + (Math.random() > .5 ? '58,62,66' : '22,23,25') + ',' + (.04 + Math.random() * .06) + ')'; g.fillRect(0, y, w, 1 + Math.random() * 10); }
    noise(g, w, h, 20000, 20, 80, .18);
  }, true);
  var slateRough = canvasTex(512, 256, function (g, w, h) { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); for (var i = 0; i < 60; i++) { g.fillStyle = 'rgba(40,40,40,' + Math.random() * .4 + ')'; g.fillRect(0, Math.random() * h, w, 2 + Math.random() * 8); } }, false);
  // muri interni
  var plaster = canvasTex(512, 512, function (g, w, h) { g.fillStyle = '#2a1f17'; g.fillRect(0, 0, w, h); noise(g, w, h, 30000, 20, 70, .12); }, true, [6, 2]);
  // alone luminoso (per lanterne, candele, luci sfocate)
  var glowTex = canvasTex(128, 128, function (g, w, h) {
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, false);
  function glow(color, size, strength) {
    var m = new T.SpriteMaterial({ map: glowTex, color: new T.Color(color).multiplyScalar(strength || 2), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
    var s = new T.Sprite(m); s.scale.set(size, size, 1); s.userData.noDepth = true; return s;
  }

  /* --- luci --- */
  var hemi = new T.HemisphereLight(0x51607f, 0x120b06, .35); scene.add(hemi);
  var moon = new T.DirectionalLight(0x8ea4d6, .35); moon.position.set(-6, 10, 12); scene.add(moon);
  var lanterns = [];
  var doorGlow = new T.PointLight(0xffa458, 0, 9, 2); doorGlow.position.set(0, 1.9, -1.4); scene.add(doorGlow);
  var spot = new T.SpotLight(0xffd6a8, 0, 7, .62, .75, 2); spot.position.set(0, 2.55, -6.9); spot.target.position.set(0, .7, -6.95);
  spot.castShadow = true; spot.shadow.mapSize.set(mob ? 1024 : 2048, mob ? 1024 : 2048); spot.shadow.bias = -.0004; spot.shadow.normalBias = .01; spot.shadow.camera.near = .5; spot.shadow.camera.far = 4;
  scene.add(spot, spot.target);
  var candleLight = new T.PointLight(0xff9b4e, 0, 3.2, 2); candleLight.position.set(-.5, 1.05, -7.25); scene.add(candleLight);
  var roomFill = new T.PointLight(0xff8f48, 0, 14, 2); roomFill.position.set(0, 2.8, -10); scene.add(roomFill);

  /* --- fuori: strada --- */
  var street = new T.Mesh(new T.PlaneGeometry(40, 26), new T.MeshStandardMaterial({ map: cobbleCol, roughnessMap: cobbleRough, roughness: .55, metalness: .15, envMapIntensity: .6 }));
  street.rotation.x = -Math.PI / 2; street.position.set(0, 0, 13); street.receiveShadow = true; scene.add(street);
  // marciapiede davanti alla facciata
  var curb = new T.Mesh(new T.BoxGeometry(40, .12, 1.6), new T.MeshStandardMaterial({ color: 0x3a3532, roughness: .7 }));
  curb.position.set(0, .06, .8); scene.add(curb);

  /* --- dentro: sala --- */
  var floor = new T.Mesh(new T.PlaneGeometry(12, 16), new T.MeshStandardMaterial({ map: floorCol, roughness: .5, metalness: 0, envMapIntensity: .5 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, .005, -8); floor.receiveShadow = true; scene.add(floor);
  var room = new T.Mesh(new T.BoxGeometry(12, 4.2, 14.6), new T.MeshStandardMaterial({ map: plaster, roughness: .95, side: T.BackSide, color: 0x6a5446 }));
  room.position.set(0, 2.1, -8.7); scene.add(room);                 // la sala inizia 1,4 m dietro la porta
  // luci sfocate della sala: candele sugli altri tavoli, lampadine, bancone
  var bokeh = new T.Group(); scene.add(bokeh);
  (function () {
    var tables = [[-3.6, -9.5], [3.4, -10.2], [-2.2, -12.5], [2.4, -13.4], [-4.3, -6.2], [4.2, -6.8], [0.8, -14.6], [-0.9, -11.3]];
    tables.forEach(function (p) {
      var g = glow(0xffa24c, .55, 4); g.position.set(p[0], .95, p[1]); bokeh.add(g);
      var g2 = glow(0xff8a3c, 1.6, .5); g2.position.set(p[0], .95, p[1]); bokeh.add(g2);
    });
    // lampadine sparse a diverse distanze e altezze, di colori un po' diversi
    var cols = [0xffc27a, 0xffb060, 0xffd59a, 0xff9e52];
    for (var i = 0; i < 26; i++) { var b = glow(cols[i % 4], .12 + Math.random() * .16, 2.2 + Math.random() * 2); b.position.set(-5.2 + Math.random() * 10.4, 2.4 + Math.random() * 1.5, -8 - Math.random() * 7.5); bokeh.add(b); }
    // applique sulle pareti laterali
    [-5.9, 5.9].forEach(function (x) { for (var z = -4; z > -15; z -= 3.6) { var a = glow(0xffa860, .5, 2.6); a.position.set(x * .98, 2.2, z); bokeh.add(a); var a2 = glow(0xff8a40, 1.8, .45); a2.position.set(x * .97, 2.2, z); bokeh.add(a2); } });
    // bancone con bottiglie in fondo (sagome luminose)
    var shelf = new T.Mesh(new T.PlaneGeometry(5, 1.6), new T.MeshBasicMaterial({ map: canvasTex(512, 160, function (g, w, h) {
      var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a1608'); gr.addColorStop(.5, '#a8571c'); gr.addColorStop(1, '#2a1608'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (var x = 8; x < w; x += 14 + Math.random() * 10) { g.fillStyle = 'rgba(10,6,3,.85)'; var bh = 50 + Math.random() * 40; g.fillRect(x, h * .55 - bh, 9, bh); g.fillRect(x + 3, h * .55 - bh - 14, 3, 14); }
      g.fillStyle = 'rgba(10,6,3,.9)'; g.fillRect(0, h * .55, w, 6);
    }, true), toneMapped: false, color: new T.Color(1.6, 1.4, 1.2) }));
    shelf.position.set(0, 1.9, -15.95); scene.add(shelf);
  })();
  // pulviscolo nel cono di luce del tavolo
  var DN = 160, dustGeo = new T.BufferGeometry(), dustPos = new Float32Array(DN * 3), dustSeed = [];
  for (var di = 0; di < DN; di++) dustSeed.push([Math.random(), Math.random(), Math.random()]);
  dustGeo.setAttribute('position', new T.BufferAttribute(dustPos, 3));
  var dust = new T.Points(dustGeo, new T.PointsMaterial({ map: glowTex, size: .014, color: new T.Color(1.6, 1.3, 1), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, opacity: .55 }));
  dust.userData.noDepth = true; scene.add(dust);

  /* --- tavolo in ardesia --- */
  var TY = .765;                                       // piano del tavolo
  var table = new T.Group(); scene.add(table);
  var top = new T.Mesh(new T.BoxGeometry(1.8, .05, 1.05), new T.MeshStandardMaterial({ map: slateCol, roughnessMap: slateRough, roughness: .85, metalness: 0, envMapIntensity: .25, color: 0x45484c }));
  top.position.set(0, TY - .025, -7); top.castShadow = top.receiveShadow = true; table.add(top);
  [[-.8, -.45], [.8, -.45], [-.8, .45], [.8, .45]].forEach(function (p) { var l = new T.Mesh(new T.BoxGeometry(.05, TY - .05, .05), new T.MeshStandardMaterial({ color: 0x050505, roughness: .6, metalness: 0, envMapIntensity: .2 })); l.position.set(p[0], (TY - .05) / 2, -7 + p[1]); table.add(l); });
  // lampada a sospensione sopra il tavolo
  var shade = new T.Mesh(new T.ConeGeometry(.26, .22, 48, 1, true), new T.MeshStandardMaterial({ color: 0x1a1612, roughness: .35, metalness: .7, side: T.DoubleSide }));
  shade.position.set(0, 2.62, -6.9); scene.add(shade);
  var bulb = new T.Mesh(new T.SphereGeometry(.045, 20, 12), new T.MeshBasicMaterial({ color: new T.Color(4, 3, 2), toneMapped: false })); bulb.position.set(0, 2.55, -6.9); scene.add(bulb);
  var cord = new T.Mesh(new T.CylinderGeometry(.004, .004, 1.6), new T.MeshBasicMaterial({ color: 0x080808 })); cord.position.set(0, 3.5, -6.9); scene.add(cord);

  /* --- utilità per i modelli --- */
  var loaderGL = new T.GLTFLoader();
  function prepScene(root) {                           // geometria semplice + normali + materiali coerenti
    root.updateMatrixWorld(true);
    root.traverse(function (m) {
      if (!m.isMesh) return;
      var g0 = m.geometry, g = new T.BufferGeometry();
      ['position', 'normal', 'uv'].forEach(function (a) {
        var at = g0.attributes[a]; if (!at) return; var n = at.count, s = at.itemSize, arr = new Float32Array(n * s);
        for (var i = 0; i < n; i++) { arr[i * s] = at.getX(i); if (s > 1) arr[i * s + 1] = at.getY(i); if (s > 2) arr[i * s + 2] = at.getZ(i); }
        g.setAttribute(a, new T.BufferAttribute(arr, s));
      });
      if (g0.index) g.setIndex(new T.BufferAttribute(g0.index.array.slice(), 1));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (g.attributes.uv) g.setAttribute('uv2', g.attributes.uv);
      m.geometry = g;
      var mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach(function (mt) {
        mt.flatShading = false; mt.vertexTangents = false; mt.envMapIntensity = .55;
        if (mt.map) mt.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        mt.needsUpdate = true;
      });
      m.castShadow = m.receiveShadow = true;
    });
    return root;
  }
  function fit(root, size, axis) {                     // porta il modello alla misura voluta (metri), appoggiato a y=0
    var b = new T.Box3().setFromObject(root), s = b.getSize(V()), k = size / (axis === 'y' ? s.y : Math.max(s.x, s.z));
    root.scale.multiplyScalar(k); root.updateMatrixWorld(true);
    b.setFromObject(root); var c = b.getCenter(V());
    root.position.x -= c.x; root.position.z -= c.z; root.position.y -= b.min.y;
    var w = new T.Group(); w.add(root); return w;
  }
  var SIZES = { porta: 2974, muro: 2174, lanterna: 207, candele: 749, candeliere: 241, posate: 82, basilico: 988, pane: 276, pizza: 1958, polpo: 1729, burrata: 995, spaghetti: 540, lasagna: 828 };
  var got = {}, total = 0; Object.keys(SIZES).forEach(function (k) { total += SIZES[k]; });
  function progress() { var s = 0; Object.keys(got).forEach(function (k) { s += got[k]; }); bar.style.transform = 'scaleX(' + Math.min(1, s / total) + ')'; }
  function load(n) {
    return new Promise(function (res, rej) {
      loaderGL.load('3d/' + n + '.glb', function (g) { got[n] = SIZES[n]; progress(); res(prepScene(g.scene)); },
        function (e) { if (e.total) { got[n] = SIZES[n] * e.loaded / e.total; progress(); } }, rej);
    });
  }

  /* --- facciata: muro di mattoni con il vano della porta --- */
  var DOOR_W = 3.6, DOOR_H = 2.83, doorL = null, doorR = null, glassMats = [], lampGlows = [];
  function buildFacade(muro, porta, lanterna) {
    // porta
    var door = fit(porta, DOOR_H, 'y'); scene.add(door);
    var db = new T.Box3().setFromObject(door); DOOR_W = db.getSize(V()).x;
    door.position.z += -(db.min.z + db.max.z) / 2;               // centrata sul filo del muro (z = 0)
    door.updateMatrixWorld(true);
    door.traverse(function (o) {
      if (o.isMesh && o.material && /Glass/i.test(o.material.name)) {
        var gm = new T.MeshStandardMaterial({ color: 0x2a1a10, roughness: .05, metalness: .2, transparent: true, opacity: .28, emissive: new T.Color(0xff9a4a), emissiveIntensity: .18, envMapIntensity: 1.2, depthWrite: false });
        o.material = gm; o.castShadow = false; glassMats.push(gm);
      }
      if (/EntranceDoorLeft$/.test(o.name)) doorL = o;
      if (/EntranceDoorRight$/.test(o.name)) doorR = o;
    });
    // le ante ruotano sui cardini (bordo esterno)
    [doorL, doorR].forEach(function (leaf, i) {
      if (!leaf) return;
      var parent = leaf.parent, b = new T.Box3().setFromObject(leaf), hinge = V(i === 0 ? b.min.x : b.max.x, 0, (b.min.z + b.max.z) / 2);
      var piv = new T.Group(); scene.add(piv); piv.position.copy(hinge);
      piv.updateMatrixWorld(true); piv.attach(leaf);
      if (i === 0) doorL = piv; else doorR = piv;
    });
    // muro: tre pezzi (sinistra, destra, sopra) per lasciare libero il vano della porta
    var wall = fit(muro, 7.2, 'y');
    // la scansione è leggermente ruotata: la raddrizzo e porto la faccia dei mattoni sul filo z = 0
    function upper() {
      wall.updateMatrixWorld(true); var pts = [], v = V();
      wall.traverse(function (o) { if (!o.isMesh) return; var pa = o.geometry.attributes.position; for (var i = 0; i < pa.count; i += 5) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); if (v.y > 1.6) pts.push([v.x, v.z]); } });
      return pts;
    }
    var pts = upper(), n = pts.length, sx = 0, sz = 0, sxx = 0, sxz = 0;
    pts.forEach(function (p) { sx += p[0]; sz += p[1]; sxx += p[0] * p[0]; sxz += p[0] * p[1]; });
    var slope = (n * sxz - sx * sz) / Math.max(1e-9, n * sxx - sx * sx);
    wall.rotation.y = Math.atan(slope);
    pts = upper().map(function (p) { return p[1]; }).sort(function (a, b) { return a - b; });
    wall.position.z += -pts[Math.floor(pts.length * .97)] - .02;          // quasi tutti i mattoni dietro il filo della porta
    wall.position.y -= .25;                                       // la base d'erba finisce sotto il marciapiede
    var a = DOOR_W / 2 - .1, h = DOOR_H - .08;
    var planes = [[new T.Plane(V(-1, 0, 0), -a)], [new T.Plane(V(1, 0, 0), -a)], [new T.Plane(V(0, 1, 0), -h)]];
    planes.forEach(function (pl, i) {
      var w = i === 0 ? wall : wall.clone(true);
      w.traverse(function (o) { if (o.isMesh) { o.material = o.material.clone(); o.material.clippingPlanes = pl; o.material.clipShadows = true; o.material.side = T.DoubleSide; o.castShadow = false; } });
      scene.add(w);
    });
    // ingresso: un breve vestibolo tra la porta e la sala (nascosto dalla cornice della porta)
    var vest = new T.Mesh(new T.BoxGeometry(DOOR_W - .3, DOOR_H - .05, 1.5), new T.MeshStandardMaterial({ map: plaster, roughness: .95, side: T.BackSide, color: 0x5a4538 }));
    vest.position.set(0, (DOOR_H - .05) / 2, -.72); scene.add(vest);
    // insegna
    var sign = new T.Mesh(new T.PlaneGeometry(2.4, .5), new T.MeshStandardMaterial({ map: signTex(), emissiveMap: signTex(true), emissive: new T.Color(1, .8, .55), emissiveIntensity: 1.1, roughness: .5, metalness: .3 }));
    sign.position.set(0, DOOR_H + .55, .09); scene.add(sign);
    // lanterne
    [-1, 1].forEach(function (sx) {
      var l = fit(lanterna.clone(true), .62, 'y');
      l.position.set(sx * (DOOR_W / 2 + .55), 1.95, .02); l.rotation.y = sx < 0 ? 0 : 0; scene.add(l);
      var lb = new T.Box3().setFromObject(l), lc = lb.getCenter(V());
      var g = glow(0xffb468, .9, 3); g.position.copy(lc); g.position.z += .08; scene.add(g); lampGlows.push(g);
      var pl = new T.PointLight(0xffa860, 2.2, 7, 2); pl.position.copy(lc); pl.position.z += .35; scene.add(pl); lanterns.push(pl);
    });
  }
  function signTex(em) {
    return canvasTex(1024, 213, function (g, w, h) {
      g.fillStyle = em ? '#000' : '#151618'; g.fillRect(0, 0, w, h);
      if (!em) { noise(g, w, h, 6000, 20, 60, .2); g.strokeStyle = '#8a6c3c'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); }
      g.fillStyle = em ? '#c89a58' : '#d8b27a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '500 128px Cormorant, Georgia, serif'; g.fillText('A R D E S I A', w / 2, h * .46);
      g.font = '600 26px Manrope, sans-serif'; g.fillStyle = em ? '#6b5230' : '#bfa27a'; g.fillText('CUCINA DI MARE E DI FUOCO', w / 2, h * .82);
    }, !em);
  }

  /* --- tavola apparecchiata --- */
  var flames = [], DISH = V(0, TY, -6.82);
  function buildTable(candele, candeliere, basilico, pane, posate) {
    var c = fit(candele, .3, 'y'); c.position.set(-.52, TY, -7.28); c.rotation.y = .4; scene.add(c);
    c.traverse(function (o) {
      if (o.isMesh && /Fire/i.test(o.material.name)) {
        o.material = new T.MeshBasicMaterial({ map: o.material.map, color: new T.Color(3.2, 2.2, 1.2), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
        o.castShadow = false; o.userData.noDepth = true; flames.push(o);
      }
    });
    c.updateMatrixWorld(true);
    flames.forEach(function (f) { var p = new T.Box3().setFromObject(f).getCenter(V()); var g = glow(0xffa04a, .22, 3); g.position.copy(p); scene.add(g); f.userData.glow = g; });
    var ch = fit(candeliere, .26, 'y'); ch.position.set(.62, TY, -7.32); scene.add(ch);
    ch.traverse(function (o) { if (o.isMesh && o.material.emissive && /flame|fire|35/i.test(o.material.name)) { o.material.emissive.setRGB(1, .6, .25); o.material.emissiveIntensity = 2; } });
    var chTop = new T.Box3().setFromObject(ch).max.y; var g2 = glow(0xffa04a, .2, 3); g2.position.set(.62, chTop - .015, -7.32); scene.add(g2); flames.push({ isGlowOnly: true, userData: { glow: g2 } });
    var b = fit(basilico, .3, 'y'); b.position.set(.34, TY, -7.36); scene.add(b);
    var p = fit(pane, .22, 'x'); p.position.set(-.5, TY, -6.78); p.rotation.y = .7; scene.add(p);
    // posate: forchetta a sinistra, coltello a destra del piatto
    var pieces = {};
    posate.traverse(function (o) { if (o.isMesh) pieces[o.material.name] = o; });
    var steel = new T.MeshStandardMaterial({ color: 0xd9d6d0, metalness: 1, roughness: .22, envMapIntensity: 1.4 });
    [['fork1_mat', -.25], ['knife1_mat', .25]].forEach(function (d) {
      var src = pieces[d[0]] || pieces[Object.keys(pieces)[0]]; if (!src) return;
      var m = new T.Mesh(src.geometry.clone().applyMatrix4(src.matrixWorld), steel); m.castShadow = m.receiveShadow = true;
      var gg = new T.Group(); gg.add(m);
      var bb = new T.Box3().setFromObject(gg), s = bb.getSize(V());
      // sdraiata, lunga lungo z
      if (s.x > s.z) gg.rotation.y = Math.PI / 2;
      var w = fit(gg, .21, 'x'); w.position.set(d[1], TY + .001, DISH.z + .02); scene.add(w);
    });
  }

  /* --- piatti firma --- */
  var dishes = [], dishNames = ['pizza', 'polpo', 'burrata', 'spaghetti', 'lasagna'], dishSize = [.33, .3, .32, .31, .13];
  function plateFor() {                                   // piatto bianco per la lasagna
    var pts = [V(0, 0, 0), V(.09, 0, 0), V(.1, .006, 0), V(.115, .012, 0), V(.135, .022, 0), V(.142, .026, 0), V(.14, .03, 0), V(.12, .02, 0), V(.1, .013, 0), V(0, .012, 0)].map(function (v) { return new T.Vector2(v.x, v.y); });
    var m = new T.Mesh(new T.LatheGeometry(pts, 96), new T.MeshPhysicalMaterial({ color: 0xf4f1ea, roughness: .18, clearcoat: .8, clearcoatRoughness: .1 }));
    m.castShadow = m.receiveShadow = true; return m;
  }
  function addDish(i, model) {
    var g = fit(model, dishSize[i], i === 4 ? 'x' : 'x');
    var holder = new T.Group(), spin = new T.Group();
    if (i === 4) { var pl = plateFor(); spin.add(pl); g.position.y += .012; }
    spin.add(g); holder.add(spin); holder.position.copy(DISH); holder.visible = false; scene.add(holder);
    dishes[i] = { holder: holder, spin: spin };
  }

  /* --- resa fotografica --- */
  var post = null, postOn = true, slow = 0, frames = 0;
  var DOF = { focus: 8, aper: .2 };
  (function () {
    var gl2 = renderer.capabilities.isWebGL2;
    var o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: gl2 ? T.HalfFloatType : T.UnsignedByteType };
    var col = gl2 && T.WebGLMultisampleRenderTarget ? new T.WebGLMultisampleRenderTarget(2, 2, o) : new T.WebGLRenderTarget(2, 2, o);
    if (col.samples !== undefined) col.samples = mob ? 2 : 4;
    var dep = new T.WebGLRenderTarget(2, 2, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    var S = mob ? 16 : 26;
    var quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: { tCol: { value: col.texture }, tDep: { value: dep.texture }, res: { value: new T.Vector2(1, 1) }, focus: { value: 8 }, aper: { value: .3 }, maxB: { value: 10 }, near: { value: .05 }, far: { value: 80 }, time: { value: 0 }, fade: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: [
        '#include <packing>',
        'uniform sampler2D tCol; uniform sampler2D tDep; uniform vec2 res; uniform float focus, aper, maxB, near, far, time, fade;',
        'varying vec2 vUv;',
        'float dist(vec2 uv){ return -perspectiveDepthToViewZ(unpackRGBAToDepth(texture2D(tDep, uv)), near, far); }',
        'float coc(float z){ return clamp(abs(z - focus) / z * aper * 6.0, 0.0, 1.0); }',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }',
        'void main(){',
        '  float c0 = coc(dist(vUv)); vec4 acc = texture2D(tCol, vUv); float wsum = 1.0; float R = c0 * maxB;',
        '  if (R > .5) { for (int i = 0; i < ' + S + '; i++) {',
        '    float fi = float(i) + .5, r = sqrt(fi / ' + S + '.0) * R, a = fi * 2.39996; vec2 uv = vUv + vec2(cos(a), sin(a)) * r / res;',
        '    float cs = coc(dist(uv)) * maxB; float w = smoothstep(r - 1.0, r + 1.0, max(cs, c0 * .5) + 1.0);',
        '    acc += texture2D(tCol, uv) * w; wsum += w; } }',
        '  vec3 col = acc.rgb / wsum;',
        '  col *= vec3(1.05, 1.0, .92);',
        '  col = LinearTosRGB(vec4(col, 1.)).rgb;',
        '  col = mix(col, col * col * (3. - 2. * col), .2);',
        '  vec2 q = vUv - .5; col *= mix(.62, 1., smoothstep(.95, .2, length(q * vec2(1.15, 1.))));',
        '  col += (hash(vUv * res) - .5) * .03;',
        '  gl_FragColor = vec4(clamp(col, 0., 1.) * (1. - fade), 1.);',
        '}'].join('\n'),
      depthTest: false, depthWrite: false
    }));
    quad.frustumCulled = false; var qs = new T.Scene(); qs.add(quad); var qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var depthCache = new Map(), noDepth = [];
    function depthMatFor(m) {
      var k = m.uuid, d = depthCache.get(k);
      if (!d) { d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide, clippingPlanes: m.clippingPlanes || null }); depthCache.set(k, d); }
      return d;
    }
    post = {
      quad: quad,
      size: function () {
        var v = renderer.getDrawingBufferSize(new T.Vector2());
        col.setSize(v.x, v.y); var dq = mob ? 1 : 0; dep.setSize(Math.max(2, v.x >> dq), Math.max(2, v.y >> dq));
        quad.material.uniforms.res.value.copy(v); quad.material.uniforms.maxB.value = Math.round(v.y / (mob ? 90 : 80));
      },
      draw: function (time) {
        var u = quad.material.uniforms; u.focus.value = DOF.focus; u.aper.value = DOF.aper; u.near.value = cam.near; u.far.value = cam.far; u.time.value = time % 10;
        renderer.setRenderTarget(col); renderer.clear(); renderer.render(scene, cam);
        // profondità: materiali sostituiti uno per uno (per rispettare i tagli del muro)
        renderer.shadowMap.autoUpdate = false;
        var swapped = []; noDepth.length = 0;
        scene.traverseVisible(function (o) {
          if (o.userData.noDepth || o.isSprite || o.isPoints || (o.material && o.material.transparent && o.material.blending === T.AdditiveBlending)) { noDepth.push(o); return; }
          if (o.isMesh) { swapped.push(o, o.material); o.material = depthMatFor(o.material); }
        });
        noDepth.forEach(function (o) { o.visible = false; });
        var bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null;
        renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(dep); renderer.clear(); renderer.render(scene, cam);
        scene.background = bg; scene.fog = fog; renderer.setClearColor(0x000000, 1);
        for (var i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
        noDepth.forEach(function (o) { o.visible = true; });
        renderer.shadowMap.autoUpdate = true;
        renderer.setRenderTarget(null); renderer.render(qs, qc);
      }
    };
  })();
  var fadeIn = 1;                                          // nero iniziale che si apre
  function draw(time) {
    var t0 = performance.now();
    if (post && postOn) { post.quad.material.uniforms.fade.value = fadeIn; post.draw(time); }
    else renderer.render(scene, cam);
    if (postOn && built && ++frames > 30) { if (performance.now() - t0 > 34) slow++; else slow = Math.max(0, slow - .5); if (slow > 30) postOn = false; }
  }

  function resize() {
    var w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.fov = w / h < .8 ? 52 : w / h < 1.2 ? 44 : 36; cam.updateProjectionMatrix(); if (post) post.size(); measure();
  }

  /* --- percorso della telecamera --- */
  // [posizione, punto guardato, apertura del diaframma]
  var port = function () { return innerWidth / innerHeight < .9; };
  var K = {
    street0: [V(0, 1.75, 12), V(0, 1.75, 0), .05],
    street1: [V(0, 1.62, 3.6), V(0, 1.55, 0), .08],
    through: [V(0, 1.6, -1.2), V(0, 1.25, -6), .15],
    table: function () { return port() ? [V(.35, 1.75, -4.95), V(0, .8, -7.05), .3] : [V(.95, 1.5, -5.25), V(-.35, .92, -7.0), .32]; },
    dish: function () { return port() ? [V(0, 1.32, -6.08), V(0, .66, -6.9), .55] : [V(.06, 1.16, -6.22), V(-.13, .8, -6.86), .6]; },
    sala: function () { return port() ? [V(-1.2, 2.0, -3.9), V(.2, 1.2, -8.6), .35] : [V(-1.75, 1.95, -4.2), V(.65, 1.05, -8.4), .35]; },
    prenota: function () { return port() ? [V(-.2, 1.08, -6.2), V(-.5, .92, -7.25), .7] : [V(-.05, 1.02, -6.35), V(-.62, .95, -7.25), .75]; }
  };
  var get = function (k) { return typeof K[k] === 'function' ? K[k]() : K[k]; };
  var introPath = null;
  function buildIntro() {
    var tb = get('table');
    introPath = {
      pos: new T.CatmullRomCurve3([K.street0[0], V(0, 1.68, 7), K.street1[0], V(0, 1.6, 1.2), K.through[0], V(.5, 1.55, -3.6), tb[0]], false, 'centripetal'),
      look: new T.CatmullRomCurve3([K.street0[1], V(0, 1.65, 0), K.street1[1], V(0, 1.45, -3), K.through[1], V(-.1, 1.1, -6.6), tb[1]], false, 'centripetal')
    };
  }

  /* --- scorrimento: dove siamo nella pagina --- */
  var A = { piatti0: 1, piatti1: 2, sala: 3, prenota: 4 };
  function measure() {
    var y = function (id) { var el = document.getElementById(id); return el.getBoundingClientRect().top + scrollY; };
    A.piatti0 = y('piatti'); A.piatti1 = A.piatti0 + document.getElementById('piatti').offsetHeight - innerHeight;
    A.sala = y('sala'); A.prenota = Math.min(y('prenota'), document.documentElement.scrollHeight - innerHeight);
  }
  var cards = Array.prototype.slice.call(document.querySelectorAll('.dish')), dots = Array.prototype.slice.call(document.querySelectorAll('.dish-dots i'));
  var curDish = -1;

  /* --- trascinare per ruotare il piatto --- */
  var drag = 0, dragV = 0, dragging = false, lastX = 0;
  canvas.style.touchAction = 'pan-y';
  addEventListener('pointerdown', function (e) { if (e.target === canvas || e.target.closest('#piatti')) { dragging = true; lastX = e.clientX; } }, { passive: true });
  addEventListener('pointermove', function (e) { if (dragging) { var dx = e.clientX - lastX; lastX = e.clientX; dragV = dx * .012; drag += dragV; } mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
  addEventListener('pointerup', function () { dragging = false; }, { passive: true });
  addEventListener('pointercancel', function () { dragging = false; }, { passive: true });
  var mx = 0, my = 0, smx = 0, smy = 0;

  /* --- avvio --- */
  var built = false, intro = 0, introOn = false, introStart = 0, INTRO_MS = reduce ? 1 : 7600, sy = 0;
  var pos = V(), look = V(), aper = .05;
  resize(); addEventListener('resize', resize); addEventListener('load', measure);
  scrollTo(0, 0);
  cam.position.copy(K.street0[0]); cam.lookAt(K.street0[1]);

  Promise.all(['porta', 'muro', 'lanterna', 'candele', 'candeliere', 'basilico', 'pane', 'posate'].map(load)).then(function (r) {
    var go = function () {
      buildFacade(r[1], r[0], r[2]);
      buildTable(r[3], r[4], r[5], r[6], r[7]);
      buildIntro(); built = true;
      note.textContent = ''; enterBtn.disabled = false; loader.style.background = 'radial-gradient(70% 60% at 50% 55%,rgba(13,11,9,.1),rgba(13,11,9,.75) 80%)';
      skipBtn.classList.add('on');
      if (reduce) startIntro();
    };
    (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 64px Cormorant'), document.fonts.load('600 20px Manrope')]).catch(function () {}) : Promise.resolve()).then(go);
    // i piatti arrivano dopo, senza bloccare l'ingresso
    dishNames.forEach(function (n, i) { load(n).then(function (m) { addDish(i, m); }).catch(function (e) { console.warn(n, e); }); });
  }).catch(function (e) {
    console.warn('3D', e); note.textContent = 'Non riesco a caricare la scena 3D: il sito funziona lo stesso.'; enterBtn.disabled = false; enterBtn.onclick = unlock; skipBtn.classList.add('on');
  });

  var dbg = /[?&]t=([0-9.]+)/.exec(location.search), dbgT = dbg ? +dbg[1] : -1;
  function startIntro() { if (introOn || intro >= 1) return; introOn = true; introStart = performance.now(); loader.classList.add('gone'); enterBtn.blur(); }
  enterBtn.addEventListener('click', function () { if (built) startIntro(); });
  skipBtn.addEventListener('click', function () { if (!built) { unlock(); return; } introOn = true; introStart = performance.now() - INTRO_MS; });
  addEventListener('wheel', function () { if (built && !introOn && !loader.classList.contains('gone')) startIntro(); }, { passive: true });

  /* --- ogni fotogramma --- */
  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(.05, (now - last) / 1000), time = now / 1000; last = now;
    fadeIn = Math.max(0, fadeIn - dt * .7);
    smx += (mx - smx) * Math.min(1, dt * 3); smy += (my - smy) * Math.min(1, dt * 3);

    // ingresso
    if (introOn && intro < 1) { intro = clamp((now - introStart) / INTRO_MS); if (dbgT >= 0) intro = Math.min(dbgT, intro); if (intro >= 1) unlock(); }
    var ie = ease(intro);
    // porte: si aprono a metà ingresso
    var open = sstep(.26, .52, intro);
    if (doorL) doorL.rotation.y = open * 1.75;
    if (doorR) doorR.rotation.y = -open * 1.75;
    doorGlow.intensity = 1.2 + open * 7;
    glassMats.forEach(function (m) { m.emissiveIntensity = .18 + open * .1; });
    var inside = sstep(.45, .9, intro);
    spot.intensity = lerp(2.5, 9, inside); candleLight.intensity = lerp(.4, 1.6, inside); roomFill.intensity = lerp(.6, 2.2, inside);
    lanterns.forEach(function (l, i) { l.intensity = 2.2 * (1 - inside * .7) * (1 + Math.sin(time * 9 + i * 2) * .04); });

    // scorrimento (dopo l'ingresso)
    sy += (scrollY - sy) * (reduce ? 1 : Math.min(1, dt * 7));
    var cur;
    if (!built || intro < 1) {
      if (!introPath) { cur = [K.street0[0].clone().add(V(Math.sin(time * .3) * .1, Math.sin(time * .5) * .03, 0)), K.street0[1], .05]; }
      else { cur = [introPath.pos.getPoint(ie), introPath.look.getPoint(ie), lerp(.05, get('table')[2], sstep(.6, 1, intro))]; }
    } else {
      var a = get('table'), b = get('dish'), c = get('sala'), d = get('prenota'), t;
      if (sy < A.piatti0) { t = ease(clamp(sy / Math.max(1, A.piatti0))); cur = mix(a, b, t); }
      else if (sy < A.piatti1) { cur = b.slice(); }
      else if (sy < A.sala) { t = ease(clamp((sy - A.piatti1) / Math.max(1, A.sala - A.piatti1))); cur = mix(b, c, t); }
      else { t = ease(clamp((sy - A.sala) / Math.max(1, A.prenota - A.sala))); cur = mix(c, d, t); }
    }
    pos.lerp(cur[0], intro < 1 ? 1 : Math.min(1, dt * 5)); look.lerp(cur[1], intro < 1 ? 1 : Math.min(1, dt * 5)); aper = lerp(aper, cur[2], Math.min(1, dt * 4));
    cam.position.copy(pos).add(V(smx * .12, -smy * .06, 0).multiplyScalar(intro < 1 ? .3 : 1));
    if (!reduce) cam.position.y += Math.sin(time * .6) * .006;
    cam.lookAt(look);
    DOF.focus = cam.position.distanceTo(look); DOF.aper = aper;

    // piatti: uno alla volta, scorrono sul tavolo come portati da un cameriere
    var dp = clamp((sy - A.piatti0) / Math.max(1, A.piatti1 - A.piatti0)) * 4, k = Math.floor(dp), f = dp - k;
    dp = k + sstep(.32, .68, f);
    var active = Math.round(dp);
    if (active !== curDish) { curDish = active; cards.forEach(function (c, i) { c.classList.toggle('on', i === active); }); dots.forEach(function (d, i) { d.classList.toggle('on', i === active); }); drag = 0; }
    if (!dragging) { dragV *= .94; drag += dragV; }
    dishes.forEach(function (ds, i) {
      if (!ds) return; var dd = dp - i;
      ds.holder.visible = built && intro > .7 && Math.abs(dd) < 1;
      if (!ds.holder.visible) return;
      ds.holder.position.set(DISH.x - dd * 1.05, DISH.y + Math.sin(Math.abs(dd) * Math.PI) * .06, DISH.z - Math.abs(dd) * .15);
      ds.spin.rotation.y = time * .12 + dd * 1.4 + (i === active ? drag : 0);
      ds.holder.rotation.z = dd * .05;
    });

    // candele e lanterne che tremolano
    var fl = 1 + (Math.sin(time * 13) * .5 + Math.sin(time * 7.3) * .3 + Math.sin(time * 23.1) * .2) * .08;
    candleLight.intensity *= fl;
    flames.forEach(function (o, i) { var s = 1 + Math.sin(time * 11 + i * 1.7) * .07; if (!o.isGlowOnly) o.scale.set(1, s, 1); o.userData.glow.material.opacity = .8 + Math.sin(time * 9 + i) * .15; });
    lampGlows.forEach(function (g, i) { g.material.opacity = .9 + Math.sin(time * 8 + i * 3) * .06; });
    // pulviscolo nel cono di luce
    for (var j = 0; j < DN; j++) { var q = dustSeed[j], yy = (q[1] + time * .012 * (.5 + q[2])) % 1; var rr = .05 + yy * .55 * Math.sqrt(q[0]); dustPos[j * 3] = Math.cos(q[0] * 40 + time * .05) * rr; dustPos[j * 3 + 1] = 2.5 - yy * 1.6; dustPos[j * 3 + 2] = -6.9 + Math.sin(q[2] * 40 + time * .04) * rr; }
    dustGeo.attributes.position.needsUpdate = true;

    draw(time);
  }
  function mix(a, b, t) { return [a[0].clone().lerp(b[0], t), a[1].clone().lerp(b[1], t), lerp(a[2], b[2], t)]; }
  requestAnimationFrame(frame);

  /* --- modulo di prenotazione (dimostrativo: non invia dati) --- */
  function initForm() {
    var f = document.getElementById('book'); if (!f) return;
    var err = document.getElementById('err'), d = f.elements.data;
    var today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset()); d.min = today.toISOString().slice(0, 10);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = '';
      if (f.elements.sito.value) return;                         // campo trappola: lo compilano solo i bot
      var nome = f.elements.nome.value.trim(), tel = f.elements.tel.value.replace(/\s+/g, '');
      if (nome.length < 2) { err.textContent = 'Scrivi il tuo nome.'; f.elements.nome.focus(); return; }
      if (!/^\+?[0-9]{6,15}$/.test(tel)) { err.textContent = 'Controlla il numero di telefono.'; f.elements.tel.focus(); return; }
      if (!d.value || d.value < d.min) { err.textContent = 'Scegli un giorno da oggi in poi.'; d.focus(); return; }
      if (!f.elements.ora.value) { err.textContent = "Scegli l'ora."; f.elements.ora.focus(); return; }
      if (!f.elements.persone.value) { err.textContent = 'Quante persone?'; f.elements.persone.focus(); return; }
      var ok = document.createElement('p'); ok.className = 'ok'; ok.setAttribute('role', 'status');
      ok.textContent = 'Grazie, ' + nome.slice(0, 60) + '! Richiesta per ' + f.elements.persone.value + ' persone il ' + d.value.split('-').reverse().join('/') + ' alle ' + f.elements.ora.value + '. (Sito dimostrativo: nessun dato è stato inviato.)';
      f.replaceChildren(ok);
    });
  }
})();
