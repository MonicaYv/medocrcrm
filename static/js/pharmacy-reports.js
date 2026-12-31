$(document).ready(function () {
  const root = document.getElementById("pharmacy-report-root");
  const reportUrl = root ? root.dataset.reportUrl : "/reports/pharmacy-report-data/";
  const chartColors = ["#3b82f6", "#f97316", "#22c55e", "#ef4444", "#eab308", "#8b5cf6"];
  const charts = {};
  const orderCharts = {};
  const bidsCharts = {};
  let heatmapSeries = null;
  let liveResponse = null;
  let selectedTrend = new URLSearchParams(window.location.search).get("trend") || "monthly";
  let pharmacyProducts = [];
  let medicinesPage = 1;
  const medicinePageSize = 10;

  function emptySeries(label) {
    return { labels: [label], values: [0] };
  }

  function currentParams(extraParams = {}) {
    const params = new URLSearchParams(window.location.search);
    Object.entries(extraParams).forEach(([key, value]) => {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    });
    return params;
  }

  function notifyIncompleteRange() {
    const message = "Please select an end date.";
    if (window.toastr) {
      toastr.warning(message);
    } else if (window.showToaster) {
      window.showToaster("error", message);
    }
  }

  function setText(selector, value) {
    $(selector).text(value == null || value === "" ? "0" : value);
  }

  function renderTopProducts(rows) {
    const $top = $("#topProductsList").empty();
    const $revenue = $("#revenueProductsList").empty();

    if (!rows || !rows.length) {
      $top.append('<p class="text-medium-gray text-center">No product sales found for this range.</p>');
      $revenue.append('<p class="text-medium-gray text-center">No revenue split available.</p>');
      return;
    }

    rows.forEach((row) => {
      $top.append(`
        <div class="flex justify-between gap-3">
          <span class="truncate">${row.name}</span>
          <span class="text-dodger-blue whitespace-nowrap">${row.units || 0} units</span>
        </div>
      `);
      $revenue.append(`
        <div class="flex justify-between gap-3">
          <span class="truncate">${row.name}</span>
          <span class="font-semibold whitespace-nowrap">&#8377;${row.revenue || 0}</span>
        </div>
      `);
    });
  }

  function renderStockAlerts(rows) {
    const $list = $("#stockAlertsList").empty();
    if (!rows || !rows.length) {
      $list.append('<p class="text-medium-gray">No active stock items added.</p>');
      return;
    }

    rows.forEach((row) => {
      $list.append(`
        <div class="flex justify-between gap-3">
          <span class="truncate">${row.name}</span>
          <span class="text-strong-red whitespace-nowrap">${row.quantity}</span>
        </div>
      `);
    });
  }

  function renderWinLossRows(rows) {
    const $list = $("#winLossRows").empty();
    if (!rows || !rows.length) {
      $list.append('<p class="text-sm text-medium-gray">No bid activity found.</p>');
      return;
    }

    rows.forEach((row) => {
      $list.append(`
        <div class="flex items-center justify-between gap-4">
          <div class="flex-1 h-5 rounded-full overflow-hidden">
            <div class="flex h-full">
              <div class="bg-mint-leaf text-white text-xs font-semibold flex items-center justify-center" style="width: ${row.won_percent || 0}%;">
                ${row.won || 0}
              </div>
              <div class="bg-bright-red text-white text-xs font-semibold flex items-center justify-center" style="width: ${row.lost_percent || 0}%;">
                ${row.lost || 0}
              </div>
            </div>
          </div>
          <span class="text-xs">${row.label}</span>
        </div>
      `);
    });
  }

  function renderRatings(rows) {
    const $ratings = $("#ratings").empty();
    (rows || []).forEach((row) => {
      $ratings.append(`
        <div class="flex items-center justify-between">
          <span class="text-dodger-blue">${row.stars} star</span>
          <div class="w-3/4 bg-[#D3D3D3] rounded-full h-2">
            <div class="bg-[#FFCC48] h-2 rounded-full" style="width:${row.percent || 0}%;"></div>
          </div>
          <span>${row.percent || 0}%</span>
        </div>
      `);
    });
  }

  function upsertChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    if (charts[id]) {
      charts[id].data = config.data;
      charts[id].options = config.options;
      charts[id].update();
      return;
    }
    charts[id] = new Chart(canvas.getContext("2d"), config);
  }

  function renderLiveCharts(data) {
    const trend = data.revenueTrend || { labels: [], current: [], previous: [] };
    upsertChart("lineChart", {
      type: "line",
      data: { labels: trend.labels || [], datasets: [
        { label: "Revenue", data: trend.current || [], borderColor: "#1683ff", backgroundColor: "rgba(22,131,255,.09)", pointRadius: 2, borderWidth: 2, tension: .2, fill: true },
        { label: "Previous period", data: trend.previous || [], borderColor: "#635bff", pointRadius: 1.5, borderWidth: 1.5, borderDash: [4, 4], tension: .15, fill: false },
      ] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (item) => `${item.dataset.label}: ?${Number(item.parsed.y || 0).toLocaleString("en-IN")}` } } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: (value) => `?${Number(value).toLocaleString("en-IN")}` } } } },
    });

    const paymentRows = data.paymentMethods || [];
    const paymentAmounts = paymentRows.map((row) => Number(row.amount || 0));
    const paymentTotal = paymentAmounts.reduce((sum, value) => sum + value, 0);
    upsertChart("pieChart", {
      type: "doughnut",
      data: { labels: paymentRows.length ? paymentRows.map((row) => row.name) : ["No payment data"], datasets: [{ data: paymentAmounts.length ? paymentAmounts : [1], backgroundColor: paymentAmounts.length ? chartColors : ["#e7edf4"], borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "76%", plugins: { legend: { display: false }, tooltip: { enabled: Boolean(paymentRows.length) } } },
      plugins: [{ id: "paymentTotalCenter", afterDraw(chart) {
        const { ctx, chartArea } = chart; if (!chartArea) return;
        const x = (chartArea.left + chartArea.right) / 2; const y = (chartArea.top + chartArea.bottom) / 2;
        ctx.save(); ctx.textAlign = "center"; ctx.fillStyle = "#182230"; ctx.font = "600 11px Nunito";
        ctx.fillText(`₹${Math.round(paymentTotal).toLocaleString("en-IN")}`, x, y - 1); ctx.fillStyle = "#98a1b1"; ctx.font = "9px Nunito"; ctx.fillText(paymentRows.length ? "Total" : "No data", x, y + 13); ctx.restore();
      } }],
    });
    const $paymentLegend = $("#paymentMethodLegend").empty();
    $("#paymentMethodLegend").parent().children(".flex.items-center.justify-between").remove();
    if (!paymentRows.length) $paymentLegend.append($('<p class="text-[12px] text-grayish-blue-slate">').text("No payment method data for this period."));
    paymentRows.forEach((row, index) => {
      const $line = $('<div class="flex items-center justify-between gap-6"><span class="flex items-center gap-2"><i class="inline-block h-2.5 w-2.5 rounded-full"></i></span><strong class="font-semibold tabular-nums"></strong></div>');
      $line.find("i").css("background", chartColors[index % chartColors.length]);
      $line.find("span").append(document.createTextNode(row.name));
      $line.find("strong").text(`${row.percent}%`);
      $paymentLegend.append($line);
    });
    if (charts.lineChart) charts.lineChart.setDatasetVisibility(1, $("#comparePreviousPeriod").is(":checked"));
    renderHeatmap(data.heatmap || []);
    renderLiveOrderAndBidCharts(data);
    [charts.lineChart, charts.bidConversionViewChart, charts.bidTurnaroundViewChart].filter(Boolean).forEach((chart) => {
      if (chart.data.datasets.length > 1) chart.setDatasetVisibility(1, $("#comparePreviousPeriod").is(":checked"));
    });
  }

  function renderCharts(data) {
    renderLiveCharts(data);
  }

  function renderLiveOrderAndBidCharts(data) {
    const orderData = data.orders || {};
    const bidData = data.bids || {};
    const doughnut = (id, rows, field) => upsertChart(id, {
      type: "doughnut",
      data: { labels: rows.length ? rows.map((row) => row.name) : ["No data"], datasets: [{ data: rows.length ? rows.map((row) => Number(row[field] || 0)) : [1], backgroundColor: rows.length ? chartColors : ["#e7edf4"], borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "70%", plugins: { legend: { display: false }, tooltip: { enabled: Boolean(rows.length) } } },
    });
    const line = (id, series, names) => upsertChart(id, {
      type: "line",
      data: { labels: series.labels || [], datasets: names.map((name, index) => ({ label: name, data: series[index ? "completed" : "total"] || series[index ? "previous" : "current"] || [], borderColor: index ? "#10b981" : "#1683ff", backgroundColor: "transparent", pointRadius: 2, borderWidth: 2, tension: .15 })) },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } },
    });

    const orderTrend = orderData.trend || { labels: [], total: [], completed: [] };
    const $bidStatusCard = $("#bidStatusViewChart").closest(".report-card");
    const $bidStatusHost = $bidStatusCard.find("div").filter((index, element) => element.classList.contains("max-w-[320px]")).first().attr("id", "bidStatusLegend");
    const $bidCategoryHost = $("#bidsViewContent h2").filter((index, element) => element.textContent.trim() === "Bids by Medicine Category").next().attr("id", "bidCategoryLegend");
    const $bidTotal = $("#bidStatusViewChart").parent().find("b").first().attr("id", "bidStatusTotal");
    line("orderTrendChart", orderTrend, ["Total orders", "Completed orders"]);
    const bidTrend = bidData.trend || { labels: [], current: [], previous: [] };
    upsertChart("bidTrendViewChart", { type: "bar", data: { labels: bidTrend.labels || [], datasets: [{ label: "Bids", data: bidTrend.current || [], backgroundColor: "#1683ff", borderRadius: 4 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } } });
    const conversion = bidData.conversion || { labels: [], current: [], previous: [] };
    upsertChart("bidConversionViewChart", { type: "line", data: { labels: conversion.labels || [], datasets: [{ label: "Current period", data: conversion.current || [], borderColor: "#1683ff", pointRadius: 2 }, { label: "Previous period", data: conversion.previous || [], borderColor: "#10b981", pointRadius: 2 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, max: 100, ticks: { callback: (value) => `${value}%` } } } } });
    const turnaround = bidData.turnaround || {};
    upsertChart("bidTurnaroundViewChart", { type: "bar", data: { labels: ["Average response time"], datasets: [{ label: "Current period (hours)", data: turnaround.current_average_hours == null ? [] : [turnaround.current_average_hours], backgroundColor: "#1683ff" }, { label: "Previous period (hours)", data: turnaround.previous_average_hours == null ? [] : [turnaround.previous_average_hours], backgroundColor: "#94a3b8" }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: turnaround.current_average_hours != null || turnaround.previous_average_hours != null } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, title: { display: true, text: "Hours" } } } } });
    doughnut("orderCategoryChart", orderData.categories || [], "count");
    doughnut("orderStatusChart", orderData.statuses || [], "count");
    doughnut("bidStatusViewChart", bidData.statuses || [], "count");
    doughnut("bidOffersViewChart", [{ name: "Accepted", count: Number(bidData.won || 0) }, { name: "Lost", count: Number(bidData.lost || 0) }, { name: "Pending", count: Number(bidData.pending || 0) }], "count");

    const renderLegend = (selector, rows, field, totalLabel) => {
      const $host = $(selector).empty();
      if (!rows.length) { $host.append($('<p class="text-[12px] text-grayish-blue-slate">').text("No data for this period.")); if (totalLabel) $(totalLabel).text("0"); return; }
      const total = rows.reduce((sum, row) => sum + Number(row[field] || 0), 0);
      rows.forEach((row, index) => {
        const value = Number(row[field] || 0);
        const pct = total ? Math.round(value * 100 / total) : 0;
        const $line = $('<div class="flex items-center gap-2 text-[12px]"><span class="w-36 shrink-0"><i class="mr-1.5 inline-block h-2 w-2 rounded-full"></i></span><span class="h-2 flex-1 min-w-0 rounded bg-[#eef2f7]"><i class="block h-full rounded bg-shazam-blue"></i></span><b class="w-12 shrink-0 text-right"></b></div>');
        $line.find("i").first().css("background", chartColors[index % chartColors.length]);
        $line.find("span").first().append(document.createTextNode(row.name));
        $line.find("i").last().css("width", `${pct}%`);
        $line.find("b").text(`${pct}%`);
        $host.append($line);
      });
      if (totalLabel) $(totalLabel).text(total.toLocaleString("en-IN"));
    };
    renderLegend("#orderCategoryLegend", orderData.categories || [], "count", "#orderCategoryTotal");
    renderLegend("#orderChannelLegend", orderData.channels || [], "count");
    renderLegend("#orderStatusLegend", orderData.statuses || [], "count", "#orderStatusTotal");
    renderLegend("#bidCategoryLegend", bidData.categories || [], "count");
    renderLegend("#bidStatusLegend", bidData.statuses || [], "count", "#bidStatusTotal");
    const answeredBids = Number(bidData.won || 0) + Number(bidData.lost || 0);
    const winRate = answeredBids ? `${Math.round(Number(bidData.won || 0) * 100 / answeredBids)}%` : "0%";
    const $performance = $("#bidOffersViewChart").closest(".report-card").find("strong");
    $performance.eq(0).text(answeredBids.toLocaleString("en-IN"));
    $performance.eq(1).text(Number(bidData.won || 0).toLocaleString("en-IN"));
    $performance.eq(2).text(Number(bidData.lost || 0).toLocaleString("en-IN"));
    $performance.eq(3).text(winRate);
    const statusCounts = bidData.statuses || [];
    const statusValue = (pattern) => statusCounts.filter((row) => String(row.name || "").toLowerCase().includes(pattern)).reduce((sum, row) => sum + Number(row.count || 0), 0);
    const bidMetricValues = [statusCounts.reduce((sum, row) => sum + Number(row.count || 0), 0), statusValue("accept"), statusValue("pending"), statusValue("reject")];
    const bidChanges = [Number((liveResponse?.stats || {}).bid_change || 0), Number((liveResponse?.stats || {}).won_change || 0), Number((liveResponse?.stats || {}).pending_bid_change || 0), Number((liveResponse?.stats || {}).rejected_bid_change || 0)];
    $("#bidsViewContent .metric-card").each(function (index) {
      const value = bidMetricValues[index] || 0;
      $(this).children("p").first().text(value.toLocaleString("en-IN"));
      const percent = bidChanges[index] || 0;
      const direction = percent > 0 ? "↗" : percent < 0 ? "↘" : "→";
      $(this).children("p").last().text(`${direction} ${Math.abs(percent)}% vs previous period`).toggleClass("text-[#22b45d]", percent >= 0).toggleClass("text-[#ef4444]", percent < 0);
    });
    if ($bidTotal.length) $bidTotal.text(statusCounts.reduce((sum, row) => sum + Number(row.count || 0), 0).toLocaleString("en-IN"));
  }

  function medicineRow(row, index) {
    const $row = $('<tr class="border-b border-kyc-medium-gray"></tr>');
    const quantity = `${Number(row.units || 0).toLocaleString("en-IN")} units`;
    [index + 1, row.name || "Unknown medicine", quantity, Number(row.completed_orders || 0).toLocaleString("en-IN"), `₹${Number(row.revenue_value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`, Number(row.stock || 0).toLocaleString("en-IN")].forEach((value, cellIndex) => {
      const $cell = $("<td>").addClass("px-2 py-2").text(value);
      if (cellIndex === 0) $cell.addClass("text-center text-[#697386]");
      $row.append($cell);
    });
    $row.append($('<td class="px-2 py-2 text-center"><span role="button" tabindex="0" aria-label="View medicine details" class="medicine-view-action material-symbols-outlined text-shazam-blue text-[16px] cursor-pointer">visibility</span></td>'));
    $row.data("product", row);
    return $row;
  }

  function renderPharmacyProducts(rows) {
    pharmacyProducts = rows || [];
    const $top = $("#topMedicinesTable tbody").empty();
    if (!pharmacyProducts.length) {
      $top.append('<tr><td colspan="6" class="px-4 py-5 text-center text-grayish-blue-slate">No medicines found for this period.</td></tr>');
    } else {
      pharmacyProducts.slice(0, 10).forEach((row, index) => {
        const $row = medicineRow(row, index);
        $row.children().first().remove();
        $top.append($row);
      });
    }
    if (!$("#allMedicinesModal").hasClass("hidden")) renderAllMedicinesPage();
  }

  function renderAllMedicinesPage() {
    const pages = Math.max(1, Math.ceil(pharmacyProducts.length / medicinePageSize));
    medicinesPage = Math.min(Math.max(medicinesPage, 1), pages);
    const start = (medicinesPage - 1) * medicinePageSize;
    const rows = pharmacyProducts.slice(start, start + medicinePageSize);
    const $body = $("#allMedicinesTableBody").empty();
    rows.forEach((row, index) => $body.append(medicineRow(row, start + index)));
    if (!rows.length) $body.append('<tr><td colspan="7" class="px-4 py-5 text-center text-grayish-blue-slate">No medicines found for this period.</td></tr>');
    const end = Math.min(start + rows.length, pharmacyProducts.length);
    $("#allMedicinesPaginationLabel").text(`Showing ${pharmacyProducts.length ? start + 1 : 0} - ${end} of ${pharmacyProducts.length} medicines`);
    const $pager = $("#allMedicinesPaginationLabel").next();
    $pager.html("");
    const $previous = $('<button type="button" class="h-7 w-7 rounded border border-kyc-medium-gray text-dark-black" aria-label="Previous page">‹</button>');
    $previous.prop("disabled", medicinesPage <= 1).on("click", () => { medicinesPage -= 1; renderAllMedicinesPage(); });
    $pager.append($previous);
    for (let page = 1; page <= pages; page += 1) {
      $pager.append($(`<button type="button" class="h-7 w-7 rounded border ${page === medicinesPage ? "bg-shazam-blue text-white" : "border-kyc-medium-gray text-dark-black"}">${page}</button>`).on("click", () => { medicinesPage = page; renderAllMedicinesPage(); }));
    }
    const $next = $('<button type="button" class="h-7 w-7 rounded border border-kyc-medium-gray text-dark-black" aria-label="Next page">›</button>');
    $next.prop("disabled", medicinesPage >= pages).on("click", () => { medicinesPage += 1; renderAllMedicinesPage(); });
    $pager.append($next, $('<button type="button" class="closeAllMedicines ml-2 h-7 rounded-md border border-shazam-blue px-3 text-shazam-blue">Close</button>').on("click", () => hideReportModal($allMedicinesModal)));
  }

  function renderRecentPharmacyOrders(rows) {
    const $body = $("#recentOrdersTableBody").empty();
    if (!rows.length) {
      $body.append('<tr><td colspan="6" class="px-3 py-5 text-center text-grayish-blue-slate">No orders found for this period.</td></tr>');
      return;
    }
    rows.forEach((order) => {
      const date = order.created_at ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(order.created_at)) : "—";
      const $row = $("<tr class='border-b border-kyc-medium-gray'></tr>");
      [order.reference, order.customer, order.products, `₹${Number(order.amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`, order.status, date].forEach((value) => $row.append($("<td class='px-3 py-2'>").text(value || "—")));
      $row.children().last().data("timestamp", order.created_at);
      $row.children().last().attr("data-timestamp", order.created_at || "");
      $body.append($row);
    });
  }

  function renderPharmacyActivity(rows) {
    const $host = $("#pharmacyReportActivity").empty();
    if (!rows.length) {
      $host.append('<p class="text-darkk-gray">No recent order activity for this period.</p>');
      return;
    }
    rows.slice(0, 6).forEach((activity) => {
      const time = activity.date ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(activity.date)) : "—";
      const $item = $('<div class="flex justify-between gap-3"><span class="text-darkk-gray"><span class="material-symbols-outlined text-[12px] text-shazam-blue align-middle mr-2">receipt_long</span></span><span class="text-grayish-blue-slate whitespace-nowrap"></span></div>');
      $item.children().eq(0).append(document.createTextNode(`${activity.label || "Order activity"}${activity.amount == null ? "" : ` · ₹${Number(activity.amount).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}`));
      $item.children().eq(1).text(time);
      $host.append($item);
    });
  }

  function renderOrderCharts() {
    if (liveResponse) renderLiveOrderAndBidCharts(liveResponse.charts || {});
  }

  $(document).on("click", ".order-trend-period", function () {
    const period = $(this).data("period");
    $(".order-trend-period").removeClass("bg-[#2563eb] text-white").addClass("text-[#64748b]");
    $(this).addClass("bg-[#2563eb] text-white").removeClass("text-[#64748b]");
    selectedTrend = period;
    loadReport({ trend: period });
  });

  function renderHeatmap(rows) {
    if (!document.getElementById("heatmap") || !window.am4core || !window.am4maps || !window.am4geodata_india2019High) return;

    if (heatmapSeries) {
      heatmapSeries.data = rows;
      return;
    }

    am4core.useTheme(am4themes_animated);
    const chart = am4core.create("heatmap", am4maps.MapChart);
    chart.geodata = am4geodata_india2019High;

    heatmapSeries = chart.series.push(new am4maps.MapPolygonSeries());
    heatmapSeries.heatRules.push({
      property: "fill",
      target: heatmapSeries.mapPolygons.template,
      min: chart.colors.getIndex(1).brighten(1),
      max: chart.colors.getIndex(1).brighten(-0.3),
    });
    heatmapSeries.useGeodata = true;
    heatmapSeries.dataFields.id = "id";
    heatmapSeries.dataFields.value = "value";
    heatmapSeries.data = rows;

    const polygonTemplate = heatmapSeries.mapPolygons.template;
    polygonTemplate.tooltipText = "{name}: {value}";
    polygonTemplate.nonScalingStroke = true;
    polygonTemplate.strokeWidth = 0.5;
    polygonTemplate.states.create("hover").properties.fill = am4core.color("#3c5bdc");
  }

  function applyReportResponse(response) {
    liveResponse = response;
    const stats = response.stats || {};
    const chartsData = response.charts || {};

    setText("#reportRangeLabel", response.range_label);
    $(".report-range-text").text(response.range_label || "");
    $("#reportRangeShort").text(formatRangeForDisplay(response.range_label));
    const number = (value) => Number(value || 0).toLocaleString("en-IN");
    const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
    $("[data-pharmacy-stat]").each(function () {
      const key = $(this).data("pharmacy-stat");
      const value = stats[key];
      $(this).text(["total_revenue", "average_revenue", "cancelled_revenue"].includes(key) ? money(value) : key === "revenue_growth" ? `${Number(value || 0).toLocaleString("en-IN")}%` : number(value));
      const changeKey = { total_orders: "orders_change", completed_orders: "completed_change", pending_orders: "pending_change", cancelled_orders: "cancelled_change", total_revenue: "revenue_growth", average_revenue: "average_revenue_change", cancelled_revenue: "cancelled_revenue_change" }[key];
      if (changeKey) {
        const percent = Number(stats[changeKey] || 0);
        const direction = percent > 0 ? "↗" : percent < 0 ? "↘" : "→";
        const $comparison = $(this).closest(".metric-card").children("p").last();
        $comparison.text(`${direction} ${Math.abs(percent)}% vs previous period`).toggleClass("text-[#22b45d]", percent >= 0).toggleClass("text-[#ef4444]", percent < 0);
      }
    });
    const updateMetric = (container, label, value, comparison) => {
      const $card = $(container).find(".metric-card").filter((index, element) => $(element).find("p").first().text().trim() === label).first();
      if (!$card.length) return;
      $card.children("p").first().text(value);
      if (comparison) $card.children("p").last().text(comparison);
    };
    const changeText = (value) => `${Number(value || 0) > 0 ? "↗" : Number(value || 0) < 0 ? "↘" : "→"} ${Math.abs(Number(value || 0))}% vs previous period`;
    updateMetric("#revenueViewContent", "Total Revenue", money(stats.total_revenue), changeText(stats.revenue_growth));
    updateMetric("#revenueViewContent", "Avg Revenue per Order", money(stats.average_revenue), changeText(stats.average_revenue_change));
    updateMetric("#revenueViewContent", "Revenue Growth", `${Number(stats.revenue_growth || 0).toLocaleString("en-IN")}%`, "Compared with the previous period");
    updateMetric("#revenueViewContent", "Cancelled Revenue", money(stats.cancelled_revenue), changeText(stats.cancelled_revenue_change));
    $("[data-pharmacy-change]").each(function () {
      const key = $(this).data("pharmacy-change");
      const value = Number(stats[key] || 0);
      const arrow = value > 0 ? "↗" : value < 0 ? "↘" : "→";
      $(this).contents().first()[0].textContent = `${arrow} ${Math.abs(value)}% `;
      $(this).toggleClass("text-[#22b45d]", value >= 0).toggleClass("text-[#ef4444]", value < 0);
    });
    $("#reportPharmacyIdentity").text([chartsData.profile?.name, chartsData.profile?.location].filter(Boolean).join(" · "));
    const pharmacyName = chartsData.profile?.name || "Current pharmacy";
    const $branchMenu = $("#selectedBranch").closest(".relative").find(".report-select-menu");
    $branchMenu.empty()
      .append($("<button type='button' class='report-select-option block w-full rounded px-3 py-2 text-left text-[14px] hover:bg-kyc-medium-gray' data-target='selectedBranch'>").text("All branches"))
      .append($("<button type='button' class='report-select-option block w-full rounded px-3 py-2 text-left text-[14px] hover:bg-kyc-medium-gray' data-target='selectedBranch'>").text(pharmacyName));
    $("#reportUpdatedAt").text(`Updated ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date())}`);
    $("#lowStockCount").text(`${Number(chartsData.stockSummary?.low || 0).toLocaleString("en-IN")} products`);
    $("#outOfStockCount").text(Number(chartsData.stockSummary?.out || 0).toLocaleString("en-IN"));
    $("#expiringStockCount").text(chartsData.stockSummary?.expiring == null ? "Not tracked" : chartsData.stockSummary.expiring);
    const $attention = $(".inventory-attention");
    $attention.find("span").filter((index, element) => element.childNodes.length && element.textContent.includes("Low/Critical")).find("strong").text(`${Number(chartsData.stockSummary?.low || 0).toLocaleString("en-IN")} products`);
    $attention.find("span").filter((index, element) => element.childNodes.length && element.textContent.includes("Out of Stock")).find("strong").text(Number(chartsData.stockSummary?.out || 0).toLocaleString("en-IN"));
    $attention.find("span").filter((index, element) => element.childNodes.length && element.textContent.includes("Expiring")).find("strong").text(chartsData.stockSummary?.expiring == null ? "Not tracked" : chartsData.stockSummary.expiring);
    $("#reportExportNotice").text("Export reflects the selected report range and current pharmacy data.");
    $("#reportExportModal input#exportDateRange").val(response.range_label || "");
    const previousPeriodLabel = $("#revenueViewContent .report-card.chart-card").first().find("span").filter((index, element) => element.textContent.includes("Previous Period")).first();
    previousPeriodLabel.text("Previous period");
    $("#bidStatusTotal").text(number((chartsData.bids?.statuses || []).reduce((sum, row) => sum + Number(row.count || 0), 0)));
    renderPharmacyProducts(response.top_products || []);
    renderRecentPharmacyOrders(chartsData.recentOrders || []);
    renderPharmacyActivity(chartsData.recentActivity || []);

    renderTopProducts(response.top_products || []);
    renderStockAlerts(response.stock_alerts || []);
    renderWinLossRows(response.win_loss_rows || []);
    renderCharts(chartsData);
  }

  function loadReport(extraParams = {}) {
    const params = currentParams({ trend: selectedTrend, ...extraParams });
    return $.getJSON(`${reportUrl}?${params.toString()}`).done(applyReportResponse).fail((xhr) => {
      if (window.toastr) toastr.error(xhr.responseJSON?.error || "Unable to load pharmacy report data.");
      console.error("Pharmacy report request failed", xhr);
    });
  }

  $(document).on("click", "#reportRefresh", function (event) {
    event.preventDefault();
    const $button = $(this);
    const $icon = $button.find(".material-symbols-outlined");
    $button.prop("disabled", true);
    $icon.addClass("animate-spin");
    loadReport().always(() => {
      $button.prop("disabled", false);
      $icon.removeClass("animate-spin");
    });
  });

  // Replace server-rendered preview values while the live endpoint loads.
  renderPharmacyProducts([]);
  renderRecentPharmacyOrders([]);
  renderPharmacyActivity([]);
  $("#revenueViewContent .metric-card, #bidsViewContent .metric-card, #orderViewContent .metric-card").each(function () {
    $(this).children("p").first().text("Loading…");
    $(this).children("p").last().text("Loading comparison…");
  });
  $("#paymentMethodLegend").empty();
  $("#bidStatusViewChart").closest(".report-card").find("div").filter((index, element) => element.classList.contains("max-w-[320px]")).empty();
  $("#bidsViewContent h2").filter((index, element) => element.textContent.trim() === "Bids by Medicine Category").next().empty();
  $(".inventory-attention strong").text("Loading…");
  loadReport();
  $(document).on("change", "#comparePreviousPeriod", function () {
    [charts.lineChart, charts.bidConversionViewChart, charts.bidTurnaroundViewChart].filter(Boolean).forEach((chart) => {
      if (chart.data.datasets.length > 1) {
        chart.setDatasetVisibility(1, this.checked);
        chart.update();
      }
    });
  });
  $(document).on("click", ".report-select-toggle", function (e) {
    e.preventDefault();
    const $menu = $(this).siblings(".report-select-menu");
    const shouldOpen = $menu.hasClass("hidden");
    $(".report-select-menu").addClass("hidden");
    $("#reportDatePopover").addClass("hidden");
    if (shouldOpen) $menu.removeClass("hidden");
  });
  $(document).on("click", ".report-select-option", function (e) {
    e.preventDefault();
    const target = $(this).data("target");
    const selectedValue = $(this).text().trim();
    $("#" + target).text(selectedValue);
    $(".report-select-menu").addClass("hidden");

    if (target === "selectedReportView") {
      const isOrderView = selectedValue === "Order View";
      const isBidsView = selectedValue === "Bids View";
      $("#orderViewContent").toggleClass("hidden", !isOrderView);
      $("#recentOrdersCard").toggleClass("hidden", !isOrderView);
      $("#bidsViewContent").toggleClass("hidden", !isBidsView);
      $("#revenueViewContent").toggleClass("hidden", isOrderView || isBidsView);
      if (isOrderView) {
        renderOrderCharts();
        requestAnimationFrame(() => {
          Object.values(charts).forEach((chart) => chart?.resize());
          Object.values(orderCharts).forEach((chart) => chart?.resize());
        });
      } else if (isBidsView) {
        renderOrderCharts(true);
        requestAnimationFrame(() => {
          Object.values(charts).forEach((chart) => chart?.resize());
          Object.values(bidsCharts).forEach((chart) => chart?.resize());
        });
      } else {
        requestAnimationFrame(() => Object.values(charts).forEach((chart) => chart?.resize()));
      }
    }
  });
  $(document).on("click", function (e) {
    if (!$(e.target).closest(".report-select-toggle, .report-select-menu").length) {
      $(".report-select-menu").addClass("hidden");
    }
  });
  // The shared dropdown script uses inline show/hide styles. Those styles
  // conflict with this page's Tailwind `hidden` classes, so pharmacy reports
  // owns these controls completely.
  $(".filterToggle, .calendar-icon").off("click");
  // This page has one report-wide date filter. Remove duplicate chart-level
  // calendars and their unused interval selectors so every panel follows it.
  $(".grid .calendar-icon").each(function () {
    const $control = $(this).closest(".flex.items-center.gap-2");
    $control.find(".calendar-icon").remove();
    $control.find(".report-range-text").remove();
  });
  $(".grid .datepicker-container").remove();
  $("#heatmap, #lineChart").each(function () {
    $(this).closest(".lab-report-shadow").find(".dropdown-btn").closest(".dropdown").remove();
  });

  const initialParams = new URLSearchParams(window.location.search);
  const activePeriod = initialParams.get("period") || "month";
  $("#reportDatePreset").text(
    activePeriod === "today" ? "Today"
      : activePeriod === "week" ? "Last 7 days"
        : activePeriod === "custom" ? "Custom range"
          : "Last 30 days"
  );
  let selectedStartDate = initialParams.get("period") === "custom"
    ? (initialParams.get("start") || "")
    : "";
  let selectedEndDate = initialParams.get("period") === "custom"
    ? (initialParams.get("end") || "")
    : "";
  updateSelectedPeriod(initialParams.get("period") || "month");

  const reportDatePopover = $("#reportDatePopover");
  const reportStartDate = $("#reportStartDate");
  const reportEndDate = $("#reportEndDate");
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  reportStartDate.attr("max", todayIso);
  reportEndDate.attr("max", todayIso);
  reportStartDate.val(initialParams.get("start") || "");
  reportEndDate.val(initialParams.get("end") || "");

  function formatDateForDisplay(dateIso) {
    if (!dateIso) return "";
    const parts = dateIso.split("-");
    if (parts.length !== 3) return dateIso;
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }

  function formatRangeForDisplay(rangeLabel) {
    const dates = (rangeLabel || "").match(/^([A-Za-z]+)\s+(\d+),\s+(\d{4})\s+-\s+([A-Za-z]+)\s+(\d+),\s+(\d{4})$/);
    if (!dates) return (rangeLabel || "1 Jul - 22 Jul 2026").replace(/, \d{4}/, "");
    return `${Number(dates[2])} ${dates[1]} - ${Number(dates[5])} ${dates[4]} ${dates[6]}`;
  }

  $(document).on("click", "#reportDateToggle", function (e) {
    e.preventDefault();
    e.stopPropagation();
    $(".filterDropdown, .datepicker-container").addClass("hidden").css("display", "");
    reportDatePopover.toggleClass("hidden");
  });

  $(document).on("click", ".reportDateOption", function (e) {
    e.preventDefault();
    e.stopPropagation();
    const period = $(this).data("period");

    if (period === "custom") {
      $("#reportDatePreset").text("Custom range");
      if (!reportStartDate.val()) {
        reportStartDate.val(initialParams.get("start") || todayIso);
      }
      if (!reportEndDate.val()) {
        reportEndDate.val(initialParams.get("end") || todayIso);
      }
      reportStartDate.trigger("focus");
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set("period", period);
    url.searchParams.delete("start");
    url.searchParams.delete("end");
    window.history.replaceState({}, "", url.toString());

    selectedStartDate = "";
    selectedEndDate = "";
    updateSelectedPeriod(period);
    $("#reportDatePreset").text(period === "today" ? "Today" : period === "week" ? "Last 7 days" : "Last 30 days");
    reportDatePopover.addClass("hidden");
    loadReport({ period, start: "", end: "" });
  });

  $(document).on("click", "#reportDateCancel", function (e) {
    e.preventDefault();
    e.stopPropagation();
    reportDatePopover.addClass("hidden");
  });

  $(document).on("click", "#reportDateApply", function (e) {
    e.preventDefault();
    e.stopPropagation();
    const start = reportStartDate.val();
    const end = reportEndDate.val();

    if (!start || !end) {
      if (window.toastr) toastr.warning("Please select both start and end dates.");
      return;
    }
    if (start > end) {
      if (window.toastr) toastr.warning("Start date cannot be after end date.");
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set("period", "custom");
    url.searchParams.set("start", start);
    url.searchParams.set("end", end);
    window.history.replaceState({}, "", url.toString());

    selectedStartDate = start;
    selectedEndDate = end;
    updateSelectedPeriod("custom");
    $("#reportDatePreset").text("Custom range");
    const endDate = new Date(`${end}T00:00:00`);
    $("#reportRangeShort").text(`${formatDateForDisplay(start)} - ${formatDateForDisplay(end)} ${endDate.getFullYear()}`);
    reportDatePopover.addClass("hidden");
    loadReport({ period: "custom", start, end });
  });

  $(document).on("click", function (e) {
    if (!$(e.target).closest("#reportDateToggle, #reportDatePopover").length) {
      reportDatePopover.addClass("hidden");
    }
  });

  function showOnlyDatepicker($calendar) {
    $(".filterDropdown").addClass("hidden").css("display", "");
    $(".datepicker-container").not($calendar).addClass("hidden").css("display", "");
    $calendar.removeClass("hidden").css("display", "");
  }

  // Initialize all inline calendars.
  $(".datepicker-inline").each(function () {
    const $calendar = $(this);

    if ($calendar.hasClass("hasDatepicker")) {
        $calendar.datepicker("destroy");
    }

    $calendar.datepicker({
        dateFormat: "yy-mm-dd",
        changeMonth: true,
        changeYear: true,

        onSelect: function (dateText) {
            console.log("Calendar date selected:", dateText);

            if (!selectedStartDate || selectedEndDate) {
                selectedStartDate = dateText;
                selectedEndDate = "";
                notifyIncompleteRange();
                return;
            }

            selectedEndDate = dateText;

            let start = selectedStartDate;
            let end = selectedEndDate;

            if (start > end) {
                [start, end] = [end, start];
            }

            const url = new URL(window.location.href);
            url.searchParams.set("period", "custom");
            url.searchParams.set("start", start);
            url.searchParams.set("end", end);

            window.history.replaceState({}, "", url.toString());

            updateSelectedPeriod("custom");

            $(".filterDropdown, .datepicker-container").addClass("hidden").css("display", "");

            loadReport({
                period: "custom",
                start: start,
                end: end
            })
            .fail(function (xhr) {
                const message = xhr.responseJSON?.error || "Unable to load the selected report range.";
                if (window.toastr) toastr.error(message);
            });
        }
    });
});

  $(document).on("click", ".filterToggle", function (e) {
    if (this.id === "reportDateToggle") return;
    e.preventDefault();
    e.stopPropagation();
    const $dropdown = $(this).closest(".dropdown").find(".filterDropdown").first();
    const shouldOpen = $dropdown.hasClass("hidden");
    $(".filterDropdown, .datepicker-container").addClass("hidden").css("display", "");
    if (shouldOpen) $dropdown.removeClass("hidden");
  });

  // Open a date range calendar from any chart calendar icon.
  $(document).on("click", ".calendar-icon", function (e) {

    // Main Custom menu is handled separately
    if ($(this).closest(".filterDropdown").length) {
        return;
    }

    e.preventDefault();
    e.stopPropagation();

    const $calendar = $(this)
        .closest(".dropdown")
        .find(".datepicker-container")
        .first();

    if ($calendar.hasClass("hidden")) {
      showOnlyDatepicker($calendar);
    } else {
      $calendar.addClass("hidden").css("display", "");
    }
  });


// Prevent clicks inside calendars from closing them
  // jQuery UI replaces the clicked arrow while changing months. Capture the
  // event before that replacement so the outside-click handler still knows it
  // originated inside the calendar.
  const datepickerNavigationClicks = new WeakSet();
  document.addEventListener("click", function (event) {
    if (event.target.closest(".ui-datepicker-prev, .ui-datepicker-next")) {
      datepickerNavigationClicks.add(event);
    }
  }, true);

$(document).on(
    "click",
    ".filterDropdown, .datepicker-container, .ui-datepicker",
    function (e) {
        e.stopPropagation();
    }
);


// Close calendars when clicking outside
$(document).on("click", function (e) {
    if (datepickerNavigationClicks.has(e.originalEvent)) return;

    if (
        !$(e.target).closest(
            ".dropdown, .datepicker-container, .ui-datepicker"
        ).length
    ) {
        $(".filterDropdown, .datepicker-container").addClass("hidden").css("display", "");
    }
});
  // $(".filterDropdown > div").on("click", function () {
  //   const label = $(this).text().trim().toLowerCase();
  //   const period = label.includes("today") ? "today" : label.includes("week") ? "week" : label.includes("month") ? "month" : "custom";
  //   const url = new URL(window.location.href);
  //   url.searchParams.set("period", period);
  //   window.history.replaceState({}, "", url.toString());
  //   loadReport({ period });
  // });

//   $(".filterDropdown > div").on("click", function () {
//     const period = $(this).data("period") || "month";
//     const url = new URL(window.location.href);
//     url.searchParams.set("period", period);
//     window.history.replaceState({}, "", url.toString());
//     loadReport({ period });
// });
// Today / Week / Month filters
// $(".filterDropdown > div[data-period='today'], .filterDropdown > div[data-period='week'], .filterDropdown > div[data-period='month']")
// Update the blue tick for the selected filter
function updateSelectedPeriod(period) {
    $(".filterDropdown > div[data-period]").each(function () {
        const itemPeriod = $(this).data("period");
        const $tick = $(this).find(".material-symbols-outlined").first();

        if (itemPeriod === period) {
            $tick.removeClass("text-light-gray").addClass("text-dodger-blue");
        } else {
            $tick.removeClass("text-dodger-blue").addClass("text-light-gray");
        }
    });
}

// Today, Week and Month filters
$(document).on(
    "click",
    ".filterDropdown > div[data-period='today'], .filterDropdown > div[data-period='week'], .filterDropdown > div[data-period='month']",
    function (e) {
        e.preventDefault();
        e.stopPropagation();

        const period = $(this).data("period");

        selectedStartDate = "";
        selectedEndDate = "";

        updateSelectedPeriod(period);

        const url = new URL(window.location.href);
        url.searchParams.set("period", period);
        url.searchParams.delete("start");
        url.searchParams.delete("end");

        window.history.replaceState({}, "", url.toString());

        $(".filterDropdown, .datepicker-container").addClass("hidden").css("display", "");

        loadReport({
            period: period,
            start: "",
            end: ""
        });
    }
);

// Custom filter opens the calendar
$(document).on(
    "click",
    ".filterDropdown > div[data-period='custom']",
    function (e) {
        e.preventDefault();
        e.stopPropagation();

        updateSelectedPeriod("custom");

        const $calendar = $(this)
            .closest(".dropdown")
            .find(".datepicker-container")
            .first();

        showOnlyDatepicker($calendar);
    }
);

  // Search by name/type updates the same report data without discarding the
  // currently selected date filter.
  $("#pharmacy-report-root form[method='get']").on("submit", function (e) {
    e.preventDefault();
    const query = $(this).find("[name='q']").val().trim();
    const url = new URL(window.location.href);
    if (query) {
      url.searchParams.set("q", query);
    } else {
      url.searchParams.delete("q");
    }
    window.history.replaceState({}, "", url.toString());
    loadReport({ q: query }).fail(function () {
      if (window.toastr) toastr.error("Unable to search report data.");
    });
  });
    // .on("click", function (e) {
    //     e.stopPropagation();

    //     const period = $(this).data("period");

    //     selectedStartDate = "";
    //     selectedEndDate = "";

    //     const url = new URL(window.location.href);

    //     url.searchParams.set("period", period);
    //     url.searchParams.delete("start");
    //     url.searchParams.delete("end");

    //     window.history.replaceState({}, "", url.toString());

    //     $(".filterDropdown").addClass("hidden");
    //     $(".datepicker-container").addClass("hidden");

    //     loadReport({
    //         period: period,
    //         start: "",
    //         end: ""
    //     });
    // });

// // Custom filter opens the main calendar
// $(".filterDropdown > div[data-period='custom']").on("click", function (e) {
//     e.stopPropagation();

//     const $calendar = $(this)
//         .closest(".dropdown")
//         .find(".datepicker-container")
//         .first();

//     $(".filterDropdown").addClass("hidden");
//     $(".datepicker-container").not($calendar).addClass("hidden");

//     $calendar.removeClass("hidden");
// });

  const $allMedicinesModal = $("#allMedicinesModal");
  const $medicineDetailsModal = $("#medicineDetailsModal");
  let medicineSalesChart = null;
  let medicineDetailsOpenedFromAll = false;

  function showReportModal($modal) {
    $modal.removeClass("hidden").css("display", "flex");
  }

  function hideReportModal($modal) {
    $modal.addClass("hidden").css("display", "");
  }

  $("#topMedicinesTable tbody td:last-child span")
    .addClass("medicine-view-action")
    .attr({ role: "button", tabindex: "0", "aria-label": "View medicine details" });

  $("#openAllMedicines").on("click", function () {
    medicinesPage = 1;
    renderAllMedicinesPage();
    showReportModal($allMedicinesModal);
  });
  $("#medicinePreviousPage").on("click", function () { medicinesPage -= 1; renderAllMedicinesPage(); });
  $("#medicineNextPage").on("click", function () { medicinesPage += 1; renderAllMedicinesPage(); });

  $(".closeAllMedicines").on("click", function () {
    hideReportModal($allMedicinesModal);
    hideReportModal($medicineDetailsModal);
  });

  $allMedicinesModal.on("click", function (event) {
    if (event.target === this) hideReportModal($allMedicinesModal);
  });

  function closeMedicineDetails() {
    hideReportModal($medicineDetailsModal);
    if (!medicineDetailsOpenedFromAll) hideReportModal($allMedicinesModal);
  }

  $(".closeMedicineDetails").on("click", closeMedicineDetails);
  $medicineDetailsModal.on("click", function (event) {
    if (event.target === this) closeMedicineDetails();
  });

  function openMedicineDetails($row, fromAllMedicines) {
    const product = $row.data("product");
    if (!product) return;
    medicineDetailsOpenedFromAll = fromAllMedicines;
    const name = product.name || "Unknown medicine";
    $("#medicineDetailsName, #medicineDetailsSummary, #medicineDetailsTitle").text(name);
    $("#medicineDetailsCategory").text(product.category || "Medicine summary");
    $("#medicineDetailsSubtitle").text(product.category || "Medicine details");
    $("#medicineQtySold").text(`${Number(product.units || 0).toLocaleString("en-IN")} units`);
    $("#medicineCompletedOrders").text(Number(product.completed_orders || 0).toLocaleString("en-IN"));
    $("#medicineNetSales").text(`₹${Number(product.revenue_value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`);
    $("#medicineAvailableStock").text(Number(product.stock || 0).toLocaleString("en-IN"));
    const change = Number(product.unit_change || 0);
    $("#medicineDetailsSummary").text(`${name}: ${Number(product.units || 0).toLocaleString("en-IN")} units sold and ${Number(product.orders || 0).toLocaleString("en-IN")} orders in the selected range.`);
    $("#medicineDetailsChange").text(`${change > 0 ? "↗ Increased" : change < 0 ? "↘ Decreased" : "→ No change"} ${Math.abs(change)}% in units sold vs previous period`);
    $("#medicineDetailsInsight").text(`${name} had ${Number(product.units || 0).toLocaleString("en-IN")} units sold across ${Number(product.orders || 0).toLocaleString("en-IN")} orders in this period.`);
    const trend = product.trend || { labels: [], values: [] };
    const chartData = { labels: trend.labels || [], datasets: [{ label: "Units sold", data: trend.values || [], borderColor: "#1683ff", backgroundColor: "rgba(22,131,255,.12)", pointRadius: 2, borderWidth: 2, tension: .2, fill: true }] };
    if (medicineSalesChart) { medicineSalesChart.data = chartData; medicineSalesChart.update(); }
    else medicineSalesChart = new Chart(document.getElementById("medicineSalesChart").getContext("2d"), { type: "line", data: chartData, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } } });
    const $activityRows = $("#medicineDetailsModal table tbody").empty();
    if (!product.activity?.length) {
      $activityRows.append('<tr><td colspan="3" class="px-2 py-3 text-center text-grayish-blue-slate">No medicine orders found in this range.</td></tr>');
    } else {
      product.activity.forEach((activity) => {
        const date = activity.date ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(activity.date)) : "—";
        const $activityRow = $('<tr class="border-t border-kyc-medium-gray"></tr>');
        [date, activity.status || "Order", `${activity.reference} · ${Number(activity.quantity || 0).toLocaleString("en-IN")} units`].forEach((value) => $activityRow.append($("<td class='px-2 py-2'>").text(value)));
        $activityRows.append($activityRow);
      });
    }
    showReportModal($medicineDetailsModal);
  }
  $(document).on("click", ".medicine-view-action", function () {
    openMedicineDetails($(this).closest("tr"), $(this).closest("#allMedicinesTableBody").length > 0);
  });
  $(document).on("keydown", ".medicine-view-action", function (event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      $(this).trigger("click");
    }
  });

  $("#allMedicinesExport").on("click", function () {
    hideReportModal($allMedicinesModal);
    $("#openReportExport").trigger("click");
  });

  $(document).on("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (!$medicineDetailsModal.hasClass("hidden")) closeMedicineDetails();
    else if (!$allMedicinesModal.hasClass("hidden")) hideReportModal($allMedicinesModal);
  });

  const $reportExportModal = $("#reportExportModal");

  function closeReportExportModal() {
    $reportExportModal.addClass("hidden").css("display", "");
    $("#reportExportScopeMenu").addClass("hidden");
  }

  $("#openReportExport").on("click", function () {
    $("#exportDateRange").val($("#reportRangeShort").text().trim());
    $reportExportModal.removeClass("hidden").css("display", "flex");
    $("#reportExportScopeLabel").text("Current Tab");
  });

  $("#closeReportExport, #cancelReportExport").on("click", closeReportExportModal);
  $reportExportModal.on("click", function (event) {
    if (event.target === this) closeReportExportModal();
  });
  $(document).on("keydown", function (event) {
    if (event.key === "Escape" && !$reportExportModal.hasClass("hidden")) {
      closeReportExportModal();
    }
  });

  $("#reportExportScope").on("click", function () {
    $("#reportExportScopeMenu").toggleClass("hidden");
  });
  $(".reportExportScopeOption").on("click", function () {
    $("#reportExportScopeLabel").text($(this).text().trim());
    $("#reportExportScopeMenu").addClass("hidden");
  });

  $("#generateReportExport").on("click", async function () {
    const rootTarget = document.getElementById("pharmacy-report-root");
    const scope = $("#reportExportScopeLabel").text().trim();
    const activeView = $("#selectedReportView").text().trim() === "Order View"
      ? document.getElementById("orderViewContent")
      : $("#selectedReportView").text().trim() === "Bids View"
        ? document.getElementById("bidsViewContent")
        : document.getElementById("revenueViewContent");
    let target = scope === "Full Report" ? rootTarget : activeView;
    let exportWrapper = null;
    const button = this;
    if (!target) {
      if (window.toastr) toastr.error("The report could not be found.");
      return;
    }
    if (!window.jspdf || !window.html2canvas) {
      if (window.toastr) toastr.error("Export libraries are unavailable. Please try again later.");
      console.error("Pharmacy report export failed: jsPDF or html2canvas is unavailable.");
      return;
    }

    const { jsPDF } = window.jspdf;
    const includeCharts = $("#exportIncludeCharts").is(":checked");
    const includeComparison = $("#exportIncludeComparison").is(":checked");
    const maskContacts = $("#exportMaskContacts").is(":checked");
    const chartsToHide = includeCharts ? [] : Array.from(target.querySelectorAll("canvas"));
    const comparisonCharts = [charts.lineChart, charts.bidConversionViewChart, charts.bidTurnaroundViewChart].filter(Boolean);
    const previousComparisons = comparisonCharts.map((chart) => chart.isDatasetVisible(1));
    let maskedContactCells = maskContacts ? Array.from(target.querySelectorAll("#recentOrdersTableBody")).flatMap((body) => Array.from(body.querySelectorAll("tr")).map((row) => row.children[1]).filter(Boolean)) : [];
    const useAsiaTimezone = $("#exportAsiaTimezone").is(":checked");
    let orderDateCells = Array.from(target.querySelectorAll("#recentOrdersTableBody tr")).map((row) => row.lastElementChild).filter(Boolean);
    let originalOrderDates = orderDateCells.map((cell) => cell.textContent);
    if (scope === "Selected Sections") {
      exportWrapper = document.createElement("div");
      exportWrapper.style.cssText = `position:fixed;left:-100000px;top:0;width:${activeView.getBoundingClientRect().width}px;background:#f7f9fb;padding:12px;`;
      Array.from(activeView.querySelectorAll(".report-card")).forEach((section) => {
        const clone = section.cloneNode(true);
        const sourceCanvases = section.querySelectorAll("canvas");
        const clonedCanvases = clone.querySelectorAll("canvas");
        Array.from(clonedCanvases).forEach((canvas, index) => {
          if (!includeCharts) {
            canvas.remove();
            return;
          }
          const image = document.createElement("img");
          image.src = sourceCanvases[index]?.toDataURL("image/png") || "";
          image.width = canvas.clientWidth;
          image.height = canvas.clientHeight;
          canvas.replaceWith(image);
        });
        exportWrapper.appendChild(clone);
      });
      document.body.appendChild(exportWrapper);
      target = exportWrapper;
      maskedContactCells = maskContacts ? Array.from(target.querySelectorAll("#recentOrdersTableBody")).flatMap((body) => Array.from(body.querySelectorAll("tr")).map((row) => row.children[1]).filter(Boolean)) : [];
      orderDateCells = Array.from(target.querySelectorAll("#recentOrdersTableBody tr")).map((row) => row.lastElementChild).filter(Boolean);
      originalOrderDates = orderDateCells.map((cell) => cell.textContent);
    }
    button.disabled = true;
    chartsToHide.forEach((canvas) => { canvas.style.visibility = "hidden"; });
    if (!includeComparison) {
      comparisonCharts.forEach((chart) => { chart.setDatasetVisibility(1, false); chart.update("none"); });
    }
    maskedContactCells.forEach((cell) => { cell.dataset.originalText = cell.textContent; cell.textContent = "Customer"; });
    orderDateCells.forEach((cell) => {
      const timestamp = cell.dataset.timestamp || $(cell).data("timestamp");
      const parsed = timestamp ? new Date(timestamp) : null;
      if (parsed && !Number.isNaN(parsed.getTime())) cell.textContent = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", ...(useAsiaTimezone ? { timeZone: "Asia/Kolkata" } : {}) }).format(parsed);
    });

    try {
      const canvas = await html2canvas(target, {
        backgroundColor: "#f7f9fb",
        scale: 2,
        useCORS: true,
      });
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? "landscape" : "portrait",
        unit: "pt",
        format: "a4",
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const scale = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
      const width = canvas.width * scale;
      const height = canvas.height * scale;
      pdf.addImage(
        canvas.toDataURL("image/png"),
        "PNG",
        (pageWidth - width) / 2,
        (pageHeight - height) / 2,
        width,
        height
      );
      pdf.save("pharmacy-report.pdf");
      closeReportExportModal();
    } catch (error) {
      if (window.toastr) toastr.error("Unable to export this report.");
      console.error("Pharmacy report export failed", error);
    } finally {
      chartsToHide.forEach((canvas) => { canvas.style.visibility = ""; });
      comparisonCharts.forEach((chart, index) => { chart.setDatasetVisibility(1, previousComparisons[index]); chart.update("none"); });
      maskedContactCells.forEach((cell) => { cell.textContent = cell.dataset.originalText || cell.textContent; delete cell.dataset.originalText; });
      orderDateCells.forEach((cell, index) => { cell.textContent = originalOrderDates[index]; });
      if (exportWrapper) exportWrapper.remove();
      button.disabled = false;
    }
  });

  $(document).on("click", ".dropdown-btn", function (e) {
    e.stopPropagation();
    const $dropdown = $(this).closest(".dropdown");
    $(".dropdown-menu").not($dropdown.find(".dropdown-menu")).addClass("hidden");
    $dropdown.find(".dropdown-menu").toggleClass("hidden");
  });

  $(document).on("click", ".dropdown-menu li", function () {
    const $dropdown = $(this).closest(".dropdown");
    const value = $(this).text();
    $dropdown.find(".dropdown-value").text(value);
    $dropdown.find(".dropdown-menu").addClass("hidden");
  });

  $(document).click(function () {
    $(".dropdown-menu").addClass("hidden");
  });
});

// Load after pharmacy-reports.js
$(function () {
  const page = $("#pharmacy-report-root");
  page.children().eq(0).text("Home  ›  Reports");
  page.find("h1").text("Reports");
  page.children().eq(1).find("p").first().text("Track pharmacy revenue, orders, bids, and product performance.");

  $("#openReportExport").contents().filter((i, n) => n.nodeType === 3 && n.textContent.trim()).replaceWith(" Export Report ");
  const icons = $("#revenueViewContent .metric-card > div > span");
  ["currency_rupee", "currency_rupee", "schedule"].forEach((name, i) => icons.eq(i).text(name));
  icons.eq(1).removeClass("text-shazam-blue").addClass("text-[#22b45d]");
  icons.eq(2).removeClass("text-shazam-blue").addClass("text-[#f6b900]");

  $(".inventory-attention span").contents().filter((i, n) => n.nodeType === 3).each((i, n) => {
    n.textContent = n.textContent.replace(":", "");
  });

});
// Load after pharmacy-reports.js
if (window.Chart) {
  Chart.defaults.font.family = "Nunito";
  Chart.register({
    id: "figmaTicks",
    beforeUpdate(chart) {
      Object.values(chart.config.options.scales || {}).forEach((scale) => {
        scale.ticks = scale.ticks || {};
        scale.ticks.font = { size: 12 };
        scale.ticks.color = "#94a3b8";
      });
    },
  });
}

$(function () {
  $("#topMedicinesTable, #orderViewContent table").closest(".report-card").find("h2").addClass("figma-title");

  $("#pharmacyReportActivity").addClass("figma-activity");

  const $modal = $("#medicineDetailsModal");
  $("#medicineDetailsName").parent().parent().hide();
  $("#medicineSummaryName").closest("div").addClass("md-summary");
  $modal.find("p:contains('Key Insight')").parent().addClass("md-insight");
  $modal.find("h3:contains('Recent Activity')").parent().addClass("md-activity");


});

// Pharmacy Reports: section fixes. Load LAST, after the other report scripts.
$(function () {
  // Bid Trend icon
  $("#bidsViewContent h2")
    .filter((i, el) => el.textContent.trim() === "Bid Trend")
    .addClass("figma-bid-title")
    .prepend('<span class="material-symbols-outlined" aria-hidden="true">leaderboard</span>');

  // Dot before the amount in Recent Report Activity
  $(".figma-activity > div").filter((i) => i === 0 || i === 3).find("b").after(" ·");

  // Top Medicines popup uses a capsule icon
  $("#allMedicinesModal span.h-8").text("pill");
});
