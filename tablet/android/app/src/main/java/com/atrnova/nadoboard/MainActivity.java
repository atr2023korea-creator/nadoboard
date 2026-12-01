package com.atrnova.nadoboard;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NadoPrintPlugin.class); // 앱 안 플러그인: 인쇄·PDF로 저장
        super.onCreate(savedInstanceState);
    }
}
