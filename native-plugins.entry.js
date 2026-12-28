// Source entry for the Capacitor native plugin bundle.
// GitHub Actions bundles this file into native-plugins.bundle.js for the APK.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Share } from '@capacitor/share';
import { Filesystem } from '@capacitor/filesystem';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { FileOpener } from '@capacitor-community/file-opener';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
window.Capacitor = Capacitor;
window.ChallengerNativePlugins = { App, Browser, Share, Filesystem, TextToSpeech, FileOpener, CapacitorUpdater };
