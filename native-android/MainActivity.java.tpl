package __PKG__;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.File;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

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
                                Uri uri;
                                String s = pathOrUri;
                                if (s.startsWith("content://") || s.startsWith("file://")) {
                                    uri = Uri.parse(s);
                                } else {
                                    File f = new File(s);
                                    if (!f.exists()) {
                                        /* جرّب cache dir */
                                        File c = new File(getCacheDir(), f.getName());
                                        if (c.exists()) f = c;
                                    }
                                    try {
                                        uri = FileProvider.getUriForFile(
                                            MainActivity.this,
                                            getPackageName() + ".fileprovider",
                                            f
                                        );
                                    } catch (Exception e1) {
                                        uri = Uri.fromFile(f);
                                    }
                                }
                                Intent intent = new Intent(Intent.ACTION_VIEW);
                                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(intent);
                            } catch (Exception e) {
                                android.util.Log.e("Hawa", "installApk failed: " + e.getMessage());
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

    @Override
    public void onResume() {
        super.onResume();
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }
}
