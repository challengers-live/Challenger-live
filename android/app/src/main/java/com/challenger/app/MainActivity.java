package com.challenger.app;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;

import java.util.ArrayList;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(ChallengerUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
