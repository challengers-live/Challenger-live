const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app-update.js'), 'utf8');
const cacheKey = 'challenger_update_policy_v1';
const validPolicy = {
  latestVersion: '2.2.0',
  minSupportedVersion: '2.2.0',
  forceUpdate: true,
  apkUrl: 'https://github.com/challengers-live/Challenger-live/releases/download/v2.2.0/CHALLENGER.apk',
  sha256: 'a'.repeat(64)
};

function createElement() {
  const children = new Map();
  const classes = new Set();
  const listeners = new Map();
  return {
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    style: {},
    hidden: false,
    disabled: false,
    textContent: '',
    setAttribute() {},
    addEventListener(name, handler) { listeners.set(name, handler); },
    listeners,
    querySelector(selector) {
      if (!children.has(selector)) children.set(selector, createElement());
      return children.get(selector);
    }
  };
}

async function runUpdateCheck({
  cached,
  fetchImpl,
  installedVersion = '2.2.0',
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout
}) {
  let readyHandler;
  let overlay = null;
  const values = new Map();
  if (cached !== undefined) values.set(cacheKey, JSON.stringify(cached));
  const document = {
    readyState: 'loading',
    head: { appendChild() {} },
    body: { appendChild(element) { overlay = element; } },
    documentElement: { style: { overflow: '' } },
    addEventListener(_name, handler) { readyHandler = handler; },
    createElement() { return createElement(); }
  };
  const app = {
    async getInfo() { return { version: installedVersion }; },
    addListener() {}
  };
  const updater = {
    async getInstalledVersion() { return { version: installedVersion }; }
  };
  const window = {
    ChallengerNativePlugins: { App: app, Updater: updater },
    Capacitor: { isNativePlatform() { return true; } },
    addEventListener() {}
  };
  const localStorage = {
    getItem(key) { return values.get(key) || null; },
    setItem(key, value) { values.set(key, value); }
  };

  vm.runInNewContext(source, {
    window,
    document,
    localStorage,
    fetch: fetchImpl,
    setTimeout: setTimeoutImpl,
    clearTimeout: clearTimeoutImpl,
    console: { warn() {} }
  });
  await readyHandler();
  return { overlay, values };
}

test('uses a fresh validated cached policy when the remote policy is unavailable', async () => {
  const result = await runUpdateCheck({
    cached: { policy: validPolicy, fetchedAt: Date.now() },
    fetchImpl: async () => { throw new Error('offline'); }
  });

  assert.equal(result.overlay, null);
});

test('blocks access when cached policy is stale instead of falling back to bundled policy', async () => {
  const result = await runUpdateCheck({
    cached: { policy: validPolicy, fetchedAt: Date.now() - 25 * 60 * 60 * 1000 },
    fetchImpl: async () => { throw new Error('offline'); }
  });

  assert.ok(result.overlay);
  assert.equal(result.overlay.classList.contains('on'), true);
  assert.equal(result.overlay.querySelector('h1').textContent, 'Update Check Required');
  assert.equal(result.overlay.querySelector('#ch-update-now').textContent, 'Retry');
});

test('rejects legacy un-timestamped and untrusted-host cached policies', async () => {
  const legacy = await runUpdateCheck({
    cached: validPolicy,
    fetchImpl: async () => { throw new Error('offline'); }
  });
  const untrusted = await runUpdateCheck({
    cached: {
      policy: { ...validPolicy, apkUrl: 'https://evil.example/CHALLENGER.apk' },
      fetchedAt: Date.now()
    },
    fetchImpl: async () => { throw new Error('offline'); }
  });

  assert.equal(legacy.overlay.classList.contains('on'), true);
  assert.equal(untrusted.overlay.classList.contains('on'), true);
});

test('blocks mandatory updates and recovers when the policy service returns', async () => {
  const requiredPolicy = {
    ...validPolicy,
    latestVersion: '2.3.0',
    apkUrl: 'https://github.com/challengers-live/Challenger-live/releases/download/v2.3.0/CHALLENGER.apk'
  };
  let online = false;
  const result = await runUpdateCheck({
    cached: { policy: validPolicy, fetchedAt: Date.now() - 25 * 60 * 60 * 1000 },
    fetchImpl: async () => {
      if (!online) throw new Error('offline');
      return { ok: true, async json() { return requiredPolicy; } };
    }
  });

  assert.equal(result.overlay.querySelector('h1').textContent, 'Update Check Required');
  online = true;
  await result.overlay.querySelector('#ch-update-now').listeners.get('click')();
  assert.equal(result.overlay.classList.contains('on'), true);
  assert.equal(result.overlay.querySelector('h1').textContent, 'Update Required');
  assert.equal(result.overlay.querySelector('#ch-update-version').textContent,
    'Installed: 2.2.0  •  Available: 2.3.0');
});

test('fails closed on remote policy data without a valid checksum', async () => {
  const result = await runUpdateCheck({
    fetchImpl: async () => ({
      ok: true,
      async json() { return { ...validPolicy, sha256: 'not-a-checksum' }; }
    })
  });

  assert.equal(result.overlay.classList.contains('on'), true);
  assert.equal(result.overlay.querySelector('h1').textContent, 'Update Check Required');
});

test('fails closed if the policy request never completes', async () => {
  const result = await runUpdateCheck({
    fetchImpl: async () => new Promise(() => {}),
    setTimeoutImpl(callback) { callback(); return 1; },
    clearTimeoutImpl() {}
  });

  assert.equal(result.overlay.classList.contains('on'), true);
  assert.equal(result.overlay.querySelector('h1').textContent, 'Update Check Required');
});

test('accepts and caches a valid remote policy', async () => {
  const result = await runUpdateCheck({
    fetchImpl: async () => ({ ok: true, async json() { return validPolicy; } })
  });

  const saved = JSON.parse(result.values.get(cacheKey));
  assert.deepEqual(saved.policy, validPolicy);
  assert.ok(Number.isFinite(saved.fetchedAt));
  assert.equal(result.overlay, null);
});
