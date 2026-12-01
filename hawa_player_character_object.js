/**
 * شخصية لاعب محرك هوا — واجهة برمجية
 * المطلوب بالترتيب:
 *   1) three.min.js
 *   2) player-preview.js
 *   3) hawa_player_character_object.js  (هذا الملف)
 * ثم افتح player_demo.html للتجربة الحية.
 */
(function (W) {
  'use strict';
  function ready() {
    if (!W.HawaPlayerPreview || typeof W.HawaPlayerPreview.make !== 'function') {
      console.error('[HawaPlayerCharacter] حمّل player-preview.js بعد three.min.js وقبل هذا الملف');
      return false;
    }
    W.HawaPlayerCharacter = {
      PLAYER_DEF: W.HawaPlayerPreview.PLAYER_DEF,
      make: function (cfg) { return W.HawaPlayerPreview.make(cfg); },
      makeManRig: W.HawaPlayerPreview.makeManRig,
      makeMany: function (count, baseCfg) {
        var n = Math.max(1, Math.min(16, count | 0));
        var colors = [
          { jacket: '#34415e', pants: '#2a3348', tie: '#c0392b', shirt: '#f1f1ee', hair: '#2b1c12' },
          { jacket: '#1a5c4a', pants: '#163d34', tie: '#2de2c4', shirt: '#e8fff8', hair: '#1f1a14' },
          { jacket: '#5c2a1a', pants: '#3d1e14', tie: '#ffbe3d', shirt: '#fff5e8', hair: '#3a2616' },
          { jacket: '#2f3b6e', pants: '#1f2747', tie: '#7dd3fc', shirt: '#eef4ff', hair: '#4a3424' }
        ];
        var out = [];
        for (var i = 0; i < n; i++) {
          out.push(W.HawaPlayerPreview.make(Object.assign({}, W.HawaPlayerPreview.PLAYER_DEF, baseCfg || {}, colors[i % colors.length])));
        }
        return out;
      },
      version: 'hawa-player-1.1'
    };
    return true;
  }
  if (!ready()) {
    // محاولة متأخرة لو الترتيب اتلخبط
    if (typeof document !== 'undefined') {
      document.addEventListener('DOMContentLoaded', ready);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
