package __PKG__;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.app.DownloadManager;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import android.os.Environment;
import android.util.Base64;
import java.io.FileOutputStream;
import android.content.ContentValues;
import android.provider.MediaStore;
import java.io.File;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import android.os.Handler;
import android.os.Looper;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

/* Hawa Engine — MainActivity (يتولّد تلقائياً من native-android/MainActivity.java.tpl)
   - الواجهة بتمتد تحت الستاتس بار والنوتش (edge-to-edge) وخلفيتها غامقة: مفيش أبيض
   - الهوامش بتوصل للصفحات عبر window.HawaNative.getInsets() و __hawaInsets()
   - window.HawaNative.setImmersive(true) بيخفي أشرطة النظام (للعب) */
public class MainActivity extends BridgeActivity {

    private static final int BG = 0xFF0B0A12;
    private volatile int insTop, insBottom, insLeft, insRight;   /* CSS px */
    private WebView web;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DirectoryPickerPlugin.class);
        registerPlugin(HawaLanPlugin.class);
        super.onCreate(savedInstanceState);

        final Window w = getWindow();
        w.getDecorView().setBackgroundColor(BG);
        w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(BG));
        WindowCompat.setDecorFitsSystemWindows(w, false);
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) {
            w.setNavigationBarContrastEnforced(false);
            w.setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        final WindowInsetsControllerCompat ctl = WindowCompat.getInsetsController(w, w.getDecorView());
        if (ctl != null) {
            ctl.setAppearanceLightStatusBars(false);       /* أيقونات فاتحة على خلفية غامقة */
            ctl.setAppearanceLightNavigationBars(false);
        }

        web = getBridge() != null ? getBridge().getWebView() : null;
        if (web != null) {
            web.setBackgroundColor(BG);
            web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
            final Object hawaBridge = new Object() {
                @JavascriptInterface
                public String getInsets() {
                    return "{\"top\":" + insTop + ",\"bottom\":" + insBottom
                            + ",\"left\":" + insLeft + ",\"right\":" + insRight + "}";
                }

                @JavascriptInterface
                public void setImmersive(final boolean on) {
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
                            if (c == null) return;
                            if (on) {
                                c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                                c.hide(WindowInsetsCompat.Type.systemBars());
                            } else {
                                c.show(WindowInsetsCompat.Type.systemBars());
                            }
                        }
                    });
                }

                /* تثبيت APK بعد اكتمال التنزيل من داخل التطبيق */
                @JavascriptInterface
                public void installApk(final String pathOrUri) {
                    if (pathOrUri == null || pathOrUri.length() == 0) return;
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            try {
                                /* Android 8+: لازم إذن تثبيت من مصادر غير معروفة */
                                if (Build.VERSION.SDK_INT >= 26) {
                                    if (!getPackageManager().canRequestPackageInstalls()) {
                                        try {
                                            Intent sett = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                                            sett.setData(Uri.parse("package:" + getPackageName()));
                                            sett.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                            startActivity(sett);
                                        } catch (Exception ignore) {}
                                    }
                                }
                                Uri uri = null;
                                String s = pathOrUri.trim();
                                if (s.startsWith("content://") || s.startsWith("file://")) {
                                    uri = Uri.parse(s);
                                } else {
                                    File f = new File(s);
                                    if (!f.isAbsolute()) {
                                        /* Capacitor CACHE غالباً بيرجع اسم ملف فقط */
                                        File c1 = new File(getCacheDir(), s);
                                        File c2 = new File(getCacheDir(), new File(s).getName());
                                        File c3 = new File(getFilesDir(), new File(s).getName());
                                        if (c1.exists()) f = c1;
                                        else if (c2.exists()) f = c2;
                                        else if (c3.exists()) f = c3;
                                    } else if (!f.exists()) {
                                        File c = new File(getCacheDir(), f.getName());
                                        if (c.exists()) f = c;
                                    }
                                    if (!f.exists()) {
                                        android.util.Log.e("Hawa", "installApk: file not found: " + s);
                                        return;
                                    }
                                    try {
                                        uri = FileProvider.getUriForFile(
                                            MainActivity.this,
                                            getPackageName() + ".fileprovider",
                                            f
                                        );
                                    } catch (Exception e1) {
                                        android.util.Log.e("Hawa", "FileProvider fail: " + e1.getMessage());
                                        uri = Uri.fromFile(f);
                                    }
                                }
                                Intent intent = new Intent(Intent.ACTION_VIEW);
                                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
                                /* امنح صلاحية القراءة لكل التطبيقات اللي ممكن تفتح المثبت */
                                try {
                                    java.util.List<android.content.pm.ResolveInfo> resInfoList =
                                        getPackageManager().queryIntentActivities(intent, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
                                    for (android.content.pm.ResolveInfo ri : resInfoList) {
                                        grantUriPermission(ri.activityInfo.packageName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    }
                                } catch (Exception ignore) {}
                                startActivity(intent);
                            } catch (Exception e) {
                                android.util.Log.e("Hawa", "installApk failed: " + e.getMessage());
                            }
                        }
                    });
                }

                /* v2.89.56: حفظ أي ملف صغير (ملفات التلقائي txt/json/js وغيرها) مباشرة في «التنزيلات»
                   من غير نافذة اختيار ومن غير Capacitor. بيرجع uri/مسار الملف أو "" لو فشل. */
                @JavascriptInterface
                public String saveFileToDownloads(final String fileName, final String mime, final String base64Data) {
                    if (fileName == null || base64Data == null || base64Data.length() == 0) return "";
                    try {
                        byte[] data = Base64.decode(base64Data, Base64.DEFAULT);
                        final String safe = fileName.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
                        String mt = (mime == null || mime.length() == 0) ? "application/octet-stream" : mime;
                        int sc = mt.indexOf(';');
                        if (sc > 0) mt = mt.substring(0, sc).trim();
                        String res;
                        if (Build.VERSION.SDK_INT >= 29) {
                            ContentValues values = new ContentValues();
                            values.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                            values.put(MediaStore.Downloads.MIME_TYPE, mt);
                            values.put(MediaStore.Downloads.IS_PENDING, 1);
                            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                            if (uri == null) return "";
                            java.io.OutputStream os = getContentResolver().openOutputStream(uri);
                            if (os == null) return "";
                            os.write(data);
                            os.close();
                            values.clear();
                            values.put(MediaStore.Downloads.IS_PENDING, 0);
                            getContentResolver().update(uri, values, null, null);
                            res = uri.toString();
                        } else {
                            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                            if (!dir.exists()) dir.mkdirs();
                            File out = new File(dir, safe);
                            FileOutputStream fos = new FileOutputStream(out);
                            fos.write(data);
                            fos.close();
                            try {
                                android.media.MediaScannerConnection.scanFile(MainActivity.this,
                                    new String[]{ out.getAbsolutePath() }, new String[]{ mt }, null);
                            } catch (Exception ignore) {}
                            res = out.getAbsolutePath();
                        }
                        runOnUiThread(new Runnable() {
                            @Override public void run() {
                                try {
                                    android.widget.Toast.makeText(MainActivity.this,
                                        "اتحفظ في التنزيلات: " + safe, android.widget.Toast.LENGTH_LONG).show();
                                } catch (Exception ignore) {}
                            }
                        });
                        return res;
                    } catch (Exception e) {
                        android.util.Log.e("Hawa", "saveFileToDownloads: " + e.getMessage());
                        return "";
                    }
                }

                /* حفظ APK في مجلد التنزيلات — المستخدم يثبّت يدوي */
                @JavascriptInterface
                public String saveApkToDownloads(final String fileName, final String base64Data) {
                    if (fileName == null || base64Data == null || base64Data.length() == 0) return "";
                    try {
                        byte[] data = Base64.decode(base64Data, Base64.DEFAULT);
                        String safeName = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
                        if (!safeName.toLowerCase().endsWith(".apk")) safeName = safeName + ".apk";

                        if (Build.VERSION.SDK_INT >= 29) {
                            ContentValues values = new ContentValues();
                            values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                            values.put(MediaStore.Downloads.MIME_TYPE, "application/vnd.android.package-archive");
                            values.put(MediaStore.Downloads.IS_PENDING, 1);
                            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                            if (uri == null) throw new RuntimeException("MediaStore insert failed");
                            java.io.OutputStream os = getContentResolver().openOutputStream(uri);
                            if (os == null) throw new RuntimeException("openOutputStream failed");
                            os.write(data);
                            os.close();
                            values.clear();
                            values.put(MediaStore.Downloads.IS_PENDING, 0);
                            getContentResolver().update(uri, values, null, null);
                            postApkNotification(uri.toString(), safeName);
                            return uri.toString();
                        } else {
                            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                            if (!dir.exists()) dir.mkdirs();
                            File out = new File(dir, safeName);
                            FileOutputStream fos = new FileOutputStream(out);
                            fos.write(data);
                            fos.close();
                            try {
                                android.media.MediaScannerConnection.scanFile(
                                    MainActivity.this,
                                    new String[]{ out.getAbsolutePath() },
                                    new String[]{ "application/vnd.android.package-archive" },
                                    null
                                );
                            } catch (Exception ignore) {}
                            postApkNotification(out.getAbsolutePath(), safeName);
                            return out.getAbsolutePath();
                        }
                    } catch (Exception e) {
                        android.util.Log.e("Hawa", "saveApkToDownloads: " + e.getMessage());
                        return "";
                    }
                }

                /* v2.89.50: إذن الإشعارات (أندرويد 13+) — بيتطلب قبل التنزيل */
                @JavascriptInterface
                public void requestNotifPermission() {
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            try {
                                if (Build.VERSION.SDK_INT >= 33 &&
                                    checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                                    requestPermissions(new String[]{ "android.permission.POST_NOTIFICATIONS" }, 7701);
                                }
                            } catch (Exception ignore) {}
                        }
                    });
                }

                /* v2.89.50: بيرجع true لو الملف لسه موجود (عشان الواجهة تعرض «الملف نازل» حتى بعد قفل التطبيق) */
                @JavascriptInterface
                public boolean apkExists(String pathOrUri) {
                    try {
                        if (pathOrUri == null || pathOrUri.length() == 0) return false;
                        String s = pathOrUri.trim();
                        if (s.startsWith("content://")) {
                            java.io.InputStream in = getContentResolver().openInputStream(Uri.parse(s));
                            if (in == null) return false;
                            in.close();
                            return true;
                        }
                        return new File(s).exists();
                    } catch (Exception e) { return false; }
                }

                @JavascriptInterface
                public void openDownloads() {
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            try {
                                Intent i = new Intent(Intent.ACTION_VIEW);
                                i.setDataAndType(
                                    Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADownload"),
                                    "resource/folder"
                                );
                                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                startActivity(i);
                            } catch (Exception e1) {
                                try {
                                    Intent i2 = new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
                                    i2.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                    startActivity(i2);
                                } catch (Exception e2) {
                                    android.util.Log.e("Hawa", "openDownloads failed");
                                }
                            }
                        }
                    });
                }
            };
            web.addJavascriptInterface(hawaBridge, "HawaNative");
            web.addJavascriptInterface(hawaBridge, "HawaAndroid");
        }

        ViewCompat.setOnApplyWindowInsetsListener(w.getDecorView(), new androidx.core.view.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsetsCompat onApplyWindowInsets(android.view.View v, WindowInsetsCompat insets) {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                float d = getResources().getDisplayMetrics().density;
                if (d <= 0) d = 1f;
                insTop = Math.round(bars.top / d);
                insLeft = Math.round(bars.left / d);
                insRight = Math.round(bars.right / d);
                insBottom = Math.round(Math.max(bars.bottom, ime.bottom) / d);   /* الكيبورد بيرفع المحتوى */
                if (web != null) {
                    web.post(new Runnable() {
                        @Override public void run() {
                            web.evaluateJavascript("window.__hawaInsets&&window.__hawaInsets()", null);
                        }
                    });
                }
                return insets;
            }
        });
    }


    /* v2.89.50: إشعار نظام «تم تنزيل التحديث» — الضغط عليه يفتح مثبّت الـ APK مباشرة */
    private void postApkNotification(String uriStr, String name) {
        try {
            Uri uri;
            if (uriStr.startsWith("content://") || uriStr.startsWith("file://")) uri = Uri.parse(uriStr);
            else {
                File f = new File(uriStr);
                try { uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", f); }
                catch (Exception e1) { uri = Uri.fromFile(f); }
            }
            Intent open = new Intent(Intent.ACTION_VIEW);
            open.setDataAndType(uri, "application/vnd.android.package-archive");
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            int fl = android.app.PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) fl |= android.app.PendingIntent.FLAG_IMMUTABLE;
            android.app.PendingIntent pi = android.app.PendingIntent.getActivity(this, 7702, open, fl);

            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            final String CH = "hawa_update";
            android.app.Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                android.app.NotificationChannel ch = new android.app.NotificationChannel(CH, "تحديثات Hawa Engine", android.app.NotificationManager.IMPORTANCE_HIGH);
                nm.createNotificationChannel(ch);
                b = new android.app.Notification.Builder(this, CH);
            } else {
                b = new android.app.Notification.Builder(this);
            }
            b.setSmallIcon(android.R.drawable.stat_sys_download_done)
             .setContentTitle("تم تنزيل تحديث Hawa Engine")
             .setContentText("اضغط هنا لتثبيت التحديث (" + name + ")")
             .setContentIntent(pi)
             .setAutoCancel(true);
            nm.notify(7703, b.build());
        } catch (Exception e) {
            android.util.Log.e("Hawa", "postApkNotification: " + e.getMessage());
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }

    /* زر الرجوع في أندرويد: يرجع في الـ WebView / الصفحة السابقة،
       ولو وصلنا للصفحة الرئيسية (mode-select/index) يقفل التطبيق بشكل طبيعي. */
    private void setupBackHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                try {
                    final WebView w = web != null ? web : (getBridge() != null ? getBridge().getWebView() : null);
                    if (w == null) {
                        setEnabled(false);
                        MainActivity.super.onBackPressed();
                        setEnabled(true);
                        return;
                    }
                    w.evaluateJavascript(
                        "(function(){try{" +
                        "var u=(location.href||'').toLowerCase();" +
                        "var root=/mode-select\\.html|index\\.html|\\/$/.test(u.split('?')[0]);" +
                        "if(window.__hawaOnBack && window.__hawaOnBack()===true) return 'handled';" +
                        "if(!root && window.history && history.length>1){history.back();return 'back';}" +
                        "if(!root){location.href='mode-select.html';return 'home';}" +
                        "return 'exit';" +
                        "}catch(e){return 'exit';}})()",
                        new android.webkit.ValueCallback<String>() {
                            @Override public void onReceiveValue(String value) {
                                String v = value == null ? "" : value.replace("\"", "");
                                if ("exit".equals(v)) {
                                    setEnabled(false);
                                    try { MainActivity.super.onBackPressed(); } catch (Exception ignore) { finish(); }
                                    setEnabled(true);
                                }
                            }
                        }
                    );
                } catch (Exception e) {
                    setEnabled(false);
                    try { MainActivity.super.onBackPressed(); } catch (Exception ignore) { finish(); }
                    setEnabled(true);
                }
            }
        });
    }
}
