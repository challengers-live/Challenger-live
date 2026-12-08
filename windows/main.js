const { app, BrowserWindow, Menu, shell } = require("electron");
const path = require("path");

const SCHEME = "challengerapp";
const CALLBACK = SCHEME + "://login-callback";
const AUTH_PREFIX = "https://nmhfaoxzsnilppeedcov.supabase.co/auth/v1/authorize?";

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let win;
let pendingAuth = null;

// Browser se wapas aane wale challengerapp:// link ko app se jodna
if (process.defaultApp && process.argv.length >= 2) {
  app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(SCHEME);
}

function findAuthUrl(list) {
  return (list || []).find((a) => typeof a === "string" && a.indexOf(CALLBACK) === 0) || null;
}

// Ye function page ke andar chalta hai (Google button + login wapas lena)
function injected() {
  if (window.__chDesk) return;
  window.__chDesk = 1;
  var SB = "https://nmhfaoxzsnilppeedcov.supabase.co";
  var KEY = "sb_publishable_Nu56qZh3QzpEHzMPx0ds-g_uomnSjrZ";
  var SK = "challenger_guest_auth_v1";
  var CB = "challengerapp://login-callback";

  function say(t) {
    var s = document.getElementById("challenger-student-auth-status");
    if (s) s.textContent = t;
  }

  window.addEventListener(
    "click",
    function (e) {
      var b = e.target && e.target.closest && e.target.closest("#ch-google-btn");
      if (!b) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      say("Opening Google in your browser\u2026");
      window.open(
        SB + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(CB)
      );
    },
    true
  );

  window.__chDeskAuth = function (raw) {
    var i = raw.indexOf("#");
    var q = raw.indexOf("?");
    var str = i > -1 ? raw.slice(i + 1) : q > -1 ? raw.slice(q + 1) : "";
    var p = new URLSearchParams(str);
    if (!p.get("access_token")) {
      var err = p.get("error_description") || p.get("error") || "No login data came back.";
      say("Google sign-in failed: " + String(err).replace(/\+/g, " "));
      return;
    }
    var sess = {
      access_token: p.get("access_token"),
      refresh_token: p.get("refresh_token") || "",
      expires_at:
        Math.floor(Date.now() / 1000) + parseInt(p.get("expires_in") || "3600", 10) - 30,
      user: null,
    };
    function store() {
      try {
        sessionStorage.removeItem(SK);
        localStorage.setItem(SK, JSON.stringify(sess));
      } catch (e) {}
    }
    store();
    fetch(SB + "/auth/v1/user", {
      headers: { apikey: KEY, Authorization: "Bearer " + sess.access_token },
    })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (u) {
        if (u && u.id) {
          sess.user = u;
          store();
        }
      })
      .catch(function () {})
      .then(function () {
        location.reload();
      });
  };
}

function deliverAuth(url) {
  if (!url || url.indexOf(CALLBACK) !== 0) return;
  if (!win || win.webContents.isLoading()) {
    pendingAuth = url;
    return;
  }
  win.webContents
    .executeJavaScript(
      "window.__chDeskAuth && window.__chDeskAuth(" + JSON.stringify(url) + ")"
    )
    .catch(() => {});
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 400,
    minHeight: 600,
    backgroundColor: "#0b1220",
    title: "CHALLENGER",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Naya tab/window nahi. Sirf Google login link system browser me khulega
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.indexOf(AUTH_PREFIX) === 0) shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("did-finish-load", () => {
    win.webContents
      .executeJavaScript("(" + injected.toString() + ")()")
      .catch(() => {})
      .then(() => {
        if (pendingAuth) {
          const u = pendingAuth;
          pendingAuth = null;
          deliverAuth(u);
        }
      });
  });

  win.loadFile(path.join(__dirname, "app", "index.html"));
}

app.on("second-instance", (event, argv) => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
  deliverAuth(findAuthUrl(argv));
});

if (gotLock) {
  pendingAuth = findAuthUrl(process.argv);
  app.whenReady().then(createWindow);
}

app.on("window-all-closed", () => {
  app.quit();
});
