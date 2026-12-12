const token = localStorage.getItem("vbonotif_token");
const API_BASE = "https://app4.vbo.co.in/api/v1";

if (!token) {
    window.location.href = "index.html";
}

async function loadDashboard() {
    try {
        const response = await fetch(API_BASE + "/auth/me", {
            method: "GET",
            headers: {
                "Authorization": "Bearer " + token
            }
        });

        const data = await response.json();

        if (!response.ok) {
            localStorage.removeItem("vbonotif_token");
            localStorage.removeItem("vbonotif_client");
            window.location.href = "index.html";
            return;
        }

        document.getElementById("clientName").textContent = data.display_name || data.client_name;
        document.getElementById("welcomeText").textContent =
            "Welcome back, " + (data.display_name || data.client_name);

        document.getElementById("accountStatus").textContent =
            data.status === "active" ? "Active account" : data.status;

        const wallet = data.wallet || {};
        const whatsapp = data.whatsapp || {};
        const pricing = data.pricing || {};
        const bot = data.bot || {};

        document.getElementById("walletBalance").textContent =
            "₹" + Number(wallet.balance || 0).toFixed(2);

        document.getElementById("validTill").textContent =
            wallet.valid_till && window.VBOTime
                ? window.VBOTime.date(wallet.valid_till)
                : wallet.valid_till || "Not set";

        document.getElementById("botStatus").textContent =
            bot.enabled ? "Enabled" : "Disabled";

        document.getElementById("whatsappName").textContent =
            whatsapp.display_name || "WhatsApp Account";

        document.getElementById("whatsappNumber").textContent =
            whatsapp.phone_number || "Not configured";

        document.getElementById("textRate24h").textContent =
            "₹" + Number(pricing.text_message_24h != null ? pricing.text_message_24h : pricing.text_message || 0).toFixed(2);

        document.getElementById("templateMarketingRate").textContent =
            "₹" + Number(pricing.template_marketing != null ? pricing.template_marketing : pricing.template_message || 0).toFixed(2);

        document.getElementById("templateOtherRate").textContent =
            "₹" + Number(pricing.template_other != null ? pricing.template_other : pricing.template_message || 0).toFixed(2);

        await Promise.all([loadMessagesToday(), loadPushUsage()]);

    } catch (error) {
        console.error("Dashboard load error:", error);
    }
}

async function loadMessagesToday() {
    const messagesToday = document.getElementById("messagesToday");

    try {
        const response = await fetch(API_BASE + "/whatsapp/wallet/usage-summary", {
            method: "GET",
            headers: {
                "Authorization": "Bearer " + token
            },
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Unable to load today's message count.");
        }

        const usage = await response.json();
        messagesToday.textContent = Number(usage.messages_today || 0).toLocaleString("en-IN");
    } catch (error) {
        messagesToday.textContent = "—";
        console.error("Dashboard usage load error:", error);
    }
}

function formatCount(value) {
    return Number(value || 0).toLocaleString("en-IN");
}

async function loadPushUsage() {
    const status = document.getElementById("pushBillingStatus");
    const quotaLine = document.getElementById("pushQuotaLine");
    const note = document.getElementById("pushQuotaNote");

    try {
        const response = await fetch(API_BASE + "/whatsapp/push/usage-summary", {
            headers: {"Authorization": "Bearer " + token},
            cache: "no-store"
        });
        const usage = await response.json();
        if (!response.ok) {
            throw new Error(usage.detail || "Unable to load push usage.");
        }

        const rate = Number(usage.rate_inr || 0).toFixed(2);
        quotaLine.textContent =
            formatCount(usage.quota_remaining) + " / " + formatCount(usage.quota_total) +
            " free this month \u00b7 then \u20b9" + rate + " each";
        document.getElementById("pushUsed").textContent = formatCount(usage.quota_used);
        document.getElementById("pushRemaining").textContent = formatCount(usage.quota_remaining);
        document.getElementById("pushAcceptedDevices").textContent = formatCount(usage.accepted_devices);
        document.getElementById("pushFailedDevices").textContent = formatCount(usage.failed_devices);
        document.getElementById("pushCharges").textContent =
            "\u20b9" + Number(usage.charged_inr || 0).toFixed(2);

        const mode = String(usage.billing_mode || "disabled").toLowerCase();
        status.textContent = mode === "enforced" ? "Wallet billing active" :
            mode === "shadow" ? "Reporting only" : "Disabled";
        status.classList.toggle("is-shadow", mode === "shadow");
        status.classList.toggle("is-disabled", mode === "disabled");
        note.textContent = mode === "enforced"
            ? "Monthly quota refills only up to the cap. Free quota has no expiry; after it is used, wallet balance and validity apply."
            : "Monthly quota refills only up to the cap. Free quota has no expiry. Paid wallet deduction is not active while reporting-only mode is shown.";
    } catch (error) {
        status.textContent = "Unavailable";
        status.classList.add("is-disabled");
        quotaLine.textContent = "Push usage is temporarily unavailable.";
        note.textContent = "Refresh the page to try again.";
        console.error("Push usage load error:", error);
    }
}

document.getElementById("logoutButton").addEventListener("click", async function () {
    try {
        await fetch(API_BASE + "/auth/logout?token=" +
            encodeURIComponent(token), {
            method: "POST"
        });
    } catch (error) {
        console.error("Logout error:", error);
    }

    localStorage.removeItem("vbonotif_token");
    localStorage.removeItem("vbonotif_client");

    window.location.href = "index.html";
});

loadDashboard();
