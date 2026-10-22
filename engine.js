'use strict';
/* Hawa Engine v2.2
   - تحديد الكائن بمعلم أخضر، وكل وضع له gizmo مميز (التدوير = 3 حلقات)
   - وضع الطيران: حركة بالكيبورد بدون ضغط على الشاشة. Space طلوع · Shift نزول · Ctrl يظهر/يلغي الماوس
   - قسم البرمجة: كل ملف له تفعيل / إلغاء تفعيل (أخضر = مفعّل، أحمر = غير مفعّل)
   - قسم الكائنات البرمجية: يدعم سكربتات المحرك الكبير (Game.defineParams / Game.onUpdate ...) بنفس الشكل
*/
(() => {
const T = THREE, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const D2R = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), E = .02;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const PH = 2.15, PR = .34;   // ارتفاع ونصف قطر اللاعب

/* ---------- أيقونات SVG ---------- */
const ICO = {
  cursor: '<path d="M4 4l7 17 2.5-7.5L21 11z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  move: '<path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
  scale: '<path d="M4 4h6M4 4v6M20 20h-6M20 20v-6M4 4l16 16"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  fly: '<path d="M2 12l20-8-8 20-2-8-10-4z"/>',
  eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c7 0 11 7 11 7a18 18 0 0 1-3.2 4M6.6 6.6C3.4 8.6 1 12 1 12s4 7 11 7a10 10 0 0 0 5.4-1.6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  grid: '<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/>',
  flag: '<path d="M4 21V4M4 4h12l-2 4 2 4H4"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
  load: '<path d="M3 7h6l2 2h10v11H3z"/>',
  code: '<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v6h6"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  power: '<path d="M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0"/>',
  pen: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  export: '<path d="M12 3v12M8 11l4 4 4-4M4 19h16"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 19c0-3.5 3-5.5 7-5.5s7 2 7 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5.4 4.5 1.8 4.5 4"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n] || ''}</svg>`;

/* ---------- تعريف الكائنات ---------- */
const DEF = {
  cube:   {n:'مكعب',i:'🧊',c:'#8fa3b8',s:[1,1,1],g:'cube',solid:1},
  wall:   {n:'جدار',i:'🧱',c:'#a8927a',s:[4,3,.4],g:'cube',solid:1},
  floor:  {n:'أرضية',i:'⬜',c:'#6b7f6b',s:[8,.4,8],g:'cube',solid:1},
  cyl:    {n:'أسطوانة',i:'🛢',c:'#9aa6c8',s:[1,2,1],g:'cyl',solid:1},
  sphere: {n:'كرة',i:'⚪',c:'#c89a9a',s:[1,1,1],g:'sphere',solid:1},
  ramp:   {n:'منحدر',i:'📐',c:'#b8a46b',s:[3,2,4],g:'ramp',solid:1},
  coin:   {n:'عملة',i:'🪙',c:'#ffd23f',s:[.8,.8,.8],g:'coin',p:{value:1}},
  pad:    {n:'نطاطة',i:'⏫',c:'#22d3ee',s:[2,.3,2],g:'cube',p:{power:16}},
  kill:   {n:'منطقة موت',i:'☠',c:'#ef4444',s:[4,1,4],g:'cube'},
  plat:   {n:'منصة متحركة',i:'🛗',c:'#a78bfa',s:[4,.5,4],g:'cube',solid:1,p:{axis:0,amp:4,speed:1}},
  light:  {n:'ضوء',i:'💡',c:'#fff2c0',s:[1,1,1],g:'sphere',p:{intensity:1.2,range:18}},
  respawn:{n:'نقطة بدء',i:'🚩',c:'#34d399',s:[1,1,1]},
  online_spawn:{n:'نقطة أونلاين',i:'🌐',c:'#60a5fa',s:[1,1,1],p:{slot:1}},
  sobj:   {n:'كائن برمجي',i:'🎮',c:'#a78bfa',s:[1,1,1],g:'cube',solid:1,p:{}}
};
const CATS = [['🏛 الجماد',['cube','wall','floor','cyl','sphere','ramp']],['⚡ التفاعلي',['coin','pad','kill','plat','light']]];
const PL = {value:'القيمة',power:'قوة النط',axis:'المحور 0=X 1=Y 2=Z',amp:'المسافة',speed:'السرعة',intensity:'الشدة',range:'المدى',slot:'رقم اللاعب 1–3'};
const HINT = {
  select:'اضغط كائن لتحديده · كليك يمين + سحب = تدوير الكاميرا · V طيران · F تركيز · H إخفاء',
  place:'المعاينة الخضراء = مكان صالح · الحمراء = مشغول · الكائن يستقر فوق السطح تلقائياً',
  delete:'اضغط أي كائن لحذفه',
  online_spawn:'نقطة بدء أونلاين (حد أقصى 3). كل لاعب بياخد سلوته الخاصة.',
  respawn:'اضغط على سطح لوضع نقطة بدء (تتموضع فوقه تلقائياً)'
};
const STPL = `// @param speed = 2
// @param color = #ffaa00
// self.props = البارامترات | self.mesh = مجموعة الكائن | self.dist() = المسافة للاعب | self.hideBody() يخفي المكعب الافتراضي
// game.player = اللاعب (position / velocity / grounded / mesh)
function onStart(self, game) {
  const T = game.THREE;
}
function onUpdate(self, game, dt) {
  // self.rotation.y += dt * self.props.speed;
}
function onTouch(self, game, dt) {
  // game.say('لمست الكائن!');
}
`;
const TPL = `// self = الكائن المرتبط (position / rotation / scale / props / hide())
// game = واجهة المحرك (player / say / respawn / key / find / time / score)
function onStart(self, game) {
  // game.say('أهلاً!');
}
function onUpdate(self, game, dt) {
  // self.rotation.y += dt;
}
`;
const API = `واجهة السكربت (الشكل الخفيف):
function onStart(self, game) {}            // مرة واحدة عند بدء الاختبار
function onUpdate(self, game, dt) {}       // كل فريم (dt بالثواني)
function onTouch(self, game, dt) {}       // كل فريم واللاعب لامس الكائن
self: name, props, mesh, position, rotation, scale + hide() / show() / hideBody() / dist()
game: THREE, scene, camera, renderer, time, score, addScore(n), say(نص, مللي), respawn(), key('KeyE'), find('اسم'), random(),
      player (position/velocity/grounded/mesh/yaw/pitch + setSpeed/setColor/hideCape/setLimb),
      coords / getCoord(axis), setHud(html), clearHud(),
      setCameraDist(d), setCameraOffset(x,y,z), setFog(color,near,far), clearFog(), setSky(color)
الشكل الكامل (المحرك الكبير): (function (Game, root) { Game.defineParams([...]); Game.onUpdate(fn) ... })(Game, root)`;

function parseParams(code) {
  const o = {}, re = /^\s*\/\/\s*@param\s+(\w+)\s*=\s*(.+?)\s*$/gm; let m;
  while ((m = re.exec(code))) {
    let v = m[2];
    if (v === 'true') v = true; else if (v === 'false') v = false;
    else if (v !== '' && isFinite(+v)) v = +v;
    else v = v.replace(/^["']|["']$/g, '');
    o[m[1]] = v;
  }
  return o;
}

/* ---------- سكربتات المحرك الكبير ---------- */
const BIG_RE = /Game\s*\.\s*(onUpdate|defineParams|registerInteractAction)\b/;
const isBig = code => BIG_RE.test(code || '');
const SCH = new Map();
function schemaOf(code) {
  if (SCH.has(code)) return SCH.get(code);
  let out = [];
  const m = /Game\s*\.\s*defineParams\s*\(\s*(\[[\s\S]*?\])\s*\)/.exec(code || '');
  if (m) { try { out = new Function('return ' + m[1])() || []; } catch (e) { out = []; } }
  out = out.filter(x => x && x.key);
  SCH.set(code, out); return out;
}
const defOf = id => S.sdefs.find(x => x.id === id);

/* ---------- الحالة ---------- */
const S = {objs:[], scripts:[], sdefs:[], sel:null, mode:'build', tool:'select', gz:'move', item:'cube', section:'objects',
  snap:.5, nid:1, sid:1, did:1, dirty:1, err:[], hr:null, fly:false};
const OBJ = new Map(), MESH = new Map(), K = {};
let RT = null, rmb = false, edI = null, edK = 'script', SELH = null;

/* ---------- المشهد ---------- */
const cv = $('#cv'), vp = $('#vp'), pvp = $('#pvp');
let R, scene, cam, sun, grid;
try {
  R = new T.WebGLRenderer({canvas: cv, antialias: true, powerPreference: 'high-performance'});
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  scene = new T.Scene(); scene.background = new T.Color(0x0e1726);
  cam = new T.PerspectiveCamera(60, 1, .1, 1500);
  scene.add(new T.HemisphereLight(0xcfe3ff, 0x3a3f4a, .9));
  sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(30, 50, 20); scene.add(sun);
  grid = new T.GridHelper(200, 200, 0x3b5068, 0x1f3049); grid.position.y = .01; scene.add(grid);
} catch (webglErr) {
  console.error('WebGL init failed — UI will still work', webglErr);
  // stubs so later code does not crash
  R = { setSize(){}, setPixelRatio(){}, render(){}, domElement: cv };
  scene = { add(){}, remove(){}, background: null, children: [] };
  cam = { position: { set(){}, clone(){ return {x:0,y:0,z:0}; } }, lookAt(){}, updateMatrixWorld(){}, updateProjectionMatrix(){}, aspect: 1 };
  sun = { position: { set(){} } };
  grid = { position: { y: 0 }, visible: true };
}

const G = {
  cube: new T.BoxGeometry(1, 1, 1), sphere: new T.SphereGeometry(.5, 20, 14), cyl: new T.CylinderGeometry(.5, .5, 1, 24),
  coin: new T.CylinderGeometry(.5, .5, .12, 20).rotateX(Math.PI / 2), cone: new T.ConeGeometry(.35, 1.2, 16), ring: new T.RingGeometry(.4, .6, 28)
};
(() => {
  const A = [-.5,-.5,-.5], B = [.5,-.5,-.5], C = [.5,-.5,.5], D = [-.5,-.5,.5], Ee = [-.5,.5,.5], F = [.5,.5,.5];
  const tr = [A,B,C, A,C,D, D,C,F, D,F,Ee, A,F,B, A,Ee,F, A,D,Ee, B,F,C];
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tr.flat(), 3)); g.computeVertexNormals(); G.ramp = g;
})();

const MC = new Map();
function mat(c, t) {
  const k = c + '|' + t; let m = MC.get(k);
  if (!m) {
    const o = {color: c, roughness: .75, metalness: .05};
    if (t === 'kill') { o.transparent = true; o.opacity = .35; o.depthWrite = false; }
    if (t === 'coin') { o.emissive = c; o.emissiveIntensity = .35; o.metalness = .6; o.roughness = .3; }
    if (t === 'pad' || t === 'light' || t === 'respawn' || t === 'sobj') { o.emissive = c; o.emissiveIntensity = .5; }
    m = new T.MeshStandardMaterial(o); MC.set(k, m);
  }
  return m;
}
const INST = new T.MeshStandardMaterial({color: 0xffffff, roughness: .75, metalness: .05});
const HIDM = new T.MeshStandardMaterial({color: 0x7dd3fc, transparent: true, opacity: .16, depthWrite: false, roughness: 1});
const GM = {
  ok: new T.MeshStandardMaterial({color: 0x34d399, transparent: true, opacity: .38, depthWrite: false, emissive: 0x14532d, emissiveIntensity: .25}),
  bad: new T.MeshStandardMaterial({color: 0xf43f5e, transparent: true, opacity: .45, depthWrite: false, emissive: 0x7f1d1d, emissiveIntensity: .2})
};

/* ---------- كاميرا البناء (مدار حول نقطة + طيران) ---------- */
const OB = {t: new T.Vector3(0, 1, 0), yaw: .8, pitch: .55, dist: 22};
const dirOf = (y, p) => { const cc = Math.cos(p); return [cc * Math.sin(y), Math.sin(p), cc * Math.cos(y)]; };
const FLOOR_EPS = .25;
function camUpdate() {
  if (OB.t.y < 0) OB.t.y = 0;
  // الكاميرا ما تنزلش تحت الشبكة: نحدد أقل ميل مسموح، والدوران يفضل حر فوق الأرض
  const minS = (FLOOR_EPS - OB.t.y) / OB.dist;
  if (Math.sin(OB.pitch) < minS) OB.pitch = Math.asin(clamp(minS, -1, 1));
  const d = dirOf(OB.yaw, OB.pitch);
  cam.position.set(OB.t.x + OB.dist * d[0], OB.t.y + OB.dist * d[1], OB.t.z + OB.dist * d[2]);
  cam.lookAt(OB.t); cam.updateMatrixWorld(); S.dirty = 1;
}
// تحريك الاتجاه بدون ما الكاميرا تتحرك (لف حول موضعها)
function lookAround(dx, dy) {
  const cp = cam.position.clone();
  OB.yaw -= dx * .0035; OB.pitch = clamp(OB.pitch + dy * .0035, -1.5, 1.5);
  const d = dirOf(OB.yaw, OB.pitch);
  OB.t.set(cp.x - OB.dist * d[0], Math.max(0, cp.y - OB.dist * d[1]), cp.z - OB.dist * d[2]);
  camUpdate();
}
function resize() {
  const host = cv.parentElement, w = host.clientWidth || 1, h = host.clientHeight || 1;
  R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); S.dirty = 1;
}
const ro = new ResizeObserver(() => resize());
function attach(host) {
  if (cv.parentElement !== host) host.insertBefore(cv, host.firstChild);
  ro.disconnect(); ro.observe(host); resize();
}

/* ---------- الهندسة والتصادم ---------- */
// الكائن الأساسي: مركزه في pos. الكائن "القاعدة" (sobj من المحرك الكبير): pos = أسفل الكائن على الأرض
function aabbOf(o) {
  const [sx, sy, sz] = o.scl, e = new T.Matrix4().makeRotationFromEuler(new T.Euler(o.rot[0] * D2R, o.rot[1] * D2R, o.rot[2] * D2R)).elements;
  const hx = .5 * (Math.abs(e[0]) * sx + Math.abs(e[4]) * sy + Math.abs(e[8]) * sz);
  const hy = .5 * (Math.abs(e[1]) * sx + Math.abs(e[5]) * sy + Math.abs(e[9]) * sz);
  const hz = .5 * (Math.abs(e[2]) * sx + Math.abs(e[6]) * sy + Math.abs(e[10]) * sz);
  const x = o.pos[0], z = o.pos[2], y0 = o.pos[1] - (o.base ? 0 : hy);
  return {id: o.id, x, y: y0 + hy, z, hx, hy, hz, x0: x - hx, x1: x + hx, y0, y1: y0 + 2 * hy, z0: z - hz, z1: z + hz};
}
const solid = o => o.solid && !o.hidden && o.type !== 'light' && o.type !== 'respawn' && o.type !== 'online_spawn';
function supportY(b, ceil = Infinity) {
  let top = 0;
  for (const o of S.objs) {
    if (o.id === b.id || !solid(o)) continue;
    const c = aabbOf(o);
    if (c.y1 > ceil + E || c.y1 <= top) continue;
    if (c.x1 <= b.x0 + E || c.x0 >= b.x1 - E || c.z1 <= b.z0 + E || c.z0 >= b.z1 - E) continue;
    top = c.y1;
  }
  return top;
}
function blockers(b) {
  for (const o of S.objs) {
    if (o.id === b.id || !solid(o)) continue;
    const c = aabbOf(o);
    if (c.x1 > b.x0 + E && c.x0 < b.x1 - E && c.y1 > b.y0 + E && c.y0 < b.y1 - E && c.z1 > b.z0 + E && c.z0 < b.z1 - E) return c;
  }
  return null;
}
function rayBox(o, d, b) {
  let t0 = -Infinity, t1 = Infinity, n = null;
  const A = [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]];
  for (let i = 0; i < 3; i++) {
    const [oc, dc, lo, hi] = A[i];
    if (Math.abs(dc) < 1e-9) { if (oc < lo || oc > hi) return null; continue; }
    const a = ((dc > 0 ? lo : hi) - oc) / dc, c = ((dc > 0 ? hi : lo) - oc) / dc, nn = dc > 0 ? -1 : 1;
    if (a > t0) { t0 = a; n = [0, 0, 0]; n[i] = nn; }
    if (c < t1) t1 = c;
    if (t0 > t1) return null;
  }
  if (t0 < 0 || t1 < 0) return null;
  return {t: t0, n};
}
function castRay(r) {
  const o = r.origin, d = r.direction; let best = null;
  for (const ob of S.objs) {
    if (!solid(ob)) continue;
    const h = rayBox(o, d, aabbOf(ob));
    if (h && (!best || h.t < best.t)) best = h;
  }
  if (d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && (!best || t < best.t)) best = {t, n: [0, 1, 0]}; }
  if (!best) return null;
  return {p: [o.x + d.x * best.t, o.y + d.y * best.t, o.z + d.z * best.t], n: best.n};
}
// info = {bt, sc, base}. يرجع {p: مكان الكائن (pos), yc: مركزه للمعاينة, ok}
function spotFor(info, h) {
  const isR = info.bt === 'respawn' || info.bt === 'online_spawn', sc = info.sc, base = !!info.base && !isR;
  const hx = sc[0] / 2, hy = isR ? 0 : sc[1] / 2, hz = sc[2] / 2, lo = base ? 0 : hy;
  const [nx, ny, nz] = h.n, g = S.snap, c = h.p.slice();
  if (!isR) { const off = Math.abs(nx) * hx + Math.abs(ny) * hy + Math.abs(nz) * hz; c[0] += nx * off; c[1] += ny * off; c[2] += nz * off; }
  if (g) { c[0] = Math.round(c[0] / g) * g; c[2] = Math.round(c[2] / g) * g; }
  const top = ny > .5 || isR;
  let cen = c[1];
  const boxAt = y => isR ? {id: -1, x0: c[0] - PR, x1: c[0] + PR, y0: y, y1: y + PH, z0: c[2] - PR, z1: c[2] + PR}
                         : {id: -1, x0: c[0] - hx, x1: c[0] + hx, y0: y - hy, y1: y + hy, z0: c[2] - hz, z1: c[2] + hz};
  if (top) cen = supportY({id: -1, x0: c[0] - hx, x1: c[0] + hx, z0: c[2] - hz, z1: c[2] + hz}) + hy;
  for (let k = 0; k < 24; k++) {
    if (!top && cen - hy < 0) cen = hy;
    const b = boxAt(cen), bl = blockers(b);
    if (!bl) break;
    if (top) cen = Math.max(cen + .25, bl.y1 + hy);
    else { c[0] += nx * .25; cen += ny * .25; c[2] += nz * .25; }
    if (k === 23) return {p: c, yc: cen, ok: false};
  }
  if (isR) return {p: [c[0], cen, c[2]], yc: cen, ok: true};
  return {p: [c[0], cen - hy + lo, c[2]], yc: cen, ok: true};
}
// ماذا يضع المستخدم الآن؟
function phInfo() {
  if (S.tool === 'respawn') return {bt: 'respawn', sc: [2 * PR, PH, 2 * PR], base: false};
  if (S.tool === 'online_spawn') return {bt: 'online_spawn', sc: [2 * PR, PH, 2 * PR], base: false};
  if (String(S.item).startsWith('s:')) {
    const d = defOf(+S.item.slice(2)), big = !!d && isBig(d.code);
    return {bt: 'sobj', sc: big ? [2, 2.2, 3.6] : [1, 1, 1], base: big, def: d};
  }
  return {bt: S.item, sc: [...DEF[S.item].s], base: false};
}
function countOnlineSpawns() { return S.objs.filter(o => o.type === 'online_spawn').length; }
function nextOnlineSlot() {
  const used = new Set(S.objs.filter(o => o.type === 'online_spawn').map(o => +(o.p && o.p.slot) || 1));
  for (let i = 1; i <= 3; i++) if (!used.has(i)) return i;
  return 0;
}
function updOnRsBtn() {
  const n = countOnlineSpawns();
  const el = $('#onRsN'); if (el) el.textContent = n + '/3';
  const b = $('#bOnRs'); if (b) b.classList.toggle('on', S.tool === 'online_spawn');
}

/* ---------- الكائنات ---------- */
function mk(o) {
  const d = DEF[o.type]; let m;
  if (o.type === 'light') {
    m = new T.Group(); m.add(new T.PointLight(o.color, o.p.intensity, o.p.range));
    const s = new T.Mesh(G.sphere, mat(o.color, 'light')); s.scale.setScalar(.4); m.add(s);
  } else if (o.type === 'sobj') {
    m = new T.Group(); const b = new T.Mesh(G.cube, mat(o.color, 'sobj')); m.add(b); m.userData.body = b;
  } else if (o.type === 'respawn' || o.type === 'online_spawn') {
    m = new T.Group();
    const c = new T.Mesh(G.cone, mat(o.color, o.type)); c.position.y = .6;
    const r = new T.Mesh(G.ring, mat(o.color, o.type)); r.rotation.x = -Math.PI / 2; r.position.y = .03;
    m.add(c, r);
    if (o.type === 'online_spawn') {
      const slot = (o.p && o.p.slot) || 1;
      const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
      const g = canvas.getContext('2d'); g.fillStyle = '#1e3a5f'; g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 32px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(slot), 32, 34);
      const sp = new T.Sprite(new T.SpriteMaterial({map: new T.CanvasTexture(canvas), depthTest: false, transparent: true}));
      sp.position.y = 1.3; sp.scale.set(0.7, 0.7, 1); m.add(sp);
    }
  } else m = new T.Mesh(G[d.g], mat(o.color, o.type));
  m.userData.id = o.id; m.matrixAutoUpdate = false; scene.add(m); MESH.set(o.id, m);
  tf(o); look(o);
}
function tf(o) {
  const m = MESH.get(o.id); if (!m) return;
  m.position.set(o.pos[0], o.pos[1], o.pos[2]);
  m.rotation.set(o.rot[0] * D2R, o.rot[1] * D2R, o.rot[2] * D2R, o.base ? 'YXZ' : 'XYZ');
  if (o.base && m.userData.body) {   // كائن برمجي من المحرك الكبير: الجذر = الأرض، والمعاينة تأخذ الحجم
    m.scale.set(1, 1, 1);
    m.userData.body.scale.set(o.scl[0], o.scl[1], o.scl[2]); m.userData.body.position.set(0, o.scl[1] / 2, 0);
  } else m.scale.set(o.scl[0], o.scl[1], o.scl[2]);
  m.updateMatrix(); S.dirty = 1;
}
function look(o) {
  const m = MESH.get(o.id); if (!m) return;
  const ghost = o.hidden && S.mode === 'build';
  m.traverse(x => { if (!x.isMesh) return; if (!x.userData.base) x.userData.base = x.material; x.material = ghost ? HIDM : x.userData.base; });
  m.visible = !(o.hidden && S.mode === 'play'); S.dirty = 1;
}
function recolor(o) {
  const m = MESH.get(o.id); if (!m) return;
  m.traverse(x => { if (x.isMesh) x.userData.base = mat(o.color, o.type); if (x.isLight) x.color.set(o.color); });
  look(o);
}
function reg(o) { S.objs.push(o); OBJ.set(o.id, o); fillDefaults(o); mk(o); if (o.type === 'sobj') refreshPreview(o); return o; }
function fillDefaults(o) {
  if (o.type !== 'sobj') return;
  const d = defOf(o.def); if (!d) return;
  for (const e of schemaOf(d.code)) if (o.p[e.key] === undefined) o.p[e.key] = e.value;
}
function add(type, pos, ex) {
  const d = DEF[type], id = S.nid++;
  const o = {id, name: d.n + ' ' + id, type, pos: [...pos], rot: [0, 0, 0], scl: [...d.s], color: d.c, solid: !!d.solid, hidden: false, scripts: [], base: false, p: {...(d.p || {})}};
  if (ex) Object.assign(o, ex);
  return reg(o);
}
function placeNow(info, pos) {
  if (info.bt === 'sobj') {
    const d = info.def; if (!d) { tip('⚠ الكائن البرمجي غير موجود'); return null; }
    return add('sobj', pos, {def: d.id, name: d.name, p: parseParams(d.code), base: !!info.base, scl: [...info.sc]});
  }
  if (info.bt === 'online_spawn') {
    if (countOnlineSpawns() >= 3) { tip('⚠ الحد الأقصى 3 نقاط أونلاين'); return null; }
    const slot = nextOnlineSlot();
    if (!slot) { tip('⚠ مفيش سلو متاح'); return null; }
    const o = add('online_spawn', pos, {name: 'أونلاين ' + slot, color: '#60a5fa', p: {slot}});
    updOnRsBtn(); return o;
  }
  return add(info.bt, pos);
}
function delObj(id) {
  removePreview(id);
  const m = MESH.get(id); if (m) scene.remove(m);
  MESH.delete(id); OBJ.delete(id); S.objs = S.objs.filter(o => o.id !== id);
  if (S.sel === id) sel(null); hier(); chg(); updOnRsBtn();
}
function dup() {
  const s = OBJ.get(S.sel); if (!s) return;
  const o = JSON.parse(JSON.stringify(s)); o.id = S.nid++; o.pos[0] += 1; o.name = s.name + ' ٢';
  reg(o); sel(o.id); hier(); chg();
}
function clearAll() { for (const id of [...MESH.keys()]) removePreview(id); for (const m of MESH.values()) scene.remove(m); MESH.clear(); OBJ.clear(); S.objs = []; sel(null); }

/* ---------- المعاينة (شبح بالشكل الكامل أثناء الوضع) ----------
   أي كائن (عادي أو برمجي): الشبح = الشكل الحقيقي شفاف أخضر/أحمر، مش صندوق.
   للكائنات البرمجية: بنبني الموديل مرة ونخزّنه، ونطبّق عليه مواد شبح. */
const GH = new T.Group(); GH.visible = false; scene.add(GH);
let ghKey = '';
let ghSimple = null;           // Mesh بسيط للكائنات العادية
const GH_CACHE = new Map();    // defId -> {root: Group, code: string}
const GHOST_OK = new T.MeshStandardMaterial({color: 0x34d399, transparent: true, opacity: .32, depthWrite: false, emissive: 0x14532d, emissiveIntensity: .35, roughness: .7, metalness: .05, side: T.DoubleSide});
const GHOST_BAD = new T.MeshStandardMaterial({color: 0xf43f5e, transparent: true, opacity: .38, depthWrite: false, emissive: 0x7f1d1d, emissiveIntensity: .3, roughness: .7, metalness: .05, side: T.DoubleSide});

function clearGhChildren() {
  while (GH.children.length) {
    const c = GH.children[0];
    GH.remove(c);
    // متشيلش الكاش — بس نفصل من الشبح
  }
  ghSimple = null;
}

function applyGhostMats(root, ok) {
  const mat = ok ? GHOST_OK : GHOST_BAD;
  root.traverse(x => {
    if (!x.isMesh) return;
    x.material = mat;
    x.castShadow = false;
    x.receiveShadow = false;
  });
}

function buildSobjGhost(def) {
  if (!def || !def.code) return null;
  const cached = GH_CACHE.get(def.id);
  if (cached && cached.code === def.code) return cached.root;
  // ابنِ جذر مؤقت وشغّل الكود مرة واحدة (معاينة ثابتة بدون onUpdate مستمر)
  const root = new T.Group();
  root.userData.__ghostBuild = true;
  try {
    const fakeO = {id: -1, name: def.name, type: 'sobj', def: def.id, p: parseParams(def.code), pos: [0,0,0], rot: [0,0,0], scl: [1,1,1], base: isBig(def.code)};
    // body وهمي لو الكود بيتوقع وجوده
    const body = new T.Mesh(G.cube, mat('#888', 'sobj'));
    body.visible = false;
    root.userData.body = body;
    root.add(body);
    new Function('Game', 'root', def.code)(bigGame(previewRt(), fakeO, root), root);
    // شيل أي لايتات تقيلة من الشبح (بتأثر على المشهد)
    root.traverse(x => {
      if (x.isLight) { x.intensity = 0; x.visible = false; }
    });
  } catch (e) {
    console.warn('ghost build fail', def.name, e);
    // فشل → نرجع null ونستخدم صندوق
    return null;
  }
  GH_CACHE.set(def.id, {root, code: def.code});
  return root;
}

function invalidateGhostCache(defId) {
  if (defId != null) GH_CACHE.delete(defId);
  else GH_CACHE.clear();
}

function ghostUpdate() {
  if (S.mode !== 'build' || (S.tool !== 'place' && S.tool !== 'respawn' && S.tool !== 'online_spawn') || !S.hr) {
    GH.visible = false;
    return;
  }
  const info = phInfo(), h = castRay(S.hr);
  if (!h) { GH.visible = false; return; }
  const sp = spotFor(info, h);
  const isR = info.bt === 'respawn' || info.bt === 'online_spawn';
  const ok = !!sp.ok;
  const sc = isR ? [.9, .9, .9] : (info.sc || [1, 1, 1]);
  const y = isR ? sp.p[1] : sp.yc;
  const key = [sp.p[0], y, sp.p[2]].map(v => (+v).toFixed(2)).join() + '|' + ok + '|' + info.bt + '|' + (info.def ? info.def.id : '') + '|' + sc.join();

  // ابنِ المحتوى مرة واحدة لكل نوع/تعريف
  const contentKey = info.bt + ':' + (info.def ? info.def.id : '') + ':' + (info.def ? (info.def.code || '').length : '');
  if (GH.userData.contentKey !== contentKey) {
    clearGhChildren();
    GH.userData.contentKey = contentKey;

    if (info.bt === 'sobj' && info.def && isBig(info.def.code)) {
      const full = buildSobjGhost(info.def);
      if (full) {
        // استنساخ خفيف: نضيف نفس الجذر للكاش مباشرة (موضع الشبح بيتظبط تحت)
        // عشان متكررش البناء كل فريم — ننقل الجذر للكاش لجروب الشبح مؤقتًا
        // بدل clone العميق (تقيل)، نستخدم نفس الـ root ونحطه تحت GH
        GH.add(full);
        full.position.set(0, 0, 0);
        full.rotation.set(0, 0, 0);
        full.scale.set(1, 1, 1);
        applyGhostMats(full, ok);
        GH.userData.isFull = true;
      } else {
        // فشل البناء → صندوق
        ghSimple = new T.Mesh(G.cube, ok ? GHOST_OK : GHOST_BAD);
        GH.add(ghSimple);
        GH.userData.isFull = false;
      }
    } else {
      // كائن عادي أو respawn
      let geo = G.cube;
      if (isR) geo = G.ring;
      else if (DEF[info.bt] && DEF[info.bt].g && G[DEF[info.bt].g]) geo = G[DEF[info.bt].g];
      ghSimple = new T.Mesh(geo, ok ? GHOST_OK : GHOST_BAD);
      if (isR) ghSimple.rotation.x = -Math.PI / 2;
      GH.add(ghSimple);
      GH.userData.isFull = false;
    }
  } else {
    // حدّث اللون فقط (صالح / مشغول)
    if (GH.userData.isFull) {
      for (const c of GH.children) applyGhostMats(c, ok);
    } else if (ghSimple) {
      ghSimple.material = ok ? GHOST_OK : GHOST_BAD;
    }
  }

  // موضع وحجم الشبح
  // الشكل الكامل (كائن برمجي): يقف على الأرض sp.p
  // الشكل البسيط: مركزه عند yc زي الصندوق القديم
  if (GH.userData.isFull) {
    GH.position.set(sp.p[0], sp.p[1], sp.p[2]);
    GH.scale.set(1, 1, 1);
    GH.rotation.set(0, 0, 0);
  } else {
    const y = isR ? sp.p[1] : sp.yc;
    GH.position.set(sp.p[0], y, sp.p[2]);
    GH.scale.set(sc[0], sc[1], sc[2]);
    GH.rotation.set(0, 0, 0);
  }
  GH.visible = true;

  if (key !== ghKey) { ghKey = key; S.dirty = 1; }
}

/* ---------- Gizmo: حركة (أسهم) · تدوير (3 حلقات) · حجم (مربعات) ---------- */
const gizmo = new T.Group(); gizmo.visible = false; scene.add(gizmo);
const AXC = [0xef4444, 0x22c55e, 0x3b82f6];
const GZ = {move: new T.Group(), rot: new T.Group(), scl: new T.Group()};
gizmo.add(GZ.move, GZ.rot, GZ.scl);
const HIT = [];
const mkm = c => new T.MeshBasicMaterial({color: c, depthTest: false, transparent: true, opacity: .95});
const invis = () => new T.MeshBasicMaterial({visible: false});
AXC.forEach((c, i) => {   // أسهم النقل
  const g = new T.Group(), mt = mkm(c);
  const sh = new T.Mesh(new T.CylinderGeometry(.04, .04, 1.2, 8), mt); sh.position.y = .6;
  const cp = new T.Mesh(new T.ConeGeometry(.14, .4, 12), mt); cp.position.y = 1.4;
  const hit = new T.Mesh(new T.CylinderGeometry(.18, .18, 1.7, 8), invis()); hit.position.y = .85;
  [sh, cp].forEach(x => x.renderOrder = 999);
  g.add(sh, cp, hit); if (i === 0) g.rotation.z = -Math.PI / 2; if (i === 2) g.rotation.x = Math.PI / 2;
  GZ.move.add(g); HIT.push({m: hit, ax: i, mode: 'move', vis: [sh, cp]});
});
AXC.forEach((c, i) => {   // حلقات التدوير
  const mt = mkm(c), g = new T.Group();
  const ring = new T.Mesh(new T.TorusGeometry(1.2, .045, 10, 80), mt);
  const hit = new T.Mesh(new T.TorusGeometry(1.2, .16, 8, 48), invis());
  ring.renderOrder = 999; hit.renderOrder = 999;
  g.add(ring, hit); if (i === 0) g.rotation.y = Math.PI / 2; if (i === 1) g.rotation.x = Math.PI / 2;
  GZ.rot.add(g); HIT.push({m: hit, ax: i, mode: 'rotate', vis: [ring]});
});
AXC.forEach((c, i) => {   // مقابض الحجم
  const g = new T.Group(), mt = mkm(c);
  const sh = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.2, 8), mt); sh.position.y = .6;
  const cp = new T.Mesh(new T.BoxGeometry(.26, .26, .26), mt); cp.position.y = 1.3;
  const hit = new T.Mesh(new T.CylinderGeometry(.18, .18, 1.7, 8), invis()); hit.position.y = .85;
  g.add(sh, cp, hit); if (i === 0) g.rotation.z = -Math.PI / 2; if (i === 2) g.rotation.x = Math.PI / 2;
  GZ.scl.add(g); HIT.push({m: hit, ax: i, mode: 'scale', vis: [sh, cp]});
});
let HOV = null;
function hiAx(rec, on) { if (rec) rec.vis.forEach(v => v.material.color.set(on ? 0xfff06a : AXC[rec.ax])); }
function hoverGizmo(e) {
  if (!S.sel || !gizmo.visible || S.mode !== 'build') { if (HOV) { hiAx(HOV, false); HOV = null; S.dirty = 1; } return; }
  const list = HIT.filter(h => h.mode === S.gz).map(h => h.m);
  const hh = ray(e).intersectObjects(list, false)[0];
  const rec = hh ? HIT.find(h => h.m === hh.object) : null;
  if (rec !== HOV) { hiAx(HOV, false); HOV = rec; hiAx(HOV, true); S.dirty = 1; }
  if (S.tool === 'select') cv.style.cursor = rec ? 'pointer' : 'default';
}
function setGz(m) {
  hiAx(HOV, false); HOV = null;
  S.gz = m;
  GZ.move.visible = m === 'move'; GZ.rot.visible = m === 'rotate'; GZ.scl.visible = m === 'scale';
  $$('#gz [data-g]').forEach(b => b.classList.toggle('on', b.dataset.g === m));
  $('#gzHint').textContent = {move: 'اسحب السهم لتحريك الكائن على المحور', rotate: 'اسحب الحلقة لتدوير الكائن حول محورها', scale: 'اسحب المربع لتغيير الحجم'}[m];
  S.dirty = 1;
}
function ugizmo() {
  const o = OBJ.get(S.sel), g = $('#gz');
  if (!o || S.mode !== 'build') { gizmo.visible = false; g.hidden = true; return; }
  const cy = o.base ? o.pos[1] + o.scl[1] / 2 : o.pos[1];
  g.hidden = false; gizmo.visible = true; gizmo.position.set(o.pos[0], cy, o.pos[2]);
  gizmo.scale.setScalar(cam.position.distanceTo(gizmo.position) * .22); gizmo.updateMatrixWorld(true);
  const v = new T.Vector3(o.pos[0], cy + Math.max(.6, o.scl[1] / 2) + .5, o.pos[2]).project(cam);
  if (v.z > 1) { g.hidden = true; return; }
  const W = vp.clientWidth, H = vp.clientHeight, hw = g.offsetWidth / 2;
  g.style.left = clamp((v.x * .5 + .5) * W, hw + 8, W - hw - 8) + 'px';
  g.style.top = clamp((-v.y * .5 + .5) * H, 60, H - 8) + 'px';
}
const RC = new T.Raycaster(), ndc = new T.Vector2();
function ray(e) { const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); RC.setFromCamera(ndc, cam); return RC; }
function rayCenter() { ndc.set(0, 0); RC.setFromCamera(ndc, cam); return RC; }
function clickCenter() {
  // تنفيذ أداة البناء على مركز الشاشة (لما الماوس مخفي بـ Ctrl — بدون كليك شمال)
  const fake = {clientX: 0, clientY: 0};
  const rc = rayCenter(), r = rc.ray;
  if (S.tool === 'place' || S.tool === 'respawn' || S.tool === 'online_spawn') {
    const info = phInfo(), h = castRay(r);
    if (!h) return tip('⚠ وجّه المركز على سطح (أرض أو كائن)');
    const sp = spotFor(info, h);
    if (!sp.ok) return tip('⚠ المكان مشغول — اختار مكان فاضي');
    const o = placeNow(info, sp.p); if (!o) return;
    sel(o.id); hier(); chg(); return;
  }
  const h = pickObj(rc);
  if (S.tool === 'delete') { if (h != null) delObj(h); return; }
  sel(h);
}
const AX = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)];
function axT(r, p, a) { const w = new T.Vector3(r.origin.x - p[0], r.origin.y - p[1], r.origin.z - p[2]), b = r.direction.dot(a), d = r.direction.dot(w), e = a.dot(w), den = 1 - b * b; return den < 1e-4 ? 0 : (e - b * d) / den; }
let drag = null;
function startDrag(h, e) {
  const o = OBJ.get(S.sel);
  drag = {o, ax: h.ax, mode: h.mode, t0: axT(ray(e).ray, o.pos, AX[h.ax]), pos: [...o.pos], rot: [...o.rot], scl: [...o.scl], x0: e.clientX, y0: e.clientY};
}
function doDrag(e) {
  const {o, ax, mode, pos, rot, scl} = drag, sn = S.snap, q = (v, s) => s ? Math.round(v / s) * s : v;
  if (mode === 'rotate') { const dd = (e.clientX - drag.x0) - (e.clientY - drag.y0); o.rot[ax] = q(rot[ax] + dd * .6, sn ? 5 : 0); }
  else {
    const dt = axT(ray(e).ray, pos, AX[ax]) - drag.t0;
    if (mode === 'move') o.pos[ax] = q(pos[ax] + dt, sn);
    else o.scl[ax] = Math.max(.05, q(scl[ax] + dt, sn));
  }
  tf(o); refreshTf();
}

/* ---------- المعلم الأخضر للكائن المحدد ---------- */
function selHelper() {
  if (SELH) { scene.remove(SELH); SELH = null; }
  const m = S.sel != null && MESH.get(S.sel);
  if (m && S.mode === 'build') {
    SELH = new T.BoxHelper(m, 0x39ff7a); SELH.material.depthTest = false; SELH.renderOrder = 998;
    scene.add(SELH);
  }
  S.dirty = 1;
}

/* ---------- الاختيار ---------- */
const allMeshes = () => [...MESH.values()];
function pickObj(rc) {
  for (const x of rc.intersectObjects(allMeshes(), true)) { let m = x.object; while (m && m.userData.id == null) m = m.parent; if (m) return m.userData.id; }
  return null;
}
function sel(id) { S.sel = id; inspect(); hierMark(); selHelper(); }
function click(e) {
  const rc = ray(e), r = rc.ray;
  if (S.pick) {                         // وضع الكائن: اضغط أي كائن → يتحدد ويظهر إحداثياته
    const hid = pickObj(rc);
    if (hid != null) { sel(hid); if (!S.showCoord) toggleCoord(); } else tip('اضغط على كائن لعرض إحداثياته');
    return;
  }
  if (S.tool === 'place' || S.tool === 'respawn' || S.tool === 'online_spawn') {
    const info = phInfo(), h = castRay(r);
    if (!h) return tip('⚠ اضغط على سطح (أرض أو كائن)');
    const sp = spotFor(info, h);
    if (!sp.ok) return tip('⚠ المكان مشغول — اختار مكان فاضي');
    const o = placeNow(info, sp.p); if (!o) return;
    sel(o.id); hier(); chg(); return;
  }
  const h = pickObj(rc);
  if (S.tool === 'delete') { if (h != null) delObj(h); return; }
  sel(h);
}

/* ---------- أفعال الكائن المختار ---------- */
function act(a) {
  const o = OBJ.get(S.sel); if (!o) return;
  if (a === 'dup') return dup();
  if (a === 'del') return delObj(o.id);
  const f = aabbOf(o);
  if (a === 'up') { o.pos[1] += S.snap || 1; tip('⬆ طلوع'); }
  else if (a === 'down') { o.pos[1] = supportY(f, f.y0 + E) + (o.pos[1] - f.y0); tip('⬇ نزول على أول سطح تحته'); }
  else if (a === 'fly') { o.pos[1] = supportY(f, f.y0 + E) + (o.pos[1] - f.y0) + 3; tip('✈ طيران: 3 وحدات فوق السطح'); }
  else if (a === 'vis') { o.hidden = !o.hidden; look(o); refreshPreview(o); tip(o.hidden ? 'مخفي: لن يظهر في الاختبار' : 'ظاهر في الاختبار'); inspect(); }
  if (a !== 'vis') tf(o);
  refreshTf(); updVis(); hier(); chg();
}
function updVis() {
  const o = OBJ.get(S.sel), b = $('#gVis'); if (!b) return;
  b.querySelector('.ico').innerHTML = ic(o && o.hidden ? 'eyeoff' : 'eye');
  $('#gVisT').textContent = o && o.hidden ? 'إظهار' : 'إخفاء';
}

/* ---------- وضع الطيران + الماوس ---------- */
function toggleFly() {
  S.fly = !S.fly; updModes();
  tip(S.fly ? 'وضع الطيران: WASD حركة · Space طلوع · Shift نزول · Ctrl إظهار/إلغاء الماوس' : 'وضع البناء العادي');
}
function toggleLock() {
  if (document.pointerLockElement === cv) document.exitPointerLock();
  else if (cv.requestPointerLock) cv.requestPointerLock();
}
document.addEventListener('pointerlockchange', () => { updModes(); });
function updModes() {
  $('#bFly').classList.toggle('on', S.fly);
  const locked = document.pointerLockElement === cv;
  $('#modeChip').textContent = (S.fly ? '🕊 طيران' : '🏗 بناء') + (locked ? ' · الماوس مخفي (Ctrl للإلغاء · Enter للتنفيذ على المركز)' : '');
  const ch = $('#crosshair'); if (ch) ch.hidden = !(locked && S.mode === 'build');
  S.dirty = 1;
}
function fly(dt) {
  const f = new T.Vector3().subVectors(OB.t, cam.position); f.y = 0;
  if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
  const r = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0)).normalize(), m = new T.Vector3();
  if (K.KeyW || K.ArrowUp) m.add(f); if (K.KeyS || K.ArrowDown) m.sub(f);
  if (K.KeyD || K.ArrowRight) m.add(r); if (K.KeyA || K.ArrowLeft) m.sub(r);
  // Space/Shift للطيران العمودي فقط في وضع الطيران أو مع RMB — عشان Space ما تتعارضش مع وضع الكائن
  // Space = طلوع · Shift = نزول — شغالين دايماً في البناء والطيران (من غير كليك ولا RMB)
  if (K.Space) m.y += 1; if (K.ShiftLeft || K.ShiftRight) m.y -= 1;
  if (m.lengthSq() > 0) { m.normalize(); OB.t.addScaledVector(m, (K.ControlLeft || K.ControlRight ? 4 : 14) * dt); OB.t.y = Math.max(0, OB.t.y); camUpdate(); }
}
function pan(dx, dy) {
  const s = OB.dist * .0016, r = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), u = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  OB.t.addScaledVector(r, -dx * s).addScaledVector(u, dy * s); camUpdate();
}

/* ---------- إدخال البناء ---------- */
let mv = null, lx = 0, ly = 0;
cv.addEventListener('pointerdown', e => {
  if (S.mode === 'play') { if (!document.pointerLockElement && cv.requestPointerLock) cv.requestPointerLock(); return; }
  cv.setPointerCapture(e.pointerId); lx = e.clientX; ly = e.clientY; mv = {b: e.button, moved: 0};
  if (e.button === 2) rmb = true;
  if (e.button === 0 && S.sel != null && gizmo.visible) {
    const list = HIT.filter(h => h.mode === S.gz).map(h => h.m);
    const hh = ray(e).intersectObjects(list, false)[0];
    if (hh) { const rec = HIT.find(h => h.m === hh.object); if (rec) { startDrag(rec, e); mv.moved = 99; } }
  }
});
cv.addEventListener('pointermove', e => {
  if (S.mode === 'play' && RT) {
    if (document.pointerLockElement === cv || e.buttons & 1) { RT.yaw -= e.movementX * .0035; RT.pitch = clamp(RT.pitch + e.movementY * .0035, -.3, 1.3); }
    return;
  }
  if (document.pointerLockElement === cv) { lookAround(e.movementX, e.movementY); return; }
  if (!mv) hoverGizmo(e);
  if (!mv && (S.tool === 'place' || S.tool === 'respawn' || S.tool === 'online_spawn')) { S.hr = ray(e).ray.clone(); S.dirty = 1; }
  if (!mv) return;
  const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; mv.moved += Math.abs(dx) + Math.abs(dy);
  if (drag) return doDrag(e);
  if (mv.b === 2) { if (e.shiftKey) pan(dx, dy); else { OB.yaw -= dx * .005; OB.pitch = clamp(OB.pitch + dy * .005, -1.5, 1.5); camUpdate(); } }
  else if (mv.b === 1) pan(dx, dy);
});
cv.addEventListener('pointerleave', () => { S.hr = null; });
cv.addEventListener('pointerup', e => {
  if (S.mode !== 'build' || !mv) return;
  const m = mv; mv = null; rmb = false;
  if (drag) { drag = null; chg(); return; }
  if (m.b === 0 && m.moved < 5) click(e);
});
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (S.mode === 'play' && RT) { RT.dist = clamp(RT.dist * (1 + Math.sign(e.deltaY) * .1), 2, 25); return; }
  OB.dist = clamp(OB.dist * (1 + Math.sign(e.deltaY) * .1), 1.5, 400); camUpdate();
}, {passive: false});
cv.addEventListener('contextmenu', e => e.preventDefault());
// ماوس لسكربتات القتال (Mouse0 / Mouse2)
addEventListener('mousedown', e => { if (e.button === 0) K.Mouse0 = 1; if (e.button === 2) K.Mouse2 = 1; });
addEventListener('mouseup', e => { if (e.button === 0) K.Mouse0 = 0; if (e.button === 2) K.Mouse2 = 0; });


let ctrlPend = false;
addEventListener('blur', () => { for (const k in K) K[k] = 0; });
addEventListener('keyup', e => {
  K[e.code] = 0;
  if (e.key === 'Control' && ctrlPend && S.mode === 'build') toggleLock();
  if (e.key === 'Control') ctrlPend = false;
});
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,select')) return;
  K[e.code] = 1;
  if (e.key !== 'Control') ctrlPend = false;
  if (S.mode === 'play') {
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyR') respawnP();
    if (e.code === 'KeyP') playStop();
    // المايك (B) للأونلاين فقط — مش في وضع الاختبار المحلي
    if (e.code === 'KeyB') {
      e.preventDefault();
      let online = false;
      try { const m = JSON.parse(sessionStorage.getItem('hawa_play_meta') || 'null'); online = !!(m && m.mode === 'online'); } catch (_) {}
      if (online) VoiceChat.toggle();
    }
    return;
  }
  if (e.key === 'Control') { ctrlPend = true; return; }
  const c = e.ctrlKey || e.metaKey;
  const locked = document.pointerLockElement === cv;
  if (e.code === 'Space' && !c) e.preventDefault();
  // في وضع الماوس المخفي (Ctrl): Space أو Enter = تنفيذ الأداة على مركز الشاشة بدون كليك شمال
  if (locked && S.mode === 'build' && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); clickCenter(); return; }
  if (e.code === 'Delete' || e.code === 'Backspace') { if (S.sel != null) delObj(S.sel); }
  else if (c && e.code === 'KeyD') { e.preventDefault(); dup(); }
  else if (c && e.code === 'KeyS') { e.preventDefault(); save(); tip('تم الحفظ ✔'); }
  else if (e.code === 'Escape') { if (document.pointerLockElement === cv) document.exitPointerLock(); setTool('select'); sel(null); }
  else if (e.code === 'KeyF') { const o = OBJ.get(S.sel); if (o) { OB.t.set(o.pos[0], o.pos[1] + o.scl[1] / 2, o.pos[2]); OB.dist = Math.max(...o.scl) * 3 + 5; camUpdate(); } }
  else if (e.code === 'KeyH') { if (S.sel != null) act('vis'); }
  else if (e.code === 'KeyN') setTool('place');
  else if (e.code === 'KeyV') toggleFly();
  // اختصارات الجizmo: 1 نقل · 2 تدوير · 3 حجم (WASD محجوزة للحركة دائماً)
  else if (!rmb && !locked && e.code === 'Digit1') setGz('move');
  else if (!rmb && !locked && e.code === 'Digit2') setGz('rotate');
  else if (!rmb && !locked && e.code === 'Digit3') setGz('scale');
});

/* ---------- واجهة البناء ---------- */
function tip(t) { $('#tip').textContent = t; clearTimeout(tip.t); tip.t = setTimeout(() => $('#tip').textContent = HINT[S.tool] || '', 2200); }
function setTool(t) {
  S.tool = t; $$('#tools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  $('#bRs').classList.toggle('on', t === 'respawn');
  updOnRsBtn();
  cv.style.cursor = t === 'select' ? 'default' : 'crosshair';
  $('#tip').textContent = HINT[t] || ''; S.hr = null; ghKey = ''; cats(); sList();
}
function setSec(s) {
  S.section = s; $('#catP').hidden = s !== 'objects'; $('#progP').hidden = s !== 'prog'; $('#sobjP').hidden = s !== 'sobj';
  $$('#secs [data-sec]').forEach(b => b.classList.toggle('on', b.dataset.sec === s));
  $('#dockTitle').textContent = {objects: 'الكائنات', prog: 'قسم البرمجة', sobj: 'الكائنات البرمجية'}[s];
}
function cats() {
  const q = $('#q').value.trim(); let h = '';
  for (const [t, l] of CATS) {
    const it = l.filter(k => !q || DEF[k].n.includes(q)); if (!it.length) continue;
    h += `<h5>${t}</h5><div class="g">` + it.map(k => `<button data-it="${k}" class="${S.item === k && S.tool === 'place' ? 'on' : ''}"><span>${DEF[k].i}</span>${DEF[k].n}</button>`).join('') + '</div>';
  }
  $('#grid').innerHTML = h;
}
$('#grid').onclick = e => { const b = e.target.closest('[data-it]'); if (!b) return; S.item = b.dataset.it; setTool('place'); };
$('#q').oninput = cats;
$('#tools').onclick = e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); };
$('#secs').onclick = e => { const b = e.target.closest('[data-sec]'); if (b) setSec(b.dataset.sec); };
$('#bFly').onclick = toggleFly;
$('#bPar').onclick = () => { document.body.classList.toggle('noside'); $('#bPar').classList.toggle('on', !document.body.classList.contains('noside')); setTimeout(resize, 30); };
$('#bRs').onclick = () => setTool(S.tool === 'respawn' ? 'select' : 'respawn');
$('#bOnRs').onclick = () => {
  if (S.tool === 'online_spawn') { setTool('select'); }
  else {
    if (countOnlineSpawns() >= 3) { tip('⚠ عندك بالفعل 3 نقاط أونلاين — احذف واحدة الأول'); return; }
    setTool('online_spawn'); tip('ضع نقطة بدء أونلاين (حد أقصى 3 لاعبين)');
  }
  updOnRsBtn();
};
$('#bSnap').onclick = () => { const L = [0, .25, .5, 1]; S.snap = L[(L.indexOf(S.snap) + 1) % 4]; $('#bSnap .snap-l').textContent = S.snap ? String(S.snap) : 'حر'; };

/* ---------- تحويل المشروع إلى لعبة + فتح اللعبة ---------- */
const HAWA_ASSET_NAMES = ['game.html', 'play-runtime.js', 'three.min.js', 'peerjs.min.js', 'jszip.min.js'];
const HAWA_ASSETS = {}; // name -> ArrayBuffer
async function preloadGameAssets() {
  let ok = 0;
  for (const f of HAWA_ASSET_NAMES) {
    if (HAWA_ASSETS[f]) { ok++; continue; }
    try {
      const r = await fetch(f);
      if (r.ok) { HAWA_ASSETS[f] = await r.arrayBuffer(); ok++; }
    } catch (e) { console.warn('preload fail', f, e); }
  }
  return ok;
}
// ابدأ التحميل في الخلفية أول ما الصفحة تفتح
setTimeout(() => { preloadGameAssets().catch(() => {}); }, 400);

function packGameData(name) {
  // نسخة كاملة عميقة من كل حاجة في المشروع
  const objs = JSON.parse(JSON.stringify(S.objs));
  const scripts = JSON.parse(JSON.stringify(S.scripts));
  const sdefs = JSON.parse(JSON.stringify(S.sdefs));
  return {
    version: '2.3',
    engine: 'Hawa Engine',
    name: name || '',
    objs,
    scripts,
    sdefs,
    // بارامترات كل كائن + أكواد مربوطة
    objectCodes: objs.filter(o => o.type === 'sobj').map(o => {
      const d = sdefs.find(x => x.id === o.def);
      return { id: o.id, name: o.name, defId: o.def, defName: d && d.name, code: d && d.code, params: o.p, scripts: o.scripts };
    }),
    globalScripts: scripts.map(s => ({ id: s.id, name: s.name, enabled: s.enabled, code: s.code })),
    programmedDefs: sdefs.map(d => ({ id: d.id, name: d.name, code: d.code })),
    onlineSpawns: objs.filter(o => o.type === 'online_spawn').map(o => ({
      slot: (o.p && o.p.slot) || 1, pos: o.pos, rot: o.rot, name: o.name, id: o.id
    })),
    offlineSpawns: objs.filter(o => o.type === 'respawn').map(o => ({
      pos: o.pos, rot: o.rot, name: o.name, id: o.id
    })),
    meta: {
      objectCount: objs.length,
      scriptCount: scripts.length,
      sdefCount: sdefs.length,
      onlineSlots: objs.filter(o => o.type === 'online_spawn').length,
      offlineSpawns: objs.filter(o => o.type === 'respawn').length
    },
    exportedAt: new Date().toISOString()
  };
}

async function getAssetBuf(name) {
  if (HAWA_ASSETS[name]) return HAWA_ASSETS[name];
  try {
    const r = await fetch(name);
    if (r.ok) {
      const buf = await r.arrayBuffer();
      HAWA_ASSETS[name] = buf;
      return buf;
    }
  } catch (e) {}
  return null;
}

async function convertToGame() {
  if (typeof JSZip === 'undefined') {
    tip('⚠ JSZip غير محمّل — حدّث الصفحة');
    return;
  }
  const nOn = countOnlineSpawns();
  if (nOn < 1) {
    if (!confirm('مفيش نقاط أونلاين. هيتصدر اللعبة للأوفلاين فقط. تكمل؟')) return;
  } else if (nOn < 3) {
    if (!confirm('عندك ' + nOn + ' نقطة أونلاين من 3. تكمل التحويل؟')) return;
  }
  const name = prompt('اسم اللعبة؟', 'لعبتي');
  if (!name || !name.trim()) return tip('تم الإلغاء');
  tip('⏳ جاري تجهيز اللعبة الكاملة...');

  const data = packGameData(name.trim());

  try {
    await preloadGameAssets();
    const zip = new JSZip();

    // 1) بيانات اللعبة الكاملة
    const jsonStr = JSON.stringify(data, null, 2);
    zip.file('game.json', jsonStr);
    // نسخة مدمجة جوه السكربت عشان اللعبة تشتغل حتى لو اتفتحت من غير ما تختار ملف
    zip.file('game-data.js', 'window.HAWA_EMBEDDED_GAME = ' + jsonStr + ';\n');

    // 2) ملفات التشغيل الكاملة (مش JSON بس)
    // المحرك الكامل — مش runtime مكعبات
    const required = [
      ['three.min.js', 'three.min.js'],
      ['engine.js', 'engine.js'],
      ['style.css', 'style.css'],
      ['play.html', 'play.html'],
      ['index.html', 'play.html'],
      ['game.html', 'game.html'],
      ['peerjs.min.js', 'peerjs.min.js'],
      ['jszip.min.js', 'jszip.min.js'],
      ['play-runtime.js', 'play-runtime.js']
    ];
    const included = ['game.json', 'game-data.js'];
    const missing = [];
    for (const [zipName, srcName] of required) {
      const buf = await getAssetBuf(srcName);
      if (buf) {
        zip.file(zipName, buf);
        if (!included.includes(zipName)) included.push(zipName);
      } else if (!missing.includes(srcName)) {
        missing.push(srcName);
      }
    }

    // README داخل اللعبة
    zip.file('README.txt',
      'Hawa Game: ' + data.name + '\n' +
      '========================\n' +
      'شغّل index.html أو game.html في Chrome/Edge.\n' +
      'أو ارفع الملف من «فتح اللعبة» في المحرك.\n\n' +
      'المحتويات:\n' + included.map(x => ' - ' + x).join('\n') + '\n\n' +
      'كائنات: ' + data.meta.objectCount + '\n' +
      'سكربتات: ' + data.meta.scriptCount + '\n' +
      'كائنات برمجية: ' + data.meta.sdefCount + '\n' +
      'نقاط أونلاين: ' + data.meta.onlineSlots + '\n' +
      'نقاط أوفلاين: ' + data.meta.offlineSpawns + '\n' +
      'تاريخ التصدير: ' + data.exportedAt + '\n'
    );

    if (missing.length) {
      console.warn('ملفات ناقصة في الـ ZIP:', missing);
      if (!confirm('بعض ملفات التشغيل مش اتلقطت (' + missing.join(', ') + ').\nهيتصدر الـ ZIP برضو. تكمل؟\n\nنصيحة: افتح المحرك عن طريق سيرفر محلي (مش file://) عشان كل الملفات تتحط.')) {
        tip('تم الإلغاء');
        return;
      }
    }

    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (data.name.replace(/[^\w\u0600-\u06FF\-]+/g, '_') || 'hawa-game') + '.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);

    const sizeMB = (blob.size / 1024 / 1024).toFixed(2);
    tip('✔ لعبة كاملة: «' + data.name + '» · ' + sizeMB + ' MB · ' + included.length + ' ملف · ' + data.meta.objectCount + ' كائن');
  } catch (e) {
    console.error(e);
    tip('⚠ فشل التصدير: ' + (e.message || e));
    alert('فشل تحويل اللعبة:\n' + (e.message || e));
  }
}
$('#bConvert').onclick = convertToGame;
$('#bOpenGame').onclick = () => { window.open('game.html', '_blank'); };
S.showCoord = false; S.pick = false;
function ensureCoordUI() {
  const vp = document.getElementById('vp'), cb = document.getElementById('bCoordAlways');
  if (vp && cb && !document.getElementById('bPick')) {
    const b = document.createElement('button'); b.id = 'bPick'; b.className = 'chip-top';
    b.title = 'وضع الكائن: اضغط على أي كائن لتحديده وعرض إحداثياته مباشرة';
    b.textContent = '🎯 وضع الكائن';
    b.style.cssText = 'left:auto;right:150px;cursor:pointer;border:1px solid #2a3a5a;background:rgba(7,12,22,.75);color:#cfe3ff;padding:6px 12px;border-radius:999px;font:inherit;font-weight:700;pointer-events:auto';
    b.onclick = togglePick; vp.appendChild(b);
  }
  const cp = document.getElementById('coordPanel');
  if (cp && !document.getElementById('cr')) cp.insertAdjacentHTML('beforeend', '<div class="cp-row"><b>R</b><span id="cr">—</span></div><div class="cp-row"><b>S</b><span id="cs">—</span></div>');
}
function togglePick() {
  S.pick = !S.pick;
  const b = document.getElementById('bPick'); if (b) b.classList.toggle('on', S.pick);
  if (S.pick && !S.showCoord) toggleCoord();
  tip(S.pick ? '🎯 وضع الكائن مفعّل — اضغط أي كائن' : 'وضع الكائن مُغلق');
}
function toggleCoord() {
  S.showCoord = !S.showCoord;
  const panel = $('#coordPanel'); if (panel) panel.hidden = !S.showCoord;
  const b1 = $('#gCoord'); if (b1) b1.classList.toggle('on', S.showCoord);
  const b2 = $('#bCoordAlways'); if (b2) b2.classList.toggle('on', S.showCoord);
  tip(S.showCoord ? 'لوحة الإحداثيات مفعّلة (مثل المحرك الكبير)' : 'لوحة الإحداثيات مُغلقة');
  S.dirty = 1;
}
const _bCoord = $('#bCoordAlways'); if (_bCoord) _bCoord.onclick = toggleCoord;
$('#gz').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.g) setGz(b.dataset.g);
  else if (b.dataset.a) act(b.dataset.a);
  else if (b.id === 'gDup') dup();
  else if (b.id === 'gDel' && S.sel != null) delObj(S.sel);
  else if (b.id === 'gCoord') toggleCoord();
};
function updCoord() {
  if (!S.showCoord) return;
  if (S.mode === 'play' && RT) {
    $('#cx').textContent = RT.p.x.toFixed(3); $('#cy').textContent = RT.p.y.toFixed(3); $('#cz').textContent = RT.p.z.toFixed(3);
    $('#cName').textContent = 'اللاعب · وضع الاختبار'; return;
  }
  const o = OBJ.get(S.sel);
  if (o) {
    $('#cx').textContent = (+o.pos[0]).toFixed(3);
    $('#cy').textContent = (+o.pos[1]).toFixed(3);
    $('#cz').textContent = (+o.pos[2]).toFixed(3);
    $('#cName').textContent = o.name + ' · id=' + o.id;
    const f2 = a => a.map(n => (+n).toFixed(2)).join(', ');
    const cr = $('#cr'), cs = $('#cs'); if (cr) cr.textContent = '[' + f2(o.rot) + ']'; if (cs) cs.textContent = '[' + f2(o.scl) + ']';
  } else {
    $('#cx').textContent = OB.t.x.toFixed(3);
    $('#cy').textContent = OB.t.y.toFixed(3);
    $('#cz').textContent = OB.t.z.toFixed(3);
    $('#cName').textContent = 'هدف الكاميرا';
  }
}

/* ---------- المشهد + الخصائص ---------- */
function hier() {
  refNames = null;
  const q = $('#hq').value.trim(), L = [];
  for (const o of S.objs) { if (q && !o.name.includes(q)) continue; L.push(o); if (L.length >= 300) break; }
  $('#hier').innerHTML = L.map(o => `<div data-id="${o.id}" class="${o.id === S.sel ? 'on' : ''}${o.hidden ? ' dim' : ''}">${DEF[o.type].i} ${esc(o.name)}${isProg(o) ? ' <span class="pbadge">⚙ مبرمج</span>' : ''}${o.hidden ? ' <span class="mut">· مخفي</span>' : ''}</div>`).join('')
    || '<div class="mut">المشهد فاضي</div>';
  $('#objCount').textContent = S.objs.length + ' كائن';
}
function hierMark() { $$('#hier [data-id]').forEach(d => d.classList.toggle('on', +d.dataset.id === S.sel)); }
$('#hier').onclick = e => { const d = e.target.closest('[data-id]'); if (d) sel(+d.dataset.id); };
$('#hq').oninput = hier;
function paramRow(o, k, label, e) {
  const v = o.p[k], t = e && e.type;
  let inp;
  if (t === 'boolean' || typeof v === 'boolean') inp = `<input type="checkbox" data-p="${k}" ${v ? 'checked' : ''}>`;
  else if (t === 'color' || /^#[0-9a-f]{6}$/i.test(v)) inp = `<input type="color" data-p="${k}" value="${/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'}" style="flex:1">`;
  else if (t === 'text' || typeof v === 'string') inp = `<input type="text" data-p="${k}" value="${esc(v ?? '')}" style="flex:1">`;
  else inp = `<input type="number" data-p="${k}" value="${v}" step="${(e && e.step) || .5}"${e && e.min != null ? ` min="${e.min}"` : ''}${e && e.max != null ? ` max="${e.max}"` : ''} style="flex:1">`;
  return `<div class="r"><b class="pl">${esc(label || PL[k] || k)}</b>${inp}</div>`;
}
/* ---------- الكائنات المبرمجة: علامة حمرا + زر "عرض الملفات المتأثرة" ---------- */
const PM = new Map();      // id -> {h: BoxHelper أحمر, sp: لافتة "مبرمج"}
let refNames = null, mkc = 0, pmTex = null;
function globalRefs() {    // ملفات البرمجة العامة المفعّلة اللي بتذكر اسم الكائن
  if (refNames) return refNames;
  refNames = new Map();
  for (const sc of S.scripts) if (sc.enabled) for (const o of S.objs) if (o.name && o.name.length > 1 && sc.code.includes(o.name)) { if (!refNames.has(o.id)) refNames.set(o.id, []); refNames.get(o.id).push(sc); }
  return refNames;
}
function affFiles(o) {
  const L = [];
  if (o.type === 'sobj') { const d = defOf(o.def); if (d) L.push({k: 'sobj', id: d.id, name: d.name, role: 'كود الكائن (بيتحكم فيه بالكامل)'}); }
  for (const id of o.scripts) { const sc = S.scripts.find(x => x.id === id); if (sc) L.push({k: 'script', id: sc.id, name: sc.name, on: sc.enabled, role: 'سكربت مربوط بالكائن'}); }
  const g = globalRefs().get(o.id); if (g) for (const sc of g) if (!o.scripts.includes(sc.id)) L.push({k: 'script', id: sc.id, name: sc.name, on: true, role: 'ملف عام مفعّل بيذكر اسم الكائن'});
  return L;
}
const isProg = o => o.type === 'sobj' || o.scripts.length > 0 || globalRefs().has(o.id);
function pmLabel() {
  if (pmTex) return pmTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#e11d2e'; g.beginPath(); g.roundRect(4, 6, 248, 52, 14); g.fill();
  g.strokeStyle = '#ffd0d0'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⚙ مبرمج', 128, 34);
  return pmTex = new T.CanvasTexture(c);
}
function syncMarks() {
  // علامة المبرمج في المشهد 3D أُلغيت لأنها مشتتة — تبقى فقط في قائمة المشهد (pbadge) وفي لوحة الخصائص
  for (const e of PM.values()) { scene.remove(e.h); scene.remove(e.sp); try { e.h.geometry.dispose(); } catch (_) {} }
  PM.clear();
}
const _pb = new T.Box3();
function markUpd() {
  // لا شيء — العلامة ثلاثية الأبعاد معطلة
}
function inspect() {
  const o = OBJ.get(S.sel), el = $('#ins');
  if (o && o.type === 'sobj') { const d = defOf(o.def); if (d && !isBig(d.code)) { const df = parseParams(d.code); for (const k in df) if (!(k in o.p)) o.p[k] = df[k]; } }
  if (!o) { el.innerHTML = '<div class="empty"><span>🎯</span><p>لم يتم تحديد كائن</p><small>اختر كائناً من المشهد أو من الشاشة</small></div>'; updVis(); return; }
  const big = o.type === 'sobj' && !!defOf(o.def) && isBig(defOf(o.def).code);
  const v3 = (k, l, st) => `<div class="r"><b>${l}</b>` + [0, 1, 2].map(i => `<label>${'XYZ'[i]}<input type="number" step="${st}" data-k="${k}" data-i="${i}" value="${+o[k][i].toFixed(3)}"></label>`).join('') + '</div>';
  let h = `<div class="ih"><span>${DEF[o.type].i}</span><input data-k="name" value="${esc(o.name)}"></div>`;
  if (isProg(o)) {
    const af = affFiles(o), op = S.ffOpen === o.id;
    h += `<div class="prog-b"><span>⚙ كائن مبرمج</span><button data-ff="1">${op ? 'إخفاء' : 'عرض'} الملفات المتأثرة (${af.length})</button></div>`;
    if (op) h += '<div class="ff-list">' + (af.map(f => `<div class="ff" data-fk="${f.k}" data-fid="${f.id}" title="اضغط لفتح الملف"><span>${f.k === 'sobj' ? '🎮' : f.on === false ? '🔴' : '🟢'} ${esc(f.name)}</span><em>${f.role}</em></div>`).join('') || '<p class="mut small">مفيش ملفات مرتبطة</p>') + '</div>';
  }
  h += `<div class="cp"><h4>Transform</h4>${v3('pos', 'الموضع', .1)}${v3('rot', 'الدوران', 5)}${big ? '' : v3('scl', 'الحجم', .1)}${big ? '<p class="mut small">كائن برمجي: الجذر على الأرض، الحجم للمعاينة فقط.</p>' : ''}</div>`;
  h += `<div class="cp"><h4>Renderer</h4><div class="r"><b>اللون</b><input type="color" data-k="color" value="${o.color}"></div></div>`;
  h += `<div class="cp"><h4>الحالة</h4>`
    + (DEF[o.type].solid || o.type === 'sobj' ? `<label class="r"><input type="checkbox" data-k="solid" ${o.solid ? 'checked' : ''}> صلب (يُلمس ويُقف عليه ويعترض الوضع)</label>` : '')
    + `<label class="r"><input type="checkbox" data-k="hidden" ${o.hidden ? 'checked' : ''}> مخفي (لا يظهر في الاختبار)</label></div>`;
  if (big) {
    const sch = schemaOf(defOf(o.def).code);
    h += `<div class="cp"><h4>${esc(o.name)} · البارامترات</h4>` + (sch.length ? sch.map(e => paramRow(o, e.key, e.label, e)).join('') : '<p class="mut small">مفيش defineParams</p>') + '</div>';
  } else {
    const pk = Object.keys(o.p);
    if (pk.length) h += `<div class="cp"><h4>${esc(o.type === 'sobj' ? o.name : DEF[o.type].n)} · البارامترات</h4>` + pk.map(k => paramRow(o, k, PL[k], null)).join('') + '</div>';
  }
  if (o.type !== 'respawn' && o.type !== 'light') {
    const sc = o.scripts.map(id => { const s = S.scripts.find(x => x.id === id); return s ? `<div class="sr"><span>${s.enabled ? '🟢' : '🔴'} ${esc(s.name)}</span><button data-rm="${id}">✕</button></div>` : ''; }).join('');
    const op = S.scripts.filter(s => !o.scripts.includes(s.id)).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    h += `<div class="cp"><h4>السكربتات المرتبطة</h4>${sc}<select id="addsc" style="width:100%"><option value="">＋ ربط سكربت...</option>${op}</select></div>`;
  }
  h += `<div class="acts"><button data-a="up">${ic('up')}<i>طلوع</i></button><button data-a="down">${ic('down')}<i>نزول</i></button><button data-a="fly">${ic('fly')}<i>طيران</i></button>`
    + `<button data-a="vis">${ic(o.hidden ? 'eyeoff' : 'eye')}<i>${o.hidden ? 'إظهار' : 'إخفاء'}</i></button><button data-a="dup">${ic('copy')}<i>نسخ</i></button><button data-a="del" class="red">${ic('trash')}<i>حذف</i></button></div>`;
  el.innerHTML = h; updVis();
}
function refreshTf() {
  const o = OBJ.get(S.sel); if (!o) return;
  for (const k of ['pos', 'rot', 'scl']) for (let i = 0; i < 3; i++) { const e = $(`#ins [data-k="${k}"][data-i="${i}"]`); if (e && document.activeElement !== e) e.value = +o[k][i].toFixed(3); }
}
$('#ins').addEventListener('input', e => {
  const t = e.target, o = OBJ.get(S.sel); if (!o) return;
  const k = t.dataset.k, p = t.dataset.p;
  if (p) { const pv = o.p[p]; o.p[p] = typeof pv === 'boolean' ? t.checked : typeof pv === 'string' ? t.value : +t.value; if (o.type === 'light') { const l = MESH.get(o.id).children[0]; l.intensity = o.p.intensity; l.distance = o.p.range; } if (o.type === 'sobj') { clearTimeout(prevT); prevT = setTimeout(() => refreshPreview(o), 350); } }
  else if (k === 'pos' || k === 'rot' || k === 'scl') { const v = parseFloat(t.value); if (!isNaN(v)) { o[k][+t.dataset.i] = v; tf(o); selHelper(); } }
  else if (k === 'color') { o.color = t.value; recolor(o); }
  else if (k === 'solid') o.solid = t.checked;
  else if (k === 'name') { o.name = t.value; hier(); }
  chg();
});
$('#ins').addEventListener('change', e => {
  const o = OBJ.get(S.sel); if (!o) return;
  if (e.target.dataset.k === 'hidden') { o.hidden = e.target.checked; look(o); refreshPreview(o); hier(); updVis(); selHelper(); chg(); }
  if (e.target.id === 'addsc' && e.target.value) { o.scripts.push(+e.target.value); inspect(); chg(); }
});
$('#ins').addEventListener('click', e => {
  const ff = e.target.closest('.ff'); if (ff) { openEd(+ff.dataset.fid, ff.dataset.fk === 'sobj' ? 'sobj' : 'script'); return; }
  const o = OBJ.get(S.sel), b = e.target.closest('button'); if (!o || !b) return;
  if (b.dataset.ff) { S.ffOpen = S.ffOpen === o.id ? null : o.id; inspect(); return; }
  if (b.dataset.rm) { o.scripts = o.scripts.filter(i => i !== +b.dataset.rm); inspect(); chg(); }
  else if (b.dataset.a) act(b.dataset.a);
});

/* ---------- قسم البرمجة: تفعيل / إلغاء تفعيل ---------- */
function pList() {
  const on = S.scripts.filter(s => s.enabled).length;
  $('#pCount').textContent = `${on} / ${S.scripts.length} مفعّل`;
  $('#pList').innerHTML = S.scripts.map(s => {
    const n = S.objs.filter(o => o.scripts.includes(s.id)).length;
    return `<div class="pcard ${s.enabled ? 'is-on' : 'is-off'}" data-s="${s.id}">
      <div class="pc-top"><span class="dot"></span><span class="nm">📜 ${esc(s.name)}</span></div>
      <div class="pc-meta"><em>${s.enabled ? 'مفعّل — بيشتغل في الاختبار' : 'غير مفعّل — مش بيشتغل'}</em>${n ? `<em>· مربوط بـ ${n} كائن</em>` : ''}</div>
      <div class="pc-btns">
        <button data-tg="${s.id}" class="${s.enabled ? 'bad' : 'ok'}">${s.enabled ? 'إلغاء التفعيل' : 'تفعيل'}</button>
        <button data-ed="${s.id}">${ic('pen')}<i>تعديل</i></button>
        <button data-dl="${s.id}" class="red">${ic('trash')}</button>
      </div></div>`;
  }).join('') || '<p class="mut small">مفيش ملفات برمجة. اضغط ＋ ملف أو ⬆ رفع.</p>';
}
$('#pList').onclick = e => {
  const t = e.target.closest('button');
  if (t) {
    const id = +(t.dataset.tg || t.dataset.ed || t.dataset.dl);
    const s = S.scripts.find(x => +x.id === id);
    if (!s) return;
    if (t.dataset.tg != null) {
      s.enabled = !s.enabled;
      tip(s.enabled ? '✔ ' + s.name + ' مفعّل — هيشتغل في الاختبار' : '⛔ ' + s.name + ' اتلغى تفعيله');
      pList(); chg();
    } else if (t.dataset.ed != null) {
      openEd(id, 'script');
    } else if (t.dataset.dl != null) {
      if (!confirm('حذف الملف؟')) return;
      S.scripts = S.scripts.filter(x => +x.id !== id);
      S.objs.forEach(o => { o.scripts = (o.scripts || []).filter(i => +i !== id); });
      pList(); inspect(); chg();
    }
    return;
  }
  const c = e.target.closest('[data-s]');
  if (c) openEd(+c.dataset.s, 'script');
};
const _pNew = $('#pNew'), _pUp = $('#pUp');
if (_pNew) _pNew.onclick = () => {
  const s = {id: S.sid++, name: 'script_' + S.sid + '.js', code: TPL, enabled: true};
  S.scripts.push(s); pList(); openEd(s.id, 'script'); chg();
};
if (_pUp) _pUp.onclick = () => { const fl = $('#fl'); if (fl) { fl.dataset.m = 'js'; fl.click(); } };
const edL = () => (edK === 'sobj' ? S.sdefs : S.scripts);
function showEd(on) {
  const el = $('#ed');
  if (!el) return;
  if (on) {
    el.hidden = false;
    el.style.display = 'flex';
    el.setAttribute('aria-hidden', 'false');
  } else {
    el.hidden = true;
    el.style.display = 'none';
    el.setAttribute('aria-hidden', 'true');
    edI = null;
  }
}
function openEd(id, k) {
  edK = (k === 'sobj') ? 'sobj' : 'script';
  const nid = +id;
  const s = edL().find(x => +x.id === nid);
  if (!s) { tip('⚠ الملف غير موجود'); return; }
  edI = +s.id;
  const nameEl = $('#edName'), ta = $('#edT'), kind = $('#edKind');
  if (nameEl) nameEl.value = s.name || '';
  if (ta) ta.value = s.code || '';
  if (kind) kind.textContent = edK === 'sobj' ? 'كائن برمجي' : 'ملف برمجة';
  showEd(true);
  try { const sm = document.getElementById('edSaveMsg'); if (sm) { sm.className = ''; sm.textContent = ''; } } catch (e) {}
  try { if (ta) ta.focus(); } catch (e) {}
}
function saveEd() {
  const flash = (msg, isErr) => {
    try {
      const el = document.getElementById('edSaveMsg');
      if (el) {
        el.textContent = msg;
        el.className = isErr ? 'err show' : 'show';
        clearTimeout(flash._t);
        flash._t = setTimeout(() => { el.className = ''; el.textContent = ''; }, 2500);
      }
    } catch (_) {}
    try { tip(msg); } catch (_) {}
    console.log('[hawa-save]', msg);
  };
  try {
    if (edI == null && edI !== 0) {
      flash('⚠ مفيش ملف مفتوح للحفظ', true);
      return false;
    }
    const list = edL();
    const s = list.find(x => +x.id === +edI);
    if (!s) {
      flash('⚠ الملف غير موجود — أعد فتحه (id=' + edI + ')', true);
      return false;
    }
    const nameEl = document.getElementById('edName');
    const ta = document.getElementById('edT');
    const newName = (nameEl && String(nameEl.value || '').trim()) || s.name || 'untitled';
    const newCode = ta ? String(ta.value || '') : (s.code || '');
    s.name = newName;
    s.code = newCode;
    if (edK === 'sobj') {
      for (const o of S.objs) {
        if (o.type === 'sobj' && +o.def === +s.id) {
          const d = defOf(o.def);
          if (d && isBig(d.code)) o.base = true;
          try { fillDefaults(o); } catch (_) {}
        }
      }
      try { refreshPreviewsOf(s.id); } catch (e) { console.warn(e); }
    }
    try { pList(); } catch (e) { console.warn(e); }
    try { sList(); } catch (e) { console.warn(e); }
    try { inspect(); } catch (e) { console.warn(e); }
    try { chg(); } catch (e) { console.warn(e); }
    try { save(); } catch (e) { console.warn(e); }
    // حدّث اسم الملف في شريط المحرر
    if (nameEl) nameEl.value = s.name;
    flash('✔ تم الحفظ: ' + s.name + '  (' + newCode.length + ' حرف)');
    try {
      const btn = document.getElementById('edS');
      if (btn) {
        const prev = btn.style.background;
        btn.style.background = 'linear-gradient(180deg,#166534,#14532d)';
        btn.style.borderColor = '#34d399';
        setTimeout(() => { btn.style.background = prev; btn.style.borderColor = ''; }, 700);
      }
    } catch (_) {}
    return true;
  } catch (err) {
    console.error('saveEd failed', err);
    flash('خطأ في الحفظ: ' + (err && err.message || err), true);
    return false;
  }
}
function closeEd() { showEd(false); }
function deleteEd() {
  if (edI == null) return;
  if (!confirm('حذف الملف؟')) return;
  const id = +edI;
  if (edK === 'sobj') {
    try { invalidateGhostCache(id); } catch (e) {}
    S.sdefs = S.sdefs.filter(x => +x.id !== id);
    S.objs.filter(o => +o.def === id).forEach(o => delObj(o.id));
    try { if (GH) GH.userData.contentKey = ''; } catch (e) {}
  } else {
    S.scripts = S.scripts.filter(x => +x.id !== id);
    S.objs.forEach(o => { o.scripts = (o.scripts || []).filter(i => +i !== id); });
  }
  showEd(false);
  try { pList(); sList(); inspect(); } catch (e) {}
  chg();
  tip('تم حذف الملف');
}
// ربط أزرار المحرر — عدة طبقات عشان الزر يشتغل أكيد
window.__hawaSaveEd = function () { try { return saveEd(); } catch (e) { console.error(e); alert('خطأ في الحفظ: ' + (e && e.message || e)); return false; } };
window.__hawaCloseEd = function () { try { closeEd(); } catch (e) { console.error(e); } };
window.__hawaDelEd = function () { try { deleteEd(); } catch (e) { console.error(e); alert('خطأ في الحذف: ' + (e && e.message || e)); } };
(function bindEd() {
  const s = $('#edS'), x = $('#edX'), d = $('#edD'), t = $('#edT'), ed = $('#ed');
  const bindClick = (el, fn) => {
    if (!el) return;
    el.onclick = e => { e.preventDefault(); e.stopPropagation(); fn(); };
    el.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); fn(); }, true);
  };
  bindClick(s, () => window.__hawaSaveEd());
  bindClick(x, () => window.__hawaCloseEd());
  bindClick(d, () => window.__hawaDelEd());
  // تفويض أحداث على حاوية المحرر (لو الزر اتبدّل أو الأيقونة بلعت الكليك)
  if (ed) {
    ed.addEventListener('click', e => {
      const btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn || !ed.contains(btn)) return;
      if (btn.id === 'edS' || btn.closest('#edS')) { e.preventDefault(); e.stopPropagation(); window.__hawaSaveEd(); }
      else if (btn.id === 'edD' || btn.closest('#edD')) { e.preventDefault(); e.stopPropagation(); window.__hawaDelEd(); }
      else if (btn.id === 'edX' || btn.closest('#edX')) { e.preventDefault(); e.stopPropagation(); window.__hawaCloseEd(); }
    }, true);
    ed.addEventListener('mousedown', e => { if (e.target === ed) window.__hawaCloseEd(); });
  }
  if (t) t.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const a = t.selectionStart;
      t.setRangeText('  ', a, t.selectionEnd, 'end');
    }
    if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyS' || e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      e.stopPropagation();
      window.__hawaSaveEd();
    }
    if (e.key === 'Escape') { e.preventDefault(); window.__hawaCloseEd(); }
  });
})();
// Ctrl+S و Escape على مستوى المستند لما المحرر مفتوح (حتى لو التركيز على الاسم)
addEventListener('keydown', e => {
  const ed = $('#ed');
  if (!ed || ed.hidden || ed.style.display === 'none') return;
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyS' || e.key === 's' || e.key === 'S')) {
    e.preventDefault();
    e.stopPropagation();
    saveEd();
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closeEd();
  }
}, true);


/* ---------- قسم الكائنات البرمجية ---------- */
function sList() {
  $('#sCount').textContent = S.sdefs.length + ' ملف';
  $('#sList').innerHTML = S.sdefs.map(d => {
    const big = isBig(d.code), cnt = S.objs.filter(o => o.def === d.id).length;
    const armed = S.item === 's:' + d.id && S.tool === 'place';
    return `<div class="pcard ${armed ? 'is-on' : ''}" data-d="${d.id}">
      <div class="pc-top"><span class="nm">🎮 ${esc(d.name)}</span>${big ? '<span class="tag">محرك كبير</span>' : ''}</div>
      <div class="pc-meta"><em>${cnt ? cnt + ' في المشهد' : 'مش موجود في المشهد'}</em></div>
      <div class="pc-btns">
        <button data-pl="${d.id}" class="${armed ? 'on' : 'ok'}">${ic('plus')}<i>${armed ? 'جاهز للوضع' : 'وضع'}</i></button>
        <button data-ed="${d.id}" data-k="sobj">${ic('pen')}<i>تعديل</i></button>
        <button data-dd="${d.id}" class="red">${ic('trash')}</button>
      </div></div>`;
  }).join('') || '<p class="mut small">مفيش كائنات برمجية. اضغط ＋ كائن أو ⬆ رفع (ممكن ترفع tuktuk.js مباشرة).</p>';
}
$('#sList').onclick = e => {
  const t = e.target.closest('button');
  if (!t) {
    const c = e.target.closest('[data-d]');
    if (c) openEd(+c.dataset.d, 'sobj');
    return;
  }
  if (t.dataset.pl != null) {
    S.item = 's:' + t.dataset.pl;
    setTool('place');
    sList();
    return;
  }
  if (t.dataset.ed != null) {
    openEd(+t.dataset.ed, 'sobj');
    return;
  }
  if (t.dataset.dd != null) {
    const id = +t.dataset.dd;
    if (!confirm('حذف الكائن البرمجي وكل نسخه في المشهد؟')) return;
    try { invalidateGhostCache(id); } catch (e) {}
    S.sdefs = S.sdefs.filter(x => +x.id !== id);
    S.objs.filter(o => +o.def === id).forEach(o => delObj(o.id));
    try { if (GH) GH.userData.contentKey = ''; } catch (e) {}
    sList(); chg();
  }
};
const _sNew = $('#sNew'), _sUp = $('#sUp');
if (_sNew) _sNew.onclick = () => {
  const d = {id: S.did++, name: 'كائن_' + S.did, code: STPL};
  S.sdefs.push(d); sList(); openEd(d.id, 'sobj'); chg();
};
if (_sUp) _sUp.onclick = () => { const fl = $('#fl'); if (fl) { fl.dataset.m = 'sobj'; fl.click(); } };

/* ---------- حفظ / تحميل / تلقائي ---------- */
function save() { try { localStorage.setItem('hawa2', JSON.stringify({objs: S.objs, scripts: S.scripts, sdefs: S.sdefs, nid: S.nid, sid: S.sid, did: S.did})); } catch (e) {} }
let svT; let rfT; function chg() { clearTimeout(rfT); rfT = setTimeout(() => { refNames = null; }, 500); S.dirty = 1; clearTimeout(svT); svT = setTimeout(save, 400); refreshLive(); }
function ensureLive() {
  for (const [pid, id] of [['progP', 'pLive'], ['sobjP', 'sLive']]) {
    const root = document.getElementById(pid);
    if (root && !document.getElementById(id)) {
      const d = document.createElement('div'); d.id = id;
      d.style.cssText = 'font:600 11px/1.5 Consolas,monospace;direction:ltr;text-align:left;padding:5px 8px;margin:6px 0;border-radius:8px;background:rgba(56,217,245,.08);border:1px solid rgba(56,217,245,.25);color:#7dd3fc';
      const row = root.querySelector('.row'); if (row) row.after(d);
    }
  }
}
let liveT;
function refreshLive() {
  clearTimeout(liveT);
  liveT = setTimeout(() => {
    ensureLive();
    const info = `● تلقائي · ${new Date().toLocaleTimeString('ar-EG')} · ${S.objs.length} كائن · ${S.scripts.filter(x => x.enabled).length}/${S.scripts.length} ملف مفعّل · ${S.sdefs.length} كائن برمجي`;
    for (const id of ['pLive', 'sLive']) { const el = document.getElementById(id); if (el) el.textContent = info; }
  }, 250);
}
function norm(o) {
  if (!o || !DEF[o.type]) return null;
  const d = DEF[o.type], v3 = (a, f) => Array.isArray(a) && a.length === 3 ? a.map(Number) : [...f];
  const sd = o.type === 'sobj' ? defOf(o.def) : null, big = !!sd && isBig(sd.code);
  return {id: S.nid++, def: o.def, name: o.name || d.n, type: o.type, pos: v3(o.pos, [0, 0, 0]), rot: v3(o.rot, [0, 0, 0]), scl: v3(o.scl, d.s),
    color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : d.c, solid: o.solid != null ? !!o.solid : !!d.solid, hidden: !!o.hidden,
    base: !!o.base || big, scripts: Array.isArray(o.scripts) ? o.scripts : [], p: {...(d.p || {}), ...(o.p || {})}};
}
function loadData(d, append) {
  if (S.mode === 'play') playStop();
  if (Array.isArray(d)) { d = {objs: d}; append = true; }
  if (!append) {
    clearAll(); S.nid = 1;
    S.scripts = (d.scripts || []).map(s => ({id: +s.id, name: s.name, code: s.code, enabled: s.enabled != null ? !!s.enabled : !!s.global}));
    S.sid = Math.max(1, ...S.scripts.map(s => s.id + 1));
    S.sdefs = (d.sdefs || []).map(x => ({id: +x.id, name: x.name, code: x.code}));
    S.did = Math.max(1, ...S.sdefs.map(x => x.id + 1));
  }
  for (const r of d.objs || []) { const o = norm(r); if (o) { o.scripts = (r.scripts || []).filter(i => S.scripts.some(s => s.id === i)); o.def = r.def; reg(o); } }
  hier(); pList(); sList(); inspect(); chg();
}
const _bSave = $('#bSave'); if (_bSave) _bSave.onclick = () => { dl('hawa-project.json', JSON.stringify({objs: S.objs, scripts: S.scripts, sdefs: S.sdefs}, null, 1), 'application/json'); tip('تم تنزيل المشروع ✔'); };
const _bLoad = $('#bLoad'); if (_bLoad) _bLoad.onclick = () => { const fl = $('#fl'); if (fl) { fl.dataset.m = 'json'; fl.click(); } };
$('#fl').onchange = async e => {
  const m = e.target.dataset.m;
  for (const f of e.target.files) {
    const t = await f.text();
    if (m === 'js') { S.scripts.push({id: S.sid++, name: f.name, code: t, enabled: true}); pList(); }
    else if (m === 'sobj') { const d = {id: S.did++, name: f.name.replace(/\.[^.]+$/, ''), code: t}; S.sdefs.push(d); sList(); }
    else try { loadData(JSON.parse(t)); } catch (x) { alert('ملف غير صالح'); }
  }
  e.target.value = ''; chg();
};
function dl(n, t, m) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], {type: (m || 'text/plain') + ';charset=utf-8'})); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function autoText() {
  const sec = S.mode === 'play' ? 'play' : S.section, names = {play: 'وضع الاختبار', prog: 'قسم البرمجة', sobj: 'قسم الكائنات البرمجية', objects: 'قسم الكائنات'};
  const sm = o => `id=${o.id} «${o.name}» [${o.type}] pos=[${o.pos.map(v => +v.toFixed(2))}] rot=[${o.rot.map(v => +v.toFixed(1))}] scl=[${o.scl.map(v => +v.toFixed(2))}] color=${o.color}${o.hidden ? ' hidden' : ''}${o.scripts && o.scripts.length ? ' scripts=' + o.scripts.join(',') : ''}`;
  const playerDesc = playerNote();   // يتعرف على الشخصية الحالية ويفصّل كل المكونات + كتالوج كل الـ styles

  let t = `HAWA_ENGINE_AUTO_V2_LEGENDARY
=== ملف تلقائي (${names[sec]}) — Hawa Engine صغير محسّن بأسلوب المحرك الكبير ===
التاريخ: ${new Date().toLocaleString('ar-EG')}

=== FIDELITY_FIRST (أهم قاعدة — طبق الأصل حرفياً) ===
نفّذ طلب المستخدم بالظبط كما كتبه — ممنوع تخترع شكل/ميكانيكس/ألوان/عناصر زيادة من عندك.
لو قال «مكعب أحمر» → مكعب أحمر فقط. لو قال «صاروخ يضرب اللاعبين واحد ورا التاني» → نفس التسلسل بدون زخرفة زائدة.
ممنوع: إضافة ديكور عشوائي، أشكال من الخيال، أنظمة لم يطلبها، أزرار UI زيادة، مؤثرات زيادة.
مسموح الإبداع فقط في جودة الكود (نظافة، أداء، تزامن أونلاين، عدم أخطاء) — مش في تغيير مضمون الطلب.

=== OUTPUT_RULES (قواعد الإخراج الإجبارية — اقرأها مرتين) ===
1) المخرجات النهائية = كود JavaScript نقي فقط. ممنوع HTML، ممنوع ملف .html، ممنوع <!DOCTYPE>، ممنوع <html>، ممنوع <script> tags، ممنوع markdown code fences (\`\`\`) حول الكود النهائي.
2) ممنوع أي شرح بعد الكود. ممنوع جملة «تم بنجاح» أو «هذا الكود يفعل كذا». الكود لوحده.
3) لو الطلب برمجة أو كائن برمجي: رجّع ملف .js واحد (أو أكواد منفصلة واضحة باسم الملف) بالشكل الكامل للمحرك الكبير.
4) لو الطلب كائنات عادية (قسم objects): رجّع JSON فقط (مصفوفة) بدون أي نص زيادة.
5) الشكل الإجباري للكود (كائنات برمجية / سكربتات):
(function (Game, root) {
  "use strict";
  if (!Game || !root) return;
  var THREE = Game.THREE || (typeof window !== "undefined" ? window.THREE : null);
  if (!THREE) return;
  // ... defineParams + onUpdate + cleanup ...
})(Game, root);
6) استخدم Game.defineParams([...]) لكل قيمة مهمة (سرعة، لون، مدة...) مع label فيه الوحدة.
7) استخدم Game.onUpdate(function(dt){...}) للحلقة. dt بالثواني. محدود.
8) كل بناء تحت root. ممنوع root.position.set(0,0,0). خليه مكان الوضع.
9) مركبة/كائن قابل للركوب: root.userData.customDrive = true دائماً. ممنوع isVehicle = true على مركبة سكربت (ده بيفتح واجهة F/G الرخيصة).
10) بعد الكود: صمت تام.

=== QUALITY_BAR (واقعية + أسطوري) ===
- واقعي = نسب صحيحة، وزن بصري، ظل، خشونة/معدنية منطقية، مفيش تقاطع ميشي.
- أسطوري = لمسة فخامة: تباين ألوان قوي، حواف واضحة، تفاصيل ذهبية/مضيئة بحساب، حضور قوي.
- مش كرتوني مسطّح ولا مكعبات عشوائية.
- انتقالات ناعمة (lerp/damp). feedback خفيف (صوت/subtitle/ضوء) عند الأحداث المهمة.
- cleanup كامل عند إزالة الكائن (return false من onUpdate أو دالة cleanup).

${playerDesc}

## نظام الإحداثيات (موحّد)
- X يمين/يسار، Y أعلى/أسفل، Z أمام/خلف. الأرض y=0.
- الشبكة 200×200، خلية 1 وحدة (متر تقريباً).
- استخدم game.find('اسم') أو id. عند تغيير الاسم يتحدث المرجع.

`;

  if (sec === 'objects') {
    t += `## المطلوب من الـ AI (قسم الكائنات)
كمّل بناء المشهد. رجّع JSON فقط (مصفوفة) تقدر تحمّله بزر «تحميل».
الأنواع: ${Object.keys(DEF).filter(k => k !== 'respawn' && k !== 'sobj').join(', ')}, respawn
شكل العنصر: {"type":"cube","name":"..","pos":[x,y,z],"rot":[0,0,0],"scl":[1,1,1],"color":"#8fa3b8","solid":true,"hidden":false}
الأرض عند y=0.
ممنوع أي نص خارج الـ JSON.

## المشهد الحالي (${S.objs.length} كائن)
` + S.objs.map(sm).join('\n') + '\n\n## JSON كامل\n' + JSON.stringify(S.objs.map(({id, type, name, pos, rot, scl, color, solid, hidden, scripts}) => ({id, type, name, pos, rot, scl, color, solid, hidden, scripts})));
  } else if (sec === 'sobj') {
    t += `## المطلوب من الـ AI (قسم الكائنات البرمجية)
اكتب كائن برمجي واحد أو أكثر كملف .js نقي.
الشكل الإجباري:
(function (Game, root) {
  "use strict";
  if (!Game || !root) return;
  var THREE = Game.THREE || window.THREE;
  if (!THREE) return;
  if (typeof Game.defineParams === "function") {
    Game.defineParams([ /* params */ ]);
  }
  // بناء الميشي تحت root
  // Game.onUpdate(function(dt){ ... })
  // cleanup عند الحاجة
})(Game, root);

${API}

## كائنات العالم المرتبطة (بالاسم و id)
${S.objs.map(sm).join('\n') || '(لا يوجد)'}

## الكائنات البرمجية الحالية
${S.sdefs.map(d => `--- ${d.name} (id=${d.id}) ---\n${d.code}`).join('\n\n') || '(لا يوجد)'}

=== تذكير نهائي ===
رجّع JavaScript فقط. ممنوع HTML. ممنوع شرح بعد الكود.
`;
  } else if (sec === 'prog') {
    t += `## المطلوب من الـ AI (قسم البرمجة)
اكتب سكربتات JavaScript للمحرك. كل سكربت يتفعّل بزر «تفعيل».
الشكل الإجباري (يفضّل الشكل الكامل):
(function (Game, root) {
  "use strict";
  // أو الشكل الخفيف: function onStart / onUpdate / onTouch
  ...
})(Game, root);

يمكن التحكم في: الكاميرا (game.camera / Game.setCameraFeel)، الجرافيكس والسماء، خواص اللاعب (setPlayerLimb)، HUD، صوت.

${API}

## كائنات العالم (للاستهداف بالاسم أو id)
${S.objs.map(sm).join('\n') || '(فارغ)'}

## السكربتات الحالية
${S.scripts.map(s => `--- ${s.name}${s.enabled ? ' (مفعّل)' : ' (غير مفعّل)'} ---\n${s.code}`).join('\n\n') || '(لا يوجد)'}

=== تذكير نهائي ===
رجّع JavaScript فقط. ممنوع HTML. ممنوع شرح بعد الكود.
`;
  } else {
    const p = RT ? RT.p : {x: 0, y: 0, z: 0};
    t += `## حالة الاختبار
العملات: ${RT ? RT.score : 0}
موضع اللاعب: ${[p.x, p.y, p.z].map(v => v.toFixed(2))}
أخطاء السكربتات:
${S.err.join('\n') || '(لا يوجد)'}`;
  }
  return {sec, t: t + coordBlock()};
}
function coordBlock() {
  const r3 = a => '[' + a.map(v => +(+v).toFixed(2)) + ']';
  const sp = S.objs.filter(o => o.type === 'respawn' || o.type === 'online_spawn').map(o => `${o.name} id=${o.id} pos=${r3(o.pos)}`);
  const pl = RT && RT.p ? r3([RT.p.x, RT.p.y, RT.p.z]) + ' (وقت الاختبار الحالي)' : 'غير في الاختبار الآن';
  const cam = OB && OB.t ? r3([OB.t.x, OB.t.y, OB.t.z]) : '—';
  return `\n## الإحداثيات (زر 📍 إحداثيات)\n- نظام: X يمين/يسار، Y أعلى/أسفل، Z أمام/خلف، الأرض y=0، الوحدات متر تقريباً.\n- موضع اللاعب: ${pl}\n- هدف الكاميرا: ${cam}\n- نقاط البداية: ${sp.join(' | ') || '(لا يوجد — ضيف كائن respawn أو online_spawn)'}\n- كل كائن في الأقسام فيه pos=[x,y,z] و rot و scl.\n`;
}
(function bindAuto() {
  const run = (forceSec) => {
    if (forceSec) S.section = forceSec;
    const {sec, t} = autoText();
    dl('hawa-auto-' + sec + '.txt', t);
    tip('اتحمّل ملف تلقائي: ' + sec);
  };
  const bA = $('#bAuto'), pA = $('#pAuto'), sA = $('#sAuto');
  if (bA) bA.onclick = () => run(null);
  if (pA) pA.onclick = () => run('prog');
  if (sA) sA.onclick = () => run('sobj');
})();

/* =================================================================
   الاختبار — طبقة منفصلة تماماً
   ================================================================= */

/* ---------- شخصية بمفاصل هرمية ---------- */
// ===== إعدادات شخصية اللاعب (تتحمّل من player_config.json تلقائياً) =====
const PLAYER_DEF = {
  style: 'suit',                  // 'suit' = شاب بالبدلة (الافتراضي) | 'soldier' = جندي لوباي | 'lowpoly' = لوباي كيوت قديم | 'realistic' = واقعية | 'armor' = مدرّع
  skin: '#f5c08f', skinD: '#e0a070', hair: '#3a2616', iris: '#2a3f5a',
  shirt: '#f1f1ee', pants: '#34415e', jacket: '#34415e', tie: '#c0392b', shoes: '#1d1b1b', belt: '#1d1b1b',
  vest: '#4f5f2e', helmet: '#6a8040', glove: '#33353a', scarf: '#e0483c', pack: '#9c8553',
  hairStyle: 'short', beard: false, glasses: false, headScale: 1.0,
  abaya: '#1f2329', trim: '#c9a96e', hood: false
};
const PCFG = JSON.parse(JSON.stringify(PLAYER_DEF));
function loadPlayerCfg() {
  try {
    fetch('player_config.json', {cache: 'no-store'})
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j && typeof j === 'object') { Object.assign(PCFG, j); if (RT && RT.rig) rebuildLocalRig(); } })
      .catch(() => {});
  } catch (e) {}
}
function rebuildLocalRig() {   // لو ملف الشخصية وصل بعد ما اللاعب اتبنى → نعيد بناءه بالألوان الصح
  try {
    const o = RT.rig, nr = makeRig(); nr.root.position.copy(o.root.position); nr.root.rotation.y = o.root.rotation.y;
    scene.remove(o.root); RT.rig = nr; scene.add(nr.root);
  } catch (e) {}
}
// لقطة ألوان خامات أي مجسم (لون + إضاءة) — عشان لو سكربت غيّر ألوان اللاعب/الكائن، الباقي يشوفوا نفس الألوان
function snapMats(root) {
  const seen = new Set(), out = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      if (!m || seen.has(m)) continue; seen.add(m);
      out.push(m.color ? m.color.getHex() : -1, m.emissive ? m.emissive.getHex() : -1);
    }
  });
  return out;
}
function applyMats(root, arr) {
  if (!root || !Array.isArray(arr)) return false;
  const seen = new Set(), mats = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { if (m && !seen.has(m)) { seen.add(m); mats.push(m); } }
  });
  if (mats.length * 2 !== arr.length) return false;
  mats.forEach((m, i) => {
    const c = arr[2 * i], e = arr[2 * i + 1];
    if (c >= 0 && m.color && m.color.getHex() !== c) m.color.setHex(c);
    if (e >= 0 && m.emissive && m.emissive.getHex() !== e) m.emissive.setHex(e);
  });
  return true;
}
function playerNote() {
  const st = String(PCFG.style || 'suit').toLowerCase();
  const cfgJson = '```json\n' + JSON.stringify(PCFG, null, 2) + '\n```';
  const joints = 'المفاصل (setPlayerLimb / Game.setPlayerLimb / jointOf / getBone):\n' +
    '  rArm, lArm, rForearm, lForearm, rLeg, lLeg, rShin, lShin, rFoot, lFoot, spine, head\n' +
    'مثال: Game.setPlayerLimb(0, "rArm", -0.8, 0, 0.2, {lock:true});\n';
  const faceApi =
    'الوجه والتعبيرات (متزامنة أونلاين):\n' +
    '  - رمش تلقائي + سكاد عين (نظرات عشوائية عند الوقوف)\n' +
    '  - تتبع نظر العين حسب الكاميرا + ميل الرأس\n' +
    '  - مفتاح T = كلام (فم يتحرك) · Y = ابتسامة · U = دهشة (حواجب+عينين)\n' +
    '  - مايك B: صوت حقيقي → فم + اهتزاز رأس. game.voice.set({sensitivity,maxMouth,headShake,headShakeEnabled,smoothing,highpass,lowpass,noiseGate,shape,gain,enabled}) / get / toggle / isOn / level\n';
  const common =
    'game.player = {position, velocity, grounded, mesh, yaw, pitch, ...}\n' +
    'game.coords / game.getCoord("x"|"y"|"z") · game.setHud(html) / clearHud()\n' +
    'لتغيير الشكل أو الألوان: عدّل player_config.json (أو أرسل appearance من الشبكة) ثم أعد بناء الشخصية.\n';

  // وصف كل الشخصيات المتاحة (عشان الـ AI يعرفها كلها حتى لو الحالية مختلفة)
  const catalog =
    '### كتالوج الشخصيات المتاحة (style في player_config.json)\n' +
    '- **suit** (الافتراضي): شاب لوباي ببدلة — جاكت + قميص + كرافتة فيزياء + بنطلون + جزمة. hairStyle: short|long|bun · glasses · headScale\n' +
    '  ألوان: skin, skinD, hair, iris, shirt, jacket, pants, tie, shoes, belt\n' +
    '- **soldier**: جندي لوباي — خوذة+نظارة+نجمة، سترة تكتيكية، شنطة ضهر+هوائي، وشاح فيزياء، قفازات، جزمة، ميداليات. ظل ناعم.\n' +
    '  ألوان إضافية: vest, helmet, glove, scarf, pack (+ الألوان الأساسية)\n' +
    '- **lowpoly**: لوباي كيوت قديم — أسطح مسطحة، راس أكبر نسبياً، ألوان صريحة. نفس هيكل المفاصل.\n' +
    '  ألوان: skin, skinD, hair, iris, shirt, pants, shoes, belt · hairStyle · headScale\n' +
    '- **realistic**: شخصية واقعية — جلد بمسام (bump)، ملابس بقماش ولمعة، شعر/لحية اختيارية.\n' +
    '  ألوان: skin, skinD, hair, iris, shirt, pants, shoes, belt · hairStyle · beard · headScale\n' +
    '- **abaya**: عباءة — روب طويل بحاشية ذهبية، هود اختياري. ألوان: abaya, trim, hood + skin/hair/iris\n' +
    '- **armor**: مدرّع أصلي — درع معدني + كاب. ألوان: trim, belt + skin...\n\n';

  let title, body;
  if (st === 'suit') {
    title = '## الشخصية الحالية: شاب بالبدلة (style: "suit")';
    body = 'مكونات الهيكل: pelvis → waist → chest → neck → head\n' +
      '  - الرأس: عيون (iris+pupil قابلة للدوران) + جفون رمش + حواجب + شفايف علوية/سفلية + شعر (short/long/bun) + نظارة اختيارية + ودان ملزوقة\n' +
      '  - الجذع: قميص + جاكت\n' +
      '  - الرقبة/الصدر: كرافتة بفيزياء نوابض (sec)\n' +
      '  - الأرجل: بنطلون + جزمة (hip/knee/ankle + toe)\n' +
      '  - الأيدي: كتف/كوع/رسغ + 4 أصابع × 3 مفاصل + إبهام × 2\n' +
      '  - ظل دائري ناعم تحت القدمين (blob)\n';
  } else if (st === 'soldier') {
    title = '## الشخصية الحالية: جندي لوباي (style: "soldier")';
    body = 'مكونات الهيكل: pelvis → waist → chest → neck → head\n' +
      '  - الرأس: عيون+جفون+حواجب+شفايف + خوذة ثابتة بنظارة ونجمة وتمويه\n' +
      '  - الجذع: سترة تكتيكية بجيوب + قميص تحتها\n' +
      '  - فيزياء ثانوية (sec): وشاح أحمر (5 قطع نوابض) + شنطة ضهر + هوائي + ميداليات + ارتداد مع الخطوات/الهبوط\n' +
      '  - الأيدي: قفازات بأصابع قابلة للثني\n' +
      '  - الأرجل: جزمة عسكرية + ظل ناعم (blob)\n';
  } else if (st === 'lowpoly') {
    title = '## الشخصية الحالية: لوباي كيوت (style: "lowpoly")';
    body = 'مكونات: نفس الهيكل الهرمي (pelvis/waist/chest/neck/head + أطراف) بأسطح flatShading وألوان صريحة.\n' +
      '  - وجه كيوت: عيون كبيرة نسبياً، رمش، تعبيرات T/Y/U\n' +
      '  - شعر حسب hairStyle · headScale يتحكم بحجم الرأس\n';
  } else if (st === 'realistic') {
    title = '## الشخصية الحالية: واقعية (style: "realistic")';
    body = 'مكونات: جلد بـ MeshPhysicalMaterial + bumpMap مسام، ملابس بقماش (sheen).\n' +
      '  - وجه تفصيلي: عيون كروية (iris/pupil)، جفون، حواجب، شفايف، خدود اختيارية\n' +
      '  - شعر/لحية حسب hairStyle و beard · headScale\n';
  } else if (st === 'abaya') {
    title = '## الشخصية الحالية: عباءة (style: "abaya")';
    body = 'مكونات: روب طويل من الخصر + حاشية ذهبية (trim) + هود اختياري (hood).\n' +
      '  - وجه ويدين ظاهرين، باقي الجسم تحت العباءة\n';
  } else {
    title = '## الشخصية الحالية: مدرّع / افتراضي (style: "' + st + '")';
    body = 'مكونات: درع معدني + كاب فيزياء + هيكل مفاصل كامل.\n';
  }

  return title + '\n' +
    'الشخصية مبنية داخل المحرك (ملف player_config.json). التعرف التلقائي من PCFG.style.\n\n' +
    body + '\n' +
    faceApi + '\n' +
    joints + '\n' +
    'الإعدادات الحالية (player_config.json / appearance):\n' + cfgJson + '\n' +
    common + '\n' +
    catalog;
}
const PSC = 1.2, RIDE_SC = .9;   // حجم الشخصية العادي (أكبر وأوضح) / وهي راكبة
let _NOISE = null;
function faceNoise() {          // ملمس مسام وتفاصيل جلد/قماش (bump)
  if (_NOISE) return _NOISE;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), im = g.createImageData(256, 256);
  for (let i = 0; i < im.data.length; i += 4) { const v = 150 + (Math.random() - .5) * 70; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  _NOISE = new T.CanvasTexture(c); _NOISE.wrapS = _NOISE.wrapT = T.RepeatWrapping; _NOISE.repeat.set(3, 3);
  return _NOISE;
}
/* ---------- صوت / مايك (B) + اهتزاز الفم/الرأس عند وجود صوت فعلي ---------- */
const VOICE_DEF = {
  enabled: true,           // السماح باهتزاز الوجه من الصوت (أونلاين فقط يظهر الزر)
  sensitivity: 0.012,      // عتبة الضوضاء (أقل = أكثر حساسية للصوت)
  maxMouth: 0.72,          // أقصى فتح فم من الصوت
  headShake: 0.045,        // سعة اهتزاز الرأس
  headShakeEnabled: true,  // تفعيل/إيقاف اهتزاز الرأس
  smoothing: 0.32,         // تنعيم المستوى (0–1)
  highpass: 85,            // تردد عالي-تمرير (يزيل همهمة)
  lowpass: 7500,           // تردد منخفض-تمرير
  noiseGate: 0.008,        // بوابة ضوضاء إضافية
  shape: 'natural',        // natural | cartoon (شكل فتح الفم)
  gain: 1.35               // تضخيم المستوى قبل التطبيق
};
const VOICE_CFG = Object.assign({}, VOICE_DEF);

const VoiceChat = {
  on: false,
  level: 0,          // 0–1 بعد التنعيم (صوت فعلي فقط)
  raw: 0,
  stream: null,
  ac: null,
  analyser: null,
  data: null,
  src: null,
  filters: null,
  _btn: null,
  _remoteAudios: new Map(),
  _mediaCalls: new Map(),
  _lanTracks: new Map(),
  _wantOn: false,

  ensureBtn() {
    let b = document.getElementById('pMic');
    if (!b) {
      b = document.createElement('button');
      b.id = 'pMic'; b.type = 'button'; b.title = 'تفعيل/إيقاف المايك (B)';
      b.innerHTML = '<span class="mic-ico" aria-hidden="true"><svg class="r" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/><line x1="4" y1="4" x2="20" y2="20"/></svg><svg class="g" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg></span><kbd>B</kbd><span class="mic-lbl">مايك</span>';
      const play = document.getElementById('play');
      if (play) play.appendChild(b);
      else document.body.appendChild(b);
    }
    // فرض الظهور أسفل اليمين (حتى لو CSS اتلخبط)
    b.style.cssText = (b.getAttribute('style') || '') + ';position:fixed;bottom:16px;right:16px;left:auto;z-index:9999;display:flex;align-items:center;gap:8px;visibility:visible;opacity:1;pointer-events:auto;';
    if (b && !b._voiceBound) {
      b._voiceBound = 1;
      b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); this.toggle(); });
    }
    this._btn = b;
    this._syncBtn();
    return b;
  },
  _syncBtn() {
    const b = this._btn || document.getElementById('pMic');
    if (!b) return;
    b.classList.toggle('on', !!this.on);
    b.classList.toggle('live', !!this.on && this.level > 0.05);
    const lbl = b.querySelector('.mic-lbl');
    if (lbl) lbl.textContent = this.on ? (this.level > 0.05 ? 'يتكلم' : 'مايك') : 'مايك';
  },
  set(opts) {
    if (!opts || typeof opts !== 'object') return this.get();
    for (const k of Object.keys(VOICE_DEF)) {
      if (opts[k] != null) VOICE_CFG[k] = opts[k];
    }
    this._rebuildFilters();
    return this.get();
  },
  get() { return Object.assign({}, VOICE_CFG, { on: this.on, level: +this.level.toFixed(3) }); },
  isOn() { return !!this.on; },
  level01() { return this.level; },

  async toggle() {
    if (this.on || this._wantOn) return this.off();
    return this.start();
  },
  async start() {
    this._wantOn = true;
    this.ensureBtn();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        say('⚠ المتصفح لا يدعم المايك', 3000);
        this._wantOn = false; return false;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        },
        video: false
      });
      if (!this._wantOn) { stream.getTracks().forEach(t => t.stop()); return false; }
      this.stream = stream;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ac = new AC();
      if (this.ac.state === 'suspended') try { await this.ac.resume(); } catch (_) {}
      this.src = this.ac.createMediaStreamSource(stream);
      this.analyser = this.ac.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.35;
      this.data = new Uint8Array(this.analyser.frequencyBinCount);
      this._rebuildFilters();
      this.on = true;
      this._syncBtn();
      this._shareStream();
      say('🎙 المايك مفعّل · تكلم عشان الفم يهتز', 2200);
      return true;
    } catch (e) {
      this._wantOn = false;
      this.on = false;
      this._syncBtn();
      say('⚠ رفض المايك أو غير متاح: ' + (e.message || e), 4000);
      return false;
    }
  },
  _rebuildFilters() {
    if (!this.ac || !this.src || !this.analyser) return;
    try { this.src.disconnect(); } catch (_) {}
    try { if (this.filters) this.filters.forEach(f => { try { f.disconnect(); } catch (_) {} }); } catch (_) {}
    const hp = this.ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = +VOICE_CFG.highpass || 85; hp.Q.value = 0.7;
    const lp = this.ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = +VOICE_CFG.lowpass || 7500; lp.Q.value = 0.7;
    this.filters = [hp, lp];
    this.src.connect(hp); hp.connect(lp); lp.connect(this.analyser);
  },
  off() {
    this._wantOn = false;
    this.on = false;
    this.level = 0; this.raw = 0;
    try {
      if (this.stream) this.stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
    } catch (_) {}
    this.stream = null;
    try { if (this.src) this.src.disconnect(); } catch (_) {}
    try { if (this.filters) this.filters.forEach(f => { try { f.disconnect(); } catch (_) {} }); } catch (_) {}
    this.src = null; this.filters = null; this.analyser = null; this.data = null;
    try { if (this.ac) this.ac.close(); } catch (_) {}
    this.ac = null;
    this._stopSharing();
    this._syncBtn();
    return false;
  },
  tick() {
    if (!this.on || !this.analyser || !this.data) {
      this.level = this.level * 0.85;
      this._syncBtn();
      return this.level;
    }
    // بعض المتصفحات تعلّق AudioContext بعد التفاعل الأول — نرجّعه
    if (this.ac && this.ac.state === 'suspended') {
      try { this.ac.resume(); } catch (_) {}
    }
    this.analyser.getByteTimeDomainData(this.data);
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) {
      const v = (this.data[i] - 128) / 128;
      sum += v * v;
    }
    let rms = Math.sqrt(sum / this.data.length);
    const gate = Math.max(+VOICE_CFG.noiseGate || 0, +VOICE_CFG.sensitivity || 0.018);
    if (rms < gate) rms = 0;
    else rms = (rms - gate) / (1 - gate);
    rms = Math.min(1, rms * (+VOICE_CFG.gain || 1));
    this.raw = rms;
    const sm = Math.min(1, Math.max(0.05, +VOICE_CFG.smoothing || 0.28));
    this.level = this.level + (rms - this.level) * (rms > this.level ? Math.min(1, sm * 2.2) : sm);
    if (this.level < 0.008) this.level = 0;
    this._syncBtn();
    return this.level;
  },
  mouthAmount() {
    if (!VOICE_CFG.enabled || !this.on) return 0;
    let m = this.level * (+VOICE_CFG.maxMouth || 0.65);
    if (VOICE_CFG.shape === 'cartoon') m = Math.pow(m, 0.65) * 1.05;
    return Math.min(1, m);
  },
  headShakeAmount() {
    if (!VOICE_CFG.enabled || !VOICE_CFG.headShakeEnabled || !this.on) return 0;
    return this.level * (+VOICE_CFG.headShake || 0.045);
  },

  _shareStream() {
    if (!this.stream || !NetMP || !NetMP.on) return;
    if (NetMP.transport === 'peerjs' && NetMP.peer) {
      for (const [pid] of NetMP.conns) this._callPeer(pid);
    }
    if (NetMP.transport === 'lan' && NetMP._dcMap) {
      for (const [pid, entry] of NetMP._dcMap) this._addLanTrack(pid, entry);
    }
  },
  _stopSharing() {
    for (const [, call] of this._mediaCalls) {
      try { call.close(); } catch (_) {}
    }
    this._mediaCalls.clear();
    for (const [, sender] of this._lanTracks) {
      try { if (sender && sender.track) sender.track.stop(); } catch (_) {}
    }
    this._lanTracks.clear();
  },
  _callPeer(peerId) {
    if (!this.stream || !NetMP.peer || this._mediaCalls.has(peerId)) return;
    try {
      const call = NetMP.peer.call(peerId, this.stream);
      if (!call) return;
      this._mediaCalls.set(peerId, call);
      call.on('stream', remote => this._playRemote(peerId, remote));
      call.on('close', () => { this._mediaCalls.delete(peerId); this._stopRemote(peerId); });
      call.on('error', () => { this._mediaCalls.delete(peerId); });
    } catch (e) { console.warn('voice call', e); }
  },
  _answerCall(call) {
    if (!call) return;
    const pid = call.peer;
    try {
      if (this.stream && this.on) call.answer(this.stream);
      else call.answer();
      this._mediaCalls.set(pid, call);
      call.on('stream', remote => this._playRemote(pid, remote));
      call.on('close', () => { this._mediaCalls.delete(pid); this._stopRemote(pid); });
    } catch (e) { console.warn('voice answer', e); }
  },
  _addLanTrack(peerId, entry) {
    if (!this.stream || !entry || !entry.pc) return;
    try {
      const track = this.stream.getAudioTracks()[0];
      if (!track) return;
      const sender = entry.pc.addTrack(track, this.stream);
      this._lanTracks.set(peerId, sender);
      entry.pc.ontrack = (ev) => {
        if (ev.streams && ev.streams[0]) this._playRemote(peerId, ev.streams[0]);
      };
    } catch (e) { console.warn('lan track', e); }
  },
  _playRemote(peerId, stream) {
    this._stopRemote(peerId);
    try {
      const a = new Audio();
      a.autoplay = true;
      a.srcObject = stream;
      a.volume = 1;
      a.play().catch(() => {});
      this._remoteAudios.set(peerId, a);
    } catch (_) {}
  },
  _stopRemote(peerId) {
    const a = this._remoteAudios.get(peerId);
    if (a) {
      try { a.pause(); a.srcObject = null; } catch (_) {}
      this._remoteAudios.delete(peerId);
    }
  },
  onPeerConnected(peerId) {
    if (this.on && this.stream) this._callPeer(peerId);
  },
  destroy() {
    this.off();
    for (const pid of [...this._remoteAudios.keys()]) this._stopRemote(pid);
  }
};

// تعبيرات الوجه المحلية (T كلام، Y ابتسامة، U دهشة) + الرمش + صوت المايك
function localFace(rig) {
  const bl = rig.st.blinkT > 0 ? Math.sin((1 - rig.st.blinkT / .15) * Math.PI) : 0;
  const talkKey = K.KeyT ? .3 + .3 * Math.abs(Math.sin(performance.now() / 85)) : 0;
  const talkMic = VoiceChat.mouthAmount();
  const talk = Math.max(talkKey, talkMic);
  return {bl, mo: talk, sm: K.KeyY ? 1 : 0, su: K.KeyU ? 1 : 0, br: K.KeyU ? 1 : (K.KeyY ? .25 : 0), vo: VoiceChat.level01()};
}
// يطبّق تعبيرات الوجه على أي رig (محلي أو لاعب بعيد)
function applyFace(rig, f, dt) {
  if (!rig || !rig.lipU || !f) return;
  const k = Math.min(1, dt * 12);
  const s = rig.fs || (rig.fs = {mo: 0, sm: 0, su: 0, br: 0});
  s.mo = _lerp(s.mo, f.mo || 0, k); s.sm = _lerp(s.sm, f.sm || 0, k); s.su = _lerp(s.su, f.su || 0, k); s.br = _lerp(s.br, f.br || 0, k);
  rig.lipD.position.y = .04 - s.mo * .02; rig.lipU.position.y = .052 + s.mo * .008;
  rig.lipU.scale.x = rig.lipD.scale.x = 1 + s.sm * .45;
  rig.lipD.scale.y = 1 + s.mo * 2.5;
  for (const b of rig.brows) b.position.y = .165 + s.br * .014 + s.su * .01;
  for (const e of rig.eyes) e.scale.y = 1 + s.su * .22;
  if (f.bl != null) for (const l of rig.lids) l.scale.y = .0001 + f.bl * .95;
}

function makeRigWith(app) {
  if (!app || typeof app !== 'object') return makeRig();
  const bak = JSON.parse(JSON.stringify(PCFG)), clean = {};
  for (const k in app) if (app[k] !== undefined && app[k] !== null) clean[k] = app[k];
  for (const k in PCFG) delete PCFG[k];
  Object.assign(PCFG, JSON.parse(JSON.stringify(PLAYER_DEF)), clean);   // الأساس = الافتراضي (مش ملف الجهاز ده) → نفس الألوان عند الكل
  try { return makeRig(); } finally { for (const k in PCFG) delete PCFG[k]; Object.assign(PCFG, bak); }
}
/* ---------- شخصية «الشاب بالبدلة» (v2.11) — لبس عام (بدلة + قميص + كرافتة) بنفس هيكل المفاصل ---------- */
function makeSuitRig() {
  const P = PCFG, root = new T.Group();
  const dk = (hex, f) => new T.Color(hex).multiplyScalar(f);
  const flat = (c, r = .8, m = 0) => new T.MeshStandardMaterial({color: c, roughness: r, metalness: m, flatShading: true});
  const jacketC = P.jacket || '#27324a', tieC = P.tie || '#c0392b';
  const C = {
    skin: flat(P.skin, .62), skinD: flat(P.skinD, .68), hair: flat(P.hair, .7),
    shirt: flat(P.shirt, .85), shirtD: flat(dk(P.shirt, .86), .88),
    jacket: flat(jacketC, .82), jacketD: flat(dk(jacketC, .72), .85),
    pants: flat(P.pants, .88), pantsD: flat(dk(P.pants, .8), .9),
    tie: flat(tieC, .7), tieD: flat(dk(tieC, .75), .75),
    boot: flat(P.shoes, .45, .1), sole: flat(0x15130f, .9), belt: flat(P.belt, .6), buckle: flat(0xd9b44a, .35, .65),
    dark: flat(0x22252b, .5, .3), glass: new T.MeshStandardMaterial({color: 0xbfe6ff, roughness: .1, metalness: .2, transparent: true, opacity: .28, flatShading: true}),
    eyeW: flat(0xfbfaf6, .25), iris: flat(P.iris, .3), pupil: flat(0x08080c, .25),
    lip: flat(0xb5645a, .6), mouthIn: flat(0x3a0f10, .8), cheek: flat(0xff8fa3, .9)
  };
  const jt = (par, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); par.add(g); return g; };
  const place = (m, par, x, y, z, rot) => { m.position.set(x, y, z); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); par.add(m); return m; };
  const bx = (par, w, h, d, mt, x, y, z, rot) => place(new T.Mesh(new T.BoxGeometry(w, h, d), mt), par, x, y, z, rot);
  const fru = (par, aTop, aBot, h, dz, mt, x, y, z, rot) => {
    const g = new T.CylinderGeometry(aTop * 1.4142, aBot * 1.4142, h, 4); g.rotateY(Math.PI / 4);
    const m = new T.Mesh(g, mt); m.scale.z = dz; return place(m, par, x, y, z, rot);
  };
  const cy = (par, rt, rb, h, mt, x, y, z, seg, rot) => place(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 8), mt), par, x, y, z, rot);
  const HIP = .74, sec = [];
  const spring = (o, o2) => { sec.push(Object.assign({o, m: 1, sg: 1, k: 90, d: 8, rx: o.rotation.x, rz: o.rotation.z, py: o.position.y, ly: 0}, o2 || {})); };

  // ================= الحوض =================
  const pelvis = jt(root, 0, HIP, 0);
  bx(pelvis, .31, .14, .2, C.pants, 0, -.01, 0);
  bx(pelvis, .345, .12, .225, C.jacket, 0, .06, 0);                                    // ذيل الجاكت
  bx(pelvis, .345, .02, .23, C.jacketD, 0, .005, 0);
  bx(pelvis, .012, .1, .232, C.jacketD, 0, .06, 0);                                    // خط الضهر

  // ================= البطن والصدر =================
  const waist = jt(pelvis, 0, .08, 0);
  bx(waist, .32, .17, .215, C.jacket, 0, .085, 0);
  const chest = jt(waist, 0, .17, 0);
  fru(chest, .225, .195, .3, .74, C.jacket, 0, .15, 0);                                // كتاف الجاكت (أعرض من فوق)
  bx(chest, .1, .24, .02, C.shirt, 0, .16, .142);                                      // القميص من قدام
  for (const sd of [-1, 1]) {
    bx(chest, .1, .26, .03, C.jacketD, sd * .1, .14, .145, [0, 0, sd * -.2]);          // ياقة الجاكت (لابل)
    bx(chest, .03, .03, .015, C.dark, sd * .02, .0, .168);                             // زراير
  }
  bx(chest, .05, .03, .012, C.shirt, .12, .15, .145);                                  // منديل الجيب
  bx(chest, .07, .014, .02, C.jacketD, .12, .125, .15);
  const tie = jt(chest, 0, .27, .15);                                                  // الكرافتة (نابض)
  bx(tie, .045, .04, .035, C.tieD, 0, 0, 0);
  bx(tie, .05, .17, .018, C.tie, 0, -.12, .004);
  bx(tie, .05, .04, .018, C.tieD, 0, -.215, .004, [0, 0, Math.PI / 4]);
  spring(tie, {m: .7, sg: 1, k: 120, d: 7, lo: -.9, hi: .04});

  // ================= الرقبة =================
  const neck = jt(chest, 0, .3, 0);
  cy(neck, .065, .075, .08, C.skinD, 0, .02, 0, 6);
  cy(neck, .1, .115, .05, C.shirt, 0, .005, 0, 8);                                     // ياقة القميص
  for (const sd of [-1, 1]) bx(neck, .05, .05, .02, C.shirtD, sd * .035, -.01, .105, [.2, sd * .35, sd * .2]);

  // ================= الراس (كل حاجة عليه ملزوقة بالراس وبتتحرك معاه) =================
  const head = jt(neck, 0, .05, 0);
  const aTop = .184, aBot = .148, hy0 = -.02, hy1 = .30;
  const zAt = y => aBot + (aTop - aBot) * (y - hy0) / (hy1 - hy0);
  fru(head, aTop, aBot, hy1 - hy0, .96, C.skin, 0, (hy0 + hy1) / 2, 0);
  const fz = y => zAt(y) * .96;                                                        // سطح الوش الفعلي عند ارتفاع
  for (const sd of [-1, 1]) {
    bx(head, .03, .075, .055, C.skinD, sd * (aTop + .002), .1, -.005);                 // ودان (ملزوقة)
    bx(head, .04, .03, .012, C.cheek, sd * .112, .072, fz(.072) + .004);
  }
  bx(head, .04, .045, .035, C.skinD, 0, .09, fz(.09) + .012);                          // الأنف
  const brows = [];
  for (const sd of [-1, 1]) brows.push(bx(head, .065, .016, .022, C.hair, sd * .07, .165, fz(.165) + .004, [0, 0, sd * -.14]));
  const lipU = bx(head, .07, .012, .02, C.lip, 0, .052, fz(.05) + .005);
  const lipD = bx(head, .055, .012, .02, C.lip, 0, .04, fz(.04) + .004);
  bx(head, .05, .03, .012, C.mouthIn, 0, .046, fz(.046) - .004);
  const eyes = [], lids = [];
  for (const sd of [-1, 1]) {
    const ez = fz(.12), eg = jt(head, sd * .075, .12, ez);
    bx(eg, .088, .076, .022, C.eyeW, 0, 0, .002);
    bx(eg, .052, .062, .022, C.iris, 0, 0, .01);
    bx(eg, .028, .04, .022, C.pupil, 0, 0, .016);
    bx(eg, .012, .012, .022, C.eyeW, .012, .014, .022);
    eyes.push(eg);
    lids.push(bx(head, .094, .082, .028, C.skin, sd * .075, .12, ez + .005));
  }
  for (const l of lids) l.scale.y = .0001;
  // الشعر: كاب متداخل جوه الراس (مفيش فراغ) + غُرّة + جوانب
  const hs = P.hairStyle || 'short';
  bx(head, .4, .085, .385, C.hair, 0, .305, -.004);                                    // فوق
  bx(head, .4, .2, .08, C.hair, 0, .2, -.165);                                         // ورا
  for (const sd of [-1, 1]) bx(head, .04, .14, .3, C.hair, sd * .183, .225, -.02);     // جوانب
  bx(head, .26, .05, .06, C.hair, -.04, .275, .165, [0, 0, .07]);                      // غُرّة
  bx(head, .12, .05, .05, C.hair, .13, .285, .155, [0, 0, -.25]);
  if (hs === 'long') { bx(head, .4, .34, .08, C.hair, 0, .02, -.18); for (const sd of [-1, 1]) bx(head, .05, .26, .1, C.hair, sd * .185, .08, -.05); }
  if (hs === 'bun') { place(new T.Mesh(new T.IcosahedronGeometry(.085, 0), C.hair), head, 0, .37, -.08); }
  if (P.beard) { bx(head, .15, .06, .05, C.hair, 0, .005, fz(.01)); bx(head, .11, .02, .03, C.hair, 0, .066, fz(.066) + .012); }
  if (P.glasses) {                                                                     // نظارة ملزوقة بالراس (الوش + الودان)
    const gz = fz(.12) + .03;
    for (const sd of [-1, 1]) {
      const cx = sd * .075;
      bx(head, .105, .012, .014, C.dark, cx, .162, gz); bx(head, .105, .012, .014, C.dark, cx, .082, gz);
      bx(head, .012, .08, .014, C.dark, cx - .0465, .122, gz); bx(head, .012, .08, .014, C.dark, cx + .0465, .122, gz);
      bx(head, .09, .068, .008, C.glass, cx, .122, gz);
      bx(head, .012, .012, .2, C.dark, sd * .1, .13, gz - .1);                          // دراع النظارة لحد الودن
    }
    bx(head, .03, .012, .014, C.dark, 0, .135, gz);
  }
  head.scale.setScalar(+P.headScale > 0 ? +P.headScale : 1.0);

  // وشاح الجاكت (cape[] لازم يفضل فيه عنصر واحد على الأقل — مفصل مخفي)
  const cape = [jt(chest, 0, .3, -.13)];

  // ================= الرجلين (بنطلون + جزمة رسمي) =================
  const legs = {}, arms = {};
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'L' : 'R', hip = jt(pelvis, sd * .1, -.02, 0);
    bx(hip, .17, .34, .185, C.pants, 0, -.16, 0);
    bx(hip, .012, .3, .187, C.pantsD, 0, -.17, 0);                                     // كسرة البنطلون
    const knee = jt(hip, 0, -.34, 0);
    fru(knee, .078, .066, .31, 1.05, C.pants, 0, -.155, 0);
    const ank = jt(knee, 0, -.32, 0);
    bx(ank, .16, .08, .175, C.pants, 0, .045, 0);                                      // طرف البنطلون
    bx(ank, .15, .06, .17, C.boot, 0, -.005, .035);
    bx(ank, .14, .04, .07, C.sole, 0, -.04, -.075);                                    // كعب
    bx(ank, .155, .025, .29, C.sole, 0, -.0475, .045);                                 // نعل
    const toe = jt(ank, 0, -.02, .13);
    bx(toe, .15, .06, .1, C.boot, 0, .005, .045);
    bx(toe, .155, .025, .1, C.sole, 0, -.0275, .05);
    legs[nm] = {hip, knee, ankle: ank, toe};
  }

  // ================= الأيدي (كم جاكت + كف) =================
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'L' : 'R', sh = jt(chest, sd * .255, .23, 0);
    bx(sh, .15, .07, .15, C.jacket, sd * .015, .045, 0, [0, 0, sd * -.14]);            // كتف
    bx(sh, .13, .27, .135, C.jacket, 0, -.12, 0);
    const el = jt(sh, 0, -.28, 0);
    fru(el, .062, .054, .24, 1, C.jacket, 0, -.12, 0);
    bx(el, .108, .03, .108, C.shirt, 0, -.235, 0);                                     // طرف القميص
    bx(el, .112, .012, .112, C.jacketD, 0, -.222, 0);
    const wr = jt(el, 0, -.24, 0);
    bx(wr, .095, .085, .06, C.skin, 0, -.045, 0);
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const L = .042 * (f === 1 ? 1.1 : f === 3 ? .85 : 1);
      const f1 = jt(wr, -.03 + f * .02, -.095, 0); bx(f1, .02, L, .032, C.skin, 0, -L / 2, 0);
      const f2 = jt(f1, 0, -L, 0); bx(f2, .019, L * .8, .03, C.skin, 0, -L * .4, 0);
      const f3 = jt(f2, 0, -L * .8, 0);
      fingers.push([f1, f2, f3]);
    }
    const t1 = jt(wr, -sd * .054, -.05, .015); t1.rotation.set(-.6, 0, -sd * .5);
    bx(t1, .025, .045, .028, C.skin, 0, -.022, 0);
    const t2 = jt(t1, 0, -.045, 0); bx(t2, .022, .035, .026, C.skin, 0, -.017, 0);
    arms[nm] = {sh, el, wr, fingers, thumb: [t1, t2]};
  }

  const blob = new T.Mesh(new T.CircleGeometry(.34, 14), new T.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: .34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .025; blob.renderOrder = 1; root.add(blob);

  root.scale.setScalar(PSC);
  const st = {t: Math.random() * 10, blink: 2.5, blinkT: 0, land: 0, wasAir: false, pvy: 0, cw: cape.map(() => ({a: .1, v: 0, z: 0, zv: 0})), neutral: false, hip: 0, eyeTx: 0, eyeTy: 0, eyeNext: 1 + Math.random() * 2};
  return {root, pelvis, waist, chest, neck, head, eyes, lids, brows, lipU, lipD, fs: null, cape, L: legs.L, R: legs.R, AL: arms.L, AR: arms.R, st, hipY: HIP, sec, blob};
}

/* ---------- شخصية «الجندي اللوباي» (v2.10) — نفس هيكل المفاصل بتاع makeRig عشان المشي/الأونلاين/السكربتات تشتغل زي ما هي ---------- */
function makeSoldierRig() {
  const P = PCFG, root = new T.Group();
  const dk = (hex, f) => new T.Color(hex).multiplyScalar(f);
  const flat = (c, r = .8, m = 0, extra) => new T.MeshStandardMaterial(Object.assign({color: c, roughness: r, metalness: m, flatShading: true}, extra || {}));
  const vestC = P.vest || '#4f5f2e', helmC = P.helmet || '#6a8040', gloveC = P.glove || '#33353a', scarfC = P.scarf || '#e0483c', packC = P.pack || '#9c8553';
  const C = {
    skin: flat(P.skin, .62), skinD: flat(P.skinD, .68), hair: flat(P.hair, .7),
    shirt: flat(P.shirt, .86), shirtD: flat(dk(P.shirt, .8), .88),
    pants: flat(P.pants, .88), pantsD: flat(dk(P.pants, .78), .9),
    vest: flat(vestC, .8), vestD: flat(dk(vestC, .68), .82),
    helm: flat(helmC, .72), helmD: flat(dk(helmC, .7), .78),
    glove: flat(gloveC, .7), gloveD: flat(dk(gloveC, .7), .72),
    boot: flat(P.shoes, .78), sole: flat(0x1c1a1a, .9),
    belt: flat(P.belt, .6), buckle: flat(0xd9b44a, .35, .65),
    scarf: flat(scarfC, .85), scarfD: flat(dk(scarfC, .72), .88),
    pack: flat(packC, .85), packD: flat(dk(packC, .72), .88), roll: flat(0x5b6f84, .85),
    metal: flat(0x7b8590, .35, .8), dark: flat(0x22252b, .6, .3),
    eyeW: flat(0xfbfaf6, .25), iris: flat(P.iris, .3), pupil: flat(0x08080c, .25),
    lip: flat(0xb5645a, .6), mouthIn: flat(0x3a0f10, .8), cheek: flat(0xff8fa3, .9),
    lens: new T.MeshStandardMaterial({color: 0x7fd6ff, emissive: 0x1f6f9c, emissiveIntensity: .55, roughness: .15, metalness: .3, flatShading: true})
  };
  const jt = (par, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); par.add(g); return g; };
  const place = (m, par, x, y, z, rot) => { m.position.set(x, y, z); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); par.add(m); return m; };
  const bx = (par, w, h, d, mt, x, y, z, rot) => place(new T.Mesh(new T.BoxGeometry(w, h, d), mt), par, x, y, z, rot);
  // مقطع مربع بيضيق (أبعاد نصف العرض aTop/aBot) — بيدّي شكل لوباي مشطوف
  const fru = (par, aTop, aBot, h, dz, mt, x, y, z, rot) => {
    const g = new T.CylinderGeometry(aTop * 1.4142, aBot * 1.4142, h, 4); g.rotateY(Math.PI / 4);
    const m = new T.Mesh(g, mt); m.scale.z = dz; return place(m, par, x, y, z, rot);
  };
  const cy = (par, rt, rb, h, mt, x, y, z, seg, rot) => place(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 8), mt), par, x, y, z, rot);
  const HIP = .74, sec = [];
  const spring = (o, o2) => { sec.push(Object.assign({o, m: 1, sg: 1, k: 90, d: 8, rx: o.rotation.x, rz: o.rotation.z, py: o.position.y, ly: 0}, o2 || {})); };

  // ================= الحوض والحزام =================
  const pelvis = jt(root, 0, HIP, 0);
  bx(pelvis, .31, .14, .2, C.pants, 0, 0, 0);
  bx(pelvis, .33, .05, .22, C.belt, 0, .08, 0);
  bx(pelvis, .06, .045, .02, C.buckle, 0, .08, .112);
  for (const sd of [-1, 1]) {
    bx(pelvis, .075, .085, .06, C.vestD, sd * .13, .03, .12, [0, sd * .35, 0]);      // جيب خزنة على الحزام
    bx(pelvis, .08, .02, .065, C.vest, sd * .13, .08, .12, [0, sd * .35, 0]);
  }
  bx(pelvis, .06, .17, .09, C.belt, .21, -.09, .02);                                  // جراب المسدس
  bx(pelvis, .035, .06, .05, C.metal, .21, .0, .02);
  cy(pelvis, .055, .055, .1, C.packD, -.19, -.02, -.1, 8, [0, 0, 0]);                 // مطرة
  cy(pelvis, .03, .03, .02, C.metal, -.19, .04, -.1, 6);

  // ================= البطن والصدر =================
  const waist = jt(pelvis, 0, .08, 0);
  bx(waist, .31, .17, .21, C.shirt, 0, .085, 0);
  const chest = jt(waist, 0, .17, 0);
  fru(chest, .22, .19, .3, .74, C.shirt, 0, .15, 0);                                  // الجذع (أعرض من فوق)
  bx(chest, .35, .27, .075, C.vest, 0, .135, .125);                                   // سترة تكتيكية قدام
  bx(chest, .34, .27, .06, C.vest, 0, .135, -.125);                                   // ورا
  for (let i = -1; i <= 1; i++) {                                                     // 3 جيوب خزن
    bx(chest, .085, .09, .055, C.vestD, i * .105, .06, .17);
    bx(chest, .09, .025, .06, C.vest, i * .105, .108, .172);
    bx(chest, .018, .03, .062, C.buckle, i * .105, .095, .175);
  }
  bx(chest, .07, .045, .012, C.scarf, .1, .22, .166);                                 // شارة
  bx(chest, .035, .035, .014, C.buckle, .1, .22, .171, [0, 0, Math.PI / 4]);
  for (const sd of [-1, 1]) bx(chest, .085, .03, .27, C.vestD, sd * .13, .305, 0, [0, 0, sd * -.08]);   // أحزمة الكتف
  // راديو على الكتف + هوائي نابض
  bx(chest, .05, .09, .045, C.dark, -.17, .22, .13);
  // ميداليات (dog tags) بتتأرجح
  const tags = jt(chest, 0, .3, .16);
  bx(tags, .012, .075, .008, C.metal, -.012, -.04, 0, [0, 0, .08]); bx(tags, .012, .075, .008, C.buckle, .014, -.045, .004, [0, 0, -.06]);
  spring(tags, {m: 1.3, sg: 1, k: 130, d: 7});

  // ================= شنطة الضهر =================
  const pack = jt(chest, 0, .09, -.2);
  bx(pack, .32, .26, .14, C.pack, 0, 0, 0);
  bx(pack, .3, .055, .16, C.packD, 0, .15, 0);
  bx(pack, .06, .16, .03, C.packD, -.1, .0, .085); bx(pack, .06, .16, .03, C.packD, .1, .0, .085);
  for (const sd of [-1, 1]) bx(pack, .06, .13, .1, C.packD, sd * .185, -.02, 0);
  cy(pack, .06, .06, .34, C.roll, 0, -.17, .0, 8, [0, 0, Math.PI / 2]);               // لفة النوم
  for (const sd of [-1, 1]) bx(pack, .018, .13, .13, C.belt, sd * .1, -.17, 0);
  spring(pack, {m: .45, sg: 1, k: 110, d: 9, ly: .012});
  const ant = jt(pack, .11, .16, -.02);                                                // هوائي
  cy(ant, .006, .009, .42, C.metal, 0, .21, 0, 5);
  place(new T.Mesh(new T.IcosahedronGeometry(.02, 0), C.scarf), ant, 0, .42, 0);
  spring(ant, {m: 1.9, sg: -1, k: 60, d: 4.2});

  // ================= الرقبة =================
  const neck = jt(chest, 0, .3, 0);
  cy(neck, .065, .075, .08, C.skinD, 0, .02, 0, 6);
  cy(neck, .125, .145, .075, C.scarf, 0, .0, 0, 8);                                    // وشاح
  bx(neck, .075, .075, .07, C.scarfD, .04, -.015, .125, [0, 0, .5]);                   // عقدة الوشاح

  // ================= الراس =================
  const head = jt(neck, 0, .05, 0);
  const aTop = .184, aBot = .148, hy0 = -.02, hy1 = .30;
  const zAt = y => aBot + (aTop - aBot) * (y - hy0) / (hy1 - hy0);                    // سطح الوش عند ارتفاع معيّن
  fru(head, aTop, aBot, hy1 - hy0, .96, C.skin, 0, (hy0 + hy1) / 2, 0);
  for (const sd of [-1, 1]) {
    bx(head, .03, .075, .055, C.skinD, sd * (aTop - .012 + .018), .1, -.005);          // ودان
    bx(head, .03, .095, .07, C.hair, sd * (aTop - .006), .19, -.01);                   // سوالف
    bx(head, .04, .03, .012, C.cheek, sd * .112, .072, zAt(.072) * .96 + .004);        // خدود وردي
  }
  bx(head, .37, .1, .05, C.hair, 0, .2, -.17);                                         // شعر من ورا
  bx(head, .04, .045, .035, C.skinD, 0, .09, zAt(.09) * .96 + .012);                   // الأنف
  const brows = [];
  for (const sd of [-1, 1]) brows.push(bx(head, .065, .016, .022, C.hair, sd * .07, .165, zAt(.165) * .96 + .004, [0, 0, sd * -.14]));
  const lipU = bx(head, .07, .012, .02, C.lip, 0, .052, zAt(.05) * .96 + .005);
  const lipD = bx(head, .055, .012, .02, C.lip, 0, .04, zAt(.04) * .96 + .004);
  bx(head, .05, .03, .012, C.mouthIn, 0, .046, zAt(.046) * .96 - .004);                // جوّه الفم
  const eyes = [], lids = [];
  for (const sd of [-1, 1]) {
    const ez = zAt(.12) * .96, eg = jt(head, sd * .075, .12, ez);
    bx(eg, .088, .076, .022, C.eyeW, 0, 0, .002);
    bx(eg, .052, .062, .022, C.iris, 0, 0, .01);
    bx(eg, .028, .04, .022, C.pupil, 0, 0, .016);
    bx(eg, .012, .012, .022, C.eyeW, .012, .014, .022);                                // لمعة
    eyes.push(eg);
    lids.push(bx(head, .094, .082, .028, C.skin, sd * .075, .12, ez + .005));
  }
  for (const l of lids) l.scale.y = .0001;
  if (P.beard) { bx(head, .15, .06, .05, C.hair, 0, .005, zAt(.01) * .96); bx(head, .11, .02, .03, C.hair, 0, .066, zAt(.066) * .96 + .012); }
  // الخوذة (مفصل لوحده عشان ترتج لما تهبط)
  const helmJ = jt(head, 0, .0, 0);
  const dome = new T.Mesh(new T.SphereGeometry(.215, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), C.helm);
  dome.scale.set(1.02, .9, 1.02); place(dome, helmJ, 0, .22, -.005);
  cy(helmJ, .225, .235, .04, C.helmD, 0, .215, -.005, 8);                              // حافة
  cy(helmJ, .213, .219, .04, C.vestD, 0, .26, -.005, 8);                               // شريط النظارة
  for (const sd of [-1, 1]) {
    cy(helmJ, .052, .052, .04, C.metal, sd * .065, .262, .192, 8, [Math.PI / 2, 0, 0]);
    cy(helmJ, .04, .04, .045, C.lens, sd * .065, .262, .196, 8, [Math.PI / 2, 0, 0]);
    bx(helmJ, .012, .16, .02, C.belt, sd * .176, .13, .05, [0, 0, sd * .06]);          // حزام الدقن
  }
  bx(helmJ, .05, .05, .014, C.scarf, 0, .35, .19, [.45, 0, Math.PI / 4]);              // نجمة على الخوذة
  [[-.1, .365, .1], [.12, .36, .06], [-.05, .4, -.08], [.1, .37, -.1], [-.14, .33, -.06]].forEach(q => {
    const sp = new T.Mesh(new T.IcosahedronGeometry(.036, 0), C.helmD); sp.scale.set(1, .45, 1); place(sp, helmJ, q[0], q[1], q[2]);
  });
  head.scale.setScalar(+P.headScale > 0 ? +P.headScale : 1.0);                                                          // راس أكبر = شكل كرتوني أحلى

  // ================= الوشاح (cape[]) — نوابض بنفس فيزياء العباءة =================
  const cape = []; let cp = jt(chest, 0, .335, -.135);
  for (let i = 0; i < 5; i++) {
    const w = .15 - i * .018, h = .08;
    bx(cp, w, h, .02, i % 2 ? C.scarfD : C.scarf, 0, -h / 2, 0);
    const nx = jt(cp, 0, -h, 0); cape.push(cp); cp = nx;
  }

  // ================= الرجلين =================
  const legs = {}, arms = {};
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'L' : 'R', hip = jt(pelvis, sd * .1, -.02, 0);
    bx(hip, .17, .34, .185, C.pants, 0, -.16, 0);
    bx(hip, .04, .12, .115, C.pantsD, sd * .105, -.14, 0);                             // جيب كارجو
    bx(hip, .045, .02, .12, C.vestD, sd * .105, -.1, 0);
    const knee = jt(hip, 0, -.34, 0);
    bx(knee, .145, .1, .06, C.vestD, 0, .0, .1);                                       // ركبية
    bx(knee, .12, .03, .065, C.vest, 0, .045, .1);
    fru(knee, .078, .066, .31, 1.05, C.pants, 0, -.155, 0);
    const ank = jt(knee, 0, -.32, 0);
    bx(ank, .16, .17, .175, C.boot, 0, .075, 0);                                       // رقبة الجزمة
    bx(ank, .175, .03, .19, C.sole, 0, .155, 0);                                       // حافة
    bx(ank, .07, .11, .012, C.pack, 0, .08, .09);                                      // رباط
    bx(ank, .16, .09, .17, C.boot, 0, -.015, .035);
    bx(ank, .15, .045, .07, C.sole, 0, -.04, -.075);                                   // كعب
    bx(ank, .17, .025, .29, C.sole, 0, -.0475, .045);                                  // نعل
    const toe = jt(ank, 0, -.02, .13);
    bx(toe, .16, .075, .1, C.boot, 0, .0, .045);
    bx(toe, .17, .025, .1, C.sole, 0, -.0275, .05);
    legs[nm] = {hip, knee, ankle: ank, toe};
  }

  // ================= الأيدي =================
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'L' : 'R', sh = jt(chest, sd * .255, .23, 0);
    bx(sh, .16, .07, .16, C.vest, sd * .02, .045, 0, [0, 0, sd * -.18]);               // كتفية
    bx(sh, .17, .02, .17, C.vestD, sd * .03, .075, 0, [0, 0, sd * -.18]);
    bx(sh, .13, .27, .135, C.shirt, 0, -.12, 0);
    bx(sh, .145, .045, .15, C.shirtD, 0, -.255, 0);                                    // كم مثني
    const el = jt(sh, 0, -.28, 0);
    bx(el, .115, .08, .06, C.vestD, 0, .0, -.07);                                      // واقي الكوع
    fru(el, .062, .05, .24, 1, C.skin, 0, -.12, 0);
    bx(el, .11, .035, .11, C.dark, 0, -.205, 0); bx(el, .06, .03, .02, C.lens, 0, -.205, .058);   // ساعة
    const wr = jt(el, 0, -.24, 0);
    bx(wr, .105, .085, .065, C.glove, 0, -.045, 0);
    bx(wr, .1, .025, .07, C.gloveD, 0, -.095, 0);
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const L = .042 * (f === 1 ? 1.1 : f === 3 ? .85 : 1);
      const f1 = jt(wr, -.03 + f * .02, -.105, 0); bx(f1, .021, L, .034, C.glove, 0, -L / 2, 0);
      const f2 = jt(f1, 0, -L, 0); bx(f2, .02, L * .8, .032, C.glove, 0, -L * .4, 0);
      const f3 = jt(f2, 0, -L * .8, 0);
      fingers.push([f1, f2, f3]);
    }
    const t1 = jt(wr, -sd * .056, -.05, .015); t1.rotation.set(-.6, 0, -sd * .5);
    bx(t1, .026, .045, .03, C.glove, 0, -.022, 0);
    const t2 = jt(t1, 0, -.045, 0); bx(t2, .023, .035, .027, C.glove, 0, -.017, 0);
    arms[nm] = {sh, el, wr, fingers, thumb: [t1, t2]};
  }

  // ================= ظل أرضي ناعم تحت الجندي (يلزّقه بالأرض) =================
  const blob = new T.Mesh(new T.CircleGeometry(.34, 14), new T.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: .34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .025; blob.renderOrder = 1; root.add(blob);

  root.scale.setScalar(PSC);
  const st = {t: Math.random() * 10, blink: 2.5, blinkT: 0, land: 0, wasAir: false, pvy: 0, cw: cape.map(() => ({a: .1, v: 0, z: 0, zv: 0})), neutral: false, hip: 0, eyeTx: 0, eyeTy: 0, eyeNext: 1 + Math.random() * 2};
  return {root, pelvis, waist, chest, neck, head, eyes, lids, brows, lipU, lipD, fs: null, cape, L: legs.L, R: legs.R, AL: arms.L, AR: arms.R, st, hipY: HIP, sec, blob};
}

function makeRig() {
  if (PCFG.style === 'suit') return makeSuitRig();
  if (PCFG.style === 'soldier') return makeSoldierRig();
  const root = new T.Group();
  const M = (c, r = .6, m = .1, flat = false) => new T.MeshStandardMaterial({color: c, roughness: r, metalness: m, flatShading: flat});
  const C = {
    skin: M(PCFG.skin, .6, .02), skinD: M(PCFG.skinD, .7, .02), lip: M(0xb5645a, .55, 0), hair: M(PCFG.hair, .78, .06),
    eyeW: M(0xf4f1ea, .2, 0), iris: M(PCFG.iris, .25, .1), pupil: M(0x050505, .2, 0),
    cloth: M(PCFG.pants, .9, 0), clothL: M(PCFG.pants, .9, 0), shirt: M(PCFG.shirt, .92, 0), shirtD: M(PCFG.shirt, .92, 0),
    armor: M(0x4a586b, .32, .65, true), armorD: M(0x262d38, .42, .6, true), gold: M(PCFG.trim, .26, .85),
    leather: M(PCFG.belt, .62, .05), leatherD: M(PCFG.belt, .7, .05), rubber: M(PCFG.shoes, .85, .02), metal: M(0x8a929c, .28, .88),
    glass: M(0x1d6fa8, .1, .45),
    glow: new T.MeshStandardMaterial({color: 0x7fdfff, emissive: 0x2a9cff, emissiveIntensity: 1, roughness: .3}),
    cape: new T.MeshStandardMaterial({color: 0x8a232b, roughness: .82, metalness: .05, roughness: .78, side: T.DoubleSide}),
    capeD: new T.MeshStandardMaterial({color: 0x5e1519, roughness: .85, metalness: .04, roughness: .82, side: T.DoubleSide}),
    capeEdge: new T.MeshStandardMaterial({color: 0x3a0c10, roughness: .9, metalness: .08, roughness: .7, side: T.DoubleSide})
  };
  if (PCFG.style === 'lowpoly') {
    // لوباي: أسطح مسطّحة (flatShading) وألوان صريحة بدون بامب/مسام
    const lpMat = (c, r = .7) => new T.MeshStandardMaterial({color: c, roughness: r, metalness: 0, flatShading: true});
    C.skin = lpMat(PCFG.skin, .6); C.skinD = lpMat(PCFG.skinD, .65);
    C.shirt = C.shirtD = lpMat(PCFG.shirt, .8);
    C.cloth = C.clothL = lpMat(PCFG.pants, .85);
    C.leather = lpMat(PCFG.belt, .6); C.leatherD = lpMat(PCFG.belt, .7);
    C.rubber = lpMat(PCFG.shoes, .8); C.hair = lpMat(PCFG.hair, .7);
  }
  if (PCFG.style === 'realistic') {
    const bump = faceNoise();
    C.skin = new T.MeshPhysicalMaterial({color: PCFG.skin, roughness: .46, metalness: 0, clearcoat: .15, clearcoatRoughness: .4, bumpMap: bump, bumpScale: .03});
    C.skinD = new T.MeshPhysicalMaterial({color: PCFG.skinD, roughness: .55, bumpMap: bump, bumpScale: .03});
    C.shirt = C.shirtD = new T.MeshPhysicalMaterial({color: PCFG.shirt, roughness: .85, sheen: .5, sheenRoughness: .6, sheenColor: new T.Color(0xffffff), bumpMap: bump, bumpScale: .05});
    C.cloth = C.clothL = new T.MeshPhysicalMaterial({color: PCFG.pants, roughness: .9, sheen: .4, sheenRoughness: .7, bumpMap: bump, bumpScale: .05});
  }
  const jt = (par, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); par.add(g); return g; };
  const put = (geo, mt, par, x = 0, y = 0, z = 0, sc, rot) => {
    const m = new T.Mesh(geo, mt); m.position.set(x, y, z);
    if (sc) m.scale.set(sc[0], sc[1], sc[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); par.add(m); return m;
  };
  const sph = (par, r, mt, x, y, z, sc, seg = 16) => put(new T.SphereGeometry(r, seg, Math.max(8, seg - 4)), mt, par, x, y, z, sc);
  const cyl = (par, rt, rb, h, mt, x, y, z, sc, seg = 16, rot) => put(new T.CylinderGeometry(rt, rb, h, seg), mt, par, x, y, z, sc, rot);
  const lim = (par, rt, rb, len, mt, seg = 14) => cyl(par, rt, rb, len, mt, 0, -len / 2, 0, null, seg);
  const bx = (par, w, h, d, mt, x, y, z, rot) => put(new T.BoxGeometry(w, h, d), mt, par, x, y, z, null, rot);

  // ================= الحوض والحزام =================
  const pelvis = jt(root, 0, .9, 0);
  sph(pelvis, .19, C.cloth, 0, -.03, 0, [1.12, .78, .86]);
  cyl(pelvis, .205, .2, .075, C.leather, 0, .075, 0, [1, 1, .8], 20);
  bx(pelvis, .075, .06, .03, C.gold, 0, .075, .172);                       // إبزيم
  bx(pelvis, .04, .035, .035, C.metal, 0, .075, .178);
  for (const sd of [-1, 1]) {
    bx(pelvis, .085, .12, .07, C.leatherD, sd * .165, .02, .1, [0, sd * .25, 0]);    // جيب الحزام
    bx(pelvis, .09, .035, .075, C.leather, sd * .165, .085, .1, [0, sd * .25, 0]);
    sph(pelvis, .012, C.gold, sd * .165, .075, .135, null, 8);
  }
  bx(pelvis, .075, .22, .05, C.leatherD, .205, -.1, .02);                    // جراب على الفخذ
  bx(pelvis, .06, .08, .045, C.metal, .205, .03, .02);
  bx(pelvis, .13, .11, .02, C.armorD, 0, -.06, .17, [.15, 0, 0]);            // حامي الحوض
  bx(pelvis, .06, .15, .02, C.armor, 0, -.085, .182, [.1, 0, 0]);

  // ================= البطن والصدر =================
  const waist = jt(pelvis, 0, .1, 0);
  cyl(waist, .17, .19, .22, C.shirt, 0, .1, 0, [1, 1, .74], 18);
  for (let i = 0; i < 3; i++) bx(waist, .1, .012, .02, C.shirtD, 0, .06 + i * .06, .13);    // طيّات القميص
  const chest = jt(waist, 0, .2, 0);
  sph(chest, .235, C.shirt, 0, .11, 0, [1.02, 1.02, .72], 20);               // القفص الصدري
  sph(chest, .12, C.shirtD, -.1, .12, .08, [1, .9, .6], 12); sph(chest, .12, C.shirtD, .1, .12, .08, [1, .9, .6], 12);  // عضلة الصدر
  bx(chest, .36, .3, .055, C.armor, 0, .12, .17, [-.06, 0, 0]);              // درع الصدر الأمامي
  bx(chest, .12, .26, .06, C.armorD, 0, .12, .19, [-.06, 0, 0]);            // عمود الدرع
  for (const sd of [-1, 1]) {
    bx(chest, .15, .24, .04, C.armor, sd * .11, .15, .175, [-.06, sd * -.2, 0]);
    bx(chest, .07, .055, .04, C.leatherD, sd * .09, -.02, .2);               // جيوب مخازن
    bx(chest, .07, .02, .045, C.leather, sd * .09, .01, .205);
    sph(chest, .009, C.gold, sd * .09, .01, .23, null, 6);
  }
  cyl(chest, .035, .035, .012, C.gold, 0, .2, .225, null, 14, [Math.PI / 2, 0, 0]);   // شعار
  bx(chest, .34, .28, .05, C.armor, 0, .12, -.17, [.04, 0, 0]);              // درع الظهر
  bx(chest, .3, .05, .04, C.armorD, 0, .02, -.18);
  for (const sd of [-1, 1]) bx(chest, .06, .035, .26, C.leather, sd * .12, .24, 0, [0, 0, sd * .08]);   // أحزمة الكتف
  // شنطة الظهر
  bx(chest, .3, .36, .14, C.leatherD, 0, .08, -.28);
  bx(chest, .26, .14, .05, C.leather, 0, .0, -.36);
  cyl(chest, .06, .06, .34, C.shirtD, 0, .3, -.26, null, 12, [0, 0, Math.PI / 2]);       // لفة نوم
  for (const sd of [-1, 1]) bx(chest, .03, .3, .02, C.leather, sd * .14, .1, -.2);
  // الياقة
  cyl(chest, .1, .145, .07, C.armorD, 0, .28, 0, [1, 1, .9], 16);

  // ================= الرقبة والراس =================
  const neck = jt(chest, 0, .28, 0);
  cyl(neck, .058, .068, .12, C.skin, 0, .03, 0, null, 14);
  sph(neck, .02, C.skinD, 0, .0, .055, null, 8);
  const head = jt(neck, 0, .08, 0);
  sph(head, .118, C.skin, 0, .125, 0, [1, 1.1, 1.06], 22);                    // الجمجمة
  sph(head, .092, C.skin, 0, .035, .03, [1, .85, 1], 18);                      // الفك
  sph(head, .03, C.skin, 0, -.0, .085, [1.25, .7, .8], 12);                    // الذقن
  for (const sd of [-1, 1]) sph(head, .045, C.skin, sd * .068, .088, .075, [1, .9, .8], 10);   // الخدود
  put(new T.ConeGeometry(.02, .055, 8), C.skin, head, 0, .108, .125, [1, 1, 1], [Math.PI / 2 - .35, 0, 0]);  // الأنف
  sph(head, .016, C.skin, 0, .093, .128, [1.5, .8, 1], 8);
  bx(head, .012, .045, .014, C.skin, 0, .135, .112);                           // جسر الأنف
  const brows = [];
  for (const sd of [-1, 1]) {
    sph(head, .016, C.skinD, sd * .12, .115, -.005, [.5, 1.2, .9], 8);       // الودان
    brows.push(bx(head, .05, .009, .012, C.hair, sd * .042, .165, .113, [0, 0, sd * -.15]));   // الحواجب
  }
  const lipU = bx(head, .05, .01, .014, C.lip, 0, .052, .113), lipD = bx(head, .042, .008, .013, C.lip, 0, .04, .112);   // الشفايف
  bx(head, .09, .012, .01, C.skinD, 0, .03, .11, [.1, 0, 0]);
  // العيون (مع جفون تتقفل في الرمش)
  const eyes = [], lids = [];
  for (const sd of [-1, 1]) {
    const eg = jt(head, sd * .042, .142, .1);
    sph(eg, .022, C.eyeW, 0, 0, 0, [1, .85, .9], 12);
    const iris = sph(eg, .0125, C.iris, 0, 0, .016, [1, 1, .5], 10);
    sph(eg, .006, C.pupil, 0, 0, .0215, [1, 1, .4], 8);
    eyes.push(eg);
    const lid = sph(head, .0245, C.skinD, sd * .042, .142, .1, [1, .0001, .95], 10);
    lids.push(lid);
  }
  // الشعر + الخوذة
  sph(head, .124, C.hair, 0, .145, -.025, [1.02, 1.0, 1.02], 18);
  const helm = put(new T.SphereGeometry(.14, 22, 12, 0, Math.PI * 2, 0, Math.PI * .47), C.armor, head, 0, .155, -.005, [1.06, 1.08, 1.12]);
  cyl(head, .152, .156, .014, C.armorD, 0, .192, -.005, [1.02, 1, 1.12], 22);
  bx(head, .03, .02, .24, C.armorD, 0, .285, -.005);                            // كرستة الخوذة
  for (const sd of [-1, 1]) {
    bx(head, .02, .1, .12, C.armorD, sd * .14, .155, -.01);                    // حماية الودان
    bx(head, .012, .08, .012, C.leather, sd * .1, .06, .06, [0, 0, sd * .15]);  // حزام الذقن
    cyl(head, .028, .028, .03, C.metal, sd * .15, .17, -.01, null, 10, [0, 0, Math.PI / 2]);
  }
  bx(head, .1, .012, .012, C.leather, 0, .0, .085);
  // نظارة على جبهة الخوذة
  bx(head, .24, .05, .035, C.armorD, 0, .215, .13, [.15, 0, 0]);
  for (const sd of [-1, 1]) { cyl(head, .028, .028, .03, C.glass, sd * .06, .215, .15, null, 14, [Math.PI / 2 + .15, 0, 0]); cyl(head, .02, .02, .008, C.glow, sd * .06, .218, .167, null, 12, [Math.PI / 2 + .15, 0, 0]); }

  // ================= الكاب (عباءة واقعية — 8 قطع نوابض + حواف) =================
  const cape = []; let cp = jt(chest, 0, .32, -.22);
  bx(cp, .52, .04, .06, C.gold, 0, 0, 0); // مشبك الكتف
  bx(cp, .48, .02, .04, C.metal, 0, -.01, .01);
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const w = .50 + t * .12;
    const h = .14 + (i === 7 ? .04 : 0);
    const mt = i % 2 ? C.capeD : C.cape;
    bx(cp, w, h, .010 + t * .004, mt, 0, -h / 2, 0);
    // حواف جانبية أغمق لمظهر قماش مطوي
    if (i > 0) {
      bx(cp, .018, h * .92, .012, C.capeEdge, -w / 2 + .01, -h / 2, 0);
      bx(cp, .018, h * .92, .012, C.capeEdge,  w / 2 - .01, -h / 2, 0);
    }
    const nx = jt(cp, 0, -h, 0); cape.push(cp); cp = nx;
  }

  // ================= الرجلين =================
  const legs = {}, arms = {};
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'L' : 'R', hip = jt(pelvis, sd * .1, -.02, 0);
    sph(hip, .085, C.cloth, 0, 0, 0, null, 12);
    lim(hip, .098, .072, .4, C.cloth, 16);
    sph(hip, .085, C.cloth, 0, -.17, .015, [1, 2.1, 1.05], 14);               // عضلة الفخذ الأمامية
    sph(hip, .07, C.clothL, sd * -.01, -.16, -.04, [1, 1.9, .9], 12);          // الخلفية
    bx(hip, .1, .17, .03, C.armor, sd * .02, -.15, .095, [-.05, 0, 0]);        // درع الفخذ
    bx(hip, .1, .02, .035, C.armorD, sd * .02, -.07, .1);
    const knee = jt(hip, 0, -.4, 0);
    sph(knee, .068, C.armor, 0, 0, .0, [1, 1, .9], 12);
    bx(knee, .1, .09, .045, C.armor, 0, .0, .065, [-.1, 0, 0]);              // ركبية
    sph(knee, .012, C.gold, 0, .0, .092, null, 8);
    lim(knee, .068, .048, .38, C.cloth, 14);
    sph(knee, .06, C.cloth, 0, -.1, -.03, [1, 1.9, 1.1], 12);                 // السمانة
    bx(knee, .085, .24, .03, C.armor, 0, -.2, .06, [.03, 0, 0]);               // واقي الساق
    bx(knee, .09, .02, .035, C.armorD, 0, -.085, .066);
    bx(knee, .09, .02, .035, C.armorD, 0, -.31, .056);
    const ank = jt(knee, 0, -.38, 0);
    sph(ank, .05, C.leather, 0, 0, 0, null, 10);
    cyl(ank, .065, .06, .14, C.leather, 0, .015, 0, null, 14);                // رقبة الجزمة
    cyl(ank, .068, .068, .02, C.armorD, 0, .075, 0, null, 14);
    for (let i = 0; i < 4; i++) bx(ank, .06, .008, .012, C.gold, 0, .05 - i * .028, .066, [.3, 0, 0]);   // رباط
    bx(ank, .115, .075, .17, C.leather, 0, -.05, .045);                        // مقدمة الجزمة
    bx(ank, .1, .04, .07, C.leatherD, 0, -.06, -.075);                          // الكعب
    bx(ank, .125, .03, .31, C.rubber, 0, -.098, .04);                            // النعل
    bx(ank, .125, .045, .05, C.rubber, 0, -.088, -.1);
    const toe = jt(ank, 0, -.075, .12);
    bx(toe, .113, .06, .09, C.leather, 0, .015, .045);
    bx(toe, .115, .035, .075, C.armorD, 0, .045, .045);                      // رأس معدن
    bx(toe, .125, .028, .1, C.rubber, 0, -.025, .04);
    legs[nm] = {hip, knee, ankle: ank, toe};
  }

  // ================= الأيدي (كتف مدرع + عضلات + أصابع بمفاصل) =================
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'L' : 'R', sh = jt(chest, sd * .27, .22, 0);
    sph(sh, .082, C.shirt, 0, 0, 0, [1, .9, 1], 12);
    sph(sh, .105, C.armor, sd * .02, .04, 0, [1.1, .5, 1.1], 14);              // كتفية
    cyl(sh, .085, .095, .02, C.gold, sd * .02, .015, 0, [1, 1, 1], 16);
    bx(sh, .02, .05, .1, C.armorD, sd * .09, .0, 0);
    lim(sh, .068, .055, .3, C.shirt, 14);
    sph(sh, .058, C.shirt, 0, -.12, .01, [1, 1.7, 1.05], 12);                  // عضلة الذراع
    cyl(sh, .06, .06, .022, C.shirtD, 0, -.22, 0, null, 14);                   // رباط الكم
    const el = jt(sh, 0, -.3, 0);
    sph(el, .052, C.skin, 0, 0, 0, null, 10);
    sph(el, .052, C.armor, 0, .0, -.02, [1, 1, .7], 10);                        // حامي الكوع
    lim(el, .05, .038, .26, C.skin, 14);
    sph(el, .05, C.skin, 0, -.07, .005, [1, 1.5, 1.05], 10);
    cyl(el, .056, .05, .15, C.armor, 0, -.12, 0, null, 12);                    // ساعد مدرع
    cyl(el, .058, .058, .018, C.gold, 0, -.19, 0, null, 14);
    bx(el, .07, .04, .015, C.glow, 0, -.1, .055);
    const wr = jt(el, 0, -.26, 0);
    sph(wr, .035, C.leather, 0, 0, 0, null, 8);
    bx(wr, .085, .09, .04, C.leatherD, 0, -.05, 0);                              // كف القفاز
    bx(wr, .075, .03, .045, C.armorD, 0, -.095, .005);                           // واقي المفاصل
    bx(wr, .07, .025, .042, C.leather, 0, -.005, 0);
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const L = [.036, .03, .026][0] * (f === 1 ? 1.1 : f === 3 ? .85 : 1);
      const f1 = jt(wr, -.03 + f * .02, -.105, 0); bx(f1, .019, L, .024, C.leather, 0, -L / 2, 0); sph(f1, .011, C.leatherD, 0, 0, 0, null, 6);
      const f2 = jt(f1, 0, -L, 0); bx(f2, .018, L * .85, .022, C.leather, 0, -L * .425, 0); sph(f2, .01, C.leatherD, 0, 0, 0, null, 6);
      const f3 = jt(f2, 0, -L * .85, 0); bx(f3, .017, L * .7, .02, C.leather, 0, -L * .35, 0);
      fingers.push([f1, f2, f3]);
    }
    const t1 = jt(wr, -sd * .042, -.05, .015); t1.rotation.set(-.6, 0, -sd * .5);
    bx(t1, .022, .04, .025, C.leather, 0, -.02, 0);
    const t2 = jt(t1, 0, -.04, 0); bx(t2, .02, .035, .022, C.leather, 0, -.017, 0);
    arms[nm] = {sh, el, wr, fingers, thumb: [t1, t2]};
  }
  // ================= الشخصية الواقعية (تفعيل حسب PCFG.style) =================
  if (PCFG.style === 'realistic' || PCFG.style === 'lowpoly') {
    root.traverse(o => {
      if (o.isMesh && (o.material === C.armor || o.material === C.armorD || o.material === C.glow || o.material === C.glass || o.material === C.capeEdge)) o.visible = false;
    });
    if (cape[0]) cape[0].visible = false;
    if (PCFG.hairStyle === 'long') { const hl = new T.Mesh(new T.SphereGeometry(.15, 28, 20), C.hair); hl.scale.set(1, 1.9, .85); hl.position.set(0, -.05, -.06); head.add(hl); }
    if (PCFG.beard) { const bd = new T.Mesh(new T.SphereGeometry(.088, 24, 16), C.hair); bd.scale.set(1.1, .75, .95); bd.position.set(0, .0, .035); head.add(bd); }
  }
  if (PCFG.style === 'lowpoly') {
    // كيوت: راس أكبر + كحكة فوق الراس + خدود وردي
    const bun = new T.Mesh(new T.OctahedronGeometry(.085, 0), C.hair); bun.position.set(0, .215, -.02); head.add(bun);
    const bunB = new T.Mesh(new T.OctahedronGeometry(.06, 0), C.hair); bunB.position.set(0, .275, -.03); head.add(bunB);
    const cheekM = new T.MeshStandardMaterial({color: 0xff7f9c, roughness: .9, flatShading: true});
    for (const sd of [-1, 1]) { const ch = new T.Mesh(new T.OctahedronGeometry(.032, 0), cheekM); ch.position.set(sd * .088, -.02, .105); ch.scale.set(1.2, .7, .4); head.add(ch); }
    head.scale.setScalar(1.22);
  }
  // ================= العباءة (تفعيل حسب PCFG.style) =================
  if (PCFG.style === 'abaya') {
    const abM = new T.MeshStandardMaterial({color: PCFG.abaya, roughness: .92, metalness: 0, side: T.DoubleSide});
    root.traverse(o => {   // إخفاء الدروع والخوذة والأضواء
      if (o.isMesh && (o.material === C.armor || o.material === C.armorD || o.material === C.glow || o.material === C.glass || o.material === C.capeEdge)) o.visible = false;
    });
    if (cape[0]) cape[0].visible = false;                     // الكاب الخلفي يُستبدل بالعباءة
    if (PCFG.hood) {                                          // الحجاب
      const hd = new T.Mesh(new T.SphereGeometry(.135, 24, 14, 0, Math.PI * 2, 0, Math.PI * .55), abM);
      hd.position.set(0, .2, -.05); hd.scale.set(1.06, 1.12, 1.1); head.add(hd);
    }
    const robe = new T.Mesh(new T.CylinderGeometry(.22, .5, 1.0, 40, 1, true), abM);   // العباءة من الخصر للأرض
    robe.position.set(0, -.4, 0); robe.castShadow = true; pelvis.add(robe);
    const hem = new T.Mesh(new T.TorusGeometry(.5, .018, 8, 56), M(PCFG.trim, .3, .6)); // حاشية ذهبية
    hem.rotation.x = Math.PI / 2; hem.position.set(0, -.9, 0); pelvis.add(hem);
  }
  root.scale.setScalar(PSC);
  const st = {t: Math.random() * 10, blink: 2.5, blinkT: 0, land: 0, wasAir: false, pvy: 0, cw: cape.map(() => ({a: .1, v: 0, z: 0, zv: 0})), neutral: false, hip: 0, eyeTx: 0, eyeTy: 0, eyeNext: 1 + Math.random() * 2};
  return {root, pelvis, waist, chest, neck, head, eyes, lids, brows, lipU, lipD, fs: null, cape, L: legs.L, R: legs.R, AL: arms.L, AR: arms.R, st};
}

// مفاتيح المفاصل (نفس أسماء المحرك الكبير للـ setPlayerLimb)
function jkey(name) {
  const k = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
  const Rs = /right|^r/.test(k), Ls = /left|^l/.test(k);
  if (/fore|elbow|hand|wrist/.test(k)) return Rs ? 'rForearm' : Ls ? 'lForearm' : null;
  if (/arm|shoulder/.test(k)) return Rs ? 'rArm' : Ls ? 'lArm' : null;
  if (/shin|knee|calf/.test(k)) return Rs ? 'rShin' : Ls ? 'lShin' : null;
  if (/foot|ankle|boot/.test(k)) return Rs ? 'rFoot' : Ls ? 'lFoot' : null;
  if (/leg|thigh|hip/.test(k)) return Rs ? 'rLeg' : Ls ? 'lLeg' : null;
  if (/spine|chest|torso|waist|pelvis/.test(k)) return 'spine';
  if (/head|neck/.test(k)) return 'head';
  return null;
}
function jointOf(rig, key) {
  if (!rig) return null;
  switch (key) {
    case 'rArm': return rig.AR.sh; case 'rForearm': return rig.AR.el;
    case 'lArm': return rig.AL.sh; case 'lForearm': return rig.AL.el;
    case 'rLeg': return rig.R.hip; case 'rShin': return rig.R.knee; case 'rFoot': return rig.R.ankle;
    case 'lLeg': return rig.L.hip; case 'lShin': return rig.L.knee; case 'lFoot': return rig.L.ankle;
    case 'spine': return rig.waist; case 'head': return rig.head;
  }
  return null;
}
const _lerp = (a, b, k) => a + (b - a) * k;
// يرجّع الأجزاء الإضافية (حوض/صدر/رقبة/أصابع/كاب) لوضع الراحة — لما سكربت (زي التوكتوك) يمسك الشخصية
function rigNeutral(rig) {
  const st = rig.st; if (st.neutral) return; st.neutral = true;
  rig.pelvis.position.y = rig.hipY || .9; rig.pelvis.rotation.set(0, 0, 0);
  if (rig.sec) for (const e of rig.sec) { e.o.rotation.x = e.rx; e.o.rotation.z = e.rz; e.o.position.y = e.py; if (e.s) e.s.a = e.s.v = e.s.z = e.s.zv = 0; } rig.chest.rotation.set(0, 0, 0); rig.chest.scale.set(1, 1, 1);
  rig.neck.rotation.set(0, 0, 0);
  for (const sd of [rig.L, rig.R]) sd.toe.rotation.set(0, 0, 0);
  for (const a of [rig.AL, rig.AR]) { a.wr.rotation.set(0, 0, 0); for (const f of a.fingers) { f[0].rotation.x = .25; f[1].rotation.x = .35; f[2].rotation.x = .3; } }
  for (const l of rig.lids) l.scale.y = .0001;
}
// حركة الشخصية: مشي/جري/وقوف/قفز/هبوط + تنفس + رمش + ميل في المنعطفات + كاب بفيزياء
// المفاصل المقفولة من السكربت تُترك كما هي
function animRig(rig, dt, s, locks) {
  const st = rig.st; st.neutral = false; st.t += dt;
  const k = Math.min(1, dt * 16), kS = Math.min(1, dt * 9), kF = Math.min(1, dt * 24), t = st.t;
  const run = s.run, air = s.air;
  const stride = s.moving ? (run ? 1 : .45 + .5 * s.sf) : 0;
  const ph = s.ph, sL = Math.sin(ph), sR = -sL, cL = Math.cos(ph), cR = -cL;
  // ---- هبوط: ضغط الجسم على حسب سرعة السقوط ----
  if (st.wasAir && !air) st.land = Math.min(1, Math.max(st.land, (-st.pvy - 4) / 20));
  st.wasAir = air; st.pvy = s.vy; st.land = Math.max(0, st.land - dt * 3.4);
  const land = clamp(st.land * 1.4, 0, 1);
  const lock = key => locks && locks.has(key);
  const set = (key, o, x, y, z, kk) => { if (key && lock(key)) return; o.rotation.x = _lerp(o.rotation.x, x, kk || k); o.rotation.y = _lerp(o.rotation.y, y, kk || k); o.rotation.z = _lerp(o.rotation.z, z, kk || k); };
  const fall = air ? clamp(-s.vy / 14, -1, 1) : 0;        // +1 سقوط / -1 صعود
  // ---- الرجلين ----
  const legPose = (c, sn) => {
    if (air) {
      const up = 1 - Math.max(0, fall);
      return c === 0 ? {hip: -.55 * up - .15, knee: .95 * up + .25, ank: .3, toe: .4} : {hip: .22 - .1 * fall, knee: .45 + .2 * up, ank: .1, toe: .25};
    }
    const amp = run ? 1.0 : .52 + .12 * s.sf, sw = Math.max(0, Math.cos(c === 0 ? ph : ph + Math.PI));
    const hip = -amp * sn * stride + .02;
    const knee = stride * ((run ? .22 : .12) + (run ? 1.15 : .6) * Math.pow(sw, 1.2)) + land * .9;
    const back = Math.max(0, -sn);
    return {hip: hip - land * .5, knee, ank: -(hip + knee) * .72 + back * stride * .25, toe: (stride ? -back * .55 * stride + sw * .25 * stride : 0)};
  };
  const lp = legPose(0, sL), rp = legPose(1, sR);
  set('lLeg', rig.L.hip, lp.hip, 0, .02, k); set('lShin', rig.L.knee, lp.knee, 0, 0, k); set('lFoot', rig.L.ankle, lp.ank, 0, 0, k);
  set('rLeg', rig.R.hip, rp.hip, 0, -.02, k); set('rShin', rig.R.knee, rp.knee, 0, 0, k); set('rFoot', rig.R.ankle, rp.ank, 0, 0, k);
  rig.L.toe.rotation.x = _lerp(rig.L.toe.rotation.x, lp.toe, k); rig.R.toe.rotation.x = _lerp(rig.R.toe.rotation.x, rp.toe, k);
  // ---- حوض وجذع ----
  const lean = air ? .1 + .12 * Math.max(0, -fall) : (s.moving ? (run ? .2 : .06 + .05 * s.sf) * stride + clamp(-s.az * .006, -.06, .1) : 0) + land * .15;
  const turnRoll = clamp(-s.turn * .028 * Math.min(1, s.hv / 5), -.16, .16);
  const bob = air ? 0 : .036 * stride * (Math.cos(2 * ph) - 1) - land * .17 + Math.sin(t * 1.6) * .002;
  const sway = air ? 0 : .045 * stride * Math.sin(ph);
  const idle = s.moving ? 0 : 1, wsh = Math.sin(t * .45) * .022 * idle, br = Math.sin(t * 1.7);
  rig.pelvis.position.y = _lerp(rig.pelvis.position.y, (rig.hipY || .9) + bob, kF);
  rig.pelvis.rotation.y = _lerp(rig.pelvis.rotation.y, air ? 0 : .2 * stride * sL, k);
  rig.pelvis.rotation.z = _lerp(rig.pelvis.rotation.z, sway + wsh + turnRoll * .5, k);
  rig.pelvis.rotation.x = _lerp(rig.pelvis.rotation.x, lean * .25 + land * .12, k);
  set('spine', rig.waist, lean * .45 + br * .006, air ? 0 : -.14 * stride * sL, -sway * .6 - wsh * .8 + turnRoll * .4, k);
  rig.chest.rotation.x = _lerp(rig.chest.rotation.x, lean * .45 - .02 * br * idle, k);
  rig.chest.rotation.y = _lerp(rig.chest.rotation.y, air ? 0 : -.2 * stride * sL, k);
  rig.chest.rotation.z = _lerp(rig.chest.rotation.z, -sway * .5 + turnRoll * .3, k);
  rig.chest.scale.y = 1 + .014 * br; rig.chest.scale.z = 1 + .02 * br;
  // ---- الراس والعين والرمش ----
  const tgt = clamp(s.camRel * (s.moving ? .25 : .5), -.9, .9);
  const hp = -lean * .85 + clamp((s.camPitch - .35) * .5, -.4, .4) + land * .1;
  set('head', rig.head, hp, tgt, -turnRoll * .5, kS);
  if (s.local) {
    VoiceChat.tick();
    const sh = VoiceChat.headShakeAmount();
    if (sh > 0.0005) {
      const tt = performance.now() * 0.045;
      rig.head.rotation.y += Math.sin(tt * 1.7) * sh;
      rig.head.rotation.x += Math.sin(tt * 2.3) * sh * 0.7;
    }
  }
  rig.neck.rotation.x = _lerp(rig.neck.rotation.x, -lean * .15, k); rig.neck.rotation.y = _lerp(rig.neck.rotation.y, tgt * .25, kS);
  // ---- حركة العين الطبيعية: تتبع الكاميرا + سكاد (نظرات عشوائية) + رمش مزدوج أحياناً ----
  if (s.local) {
    st.eyeNext = (st.eyeNext != null ? st.eyeNext : 1) - dt;
    if (st.eyeNext <= 0) {
      const idle = !s.moving && Math.abs(s.camRel || 0) < 0.08;
      if (idle && Math.random() < 0.72) {
        st.eyeTx = (Math.random() - 0.5) * 0.38;
        st.eyeTy = (Math.random() - 0.5) * 0.2;
        st.eyeNext = 0.55 + Math.random() * 2.2;
      } else {
        st.eyeTx = 0; st.eyeTy = 0;
        st.eyeNext = 1.2 + Math.random() * 2.8;
      }
    }
  }
  const erBase = clamp((s.camRel || 0) * .5 - tgt, -.28, .28);
  const er = erBase + (st.eyeTx || 0);
  const ex = -hp * .4 + (st.eyeTy || 0);
  const kEye = Math.min(1, dt * 14);
  for (const e of rig.eyes) { e.rotation.y = _lerp(e.rotation.y, er, kEye); e.rotation.x = _lerp(e.rotation.x, ex, kEye); }
  st.blink -= dt;
  if (st.blink <= 0) {
    st.blinkT = .13 + Math.random() * .04;
    // رمش مزدوج أحياناً (أكثر طبيعية)
    st.blink = (Math.random() < 0.18 ? 0.18 : (2.2 + Math.random() * 3.8));
  }
  st.blinkT = Math.max(0, st.blinkT - dt);
  const bl = st.blinkT > 0 ? Math.sin((1 - st.blinkT / .15) * Math.PI) : 0;
  for (const l of rig.lids) l.scale.y = .0001 + bl * .95;
  if (s.local) applyFace(rig, localFace(rig), dt);
  // ---- الأيدي ----
  const aA = run ? 1.0 : .6 * (.5 + .5 * s.sf);
  const arm = (a, sn, sd, kyL, kyF) => {
    let x, z, el, yw = 0;
    if (air) { x = -.5 - .6 * Math.max(0, -fall) - .25 * Math.max(0, fall); z = sd * (.55 + .5 * Math.max(0, fall)); el = -.45; }
    else if (s.moving) { x = aA * sn * stride; z = sd * (.07 + .05 * stride); el = -(run ? 1.05 : .5) * stride - .1 - .35 * Math.max(0, -sn) * stride * (run ? 1 : .4); yw = -sd * .06 * stride; }
    else { x = .04 + Math.sin(t * 1.7 + (sd > 0 ? 0 : .6)) * .012; z = sd * (.09 + .01 * br); el = -.16 + wsh; }
    set(kyL, a.sh, x - land * .35, yw, z, k); set(kyF, a.el, el - land * .4, 0, 0, k);
    const curl = air ? .7 : s.moving ? (run ? .95 : .55) : .3 + .04 * br;
    a.wr.rotation.x = _lerp(a.wr.rotation.x, s.moving ? -.12 : -.05, k);
    for (let f = 0; f < 4; f++) { const c = curl * (1 + (f - 1.5) * .06), F = a.fingers[f]; F[0].rotation.x = _lerp(F[0].rotation.x, c * .7, kF); F[1].rotation.x = _lerp(F[1].rotation.x, c * 1.0, kF); F[2].rotation.x = _lerp(F[2].rotation.x, c * .75, kF); }
    a.thumb[0].rotation.x = _lerp(a.thumb[0].rotation.x, -.6 + curl * .25, kF); a.thumb[1].rotation.x = _lerp(a.thumb[1].rotation.x, curl * .5, kF);
  };
  arm(rig.AL, sL, -1, 'lArm', 'lForearm'); arm(rig.AR, sR, 1, 'rArm', 'rForearm');
  // ---- العباءة: فيزياء نوابض واقعية (8 قطع، تأخير متدرج، رياح خفيفة، مقاومة هواء) ----
  const nC = Math.max(1, rig.cape.length);
  const base = clamp(s.fz * .055 + Math.max(0, -s.vy) * .028 + (s.moving ? .12 : .025) + Math.min(1, s.hv / 8) * .14, -.25, 1.45);
  const side = clamp(-s.fx * .05 - s.turn * .08, -.75, .75);
  const wind = Math.sin(t * 2.1) * .012 + Math.sin(t * 5.3) * .006;
  for (let i = 0; i < nC; i++) {
    const c = st.cw[i] || (st.cw[i] = {a: .08, v: 0, z: 0, zv: 0});
    const lag = .35 + .09 * i;                 // القطع السفلية تتأخر أكثر
    const fl = (Math.sin(t * 6.5 + i * 1.15) * .04 + Math.sin(t * 1.7 + i * .7) * .015) * Math.min(1.2, s.hv / 5 + .3);
    const tx = base * lag + fl + wind * (1 + i * .08);
    const tz = side * (.4 + .12 * i) + Math.sin(t * 3.2 + i) * .008;
    const stiff = 95 - i * 4;                   // القطع العلوية أصلب
    const damp = Math.exp(-(7.5 + i * .35) * dt);
    c.v += (tx - c.a) * stiff * dt; c.v *= damp; c.a += c.v * dt;
    c.zv += (tz - c.z) * stiff * dt; c.zv *= damp; c.z += c.zv * dt;
    const ax = clamp(c.a, -.55, 1.55) * (i === 0 ? 1 : .85);
    const az = clamp(c.z, -.8, .8) * (i === 0 ? .55 : .92);
    rig.cape[i].rotation.x = ax;
    rig.cape[i].rotation.z = az;
    // ميل خفيف حول Y لمظهر قماش يلتف
    rig.cape[i].rotation.y = Math.sin(t * 1.4 + i * .9) * .015 * Math.min(1, s.hv / 7);
  }
  // ---- حركة ثانوية بعطالة (شنطة/هوائي/ميداليات/خوذة): كل حاجة بتتأخر عن الجسم وترتد مع كل خطوة وهبطة ----
  if (rig.sec) {
    const dts = Math.min(dt, .05);
    for (const e of rig.sec) {
      const S2 = e.s || (e.s = {a: 0, v: 0, z: 0, zv: 0}), m = e.m;
      const tx = (s.fz * .045 + (s.moving ? .06 + Math.min(1, s.hv / 8) * .14 : 0) + (air ? -clamp(s.vy / 18, -1, 1) * .5 : 0)) * m * e.sg;
      const tz = clamp(-s.fx * .04 - s.turn * .05, -.7, .7) * m;
      const dmp = Math.exp(-e.d * dts);
      S2.v += (tx - S2.a) * e.k * dts; S2.v *= dmp; S2.a += S2.v * dts;
      S2.zv += (tz - S2.z) * e.k * dts; S2.zv *= dmp; S2.z += S2.zv * dts;
      const step = (!air && s.moving) ? Math.sin(2 * ph) * .03 * stride * m * e.sg : 0;   // كل خطوة بترجّ الحاجة
      e.o.rotation.x = e.rx + clamp(S2.a, e.lo != null ? e.lo : -1.1, e.hi != null ? e.hi : 1.1) + step;
      e.o.rotation.z = e.rz + clamp(S2.z, -.8, .8);
      if (e.ly) e.o.position.y = e.py - land * e.ly;
    }
  }
  if (rig.blob) { const bm = rig.blob.material; bm.opacity = _lerp(bm.opacity, air ? .1 : .34, Math.min(1, dt * 10)); }
}

function respawnP() {
  const rt = RT; if (!rt) return;
  const o = rt.cur || rt.rs[0];
  if (o) rt.p.set(o.pos[0], o.pos[1] + .02, o.pos[2]); else rt.p.set(0, .02, 0);
  rt.v.set(0, 0, 0); rt.gnd = null; rt.gr = false; rt.hold = false;
}
function say(t, ms) { if (RT) { RT.msg = t; RT.msgT = (ms || 2500) / 1000; } }
function fail(n, e) { const m = `${n}: ${e && e.message || e}`; S.err.push(m); say('⚠ ' + m, 4000); console.error(m); }
const CELL = 6;
function aabb(m) {
  const e = m.matrix.elements;
  const hx = .5 * (Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8])), hy = .5 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])), hz = .5 * (Math.abs(e[2]) + Math.abs(e[6]) + Math.abs(e[10]));
  return {x0: e[12] - hx, x1: e[12] + hx, y0: e[13] - hy, y1: e[13] + hy, z0: e[14] - hz, z1: e[14] + hz, cx: e[12], cy: e[13], cz: e[14]};
}
const _bb = new T.Box3();
function aabbBox(m) {   // للكائنات البرمجية الكبيرة: الصندوق الحقيقي من الهندسة
  _bb.setFromObject(m); const b = _bb;
  return {x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, z0: b.min.z, z1: b.max.z, cx: (b.min.x + b.max.x) / 2, cy: (b.min.y + b.max.y) / 2, cz: (b.min.z + b.max.z) / 2};
}
function hadd(b) {
  for (let x = Math.floor(b.x0 / CELL); x <= Math.floor(b.x1 / CELL); x++) for (let z = Math.floor(b.z0 / CELL); z <= Math.floor(b.z1 / CELL); z++) {
    const k = x * 100003 + z; let a = RT.hash.get(k); if (!a) RT.hash.set(k, a = []); a.push(b);
  }
}

/* ---------- واجهة Game للمحرك الكبير ---------- */
function bigGame(rt, o, root) {
  const G2 = {
    THREE: T, scene,
    get params() { return o.p; },
    defineParams(list) { for (const e of list || []) if (e && e.key && o.p[e.key] === undefined) o.p[e.key] = e.value; },
    onUpdate(fn) { if (typeof fn === 'function') rt.ups.push(fn); },
    isKeyDown: c => !!K[c],
    // هوية لاعب فريدة في الأونلاين — مش "me" للجميع
    getMyName: () => (NetMP.on ? ('p' + NetMP.slot + '_' + (NetMP.name || 'player')) : 'local'),
    getPlayerId: () => (NetMP.on ? NetMP.slot : 0),
    getLocalPlayer: () => rt.pl,
    getPlayerForward: () => ({x: Math.sin(rt.ang), z: Math.cos(rt.ang)}),
    setPlayerPosition: (i, x, y, z, opt) => {
      // i=0 أو id المحلي فقط — منع التأثير على لاعبين تانيين
      if (i != null && i !== 0 && NetMP.on && +i !== NetMP.slot) return;
      rt.p.set(x, y, z); rt.v.set(0, 0, 0); if (opt && opt.hold) rt.hold = true;
    },
    teleportPlayer: (i, x, y, z, opt) => { rt.p.set(x, y, z); rt.v.set(0, 0, 0); if (opt && opt.yaw != null) rt.ang = opt.yaw; },
    setPlayerYaw: (i, yaw) => { rt.ang = yaw; },
    holdPlayerPosition: (i, b) => { rt.hold = !!b; if (!b) rt.v.set(0, 0, 0); },
    lockPlayer: (i, b) => { rt.locked = !!b; if (b) rt.v.set(0, 0, 0); },
    lockPlayerAnim: () => { rt.animLock = true; },
    unlockPlayerAnim: () => { rt.animLock = false; },
    setPlayerLimb: (i, name, rx, ry, rz, opt) => {
      const key = jkey(name), j = key && jointOf(rt.rig, key); if (!j) return;
      j.rotation.set(rx || 0, ry || 0, rz || 0);
      if (opt && opt.lock) rt.locks.add(key); else if (opt && opt.lock === false) rt.locks.delete(key);
    },
    getBone: (i, name) => { const key = jkey(name); return key ? jointOf(rt.rig, key) : null; },
    setCamera: (i, cfg) => { rt.cam = cfg || null; },
    clearCamera: () => { rt.cam = null; },
    subtitle: t => { if (t) say(String(t), 4000); else rt.msgT = 0; },
    setHud(html) {
      let el = document.getElementById('hawaScriptHud');
      if (!el) {
        el = document.createElement('div');
        el.id = 'hawaScriptHud';
        el.setAttribute('data-script-ui', '1');
        el.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:50;pointer-events:none;max-width:min(420px,90vw);font:13px/1.4 system-ui,sans-serif;color:#e8f0ff;';
        document.body.appendChild(el);
      }
      el.innerHTML = html == null ? '' : String(html);
      el.style.display = html ? 'block' : 'none';
    },
    voice: {
      set: o => VoiceChat.set(o),
      get: () => VoiceChat.get(),
      toggle: () => VoiceChat.toggle(),
      on: () => VoiceChat.start(),
      off: () => VoiceChat.off(),
      isOn: () => VoiceChat.isOn(),
      level: () => VoiceChat.level01()
    },
    clearHud() { const el = document.getElementById('hawaScriptHud'); if (el) { el.innerHTML = ''; el.style.display = 'none'; } },
    getCoords: () => RT ? ({ x: +RT.p.x.toFixed(3), y: +RT.p.y.toFixed(3), z: +RT.p.z.toFixed(3) }) : ({x:0,y:0,z:0}),
    registerInteractAction: (r, cfg) => { if (cfg) rt.inter.push({root: r, cfg}); },
    // مزامنة كائن برمجي (موتسيكل وغيره) لكل اللاعبين
    syncObject: (obj) => {
      try {
        const m = obj || root;
        if (!m || !m.position) return;
        const id = m.userData && m.userData.id != null ? m.userData.id : (o && o.id);
        if (id == null) return;
        m.userData.netSync = true;
        // حالة إضافية من السكربت (ميل، نيترو، فلام…)
        if (m.userData.bikeState || m.userData.netExtra) {
          /* يتحط في الرسالة من NetMP */
        }
        NetMP.queueObj(id, m);
      } catch (e) {}
    },
    getShared: (k, d) => {
      if (rt.shared.has(k)) return rt.shared.get(k);
      if (NetMP.sharedHas && NetMP.sharedHas(k)) return NetMP.sharedGet(k, d);
      return d;
    },
    setShared: (k, v) => {
      rt.shared.set(k, v);
      try { NetMP.setSharedNet(k, v); } catch (e) {}
    },
    // أحداث موجهة للاعب معيّن (ضرر، هيلث…) — مش للكل
    netEvent: (toSlotOrName, type, payload) => {
      try { NetMP.sendEvent(toSlotOrName, type, payload || {}); } catch (e) {}
    },
    onNetEvent: (fn) => { if (typeof fn === 'function') NetMP.onEvent(fn); },
    // لاعبين تانيين أونلاين: [{slot, name, rig}] — بيشتغل بس لو الأونلاين شغال
    getRemotePlayers: () => (NetMP.on && NetMP.remotes ? Array.from(NetMP.remotes.values()) : []),
    isNetworked: () => !!NetMP.on,
    // يرجّع المسافة لأول سطح صلب على الخط (أو null) — عشان الكورة تقف على الحيطان
    hitWorld: (ox, oy, oz, dx, dy, dz, maxD) => {
      const len = Math.hypot(dx, dy, dz) || 1;
      const h = castRay(new T.Ray(new T.Vector3(ox, oy, oz), new T.Vector3(dx / len, dy / len, dz / len)));
      return (h && h.t >= 0 && h.t <= maxD) ? h.t : null;
    }
  };
  return G2;
}
function runBig(rt, o, root, code) {
  const base = root.children.slice();
  if (root.userData && root.userData.body) root.userData.body.visible = false;
  const body = root.userData.body;
  rt.bigs.push({o, m: root, base, body});
  try { new Function('Game', 'root', code)(bigGame(rt, o, root), root); }
  catch (e) { fail(o.name || 'script', e); }
}
function runScene(rt, s) {
  const root = new T.Group(); scene.add(root); rt.sceneRoots.push(root);
  try { new Function('Game', 'root', s.code)(bigGame(rt, {name: s.name, p: {}}, root), root); }
  catch (e) { fail(s.name, e); }
}
function cleanBig(rt) {
  for (const b of rt.bigs) {
    try { if (b.m.userData.__tukCleanup) b.m.userData.__tukCleanup(); } catch (e) {}
    for (const c of b.m.children.slice()) if (!b.base.includes(c)) b.m.remove(c);
    if (b.body) b.body.visible = true;
  }
  for (const r of rt.sceneRoots) scene.remove(r);
}

/* ---------- معاينة الكائنات البرمجية في وضع البناء ----------
   السكربت الكبير بيبني الموديل بتاعه أول ما يتحمّل. هنشغّله مرة في وضع البناء عشان يظهر
   الشكل الحقيقي بدل الصندوق. التحديث (onUpdate) بيتشغل بس وقت الاختبار. */
const PREV = new Map();
let prevT = null;
function previewRt() { return {ups: [], inter: [], shared: new Map(), locks: new Set(), bigs: [], sceneRoots: [], rig: null, pl: null,
  p: new T.Vector3(), v: new T.Vector3(), ang: 0, locked: false, hold: false, animLock: false, cam: null, rs: [], hudScore: 0}; }
function removePreview(id) {
  const pv = PREV.get(id); if (!pv) return;
  PREV.delete(id);
  try { if (pv.m.userData.__tukCleanup) pv.m.userData.__tukCleanup(); } catch (e) {}
  for (const c of pv.m.children.slice()) if (!pv.base.includes(c)) pv.m.remove(c);
  if (pv.body) pv.body.visible = true;
  S.dirty = 1;
}
function refreshPreview(o) {
  removePreview(o.id);
  if (S.mode !== 'build' || o.type !== 'sobj' || o.hidden) return;
  const d = defOf(o.def); if (!d || !isBig(d.code)) return;
  const m = MESH.get(o.id); if (!m) return;
  const base = m.children.slice(), body = m.userData.body;
  if (body) body.visible = false;
  PREV.set(o.id, {m, base, body});
  try { new Function('Game', 'root', d.code)(bigGame(previewRt(), o, m), m); }
  catch (e) { tip('⚠ ' + o.name + ': ' + (e && e.message || e)); }
  S.dirty = 1;
}
function refreshPreviewsOf(defId) { invalidateGhostCache(defId); for (const o of S.objs) if (o.type === 'sobj' && o.def === defId) refreshPreview(o); GH.userData.contentKey = ''; }

/* ---------- ملاصقة الأرض للكائنات البرمجية الكبيرة (عجلات على السطح) ---------- */
/* ---------- ملاصقة الأرض للكائنات البرمجية الكبيرة (عربيات/مركبات) ----------
   v2.3: إصلاح الميلان والطلوع الغريب على الحيطة.
   السبب القديم: أي سطح أعلى من العربية بـ 1.2م (قمة حيطة مثلاً) كان بيتحسب "أرض" تحت العجلة،
   فالعربية كانت بتتميل وتطلع عليه. دلوقتي:
   1) الحيطان بتتعامل كعوائق (دفع للخارج) مش أرض — الأرض هي بس اللي في حدود ارتفاع الدرجة (STEP_UP).
   2) الميل والارتفاع بيتنعموا بنابض بدل القفز المباشر، والميل محدود بزاوية منطقية.
   3) لو الفرق بين العجلات أكبر من منحدر حقيقي (يعني حافة/حيطة) مفيش ميل أصلاً. */
const STEP_UP = .5, MAX_TILT = .5;
function surfaceY(rt, x, z, fromY, self, rise = 1.2) {
  let best = 0; const w = new T.Vector3(), q = new T.Vector3();
  const a = rt.hash.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
  if (a) for (const b of a) {
    if (b.ramp) {
      q.set(x, fromY, z).applyMatrix4(b.inv);
      if (Math.abs(q.x) <= .5 && Math.abs(q.z) <= .5) { w.set(q.x, q.z, q.z).applyMatrix4(b.m); if (w.y <= fromY + rise && w.y > best) best = w.y; }
    } else if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 <= fromY + rise && b.y1 > best) best = b.y1;
  }
  for (const b of rt.dyn) if (b.mesh !== self && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 <= fromY + rise && b.y1 > best) best = b.y1;
  return best;
}
// دفع المركبة بعيد عن الحيطان (دوايرها على طول المركبة) — بدون أي ميل
function pushOut(rt, b, hx, hz) {
  const m = b.m, yaw = m.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), cy = b.gy != null ? b.gy : m.position.y;
  const top = cy + Math.max(1.4, (b.o.scl[1] || 1.5)), low = cy + STEP_UP, rad = Math.max(.3, hx), n = Math.max(2, Math.min(5, Math.round(hz * 2 / rad)));
  const L = [], seen = new Set();
  const px = m.position.x, pz = m.position.z, reach = hz + rad + 1;
  for (let x = Math.floor((px - reach) / CELL); x <= Math.floor((px + reach) / CELL); x++) for (let z = Math.floor((pz - reach) / CELL); z <= Math.floor((pz + reach) / CELL); z++) {
    const a = rt.hash.get(x * 100003 + z); if (a) for (const o of a) if (!seen.has(o)) { seen.add(o); if (!o.ramp && o.y1 > low && o.y0 < top) L.push(o); }
  }
  for (const o of rt.dyn) if (o.mesh !== m && !o.big && o.y1 > low && o.y0 < top) L.push(o);
  b.hitN = 0; if (!L.length) return;
  for (let it = 0; it < 3; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const lz = n === 1 ? 0 : -hz + (2 * hz) * i / (n - 1);
      const cx = m.position.x + lz * s, cz = m.position.z + lz * c;
      for (const o of L) {
        const qx = clamp(cx, o.x0, o.x1), qz = clamp(cz, o.z0, o.z1); let dx = cx - qx, dz = cz - qz, d = Math.hypot(dx, dz);
        if (d >= rad) continue;
        if (d < 1e-4) {   // المركز جوه الصندوق: اطلع من أقرب وش
          const l = cx - o.x0, r = o.x1 - cx, f = cz - o.z0, bk = o.z1 - cz, mn = Math.min(l, r, f, bk);
          dx = mn === l ? -1 : mn === r ? 1 : 0; dz = mn === f ? -1 : mn === bk ? 1 : 0; if (!dx && !dz) dz = 1; d = -mn;
        } else { dx /= d; dz /= d; }
        const pen = rad - d; m.position.x += dx * pen; m.position.z += dz * pen; b.hitN = Math.max(b.hitN, pen); b.hx = dx; b.hz = dz; moved = true;
      }
    }
    if (!moved) break;
  }
  if (b.hitN > .002) { const u = m.userData; u.engineHit = {nx: b.hx, nz: b.hz, pen: b.hitN, t: rt.t}; if (typeof u.onEngineHit === 'function') try { u.onEngineHit(u.engineHit); } catch (e) {} }
}
function groundFollow(rt, b, dt) {
  const o = b.o, m = b.m; if (!o.base) return;
  const yaw = m.rotation.y, hx = Math.max(.25, o.scl[0] / 2 * .85), hz = Math.max(.35, o.scl[2] / 2 * .85);
  if (b.gy == null) { b.gy = m.position.y; b.vy = 0; b.gp = 0; b.gr = 0; }
  pushOut(rt, b, hx, hz);
  const c = Math.cos(yaw), s = Math.sin(yaw), cy = b.gy;
  const pt = (lx, lz) => surfaceY(rt, m.position.x + lx * c + lz * s, m.position.z - lx * s + lz * c, cy, m, STEP_UP);
  const FL = pt(-hx, -hz), FR = pt(hx, -hz), BL = pt(-hx, hz), BR = pt(hx, hz), mid = pt(0, 0);
  const front = (FL + FR) / 2, back = (BL + BR) / 2, left = (FL + BL) / 2, right = (FR + BR) / 2;
  let pT = Math.atan2(front - back, 2 * hz), rT = Math.atan2(right - left, 2 * hx), tgtY = (FL + FR + BL + BR) / 4;
  // لو الفرق أكبر من منحدر حقيقي → حافة/درجة: من غير ميل، والعربية تقف على أعلى نقطة تلمسها
  if (Math.abs(pT) > MAX_TILT || Math.abs(rT) > MAX_TILT) { pT = 0; rT = 0; tgtY = Math.max(FL, FR, BL, BR, mid); }
  pT = clamp(pT, -MAX_TILT, MAX_TILT); rT = clamp(rT, -MAX_TILT, MAX_TILT);
  const k = Math.min(1, dt * 12);
  b.gp += (pT - b.gp) * k; b.gr += (rT - b.gr) * k;
  if (tgtY >= b.gy) { b.gy += (tgtY - b.gy) * Math.min(1, dt * 22); b.vy = 0; }
  else { b.vy = Math.max(-30, b.vy - 28 * dt); b.gy = Math.max(tgtY, b.gy + b.vy * dt); if (b.gy === tgtY) b.vy = 0; }
  m.position.y = b.gy;
  m.rotation.set(b.gp, yaw, b.gr, 'YXZ');
}


/* ---------- شبكة الأونلاين (مزامنة كاملة: لاعبين + أنيميشن + كائنات) ---------- */
const NetMP = {
  on: false, role: 'off', code: null, slot: 1, isHost: false, name: 'لاعب',
  peer: null, conns: new Map(), remotes: new Map(), objs: new Map(), // id -> {tx,ty,tz,...}
  acc: 0, ready: false, seq: 0,
  // معدل إرسال أعلى + تنعيم عند الاستقبال
  sendRate: 1 / 12, // 12Hz — أخف على المتصفح عشان يمنع التجميد بعد دقائق
  initFromSession() {
    let meta = null;
    try { meta = JSON.parse(sessionStorage.getItem('hawa_play_meta') || 'null'); } catch (e) {}
    if (!meta || meta.mode !== 'online' || !meta.code) { this.on = false; return; }
    this.transport = meta.transport || 'peerjs';
    this.on = true; this.role = meta.isHost ? 'host' : 'guest';
    this.isHost = !!meta.isHost; this.code = String(meta.code).trim().toUpperCase();
    this.slot = +meta.slot || 1; this.name = meta.playerName || 'لاعب';
    this.voice = meta.voice != null ? !!meta.voice : true;
    this.conns = new Map(); this.remotes = new Map(); this.objs = new Map();
    this.ready = false; this.acc = 0; this.seq = 0;
    this._dcMap = new Map(); // LAN datachannels
    if (this.transport === 'lan') this._startLan();
    else {
      if (typeof Peer === 'undefined') { console.warn('PeerJS missing'); this.on = false; return; }
      this._startPeer();
    }
  },
  async _startLan() {
    // إعادة ربط WebRTC عبر سيرفر Hawa المحلي بنفس كود الرووم
    const self = this;
    const peerId = (this.isHost ? 'h-' : 'g-') + Math.random().toString(36).slice(2, 10);
    this._lanPeerId = peerId;
    this._lanPollAfter = 0;
    this._lanStopped = false;
    const code = this.code;
    try {
      if (this.isHost) {
        await fetch('/api/lan/rehost', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, name: 'play', hostName: this.name, peerId })
        });
      } else {
        await fetch('/api/lan/join', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, name: this.name, peerId })
        });
      }
    } catch (e) { console.warn('LAN rejoin', e); }
    this.ready = true;
    say('📡 LAN · سلوت ' + this.slot, 2000);
    // polling + WebRTC نفس منطق اللوبي بشكل مبسّط للمزامنة
    const makePC = () => new RTCPeerConnection({ iceServers: [] });
    async function ensureOffer(remoteId) {
      if (self._dcMap.has(remoteId)) return;
      const pc = makePC();
      const dc = pc.createDataChannel('hawa', { ordered: true });
      self._dcMap.set(remoteId, { pc, dc });
      pc.onicecandidate = e => {
        if (!e.candidate) return;
        fetch('/api/lan/signal', { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ code, from: peerId, to: remoteId, type: 'ice', candidate: e.candidate }) }).catch(()=>{});
      };
      dc.onmessage = ev => { try { self._onMsg(remoteId, JSON.parse(ev.data)); } catch(_){} };
      dc.onclose = () => self._dcMap.delete(remoteId);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await fetch('/api/lan/signal', { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ code, from: peerId, to: remoteId, type: 'offer', sdp: pc.localDescription }) });
      } catch (e) { console.warn(e); }
    }
    async function poll() {
      if (self._lanStopped || !self.on) return;
      try {
        const r = await fetch('/api/lan/signal/' + code + '?peer=' + encodeURIComponent(peerId) + '&after=' + self._lanPollAfter);
        const j = await r.json();
        if (j.serverTime) self._lanPollAfter = j.serverTime;
        if (self.isHost && j.players) {
          for (const p of j.players) if (p.id !== peerId) ensureOffer(p.id);
        }
        for (const s of (j.signals || [])) {
          if (s.from === peerId) continue;
          if (s.type === 'offer' && s.sdp) {
            let entry = self._dcMap.get(s.from);
            if (!entry) {
              const pc = makePC();
              entry = { pc, dc: null };
              self._dcMap.set(s.from, entry);
              pc.ondatachannel = ev => {
                entry.dc = ev.channel;
                entry.dc.onmessage = e2 => { try { self._onMsg(s.from, JSON.parse(e2.data)); } catch(_){} };
              };
              pc.onicecandidate = e => {
                if (!e.candidate) return;
                fetch('/api/lan/signal', { method:'POST', headers:{'Content-Type':'application/json'},
                  body: JSON.stringify({ code, from: peerId, to: s.from, type: 'ice', candidate: e.candidate }) }).catch(()=>{});
              };
            }
            try {
              await entry.pc.setRemoteDescription(s.sdp);
              const ans = await entry.pc.createAnswer();
              await entry.pc.setLocalDescription(ans);
              await fetch('/api/lan/signal', { method:'POST', headers:{'Content-Type':'application/json'},
                body: JSON.stringify({ code, from: peerId, to: s.from, type: 'answer', sdp: entry.pc.localDescription }) });
            } catch (e) {}
          } else if (s.type === 'answer' && s.sdp) {
            const entry = self._dcMap.get(s.from);
            if (entry) try { await entry.pc.setRemoteDescription(s.sdp); } catch (_) {}
          } else if (s.type === 'ice' && s.candidate) {
            const entry = self._dcMap.get(s.from);
            if (entry) try { await entry.pc.addIceCandidate(s.candidate); } catch (_) {}
          }
        }
      } catch (e) {}
      if (!self._lanStopped) setTimeout(poll, 700);
    }
    poll();
  },
  _startPeer() {
    const self = this;
    try {
      this.peer = this.isHost ? new Peer(this.code, { debug: 0 }) : new Peer({ debug: 0 });
    } catch (e) { console.error(e); say('⚠ فشل الشبكة: ' + (e.message || e), 4000); return; }
    this.peer.on('open', id => {
      self.ready = true;
      if (self._pendingEvt && self._pendingEvt.length) {
        for (const m of self._pendingEvt) self.broadcast(m);
        self._pendingEvt = [];
      }
      if (!self.isHost) {
        const c = self.peer.connect(self.code, { reliable: true });
        self._bindConn(c);
        c.on('open', () => { c.send({ t: 'hello', slot: self.slot, name: self.name }); });
      } else say('🌐 المضيف جاهز · سلوت ' + self.slot, 2000);
    });
    this.peer.on('connection', c => {
      self._bindConn(c);
      c.on('open', () => { try { VoiceChat.onPeerConnected(c.peer); } catch(_){} });
    });
    this.peer.on('call', call => { try { VoiceChat._answerCall(call); } catch(_){} });
    this.peer.on('error', err => console.warn('Peer error', err));
  },
  _bindConn(c) {
    const self = this;
    c.on('open', () => { self.conns.set(c.peer, c); try { VoiceChat.onPeerConnected(c.peer); } catch(_){} });
    c.on('data', msg => self._onMsg(c.peer, msg));
    c.on('close', () => {
      self.conns.delete(c.peer);
      for (const [k, r] of self.remotes) {
        if (r.peerId === c.peer) { self._removeRemote(k); break; }
      }
    });
  },
  _onMsg(from, msg) {
    if (!msg || !msg.t) return;
    if (msg.t === 'hello' && this.isHost) {
      const c = this.conns.get(from);
      if (c) try { c.send({ t: 'hi', slot: this.slot, name: this.name }); } catch (e) {}
      return;
    }
    if (msg.t === 'state') {
      this._applyState(from, msg);
      if (this.isHost) this._relay(from, msg);
    }
    if (msg.t === 'world' && Array.isArray(msg.objs)) {
      this._applyWorld(msg.objs);
      if (this.isHost) this._relay(from, msg);
    }
    if (msg.t === 'shared') {
      this._netShared.set(msg.k, msg.v);
      if (RT) RT.shared.set(msg.k, msg.v);
      if (this.isHost) this._relay(from, msg);
    }
    if (msg.t === 'evt') {
      this._handleEvt(msg);
      if (this.isHost) this._relay(from, msg);
    }
  },
  _relay(exceptPeer, msg) {
    for (const [id, c] of this.conns) {
      if (id === exceptPeer) continue;
      try { if (c.open) c.send(msg); } catch (e) {}
    }
  },
  _ensureRemote(slot, name, peerId, app) {
    slot = +slot;
    if (slot === this.slot) return null;
    let r = this.remotes.get(slot);
    if (r) { if (name) r.name = name; r.peerId = peerId || r.peerId; return r; }
    const rig = makeRigWith(app);
    scene.add(rig.root);
    r = {
      slot, name: name || ('لاعب ' + slot), peerId, rig,
      // أهداف للتنعيم
      tp: new T.Vector3(), ta: 0, hasT: false,
      anim: { moving: false, run: false, air: false, ph: 0, sf: 0, hv: 0, vy: 0, turn: 0, fz: 0, fx: 0 },
      cape: null, // [{a,z}, ...]
      veh: null, // {id, x,y,z, yaw, lean, extras}
      ride: false
    };
    this.remotes.set(slot, r);
    return r;
  },
  _removeRemote(slot) {
    const r = this.remotes.get(slot);
    if (!r) return;
    try { scene.remove(r.rig.root); } catch (e) {}
    this.remotes.delete(slot);
  },
  _applyState(from, msg) {
    const r = this._ensureRemote(msg.slot, msg.name, from, msg.app);
    if (!r || !RT) return;
    // لو مظهر اللاعب اتغيّر (أو وصلنا متأخر) نعيد بناء جسمه بمظهر صاحبه
    if (msg.app) {
      const key = JSON.stringify(msg.app);
      if (r.appKey !== key) {
        r.appKey = key;
        try { scene.remove(r.rig.root); } catch (e) {}
        r.rig = makeRigWith(msg.app); scene.add(r.rig.root);
        if (r.cl) applyMats(r.rig.root, r.cl);
      }
    }
    if (msg.cl) { r.cl = msg.cl; applyMats(r.rig.root, msg.cl); }   // ألوان اللاعب الفعلية (حتى لو سكربت غيّرها)
    if (msg.p && msg.p.length >= 3) {
      r.tp.set(msg.p[0], msg.p[1], msg.p[2]);
      r.ta = msg.ang != null ? msg.ang : (msg.yaw || 0);
      r.hasT = true;
    }
    r.anim = {
      moving: !!msg.moving, run: !!msg.run, air: !!msg.air,
      ph: msg.walk || 0, sf: msg.sf || 0, hv: msg.hv || 0,
      vy: msg.vy || 0, turn: msg.turn || 0, fz: msg.fz || 0, fx: msg.fx || 0, face: msg.face || null
    };
    if (msg.cape && msg.cape.length) r.cape = msg.cape;
    // مركبة / ركوب
    if (msg.veh != null && msg.vp) {
      r.ride = true;
      r.veh = {
        id: msg.veh,
        x: msg.vp[0], y: msg.vp[1], z: msg.vp[2],
        yaw: msg.vyaw || 0,
        lean: msg.lean || 0,
        rx: msg.vrx || 0, rz: msg.vrz || 0,
        extras: msg.vextra || null
      };
      const m = MESH.get(msg.veh);
      if (m) {
        // لا نقفز فجأة — ننعّم في update
        if (!m.userData.netSmooth) {
          m.userData.netSmooth = {
            tp: new T.Vector3(msg.vp[0], msg.vp[1], msg.vp[2]),
            tyaw: msg.vyaw || 0, tlean: msg.lean || 0, trx: msg.vrx || 0, trz: msg.vrz || 0
          };
        } else {
          const s = m.userData.netSmooth;
          s.tp.set(msg.vp[0], msg.vp[1], msg.vp[2]);
          s.tyaw = msg.vyaw || 0; s.tlean = msg.lean || 0; s.trx = msg.vrx || 0; s.trz = msg.vrz || 0;
        }
        m.userData.netDriver = msg.slot;
        m.matrixAutoUpdate = true;
      }
      // اللاعب يظهر راكب (مش مخفي): وضع ركوب محايد فوق المركبة
      r.rig.root.visible = true;
    } else {
      r.ride = false; r.veh = null;
      r.rig.root.visible = true;
    }
  },
  _applyWorld(list) {
    for (const o of list) {
      if (!o || o.id == null) continue;
      // متطبّقش على كائن أنا بسوقه
      const m0 = MESH.get(o.id);
      if (m0 && m0.userData && m0.userData.netDriver === this.slot) continue;
      if (!this.objs.has(o.id)) {
        this.objs.set(o.id, { tp: new T.Vector3(), tyaw: 0, trx: 0, trz: 0, has: false });
      }
      const s = this.objs.get(o.id);
      s.tp.set(o.x, o.y, o.z);
      s.tyaw = o.yaw || 0; s.trx = o.rx || 0; s.trz = o.rz || 0; s.has = true;
      const m = MESH.get(o.id);
      if (m) {
        m.matrixAutoUpdate = true;
        if (o.extra) m.userData.netExtra = o.extra;
        if (o.driver != null) m.userData.netDriver = o.driver;
        if (o.cl && !this.isHost) applyMats(m, o.cl);
      }
    }
  },
  // يتنادى كل فريم — تنعيم حركة اللاعبين البعيدين + المركبات + الكائنات
  update(dt) {
    if (!this.on || !RT) return;
    const k = Math.min(1, dt * 14); // تنعيم قوي ضد التقطيع
    for (const r of this.remotes.values()) {
      if (r.hasT) {
        r.rig.root.position.lerp(r.tp, k);
        // زاوية
        let da = r.ta - r.rig.root.rotation.y;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        r.rig.root.rotation.y += da * k;
      }
      const a = r.anim || {};
      try {
        if (r.ride) {
          rigNeutral(r.rig);
          // اركب فوق المركبة
          if (r.veh) {
            const m = MESH.get(r.veh.id);
            if (m) {
              r.rig.root.position.set(m.position.x, m.position.y + 0.55, m.position.z);
              r.rig.root.rotation.y = m.rotation.y;
            }
          }
        } else {
          animRig(r.rig, dt, {
            moving: a.moving, run: a.run, air: a.air, ph: a.ph || 0,
            sf: a.sf || 0, hv: a.hv || 0, vy: a.vy || 0, turn: a.turn || 0,
            az: a.fz || 0, fz: a.fz || 0, fx: a.fx || 0, camRel: 0, camPitch: 0
          }, new Set());
        }
      } catch (e) {}
      // وجه اللاعب البعيد متزامن: ميلان الرأس والعين والرمش والتعبيرات
      if (!r.ride && a.face && r.rig.head) {
        const f = a.face, kk = Math.min(1, dt * 12);
        const vo = (f.vo || 0);
        const sh = (VOICE_CFG.headShakeEnabled !== false && VOICE_CFG.enabled !== false) ? vo * (+VOICE_CFG.headShake || 0.045) : 0;
        const t = performance.now() * 0.045;
        r.rig.head.rotation.y = _lerp(r.rig.head.rotation.y, (f.hy || 0) + Math.sin(t * 1.7) * sh, kk);
        r.rig.head.rotation.x = _lerp(r.rig.head.rotation.x, (f.hx || 0) + Math.sin(t * 2.3) * sh * 0.7, kk);
        for (const e of r.rig.eyes) { e.rotation.y = _lerp(e.rotation.y, f.ey || 0, kk); e.rotation.x = _lerp(e.rotation.x, f.ex || 0, kk); }
        applyFace(r.rig, f, dt);
      }
      // عباءة من الشبكة
      if (r.cape && r.rig.cape && r.rig.cape.length) {
        const n = Math.min(r.cape.length, r.rig.cape.length);
        for (let i = 0; i < n; i++) {
          const c = r.cape[i];
          if (!c) continue;
          r.rig.cape[i].rotation.x = c.a != null ? c.a : r.rig.cape[i].rotation.x;
          r.rig.cape[i].rotation.z = c.z != null ? c.z : r.rig.cape[i].rotation.z;
          if (c.y != null) r.rig.cape[i].rotation.y = c.y;
        }
      }
    }
    // تنعيم مركبات عليها netSmooth
    for (const [id, m] of MESH) {
      const s = m.userData && m.userData.netSmooth;
      if (!s) continue;
      // متحدثش مركبة أنا بسوقها
      if (m.userData.netDriver === this.slot) continue;
      m.position.lerp(s.tp, k);
      let dy = s.tyaw - m.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      m.rotation.y += dy * k;
      if (s.trx != null) m.rotation.x += (s.trx - m.rotation.x) * k;
      if (s.trz != null) m.rotation.z += (s.trz - m.rotation.z) * k;
      // lean إضافي على Z لو موجود
      if (s.tlean) m.rotation.z += (s.tlean - (m.userData._lean || 0)) * k, m.userData._lean = (m.userData._lean || 0) + (s.tlean - (m.userData._lean || 0)) * k;
    }
    // كائنات العالم المتزامنة
    for (const [id, s] of this.objs) {
      if (!s.has) continue;
      const m = MESH.get(id);
      if (!m) continue;
      if (m.userData && m.userData.netDriver === this.slot) continue;
      m.position.lerp(s.tp, k);
      let dy = s.tyaw - m.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      m.rotation.y += dy * k;
      m.rotation.x += (s.trx - m.rotation.x) * k;
      m.rotation.z += (s.trz - m.rotation.z) * k;
    }
  },
  _collectVehicle() {
    const rt = RT;
    if (!(rt.hold || rt.animLock)) {
      for (const [id, m] of MESH) {
        if (m.userData && m.userData.netDriver === this.slot) m.userData.netDriver = null;
      }
      return null;
    }
    let best = rt.vehicleMesh || null;
    if (!best && rt.shared && rt.shared.get) best = rt.shared.get('vehicleMesh') || null;
    if (!best) {
      let bd = 5;
      for (const [id, m] of MESH) {
        const o = OBJ.get(id); if (!o || o.hidden) continue;
        if (!(o.type === 'sobj' || o.base || o.type === 'plat')) continue;
        const d = m.position.distanceTo(rt.p);
        if (d < bd) { bd = d; best = m; }
      }
    }
    if (!best) return null;
    best.userData.netDriver = this.slot;
    // extras من userData لو السكربت حاطط (نار شكمان، ميل…)
    const extra = best.userData.netExtra || best.userData.bikeState || null;
    return {
      veh: best.userData.id,
      vp: [best.position.x, best.position.y, best.position.z],
      vyaw: best.rotation.y,
      vrx: best.rotation.x,
      vrz: best.rotation.z,
      lean: best.rotation.z,
      vextra: extra
    };
  },
  _rigCl() {
    const rig = RT && RT.rig; if (!rig) return null;
    const now = performance.now(); if (now - (this._clChk || 0) < 250) return null; this._clChk = now;
    const a = snapMats(rig.root), h = a.join(',');
    if (h !== this._clH || now - (this._clT || 0) > 2500) { this._clH = h; this._clT = now; return a; }
    return null;
  },
  _objCl(id, m) {
    const S = this._objClS || (this._objClS = new Map()); let st = S.get(id); const now = performance.now();
    if (!st) S.set(id, st = {h: '', t: 0, c: 0});
    if (now - st.c < 250) return null; st.c = now;
    const a = snapMats(m), h = a.join(',');
    if (h !== st.h || now - st.t > 3000) { st.h = h; st.t = now; return a; }
    return null;
  },
  _collectWorld() {
    // كل كائن dynamic / sobj / plat اتغير موضعه
    const out = [];
    for (const [id, m] of MESH) {
      const o = OBJ.get(id);
      if (!o || o.hidden) continue;
      if (!(o.type === 'sobj' || o.base || o.type === 'plat' || (m.userData && m.userData.netSync))) continue;
      // متبعتش مركبة غيري
      if (m.userData && m.userData.netDriver != null && m.userData.netDriver !== this.slot) continue;
      const ent = {
        id, x: m.position.x, y: m.position.y, z: m.position.z,
        yaw: m.rotation.y, rx: m.rotation.x, rz: m.rotation.z
      };
      if (this.isHost) { const cl = this._objCl(id, m); if (cl) ent.cl = cl; }   // الهوست هو المرجع لألوان الكائنات
      out.push(ent);
    }
    return out;
  },
  _capeState() {
    const rig = RT && RT.rig;
    if (!rig || !rig.cape) return null;
    const L = [];
    for (let i = 0; i < rig.cape.length; i++) {
      const c = rig.cape[i];
      L.push({ a: c.rotation.x, z: c.rotation.z, y: c.rotation.y });
    }
    return L;
  },
  tick(dt) {
    if (!this.on || !this.ready || !RT) return;
    this.update(dt); // تنعيم كل فريم
    this.acc += dt;
    if (this.acc < this.sendRate) return;
    this.acc = 0;
    const rt = RT;
    const hv = Math.hypot(rt.v.x, rt.v.z);
    const veh = this._collectVehicle();
    const msg = {
      t: 'state',
      seq: ++this.seq,
      slot: this.slot,
      name: this.name,
      p: [rt.p.x, rt.p.y, rt.p.z],
      yaw: rt.yaw,
      ang: rt.ang,
      moving: hv > .3 && !(rt.hold || rt.animLock),
      run: !!(K.ShiftLeft || K.ShiftRight) && hv > .3,
      air: !rt.gr,
      walk: rt.walk || 0,
      hv, sf: Math.min(1, hv / 5.5),
      vy: rt.v.y,
      turn: rt.turnS || 0,
      fz: rt.fa || 0,
      fx: rt.la || 0,
      cape: this._capeState(),
      app: this._appearance(),
      cl: this._rigCl(),
      veh: null, vp: null, vyaw: null, vrx: null, vrz: null, lean: null, vextra: null, face: this._faceSnap()
    };
    if (veh) Object.assign(msg, veh);
    this.broadcast(msg);
    // مزامنة العالم (كائنات متحركة) — كل إرسال
    let world = this._collectWorld();
    // أضف طابور syncObject من السكربتات (موتسيكل…)
    if (this._objQueue && this._objQueue.size) {
      for (const o of this._objQueue.values()) world.push(o);
      this._objQueue.clear();
    }
    // إزالة تكرار id
    if (world.length) {
      const seen = new Set();
      world = world.filter(o => { if (seen.has(o.id)) return false; seen.add(o.id); return true; });
      this.broadcast({ t: 'world', objs: world, slot: this.slot });
    }
  },
  _appearance() {
    // بيتحسب من جديد كل مرة (من غير كاش قديم) وبيبعت كل المفاتيح — عشان كل الأجهزة تبني نفس اللبس بنفس الألوان
    const o = {}; for (const x of Object.keys(PLAYER_DEF)) o[x] = PCFG[x] != null ? PCFG[x] : PLAYER_DEF[x];
    return o;
  },
  _faceSnap() {
    const r = RT && RT.rig; if (!r || !r.eyes || !r.st) return null;
    const f = r.fs || {}, q = v => Math.round((+v || 0) * 100) / 100, e = r.eyes[0];
    const bl = r.st.blinkT > 0 ? Math.sin((1 - r.st.blinkT / .15) * Math.PI) : 0;
    return {bl: q(bl), ey: q(e.rotation.y), ex: q(e.rotation.x), hy: q(r.head.rotation.y), hx: q(r.head.rotation.x), mo: q(f.mo), sm: q(f.sm), su: q(f.su), br: q(f.br), vo: q(f.vo != null ? f.vo : VoiceChat.level01())};
  },
  broadcast(msg) {
    if (!msg) return;
    if (this.transport === 'lan' && this._dcMap) {
      for (const [id, e] of this._dcMap) {
        try {
          if (e.dc && e.dc.readyState === 'open') {
            if (e.dc.bufferedAmount > 512 * 1024) continue;
            e.dc.send(JSON.stringify(msg));
          }
        } catch (_) {}
      }
      return;
    }
    for (const [pid, c] of this.conns) {
      try {
        if (!c || !c.open) { this.conns.delete(pid); continue; }
        if (c.dataChannel && c.dataChannel.bufferedAmount > 512 * 1024) continue;
        c.send(msg);
      } catch (e) {}
    }
  },
  // ---- طابور كائنات + shared شبكي + أحداث موجّهة ----
  _objQueue: new Map(),
  _netShared: new Map(),
  _eventHandlers: [],
  queueObj(id, m) {
    if (!this.on) return;
    this._objQueue.set(id, {
      id,
      x: m.position.x, y: m.position.y, z: m.position.z,
      yaw: m.rotation.y, rx: m.rotation.x, rz: m.rotation.z,
      extra: m.userData.netExtra || m.userData.bikeState || null,
      driver: m.userData.netDriver != null ? m.userData.netDriver : null
    });
  },
  sharedHas(k) { return this._netShared.has(k) || (RT && RT.shared && RT.shared.has(k)); },
  sharedGet(k, d) {
    if (this._netShared.has(k)) return this._netShared.get(k);
    if (RT && RT.shared && RT.shared.has(k)) return RT.shared.get(k);
    return d;
  },
  setSharedNet(k, v) {
    this._netShared.set(k, v);
    if (RT) RT.shared.set(k, v);
    if (!this.on || !this.ready) return;
    this.broadcast({ t: 'shared', k: String(k), v: v, from: this.slot });
  },
  sendEvent(to, type, payload) {
    if (!this.on) return;
    const msg = { t: 'evt', to: to, type: type, payload: payload || {}, from: this.slot, fromName: this.name };
    // لو لسه مش ready نخزّن ونبعت أول ما يتصل
    if (!this.ready) {
      this._pendingEvt = this._pendingEvt || [];
      this._pendingEvt.push(msg);
      return;
    }
    this.broadcast(msg);
  },
  onEvent(fn) { this._eventHandlers.push(fn); },
  _handleEvt(msg) {
    const to = msg.to;
    const mySlot = +this.slot;
    const myName = 'p' + mySlot + '_' + (this.name || 'player');
    let forMe = false;
    if (to === '*' || to === 'all' || to == null) forMe = true;
    else if (+to === mySlot) forMe = true;
    else if (String(to) === myName || String(to) === String(this.name)) forMe = true;
    else if (msg.payload && (+msg.payload.to === mySlot || msg.payload.to === myName)) forMe = true;
    if (!forMe) return;
    for (const fn of this._eventHandlers) {
      try { fn(msg.type, msg.payload || {}, msg.from, msg.fromName); } catch (e) { console.warn(e); }
    }
  },
  stop() {
    this._lanStopped = true;
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    if (this._dcMap) {
      for (const e of this._dcMap.values()) {
        try { if (e.dc) e.dc.close(); e.pc.close(); } catch (_) {}
      }
      this._dcMap.clear();
    }
    for (const slot of [...this.remotes.keys()]) this._removeRemote(slot);
    this.conns.clear(); this.objs.clear();
    this._objQueue = new Map(); this._netShared = new Map(); this._eventHandlers = [];
    this.peer = null; this.on = false; this.ready = false;
  }
};


/* ---------- بدء/إيقاف الاختبار ---------- */
function playStart() {
  for (const id of [...PREV.keys()]) removePreview(id);
  sel(null); S.mode = 'play'; syncMarks(); S.err = []; S.fly = false; updModes();
  $('#app').hidden = true; $('#play').hidden = false; attach(pvp);
  // أونلاين / وضع اللعب فقط: اخفِ «خروج للبناء» و«إعادة» — دول للاختبار من المحرّر بس
  // المايك يظهر فقط في الأونلاين (مش في وضع الاختبار المحلي من المحرّر)
  (function(){
    let online = false, voiceOn = false;
    try {
      const meta = JSON.parse(sessionStorage.getItem('hawa_play_meta') || 'null');
      if (meta && meta.mode === 'online') online = true;
      // voice من الميتا بس لو أونلاين — الافتراضي true للأونلاين، false للاختبار المحلي
      if (online) voiceOn = (meta && meta.voice != null) ? !!meta.voice : true;
    } catch (_) {}
    // HAWA_PLAY_ONLY بدون أونلاين = أوفلاين من اللونشر — برضو نخفي أزرار البناء
    const purePlay = !!window.HAWA_PLAY_ONLY;
    const top = document.getElementById('pTop');
    if (top) top.style.display = (online || purePlay) ? 'none' : '';
    const help = document.getElementById('pHelp');
    if (help && online) {
      help.innerHTML = '<kbd>W A S D</kbd>حركة<kbd>Space</kbd>قفز<kbd>Shift</kbd>جري<kbd>الماوس</kbd>كاميرا<kbd>F</kbd>تفاعل' + (voiceOn ? '<kbd>B</kbd>مايك' : '');
    }
    try {
      if (online && voiceOn) {
        VoiceChat.ensureBtn();
        const b = document.getElementById('pMic');
        if (b) { b.style.display = 'flex'; b.style.visibility = 'visible'; b.style.opacity = '1'; b.style.zIndex = '50'; }
      } else {
        // وضع الاختبار المحلي: لا مايك — أخفِ الزر وأوقف أي جلسة سابقة
        try { VoiceChat.off(); } catch (_) {}
        const b = document.getElementById('pMic');
        if (b) b.style.display = 'none';
      }
    } catch (e) { console.warn(e); }
  })();
  $('#pMsg').hidden = true; $('#pPrompt').hidden = true;
  grid.visible = false; gizmo.visible = false; GH.visible = false; selHelper();
  const rt = RT = {t: 0, score: 0, msg: '', msgT: 0, inst: [], dyn: [], trig: [], coins: [], plats: [], hooks: [], rs: [], hash: new Map(),
    stamp: 0, p: new T.Vector3(), v: new T.Vector3(), gnd: null, gr: false, yaw: Math.PI, pitch: .35, dist: 8, ang: 0, walk: 0, cd: 0, cur: null,
    byName: new Map(), hud: '', rig: null, pl: null, ups: [], bigs: [], sceneRoots: [], inter: [], shared: new Map(), locks: new Set(),
    hold: false, locked: false, animLock: false, cam: null, camS: null, fPrev: false, prompt: ''};
  const groups = {};
  for (const o of S.objs) {
    const m = MESH.get(o.id), sc = o.scripts.length > 0 || o.type === 'sobj';
    if (o.hidden) { m.visible = false; continue; }
    if (o.type === 'respawn' || o.type === 'online_spawn') { m.visible = false; if (o.type === 'respawn') rt.rs.push(o); continue; }
    if (o.type === 'light') continue;
    m.matrixAutoUpdate = true;
    if (o.type === 'coin') { rt.coins.push({o, m}); continue; }
    if (o.type === 'pad' || o.type === 'kill') { const b = aabb(m); b.o = o; b.kind = o.type; rt.trig.push(b); continue; }
    if (o.type === 'plat' || sc) {
      if (o.type === 'plat') rt.plats.push({o, m});
      if (o.solid && o.type !== 'ramp') { const big = o.type === 'sobj' && o.base; const b = big ? aabbBox(m) : aabb(m); b.mesh = m; b.dyn = 1; b.big = big; rt.dyn.push(b); }
      continue;
    }
    m.matrixAutoUpdate = false; (groups[o.type] = groups[o.type] || []).push({o, m}); m.visible = false;
    if (o.solid) { const b = aabb(m); if (o.type === 'ramp') { b.ramp = 1; b.m = m.matrix.clone(); b.inv = m.matrix.clone().invert(); } hadd(b); }
  }
  const col = new T.Color();
  for (const t in groups) {
    const L = groups[t], im = new T.InstancedMesh(G[DEF[t].g], INST, L.length);
    L.forEach((x, i) => { im.setMatrixAt(i, x.m.matrix); im.setColorAt(i, col.set(x.o.color)); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    scene.add(im); rt.inst.push(im);
  }
  rt.rig = makeRig(); scene.add(rt.rig.root);
  rt.pl = {position: rt.p, velocity: rt.v, get grounded() { return rt.gr; }, mesh: rt.rig.root};
  rt.cur = rt.rs[0] || null; respawnP();
  // أونلاين: ريسبون على سلو اللاعب + تشغيل الشبكة
  try {
    NetMP.initFromSession();
    if (NetMP.on) {
      const sp = S.objs.filter(o => o.type === 'online_spawn');
      const mine = sp.find(o => +((o.p && o.p.slot) || 0) === NetMP.slot) || sp[NetMP.slot - 1];
      if (mine) {
        rt.p.set(mine.pos[0], mine.pos[1] + .02, mine.pos[2]);
        rt.v.set(0, 0, 0);
      }
      say('🌐 أونلاين · سلوت ' + NetMP.slot + ' · ' + (NetMP.isHost ? 'مضيف' : 'ضيف'), 2500);
    }
  } catch (e) { console.error(e); }
  const game = {
    THREE: T, scene, camera: cam, renderer: R,
    get time() { return rt.t; }, get score() { return rt.score; }, addScore: n => rt.score += n, say, respawn: respawnP,
    key: c => !!K[c], random: Math.random, find: n => rt.byName.get(n) || null,
    // إحداثيات مثل المحرك الكبير — للسكربتات والتلقائي
    get coords() { return { x: +rt.p.x.toFixed(3), y: +rt.p.y.toFixed(3), z: +rt.p.z.toFixed(3) }; },
    getCoord(axis) { const c = {x: rt.p.x, y: rt.p.y, z: rt.p.z}; return axis ? c[axis] : c; },
    player: {
      get position() { return rt.p; }, get velocity() { return rt.v; }, get grounded() { return rt.gr; },
      get mesh() { return rt.rig.root; }, get yaw() { return rt.yaw; }, set yaw(v) { rt.yaw = v; },
      get pitch() { return RT && RT.pitch; }, set pitch(v) { if (RT) RT.pitch = v; },
      setSpeed(mul) { rt.speedMul = mul; },
      setColor(hex) { try { rt.rig.root.traverse(x => { if (x.isMesh && x.material && x.material.color) x.material.color.set(hex); }); } catch (_) {} },
      hideCape(v) { if (rt.rig.cape) rt.rig.cape.forEach(c => { c.visible = !v; }); },
      setLimb(name, rx, ry, rz) { const j = jointOf(rt.rig, jkey(name)); if (j) j.rotation.set(rx || 0, ry || 0, rz || 0); }
    },
    // HUD موحّد — أي سكربت (برمجة عادية أو كائن برمجي) يقدر يعرض واجهة
    setHud(html) {
      let el = document.getElementById('hawaScriptHud');
      if (!el) {
        el = document.createElement('div');
        el.id = 'hawaScriptHud';
        el.setAttribute('data-script-ui', '1');
        el.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:50;pointer-events:none;max-width:min(420px,90vw);font:13px/1.4 system-ui,sans-serif;color:#e8f0ff;';
        document.body.appendChild(el);
      }
      el.innerHTML = html == null ? '' : String(html);
      el.style.display = html ? 'block' : 'none';
    },
    voice: {
      set: o => VoiceChat.set(o),
      get: () => VoiceChat.get(),
      toggle: () => VoiceChat.toggle(),
      on: () => VoiceChat.start(),
      off: () => VoiceChat.off(),
      isOn: () => VoiceChat.isOn(),
      level: () => VoiceChat.level01()
    },
    clearHud() { const el = document.getElementById('hawaScriptHud'); if (el) { el.innerHTML = ''; el.style.display = 'none'; } },
    // تحكم الكاميرا والجرافيكس والسماء
    setCameraDist(d) { if (RT) RT.dist = clamp(+d || 5, 2, 25); },
    setCameraOffset(x, y, z) { if (RT) { RT.off = RT.off || new T.Vector3(); RT.off.set(x || 0, y || 0, z || 0); } },
    setFog(color, near, far) { scene.fog = new T.Fog(color || 0x87ceeb, near || 20, far || 180); },
    clearFog() { scene.fog = null; },
    setSky(color) { scene.background = new T.Color(color || 0x87ceeb); },
    setAmbient(intensity, color) { /* تُضاف إن وُجدت */ },
    setSun(intensity, color) { /* تُضاف إن وُجدت */ }
  };
  rt.game = game;
  for (const o of S.objs) {
    const m = MESH.get(o.id); if (o.type === 'respawn' || o.hidden) continue;
    rt.byName.set(o.name, {name: o.name, props: o.p, mesh: m, object: o, position: m.position, rotation: m.rotation, scale: m.scale,
      hide() { m.visible = false; }, show() { m.visible = true; }, hideBody() { if (m.userData.body) m.userData.body.visible = false; }, dist() { return m.position.distanceTo(rt.p); }});
  }
  const comp = (s, self) => {
    try {
      const h = new Function('self', 'game', s.code + '\n;return{onStart:typeof onStart=="function"?onStart:null,onUpdate:typeof onUpdate=="function"?onUpdate:null,onTouch:typeof onTouch=="function"?onTouch:null};')(self, game);
      h.self = self; h.name = s.name; rt.hooks.push(h);
    } catch (e) { fail(s.name, e); }
  };
  // 1) قسم البرمجة: الملفات المفعّلة تشتغل مع اللعبة كلها
  for (const s of S.scripts) if (s.enabled) { if (isBig(s.code)) runScene(rt, s); else comp(s, {name: 'scene', props: {}}); }
  // 2) الكائنات في المشهد
  for (const o of S.objs) {
    if (o.hidden || o.type === 'respawn') continue;
    if (o.type === 'sobj') {
      const d = defOf(o.def);
      if (d && isBig(d.code)) { runBig(rt, o, MESH.get(o.id), d.code); continue; }
      if (d) { const self = rt.byName.get(o.name); if (self) comp(d, self); }
    }
    const self = rt.byName.get(o.name);
    if (self) for (const id of o.scripts) { const s = S.scripts.find(x => x.id === id); if (s) comp(s, self); }
  }
  for (const h of rt.hooks) if (h.onStart) try { h.onStart(h.self, game); } catch (e) { fail(h.name, e); }
  S.dirty = 1;
}
function playStop() {
  const rt = RT; if (!rt) return;
  if (document.pointerLockElement) document.exitPointerLock();
  try { NetMP.stop(); } catch (e) {}
  try { VoiceChat.destroy(); } catch (e) {}
  cleanBig(rt);
  // مسح واجهات HUD اللي السكربتات عملتها (data-script-ui) عشان ما تفضلش بعد الخروج
  try {
    document.querySelectorAll('[data-script-ui]').forEach(el => { try { el.remove(); } catch (_) {} });
  } catch (_) {}
  rt.inst.forEach(i => { scene.remove(i); i.dispose(); }); scene.remove(rt.rig.root);
  RT = null; S.mode = 'build';
  for (const o of S.objs) { const m = MESH.get(o.id); m.matrixAutoUpdate = false; tf(o); look(o); }
  for (const o of S.objs) refreshPreview(o);
  grid.visible = true; $('#play').hidden = true; $('#app').hidden = false; attach(vp);
  setTool(S.tool); sel(null); camUpdate(); updModes(); refNames = null; syncMarks();
}
function togglePlay() { S.mode === 'play' ? playStop() : playStart(); }
$('#bTest').onclick = togglePlay;
const _pExit = $('#pExit'); if (_pExit) _pExit.onclick = playStop;
// زر الإعادة اتشال من شاشة اللعب — KeyR لسه بيشتغل من الكيبورد

function play(dt) {
  const rt = RT, p = rt.p, v = rt.v, r = PR, h = PH;
  rt.t += dt; rt.cd -= dt; rt.msgT -= dt;
  for (const x of rt.plats) { const a = x.o.p.axis | 0; x.m.position.set(...x.o.pos); x.m.position.setComponent(a, x.o.pos[a] + Math.sin(rt.t * x.o.p.speed) * x.o.p.amp); }
  for (let i = rt.ups.length - 1; i >= 0; i--) { let res; try { res = rt.ups[i](dt); } catch (e) { fail('script', e); res = false; } if (res === false) rt.ups.splice(i, 1); }
  for (const k of rt.hooks) if (k.onUpdate) try { k.onUpdate(k.self, rt.game, dt); } catch (e) { k.onUpdate = null; fail(k.name, e); }
  for (const bg of rt.bigs) { try { groundFollow(rt, bg, dt); } catch (e) { if (!bg.err) { bg.err = 1; console.error(e); } } }
  for (const b of rt.dyn) {
    b.mesh.updateMatrix();
    const n = b.big ? aabbBox(b.mesh) : aabb(b.mesh);
    const dx = n.cx - (b.cx ?? n.cx), dy = n.cy - (b.cy ?? n.cy), dz = n.cz - (b.cz ?? n.cz);
    Object.assign(b, n); b.dx = dx; b.dy = dy; b.dz = dz;
  }
  if (rt.gnd && rt.gnd.dyn) { p.x += rt.gnd.dx; p.y += rt.gnd.dy; p.z += rt.gnd.dz; }
  if (!rt.hold) {
    const inp = !rt.locked;
    const ix = inp ? (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) : 0;
    const iz = inp ? (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) : 0;
    const sy = Math.sin(rt.yaw), cy = Math.cos(rt.yaw);
    let dx = -sy * iz + cy * ix, dz = -cy * iz - sy * ix; const len = Math.hypot(dx, dz), sp = K.ShiftLeft ? 9 : 5.5;
    if (len > 0) { dx /= len; dz /= len; let d = Math.atan2(dx, dz) - rt.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); rt.ang += d * Math.min(1, dt * 14); }
    const kk = Math.min(1, dt * (rt.gr ? 18 : 6));
    v.x += (dx * sp - v.x) * kk; v.z += (dz * sp - v.z) * kk;
    rt.coy = rt.gr ? .1 : (rt.coy || 0) - dt;
    const sp1 = !!K.Space; if (sp1 && !rt.spPrev) rt.jbuf = .13; rt.spPrev = sp1; rt.jbuf = (rt.jbuf || 0) - dt;
    if (rt.jbuf > 0 && rt.coy > 0 && inp) { v.y = 10; rt.gr = false; rt.coy = 0; rt.jbuf = 0; rt.jumping = true; }
    if (!sp1 && rt.jumping && v.y > 4) v.y *= Math.pow(.0005, dt);
    if (v.y <= 0) rt.jumping = false;
    v.y = Math.max(-35, v.y - 28 * dt);
    const st = ++rt.stamp, L = [];
    for (let x = Math.floor((p.x - 1.5) / CELL); x <= Math.floor((p.x + 1.5) / CELL); x++) for (let z = Math.floor((p.z - 1.5) / CELL); z <= Math.floor((p.z + 1.5) / CELL); z++) {
      const a = rt.hash.get(x * 100003 + z); if (a) for (const b of a) if (b.q !== st) { b.q = st; L.push(b); }
    }
    for (const b of rt.dyn) L.push(b);
    rt.gr = false; rt.gnd = null; let py;
    const hit = ax => {
      for (const b of L) {
        if (b.ramp || p.x + r <= b.x0 || p.x - r >= b.x1 || p.z + r <= b.z0 || p.z - r >= b.z1 || p.y + h <= b.y0 || p.y >= b.y1) continue;
        if (ax === 1) { if (py >= b.y1 - .1 || p.y + h / 2 > (b.y0 + b.y1) / 2) { p.y = b.y1; if (v.y < 0) v.y = 0; rt.gr = true; rt.gnd = b; } else { p.y = b.y0 - h; if (v.y > 0) v.y = 0; } }
        else if (b.y1 - p.y <= .45) { p.y = b.y1; rt.gr = true; rt.gnd = b; }
        else if (ax === 0) { p.x = p.x < (b.x0 + b.x1) / 2 ? b.x0 - r : b.x1 + r; v.x = 0; }
        else { p.z = p.z < (b.z0 + b.z1) / 2 ? b.z0 - r : b.z1 + r; v.z = 0; }
      }
    };
    p.x += v.x * dt; hit(0); p.z += v.z * dt; hit(2); py = p.y; p.y += v.y * dt; hit(1);
    if (v.y <= .5) {
      const q = new T.Vector3(), w = new T.Vector3();
      for (const b of L) { if (!b.ramp) continue; q.copy(p).applyMatrix4(b.inv); if (Math.abs(q.x) <= .5 && Math.abs(q.z) <= .5) { w.set(q.x, q.z, q.z).applyMatrix4(b.m); if (p.y <= w.y + .35 && p.y >= w.y - 1.2) { p.y = w.y; v.y = 0; rt.gr = true; } } }
    }
  } else { v.set(0, 0, 0); }
  for (const b of rt.trig) {
    if (p.x + r <= b.x0 || p.x - r >= b.x1 || p.z + r <= b.z0 || p.z - r >= b.z1 || p.y + h <= b.y0 || p.y >= b.y1 + .2) continue;
    if (b.kind === 'kill') respawnP(); else if (rt.cd <= 0) { v.y = b.o.p.power; rt.cd = .3; rt.gr = false; }
  }
  for (const c of rt.coins) {
    if (!c.m.visible) continue; c.m.rotation.y += dt * 2.5;
    const ddx = c.m.position.x - p.x, ddy = c.m.position.y - (p.y + .9), ddz = c.m.position.z - p.z;
    if (ddx * ddx + ddy * ddy + ddz * ddz < 1.4) { c.m.visible = false; rt.score += c.o.p.value; say('🪙 +' + c.o.p.value, 900); }
  }
  for (const k of rt.hooks) if (k.onTouch && k.self.mesh) {
    const mm = k.self.mesh; mm.updateMatrix(); const b = aabb(mm);
    if (!(p.x + r <= b.x0 || p.x - r >= b.x1 || p.z + r <= b.z0 || p.z - r >= b.z1 || p.y + h <= b.y0 || p.y >= b.y1)) try { k.onTouch(k.self, rt.game, dt); } catch (e) { k.onTouch = null; fail(k.name, e); }
  }
  for (const o of rt.rs) { const ex = o.pos[0] - p.x, ez = o.pos[2] - p.z; if (ex * ex + ez * ez < 2 && Math.abs(o.pos[1] - p.y) < 2) rt.cur = o; }
  if (p.y < -40) respawnP();

  // الاختبار: التفاعل (F) + الرسوم
  const fd = !!K.KeyF, fEdge = fd && !rt.fPrev; rt.fPrev = fd;
  let prompt = '';
  for (const it of rt.inter) {
    const wp = new T.Vector3(); it.root.getWorldPosition(wp);
    if (wp.distanceTo(p) <= (it.cfg.radius || 3)) { prompt = it.cfg.label || ''; if (fEdge && it.cfg.onActivate) { try { it.cfg.onActivate(); } catch (e) { fail('interact', e); } break; } }
  }
  if (prompt !== rt.prompt) { rt.prompt = prompt; const pe = $('#pPrompt'); pe.hidden = !prompt; pe.textContent = prompt ? 'F · ' + prompt : ''; }

  const rig = rt.rig, hv = Math.hypot(v.x, v.z), moving = hv > .3, run = !!K.ShiftLeft && moving, sf = Math.min(1, hv / 5.5);
  if (moving) rt.walk += dt * (run ? 1.25 : 2.0) * hv * (rt.gr ? 1 : .4);
  rig.root.position.copy(p); rig.root.rotation.y = rt.ang;
  const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), idt = Math.max(dt, 1e-3);
  const turn = clamp(wr(rt.ang - (rt.pAng ?? rt.ang)) / idt, -12, 12); rt.pAng = rt.ang; rt.turnS = (rt.turnS || 0) + (turn - (rt.turnS || 0)) * Math.min(1, dt * 10);
  const pv = rt.pv || (rt.pv = new T.Vector3(v.x, v.y, v.z)), ax = (v.x - pv.x) / idt, az = (v.z - pv.z) / idt; pv.copy(v);
  rt.fa = (rt.fa || 0) + (ax * Math.sin(rt.ang) + az * Math.cos(rt.ang) - (rt.fa || 0)) * Math.min(1, dt * 8);
  rt.la = (rt.la || 0) + (ax * Math.cos(rt.ang) - az * Math.sin(rt.ang) - (rt.la || 0)) * Math.min(1, dt * 8);
  if (rt.animLock) rigNeutral(rig);
  else animRig(rig, dt, {moving, run, air: !rt.gr, ph: rt.walk, sf, hv, vy: v.y, turn: rt.turnS, az: rt.fa, fz: rt.fa, fx: rt.la, camRel: wr(rt.yaw + Math.PI - rt.ang), camPitch: rt.pitch, local: true}, rt.locks);
  try { NetMP.tick(dt); } catch (e) {}
  rig.root.scale.setScalar(rt.animLock ? RIDE_SC : PSC);

  // الكاميرا: الافتراضية، أو كاميرا السكربت (setCamera)
  const tx = p.x, ty = p.y + 1.75, tz = p.z, cp = Math.cos(rt.pitch);
  if (rt.cam) {
    const c = rt.cam, k = clamp(c.lerp != null ? c.lerp : .4, .05, 1);
    if (!rt.camS) rt.camS = {p: cam.position.clone(), l: new T.Vector3(tx, ty, tz)};
    rt.camS.p.lerp(new T.Vector3(c.x, c.y, c.z), k); rt.camS.l.lerp(new T.Vector3(c.lookX, c.lookY, c.lookZ), k);
    cam.position.copy(rt.camS.p); cam.lookAt(rt.camS.l);
    const fv = c.fov || 60; if (cam.fov !== fv) { cam.fov = fv; cam.updateProjectionMatrix(); }
  } else {
    if (rt.camS) { rt.camS = null; if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } }
    cam.position.set(tx + rt.dist * cp * Math.sin(rt.yaw), ty + rt.dist * Math.sin(rt.pitch), tz + rt.dist * cp * Math.cos(rt.yaw));
    cam.lookAt(tx, ty, tz);
  }
  if (rt.score !== rt.hudScore) { rt.hudScore = rt.score; $('#pCoins').textContent = '🪙 ' + rt.score; }
  const msgOn = rt.msgT > 0;
  if (msgOn !== rt.msgOn || (msgOn && rt.msgShown !== rt.msg)) { rt.msgOn = msgOn; rt.msgShown = rt.msg; const m = $('#pMsg'); m.hidden = !msgOn; m.textContent = msgOn ? rt.msg : ''; }
}

/* ---------- الحلقة الرئيسية ---------- */
let last = performance.now(), fc = 0, ft = last;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (S.mode === 'play') play(dt);
  else {
    // حركة WASD دائماً في وضع البناء (إصلاح: كان الحركة مقيدة بوضع الطيران أو RMB)
    if (K.KeyW || K.KeyA || K.KeyS || K.KeyD || K.ArrowUp || K.ArrowDown || K.ArrowLeft || K.ArrowRight || (K.Space || K.ShiftLeft || K.ShiftRight)) fly(dt);
    ghostUpdate();
    if (SELH) SELH.update();
    if ((++mkc & 7) === 0) syncMarks();
  }
  if (S.mode === 'play' || S.dirty) { if (S.mode === 'build') try { markUpd(); } catch(_){ } S.dirty = 0; try { ugizmo(); } catch(_){ } try { if (R && R.render) R.render(scene, cam); } catch(_){ } fc++; }
  updCoord();
  if (now - ft > 500) {
    const f = Math.round(fc * 1000 / (now - ft)); fc = 0; ft = now;
    if (S.mode === 'play') $('#pFps').textContent = f + ' FPS';
    else $('#stat').textContent = f + ' FPS · ' + R.info.render.calls + ' رسم · ' + S.objs.length + ' كائن';
  }
}

/* ---------- بدء ---------- */
function demo() {
  add('floor', [0, -.2, 0], {name: 'الأرضية', scl: [40, .4, 40], color: '#5d7a5d'});
  add('cube', [4, .5, 0]); add('cube', [5, 1, 0], {scl: [1, 2, 1]}); add('cube', [6, 1.5, 0], {scl: [1, 3, 1]});
  add('ramp', [-6, 1, -2], {rot: [0, 90, 0]}); add('wall', [0, 1.5, -12], {scl: [12, 3, .5]});
  add('coin', [0, 1, -5]); add('coin', [2, 1, -5]); add('coin', [4, 1, -5]);
  add('pad', [-4, .15, 5]); add('plat', [9, 1, -6], {p: {axis: 0, amp: 4, speed: 1}}); add('cyl', [-9, 1, 6]); add('sphere', [8, .5, 7]);
  add('respawn', [0, 0, 8], {name: 'نقطة البدء'});
}
window.HAWA = {S};

function boot() {
  loadPlayerCfg();
  $$('[data-ic]').forEach(e => e.innerHTML = ic(e.dataset.ic));
  attach(vp);
  let d = null;
  // 1) لعبة مُصدَّرة مدمجة / session / local
  if (typeof window.HAWA_EMBEDDED_GAME === 'object' && window.HAWA_EMBEDDED_GAME && Array.isArray(window.HAWA_EMBEDDED_GAME.objs)) {
    d = window.HAWA_EMBEDDED_GAME;
  } else {
    try {
      const ss = sessionStorage.getItem('hawa_game');
      if (ss) d = JSON.parse(ss);
    } catch (e) {}
    if (!d) try { d = JSON.parse(localStorage.getItem('hawa2')); } catch (e) {}
  }
  if (d && d.objs) {
    clearAll();
    S.scripts = (d.scripts || []).map(s => ({id: +s.id, name: s.name, code: s.code, enabled: s.enabled != null ? !!s.enabled : !!s.global}));
    S.sdefs = (d.sdefs || []).map(x => ({id: +x.id, name: x.name, code: x.code}));
    S.did = Math.max(1, ...(S.sdefs.map(x => x.id + 1).concat([1])));
    S.sid = Math.max(1, ...(S.scripts.map(x => x.id + 1).concat([1])));
    for (const r of d.objs) {
      const o = norm(r);
      if (o) {
        o.id = r.id != null ? +r.id : o.id;
        o.scripts = Array.isArray(r.scripts) ? r.scripts.map(Number) : [];
        o.def = r.def;
        o.name = r.name || o.name;
        o.p = {...(o.p || {}), ...(r.p || {})};
        reg(o);
      }
    }
    S.nid = Math.max(d.nid || 1, ...S.objs.map(o => o.id + 1), 1);
  }
  if (!S.objs.length && !(d && d.objs && d.objs.length) && !window.HAWA_PLAY_ONLY) demo();
  ensureLive(); refreshLive(); ensureCoordUI();
  cats(); setTool('select'); setSec('objects'); setGz('move'); hier(); pList(); sList(); inspect(); resize(); camUpdate(); updModes(); updOnRsBtn();
  requestAnimationFrame(frame);
  // وضع اللعب فقط: اخفِ البناء وابدأ الاختبار بالمحرك الكامل (نفس الشخصية والسكربتات)
  if (window.HAWA_PLAY_ONLY) {
    const bar = document.getElementById('bar');
    const app = document.getElementById('app');
    if (bar) bar.style.display = 'none';
    setTimeout(() => { try { playStart(); } catch (e) { console.error(e); alert('فشل بدء اللعب: ' + (e.message || e)); } }, 80);
  }
}
boot();
})();
