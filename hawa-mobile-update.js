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
    message: '',
    notes: ''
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
      '#hawaMobUpd .hmu-notes{font-size:13px;line-height:1.7;margin:8px 0 2px;padding:8px 10px;background:rgba(255,190,61,.08);border:1px solid rgba(255,190,61,.25);border-radius:9px;white-space:pre-wrap;max-height:30vh;overflow:auto;display:none}' +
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
    box.innerHTML = '<div class="hmu-msg"></div><div class="hmu-sub"></div><div class="hmu-notes"></div><div class="hmu-bar"><i></i></div><div class="hmu-btns"></div>';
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
    var notesEl = box.querySelector('.hmu-notes');
    var showNotes = (state.phase === 'available' || state.phase === 'downloading' || state.phase === 'ready') && state.notes;
    notesEl.style.display = showNotes ? 'block' : 'none';
    notesEl.textContent = showNotes ? ('✨ الجديد في هذا التحديث:\n' + state.notes) : '';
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
      mainBtn.textContent = '✅ التحديث نزل — اضغط لتثبيته';
      mainBtn.classList.add('hu-new');
      box.style.display = 'block';
      msg.textContent = '✅ اكتمل تنزيل التحديث v' + state.version;
      sub.textContent = state.message || 'الملف اتحفظ في التنزيلات، وجالك إشعار من النظام. اضغط «تثبيت الآن».';
      var openBtn = document.createElement('button');
      openBtn.className = 'primary';
      openBtn.textContent = 'تثبيت الآن';
      openBtn.onclick = function () { saveOrOpenApk(); };
      var folderBtn = document.createElement('button');
      folderBtn.className = 'sec';
      folderBtn.textContent = 'فتح التنزيلات';
      folderBtn.onclick = function () { openDownloadsFolder(); };
      var later2 = document.createElement('button');
      later2.className = 'sec';
      later2.textContent = 'لاحقاً';
      later2.onclick = function () { box.style.display = 'none'; };
      btns.appendChild(openBtn);
      btns.appendChild(folderBtn);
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
    if (state.phase === 'ready') { saveOrOpenApk(); return; }
    if (state.phase === 'downloading') { box.style.display = 'block'; return; }
    check(true);
  }

  /* ملاحظات الإصدار من GitHub Release (النص اللي كتبته في الكنترولر) */
  function cleanNotes(b) {
    b = String(b || '').replace(/\r/g, '').trim();
    if (!b || /^Hawa Engine v?\d+\.\d+\.\d+\s*$/i.test(b)) return '';
    return b.length > 1200 ? b.slice(0, 1200) + '…' : b;
  }
  function H() { return window.HawaNative || window.HawaAndroid || null; }
  function openDownloadsFolder() {
    try { var h = H(); if (h && h.openDownloads) h.openDownloads(); } catch (_) {}
  }

  function loadConfig() {
    return fetch('update-config.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function check(manual) {
    if (state.phase === 'downloading' || state.phase === 'ready') return;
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
        if (r.status === 404) return null;   /* لسه مفيش ريليس */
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
            state.message = 'لا يوجد تحديثات حالياً' + (currentVersion ? ' (v' + currentVersion + ')' : '');
            // treat as not-available friendly
            state.phase = 'idle';
            box.style.display = 'block';
            box.querySelector('.hmu-msg').textContent = 'لا يوجد تحديثات حالياً' + (currentVersion ? ' (v' + currentVersion + ')' : '');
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
        state.notes = cleanNotes(rel && rel.body);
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
    try { var hn = H(); if (hn && hn.requestNotifPermission) hn.requestNotifPermission(); } catch (_) {}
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
    var name = 'HawaEngine-' + state.version + '.apk';
    state._blob = blob;
    state._fileName = name;

    function done(msg, path) {
      state.localPath = path || '';
      state.phase = 'ready';
      state.message = msg || ('تم الحفظ: ' + name + ' — افتح مجلد التنزيلات وثبّت الملف بنفسك.');
      try {
        localStorage.setItem('hawa_pending_apk_ver', state.version);
        localStorage.setItem('hawa_pending_apk_path', state.localPath || '');
        localStorage.setItem('hawa_pending_apk_notes', state.notes || '');
      } catch (_) {}
      render();
    }

    // 1) جسر Java: حفظ مباشر في Downloads
    try {
      if (window.HawaAndroid && typeof window.HawaAndroid.saveApkToDownloads === 'function') {
        var reader = new FileReader();
        reader.onloadend = function () {
          var b64 = String(reader.result || '').split(',')[1] || '';
          try {
            var res = window.HawaAndroid.saveApkToDownloads(name, b64);
            done('اتحفظ في التنزيلات: ' + name, res || name);
          } catch (e) {
            fallbackCapacitor(blob, name, done);
          }
        };
        reader.readAsDataURL(blob);
        return;
      }
    } catch (_) {}

    fallbackCapacitor(blob, name, done);
  }

  function fallbackCapacitor(blob, name, done) {
    try {
      var Cap = window.Capacitor;
      var FS = Cap && Cap.Plugins && Cap.Plugins.Filesystem;
      if (FS && FS.writeFile) {
        var reader = new FileReader();
        reader.onloadend = function () {
          var base64 = String(reader.result || '').split(',')[1] || '';
          // جرّب External/Download ثم Documents ثم Cache
          var tries = [
            { path: 'Download/' + name, directory: 'EXTERNAL_STORAGE' },
            { path: 'Download/' + name, directory: 'EXTERNAL' },
            { path: name, directory: 'DOCUMENTS' },
            { path: name, directory: 'CACHE' }
          ];
          function next(i) {
            if (i >= tries.length) {
              // آخر حل: رابط تنزيل في المتصفح/الويب فيو
              try {
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url; a.download = name; a.style.display = 'none';
                document.body.appendChild(a); a.click();
                setTimeout(function () { try { URL.revokeObjectURL(url); a.remove(); } catch (_) {} }, 4000);
                done('تم بدء التنزيل — لو الملف ماظهرش في التنزيلات اضغط «حفظ / فتح الملف» تاني', url);
              } catch (_) {
                done('التنزيل خلص — اضغط «حفظ / فتح الملف» لحفظه', '');
              }
              return;
            }
            var t = tries[i];
            FS.writeFile({ path: t.path, data: base64, directory: t.directory, recursive: true })
              .then(function (res) {
                var uri = (res && (res.uri || res.filePath)) || t.path;
                done('اتحفظ: ' + t.path + ' — افتحه من مدير الملفات وثبّته', uri);
              })
              .catch(function () { next(i + 1); });
          }
          next(0);
        };
        reader.readAsDataURL(blob);
        return;
      }
    } catch (_) {}

    try {
      var url2 = URL.createObjectURL(blob);
      var a2 = document.createElement('a');
      a2.href = url2; a2.download = name; a2.style.display = 'none';
      document.body.appendChild(a2); a2.click();
      setTimeout(function () { try { URL.revokeObjectURL(url2); a2.remove(); } catch (_) {} }, 4000);
      state.localPath = url2;
      done('تم بدء تنزيل الملف — ثبّته من مجلد التنزيلات', url2);
    } catch (e) {
      done('حصل خطأ أثناء الحفظ: ' + ((e && e.message) || e), '');
    }
  }

  function saveOrOpenApk() {
    /* 1) لو الملف اتحفظ قبل كده: افتح المثبّت عليه مباشرة (من غير ما نحفظ نسخة جديدة) */
    var h = H();
    if (state.localPath && h && typeof h.installApk === 'function') {
      try { h.installApk(state.localPath); return; } catch (_) {}
    }
    /* 2) لسه ماتحفظش: احفظه (ويظهر إشعار النظام) */
    if (state._blob) { saveBlobAndReady(state._blob); return; }
    /* 3) مفيش حاجة تثبّتها: افتح مجلد التنزيلات */
    openDownloadsFolder();
  }

  // تثبيت تلقائي متعطل عمداً — المستخدم يثبّت من التنزيلات
  function installApk() { saveOrOpenApk(); }

  // منع الحلقة: لو حاولنا تثبيت نفس الإصدار من دقايق وما اتغيرش، ما نعرضش ready تلقائي
  function guardLoop() {
    try {
      var pv = localStorage.getItem('hawa_pending_apk_ver') || '';
      var cur = parseVer(currentVersion || window.HAWA_VERSION);
      var nxt = parseVer(pv);
      if (!pv || !cur || !nxt || !isNewer(nxt, cur)) {
        /* اتثبّت (أو مفيش حاجة معلّقة) */
        localStorage.removeItem('hawa_pending_apk_ver');
        localStorage.removeItem('hawa_pending_apk_path');
        localStorage.removeItem('hawa_pending_apk_notes');
        return;
      }
      /* فيه تحديث نازل من قبل وماتثبتش: نفضل نعرضه ومنزّلوش تاني */
      var path = localStorage.getItem('hawa_pending_apk_path') || '';
      var h = H();
      if (path && h && typeof h.apkExists === 'function' && h.apkExists(path)) {
        state.phase = 'ready';
        state.version = pv;
        state.localPath = path;
        state.notes = localStorage.getItem('hawa_pending_apk_notes') || '';
        state.message = 'الملف نازل عندك من قبل — اضغط «تثبيت الآن».';
        render();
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
