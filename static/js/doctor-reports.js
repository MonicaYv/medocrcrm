(function () {
    const exportButton = document.getElementById("openExportReport");
    const exportOverlay = document.getElementById("exportReportDialog");

    if (exportButton && exportOverlay) {
      const exportDialog = exportOverlay.querySelector('[role="dialog"]');
      const closeButtons = exportOverlay.querySelectorAll("[data-close-export]");
      const reportTypeButtons = exportOverlay.querySelectorAll("[data-report-type]");
      const formatButtons = exportOverlay.querySelectorAll(".doctor-report-format-option");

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
            const isSelected = option === button;
            option.setAttribute("aria-pressed", String(isSelected));
            option.classList.toggle("doctor-report-format-option--selected", isSelected);
          });
        });
      });

      document.addEventListener("keydown", function (event) {
        if (exportOverlay.hidden) return;

        if (event.key === "Escape") {
          closeExportDialog();
          return;
        }

        if (event.key !== "Tab" || !exportDialog) return;
        const focusableElements = exportDialog.querySelectorAll(
          'button:not([disabled]), input:not([disabled])'
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      });
    }

    const reportDropdowns = document.querySelectorAll(".doctor-reports-dropdown");

    function closeReportDropdowns(except) {
      reportDropdowns.forEach(function (dropdown) {
        if (dropdown === except) return;
        const toggle = dropdown.querySelector("[data-doctor-report-dropdown-toggle]");
        const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");
        menu.classList.add("hidden");
        toggle.setAttribute("aria-expanded", "false");
      });
    }

    reportDropdowns.forEach(function (dropdown) {
      const toggle = dropdown.querySelector("[data-doctor-report-dropdown-toggle]");
      const menu = dropdown.querySelector(".doctor-reports-dropdown-menu");

      toggle.addEventListener("click", function (event) {
        event.stopPropagation();
        const opening = menu.classList.contains("hidden");
        closeReportDropdowns(dropdown);
        menu.classList.toggle("hidden", !opening);
        toggle.setAttribute("aria-expanded", String(opening));
      });

      dropdown.querySelectorAll("[data-doctor-report-option]").forEach(function (option) {
        option.addEventListener("click", function () {
          const label = dropdown.querySelector("[data-doctor-report-label]");
          if (label) label.textContent = option.textContent.trim();
          dropdown.querySelectorAll("[data-doctor-report-option]").forEach(function (item) {
            item.setAttribute("aria-selected", String(item === option));
          });
          if (label && label.id === "doctorReportView") {
            const selectedView = option.textContent.trim();
            const isOrderView = selectedView === "Order View";
            const isBidsView = selectedView === "Bids View";
            document.getElementById("doctorRevenueViewContent").classList.toggle("hidden", isOrderView || isBidsView);
            document.getElementById("doctorOrderViewContent").classList.toggle("hidden", !isOrderView);
            document.getElementById("doctorBidsViewContent").classList.toggle("hidden", !isBidsView);
            if (isOrderView && typeof Chart !== "undefined") {
              renderDoctorOrderView();
            } else if (isBidsView && typeof Chart !== "undefined") {
              renderDoctorBidsView();
            } else if (typeof Chart !== "undefined" && typeof Chart.getChart === "function") {
              ["doctorConsultationRevenueChart", "doctorRevenueModeChart", "doctorRevenueSpecialtiesChart", "doctorPayoutRefundChart"].forEach(function (id) {
                const chart = Chart.getChart(document.getElementById(id));
                if (chart) chart.resize();
              });
            }
          }
          menu.classList.add("hidden");
          toggle.setAttribute("aria-expanded", "false");
          toggle.focus();
        });
      });
    });

    document.addEventListener("click", function (event) {
      if (!event.target.closest(".doctor-reports-dropdown")) closeReportDropdowns();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      const openDropdown = Array.from(reportDropdowns).find(function (dropdown) {
        return !dropdown.querySelector(".doctor-reports-dropdown-menu").classList.contains("hidden");
      });
      if (!openDropdown) return;
      closeReportDropdowns();
      openDropdown.querySelector("[data-doctor-report-dropdown-toggle]").focus();
    });

    if (typeof Chart === "undefined") {
      console.error("Doctor reports dashboard could not initialize because Chart.js is unavailable.");
      return;
    }

    Chart.defaults.font.family = "Inter, Arial, sans-serif";
    Chart.defaults.color = "#8391a7";

    const currencyTick = function (value) {
      return value === 0 ? "₹0" : `₹${value}k`;
    };

    let orderViewInitialized = false;
    let orderCharts = [];
    let bidsViewInitialized = false;
    let bidsCharts = [];

    function renderDoctorOrderView() {
      if (!orderViewInitialized) {
        orderCharts = [
          new Chart(document.getElementById("doctorConsultationVolumeOrderChart"), {
            type: "line",
            data: {
              labels: ["01 Jul", "05 Jul", "11 Jul", "14 Jul", "18 Jul", "19 Jul", "22 Jul"],
              datasets: [
                {
                  label: "New Patients",
                  data: [38, 45, 42, 49, 53, 56, 61],
                  borderColor: "#0785f9",
                  backgroundColor: "rgba(7,133,249,.08)",
                  pointBackgroundColor: "#0785f9",
                  pointRadius: 2,
                  borderWidth: 1.8,
                  tension: .25,
                  fill: true,
                },
                {
                  label: "Repeat Patients",
                  data: [28, 29, 32, 33, 35, 36, 38],
                  borderColor: "#635bff",
                  backgroundColor: "transparent",
                  pointBackgroundColor: "#635bff",
                  pointRadius: 0,
                  borderWidth: 1.5,
                  borderDash: [3, 3],
                  tension: .2,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              interaction: { intersect: false, mode: "index" },
              plugins: { legend: { display: false } },
              scales: {
                x: { grid: { display: false }, border: { color: "#a9b5c5" }, ticks: { maxRotation: 0, font: { size: 9 }, color: "#718098" } },
                y: { min: 0, max: 75, grid: { color: "#edf1f6" }, border: { display: false }, ticks: { stepSize: 15, font: { size: 9 }, color: "#718098" } },
              },
            },
          }),
          new Chart(document.getElementById("doctorOrderStatusChart"), {
            type: "doughnut",
            data: {
              labels: ["Completed", "Scheduled", "Rescheduled", "No show"],
              datasets: [{ data: [428, 36, 16, 40], backgroundColor: ["#0785f9", "#635bff", "#ff922e", "#21c85e"], borderWidth: 0, hoverOffset: 2 }],
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { display: false } } },
          }),
          new Chart(document.getElementById("doctorVisitChannelChart"), {
            type: "doughnut",
            data: {
              labels: ["In clinic OPD", "Video Call", "Audio / Chat"],
              datasets: [{ data: [281, 187, 52], backgroundColor: ["#0785f9", "#00c7aa", "#635bff"], borderWidth: 0, hoverOffset: 2 }],
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { display: false } } },
          }),
          new Chart(document.getElementById("doctorChiefComplaintsChart"), {
            type: "bar",
            data: {
              labels: ["Viral Fever & Infection", "Diabetes & Metabolic Care", "Cardiac Review", "Pediatric Consult", "Dermatology"],
              datasets: [{ data: [150, 112, 78, 56, 31], backgroundColor: "#0785f9", borderRadius: 5, barThickness: 18 }],
            },
            options: {
              indexAxis: "y",
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false }, tooltip: { enabled: false } },
              scales: {
                x: { beginAtZero: true, max: 150, grid: { display: false }, border: { display: false }, ticks: { stepSize: 30, font: { size: 9 }, color: "#718098" } },
                y: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 9 }, color: "#718098" } },
              },
            },
          }),
        ];
        orderViewInitialized = true;
      }

      orderCharts.forEach(function (chart) { chart.resize(); });
    }

    function renderDoctorBidsView() {
      if (!bidsViewInitialized) {
        bidsCharts = [
          new Chart(document.getElementById("doctorQuoteSubmissionChart"), {
            type: "line",
            data: {
              labels: ["01 Jul", "05 Jul", "11 Jul", "14 Jul", "18 Jul", "19 Jul", "22 Jul"],
              datasets: [
                {
                  label: "Quotes Sent",
                  data: [31, 34, 38, 40, 43, 46, 51],
                  borderColor: "#0785f9",
                  backgroundColor: "rgba(7,133,249,.08)",
                  pointBackgroundColor: "#0785f9",
                  pointRadius: 2,
                  borderWidth: 1.8,
                  tension: .22,
                  fill: true,
                },
                {
                  label: "Consultation Confirmed",
                  data: [25, 26, 28, 29, 30, 31, 33],
                  borderColor: "#635bff",
                  backgroundColor: "transparent",
                  pointBackgroundColor: "#635bff",
                  pointRadius: 0,
                  borderWidth: 1.5,
                  borderDash: [3, 3],
                  tension: .2,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              interaction: { intersect: false, mode: "index" },
              plugins: { legend: { display: false } },
              scales: {
                x: { grid: { display: false }, border: { color: "#a9b5c5" }, ticks: { maxRotation: 0, font: { size: 9 }, color: "#718098" } },
                y: { min: 0, max: 60, grid: { color: "#edf1f6" }, border: { display: false }, ticks: { stepSize: 15, font: { size: 9 }, color: "#718098" } },
              },
            },
          }),
          new Chart(document.getElementById("doctorProposalAcceptanceChart"), {
            type: "doughnut",
            data: {
              labels: ["Confirmed", "Awaiting", "Declined / Expired"],
              datasets: [{ data: [182, 88, 50], backgroundColor: ["#0785f9", "#635bff", "#ff922e"], borderWidth: 0, hoverOffset: 2 }],
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { display: false } } },
          }),
          new Chart(document.getElementById("doctorRequestTypeChart"), {
            type: "doughnut",
            data: {
              labels: ["Instant Teleconsult", "Second Opinion", "Specialist Review", "Post op Check"],
              datasets: [{ data: [128, 104, 54, 34], backgroundColor: ["#0785f9", "#635bff", "#00c7aa", "#7257e8"], borderWidth: 0, hoverOffset: 2 }],
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { display: false } } },
          }),
          new Chart(document.getElementById("doctorBidChiefComplaintsChart"), {
            type: "bar",
            data: {
              labels: ["Viral Fever & Infection", "Diabetes & Metabolic Care", "Cardiac Review", "Pediatric Consult", "Dermatology"],
              datasets: [{ data: [145, 98, 64, 46, 30], backgroundColor: "#0785f9", borderRadius: 5, barThickness: 18 }],
            },
            options: {
              indexAxis: "y",
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false }, tooltip: { enabled: false } },
              scales: {
                x: { beginAtZero: true, max: 150, grid: { display: false }, border: { display: false }, ticks: { stepSize: 30, font: { size: 9 }, color: "#718098" } },
                y: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 9 }, color: "#718098" } },
              },
            },
          }),
          new Chart(document.getElementById("doctorQuoteConversionChart"), {
            type: "line",
            data: {
              labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
              datasets: [{
                label: "Current Period",
                data: [29, 32, 36, 38],
                borderColor: "#0785f9",
                backgroundColor: "transparent",
                pointBackgroundColor: "#0785f9",
                pointRadius: [2, 0, 0, 2],
                borderWidth: 1.8,
                tension: .18,
              }],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: {
                x: { grid: { display: false }, border: { color: "#a9b5c5" }, ticks: { font: { size: 9 }, color: "#718098" } },
                y: { min: 0, max: 50, grid: { color: "#edf1f6" }, border: { display: false }, ticks: { stepSize: 10, callback: (value) => `${value}%`, font: { size: 9 }, color: "#718098" } },
              },
            },
          }),
        ];
        bidsViewInitialized = true;
      }

      bidsCharts.forEach(function (chart) { chart.resize(); });
    }

    new Chart(document.getElementById("doctorConsultationRevenueChart"), {
      type: "line",
      data: {
        labels: ["01 Jul", "05 Jul", "11 Jul", "14 Jul", "18 Jul", "19 Jul", "22 Jul"],
        datasets: [
          {
            label: "Gross Revenue",
            data: [72, 75, 79, 81, 84, 87, 91],
            borderColor: "#0785f9",
            backgroundColor: "rgba(7,133,249,.08)",
            pointBackgroundColor: "#0785f9",
            pointRadius: 2,
            borderWidth: 2,
            tension: .25,
            fill: true,
          },
          {
            label: "Net Payout",
            data: [65, 66, 69, 69, 71, 72, 73],
            borderColor: "#635bff",
            backgroundColor: "transparent",
            pointBackgroundColor: "#635bff",
            pointRadius: 0,
            borderWidth: 1.7,
            borderDash: [3, 3],
            tension: .2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: { legend: { display: false }, tooltip: { enabled: true } },
        scales: {
          x: {
            grid: { display: false },
            border: { color: "#a9b5c5" },
            ticks: { maxRotation: 0, font: { size: 9 }, color: "#718098" },
          },
          y: {
            min: 0,
            max: 100,
            grid: { color: "#edf1f6" },
            border: { display: false },
            ticks: { stepSize: 25, callback: currencyTick, font: { size: 9 }, color: "#718098" },
          },
        },
      },
    });

    new Chart(document.getElementById("doctorRevenueModeChart"), {
      type: "doughnut",
      data: {
        labels: ["In Clinic OPD", "Video Consult", "Follow Up Visit", "Home Visit"],
        datasets: [{
          data: [265430, 144780, 48280, 24130],
          backgroundColor: ["#0785f9", "#635bff", "#21c85e", "#10b981"],
          borderWidth: 0,
          hoverOffset: 2,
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
              label: (context) => `${context.label}: ₹${Number(context.raw).toLocaleString("en-IN")}`,
            },
          },
        },
      },
    });

    new Chart(document.getElementById("doctorRevenueSpecialtiesChart"), {
      type: "bar",
      data: {
        labels: ["General Consultation", "Cardiac & BP Care", "Diabetes Follow Up", "Diabetes Follow Up"],
        datasets: [{
          data: [250, 175, 125, 125],
          backgroundColor: "#0785f9",
          borderRadius: 5,
          barThickness: 23,
        }],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `₹${context.raw}k` } },
        },
        scales: {
          x: {
            beginAtZero: true,
            max: 250,
            grid: { display: false },
            border: { display: false },
            ticks: { stepSize: 50, callback: currencyTick, font: { size: 9 }, color: "#718098" },
          },
          y: {
            grid: { display: false },
            border: { display: false },
            ticks: { font: { size: 9 }, color: "#718098" },
          },
        },
      },
    });

    new Chart(document.getElementById("doctorPayoutRefundChart"), {
      type: "line",
      data: {
        labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
        datasets: [
          {
            label: "Net Payout",
            data: [80, 75, 96, 95],
            borderColor: "#0785f9",
            backgroundColor: "transparent",
            pointBackgroundColor: "#0785f9",
            pointRadius: [3, 0, 0, 3],
            borderWidth: 1.8,
            tension: .4,
          },
          {
            label: "Refunds",
            data: [44, 52, 50, 62],
            borderColor: "#718098",
            backgroundColor: "transparent",
            pointRadius: 0,
            borderWidth: 1.3,
            borderDash: [3, 3],
            tension: .35,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ₹${context.parsed.y}k` } } },
        scales: {
          x: {
            grid: { display: false },
            border: { color: "#a9b5c5" },
            ticks: { font: { size: 9 }, color: "#718098" },
          },
          y: {
            min: 0,
            max: 120,
            grid: { color: "#edf1f6" },
            border: { display: false },
            ticks: { stepSize: 20, callback: currencyTick, font: { size: 9 }, color: "#718098" },
          },
        },
      },
    });
  })();
