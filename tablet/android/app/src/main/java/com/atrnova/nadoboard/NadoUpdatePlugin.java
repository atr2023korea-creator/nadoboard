package com.atrnova.nadoboard;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// 나도보드 태블릿판 앱 안 업데이트 (2026-12-05 대표님: "홈페이지 안 들어가고 바로 업데이트")
// download: 새 판 APK를 앱 캐시 폴더(cache/update/)로 받는다. 받는 동안 'progress' 알림. 다 받으면 이 앱과 같은 패키지이고 판(code)이 더 높은지 확인.
// canInstall / openInstallSettings: "이 출처의 앱 설치 허용"이 켜졌는지, 꺼졌으면 그 설정 화면을 열고 돌아오면 다시 알려 준다.
// install: FileProvider 주소로 안드로이드 설치 창을 띄운다. 설치는 사용자가 그 창에서 [업데이트]를 눌러야 된다(앱이 몰래 깔 수 없음).
@CapacitorPlugin(name = "NadoUpdate")
public class NadoUpdatePlugin extends Plugin {
    private static final String APK = "nadoboard-update.apk";
    private volatile boolean cancelled = false;

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "update");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, APK);
    }

    private long myCode() {
        try {
            PackageInfo p = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) { return 0; }
    }

    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url", "");
        boolean debugLocal = url != null && url.matches("^http://127\\.0\\.0\\.1:\\d+/.+") && (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0; // 실기기 시험(adb reverse): 디버그 앱에서만
        if (url == null || !(url.matches("(?i)^https://.+") || debugLocal)) { call.reject("받을 수 없는 주소예요.", "bad_url"); return; }
        cancelled = false;
        new Thread(() -> {
            File out = apkFile(), part = new File(out.getPath() + ".part");
            HttpURLConnection c = null;
            try {
                URL u = new URL(url);
                for (int hop = 0; hop < 6; hop++) { // GitHub 릴리스는 다른 주소로 넘겨준다 (https 끼리만 따라감)
                    c = (HttpURLConnection) u.openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(30000);
                    int st = c.getResponseCode();
                    if (st >= 300 && st < 400 && c.getHeaderField("Location") != null) {
                        u = new URL(u, c.getHeaderField("Location"));
                        c.disconnect(); c = null;
                        if (!"https".equalsIgnoreCase(u.getProtocol()) && !debugLocal) { call.reject("받을 수 없는 주소예요.", "bad_url"); return; }
                        continue;
                    }
                    if (st != 200) { call.reject("서버가 파일을 주지 않았어요 (" + st + ").", "http_" + st); return; }
                    break;
                }
                if (c == null) { call.reject("주소를 너무 여러 번 옮겨 다녀요.", "redirects"); return; }
                long total = c.getContentLengthLong(), got = 0, lastSent = -1;
                try (InputStream in = c.getInputStream(); FileOutputStream fo = new FileOutputStream(part)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelled) { fo.close(); part.delete(); call.reject("받기를 멈췄어요.", "cancelled"); return; }
                        fo.write(buf, 0, n);
                        got += n;
                        long pct = total > 0 ? got * 100 / total : -1;
                        if (pct != lastSent) {
                            lastSent = pct;
                            JSObject p = new JSObject();
                            p.put("loaded", got);
                            p.put("total", total);
                            notifyListeners("progress", p);
                        }
                    }
                }
                if (total > 0 && got != total) { part.delete(); call.reject("파일을 끝까지 받지 못했어요.", "short"); return; }
                if (out.exists()) out.delete();
                if (!part.renameTo(out)) { call.reject("받은 파일을 저장하지 못했어요.", "save"); return; }
                PackageInfo info = getContext().getPackageManager().getPackageArchiveInfo(out.getPath(), 0);
                if (info == null || !getContext().getPackageName().equals(info.packageName)) { out.delete(); call.reject("받은 파일이 나도보드 앱이 아니에요.", "not_app"); return; }
                long code = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
                JSObject r = new JSObject();
                r.put("size", got);
                r.put("version", info.versionName);
                r.put("code", code);
                r.put("newer", code > myCode());
                call.resolve(r);
            } catch (Exception e) {
                part.delete();
                call.reject("받는 중에 끊겼어요. 인터넷 연결을 확인해 주세요.", "net");
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        call.resolve();
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject r = new JSObject();
        r.put("allowed", allowed());
        call.resolve(r);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT < 26) { JSObject r = new JSObject(); r.put("allowed", true); call.resolve(r); return; }
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        try { startActivityForResult(call, i, "settingsBack"); }
        catch (Exception e) { call.reject("설정 화면을 열지 못했어요.", "no_settings"); }
    }

    @ActivityCallback
    private void settingsBack(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        r.put("allowed", allowed());
        call.resolve(r);
    }

    @PluginMethod
    public void install(PluginCall call) {
        File f = apkFile();
        if (!f.exists()) { call.reject("받은 파일이 없어요. 다시 받아 주세요.", "no_file"); return; }
        if (!allowed()) { call.reject("이 출처의 앱 설치 허용이 꺼져 있어요.", "not_allowed"); return; }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            // ACTION_INSTALL_PACKAGE: 안드로이드 설치 프로그램만 받는다. ACTION_VIEW 로 열면 APK를 받겠다는 다른 앱(예: Nomad Sculpt)이 있을 때
            // "연결 앱" 고르기 창이 먼저 떴다 (2026-12-05 실기기). 설치 프로그램이 없는 기기만 ACTION_VIEW 로
            Intent i = new Intent(Intent.ACTION_INSTALL_PACKAGE).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, false);
            try { getActivity().startActivity(i); }
            catch (ActivityNotFoundException e) {
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("설치 창을 띄우지 못했어요.", "no_installer");
        }
    }
}
