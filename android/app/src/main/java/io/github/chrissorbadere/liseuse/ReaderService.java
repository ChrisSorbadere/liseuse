package io.github.chrissorbadere.liseuse;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Service de lecture au premier plan (type « lecture média ») : il confie les phrases
 * au moteur vocal du téléphone (SherpaTTS) et continue écran éteint.
 */
public class ReaderService extends Service implements TextToSpeech.OnInitListener {

    public interface Listener {
        void onProgress(int index, long gapMs);
        void onState(boolean playing);
        void onError(String message);
        void onEnd();
    }

    static final String ACTION_START = "liseuse.START";
    static final String ACTION_TOGGLE = "liseuse.TOGGLE";
    static final String ACTION_STOP = "liseuse.STOP";
    private static final String CHANNEL = "lecture";
    private static final int NOTIF_ID = 42;
    private static final int AHEAD = 3; // phrases confiées d'avance au moteur

    // Données transmises par le plugin avant le démarrage du service.
    static List<String> pendingSentences = new ArrayList<>();
    static int pendingIndex = 0;
    static String pendingLang = "fr-FR";
    static float pendingRate = 1f;
    static boolean pendingLoop = false;
    static String pendingTitle = "Liseuse";
    static String pendingDocId = "";
    private static final String PREFS = "positions";

    static ReaderService instance;
    static Listener listener;

    // Statistiques (sonde)
    static long statStart = 0;
    static int statCount = 0;
    static int statGaps = 0;
    static long statMaxGap = 0;

    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private List<String> sentences = new ArrayList<>();
    private boolean loop = false;
    private String title = "Liseuse";
    private String docId = "";
    private float rate = 1f;
    private int current = 0;    // phrase en cours
    private int enqueued = 0;   // prochaine phrase à confier au moteur (compteur, peut dépasser la taille en boucle)
    private int session = 0;    // change à chaque reprise : ignore les rappels d'une file annulée
    private boolean playing = false;
    private long lastDone = 0;
    private PowerManager.WakeLock wakeLock;
    private MediaSession mediaSession;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;

    static boolean isPlaying() { return instance != null && instance.playing; }
    static int currentIndex() { return instance != null ? instance.current : pendingIndex; }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "liseuse:lecture");
        wakeLock.setReferenceCounted(false);
        createChannel();
        mediaSession = new MediaSession(this, "Liseuse");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { resume(); }
            @Override public void onPause() { pause(); }
            @Override public void onStop() { stopReading(); }
        });
        mediaSession.setActive(true);
        tts = new TextToSpeech(this, this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        startInForeground();
        if (ACTION_TOGGLE.equals(action)) {
            if (playing) pause(); else resume();
        } else if (ACTION_STOP.equals(action)) {
            stopReading();
        } else {
            sentences = new ArrayList<>(pendingSentences);
            current = Math.max(0, Math.min(pendingIndex, sentences.size() - 1));
            loop = pendingLoop;
            title = pendingTitle;
            docId = pendingDocId;
            rate = pendingRate;
            statStart = System.currentTimeMillis();
            statCount = 0; statGaps = 0; statMaxGap = 0; lastDone = 0;
            if (ttsReady) applyVoiceAndPlay(); // sinon : onInit s'en charge
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) {
            emitError("Moteur vocal indisponible");
            return;
        }
        ttsReady = true;
        tts.setAudioAttributes(new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build());
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { main.post(() -> handleStart(id)); }
            @Override public void onDone(String id) { main.post(() -> handleDone(id)); }
            @Override public void onError(String id) { main.post(() -> handleDone(id)); }
            @Override public void onError(String id, int code) { main.post(() -> handleDone(id)); }
        });
        if (!sentences.isEmpty()) applyVoiceAndPlay();
    }

    private void applyVoiceAndPlay() {
        Locale loc = Locale.forLanguageTag(pendingLang);
        int r = tts.setLanguage(loc);
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
            emitError("Langue non disponible dans le moteur vocal : " + pendingLang);
        }
        tts.setSpeechRate(rate);
        playFrom(current);
    }

    private void playFrom(int index) {
        if (!ttsReady || sentences.isEmpty()) return;
        if (!requestFocus()) { emitError("Le son est occupé par une autre appli"); return; }
        session++;
        tts.stop();
        current = index;
        enqueued = index;
        playing = true;
        if (!wakeLock.isHeld()) wakeLock.acquire(6 * 60 * 60 * 1000L);
        updateSession();
        emitState();
        fill();
    }

    private void fill() {
        while (playing && enqueued < current + AHEAD) {
            int idx = enqueued;
            if (idx >= sentences.size()) {
                if (!loop) break;
                idx = idx % sentences.size();
            }
            Bundle params = new Bundle();
            tts.speak(sentences.get(idx), TextToSpeech.QUEUE_ADD, params, session + ":" + enqueued);
            enqueued++;
        }
    }

    private int seqOf(String id) {
        if (id == null) return -1;
        int c = id.indexOf(':');
        if (c < 0) return -1;
        try {
            if (Integer.parseInt(id.substring(0, c)) != session) return -1;
            return Integer.parseInt(id.substring(c + 1));
        } catch (NumberFormatException e) { return -1; }
    }

    private void handleStart(String id) {
        int seq = seqOf(id);
        if (seq < 0 || !playing) return;
        current = seq;
        long gap = lastDone > 0 ? System.currentTimeMillis() - lastDone : 0;
        if (gap > statMaxGap) statMaxGap = gap;
        if (gap > 1000) statGaps++;
        lastDone = 0;
        int idx = sentences.isEmpty() ? 0 : seq % sentences.size();
        savePosition(this, docId, idx);
        if (listener != null) listener.onProgress(idx, gap);
    }

    private void handleDone(String id) {
        int seq = seqOf(id);
        if (seq < 0 || !playing) return;
        statCount++;
        lastDone = System.currentTimeMillis();
        current = seq + 1;
        if (!loop && current >= sentences.size()) {
            playing = false;
            current = sentences.size() - 1;
            savePosition(this, docId, sentences.size()); // document terminé
            releaseLocks();
            updateSession();
            emitState();
            if (listener != null) listener.onEnd();
            return;
        }
        fill();
    }

    void pause() {
        if (!playing) return;
        playing = false;
        session++;
        if (tts != null) tts.stop();
        lastDone = 0;
        releaseLocks();
        updateSession();
        emitState();
    }

    void resume() {
        if (playing || sentences.isEmpty()) return;
        playFrom(sentences.isEmpty() ? 0 : current % sentences.size());
    }

    void seek(int index) {
        if (sentences.isEmpty()) return;
        int i = Math.max(0, Math.min(index, sentences.size() - 1));
        savePosition(this, docId, i);
        if (playing) playFrom(i); else { current = i; if (listener != null) listener.onProgress(i, 0); }
    }

    static void savePosition(Context ctx, String id, int index) {
        if (id == null || id.isEmpty()) return;
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt(id, index).apply();
    }

    static int loadPosition(Context ctx, String id) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(id, -1);
    }

    static String currentDocId() { return instance != null ? instance.docId : ""; }

    void setRate(float r) {
        rate = r;
        if (tts != null) tts.setSpeechRate(r);
        if (playing) playFrom(current % Math.max(1, sentences.size()));
    }

    void stopReading() {
        playing = false;
        session++;
        if (tts != null) tts.stop();
        releaseLocks();
        emitState();
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
        stopSelf();
    }

    private void releaseLocks() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        if (focusRequest != null) audioManager.abandonAudioFocusRequest(focusRequest);
    }

    private boolean requestFocus() {
        if (focusRequest == null) {
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build())
                .setOnAudioFocusChangeListener(change -> {
                    if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) main.post(this::pause);
                })
                .build();
        }
        return audioManager.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    // ---------- Notification et session média ----------

    private void createChannel() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Lecture", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    private PendingIntent servicePending(String action, int code) {
        Intent i = new Intent(this, ReaderService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Action toggle = new Notification.Action.Builder(
            Icon.createWithResource(this, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play),
            playing ? "Pause" : "Lecture", servicePending(ACTION_TOGGLE, 1)).build();
        Notification.Action stop = new Notification.Action.Builder(
            Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel),
            "Arrêter", servicePending(ACTION_STOP, 2)).build();
        return new Notification.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(playing ? "Lecture en cours" : "En pause")
            .setContentIntent(openPi)
            .setOngoing(playing)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(toggle)
            .addAction(stop)
            .setStyle(new Notification.MediaStyle()
                .setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(0, 1))
            .build();
    }

    private void startInForeground() {
        Notification n = buildNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private void updateSession() {
        mediaSession.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, "Liseuse")
            .build());
        mediaSession.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build());
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.notify(NOTIF_ID, buildNotification());
    }

    private void emitState() { if (listener != null) listener.onState(playing); }
    private void emitError(String m) { if (listener != null) listener.onError(m); }

    @Override
    public void onDestroy() {
        playing = false;
        releaseLocks();
        if (tts != null) { tts.stop(); tts.shutdown(); }
        if (mediaSession != null) mediaSession.release();
        instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
