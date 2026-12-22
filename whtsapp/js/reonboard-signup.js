(() => {
    "use strict";
    const base = "https://app4.vbo.co.in/api/v1/whatsapp/coexistence/reonboard/public/";
    const status = document.getElementById("roStatus"), launch = document.getElementById("roLaunch");
    const identity = document.getElementById("roIdentity"), guide = document.getElementById("roGuide");
    const match = /^#([a-f0-9]{32})\.([A-Za-z0-9_-]{32,128})$/.exec(location.hash);
    if (!match || location.origin !== "https://vbo.co.in") {
        status.textContent = "Invalid link. Ask your VBO Connect administrator for a new private link.";
        return;
    }
    const id = match[1];
    let link = match[2], claim = null, code = null, session = null, running = false, sending = false, timer;
    // Remove the bearer link from the URL before loading the Meta SDK.
    history.replaceState(null,"",location.pathname);
    const say = message => { status.textContent = message; };
    async function api(path, fields) {
        const response = await fetch(base + path, {method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({id,link,...fields}),credentials:"omit",cache:"no-store",redirect:"error"});
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error("Request not confirmed. Ask your admin to check this request before using a new link.");
        return result;
    }
    function stopped(message) {
        clearTimeout(timer); running = false; sending = true; launch.disabled = true;
        link = null; claim = null; code = null; session = null;
        history.replaceState(null,"",location.pathname);
        say(message);
    }
    async function finish() {
        if (!running || sending || !claim || !code || !session) return;
        sending = true; clearTimeout(timer); launch.disabled = true;
        say("Verifying your Meta credentials and webhook subscription… Please keep this page open.");
        try {
            const result = await api("complete",{state:claim.state,code,session});
            stopped(result.phase === "verified"
                ? "Meta verification and subscription confirmed. Your VBO Connect administrator will apply the connection and complete the test."
                : result.phase === "identity_review"
                    ? "Meta returned a different account identity. Your existing connection was not replaced. Contact your administrator."
                    : "Ask your administrator to review the request.");
        } catch (e) { stopped(e.message); }
    }
    window.addEventListener("message", event => {
        if (!running || sending || !["https://www.facebook.com","https://web.facebook.com"].includes(event.origin)) return;
        let data;
        try { data = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch (_) { return; }
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" && data.data) { session = data; void finish(); }
        else if (["CANCEL","ERROR","FINISH"].includes(data.event)) stopped("Meta signup was not completed in Coexistence mode. Contact your administrator before retrying.");
    });
    launch.addEventListener("click", () => {
        if (!claim || running || sending) return;
        running = true; launch.disabled = true;
        say("Complete the Meta signup in the popup.");
        timer = setTimeout(() => stopped("Signup timed out. Ask your administrator to review the request."),14*60*1000);
        try {
            window.FB.login(response => {
                if (!running || sending) return;
                const value = response?.authResponse?.code;
                if (typeof value !== "string" || !value) { stopped("Meta did not return authorization. Contact your administrator."); return; }
                code = value; void finish();
            }, {config_id:claim.config_id,response_type:"code",override_default_response_type:true,
                extras:{version:"v4",featureType:"whatsapp_business_app_onboarding",sessionInfoVersion:"3"}});
        } catch (_) { stopped("Meta signup could not be opened. Contact your administrator."); }
    });
    (async () => {
        try {
            claim = await api("start",{});
            identity.hidden = false; identity.textContent = claim.tenant + " · +" + claim.phone;
            guide.hidden = false;
            await new Promise((resolve,reject) => {
                if (window.FB) {resolve();return;}
                window.fbAsyncInit = resolve;
                const script = document.createElement("script");
                script.src = "https://connect.facebook.net/en_US/sdk.js"; script.async = true;
                script.onerror = reject; document.head.append(script); setTimeout(reject,15000);
            });
            window.FB.init({appId:claim.app_id,version:"v27.0",xfbml:false,autoLogAppEvents:false});
            launch.disabled = false; say("Ready to connect.");
        } catch (_) { stopped("This link could not be opened. It may be expired, already used, or Meta may be unavailable. Contact your administrator."); }
    })();
})();
