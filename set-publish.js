'use strict';
/* بيحط owner/repo بتوع GitHub في package.json (electron-builder) وبيكتب update-config.json
   (الموبايل بيقرأه عشان يعرف يتحقق من التحديثات). بيتشغّل في الريليس بعد ما GitHub Actions يعطي GITHUB_REPOSITORY. */
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;

const repoFull = process.env.GITHUB_REPOSITORY || '';
const m = /^([^/\s]+)\/([^/\s]+)$/.exec(repoFull);
if (!m) {
  console.error('[set-publish] GITHUB_REPOSITORY مش موجود أو شكله غلط (المتوقع owner/repo). في الريليس GitHub Actions بيحطه أوتوماتيك.');
  process.exit(1);
}
const owner = m[1], repo = m[2];

const pkgPath = path.join(ROOT, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.build = pkg.build || {};
pkg.build.publish = [{ provider: 'github', owner, repo, releaseType: 'release' }];
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

fs.writeFileSync(path.join(ROOT, 'update-config.json'), JSON.stringify({ owner, repo }, null, 2) + '\n');
console.log('[set-publish] owner=' + owner + ' repo=' + repo + ' — package.json و update-config.json اتحدّثوا');
