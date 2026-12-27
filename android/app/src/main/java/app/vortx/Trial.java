package app.vortx;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.annotation.OptIn;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player.Listener;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import java.util.function.Consumer;

/**
 * Plays the first second of a song without a sound, to find out whether a source really gives music. It is the same kind of player
 * that plays everything else, but one of its own, so the song that is playing goes on.
 */
@OptIn(markerClass = UnstableApi.class)
final class Trial {
  private final Handler ui = new Handler(Looper.getMainLooper());
  private final Consumer<String> done;
  private final ExoPlayer exo;
  private final long since = SystemClock.elapsedRealtime();
  private boolean over;

  /** On the main thread. done gets {"ok":true,"d":seconds} or {"why":"…"}. */
  static void play(Context c, String address, Consumer<String> done) { new Trial(c, address, done); }
  private Trial(Context c, String address, Consumer<String> done) {
    this.done = done;
    exo = new ExoPlayer.Builder(c).build();
    if (!address.startsWith("https://")) { end("{\"why\":\"address\"}"); return; }
    exo.setVolume(0);
    exo.addListener(new Listener() { @Override public void onPlayerError(PlaybackException e) { end("{\"why\":\"" + e.getErrorCodeName().replaceAll("[^A-Z_]", "") + "\"}"); } });
    exo.setMediaItem(MediaItem.fromUri(address));
    exo.prepare(); exo.play();
    ui.post(this::look);
  }
  private void look() {
    if (over) return;
    if (exo.getAudioFormat() != null && exo.getCurrentPosition() >= 1000) end("{\"ok\":true,\"d\":" + Math.max(0, exo.getDuration()) / 1000 + "}");
    else if (SystemClock.elapsedRealtime() - since > 22000) end("{\"why\":\"slow\"}");
    else ui.postDelayed(this::look, 120);
  }
  private void end(String what) { if (over) return; over = true; exo.release(); done.accept(what); }
}
