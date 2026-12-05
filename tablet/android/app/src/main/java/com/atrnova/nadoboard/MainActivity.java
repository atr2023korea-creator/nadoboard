package com.atrnova.nadoboard;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NadoPrintPlugin.class); // 앱 안 플러그인: 인쇄·PDF로 저장
        registerPlugin(NadoBrowserPlugin.class); // 앱 안 플러그인: 결제 등 바깥 주소를 크롬으로 (없으면 기본 브라우저)
        registerPlugin(NadoUpdatePlugin.class); // 앱 안 플러그인: 새 판 APK를 앱 안에서 받아 설치 창 띄우기 (2026-12-05)
        registerPlugin(NadoSecretPlugin.class); // 앱 안 플러그인: API 키 같은 비밀 값을 안드로이드 Keystore로 암호화해 보관
        super.onCreate(savedInstanceState);
    }
}
