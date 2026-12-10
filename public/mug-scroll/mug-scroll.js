/*
 * mug-scroll.js
 * A 3D coffee mug that sits in one box, then spins and travels to a second box as the page scrolls.
 *
 * Needs: three.js r128 loaded before this file (vendor/three.min.js), and two elements on the page:
 *   <div data-mug="from"></div>   where the mug starts
 *   <div data-mug="to"></div>     where it lands
 *
 * Optional: set window.MUG_SCROLL_CONFIG = { ... } before this script to override any value in CONFIG.
 * After load, window.MugScroll offers setLogo(url), setText(text) and config.
 */
(function () {
  'use strict';

  var CONFIG = {
    spins: 1.5,          // turns during the trip. Keep it at x.5 so the handle swaps sides.
    lean: 0.30,          // radians of lean into the direction of travel
    lift: 0.14,          // how much bigger the mug gets mid-flight (0.14 = 14%)
    smoothing: 0.09,     // 1 = glued to the scrollbar, lower = more glide
    size: 0.60,          // mug height as a share of the anchor box (its smaller side)
    mugColor: '#f5f3ee', // glaze colour
    coffeeColor: '#24120a',
    logoSrc: '',         // image printed on the mug, e.g. '/mug-scroll/logo.svg'. Transparent PNG or SVG works best.
    logoText: 'CGI',     // printed when logoSrc is empty or fails to load
    logoColor: '#C81F2B',
    logoFont: '"Arial Black", "Helvetica Neue", Arial, sans-serif',
    canvasId: 'mug-canvas',
    fromSelector: '[data-mug="from"]',
    toSelector: '[data-mug="to"]'
  };
  var overrides = window.MUG_SCROLL_CONFIG || {};
  Object.keys(overrides).forEach(function (k) { CONFIG[k] = overrides[k]; });

  function start() {
    var THREE = window.THREE;
    var from = document.querySelector(CONFIG.fromSelector);
    var to = document.querySelector(CONFIG.toSelector);
    if (!THREE || !from || !to) return;

    var canvas = document.getElementById(CONFIG.canvasId);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = CONFIG.canvasId;
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
    }

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    } catch (err) { canvas.remove(); return; }   // no WebGL: the page simply shows without the mug
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.LinearToneMapping;   // keeps the logo colours close to the file
    renderer.toneMappingExposure = 0.8;

    var CAM_Z = 17, FOV = 20, H = 2.2;
    var WORLD_H = 2 * CAM_Z * Math.tan(FOV * Math.PI / 360);
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
    camera.position.z = CAM_Z;

    /* ---- Lighting: a small studio the glaze can reflect ---- */
    (function () {
      var studio = new THREE.Scene();
      studio.add(new THREE.Mesh(
        new THREE.BoxGeometry(10, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x9aa1ab, side: THREE.BackSide })
      ));
      function softbox(w, h, x, y, z, power) {
        var m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide })
        );
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        studio.add(m);
      }
      softbox(6, 6, 0, 4.9, 0, 7);      // ceiling
      softbox(3, 6, -4.9, 1, 2, 5);     // window, left
      softbox(2, 4, 4.9, 0, 3, 2);      // fill, right
      softbox(7, 3, 0, 0.5, 4.9, 1.6);  // behind the camera
      var pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(studio, 0.03).texture;
      pmrem.dispose();
    })();
    var key = new THREE.DirectionalLight(0xffffff, 0.55);
    key.position.set(-4, 6, 8);
    scene.add(key);

    /* ---- The mug ---- */
    var ceramic = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(CONFIG.mugColor), roughness: 0.26, metalness: 0,
      clearcoat: 0.7, clearcoatRoughness: 0.12, side: THREE.DoubleSide
    });

    var rig = new THREE.Group();   // screen position and size
    var tilt = new THREE.Group();  // lean
    var mug = new THREE.Group();   // spin around its own axis
    scene.add(rig); rig.add(tilt); tilt.add(mug);

    // Profile of the wall: from the centre of the base, up the outside, over the lip, down the inside.
    var profile = [
      [0, 0], [0.6, 0], [0.88, 0], [0.94, 0.012], [0.98, 0.045], [1, 0.1], [1, 0.3], [1, 1.1], [1, 2.0],
      [1, 2.12], [0.99, 2.17], [0.97, 2.195], [0.95, 2.2], [0.93, 2.195], [0.91, 2.17], [0.9, 2.12],
      [0.9, 2.0], [0.9, 1.1], [0.9, 0.32], [0.885, 0.22], [0.84, 0.16], [0.7, 0.13], [0, 0.12]
    ].map(function (p) { return new THREE.Vector2(p[0], p[1] - H / 2); });
    mug.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 96), ceramic));

    var handlePath = new THREE.CatmullRomCurve3([
      [0.97, 1.78], [1.32, 1.85], [1.64, 1.68], [1.76, 1.3], [1.68, 0.9], [1.42, 0.62], [0.97, 0.5]
    ].map(function (p) { return new THREE.Vector3(p[0], p[1] - H / 2, 0); }));
    mug.add(new THREE.Mesh(new THREE.TubeGeometry(handlePath, 72, 0.115, 18, false), ceramic));

    var coffee = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 64),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(CONFIG.coffeeColor), roughness: 0.22, metalness: 0, envMapIntensity: 0.22 })
    );
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 1.9 - H / 2;
    mug.add(coffee);

    /* ---- The print: one image, wrapped onto both faces ---- */
    var printMat = new THREE.MeshPhysicalMaterial({
      transparent: true, roughness: 0.34, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.15, envMapIntensity: 0.55,
      polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false
    });
    var prints = [0, 1].map(function () {
      var m = new THREE.Mesh(new THREE.BufferGeometry(), printMat);
      m.visible = false;
      mug.add(m);
      return m;
    });

    function setPrint(source) {
      var aspect = source.width / source.height;
      var maxW = 1.2, maxH = 0.95;                 // largest print area, in mug units (mug radius = 1, height = 2.2)
      var w = maxW, h = w / aspect;
      if (h > maxH) { h = maxH; w = h * aspect; }
      prints.forEach(function (m, i) {
        m.geometry.dispose();
        // radius 1.004 keeps the print a hair above the glaze; the arc length equals the print width
        m.geometry = new THREE.CylinderGeometry(1.004, 1.004, h, 48, 1, true, i * Math.PI - w / 2, w);
        m.visible = true;
      });
      var tex = new THREE.CanvasTexture(source);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      if (printMat.map) printMat.map.dispose();
      printMat.map = tex;
      printMat.needsUpdate = true;
    }

    function setText(text) {
      if (typeof text === 'string') CONFIG.logoText = text;
      var c = document.createElement('canvas');
      var ctx = c.getContext('2d');
      var font = '800 300px ' + CONFIG.logoFont;
      ctx.font = font;
      var m = ctx.measureText(CONFIG.logoText);
      var up = m.actualBoundingBoxAscent || 220, down = m.actualBoundingBoxDescent || 10, pad = 16;
      c.width = Math.ceil(m.width) + pad * 2;
      c.height = Math.ceil(up + down) + pad * 2;
      ctx.font = font;
      ctx.fillStyle = CONFIG.logoColor;
      ctx.textAlign = 'center';
      ctx.fillText(CONFIG.logoText, c.width / 2, pad + up);
      setPrint(c);
    }

    function setLogo(url, done) {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || 600, h = img.naturalHeight || 300;
          var c = document.createElement('canvas');
          c.width = 1024;
          c.height = Math.max(1, Math.round(1024 * h / w));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          setPrint(c);
          if (done) done(true);
        } catch (err) { if (done) done(false); }
      };
      img.onerror = function () { if (done) done(false); };
      img.src = url;
    }

    setText();
    if (CONFIG.logoSrc) setLogo(CONFIG.logoSrc);

    /* ---- A soft shadow so the mug sits in the page ---- */
    var shadowMat = (function () {
      var c = document.createElement('canvas');
      c.width = c.height = 128;
      var ctx = c.getContext('2d');
      var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    })();
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
    shadow.position.set(0.15, -1.42, -1.2);
    shadow.scale.set(3.3, 0.5, 1);
    rig.add(shadow);

    /* ---- Scroll: where the mug is, how far it has turned ---- */
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX / window.innerWidth * 2 - 1;
      pointer.y = e.clientY / window.innerHeight * 2 - 1;
    }, { passive: true });

    var t = null, lastW = 0, lastH = 0, lastTime = 0, wasOff = false;
    function lerp(a, b, k) { return a + (b - a) * k; }

    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden) return;
      var time = now / 1000;
      var dt = Math.min(0.05, time - lastTime || 0.016);
      lastTime = time;

      var vw = canvas.clientWidth, vh = canvas.clientHeight;
      if (!vw || !vh) return;
      if (vw !== lastW || vh !== lastH) {
        lastW = vw; lastH = vh; wasOff = false;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(vw, vh, false);
        camera.aspect = vw / vh;
        camera.updateProjectionMatrix();
      }

      // Both anchors are read live, so the path adapts to any layout or breakpoint.
      var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      if (!a.width || !b.width) { canvas.style.visibility = 'hidden'; return; }   // an anchor is display:none
      canvas.style.visibility = '';
      var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
      var bx = b.left + b.width / 2, by = b.top + b.height / 2;
      var s = window.scrollY || 0;
      var maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
      var begin = Math.max(0, s + ay - vh / 2);               // the trip starts once the first box reaches mid-screen
      var end = Math.min(maxScroll, s + by - vh / 2);         // and ends when the second box is centred
      var target = end > begin ? Math.min(1, Math.max(0, (s - begin) / (end - begin))) : (s >= end && s > 0 ? 1 : 0);

      var still = reduce.matches;
      if (t === null || still) t = target;
      else t += (target - t) * (1 - Math.pow(1 - CONFIG.smoothing, dt * 60));
      var ease = t * t * (3 - 2 * t);
      var arc = Math.sin(Math.PI * t);

      var x = lerp(ax, bx, ease);
      var y = lerp(ay, by, t);
      var px = lerp(Math.min(a.width, a.height), Math.min(b.width, b.height), t) * CONFIG.size * (1 + CONFIG.lift * arc);

      // Nothing to draw while the mug is fully off screen: render one clearing frame, then idle.
      var off = y < -px * 1.2 || y > vh + px * 1.2;
      if (off && wasOff) return;
      wasOff = off;

      var unit = WORLD_H / vh;                                 // world units per CSS pixel
      var scale = px * unit / H;
      var bob = still ? 0 : Math.sin(time * 1.2) * 0.04;
      rig.position.set((x - vw / 2) * unit, -(y - vh / 2) * unit + bob * scale, 0);
      rig.scale.setScalar(scale);

      pointer.sx += (pointer.x - pointer.sx) * 0.06;
      pointer.sy += (pointer.y - pointer.sy) * 0.06;
      var mx = still ? 0 : pointer.sx, my = still ? 0 : pointer.sy;

      var turns = still ? 0.5 : CONFIG.spins;
      var yaw = lerp(-0.3, turns * Math.PI * 2 + 0.3, ease);
      var faceCamera = -Math.atan2(rig.position.x, CAM_Z);     // cancels the perspective skew at the screen edges
      mug.rotation.y = yaw + faceCamera + mx * 0.2 + (still ? 0 : Math.sin(time * 0.7) * 0.05);
      tilt.rotation.x = 0.27 + my * 0.08;
      tilt.rotation.z = still ? 0 : CONFIG.lean * arc + Math.sin(time * 0.9) * 0.015;
      shadowMat.opacity = 0.3 * (1 - 0.75 * arc);

      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);

    window.MugScroll = { config: CONFIG, setLogo: setLogo, setText: setText };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
