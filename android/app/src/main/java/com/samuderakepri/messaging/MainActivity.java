package com.samuderakepri.messaging;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private AudioFocusRequest activeAudioFocusRequest;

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
        configureWebViewForRealtimeMessaging();
        requestNotificationPermissionIfNeeded();
    }

    @Override
    public void onDestroy() {
        resetNativeCallAudioState();
        super.onDestroy();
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
    }
}
