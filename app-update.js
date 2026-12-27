/* CHALLENGER mandatory Android update gate.
 * Browsers are never blocked. The native app uses Android DownloadManager
 * and the official package installer; it never installs silently.
 */
(function () {
  'use strict';
  if (window.__CHALLENGER_UPDATE_GATE__) return;
  window.__CHALLENGER_UPDATE_GATE__ = true;

  var POLICY_URL = 'https://challengers-live.github.io/Challenger-live/app-update.json';
  var CACHE_KEY = 'challenger_update_policy_v1';
  var POLICY_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
  var overlay = null;
  var checking = false;
  var downloadId = null;
  var pollTimer = null;
  var previousOverflow = '';
  var activePolicy = null;
  var nativeApp = window.ChallengerNativePlugins && window.ChallengerNativePlugins.App;
  var updater = window.ChallengerNativePlugins && window.ChallengerNativePlugins.Updater;
  var isNative = window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function'
    && window.Capacitor.isNativePlatform();

  if (!isNative || !nativeApp) return;

  function parseVersion(value) {
    return String(value || '0').split(/[.+-]/).slice(0, 3).map(function (part) {
      var n = parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
  }

  function compareVersions(a, b) {
    var x = parseVersion(a), y = parseVersion(b);
    for (var i = 0; i < 3; i++) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
    }
    return 0;
  }

  function cachedPolicy() {
    try {
      var cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (!cached || !Number.isFinite(cached.fetchedAt)) return null;
      var age = Date.now() - cached.fetchedAt;
      if (age < 0 || age > POLICY_CACHE_MAX_AGE_MS || !validPolicy(cached.policy)) return null;
      return cached.policy;
    } catch (_) { return null; }
  }

  function savePolicy(policy) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ policy: policy, fetchedAt: Date.now() }));
    } catch (_) {}
  }

  function validPolicy(policy) {
    if (!isEnforceablePolicy(policy)) return false;
    return typeof policy.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(policy.sha256);
  }

  function isEnforceablePolicy(policy) {
    if (!policy || typeof policy !== 'object') return false;
    if (!/^\d+(?:\.\d+){1,2}$/.test(String(policy.latestVersion || ''))) return false;
    if (!/^\d+(?:\.\d+){1,2}$/.test(String(policy.minSupportedVersion || ''))) return false;
    if (typeof policy.apkUrl !== 'string' ||
        policy.apkUrl !== 'https://github.com/challengers-live/Challenger-live/releases/download/v' +
          policy.latestVersion + '/CHALLENGER.apk') return false;
    if (policy.sha256 && !/^[a-f0-9]{64}$/i.test(String(policy.sha256))) return false;
    if (compareVersions(policy.latestVersion, policy.minSupportedVersion) < 0) return false;
    return true;
  }

  function fallbackPolicy() {
    return cachedPolicy();
  }

  function fetchRemotePolicy() {
    var timer;
    var timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () { reject(new Error('Update service timed out')); }, 10000);
    });
    return Promise.race([
      fetch(POLICY_URL + '?t=' + Date.now(), { cache: 'no-store' }),
      timeout
    ]).finally(function () { clearTimeout(timer); });
  }

  function makeOverlay() {
    if (overlay) return overlay;
    var style = document.createElement('style');
    style.textContent =
      '#ch-mandatory-update{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:24px;background:radial-gradient(ellipse at 50% 0%,#263b72 0%,#10172d 48%,#080d1b 100%);color:#f5f7ff;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;-webkit-overflow-scrolling:touch}' +
      '#ch-mandatory-update.on{display:flex}#ch-mandatory-update .ch-update-card{width:min(100%,420px);max-height:calc(100dvh - 48px);overflow-y:auto;padding:28px 22px;border:1px solid rgba(132,170,255,.28);border-radius:24px;background:rgba(16,26,52,.96);box-shadow:0 24px 80px #0008;text-align:center}' +
      '#ch-mandatory-update .ch-update-logo{width:68px;height:68px;margin:0 auto 18px;border-radius:22px;object-fit:cover;box-shadow:0 10px 32px #326dff55}' +
      '#ch-mandatory-update h1{margin:0 0 8px;font-size:24px;letter-spacing:-.5px}#ch-mandatory-update p{margin:0;color:#b8c5e5}' +
      '#ch-mandatory-update .ch-update-version{margin:18px 0;padding:12px;border:1px solid #34466e;border-radius:13px;background:#111d39;color:#dce7ff;font-size:13px}' +
      '#ch-mandatory-update .ch-update-notes{margin:12px 0 0;padding:12px;text-align:left;border-radius:13px;background:#0d1730;color:#cbd7f3;font-size:13px}' +
      '#ch-mandatory-update button{width:100%;min-height:50px;margin-top:12px;border:0;border-radius:14px;background:linear-gradient(100deg,#2878ff,#7758ef);color:white;font-size:15px;font-weight:750;touch-action:manipulation}' +
      '#ch-mandatory-update button:disabled{opacity:.65}#ch-mandatory-update .ch-update-status{min-height:22px;margin-top:12px;color:#9fb2dc;font-size:12px}' +
      '#ch-mandatory-update .ch-progress{height:8px;margin-top:14px;overflow:hidden;border-radius:999px;background:#1b294b}#ch-mandatory-update .ch-progress i{display:block;width:0;height:100%;border-radius:999px;background:linear-gradient(90deg,#2878ff,#8b5cf6);transition:width .18s linear}';
    document.head.appendChild(style);
    overlay = document.createElement('div');
    overlay.id = 'ch-mandatory-update';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML =
      '<div class="ch-update-card"><img class="ch-update-logo" src="./icon.png" alt="CHALLENGER logo">' +
      '<h1>Update Required</h1><p>A newer CHALLENGER version is required to continue.</p>' +
      '<div class="ch-update-version" id="ch-update-version">Checking version…</div>' +
      '<div class="ch-update-notes" id="ch-update-notes" hidden></div>' +
      '<div class="ch-progress" aria-label="Download progress"><i id="ch-update-progress"></i></div>' +
      '<button type="button" id="ch-update-now">Update Now</button>' +
      '<div class="ch-update-status" id="ch-update-status" role="status" aria-live="polite">Your app will unlock after the update is installed.</div></div>';
    (document.body || document.documentElement).appendChild(overlay);
    overlay.querySelector('#ch-update-now').addEventListener('click', startUpdate);
    return overlay;
  }

  function setStatus(message) {
    var status = overlay && overlay.querySelector('#ch-update-status');
    if (status) status.textContent = message;
  }

  function setProgress(value) {
    var bar = overlay && overlay.querySelector('#ch-update-progress');
    if (bar) bar.style.width = Math.max(0, Math.min(100, value || 0)) + '%';
  }

  function showUpdate(installed, policy) {
    var el = makeOverlay();
    el.querySelector('h1').textContent = 'Update Required';
    el.querySelector('p').textContent = 'A newer CHALLENGER version is required to continue.';
    el.querySelector('#ch-update-version').textContent =
      'Installed: ' + installed + '  •  Available: ' + policy.latestVersion;
    var notes = el.querySelector('#ch-update-notes');
    if (policy.releaseNotes) {
      notes.hidden = false;
      notes.textContent = 'What’s new: ' + policy.releaseNotes;
    } else notes.hidden = true;
    el.querySelector('.ch-progress').hidden = false;
    el.querySelector('#ch-update-now').textContent = 'Update Now';
    el.classList.add('on');
    if (document.documentElement.style.overflow !== 'hidden') {
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
  }

  function showPolicyUnavailable() {
    var el = makeOverlay();
    el.querySelector('h1').textContent = 'Update Check Required';
    el.querySelector('p').textContent =
      'Connect to the internet to verify update requirements before continuing.';
    el.querySelector('#ch-update-version').textContent = 'Update policy unavailable';
    el.querySelector('#ch-update-notes').hidden = true;
    el.querySelector('.ch-progress').hidden = true;
    var button = el.querySelector('#ch-update-now');
    button.textContent = 'Retry';
    button.disabled = false;
    setStatus('The current update policy could not be verified.');
    el.classList.add('on');
    if (document.documentElement.style.overflow !== 'hidden') {
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
  }

  function hideUpdate() {
    if (overlay) overlay.classList.remove('on');
    if (document.documentElement.style.overflow === 'hidden') {
      document.documentElement.style.overflow = previousOverflow;
    }
  }

  async function getInstalledVersion() {
    if (updater && typeof updater.getInstalledVersion === 'function') {
      var native = await updater.getInstalledVersion();
      if (native && native.version) return native.version;
    }
    var info = await nativeApp.getInfo();
    return info && info.version ? info.version : '0.0.0';
  }

  async function startUpdate() {
    if (!activePolicy) {
      await checkUpdate();
      return;
    }
    if (!overlay) makeOverlay();
    var button = overlay.querySelector('#ch-update-now');
    button.disabled = true;
    setProgress(0);
    setStatus('Preparing secure download…');
    var policy = activePolicy;
    if (!validPolicy(policy)) {
      setStatus('A verified update policy is unavailable. Reconnect and retry.');
      button.disabled = false;
      return;
    }
    if (!updater || typeof updater.download !== 'function') {
      setStatus('This app needs one manual upgrade. Please install the latest APK from the download page.');
      var Browser = window.ChallengerNativePlugins && window.ChallengerNativePlugins.Browser;
      if (Browser && Browser.open) await Browser.open({ url: 'https://challengers-live.github.io/Challenger-live/download.html' });
      button.disabled = false;
      return;
    }
    try {
      var result = await updater.download({ url: policy.apkUrl, sha256: policy.sha256 || '' });
      downloadId = result.downloadId;
      setStatus('Downloading 0%');
      pollDownload(policy);
    } catch (error) {
      setStatus('Download could not start: ' + (error && error.message ? error.message : 'network error') + '. Tap Update Now to retry.');
      button.disabled = false;
    }
  }

  function pollDownload(policy) {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async function () {
      try {
        var state = await updater.getDownloadStatus({
          downloadId: downloadId,
          sha256: policy.sha256 || ''
        });
        if (typeof state.progress === 'number') {
          setProgress(state.progress);
          setStatus(state.status === 'success' ? 'Download verified. Opening Android installer…'
            : 'Downloading ' + state.progress + '%');
        }
        if (state.status === 'success') {
          clearInterval(pollTimer); pollTimer = null;
          var install = await updater.install();
          if (install.permissionRequired) {
            setStatus('Allow “Install unknown apps” for CHALLENGER, then return and tap Update Now.');
            overlay.querySelector('#ch-update-now').disabled = false;
          } else if (install.handoff) {
            setStatus('Approve the Android installation prompt. CHALLENGER will unlock after verification.');
          }
        } else if (state.status === 'failed') {
          clearInterval(pollTimer); pollTimer = null;
          setStatus((state.reason || 'Download failed') + '. Tap Update Now to retry.');
          overlay.querySelector('#ch-update-now').disabled = false;
        }
      } catch (error) {
        clearInterval(pollTimer); pollTimer = null;
        setStatus('Could not check download status. Tap Update Now to retry.');
        overlay.querySelector('#ch-update-now').disabled = false;
      }
    }, 700);
  }

  async function checkUpdate() {
    if (checking) return;
    checking = true;
    activePolicy = null;
    try {
      var installed = await getInstalledVersion();
      var policy = null;
      try {
        var response = await fetchRemotePolicy();
        if (!response.ok) throw new Error('Update service unavailable');
        var candidate = await response.json();
        if (!validPolicy(candidate)) throw new Error('Invalid update policy');
        policy = candidate;
        savePolicy(policy);
      } catch (networkError) {
        policy = fallbackPolicy();
        if (!policy) {
          console.warn('[CHALLENGER update] policy unavailable or invalid');
          showPolicyUnavailable();
          return;
        }
      }

      activePolicy = policy;
      var mustUpdate = compareVersions(installed, policy.minSupportedVersion) < 0 ||
        (policy.forceUpdate === true && compareVersions(installed, policy.latestVersion) < 0);
      if (mustUpdate) showUpdate(installed, policy);
      else hideUpdate();
    } catch (error) {
      console.warn('[CHALLENGER update check]', error);
      if (!activePolicy) showPolicyUnavailable();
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
  window.addEventListener('online', checkUpdate, { passive: true });
})();
