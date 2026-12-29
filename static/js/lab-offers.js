document.addEventListener("DOMContentLoaded", () => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const page = $("#lab-offers-page");
  if (!page) return;

  const dateTimeDisplay = $("#offers-page-date-time");
  if (dateTimeDisplay) {
    const updateClock = () => {
      dateTimeDisplay.textContent = new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date());
    };
    updateClock();
    window.setInterval(updateClock, 60 * 1000);
  }

  const escapeHtml = (value) =>
    String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);

  const getCsrfToken = () => {
    const cookie = document.cookie.split("; ").find((row) => row.startsWith("csrftoken="));
    return cookie ? decodeURIComponent(cookie.split("=")[1]) : "";
  };

  function showToast(message, type = "success") {
    if (typeof window.toastr !== "undefined") {
      window.toastr[type === "error" ? "error" : "success"](message);
      return;
    }
    const toast = document.createElement("div");
    toast.textContent = message;
    toast.className = `fixed top-5 right-5 z-[9999] rounded-lg px-5 py-3 text-sm font-semibold text-white shadow-lg ${
      type === "error" ? "bg-strong-red1" : "bg-pharmaceutical-green"
    }`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  /* ===================== TABS ===================== */
  const tabs = $$(".ob-tab");
  const panels = $$(".ob-panel");
  const listControls = $("#list-controls");
  const expiringBanner = $("#lab-expiring-banner");

  const state = {
    activeTab: "new-requests",
    search: "",
    service: "All Tests",
    mode: "All Visit type",
    urgency: "All Priorities",
    status: "All Status",
    dateFrom: "",
    dateTo: "",
    priceMin: "",
    priceMax: "",
  };

  const pageState = {
    "new-requests": { page: 1, size: 8 },
    "my-bids": { page: 1, size: 8 },
    accepted: { page: 1, size: 8 },
    rejected: { page: 1, size: 8 },
  };

  function setTab(name) {
    state.activeTab = name;
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", String(active));
      tab.classList.toggle("text-shazam-blue", active);
      tab.classList.toggle("border-shazam-blue", active);
      tab.classList.toggle("font-bold", active);
      tab.classList.toggle("text-ashy-blue", !active);
      tab.classList.toggle("border-transparent", !active);
      const badge = $("[data-badge]", tab);
      if (badge) {
        badge.classList.toggle("bg-shazam-blue", active);
        badge.classList.toggle("text-white", active);
        badge.classList.toggle("bg-white2", !active);
        badge.classList.toggle("text-east-bay", !active);
      }
    });
    panels.forEach((panel) => panel.classList.toggle("hidden", panel.id !== `tab-${name}`));
    if (listControls) listControls.classList.toggle("hidden", name === "auto-bid");
    if (expiringBanner) expiringBanner.classList.toggle("hidden", name === "auto-bid");
    applyFilters();
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => setTab(tab.dataset.tab));
  });

  $("#lab-review-expiring-btn")?.addEventListener("click", () => setTab("new-requests"));

  /* ===================== SEARCH & FILTERS ===================== */
  const searchInput = $("#ob-search");
  const filterToggle = $("#filter-toggle");
  const filterBar = $("#filter-bar");

  searchInput?.addEventListener("input", (event) => {
    state.search = event.target.value.trim().toLowerCase();
    Object.values(pageState).forEach((p) => { p.page = 1; });
    applyFilters();
  });

  filterToggle?.addEventListener("click", () => {
    if (!filterBar) return;
    const isHidden = filterBar.classList.toggle("hidden");
    filterBar.classList.toggle("flex", !isHidden);
    filterToggle.classList.toggle("bg-light-blue-2", !isHidden);
    filterToggle.classList.toggle("border-shazam-blue", !isHidden);
  });

  function closeAllDropdowns(except = null) {
    $$("[data-dd-menu]").forEach((menu) => {
      if (menu !== except) menu.classList.add("hidden");
    });
    $$("[data-custom-menu]").forEach((menu) => {
      if (menu !== except) menu.classList.add("hidden");
    });
  }

  $$("[data-dd]").forEach((dd) => {
    const trigger = $("[data-dd-trigger]", dd);
    const menu = $("[data-dd-menu]", dd);
    const label = $("[data-dd-label]", dd);
    if (!trigger || !menu) return;

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = menu.classList.contains("hidden");
      closeAllDropdowns();
      if (willOpen) menu.classList.remove("hidden");
    });

    $$("button[data-filter]", menu).forEach((opt) => {
      opt.addEventListener("click", () => {
        const key = opt.dataset.filter;
        const val = opt.dataset.v;
        state[key] = val;
        if (label) label.textContent = val;
        $$("button[data-filter]", menu).forEach((item) => {
          const selected = item === opt;
          item.classList.toggle("bg-shazam-blue", selected);
          item.classList.toggle("text-white", selected);
          item.classList.toggle("text-dark-gray", !selected);
        });
        menu.classList.add("hidden");
        Object.values(pageState).forEach((p) => { p.page = 1; });
        applyFilters();
      });
    });
  });

  $("#ob-date-from")?.addEventListener("change", (e) => { state.dateFrom = e.target.value; applyFilters(); });
  $("#ob-date-to")?.addEventListener("change", (e) => { state.dateTo = e.target.value; applyFilters(); });
  $("#ob-price-min")?.addEventListener("input", (e) => { state.priceMin = e.target.value; applyFilters(); });
  $("#ob-price-max")?.addEventListener("input", (e) => { state.priceMax = e.target.value; applyFilters(); });

  $("#ob-reset-filters")?.addEventListener("click", () => {
    state.search = "";
    state.service = "All Tests";
    state.mode = "All Visit type";
    state.urgency = "All Priorities";
    state.status = "All Status";
    state.dateFrom = "";
    state.dateTo = "";
    state.priceMin = "";
    state.priceMax = "";
    if (searchInput) searchInput.value = "";
    if ($("#ob-date-from")) $("#ob-date-from").value = "";
    if ($("#ob-date-to")) $("#ob-date-to").value = "";
    if ($("#ob-price-min")) $("#ob-price-min").value = "";
    if ($("#ob-price-max")) $("#ob-price-max").value = "";
    $$("[data-dd]").forEach((dd) => {
      const first = $("button[data-filter]", dd);
      const label = $("[data-dd-label]", dd);
      if (first && label) label.textContent = first.dataset.v;
      $$("button[data-filter]", dd).forEach((item, idx) => {
        item.classList.toggle("bg-shazam-blue", idx === 0);
        item.classList.toggle("text-white", idx === 0);
        item.classList.toggle("text-dark-gray", idx !== 0);
      });
    });
    Object.values(pageState).forEach((p) => { p.page = 1; });
    applyFilters();
  });

  function applyFilters() {
    const panel = $(`#tab-${state.activeTab}`);
    if (!panel || state.activeTab === "auto-bid") return;

    const rows = $$("tbody tr[data-row]", panel);
    const emptyRow = $("tbody tr[data-empty]", panel);
    const p = pageState[state.activeTab] || { page: 1, size: 8 };

    const matched = rows.filter((row) => {
      const text = row.textContent.toLowerCase();
      const mode = (row.dataset.mode || "").toLowerCase();
      const urgency = (row.dataset.urgency || "").toLowerCase();
      const status = (row.dataset.status || "").toLowerCase();
      const price = Number(row.dataset.price || 0);
      const date = row.dataset.date || "";

      if (state.search && !text.includes(state.search)) return false;
      if (state.service !== "All Tests" && !text.includes(state.service.toLowerCase())) return false;
      if (state.mode !== "All Visit type" && !mode.includes(state.mode.toLowerCase())) return false;
      if (state.urgency !== "All Priorities" && urgency !== state.urgency.toLowerCase()) return false;
      if (state.status !== "All Status" && status && status !== state.status.toLowerCase()) return false;
      if (state.dateFrom && date && date < state.dateFrom) return false;
      if (state.dateTo && date && date > state.dateTo) return false;
      if (state.priceMin !== "" && price < Number(state.priceMin)) return false;
      if (state.priceMax !== "" && price > Number(state.priceMax)) return false;
      return true;
    });

    const total = matched.length;
    const pageCount = Math.max(1, Math.ceil(total / p.size));
    p.page = Math.min(Math.max(1, p.page), pageCount);
    const start = (p.page - 1) * p.size;
    const end = Math.min(start + p.size, total);

    rows.forEach((row) => row.classList.add("hidden"));
    matched.slice(start, end).forEach((row) => row.classList.remove("hidden"));
    if (emptyRow) emptyRow.classList.toggle("hidden", total > 0);

    const footer = $(`[data-pagination="${state.activeTab}"]`);
    if (footer) {
      const showing = $(".ob-showing", footer);
      if (showing) {
        showing.textContent = total ? `Showing ${start + 1}-${end} of ${total}` : "Showing 0 of 0";
      }
      const label = $(`[data-page-label="${state.activeTab}"]`, footer);
      if (label) label.textContent = `${p.page}/${pageCount}`;
      const prev = $(`[data-page-prev="${state.activeTab}"]`, footer);
      if (prev) prev.disabled = p.page <= 1;
      const next = $(`[data-page-next="${state.activeTab}"]`, footer);
      if (next) next.disabled = p.page >= pageCount;
    }
  }

  $$("[data-page-size]").forEach((select) => {
    select.addEventListener("change", () => {
      const key = select.dataset.pageSize;
      pageState[key] = { page: 1, size: Number(select.value) || 8 };
      applyFilters();
    });
  });
  $$("[data-page-prev]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.pagePrev;
      if (pageState[key].page > 1) {
        pageState[key].page -= 1;
        applyFilters();
      }
    });
  });
  $$("[data-page-next]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.pageNext;
      pageState[key].page += 1;
      applyFilters();
    });
  });

  /* ===================== CUSTOM DROPDOWNS ===================== */
  $$("[data-custom-dropdown]").forEach((dropdown) => {
    const trigger = $("[data-custom-trigger]", dropdown);
    const menu = $("[data-custom-menu]", dropdown);
    const valueLabel = $("[data-custom-value]", dropdown);
    const hiddenInput = $('input[type="hidden"]', dropdown);
    if (!trigger || !menu) return;

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = menu.classList.contains("hidden");
      closeAllDropdowns();
      menu.classList.toggle("hidden", !willOpen);
      trigger.setAttribute("aria-expanded", String(willOpen));
    });

    $$("[data-value]", menu).forEach((option) => {
      option.addEventListener("click", () => {
        const val = option.dataset.value;
        if (valueLabel) valueLabel.textContent = val;
        if (hiddenInput) hiddenInput.value = val;
        $$("[data-value]", menu).forEach((item) => {
          const selected = item === option;
          item.setAttribute("aria-selected", String(selected));
          item.classList.toggle("bg-light-blue-2", selected);
        });
        menu.classList.add("hidden");
        trigger.setAttribute("aria-expanded", "false");
      });
    });
  });

  document.addEventListener("click", () => closeAllDropdowns());

  /* ===================== MODALS & REJECTED POPUP ===================== */
  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    $$(".ob-modal").forEach((m) => {
      if (m !== modal) {
        m.classList.add("hidden");
        m.classList.remove("flex");
      }
    });
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    const ret = modal.dataset.returnTo;
    if (ret) {
      delete modal.dataset.returnTo;
      openModal(ret);
    }
  }

  function populateRejectedModal(row) {
    if (!row) return;
    const reqId = row.dataset.requestId || "REQ-H5508";
    const name = row.dataset.customer || "Kavita Nair";
    const initials = row.dataset.initials || "KN";
    const testName = row.dataset.test || "HbA1c";
    const visitType = row.dataset.mode || "Lab visit";
    const distance = row.dataset.distance || "05 km Away";
    const slot = row.dataset.slot || "Today, 5:00 PM";
    const budget = row.dataset.price ? `₹${Number(row.dataset.price).toLocaleString("en-IN")}` : "₹600";
    const submittedBid = row.dataset.bidAmount ? `₹${Number(row.dataset.bidAmount).toLocaleString("en-IN")}` : "₹680";
    const reason = row.dataset.reason || "Customer selected a lower-priced bid within the ₹600 budget.";

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setText("rej-modal-initials", initials);
    setText("rej-modal-name", name);
    setText("rej-modal-req-id", reqId);
    setText("rej-modal-visit", visitType);
    setText("rej-modal-distance", distance);
    setText("rej-modal-test", testName);
    setText("rej-modal-slot", slot);
    setText("rej-modal-budget", budget);
    setText("rej-modal-bid", submittedBid);
    setText("rej-modal-reason", reason);
  }

  document.addEventListener("click", (event) => {
    const openBtn = event.target.closest("[data-open]");
    if (openBtn) {
      const targetId = openBtn.dataset.open;
      if (targetId === "rejected-bid-details") {
        populateRejectedModal(openBtn.closest("tr[data-row]"));
      }
      const currentModal = openBtn.closest(".ob-modal");
      const targetModal = document.getElementById(targetId);
      if (currentModal && targetModal && openBtn.dataset.return) {
        targetModal.dataset.returnTo = openBtn.dataset.return;
      }
      openModal(targetId);
      return;
    }

    const closeBtn = event.target.closest("[data-close]");
    if (closeBtn) {
      const modal = closeBtn.closest(".ob-modal");
      if (closeBtn.dataset.return && modal) {
        modal.dataset.returnTo = closeBtn.dataset.return;
      }
      closeModal(modal);
      return;
    }

    if (event.target.classList.contains("ob-modal")) {
      closeModal(event.target);
    }
  });

  /* ===================== DYNAMIC ACCEPTED ORDERS ===================== */
  async function loadAcceptedOrders() {
    const tbody = $("#accepted-orders-tbody");
    if (!tbody || !tbody.dataset.apiUrl) return;

    try {
      const response = await fetch(tbody.dataset.apiUrl, {
        method: "GET",
        headers: { "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
      });
      if (!response.ok) return;
      const result = await response.json();
      const orders = Array.isArray(result.data) ? result.data : [];
      if (!orders.length) return;

      const rowsHtml = orders.map((order) => {
        const name = order.patient_name || "Customer";
        const initials = name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "C";
        const testName = order.test_package || order.test_description || order.test_type || "Lab Test";
        const visitType = order.visit_type || "Home Collection";
        const isHome = visitType.toLowerCase().includes("home");
        const statusLabel = order.status || "Accepted";
        const isScheduled = statusLabel.toLowerCase().includes("schedule");
        const slotDate = order.appointment_date ? new Date(order.appointment_date) : null;
        const slotHtml = slotDate && !Number.isNaN(slotDate.getTime())
          ? `${escapeHtml(slotDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }))}<br>${escapeHtml(slotDate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }))}`
          : "Today<br>3:30 PM";

        return `
          <tr data-row data-mode="${escapeHtml(visitType)}" data-urgency="Standard" data-status="${escapeHtml(statusLabel)}" data-price="${Number(order.total_amount || 0)}" class="hover:bg-frosted-cloud">
            <td class="px-3 py-3.5 align-middle">
              <div class="mx-auto flex w-44 max-w-full items-center gap-3 text-left">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-shazam-blue text-xs font-semibold text-white">${escapeHtml(initials)}</span>
                <div class="min-w-0">
                  <p class="truncate font-bold text-shazam-blue text-sm">${escapeHtml(order.order_id || "—")}</p>
                  <p class="truncate font-medium text-dark-black text-sm">${escapeHtml(name)}</p>
                </div>
              </div>
            </td>
            <td class="px-3 py-3.5 align-middle text-center text-dark-black text-sm font-medium">${escapeHtml(testName)}</td>
            <td class="px-3 py-3.5 align-middle text-center">
              <span class="inline-flex items-center gap-1 rounded-full ${isHome ? "bg-alice-blue text-shazam-blue" : "bg-white2 text-east-bay"} px-2.5 py-1 text-xs font-semibold">
                <span class="material-symbols-outlined mini-icon">${isHome ? "home" : "apartment"}</span>
                ${escapeHtml(visitType)}
              </span>
              <p class="mt-1 text-xs font-semibold text-dark-black">${escapeHtml(order.distance || "05 km Away")}</p>
            </td>
            <td class="px-3 py-3.5 align-middle text-center text-east-bay text-sm font-normal">${slotHtml}</td>
            <td class="px-3 py-3.5 align-middle text-center font-bold text-dark-black text-base">₹${Number(order.budget || order.total_amount || 0).toLocaleString("en-IN")}</td>
            <td class="px-3 py-3.5 align-middle text-center font-bold text-dark-black text-base">₹${Number(order.total_amount || 0).toLocaleString("en-IN")}</td>
            <td class="px-3 py-3.5 align-middle text-center">
              <span class="inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                isScheduled
                  ? "border-light-violet-sky bg-lavender text-deep-purple"
                  : "border-kyc-green bg-light-mint-green text-pharmaceutical-green"
              }">${escapeHtml(statusLabel)}</span>
            </td>
            <td class="px-3 py-3.5 align-middle text-center">
              <div class="flex items-center justify-center gap-2.5">
                <button type="button" data-open="accepted-request-details" data-bid-id="${escapeHtml(order.bid_id || "")}" class="text-shazam-blue cursor-pointer hover:opacity-80" title="View Details">
                  <span class="material-symbols-outlined">visibility</span>
                </button>
                <button type="button" data-open="assign-collector-modal" data-bid-id="${escapeHtml(order.bid_id || "")}" class="text-pharmaceutical-green cursor-pointer hover:opacity-80" title="Assign Collector">
                  <span class="material-symbols-outlined">calendar_today</span>
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join("");

      const emptyRow = $("tr[data-empty]", tbody);
      tbody.innerHTML = rowsHtml;
      if (emptyRow) tbody.appendChild(emptyRow);
      applyFilters();
    } catch (error) {
      console.error("Accepted Orders API Error:", error);
    }
  }

  /* ===================== MODAL INTERACTIONS ===================== */
  const scheduleNotes = $("#schedule-notes");
  const scheduleNoteCount = $("#schedule-note-count");
  const updateScheduleNoteCount = () => {
    if (scheduleNotes && scheduleNoteCount) {
      scheduleNoteCount.textContent = `${scheduleNotes.value.length}/500`;
    }
  };
  scheduleNotes?.addEventListener("input", updateScheduleNoteCount);
  updateScheduleNoteCount();

  const appointmentSlots = $$("[data-slot]");
  appointmentSlots.forEach((slot) => {
    slot.addEventListener("click", () => {
      const modal = slot.closest(".ob-modal");
      const modalSlots = modal ? $$('[data-slot]', modal) : [slot];
      const selectedAppointmentSlot = modal ? $('[data-appointment-slot]', modal) : null;
      modalSlots.forEach((option) => {
        option.classList.remove(...option.dataset.on.split(" "));
        option.classList.add(...option.dataset.off.split(" "));
        option.setAttribute("aria-pressed", "false");
      });
      slot.classList.remove(...slot.dataset.off.split(" "));
      slot.classList.add(...slot.dataset.on.split(" "));
      slot.setAttribute("aria-pressed", "true");
      if (selectedAppointmentSlot) selectedAppointmentSlot.value = slot.textContent.trim();
    });
  });

  const bidAmount = $("#lab-bid-amount");
  const totalQuotedAmount = $("#lab-total-quoted");
  bidAmount?.addEventListener("input", () => {
    if (totalQuotedAmount) totalQuotedAmount.textContent = `₹${(Number(bidAmount.value) || 0) + 50}`;
  });

  const newBidAmount = $("#new-bid-amount");
  const newTotalQuotedAmount = $("#new-total-quoted");
  newBidAmount?.addEventListener("input", () => {
    if (newTotalQuotedAmount) newTotalQuotedAmount.textContent = `₹${(Number(newBidAmount.value) || 0) + 50}`;
  });

  const newTestTrigger = $("[data-new-test-trigger]");
  const newTestOptions = $("[data-new-test-options]");
  const newTestLabel = $("[data-new-test-label]");
  newTestTrigger?.addEventListener("click", () => {
    if (!newTestOptions) return;
    const isOpen = !newTestOptions.classList.toggle("hidden");
    newTestTrigger.setAttribute("aria-expanded", String(isOpen));
  });
  newTestOptions?.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      const selectedTests = [...newTestOptions.querySelectorAll('input[type="checkbox"]:checked')].map((i) => i.value);
      if (newTestLabel) newTestLabel.textContent = selectedTests.length ? selectedTests.join(", ") : "Select test";
    });
  });

  const newAppointmentSlot = $("#new-appointment-slot");
  $$("[data-new-slot]").forEach((slot) => {
    slot.addEventListener("click", () => {
      $$("[data-new-slot]").forEach((option) => {
        option.classList.remove("border-shazam-blue", "bg-alice-blue", "text-shazam-blue", "font-semibold");
        option.classList.add("border-kyc-medium-gray", "bg-white", "text-dark-gray");
        option.setAttribute("aria-pressed", "false");
      });
      slot.classList.remove("border-kyc-medium-gray", "bg-white", "text-dark-gray");
      slot.classList.add("border-shazam-blue", "bg-alice-blue", "text-shazam-blue", "font-semibold");
      slot.setAttribute("aria-pressed", "true");
      if (newAppointmentSlot) newAppointmentSlot.value = slot.textContent.trim();
    });
  });

  $("#assign-collector-submit")?.addEventListener("click", () => {
    closeModal($("#assign-collector-modal"));
    showToast("Collector assigned successfully.");
  });

  /* ===================== AUTO BID SETTINGS ===================== */
  const autoBidToggle = $("#auto-bid-toggle");
  const autoBidStatus = $("[data-auto-bid-status]");
  autoBidToggle?.addEventListener("change", () => {
    if (!autoBidStatus) return;
    autoBidStatus.innerHTML = autoBidToggle.checked
      ? '<span class="h-1.5 w-1.5 rounded-full bg-kyc-green"></span>Auto Bid is active'
      : '<span class="h-1.5 w-1.5 rounded-full bg-shazam-blue"></span>Auto Bid is paused';
    autoBidStatus.classList.toggle("border-kyc-green", autoBidToggle.checked);
    autoBidStatus.classList.toggle("text-kyc-green", autoBidToggle.checked);
    autoBidStatus.classList.toggle("border-shazam-blue", !autoBidToggle.checked);
    autoBidStatus.classList.toggle("text-shazam-blue", !autoBidToggle.checked);
  });

  const saveAutoBidButton = $("#save-auto-bid-settings");
  const autoBidGetUrl = page.dataset.autobidGetUrl;
  const autoBidSaveUrl = page.dataset.autobidSaveUrl;

  function setAutoBidDropdown(id, value) {
    const input = document.getElementById(id);
    if (!input) return;
    const dropdown = input.closest("[data-custom-dropdown]");
    if (!dropdown) return;
    const label = $("[data-custom-value]", dropdown);
    const options = $$("[data-value]", dropdown);
    const selectedValue = String(value);
    input.value = selectedValue;
    if (label) label.textContent = selectedValue;
    options.forEach((option) => {
      const selected = option.dataset.value === selectedValue;
      option.setAttribute("aria-selected", String(selected));
      option.classList.toggle("bg-light-blue-2", selected);
    });
  }

  function convertTo12Hour(time) {
    if (!time) return "09:00 AM";
    const parts = time.split(":");
    let hours = Number(parts[0]);
    const minutes = parts[1] || "00";
    const period = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, "0")}:${minutes} ${period}`;
  }

  async function loadAutoBidSettings() {
    if (!autoBidGetUrl) return;
    try {
      const response = await fetch(autoBidGetUrl);
      const result = await response.json();
      if (!response.ok || !result.success) return;
      const data = result.data || {};
      const setValue = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ""; };
      const setChecked = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };

      setChecked("auto-bid-toggle", data.is_enabled);
      setChecked("auto-home-collection", data.home_collection);
      setChecked("auto-lab-visit", data.lab_visit);
      setAutoBidDropdown("auto-service-radius", `${data.service_radius} km`);
      setValue("auto-min-budget", data.min_budget);
      setValue("auto-max-budget", data.max_budget);
      setChecked("auto-require-test-kit", data.require_full_test_kit);
      setChecked("auto-exclude-expired", data.exclude_expired_tests);
      setValue("auto-max-overlapping-bids", data.max_overlapping_bids);
      const validity = Number(data.test_validity_hours);
      setAutoBidDropdown("auto-test-validity", validity === 168 ? "7 days" : `${validity} hours`);
      setChecked("auto-business-hours", data.business_hours_enabled);
      setAutoBidDropdown("auto-business-hours-start", convertTo12Hour(data.business_hours_start));
      setAutoBidDropdown("auto-business-hours-end", convertTo12Hour(data.business_hours_end));
      setValue("auto-bid-validity", data.bid_validity_minutes);
      setChecked("auto-delivery-estimate", data.delivery_estimate_enabled);
      setValue("auto-delivery-minutes", data.delivery_estimate_minutes);
      setValue("auto-max-bids-per-day", data.max_bids_per_day);
      setValue("auto-max-total-exposure", data.max_total_exposure);
      setChecked("auto-notify-submitted", data.notify_bid_submitted);
      setChecked("auto-notify-accepted", data.notify_bid_accepted);
      setChecked("auto-notify-skipped", data.notify_request_skipped);
      setChecked("auto-notify-paused", data.notify_auto_bid_paused);
      autoBidToggle?.dispatchEvent(new Event("change"));
    } catch (error) {
      console.error("Error loading Auto Bid settings:", error);
    }
  }

  saveAutoBidButton?.addEventListener("click", async () => {
    if (!autoBidSaveUrl) return;
    const getValue = (id) => document.getElementById(id)?.value ?? "";
    const isChecked = (id) => document.getElementById(id)?.checked ?? false;
    const validityText = getValue("auto-test-validity");
    const validityHours = validityText.includes("days")
      ? parseInt(validityText, 10) * 24
      : parseInt(validityText, 10);

    const payload = {
      is_enabled: isChecked("auto-bid-toggle"),
      home_collection: isChecked("auto-home-collection"),
      lab_visit: isChecked("auto-lab-visit"),
      service_radius: parseInt(getValue("auto-service-radius"), 10),
      min_budget: getValue("auto-min-budget"),
      max_budget: getValue("auto-max-budget"),
      require_full_test_kit: isChecked("auto-require-test-kit"),
      exclude_expired_tests: isChecked("auto-exclude-expired"),
      max_overlapping_bids: getValue("auto-max-overlapping-bids"),
      test_validity_hours: validityHours,
      business_hours_enabled: isChecked("auto-business-hours"),
      business_hours_start: getValue("auto-business-hours-start"),
      business_hours_end: getValue("auto-business-hours-end"),
      bid_validity_minutes: getValue("auto-bid-validity"),
      delivery_estimate_enabled: isChecked("auto-delivery-estimate"),
      delivery_estimate_minutes: getValue("auto-delivery-minutes"),
      max_bids_per_day: getValue("auto-max-bids-per-day"),
      max_total_exposure: getValue("auto-max-total-exposure"),
      notify_bid_submitted: isChecked("auto-notify-submitted"),
      notify_bid_accepted: isChecked("auto-notify-accepted"),
      notify_request_skipped: isChecked("auto-notify-skipped"),
      notify_auto_bid_paused: isChecked("auto-notify-paused"),
    };

    try {
      saveAutoBidButton.disabled = true;
      saveAutoBidButton.textContent = "Saving...";
      const response = await fetch(autoBidSaveUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCsrfToken(),
        },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        showToast(result.error || "Unable to save Auto Bid settings.", "error");
        return;
      }
      showToast(result.message || "Auto Bid Settings saved successfully!", "success");
    } catch (error) {
      console.error("Auto Bid save error:", error);
      showToast("Something went wrong while saving settings.", "error");
    } finally {
      saveAutoBidButton.disabled = false;
      saveAutoBidButton.textContent = "Save Changes";
    }
  });

  setTab("new-requests");
  loadAcceptedOrders();
  loadAutoBidSettings();
});
