// ============================================================================
// CHALLENGER <-> NEXUS UNIFIED BRIDGE (v111) — FOR ATHARV'S CHALLENGER REPO
// 1 file gives 100% Real Marks Auto-Publish + "Preview Your Post" + 2-Way Name Sync!
// ============================================================================
(function () {
    if (window.__CHALLENGER_NEXUS_BRIDGE_V111__) return;
    window.__CHALLENGER_NEXUS_BRIDGE_V111__ = true;

    const NEXUS_ORIGIN = "https://nexus-community01.vercel.app";

    function getNexusHostWindow() {
        if (window.parent && window.parent !== window) return window.parent;
        if (window.opener) return window.opener;
        return null;
    }

    function showPreviewPostPillOnChallenger(score, maxMarks) {
        try {
            const old = document.getElementById("nx-ch-live-posted-pill");
            if (old) old.remove();
            const bar = document.createElement("div");
            bar.id = "nx-ch-live-posted-pill";
            bar.style.cssText = "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:999999;width:calc(100% - 24px);max-width:420px;background:#0b172a;border:1.5px solid #10b981;border-radius:16px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 14px 36px rgba(0,0,0,0.75);font-family:system-ui,-apple-system,sans-serif;color:#f8fafc;";
            bar.innerHTML = `
                <div style="min-width:0;flex:1;">
                    <div style="font-size:12px;font-weight:900;color:#34d399;">✅ Posted on Nexus Feed!</div>
                    <div style="font-size:11px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Your real score (${score}/${maxMarks}) is now live</div>
                </div>
                <button type="button" id="nx-ch-pill-go" style="padding:8px 12px;border-radius:10px;background:#10b981;color:#020617;border:none;font-size:11.5px;font-weight:900;cursor:pointer;white-space:nowrap;">👀 Preview Your Post</button>
                <button type="button" id="nx-ch-pill-x" style="background:none;border:none;color:#94a3b8;font-size:14px;font-weight:900;cursor:pointer;padding:2px 4px;">✕</button>
            `;
            document.body.appendChild(bar);
            bar.querySelector("#nx-ch-pill-x").onclick = () => bar.remove();
            bar.querySelector("#nx-ch-pill-go").onclick = () => {
                const host = getNexusHostWindow();
                if (host) {
                    host.postMessage({ type: "NEXUS_OPEN_MY_POST" }, NEXUS_ORIGIN);
                } else {
                    window.open(NEXUS_ORIGIN, "_blank", "noopener,noreferrer");
                }
                bar.remove();
            };
        } catch (e) {}
    }

    // 1. CALL THIS INSIDE TEST SUBMIT FUNCTION WITH THE STUDENT'S REAL MARKS!
    window.sendResultToNexusAutoCard = function ({ testName, subject, score, maxMarks, accuracy, rank, timeTaken }) {
        try {
            const host = getNexusHostWindow();
            if (!host) return;
            host.postMessage({
                type: "NEXUS_TEST_RESULT",
                testName: String(testName || "Live Mock Test"),
                subject: String(subject || "Challenger Arena"),
                score: Number(score || 0),
                maxMarks: Number(maxMarks || 100),
                accuracy: accuracy != null ? accuracy : "",
                rank: rank != null ? rank : "",
                timeTaken: String(timeTaken || ""),
                autoPublish: true
            }, NEXUS_ORIGIN);
        } catch (e) {}
    };

    // 2. CALL THIS WHEN STUDENT CHANGES THEIR DISPLAY NAME IN CHALLENGER
    window.sendNameUpdateToNexus = function (newName) {
        try {
            const clean = String(newName || "").replace(/[<>"'`\r\n]/g, "").trim().slice(0, 50);
            if (!clean || clean.length < 2) return;
            const host = getNexusHostWindow();
            if (!host) return;
            host.postMessage({
                type: "NEXUS_SYNC_NAME",
                name: clean,
                source: "challenger",
                ts: Date.now()
            }, NEXUS_ORIGIN);
        } catch (e) {}
    };

    // 3. LISTEN FOR NEXUS CONFIRMATIONS (POST LIVE + NAME SYNC)
    window.addEventListener("message", async (event) => {
        if (!event || event.origin !== NEXUS_ORIGIN) return;
        const d = event.data;
        if (!d || typeof d !== "object") return;

        if (d.type === "NEXUS_SCORECARD_PUBLISHED") {
            showPreviewPostPillOnChallenger(d.score, d.maxMarks);
            return;
        }

        if (d.type === "NEXUS_SYNC_NAME" && d.name) {
            const cleanName = String(d.name).replace(/[<>"'`\r\n]/g, "").trim().slice(0, 50);
            if (!cleanName || cleanName.length < 2) return;
            if (typeof window.onNexusNameSynced === "function") {
                try { await window.onNexusNameSynced(cleanName); } catch (e) {}
            }
            try {
                const sb = window.supabaseClient || window.sb;
                if (sb && sb.auth && typeof sb.auth.updateUser === "function") {
                    const { data } = await sb.auth.getSession();
                    const curMeta = data && data.session && data.session.user && data.session.user.user_metadata;
                    if (data && data.session && (!curMeta || curMeta.full_name !== cleanName)) {
                        await sb.auth.updateUser({ data: { full_name: cleanName, name: cleanName } });
                    }
                }
            } catch (e) {}
        }
    });
})();
