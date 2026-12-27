package app.vortx;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.text.TextUtils;
import android.util.Base64;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Covers picked by hand, one album after the other. COV (covers.musichoarders.xyz) looks in many music shops at once and hands
 * over the cover the person taps; it is never asked without the person. For what it does not know there is a picture search,
 * where a picture is taken by holding it. Websites here are shown in a view of their own, without any way into the app.
 */
final class Picker {
  private static final String COV = "https://covers.musichoarders.xyz";
  private final Main m;
  private final List<JSONObject> todo = new ArrayList<>();
  private int at;
  private boolean pictures, busy;
  private LinearLayout box;
  private WebView web;
  private TextView name, hint, cov, search;

  private Picker(Main m) { this.m = m; }
  /** list: the albums to go through. bare: only those that have no cover yet. */
  static void open(Main m, String list, boolean bare) {
    Picker p = new Picker(m);
    new Thread(() -> {
      try { JSONArray l = new JSONArray(list); for (int i = 0; i < l.length(); i++) { JSONObject o = l.getJSONObject(i); if (!bare || Finder.bare(m.getApplicationContext(), o)) p.todo.add(o); } } catch (JSONException e) { Log.w("VORTX", "pick", e); }
      m.runOnUiThread(() -> { if (p.todo.isEmpty()) m.toast("Every song has a cover"); else { m.picker = p; p.build(); p.show(); } });
    }).start();
  }

  private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, m.getResources().getDisplayMetrics())); }
  private TextView text(String s, float size, boolean bold, View.OnClickListener tap) {
    TextView t = new TextView(m);
    t.setText(s); t.setTextColor(Color.WHITE); t.setTextSize(size); t.setSingleLine(); t.setEllipsize(TextUtils.TruncateAt.END); t.setGravity(Gravity.CENTER_VERTICAL);
    if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
    if (tap != null) { t.setOnClickListener(tap); t.setPadding(dp(16), 0, dp(16), 0); }
    return t;
  }
  private TextView tab(String s, boolean of) {
    TextView t = text(s, 14, true, (v) -> { if (pictures != of) { pictures = of; show(); } });
    t.setGravity(Gravity.CENTER);
    return t;
  }
  @SuppressLint("SetJavaScriptEnabled") private void build() {
    box = new LinearLayout(m);
    box.setOrientation(LinearLayout.VERTICAL); box.setBackgroundColor(0xff121214); box.setClickable(true); box.setPadding(0, m.top(), 0, m.bottom());
    LinearLayout bar = new LinearLayout(m);
    bar.setGravity(Gravity.CENTER_VERTICAL);
    bar.addView(text("Close", 15, false, (v) -> close()), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(50)));
    name = text("", 15, true, null); name.setGravity(Gravity.CENTER);
    bar.addView(name, new LinearLayout.LayoutParams(0, dp(50), 1));
    bar.addView(text("Skip", 15, false, (v) -> next()), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(50)));
    box.addView(bar);
    LinearLayout tabs = new LinearLayout(m);
    tabs.setPadding(dp(12), 0, dp(12), dp(8));
    cov = tab("Album covers", false); search = tab("Picture search", true);
    tabs.addView(cov, new LinearLayout.LayoutParams(0, dp(36), 1)); tabs.addView(search, new LinearLayout.LayoutParams(0, dp(36), 1));
    box.addView(tabs);
    hint = text("", 13, false, null); hint.setGravity(Gravity.CENTER); hint.setTextColor(0xffb8b8c0);
    box.addView(hint, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(28)));
    web = new WebView(m);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setSupportMultipleWindows(false); s.setLoadWithOverviewMode(true); s.setUseWideViewPort(true);
    web.setBackgroundColor(0xff121214);
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        if (!Main.HOST.equals(r.getUrl().getHost())) return null;
        try { if ("/pick.html".equals(r.getUrl().getPath())) return new WebResourceResponse("text/html", "utf-8", m.getAssets().open("www/pick.html")); } catch (IOException e) { Log.w("VORTX", "pick", e); }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", java.util.Collections.emptyMap(), null);
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        // Our own page hands over the cover that was tapped.
        if ("pick.invalid".equals(u.getHost())) { String at = u.getQueryParameter("u"); if (at != null) take(at, u.getQueryParameter("s")); return true; }
        // A link straight to a picture is a pick as well.
        if (!pictures && r.isForMainFrame() && String.valueOf(u.getPath()).matches("(?i).*\\.(?:jpe?g|png|webp)(?:/.*)?$")) { take(u.toString(), null); return true; }
        return !"https".equals(u.getScheme());
      }
    });
    web.setWebChromeClient(new WebChromeClient());
    web.setOnLongClickListener((v) -> {
      WebView.HitTestResult h = web.getHitTestResult();
      int t = h.getType();
      if ((t == WebView.HitTestResult.IMAGE_TYPE || t == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) && h.getExtra() != null) { take(h.getExtra(), null); return true; }
      return false;
    });
    box.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
    m.root.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    box.setTranslationY(m.root.getHeight()); box.animate().translationY(0).setDuration(280).setInterpolator(new android.view.animation.DecelerateInterpolator(2f)).start();
  }
  private void show() {
    JSONObject o = todo.get(at);
    String title = o.optString("t"), artist = o.optString("a"), album = o.optString("al");
    name.setText(title + (artist.isEmpty() ? "" : " · " + artist) + (todo.size() > 1 ? "   " + (at + 1) + "/" + todo.size() : ""));
    for (TextView t : new TextView[] { cov, search }) { boolean on = (t == search) == pictures; android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setCornerRadius(dp(18)); g.setColor(on ? 0xffffffff : 0xff26262a); t.setBackground(g); t.setTextColor(on ? 0xff111113 : 0xffffffff); }
    hint.setText(pictures ? "Tap a picture to open it, then hold it" : "Tap the cover you like");
    if (pictures) web.loadUrl(Uri.parse("https://www.google.com/search").buildUpon().appendQueryParameter("udm", "2").appendQueryParameter("q", ((album.isEmpty() ? title : album) + " " + artist).trim() + " album cover").build().toString());
    else web.loadUrl(Uri.parse("https://" + Main.HOST + "/pick.html").buildUpon().appendQueryParameter("artist", artist).appendQueryParameter("album", album.isEmpty() ? title : album).build().toString());
  }
  /** spare: a smaller copy, used when the large one does not come. */
  private void take(String address, String spare) {
    if (busy) return;
    busy = true;
    hint.setText("Taking this cover");
    JSONObject o = todo.get(at);
    new Thread(() -> {
      String bad = null;
      try {
        byte[] d = null;
        try { d = fetch(address); } catch (IOException e) { if (spare == null || spare.isEmpty()) throw e; }
        if ((d == null || Finder.size(d) < 240) && spare != null && !spare.isEmpty()) d = fetch(spare);
        Finder.take(m.getApplicationContext(), o, Art.fit(d));
      } catch (IOException | JSONException | RuntimeException e) { Log.w("VORTX", "take", e); bad = "small".equals(e.getMessage()) ? "This picture is too small. Try another one" : "This picture could not be loaded. Try another one"; }
      String say = bad;
      m.runOnUiThread(() -> { busy = false; if (box == null) return; if (say != null) { hint.setText(say); return; } m.toast("Cover set"); next(); });
    }).start();
  }
  private static byte[] fetch(String at) throws IOException { return at.startsWith("data:image/") ? Base64.decode(at.substring(at.indexOf(',') + 1), Base64.DEFAULT) : at.startsWith("https://") || at.startsWith("http://") ? Finder.get(at, 30_000_000) : null; }
  private void next() { if (++at >= todo.size()) close(); else show(); }
  /** The phone's back button: back in the website first, then out. */
  void back() { if (web != null && web.canGoBack() && pictures) web.goBack(); else close(); }
  void close() {
    if (box == null) return;
    LinearLayout b = box; WebView w = web;
    box = null; web = null; m.picker = null;
    b.animate().translationY(b.getHeight()).setDuration(220).withEndAction(() -> { m.root.removeView(b); w.destroy(); }).start();
  }
}
