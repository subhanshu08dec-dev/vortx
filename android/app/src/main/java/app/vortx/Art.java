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
    File dir = new File(c.getCacheDir(), "art"), f = new File(dir, id + (big ? "-big" : "") + ".jpg"), found = Finder.have(c, id);
    if (found != null && big) return found;
    if (f.length() > 0) return f;
    dir.mkdirs();
    Bitmap b = found != null ? decode(null, found.getPath(), SMALL) : null;
    if (b == null && s != null) b = cover(c, s.uri(), big ? BIG : SMALL);
    if (b == null) b = drawn(s == null ? id : (s.album.isEmpty() ? s.title : s.album) + s.artist, big ? 700 : SMALL);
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
  /** A new cover came: the kept pictures of this song are old. */
  static void forget(Context c, String id) { File dir = new File(c.getCacheDir(), "art"); new File(dir, id + ".jpg").delete(); new File(dir, id + "-big.jpg").delete(); }
  /** Pictures that live in graphics memory cannot be saved to a file. */
  private static Bitmap soft(Bitmap b) { return Build.VERSION.SDK_INT >= 26 && b.getConfig() == Bitmap.Config.HARDWARE ? b.copy(Bitmap.Config.ARGB_8888, false) : b; }

  /** Rings of colour, always the same for the same name. */
  private static Bitmap drawn(String name, int n) {
    int h = 7;
    for (int i = 0; i < name.length(); i++) h = h * 31 + name.charAt(i);
    h &= 0x7fffffff;
    float hue = h % 360, k = n / 480f;
    Bitmap b = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(b);
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    p.setShader(new LinearGradient(0, 0, n, n, Color.HSVToColor(new float[] { hue, .62f, .88f }), Color.HSVToColor(new float[] { (hue + 48) % 360, .82f, .42f }), Shader.TileMode.CLAMP));
    c.drawRect(0, 0, n, n, p);
    p.setShader(null);
    float x = (120 + (h >> 3) % 97 / 97f * 240) * k, y = (200 + (h >> 9) % 97 / 97f * 160) * k;
    for (int i = 7; i > 0; i--) { p.setColor(Color.HSVToColor(128, new float[] { (hue + i * 13) % 360, .72f, .35f + i * .08f })); c.drawCircle(x, y, i * 46 * k, p); }
    return b;
  }
}
