package app.vortx;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.ContentObserver;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Log;
import android.view.Display;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Map;
import org.json.JSONObject;

/** Shows the pages that come with the app, from a private https address. */
public class Main extends Activity {
  static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
  static Main now;
  static volatile boolean visible;
  WebView web;
  FrameLayout root;
  private int top, bottom;
  private View cover;
  private boolean open, ready;
  private ListenableFuture<MediaController> link;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    now = this;
    turn();
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
    if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
    root = new FrameLayout(this);
    setContentView(root);
    cover = new View(this);
    cover.setBackgroundColor(getColor(R.color.night));
    addContentView(cover, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    root.postDelayed(this::reveal, 7000); // whatever happens, the app opens
    firstInsets();
    root.setOnApplyWindowInsetsListener((v, in) -> {
      if (Build.VERSION.SDK_INT >= 30) {
        android.graphics.Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        int keys = in.getInsets(WindowInsets.Type.ime()).bottom; // with the keyboard open the page ends above it
        top = b.top; bottom = keys > 0 ? 0 : b.bottom;
        v.setPadding(b.left, 0, b.right, keys);
      } else { top = in.getSystemWindowInsetTop(); bottom = in.getSystemWindowInsetBottom(); }
      insets();
      return in;
    });
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    fast();
    // Connected for as long as the app is open, so the player stays ready.
    link = new MediaController.Builder(this, new SessionToken(this, new ComponentName(this, Player.class))).buildAsync();
    getContentResolver().registerContentObserver(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, true, changed);
    open();
  }
  /** The screen's fastest refresh rate at its current size. */
  private void fast() {
    Display d = getWindowManager().getDefaultDisplay();
    Display.Mode m = d.getMode(), best = m;
    for (Display.Mode x : d.getSupportedModes()) if (x.getPhysicalWidth() == m.getPhysicalWidth() && x.getRefreshRate() > best.getRefreshRate()) best = x;
    WindowManager.LayoutParams a = getWindow().getAttributes();
    a.preferredDisplayModeId = best.getModeId();
    getWindow().setAttributes(a);
  }

  @SuppressLint("SetJavaScriptEnabled") private void open() {
    web = new WebView(this);
    web.setBackgroundColor(Color.TRANSPARENT);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    s.setTextZoom(100); s.setSupportZoom(false);
    ready = false;
    web.addJavascriptInterface(new Shell(), "Shell");
    web.setWebViewClient(new Client());
    root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    web.loadUrl(HOME);
  }
  private void reveal() {
    if (open) return;
    open = true;
    cover.animate().alpha(0).setDuration(200).withLayer().withEndAction(() -> ((ViewGroup) cover.getParent()).removeView(cover));
  }

  /** Known before the page is made, so nothing moves down later to make room for the clock. */
  @SuppressLint({ "InternalInsetResource", "DiscouragedApi" }) private void firstInsets() {
    if (Build.VERSION.SDK_INT >= 30) {
      android.graphics.Insets b = getWindowManager().getCurrentWindowMetrics().getWindowInsets().getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
      top = b.top; bottom = b.bottom;
    } else {
      int t = getResources().getIdentifier("status_bar_height", "dimen", "android"), n = getResources().getIdentifier("navigation_bar_height", "dimen", "android");
      top = t > 0 ? getResources().getDimensionPixelSize(t) : 0; bottom = n > 0 ? getResources().getDimensionPixelSize(n) : 0;
    }
  }
  private String safe() { float d = getResources().getDisplayMetrics().density; return Math.round(top / d) + "," + Math.round(bottom / d); }
  private void insets() { js("window.__safe&&window.__safe('" + safe() + "')"); }
  private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }
  private void back() { if (web == null) { moveTaskToBack(true); return; } web.evaluateJavascript("!!(window.__back&&window.__back())", (did) -> { if (!"true".equals(did)) moveTaskToBack(true); }); }
  @SuppressLint("GestureBackNavigation") @Override public void onBackPressed() { back(); }
  /** A phone stays upright, a tablet turns freely. */
  private void turn() {
    int want = getResources().getConfiguration().smallestScreenWidthDp >= 600 ? ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
    if (getRequestedOrientation() != want) setRequestedOrientation(want);
  }
  @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); turn(); }

  /** False when there is no page to hear it. */
  static boolean sound(String json) { Main m = now; if (m == null || !m.ready) return false; m.js("window.__sound&&window.__sound(" + json + ")"); return visible; }
  void tell(String what, String detail) { runOnUiThread(() -> js("window.__update&&window.__update(" + JSONObject.quote(what) + "," + JSONObject.quote(detail) + ")")); }

  @Override protected void onStart() { super.onStart(); visible = true; }
  @Override protected void onStop() { super.onStop(); visible = false; }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); Updates.back(this); js("window.__shown&&window.__shown()"); if (ready && Player.now != null) Player.now.tell(); }
  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onDestroy() {
    getContentResolver().unregisterContentObserver(changed);
    MediaController.releaseFuture(link);
    if (now == this) now = null;
    if (web != null) { root.removeView(web); web.destroy(); web = null; }
    super.onDestroy();
  }

  /* ---- The songs ---- */
  private static String permission() { return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_AUDIO : Manifest.permission.READ_EXTERNAL_STORAGE; }
  private boolean allowed() { return checkSelfPermission(permission()) == PackageManager.PERMISSION_GRANTED; }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] answers) {
    if (code != 1) return;
    boolean yes = allowed();
    js("window.__access&&window.__access(" + yes + ")");
    // After a second "no" Android does not ask again. Its settings page is the only way then.
    if (!yes && !shouldShowRequestPermissionRationale(permission())) startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
  }
  private volatile boolean scanning;
  private void scan() {
    if (scanning || !allowed()) return;
    scanning = true;
    new Thread(() -> { String list; try { list = Library.scan(getApplicationContext()); } finally { scanning = false; } String all = list; runOnUiThread(() -> js("window.__songs&&window.__songs(" + all.replace("\u2028", " ").replace("\u2029", " ") + ")")); }).start();
  }
  /** A song was added or deleted. Many can come at once, so it waits for a quiet moment. */
  private final Runnable again = this::scan;
  private final ContentObserver changed = new ContentObserver(Player.ui) { @Override public void onChange(boolean self) { Player.ui.removeCallbacks(again); Player.ui.postDelayed(again, 2500); } };

  private class Client extends WebViewClient {
    private final Map<String, String> keep = Collections.singletonMap("Cache-Control", "max-age=86400");
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl();
      if (!HOST.equals(u.getHost())) return null;
      String p = u.getPath() == null || "/".equals(u.getPath()) ? "/index.html" : u.getPath();
      try {
        if (p.startsWith("/art/")) return new WebResourceResponse("image/jpeg", null, 200, "OK", keep, new FileInputStream(Art.file(getApplicationContext(), "m-" + p.substring(5).replaceAll("[^0-9]", ""), "big".equals(u.getQuery()))));
        return new WebResourceResponse(type(p), type(p).startsWith("text/") ? "utf-8" : null, getAssets().open("www" + p));
      } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), null); }
    }
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { root.removeView(web); web.destroy(); open(); } return true; }
  }
  private static String type(String p) { return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".woff") ? "font/woff" : p.endsWith(".png") ? "image/png" : p.endsWith(".jpg") ? "image/jpeg" : "text/plain"; }

  /** window.Shell in the pages. Only pages that come with the app are ever loaded, so no website can reach it. */
  class Shell {
    @JavascriptInterface public String safe() { return Main.this.safe(); }
    @JavascriptInterface public int build() { return BuildConfig.VERSION_CODE; }
    @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
    @JavascriptInterface public String repo() { return BuildConfig.REPO; }
    @JavascriptInterface public void ready() { runOnUiThread(() -> { ready = true; if (web != null) web.postVisualStateCallback(1, new WebView.VisualStateCallback() { @Override public void onComplete(long id) { reveal(); } }); if (Player.now != null) Player.now.tell(); }); }
    @JavascriptInterface public String access() { return allowed() ? "yes" : "no"; }
    @JavascriptInterface public void ask() { runOnUiThread(() -> requestPermissions(new String[] { permission() }, 1)); }
    @JavascriptInterface public String songs() { return allowed() ? Library.last(Main.this) : ""; }
    @JavascriptInterface public void scan() { runOnUiThread(Main.this::scan); }
    @JavascriptInterface public void load(String list, int at, double ms, boolean play) { Player.run((p) -> p.load(list, at, (long) ms, play)); }
    @JavascriptInterface public void jump(int at, double ms, boolean play) { Player.run((p) -> p.jump(at, (long) ms, play)); }
    @JavascriptInterface public void queue(String list, int at) { Player.run((p) -> p.queue(list, at)); }
    @JavascriptInterface public void play() { Player.run(Player::play); }
    @JavascriptInterface public void pause() { Player.run((p) -> p.exo.pause()); }
    @JavascriptInterface public void seek(double ms) { Player.run((p) -> p.exo.seekTo((long) ms)); }
    @JavascriptInterface public void repeat(int how) { Player.run((p) -> p.repeat(how)); }
    @JavascriptInterface public void sleep(int minutes) { Player.run((p) -> p.sleep(minutes)); }
    @JavascriptInterface public void state() { Player.run(Player::tell); }
    @JavascriptInterface public String heard() { return Player.heard(); }
    @JavascriptInterface public void tick() { Vibrator v = getSystemService(Vibrator.class); if (v != null && v.hasVibrator()) v.vibrate(Build.VERSION.SDK_INT >= 29 ? VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK) : VibrationEffect.createOneShot(8, 60)); }
    @JavascriptInterface public void update(String address) { runOnUiThread(() -> Updates.start(Main.this, address)); }
  }
}
