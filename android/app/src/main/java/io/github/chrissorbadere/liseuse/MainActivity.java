package io.github.chrissorbadere.liseuse;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ReaderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
