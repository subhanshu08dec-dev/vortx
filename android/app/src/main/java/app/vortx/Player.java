package app.vortx;

import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.util.BitmapLoader;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.CacheBitmapLoader;
import androidx.media3.session.DefaultMediaNotificationProvider;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Makes the sound. It is a service of its own, so music goes on with the screen off and with other apps in front, and it
 * brings the controls on the lock screen, in the notification, on headphones and in the car.
 */
@OptIn(markerClass = UnstableApi.class)
public class Player extends MediaSessionService {
  interface Job { void run(Player p); }
  static final Handler ui = new Handler(Looper.getMainLooper());
  static Player now;
  /** What the page asked for before the service was there. */
  private static final ArrayDeque<Job> waiting = new ArrayDeque<>();
  static void run(Job j) { ui.post(() -> { if (now != null) j.run(now); else waiting.add(j); }); }

  ExoPlayer exo;
  private MediaSession session;
  /** Songs that were heard long enough to count, until the page fetches them. */
  private static final List<String> heard = new ArrayList<>();
  private String counted = "";
  private boolean endAfter, slept, bad, offline;
  private static final ExecutorService pictures = Executors.newSingleThreadExecutor();

  @Override public void onCreate() {
    super.onCreate();
    exo = new ExoPlayer.Builder(this)
      .setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true) // quiet for calls
      .setHandleAudioBecomingNoisy(true)                                                                                               // stops when headphones come out
      .setWakeMode(C.WAKE_MODE_LOCAL).build();
    session = new MediaSession.Builder(this, exo).setBitmapLoader(new CacheBitmapLoader(new Covers()))
      .setSessionActivity(PendingIntent.getActivity(this, 1, new Intent(this, Main.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
    DefaultMediaNotificationProvider note = new DefaultMediaNotificationProvider.Builder(this).setChannelName(R.string.playing).build();
    note.setSmallIcon(R.drawable.note);
    setMediaNotificationProvider(note);
    exo.addListener(new androidx.media3.common.Player.Listener() {
      @Override public void onEvents(androidx.media3.common.Player p, androidx.media3.common.Player.Events e) {
        if (e.containsAny(androidx.media3.common.Player.EVENT_IS_PLAYING_CHANGED, androidx.media3.common.Player.EVENT_PLAY_WHEN_READY_CHANGED, androidx.media3.common.Player.EVENT_PLAYBACK_STATE_CHANGED,
          androidx.media3.common.Player.EVENT_MEDIA_ITEM_TRANSITION, androidx.media3.common.Player.EVENT_POSITION_DISCONTINUITY)) tell();
      }
      // A song from the internet needs the network with the screen off too.
      @Override public void onMediaItemTransition(MediaItem item, int reason) { counted = ""; exo.setWakeMode(item != null && item.mediaId.startsWith("x-") ? C.WAKE_MODE_NETWORK : C.WAKE_MODE_LOCAL); }
      @Override public void onPlayWhenReadyChanged(boolean on, int reason) {
        if (!on && reason == androidx.media3.common.Player.PLAY_WHEN_READY_CHANGE_REASON_END_OF_MEDIA_ITEM && endAfter) { endAfter = false; slept = true; exo.setPauseAtEndOfMediaItems(false); }
      }
      @Override public void onPlayerError(PlaybackException e) {
        Log.w("VORTX", "play", e);
        bad = true;
        // Without internet the next online songs would fail as well: stay here, and play goes on with a tap.
        if (e.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED || e.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT) { offline = true; exo.pause(); tell(); return; }
        if (exo.hasNextMediaItem()) { exo.seekToNextMediaItem(); exo.prepare(); } else tell();
      }
    });
    now = this;
    ui.post(beat);
    for (Job j; (j = waiting.poll()) != null; ) j.run(this);
  }
  private final Runnable beat = new Runnable() {
    @Override public void run() {
      MediaItem m = exo.getCurrentMediaItem();
      if (m != null && exo.isPlaying() && !m.mediaId.equals(counted) && exo.getCurrentPosition() > Math.min(20000, Math.max(1, exo.getDuration()) / 2)) { counted = m.mediaId; synchronized (heard) { heard.add(m.mediaId); } }
      ui.postDelayed(this, 1000);
    }
  };
  private final Runnable sleep = () -> { slept = true; exo.pause(); };

  @Override public MediaSession onGetSession(MediaSession.ControllerInfo who) { return session; }
  @Override public void onTaskRemoved(Intent in) { if (!exo.getPlayWhenReady() || exo.getMediaItemCount() == 0) stopSelf(); }
  @Override public void onDestroy() {
    ui.removeCallbacks(beat); ui.removeCallbacks(sleep);
    now = null;
    session.release(); exo.release();
    Main.sound("{\"n\":0}");
    super.onDestroy();
  }

  /* ---- What the page may ask for. All on the main thread. ---- */
  private static MediaItem item(String id) {
    Library.Song s = Library.songs.get(id);
    MediaItem.Builder b = new MediaItem.Builder().setMediaId(id);
    Online.Song o = s == null ? Online.playable(id) : null;
    if (o != null) return b.setUri(o.uri()).setMediaMetadata(new MediaMetadata.Builder().setTitle(o.title).setArtist(o.artist).setAlbumTitle(o.album).setArtworkUri(Uri.parse("cover://" + id)).build()).build();
    if (s == null) return b.setUri(Uri.EMPTY).build();
    return b.setUri(s.uri()).setMediaMetadata(new MediaMetadata.Builder().setTitle(s.title).setArtist(s.artist).setAlbumTitle(s.album).setArtworkUri(Uri.parse("cover://" + id)).build()).build();
  }
  private static List<MediaItem> items(String[] ids, int from, int to) {
    List<MediaItem> all = new ArrayList<>();
    for (int i = from; i < to; i++) all.add(item(ids[i]));
    return all;
  }
  void load(String list, int at, long ms, boolean play) {
    String[] ids = list.split("\n");
    exo.setMediaItems(items(ids, 0, ids.length), Math.max(0, Math.min(at, ids.length - 1)), ms);
    exo.setPlayWhenReady(play);
    exo.prepare();
  }
  void jump(int at, long ms, boolean play) {
    if (at >= exo.getMediaItemCount()) return;
    exo.seekTo(at, ms); exo.setPlayWhenReady(play);
    if (exo.getPlaybackState() == androidx.media3.common.Player.STATE_IDLE) exo.prepare();
  }
  /** A new order around the song that is playing, which goes on without a gap. */
  void queue(String list, int at) {
    String[] ids = list.split("\n");
    MediaItem cur = exo.getCurrentMediaItem();
    if (cur == null || at < 0 || at >= ids.length || !cur.mediaId.equals(ids[at])) { load(list, Math.max(0, at), 0, exo.getPlayWhenReady()); return; }
    int i = exo.getCurrentMediaItemIndex(), n = exo.getMediaItemCount();
    if (i + 1 < n) exo.removeMediaItems(i + 1, n);
    if (i > 0) exo.removeMediaItems(0, i);
    exo.addMediaItems(items(ids, at + 1, ids.length));
    if (at > 0) exo.addMediaItems(0, items(ids, 0, at));
  }
  /** A song that plays got a new cover: the lock screen shows it at once. The sound goes on. */
  static void fresh(String ids) {
    ui.post(() -> {
      MediaItem m = now == null ? null : now.exo.getCurrentMediaItem();
      if (m == null || !ids.contains('"' + m.mediaId + '"')) return;
      Uri art = Uri.parse("cover://" + m.mediaId + "?" + System.currentTimeMillis());
      now.exo.replaceMediaItem(now.exo.getCurrentMediaItemIndex(), m.buildUpon().setMediaMetadata(m.mediaMetadata.buildUpon().setArtworkUri(art).build()).build());
    });
  }
  void play() {
    if (exo.getPlaybackState() == androidx.media3.common.Player.STATE_ENDED) exo.seekTo(0, 0);
    if (exo.getPlaybackState() == androidx.media3.common.Player.STATE_IDLE) exo.prepare();
    exo.play();
  }
  void repeat(int how) { exo.setRepeatMode(how == 2 ? androidx.media3.common.Player.REPEAT_MODE_ONE : how == 1 ? androidx.media3.common.Player.REPEAT_MODE_ALL : androidx.media3.common.Player.REPEAT_MODE_OFF); }
  /** Minutes, -1 for the end of this song, 0 for never. */
  void sleep(int minutes) {
    ui.removeCallbacks(sleep);
    endAfter = minutes < 0;
    exo.setPauseAtEndOfMediaItems(endAfter);
    if (minutes > 0) ui.postDelayed(sleep, minutes * 60_000L);
  }
  static String heard() { synchronized (heard) { String all = new JSONArray(heard).toString(); heard.clear(); return all; } }

  void tell() {
    MediaItem m = exo.getCurrentMediaItem();
    int state = exo.getPlaybackState();
    try {
      JSONObject o = new JSONObject().put("n", exo.getMediaItemCount()).put("i", exo.getCurrentMediaItemIndex()).put("id", m == null ? "" : m.mediaId)
        .put("on", exo.isPlaying() || exo.getPlayWhenReady() && state == androidx.media3.common.Player.STATE_BUFFERING).put("t", exo.getCurrentPosition() / 1000.0).put("d", Math.max(0, exo.getDuration()) / 1000.0);
      if (state == androidx.media3.common.Player.STATE_ENDED) o.put("end", true);
      if (slept) o.put("slept", true);
      if (bad) o.put("bad", true);
      if (offline) o.put("offline", true);
      if (Main.sound(o.toString())) slept = bad = offline = false;
    } catch (JSONException e) { Log.w("VORTX", "tell", e); }
  }

  /** Gives the lock screen the same cover the app shows. */
  private class Covers implements BitmapLoader {
    @Override public boolean supportsMimeType(String type) { return true; }
    @Override public ListenableFuture<Bitmap> decodeBitmap(byte[] d) { return later(() -> BitmapFactory.decodeByteArray(d, 0, d.length)); }
    @Override public ListenableFuture<Bitmap> loadBitmap(Uri u) { return later(() -> BitmapFactory.decodeFile((String.valueOf(u.getHost()).startsWith("x-") ? Online.cover(Player.this, u.getHost(), true) : Art.file(Player.this, u.getHost(), true)).getPath())); }
    private ListenableFuture<Bitmap> later(Callable<Bitmap> job) {
      com.google.common.util.concurrent.SettableFuture<Bitmap> f = com.google.common.util.concurrent.SettableFuture.create();
      pictures.execute(() -> { try { Bitmap b = job.call(); if (b != null) f.set(b); else f.setException(new java.io.IOException("picture")); } catch (Exception e) { f.setException(e); } });
      return f;
    }
  }
}
