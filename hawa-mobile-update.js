/* Hawa Engine — تحديث الموبايل (أندرويد).
 * يفحص GitHub Releases، ينزّل الـ APK في الخلفية مع تقدم بالميجا،
 * وبعد اكتمال التنزيل يظهر «تحديث الآن» ويثبت تلقائياً عبر Intent.
 * يتجنب حلقة التثبيت اللانهائية بمقارنة الإصدار والتحقق من اكتمال الملف.
 */
(function () {
  'use strict';
  var isNative = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  if (!isNative || window.hawaDesktop) return;

  var CHECK_EVERY_MS = 30 * 60 * 1000;
  var dismissedVersion = '';
  var box = null;
  var mainBtn = null;
  var state = {
    phase: 'idle', // idle | checking | available | downloading | ready | error
    version: '',
    url: '',
    percent: 0,
    received: 0,
    total: 0,
    localPath: '',
    message: ''
  };
  var xhr = null;
  var currentVersion = '';

  try {
    if (window.HAWA_VERSION) currentVersion = String(window.HAWA_VERSION);
  } catch (_) {}

  function parseVer(v) {
    var m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || ''));
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  function isNewer(a, b) {
    if (!a || !b) return false;
    for (var i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] > b[i]; }
    return false;
  }
  function fmtMB(n) {
    n = Number(n) || 0;
    if (n <= 0) return '0';
    return (n / (1024 * 1024)).toFixed(1);
  }

  function ensureUI() {
    if (box) return;
    var st = document.createElement('style');
    st.textContent =
      '#hawaMobUpd{position:fixed;left:10px;right:10px;bottom:calc(64px + env(safe-area-inset-bottom,0px));z-index:2147483000;' +
      'background:#14101a;border:1px solid rgba(255,190,61,.6);border-radius:14px;padding:14px;color:#f4efe4;' +
      'font:14px/1.6 Cairo,Tahoma,Arial,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.6);display:none}' +
      '#hawaMobUpd .hmu-msg{font-weight:800;margin-bottom:4px}' +
      '#hawaMobUpd .hmu-sub{font-size:12px;color:#a199ae;font-weight:600}' +
      '#hawaMobUpd .hmu-bar{height:8px;background:rgba(255,214,150,.12);border-radius:6px;overflow:hidden;margin:10px 0 6px;display:none}' +
      '#hawaMobUpd .hmu-bar > i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffbe3d,#ff9d1c);transition:width .2s}' +
      '#hawaMobUpd .hmu-btns{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}' +
      '#hawaMobUpd button{font:inherit;font-weight:800;border-radius:9px;border:0;padding:9px 14px;cursor:pointer}' +
      '#hawaMobUpd button.primary{background:#ffbe3d;color:#1c1005;flex:1}' +
      '#hawaMobUpd button.sec{background:transparent;color:#f4efe4;border:1px solid rgba(255,214,150,.3)}' +
      '#hawaMobUpd button.danger{background:transparent;color:#fca5a5;border:1px solid rgba(252,165,165,.35)}' +
      '#hawaMobUpdBtn{position:fixed;left:50%;bottom:calc(12px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);' +
      'z-index:2147483001;padding:10px 18px;font:800 13px Cairo,Tahoma,Arial,sans-serif;' +
      'background:rgba(20,16,26,.94);color:#e6dcc9;border:1px solid rgba(255,214,150,.3);border-radius:999px;' +
      'box-shadow:0 8px 22px rgba(0,0,0,.5)}' +
      '#hawaMobUpdBtn.hu-new{background:linear-gradient(135deg,#ffbe3d,#ff9d1c);color:#1c1005;border-color:#ffbe3d;' +
      'animation:hmuPulse 1 upstreams ease-in-out infinite}' +
      '@keyframes hmuPulse{0%,100%{box-shadow:0 0 14px rgba(255,190,61,.35)}50%{box-shadow:0 0 28px rgba(255,190,61,.7)}}';
    /* fix typo in animation */
    st.textContent = st.textContent.replace('1 upstreams', '1.6s');
    document.head.appendChild(st);

    box = document.createElement('div');
    box.id = 'hawaMobUpd';
    box.innerHTML = '<div class="hmu-msg"></div><div class="hmu-sub"></div><div class="hmu-bar"><i></i></div><div class="hmu-btns"></div>';
    document.body.appendChild(box);

    mainBtn = document.createElement('button');
    mainBtn.id = 'hawaMobUpdBtn';
    mainBtn.type = 'button';
    mainBtn.textContent = 'فحص التحديثات';
    document.body.appendChild(mainBtn);
    mainBtn.addEventListener('click', onMainClick);
  }

  function render() {
    ensureUI();
    var msg = box.querySelector('.hmu-msg');
    var sub = box.querySelector('.hmu-sub');
    var bar = box.querySelector('.hmu-bar');
    var fill = bar.querySelector('i');
    var btns = box.querySelector('.hmu-btns');
    btns.innerHTML = '';
    bar.style.display = 'none';
    fill.style.width = '0%';
    mainBtn.classList.remove('hu-new');

    if (state.phase === 'available') {
      mainBtn.textContent = '🔔 يوجد تحديث الآن — v' + state.version;
      mainBtn.classList.add('hu-new');
      box.style.display = 'block';
      msg.textContent = 'تم إيجاد تحديث إصدار v' + state.version;
      sub.textContent = 'اضغط تنزيل — التحميل يتم داخل التطبيق.';
      var dl = document.createElement('button');
      dl.className = 'primary';
      dl.textContent = 'تنزيل';
      dl.onclick = startDownload;
      var later = document.createElement('button');
      later.className = 'sec';
      later.textContent = 'لاحقاً';
      later.onclick = function () { dismissedVersion = state.version; box.style.display = 'none'; };
      btns.appendChild(dl);
      btns.appendChild(later);
    } else if (state.phase === 'downloading') {
      mainBtn.textContent = 'تنزيل ' + (state.percent || 0) + '% — ' + fmtMB(state.received) + '/' + fmtMB(state.total) + ' ميجا';
      box.style.display = 'block';
      msg.textContent = 'جاري تنزيل التحديث v' + state.version;
      sub.textContent = fmtMB(state.received) + ' ميجا من أصل ' + fmtMB(state.total) + ' ميجا';
      bar.style.display = 'block';
      fill.style.width = Math.max(0, Math.min(100, state.percent || 0)) + '%';
      var cancel = document.createElement('button');
      cancel.className = 'danger';
      cancel.textContent = 'إلغاء التنزيل';
      cancel.onclick = cancelDownload;
      btns.appendChild(cancel);
    } else if (state.phase === 'ready') {
      mainBtn.textContent = '✅ التحديث جاهز — اضغط للتثبيت';
      mainBtn.classList.add('hu-new');
      box.style.display = 'block';
      msg.textContent = 'اكتمل تنزيل v' + state.version;
      sub.textContent = 'اضغط «تحديث الآن» — سيتم التثبيت تلقائياً.';
      var inst = document.createElement('button');
      inst.className = 'primary';
      inst.textContent = 'تحديث الآن';
      inst.onclick = installApk;
      var later2 = document.createElement('button');
      later2.className = 'sec';
      later2.textContent = 'لاحقاً';
      later2.onclick = function () { box.style.display = 'none'; };
      btns.appendChild(inst);
      btns.appendChild(later2);
    } else if (state.phase === 'checking') {
      mainBtn.textContent = 'جاري الفحص…';
      box.style.display = 'block';
      msg.textContent = 'جاري فحص التحديثات…';
      sub.textContent = '';
    } else if (state.phase === 'error') {
      mainBtn.textContent = 'تعذر التحديث — اضغط لإعادة المحاولة';
      box.style.display = 'block';
      msg.textContent = 'حصل خطأ';
      sub.textContent = state.message || '';
      var retry = document.createElement('button');
      retry.className = 'primary';
      retry.textContent = 'إعادة المحاولة';
      retry.onclick = function () { check(true); };
      var ok = document.createElement('button');
      ok.className = 'sec';
      ok.textContent = 'تمام';
      ok.onclick = function () { box.style.display = 'none'; state.phase = 'idle'; };
      btns.appendChild(retry);
      btns.appendChild(ok);
    } else {
      mainBtn.textContent = (currentVersion ? ('v' + currentVersion + ' · ') : '') + 'فحص التحديثات';
      if (dismissedVersion && state.version === dismissedVersion) box.style.display = 'none';
    }
  }

  function onMainClick() {
    if (state.phase === 'available') { startDownload(); return; }
    if (state.phase === 'ready') { installApk(); return; }
    if (state.phase === 'downloading') { box.style.display = 'block'; return; }
    check(true);
  }

  function loadConfig() {
    return fetch('update-config.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function check(manual) {
    if (state.phase === 'downloading') return;
    state.phase = 'checking';
    state.message = '';
    render();

    loadConfig().then(function (cfg) {
      if (!cfg || !cfg.owner || !cfg.repo) {
        state.phase = manual ? 'error' : 'idle';
        state.message = 'إعدادات التحديث غير موجودة';
        render();
        return;
      }
      var url = 'https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/releases/latest';
      return fetch(url, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'HawaEngine-Mobile' },
        cache: 'no-store'
      }).then(function (r) {
        if (!r.ok) throw new Error('GitHub ' + r.status);
        return r.json();
      }).then(function (rel) {
        var tag = String((rel && rel.tag_name) || '').replace(/^v/i, '');
        var assets = (rel && rel.assets) || [];
        var apk = null;
        for (var i = 0; i < assets.length; i++) {
          var n = String(assets[i].name || '').toLowerCase();
          if (n.endsWith('.apk')) { apk = assets[i]; break; }
        }
        var cur = parseVer(currentVersion || window.HAWA_VERSION);
        var next = parseVer(tag);
        if (!apk || !next || !cur || !isNewer(next, cur)) {
          state.phase = manual ? 'idle' : 'idle';
          if (manual) {
            state.phase = 'error';
            state.message = 'أنت على أحدث إصدار' + (currentVersion ? ' (v' + currentVersion + ')' : '');
            // treat as not-available friendly
            state.phase = 'idle';
            box.style.display = 'block';
            box.querySelector('.hmu-msg').textContent = 'أنت على أحدث إصدار' + (currentVersion ? ' (v' + currentVersion + ')' : '');
            box.querySelector('.hmu-sub').textContent = '';
            box.querySelector('.hmu-btns').innerHTML = '';
            var b = document.createElement('button');
            b.className = 'sec';
            b.textContent = 'تمام';
            b.onclick = function () { box.style.display = 'none'; };
            box.querySelector('.hmu-btns').appendChild(b);
          } else {
            render();
          }
          return;
        }
        if (dismissedVersion === tag && !manual) {
          state.phase = 'idle';
          state.version = tag;
          render();
          return;
        }
        state.phase = 'available';
        state.version = tag;
        state.url = apk.browser_download_url;
        state.total = apk.size || 0;
        render();
      });
    }).catch(function (e) {
      state.phase = manual ? 'error' : 'idle';
      state.message = (e && e.message) || String(e);
      render();
    });
  }

  function startDownload() {
    if (!state.url || state.phase === 'downloading') return;
    cancelDownload(true);
    state.phase = 'downloading';
    state.percent = 0;
    state.received = 0;
    state.localPath = '';
    render();

    var req = new XMLHttpRequest();
    xhr = req;
    req.open('GET', state.url, true);
    req.responseType = 'blob';
    req.onprogress = function (ev) {
      if (!ev.lengthComputable && !state.total) return;
      var total = ev.lengthComputable ? ev.total : state.total;
      state.total = total || state.total;
      state.received = ev.loaded || 0;
      state.percent = total ? Math.round((state.received / total) * 100) : 0;
      render();
    };
    req.onerror = function () {
      state.phase = 'error';
      state.message = 'فشل تنزيل الملف';
      xhr = null;
      render();
    };
    req.onabort = function () {
      xhr = null;
      if (state.phase === 'downloading') {
        state.phase = 'available';
        render();
      }
    };
    req.onload = function () {
      xhr = null;
      if (req.status < 200 || req.status >= 300) {
        state.phase = 'error';
        state.message = 'HTTP ' + req.status;
        render();
        return;
      }
      var blob = req.response;
      if (!blob || !blob.size) {
        state.phase = 'error';
        state.message = 'الملف فارغ';
        render();
        return;
      }
      // تأكد إن الحجم قريب من المتوقع لو معروف (تجنب ملف ناقص)
      if (state.total > 0 && blob.size < state.total * 0.95) {
        state.phase = 'error';
        state.message = 'التنزيل ناقص — حاول تاني';
        render();
        return;
      }
      state.received = blob.size;
      state.total = blob.size;
      state.percent = 100;
      saveBlobAndReady(blob);
    };
    req.send();
  }

  function cancelDownload(silent) {
    try { if (xhr) xhr.abort(); } catch (_) {}
    xhr = null;
    if (!silent && state.phase === 'downloading') {
      state.phase = 'available';
      render();
    }
  }

  function saveBlobAndReady(blob) {
    // حاول الحفظ عبر Capacitor Filesystem لو موجود، وإلا Object URL + WebView install bridge
    var name = 'HawaEngine-' + state.version + '.apk';
    function readyWith(pathOrUrl, isContentUri) {
      state.localPath = pathOrUrl;
      state.phase = 'ready';
      state._isContentUri = !!isContentUri;
      try { localStorage.setItem('hawa_pending_apk_ver', state.version); } catch (_) {}
      render();
    }

    try {
      var Cap = window.Capacitor;
      var FS = Cap && Cap.Plugins && Cap.Plugins.Filesystem;
      if (FS && FS.writeFile) {
        var reader = new FileReader();
        reader.onloadend = function () {
          var base64 = String(reader.result || '').split(',')[1] || '';
          FS.writeFile({
            path: name,
            data: base64,
            directory: 'CACHE',
            recursive: true
          }).then(function (res) {
            var uri = (res && (res.uri || res.filePath)) || name;
            readyWith(uri, true);
          }).catch(function () {
            // fallback blob url
            readyWith(URL.createObjectURL(blob), false);
          });
        };
        reader.readAsDataURL(blob);
        return;
      }
    } catch (_) {}

    readyWith(URL.createObjectURL(blob), false);
  }

  function installApk() {
    if (state.phase !== 'ready' || !state.localPath) return;
    var path = state.localPath;
    var tried = false;
    var errMsg = '';

    function openExternal(u) {
      try {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App && window.Capacitor.Plugins.App.openUrl) {
          return window.Capacitor.Plugins.App.openUrl({ url: u });
        }
      } catch (_) {}
      try { window.open(u, '_system'); } catch (_) {}
      try { location.href = u; } catch (_) {}
    }

    // جسر Java الأصلي (الأكثر موثوقية على أندرويد)
    try {
      if (window.HawaAndroid && typeof window.HawaAndroid.installApk === 'function') {
        window.HawaAndroid.installApk(String(path));
        tried = true;
      } else if (window.HawaNative && typeof window.HawaNative.installApk === 'function') {
        window.HawaNative.installApk(String(path));
        tried = true;
      }
    } catch (e) {
      errMsg = (e && e.message) || String(e);
    }

    // لو الجسر رجّع مسار نسبي من Capacitor Filesystem، حوّله لـ URI لو أمكن
    if (!tried) {
      try {
        var Cap = window.Capacitor;
        var FS = Cap && Cap.Plugins && Cap.Plugins.Filesystem;
        if (FS && FS.getUri) {
          FS.getUri({ path: path, directory: 'CACHE' }).then(function (res) {
            var u = (res && (res.uri || res.filePath)) || path;
            try {
              if (window.HawaAndroid && window.HawaAndroid.installApk) window.HawaAndroid.installApk(u);
              else if (window.HawaNative && window.HawaNative.installApk) window.HawaNative.installApk(u);
              else openExternal(u);
            } catch (_) { openExternal(u); }
          }).catch(function () { openExternal(path); });
          tried = true;
        }
      } catch (e2) {
        errMsg = errMsg || ((e2 && e2.message) || String(e2));
      }
    }

    if (!tried) openExternal(path);

    try {
      localStorage.setItem('hawa_last_install_attempt', state.version + '|' + Date.now());
    } catch (_) {}

    // لو مفيش رد من النظام خلال ثواني، نعرض تنبيه للمستخدم
    setTimeout(function () {
      if (document.hidden) return; // خرج للتثبيت بنجاح
      try {
        if (box) {
          var sub = box.querySelector('.hmu-sub');
          if (sub) sub.textContent = 'لو ماظهرش مثبت النظام: فعّل «تثبيت تطبيقات غير معروفة» لتطبيق هوا من إعدادات أندرويد ثم اضغط تحديث الآن مرة أخرى.' + (errMsg ? (' (' + errMsg + ')') : '');
        }
      } catch (_) {}
    }, 2500);
  }

  // منع الحلقة: لو حاولنا تثبيت نفس الإصدار من دقايق وما اتغيرش، ما نعرضش ready تلقائي
  function guardLoop() {
    try {
      var last = localStorage.getItem('hawa_last_install_attempt') || '';
      var parts = last.split('|');
      if (parts[0] && parts[0] === (currentVersion || '')) {
        /* تم التثبيت بنجاح لنفس الرقم */
        localStorage.removeItem('hawa_pending_apk_ver');
      }
    } catch (_) {}
  }

  ensureUI();
  guardLoop();
  // فحص أولي بعد فتح الواجهة
  setTimeout(function () { check(false); }, 2500);
  setInterval(function () { check(false); }, CHECK_EVERY_MS);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) setTimeout(function () { check(false); }, 800);
  });
})();
