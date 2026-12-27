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
 * Listens through a song once, much faster than it plays and with the lowest priority, and writes down fifty times a second how
 * loud its low and its high notes are. The page finds the beat in that. About 24 KB for a song, kept for the next time.
 */
final class Pulse {
  private static final int STEPS = 50;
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
    File dir = new File(c.getCacheDir(), "pulse"), f = new File(dir, id);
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

  /** The same counting as meter() in pulse.js. */
  private static final class Meter {
    final ByteArrayOutputStream out = new ByteArrayOutputStream(32768);
    private int channels, coding = AudioFormat.ENCODING_PCM_16BIT;
    private double step, next;
    private long at;
    private float kl, kh, a, b, c;
    private double low, high;
    private int n;
    Meter(int rate, int channels) { format(rate, channels, coding); }
    void format(int rate, int channels, int coding) {
      if (step != rate / (double) STEPS) { step = rate / (double) STEPS; next = at + step; }
      this.channels = Math.max(1, channels); this.coding = coding;
      kl = (float) (1 - Math.exp(-2 * Math.PI * 140 / rate)); kh = (float) (1 - Math.exp(-2 * Math.PI * 1800 / rate));
    }
    void hear(ByteBuffer p) {
      boolean real = coding == AudioFormat.ENCODING_PCM_FLOAT;
      if (!real && coding != AudioFormat.ENCODING_PCM_16BIT) return;
      int size = (real ? 4 : 2) * channels;
      while (p.remaining() >= size) {
        float v = 0;
        for (int i = 0; i < channels; i++) { float s = real ? p.getFloat() : p.getShort() / 32768f; if (i < 2) v += s; }
        if (channels > 1) v *= .5f;
        a += kl * (v - a); b += kl * (a - b); c += kh * (v - c);
        low += b * b; high += (v - c) * (v - c);
        n++;
        if (++at >= next) { next += step; out.write(code(low / n)); out.write(code(high / n)); low = high = 0; n = 0; }
      }
    }
    private static int code(double e) { return (int) Math.max(0, Math.min(255, Math.round((10 * Math.log10(e + 1e-9) + 72) / 72 * 255))); }
  }
}
