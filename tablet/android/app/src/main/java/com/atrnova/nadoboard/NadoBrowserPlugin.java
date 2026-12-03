package com.atrnova.nadoboard;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 나도보드 결제 등 바깥 주소 열기: 크롬 앱으로 연다. 크롬이 없으면 기본 브라우저로.
// 앱 안 웹뷰에서 결제·로그인 화면을 열지 않는다(결제사·구글 정책, 저장된 카드·로그인은 크롬에 있음).
@CapacitorPlugin(name = "NadoBrowser")
public class NadoBrowserPlugin extends Plugin {
    @PluginMethod
    public void openChrome(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.matches("(?i)^https?://.+")) { call.reject("열 수 없는 주소예요.", "bad_url"); return; }
        Uri uri = Uri.parse(url);
        Intent chrome = new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).setPackage("com.android.chrome");
        JSObject r = new JSObject();
        try {
            getActivity().startActivity(chrome);
            r.put("app", "chrome");
            call.resolve(r);
            return;
        } catch (ActivityNotFoundException e) { /* 크롬 없음 → 기본 브라우저 */ }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            r.put("app", "browser");
            call.resolve(r);
        } catch (ActivityNotFoundException e) {
            call.reject("주소를 열 브라우저가 없어요.", "no_browser");
        }
    }
}
