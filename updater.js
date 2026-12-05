'use strict';
/**
 * Hawa Engine — electron-updater wrapper
 * يوفر فحص/تنزيل/تثبيت التحديث مع تقدم بالميجا وإلغاء، وإعادة تشغيل تلقائية.
 */
const { app, ipcMain, BrowserWindow } = require('electron');
const path = require('path');

let autoUpdater = null;
let status = {
  state: 'idle', // idle | checking | available | downloading | downloaded | not-available | error | dev
  version: '',
  currentVersion: app.getVersion(),
  percent: 0,
  transferred: 0,
  total: 0,
  message: '',
  notes: '',
  manual: false
};
let listeners = new Set();
let inited = false;
let downloading = false;
let cancelRequested = false;

/* ملاحظات الإصدار من GitHub (info.releaseNotes: نص أو مصفوفة) → نص عادي */
function notesText(info) {
  try {
    let n = info && info.releaseNotes;
    if (Array.isArray(n)) n = n.map((x) => (x && x.note) || '').join('\n\n');
    n = String(n || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d)>/gi, '\n').replace(/<li>/gi, '• ').replace(/<[^>]+>/g, '');
    n = n.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    n = n.replace(/\n{3,}/g, '\n\n').trim();
    if (/^Hawa Engine v?\d+\.\d+\.\d+$/i.test(n)) return '';
    return n.length > 1200 ? n.slice(0, 1200) + '…' : n;
  } catch (_) { return ''; }
}

/* مفيش ريليس/ملف تحديث على GitHub = مش خطأ، يعني «لا يوجد تحديثات حالياً» */
function isNoRelease(msg) {
  return !status.version && /\b404\b|no published versions|unable to find latest|cannot find latest|latest(-mac|-linux)?\.yml|not found/i.test(String(msg || ''));
}
function setErr(msg, extra) {
  if (isNoRelease(msg)) {
    setStatus(Object.assign({ state: 'not-available', version: '', message: '', percent: 0, transferred: 0, total: 0 }, extra || {}));
  } else {
    setStatus(Object.assign({ state: 'error', message: msg }, extra || {}));
  }
}

function broadcast() {
  const snap = Object.assign({}, status);
  for (const wc of listeners) {
    try {
      if (!wc.isDestroyed()) wc.send('updater:status', snap);
    } catch (_) {}
  }
  // أرسل لكل النوافذ كمان
  try {
    BrowserWindow.getAllWindows().forEach((w) => {
      try {
        if (w && w.webContents && !w.webContents.isDestroyed()) {
          w.webContents.send('updater:status', snap);
        }
      } catch (_) {}
    });
  } catch (_) {}
}

function setStatus(partial) {
  Object.assign(status, partial || {});
  broadcast();
}

function isPackaged() {
  return !!(app && app.isPackaged);
}

function loadAutoUpdater() {
  if (autoUpdater) return autoUpdater;
  try {
    const mod = require('electron-updater');
    autoUpdater = mod.autoUpdater;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowDowngrade = false;
    autoUpdater.logger = null;
    return autoUpdater;
  } catch (e) {
    console.warn('[updater] electron-updater مش متاح:', e && e.message);
    return null;
  }
}

function wireEvents(au) {
  if (!au || au.__hawaWired) return;
  au.__hawaWired = true;

  au.on('checking-for-update', () => {
    setStatus({ state: 'checking', message: '', percent: 0, transferred: 0, total: 0 });
  });

  au.on('update-available', (info) => {
    const ver = (info && (info.version || info.releaseName)) || '';
    setStatus({
      state: 'available',
      version: String(ver),
      notes: notesText(info),
      message: '',
      percent: 0,
      transferred: 0,
      total: 0
    });
  });

  au.on('update-not-available', () => {
    setStatus({
      state: 'not-available',
      version: '',
      message: '',
      percent: 0,
      transferred: 0,
      total: 0
    });
  });

  au.on('download-progress', (p) => {
    if (cancelRequested) return;
    const percent = Math.max(0, Math.min(100, Math.round((p && p.percent) || 0)));
    const transferred = Math.max(0, Math.round((p && p.transferred) || 0));
    const total = Math.max(0, Math.round((p && p.total) || 0));
    setStatus({
      state: 'downloading',
      percent,
      transferred,
      total,
      message: ''
    });
  });

  au.on('update-downloaded', (info) => {
    downloading = false;
    cancelRequested = false;
    const ver = (info && (info.version || info.releaseName)) || status.version || '';
    setStatus({
      state: 'downloaded',
      version: String(ver),
      notes: notesText(info) || status.notes || '',
      percent: 100,
      message: ''
    });
  });

  au.on('error', (err) => {
    downloading = false;
    const msg = (err && (err.message || String(err))) || 'خطأ غير معروف';
    // لو المستخدم ألغى، منعتبرها idle مش error
    if (cancelRequested || /cancel|abort/i.test(msg)) {
      cancelRequested = false;
      setStatus({
        state: status.version ? 'available' : 'idle',
        percent: 0,
        transferred: 0,
        total: 0,
        message: 'تم إلغاء التنزيل'
      });
      return;
    }
    setErr(msg, { percent: 0 });
  });
}

function init() {
  if (inited) return;
  inited = true;
  status.currentVersion = app.getVersion();

  if (!isPackaged()) {
    setStatus({
      state: 'dev',
      message: 'التحديث التلقائي مش شغال في وضع التطوير.',
      currentVersion: app.getVersion()
    });
    return;
  }

  const au = loadAutoUpdater();
  if (!au) {
    setStatus({ state: 'error', message: 'مكتبة التحديث غير متاحة' });
    return;
  }
  wireEvents(au);

  // فحص تلقائي صامت بعد التشغيل
  try {
    status.manual = false;
    au.checkForUpdates().catch((e) => {
      setErr((e && e.message) || String(e), { manual: false });
    });
  } catch (e) {
    setErr((e && e.message) || String(e), { manual: false });
  }
}

async function check(manual) {
  status.manual = !!manual;
  status.currentVersion = app.getVersion();

  if (!isPackaged()) {
    setStatus({
      state: 'dev',
      message: 'التحديث التلقائي مش شغال في وضع التطوير.',
      manual: !!manual
    });
    return status;
  }

  const au = loadAutoUpdater();
  if (!au) {
    setStatus({ state: 'error', message: 'مكتبة التحديث غير متاحة', manual: !!manual });
    return status;
  }
  wireEvents(au);

  try {
    setStatus({ state: 'checking', message: '', percent: 0, transferred: 0, total: 0, manual: !!manual });
    await au.checkForUpdates();
  } catch (e) {
    setErr((e && e.message) || String(e), { manual: !!manual });
  }
  return status;
}

async function download() {
  if (!isPackaged()) {
    setStatus({ state: 'dev', message: 'لا يمكن التنزيل في وضع التطوير', manual: true });
    return status;
  }
  const au = loadAutoUpdater();
  if (!au) {
    setStatus({ state: 'error', message: 'مكتبة التحديث غير متاحة', manual: true });
    return status;
  }
  wireEvents(au);

  if (downloading) return status;
  downloading = true;
  cancelRequested = false;

  try {
    setStatus({
      state: 'downloading',
      percent: 0,
      transferred: 0,
      total: 0,
      message: '',
      manual: true
    });
    await au.downloadUpdate();
  } catch (e) {
    downloading = false;
    if (cancelRequested) {
      cancelRequested = false;
      setStatus({
        state: status.version ? 'available' : 'idle',
        percent: 0,
        transferred: 0,
        total: 0,
        message: 'تم إلغاء التنزيل',
        manual: true
      });
    } else {
      setStatus({
        state: 'error',
        message: (e && e.message) || String(e),
        manual: true
      });
    }
  }
  return status;
}

function cancelDownload() {
  cancelRequested = true;
  downloading = false;
  // electron-updater مفيش API رسمي قوي للإلغاء؛ نوقف الحالة ونرجع available
  setStatus({
    state: status.version ? 'available' : 'idle',
    percent: 0,
    transferred: 0,
    total: 0,
    message: 'تم إلغاء التنزيل',
    manual: true
  });
  return status;
}

function install() {
  if (!isPackaged()) return { ok: false, reason: 'dev' };
  const au = loadAutoUpdater();
  if (!au) return { ok: false, reason: 'no-updater' };

  // يقفل البرنامج ويثبت ويعيد الفتح تلقائياً
  try {
    setStatus({ state: 'installing', message: 'جاري تثبيت التحديث… سيتم إغلاق المحرك وإعادة فتحه.' });
    // isSilent=true → المثبت يشتغل في الخلفية بدون واجهة
    // isForceRunAfter=true → بعد ما يخلص التثبيت المحرك يفتح لوحده
    setTimeout(() => {
      try {
        // true, true = silent + force run after install
        au.quitAndInstall(true, true);
      } catch (e) {
        console.warn('[updater] quitAndInstall silent failed, retry non-silent', e);
        try {
          au.quitAndInstall(false, true);
        } catch (e2) {
          console.warn('[updater] quitAndInstall', e2);
          try { app.quit(); } catch (_) {}
        }
      }
    }, 500);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: (e && e.message) || String(e) };
  }
}

function getStatus() {
  status.currentVersion = app.getVersion();
  return Object.assign({}, status);
}

function registerIpc() {
  ipcMain.handle('updater:getStatus', () => getStatus());
  ipcMain.handle('updater:check', async (_e, manual) => check(manual !== false));
  ipcMain.handle('updater:download', async () => download());
  ipcMain.handle('updater:cancel', async () => cancelDownload());
  ipcMain.handle('updater:install', async () => install());

  ipcMain.on('updater:subscribe', (e) => {
    try {
      if (e.sender) listeners.add(e.sender);
      e.sender.send('updater:status', getStatus());
    } catch (_) {}
  });
}

module.exports = {
  init,
  registerIpc,
  check,
  download,
  cancelDownload,
  install,
  getStatus
};
