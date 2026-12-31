document.addEventListener("DOMContentLoaded", () => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const page = $("#offers-page");
  if (!page) return;

  const dateTimeDisplay = $("#offers-page-date-time");
  if (dateTimeDisplay) {
    const updatePageDateTime = () => {
      dateTimeDisplay.textContent = new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(new Date());
    };
    updatePageDateTime();
    window.setInterval(updatePageDateTime, 60 * 1000);
  }

  const tabs = $$(".ob-tab");
  const panels = $$(".ob-panel");
  const search = $("#ob-search");
  const modeFilter = $("#offer-mode-filter");
  const submitBidModal = $("#submit-bid-modal");
  const requestModal = $("#request-modal");
  const bidDetailsModal = $("#bid-details-modal");
  const withdrawBidModal = $("#withdraw-bid-modal");
  const acceptedDetailsModal = $("#accepted-details-modal");
  const acceptedUpdateStatusModal = $("#accepted-update-status-modal");
  const startConsultationModal = $("#start-consultation-modal");
  const completedDetailsModal = $("#completed-details-modal");
  const appointmentDetailsModal = $("#appointment-details-modal");
  const successModal = $("#bid-success-modal");
  const csrfToken = $('#bid-csrf input[name="csrfmiddlewaretoken"]').value;
  const pageState = {
    "new-requests": { page: 1, size: 8 },
    "my-bids": { page: 1, size: 8 },
    accepted: { page: 1, size: 8 },
    rejected: { page: 1, size: 8 },
  };
  const state = {
    activeTab: "new-requests",
    data: null,
    selectedRequest: null,
    selectedBid: null,
    selectedAccepted: null,
    acceptedStatusPreview: null,
    selectedCompleted: null,
    savedBidId: null,
    editingBid: null,
    saving: false,
  };

  const escapeHtml = (value) =>
    String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);
  const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const titleCase = (value) => String(value || "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const csrfHeaders = { "X-CSRFToken": csrfToken };
  const syncAutoBidSettings = (enabled, pending = false) => {
    document.dispatchEvent(new CustomEvent("medocr:auto-bid-state", {
      detail: { enabled: Boolean(enabled), pending },
    }));
  };

  function showError(message, target = $("#offers-error")) {
    target.textContent = message;
    target.classList.remove("hidden");
  }

  function hideError(target) {
    target.textContent = "";
    target.classList.add("hidden");
  }

  function showModal(modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }

  function closeModal(modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }

  function setTab(name) {
    state.activeTab = name;
    closeAllRowMenus();
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.dataset.on = String(active);
      tab.classList.toggle("border-shazam-blue", active);
      tab.classList.toggle("text-shazam-blue", active);
      tab.classList.toggle("border-transparent", !active);
      tab.classList.toggle("text-east-bay", !active);
      tab.classList.toggle("font-bold", active);
      const badge = $("[data-badge]", tab);
      if (badge) {
        badge.classList.toggle("bg-shazam-blue", active);
        badge.classList.toggle("text-white", active);
        badge.classList.toggle("bg-white2", !active);
        badge.classList.toggle("text-east-bay", !active);
      }
    });
    panels.forEach((panel) => panel.classList.toggle("hidden", panel.id !== `tab-${name}`));
    $("#list-controls").classList.toggle("hidden", name === "auto-bid");
    const tabsSection = $("#offers-tabs-section");
    if (tabsSection) {
      tabsSection.classList.toggle("pb-6", name !== "auto-bid");
      tabsSection.classList.toggle("pb-5", name === "auto-bid");
    }
    applyFilters();
  }

  function currentRows() {
    if (!state.data) return [];
    return {
      "new-requests": state.data.requests || [],
      "my-bids": state.data.my_bids || [],
      accepted: state.data.accepted || [],
      rejected: state.data.rejected || [],
    }[state.activeTab] || [];
  }

  function rowMatches(item) {
    const query = search.value.trim().toLowerCase();
    const dateFrom = $("#offer-date-from").value;
    const dateTo = $("#offer-date-to").value;
    const priceMin = $("#offer-price-min").value;
    const priceMax = $("#offer-price-max").value;
    const amount = Number(
      state.activeTab === "new-requests" ? item.budget : item.total_bid_amount,
    );
    const date = item.proposal_date || item.scheduled_date;
    const mode = item.proposal_mode || item.consultation_mode;
    return (
      (!query || `${item.request_id} ${item.patient_name} ${item.purpose}`.toLowerCase().includes(query)) &&
      (!modeFilter.value || mode === modeFilter.value) &&
      (!$("#offer-urgency").value || titleCase(item.service_type) === $("#offer-urgency").value) &&
      (!dateFrom || !date || date >= dateFrom) &&
      (!dateTo || !date || date <= dateTo) &&
      (priceMin === "" || amount >= Number(priceMin)) &&
      (priceMax === "" || amount <= Number(priceMax))
    );
  }

  function emptyRow(colspan, message) {
    return `<tr><td colspan="${colspan}" class="px-4 py-10 text-center text-sm text-ashy-blue">${escapeHtml(message)}</td></tr>`;
  }

  function closeRowMenu(menu) {
    if (!menu) return;
    menu.classList.add("hidden");
  }
  function closeAllRowMenus(except = null) {
    $$("[data-row-menu]").forEach((menu) => {
      if (menu !== except) closeRowMenu(menu);
    });
    $$("[data-row-menu-trigger]").forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
  }
  function openRowMenu(trigger) {
    const wrapper = trigger.closest("[data-row-actions]");
    const menu = wrapper ? $("[data-row-menu]", wrapper) : null;
    if (!menu) return;
    const isOpening = menu.classList.contains("hidden");
    closeAllRowMenus();
    if (!isOpening) return;
    menu.classList.remove("hidden");
    trigger.setAttribute("aria-expanded", "true");
  }
  function actionDropdown(items) {
    const buttons = items.map(({ action, id, label, danger = false, disabled = false }) => `
      <button
        type="button"
        data-action="${action}"
        data-id="${id}"
        ${disabled ? "disabled" : ""}
        class="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium ${danger ? "text-strong-red hover:bg-soft-pink" : "text-dark-black hover:bg-alice-blue1"} disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >${escapeHtml(label)}</button>
    `).join("");
    return `<div class="relative inline-block" data-row-actions>
      <button type="button" data-row-menu-trigger aria-expanded="false" aria-label="Row actions" class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-east-bay hover:bg-alice-blue1 cursor-pointer">
        <span class="material-symbols-outlined text-xl">more_horiz</span>
      </button>
      <div data-row-menu class="hidden absolute right-0 top-full z-50 mt-1 w-40 rounded-xl border border-kyc-medium-gray bg-white p-1.5 text-left shadow-lg">
        ${buttons}
      </div>
    </div>`;
  }

  function patientCell(name, detail = "") {
    const safeName = String(name || "").trim() || "Patient";
    const initials = safeName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase() || "?";
    return `<div class="mx-auto flex w-40 max-w-full items-center gap-2.5 text-left">
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-shazam-blue text-xs font-semibold text-white">${escapeHtml(initials)}</span>
        <div class="min-w-0 flex-1 leading-snug">
          <span class="block ${detail ? "line-clamp-1" : "line-clamp-2"} break-words text-sm font-semibold text-dark-black" title="${escapeHtml(safeName)}">${escapeHtml(safeName)}</span>
          ${detail ? `<span class="block line-clamp-1 break-words text-xs text-ashy-blue" title="${escapeHtml(detail)}">${escapeHtml(detail)}</span>` : ""}
        </div>
    </div>`;
  }

  function dateTimeCell(value) {
    const raw = String(value || "").trim();
    if (!raw) return `<span class="text-dark-gray">Not specified</span>`;
    const commaIdx = raw.indexOf(",");
    if (commaIdx !== -1) {
      const datePart = raw.slice(0, commaIdx).trim();
      const timePart = raw.slice(commaIdx + 1).trim();
      if (datePart && timePart) {
        return `<div class="inline-flex flex-col items-center leading-snug">
          <span class="whitespace-nowrap text-dark-black">${escapeHtml(datePart)}</span>
          <span class="whitespace-nowrap text-xs text-ashy-blue">${escapeHtml(timePart)}</span>
        </div>`;
      }
    }
    return `<span class="mx-auto block max-w-36 line-clamp-2 leading-snug text-dark-gray">${escapeHtml(raw)}</span>`;
  }

  function visitTypeBadge(mode) {
    const label = titleCase(mode);
    const normalized = String(mode || "").toLowerCase();
    const color = normalized.includes("clinic")
      ? "bg-green-call text-green-dark"
      : normalized.includes("home")
        ? "bg-peach text-burnt-orange"
        : "bg-alice-blue1 text-shazam-blue";
    return `<span class="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}">${escapeHtml(label || "Not specified")}</span>`;
  }

  function statusBadge(status) {
    const normalized = String(status || "").toLowerCase();
    const colors = {
      pending: "bg-peach1 text-golden-yellow",
      new: "bg-soft-peach1 text-burnt-orange1",
      accepted: "bg-green-call text-kyc-green1",
      won: "bg-light-mint-green text-kyc-green",
      completed: "bg-light-mint-green text-green-dark",
      rejected: "bg-soft-pink1 text-strong-red1",
      cancelled: "bg-white2 text-cloud-burst-1",
      expired: "bg-soft-pink1 text-strong-red1",
    };
    const color = colors[normalized] || "bg-very-light-gray text-dark-gray";
    return `<span class="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}">${escapeHtml(titleCase(status))}</span>`;
  }

  function serviceBadge(service) {
    const normalized = String(service || "").toLowerCase();
    const isPriority = normalized.includes("emergency") || normalized.includes("quick");
    const color = isPriority
      ? "bg-soft-pink text-strong-red"
      : "bg-alice-blue1 text-shazam-blue";
    const label = normalized.includes("emergency") ? "Quick Service" : (normalized ? "Regular Service" : "Standard");
    return `<span class="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}">${escapeHtml(label)}</span>`;
  }

  function clockTime(value) {
    const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ""));
    if (!match) return value || "Not specified";
    const hour = Number(match[1]);
    return `${hour % 12 || 12}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
  }

  function paginateRows(tabName, rows) {
    const p = pageState[tabName] || (pageState[tabName] = { page: 1, size: 8 });
    const total = rows.length;
    const pageCount = Math.max(1, Math.ceil(total / p.size));
    p.page = Math.min(Math.max(1, p.page), pageCount);
    const start = (p.page - 1) * p.size;
    const end = Math.min(start + p.size, total);
    const footer = $(`[data-pagination="${tabName}"]`);
    if (footer) {
      const showing = $(".ob-showing", footer);
      if (showing) {
        showing.textContent = total ? `Showing ${start + 1}-${end} of ${total}` : "Showing 0 of 0";
      }
      const label = $(`[data-page-label="${tabName}"]`, footer);
      if (label) label.textContent = `${p.page}/${pageCount}`;
      const prev = $(`[data-page-prev="${tabName}"]`, footer);
      if (prev) prev.disabled = p.page <= 1;
      const next = $(`[data-page-next="${tabName}"]`, footer);
      if (next) next.disabled = p.page >= pageCount;
    }
    return rows.slice(start, end);
  }

  function renderRequests() {
    const allRows = (state.data.requests || []).filter(rowMatches);
    const rows = paginateRows("new-requests", allRows);
    $("#requests-body").innerHTML = rows.length ? rows.map((item) => `
      <tr data-id="${item.id}" class="h-16 hover:bg-frosted-cloud">
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-shazam-blue">${escapeHtml(item.request_id)}</td>
        <td class="px-3 py-3 align-middle text-center">${patientCell(item.patient_name, item.health_issue || item.purpose)}</td>
        <td class="px-3 py-3 align-middle"><span class="mx-auto block max-w-36 line-clamp-2 break-words leading-snug text-dark-black" title="${escapeHtml(item.health_issue)}">${escapeHtml(item.health_issue)}</span></td>
        <td class="px-3 py-3 align-middle">${dateTimeCell(item.requested_at)}</td>
        <td class="px-3 py-3 align-middle">${visitTypeBadge(item.consultation_mode)}</td>
        <td class="px-3 py-3 align-middle">${serviceBadge(item.service_type)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-shazam-blue">${money(item.budget)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle text-dark-gray">${escapeHtml(clockTime(item.scheduled_time))}</td>
        <td class="px-3 py-3 align-middle">${statusBadge(item.status === "Pending" ? "New" : item.status)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle">
          ${actionDropdown([
            { action: "view-request-bid", id: item.id, label: "View Bid" },
            { action: "open-submit-bid", id: item.id, label: "Submit Bid" },
          ])}
        </td>
      </tr>`).join("") : emptyRow(10, "No matching open requests.");
  }

  function renderMyBids() {
    const allRows = (state.data.my_bids || []).filter(rowMatches);
    const rows = paginateRows("my-bids", allRows);
    $("#my-bids-body").innerHTML = rows.length ? rows.map((item) => `
      <tr data-id="${item.bid_id}" class="h-16 hover:bg-frosted-cloud">
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-dark-black">${escapeHtml(item.bid_number)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-shazam-blue">${escapeHtml(item.request_id)}</td>
        <td class="px-3 py-3 align-middle text-center">${patientCell(item.patient_name, item.health_issue || item.purpose)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-dark-black">${money(item.total_bid_amount)}</td>
        <td class="px-3 py-3 align-middle">${visitTypeBadge(item.proposal_mode)}</td>
        <td class="px-3 py-3 align-middle">${dateTimeCell(item.submitted_at)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle text-dark-black">${money(item.budget)}</td>
        <td class="px-3 py-3 align-middle">${statusBadge(item.bid_status)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle">
          ${actionDropdown([
            { action: "view-bid", id: item.bid_id, label: "View Bid" },
            { action: "withdraw-bid", id: item.bid_id, label: "Withdraw Bid", danger: true, disabled: !item.is_editable },
          ])}
        </td>
      </tr>`).join("") : emptyRow(9, "No matching bids.");
  }

  function renderAccepted() {
    const allRows = (state.data.accepted || []).filter(rowMatches);
    const rows = paginateRows("accepted", allRows);
    $("#accepted-body").innerHTML = rows.length ? rows.map((item) => `
      <tr data-id="${item.bid_id}" class="h-16 hover:bg-frosted-cloud">
        <td class="px-3 py-3 align-middle text-center"><div class="mx-auto max-w-44 leading-snug"><span class="block line-clamp-1 font-semibold text-dark-black" title="${escapeHtml(item.purpose)}">${escapeHtml(item.purpose)}</span><span class="block line-clamp-1 text-xs text-ashy-blue" title="${escapeHtml(item.patient_name)}">${escapeHtml(item.patient_name)}</span></div></td>
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-dark-black">${money(item.total_bid_amount)}</td>
        <td class="px-3 py-3 align-middle">${visitTypeBadge(item.proposal_mode)}</td>
        <td class="px-3 py-3 align-middle">${dateTimeCell(item.proposed_at || item.scheduled_at)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-dark-black">${money(item.budget)}</td>
        <td class="px-3 py-3 align-middle">${statusBadge(item.bid_status)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle">
          ${actionDropdown([
            { action: "view-accepted", id: item.bid_id, label: "View Details" },
            { action: "update-accepted-status", id: item.bid_id, label: "Update Status" },
          ])}
        </td>
      </tr>`).join("") : emptyRow(7, "No matching accepted bids.");
  }

  function renderRejected() {
    const allRows = (state.data.rejected || []).filter(rowMatches);
    const rows = paginateRows("rejected", allRows);
    $("#rejected-body").innerHTML = rows.length ? rows.map((item) => `
      <tr data-id="${item.bid_id}" class="h-16 hover:bg-frosted-cloud">
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-dark-black">${escapeHtml(item.bid_number)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-shazam-blue">${escapeHtml(item.request_id)}</td>
        <td class="px-3 py-3 align-middle text-center">${patientCell(item.patient_name, item.health_issue || item.purpose)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle font-semibold text-dark-black">${money(item.total_bid_amount)}</td>
        <td class="px-3 py-3 align-middle">${visitTypeBadge(item.proposal_mode)}</td>
        <td class="px-3 py-3 align-middle">${dateTimeCell(item.submitted_at)}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle text-dark-black">${money(item.budget)}</td>
        <td class="px-3 py-3 align-middle">${statusBadge("rejected")}</td>
        <td class="whitespace-nowrap px-3 py-3 align-middle">
          ${actionDropdown([
            { action: "view-rejected-bid", id: item.bid_id, label: "View Bid" },
          ])}
        </td>
      </tr>`).join("") : emptyRow(9, "No matching rejected bids.");
  }

  function renderCounts() {
    Object.entries(state.data.counts).forEach(([name, count]) => {
      const tabName = name === "new_requests" ? "new-requests" : name.replaceAll("_", "-");
      const badge = $(`.ob-tab[data-tab="${tabName}"] [data-badge]`);
      if (badge) badge.textContent = String(count);
    });
    Object.entries(state.data.stats).forEach(([name, value]) => {
      const target = $(`[data-stat="${name}"]`);
      if (target) target.textContent = name === "completed_amount" ? money(value) : String(value);
    });
  }

  function renderAll() {
    renderCounts();
    renderRequests();
    renderMyBids();
    renderAccepted();
    renderRejected();
    populateModeFilters();
  }

  function populateModeFilters() {
    const previous = modeFilter.value;
    const modes = new Set(state.data.available_modes);
    ["requests", "my_bids", "accepted", "rejected"].forEach((key) => {
      (state.data[key] || []).forEach((item) => {
        const mode = item.proposal_mode || item.consultation_mode;
        if (mode) modes.add(mode);
      });
    });
    modeFilter.innerHTML = '<option value="">All visit types</option>' +
      Array.from(modes).sort().map((mode) =>
        `<option value="${escapeHtml(mode)}">${escapeHtml(titleCase(mode))}</option>`
      ).join("");
    if (modes.has(previous)) modeFilter.value = previous;
  }

  function applyFilters() {
    if (!state.data) return;
    renderRequests();
    renderMyBids();
    renderAccepted();
    renderRejected();
  }

  async function loadOffers() {
    state.data = null;
    $$("[data-badge]").forEach((badge) => {
      badge.textContent = "—";
    });
    $$("[data-stat]").forEach((stat) => {
      stat.textContent = "—";
    });
    $("#requests-body").innerHTML = "";
    $("#my-bids-body").innerHTML = "";
    $("#accepted-body").innerHTML = "";
    $("#rejected-body").innerHTML = "";
    $("#offers-loading").classList.remove("hidden");
    hideError($("#offers-error"));
    try {
      const response = await fetch(page.dataset.dataUrl, {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.message || "Unable to load offers and bids.");
      }
      state.data = payload;
      document.dispatchEvent(new CustomEvent("medocr:doctor-offers-loaded", {
        detail: { requests: payload.requests || [] },
      }));
      renderAll();
      $("#autobid-toggle").checked = payload.auto_bid_enabled;
      $("#autobid-label").textContent = `Auto Bid: ${payload.auto_bid_enabled ? "On" : "Off"}`;
      syncAutoBidSettings(payload.auto_bid_enabled);
    } catch (error) {
      showError(error.message || "Unable to load offers and bids.");
    } finally {
      $("#offers-loading").classList.add("hidden");
    }
  }

  function fillModeOptions(selectedMode, select = $("#bid-mode")) {
    if (!select) return;
    const modes = new Set(state.data.available_modes);
    if (selectedMode) modes.add(selectedMode);
    select.innerHTML = '<option value="">Select visit type</option>' +
      Array.from(modes).sort().map((mode) =>
        `<option value="${escapeHtml(mode)}">${escapeHtml(titleCase(mode))}</option>`
      ).join("");
    if (selectedMode) {
      const matching = Array.from(select.options).find(
        (option) => option.value.toLowerCase() === selectedMode.toLowerCase(),
      );
      if (matching) select.value = matching.value;
    }
  }

  function showSubmitBidStep(step) {
    const isReview = step === "review";
    $("#sb-modal-title").textContent = isReview ? "Review Your Bid" : "Submit Your Bid";
    $("#submit-bid-step-1").classList.toggle("hidden", isReview);
    $("#submit-bid-step-2").classList.toggle("hidden", !isReview);
    $("#sb-footer-step-1").classList.toggle("hidden", isReview);
    $("#sb-footer-step-2").classList.toggle("hidden", !isReview);
    $$(".sb-step-tab").forEach((btn) => {
      const active = btn.dataset.sbStep === step;
      btn.classList.toggle("border-shazam-blue", active);
      btn.classList.toggle("text-shazam-blue", active);
      btn.classList.toggle("font-semibold", active);
      btn.classList.toggle("border-transparent", !active);
      btn.classList.toggle("text-east-bay", !active);
    });
  }

  function openSubmitBid(item) {
    state.selectedRequest = item;
    state.editingBid = null;
    $("#sb-req-header").textContent = `${item.request_id} · ${item.patient_name}`;
    $("#sb-req-purpose").textContent = item.health_issue || item.purpose || "Consultation";
    $("#sb-req-meta").textContent = `Patient budget: ${money(item.budget)} · ${titleCase(item.consultation_mode) || "Clinic Visit"}`;
    $("#sb-fee").value = item.budget ? Number(item.budget) : "";
    fillModeOptions(item.consultation_mode, $("#sb-mode"));
    $("#sb-date").value = item.scheduled_date || "";
    $("#sb-time").value = item.scheduled_time || "";
    $("#sb-note").value = "";
    $("#sb-reviewed").checked = false;
    $("#sb-submit-btn").disabled = false;
    $("#sb-submit-btn").textContent = "Submit Bid";
    hideError($("#sb-form-error"));
    hideError($("#sb-review-error"));
    showSubmitBidStep("details");
    showModal(submitBidModal);
  }

  function reviewSubmitBid() {
    const fields = [$("#sb-fee"), $("#sb-mode"), $("#sb-date"), $("#sb-time")];
    const invalid = fields.find((f) => !f.reportValidity());
    if (invalid) return;
    $("#sb-review-fee").textContent = money($("#sb-fee").value);
    $("#sb-review-mode").textContent = titleCase($("#sb-mode").value);
    $("#sb-review-budget").textContent = money(state.selectedRequest.budget);
    $("#sb-review-time").textContent = `${$("#sb-date").value} · ${clockTime($("#sb-time").value)}`;
    $("#sb-review-note").textContent = $("#sb-note").value.trim() || "—";
    hideError($("#sb-form-error"));
    hideError($("#sb-review-error"));
    showSubmitBidStep("review");
  }

  async function submitNewBid() {
    if (state.saving) return;
    if (!$("#sb-reviewed").checked) {
      showError("Please confirm that you reviewed this offer and your availability.", $("#sb-review-error"));
      return;
    }
    state.saving = true;
    const submitBtn = $("#sb-submit-btn");
    submitBtn.disabled = true;
    submitBtn.textContent = "Submitting…";
    hideError($("#sb-review-error"));
    const formData = new FormData();
    formData.set("appointment_id", String(state.selectedRequest.id));
    formData.set("service_charges", $("#sb-fee").value);
    formData.set("consultation_mode", $("#sb-mode").value);
    formData.set("proposed_date", $("#sb-date").value);
    formData.set("proposed_time", $("#sb-time").value);
    formData.set("note_to_patient", $("#sb-note").value.trim());
    formData.set("reviewed", "true");
    try {
      const response = await fetch(page.dataset.bidUrl, {
        method: "POST",
        headers: csrfHeaders,
        body: formData,
        credentials: "same-origin",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.message || "Unable to submit this bid.");
      }
      const savedBidId = payload.bid && payload.bid.bid_id;
      if (!savedBidId) {
        throw new Error("Bid was saved but its ID was not returned.");
      }
      state.savedBidId = Number(savedBidId);
      $("#bid-success-number").textContent = `Bid ID: BID-${savedBidId}`;
      closeModal(submitBidModal);
      await loadOffers();
      showModal(successModal);
    } catch (error) {
      showError(error.message || "Unable to submit this bid.", $("#sb-review-error"));
    } finally {
      state.saving = false;
      submitBtn.disabled = false;
      submitBtn.textContent = "Submit Bid";
    }
  }

  function showRequestStep(step) {
    const review = step === "review";
    $("#request-modal-title").textContent = review
      ? "Review Details"
      : state.editingBid ? "Update Your Bid" : "Request Details";
    $("#request-details-panel").classList.toggle("hidden", review);
    $("#review-details-panel").classList.toggle("hidden", !review);
    $("#review-bid").classList.toggle("hidden", review);
    $("#review-footer-actions").classList.toggle("hidden", !review);
    $$(".request-step").forEach((button) => {
      const active = button.dataset.requestStep === step;
      button.classList.toggle("border-shazam-blue", active);
      button.classList.toggle("text-shazam-blue", active);
      button.classList.toggle("font-semibold", active);
      button.classList.toggle("border-transparent", !active);
      button.classList.toggle("text-east-bay", !active);
    });
  }

  function openRequest(item, bid = null) {
    state.selectedRequest = item;
    state.editingBid = bid;
    $("#request-modal-title").textContent = bid ? "Update Your Bid" : "Request Details";
    $("#request-modal-subtitle").textContent = bid
      ? `${item.request_id} · ${item.patient_name}`
      : "";
    $("#request-patient").textContent = item.patient_name;
    $("#request-purpose").textContent = item.purpose;
    $("#request-budget").textContent = money(item.budget);
    $("#request-visit-type").textContent = titleCase(item.consultation_mode);
    $("#bid-fee").value = bid ? bid.service_charges : "";
    fillModeOptions(bid ? bid.proposal_mode : item.consultation_mode);
    $("#bid-date").value = bid ? bid.proposal_date : item.scheduled_date;
    $("#bid-time").value = bid ? bid.proposal_time : item.scheduled_time;
    $("#bid-note").value = bid ? bid.note_to_patient : "";
    $("#bid-reviewed").checked = false;
    $("#save-bid").disabled = false;
    $("#save-bid").textContent = "Save Updated Bid";
    hideError($("#request-form-error"));
    hideError($("#review-form-error"));
    showRequestStep("request");
    showModal(requestModal);
  }

  function reviewRequest() {
    const formFields = [$("#bid-fee"), $("#bid-mode"), $("#bid-date"), $("#bid-time")];
    const invalid = formFields.find((field) => !field.reportValidity());
    if (invalid) return;
    $("#review-request-patient").textContent =
      `${state.selectedRequest.request_id} · ${state.selectedRequest.username}`;
    $("#review-request-purpose").textContent =
      `${titleCase(state.selectedRequest.service_type)} / ${state.selectedRequest.purpose}`;
    $("#review-fee").textContent = money($("#bid-fee").value);
    $("#review-mode").textContent = titleCase($("#bid-mode").value);
    $("#review-budget").textContent = money(state.selectedRequest.budget);
    $("#review-time").textContent =
      `${$("#bid-date").value} · ${$("#bid-time").value}`;
    $("#review-note").textContent = $("#bid-note").value.trim() || "—";
    hideError($("#request-form-error"));
    hideError($("#review-form-error"));
    showRequestStep("review");
  }

  function setBidDetailsTab(tabName) {
    $$("[data-bid-tab]").forEach((tab) => {
      const active = tab.dataset.bidTab === tabName;
      tab.setAttribute("aria-selected", String(active));
      tab.classList.toggle("border-shazam-blue", active);
      tab.classList.toggle("text-shazam-blue", active);
      tab.classList.toggle("font-semibold", active);
      tab.classList.toggle("border-transparent", !active);
      tab.classList.toggle("text-east-bay", !active);
    });
    $$("[data-bid-panel]").forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.bidPanel !== tabName);
    });
    const activity = tabName === "activity";
    $("#bid-standard-footer-actions").classList.toggle("hidden", activity);
    $("#bid-activity-footer-actions").classList.toggle("hidden", !activity);
  }

  function openBidDetails(item) {
    const hasBid = item.bid_id !== undefined && item.bid_id !== null;
    const status = String(item.bid_status || "").toLowerCase();
    state.selectedBid = item;
    const patientName = item.username || item.patient_name || "Patient";
    const initials = patientName.trim().split(/\s+/).slice(0, 2)
      .map((part) => part.charAt(0)).join("").toUpperCase() || "?";
    $("#details-patient-initials").textContent = initials;
    const statusBadgeEl = $("#details-status-badge");
    const bannerEl = $("#details-status-banner");
    if (statusBadgeEl) {
      const badgeStyles = {
        accepted: ["Won", "bg-light-mint-green px-4 py-2 rounded-full text-kyc-green text-sm font-semibold"],
        pending: ["Pending", "bg-peach px-4 py-2 rounded-full text-burnt-orange text-sm font-semibold"],
        rejected: ["Rejected", "bg-soft-pink px-4 py-2 rounded-full text-strong-red text-sm font-semibold"],
        cancelled: ["Cancelled", "bg-very-light-gray px-4 py-2 rounded-full text-dark-gray text-sm font-semibold"],
        expired: ["Expired", "bg-soft-pink px-4 py-2 rounded-full text-strong-red text-sm font-semibold"],
      };
      const [label, cls] = badgeStyles[status] || ["Pending", "bg-peach px-4 py-2 rounded-full text-burnt-orange text-sm font-semibold"];
      statusBadgeEl.textContent = label;
      statusBadgeEl.className = cls;
    }
    if (bannerEl) {
      if (status === "rejected") {
        bannerEl.textContent = "This bid was rejected by the patient.";
        bannerEl.className = "bg-soft-pink w-full rounded-xl border border-soft-coral text-strong-red text-sm font-normal mt-3 py-3 flex items-center px-3";
      } else if (status === "pending") {
        bannerEl.textContent = "Your bid has been submitted and is awaiting the patient's decision.";
        bannerEl.className = "bg-alice-blue1 w-full rounded-xl border border-pale-blue1 text-shazam-blue text-sm font-normal mt-3 py-3 flex items-center px-3";
      } else {
        bannerEl.textContent = "The sample patient accepted your offer. View the linked appointment for confirmation details.";
        bannerEl.className = "bg-white w-full rounded-xl border border-kyc-green text-kyc-green text-sm font-normal mt-3 py-3 flex items-center px-3";
      }
    }
    $("#details-bid-id").textContent = item.bid_number || (hasBid ? `BID-${item.bid_id}` : "Not available");
    $("#details-request-id").textContent = item.request_id || "Not available";
    $("#details-user-name").textContent = item.username || item.patient_name || "Not available";
    $("#details-requirement").textContent = item.purpose || "—";
    $("#details-amount").textContent = hasBid && item.total_bid_amount != null
      ? money(item.total_bid_amount)
      : "Not available";
    $("#details-budget").textContent = item.budget != null
      ? money(item.budget)
      : "Not available";
    $("#details-mode").textContent =
      titleCase(item.proposal_mode || item.consultation_mode) || "Not available";
    $("#details-appointment").textContent = hasBid
      ? item.proposed_at || item.scheduled_at || "Not available"
      : "Not proposed";
    $("#details-submitted").textContent = hasBid
      ? item.submitted_at || "Not available"
      : "Not submitted";
    $("#details-consultation-fee").textContent =
      hasBid && item.service_charges != null ? money(item.service_charges) : "Not available";
    $("#details-service-mode").textContent = hasBid
      ? titleCase(item.proposal_mode || item.consultation_mode) || "Not available"
      : "Not proposed";
    $("#details-proposed-date").textContent = hasBid
      ? item.proposal_date || item.scheduled_date || "Not available"
      : "Not proposed";
    $("#details-note").textContent = hasBid
      ? item.note_to_patient || "—"
      : "No bid has been submitted.";
    $("#activity-submitted-title").textContent = hasBid
      ? "Bid Submitted"
      : "No Bid Submitted";
    $("#activity-submitted-at").textContent = hasBid
      ? item.submitted_at || "Submission date unavailable"
      : "No bid activity is recorded for this request.";
    $("#activity-outcome").textContent = !hasBid
      ? "No bid submitted"
      : status === "pending" ? "Pending Decision" : titleCase(item.bid_status);
    $("#bid-activity-message").textContent = "";
    $("#bid-activity-message").classList.add("hidden");
    const editable = hasBid && status === "pending" && item.is_editable;
    const footerEl = $("#bid-details-footer");
    if (footerEl) footerEl.classList.toggle("hidden", !editable);
    $$("[data-bid-details-action='withdraw']").forEach((btn) => {
      btn.disabled = !editable;
      btn.classList.toggle("hidden", !editable);
    });
    $$("[data-bid-details-action='edit']").forEach((btn) => {
      btn.disabled = !editable;
      btn.classList.toggle("hidden", !editable);
    });
    setBidDetailsTab("overview");
    showModal(bidDetailsModal);
  }

  function syncAcceptedStatusControls() {
    $$('input[name="accepted-next-status"]').forEach((input) => {
      const label = input.closest("label");
      label.classList.toggle("border-pale-blue1", input.checked);
      label.classList.toggle("bg-alice-blue1", input.checked);
      label.classList.toggle("border-kyc-medium-gray", !input.checked);
      label.classList.toggle("bg-white", !input.checked);
    });
    $$('input[name="accepted-arrival-time"]').forEach((input) => {
      const label = input.closest("label");
      label.classList.toggle("border-shazam-blue", input.checked);
      label.classList.toggle("bg-alice-blue1", input.checked);
      label.classList.toggle("text-shazam-blue", input.checked);
      label.classList.toggle("border-kyc-medium-gray", !input.checked);
      label.classList.toggle("bg-white", !input.checked);
      label.classList.toggle("text-dark-black", !input.checked);
    });
    const selectedStatus = $('input[name="accepted-next-status"]:checked');
    if (selectedStatus) {
      $("#accepted-confirm-status").textContent = selectedStatus.value === "Start Consultation"
        ? "Start Consultation"
        : `Confirm ${selectedStatus.value}`;
    }
  }

  function openAcceptedDetails(item) {
    const patientName = item.patient_name || "Patient";
    const initials = patientName.trim().split(/\s+/).slice(0, 2)
      .map((part) => part.charAt(0)).join("").toUpperCase();
    state.selectedAccepted = item;
    $("#accepted-modal-request-id").textContent = item.request_id || "Request ID unavailable";
    $("#accepted-patient-initials").textContent = initials || "?";
    $("#accepted-patient-name").textContent = patientName;
    const contextText = [item.speciality, item.location].filter(Boolean).join(" · ") || "Appointment details";
    $("#accepted-patient-context").innerHTML = `<span class="material-symbols-outlined text-sm text-shazam-blue">location_on</span><span>${escapeHtml(contextText)}</span>`;
    $("#accepted-primary").textContent = item.health_issue || item.purpose || "Not specified";
    $("#accepted-purpose").textContent = item.health_issue || item.purpose || "Not specified";
    $("#accepted-visit-type").textContent =
      titleCase(item.proposal_mode || item.consultation_mode) || "Not specified";
    const statusPreview = state.acceptedStatusPreview;
    const displayedStatus = statusPreview && statusPreview.bidId === item.bid_id
      ? statusPreview.status
      : item.status || item.bid_status;
    $("#accepted-status").textContent = titleCase(displayedStatus) || "Accepted";
    $("#accepted-appointment-time").textContent =
      item.proposed_at || item.scheduled_at || "Not specified";
    $("#accepted-patient-budget").textContent =
      item.budget == null ? "Not available" : money(item.budget);
    $("#accepted-location").textContent = item.location || "Not specified";
    $("#accepted-total-bid").textContent =
      item.total_bid_amount == null ? "Not available" : money(item.total_bid_amount);
    $("#accepted-time-left").textContent = timeUntilAppointment(item);
    $("#accepted-on").textContent = item.accepted_at || "Date unavailable";
    $("#accepted-progress-request").textContent = item.requested_at || "Date unavailable";
    $("#accepted-progress-bid").textContent = item.submitted_at || "Date unavailable";
    $("#accepted-progress-accepted").textContent = item.accepted_at || "Date unavailable";
    $("#accepted-progress-scheduled").textContent =
      item.proposed_at || item.scheduled_at || "Pending";
    const contactLink = $("#accepted-contact-customer");
    contactLink.href = "#";
    contactLink.setAttribute("aria-disabled", "true");
    contactLink.classList.add("pointer-events-none", "opacity-50");
    hideError($("#accepted-contact-error"));
    showModal(acceptedDetailsModal);
    fetchAppointmentDetails(item).then((appointment) => {
      if (state.selectedAccepted.bid_id !== item.bid_id) return;
      const phone = String(appointment.phone || "").replace(/[^\d+]/g, "");
      if (!phone) {
        showError("Customer phone number is unavailable.", $("#accepted-contact-error"));
        return;
      }
      contactLink.href = `tel:${phone}`;
      contactLink.setAttribute("aria-disabled", "false");
      contactLink.classList.remove("pointer-events-none", "opacity-50");
    }).catch((error) => {
      if (state.selectedAccepted.bid_id === item.bid_id) {
        showError(error.message || "Unable to load customer contact details.", $("#accepted-contact-error"));
      }
    });
  }

  function timeUntilAppointment(item) {
    const date = item.proposal_date || item.scheduled_date;
    if (!date) return "Not available";
    const time = item.proposal_time || item.scheduled_time || "00:00";
    const appointmentTime = new Date(`${date}T${time}`);
    const minutesLeft = Math.ceil((appointmentTime.getTime() - Date.now()) / 60000);
    if (!Number.isFinite(minutesLeft)) return "Not available";
    if (minutesLeft <= 0) return "Appointment time passed";
    const days = Math.floor(minutesLeft / 1440);
    const hours = Math.floor((minutesLeft % 1440) / 60);
    const minutes = minutesLeft % 60;
    if (days) return `${days}d ${hours}h`;
    if (hours) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  }

  async function fetchAppointmentDetails(item) {
    const url = page.dataset.appointmentDetailUrl.replace(/0\/?$/, `${item.id}/`);
    const response = await fetch(url, { credentials: "same-origin" });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.message || "Unable to load appointment details.");
    }
    return payload.appointment;
  }

  async function openCompletedDetails(item) {
    state.selectedCompleted = item;
    const patientName = item.patient_name || "Patient";
    const initials = patientName.trim().split(/\s+/).slice(0, 2)
      .map((part) => part.charAt(0)).join("").toUpperCase();
    $("#completed-modal-request-id").textContent = item.request_id || "Request ID unavailable";
    $("#completed-patient-initials").textContent = initials || "?";
    $("#completed-patient-name").textContent = patientName;
    $("#completed-patient-location").textContent = item.location || "Location unavailable";
    $("#completed-consultation-purpose").textContent =
      item.health_issue || item.purpose || "Consultation";
    $("#completed-consultation-mode").textContent = [
      titleCase(item.proposal_mode || item.consultation_mode),
      titleCase(item.service_type),
    ].filter(Boolean).join(" · ") || "Consultation details unavailable";
    $("#completed-appointment-time").textContent =
      item.proposed_at || item.scheduled_at || "Date and time unavailable";
    $("#completed-appointment-location").textContent = item.location || "Location unavailable";
    $("#completed-request-id").textContent = item.request_id || "Not available";
    $("#completed-bid-amount").textContent =
      item.total_bid_amount == null ? "Not available" : money(item.total_bid_amount);
    $("#completed-earnings").textContent =
      item.total_bid_amount == null ? "Not available" : money(item.total_bid_amount);
    $("#completed-on").textContent = item.completed_at || "Date unavailable";
    $("#completed-progress-request").textContent = item.requested_at || "Date unavailable";
    $("#completed-progress-bid").textContent = item.submitted_at || "Date unavailable";
    $("#completed-progress-finished").textContent = item.completed_at || "Date unavailable";
    $("#completed-contact-customer").href = "#";
    $("#completed-contact-customer").setAttribute("aria-disabled", "true");
    $("#completed-contact-customer").classList.add("pointer-events-none", "opacity-50");
    hideError($("#completed-contact-error"));
    showModal(completedDetailsModal);

    try {
      const appointment = await fetchAppointmentDetails(item);
      if (state.selectedCompleted.bid_id !== item.bid_id) return;
      const phone = String(appointment.phone || "").replace(/[^\d+]/g, "");
      if (!phone) {
        showError("Customer phone number is unavailable.", $("#completed-contact-error"));
        return;
      }
      const contactLink = $("#completed-contact-customer");
      contactLink.href = `tel:${phone}`;
      contactLink.setAttribute("aria-disabled", "false");
      contactLink.classList.remove("pointer-events-none", "opacity-50");
    } catch (error) {
      if (state.selectedCompleted.bid_id === item.bid_id) {
        showError(error.message || "Unable to load customer contact details.", $("#completed-contact-error"));
      }
    }
  }

  async function viewAppointment(item) {
    const appointment = await fetchAppointmentDetails(item);
    $("#appointment-view-patient").textContent = appointment.patient_name || "—";
    $("#appointment-view-id").textContent = appointment.order_id || `DOC-${appointment.id}`;
    $("#appointment-view-demographic").textContent =
      `${appointment.age || "—"} / ${appointment.gender || "—"}`;
    $("#appointment-view-phone").textContent = appointment.phone || "—";
    $("#appointment-view-date").textContent = appointment.appointment_date || "—";
    $("#appointment-view-mode").textContent =
      titleCase(appointment.consultation_type) || "—";
    $("#appointment-view-service").textContent =
      titleCase(appointment.service_type) || "—";
    $("#appointment-view-budget").textContent =
      appointment.budget === null || appointment.budget === undefined
        ? "—"
        : money(appointment.budget);
    $("#appointment-view-address").textContent = appointment.address || "—";
    $("#appointment-view-details").textContent = appointment.details || "—";
    showModal(appointmentDetailsModal);
  }

  function downloadCompletedReceipt() {
    const item = state.selectedCompleted;
    if (!item) return;
    const receipt = [
      "MedOCR Doctor Consultation Completion Summary",
      `Request ID: ${item.request_id || "Not available"}`,
      `Bid ID: ${item.bid_number || `BID-${item.bid_id}`}`,
      `Patient: ${item.patient_name || "Not available"}`,
      `Consultation: ${item.health_issue || item.purpose || "Not available"}`,
      `Mode: ${titleCase(item.proposal_mode || item.consultation_mode) || "Not available"}`,
      `Appointment: ${item.proposed_at || item.scheduled_at || "Not available"}`,
      `Completed on: ${item.completed_at || "Not available"}`,
      `Consultation amount: ${item.total_bid_amount == null ? "Not available" : money(item.total_bid_amount)}`,
      "This summary reflects the completed consultation record and is not a payment-provider receipt.",
    ].join("\r\n");
    const blob = new Blob([receipt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `consultation-receipt-${item.bid_id}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function saveBid() {
    if (state.saving) return;
    if (!$("#bid-reviewed").checked) {
      showError("Please confirm that you reviewed the offer and your availability.", $("#review-form-error"));
      return;
    }
    state.saving = true;
    const saveButton = $("#save-bid");
    saveButton.disabled = true;
    saveButton.textContent = "Saving…";
    hideError($("#review-form-error"));
    const formData = new FormData();
    formData.set("appointment_id", String(state.selectedRequest.id));
    formData.set("service_charges", $("#bid-fee").value);
    formData.set("consultation_mode", $("#bid-mode").value);
    formData.set("proposed_date", $("#bid-date").value);
    formData.set("proposed_time", $("#bid-time").value);
    formData.set("note_to_patient", $("#bid-note").value.trim());
    formData.set("reviewed", "true");
    if (state.editingBid) formData.set("bid_id", String(state.editingBid.bid_id));
    try {
      const response = await fetch(page.dataset.bidUrl, {
        method: "POST",
        headers: csrfHeaders,
        body: formData,
        credentials: "same-origin",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.message || "Unable to save this bid.");
      }
      const savedBidId = payload.bid && payload.bid.bid_id;
      if (!savedBidId) {
        throw new Error("Bid was saved but its ID was not returned.");
      }
      state.savedBidId = Number(savedBidId);
      $("#bid-success-number").textContent = `Bid ID: BID-${savedBidId}`;
      closeModal(requestModal);
      await loadOffers();
      showModal(successModal);
    } catch (error) {
      showError(error.message || "Unable to save this bid.", $("#review-form-error"));
    } finally {
      state.saving = false;
      saveButton.disabled = false;
      saveButton.textContent = "Save Updated Bid";
    }
  }

  async function submitExistingAction(url, values) {
    const formData = new FormData();
    Object.entries(values).forEach(([key, value]) => formData.set(key, String(value)));
    const response = await fetch(url, {
      method: "POST",
      headers: csrfHeaders,
      body: formData,
      credentials: "same-origin",
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.message || "Unable to update this offer.");
    }
    await loadOffers();
  }

  function openStartConsultation(item) {
    if (!item) return;
    state.selectedAccepted = item;
    const mode = titleCase(item.proposal_mode || item.consultation_mode) || "Video Consultation";
    $("#sc-subtitle").textContent = [item.request_id, mode].filter(Boolean).join(" · ");
    $("#sc-mode").textContent = mode;
    $("#sc-datetime").textContent = `${item.proposed_at || item.scheduled_at || "Scheduled"} · ${item.health_issue || item.purpose || ""}`;
    showModal(startConsultationModal);
  }

  tabs.forEach((tab) => tab.addEventListener("click", () => setTab(tab.dataset.tab)));
  search.addEventListener("input", () => {
    if (pageState[state.activeTab]) pageState[state.activeTab].page = 1;
    applyFilters();
  });
  $("#offer-filter-toggle").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const expanded = button.getAttribute("aria-expanded") === "true";
    button.setAttribute("aria-expanded", String(!expanded));
    $("#offer-filter-panel").classList.toggle("hidden", expanded);
    button.classList.toggle("border-shazam-blue", !expanded);
    button.classList.toggle("bg-alice-blue1", !expanded);
    button.classList.toggle("text-shazam-blue", !expanded);
  });
  ["#offer-mode-filter", "#offer-urgency", "#offer-date-from", "#offer-date-to", "#offer-price-min", "#offer-price-max"]
    .forEach((selector) => $(selector).addEventListener("input", () => {
      if (pageState[state.activeTab]) pageState[state.activeTab].page = 1;
      applyFilters();
    }));

  $("#offer-filter-reset").addEventListener("click", () => {
    // Reset all filter fields.
    $("#offer-mode-filter").value = "";
    $("#offer-urgency").value = "";
    $("#offer-date-from").value = "";
    $("#offer-date-to").value = "";
    $("#offer-price-min").value = "";
    $("#offer-price-max").value = "";
    $("#ob-search").value = "";

    // Reset pagination.
    if (pageState[state.activeTab]) {
      pageState[state.activeTab].page = 1;
    }

    // Refresh the current tab with all records.
    applyFilters();
  });


  $$("[data-page-size]").forEach((select) => {
    select.addEventListener("change", () => {
      const tab = select.dataset.pageSize;
      pageState[tab] = { page: 1, size: Number(select.value) || 8 };
      applyFilters();
    });
  });
  $$("[data-page-prev]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.pagePrev;
      if (pageState[tab] && pageState[tab].page > 1) {
        pageState[tab].page -= 1;
        applyFilters();
      }
    });
  });
  $$("[data-page-next]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.pageNext;
      if (pageState[tab]) {
        pageState[tab].page += 1;
        applyFilters();
      }
    });
  });

  $("#ob-export")?.addEventListener("click", () => {
    const rows = currentRows().filter(rowMatches);
    if (!rows.length) {
      showError("No records available to export for the current tab.");
      return;
    }
    const headers = ["Request ID", "Bid ID", "Patient", "Health Issue", "Mode", "Budget", "Bid Amount", "Status"];
    const csvRows = [
      headers.join(","),
      ...rows.map((r) => [
        r.request_id || "",
        r.bid_number || "",
        r.patient_name || "",
        r.health_issue || r.purpose || "",
        r.proposal_mode || r.consultation_mode || "",
        r.budget || "",
        r.total_bid_amount || "",
        r.bid_status || r.status || "",
      ].map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")),
    ];
    const blob = new Blob([csvRows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `doctor-offers-${state.activeTab}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $("#sb-review-btn").addEventListener("click", reviewSubmitBid);
  $("#sb-back-btn").addEventListener("click", () => showSubmitBidStep("details"));
  $("#sb-submit-btn").addEventListener("click", submitNewBid);
  $("#sb-reviewed").addEventListener("change", () => hideError($("#sb-review-error")));
  $$("[data-sb-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sbStep === "review") reviewSubmitBid();
      else showSubmitBidStep("details");
    });
  });

  $("#sc-start-appointment").addEventListener("click", () => {
    const baseUrl = page.dataset.appointmentsUrl || "/appointments/";
    window.location.href = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}tab=upcoming`;
  });
  $("#review-bid").addEventListener("click", reviewRequest);
  $("#cancel-review").addEventListener("click", () => showRequestStep("request"));
  $("#save-bid").addEventListener("click", saveBid);
  $("#completed-download-receipt").addEventListener("click", downloadCompletedReceipt);
  $("#accepted-update-status").addEventListener("click", () => {
    if (!state.selectedAccepted) return;
    $("#status-modal-subtitle").textContent = [
      state.selectedAccepted.request_id,
      titleCase(state.selectedAccepted.proposal_mode || state.selectedAccepted.consultation_mode),
    ].filter(Boolean).join(" · ");
    $("#accepted-status-preview-note").classList.add("hidden");
    syncAcceptedStatusControls();
    closeModal(acceptedDetailsModal);
    showModal(acceptedUpdateStatusModal);
  });
  $("button[data-close-modal]", acceptedUpdateStatusModal).addEventListener("click", () => {
    closeModal(acceptedUpdateStatusModal);
    if (state.selectedAccepted) openAcceptedDetails(state.selectedAccepted);
  });
  $$('input[name="accepted-next-status"]').forEach((input) =>
    input.addEventListener("change", syncAcceptedStatusControls)
  );
  $$('input[name="accepted-arrival-time"]').forEach((input) =>
    input.addEventListener("change", syncAcceptedStatusControls)
  );
  $("#accepted-confirm-status").addEventListener("click", () => {
    const nextStatus = $('input[name="accepted-next-status"]:checked').value;
    if (nextStatus === "Start Consultation") {
      closeModal(acceptedUpdateStatusModal);
      if (state.selectedAccepted) openStartConsultation(state.selectedAccepted);
      return;
    }
    const arrivalTime = $('input[name="accepted-arrival-time"]:checked').value;
    const shouldShareLocation = $("#accepted-share-location").checked;
    const shareLocation = shouldShareLocation
      ? "Live location sharing is on."
      : "Live location sharing is off.";
    const note = $("#accepted-status-preview-note");
    note.textContent =
      `Preview only: ${nextStatus}, ${arrivalTime}-minute estimated arrival. ${shareLocation} This status update is not saved.`;
    note.classList.remove("hidden");
    const selectedAccepted = state.selectedAccepted;
    if (!selectedAccepted) return;
    state.acceptedStatusPreview = {
      bidId: selectedAccepted.bid_id,
      status: nextStatus,
      arrivalTime,
      shouldShareLocation,
    };
    closeModal(acceptedUpdateStatusModal);
    openAcceptedDetails(selectedAccepted);
  });
  $("#bid-reviewed").addEventListener("change", () => hideError($("#review-form-error")));
  $$("[data-request-step]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.requestStep === "review") reviewRequest();
      else showRequestStep("request");
    });
  });
  document.addEventListener("scroll", () => closeAllRowMenus(), true);
  document.addEventListener("click", (event) => {
    const menuTrigger = event.target.closest("[data-row-menu-trigger]");
    if (menuTrigger) {
      event.stopPropagation();
      openRowMenu(menuTrigger);
      return;
    }
    if (!event.target.closest("[data-row-menu]")) {
      closeAllRowMenus();
    }
    const confirmWithdraw = event.target.closest("[data-confirm-withdraw-bid]");
    if (confirmWithdraw) {
      const item = state.selectedBid;
      if (!item || item.bid_status !== "pending" || !item.is_editable) return;
      const error = $("#withdraw-bid-error");
      hideError(error);
      confirmWithdraw.disabled = true;
      confirmWithdraw.textContent = "Withdrawing...";
      submitExistingAction(page.dataset.cancelUrl, { bid_id: item.bid_id })
        .then(() => {
          closeModal(withdrawBidModal);
          closeModal(bidDetailsModal);
        })
        .catch((failure) => {
          showError(failure.message || "Unable to withdraw bid.", error);
        })
        .finally(() => {
          confirmWithdraw.disabled = false;
          confirmWithdraw.textContent = "Withdraw";
        });
      return;
    }
    if (event.target.closest("[data-cancel-withdraw]")) {
      closeModal(withdrawBidModal);
      if (state.selectedBid) showModal(bidDetailsModal);
      return;
    }
    const bidTab = event.target.closest("[data-bid-tab]");
    if (bidTab) {
      setBidDetailsTab(bidTab.dataset.bidTab);
      return;
    }
    const bidDetailsAction = event.target.closest("[data-bid-details-action]");
    if (bidDetailsAction) {
      const item = state.selectedBid;
      if (!item) return;
      if (bidDetailsAction.dataset.bidDetailsAction === "edit") {
        if (item.bid_status !== "pending" || !item.is_editable) return;
        closeModal(bidDetailsModal);
        openRequest(item, item);
        $("#request-visit-type").textContent = titleCase(item.consultation_mode);
      } else if (bidDetailsAction.dataset.bidDetailsAction === "withdraw") {
        if (item.bid_status !== "pending" || !item.is_editable) return;
        hideError($("#withdraw-bid-error"));
        closeModal(bidDetailsModal);
        showModal(withdrawBidModal);
      }
      return;
    }
    const action = event.target.closest("[data-action]");
    if (action) {
      closeAllRowMenus();
      if (action.dataset.action === "view-saved-bid") {
        const bids = state.data
          ? [...(state.data.my_bids || []), ...(state.data.accepted || []), ...(state.data.rejected || [])]
          : [];
        const savedBid = bids.find((bid) => bid.bid_id === state.savedBidId);
        closeModal(successModal);
        setTab("my-bids");
        if (savedBid) {
          openBidDetails(savedBid);
        } else {
          showError("The saved bid details could not be loaded. Refresh My Bids and try again.");
        }
        return;
      }
      const id = Number(action.dataset.id);
      if (action.dataset.action === "view-request-bid") {
        const item = (state.data.requests || []).find((row) => row.id === id);
        if (item) openRequest(item);
      } else if (action.dataset.action === "open-submit-bid") {
        const item = (state.data.requests || []).find((row) => row.id === id);
        if (item) openSubmitBid(item);
      } else if (action.dataset.action === "withdraw-bid") {
        const item = (state.data.my_bids || []).find((row) => row.bid_id === id);
        if (item && item.bid_status === "pending" && item.is_editable) {
          state.selectedBid = item;
          hideError($("#withdraw-bid-error"));
          showModal(withdrawBidModal);
        }
      } else if (action.dataset.action === "view-accepted") {
        const item = (state.data.accepted || []).find((row) => row.bid_id === id);
        if (item) openAcceptedDetails(item);
      } else if (action.dataset.action === "update-accepted-status") {
        const item = (state.data.accepted || []).find((row) => row.bid_id === id);
        if (item) {
          state.selectedAccepted = item;
          $("#status-modal-subtitle").textContent = [
            item.request_id,
            titleCase(item.proposal_mode || item.consultation_mode),
          ].filter(Boolean).join(" · ");
          $("#accepted-status-preview-note").classList.add("hidden");
          syncAcceptedStatusControls();
          showModal(acceptedUpdateStatusModal);
        }
      } else if (action.dataset.action === "view-rejected-bid") {
        const item = (state.data.rejected || []).find((row) => row.bid_id === id);
        if (item) openBidDetails(item);
      } else {
        const item = [...(state.data.my_bids || []), ...(state.data.accepted || []), ...(state.data.rejected || [])]
          .find((row) => row.bid_id === id);
        if (item) openBidDetails(item);
      }
      return;
    }
    const closeButton = event.target.closest("[data-close-modal]");
    if (closeButton) {
      const modal = closeButton.closest("[data-modal]");
      if (modal) {
        closeModal(modal);
        if (modal === withdrawBidModal && state.selectedBid) showModal(bidDetailsModal);
      }
    } else if (event.target.matches("[data-modal]")) {
      closeModal(event.target);
      if (event.target === withdrawBidModal && state.selectedBid) showModal(bidDetailsModal);
    }
  });


function showAutoBidToast(enabled) {
  let toast = document.getElementById("auto-bid-toast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "auto-bid-toast";

    Object.assign(toast.style, {
      position: "fixed",
      top: "24px",
      right: "24px",
      zIndex: "99999",
      padding: "14px 20px",
      borderRadius: "10px",
      background: "#ffffff",
      color: "#1f2937",
      border: "1px solid #d1d5db",
      boxShadow: "0 4px 15px rgba(0,0,0,0.15)",
      fontSize: "14px",
      fontWeight: "500",
      transition: "opacity 0.2s ease"
    });

    document.body.appendChild(toast);
  }

  toast.textContent = enabled
    ? "Auto Bid enabled successfully."
    : "Auto Bid disabled successfully.";

  toast.style.borderLeft = enabled
    ? "4px solid #16a34a"
    : "4px solid #dc2626";

  toast.style.opacity = "1";

  clearTimeout(toast.hideTimer);

  toast.hideTimer = setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 250);
  }, 3000);
}

  $("#autobid-toggle").addEventListener("change", async (event) => {
    const toggle = event.currentTarget;
    const requestedValue = toggle.checked;
    toggle.disabled = true;
    syncAutoBidSettings(requestedValue, true);
    try {
      const response = await fetch(page.dataset.autobidUrl, {
        method: "POST",
        headers: { ...csrfHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ enable: requestedValue }),
        credentials: "same-origin",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.detail || payload.message || "Unable to update Auto Bid.");
      }
      toggle.checked = payload.autobid_enabled;

      $("#autobid-label").textContent =
        `Auto Bid: ${payload.autobid_enabled ? "On" : "Off"}`;

      showAutoBidToast(payload.autobid_enabled);
    } catch (error) {
      toggle.checked = !requestedValue;
      showError(error.message || "Unable to update Auto Bid.");
    } finally {
      toggle.disabled = false;
      syncAutoBidSettings(toggle.checked);
    }
  });

  document.addEventListener("keydown", (event) => {
    const bidTab = event.target.closest && event.target.closest("[data-bid-tab]");
    if (bidTab && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      setBidDetailsTab(bidTab.dataset.bidTab);
    }
    if (event.key === "Escape") {
      closeAllRowMenus();
      if (!withdrawBidModal.classList.contains("hidden")) {
        closeModal(withdrawBidModal);
        if (state.selectedBid) showModal(bidDetailsModal);
      } else if (!appointmentDetailsModal.classList.contains("hidden")) {
        closeModal(appointmentDetailsModal);
      } else {
        [submitBidModal, requestModal, bidDetailsModal, acceptedDetailsModal, acceptedUpdateStatusModal, startConsultationModal, successModal].forEach(closeModal);
      }
    }
  });

  const requestedTab = new URLSearchParams(window.location.search).get("tab");
  const initialTab = requestedTab === "auto-bid" && tabs.some((tab) => tab.dataset.tab === requestedTab)
    ? requestedTab
    : "new-requests";
  setTab(initialTab);
  loadOffers();
});
