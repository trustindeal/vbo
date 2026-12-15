(function () {
    const token = localStorage.getItem("vbonotif_token");
    if (!token) {
        window.location.href = "index.html";
        return;
    }

    let authenticatedClientId = "";
    let clientIdentityReady = null;

    async function getAuthenticatedClientId() {
        if (authenticatedClientId) return authenticatedClientId;
        if (!clientIdentityReady) {
            clientIdentityReady = fetch("https://app4.vbo.co.in/api/v1/auth/me", {
                cache: "no-store",
                headers: { "Authorization": "Bearer " + token }
            }).then(async function (response) {
                const data = await response.json().catch(function () { return {}; });
                if (!response.ok) throw new Error("Unable to verify the signed-in client.");
                authenticatedClientId = String(
                    data.client_name || data.client?.client_name || ""
                ).trim();
                if (!authenticatedClientId) throw new Error("Signed-in client identity is unavailable.");
                localStorage.setItem("vbonotif_client", authenticatedClientId);
                return authenticatedClientId;
            });
        }
        return clientIdentityReady;
    }

    document.querySelectorAll("[data-tab]").forEach(function (button) {
        button.addEventListener("click", function () {
            document.querySelectorAll("[data-tab]").forEach(function (item) {
                item.classList.toggle("active", item === button);
            });
            document.querySelectorAll(".integration-section").forEach(function (section) {
                section.classList.toggle("active", section.id === button.dataset.tab);
            });
        });
    });

    const templateSelect = document.getElementById("apiTemplate");
    const languageInput = document.getElementById("apiLanguage");
    const apiKeyInput = document.getElementById("urlApiKey");
    const generatedUrl = document.getElementById("generatedRequest");
    const copyUrlButton = document.getElementById("copyGeneratedUrl");

    let approvedTemplates = [];


    const loadButton = document.createElement("button");
    loadButton.type = "button";
    loadButton.className = "integration-button";
    loadButton.textContent = "Load Approved Templates";
    templateSelect.insertAdjacentElement("afterend", loadButton);

    loadButton.addEventListener("click", async function () {
        const key = apiKeyInput.value.trim();
        if (!key) {
            alert("Enter your API key.");
            return;
        }
        loadButton.disabled = true;
        try {
            const clientId = await getAuthenticatedClientId();
            const response = await fetch("https://app4.vbo.co.in/api/v1/whatsapp/public/templates", {
                headers: { "X-Client-ID": clientId, "X-API-Key": key }
            });
            const raw = await response.text();
            let data;
            try { data = JSON.parse(raw); } catch { data = { detail: raw }; }
            if (!response.ok) throw new Error("HTTP " + response.status + ": " + (data.detail || raw || "Could not load templates."));
            approvedTemplates = Array.isArray(data) ? data : (data.templates || data.data?.templates || []);
            templateSelect.innerHTML = "";
            approvedTemplates.forEach(function (item) {
                const option = document.createElement("option");
                const headerType = String(item.header_type || "NONE").toUpperCase();
                const mediaHeader = ["IMAGE", "VIDEO", "DOCUMENT"].includes(headerType);
                option.value = item.template_name || item.name || "";
                option.textContent = (item.template_name || item.name || "Template") +
                    " (" + (item.language || "") + ")" +
                    (mediaHeader ? " — media header send unavailable" : "");
                option.dataset.language = item.language || item.language_code || "";
                option.dataset.headerType = headerType;
                option.disabled = mediaHeader;
                templateSelect.appendChild(option);
            });
            if (!approvedTemplates.length) throw new Error("No approved templates were returned.");
            const firstSendable = [...templateSelect.options].find(option => !option.disabled);
            if (!firstSendable) throw new Error("Only media-header templates are available; this send flow is safely disabled.");
            templateSelect.value = firstSendable.value;
            languageInput.value = firstSendable.dataset.language || "";
        } catch (error) {
            templateSelect.innerHTML = '<option value="">Template loading failed</option>';
            alert(error.message);
        } finally {
            loadButton.disabled = false;
        }
    });

    templateSelect.addEventListener("change", function () {
        languageInput.value = templateSelect.selectedOptions[0]?.dataset.language || "";
    });

    document.getElementById("generateRequest").addEventListener("click", async function () {
        const template = templateSelect.value;
        const language = languageInput.value.trim();
        const key = apiKeyInput.value.trim();
        const recipients = document.getElementById("apiRecipients").value
            .split(",").map(function (value) { return value.trim(); }).filter(Boolean);

        if (!template || !language || !key || recipients.length === 0) {
            alert("Load approved templates, enter the API key and at least one recipient.");
            return;
        }
        if (recipients.length !== 1) {
            alert("Browser URL mode supports one recipient per URL. Use the API request for multiple recipients.");
            return;
        }
        if (["IMAGE", "VIDEO", "DOCUMENT"].includes(templateSelect.selectedOptions[0]?.dataset.headerType)) {
            alert("Media-header template sending is not enabled yet.");
            return;
        }
        if (!crypto.randomUUID) {
            alert("A secure browser context is required to create a safe request ID.");
            return;
        }

        try {
            const clientId = await getAuthenticatedClientId();
            const url = new URL("https://app4.vbo.co.in/api/v1/whatsapp/public/send-template");
            url.searchParams.set("template_name", template);
            url.searchParams.set("language", language);
            url.searchParams.set("recipients", recipients[0]);
            url.searchParams.set("api_key", key);
            url.searchParams.set("client_id", clientId);
            url.searchParams.set("request_id", crypto.randomUUID());

            generatedUrl.value = url.toString();
            copyUrlButton.disabled = false;
        } catch (error) {
            alert(error.message || "Unable to verify the signed-in client.");
        }
    });

    copyUrlButton.addEventListener("click", async function () {
        if (!generatedUrl.value) return;
        try {
            await navigator.clipboard.writeText(generatedUrl.value);
            alert("URL copied. Treat it like a password.");
        } catch (error) {
            generatedUrl.focus();
            generatedUrl.select();
            alert("Press Ctrl+C to copy the URL.");
        }
    });
    const keyButton = document.getElementById("generateApiKey");
    const keyOutput = document.getElementById("generatedApiKey");
    const keyStatus = document.getElementById("apiKeyStatus");
    const copyKeyButton = document.getElementById("copyApiKey");

    if (keyButton && keyOutput && keyStatus && copyKeyButton) {
        keyButton.addEventListener("click", async function () {
            const confirmed = await window.VBOUI.confirm(
                "Regenerating your API key immediately invalidates the current key. Continue?"
            );
            if (!confirmed) return;

            keyButton.disabled = true;
            copyKeyButton.disabled = true;
            keyOutput.value = "";
            keyStatus.textContent = "Generating API key…";

            try {
                const response = await fetch(
                    "https://app4.vbo.co.in/api/v1/whatsapp/public/client/api-key/regenerate",
                    {
                        method: "POST",
                        headers: {
                            "Authorization": "Bearer " + token,
                            "Accept": "application/json"
                        }
                    }
                );
                const data = await response.json().catch(function () { return {}; });
                if (!response.ok) {
                    throw new Error(data.detail || "Could not generate API key.");
                }
                if (!data.api_key) throw new Error("Server response did not contain an API key.");

                keyOutput.value = data.api_key;
                keyStatus.textContent = "Key generated. Copy it now; it will not be shown again.";
                copyKeyButton.disabled = false;
            } catch (error) {
                keyStatus.textContent = error.message || "API key generation failed.";
            } finally {
                keyButton.disabled = false;
            }
        });

        copyKeyButton.addEventListener("click", async function () {
            if (!keyOutput.value) return;
            try {
                await navigator.clipboard.writeText(keyOutput.value);
                keyStatus.textContent = "API key copied. Store it securely.";
            } catch (error) {
                keyOutput.focus();
                keyOutput.select();
                keyStatus.textContent = "Automatic copy unavailable. Press Ctrl+C to copy the selected key.";
            }
        });
    }

    const externalRefresh = document.getElementById("refreshExternalWebhooks");
    const externalStatus = document.getElementById("externalWebhookStatus");
    const externalList = document.getElementById("externalWebhookList");

    function externalAuthSummary(item) {
        if (item.mode === "direct_meta") {
            return "Meta X-Hub-Signature-256 verification. Callback verification token is managed by your administrator.";
        }
        return "Sign timestamp + nonce + raw body with HMAC-SHA256. Send X-VBO-Timestamp, X-VBO-Nonce and X-VBO-Signature.";
    }

    function renderExternalWebhooks(items) {
        externalList.replaceChildren();
        items.forEach(function (item) {
            const card = document.createElement("article");
            card.className = "panel";

            const title = document.createElement("h3");
            title.textContent = item.provider_name + " — " + (item.enabled ? "Enabled" : "Disabled");
            card.appendChild(title);

            const mode = document.createElement("p");
            mode.textContent = "Mode: " + item.mode + " | Adapter: " + item.adapter;
            card.appendChild(mode);

            const urlLabel = document.createElement("label");
            urlLabel.textContent = item.mode === "direct_meta" ? "Shared Meta app callback (administrator-managed)" : "Unique webhook URL";
            const url = document.createElement("textarea");
            url.className = "integration-field";
            url.rows = 2;
            url.readOnly = true;
            url.value = item.webhook_url;
            const copy = document.createElement("button");
            copy.type = "button";
            copy.className = "integration-button";
            copy.textContent = "Copy Webhook URL";
            copy.addEventListener("click", async function () {
                try {
                    await navigator.clipboard.writeText(item.webhook_url);
                    externalStatus.textContent = "Webhook URL copied.";
                } catch (error) {
                    url.focus();
                    url.select();
                    externalStatus.textContent = "Press Ctrl+C to copy the selected URL.";
                }
            });
            card.append(urlLabel, url, copy);

            const auth = document.createElement("p");
            auth.className = "integration-note";
            auth.textContent = externalAuthSummary(item);
            card.appendChild(auth);
            externalList.appendChild(card);
        });
    }

    async function loadExternalWebhooks() {
        if (!externalRefresh || !externalStatus || !externalList) return;
        externalRefresh.disabled = true;
        externalStatus.textContent = "Loading incoming webhook details…";
        try {
            const response = await fetch(
                "https://app4.vbo.co.in/api/v1/whatsapp/external/integrations",
                { headers: { "Authorization": "Bearer " + token, "Accept": "application/json" } }
            );
            const data = await response.json().catch(function () { return {}; });
            if (response.status === 403) {
                externalList.replaceChildren();
                externalStatus.textContent = data.detail || "Incoming webhook access is not enabled by your administrator.";
                return;
            }
            if (!response.ok) throw new Error(data.detail || "Could not load incoming webhook details.");
            const items = Array.isArray(data.integrations) ? data.integrations : [];
            renderExternalWebhooks(items);
            externalStatus.textContent = items.length ? "Webhook details loaded." : "No incoming webhook integrations are available.";
        } catch (error) {
            externalList.replaceChildren();
            externalStatus.textContent = error.message || "Incoming webhook details could not be loaded.";
        } finally {
            externalRefresh.disabled = false;
        }
    }

    if (externalRefresh) externalRefresh.addEventListener("click", loadExternalWebhooks);
    document.querySelector('[data-tab="external-webhooks"]')?.addEventListener("click", loadExternalWebhooks);

    document.getElementById("logoutButton").addEventListener("click", async function () {
        try {
            await fetch("https://app4.vbo.co.in/api/v1/auth/logout?token=" + encodeURIComponent(token), {
                method: "POST"
            });
        } catch (error) {
            console.error("Logout error:", error);
        }
        localStorage.removeItem("vbonotif_token");
        localStorage.removeItem("vbonotif_client");
        window.location.href = "index.html";
    });
})();
