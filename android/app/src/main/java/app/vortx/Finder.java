package app.vortx;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.BitmapFactory;
import android.net.ConnectivityManager;
import android.os.SystemClock;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Finds sharp covers by song name. MusicBrainz, an open music encyclopedia, knows which record a song is on, and the Cover
 * Art Archive has the picture. One request after the other, never faster than they ask for. Only the names of the song, the
 * artist and the album are sent.
 */
final class Finder {
  private static final String AGENT = "VORTX/" + BuildConfig.VERSION_NAME + " ( https://github.com/" + BuildConfig.REPO + " )";
  private static final long AGAIN = 14L * 24 * 3600 * 1000;
  /** A cover inside the file that is at least this big is good enough. */
  private static final int SHARP = 800;
  private static final ArrayDeque<JSONObject> first = new ArrayDeque<>(), rest = new ArrayDeque<>();
  private static boolean busy;
  static volatile boolean on = true;

  private static SharedPreferences notes(Context c) { return c.getSharedPreferences("covers", 0); }
  private static File file(Context c, String key) { return new File(new File(c.getFilesDir(), "covers"), key.replaceAll("[^A-Za-z0-9_-]", "") + ".jpg"); }
  /** The found cover of a song, or null. */
  static File have(Context c, String id) { String k = notes(c).getString("of:" + id, null); File f = k == null ? null : file(c, k); return f != null && f.length() > 0 ? f : null; }

  /** The whole library, newest first. Only on Wi-Fi, so it costs no mobile data. */
  static synchronized void all(Context c, String json) {
    rest.clear();
    try { JSONArray l = new JSONArray(json); for (int i = 0; i < l.length(); i++) rest.add(l.getJSONObject(i)); } catch (JSONException e) { Log.w("VORTX", "covers", e); }
    start(c);
  }
  /** One song now: the one that plays, or the one the person asked for. */
  static synchronized void one(Context c, String json, boolean asked) {
    try { first.add(new JSONObject(json).put("asked", asked)); } catch (JSONException e) { Log.w("VORTX", "cover", e); }
    start(c);
  }
  private static synchronized JSONObject take(Context c) {
    JSONObject o = first.poll();
    if (o == null && on && free(c)) o = rest.poll();
    if (o == null) busy = false;
    return o;
  }
  private static synchronized void stop() { rest.clear(); }
  private static void start(Context c) {
    if (busy) return;
    busy = true;
    Thread t = new Thread(() -> {
      for (JSONObject o; (o = take(c)) != null; ) {
        boolean asked = o.optBoolean("asked");
        String what;
        try { what = find(c, o, asked); } catch (IOException e) { what = "offline"; stop(); } catch (JSONException | RuntimeException e) { Log.w("VORTX", "cover", e); what = "none"; }
        Main.cover(o.optString("k"), what, asked);
      }
    }, "covers");
    t.setPriority(Thread.MIN_PRIORITY);
    t.start();
  }
  private static boolean free(Context c) { ConnectivityManager m = c.getSystemService(ConnectivityManager.class); return m != null && m.getActiveNetwork() != null && !m.isActiveNetworkMetered(); }

  private static String find(Context c, JSONObject o, boolean asked) throws IOException, JSONException {
    SharedPreferences n = notes(c);
    String k = o.getString("k");
    JSONArray ids = o.getJSONArray("ids");
    File f = file(c, k);
    boolean had = f.length() > 0;
    if (had && !asked) { boolean told = link(n, ids, k); return told ? "new" : "good"; }
    if (!asked && (n.getBoolean("ok:" + k, false) || System.currentTimeMillis() - n.getLong("no:" + k, 0) < AGAIN)) return "good";
    Library.Song s = ids.length() > 0 ? Library.songs.get(ids.getString(0)) : null;
    if (s != null && !had && Art.inside(c, s.uri()) >= SHARP) { n.edit().putBoolean("ok:" + k, true).apply(); return "good"; }
    // Asked again for a cover that was already found: the next best one.
    int skip = had ? n.getInt("at:" + k, 0) + 1 : 0, i = 0;
    for (String group : groups(o.optString("t"), o.optString("a"), o.optString("al"), o.optDouble("d", 0))) {
      if (i++ < skip) continue;
      byte[] d = get("https://coverartarchive.org/release-group/" + group + "/front-1200", 6_000_000);
      if (d == null || size(d) < 500) continue;
      save(f, d);
      n.edit().putInt("at:" + k, i - 1).remove("no:" + k).apply();
      link(n, ids, k);
      for (int j = 0; j < ids.length(); j++) Art.forget(c, ids.getString(j));
      Player.fresh(ids.toString());
      return "new";
    }
    if (had) n.edit().putInt("at:" + k, -1).apply(); else n.edit().putLong("no:" + k, System.currentTimeMillis()).apply();
    return "none";
  }
  /** True when a song of this album did not have the cover yet. */
  private static boolean link(SharedPreferences n, JSONArray ids, String k) throws JSONException {
    SharedPreferences.Editor e = n.edit();
    boolean some = false;
    for (int i = 0; i < ids.length(); i++) if (!k.equals(n.getString("of:" + ids.getString(i), null))) { e.putString("of:" + ids.getString(i), k); some = true; }
    if (some) e.apply();
    return some;
  }
  private static int size(byte[] d) { BitmapFactory.Options b = new BitmapFactory.Options(); b.inJustDecodeBounds = true; BitmapFactory.decodeByteArray(d, 0, d.length, b); return Math.min(b.outWidth, b.outHeight); }
  private static void save(File f, byte[] d) throws IOException {
    File dir = f.getParentFile();
    dir.mkdirs();
    File part = File.createTempFile("cover", null, dir);
    try (OutputStream out = new FileOutputStream(part)) { out.write(d); }
    if (!part.renameTo(f)) part.delete();
  }

  /** The records this song may be on, the most likely one first. */
  private static List<String> groups(String title, String artist, String album, double dur) throws IOException, JSONException {
    Map<String, Double> best = new HashMap<>();
    if (!words(album).isEmpty() && !words(artist).isEmpty()) {
      JSONArray l = ask("release-group", "releasegroup:(" + words(album) + ") AND artist:(" + words(artist) + ")", "release-groups");
      for (int i = 0; i < l.length(); i++) {
        JSONObject g = l.getJSONObject(i);
        double t = like(album, g.optString("title"));
        if (t > .6 && by(g, artist)) best.merge(g.getString("id"), 6 * t + kind(g) - i * .05, Math::max);
      }
    }
    if (best.isEmpty() && !words(title).isEmpty()) {
      boolean known = !words(artist).isEmpty();
      JSONArray l = ask("recording", known ? "recording:(" + words(title) + ") AND artist:(" + words(artist) + ")" : "recording:\"" + words(title) + "\"" + (words(album).isEmpty() ? "" : " AND release:(" + words(album) + ")"), "recordings");
      for (int i = 0; i < l.length(); i++) {
        JSONObject r = l.getJSONObject(i);
        double t = like(title, r.optString("title")), off = r.optDouble("length", 0) > 0 && dur > 0 ? Math.abs(r.optDouble("length") / 1000 - dur) : 99;
        // Without an artist only a song of the same length can be trusted.
        if (t < .6 || known && !by(r, artist) || !known && off > 3) continue;
        JSONArray on = r.optJSONArray("releases");
        for (int j = 0; on != null && j < on.length(); j++) {
          JSONObject x = on.getJSONObject(j), g = x.optJSONObject("release-group");
          if (g == null) continue;
          double p = 3 * t + (off < 4 ? 3 : off < 12 ? 1 : 0) + ("Official".equals(x.optString("status")) ? 1 : 0) + kind(g) + (words(album).isEmpty() ? 0 : 4 * like(album, g.optString("title"))) - i * .1;
          best.merge(g.getString("id"), p, Math::max);
        }
      }
    }
    List<String> out = new ArrayList<>(best.keySet());
    out.sort((a, b) -> Double.compare(best.get(b), best.get(a)));
    return out.size() > 7 ? out.subList(0, 7) : out;
  }
  private static double kind(JSONObject g) {
    String p = g.optString("primary-type"), more = String.valueOf(g.optJSONArray("secondary-types"));
    return ("Album".equals(p) ? 2 : "Single".equals(p) || "EP".equals(p) ? 1.5 : 0) - (more.contains("Compilation") ? 3 : 0) - (more.contains("Live") || more.contains("DJ-mix") || more.contains("Remix") ? 1.5 : 0) + (more.contains("Soundtrack") ? 1 : 0);
  }
  private static boolean by(JSONObject o, String artist) {
    JSONArray l = o.optJSONArray("artist-credit");
    for (int i = 0; l != null && i < l.length(); i++) {
      JSONObject x = l.optJSONObject(i), a = x == null ? null : x.optJSONObject("artist");
      if (x != null && like(artist, x.optString("name")) > .6 || a != null && like(artist, a.optString("name")) > .6) return true;
    }
    return false;
  }
  /** Small letters, no accents, no signs. */
  private static String plain(String s) { return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]", "").toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{M}\\p{N}]+", " ").trim(); }
  private static String words(String s) { return plain(s); }
  /** How much two names have in common, 0 to 1. */
  private static double like(String a, String b) {
    a = plain(a); b = plain(b.replaceAll("\\s*[(\\[].*$", "").isEmpty() ? b : b.replaceAll("\\s*[(\\[].*$", ""));
    if (a.isEmpty() || b.isEmpty()) return 0;
    if (a.replace(" ", "").equals(b.replace(" ", ""))) return 1;
    Set<String> x = new HashSet<>(Arrays.asList(a.split(" "))), y = new HashSet<>(Arrays.asList(b.split(" "))), all = new HashSet<>(x);
    all.addAll(y); x.retainAll(y);
    return (double) x.size() / all.size();
  }

  private static long last;
  private static JSONArray ask(String what, String query, String list) throws IOException, JSONException {
    for (int turn = 0; ; turn++) {
      long wait = last + 1150 - SystemClock.elapsedRealtime();
      if (wait > 0) SystemClock.sleep(wait);
      last = SystemClock.elapsedRealtime();
      byte[] d = get("https://musicbrainz.org/ws/2/" + what + "?fmt=json&limit=15&query=" + URLEncoder.encode(query, "UTF-8"), 3_000_000);
      if (d != null) { JSONArray l = new JSONObject(new String(d, StandardCharsets.UTF_8)).optJSONArray(list); return l == null ? new JSONArray() : l; }
      if (turn > 0) return new JSONArray();
      SystemClock.sleep(3000); // too busy: once more, later
    }
  }
  /** What is at this address, or null when there is nothing. */
  private static byte[] get(String address, int most) throws IOException {
    for (int hop = 0; hop < 6; hop++) {
      HttpURLConnection h = (HttpURLConnection) new URL(address.replaceFirst("^http:", "https:")).openConnection();
      try {
        h.setInstanceFollowRedirects(false); h.setConnectTimeout(12000); h.setReadTimeout(20000);
        h.setRequestProperty("User-Agent", AGENT); h.setRequestProperty("Accept", "*/*");
        int code = h.getResponseCode();
        if (code >= 300 && code < 400 && h.getHeaderField("Location") != null) { address = new URL(new URL(address), h.getHeaderField("Location")).toString(); continue; }
        if (code != 200) return null;
        try (InputStream in = h.getInputStream()) {
          ByteArrayOutputStream out = new ByteArrayOutputStream();
          byte[] b = new byte[16384];
          for (int n; (n = in.read(b)) > 0; ) { out.write(b, 0, n); if (out.size() > most) return null; }
          return out.toByteArray();
        }
      } finally { h.disconnect(); }
    }
    return null;
  }
}
