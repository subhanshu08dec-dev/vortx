package app.vortx;

import android.content.Context;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;
import android.os.Process;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/**
 * Listens through a song once, much faster than it plays and with the lowest priority, and writes down a hundred times a second
 * how loud its low and its high notes are. The page makes the light of the cover from exactly that. About 48 KB for a song, kept
 * for the next time.
 */
final class Pulse {
  private static final int STEPS = 100;
  private static final long MOST = 15L * 60 * 1_000_000;
  private static final ExecutorService one = Executors.newSingleThreadExecutor((job) -> new Thread(() -> { Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); job.run(); }, "pulse"));
  /** Only the newest question counts. Whatever is still being read for an older one stops. */
  private static volatile String now = "", then = "";

  static void ask(Context c, String id, String next, Consumer<byte[]> done) {
    now = id; then = next;
    one.execute(() -> {
      if (!id.equals(now)) return;
      byte[] d = of(c, id);
      if (d != null && id.equals(now)) done.accept(d);
      if (next.equals(then) && !next.isEmpty()) of(c, next);
    });
  }
  private static byte[] of(Context c, String id) {
    Library.Song s = Library.songs.get(id);
    if (s == null) return null;
    File dir = new File(c.getCacheDir(), "pulse2"), f = new File(dir, id);
    try {
      if (f.length() > 0) return Files.readAllBytes(f.toPath());
      byte[] d = read(c, s.uri(), id);
      if (d == null || d.length == 0) return null;
      dir.mkdirs();
      File part = File.createTempFile("pulse", null, dir);
      Files.write(part.toPath(), d);
      if (!part.renameTo(f)) part.delete();
      return d;
    } catch (IOException | RuntimeException e) { Log.w("VORTX", "pulse", e); return null; }
  }
  private static byte[] read(Context c, Uri u, String id) throws IOException {
    MediaExtractor x = new MediaExtractor();
    MediaCodec d = null;
    try {
      x.setDataSource(c, u, null);
      MediaFormat f = null;
      for (int i = 0; i < x.getTrackCount() && f == null; i++) { MediaFormat t = x.getTrackFormat(i); if (String.valueOf(t.getString(MediaFormat.KEY_MIME)).startsWith("audio/")) { f = t; x.selectTrack(i); } }
      if (f == null) return null;
      f.setInteger(MediaFormat.KEY_PRIORITY, 1); // not in a hurry: the player goes first
      d = MediaCodec.createDecoderByType(f.getString(MediaFormat.KEY_MIME));
      d.configure(f, null, null, 0);
      d.start();
      Meter m = new Meter(f.getInteger(MediaFormat.KEY_SAMPLE_RATE), f.getInteger(MediaFormat.KEY_CHANNEL_COUNT));
      MediaCodec.BufferInfo b = new MediaCodec.BufferInfo();
      boolean more = true;
      for (int idle = 0; idle < 600; ) {
        if (!id.equals(now) && !id.equals(then)) return null;
        idle++;
        int in = more ? d.dequeueInputBuffer(4000) : -1;
        if (in >= 0) {
          ByteBuffer to = d.getInputBuffer(in);
          int n = to == null ? -1 : x.readSampleData(to, 0);
          long at = x.getSampleTime();
          if (n < 0 || at > MOST) { d.queueInputBuffer(in, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); more = false; } else { d.queueInputBuffer(in, 0, n, at, 0); x.advance(); }
          idle = 0;
        }
        for (int out; (out = d.dequeueOutputBuffer(b, more ? 0 : 4000)) != MediaCodec.INFO_TRY_AGAIN_LATER; ) {
          idle = 0;
          if (out == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { MediaFormat o = d.getOutputFormat(); m.format(o.getInteger(MediaFormat.KEY_SAMPLE_RATE), o.getInteger(MediaFormat.KEY_CHANNEL_COUNT), o.containsKey(MediaFormat.KEY_PCM_ENCODING) ? o.getInteger(MediaFormat.KEY_PCM_ENCODING) : AudioFormat.ENCODING_PCM_16BIT); }
          if (out < 0) continue;
          ByteBuffer p = d.getOutputBuffer(out);
          if (p != null && b.size > 0) { p.position(b.offset); p.limit(b.offset + b.size); m.hear(p.order(ByteOrder.nativeOrder())); }
          boolean end = (b.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
          d.releaseOutputBuffer(out, false);
          if (end) return m.out.toByteArray();
        }
      }
      return null; // the decoder fell asleep
    } finally {
      if (d != null) { try { d.stop(); } catch (IllegalStateException e) { /* never started */ } d.release(); }
      x.release();
    }
  }

  /** A filter of the second order. */
  private static final class Filter {
    private final double k, b1, a1, a2;
    private double x1, x2, y1, y2;
    Filter(double hz, double rate, boolean high, double q) {
      double w = 2 * Math.PI * hz / rate, c = Math.cos(w), a = Math.sin(w) / 2 / q, n = 1 + a;
      k = high ? (1 + c) / 2 / n : (1 - c) / 2 / n; b1 = (high ? -2 : 2) * k; a1 = -2 * c / n; a2 = (1 - a) / n;
    }
    double of(double x) { double y = k * x + b1 * x1 + k * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = Math.abs(y) < 1e-20 ? 0 : y; return y1; }
  }
  /** The same counting as meter() in pulse.js. */
  private static final class Meter {
    final ByteArrayOutputStream out = new ByteArrayOutputStream(65536);
    private int rate, channels, coding = AudioFormat.ENCODING_PCM_16BIT;
    private double step, next;
    private long at;
    private Filter l1, l2, h1;
    private double low, high;
    private int n;
    Meter(int rate, int channels) { format(rate, channels, coding); }
    void format(int rate, int channels, int coding) {
      if (step != rate / (double) STEPS) { step = rate / (double) STEPS; next = at + step; }
      this.channels = Math.max(1, channels); this.coding = coding;
      if (rate != this.rate) { this.rate = rate; l1 = new Filter(110, rate, false, .5412); l2 = new Filter(110, rate, false, 1.3066); h1 = new Filter(2000, rate, true, .7071); }
    }
    void hear(ByteBuffer p) {
      boolean real = coding == AudioFormat.ENCODING_PCM_FLOAT;
      if (!real && coding != AudioFormat.ENCODING_PCM_16BIT) return;
      int size = (real ? 4 : 2) * channels;
      while (p.remaining() >= size) {
        float v = 0;
        for (int i = 0; i < channels; i++) { float s = real ? p.getFloat() : p.getShort() / 32768f; if (i < 2) v += s; }
        if (channels > 1) v *= .5f;
        double a = l2.of(l1.of(v)), b = h1.of(v);
        low += a * a; high += b * b;
        n++;
        if (++at >= next) { next += step; out.write(code(low / n)); out.write(code(high / n)); low = high = 0; n = 0; }
      }
    }
    private static int code(double e) { return (int) Math.max(0, Math.min(255, Math.round((10 * Math.log10(e + 1e-9) + 72) / 72 * 255))); }
  }
}
