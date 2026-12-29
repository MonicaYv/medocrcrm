(function () {
  "use strict";

  const categories = [
    { name: "Pathology", amount: 164100, color: "#1683ff" },
    { name: "Radiology", amount: 119500, color: "#b9eee2" },
    { name: "Health Packages", amount: 96200, color: "#ffe9c7" },
    { name: "Cardiology", amount: 58300, color: "#ddd5f7" },
    { name: "Other", amount: 44500, color: "#dfe3e8" },
  ];
  const revenueTotal = categories.reduce((total, category) => total + category.amount, 0);
  const chartSeries = {
    daily: {
      labels: ["1", "5", "10", "15", "20", "25", "30"],
      current: [3, 7, 5, 9, 8, 11, 14],
      previous: [13, 16, 13, 18, 16, 15, 20],
    },
    weekly: {
      labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
      current: [32, 46, 39, 58],
      previous: [71, 84, 76, 96],
    },
    monthly: {
      labels: ["Apr", "May", "Jun", "Jul", "Aug", "Sep"],
      current: [118, 142, 131, 167, 154, 192],
      previous: [214, 238, 221, 261, 249, 283],
    },
  };
  const orderTrendSeries = {
    daily: {
      labels: ["1", "5", "10", "15", "20", "25", "30"],
      current: [5, 8, 5, 10, 9, 8, 12],
      previous: [12, 15, 13, 17, 15, 18, 20],
    },
    weekly: {
      labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
      current: [38, 52, 45, 70],
      previous: [85, 104, 96, 122],
    },
    monthly: {
      labels: ["Apr", "May", "Jun", "Jul", "Aug", "Sep"],
      current: [340, 390, 365, 445, 420, 520],
      previous: [620, 680, 650, 735, 700, 790],
    },
  };
  const bidTrendSeries = {
    daily: {
      labels: ["1", "5", "10", "15", "20", "25", "30"],
      current: [4, 6, 4, 8, 7, 9, 11],
      previous: [11, 14, 12, 16, 14, 15, 18],
    },
    weekly: {
      labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
      current: [32, 46, 39, 58],
      previous: [71, 84, 76, 96],
    },
    monthly: {
      labels: ["Apr", "May", "Jun", "Jul", "Aug", "Sep"],
      current: [118, 142, 131, 167, 154, 192],
      previous: [214, 238, 221, 261, 249, 283],
    },
  };
  const bidCategories = [
    { name: "Hematology", percent: 32, color: "#1683ff" },
    { name: "Diabetes", percent: 28, color: "#b9eee2" },
    { name: "Thyroid", percent: 24, color: "#ffe9c7" },
    { name: "Biochemistry", percent: 16, color: "#dfe3e8" },
  ];
  const orderCategories = [
    { name: "Hematology", amount: 460, color: "#1683ff" },
    { name: "Biochemistry", amount: 370, color: "#b9eee2" },
    { name: "Endocrinology", amount: 290, color: "#ffe9c7" },
    { name: "Microbiology", amount: 205, color: "#ddd5f7" },
    { name: "Immunology", amount: 135, color: "#dfe3e8" },
  ];
  const orderStatuses = [
    { name: "Scheduled", percent: 25, color: "#1683ff" },
    { name: "Sample Collected", percent: 30, color: "#b9eee2" },
    { name: "Processing", percent: 20, color: "#ffe9c7" },
    { name: "Completed", percent: 20, color: "#ddd5f7" },
    { name: "Cancelled", percent: 5, color: "#dfe3e8" },
  ];
  const datePresets = {
    today: "Today",
    week: "Last 7 days",
    month: "Last 30 days",
  };
  let activePeriod = "daily";
  let trendChart;
  let categoryChart;
  let paymentMethodChart;
  let revenueComparisonChart;
  let orderTrendChart;
  let orderCategoryChart;
  let orderStatusChart;
  let mostRequestedTestChart;
  let orderViewInitialized = false;
  let bidTrendChart;
  let bidAcceptanceChart;
  let bidCategoryChart;
  let bidConversionChart;
  let bidsViewInitialized = false;
  let activeOrderTrendPeriod = "daily";
  let activeBidTrendPeriod = "daily";
  let startDate = "2026-08-31";
  let endDate = "2026-09-29";

  function formatCurrency(amount) {
    return `₹${Number(amount).toLocaleString("en-IN")}`;
  }

  function formatDate(date) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  }

  function parseDate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function previousRangeFor(start, end) {
    const days = Math.max(1, Math.round((end - start) / 86400000) + 1);
    const previousEnd = new Date(start);
    previousEnd.setDate(previousEnd.getDate() - 1);
    const previousStart = new Date(previousEnd);
    previousStart.setDate(previousStart.getDate() - days + 1);
    return `${formatDate(previousStart)} - ${formatDate(previousEnd)}`;
  }

  function updateDateLabels(label) {
    const start = parseDate(startDate);
    const end = parseDate(endDate);
    const dateRange = `${formatDate(start)} - ${formatDate(end)}`;
    document.getElementById("labReportDateLabel").textContent = label;
    document.getElementById("labReportDateRangeLabel").textContent = dateRange;
    document.getElementById("labPreviousRange").textContent = previousRangeFor(start, end);
    document.querySelectorAll(".lab-prev-range").forEach((element) => {
      element.textContent = previousRangeFor(start, end);
    });
  }

  function renderOrderTrend(period) {
    activeOrderTrendPeriod = period;
    const series = orderTrendSeries[period];
    if (!orderTrendChart) {
      orderTrendChart = new Chart(document.getElementById("labOrderTrendChart"), {
        type: "line",
        data: {
          labels: series.labels,
          datasets: [
            {
              label: "Current Period",
              data: series.current,
              borderColor: "#1683ff",
              backgroundColor: "transparent",
              pointBackgroundColor: "#1683ff",
              pointRadius: 2,
              borderWidth: 1.7,
              tension: 0.12,
            },
            {
              label: "Previous Period",
              data: series.previous,
              borderColor: "#586579",
              backgroundColor: "transparent",
              pointBackgroundColor: "#586579",
              pointRadius: 1.5,
              borderWidth: 1.5,
              tension: 0.12,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { display: false },
              border: { color: "#9aa5b3" },
              ticks: { color: "#697386", font: { size: 12 }, maxRotation: 0 },
            },
            y: {
              beginAtZero: true,
              max: period === "daily" ? 30 : period === "weekly" ? 150 : 900,
              grid: { color: "#e9eef4" },
              border: { display: false },
              ticks: {
                stepSize: period === "daily" ? 7.5 : period === "weekly" ? 50 : 300,
                color: "#697386",
                font: { size: 12 },
              },
            },
          },
        },
      });
    } else {
      orderTrendChart.data.labels = series.labels;
      orderTrendChart.data.datasets[0].data = series.current;
      orderTrendChart.data.datasets[1].data = series.previous;
      orderTrendChart.options.scales.y.max = period === "daily" ? 30 : period === "weekly" ? 150 : 900;
      orderTrendChart.options.scales.y.ticks.stepSize = period === "daily" ? 7.5 : period === "weekly" ? 50 : 300;
      orderTrendChart.update();
    }

    document.querySelectorAll(".lab-order-trend-period").forEach((button) => {
      const selected = button.dataset.period === period;
      button.classList.toggle("border-[#1683ff]", selected);
      button.classList.toggle("text-[#1683ff]", selected);
      button.classList.toggle("font-semibold", selected);
      button.classList.toggle("border-transparent", !selected);
      button.classList.toggle("text-[#53627a]", !selected);
    });
  }

  function renderOrderLegend(elementId, rows, showPercent) {
    document.getElementById(elementId).innerHTML = rows.map((row) => `
      <div class="flex items-center justify-between gap-2 text-[12px]">
        <span class="flex min-w-0 items-center gap-1.5 text-[#697386]">
          <i class="h-2.5 w-2.5 shrink-0 rounded-full" style="background:${row.color}"></i>
          <span class="truncate">${row.name}</span>
        </span>
        <span class="whitespace-nowrap text-[12px] text-[#172033]">${showPercent ? `${row.percent}%` : row.amount}</span>
      </div>`).join("");
  }

  function renderOrderView() {
    if (!orderViewInitialized) {
      orderTrendChart = null;
      renderOrderTrend(activeOrderTrendPeriod);

      renderOrderLegend("labOrderCategoryLegend", orderCategories, false);
      orderCategoryChart = new Chart(document.getElementById("labOrderCategoryChart"), {
        type: "doughnut",
        data: {
          labels: orderCategories.map((item) => item.name),
          datasets: [{
            data: orderCategories.map((item) => item.amount),
            backgroundColor: orderCategories.map((item) => item.color),
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "68%",
          plugins: { legend: { display: false } },
        },
        plugins: [{
          id: "labOrderCategoryCenterLabel",
          afterDraw(chart) {
            const { ctx, chartArea } = chart;
            if (!chartArea) return;
            const centerX = (chartArea.left + chartArea.right) / 2;
            const centerY = (chartArea.top + chartArea.bottom) / 2;
            ctx.save();
            ctx.textAlign = "center";
            ctx.fillStyle = "#263246";
            ctx.font = "12px Nunito";
            ctx.fillText("1,460", centerX, centerY - 2);
            ctx.fillStyle = "#697386";
            ctx.font = "12px Nunito";
            ctx.fillText("Total", centerX, centerY + 16);
            ctx.restore();
          },
        }],
      });

      renderOrderLegend("labOrderStatusLegend", orderStatuses, true);
      orderStatusChart = new Chart(document.getElementById("labOrderStatusChart"), {
        type: "doughnut",
        data: {
          labels: orderStatuses.map((item) => item.name),
          datasets: [{
            data: orderStatuses.map((item) => item.percent),
            backgroundColor: orderStatuses.map((item) => item.color),
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "68%",
          plugins: { legend: { display: false } },
        },
      });

      const testLabels = ["CBC", "HbA1c", ["Thyroid", "Profile"], ["Lipid", "Profile"], ["Liver", "Function"]];
      const testValues = [520, 430, 345, 260, 76];
      mostRequestedTestChart = new Chart(document.getElementById("labMostRequestedTestChart"), {
        type: "bar",
        data: {
          labels: testLabels,
          datasets: [{
            data: testValues,
            backgroundColor: "#1683ff",
            borderRadius: 5,
            barThickness: 24,
          }],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: 28 } },
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
          scales: {
            x: {
              beginAtZero: true,
              max: 600,
              grid: { display: false },
              border: { color: "#9aa5b3" },
              ticks: { stepSize: 100, color: "#697386", font: { size: 12 } },
            },
            y: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: "#697386", font: { size: 12 } },
            },
          },
        },
        plugins: [{
          id: "mostRequestedTestValues",
          afterDatasetsDraw(chart) {
            const { ctx } = chart;
            const meta = chart.getDatasetMeta(0);
            ctx.save();
            ctx.fillStyle = "#53627a";
            ctx.font = "12px Nunito";
            ctx.textBaseline = "middle";
            meta.data.forEach((bar, index) => {
              ctx.fillText(String(testValues[index]), bar.x + 7, bar.y);
            });
            ctx.restore();
          },
        }],
      });
      orderViewInitialized = true;
    }

    [orderTrendChart, orderCategoryChart, orderStatusChart, mostRequestedTestChart].forEach((chart) => chart.resize());
    if (!document.getElementById("labReportCompare").checked) {
      orderTrendChart.setDatasetVisibility(1, false);
      orderTrendChart.update();
    }
  }

  function renderBidTrend(period) {
    activeBidTrendPeriod = period;
    const series = bidTrendSeries[period];
    if (!bidTrendChart) {
      bidTrendChart = new Chart(document.getElementById("labBidTrendChart"), {
        type: "line",
        data: {
          labels: series.labels,
          datasets: [
            {
              label: "Current Period",
              data: series.current,
              borderColor: "#1683ff",
              backgroundColor: "transparent",
              pointBackgroundColor: "#1683ff",
              pointRadius: 2,
              borderWidth: 1.7,
              tension: 0.12,
            },
            {
              label: "Previous Period",
              data: series.previous,
              borderColor: "#586579",
              backgroundColor: "transparent",
              pointBackgroundColor: "#586579",
              pointRadius: 1.5,
              borderWidth: 1.5,
              tension: 0.12,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { display: false },
              border: { color: "#9aa5b3" },
              ticks: { color: "#697386", font: { size: 12 }, maxRotation: 0 },
            },
            y: {
              beginAtZero: true,
              max: period === "daily" ? 30 : period === "weekly" ? 150 : 900,
              grid: { color: "#e9eef4" },
              border: { display: false },
              ticks: {
                stepSize: period === "daily" ? 7.5 : period === "weekly" ? 50 : 300,
                color: "#697386",
                font: { size: 12 },
                callback: (value) => Math.round(value),
              },
            },
          },
        },
      });
    } else {
      bidTrendChart.data.labels = series.labels;
      bidTrendChart.data.datasets[0].data = series.current;
      bidTrendChart.data.datasets[1].data = series.previous;
      bidTrendChart.options.scales.y.max = period === "daily" ? 30 : period === "weekly" ? 150 : 900;
      bidTrendChart.options.scales.y.ticks.stepSize = period === "daily" ? 7.5 : period === "weekly" ? 50 : 300;
      bidTrendChart.update();
    }

    document.querySelectorAll(".lab-bid-trend-period").forEach((button) => {
      const selected = button.dataset.period === period;
      button.classList.toggle("border-[#1683ff]", selected);
      button.classList.toggle("text-[#1683ff]", selected);
      button.classList.toggle("font-semibold", selected);
      button.classList.toggle("border-transparent", !selected);
      button.classList.toggle("text-[#53627a]", !selected);
    });
  }

  function renderBidsView() {
    if (!bidsViewInitialized) {
      renderBidTrend(activeBidTrendPeriod);
      bidAcceptanceChart = new Chart(document.getElementById("labBidAcceptanceChart"), {
        type: "doughnut",
        data: {
          labels: ["Accepted", "Rejected", "Expired"],
          datasets: [{
            data: [72, 16, 12],
            backgroundColor: ["#1683ff", "#b9eee2", "#ddd5f7"],
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "68%",
          plugins: { legend: { display: false } },
        },
        plugins: [{
          id: "labBidAcceptanceCenterLabel",
          afterDraw(chart) {
            const { ctx, chartArea } = chart;
            if (!chartArea) return;
            const centerX = (chartArea.left + chartArea.right) / 2;
            const centerY = (chartArea.top + chartArea.bottom) / 2;
            ctx.save();
            ctx.textAlign = "center";
            ctx.fillStyle = "#263246";
            ctx.font = "600 14px Nunito";
            ctx.fillText("72%", centerX, centerY - 2);
            ctx.fillStyle = "#697386";
            ctx.font = "12px Nunito";
            ctx.fillText("Accepted", centerX, centerY + 16);
            ctx.restore();
          },
        }],
      });

      bidCategoryChart = new Chart(document.getElementById("labBidCategoryChart"), {
        type: "doughnut",
        data: {
          labels: bidCategories.map((item) => item.name),
          datasets: [{
            data: bidCategories.map((item) => item.percent),
            backgroundColor: bidCategories.map((item) => item.color),
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "68%",
          plugins: { legend: { display: false } },
        },
        plugins: [{
          id: "labBidCategoryCenterLabel",
          afterDraw(chart) {
            const { ctx, chartArea } = chart;
            if (!chartArea) return;
            const centerX = (chartArea.left + chartArea.right) / 2;
            const centerY = (chartArea.top + chartArea.bottom) / 2;
            ctx.save();
            ctx.textAlign = "center";
            ctx.fillStyle = "#263246";
            ctx.font = "600 14px Nunito";
            ctx.fillText("320", centerX, centerY - 2);
            ctx.fillStyle = "#697386";
            ctx.font = "12px Nunito";
            ctx.fillText("Total Bids", centerX, centerY + 16);
            ctx.restore();
          },
        }],
      });

      bidConversionChart = new Chart(document.getElementById("labBidConversionChart"), {
        type: "line",
        data: {
          labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
          datasets: [
            {
              label: "Current Period",
              data: [25, 29, 33, 36],
              borderColor: "#1683ff",
              backgroundColor: "transparent",
              pointBackgroundColor: "#1683ff",
              pointRadius: [2, 2, 2, 2],
              borderWidth: 1.7,
              tension: 0.15,
            },
            {
              label: "Previous Period",
              data: [19, 22, 25, 30],
              borderColor: "#18a66a",
              backgroundColor: "transparent",
              pointBackgroundColor: "#18a66a",
              pointRadius: 2,
              borderWidth: 1.5,
              tension: 0.15,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { display: false },
              border: { color: "#9aa5b3" },
              ticks: { color: "#697386", font: { size: 12 } },
            },
            y: {
              beginAtZero: true,
              max: 75,
              grid: { color: "#e9eef4" },
              border: { display: false },
              ticks: {
                stepSize: 25,
                color: "#697386",
                font: { size: 12 },
                callback: (value) => `${value}%`,
              },
            },
          },
        },
      });
      bidsViewInitialized = true;
    }

    [bidTrendChart, bidAcceptanceChart, bidCategoryChart, bidConversionChart].forEach((chart) => chart.resize());
    const compare = document.getElementById("labReportCompare").checked;
    bidTrendChart.setDatasetVisibility(1, compare);
    bidConversionChart.setDatasetVisibility(1, compare);
    bidTrendChart.update();
    bidConversionChart.update();
  }

  function changeRange(period, start, end) {
    startDate = start;
    endDate = end;
    updateDateLabels(datePresets[period] || "Custom range");
    renderTrend(activePeriod);
  }

  function renderTrend(period) {
    activePeriod = period;
    const series = chartSeries[period];
    if (!trendChart) {
      trendChart = new Chart(document.getElementById("labRevenueTrendChart"), {
        type: "line",
        data: {
          labels: series.labels,
          datasets: [
            {
              label: "Current Period",
              data: series.current,
              borderColor: "#1683ff",
              backgroundColor: "transparent",
              pointBackgroundColor: "#1683ff",
              pointBorderColor: "#1683ff",
              pointRadius: 2,
              pointHoverRadius: 4,
              borderWidth: 1.8,
              tension: 0.12,
            },
            {
              label: "Previous Period",
              data: series.previous,
              borderColor: "#586579",
              backgroundColor: "transparent",
              pointBackgroundColor: "#586579",
              pointBorderColor: "#586579",
              pointRadius: 1.5,
              pointHoverRadius: 3,
              borderWidth: 1.6,
              tension: 0.12,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { intersect: false, mode: "index" },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (context) => `${context.dataset.label}: ${formatCurrency(context.parsed.y * 1000)}`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { color: "#9aa5b3" },
              ticks: { color: "#697386", font: { size: 12 }, maxRotation: 0 },
            },
            y: {
              beginAtZero: true,
              max: period === "daily" ? 30 : period === "weekly" ? 120 : 350,
              grid: { color: "#e9eef4" },
              border: { display: false },
              ticks: {
                stepSize: period === "daily" ? 7.5 : period === "weekly" ? 30 : 100,
                color: "#697386",
                font: { size: 12 },
                callback: (value) => value === 0 ? "0" : `${value}k`,
              },
            },
          },
        },
      });
    } else {
      trendChart.data.labels = series.labels;
      trendChart.data.datasets[0].data = series.current;
      trendChart.data.datasets[1].data = series.previous;
      trendChart.options.scales.y.max = period === "daily" ? 30 : period === "weekly" ? 120 : 350;
      trendChart.options.scales.y.ticks.stepSize = period === "daily" ? 7.5 : period === "weekly" ? 30 : 100;
      trendChart.update();
    }

    document.querySelectorAll(".lab-revenue-period").forEach((button) => {
      const selected = button.dataset.period === period;
      button.classList.toggle("border-[#1683ff]", selected);
      button.classList.toggle("text-[#1683ff]", selected);
      button.classList.toggle("font-semibold", selected);
      button.classList.toggle("border-transparent", !selected);
      button.classList.toggle("text-[#53627a]", !selected);
    });
  }

  function renderCategoryLegend() {
    const total = categories.reduce((sum, item) => sum + item.amount, 0);
    document.getElementById("labRevenueCategoryLegend").innerHTML = categories.map((item) => `
      <div class="flex items-center justify-between gap-2 text-[10px]">
        <span class="flex min-w-0 items-center gap-1.5 text-[#697386]">
          <i class="h-2.5 w-2.5 shrink-0 rounded-full" style="background:${item.color}"></i>
          <span class="truncate">${item.name}</span>
        </span>
        <span class="whitespace-nowrap text-[9px] text-[#172033]">${formatCurrency(item.amount)}</span>
      </div>`).join("");

    categoryChart = new Chart(document.getElementById("labRevenueCategoryChart"), {
      type: "doughnut",
      data: {
        labels: categories.map((item) => item.name),
        datasets: [{
          data: categories.map((item) => item.amount),
          backgroundColor: categories.map((item) => item.color),
          borderWidth: 0,
          hoverOffset: 3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => `${context.label}: ${formatCurrency(context.raw)}`,
            },
          },
        },
      },
      plugins: [{
        id: "labRevenueCenterLabel",
        afterDraw(chart) {
          const { ctx, chartArea } = chart;
          if (!chartArea) return;
          const centerX = (chartArea.left + chartArea.right) / 2;
          const centerY = (chartArea.top + chartArea.bottom) / 2;
          ctx.save();
          ctx.textAlign = "center";
          ctx.fillStyle = "#263246";
          ctx.font = "600 14px Nunito";
          ctx.fillText(formatCurrency(total), centerX, centerY - 2);
          ctx.fillStyle = "#697386";
          ctx.font = "12px Nunito";
          ctx.fillText("Total", centerX, centerY + 17);
          ctx.restore();
        },
      }],
    });
  }

  function renderAdditionalCharts() {
    paymentMethodChart = new Chart(document.getElementById("labPaymentMethodChart"), {
      type: "bar",
      data: {
        labels: ["UPI", "Card", ["Net", "Banking"]],
        datasets: [{
          data: [186, 142, 124],
          backgroundColor: "#1683ff",
          borderRadius: 5,
          barThickness: 26,
        }],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 24 } },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
        },
        scales: {
          x: {
            beginAtZero: true,
            max: 200,
            grid: { display: false },
            border: { color: "#9aa5b3" },
            ticks: { stepSize: 50, color: "#697386", font: { size: 12 } },
          },
          y: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: "#697386", font: { size: 12 } },
          },
        },
      },
      plugins: [{
        id: "paymentMethodValues",
        afterDatasetsDraw(chart) {
          const { ctx } = chart;
          const meta = chart.getDatasetMeta(0);
          ctx.save();
          ctx.fillStyle = "#53627a";
          ctx.font = "12px Nunito";
          ctx.textBaseline = "middle";
          meta.data.forEach((bar, index) => {
            ctx.fillText(String(chart.data.datasets[0].data[index]), bar.x + 7, bar.y);
          });
          ctx.restore();
        },
      }],
    });

    revenueComparisonChart = new Chart(document.getElementById("labRevenueComparisonChart"), {
      type: "line",
      data: {
        labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
        datasets: [
          {
            label: "Current Period",
            data: [520, 600, 450, 700],
            borderColor: "#1683ff",
            backgroundColor: "transparent",
            pointBackgroundColor: "#1683ff",
            pointBorderColor: "#1683ff",
            pointRadius: [3, 0, 0, 3],
            pointHoverRadius: 4,
            borderWidth: 1.5,
            tension: 0.35,
          },
          {
            label: "Previous Period",
            data: [300, 360, 330, 420],
            borderColor: "#64748b",
            backgroundColor: "transparent",
            pointRadius: 0,
            borderWidth: 1.3,
            borderDash: [3, 3],
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            grid: { display: false },
            border: { color: "#9aa5b3" },
            ticks: { color: "#697386", font: { size: 12 } },
          },
          y: {
            min: 0,
            max: 900,
            grid: { display: false },
            border: { color: "#9aa5b3" },
            ticks: { stepSize: 300, color: "#697386", font: { size: 12 } },
          },
        },
      },
    });
  }

  function closeMenus() {
    document.getElementById("labReportDatePopover").classList.add("hidden");
    document.querySelectorAll(".lab-report-filter-menu").forEach((menu) => menu.classList.add("hidden"));
  }

  function openExportModal() {
    const currentView = document.getElementById("labReportViewValue").textContent.trim();
    const currentScope = currentView === "Order View" ? "Orders View" : currentView;
    document.getElementById("labReportExportStartDate").value = startDate;
    document.getElementById("labReportExportEndDate").value = endDate;
    document.getElementById("labReportExportCurrentScope").textContent = `Current tab — ${currentScope}`;
    document.querySelector("input[name='labReportExportFormat'][value='pdf']").checked = true;
    document.querySelector("input[name='labReportExportScope'][value='current']").checked = true;
    closeMenus();
    document.getElementById("labReportExportModal").classList.remove("hidden");
    document.getElementById("labReportExportModal").classList.add("flex");
  }

  function closeExportModal() {
    document.getElementById("labReportExportModal").classList.add("hidden");
    document.getElementById("labReportExportModal").classList.remove("flex");
  }

  function exportRows(scope) {
    if (scope === "bids") {
      return [
        ["Metric", "Value"],
        ["Total Bids Received", "320"],
        ["Accepted Bids", "182"],
        ["Pending Orders", "82"],
        ["Rejected or Expired Bids", "50"],
        ["Average Accepted Bid", "3842"],
        ["Bid Acceptance Rate", "72%"],
        ...bidCategories.map((item) => [`Bids by ${item.name}`, `${item.percent}%`]),
      ];
    }

    if (scope === "orders") {
      return [
        ["Metric", "Value"],
        ["Total Orders", "520"],
        ["Completed Orders", "428"],
        ["Pending Orders", "52"],
        ["Cancelled Orders", "40"],
        ["Average Turnaround Time", "7.4 hours"],
      ];
    }

    return [
      ["Metric", "Amount"],
      ["Gross Revenue", "482600"],
      ["Net Recorded Earnings", "431000"],
      ["Awaiting Customer Payment", "18500"],
      ["Completed Refunds", "12600"],
      ...categories.map((item) => [item.name, String(item.amount)]),
      ["Payment method - UPI", "186"],
      ["Payment method - Card", "142"],
      ["Payment method - Net Banking", "124"],
      ["Transaction TXN-29091", "30 Sep 2026 | Bloods Test | +₹450 | Cleared"],
      ["Transaction TXN-29092", "25 Sep 2025 | Pathology test | ₹1,20,000 | Pending"],
      ["Transaction TXN-29093", "28 Sep 2026 | Health Services | ₹1,20,000 | Processing"],
      ["Transaction TXN-2994", "26 Sep 2026 | Radiology Services | ₹8,000 | Processing"],
    ];
  }

  function downloadCsv(scope, start, end) {
    const rows = [
      ["Report", scope === "bids" ? "Bids View" : scope === "orders" ? "Orders View" : "Revenue View"],
      ["Date range", `${formatDate(parseDate(start))} - ${formatDate(parseDate(end))}`],
      [],
      ...exportRows(scope),
    ];
    const content = rows.map((row) => row.map((field) => `"${String(field).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `lab-${scope}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadPdf(scope, start, end) {
    const JsPdf = window.jspdf && window.jspdf.jsPDF;
    if (!JsPdf) {
      throw new Error("The PDF export library is unavailable.");
    }
    const reportTitle = scope === "bids" ? "Lab Bids Report" : scope === "orders" ? "Lab Orders Report" : "Lab Revenue Report";
    const pdf = new JsPdf({ orientation: "landscape", unit: "mm", format: "a4" });
    if (scope !== "revenue") {
      pdf.setFontSize(18);
      pdf.text(reportTitle, 14, 17);
      pdf.setFontSize(10);
      pdf.text(`Date range: ${formatDate(parseDate(start))} - ${formatDate(parseDate(end))}`, 14, 25);
      pdf.text("Sunrise Diagnostics & Pathology · Andheri East, Mumbai", 14, 31);
      pdf.setFontSize(11);
      exportRows(scope).slice(1).forEach(([label, value], index) => {
        pdf.text(`${label}: ${value}`, 14, 43 + index * 8);
      });
      pdf.save(`lab-${scope}-report.pdf`);
      return;
    }

    pdf.setFontSize(18);
    pdf.text(reportTitle, 14, 17);
    pdf.setFontSize(10);
    pdf.text(`Date range: ${formatDate(parseDate(start))} - ${formatDate(parseDate(end))}`, 14, 25);
    pdf.text("Sunrise Diagnostics & Pathology · Andheri East, Mumbai", 14, 31);

    const stats = [
      ["Gross Revenue", "₹4,82,600"],
      ["Net Recorded Earnings", "₹4,31,000"],
      ["Awaiting Customer Payment", "₹18,500"],
      ["Completed Refunds", "₹12,600"],
    ];
    let x = 14;
    stats.forEach(([label, amount]) => {
      pdf.setDrawColor(225, 233, 242);
      pdf.roundedRect(x, 39, 63, 24, 2, 2);
      pdf.setFontSize(8);
      pdf.setTextColor(105, 115, 134);
      pdf.text(label, x + 4, 47);
      pdf.setFontSize(13);
      pdf.setTextColor(23, 32, 51);
      pdf.text(amount, x + 4, 57);
      x += 67;
    });

    const chartImage = document.getElementById("labRevenueTrendChart").toDataURL("image/png", 1);
    pdf.addImage(chartImage, "PNG", 14, 72, 150, 88);
    pdf.setFontSize(10);
    pdf.setTextColor(23, 32, 51);
    pdf.text("Revenue by Category", 176, 75);
    pdf.setFontSize(9);
    pdf.setTextColor(70, 81, 100);
    categories.forEach((item, index) => {
      pdf.text(`${item.name}: ${formatCurrency(item.amount)}`, 176, 84 + index * 8);
    });
    pdf.addPage();
    pdf.setFontSize(15);
    pdf.setTextColor(23, 32, 51);
    pdf.text("Payment Methods & Revenue Comparison", 14, 17);
    pdf.addImage(document.getElementById("labPaymentMethodChart").toDataURL("image/png", 1), "PNG", 14, 26, 120, 90);
    pdf.addImage(document.getElementById("labRevenueComparisonChart").toDataURL("image/png", 1), "PNG", 145, 26, 135, 90);
    pdf.setFontSize(10);
    pdf.text("Recent Transactions", 14, 130);
    pdf.setFontSize(8);
    pdf.setTextColor(70, 81, 100);
    [
      "30 Sep 2026 · TXN-29091 · Bloods Test · +₹450 · Cleared",
      "25 Sep 2025 · TXN-29092 · Pathology test · ₹1,20,000 · Pending",
      "28 Sep 2026 · TXN-29093 · Health Services · ₹1,20,000 · Processing",
      "26 Sep 2026 · TXN-2994 · Radiology Services · ₹8,000 · Processing",
    ].forEach((row, index) => pdf.text(row, 14, 139 + index * 8));
    pdf.save("lab-revenue-report.pdf");
  }

  function initialize() {
  // View All Transactions button
const viewAllBtn = document.getElementById("labViewAllTransactions");

if (viewAllBtn) {
    viewAllBtn.addEventListener("click", function () {
        const extraRows = document.querySelectorAll(
            "#labRecentTransactions .lab-extra-transaction"
        );

        if (!extraRows.length) {
            console.log("No additional transactions available.");
            return;
        }

        const shouldExpand = extraRows[0].classList.contains("hidden");

        extraRows.forEach(row => {
            row.classList.toggle("hidden", !shouldExpand);
        });

        viewAllBtn.textContent = shouldExpand
            ? "Show fewer transactions"
            : "View all transactions";
    });
}
    if (typeof Chart === "undefined") {
      console.error("Lab reports dashboard could not initialize because Chart.js is unavailable.");
      return;
    }

    const initialEnd = parseDate(endDate);
    updateDateLabels("Last 30 days");
    document.getElementById("labReportStartDate").value = startDate;
    document.getElementById("labReportEndDate").value = endDate;
    document.getElementById("labReportStartDate").max = endDate;
    document.getElementById("labReportEndDate").max = endDate;
    document.getElementById("labReportTimestamp").textContent =
      `${new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(initialEnd)} · 10:00 AM IST`;
    renderTrend(activePeriod);
    renderCategoryLegend();
    renderAdditionalCharts();

    document.getElementById("labReportDateToggle").addEventListener("click", (event) => {
      event.stopPropagation();
      const popover = document.getElementById("labReportDatePopover");
      const opening = popover.classList.contains("hidden");
      closeMenus();
      if (opening) popover.classList.remove("hidden");
    });
    document.querySelectorAll("[data-report-period]").forEach((button) => {
      button.addEventListener("click", () => {
        const period = button.dataset.reportPeriod;
        if (period === "custom") {
          document.getElementById("labReportCustomRange").classList.remove("hidden");
          return;
        }
        const end = new Date();
        end.setHours(0, 0, 0, 0);
        const start = new Date(end);
        if (period === "today") start.setDate(start.getDate());
        else if (period === "week") start.setDate(start.getDate() - 6);
        else start.setDate(start.getDate() - 29);
        const toIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        changeRange(period, toIso(start), toIso(end));
        closeMenus();
      });
    });
    document.getElementById("labReportDateCancel").addEventListener("click", closeMenus);
    document.getElementById("labReportDateApply").addEventListener("click", () => {
      const start = document.getElementById("labReportStartDate").value;
      const end = document.getElementById("labReportEndDate").value;
      if (!start || !end || start > end) {
        window.alert("Choose a valid date range with the start date on or before the end date.");
        return;
      }
      changeRange("custom", start, end);
      closeMenus();
    });

    document.querySelectorAll(".lab-revenue-period").forEach((button) => {
      button.addEventListener("click", () => renderTrend(button.dataset.period));
    });
    document.querySelectorAll(".lab-order-trend-period").forEach((button) => {
      button.addEventListener("click", () => renderOrderTrend(button.dataset.period));
    });
    document.querySelectorAll(".lab-bid-trend-period").forEach((button) => {
      button.addEventListener("click", () => renderBidTrend(button.dataset.period));
    });
    document.getElementById("labReportCompare").addEventListener("change", (event) => {
      trendChart.setDatasetVisibility(1, event.target.checked);
      revenueComparisonChart.setDatasetVisibility(1, event.target.checked);
      trendChart.update();
      revenueComparisonChart.update();
      if (orderTrendChart) {
        orderTrendChart.setDatasetVisibility(1, event.target.checked);
        orderTrendChart.update();
      }
      if (bidTrendChart && bidConversionChart) {
        bidTrendChart.setDatasetVisibility(1, event.target.checked);
        bidConversionChart.setDatasetVisibility(1, event.target.checked);
        bidTrendChart.update();
        bidConversionChart.update();
      }
    });

    // document.getElementById("labViewAllTransactions").addEventListener("click", (event) => {
    //   const extraRows = document.querySelectorAll(".lab-extra-transaction");
    //   const shouldExpand = Array.from(extraRows).some((row) => row.classList.contains("hidden"));
    //   extraRows.forEach((row) => row.classList.toggle("hidden", !shouldExpand));
    //   event.currentTarget.innerHTML = shouldExpand
    //     ? 'Show fewer transactions <span class="material-symbols-outlined !text-[14px]">arrow_upward</span>'
    //     : 'View all transactions <span class="material-symbols-outlined !text-[14px]">arrow_forward</span>';
    // });
    

// if (viewAllBtn) {
//     viewAllBtn.addEventListener("click", function () {

//         const extraRows = document.querySelectorAll(
//             "#labRecentTransactions .lab-extra-transaction"
//         );

//         if (!extraRows.length) return;

//         const isExpanded = extraRows[0].classList.contains("hidden");

//         extraRows.forEach(row => {
//             row.classList.toggle("hidden", !isExpanded);
//         });

//         viewAllBtn.innerHTML = isExpanded
//             ? 'Show fewer transactions <span class="material-symbols-outlined !text-[14px]">arrow_upward</span>'
//             : 'View all transactions <span class="material-symbols-outlined !text-[14px]">arrow_forward</span>';
//     });
// }


    document.querySelectorAll(".lab-report-filter-toggle").forEach((toggle) => {
      toggle.addEventListener("click", (event) => {
        event.stopPropagation();
        const menu = toggle.parentElement.querySelector(".lab-report-filter-menu");
        const opening = menu.classList.contains("hidden");
        closeMenus();
        if (opening) menu.classList.remove("hidden");
      });
    });
    document.querySelectorAll(".lab-report-filter-menu [data-filter-value]").forEach((option) => {
      option.addEventListener("click", () => {
        const toggle = option.closest(".relative").querySelector(".lab-report-filter-toggle");
        const target = toggle.querySelector("span");
        if (target) target.textContent = option.dataset.filterValue;
        if (target && target.id === "labReportViewValue") {
          const isOrderView = option.dataset.filterValue === "Order View";
          const isBidsView = option.dataset.filterValue === "Bids View";
          document.getElementById("labRevenueViewContent").classList.toggle("hidden", isOrderView || isBidsView);
          document.getElementById("labOrderViewContent").classList.toggle("hidden", !isOrderView);
          document.getElementById("labBidsViewContent").classList.toggle("hidden", !isBidsView);
          if (isOrderView) renderOrderView();
          if (isBidsView) renderBidsView();
        }
        closeMenus();
      });
    });

    document.getElementById("labReportExportToggle").addEventListener("click", (event) => {
      event.stopPropagation();
      openExportModal();
    });
    document.getElementById("closeLabReportExport").addEventListener("click", closeExportModal);
    document.getElementById("cancelLabReportExport").addEventListener("click", closeExportModal);
    document.getElementById("labReportExportModal").addEventListener("click", (event) => {
      if (event.target === event.currentTarget) closeExportModal();
    });
    document.getElementById("generateLabReportExport").addEventListener("click", () => {
      try {
        const format = document.querySelector("input[name='labReportExportFormat']:checked").value;
        const start = document.getElementById("labReportExportStartDate").value;
        const end = document.getElementById("labReportExportEndDate").value;
        if (!start || !end || start > end) {
          window.alert("Choose a valid date range with the start date on or before the end date.");
          return;
        }
        let scope = document.querySelector("input[name='labReportExportScope']:checked").value;
        if (scope === "current") {
          const currentView = document.getElementById("labReportViewValue").textContent.trim();
          scope = currentView === "Bids View" ? "bids" : currentView === "Order View" ? "orders" : "revenue";
        }
        if (format === "csv") downloadCsv(scope, start, end);
        else downloadPdf(scope, start, end);
        closeExportModal();
      } catch (error) {
        console.error("Lab report export failed:", error);
        window.alert(error.message || "Unable to export the lab report.");
      }
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#labReportDateToggle, #labReportDatePopover, #labReportExportToggle, .lab-report-filter-toggle, .lab-report-filter-menu")) {
        closeMenus();
      }
    });
    // document.addEventListener("keydown", (event) => {
    //   if (event.key === "Escape") {
    //     closeMenus();
    //     closeExportModal();
    //   }
    // });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeMenus();
        closeExportModal();
        closeTransactionModal();
      }
   })
  }


// ==========================================
// Lab Transaction Details Modal
// ==========================================

const transactionModal = document.getElementById("labTransactionModal");

function closeTransactionModal() {
    if (!transactionModal) return;

    transactionModal.classList.add("hidden");
    transactionModal.classList.remove("flex");
}

// Open transaction details
document.addEventListener("click", function (event) {
    const button = event.target.closest(".lab-transaction-details");

    if (!button) return;

    if (!transactionModal) {
        console.error("Transaction modal not found in HTML.");
        return;
    }

    document.getElementById("modalAppointmentId").textContent =
        button.dataset.appointmentId || "—";

    document.getElementById("modalReference").textContent =
        button.dataset.reference || "—";

    document.getElementById("modalDate").textContent =
        button.dataset.date || "—";

    document.getElementById("modalTestType").textContent =
        button.dataset.testType || "—";

    document.getElementById("modalDescription").textContent =
        button.dataset.description || "—";

    const amount = Number(button.dataset.amount || 0);

    document.getElementById("modalAmount").textContent =
        "₹" + amount.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

    document.getElementById("modalStatus").textContent =
        button.dataset.status || "—";

    transactionModal.classList.remove("hidden");
    transactionModal.classList.add("flex");
});

// Close buttons
document.getElementById("closeLabTransactionModal")
    ?.addEventListener("click", closeTransactionModal);

document.getElementById("closeLabTransactionModalBtn")
    ?.addEventListener("click", closeTransactionModal);

// Close on outside click
transactionModal?.addEventListener("click", function (event) {
    if (event.target === transactionModal) {
        closeTransactionModal();
    }
});

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();

// Load AFTER Chart.js and BEFORE lab-reports-dashboard.js
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const root = $("labReportsRoot");
  if (!root) return;

  /* header */
  root.firstElementChild.textContent = "Home  ›  Reports";
  root.querySelectorAll("header p").forEach((p) => {
    if (p.textContent.includes("Sunrise")) p.classList.add("lab-address");
  });
  $("labReportCompare").closest("label").classList.add("lab-compare");
  $("labReportExportToggle").insertAdjacentHTML("beforeend", '<span class="material-symbols-outlined">keyboard_arrow_down</span>');

  /* KPI icons: change ICON_SIZE to make them bigger or smaller */
  const ICON_SIZE = "30px";
  const icons = { currency_rupee: "paid", inventory_2: "work", timer: "check_circle" };
  root.querySelectorAll(".metric-card .material-symbols-outlined").forEach((icon) => {
    const name = icon.textContent.trim();
    if (icons[name]) icon.textContent = icons[name];
    // set on the element so the page's "!text-[18px]" class cannot override it
    icon.style.setProperty("font-size", ICON_SIZE, "important");
  });

  /* charts, including the ones created later for Order and Bids views */
  if (window.Chart) {
    Chart.defaults.font.family = "Nunito";
    Chart.register({
      id: "labFigma",
      beforeUpdate(chart) {
        const id = chart.canvas.id;
        if (!id.startsWith("lab")) return;
        const type = chart.config.type;
        if (type === "doughnut") chart.options.rotation = 33;
        if (type === "bar") chart.data.datasets.forEach((d) => { d.barThickness = 36; d.borderRadius = 8; });
        if (/(Revenue|Order|Bid)TrendChart$/.test(id)) {
          chart.data.datasets.forEach((d) => { d.tension = 0; d.pointRadius = 0; });
          const suffix = id === "labRevenueTrendChart" ? "k" : "";
          chart.options.scales.y.ticks.callback = (v) => (v ? Math.round(v) + suffix : "0");
        }
      },
    });
  }

  /* export popup: date boxes open a From / To popup */
  const modal = $("labReportExportModal");
  modal.querySelector("h2").textContent = "Export Offers & Bids";
  modal.querySelector('[aria-label="Close export dialog"] span').textContent = "cancel";
  const start = $("labReportExportStartDate");
  const end = $("labReportExportEndDate");
  const fieldset = start.closest("fieldset");
  const oldGrid = start.closest(".grid");

  const dates = document.createElement("div");
  dates.className = "lab-dates";
  dates.innerHTML = `
    <button type="button" class="lab-date" aria-label="Start date"></button>
    <button type="button" class="lab-date" aria-label="End date"></button>
    <div class="lab-range hidden">
      <label>From</label><label>To</label>
      <button type="button" data-cancel>Cancel</button>
      <button type="button" data-apply>Apply</button>
    </div>`;
  const range = dates.querySelector(".lab-range");
  const [fromLabel, toLabel] = range.querySelectorAll("label");
  fromLabel.appendChild(start);
  toLabel.appendChild(end);
  start.className = end.className = "";
  fieldset.appendChild(dates);
  oldGrid.remove();

  const boxes = dates.querySelectorAll(".lab-date");
  const show = (value) => value
    ? new Date(value + "T00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "Select date";
  const refresh = () => { boxes[0].textContent = show(start.value); boxes[1].textContent = show(end.value); };
  let saved = [];
  const close = (restore) => {
    if (restore && !range.classList.contains("hidden")) [start.value, end.value] = saved;
    range.classList.add("hidden");
    refresh();
  };

  boxes.forEach((box) => box.addEventListener("click", () => {
    if (range.classList.contains("hidden")) saved = [start.value, end.value];
    range.classList.remove("hidden");
  }));
  range.querySelector("[data-cancel]").addEventListener("click", () => close(true));
  range.querySelector("[data-apply]").addEventListener("click", () => {
    if (!start.value || !end.value || start.value > end.value) {
      end.setCustomValidity("To date must be on or after From date.");
      end.reportValidity();
      end.setCustomValidity("");
      return;
    }
    close(false);
  });
  // runs after the dashboard script has filled in the dates
  $("labReportExportToggle").addEventListener("click", () => setTimeout(() => close(false)));
})();

// In renderBidsView(): replace from `bidCategoryChart = new Chart(` up to `bidsViewInitialized = true;`
bidCategoryChart = new Chart(document.getElementById("labBidCategoryChart"), {
        type: "doughnut",
        data: {
          labels: ["Hematology", "Biochemistry", "Thyroid", "Other", "Diabetes"],
          datasets: [{
            data: [64, 68, 65, 85, 78], // arc sizes copied from Figma
            backgroundColor: ["#0088ff", "#dde1e4", "#fae9cc", "#ddd8f5", "#c2efe4"],
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          rotation: 33,
          cutout: "66%",
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
        },
        plugins: [{
          id: "labBidCategoryCenterLabel",
          afterDraw(chart) {
            const { ctx, chartArea } = chart;
            const x = (chartArea.left + chartArea.right) / 2;
            const y = (chartArea.top + chartArea.bottom) / 2;
            ctx.save();
            ctx.textAlign = "center";
            ctx.fillStyle = "#17243a";
            ctx.font = "700 18px Nunito";
            ctx.fillText("320", x, y - 6);
            ctx.fillStyle = "#475569";
            ctx.font = "18px Nunito";
            ctx.fillText("Total Bids", x, y + 22);
            ctx.restore();
          },
        }],
      });

      const line = (label, color, data) => ({
        label, data,
        borderColor: color,
        backgroundColor: color,
        pointBackgroundColor: color,
        pointRadius: 4,
        borderWidth: 2,
        tension: 0,
        clip: false,
      });

      bidConversionChart = new Chart(document.getElementById("labBidConversionChart"), {
        type: "line",
        data: {
          datasets: [
            line("Current Period", "#2563eb", [
              { x: -0.14, y: 26 }, { x: 0.71, y: 30 }, { x: 1.4, y: 33 }, { x: 1.99, y: 36 },
            ]),
            line("Previous Period", "#10b981", []), // Figma shows no green line
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { title: () => "", label: (c) => `${c.dataset.label}: ${c.parsed.y}%` } },
          },
          scales: {
            x: {
              type: "linear",
              min: -0.15,
              max: 3.2,
              afterBuildTicks: (axis) => { axis.ticks = [0, 1, 2, 3].map((value) => ({ value })); },
              grid: { display: false },
              border: { display: false },
              ticks: { color: "#697586", font: { size: 12, weight: 600 }, callback: (v) => `Week ${v + 1}` },
            },
            y: {
              min: 0,
              max: 75,
              grid: { color: "#f1f3f6" },
              border: { display: false },
              ticks: { stepSize: 25, color: "#94a3b8", font: { size: 11 }, callback: (v) => `${v}%` },
            },
          },
        },
      });
      
      // Load AFTER lab-reports-dashboard.js
(function () {
  "use strict";
  const circle = '<circle cx="12" cy="12" r="10"/>';
  const dollar = circle + '<path d="M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8M12 18V6"/>';
  // name used in the HTML/JS -> [shape, colour]
  const icons = {
    paid: [dollar, "#0088ff"],
    trending_up: ['<path d="M22 7l-8.5 8.5-5-5L2 17M16 7h6v6"/>', "#34c759"],
    schedule: [circle + '<path d="M12 6v6H8"/>', "#ffcc00"],
    undo: ['<path d="M9 14L4 9l5-5M4 9h12a4 4 0 0 1 4 4v7"/>', "#ff383c"],
    work: ['<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20M12 12v2"/>', "#0088ff"],
    check_circle: [circle + '<path d="M9 12l2 2 4-4"/>', "#34c759"],
    cancel: [circle + '<path d="M15 9l-6 6M9 9l6 6"/>', "#ff383c"],
    sell: ['<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><path d="M7.5 7.5h.01"/>', "#0088ff"],
    bar_chart: ['<path d="M6 20v-6M12 20V4M18 20V10"/>', "#0f172a"],
    calendar_month: ['<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>'],
    download: ['<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'],
    keyboard_arrow_down: ['<path d="M6 9l6 6 6-6"/>'],
    arrow_forward: ['<path d="M5 12h14M12 5l7 7-7 7"/>'],
    info: [circle + '<path d="M12 16v-4M12 8h.01"/>'],
  };
  const root = document.getElementById("labReportsRoot");
  if (!root) return;
  root.querySelectorAll(".material-symbols-outlined").forEach((el) => {
    let name = el.textContent.trim();
    const card = el.closest(".metric-card");
    if (!card && name === "schedule") name = "info"; // SLA note
    if (!icons[name]) return;
    let [shape, color] = icons[name];
    // 5th card of Order view and Bids view is purple in Figma
    if (card && card.parentElement.children.length === 5 && card === card.parentElement.lastElementChild) color = "#6155f5";
    el.outerHTML = `<svg class="li" viewBox="0 0 24 24" fill="none" stroke="${color || "currentColor"}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
  });

  if (!window.Chart) return;
  const blue = (c) => (c === "#1683ff" ? "#0088ff" : c);
  Chart.defaults.color = "#4a5565";
  Chart.register({
    id: "labFigmaColours",
    beforeUpdate(chart) {
      if (!chart.canvas.id.startsWith("lab")) return;
      chart.data.datasets.forEach((d) => {
        ["borderColor", "backgroundColor", "pointBackgroundColor", "pointBorderColor"].forEach((key) => {
          if (Array.isArray(d[key])) d[key] = d[key].map(blue);
          else if (d[key]) d[key] = blue(d[key]);
        });
        if (chart.config.type === "bar") { d.barThickness = 38; d.borderRadius = 8; }
      });
      Object.values(chart.options.scales || {}).forEach((scale) => {
        if (scale.ticks) { scale.ticks.color = "#4a5565"; scale.ticks.font = { family: "Nunito", size: 12, weight: 500 }; }
      });
    },
  });
})();