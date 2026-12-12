(function () {
    "use strict";

    const token = localStorage.getItem("vbonotif_token");
    const API_BASE = "https://app4.vbo.co.in/api/v1";
    const endpoint = API_BASE + "/whatsapp/reports/messages";
    const pushReportEndpoint = API_BASE + "/whatsapp/push/usage-summary";

    if (!token) {
        window.location.href = "index.html";
        return;
    }

    const $ = (id) => document.getElementById(id);
    let currentRows = [];
    let currentPage = 1;
    let currentPagination = {page: 1, page_size: 50, total_records: 0, total_pages: 1};
    let detailRow = null;

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
            return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[ch];
        });
    }

    function money(value) {
        return value === null || value === undefined || value === ""
            ? "—" : Number(value).toFixed(2);
    }

    function labelize(value) {
        return String(value || "Unknown").replace(/_/g, " ").replace(/\b\w/g, ch => ch.toUpperCase());
    }

    function pushDate(value) {
        const timestamp = Number(value || 0);
        if (!timestamp) return "—";
        return new Date(timestamp * 1000).toLocaleString("en-IN", {
            day: "2-digit", month: "short", year: "numeric",
            hour: "2-digit", minute: "2-digit"
        });
    }

    function renderPushEmpty(targetId, message) {
        $(targetId).innerHTML = `<tr><td colspan="6" class="table-message">${escapeHtml(message)}</td></tr>`;
    }

    function renderPushNotifications(rows) {
        if (!rows.length) {
            renderPushEmpty("pushNotificationRows", "No push notifications recorded yet.");
            return;
        }
        $("pushNotificationRows").innerHTML = rows.map(row => {
            const accepted = Number(row.accepted_devices || 0);
            const failed = Number(row.failed_devices || 0);
            const uncertain = Number(row.ambiguous_devices || 0);
            const billing = row.free_unit ? "Free quota" : (Number(row.charged_inr || 0) > 0 ? "Wallet charged" : labelize(row.billing_mode));
            return `<tr>
                <td>${escapeHtml(pushDate(row.created_at))}</td>
                <td class="push-message-cell"><strong>${escapeHtml(row.title || "Notification")}</strong><small>${escapeHtml(row.message || "")}</small></td>
                <td><span class="status-chip ${statusClass(row.status)}">${escapeHtml(labelize(row.status))}</span></td>
                <td><span class="push-count accepted">${accepted} accepted</span>${failed ? `<span class="push-count failed">${failed} failed</span>` : ""}${uncertain ? `<span class="push-count uncertain">${uncertain} uncertain</span>` : ""}</td>
                <td>${escapeHtml(billing)}</td>
                <td>₹${money(row.charged_inr || 0)}</td>
            </tr>`;
        }).join("");
    }

    function renderPushDevices(rows) {
        if (!rows.length) {
            renderPushEmpty("pushDeviceRows", "No registered push devices found.");
            return;
        }
        $("pushDeviceRows").innerHTML = rows.map(row => `<tr>
            <td class="push-message-cell"><strong>${escapeHtml(row.label || "Browser device")}</strong><small>ID ${escapeHtml(row.device_id || "—")} · User ${escapeHtml(row.subject || "—")}</small></td>
            <td><span class="status-chip ${row.enabled ? "success" : "muted"}">${row.enabled ? "Active" : "Disabled"}</span></td>
            <td>${Number(row.accepted || 0)}</td>
            <td>${Number(row.failed || 0)}</td>
            <td>${Number(row.ambiguous || 0)}</td>
            <td>${escapeHtml(pushDate(row.last_activity_at))}</td>
        </tr>`).join("");
    }

    async function loadPushReports() {
        const button = $("refreshPushReports");
        button.disabled = true;
        $("pushReportNotice").classList.remove("error");
        $("pushReportNotice").textContent = "Loading push delivery report...";
        try {
            const response = await fetch(pushReportEndpoint, {
                headers: {"Authorization": "Bearer " + token}
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || "Unable to load push reports.");
            $("pushQuotaReport").textContent = `${Number(data.quota_used || 0).toLocaleString("en-IN")} / ${Number(data.quota_total || 0).toLocaleString("en-IN")}`;
            $("pushRateReport").textContent = `₹${money(data.rate_inr || 0)} after quota`;
            $("pushLogicalReport").textContent = Number(data.logical_sends || 0).toLocaleString("en-IN");
            $("pushDevicesReport").textContent = Number(data.active_devices || 0).toLocaleString("en-IN");
            $("pushChargeReport").textContent = `₹${money(data.charged_inr || 0)}`;
            renderPushNotifications(Array.isArray(data.notifications) ? data.notifications : []);
            renderPushDevices(Array.isArray(data.devices) ? data.devices : []);
            $("pushReportNotice").textContent = data.billing_mode === "enforced"
                ? "Free quota is used first; paid notifications are deducted from the shared wallet."
                : `Push billing mode: ${labelize(data.billing_mode)}.`;
        } catch (error) {
            renderPushEmpty("pushNotificationRows", "Push report unavailable.");
            renderPushEmpty("pushDeviceRows", "Push report unavailable.");
            $("pushReportNotice").textContent = error.message || "Unable to load push reports.";
            $("pushReportNotice").classList.add("error");
        } finally {
            button.disabled = false;
        }
    }

    function currentFilters(includePagination) {
        const params = new URLSearchParams();
        const mapping = {
            scope: "reportScope",
            start_date: "startDate",
            end_date: "endDate",
            status: "deliveryStatus",
            billing_status: "billingStatus",
            message_type: "messageType",
            search: "reportSearch"
        };
        Object.keys(mapping).forEach(function (key) {
            const value = $(mapping[key]).value.trim();
            if (value) params.set(key, value);
        });
        if (includePagination) {
            params.set("page", String(currentPage));
            params.set("page_size", $("pageSize").value);
        }
        return params;
    }

    function showNotice(message, isError) {
        const notice = $("reportNotice");
        notice.textContent = message;
        notice.className = "report-notice" + (isError ? " error" : "");
    }

    function updateScopeUi() {
        const received = $("reportScope").value === "received";
        $("billingStatus").disabled = received;
        if (received) $("billingStatus").value = "";
        $("totalRecordsLabel").textContent = received ? "Received messages" : "Financial records";
        $("reportDetailsTitle").textContent = received
            ? "Received message details"
            : "Sent message & billing details";
        document.body.classList.toggle("received-report", received);
    }

    function renderSummary(summary) {
        const deleted = Number(summary.deleted_record_count || 0);
        const verify = Number(summary.unrecorded_count || 0);
        $("totalMessages").textContent = Number(summary.total_records ?? summary.total_messages ?? 0).toLocaleString("en-IN");
        $("totalCharges").textContent = "₹" + money(summary.total_charges);
        $("totalRefunds").textContent = "₹" + money(summary.total_refunds);
        $("netSpending").textContent = "₹" + money(summary.net_spending);
        $("unrecordedCount").textContent = `${verify} / ${deleted}`;
        $("auditHint").textContent = "Verify / deleted records retained";
    }

    function statusClass(value) {
        const key = String(value || "unknown").toLowerCase();
        if (["read", "delivered", "charged", "received", "accepted"].includes(key)) return "success";
        if (["failed", "rejected", "refunded", "definite failure"].includes(key)) return "danger";
        if (["pending", "pending charge", "sent", "unrecorded / verify"].includes(key)) return "warning";
        if (key === "record deleted") return "muted";
        return "neutral";
    }

    function renderRows(rows) {
        const tbody = $("reportRows");
        tbody.replaceChildren();

        if (!rows.length) {
            const tr = document.createElement("tr");
            const td = document.createElement("td");
            td.colSpan = 10;
            td.className = "table-message";
            td.textContent = "No records match these filters.";
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        rows.forEach(function (row, rowIndex) {
            const tr = document.createElement("tr");
            tr.className = Number(row.record_deleted || 0) === 1 ? "deleted-report-row" : "";
            const recipient = row.recipient || "Deleted contact";
            const contactName = row.contact_name || "";
            const previewBase = row.message_preview || row.message_text || "No message text";
            const preview = previewBase + (String(row.message_text || "").replace(/\s+/g, " ").length > 40 ? "…" : "");
            const errorText = [row.error_code, row.error_title].filter(Boolean).join(" — ");

            tr.innerHTML = `
                <td class="date-cell">${escapeHtml(row.created_at || "—")}</td>
                <td class="recipient-cell">
                    <strong>${escapeHtml(contactName || recipient)}</strong>
                    ${contactName && recipient ? `<small>${escapeHtml(recipient)}</small>` : ""}
                </td>
                <td><span class="type-chip">${escapeHtml(labelize(row.message_type))}</span></td>
                <td><span class="status-chip ${statusClass(row.delivery_status)}">${escapeHtml(labelize(row.delivery_status))}</span></td>
                <td><span class="status-chip ${statusClass(row.billing_label)}">${escapeHtml(row.billing_label || "—")}</span></td>
                <td class="money-cell">${escapeHtml(money(row.charge_amount_report))}</td>
                <td class="money-cell">${escapeHtml(money(row.refunded_amount_report))}</td>
                <td class="money-cell">${escapeHtml(money(row.net_amount))}</td>
                <td class="error-cell" title="${escapeHtml([row.error_code, row.error_title, row.error_message].filter(Boolean).join(" — "))}">${escapeHtml(errorText || "—")}</td>
                <td class="message-cell">
                    <button type="button" class="message-preview-button" data-report-row="${rowIndex}"
                        title="${escapeHtml(row.message_text || "No message text")}">${escapeHtml(preview)}</button>
                </td>`;
            tbody.appendChild(tr);
        });

        tbody.querySelectorAll(".message-preview-button").forEach(button => {
            button.addEventListener("click", () => openDetails(currentRows[Number(button.dataset.reportRow)]));
        });
    }

    function renderPagination(pagination) {
        currentPagination = pagination || currentPagination;
        const total = Number(currentPagination.total_records || 0);
        const page = Number(currentPagination.page || 1);
        const pageSize = Number(currentPagination.page_size || 50);
        const totalPages = Math.max(1, Number(currentPagination.total_pages || 1));
        const start = total ? ((page - 1) * pageSize) + 1 : 0;
        const end = Math.min(page * pageSize, total);
        $("reportPagination").hidden = total === 0;
        $("pageRange").textContent = `${start.toLocaleString("en-IN")}–${end.toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")}`;
        $("pageLabel").textContent = `Page ${page} of ${totalPages}`;
        $("previousPage").disabled = page <= 1;
        $("nextPage").disabled = page >= totalPages;
        $("resultCount").textContent = `${total.toLocaleString("en-IN")} record${total === 1 ? "" : "s"}`;
    }

    async function loadReports(resetPage) {
        if (resetPage) currentPage = 1;
        $("applyFilters").disabled = true;
        $("exportCsv").disabled = true;
        $("exportXlsx").disabled = true;
        showNotice("Loading report…", false);

        try {
            const response = await fetch(endpoint + "?" + currentFilters(true).toString(), {
                headers: {"Authorization": "Bearer " + token}
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || "Unable to load reports.");

            currentRows = Array.isArray(data.messages) ? data.messages : [];
            renderSummary(data.summary || {});
            renderRows(currentRows);
            renderPagination(data.pagination || {});
            const total = Number(data.summary?.total_records || 0);
            $("exportCsv").disabled = total === 0;
            $("exportXlsx").disabled = total === 0;
            const retained = Number(data.summary?.deleted_record_count || 0);
            showNotice(
                $("reportScope").value === "sent"
                    ? `Financial totals reconciled from billing ledger.${retained ? ` ${retained} deleted-message billing records retained.` : ""}`
                    : "Received message activity loaded successfully.",
                false
            );
        } catch (error) {
            currentRows = [];
            renderSummary({});
            renderRows([]);
            renderPagination({page: 1, page_size: Number($("pageSize").value), total_records: 0, total_pages: 1});
            $("resultCount").textContent = "Report unavailable";
            showNotice(error.message || "Unable to load report.", true);
            console.error("REPORT LOAD ERROR:", error);
        } finally {
            $("applyFilters").disabled = false;
        }
    }

    function openDetails(row) {
        if (!row) return;
        detailRow = row;
        $("reportDetailSubtitle").textContent = `${row.created_at || "Unknown date"} • ${row.recipient || "Deleted contact"}`;
        const fields = [
            ["Record ID", row.message_row_id || "—"],
            ["Contact", row.contact_name || "—"],
            ["Recipient", row.recipient || "Deleted contact"],
            ["Type", labelize(row.message_type)],
            ["Template", row.template_name || "—"],
            ["Delivery", labelize(row.delivery_status)],
            ["Billing", row.billing_label || "—"],
            ["Charge", money(row.charge_amount_report) === "—" ? "—" : "₹" + money(row.charge_amount_report)],
            ["Refund", money(row.refunded_amount_report) === "—" ? "—" : "₹" + money(row.refunded_amount_report)],
            ["Net", money(row.net_amount) === "—" ? "—" : "₹" + money(row.net_amount)],
            ["Source", row.message_source || "—"],
            ["Meta ID", row.meta_message_id || "—"],
            ["Meta error", [row.error_code, row.error_title, row.error_message].filter(Boolean).join(" — ") || "—"]
        ];
        $("reportDetailMeta").innerHTML = fields.map(([label, value]) =>
            `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`
        ).join("");
        $("reportDetailMessage").textContent = row.message_text || "No message text";
        $("reportDetailModal").classList.remove("hidden");
        document.body.classList.add("report-modal-open");
    }

    function closeDetails() {
        detailRow = null;
        $("reportDetailModal").classList.add("hidden");
        document.body.classList.remove("report-modal-open");
    }

    async function copyDetailMessage() {
        if (!detailRow) return;
        const text = detailRow.message_text || "";
        try {
            await navigator.clipboard.writeText(text);
            if (typeof window.vboToast === "function") window.vboToast("Message copied.", "success");
        } catch (_) {
            const textarea = document.createElement("textarea");
            textarea.value = text;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand("copy");
            textarea.remove();
        }
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function exportReport(format) {
        const button = format === "xlsx" ? $("exportXlsx") : $("exportCsv");
        button.disabled = true;
        showNotice(`Preparing ${format.toUpperCase()} export…`, false);
        try {
            const params = currentFilters(false);
            params.set("format", format);
            const response = await fetch(endpoint + "/export?" + params.toString(), {
                headers: {"Authorization": "Bearer " + token}
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.detail || "Export failed.");
            }
            downloadBlob(await response.blob(), `vbo-connect-${$("reportScope").value}-report.${format}`);
            showNotice(`${format.toUpperCase()} file downloaded.`, false);
        } catch (error) {
            showNotice(error.message || "Export failed.", true);
        } finally {
            button.disabled = Number(currentPagination.total_records || 0) === 0;
        }
    }

    $("applyFilters").addEventListener("click", () => loadReports(true));
    $("resetFilters").addEventListener("click", function () {
        ["startDate", "endDate", "deliveryStatus", "billingStatus", "messageType", "reportSearch"]
            .forEach(id => { $(id).value = ""; });
        $("reportScope").value = "sent";
        $("pageSize").value = "50";
        updateScopeUi();
        loadReports(true);
    });
    $("reportScope").addEventListener("change", function () {
        updateScopeUi();
        loadReports(true);
    });
    $("pageSize").addEventListener("change", () => loadReports(true));
    $("reportSearch").addEventListener("keydown", event => {
        if (event.key === "Enter") loadReports(true);
    });
    $("previousPage").addEventListener("click", function () {
        if (currentPage <= 1) return;
        currentPage -= 1;
        loadReports(false);
    });
    $("nextPage").addEventListener("click", function () {
        if (currentPage >= Number(currentPagination.total_pages || 1)) return;
        currentPage += 1;
        loadReports(false);
    });
    $("exportCsv").addEventListener("click", () => exportReport("csv"));
    $("exportXlsx").addEventListener("click", () => exportReport("xlsx"));
    $("closeReportDetail").addEventListener("click", closeDetails);
    $("closeReportDetailFooter").addEventListener("click", closeDetails);
    $("copyReportMessage").addEventListener("click", copyDetailMessage);
    $("refreshPushReports").addEventListener("click", loadPushReports);
    $("reportDetailModal").addEventListener("click", event => {
        if (event.target === event.currentTarget) closeDetails();
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !$("reportDetailModal").classList.contains("hidden")) closeDetails();
    });

    updateScopeUi();
    loadPushReports();
    loadReports(true);
})();
