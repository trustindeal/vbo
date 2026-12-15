/* VBO Connect - production new-client onboarding guide. Informational only; no API calls. */
(() => {
    "use strict";

    const GUIDE_VERSION = "3.0 · 15 Dec 2026";
    const GUIDE_CONTENT = `
        <h3>1. Choose the correct WhatsApp connection</h3>
        <div class="onboarding-guide-route">
            <div><strong>Meta Cloud API</strong><span>Choose this for a dedicated API number. The WhatsApp Business phone app is not the operating inbox for this route.</span></div>
            <div><strong>Coexistence — Business App + API</strong><span>Choose this when the client already uses the WhatsApp Business phone app and wants the same number connected to VBO Connect.</span></div>
        </div>
        <p><strong>Option location:</strong> Admin Panel → Clients → <b>+ New Client</b> → <b>WhatsApp connection</b>. The connection method is selected before entering the client details.</p>

        <h3>2. Confirm these details before creating the client</h3>
        <ul>
            <li>Client business name, display name, contact person and WhatsApp number with country code.</li>
            <li>For Coexistence, confirm the number is active in the <b>WhatsApp Business</b> mobile app and the client controls both the phone and number.</li>
            <li>The client must have suitable admin access to their own Meta business portfolio and must be present for Meta login, consent and verification.</li>
            <li>Check whether the number is already connected to another API provider, WABA or integration before changing anything.</li>
            <li>Confirm approved VBO rates, minimum recharge, validity and Meta prepaid responsibility. Recommend a current mobile-app backup.</li>
        </ul>
        <p class="onboarding-guide-warning"><strong>Security:</strong> Never request the client's Meta password, OTP, app secret or access token over chat. The client completes authorization directly in Meta's official window.</p>

        <h3>3. Create a Coexistence client</h3>
        <ol>
            <li>Click <b>+ New Client</b> and select <b>Coexistence — Business App + API</b>.</li>
            <li>Enter a unique client name, login credentials, exact WhatsApp number, display name and the approved commercial rates.</li>
            <li>Create the client. VBO Connect automatically keeps the client <b>inactive</b>, wallet at <b>₹0</b>, and bots disabled until connection checks pass.</li>
            <li>The Coexistence connection window opens after creation. If it is closed, use that client's <b>Manage Connection</b> button in the Clients table.</li>
        </ol>

        <h3>4. Connect the existing WhatsApp Business App</h3>
        <ol>
            <li>Confirm the exact client, then click <b>Check readiness</b>.</li>
            <li>Click <b>Connect with Meta</b> from the approved live VBO Connect origin. Localhost is for UI review only; Meta Embedded Signup must run on the approved HTTPS origin.</li>
            <li>The client signs in and selects their own business portfolio and existing WhatsApp Business app number. Do not select VBO's business portfolio as the client's asset owner.</li>
            <li>Complete Meta consent and any verification shown. Do not delete the mobile account, remove the number, or switch to the normal Cloud API form if signup is interrupted.</li>
            <li>Click <b>Verify webhook</b> only after the correct WABA and phone-number binding is confirmed.</li>
        </ol>

        <h3>5. Verify before activation</h3>
        <ol>
            <li>Send a test message from a consenting external number. Confirm it appears in both the WhatsApp Business app and the correct VBO Inbox.</li>
            <li>Reply from the phone app and confirm the outgoing echo reaches the same VBO Inbox without incorrect API billing.</li>
            <li>Verify the client's Meta prepaid setup and confirm no unwanted credit line, automatic recharge or saved automatic payment arrangement.</li>
            <li>Use <b>Activate client</b> only after receive/sync checks pass. Fund the VBO Wallet through the approved recharge process, then enable API sending for the controlled period.</li>
            <li>Run one live API send, confirm delivery and exact wallet deduction, and record the onboarding acceptance.</li>
        </ol>

        <h3>6. Meta Cloud API route</h3>
        <p>For a dedicated API number, choose <b>Meta Cloud API</b> during client creation. After saving, use the client's <b>Manage Connection</b> button to enter and verify its Meta Phone Number ID, WABA ID, Business ID and server-side token. Do not use this route to repair or replace a Coexistence connection.</p>
    `;

    function initGuide() {
        const openButtons = document.querySelectorAll("[data-open-onboarding-guide]");
        if (!openButtons.length || document.getElementById("clientOnboardingGuideDialog")) return;

        const dialog = document.createElement("dialog");
        dialog.id = "clientOnboardingGuideDialog";
        dialog.className = "onboarding-guide-dialog";
        dialog.setAttribute("aria-labelledby", "clientOnboardingGuideTitle");
        dialog.innerHTML = `
            <div class="onboarding-guide-head">
                <div>
                    <h2 id="clientOnboardingGuideTitle">New Client Onboarding Guide</h2>
                    <p class="onboarding-guide-version">Version ${GUIDE_VERSION} · VBO Connect production</p>
                </div>
                <button type="button" class="refresh-button onboarding-guide-close">Close</button>
            </div>
            <div class="onboarding-guide-body">${GUIDE_CONTENT}</div>`;

        const closeButton = dialog.querySelector(".onboarding-guide-close");
        let returnFocus = null;

        openButtons.forEach(button => {
            button.addEventListener("click", () => {
                returnFocus = button;
                if (!dialog.open) dialog.showModal();
                dialog.scrollTop = 0;
            });
        });
        closeButton.addEventListener("click", () => dialog.close());
        dialog.addEventListener("click", event => {
            if (event.target === dialog) dialog.close();
        });
        dialog.addEventListener("close", () => returnFocus?.focus());

        document.body.append(dialog);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initGuide, { once: true });
    } else {
        initGuide();
    }
})();
