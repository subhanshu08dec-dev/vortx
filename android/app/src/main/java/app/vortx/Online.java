package app.vortx;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.MalformedURLException;
import java.net.URL;
import java.nio.file.Files;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Songs from the external media sources the person connected, and the way to those sources. Player plays them like any other
 * song. What a source may do is decided here once more, whatever the page says: only https, only the servers it named, only
 * public ones, no cookies, no login, a limit on size.
 */
final class Online {
  static final class Song {
    final String id, title, artist, album, art, url;
    Song(JSONObject o) { id = o.optString("id"); title = o.optString("title"); artist = o.optString("artist"); album = o.optString("album"); art = o.optString("art"); url = o.optString("url"); }
    Uri uri() { return Uri.parse(url); }
  }
  private static final Map<String, Song> songs = new ConcurrentHashMap<>();
  static Song get(String id) { return songs.get(id); }
  /** A song Player can play, or null. A source that is switched off has no address here. */
  static Song playable(String id) { Song s = songs.get(id); return s != null && s.url.startsWith("https://") ? s : null; }

  static void know(String json) {
    try {
      JSONArray l = new JSONArray(json);
      for (int i = 0; i < l.length(); i++) { Song s = new Song(l.getJSONObject(i)); if (s.id.matches("x-[a-z0-9]{2,24}-[A-Za-z0-9_-]{1,40}|[ycap]-[A-Za-z0-9_-]{6,40}")) songs.put(s.id, s); }
    } catch (JSONException e) { Log.w("VORTX", "know", e); }
  }

  /** The picture of a song, fetched once and kept in the cache. */
  static File cover(Context c, String id, boolean big) throws IOException {
    File dir = new File(c.getCacheDir(), "net"), f = new File(dir, id + (big ? "-big" : "") + ".jpg");
    if (f.length() > 0) return f;
    Song s = songs.get(id);
    if (s == null) throw new IOException("no picture");
    byte[] d = big && s.art.endsWith("/front-500") ? Finder.get(s.art.replace("/front-500", "/front-1200"), 8_000_000) : null;
    if (d == null && s.art.startsWith("https://")) d = Finder.get(s.art, 8_000_000);
    // a: an album, p: an artist. Without a picture in the open archive it is looked for by name, and drawn when there is none.
    boolean named = id.startsWith("a-") || id.startsWith("p-");
    if (d == null && named) try { String x = Finder.face(s.title, s.artist, id.startsWith("p-")); if (x != null) d = Finder.get(x, 8_000_000); } catch (JSONException e) { Log.w("VORTX", "face", e); }
    if (d == null && named) { ByteArrayOutputStream o = new ByteArrayOutputStream(); Art.drawn(s.title, s.artist, big ? 900 : Art.SMALL).compress(Bitmap.CompressFormat.JPEG, 88, o); d = o.toByteArray(); }
    if (d == null) throw new IOException("no picture");
    BitmapFactory.Options o = new BitmapFactory.Options();
    o.inJustDecodeBounds = true; BitmapFactory.decodeByteArray(d, 0, d.length, o);
    int most = big ? 1000 : 320;
    o.inSampleSize = 1; while (Math.min(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= most) o.inSampleSize *= 2;
    o.inJustDecodeBounds = false;
    Bitmap b = BitmapFactory.decodeByteArray(d, 0, d.length, o);
    if (b == null) throw new IOException("no picture");
    // Some of YouTube's pictures are 4:3 with black bars above and below the wide one.
    int w = b.getWidth(), t = b.getHeight();
    if (id.startsWith("y-") && w * 3 == t * 4) b = Bitmap.createBitmap(b, 0, (t - w * 9 / 16) / 2, w, w * 9 / 16);
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    b.compress(Bitmap.CompressFormat.JPEG, 90, out);
    dir.mkdirs();
    File part = File.createTempFile("net", null, dir);
    Files.write(part.toPath(), out.toByteArray());
    if (!part.renameTo(f)) part.delete();
    return f;
  }

  /** Asks a server for text. Answers with {"code":200,"text":"…"} or {"error":"offline"}, {"error":"host"}, {"error":"odd"}. */
  static String ask(String address, List<String> servers) {
    JSONObject a = new JSONObject();
    try {
      try {
        for (int hop = 0; ; hop++) {
          URL u = new URL(address);
          if (hop > 4 || !allowed(u, servers)) return a.put("error", "host").toString();
          HttpURLConnection h = (HttpURLConnection) u.openConnection();
          try {
            h.setInstanceFollowRedirects(false); h.setConnectTimeout(12000); h.setReadTimeout(15000);
            h.setRequestProperty("User-Agent", Finder.AGENT); h.setRequestProperty("Accept", "application/json, text/plain;q=0.9");
            int code = h.getResponseCode();
            if (code >= 300 && code < 400 && h.getHeaderField("Location") != null) { address = new URL(u, h.getHeaderField("Location")).toString(); continue; }
            a.put("code", code);
            if (code != 200) return a.toString();
            try (InputStream in = h.getInputStream()) {
              ByteArrayOutputStream out = new ByteArrayOutputStream();
              byte[] b = new byte[16384];
              for (int n; (n = in.read(b)) > 0; ) { out.write(b, 0, n); if (out.size() > 3_000_000) return new JSONObject().put("error", "odd").toString(); }
              return a.put("text", out.toString("UTF-8")).toString();
            }
          } finally { h.disconnect(); }
        }
      } catch (MalformedURLException e) { return a.put("error", "host").toString(); } catch (IOException | RuntimeException e) { Log.w("VORTX", "ask", e); return a.put("error", "offline").toString(); }
    } catch (JSONException e) { return "{\"error\":\"odd\"}"; }
  }
  private static boolean allowed(URL u, List<String> servers) throws IOException {
    String host = u.getHost().toLowerCase(Locale.ROOT);
    if (!"https".equals(u.getProtocol()) || u.getUserInfo() != null || u.getPort() != -1 || !host.matches("(?:[a-z0-9-]+\\.)+[a-z][a-z0-9-]+")) return false;
    boolean named = false;
    for (String s : servers) named |= s.startsWith("*.") ? host.endsWith(s.substring(1)) : host.equals(s);
    if (!named) return false;
    // A public name must not lead into the person's own home network.
    for (InetAddress x : InetAddress.getAllByName(host)) if (x.isLoopbackAddress() || x.isSiteLocalAddress() || x.isLinkLocalAddress() || x.isAnyLocalAddress() || x.isMulticastAddress() || x.getAddress().length == 16 && (x.getAddress()[0] & 0xfe) == 0xfc) return false;
    return true;
  }
}
