package com.challenger.app;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.net.URI;
import java.net.URISyntaxException;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "ChallengerUpdater")
public class ChallengerUpdaterPlugin extends Plugin {
    private static final String APK_NAME = "CHALLENGER-latest.apk";
    private static final Pattern APK_RELEASE_PATH = Pattern.compile(
        "^/challengers-live/Challenger-live/releases/download/v\\d+\\.\\d+\\.\\d+(?:[-.][A-Za-z0-9.-]+)?/CHALLENGER\\.apk$");

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String sha256 = call.getString("sha256", "");
        if (!isAllowedApkUrl(url)) {
            call.reject("An official CHALLENGER release APK URL is required");
            return;
        }
        sha256 = sha256.trim().toLowerCase(Locale.ROOT);
        if (!isValidSha256(sha256)) {
            call.reject("A valid APK SHA-256 checksum is required");
            return;
        }

        Context context = getContext();
        File apk = new File(context.getCacheDir(), APK_NAME);
        if (apk.exists() && !apk.delete()) {
            call.reject("Could not prepare a clean APK download");
            return;
        }

        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            call.reject("Android DownloadManager is unavailable");
            return;
        }
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setTitle("CHALLENGER update");
        request.setDescription("Downloading latest CHALLENGER APK");
        request.setMimeType("application/vnd.android.package-archive");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationUri(Uri.fromFile(apk));

        long id = manager.enqueue(request);
        JSObject result = new JSObject();
        result.put("downloadId", id);
        result.put("sha256", sha256);
        call.resolve(result);
    }

    @PluginMethod
    public void getDownloadStatus(PluginCall call) {
        long id = call.getLong("downloadId", -1L);
        if (id < 0) {
            call.reject("Invalid download ID");
            return;
        }
        String expected = call.getString("sha256", "").trim().toLowerCase(Locale.ROOT);
        if (!isValidSha256(expected)) {
            call.reject("A valid APK SHA-256 checksum is required");
            return;
        }
        DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            call.reject("Android DownloadManager is unavailable");
            return;
        }

        DownloadManager.Query query = new DownloadManager.Query().setFilterById(id);
        Cursor cursor = manager.query(query);
        JSObject result = new JSObject();
        if (cursor == null || !cursor.moveToFirst()) {
            if (cursor != null) cursor.close();
            result.put("status", "failed");
            result.put("progress", 0);
            result.put("reason", "Download record not found");
            call.resolve(result);
            return;
        }

        int statusIndex = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
        int reasonIndex = cursor.getColumnIndex(DownloadManager.COLUMN_REASON);
        int downloadedIndex = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
        int totalIndex = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
        int status = cursor.getInt(statusIndex);
        long downloaded = cursor.getLong(downloadedIndex);
        long total = cursor.getLong(totalIndex);
        int reason = reasonIndex >= 0 ? cursor.getInt(reasonIndex) : 0;
        cursor.close();

        int progress = total > 0 ? (int) Math.round(downloaded * 100.0 / total) : 0;
        result.put("progress", Math.max(0, Math.min(progress, 100)));
        if (status == DownloadManager.STATUS_RUNNING) result.put("status", "running");
        else if (status == DownloadManager.STATUS_PAUSED) result.put("status", "paused");
        else if (status == DownloadManager.STATUS_PENDING) result.put("status", "pending");
        else if (status == DownloadManager.STATUS_FAILED) {
            result.put("status", "failed");
            result.put("reason", "Download failed (Android reason " + reason + ")");
        } else if (status == DownloadManager.STATUS_SUCCESSFUL) {
            File apk = new File(getContext().getCacheDir(), APK_NAME);
            if (!apk.isFile() || apk.length() == 0) {
                result.put("status", "failed");
                result.put("reason", "Downloaded APK is empty or missing");
            } else {
                if (!matchesSha256(apk, expected)) {
                    call.reject("APK integrity verification failed");
                    return;
                }
                result.put("status", "success");
                result.put("progress", 100);
            }
        } else result.put("status", "failed");
        call.resolve(result);
    }

    @PluginMethod
    public void install(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(settings);
            JSObject result = new JSObject();
            result.put("installed", false);
            result.put("permissionRequired", true);
            call.resolve(result);
            return;
        }

        File apk = new File(context.getCacheDir(), APK_NAME);
        if (!apk.isFile()) {
            call.reject("The downloaded APK is not available");
            return;
        }
        Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        context.startActivity(intent);

        JSObject result = new JSObject();
        result.put("installed", false);
        result.put("handoff", true);
        call.resolve(result);
    }

    @PluginMethod
    public void getInstalledVersion(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(
                getContext().getPackageName(), 0);
            JSObject result = new JSObject();
            result.put("version", info.versionName == null ? "0.0.0" : info.versionName);
            result.put("versionCode", Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode() : info.versionCode);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not read installed app version", error);
        }
    }

    static boolean isValidSha256(String value) {
        return value != null && value.matches("[a-fA-F0-9]{64}");
    }

    static boolean matchesSha256(File file, String expected) {
        return isValidSha256(expected) && expected.equalsIgnoreCase(sha256(file));
    }

    static boolean isAllowedApkUrl(String value) {
        if (value == null) return false;
        try {
            URI uri = new URI(value);
            String path = uri.getPath();
            return "https".equalsIgnoreCase(uri.getScheme())
                && "github.com".equalsIgnoreCase(uri.getHost())
                && uri.getPort() == -1
                && uri.getUserInfo() == null
                && uri.getQuery() == null
                && uri.getFragment() == null
                && path != null
                && APK_RELEASE_PATH.matcher(path).matches();
        } catch (URISyntaxException error) {
            return false;
        }
    }

    static String sha256(File file) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (FileInputStream input = new FileInputStream(file)) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) digest.update(buffer, 0, count);
            }
            StringBuilder hex = new StringBuilder();
            for (byte value : digest.digest()) hex.append(String.format(Locale.US, "%02x", value));
            return hex.toString();
        } catch (Exception error) {
            return null;
        }
    }
}
