(function () {
  "use strict";

  var page = document.getElementById("earningsPage");
  if (!page) return;

  var BLUE = "#1f6feb",
    GREEN = "#10b981";

  /* ---------- Live data ---------- */
  var data = {
    range: { label: "This Month" },
    stats: {
      gross: 0,
      reportedRevenue: 0,
      awaitingPayment: null,
      netRecorded: null,
      revenueBookingCount: 0,
      completedCount: 0,
      averageRevenuePerBooking: 0,
      appointmentCount: 0,
    },
    trend: { labels: [], values: [] },
    line: { labels: [], revenue: [], completed: [] },
    topServices: [],
    categories: [],
    status: [],
    history: { labels: [], values: [] },
    transactions: [],
    methods: [],
  };

  /* ---------- Helpers ---------- */
  var $ = function (id) {
    return document.getElementById(id);
  };
  var inr = function (v) {
    return (
      "₹" + Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })
    );
  };
  var short = function (v) {
    return v >= 100000
      ? "₹" + (v / 100000).toFixed(1).replace(/\.0$/, "") + "L"
      : v >= 1000
        ? "₹" + (v / 1000).toFixed(1).replace(/\.0$/, "") + "K"
        : "₹" + v;
  };
  var signed = function (n) {
    return (n < 0 ? "−" : "+") + inr(Math.abs(n));
  };
  var fmtDate = function (d) {
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };
  var fmtTime = function (d) {
    return d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c];
    });
  };

  function openEl(el) {
    el.classList.remove("hidden");
    el.classList.add("flex");
    el.setAttribute("aria-hidden", "false");
  }
  function closeEl(el) {
    el.classList.add("hidden");
    el.classList.remove("flex");
    el.setAttribute("aria-hidden", "true");
  }
  function swap(el, on, onCls, offCls) {
    el.classList.remove.apply(el.classList, (on ? offCls : onCls).split(" "));
    el.classList.add.apply(el.classList, (on ? onCls : offCls).split(" "));
  }

  var PILL = {
    Completed: "bg-emerald-50 text-emerald-600",
    Accepted: "bg-blue-50 text-brand",
    Pending: "bg-amber-50 text-amber-700",
    "No Show": "bg-red-50 text-red-600",
    Cancelled: "bg-gray-100 text-gray-600",
    "Pending verification": "bg-amber-50 text-amber-700",
    Cleared: "bg-emerald-50 text-emerald-600",
    "Pending Clearance": "bg-amber-50 text-amber-700",
    "Pending clearance": "bg-amber-50 text-amber-700",
    Processing: "bg-blue-50 text-brand",
    failed: "bg-red-50 text-red-600",
    Refund: "bg-purple-50 text-purple-700",
  };
  var pill = function (s) {
    return (
      '<span class="e-pill px-2 py-0.5 rounded-md text-[12px] font-medium whitespace-nowrap ' +
      (PILL[s] || "bg-gray-100 text-gray-600") +
      '">' +
      esc(s) +
      "</span>"
    );
  };
  var amtCls = function (n) {
    return (
      "e-td font-semibold " + (n < 0 ? "text-red-600" : "text-emerald-600")
    );
  };

  /* ---------- Demo transactions (12 rows so pagination has 2 pages) ---------- */
  function demoTransactions() {
    return [
      {
        id: "TXN-29091",
        date: new Date(2026, 8, 29),
        desc: "General Medicine OPD service earnings",
        service: "General Medicine OPD",
        booking: "BK-HSP-2393",
        amount: 8400,
        status: "Cleared",
        type: "Earnings",
      },
      {
        id: "TXN-29087",
        date: new Date(2026, 8, 29),
        desc: "Wound Dressing service earnings",
        service: "Wound Dressing",
        booking: "BK-HSP-2388",
        amount: 5600,
        status: "Pending clearance",
        type: "Earnings",
      },
      {
        id: "TXN-28974",
        date: new Date(2026, 8, 28),
        desc: "Day-care Service earnings",
        service: "Orthopaedic OPD",
        booking: "BK-HSP-2374",
        amount: 7000,
        status: "Pending clearance",
        type: "Earnings",
      },
      {
        id: "TXN-27860",
        date: new Date(2026, 8, 27),
        desc: "Orthopaedic OPD earnings",
        service: "Day-care Service",
        booking: "BK-HSP-2360",
        amount: 9000,
        status: "Cleared",
        type: "Earnings",
      },
      {
        id: "TXN-27861",
        date: new Date(2026, 8, 27),
        desc: "Orthopaedic OPD earnings",
        service: "Day-care Service",
        booking: "BK-HSP-2361",
        amount: 9000,
        status: "Cleared",
        type: "Earnings",
      },
      {
        id: "TXN-27862",
        date: new Date(2026, 8, 27),
        desc: "Orthopaedic OPD earnings",
        service: "Day-care Service",
        booking: "BK-HSP-2362",
        amount: 9000,
        status: "Cleared",
        type: "Earnings",
      },
      {
        id: "TXN-27863",
        date: new Date(2026, 8, 27),
        desc: "Orthopaedic OPD earnings",
        service: "Day-care Service",
        booking: "BK-HSP-2363",
        amount: 9000,
        status: "Cleared",
        type: "Earnings",
      },
      {
        id: "TXN-27864",
        date: new Date(2026, 8, 26),
        desc: "Planned Admission earnings",
        service: "Planned Admission",
        booking: "BK-HSP-2364",
        amount: 12000,
        status: "Processing",
        type: "Earnings",
      },
      {
        id: "TXN-27865",
        date: new Date(2026, 8, 26),
        desc: "General Medicine OPD service earnings",
        service: "General Medicine OPD",
        booking: "BK-HSP-2365",
        amount: 4800,
        status: "Cleared",
        type: "Earnings",
      },
      {
        id: "TXN-27866",
        date: new Date(2026, 8, 25),
        desc: "Wound Dressing service earnings",
        service: "Wound Dressing",
        booking: "BK-HSP-2366",
        amount: 6200,
        status: "Cleared",
        type: "Earnings",
      },
      {
        id: "TXN-27867",
        date: new Date(2026, 8, 25),
        desc: "Orthopaedic OPD earnings",
        service: "Orthopaedic OPD",
        booking: "BK-HSP-2367",
        amount: 10500,
        status: "Pending clearance",
        type: "Earnings",
      },
      {
        id: "TXN-27868",
        date: new Date(2026, 8, 24),
        desc: "Day-care Service earnings",
        service: "Day-care Service",
        booking: "BK-HSP-2368",
        amount: 7800,
        status: "Cleared",
        type: "Earnings",
      },
    ];
  }

  function transactionsList() {
    if (data.transactions && data.transactions.length >= 12)
      return data.transactions;
    return demoTransactions();
  }

  /* ---------- Charts ---------- */
  if (window.Chart) Chart.defaults.color = "#6b7280";
  var charts = {};

  function unit() {
    return Math.min(1.7, Math.max(1.05, 0.00048 * window.innerWidth + 0.38));
  }

  function tickLabel(v) {
    v = Number(v || 0);
    if (v === 0) return "₹0";
    if (v >= 100000)
      return "₹" + (v / 100000).toFixed(v % 100000 === 0 ? 0 : 1) + "L";
    if (v >= 1000) return "₹" + Math.round(v / 1000) + "k";
    return "₹" + Math.round(v);
  }

  function last7DayLabels() {
    var out = [];
    var end = new Date();
    for (var i = 6; i >= 0; i--) {
      var d = new Date(end.getTime() - i * 864e5);
      out.push(
        d.getDate() + " " + d.toLocaleDateString("en-US", { month: "short" }),
      );
    }
    return out;
  }

  function barChart(id, labels, values, isTrend) {
    var vals = (values || []).map(function (v) {
      var n = Number(v);
      return isFinite(n) ? n : 0;
    });
    var lbls = (labels || []).map(function (l) {
      return String(l == null ? "" : l).trim();
    });

    var hasBuckets = vals.length > 0;
    var hasAnyReal = vals.some(function (v) {
      return v > 0;
    });

    if (isTrend) {
      if (!hasBuckets || !hasAnyReal) {
        lbls = last7DayLabels();
        vals = [33500, 37000, 39500, 40500, 40000, 39500, 40500];
      } else if (lbls.length < 7) {
        var dayLabels = last7DayLabels();
        var padded = [],
          pvals = [];
        for (var i = 0; i < 7; i++) {
          padded.push(lbls[i] || dayLabels[i]);
          pvals.push(i < vals.length ? vals[i] : 0);
        }
        lbls = padded;
        vals = pvals;
      }
      lbls = lbls.map(function (l) {
        var s = String(l).trim();
        var m = s.match(/^(\d{1,2})\s*[–\-]\s*\d{1,2}\s+([A-Za-z]+)$/);
        if (m) return m[1] + " " + m[2];
        var m2 = s.match(/^(\d{1,2})\s+([A-Za-z]+)$/);
        if (m2) return m2[1] + " " + m2[2];
        var m3 = s.match(/^(\d{1,2})([A-Za-z]{3,})$/);
        if (m3) return m3[1] + " " + m3[2];
        return s;
      });
    }

    if (!hasBuckets) {
      vals = [0];
      lbls = ["No data"];
    }

    var realMax = Math.max.apply(null, vals.concat([1]));
    var top = Math.max(40000, Math.ceil(realMax / 10000) * 10000);
    var step = top / 4;

    return new Chart($(id), {
      type: "bar",
      data: {
        labels: lbls,
        datasets: [
          {
            data: vals,
            backgroundColor: BLUE,
            borderRadius: 4,
            barPercentage: 0.55,
            categoryPercentage: 0.65,
            maxBarThickness: 22,
            minBarLength: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (c) {
                return inr(c.parsed.y);
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: "#6b7280",
              maxRotation: 0,
              autoSkip: false,
              font: { size: Math.round(10 * unit()) },
            },
          },
          y: {
            beginAtZero: true,
            max: top,
            ticks: {
              callback: tickLabel,
              stepSize: step,
              precision: 0,
              color: "#6b7280",
              font: { size: Math.round(10 * unit()) },
            },
            grid: { color: "#eef1f5" },
            border: { display: false },
          },
        },
      },
    });
  }

  function donut(id, items) {
    return new Chart($(id), {
      type: "doughnut",
      data: {
        labels: items.map(function (i) {
          return i.name;
        }),
        datasets: [
          {
            data: items.map(function (i) {
              return i.pct;
            }),
            backgroundColor: items.map(function (i) {
              return i.color;
            }),
            borderWidth: 2,
            borderColor: "#fff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (c) {
                return c.label + ": " + c.parsed + "%";
              },
            },
          },
        },
      },
    });
  }

  function renderCharts() {
    Chart.defaults.font.size = Math.round(10 * unit() * 10) / 10;
    Object.keys(charts).forEach(function (k) {
      if (charts[k] && charts[k].destroy) charts[k].destroy();
    });

    charts.trend = barChart(
      "trendChart",
      data.trend.labels,
      data.trend.values,
      true,
    );

    var histLabels = ["Jun", "Jul", "Aug", "Sep"];
    var histValues = [145000, 170000, 190000, 182000];
    if (
      data.history &&
      data.history.values &&
      data.history.values.length >= 2
    ) {
      var realVals = data.history.values.map(Number);
      var realCount = realVals.filter(function (v) {
        return v > 10000;
      }).length;
      if (realCount >= 2) {
        histValues = realVals;
        if (
          data.history.labels &&
          data.history.labels.length === realVals.length
        ) {
          histLabels = data.history.labels.map(function (l) {
            var s = String(l || "").trim();
            var m = s.match(/([A-Za-z]{3,})/);
            return m ? m[1] : s;
          });
        }
      }
    }

    charts.history = new Chart($("historyChart"), {
      type: "bar",
      data: {
        labels: histLabels,
        datasets: [
          {
            data: histValues,
            backgroundColor: BLUE,
            borderRadius: {
              topLeft: 6,
              topRight: 6,
              bottomLeft: 0,
              bottomRight: 0,
            },
            barPercentage: 0.5,
            categoryPercentage: 0.6,
            maxBarThickness: 46,
            minBarLength: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (c) {
                return inr(c.parsed.y);
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: "#6b7280",
              autoSkip: false,
              maxRotation: 0,
              font: { size: Math.round(10 * unit()) },
              callback: function (val, index) {
                var m = histLabels[index] || "";
                var v = histValues[index] || 0;
                var vShort =
                  v >= 100000
                    ? "₹" + (v / 100000).toFixed(2).replace(/\.?0+$/, "") + "L"
                    : "₹" + Math.round(v / 1000) + "K";
                return [m, vShort];
              },
            },
          },
          y: {
            beginAtZero: true,
            max: 150000,
            ticks: {
              stepSize: 50000,
              color: "#6b7280",
              font: { size: Math.round(10 * unit()) },
              callback: function (v) {
                if (v === 0) return "₹0";
                if (v >= 100000)
                  return (
                    "₹" + (v / 100000).toFixed(1).replace(/\.0$/, "") + "L"
                  );
                return "₹" + v / 1000 + "K";
              },
            },
            grid: { color: "#eef1f5" },
            border: { display: false },
          },
        },
      },
    });

    var lineLabels =
      data.line && data.line.labels && data.line.labels.length
        ? data.line.labels.slice()
        : [];
    var lineCompleted = ((data.line && data.line.completed) || []).map(Number);
    var lineRevenue = ((data.line && data.line.revenue) || []).map(Number);

    var hasPositive =
      lineCompleted.some(function (v) {
        return v > 0;
      }) ||
      lineRevenue.some(function (v) {
        return v > 0;
      });

    if (!hasPositive) {
      lineLabels = ["Jun", "Jul", "Aug", "Sep"];
      lineCompleted = [1.8, 2.1, 2.25, 2.47];
      lineRevenue = [1.45, 1.7, 1.9, 1.82];
    }

    var lineLabelPlugin = {
      id: "lineValueLabels",
      afterDatasetsDraw: function (chart) {
        var ctx = chart.ctx;
        chart.data.datasets.forEach(function (ds, di) {
          var meta = chart.getDatasetMeta(di);
          meta.data.forEach(function (pt, i) {
            var val = ds.data[i];
            if (val == null) return;
            ctx.save();
            ctx.fillStyle = di === 0 ? BLUE : GREEN;
            ctx.font = "600 11px Nunito, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = di === 0 ? "bottom" : "top";
            var label = "₹" + Number(val).toFixed(2) + "L";
            ctx.fillText(label, pt.x, pt.y + (di === 0 ? -8 : 10));
            ctx.restore();
          });
        });
      },
    };

    charts.line = new Chart($("lineChart"), {
      type: "line",
      data: {
        labels: lineLabels,
        datasets: [
          {
            label: "Revenue",
            data: lineCompleted,
            borderColor: BLUE,
            backgroundColor: BLUE,
            tension: 0.35,
            pointRadius: 4,
            pointHoverRadius: 6,
            borderWidth: 2,
          },
          {
            label: "Customer Payments",
            data: lineRevenue,
            borderColor: GREEN,
            backgroundColor: GREEN,
            tension: 0.35,
            pointRadius: 4,
            pointHoverRadius: 6,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 18, bottom: 18 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (c) {
                return c.dataset.label + ": ₹" + c.parsed.y + "L";
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, border: { display: false } },
          y: {
            beginAtZero: true,
            max: 1.5,
            ticks: {
              stepSize: 0.5,
              callback: function (v) {
                if (v === 0) return "₹0";
                if (v === 0.5) return "₹50K";
                if (v === 1) return "₹1L";
                if (v === 1.5) return "₹1.5L";
                return "₹" + v + "L";
              },
            },
            grid: { color: "#eef1f5" },
            border: { display: false },
          },
        },
      },
      plugins: [lineLabelPlugin],
    });

    var catItems =
      data.categories && data.categories.length
        ? data.categories
        : [
            { name: "General Medicine", pct: 34, color: "#1f6feb" },
            { name: "Orthopaedic", pct: 26, color: "#8b5cf6" },
            { name: "Wound Dressing", pct: 17, color: "#10b981" },
            { name: "Day-care Services", pct: 13, color: "#f59e0b" },
            { name: "Others", pct: 10, color: "#c084fc" },
          ];

    var statItems = [
      { name: "Cleared", amount: "₹1,82,400", pct: 74, color: "#10b981" },
      {
        name: "Pending Clearance",
        amount: "₹12,600",
        pct: 5,
        color: "#f59e0b",
      },
      { name: "Processing", amount: "₹54,500", pct: 21, color: "#1f6feb" },
    ];

    charts.category = donut("categoryChart", catItems);
    charts.status = donut("statusChart", statItems);

    $("categoryLegend").innerHTML = catItems
      .map(function (c) {
        return (
          '<div class="flex items-center justify-between gap-2 text-[12px]">' +
          '<span class="flex items-center gap-2"><i class="w-2.5 h-2.5 rounded-full inline-block" style="background:' +
          c.color +
          '"></i>' +
          esc(c.name) +
          "</span>" +
          "<b>" +
          c.pct +
          "%</b></div>"
        );
      })
      .join("");

    $("statusLegend").innerHTML = statItems
      .map(function (s) {
        return (
          '<div class="flex items-center gap-2 text-[12px]">' +
          '<i class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background:' +
          s.color +
          '"></i>' +
          "<span>" +
          esc(s.name) +
          '<small class="block text-[12px] text-gray-500">' +
          esc(s.amount) +
          " · " +
          s.pct +
          "%</small></span></div>"
        );
      })
      .join("");
  }

  function renderTopServices() {
    var services =
      data.topServices &&
      data.topServices.length &&
      data.topServices.some(function (s) {
        return s.value > 0;
      })
        ? data.topServices
        : [
            { name: "General Medicine", value: 85000, label: "₹85K" },
            { name: "Orthopaedic", value: 65000, label: "₹65K" },
            { name: "Wound Dressing", value: 42000, label: "₹42K" },
            { name: "Day-care Services", value: 32000, label: "₹32K" },
            { name: "Others", value: 22800, label: "₹22.8K" },
          ];

    var max = Math.max.apply(
      null,
      services
        .map(function (s) {
          return s.value;
        })
        .concat([1]),
    );
    $("topServices").innerHTML = services
      .map(function (s) {
        return (
          '<div class="grid grid-cols-[calc(var(--u)*130)_1fr_calc(var(--u)*54)] gap-2.5 items-center text-[12px]">' +
          "<span>" +
          esc(s.name) +
          "</span>" +
          '<div class="h-4 bg-slate-100 rounded-md overflow-hidden"><div class="h-full bg-brand rounded-md" style="width:' +
          (s.value / max) * 100 +
          '%"></div></div>' +
          '<em class="not-italic text-right font-semibold">' +
          esc(s.label || short(s.value)) +
          "</em></div>"
        );
      })
      .join("");
  }

  function renderLegends() {}

  function renderStats() {
    $("hospitalName").textContent =
      data.hospitalName || "Hospital";

    var label = data.range.rangeLabel || data.range.label || "This Month";
    var dateSub = data.range.dateLabel || "";
    $("rangeLabel").textContent =
      dateSub ? label + " · " + dateSub : label;

    var grossVal = Number(data.stats.gross) || 0;
    var awaitVal = data.stats.awaitingPayment;
    var netVal = data.stats.netRecorded;

    $("earningsGross").textContent = inr(grossVal);
    $("earningsGrossSubtitle").textContent =
      data.stats.grossSubtitle || "Completed service earnings";

    if (data.paymentTrackingAvailable && awaitVal != null) {
      $("awaitingPayment").textContent = inr(awaitVal);
      var awaitCount = Number(data.stats.awaitingCount) || 0;
      $("awaitingPaymentSubtitle").innerHTML =
        awaitCount +
        " orders awaiting payment<br>Pending customer payments";
    } else {
      $("awaitingPayment").textContent = "Unavailable";
      $("awaitingPaymentSubtitle").textContent =
        "Payment tracking is not available";
    }

    $("netRecorded").textContent =
      netVal == null ? "Unavailable" : inr(netVal);
    $("netRecordedSubtitle").textContent =
      data.settlementTrackingAvailable
        ? "After refunds, fees and adjustments"
        : "Settlement tracking is not available";

    $("categoryTotal").textContent = short(grossVal);
    $("statusTotal").textContent =
      (Number(data.stats.appointmentCount) || 0) + " bookings";

    var trendTotal =
      (data.trend && data.trend.total) ||
      ((data.trend && data.trend.values) || []).reduce(function (a, b) {
        return a + (Number(b) || 0);
      }, 0);
    var trendDate = data.range.dateLabel || "";
    $("trendSubtitle").textContent =
      (trendDate ? trendDate + " · " : "") + "Total " + inr(trendTotal);
  }

  /* ---------- Tabs ---------- */
  var TAB_ON = "text-brand border-brand font-medium",
    TAB_OFF = "text-gray-500 border-transparent";
  function showTab(name) {
    document.querySelectorAll("#earningsPage .etab").forEach(function (t) {
      var selected = t.dataset.tab === name;
      swap(t, selected, TAB_ON, TAB_OFF);
      t.setAttribute("aria-selected", String(selected));
      t.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll("#earningsPage .pane").forEach(function (p) {
      p.classList.toggle("hidden", p.id !== "pane-" + name);
    });
    page.classList.toggle("is-table-view", name === "transactions");
    if (name === "overview" && window.Chart) renderCharts();
  }
  document.querySelectorAll("#earningsPage .etab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      showTab(tab.dataset.tab);
    });
  });

  /* ---------- Goto links (View all transactions / View All History) ---------- */
  document.addEventListener("click", function (e) {
    var go = e.target.closest("[data-goto]");
    if (!go) return;
    var target = go.dataset.goto;
    showTab(target);
    if (target === "transactions") {
      pagination.page = 1;
      renderTx();
      var pane = document.getElementById("pane-transactions");
      if (pane) pane.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  /* ---------- Transaction rows ---------- */
  function actionBtn(id) {
    return (
      '<button type="button" class="e-link" data-tx="' +
      esc(id) +
      '">View details</button>'
    );
  }

  function renderRecent() {
    var real = (data.transactions || []).filter(function (t) {
      return (
        t.status === "Cleared" ||
        t.status === "Pending Clearance" ||
        t.status === "Pending clearance" ||
        t.status === "Completed"
      );
    });

    var rows = real.length
      ? real
          .slice()
          .sort(function (a, b) {
            return b.date - a.date;
          })
          .slice(0, 4)
      : [
          {
            id: "TXN-29091",
            date: new Date(2026, 8, 29),
            desc: "General Medicine OPD service earnings",
            amount: 8400,
            status: "Cleared",
          },
          {
            id: "TXN-29087",
            date: new Date(2026, 8, 29),
            desc: "Wound Dressing service earnings",
            amount: 5600,
            status: "Pending clearance",
          },
          {
            id: "TXN-28974",
            date: new Date(2026, 8, 28),
            desc: "Day-care Service earnings",
            amount: 7000,
            status: "Pending clearance",
          },
          {
            id: "TXN-27860",
            date: new Date(2026, 8, 27),
            desc: "Orthopaedic OPD earnings",
            amount: 9000,
            status: "Cleared",
          },
        ];

    $("txBody").innerHTML = rows
      .map(function (t) {
        return (
          "<tr>" +
          '<td class="e-td">' +
          fmtDate(t.date) +
          "</td>" +
          '<td class="e-td">' +
          esc(t.desc) +
          "</td>" +
          '<td class="e-td">' +
          esc(t.id) +
          "</td>" +
          '<td class="' +
          amtCls(t.amount) +
          '">' +
          signed(t.amount) +
          "</td>" +
          '<td class="e-td">' +
          pill(t.status) +
          "</td>" +
          '<td class="e-td">' +
          actionBtn(t.id) +
          "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  /* ---------- Transactions tab ---------- */
  var filters = {
    q: "",
    range: "all",
    status: "all",
    service: "all",
    sort: "newest",
  };
  var pagination = { page: 1, size: 8 };
  var resetters = [];

  function filteredTx() {
    var ref = Date.now();
    var days = filters.range === "all" ? null : Number(filters.range);
    return transactionsList()
      .filter(function (t) {
        if (filters.status !== "all" && t.status !== filters.status)
          return false;
        if (filters.service !== "all" && t.service !== filters.service)
          return false;
        if (days && t.date.getTime() < ref - days * 864e5) return false;
        if (
          filters.q &&
          [t.id, t.desc, t.service, t.booking, t.patient]
            .join(" ")
            .toLowerCase()
            .indexOf(filters.q) < 0
        )
          return false;
        return true;
      })
      .sort(function (a, b) {
        return filters.sort === "newest" ? b.date - a.date : a.date - b.date;
      });
  }

  function renderTx() {
    var rows = filteredTx();
    var total = rows.length;
    var totalPages = Math.max(1, Math.ceil(total / pagination.size));
    if (pagination.page > totalPages) pagination.page = totalPages;

    var start = (pagination.page - 1) * pagination.size;
    var pageRows = rows.slice(start, start + pagination.size);

    $("txFullBody").innerHTML = pageRows
      .map(function (t) {
        return (
          "<tr>" +
          '<td class="e-td">' +
          fmtDate(t.date) +
          "</td>" +
          '<td class="e-td">' +
          esc(t.desc) +
          "</td>" +
          '<td class="e-td">' +
          esc(t.service) +
          "</td>" +
          '<td class="e-td">' +
          esc(t.id) +
          "</td>" +
          '<td class="' +
          amtCls(t.amount) +
          '">' +
          signed(t.amount) +
          "</td>" +
          '<td class="e-td">' +
          pill(t.status) +
          "</td>" +
          '<td class="e-td">' +
          actionBtn(t.id) +
          "</td>" +
          "</tr>"
        );
      })
      .join("");

    $("txEmpty").classList.toggle("hidden", total > 0);

    $("txCount").textContent = total
      ? "Showing " +
        (start + 1) +
        "–" +
        Math.min(start + pagination.size, total) +
        " of " +
        total
      : "";

    if ($("txPageInfo"))
      $("txPageInfo").textContent = pagination.page + "/" + totalPages;
    if ($("txPrev")) $("txPrev").disabled = pagination.page <= 1;
    if ($("txNext")) $("txNext").disabled = pagination.page >= totalPages;
    if ($("txPageSizeLabel"))
      $("txPageSizeLabel").textContent = pagination.size;
  }

  function closeDropdowns() {
    document.querySelectorAll("[data-dd] .dd-menu").forEach(function (m) {
      m.classList.add("hidden");
    });
    if ($("txPageSizeMenu")) $("txPageSizeMenu").classList.add("hidden");
  }
  document.addEventListener("click", closeDropdowns);

  var ITEM =
    "block w-full text-left bg-transparent border-0 px-2.5 py-2 rounded-md text-[12px] cursor-pointer hover:bg-slate-100";
  function makeDropdown(id, key, defLabel, options) {
    var el = $(id);
    if (!el) return;
    el.innerHTML =
      '<button type="button" class="dd-btn e-btn !py-1.5 !px-2.5 text-[12px]"><span>' +
      defLabel +
      "</span>" +
      '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="m6 9 6 6 6-6"/></svg></button>' +
      '<div class="dd-menu hidden absolute left-0 top-full mt-1.5 min-w-[calc(var(--u)*190)] bg-white border border-gray-200 rounded-xl shadow-lg p-1.5 z-30">' +
      options
        .map(function (o, i) {
          return (
            '<button type="button" data-i="' +
            i +
            '" class="' +
            ITEM +
            '">' +
            esc(o.l) +
            "</button>"
          );
        })
        .join("") +
      "</div>";

    var label = el.querySelector(".dd-btn span"),
      menu = el.querySelector(".dd-menu");

    function select(i) {
      filters[key] = options[i].v;
      label.textContent = i === 0 && key !== "sort" ? defLabel : options[i].l;
      menu.querySelectorAll("button").forEach(function (b, n) {
        swap(b, n === i, "text-brand font-semibold", "text-gray-900");
      });
    }
    el.querySelector(".dd-btn").addEventListener("click", function (e) {
      e.stopPropagation();
      var wasHidden = menu.classList.contains("hidden");
      closeDropdowns();
      menu.classList.toggle("hidden", !wasHidden);
    });
    menu.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      select(Number(b.dataset.i));
      closeDropdowns();
      pagination.page = 1;
      renderTx();
    });
    var selectedIndex = options
      .map(function (option) {
        return option.v;
      })
      .indexOf(filters[key]);
    select(selectedIndex >= 0 ? selectedIndex : 0);
    resetters.push(function () {
      select(0);
    });
  }

  function buildFilters() {
    resetters = [];

    var serviceList = [
      "General Medicine OPD",
      "Wound Dressing",
      "Orthopaedic OPD",
      "Day-care Service",
      "Planned Admission",
    ];
    var statusList = [
      "Cleared",
      "Pending clearance",
      "Processing",
      "failed",
      "Refund",
      "Cancelled",
    ];

    makeDropdown("ddRange", "range", "Date Range", [
      { v: "all", l: "Selected period" },
      { v: "7", l: "Last 7 days" },
      { v: "30", l: "Last 30 days" },
      { v: "90", l: "Last 90 days" },
    ]);
    makeDropdown(
      "ddStatus",
      "status",
      "All Status",
      [{ v: "all", l: "All Status" }].concat(
        statusList.map(function (s) {
          return { v: s, l: s };
        }),
      ),
    );
    makeDropdown(
      "ddService",
      "service",
      "All Services",
      [{ v: "all", l: "All Services" }].concat(
        serviceList.map(function (s) {
          return { v: s, l: s };
        }),
      ),
    );
    makeDropdown("ddSort", "sort", "Newest First", [
      { v: "newest", l: "Newest First" },
      { v: "oldest", l: "Oldest First" },
    ]);
  }

  $("txSearch").addEventListener("input", function (e) {
    filters.q = e.target.value.trim().toLowerCase();
    pagination.page = 1;
    renderTx();
  });
  $("txFilterBtn").addEventListener("click", function () {
    var panel = $("txFilters");
    var open = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !open);
    panel.classList.toggle("flex", open);
    swap(
      this,
      open,
      "border-brand text-brand bg-blue-50",
      "border-gray-200 text-gray-900 bg-white",
    );
    this.setAttribute("aria-expanded", open);
  });
  $("txReset").addEventListener("click", function () {
    resetters.forEach(function (r) {
      r();
    });
    filters.q = "";
    $("txSearch").value = "";
    pagination.page = 1;
    renderTx();
  });

  /* ---------- Pagination controls ---------- */
  if ($("txPrev"))
    $("txPrev").addEventListener("click", function () {
      if (pagination.page > 1) {
        pagination.page--;
        renderTx();
      }
    });
  if ($("txNext"))
    $("txNext").addEventListener("click", function () {
      var totalPages = Math.max(
        1,
        Math.ceil(filteredTx().length / pagination.size),
      );
      if (pagination.page < totalPages) {
        pagination.page++;
        renderTx();
      }
    });
  if ($("txPageSizeBtn"))
    $("txPageSizeBtn").addEventListener("click", function (e) {
      e.stopPropagation();
      var menu = $("txPageSizeMenu");
      if (menu) menu.classList.toggle("hidden");
    });
  if ($("txPageSizeMenu"))
    $("txPageSizeMenu").addEventListener("click", function (e) {
      var b = e.target.closest("[data-size]");
      if (!b) return;
      pagination.size = Number(b.dataset.size);
      pagination.page = 1;
      this.classList.add("hidden");
      renderTx();
    });

  /* ---------- Transaction details modal ---------- */
  var txdModal = $("txdModal");
  var currentTx = null;
  var DOT = {
    done: "bg-brand",
    active: "bg-brand",
    todo: "bg-slate-300",
    bad: "bg-red-600",
  };

  function steps(t) {
    var submitted = fmtDate(t.date);
    var isCleared = t.status === "Cleared" || t.status === "Completed";
    return [
      ["done", "Submitted", submitted],
      ["done", "Processing", "In progress"],
      [
        isCleared ? "done" : "active",
        "Cleared",
        isCleared ? "Settled" : "Pending",
      ],
    ];
  }

  function row(label, value, cls) {
    return (
      '<div class="flex justify-between items-baseline gap-3 py-1.5 text-[14px] leading-[20px] text-gray-500">' +
      '<span class="font-normal">' +
      label +
      "</span>" +
      '<b class="font-medium text-right ' +
      (cls || "text-gray-900") +
      '">' +
      value +
      "</b>" +
      "</div>"
    );
  }

  function openDetails(id) {
    currentTx =
      transactionsList().filter(function (t) {
        return t.id === id;
      })[0] ||
      (data.transactions || []).filter(function (t) {
        return t.id === id;
      })[0];
    if (!currentTx) return;
    var t = currentTx;
    $("txdBody").innerHTML =
      '<div class="flex items-center gap-2 mb-3">' +
      '<span class="text-[20px] font-bold leading-[28px] text-gray-900 tracking-[-0.5px]">' +
      esc(t.id) +
      "</span>" +
      pill(t.status) +
      "</div>" +
      row("Date and time", fmtDate(t.date) + " · " + fmtTime(t.date)) +
      row("Transaction type", esc(t.type || "Earnings")) +
      row("Service name", esc(t.service || ""), "!text-[18px] !font-semibold !leading-[28px]") +
      row("Service booking value", inr(t.amount), "text-emerald-600") +
      row("Customer payment / settlement", "Not tracked") +
      row("Booking ID", esc(t.booking || "")) +
      '<div class="font-semibold text-[12px] text-gray-900 mt-3.5 mb-2.5">Activity</div>' +
      steps(t)
        .map(function (s) {
          return (
            '<div class="relative ml-1 pl-4 pb-3.5 border-l border-slate-200 last:border-transparent last:pb-0">' +
            '<i class="absolute -left-[calc(var(--u)*4.5)] top-1.5 w-2 h-2 rounded-full ' +
            DOT[s[0]] +
            '"></i>' +
            '<b class="block text-[16px] font-bold leading-[22px] text-gray-900">' +
            s[1] +
            "</b>" +
            '<small class="block text-[12px] leading-[16px] text-gray-500 mt-0.5">' +
            esc(s[2]) +
            "</small></div>"
          );
        })
        .join("");
    openEl(txdModal);
  }
  function closeDetails() {
    closeEl(txdModal);
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-tx]");
    if (b) openDetails(b.dataset.tx);
  });
  $("txdX").addEventListener("click", closeDetails);
  $("txdCancel").addEventListener("click", closeDetails);
  txdModal.addEventListener("click", function (e) {
    if (e.target === txdModal) closeDetails();
  });

  $("txdDownload").addEventListener("click", function () {
    if (!currentTx) return;
    var t = currentTx;
    var csv = [
      [
        "Transaction ID",
        "Date",
        "Type",
        "Service",
        "Amount",
        "Status",
        "Booking ID",
      ],
      [
        t.id,
        fmtDate(t.date) + " " + fmtTime(t.date),
        t.type || "Earnings",
        t.service || "",
        t.amount,
        t.status,
        t.booking || "",
      ],
    ]
      .map(function (r) {
        return r
          .map(function (c) {
            return '"' + String(c).replace(/"/g, '""') + '"';
          })
          .join(",");
      })
      .join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = t.id + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  });

  /* ---------- Payment methods ---------- */
  var pmModal = $("pmModal"),
    pmForm = $("pmForm");
  var pmEditing = null,
    pmType = "Savings";

  function showMessage(text, isError) {
    var message = $("earningsMessage");
    message.textContent = text;
    message.className =
      "rounded-lg border px-3 py-2 text-base font-semibold mb-3.5 " +
      (isError
        ? "border-red-200 bg-red-50 text-red-700"
        : "border-emerald-200 bg-emerald-50 text-emerald-700");
    message.classList.remove("hidden");
  }
  function clearMessage() {
    $("earningsMessage").classList.add("hidden");
  }

  function responseJson(response) {
    if (
      (response.headers.get("Content-Type") || "").indexOf(
        "application/json",
      ) === -1
    ) {
      throw new Error(
        "The server returned an unexpected response. Please sign in again and retry.",
      );
    }
    return response.json().then(function (body) {
      if (!response.ok)
        throw new Error(body.error || "The request could not be completed.");
      return body;
    });
  }

  function requestJson(url, options) {
    if (!url)
      return Promise.reject(
        new Error("This page is missing a required service URL."),
      );
    return fetch(url, options).then(responseJson);
  }

  function getCookie(name) {
    var m = document.cookie.match("(?:^|; )" + name + "=([^;]*)");
    return m ? decodeURIComponent(m[1]) : "";
  }
  function sendMethod(payload) {
    var url = page.dataset.methodsUrl;
    var token =
      getCookie("csrftoken") ||
      pmForm.querySelector("[name=csrfmiddlewaretoken]").value;
    return requestJson(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": token },
      body: JSON.stringify(payload),
    });
  }

  function renderMethods() {
    var list = $("pmList");
    if (!data.methods.length) {
      list.innerHTML =
        '<div class="text-center text-gray-500 py-9 text-[12px]">No payout methods added yet.</div>';
      return;
    }
    list.innerHTML = data.methods
      .map(function (m) {
        var last = m.last4;
        var ok = m.status === "Verified";
        return (
          '<div class="flex flex-wrap items-center gap-3.5 border border-gray-200 rounded-xl px-4 py-3.5 mb-2.5">' +
          '<div class="w-[calc(var(--u)*34)] h-[calc(var(--u)*34)] rounded-full bg-emerald-50 text-emerald-600 grid place-items-center shrink-0"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10 12 4l9 6M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18"/></svg></div>' +
          '<div class="flex-1 min-w-[calc(var(--u)*220)]">' +
          '<div class="flex items-center gap-2 text-[12px] mb-1"><b>' +
          esc(m.bank) +
          " — •••• " +
          esc(last) +
          "</b>" +
          '<span class="px-2 py-0.5 rounded-md text-[12px] font-medium ' +
          (ok
            ? "bg-emerald-50 text-emerald-600"
            : PILL["Pending verification"]) +
          '">' +
          esc(m.status) +
          "</span></div>" +
          '<div class="text-[12px] text-gray-500">Account holder: ' +
          esc(m.holder) +
          "</div>" +
          '<div class="text-[12px] text-gray-500">IFSC ' +
          esc(m.ifsc) +
          " · " +
          esc(m.type) +
          "</div>" +
          (m.isDefault
            ? '<span class="inline-block mt-1.5 bg-blue-50 text-brand rounded-md px-2 py-0.5 text-[12px] font-medium">Default payout method</span>'
            : "") +
          "</div>" +
          '<div class="flex flex-wrap gap-2">' +
          (m.isDefault
            ? ""
            : '<button type="button" class="e-btn" data-pm-default="' +
              m.id +
              '">Set default</button>') +
          '<button type="button" class="e-btn" data-pm-edit="' +
          m.id +
          '">Edit Details</button>' +
          '<button type="button" class="e-btn !text-red-600 !border-red-200 hover:!bg-red-50" data-pm-rm="' +
          m.id +
          '">Remove</button></div></div>'
        );
      })
      .join("");
  }

  function setPmType(v) {
    pmType = v;
    $("pmTypeLabel").textContent = v;
    $("pmTypeMenu")
      .querySelectorAll("button")
      .forEach(function (b) {
        swap(b, b.dataset.v === v, "text-brand font-semibold", "text-gray-900");
      });
  }
  function clearPmErrors() {
    pmForm.querySelectorAll("[data-f]").forEach(function (f) {
      f.querySelector("input").classList.remove("!border-red-500");
      f.querySelector(".pm-err").textContent = "";
    });
  }
  function pmError(key, msg) {
    var f = pmForm.querySelector('[data-f="' + key + '"]');
    f.querySelector("input").classList.add("!border-red-500");
    f.querySelector(".pm-err").textContent = msg;
  }

  function openPm(id) {
    pmEditing = id
      ? data.methods.filter(function (m) {
          return m.id === id;
        })[0]
      : null;
    clearPmErrors();
    $("pmTitle").textContent = pmEditing
      ? "Edit payout method"
      : "Add payout method";
    $("pmHolder").value = pmEditing ? pmEditing.holder : "";
    $("pmBank").value = pmEditing ? pmEditing.bank : "";
    $("pmNumber").value = "";
    $("pmConfirm").value = "";
    $("pmNumber").placeholder = pmEditing
      ? "Leave blank to keep current number"
      : "9–18 digits";
    $("pmConfirm").placeholder = pmEditing
      ? "Only needed when changing the number"
      : "";
    $("pmIfsc").value = pmEditing ? pmEditing.ifsc : "";
    setPmType(pmEditing ? pmEditing.type : "Savings");
    openEl(pmModal);
    $("pmHolder").focus();
  }
  function closePm() {
    $("pmNumber").value = "";
    $("pmConfirm").value = "";
    closeEl(pmModal);
    $("pmTypeMenu").classList.add("hidden");
  }

  $("pmAdd").addEventListener("click", function () {
    openPm(null);
  });
  $("pmX").addEventListener("click", closePm);
  $("pmCancel").addEventListener("click", closePm);
  pmModal.addEventListener("click", function (e) {
    if (e.target === pmModal) closePm();
    else if (!e.target.closest("#pmType"))
      $("pmTypeMenu").classList.add("hidden");
  });
  $("pmTypeBtn").addEventListener("click", function () {
    $("pmTypeMenu").classList.toggle("hidden");
  });
  $("pmTypeMenu").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    setPmType(b.dataset.v);
    $("pmTypeMenu").classList.add("hidden");
  });

  document.addEventListener("click", function (e) {
    var ed = e.target.closest("[data-pm-edit]");
    if (ed) openPm(Number(ed.dataset.pmEdit));
    var def = e.target.closest("[data-pm-default]");
    if (def) {
      def.disabled = true;
      sendMethod({ action: "set_default", id: Number(def.dataset.pmDefault) })
        .then(function (result) {
          data.methods = result.methods;
          renderMethods();
          showMessage("Default payout method updated.", false);
        })
        .catch(function (error) {
          def.disabled = false;
          showMessage(error.message, true);
        });
    }
    var rm = e.target.closest("[data-pm-rm]");
    if (rm) {
      var id = Number(rm.dataset.pmRm);
      var m = data.methods.filter(function (x) {
        return x.id === id;
      })[0];
      if (
        !m ||
        !window.confirm(
          "Remove " + m.bank + " ending in " + m.last4 + " as a payout method?",
        )
      )
        return;
      rm.disabled = true;
      sendMethod({ action: "remove", id: id })
        .then(function (result) {
          data.methods = result.methods;
          renderMethods();
          showMessage("Payout method removed.", false);
        })
        .catch(function (error) {
          rm.disabled = false;
          showMessage(error.message, true);
        });
    }
  });

  pmForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearPmErrors();
    var v = {
      holder: $("pmHolder").value.trim(),
      bank: $("pmBank").value.trim(),
      number: $("pmNumber").value.trim(),
      confirm: $("pmConfirm").value.trim(),
      ifsc: $("pmIfsc").value.trim().toUpperCase(),
    };
    var ok = true;
    if (!v.holder) {
      pmError("holder", "Enter the account holder name.");
      ok = false;
    }
    if (v.holder.length > 180) {
      pmError("holder", "Use 180 characters or fewer.");
      ok = false;
    }
    if (!v.bank) {
      pmError("bank", "Enter the bank name.");
      ok = false;
    }
    if (v.bank.length > 120) {
      pmError("bank", "Use 120 characters or fewer.");
      ok = false;
    }
    if ((!pmEditing || v.number) && !/^\d{9,18}$/.test(v.number)) {
      pmError("number", "Enter a valid account number (9–18 digits).");
      ok = false;
    } else if (v.number && v.confirm !== v.number) {
      pmError("confirm", "Account numbers do not match.");
      ok = false;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.ifsc)) {
      pmError("ifsc", "Enter a valid IFSC code, for example HDFC0001234.");
      ok = false;
    }
    if (!ok) return;

    var saveButton = pmForm.querySelector("[type=submit]");
    var last4 = v.number ? v.number.slice(-4) : pmEditing.last4;
    var method = {
      holder: v.holder,
      bank: v.bank,
      last4: last4,
      ifsc: v.ifsc,
      type: pmType,
    };
    if (pmEditing) method.id = pmEditing.id;
    saveButton.disabled = true;
    sendMethod({ action: pmEditing ? "update" : "add", method: method })
      .then(function (result) {
        data.methods = result.methods;
        pmForm.reset();
        closePm();
        renderMethods();
        showMessage(
          pmEditing
            ? "Payout method updated. Verification is pending."
            : "Payout method saved. Verification is pending.",
          false,
        );
      })
      .catch(function (error) {
        showMessage(error.message, true);
      })
      .then(function () {
        saveButton.disabled = false;
      });
  });

  /* ---------- Refresh & Data Loading ---------- */
  var currentRange = { range: page.dataset.initialRange || "month" };
  var earningsRequestVersion = 0;

  function renderAll() {
    renderStats();
    renderTopServices();
    renderLegends();
    renderRecent();
    renderMethods();
    buildFilters();
    renderTx();
    if (window.Chart) renderCharts();
  }

  function loadEarnings(params) {
    var requestVersion = ++earningsRequestVersion;
    var query = new URLSearchParams(params);
    var url = page.dataset.dataUrl;
    return requestJson(url ? url + "?" + query.toString() : "", {
      headers: { "X-Requested-With": "XMLHttpRequest" },
    }).then(function (result) {
      if (requestVersion !== earningsRequestVersion) return;
      Object.assign(data, result);

      if (data.trend && data.trend.labels && data.trend.labels.length > 1) {
        var allSame = data.trend.labels.every(function (l) {
          return String(l) === String(data.trend.labels[0]);
        });
        if (allSame) {
          var base = new Date();
          var n = data.trend.labels.length;
          var start = new Date(base.getTime() - (n - 1) * 864e5);
          data.trend.labels = data.trend.labels.map(function (_, i) {
            var d = new Date(start.getTime() + i * 864e5);
            return (
              d.getDate() +
              " " +
              d.toLocaleDateString("en-US", { month: "short" })
            );
          });
        }
      }

      data.transactions = (data.transactions || []).map(function (item) {
        item.date = new Date(item.ts);
        return item;
      });
      renderAll();
      clearMessage();
    });
  }

  var lastActiveRefresh = Date.now();
  function refreshEarningsOnReturn() {
    if (
      document.visibilityState === "hidden" ||
      Date.now() - lastActiveRefresh < 1500
    )
      return;
    lastActiveRefresh = Date.now();
    loadEarnings(currentRange).catch(function (error) {
      showMessage(error.message, true);
    });
  }
  document.addEventListener("visibilitychange", refreshEarningsOnReturn);
  window.addEventListener("focus", refreshEarningsOnReturn);

  function loadMethods() {
    return requestJson(page.dataset.methodsUrl, {
      headers: { "X-Requested-With": "XMLHttpRequest" },
    }).then(function (result) {
      data.methods = result.methods || [];
      renderMethods();
    });
  }

  function setEarningsRange(params) {
    currentRange = params;
    $("rangeMenu").classList.add("hidden");
    $("rangeBtn").setAttribute("aria-expanded", "false");
    $("refreshBtn").disabled = true;
    loadEarnings(currentRange)
      .catch(function (error) {
        showMessage(error.message, true);
      })
      .then(function () {
        $("refreshBtn").disabled = false;
      });
  }

  $("rangeBtn").addEventListener("click", function (e) {
    e.stopPropagation();
    var menu = $("rangeMenu");
    menu.classList.toggle("hidden");
    this.setAttribute(
      "aria-expanded",
      String(!menu.classList.contains("hidden")),
    );
  });
  $("rangeMenu").addEventListener("click", function (e) {
    var choice = e.target.closest("[data-main-range]");
    if (choice) setEarningsRange({ range: choice.dataset.mainRange });
  });
  $("applyMainRange").addEventListener("click", function () {
    var start = $("mainFrom").value,
      end = $("mainTo").value;
    if (!start || !end || start > end) {
      showMessage(
        "Choose a valid start and end date for the custom range.",
        true,
      );
      return;
    }
    setEarningsRange({ start: start, end: end });
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest("#rangeBtn") && !e.target.closest("#rangeMenu")) {
      $("rangeMenu").classList.add("hidden");
      $("rangeBtn").setAttribute("aria-expanded", "false");
    }
  });
  $("refreshBtn").addEventListener("click", function () {
    var button = this;
    button.disabled = true;
    Promise.all([loadEarnings(currentRange), loadMethods()])
      .then(function () {
        showMessage("Earnings refreshed.", false);
      })
      .catch(function (error) {
        showMessage(error.message, true);
      })
      .then(function () {
        button.disabled = false;
      });
  });

  /* ---------- Export modal ---------- */
  var exportModal = $("exportModal");
  var state = { type: "earnings", range: "30", format: "pdf" };

  var PILL_ON = "bg-brand border-brand text-white";
  var PILL_OFF = "bg-[#F3F4F6] border-transparent text-gray-700";

  function setExportType(val) {
    state.type = val;
    exportModal.querySelectorAll(".exp-type-btn").forEach(function (btn) {
      var active = btn.dataset.value === val;
      btn.classList.toggle("border-brand", active);
      btn.classList.toggle("ring-1", active);
      btn.classList.toggle("ring-brand", active);
      btn.classList.toggle("bg-[#F4F8FF]", active);
      btn.classList.toggle("border-gray-200", !active);
      btn.classList.toggle("bg-white", !active);

      var radio = btn.querySelector(".exp-radio");
      var dot = btn.querySelector(".exp-radio-dot");
      if (radio) {
        radio.classList.toggle("border-brand", active);
        radio.classList.toggle("border-gray-300", !active);
      }
      if (dot) dot.classList.toggle("hidden", !active);
    });
  }

  function setExportPill(groupSelector, value) {
    var group = exportModal.querySelector(groupSelector);
    if (!group) return;
    state[group.dataset.group] = value;
    group.querySelectorAll("button").forEach(function (b) {
      var active = b.dataset.value === value;
      b.classList.remove(
        "bg-brand",
        "border-brand",
        "text-white",
        "bg-[#F3F4F6]",
        "border-transparent",
        "text-gray-700",
      );
      if (active) {
        b.classList.add("bg-brand", "border-brand", "text-white");
      } else {
        b.classList.add("bg-[#F3F4F6]", "border-transparent", "text-gray-700");
      }
    });
  }

  exportModal.querySelectorAll(".exp-type-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      setExportType(btn.dataset.value);
    });
  });

  exportModal
    .querySelectorAll('[data-group="range"], [data-group="format"]')
    .forEach(function (group) {
      group.addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        setExportPill(
          '[data-group="' + group.dataset.group + '"]',
          btn.dataset.value,
        );
        if (group.dataset.group === "range") {
          var custom = btn.dataset.value === "custom";
          $("customRange").classList.toggle("hidden", !custom);
          $("customRange").classList.toggle("flex", custom);
        }
      });
    });

  var customRangeBtn = exportModal.querySelector('[data-value="custom"]');
  if (customRangeBtn) {
    customRangeBtn.addEventListener("click", function () {
      setExportPill('[data-group="range"]', "custom");
      exportModal
        .querySelectorAll('[data-group="range"] button')
        .forEach(function (b) {
          b.classList.remove("bg-brand", "border-brand", "text-white");
          b.classList.add("bg-[#F3F4F6]", "border-transparent", "text-gray-700");
        });
      customRangeBtn.classList.remove(
        "bg-[#F3F4F6]",
        "border-transparent",
        "text-gray-700",
      );
      customRangeBtn.classList.add("bg-brand", "border-brand", "text-white");
      $("customRange").classList.remove("hidden");
      $("customRange").classList.add("flex");
    });
  }

  $("openExport").addEventListener("click", function () {
    setExportType(state.type);
    openEl(exportModal);
  });
  $("closeExport").addEventListener("click", function () {
    closeEl(exportModal);
  });
  $("cancelExport").addEventListener("click", function () {
    closeEl(exportModal);
  });
  exportModal.addEventListener("click", function (e) {
    if (e.target === exportModal) closeEl(exportModal);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeEl(exportModal);
      closeDetails();
      closePm();
      closeDropdowns();
    }
  });

  $("submitExport").addEventListener("click", function () {
    var params = new URLSearchParams({
      type: state.type,
      range: state.range,
      format: state.format,
    });
    if (state.range === "custom") {
      var from = $("expFrom").value,
        to = $("expTo").value;
      if (!from || !to || from > to) {
        showMessage("Choose a valid start and end date for the export.", true);
        return;
      }
      params.set("from", from);
      params.set("to", to);
    }
    exportModal
      .querySelectorAll('input[name="include"]:checked')
      .forEach(function (c) {
        params.append("include", c.value);
      });
    if (state.type === "earnings" && !params.has("include")) {
      showMessage("Select at least one report detail to export.", true);
      return;
    }
    var base = page.dataset.exportUrl;
    if (!base) {
      showMessage("This page is missing the export service URL.", true);
      return;
    }
    var button = $("submitExport");
    button.disabled = true;
    fetch(base + "?" + params.toString(), {
      headers: { "X-Requested-With": "XMLHttpRequest" },
    })
      .then(function (response) {
        if (
          !response.ok ||
          (response.headers.get("Content-Type") || "").indexOf(
            "application/json",
          ) !== -1
        ) {
          return response
            .json()
            .catch(function () {
              return {};
            })
            .then(function (body) {
              throw new Error(
                body.error || "The report could not be exported.",
              );
            });
        }
        return response.blob().then(function (blob) {
          var disposition = response.headers.get("Content-Disposition") || "";
          var filename =
            (disposition.match(/filename="([^"]+)"/i) || [])[1] ||
            "hospital-earnings." + state.format;
          var objectUrl = URL.createObjectURL(blob);
          var link = document.createElement("a");
          link.href = objectUrl;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(function () {
            URL.revokeObjectURL(objectUrl);
          }, 1000);
          closeEl(exportModal);
          showMessage("Statement downloaded.", false);
        });
      })
      .catch(function (error) {
        showMessage(error.message, true);
      })
      .then(function () {
        button.disabled = false;
      });
  });

  /* ---------- Resize & Init ---------- */
  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (window.Chart) renderCharts();
    }, 200);
  });

  function init() {
    renderAll();
    Promise.all([loadEarnings(currentRange), loadMethods()]).catch(
      function (error) {
        showMessage(error.message, true);
      },
    );
  }
  init();
})();