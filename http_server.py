# -*- coding: utf-8 -*-
"""Hawa Engine local static server — LAN + signaling for WebRTC rooms."""
from __future__ import print_function
import re
import atexit
import json
import os
import sys
import socket
import webbrowser
import threading
import time
import signal
import random
import string

try:
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
except ImportError:
    from SimpleHTTPServer import SimpleHTTPRequestHandler
    from SocketServer import ThreadingTCPServer as ThreadingHTTPServer

try:
    from urllib.parse import urlparse, parse_qs, unquote
except ImportError:
    from urlparse import urlparse, parse_qs, unquote

ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)
PORT_FILE = os.path.join(ROOT, ".hawa_port")
PID_FILE = os.path.join(ROOT, ".hawa_pid")
_server = None

# ---- LAN room signaling (in-memory, same Wi-Fi / LAN) ----
_rooms_lock = threading.Lock()
_rooms = {}  # code -> {name, host, players[{id,name,slot,host}], signals[{to,from,type,sdp,ts}], created}


def _rand_code(n=6):
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(alphabet[random.randrange(len(alphabet))] for _ in range(n))


def _cleanup_old_rooms():
    # v220: الرووم بتتمسح بعد ساعة من آخر نشاط (مش من وقت إنشائها) — الجيم الطويلة ماتتقفلش وهي شغالة
    now = time.time()
    with _rooms_lock:
        dead = [c for c, r in _rooms.items() if now - (r.get("lastSeen") or r.get("created") or now) > 3600]
        for c in dead:
            _rooms.pop(c, None)


def _promote_host(room):
    """v220: الهوست خرج أثناء الجيم → أقل سلوت باقي بيبقى هوست والرووم تفضل للباقيين."""
    players = room.get("players") or []
    if not players:
        return None
    nxt = min(players, key=lambda p: int(p.get("slot") or 99))
    for p in players:
        p["host"] = False
    nxt["host"] = True
    room["host"] = nxt["id"]
    room["hostSeq"] = int(room.get("hostSeq") or 0) + 1
    room["lastSeen"] = time.time()
    return nxt


def _json_response(handler, obj, status=200):
    body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    handler._hawa_sent = True  # الرد اتبعت: do_GET/do_POST ما يبعتوش رد تاني فوقه
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type")
    handler.end_headers()  # end_headers() يضيف Access-Control-Allow-Origin مرة واحدة
    handler.wfile.write(body)


def _read_json(handler):
    length = int(handler.headers.get("Content-Length") or 0)
    if length <= 0:
        return {}
    raw = handler.rfile.read(length)
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return {}



# ---- Project storage (تخزين المشروع تلقائي: مكان ثابت لكل مستخدم، مستقل عن البورت والمتصفح ونسخة المحرك) ----
# الافتراضي: <مجلد المستخدم>/HawaEngineData/project — مكان ثابت برّه مجلد المحرك،
# فتحديث الزيب أو استخراج نسخة جديدة مابيمسحش المشروع ولا بيغيّر مكانه.
# (تقدر تغيّره بمتغير البيئة HAWA_DATA)
LEGACY_PROJECT_DIR = os.path.join(ROOT, "hawa_data", "project")


def _default_data_dir():
    try:
        home = os.path.expanduser("~")
        if home and home != "~":
            return os.path.join(home, "HawaEngineData")
    except Exception:
        pass
    return os.path.join(ROOT, "hawa_data")


DATA_DIR = os.path.abspath(os.environ.get("HAWA_DATA") or _default_data_dir())
PROJECT_DIR = os.path.join(DATA_DIR, "project")


def _migrate_legacy_project():
    """مرة واحدة: لو المشروع القديم فاضل جوه مجلد المحرك والمكان الجديد فاضي، ننقله عليه (من غير ما نمسح القديم)."""
    try:
        old_file = os.path.join(LEGACY_PROJECT_DIR, "hawa-project.json")
        new_file = os.path.join(PROJECT_DIR, "hawa-project.json")
        if os.path.isfile(old_file) and not os.path.isfile(new_file):
            import shutil
            os.makedirs(PROJECT_DIR, exist_ok=True)
            shutil.copytree(LEGACY_PROJECT_DIR, PROJECT_DIR, dirs_exist_ok=True)
            print("  Migrated project from engine folder -> %s" % PROJECT_DIR)
    except Exception as e:
        print("  Legacy project migration skipped: %s" % e)
MAX_WRITE = 512 * 1024 * 1024


def _ensure_project_dir():
    try:
        if not os.path.isdir(PROJECT_DIR):
            os.makedirs(PROJECT_DIR)
        return True
    except Exception:
        return False


def _safe_project_path(rel):
    """يرجّع مسار مطلق جوه PROJECT_DIR بس، أو None لو المسار بيهرب (.. أو مطلق)."""
    rel = (rel or "").replace("\\", "/").strip("/")
    parts = [p for p in rel.split("/") if p not in ("", ".")]
    if any(p == ".." or ":" in p for p in parts):
        return None
    full = os.path.abspath(os.path.join(PROJECT_DIR, *parts))
    root = os.path.abspath(PROJECT_DIR)
    if full != root and not full.startswith(root + os.sep):
        return None
    return full


def _read_raw(handler):
    length = int(handler.headers.get("Content-Length") or 0)
    if length <= 0:
        return b""
    if length > MAX_WRITE:
        return None
    return handler.rfile.read(length)


def _bytes_response(handler, data, status=200, ctype="application/octet-stream"):
    handler.send_response(status)
    handler.send_header("Content-Type", ctype)
    handler.send_header("Content-Length", str(len(data)))
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(data)


def _handle_fs_api(handler, method, path):
    qs = parse_qs(urlparse(handler.path).query)
    rel = (qs.get("path") or [""])[0]

    if method == "GET" and path == "/api/fs/ping":
        ok = _ensure_project_dir()
        has = os.path.isfile(os.path.join(PROJECT_DIR, "hawa-project.json"))
        return _json_response(handler, {"ok": ok, "dir": PROJECT_DIR, "exists": has})

    full = _safe_project_path(rel)
    if full is None:
        return _json_response(handler, {"ok": False, "error": "bad path"}, 400)
    if not _ensure_project_dir():
        return _json_response(handler, {"ok": False, "error": "cannot create data dir"}, 500)

    if method == "GET" and path == "/api/fs/list":
        if not os.path.isdir(full):
            return _json_response(handler, {"ok": False, "error": "not found"}, 404)
        items = []
        try:
            for name in sorted(os.listdir(full)):
                fp = os.path.join(full, name)
                isdir = os.path.isdir(fp)
                items.append({"name": name, "kind": "directory" if isdir else "file",
                              "size": 0 if isdir else os.path.getsize(fp)})
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)
        return _json_response(handler, {"ok": True, "items": items})

    if method == "GET" and path == "/api/fs/read":
        if not os.path.isfile(full):
            return _json_response(handler, {"ok": False, "error": "not found"}, 404)
        try:
            with open(full, "rb") as f:
                data = f.read()
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)
        return _bytes_response(handler, data)

    if method == "POST" and path == "/api/fs/mkdir":
        try:
            if not os.path.isdir(full):
                os.makedirs(full)
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)
        return _json_response(handler, {"ok": True})

    if method == "POST" and path == "/api/fs/write":
        data = _read_raw(handler)
        if data is None:
            return _json_response(handler, {"ok": False, "error": "too large"}, 413)
        if full == os.path.abspath(PROJECT_DIR):
            return _json_response(handler, {"ok": False, "error": "bad path"}, 400)
        try:
            parent = os.path.dirname(full)
            if not os.path.isdir(parent):
                os.makedirs(parent)
            tmp = full + ".tmp"
            with open(tmp, "wb") as f:
                f.write(data)
            if os.path.exists(full):
                os.remove(full)
            os.rename(tmp, full)
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)
        return _json_response(handler, {"ok": True, "size": len(data)})

    if method == "POST" and path == "/api/fs/wipe":
        try:
            import shutil
            shutil.rmtree(PROJECT_DIR, ignore_errors=True)
            _ensure_project_dir()
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)
        return _json_response(handler, {"ok": True})

    if method == "POST" and path == "/api/fs/rmdir":
        # يمسح مجلد كامل (زي مجلد مشروع فيديو) — مش بيمسح مجلد المشروع الرئيسي نفسه
        if full == os.path.abspath(PROJECT_DIR):
            return _json_response(handler, {"ok": False, "error": "bad path"}, 400)
        try:
            import shutil
            if os.path.isdir(full):
                shutil.rmtree(full)
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)
        return _json_response(handler, {"ok": True})

    if method == "POST" and path == "/api/fs/delete":
        try:
            if os.path.isfile(full):
                os.remove(full)
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)
        return _json_response(handler, {"ok": True})

    # فتح مجلد التخزين في مستكشف الملفات (ويندوز / ماك / لينكس)
    if method == "POST" and path == "/api/fs/open":
        try:
            import subprocess
            import sys
            target = full if os.path.isdir(full) else os.path.dirname(full)
            if not target or not os.path.isdir(target):
                target = PROJECT_DIR
            _ensure_project_dir()
            if sys.platform.startswith("win"):
                os.startfile(target)  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", target], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                subprocess.Popen(["xdg-open", target], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return _json_response(handler, {"ok": True, "dir": target})
        except Exception as e:
            return _json_response(handler, {"ok": False, "error": str(e)}, 500)

    return None


# ---- Hawa VBC (LAN فقط عبر HTTP — من غير PeerJS ولا إنترنت) ----
# الكمبيوتر يسجّل جلسة باسم المشروع ويعمل poll بسرعة، والموبايل يبعت الاتجاه والضغطات.
_vr_lock = threading.Lock()
_vr = {}  # code -> session dict
VR_HOST_TTL = 90.0   # لو الكمبيوتر ما عملش poll لمدة كده الجلسة تتقفل (زودناها عشان تهدئة الخلفية في المتصفح)
_vr_layout_mem = {}  # اسم المشروع -> آخر تخطيط + إعدادات (يرجع تلقائي لما الجلسة تتعاد)


def _vr_clean_props(d):
    """خصائص زر (من البارامترات أو من الكود وقت التشغيل): نص، صورة، ألوان، مكان، مقاس"""
    out = {}
    if not isinstance(d, dict):
        return out
    for k in list(d.keys())[:256]:
        v = d.get(k)
        if not isinstance(v, dict):
            continue
        p = {}
        if "label" in v: p["label"] = str(v.get("label") or "")[:40]
        if "image" in v:
            img = str(v.get("image") or "")
            if img.startswith("data:image/") or img == "":
                p["image"] = img[:400000]
        for ck in ("bg", "fg"):
            if ck in v: p[ck] = re.sub(r"[^#a-zA-Z0-9(),.%\s-]", "", str(v.get(ck) or ""))[:40]
        for nk in ("x", "y", "w", "h"):
            if nk in v:
                try: p[nk] = max(0.0, min(100.0, float(v.get(nk))))
                except (TypeError, ValueError): pass
        out[str(k)[:40]] = p
    return out


def _vr_clean_settings(d):
    d = d if isinstance(d, dict) else {}

    def num(k, lo, hi, dflt):
        try:
            v = float(d.get(k, dflt))
        except (TypeError, ValueError):
            v = dflt
        return max(lo, min(hi, v))
    return {
        "sens": num("sens", 0.2, 2.0, 1.0),
        "deadzone": num("deadzone", 0.0, 0.3, 0.08),
        "smoothing": num("smoothing", 0.0, 0.9, 0.35),
        "haptics": bool(d.get("haptics", True)),
        "keepAwake": bool(d.get("keepAwake", True)),
        "gyroForce": bool(d.get("gyroForce", False)),
        "screenOrient": "landscape" if d.get("screenOrient") == "landscape" else "portrait",
        "gyroFrame": "landscape" if d.get("gyroFrame") == "landscape" else "portrait",
    }
VR_PHONE_TTL = 8.0   # كان 3ث — ضيق وقت التتبع/الشبكة البطيئة
VR_BTN_CAP = 300
VR_HAND_BUF_CAP = 64          # عينات اليد اللي بنحتفظ بيها للكمبيوتر (ring buffer)
VR_HAND_BATCH_MAX = 16        # أقصى عدد عينات في طلب واحد من الموبايل


def _vr_cleanup(now):
    for c in list(_vr.keys()):
        if now - _vr[c]["hostSeen"] > VR_HOST_TTL:
            del _vr[c]


def _vr_phone_alive(sess, now):
    return bool(sess.get("phoneId")) and (now - sess.get("phoneSeen", 0)) < VR_PHONE_TTL


def _vr_get(code):
    return _vr.get((code or "").strip().upper())


def _vr_clean_items(items):
    out = []
    if not isinstance(items, list):
        return out
    for it in items[:256]:
        if not isinstance(it, dict) or it.get("id") is None:
            continue
        kind = str(it.get("type") or "button").lower()
        if kind not in ("button", "joystick", "slider"):
            kind = "button"
        out.append({
            "id": str(it.get("id"))[:40],
            "label": str(it.get("label") or "")[:40],
            "x": float(it.get("x") or 50),
            "y": float(it.get("y") or 50),
            "w": float(it.get("w") or 64),
            "h": float(it.get("h") or 64),
            "temp": bool(it.get("temp")),
            "image": str(it.get("image") or "")[:400000] if str(it.get("image") or "").startswith("data:image/") else "",
            "bg": re.sub(r"[^#a-zA-Z0-9(),.%\s-]", "", str(it.get("bg") or ""))[:40],
            "fg": re.sub(r"[^#a-zA-Z0-9(),.%\s-]", "", str(it.get("fg") or ""))[:40],
            "shape": re.sub(r"[^a-z0-9]", "", str(it.get("shape") or "rect").lower())[:24] or "rect",
            "points": re.sub(r"[^0-9.,;\-]", "", str(it.get("points") or ""))[:400],
            "type": kind,
            "dir": "v" if it.get("dir") == "v" else "h",
        })
    return out


def _vr_clean_hands(raw):
    """نقاط اليد: [{s:'R'|'L', p:[x0,y0,z0,...,x20,y20,z20]}] — بنقبل إيدين بالكتير، وكل إحداثي رقم عادي."""
    out = []
    if not isinstance(raw, list):
        return out
    for h in raw[:2]:
        if not isinstance(h, dict):
            continue
        pts = h.get("p")
        if not isinstance(pts, list) or len(pts) != 63:
            continue
        try:
            vals = [round(float(v), 4) for v in pts]
        except (TypeError, ValueError):
            continue
        side = "L" if str(h.get("s", "R")).upper().startswith("L") else "R"
        out.append({"s": side, "p": vals})
    return out


def _vr_clean_sample_t(v):
    """وقت التقاط الفريم من الموبايل (ثواني، توقيت الموبايل نفسه). None لو مش مفهوم."""
    try:
        t = float(v)
    except (TypeError, ValueError):
        return None
    if t != t or abs(t) > 1e9:      # NaN أو قيمة مش منطقية
        return None
    return t


def _handle_vr_api(handler, method, path):
    now = time.time()
    data = _read_json(handler) if method == "POST" else {}
    q = parse_qs(urlparse(handler.path).query)

    def qv(name):
        v = q.get(name)
        return v[0] if v else ""

    with _vr_lock:
        _vr_cleanup(now)

        # الكمبيوتر: تسجيل جلسة
        if method == "POST" and path == "/api/vr/create":
            name = str(data.get("name") or "مشروع").strip()[:40] or "مشروع"
            want = str(data.get("code") or "").strip().upper()
            if want and want in _vr:
                _vr[want]["hostSeen"] = now
                return _json_response(handler, {"ok": True, "code": want, "name": _vr[want]["name"], "reused": True})
            code = want if (len(want) == 6 and want.isalnum()) else _rand_code(6)
            while code in _vr:
                code = _rand_code(6)
            _vr[code] = {
                "name": name, "hostSeen": now, "phoneId": None, "phoneSeen": 0,
                "q": None, "qSeq": 0, "btns": [], "btnSeq": 0,
                "layout": [], "layoutSeq": 1, "gyro": False, "settings": _vr_clean_settings({}),
                "vib": {"seq": 0, "pattern": []}, "vis": [], "props": {},
                "hand": False, "hands": [], "handSeq": 0,
                "hbuf": [], "hseq": 0,
            }
            mem = _vr_layout_mem.get(name)
            if isinstance(mem, dict):
                _vr[code]["layout"] = list(mem.get("items", []))
                _vr[code]["gyro"] = bool(mem.get("gyro"))
                _vr[code]["hand"] = bool(mem.get("hand"))
                _vr[code]["settings"] = mem.get("settings") or _vr_clean_settings({})
            elif isinstance(mem, list):
                _vr[code]["layout"] = list(mem)
            return _json_response(handler, {"ok": True, "code": code, "name": name})

        # الكمبيوتر: قائمة الجلسات (يظهر فيها اسم المشروع)
        if method == "GET" and path == "/api/vr/list":
            out = []
            for c, sess in _vr.items():
                out.append({"code": c, "name": sess["name"],
                            "phone": _vr_phone_alive(sess, now)})
            out.sort(key=lambda x: x["name"])
            return _json_response(handler, {"ok": True, "sessions": out})

        # الموبايل: الانضمام لجلسة
        if method == "POST" and path == "/api/vr/join":
            sess = _vr_get(data.get("code"))
            if not sess:
                return _json_response(handler, {"ok": False, "error": "المشروع مش مفتوح دلوقتي"}, 404)
            pid = str(data.get("phoneId") or "")[:40]
            if not pid:
                return _json_response(handler, {"ok": False, "error": "phoneId مطلوب"}, 400)
            if _vr_phone_alive(sess, now) and sess["phoneId"] != pid:
                return _json_response(handler, {"ok": False, "error": "فيه موبايل متصل بالفعل"}, 409)
            sess["phoneId"] = pid
            sess["phoneSeen"] = now
            return _json_response(handler, {"ok": True, "name": sess["name"],
                                            "layout": sess["layout"], "layoutSeq": sess["layoutSeq"],
                                            "gyro": sess.get("gyro", False), "settings": sess.get("settings") or _vr_clean_settings({}),
                                            "vib": sess.get("vib", {"seq": 0, "pattern": []}), "vis": sess.get("vis", []),
                                            "props": sess.get("props", {}), "hand": sess.get("hand", False)})

        # الموبايل: الاتجاه (يتكرر ~30 مرة في الثانية)
        if method == "POST" and path == "/api/vr/orient":
            sess = _vr_get(data.get("code"))
            if not sess or sess["phoneId"] != str(data.get("phoneId") or ""):
                return _json_response(handler, {"ok": False, "error": "مش متصل"}, 404)
            qq = data.get("q")
            if isinstance(qq, list) and len(qq) == 4:
                try:
                    sess["q"] = [float(v) for v in qq]
                    sess["qSeq"] += 1
                except (TypeError, ValueError):
                    pass
            sess["phoneSeen"] = now
            return _json_response(handler, {"ok": True})

        # الموبايل: نقاط اليد من الكاميرا (21 نقطة لكل إيد، ~30 مرة في الثانية)
        if method == "POST" and path == "/api/vr/hand":
            sess = _vr_get(data.get("code"))
            if not sess or sess["phoneId"] != str(data.get("phoneId") or ""):
                return _json_response(handler, {"ok": False, "error": "مش متصل"}, 404)
            samples = data.get("samples")
            if not isinstance(samples, list):
                # توافق مع موبايل قديم: عينة واحدة من غير وقت
                samples = [{"t": None, "hands": data.get("hands")}]
            for smp in samples[-VR_HAND_BATCH_MAX:]:
                if not isinstance(smp, dict):
                    continue
                hands = _vr_clean_hands(smp.get("hands"))
                sess["hseq"] = sess.get("hseq", 0) + 1
                ar = smp.get("ar")
                ar = float(ar) if isinstance(ar, (int, float)) and 0.1 < float(ar) < 10 else None
                sess["hbuf"].append({"seq": sess["hseq"], "t": _vr_clean_sample_t(smp.get("t")), "ar": ar, "hands": hands})
                sess["hands"] = hands
                sess["handSeq"] += 1
            if len(sess["hbuf"]) > VR_HAND_BUF_CAP:
                del sess["hbuf"][:-VR_HAND_BUF_CAP]
            sess["phoneSeen"] = now
            return _json_response(handler, {"ok": True})

        # الموبايل: ضغطة زر
        if method == "POST" and path == "/api/vr/btn":
            sess = _vr_get(data.get("code"))
            if not sess or sess["phoneId"] != str(data.get("phoneId") or ""):
                return _json_response(handler, {"ok": False, "error": "مش متصل"}, 404)
            sess["btnSeq"] += 1
            ev = {"seq": sess["btnSeq"], "id": str(data.get("id"))[:40], "down": bool(data.get("down"))}
            ax = data.get("axis")
            if isinstance(ax, list) and len(ax) == 2:
                try:
                    ev["axis"] = [max(-1.0, min(1.0, float(ax[0]))), max(-1.0, min(1.0, float(ax[1])))]
                    ev["down"] = abs(ev["axis"][0]) > 0.01 or abs(ev["axis"][1]) > 0.01
                except (TypeError, ValueError):
                    pass
            if data.get("value") is not None:
                try:
                    ev["value"] = max(0.0, min(1.0, float(data.get("value"))))
                    ev["down"] = ev["value"] > 0.01
                except (TypeError, ValueError):
                    pass
            sess["btns"].append(ev)
            if len(sess["btns"]) > VR_BTN_CAP:
                del sess["btns"][:len(sess["btns"]) - VR_BTN_CAP]
            sess["phoneSeen"] = now
            return _json_response(handler, {"ok": True})

        # الموبايل: الخروج
        if method == "POST" and path == "/api/vr/leave":
            sess = _vr_get(data.get("code"))
            if sess and sess["phoneId"] == str(data.get("phoneId") or ""):
                sess["phoneId"] = None
                sess["phoneSeen"] = 0
            return _json_response(handler, {"ok": True})

        # الموبايل: نبض + قراءة التخطيط والحالة
        if method == "GET" and path == "/api/vr/phone":
            sess = _vr_get(qv("code"))
            if not sess:
                return _json_response(handler, {"ok": False, "hostAlive": False, "error": "مش موجود"}, 404)
            if sess["phoneId"] == qv("phoneId"):
                sess["phoneSeen"] = now
            return _json_response(handler, {
                "ok": True, "hostAlive": True,
                "layout": sess["layout"], "layoutSeq": sess["layoutSeq"],
                "gyro": sess.get("gyro", False), "settings": sess.get("settings") or _vr_clean_settings({}),
                "vib": sess.get("vib", {"seq": 0, "pattern": []}), "vis": sess.get("vis", []),
                "props": sess.get("props", {}), "hand": sess.get("hand", False),
            })

        # الكمبيوتر: poll سريع — يرجع الاتجاه وضغطات جديدة (since = آخر seq اتقرى)
        if method == "GET" and path == "/api/vr/host":
            sess = _vr_get(qv("code"))
            if not sess:
                return _json_response(handler, {"ok": False, "error": "الجلسة مقفولة"}, 404)
            sess["hostSeen"] = now
            try:
                since = int(qv("since") or 0)
            except ValueError:
                since = 0
            evs = [e for e in sess["btns"] if e["seq"] > since]
            alive = _vr_phone_alive(sess, now)
            try:
                hsince = int(qv("hSince") or 0)
            except ValueError:
                hsince = 0
            hs = [h for h in sess.get("hbuf", []) if h["seq"] > hsince] if alive else []
            return _json_response(handler, {
                "ok": True, "phone": alive,
                "q": sess["q"], "qSeq": sess["qSeq"],
                "btns": evs, "btnSeq": sess["btnSeq"],
                "hands": sess.get("hands", []) if alive else [], "handSeq": sess.get("handSeq", 0),
                "hs": hs, "hseq": sess.get("hseq", 0),
            })

        # الكمبيوتر: تخطيط الأزرار
        if method == "POST" and path == "/api/vr/layout":
            sess = _vr_get(data.get("code"))
            if not sess:
                return _json_response(handler, {"ok": False, "error": "الجلسة مقفولة"}, 404)
            newName = str(data.get("name") or "").strip()[:40]
            if newName:
                sess["name"] = newName
            sess["layout"] = _vr_clean_items(data.get("items"))
            sess["gyro"] = bool(data.get("gyro"))
            sess["hand"] = bool(data.get("hand"))
            sess["settings"] = _vr_clean_settings(data.get("settings"))
            sess["layoutSeq"] += 1
            sess["hostSeen"] = now
            _vr_layout_mem[sess["name"]] = {"items": list(sess["layout"]), "gyro": sess["gyro"], "hand": sess["hand"], "settings": sess["settings"]}
            return _json_response(handler, {"ok": True, "layoutSeq": sess["layoutSeq"]})

        # الكمبيوتر: اهتزاز من الكود (نمط أرقام بالمللي ثانية، أو رقم واحد)
        if method == "POST" and path == "/api/vr/vibrate":
            sess = _vr_get(data.get("code"))
            if not sess:
                return _json_response(handler, {"ok": False, "error": "الجلسة مقفولة"}, 404)
            pat = data.get("pattern")
            if not isinstance(pat, list):
                pat = [pat]
            clean = []
            for v in pat[:20]:
                try:
                    clean.append(max(0, min(3000, int(float(v)))))
                except (TypeError, ValueError):
                    pass
            sess["vib"] = {"seq": int(sess.get("vib", {}).get("seq", 0)) + 1, "pattern": clean}
            sess["hostSeen"] = now
            return _json_response(handler, {"ok": True})

        # الكمبيوتر: خصائص الأزرار (نص/صورة/ألوان/مكان) — بتتطبق فوق التخطيط
        if method == "POST" and path == "/api/vr/props":
            sess = _vr_get(data.get("code"))
            if not sess:
                return _json_response(handler, {"ok": False, "error": "الجلسة مقفولة"}, 404)
            sess["props"] = _vr_clean_props(data.get("props"))
            sess["hostSeen"] = now
            return _json_response(handler, {"ok": True})

        # الكمبيوتر: الأزرار المؤقتة اللي ظاهرة دلوقتي (ids)
        if method == "POST" and path == "/api/vr/vis":
            sess = _vr_get(data.get("code"))
            if not sess:
                return _json_response(handler, {"ok": False, "error": "الجلسة مقفولة"}, 404)
            ids = data.get("ids") if isinstance(data.get("ids"), list) else []
            sess["vis"] = [str(x)[:40] for x in ids[:64]]
            sess["hostSeen"] = now
            return _json_response(handler, {"ok": True})

        # الكمبيوتر: إغلاق الجلسة
        if method == "POST" and path == "/api/vr/close":
            _vr.pop((data.get("code") or "").strip().upper(), None)
            return _json_response(handler, {"ok": True})

    return _json_response(handler, {"ok": False, "error": "not found"}, 404)


def _handle_api(handler, method, path):
    _cleanup_old_rooms()
    if path.startswith("/api/vr/"):
        # keep-alive لـ VBC فقط: الـ poll السريع بيفتح اتصال جديد كل مرة من غير كده.
        # كل ردود الـ VBC فيها Content-Length، فالاتصال بيفضل مفتوح بأمان.
        # الطلب اللي بعت Connection: close بيتقفل زي الأول. أي خطأ (send_error) بيقفل الاتصال لوحده.
        if (handler.headers.get("Connection") or "").strip().lower() != "close":
            handler.protocol_version = "HTTP/1.1"
            handler.close_connection = False
        return _handle_vr_api(handler, method, path)
    if path.startswith("/api/fs/"):
        return _handle_fs_api(handler, method, path)
    # POST /api/lan/create
    if method == "POST" and path == "/api/lan/create":
        data = _read_json(handler)
        name = (data.get("name") or "غرفة").strip()[:40] or "غرفة"
        host_name = (data.get("hostName") or "مضيف").strip()[:20] or "مضيف"
        host_id = (data.get("peerId") or ("h-" + _rand_code(8)))
        code = _rand_code(6)
        with _rooms_lock:
            while code in _rooms:
                code = _rand_code(6)
            try:
                max_p = int(data.get("max") or 4)
            except Exception:
                max_p = 4
            max_p = max(2, min(16, max_p))
            try:
                min_p = int(data.get("min") or max_p)
            except Exception:
                min_p = max_p
            min_p = max(2, min(max_p, min_p))
            game_name = (data.get("gameName") or "").strip()[:60]
            _rooms[code] = {
                "name": name,
                "host": host_id,
                "players": [{"id": host_id, "name": host_name, "slot": 1, "host": True}],
                "signals": [],
                "created": time.time(),
                "lastSeen": time.time(),
                "started": False,
                "max": max_p,
                "min": min_p,
                "gameName": game_name,
            }
        return _json_response(handler, {"ok": True, "code": code, "peerId": host_id, "roomName": name, "max": max_p, "min": min_p})

    # POST /api/lan/rehost — إعادة فتح رووم بنفس الكود (بعد الانتقال لصفحة اللعب)
    if method == "POST" and path == "/api/lan/rehost":
        data = _read_json(handler)
        code = (data.get("code") or "").strip().upper()
        host_name = (data.get("hostName") or "مضيف").strip()[:20] or "مضيف"
        peer_id = data.get("peerId") or ("h-" + _rand_code(8))
        with _rooms_lock:
            room = _rooms.get(code)
            if not room:
                _rooms[code] = {
                    "name": data.get("name") or "play",
                    "host": peer_id,
                    "players": [{"id": peer_id, "name": host_name, "slot": 1, "host": True}],
                    "signals": [],
                    "created": time.time(),
                    "started": True,
                }
            else:
                room["host"] = peer_id
                room["started"] = True
                # أبقِ اللاعبين، حدّث المضيف
                found = False
                for pl in room["players"]:
                    if pl.get("host") or pl.get("slot") == 1:
                        pl["id"] = peer_id
                        pl["name"] = host_name
                        pl["host"] = True
                        found = True
                        break
                if not found:
                    room["players"].insert(0, {"id": peer_id, "name": host_name, "slot": 1, "host": True})
                room["signals"] = []  # ابدأ إشارة جديدة
            players = list(_rooms[code]["players"])
        return _json_response(handler, {"ok": True, "code": code, "peerId": peer_id, "players": players})

    # POST /api/lan/join
    if method == "POST" and path == "/api/lan/join":
        data = _read_json(handler)
        code = (data.get("code") or "").strip().upper()
        player_name = (data.get("name") or "لاعب").strip()[:20] or "لاعب"
        peer_id = (data.get("peerId") or ("g-" + _rand_code(8)))
        with _rooms_lock:
            room = _rooms.get(code)
            if not room:
                return _json_response(handler, {"ok": False, "error": "الكود غلط أو الرووم اتقفلت"}, 404)
            # v210: مطابقة بالـ peerId فقط — ممنوع دمج لاعبين بنفس الاسم الافتراضي «لاعب»
            # (الدمج بالاسم كان يسرق سلوت لاعب قديم ويسبب طرد فوري للضيف الجديد)
            existing = None
            for pl in room["players"]:
                if pl["id"] == peer_id:
                    existing = pl
                    break
            if existing:
                existing["id"] = peer_id
                existing["name"] = player_name
                slot = existing["slot"]
            else:
                used = set(p["slot"] for p in room["players"])
                slot = None
                cap = int(room.get("max") or 4)
                if cap < 2: cap = 2
                if cap > 16: cap = 16
                for i in range(1, cap + 1):
                    if i not in used:
                        slot = i
                        break
                if not slot:
                    return _json_response(handler, {"ok": False, "error": "الرووم ممتلئة (%d لاعبين)" % cap}, 400)
                room["players"].append({"id": peer_id, "name": player_name, "slot": slot, "host": False})
            players = list(room["players"])
            room_name = room["name"]
            host_id = room["host"]
        return _json_response(handler, {
            "ok": True, "code": code, "peerId": peer_id, "slot": slot,
            "players": players, "roomName": room_name, "hostId": host_id
        })

    # GET /api/lan/rooms — قائمة الرومات على هذا الجهاز (للاكتشاف عبر الشبكة)
    if method == "GET" and path == "/api/lan/rooms":
        now = time.time()
        list_out = []
        with _rooms_lock:
            for code, r in list(_rooms.items()):
                if r.get("started"):
                    continue
                # حدّث lastSeen لو فيه إشارات حديثة
                last = r.get("lastSeen") or r.get("created") or now
                if now - last > 90:
                    continue
                list_out.append({
                    "code": code,
                    "name": r.get("name") or "رووم",
                    "gameName": r.get("gameName") or "",
                    "current": len(r.get("players") or []),
                    "max": r.get("max") or 4,
                    "min": r.get("min") or r.get("max") or 4,
                    "full": len(r.get("players") or []) >= (r.get("max") or 4),
                    "created": r.get("created") or now,
                })
        list_out.sort(key=lambda x: x.get("created") or 0, reverse=True)
        return _json_response(handler, {"ok": True, "rooms": list_out, "serverTime": now})

    # GET /api/lan/room/CODE
    if method == "GET" and path.startswith("/api/lan/room/"):
        code = path[len("/api/lan/room/"):].strip().upper().split("?")[0]
        with _rooms_lock:
            room = _rooms.get(code)
            if not room:
                return _json_response(handler, {"ok": False, "error": "مش موجود"}, 404)
            return _json_response(handler, {
                "ok": True, "code": code, "name": room["name"], "host": room["host"],
                "players": list(room["players"]), "started": room.get("started", False)
            })

    # POST /api/lan/leave
    if method == "POST" and path == "/api/lan/leave":
        data = _read_json(handler)
        code = (data.get("code") or "").strip().upper()
        peer_id = data.get("peerId") or ""
        with _rooms_lock:
            room = _rooms.get(code)
            if room:
                was_host = bool(peer_id) and peer_id == room.get("host")
                room["players"] = [p for p in room["players"] if p["id"] != peer_id]
                room["lastSeen"] = time.time()
                if not room["players"] or (was_host and not room.get("started")):
                    # الرووم فاضية، أو الهوست خرج قبل البداية → الرووم تتقفل زي الأول
                    _rooms.pop(code, None)
                elif was_host:
                    # v220: الهوست خرج أثناء الجيم → الرووم تفضل والباقيين معاهم، وأقل سلوت يبقى هوست
                    _promote_host(room)
        return _json_response(handler, {"ok": True})

    # POST /api/lan/kick — طرد لاعب (يظهر في الـ poll للضيف)
    if method == "POST" and path == "/api/lan/kick":
        data = _read_json(handler)
        code = (data.get("code") or "").strip().upper()
        peer_id = data.get("peerId") or ""
        slot = data.get("slot")
        with _rooms_lock:
            room = _rooms.get(code)
            if room:
                room.setdefault("kicked", {})
                if peer_id:
                    room["kicked"][peer_id] = {"ts": time.time(), "slot": slot, "reason": "تم طردك من الرووم"}
                room["players"] = [p for p in room["players"] if p["id"] != peer_id]
        return _json_response(handler, {"ok": True})

    # POST /api/lan/lock — قفل/إلغاء الرووم للجميع
    if method == "POST" and path == "/api/lan/lock":
        data = _read_json(handler)
        code = (data.get("code") or "").strip().upper()
        with _rooms_lock:
            room = _rooms.get(code)
            if room:
                room["locked"] = True
                room["lockReason"] = "تم إلغاء الرووم"
                room["lockedAt"] = time.time()
                # امسح بعد ثانية عشان الـ poll يلحق يشوف
                # (الرووم هتتمسح مع الـ leave بتاع الهوست)
        return _json_response(handler, {"ok": True})

    # POST /api/lan/start
    if method == "POST" and path == "/api/lan/start":
        data = _read_json(handler)
        code = (data.get("code") or "").strip().upper()
        with _rooms_lock:
            room = _rooms.get(code)
            if not room:
                return _json_response(handler, {"ok": False}, 404)
            room["started"] = True
            players = list(room["players"])
        return _json_response(handler, {"ok": True, "players": players})

    # POST /api/lan/signal  — WebRTC SDP / ICE relay
    if method == "POST" and path == "/api/lan/signal":
        data = _read_json(handler)
        code = (data.get("code") or "").strip().upper()
        with _rooms_lock:
            room = _rooms.get(code)
            if not room:
                return _json_response(handler, {"ok": False, "error": "رووم مش موجودة"}, 404)
            msg = {
                "to": data.get("to"),
                "from": data.get("from"),
                "type": data.get("type"),  # offer | answer | ice
                "sdp": data.get("sdp"),
                "candidate": data.get("candidate"),
                "ts": time.time(),
            }
            room["signals"].append(msg)
            room["lastSeen"] = time.time()
            # keep last 80 signals
            if len(room["signals"]) > 80:
                room["signals"] = room["signals"][-80:]
        return _json_response(handler, {"ok": True})

    # GET /api/lan/signal/CODE?peer=ID&after=TS
    if method == "GET" and path.startswith("/api/lan/signal/"):
        rest = path[len("/api/lan/signal/"):]
        code = rest.split("?")[0].strip().upper()
        qs = parse_qs(urlparse(handler.path).query)
        peer = (qs.get("peer") or [""])[0]
        try:
            after = float((qs.get("after") or ["0"])[0])
        except Exception:
            after = 0.0
        with _rooms_lock:
            room = _rooms.get(code)
            if not room:
                return _json_response(handler, {
                    "ok": False, "signals": [], "players": [],
                    "gone": True, "locked": True, "reason": "تم إلغاء الرووم"
                }, 200)
            sigs = [s for s in room["signals"] if s.get("ts", 0) > after and (s.get("to") in (None, "*", peer) or s.get("from") == peer)]
            # deliver signals addressed to this peer (or broadcast)
            out = [s for s in sigs if s.get("to") in (None, "*", peer)]
            kicked = False
            kick_reason = ""
            if peer and room.get("kicked") and peer in room["kicked"]:
                kicked = True
                kick_reason = room["kicked"][peer].get("reason") or "تم طردك من الرووم"
            room["lastSeen"] = time.time()   # v220: أي لاعب بيسأل = الرووم نشطة
            # v226: الهوست بيبعت poll كل شوية. لو سكت أكتر من 20 ثانية والجيم شغالة (هوست قفل الشبكة/اتقطع من غير leave)
            # → بنشيله ونختار هوست جديد (أقل سلوت باقي)، والباقيين يكملوا.
            now_t = time.time()
            cur_host = room.get("host")
            if peer and peer == cur_host:
                room["hostSeen"] = now_t
            elif room.get("started") and cur_host and room.get("hostSeen") is None:
                room["hostSeen"] = now_t
            elif room.get("started") and cur_host and now_t - (room.get("hostSeen") or now_t) > 20:
                room["players"] = [p for p in room["players"] if p.get("id") != cur_host]
                if room["players"]:
                    _promote_host(room)
                    room["hostSeen"] = now_t
            host_id = room.get("host")
            host_slot = next((p.get("slot") for p in room["players"] if p.get("id") == host_id), None)
            return _json_response(handler, {
                "ok": True,
                "signals": out,
                "players": list(room["players"]),
                "started": room.get("started", False),
                "locked": bool(room.get("locked")),
                "gone": False,
                "kicked": kicked,
                "reason": kick_reason or room.get("lockReason") or "",
                "hostId": host_id,            # v220: الهوست الحالي (بيتغير لو الهوست خرج أثناء الجيم)
                "hostSlot": host_slot,
                "hostSeq": int(room.get("hostSeq") or 0),
                "serverTime": time.time(),
            })

    # GET /api/lan/peers — أجهزة Hawa المكتشفة على الشبكة
    if method == "GET" and path == "/api/lan/peers":
        now = time.time()
        lst = []
        for ip, (pt, seen) in list(_peers.items()):
            if now - seen > 8:
                _peers.pop(ip, None)
                continue
            lst.append({"ip": ip, "port": pt, "base": "http://%s:%d" % (ip, pt)})
        return _json_response(handler, {"ok": True, "peers": lst})

    # GET /api/lan/info — LAN URLs for UI
    if method == "GET" and path == "/api/lan/info":
        port = getattr(handler.server, "server_port", 0)
        ips = _local_ips()
        return _json_response(handler, {
            "ok": True,
            "port": port,
            "ips": ips,
            "urls": ["http://%s:%s" % (ip, port) for ip in ips],
        })

    return None


# ---- اكتشاف أجهزة Hawa على الشبكة (UDP broadcast) ----
_BEACON_PORT = 41234
_SELF_ID = "".join(random.choice(string.ascii_lowercase + string.digits) for _ in range(10))
_peers = {}
_beacon_stop = threading.Event()


def _bcast_targets():
    out = ["255.255.255.255"]
    try:
        for ip in _local_ips():
            parts = ip.split(".")
            if len(parts) == 4:
                t = ".".join(parts[:3] + ["255"])
                if t not in out:
                    out.append(t)
    except Exception:
        pass
    return out


def _beacon_listen():
    s = None
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(("", _BEACON_PORT))
        s.settimeout(1.0)
    except Exception:
        return
    while not _beacon_stop.is_set():
        try:
            data, addr = s.recvfrom(2048)
            j = json.loads(data.decode("utf-8", "ignore"))
            if j.get("hawa") == 1 and j.get("port") and j.get("id") != _SELF_ID:
                _peers[addr[0]] = (int(j["port"]), time.time())
        except socket.timeout:
            continue
        except Exception:
            continue


def _beacon_send(http_port):
    s = None
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    except Exception:
        return
    msg = json.dumps({"hawa": 1, "id": _SELF_ID, "port": http_port}).encode("utf-8")
    while not _beacon_stop.is_set():
        for t in _bcast_targets():
            try:
                s.sendto(msg, (t, _BEACON_PORT))
            except Exception:
                pass
        _beacon_stop.wait(2.0)


def _start_beacon(http_port):
    for fn, args in ((_beacon_listen, ()), (_beacon_send, (http_port,))):
        t = threading.Thread(target=fn, args=args)
        t.daemon = True
        t.start()


def _local_ips():
    ips = []
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        if ip and not ip.startswith("127.") and ip not in ips:
            ips.insert(0, ip)
    except Exception:
        pass
    if not ips:
        ips = ["127.0.0.1"]
    return ips


class QuietHandler(SimpleHTTPRequestHandler):
    extensions_map = SimpleHTTPRequestHandler.extensions_map.copy()
    extensions_map.update({
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".wasm": "application/wasm",
        ".task": "application/octet-stream",
        ".json": "application/json",
        ".css": "text/css",
        ".html": "text/html",
    })

    def translate_path(self, path):
        p = SimpleHTTPRequestHandler.translate_path(self, path)
        dead = os.path.join(ROOT, "__blocked__")
        try:
            rp = os.path.realpath(p)
            root = os.path.realpath(ROOT)
            if rp != root and not rp.startswith(root + os.sep):
                return dead
            data = os.path.realpath(DATA_DIR)
            if rp == data or rp.startswith(data + os.sep):
                return dead
            rel = os.path.relpath(rp, root).replace("\\", "/")
            if rel != "." and (rel.split("/")[0].startswith(".") or rel.lower().endswith((".py", ".pyc"))):
                return dead
        except Exception:
            return dead
        return p

    def list_directory(self, path):
        self.send_error(404, "Not found")
        return None

    def log_message(self, fmt, *args):
        try:
            sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))
        except Exception:
            pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        if getattr(self, "_noindex", False):
            self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("Access-Control-Allow-Origin", "*")
        SimpleHTTPRequestHandler.end_headers(self)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/"):
            handled = _handle_api(self, "GET", parsed.path)
            if handled is not None or getattr(self, "_hawa_sent", False):
                return
            return _json_response(self, {"ok": False, "error": "not found"}, 404)
        p = parsed.path
        # شيل الـ / الزيادة في الآخر (/build/ و /playing/ و /hawa%20engine/ كانوا بيطلعوا 404)
        if len(p) > 1 and p.endswith("/"):
            p = p.rstrip("/") or "/"
        qs = ("?" + parsed.query) if parsed.query else ""
        # الصفحة الرئيسية: /hawa engine (بمسافة أو %20 أو شرطة)
        if unquote(p).strip().lower() in ("/hawa engine", "/hawa-engine", "/hawa_engine", "/hawa%20engine"):
            self.path = "/index.html" + qs
            return SimpleHTTPRequestHandler.do_GET(self)
        # الروابط الداخلية -> الملف الحقيقي
        target = None
        if p == "/games" or p.startswith("/games/"):
            target = "/game.html"
        elif p == "/playing":
            target = "/play.html"
        elif p in ("/test", "/testmode", "/build"):
            target = "/build.html"
        if target:
            if p in ("/test", "/testmode", "/playing"):
                self._noindex = True
            self.path = target + qs
            return SimpleHTTPRequestHandler.do_GET(self)
        if p not in ("/", "") and not os.path.splitext(p)[1]:
            name = p.lstrip("/")
            if os.path.isfile(os.path.join(ROOT, name + ".html")):
                self.path = "/" + name + ".html" + qs
            elif not os.path.exists(os.path.join(ROOT, name)):
                # رابط مش معروف (من غير امتداد وملوش ملف) → الرئيسية بدل صفحة 404 فاضية
                self.send_response(302)
                self.send_header("Location", "/" + qs)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
        return SimpleHTTPRequestHandler.do_GET(self)

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/"):
            handled = _handle_api(self, "POST", parsed.path)
            if handled is not None or getattr(self, "_hawa_sent", False):
                return
            return _json_response(self, {"ok": False, "error": "not found"}, 404)
        self.send_error(405)


def _port_busy(port):
    """True لو في أي برنامج (سيرفر محرك تاني مثلاً) بيرد على البورت ده."""
    for host in ("127.0.0.1", "localhost"):
        c = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            c.settimeout(0.25)
            if c.connect_ex((host, port)) == 0:
                return True
        except Exception:
            pass
        finally:
            try:
                c.close()
            except Exception:
                pass
    return False


def pick_port(start=8765, tries=80):
    for i in range(tries):
        port = start + i
        if _port_busy(port):
            continue
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
                s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            s.bind(("0.0.0.0", port))
            s.close()
            return port
        except Exception:
            try:
                s.close()
            except Exception:
                pass
    return start


def cleanup():
    global _server
    try:
        if _server is not None:
            try:
                _server.shutdown()
            except Exception:
                pass
            try:
                _server.server_close()
            except Exception:
                pass
            _server = None
    except Exception:
        pass
    for path in (PORT_FILE, PID_FILE):
        try:
            if os.path.isfile(path):
                os.remove(path)
        except Exception:
            pass


def write_lock_files(port):
    try:
        with open(PORT_FILE, "w", encoding="utf-8") as f:
            f.write(str(port))
    except Exception:
        pass
    try:
        with open(PID_FILE, "w", encoding="utf-8") as f:
            f.write(str(os.getpid()))
    except Exception:
        pass


def open_browser(url):
    def _go():
        time.sleep(0.5)
        try:
            webbrowser.open(url)
        except Exception:
            pass
    threading.Thread(target=_go, daemon=True).start()


def _signal_handler(signum, frame):
    cleanup()
    try:
        sys.exit(0)
    except SystemExit:
        os._exit(0)


def main():
    global _server
    atexit.register(cleanup)
    _migrate_legacy_project()
    try:
        signal.signal(signal.SIGINT, _signal_handler)
        signal.signal(signal.SIGTERM, _signal_handler)
    except Exception:
        pass

    port = pick_port()
    write_lock_files(port)
    ips = _local_ips()
    base_local = "http://127.0.0.1:%d" % port
    build_url = base_local + "/"
    game_url = base_local + "/games"

    print("")
    print("========================================")
    print("  Hawa Engine - Local + LAN Server")
    print("========================================")
    print("  Folder: %s" % ROOT)
    print("  Project data: %s" % PROJECT_DIR)
    print("  PID:    %s" % os.getpid())
    print("  Local:  %s" % build_url)
    print("  Game:   %s" % game_url)
    print("  --- LAN (نفس الواي فاي) ---")
    for ip in ips:
        print("  LAN:    http://%s:%d/games" % (ip, port))
    print("  Keep this window OPEN.")
    print("  Stop: close window OR Ctrl+C OR STOP_SERVER.bat")
    print("========================================")
    print("")

    # Electron / embedded hosts set HAWA_NO_BROWSER=1 to avoid opening Chrome/Edge
    if os.environ.get("HAWA_NO_BROWSER", "").strip() not in ("1", "true", "yes"):
        open_browser(build_url)

    class _OwnServer(ThreadingHTTPServer):
        allow_reuse_address = False
        def server_bind(self):
            if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
                try:
                    self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
                except Exception:
                    pass
            ThreadingHTTPServer.server_bind(self)
    _server = _OwnServer(("0.0.0.0", port), QuietHandler)
    try:
        _server.daemon_threads = True
    except Exception:
        pass

    _start_beacon(port)
    try:
        _server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping...")
    finally:
        cleanup()
        print("Stopped. Process cleaned up.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main() or 0)
    finally:
        cleanup()
