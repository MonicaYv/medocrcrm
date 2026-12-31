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
  const expiringBanner = $("#lab-available-requests-banner");
  let selectedAcceptedBidId = null;
  let selectedPendingBidId = null;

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

  $("#lab-review-requests-btn")?.addEventListener("click", () => setTab("new-requests"));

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
  let selectedLabAppointment = null;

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
    const reqId = row.dataset.requestId || "Bid";
    const name = row.dataset.customer || "Customer";
    const avatarInitials = row.dataset.initials || "C";
    const testName = row.dataset.test || "Lab Test";
    const visitType = row.dataset.mode || "Not specified";
    const distance = row.dataset.distance || "—";
    const slot = row.dataset.slot || "—";
    const budget = row.dataset.price ? `₹${Number(row.dataset.price).toLocaleString("en-IN")}` : "—";
    const submittedBid = row.dataset.bidAmount ? `₹${Number(row.dataset.bidAmount).toLocaleString("en-IN")}` : "—";
    const reason = row.dataset.reason || "No rejection reason provided.";

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setText("rej-modal-initials", avatarInitials);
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
      if (targetId === "new-request-details" || targetId === "new-request-submit-bid") {
        const row = openBtn.closest("tr[data-appointment-id]");
        if (row) selectedLabAppointment = {
          id: row.dataset.appointmentId,
          requestId: row.dataset.requestId || "",
          customer: row.dataset.customer || "Customer",
          phone: row.dataset.phone || "",
          location: row.dataset.location || "",
          test: row.dataset.test || "Lab Test",
          mode: row.dataset.mode || "Not specified",
          slot: row.dataset.slot || "",
          budget: row.dataset.price || "",
          suggestedPrice: row.dataset.suggestedPrice || "",
          pricingSource: row.dataset.pricingSource || "unavailable",
        };
      }
      if (targetId === "new-request-details" && selectedLabAppointment) {
        const modal = $("#new-request-details");
        const setModalText = (selector, value) => {
          const element = $(selector, modal);
          if (element) element.textContent = value || "—";
        };
        setModalText("[data-request-modal-id]", selectedLabAppointment.requestId);
        setModalText("[data-request-modal-customer]", selectedLabAppointment.customer);
        setModalText("[data-request-modal-phone]", selectedLabAppointment.phone);
        setModalText("[data-request-modal-mode]", selectedLabAppointment.mode);
        setModalText("[data-request-modal-location]", selectedLabAppointment.location);
        setModalText("[data-request-modal-test]", selectedLabAppointment.test);
        setModalText("[data-request-modal-slot]", selectedLabAppointment.slot);
        setModalText("[data-request-modal-budget]", `₹${Number(selectedLabAppointment.budget || 0).toLocaleString("en-IN")}`);
      }
      if (targetId === "new-request-submit-bid") {
        const summary = $("#new-request-submit-bid .bg-frosted-cloud");
        if (summary && selectedLabAppointment) {
          selectAppointmentSlot($("#new-request-submit-bid"), "");
          $("#new-bid-message").value = "";
          $("#new-bid-delivery-time").value = "60";
          const title = $("[data-new-bid-title]");
          if (title) title.textContent = `Submit Bid — ${selectedLabAppointment.requestId || `LAB-${selectedLabAppointment.id}`}`;
          const paragraphs = summary.querySelectorAll("p");
          if (paragraphs[0]) paragraphs[0].textContent = selectedLabAppointment.test;
          if (paragraphs[1]) paragraphs[1].textContent = `${selectedLabAppointment.slot || "Preferred slot"} · ${selectedLabAppointment.mode}`;
          if (paragraphs[2]) paragraphs[2].innerHTML = `Budget: <strong>₹${escapeHtml(selectedLabAppointment.budget || "0")}</strong>`;
          const budgetLabel = $("[data-new-bid-budget]");
          if (budgetLabel) {
            budgetLabel.textContent = selectedLabAppointment.budget
              ? `Customer budget: ₹${Number(selectedLabAppointment.budget).toLocaleString("en-IN")}`
              : "Customer budget not provided.";
          }
        }
        if ($("#new-bid-amount")) {
          const priceInput = $("#new-bid-amount");
          const priceSource = $("[data-new-bid-price-source]");
          priceInput.value = selectedLabAppointment?.suggestedPrice || "";
          priceInput.readOnly = Boolean(selectedLabAppointment?.suggestedPrice);
          if (priceSource) {
            const sourceMessages = {
              rate_card: "Price calculated from your matching lab rate card.",
              request_budget: "No matching rate card; using the customer's budget.",
              unavailable: "No rate card or customer budget found. Enter a price manually.",
            };
            priceSource.textContent = sourceMessages[selectedLabAppointment?.pricingSource]
              || sourceMessages.unavailable;
          }
          newBidAmount?.dispatchEvent(new Event("input"));
        }
      }
      if (targetId === "export-offers-bids") updateExportSummary();
      if (targetId === "accepted-request-details") {
        selectedAcceptedBidId = openBtn.dataset.bidId || null;
        loadAcceptedRequestDetails(openBtn.dataset.bidId);
      }
      if (targetId === "my-bid-awaiting-details") {
        selectedPendingBidId = openBtn.dataset.bidId || null;
        loadPendingBidDetails(selectedPendingBidId);
      }
      if (targetId === "submit-bid") {
        if (selectedPendingBidId) {
          loadPendingBidEditor(selectedPendingBidId);
        } else {
          const updateButton = $("#update-lab-bid");
          if (updateButton) {
            delete updateButton.dataset.bidId;
            updateButton.disabled = true;
          }
          showToast("Select a pending bid to edit.", "error");
        }
      }
      if (targetId === "assign-collector-modal") {
        selectedAcceptedBidId = openBtn.dataset.bidId || selectedAcceptedBidId;
        loadAssignmentModalData(selectedAcceptedBidId);
      }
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

  /* ===================== DYNAMIC LAB OFFERS ===================== */
  function formatDateTime(value) {
    if (!value) return "Preferred slot not set";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return escapeHtml(value);
    return `${date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}<br>${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
  }

  function initials(name) {
    return String(name || "Customer").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  }

  function testName(request) {
    return request.test_package || request.test_description || request.test_type || "Lab Test";
  }

  function displayVisitType(value) {
    const mode = String(value || "").trim();
    const normalized = mode.toLowerCase().replace(/[\s_-]+/g, "");
    if (normalized.includes("home")) return "Home Collection";
    if (normalized.includes("lab") || normalized.includes("visit")) return "Lab Visit";
    return mode || "Not specified";
  }

  function showTableMessage(tbody, message) {
    const columnCount = tbody.closest("table")?.querySelectorAll("thead th").length || 1;
    tbody.innerHTML = `<tr><td colspan="${columnCount}" class="py-10 text-center text-sm text-ashy-blue">${escapeHtml(message)}</td></tr>`;
  }

  function updateTabBadge(tabName, count) {
    const tab = $(`.ob-tab[data-tab="${tabName}"]`);
    const badge = tab ? $("[data-badge]", tab) : null;
    if (badge) badge.textContent = count;
  }

  async function loadNewRequests() {
    const tbody = $("#new-requests-tbody");
    if (!tbody) return;
    showTableMessage(tbody, "Loading lab requests...");
    try {
      const requestUrl = new URL(tbody.dataset.apiUrl, window.location.href);
      requestUrl.searchParams.set("page", "1");
      requestUrl.searchParams.set("page_size", "100");
      const response = await fetch(requestUrl, { headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to load requests");
      const requests = Array.isArray(result.data) ? result.data : [];
      for (let pageNumber = 2; pageNumber <= Number(result.total_pages || 1); pageNumber += 1) {
        requestUrl.searchParams.set("page", String(pageNumber));
        const pageResponse = await fetch(requestUrl, { headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" });
        const pageResult = await pageResponse.json();
        if (!pageResponse.ok || !pageResult.success) throw new Error(pageResult.error || "Unable to load all lab requests");
        requests.push(...(Array.isArray(pageResult.data) ? pageResult.data : []));
      }
      updateTabBadge("new-requests", result.count ?? requests.length);
      const availableRequestsBanner = $("#lab-available-requests-banner");
      if (availableRequestsBanner) {
        availableRequestsBanner.classList.toggle("hidden", requests.length === 0);
        const openRequestCount = $("[data-open-request-count]", availableRequestsBanner);
        if (openRequestCount) openRequestCount.textContent = `${requests.length} open lab request${requests.length === 1 ? "" : "s"} available to bid on.`;
      }

      tbody.innerHTML = requests.map((request) => {
        const name = request.customer?.name || "Customer";
        const requestId = `REQ-L${request.appointment_id}`;
        const mode = displayVisitType(request.preferred_mode);
        const isHome = mode.toLowerCase().includes("home");
        const budget = Number(request.budget || 0);
        const test = testName(request);
        const slot = formatDateTime(request.preferred_date_time);
        const slotText = slot.replace(/<br>/g, ", ");
        return `
          <tr data-row data-appointment-id="${request.appointment_id}" data-request-id="${escapeHtml(requestId)}" data-customer="${escapeHtml(name)}" data-phone="${escapeHtml(request.customer?.phone || "")}" data-location="${escapeHtml([request.customer?.address, request.customer?.city, request.customer?.state, request.customer?.pincode].filter(Boolean).join(", "))}" data-initials="${escapeHtml(initials(name))}" data-test="${escapeHtml(test)}" data-mode="${escapeHtml(mode)}" data-slot="${escapeHtml(slotText)}" data-urgency="Standard" data-price="${budget}" data-budget="${budget}" data-suggested-price="${escapeHtml(request.suggested_bid_amount || "")}" data-pricing-source="${escapeHtml(request.pricing_source || "unavailable")}" data-date="${escapeHtml(request.created_at ? request.created_at.slice(0, 10) : "")}" class="hover:bg-frosted-cloud">
            <td class="px-3 py-3"><div class="flex items-center justify-center gap-3"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-shazam-blue text-xs font-semibold text-white">${escapeHtml(initials(name))}</span><div><p class="font-bold text-shazam-blue text-sm">${escapeHtml(requestId)}</p><p class="font-medium text-black-3 text-sm">${escapeHtml(name)}</p></div></div></td>
            <td class="px-3 py-3 text-center text-black-3 text-sm font-medium">${escapeHtml(test)}</td>
            <td class="px-3 py-3 text-center"><span class="rounded-full ${isHome ? "bg-alice-blue text-shazam-blue" : "bg-white2 text-east-bay"} px-2 py-1 text-xs font-semibold"><span class="material-symbols-outlined mini-icon">${isHome ? "home" : "apartment"}</span>${escapeHtml(mode)}</span></td>
            <td class="px-3 py-3 text-center text-popup-label text-sm font-normal">${slot}</td>
            <td class="px-3 py-3 text-center font-bold text-dark-black text-base">₹${budget.toLocaleString("en-IN")}</td>
            <td class="px-3 py-3 text-center text-popup-label text-sm"><span class="material-symbols-outlined align-middle">schedule</span>Open</td>
            <td class="px-3 py-3 text-center"><span class="rounded-full bg-alice-blue border border-[#DBEAFE99] px-2.5 py-1 text-shazam-blue text-xs">New</span></td>
            <td class="px-3 py-3"><div class="flex items-center justify-center gap-2"><button type="button" data-open="new-request-details" class="text-shazam-blue cursor-pointer" title="View"><span class="material-symbols-outlined">visibility</span></button><button type="button" data-open="new-request-submit-bid" class="text-golden-yellow cursor-pointer" title="Submit Bid"><span class="material-symbols-outlined">open_in_new</span></button></div></td>
          </tr>`;
      }).join("") + '<tr data-empty class="hidden"><td colspan="8" class="py-10 text-center text-sm text-slate-500">No open lab requests.</td></tr>';
      applyFilters();
      updateExportSummary();
    } catch (error) {
      console.error("Lab New Requests API Error:", error);
      showTableMessage(tbody, "Unable to load lab requests.");
      updateExportSummary();
      showToast(error.message || "Unable to load lab requests.", "error");
    }
  }

  async function loadMyBids() {
    const tbody = $("#my-bids-tbody");
    if (!tbody) return;
    showTableMessage(tbody, "Loading your bids...");
    try {
      const response = await fetch(tbody.dataset.apiUrl, { headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to load bids");
      const bids = (Array.isArray(result.data) ? result.data : []).filter((bid) => bid.bid_status === "pending");
      updateTabBadge("my-bids", bids.length);
      tbody.innerHTML = bids.map((bid) => {
        const name = bid.customer_name || "Customer";
        const mode = displayVisitType(bid.preferred_mode);
        const test = bid.test_package || bid.test_description || bid.test_type || "Lab Test";
        const status = bid.bid_status === "pending" ? "Bid Submitted" : bid.bid_status;
        return `
          <tr data-row data-bid-id="${bid.bid_id}" data-request-id="BID-L${bid.bid_id}" data-mode="${escapeHtml(mode)}" data-urgency="Standard" data-status="${escapeHtml(status)}" data-price="${Number(bid.total_amount || 0)}" data-budget="${escapeHtml(bid.budget || "")}" data-bid-amount="${Number(bid.total_amount || 0)}" data-date="${escapeHtml(bid.created_at ? bid.created_at.slice(0, 10) : "")}" class="hover:bg-frosted-cloud">
            <td class="px-3 py-3"><div class="flex items-center justify-center gap-3"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-shazam-blue text-xs font-semibold text-white">${escapeHtml(initials(name))}</span><div><p class="font-bold text-shazam-blue text-sm">BID-L${bid.bid_id}</p><p class="font-medium text-black-3 text-sm">${escapeHtml(name)}</p></div></div></td>
            <td class="px-3 py-3 text-center text-black-3 text-sm font-medium">${escapeHtml(test)}</td>
            <td class="px-3 py-3 text-center"><span class="rounded-full bg-alice-blue px-2 py-1 text-shazam-blue text-xs font-semibold">${escapeHtml(mode)}</span></td>
            <td class="px-3 py-3 text-center text-popup-label text-sm font-normal">${bid.preferred_date_time ? formatDateTime(bid.preferred_date_time) : "—"}</td>
            <td class="px-3 py-3 text-center font-bold text-dark-black text-base">${bid.budget ? `₹${Number(bid.budget).toLocaleString("en-IN")}` : "—"}</td>
            <td class="px-3 py-3 text-center text-popup-label text-sm">Awaiting response</td>
            <td class="px-3 py-3 text-center"><span class="rounded-full bg-purple-call-b px-2.5 py-1 text-purple-call-b1 text-xs font-semibold">${escapeHtml(status)}</span></td>
            <td class="px-3 py-3"><div class="flex items-center justify-center gap-2"><button type="button" data-open="my-bid-awaiting-details" data-bid-id="${bid.bid_id}" class="text-shazam-blue cursor-pointer" title="View"><span class="material-symbols-outlined">visibility</span></button><button type="button" data-cancel-bid="${bid.bid_id}" class="text-[#FF383C] cursor-pointer" title="Cancel"><span class="material-symbols-outlined">block</span></button></div></td>
          </tr>`;
      }).join("") + '<tr data-empty class="hidden"><td colspan="8" class="py-10 text-center text-sm text-slate-500">No pending bids.</td></tr>';
      applyFilters();
      updateExportSummary();
    } catch (error) {
      console.error("Lab My Bids API Error:", error);
      showTableMessage(tbody, "Unable to load your bids.");
      updateExportSummary();
    }
  }

  async function loadRejectedBids() {
    const tbody = $("#rejected-orders-tbody");
    if (!tbody) return;
    showTableMessage(tbody, "Loading rejected bids...");
    try {
      const response = await fetch(tbody.dataset.apiUrl, { headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to load rejected bids");
      const bids = Array.isArray(result.data) ? result.data : [];
      updateTabBadge("rejected", bids.length);
      tbody.innerHTML = bids.map((bid) => {
        const name = bid.customer_name || "Customer";
        const test = bid.test_package || bid.test_description || bid.test_type || "Lab Test";
        return `
          <tr data-row data-request-id="BID-L${bid.bid_id}" data-customer="${escapeHtml(name)}" data-initials="${escapeHtml(initials(name))}" data-test="${escapeHtml(test)}" data-mode="${escapeHtml(displayVisitType(bid.preferred_mode))}" data-slot="Submitted" data-urgency="Standard" data-status="Rejected" data-price="${Number(bid.budget || 0)}" data-budget="${escapeHtml(bid.budget || "")}" data-bid-amount="${Number(bid.total_amount || 0)}" data-reason="The customer selected another lab or cancelled the request." data-date="${escapeHtml(bid.created_at ? bid.created_at.slice(0, 10) : "")}" class="hover:bg-frosted-cloud">
            <td class="px-3 py-3.5 align-middle"><div class="mx-auto flex w-44 max-w-full items-center gap-3 text-left"><span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-deep-purple text-xs font-semibold text-white">${escapeHtml(initials(name))}</span><div class="min-w-0"><p class="truncate font-bold text-shazam-blue text-sm">BID-L${bid.bid_id}</p><p class="truncate font-medium text-dark-black text-sm">${escapeHtml(name)}</p></div></div></td>
            <td class="px-3 py-3.5 align-middle text-center text-dark-black text-sm font-medium">${escapeHtml(test)}</td>
            <td class="px-3 py-3.5 align-middle text-center">${escapeHtml(displayVisitType(bid.preferred_mode))}</td>
            <td class="px-3 py-3.5 align-middle text-center text-east-bay text-sm font-normal">Submitted</td>
            <td class="px-3 py-3.5 align-middle text-center font-bold text-dark-black text-base">${bid.budget ? `₹${Number(bid.budget).toLocaleString("en-IN")}` : "—"}</td>
            <td class="px-3 py-3.5 align-middle text-center text-east-bay text-sm">—</td>
            <td class="px-3 py-3.5 align-middle text-center"><span class="inline-block rounded-full bg-soft-pink border border-soft-coral px-2.5 py-0.5 text-strong-red1 text-xs font-semibold">Rejected</span></td>
            <td class="px-3 py-3.5 align-middle text-center"><button type="button" data-open="rejected-bid-details" class="text-shazam-blue cursor-pointer hover:opacity-80" title="View Bid Details"><span class="material-symbols-outlined">visibility</span></button></td>
          </tr>`;
      }).join("") + '<tr data-empty class="hidden"><td colspan="8" class="py-10 text-center text-sm text-slate-500">No rejected bids.</td></tr>';
      applyFilters();
      updateExportSummary();
    } catch (error) {
      console.error("Lab Rejected Bids API Error:", error);
      showTableMessage(tbody, "Unable to load rejected bids.");
      updateExportSummary();
    }
  }

  /* ===================== DYNAMIC ACCEPTED ORDERS ===================== */
  async function loadAcceptedOrders() {
    const tbody = $("#accepted-orders-tbody");
    if (!tbody || !tbody.dataset.apiUrl) return;
    showTableMessage(tbody, "Loading accepted bids...");

    try {
      const response = await fetch(tbody.dataset.apiUrl, {
        method: "GET",
        headers: { "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to load accepted bids");
      const orders = Array.isArray(result.data) ? result.data : [];
      updateTabBadge("accepted", orders.length);

      const rowsHtml = orders.map((order) => {
        const name = order.patient_name || "Customer";
        const avatarInitials = initials(name);
        const testName = order.test_package || order.test_description || order.test_type || "Lab Test";
        const visitType = displayVisitType(order.visit_type);
        const isHome = visitType.toLowerCase().includes("home");
        const assignment = order.assignment || null;
        const statusLabel = order.status || "Accepted";
        const isScheduled = statusLabel.toLowerCase().includes("schedule");
        const slotDate = order.appointment_date ? new Date(order.appointment_date) : null;
        const slotHtml = slotDate && !Number.isNaN(slotDate.getTime())
          ? `${escapeHtml(slotDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }))}<br>${escapeHtml(order.appointment_slot ? appointmentSlotLabel(order.appointment_slot) : slotDate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }))}`
          : order.appointment_slot
            ? escapeHtml(appointmentSlotLabel(order.appointment_slot))
            : "—";

        return `
          <tr data-row data-request-id="${escapeHtml(order.order_id || `LAB-${order.appointment_id}`)}" data-mode="${escapeHtml(visitType)}" data-urgency="Standard" data-status="${escapeHtml(statusLabel)}" data-price="${Number(order.budget || 0)}" data-budget="${Number(order.budget || 0)}" data-bid-amount="${Number(order.total_amount || 0)}" data-date="${escapeHtml(order.appointment_date ? order.appointment_date.slice(0, 10) : (order.created_at || "").slice(0, 10))}" class="hover:bg-frosted-cloud">
            <td class="px-3 py-3.5 align-middle">
              <div class="mx-auto flex w-44 max-w-full items-center gap-3 text-left">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-shazam-blue text-xs font-semibold text-white">${escapeHtml(avatarInitials)}</span>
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
            </td>
            <td class="px-3 py-3.5 align-middle text-center text-east-bay text-sm font-normal">${slotHtml}</td>
            <td class="px-3 py-3.5 align-middle text-center font-bold text-dark-black text-base">${order.budget ? `₹${Number(order.budget).toLocaleString("en-IN")}` : "—"}</td>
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
                <button type="button" data-open="assign-collector-modal" data-bid-id="${escapeHtml(order.bid_id || "")}" class="text-pharmaceutical-green cursor-pointer hover:opacity-80" title="${escapeHtml(assignment ? `Edit assignment · ${assignment.collector_name}` : "Assign Collector")}">
                  <span class="material-symbols-outlined">${assignment ? "event_available" : "calendar_today"}</span>
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join("");

      tbody.innerHTML = rowsHtml || '<tr data-empty><td colspan="8" class="py-10 text-center text-sm text-ashy-blue">No accepted bids yet.</td></tr>';
      applyFilters();
      updateExportSummary();
    } catch (error) {
      console.error("Accepted Orders API Error:", error);
      showTableMessage(tbody, "Unable to load accepted bids.");
      updateExportSummary();
    }
  }

  function formatDetailDate(value) {
    if (!value) return "Not provided";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not provided";
    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  async function fetchBidDetails(bidId) {
    const detailsUrlTemplate = page.dataset.detailsUrlTemplate;
    if (!bidId || !detailsUrlTemplate) throw new Error("Bid details are unavailable.");

    const response = await fetch(detailsUrlTemplate.replace("/0/", `/${encodeURIComponent(bidId)}/`), {
      headers: { "X-Requested-With": "XMLHttpRequest" },
      credentials: "same-origin",
    });
    const result = await response.json();
    if (!response.ok || !result.success || !result.data) {
      throw new Error(result.error || "Unable to load bid details.");
    }
    return result.data;
  }

  async function loadPendingBidDetails(bidId) {
    const modal = $("#my-bid-awaiting-details");
    if (!modal || !bidId) return;
    const setText = (selector, value) => {
      const element = $(selector, modal);
      if (element) element.textContent = value || "—";
    };
    setText("[data-pending-customer]", "Loading customer...");
    try {
      const data = await fetchBidDetails(bidId);
      const customer = data.customer || {};
      const test = data.test_details || {};
      const bid = data.bid_details || {};
      const name = customer.name || "Customer";
      const location = [customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(", ");
      const testLabel = test.test_package || test.test_type || test.test_description || "Lab Test";
      setText("[data-pending-bid-id]", `REQ-L${data.appointment_id}`);
      setText("[data-pending-customer]", name);
      setText("[data-pending-phone]", customer.phone || "Phone not provided");
      setText("[data-pending-mode]", displayVisitType(test.preferred_mode));
      setText("[data-pending-location]", location || "Address not provided");
      setText("[data-pending-test]", testLabel);
      setText("[data-pending-slot]", formatDetailDate(test.preferred_date_time));
      setText("[data-pending-proposed-slot]", appointmentSlotLabel(bid.appointment_slot));
      setText("[data-pending-budget]", test.budget ? `₹${Number(test.budget).toLocaleString("en-IN")}` : "Not provided");
      setText("[data-pending-bid-amount]", `₹${Number(bid.total_amount || 0).toLocaleString("en-IN")}`);
      setText("[data-pending-created]", formatDetailDate(data.created_at));
      setText("[data-pending-delivery]", `${Number(bid.delivery_time || 0)} minutes`);
    } catch (error) {
      console.error("Pending bid details API Error:", error);
      setText("[data-pending-customer]", "Unable to load customer details");
      showToast(error.message || "Unable to load bid details.", "error");
    }
  }

  async function loadPendingBidEditor(bidId) {
    const modal = $("#submit-bid");
    const button = $("#update-lab-bid");
    if (!modal || !bidId) return;
    if (button) {
      delete button.dataset.bidId;
      button.disabled = true;
    }
    try {
      const data = await fetchBidDetails(bidId);
      const test = data.test_details || {};
      const bid = data.bid_details || {};
      const testLabel = test.test_package || test.test_type || test.test_description || "Lab Test";
      const budget = test.budget ? `₹${Number(test.budget).toLocaleString("en-IN")}` : "Not provided";
      $("#edit-lab-bid-title").textContent = `Edit Bid — REQ-L${data.appointment_id}`;
      $("[data-edit-bid-test]", modal).textContent = testLabel;
      $("[data-edit-bid-slot]", modal).textContent = `${formatDetailDate(test.preferred_date_time)} · ${displayVisitType(test.preferred_mode)}`;
      $("[data-edit-bid-budget]", modal).textContent = `Budget: ${budget}`;
      $("[data-edit-bid-budget-hint]", modal).textContent = `Customer budget: ${budget}`;
      $("#lab-bid-amount").value = bid.bid_amount || "";
      $("#lab-delivery-time").value = bid.delivery_time || 60;
      $("#lab-bid-message").value = bid.remarks || "";
      selectAppointmentSlot(modal, bid.appointment_slot);
      if (button) {
        button.dataset.bidId = String(bidId);
        button.disabled = bid.bid_status !== "pending";
        button.textContent = bid.bid_status === "pending" ? "Update Bid" : "Bid is no longer editable";
      }
      bidAmount?.dispatchEvent(new Event("input"));
    } catch (error) {
      console.error("Pending bid editor API Error:", error);
      showToast(error.message || "Unable to load this bid for editing.", "error");
    } finally {
      if (button && !button.dataset.bidId) button.disabled = false;
    }
  }

  async function loadAcceptedRequestDetails(bidId) {
    const modal = $("#accepted-request-details");
    const detailsUrlTemplate = page.dataset.detailsUrlTemplate;
    if (!modal || !bidId || !detailsUrlTemplate) {
      showToast("Accepted request details are unavailable.", "error");
      return;
    }

    const setText = (selector, value) => {
      const element = $(selector, modal);
      if (element) element.textContent = value || "—";
    };
    setText("[data-accepted-customer]", "Loading customer...");
    setText("[data-accepted-test]", "Loading test details...");
    setText("[data-accepted-test-description]", "Loading request details...");
    setText("[data-accepted-notes]", "Loading notes...");

    try {
      const url = detailsUrlTemplate.replace("/0/", `/${encodeURIComponent(bidId)}/`);
      const response = await fetch(url, {
        headers: { "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "Unable to load accepted request details.");
      }

      const data = result.data;
      const customer = data.customer || {};
      const test = data.test_details || {};
      const bid = data.bid_details || {};
      const customerName = customer.name || "Customer";
      const visitType = displayVisitType(test.preferred_mode);
      const testLabel = test.test_package || test.test_type || test.test_description || "Lab Test";
      const location = [customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(", ");
      const status = String(bid.bid_status || "accepted").replace(/^\w/, (letter) => letter.toUpperCase());

      setText("[data-accepted-initials]", initials(customerName));
      setText("[data-accepted-customer]", customerName);
      const ageGender = [customer.age ? `${customer.age} yrs` : "", customer.gender || ""].filter(Boolean).join(" · ");
      setText("[data-accepted-meta]", `${data.order_id || `LAB-${data.appointment_id}`} · ${ageGender || "Patient details not provided"}`);
      setText("[data-accepted-phone]", customer.phone || "Phone not provided");
      setText("[data-accepted-email]", customer.email ? `· ${customer.email}` : "");
      setText("[data-accepted-location]", location || "Address not provided");
      setText("[data-accepted-status]", status);
      setText("[data-accepted-test]", testLabel);
      setText("[data-accepted-test-mode]", visitType);
      const modeIcon = visitType === "Home Collection" ? "home" : "apartment";
      setText("[data-accepted-mode-icon]", modeIcon);
      setText("[data-accepted-visit-icon]", modeIcon);
      setText("[data-accepted-test-description]", test.test_description || "No additional test description.");
      setText("[data-accepted-bid-amount]", `₹${Number(bid.total_amount || 0).toLocaleString("en-IN")}`);
      setText("[data-accepted-visit-type]", visitType);
      const offeredSlot = appointmentSlotLabel(bid.appointment_slot);
      setText("[data-accepted-slot]", test.preferred_date_time
        ? `${formatDetailDate(test.preferred_date_time)}${bid.appointment_slot ? ` · Lab offered ${offeredSlot}` : ""}`
        : bid.appointment_slot ? offeredSlot : "Not provided");
      setText("[data-accepted-budget]", test.budget ? `₹${Number(test.budget).toLocaleString("en-IN")}` : "Not provided");
      setText("[data-accepted-requested-at]", formatDetailDate(data.appointment_created_at));
      setText("[data-accepted-at]", formatDetailDate(data.accepted_at || data.updated_at));
      setText("[data-accepted-notes]", bid.remarks || "No additional notes.");

      const legacyModal = $("#my-bid-accepted-details");
      if (legacyModal) {
        const setLegacyText = (selector, value) => {
          const element = $(selector, legacyModal);
          if (element) element.textContent = value || "—";
        };
        const ageGender = [customer.age ? `${customer.age} yrs` : "", customer.gender || ""].filter(Boolean).join(" · ");
        const offeredSlot = appointmentSlotLabel(bid.appointment_slot);
        const appointmentDate = test.preferred_date_time
          ? formatDetailDate(test.preferred_date_time)
          : "Not provided";
        const statusText = String(bid.bid_status || "accepted").replace(/^\w/, (letter) => letter.toUpperCase());

        setLegacyText("[data-legacy-accepted-initials]", initials(customerName));
        setLegacyText("[data-legacy-accepted-customer]", customerName);
        setLegacyText("[data-legacy-accepted-meta]", `${data.order_id || `LAB-${data.appointment_id}`} · ${ageGender || "Patient details not provided"}`);
        setLegacyText("[data-legacy-accepted-status]", statusText);
        setLegacyText("[data-legacy-accepted-service]", testLabel);
        setLegacyText("[data-legacy-accepted-visit-type]", visitType);
        setLegacyText("[data-legacy-accepted-service-type]", test.service_type || "Not specified");
        setLegacyText("[data-legacy-accepted-bid]", `₹${Number(bid.total_amount || 0).toLocaleString("en-IN")}`);
        setLegacyText("[data-legacy-accepted-slot]", offeredSlot);
        setLegacyText("[data-legacy-patient-name]", customerName);
        setLegacyText("[data-legacy-patient-meta]", ageGender || "Not provided");
        setLegacyText("[data-legacy-patient-phone]", customer.phone || "Not provided");
        setLegacyText("[data-legacy-request-id]", data.order_id || `LAB-${data.appointment_id}`);
        setLegacyText("[data-legacy-request-service]", testLabel);
        setLegacyText("[data-legacy-request-visit-type]", visitType);
        setLegacyText("[data-legacy-request-service-type]", test.service_type || "Not specified");
        setLegacyText("[data-legacy-appointment-date]", appointmentDate);
        setLegacyText("[data-legacy-appointment-slot]", offeredSlot);
        setLegacyText("[data-legacy-status]", statusText);
      }
    } catch (error) {
      console.error("Accepted bid details API Error:", error);
      setText("[data-accepted-customer]", "Unable to load customer details");
      setText("[data-accepted-test]", "Unable to load test details");
      setText("[data-accepted-test-description]", "Request details could not be loaded.");
      setText("[data-accepted-notes]", error.message || "Unable to load notes.");
      showToast(error.message || "Unable to load accepted request details.", "error");
    }
  }

  async function loadAssignmentModalData(bidId) {
    const modal = $("#assign-collector-modal");
    const detailsUrlTemplate = page.dataset.detailsUrlTemplate;
    const collectorsUrl = page.dataset.collectorsUrl;
    if (!modal || !bidId || !detailsUrlTemplate || !collectorsUrl) {
      showToast("Collector or accepted request details are unavailable.", "error");
      return;
    }

    const setText = (selector, value) => {
      const element = $(selector, modal);
      if (element) element.textContent = value || "—";
    };
    const collectorValue = $("#assign-collector-modal [data-custom-value]");
    const collectorMenu = $("#assign-collector-modal [data-custom-menu]");
    const collectorInput = $("#assign-collector-id");
    if (collectorValue) collectorValue.textContent = "Loading collectors...";
    if (collectorMenu) collectorMenu.innerHTML = '<p class="px-3 py-2 text-sm text-ashy-blue">Loading collectors...</p>';
    if (collectorInput) collectorInput.value = "";

    try {
      const detailsUrl = detailsUrlTemplate.replace("/0/", `/${encodeURIComponent(bidId)}/`);
      const [detailsResponse, collectorsResponse] = await Promise.all([
        fetch(detailsUrl, { headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" }),
        fetch(collectorsUrl, { headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" }),
      ]);
      const detailsResult = await detailsResponse.json();
      const collectorsResult = await collectorsResponse.json();
      if (!detailsResponse.ok || !detailsResult.success || !detailsResult.data) {
        throw new Error(detailsResult.error || "Unable to load request details.");
      }
      if (!collectorsResponse.ok || !Array.isArray(collectorsResult)) {
        throw new Error(collectorsResult.message || "Unable to load lab team members.");
      }

      const data = detailsResult.data;
      const customer = data.customer || {};
      const test = data.test_details || {};
      const bid = data.bid_details || {};
      const assignment = data.assignment || null;
      const customerName = customer.name || "Customer";
      const visitType = displayVisitType(test.preferred_mode);
      const location = [customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(", ");
      const testLabel = test.test_package || test.test_type || test.test_description || "Lab Test";
      const preferredDate = test.preferred_date_time ? new Date(test.preferred_date_time) : null;
      const dateInput = $("#assign-collection-date");
      const timeInput = $("#assign-pickup-time");
      const today = new Date();
      const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

      setText("[data-assignment-heading]", `${visitType} · LAB-${data.appointment_id}`);
      setText("[data-assignment-initials]", initials(customerName));
      setText("[data-assignment-customer]", customerName);
      setText("[data-assignment-phone]", customer.phone || "Phone not provided");
      setText("[data-assignment-email]", customer.email ? `· ${customer.email}` : "");
      setText("[data-assignment-location]", location || "Address not provided");
      setText("[data-assignment-test]", testLabel);
      setText("[data-assignment-test-description]", test.test_description || "No additional test description.");
      setText("[data-assignment-mode]", visitType);
      const visitIcon = visitType === "Home Collection" ? "home" : "apartment";
      setText("[data-assignment-mode-icon]", visitIcon);
      setText("[data-assignment-visit-icon]", visitIcon);
      setText("[data-assignment-bid-amount]", `₹${Number(bid.total_amount || 0).toLocaleString("en-IN")}`);
      setText("[data-assignment-visit-type]", visitType);
      setText("[data-assignment-preferred-slot]", formatDetailDate(test.preferred_date_time));
      setText("[data-assignment-budget]", test.budget ? `₹${Number(test.budget).toLocaleString("en-IN")}` : "Not provided");
      if (dateInput) {
        dateInput.min = todayValue;
        dateInput.value = assignment?.collection_date || (preferredDate && !Number.isNaN(preferredDate.getTime()) && preferredDate >= new Date(`${todayValue}T00:00:00`)
          ? `${preferredDate.getFullYear()}-${String(preferredDate.getMonth() + 1).padStart(2, "0")}-${String(preferredDate.getDate()).padStart(2, "0")}`
          : "");
      }
      if (timeInput) {
        timeInput.value = assignment?.pickup_time || (preferredDate && !Number.isNaN(preferredDate.getTime())
          ? `${String(preferredDate.getHours()).padStart(2, "0")}:${String(preferredDate.getMinutes()).padStart(2, "0")}`
          : "");
      }
      const sampleInput = $("#assign-sample-tube");
      if (sampleInput) sampleInput.value = assignment?.sample_tube || "";
      const instructions = $("#assign-collector-instructions");
      if (instructions) instructions.value = assignment?.instructions || "";
      setText("[data-assignment-status]", assignment
        ? `Assigned to ${assignment.collector_name} · ${formatDetailDate(`${assignment.collection_date}T${assignment.pickup_time}`)}`
        : "Choose an active team member and save the collection details.");

      const activeCollectors = collectorsResult.filter((collector) => String(collector.status || "").toLowerCase() === "active");
      if (collectorMenu && collectorValue) {
        collectorMenu.replaceChildren();
        if (!activeCollectors.length) {
          collectorValue.textContent = "No active collectors";
          collectorMenu.innerHTML = '<p class="px-3 py-2 text-sm text-ashy-blue">No active lab team members found.</p>';
        } else {
          collectorValue.textContent = "Select collector";
          activeCollectors.forEach((collector) => {
            const option = document.createElement("button");
            option.type = "button";
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", "false");
            option.dataset.value = String(collector.id);
            option.className = "w-full rounded-lg px-3 py-2 text-left text-sm text-dark-black hover:bg-frosted-cloud";
            option.textContent = `${collector.full_name}${collector.specialization ? ` · ${collector.specialization}` : ""}`;
            if (assignment && String(assignment.collector_id) === String(collector.id)) {
              collectorInput.value = String(collector.id);
              collectorValue.textContent = collector.full_name;
              option.setAttribute("aria-selected", "true");
              option.classList.add("bg-light-blue-2");
            }
            option.addEventListener("click", () => {
              if (collectorInput) collectorInput.value = String(collector.id);
              collectorValue.textContent = collector.full_name;
              $$("[data-value]", collectorMenu).forEach((item) => {
                const selected = item === option;
                item.setAttribute("aria-selected", String(selected));
                item.classList.toggle("bg-light-blue-2", selected);
              });
              collectorMenu.classList.add("hidden");
              const trigger = $("[data-custom-trigger]", collectorMenu.parentElement);
              if (trigger) trigger.setAttribute("aria-expanded", "false");
            });
            collectorMenu.appendChild(option);
          });
        }
      }
    } catch (error) {
      console.error("Collector assignment modal API Error:", error);
      setText("[data-assignment-heading]", "Unable to load assignment details");
      if (collectorValue) collectorValue.textContent = "Unable to load collectors";
      if (collectorMenu) collectorMenu.innerHTML = `<p class="px-3 py-2 text-sm text-strong-red1">${escapeHtml(error.message || "Unable to load lab team members.")}</p>`;
      showToast(error.message || "Unable to load collector details.", "error");
    }
  }

  const exportTabLabels = {
    "new-requests": "New Requests",
    "my-bids": "My Bids",
    accepted: "Accepted",
    rejected: "Rejected",
  };
  const exportColumnLabels = {
    "Request/Bid ID": (row, cells) => row.dataset.requestId || (row.dataset.bidId ? `BID-L${row.dataset.bidId}` : cells[0] || ""),
    "Test/Package": (row, cells) => cells[1] || "",
    "Visit Type": (row) => row.dataset.mode || "",
    "Customer Budget": (row, cells) => row.dataset.budget || cells[4] || "",
    "Lab Bid Amount": (row, cells) => row.dataset.bidAmount || (row.dataset.status === "New" ? "" : cells[5] || cells[4] || ""),
    Status: (row, cells) => row.dataset.status || cells[6] || "",
    Deadline: (row) => row.dataset.deadline || "",
  };

  function getExportRows() {
    const scope = $('input[name="offers-export-scope"]:checked')?.value || "current";
    const tabNames = scope === "all" ? Object.keys(exportTabLabels) : [state.activeTab];
    const from = $("#offers-export-from")?.value || "";
    const to = $("#offers-export-to")?.value || "";
    return tabNames.flatMap((tabName) => {
      const panel = $(`#tab-${tabName}`);
      if (!panel) return [];
      return $$("tbody tr[data-row]", panel).filter((row) => {
        const date = row.dataset.date || "";
        if (from && (!date || date < from)) return false;
        if (to && (!date || date > to)) return false;
        return true;
      });
    });
  }

  function updateExportSummary() {
    const label = $("[data-export-current-scope]");
    if (label) {
      const tabName = exportTabLabels[state.activeTab] || "Current tab";
      const tab = $(`#tab-${state.activeTab}`);
      const count = tab ? $$("tbody tr[data-row]", tab).length : 0;
      label.textContent = `Current tab — ${tabName} (${count})`;
    }
    const countLabel = $("[data-export-count]");
    const count = getExportRows().length;
    if (countLabel) countLabel.textContent = `This export will include ${count} record${count === 1 ? "" : "s"}`;
  }

  function csvCell(value) {
    let text = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function getExportData() {
    const selectedColumns = $$('input[name="export-columns"]:checked').map((input) => input.value);
    if (!selectedColumns.length) {
      showToast("Select at least one export column.", "error");
      return null;
    }
    const rows = getExportRows();
    const data = rows.map((row) => {
      const cells = Array.from(row.cells, (cell) => cell.innerText.trim().replace(/\s+/g, " "));
      return selectedColumns.map((column) => (exportColumnLabels[column] || (() => ""))(row, cells));
    });
    return { selectedColumns, data };
  }

  $("#offers-export-from")?.addEventListener("change", updateExportSummary);
  $("#offers-export-to")?.addEventListener("change", updateExportSummary);
  $$('input[name="offers-export-scope"]').forEach((input) => input.addEventListener("change", updateExportSummary));
  tabs.forEach((tab) => tab.addEventListener("click", updateExportSummary));

  $("#export-lab-data")?.addEventListener("click", () => {
    const exportData = getExportData();
    if (!exportData) return;
    if (!exportData.data.length) {
      showToast("There are no records in the selected date range.", "error");
      return;
    }

    const format = $('input[name="offers-export-format"]:checked')?.value || "csv";
    const dateSuffix = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      const content = [exportData.selectedColumns, ...exportData.data]
        .map((row) => row.map(csvCell).join(","))
        .join("\r\n");
      const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `lab-offers-bids-${dateSuffix}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } else {
      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        showToast("Allow pop-ups to print or save this export as PDF.", "error");
        return;
      }
      const tableHeaders = exportData.selectedColumns.map((column) => `<th>${escapeHtml(column)}</th>`).join("");
      const tableRows = exportData.data.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("");
      printWindow.document.write(`<!doctype html><html><head><title>Lab Offers &amp; Bids</title><style>body{font:12px Arial,sans-serif;padding:24px;color:#172033}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#eaf4ff}@media print{body{padding:0}}</style></head><body><h1>Lab Offers &amp; Bids</h1><p>${exportData.data.length} records · Exported ${escapeHtml(dateSuffix)}</p><table><thead><tr>${tableHeaders}</tr></thead><tbody>${tableRows}</tbody></table><script>window.onload=function(){window.print();};</script></body></html>`);
      printWindow.document.close();
    }
    closeModal($("#export-offers-bids"));
    showToast("Export is ready.");
  });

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
  function appointmentSlotValue(value) {
    const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!match) return "";
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (minutes > 59 || hours > 23) return "";
    if (match[3]) {
      if (hours < 1 || hours > 12) return "";
      hours = (hours % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0);
    }
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  function appointmentSlotLabel(value) {
    const normalized = appointmentSlotValue(value);
    if (!normalized) return "Not selected";
    const [hours, minutes] = normalized.split(":").map(Number);
    return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
  }

  function selectAppointmentSlot(modal, value) {
    const selectedValue = appointmentSlotValue(value);
    const hiddenInput = modal ? $("[data-appointment-slot]", modal) : null;
    if (hiddenInput) hiddenInput.value = selectedValue;
    const slotFieldset = hiddenInput?.closest("fieldset");
    slotFieldset?.removeAttribute("aria-invalid");
    const slotError = $("[data-appointment-slot-error]", modal);
    if (slotError) slotError.hidden = true;
    $$("[data-slot]", modal).forEach((option) => {
      const selected = appointmentSlotValue(option.textContent) === selectedValue && Boolean(selectedValue);
      option.classList.remove(...option.dataset.on.split(" "));
      option.classList.remove(...option.dataset.off.split(" "));
      option.classList.add(...(selected ? option.dataset.on : option.dataset.off).split(" "));
      option.setAttribute("aria-pressed", String(selected));
    });
  }

  appointmentSlots.forEach((slot) => {
    slot.addEventListener("click", () => {
      const modal = slot.closest(".ob-modal");
      selectAppointmentSlot(modal, slot.textContent);
    });
  });

  const bidAmount = $("#lab-bid-amount");
  const totalQuotedAmount = $("#lab-total-quoted");
  bidAmount?.addEventListener("input", () => {
    if (totalQuotedAmount) totalQuotedAmount.textContent = `₹${(Number(bidAmount.value) || 0).toLocaleString("en-IN")}`;
  });

  const newBidAmount = $("#new-bid-amount");
  const newTotalQuotedAmount = $("#new-total-quoted");
  newBidAmount?.addEventListener("input", () => {
    if (newTotalQuotedAmount) newTotalQuotedAmount.textContent = `₹${(Number(newBidAmount.value) || 0).toLocaleString("en-IN")}`;
  });

  const submitNewBidButton = $("#submit-new-lab-bid");
  submitNewBidButton?.addEventListener("click", async () => {
    if (!selectedLabAppointment?.id) {
      showToast("Select a lab request before submitting a bid.", "error");
      return;
    }
    const amount = Number($("#new-bid-amount")?.value || 0);
    if (amount <= 0) {
      showToast("Enter a valid bid amount.", "error");
      return;
    }
    const deliveryTime = Number($("#new-bid-delivery-time")?.value || 0);
    if (!Number.isInteger(deliveryTime) || deliveryTime < 1 || deliveryTime > 10080) {
      showToast("Enter a result turnaround time between 1 minute and 7 days.", "error");
      return;
    }
    const appointmentSlot = $("#new-request-submit-bid [data-appointment-slot]")?.value;
    if (!appointmentSlot) {
      const modal = $("#new-request-submit-bid");
      const slotFieldset = $("[data-appointment-slot]", modal)?.closest("fieldset");
      const slotError = $("[data-appointment-slot-error]", modal);
      if (slotFieldset) slotFieldset.setAttribute("aria-invalid", "true");
      if (slotError) slotError.hidden = false;
      $("[data-slot]", modal)?.focus();
      return;
    }
    const submitTemplate = page.dataset.submitUrlTemplate;
    if (!submitTemplate) {
      showToast("Bid submission is not configured.", "error");
      return;
    }
    const url = submitTemplate.replace("/0/", `/${selectedLabAppointment.id}/`);
    submitNewBidButton.disabled = true;
    submitNewBidButton.textContent = "Submitting...";
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken(), "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
        body: JSON.stringify({
          bid_amount: amount,
          bid_gst: 0,
          delivery_time: deliveryTime,
          appointment_slot: appointmentSlot,
          remarks: $("#new-bid-message")?.value || "",
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        showToast(result.error || "Unable to submit bid.", "error");
        return;
      }
      closeModal($("#new-request-submit-bid"));
      showToast(result.message || "Bid submitted successfully.");
      await Promise.all([loadNewRequests(), loadMyBids()]);
    } catch (error) {
      console.error("Lab Bid submit error:", error);
      showToast("Something went wrong while submitting the bid.", "error");
    } finally {
      submitNewBidButton.disabled = false;
      submitNewBidButton.textContent = "Submit Bid";
    }
  });

  $("#update-lab-bid")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const bidId = button.dataset.bidId;
    const updateTemplate = page.dataset.updateUrlTemplate;
    const amount = Number($("#lab-bid-amount")?.value || 0);
    const deliveryTime = Number($("#lab-delivery-time")?.value || 0);
    const appointmentSlot = $("#submit-bid [data-appointment-slot]")?.value;
    if (!bidId || !updateTemplate) {
      showToast("Select a pending bid to update.", "error");
      return;
    }
    if (amount <= 0 || !Number.isInteger(deliveryTime) || deliveryTime < 1 || deliveryTime > 10080) {
      showToast("Enter a valid bid amount and result turnaround time.", "error");
      return;
    }
    if (!appointmentSlot) {
      showToast("Choose an appointment slot for your bid.", "error");
      return;
    }
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = "Updating...";
    try {
      const response = await fetch(updateTemplate.replace("/0/", `/${encodeURIComponent(bidId)}/`), {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken(), "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
        body: JSON.stringify({
          bid_amount: amount,
          bid_gst: 0,
          delivery_time: deliveryTime,
          appointment_slot: appointmentSlot,
          remarks: $("#lab-bid-message")?.value || "",
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to update bid.");
      closeModal($("#submit-bid"));
      showToast(result.message || "Bid updated successfully.");
      await loadMyBids();
    } catch (error) {
      showToast(error.message || "Unable to update bid.", "error");
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  async function cancelPendingBid(bidId, button) {
    const cancelTemplate = page.dataset.cancelUrlTemplate;
    if (!bidId || !cancelTemplate) {
      showToast("Bid cancellation is not configured.", "error");
      return;
    }
    if (button) button.disabled = true;
    try {
      const response = await fetch(cancelTemplate.replace("/0/", `/${encodeURIComponent(bidId)}/`), {
        method: "POST",
        headers: { "X-CSRFToken": getCsrfToken(), "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to cancel bid.");
      closeModal($("#withdraw-bid-confirmation"));
      closeModal($("#my-bid-awaiting-details"));
      showToast(result.message || "Bid cancelled successfully.");
      await Promise.all([loadMyBids(), loadNewRequests()]);
    } catch (error) {
      showToast(error.message || "Unable to cancel bid.", "error");
    } finally {
      if (button) button.disabled = false;
    }
  }

  document.addEventListener("click", (event) => {
    const cancelButton = event.target.closest("[data-cancel-bid]");
    if (!cancelButton) return;
    selectedPendingBidId = cancelButton.dataset.cancelBid;
    openModal("withdraw-bid-confirmation");
  });

  $("#confirm-withdraw-bid")?.addEventListener("click", async (event) => {
    await cancelPendingBid(selectedPendingBidId, event.currentTarget);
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

  $("#assign-collector-submit")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const assignmentTemplate = page.dataset.assignmentUrlTemplate;
    const collectorId = $("#assign-collector-id")?.value;
    const collectionDate = $("#assign-collection-date")?.value;
    const pickupTime = $("#assign-pickup-time")?.value;
    if (!selectedAcceptedBidId || !assignmentTemplate) {
      showToast("Select an accepted request before assigning a collector.", "error");
      return;
    }
    if (!collectorId || !collectionDate || !pickupTime) {
      showToast("Select a collector, collection date, and pickup time.", "error");
      return;
    }

    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = "Saving...";
    try {
      const response = await fetch(assignmentTemplate.replace("/0/", `/${encodeURIComponent(selectedAcceptedBidId)}/`), {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken(), "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
        body: JSON.stringify({
          collector_id: collectorId,
          collection_date: collectionDate,
          pickup_time: pickupTime,
          sample_tube: $("#assign-sample-tube")?.value || "",
          instructions: $("#assign-collector-instructions")?.value || "",
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to save collector assignment.");
      closeModal($("#assign-collector-modal"));
      showToast(result.message || "Collector assignment saved.");
      await loadAcceptedOrders();
    } catch (error) {
      showToast(error.message || "Unable to save collector assignment.", "error");
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  /* ===================== AUTO BID SETTINGS ===================== */
  const saveAutoBidButton = $("#save-auto-bid-settings");
  const autoBidToggle = $("#auto-bid-toggle");
  const autoBidStatus = $("[data-auto-bid-status]");
  const autoBidSaveState = $("[data-auto-bid-save-state]");
  const autoBidRetryButton = $("[data-auto-bid-retry]");
  const autoBidSettingsPanel = $("#tab-auto-bid");
  let autoBidSettingsLoaded = false;
  let hydratingAutoBidSettings = false;
  if (saveAutoBidButton) saveAutoBidButton.disabled = true;

  function setAutoBidSaveState(message, isError = false) {
    if (!autoBidSaveState) return;
    autoBidSaveState.textContent = message;
    autoBidSaveState.classList.toggle("text-strong-red1", isError);
    autoBidSaveState.classList.toggle("text-ashy-blue", !isError);
  }

  function setAutoBidRetryVisible(visible) {
    autoBidRetryButton?.classList.toggle("hidden", !visible);
  }

  function markAutoBidSettingsDirty() {
    if (!autoBidSettingsLoaded || hydratingAutoBidSettings) return;
    setAutoBidSaveState("Unsaved changes");
  }

  autoBidToggle?.addEventListener("change", () => {
    if (!autoBidStatus) return;
    autoBidStatus.innerHTML = autoBidToggle.checked
      ? '<span class="h-1.5 w-1.5 rounded-full bg-kyc-green"></span>Auto Bid is active'
      : '<span class="h-1.5 w-1.5 rounded-full bg-shazam-blue"></span>Auto Bid is paused';
    autoBidStatus.classList.toggle("border-kyc-green", autoBidToggle.checked);
    autoBidStatus.classList.toggle("text-kyc-green", autoBidToggle.checked);
    autoBidStatus.classList.toggle("border-shazam-blue", !autoBidToggle.checked);
    autoBidStatus.classList.toggle("text-shazam-blue", !autoBidToggle.checked);
    markAutoBidSettingsDirty();
  });

  const autoBidGetUrl = page.dataset.autobidGetUrl;
  const autoBidSaveUrl = page.dataset.autobidSaveUrl;
  autoBidSettingsPanel?.addEventListener("input", markAutoBidSettingsDirty);
  autoBidSettingsPanel?.addEventListener("change", markAutoBidSettingsDirty);
  autoBidSettingsPanel?.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("[data-value]")) {
      markAutoBidSettingsDirty();
    }
  });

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

  function applyAutoBidSettings(data) {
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
  }

  function renderAutoBidActivity(activity) {
    const container = $("[data-auto-bid-activity]");
    if (!container) return;
    if (!activity.length) {
      container.innerHTML = '<p class="py-8 text-center text-sm text-ashy-blue">No automatic bids have been submitted yet.</p>';
      return;
    }
    container.innerHTML = `<ul class="divide-y divide-gray-100">${activity.map((item) => `
      <li class="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div class="min-w-0">
          <p class="truncate font-medium text-dark-black">${escapeHtml(item.test)}</p>
          <p class="text-xs text-ashy-blue">Request LAB-${escapeHtml(item.appointment_id)} · ${escapeHtml(item.created_at)}</p>
        </div>
        <div class="flex shrink-0 items-center gap-3">
          <span class="font-semibold text-dark-black">₹${Number(item.total_amount || 0).toLocaleString("en-IN")}</span>
          <span class="rounded-full bg-light-blue-2 px-2 py-1 text-xs text-shazam-blue">${escapeHtml(item.status)}</span>
        </div>
      </li>`).join("")}</ul>`;
  }

  function setAutoBidExecutionStatus(message) {
    const status = $("[data-auto-bid-execution-status]");
    if (status) status.textContent = message || "Auto Bid readiness is unavailable.";
  }

  async function loadAutoBidSettings() {
    if (!autoBidGetUrl) {
      setAutoBidSaveState("Settings endpoint is not configured", true);
      showToast("Auto Bid settings could not be loaded.", "error");
      return;
    }
    if (autoBidToggle) autoBidToggle.disabled = true;
    if (saveAutoBidButton) saveAutoBidButton.disabled = true;
    setAutoBidRetryVisible(false);
    setAutoBidSaveState("Loading settings...");
    try {
      const response = await fetch(autoBidGetUrl, {
        headers: { "X-Requested-With": "XMLHttpRequest" },
        credentials: "same-origin",
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "Unable to load Auto Bid settings.");
      }
      hydratingAutoBidSettings = true;
      applyAutoBidSettings(result.data);
      renderAutoBidActivity(Array.isArray(result.activity) ? result.activity : []);
      setAutoBidExecutionStatus(result.execution_status);
      autoBidSettingsLoaded = true;
      setAutoBidSaveState("Settings loaded");
      if (saveAutoBidButton) saveAutoBidButton.disabled = false;
    } catch (error) {
      console.error("Error loading Auto Bid settings:", error);
      setAutoBidSaveState("Unable to load settings", true);
      setAutoBidRetryVisible(true);
      showToast(error.message || "Unable to load Auto Bid settings.", "error");
    } finally {
      hydratingAutoBidSettings = false;
      if (autoBidToggle) autoBidToggle.disabled = false;
    }
  }

  autoBidRetryButton?.addEventListener("click", loadAutoBidSettings);

  saveAutoBidButton?.addEventListener("click", async () => {
    if (!autoBidSaveUrl) {
      showToast("Auto Bid settings are not connected to the server.", "error");
      return;
    }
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
      setAutoBidSaveState("Saving settings...");
      const response = await fetch(autoBidSaveUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCsrfToken(),
          "X-Requested-With": "XMLHttpRequest",
        },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "Unable to save Auto Bid settings.");
      }
      hydratingAutoBidSettings = true;
      applyAutoBidSettings(result.data);
      autoBidSettingsLoaded = true;
      setAutoBidExecutionStatus(result.execution_status);
      setAutoBidSaveState("All settings saved");
      showToast(result.message || "Auto Bid Settings saved successfully!", "success");
    } catch (error) {
      console.error("Auto Bid save error:", error);
      setAutoBidSaveState("Save failed", true);
      showToast(error.message || "Something went wrong while saving settings.", "error");
    } finally {
      hydratingAutoBidSettings = false;
      saveAutoBidButton.disabled = false;
      saveAutoBidButton.textContent = "Save Changes";
    }
  });

  const requestedTab = new URLSearchParams(window.location.search).get("tab");
  const initialTab = requestedTab === "auto-bid" && tabs.some((tab) => tab.dataset.tab === requestedTab)
    ? requestedTab
    : "new-requests";
  setTab(initialTab);
  loadNewRequests();
  loadMyBids();
  loadRejectedBids();
  loadAcceptedOrders();
  loadAutoBidSettings();
});
