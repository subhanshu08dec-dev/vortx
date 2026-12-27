package app.vortx;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.util.Size;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Covers. Taken from the song's file, made small once and kept. A song without one gets its own drawn cover. */
final class Art {
  static final int SMALL = 300, BIG = 1200;

  static File file(Context c, String id, boolean big) throws IOException {
    Library.Song s = Library.songs.get(id);
    File dir = new File(c.getCacheDir(), "art3"), f = new File(dir, id + (big ? "-big" : "") + ".jpg"), found = Finder.have(c, id);
    if (found != null && big) return found;
    if (f.length() > 0) return f;
    dir.mkdirs();
    Bitmap b = found != null ? decode(null, found.getPath(), SMALL) : null;
    if (b == null && s != null) b = cover(c, s.uri(), big ? BIG : SMALL);
    if (b == null) b = drawn(s == null ? "VORTX" : clean(s.title), s == null ? "" : clean(s.artist), big ? 900 : SMALL);
    File part = File.createTempFile("art", null, dir);
    try (OutputStream out = new FileOutputStream(part)) { b.compress(Bitmap.CompressFormat.JPEG, 88, out); }
    if (!part.renameTo(f)) part.delete();
    return f;
  }

  private static Bitmap cover(Context c, Uri u, int size) {
    if (size == SMALL && Build.VERSION.SDK_INT >= 29) try { return soft(c.getContentResolver().loadThumbnail(u, new Size(size, size), null)); } catch (IOException | RuntimeException e) { /* tried another way below */ }
    MediaMetadataRetriever r = new MediaMetadataRetriever();
    try {
      r.setDataSource(c, u);
      byte[] d = r.getEmbeddedPicture();
      if (d != null) {
        Bitmap b = decode(d, null, size);
        if (b != null) return b;
      }
    } catch (RuntimeException e) { /* no picture inside */ } finally { try { r.release(); } catch (IOException | RuntimeException e) { /* closed */ } }
    if (size != SMALL && Build.VERSION.SDK_INT >= 29) try { return soft(c.getContentResolver().loadThumbnail(u, new Size(size, size), null)); } catch (IOException | RuntimeException e) { /* there is none */ }
    return null;
  }
  /** From bytes or from a file, as small as it may be for this size. */
  private static Bitmap decode(byte[] d, String path, int size) {
    BitmapFactory.Options o = new BitmapFactory.Options();
    o.inJustDecodeBounds = true;
    if (d != null) BitmapFactory.decodeByteArray(d, 0, d.length, o); else BitmapFactory.decodeFile(path, o);
    o.inSampleSize = 1; while (Math.min(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= size) o.inSampleSize *= 2;
    o.inJustDecodeBounds = false;
    return d != null ? BitmapFactory.decodeByteArray(d, 0, d.length, o) : BitmapFactory.decodeFile(path, o);
  }
  /** How big the picture inside a song's file is, 0 when there is none. */
  static int inside(Context c, Uri u) {
    MediaMetadataRetriever r = new MediaMetadataRetriever();
    try {
      r.setDataSource(c, u);
      byte[] d = r.getEmbeddedPicture();
      if (d == null) return 0;
      BitmapFactory.Options o = new BitmapFactory.Options();
      o.inJustDecodeBounds = true; BitmapFactory.decodeByteArray(d, 0, d.length, o);
      return Math.min(o.outWidth, o.outHeight);
    } catch (RuntimeException e) { return 0; } finally { try { r.release(); } catch (IOException | RuntimeException e) { /* closed */ } }
  }
  /** File names carry site names, brackets and underscores that do not belong on a cover. */
  private static String clean(String s) {
    String t = s.replace('_', ' ').replaceAll("(?i)\\b(?:www\\.)?[\\w-]+\\.(?:com|in|net|org|co|info|me|pk|cc|fm|mobi|guru|site|xyz|se|to)\\b", " ").replaceAll("(?i)[\\[(][^\\])]*(?:official|video|audio|lyric|kbps|hd|mp3)[^\\])]*[\\])]", " ").replaceAll("(?i)\\b\\d{2,3}\\s*kbps\\b", " ").replaceAll("\\s+", " ").replaceAll("^[\\s.\\-]+|[\\s.\\-]+$", "");
    return t.isEmpty() ? s : t;
  }
  /** Very large pictures are made smaller before they are kept. */
  static byte[] fit(byte[] d) throws IOException {
    if (d == null) return null;
    BitmapFactory.Options o = new BitmapFactory.Options();
    o.inJustDecodeBounds = true; BitmapFactory.decodeByteArray(d, 0, d.length, o);
    if (o.outWidth <= 0 || d.length < 900_000 && Math.max(o.outWidth, o.outHeight) <= 1600) return d;
    Bitmap b = decode(d, null, BIG);
    if (b == null) return d;
    float k = Math.min(1, (float) BIG / Math.min(b.getWidth(), b.getHeight()));
    if (k < 1) b = Bitmap.createScaledBitmap(b, Math.round(b.getWidth() * k), Math.round(b.getHeight() * k), true);
    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
    b.compress(Bitmap.CompressFormat.JPEG, 92, out);
    return out.toByteArray();
  }
  /** A new cover came: the kept pictures of this song are old. */
  static void forget(Context c, String id) { File dir = new File(c.getCacheDir(), "art3"); new File(dir, id + ".jpg").delete(); new File(dir, id + "-big.jpg").delete(); }
  /** Pictures that live in graphics memory cannot be saved to a file. */
  private static Bitmap soft(Bitmap b) { return Build.VERSION.SDK_INT >= 26 && b.getConfig() == Bitmap.Config.HARDWARE ? b.copy(Bitmap.Config.ARGB_8888, false) : b; }

  /**
   * A cover for a song that has none anywhere: soft lights in colours made from its name, a little grain, and the name set
   * large. Always the same for the same song.
   */
  private static Bitmap drawn(String title, String artist, int n) {
    int h = 7;
    for (int i = 0; i < title.length(); i++) h = h * 31 + title.charAt(i);
    h ^= h >>> 15; h *= 0x2c1b3c6d; h ^= h >>> 12; h &= 0x7fffffff;
    java.util.Random dice = new java.util.Random(h);
    float hue = h % 360, far = new float[] { 38, 150, 205, 320 }[dice.nextInt(4)];
    Bitmap b = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(b);
    c.drawColor(Color.HSVToColor(new float[] { hue, .78f, .30f }));
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
    for (int i = 0; i < 5; i++) {
      float x = n * (dice.nextFloat() * 1.1f - .05f), y = n * (i < 3 ? dice.nextFloat() * .75f : .75f + dice.nextFloat() * .4f), r = n * (.48f + dice.nextFloat() * .34f);
      int full = Color.HSVToColor(235, new float[] { (hue + (i % 2 == 0 ? dice.nextInt(34) : far + dice.nextInt(28))) % 360, .55f + dice.nextFloat() * .3f, i < 3 ? .95f : .45f });
      p.setShader(new android.graphics.RadialGradient(x, y, r, full, full & 0xffffff, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, n, n, p);
    }
    p.setShader(new LinearGradient(0, n * .35f, 0, n, 0, 0x8c000000, Shader.TileMode.CLAMP));
    c.drawRect(0, 0, n, n, p);
    p.setShader(null);
    if (n > SMALL) { Paint g = new Paint(); for (int i = 0; i < n * n / 26; i++) { g.setColor(dice.nextBoolean() ? 0x0dffffff : 0x0f000000); float x = dice.nextInt(n), y = dice.nextInt(n); c.drawRect(x, y, x + 1.6f, y + 1.6f, g); } }
    // The name, as large as it fits in at most four lines.
    float edge = n * .075f;
    android.text.TextPaint t = new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
    t.setColor(0xffffffff); t.setTypeface(android.graphics.Typeface.create("sans-serif-black", android.graphics.Typeface.NORMAL)); t.setLetterSpacing(-.025f);
    android.text.StaticLayout words = null;
    for (float size = n * .19f; size > n * .07f; size *= .92f) {
      t.setTextSize(size);
      words = android.text.StaticLayout.Builder.obtain(title, 0, title.length(), t, Math.round(n - edge * 2)).setLineSpacing(0, .92f).setIncludePad(false).setMaxLines(4).setEllipsize(android.text.TextUtils.TruncateAt.END).build();
      boolean whole = words.getHeight() < n * .62f && words.getLineCount() <= 4 && words.getEllipsisCount(words.getLineCount() - 1) == 0;
      for (String w : title.split(" ")) if (t.measureText(w) > n - edge * 2) whole = false;
      if (whole) break;
    }
    android.text.TextPaint s = new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
    s.setColor(0xccffffff); s.setTextSize(n * .052f); s.setTypeface(android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL));
    boolean who = !artist.isEmpty() && !artist.equals("<unknown>");
    c.save(); c.translate(edge, n - edge - words.getHeight() - (who ? n * .085f : 0)); words.draw(c); c.restore();
    if (who) c.drawText(android.text.TextUtils.ellipsize(artist, s, n - edge * 2, android.text.TextUtils.TruncateAt.END).toString(), edge, n - edge * 1.05f, s);
    return b;
  }
}
