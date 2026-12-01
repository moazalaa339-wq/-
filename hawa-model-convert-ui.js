/* Hawa Engine — واجهة قسم التحويل 3D
 * بتستخدم HawaModelConverter (hawa-model-converter.js) وتضيف النتيجة لـ S.sdefs
 * فتظهر تلقائي في قسم الكائنات البرمجية وفي الحفظ والتصدير والـ auto.
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  // كل حاجة من محرك Hawa عن طريق الجسر (الكود بتاع المحرك داخل نطاق مغلق)
  const E = window.HawaEngineBridge || null;
  const S = { get sdefs() { return E ? E.S.sdefs : []; }, get did() { return E.S.did; }, set did(v) { E.S.did = v; } };
  const sList = () => E && E.sList();
  const chg = () => E && E.chg();
  const setTool = t => E && E.setTool(t);
  const tip = t => E && E.tip(t);
  const openEd = (id, k) => E && E.openEd(id, k);
  const armedMobile = () => E && E.armedMobile();
  let picked = [];
  let busy = false;

  function fmtMB(b) { return (b / 1048576).toFixed(1) + ' م.ب'; }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function status(t, bad) { const el = $('cvStatus'); if (el) { el.textContent = t || ''; el.style.color = bad ? '#f87171' : ''; } }

  function uniqueName(base) {
    const names = new Set((S.sdefs || []).map(d => d.name));
    let n = base || 'موديل', i = 2, out = n;
    while (names.has(out)) out = n + '_' + (i++);
    return out;
  }

  function validate() {
    const go = $('cvGo'), pk = $('cvPick');
    const total = picked.reduce((s, f) => s + f.size, 0);
    const main = picked.find(f => /\.(glb|gltf|fbx)$/i.test(f.name));
    if (pk) pk.textContent = picked.length
      ? ('الملفات: ' + picked.map(f => f.name).join('، ') + ' — ' + fmtMB(total))
      : '';
    let msg = '', ok = true;
    if (picked.length && !main) { msg = 'لازم ملف fbx أو glb أو gltf'; ok = false; }
    if (!picked.length) ok = false;
    if (go) go.disabled = !ok || busy;
    if (!busy) status(msg, !!msg);
    return ok;
  }
  function syncBtn() { const go = $('cvGo'); if (go) go.disabled = busy || !picked.length; }

  async function doConvert() {
    if (busy || !validate()) return;
    busy = true; syncBtn();
    status('⏳ جاري التحويل… متقفلش الصفحة');
    try {
      // نسيب المتصفح يرسم الحالة قبل الشغل التقيل
      await new Promise(r => setTimeout(r, 30));
      const res = await HawaModelConverter.convertFiles(picked);
      const d = {
        id: S.did++,
        name: uniqueName(res.name),
        code: res.code,
        p: {},
        folder: null,
        conv: true,
        meta: { meshes: res.meshCount, triangles: res.triangles, sourceTriangles: res.sourceTriangles, size: res.size }
      };
      E.S.sdefs.push(d);
      try { sList(); } catch (_) {}
      try { chg(); } catch (_) {}
      // الملف الخام اتشال نهائياً: مش متخزن ومش فاضل في الاختيار
      picked = []; const f = $('cvFile'); if (f) f.value = '';
      validate();
      syncBtn();
      const simp = res.simplified ? (' (اتبسّط من ' + res.sourceTriangles.toLocaleString('en') + ')') : '';
      status('✔ اتحوّل: ' + d.name + ' — ' + res.triangles.toLocaleString('en') + ' مثلث' + simp
        + ' · اتنقل لقسم الكائنات البرمجية');
      try { tip('✔ اتنقل لقسم الكائنات البرمجية: ' + d.name); } catch (_) {}
      render();
    } catch (e) {
      console.warn('[تحويل 3D]', e);
      status('⚠ ' + (e && e.message ? e.message : 'فشل التحويل'), true);
    } finally {
      busy = false; syncBtn();
    }
  }

  function place(id) {
    const d = (S.sdefs || []).find(x => +x.id === +id);
    if (!d) return;
    E.S.item = 's:' + d.id;
    setTool('place');
    try { armedMobile(); } catch (_) {}
    try { tip('✔ جاهز للوضع في المشهد: ' + d.name); } catch (_) {}
    render();
  }

  function render() {
    const list = $('cvList'), cnt = $('cvCount');
    if (!list) return;
    const n = (S.sdefs || []).filter(d => d && d.conv).length;
    if (cnt) cnt.textContent = '';
    list.innerHTML = '<p class="mut small">' + (n
      ? 'اتحوّل ' + n + ' موديل — موجودين في قسم الكائنات البرمجية'
      : 'الموديلات المحوّلة بتتنقل تلقائياً لقسم الكائنات البرمجية') + '</p>';
  }

  function init() {
    if (!E) { console.error('[تحويل 3D] جسر المحرك مش موجود'); return; }
    const file = $('cvFile'), go = $('cvGo'), list = $('cvList');
    if (!file || !go) return;
    file.addEventListener('change', () => { picked = Array.from(file.files || []); validate(); });
    go.addEventListener('click', doConvert);
    list.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cvPl != null) place(b.dataset.cvPl);
      else if (b.dataset.cvEd != null) { try { openEd(+b.dataset.cvEd, 'sobj'); } catch (_) {} }
    });
    window.HawaConvRender = render;
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
