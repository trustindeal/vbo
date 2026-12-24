(() => {
    "use strict";
    const root = "https://app4.vbo.co.in/api/v1/whatsapp/coexistence/reonboard/";
    const byId = id => document.getElementById(id);
    const node = (tag, text, className) => {
        const el = document.createElement(tag);
        if (text !== undefined) el.textContent = text;
        if (className) el.className = className;
        return el;
    };
    const ask = async message => window.VBOUI?.confirm ? window.VBOUI.confirm(message) : window.confirm(message);
    async function api(path, token, body) {
        const headers = { Authorization: "Bearer " + token };
        if (body !== undefined) headers["Content-Type"] = "application/json";
        const res = await fetch(root + path, { method: body === undefined ? "GET" : "POST",
            headers, body: body === undefined ? undefined : JSON.stringify(body),
            cache: "no-store", credentials: "omit", redirect: "error" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || "Request unavailable. Refresh status.");
        return data;
    }
    function button(text, run, primary = false) {
        const el = node("button", text, "ro-button" + (primary ? " ro-primary" : ""));
        el.type = "button";
        el.addEventListener("click", run);
        return el;
    }

    const client = byId("reonboardClient");
    if (client) {
        const token = localStorage.getItem("vbonotif_token");
        const status = byId("reonboardClientStatus"), submit = byId("reonboardRequest"), refresh = byId("reonboardClientRefresh");
        let busy = false;
        function show(data) {
            if (!data.eligible && !data.request) { client.hidden = true; return; }
            client.hidden = false;
            status.textContent = data.request ? data.request.label : "Connection support is available.";
            submit.hidden = !data.eligible || (data.request && !["working","cancelled","test_failed"].includes(data.request.phase));
        }
        async function load() {
            if (!token || busy) return;
            busy = true; submit.disabled = refresh.disabled = true;
            try { show(await api("client/status", token)); }
            catch (_) { if (!client.hidden) status.textContent = "Status unavailable. Refresh to try again."; }
            finally { busy = false; submit.disabled = refresh.disabled = false; }
        }
        submit.addEventListener("click", async () => {
            if (busy || !await ask("Request a Meta reconnect? Your current connection will not be changed by this request.")) return;
            if (busy) return;
            busy = true; submit.disabled = refresh.disabled = true;
            try {
                const request = await api("client/request", token, {});
                show({eligible:true, request});
            } catch (e) { status.textContent = e.message; }
            finally { busy = false; submit.disabled = refresh.disabled = false; }
        });
        refresh.addEventListener("click", () => void load());
        void load();
    }

    const admin = byId("reonboardAdmin");
    if (!admin) return;
    const token = localStorage.getItem("vbonotif_admin_token");
    if (!token) return;
    const list = byId("reonboardRequests"), message = byId("reonboardAdminStatus"), refresh = byId("reonboardAdminRefresh");
    const linkPanel = byId("reonboardLinkPanel"), linkInput = byId("reonboardLink"), linkLabel = byId("reonboardLinkLabel");
    let busy = false;
    function disabled(flag) {
        refresh.disabled = flag;
        list.querySelectorAll("button").forEach(b => b.disabled = flag);
    }
    function display(rows) {
        list.replaceChildren();
        if (!rows.length) { list.append(node("p","No re-onboarding requests.","ro-muted")); return; }
        for (const row of rows) {
            const item = node("article",undefined,"ro-request");
            const header = node("div",undefined,"ro-request-head");
            const identity = node("div");
            identity.append(node("strong", row.tenant), node("small", "+" + row.phone, "ro-muted"));
            const label = node("span",row.label,"ro-state" + (row.phase === "working" ? " ro-good" : ""));
            header.append(identity,label); item.append(header);
            item.append(node("small", "Requested " + new Date(row.created*1000).toLocaleString(), "ro-muted"));
            if (row.expires) item.append(node("small", "Link expires " + new Date(row.expires*1000).toLocaleString(), "ro-muted"));
            if (row.phase === "identity_review") item.append(node("p", "Existing WABA / Phone ID: " + row.old_waba + " / " + row.old_phone_id + ". Meta returned: " + row.candidate_waba + " / " + row.candidate_phone_id + ". Existing connection was not replaced.", "ro-notice"));
            const actions = node("div",undefined,"ro-actions");
            if (["pending","approved","expired","failed","identity_review"].includes(row.phase)) {
                const text = row.phase === "pending" ? "Approve & create link" : "Generate new link";
                actions.append(button(text, () => void run(async () => {
                    if (!await ask("Issue a private one-time Meta reconnect link for " + row.tenant + "? Any previous link becomes invalid.")) return;
                    const result = await api("admin/approve",token,{id:row.id});
                    linkPanel.hidden = false; linkLabel.textContent = "Send this link only to the authorized Meta portfolio administrator for " + row.tenant + ".";
                    linkInput.value = result.link;
                    message.textContent = "Link generated. Valid for 24 hours.";
                }),true));
            }
            if (["pending","approved","expired","failed","identity_review","verified"].includes(row.phase)) {
                actions.append(button("Cancel", () => void run(async () => {
                    if (!await ask("Cancel this request? Existing connection will remain unchanged.")) return;
                    await api("admin/cancel",token,{id:row.id}); linkPanel.hidden = true; linkInput.value = "";
                    message.textContent = "Request cancelled.";
                })));
            }
            if (["verified","applying"].includes(row.phase)) {
                actions.append(button(row.phase === "applying" ? "Finish connection update" : "Apply verified connection", () => void run(async () => {
                    if (!await ask("Apply this verified Meta credential renewal for " + row.tenant + "? New API sending will pause until prepaid sending is approved again. Wallet, chats and templates are not reset.")) return;
                    await api("admin/apply",token,{id:row.id});
                    message.textContent = "Connection updated. Enable prepaid sending in Coexistence controls, then test the inbox.";
                }),true));
            }
            if (row.phase === "testing") {
                item.append(node("p","Confirm Meta prepaid settings in Manage Coexistence. Have the client receive a fresh message and reply from the VBO Connect Inbox.", "ro-notice"));
                actions.append(button("Manage Coexistence", () => window.VBOConnectionManager?.open(row.tenant)));
                actions.append(button("Check test activity", () => void run(async () => {
                    const evidence = await api("admin/check",token,{id:row.id});
                    message.textContent = row.tenant + ": incoming " + (evidence.incoming ? "verified" : "waiting") + " · API outgoing " + (evidence.outgoing ? "verified" : "waiting");
                })));
                actions.append(button("Test failed", () => void run(async () => {
                    if (!await ask("Close this attempt as test failed? The currently applied Meta connection will remain. The client may submit a new request.")) return;
                    await api("admin/test-failed",token,{id:row.id});
                    message.textContent = "Test failed recorded. Client can request a new attempt.";
                })));
                actions.append(button("Mark Working", () => void run(async () => {
                    if (!await ask("Confirm you tested a new incoming WhatsApp message and the outgoing reply was received on the other phone, and prepaid sending is approved.")) return;
                    await api("admin/finish",token,{id:row.id,confirmed:true});
                    message.textContent = "Two-way test confirmed. Client now sees Working.";
                }),true));
            }
            item.append(actions);
            const history = node("details");
            history.append(node("summary","Request history"));
            const historyList = node("ul");
            for (const event of row.history || []) historyList.append(node("li", event.state.replaceAll("_"," ") + " — " + new Date(event.at*1000).toLocaleString()));
            history.append(historyList); item.append(history); Object.assign(item.dataset,{tenant:row.tenant,phone:row.phone,created:row.created,updated:row.updated||row.created,phase:row.phase});
            list.append(item);
        }
    }
    async function load() { display((await api("admin/requests",token)).requests || []); }
    async function run(action) {
        if (busy) return;
        busy = true; disabled(true);
        try { await action(); await load(); }
        catch (e) {
            message.textContent = e.message;
            try { await load(); } catch (_) {}
        } finally { busy = false; disabled(false); }
    }
    byId("reonboardCopy").addEventListener("click", async () => {
        if (!linkInput.value) return;
        try { await navigator.clipboard.writeText(linkInput.value); message.textContent = "Private link copied."; }
        catch (_) { linkInput.select(); message.textContent = "Copy the selected private link."; }
    });
    byId("reonboardHideLink").addEventListener("click", () => {linkInput.value = ""; linkPanel.hidden = true;});
    refresh.addEventListener("click", () => void run(async () => {message.textContent = "";}));
    void run(async () => {});
})();
