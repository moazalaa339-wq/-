/* ===== شخصيات الخلفية ثلاثية الأبعاد ===== */
(function(){
  var T = window.THREE;
  if (!T || !window.HawaPlayerPreview) return;
  var cv = document.getElementById('charCv');
  if (!cv) return;
  var renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  var scene = new T.Scene();
  var camera = new T.PerspectiveCamera(28, 1, 0.05, 80);
  camera.position.set(0, 2.05, 7.2);
  camera.lookAt(0, 0.95, 0);
  var amb = new T.AmbientLight(0xb8b0c8, 0.58);
  scene.add(amb);
  var key = new T.DirectionalLight(0xffe8c0, 1.1);
  key.position.set(2.4, 5.2, 3.4);
  scene.add(key);
  var fill = new T.DirectionalLight(0x7ff0dc, 0.38);
  fill.position.set(-3.2, 1.8, -1.2);
  scene.add(fill);
  var rim = new T.DirectionalLight(0xffbe3d, 0.28);
  rim.position.set(0, 2.4, -4.2);
  scene.add(rim);

  var COLORS = [
    { jacket: '#34415e', pants: '#2a3348', tie: '#c0392b', shirt: '#f1f1ee', hair: '#2b1c12' },
    { jacket: '#1a5c4a', pants: '#163d34', tie: '#2de2c4', shirt: '#e8fff8', hair: '#1f1a14' },
    { jacket: '#5c2a1a', pants: '#3d1e14', tie: '#ffbe3d', shirt: '#fff5e8', hair: '#3a2616' },
    { jacket: '#2f3b6e', pants: '#1f2747', tie: '#7dd3fc', shirt: '#eef4ff', hair: '#4a3424' },
    { jacket: '#5b3a1a', pants: '#3a2a16', tie: '#f59e0b', shirt: '#fff7ed', hair: '#1a120c' },
    { jacket: '#3b1f4a', pants: '#2a1636', tie: '#e879f9', shirt: '#faf5ff', hair: '#2c2018' },
    { jacket: '#14532d', pants: '#0f3a22', tie: '#86efac', shirt: '#f0fdf4', hair: '#241810' },
    { jacket: '#7f1d1d', pants: '#4c1010', tie: '#fca5a5', shirt: '#fef2f2', hair: '#1c120c' }
  ];

  var platforms = [];
  var chars = [];
  var nameSprites = [];
  var crowns = []; /* {mesh, baseY, ci} */
  var modeNow = 'off';
  var lobbyActive = false;
  var lastSig = '';
  var lobbyXShift = -2.85; /* إزاحة قوية لليسار بعيد عن القائمة */

  function makePlatform(filled) {
    var g = new T.Group();
    var baseMat = new T.MeshStandardMaterial({
      color: filled ? 0x2a2038 : 0x16131f,
      roughness: 0.72,
      metalness: 0.18
    });
    var ringMat = new T.MeshStandardMaterial({
      color: filled ? 0xffbe3d : 0x3a3150,
      roughness: 0.45,
      metalness: 0.35,
      emissive: filled ? 0x4a3208 : 0x000000,
      emissiveIntensity: filled ? 0.35 : 0
    });
    var base = new T.Mesh(new T.CylinderGeometry(0.62, 0.72, 0.16, 28), baseMat);
    base.position.y = 0.08;
    g.add(base);
    var ring = new T.Mesh(new T.TorusGeometry(0.66, 0.035, 10, 36), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.17;
    g.add(ring);
    var glow = new T.Mesh(
      new T.CircleGeometry(0.55, 24),
      new T.MeshBasicMaterial({ color: filled ? 0xffbe3d : 0x2de2c4, transparent: true, opacity: filled ? 0.18 : 0.06 })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.171;
    g.add(glow);
    g.userData.ring = ring;
    g.userData.glow = glow;
    g.userData.baseMat = baseMat;
    g.userData.ringMat = ringMat;
    return g;
  }

  function makeNameSprite(text, isHost, isReady) {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 176;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 176);
    function fillRound(x,y,w,h,r, fill, stroke, lw) {
      roundRect(ctx, x, y, w, h, r);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2.5; ctx.stroke(); }
    }
    /* شارة الحالة — ستايل محرك هوا */
    if (isHost) {
      var g = ctx.createLinearGradient(156, 6, 356, 44);
      g.addColorStop(0, '#fde68a'); g.addColorStop(0.5, '#fbbf24'); g.addColorStop(1, '#d97706');
      fillRound(156, 6, 200, 38, 14, g, 'rgba(255,255,255,0.45)', 2);
      ctx.fillStyle = '#1a1200';
      ctx.font = '900 23px Cairo, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ القائد', 256, 32);
    } else if (isReady) {
      var g2 = ctx.createLinearGradient(156, 6, 356, 42);
      g2.addColorStop(0, '#86efac'); g2.addColorStop(1, '#16a34a');
      fillRound(156, 6, 200, 36, 14, g2, 'rgba(187,247,208,0.5)', 2);
      ctx.fillStyle = '#052e16';
      ctx.font = '900 21px Cairo, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✔ مستعد', 256, 30);
    } else {
      fillRound(140, 6, 232, 36, 14, 'rgba(45,40,62,0.92)', 'rgba(148,140,170,0.45)', 2);
      ctx.fillStyle = '#c4b5d4';
      ctx.font = '800 19px Cairo, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('… غير مستعد', 256, 30);
    }
    /* لوحة الاسم — خلفية المحرك + إطار مضيء */
    var plateGrad = ctx.createLinearGradient(48, 50, 48, 120);
    plateGrad.addColorStop(0, 'rgba(22,18,34,0.94)');
    plateGrad.addColorStop(1, 'rgba(10,8,16,0.92)');
    var border = isHost ? 'rgba(251,191,36,0.9)' : (isReady ? 'rgba(52,211,153,0.7)' : 'rgba(45,226,196,0.55)');
    fillRound(48, 50, 416, 60, 16, plateGrad, border, 3);
    /* لمعة خفيفة أعلى اللوحة */
    var shine = ctx.createLinearGradient(48, 50, 48, 78);
    shine.addColorStop(0, 'rgba(255,255,255,0.07)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    fillRound(50, 52, 412, 26, 14, shine, null, 0);
    /* زوايا ديكور صغيرة */
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(56, 62); ctx.lineTo(56, 56); ctx.lineTo(64, 56); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(456, 62); ctx.lineTo(456, 56); ctx.lineTo(448, 56); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(56, 98); ctx.lineTo(56, 104); ctx.lineTo(64, 104); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(456, 98); ctx.lineTo(456, 104); ctx.lineTo(448, 104); ctx.stroke();
    ctx.fillStyle = '#f4efe4';
    var nameStr = String(text || '').slice(0, 22);
    var fontSize = nameStr.length > 14 ? 22 : (nameStr.length > 10 ? 26 : 30);
    ctx.font = '900 ' + fontSize + 'px Cairo, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nameStr, 256, 82);
    var tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    var mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sp = new T.Sprite(mat);
    sp.scale.set(1.85, 0.64, 1);
    return sp;
  }
  function makeLeaderCrown() {
    var g = new T.Group();
    var gold = new T.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.32, metalness: 0.72, emissive: 0x4a3208, emissiveIntensity: 0.42 });
    var jewel = new T.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.25, metalness: 0.8, emissive: 0xfbbf24, emissiveIntensity: 0.25 });
    var band = new T.Mesh(new T.CylinderGeometry(0.15, 0.17, 0.055, 14), gold);
    band.position.y = 0;
    g.add(band);
    var band2 = new T.Mesh(new T.TorusGeometry(0.155, 0.012, 8, 20), jewel);
    band2.rotation.x = Math.PI / 2;
    band2.position.y = 0.02;
    g.add(band2);
    for (var i = 0; i < 5; i++) {
      var spike = new T.Mesh(new T.ConeGeometry(0.032, 0.14, 6), gold);
      var a = (i / 5) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.13, 0.09, Math.sin(a) * 0.13);
      g.add(spike);
      var gem = new T.Mesh(new T.SphereGeometry(0.018, 8, 8), jewel);
      gem.position.set(Math.cos(a) * 0.13, 0.02, Math.sin(a) * 0.13);
      g.add(gem);
    }
    return g;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function clearLobbyVisuals() {
    platforms.forEach(function(pl){ scene.remove(pl); });
    platforms = [];
    chars.forEach(function(c){ scene.remove(c.root); });
    chars = [];
    nameSprites.forEach(function(s){ scene.remove(s); });
    nameSprites = [];
    crowns.forEach(function(c){ try { scene.remove(c.mesh); } catch(_){} });
    crowns = [];
  }

  function buildChars(n) {
    clearLobbyVisuals();
    lobbyActive = false;
    lastSig = '';
    for (var i = 0; i < n; i++) {
      var cfg = Object.assign({}, window.HawaPlayerPreview.PLAYER_DEF, COLORS[i % COLORS.length]);
      var rig = window.HawaPlayerPreview.make(cfg);
      var spread = n === 1 ? 0 : (i - (n - 1) / 2) * 1.15;
      rig.root.position.set(spread, 0, n > 1 ? -0.15 * Math.abs(i - (n-1)/2) : 0);
      if (n > 1) rig.root.rotation.y = -spread * 0.12;
      scene.add(rig.root);
      chars.push(rig);
    }
  }

  /** تناسب المنصات/الشخصيات/الأسماء حسب عدد اللاعبين 2–8 */
  function lobbyLayout(n) {
    n = Math.max(1, Math.min(8, n | 0));
    // spacing, platform scale, character scale, name scale, name Y, camera Z/Y, lookY
    var table = {
      1: { sp: 0,    ps: 1.00, cs: 1.00, ns: 1.00, ny: -0.30, cz: 5.8, cy: 1.95, ly: 0.85 },
      2: { sp: 1.85, ps: 1.00, cs: 1.00, ns: 1.00, ny: -0.30, cz: 6.2, cy: 2.00, ly: 0.88 },
      3: { sp: 1.55, ps: 0.98, cs: 0.98, ns: 0.95, ny: -0.28, cz: 6.6, cy: 2.05, ly: 0.90 },
      4: { sp: 1.38, ps: 0.94, cs: 0.94, ns: 0.88, ny: -0.26, cz: 7.1, cy: 2.10, ly: 0.90 },
      5: { sp: 1.22, ps: 0.88, cs: 0.88, ns: 0.80, ny: -0.24, cz: 7.7, cy: 2.15, ly: 0.88 },
      6: { sp: 1.10, ps: 0.82, cs: 0.82, ns: 0.72, ny: -0.22, cz: 8.3, cy: 2.20, ly: 0.85 },
      7: { sp: 0.98, ps: 0.76, cs: 0.76, ns: 0.66, ny: -0.20, cz: 8.9, cy: 2.25, ly: 0.82 },
      8: { sp: 0.90, ps: 0.70, cs: 0.70, ns: 0.60, ny: -0.18, cz: 9.5, cy: 2.30, ly: 0.80 }
    };
    return table[n] || table[4];
  }

  function buildLobbyPlatforms(maxSlots, players) {
    players = players || [];
    var panelHidden = false;
    try { panelHidden = document.body.classList.contains('lobby-panel-hidden'); } catch(_){}
    var sig = maxSlots + '|' + (panelHidden ? 'H' : 'S') + '|' + players.map(function(p){
      return (p && p.slot) + ':' + (p && p.name) + ':' + !!(p && p.host) + ':' + !!(p && p.ready);
    }).join(';');
    if (sig === lastSig && lobbyActive) return;
    lastSig = sig;
    clearLobbyVisuals();
    lobbyActive = true;
    var n = Math.max(1, Math.min(8, maxSlots | 0));
    var L = lobbyLayout(n);
    var spacing = L.sp;
    /* إزاحة المجموعة لليسار عشان القائمة ما تاخدش حيز الشخصيات */
    var xShift = lobbyXShift;
    try {
      if (document.body.classList.contains('lobby-panel-hidden')) xShift = -0.55;
    } catch(_){}
    for (var i = 1; i <= n; i++) {
      var p = players.find(function(x){ return x && +x.slot === i; });
      var filled = !!p;
      var plat = makePlatform(filled);
      var x = (i - (n + 1) / 2) * spacing + xShift;
      plat.position.set(x, 0, 0);
      plat.scale.set(L.ps, L.ps, L.ps);
      scene.add(plat);
      platforms.push(plat);
      if (p) {
        var cfg = Object.assign({}, window.HawaPlayerPreview.PLAYER_DEF, COLORS[(i - 1) % COLORS.length]);
        if (p.host) {
          cfg.jacket = '#1f2937';
          cfg.pants = '#111827';
          cfg.tie = '#fbbf24';
          cfg.shirt = '#f8fafc';
        }
        var rig = window.HawaPlayerPreview.make(cfg);
        // الشخصية فوق المنصة بنسبة متناسقة
        rig.root.position.set(x, 0.17 * L.ps, 0);
        rig.root.scale.set(L.cs, L.cs, L.cs);
        rig.root.rotation.y = -x * 0.06;
        scene.add(rig.root);
        chars.push(rig);
        if (p.host) {
          try {
            var crown = makeLeaderCrown();
            /* فوق الراس بالظبط (~1.70 من جذر الشخصية + ارتفاع المنصة) */
            var headY = 0.17 * L.ps + 1.70 * L.cs;
            crown.position.set(x, headY, 0);
            crown.scale.set(L.cs * 1.05, L.cs * 1.05, L.cs * 1.05);
            scene.add(crown);
            crowns.push({ mesh: crown, baseY: headY, ci: chars.length - 1, x: x });
          } catch (_) {}
        }
        // اسم اللاعب تحت المنصة — تصميم المحرك
        var sp = makeNameSprite(p.name || ('لاعب ' + i), !!p.host, !!p.ready);
        sp.position.set(x, L.ny * L.ps, 0.32 * L.ps);
        sp.scale.set(1.55 * L.ns, 0.52 * L.ns, 1);
        scene.add(sp);
        nameSprites.push(sp);
      }
    }
    camera.position.set(xShift * 0.35, L.cy, L.cz);
    camera.lookAt(xShift * 0.92, L.ly, 0);
  }

  buildChars(1);

  window.__setCharMode = function(m) {
    if (m === modeNow && !lobbyActive) return;
    modeNow = m;
    if (m === 'on') {
      // default decorative until lobby starts
      if (!lobbyActive) buildChars(3);
    } else {
      buildChars(1);
    }
  };

  window.__updateLobbyPreview = function(maxSlots, players) {
    try {
      if (!maxSlots || maxSlots < 1) {
        if (modeNow === 'on') buildChars(3);
        else buildChars(1);
        return;
      }
      buildLobbyPlatforms(maxSlots, players || []);
    } catch (e) { console.warn('lobby preview', e); }
  };

  var t0 = performance.now();
  function resize() {
    var w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  function tick(now) {
    var t = (now - t0) / 1000;
    var dt = 0.016;
    chars.forEach(function(rig, i) {
      var st = rig.st || (rig.st = { t: 0 });
      st.t += dt;
      /* idle breathe */
      if (rig.chest) rig.chest.position.y = 0.02 * Math.sin(st.t * 1.6 + i);
      if (rig.head) {
        rig.head.rotation.y = Math.sin(st.t * 0.35 + i * 1.2) * 0.08;
        rig.head.rotation.x = Math.sin(st.t * 0.55 + i) * 0.03;
      }
      /* blink */
      if (rig.eyes) {
        var blink = (Math.sin(st.t * 2.7 + i * 3.1) > 0.96) ? 0.08 : 1;
        try {
          if (rig.eyes.scale) rig.eyes.scale.y = blink;
        } catch (_) {}
      }
      /* hair wind */
      if (rig.hair) {
        try {
          rig.hair.rotation.z = Math.sin(st.t * 1.8 + i) * 0.05;
          rig.hair.rotation.x = Math.sin(st.t * 1.3 + i * 0.7) * 0.03;
        } catch (_) {}
      }
      if (rig.AL && rig.AL.sh) rig.AL.sh.rotation.z = 0.08 + Math.sin(st.t * 1.1 + i) * 0.03;
      if (rig.AR && rig.AR.sh) rig.AR.sh.rotation.z = -0.08 - Math.sin(st.t * 1.1 + i + 1) * 0.03;
    });
    /* تاج القائد: يلف حول نفسه ويطلع/ينزل مع نفس تنفس الشخصية */
    crowns.forEach(function(cr) {
      if (!cr || !cr.mesh) return;
      cr.mesh.rotation.y += dt * 1.35;
      var breath = 0;
      var rig = (cr.ci >= 0 && chars[cr.ci]) ? chars[cr.ci] : null;
      if (rig) {
        var st = rig.st || { t: 0 };
        breath = 0.02 * Math.sin(st.t * 1.6 + (cr.ci || 0));
        if (rig.chest) breath = rig.chest.position.y;
      }
      cr.mesh.position.y = cr.baseY + breath;
      if (cr.x != null) cr.mesh.position.x = cr.x;
    });
    platforms.forEach(function(pl, i) {
      var ring = pl.userData.ring;
      if (ring) ring.rotation.z = t * 0.35 + i * 0.4;
      var glow = pl.userData.glow;
      if (glow && glow.material) glow.material.opacity = (pl.userData.ringMat && pl.userData.ringMat.emissiveIntensity ? 0.14 : 0.05) + Math.sin(t * 2 + i) * 0.04;
    });
    if (!lobbyActive) {
      camera.position.x = Math.sin(t * 0.09) * 0.18;
      camera.position.y = 1.35 + Math.sin(t * 0.07) * 0.04;
      camera.lookAt(0, 1.05, 0);
    } else {
      camera.position.x = Math.sin(t * 0.07) * 0.12;
      camera.position.y = (camera.position.y * 0.98) + (2.05 + Math.sin(t * 0.06) * 0.03) * 0.02;
      camera.lookAt(0, 0.95, 0);
    }
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
