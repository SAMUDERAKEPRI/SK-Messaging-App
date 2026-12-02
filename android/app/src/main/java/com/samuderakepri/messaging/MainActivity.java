package com.samuderakepri.messaging;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private AudioFocusRequest activeAudioFocusRequest;
    private View rootContentView;
    private boolean isImmersiveCallMode = false;

    private final ActivityResultLauncher<String> notificationPermissionLauncher =
        registerForActivityResult(
            new ActivityResultContracts.RequestPermission(),
            isGranted -> {
                // Hasil izin notifikasi dikelola oleh sistem Android 13+.
            }
        );

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBarInsets();
        configureWebViewForRealtimeMessaging();
        requestNotificationPermissionIfNeeded();
    }

    @Override
    public void onDestroy() {
        applyImmersiveCallMode(false);
        resetNativeCallAudioState();
        super.onDestroy();
    }

    private void configureSystemBarInsets() {
        rootContentView = findViewById(android.R.id.content);
        if (rootContentView == null) {
            return;
        }
        ViewCompat.setOnApplyWindowInsetsListener(rootContentView, (view, windowInsets) -> {
            if (isImmersiveCallMode) {
                view.setPadding(0, 0, 0, 0);
                return windowInsets;
            }
            Insets systemBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            int bottomPadding = Math.max(systemBars.bottom, imeInsets.bottom);
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, bottomPadding);
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(rootContentView);
    }

    private void applyImmersiveCallMode(boolean enabled) {
        isImmersiveCallMode = enabled;
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
            getWindow(),
            getWindow().getDecorView()
        );
        if (controller != null) {
            if (enabled) {
                controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
                controller.hide(WindowInsetsCompat.Type.systemBars());
            } else {
                controller.show(WindowInsetsCompat.Type.systemBars());
            }
        }
        if (rootContentView != null) {
            ViewCompat.requestApplyInsets(rootContentView);
        }
    }

    private void configureWebViewForRealtimeMessaging() {
        if (getBridge() == null) {
            return;
        }
        WebView webView = getBridge().getWebView();
        if (webView == null) {
            return;
        }
        WebSettings settings = webView.getSettings();
        // Izinkan pemutaran audio/video panggilan WebRTC tanpa jeda gestur tambahan.
        settings.setMediaPlaybackRequiresUserGesture(false);
        // Pastikan dialog/aliran izin & autentikasi tidak terblokir WebView.
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        webView.addJavascriptInterface(new SKAudioBridge(), "SKAndroidAudio");
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return;
        }
        if (
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
        }
    }

    private void applyNativeCallAudioRouting(boolean speakerOn) {
        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (activeAudioFocusRequest == null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                activeAudioFocusRequest = new AudioFocusRequest.Builder(
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                )
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(true)
                    .build();
            }
            audioManager.requestAudioFocus(activeAudioFocusRequest);
        } else {
            audioManager.requestAudioFocus(
                null,
                AudioManager.STREAM_VOICE_CALL,
                AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
            );
        }

        audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);

        // Pastikan volume panggilan suara tidak terjebak di level 0 saat panggilan dimulai.
        int currentVoiceVolume = audioManager.getStreamVolume(AudioManager.STREAM_VOICE_CALL);
        if (currentVoiceVolume == 0) {
            int maxVoiceVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL);
            if (maxVoiceVolume > 0) {
                audioManager.setStreamVolume(
                    AudioManager.STREAM_VOICE_CALL,
                    Math.max(1, (int) Math.round(maxVoiceVolume * 0.65)),
                    0
                );
            }
        }

        applySpeakerOrEarpieceDevice(audioManager, speakerOn);
    }

    private void applySpeakerOrEarpieceDevice(AudioManager audioManager, boolean speakerOn) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            int desiredType = speakerOn
                ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
            List<AudioDeviceInfo> devices = audioManager.getAvailableCommunicationDevices();
            AudioDeviceInfo target = null;
            for (AudioDeviceInfo device : devices) {
                if (device.getType() == desiredType) {
                    target = device;
                    break;
                }
            }
            if (target != null) {
                audioManager.setCommunicationDevice(target);
            } else {
                audioManager.setSpeakerphoneOn(speakerOn);
            }
        } else {
            audioManager.setSpeakerphoneOn(speakerOn);
        }
    }

    private void resetNativeCallAudioState() {
        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                audioManager.clearCommunicationDevice();
            } else {
                audioManager.setSpeakerphoneOn(false);
            }
            audioManager.setMode(AudioManager.MODE_NORMAL);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && activeAudioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(activeAudioFocusRequest);
                activeAudioFocusRequest = null;
            } else {
                audioManager.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {
            // Abaikan error pelepasan audio saat aktivitas ditutup.
        }
    }

    private String saveMediaBytesToDevice(String base64Data, String mimeType, String rawFileName) {
        try {
            if (base64Data == null || base64Data.isEmpty()) {
                return "error:Data media kosong";
            }
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
            if (bytes == null || bytes.length == 0) {
                return "error:Berkas media tidak valid";
            }
            String safeMime = (mimeType != null && !mimeType.trim().isEmpty())
                ? mimeType.trim()
                : "image/jpeg";
            String safeName = (rawFileName != null && !rawFileName.trim().isEmpty())
                ? rawFileName.trim().replaceAll("[^a-zA-Z0-9._-]", "_")
                : "smessaging_media.jpg";

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, safeMime);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                Uri collectionUri;
                if (safeMime.startsWith("image/")) {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + File.separator + "SMessaging"
                    );
                    collectionUri = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                } else if (safeMime.startsWith("video/")) {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_MOVIES + File.separator + "SMessaging"
                    );
                    collectionUri = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                } else {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_DOWNLOADS + File.separator + "SMessaging"
                    );
                    collectionUri = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                }

                Uri itemUri = resolver.insert(collectionUri, values);
                if (itemUri == null) {
                    return "error:Tidak dapat membuat berkas di penyimpanan";
                }
                try (OutputStream out = resolver.openOutputStream(itemUri)) {
                    if (out == null) {
                        resolver.delete(itemUri, null, null);
                        return "error:Gagal membuka aliran tulis penyimpanan";
                    }
                    out.write(bytes);
                    out.flush();
                } catch (Exception writeErr) {
                    resolver.delete(itemUri, null, null);
                    return "error:" + writeErr.getMessage();
                }

                ContentValues publishValues = new ContentValues();
                publishValues.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(itemUri, publishValues, null, null);
                return "ok";
            }

            File dir = getExternalFilesDir(
                safeMime.startsWith("image/")
                    ? Environment.DIRECTORY_PICTURES
                    : Environment.DIRECTORY_DOWNLOADS
            );
            if (dir == null) {
                dir = getFilesDir();
            }
            if (!dir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
            }
            File outFile = new File(dir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }
            return "ok";
        } catch (Exception e) {
            return "error:" + (e.getMessage() != null ? e.getMessage() : "Gagal menyimpan media");
        }
    }

    public class SKAudioBridge {
        @JavascriptInterface
        public boolean isNativeAudioAvailable() {
            return true;
        }

        @JavascriptInterface
        public void configureCallAudio(boolean isVideoCall, boolean speakerOn) {
            runOnUiThread(() -> applyNativeCallAudioRouting(speakerOn));
        }

        @JavascriptInterface
        public void setSpeakerphone(boolean enabled) {
            runOnUiThread(() -> {
                AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (audioManager != null) {
                    audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    applySpeakerOrEarpieceDevice(audioManager, enabled);
                }
            });
        }

        @JavascriptInterface
        public void resetCallAudio() {
            runOnUiThread(MainActivity.this::resetNativeCallAudioState);
        }

        @JavascriptInterface
        public void setImmersiveMode(boolean enabled) {
            runOnUiThread(() -> applyImmersiveCallMode(enabled));
        }

        @JavascriptInterface
        public String saveMediaToDevice(String base64Data, String mimeType, String fileName) {
            return saveMediaBytesToDevice(base64Data, mimeType, fileName);
        }
    }
}
