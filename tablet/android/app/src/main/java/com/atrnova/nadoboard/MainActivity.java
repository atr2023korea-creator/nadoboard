package com.atrnova.nadoboard;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NadoPrintPlugin.class); // 앱 안 플러그인: 인쇄·PDF로 저장
        registerPlugin(NadoBrowserPlugin.class); // 앱 안 플러그인: 결제 등 바깥 주소를 크롬으로 (없으면 기본 브라우저)
        super.onCreate(savedInstanceState);
    }
}
