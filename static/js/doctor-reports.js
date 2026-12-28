(function () {
  const dashboard = document.getElementById("doctorReportsDashboard");
  if (!dashboard) return;

  const byId = (id) => document.getElementById(id);
  const find = (selector) => document.querySelector(selector);
  const reportUrl = dashboard.dataset.reportUrl;
  const exportUrl = dashboard.dataset.exportUrl;
  const state = { filter: "month", visitType: "", view: "Revenue View", data: null, requestId: 0, charts: {} };
  const colors = ["#0088FF", "#635BFF", "#34C759", "#FFCC00", "#FF383C", "#8391A7"];
  const currencyStats = new Set(["revenue_total", "active_bid_value", "average_completed_fee", "average_bid_amount"]);
  const percentageStats = new Set(["completion_rate", "bid_acceptance_rate", "top_channel_share"]);
  const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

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

    const branchMenu = byId("doctorReportBranchOptions");
    if (branchMenu) {
      const branch = doctor.branch || "Clinic not specified";
      branchMenu.textContent = "";
      appendOption(branchMenu, branch, "data-report-branch", branch, true);
      setText("doctorReportBranch", branch);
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
      cell.colSpan = 7;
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

      const action = row.insertCell();
      if (!item.detail_url) {
        action.textContent = "—";
        return;
      }
      const link = element("a", "doctor-payouts-action");
      link.href = item.detail_url;
      link.setAttribute("aria-label", "View appointment");
      link.appendChild(element("span", "material-symbols-outlined", "visibility"));
      action.appendChild(link);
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

  function renderTurnaround(tat) {
    const legend = byId("doctorAppointmentOutcomeLegend");
    const bar = byId("doctorAppointmentOutcomeBar");
    if (!legend || !bar) return;

    // Figma headings (set here so the HTML does not need editing)
    const card = legend.closest(".doctor-order-tat");
    if (card) {
      const setText = (selector, text) => {
        const node = card.querySelector(selector);
        if (node) node.textContent = text;
      };
      setText("h2", "Turnaround Time");
      setText(".doctor-reports-card-description", "Completed orders by report completion time");
      setText(".doctor-order-tat-note", "SLA target varies by test and package");
    }

    legend.textContent = "";
    bar.textContent = "";
    bar.setAttribute("aria-label", "Turnaround time distribution");
    const show = (value, unit = "") => (value === null || value === undefined ? "—" : `${value}${unit}`);

    [
      [`Avg TAT : ${show(tat.avg_hours, " hours")}`, "#0088FF"],
      [`With SLA : ${show(tat.within_sla_pct, "%")}`, "#22A447"],
      [`Overdue: ${show(tat.overdue, " orders")}`, "#E5243B"],
    ].forEach(([text, color]) => {
      const chip = element("span", "", text);
      chip.style.color = color;
      legend.appendChild(chip);
    });

    const counts = tat.buckets || [];
    const total = counts.reduce((sum, n) => sum + n, 0);
    [["0-4 hrs", "#34C759"], ["4-8 hrs", "#0088FF"], ["8 - 24 hrs", "#FF922E"], ["24 hrs", "#FF383C"]]
      .forEach(([label, color], i) => {
        const segment = element("span");
        segment.append(element("strong", "", label), show(counts[i], " orders"));
        segment.style.cssText = `width:${total ? (counts[i] * 100) / total : 25}%;background:${color}`;
        bar.appendChild(segment);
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
    renderTurnaround(data.turnaround || {});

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
    dashboard.setAttribute("aria-busy", "true");
    showError("");
    try {
      const response = await fetch(`${reportUrl}?${params}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
      const data = await response.json();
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
    if (reportFilter) {
      state.filter = reportFilter;
      loadReport();
    } else if (reportMode !== undefined) {
      state.visitType = reportMode;
      loadReport();
    } else if (reportView !== undefined) {
      applyReportView(reportView);
    }
    setOpen(dropdown, false);
    dropdown.querySelector("[data-doctor-report-dropdown-toggle]").focus();
  });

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

  closeDropdowns();
  applyReportView(state.view);
  loadReport();
})();

// Load BEFORE doctor-reports.js
(function () {
  const dashboard = document.getElementById("doctorReportsDashboard");
  if (!dashboard) return;

  // true = always show the static report. false = only when the API fails.
  const ALWAYS_STATIC = false;
  const HOME_URL = "/dashboard/";

  /* ---------- Static (sample) report ---------- */
  const weeks = ["Week 1", "Week 2", "Week 3", "Week 4"];
  const rows = (keys, values) => weeks.map((label, i) =>
    Object.fromEntries([["label", label], ...keys.map((k, n) => [k, values[n][i]])]));
  const activity = (date, id, patient, issue, mode, amount, status) =>
    ({ date, appointment_id: id, patient, issue, mode, amount, status, detail_url: null });

  const SAMPLE = {
    doctor: { name: "Sample Doctor", specialty: "General Physician", location: "Sample Clinic", branch: "Sample Clinic" },
    range_label: "Sample month", range_start: "2026-12-01", range_end: "2026-12-24",
    collection_types: [],
    stats: {
      revenue_total: 16800, average_completed_fee: 600, active_bid_value: 4200, active_bids: 7,
      completed_bids: 28, total_bids: 45, accepted_bids: 32, unsuccessful_bids: 10,
      average_bid_amount: 600, bid_acceptance_rate: 71,
      total_appointments: 40, completed_appointments: 28, scheduled_appointments: 7,
      cancelled_appointments: 3, missed_appointments: 2, cancelled_missed_count: 5,
      completion_rate: 70, top_channel: "Clinic Visit", top_channel_share: 50, recent_activity_count: 4,
    },
    comparison: { revenue_change_pct: 12, appointments_change_pct: 8 },
    revenue_trend: rows(["revenue", "active_value", "appointments", "completed", "cancelled", "missed"],
      [[3000, 4200, 5400, 4200], [1200, 1800, 600, 600], [8, 10, 12, 10], [5, 7, 9, 7], [1, 1, 0, 1], [0, 1, 1, 0]]),
    bid_trend: rows(["submitted", "accepted"], [[9, 11, 14, 11], [6, 8, 11, 7]]),
    mode_breakdown: [
      { label: "Clinic Visit", revenue: 8400, count: 20 },
      { label: "Video Call", revenue: 5400, count: 12 },
      { label: "Home Visit", revenue: 3000, count: 8 },
    ],
    status_breakdown: [
      { label: "Completed", count: 28 }, { label: "Scheduled", count: 7 },
      { label: "Cancelled", count: 3 }, { label: "Missed", count: 2 },
    ],
    top_issues: [["Fever", 12], ["Back pain", 9], ["Diabetes", 8], ["Hypertension", 6], ["Migraine", 5]]
      .map(([label, count]) => ({ label, count })),
    bid_outcomes: { Completed: 28, Accepted: 4, Pending: 3, Rejected: 10 },
    turnaround: { avg_hours: 6, within_sla_pct: 93, overdue: 2, buckets: [12, 9, 5, 2] },
    recent_activity: [
      activity("24 Dec 2026", "SAMPLE-004", "Sample Patient D", "Fever", "Clinic Visit", 600, "Pending"),
      activity("22 Dec 2026", "SAMPLE-003", "Sample Patient C", "Migraine", "Video Call", 600, "Completed"),
      activity("20 Dec 2026", "SAMPLE-002", "Sample Patient B", "Back pain", "Home Visit", 600, "Completed"),
      activity("18 Dec 2026", "SAMPLE-001", "Sample Patient A", "Diabetes", "Clinic Visit", 600, "Cancelled"),
    ],
  };

  function setNotice(show) {
    let note = document.getElementById("doctorReportSampleNotice");
    if (!note) {
      note = document.createElement("p");
      note.id = "doctorReportSampleNotice";
      note.className = "doctor-reports-sample";
      note.textContent = "Showing a static sample report. These are not your real records.";
      dashboard.querySelector(".doctor-reports-header").after(note);
    }
    note.hidden = !show;
  }

  const realFetch = window.fetch.bind(window);
  const reportUrl = dashboard.dataset.reportUrl;
  const sampleResponse = () => {
    setNotice(true);
    return new Response(JSON.stringify(SAMPLE), { headers: { "Content-Type": "application/json" } });
  };

  window.fetch = async function (input, init) {
    if (!reportUrl || !String(input).startsWith(reportUrl + "?")) return realFetch(input, init);
    if (ALWAYS_STATIC) return sampleResponse();
    try {
      const response = await realFetch(input, init);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await response.clone().json(); // throws if the server sent an error page
      setNotice(false);
      return response;
    } catch (error) {
      console.error("Report API failed, showing the static report.", error);
      return sampleResponse();
    }
  };

  /* ---------- Breadcrumb ---------- */
  const views = { revenue: "Revenue View", order: "Order View", bid: "Bid View" };
  const old = dashboard.querySelector(".doctor-reports-breadcrumb");
  const label = document.getElementById("doctorReportView");
  if (!old || !label) return;

  const nav = document.createElement("nav");
  nav.className = "doctor-reports-breadcrumb";
  nav.setAttribute("aria-label", "Breadcrumb");
  nav.innerHTML = `<ol><li><a href="${HOME_URL}">Home</a></li><li><a href="#revenue" data-crumb-root>Reports</a></li><li aria-current="page"></li></ol>`;
  old.replaceWith(nav);
  const current = nav.querySelector("[aria-current]");

  const keyOf = (view) => Object.keys(views).find((k) => views[k] === view);
  const select = (key) => {
    const view = views[key] || views.revenue;
    if (label.textContent.trim() === view) return;
    dashboard.querySelector(`[data-report-view="${view}"]`).click();
  };

  // Runs whenever the view dropdown changes
  const sync = () => {
    const view = label.textContent.trim();
    current.textContent = view;
    const hash = "#" + keyOf(view);
    const isStart = !location.hash && hash === "#revenue";
    if (!isStart && location.hash !== hash) history.pushState(null, "", hash);
  };
  new MutationObserver(sync).observe(label, { childList: true, characterData: true, subtree: true });
  current.textContent = label.textContent.trim();

  nav.querySelector("[data-crumb-root]").addEventListener("click", (event) => {
    event.preventDefault();
    select("revenue");
  });
  window.addEventListener("popstate", () => select(location.hash.slice(1)));
  document.addEventListener("DOMContentLoaded", () => select(location.hash.slice(1)));
})();

// Load BEFORE doctor-reports.js
// DEMO CONTENT copied from Figma. Set to false to show real API data.
(function () {
  const USE_FIGMA_CONTENT = true;
  const root = document.getElementById("doctorReportsDashboard");
  // Button text: the internal value "Order View" is shown as "Appointment View"
  const viewValue = document.getElementById("doctorReportView");
  const viewText = document.getElementById("doctorReportViewText");
  if (viewValue && viewText) {
    new MutationObserver(() => {
      const view = viewValue.textContent.trim();
      viewText.textContent = view === "Order View" ? "Appointment View" : view;
    }).observe(viewValue, { childList: true, characterData: true, subtree: true });
  }
  if (!USE_FIGMA_CONTENT || !root) return;
  delete root.dataset.reportUrl; // stops the API from overwriting the design

  const $ = (s, p = document) => p.querySelector(s);
  const $$ = (s, p = document) => [...p.querySelectorAll(s)];
  const text = (s, v, p) => { const n = $(s, p); if (n) n.textContent = v; };
  const [B, P, G, Y, R, C, T] = ["#0A8DFB", "#6246EA", "#3DDC5C", "#F9C22E", "#EC203C", "#1AB0E0", "#12DDB0"];

  text("#doctorReportRangeLabel", "Last 7 days · 23–29 Sep 2026");
  text("#doctorReportBranch", "All branches");
  text("#doctorReportCollection", "All collection types");
  $("#doctorReportCollection").previousSibling.textContent = "Collection type: ";

  function kpi(card, [label, value, foot, badge, color]) {
    text(".doctor-reports-kpi-label", label, card);
    $$(":scope > p", card).forEach((p) => p.remove());
    card.insertAdjacentHTML("beforeend", `<p class="doctor-reports-kpi-value">${value}</p><p class="doctor-reports-kpi-foot">${foot}</p>`);
    const b = $('[class*="-kpi-badge"]', card);
    b.textContent = badge;
    b.style.color = color;
  }
  $$(".doctor-revenue-kpi").forEach((card, i) => kpi(card, [
    ["Total Consultation Revenue", "₹4,82,600", "Gross fees across 520 Consultation", "↗ 14.2%", "#22C55E"],
    ["Net Clinic Payment", "₹4,21,00", "Credited to HDFC Clinic A/c...4821", "Settled", "#22C55E"],
    ["Pending Settlement", "₹39,500", "34 completed consults in clearing", "2.1%", "#22C55E"],
    ["Cancelled Revenue", "₹22,000", "24 patient-cancelled slots", "4.5%", R],
  ][i]));
  const orderCards = [
    ["Total Consultations", "520", "OPD Video &amp; Audio sessions", "+11.8%", "#22C55E"],
    ["Completed Consultations", "428", "Digital Rx issued &amp; signed", "82.3%", "#22C55E"],
    ["Upcoming / In-Queue", "52", "Active &amp; scheduled today", "10.0 %", "#B45F24"],
    ["No Show &amp; Cancelled".replace("&amp;", "&"), "40", "24 cancelled 16 no show", "+1.5%", R],
    ["Avg. Consultation Duration", "7.4 hrs", "16m In-Clinic • 12m Video", "On SLA", B],
  ];
  $$(".doctor-order-summary").forEach((s) => $$("article", s).forEach((c, i) => kpi(c, orderCards[i])));

  // Card titles, subtitles and legends, found through each canvas
  function card(id, title, sub, keys) {
    const c = document.getElementById(id).closest("article");
    text("h2", title, c);
    text(".doctor-reports-card-description", sub, c);
    const l = $(".doctor-reports-chart-legend", c);
    if (l && keys) l.innerHTML = keys.map(([n, col]) => `<span><i class="doctor-reports-chart-key" style="background:${col}"></i>${n}</span>`).join("");
    return c;
  }
  function chart(id, config) {
    if (typeof Chart === "undefined") return;
    config.options = Object.assign({ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }, config.options);
    new Chart(document.getElementById(id), config);
  }
  const noGrid = { display: false };
  const pointText = {
    id: "pointText",
    afterDatasetsDraw(c) {
      c.ctx.save();
      c.ctx.font = "700 10px Nunito";
      c.ctx.textAlign = "center";
      c.ctx.fillStyle = "#334155";
      c.getDatasetMeta(0).data.forEach((p, i) => c.ctx.fillText(`₹${c.data.datasets[0].data[i].toFixed(1)}L`, p.x, p.y - 8));
      c.ctx.restore();
    },
  };
  function trend(id) {
    const yTicks = ["₹0", "₹55", "₹65k", "₹75k", "₹80k", "₹55k"];
    chart(id, {
      type: "line",
      data: {
        labels: ["01 Jul", "05 Jul", "11 Jul", "14 Jul", "18 Jul", "19 Jul", "22 Jul"],
        datasets: [
          { data: [3.1, 3.3, 3.6, 3.8, 4.0, 4.2, 4.5], borderColor: B, backgroundColor: "rgba(10,141,251,.08)", fill: true, pointBackgroundColor: B },
          { data: [2.55, 2.6, 2.95, 2.95, 3.15, 3.2, 3.3], borderColor: P, borderDash: [3, 4], pointBackgroundColor: P },
        ],
      },
      options: { layout: { padding: { right: 24 } }, scales: { x: { grid: noGrid }, y: { min: 0, max: 5, ticks: { stepSize: 1, callback: (v) => yTicks[v] } } } },
      plugins: [pointText],
    });
  }
  function donut(id, data, colors, center, caption, legend) {
    const c = document.getElementById(id).closest("article");
    text(".doctor-reports-donut-center strong", center, c);
    text(".doctor-reports-donut-center span", caption, c);
    $('[class*="-legend"]', c).innerHTML = legend.map(([n, v, col]) => `<div style="display:flex;justify-content:space-between;gap:8px"><span><i style="display:inline-block;width:7px;height:7px;margin-right:8px;border-radius:50%;background:${col}"></i>${n}</span><strong style="color:#0f172a">${v}</strong></div>`).join("");
    chart(id, { type: "doughnut", data: { datasets: [{ data, backgroundColor: colors, borderWidth: 0 }] }, options: { cutout: "68%", rotation: id === "doctorVisitChannelChart" ? 0 : -30 } });
  }
  function bars(id, labels, data) {
    chart(id, {
      type: "bar",
      data: { labels, datasets: [{ data, backgroundColor: B, borderRadius: 6, barThickness: 30 }] },
      options: { indexAxis: "y", scales: { x: { grid: noGrid, border: noGrid }, y: { grid: noGrid, border: noGrid } } },
    });
  }
  const foot = (c, left, right) => {
    const p = $(":scope > p:last-child", c);
    p.className = "doctor-order-completion";
    p.innerHTML = `<span>${left}</span><span>${right}</span>`;
  };

  /* Revenue view */
  card("doctorConsultationRevenueChart", "Consultation Revenue Trend", "Gross consultation earnings vs. net clinic payout", [["Gross Revenue", B], ["Net Payout", P]]);
  trend("doctorConsultationRevenueChart");
  const mode = card("doctorRevenueModeChart", "Revenue by Mode", "Consultation earnings breakdown by care channel");
  donut("doctorRevenueModeChart", [18, 43, 28, 11], [Y, B, C, G], "₹ 4,82,600", "Total",
    [["In Clinic OPD", "₹2,65,430", B], ["Video Consult", "₹1,44,780", P], ["Follow Up Visit", "₹48,280", G], ["Home Visit", "₹24,130", G]]);
  $(".doctor-reports-summary-line", mode).innerHTML = '<span>Top Channel <b>In clinic OPD (55%)</b></span><span>Avg Fee : <strong>₹982</strong></span>';
  const spec = card("doctorRevenueSpecialtiesChart", "Top Revenue Specialties / Services", "Highest revenue generating clinical consultation categories");
  text(".doctor-reports-card-heading > span", "Top 3 Services", spec);
  bars("doctorRevenueSpecialtiesChart", ["General Consultation", "Cardiac & BP Care", "Diabetes Follow Up", "Diabetes Follow Up "], [100, 71, 50, 50]);
  card("doctorPayoutRefundChart", "Payout Vs Refund Trend", "Weekly Clinic net disbursements compared to patient refunds", [["Net Payout", B], ["Refunds", "#64748B"]]);
  chart("doctorPayoutRefundChart", {
    type: "line",
    data: {
      labels: ["Week 1", "", "Week 2", "Week 3", "", "Week 4"],
      datasets: [
        { data: [72, 81, 66, 90, 80, 89], borderColor: B, tension: 0.45, pointRadius: [4, 0, 0, 0, 0, 4], pointBackgroundColor: B },
        { data: [40, 48, 43, 52, 46, 58], borderColor: "#64748B", borderDash: [4, 4], tension: 0.45, pointRadius: 0 },
      ],
    },
    options: { scales: { x: { grid: noGrid }, y: { min: 0, max: 120, ticks: { stepSize: 20, callback: (v) => (v ? `₹${v}k` : "₹0") } } } },
  });

  $(".doctor-payouts-card").innerHTML = `
    <header class="doctor-payouts-heading"><div><h2>Recent Consultation Payouts</h2><p class="figma-ledger">Settlement ledger for completed patient appointments and teleconsultations</p></div><span class="figma-view-all">View All →</span></header>
    <div class="doctor-payouts-scroll"><table class="doctor-payouts-table"><thead><tr>${["Date", "Order/ Appt ID", "Patient Name", "Consultation Types", "Amount", "Status", "Action"].map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${[
      [14, 0, "In - Clinic OPD", "₹800"], [15, 0, "Video Consult", "₹1,200"], [14, 0, "Home Visit", "₹800", "Pending"], [14, 0, "Follow - Up Visit", "₹25.00"], [14, 0, "In - Clinic OPD", "₹600"],
      [14, 1, "Home Visit", "₹750"], [14, 2, "Home Visit", "₹500", "Refunded"], [14, 2, "In - Clinic OPD", "₹250"], [14, 1, "Home Visit", "₹550"], [14, 1, "In - Clinic OPD", "₹520", "Pending"],
    ].map(([day, who, type, amount, status = "Settled"]) => {
      const [name, issue] = [["Rohan Deshmukh", "General Consultation"], ["Suresh Kulkarni", "Diabetes Follow-up"], ["Ananya Iyer", "Cardiac & BP Care"]][who];
      const tone = { Settled: "green", Pending: "yellow", Refunded: "red" }[status];
      return `<tr><td>${day} Sep 2026</td><td>#ORD-8942</td><td>${name}<span class="doctor-payouts-secondary">${issue}</span></td><td><span class="figma-pill">${type}</span></td><td>${amount}</td><td><span class="figma-pill ${tone}">${status}</span></td><td><span class="material-symbols-outlined doctor-payouts-action">visibility</span></td></tr>`;
    }).join("")}</tbody></table></div>`;

  /* Order view */
  card("doctorConsultationVolumeOrderChart", "Consultation Volume Trend", "New patient consultations vs repeat follow up visite", [["New Patients", B], ["Repeat Patients", P]]);
  trend("doctorConsultationVolumeOrderChart");
  const status = card("doctorOrderStatusChart", "Consultations by Status", "Disposition across 520 consultation orders");
  donut("doctorOrderStatusChart", [22, 30, 28, 10, 10], [Y, B, C, B, R], "520", "Total",
    [["Completed", "428", B], ["Scheduled", "36", P], ["Rescheduled", "16", P], ["No show", "40", G]]);
  foot(status, 'Completion Rate : <b style="color:#22C55E">82.3%</b>', "Avg RxTuraround <b>2 mins</b>");
  const visit = card("doctorVisitChannelChart", "Visit Channel", "Patient Preference across physical OPD and telehealth");
  donut("doctorVisitChannelChart", [46, 44, 10], [T, B, R], "54%", "OPD Share",
    [["In clinic OPD", "281 (54%)", B], ["Video Call", "187 (36%)", P], ["Audio /Chat", "52 (10%)", P]]);
  foot(visit, "Video call consultations increased + 18.4% month over month", "");
  const complaints = ["Viral Fever & Infection", "Diabetes & Metabolic Care", "Cardiac Review", "Pediatric Consult", "Dermatology"];
  ["doctorChiefComplaintsChart", "doctorBidChiefComplaintsChart"].forEach((id) => {
    const c = card(id, "Top Chief Complaints /Diagnoses", "Most frequent clinical presentations across 520 consultations");
    text(".doctor-reports-top", "Top 5 Diagnose", c);
    bars(id, complaints, [135, 104, 73, 55, 25]);
  });
  [["doctorAppointmentOutcomeLegend", [["Avg TAT : 7.4 hours", B], ["With SLA : 91.6%", "#22A447"], ["Overdue: 39 orders", R]].map(([t, c]) => `<span style="color:${c}">${t}</span>`)],
    ["doctorAppointmentOutcomeBar", [["0-4 hrs", 126, "#3DDC5C"], ["4-8 hrs", 176, B], ["8 - 24 hrs", 87, "#FF922E"], ["24 hrs", 39, R]].map(([l, n, c]) => `<span style="flex:${n} 0 0;background:${c}"><strong>${l}</strong>${n} orders</span>`)],
  ].forEach(([id, parts]) => { document.getElementById(id).innerHTML = parts.join(""); });

  /* Bid view */
  card("doctorQuoteSubmissionChart", "Quote Submission Trend", "Proposals sent vs consultation confirmed over time", [["Quotes Sent", B], ["Consultation Confirmed", P]]);
  trend("doctorQuoteSubmissionChart");
  const accept = card("doctorProposalAcceptanceChart", "Proposal Acceptance Rate", "Conversion outcome across 320 submitted consultation quotes");
  donut("doctorProposalAcceptanceChart", [18, 42, 40], [Y, B, C], "57%", "Win Rate",
    [["Confirmed", "182 (57%)", B], ["Awaiting", "88 (27.5%)", P], ["Declined Exp", "50 (15 .5%)", P]]);
  foot(accept, "Platform Benchmark <b>44%</b>", '<b style="color:#22C55E">+ 13% Above Avg</b>');
  const request = card("doctorRequestTypeChart", "Requests by consultation Type", "Category breakdown of patient care requests bid on");
  donut("doctorRequestTypeChart", [37, 23, 28, 12], [B, C, G, P], "54%", "OPD Share",
    [["Instant Teleconsult", "128", B], ["Second Opinion", "104", P], ["Specialist Review", "54", P], ["Post op Check", "34", P]]);
  foot(request, "Instant Teleconsult quotes convert fastest (64% win rate)", "");
  const conv = card("doctorQuoteConversionChart", "Quote to Booking Conversion Rate", "Weekly improvement in patient acceptance after proposal submission", [["Current Period", B]]);
  $(".doctor-reports-chart-legend", conv).insertAdjacentHTML("beforeend", '<strong class="doctor-reports-positive">+ 8.0 Growth</strong>');
  chart("doctorQuoteConversionChart", {
    type: "line",
    data: { labels: ["Week 1", "Week 2", "Week 3", "Week 4"], datasets: [{ data: [23, 27, 31, 34], borderColor: B, backgroundColor: B }] },
    options: { scales: { x: { grid: noGrid }, y: { min: 0, max: 40, ticks: { stepSize: 10, callback: (v) => `${v}%` } } } },
  });
})();

// Load BEFORE doctor-reports.js
// DEMO CONTENT copied from Figma. Set to false to show real API data.
(function () {
  const USE_FIGMA_CONTENT = true;
  const root = document.getElementById("doctorReportsDashboard");
  // Button text: the internal value "Order View" is shown as "Appointment View"
  const viewValue = document.getElementById("doctorReportView");
  const viewText = document.getElementById("doctorReportViewText");
  if (viewValue && viewText) {
    new MutationObserver(() => {
      const view = viewValue.textContent.trim();
      viewText.textContent = view === "Order View" ? "Appointment View" : view;
    }).observe(viewValue, { childList: true, characterData: true, subtree: true });
  }
  if (!USE_FIGMA_CONTENT || !root) return;
  delete root.dataset.reportUrl; // stops the API from overwriting the design

  const $ = (s, p = document) => p.querySelector(s);
  const $$ = (s, p = document) => [...p.querySelectorAll(s)];
  const text = (s, v, p) => { const n = $(s, p); if (n) n.textContent = v; };
  const [B, P, G, Y, R, C, T] = ["#0088FF", "#6246EA", "#3DDC5C", "#F9C22E", "#FF383C", "#1AB0E0", "#12DDB0"];

  text("#doctorReportRangeLabel", "Last 7 days · 23–29 Sep 2026");
  text("#doctorReportBranch", "All branches");
  text("#doctorReportCollection", "All collection types");
  $("#doctorReportCollection").previousSibling.textContent = "Collection type: ";

  function kpi(card, [label, value, foot, badge, color]) {
    text(".doctor-reports-kpi-label", label, card);
    $$(":scope > p", card).forEach((p) => p.remove());
    card.insertAdjacentHTML("beforeend", `<p class="doctor-reports-kpi-value">${value}</p><p class="doctor-reports-kpi-foot">${foot}</p>`);
    const b = $('[class*="-kpi-badge"]', card);
    b.textContent = badge;
    b.style.color = color;
  }
  $$(".doctor-revenue-kpi").forEach((card, i) => kpi(card, [
    ["Total Consultation Revenue", "₹4,82,600", "Gross fees across 520 Consultation", "↗ 14.2%", "#22C55E"],
    ["Net Clinic Payment", "₹4,21,00", "Credited to HDFC Clinic A/c...4821", "Settled", "#22C55E"],
    ["Pending Settlement", "₹39,500", "34 completed consults in clearing", "2.1%", "#22C55E"],
    ["Cancelled Revenue", "₹22,000", "24 patient-cancelled slots", "4.5%", R],
  ][i]));
  const orderCards = [
    ["Total Consultations", "520", "OPD Video &amp; Audio sessions", "+11.8%", "#22C55E"],
    ["Completed Consultations", "428", "Digital Rx issued &amp; signed", "82.3%", "#22C55E"],
    ["Upcoming / In-Queue", "52", "Active &amp; scheduled today", "10.0 %", "#B45F24"],
    ["No Show &amp; Cancelled".replace("&amp;", "&"), "40", "24 cancelled 16 no show", "+1.5%", R],
    ["Avg. Consultation Duration", "7.4 hrs", "16m In-Clinic • 12m Video", "On SLA", B],
  ];
  $$(".doctor-order-summary").forEach((s) => $$("article", s).forEach((c, i) => kpi(c, orderCards[i])));

  // Card titles, subtitles and legends, found through each canvas
  function card(id, title, sub, keys) {
    const c = document.getElementById(id).closest("article");
    text("h2", title, c);
    text(".doctor-reports-card-description", sub, c);
    const l = $(".doctor-reports-chart-legend", c);
    if (l && keys) l.innerHTML = keys.map(([n, col]) => `<span><i class="doctor-reports-chart-key" style="background:${col}"></i>${n}</span>`).join("");
    return c;
  }
  function chart(id, config) {
    if (typeof Chart === "undefined") return;
    config.options = Object.assign({ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }, config.options);
    // Axis text: Nunito SemiBold 10px, #94A3B8
    Object.values(config.options.scales || {}).forEach((axis) => {
      axis.ticks = Object.assign({ color: "#94A3B8", font: { family: "Nunito", size: 10, weight: 600 } }, axis.ticks);
    });
    new Chart(document.getElementById(id), config);
  }
  const noGrid = { display: false };
  const pointText = {
    id: "pointText",
    afterDatasetsDraw(c) {
      c.ctx.save();
      c.ctx.font = "700 10px Nunito";
      c.ctx.textAlign = "center";
      c.ctx.fillStyle = "#334155";
      c.getDatasetMeta(0).data.forEach((p, i) => c.ctx.fillText(`₹${c.data.datasets[0].data[i].toFixed(1)}L`, p.x, p.y - 8));
      c.ctx.restore();
    },
  };
  function trend(id) {
    const yTicks = ["₹0", "₹55", "₹65k", "₹75k", "₹80k", "₹55k"];
    chart(id, {
      type: "line",
      data: {
        labels: ["01 Jul", "05 Jul", "11 Jul", "14 Jul", "18 Jul", "19 Jul", "22 Jul"],
        datasets: [
          { data: [3.1, 3.3, 3.6, 3.8, 4.0, 4.2, 4.5], borderColor: B, backgroundColor: "rgba(0,136,255,.08)", fill: true, pointBackgroundColor: B },
          { data: [2.55, 2.6, 2.95, 2.95, 3.15, 3.2, 3.3], borderColor: P, borderDash: [3, 4], pointBackgroundColor: P },
        ],
      },
      options: { layout: { padding: { right: 24 } }, scales: { x: { grid: noGrid }, y: { min: 0, max: 5, ticks: { stepSize: 1, callback: (v) => yTicks[v] } } } },
      plugins: [pointText],
    });
  }
  function donut(id, data, colors, center, caption, legend) {
    const c = document.getElementById(id).closest("article");
    text(".doctor-reports-donut-center strong", center, c);
    text(".doctor-reports-donut-center span", caption, c);
    $('[class*="-legend"]', c).innerHTML = legend.map(([n, v, col]) => `<div style="display:flex;justify-content:space-between;gap:8px"><span><i style="display:inline-block;width:7px;height:7px;margin-right:8px;border-radius:50%;background:${col}"></i>${n}</span><strong style="color:#0f172a">${v}</strong></div>`).join("");
    chart(id, { type: "doughnut", data: { datasets: [{ data, backgroundColor: colors, borderWidth: 0 }] }, options: { cutout: "68%", rotation: id === "doctorVisitChannelChart" ? 0 : -30 } });
  }
  function bars(id, labels, data) {
    chart(id, {
      type: "bar",
      data: { labels, datasets: [{ data, backgroundColor: B, borderRadius: 8, barThickness: 38 }] },
      options: { indexAxis: "y", scales: { x: { grid: noGrid, border: noGrid }, y: { grid: noGrid, border: noGrid, ticks: { color: "#4A5565", font: { family: "Nunito", size: 12, weight: 400 } } } } },
    });
  }
  const foot = (c, left, right) => {
    const p = $(":scope > p:last-child", c);
    p.className = "doctor-order-completion";
    p.innerHTML = `<span>${left}</span><span>${right}</span>`;
  };

  /* Revenue view */
  card("doctorConsultationRevenueChart", "Consultation Revenue Trend", "Gross consultation earnings vs. net clinic payout", [["Gross Revenue", B], ["Net Payout", P]]);
  trend("doctorConsultationRevenueChart");
  const mode = card("doctorRevenueModeChart", "Revenue by Mode", "Consultation earnings breakdown by care channel");
  donut("doctorRevenueModeChart", [18, 43, 28, 11], [Y, B, C, G], "₹ 4,82,600", "Total",
    [["In Clinic OPD", "₹2,65,430", B], ["Video Consult", "₹1,44,780", P], ["Follow Up Visit", "₹48,280", G], ["Home Visit", "₹24,130", G]]);
  $(".doctor-reports-summary-line", mode).innerHTML = '<span>Top Channel <b>In clinic OPD (55%)</b></span><span>Avg Fee : <strong>₹982</strong></span>';
  const spec = card("doctorRevenueSpecialtiesChart", "Top Revenue Specialties / Services", "Highest revenue generating clinical consultation categories");
  text(".doctor-reports-card-heading > span", "Top 3 Services", spec);
  bars("doctorRevenueSpecialtiesChart", ["General Consultation", "Cardiac & BP Care", "Diabetes Follow Up", "Diabetes Follow Up "], [100, 71, 50, 50]);
  card("doctorPayoutRefundChart", "Payout Vs Refund Trend", "Weekly Clinic net disbursements compared to patient refunds", [["Net Payout", B], ["Refunds", "#64748B"]]);
  chart("doctorPayoutRefundChart", {
    type: "line",
    data: {
      labels: ["Week 1", "", "Week 2", "Week 3", "", "Week 4"],
      datasets: [
        { data: [72, 81, 66, 90, 80, 89], borderColor: B, tension: 0.45, pointRadius: [4, 0, 0, 0, 0, 4], pointBackgroundColor: B },
        { data: [40, 48, 43, 52, 46, 58], borderColor: "#64748B", borderDash: [4, 4], tension: 0.45, pointRadius: 0 },
      ],
    },
    options: { scales: { x: { grid: noGrid }, y: { min: 0, max: 120, ticks: { stepSize: 20, callback: (v) => (v ? `₹${v}k` : "₹0") } } } },
  });

  $(".doctor-payouts-card").innerHTML = `
    <header class="doctor-payouts-heading"><div><h2>Recent Consultation Payouts</h2><p class="figma-ledger">Settlement ledger for completed patient appointments and teleconsultations</p></div><span class="figma-view-all">View All →</span></header>
    <div class="doctor-payouts-scroll"><table class="doctor-payouts-table"><thead><tr>${["Date", "Order/ Appt ID", "Patient Name", "Consultation Types", "Amount", "Status", "Action"].map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${[
      [14, 0, "In - Clinic OPD", "₹800"], [15, 0, "Video Consult", "₹1,200"], [14, 0, "Home Visit", "₹800", "Pending"], [14, 0, "Follow - Up Visit", "₹25.00"], [14, 0, "In - Clinic OPD", "₹600"],
      [14, 1, "Home Visit", "₹750"], [14, 2, "Home Visit", "₹500", "Refunded"], [14, 2, "In - Clinic OPD", "₹250"], [14, 1, "Home Visit", "₹550"], [14, 1, "In - Clinic OPD", "₹520", "Pending"],
    ].map(([day, who, type, amount, status = "Settled"]) => {
      const [name, issue] = [["Rohan Deshmukh", "General Consultation"], ["Suresh Kulkarni", "Diabetes Follow-up"], ["Ananya Iyer", "Cardiac & BP Care"]][who];
      const tone = { Settled: "green", Pending: "yellow", Refunded: "red" }[status];
      return `<tr><td>${day} Sep 2026</td><td>#ORD-8942</td><td>${name}<span class="doctor-payouts-secondary">${issue}</span></td><td><span class="figma-pill">${type}</span></td><td>${amount}</td><td><span class="figma-pill ${tone}">${status}</span></td><td><span class="material-symbols-outlined doctor-payouts-action">visibility</span></td></tr>`;
    }).join("")}</tbody></table></div>`;

  /* Order view */
  card("doctorConsultationVolumeOrderChart", "Consultation Volume Trend", "New patient consultations vs repeat follow up visite", [["New Patients", B], ["Repeat Patients", P]]);
  trend("doctorConsultationVolumeOrderChart");
  const status = card("doctorOrderStatusChart", "Consultations by Status", "Disposition across 520 consultation orders");
  donut("doctorOrderStatusChart", [22, 30, 28, 10, 10], [Y, B, C, B, R], "520", "Total",
    [["Completed", "428", B], ["Scheduled", "36", P], ["Rescheduled", "16", P], ["No show", "40", G]]);
  foot(status, 'Completion Rate : <b style="color:#22C55E">82.3%</b>', "Avg RxTuraround <b>2 mins</b>");
  const visit = card("doctorVisitChannelChart", "Visit Channel", "Patient Preference across physical OPD and telehealth");
  donut("doctorVisitChannelChart", [46, 44, 10], [T, B, R], "54%", "OPD Share",
    [["In clinic OPD", "281 (54%)", B], ["Video Call", "187 (36%)", P], ["Audio /Chat", "52 (10%)", P]]);
  foot(visit, "Video call consultations increased + 18.4% month over month", "");
  const complaints = ["Viral Fever & Infection", "Diabetes & Metabolic Care", "Cardiac Review", "Pediatric Consult", "Dermatology"];
  ["doctorChiefComplaintsChart", "doctorBidChiefComplaintsChart"].forEach((id) => {
    const c = card(id, "Top Chief Complaints /Diagnoses", "Most frequent clinical presentations across 520 consultations");
    text(".doctor-reports-top", "Top 5 Diagnose", c);
    bars(id, complaints, [135, 104, 73, 55, 25]);
  });
  [["doctorAppointmentOutcomeLegend", [["Avg TAT : 7.4 hours", B], ["With SLA : 91.6%", "#22A447"], ["Overdue: 39 orders", R]].map(([t, c]) => `<span style="color:${c}">${t}</span>`)],
    ["doctorAppointmentOutcomeBar", [["0-4 hrs", 126, "#3DDC5C"], ["4-8 hrs", 176, B], ["8 - 24 hrs", 87, "#FF922E"], ["24 hrs", 39, R]].map(([l, n, c]) => `<span style="flex:${n} 0 0;background:${c}"><strong>${l}</strong>${n} orders</span>`)],
  ].forEach(([id, parts]) => { document.getElementById(id).innerHTML = parts.join(""); });

  /* Bid view */
  card("doctorQuoteSubmissionChart", "Quote Submission Trend", "Proposals sent vs consultation confirmed over time", [["Quotes Sent", B], ["Consultation Confirmed", P]]);
  trend("doctorQuoteSubmissionChart");
  const accept = card("doctorProposalAcceptanceChart", "Proposal Acceptance Rate", "Conversion outcome across 320 submitted consultation quotes");
  donut("doctorProposalAcceptanceChart", [18, 42, 40], [Y, B, C], "57%", "Win Rate",
    [["Confirmed", "182 (57%)", B], ["Awaiting", "88 (27.5%)", P], ["Declined Exp", "50 (15 .5%)", P]]);
  foot(accept, "Platform Benchmark <b>44%</b>", '<b style="color:#22C55E">+ 13% Above Avg</b>');
  const request = card("doctorRequestTypeChart", "Requests by consultation Type", "Category breakdown of patient care requests bid on");
  donut("doctorRequestTypeChart", [37, 23, 28, 12], [B, C, G, P], "54%", "OPD Share",
    [["Instant Teleconsult", "128", B], ["Second Opinion", "104", P], ["Specialist Review", "54", P], ["Post op Check", "34", P]]);
  foot(request, "Instant Teleconsult quotes convert fastest (64% win rate)", "");
  const conv = card("doctorQuoteConversionChart", "Quote to Booking Conversion Rate", "Weekly improvement in patient acceptance after proposal submission", [["Current Period", B]]);
  $(".doctor-reports-chart-legend", conv).insertAdjacentHTML("beforeend", '<strong class="doctor-reports-positive">+ 8.0 Growth</strong>');
  chart("doctorQuoteConversionChart", {
    type: "line",
    data: { labels: ["Week 1", "Week 2", "Week 3", "Week 4"], datasets: [{ data: [23, 27, 31, 34], borderColor: B, backgroundColor: B }] },
    options: { scales: { x: { grid: noGrid }, y: { min: 0, max: 40, ticks: { stepSize: 10, callback: (v) => `${v}%` } } } },
  });
})();
(function () {
  const $ = (id) => document.getElementById(id);
  const overlay = $("exportReportDialog");
  const toggle = $("exportRangeToggle");
  const popup = $("exportRangePopup");
  const start = $("doctorReportExportStart");
  const end = $("doctorReportExportEnd");
  const generate = $("generateDoctorReportExport");
  const error = $("doctorReportExportError");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let saved = [];

  const iso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const last30 = () => {
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - 29);
    return [iso(from), iso(to)];
  };
  const short = (v) => `${Number(v.slice(8))} ${months[Number(v.slice(5, 7)) - 1]}`;
  const showError = (message) => {
    error.textContent = message;
    error.classList.toggle("hidden", !message);
  };
  const showLabel = () => {
    const name = [start.value, end.value].join() === last30().join() ? "Last 30 days" : "Custom range";
    $("exportRangeText").textContent = `${name} (${short(start.value)} - ${short(end.value)} ${end.value.slice(0, 4)})`;
  };
  const openPopup = (open) => {
    popup.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  };

  $("openExportReport").addEventListener("click", () => {
    if (!start.value || !end.value) [start.value, end.value] = last30();
    saved = [start.value, end.value];
    openPopup(false);
    showError("");
    showLabel();
    setTimeout(() => toggle.focus());
  });
  toggle.addEventListener("click", () => {
    if (popup.hidden) saved = [start.value, end.value];
    else [start.value, end.value] = saved;
    openPopup(popup.hidden);
  });
  popup.querySelector("[data-range-cancel]").addEventListener("click", () => {
    [start.value, end.value] = saved;
    showError("");
    openPopup(false);
    toggle.focus();
  });
  popup.querySelector("[data-range-apply]").addEventListener("click", () => {
    if (!start.value || !end.value || start.value > end.value) return showError("Choose a From date on or before the To date.");
    showError("");
    showLabel();
    openPopup(false);
    toggle.focus();
  });

  // Registered before doctor-reports.js, so it can stop an invalid export
  generate.addEventListener("click", (event) => {
    if (!popup.hidden) {
      event.stopImmediatePropagation();
      return showError("Apply or cancel the date range first.");
    }
    if (overlay.querySelector("[data-export-section]:checked")) return showError("");
    event.stopImmediatePropagation();
    showError("Select at least one dataset.");
  });
  // doctor-reports.js rewrites the button text after an export
  new MutationObserver(() => {
    if (!/Generat(ing|e Export)/.test(generate.textContent)) generate.textContent = "Generate Export";
  }).observe(generate, { childList: true });
})();

(function () {
  const $ = (id) => document.getElementById(id);
  const overlay = $("exportReportDialog");
  const toggle = $("exportRangeToggle");
  const popup = $("exportRangePopup");
  const start = $("doctorReportExportStart");
  const end = $("doctorReportExportEnd");
  const generate = $("generateDoctorReportExport");
  const error = $("doctorReportExportError");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let saved = [];

  const iso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const last30 = () => {
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - 29);
    return [iso(from), iso(to)];
  };
  const short = (v) => `${Number(v.slice(8))} ${months[Number(v.slice(5, 7)) - 1]}`;
  const showError = (message) => {
    error.textContent = message;
    error.classList.toggle("hidden", !message);
  };
  const showLabel = () => {
    const name = [start.value, end.value].join() === last30().join() ? "Last 30 days" : "Custom range";
    $("exportRangeText").textContent = `${name} (${short(start.value)} - ${short(end.value)} ${end.value.slice(0, 4)})`;
  };
  const openPopup = (open) => {
    popup.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  };

  $("openExportReport").addEventListener("click", () => {
    if (!start.value || !end.value) [start.value, end.value] = last30();
    saved = [start.value, end.value];
    openPopup(false);
    showError("");
    showLabel();
    setTimeout(() => toggle.focus());
  });
  toggle.addEventListener("click", () => {
    if (popup.hidden) saved = [start.value, end.value];
    else [start.value, end.value] = saved;
    openPopup(popup.hidden);
  });
  popup.querySelector("[data-range-cancel]").addEventListener("click", () => {
    [start.value, end.value] = saved;
    showError("");
    openPopup(false);
    toggle.focus();
  });
  popup.querySelector("[data-range-apply]").addEventListener("click", () => {
    if (!start.value || !end.value || start.value > end.value) return showError("Choose a From date on or before the To date.");
    showError("");
    showLabel();
    openPopup(false);
    toggle.focus();
  });

  // Registered before doctor-reports.js, so it can stop an invalid export
  generate.addEventListener("click", (event) => {
    if (!popup.hidden) {
      event.stopImmediatePropagation();
      return showError("Apply or cancel the date range first.");
    }
    if (overlay.querySelector("[data-export-section]:checked")) return showError("");
    event.stopImmediatePropagation();
    showError("Select at least one dataset.");
  });
  // doctor-reports.js rewrites the button text after an export
  new MutationObserver(() => {
    if (!/Generat(ing|e Export)/.test(generate.textContent)) generate.textContent = "Generate Export";
  }).observe(generate, { childList: true });
})();