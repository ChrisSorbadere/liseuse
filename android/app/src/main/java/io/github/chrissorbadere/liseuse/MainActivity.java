package io.github.chrissorbadere.liseuse;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.util.ArrayList;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ReaderPlugin.class);
        super.onCreate(savedInstanceState);
        recevoir(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        recevoir(intent);
    }

    /** Fichier envoyé par « Partager » ou « Ouvrir avec » : mis de côté pour l'appli web. */
    private void recevoir(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        boolean recu = false;
        if (Intent.ACTION_SEND.equals(action)) {
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (uri != null) { ReaderPlugin.fichiersEnAttente.add(uri); recu = true; }
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> uris = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (uris != null) for (Uri u : uris) if (u != null) { ReaderPlugin.fichiersEnAttente.add(u); recu = true; }
        } else if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            ReaderPlugin.fichiersEnAttente.add(intent.getData());
            recu = true;
        }
        if (recu) {
            intent.setAction(Intent.ACTION_MAIN); // évite un 2e import si l'activité est recréée
            ReaderPlugin.signalerFichier();
        }
    }
}
