(function () {
  const dashboard = document.getElementById("doctorReportsDashboard");
  if (!dashboard) return;

  const byId = (id) => document.getElementById(id);
  const find = (selector) => document.querySelector(selector);
  const reportUrl = dashboard.dataset.reportUrl;
  const exportUrl = dashboard.dataset.exportUrl;
  const state = { filter: "month", startDate: "", endDate: "", visitType: "", view: "Revenue View", data: null, requestId: 0, charts: {} };
  const colors = ["#0088FF", "#635BFF", "#34C759", "#FFCC00", "#FF383C", "#8391A7"];
  const currencyStats = new Set(["revenue_total", "active_bid_value", "average_completed_fee", "average_bid_amount"]);
  const percentageStats = new Set(["completion_rate", "bid_acceptance_rate", "top_channel_share"]);
  const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const localToday = () => {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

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

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setStat(name, value) {
    let shown = value === null || value === undefined ? 0 : value;
    if (currencyStats.has(name)) shown = formatCurrency(shown);
    if (percentageStats.has(name)) shown = `${shown}%`;
    if (name === "recent_activity_count") shown = `${shown} records`;
    document.querySelectorAll(`[data-report-stat="${name}"]`).forEach((node) => { node.textContent = shown; });
  }

  function appendOption(menu, label, attribute, value, selected) {
    const option = element("button", "doctor-reports-dropdown-option", label);
    option.type = "button";
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(Boolean(selected)));
    option.setAttribute("data-doctor-report-option", "");
    option.setAttribute(attribute, value);
    menu.appendChild(option);
  }

  function renderProfile(data) {
    const doctor = data.doctor || {};
    const setText = (id, text) => { if (byId(id)) byId(id).textContent = text; };
    setText("doctorReportDoctor", [doctor.name, doctor.specialty].filter(Boolean).join(" · ") || "Doctor profile");
    setText("doctorReportLocation", doctor.location || doctor.clinic || "Clinic location not specified");
    setText("doctorReportRangeLabel", data.range_label || "All dates");
    if (byId("doctorReportExportStart")) byId("doctorReportExportStart").value = data.range_start || "";
    if (byId("doctorReportExportEnd")) byId("doctorReportExportEnd").value = data.range_end || "";

    const modeMenu = byId("doctorReportCollectionOptions");
    if (modeMenu) {
      const modes = data.collection_types || [];
      modeMenu.textContent = "";
      appendOption(modeMenu, "All modes", "data-report-mode", "", !state.visitType);
      modes.forEach((mode) => appendOption(modeMenu, mode.label, "data-report-mode", mode.value, state.visitType === mode.value));
      const selected = modes.find((mode) => mode.value === state.visitType);
      setText("doctorReportCollection", selected ? selected.label : "All modes");
    }

  }

  const compareOn = () => Boolean(byId("doctorReportCompare") && byId("doctorReportCompare").checked);

  function renderComparisons(data) {
    const enabled = compareOn() && Boolean(data.comparison);
    document.querySelectorAll("[data-report-comparison]").forEach((node) => {
      const key = node.dataset.reportComparison === "revenue" ? "revenue_change_pct" : "appointments_change_pct";
      const change = data.comparison && data.comparison[key];
      node.classList.toggle("hidden", !enabled);
      node.textContent = "";
      node.style.color = "";
      if (!enabled) return;
      if (change === null || change === undefined) {
        node.textContent = "No previous-period baseline";
        return;
      }
      node.textContent = `${change > 0 ? "+" : ""}${change}% vs previous period`;
      node.style.color = change < 0 ? "#FF383C" : "#34C759";
    });
  }

  function renderBadges(data) {
    const stats = data.stats || {};
    const badge = (selector, text) => { if (find(selector)) find(selector).textContent = text; };

    const revenue = find('[data-revenue-kpi-badge="revenue"]');
    if (revenue) {
      const change = compareOn() && data.comparison ? data.comparison.revenue_change_pct : null;
      const missing = change === null || change === undefined;
      revenue.textContent = missing ? "Revenue" : `${change > 0 ? "+" : ""}${change}% vs prior`;
      revenue.classList.toggle("doctor-revenue-kpi-badge--red", change < 0);
      revenue.classList.toggle("doctor-revenue-kpi-badge--green", !(change < 0));
    }

    ["completed", "active", "unsuccessful"].forEach((name) => {
      badge(`[data-bid-kpi-badge="${name}"]`, `${stats[`${name}_bids`] || 0} ${name}`);
    });
    badge('[data-bid-kpi-badge="acceptance"]', `${stats.bid_acceptance_rate || 0}% accepted`);
    badge('[data-order-kpi-badge="completed"]', `${stats.completion_rate || 0}% completed`);
    badge('[data-order-kpi-badge="scheduled"]', `${stats.scheduled_appointments || 0} pending`);
    badge('[data-order-kpi-badge="cancelled"]', `${stats.cancelled_missed_count || 0} total`);
  }

  function statusTone(status) {
    const text = String(status || "").toLowerCase();
    if (/cancel|miss|reject|refund|expir/.test(text)) return "red";
    if (/pending|accept|schedul/.test(text)) return "yellow";
    if (/complet|settled/.test(text)) return "green";
    return "";
  }

  function renderRecentActivity(items) {
    const tbody = byId("doctorRecentActivity");
    if (!tbody) return;
    tbody.textContent = "";
    if (!items.length) {
      const cell = tbody.insertRow().insertCell();
      cell.colSpan = 6;
      cell.textContent = "No appointment activity in this period.";
      return;
    }

    items.forEach((item) => {
      const row = tbody.insertRow();
      const addText = (value) => {
        const cell = row.insertCell();
        cell.textContent = value || "—";
        return cell;
      };
      const addPill = (value, tone) => {
        row.insertCell().appendChild(element("span", `figma-pill ${tone}`, value || "—"));
      };

      addText(item.date);
      addText(item.appointment_id);
      const patient = addText(item.patient);
      const note = item.issue || item.service;
      if (note) patient.appendChild(element("span", "doctor-payouts-secondary", note));
      addPill(item.mode, "");
      addText(`${item.amount_label || "Amount"}: ${formatCurrency(item.amount)}`);
      addPill(item.status, statusTone(item.status));

    });
  }

  function renderLegend(id, items, metric, isMoney) {
    const container = byId(id);
    if (!container) return;
    container.textContent = items.length ? "" : "No data for this period.";
    items.forEach((item, index) => {
      const row = element("div");
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px";
      const name = element("span");
      name.style.cssText = "display:inline-flex;align-items:center;gap:6px";
      const key = element("i");
      key.style.cssText = `width:7px;height:7px;border-radius:50%;background:${colors[index % colors.length]}`;
      name.append(key, item.label);
      const amount = item[metric] || 0;
      row.append(name, element("strong", "", isMoney ? formatCurrency(amount) : String(amount)));
      container.appendChild(row);
    });
  }

  function renderTurnaround(statuses) {
    const legend = byId("doctorAppointmentOutcomeLegend");
    const bar = byId("doctorAppointmentOutcomeBar");
    if (!legend || !bar) return;
    legend.textContent = "";
    bar.textContent = "";
    bar.setAttribute("aria-label", "Appointment status distribution");
    const items = Array.isArray(statuses) ? statuses : [];
    const total = items.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
    if (!total) {
      legend.textContent = "No appointment status data for this period.";
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    items.forEach((item, index) => {
      const count = Number(item.count) || 0;
      const color = colors[index % colors.length];
      const chip = element("span", "", item.label + ": " + count);
      chip.style.color = color;
      legend.appendChild(chip);
      if (count) {
        const segment = element("span");
        segment.append(element("strong", "", item.label), count + " appointments");
        segment.style.cssText = "width:" + ((count * 100) / total) + "%;background:" + color;
        bar.appendChild(segment);
      }
    });
  }

  const pointLabels = {
    id: "pointLabels",
    afterDatasetsDraw(c) {
      const ctx = c.ctx;
      ctx.save();
      ctx.font = "700 10px Nunito";
      ctx.fillStyle = "#334155";
      ctx.textAlign = "center";
      c.getDatasetMeta(0).data.forEach((point, i) => {
        const value = c.data.datasets[0].data[i];
        ctx.fillText(c.canvas.id === "doctorConsultationRevenueChart" ? formatCompactCurrency(value) : String(value), point.x, point.y - 8);
      });
      ctx.restore();
    },
  };

  function chart(id, type, labels, datasets, options) {
    if (typeof Chart === "undefined" || !byId(id)) return;
    if (state.charts[id]) state.charts[id].destroy();
    const labelled = ["doctorConsultationRevenueChart", "doctorConsultationVolumeOrderChart", "doctorQuoteSubmissionChart"];
    const plugins = labelled.includes(id) ? [pointLabels] : [];
    state.charts[id] = new Chart(byId(id), { type, data: { labels, datasets }, options, plugins });
  }

  const ticks = (extra) => Object.assign({ font: { family: "Nunito", size: 10, weight: 600 }, color: "#94A3B8" }, extra);
  const baseOptions = () => ({ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } });

  function lineOptions(isMoney) {
    return Object.assign(baseOptions(), {
      layout: { padding: { top: 14, right: 14 } },
      interaction: { intersect: false, mode: "index" },
      scales: {
        x: { grid: { display: false }, border: { color: "#E6EAF0" }, ticks: ticks({ maxRotation: 0 }) },
        y: {
          beginAtZero: true,
          grid: { color: "#F1F5F9" },
          border: { display: false },
          ticks: ticks(isMoney ? { callback: formatCompactCurrency } : { precision: 0 }),
        },
      },
    });
  }

  function barOptions() {
    const axis = (extra) => ({ grid: { display: false }, border: { display: false }, ticks: ticks(extra) });
    return Object.assign(baseOptions(), {
      indexAxis: "y",
      scales: {
        x: Object.assign(axis({ precision: 0 }), { beginAtZero: true }),
        y: axis({ font: { family: "Nunito", size: 11 }, color: "#4A5565" }),
      },
    });
  }

  function line(id, rows, series, isMoney) {
    const datasets = series.map(([label, pick], index) => ({
      label,
      data: rows.map(pick),
      borderColor: index ? colors[1] : colors[0],
      backgroundColor: index ? "transparent" : "rgba(0,136,255,.08)",
      fill: !index,
      borderDash: index ? [3, 3] : [],
      borderWidth: 2,
      pointRadius: 3,
      tension: 0.3,
    }));
    chart(id, "line", rows.map((row) => row.label), datasets, lineOptions(isMoney));
  }

  function doughnut(id, labels, values) {
    chart(id, "doughnut", labels, [{ data: values, backgroundColor: colors, borderWidth: 0 }],
      Object.assign(baseOptions(), { cutout: "68%" }));
  }

  function renderCharts(data) {
    const trend = data.revenue_trend || [];
    const modes = data.mode_breakdown || [];
    const issues = data.top_issues || [];
    const status = data.status_breakdown || [];
    const bids = data.bid_trend || [];
    const outcomes = Object.entries(data.bid_outcomes || {}).filter(([, count]) => count > 0);
    const labelsOf = (rows) => rows.map((row) => row.label);

    // Runs first so a chart error cannot leave this card empty
    renderTurnaround(data.status_breakdown || []);

    line("doctorConsultationRevenueChart", trend, [["Completed Revenue", (r) => r.revenue], ["Active Bid Value", (r) => r.active_value]], true);
    line("doctorPayoutRefundChart", trend, [["Completed", (r) => r.completed], ["Cancelled / Missed", (r) => r.cancelled + r.missed]]);
    line("doctorConsultationVolumeOrderChart", trend, [["Appointments", (r) => r.appointments], ["Completed", (r) => r.completed]]);
    line("doctorQuoteSubmissionChart", bids, [["Submitted", (r) => r.submitted], ["Accepted", (r) => r.accepted]]);
    line("doctorQuoteConversionChart", bids, [["Accepted bid rate", (r) => (r.submitted ? Math.round((r.accepted * 100) / r.submitted) : 0)]]);

    doughnut("doctorRevenueModeChart", labelsOf(modes), modes.map((r) => r.revenue));
    doughnut("doctorOrderStatusChart", labelsOf(status), status.map((r) => r.count));
    doughnut("doctorVisitChannelChart", labelsOf(modes), modes.map((r) => r.count));
    doughnut("doctorRequestTypeChart", labelsOf(modes), modes.map((r) => r.count));
    doughnut("doctorProposalAcceptanceChart", outcomes.map(([label]) => label), outcomes.map(([, count]) => count));

    ["doctorRevenueSpecialtiesChart", "doctorChiefComplaintsChart", "doctorBidChiefComplaintsChart"].forEach((id) => {
      chart(id, "bar", labelsOf(issues), [{ data: issues.map((r) => r.count), backgroundColor: colors[0], borderRadius: 6, maxBarThickness: 26 }], barOptions());
    });

    renderLegend("doctorRevenueModeLegend", modes, "revenue", true);
    renderLegend("doctorOrderStatusLegend", status, "count");
    renderLegend("doctorVisitChannelLegend", modes, "count");
    renderLegend("doctorRequestTypeLegend", modes, "count");
    renderLegend("doctorBidOutcomesLegend", outcomes.map(([label, count]) => ({ label, count })), "count");
  }

  function renderReport(data) {
    state.data = data;
    renderProfile(data);
    Object.entries(data.stats || {}).forEach(([name, value]) => setStat(name, value));
    renderComparisons(data);
    renderBadges(data);
    renderRecentActivity(data.recent_activity || []);
    renderCharts(data);
  }

  function showError(message) {
    const node = byId("doctorReportError");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("hidden", !message);
  }

  async function loadReport() {
    if (!reportUrl) return showError("The report data URL is not configured.");
    const requestId = ++state.requestId;
    const params = new URLSearchParams({ filter: state.filter, visit_type: state.visitType });
    if (state.filter === "custom") { params.set("start_date", state.startDate); params.set("end_date", state.endDate); }
    dashboard.setAttribute("aria-busy", "true");
    showError("");
    try {
      const response = await fetch(`${reportUrl}?${params}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
      const body = await response.text();
      let data;
      try { data = JSON.parse(body); }
      catch (_) { throw new Error("Report endpoint returned non-JSON (" + response.status + "): " + body.slice(0, 220)); }
      if (!response.ok) throw new Error(data.error || `Report request failed (${response.status}).`);
      if (requestId === state.requestId) renderReport(data);
    } catch (error) {
      if (requestId !== state.requestId) return;
      console.error("Doctor reports data could not be loaded.", error);
      showError(error.message || "Doctor reports data could not be loaded.");
    } finally {
      if (requestId === state.requestId) dashboard.removeAttribute("aria-busy");
    }
  }

  function applyReportView(view) {
    state.view = view;
    const toggle = (id, hidden) => { if (byId(id)) byId(id).classList.toggle("hidden", hidden); };
    toggle("doctorRevenueViewContent", view !== "Revenue View");
    toggle("doctorOrderViewContent", view !== "Order View");
    toggle("doctorBidsViewContent", view !== "Bid View");
    Object.values(state.charts).forEach((item) => item.resize());
  }

  const dropdowns = document.querySelectorAll(".doctor-reports-dropdown");

  function setOpen(dropdown, open) {
    const toggle = dropdown.querySelector("[data-doctor-report-dropdown-toggle]");
    const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");
    if (!toggle || !menu) return;
    menu.classList.toggle("hidden", !open);
    dropdown.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }

  const closeDropdowns = (except) => dropdowns.forEach((d) => { if (d !== except) setOpen(d, false); });

  dashboard.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-doctor-report-dropdown-toggle]");
    if (toggle) {
      event.stopPropagation();
      const dropdown = toggle.closest(".doctor-reports-dropdown");
      const opening = dropdown.querySelector(".doctor-reports-dropdown-menu").classList.contains("hidden");
      closeDropdowns(dropdown);
      setOpen(dropdown, opening);
      return;
    }

    const option = event.target.closest("[data-doctor-report-option]");
    const dropdown = option && option.closest(".doctor-reports-dropdown");
    if (!dropdown) return;
    dropdown.querySelectorAll("[data-doctor-report-option]").forEach((item) => item.setAttribute("aria-selected", String(item === option)));
    const label = dropdown.querySelector("[data-doctor-report-label]");
    if (label) label.textContent = option.dataset.reportView || option.textContent.trim();

    const { reportFilter, reportMode, reportView } = option.dataset;
    if (reportFilter === "custom") {
      state.filter = "custom";
      const custom = byId("doctorReportCustomRange");
      if (custom) custom.classList.remove("hidden");
      const start = byId("doctorReportStartDate");
      const end = byId("doctorReportEndDate");
      const maxDate = localToday();
      if (start) start.max = maxDate;
      if (end) end.max = maxDate;
      return;
    } else if (reportFilter) {
      state.filter = reportFilter;
      state.startDate = "";
      state.endDate = "";
      const custom = byId("doctorReportCustomRange");
      if (custom) custom.classList.add("hidden");
      loadReport();
    } else if (reportMode !== undefined) {
      state.visitType = reportMode;
      loadReport();
    } else if (reportView !== undefined) {
      const visibleViewLabel = byId("doctorReportViewText");
      if (visibleViewLabel) visibleViewLabel.textContent = option.textContent.trim();
      applyReportView(reportView);
    }
    setOpen(dropdown, false);
    dropdown.querySelector("[data-doctor-report-dropdown-toggle]").focus();
  });

  const applyDateRange = byId("applyDoctorReportRange");
  if (applyDateRange) {
    applyDateRange.addEventListener("click", () => {
      const start = byId("doctorReportStartDate");
      const end = byId("doctorReportEndDate");
      const error = byId("doctorReportDateError");
      const message = !start || !end || !start.value || !end.value
        ? "Choose both a start date and an end date."
        : start.value > end.value
          ? "Start date must be on or before end date."
          : end.value > localToday()
            ? "End date cannot be in the future."
            : "";
      if (error) error.textContent = message;
      if (message) return;
      state.filter = "custom";
      state.startDate = start.value;
      state.endDate = end.value;
      const custom = byId("doctorReportCustomRange");
      if (custom) custom.classList.add("hidden");
      const dropdown = applyDateRange.closest(".doctor-reports-dropdown");
      setOpen(dropdown, false);
      loadReport();
    });
  }

  const refresh = byId("refreshDoctorReport");
  if (refresh) refresh.addEventListener("click", loadReport);

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".doctor-reports-dropdown")) closeDropdowns();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const opened = Array.from(dropdowns).find((d) => d.classList.contains("is-open"));
    if (!opened) return;
    closeDropdowns();
    opened.querySelector("[data-doctor-report-dropdown-toggle]").focus();
  });

  if (byId("doctorReportCompare")) {
    byId("doctorReportCompare").addEventListener("change", () => {
      if (!state.data) return;
      renderComparisons(state.data);
      renderBadges(state.data);
    });
  }

  const exportButton = byId("openExportReport");
  const overlay = byId("exportReportDialog");
  if (exportButton && overlay) {
    const dialog = overlay.querySelector('[role="dialog"]');
    const typeButtons = overlay.querySelectorAll("[data-report-type]");
    const formatButtons = overlay.querySelectorAll("[data-export-format]");
    const generate = byId("generateDoctorReportExport");
    const exportError = byId("doctorReportExportError");

    const showExportError = (message) => {
      if (!exportError) return showError(message);
      exportError.textContent = message;
      exportError.classList.toggle("hidden", !message);
    };
    const closeDialog = () => {
      overlay.hidden = true;
      exportButton.setAttribute("aria-expanded", "false");
      exportButton.focus();
    };

    const rangeToggle = byId("exportRangeToggle");
    const rangePopup = byId("exportRangePopup");
    const rangeStart = byId("doctorReportExportStart");
    const rangeEnd = byId("doctorReportExportEnd");
    const rangeText = byId("exportRangeText");
    const rangeError = byId("doctorReportExportError");
    let savedRange = [];
    const localISO = (date) => {
      const copy = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      return copy.toISOString().slice(0, 10);
    };
    const defaultRange = () => {
      const endDate = new Date();
      const startDate = new Date(endDate);
      startDate.setDate(startDate.getDate() - 29);
      return [localISO(startDate), localISO(endDate)];
    };
    const showRangeError = (message) => {
      if (rangeError) {
        rangeError.textContent = message;
        rangeError.classList.toggle("hidden", !message);
      }
    };
    const setRangeOpen = (open) => {
      if (rangePopup) rangePopup.hidden = !open;
      if (rangeToggle) rangeToggle.setAttribute("aria-expanded", String(open));
    };
    const updateRangeText = () => {
      if (!rangeText || !rangeStart || !rangeEnd || !rangeStart.value || !rangeEnd.value) return;
      rangeText.textContent = rangeStart.value + " ? " + rangeEnd.value;
    };
    if (rangeToggle && rangePopup && rangeStart && rangeEnd) {
      const maxDate = localISO(new Date());
      rangeStart.max = maxDate;
      rangeEnd.max = maxDate;
      rangeToggle.addEventListener("click", () => {
        if (rangePopup.hidden) {
          if (!rangeStart.value || !rangeEnd.value) [rangeStart.value, rangeEnd.value] = defaultRange();
          savedRange = [rangeStart.value, rangeEnd.value];
          updateRangeText();
          showRangeError("");
          setRangeOpen(true);
        } else {
          [rangeStart.value, rangeEnd.value] = savedRange;
          setRangeOpen(false);
        }
      });
      const cancelRange = rangePopup.querySelector("[data-range-cancel]");
      if (cancelRange) cancelRange.addEventListener("click", () => {
        [rangeStart.value, rangeEnd.value] = savedRange;
        showRangeError("");
        setRangeOpen(false);
      });
      const applyRange = rangePopup.querySelector("[data-range-apply]");
      if (applyRange) applyRange.addEventListener("click", () => {
        const message = !rangeStart.value || !rangeEnd.value
          ? "Choose both an export start date and end date."
          : rangeStart.value > rangeEnd.value
            ? "Start date must be on or before end date."
            : rangeEnd.value > maxDate
              ? "End date cannot be in the future."
              : "";
        showRangeError(message);
        if (message) return;
        updateRangeText();
        setRangeOpen(false);
      });
      updateRangeText();
    }

    exportButton.addEventListener("click", () => {
      overlay.hidden = false;
      exportButton.setAttribute("aria-expanded", "true");
      const close = overlay.querySelector(".doctor-report-export-close");
      if (close) close.focus();
    });
    overlay.querySelectorAll("[data-close-export]").forEach((b) => b.addEventListener("click", closeDialog));
    overlay.addEventListener("click", (event) => { if (event.target === overlay) closeDialog(); });
    typeButtons.forEach((button) => button.addEventListener("click", () => {
      typeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
    }));
    formatButtons.forEach((button) => button.addEventListener("click", () => {
      formatButtons.forEach((b) => {
        b.setAttribute("aria-pressed", String(b === button));
        b.classList.toggle("doctor-report-format-option--selected", b === button);
      });
    }));

    if (generate) {
      generate.addEventListener("click", async () => {
        if (rangePopup && !rangePopup.hidden) return showExportError("Apply or cancel the export date range first.");
        if (!exportUrl) return showExportError("The report export URL is not configured.");
        showExportError("");
        const type = overlay.querySelector('[data-report-type][aria-pressed="true"]');
        const picked = overlay.querySelector('[data-export-format][aria-pressed="true"]');
        const format = picked ? picked.dataset.exportFormat : "pdf";
        const start = byId("doctorReportExportStart");
        const end = byId("doctorReportExportEnd");
        const params = new URLSearchParams({
          format,
          report_type: type ? type.dataset.reportType : "full",
          sections: Array.from(overlay.querySelectorAll("[data-export-section]:checked"), (box) => box.dataset.exportSection).join(","),
          start_date: start ? start.value : "",
          end_date: end ? end.value : "",
        });

        generate.disabled = true;
        generate.textContent = "Generating...";
        try {
          const response = await fetch(`${exportUrl}?${params}`, {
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
          if (response.redirected) throw new Error("Your session may have expired. Please sign in and try again.");
          const file = await response.blob();
          if (!file.size) throw new Error("The report export returned an empty file.");
          const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
          const expected = {
            pdf: "application/pdf",
            xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            csv: "text/csv",
          }[format];
          if (expected && !contentType.includes(expected)) {
            throw new Error("The server returned an unexpected file type. Please try again.");
          }
          const url = URL.createObjectURL(file);
          const link = element("a");
          link.href = url;
          link.download = `doctor-report.${format}`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          closeDialog();
        } catch (error) {
          showExportError(error.message || "The report could not be downloaded.");
        } finally {
          generate.disabled = false;
          generate.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">download</span>Generate &amp; Download';
        }
      });
    }

    document.addEventListener("keydown", (event) => {
      if (overlay.hidden) return;
      if (event.key === "Escape") return closeDialog();
      if (event.key !== "Tab" || !dialog) return;
      const focusable = dialog.querySelectorAll("button:not([disabled]), input:not([disabled])");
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
    Chart.defaults.font.family = "Nunito";
    Chart.defaults.color = "#8391A7";
  }

  const query = new URLSearchParams(window.location.search);
  const requestedFilter = query.get("filter");
  if (["today", "week", "30days", "month", "all"].includes(requestedFilter)) state.filter = requestedFilter;
  if (requestedFilter === "custom") {
    state.filter = "custom";
    state.startDate = query.get("start_date") || "";
    state.endDate = query.get("end_date") || "";
  }
  document.querySelectorAll("[data-report-filter]").forEach((option) => {
    option.setAttribute("aria-selected", String(option.dataset.reportFilter === state.filter));
  });
  closeDropdowns();
  applyReportView(state.view);
  loadReport();
})();
