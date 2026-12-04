package com.atrnova.nadoboard;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

// 나도보드 보안 저장소 (2026-12-04 보안 점검): Anthropic API 키 같은 비밀 값을 웹뷰 localStorage(평문) 대신
// 안드로이드 Keystore의 AES 키로 암호화(AES-GCM)해 앱 전용 SharedPreferences에 둔다.
// Keystore 키는 기기 밖으로 꺼낼 수 없어서, 백업이나 파일 복사로 값이 새어도 다른 기기에서는 풀 수 없다.
@CapacitorPlugin(name = "NadoSecret")
public class NadoSecretPlugin extends Plugin {
    private static final String ALIAS = "nadoboard-secret", PREFS = "nado_secret";

    private SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return g.generateKey();
    }

    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    private static String okName(PluginCall call) {
        String n = call.getString("name", "");
        return n != null && n.matches("[a-z0-9-]{1,40}") ? n : null;
    }

    @PluginMethod
    public void get(PluginCall call) {
        String name = okName(call);
        if (name == null) { call.reject("이름이 올바르지 않아요.", "bad_name"); return; }
        JSObject r = new JSObject();
        String stored = prefs().getString(name, null);
        if (stored == null) { r.put("value", ""); call.resolve(r); return; }
        try {
            byte[] all = Base64.decode(stored, Base64.NO_WRAP);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 0, 12));
            r.put("value", new String(c.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8));
            call.resolve(r);
        } catch (Exception e) {
            // 풀 수 없는 값(키가 바뀜 등): 지우고 빈 값으로 — 사용자가 키를 다시 넣으면 된다
            prefs().edit().remove(name).apply();
            r.put("value", "");
            call.resolve(r);
        }
    }

    @PluginMethod
    public void set(PluginCall call) {
        String name = okName(call), value = call.getString("value", "");
        if (name == null) { call.reject("이름이 올바르지 않아요.", "bad_name"); return; }
        try {
            if (value == null || value.isEmpty()) { prefs().edit().remove(name).commit(); call.resolve(); return; }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = c.getIV(), enc = c.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] all = new byte[iv.length + enc.length];
            System.arraycopy(iv, 0, all, 0, iv.length);
            System.arraycopy(enc, 0, all, iv.length, enc.length);
            prefs().edit().putString(name, Base64.encodeToString(all, Base64.NO_WRAP)).commit();
            call.resolve();
        } catch (Exception e) {
            call.reject("보안 저장소에 넣지 못했어요: " + e.getMessage(), "secret_failed");
        }
    }
}
