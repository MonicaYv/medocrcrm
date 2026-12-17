(function () {
  const dashboard = document.getElementById("doctorReportsDashboard");
  if (!dashboard) return;

  const reportUrl = dashboard.dataset.reportUrl;
  const exportUrl = dashboard.dataset.exportUrl;
  const state = {
    filter: "month",
    visitType: "",
    view: "Revenue View",
    data: null,
    requestId: 0,
    charts: {},
  };
  const colors = ["#0785f9", "#635bff", "#00bfa5", "#ff922e", "#d94f70", "#8391a7"];
  const currencyStats = new Set([
    "revenue_total",
    "active_bid_value",
    "average_completed_fee",
    "average_bid_amount",
  ]);
  const percentageStats = new Set([
    "completion_rate",
    "bid_acceptance_rate",
    "top_channel_share",
  ]);
  const money = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });

  function formatCurrency(value) {
    const amount = Number(value);
    return money.format(Number.isFinite(amount) ? amount : 0);
  }

  function formatCompactCurrency(value) {
    const amount = Number(value) || 0;
    if (Math.abs(amount) >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
    if (Math.abs(amount) >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
    return `₹${amount}`;
  }

  function setStat(name, value) {
    const normalizedValue = value === null || value === undefined ? 0 : value;
    let displayValue = normalizedValue;
    if (currencyStats.has(name)) displayValue = formatCurrency(normalizedValue);
    if (percentageStats.has(name)) displayValue = `${normalizedValue}%`;
    if (name === "recent_activity_count") displayValue = `${normalizedValue} records`;

    document.querySelectorAll(`[data-report-stat="${name}"]`).forEach(function (element) {
      element.textContent = displayValue;
    });
  }

  function appendOption(menu, label, attribute, value, selected) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "doctor-reports-dropdown-option";
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(Boolean(selected)));
    option.setAttribute("data-doctor-report-option", "");
    option.setAttribute(attribute, value);
    option.textContent = label;
    menu.appendChild(option);
  }

  function populateModeOptions(data) {
    const menu = document.getElementById("doctorReportCollectionOptions");
    const label = document.getElementById("doctorReportCollection");
    if (!menu || !label) return;

    menu.textContent = "";
    appendOption(menu, "All modes", "data-report-mode", "", !state.visitType);
    (data.collection_types || []).forEach(function (mode) {
      appendOption(
        menu,
        mode.label,
        "data-report-mode",
        mode.value,
        state.visitType === mode.value
      );
    });
    const selected = (data.collection_types || []).find(function (mode) {
      return mode.value === state.visitType;
    });
    label.textContent = selected ? selected.label : "All modes";
  }

  function populateBranch(data) {
    const menu = document.getElementById("doctorReportBranchOptions");
    const label = document.getElementById("doctorReportBranch");
    if (!menu || !label) return;

    const branch = (data.doctor && data.doctor.branch) || "Clinic not specified";
    menu.textContent = "";
    appendOption(menu, branch, "data-report-branch", branch, true);
    label.textContent = branch;
  }

  function renderProfile(data) {
    const doctor = data.doctor || {};
    const doctorLine = [doctor.name, doctor.specialty].filter(Boolean).join(" · ");
    const doctorElement = document.getElementById("doctorReportDoctor");
    const locationElement = document.getElementById("doctorReportLocation");
    const rangeElement = document.getElementById("doctorReportRangeLabel");
    const startDate = document.getElementById("doctorReportExportStart");
    const endDate = document.getElementById("doctorReportExportEnd");

    if (doctorElement) doctorElement.textContent = doctorLine || "Doctor profile";
    if (locationElement) {
      locationElement.textContent = doctor.location || doctor.clinic || "Clinic location not specified";
    }
    if (rangeElement) rangeElement.textContent = data.range_label || "All dates";
    if (startDate) startDate.value = data.range_start || "";
    if (endDate) endDate.value = data.range_end || "";
    populateModeOptions(data);
    populateBranch(data);
  }

  function renderComparisons(data) {
    const checkbox = document.getElementById("doctorReportCompare");
    const enabled = Boolean(checkbox && checkbox.checked && data.comparison);
    document.querySelectorAll("[data-report-comparison]").forEach(function (element) {
      const metric = element.dataset.reportComparison;
      const changeKey = metric === "revenue" ? "revenue_change_pct" : "appointments_change_pct";
      const change = data.comparison && data.comparison[changeKey];
      element.classList.toggle("hidden", !enabled);
      element.textContent = "";
      element.style.color = "";
      if (!enabled) return;
      if (change === null || change === undefined) {
        element.textContent = "No previous-period baseline";
        return;
      }

      const direction = change > 0 ? "+" : "";
      element.textContent = `${direction}${change}% vs previous period`;
      element.style.color = change < 0 ? "#c0392b" : "#218838";
    });
  }

  function renderRevenueKpiBadges(data) {
    if (state.view !== "Revenue View") return;

    const comparison = data.comparison;
    const compareCheckbox = document.getElementById("doctorReportCompare");
    const compareEnabled = Boolean(compareCheckbox && compareCheckbox.checked);
    const revenueBadge = document.querySelector('[data-revenue-kpi-badge="revenue"]');

    if (revenueBadge) {
      const change = compareEnabled && comparison ? comparison.revenue_change_pct : null;
      revenueBadge.textContent = change === null || change === undefined
        ? "Revenue"
        : `${change > 0 ? "+" : ""}${change}% vs prior`;
      revenueBadge.classList.toggle("doctor-revenue-kpi-badge--red", change < 0);
      revenueBadge.classList.toggle("doctor-revenue-kpi-badge--green", change >= 0);
    }
  }

  function renderBidKpiBadges(data) {
    if (state.view !== "Bid View") return;

    const stats = data.stats || {};
    const completedBadge = document.querySelector('[data-bid-kpi-badge="completed"]');
    const activeBadge = document.querySelector('[data-bid-kpi-badge="active"]');
    const unsuccessfulBadge = document.querySelector('[data-bid-kpi-badge="unsuccessful"]');
    const acceptanceBadge = document.querySelector('[data-bid-kpi-badge="acceptance"]');

    if (completedBadge) completedBadge.textContent = `${stats.completed_bids || 0} completed`;
    if (activeBadge) activeBadge.textContent = `${stats.active_bids || 0} active`;
    if (unsuccessfulBadge) unsuccessfulBadge.textContent = `${stats.unsuccessful_bids || 0} unsuccessful`;
    if (acceptanceBadge) acceptanceBadge.textContent = `${stats.bid_acceptance_rate || 0}% accepted`;
  }

  function renderOrderKpiBadges(data) {
    const stats = data.stats || {};
    const completedBadge = document.querySelector('[data-order-kpi-badge="completed"]');
    const scheduledBadge = document.querySelector('[data-order-kpi-badge="scheduled"]');
    const cancelledBadge = document.querySelector('[data-order-kpi-badge="cancelled"]');

    if (completedBadge) completedBadge.textContent = `${stats.completion_rate || 0}% completed`;
    if (scheduledBadge) scheduledBadge.textContent = `${stats.scheduled_appointments || 0} pending`;
    if (cancelledBadge) cancelledBadge.textContent = `${stats.cancelled_missed_count || 0} total`;
  }

  function renderRecentActivity(items) {
    const tbody = document.getElementById("doctorRecentActivity");
    if (!tbody) return;
    tbody.textContent = "";
    if (!items || !items.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 6;
      cell.textContent = "No appointment activity in this period.";
      row.appendChild(cell);
      tbody.appendChild(row);
      return;
    }

    items.forEach(function (item) {
      const row = document.createElement("tr");
      const values = [
        item.date,
        item.appointment_id,
        item.patient,
        item.mode,
        `${item.amount_label || "Amount"}: ${formatCurrency(item.amount)}`,
        item.status,
      ];
      values.forEach(function (value) {
        const cell = document.createElement("td");
        cell.textContent = value || "—";
        row.appendChild(cell);
      });
      tbody.appendChild(row);
    });
  }

  function renderLegend(id, items, metric, moneyMetric) {
    const container = document.getElementById(id);
    if (!container) return;
    container.textContent = "";
    if (!items.length) {
      container.textContent = "No data for this period.";
      return;
    }
    items.forEach(function (item, index) {
      const row = document.createElement("div");
      row.style.display = "flex";
      row.style.justifyContent = "space-between";
      row.style.alignItems = "center";
      row.style.gap = "8px";

      const name = document.createElement("span");
      name.style.display = "inline-flex";
      name.style.alignItems = "center";
      name.style.gap = "6px";
      const key = document.createElement("i");
      key.style.width = "7px";
      key.style.height = "7px";
      key.style.borderRadius = "50%";
      key.style.backgroundColor = colors[index % colors.length];
      name.appendChild(key);
      name.appendChild(document.createTextNode(item.label));

      const value = document.createElement("strong");
      const amount = item[metric] || 0;
      value.textContent = moneyMetric ? formatCurrency(amount) : String(amount);
      row.appendChild(name);
      row.appendChild(value);
      container.appendChild(row);
    });
  }

  function renderOutcomeSummary(items) {
    const legend = document.getElementById("doctorAppointmentOutcomeLegend");
    const bar = document.getElementById("doctorAppointmentOutcomeBar");
    if (!legend || !bar) return;
    legend.textContent = "";
    bar.textContent = "";
    const total = items.reduce(function (sum, item) { return sum + item.count; }, 0);
    if (!total) {
      legend.textContent = "No appointment outcomes for this period.";
      return;
    }

    const statusColors = {
      Completed: "#0785f9",
      Scheduled: "#635bff",
      Cancelled: "#ff922e",
      Missed: "#d94f70",
      Other: "#8391a7",
    };
    items.forEach(function (item) {
      const color = statusColors[item.label] || colors[0];
      const chip = document.createElement("span");
      chip.textContent = `${item.label}: ${item.count}`;
      chip.style.marginRight = "12px";
      chip.style.color = color;
      legend.appendChild(chip);

      const segment = document.createElement("span");
      segment.title = `${item.label}: ${item.count}`;
      segment.style.display = "block";
      segment.style.width = `${(item.count * 100) / total}%`;
      segment.style.backgroundColor = color;
      bar.appendChild(segment);
    });
  }

  function chart(id, type, labels, datasets, options) {
    if (typeof Chart === "undefined") return;
    const canvas = document.getElementById(id);
    if (!canvas) return;
    if (state.charts[id]) state.charts[id].destroy();
    state.charts[id] = new Chart(canvas, {
      type: type,
      data: { labels: labels, datasets: datasets },
      options: options,
    });
  }

  function lineOptions(currencyAxis) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: "index" },
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { display: false },
          border: { color: "#a9b5c5" },
          ticks: { maxRotation: 0, font: { size: 9 }, color: "#718098" },
        },
        y: {
          beginAtZero: true,
          grid: { color: "#edf1f6" },
          border: { display: false },
          ticks: {
            font: { size: 9 },
            color: "#718098",
            callback: currencyAxis ? formatCompactCurrency : undefined,
          },
        },
      },
    };
  }

  function doughnutOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: { legend: { display: false } },
    };
  }

  function barOptions() {
    return {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          beginAtZero: true,
          grid: { display: false },
          border: { display: false },
          ticks: { precision: 0, font: { size: 9 }, color: "#718098" },
        },
        y: {
          grid: { display: false },
          border: { display: false },
          ticks: { font: { size: 9 }, color: "#718098" },
        },
      },
    };
  }

  function renderCharts(data) {
    const trend = data.revenue_trend || [];
    const labels = trend.map(function (item) { return item.label; });
    const modes = data.mode_breakdown || [];
    const issues = data.top_issues || [];
    const status = data.status_breakdown || [];
    const bids = data.bid_trend || [];
    const outcomes = Object.entries(data.bid_outcomes || {}).filter(function (item) {
      return item[1] > 0;
    });

    chart("doctorConsultationRevenueChart", "line", labels, [
      {
        label: "Completed Revenue",
        data: trend.map(function (item) { return item.revenue; }),
        borderColor: colors[0],
        backgroundColor: "rgba(7,133,249,.08)",
        pointRadius: 2,
        borderWidth: 2,
        tension: 0.25,
        fill: true,
      },
      {
        label: "Active Bid Value",
        data: trend.map(function (item) { return item.active_value; }),
        borderColor: colors[1],
        backgroundColor: "transparent",
        pointRadius: 1,
        borderWidth: 1.7,
        borderDash: [3, 3],
        tension: 0.2,
      },
    ], lineOptions(true));

    chart("doctorRevenueModeChart", "doughnut",
      modes.map(function (item) { return item.label; }),
      [{ data: modes.map(function (item) { return item.revenue; }), backgroundColor: colors, borderWidth: 0 }],
      doughnutOptions());

    chart("doctorRevenueSpecialtiesChart", "bar",
      issues.map(function (item) { return item.label; }),
      [{ data: issues.map(function (item) { return item.count; }), backgroundColor: colors[0], borderRadius: 5, barThickness: 18 }],
      barOptions());

    chart("doctorPayoutRefundChart", "line", labels, [
      {
        label: "Completed",
        data: trend.map(function (item) { return item.completed; }),
        borderColor: colors[0],
        backgroundColor: "transparent",
        pointRadius: 2,
        borderWidth: 1.8,
        tension: 0.25,
      },
      {
        label: "Cancelled / Missed",
        data: trend.map(function (item) { return item.cancelled + item.missed; }),
        borderColor: colors[4],
        backgroundColor: "transparent",
        pointRadius: 2,
        borderWidth: 1.5,
        borderDash: [3, 3],
        tension: 0.2,
      },
    ], lineOptions(false));

    chart("doctorConsultationVolumeOrderChart", "line", labels, [
      {
        label: "Appointments",
        data: trend.map(function (item) { return item.appointments; }),
        borderColor: colors[0],
        backgroundColor: "rgba(7,133,249,.08)",
        pointRadius: 2,
        borderWidth: 1.8,
        tension: 0.25,
        fill: true,
      },
      {
        label: "Completed",
        data: trend.map(function (item) { return item.completed; }),
        borderColor: colors[1],
        backgroundColor: "transparent",
        pointRadius: 1,
        borderWidth: 1.5,
        borderDash: [3, 3],
        tension: 0.2,
      },
    ], lineOptions(false));

    chart("doctorOrderStatusChart", "doughnut",
      status.map(function (item) { return item.label; }),
      [{ data: status.map(function (item) { return item.count; }), backgroundColor: colors, borderWidth: 0 }],
      doughnutOptions());

    chart("doctorVisitChannelChart", "doughnut",
      modes.map(function (item) { return item.label; }),
      [{ data: modes.map(function (item) { return item.count; }), backgroundColor: colors, borderWidth: 0 }],
      doughnutOptions());

    chart("doctorChiefComplaintsChart", "bar",
      issues.map(function (item) { return item.label; }),
      [{ data: issues.map(function (item) { return item.count; }), backgroundColor: colors[0], borderRadius: 5, barThickness: 18 }],
      barOptions());

    chart("doctorQuoteSubmissionChart", "line",
      bids.map(function (item) { return item.label; }),
      [
        {
          label: "Submitted",
          data: bids.map(function (item) { return item.submitted; }),
          borderColor: colors[0],
          backgroundColor: "rgba(7,133,249,.08)",
          pointRadius: 2,
          borderWidth: 1.8,
          tension: 0.22,
          fill: true,
        },
        {
          label: "Accepted",
          data: bids.map(function (item) { return item.accepted; }),
          borderColor: colors[1],
          backgroundColor: "transparent",
          pointRadius: 1,
          borderWidth: 1.5,
          borderDash: [3, 3],
          tension: 0.2,
        },
      ],
      lineOptions(false));

    chart("doctorProposalAcceptanceChart", "doughnut",
      outcomes.map(function (item) { return item[0]; }),
      [{ data: outcomes.map(function (item) { return item[1]; }), backgroundColor: colors, borderWidth: 0 }],
      doughnutOptions());

    chart("doctorRequestTypeChart", "doughnut",
      modes.map(function (item) { return item.label; }),
      [{ data: modes.map(function (item) { return item.count; }), backgroundColor: colors, borderWidth: 0 }],
      doughnutOptions());

    chart("doctorBidChiefComplaintsChart", "bar",
      issues.map(function (item) { return item.label; }),
      [{ data: issues.map(function (item) { return item.count; }), backgroundColor: colors[0], borderRadius: 5, barThickness: 18 }],
      barOptions());

    chart("doctorQuoteConversionChart", "line",
      bids.map(function (item) { return item.label; }),
      [{
        label: "Accepted bid rate",
        data: bids.map(function (item) {
          return item.submitted ? Math.round((item.accepted * 100) / item.submitted) : 0;
        }),
        borderColor: colors[0],
        backgroundColor: "transparent",
        pointRadius: 2,
        borderWidth: 1.8,
        tension: 0.18,
      }],
      lineOptions(false));

    renderLegend("doctorRevenueModeLegend", modes, "revenue", true);
    renderLegend("doctorOrderStatusLegend", status, "count", false);
    renderLegend("doctorVisitChannelLegend", modes, "count", false);
    renderLegend("doctorBidOutcomesLegend", outcomes.map(function (item) {
      return { label: item[0], count: item[1] };
    }), "count", false);
    renderLegend("doctorRequestTypeLegend", modes, "count", false);
    renderOutcomeSummary(status);
  }

  function renderReport(data) {
    state.data = data;
    renderProfile(data);
    Object.keys(data.stats || {}).forEach(function (name) {
      setStat(name, data.stats[name]);
    });
    renderComparisons(data);
    renderRevenueKpiBadges(data);
    renderBidKpiBadges(data);
    renderOrderKpiBadges(data);
    renderRecentActivity(data.recent_activity || []);
    renderCharts(data);
  }

  async function loadReport() {
    if (!reportUrl) {
      showError("The report data URL is not configured.");
      return;
    }
    const requestId = ++state.requestId;
    const params = new URLSearchParams({ filter: state.filter, visit_type: state.visitType });
    dashboard.setAttribute("aria-busy", "true");
    clearError();
    try {
      const response = await fetch(`${reportUrl}?${params.toString()}`, {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Report request failed (${response.status}).`);
      if (requestId !== state.requestId) return;
      renderReport(data);
    } catch (error) {
      if (requestId !== state.requestId) return;
      console.error("Doctor reports data could not be loaded.", error);
      showError(error.message || "Doctor reports data could not be loaded.");
    } finally {
      if (requestId === state.requestId) dashboard.removeAttribute("aria-busy");
    }
  }

  function showError(message) {
    const element = document.getElementById("doctorReportError");
    if (!element) return;
    element.textContent = message;
    element.classList.remove("hidden");
  }

  function clearError() {
    const element = document.getElementById("doctorReportError");
    if (!element) return;
    element.textContent = "";
    element.classList.add("hidden");
  }

  function setDropdownSelection(dropdown, option) {
    const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");
    const label = dropdown.querySelector("[data-doctor-report-label]");
    if (!menu || !label) return;

    menu.querySelectorAll("[data-doctor-report-option]").forEach(function (item) {
      item.setAttribute("aria-selected", String(item === option));
    });
    label.textContent = option.dataset.reportView || option.textContent.trim();
  }

  function applyReportView(view) {
    state.view = view;
    const orderView = view === "Order View";
    const bidsView = view === "Bid View";
    const revenueContent = document.getElementById("doctorRevenueViewContent");
    const orderContent = document.getElementById("doctorOrderViewContent");
    const bidsContent = document.getElementById("doctorBidsViewContent");
    if (revenueContent) revenueContent.classList.toggle("hidden", orderView || bidsView);
    if (orderContent) orderContent.classList.toggle("hidden", !orderView);
    if (bidsContent) bidsContent.classList.toggle("hidden", !bidsView);
    if (view === "Revenue View" && state.data) renderRevenueKpiBadges(state.data);
    if (view === "Bid View" && state.data) renderBidKpiBadges(state.data);
    if (typeof Chart !== "undefined") {
      Object.keys(state.charts).forEach(function (id) {
        state.charts[id].resize();
      });
    }
  }

  const dropdowns = document.querySelectorAll(".doctor-reports-dropdown");

  function closeDropdowns(except) {
    dropdowns.forEach(function (dropdown) {
      if (dropdown === except) return;
      const toggle = dropdown.querySelector("[data-doctor-report-dropdown-toggle]");
      const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");
      if (!toggle || !menu) return;
      menu.classList.add("hidden");
      dropdown.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
    });
  }

  dashboard.addEventListener("click", function (event) {
    const toggle = event.target.closest("[data-doctor-report-dropdown-toggle]");
    if (toggle && dashboard.contains(toggle)) {
      event.stopPropagation();
      const dropdown = toggle.closest(".doctor-reports-dropdown");
      const menu = dropdown && dropdown.querySelector(".doctor-reports-dropdown-menu");
      if (!dropdown || !menu) return;
      const opening = menu.classList.contains("hidden");
      closeDropdowns(dropdown);
      menu.classList.toggle("hidden", !opening);
      dropdown.classList.toggle("is-open", opening);
      toggle.setAttribute("aria-expanded", String(opening));
      return;
    }

    const option = event.target.closest("[data-doctor-report-option]");
    if (!option || !dashboard.contains(option)) return;
    const dropdown = option.closest(".doctor-reports-dropdown");
    if (!dropdown) return;

    const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");
    const toggle = dropdown.querySelector("[data-doctor-report-dropdown-toggle]");
    if (!menu || !toggle || !menu.contains(option)) return;

    // Update this dropdown synchronously, before any async report refresh.
    setDropdownSelection(dropdown, option);
    const filter = option.dataset.reportFilter;
    const mode = option.dataset.reportMode;
    const reportView = option.dataset.reportView;
    if (filter) {
      state.filter = filter;
      loadReport();
    } else if (mode !== undefined) {
      state.visitType = mode;
      loadReport();
    } else if (reportView !== undefined) {
      applyReportView(reportView);
    }

    menu.classList.add("hidden");
    dropdown.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.focus();
  });

  // Normalize the initial selection without changing the current report view.
  dropdowns.forEach(function (dropdown) {
    const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");
    const selected = menu && menu.querySelector('[data-doctor-report-option][aria-selected="true"]');
    if (selected) setDropdownSelection(dropdown, selected);
  });
  applyReportView(state.view);

  document.addEventListener("click", function (event) {
    if (!event.target.closest(".doctor-reports-dropdown")) closeDropdowns();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    const opened = Array.from(dropdowns).find(function (dropdown) {
      const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");
      return menu && !menu.classList.contains("hidden");
    });
    if (!opened) return;
    closeDropdowns();
    opened.querySelector("[data-doctor-report-dropdown-toggle]").focus();
  });

  const compareCheckbox = document.getElementById("doctorReportCompare");
  if (compareCheckbox) {
    compareCheckbox.addEventListener("change", function () {
      if (state.data) {
        renderComparisons(state.data);
        renderRevenueKpiBadges(state.data);
        renderBidKpiBadges(state.data);
      }
    });
  }

  const exportButton = document.getElementById("openExportReport");
  const exportOverlay = document.getElementById("exportReportDialog");
  if (exportButton && exportOverlay) {
    const exportDialog = exportOverlay.querySelector('[role="dialog"]');
    const closeButtons = exportOverlay.querySelectorAll("[data-close-export]");
    const reportTypeButtons = exportOverlay.querySelectorAll("[data-report-type]");
    const formatButtons = exportOverlay.querySelectorAll(".doctor-report-format-option");
    const generateButton = document.getElementById("generateDoctorReportExport");
    const exportError = document.getElementById("doctorReportExportError");

    function showExportError(message) {
      if (!exportError) {
        showError(message);
        return;
      }
      exportError.textContent = message;
      exportError.classList.remove("hidden");
    }

    function closeExportDialog() {
      exportOverlay.hidden = true;
      exportButton.setAttribute("aria-expanded", "false");
      exportButton.focus();
    }

    exportButton.addEventListener("click", function () {
      exportOverlay.hidden = false;
      exportButton.setAttribute("aria-expanded", "true");
      const closeButton = exportOverlay.querySelector(".doctor-report-export-close");
      if (closeButton) closeButton.focus();
    });
    closeButtons.forEach(function (button) {
      button.addEventListener("click", closeExportDialog);
    });
    exportOverlay.addEventListener("click", function (event) {
      if (event.target === exportOverlay) closeExportDialog();
    });
    reportTypeButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        reportTypeButtons.forEach(function (option) {
          option.setAttribute("aria-pressed", String(option === button));
        });
      });
    });
    formatButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        formatButtons.forEach(function (option) {
          const selected = option === button;
          option.setAttribute("aria-pressed", String(selected));
          option.classList.toggle("doctor-report-format-option--selected", selected);
        });
      });
    });
    if (generateButton) {
      generateButton.addEventListener("click", async function () {
        if (!exportUrl) {
          showExportError("The report export URL is not configured.");
          return;
        }
        if (exportError) {
          exportError.textContent = "";
          exportError.classList.add("hidden");
        }

        const selectedType = exportOverlay.querySelector('[data-report-type][aria-pressed="true"]');
        const selectedFormat = exportOverlay.querySelector('[data-export-format][aria-pressed="true"]');
        const startDate = document.getElementById("doctorReportExportStart");
        const endDate = document.getElementById("doctorReportExportEnd");
        const sections = Array.from(
          exportOverlay.querySelectorAll("[data-export-section]:checked")
        ).map(function (checkbox) {
          return checkbox.dataset.exportSection;
        });
        const params = new URLSearchParams({
          format: selectedFormat ? selectedFormat.dataset.exportFormat : "pdf",
          report_type: selectedType ? selectedType.dataset.reportType : "full",
          sections: sections.join(","),
          start_date: startDate ? startDate.value : "",
          end_date: endDate ? endDate.value : "",
        });

        generateButton.disabled = true;
        generateButton.textContent = "Generating...";
        try {
          const response = await fetch(`${exportUrl}?${params.toString()}`, {
            method: "GET",
            credentials: "same-origin",
            headers: { Accept: "application/octet-stream, application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, text/csv" },
          });
          if (!response.ok) {
            let message = `Report export failed (${response.status}).`;
            try {
              const body = await response.json();
              message = body.error || body.message || message;
            } catch (_) { /* Keep the HTTP status message. */ }
            throw new Error(message);
          }

          if (response.redirected) {
            throw new Error("Your session may have expired. Please sign in and try again.");
          }
          const file = await response.blob();
          if (!file.size) throw new Error("The report export returned an empty file.");
          const extension = selectedFormat ? selectedFormat.dataset.exportFormat : "pdf";
          const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
          const expectedContentType = {
            pdf: "application/pdf",
            xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            csv: "text/csv",
          }[extension];
          if (expectedContentType && !contentType.includes(expectedContentType)) {
            throw new Error("The server returned an unexpected file type. Please try again.");
          }
          const downloadUrl = URL.createObjectURL(file);
          const downloadLink = document.createElement("a");
          downloadLink.href = downloadUrl;
          downloadLink.download = `doctor-report.${extension}`;
          document.body.appendChild(downloadLink);
          downloadLink.click();
          downloadLink.remove();
          window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
          generateButton.disabled = false;
          generateButton.innerHTML =
            '<span class="material-symbols-outlined" aria-hidden="true">download</span>Generate &amp; Download';
          closeExportDialog();
        } catch (error) {
          showExportError(error.message || "The report could not be downloaded.");
          generateButton.disabled = false;
          generateButton.innerHTML =
            '<span class="material-symbols-outlined" aria-hidden="true">download</span>Generate &amp; Download';
        }
      });
    }
    document.addEventListener("keydown", function (event) {
      if (exportOverlay.hidden) return;
      if (event.key === "Escape") {
        closeExportDialog();
        return;
      }
      if (event.key !== "Tab" || !exportDialog) return;
      const focusable = exportDialog.querySelectorAll("button:not([disabled]), input:not([disabled])");
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  if (typeof Chart === "undefined") {
    console.error("Doctor reports charts could not initialize because Chart.js is unavailable.");
  } else {
    Chart.defaults.font.family = "Inter, Arial, sans-serif";
    Chart.defaults.color = "#8391a7";
  }

  loadReport();
})();
