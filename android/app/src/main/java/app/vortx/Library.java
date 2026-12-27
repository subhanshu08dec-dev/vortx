package app.vortx;

import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Log;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The songs on this phone, as Android's own media list knows them. Nothing is copied or changed. */
final class Library {
  static final class Song {
    final long id;
    final String title, artist, album;
    Song(long id, String title, String artist, String album) { this.id = id; this.title = title; this.artist = artist; this.album = album; }
    Uri uri() { return ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id); }
  }
  /** By the id the page uses: "m-" and the number. */
  static volatile Map<String, Song> songs = new LinkedHashMap<>();
  private static File file(Context c) { return new File(c.getFilesDir(), "songs.json"); }

  /** The list from last time, so the app is full from the first picture. */
  static String last(Context c) {
    try {
      String text = new String(Files.readAllBytes(file(c).toPath()), StandardCharsets.UTF_8);
      if (songs.isEmpty()) learn(new JSONArray(text));
      return text;
    } catch (IOException | JSONException e) { return ""; }
  }
  private static void learn(JSONArray list) throws JSONException {
    Map<String, Song> all = new LinkedHashMap<>();
    for (int i = 0; i < list.length(); i++) {
      JSONObject o = list.getJSONObject(i);
      all.put("m-" + o.getLong("id"), new Song(o.getLong("id"), o.optString("title"), o.optString("artist"), o.optString("album")));
    }
    songs = all;
  }

  static String scan(Context c) {
    List<String> want = new ArrayList<>(List.of("_id", "title", "artist", "album", "album_id", "album_artist", "track", "year", "duration", "_size", "date_added", "mime_type", "_display_name"));
    if (Build.VERSION.SDK_INT >= 29) want.add("relative_path");
    if (Build.VERSION.SDK_INT >= 30) { want.add("genre"); want.add("bitrate"); }
    JSONArray out = new JSONArray();
    try (Cursor q = c.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, want.toArray(new String[0]), "is_music != 0 AND duration >= 15000", null, "date_added DESC")) {
      while (q != null && q.moveToNext()) {
        JSONObject o = new JSONObject();
        long dur = number(q, "duration"), size = number(q, "_size"), rate = number(q, "bitrate");
        String path = text(q, "relative_path").replaceAll("/+$", ""), type = text(q, "mime_type"), name = text(q, "_display_name");
        o.put("id", number(q, "_id")); o.put("title", text(q, "title")); o.put("artist", text(q, "artist")); o.put("album", text(q, "album")); o.put("albumId", number(q, "album_id"));
        o.put("albumArtist", text(q, "album_artist")); o.put("track", number(q, "track")); o.put("year", number(q, "year")); o.put("dur", dur / 1000.0); o.put("added", number(q, "date_added") * 1000);
        o.put("kbps", Math.round((rate > 0 ? rate : dur > 0 ? size * 8000.0 / dur : 0) / 1000.0)); o.put("genre", text(q, "genre")); o.put("folder", path.substring(path.lastIndexOf('/') + 1));
        o.put("fmt", type.equals("audio/mpeg") || name.toLowerCase().endsWith(".mp3") ? "MP3" : name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toUpperCase() : "");
        out.put(o);
      }
      learn(out);
      String text = out.toString();
      Files.write(file(c).toPath(), text.getBytes(StandardCharsets.UTF_8));
      return text;
    } catch (JSONException | IOException | RuntimeException e) { Log.w("VORTX", "scan", e); return "[]"; }
  }
  private static String text(Cursor q, String name) { int i = q.getColumnIndex(name); String s = i < 0 ? null : q.getString(i); return s == null ? "" : s.trim(); }
  private static long number(Cursor q, String name) { int i = q.getColumnIndex(name); return i < 0 || q.isNull(i) ? 0 : q.getLong(i); }
}
