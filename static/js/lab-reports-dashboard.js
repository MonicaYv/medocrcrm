(function () {
  "use strict";

  const root = document.getElementById("labReportsRoot");
  if (!root) return;

  const url = root.dataset.reportUrl;
  const state = { filter: "month", start: "", end: "", visitType: "", view: "revenue", trend: "daily", compare: true };
  const charts = new Map();
  let report = null;
  let expandedTransactions = false;
  let loading = false;

  const byId = (id) => document.getElementById(id);
  const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const dateIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const todayIso = () => dateIso(new Date());
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

  function setText(id, value) {
    const element = byId(id);
    if (element) element.textContent = value;
  }

  function dateLabel() {
    return ({ today: "Today", week: "Last 7 days", month: "Last 30 days", year: "This year", all: "All dates", custom: "Custom range" })[state.filter] || "Custom range";
  }

  function params(includeAll) {
    const query = new URLSearchParams({ filter: state.filter, trend: state.trend });
    if (state.filter === "custom") {
      query.set("start", state.start);
      query.set("end", state.end);
    }
    if (state.visitType) query.set("visit_type", state.visitType);
    if (includeAll) query.set("include_all", "1");
    return query;
  }

  function showError(message) {
    const existing = byId("labReportError");
    const error = existing || document.createElement("div");
    error.id = "labReportError";
    error.className = "mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700";
    error.textContent = message;
    if (!existing) root.insertBefore(error, root.children[1]);
  }

  async function loadReport(includeAll) {
    if (loading) return;
    loading = true;
    const refresh = byId("labReportRefresh");
    if (refresh) refresh.disabled = true;
    try {
      const response = await fetch(`${url}?${params(includeAll).toString()}`, {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load lab reports.");
      report = payload;
      const error = byId("labReportError");
      if (error) error.remove();
      renderReport();
    } catch (error) {
      console.error("Lab reports request failed:", error);
      showError(error.message || "Unable to load lab reports.");
    } finally {
      loading = false;
      if (refresh) refresh.disabled = false;
    }
  }

  function percentage(value) {
    const amount = Number(value || 0);
    return `${amount > 0 ? "+" : ""}${amount.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
  }

  function setChange(id, value) {
    const element = byId(id);
    if (!element) return;
    element.textContent = percentage(value);
    element.classList.toggle("text-[#ef4444]", Number(value) < 0);
    element.classList.toggle("text-[#22b45d]", Number(value) >= 0);
  }

  function renderSummary() {
    const stats = report.stats;
    setText("labGrossRevenue", money(stats.gross_revenue));
    setText("labCompletedOrders", Number(stats.completed_orders || 0).toLocaleString("en-IN"));
    setText("labAwaitingPayment", money(stats.accepted_order_value));
    setText("labCompletedRefunds", Number(stats.cancelled_orders || 0).toLocaleString("en-IN"));
    setText("labPreviousRange", report.previous_range_label);
    document.querySelectorAll(".lab-prev-range").forEach((node) => { node.textContent = report.previous_range_label; });
    setChange("labGrossChange", stats.revenue_change);
    setChange("labCompletedChange", stats.completed_change);
    setChange("labPaymentChange", stats.pending_change);
    setChange("labRefundChange", stats.cancelled_change);

    const orderCards = document.querySelectorAll("#labOrderViewContent .metric-card");
    const turnaroundValue = report.tat_available
      ? `${Math.floor(Number(report.tat_average_minutes) / 60)}h ${Math.round(Number(report.tat_average_minutes) % 60)}m`
      : "Not available";
    const orderValues = [stats.total_orders, stats.completed_orders, stats.pending_orders, stats.cancelled_orders, turnaroundValue];
    const orderCaptions = [
      "Orders in selected period",
      `${stats.completion_rate}% completion rate`,
      "Pending or accepted orders",
      "Cancelled in selected period",
      report.tat_available
        ? `Average across ${Number(report.tat_sample_count || 0).toLocaleString("en-IN")} completed reports`
        : "No collection and publication timestamps recorded",
    ];
    const orderChanges = [stats.orders_change, stats.completed_change, stats.pending_change, stats.cancelled_change, null];
    orderCards.forEach((card, index) => {
      const value = card.querySelector("p.mt-2");
      const captions = card.querySelectorAll("p.mt-1");
      if (value) value.textContent = typeof orderValues[index] === "number" ? orderValues[index].toLocaleString("en-IN") : orderValues[index];
      if (captions[0]) captions[0].textContent = orderCaptions[index] || "";
      if (captions[1]) captions[1].textContent = orderChanges[index] == null ? "" : percentage(orderChanges[index]);
    });

    const bidCards = document.querySelectorAll("#labBidsViewContent .metric-card");
    const bidValues = [stats.total_bids, stats.accepted_bids, stats.pending_bids, stats.rejected_expired_bids, money(stats.average_accepted_bid)];
    const bidCaptions = [
      "Bids submitted in selected period",
      `${stats.bid_acceptance_rate}% acceptance rate`,
      "Pending bids",
      "Rejected, expired, or cancelled bids",
      "Average of accepted bids",
    ];
    const bidChanges = [stats.bids_change, stats.accepted_bids_change, null, null, stats.average_bid_change];
    bidCards.forEach((card, index) => {
      const value = card.querySelector("p.mt-2");
      const captions = card.querySelectorAll("p.mt-1");
      if (value) value.textContent = typeof bidValues[index] === "number" ? bidValues[index].toLocaleString("en-IN") : bidValues[index];
      if (captions[0]) captions[0].textContent = bidCaptions[index] || "";
      if (captions[1]) captions[1].textContent = bidChanges[index] == null ? "" : percentage(bidChanges[index]);
    });

    const currentStatus = (report.order_statuses || []).reduce((total, row) => total + Number(row.count || 0), 0);
    const orderStatusDescription = byId("labOrderStatusChart")?.closest(".report-card")?.querySelector("h2 + p");
    if (orderStatusDescription) orderStatusDescription.textContent = `${currentStatus.toLocaleString("en-IN")} orders by current status`;
    const testDescription = byId("labMostRequestedTestChart")?.closest(".report-card")?.querySelector("h2 + p");
    if (testDescription) testDescription.textContent = `${stats.total_orders.toLocaleString("en-IN")} requests in selected period`;
    const bidDescription = byId("labBidAcceptanceChart")?.closest(".report-card")?.querySelector("h2 + p");
    if (bidDescription) bidDescription.textContent = `${stats.total_bids.toLocaleString("en-IN")} bids in selected period`;

    const compare = byId("labReportCompare");
    if (compare) {
      compare.disabled = !report.comparison_available;
      if (!report.comparison_available) compare.checked = false;
      state.compare = compare.checked;
    }
  }

  const colors = ["#1683ff", "#24b47e", "#f2b01e", "#8b7cf6", "#ec6a6a", "#53b8c4", "#9aa5b3"];

  function makeChart(id, type, labels, datasets, options) {
    const canvas = byId(id);
    if (!canvas || !window.Chart) return;
    const data = { labels, datasets };
    let chart = charts.get(id);
    if (chart) {
      chart.config.type = type;
      chart.data = data;
      chart.options = options;
      chart.update();
      return chart;
    }
    chart = new Chart(canvas, { type, data, options });
    charts.set(id, chart);
    return chart;
  }

  function lineOptions(currency, series) {
    const hasValues = (series || []).some((dataset) => (dataset || []).some((value) => Number(value) > 0));
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: "index" },
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: "#697386", maxRotation: 0 } },
        y: { display: hasValues, beginAtZero: true, grid: { color: "#e9eef4" }, ticks: { color: "#697386", callback: (value) => currency ? money(value) : value } },
      },
    };
  }

  function doughnutOptions() {
    return { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { display: false } } };
  }

  function categoryLabels(rows) { return rows.length ? rows.map((row) => row.name) : ["No data"]; }
  function categoryValues(rows, field) { return rows.length ? rows.map((row) => Number(row[field] || 0)) : [0]; }

  function renderLegend(target, rows, field, formatter) {
    const container = byId(target);
    if (!container) return;
    container.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.className = "text-[12px] text-[#8794a8]";
      empty.textContent = "No data for this period.";
      container.appendChild(empty);
      return;
    }
    rows.forEach((row, index) => {
      const line = document.createElement("div");
      line.className = "flex items-center justify-between gap-2 text-[12px]";
      const name = document.createElement("span");
      name.className = "flex min-w-0 items-center gap-1.5 text-[#697386]";
      const dot = document.createElement("i");
      dot.className = "h-2.5 w-2.5 shrink-0 rounded-full";
      dot.style.background = colors[index % colors.length];
      const label = document.createElement("span");
      label.className = "truncate";
      label.textContent = row.name;
      name.append(dot, label);
      const value = document.createElement("span");
      value.className = "whitespace-nowrap text-[#172033]";
      value.textContent = formatter ? formatter(row[field], row) : Number(row[field] || 0).toLocaleString("en-IN");
      line.append(name, value);
      container.appendChild(line);
    });
  }

  function renderCharts() {
    if (!window.Chart || !report) return;
    const trend = report.trend;
    const previousRevenue = state.compare ? trend.previous_revenue : [];
    const previousOrders = state.compare ? trend.previous_orders : [];
    const previousBids = state.compare ? trend.previous_bids : [];
    const lineDataset = (label, values, color) => ({ label, data: values, borderColor: color, backgroundColor: "transparent", pointRadius: 2, borderWidth: 2, tension: 0.2 });

    makeChart("labRevenueTrendChart", "line", trend.labels, [lineDataset("Current period", trend.revenue, colors[0]), lineDataset("Previous period", previousRevenue, "#64748b")], lineOptions(true, [trend.revenue, previousRevenue]));
    makeChart("labRevenueComparisonChart", "line", trend.labels, [lineDataset("Current period", trend.revenue, colors[0]), lineDataset("Previous period", previousRevenue, "#64748b")], lineOptions(true, [trend.revenue, previousRevenue]));
    makeChart("labOrderTrendChart", "line", trend.labels, [lineDataset("Current period", trend.orders, colors[0]), lineDataset("Previous period", previousOrders, "#64748b")], lineOptions(false, [trend.orders, previousOrders]));
    makeChart("labBidTrendChart", "line", trend.labels, [lineDataset("Current period", trend.bids, colors[0]), lineDataset("Previous period", previousBids, "#64748b")], lineOptions(false, [trend.bids, previousBids]));

    const revenueRows = report.revenue_by_category || [];
    const orderRows = report.orders_by_test || [];
    const bidRows = report.bids_by_test || [];
    makeChart("labRevenueCategoryChart", "doughnut", categoryLabels(revenueRows), [{ data: categoryValues(revenueRows, "amount"), backgroundColor: revenueRows.map((_, index) => colors[index % colors.length]), borderWidth: 0 }], doughnutOptions());
    renderLegend("labRevenueCategoryLegend", revenueRows, "amount", money);
    makeChart("labOrderCategoryChart", "doughnut", categoryLabels(orderRows), [{ data: categoryValues(orderRows, "count"), backgroundColor: orderRows.map((_, index) => colors[index % colors.length]), borderWidth: 0 }], doughnutOptions());
    renderLegend("labOrderCategoryLegend", orderRows, "count");
    makeChart("labOrderStatusChart", "doughnut", report.order_statuses.map((row) => row.name), [{ data: categoryValues(report.order_statuses, "count"), backgroundColor: colors, borderWidth: 0 }], doughnutOptions());
    renderLegend("labOrderStatusLegend", report.order_statuses, "count");

    const topTests = orderRows.slice(0, 8);
    makeChart("labMostRequestedTestChart", "bar", categoryLabels(topTests), [{ data: categoryValues(topTests, "count"), backgroundColor: colors[0], borderRadius: 5, barThickness: 22 }], {
      responsive: true, maintainAspectRatio: false, indexAxis: "y", plugins: { legend: { display: false } },
      scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false } } },
    });

    const paymentRows = report.revenue_by_payment_method || [];
    const paymentCanvas = byId("labPaymentMethodChart");
    const paymentEmpty = byId("labPaymentMethodEmpty");
    const hasPaymentData = paymentRows.length > 0;
    if (paymentCanvas) paymentCanvas.classList.toggle("hidden", !hasPaymentData);
    if (paymentEmpty) paymentEmpty.classList.toggle("hidden", hasPaymentData);
    if (hasPaymentData) {
      makeChart("labPaymentMethodChart", "bar", paymentRows.map((row) => row.name), [{ data: paymentRows.map((row) => row.amount), backgroundColor: colors[0], borderRadius: 5, barThickness: 26 }], {
        responsive: true, maintainAspectRatio: false, indexAxis: "y", plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { callback: (value) => money(value) } }, y: { grid: { display: false } } },
      });
    }

    makeChart("labBidAcceptanceChart", "doughnut", report.bid_statuses.map((row) => row.name), [{ data: categoryValues(report.bid_statuses, "count"), backgroundColor: colors, borderWidth: 0 }], doughnutOptions());
    const bidLegend = byId("labBidAcceptanceChart")?.closest(".report-card")?.querySelector(".lab-bid-status-legend");
    if (bidLegend) {
      bidLegend.replaceChildren();
      report.bid_statuses.forEach((row, index) => {
        const line = document.createElement("div");
        line.className = "flex items-center justify-between gap-2 text-[12px] text-[#697386]";
        line.textContent = `${row.name}: ${row.count.toLocaleString("en-IN")}`;
        line.style.setProperty("--lab-status-color", colors[index % colors.length]);
        bidLegend.appendChild(line);
      });
    }
    makeChart("labBidCategoryChart", "doughnut", categoryLabels(bidRows), [{ data: categoryValues(bidRows, "count"), backgroundColor: bidRows.map((_, index) => colors[index % colors.length]), borderWidth: 0 }], doughnutOptions());
    const bidCategoryLegend = document.querySelector("#labBidCategoryCard .lab-bidcat-legend");
    if (bidCategoryLegend) {
      bidCategoryLegend.replaceChildren();
      bidRows.forEach((row, index) => {
        const item = document.createElement("li");
        const dot = document.createElement("i");
        dot.style.background = colors[index % colors.length];
        const label = document.createTextNode(`${row.name} `);
        const value = document.createElement("span");
        value.textContent = String(row.count);
        item.append(dot, label, value);
        bidCategoryLegend.appendChild(item);
      });
      if (!bidRows.length) bidCategoryLegend.textContent = "No data for this period.";
    }
    const conversionSeries = (accepted, total) => total.map((count, index) => count ? Number(((accepted[index] || 0) * 100 / count).toFixed(1)) : 0);
    makeChart("labBidConversionChart", "line", trend.labels, [lineDataset("Current period", conversionSeries(trend.accepted_bids || [], trend.bids), colors[0]), lineDataset("Previous period", state.compare ? conversionSeries(trend.previous_accepted_bids || [], trend.previous_bids) : [], colors[1])], {
      ...lineOptions(false, [conversionSeries(trend.accepted_bids || [], trend.bids), state.compare ? conversionSeries(trend.previous_accepted_bids || [], trend.previous_bids) : []]), scales: { x: { grid: { display: false } }, y: { beginAtZero: true, max: 100, ticks: { callback: (value) => `${value}%` } } },
    });
  }

  function renderTransactions(rows) {
    const body = byId("labTransactionsBody");
    if (!body) return;
    body.replaceChildren();
    if (!rows.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 7;
      cell.className = "px-3 py-8 text-center text-[#8794a8]";
      cell.textContent = "No transactions found for this period.";
      row.appendChild(cell);
      body.appendChild(row);
      return;
    }
    rows.forEach((item) => {
      const row = document.createElement("tr");
      [item.date, item.reference, item.test_name, item.description || "—", money(item.amount), item.status].forEach((text, index) => {
        const cell = document.createElement("td");
        cell.className = "px-3 py-3" + (index === 4 ? " font-semibold text-[#18a66a]" : "");
        cell.textContent = text;
        row.appendChild(cell);
      });
      const actionCell = document.createElement("td");
      actionCell.className = "px-3 py-3 text-center";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "lab-transaction-details text-[12px] text-[#1683ff] hover:underline";
      button.textContent = "View details";
      button.dataset.appointmentId = String(item.id);
      button.dataset.reference = item.reference;
      button.dataset.date = item.date;
      button.dataset.testType = item.test_name;
      button.dataset.description = item.description || "—";
      button.dataset.amount = String(item.amount || 0);
      button.dataset.status = item.status;
      actionCell.appendChild(button);
      row.appendChild(actionCell);
      body.appendChild(row);
    });
  }

  function renderReport() {
    const stats = report.stats;
    const today = new Date();
    setText("labReportIdentity", [report.profile.name, report.profile.location].filter(Boolean).join(" · "));
    setText("labReportLabName", report.profile.name);
    setText("labReportTimestamp", new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(today) + " IST");
    setText("labReportDateLabel", dateLabel());
    setText("labReportDateRangeLabel", report.range_label);
    setText("labReportCollectionValue", state.visitType ? (state.visitType === "home" ? "Home Collection" : "Lab Visit") : "All collection types");
    setText("labPreviousRange", report.previous_range_label);
    renderSummary();
    renderCharts();
    renderTransactions(report.transactions || []);
    const viewName = state.view === "orders" ? "Order View" : state.view === "bids" ? "Bids View" : "Revenue view";
    setText("labReportViewValue", viewName);
    byId("labRevenueViewContent")?.classList.toggle("hidden", state.view !== "revenue");
    byId("labOrderViewContent")?.classList.toggle("hidden", state.view !== "orders");
    byId("labBidsViewContent")?.classList.toggle("hidden", state.view !== "bids");
    charts.forEach((chart) => chart.resize());
  }

  function closeMenus() {
    byId("labReportDatePopover").classList.add("hidden");
    document.querySelectorAll(".lab-report-filter-menu").forEach((menu) => menu.classList.add("hidden"));
  }

  function activateView(value) {
    state.view = value === "Order View" ? "orders" : value === "Bids View" ? "bids" : "revenue";
    setText("labReportViewValue", value);
    if (report) renderReport();
    closeMenus();
  }

  function openTransaction(button) {
    setText("modalAppointmentId", button.dataset.appointmentId);
    setText("modalReference", button.dataset.reference);
    setText("modalDate", button.dataset.date);
    setText("modalTestType", button.dataset.testType);
    setText("modalDescription", button.dataset.description);
    setText("modalAmount", money(button.dataset.amount));
    setText("modalStatus", button.dataset.status);
    byId("labTransactionModal").classList.remove("hidden");
    byId("labTransactionModal").classList.add("flex");
  }

  function closeTransaction() {
    byId("labTransactionModal")?.classList.add("hidden");
    byId("labTransactionModal")?.classList.remove("flex");
  }

  function openExport() {
    byId("labReportExportStartDate").value = state.filter === "custom" ? state.start : report?.range_start || todayIso();
    byId("labReportExportEndDate").value = state.filter === "custom" ? state.end : report?.range_end || todayIso();
    setText("labReportExportCurrentScope", `Current tab: ${state.view === "bids" ? "Bids View" : state.view === "orders" ? "Order View" : "Revenue View"}`);
    byId("labReportExportModal").classList.remove("hidden");
    byId("labReportExportModal").classList.add("flex");
  }

  function closeExport() {
    byId("labReportExportModal").classList.add("hidden");
    byId("labReportExportModal").classList.remove("flex");
  }

  function exportData(scope, source) {
    if (scope === "bids") return [["Date", "Bid", "Test", "Amount", "Status"], ...(source.bids || []).map((item) => [item.date, item.reference, item.test_name, item.amount, item.status])];
    if (scope === "orders") return [["Date", "Reference", "Test", "Collection", "Amount", "Status"], ...(source.transactions || []).map((item) => [item.date, item.reference, item.test_name, item.mode, item.amount, item.status])];
    return [
      ["Metric", "Value"],
      ["Completed revenue", source.stats.gross_revenue],
      ["Completed orders", source.stats.completed_orders],
      ["Accepted order value", source.stats.accepted_order_value],
      ["Cancelled orders", source.stats.cancelled_orders],
      ["Date range", source.range_label],
    ];
  }

  async function generateExport() {
    const format = document.querySelector("input[name='labReportExportFormat']:checked")?.value || "csv";
    let scope = document.querySelector("input[name='labReportExportScope']:checked")?.value || "current";
    if (scope === "current") scope = state.view;
    const start = byId("labReportExportStartDate").value;
    const end = byId("labReportExportEndDate").value;
    if (!start || !end || start > end) throw new Error("Choose an end date on or after the start date.");
    const query = new URLSearchParams({ filter: "custom", start, end, trend: state.trend, include_all: "1" });
    if (state.visitType) query.set("visit_type", state.visitType);
    const response = await fetch(`${url}?${query.toString()}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
    const source = await response.json();
    if (!response.ok) throw new Error(source.error || "Unable to prepare report export.");
    const rows = exportData(scope, source);
    if (format === "csv") {
      const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      link.download = `lab-${scope}-report.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } else if (window.jspdf?.jsPDF) {
      const pdf = new window.jspdf.jsPDF();
      pdf.setFontSize(16);
      pdf.text(`Lab ${scope} report`, 14, 18);
      pdf.setFontSize(9);
      pdf.text(`Date range: ${source.range_label}`, 14, 26);
      let y = 36;
      rows.forEach((row, index) => {
        const line = row.map((cell) => String(cell ?? "")).join(" | ");
        const wrapped = pdf.splitTextToSize(line, 180);
        if (y + wrapped.length * 5 > 285) { pdf.addPage(); y = 18; }
        pdf.text(wrapped, 14, y);
        y += wrapped.length * 5 + (index === 0 ? 3 : 1);
      });
      pdf.save(`lab-${scope}-report.pdf`);
    } else {
      throw new Error("PDF export is unavailable. Refresh the page and try again.");
    }
    closeExport();
  }

  function bindEvents() {
    byId("labReportDateToggle")?.addEventListener("click", (event) => {
      event.stopPropagation();
      const menu = byId("labReportDatePopover");
      const wasClosed = menu.classList.contains("hidden");
      closeMenus();
      if (wasClosed) menu.classList.remove("hidden");
    });
    document.querySelectorAll("[data-report-period]").forEach((button) => button.addEventListener("click", () => {
      state.filter = button.dataset.reportPeriod;
      if (state.filter === "custom") {
        const panel = byId("labReportCustomRange");
        panel.classList.remove("hidden");
        if (!byId("labReportStartDate").value) byId("labReportStartDate").value = todayIso();
        if (!byId("labReportEndDate").value) byId("labReportEndDate").value = todayIso();
        return;
      }
      state.start = state.end = "";
      expandedTransactions = false;
      closeMenus();
      loadReport(false);
    }));
    byId("labReportDateApply")?.addEventListener("click", () => {
      const start = byId("labReportStartDate").value;
      const end = byId("labReportEndDate").value;
      if (!start || !end || start > end) {
        byId("labReportEndDate").setCustomValidity("Choose an end date on or after the start date.");
        byId("labReportEndDate").reportValidity();
        byId("labReportEndDate").setCustomValidity("");
        return;
      }
      state.filter = "custom";
      state.start = start;
      state.end = end;
      expandedTransactions = false;
      closeMenus();
      loadReport(false);
    });
    byId("labReportDateCancel")?.addEventListener("click", closeMenus);

    document.querySelectorAll(".lab-report-filter-toggle").forEach((toggle) => toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      const menu = toggle.parentElement.querySelector(".lab-report-filter-menu");
      const wasClosed = menu.classList.contains("hidden");
      closeMenus();
      if (wasClosed) menu.classList.remove("hidden");
    }));
    document.querySelectorAll(".lab-report-filter-menu [data-filter-value]").forEach((option) => option.addEventListener("click", () => {
      const value = option.dataset.filterValue;
      if (value === "Revenue view" || value === "Order View" || value === "Bids View") {
        activateView(value);
      } else {
        state.visitType = value === "Home Collection" ? "home" : value === "Lab Visit" ? "lab" : "";
        expandedTransactions = false;
        closeMenus();
        loadReport(false);
      }
    }));

    document.querySelectorAll(".lab-revenue-period, .lab-order-trend-period, .lab-bid-trend-period").forEach((button) => button.addEventListener("click", () => {
      state.trend = button.dataset.period;
      document.querySelectorAll(`.${button.classList.contains("lab-revenue-period") ? "lab-revenue-period" : button.classList.contains("lab-order-trend-period") ? "lab-order-trend-period" : "lab-bid-trend-period"}`).forEach((item) => {
        const selected = item === button;
        item.classList.toggle("border-[#1683ff]", selected);
        item.classList.toggle("text-[#1683ff]", selected);
        item.classList.toggle("font-semibold", selected);
        item.classList.toggle("border-transparent", !selected);
        item.classList.toggle("text-[#53627a]", !selected);
      });
      loadReport(expandedTransactions);
    }));

    byId("labReportCompare")?.addEventListener("change", (event) => {
      state.compare = event.target.checked;
      if (report) renderCharts();
    });
    byId("labReportRefresh")?.addEventListener("click", () => loadReport(expandedTransactions));
    byId("labReportExportToggle")?.addEventListener("click", (event) => { event.stopPropagation(); openExport(); });
    byId("closeLabReportExport")?.addEventListener("click", closeExport);
    byId("cancelLabReportExport")?.addEventListener("click", closeExport);
    byId("generateLabReportExport")?.addEventListener("click", () => {
      generateExport().catch((error) => showError(error.message || "Unable to export the report."));
    });
    byId("labReportExportModal")?.addEventListener("click", (event) => { if (event.target === event.currentTarget) closeExport(); });

    byId("labViewAllTransactions")?.addEventListener("click", async (event) => {
      expandedTransactions = !expandedTransactions;
      event.currentTarget.textContent = expandedTransactions ? "Show recent transactions" : "View all transactions";
      await loadReport(expandedTransactions);
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#labReportDateToggle, #labReportDatePopover, .lab-report-filter-toggle, .lab-report-filter-menu")) closeMenus();
      if (event.target.closest(".lab-transaction-details")) openTransaction(event.target.closest(".lab-transaction-details"));
    });
    byId("closeLabTransactionModal")?.addEventListener("click", closeTransaction);
    byId("closeLabTransactionModalBtn")?.addEventListener("click", closeTransaction);
    byId("labTransactionModal")?.addEventListener("click", (event) => { if (event.target === event.currentTarget) closeTransaction(); });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { closeMenus(); closeExport(); closeTransaction(); }
    });
  }

  function initialize() {
    bindEvents();
    if (byId("labReportStartDate")) byId("labReportStartDate").value = todayIso();
    if (byId("labReportEndDate")) byId("labReportEndDate").value = todayIso();
    loadReport(false);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize);
  else initialize();
})();
