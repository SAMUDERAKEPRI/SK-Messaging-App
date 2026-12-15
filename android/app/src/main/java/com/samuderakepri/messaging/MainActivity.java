package com.samuderakepri.messaging;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.MediaScannerConnection;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String MESSAGE_CHANNEL_ID = "sk_messages_v2";
    private static final String CALL_CHANNEL_ID = "sk_calls_v2";
    private static final String EXTRA_THREAD_ID = "sk_thread_id";
    private static final String EXTRA_CALL_ID = "sk_call_id";
    private static final String EXTRA_CALL_ACTION = "sk_call_action";
    private static final long MAX_SHARED_IMAGE_BYTES = 12L * 1024L * 1024L;
    private static final long MAX_SHARED_FILE_BYTES = 10L * 1024L * 1024L;
    private static final int MAX_SHARED_ITEMS = 6;
    private static final int MAX_DIRECT_DATA_URL_BYTES = 2 * 1024 * 1024;
    private static final int MAX_CHUNK_BYTES = 512 * 1024;

    private AudioFocusRequest activeAudioFocusRequest;
    private final AudioManager.OnAudioFocusChangeListener callAudioFocusListener = focusChange -> {
        // Dikelola oleh sistem Android dan WebRTC selama panggilan berlangsung.
    };
    private View rootContentView;
    private boolean isImmersiveCallMode = false;

    private MediaPlayer ringtonePlayer;
    private Ringtone fallbackRingtone;
    private MediaPlayer messageSoundPlayer;
    private Vibrator activeVibrator;
    private volatile String pendingNotificationActionJson;
    private volatile String pendingSharePayloadJson;
    private volatile String pendingShareId;
    private final Map<String, File> sharedTempFiles = new ConcurrentHashMap<>();
    private final Map<String, String> sharedTempMimeTypes = new ConcurrentHashMap<>();
    private final Map<String, List<String>> sharedFileIdsByShareId = new ConcurrentHashMap<>();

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
        createNotificationChannels();
        configureSystemBarInsets();
        configureWebViewForRealtimeMessaging();
        requestNotificationPermissionIfNeeded();
        handleNotificationIntent(getIntent(), false);
        handleShareIntent(getIntent(), false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationIntent(intent, true);
        handleShareIntent(intent, true);
    }

    @Override
    public void onDestroy() {
        applyImmersiveCallMode(false);
        stopNativeIncomingRingtone();
        releaseMessageSoundPlayer();
        resetNativeCallAudioState();
        super.onDestroy();
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }

        Uri msgSoundUri = Uri.parse(
            ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + R.raw.sk_message
        );
        AudioAttributes msgAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        NotificationChannel msgChannel = new NotificationChannel(
            MESSAGE_CHANNEL_ID,
            "Pesan Masuk SMessaging",
            NotificationManager.IMPORTANCE_HIGH
        );
        msgChannel.setDescription("Notifikasi pesan pribadi dan grup di layar ponsel");
        msgChannel.enableVibration(true);
        msgChannel.setVibrationPattern(new long[] { 0, 180, 80, 180 });
        msgChannel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        msgChannel.setSound(msgSoundUri, msgAttrs);
        manager.createNotificationChannel(msgChannel);

        Uri callSoundUri = Uri.parse(
            ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + R.raw.sk_ringtone
        );
        AudioAttributes callAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        NotificationChannel callChannel = new NotificationChannel(
            CALL_CHANNEL_ID,
            "Panggilan Masuk SMessaging",
            NotificationManager.IMPORTANCE_HIGH
        );
        callChannel.setDescription("Peringatan panggilan suara dan video masuk di layar kunci");
        callChannel.enableVibration(true);
        callChannel.setVibrationPattern(new long[] { 0, 500, 300, 500, 300, 500 });
        callChannel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        callChannel.setBypassDnd(true);
        callChannel.setSound(callSoundUri, callAttrs);
        manager.createNotificationChannel(callChannel);
    }

    private void configureLockScreenWake(boolean wake) {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(wake);
            }
            if (getWindow() != null) {
                if (wake) {
                    getWindow().addFlags(
                        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    );
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            }
        } catch (Exception ignored) {
            // Abaikan jika jendela aktivitas belum siap atau sedang ditutup.
        }
    }

    private int hashToNotificationId(String seed, int prefixOffset) {
        if (seed == null) {
            return prefixOffset;
        }
        int hash = 0;
        for (int i = 0; i < seed.length(); i++) {
            hash = (hash * 31 + seed.charAt(i));
        }
        int positive = Math.abs(hash) % 900_000_000;
        return prefixOffset + positive;
    }

    private boolean hasPostNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return (
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        );
    }

    private int pendingIntentFlags() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            : PendingIntent.FLAG_UPDATE_CURRENT;
    }

    @SuppressLint("MissingPermission")
    private boolean postNativeMessageNotification(
        String messageId,
        String threadId,
        String title,
        String body
    ) {
        if (!hasPostNotificationPermission()) {
            return false;
        }
        createNotificationChannels();

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        if (threadId != null && !threadId.isEmpty()) {
            openIntent.putExtra(EXTRA_THREAD_ID, threadId);
        }

        int notifId = hashToNotificationId(
            messageId != null && !messageId.isEmpty() ? messageId : String.valueOf(System.currentTimeMillis()),
            10_000
        );
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            notifId,
            openIntent,
            pendingIntentFlags()
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, MESSAGE_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(title != null && !title.isEmpty() ? title : "SMessaging")
            .setContentText(body != null && !body.isEmpty() ? body : "Pesan baru")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body != null ? body : "Pesan baru"))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_LIGHTS)
            .setContentIntent(contentIntent);

        try {
            NotificationManagerCompat.from(this).notify(notifId, builder.build());
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @SuppressLint("MissingPermission")
    private boolean postNativeCallNotification(
        String callId,
        String callerName,
        String callType
    ) {
        runOnUiThread(() -> {
            startNativeIncomingRingtone();
            configureLockScreenWake(true);
        });

        if (!hasPostNotificationPermission()) {
            return false;
        }
        createNotificationChannels();

        int notifId = hashToNotificationId(callId, 1_000_000_000);
        boolean isVideo = "video".equals(callType);
        String title = isVideo ? "Panggilan Video Masuk" : "Panggilan Suara Masuk";
        String safeCaller = callerName != null && !callerName.trim().isEmpty()
            ? callerName.trim()
            : "Anggota SMessaging";
        String body = safeCaller + " menelepon Anda di SMessaging";

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        openIntent.putExtra(EXTRA_CALL_ID, callId);
        openIntent.putExtra(EXTRA_CALL_ACTION, "open");
        PendingIntent fullScreenPi = PendingIntent.getActivity(
            this,
            notifId,
            openIntent,
            pendingIntentFlags()
        );

        Intent acceptIntent = new Intent(this, MainActivity.class);
        acceptIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        acceptIntent.putExtra(EXTRA_CALL_ID, callId);
        acceptIntent.putExtra(EXTRA_CALL_ACTION, "accept");
        PendingIntent acceptPi = PendingIntent.getActivity(
            this,
            notifId + 1,
            acceptIntent,
            pendingIntentFlags()
        );

        Intent rejectIntent = new Intent(this, MainActivity.class);
        rejectIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        rejectIntent.putExtra(EXTRA_CALL_ID, callId);
        rejectIntent.putExtra(EXTRA_CALL_ACTION, "reject");
        PendingIntent rejectPi = PendingIntent.getActivity(
            this,
            notifId + 2,
            rejectIntent,
            pendingIntentFlags()
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CALL_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_phone_call)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(fullScreenPi)
            .setFullScreenIntent(fullScreenPi, true)
            .addAction(android.R.drawable.ic_menu_call, "Terima", acceptPi)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Tolak", rejectPi);

        try {
            NotificationManagerCompat.from(this).notify(notifId, builder.build());
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void cancelNativeCallNotificationInternal(String callId) {
        runOnUiThread(() -> {
            stopNativeIncomingRingtone();
            configureLockScreenWake(false);
        });
        if (callId == null || callId.isEmpty()) {
            return;
        }
        try {
            int notifId = hashToNotificationId(callId, 1_000_000_000);
            NotificationManagerCompat.from(this).cancel(notifId);
        } catch (Exception ignored) {
            // Abaikan jika notifikasi sudah ditutup sistem.
        }
    }

    private Vibrator getDeviceVibrator() {
        if (activeVibrator != null) {
            return activeVibrator;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            if (vm != null) {
                activeVibrator = vm.getDefaultVibrator();
            }
        } else {
            activeVibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        }
        return activeVibrator;
    }

    private void triggerVibration(long[] pattern, boolean repeat) {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null && am.getRingerMode() == AudioManager.RINGER_MODE_SILENT) {
                return;
            }
            Vibrator vibrator = getDeviceVibrator();
            if (vibrator == null || !vibrator.hasVibrator()) {
                return;
            }
            int repeatIdx = repeat ? 0 : -1;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, repeatIdx));
            } else {
                vibrator.vibrate(pattern, repeatIdx);
            }
        } catch (Exception ignored) {
            // Abaikan error getaran.
        }
    }

    private void playNativeMessageSound() {
        triggerVibration(new long[] { 0, 140, 70, 140 }, false);
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null && am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) {
                return;
            }
            releaseMessageSoundPlayer();
            messageSoundPlayer = MediaPlayer.create(this, R.raw.sk_message);
            if (messageSoundPlayer != null) {
                messageSoundPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                messageSoundPlayer.setOnCompletionListener(mp -> releaseMessageSoundPlayer());
                messageSoundPlayer.setOnErrorListener((mp, what, extra) -> {
                    releaseMessageSoundPlayer();
                    return true;
                });
                messageSoundPlayer.start();
                return;
            }
        } catch (Exception ignored) {
            // Lanjut ke fallback RingtoneManager.
        }

        try {
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            Ringtone r = RingtoneManager.getRingtone(getApplicationContext(), uri);
            if (r != null) {
                r.play();
            }
        } catch (Exception ignored) {
            // Abaikan.
        }
    }

    private void releaseMessageSoundPlayer() {
        try {
            if (messageSoundPlayer != null) {
                if (messageSoundPlayer.isPlaying()) {
                    messageSoundPlayer.stop();
                }
                messageSoundPlayer.release();
                messageSoundPlayer = null;
            }
        } catch (Exception ignored) {
            messageSoundPlayer = null;
        }
    }

    private void startNativeIncomingRingtone() {
        stopNativeIncomingRingtone();
        triggerVibration(new long[] { 0, 500, 300, 500, 300 }, true);

        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null && am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) {
                return;
            }

            ringtonePlayer = new MediaPlayer();
            ringtonePlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            ringtonePlayer.setOnErrorListener((mp, what, extra) -> {
                stopNativeIncomingRingtone();
                return true;
            });
            Uri ringUri = Uri.parse(
                ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + R.raw.sk_ringtone
            );
            ringtonePlayer.setDataSource(getApplicationContext(), ringUri);
            ringtonePlayer.setLooping(true);
            ringtonePlayer.prepare();
            ringtonePlayer.start();
            return;
        } catch (Exception ignored) {
            try {
                if (ringtonePlayer != null) {
                    ringtonePlayer.release();
                    ringtonePlayer = null;
                }
            } catch (Exception ignoredInner) {
                ringtonePlayer = null;
            }
        }

        try {
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            fallbackRingtone = RingtoneManager.getRingtone(getApplicationContext(), uri);
            if (fallbackRingtone != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    fallbackRingtone.setLooping(true);
                }
                fallbackRingtone.play();
            }
        } catch (Exception ignored) {
            // Abaikan.
        }
    }

    private void stopNativeIncomingRingtone() {
        try {
            if (activeVibrator != null) {
                activeVibrator.cancel();
            }
        } catch (Exception ignored) {
            // Abaikan.
        }

        try {
            if (ringtonePlayer != null) {
                if (ringtonePlayer.isPlaying()) {
                    ringtonePlayer.stop();
                }
                ringtonePlayer.release();
                ringtonePlayer = null;
            }
        } catch (Exception ignored) {
            ringtonePlayer = null;
        }

        try {
            if (fallbackRingtone != null) {
                if (fallbackRingtone.isPlaying()) {
                    fallbackRingtone.stop();
                }
                fallbackRingtone = null;
            }
        } catch (Exception ignored) {
            fallbackRingtone = null;
        }
    }

    private void handleNotificationIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null) {
            return;
        }
        String threadId = intent.getStringExtra(EXTRA_THREAD_ID);
        String callId = intent.getStringExtra(EXTRA_CALL_ID);
        String callAction = intent.getStringExtra(EXTRA_CALL_ACTION);

        if ((threadId == null || threadId.isEmpty()) && (callId == null || callId.isEmpty())) {
            return;
        }

        try {
            JSONObject json = new JSONObject();
            if (callId != null && !callId.isEmpty()) {
                cancelNativeCallNotificationInternal(callId);
                json.put("kind", "call");
                json.put("callId", callId);
                json.put("action", callAction != null && !callAction.isEmpty() ? callAction : "open");
            } else {
                json.put("kind", "message");
                json.put("threadId", threadId);
                json.put("action", "open");
            }

            String payload = json.toString();
            pendingNotificationActionJson = payload;

            if (dispatchImmediately && getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                String script =
                    "window.dispatchEvent(new CustomEvent('sk-native-notification-action',{detail:" +
                    payload +
                    "}));";
                runOnUiThread(() -> webView.evaluateJavascript(script, null));
            }
        } catch (Exception ignored) {
            // Abaikan kesalahan serialisasi payload intent.
        }
    }

    private void cleanupStaleSharedCacheFiles(File sharedDir) {
        if (sharedDir == null || !sharedDir.exists()) {
            return;
        }
        long cutoff = System.currentTimeMillis() - (12L * 3600L * 1000L);
        File[] files = sharedDir.listFiles();
        if (files == null) {
            return;
        }
        for (File file : files) {
            if (file != null && file.isFile() && file.lastModified() < cutoff) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }

    @SuppressWarnings("deprecation")
    private Uri getSingleSharedStreamUri(Intent intent) {
        if (intent == null) {
            return null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    @SuppressWarnings("deprecation")
    private ArrayList<Uri> getMultipleSharedStreamUris(Intent intent) {
        if (intent == null) {
            return null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
    }

    private String sanitizeSharedFileName(String rawName, String mimeType) {
        String candidate = rawName != null ? rawName.trim() : "";
        int slashIdx = Math.max(candidate.lastIndexOf('/'), candidate.lastIndexOf('\\'));
        if (slashIdx >= 0 && slashIdx + 1 < candidate.length()) {
            candidate = candidate.substring(slashIdx + 1);
        }
        candidate = candidate.replaceAll("[^a-zA-Z0-9._-]", "_").replaceAll("\\.\\.+", ".");
        while (candidate.startsWith(".")) {
            candidate = candidate.substring(1);
        }
        String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType);
        if (candidate.isEmpty()) {
            String safeExt = (ext != null && !ext.isEmpty()) ? ext : "bin";
            return "shared_" + System.currentTimeMillis() + "." + safeExt;
        }
        if (!candidate.contains(".") && ext != null && !ext.isEmpty()) {
            candidate = candidate + "." + ext;
        }
        return candidate.length() > 100 ? candidate.substring(candidate.length() - 100) : candidate;
    }

    private JSONObject copySharedUriToCache(Uri uri, File sharedDir, String shareId, List<String> createdFileIds) {
        if (uri == null) {
            return null;
        }
        ContentResolver resolver = getContentResolver();
        String detectedName = null;
        long reportedSize = -1L;

        try (Cursor cursor = resolver.query(
            uri,
            new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE },
            null,
            null,
            null
        )) {
            if (cursor != null && cursor.moveToFirst()) {
                int nameCol = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (nameCol >= 0 && !cursor.isNull(nameCol)) {
                    detectedName = cursor.getString(nameCol);
                }
                int sizeCol = cursor.getColumnIndex(OpenableColumns.SIZE);
                if (sizeCol >= 0 && !cursor.isNull(sizeCol)) {
                    reportedSize = cursor.getLong(sizeCol);
                }
            }
        } catch (Exception ignored) {
            // Gunakan fallback segmen URI.
        }

        if (detectedName == null || detectedName.trim().isEmpty()) {
            detectedName = uri.getLastPathSegment();
        }

        String rawMime = resolver.getType(uri);
        String mimeType = (rawMime != null && !rawMime.trim().isEmpty())
            ? rawMime.trim().toLowerCase()
            : "application/octet-stream";
        if ("image/jpg".equals(mimeType) || "image/pjpeg".equals(mimeType)) {
            mimeType = "image/jpeg";
        }
        if ("application/octet-stream".equals(mimeType) && detectedName != null) {
            int dotIdx = detectedName.lastIndexOf('.');
            if (dotIdx >= 0 && dotIdx + 1 < detectedName.length()) {
                String extLower = detectedName.substring(dotIdx + 1).toLowerCase();
                String guessed = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extLower);
                if (guessed != null && !guessed.isEmpty()) {
                    mimeType = guessed.toLowerCase();
                }
            }
        }

        String safeName = sanitizeSharedFileName(detectedName, mimeType);
        long maxBytes = mimeType.startsWith("image/") ? MAX_SHARED_IMAGE_BYTES : MAX_SHARED_FILE_BYTES;
        String fileId = "shf_" + UUID.randomUUID().toString().replace("-", "");

        try {
            if (reportedSize > maxBytes) {
                JSONObject oversized = new JSONObject();
                oversized.put("id", fileId);
                oversized.put("fileName", safeName);
                oversized.put("mimeType", mimeType);
                oversized.put("sizeBytes", reportedSize);
                oversized.put("tooLarge", true);
                return oversized;
            }

            if (!sharedDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                sharedDir.mkdirs();
            }

            File outFile = new File(sharedDir, fileId + "_" + safeName);
            long totalRead = 0L;
            boolean exceeded = false;

            try (
                InputStream in = resolver.openInputStream(uri);
                FileOutputStream out = new FileOutputStream(outFile)
            ) {
                if (in == null) {
                    return null;
                }
                byte[] buffer = new byte[16 * 1024];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    totalRead += read;
                    if (totalRead > maxBytes) {
                        exceeded = true;
                        break;
                    }
                    out.write(buffer, 0, read);
                }
                out.flush();
            }

            if (exceeded || totalRead <= 0L) {
                //noinspection ResultOfMethodCallIgnored
                outFile.delete();
                if (exceeded) {
                    JSONObject oversized = new JSONObject();
                    oversized.put("id", fileId);
                    oversized.put("fileName", safeName);
                    oversized.put("mimeType", mimeType);
                    oversized.put("sizeBytes", totalRead);
                    oversized.put("tooLarge", true);
                    return oversized;
                }
                return null;
            }

            sharedTempFiles.put(fileId, outFile);
            sharedTempMimeTypes.put(fileId, mimeType);
            createdFileIds.add(fileId);

            JSONObject entry = new JSONObject();
            entry.put("id", fileId);
            entry.put("fileName", safeName);
            entry.put("mimeType", mimeType);
            entry.put("sizeBytes", totalRead);
            entry.put("cachePath", outFile.getAbsolutePath());
            entry.put("tooLarge", false);
            return entry;
        } catch (Exception ignored) {
            return null;
        }
    }

    private void dispatchSharePayloadToWebView(String payloadJson) {
        if (payloadJson == null || payloadJson.isEmpty()) {
            return;
        }
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        WebView webView = getBridge().getWebView();
        String quoted = JSONObject.quote(payloadJson);
        String script =
            "(function(){try{" +
            "var p=JSON.parse(" + quoted + ");" +
            "window.__pendingSharePayload=p;" +
            "window.__getPendingShare=function(){return window.__pendingSharePayload||null;};" +
            "window.dispatchEvent(new CustomEvent('smessaging:share-received',{detail:p}));" +
            "}catch(e){}})();";
        runOnUiThread(() -> webView.evaluateJavascript(script, null));
    }

    private void handleShareIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null) {
            return;
        }
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            return;
        }
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            return;
        }

        try {
            String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            CharSequence extraTextCs = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            String sharedText = extraTextCs != null ? extraTextCs.toString().trim() : "";

            Set<Uri> uris = new LinkedHashSet<>();
            if (Intent.ACTION_SEND.equals(action)) {
                Uri single = getSingleSharedStreamUri(intent);
                if (single != null) {
                    uris.add(single);
                }
            } else {
                ArrayList<Uri> multi = getMultipleSharedStreamUris(intent);
                if (multi != null) {
                    for (Uri u : multi) {
                        if (u != null) {
                            uris.add(u);
                        }
                    }
                }
            }

            ClipData clipData = intent.getClipData();
            if (clipData != null) {
                for (int i = 0; i < clipData.getItemCount(); i++) {
                    ClipData.Item item = clipData.getItemAt(i);
                    if (item == null) continue;
                    if (item.getUri() != null) {
                        uris.add(item.getUri());
                    } else if (sharedText.isEmpty() && item.getText() != null) {
                        sharedText = item.getText().toString().trim();
                    }
                }
            }

            File sharedDir = new File(getCacheDir(), "shared_incoming");
            cleanupStaleSharedCacheFiles(sharedDir);

            String shareId = "share_" + UUID.randomUUID().toString().replace("-", "");
            List<String> createdFileIds = new ArrayList<>();
            JSONArray filesArray = new JSONArray();
            int count = 0;
            for (Uri uri : uris) {
                if (count >= MAX_SHARED_ITEMS) {
                    break;
                }
                JSONObject fileMeta = copySharedUriToCache(uri, sharedDir, shareId, createdFileIds);
                if (fileMeta != null) {
                    filesArray.put(fileMeta);
                    count++;
                }
            }

            String safeSubject = subject != null ? subject.trim() : "";
            if (sharedText.isEmpty() && safeSubject.isEmpty() && filesArray.length() == 0) {
                return;
            }

            if (!createdFileIds.isEmpty()) {
                sharedFileIdsByShareId.put(shareId, createdFileIds);
            }

            JSONObject payload = new JSONObject();
            payload.put("id", shareId);
            payload.put(
                "action",
                Intent.ACTION_SEND_MULTIPLE.equals(action) ? "send_multiple" : "send"
            );
            payload.put("subject", safeSubject);
            payload.put("text", sharedText);
            payload.put("receivedAt", System.currentTimeMillis());
            payload.put("files", filesArray);

            String json = payload.toString();
            pendingShareId = shareId;
            pendingSharePayloadJson = json;

            // Kosongkan action setelah diproses agar tidak terpicu ulang saat recreate.
            intent.setAction(null);

            if (dispatchImmediately) {
                dispatchSharePayloadToWebView(json);
            }
        } catch (Exception ignored) {
            // Abaikan error share intent yang rusak agar aplikasi tetap terbuka normal.
        }
    }

    private void clearPendingShareInternal(String shareId) {
        String currentId = pendingShareId;
        String key = (shareId != null && !shareId.trim().isEmpty()) ? shareId.trim() : currentId;
        if (shareId == null || shareId.trim().isEmpty() || shareId.equals(currentId)) {
            pendingSharePayloadJson = null;
            pendingShareId = null;
        }
        if (key != null) {
            List<String> ids = sharedFileIdsByShareId.remove(key);
            if (ids != null) {
                for (String fid : ids) {
                    File f = sharedTempFiles.remove(fid);
                    sharedTempMimeTypes.remove(fid);
                    if (f != null && f.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            }
        }
    }

    private String readSharedFileChunkInternal(String fileId, int offset, int length) {
        if (fileId == null || fileId.trim().isEmpty()) {
            return "";
        }
        File file = sharedTempFiles.get(fileId.trim());
        if (file == null || !file.exists() || !file.isFile()) {
            return "";
        }
        int safeOffset = Math.max(0, offset);
        int safeLen = Math.max(1, Math.min(length, MAX_CHUNK_BYTES));
        long fileLen = file.length();
        if (safeOffset >= fileLen) {
            return "";
        }
        int toRead = (int) Math.min(safeLen, fileLen - safeOffset);
        byte[] buffer = new byte[toRead];
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            raf.seek(safeOffset);
            int total = 0;
            while (total < toRead) {
                int r = raf.read(buffer, total, toRead - total);
                if (r <= 0) break;
                total += r;
            }
            if (total <= 0) {
                return "";
            }
            return Base64.encodeToString(buffer, 0, total, Base64.NO_WRAP);
        } catch (Exception ignored) {
            return "";
        }
    }

    private String readSharedFileDataUrlInternal(String fileId) {
        if (fileId == null || fileId.trim().isEmpty()) {
            return "";
        }
        File file = sharedTempFiles.get(fileId.trim());
        if (file == null || !file.exists() || !file.isFile()) {
            return "";
        }
        if (file.length() <= 0L || file.length() > MAX_DIRECT_DATA_URL_BYTES) {
            return "";
        }
        String mime = sharedTempMimeTypes.get(fileId.trim());
        if (mime == null || mime.isEmpty()) {
            mime = "application/octet-stream";
        }
        try (
            FileInputStream fis = new FileInputStream(file);
            ByteArrayOutputStream baos = new ByteArrayOutputStream((int) file.length())
        ) {
            byte[] buf = new byte[16 * 1024];
            int r;
            while ((r = fis.read(buf)) != -1) {
                baos.write(buf, 0, r);
            }
            return "data:" + mime + ";base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception ignored) {
            return "";
        }
    }

    private void setKeepAliveServiceEnabled(boolean enabled) {
        Intent serviceIntent = new Intent(this, SKKeepAliveService.class);
        try {
            if (enabled) {
                ContextCompat.startForegroundService(this, serviceIntent);
            } else {
                stopService(serviceIntent);
            }
        } catch (Exception ignored) {
            // Abaikan jika sistem menunda startForegroundService.
        }
    }

    private boolean isIgnoringBatteryOptimizationsInternal() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return true;
        }
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
    }

    @SuppressLint("BatteryLife")
    private void requestIgnoreBatteryOptimizationsInternal() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return;
        }
        try {
            if (isIgnoringBatteryOptimizationsInternal()) {
                return;
            }
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + getPackageName()));
            startActivity(intent);
        } catch (Exception ignored) {
            try {
                startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            } catch (Exception ignoredFallback) {
                // Abaikan jika layar pengaturan baterai tidak tersedia.
            }
        }
    }

    private void configureSystemBarInsets() {
        rootContentView = findViewById(android.R.id.content);
        if (rootContentView == null) {
            return;
        }
        ViewCompat.setOnApplyWindowInsetsListener(rootContentView, (view, windowInsets) -> {
            if (isImmersiveCallMode) {
                view.setPadding(0, 0, 0, 0);
                return new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                        Insets.NONE
                    )
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                    .setVisible(WindowInsetsCompat.Type.ime(), false)
                    .build();
            }
            Insets systemBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            boolean imeVisible =
                windowInsets.isVisible(WindowInsetsCompat.Type.ime()) || imeInsets.bottom > 0;
            // Capacitor SystemBars sudah menerapkan padding IME pada DecorView.
            // Jangan terapkan imeInsets.bottom lagi di rootContentView agar tidak muncul celah putih
            // ganda di atas keyboard pada Android 15+ / HyperOS.
            int bottomPadding = imeVisible ? 0 : systemBars.bottom;
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, bottomPadding);
            return new WindowInsetsCompat.Builder(windowInsets)
                .setInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                    Insets.NONE
                )
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .setVisible(WindowInsetsCompat.Type.ime(), false)
                .build();
        });
        ViewCompat.requestApplyInsets(rootContentView);
    }

    private void applyImmersiveCallMode(boolean enabled) {
        isImmersiveCallMode = enabled;
        try {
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
        } catch (Exception ignored) {
            // Abaikan jika jendela belum siap.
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
        // Pastikan nada dering panggilan masuk berhenti total sebelum beralih ke audio komunikasi.
        stopNativeIncomingRingtone();
        configureLockScreenWake(true);

        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            return;
        }

        try {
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
                        .setOnAudioFocusChangeListener(callAudioFocusListener)
                        .build();
                }
                audioManager.requestAudioFocus(activeAudioFocusRequest);
            } else {
                audioManager.requestAudioFocus(
                    callAudioFocusListener,
                    AudioManager.STREAM_VOICE_CALL,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }
        } catch (Exception ignored) {
            // Jangan gagalkan panggilan jika sistem menolak permintaan fokus audio.
        }

        try {
            audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
        } catch (Exception ignored) {
            // Abaikan pembatasan mode audio perangkat tertentu.
        }

        try {
            audioManager.setMicrophoneMute(false);
        } catch (Exception ignored) {
            // Abaikan pembatasan mute mikrofon pada perangkat tertentu.
        }

        try {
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
        } catch (Exception ignored) {
            // Abaikan jika perangkat membatasi pengaturan volume STREAM_VOICE_CALL.
        }

        applySpeakerOrEarpieceDevice(audioManager, speakerOn);
    }

    private void applySpeakerOrEarpieceDevice(AudioManager audioManager, boolean speakerOn) {
        try {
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
        } catch (Exception ignored) {
            try {
                audioManager.setSpeakerphoneOn(speakerOn);
            } catch (Exception ignoredFallback) {
                // Abaikan error routing speaker pada perangkat tertentu.
            }
        }
    }

    private void resetNativeCallAudioState() {
        configureLockScreenWake(false);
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
            audioManager.setMicrophoneMute(false);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && activeAudioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(activeAudioFocusRequest);
                activeAudioFocusRequest = null;
            } else {
                audioManager.abandonAudioFocus(callAudioFocusListener);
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
            String cleanBase64 = base64Data.trim();
            int commaIndex = cleanBase64.indexOf(',');
            if (cleanBase64.startsWith("data:") && commaIndex >= 0) {
                cleanBase64 = cleanBase64.substring(commaIndex + 1);
            }
            byte[] bytes = Base64.decode(cleanBase64, Base64.DEFAULT);
            if (bytes == null || bytes.length == 0) {
                return "error:Berkas media tidak valid";
            }
            String safeMime = (mimeType != null && !mimeType.trim().isEmpty())
                ? mimeType.trim().toLowerCase()
                : "image/jpeg";
            if ("image/jpg".equals(safeMime) || "image/pjpeg".equals(safeMime)) {
                safeMime = "image/jpeg";
            }
            String safeName = (rawFileName != null && !rawFileName.trim().isEmpty())
                ? rawFileName.trim()
                : "";
            int slashIdx = Math.max(safeName.lastIndexOf('/'), safeName.lastIndexOf('\\'));
            if (slashIdx >= 0 && slashIdx + 1 < safeName.length()) {
                safeName = safeName.substring(slashIdx + 1);
            }
            safeName = safeName.replaceAll("[^a-zA-Z0-9._-]", "_").replaceAll("\\.\\.+", ".");
            while (safeName.startsWith(".")) {
                safeName = safeName.substring(1);
            }
            if (safeName.isEmpty()) {
                safeName = safeMime.startsWith("image/")
                    ? "smessaging_media.jpg"
                    : safeMime.contains("zip")
                        ? "smessaging_archive.zip"
                        : "smessaging_file.bin";
            }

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
            MediaScannerConnection.scanFile(
                getApplicationContext(),
                new String[] { outFile.getAbsolutePath() },
                new String[] { safeMime },
                null
            );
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
                    try {
                        audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    } catch (Exception ignored) {
                        // Abaikan pembatasan mode audio perangkat tertentu.
                    }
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

        @JavascriptInterface
        public void playMessageSound() {
            runOnUiThread(MainActivity.this::playNativeMessageSound);
        }

        @JavascriptInterface
        public void startIncomingRingtone() {
            runOnUiThread(MainActivity.this::startNativeIncomingRingtone);
        }

        @JavascriptInterface
        public void stopIncomingRingtone() {
            runOnUiThread(MainActivity.this::stopNativeIncomingRingtone);
        }

        @JavascriptInterface
        public boolean showIncomingMessageNotification(
            String messageId,
            String threadId,
            String title,
            String body
        ) {
            return postNativeMessageNotification(messageId, threadId, title, body);
        }

        @JavascriptInterface
        public boolean showIncomingCallNotification(
            String callId,
            String callerName,
            String callType
        ) {
            return postNativeCallNotification(callId, callerName, callType);
        }

        @JavascriptInterface
        public void cancelIncomingCallNotification(String callId) {
            cancelNativeCallNotificationInternal(callId);
        }

        @JavascriptInterface
        public void setBackgroundKeepAliveEnabled(boolean enabled) {
            runOnUiThread(() -> setKeepAliveServiceEnabled(enabled));
        }

        @JavascriptInterface
        public boolean isIgnoringBatteryOptimizations() {
            return isIgnoringBatteryOptimizationsInternal();
        }

        @JavascriptInterface
        public void requestIgnoreBatteryOptimizations() {
            runOnUiThread(MainActivity.this::requestIgnoreBatteryOptimizationsInternal);
        }

        @JavascriptInterface
        public String consumePendingNotificationAction() {
            String payload = pendingNotificationActionJson;
            pendingNotificationActionJson = null;
            return payload != null ? payload : "";
        }

        @JavascriptInterface
        public String getPendingShareJson() {
            String payload = pendingSharePayloadJson;
            return payload != null ? payload : "";
        }

        @JavascriptInterface
        public void clearPendingShare(String shareId) {
            clearPendingShareInternal(shareId);
        }

        @JavascriptInterface
        public String readSharedFileChunk(String fileId, int offset, int length) {
            return readSharedFileChunkInternal(fileId, offset, length);
        }

        @JavascriptInterface
        public String readSharedFileDataUrl(String fileId) {
            return readSharedFileDataUrlInternal(fileId);
        }
    }
}
