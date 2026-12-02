/* Hawa Engine — التحديث التلقائي (electron-updater + GitHub Releases)
 * البرنامج بيفحص الإصدارات الجديدة عند التشغيل، ويسأل اللاعب يحدّث ولا لاء.
 * بيشتغل بس في النسخة المنصبة (app.isPackaged)، ومش بيشتغل في وضع التطوير.
 */
const { app, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let autoUpdater = null;
let busy = false;

function readUpdateConfig() {
  try {
    const p = path.join(__dirname, 'update-config.json');
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (_) {
    return null;
  }
}

function init() {
  if (!app.isPackaged) return;
  try {
    autoUpdater = require('electron-updater').autoUpdater;
  } catch (e) {
    console.warn('[updater] electron-updater غير متاح:', e.message);
    return;
  }

  const cfg = readUpdateConfig();
  if (cfg && cfg.owner && cfg.repo) {
    autoUpdater.setFeedURL({ provider: 'github', owner: cfg.owner, repo: cfg.repo });
  }

  autoUpdater.autoDownload = false;          // اللاعب هو اللي يقرر
  autoUpdater.autoInstallOnAppQuit = true;
  // سجل التحديث في ملف على جهاز اللاعب (مكان البيانات): updater.log
  const logFile = path.join(app.getPath('userData'), 'updater.log');
  const fileLog = (...a) => {
    try {
      const line = new Date().toISOString() + ' ' + a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + '\n';
      fs.appendFileSync(logFile, line);
    } catch (_) {}
  };
  fileLog('--- بدء الفحص | الإصدار الحالي:', app.getVersion(), '| feed:', cfg || 'من إعدادات البناء');
  autoUpdater.logger = {
    info: (...a) => fileLog('[info]', ...a),
    warn: (...a) => fileLog('[warn]', ...a),
    error: (...a) => fileLog('[error]', ...a),
    debug: () => {},
  };
  autoUpdater.on('checking-for-update', () => fileLog('checking for update'));
  autoUpdater.on('update-not-available', (i) => fileLog('no update. latest =', i && i.version));
  autoUpdater.on('download-progress', (p) => fileLog('downloading', Math.round(p.percent) + '%'));

  autoUpdater.on('error', (e) => { console.warn('[updater] خطأ:', e && e.message); fileLog('[error event]', e && e.message); });

  autoUpdater.on('update-available', async (info) => {
    if (busy) return;
    busy = true;
    try {
      const r = await dialog.showMessageBox({
        type: 'info',
        title: 'Hawa Engine',
        message: 'فيه تحديث جديد للبرنامج: ' + info.version,
        detail: 'لو وافقت هيتنزل التحديث، وبعدها تعيد تشغيل البرنامج عشان يتطبق.',
        buttons: ['تحديث الآن', 'لاحقاً'],
        defaultId: 0,
        cancelId: 1,
      });
      if (r.response === 0) {
        await autoUpdater.downloadUpdate();
      }
    } catch (e) {
      console.warn('[updater] فشل التنزيل:', e && e.message);
    } finally {
      busy = false;
    }
  });

  autoUpdater.on('update-downloaded', async () => {
    const r = await dialog.showMessageBox({
      type: 'info',
      title: 'Hawa Engine',
      message: 'التحديث اتنزل.',
      detail: 'البرنامج هيتقفل ويتفتح تاني بالإصدار الجديد.',
      buttons: ['إعادة التشغيل والتحديث', 'لاحقاً'],
      defaultId: 0,
      cancelId: 1,
    });
    if (r.response === 0) autoUpdater.quitAndInstall();
  });

  autoUpdater.checkForUpdates().catch((e) => console.warn('[updater] تعذر الفحص:', e && e.message));
}

module.exports = { init };
