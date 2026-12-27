package app.vortx;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.util.Log;
import android.view.View;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * YouTube's official player, in a view of its own above the page. It is a website, so it gets no way into the app: orders go in as
 * script, and news come out over the console. YouTube's rules for it: always in sight and at least 200 points wide and high,
 * nothing laid over it, its ads left alone, no sound with the app out of sight, and it is told which app it runs in.
 */
final class Tube {
  private static final String HOME = "https://" + BuildConfig.APPLICATION_ID;
  private final Main m;
  private WebView web;
  private String word = "", first, later;
  private boolean ready;
  private float[] place = { 0, 0, 0, 0 };
  Tube(Main m) { this.m = m; }

  @SuppressLint("SetJavaScriptEnabled") private void open() {
    if (web != null) return;
    String page;
    try (InputStream in = m.getAssets().open("www/tube.html")) { java.io.ByteArrayOutputStream all = new java.io.ByteArrayOutputStream(); byte[] b = new byte[8192]; for (int n; (n = in.read(b)) > 0; ) all.write(b, 0, n); page = all.toString("UTF-8"); } catch (IOException e) { Log.w("VORTX", "tube", e); return; }
    word = UUID.randomUUID().toString();
    ready = false;
    web = new WebView(m);
    web.setBackgroundColor(Color.BLACK); web.setVisibility(View.INVISIBLE);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    web.setWebViewClient(new WebViewClient() {
      @Override public void onPageFinished(WebView v, String url) { if (ready || v != web) return; ready = true; if (first != null) { v.evaluateJavascript(first, null); first = null; } }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (!r.isForMainFrame()) return false;
        String host = String.valueOf(r.getUrl().getHost());
        if (r.hasGesture() && (host.equals("youtu.be") || host.equals("youtube.com") || host.endsWith(".youtube.com"))) try { m.startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException e) { Log.w("VORTX", "tube", e); }
        return true;
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) drop(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onConsoleMessage(ConsoleMessage c) {
        String t = c.message();
        if (t == null || !t.startsWith(word)) return true;
        try {
          JSONObject o = new JSONObject(t.substring(word.length()));
          String s = o.optString("s");
          if (web != null && !s.equals("tick")) web.setKeepScreenOn(s.equals("play") || s.equals("wait"));
          m.js("window.__tube&&window.__tube(" + o + ")");
        } catch (JSONException e) { Log.w("VORTX", "tube", e); }
        return true;
      }
    });
    m.root.addView(web, 1 + m.root.indexOfChild(m.web), new FrameLayout.LayoutParams(1, 1));
    web.loadDataWithBaseURL(HOME + "/", page.replace("@WORD@", word).replace("@HOME@", HOME), "text/html", "utf-8", null);
    if (place[2] >= 1) at(place[0], place[1], place[2], place[3]);
  }
  void load(String id, double from, boolean play) {
    if (!id.matches("[A-Za-z0-9_-]{6,20}")) return;
    open();
    if (web == null) return;
    // It may only start by itself once it is on the screen.
    if (play && web.getVisibility() != View.VISIBLE) { later = "go('" + id + "'," + Math.max(0, from) + ",true)"; web.postDelayed(this::late, 2500); return; }
    later = null;
    say("go('" + id + "'," + Math.max(0, from) + "," + play + ")");
  }
  /** Something keeps it out of sight: it gets ready, but waits for a tap. */
  private void late() { if (later != null && web != null) { String x = later.replace(",true)", ",false)"); later = null; say(x); m.js("window.__tube&&window.__tube({s:'late'})"); } }
  void act(String what, String v) { if (what.equals("stop")) later = null; if (web != null && what.matches("play|pause|seek|stop") && v.matches("[0-9.]{0,16}")) say("act('" + what + "','" + v + "')"); }
  private void say(String code) { if (web == null) return; if (ready) web.evaluateJavascript(code, null); else if (code.startsWith("go(") || first == null) first = code; else first += ";" + code; }
  /** Where it is on the screen, in the page's points. Without a size it is out of sight for a moment, while the big player moves. */
  void at(float x, float y, float w, float h) {
    place = new float[] { x, y, w, h };
    if (web == null) return;
    if (w < 1) { web.animate().cancel(); web.animate().alpha(0).setDuration(90).withEndAction(() -> { if (web != null) web.setVisibility(View.INVISIBLE); }).start(); return; }
    float k = m.getResources().getDisplayMetrics().density;
    FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) web.getLayoutParams();
    p.width = Math.round(w * k); p.height = Math.round(h * k); p.leftMargin = Math.round(x * k); p.topMargin = Math.round(y * k); p.gravity = android.view.Gravity.TOP | android.view.Gravity.LEFT;
    web.setLayoutParams(p);
    web.animate().cancel();
    if (web.getVisibility() != View.VISIBLE) web.setAlpha(0);
    web.setVisibility(View.VISIBLE);
    if (later != null) { String go = later; later = null; say(go); }
    web.animate().alpha(1).setDuration(160).start();
  }
  /** The app went out of sight. */
  void away() { if (web != null) { act("pause", ""); web.onPause(); } }
  void back() { if (web != null) web.onResume(); }
  void drop() { if (web == null) return; WebView w = web; web = null; ready = false; first = null; m.root.removeView(w); w.destroy(); }
}
