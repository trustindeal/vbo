(() => {
    "use strict";

    const modal = document.getElementById("coexPilot");
    const host = document.getElementById("coexSaasHost");
    if (!modal || !host) return;

    const byId = id => document.getElementById(id);
    const select = byId("coexSaasTenant");
    const status = byId("coexSaasStatus");
    const ready = byId("coexSaasReady");
    const launch = byId("coexSaasLaunch");
    const subscribe = byId("coexSaasSubscribe");
    const activate = byId("coexSaasActivate");
    const prepaid = byId("coexSaasPrepaid");
    const enable = byId("coexSaasEnable");
    const disable = byId("coexSaasDisable");
    const refresh = byId("coexSaasRefresh");
    const closeButton = byId("coexSaasClose");
    const base = "https://app4.vbo.co.in/api/v1/whatsapp/coexistence/admin/saas/";

    let current = null;
    let busy = false;
    let claim = null;
    let code = null;
    let session = null;
    let sdkReady = false;
    let launched = false;
    let timer = null;
    let requestedTenant = "";

    function say(message, isError = false) {
        status.textContent = message;
        status.classList.toggle("is-error", isError);
    }

    function resetSignup() {
        claim = null;
        code = null;
        session = null;
        launched = false;
        clearTimeout(timer);
    }

    function syncControls() {
        const state = current || {};
        const selected = Boolean(select.value); enable.textContent = state.pilot === true ? "Enable / renew sending (24h)" : state.pilot === false ? "Enable sending (until revoked)" : "Enable sending";
        select.disabled = busy || launched;
        refresh.disabled = busy || launched;
        ready.disabled = busy || launched || !state.eligible || location.origin !== "https://vbo.co.in";
        launch.disabled = busy || launched || !claim;
        subscribe.disabled = busy || launched || !state.bound || state.pilot || state.connection_state !== "linked" || state.subscription !== "pending";
        activate.disabled = busy || launched || !state.bound || state.pilot || state.subscription !== "confirmed" || state.client_status === "active" || !state.activity?.last_inbound || !state.activity?.last_outbound;
        prepaid.disabled = busy || launched || !state.wallet_enforced;
        enable.disabled = busy || launched || !prepaid.checked || state.connection_state !== "linked" || !state.wallet_enforced || state.client_status !== "active" || !(state.wallet_balance > 0);
        disable.disabled = busy || launched || !selected || !state.bound;
        closeButton.disabled = launched;
    }

    async function api(path, body) {
        const token = localStorage.getItem("vbonotif_admin_token");
        if (!token) throw new Error("Admin login required");
        const headers = { Authorization: "Bearer " + token };
        if (body !== undefined) headers["Content-Type"] = "application/json";
        const response = await fetch(base + path, {
            method: body === undefined ? "GET" : "POST",
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            cache: "no-store",
            credentials: "omit",
            redirect: "error"
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || `Request rejected (HTTP ${response.status}). Check the current state before retrying.`);
        return data;
    }

    function show(state) {
        current = state;
        const expiry = state.prepaid_approval_valid !== true ? "not active" : state.approval_expires_at
            ? new Date(state.approval_expires_at * 1000).toLocaleString()
            : (state.pilot === false ? "Active until revoked" : "Active (expiry unavailable)");
        const wallet = state.wallet_balance == null ? "unknown" : `₹${Number(state.wallet_balance).toFixed(2)}`;
        const connection = String(state.connection_state || "review required").replaceAll("_", " ");
        const subscription = String(state.subscription || "pending").replaceAll("_", " ");
        const sending = state.sending_enabled ? "enabled (per-message checks apply)" : "disabled";
        const localNote = location.origin === "https://vbo.co.in" ? "" : " Meta signup must be launched from the approved vbo.co.in domain.";
        say(`Connection: ${connection}. Webhook: ${subscription}. Wallet: ${wallet}. Sending: ${sending}. Approval: ${expiry}.${localNote}`);
        syncControls();
    }

    async function run(action) {
        if (busy || launched) return;
        busy = true;
        syncControls();
        try {
            await action();
        } catch (error) {
            current = null;
            say(error.message || "Connection action failed.", true);
        } finally {
            busy = false;
            prepaid.checked = false;
            syncControls();
        }
    }

    async function loadClients() {
        const data = await api("clients");
        const requested = requestedTenant;
        const prior = requested || select.value;
        select.replaceChildren();
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Select a Coexistence client";
        select.append(placeholder);
        for (const state of data.clients || []) {
            const option = document.createElement("option");
            option.value = state.tenant;
            option.textContent = `${state.tenant} — ${state.phone || "phone missing"}`;
            select.append(option);
        }
        const exactMatch = [...select.options].some(option => option.value === prior);
        if (exactMatch) select.value = prior;
        else select.value = "";
        requestedTenant = "";
        if (requested && !exactMatch) {
            current = null;
            say(`Requested client "${requested}" is not eligible or is unavailable. No other client was selected.`, true);
            syncControls();
            return;
        }
        const selectedState = (data.clients || []).find(item => item.tenant === select.value);
        if (selectedState) show(selectedState);
        else {
            current = null;
            say("Select the exact Coexistence client to manage. No client is selected automatically.", !(data.clients || []).length);
            syncControls();
        }
    }

    async function loadSDK(appId) {
        if (!window.FB) {
            await new Promise((resolve, reject) => {
                window.fbAsyncInit = resolve;
                const script = document.createElement("script");
                script.src = "https://connect.facebook.net/en_US/sdk.js";
                script.async = true;
                script.onerror = reject;
                document.head.append(script);
                setTimeout(() => reject(new Error("Meta SDK timeout")), 15000);
            });
        }
        window.FB.init({ appId, version: "v27.0", xfbml: false, autoLogAppEvents: false });
        sdkReady = true;
    }

    function open(tenant = "") {
        requestedTenant = tenant;
        modal.hidden = false;
        document.body.style.overflow = "hidden";
        resetSignup();
        void run(loadClients);
        setTimeout(() => closeButton.focus(), 0);
    }

    function close() {
        if (launched) return;
        modal.hidden = true;
        document.body.style.overflow = "";
        resetSignup();
        prepaid.checked = false;
    }

    async function confirmAction(message) {
        return window.VBOUI?.confirm ? window.VBOUI.confirm(message) : window.confirm(message);
    }

    select.addEventListener("change", () => {
        resetSignup();
        prepaid.checked = false;
        if (!select.value) {
            current = null;
            say("Select the exact Coexistence client to manage. No client is selected automatically.");
            syncControls();
            return;
        }
        void run(async () => show(await api("status?tenant=" + encodeURIComponent(select.value))));
    });
    refresh.addEventListener("click", () => {
        resetSignup();
        void run(loadClients);
    });
    ready.addEventListener("click", () => void run(async () => {
        const tenant = select.value;
        resetSignup();
        const result = await api("start", { tenant });
        if (result.tenant !== tenant || result.sending_enabled !== false || typeof result.state !== "string" || typeof result.app_id !== "string" || typeof result.config_id !== "string") {
            throw new Error("Invalid signup configuration");
        }
        await loadSDK(result.app_id);
        claim = result;
        say(`Readiness passed for ${tenant}. Continue with the client present.`);
    }));

    async function finishSignup() {
        if (!claim || !code || !session || !launched) return;
        const payload = { tenant: claim.tenant, state: claim.state, code, session };
        resetSignup();
        busy = true;
        syncControls();
        try {
            show(await api("complete", payload));
            document.dispatchEvent(new CustomEvent("vbo:clients-changed"));
        } catch (error) {
            current = null;
            say(`${error.message} Inspect the Meta state before another signup.`, true);
        } finally {
            busy = false;
            syncControls();
        }
    }

    window.addEventListener("message", event => {
        if (!launched || !claim || !["https://www.facebook.com", "https://web.facebook.com"].includes(event.origin)) return;
        let data;
        try { data = typeof event.data === "string" ? JSON.parse(event.data) : event.data; }
        catch (_) { return; }
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" && data.data) {
            session = data;
            void finishSignup();
        } else if (["CANCEL", "ERROR", "FINISH"].includes(data.event)) {
            resetSignup();
            current = null;
            say("Signup was cancelled or returned an unexpected mode. Review Meta before retrying.", true);
            syncControls();
        }
    });

    launch.addEventListener("click", () => {
        if (!claim || !sdkReady || busy || launched) return;
        launched = true;
        syncControls();
        timer = setTimeout(() => {
            resetSignup();
            current = null;
            say("Signup expired. Review the Meta state before retrying.", true);
            syncControls();
        }, 14 * 60 * 1000);
        try {
            window.FB.login(response => {
                if (!launched) return;
                const authorizationCode = response?.authResponse?.code;
                if (typeof authorizationCode === "string" && authorizationCode) {
                    code = authorizationCode;
                    void finishSignup();
                } else {
                    resetSignup();
                    current = null;
                    say("Meta did not return an authorization code. Review the account state.", true);
                    syncControls();
                }
            }, {
                config_id: claim.config_id,
                response_type: "code",
                override_default_response_type: true,
                extras: { version: "v4", featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" }
            });
        } catch (_) {
            resetSignup();
            current = null;
            say("Meta signup could not be launched.", true);
            syncControls();
        }
    });

    subscribe.addEventListener("click", async () => {
        const tenant = select.value;
        if (await confirmAction(`Verify and subscribe the webhook for ${tenant}?`) && tenant === select.value) {
            void run(async () => show(await api("subscribe", { tenant, confirmed: true })));
        }
    });
    activate.addEventListener("click", async () => {
        const tenant = select.value;
        if (await confirmAction(`Two-way sync verified for ${tenant}? Activate the client and enforced wallet?`) && tenant === select.value) {
            void run(async () => {
                show(await api("activate", { tenant, confirmed: true }));
                document.dispatchEvent(new CustomEvent("vbo:clients-changed"));
            });
        }
    });
    prepaid.addEventListener("change", syncControls);
    enable.addEventListener("click", async () => {
        const tenant = select.value;
        if (prepaid.checked && await confirmAction(`Enable API sending for ${tenant} ${current?.pilot === true ? "for up to 24 hours" : "until revoked"}?`) && tenant === select.value && prepaid.checked) {
            void run(async () => {
                show(await api("sending", { tenant, enabled: true, prepaid_confirmed: true }));
                document.dispatchEvent(new CustomEvent("vbo:clients-changed"));
            });
        }
    });
    disable.addEventListener("click", async () => {
        const tenant = select.value;
        if (await confirmAction(`Disable new API sends for ${tenant}? Already submitted messages may finish.`) && tenant === select.value) {
            void run(async () => {
                show(await api("sending", { tenant, enabled: false }));
                document.dispatchEvent(new CustomEvent("vbo:clients-changed"));
            });
        }
    });

    closeButton.addEventListener("click", close);
    modal.addEventListener("click", event => { if (event.target === modal) close(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && !modal.hidden) close(); });
    document.addEventListener("click", event => {
        const button = event.target.closest(".coex-manage-button");
        if (button) open(button.dataset.clientName || "");
    });
    document.addEventListener("vbo:open-coexistence", event => open(event.detail?.tenant || ""));

    window.VBOConnectionManager = { open, close, refresh: () => void run(loadClients) };
    syncControls();
})();
