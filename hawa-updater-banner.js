/* Hawa Engine — شريط التحديث في شاشة اختيار الوضع / الصفحة الرئيسية.
 * بيعرض حالة التحديث من window.hawaDesktop.updater.
 * زر واضح في الأسفل: فحص التحديثات، تنزيل مع تقدم بالميجا + إلغاء، ثم تثبيت تلقائي.
 */
(function () {
  'use strict';
  var api = window.hawaDesktop && window.hawaDesktop.updater;
  if (!api) return;

  var css = [
    '#hawaUpd{position:fixed;left:50%;bottom:72px;transform:translate(-50%,24px);opacity:0;pointer-events:none;',
    'z-index:2147483000;width:min(560px,92vw);background:#14101a;border:1px solid rgba(255,190,61,.55);',
    'border-radius:14px;padding:14px 16px;box-shadow:0 12px 32px rgba(0,0,0,.55);color:#f4efe4;',
    'font:14px/1.6 Cairo,Tahoma,"Segoe UI",Arial,sans-serif;transition:opacity .25s ease,transform .25s ease}',
    '#hawaUpd.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}',
    '#hawaUpd .hu-msg{margin-bottom:10px;font-weight:700}',
    '#hawaUpd .hu-sub{font-size:12px;color:#a199ae;margin-top:4px;font-weight:600}',
    '#hawaUpd .hu-bar{height:8px;background:rgba(255,214,150,.12);border-radius:6px;overflow:hidden;margin:10px 0 6px}',
    '#hawaUpd .hu-bar > i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffbe3d,#ff9d1c);transition:width .2s ease}',
    '#hawaUpd .hu-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
    '#hawaUpd button,#hawaUpdBtn{font:inherit;cursor:pointer;border-radius:9px;border:0}',
    '#hawaUpd button{padding:8px 16px;font-weight:800;background:#ffbe3d;color:#1c1005}',
    '#hawaUpd button.hu-sec{background:transparent;color:#f4efe4;border:1px solid rgba(255,214,150,.3);font-weight:600}',
    '#hawaUpd button.hu-danger{background:transparent;color:#fca5a5;border:1px solid rgba(252,165,165,.35)}',
    '#hawaUpdBtn{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483000;',
    'padding:10px 22px;font-size:14px;font-weight:800;letter-spacing:.02em;',
    'background:rgba(20,16,26,.92);color:#e6dcc9;border:1px solid rgba(255,214,150,.28);',
    'box-shadow:0 8px 24px rgba(0,0,0,.45);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}',
    '#hawaUpdBtn:hover{color:#fff;border-color:rgba(255,190,61,.55)}',
    '#hawaUpdBtn.hu-new{background:linear-gradient(135deg,#ffbe3d,#ff9d1c);color:#1c1005;border-color:#ffbe3d;',
    'animation:huPulse 1.6s ease-in-out infinite;box-shadow:0 0 28px rgba(255,190,61,.45)}',
    '#hawaUpdBtn.hu-dl{background:#1a1520;color:#ffbe3d;border-color:rgba(255,190,61,.5)}',
    '@keyframes huPulse{0%,100%{box-shadow:0 0 18px rgba(255,190,61,.35)}50%{box-shadow:0 0 36px rgba(255,190,61,.7)}}'
  ].join('');

  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var box = document.createElement('div');
  box.id = 'hawaUpd';
  box.setAttribute('role', 'status');
  box.innerHTML = '<div class="hu-msg"></div><div class="hu-sub"></div><div class="hu-bar" style="display:none"><i></i></div><div class="hu-btns"></div>';
  document.body.appendChild(box);

  var mainBtn = document.createElement('button');
  mainBtn.id = 'hawaUpdBtn';
  mainBtn.type = 'button';
  mainBtn.textContent = 'فحص التحديثات الحالية';
  document.body.appendChild(mainBtn);

  var msgEl = box.querySelector('.hu-msg');
  var subEl = box.querySelector('.hu-sub');
  var barWrap = box.querySelector('.hu-bar');
  var barFill = barWrap.querySelector('i');
  var btnsEl = box.querySelector('.hu-btns');
  var notesEl = document.createElement('div');
  notesEl.style.cssText = 'display:none;font-size:13px;line-height:1.7;margin:8px 0 2px;padding:8px 10px;background:rgba(255,190,61,.08);border:1px solid rgba(255,190,61,.25);border-radius:9px;white-space:pre-wrap;max-height:30vh;overflow:auto';
  box.insertBefore(notesEl, barWrap);
  var dismissedVersion = '';
  var currentVersion = '';
  var lastState = '';

  function button(label, onClick, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener('click', onClick);
    return b;
  }

  function hide() { box.classList.remove('show'); }

  function shortText(t) {
    t = String(t || '');
    return t.length > 180 ? t.slice(0, 180) + '…' : t;
  }

  function fmtMB(bytes) {
    var n = Number(bytes) || 0;
    if (n <= 0) return '0';
    return (n / (1024 * 1024)).toFixed(1);
  }

  function render(s) {
    if (!s) return;
    if (s.currentVersion) currentVersion = s.currentVersion;
    lastState = s.state || '';

    mainBtn.classList.remove('hu-new', 'hu-dl');
    if (s.state === 'checking') {
      mainBtn.textContent = 'جاري الفحص…';
    } else if (s.state === 'available') {
      mainBtn.textContent = '🔔 يوجد تحديث الآن — v' + (s.version || '') + ' · اضغط للتنزيل';
      mainBtn.classList.add('hu-new');
    } else if (s.state === 'downloading') {
      var pct = s.percent || 0;
      mainBtn.textContent = 'جاري التنزيل ' + pct + '% — ' + fmtMB(s.transferred) + ' / ' + fmtMB(s.total) + ' ميجا';
      mainBtn.classList.add('hu-dl');
    } else if (s.state === 'downloaded' || s.state === 'installing') {
      mainBtn.textContent = '✅ التحديث جاهز — اضغط للتثبيت الآن';
      mainBtn.classList.add('hu-new');
    } else if (currentVersion) {
      mainBtn.textContent = 'v' + currentVersion + ' · فحص التحديثات الحالية';
    } else {
      mainBtn.textContent = 'فحص التحديثات الحالية';
    }

    if (s.state === 'checking' && !s.manual) return;

    var v = s.version ? ' v' + s.version : '';
    var show = false;
    msgEl.textContent = '';
    subEl.textContent = '';
    btnsEl.innerHTML = '';
    notesEl.style.display = (s.notes && (s.state === 'available' || s.state === 'downloading' || s.state === 'downloaded')) ? 'block' : 'none';
    notesEl.textContent = s.notes ? ('✨ الجديد في هذا التحديث:\n' + s.notes) : '';
    barWrap.style.display = 'none';
    barFill.style.width = '0%';

    switch (s.state) {
      case 'available':
        if (dismissedVersion !== s.version) {
          show = true;
          msgEl.textContent = 'تم إيجاد تحديث إصدار' + v;
          subEl.textContent = 'اضغط تنزيل لتحميل التحديث من داخل المحرك (بدون متصفح).';
          btnsEl.appendChild(button('تنزيل', function () { api.download(); }));
          btnsEl.appendChild(button('لاحقاً', function () { dismissedVersion = s.version; hide(); }, 'hu-sec'));
        }
        break;

      case 'downloading':
        show = true;
        msgEl.textContent = 'جاري تنزيل التحديث' + v;
        subEl.textContent = fmtMB(s.transferred) + ' ميجا من أصل ' + fmtMB(s.total) + ' ميجا  ·  ' + (s.percent || 0) + '%';
        barWrap.style.display = 'block';
        barFill.style.width = Math.max(0, Math.min(100, s.percent || 0)) + '%';
        btnsEl.appendChild(button('إلغاء التنزيل', function () { api.cancel(); }, 'hu-danger'));
        break;

      case 'downloaded':
        show = true;
        msgEl.textContent = 'اكتمل تنزيل التحديث' + v;
        subEl.textContent = 'اضغط «تحديث المحرك» — سيتم إغلاق المحرك وتثبيت التحديث ثم فتحه تلقائياً.';
        btnsEl.appendChild(button('تحديث المحرك', function () { api.install(); }));
        btnsEl.appendChild(button('لاحقاً', hide, 'hu-sec'));
        break;

      case 'installing':
        show = true;
        msgEl.textContent = 'يتم التحديث…';
        subEl.textContent = 'جاري إغلاق المحرك وتثبيت الإصدار الجديد ثم إعادة الفتح تلقائياً.';
        break;

      case 'checking':
        show = true;
        msgEl.textContent = 'جاري فحص التحديثات…';
        break;

      case 'not-available':
        if (s.manual) {
          show = true;
          msgEl.textContent = 'لا يوجد تحديثات حالياً (v' + (s.currentVersion || currentVersion) + ').';
          btnsEl.appendChild(button('تمام', hide, 'hu-sec'));
        }
        break;

      case 'error':
        if (s.manual || s.message) {
          show = true;
          msgEl.textContent = 'تعذر التحديث: ' + shortText(s.message);
          btnsEl.appendChild(button('إعادة المحاولة', function () { api.check(true); }));
          btnsEl.appendChild(button('تمام', hide, 'hu-sec'));
        }
        break;

      case 'dev':
        if (s.manual) {
          show = true;
          msgEl.textContent = s.message || 'التحديث التلقائي مش شغال في وضع التطوير.';
          btnsEl.appendChild(button('تمام', hide, 'hu-sec'));
        }
        break;
    }
    box.classList.toggle('show', show);
  }

  mainBtn.addEventListener('click', function () {
    if (lastState === 'available') {
      api.download();
      return;
    }
    if (lastState === 'downloaded' || lastState === 'installing') {
      api.install();
      return;
    }
    if (lastState === 'downloading') {
      box.classList.add('show');
      return;
    }
    api.check(true);
  });

  api.onStatus(render);
  api.getStatus().then(render).catch(function () {});
})();
