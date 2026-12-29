const token = localStorage.getItem("vbonotif_token");

if (!token) {
    window.location.href = "index.html";
}

const API_BASE = "https://app4.vbo.co.in/api/v1";

let clientPricing = null;
let groups = [];
let templates = [];
let currentMode = "single";
let groupEditorMode = "create";
let groupEditorId = null;
let groupCsvText = "";
let groupImportRows = [];
let groupImportInvalidRows = [];
let currentGroupMembers = [];
let accountContacts = [];
let selectedExistingContacts = new Map();
let accountContactsLoaded = false;
let selectedGroupMemberIds = new Set();

function showThemeAlert(message, options) {
    if (window.VBOUI && typeof window.VBOUI.alert === "function") {
        return window.VBOUI.alert(message, options || {});
    }
    window.alert(message);
    return Promise.resolve(true);
}

function showThemeConfirm(message, options) {
    if (window.VBOUI && typeof window.VBOUI.confirm === "function") {
        return window.VBOUI.confirm(message, options || {});
    }
    return Promise.resolve(window.confirm(message));
}

function showStatus(message, type) {
    const element = document.getElementById("messageStatus");
    if (!element) return;

    element.textContent = message;
    element.className = "message-status " + type;
}

function normalizeNumber(value) {
    return String(value || "").replace(/[^\d]/g, "");
}

function isValidStoredGroupNumber(value) {
    return /^\d{7,15}$/.test(String(value || "").trim());
}

function getMultipleNumbers() {
    const input = document.getElementById("multipleNumbers");
    if (!input) return [];

    const values = input.value
        .split(/[\n,;]+/)
        .map(normalizeNumber)
        .filter(Boolean);

    return [...new Set(values)];
}

function getSelectedRecipientCount() {
    if (currentMode === "single") {
        const number = normalizeNumber(
            document.getElementById("singleNumber")?.value
        );
        return number ? 1 : 0;
    }

    if (currentMode === "multiple") {
        return getMultipleNumbers().length;
    }

    if (currentMode === "group") {
        const select = document.getElementById("groupSelect");
        const selected = groups.find(
            group => String(group.id) === String(select?.value)
        );

        return Number(selected?.member_count || 0);
    }

    return 0;
}

// Display estimate only; the server still resolves the authoritative charge.
function estimateRatePaise(pricing, template) {
    if (!pricing || typeof pricing !== 'object') return null;
    let keys = ['text_message_24h', 'text_message'];
    if (template) {
        const category = String(template.category || '').trim().toLowerCase();
        if (!['marketing', 'utility', 'authentication'].includes(category)) return null;
        keys = [category === 'marketing' ? 'template_marketing' : 'template_other', 'template_message'];
    }
    for (const key of keys) {
        if (!Object.prototype.hasOwnProperty.call(pricing, key)) continue;
        const value = pricing[key];
        if ((typeof value !== 'number' && typeof value !== 'string') || !/^[-+]?\d+(?:\.\d*)?(?:e[-+]?\d+)?$/i.test(String(value).trim())) return null;
        const amount = Number(value), paise = Math.round(amount * 100);
        return Number.isFinite(amount) && amount >= 0 && Number.isSafeInteger(paise) && Math.abs(amount * 100 - paise) < 1e-7 ? paise : null;
    }
    return null;
}
function updateCharge() {
    const count = getSelectedRecipientCount();
    const selectedId = document.getElementById('templateSelect')?.value || '';
    const template = selectedId ? templates.find(item => String(item.id) === String(selectedId)) : null;
    const rate = selectedId && !template ? null : estimateRatePaise(clientPricing, template);
    const element = document.getElementById('messageCharge');
    if (element) {
        const charge = rate === null ? null : rate * count;
        element.textContent = count === 0 ? '₹0.00' : Number.isSafeInteger(charge) ? '₹' + (charge / 100).toFixed(2) : 'Unavailable';
    }
}

async function loadClientInfo() {
    try {
        const response = await fetch(
            API_BASE + "/auth/me",
            {
                cache: "no-store",
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        if (!response.ok) {
            throw new Error("Unable to load account information.");
        }

        const data = await response.json();

        const clientName =
            data.client_name ||
            data.client?.client_name ||
            localStorage.getItem("vbonotif_client") ||
            "Client";

        document.getElementById("clientName").textContent = clientName;

        const pricing =
            data.pricing ||
            data.client?.pricing ||
            {};

        clientPricing = pricing;

        updateCharge();

    } catch (error) {
        clientPricing = null;
        console.error("CLIENT INFO ERROR:", error);

        const savedClient =
            localStorage.getItem("vbonotif_client");

        if (savedClient) {
            document.getElementById("clientName").textContent =
                savedClient;
        }

        updateCharge();
    }
}

async function loadGroups() {
    const select = document.getElementById("groupSelect");

    if (!select) return;

    try {
        const response = await fetch(
            API_BASE + "/whatsapp/contact-groups?ts=" + Date.now(),
            {
                cache: "no-store",
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        if (!response.ok) {
            throw new Error("Unable to load contact groups.");
        }

        const data = await response.json();

        groups = data.groups || [];

        select.innerHTML =
            '<option value="">Select a contact group...</option>';

        groups.forEach(function(group) {
            const option = document.createElement("option");

            option.value = group.id;

            option.textContent =
                group.group_name +
                " (" +
                Number(group.member_count || 0) +
                " numbers" +
                (Number(group.invalid_member_count || 0)
                    ? ", " + Number(group.invalid_member_count) + " invalid"
                    : "") +
                ")";

            select.appendChild(option);
        });

        if (groups.length === 0) {
            select.innerHTML =
                '<option value="">No contact groups available</option>';
        }

        updateCharge();

    } catch (error) {
        console.error("GROUP LOAD ERROR:", error);

        select.innerHTML =
            '<option value="">Unable to load groups</option>';

        showStatus(
            "Unable to load contact groups.",
            "error"
        );
    }
}

async function loadTemplates() {
    const select = document.getElementById("templateSelect");

    if (!select) return;

    try {
        const response = await fetch(
            API_BASE + "/whatsapp/templates",
            {
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        if (!response.ok) {
            throw new Error("Unable to load templates.");
        }

        const data = await response.json();

        templates = data.templates || [];

        select.innerHTML =
            '<option value="">No template — type message manually</option>';

        templates.forEach(function(template) {
            const option = document.createElement("option");
            const mediaHeader = ["IMAGE", "VIDEO", "DOCUMENT"].includes(
                String(template.header_type || "NONE").toUpperCase()
            );

            option.value = template.id;

            option.textContent =
                (template.template_name || "Template") +
                " — " +
                (template.status || "draft") +
                (mediaHeader ? " — " + String(template.header_type).toUpperCase() + " header" : "");

            select.appendChild(option);
        });

    } catch (error) {
        templates = [];
        console.error("TEMPLATE LOAD ERROR:", error);

        select.innerHTML =
            '<option value="">Templates unavailable</option>';
    } finally { updateCharge(); }
}

function applySelectedTemplate() {
    const select = document.getElementById("templateSelect");
    const input = document.getElementById("messageInput");

    if (!select || !input) return;

    const templateId = select.value;

    if (!templateId) {
        document.getElementById("templateMediaGroup")?.classList.add("hidden");
        const mediaInput = document.getElementById("templateMediaFile");
        if (mediaInput) mediaInput.value = "";
        return;
    }

    const template = templates.find(
        item => String(item.id) === String(templateId)
    );

    if (!template) return;

    const body =
        template.body_text ||
        template.content ||
        "";

    input.value = body;

    const headerType = String(template.header_type || "NONE").toUpperCase();
    const mediaGroup = document.getElementById("templateMediaGroup");
    const mediaInput = document.getElementById("templateMediaFile");
    const mediaLabel = document.getElementById("templateMediaLabel");
    const mediaHeader = ["IMAGE", "VIDEO", "DOCUMENT"].includes(headerType);
    mediaGroup?.classList.toggle("hidden", !mediaHeader);
    if (mediaInput) {
        mediaInput.value = "";
        mediaInput.accept = headerType === "IMAGE" ? "image/*" :
            headerType === "VIDEO" ? "video/*" :
            headerType === "DOCUMENT" ? ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" : "";
    }
    if (mediaLabel && mediaHeader) mediaLabel.textContent = headerType + " template header file";

    input.focus();
}

function setMode(mode) {
    currentMode = mode;

    document.querySelectorAll(".mode-button").forEach(function(button) {
        button.classList.toggle(
            "active",
            button.dataset.mode === mode
        );
    });

    const singleMode = document.getElementById("singleMode");
    const multipleMode = document.getElementById("multipleMode");
    const groupMode = document.getElementById("groupMode");

    if (singleMode) {
        singleMode.classList.toggle(
            "hidden",
            mode !== "single"
        );
    }

    if (multipleMode) {
        multipleMode.classList.toggle(
            "hidden",
            mode !== "multiple"
        );
    }

    if (groupMode) {
        groupMode.classList.toggle(
            "hidden",
            mode !== "group"
        );
    }

    updateCharge();
}

function setupModeButtons() {
    document.querySelectorAll(".mode-button").forEach(function(button) {
        button.addEventListener("click", function() {
            setMode(button.dataset.mode);
        });
    });
}

function setupScheduleFields() {
    const radios = document.querySelectorAll('input[name="sendTiming"]');
    const fields = document.getElementById("scheduleFields");
    const dateInput = document.getElementById("scheduleDate");
    const slotSelect = document.getElementById("scheduleSlot");

    function populateSlots() {
        if (!slotSelect) return;

        const selectedDate = dateInput?.value || "";
        const nowParts = window.VBOTime ? window.VBOTime.parts(new Date()) : null;
        const now = new Date();
        const today = window.VBOTime
            ? window.VBOTime.dateInput(now)
            : now.getFullYear() + "-" +
                String(now.getMonth() + 1).padStart(2, "0") + "-" +
                String(now.getDate()).padStart(2, "0");
        const currentHour = nowParts ? Number(nowParts.hour) : now.getHours();
        const currentSlotHour = Math.floor(currentHour / 2) * 2;

        slotSelect.innerHTML = '<option value="">Select 2-hour slot</option>';

        for (let hour = 0; hour < 24; hour += 2) {
            const endHour = (hour + 2) % 24;
            const start = String(hour).padStart(2, "0") + ":00";
            const end = String(endHour).padStart(2, "0") + ":00";
            const option = document.createElement("option");

            option.value = start;
            option.textContent = start + " – " + end;

            // Current slot and every earlier slot are disabled for today.
            if (selectedDate === today && hour <= currentSlotHour) {
                option.disabled = true;
            }

            slotSelect.appendChild(option);
        }
    }

    if (dateInput) {
        if (!dateInput.value) {
            dateInput.value = window.VBOTime
                ? window.VBOTime.dateInput(new Date())
                : new Date().getFullYear() + "-" + String(new Date().getMonth() + 1).padStart(2, "0") + "-" + String(new Date().getDate()).padStart(2, "0");
        }
        dateInput.addEventListener("change", populateSlots);
    }

    radios.forEach(function(radio) {
        radio.addEventListener("change", function() {
            if (fields) {
                fields.classList.toggle(
                    "hidden",
                    radio.value !== "schedule" || !radio.checked
                );
            }
            if (radio.checked && radio.value === "schedule") {
                populateSlots();
            }
        });
    });

    populateSlots();
}

function canonicalImportHeader(value) {
    return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

const groupImportAliases = {
    phone_number: [
        "phone", "phonenumber", "mobile", "mobilenumber", "number",
        "whatsapp", "whatsappnumber", "whatsappno", "waid", "contact",
        "contactnumber", "contactno", "mobileno"
    ],
    name: ["name", "fullname", "customername", "contactname"],
    email: ["email", "emailid", "mail", "mailid"],
    city: ["city", "location", "town"],
    project_name: ["project", "projectname"]
};

function resolveImportField(header) {
    const canonical = canonicalImportHeader(header);
    return Object.keys(groupImportAliases).find(field =>
        groupImportAliases[field].includes(canonical)
    ) || "";
}

function detectImportDelimiter(text) {
    const firstLine = String(text || "").split(/\r?\n/).find(line => line.trim()) || "";
    const candidates = [",", "\t", ";"];
    let selected = ",";
    let selectedCount = 0;

    candidates.forEach(delimiter => {
        const count = firstLine.split(delimiter).length - 1;
        if (count > selectedCount) {
            selected = delimiter;
            selectedCount = count;
        }
    });

    return selected;
}

function parseDelimitedRows(text) {
    const source = String(text || "").replace(/^\uFEFF/, "");
    if (!source.trim()) return [];

    const delimiter = detectImportDelimiter(source);
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;

    for (let index = 0; index < source.length; index++) {
        const character = source[index];

        if (character === '"') {
            if (quoted && source[index + 1] === '"') {
                cell += '"';
                index++;
            } else {
                quoted = !quoted;
            }
        } else if (character === delimiter && !quoted) {
            row.push(cell.trim());
            cell = "";
        } else if ((character === "\n" || character === "\r") && !quoted) {
            if (character === "\r" && source[index + 1] === "\n") index++;
            row.push(cell.trim());
            if (row.some(value => String(value).trim())) rows.push(row);
            row = [];
            cell = "";
        } else {
            cell += character;
        }
    }

    row.push(cell.trim());
    if (row.some(value => String(value).trim())) rows.push(row);
    return rows;
}

function parseContactImport(text) {
    const rows = parseDelimitedRows(text);
    if (!rows.length) return { valid: [], invalid: [] };

    const firstRowFields = rows[0].map(resolveImportField);
    const hasHeader = firstRowFields.includes("phone_number");
    const headers = hasHeader
        ? rows.shift()
        : ["Phone", "Name", "Email", "City", "Project"];
    const fieldMap = headers.map(resolveImportField);
    let phoneIndex = fieldMap.indexOf("phone_number");

    if (phoneIndex < 0) phoneIndex = 0;

    const valid = [];
    const invalid = [];

    rows.forEach((values, rowIndex) => {
        const rawPhone = values[phoneIndex] || "";
        const phoneNumber = normalizeNumber(rawPhone);

        if (phoneNumber.length < 7 || phoneNumber.length > 15) {
            invalid.push({
                phone_number: rawPhone,
                reason: "Phone must contain 7 to 15 digits",
                row: rowIndex + (hasHeader ? 2 : 1)
            });
            return;
        }

        const contact = {
            phone_number: phoneNumber,
            name: "",
            email: "",
            city: "",
            project_name: "",
            custom_fields: {}
        };

        values.forEach((value, columnIndex) => {
            const trimmedValue = String(value || "").trim();
            if (!trimmedValue || columnIndex === phoneIndex) return;

            const standardField = fieldMap[columnIndex];
            if (standardField && standardField !== "phone_number") {
                contact[standardField] = trimmedValue;
                return;
            }

            if (hasHeader) {
                const customKey = String(headers[columnIndex] || "").trim();
                if (customKey) contact.custom_fields[customKey] = trimmedValue;
            }
        });

        valid.push(contact);
    });

    return { valid, invalid };
}

function mergeImportedContacts(contacts) {
    const byPhone = new Map();

    contacts.forEach(contact => {
        const current = byPhone.get(contact.phone_number);
        if (!current) {
            byPhone.set(contact.phone_number, contact);
            return;
        }

        ["name", "email", "city", "project_name"].forEach(field => {
            if (!current[field] && contact[field]) current[field] = contact[field];
        });
        current.custom_fields = {
            ...(current.custom_fields || {}),
            ...(contact.custom_fields || {})
        };
    });

    return Array.from(byPhone.values());
}

function parseStoredCustomFields(value) {
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
    try {
        const parsed = JSON.parse(String(value || "{}"));
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed
            : {};
    } catch (error) {
        return {};
    }
}

function normalizeAccountContact(contact) {
    const phoneNumber = String(contact.wa_id || contact.phone_number || "").trim();
    if (!isValidStoredGroupNumber(phoneNumber)) return null;
    const groupNames = Array.isArray(contact.group_names)
        ? [...new Set(contact.group_names.map(name => String(name || "").trim()).filter(Boolean))]
        : [];

    return {
        phone_number: phoneNumber,
        name: String(contact.name || contact.profile_name || "").trim(),
        email: String(contact.email || "").trim(),
        city: String(contact.city || "").trim(),
        project_name: String(contact.project_name || "").trim(),
        custom_fields: parseStoredCustomFields(contact.custom_fields_json),
        group_names: groupNames
    };
}

async function loadExistingAccountContacts() {
    const container = document.getElementById("existingContactPickerList");
    if (container) {
        container.innerHTML = '<div class="group-empty-state">Loading account contacts...</div>';
    }

    try {
        const response = await fetch(
            API_BASE + "/whatsapp/inbox/contacts?ts=" + Date.now(),
            {
                cache: "no-store",
                headers: { "Authorization": "Bearer " + token }
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "Unable to load account contacts.");

        accountContacts = (data.contacts || [])
            .map(normalizeAccountContact)
            .filter(Boolean);
        accountContactsLoaded = true;
        renderExistingContactPicker(
            document.getElementById("existingContactSearch")?.value || ""
        );
    } catch (error) {
        accountContacts = [];
        accountContactsLoaded = false;
        if (container) {
            container.innerHTML = '<div class="group-empty-state">Unable to load account contacts.</div>';
        }
        updateExistingContactControls([]);
    }
}

function getFilteredAccountContacts(filterText) {
    const query = String(filterText || "").trim().toLowerCase();
    return accountContacts.filter(contact =>
        [
            contact.phone_number,
            contact.name,
            contact.email,
            contact.city,
            contact.project_name,
            ...(contact.group_names || [])
        ].join(" ").toLowerCase().includes(query)
    );
}

function getSavedGroupPhones() {
    return new Set(
        currentGroupMembers
            .map(member => String(member.phone_number || "").trim())
            .filter(isValidStoredGroupNumber)
    );
}

function getAvailableAccountContacts(filterText) {
    const savedPhones = getSavedGroupPhones();
    return getFilteredAccountContacts(filterText).filter(
        contact => !savedPhones.has(contact.phone_number)
    );
}

function updateExistingContactControls(filteredContacts) {
    const count = document.getElementById("selectedExistingContactsCount");
    const selectAllButton = document.getElementById("selectAllExistingContactsButton");
    const clearButton = document.getElementById("clearExistingContactsButton");
    const savedPhones = getSavedGroupPhones();
    const selectable = (filteredContacts || []).filter(
        contact => !savedPhones.has(contact.phone_number)
    );
    const allSelected = selectable.length > 0 && selectable.every(
        contact => selectedExistingContacts.has(contact.phone_number)
    );

    if (count) count.textContent = selectedExistingContacts.size + " selected";
    if (selectAllButton) {
        selectAllButton.disabled = !accountContactsLoaded || !selectable.length || allSelected;
    }
    if (clearButton) clearButton.disabled = selectedExistingContacts.size === 0;
}

function renderExistingContactPicker(filterText) {
    const container = document.getElementById("existingContactPickerList");
    if (!container) return;

    const filtered = getAvailableAccountContacts(filterText);
    updateExistingContactControls(filtered);

    if (!filtered.length) {
        const hasSearch = String(filterText || "").trim().length > 0;
        const message = hasSearch
            ? "No available contacts match your search."
            : accountContacts.length
                ? "All account contacts are already in this group."
                : "No account contacts are available.";
        container.innerHTML = '<div class="group-empty-state">' + message + '</div>';
        return;
    }

    container.innerHTML = filtered.map(contact => {
        const phone = contact.phone_number;
        const checked = selectedExistingContacts.has(phone);
        const secondary = [contact.city, contact.project_name].filter(Boolean).join(" · ");
        const groupLabel = contact.group_names.length
            ? contact.group_names.join(", ")
            : "No group";
        return `
            <label class="existing-contact-option">
                <input type="checkbox" data-existing-phone="${escapeHtml(phone)}"
                    ${checked ? "checked" : ""}>
                <span class="existing-contact-option-main">
                    <strong>${escapeHtml(contact.name || "Unnamed contact")}</strong>
                    <small>${escapeHtml(phone)}${secondary ? " · " + escapeHtml(secondary) : ""}</small>
                </span>
                <span class="existing-contact-option-status${contact.group_names.length ? " has-groups" : ""}"
                    title="${escapeHtml(groupLabel)}">${escapeHtml(groupLabel)}</span>
            </label>
        `;
    }).join("");

    container.querySelectorAll("input[data-existing-phone]").forEach(checkbox => {
        checkbox.addEventListener("change", function() {
            const phone = this.dataset.existingPhone;
            const contact = accountContacts.find(item => item.phone_number === phone);
            if (!contact) return;
            if (this.checked) selectedExistingContacts.set(phone, contact);
            else selectedExistingContacts.delete(phone);
            updateExistingContactControls(filtered);
        });
    });
}

function selectAllExistingContacts() {
    const filterText = document.getElementById("existingContactSearch")?.value || "";
    getAvailableAccountContacts(filterText).forEach(contact => {
        selectedExistingContacts.set(contact.phone_number, contact);
    });
    renderExistingContactPicker(filterText);
}

function clearExistingContacts() {
    selectedExistingContacts.clear();
    renderExistingContactPicker(
        document.getElementById("existingContactSearch")?.value || ""
    );
}

function csvCell(value) {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

function downloadCsv(filename, headers, rows) {
    const content = "\uFEFF" + [
        headers.map(csvCell).join(","),
        ...rows.map(row => row.map(csvCell).join(","))
    ].join("\r\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function downloadCsvTemplate() {
    downloadCsv(
        "vbo-connect-contact-group-format.csv",
        ["Phone", "Name", "Email", "City", "Project Name", "Customer ID", "Other Info"],
        [["919876543210", "Amit Kumar", "amit@example.com", "Delhi", "Project Alpha", "C-1001", "Gold plan"]]
    );
}

function downloadCurrentGroupCsv() {
    const contacts = currentGroupMembers.filter(member =>
        isValidStoredGroupNumber(member.phone_number)
    );
    if (!contacts.length) {
        showThemeAlert("This group has no valid contacts to download.", {
            title: "Nothing to download",
            type: "info"
        });
        return;
    }

    const customKeys = Array.from(new Set(
        contacts.flatMap(member => Object.keys(member.custom_fields || {}))
    ));
    const headers = ["Phone", "Name", "Email", "City", "Project Name", ...customKeys];
    const rows = contacts.map(member => [
        member.phone_number,
        member.name || "",
        member.email || "",
        member.city || "",
        member.project_name || "",
        ...customKeys.map(key => member.custom_fields?.[key] ?? "")
    ]);
    const groupName = document.getElementById("groupEditorName")?.value || "contact-group";
    const safeName = groupName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "contact-group";
    downloadCsv(safeName + "-contacts.csv", headers, rows);
}

function renderGroupImportPreview() {
    const preview = document.getElementById("groupImportPreview");
    const summary = document.getElementById("groupImportSummary");
    const body = document.getElementById("groupImportPreviewBody");
    if (!preview || !summary || !body) return;

    preview.classList.remove("hidden");
    summary.className = "group-import-summary" +
        (groupImportInvalidRows.length ? " has-errors" : "");
    summary.textContent =
        groupImportRows.length + " valid unique contact(s) ready" +
        (groupImportInvalidRows.length
            ? "; " + groupImportInvalidRows.length + " invalid row(s) skipped."
            : ".");

    const validRows = groupImportRows.slice(0, 100).map(contact => {
        const extra = Object.entries(contact.custom_fields || {})
            .map(([key, value]) => key + ": " + value)
            .join("; ");
        return `
            <tr>
                <td>${escapeHtml(contact.phone_number)}</td>
                <td>${escapeHtml(contact.name || "-")}</td>
                <td>${escapeHtml(contact.email || "-")}</td>
                <td>${escapeHtml(contact.city || "-")}</td>
                <td>${escapeHtml(contact.project_name || "-")}</td>
                <td title="${escapeHtml(extra)}">${escapeHtml(extra || "-")}</td>
            </tr>
        `;
    });

    const invalidRows = groupImportInvalidRows.slice(0, 25).map(item => `
        <tr class="group-preview-invalid">
            <td>${escapeHtml(item.phone_number || "-")}</td>
            <td colspan="5">Row ${escapeHtml(item.row)}: ${escapeHtml(item.reason)}</td>
        </tr>
    `);

    body.innerHTML = [...validRows, ...invalidRows].join("") ||
        '<tr><td colspan="6">No contacts found in the supplied data.</td></tr>';
}

function prepareGroupImport() {
    const manualText = document.getElementById("groupManualContacts")?.value || "";
    const csvResult = parseContactImport(groupCsvText);
    const manualResult = parseContactImport(manualText);

    groupImportRows = mergeImportedContacts([
        ...selectedExistingContacts.values(),
        ...csvResult.valid,
        ...manualResult.valid
    ]);
    groupImportInvalidRows = [
        ...csvResult.invalid,
        ...manualResult.invalid
    ];

    renderGroupImportPreview();
    return groupImportRows;
}

function resetGroupImport() {
    groupCsvText = "";
    groupImportRows = [];
    groupImportInvalidRows = [];
    accountContacts = [];
    accountContactsLoaded = false;
    selectedExistingContacts = new Map();

    const fileInput = document.getElementById("groupCsvFile");
    const manualInput = document.getElementById("groupManualContacts");
    const preview = document.getElementById("groupImportPreview");
    const fileName = document.getElementById("groupImportFileName");
    const picker = document.getElementById("existingContactPickerList");
    const selectedCount = document.getElementById("selectedExistingContactsCount");
    const existingSearch = document.getElementById("existingContactSearch");
    const disclosure = document.getElementById("existingContactsDisclosure");
    const selectAllButton = document.getElementById("selectAllExistingContactsButton");
    const clearButton = document.getElementById("clearExistingContactsButton");
    if (fileInput) fileInput.value = "";
    if (manualInput) manualInput.value = "";
    if (preview) preview.classList.add("hidden");
    if (fileName) fileName.textContent = "No CSV selected";
    if (picker) picker.innerHTML = '<div class="group-empty-state">Expand this section to load account contacts.</div>';
    if (selectedCount) selectedCount.textContent = "0 selected";
    if (existingSearch) existingSearch.value = "";
    if (disclosure) disclosure.open = false;
    if (selectAllButton) selectAllButton.disabled = true;
    if (clearButton) clearButton.disabled = true;
}

function openGroupEditor(mode) {
    groupEditorMode = mode;
    groupEditorId = null;
    currentGroupMembers = [];
    selectedGroupMemberIds = new Set();
    resetGroupImport();

    const modal = document.getElementById("groupEditorModal");
    const membersSection = document.getElementById("existingGroupMembersSection");
    const deleteButton = document.getElementById("deleteGroupButton");
    const title = document.getElementById("groupEditorTitle");
    const saveButton = document.getElementById("saveGroupButton");
    const nameInput = document.getElementById("groupEditorName");
    const descriptionInput = document.getElementById("groupEditorDescription");
    const memberSearch = document.getElementById("groupMemberSearch");

    if (nameInput) nameInput.value = "";
    if (descriptionInput) descriptionInput.value = "";
    if (memberSearch) memberSearch.value = "";
    updateGroupMemberSelectionControls([]);
    if (membersSection) membersSection.classList.toggle("hidden", mode !== "edit");
    if (deleteButton) deleteButton.classList.toggle("hidden", mode !== "edit");
    if (title) title.textContent = mode === "edit" ? "Manage Contact Group" : "Create Contact Group";
    if (saveButton) saveButton.textContent = mode === "edit" ? "Save Changes" : "Create Group";
    if (modal) modal.classList.remove("hidden");
    document.body.classList.add("group-editor-open");
    nameInput?.focus();
}

function closeGroupEditor() {
    document.getElementById("groupEditorModal")?.classList.add("hidden");
    document.body.classList.remove("group-editor-open");
}

function filterGroupMembers(filterText) {
    const query = String(filterText || "").trim().toLowerCase();
    return currentGroupMembers.filter(member => {
        const customText = Object.entries(member.custom_fields || {})
            .map(([key, value]) => key + " " + value)
            .join(" ");
        return [
            member.phone_number,
            member.name,
            member.email,
            member.city,
            member.project_name,
            customText
        ].join(" ").toLowerCase().includes(query);
    });
}

function updateGroupMemberSelectionControls(filteredMembers) {
    const selectAll = document.getElementById("selectAllGroupMembersCheckbox");
    const count = document.getElementById("selectedGroupMembersCount");
    const clearButton = document.getElementById("clearGroupMemberSelectionButton");
    const removeButton = document.getElementById("removeSelectedGroupMembersButton");
    const visibleIds = (filteredMembers || []).map(member => Number(member.id));
    const selectedVisible = visibleIds.filter(id => selectedGroupMemberIds.has(id)).length;

    if (selectAll) {
        selectAll.disabled = visibleIds.length === 0;
        selectAll.checked = visibleIds.length > 0 && selectedVisible === visibleIds.length;
        selectAll.indeterminate = selectedVisible > 0 && selectedVisible < visibleIds.length;
    }
    if (count) count.textContent = selectedGroupMemberIds.size + " selected";
    if (clearButton) clearButton.disabled = selectedGroupMemberIds.size === 0;
    if (removeButton) removeButton.disabled = selectedGroupMemberIds.size === 0;
}

function renderExistingGroupMembers(filterText) {
    const container = document.getElementById("existingGroupMembers");
    const summary = document.getElementById("existingGroupMembersSummary");
    const downloadButton = document.getElementById("downloadGroupCsvButton");
    if (!container || !summary) return;

    const filtered = filterGroupMembers(filterText);

    const validCount = currentGroupMembers.filter(member =>
        isValidStoredGroupNumber(member.phone_number)
    ).length;
    const invalidCount = currentGroupMembers.length - validCount;
    if (downloadButton) downloadButton.disabled = validCount === 0;
    summary.textContent = validCount +
        (validCount === 1 ? " valid contact" : " valid contacts") +
        (invalidCount ? ", " + invalidCount + " invalid" : "");
    updateGroupMemberSelectionControls(filtered);

    if (!filtered.length) {
        container.innerHTML = '<div class="group-empty-state">No matching contacts.</div>';
        return;
    }

    container.innerHTML = filtered.map(member => {
        const isValid = isValidStoredGroupNumber(member.phone_number);
        const rawPhone = String(member.phone_number || "");
        const displayPhone = isValid || rawPhone.length <= 30
            ? rawPhone
            : rawPhone.slice(0, 18) + "... (" + rawPhone.length + " digits)";
        const extra = Object.entries(member.custom_fields || {})
            .map(([key, value]) => key + ": " + value)
            .join("; ");
        const memberId = Number(member.id);
        return `
            <div class="group-member-row${isValid ? "" : " group-member-row-invalid"}">
                <input type="checkbox" class="group-member-checkbox" data-group-member-id="${memberId}"
                    aria-label="Select ${escapeHtml(member.name || displayPhone)}"
                    ${selectedGroupMemberIds.has(memberId) ? "checked" : ""}>
                <div class="group-member-main">
                    <strong>${escapeHtml(isValid ? (member.name || "Unnamed contact") : "Invalid contact")}</strong>
                    <small>${escapeHtml(displayPhone)}</small>
                    ${isValid ? "" : '<span class="invalid-contact-badge">Will not be used for sending</span>'}
                </div>
                <div class="group-member-meta">
                    ${escapeHtml(member.email || "No email")}<br>
                    ${escapeHtml(member.city || "No city")}
                </div>
                <div class="group-member-extra">
                    ${escapeHtml(member.project_name || "No project")}
                    ${extra ? "<br>" + escapeHtml(extra) : ""}
                </div>
                <button type="button" class="group-member-remove" data-member-id="${memberId}">Remove</button>
            </div>
        `;
    }).join("");

    container.querySelectorAll(".group-member-checkbox").forEach(checkbox => {
        checkbox.addEventListener("change", function() {
            const memberId = Number(this.dataset.groupMemberId);
            if (this.checked) selectedGroupMemberIds.add(memberId);
            else selectedGroupMemberIds.delete(memberId);
            updateGroupMemberSelectionControls(filtered);
        });
    });

    container.querySelectorAll(".group-member-remove").forEach(button => {
        button.addEventListener("click", () => removeGroupMember(Number(button.dataset.memberId)));
    });
}

async function fetchContactGroupDetails(groupId) {
    const response = await fetch(
        API_BASE + "/whatsapp/contact-groups/" + groupId + "/details?ts=" + Date.now(),
        {
            cache: "no-store",
            headers: { "Authorization": "Bearer " + token }
        }
    );
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.detail || "Unable to load group.");
    }

    if (!data.group || !Array.isArray(data.members)) {
        throw new Error("The group response is incomplete. Please try again.");
    }

    return data;
}

async function loadGroupForEditor(groupId) {
    const data = await fetchContactGroupDetails(groupId);

    const group = data.group || {};
    groupEditorId = Number(groupId);
    currentGroupMembers = data.members || [];
    const availableMemberIds = new Set(currentGroupMembers.map(member => Number(member.id)));
    selectedGroupMemberIds = new Set(
        [...selectedGroupMemberIds].filter(memberId => availableMemberIds.has(memberId))
    );
    document.getElementById("groupEditorName").value = group.group_name || "";
    document.getElementById("groupEditorDescription").value = group.description || "";
    renderExistingGroupMembers(
        document.getElementById("groupMemberSearch")?.value || ""
    );
    if (accountContactsLoaded) {
        renderExistingContactPicker(
            document.getElementById("existingContactSearch")?.value || ""
        );
    }
}

function createGroup() {
    openGroupEditor("create");
}

async function manageGroup() {
    const groupId = document.getElementById("groupSelect")?.value;

    if (!groupId) {
        showStatus("Please select a group first.", "error");
        return;
    }

    openGroupEditor("edit");
    groupEditorId = Number(groupId);
    document.getElementById("existingGroupMembers").innerHTML =
        '<div class="group-empty-state">Loading contacts...</div>';

    try {
        await loadGroupForEditor(groupId);
    } catch (error) {
        console.error("MANAGE GROUP ERROR:", error);
        closeGroupEditor();
        showStatus(error.message || "Unable to load group.", "error");
    }
}

async function importMembersIntoGroup(groupId) {
    if (!groupImportRows.length) {
        return { added: 0, duplicates: 0, invalid_count: groupImportInvalidRows.length };
    }

    const response = await fetch(
        API_BASE + "/whatsapp/contact-groups/" + groupId + "/members/import",
        {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ members: groupImportRows })
        }
    );
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.detail || "Unable to import contacts.");
    }
    return data;
}

async function saveGroupEditor() {
    const name = document.getElementById("groupEditorName")?.value.trim() || "";
    const description = document.getElementById("groupEditorDescription")?.value.trim() || "";
    const manualText = document.getElementById("groupManualContacts")?.value.trim() || "";
    const hasImportSource = Boolean(
        groupCsvText.trim() ||
        manualText ||
        selectedExistingContacts.size
    );
    const saveButton = document.getElementById("saveGroupButton");
    let metadataSaved = false;

    if (!name) {
        await showThemeAlert("Please enter a group name.", {
            title: "Group name required",
            type: "info"
        });
        document.getElementById("groupEditorName")?.focus();
        return;
    }

    if (hasImportSource) {
        prepareGroupImport();
        if (!groupImportRows.length) {
            await showThemeAlert("No valid contacts were found. Please check the phone number column.", {
                title: "Contacts not found",
                type: "info"
            });
            return;
        }
        if (groupImportRows.length > 10000) {
            await showThemeAlert("Please import a maximum of 10,000 contacts at a time.", {
                title: "Import limit exceeded",
                type: "info"
            });
            return;
        }
    }

    if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";
    }

    try {
        const isEdit = groupEditorMode === "edit";
        const response = await fetch(
            API_BASE + "/whatsapp/contact-groups" + (isEdit ? "/" + groupEditorId : ""),
            {
                method: isEdit ? "PUT" : "POST",
                headers: {
                    "Authorization": "Bearer " + token,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ group_name: name, description })
            }
        );
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to save group.");
        }

        const groupId = isEdit ? groupEditorId : data.group_id;
        metadataSaved = true;
        groupEditorId = Number(groupId);
        if (!isEdit) {
            groupEditorMode = "edit";
            document.getElementById("groupEditorTitle").textContent = "Manage Contact Group";
            document.getElementById("deleteGroupButton")?.classList.remove("hidden");
            document.getElementById("existingGroupMembersSection")?.classList.remove("hidden");
        }
        const importResult = await importMembersIntoGroup(groupId);

        await loadGroupForEditor(groupId);
        const persistedPhones = new Set(
            currentGroupMembers
                .map(member => String(member.phone_number || "").trim())
                .filter(isValidStoredGroupNumber)
        );
        const missingPhones = groupImportRows
            .map(contact => contact.phone_number)
            .filter(phone => !persistedPhones.has(phone));
        if (missingPhones.length) {
            throw new Error(
                missingPhones.length + " contact(s) could not be verified after saving."
            );
        }

        await loadGroups();
        const select = document.getElementById("groupSelect");
        if (select) select.value = String(groupId);
        setMode("group");
        updateCharge();
        closeGroupEditor();

        showStatus(
            (isEdit ? "Group updated." : "Group created.") +
            " " + Number(importResult.added || 0) + " contact(s) added" +
            (Number(importResult.duplicates || 0)
                ? ", " + Number(importResult.duplicates) + " existing contact(s) updated."
                : "."),
            "success"
        );
    } catch (error) {
        console.error("SAVE GROUP ERROR:", error);
        if (metadataSaved) {
            await loadGroups();
            await showThemeAlert(
                "The group was saved, but the contact update could not be verified. " +
                (error.message || "Please keep this window open and try again."),
                { title: "Verification failed", type: "danger" }
            );
        } else {
            await showThemeAlert(error.message || "Unable to save group.", {
                title: "Unable to save",
                type: "danger"
            });
        }
    } finally {
        if (saveButton) {
            saveButton.disabled = false;
            saveButton.textContent = groupEditorMode === "edit" ? "Save Changes" : "Create Group";
        }
    }
}

function setAllVisibleGroupMembersSelected(shouldSelect) {
    const filtered = filterGroupMembers(
        document.getElementById("groupMemberSearch")?.value || ""
    );
    filtered.forEach(member => {
        const memberId = Number(member.id);
        if (shouldSelect) selectedGroupMemberIds.add(memberId);
        else selectedGroupMemberIds.delete(memberId);
    });
    renderExistingGroupMembers(
        document.getElementById("groupMemberSearch")?.value || ""
    );
}

function clearGroupMemberSelection() {
    selectedGroupMemberIds.clear();
    renderExistingGroupMembers(
        document.getElementById("groupMemberSearch")?.value || ""
    );
}

async function removeSelectedGroupMembers() {
    if (!groupEditorId || !selectedGroupMemberIds.size) return;

    const memberIds = [...selectedGroupMemberIds]
        .map(Number)
        .filter(Number.isInteger);
    const confirmed = await showThemeConfirm(
        "Remove " + memberIds.length + " selected contact(s) from this group? Master Contacts will remain safe.",
        {
            title: "Remove selected contacts?",
            type: "danger",
            confirmText: "Remove",
            cancelText: "Keep contacts"
        }
    );
    if (!confirmed) return;

    const removeButton = document.getElementById("removeSelectedGroupMembersButton");
    if (removeButton) {
        removeButton.disabled = true;
        removeButton.textContent = "Removing...";
    }

    try {
        const response = await fetch(
            API_BASE + "/whatsapp/contact-groups/" + groupEditorId + "/members/delete",
            {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + token,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ member_ids: memberIds })
            }
        );
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.detail || "Unable to remove selected contacts.");
        }

        selectedGroupMemberIds.clear();
        await loadGroupForEditor(groupEditorId);
        await loadGroups();
        document.getElementById("groupSelect").value = String(groupEditorId);
        updateCharge();
        if (typeof window.vboToast === "function") {
            window.vboToast(Number(data.removed || 0) + " contact(s) removed from the group.", "success");
        }
    } catch (error) {
        await showThemeAlert(error.message || "Unable to remove selected contacts.", {
            title: "Removal failed",
            type: "danger"
        });
    } finally {
        if (removeButton) removeButton.textContent = "Remove Selected";
        updateGroupMemberSelectionControls(filterGroupMembers(
            document.getElementById("groupMemberSearch")?.value || ""
        ));
    }
}

async function removeGroupMember(memberId) {
    if (!groupEditorId) return;
    const confirmed = await showThemeConfirm(
        "Remove this contact from the group? Master Contacts will remain safe.",
        {
            title: "Remove contact?",
            type: "danger",
            confirmText: "Remove",
            cancelText: "Cancel"
        }
    );
    if (!confirmed) return;

    try {
        const response = await fetch(
            API_BASE + "/whatsapp/contact-groups/" + groupEditorId + "/members/" + memberId,
            {
                method: "DELETE",
                headers: { "Authorization": "Bearer " + token }
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "Unable to remove contact.");

        await loadGroupForEditor(groupEditorId);
        await loadGroups();
        document.getElementById("groupSelect").value = String(groupEditorId);
        updateCharge();
    } catch (error) {
        await showThemeAlert(error.message || "Unable to remove contact.", {
            title: "Removal failed",
            type: "danger"
        });
    }
}

async function deleteCurrentGroup() {
    if (!groupEditorId) return;
    const confirmed = await showThemeConfirm(
        "Delete this group? Saved contacts will remain available in Contacts.",
        {
            title: "Delete contact group?",
            type: "danger",
            confirmText: "Delete Group",
            cancelText: "Cancel"
        }
    );
    if (!confirmed) return;

    try {
        const response = await fetch(
            API_BASE + "/whatsapp/contact-groups/" + groupEditorId,
            {
                method: "DELETE",
                headers: { "Authorization": "Bearer " + token }
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "Unable to delete group.");

        closeGroupEditor();
        await loadGroups();
        updateCharge();
        showStatus("Group deleted. Master contacts were preserved.", "success");
    } catch (error) {
        await showThemeAlert(error.message || "Unable to delete group.", {
            title: "Unable to delete group",
            type: "danger"
        });
    }
}

async function getTemplateParameters(template) {

    const body =
        template?.body_text ||
        template?.content ||
        "";

    const matches =
        [...body.matchAll(/\{\{(\d+)\}\}/g)]
        .map(match => Number(match[1]))
        .filter((value, index, array) =>
            array.indexOf(value) === index
        )
        .sort((a, b) => a - b);

    if (matches.length === 0) {
        return [];
    }

    const parameters = [];

    for (const number of matches) {

        const value = await window.VBOUI.prompt(
            "Enter value for template variable {{" +
            number +
            "}}:"
        );

        if (value === null) {
            throw new Error("Template sending cancelled.");
        }

        if (!String(value).trim()) {
            throw new Error(
                "Template variable {{" +
                number +
                "}} cannot be empty."
            );
        }

        parameters.push(String(value).trim());
    }

    return parameters;
}


function assertTemplateSendSupported(template, allowMedia) {
    const headerType = String(template?.header_type || "NONE").toUpperCase();
    if (["IMAGE", "VIDEO", "DOCUMENT"].includes(headerType)) {
        if (!allowMedia) throw new Error(`${headerType} header templates must be sent now; media scheduling is not supported.`);
        const file = document.getElementById("templateMediaFile")?.files?.[0];
        if (!file) throw new Error(`Please select the ${headerType.toLowerCase()} header file.`);
        if (file.size <= 0 || file.size > 16 * 1024 * 1024) throw new Error("Template header media must be between 1 byte and 16 MiB.");
        if (headerType === "IMAGE" && !String(file.type).startsWith("image/")) throw new Error("Please select an image file.");
        if (headerType === "VIDEO" && !String(file.type).startsWith("video/")) throw new Error("Please select a video file.");
        return file;
    }
    return null;
}

async function sendTemplateToNumber(
    number,
    template,
    parameters,
    mediaFile,
    mediaDigest
) {
    if (!crypto.subtle || !crypto.randomUUID) {
        throw new Error("A secure browser context is required for safe message sending.");
    }

    const client = localStorage.getItem("vbonotif_client");
    if (!client) throw new Error("Client identity unavailable; sign in again.");

    const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify([
            client,
            number,
            String(template.id),
            String(template.meta_template_id || ""),
            parameters,
            mediaDigest || ""
        ]))
    );
    const digest = Array.from(new Uint8Array(bytes), function (value) {
        return value.toString(16).padStart(2, "0");
    }).join("");
    const key = "vbo-template-pending:" + digest;

    async function performSend() {
        let requestId = localStorage.getItem(key);
        if (!requestId) {
            requestId = crypto.randomUUID();
            localStorage.setItem(key, requestId);
        }

        let response;
        let data;
        try {
            if (mediaFile) {
                const form = new FormData();
                form.append("wa_id", number);
                form.append("template_id", String(Number(template.id)));
                form.append("parameters", JSON.stringify(parameters));
                form.append("request_id", requestId);
                form.append("file", mediaFile, mediaFile.name);
                response = await fetch(API_BASE + "/whatsapp/inbox/send-template-media", {
                    method: "POST",
                    headers: { "Authorization": "Bearer " + token },
                    body: form
                });
            } else {
                response = await fetch(API_BASE + "/whatsapp/inbox/send-template", {
                    method: "POST",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        wa_id: number,
                        template_id: Number(template.id),
                        parameters: parameters,
                        request_id: requestId
                    })
                });
            }
            data = await response.json();
        } catch (_) {
            throw new Error("Send outcome is not confirmed. Check delivery and wallet before retrying; this request has been retained safely.");
        }

        const receipt = data.meta_response || {};
        if (!response.ok) {
            const detailObject = data && typeof data.detail === "object" ? data.detail : {};
            const errorReceipt = data?.meta_response || detailObject.meta_response || detailObject;
            const definitive = (
                errorReceipt?.outcome === "rejected" &&
                errorReceipt?.reconciliation_required !== true &&
                ["blocked", "released"].includes(errorReceipt?.billing_status)
            ) || (
                response.status >= 400 && response.status < 500 &&
                ![408, 409, 425, 429].includes(response.status)
            );
            if (definitive) localStorage.removeItem(key);
            const detail = typeof data.detail === "string"
                ? data.detail
                : data.detail?.message;
            throw new Error(definitive
                ? (detail || "Template message could not be sent.")
                : "Send outcome is not confirmed. Check delivery and wallet before retrying; this request has been retained safely.");
        }
        if (
            data.success === true &&
            (receipt.billing_status === "captured" ||
                receipt.outcome === "accepted" ||
                Array.isArray(receipt.messages))
        ) {
            localStorage.removeItem(key);
            return data;
        }

        throw new Error("Send outcome is not confirmed. Check delivery and wallet before retrying; this request has been retained safely.");
    }

    if (navigator.locks) {
        return navigator.locks.request(key, { ifAvailable: true }, async function (lock) {
            if (!lock) throw new Error("The same message is already being sent.");
            return performSend();
        });
    }
    return performSend();
}


async function getGroupRecipients(groupId) {
    const data = await fetchContactGroupDetails(groupId);

    return (data.members || [])
        .map(member => String(member.phone_number || "").trim())
        .filter(isValidStoredGroupNumber);
}


async function stablePendingKey(prefix, value) {
    if (!crypto.subtle || !crypto.randomUUID) {
        throw new Error("A secure browser context is required for safe message sending.");
    }
    const digest = await crypto.subtle.digest(
        "SHA-256", new TextEncoder().encode(JSON.stringify(value))
    );
    return prefix + Array.from(new Uint8Array(digest), byte =>
        byte.toString(16).padStart(2, "0")
    ).join("");
}


function isDefinitiveSendFailure(response, data) {
    const detail = data && typeof data.detail === "object" ? data.detail : {};
    const receipt = data?.meta_response || detail.meta_response || detail;
    return (
        receipt?.outcome === "rejected" &&
        receipt?.reconciliation_required !== true &&
        ["blocked", "released"].includes(receipt?.billing_status)
    ) || (
        response.status >= 400 && response.status < 500 &&
        ![408, 409, 425, 429].includes(response.status)
    );
}


async function sendMessage() {

    const input =
        document.getElementById("messageInput");

    const button =
        document.getElementById("sendButton");

    const message =
        input?.value.trim();

    const selectedTemplateId =
        document.getElementById(
            "templateSelect"
        )?.value || "";

    const selectedTemplate =
        selectedTemplateId
            ? templates.find(
                item =>
                    String(item.id) ===
                    String(selectedTemplateId)
            )
            : null;


    if (!selectedTemplate && !message) {

        showStatus(
            "Please enter a message.",
            "error"
        );

        input?.focus();

        return;
    }


    const scheduleRadio =
        document.querySelector(
            'input[name="sendTiming"]:checked'
        );

    const timing =
        scheduleRadio?.value || "now";


    if (timing === "schedule") {

        const scheduleDate =
            document.getElementById("scheduleDate")?.value || "";

        const scheduleSlot =
            document.getElementById("scheduleSlot")?.value || "";

        if (!scheduleDate || !scheduleSlot) {
            showStatus(
                "Please select a future 2-hour slot.",
                "error"
            );
            return;
        }

        let recipients = [];
        let groupId = null;

        if (currentMode === "single") {
            const number = normalizeNumber(
                document.getElementById("singleNumber")?.value
            );

            if (!number || number.length < 10) {
                showStatus(
                    "Please enter a valid WhatsApp number.",
                    "error"
                );
                return;
            }

            recipients = [number];

        } else if (currentMode === "multiple") {
            recipients = getMultipleNumbers();

            if (recipients.length === 0) {
                showStatus(
                    "Please enter at least one number.",
                    "error"
                );
                return;
            }

        } else if (currentMode === "group") {
            groupId =
                document.getElementById("groupSelect")?.value || null;

            if (!groupId) {
                showStatus(
                    "Please select a contact group.",
                    "error"
                );
                return;
            }
        }

        button.disabled = true;
        button.textContent = "Scheduling...";

        try {
            let parameters = [];

            if (selectedTemplate) {
                assertTemplateSendSupported(selectedTemplate, false);
                const status =
                    String(selectedTemplate.status || "").toLowerCase();

                if (status !== "approved") {
                    throw new Error(
                        "Selected template is not approved by Meta."
                    );
                }

                parameters = await getTemplateParameters(selectedTemplate);
            }

            await queueCampaign({recipients,group_id:groupId?Number(groupId):null,message,template_id:selectedTemplate?Number(selectedTemplate.id):null,parameters,scheduled_at:scheduleDate+"T"+scheduleSlot});
            input.value = "";
            updateCharge();

        } catch (error) {
            console.error("SCHEDULE MESSAGE ERROR:", error);
            showStatus(
                error.message || "Unable to schedule message.",
                "error"
            );
        } finally {
            button.disabled = false;
            button.textContent = "Send WhatsApp Message";
        }

        return;
    }

    button.disabled = true;

    button.textContent =
        selectedTemplate
            ? "Sending Template..."
            : "Sending...";


    let normalPendingKey = null;

    try {

        /*
         * ==========================================
         * META TEMPLATE SEND
         * ==========================================
         */

        if (selectedTemplate) {
            const mediaFile = assertTemplateSendSupported(selectedTemplate, true);
            let mediaDigest = "";
            if (mediaFile) {
                if (!crypto.subtle) throw new Error("A secure browser context is required for safe media sending.");
                const mediaHash = await crypto.subtle.digest("SHA-256", await mediaFile.arrayBuffer());
                mediaDigest = Array.from(new Uint8Array(mediaHash), value =>
                    value.toString(16).padStart(2, "0")
                ).join("");
            }

            const status =
                String(
                    selectedTemplate.status || ""
                ).toLowerCase();


            if (status !== "approved") {

                throw new Error(
                    "Only Meta-approved templates can be sent."
                );
            }


            if (!selectedTemplate.meta_template_id) {

                throw new Error(
                    "This template has not been connected to Meta yet."
                );
            }


            const parameters =
                await getTemplateParameters(
                    selectedTemplate
                );


            let recipients = [];


            if (currentMode === "single") {

                const number =
                    normalizeNumber(
                        document.getElementById(
                            "singleNumber"
                        )?.value
                    );


                if (!number || number.length < 10) {

                    throw new Error(
                        "Please enter a valid phone number."
                    );
                }


                recipients = [number];


            } else if (currentMode === "multiple") {

                recipients =
                    getMultipleNumbers();


                if (recipients.length === 0) {

                    throw new Error(
                        "Please enter at least one number."
                    );
                }


            } else if (currentMode === "group") {

                const groupId =
                    document.getElementById(
                        "groupSelect"
                    )?.value;


                if (!groupId) {

                    throw new Error(
                        "Please select a contact group."
                    );
                }


                recipients =
                    await getGroupRecipients(
                        groupId
                    );
            }


            recipients =
                [...new Set(recipients)];


            if (recipients.length === 0) {

                throw new Error(
                    "No recipients found."
                );
            }


            if(currentMode!=="single"){
                await queueCampaign({recipients,template_id:Number(selectedTemplate.id),parameters,scheduled_at:""},mediaFile,mediaDigest);
                return;
            }
            let sentCount = 0;
            let failedCount = 0;
            let lastError = "";


            for (const number of recipients) {

                try {

                    await sendTemplateToNumber(
                        number,
                        selectedTemplate,
                        parameters,
                        mediaFile,
                        mediaDigest
                    );

                    sentCount++;

                } catch (error) {

                    failedCount++;

                    lastError =
                        error.message ||
                        "Send failed.";

                    console.error(
                        "TEMPLATE SEND ERROR:",
                        number,
                        error
                    );
                }
            }


            if (sentCount === 0) {

                throw new Error(
                    lastError ||
                    "Template message could not be sent."
                );
            }


            showStatus(
                "Template send completed: " +
                sentCount +
                " sent, " +
                failedCount +
                " failed.",

                failedCount > 0
                    ? "error"
                    : "success"
            );


            console.log(
                "TEMPLATE SEND SUCCESS:",
                {
                    template:
                        selectedTemplate.template_name,

                    sentCount:
                        sentCount,

                    failedCount:
                        failedCount
                }
            );


            updateCharge();

            const templateMediaInput = document.getElementById("templateMediaFile");
            if (templateMediaInput && failedCount === 0) templateMediaInput.value = "";

            return;
        }


        /*
         * ==========================================
         * NORMAL TEXT MESSAGE SEND
         * ==========================================
         */

        let payload = {};
        let endpoint = "";


        if (currentMode === "single") {

            const number =
                normalizeNumber(
                    document.getElementById(
                        "singleNumber"
                    )?.value
                );


            if (!number) {

                showStatus(
                    "Please enter a WhatsApp number.",
                    "error"
                );

                document.getElementById(
                    "singleNumber"
                )?.focus();

                return;
            }


            if (number.length < 10) {

                showStatus(
                    "Please enter a valid phone number.",
                    "error"
                );

                return;
            }


            endpoint =
                API_BASE +
                "/whatsapp/inbox/send";


            payload = {
                wa_id: number,
                message: message
            };


        } else {

            let recipients = [];
            let groupId = null;


            if (currentMode === "multiple") {

                recipients =
                    getMultipleNumbers();


                if (recipients.length === 0) {

                    showStatus(
                        "Please enter at least one number.",
                        "error"
                    );

                    return;
                }


            } else if (currentMode === "group") {

                const select =
                    document.getElementById(
                        "groupSelect"
                    );


                groupId =
                    select?.value || null;


                if (!groupId) {

                    showStatus(
                        "Please select a contact group.",
                        "error"
                    );

                    return;
                }
                recipients = await getGroupRecipients(groupId);
                if (recipients.length === 0) {
                    showStatus("No valid recipients found in this group.", "error");
                    return;
                }
                groupId = null;
            }


            endpoint =
                API_BASE +
                "/whatsapp/inbox/send-bulk";


            payload = {

                recipients:
                    recipients,

                message:
                    message,

                group_id:
                    groupId
                        ? Number(groupId)
                        : null
            };
        }

        if(endpoint.endsWith("/send-bulk")){
            await queueCampaign({...payload,scheduled_at:""});
            input.value="";
            updateCharge();
            return;
        }
        const client = localStorage.getItem("vbonotif_client");
        if (!client) throw new Error("Client identity unavailable; sign in again.");
        normalPendingKey = await stablePendingKey("vbo-text-pending:", [
            client, currentMode, endpoint, payload
        ]);
        let normalRequestId = localStorage.getItem(normalPendingKey);
        if (!normalRequestId) {
            normalRequestId = crypto.randomUUID();
            localStorage.setItem(normalPendingKey, normalRequestId);
        }
        payload.request_id = normalRequestId;


        const response =
            await fetch(
                endpoint,
                {
                    method: "POST",

                    headers: {
                        "Authorization":
                            "Bearer " + token,

                        "Content-Type":
                            "application/json"
                    },

                    body:
                        JSON.stringify(payload)
                }
            );


        const data =
            await response.json();


        if (!response.ok) {
            const definitive = isDefinitiveSendFailure(response, data);
            if (definitive) localStorage.removeItem(normalPendingKey);
            throw new Error(
                definitive
                    ? (data.detail?.message || data.detail || "Message could not be sent.")
                    : "Send outcome is not confirmed. The request ID was retained; do not create a new send."
            );
        }


        if (currentMode === "single") {
            const receipt = data.meta_response || {};
            if (response.status === 202 || receipt.reconciliation_required === true || receipt.outcome === "reconciliation_required") {
                throw new Error("Send is pending confirmation. The request ID was retained; retry will reconcile safely.");
            }
            if (!(data.success === true && (receipt.outcome === "accepted" || receipt.billing_status === "captured" || Array.isArray(receipt.messages)))) {
                throw new Error("Send outcome is not confirmed. The request ID was retained; do not create a new send.");
            }
            localStorage.removeItem(normalPendingKey);
            showStatus(
                "WhatsApp message sent successfully.",
                "success"
            );

        } else {
            if (Number(data.reconciliation_count || 0) > 0) {
                showStatus(
                    "Bulk send accepted " + Number(data.sent_count || 0) +
                    "; " + Number(data.reconciliation_count || 0) +
                    " need confirmation. Request ID retained for safe retry.",
                    "error"
                );
                return;
            }
            localStorage.removeItem(normalPendingKey);
            showStatus(
                "Bulk send completed: " +
                Number(data.sent_count || 0) +
                " sent, " +
                Number(data.failed_count || 0) +
                " failed, " +
                Number(data.reconciliation_count || 0) +
                " need review.",

                Number(data.failed_count || 0) > 0 ||
                    Number(data.reconciliation_count || 0) > 0
                    ? "error"
                    : "success"
            );
        }


        input.value = "";

        updateCharge();


        console.log(
            "SEND MESSAGE SUCCESS:",
            data
        );


    } catch (error) {

        if (normalPendingKey && error instanceof TypeError) {
            error = new Error("Network response was not confirmed. The request ID was retained for a safe retry.");
        }

        console.error(
            "SEND MESSAGE ERROR:",
            error
        );


        showStatus(
            error.message ||
            "Unable to send message.",
            "error"
        );


    } finally {

        button.disabled = false;

        button.textContent =
            "Send WhatsApp Message";
    }
}



// ============================================================
// SCHEDULE HISTORY
// ============================================================

let allSchedules = [];
let activeScheduleTab = "upcoming";
let watchedJob=0;
let queueChoice=false;
const vqInfo = new Map();
function jobData(item){return vqInfo.get(Number(item.id)) || (item.managed && item.due!=null?item:null)}
function instantJob(item){return Number(jobData(item)?.instant)===1}
function updateQueueTabs(){
 const tabs=document.querySelector('.schedule-history-tabs');
 if(!tabs || tabs.querySelector('[data-schedule-tab="now"]'))return;
 const title=document.querySelector('.schedule-history-header h3');
 const sub=document.querySelector('.schedule-history-header p');
 if(title)title.textContent='Message History';
 if(sub)sub.textContent='Current sends, scheduled messages and past activity.';
 const now=document.createElement('button');
 now.type='button';now.className='schedule-history-tab';
 now.dataset.scheduleTab='now';now.textContent='Send Now';
 tabs.prepend(now);
 const scheduled=tabs.querySelector('[data-schedule-tab="upcoming"]');
 if(scheduled)scheduled.textContent='Scheduled';
 tabs.style.flexWrap='wrap';
}
function switchQueueTab(tab){
 activeScheduleTab=tab;
 document.querySelectorAll('.schedule-history-tab').forEach(b=>b.classList.toggle('active',b.dataset.scheduleTab===tab));
 renderScheduleHistory();
}
function historyGroup(item){
 if(isScheduleHistory(item))return 'history';
 if(instantJob(item))return 'now';
 if(item.managed&&!jobData(item))return 'unknown';
 return 'upcoming';
}
function jobStamp(item){
 const job=jobData(item);
 if(job?.instant)return 'Send Now · #'+Number(item.id)+' · '+formatScheduleDate(Number(job.due)*1000)+' IST';
 if(job?.due)return formatScheduleDate(Number(job.due)*1000)+' IST';
 if(item.managed){
   const created=item.created_at&&window.VBOTime?window.VBOTime.dateTimeFull(item.created_at):'';
   return '#'+Number(item.id)+(created?' · Created '+created+' IST':'');
 }
 return formatScheduleDate(item.scheduled_at)+' IST';
}
function jobStatus(item){
 const job=jobData(item);
 if(job && ['running','pending'].includes(item.status) && (job.instant || job.due<=Date.now()/1000)){
   if(job.pressure===2)return 'Waiting for capacity';
   return item.status==='running'?'Sending':'Queued';
 }
 return scheduleStatusLabel(item.status);
}

function formatScheduleDate(value) {
    if (!value) return "—";
    // Only scheduled_at uses server-local wall time. Inbox timestamps remain UTC.
    if(typeof value==='string' && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(value)){
        value=value.replace(' ','T')+'+05:30';
    }
    return window.VBOTime ? window.VBOTime.dateTimeFull(value) : String(value);
}

function scheduleStatusLabel(status) {
    const value = String(status || "").toLowerCase();
    if (value === "held") return "Held · old schedule";
    if (value === "paused") return "Paused";
    if (value === "cancelled") return "Cancelled";
    if (value === "completed") return "Completed";
    if (value === "partial") return "Partial";
    if (value === "failed") return "Failed";
    if (value === "running") return "Running";
    if (value === "queued") return "Queued";
    return "Pending";
}

function isScheduleHistory(item) {
    return ["completed", "partial", "failed", "cancelled", "held"].includes(
        String(item.status || "").toLowerCase()
    );
}

function renderScheduleHistory() {
    const container = document.getElementById("scheduleHistoryList");
    if (!container) return;

    const unknown=allSchedules.filter(j=>historyGroup(j)==='unknown');
    const extra=historyError?'<div class="empty-state">'+historyError+'</div>':unknown.length && activeScheduleTab!=='history'?'<div class="schedule-history-meta" style="padding:8px 14px">Checking queue status…</div>':'';
    let filtered = allSchedules.filter(function(item) {
        return historyGroup(item)===activeScheduleTab;
    });

    if(activeScheduleTab==='history'){
        const cursor=historyStack[historyStack.length-1];
        filtered=filtered.filter(j=>!cursor||j.id<cursor).sort((a,b)=>b.id-a.id).slice(0,10);
    }
    if (!filtered.length) {
        container.innerHTML = extra ||
            '<div class="empty-state">'+(activeScheduleTab==='now'?'No active Send Now jobs.':activeScheduleTab==='history'?'No past activity.':'No upcoming schedules.')+'</div>';
        return;
    }

    container.innerHTML = extra + filtered.map(function(item) {
        const status = String(item.status || "pending").toLowerCase();
        const statusClass = "status-" + status;
        const total = Number(item.total_recipients || 0);
        const sent = Number(item.sent_count || 0);
        const failed = Number(item.failed_count || 0);
        const message = String(item.message_text || "").trim();
        const canDelete = !item.managed && !isScheduleHistory(item) && status !== "running";

        return `
            <div class="schedule-history-item">
                <div class="schedule-history-main">
                    <div class="schedule-history-title-row">
                        <strong>${escapeHtml(item.message_type === "template" ? "Template Message" : (message || "WhatsApp Message"))}</strong>
                        <span class="schedule-status ${statusClass}">${jobStatus(item)}</span>
                    </div>
                    <div class="schedule-history-meta">
                        <span>🕒 ${escapeHtml(jobStamp(item))}</span>
                        <span>👥 ${total} recipients</span>
                        <span>✓ ${sent} accepted</span>
                        <span>✕ ${failed} failed</span>
                    </div>
                    ${item.error_message ? `<div class="schedule-history-error">${escapeHtml(item.error_message)}</div>` : ""}
                </div>
                ${vqHistoryActions(item)}
                ${canDelete ? `<button type="button" class="schedule-delete-button" data-schedule-id="${Number(item.id)}">Delete</button>` : ""}
            </div>
        `;
    }).join("");

    if(activeScheduleTab==='history')container.insertAdjacentHTML('beforeend',historyNav());
    container.querySelectorAll(".schedule-delete-button").forEach(function(button) {
        button.addEventListener("click", function() {
            deleteSchedule(Number(button.dataset.scheduleId));
        });
    });
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

let historyStack=[0],historyNext=null,historyRequest=0,historyBusy=false,historyError='';
function historyNav(){
 const page=historyStack.length;
 if(page===1&&!historyNext)return '';
 return '<nav class="vq-pager" aria-label="Message history pages">'+
 '<button type="button" data-page="prev" '+(page===1||historyBusy?'disabled':'')+'>‹ Previous</button>'+
 '<span aria-live="polite">Page '+page+'</span>'+
 '<button type="button" data-page="next" '+(!historyNext||historyBusy?'disabled':'')+'>Next ›</button></nav>';
}
function setupPager(){
 const box=document.getElementById('scheduleHistoryList');
 if(!box)return;
 const sheet=document.createElement('style');
 sheet.textContent=`
 #scheduleHistoryList{max-height:clamp(260px,55vh,560px);overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable}
 #scheduleHistoryList .schedule-history-item{min-width:0}
 #scheduleHistoryList .schedule-history-main{max-width:100%}
 #scheduleHistoryList .schedule-history-meta{flex-wrap:wrap}
 #scheduleHistoryList .schedule-history-meta span{overflow-wrap:anywhere}
 #scheduleHistoryList .vq-pager{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:5px;border-top:1px solid #e3e7ec;padding:7px 12px;color:#536173;font-size:12px;background:white;flex-wrap:wrap}
 #scheduleHistoryList .vq-pager button{background:white;color:#176d49;border:1px solid #dae5df;font-weight:600;border-radius:7px;font-size:12px;padding:8px 12px;cursor:pointer}
 #scheduleHistoryList .vq-pager button:disabled{color:#87948e;cursor:default;background:#f8faf9}
 #scheduleHistoryList .vq-pager button:not(:disabled):hover{background:#ecfdf3}
 @media(max-width:600px){#scheduleHistoryList .vq-pager{padding:5px 6px}#scheduleHistoryList .vq-pager button{padding:6px 8px;min-height:40px}#scheduleHistoryList .schedule-history-item{padding:12px}}
 `;
 document.head.append(sheet);
 box.addEventListener('click',e=>{
  const nav=e.target.closest('button[data-page]');
  if(!nav||historyBusy||nav.disabled)return;
  if(nav.dataset.page==='prev'&&historyStack.length>1)loadScheduleHistory(historyStack.slice(0,-1),true);
  if(nav.dataset.page==='next'&&historyNext)loadScheduleHistory([...historyStack,historyNext],true);
 });
}
async function loadScheduleHistory(stack=historyStack,reset=false) {
 const box=document.getElementById('scheduleHistoryList');
 const req=++historyRequest;
 const cursor=stack[stack.length-1];
 historyBusy=true;historyError='';
 if(box){
  box.setAttribute('aria-busy','true');
  if(!allSchedules.length)box.innerHTML='<div class="empty-state">Loading messages…</div>';
  box.querySelectorAll('button[data-page]').forEach(b=>b.disabled=true);
 }
 try{
  const r=await fetch(API_BASE+'/whatsapp/inbox/schedules?history_before='+cursor,{
    headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(12000)
  });
  const data=await r.json();
  if(req!==historyRequest||token!==localStorage.getItem('vbonotif_token'))return;
  if(!r.ok||!Array.isArray(data.schedules))throw Error();
  let items=data.schedules,next=data.next_before;
  if(data.page_size!==10){
   // Older API during a staggered rollout.
   const past=items.filter(isScheduleHistory).filter(j=>!cursor||j.id<cursor).sort((a,b)=>b.id-a.id);
   next=past.length>10?past[9].id:null;
   items=items.filter(j=>!isScheduleHistory(j)).concat(past.slice(0,10));
  }
  if(cursor&&!items.some(isScheduleHistory))return loadScheduleHistory([0],true);
  historyStack=stack;historyNext=next;
  allSchedules=items;
  for(const item of items){
    const job=jobData(item);
    if(job&&!isScheduleHistory(item)&&isScheduleHistory(job))
      Object.assign(item,{status:job.status,sent_count:job.sent_count,failed_count:job.failed_count});
  }
  if(reset&&box)box.scrollTop=0;
 }catch(err){
  if(req===historyRequest)historyError='Could not refresh messages. Try Refresh again.';
 }finally{
  if(req===historyRequest){
   historyBusy=false;
   if(box)box.removeAttribute('aria-busy');
   if(token===localStorage.getItem('vbonotif_token'))renderScheduleHistory();
   else if(box)box.replaceChildren();
  }
 }
}

async function deleteSchedule(scheduleId) {
    if (!scheduleId) return;
    if (!await showThemeConfirm("Delete this upcoming schedule?", {
        title: "Delete schedule?",
        type: "danger",
        confirmText: "Delete",
        cancelText: "Cancel"
    })) return;

    try {
        const response = await fetch(
            API_BASE + "/whatsapp/inbox/schedules/" + scheduleId,
            {
                method: "DELETE",
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.detail || "Unable to delete schedule.");
        }

        await loadScheduleHistory();
        showStatus("Schedule deleted successfully.", "success");
    } catch (error) {
        console.error("SCHEDULE DELETE ERROR:", error);
        showStatus(error.message || "Unable to delete schedule.", "error");
    }
}

function setupScheduleHistory() {
    updateQueueTabs();
    setupPager();
    document.querySelectorAll(".schedule-history-tab").forEach(function(tab) {
        tab.addEventListener("click", function() {
            queueChoice=true;watchedJob=0;
            const box=document.getElementById('scheduleHistoryList');
            if(box)box.scrollTop=0;
            activeScheduleTab = tab.dataset.scheduleTab || "upcoming";
            document.querySelectorAll(".schedule-history-tab").forEach(function(item) {
                item.classList.toggle("active", item === tab);
            });
            renderScheduleHistory();
        });
    });

    document.getElementById("refreshScheduleHistory")?.addEventListener(
        "click",
        ()=>{loadScheduleHistory([0],true);window.dispatchEvent(new Event('vq-refresh'))}
    );

    loadScheduleHistory();
}

function logout() {

    localStorage.removeItem(
        "vbonotif_token"
    );

    localStorage.removeItem(
        "vbonotif_client"
    );

    window.location.href =
        "index.html";
}

document
    .getElementById("sendButton")
    .addEventListener(
        "click",
        sendMessage
    );

document
    .getElementById("logoutButton")
    .addEventListener(
        "click",
        logout
    );

document
    .getElementById("templateSelect")
    ?.addEventListener(
        "change",
        () => { applySelectedTemplate(); updateCharge(); }
    );

document
    .getElementById("groupSelect")
    ?.addEventListener(
        "change",
        updateCharge
    );

document
    .getElementById("singleNumber")
    ?.addEventListener(
        "input",
        updateCharge
    );

document
    .getElementById("multipleNumbers")
    ?.addEventListener(
        "input",
        updateCharge
    );

document
    .getElementById("createGroupButton")
    ?.addEventListener(
        "click",
        createGroup
    );

document
    .getElementById("manageGroupButton")
    ?.addEventListener(
        "click",
        manageGroup
    );

document
    .getElementById("prepareGroupImportButton")
    ?.addEventListener("click", prepareGroupImport);

document
    .getElementById("groupCsvFile")
    ?.addEventListener("change", async function(event) {
        const file = event.target.files?.[0];
        const fileName = document.getElementById("groupImportFileName");

        if (!file) {
            groupCsvText = "";
            if (fileName) fileName.textContent = "No CSV selected";
            prepareGroupImport();
            return;
        }

        try {
            groupCsvText = await file.text();
            if (fileName) fileName.textContent = file.name;
            prepareGroupImport();
        } catch (error) {
            groupCsvText = "";
            if (fileName) fileName.textContent = "Unable to read CSV";
            await showThemeAlert("Unable to read the selected CSV file.", {
                title: "CSV could not be read",
                type: "danger"
            });
        }
    });

document
    .getElementById("groupMemberSearch")
    ?.addEventListener("input", function(event) {
        renderExistingGroupMembers(event.target.value);
    });

document
    .getElementById("selectAllGroupMembersCheckbox")
    ?.addEventListener("change", function() {
        setAllVisibleGroupMembersSelected(this.checked);
    });

document
    .getElementById("clearGroupMemberSelectionButton")
    ?.addEventListener("click", clearGroupMemberSelection);

document
    .getElementById("removeSelectedGroupMembersButton")
    ?.addEventListener("click", removeSelectedGroupMembers);

document
    .getElementById("existingContactSearch")
    ?.addEventListener("input", function(event) {
        renderExistingContactPicker(event.target.value);
    });

document
    .getElementById("existingContactsDisclosure")
    ?.addEventListener("toggle", function() {
        if (this.open && !accountContactsLoaded) {
            loadExistingAccountContacts();
        }
    });

document
    .getElementById("selectAllExistingContactsButton")
    ?.addEventListener("click", selectAllExistingContacts);

document
    .getElementById("clearExistingContactsButton")
    ?.addEventListener("click", clearExistingContacts);

document
    .getElementById("downloadCsvTemplateButton")
    ?.addEventListener("click", downloadCsvTemplate);

document
    .getElementById("downloadGroupCsvButton")
    ?.addEventListener("click", downloadCurrentGroupCsv);

document
    .getElementById("saveGroupButton")
    ?.addEventListener("click", saveGroupEditor);

document
    .getElementById("deleteGroupButton")
    ?.addEventListener("click", deleteCurrentGroup);

[
    "closeGroupEditorButton",
    "cancelGroupEditorButton"
].forEach(id => {
    document.getElementById(id)?.addEventListener("click", closeGroupEditor);
});

document
    .getElementById("groupEditorModal")
    ?.addEventListener("click", function(event) {
        if (event.target === event.currentTarget) closeGroupEditor();
    });

document.addEventListener("keydown", function(event) {
    if (document.getElementById("vboDialogRoot")?.classList.contains("show")) return;
    if (event.key === "Escape" &&
        !document.getElementById("groupEditorModal")?.classList.contains("hidden")) {
        closeGroupEditor();
    }
});

setupModeButtons();
setupScheduleFields();
setupScheduleHistory();

loadClientInfo();
loadGroups();
loadTemplates();

async function queueCampaign(data,file=null,digest=''){
 const client=localStorage.getItem('vbonotif_client');
 if(!client||token!==localStorage.getItem('vbonotif_token'))throw Error('Sign in again.');
 const key=await stablePendingKey('vq1:',[client,data,digest]);
 const request_id=localStorage.getItem(key)||crypto.randomUUID();
 localStorage.setItem(key,request_id);
 const form=new FormData();
 form.append('payload',JSON.stringify({...data,request_id}));
 if(file)form.append('file',file,file.name);
 let res,result;
 try{
  res=await fetch(API_BASE+'/whatsapp/inbox/campaigns',{method:'POST',headers:{Authorization:'Bearer '+token},body:form,signal:AbortSignal.timeout(90000)});
  result=await res.json();
 }catch{throw Error('Submission unconfirmed. Check progress or retry the same selection.')}
 if(!res.ok||!result.success)throw Error(typeof result.detail==='string'?result.detail:'Campaign could not be queued.');
 localStorage.removeItem(key);
 const banner=document.getElementById('messageStatus');
 if(data.scheduled_at||result.replay){
  showStatus('Campaign #'+result.schedule_id+(result.replay?' already queued.':' scheduled.'),'success');
  const msg=banner?.textContent;
  setTimeout(()=>{if(banner&&banner.textContent===msg)banner.classList.add('hidden')},3500);
 }else if(banner)banner.classList.add('hidden');
 queueChoice=true;
 watchedJob=data.scheduled_at?0:Number(result.schedule_id);
 switchQueueTab(data.scheduled_at?'upcoming':'now');
 loadScheduleHistory();
 window.dispatchEvent(new Event('vq-refresh'));
}

// Campaigns belong to Send Message only. Paused and future jobs use Schedule History.
const vqVisibleIds=new Set();
function vqSending(j){
 return j.status==='running' && j.pressure!==2 && j.due<=Date.now()/1000;
}
function vqActions(id,status){
 const action=status==='paused'?'resume':'pause';
 return '<div class="vq-actions" data-vq="'+Number(id)+'"><button type="button" data-action="'+action+'">'+(action==='pause'?'Pause':'Resume')+'</button><button type="button" data-action="cancel">Cancel</button></div>';
}
function vqHistoryActions(item){
 if(!item.managed || (vqVisibleIds.has(Number(item.id)) && !document.getElementById("vq-inline")?.hidden) || isScheduleHistory(item))return '';
 return vqActions(item.id,item.status);
}
function vqProgress(j){
 const total=Number(j.total_recipients),done=Number(j.sent_count)+Number(j.failed_count)+Number(j.skips||0)+Number(j.uncertain||0);
 const pct=Math.min(100,Math.floor(100*done/Math.max(1,total)));
 const stats=['Accepted '+j.sent_count,'Pending '+Math.max(0,total-done),'Failed '+j.failed_count];
 if(j.delivered!=null)stats.push('Delivered '+j.delivered);
 if(j.delivery_failed)stats.push('Delivery failed '+j.delivery_failed);
 if(j.skips)stats.push('Skipped '+j.skips);
 if(j.uncertain)stats.push('Review '+j.uncertain);
 return '<div class="vq-row"><div class="vq-content"><div class="vq-line"><strong>Sending messages <span>#'+Number(j.id)+'</span></strong><b>'+done+' / '+total+' &nbsp; '+pct+'%</b></div>'+
 '<div class="vq-track" role="progressbar" aria-label="Messages processed" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pct+'%"></i></div>'+
 '<div class="vq-stats">'+stats.map(s=>'<span>'+escapeHtml(s)+'</span>').join('')+(j.pressure===1?'<span>Reduced speed</span>':'')+'</div></div>'+vqActions(j.id,j.status)+'</div>';
}
(function(){
 const footer=document.querySelector('.send-panel .send-footer');
 if(!footer||!token)return;
 const panel=document.createElement('section');
 panel.id='vq-inline';panel.hidden=true;panel.setAttribute('aria-label','Active sends');
 footer.after(panel);
 const style=document.createElement('style');
 style.textContent=`
 #vq-inline[hidden]{display:none!important}
 #vq-inline{margin:12px 0 0;min-width:0;width:100%;font-variant-numeric:tabular-nums}
 #vq-inline .vq-row{display:flex;align-items:center;gap:16px;padding:10px 0 2px;border-top:1px solid #e3e9e7;flex-wrap:wrap}
 #vq-inline .vq-row+.vq-row{margin-top:10px}
 #vq-inline .vq-content{flex:1 1 300px;min-width:0;max-width:100%}
 #vq-inline .vq-line,#vq-inline .vq-stats,.send-panel .vq-actions{display:flex;align-items:center;flex-wrap:wrap}
 #vq-inline .vq-line{justify-content:space-between;gap:4px 10px;font-size:13px;color:#176d49}
 #vq-inline .vq-line strong span{color:#64748b;font-weight:400;font-size:12px}
 #vq-inline .vq-line b{font-size:12px;white-space:nowrap}
 #vq-inline .vq-track{background:#dcefe6;height:5px;overflow:hidden;border-radius:8px;margin:7px 0 6px}
 #vq-inline .vq-track i{display:block;height:100%;border-radius:inherit;background:var(--vbo-primary,#0d9b62)}
 #vq-inline .vq-stats{gap:3px 12px;color:#526071;font-size:12px;line-height:1.4}
 .send-panel .vq-actions{gap:6px;max-width:100%}
 .send-panel .vq-actions button{font-family:inherit;font-size:12px;font-weight:600;line-height:1.2;color:#176d49;background:#fff;min-height:34px;padding:6px 12px;border-radius:7px;border:1px solid #d4e3dc;cursor:pointer}
 .send-panel .vq-actions button[data-action="cancel"],.send-panel .vq-actions button[data-action="confirm"]{color:#ad3535;border-color:#efdbdb}
 .send-panel .vq-actions button:hover{background:#f4f8f6}
 .send-panel .vq-actions button:disabled{opacity:.55;cursor:wait}
 @media(max-width:600px){
 #vq-inline .vq-row{gap:6px;flex-direction:column;align-items:stretch}
 #vq-inline .vq-content{flex:none;width:100%}
 #vq-inline .vq-actions{justify-content:flex-end}
 .send-panel .vq-actions button{min-height:40px;padding:7px 13px}
 #vq-inline .vq-stats{gap:2px 9px}
 }`;
 document.head.append(style);
 const url=API_BASE+'/whatsapp/inbox/campaigns',headers={Authorization:'Bearer '+token};
 let seq=0,timer,busy=false,signature='',refreshAt=0,confirmId=0,confirmTimer;
 const valid=()=>localStorage.getItem('vbonotif_token')===token;
 const hide=()=>{panel.hidden=true;panel.replaceChildren();delete panel.dataset.last};
 function confirmation(id,keep=false){
  if(!keep)clearTimeout(confirmTimer);confirmId=id;
  for(const bar of document.querySelectorAll('.send-panel .vq-actions')){
   const b=bar.querySelector('[data-action="cancel"],[data-action="confirm"]');
   if(!b)continue;
   const on=Number(bar.dataset.vq)===id;
   b.dataset.action=on?'confirm':'cancel';b.textContent=on?'Confirm cancel':'Cancel';
  }
  if(id&&!keep)confirmTimer=setTimeout(()=>confirmation(0),6000);
 }
 function render(jobs){
  const finished=jobs.some(j=>isScheduleHistory(j)&&vqInfo.has(j.id)&&!isScheduleHistory(vqInfo.get(j.id)));
  vqInfo.clear();
  for(const j of jobs)vqInfo.set(Number(j.id),j);
  const freshIds=new Set(jobs.map(j=>Number(j.id)));
  const stale=allSchedules.filter(j=>j.managed&&!isScheduleHistory(j)&&!freshIds.has(Number(j.id)));
  if(!historyBusy && stale.length && Date.now()>refreshAt){
    refreshAt=Date.now()+20000;
    for(const j of stale)vqInfo.delete(Number(j.id));
    loadScheduleHistory();
  }
  const running=jobs.filter(vqSending);
  vqVisibleIds.clear();for(const j of running)vqVisibleIds.add(j.id);
  const markup=running.map(vqProgress).join('');
  if(panel.dataset.last!==markup){
   const focus=document.activeElement;
   const action=panel.contains(focus)?focus.dataset.action:null;
   const id=action?focus.parentElement.dataset.vq:null;
   panel.innerHTML=markup;panel.dataset.last=markup;
   if(confirmId)confirmation(confirmId,true);
   if(action)panel.querySelector('[data-vq="'+id+'"] [data-action="'+action+'"]')?.focus({preventScroll:true});
  }
  panel.hidden=!running.length;
  for(const row of allSchedules)row.vqInline=false;
  const history=new Map(allSchedules.map(s=>[Number(s.id),s]));
  let missing=false;
  for(const j of jobs){
   const row=history.get(j.id);
   if(!row){if(!isScheduleHistory(j))missing=true;continue}
   Object.assign(row,{vqInline:vqSending(j),status:j.status,sent_count:j.sent_count,failed_count:j.failed_count,error_message:j.error_message,managed:true});
   if(j.pressure===2&&j.status==='running')row.error_message='Waiting for server capacity. Sending will resume automatically.';
  }
  const next=JSON.stringify(jobs.map(j=>[j.id,j.status,j.sent_count,j.failed_count,j.pressure]));
  const watched=jobs.find(j=>j.id===watchedJob);
  if(watched && isScheduleHistory(watched)){
    watchedJob=0;
    switchQueueTab('history');
    loadScheduleHistory([0],true);
  }
  if(!queueChoice && !signature && jobs.some(j=>j.instant&&['pending','running','paused'].includes(j.status)))switchQueueTab('now');
  if(next!==signature){signature=next;if(activeScheduleTab!=='history')renderScheduleHistory();if(confirmId)confirmation(confirmId,true)}
  if(finished&&!historyBusy&&historyStack.length===1)loadScheduleHistory();
  if(!historyBusy&&missing&&Date.now()>refreshAt){refreshAt=Date.now()+3000;loadScheduleHistory()}
 }
 async function poll(){
  clearTimeout(timer);
  const mine=++seq;
  if(!valid()||document.hidden){hide();delete panel.dataset.last;return}
  let wait=15000;
  try{
   const r=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error();
   const {jobs}=await r.json();
   if(mine!==seq||!valid())return;
   render(jobs);
   if(jobs.some(j=>['pending','running'].includes(j.status)&&j.due<=Date.now()/1000+16))wait=3000;
   if(jobs.some(j=>j.status==='pending'&&j.instant&&Date.now()/1000-j.due<4))wait=800;
  }catch{
   if(mine===seq){hide();const box=document.getElementById('scheduleHistoryList');if(box&&allSchedules.some(i=>historyGroup(i)==='unknown'))box.textContent='Queue status unavailable. Refresh before sending again.';signature="";if(allSchedules.some(j=>j.vqInline)){allSchedules.forEach(j=>j.vqInline=false);renderScheduleHistory()}wait=6000}
  }finally{if(mine===seq&&valid())timer=setTimeout(poll,wait)}
 }
 footer.parentElement.addEventListener('click',async e=>{
  const btn=e.target.closest('.vq-actions button');
  if(!btn||busy||!valid())return;
  const id=Number(btn.parentElement.dataset.vq),action=btn.dataset.action;
  if(action==='cancel'){confirmation(id);return}
  if(action==='confirm'&&confirmId!==id)return;
  confirmation(0);busy=true;btn.disabled=true;
  try{
   const r=await fetch(url+'/'+id+'/'+(action==='confirm'?'cancel':action),{method:'POST',headers,signal:AbortSignal.timeout(15000)});
   if(!r.ok){const data=await r.json();throw Error(typeof data.detail==='string'?data.detail:'Check campaign status.')}
  }catch(err){showStatus(err.message||'Check campaign status.','error')}
  finally{btn.disabled=false;busy=false;await poll()}
 });
 window.addEventListener('vq-refresh',poll);
 window.addEventListener('storage',poll);
 document.addEventListener('visibilitychange',poll);
 poll();
})();
