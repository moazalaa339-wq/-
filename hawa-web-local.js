/*!
 * Hawa Engine — طبقة المتصفح (تخزين محلي تلقائي)
 * ------------------------------------------------
 * بتقلّد اللي إلكترون والسيرفر بيعملوه، من غير ما تغيّر باقي الكود:
 *   1) /api/fs/*        → ملفات افتراضية داخل IndexedDB (بدل القرص)
 *   2) window.hawaDesktop → قائمة المشاريع، المكتبة، التشغيل، التنقّل بين الصفحات
 * الحذف بيمسح من IndexedDB مباشرة. مفيش مكان تخزين بيتسأل عنه المستخدم.
 * في إلكترون أو أندرويد (Capacitor) الملف ده ما بيعملش حاجة خالص.
 */
(function (global) {
  'use strict';

  if (global.__hawaWebLocal) return;
  if (global.hawaDesktop || global.Capacitor) return;
  global.__hawaWebLocal = true;

  var doc = global.document;
  var loc = global.location;

  var DB_NAME = 'hawa-local-engine';
  var STORE = 'nodes';
  var K_ROOT = 'hawa.web.root';
  var K_PROJECTS = 'hawa.web.projects';
  var K_OPEN = 'hawa.web.openPending';
  var DEFAULT_ROOT = 'projects/_scratch';
  var LIB = 'library';
  var TMP = 'tmp';
  var AUTO = '__auto__.json';
  var LABEL = 'تخزين المتصفح (تلقائي)';

  /* ================= IndexedDB ================= */

  var dbP = null;
  function openDb() {
    if (dbP) return dbP;
    dbP = new Promise(function (resolve, reject) {
      var req = global.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'p' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { dbP = null; reject(req.error); };
    });
    return dbP;
  }

  function unreq(v) {
    return (v && typeof v === 'object' && 'readyState' in v && 'result' in v) ? v.result : v;
  }

  // تنفيذ عمليات في transaction واحدة وانتظار اكتمالها
  function run(mode, fn) {
    return openDb().then(function (d) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction(STORE, mode);
        var s = t.objectStore(STORE);
        var out;
        try { out = fn(s); } catch (e) {
          reject(e);
          try { t.abort(); } catch (_) {}
          return;
        }
        t.oncomplete = function () { resolve(unreq(out)); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error || new Error('IndexedDB abort')); };
      });
    });
  }

  /* ================= مسارات وأسماء ================= */

  function clean(p) {
    var parts = String(p == null ? '' : p).replace(/\\/g, '/').split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var x = parts[i];
      if (x === '' || x === '.') continue;
      if (x === '..') return null;
      out.push(x);
    }
    return out.join('/');
  }

  function safeName(name) {
    return String(name || 'item')
      .replace(/[\\\/:*?"<>|\r\n\t]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'item';
  }

  function parentOf(p) { var i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }

  function ancestorsOf(p) {
    var out = [];
    var cur = parentOf(p);
    while (cur) { out.push(cur); cur = parentOf(cur); }
    return out;
  }

  var MIME = {
    html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8',
    js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
    json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    ico: 'image/x-icon', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
    mp4: 'video/mp4', webm: 'video/webm', glb: 'model/gltf-binary', gltf: 'model/gltf+json',
    wasm: 'application/wasm', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', csv: 'text/csv; charset=utf-8'
  };
  function mimeOf(name) {
    var m = /\.([a-z0-9]+)$/i.exec(name || '');
    return (m && MIME[m[1].toLowerCase()]) || 'application/octet-stream';
  }

  /* ================= نظام الملفات الافتراضي ================= */

  function dirNode(p) { return { p: p, k: 'd', m: Date.now() }; }

  function sameBytes(a, b) {
    if (a.byteLength !== b.byteLength) return false;
    var x = new Uint8Array(a), y = new Uint8Array(b);
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }

  var FS = {
    node: function (p) {
      return run('readonly', function (s) { return s.get(p); });
    },
    hasPrefix: function (p) {
      return run('readonly', function (s) {
        return s.count(global.IDBKeyRange.bound(p + '/', p + '/\uffff'));
      }).then(function (c) { return c > 0; });
    },
    exists: function (p) {
      return FS.node(p).then(function (n) {
        if (n) return true;
        return FS.hasPrefix(p);
      });
    },
    mkdir: function (p) {
      if (!p) return Promise.resolve(true);
      return run('readwrite', function (s) {
        ancestorsOf(p).concat([p]).forEach(function (a) { s.put(dirNode(a)); });
      }).then(function () { return true; });
    },
    writeFile: function (p, body) {
      var name = p.split('/').pop();
      return new Response(body == null ? '' : body).blob().then(function (raw) {
        var blob = new Blob([raw], { type: mimeOf(name) });
        var put = function () {
          return run('readwrite', function (s) {
            ancestorsOf(p).forEach(function (a) { s.put(dirNode(a)); });
            s.put({ p: p, k: 'f', b: blob, s: blob.size, m: Date.now() });
          }).then(function () { return blob.size; });
        };
        // كفاءة: لو الملف موجود بنفس المحتوى ما نكتبوش تاني (الحفظ التلقائي بيكرر الميديا)
        return FS.node(p).then(function (old) {
          if (!old || old.k !== 'f' || old.s !== blob.size || !old.b) return put();
          return Promise.all([old.b.arrayBuffer(), blob.arrayBuffer()]).then(function (r) {
            if (sameBytes(r[0], r[1])) return blob.size;
            return put();
          });
        });
      });
    },
    writeText: function (p, text) { return FS.writeFile(p, String(text)); },
    readFile: function (p) {
      return FS.node(p).then(function (n) { return (n && n.k === 'f') ? n : null; });
    },
    readText: function (p) {
      return FS.readFile(p).then(function (n) { return n ? n.b.text() : null; });
    },
    readJson: function (p) {
      return FS.readText(p).then(function (t) {
        if (t == null) return null;
        try { return JSON.parse(t); } catch (_) { return null; }
      });
    },
    removeFile: function (p) {
      return run('readwrite', function (s) { s.delete(p); }).then(function () { return true; });
    },
    removeTree: function (p) {
      return run('readwrite', function (s) {
        s.delete(global.IDBKeyRange.bound(p + '/', p + '/\uffff'));
        s.delete(p);
      }).then(function () { return true; });
    },
    list: function (dir) {
      var prefix = dir ? dir + '/' : '';
      return run('readonly', function (s) {
        return prefix
          ? s.getAll(global.IDBKeyRange.bound(prefix, prefix + '\uffff'))
          : s.getAll();
      }).then(function (all) {
        var seen = Object.create(null);
        var items = [];
        (all || []).forEach(function (n) {
          if (n.p === dir) return;
          var rest = n.p.slice(prefix.length);
          var i = rest.indexOf('/');
          var name = i < 0 ? rest : rest.slice(0, i);
          if (!name || seen[name]) return;
          seen[name] = true;
          if (i < 0 && n.k === 'f') items.push({ name: name, kind: 'file', size: n.s || 0 });
          else items.push({ name: name, kind: 'directory', size: 0 });
        });
        items.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
        return items;
      });
    },
    // كل الملفات تحت مجلد (للتصدير)
    filesUnder: function (dir) {
      var prefix = dir + '/';
      return run('readonly', function (s) {
        return s.getAll(global.IDBKeyRange.bound(prefix, prefix + '\uffff'));
      }).then(function (all) { return (all || []).filter(function (n) { return n.k === 'f'; }); });
    }
  };

  /* ================= مجلد المشروع الحالي (زي PROJECT_DIR) ================= */

  function root() {
    try { return localStorage.getItem(K_ROOT) || DEFAULT_ROOT; } catch (_) { return DEFAULT_ROOT; }
  }
  function rootPath(rel) {
    var c = clean(rel);
    if (c === null) return null;
    var r = root();
    return c ? (r + '/' + c) : r;
  }

  function jsonRes(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  function fileRes(blob, name) {
    return new Response(blob, {
      status: 200,
      headers: { 'Content-Type': mimeOf(name), 'Cache-Control': 'no-store' }
    });
  }

  // نفس ردود سيرفر http_server.py بالظبط
  function handleFs(url, init) {
    var u = new URL(url, loc.href);
    var ep = u.pathname.replace(/^\/api\/fs\//, '').replace(/\/+$/, '');
    var rel = u.searchParams.get('path') || '';
    var R = root();

    if (ep === 'ping') {
      return FS.mkdir(R)
        .then(function () { return FS.exists(R + '/hawa-project.json'); })
        .then(function (has) { return jsonRes({ ok: true, dir: LABEL + ' · ' + R, exists: !!has }); })
        .catch(errRes);
    }

    var full = rootPath(rel);
    if (full === null) return Promise.resolve(jsonRes({ ok: false, error: 'bad path' }, 400));

    var prep = (ep === 'write' || ep === 'mkdir' || ep === 'wipe') ? FS.mkdir(R) : Promise.resolve();
    return prep.then(function () {
      if (ep === 'list') {
        return FS.exists(full).then(function (ok) {
          if (!ok) return jsonRes({ ok: false, error: 'not found' }, 404);
          return FS.list(full).then(function (items) { return jsonRes({ ok: true, items: items }); });
        });
      }
      if (ep === 'read') {
        return FS.readFile(full).then(function (n) {
          if (!n) return jsonRes({ ok: false, error: 'not found' }, 404);
          return fileRes(n.b, full.split('/').pop());
        });
      }
      if (ep === 'mkdir') {
        return FS.mkdir(full).then(function () { return jsonRes({ ok: true }); });
      }
      if (ep === 'write') {
        if (full === R) return jsonRes({ ok: false, error: 'bad path' }, 400);
        var body = init ? init.body : undefined;
        return FS.writeFile(full, body).then(function (size) { return jsonRes({ ok: true, size: size }); });
      }
      if (ep === 'wipe') {
        return FS.removeTree(R).then(function () { return FS.mkdir(R); }).then(function () { return jsonRes({ ok: true }); });
      }
      if (ep === 'rmdir') {
        if (full === R) return jsonRes({ ok: false, error: 'bad path' }, 400);
        return FS.removeTree(full).then(function () { return jsonRes({ ok: true }); });
      }
      if (ep === 'delete') {
        if (full === R) return jsonRes({ ok: false, error: 'bad path' }, 400);
        return FS.removeFile(full).then(function () { return jsonRes({ ok: true }); });
      }
      if (ep === 'open') {
        // مفيش مستكشف ملفات في المتصفح — بنرجّع المسار بس
        return jsonRes({ ok: true, dir: R });
      }
      return jsonRes({ ok: false, error: 'unknown endpoint' }, 404);
    }).catch(errRes);
  }

  function errRes(e) {
    return jsonRes({ ok: false, error: String((e && e.message) || e) }, 500);
  }

  /* ================= اعتراض fetch ================= */

  var nativeFetch = global.fetch ? global.fetch.bind(global) : null;

  function pathOf(url) {
    try { return new URL(url, loc.href).pathname; } catch (_) { return ''; }
  }

  global.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : ((input && input.url) || String(input));
    var pn = pathOf(url);
    if (pn.indexOf('/api/fs/') === 0) return handleFs(url, init);
    // الأونلاين و VBC محتاجين سيرفر مشترك بين الكمبيوتر والموبايل: بنمرّرهم لـ http_server.py لو شغال
    if (pn.indexOf('/api/lan/') === 0 || pn.indexOf('/api/vr/') === 0) {
      return nativeFetch(input, init).catch(function () {
        return jsonRes({
          ok: false,
          error: 'السيرفر مش شغال — شغّل START_WEB عشان الأونلاين و VBC'
        }, 503);
      });
    }
    return nativeFetch(input, init);
  };

  /* ================= أدوات مساعدة للواجهة ================= */

  function go(page) {
    var target = new URL(page, loc.href).href;
    setTimeout(function () { loc.href = target; }, 0);
    return { ok: true };
  }

  function downloadBlob(blob, name) {
    var a = doc.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    doc.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }

  function pickFile(accept) {
    return new Promise(function (resolve) {
      var inp = doc.createElement('input');
      inp.type = 'file';
      inp.accept = accept;
      inp.style.display = 'none';
      var done = false;
      inp.onchange = function () {
        if (done) return;
        done = true;
        resolve((inp.files && inp.files[0]) || null);
        inp.remove();
      };
      inp.oncancel = function () {
        if (done) return;
        done = true;
        resolve(null);
        inp.remove();
      };
      doc.body.appendChild(inp);
      inp.click();
    });
  }

  var jszipP = null;
  function loadJSZip() {
    if (global.JSZip) return Promise.resolve(global.JSZip);
    if (jszipP) return jszipP;
    jszipP = new Promise(function (resolve, reject) {
      var s = doc.createElement('script');
      s.src = new URL('jszip.min.js', loc.href).href;
      s.onload = function () {
        if (global.JSZip) resolve(global.JSZip);
        else reject(new Error('مكتبة ZIP مش متاحة'));
      };
      s.onerror = function () { reject(new Error('تعذر تحميل مكتبة ZIP')); };
      doc.head.appendChild(s);
    });
    return jszipP;
  }

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function wrap(fn) {
    return function () {
      try {
        return Promise.resolve(fn.apply(null, arguments)).catch(function (e) {
          return { ok: false, error: String((e && e.message) || e) };
        });
      } catch (e) {
        return Promise.resolve({ ok: false, error: String((e && e.message) || e) });
      }
    };
  }

  /* ================= المشاريع ================= */

  function projIndex() {
    try {
      var a = JSON.parse(localStorage.getItem(K_PROJECTS) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (_) { return []; }
  }
  function saveProjIndex(a) {
    try { localStorage.setItem(K_PROJECTS, JSON.stringify(a)); } catch (_) {}
  }
  function touchProject(path) {
    var list = projIndex();
    list.forEach(function (p) { if (p.path === path) p.updatedAt = Date.now(); });
    saveProjIndex(list);
  }
  function projectName(path) {
    var hit = projIndex().filter(function (p) { return p.path === path; })[0];
    return hit ? hit.name : '';
  }

  var README_TXT = function (name) {
    return 'مشروع: ' + name + '\n' +
      'تم إنشاؤه في محرك هوا (نسخة المتصفح).\n' +
      'البيانات محفوظة تلقائياً داخل المتصفح. لو عايز نسخة احتياطية استخدم زر التصدير في قائمة المشاريع.\n';
  };

  function createProjectRecord(name) {
    var nm = String(name || '').trim().slice(0, 80);
    if (!nm) return Promise.reject(new Error('اكتب اسم المشروع'));
    var path = 'projects/' + newId('p-');
    return FS.mkdir(path + '/media')
      .then(function () { return FS.mkdir(path + '/scripts'); })
      .then(function () { return FS.mkdir(path + '/sdefs'); })
      .then(function () { return FS.writeText(path + '/README.txt', README_TXT(nm)); })
      .then(function () {
        var list = projIndex();
        list.unshift({ name: nm, path: path, createdAt: Date.now(), updatedAt: Date.now() });
        saveProjIndex(list);
        return { path: path, name: nm };
      });
  }

  function listProjects() {
    var list = projIndex();
    return Promise.all(list.map(function (p) {
      return FS.exists(p.path).then(function (ok) { return ok ? p : null; });
    })).then(function (arr) {
      var alive = arr.filter(Boolean);
      if (alive.length !== list.length) saveProjIndex(alive);
      alive.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      return { projects: alive };
    });
  }

  function createProject(name) {
    return createProjectRecord(name)
      .then(function (rec) { return { ok: true, path: rec.path, name: rec.name }; })
      .catch(function (e) { return { ok: false, error: String((e && e.message) || e) }; });
  }

  // زي إلكترون: لو مفيش hawa-project.json ننسخ project.json
  function ensureHawaProjectJson(path) {
    return FS.node(path + '/hawa-project.json').then(function (has) {
      if (has) return;
      return FS.readText(path + '/project.json').then(function (t) {
        if (t != null) return FS.writeText(path + '/hawa-project.json', t);
      });
    });
  }

  function openProject(path) {
    return FS.exists(path).then(function (ok) {
      if (!ok) return false;
      return ensureHawaProjectJson(path).then(function () { return true; });
    }).then(function (ok) {
      if (!ok) return { ok: false, error: 'المشروع غير موجود' };
      try {
        localStorage.setItem(K_ROOT, path);
        sessionStorage.setItem(K_OPEN, '1');
      } catch (_) {}
      touchProject(path);
      return go('build.html?desktop=1&project=1&t=' + Date.now());
    });
  }

  function exportProject(path) {
    return loadJSZip().then(function (JSZip) {
      var zip = new JSZip();
      return FS.filesUnder(path).then(function (files) {
        files.forEach(function (n) { zip.file(n.p.slice(path.length + 1), n.b); });
        return zip.generateAsync({ type: 'blob' });
      }).then(function (blob) {
        var nm = projectName(path) || 'hawa-project';
        downloadBlob(blob, safeName(nm) + '.zip');
        return { ok: true };
      });
    });
  }

  function deleteProject(path, deleteDisk) {
    saveProjIndex(projIndex().filter(function (p) { return p.path !== path; }));
    var isProj = /^projects\/[^\/]+$/.test(String(path || ''));
    var step = (deleteDisk && isProj) ? FS.removeTree(path) : Promise.resolve();
    if (deleteDisk && isProj) {
      try {
        if (localStorage.getItem(K_ROOT) === path) localStorage.removeItem(K_ROOT);
      } catch (_) {}
    }
    return step.then(function () { return { ok: true }; });
  }

  function importProject() {
    return pickFile('.zip,.json,application/zip,application/json').then(function (file) {
      if (!file) return { ok: false, error: 'cancelled' };
      var isZip = /\.zip$/i.test(file.name);
      var name = file.name.replace(/\.(zip|json)$/i, '');
      return createProjectRecord(name).then(function (rec) {
        if (isZip) {
          return loadJSZip().then(function (JSZip) { return JSZip.loadAsync(file); }).then(function (zip) {
            var jobs = [];
            zip.forEach(function (rel, entry) {
              if (entry.dir) return;
              var c = clean(rel);
              if (!c) return;
              jobs.push(entry.async('blob').then(function (b) {
                return FS.writeFile(rec.path + '/' + c, b);
              }));
            });
            return Promise.all(jobs);
          }).then(function () { return ensureHawaProjectJson(rec.path); })
          .then(function () { return rec; });
        }
        return file.text()
          .then(function (t) { return FS.writeText(rec.path + '/hawa-project.json', t); })
          .then(function () { return rec; });
      }).then(function (rec) {
        return { ok: true, path: rec.path, name: rec.name };
      });
    }).catch(function (e) {
      return { ok: false, error: String((e && e.message) || e) };
    });
  }

  /* ================= المكتبة (الألعاب) ================= */

  function scanLibrary() {
    var nets = ['offline', 'online'];
    return Promise.all(nets.map(function (net) {
      return FS.list(LIB + '/' + net).then(function (items) {
        return items.filter(function (it) { return it.kind === 'directory'; })
          .map(function (it) { return { net: net, folder: it.name }; });
      }).catch(function () { return []; });
    })).then(function (groups) {
      var entries = [].concat.apply([], groups);
      return Promise.all(entries.map(function (e) {
        var dir = LIB + '/' + e.net + '/' + e.folder;
        return FS.readJson(dir + '/game.json').then(function (gd) {
          if (!gd) return null;
          return FS.readJson(dir + '/meta.json').then(function (m) {
            m = m || {};
            var thumb = (typeof gd.thumbnail === 'string' && gd.thumbnail.indexOf('data:image') === 0) ? gd.thumbnail : '';
            return {
              id: m.id || e.folder,
              name: m.name || gd.name || e.folder,
              playNet: e.net,
              fileName: 'game.json',
              folderName: e.folder,
              relPath: e.net + '/' + e.folder,
              progressEnabled: (typeof gd.progressEnabled === 'boolean' ? gd.progressEnabled : !!(gd.progressScripts && gd.progressScripts.length)),
              description: gd.description != null ? String(gd.description) : '',
              thumbnail: thumb,
              storeFileId: m.storeFileId || gd.storeFileId || '',
              createdAt: m.createdAt || 0
            };
          });
        });
      })).then(function (games) {
        var list = games.filter(Boolean);
        list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
        return list;
      });
    });
  }

  function findGame(id, net) {
    return scanLibrary().then(function (games) {
      var hit = games.filter(function (g) {
        return g.id === id && (!net || g.playNet === net);
      })[0];
      return hit || null;
    });
  }

  function libraryList() {
    return scanLibrary().then(function (games) {
      var onlineCount = games.filter(function (g) { return g.playNet === 'online'; }).length;
      return {
        ok: true,
        games: games,
        onlineCount: onlineCount,
        offlineCount: games.length - onlineCount,
        root: LABEL
      };
    });
  }

  function libraryImport(payload) {
    var data = payload && payload.gameJson;
    if (!data) return Promise.resolve({ ok: false, error: 'لا توجد بيانات لعبة' });
    var net = (payload.playNet === 'online') ? 'online' : 'offline';
    var name = payload.name || data.name || 'لعبة';
    var id = newId('g-');
    var dir = LIB + '/' + net + '/' + safeName(name) + ' - ' + id.slice(-5);
    return FS.mkdir(dir)
      .then(function () { return FS.writeText(dir + '/game.json', JSON.stringify(data)); })
      .then(function () {
        return FS.writeText(dir + '/meta.json', JSON.stringify({ id: id, name: name, playNet: net, createdAt: Date.now() }));
      })
      .then(function () { return { ok: true, id: id, name: name, playNet: net }; });
  }

  function libraryDelete(id) {
    return findGame(id).then(function (g) {
      if (!g) return { ok: false, error: 'اللعبة غير موجودة' };
      return FS.removeTree(LIB + '/' + g.relPath).then(function () { return { ok: true }; });
    });
  }

  function progDir(g) { return LIB + '/' + g.relPath + '/progress'; }

  function wrapProgress(data, name, auto) {
    return {
      _hawa_progress: 1,
      name: name || 'تقدم',
      playerName: (data && data.playerName) || '',
      exportedAt: new Date().toISOString(),
      auto: !!auto,
      data: data
    };
  }
  function unwrapProgress(o) {
    return (o && o._hawa_progress) ? o.data : o;
  }

  function listProgressFor(g) {
    var dir = progDir(g);
    return FS.list(dir).catch(function () { return []; }).then(function (items) {
      var files = items.filter(function (i) { return i.kind === 'file' && /\.json$/i.test(i.name); });
      return Promise.all(files.map(function (f) {
        return FS.readJson(dir + '/' + f.name).then(function (o) {
          var w = (o && o._hawa_progress) ? o : null;
          return {
            file: f.name,
            name: (w && w.name) || f.name.replace(/\.json$/i, ''),
            playerName: (w && w.playerName) || '',
            exportedAt: (w && w.exportedAt) || '',
            mtime: (w && w.exportedAt) ? Date.parse(w.exportedAt) || 0 : 0,
            isAuto: f.name === AUTO
          };
        });
      })).then(function (list) {
        list.sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); });
        var latest = list.length ? list[0].file : '';
        return {
          ok: true,
          latest: latest,
          progresses: list.map(function (x) {
            return {
              file: x.file, name: x.name, playerName: x.playerName, exportedAt: x.exportedAt,
              mtime: x.mtime, isLatest: x.file === latest, isAuto: x.isAuto
            };
          })
        };
      });
    });
  }

  function libraryListProgress(id) {
    return findGame(id).then(function (g) {
      if (!g) return { ok: false, error: 'اللعبة غير موجودة', progresses: [] };
      return listProgressFor(g);
    });
  }

  function saveProgressFor(g, name, data, auto) {
    var file = auto ? AUTO : (safeName(name || 'تقدم') + ' - ' + Date.now().toString(36) + '.json');
    return FS.writeText(progDir(g) + '/' + file, JSON.stringify(wrapProgress(data, name, auto)))
      .then(function () { return { ok: true, file: file, name: name || 'تقدم' }; });
  }

  function librarySaveProgress(id, name, data, auto) {
    if (!data) return Promise.resolve({ ok: false, error: 'بيانات ناقصة' });
    var pick = id
      ? findGame(id)
      : findGame(String((data && data.projectId) || '')).then(function (g) {
          return g || findGame(String(name || ''));
        });
    return pick.then(function (g) {
      if (!g) return { ok: false, error: 'لا يوجد معرف لعبة' };
      return saveProgressFor(g, name, data, !!auto);
    });
  }

  function libraryReadProgress(id, file) {
    return findGame(id).then(function (g) {
      if (!g) return { ok: false, error: 'اللعبة غير موجودة' };
      return FS.readJson(progDir(g) + '/' + file).then(function (o) {
        if (o == null) return { ok: false, error: 'الملف غير موجود' };
        return { ok: true, data: unwrapProgress(o) };
      });
    });
  }

  function libraryImportProgressFile(id, name) {
    return pickFile('.json,application/json').then(function (file) {
      if (!file) return { ok: false, error: 'cancelled' };
      return file.text().then(function (t) {
        var data;
        try { data = JSON.parse(t); } catch (_) { return { ok: false, error: 'ملف غير صالح' }; }
        if (!data || typeof data !== 'object') return { ok: false, error: 'ملف غير صالح' };
        return findGame(id).then(function (g) {
          if (!g) return { ok: false, error: 'لا يوجد معرف لعبة' };
          var disp = name || data.name || file.name.replace(/\.json$/i, '');
          return saveProgressFor(g, disp, data, false);
        });
      });
    });
  }

  function libraryPlay(id, mode, progressFile) {
    var net = mode === 'online' ? 'online' : 'offline';
    return findGame(id).then(function (g) {
      if (!g) return { ok: false, error: 'اللعبة غير موجودة' };
      return Promise.all([
        FS.readJson(LIB + '/' + g.relPath + '/game.json'),
        progressFile ? FS.readJson(progDir(g) + '/' + progressFile) : Promise.resolve(null)
      ]).then(function (r) {
        var gameData = r[0];
        var prog = unwrapProgress(r[1]);
        if (!gameData) return { ok: false, error: 'ملف اللعبة غير موجود أو تالف' };
        var meta = {
          mode: net, id: g.id, at: Date.now(), progressFile: progressFile || '',
          hasProgress: !!prog, fresh: !progressFile, lib: true,
          playerName: (prog && prog.playerName) || 'لاعب'
        };
        return Promise.all([
          FS.writeText(TMP + '/lib-pending.json', JSON.stringify({
            gameJson: gameData, mode: net, id: g.id, progress: prog || null, progressFile: progressFile || ''
          })),
          FS.writeText(TMP + '/play-pending.json', JSON.stringify({
            game: gameData, meta: meta,
            flags: { lib: true, libId: g.id, clearProgress: !prog, at: Date.now() },
            progress: prog || null
          }))
        ]).then(function () {
          if (net === 'online') {
            return go('game.html?desktop=1&lib=1&auto=online&gid=' + encodeURIComponent(g.id) + '&t=' + Date.now());
          }
          return go('play.html?desktop=1&lib=1&t=' + Date.now());
        });
      });
    });
  }

  function libraryPending() {
    return FS.readJson(TMP + '/lib-pending.json').then(function (o) {
      if (!o) return { ok: false };
      return Object.assign({ ok: true }, o);
    });
  }
  function libraryClearPending() {
    return Promise.all([FS.removeFile(TMP + '/lib-pending.json'), FS.removeFile(TMP + '/play-pending.json')])
      .then(function () { return { ok: true }; });
  }

  /* ================= تشغيل اللعبة (play:prepare / play:pending) ================= */

  function playPrepare(payload) {
    payload = payload || {};
    var prog = payload.progress || null;
    var obj = {
      game: payload.game || null,
      meta: payload.meta || null,
      flags: { lib: !!payload.lib, libId: payload.libId || '', clearProgress: !prog, at: Date.now() },
      progress: prog
    };
    return FS.writeText(TMP + '/play-pending.json', JSON.stringify(obj)).then(function () { return { ok: true }; });
  }

  function playPending() {
    return FS.readJson(TMP + '/play-pending.json').then(function (o) {
      if (!o) return { ok: false };
      return { ok: true, game: o.game, meta: o.meta, flags: o.flags || {}, progress: o.progress || null };
    });
  }

  /* ================= جسر hawaDesktop ================= */

  var NO_STORE = 'المتجر (تحميل من Google Drive) غير متاح في نسخة المتصفح حالياً';

  var bridge = {
    // ---- التنقّل بين الصفحات (زي نوافذ إلكترون) ----
    openMyGames: wrap(function () { return go('my-games.html?desktop=1'); }),
    returnMyGames: wrap(function () { return go('my-games.html?desktop=1'); }),
    openPlayMode: wrap(function () { return go('my-games.html?desktop=1'); }),
    openProjectsMode: wrap(function () { return go('projects.html?desktop=1'); }),
    openStoreMode: wrap(function () { return go('store.html?desktop=1'); }),
    openModeSelect: wrap(function () { return go('index.html?desktop=1&intro=1'); }),
    openQuickPlay: wrap(function () { return go('play.html?desktop=1'); }),
    playOpen: wrap(function (url) { return go(url || 'play.html?desktop=1'); }),

    // ---- المشاريع ----
    listProjects: wrap(listProjects),
    createProject: wrap(createProject),
    pickDirectory: wrap(function () { return LABEL; }),
    importProject: wrap(importProject),
    openProject: wrap(function (path) { return openProject(path); }),
    openProjectFolder: wrap(function (path) { return exportProject(path); }),
    deleteProject: wrap(function (path, deleteDisk) { return deleteProject(path, deleteDisk); }),

    // ---- المكتبة ----
    libraryGetRoot: wrap(function () { return { path: LABEL }; }),
    libraryPickRoot: wrap(function () { return { ok: false, error: 'مكان التخزين تلقائي داخل المتصفح' }; }),
    libraryList: wrap(libraryList),
    libraryGetAbout: wrap(function (id) {
      return findGame(id).then(function (g) { return g ? { ok: true, meta: g } : { ok: false, error: 'غير موجودة' }; });
    }),
    libraryImport: wrap(libraryImport),
    libraryDelete: wrap(libraryDelete),
    libraryOpenStorage: wrap(function () { return { ok: false, error: 'التخزين داخل المتصفح — مفيش مجلد تفتحه' }; }),
    libraryListProgressByGameName: wrap(function (name, playNet) {
      return scanLibrary().then(function (games) {
        var g = games.filter(function (x) { return x.name === name && (!playNet || x.playNet === playNet); })[0];
        if (!g) return { ok: true, progresses: [], latest: '' };
        return listProgressFor(g);
      });
    }),
    libraryMove: wrap(function () { return { ok: false, error: 'التخزين تلقائي — مفيش نقل' }; }),
    libraryMoveAllPrompt: wrap(function () { return { ok: false, error: 'التخزين تلقائي — مفيش نقل' }; }),
    libraryPlay: wrap(libraryPlay),
    libraryPending: wrap(libraryPending),
    libraryClearPending: wrap(libraryClearPending),
    libraryListProgress: wrap(libraryListProgress),
    librarySaveProgress: wrap(librarySaveProgress),
    libraryImportProgressFile: wrap(libraryImportProgressFile),
    libraryUploadProgress: wrap(libraryImportProgressFile),
    libraryReadProgress: wrap(libraryReadProgress),

    // ---- تشغيل ----
    playPrepare: wrap(playPrepare),
    playPending: wrap(playPending),

    // ---- المتجر (يحتاج إلكترون) ----
    storeList: wrap(function () { return { ok: false, error: NO_STORE }; }),
    storeSetApiKey: wrap(function () { return { ok: false, error: NO_STORE }; }),
    storeSetScriptUrl: wrap(function () { return { ok: false, error: NO_STORE }; }),
    storeGetScriptUrl: wrap(function () { return { ok: false, error: NO_STORE }; }),
    storeDownload: wrap(function () { return { ok: false, error: NO_STORE }; }),
    storeReadTemp: wrap(function () { return { ok: false, error: NO_STORE }; }),
    storeImportDownloaded: wrap(function () { return { ok: false, error: NO_STORE }; }),
    storeDownloadPause: wrap(function () { return { ok: false }; }),
    storeDownloadResume: wrap(function () { return { ok: false }; }),
    storeDownloadCancel: wrap(function () { return { ok: false }; }),
    onStoreDownloadProgress: function () { return function () {}; },

    // ---- ألعاب قديمة / نظام ----
    listGames: wrap(function () { return { games: [] }; }),
    importGame: wrap(function () { return { ok: false, error: 'cancelled' }; }),
    openGame: wrap(function () { return { ok: true }; }),
    deleteGame: wrap(function () { return { ok: true }; }),
    revealGame: wrap(function () { return { ok: false, error: 'التخزين داخل المتصفح' }; }),
    getVersion: wrap(function () { return '2.89.1-web'; }),
    quitApp: wrap(function () { try { global.close(); } catch (_) {} return { ok: true }; }),
    minimizeWindow: wrap(function () { return { ok: true }; }),
    closeWindow: wrap(function () { try { global.close(); } catch (_) {} return { ok: true }; }),
    displayHz: wrap(function () { return 0; }),
    saveTextFile: wrap(function (name, text) {
      downloadBlob(new Blob([String(text || '')], { type: 'text/plain;charset=utf-8' }), safeName(name || 'file.txt'));
      return { ok: true };
    })
  };

  global.hawaDesktop = bridge;

  /* ================= تنفيذ فتح المشروع داخل صفحة البناء ================= */

  function readJsonApi(p) {
    return fetch('/api/fs/read?path=' + encodeURIComponent(p), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) {
        if (t == null) return null;
        try { return JSON.parse(t); } catch (_) { return null; }
      })
      .catch(function () { return null; });
  }

  function blobToDataUrl(blob, mime) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(new Blob([blob], { type: mime }));
    });
  }

  // نفس منطق projects:open في إلكترون: يقرأ المشروع ويطبّقه على المحرك بعد التحميل
  function runPendingProjectOpen() {
    var flag = null;
    try {
      flag = sessionStorage.getItem(K_OPEN);
      sessionStorage.removeItem(K_OPEN);
    } catch (_) {}
    if (flag !== '1') return;
    if (!/build\.html$/i.test(loc.pathname)) return;

    var apply = function () {
      setTimeout(async function () {
        try {
          var data = await readJsonApi('hawa-project.json');
          if (!data) data = await readJsonApi('project.json');
          if (!data) return;
          if (data.media && typeof data.media === 'object') {
            var ids = Object.keys(data.media);
            for (var i = 0; i < ids.length; i++) {
              var id = ids[i];
              var m = data.media[id];
              if (!m) continue;
              if (m.data && String(m.data).indexOf('data:') === 0) continue;
              var safe = String(m.name || id || 'file').replace(/[^\w\u0600-\u06FF.\-]+/g, '_').slice(0, 80) || 'file';
              var cands = [m.file, 'media/' + id + '_' + safe, 'media/' + id + '_' + (m.name || id)].filter(Boolean);
              for (var c = 0; c < cands.length; c++) {
                try {
                  var rr = await fetch('/api/fs/read?path=' + encodeURIComponent(cands[c]), { cache: 'no-store' });
                  if (!rr.ok) continue;
                  var blob = await rr.blob();
                  var mime = m.mime || blob.type || 'application/octet-stream';
                  m.data = await blobToDataUrl(blob, mime);
                  m.mime = mime;
                  break;
                } catch (_) {}
              }
            }
          }
          if (typeof global.loadData === 'function') {
            global.loadData(data, false);
            try { if (typeof global.chg === 'function') global.chg(); } catch (_) {}
            try { if (typeof global.tip === 'function') global.tip('✔ تم تحميل المشروع'); } catch (_) {}
          }
        } catch (e) {
          console.error('[hawa-web] load project', e);
        }
      }, 800);
    };

    if (doc.readyState === 'complete') apply();
    else global.addEventListener('load', apply);
  }

  /* ================= تجربة البرنامج (PWA) ================= */

  /* ===== نسخة تجريبية: المتجر و Hawa Editor مش متاحين حالياً ===== */
  var TRIAL_MSG = 'غير متاح حالياً في النسخة التجريبية';

  function trialNotice(title, text) {
    var old = doc.getElementById('hawa-trial-notice');
    if (old) old.remove();
    var box = doc.createElement('div');
    box.id = 'hawa-trial-notice';
    box.setAttribute('style',
      'position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;' +
      'background:rgba(0,0,0,.6);font-family:Cairo,Tahoma,sans-serif;direction:rtl');
    box.innerHTML =
      '<div style="max-width:380px;margin:16px;padding:22px 20px;border-radius:16px;background:#14101a;' +
      'border:1px solid rgba(251,191,36,.35);color:#f4efe4;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.5)">' +
      '<div style="font-size:34px;margin-bottom:8px">🧪</div>' +
      '<div style="font:900 17px Cairo,Tahoma,sans-serif;color:#fde68a;margin-bottom:8px"></div>' +
      '<div style="font:600 14px Cairo,Tahoma,sans-serif;line-height:1.7;color:#d6cfe0;margin-bottom:16px"></div>' +
      '<button type="button" style="border:0;border-radius:10px;padding:9px 22px;background:#fbbf24;color:#1c1005;' +
      'font:800 14px Cairo,Tahoma,sans-serif;cursor:pointer">تمام</button></div>';
    box.querySelector('div > div:nth-child(2)').textContent = title;
    box.querySelector('div > div:nth-child(3)').textContent = text;
    box.querySelector('button').onclick = function () { box.remove(); };
    box.addEventListener('click', function (e) { if (e.target === box) box.remove(); });
    doc.body.appendChild(box);
  }

  function setupTrialFeatures() {
    var storePage = /store\.html$/i.test(loc.pathname);
    if (storePage) {
      doc.body.innerHTML =
        '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;' +
        'background:#0a0806;color:#fef3c7;font-family:Cairo,Tahoma,sans-serif;direction:rtl;text-align:center">' +
        '<div style="max-width:420px"><div style="font-size:48px;margin-bottom:10px">🏪</div>' +
        '<h2 style="color:#fde68a;margin-bottom:10px">المتجر غير متاح</h2>' +
        '<p style="line-height:1.8;color:#d6cfe0">المتجر غير متاح حالياً لأن هذه نسخة تجريبية.<br>' +
        'تقدر تستخدم الصفحات التانية زي المشاريع ومكتبة الألعاب.</p>' +
        '<a href="index.html" style="display:inline-block;margin-top:14px;padding:10px 20px;border-radius:10px;' +
        'background:#fbbf24;color:#1c1005;font-weight:800;text-decoration:none">الرجوع للرئيسية</a></div></div>';
      return;
    }
    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var store = t.closest('a[href*="store.html"], #btn-store');
      if (store) {
        e.preventDefault(); e.stopImmediatePropagation();
        trialNotice('المتجر', 'المتجر ' + TRIAL_MSG + '.');
        return;
      }
      var editor = t.closest('[data-sec="video"], #secVideo');
      if (editor) {
        e.preventDefault(); e.stopImmediatePropagation();
        trialNotice('Hawa Editor', 'Hawa Editor ' + TRIAL_MSG + '.');
      }
    }, true);
  }

  /* ===== قفل الدراع والتقدم والـ VBC في النسخة التجريبية ===== */
  var LOCKED_SEL = '#bPadRail, #bProgressRail, #bsVrRow, #secVr, [data-m-vr], #secProgress, #dockSecProgress, #mSecProgress';
  var LOCK_MSG = 'الدراع والتقدم والـ VBC لن تعمل في النسخة التجريبية';

  function setupFeatureLocks() {
    var st = doc.createElement('style');
    st.id = 'hawa-trial-lock';
    st.textContent = 'body #bPadRail, body #bProgressRail, body #bsVrRow, body #secVr, body [data-m-vr]' +
      '{opacity:.45 !important;cursor:not-allowed !important;filter:grayscale(.7) !important}';
    doc.head.appendChild(st);
    var block = function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (!t.closest(LOCKED_SEL)) return;
      e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
      if (e.type === 'click') trialNotice('نسخة تجريبية', LOCK_MSG + '.');
    };
    ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (ev) {
      doc.addEventListener(ev, block, true);
    });
  }

  // في إعدادات البناء: تنبيه واضح فوق الصفوف المقفولة
  global.HawaTrialSettings = function (ov) {
    var panel = ov.querySelector('#buildSetPanel');
    if (!panel || panel.querySelector('[data-trial-note]')) return;
    var note = doc.createElement('div');
    note.setAttribute('data-trial-note', '1');
    note.setAttribute('style', 'font:700 12px Cairo,Tahoma,sans-serif;color:#f59e0b;margin:8px 0;line-height:1.6');
    note.textContent = '🔒 ' + LOCK_MSG + '.';
    var actions = panel.querySelector('.bs-actions');
    if (actions) panel.insertBefore(note, actions); else panel.appendChild(note);
  };

  function hideBrowserPickerOnProjects() {
    if (!/projects\.html$/i.test(loc.pathname)) return;
    var st = doc.createElement('style');
    st.textContent = '#btn-pick{display:none!important}';
    doc.head.appendChild(st);
  }

  function setupShell() {
    try {
      if (global.navigator.storage && global.navigator.storage.persist) {
        global.navigator.storage.persist().catch(function () {});
      }
    } catch (_) {}

    var secure = loc.protocol === 'https:' || loc.hostname === 'localhost' || loc.hostname === '127.0.0.1';
    if ('serviceWorker' in global.navigator && secure) {
      global.navigator.serviceWorker.register(new URL('sw.js', loc.href).href).catch(function () {});
    }

    hideBrowserPickerOnProjects();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', setupFeatureLocks);
    else setupFeatureLocks();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', setupTrialFeatures);
    else setupTrialFeatures();
  }

  /* ===== لعبة تجريبية جاهزة في المكتبة الأوفلاين (تتضاف مرة واحدة) ===== */
  var TRIAL_SEED_KEY = 'hawa.web.seed.parkour-trial.v1';
  function seedTrialGame() {
    try { if (localStorage.getItem(TRIAL_SEED_KEY)) return; } catch (_) { return; }
    fetch(new URL('parkour-trial.json', loc.href).href, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (g) {
        if (!g) return null;
        // مفيش تقدم في النسخة دي (حماية إضافية حتى لو الملف اتعدّل)
        g.progressEnabled = false; g.progressScripts = []; g.progressFolders = {};
        return libraryImport({ name: g.name, playNet: 'offline', gameJson: g });
      })
      .then(function (r) {
        if (r && r.ok) { try { localStorage.setItem(TRIAL_SEED_KEY, '1'); } catch (_) {} }
      })
      .catch(function () {});
  }

  setupShell();
  runPendingProjectOpen();
  setTimeout(seedTrialGame, 1500);
})(window);
