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
 * Finds sharp covers by song name. Three places are asked, one after the other, until one has a good picture: Deezer's open
 * catalogue, MusicBrainz with the Cover Art Archive, and TheAudioDB. Never faster than they ask for, for personal use only.
 * Only the names of the song, the artist and the album are sent.
 */
final class Finder {
  private static final String AGENT = "VORTX/" + BuildConfig.VERSION_NAME + " ( https://github.com/" + BuildConfig.REPO + " )";
  private static final long AGAIN = 5L * 24 * 3600 * 1000;
  /** A cover inside the file that is at least this big is good enough. */
  private static final int SHARP = 800;
  private static final ArrayDeque<JSONObject> first = new ArrayDeque<>(), rest = new ArrayDeque<>();
  private static boolean busy, quick;
  static volatile boolean on = true, mobile = true;
  private static int did, of, fresh;

  private static SharedPreferences notes(Context c) { return c.getSharedPreferences("covers", 0); }
  private static File file(Context c, String key) { return new File(new File(c.getFilesDir(), "covers"), key.replaceAll("[^A-Za-z0-9_-]", "") + ".jpg"); }
  /** The found cover of a song, or null. */
  static File have(Context c, String id) { String k = notes(c).getString("of:" + id, null); File f = k == null ? null : file(c, k); return f != null && f.length() > 0 ? f : null; }

  /** The whole library, newest first. */
  static synchronized void all(Context c, String json) {
    rest.clear();
    try { JSONArray l = new JSONArray(json); for (int i = 0; i < l.length(); i++) rest.add(l.getJSONObject(i)); did = 0; fresh = 0; of = rest.size(); } catch (JSONException e) { Log.w("VORTX", "covers", e); }
    start(c);
  }
  /** One song now: the one that plays, or the one the person asked for. */
  static synchronized void one(Context c, String json, boolean asked) {
    try { first.add(new JSONObject(json).put("asked", asked)); } catch (JSONException e) { Log.w("VORTX", "cover", e); }
    start(c);
  }
  private static synchronized JSONObject take(Context c, boolean now) {
    JSONObject o = null;
    if (now) o = first.poll(); else if (on && free(c) && (o = rest.poll()) != null) did++;
    if (o == null) { if (now) quick = false; else busy = false; }
    return o;
  }
  private static synchronized void stop() { rest.clear(); }
  /** Two lanes, so the song that plays never waits for the long list. */
  private static void start(Context c) {
    if (!quick && !first.isEmpty()) { quick = true; lane(c, true); }
    if (!busy && !rest.isEmpty()) { busy = true; lane(c, false); }
  }
  private static void lane(Context c, boolean now) {
    Thread t = new Thread(() -> {
      for (JSONObject o; (o = take(c, now)) != null; ) {
        boolean asked = o.optBoolean("asked");
        String what;
        try { what = find(c, o, asked); } catch (IOException e) { what = "offline"; if (!now) stop(); } catch (JSONException | RuntimeException e) { Log.w("VORTX", "cover", e); what = "none"; }
        if ("new".equals(what)) fresh++;
        Main.cover(o.optString("k"), what, asked);
        if (!now) Main.covers(did, of, !rest.isEmpty(), fresh);
      }
    }, now ? "cover" : "covers");
    t.setPriority(Thread.MIN_PRIORITY);
    t.start();
  }
  private static boolean free(Context c) { ConnectivityManager m = c.getSystemService(ConnectivityManager.class); return m != null && m.getActiveNetwork() != null && (mobile || !m.isActiveNetworkMetered()); }
  /** Start over: songs without a find are looked up again. Found covers stay. */
  static void forget(Context c) { SharedPreferences n = notes(c); SharedPreferences.Editor e = n.edit(); for (String k : n.getAll().keySet()) if (!k.startsWith("of:") && !k.startsWith("at:")) e.remove(k); e.apply(); }

  private static String find(Context c, JSONObject o, boolean asked) throws IOException, JSONException {
    SharedPreferences n = notes(c);
    String k = o.getString("k");
    JSONArray ids = o.getJSONArray("ids");
    File f = file(c, k);
    boolean had = f.length() > 0;
    if (had && !asked) { boolean told = link(n, ids, k); return told ? "new" : "good"; }
    if (!asked && (n.getBoolean("fine2:" + k, false) || System.currentTimeMillis() - n.getLong("none3:" + k, 0) < AGAIN)) return "good";
    Library.Song s = ids.length() > 0 ? Library.songs.get(ids.getString(0)) : null;
    if (s != null && !had && Art.inside(c, s.uri()) >= SHARP) { n.edit().putBoolean("fine2:" + k, true).apply(); return "good"; }
    // Asked again for a cover that was already found: the next best one.
    int skip = had ? n.getInt("at:" + k, 0) + 1 : 0, i = 0;
    Lazy places = new Lazy(o.optString("t"), o.optString("a"), o.optString("al"), o.optDouble("d", 0));
    for (String at : places) {
      if (i++ < skip) continue;
      byte[] d = get(at, 6_000_000);
      if (d == null || size(d) < 480) continue;
      save(f, d);
      n.edit().putInt("at:" + k, i - 1).remove("none3:" + k).apply();
      link(n, ids, k);
      for (int j = 0; j < ids.length(); j++) Art.forget(c, ids.getString(j));
      Player.fresh(ids.toString());
      return "new";
    }
    if (places.failed == 3) throw new IOException("offline");
    if (!had && s != null && Art.inside(c, s.uri()) == 0) {
      String p = portrait(o.optString("a"));
      byte[] d = p == null ? null : get(p, 6_000_000);
      if (d != null && size(d) >= 480) {
        save(f, d);
        n.edit().putInt("at:" + k, -1).apply();
        link(n, ids, k);
        for (int j = 0; j < ids.length(); j++) Art.forget(c, ids.getString(j));
        Player.fresh(ids.toString());
        return "new";
      }
    }
    if (places.failed > 0) return "none"; // one of them did not answer: ask again another time
    if (had) n.edit().putInt("at:" + k, -1).apply(); else n.edit().putLong("none3:" + k, System.currentTimeMillis()).apply();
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

  /** Addresses of pictures, the best first. The next place is only asked when the one before had nothing of use. */
  private static final class Lazy implements Iterable<String> {
    private final String t, a, al;
    private final double d;
    int failed;
    Lazy(String t, String a, String al, double d) { this.t = t; this.a = a; this.al = al; this.d = d; }
    @Override public java.util.Iterator<String> iterator() {
      return new java.util.Iterator<>() {
        private final ArrayDeque<String> have = new ArrayDeque<>();
        private final Set<String> given = new HashSet<>();
        private int place;
        @Override public boolean hasNext() {
          while (have.isEmpty() && place < 3) {
            int p = place++;
            try {
              if (p == 0) for (String x : deezer(t, a, al, d)) add(x);
              else if (p == 1) for (String x : groups(t, a, al, d)) add("https://coverartarchive.org/release-group/" + x + "/front-1200");
              else for (String x : audioDb(t, a, al)) add(x);
            } catch (IOException | JSONException | RuntimeException e) { failed++; Log.w("VORTX", "place " + p, e); }
          }
          return !have.isEmpty();
        }
        private void add(String x) { if (given.add(x)) have.add(x); }
        @Override public String next() { return have.remove(); }
      };
    }
  }
  /**
   * Deezer: the album covers of songs with this name by this artist, 1000 points wide. In some countries, India among them, the
   * search for songs says how many there are and sends none. The search for artists answers there too, and an artist has a
   * list of albums and singles with their covers.
   */
  private static List<String> deezer(String title, String artist, String album, double dur) throws IOException, JSONException {
    Map<String, Double> best = new HashMap<>();
    boolean known = !words(artist).isEmpty();
    if (!closed) {
      JSONObject whole = json("https://api.deezer.com/search?limit=20&q=" + URLEncoder.encode(known ? "artist:" + quoted(artist) + " track:" + quoted(title) : (title + " " + album).trim(), "UTF-8"));
      JSONArray l = whole == null ? null : whole.optJSONArray("data");
      if (whole != null && whole.optInt("total") > 0 && (l == null || l.length() == 0)) closed = true;
      if (!closed && known && (l == null || l.length() == 0)) { whole = json("https://api.deezer.com/search?limit=20&q=" + URLEncoder.encode(title + " " + artist, "UTF-8")); l = whole == null ? null : whole.optJSONArray("data"); }
      songs(l, title, artist, album, dur, best);
    }
    if (best.isEmpty() && known) {
      JSONObject found = json("https://api.deezer.com/search/artist?limit=10&q=" + URLEncoder.encode(artist, "UTF-8"));
      JSONArray who = found == null ? null : found.optJSONArray("data");
      int tries = 0;
      for (int i = 0; who != null && i < who.length() && tries < 2 && best.isEmpty(); i++) {
        JSONObject w = who.getJSONObject(i);
        if (like(artist, w.optString("name")) < .75) continue;
        tries++;
        String at = "https://api.deezer.com/artist/" + w.optLong("id");
        JSONObject albums = json(at + "/albums?limit=300"), top = json(at + "/top?limit=100");
        JSONArray l = albums == null ? null : albums.optJSONArray("data");
        for (int j = 0; l != null && j < l.length(); j++) {
          JSONObject x = l.getJSONObject(j);
          double t = Math.max(like(title, x.optString("title")), words(album).isEmpty() ? 0 : like(album, x.optString("title")) + .3);
          if (t >= .6 && good(x.optString("cover_xl"))) best.merge(x.optString("cover_xl"), 3 * t + ("compile".equals(x.optString("record_type")) ? -2 : 0) - j * .001, Math::max);
        }
        songs(top == null ? null : top.optJSONArray("data"), title, artist, album, dur, best);
      }
    }
    List<String> out = new ArrayList<>(best.keySet());
    out.sort((x, y) -> Double.compare(best.get(y), best.get(x)));
    return out.size() > 5 ? out.subList(0, 5) : out;
  }
  private static volatile boolean closed;
  private static boolean good(String pic) { return pic.startsWith("https://") && !pic.contains("/cover//"); }
  private static JSONObject json(String address) throws IOException, JSONException { byte[] d = get(address, 3_000_000); return d == null ? null : new JSONObject(new String(d, StandardCharsets.UTF_8)); }
  private static void songs(JSONArray l, String title, String artist, String album, double dur, Map<String, Double> best) throws JSONException {
    boolean known = !words(artist).isEmpty();
    for (int i = 0; l != null && i < l.length(); i++) {
      JSONObject x = l.getJSONObject(i), al = x.optJSONObject("album"), ar = x.optJSONObject("artist");
      String pic = al == null ? "" : al.optString("cover_xl");
      double t = Math.max(like(title, x.optString("title")), like(title, x.optString("title_short"))), off = dur > 0 ? Math.abs(x.optDouble("duration", 0) - dur) : 99;
      boolean same = ar != null && like(artist, ar.optString("name")) > .5;
      if (!good(pic) || t < .55 || known && !same && off > 4 || !known && off > 3) continue;
      best.merge(pic, 3 * t + (same ? 2 : 0) + (off < 4 ? 3 : off < 12 ? 1 : 0) + (words(album).isEmpty() ? 0 : 4 * like(album, al.optString("title"))) - i * .1, Math::max);
    }
  }
  /** A song without any picture gets at least a sharp photo of its artist. */
  private static String portrait(String artist) throws IOException, JSONException {
    if (words(artist).isEmpty()) return null;
    JSONObject found = json("https://api.deezer.com/search/artist?limit=5&q=" + URLEncoder.encode(artist, "UTF-8"));
    JSONArray who = found == null ? null : found.optJSONArray("data");
    for (int i = 0; who != null && i < who.length(); i++) { JSONObject w = who.getJSONObject(i); String p = w.optString("picture_xl"); if (like(artist, w.optString("name")) > .75 && p.startsWith("https://") && !p.contains("/artist//")) return p; }
    return null;
  }
  /** TheAudioDB, with its open key. */
  private static List<String> audioDb(String title, String artist, String album) throws IOException, JSONException {
    List<String> out = new ArrayList<>();
    if (words(artist).isEmpty()) return out;
    String base = "https://www.theaudiodb.com/api/v1/json/123/", who = URLEncoder.encode(artist, "UTF-8");
    if (!words(album).isEmpty()) pics(base + "searchalbum.php?s=" + who + "&a=" + URLEncoder.encode(album, "UTF-8"), "album", "strAlbum", album, out);
    if (out.isEmpty()) pics(base + "searchtrack.php?s=" + who + "&t=" + URLEncoder.encode(title, "UTF-8"), "track", "strTrack", title, out);
    return out;
  }
  private static void pics(String address, String list, String name, String want, List<String> out) throws IOException, JSONException {
    byte[] d = get(address, 2_000_000);
    JSONArray l = d == null ? null : new JSONObject(new String(d, StandardCharsets.UTF_8)).optJSONArray(list);
    for (int i = 0; l != null && i < l.length() && out.size() < 3; i++) {
      JSONObject x = l.getJSONObject(i);
      if (like(want, x.optString(name)) < .55) continue;
      String p = x.optString("strAlbumThumbHQ", ""); if (!p.startsWith("https://")) p = x.optString("strAlbumThumb", ""); if (!p.startsWith("https://")) p = x.optString("strTrackThumb", "");
      if (p.startsWith("https://")) out.add(p);
      else if (list.equals("track") && !x.optString("idAlbum").isEmpty()) pics("https://www.theaudiodb.com/api/v1/json/123/album.php?m=" + x.optString("idAlbum"), "album", "strAlbum", x.optString("strAlbum"), out);
    }
  }

  /** The records this song may be on, the most likely one first. */
  private static List<String> groups(String title, String artist, String album, double dur) throws IOException, JSONException {
    Map<String, Double> best = new HashMap<>();
    if (!words(album).isEmpty() && !words(artist).isEmpty()) {
      JSONArray l = ask("release-group", "releasegroup:" + ways(album) + " AND artist:" + ways(artist), "release-groups");
      for (int i = 0; i < l.length(); i++) {
        JSONObject g = l.getJSONObject(i);
        double t = like(album, g.optString("title"));
        if (t > .6 && by(g, artist)) best.merge(g.getString("id"), 6 * t + kind(g) - i * .05, Math::max);
      }
    }
    if (best.isEmpty() && !words(title).isEmpty()) {
      boolean known = !words(artist).isEmpty();
      JSONArray l = ask("recording", known ? "recording:" + ways(title) + " AND artist:" + ways(artist) : "recording:\"" + words(title) + "\"" + (words(album).isEmpty() ? "" : " AND release:(" + words(album) + ")"), "recordings");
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
    return out.size() > 5 ? out.subList(0, 5) : out;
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
  /** Names written with signs: KR$NA is KRSNA, P!nk is Pink. */
  private static String said(String s) { return s.replace('$', 's').replace('@', 'a').replaceAll("(?<=\\p{L})!(?=\\p{L})", "i").replaceAll("(?<=\\p{L})0(?=\\p{L})", "o"); }
  /** The same name, in quotes, for a search. */
  private static String quoted(String s) { return "\"" + s.replaceAll("[\"\\\\]", " ").trim() + "\""; }
  /** Every way to write a name, for MusicBrainz. */
  private static String ways(String s) { String p = plain(s), q = plain(said(s)); return "(" + quoted(s) + " OR (" + p + ")" + (q.equals(p) ? "" : " OR " + quoted(q)) + ")"; }
  /** How much two names have in common, 0 to 1. */
  private static double like(String a, String b) { return Math.max(near(a, b), near(said(a), said(b))); }
  private static double near(String a, String b) {
    a = plain(a); b = plain(b.replaceAll("\\s*[(\\[].*$", "").isEmpty() ? b : b.replaceAll("\\s*[(\\[].*$", ""));
    if (a.isEmpty() || b.isEmpty()) return 0;
    if (a.replace(" ", "").equals(b.replace(" ", ""))) return 1;
    Set<String> x = new HashSet<>(Arrays.asList(a.split(" "))), y = new HashSet<>(Arrays.asList(b.split(" "))), all = new HashSet<>(x);
    all.addAll(y); x.retainAll(y);
    return (double) x.size() / all.size();
  }

  private static long last;
  private static synchronized JSONArray ask(String what, String query, String list) throws IOException, JSONException {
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
  static byte[] get(String address, int most) throws IOException {
    for (int hop = 0; hop < 6; hop++) {
      HttpURLConnection h = (HttpURLConnection) new URL(address.replaceFirst("^http:", "https:")).openConnection();
      try {
        h.setInstanceFollowRedirects(false); h.setConnectTimeout(12000); h.setReadTimeout(20000);
        h.setRequestProperty("User-Agent", AGENT); h.setRequestProperty("Lrclib-Client", AGENT); h.setRequestProperty("Accept", "*/*");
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
