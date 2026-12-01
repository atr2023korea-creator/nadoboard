package com.atrnova.nadoboard;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 나도보드 [파일 → 인쇄·PDF로 저장]: 편집기가 만든 인쇄용 HTML을 보이지 않는 WebView에 그린 뒤
// 안드로이드 인쇄 창(PrintManager)을 연다. 인쇄 창에서 'PDF로 저장'을 고르면 PDF 파일이 된다.
@CapacitorPlugin(name = "NadoPrint")
public class NadoPrintPlugin extends Plugin {
    private WebView keep; // 인쇄가 끝날 때까지 WebView가 사라지지 않게 붙잡아 둔다

    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html");
        if (html == null || html.isEmpty()) { call.reject("인쇄할 내용이 없어요.", "empty"); return; }
        String name = call.getString("name", "NadoBoard");
        boolean landscape = Boolean.TRUE.equals(call.getBoolean("landscape", false));
        getActivity().runOnUiThread(() -> {
            try {
                WebView w = new WebView(getActivity());
                keep = w;
                w.setWebViewClient(new WebViewClient() {
                    private boolean done = false;
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (done) return;
                        done = true;
                        try {
                            PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                            PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(name);
                            PrintAttributes.Builder b = new PrintAttributes.Builder()
                                .setMediaSize(landscape ? PrintAttributes.MediaSize.ISO_A4.asLandscape() : PrintAttributes.MediaSize.ISO_A4);
                            pm.print(name, adapter, b.build());
                            call.resolve();
                        } catch (Exception e) {
                            call.reject("인쇄 창을 열지 못했어요: " + e.getMessage(), "print_failed");
                        }
                    }
                });
                w.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            } catch (Exception e) {
                call.reject("인쇄를 준비하지 못했어요: " + e.getMessage(), "print_failed");
            }
        });
    }
}
