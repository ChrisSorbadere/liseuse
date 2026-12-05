package io.github.chrissorbadere.liseuse;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;

@CapacitorPlugin(
    name = "Reader",
    permissions = { @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications") }
)
public class ReaderPlugin extends Plugin {

    static final java.util.concurrent.ConcurrentLinkedQueue<Uri> fichiersEnAttente = new java.util.concurrent.ConcurrentLinkedQueue<>();
    private static ReaderPlugin actif = null;

    static void signalerFichier() {
        if (actif != null) actif.notifyListeners("fichier", new JSObject());
    }

    /** Renvoie le fichier partagé en attente (nom + contenu en base64), ou rien. */
    @PluginMethod
    public void fichierRecu(PluginCall call) {
        Uri uri = fichiersEnAttente.poll();
        JSObject o = new JSObject();
        if (uri == null) { call.resolve(o); return; }
        Context ctx = getContext();
        String nomFichier = "document";
        try (Cursor c = ctx.getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (i >= 0 && c.getString(i) != null) nomFichier = c.getString(i);
            }
        } catch (Exception ignored) { }
        if ("document".equals(nomFichier) && uri.getLastPathSegment() != null) nomFichier = uri.getLastPathSegment();
        String type = ctx.getContentResolver().getType(uri);
        try (InputStream in = ctx.getContentResolver().openInputStream(uri)) {
            if (in == null) { call.reject("Fichier illisible"); return; }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 60 * 1024 * 1024) { call.reject("Fichier trop volumineux (plus de 60 Mo)"); return; }
            }
            o.put("nom", nomFichier);
            o.put("type", type == null ? "" : type);
            o.put("donnees", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Impossible d'ouvrir le fichier partagé");
        }
    }

    @Override
    public void load() {
        actif = this;
        ReaderService.listener = new ReaderService.Listener() {
            @Override public void onProgress(int index, long gapMs) {
                JSObject o = new JSObject();
                o.put("index", index);
                o.put("gap", gapMs);
                notifyListeners("progress", o);
            }
            @Override public void onState(boolean playing) {
                JSObject o = new JSObject();
                o.put("playing", playing);
                notifyListeners("state", o);
            }
            @Override public void onEnd() { notifyListeners("end", new JSObject()); }
            @Override public void onError(String message) {
                JSObject o = new JSObject();
                o.put("message", message);
                notifyListeners("error", o);
            }
        };
    }

    @PluginMethod
    public void start(PluginCall call) {
        JSArray arr = call.getArray("sentences");
        List<String> list = new ArrayList<>();
        try {
            if (arr != null) for (int i = 0; i < arr.length(); i++) list.add(arr.getString(i));
        } catch (JSONException e) {
            call.reject("Phrases invalides");
            return;
        }
        if (list.isEmpty()) { call.reject("Aucun texte à lire"); return; }
        ReaderService.pendingSentences = list;
        ReaderService.pendingIndex = call.getInt("index", 0);
        ReaderService.pendingLang = call.getString("lang", "fr-FR");
        ReaderService.pendingRate = call.getFloat("rate", 1f);
        ReaderService.pendingLoop = Boolean.TRUE.equals(call.getBoolean("loop", false));
        ReaderService.pendingTitle = call.getString("title", "Liseuse");
        ReaderService.pendingDocId = call.getString("docId", "");
        Context ctx = getContext();
        Intent i = new Intent(ctx, ReaderService.class).setAction(ReaderService.ACTION_START);
        ctx.startForegroundService(i);
        call.resolve();
    }

    @PluginMethod
    public void toggle(PluginCall call) {
        if (ReaderService.instance != null) {
            if (ReaderService.isPlaying()) ReaderService.instance.pause(); else ReaderService.instance.resume();
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (ReaderService.instance != null) ReaderService.instance.stopReading();
        call.resolve();
    }

    @PluginMethod
    public void seek(PluginCall call) {
        int i = call.getInt("index", 0);
        if (ReaderService.instance != null) ReaderService.instance.seek(i);
        else ReaderService.pendingIndex = i;
        call.resolve();
    }

    @PluginMethod
    public void position(PluginCall call) {
        JSObject o = new JSObject();
        o.put("index", ReaderService.loadPosition(getContext(), call.getString("docId", "")));
        call.resolve(o);
    }

    @PluginMethod
    public void setRate(PluginCall call) {
        float r = call.getFloat("rate", 1f);
        ReaderService.pendingRate = r;
        if (ReaderService.instance != null) ReaderService.instance.setRate(r);
        call.resolve();
    }

    @PluginMethod
    public void state(PluginCall call) {
        JSObject o = new JSObject();
        o.put("playing", ReaderService.isPlaying());
        o.put("index", ReaderService.currentIndex());
        o.put("docId", ReaderService.currentDocId());
        o.put("elapsed", ReaderService.statStart > 0 ? System.currentTimeMillis() - ReaderService.statStart : 0);
        o.put("count", ReaderService.statCount);
        o.put("gaps", ReaderService.statGaps);
        o.put("maxGap", ReaderService.statMaxGap);
        call.resolve(o);
    }

    @PluginMethod
    public void info(PluginCall call) {
        Context ctx = getContext();
        JSObject o = new JSObject();
        String pkg = Settings.Secure.getString(ctx.getContentResolver(), "tts_default_synth");
        o.put("enginePackage", pkg == null ? "" : pkg);
        String label = pkg;
        if (pkg != null) {
            try {
                PackageManager pm = ctx.getPackageManager();
                ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                label = pm.getApplicationLabel(ai).toString();
            } catch (Exception ignored) { }
        }
        o.put("engine", label == null ? "inconnu" : label);
        PowerManager pmgr = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        o.put("batteryFree", pmgr.isIgnoringBatteryOptimizations(ctx.getPackageName()));
        o.put("notifications", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(o);
    }

    @PluginMethod
    public void askNotifications(PluginCall call) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) { call.resolve(); return; }
        requestPermissionForAlias("notifications", call, "notifCallback");
    }

    @PermissionCallback
    private void notifCallback(PluginCall call) { call.resolve(); }

    @PluginMethod
    public void askBattery(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Exception e) {
            Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void openTtsSettings(PluginCall call) {
        Intent i = new Intent("com.android.settings.TTS_SETTINGS");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); } catch (Exception e) { call.reject("Réglages introuvables"); return; }
        call.resolve();
    }
}
