package com.challenger.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

import org.junit.Test;

public class ChallengerUpdaterPluginTest {
    private static final String TEST_SHA256 =
        "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

    @Test
    public void matchesSha256ForDownloadedApk() throws Exception {
        File file = File.createTempFile("challenger-apk", ".apk");
        try {
            try (FileOutputStream output = new FileOutputStream(file)) {
                output.write("test".getBytes(StandardCharsets.UTF_8));
            }

            assertTrue(ChallengerUpdaterPlugin.matchesSha256(file, TEST_SHA256));
            assertFalse(ChallengerUpdaterPlugin.matchesSha256(file, "0".repeat(64)));
            assertFalse(ChallengerUpdaterPlugin.matchesSha256(file, ""));
        } finally {
            assertTrue(file.delete());
        }
    }

    @Test
    public void acceptsOnlyOfficialReleaseApkUrls() {
        assertTrue(ChallengerUpdaterPlugin.isAllowedApkUrl(
            "https://github.com/challengers-live/Challenger-live/releases/download/v2.2.0/CHALLENGER.apk"));
        assertFalse(ChallengerUpdaterPlugin.isAllowedApkUrl(
            "https://github.com.evil.example/challengers-live/Challenger-live/releases/download/v2.2.0/CHALLENGER.apk"));
        assertFalse(ChallengerUpdaterPlugin.isAllowedApkUrl(
            "https://attacker.example/CHALLENGER.apk"));
        assertFalse(ChallengerUpdaterPlugin.isAllowedApkUrl(
            "https://github.com@attacker.example/challengers-live/Challenger-live/releases/download/v2.2.0/CHALLENGER.apk"));
        assertFalse(ChallengerUpdaterPlugin.isAllowedApkUrl(
            "https://github.com/challengers-live/Challenger-live/releases/download/v2.2.0/CHALLENGER.apk?redirect=evil"));
    }
}
