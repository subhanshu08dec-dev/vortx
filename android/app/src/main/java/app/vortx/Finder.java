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
  static final String AGENT = "VORTX/" + BuildConfig.VERSION_NAME + " ( https://github.com/" + BuildConfig.REPO + " )";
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
    tidy(c);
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
  static void forget(Context c) { SharedPreferences n = notes(c); SharedPreferences.Editor e = n.edit(); for (String k : n.getAll().keySet()) if (!k.startsWith("of:") && !k.startsWith("at:") && !k.startsWith("hand:") && !k.startsWith("tidy")) e.remove(k); e.apply(); }

  private static String find(Context c, JSONObject o, boolean asked) throws IOException, JSONException {
    SharedPreferences n = notes(c);
    String k = o.getString("k");
    JSONArray ids = o.getJSONArray("ids");
    File f = file(c, k);
    boolean had = f.length() > 0;
    if (had && n.getBoolean("hand:" + k, false) && !asked) { link(n, ids, k); return "good"; }
    if (had && !asked) { boolean told = link(n, ids, k); return told ? "new" : "good"; }
    if (!asked && (n.getBoolean("fine2:" + k, false) || System.currentTimeMillis() - n.getLong("none4:" + k, 0) < AGAIN)) return "good";
    Library.Song s = ids.length() > 0 ? Library.songs.get(ids.getString(0)) : null;
    if (s != null && !had && Art.inside(c, s.uri()) >= SHARP) { n.edit().putBoolean("fine2:" + k, true).apply(); return "good"; }
    // Asked again for a cover that was already found: the next best one.
    int skip = had ? n.getInt("at:" + k, 0) + 1 : 0, i = 0;
    Lazy places = new Lazy(o);
    for (String at : places) {
      if (i++ < skip) continue;
      byte[] d = get(at, 6_000_000);
      if (d == null || size(d) < 480) continue;
      save(f, d);
      n.edit().putInt("at:" + k, i - 1).remove("none4:" + k).apply();
      link(n, ids, k);
      for (int j = 0; j < ids.length(); j++) Art.forget(c, ids.getString(j));
      Player.fresh(ids.toString());
      return "new";
    }
    if (places.failed == 4) throw new IOException("offline");
    if (places.failed > 0) return "none"; // one of them did not answer: ask again another time
    if (had) n.edit().putInt("at:" + k, -1).apply(); else n.edit().putLong("none4:" + k, System.currentTimeMillis()).apply();
    return "none";
  }
  /** A picture the person picked. Throws when it is no picture or a tiny one. */
  static void take(Context c, JSONObject o, byte[] d) throws IOException, JSONException {
    if (d == null || size(d) < 240) throw new IOException("small");
    String k = o.getString("k");
    JSONArray ids = o.getJSONArray("ids");
    save(file(c, k), d);
    notes(c).edit().putInt("at:" + k, 0).putBoolean("hand:" + k, true).apply();
    link(notes(c), ids, k);
    for (int j = 0; j < ids.length(); j++) Art.forget(c, ids.getString(j));
    Player.fresh(ids.toString());
    Main.cover(k, "new", false);
  }
  /** No cover found and none inside the file. */
  static boolean bare(Context c, JSONObject o) {
    JSONArray ids = o.optJSONArray("ids");
    String k = o.optString("k"), id = ids == null ? "" : ids.optString(0);
    if (file(c, k).length() > 0) return false;
    SharedPreferences n = notes(c);
    if (n.contains("in:" + k)) return n.getInt("in:" + k, 0) == 0;
    Library.Song s = Library.songs.get(id);
    int in = s == null ? 0 : Art.inside(c, s.uri());
    n.edit().putInt("in:" + k, in).apply();
    return in == 0;
  }
  /** Version 1.3 used photos of the artists as covers. They go, and those songs are looked up again. */
  static void tidy(Context c) {
    SharedPreferences n = notes(c);
    if (n.getBoolean("tidy14", false)) return;
    SharedPreferences.Editor e = n.edit().putBoolean("tidy14", true);
    for (Map.Entry<String, ?> x : n.getAll().entrySet()) if (x.getKey().startsWith("at:") && Integer.valueOf(-1).equals(x.getValue())) {
      String k = x.getKey().substring(3);
      file(c, k).delete(); e.remove(x.getKey());
      for (Map.Entry<String, ?> y : n.getAll().entrySet()) if (y.getKey().startsWith("of:") && k.equals(y.getValue())) { e.remove(y.getKey()); Art.forget(c, y.getKey().substring(3)); }
    }
    e.apply();
  }
  /** True when a song of this album did not have the cover yet. */
  private static boolean link(SharedPreferences n, JSONArray ids, String k) throws JSONException {
    SharedPreferences.Editor e = n.edit();
    boolean some = false;
    for (int i = 0; i < ids.length(); i++) if (!k.equals(n.getString("of:" + ids.getString(i), null))) { e.putString("of:" + ids.getString(i), k); some = true; }
    if (some) e.apply();
    return some;
  }
  static int size(byte[] d) { BitmapFactory.Options b = new BitmapFactory.Options(); b.inJustDecodeBounds = true; BitmapFactory.decodeByteArray(d, 0, d.length, b); return Math.min(b.outWidth, b.outHeight); }
  private static void save(File f, byte[] d) throws IOException {
    File dir = f.getParentFile();
    dir.mkdirs();
    File part = File.createTempFile("cover", null, dir);
    try (OutputStream out = new FileOutputStream(part)) { out.write(d); }
    if (!part.renameTo(f)) part.delete();
  }

  /** Addresses of pictures, the best first. The next place is only asked when the one before had nothing of use. */
  private static final class Lazy implements Iterable<String> {
    private final String al;
    private final List<String> ts, as;
    private final double d;
    int failed;
    private final List<String> codes = new ArrayList<>();
    Lazy(JSONObject o) { ts = list(o, "ts", "t"); as = list(o, "as", "a"); al = o.optString("al"); d = o.optDouble("d", 0); }
    private static List<String> list(JSONObject o, String all, String one) {
      List<String> l = new ArrayList<>();
      JSONArray x = o.optJSONArray(all);
      for (int i = 0; x != null && i < x.length(); i++) if (!words(x.optString(i)).isEmpty()) l.add(x.optString(i));
      if (l.isEmpty()) l.add(o.optString(one));
      return l;
    }
    @Override public java.util.Iterator<String> iterator() {
      return new java.util.Iterator<>() {
        private final ArrayDeque<String> have = new ArrayDeque<>();
        private final Set<String> given = new HashSet<>();
        private int place;
        @Override public boolean hasNext() {
          while (have.isEmpty() && place < 4) {
            int p = place++;
            try {
              if (p == 0) for (String x : deezer(ts, as, al, d)) add(x);
              else if (p == 1) {
                // Slow, one question a second. So only the likely pairs of name and artist, until one is known there.
                List<String> l = new ArrayList<>();
                for (int i = 0; i < 4 && l.isEmpty(); i++) if (i % 2 < ts.size() && i / 2 < as.size() && (i < 3 || as.size() > 1)) l = groups(ts.get(i % 2), as.get(i / 2), i == 0 ? al : "", d, codes);
                for (String x : l) add("https://coverartarchive.org/release-group/" + x + "/front-1200");
              }
              else if (p == 2) for (String x : byCode(ts.get(0), as.get(0), al, codes)) add(x);
              else for (int i = 0; i < as.size() && i < 2 && have.isEmpty(); i++) for (String x : audioDb(ts.get(0), as.get(i), al)) add(x);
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
  private static List<String> deezer(List<String> ts, List<String> as, String album, double dur) throws IOException, JSONException {
    Map<String, Double> best = new HashMap<>();
    for (int i = 0; !closed && i < 3 && best.isEmpty(); i++) {
      String title = ts.get(i == 1 && ts.size() > 1 ? 1 : 0), artist = as.get(i == 2 && as.size() > 1 ? 1 : 0);
      if (i == 1 && ts.size() < 2 || i == 2 && as.size() < 2) continue;
      boolean known = !words(artist).isEmpty();
      JSONObject whole = json("https://api.deezer.com/search?limit=20&q=" + URLEncoder.encode(known ? "artist:" + quoted(artist) + " track:" + quoted(title) : (title + " " + album).trim(), "UTF-8"));
      JSONArray l = whole == null ? null : whole.optJSONArray("data");
      if (whole != null && whole.optInt("total") > 0 && (l == null || l.length() == 0)) closed = true;
      if (!closed && known && (l == null || l.length() == 0)) { whole = json("https://api.deezer.com/search?limit=20&q=" + URLEncoder.encode(title + " " + artist, "UTF-8")); l = whole == null ? null : whole.optJSONArray("data"); if (whole != null && whole.optInt("total") > 0 && (l == null || l.length() == 0)) closed = true; }
      songs(l, title, artist, album, dur, best);
    }
    // Everyone who may have made the song, one after the other, until one has it.
    for (int i = 0; i < as.size() && best.isEmpty(); i++) {
      String artist = as.get(i);
      if (words(artist).isEmpty()) continue;
      int tries = 0;
      for (long id : artists(artist)) {
        if (tries++ > 1 || !best.isEmpty()) break;
        List<Work> all = works(id);
        for (int j = 0; j < all.size(); j++) {
          Work w = all.get(j);
          double t = 0, off = w.dur > 0 && dur > 0 ? Math.abs(w.dur - dur) : 99, al = words(album).isEmpty() ? 0 : like(album, w.album);
          for (String x : ts) t = Math.max(t, like(x, w.title));
          // The song itself, or a single or an album of that name.
          if (t < .6 && al < .8 || w.dur > 0 && t >= .6 && t < .85 && off > 15) continue;
          best.merge(w.pic, 3 * t + 3 * al + (off < 4 ? 3 : off < 12 ? 1 : 0) - (w.mixed ? 3 : 0) - j * .001, Math::max);
        }
      }
    }
    List<String> out = new ArrayList<>(best.keySet());
    out.sort((x, y) -> Double.compare(best.get(y), best.get(x)));
    return out.size() > 5 ? out.subList(0, 5) : out;
  }
  private static final class Work { String title, album, pic; double dur; boolean mixed; }
  /** A library has many songs by the same people, so what they made is kept while the app is open. */
  private static <K, V> Map<K, V> shelf(int most) { return java.util.Collections.synchronizedMap(new java.util.LinkedHashMap<K, V>(16, .75f, true) { @Override protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > most; } }); }
  private static final Map<String, List<Long>> known = shelf(300);
  private static final Map<Long, List<Work>> made = shelf(40);
  private static List<Long> artists(String name) throws IOException, JSONException {
    String key = words(name);
    List<Long> l = known.get(key);
    if (l != null) return l;
    JSONObject found = json("https://api.deezer.com/search/artist?limit=15&q=" + URLEncoder.encode(name, "UTF-8"));
    JSONArray who = found == null ? null : found.optJSONArray("data");
    l = new ArrayList<>();
    for (int i = 0; who != null && i < who.length(); i++) { JSONObject w = who.getJSONObject(i); if (like(name, w.optString("name")) >= .75) l.add(w.optLong("id")); }
    if (found != null) known.put(key, l);
    return l;
  }
  private static List<Work> works(long id) throws IOException, JSONException {
    List<Work> l = made.get(id);
    if (l != null) return l;
    l = new ArrayList<>();
    String at = "https://api.deezer.com/artist/" + id;
    JSONObject top = json(at + "/top?limit=100");
    JSONArray x = top == null ? null : top.optJSONArray("data");
    for (int i = 0; x != null && i < x.length(); i++) {
      JSONObject o = x.getJSONObject(i), al = o.optJSONObject("album");
      if (al == null || !good(al.optString("cover_xl"))) continue;
      Work w = new Work(); w.title = o.optString("title"); w.album = al.optString("title"); w.pic = al.optString("cover_xl"); w.dur = o.optDouble("duration", 0); l.add(w);
    }
    boolean some = top != null;
    for (int from = 0; from < 900; from += 300) {
      JSONObject all = json(at + "/albums?limit=300&index=" + from);
      x = all == null ? null : all.optJSONArray("data");
      some |= all != null;
      for (int i = 0; x != null && i < x.length(); i++) {
        JSONObject o = x.getJSONObject(i);
        if (!good(o.optString("cover_xl"))) continue;
        Work w = new Work(); w.title = w.album = o.optString("title"); w.pic = o.optString("cover_xl"); w.mixed = "compile".equals(o.optString("record_type")); l.add(w);
      }
      if (all == null || all.optInt("total") <= from + 300) break;
    }
    if (some) made.put(id, l);
    return l;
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

  /** Deezer again, by the number printed on the record or the code of the recording. Both come from MusicBrainz. */
  private static List<String> byCode(String title, String artist, String album, List<String> songs) throws IOException, JSONException {
    List<String> out = new ArrayList<>();
    for (String x : songs) {
      if (out.size() > 2) break;
      JSONObject t = json("https://api.deezer.com/track/isrc:" + x), al = t == null ? null : t.optJSONObject("album");
      if (al != null && good(al.optString("cover_xl"))) out.add(al.optString("cover_xl"));
    }
    if (!out.isEmpty() || words(artist).isEmpty()) return out;
    String name = words(album).isEmpty() ? title : album;
    JSONArray l = ask("release", "release:" + ways(name) + " AND artist:" + ways(artist), "releases");
    int tries = 0;
    for (int i = 0; i < l.length() && tries < 4 && out.isEmpty(); i++) {
      JSONObject x = l.getJSONObject(i);
      String code = x.optString("barcode").replaceAll("[^0-9]", "");
      if (code.length() < 11 || like(name, x.optString("title")) < .6 || !by(x, artist)) continue;
      tries++;
      JSONObject al = json("https://api.deezer.com/album/upc:" + code);
      if (al != null && good(al.optString("cover_xl"))) out.add(al.optString("cover_xl"));
    }
    return out;
  }
  /** The records this song may be on, the most likely one first. codes gets the codes of the recordings. */
  private static List<String> groups(String title, String artist, String album, double dur, List<String> codes) throws IOException, JSONException {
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
        JSONArray isrc = r.optJSONArray("isrcs");
        for (int j = 0; isrc != null && j < isrc.length() && codes.size() < 5; j++) { String x = isrc.optString(j); if (x.matches("[A-Z0-9]{12}") && !codes.contains(x)) codes.add(x); }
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
    double typo = spelled(a.replace(" ", ""), b.replace(" ", ""));
    if (typo >= .84) return typo;
    Set<String> x = new HashSet<>(Arrays.asList(a.split(" "))), y = new HashSet<>(Arrays.asList(b.split(" "))), all = new HashSet<>(x);
    all.addAll(y); x.retainAll(y);
    return (double) x.size() / all.size();
  }

  /** Names from other alphabets are spelled in many ways: Kesariya and Kesaria, Channa and Chana. 1 is the same, 0 nothing alike. */
  private static double spelled(String a, String b) {
    int n = a.length(), m = b.length(), most = Math.max(n, m);
    if (most > 60 || Math.min(n, m) < 6 || Math.abs(n - m) > most * .2) return 0;
    int[] row = new int[m + 1];
    for (int j = 0; j <= m; j++) row[j] = j;
    for (int i = 1; i <= n; i++) {
      int left = row[0]; row[0] = i;
      for (int j = 1; j <= m; j++) { int up = row[j]; row[j] = Math.min(Math.min(up, row[j - 1]) + 1, left + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1)); left = up; }
    }
    return 1 - (double) row[m] / most;
  }

  /* The open library wants at most one question a second from everything here together. What the person searches for goes first. */
  private static final Object pace = new Object();
  private static final java.util.concurrent.atomic.AtomicInteger urgent = new java.util.concurrent.atomic.AtomicInteger();
  private static long last;
  private static byte[] ask(String path, boolean now) throws IOException {
    while (!now && urgent.get() > 0) SystemClock.sleep(200);
    synchronized (pace) { long wait = last + 1150 - SystemClock.elapsedRealtime(); if (wait > 0) SystemClock.sleep(wait); last = SystemClock.elapsedRealtime(); }
    return get("https://musicbrainz.org/ws/2/" + path, 6_000_000);
  }
  private static JSONArray ask(String what, String query, String list) throws IOException, JSONException {
    for (int turn = 0; ; turn++) {
      byte[] d = ask(what + "?fmt=json&limit=15&query=" + URLEncoder.encode(query, "UTF-8"), false);
      if (d != null) { JSONArray l = new JSONObject(new String(d, StandardCharsets.UTF_8)).optJSONArray(list); return l == null ? new JSONArray() : l; }
      if (turn > 0) return new JSONArray();
      SystemClock.sleep(3000); // too busy: once more, later
    }
  }
  /** Artists, albums and songs for the search page. Null when the library is too busy even after a few tries. */
  static String library(String path) throws IOException {
    if (!path.matches("(?:artist|release-group|release)(?:/[0-9a-f-]{36})?\\?[A-Za-z0-9=&%+._|*-]+")) return null;
    urgent.incrementAndGet();
    try { for (int turn = 0; turn < 4; turn++) { if (turn > 0) SystemClock.sleep(700L * turn); byte[] d = ask(path, true); if (d != null) return new String(d, StandardCharsets.UTF_8); } return null; } finally { urgent.decrementAndGet(); }
  }
  /** The address of an album's cover, or of an artist's photo, by name. Null when nothing fits well. */
  static String face(String name, String artist, boolean person) throws IOException, JSONException {
    JSONObject j = json("https://api.deezer.com/search/" + (person ? "artist" : "album") + "?limit=10&q=" + URLEncoder.encode(person ? name : name + " " + artist.split(",| & | feat")[0], "UTF-8"));
    JSONArray l = j == null ? null : j.optJSONArray("data");
    for (int i = 0; l != null && i < l.length(); i++) {
      JSONObject x = l.getJSONObject(i), who = x.optJSONObject("artist");
      String pic = person ? x.optString("picture_xl") : x.optString("cover_xl");
      if (!pic.startsWith("https://") || pic.contains("/cover//") || pic.contains("/artist//")) continue;
      if (like(person ? x.optString("name") : x.optString("title").replaceAll("\\s*[(\\[].*$", ""), name.replaceAll("\\s*[(\\[].*$", "")) < .82) continue;
      if (!person) { double best = 0; for (String a : artist.split(",| & | feat\\.? ")) best = Math.max(best, who == null ? 0 : like(who.optString("name"), a.trim())); if (best < .7 && !(who != null && who.optString("name").equals("Various Artists"))) continue; }
      return pic;
    }
    return null;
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
