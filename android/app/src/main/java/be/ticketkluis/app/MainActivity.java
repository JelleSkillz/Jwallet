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
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#FFFFFF"));
    }
}
