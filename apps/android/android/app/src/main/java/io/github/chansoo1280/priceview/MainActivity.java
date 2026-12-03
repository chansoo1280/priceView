package io.github.chansoo1280.priceview;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Edge-to-edge on every API level (forced from targetSdk 35). The web is light-only,
        // so both bars keep dark icons even in dark mode; the web paints behind them
        // (SystemBars "css" insets, android-e2e-plan 1-3).
        EdgeToEdge.enable(
            this,
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            // 3-button navigation keeps a light translucent scrim so its icons stay readable.
            SystemBarStyle.light(Color.argb(0xE6, 0xFF, 0xFF, 0xFF), Color.argb(0x80, 0x1B, 0x1B, 0x1B))
        );
    }
}
