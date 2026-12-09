
(function () {
    try {
        var params = new URLSearchParams(window.location.search || "");
        var token = params.get("nx_sso");
        if (!token) return;

        // Immediately strip token from browser URL bar
        params.delete("nx_sso");
        var cleanUrl = window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash;
        try { window.history.replaceState({}, "", cleanUrl); } catch (e) {}

        var SB_URL = "https://nmhfaoxzsnilppeedcov.supabase.co";
        var SB_ANON = "sb_publishable_Nu56qZh3QzpEHzMPx0ds-g_uomnSjrZ";
        var SESSION_KEY = "challenger_guest_auth_v1";

        // Hide login gate while SSO signs in
        document.documentElement.classList.add("chw-pending");

        fetch(SB_URL + "/functions/v1/nexus-sso", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "apikey": SB_ANON
            },
            body: JSON.stringify({ token: token })
        })
        .then(function (r) { return r.json(); })
        .then(function (d) {
            if (d && d.ok && d.session && d.session.access_token) {
                var raw = JSON.stringify(d.session);
                try { localStorage.setItem(SESSION_KEY, raw); } catch (e) {}
                try { sessionStorage.setItem(SESSION_KEY, raw); } catch (e) {}
                window.challengerStudentSession = d.session;
                window.location.reload();
            } else {
                document.documentElement.classList.remove("chw-pending");
            }
        })
        .catch(function () {
            document.documentElement.classList.remove("chw-pending");
        });
    } catch (e) {}
})();
