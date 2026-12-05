package io.github.chrissorbadere.liseuse;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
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

    @Override
    public void load() {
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
