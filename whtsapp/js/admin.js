document.addEventListener("DOMContentLoaded", function () {

    const API_BASE = "https://app4.vbo.co.in/api/v1";
    const token = localStorage.getItem("vbonotif_admin_token");

    const refreshButton = document.getElementById("refreshRequests");
    const tableBody = document.getElementById("rechargeTableBody");
    const pendingCount = document.getElementById("pendingCount");
    const totalClients = document.getElementById("totalClients");
    const todayMessages = document.getElementById("todayMessages");

    if (!token) {
        window.location.href = "admin-login.html";
        return;
    }

    function updateTableHeader() {
        const table = tableBody ? tableBody.closest("table") : null;
        const headerRow = table ? table.querySelector("thead tr") : null;

        if (headerRow) {
            headerRow.innerHTML = `
                <th>Client</th>
                <th>Original Amount</th>
                <th>Approved Amount</th>
                <th>UTR / Reference</th>
                <th>Requested On</th>
                <th>Remark</th>
                <th>Status</th>
                <th>Action</th>
            `;
        }
    }

    async function loadTotalClients() {
        try {
            const response = await fetch(
                API_BASE + "/whatsapp/admin/clients",
                {
                    method: "GET",
                    headers: {
                        "Authorization": "Bearer " + token
                    }
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(
                    data.detail || "Could not load clients"
                );
            }

            if (totalClients) {
                totalClients.textContent = data.count;
            }

        } catch (error) {
            console.error("Total clients error:", error);
        }
    }

    async function loadTodayMessages() {
        try {
            const response = await fetch(
                API_BASE + "/whatsapp/admin/stats/today-messages",
                {
                    method: "GET",
                    headers: {
                        "Authorization": "Bearer " + token
                    }
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(
                    data.detail || "Could not load message stats"
                );
            }

            const today = data.today;
            const total = data.total;

            window.vbonotifTodayStats = today;
            window.vbonotifTotalStats = total;

            const todayMessages = document.getElementById("todayMessages");
            const todayBreakdown = document.getElementById("todayMessagesBreakdown");
            const totalMessages = document.getElementById("totalMessages");
            const totalBreakdown = document.getElementById("totalMessagesBreakdown");

            if (todayMessages) {
                todayMessages.textContent = today.total;
            }

            if (todayBreakdown) {
                todayBreakdown.innerHTML =
                    "Incoming: " + today.incoming +
                    "<br>Sent: " + today.sent +
                    "<br>Delivered: " + today.delivered +
                    "<br>Read: " + today.read +
                    "<br>Failed: " + today.failed +
                    "<br>Pending: " + today.pending;
            }

            if (totalMessages) {
                totalMessages.textContent = total.total;
            }

            if (totalBreakdown) {
                totalBreakdown.innerHTML =
                    "Incoming: " + total.incoming +
                    "<br>Sent: " + total.sent +
                    "<br>Delivered: " + total.delivered +
                    "<br>Read: " + total.read +
                    "<br>Failed: " + total.failed +
                    "<br>Pending: " + total.pending;
            }

        } catch (error) {
            console.error("Message stats error:", error);
        }
    }
    function openMessageStatsModal(type) {
        const modal = document.getElementById("messageStatsModal");
        if (!modal) return;

        const title = document.getElementById("messageModalTitle");
        const subtitle = document.getElementById("messageModalSubtitle");

        const today = window.vbonotifTodayStats;
        const total = window.vbonotifTotalStats;

        if (!today || !total) return;

        if (title) {
            title.textContent = "Message Analysis";
        }

        if (subtitle) {
            subtitle.textContent = "Today and all-time WhatsApp message statistics";
        }

        document.getElementById("todayModalIncoming").textContent = today.incoming;
        document.getElementById("todayModalSent").textContent = today.sent;
        document.getElementById("todayModalDelivered").textContent = today.delivered;
        document.getElementById("todayModalRead").textContent = today.read;
        document.getElementById("todayModalFailed").textContent = today.failed;
        document.getElementById("todayModalPending").textContent = today.pending;

        document.getElementById("totalModalIncoming").textContent = total.incoming;
        document.getElementById("totalModalSent").textContent = total.sent;
        document.getElementById("totalModalDelivered").textContent = total.delivered;
        document.getElementById("totalModalRead").textContent = total.read;
        document.getElementById("totalModalFailed").textContent = total.failed;
        document.getElementById("totalModalPending").textContent = total.pending;

        modal.classList.add("show");

        loadMessageTrend();
    }

    function closeMessageStatsModal() {
        const modal = document.getElementById("messageStatsModal");
        if (modal) {
            modal.classList.remove("show");
        }
    }

    function setupMessageStatsModal() {
        const todayCard = document.getElementById("todayMessagesCard");
        const totalCard = document.getElementById("totalMessagesCard");
        const closeButton = document.getElementById("messageStatsClose");
        const modal = document.getElementById("messageStatsModal");

        if (todayCard) {
            todayCard.addEventListener(
                "click",
                function () {
                    openMessageStatsModal("today");
                }
            );
        }

        if (totalCard) {
            totalCard.addEventListener(
                "click",
                function () {
                    openMessageStatsModal("total");
                }
            );
        }

        if (closeButton) {
            closeButton.addEventListener(
                "click",
                closeMessageStatsModal
            );
        }

        if (modal) {
            modal.addEventListener(
                "click",
                function (event) {
                    if (event.target === modal) {
                        closeMessageStatsModal();
                    }
                }
            );
        }
    }
    async function loadRechargeRequests() {

        if (refreshButton) {
            refreshButton.disabled = true;
            refreshButton.textContent = "↻ Loading...";
        }

        try {

            const response = await fetch(
                API_BASE + "/whatsapp/admin/recharge-requests",
                {
                    method: "GET",
                    headers: {
                        "Authorization": "Bearer " + token
                    }
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(
                    data.detail || "Could not load recharge requests"
                );
            }

            const requests = data.requests || [];

            const pending = requests.filter(function (item) {
                return item.status === "pending";
            }).length;

            if (pendingCount) {
                pendingCount.textContent = pending;
            }

            if (!tableBody) {
                return;
            }

            if (requests.length === 0) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="8" class="empty-state">
                            No recharge requests yet.
                        </td>
                    </tr>
                `;
                return;
            }

            tableBody.innerHTML = requests.map(function (item) {

                const originalAmount = Number(
                    item.original_amount ?? item.amount ?? 0
                ).toFixed(2);

                const approvedAmount = Number(
                    item.amount ?? 0
                ).toFixed(2);

                const requestedOn = item.requested_at
                    ? window.VBOTime.dateTimeNumeric(item.requested_at)
                    : "—";

                const statusText = item.status
                    ? item.status.charAt(0).toUpperCase()
                      + item.status.slice(1)
                    : "—";

                let approvedAmountHtml = "₹" + approvedAmount;
                let remarkHtml = escapeHtml(item.remark || "—");
                let actionHtml = "—";

                if (item.status === "pending" && typeof item.client_id === "string" && item.client_id) {

                    approvedAmountHtml = `
                        <input
                            type="number"
                            class="approved-amount-input"
                            data-request-id="${item.id}"
                            value="${originalAmount}"
                            min="0.01"
                            max="${originalAmount}"
                            step="0.01"
                            style="width:110px;"
                        >
                    `;

                    remarkHtml = `
                        <input
                            type="text"
                            class="remark-input"
                            data-request-id="${item.id}"
                            placeholder="Optional"
                            maxlength="500"
                            style="width:130px;"
                        >
                    `;

                    actionHtml = `
                        <div class="recharge-actions">
                            <button
                                class="approve-button"
                                data-client-id="${escapeHtml(item.client_id)}"
                                data-request-id="${item.id}"
                            >
                                Approve
                            </button>

                            <button
                                class="reject-button"
                                data-client-id="${escapeHtml(item.client_id)}"
                                data-request-id="${item.id}"
                            >
                                Reject
                            </button>
                        </div>
                    `;

                } else if (item.status === "approved") {
                    actionHtml = "Approved";
                } else if (item.status === "rejected") {
                    actionHtml = "Rejected";
                }

                return `
                    <tr>
                        <td>${escapeHtml(item.client_name || "—")}</td>
                        <td>₹${originalAmount}</td>
                        <td>${approvedAmountHtml}</td>
                        <td>${escapeHtml(item.payment_reference || "—")}</td>
                        <td>${escapeHtml(requestedOn)}</td>
                        <td>${remarkHtml}</td>
                        <td>${escapeHtml(statusText)}</td>
                        <td>${actionHtml}</td>
                    </tr>
                `;

            }).join("");

            attachActionHandlers();

        } catch (error) {

            console.error("Recharge requests error:", error);

            if (tableBody) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="8" class="empty-state">
                            Could not load recharge requests.
                        </td>
                    </tr>
                `;
            }

        } finally {

            if (refreshButton) {
                refreshButton.disabled = false;
                refreshButton.textContent = "↻ Refresh";
            }
        }
    }

    function attachActionHandlers() {

        document.querySelectorAll(".approve-button").forEach(
            function (button) {

                button.addEventListener(
                    "click",
                    function () {

                        const requestId = Number(
                            button.dataset.requestId
                        );

                        const row = button.closest("tr");
                        const clientId = button.dataset.clientId;
                        if (!row || !clientId) return;
                        const amountInput = row.querySelector(".approved-amount-input");
                        const remarkInput = row.querySelector(".remark-input");

                        const approvedAmount = Number(
                            amountInput ? amountInput.value : 0
                        );

                        const remark = remarkInput
                            ? remarkInput.value.trim()
                            : "";

                        approveRequest(
                            clientId,
                            requestId,
                            approvedAmount,
                            remark
                        );
                    }
                );
            }
        );

        document.querySelectorAll(".reject-button").forEach(
            function (button) {

                button.addEventListener(
                    "click",
                    function () {

                        const requestId = Number(
                            button.dataset.requestId
                        );

                        if (button.dataset.clientId) rejectRequest(button.dataset.clientId, requestId);
                    }
                );
            }
        );
    }

    async function approveRequest(
        clientId,
        requestId,
        approvedAmount,
        remark
    ) {

        if (!approvedAmount || approvedAmount <= 0) {
            alert("Please enter a valid approved amount.");
            return;
        }

        const confirmed = await window.VBOUI.confirm(
            "Approve this recharge request?\n\nClient: " + clientId + "\n" +
            "Approved amount: ₹" +
            approvedAmount.toFixed(2) +
            "\n\n" +
            "This amount will be added to the client's wallet."
        );

        if (!confirmed) {
            return;
        }

        try {

            const response = await fetch(
                API_BASE +
                "/whatsapp/admin/recharge-requests/approve",
                {
                    method: "POST",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        client_id: clientId,
                        request_id: requestId,
                        approved_amount: approvedAmount,
                        remark: remark
                    })
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(
                    data.detail || "Recharge approval failed"
                );
            }

            alert(
                "Recharge approved successfully.\n\n" +
                "Original amount: ₹" +
                Number(data.original_amount).toFixed(2) +
                "\nApproved amount: ₹" +
                Number(data.approved_amount).toFixed(2) +
                "\nNew balance: ₹" +
                Number(data.new_balance).toFixed(2)
            );

            loadTotalClients();
    loadTodayMessages();
    loadTotalClients();
    loadTodayMessages();

    loadRechargeRequests();

        } catch (error) {
            alert(error.message);
        }
    }

    async function rejectRequest(clientId, requestId) {

        const confirmed = await window.VBOUI.confirm(
            "Reject this recharge request?\n\nClient: " + clientId + "\n" +
            "No amount will be added to the client's wallet."
        );

        if (!confirmed) {
            return;
        }

        try {

            const response = await fetch(
                API_BASE +
                "/whatsapp/admin/recharge-requests/reject",
                {
                    method: "POST",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        client_id: clientId,
                        request_id: requestId
                    })
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(
                    data.detail || "Recharge rejection failed"
                );
            }

            alert("Recharge request rejected.");

            loadTotalClients();
    loadTodayMessages();

    loadRechargeRequests();

        } catch (error) {
            alert(error.message);
        }
    }


function setupGlobalEntrySearch() {
    const searchInput = document.getElementById("globalEntrySearch");
    const tableBody = document.getElementById("rechargeTableBody");

    if (!searchInput || !tableBody) return;

    searchInput.addEventListener("input", function () {
        const query = searchInput.value.trim().toLowerCase();

        tableBody.querySelectorAll("tr").forEach(function (row) {
            const text = row.textContent.toLowerCase();
            row.style.display =
                !query || text.includes(query) ? "" : "none";
        });
    });
}
    function escapeHtml(value) {

        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    setupMessageStatsModal();

    document.addEventListener("click", function (event) {
        const messageCard = event.target.closest("#messageStatsCard");

        if (messageCard) {
            openMessageStatsModal("today");
        }
    });
    loadMessageTrend();

    updateTableHeader();

    if (refreshButton) {
        refreshButton.addEventListener(
            "click",
            loadRechargeRequests
        );
    }

    loadTotalClients();
    loadTodayMessages();

    loadRechargeRequests();

});








let vbonotifTrendControlsReady = false;

function setupMessageTrendControls() {
    if (vbonotifTrendControlsReady) return;

    const period = document.getElementById("messageTrendPeriod");
    const chartType = document.getElementById("messageTrendChartType");
    const customDates = document.getElementById("messageTrendCustomDates");
    const fromInput = document.getElementById("messageTrendFrom");
    const toInput = document.getElementById("messageTrendTo");
    const applyButton = document.getElementById("messageTrendApply");

    if (!period || !chartType || !customDates || !fromInput || !toInput || !applyButton) {
        return;
    }

    const today = new Date();
    const defaultFrom = new Date(today.getTime() - (6 * 24 * 60 * 60 * 1000));

    fromInput.value = window.VBOTime ? window.VBOTime.dateInput(defaultFrom) : defaultFrom.toISOString().slice(0, 10);
    toInput.value = window.VBOTime ? window.VBOTime.dateInput(today) : today.toISOString().slice(0, 10);

    period.addEventListener("change", function () {
        const isCustom = period.value === "custom";
        customDates.style.display = isCustom ? "flex" : "none";
        if (!isCustom) loadMessageTrend();
    });

    chartType.addEventListener("change", function () {
        loadMessageTrend();
    });

    applyButton.addEventListener("click", function () {
        if (!fromInput.value || !toInput.value) {
            alert("Please select both From and To dates.");
            return;
        }
        if (fromInput.value > toInput.value) {
            alert("From date cannot be after To date.");
            return;
        }
        loadMessageTrend();
    });

    vbonotifTrendControlsReady = true;
}

async function loadMessageTrend() {
    const API_BASE = "https://app4.vbo.co.in/api/v1";
    const adminToken = localStorage.getItem("vbonotif_admin_token");
    const canvas = document.getElementById("messageTrendChart");
    if (!canvas || typeof Chart === "undefined") return;

    setupMessageTrendControls();

    const periodEl = document.getElementById("messageTrendPeriod");
    const chartTypeEl = document.getElementById("messageTrendChartType");
    const customDates = document.getElementById("messageTrendCustomDates");
    const fromEl = document.getElementById("messageTrendFrom");
    const toEl = document.getElementById("messageTrendTo");
    const titleEl = document.getElementById("messageTrendTitle");
    const rangeEl = document.getElementById("messageTrendRange");

    const period = periodEl ? periodEl.value : "7";
    const chartType = chartTypeEl ? chartTypeEl.value : "line";

    let url = API_BASE + "/whatsapp/admin/stats/message-trend";
    let title = "Message Trend — Last 7 Days";

    if (period === "custom") {
        if (!fromEl || !toEl || !fromEl.value || !toEl.value) return;
        if (fromEl.value > toEl.value) return;

        url += "?start_date=" + encodeURIComponent(fromEl.value) +
            "&end_date=" + encodeURIComponent(toEl.value);
        title = "Message Trend — Custom Range";
        if (customDates) customDates.style.display = "flex";
    } else {
        url += "?days=" + encodeURIComponent(period);
        const labels = {
            "7": "Last 7 Days",
            "30": "Last 30 Days",
            "90": "Last 90 Days",
            "180": "Last 180 Days",
            "365": "Last 1 Year"
        };
        title = "Message Trend — " + (labels[period] || "Selected Period");
        if (customDates) customDates.style.display = "none";
    }

    try {
        const response = await fetch(url, {
            headers: { "Authorization": "Bearer " + adminToken }
        });
        if (!response.ok) throw new Error("Message trend request failed");

        const data = await response.json();
        const trend = data.trend || [];

        if (titleEl) titleEl.textContent = title;
        if (rangeEl && data.start_date && data.end_date) {
            rangeEl.textContent = data.start_date + " to " + data.end_date;
        }

        const labels = trend.map(item => {
            const parts = item.date.split("-");
            return parts[2] + "/" + parts[1];
        });

        const series = [
            { key: "incoming", label: "Incoming", color: "#1E3A8A" },
            { key: "sent", label: "Sent", color: "#166534" },
            { key: "delivered", label: "Delivered", color: "#E400FF" },
            { key: "read", label: "Read", color: "#1BBEF7" },
            { key: "failed", label: "Failed", color: "#B91C1C" },
            { key: "pending", label: "Pending", color: "#C2410C" }
        ];

        if (window.vbonotifMessageChart) window.vbonotifMessageChart.destroy();

        if (chartType === "pie") {
            const totals = series.map(item =>
                trend.reduce((sum, row) => sum + Number(row[item.key] || 0), 0)
            );

            window.vbonotifMessageChart = new Chart(canvas, {
                type: "pie",
                data: {
                    labels: series.map(item => item.label),
                    datasets: [{ data: totals, backgroundColor: series.map(item => item.color), borderColor: "#ffffff", borderWidth: 2 }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } }
                }
            });
            return;
        }

        const datasets = series.map(item => ({
            label: item.label,
            data: trend.map(row => Number(row[item.key] || 0)),
            borderColor: item.color,
            backgroundColor: item.color,
            tension: 0.3,
            fill: false
        }));

        window.vbonotifMessageChart = new Chart(canvas, {
            type: chartType,
            data: { labels: labels, datasets: datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { precision: 0 } }
                }
            }
        });
    } catch (error) {
        console.error("Message trend error:", error);
    }
}




/* Global Search - Direct Event Listener */
document.addEventListener("input", function (event) {

    if (event.target.id !== "globalEntrySearch") {
        return;
    }

    const query = event.target.value.trim().toLowerCase();
    const tableBody = document.getElementById("rechargeTableBody");

    if (!tableBody) {
        return;
    }

    tableBody.querySelectorAll("tr").forEach(function (row) {

        const rowText = row.textContent.toLowerCase();

        row.style.display =
            query === "" || rowText.includes(query)
                ? ""
                : "none";
    });
});


/* ========================================================
   ADMIN CLIENT MANAGEMENT
   ======================================================== */

(function () {
    const API_BASE_CLIENTS = "https://app4.vbo.co.in/api/v1";
    const adminToken = localStorage.getItem("vbonotif_admin_token");

    function escapeClientHtml(value) { return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;"); }

    function clientHeaders() {
        return {
            "Authorization": "Bearer " + adminToken,
            "Content-Type": "application/json"
        };
    }

    async function loadAdminClients() {
        const tableBody = document.getElementById("clientsTableBody");
        if (!tableBody) return;

        try {
            const response = await fetch(
                API_BASE_CLIENTS + "/whatsapp/admin/clients",
                {
                    method: "GET",
                    headers: {
                        "Authorization": "Bearer " + adminToken
                    }
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(data.detail || ("Could not load clients (HTTP " + response.status + ")"));
            }

            const clients = data.clients || [];

            const table = tableBody.closest("table");
            const headerRow = table ? table.querySelector("thead tr") : null;
            if (headerRow) {
                headerRow.innerHTML = "<th>Client</th><th>Status</th><th>WhatsApp</th><th>Actions</th>";
            }

            if (!clients.length) {
                tableBody.innerHTML =
                    '<tr><td colspan="4" class="empty-state">No clients found.</td></tr>';
                return;
            }

            tableBody.innerHTML = clients.map(function (client) {
                const clientName = escapeClientHtml(client.client_name || "");
                const isCoexistence = client.connection_mode === "coexistence";
                let connectionState;

                if (isCoexistence) {
                    const needsAttention = client.meta_status !== "coexistence_linked";
                    connectionState =
                        '<span class="connection-badge ' + (needsAttention ? "is-warning" : "is-coexistence") + '">' +
                        (needsAttention ? "Coexistence · Action needed" : "Coexistence · Connected") +
                        '</span><div class="connection-meta">' +
                        (client.coex_sending_enabled ? "API sending enabled" : "API sending disabled") +
                        "</div>";
                } else if (client.meta_status === "active") {
                    connectionState = '<span class="connection-badge is-linked">Meta Cloud API · Active</span>';
                } else if (client.meta_status === "inactive") {
                    connectionState = '<span class="connection-badge is-warning">Meta Cloud API · Inactive</span>';
                } else {
                    connectionState = '<span class="connection-badge is-unlinked">Meta Cloud API · Setup required</span>';
                }

                return `
                    <tr>
                        <td>${escapeClientHtml(client.client_name || "—")}</td>
                        <td>${escapeClientHtml(client.status || "—")}</td>
                        <td>${connectionState}</td>
                        <td><div class="client-actions"><button type="button" class="refresh-button ${isCoexistence ? "coex-manage-button" : "link-meta-button"}" data-client-name="${clientName}">Manage Connection</button><button type="button" class="refresh-button meta-diagnostics-button" data-client-name="${clientName}">Diagnostics</button><button type="button" class="refresh-button edit-client-button" data-client-name="${clientName}">Edit</button><button type="button" class="refresh-button delete-client-button" ${isCoexistence ? 'disabled title="Complete safe WhatsApp offboarding before deleting this client"' : ""} data-client-name="${clientName}">Delete</button></div></td>
                    </tr>
                `;
            }).join("");

        } catch (error) {
            console.error("Client list error:", error);
            tableBody.innerHTML =
                '<tr><td colspan="4" class="empty-state">Could not load clients.</td></tr>';
        }
    }

    function openNewClientModal() {
        const modal = document.getElementById("newClientModal");
        if (modal) modal.style.display = "flex";
    }

    function closeNewClientModal() {
        const modal = document.getElementById("newClientModal");
        if (modal) modal.style.display = "none";
    }

    async function createAdminClient(event) {
        event.preventDefault();

        const form = document.getElementById("newClientForm");
        const submitButton = document.getElementById("createClientSubmit");

        if (!form) return;

        const formData = new FormData(form);
        const connectionMode = formData.get("connection_mode") === "coexistence"
            ? "coexistence"
            : "native";
        const isCoexistence = connectionMode === "coexistence";

        const payload = {
            client_name: formData.get("client_name").trim(),
            username: formData.get("username").trim(),
            password: formData.get("password"),
            phone_number: formData.get("phone_number").trim(),
            display_name: formData.get("display_name").trim(),
            connection_mode: connectionMode,
            initial_balance: isCoexistence ? 0 : Number(formData.get("initial_balance") || 0),
            validity_days: Number(formData.get("validity_days") || 30),
            text_message_24h: Number(formData.get("text_message_24h") || 0),
            template_marketing: Number(formData.get("template_marketing") || 0),
            template_other: Number(formData.get("template_other") || 0),
            minimum_recharge: Number(formData.get("minimum_recharge") || 0),
            upi_id: formData.get("upi_id").trim(),
            bot_enabled: isCoexistence ? false : formData.get("bot_enabled") === "on",
            bot_expires_at: isCoexistence ? null : (formData.get("bot_expires_at") || null),
            bot_seamless: isCoexistence ? false : formData.get("bot_seamless") === "on",
            dynamic_bot_enabled: isCoexistence ? false : formData.get("dynamic_bot_enabled") === "on",
            dynamic_bot_expires_at: isCoexistence ? null : (formData.get("dynamic_bot_expires_at") || null),
            dynamic_bot_seamless: isCoexistence ? false : formData.get("dynamic_bot_seamless") === "on",
            status: isCoexistence ? "inactive" : formData.get("status")
        };

        if (!payload.client_name || !payload.username || !payload.password) {
            alert("Client name, username and password are required.");
            return;
        }

        const confirmed = await window.VBOUI.confirm(
            "Create this client?\n\n" +
            "Client: " + payload.client_name +
            "\nUsername: " + payload.username +
            "\nWhatsApp: " + (isCoexistence ? "Coexistence — Business App + API" : "Meta Cloud API")
        );

        if (!confirmed) return;

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Creating...";
        }

        try {
            const response = await fetch(
                API_BASE_CLIENTS + "/whatsapp/admin/clients",
                {
                    method: "POST",
                    headers: clientHeaders(),
                    body: JSON.stringify(payload)
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Client creation failed");
            }

            alert(
                "Client created successfully.\n\n" +
                "Client: " + data.client_name +
                (isCoexistence ? "\n\nNext: connect the existing WhatsApp Business App number." : "")
            );

            form.reset();
            syncNewClientConnectionMode(form);
            closeNewClientModal();
            await loadAdminClients();
            if (isCoexistence) {
                document.dispatchEvent(new CustomEvent("vbo:open-coexistence", {
                    detail: { tenant: data.client_name }
                }));
            }
        } catch (error) {
            alert(error.message);
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = "Create Client";
            }
        }
    }

    function syncNewClientConnectionMode(form) {
        if (!form) return;
        const isCoexistence = form.querySelector('[name="connection_mode"]:checked')?.value === "coexistence";
        const initialBalance = form.querySelector('[name="initial_balance"]');
        const status = form.querySelector('[name="status"]');
        const phoneNumber = form.querySelector('[name="phone_number"]');
        const botFields = form.querySelectorAll(
            '[name="bot_enabled"], [name="bot_expires_at"], [name="bot_seamless"], ' +
            '[name="dynamic_bot_enabled"], [name="dynamic_bot_expires_at"], [name="dynamic_bot_seamless"]'
        );

        if (initialBalance) {
            if (isCoexistence) initialBalance.value = "0";
            initialBalance.disabled = isCoexistence;
        }
        if (status) {
            if (isCoexistence) status.value = "inactive";
            status.disabled = isCoexistence;
        }
        if (phoneNumber) {
            phoneNumber.required = isCoexistence;
            phoneNumber.placeholder = isCoexistence ? "Country code + number, e.g. 919XXXXXXXXX" : "919XXXXXXXXX";
        }
        botFields.forEach(function (field) {
            if (isCoexistence && field.type === "checkbox") field.checked = false;
            if (isCoexistence && field.type !== "checkbox") field.value = "";
            field.disabled = isCoexistence;
        });
    }

    function setupClientManagement() {
        const newButton = document.getElementById("newClientButton");
        const closeButton = document.getElementById("closeNewClientModal");
        const cancelButton = document.getElementById("cancelNewClient");
        const form = document.getElementById("newClientForm");
        const modal = document.getElementById("newClientModal");

        if (newButton) {
            newButton.addEventListener("click", openNewClientModal);
        }

        if (closeButton) {
            closeButton.addEventListener("click", closeNewClientModal);
        }

        if (cancelButton) {
            cancelButton.addEventListener("click", closeNewClientModal);
        }

        if (modal) {
            modal.addEventListener("click", function (event) {
                if (event.target === modal) {
                    closeNewClientModal();
                }
            });
        }

        if (form) {
            form.addEventListener("submit", createAdminClient);
            form.addEventListener("change", function (event) {
                if (event.target.name === "connection_mode") syncNewClientConnectionMode(form);
            });
            syncNewClientConnectionMode(form);
        }

        document.addEventListener("vbo:clients-changed", loadAdminClients);
        loadAdminClients();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            setupClientManagement
        );
    } else {
        setupClientManagement();
    }
})();

(function () {
    const apiBase = "https://app4.vbo.co.in/api/v1/whatsapp/admin";
    const token = localStorage.getItem("vbonotif_admin_token");
    const form = document.getElementById("createExternalWebhookForm");
    const list = document.getElementById("externalAdminList");
    const status = document.getElementById("externalAdminStatus");
    const once = document.getElementById("externalCredentialOnce");
    const refresh = document.getElementById("refreshExternalWebhookAdmin");
    const mode = document.getElementById("externalMode");
    const metaApp = document.getElementById("externalMetaApp");
    const clearCredentials = document.getElementById("externalClearCredentials");
    if (!form || !list || !status || !refresh || !mode || !metaApp || !clearCredentials) return;

    function headers(json) {
        const value = { "Authorization": "Bearer " + token, "Accept": "application/json" };
        if (json) value["Content-Type"] = "application/json";
        return value;
    }

    async function responseData(response) {
        const data = await response.json().catch(function () { return {}; });
        if (!response.ok) throw new Error(data.detail || "Request failed with HTTP " + response.status);
        return data;
    }

    function updateModeFields() {
        const direct = mode.value === "direct_meta";
        const newApp = direct && !metaApp.value;
        document.getElementById("externalMetaAppLabel").style.display = direct ? "block" : "none";
        document.getElementById("externalMetaAppNameLabel").style.display = newApp ? "block" : "none";
        document.getElementById("externalMetaSecretLabel").style.display = newApp ? "block" : "none";
        document.getElementById("externalVerifyTokenLabel").style.display = newApp ? "block" : "none";
        document.getElementById("externalMetaSecret").required = newApp;
        if (!newApp) {
            document.getElementById("externalMetaSecret").value = "";
            document.getElementById("externalVerifyToken").value = "";
        }
    }

    function hideCredentials() {
        once.textContent = "";
        once.style.display = "none";
        clearCredentials.style.display = "none";
    }
    clearCredentials.addEventListener("click", hideCredentials);
    function showOneTimeCredentials(data) {
        hideCredentials();
        const lines = data.generated_hmac_secret || data.generated_verify_token ? ["Copy credentials now. They will not be shown again."] : ["Existing Meta app credentials remain unchanged."];
        if (data.generated_hmac_secret) lines.push("HMAC secret: " + data.generated_hmac_secret);
        if (data.generated_verify_token) lines.push("Meta verify token: " + data.generated_verify_token);
        if (data.integration?.webhook_url) lines.push("Webhook URL: " + data.integration.webhook_url);
        once.textContent = lines.join("\n");
        once.style.display = "block";
        clearCredentials.style.display = "inline-block";
    }

    function checkbox(label, checked) {
        const wrapper = document.createElement("label");
        wrapper.style.cssText = "display:flex;align-items:center;gap:7px;";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = Boolean(checked);
        wrapper.append(input, document.createTextNode(label));
        return { wrapper, input };
    }

    function button(label, handler, danger) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "refresh-button";
        item.textContent = label;
        if (danger) item.style.color = "#b91c1c";
        item.addEventListener("click", handler);
        return item;
    }

    function render(items) {
        list.replaceChildren();
        items.forEach(function (item) {
            const card = document.createElement("article");
            card.style.cssText = "padding:16px;border:1px solid #d1d5db;border-radius:10px;background:#fff;";
            const title = document.createElement("h3");
            title.textContent = item.client_name + " — " + item.provider_name;
            const summary = document.createElement("p");
            summary.textContent = item.mode + " / " + item.adapter + " / credential v" + item.secret_version + (item.meta_app_label ? " / Shared app: " + item.meta_app_label : "");
            const url = document.createElement("textarea");
            url.readOnly = true;
            url.rows = 2;
            url.value = item.webhook_url;
            url.style.cssText = "width:100%;box-sizing:border-box;padding:9px;";
            const controls = document.createElement("div");
            controls.style.cssText = "display:flex;gap:14px;flex-wrap:wrap;margin:12px 0;";
            const enabled = checkbox("Enabled", item.enabled);
            const exclusive = checkbox("Confirmed: no other active source handles these events", item.source_exclusive_confirmed);
            const visible = checkbox("Customer visible", item.customer_visible);
            const automation = checkbox("Chatbot automation", item.automation_enabled);
            const media = checkbox("Media", item.media_enabled);
            const rate = document.createElement("input");
            rate.type = "number";
            rate.min = "1";
            rate.max = "600";
            rate.value = item.rate_limit_per_minute;
            rate.title = "Requests per minute";
            rate.style.width = "90px";
            controls.append(enabled.wrapper, exclusive.wrapper, visible.wrapper, automation.wrapper, media.wrapper, rate);
            const actions = document.createElement("div");
            actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;";

            actions.append(
                button("Copy URL", async function () {
                    try { await navigator.clipboard.writeText(item.webhook_url); status.textContent = "Webhook URL copied."; }
                    catch (error) { url.focus(); url.select(); status.textContent = "Press Ctrl+C to copy the selected URL."; }
                }),
                button("Save", async function () {
                    try {
                        const response = await fetch(apiBase + "/external-integrations/" + item.id, {
                            method: "PUT", headers: headers(true), body: JSON.stringify({
                                enabled: enabled.input.checked,
                                source_exclusive_confirmed: exclusive.input.checked,
                                customer_visible: visible.input.checked,
                                automation_enabled: automation.input.checked,
                                media_enabled: media.input.checked,
                                rate_limit_per_minute: Number(rate.value)
                            })
                        });
                        await responseData(response);
                        status.textContent = "Integration settings saved.";
                        await load();
                    } catch (error) { status.textContent = error.message; }
                }),
                button("Rotate", async function () {
                    const direct = item.mode === "direct_meta";
                    if (!await window.VBOUI.confirm(direct ? "Rotate this Meta app credential and disable ALL linked external mappings? This does not change Meta or the native callback." : "Rotate credentials and disable this integration?")) return;
                    const payload = {};
                    if (direct) {
                        mode.value = "direct_meta";
                        metaApp.value = "";
                        updateModeFields();
                        status.textContent = "Enter the new app secret in the create form (do not submit it), then click Rotate again.";
                        document.getElementById("externalMetaSecret").focus();
                        payload.signing_secret = document.getElementById("externalMetaSecret").value;
                        payload.verify_token = document.getElementById("externalVerifyToken").value || null;
                        if (!payload.signing_secret) return;
                    }
                    try {
                        const response = await fetch(apiBase + "/external-integrations/" + item.id + "/rotate", {
                            method: "POST", headers: headers(true), body: JSON.stringify(payload)
                        });
                        const data = await responseData(response);
                        showOneTimeCredentials(data);
                        document.getElementById("externalMetaSecret").value = "";
                        document.getElementById("externalVerifyToken").value = "";
                        status.textContent = "Credentials rotated; affected mappings are disabled.";
                        await load();
                    } catch (error) { status.textContent = error.message; }
                }),
                button("Diagnostics", async function () {
                    try {
                        const response = await fetch(apiBase + "/external-integrations/" + item.id + "/diagnostics", { headers: headers(false) });
                        const data = await responseData(response);
                        status.textContent = "Diagnostics loaded for " + item.provider_name + ": " + JSON.stringify({
                            queue_counts: data.queue_counts,
                            delivery_counts: data.delivery_counts,
                            recent_events: (data.events || []).slice(0, 10)
                        });
                    } catch (error) { status.textContent = error.message; }
                }),
                button("Delete", async function () {
                    if (!await window.VBOUI.confirm(item.mode === "direct_meta" ? "Remove this client mapping? The shared app credential remains." : "Delete this external integration and its gateway credential?")) return;
                    try {
                        const response = await fetch(apiBase + "/external-integrations/" + item.id, { method: "DELETE", headers: headers(false) });
                        await responseData(response);
                        status.textContent = "Integration deleted.";
                        await load();
                    } catch (error) { status.textContent = error.message; }
                }, true)
            );
            card.append(title, summary, url, controls, actions);
            list.appendChild(card);
        });
        if (!items.length) status.textContent = "No external integrations configured.";
    }

    async function load() {
        refresh.disabled = true;
        try {
            const response = await fetch(apiBase + "/external-integrations", { headers: headers(false) });
            const data = await responseData(response);
            const previousApp = metaApp.value;
            metaApp.replaceChildren(new Option("Register new Meta app", ""));
            (data.meta_apps || []).forEach(function (app) { metaApp.add(new Option(app.label + " (v" + app.secret_version + ")", app.id)); });
            metaApp.value = Array.from(metaApp.options).some(o => o.value === previousApp) ? previousApp : "";
            updateModeFields();
            render(Array.isArray(data.integrations) ? data.integrations : []);
        } catch (error) {
            status.textContent = error.message;
        } finally {
            refresh.disabled = false;
        }
    }

    async function loadClientOptions() {
        try {
            const response = await fetch(apiBase + "/clients", { headers: headers(false) });
            const data = await responseData(response);
            const target = document.getElementById("externalClientOptions");
            target.replaceChildren();
            (data.clients || []).forEach(function (client) {
                const option = document.createElement("option");
                option.value = client.client_name || client.name || "";
                target.appendChild(option);
            });
        } catch (error) {
            status.textContent = "Client list unavailable: " + error.message;
        }
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();
        hideCredentials();
        const direct = mode.value === "direct_meta";
        const payload = {
            client_name: document.getElementById("externalClientName").value.trim(),
            provider_name: document.getElementById("externalProviderName").value.trim(),
            mode: mode.value,
            adapter: direct ? "meta" : "canonical_v1",
            meta_app_id: direct ? (metaApp.value || null) : null,
            meta_app_label: direct && !metaApp.value ? (document.getElementById("externalMetaAppName").value.trim() || null) : null,
            signing_secret: direct && !metaApp.value ? document.getElementById("externalMetaSecret").value : null,
            verify_token: direct && !metaApp.value ? (document.getElementById("externalVerifyToken").value || null) : null,
            customer_visible: document.getElementById("externalCustomerVisible").checked,
            automation_enabled: document.getElementById("externalAutomationEnabled").checked,
            media_enabled: document.getElementById("externalMediaEnabled").checked,
            rate_limit_per_minute: Number(document.getElementById("externalRateLimit").value)
        };
        try {
            const response = await fetch(apiBase + "/external-integrations", {
                method: "POST", headers: headers(true), body: JSON.stringify(payload)
            });
            const data = await responseData(response);
            showOneTimeCredentials(data);
            document.getElementById("externalMetaSecret").value = "";
            document.getElementById("externalVerifyToken").value = "";
            status.textContent = "Disabled integration created. Update the provider, then enable it explicitly.";
            await load();
        } catch (error) { status.textContent = error.message; }
    });

    mode.addEventListener("change", updateModeFields);
    metaApp.addEventListener("change", updateModeFields);
    refresh.addEventListener("click", load);
    updateModeFields();
    loadClientOptions();
    load();
})();




/* ========================================================
   ADMIN CLIENT EDIT
   ======================================================== */

(function () {
    const editApiBase = "https://app4.vbo.co.in/api/v1";

    function paiseToInr(value) {
        const paise = Number.isSafeInteger(Number(value)) ? Number(value) : 0;
        return (paise / 100).toFixed(2);
    }

    function inrToPaise(value) {
        const clean = String(value || "").trim();
        if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) {
            throw new Error("Push rate must be a non-negative INR amount with at most 2 decimals.");
        }
        const parts = clean.split(".");
        const paise = Number(parts[0]) * 100 + Number((parts[1] || "").padEnd(2, "0"));
        if (!Number.isSafeInteger(paise)) throw new Error("Push rate is too large.");
        return paise;
    }

    function pushStateText(push) {
        const states = {
            disabled: "Push API is disabled for this client.",
            configured_blocked: "Configuration saved; sending stays blocked until Shadow mode is selected.",
            waiting_api_enable: "Enable the client API before server-to-server Push can be used.",
            waiting_api_key: "Generate a client API key before server-to-server Push can be used.",
            waiting_scope: "Push API scope is not active; save the client configuration again.",
            waiting_authority: "Configuration is saved, but this client still needs approved Push authority activation.",
            authority_out_of_sync: "Saved settings and runtime authority differ. Save again before testing.",
            authority_unavailable: "Push authority is temporarily unavailable. Do not test until the server is checked.",
            shadow_ready: "Shadow mode is active: usage is measured without wallet deduction.",
            enforced_configured: "Enforced billing is configured; production activation remains a separate controlled checkpoint.",
            enforced_ready: "Enforced billing authority is active."
        };
        let message = states[push.configuration_state] || "Push configuration status is unavailable.";
        if (push.authority_active && push.usage_period) {
            const used = Number(push.used_notifications || 0);
            const pending = Number(push.pending_notifications || 0);
            const remaining = Number(push.free_remaining || 0);
            message += " " + push.usage_period + ": " + used + " sent" +
                (pending ? ", " + pending + " pending" : "") +
                ", " + remaining + " free remaining.";
        }
        return message;
    }

    async function editClient(clientName) {
        const token = localStorage.getItem("vbonotif_admin_token");

        try {
            const response = await fetch(
                editApiBase + "/whatsapp/admin/clients/" +
                encodeURIComponent(clientName),
                {
                    method: "GET",
                    headers: {
                        "Authorization": "Bearer " + token
                    }
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Could not load client");
            }

            const pushResponse = await fetch(
                editApiBase + "/whatsapp/admin/clients/" +
                encodeURIComponent(clientName) + "/push-settings",
                { headers: { "Authorization": "Bearer " + token } }
            );
            const pushData = await pushResponse.json();
            if (!pushResponse.ok || !pushData.success) {
                throw new Error(pushData.detail || "Could not load tenant push settings");
            }

            const client = data.client || {};
            const login = client.login || {};
            const whatsapp = client.whatsapp || {};
            const wallet = client.wallet || {};
            const pricing = client.pricing || {};
            const recharge = client.recharge || {};
            const bot = client.bot || {};

            document.getElementById("editClientName").value = client.client_name || clientName;
            document.getElementById("editClientSubtitle").textContent = "Editing: " + (client.client_name || clientName);
            document.getElementById("editUsername").value = login.username || "";
            document.getElementById("editPassword").value = login.password || "";
            document.getElementById("editPhoneNumber").value = whatsapp.phone_number || "";
            document.getElementById("editDisplayName").value = whatsapp.display_name || "";
            document.getElementById("editBalance").value = Number(wallet.balance || 0);
            document.getElementById("editValidityDays").value = Number(recharge.validity_days || 30);
            document.getElementById("editTextMessage24h").value = Number(pricing.text_message_24h || 0);
            document.getElementById("editTemplateMarketing").value = Number(pricing.template_marketing || 0);
            document.getElementById("editTemplateOther").value = Number(pricing.template_other || 0);
            document.getElementById("editMinimumRecharge").value = Number(recharge.minimum_amount || 0);
            document.getElementById("editUpiId").value = recharge.upi_id || "";
            document.getElementById("editStatus").value = client.status || "active";
            document.getElementById("editBotEnabled").checked = bot.enabled === true;
            document.getElementById("editBotExpiresAt").value = bot.expires_at || "";
            document.getElementById("editBotSeamless").checked = bot.seamless === true;
            document.getElementById("editBotExpiresAt").disabled = bot.seamless === true;
            const features = client.features || {};
            const dynBot = features.dynamic_bot || {};
            document.getElementById("editDynamicBotEnabled").checked = dynBot.enabled === true;
            document.getElementById("editDynamicBotExpiresAt").value = dynBot.expires_at || "";
            document.getElementById("editDynamicBotSeamless").checked = dynBot.seamless === true;
            document.getElementById("editDynamicBotExpiresAt").disabled = dynBot.seamless === true;
            const apiSettings = client.api_settings || {};
            const apiEnabled = document.getElementById("editApiEnabled");
            const apiLimit = document.getElementById("editApiRecipientLimit");
            const apiKeyState = document.getElementById("editApiKeyState");
            if (apiEnabled) apiEnabled.checked = apiSettings.enabled === true;
            if (apiLimit) apiLimit.value = Number(apiSettings.recipient_limit || 20);
            if (apiKeyState) apiKeyState.textContent = apiSettings.key_configured ? "Key configured (hidden)" : "No API key generated";
            const apiKeyReveal = document.getElementById("generatedApiKeyNotice");
            if (apiKeyReveal) { apiKeyReveal.style.display = "none"; apiKeyReveal.textContent = ""; }
            const push = pushData.push_settings || {};
            document.getElementById("editPushEnabled").checked = push.enabled === true;
            document.getElementById("editPushOrigin").value = push.allowed_origin || "";
            document.getElementById("editPushDisplayName").value = push.display_name || "";
            document.getElementById("editPushClickUrl").value = push.default_click_url || "";
            document.getElementById("editPushIconUrl").value = push.icon_url || "";
            document.getElementById("editPushBadgeUrl").value = push.badge_url || "";
            document.getElementById("editPushBillingMode").value = push.billing_mode || "disabled";
            document.getElementById("editPushFreeQuota").value = Number(push.monthly_free_quota || 0);
            document.getElementById("editPushRateInr").value = paiseToInr(push.rate_paise);
            document.getElementById("editPushState").textContent = pushStateText(push);

            document.getElementById("editClientModal").style.display = "flex";

        } catch (error) {
            alert(error.message);
        }
    }

    async function saveClientChanges(event) {
        event.preventDefault();

        const token = localStorage.getItem("vbonotif_admin_token");
        const clientName = document.getElementById("editClientName").value;

        const payload = {
            username: document.getElementById("editUsername").value.trim(),
            phone_number: document.getElementById("editPhoneNumber").value.trim(),
            display_name: document.getElementById("editDisplayName").value.trim(),
            balance: Number(document.getElementById("editBalance").value || 0),
            validity_days: Number(document.getElementById("editValidityDays").value || 30),
            text_message_24h: Number(document.getElementById("editTextMessage24h").value || 0),
            template_marketing: Number(document.getElementById("editTemplateMarketing").value || 0),
            template_other: Number(document.getElementById("editTemplateOther").value || 0),
            minimum_recharge: Number(document.getElementById("editMinimumRecharge").value || 0),
            upi_id: document.getElementById("editUpiId").value.trim(),
            bot_enabled: document.getElementById("editBotEnabled").checked,
            bot_expires_at: document.getElementById("editBotExpiresAt").value || null,
            bot_seamless: document.getElementById("editBotSeamless").checked,
            dynamic_bot_enabled: document.getElementById("editDynamicBotEnabled").checked,
            dynamic_bot_expires_at: document.getElementById("editDynamicBotExpiresAt").value || null,
            dynamic_bot_seamless: document.getElementById("editDynamicBotSeamless").checked,
            status: document.getElementById("editStatus").value
        };

        const password = document.getElementById("editPassword").value;
        if (password.trim()) {
            payload.password = password;
        }

        if (!await window.VBOUI.confirm("Save changes for " + clientName + "?")) return;

        let pushRatePaise;
        try {
            pushRatePaise = inrToPaise(document.getElementById("editPushRateInr").value || "0");
        } catch (error) {
            alert(error.message);
            return;
        }

        const button = document.getElementById("saveClientChanges");
        if (button) {
            button.disabled = true;
            button.textContent = "Saving...";
        }

        try {
            const response = await fetch(
                editApiBase + "/whatsapp/admin/clients/" +
                encodeURIComponent(clientName),
                {
                    method: "PUT",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Client update failed");
            }

            const apiSettingsResponse = await fetch(
                editApiBase + "/whatsapp/admin/clients/" + encodeURIComponent(clientName) + "/api-settings",
                { method: "PUT", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
                  body: JSON.stringify({
                    enabled: document.getElementById("editApiEnabled").checked,
                    recipient_limit: Number(document.getElementById("editApiRecipientLimit").value || 20)
                  }) }
            );
            const apiSettingsData = await apiSettingsResponse.json();
            if (!apiSettingsResponse.ok || !apiSettingsData.success) {
                throw new Error(apiSettingsData.detail || "API settings could not be saved. Other client changes may already be saved.");
            }

            const pushSettingsResponse = await fetch(
                editApiBase + "/whatsapp/admin/clients/" + encodeURIComponent(clientName) + "/push-settings",
                { method: "PUT", headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
                  body: JSON.stringify({
                    enabled: document.getElementById("editPushEnabled").checked,
                    allowed_origin: document.getElementById("editPushOrigin").value.trim(),
                    display_name: document.getElementById("editPushDisplayName").value.trim(),
                    default_click_url: document.getElementById("editPushClickUrl").value.trim(),
                    icon_url: document.getElementById("editPushIconUrl").value.trim(),
                    badge_url: document.getElementById("editPushBadgeUrl").value.trim(),
                    billing_mode: document.getElementById("editPushBillingMode").value,
                    monthly_free_quota: Number(document.getElementById("editPushFreeQuota").value || 0),
                    rate_paise: pushRatePaise
                  }) }
            );
            const pushSettingsData = await pushSettingsResponse.json();
            if (!pushSettingsResponse.ok || !pushSettingsData.success) {
                throw new Error(pushSettingsData.detail || "Tenant push settings could not be saved. Other client changes may already be saved.");
            }
            document.getElementById("editPushState").textContent = pushStateText(pushSettingsData.push_settings || {});
            alert("Client, API and tenant push settings saved successfully.");
            document.getElementById("editClientModal").style.display = "none";

            if (typeof loadAdminClients === "function") {
                loadAdminClients();
            }

        } catch (error) {
            alert(error.message);

        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Save Changes";
            }
        }
    }

    function setupClientEdit() {
        const modal = document.getElementById("editClientModal");
        const closeButton = document.getElementById("closeEditClientModal");
        const cancelButton = document.getElementById("cancelEditClient");
        const form = document.getElementById("editClientForm");

        if (closeButton) {
            closeButton.addEventListener("click", function () {
                modal.style.display = "none";
            });
        }

        if (cancelButton) {
            cancelButton.addEventListener("click", function () {
                modal.style.display = "none";
            });
        }

        if (modal) {
            modal.addEventListener("click", function (event) {
                if (event.target === modal) {
                    modal.style.display = "none";
                }
            });
        }

        if (form) {
            form.addEventListener("submit", saveClientChanges);
        }
        const regenerateApiKeyButton = document.getElementById("regenerateApiKeyButton");
        if (regenerateApiKeyButton) {
            regenerateApiKeyButton.addEventListener("click", async function () {
                const clientName = document.getElementById("editClientName").value;
                const token = localStorage.getItem("vbonotif_admin_token");
                if (!clientName || !await window.VBOUI.confirm("Regenerate API key for " + clientName + "? The old key will stop working immediately.")) return;
                regenerateApiKeyButton.disabled = true;
                try {
                    const response = await fetch(editApiBase + "/whatsapp/admin/clients/" + encodeURIComponent(clientName) + "/api-key/regenerate", {
                        method: "POST", headers: { "Authorization": "Bearer " + token }
                    });
                    const data = await response.json();
                    if (!response.ok || !data.success) throw new Error(data.detail || "API key regeneration failed");
                    const notice = document.getElementById("generatedApiKeyNotice");
                    notice.textContent = "NEW API KEY — copy it now; it will not be shown again: " + data.api_key;
                    notice.style.display = "block";
                    document.getElementById("editApiKeyState").textContent = "Key generated; shown once above";
                } catch (error) { alert(error.message); }
                finally { regenerateApiKeyButton.disabled = false; }
            });
        }

        document.addEventListener("click", function (event) {
            const button = event.target.closest(".edit-client-button");
            if (!button) return;

            const clientName = button.dataset.clientName;
            if (clientName) {
                editClient(clientName);
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupClientEdit);
    } else {
        setupClientEdit();
    }
})();


/* ========================================================
   ADMIN CLIENT DELETE
   ======================================================== */

async function deleteClient(clientName) {
    const token = localStorage.getItem("vbonotif_admin_token");

    if (!await window.VBOUI.confirm(
        "PERMANENTLY delete " + clientName +
        "?\n\nThis will delete the client folder, configuration and WhatsApp database.\n\nThis cannot be undone."
    )) {
        return;
    }

    try {
        const response = await fetch(
            "https://app4.vbo.co.in/api/v1/whatsapp/admin/clients/" +
            encodeURIComponent(clientName),
            {
                method: "DELETE",
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.detail || "Client deletion failed");
        }

        alert("Client deleted permanently.");

        if (typeof loadAdminClients === "function") {
            loadAdminClients();
        }

        if (typeof loadTotalClients === "function") {
            loadTotalClients();
        }

    } catch (error) {
        alert(error.message);
    }
}

document.addEventListener("click", function (event) {
    const button = event.target.closest(".delete-client-button");
    if (!button) return;

    const clientName = button.dataset.clientName;
    if (clientName) {
        deleteClient(clientName);
    }
});






/* ========================================================
   ADMIN META LINK
   ======================================================== */

(function () {
    const metaApiBase = "https://app4.vbo.co.in/api/v1";

    function getMetaToken() {
        return localStorage.getItem("vbonotif_admin_token");
    }

    function escapeMetaHtml(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function metaErrorMessage(error, fallback) {
        if (error && typeof error === "object" && error.message) return error.message;
        if (typeof error === "string" && error) return error;
        return fallback || "Could not verify";
    }

    function formatMetaDate(value) {
        if (!value) return "None recorded";
        const numeric = Number(value);
        const date = Number.isFinite(numeric) && numeric > 1000000000
            ? new Date(numeric * 1000)
            : new Date(String(value).replace(" ", "T"));
        return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
    }

    function closeMetaModal() {
        const modal = document.getElementById("linkMetaModal");
        if (modal) modal.style.display = "none";
    }

    function closeMetaGuide() {
        const modal = document.getElementById("metaGuideModal");
        if (modal) modal.style.display = "none";
    }

    async function openLinkMetaModal(clientName) {
        const modal = document.getElementById("linkMetaModal");
        if (!modal) return;

        document.getElementById("linkMetaClientName").textContent = clientName;
        document.getElementById("linkMetaSubtitle").textContent = "Loading Meta connection...";
        document.getElementById("metaPhoneNumberId").value = "";
        document.getElementById("metaWabaId").value = "";
        document.getElementById("metaBusinessId").value = "";
        document.getElementById("metaAccessToken").value = "";
        document.getElementById("metaTokenExpiresAt").value = "";
        document.getElementById("metaStatus").value = "active";
        document.getElementById("metaSubscribeWebhook").checked = true;
        const saveResult = document.getElementById("metaSaveResult");
        saveResult.hidden = true;
        saveResult.textContent = "";
        saveResult.className = "meta-save-result";

        modal.dataset.clientName = clientName;
        modal.style.display = "flex";

        try {
            const response = await fetch(
                metaApiBase + "/whatsapp/admin/clients/" +
                encodeURIComponent(clientName) + "/meta",
                {
                    method: "GET",
                    headers: {
                        "Authorization": "Bearer " + getMetaToken()
                    }
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Could not load Meta connection");
            }

            const client = data.client || {};
            const whatsapp = client.whatsapp || {};
            const meta = client.meta || {};

            document.getElementById("linkMetaClientName").textContent =
                client.client_name || clientName;

            document.getElementById("linkMetaPhone").textContent =
                whatsapp.phone_number || "Not set";

            document.getElementById("linkMetaDisplayName").textContent =
                whatsapp.display_name || "Not set";

            document.getElementById("metaPhoneNumberId").value =
                meta.phone_number_id || "";

            document.getElementById("metaWabaId").value =
                meta.waba_id || "";

            document.getElementById("metaBusinessId").value =
                meta.business_id || "";

            document.getElementById("metaTokenExpiresAt").value =
                meta.token_expires_at
                    ? String(meta.token_expires_at).replace(" ", "T").slice(0, 16)
                    : "";

            document.getElementById("metaStatus").value =
                meta.status || "active";

            document.getElementById("metaAccessToken").placeholder =
                meta.has_access_token
                    ? "Existing token saved — leave blank to keep it"
                    : "Enter Meta access token";

            document.getElementById("linkMetaSubtitle").textContent =
                "Connect WhatsApp Cloud API";

        } catch (error) {
            closeMetaModal();
            alert(error.message);
        }
    }

    async function saveMetaConnection(event) {
        event.preventDefault();

        const modal = document.getElementById("linkMetaModal");
        const clientName = modal ? modal.dataset.clientName : "";

        if (!clientName) {
            alert("Client not selected.");
            return;
        }

        const token = getMetaToken();

        const payload = {
            phone_number_id: document.getElementById("metaPhoneNumberId").value.trim(),
            waba_id: document.getElementById("metaWabaId").value.trim(),
            business_id: document.getElementById("metaBusinessId").value.trim(),
            access_token: document.getElementById("metaAccessToken").value,
            token_expires_at: document.getElementById("metaTokenExpiresAt").value,
            status: document.getElementById("metaStatus").value,
            subscribe_webhook: document.getElementById("metaSubscribeWebhook").checked
        };

        if (!payload.phone_number_id || !payload.waba_id || !payload.business_id) {
            alert("Phone Number ID, WABA ID and Business ID are required.");
            return;
        }

        const button = document.getElementById("saveMetaConnection");
        if (button) {
            button.disabled = true;
            button.textContent = "Saving...";
        }

        try {
            const response = await fetch(
                metaApiBase + "/whatsapp/admin/clients/" +
                encodeURIComponent(clientName) + "/meta",
                {
                    method: "PUT",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Meta connection save failed");
            }

            const subscription = data.webhook_subscription || {};
            const result = document.getElementById("metaSaveResult");
            if (data.setup_status === "ready") {
                const actionText = subscription.action === "subscribed_now"
                    ? "Webhook subscribed and confirmed."
                    : "Webhook subscription already confirmed.";
                result.className = "meta-save-result is-success";
                result.textContent = "Connection verified. " + actionText;
                result.hidden = false;
                alert("Meta connection is ready. " + actionText);
                closeMetaModal();
            } else if (payload.subscribe_webhook && payload.status === "active") {
                const reason = metaErrorMessage(subscription.error, "Webhook subscription could not be confirmed");
                result.className = "meta-save-result is-warning";
                result.textContent = "Credentials saved, but webhook setup is incomplete: " + reason;
                result.hidden = false;
                alert("Credentials were saved, but webhook subscription is incomplete.\n\n" + reason + "\n\nCorrect the issue and Save again to retry safely.");
            } else {
                result.className = "meta-save-result is-success";
                result.textContent = "Meta credentials saved. Automatic webhook subscription was not requested.";
                result.hidden = false;
                alert("Meta credentials saved successfully.");
                closeMetaModal();
            }

        } catch (error) {
            alert(error.message);
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Save Meta Connection";
            }
        }
    }

    function closeMetaDiagnostics() {
        const modal = document.getElementById("metaDiagnosticsModal");
        if (modal) modal.style.display = "none";
    }

    function diagnosticRow(label, value, status) {
        const safeStatus = ["pass", "fail", "unknown"].includes(status) ? status : "unknown";
        return `<div class="meta-diagnostic-row"><span class="meta-diagnostic-label">${escapeMetaHtml(label)}</span><span class="meta-diagnostic-value ${safeStatus}">${escapeMetaHtml(value)}</span></div>`;
    }

    function renderMetaDiagnostics(data) {
        if (data.coexistence) {
            const c = data.coexistence;
            document.getElementById("metaDiagnosticsSummary").textContent = "Coexistence: local binding evidence only; not a fresh Meta or billing verification.";
            document.getElementById("metaDiagnosticsSummary").className = "meta-diagnostics-summary is-warning";
            document.getElementById("metaDiagnosticsRows").innerHTML = [
                diagnosticRow("Connection", c.connection_state || "Unknown", c.connection_state === "linked" ? "pass" : "unknown"),
                diagnosticRow("WABA ID", c.waba_id || "Unknown", "unknown"),
                diagnosticRow("Phone Number ID", c.phone_number_id || "Unknown", "unknown"),
                diagnosticRow("Token stored locally", c.has_access_token ? "Yes" : "Not verified", "unknown"),
                diagnosticRow("Prepaid approval", c.prepaid_approval_valid ? "Active" : "Missing or expired", "unknown"),
                diagnosticRow("Wallet enforcement", c.wallet_enforced ? "Enforced" : "Not verified", c.wallet_enforced ? "pass" : "unknown"),
                diagnosticRow("Sending gate", c.sending_enabled ? "Open, subject to per-message checks" : "Locked", "unknown"),
                diagnosticRow("Last inbound", formatMetaDate(c.activity?.last_inbound), "unknown"),
                diagnosticRow("Last outbound", formatMetaDate(c.activity?.last_outbound), "unknown")
            ].join("");
            return;
        }
        const checks = data.checks || {};
        const token = checks.token || {};
        const permissions = checks.permissions || {};
        const app = checks.app || {};
        const relation = checks.phone_waba || {};
        const subscription = checks.subscription || {};
        const manual = data.manual_checks || {};
        const activity = data.activity || {};
        const rows = [
            diagnosticRow("Meta access token", token.label || metaErrorMessage(token.error), token.status),
            diagnosticRow("Token permissions", permissions.label || "Could not verify", permissions.status),
            diagnosticRow("Meta App identity", app.app_id ? ((app.name ? app.name + " - " : "") + "App ID " + app.app_id) : "Unknown", app.status),
            diagnosticRow("Phone Number ID / WABA", relation.status === "pass" ? relation.label : metaErrorMessage(relation.error, relation.label), relation.status),
            diagnosticRow("WABA App subscription", subscription.status === "pass" ? subscription.label : metaErrorMessage(subscription.error, subscription.label), subscription.status),
            diagnosticRow("Callback configuration", manual.callback || "Unknown - Manual check required", "unknown"),
            diagnosticRow("messages webhook field", manual.messages_field || "Unknown - Manual check required", "unknown"),
            diagnosticRow("App publication", manual.app_publication || "Unknown - Manual check required", "unknown"),
            diagnosticRow("Token expiry", formatMetaDate(data.token_expiry_recorded || checks.token_expires_at), data.token_expiry_recorded || checks.token_expires_at ? "pass" : "unknown"),
            diagnosticRow("Last inbound message", formatMetaDate(activity.last_inbound), activity.last_inbound ? "pass" : "unknown"),
            diagnosticRow("Last outbound message", formatMetaDate(activity.last_outbound), activity.last_outbound ? "pass" : "unknown"),
            diagnosticRow("Last API error", data.last_api_error || data.last_api_error_note || "None recorded", data.last_api_error ? "fail" : "unknown")
        ];
        document.getElementById("metaDiagnosticsRows").innerHTML = rows.join("");

        const critical = [token.status, permissions.status, relation.status, subscription.status];
        const failed = critical.filter(function (status) { return status === "fail"; }).length;
        const unknown = critical.filter(function (status) { return status !== "pass" && status !== "fail"; }).length;
        const summary = document.getElementById("metaDiagnosticsSummary");
        if (!failed && !unknown) {
            summary.textContent = "Automated checks passed. Complete the three manual Meta App checks shown below.";
            summary.className = "meta-diagnostics-summary is-success";
        } else {
            summary.textContent = failed + " automated check(s) failed and " + unknown + " could not be verified. Review the marked rows.";
            summary.className = "meta-diagnostics-summary is-warning";
        }
    }

    async function runMetaDiagnostics() {
        const modal = document.getElementById("metaDiagnosticsModal");
        const clientName = modal ? modal.dataset.clientName : "";
        const button = document.getElementById("runMetaDiagnostics");
        if (!clientName) return;
        button.disabled = true;
        button.textContent = "Checking...";
        document.getElementById("metaDiagnosticsSummary").textContent = "Running read-only Meta and local activity checks...";
        document.getElementById("metaDiagnosticsRows").innerHTML = "";
        try {
            const response = await fetch(
                metaApiBase + "/whatsapp/admin/clients/" + encodeURIComponent(clientName) + "/meta/diagnostics",
                { method: "GET", headers: { "Authorization": "Bearer " + getMetaToken() } }
            );
            const data = await response.json();
            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }
            if (!response.ok || !data.success) throw new Error(data.detail || "Diagnostics failed");
            renderMetaDiagnostics(data);
        } catch (error) {
            document.getElementById("metaDiagnosticsSummary").textContent = error.message;
            document.getElementById("metaDiagnosticsRows").innerHTML = diagnosticRow("Diagnostics", error.message, "fail");
        } finally {
            button.disabled = false;
            button.textContent = "Run Diagnostics";
        }
    }

    function openMetaDiagnostics(clientName) {
        const modal = document.getElementById("metaDiagnosticsModal");
        if (!modal) return;
        modal.dataset.clientName = clientName;
        document.getElementById("metaDiagnosticsSubtitle").textContent = clientName + " - read-only checks";
        modal.style.display = "flex";
        runMetaDiagnostics();
    }

    function setupMetaLinking() {
        const linkModal = document.getElementById("linkMetaModal");
        const guideModal = document.getElementById("metaGuideModal");
        const diagnosticsModal = document.getElementById("metaDiagnosticsModal");

        const closeLink = document.getElementById("closeLinkMetaModal");
        const cancelLink = document.getElementById("cancelLinkMeta");
        const metaForm = document.getElementById("linkMetaForm");

        const guideButton = document.getElementById("metaGuideButton");
        const closeGuide = document.getElementById("closeMetaGuideModal");
        const closeGuideBottom = document.getElementById("closeMetaGuideBottom");
        const closeDiagnostics = document.getElementById("closeMetaDiagnostics");
        const closeDiagnosticsBottom = document.getElementById("closeMetaDiagnosticsBottom");
        const runDiagnostics = document.getElementById("runMetaDiagnostics");

        document.addEventListener("click", function (event) {
            const diagnosticsButton = event.target.closest(".meta-diagnostics-button");
            if (diagnosticsButton) {
                const diagnosticsClient = diagnosticsButton.dataset.clientName;
                if (diagnosticsClient) openMetaDiagnostics(diagnosticsClient);
                return;
            }
            const button = event.target.closest(".link-meta-button");
            if (!button) return;

            const clientName = button.dataset.clientName;
            if (clientName) {
                openLinkMetaModal(clientName);
            }
        });

        if (closeLink) closeLink.addEventListener("click", closeMetaModal);
        if (cancelLink) cancelLink.addEventListener("click", closeMetaModal);

        if (linkModal) {
            // Link Meta modal closes only through X or Cancel.
        }

        if (metaForm) {
            metaForm.addEventListener("submit", saveMetaConnection);
        }

        if (guideButton) {
            guideButton.addEventListener("click", function () {
                if (guideModal) guideModal.style.display = "flex";
            });
        }

        if (closeGuide) closeGuide.addEventListener("click", closeMetaGuide);
        if (closeGuideBottom) closeGuideBottom.addEventListener("click", closeMetaGuide);
        if (closeDiagnostics) closeDiagnostics.addEventListener("click", closeMetaDiagnostics);
        if (closeDiagnosticsBottom) closeDiagnosticsBottom.addEventListener("click", closeMetaDiagnostics);
        if (runDiagnostics) runDiagnostics.addEventListener("click", runMetaDiagnostics);

        if (guideModal) {
            guideModal.addEventListener("click", function (event) {
                if (event.target === guideModal) closeMetaGuide();
            });
        }
        if (diagnosticsModal) {
            diagnosticsModal.addEventListener("click", function (event) {
                if (event.target === diagnosticsModal) closeMetaDiagnostics();
            });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupMetaLinking);
    } else {
        setupMetaLinking();
    }
})();


/* ========================================================
   ADMIN SCHEDULER / MPS SETTINGS
   ======================================================== */
(function () {
    const settingsApiBase = "https://app4.vbo.co.in/api/v1";
    const settingsToken = localStorage.getItem("vbonotif_admin_token");

    function setupSchedulerSettingsStyles() {
        if (document.getElementById("vbonotifSchedulerSettingsStyles")) return;
        const style = document.createElement("style");
        style.id = "vbonotifSchedulerSettingsStyles";
        style.textContent = `
            .vbonotif-settings-modal{position:fixed;inset:0;background:rgba(15,23,42,.48);display:none;align-items:center;justify-content:center;z-index:99999;padding:20px}
            .vbonotif-settings-card{width:min(520px,100%);background:#fff;border-radius:14px;box-shadow:0 24px 70px rgba(15,23,42,.22);overflow:hidden}
            .vbonotif-settings-head{padding:20px 22px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;gap:12px}
            .vbonotif-settings-head h2{margin:0;font-size:20px}.vbonotif-settings-head p{margin:5px 0 0;color:#64748b;font-size:13px}
            .vbonotif-settings-close{border:0;background:transparent;font-size:26px;cursor:pointer;color:#64748b}
            .vbonotif-settings-body{padding:22px}.vbonotif-settings-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
            .vbonotif-settings-field label{display:block;font-size:13px;font-weight:600;margin-bottom:7px;color:#334155}
            .vbonotif-settings-field input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:15px}
            .vbonotif-settings-note{margin-top:16px;padding:12px 14px;background:#f8fafc;border-radius:8px;color:#64748b;font-size:13px;line-height:1.5}
            .vbonotif-settings-footer{padding:16px 22px;border-top:1px solid #e5e7eb;display:flex;justify-content:flex-end;gap:10px}
            .vbonotif-settings-button{border:0;border-radius:8px;padding:10px 16px;cursor:pointer;font-weight:600}
            .vbonotif-settings-cancel{background:#e2e8f0;color:#334155}.vbonotif-settings-save{background:#111827;color:#fff}
            @media(max-width:560px){.vbonotif-settings-grid{grid-template-columns:1fr}}
        `;
        document.head.appendChild(style);
    }

    function createSchedulerSettingsModal() {
        if (document.getElementById("vbonotifSchedulerSettingsModal")) return;
        const modal = document.createElement("div");
        modal.id = "vbonotifSchedulerSettingsModal";
        modal.className = "vbonotif-settings-modal";
        modal.innerHTML = `
            <div class="vbonotif-settings-card">
                <div class="vbonotif-settings-head">
                    <div><h2>Scheduler Settings</h2><p>Central sending-rate control for all clients</p></div>
                    <button type="button" class="vbonotif-settings-close" id="vbonotifSettingsClose">×</button>
                </div>
                <div class="vbonotif-settings-body">
                    <div class="vbonotif-settings-grid">
                        <div class="vbonotif-settings-field">
                            <label for="vbonotifMinMps">Minimum MPS</label>
                            <input id="vbonotifMinMps" type="number" min="0.1" step="0.1" value="5">
                        </div>
                        <div class="vbonotif-settings-field">
                            <label for="vbonotifMaxMps">Maximum MPS</label>
                            <input id="vbonotifMaxMps" type="number" min="0.1" step="0.1" value="20">
                        </div>
                    </div>
                    <div class="vbonotif-settings-note">
                        MPS = messages per second. This is one central limit for the complete VBO Connect server. There is no client-wise MPS setting.
                    </div>
                </div>
                <div class="vbonotif-settings-footer">
                    <button type="button" class="vbonotif-settings-button vbonotif-settings-cancel" id="vbonotifSettingsCancel">Cancel</button>
                    <button type="button" class="vbonotif-settings-button vbonotif-settings-save" id="vbonotifSettingsSave">Save Settings</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
        document.getElementById("vbonotifSettingsClose").addEventListener("click", closeSchedulerSettings);
        document.getElementById("vbonotifSettingsCancel").addEventListener("click", closeSchedulerSettings);
        document.getElementById("vbonotifSettingsSave").addEventListener("click", saveSchedulerSettings);
        modal.addEventListener("click", function (event) {
            if (event.target === modal) closeSchedulerSettings();
        });
    }

    async function openSchedulerSettings() {
        setupSchedulerSettingsStyles();
        createSchedulerSettingsModal();
        const modal = document.getElementById("vbonotifSchedulerSettingsModal");
        modal.style.display = "flex";

        try {
            const response = await fetch(
                settingsApiBase + "/whatsapp/admin/settings/scheduler",
                { headers: { "Authorization": "Bearer " + settingsToken } }
            );
            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }
            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Could not load scheduler settings");
            }

            document.getElementById("vbonotifMinMps").value = Number(data.min_mps);
            document.getElementById("vbonotifMaxMps").value = Number(data.max_mps);
        } catch (error) {
            closeSchedulerSettings();
            alert(error.message);
        }
    }

    function closeSchedulerSettings() {
        const modal = document.getElementById("vbonotifSchedulerSettingsModal");
        if (modal) modal.style.display = "none";
    }

    async function saveSchedulerSettings() {
        const minMps = Number(document.getElementById("vbonotifMinMps").value);
        const maxMps = Number(document.getElementById("vbonotifMaxMps").value);
        const button = document.getElementById("vbonotifSettingsSave");

        if (!Number.isFinite(minMps) || minMps <= 0) {
            alert("Minimum MPS must be greater than zero."); return;
        }
        if (!Number.isFinite(maxMps) || maxMps <= 0) {
            alert("Maximum MPS must be greater than zero."); return;
        }
        if (maxMps < minMps) {
            alert("Maximum MPS cannot be lower than Minimum MPS."); return;
        }

        if (button) { button.disabled = true; button.textContent = "Saving..."; }

        try {
            const response = await fetch(
                settingsApiBase + "/whatsapp/admin/settings/scheduler",
                {
                    method: "PUT",
                    headers: {
                        "Authorization": "Bearer " + settingsToken,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ min_mps: minMps, max_mps: maxMps })
                }
            );
            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }
            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Scheduler settings save failed");
            }

            alert(
                "Scheduler settings saved successfully.\n\n" +
                "Minimum MPS: " + Number(data.min_mps) + "\n" +
                "Maximum MPS: " + Number(data.max_mps)
            );
            closeSchedulerSettings();
        } catch (error) {
            alert(error.message);
        } finally {
            if (button) { button.disabled = false; button.textContent = "Save Settings"; }
        }
    }

    function setupSchedulerSettings() {
        setupSchedulerSettingsStyles();
        document.addEventListener("click", function (event) {
            const navItem = event.target.closest(".nav-item");
            if (!navItem) return;
            const text = navItem.textContent.trim().replace(/\s+/g, " ");
            if (!text.includes("Settings")) return;
            event.preventDefault();
            openSchedulerSettings();
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupSchedulerSettings);
    } else {
        setupSchedulerSettings();
    }
})();


/* ========================================================
   ADMIN SCHEDULE MANAGEMENT
   ======================================================== */

(function () {
    const adminScheduleApiBase = "https://app4.vbo.co.in/api/v1";
    let adminSchedules = [];
    let adminScheduleTab = "upcoming";

    function adminScheduleToken() {
        return localStorage.getItem("vbonotif_admin_token") || "";
    }

    function adminScheduleEscape(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function adminScheduleIsHistory(item) {
        return ["completed", "partial", "failed", "cancelled"].includes(
            String(item.status || "").toLowerCase()
        );
    }

    function adminScheduleFormatDate(value) {
        if (!value) return "—";
        return window.VBOTime ? window.VBOTime.dateTimeFull(value) : String(value);
    }

    function adminScheduleStatusLabel(status) {
        const value = String(status || "").toLowerCase();
        return value ? value.charAt(0).toUpperCase() + value.slice(1) : "Unknown";
    }

    function createAdminScheduleSection() {
        if (document.getElementById("adminSchedules")) return;

        const rechargeSection = document.getElementById("rechargeRequests");
        if (!rechargeSection || !rechargeSection.parentNode) return;

        const section = document.createElement("section");
        section.className = "panel";
        section.id = "adminSchedules";
        section.style.marginBottom = "24px";
        section.innerHTML = `
            <div class="panel-header">
                <div>
                    <h2>Schedules</h2>
                    <p>All client schedules — upcoming and execution history.</p>
                </div>
                <button type="button" class="refresh-button" id="adminScheduleRefresh">↻ Refresh</button>
            </div>

            <div style="display:flex;gap:8px;margin-bottom:16px;">
                <button type="button" class="refresh-button admin-schedule-tab active" data-tab="upcoming">Upcoming</button>
                <button type="button" class="refresh-button admin-schedule-tab" data-tab="history">History</button>
            </div>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Client</th>
                            <th>Date / Slot</th>
                            <th>Message / Template</th>
                            <th>Recipients</th>
                            <th>Status</th>
                            <th>Result</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody id="adminScheduleTableBody">
                        <tr><td colspan="7" class="empty-state">Loading schedules...</td></tr>
                    </tbody>
                </table>
            </div>
        `;

        rechargeSection.parentNode.insertBefore(section, rechargeSection);

        document.querySelectorAll(".admin-schedule-tab").forEach(function (button) {
            button.addEventListener("click", function () {
                adminScheduleTab = button.dataset.tab || "upcoming";
                document.querySelectorAll(".admin-schedule-tab").forEach(function (item) {
                    item.classList.toggle("active", item === button);
                });
                renderAdminSchedules();
            });
        });

        document.getElementById("adminScheduleRefresh")?.addEventListener("click", loadAdminSchedules);
    }

    function renderAdminSchedules() {
        const tbody = document.getElementById("adminScheduleTableBody");
        if (!tbody) return;

        const visible = adminSchedules.filter(function (item) {
            return adminScheduleTab === "history"
                ? adminScheduleIsHistory(item)
                : !adminScheduleIsHistory(item);
        });

        if (!visible.length) {
            tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No ${adminScheduleTab} schedules found.</td></tr>`;
            return;
        }

        tbody.innerHTML = visible.map(function (item) {
            const history = adminScheduleIsHistory(item);
            const pending = String(item.status || "").toLowerCase() === "pending";
            const message = item.message_type === "template"
                ? `Template #${item.template_id || "—"}`
                : (item.message_text || "—");
            const result = `${Number(item.sent_count || 0)} sent / ${Number(item.failed_count || 0)} failed`;
            const action = history
                ? `<span style="color:#9ca3af;">Read only</span>`
                : pending
                    ? `<button type="button" class="refresh-button" style="margin-right:6px;" data-schedule-action="edit" data-client="${adminScheduleEscape(item.client_name)}" data-id="${item.id}">Edit</button><button type="button" class="refresh-button" data-schedule-action="delete" data-client="${adminScheduleEscape(item.client_name)}" data-id="${item.id}">Delete</button>`
                    : `<span style="color:#9ca3af;">Running</span>`;

            return `
                <tr>
                    <td><strong>${adminScheduleEscape(item.client_name)}</strong></td>
                    <td>${adminScheduleEscape(adminScheduleFormatDate(item.scheduled_at))}</td>
                    <td style="max-width:320px;white-space:normal;">${adminScheduleEscape(message)}</td>
                    <td>${Number(item.total_recipients || 0)}</td>
                    <td>${adminScheduleEscape(adminScheduleStatusLabel(item.status))}</td>
                    <td>${adminScheduleEscape(result)}</td>
                    <td style="white-space:nowrap;">${action}</td>
                </tr>
            `;
        }).join("");
    }

    async function loadAdminSchedules() {
        createAdminScheduleSection();
        const tbody = document.getElementById("adminScheduleTableBody");
        if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Loading schedules...</td></tr>`;

        const token = adminScheduleToken();
        if (!token) {
            window.location.href = "admin-login.html";
            return;
        }

        try {
            const response = await fetch(
                adminScheduleApiBase + "/whatsapp/admin/schedules",
                { headers: { "Authorization": "Bearer " + token } }
            );
            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("vbonotif_admin_token");
                localStorage.removeItem("vbonotif_admin_user");
                window.location.href = "admin-login.html";
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(data.detail || "Unable to load schedules.");
            }

            adminSchedules = data.schedules || [];
            renderAdminSchedules();
        } catch (error) {
            console.error("ADMIN SCHEDULE LOAD ERROR:", error);
            if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="empty-state">${adminScheduleEscape(error.message || "Unable to load schedules.")}</td></tr>`;
        }
    }

    function adminScheduleOpenEdit(item) {
        let modal = document.getElementById("adminScheduleEditModal");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "adminScheduleEditModal";
            modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:15000;align-items:center;justify-content:center;padding:20px;";
            modal.innerHTML = `
                <div style="background:#fff;width:min(620px,100%);border-radius:14px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.25);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
                        <div><h2 style="margin:0;">Edit Schedule</h2><p id="adminScheduleEditSubtitle" style="margin:5px 0 0;color:#6b7280;"></p></div>
                        <button type="button" id="adminScheduleEditClose" style="border:0;background:none;font-size:28px;cursor:pointer;">×</button>
                    </div>
                    <input type="hidden" id="adminScheduleEditClient">
                    <input type="hidden" id="adminScheduleEditId">
                    <label style="display:block;margin-bottom:14px;">Date
                        <input type="date" id="adminScheduleEditDate" style="width:100%;box-sizing:border-box;padding:10px;margin-top:5px;">
                    </label>
                    <label style="display:block;margin-bottom:14px;">2-hour Slot
                        <select id="adminScheduleEditSlot" style="width:100%;box-sizing:border-box;padding:10px;margin-top:5px;"></select>
                    </label>
                    <label style="display:block;margin-bottom:14px;">Message
                        <textarea id="adminScheduleEditMessage" rows="5" style="width:100%;box-sizing:border-box;padding:10px;margin-top:5px;"></textarea>
                    </label>
                    <div id="adminScheduleEditTemplateNote" style="display:none;margin-bottom:14px;padding:10px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;color:#6b7280;">Template schedule: message text is not editable here; only the date/slot will change.</div>
                    <div style="display:flex;justify-content:flex-end;gap:10px;">
                        <button type="button" id="adminScheduleEditCancel" class="refresh-button">Cancel</button>
                        <button type="button" id="adminScheduleEditSave" class="refresh-button">Save Changes</button>
                    </div>
                </div>`;
            document.body.appendChild(modal);
            document.getElementById("adminScheduleEditClose").onclick = adminScheduleCloseEdit;
            document.getElementById("adminScheduleEditCancel").onclick = adminScheduleCloseEdit;
            document.getElementById("adminScheduleEditSave").onclick = adminScheduleSaveEdit;
        }

        document.getElementById("adminScheduleEditClient").value = item.client_name;
        document.getElementById("adminScheduleEditId").value = item.id;
        document.getElementById("adminScheduleEditSubtitle").textContent = "Client: " + item.client_name;

        const raw = String(item.scheduled_at || "");
        const datePart = raw.slice(0, 10);
        const timePart = raw.slice(11, 16);
        document.getElementById("adminScheduleEditDate").value = datePart;

        const slotSelect = document.getElementById("adminScheduleEditSlot");
        slotSelect.innerHTML = "";
        for (let hour = 0; hour < 24; hour += 2) {
            const start = String(hour).padStart(2, "0") + ":00";
            const end = String((hour + 2) % 24).padStart(2, "0") + ":00";
            const option = document.createElement("option");
            option.value = start;
            option.textContent = start + " – " + end;
            option.selected = start === timePart;
            slotSelect.appendChild(option);
        }

        const isTemplate = item.message_type === "template";
        const messageInput = document.getElementById("adminScheduleEditMessage");
        messageInput.value = item.message_text || "";
        messageInput.disabled = isTemplate;
        document.getElementById("adminScheduleEditTemplateNote").style.display = isTemplate ? "block" : "none";

        modal.style.display = "flex";
    }

    function adminScheduleCloseEdit() {
        const modal = document.getElementById("adminScheduleEditModal");
        if (modal) modal.style.display = "none";
    }

    async function adminScheduleSaveEdit() {
        const client = document.getElementById("adminScheduleEditClient").value;
        const id = document.getElementById("adminScheduleEditId").value;
        const date = document.getElementById("adminScheduleEditDate").value;
        const slot = document.getElementById("adminScheduleEditSlot").value;
        const messageInput = document.getElementById("adminScheduleEditMessage");
        const item = adminSchedules.find(x => String(x.id) === String(id) && String(x.client_name) === String(client));
        const saveButton = document.getElementById("adminScheduleEditSave");

        if (!date || !slot) {
            alert("Please select date and slot.");
            return;
        }

        saveButton.disabled = true;
        try {
            const response = await fetch(
                adminScheduleApiBase + "/whatsapp/admin/schedules/" + encodeURIComponent(client) + "/" + encodeURIComponent(id),
                {
                    method: "PUT",
                    headers: {
                        "Authorization": "Bearer " + adminScheduleToken(),
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        scheduled_at: date + "T" + slot,
                        message: item?.message_type === "template" ? null : messageInput.value.trim()
                    })
                }
            );
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(data.detail || "Schedule update failed.");
            adminScheduleCloseEdit();
            await loadAdminSchedules();
        } catch (error) {
            alert(error.message || "Schedule update failed.");
        } finally {
            saveButton.disabled = false;
        }
    }

    async function adminScheduleDelete(client, id) {
        if (!await window.VBOUI.confirm("Delete this upcoming schedule?\n\nClient: " + client)) return;

        try {
            const response = await fetch(
                adminScheduleApiBase + "/whatsapp/admin/schedules/" + encodeURIComponent(client) + "/" + encodeURIComponent(id),
                {
                    method: "DELETE",
                    headers: { "Authorization": "Bearer " + adminScheduleToken() }
                }
            );
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(data.detail || "Schedule deletion failed.");
            await loadAdminSchedules();
        } catch (error) {
            alert(error.message || "Schedule deletion failed.");
        }
    }

    function setupAdminScheduleEvents() {
        createAdminScheduleSection();
        const section = document.getElementById("adminSchedules");
        if (!section || section.dataset.bound === "1") return;
        section.dataset.bound = "1";

        section.addEventListener("click", function (event) {
            const button = event.target.closest("[data-schedule-action]");
            if (!button) return;

            const client = button.dataset.client;
            const id = button.dataset.id;
            const item = adminSchedules.find(x => String(x.id) === String(id) && String(x.client_name) === String(client));
            if (!item) return;

            if (button.dataset.scheduleAction === "edit") adminScheduleOpenEdit(item);
            if (button.dataset.scheduleAction === "delete") adminScheduleDelete(client, id);
        });
    }

    function initAdminScheduleManagement() {
        setupAdminScheduleEvents();
        loadAdminSchedules();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initAdminScheduleManagement);
    } else {
        initAdminScheduleManagement();
    }
})();

// --- Restrict past dates in bot expiry inputs ---
(function setMinDates() {
    const now = new Date();
    const tzOffset = now.getTimezoneOffset() * 60000;
    const localISOTime = (new Date(now - tzOffset)).toISOString().slice(0, 16);
    
    const updateMins = () => {
        const inputs = [
            document.getElementById("editBotExpiresAt"),
            document.getElementById("editDynamicBotExpiresAt"),
            document.querySelector('input[name="bot_expires_at"]'),
            document.querySelector('input[name="dynamic_bot_expires_at"]')
        ];
        inputs.forEach(input => {
            if (input) input.min = localISOTime;
        });
    };
    
    // Run immediately
    updateMins();
    // Also run when modals open just to be safe
    document.querySelectorAll("button").forEach(btn => {
        if (btn.textContent.includes("Edit") || btn.textContent.includes("New Client")) {
            btn.addEventListener("click", updateMins);
        }
    });
})();

// --- Strict Past Time Validation ---
document.addEventListener("focusin", function(e) {
    if (e.target && e.target.type === "datetime-local") {
        const now = new Date();
        const tzOffset = now.getTimezoneOffset() * 60000;
        const localISOTime = (new Date(now - tzOffset)).toISOString().slice(0, 16);
        e.target.min = localISOTime;
    }
});

document.addEventListener("change", function(e) {
    if (e.target && e.target.type === "datetime-local" && e.target.value) {
        const selected = new Date(e.target.value).getTime();
        const now = new Date().getTime();
        // Allow a 1-minute buffer just in case of clock drift
        if (selected < (now - 60000)) {
            alert("Expiry date and time cannot be in the past. Please select a future time.");
            e.target.value = "";
        }
    }
});
