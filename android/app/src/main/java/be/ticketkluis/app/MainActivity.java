package be.ticketkluis.app;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySystemBarBackground(getResources().getConfiguration());
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBarBackground(newConfig);
    }

    private void applySystemBarBackground(Configuration config) {
        boolean isDark = (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int bgColor = isDark ? Color.parseColor("#0D1117") : Color.parseColor("#F6F7F9");
        getWindow().getDecorView().setBackgroundColor(bgColor);
    }
}
