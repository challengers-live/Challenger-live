/* CHALLENGER mandatory Android update gate (v2).
 * Runs only inside the native Capacitor app. The website is not affected.
 *
 * Changes from v1:
 * - apkUrl is no longer required. The gate never used it, and a missing field
 *   made the whole check fail silently.
 * - Policy fetch failures are logged to the console instead of being swallowed.
 * - An invalid policy is treated like a failed fetch (cached policy is used if present).
 * - Installed version comes from the native app (versionName). The web
 *   <meta name="app-version"> tag is ignored.
 */
(function () {
  'use strict';
  if (window.__CHALLENGER_UPDATE_GATE__) return;
  window.__CHALLENGER_UPDATE_GATE__ = true;

  var POLICY_URL = 'https://challengers-live.github.io/Challenger-live/app-update.json';
  var DOWNLOAD_URL = 'https://challengers-live.github.io/Challenger-live/download.html';
  var APK_BASE = 'https://github.com/challengers-live/Challenger-live/releases/download/v';
  var CACHE_KEY = 'challenger_update_policy_v1';
  var LOG = '[CHALLENGER update]';

  var overlay = null;
  var checking = false;
  var latestVersion = '';
  var downloading = false;
  var downloaded = null; // { version, path }
  var plugins = window.ChallengerNativePlugins || {};
  var nativeApp = plugins.App;
  var isNative = !!(window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform());

  if (!isNative) return;
  if (!nativeApp) {
    console.warn(LOG, 'App plugin missing; update gate is idle');
    return;
  }

  function parseVersion(value) {
    var parts = String(value || '0').replace(/^v/i, '').split(/[.+-]/).slice(0, 3);
    var out = [0, 0, 0];
    for (var i = 0; i < 3; i++) {
      var n = parseInt(parts[i], 10);
      out[i] = Number.isFinite(n) ? n : 0;
    }
    return out;
  }

  function compareVersions(a, b) {
    var x = parseVersion(a);
    var y = parseVersion(b);
    for (var i = 0; i < 3; i++) {
      if (x[i] > y[i]) return 1;
      if (x[i] < y[i]) return -1;
    }
    return 0;
  }

  function isValidPolicy(p) {
    return !!p && typeof p === 'object' && !!p.latestVersion && !!p.minSupportedVersion;
  }

  function cachedPolicy() {
    try {
      var p = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      return isValidPolicy(p) ? p : null;
    } catch (_) {
      return null;
    }
  }

  function savePolicy(policy) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(policy)); } catch (_) {}
  }

  async function loadPolicy() {
    try {
      var response = await fetch(POLICY_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var policy = await response.json();
      if (!isValidPolicy(policy)) throw new Error('Invalid update policy: ' + JSON.stringify(policy));
      savePolicy(policy);
      return policy;
    } catch (error) {
      console.warn(LOG, 'policy fetch failed; using cached policy if any', error);
      return cachedPolicy();
    }
  }

  function mustUpdate(installed, policy) {
    if (compareVersions(installed, policy.minSupportedVersion) < 0) return true;
    var forced = policy.forceUpdate === true || policy.forceUpdate === 'true';
    return forced && compareVersions(installed, policy.latestVersion) < 0;
  }

  function makeOverlay() {
    if (overlay) return overlay;
    var style = document.createElement('style');
    style.textContent = '#ch-mandatory-update{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:24px;background:radial-gradient(ellipse at 50% 0%,#263b72 0%,#10172d 48%,#080d1b 100%);color:#f5f7ff;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}#ch-mandatory-update.on{display:flex}#ch-mandatory-update .ch-update-card{width:min(100%,420px);padding:28px 22px;border:1px solid rgba(132,170,255,.28);border-radius:24px;background:rgba(16,26,52,.92);box-shadow:0 24px 80px #0008;text-align:center}#ch-mandatory-update .ch-update-icon{width:68px;height:68px;margin:0 auto 18px;border-radius:22px;display:grid;place-items:center;background:linear-gradient(135deg,#246bff,#8b5cf6);font-size:30px;box-shadow:0 10px 32px #326dff55}#ch-mandatory-update h1{margin:0 0 8px;font-size:24px;letter-spacing:-.5px}#ch-mandatory-update p{margin:0;color:#b8c5e5}#ch-mandatory-update .ch-update-version{margin:18px 0;padding:12px;border:1px solid #34466e;border-radius:13px;background:#111d39;color:#dce7ff;font-size:13px}#ch-mandatory-update button{width:100%;min-height:50px;margin-top:12px;border:0;border-radius:14px;background:linear-gradient(100deg,#2878ff,#7758ef);color:white;font-size:15px;font-weight:750}#ch-mandatory-update .ch-update-status{min-height:22px;margin-top:12px;color:#9fb2dc;font-size:12px}';
    document.head.appendChild(style);
    overlay = document.createElement('div');
    overlay.id = 'ch-mandatory-update';
    overlay.innerHTML = '<div class="ch-update-card"><div class="ch-update-icon">↻</div><h1>Update Required</h1><p>A new CHALLENGER version is required to continue. Please update the app to access your study dashboard.</p><div class="ch-update-version" id="ch-update-version">Checking version…</div><button type="button" id="ch-update-now">Update Now</button><div class="ch-update-status" id="ch-update-status">Your app will unlock after the update is installed.</div><button type="button" id="ch-update-web" style="display:none">Website se download karo</button></div>';
    (document.body || document.documentElement).appendChild(overlay);
    overlay.querySelector('#ch-update-now').addEventListener('click', startUpdate);
    overlay.querySelector('#ch-update-web').addEventListener('click', openDownload);
    return overlay;
  }

  function showUpdate(installed, latest, notes) {
    latestVersion = String(latest).replace(/^v/i, '');
    var el = makeOverlay();
    el.querySelector('#ch-update-version').textContent =
      'Installed: ' + installed + '  •  Latest: ' + latest + (notes ? '  •  ' + notes : '');
    el.classList.add('on');
    document.documentElement.style.overflow = 'hidden';
  }

  function hideUpdate() {
    if (overlay) overlay.classList.remove('on');
    document.documentElement.style.overflow = '';
  }

  async function openDownload() {
    var status = overlay && overlay.querySelector('#ch-update-status');
    if (status) status.textContent = 'Opening CHALLENGER download page…';
    try {
      var Browser = plugins.Browser;
      if (Browser && Browser.open) await Browser.open({ url: DOWNLOAD_URL });
      else window.location.href = DOWNLOAD_URL;
    } catch (_) {
      window.location.href = DOWNLOAD_URL;
    }
  }

  async function startUpdate() {
    if (downloading) return;
    var Files = plugins.Filesystem;
    var Opener = plugins.FileOpener;
    if (!Files || !Files.downloadFile || !Opener) return openDownload();

    var button = overlay.querySelector('#ch-update-now');
    var status = overlay.querySelector('#ch-update-status');
    var version = latestVersion;
    var listener = null;
    downloading = true;
    button.disabled = true;
    try {
      if (!downloaded || downloaded.version !== version) {
        var url = APK_BASE + encodeURIComponent(version) + '/CHALLENGER.apk';
        var file = 'CHALLENGER-' + version + '.apk';
        status.textContent = 'Downloading…';
        listener = await Files.addListener('progress', function (p) {
          if (p.url !== url) return;
          status.textContent = p.contentLength > 0
            ? 'Downloading… ' + Math.min(100, Math.round(p.bytes * 100 / p.contentLength)) + '%'
            : 'Downloading… ' + (p.bytes / 1048576).toFixed(1) + ' MB';
        });
        await Files.downloadFile({ url: url, path: file, directory: 'CACHE', progress: true });
        var saved = await Files.getUri({ path: file, directory: 'CACHE' });
        downloaded = { version: version, path: saved.uri };
      }
      status.textContent = 'Installer khul raha hai. "Install" dabao.';
      await Opener.open({
        filePath: downloaded.path,
        contentType: 'application/vnd.android.package-archive',
        openWithDefault: true
      });
    } catch (error) {
      console.warn(LOG, 'in-app update failed', error);
      downloaded = null;
      status.textContent = 'Update nahi ho paya. Internet check karke dobara try karo.';
      overlay.querySelector('#ch-update-web').style.display = 'block';
    } finally {
      if (listener) listener.remove();
      downloading = false;
      button.disabled = false;
    }
  }

  async function checkUpdate() {
    if (checking) return;
    checking = true;
    try {
      var info = await nativeApp.getInfo();
      var installed = (info && info.version) || '0.0.0';
      var policy = await loadPolicy();
      if (!policy) {
        console.warn(LOG, 'no policy available (offline on first launch); gate idle this time');
        return;
      }
      if (mustUpdate(installed, policy)) {
        showUpdate(installed, policy.latestVersion, policy.releaseNotes || '');
      } else {
        hideUpdate();
      }
    } catch (error) {
      console.warn(LOG, 'check failed', error);
    } finally {
      checking = false;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkUpdate, { once: true });
  } else {
    checkUpdate();
  }

  try {
    var listener = nativeApp.addListener('appStateChange', function (state) {
      if (state && state.isActive) checkUpdate();
    });
    if (listener && typeof listener.catch === 'function') listener.catch(function () {});
  } catch (_) {}

  window.addEventListener('online', checkUpdate);
})();
