  document.addEventListener("DOMContentLoaded", () => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const dateTimeDisplay = $("#offers-page-date-time");
  if (dateTimeDisplay) {
    const updatePageDate = () => {
      dateTimeDisplay.textContent = new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(new Date());
    };
    updatePageDate();
    window.setInterval(updatePageDate, 60 * 1000);
  }
  /* =====================  MAIN TABS  ===================== */
  const tabs = $$(".ob-tab");
  const panels = $$(".ob-panel");
  const controls = $("#list-controls");
  const emergencyResponseWindowMs = 15 * 60 * 1000;
  let currentTab = "new-requests";
  let showEmergencyRequestsDueSoonOnly = false;

  function showTab(name) {
    currentTab = name;
    panels.forEach((p) => p.classList.toggle("hidden", p.id !== `tab-${name}`));
    tabs.forEach((t) => {
      const on = t.dataset.tab === name;
      t.dataset.active.split(" ").forEach((c) => t.classList.toggle(c, on));
      t.classList.toggle("border-transparent", !on);
      t.classList.toggle("font-semibold", !on);
      t.classList.toggle("font-bold", on);
    });
    controls.classList.toggle("hidden", name === "auto-bid");
    // urgency filter only exists on New Requests
    $$("[data-only]").forEach((el) => el.classList.toggle("hidden", el.dataset.only !== name));
    resetFilters();
  }
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));
  $$("[data-tab-jump]").forEach((button) => {
    button.addEventListener("click", () => {
      const tab = button.dataset.tabJump;
      showTab(tab);
      if (tab === "new-requests") {
        showEmergencyRequestsDueSoonOnly = true;
        applyFilters();
        $("#tab-new-requests table")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    });
  });

  /* =====================  FILTERS  ===================== */
  const searchInput = $("#ob-search");
  const filterBar = $("#filter-bar");
  // const DEFAULTS = { service: "All Services", mode: "All Visit type", urgency: "All Priorities", status: "All Status", from: "", to: "", min: "", max: "" };
  const DEFAULTS = { service: "All Tests", mode: "All Visit type", urgency: "All Priorities", status: "All Status", from: "", to: "", min: "", max: "" };
  let F = { ...DEFAULTS };
  const pageState = {};

  const fmt = (iso) => {
    if (!iso) return "";
    const [y, m, d] = iso.split("-");
    const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${+d} ${M[+m - 1]} ${y}`;
  };

  function closeMenus(except) {
    $$("[data-dd-menu]").forEach((m) => {
      if (m !== except) m.classList.add("hidden");
    });
  }

  function applyFilters() {
    const panel = $(`#tab-${currentTab}`);
    if (!panel || currentTab === "auto-bid") return;
    const q = searchInput.value.trim().toLowerCase();
    const rows = $$("tbody tr[data-row]", panel);
    const matches = [];
    rows.forEach((tr) => {
      const d = tr.dataset;
      let ok = true;
      if (q && !tr.textContent.toLowerCase().includes(q)) ok = false;
      if (F.service !== DEFAULTS.service && !tr.textContent.toLowerCase().includes(F.service.toLowerCase())) ok = false;
      // if (F.mode !== DEFAULTS.mode && d.mode !== F.mode) ok = false;
      if (F.mode !== DEFAULTS.mode && (d.mode || "").toLowerCase() !== F.mode.toLowerCase()) ok = false;
      if (F.urgency !== DEFAULTS.urgency && d.urgency && d.urgency !== F.urgency) ok = false;
      if (F.status !== DEFAULTS.status) {
        const status = (d.status || tr.textContent).toLowerCase();
        const requestedStatus = F.status.toLowerCase();
        const matchesSubmitted = requestedStatus === "submitted" && status.includes("awaiting");
        if (!status.includes(requestedStatus) && !matchesSubmitted) ok = false;
      }
      if (F.from && d.date < F.from) ok = false;
      if (F.to && d.date > F.to) ok = false;
      if (F.min !== "" && +d.price < +F.min) ok = false;
      if (F.max !== "" && +d.price > +F.max) ok = false;
      if (currentTab === "new-requests" && showEmergencyRequestsDueSoonOnly) {
        const deadline = Number(d.emergencyResponseDeadline);
        const remaining = deadline - Date.now();
        if (
          !deadline ||
          remaining <= 0 ||
          remaining > emergencyResponseWindowMs
        ) {
          ok = false;
        }
      }
      if (ok) matches.push(tr);
    });
    const pagination = pageState[currentTab] || (pageState[currentTab] = { page: 1, size: 5 });
    const pageCount = Math.max(1, Math.ceil(matches.length / pagination.size));
    pagination.page = Math.min(pagination.page, pageCount);
    const start = (pagination.page - 1) * pagination.size;
    const end = Math.min(start + pagination.size, matches.length);
    rows.forEach((row) => row.classList.toggle("hidden", true));
    matches.slice(start, end).forEach((row) => row.classList.remove("hidden"));
    const empty = $("tr[data-empty]", panel);
    if (empty) empty.classList.toggle("hidden", matches.length !== 0);
    const label = $(".ob-showing", panel);
    if (label) {
      const active = q || JSON.stringify(F) !== JSON.stringify(DEFAULTS);
      label.textContent = matches.length
        ? `Showing ${start + 1}-${end} of ${matches.length}`
        : `Showing 0 of ${rows.length}`;
      if (!active && matches.length === rows.length && rows.length === 0) {
        label.textContent = label.dataset.default || "Showing 0";
      }
    }
    const footer = $(".ob-showing", panel)?.parentElement;
    if (footer) {
      const buttons = $$("button", footer);
      const previous = buttons[0];
      const next = buttons[1];
      const pageLabel = footer.querySelector("span:not(.ob-showing)");
      if (previous) {
        previous.disabled = pagination.page <= 1;
        previous.classList.toggle("opacity-50", previous.disabled);
      }
      if (next) {
        next.disabled = pagination.page >= pageCount;
        next.classList.toggle("opacity-50", next.disabled);
      }
      if (pageLabel) pageLabel.textContent = `${pagination.page}/${pageCount}`;
    }
  }

  function markSelected(menu, value) {
    const sel = (menu.dataset.sel || "").split(" ");
    $$(".ob-opt", menu).forEach((o) => {
      const on = o.dataset.v === value;
      sel.forEach((c) => o.classList.toggle(c, on));
      o.classList.toggle("text-slate-800", !on);
    });
  }

  function resetFilters() {
    F = { ...DEFAULTS };
    showEmergencyRequestsDueSoonOnly = false;
    if (pageState[currentTab]) pageState[currentTab].page = 1;
    searchInput.value = "";
    $$("[data-dd]").forEach((dd) => {
      const label = $("[data-dd-label]", dd);
      const menu = $("[data-dd-menu]", dd);
      const opt = $(".ob-opt", menu);
      if (opt) {
        label.textContent = opt.dataset.v;
        markSelected(menu, opt.dataset.v);
      } else if (menu.contains($("#range-from"))) {
        label.textContent = "Custom Range";
      } else {
        label.textContent = "Price Range";
      }
    });
    ["#range-from", "#range-to", "#price-min", "#price-max"].forEach((id) => {
      const input = $(id);
      if (input) input.value = "";
    });
    closeMenus();
    applyFilters();
  }

  $("#filter-toggle").addEventListener("click", () => {
    filterBar.classList.toggle("hidden");
    filterBar.classList.toggle("flex");
    closeMenus();
  });

  $$("[data-dd-trigger]").forEach((t) =>
    t.addEventListener("click", (e) => {
      e.stopPropagation();
      const menu = $("[data-dd-menu]", t.closest("[data-dd]"));
      closeMenus(menu);
      menu.classList.toggle("hidden");
    })
  );

  // single-choice lists (mode, urgency)
  $$(".ob-opt").forEach((o) =>
    o.addEventListener("click", () => {
      const dd = o.closest("[data-dd]");
      F[o.dataset.filter] = o.dataset.v;
      $("[data-dd-label]", dd).textContent = o.dataset.v;
      markSelected($("[data-dd-menu]", dd), o.dataset.v);
      closeMenus();
      applyFilters();
    })
  );

  // range cards (date, price)
  $$("[data-range-apply]").forEach((b) =>
    b.addEventListener("click", () => {
      const dd = b.closest("[data-dd]");
      const label = $("[data-dd-label]", dd);
      if (b.dataset.rangeApply === "date") {
        F.from = $("#range-from").value;
        F.to = $("#range-to").value;
        label.textContent = F.from || F.to ? `${fmt(F.from) || "Any"} - ${fmt(F.to) || "Any"}` : "Custom Range";
      } else {
        F.min = $("#price-min").value;
        F.max = $("#price-max").value;
        label.textContent =
          F.min !== "" || F.max !== "" ? `\u20B9${F.min || 0} - ${F.max !== "" ? "\u20B9" + F.max : "Any"}` : "Price Range";
      }
      closeMenus();
      applyFilters();
    })
  );
  $$("[data-range-cancel]").forEach((b) =>
    b.addEventListener("click", () => {
      const isDate = b.dataset.rangeCancel === "date";
      const ids = isDate ? ["#range-from", "#range-to"] : ["#price-min", "#price-max"];
      ids.forEach((id) => ($(id).value = ""));
      if (isDate) {
        F.from = F.to = "";
        $("[data-dd-label]", b.closest("[data-dd]")).textContent = "Custom Range";
      } else {
        F.min = F.max = "";
        $("[data-dd-label]", b.closest("[data-dd]")).textContent = "Price Range";
      }
      closeMenus();
      applyFilters();
    })
  );

  $("#filter-reset").addEventListener("click", resetFilters);
  searchInput.addEventListener("input", applyFilters);
  $$("[data-dd-menu]").forEach((m) => m.addEventListener("click", (e) => e.stopPropagation()));
  document.addEventListener("click", () => closeMenus());

  /* =====================  MODALS  ===================== */
  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove("hidden");
    m.classList.add("flex");
  }
  function closeModal(m) {
    m.classList.add("hidden");
    m.classList.remove("flex");
  }
  const rowMenuParents = new WeakMap();
  const rowMenuByTrigger = new WeakMap();
  function closeRowMenu(menu) {
    if (!menu) return;
    menu.classList.add("hidden");
    menu.removeAttribute("style");
    const parent = rowMenuParents.get(menu);
    if (parent && menu.parentElement === document.documentElement) parent.appendChild(menu);
  }
  function openRowMenu(trigger) {
    const menu = rowMenuByTrigger.get(trigger);
    if (!menu) return;

    $$('[data-row-menu]').forEach((otherMenu) => {
      if (otherMenu !== menu) closeRowMenu(otherMenu);
    });

    if (!rowMenuParents.has(menu)) rowMenuParents.set(menu, menu.parentElement);
    // Keep fixed coordinates outside the dashboard body's CSS zoom context.
    document.documentElement.appendChild(menu);
    menu.classList.remove('hidden');

    Object.assign(menu.style, {
      position: 'fixed',
      left: '0px',
      top: '0px',
      right: 'auto',
      bottom: 'auto',
      transform: 'none',
      margin: '0',
      zIndex: '9999',
    });

    const rect = trigger.getBoundingClientRect();
    const { width: menuWidth } = menu.getBoundingClientRect();
    const padding = 12;
    const gap = 4;
    const left = Math.max(
      padding,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - padding)
    );
    const top = Math.max(padding, rect.bottom + gap);

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.style.maxHeight = `${Math.max(80, window.innerHeight - top - padding)}px`;
    menu.style.overflowY = 'auto';
    trigger.setAttribute('aria-expanded', 'true');
  }
  function closeAll() {
    $$(".ob-modal").forEach(closeModal);
    $$("[data-row-menu]").forEach((menu) => closeRowMenu(menu));
    $$("[data-row-menu-trigger]").forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
  }

  /* ---------- Accepted appointment calendar ---------- */
  const appointmentCalendarGrid = $("#appointment-calendar-grid");
  let appointmentCalendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let selectedAppointmentDate = new Date();
  let selectedAppointmentTime = "";
  const appointmentDateKey = (date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  const renderAppointmentCalendar = () => {
    if (!appointmentCalendarGrid) return;
    const monthLabel = $("#appointment-calendar-month");
    if (monthLabel) monthLabel.textContent = appointmentCalendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const firstDay = new Date(appointmentCalendarMonth.getFullYear(), appointmentCalendarMonth.getMonth(), 1);
    const startDate = new Date(firstDay.getFullYear(), firstDay.getMonth(), 1 - firstDay.getDay());
    appointmentCalendarGrid.innerHTML = Array.from({ length: 42 }, (_, index) => {
      const day = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + index);
      const selected = appointmentDateKey(day) === appointmentDateKey(selectedAppointmentDate);
      const inMonth = day.getMonth() === appointmentCalendarMonth.getMonth();
      return `<button type="button" data-calendar-day="${appointmentDateKey(day)}" aria-pressed="${selected}" class="mx-auto my-0.5 flex h-7 w-7 items-center justify-center rounded-full text-xs ${selected ? "bg-shazam-blue font-semibold text-white" : inMonth ? "text-dark-gray hover:bg-sky-50" : "text-gray-300 hover:bg-gray-50"}">${day.getDate()}</button>`;
    }).join("");
    const dateTime = $("#appointment-date-time");
    const selectedLabel = $("#appointment-selected-label");
    if (dateTime) dateTime.textContent = `${selectedAppointmentDate.getDate()} ${selectedAppointmentDate.toLocaleDateString("en-US", { month: "short" })} ${selectedAppointmentDate.getFullYear()}, ${selectedAppointmentTime || "Time not set"}`;
    if (selectedLabel) {
      const isReferenceDate = appointmentDateKey(selectedAppointmentDate) === appointmentDateKey(new Date());
      selectedLabel.textContent = `${isReferenceDate ? "Today" : selectedAppointmentDate.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })} · ${selectedAppointmentTime || "Time not set"}`;
    }
    const summaryTime = $("#appointment-summary-time");
    if (summaryTime) summaryTime.textContent = selectedLabel?.textContent.replace(" · ", ", ") || "Time not set";
  };
  function configureAppointmentCalendar(record) {
    if (record.date) {
      const [year, month, day] = record.date.split("-").map(Number);
      selectedAppointmentDate = new Date(year, month - 1, day);
      appointmentCalendarMonth = new Date(year, month - 1, 1);
    }
    selectedAppointmentTime = record.time || "";
    renderAppointmentCalendar();
    const dateTime = $("#appointment-date-time");
    const summary = $("#appointment-summary-time");
    if (dateTime) dateTime.textContent = `${formatDate(record.date)}, ${selectedAppointmentTime || "Time not set"}`;
    if (summary) summary.textContent = `${formatDate(record.date)}, ${selectedAppointmentTime || "Time not set"}`;
    setText($("#appointment-service"), record.service);
    setText($("#appointment-mode"), record.mode);
    setText($("#appointment-status"), record.status || record.bid_status || "Status unavailable");
    setText($("#appointment-hospital-name"), offersData?.hospital_name);
  }
  $("[data-calendar-prev]")?.addEventListener("click", () => {
    appointmentCalendarMonth = new Date(appointmentCalendarMonth.getFullYear(), appointmentCalendarMonth.getMonth() - 1, 1);
    renderAppointmentCalendar();
  });
  $("[data-calendar-next]")?.addEventListener("click", () => {
    appointmentCalendarMonth = new Date(appointmentCalendarMonth.getFullYear(), appointmentCalendarMonth.getMonth() + 1, 1);
    renderAppointmentCalendar();
  });
  appointmentCalendarGrid?.addEventListener("click", (event) => {
    const dayButton = event.target.closest("[data-calendar-day]");
    if (!dayButton) return;
    const [year, month, day] = dayButton.dataset.calendarDay.split("-").map(Number);
    selectedAppointmentDate = new Date(year, month - 1, day);
    appointmentCalendarMonth = new Date(year, month - 1, 1);
    renderAppointmentCalendar();
  });
  renderAppointmentCalendar();

  /* ---------- Bid details ---------- */
  const subtabs = $$(".bd-subtab");
  const panes = $$(".bd-pane");
  const activeSub = ["font-semibold", "text-shazam-blue", "underline"];

  function showSubtab(id) {
    panes.forEach((p) => p.classList.toggle("hidden", p.id !== id));
    subtabs.forEach((b) => {
      const on = b.dataset.subtab === id;
      activeSub.forEach((c) => b.classList.toggle(c, on));
      b.classList.toggle("text-slate-800", !on);
    });
  }
  subtabs.forEach((b) => b.addEventListener("click", () => showSubtab(b.dataset.subtab)));

  function configureBidDetails(status, bid) {
    const won = status === "won";
    if (bid) $("#bd-bid").textContent = bid;
    $("#bd-badge-won").classList.toggle("hidden", !won);
    $("#bd-badge-pending").classList.toggle("hidden", won);
    $("#bd-banner-won").classList.toggle("hidden", !won);
    $("#bd-banner-pending").classList.toggle("hidden", won);
    $("#bd-footer-won").classList.toggle("hidden", !won);
    $("#bd-footer-pending").classList.toggle("hidden", won);
    showSubtab("bd-overview");
  }

  /* ---------- Edit bid: step 1 -> step 2 ---------- */
  const steps = $$(".eb-step");
  const confirmBox = $("#eb-confirm");
  const saveBtn = $("#eb-save");
  const showStep = (n) => steps.forEach((s) => s.classList.toggle("hidden", s.id !== `eb-step-${n}`));
  function resetEditBid() {
    showStep(1);
    if (confirmBox) confirmBox.checked = false;
    if (saveBtn) saveBtn.disabled = true;
  }
  $("#eb-review")?.addEventListener("click", () => showStep(2));
  $("#eb-back")?.addEventListener("click", () => showStep(1));
  confirmBox?.addEventListener("change", () => {
    if (saveBtn) saveBtn.disabled = !confirmBox.checked;
  });

  /* ---------- Open / close wiring ---------- */
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-row-menu-trigger]") && !e.target.closest("[data-row-menu]")) {
      $$("[data-row-menu]").forEach((menu) => closeRowMenu(menu));
      $$("[data-row-menu-trigger]").forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
    }
    const action = e.target.closest("[data-action]");
    if (action) {
      e.preventDefault();
      if (action.dataset.action === "save-request-draft") {
        saveCurrentDraft().catch((error) => showNotice(error.message, true));
        return;
      }
      if (action.dataset.action === "confirm-withdraw-bid") {
        withdrawCurrentBid().catch((error) => showNotice(error.message, true));
        return;
      }
      if (action.dataset.action === "share-request") {
        shareCurrentRequest(action.dataset.recordId).catch((error) => showNotice(error.message, true));
        return;
      }
    }
    if (e.target.closest("#save-bid-draft")) {
      e.preventDefault();
      saveCurrentDraft().catch((error) => showNotice(error.message, true));
      return;
    }
    if (e.target.closest("#submit-bid-action")) {
      e.preventDefault();
      submitCurrentBid().catch((error) => showNotice(error.message, true));
      return;
    }
    const opener = e.target.closest("[data-open]");
    if (opener && !opener.disabled) {
      const target = opener.dataset.open;
      const recordKey = opener.dataset.recordKey || opener.dataset.recordId;
      if (recordKey && recordsById.has(String(recordKey))) {
        currentRecord = recordsById.get(String(recordKey));
      }
      if (target === "request-details" && currentRecord) populateRequestDetails(currentRecord);
      if (target === "view-bid-details" && currentRecord) populateViewBidDetails(currentRecord);
      if (target === "submit-bid" && currentRecord) populateBidForm(currentRecord);
      if (target === "my-bid-awaiting-details" && currentRecord) populateBidDetails("my-bid-awaiting-details", currentRecord);
      if (target === "my-bid-rejected" && currentRecord) populateBidDetails("my-bid-rejected", currentRecord);
      if (target === "my-bid-accepted-details" && currentRecord) populateBidDetails("my-bid-accepted-details", currentRecord);
      if (target === "completed-request-details" && currentRecord) populateBidDetails("completed-request-details", currentRecord);
      if (target === "completion-record" && currentRecord) populateBidDetails("completion-record", currentRecord);
      if (target === "withdraw-bid-confirmation" && currentRecord) {
        const confirmButton = $("#withdraw-bid-confirm");
        if (confirmButton) confirmButton.dataset.bidId = currentRecord.bid_id || "";
      }
      if (target === "appointment-details" && currentRecord) configureAppointmentCalendar(currentRecord);
      if (target === "prescription-preview") {
        const returnTo = opener.dataset.return || opener.closest(".ob-modal")?.id || "request-details";
        const preview = document.getElementById(target);
        $$('[data-close][data-return]', preview).forEach((button) => (button.dataset.return = returnTo));
      }
      if (target === "bid-details") configureBidDetails(opener.dataset.status, opener.dataset.bid);
      if (target === "edit-bid") resetEditBid();
      closeAll();
      openModal(target);
      return;
    }
    const closer = e.target.closest("[data-close]");
    if (closer) {
      const m = closer.closest(".ob-modal");
      if (m) {
        closeModal(m);
        if (closer.dataset.return) openModal(closer.dataset.return);
      }
      return;
    }
    if (e.target.classList.contains("ob-modal")) closeModal(e.target);
  });
  document.addEventListener("scroll", () => {
    $$("[data-row-menu]").forEach((menu) => closeRowMenu(menu));
    $$("[data-row-menu-trigger]").forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAll();
  });

  /* ---------- Submit bid: consultation mode cards ---------- */
  const modeCards = $$(".mode-card");
  modeCards.forEach((card) =>
    card.addEventListener("click", () => {
      modeCards.forEach((c) => {
        c.classList.remove(...c.dataset.on.split(" "));
        c.classList.add(...c.dataset.off.split(" "));
      });
      card.classList.remove(...card.dataset.off.split(" "));
      card.classList.add(...card.dataset.on.split(" "));
    })
  );

  /* ---------- Submit bid: accessible custom selects ---------- */
  const customDropdowns = $$("[data-custom-dropdown]");
  const closeCustomDropdowns = (except) => customDropdowns.forEach((dropdown) => {
    if (dropdown === except) return;
    const menu = $("[data-custom-menu]", dropdown);
    const trigger = $("[data-custom-trigger]", dropdown);
    menu.classList.add("hidden");
    trigger.setAttribute("aria-expanded", "false");
  });
  customDropdowns.forEach((dropdown) => {
    const trigger = $("[data-custom-trigger]", dropdown);
    const menu = $("[data-custom-menu]", dropdown);
    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const opening = menu.classList.contains("hidden");
      closeCustomDropdowns(dropdown);
      menu.classList.toggle("hidden", !opening);
      trigger.setAttribute("aria-expanded", String(opening));
    });
    menu.querySelectorAll("[data-value]").forEach((option) => {
      option.addEventListener("click", () => {
        $("[data-custom-value]", trigger).textContent = option.dataset.value;
        const input = $("input[type=hidden]", dropdown);
        if (input) input.value = option.dataset.value;
        menu.querySelectorAll("[data-value]").forEach((item) => item.setAttribute("aria-selected", String(item === option)));
        menu.classList.add("hidden");
        trigger.setAttribute("aria-expanded", "false");
      });
    });
  });
  document.addEventListener("click", () => closeCustomDropdowns());

  /* ===================== NEW REQUESTS API ===================== */

async function loadNewRequests() {
    const tbody = document.getElementById("new-requests-tbody");

    if (!tbody) return;

    const apiUrl = tbody.dataset.apiUrl;

    if (!apiUrl) {
        console.error("New Requests API URL is missing");
        return;
    }

    tbody.innerHTML = `
        <tr>
            <td colspan="100%" class="text-center py-6">
                Loading requests...
            </td>
        </tr>
    `;

    try {
        const response = await fetch(apiUrl, {
            method: "GET",
            headers: {
                "X-Requested-With": "XMLHttpRequest"
            },
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const result = await response.json();

        console.log("New Requests API Response:", result);

        const requests = result.data || [];

        if (!requests.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="100%" class="text-center py-6">
                        No new requests found.
                    </td>
                </tr>
            `;
            return;
        }

        // Next step: render API data according to table columns.


        tbody.innerHTML = requests.map(item => {
          const customer = item.customer || {};

          const name = customer.name || "Customer";
          const initials = name
              .split(" ")
              .filter(Boolean)
              .map(word => word[0])
              .join("")
              .substring(0, 2)
              .toUpperCase();

          const testName =
              item.test_package ||
              item.test_description ||
              item.test_type ||
              "—";

          const mode = item.preferred_mode || "—";
          const budget = item.budget
            ? `₹${Number(item.budget).toLocaleString("en-IN")}`
            : "—";

          const date = item.preferred_date_time
            ? new Date(item.preferred_date_time)
            : null;

          const preferredSlot = date && !isNaN(date)
            ? date.toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit"
            })
            : "—";

          const dateKey = date && !isNaN(date)
            ? date.toISOString().split("T")[0]
            : "";

          return `
            <tr data-row
                data-mode="${mode}"
                data-price="${item.budget || 0}"
                data-date="${dateKey}"
                class="hover:bg-gray-50">

            <td class="px-3 py-3">
                <div class="flex items-start justify-start gap-3">
                    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-shazam-blue text-xs font-semibold text-white">
                        ${initials}
                    </span>
                    <div>
                        <p class="font-semibold text-shazam-blue text-sm">
                            REQ-L${item.appointment_id}
                        </p>
                        <p class="font-medium text-dark-black text-sm">
                            ${name}
                        </p>
                    </div>
                </div>
            </td>

            <td class="px-3 py-3 text-center text-dark-black text-sm">
                ${testName}
            </td>

            <td class="px-3 py-3 text-center">
                <span class="rounded-full bg-alice-blue px-2 py-1 text-shazam-blue text-xs">
                    ${mode}
                </span>
            </td>

            <td class="px-3 py-3 text-center text-popup-label text-sm">
                ${preferredSlot}
            </td>

            <td class="px-3 py-3 text-center font-semibold text-dark-black text-sm">
                ${budget}
            </td>

            <td class="px-3 py-3 text-center text-popup-label text-sm">
                —
            </td>

            <td class="px-3 py-3 text-center">
                <span class="rounded-full bg-alice-blue border border-[#DBEAFE99] px-2.5 py-1 text-shazam-blue text-xs">
                    ${item.status || "New"}
                </span>
            </td>

            <td class="px-3 py-3">
                <div class="flex items-center justify-center gap-2">
                    <button type="button"
                        data-open="new-request-details"
                        data-appointment-id="${item.appointment_id}"
                        class="text-shazam-blue cursor-pointer"
                        title="View">
                        <span class="material-symbols-outlined">visibility</span>
                    </button>

                    <button type="button"
                        data-open="new-request-submit-bid"
                        data-appointment-id="${item.appointment_id}"
                        class="text-golden-yellow cursor-pointer"
                        title="Submit Bid">
                        <span class="material-symbols-outlined">open_in_new</span>
                    </button>
                </div>
            </td>
        </tr>
    `;
}).join("");

applyFilters();

    } catch (error) {
        console.error("New Requests API Error:", error);

        tbody.innerHTML = `
            <tr>
                <td colspan="100%" class="text-center py-6 text-red-500">
                    Unable to load requests.
                </td>
            </tr>
        `;
    }
}

loadNewRequests();


/* ===================== ACCEPTED ORDERS API ===================== */

async function loadAcceptedOrders() {
    const tbody = document.getElementById("accepted-orders-tbody");

    if (!tbody) return;

    const apiUrl = tbody.dataset.apiUrl;

    if (!apiUrl) {
        console.error("Accepted Orders API URL is missing");
        return;
    }

    tbody.innerHTML = `
        <tr>
            <td colspan="8" class="text-center py-6">Loading accepted orders...</td>
        </tr>
    `;

    try {
        const response = await fetch(apiUrl, {
            method: "GET",
            headers: {
                "X-Requested-With": "XMLHttpRequest"
            },
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const result = await response.json();

        console.log("Accepted Orders API Response:", result);

        const orders = result.data || [];

        if (!orders.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center py-6">
                        No accepted orders found.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = orders.map(order => {
            const name = order.patient_name || "Customer";

            const testName =
                order.test_package ||
                order.test_description ||
                order.test_type ||
                "—";

            const date = order.appointment_date
                ? new Date(order.appointment_date)
                : null;

            const slot = date && !isNaN(date)
                ? date.toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short"
                })
                : "—";

            return `
                <tr data-row class="hover:bg-gray-50">
                    <td class="px-3 py-3 text-center">
                        <p class="font-semibold text-shazam-blue">
                            ${order.order_id || "—"}
                        </p>
                        <p class="font-medium text-dark-black">
                            ${name}
                        </p>
                    </td>

                    <td class="px-3 py-3 text-center">${testName}</td>

                    <td class="px-3 py-3 text-center">
                        ${order.visit_type || "—"}
                    </td>

                    <td class="px-3 py-3 text-center">${slot}</td>

                    <td class="px-3 py-3 text-center">—</td>

                    <td class="px-3 py-3 text-center font-semibold">
                        ₹${Number(order.total_amount || 0).toLocaleString("en-IN")}
                    </td>

                    <td class="px-3 py-3 text-center">
                        <span class="rounded-full bg-green-100 px-2.5 py-1 text-green-700">
                            ${order.status || "Accepted"}
                        </span>
                    </td>

                    <td class="px-3 py-3 text-center">
                        <button type="button"
                            data-open="accepted-request-details"
                            data-bid-id="${order.bid_id}"
                            class="text-shazam-blue cursor-pointer"
                            title="View">
                            <span class="material-symbols-outlined">visibility</span>
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        applyFilters();

    } catch (error) {
        console.error("Accepted Orders API Error:", error);

        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center py-6 text-red-500">
                    Unable to load accepted orders.
                </td>
            </tr>
        `;
    }
}

loadAcceptedOrders();


/* ===================== COMPLETED ORDERS API ===================== */

async function loadCompletedOrders() {
    const tbody = document.getElementById("completed-orders-tbody");

    if (!tbody) return;

    const apiUrl = tbody.dataset.apiUrl;

    if (!apiUrl) {
        console.error("Completed Orders API URL is missing");
        return;
    }

    tbody.innerHTML = `
        <tr>
            <td colspan="8" class="text-center py-6">
                Loading completed orders...
            </td>
        </tr>
    `;

    try {
        const response = await fetch(apiUrl, {
            method: "GET",
            headers: {
                "X-Requested-With": "XMLHttpRequest"
            },
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const result = await response.json();

        console.log("Completed Orders API Response:", result);

        const orders = result.data || [];

        if (!orders.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center py-6">
                        No completed orders found.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = orders.map(order => {
            const name = order.patient_name || "Customer";

            const testName =
                order.test_package ||
                order.test_description ||
                order.test_type ||
                "—";

            const date = order.appointment_date
                ? new Date(order.appointment_date)
                : null;

            const slot = date && !isNaN(date)
                ? date.toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short"
                })
                : "—";

            return `
                <tr data-row class="hover:bg-gray-50">

                    <td class="px-3 py-3 text-center">
                        <p class="font-semibold text-shazam-blue">
                            ${order.order_id || "—"}
                        </p>
                        <p class="font-medium text-dark-black">
                            ${name}
                        </p>
                    </td>

                    <td class="px-3 py-3 text-center">
                        ${testName}
                    </td>

                    <td class="px-3 py-3 text-center">
                        ${order.visit_type || "—"}
                    </td>

                    <td class="px-3 py-3 text-center">
                        ${slot}
                    </td>

                    <td class="px-3 py-3 text-center">—</td>

                    <td class="px-3 py-3 text-center font-semibold">
                        ₹${Number(order.total_amount || 0).toLocaleString("en-IN")}
                    </td>

                    <td class="px-3 py-3 text-center">
                        <span class="rounded-full bg-green-100 px-2.5 py-1 text-green-700">
                            ${order.status || "Completed"}
                        </span>
                    </td>

                    <td class="px-3 py-3 text-center">
                        <div class="flex items-center justify-center gap-3">

                            <button type="button"
                                data-open="completed-request-details"
                                data-bid-id="${order.bid_id}"
                                title="View"
                                class="text-shazam-blue cursor-pointer">
                                <span class="material-symbols-outlined">visibility</span>
                            </button>

                            <button type="button"
                                data-open="completion-record"
                                data-bid-id="${order.bid_id}"
                                title="Open"
                                class="text-shazam-blue cursor-pointer">
                                <span class="material-symbols-outlined">description</span>
                            </button>

                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        applyFilters();

    } catch (error) {
        console.error("Completed Orders API Error:", error);

        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center py-6 text-red-500">
                    Unable to load completed orders.
                </td>
            </tr>
        `;
    }
}

loadCompletedOrders();

/* ===================== MY BIDS API ===================== */

async function loadMyBids() {
    const tbody = document.getElementById("my-bids-tbody");

    if (!tbody) return;

    const apiUrl = tbody.dataset.apiUrl;

    if (!apiUrl) {
        console.error("My Bids API URL is missing");
        return;
    }

    tbody.innerHTML = `
        <tr>
            <td colspan="8" class="text-center py-6">
                Loading bids...
            </td>
        </tr>
    `;

    try {
        const response = await fetch(apiUrl, {
            method: "GET",
            headers: {
                "X-Requested-With": "XMLHttpRequest"
            },
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const result = await response.json();

        console.log("My Bids API Response:", result);

        const bids = result.data || [];

        if (!bids.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center py-6">
                        No bids found.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = bids.map(bid => {
            const name = bid.customer_name || "Customer";
            const initials = name.split(" ")
                .filter(Boolean)
                .map(word => word[0])
                .join("")
                .substring(0, 2)
                .toUpperCase();

            const testName =
                bid.test_package ||
                bid.test_description ||
                bid.test_type ||
                "—";

            const status = bid.bid_status || "pending";

            return `
                <tr data-row
                    data-price="${bid.total_amount || 0}"
                    data-status="${status}"
                    class="hover:bg-gray-50">

                    <td class="px-3 py-3 text-center">
                        <p class="font-semibold text-shazam-blue">
                            REQ-L${bid.appointment_id}
                        </p>
                        <p class="font-medium text-dark-black">
                            ${name}
                        </p>
                    </td>

                    <td class="px-3 py-3 text-center">
                        ${testName}
                    </td>

                    <td class="px-3 py-3 text-center">—</td>
                    <td class="px-3 py-3 text-center">—</td>
                    <td class="px-3 py-3 text-center font-semibold">
                        ₹${Number(bid.total_amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td class="px-3 py-3 text-center">—</td>

                    <td class="px-3 py-3 text-center">
                        <span class="rounded-full bg-[#F3E8FF] px-2.5 py-1 text-[#7E22CE]">
                            ${status.charAt(0).toUpperCase() + status.slice(1)}
                        </span>
                    </td>

                    <td class="px-3 py-3 text-center">
                        <button type="button"
                            data-open="my-bid-awaiting-details"
                            data-bid-id="${bid.bid_id}"
                            class="text-shazam-blue cursor-pointer">
                            <span class="material-symbols-outlined">visibility</span>
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        applyFilters();

    } catch (error) {
        console.error("My Bids API Error:", error);

        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center py-6 text-red-500">
                    Unable to load bids.
                </td>
            </tr>
        `;
    }
}

loadMyBids();

//   showSubtab("bd-overview");
//   showTab("new-requests");
// });

  

  /* =====================  HOSPITAL OFFERS DATA  ===================== */
  const app = $("#hospital-offers-app");
  const apiUrl = app?.dataset.apiUrl;
  const csrfToken = app?.dataset.csrfToken || "";
  let currentRecord = null;
  let offersData = null;
  const recordsById = new Map();
  const draftsByAppointment = new Map();
  let noticeTimer;

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const currency = (amount) => amount === null || amount === undefined || amount === ""
    ? "—"
    : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(amount));
  const formatDate = (value) => {
    if (!value) return "Date not set";
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? "Date not set" : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  };
  const keyFor = (record) => record.bid_id ? `${record.id}:${record.bid_id}` : String(record.id);

  function showNotice(message, isError = false) {
    let notice = $("#offers-notice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "offers-notice";
      notice.className = "fixed bottom-5 right-5 z-[70] max-w-sm rounded-lg px-4 py-3 text-sm text-white shadow-lg";
      document.body.appendChild(notice);
    }
    notice.classList.toggle("bg-red-600", isError);
    notice.classList.toggle("bg-slate-900", !isError);
    notice.textContent = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.classList.add("hidden"), 4000);
    notice.classList.remove("hidden");
  }

  async function requestJson(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: { "X-CSRFToken": csrfToken, ...(options.headers || {}) },
    });
    let body;
    try {
      body = await response.json();
    } catch (error) {
      throw new Error("The server returned an invalid response.");
    }
    if (!response.ok || body.success === false) {
      throw new Error(body.message || body.detail || "The request could not be completed.");
    }
    return body;
  }

  const postJson = (url, body) => requestJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const postForm = (url, body) => requestJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: new URLSearchParams(body),
  });

  function customerCell(record) {
    const ageGender = [record.age ? `${record.age} yrs` : "", record.gender].filter(Boolean).join(" · ");
    return `<td class="py-4 px-5"><div class="flex items-start justify-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-shazam-blue text-sm font-semibold text-white">${escapeHtml(record.initials || "C")}</span>
      <div><button type="button" data-open="view-bid-details" data-record-key="${escapeHtml(keyFor(record))}" class="font-semibold text-shazam-blue text-xs hover:underline cursor-pointer">${escapeHtml(record.request_id)}</button><p class="font-semibold text-dark-black text-sm">${escapeHtml(record.customer)}</p><p class="text-xs font-medium text-grayish-blue-slate">${escapeHtml(ageGender || "Customer")}</p></div>
    </div></td>`;
  }

  function statusPill(status) {
    const color = {
      New: "bg-[#EFF6FF] border border-[#DBEAFE99] text-shazam-blue",
      Old: "bg-gray-100 border border-gray-200 text-gray-500",
      Awaiting: "bg-[#FAF5FF] border border-[#E9D5FFCC] text-[#7E22CE]",
      Accepted: "bg-[#F6FFF5] border border-[#D5FFDDCC] text-[#22CE50]",
      Rejected: "bg-report-fff5f6 border border-[#FFD5DBCC] text-[#CE222B]",
      Withdrawn: "bg-gray-100 border border-gray-200 text-gray-600",
      Completed: "bg-[#F6FFF5] border border-[#D5FFDDCC] text-[#22CE50]",
    };
    return `<span class="rounded-full px-2.5 py-0.5 text-xs ${color[status] || color.New}">${escapeHtml(status)}</span>`;
  }

  function dateTimeCell(record) {
    return `${escapeHtml(formatDate(record.date))}<br>${escapeHtml(record.time || "Time not set")}`;
  }

  function emergencyResponseDeadline(record) {
    if (record.bid_deadline) return String(new Date(record.bid_deadline).getTime());
    if (String(record.service_mode || "").trim().toLowerCase() !== "emergency" || !record.created_at) return "";

    const createdAt = new Date(record.created_at);
    if (Number.isNaN(createdAt.getTime())) return "";

    return String(createdAt.getTime() + emergencyResponseWindowMs);
  }

  function emergencyTimeLeftCell(deadline) {
    if (!deadline) {
      return `<td class="py-4 px-5 text-center text-popup-label text-sm">No deadline</td>`;
    }

    return `<td class="py-4 px-5 text-center text-sm font-semibold text-[#B45309]">
      <span data-emergency-deadline="${escapeHtml(deadline)}"></span>
    </td>`;
  }

  function recordIsExpired(record) {
    if (record?.is_expired) return true;
    const deadline = record?.bid_deadline ? new Date(record.bid_deadline).getTime() : 0;
    return Boolean(deadline && deadline <= Date.now());
  }

  function disableExpiredRequestActions(row) {
    const submitButtons = $$('[data-open="submit-bid"]', row);
    submitButtons.forEach((button) => {
      button.disabled = true;
      button.title = "This request has expired";
      button.classList.add("cursor-not-allowed", "opacity-50");
    });
  }

  function updateEmergencyCountdowns() {
    let dueSoonCount = 0;
    let expiredUrgentRequest = false;
    $$("[data-emergency-deadline]").forEach((timer) => {
      const deadline = Number(timer.dataset.emergencyDeadline);
      const remainingSeconds = Math.ceil((deadline - Date.now()) / 1000);
      if (remainingSeconds <= 0) {
        if (timer.textContent !== "Expired") {
          expiredUrgentRequest = true;
        }
        timer.textContent = "Expired";
        timer.classList.remove("text-[#B45309]");
        timer.classList.add("text-[#B91C1C]");
        const row = timer.closest("tr[data-row]");
        if (row) {
          row.dataset.status = "Old";
          const statusCell = row.querySelector("[data-request-status-cell]");
          if (statusCell) statusCell.innerHTML = statusPill("Old");
          disableExpiredRequestActions(row);
        }
        return;
      }

      if (remainingSeconds * 1000 <= emergencyResponseWindowMs) {
        dueSoonCount += 1;
      }
      const minutes = Math.floor(remainingSeconds / 60);
      const seconds = remainingSeconds % 60;
      timer.textContent = `${minutes}m ${String(seconds).padStart(2, "0")}s`;
    });

    const warning = $("[data-expiry-warning]")?.closest(".mx-4");
    const message = $("[data-expiry-message]");
    if (warning) warning.classList.toggle("hidden", dueSoonCount === 0);
    if (message) {
      message.textContent =
        `${dueSoonCount} request${dueSoonCount === 1 ? "" : "s"} ` +
        "expire within 15 minutes.";
    }
    if (expiredUrgentRequest && showEmergencyRequestsDueSoonOnly) {
      applyFilters();
    }
  }

  function newRequestRow(record) {
    const key = keyFor(record);
    const deadline = emergencyResponseDeadline(record);
    const expired = recordIsExpired(record);
    const status = expired ? "Old" : "New";
    const submitDisabled = expired ? "disabled aria-disabled=\"true\"" : "";
    return `<tr data-row data-record-key="${escapeHtml(key)}" data-mode="${escapeHtml(record.mode)}" data-urgency="${escapeHtml(record.priority)}" data-emergency-response-deadline="${escapeHtml(deadline)}" data-price="${escapeHtml(record.budget || 0)}" data-date="${escapeHtml(record.date)}" data-status="${status}" class="hover:bg-gray-50">
      ${customerCell(record)}<td class="py-4 px-5 text-dark-black text-sm text-center">${escapeHtml(record.service)}</td>
      <td class="py-4 px-5 text-popup-label text-center text-sm">${dateTimeCell(record)}</td><td class="py-4 px-5 text-ashy-blue text-sm text-center">${escapeHtml(record.mode)}</td>
      <td class="py-4 px-5 text-center"><span class="rounded-full bg-white2 px-2.5 py-0.5 text-xs text-gray-600">${escapeHtml(record.priority)}</span></td>
      <td class="py-4 px-5 font-semibold text-dark-black text-sm text-center">${currency(record.budget)}</td>${emergencyTimeLeftCell(deadline)}
      <td data-request-status-cell class="py-4 px-5 text-center">${statusPill(status)}</td>
      <td class="py-4 px-5 text-center">
        <div class="relative inline-flex">
        <button type="button" data-row-menu-trigger aria-haspopup="menu" aria-expanded="false"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-dark-gray hover:bg-slate-100 cursor-pointer" title="More actions">
          <span class="material-symbols-outlined text-xl">more_horiz</span>
        </button>
        <div data-row-menu role="menu" class="hidden absolute right-0 top-full z-50 mt-1 w-36 rounded-lg border border-kyc-medium-gray bg-white p-1 text-left shadow-lg">
          <button type="button" role="menuitem" data-open="view-bid-details" data-record-key="${escapeHtml(key)}"
            class="block w-full rounded-md px-3 py-2 text-sm font-semibold text-dark-black hover:bg-sky-50 cursor-pointer">View Bid</button>
          <button type="button" role="menuitem" data-open="submit-bid" data-record-key="${escapeHtml(key)}" ${submitDisabled}
            class="block w-full rounded-md px-3 py-2 text-sm font-semibold text-dark-black hover:bg-sky-50 cursor-pointer ${expired ? "cursor-not-allowed opacity-50" : ""}">Submit Bid</button>
        </div>
      </td></tr>`;
  }

  function myBidRow(record) {
    const key = keyFor(record);
    const status = {
      pending: "Awaiting", accepted: "Accepted", rejected: "Rejected",
      cancelled: "Withdrawn", completed: "Completed",
    }[(record.bid_status || "").toLowerCase()] || "Awaiting";
    const details = status === "Accepted" ? "my-bid-accepted-details"
      : status === "Awaiting" ? "my-bid-awaiting-details" : "my-bid-rejected";
    const withdraw = status === "Awaiting"
      ? `<button type="button" role="menuitem" data-open="withdraw-bid-confirmation" data-record-key="${escapeHtml(key)}"
          class="block w-full rounded-md px-3 py-2 text-sm font-semibold text-black hover:bg-sky-50 cursor-pointer">Withdraw Bid</button>`
      : "";
    return `<tr data-row data-record-key="${escapeHtml(key)}" data-mode="${escapeHtml(record.mode)}" data-price="${escapeHtml(record.bid_amount || 0)}" data-date="${escapeHtml(record.date)}" data-status="${escapeHtml(status)}" class="hover:bg-gray-50">
      ${customerCell(record)}<td class="py-3 px-4 text-dark-black text-sm text-center">${escapeHtml(record.service)}</td>
      <td class="py-3 px-4 text-popup-label text-center text-sm">${dateTimeCell(record)}</td><td class="py-3 px-4 text-ashy-blue text-sm text-center">${escapeHtml(record.mode)}</td>
      <td class="py-3 px-4 text-center"><span class="rounded-full bg-white2 px-2.5 py-0.5 text-xs text-gray-600">${escapeHtml(record.priority)}</span></td>
      <td class="py-3 px-4 font-semibold text-dark-black text-sm text-center">${currency(record.bid_amount)}</td>
      <td class="py-3 px-4 text-center text-popup-label text-sm">${escapeHtml(record.available_date ? formatDate(record.available_date) : "—")}</td>
      <td class="py-3 px-4 text-center">${statusPill(status)}</td>
      <td class="py-3 px-4 text-center">
        <div class="relative inline-flex">
        <button type="button" data-row-menu-trigger aria-haspopup="menu" aria-expanded="false"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-dark-gray hover:bg-slate-100 cursor-pointer" title="More actions">
          <span class="material-symbols-outlined text-xl">more_horiz</span>
        </button>
        <div data-row-menu role="menu" class="hidden absolute right-0 top-full z-50 mt-1 w-36 rounded-lg border border-kyc-medium-gray bg-white p-1 text-left shadow-lg">
          <button type="button" role="menuitem" data-open="${details}" data-record-key="${escapeHtml(key)}"
            class="block w-full rounded-md px-3 py-2 text-sm font-semibold text-black hover:bg-sky-50 cursor-pointer">View Bid</button>
          ${withdraw}
        </div>
        </div>
      </td></tr>`;
  }

  function acceptedRow(record) {
    const key = keyFor(record);
    return `<tr data-row data-record-key="${escapeHtml(key)}" data-mode="${escapeHtml(record.mode)}" data-price="${escapeHtml(record.bid_amount || 0)}" data-date="${escapeHtml(record.date)}" data-status="Accepted" class="hover:bg-gray-50">
      ${customerCell(record)}<td class="py-3 px-4 text-dark-black text-sm text-center">${escapeHtml(record.service)}</td>
      <td class="py-3 px-4 text-popup-label text-center text-sm">${dateTimeCell(record)}</td><td class="py-3 px-4 text-ashy-blue text-sm text-center">${escapeHtml(record.mode)}</td>
      <td class="py-3 px-4 text-center"><span class="rounded-full bg-white2 px-2.5 py-0.5 text-xs text-gray-600">${escapeHtml(record.priority)}</span></td>
      <td class="py-3 px-4 font-semibold text-dark-black text-sm text-center">${currency(record.bid_amount)}</td><td class="py-3 px-4 text-popup-label text-center text-sm">${dateTimeCell(record)}</td>
      <td class="py-3 px-4 text-center">${statusPill("Accepted")}</td>
      <td class="py-3 px-4 text-center">
        <div class="relative inline-flex">
        <button type="button" data-row-menu-trigger aria-haspopup="menu" aria-expanded="false"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-dark-gray hover:bg-slate-100 cursor-pointer" title="More actions">
          <span class="material-symbols-outlined text-xl">more_horiz</span>
        </button>
        <div data-row-menu role="menu" class="hidden absolute right-0 top-full z-50 mt-1 w-40 rounded-lg border border-kyc-medium-gray bg-white p-1 text-left shadow-lg">
          <button type="button" role="menuitem" data-open="my-bid-accepted-details" data-record-key="${escapeHtml(key)}"
            class="block w-full rounded-md px-3 py-2 text-sm font-semibold text-black hover:bg-sky-50 cursor-pointer">View Bid</button>
          <button type="button" role="menuitem" data-open="appointment-details" data-record-key="${escapeHtml(key)}"
            class="block w-full rounded-md px-3 py-2 text-sm font-semibold text-black hover:bg-sky-50 cursor-pointer">Appointment</button>
        </div>
        </div>
      </td></tr>`;
  }

  function completedRow(record) {
    const key = keyFor(record);
    return `<tr data-row data-record-key="${escapeHtml(key)}" data-mode="${escapeHtml(record.mode)}" data-price="${escapeHtml(record.final_amount || record.bid_amount || 0)}" data-date="${escapeHtml(record.date)}" data-status="Completed" class="hover:bg-gray-50">
      ${customerCell(record)}<td class="py-3 px-4 text-dark-black text-sm text-center">${escapeHtml(record.service)}</td>
      <td class="py-3 px-4 text-popup-label text-center text-sm">${dateTimeCell(record)}</td><td class="py-3 px-4 text-ashy-blue text-sm text-center">${escapeHtml(record.mode)}</td>
      <td class="py-3 px-4 text-center">${currency(record.bid_amount)}</td><td class="py-3 px-4 text-center">${currency(record.final_amount)}</td>
      <td class="py-3 px-4 text-popup-label text-center text-sm">${escapeHtml(record.completed_at ? formatDate(record.completed_at.slice(0, 10)) : "—")}</td>
      <td class="py-3 px-4 text-center">${statusPill("Completed")}</td><td class="py-3 px-4 text-center"><div class="flex items-center justify-center gap-3">
      <button type="button" data-open="completed-request-details" data-record-key="${escapeHtml(key)}" title="View" class="text-shazam-blue cursor-pointer"><span class="material-symbols-outlined">visibility</span></button>
      <button type="button" data-open="completion-record" data-record-key="${escapeHtml(key)}" title="Completion record" class="text-shazam-blue cursor-pointer"><span class="material-symbols-outlined">description</span></button></div></td></tr>`;
  }

  function renderRows(tab, records, buildRow) {
    const tbody = $(`#tab-${tab} tbody`);
    const empty = $("tr[data-empty]", tbody);
    $$("tr[data-row]", tbody).forEach((row) => row.remove());
    records.forEach((record) => {
      const wrapper = document.createElement("tbody");
      wrapper.innerHTML = buildRow(record).trim();
      recordsById.set(keyFor(record), record);
      tbody.insertBefore(wrapper.firstElementChild, empty || null);
    });
    $$("[data-row-menu-trigger]", $(`#tab-${tab}`)).forEach((trigger) => {
      const menu = trigger.parentElement.querySelector("[data-row-menu]");
      if (menu) rowMenuByTrigger.set(trigger, menu);
      trigger.addEventListener("click", (event) => {
        event.stopPropagation();
        const menu = rowMenuByTrigger.get(trigger);
        if (menu && !menu.classList.contains("hidden") && menu.parentElement === document.documentElement) {
          closeRowMenu(menu);
          trigger.setAttribute("aria-expanded", "false");
          return;
        }
        openRowMenu(trigger);
      });
    });
    if (empty) empty.classList.toggle("hidden", records.length > 0);
    pageState[tab] = { page: 1, size: pageState[tab]?.size || 5 };
  }

  function setText(element, value) {
    if (element) element.textContent = value || "—";
  }

  function configureCallButton(button, record) {
    if (!button) return;
    const callPhone = String(record.call_phone || "").replace(/[^\d+]/g, "");
    const callDigits = callPhone.replace(/\D/g, "");
    if (/^\+?\d{7,15}$/.test(callPhone) && callDigits.length >= 7 && callDigits.length <= 15) {
      button.href = `tel:${callPhone}`;
      button.setAttribute("aria-disabled", "false");
      button.setAttribute("aria-label", "Call customer");
      button.title = "Call customer";
      button.classList.remove("opacity-50", "cursor-not-allowed");
      return;
    }

    button.removeAttribute("href");
    button.setAttribute("aria-disabled", "true");
    const accepted = record.bid_status === "accepted" || record.bid_status === "completed";
    const hasCustomerPhone = Boolean(record.phone && record.phone !== "Not provided");
    const unavailableMessage = !hasCustomerPhone
      ? "No customer phone number is on file"
      : accepted
        ? "Customer phone number unavailable"
        : "Available after your bid is accepted";
    button.setAttribute("aria-label", unavailableMessage);
    button.title = unavailableMessage;
    button.classList.add("opacity-50", "cursor-not-allowed");
  }

  function populateRequestDetails(record) {
    const modal = $("#request-details");
    setText(modal.querySelector("[data-request-id]"), record.request_id);
    setText(modal.querySelector("[data-request-status]"), record.status || "New");
    setText(modal.querySelector("[data-request-priority]"), record.priority || "Standard");
    setText(modal.querySelector("[data-request-customer]"), record.customer);
    setText(modal.querySelector("[data-request-initials]"), record.initials);
    setText(
      modal.querySelector("[data-request-contact]"),
      [record.age ? `${record.age} yrs` : "", record.gender, record.phone].filter(Boolean).join(" · ")
    );
    setText(modal.querySelector("[data-request-service]"), record.service);
    setText(modal.querySelector("[data-request-category]"), record.category);
    setText(
      modal.querySelector("[data-request-dates]"),
      record.date_to ? `${formatDate(record.date)} - ${formatDate(record.date_to)}` : formatDate(record.date)
    );
    setText(
      modal.querySelector("[data-request-schedule]"),
      `${formatDate(record.date)} · ${record.time || "Time not set"}`
    );
    setText(modal.querySelector("[data-request-room]"), record.room);
    setText(modal.querySelector("[data-request-mode]"), record.mode);
    setText(modal.querySelector("[data-request-address]"), record.address);
    setText(modal.querySelector("[data-request-budget]"), currency(record.budget));
    setText(
      modal.querySelector("[data-request-requirement]"),
      record.requirement || "No additional requirements were provided."
    );

    const prescriptionCard = modal.querySelector("[data-prescription-card]");
    const prescriptionEmpty = modal.querySelector("[data-prescription-empty]");
    const prescriptionName = modal.querySelector("[data-prescription-name]");
    const prescriptionDate = modal.querySelector("[data-prescription-date]");
    const prescriptionView = modal.querySelector("[data-prescription-view]");
    const prescriptionUrl = record.prescription_url || record.prescription;
    const hasPrescription = Boolean(prescriptionUrl || record.prescription_name);
    prescriptionCard?.classList.toggle("hidden", !hasPrescription);
    prescriptionEmpty?.classList.toggle("hidden", hasPrescription);
    if (hasPrescription) {
      setText(prescriptionName, record.prescription_name || "Prescription");
      setText(prescriptionDate, record.prescription_date || "Uploaded prescription");
      if (prescriptionView && prescriptionUrl) prescriptionView.href = prescriptionUrl;
    }

    configureCallButton(modal.querySelector("[data-call-customer]"), record);

    const activity = modal.querySelector("[data-request-activity]");
    if (activity) {
      activity.replaceChildren();
      const item = document.createElement("li");
      item.className = "flex gap-2";
      const marker = document.createElement("span");
      marker.className = "mt-1 h-2 w-2 shrink-0 rounded-full bg-shazam-blue";
      const details = document.createElement("div");
      const title = document.createElement("p");
      title.className = "font-semibold text-dark-black";
      title.textContent = "Request created";
      const timestamp = document.createElement("p");
      timestamp.className = "mt-0.5 text-grayish-blue-slate text-xs";
      const createdAt = new Date(record.created_at);
      timestamp.textContent = Number.isNaN(createdAt.getTime())
        ? "Creation time unavailable"
        : createdAt.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      details.append(title, timestamp);
      item.append(marker, details);
      activity.append(item);
    }
    const bidButton = modal.querySelector('[data-source-request="true"]');
    if (bidButton) {
      bidButton.dataset.recordKey = keyFor(record);
      const expired = recordIsExpired(record);
      bidButton.disabled = expired;
      bidButton.setAttribute("aria-disabled", String(expired));
      bidButton.title = expired ? "This request has expired" : "Submit Bid";
      bidButton.classList.toggle("cursor-not-allowed", expired);
      bidButton.classList.toggle("opacity-50", expired);
    }
  }

  function populateViewBidDetails(record) {
    const modal = $("#view-bid-details");
    if (!modal) return;
    setText(modal.querySelector("[data-view-bid-request]"), record.request_id);
    setText(modal.querySelector("[data-view-bid-customer]"), record.customer);
    setText(modal.querySelector("[data-view-bid-status]"), record.status || "New");
    setText(modal.querySelector("[data-view-bid-service]"), record.service);
    setText(modal.querySelector("[data-view-bid-category]"), record.category);
    setText(modal.querySelector("[data-view-bid-date]"), record.date_to
      ? `${formatDate(record.date)} - ${formatDate(record.date_to)}`
      : formatDate(record.date));
    setText(modal.querySelector("[data-view-bid-time]"), record.time || "Time not set");
    setText(modal.querySelector("[data-view-bid-mode]"), record.mode);
    setText(modal.querySelector("[data-view-bid-priority]"), record.priority);
    setText(modal.querySelector("[data-view-bid-budget]"), currency(record.budget));
    setText(modal.querySelector("[data-view-bid-room]"), record.room);
    setText(modal.querySelector("[data-view-bid-address]"), record.address);
    setText(modal.querySelector("[data-view-bid-requirement]"), record.requirement || "No additional requirements were provided.");
  }

  function populateBidForm(record) {
    currentRecord = record;
    $("#bid-appointment-id").value = record.id;
    const summary = $("#submit-bid .mb-4");
    const lines = summary?.querySelectorAll("p");
    setText(lines?.[0], record.request_id);
    setText(lines?.[1], `${record.service} · ${formatDate(record.date)} · ${record.time || "Time not set"}`);
    setText(lines?.[2], `Customer budget ${currency(record.budget)}`);
    const price = $("#bid-price");
    if (price) {
      price.readOnly = true;
      price.value = "";
      price.placeholder = "Calculating...";
    }
    const priceStatus = $("[data-bid-price-status]");
    if (priceStatus) priceStatus.textContent = "Checking the active rate card...";
    postForm(app.dataset.placeBidUrl, {
      appointment_id: record.id,
      preview: "true",
    }).then((result) => {
      if (currentRecord?.id !== record.id) return;
      const amount = Number(result.quote?.total_bid_amount);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new Error("The server returned an invalid bid estimate.");
      }
      if (price) price.value = amount.toFixed(2);
      if (priceStatus) {
        priceStatus.textContent = result.quote.pricing_source === "rate_card"
          ? "Calculated from your active rate cards."
          : "Using the customer budget because no matching service rate card is configured.";
      }
    }).catch((error) => {
      if (currentRecord?.id !== record.id) return;
      if (price) price.placeholder = "Preview unavailable";
      if (priceStatus) {
        priceStatus.textContent = `Price preview unavailable: ${error.message}. You can still submit; the server will validate the request.`;
      }
    });
    $("#bid-date").value = draftsByAppointment.get(String(record.id))?.available_date || record.date || "";
    $("#bid-message").value = draftsByAppointment.get(String(record.id))?.remarks || "";
    const draft = draftsByAppointment.get(String(record.id));
    if (draft) {
      $$("[data-custom-dropdown]").forEach((dropdown, index) => {
        let value = draft.department;
        if (index === 0 && draft.available_time) {
          const [hourPart, minutePart] = draft.available_time.split(":").map(Number);
          const hour = hourPart % 12 || 12;
          value = `${hour}:${String(minutePart).padStart(2, "0")} ${hourPart >= 12 ? "PM" : "AM"}`;
        }
        const option = Array.from(dropdown.querySelectorAll("[data-value]")).find((item) => item.dataset.value === value);
        if (option) option.click();
      });
    }
  }

  function populateBidDetails(modalId, record) {
    const modal = $(`#${modalId}`);
    const body = modal?.querySelector(".min-h-0.flex-1");
    if (!body) return;
    const fields = [
      ["Status", record.status || record.bid_status],
      ["Service", record.service],
      ["Category", record.category],
      ["Visit type", record.mode],
      ["Requested date", record.date_to
        ? `${formatDate(record.date)} - ${formatDate(record.date_to)}`
        : formatDate(record.date)],
      ["Requested time", record.time],
      ["Department", record.department],
      ["Room", record.room],
      ["Address", record.address],
      ["Customer budget", currency(record.budget)],
      ["Your bid", currency(record.bid_amount)],
      ["Available date", record.available_date ? formatDate(record.available_date) : "Not provided"],
      ["Available time", record.available_time],
      ["Remarks", record.remarks],
    ];
    if (modalId === "completion-record" || modalId === "completed-request-details") {
      fields.push(["Final amount", currency(record.final_amount || record.bid_amount)]);
      fields.push(["Completed on", record.completed_at ? new Date(record.completed_at).toLocaleString("en-IN") : "Not recorded"]);
    }
    body.innerHTML = `<div class="flex items-center gap-3 rounded-xl bg-gray-50 p-3">
      <span class="flex h-11 w-11 items-center justify-center rounded-full bg-shazam-blue text-sm font-semibold text-white">${escapeHtml(record.initials || "C")}</span>
      <div class="min-w-0 flex-1"><p class="text-xs font-semibold text-shazam-blue">${escapeHtml(record.request_id)}</p>
      <p class="font-semibold text-dark-black">${escapeHtml(record.customer)}</p>
      <p class="text-xs text-grayish-blue-slate">${escapeHtml([record.age ? `${record.age} yrs` : "", record.gender, record.phone].filter(Boolean).join(" · ") || "Customer")}</p></div>
      <a data-call-customer aria-label="Call customer" class="flex h-8 w-8 items-center justify-center rounded-lg border border-kyc-medium-gray text-shazam-blue"><span class="material-symbols-outlined text-base">call</span></a>
    </div>
    <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">${fields.map(([label, value]) => `<div class="rounded-lg border border-gray-100 p-2.5"><p class="text-xs text-ashy-blue">${escapeHtml(label)}</p><p class="mt-1 break-words text-sm font-medium text-dark-black">${escapeHtml(value || "Not provided")}</p></div>`).join("")}</div>
    <div class="mt-3 rounded-xl border border-gray-100 bg-gray-50 p-3"><p class="text-sm font-semibold text-dark-black">Requirement</p><p class="mt-1 text-sm text-gray-600">${escapeHtml(record.requirement || "No additional requirements were provided.")}</p></div>`;
    configureCallButton(body.querySelector("[data-call-customer]"), record);
  }

  const labelKeyByText = [
    ["visit hospital", "visitHospital"], ["home visit", "homeVisit"],
    ["patient matches specialty", "patientMatchesSpecialty"], ["regular service", "regularService"],
    ["quick service", "quickService"], ["consultation mode supported", "consultationModeSupported"],
    ["within service radius", "withinServiceRadius"], ["matches requested slot", "matchesRequestedSlot"],
    ["only verified patients", "onlyVerifiedPatients"], ["budget in acceptable range", "budgetAcceptable"],
    ["exclude blacklisted users", "excludeBlacklistedUsers"], ["only bid when all selected rules match", "allRulesMustMatch"],
    ["bid submitted", "notifySubmitted"], ["bid accepted", "notifyAccepted"],
    ["request skipped", "notifySkipped"], ["auto bid paused", "notifyPaused"],
  ];

  function setAutoSetting(label, enabled) {
    label.setAttribute("aria-checked", String(Boolean(enabled)));
    const mark = label.querySelector("span");
    if (!mark) return;
    mark.classList.toggle("border-shazam-blue", Boolean(enabled));
    mark.classList.toggle("bg-shazam-blue", Boolean(enabled));
    mark.classList.toggle("border-gray-300", !enabled);
    mark.classList.toggle("bg-white", !enabled);
  }

  function initializeAutoSettings(settings) {
    const panel = $("#tab-auto-bid");
    $$("label", panel).forEach((label) => {
      const text = label.textContent.replace(/\s+/g, " ").trim().toLowerCase();
      const match = labelKeyByText.find(([prefix]) => text.startsWith(prefix));
      if (!label.dataset.autobidSetting && match) label.dataset.autobidSetting = match[1];
      if (!label.dataset.autobidSetting) return;
      label.setAttribute("role", "checkbox");
      label.tabIndex = 0;
      setAutoSetting(label, settings[label.dataset.autobidSetting] ?? label.getAttribute("aria-checked") !== "false");
    });
    $$("[data-autobid-setting]", panel).forEach((input) => {
      const value = settings[input.dataset.autobidSetting];
      if (value !== undefined && input.tagName === "SELECT") {
        const option = Array.from(input.options).find((item) =>
          item.textContent.trim() === String(value)
          || (input.dataset.autobidSetting === "radiusKm" && item.textContent.includes(String(value)))
        );
        if (option) input.value = option.value;
      }
    });
    $$("[data-available-day]", panel).forEach((button) => {
      const selected = settings.availableDays
        ? settings.availableDays.includes(button.dataset.availableDay)
        : !button.classList.contains("border");
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("bg-shazam-blue", selected);
      button.classList.toggle("text-white", selected);
      button.classList.toggle("border", !selected);
      button.classList.toggle("border-gray-300", !selected);
      button.classList.toggle("bg-white", !selected);
      button.classList.toggle("text-gray-400", !selected);
    });
    if (settings.maxDailyBids !== undefined) setText($("#bid-limit-val"), settings.maxDailyBids);
  }

  function collectAutoSettings() {
    const settings = {};
    $$("[data-autobid-setting]", $("#tab-auto-bid")).forEach((element) => {
      if (element.tagName === "SELECT") settings[element.dataset.autobidSetting] = element.value;
      else if (element.getAttribute("role") === "checkbox") {
        settings[element.dataset.autobidSetting] = element.getAttribute("aria-checked") === "true";
      }
    });
    const radius = String(settings.radiusKm || "").match(/\d+/);
    if (radius) settings.radiusKm = Number(radius[0]);
    settings.availableDays = $$("[data-available-day]", $("#tab-auto-bid"))
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.dataset.availableDay);
    settings.maxDailyBids = Number($("#bid-limit-val")?.textContent || 10);
    return settings;
  }

  function updateAutoStatus(enabled) {
    const status = $("#auto-bid-toggle")?.closest(".flex.items-center.gap-2")?.querySelector("span.rounded-full");
    if (status) {
      status.textContent = enabled ? "Auto Bid is active" : "Auto Bid is paused";
      status.classList.toggle("border-gray-300", !enabled);
      status.classList.toggle("text-gray-600", !enabled);
    }
  }

  function bindAutoSettings() {
    const panel = $("#tab-auto-bid");
    $$("label", panel).forEach((label) => {
      if (!label.dataset.autobidSetting) return;
      label.addEventListener("click", (event) => {
        event.preventDefault();
        setAutoSetting(label, label.getAttribute("aria-checked") !== "true");
      });
      label.addEventListener("keydown", (event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          setAutoSetting(label, label.getAttribute("aria-checked") !== "true");
        }
      });
    });
    $$("[data-available-day]", panel).forEach((button) => button.addEventListener("click", () => {
      const selected = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("bg-shazam-blue", selected);
      button.classList.toggle("text-white", selected);
      button.classList.toggle("border", !selected);
      button.classList.toggle("border-gray-300", !selected);
      button.classList.toggle("bg-white", !selected);
      button.classList.toggle("text-gray-400", !selected);
    }));
    $("#bid-limit-dec")?.addEventListener("click", () => setText($("#bid-limit-val"), Math.max(1, Number($("#bid-limit-val").textContent || 10) - 1)));
    $("#bid-limit-inc")?.addEventListener("click", () => setText($("#bid-limit-val"), Math.min(50, Number($("#bid-limit-val").textContent || 10) + 1)));
    $("#save-autobid-settings")?.addEventListener("click", async () => {
      try {
        await postJson(apiUrl, { action: "save_settings", settings: collectAutoSettings() });
        showNotice("Auto Bid rules saved.");
      } catch (error) {
        showNotice(error.message, true);
      }
    });
    const toggle = $("#auto-bid-toggle");
    if (toggle) {
      fetch(app.dataset.autobidUrl, { credentials: "same-origin" })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.detail || "Auto Bid is unavailable.");
          toggle.checked = Boolean(body.autobid_enabled);
          updateAutoStatus(toggle.checked);
        })
        .catch((error) => {
          toggle.checked = false;
          updateAutoStatus(false);
          showNotice(error.message, true);
        });
      toggle.addEventListener("change", async () => {
        const requested = toggle.checked;
        toggle.disabled = true;
        try {
          const result = await postJson(app.dataset.autobidUrl, { enable: requested });
          toggle.checked = Boolean(result.autobid_enabled);
          updateAutoStatus(toggle.checked);
          showNotice(result.message || "Auto Bid setting updated.");
        } catch (error) {
          toggle.checked = !requested;
          updateAutoStatus(toggle.checked);
          showNotice(error.message, true);
        } finally {
          toggle.disabled = false;
        }
      });
    }
  }

  async function saveCurrentDraft() {
    if (!currentRecord) throw new Error("Choose a request before saving a draft.");
    if (recordIsExpired(currentRecord)) throw new Error("This request has expired and can no longer receive bids.");
    await postJson(apiUrl, {
      action: "save_draft",
      appointment_id: currentRecord.id,
      bid_amount: $("#bid-price").value || "",
      available_date: $("#bid-date").value || "",
      available_time: $('input[name="available_time"]')?.value || "",
      department: $('input[name="department"]')?.value || "",
      remarks: $("#bid-message").value || "",
    });
    closeAll();
    showNotice("Bid draft saved.");
    await refreshOffers();
  }

  async function submitCurrentBid() {
    if (!currentRecord) throw new Error("Choose a request before submitting a bid.");
    if (recordIsExpired(currentRecord)) throw new Error("This request has expired and can no longer receive bids.");
    const button = $("#submit-bid-action");
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "Submitting...";
    try {
      const result = await postForm(app.dataset.placeBidUrl, { appointment_id: currentRecord.id });
      if (!result.success || !result.bid?.bid_id) throw new Error(result.message || "The bid could not be submitted.");
      let metadataError = "";
      try {
        await postJson(apiUrl, {
          action: "save_bid_metadata",
          bid_id: result.bid.bid_id,
          available_date: $("#bid-date").value || "",
          available_time: $('input[name="available_time"]')?.value || "",
          department: $('input[name="department"]')?.value || "",
        });
      } catch (error) {
        metadataError = error.message;
      }
      closeAll();
      showNotice(`${result.message} Bid ID: ${result.bid.bid_id}.`);
      try {
        await refreshOffers();
      } catch (error) {
        showNotice(`Bid submitted, but the offer list could not refresh: ${error.message}`, true);
      }
      if (metadataError) {
        showNotice(`Bid submitted, but appointment details were not saved: ${metadataError}`, true);
      }
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  }

  async function withdrawCurrentBid() {
    if (!currentRecord?.bid_id) throw new Error("Choose a pending bid to withdraw.");
    const result = await postForm(app.dataset.cancelBidUrl, { bid_id: currentRecord.bid_id });
    closeAll();
    showNotice(result.message || "Bid withdrawn.");
    await refreshOffers();
  }

  async function shareCurrentRequest(id) {
    const record = Array.from(recordsById.values()).find((item) => item.id === Number(id));
    if (!record) throw new Error("The request is no longer available.");
    const shareData = {
      title: record.request_id,
      text: `${record.service} request from ${record.customer}`,
      url: window.location.href,
    };
    if (navigator.share) await navigator.share(shareData);
    else {
      const shareText = `${shareData.text} - ${shareData.url}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      } else {
        const input = document.createElement("textarea");
        input.value = shareText;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        if (!copied) throw new Error("Sharing is not supported in this browser.");
      }
      showNotice("Request link copied.");
    }
  }

  function updateStats(data) {
    $$("[data-stat]").forEach((element) => {
      const key = element.dataset.stat.replace(/-/g, "_");
      const value = data.stats[key];
      if (value !== undefined) element.textContent = key === "win_rate" ? `${value}%` : value;
    });
    $$("[data-tab-count]").forEach((element) => {
      const key = element.dataset.tabCount.replace(/-/g, "_");
      element.textContent = data.stats[key] ?? 0;
    });
    setText($("[data-hospital-name]"), data.hospital_name);
    const today = new Date(`${data.today}T00:00:00`);
    setText($("[data-page-date]"), today.toLocaleDateString("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }));
  }

  function bindPagination() {
    ["new-requests", "my-bids", "accepted", "completed"].forEach((tab) => {
      const panel = $(`#tab-${tab}`);
      const footer = $(".ob-showing", panel)?.parentElement;
      if (!footer) return;
      const select = $("select", footer);
      const buttons = $$("button", footer);
      select?.addEventListener("change", () => {
        pageState[tab] = pageState[tab] || { page: 1, size: 5 };
        pageState[tab].size = Number(select.value) || 5;
        pageState[tab].page = 1;
        const previous = currentTab;
        currentTab = tab;
        applyFilters();
        currentTab = previous;
      });
      buttons[0]?.addEventListener("click", () => changePage(tab, -1));
      buttons[1]?.addEventListener("click", () => changePage(tab, 1));
    });
  }

  function populateFilterOptions(records) {
    const addOptions = (filterName, values) => {
      const selected = $(`[data-filter="${filterName}"]`)?.closest("[data-dd]")?.querySelector("[data-dd-menu]");
      if (!selected) return;
      $$(".ob-opt:not(:first-child)", selected).forEach((option) => option.remove());
      [...new Set(values.filter(Boolean))].sort().forEach((value) => {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "ob-opt block w-full rounded-md px-3 py-2 text-left text-sm text-slate-800 hover:bg-sky-50";
        option.dataset.filter = filterName;
        option.dataset.v = value;
        option.textContent = value;
        option.addEventListener("click", () => {
          F[filterName] = value;
          $("[data-dd-label]", option.closest("[data-dd]")).textContent = value;
          closeMenus();
          applyFilters();
        });
        selected.appendChild(option);
      });
    };
    addOptions("service", records.map((record) => record.service));
    addOptions("mode", records.map((record) => record.mode));
  }

  function changePage(tab, amount) {
    pageState[tab] = pageState[tab] || { page: 1, size: 5 };
    pageState[tab].page = Math.max(1, pageState[tab].page + amount);
    const previous = currentTab;
    currentTab = tab;
    applyFilters();
    currentTab = previous;
  }

  async function refreshOffers() {
    if (!app || !apiUrl) return;
    const data = await requestJson(apiUrl);
    offersData = data;
    recordsById.clear();
    draftsByAppointment.clear();
    (data.drafts || []).forEach((draft) => draftsByAppointment.set(String(draft.appointment_id), draft));
    renderRows("new-requests", data.new_requests || [], newRequestRow);
    renderRows("my-bids", data.my_bids || [], myBidRow);
    renderRows("accepted", data.accepted || [], acceptedRow);
    renderRows("completed", data.completed || [], completedRow);
    updateStats(data);
    updateEmergencyCountdowns();
    initializeAutoSettings(data.settings || {});
    populateFilterOptions([
      ...(data.new_requests || []),
      ...(data.my_bids || []),
      ...(data.accepted || []),
      ...(data.completed || []),
    ]);
    applyFilters();
  }

  function clearInitialRows() {
    ["new-requests", "my-bids", "accepted", "completed"].forEach((tab) => {
      const tbody = $(`#tab-${tab} tbody`);
      $$("tr[data-row]", tbody).forEach((row) => row.remove());
      const empty = $("tr[data-empty]", tbody);
      if (empty) empty.classList.remove("hidden");
    });
    ["my-bid-awaiting-details", "my-bid-rejected", "my-bid-accepted-details", "completed-request-details", "completion-record"]
      .forEach((id) => $(`#${id} .min-h-0.flex-1`)?.replaceChildren());
  }

  $("#ob-export")?.addEventListener("click", () => {
    const panel = $(`#tab-${currentTab}`);
    if (!panel || currentTab === "auto-bid") {
      showNotice("Choose a list tab before exporting.", true);
      return;
    }
    const rows = $$("tbody tr[data-row]:not(.hidden)", panel);
    const lines = [
      ["Request ID", "Customer", "Service", "Visit type", "Date", "Status", "Amount"],
      ...rows.map((row) => {
        const cells = $$("td", row);
        return [
          cells[0]?.querySelector("p")?.textContent.trim() || "",
          cells[0]?.querySelectorAll("p")[1]?.textContent.trim() || "",
          cells[1]?.textContent.trim() || "",
          cells[3]?.textContent.trim() || "",
          cells[2]?.textContent.replace(/\s+/g, " ").trim() || "",
          row.dataset.status || "",
          cells[5]?.textContent.trim() || "",
        ];
      }),
    ];
    const csv = lines.map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = `hospital-${currentTab}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  });

  if (app) {
    initializeAutoSettings({});
    bindPagination();
    bindAutoSettings();
    clearInitialRows();
    window.setInterval(updateEmergencyCountdowns, 1000);
    refreshOffers().catch((error) => {
      ["new-requests", "my-bids", "accepted", "completed"].forEach((tab) => {
        const empty = $(`#tab-${tab} tbody tr[data-empty] td`);
        if (empty) empty.textContent = "Unable to load live records. Refresh the page to try again.";
      });
      setText($("[data-hospital-name]"), "Hospital information unavailable");
      setText($("[data-page-date]"), "Offers unavailable");
      showNotice(`Could not load live offers: ${error.message}`, true);
    });
  }

  const urlParams = new URLSearchParams(window.location.search);
  const requestedTab = urlParams.get("tab");
  const validTab = requestedTab && $(`.ob-tab[data-tab="${requestedTab}"]`)
    ? requestedTab
    : "new-requests";

  showSubtab("bd-overview");
  showTab(validTab);
});

