/* CHALLENGER mandatory Android update gate.
 * The website remains usable in a normal browser. Only the native Capacitor app
 * checks the hosted policy and blocks when its installed version is unsupported.
 */
(function () {
  'use strict';
  if (window.__CHALLENGER_UPDATE_GATE__) return;
  window.__CHALLENGER_UPDATE_GATE__ = true;

  var POLICY_URL = 'https://challengers-live.github.io/Challenger-live/app-update.json';
  var DOWNLOAD_URL = 'https://challengers-live.github.io/Challenger-live/download.html';
  var CACHE_KEY = 'challenger_update_policy_v1';
  var overlay = null;
  var checking = false;
  var nativeApp = window.ChallengerNativePlugins && window.ChallengerNativePlugins.App;
  var nativeBridge = window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();

  if (!nativeBridge || !nativeApp) return;

  function parseVersion(value) {
    return String(value || '0').split(/[.+-]/).slice(0, 3).map(function (part) {
      var n = parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
  }
  function compareVersions(a, b) {
    var x = parseVersion(a), y = parseVersion(b);
    for (var i = 0; i < 3; i++) {
      if ((x[i] || 0) > (y[i] || 0)) return 1;
      if ((x[i] || 0) < (y[i] || 0)) return -1;
    }
    return 0;
  }
  function cachedPolicy() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (_) { return null; }
  }
  function savePolicy(policy) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(policy)); } catch (_) {}
  }
  function makeOverlay() {
    if (overlay) return overlay;
    var style = document.createElement('style');
    style.textContent = '#ch-mandatory-update{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:24px;background:radial-gradient(ellipse at 50% 0%,#263b72 0%,#10172d 48%,#080d1b 100%);color:#f5f7ff;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}#ch-mandatory-update.on{display:flex}#ch-mandatory-update .ch-update-card{width:min(100%,420px);padding:28px 22px;border:1px solid rgba(132,170,255,.28);border-radius:24px;background:rgba(16,26,52,.92);box-shadow:0 24px 80px #0008;text-align:center}#ch-mandatory-update .ch-update-icon{width:68px;height:68px;margin:0 auto 18px;border-radius:22px;display:grid;place-items:center;background:linear-gradient(135deg,#246bff,#8b5cf6);font-size:30px;box-shadow:0 10px 32px #326dff55}#ch-mandatory-update h1{margin:0 0 8px;font-size:24px;letter-spacing:-.5px}#ch-mandatory-update p{margin:0;color:#b8c5e5}#ch-mandatory-update .ch-update-version{margin:18px 0;padding:12px;border:1px solid #34466e;border-radius:13px;background:#111d39;color:#dce7ff;font-size:13px}#ch-mandatory-update button{width:100%;min-height:50px;margin-top:12px;border:0;border-radius:14px;background:linear-gradient(100deg,#2878ff,#7758ef);color:white;font-size:15px;font-weight:750}#ch-mandatory-update .ch-update-status{min-height:22px;margin-top:12px;color:#9fb2dc;font-size:12px}';
    document.head.appendChild(style);
    overlay = document.createElement('div');
    overlay.id = 'ch-mandatory-update';
    overlay.innerHTML = '<div class="ch-update-card"><div class="ch-update-icon">↻</div><h1>Update Required</h1><p>A new CHALLENGER version is required to continue. Please update the app to access your study dashboard.</p><div class="ch-update-version" id="ch-update-version">Checking version…</div><button type="button" id="ch-update-now">Update Now</button><div class="ch-update-status" id="ch-update-status">Your app will unlock after the update is installed.</div></div>';
    (document.body || document.documentElement).appendChild(overlay);
    overlay.querySelector('#ch-update-now').addEventListener('click', openDownload);
    return overlay;
  }
  function showUpdate(installed, required, notes) {
    var el = makeOverlay();
    el.querySelector('#ch-update-version').textContent = 'Installed: ' + installed + '  •  Required: ' + required + (notes ? '  •  ' + notes : '');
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
      var Browser = window.ChallengerNativePlugins && window.ChallengerNativePlugins.Browser;
      if (Browser && Browser.open) await Browser.open({ url: DOWNLOAD_URL });
      else window.location.href = DOWNLOAD_URL;
    } catch (_) {
      window.location.href = DOWNLOAD_URL;
    }
  }
  async function checkUpdate() {
    if (checking) return;
    checking = true;
    try {
      var info = await nativeApp.getInfo();
      var installed = info && info.version ? info.version : '0.0.0';
      var policy;
      try {
        var response = await fetch(POLICY_URL + '?t=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) throw new Error('Update service unavailable');
        policy = await response.json();
        if (!policy || !policy.latestVersion || !policy.minSupportedVersion || !policy.apkUrl) throw new Error('Invalid update policy');
        savePolicy(policy);
      } catch (networkError) {
        // Fail open for a first-time offline launch, but keep enforcing a previously
        // cached mandatory policy so users cannot bypass an update by going offline.
        policy = cachedPolicy();
        if (!policy) return;
      }
      var mustUpdate = compareVersions(installed, policy.minSupportedVersion) < 0 ||
        (policy.forceUpdate === true && compareVersions(installed, policy.latestVersion) < 0);
      if (mustUpdate) showUpdate(installed, policy.minSupportedVersion, policy.releaseNotes || '');
      else hideUpdate();
    } catch (error) {
      console.warn('[CHALLENGER update check]', error);
    } finally {
      checking = false;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', checkUpdate, { once: true });
  else checkUpdate();
  try {
    nativeApp.addListener('appStateChange', function (state) {
      if (state && state.isActive) checkUpdate();
    });
  } catch (_) {}
  window.addEventListener('online', checkUpdate);
})();
