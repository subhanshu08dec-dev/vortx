package app.vortx;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.ContentObserver;
import android.graphics.Color;
import android.media.MediaRouter2;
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
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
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
import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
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
    take(getIntent());
  }
  /** The screen's fastest refresh rate at its current size. */
  private void fast() { rate(1000); }
  private void rate(int most) {
    Display d = getWindowManager().getDefaultDisplay();
    Display.Mode m = d.getMode(), best = m;
    for (Display.Mode x : d.getSupportedModes()) if (x.getPhysicalWidth() == m.getPhysicalWidth() && x.getRefreshRate() < most + 1 && (x.getRefreshRate() > best.getRefreshRate() || best.getRefreshRate() > most + 1)) best = x;
    WindowManager.LayoutParams a = getWindow().getAttributes();
    a.preferredDisplayModeId = best.getModeId();
    a.preferredRefreshRate = best.getRefreshRate(); // some phones only listen to this one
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
    web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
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
  Tube tube;
  void js(String code) { if (web != null) web.evaluateJavascript(code, null); }
  Picker picker;
  int top() { return top; }
  int bottom() { return bottom; }
  void toast(String s) { js("window.__toast&&window.__toast(" + JSONObject.quote(s) + ")"); }
  private void back() { if (picker != null) { picker.back(); return; } if (web == null) { moveTaskToBack(true); return; } web.evaluateJavascript("!!(window.__back&&window.__back())", (did) -> { if (!"true".equals(did)) moveTaskToBack(true); }); }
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

  @Override protected void onStart() { super.onStart(); visible = true; if (tube != null) tube.back(); }
  @Override protected void onStop() { super.onStop(); visible = false; if (tube != null) tube.away(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); Updates.back(this); js("window.__shown&&window.__shown()"); if (ready && Player.now != null) Player.now.tell(); }
  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onDestroy() {
    getContentResolver().unregisterContentObserver(changed);
    MediaController.releaseFuture(link);
    if (now == this) now = null;
    if (tube != null) tube.drop();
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
        if (p.startsWith("/art/")) return new WebResourceResponse("image/jpeg", null, 200, "OK", keep, new FileInputStream(Art.file(getApplicationContext(), "m-" + p.substring(5).replaceAll("[^0-9]", ""), u.getQuery() != null && u.getQuery().startsWith("big"))));
        if (p.startsWith("/net/")) return new WebResourceResponse("image/jpeg", null, 200, "OK", keep, new FileInputStream(Online.cover(getApplicationContext(), p.substring(5).replaceAll("[^A-Za-z0-9_-]", ""), u.getQuery() != null && u.getQuery().startsWith("big"))));
        if (p.equals("/shared")) return new WebResourceResponse("image/*", null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new FileInputStream(new java.io.File(getCacheDir(), "shared")));
        if (p.startsWith("/head/")) return new WebResourceResponse("application/octet-stream", null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(tag("m-" + p.substring(6).replaceAll("[^0-9]", ""))));
        return new WebResourceResponse(type(p), type(p).startsWith("text/") ? "utf-8" : null, getAssets().open("www" + p));
      } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), null); }
    }
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { if (tube != null) { tube.drop(); tube = null; } root.removeView(web); web.destroy(); open(); } return true; }
  }
  /** A picture shared from another app. It is kept in a file until the page fetches it. */
  private boolean shared;
  private void take(Intent in) {
    if (in == null || !Intent.ACTION_SEND.equals(in.getAction()) || in.getType() == null || !in.getType().startsWith("image/")) return;
    Uri u = in.getParcelableExtra(Intent.EXTRA_STREAM);
    if (u == null || !"content".equals(u.getScheme())) return;
    in.setAction(Intent.ACTION_MAIN);
    new Thread(() -> {
      try (InputStream from = getContentResolver().openInputStream(u); java.io.OutputStream to = new java.io.FileOutputStream(new java.io.File(getCacheDir(), "shared"))) {
        byte[] b = new byte[65536]; int all = 0;
        for (int n; from != null && (n = from.read(b)) > 0 && (all += n) < 40_000_000; ) to.write(b, 0, n);
      } catch (IOException | RuntimeException e) { Log.w("VORTX", "shared", e); return; }
      runOnUiThread(() -> { shared = true; hand(); });
    }).start();
  }
  private void hand() { if (shared && ready) { shared = false; js("window.__shared&&window.__shared()"); } }
  @Override protected void onNewIntent(Intent in) { super.onNewIntent(in); take(in); }

  /** The first part of a song's file, where its lyrics are. Empty when the file says nothing about itself. */
  private byte[] tag(String id) throws IOException {
    Library.Song s = Library.songs.get(id);
    if (s == null) return new byte[0];
    try (InputStream in = getContentResolver().openInputStream(s.uri())) {
      byte[] h = new byte[10];
      if (in == null || read(in, h, 0) < 10 || h[0] != 'I' || h[1] != 'D' || h[2] != '3') return new byte[0];
      int n = 10 + ((h[6] & 127) << 21 | (h[7] & 127) << 14 | (h[8] & 127) << 7 | h[9] & 127);
      if (n > 16_000_000) return new byte[0];
      byte[] all = Arrays.copyOf(h, n);
      read(in, all, 10);
      return all;
    } catch (RuntimeException e) { return new byte[0]; }
  }
  private static int read(InputStream in, byte[] into, int at) throws IOException { while (at < into.length) { int n = in.read(into, at, into.length - at); if (n < 0) break; at += n; } return at; }

  /* ---- Choosing a photo for a playlist ---- */
  private ValueCallback<Uri[]> photo;
  private class Chrome extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams how) {
      if (photo != null) photo.onReceiveValue(null);
      photo = done;
      Intent in = Build.VERSION.SDK_INT >= 33 ? new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*") : new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
      try { startActivityForResult(in, 7); } catch (ActivityNotFoundException e) { photo = null; done.onReceiveValue(null); }
      return true;
    }
  }
  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code != 7 || photo == null) return;
    Uri u = result == RESULT_OK && data != null ? data.getData() : null;
    photo.onReceiveValue(u == null ? null : new Uri[] { u });
    photo = null;
  }

  /** Android's own panel to choose between the phone, headphones and speakers. */
  private void output() {
    if (Build.VERSION.SDK_INT >= 34) try { if (MediaRouter2.getInstance(this).showSystemOutputSwitcher()) return; } catch (RuntimeException e) { Log.w("VORTX", "output", e); }
    if (Build.VERSION.SDK_INT >= 31) {
      Intent in = new Intent("com.android.systemui.action.LAUNCH_MEDIA_OUTPUT_DIALOG").setPackage("com.android.systemui").putExtra("package_name", getPackageName());
      if (!getPackageManager().queryBroadcastReceivers(in, 0).isEmpty()) try { sendBroadcast(in); return; } catch (RuntimeException e) { Log.w("VORTX", "output", e); }
    }
    for (Intent in : new Intent[] { new Intent("com.android.settings.panel.action.MEDIA_OUTPUT").putExtra("com.android.settings.panel.extra.PACKAGE_NAME", getPackageName()), new Intent(Settings.ACTION_BLUETOOTH_SETTINGS), new Intent(Settings.ACTION_SOUND_SETTINGS) })
      try { startActivity(in); return; } catch (ActivityNotFoundException | SecurityException e) { /* the next one */ }
  }
  private static final java.util.concurrent.ExecutorService asking = java.util.concurrent.Executors.newFixedThreadPool(4);
  static void covers(int did, int of, boolean on, int fresh) { Main m = now; if (m != null) m.runOnUiThread(() -> m.js("window.__covers&&window.__covers(" + did + "," + of + "," + on + "," + fresh + ")")); }
  static void cover(String key, String what, boolean asked) { Main m = now; if (m != null) m.runOnUiThread(() -> m.js("window.__cover&&window.__cover(" + JSONObject.quote(key) + "," + JSONObject.quote(what) + "," + asked + ")")); }

  private static String type(String p) { return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".woff2") ? "font/woff2" : p.endsWith(".woff") ? "font/woff" : p.endsWith(".png") ? "image/png" : p.endsWith(".jpg") ? "image/jpeg" : "text/plain"; }

  /** window.Shell in the pages. Only pages that come with the app are ever loaded, so no website can reach it. */
  class Shell {
    @JavascriptInterface public String safe() { return Main.this.safe(); }
    @JavascriptInterface public int build() { return BuildConfig.VERSION_CODE; }
    @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
    @JavascriptInterface public String repo() { return BuildConfig.REPO; }
    @JavascriptInterface public void ready() { runOnUiThread(() -> { ready = true; hand(); if (web != null) web.postVisualStateCallback(1, new WebView.VisualStateCallback() { @Override public void onComplete(long id) { reveal(); } }); if (Player.now != null) Player.now.tell(); }); }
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
    /** Asks a server of an external media source. servers: the ones it named, with spaces between them. See Online. */
    @JavascriptInterface public void source(int no, String address, String servers) {
      asking.execute(() -> { String a = Online.ask(address, java.util.Arrays.asList(servers.split(" "))); runOnUiThread(() -> js("window.__got&&window.__got(" + no + ",true," + JSONObject.quote(a).replace("\u2028", " ").replace("\u2029", " ") + ")")); });
    }
    /** Plays the start of a song without a sound, to see whether a source works. See Trial. */
    @JavascriptInterface public void trial(int no, String address) { runOnUiThread(() -> Trial.play(getApplicationContext(), address, (a) -> js("window.__got&&window.__got(" + no + ",true," + JSONObject.quote(a) + ")"))); }
    /** Songs from those sources that the player or a cover may ask for later. */
    @JavascriptInterface public void know(String list) { Online.know(list); }
    /** The open music library: artists, albums and their songs. See Finder.library. */
    @JavascriptInterface public void library(int no, String path) {
      asking.execute(() -> {
        String t = null; boolean reached = true;
        try { t = Finder.library(path); } catch (IOException | RuntimeException e) { reached = false; }
        String all = "window.__got&&window.__got(" + no + "," + (t != null ? "true" : reached ? "null" : "false") + "," + (t == null ? "''" : JSONObject.quote(t).replace("\u2028", " ").replace("\u2029", " ")) + ")";
        runOnUiThread(() -> js(all));
      });
    }
    /* YouTube's own player: start a song, give it an order, and say where it is on the screen. See Tube. */
    @JavascriptInterface public void tubeLoad(String id, double from, boolean play) { runOnUiThread(() -> { if (tube == null) tube = new Tube(Main.this); tube.load(id, from, play); }); }
    @JavascriptInterface public void tube(String what, String v) { runOnUiThread(() -> { if (tube != null) tube.act(what, v); }); }
    @JavascriptInterface public void tubeAt(float x, float y, float w, float h) { runOnUiThread(() -> { if (tube == null) { if (w < 1) return; tube = new Tube(Main.this); } tube.at(x, y, w, h); }); }
    /** Opens a website in the person's browser. */
    @JavascriptInterface public void link(String address) {
      Uri u = Uri.parse(address);
      if ("https".equals(u.getScheme())) runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (ActivityNotFoundException e) { Log.w("VORTX", "link", e); } });
    }
    @JavascriptInterface public void repeat(int how) { Player.run((p) -> p.repeat(how)); }
    @JavascriptInterface public void sleep(int minutes) { Player.run((p) -> p.sleep(minutes)); }
    @JavascriptInterface public void state() { Player.run(Player::tell); }
    @JavascriptInterface public String heard() { return Player.heard(); }
    @JavascriptInterface public void tick() { Vibrator v = getSystemService(Vibrator.class); if (v != null && v.hasVibrator()) v.vibrate(Build.VERSION.SDK_INT >= 29 ? VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK) : VibrationEffect.createOneShot(8, 60)); }
    /** The person goes through the albums and taps the covers. */
    @JavascriptInterface public void pick(String list, boolean bare) { runOnUiThread(() -> { if (picker == null) Picker.open(Main.this, list, bare); }); }
    /** How many albums have no cover at all. The answer comes later. */
    @JavascriptInterface public void missing(String list) { new Thread(() -> { int n = 0; try { JSONArray l = new JSONArray(list); for (int i = 0; i < l.length(); i++) if (Finder.bare(getApplicationContext(), l.getJSONObject(i))) n++; } catch (JSONException e) { Log.w("VORTX", "missing", e); } int all = n; runOnUiThread(() -> js("window.__missing&&window.__missing(" + all + ")")); }).start(); }
    /** How loud the low and the high notes of a song are, moment by moment. The cover moves with it. next is made ready too. */
    @JavascriptInterface public void pulse(String id, String next) { Pulse.ask(getApplicationContext(), id, next, (d) -> { String text = android.util.Base64.encodeToString(d, android.util.Base64.NO_WRAP); runOnUiThread(() -> js("window.__pulse&&window.__pulse(" + JSONObject.quote(id) + ",'" + text + "')")); }); }
    @JavascriptInterface public void rate(int most) { runOnUiThread(() -> Main.this.rate(most)); }
    @JavascriptInterface public void output() { runOnUiThread(Main.this::output); }
    @JavascriptInterface public void online(boolean on, boolean mobile) { Finder.on = on; Finder.mobile = mobile; }
    @JavascriptInterface public void forget() { Finder.forget(getApplicationContext()); }
    /** Lyrics. Only the lyrics library can be asked, nothing else on the internet. */
    @JavascriptInterface public void get(int no, String address) {
      if (!address.startsWith("https://lrclib.net/api/")) return;
      asking.execute(() -> {
        String text = null; boolean reached = true;
        try { byte[] d = Finder.get(address, 4_000_000); text = d == null ? null : new String(d, java.nio.charset.StandardCharsets.UTF_8); } catch (IOException | RuntimeException e) { reached = false; }
        String all = "window.__got&&window.__got(" + no + "," + (text != null ? "true" : reached ? "null" : "false") + "," + (text == null ? "''" : JSONObject.quote(text).replace("\u2028", " ").replace("\u2029", " ")) + ")";
        runOnUiThread(() -> js(all));
      });
    }
    @JavascriptInterface public void covers(String list) { Finder.all(getApplicationContext(), list); }
    @JavascriptInterface public void cover(String song, boolean asked) { Finder.one(getApplicationContext(), song, asked); }
    @JavascriptInterface public void update(String address, String sum) { runOnUiThread(() -> Updates.start(Main.this, address, sum)); }
  }
}
