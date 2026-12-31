const csrftoken = document
  .querySelector('meta[name="csrf-token"]')
  .getAttribute("content");

$(document).ready(function () {
  // 1 variable with multiple theme colors
  const themeColors = {
    customers: "vivid-orange",
    Advertiser: "living-coral",
    NGO: "violet-sky",
    pharmacy: "light-sea-green",
    client: "dark-blue",
  };

  // Get the current path
  const path = window.location.pathname;

  // Default color
  let selectedColor = "#F79E1B";
  let bgColor;

  // Loop and match theme by keyword in path
  $.each(themeColors, function (keyword, color) {
    if (path.includes(keyword)) {
      selectedColor = color;
      bgColor =
        selectedColor == "vivid-orange"
          ? "#F79E1B"
          : selectedColor == "living-coral"
            ? "#FF6F61"
            : selectedColor == "light-sea-green"
              ? "#3AAFA9"
              : selectedColor == "dark-blue"
                ? "#123456"
                : "#6B79F5";
      return false;
    }
  });

  $(".bookmark-fill").click(function () {
    $(this).addClass(`material-filled text-${selectedColor}`);
  });
  document.documentElement.style.setProperty("--radio-border-color", bgColor);
  document.documentElement.style.setProperty("--radio-fill-color", bgColor);
  // Common chart options function
  function getChartOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: true,
          yAlign: "bottom",
          backgroundColor: "#3AAFA9",
          displayColors: true,
          callbacks: {
            title: () => "",
            label: function (tooltipItem) {
              return `${tooltipItem.dataset.label}: ${tooltipItem.raw}`;
            },
          },
        },
      },
      scales: {
        x: { title: { display: false } },
        yLeft: {
          type: "linear",
          position: "left",
          beginAtZero: true,
          min: 0,
          max: 800,
          ticks: { stepSize: 200 },
        },
        yRight: {
          type: "linear",
          position: "right",
          beginAtZero: true,
          min: 0,
          max: 800,
          ticks: { display: false },
          grid: { drawOnChartArea: false },
        },
      },
    };
  }

  // Initialize chart helper
  function initChart(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (canvas) {
      return new Chart(canvas.getContext("2d"), config);
    }
    return null;
  }

  //  Pharmacy Home Page Chart
  const pharmacyChart = initChart("pharmacyChart", {
    type: "line",
    data: {
      labels: ["0", "1", "2", "3", "4", "5", "6", "7"],
      datasets: [
        {
          label: "Total Revenue",
          data: [600, 400, 590, 650, 800, 400, 160, 570],
          borderColor: "#5182E3",
          borderWidth: 2,
          tension: 0,
          yAxisID: "yLeft",
          pointRadius: 3,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#5182E3",
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: "#5182E3",
        },
        {
          label: "Total Enquiries",
          data: [600, 700, 300, 250, 200, 600, 180, 700],
          borderColor: "#FFA500",
          borderWidth: 2,
          tension: 0,
          yAxisID: "yRight",
          pointRadius: 3,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#FFA500",
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: "#FFA500",
        },
        {
          label: "Points Earned",
          data: [0, 580, 170, 560, 410, 401, 70, 160],
          borderColor: "#3AAFA9",
          borderWidth: 2,
          tension: 0,
          yAxisID: "yRight",
          pointRadius: 3,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#3AAFA9",
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: "#3AAFA9",
        },
      ],
    },
    options: getChartOptions(),
  });

  //End Customers Home Page Chart
  const customersChart = initChart("customersChart", {
    type: "line",
    data: {
      labels: ["0", "1", "2", "3", "4", "5", "6", "7"],
      datasets: [
        {
          label: "Bill Amount",
          data: [600, 400, 590, 650, 800, 400, 160, 570],
          borderColor: "#5182E3",
          borderWidth: 2,
          tension: 0,
          yAxisID: "yLeft",
          pointRadius: 3,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#5182E3",
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: "#5182E3",
        },
        {
          label: "Purchases Amount",
          data: [600, 700, 300, 250, 200, 600, 180, 700],
          borderColor: "#F79E1B",
          borderWidth: 2,
          tension: 0,
          yAxisID: "yRight",
          pointRadius: 3,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#F79E1B",
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: "#F79E1B",
        },
        {
          label: "Points Earned",
          data: [0, 580, 170, 560, 410, 401, 70, 160],
          borderColor: "#3AAFA9",
          borderWidth: 2,
          tension: 0,
          yAxisID: "yRight",
          pointRadius: 3,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#3AAFA9",
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: "#3AAFA9",
        },
      ],
    },
    options: getChartOptions(),
  });

  // Register as Advertiser Home Page Chart
  // const advertiserChart = initChart("advertiserChart", {
  //   type: "line",
  //   data: {
  //     labels: ["0", "1", "2", "3", "4", "5", "6", "7"],
  //     datasets: [
  //       {
  //         label: "Total Coupons",
  //         data: [600, 400, 590, 650, 800, 400, 160, 570],
  //         borderColor: "#5182E3",
  //         borderWidth: 2,
  //         tension: 0,
  //         yAxisID: "yLeft",
  //         pointRadius: 3,
  //         pointBackgroundColor: "#FFFFFF",
  //         pointBorderColor: "#5182E3",
  //         pointHoverRadius: 5,
  //         pointHoverBackgroundColor: "#FFFFFF",
  //         pointHoverBorderColor: "#5182E3",
  //       },
  //       {
  //         label: "Total Redemptions",
  //         data: [600, 700, 300, 250, 200, 600, 180, 700],
  //         borderColor: "#FF6F61",
  //         borderWidth: 2,
  //         tension: 0,
  //         yAxisID: "yRight",
  //         pointRadius: 3,
  //         pointBackgroundColor: "#FFFFFF",
  //         pointBorderColor: "#FF6F61",
  //         pointHoverRadius: 5,
  //         pointHoverBackgroundColor: "#FFFFFF",
  //         pointHoverBorderColor: "#FF6F61",
  //       },
  //       {
  //         label: "Active Coupons",
  //         data: [0, 580, 170, 560, 410, 401, 70, 160],
  //         borderColor: "#3AAFA9",
  //         borderWidth: 2,
  //         tension: 0,
  //         yAxisID: "yRight",
  //         pointRadius: 3,
  //         pointBackgroundColor: "#FFFFFF",
  //         pointBorderColor: "#3AAFA9",
  //         pointHoverRadius: 5,
  //         pointHoverBackgroundColor: "#FFFFFF",
  //         pointHoverBorderColor: "#3AAFA9",
  //       },
  //     ],
  //   },
  //   options: getChartOptions(),
  // });

  //Register as NGO Owner Home Page Chart
  // const ngoChart = initChart("ngoChart", {
  //   type: "line",
  //   data: {
  //     labels: ["0", "1", "2", "3", "4", "5", "6", "7"],
  //     datasets: [
  //       {
  //         label: "Total Post",
  //         data: [600, 400, 590, 650, 800, 400, 160, 570],
  //         borderColor: "#6B79F5",
  //         borderWidth: 2,
  //         tension: 0,
  //         yAxisID: "yLeft",
  //         pointRadius: 3,
  //         pointBackgroundColor: "#FFFFFF",
  //         pointBorderColor: "#6B79F5",
  //         pointHoverRadius: 5,
  //         pointHoverBackgroundColor: "#FFFFFF",
  //         pointHoverBorderColor: "#6B79F5",
  //       },
  //       {
  //         label: "Total Views",
  //         data: [600, 700, 300, 250, 200, 600, 180, 700],
  //         borderColor: "#6B79F5",
  //         borderWidth: 2,
  //         tension: 0,
  //         yAxisID: "yRight",
  //         pointRadius: 3,
  //         pointBackgroundColor: "#FFFFFF",
  //         pointBorderColor: "#6B79F5",
  //         pointHoverRadius: 5,
  //         pointHoverBackgroundColor: "#FFFFFF",
  //         pointHoverBorderColor: "#6B79F5",
  //       },
  //       {
  //         label: "Target Donation",
  //         data: [0, 580, 170, 560, 410, 401, 70, 160],
  //         borderColor: "#6B79F5",
  //         borderWidth: 2,
  //         tension: 0,
  //         yAxisID: "yRight",
  //         pointRadius: 3,
  //         pointBackgroundColor: "#FFFFFF",
  //         pointBorderColor: "#6B79F5",
  //         pointHoverRadius: 5,
  //         pointHoverBackgroundColor: "#FFFFFF",
  //         pointHoverBorderColor: "#6B79F5",
  //       },
  //       {
  //         label: "Donation Received",
  //         data: [400, 500, 800, 290, 700, 200, 580, 300],
  //         borderColor: "#3AAFA9",
  //         borderWidth: 2,
  //         tension: 0,
  //         yAxisID: "yRight",
  //         pointRadius: 3,
  //         pointBackgroundColor: "#FFFFFF",
  //         pointBorderColor: "#3AAFA9",
  //         pointHoverRadius: 5,
  //         pointHoverBackgroundColor: "#FFFFFF",
  //         pointHoverBorderColor: "#3AAFA9",
  //       },
  //     ],
  //   },
  //   options: getChartOptions(),
  // });

  //Custom Legend Working Code
  const charts = [
    {
      chart: pharmacyChart,
      legendId: "#pharmacyCustomLegend",
      tabsId: "#pharmacytimeRangeTabs",
    },
    {
      chart: customersChart,
      legendId: "#endcustomersCustomLegend",
      tabsId: "#endcustomerstimeRangeTabs",
    },
    // {
    //   chart: advertiserChart,
    //   legendId: "#advertiserCustomLegend",
    //   tabsId: "#advertisertimeRangeTabs",
    // },
    // {
    //   chart: ngoChart,
    //   legendId: "#ngoCustomLegend",
    //   tabsId: "#ngotimeRangeTabs",
    // },
  ];
  charts.forEach(({ chart, legendId, tabsId }) => {
    $(`${legendId} .legend-checkbox`).on("change", function () {
      const datasetIndex = $(this).data("index");
      const visible = $(this).is(":checked");
      chart.setDatasetVisibility(datasetIndex, visible);
      chart.update();
    });

    // Time Range Tabs
    $("[data-active-class] p").click(function () {
      const $section = $(this).closest("[data-active-class]");
      const activeClass = $section.data("active-class");

      $section.find("p").removeClass(activeClass);
      $(this).addClass(activeClass);
    });
  });

  // Calendar [Pharmacy,Register as Advertiser,Register as NGO Owner Sections]
  $(".calendar-container").each(function () {
    const $root = $(this);
    const highlightColor = $root.data("color");

    const $label = $root.find("#monthYearLabel");
    const $dropdown = $root.find("#dropdownContent");
    const $calendarDays = $root.find("#calendarDays");
    const $prevBtn = $root.find("#prevMonth");
    const $nextBtn = $root.find("#nextMonth");
    const $dropdownToggle = $root.find("#monthYearDropdown");

    const today = new Date();
    let currentMonth = today.getMonth();
    let currentYear = today.getFullYear();

    const monthNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    function updateMonthYearLabel() {
      $label.text(`${monthNames[currentMonth]} ${currentYear}`);
    }

    function generateMonthYearDropdown() {
      let options = "";
      for (let y = currentYear - 20; y <= currentYear + 10; y++) {
        for (let m = 0; m < 12; m++) {
          options += `<div class="px-3 py-2 hover:bg-gray-200 cursor-pointer" data-month="${m}" data-year="${y}">
          ${monthNames[m]} ${y}
        </div>`;
        }
      }
      $dropdown.html(options);
    }

    function getEventsForDate(dateStr) {
      // Use the global calendar events from backend instead of hardcoded data
      if (window.calendarEvents && window.calendarEvents[dateStr]) {
        return window.calendarEvents[dateStr];
      }
      return [];
    }

    function renderCalendar() {
      $calendarDays.empty();
      dayNames.forEach((day) => {
        $calendarDays.append(
          `<div class="font-semibold text-sm text-gray-700 mt-auto">${day}</div>`,
        );
      });
      $calendarDays.append(
        `<div class="col-span-7"><hr class="border-t border-gray-300 my-2" /></div>`,
      );

      const firstDay = new Date(currentYear, currentMonth, 1).getDay();
      const startDay = firstDay === 0 ? 6 : firstDay - 1;
      const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

      for (let i = 0; i < startDay; i++) {
        $calendarDays.append("<div></div>");
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const isToday =
          day === today.getDate() &&
          currentMonth === today.getMonth() &&
          currentYear === today.getFullYear();

        const baseClasses = `aspect-square w-full h-10 flex flex-col gap-1 pl-2  items-start rounded-lg text-sm font-medium border border-gray-300 cursor-pointer transition`;

        const dateClass = isToday
          ? `bg-${highlightColor} text-white`
          : `hover:bg-${highlightColor} hover:text-white`;

        const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(
          2,
          "0",
        )}-${String(day).padStart(2, "0")}`;
        const events = getEventsForDate(dateStr);
        let eventsHtml = "";

        // Show event indicators for each event with their individual colors
        events.forEach((event) => {
          const eventColor = event.color || `bg-${highlightColor}`;
          console.log("Event:", event.name, "Color:", eventColor); // Debug log
          eventsHtml += `
          <div class="h-2 w-2 rounded-full ${eventColor}" style="background-color: ${getColorValue(eventColor)};"></div>          
        `;
        });

        $calendarDays.append(`
        <div class="${baseClasses} ${dateClass}" data-date="${dateStr}">
          ${day}
          ${eventsHtml}
        </div>
      `);
      }

      updateMonthYearLabel();
    }

    $root
      .find(".bg-light-sea-green")
      .removeClass("bg-light-sea-green")
      .addClass(`bg-${highlightColor}`);

    $calendarDays.on("click", "div[data-date]", function (e) {
      e.stopPropagation(); // Prevent document click from firing immediately

      // Remove any existing event display first
      $(".event-display").remove();

      const dateStr = $(this).data("date");
      const events = getEventsForDate(dateStr);

      if (events.length > 0) {
        // Position the popup relative to the clicked date cell
        let eventsHtml =
          '<div class="event-display absolute z-10 mt-2 p-2 bg-white border border-gray-300 rounded shadow-lg">';

        events.forEach((event) => {
          eventsHtml += `<div class="text-sm text-gray-700 whitespace-nowrap">• ${event.name} at ${event.time}</div>`;
        });

        eventsHtml += "</div>";

        $(this).append(eventsHtml);
      }
    });

    $dropdownToggle.on("click", function (e) {
      e.stopPropagation();
      $dropdown.toggle();
    });

    $dropdown.on("click", "div", function () {
      currentMonth = +$(this).data("month");
      currentYear = +$(this).data("year");
      $dropdown.hide();
      renderCalendar();
    });

    $prevBtn.on("click", function () {
      currentMonth--;
      if (currentMonth < 0) {
        currentMonth = 11;
        currentYear--;
      }
      renderCalendar();
    });

    $nextBtn.on("click", function () {
      currentMonth++;
      if (currentMonth > 11) {
        currentMonth = 0;
        currentYear++;
      }
      renderCalendar();
    });

    $(document).on("click", function (e) {
      if (
        !$dropdownToggle.is(e.target) &&
        $dropdownToggle.has(e.target).length === 0
      ) {
        $dropdown.hide();
      }

      // Close event display on outside click
      if (
        !$(e.target).closest(".event-display").length &&
        !$(e.target).closest("div[data-date]").length
      ) {
        $(".event-display").remove();
      }
    });

    generateMonthYearDropdown();
    renderCalendar();
  });

  //   //Enquirers Map on Pharmacy Home Page
  //   function initMap(){
  //   const map = L.map("map").setView([28.6139, 77.209], 10);
  //   L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  //     attribution:
  //       '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  //   }).addTo(map);
  //   if (navigator.geolocation) {
  //     navigator.geolocation.getCurrentPosition(
  //       function (position) {
  //         const lat = position.coords.latitude;
  //         const lng = position.coords.longitude;
  //         map.setView([lat, lng], 13);
  //         L.marker([lat, lng]).addTo(map).bindPopup("You are here").openPopup();
  //       },
  //       function () {
  //         toastr.error('Geolocation permission denied. Showing default location.');
  //       }
  //     );
  //   } else {
  //     toastr.error('Geolocation not supported by your browser.');
  //   }
  //   const enquirerData = [
  //     { lat: 18.5308, lng: 73.8476, count: 5 },
  //     { lat: 18.509, lng: 73.8077, count: 15 },
  //     { lat: 18.5913, lng: 73.7386, count: 25 },
  //     { lat: 18.5989, lng: 73.7705, count: 8 },
  //     { lat: 18.4966, lng: 73.9489, count: 20 },

  //     { lat: 19.1197, lng: 72.8468, count: 5 },
  //     { lat: 19.0184, lng: 72.8436, count: 15 },
  //     { lat: 19.2183, lng: 72.9781, count: 25 },
  //   ];
  //   enquirerData.forEach((data) => {
  //     const color = "#3AAFA9";
  //     L.circleMarker([data.lat, data.lng], {
  //       radius: data.count * 0.8,
  //       color: color,
  //       fillColor: color,
  //       fillOpacity: 0.5,
  //     }).addTo(map);
  //     L.marker([data.lat, data.lng], {
  //       icon: L.divIcon({
  //         className: "custom-label",
  //         html: `<div style="color: black; font-weight: bold; font-size: 12px; text-align:center;">${data.count}</div>`,
  //         iconSize: [20, 20],
  //         iconAnchor: [10, 10],
  //       }),
  //       interactive: false,
  //     }).addTo(map);
  //   });

  //   }
  //   if (document.getElementById("map")) {
  //   initMap();
  // }

  //Date and Location of User on  Home Page of All Sections
    const now = new Date();
    const formattedDate = now.toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
    });
    $("#date").text(formattedDate);

    const hasProfileLocation = $("#location-text").data("profile-location") === true;

    if (hasProfileLocation) {
        console.log("Using profile location");
    } else if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
            function (position) {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                const apiKey = "YOUR_OPENCAGE_API_KEY";
                const apiUrl = `https://api.opencagedata.com/geocode/v1/json?q=${lat}+${lng}&key=${apiKey}`;

                $.get(apiUrl, function (data) {
                    if (data.results && data.results.length > 0) {
                        const components = data.results[0].components;
                        const city = components.city || components.town || components.village || components.county || "Unknown City";
                        const country = components.country || "";
                        const locationText = `${city}, ${country}`;

                        $("#location-text").text(locationText);
                        $("#user-location-text").text(locationText);
                    } else {
                        $("#location-text").text("Location not found.");
                    }
                }).fail(function () {
                    $("#location-text").text("Failed to fetch city name.");
                });
            },
            function (error) {
                console.error("Geolocation error:", error.message);
                $("#location-text").text("Unable to retrieve location.");
            },
            {
                enableHighAccuracy: false,
                timeout: 10000,
                maximumAge: 300000
            }
        );
    } else {
        $("#location-text").text("Geolocation is not supported by your browser.");
    }

  //End-customers Calendar
  function initCustomerCalendar() {
    let today = new Date();
    let currentMonth = today.getMonth();
    let currentYear = today.getFullYear();

    function generateMonthYearDropdown() {
      const monthNames = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ];
      let options = "";
      for (let y = currentYear - 50; y <= currentYear + 10; y++) {
        for (let m = 0; m < 12; m++) {
          options += `<div class="px-3 py-2 hover:bg-gray-200 cursor-pointer" data-month="${m}" data-year="${y}">
                    ${monthNames[m]} ${y}
                </div>`;
        }
      }
      $("#dropdownContent").html(options);
      updateMonthYearLabel();
    }

    function updateMonthYearLabel() {
      const monthNames = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ];
      $("#monthYearLabel").text(`${monthNames[currentMonth]} ${currentYear}`);
    }

    function renderCalendar(month, year) {
      $("#calendarDays").empty();
      const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const firstDay = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();

      for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dayOfWeek = date.getDay();
        const dateStr = `${year}-${month + 1}-${day}`;
        const isToday =
          day === today.getDate() &&
          month === today.getMonth() &&
          year === today.getFullYear();

        let classNames = `calendar-date cursor-pointer p-2 rounded-full font-semibold h-10 w-10 bg-lightest-gray 
          ${
            isToday
              ? "bg-vivid-orange text-white today"
              : "hover:bg-vivid-orange hover:text-white"
          }`;

        $("#calendarDays").append(`
            <div class="calendar-day flex flex-col items-center justify-center gap-1" data-date="${dateStr}">
              <div class="${classNames} day-circle">${day}</div>
              <div>${dayNames[dayOfWeek]}</div>
            </div>
            `);
        $(document).on("click", ".calendar-day", function () {
          $(".calendar-day .day-circle").removeClass(
            "bg-vivid-orange text-white",
          );
          $(this).find(".day-circle").addClass("bg-vivid-orange text-white");
        });
      }

      updateMonthYearLabel();
    }

    $("#monthYearDropdown").click(() => $("#dropdownContent").toggle());

    $(document).on("click", "#dropdownContent div", function () {
      currentMonth = $(this).data("month");
      currentYear = $(this).data("year");
      $("#dropdownContent").hide();
      renderCalendar(currentMonth, currentYear);
    });

    $(document).click(function (e) {
      if (!$(e.target).closest("#monthYearDropdown").length) {
        $("#dropdownContent").hide();
      }
    });

    generateMonthYearDropdown();
    renderCalendar(currentMonth, currentYear);
  }
  if (document.getElementById("customer-calendar")) {
    initCustomerCalendar();
  }

  //Client company dashboard calendar
  function initClientCalendar() {
    $(".client-calendar-container").each(function () {
      const $root = $(this);
      const highlightColor = $root.data("color");

      const $label = $root.find("#monthYearLabel");
      const $dropdown = $root.find("#dropdownContent");
      const $calendarDays = $root.find("#calendarDays");
      const $prevBtn = $root.find("#prevMonth");
      const $nextBtn = $root.find("#nextMonth");
      const $dropdownToggle = $root.find("#monthYearDropdown");

      const today = new Date();
      let currentMonth = today.getMonth();
      let currentYear = today.getFullYear();

      const monthNames = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ];
      const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

      // Example event data
      const calendarEvents = [
        { date: "2025-06-01", text: "PF Deposit", color: "bg-slate-blue" },
        { date: "2025-06-15", text: "ESI", color: "bg-green" },
        { date: "2025-06-21", text: "GST", color: "bg-strong-red" },
        { date: "2025-06-29", text: "INCOME TAX", color: "bg-vivid-orange" },
        { date: "2025-06-06", text: "PF Deposit", color: "bg-slate-blue" },
        { date: "2025-06-12", text: "ESI", color: "bg-green" },
        { date: "2025-06-27", text: "GST", color: "bg-strong-red" },
        { date: "2025-06-31", text: "INCOME TAX", color: "bg-vivid-orange" },
        { date: "2025-06-03", text: "PF Deposit", color: "bg-slate-blue" },
        { date: "2025-06-05", text: "ESI", color: "bg-green" },
        { date: "2025-06-09", text: "GST", color: "bg-strong-red" },
        { date: "2025-06-23", text: "INCOME TAX", color: "bg-vivid-orange" },
      ];

      function updateMonthYearLabel() {
        $label.text(`${monthNames[currentMonth]} ${currentYear}`);
      }

      function generateMonthYearDropdown() {
        let options = "";
        for (let y = currentYear - 20; y <= currentYear + 10; y++) {
          for (let m = 0; m < 12; m++) {
            options += `<div class="px-3 py-2 hover:bg-gray-200 cursor-pointer" data-month="${m}" data-year="${y}">
          ${monthNames[m]} ${y}
        </div>`;
          }
        }
        $dropdown.html(options);
      }

      function getEventsForDate(dateStr) {
        return calendarEvents.filter((event) => event.date === dateStr);
      }

      function renderCalendar() {
        $calendarDays.empty();
        dayNames.forEach((day) => {
          $calendarDays.append(
            `<div class="font-semibold text-sm text-gray-700">${day}</div>`,
          );
        });
        $calendarDays.append(
          `<div class="col-span-7"><hr class="border-t border-gray-300 my-2" /></div>`,
        );

        const firstDay = new Date(currentYear, currentMonth, 1).getDay();
        const startDay = firstDay === 0 ? 6 : firstDay - 1;
        const daysInMonth = new Date(
          currentYear,
          currentMonth + 1,
          0,
        ).getDate();

        for (let i = 0; i < startDay; i++) {
          $calendarDays.append("<div></div>");
        }

        for (let day = 1; day <= daysInMonth; day++) {
          const isToday =
            day === today.getDate() &&
            currentMonth === today.getMonth() &&
            currentYear === today.getFullYear();

          const baseClasses = `aspect-square w-full h-10 flex flex-col gap-1 pl-0.5 items-start rounded-lg text-sm font-medium border border-gray-300 cursor-pointer transition`;

          const dateClass = isToday
            ? `bg-${highlightColor} text-white`
            : `hover:bg-${highlightColor} hover:text-white`;

          const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(
            2,
            "0",
          )}-${String(day).padStart(2, "0")}`;
          const events = getEventsForDate(dateStr);
          let eventsHtml = "";

          events.forEach((event) => {
            eventsHtml += `
          <div class="flex items-center gap-1">
            <div class="h-2 w-2 rounded-full ${event.color}"></div>
            <span class="text-[8px] text-left">${event.text}</span>
          </div>
        `;
          });

          $calendarDays.append(`
        <div class="${baseClasses} ${dateClass}" data-date="${dateStr}">
          ${day}
          ${eventsHtml}
        </div>
      `);
        }

        updateMonthYearLabel();
      }

      $root
        .find(".bg-light-sea-green")
        .removeClass("bg-light-sea-green")
        .addClass(`bg-${highlightColor}`);

      $dropdownToggle.on("click", function (e) {
        e.stopPropagation();
        $dropdown.toggle();
      });

      $dropdown.on("click", "div", function () {
        currentMonth = +$(this).data("month");
        currentYear = +$(this).data("year");
        $dropdown.hide();
        renderCalendar();
      });

      $prevBtn.on("click", function () {
        currentMonth--;
        if (currentMonth < 0) {
          currentMonth = 11;
          currentYear--;
        }
        renderCalendar();
      });

      $nextBtn.on("click", function () {
        currentMonth++;
        if (currentMonth > 11) {
          currentMonth = 0;
          currentYear++;
        }
        renderCalendar();
      });

      $(document).on("click", function (e) {
        if (
          !$dropdownToggle.is(e.target) &&
          $dropdownToggle.has(e.target).length === 0
        ) {
          $dropdown.hide();
        }
      });

      generateMonthYearDropdown();
      renderCalendar();
    });
  }
  if (document.getElementById("client-calendar")) {
    initClientCalendar();
  }

  //Select Patient Dropdown on End Customers Home Page
  $(".dropdown-btn")
    .not(".points-history .dropdown-btn")
    .on("click", function () {
      $(this).siblings(".dropdown-option").toggleClass("hidden");
    });
  $(".dropdown-option .option-item").on("click", function () {
    const selectedOption = $(this).text();
    $(this)
      .closest(".dropdown")
      .find(".dropdown-btn span.block")
      .text(selectedOption);
    $(this).closest(".dropdown-option").addClass("hidden");
  });
  $(document).on("click", function (e) {
    if (!$(e.target).closest(".dropdown").length) {
      $(".dropdown-option").addClass("hidden");
    }
  });

  $(".add-event-btn").on("click", function () {
    $(".event-calendar").removeClass("hidden");
  });

  function initEventCalendar() {
    $(".event-calendar-container").each(function () {
      const $root = $(this);
      const highlightColor = $root.data("color");

      const $label = $root.find("#monthYearLabel");
      const $dropdown = $root.find("#dropdownContent");
      const $calendarDays = $root.find("#calendarDays");
      const $prevBtn = $root.find("#prevMonth");
      const $nextBtn = $root.find("#nextMonth");
      const $dropdownToggle = $root.find("#monthYearDropdown");

      const today = new Date();
      let currentMonth = today.getMonth();
      let currentYear = today.getFullYear();

      const monthNames = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ];
      const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

      // Example event data

      function updateMonthYearLabel() {
        $label.text(`${monthNames[currentMonth]} ${currentYear}`);
      }

      function generateMonthYearDropdown() {
        let options = "";
        for (let y = currentYear - 20; y <= currentYear + 10; y++) {
          for (let m = 0; m < 12; m++) {
            options += `<div class="px-3 py-2 hover:bg-gray-200 cursor-pointer" data-month="${m}" data-year="${y}">
          ${monthNames[m]} ${y}
        </div>`;
          }
        }
        $dropdown.html(options);
      }

      function renderCalendar() {
        $calendarDays.empty();
        dayNames.forEach((day) => {
          $calendarDays.append(
            `<div class="font-semibold text-sm text-smoke-gray">${day}</div>`,
          );
        });

        const firstDay = new Date(currentYear, currentMonth, 1).getDay();
        const startDay = firstDay === 0 ? 6 : firstDay - 1;
        const daysInMonth = new Date(
          currentYear,
          currentMonth + 1,
          0,
        ).getDate();

        for (let i = 0; i < startDay; i++) {
          $calendarDays.append("<div></div>");
        }

        for (let day = 1; day <= daysInMonth; day++) {
          const isToday =
            day === today.getDate() &&
            currentMonth === today.getMonth() &&
            currentYear === today.getFullYear();

          const baseClasses = `cursor-pointer foNT-normal text-xl text-jet-black relative p-0.5`;

          const dateClass = isToday
            ? `text-${highlightColor}`
            : isToday
              ? `text-${highlightColor}`
              : `hover:text-${highlightColor}`;

          const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(
            2,
            "0",
          )}-${String(day).padStart(2, "0")}`;

          // Check if there are events for this date
          const eventsForDate = getEventsForDate(dateStr);
          const hasEvents = eventsForDate.length > 0;

          // Add event indicators for each event with their individual colors
          let eventIndicators = "";
          if (hasEvents) {
            eventsForDate.forEach((event) => {
              const eventColor = event.color || `bg-${highlightColor}`;
              console.log("Popup Event:", event.name, "Color:", eventColor); // Debug log
              eventIndicators += `<div class="w-2 h-2 ${eventColor} rounded-full mx-auto mt-1 has-tooltip" style="background-color: ${getColorValue(eventColor)};"></div>
                                  <div class="absolute py-1 px-1.5 text-start text-xs tooltip mt-1 z-50 bg-white border rounded-md border-living-coral font-normal">
                                    ${event.name} at ${event.time}
                                  </div>`;
            });
          }

          $calendarDays.append(`
        <div class="${baseClasses} ${dateClass}" data-date="${dateStr}">
          ${day}
          ${eventIndicators}
        </div>
      `);
        }
        $calendarDays.append(
          `<div class="col-span-7"><hr class="border-t border-gray-300 my-2" /></div>`,
        );
        updateMonthYearLabel();
      }
      $calendarDays.on("click", "div[data-date]", function () {
        // Remove highlight from all
        $calendarDays
          .find("div[data-date]")
          .removeClass(`text-${highlightColor}`);

        // Highlight selected one
        $(this).addClass(`text-${highlightColor}`);

        // Store selected date
        selectedDate = $(this).data("date");

        // Show events for this date if any
        // const eventsForDate = getEventsForDate(selectedDate);
        // if (eventsForDate.length > 0) {
        //   let eventsHtml = '<div class="event-display mt-2 p-2 bg-gray-100 rounded">';
        //   eventsForDate.forEach(event => {
        //     eventsHtml += `<div class="text-sm text-gray-700">• ${event.name} at ${event.time}</div>`;
        //   });
        //   eventsHtml += '</div>';

        //   // Remove any existing event display
        //   $calendarDays.find('.event-display').remove();
        //   // Add new event display
        //   $(this).append(eventsHtml);
        // }
      });

      $root
        .find(".bg-light-sea-green")
        .removeClass("bg-light-sea-green")
        .addClass(`bg-${highlightColor}`);

      $dropdownToggle.on("click", function (e) {
        e.stopPropagation();
        $dropdown.toggle();
      });

      $dropdown.on("click", "div", function () {
        currentMonth = +$(this).data("month");
        currentYear = +$(this).data("year");
        $dropdown.hide();
        renderCalendar();
      });

      $prevBtn.on("click", function () {
        currentMonth--;
        if (currentMonth < 0) {
          currentMonth = 11;
          currentYear--;
        }
        renderCalendar();
      });

      $nextBtn.on("click", function () {
        currentMonth++;
        if (currentMonth > 11) {
          currentMonth = 0;
          currentYear++;
        }
        renderCalendar();
      });

      $(document).on("click", function (e) {
        if (
          !$dropdownToggle.is(e.target) &&
          $dropdownToggle.has(e.target).length === 0
        ) {
          $dropdown.hide();
        }

        // Clear event display when clicking outside calendar days
        if (!$(e.target).closest("div[data-date]").length) {
          $calendarDays.find(".event-display").remove();
        }
      });

      generateMonthYearDropdown();
      renderCalendar();
    });
  }
  if (document.getElementById("eventCal")) {
    initEventCalendar();
  }

  function initClientCompanyChart() {
    Chart.register(ChartDataLabels);

    const ctx = document.getElementById("dataTrendsChart")?.getContext("2d");
    if (!ctx) return; // Safeguard if chart container is missing

    const dataTrendsChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels: [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "May",
          "Jun",
          "Jul",
          "Aug",
          "Sep",
          "Oct",
          "Nov",
          "Dec",
        ],
        datasets: [
          {
            label: "Monthly Data",
            data: [120, 200, 150, 80, 70, 110, 130, 130, 50, 65, 95, 110],
            backgroundColor: "#3586FC",
            borderRadius: { topLeft: 6, topRight: 6 },
            barThickness: window.innerWidth < 640 ? 10 : 30,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          datalabels: {
            anchor: "end",
            align: "end",
            color: "#A1A9BC",
            font: { weight: "normal" },
            formatter: (value) => value,
          },
        },
        scales: {
          x: {
            title: {
              display: true,
              text: "Months",
              font: { size: 14, weight: "bold", color: "#1F1F1F" },
            },
            grid: { display: false },
          },
          y: {
            title: {
              display: true,
              text: "Reports Downloaded",
              font: { size: 14, weight: "bold", color: "#1F1F1F" },
            },
            beginAtZero: true,
            grid: { display: true, drawBorder: false },
          },
        },
      },
      plugins: [ChartDataLabels],
    });

    // Handle resize
    window.addEventListener("resize", () => {
      dataTrendsChart.resize();
    });
  }
  if (document.getElementById("dataTrendsChart")) {
    initClientCompanyChart();
  }
  $(".meridian-btn").on("click", function () {
    $(".meridian-btn")
      .removeClass("bg-white text-black shadow-md active")
      .addClass("text-jet-black hover:bg-gray-200");
    $(this)
      .removeClass("text-jet-black hover:bg-gray-200")
      .addClass("bg-white text-black shadow-md active");
  });

  $(".cancelEvent-btn").on("click", function () {
    $(".event-calendar").addClass("hidden");
  });

  // Global variable to store selected date
  let selectedDate = null;

  // Function to save event
  function saveEvent() {
    const eventName = document.getElementById("event-name").value.trim();
    const eventTime = document.getElementById("start-time").value;

    if (!eventName) {
      toastr.error("Please enter an event name");
      return;
    }

    if (!selectedDate) {
      toastr.error("Please select a date");
      return;
    }

    if (!eventTime) {
      toastr.error("Please select a time");
      return;
    }

    // Prepare data for AJAX request
    const eventData = {
      name: eventName,
      date: selectedDate,
      time: eventTime,
    };

    // Send AJAX request to save event
    $.ajax({
      url: "/dashboard/save-event/",
      method: "POST",
      contentType: "application/json",
      data: JSON.stringify(eventData),
      headers: {
        "X-CSRFToken":
          $("[name=csrfmiddlewaretoken]").val() ||
          $("meta[name=csrf-token]").attr("content"),
      },
      success: function (response) {
        if (response.success) {
          toastr.success("Event saved successfully!");
          // Clear form
          document.getElementById("event-name").value = "";
          document.getElementById("start-time").value = "09:00";
          selectedDate = null;
          // Hide popup
          $(".event-calendar").addClass("hidden");
          // Refresh calendar to show new event
          loadEvents();
          loadUpcomingEvents(); // Refresh upcoming events list
        } else {
          alert("Error saving event: " + (response.error || "Unknown error"));
        }
      },
      error: function (xhr, status, error) {
        console.error("Error:", error);
        alert("Error saving event. Please try again.");
      },
    });
  }

  // Function to refresh all calendars
  function refreshAllCalendars() {
    // Re-render main calendar by re-initializing it
    $(".calendar-container").each(function () {
      const $root = $(this);
      // Force a re-render by temporarily changing the month and changing it back
      const $prevBtn = $root.find("#prevMonth");
      const $nextBtn = $root.find("#nextMonth");
      if ($prevBtn.length > 0 && $nextBtn.length > 0) {
        // Trigger a month change to force re-render
        $prevBtn.trigger("click");
        setTimeout(() => {
          $nextBtn.trigger("click");
        }, 100);
      }
    });

    // Re-render event calendar
    if (document.getElementById("eventCal")) {
      initEventCalendar();
    }
  }

  // Function to load events from backend
  function loadEvents() {
    $.ajax({
      url: "/dashboard/get-events/",
      method: "GET",
      success: function (response) {
        if (response.events) {
          // Store events globally for use in calendar rendering
          window.calendarEvents = response.events;

          // Refresh all calendars
          refreshAllCalendars();
        }
      },
      // error: function(xhr, status, error) {
      //   console.error('Error loading events:', error);
      // }
      error: function (xhr, status, error) {
        console.log(xhr.responseText);

        const container = $("#upcoming-events-container");

        if (!container.length) {
          return;
        }

        console.error("Error loading events:", error);
      },
    });
  }

  // Function to get events for a specific date
  function getEventsForDate(dateStr) {
    if (window.calendarEvents && window.calendarEvents[dateStr]) {
      return window.calendarEvents[dateStr];
    }
    return [];
  }

  // Function to convert CSS class names to actual color values
  function getColorValue(colorClass) {
    const colorMap = {
      "bg-slate-blue": "#64748b",
      "bg-strong-red": "#dc2626",
      "bg-green": "#16a34a",
      "bg-vivid-orange": "#ea580c",
      "bg-purple": "#9333ea",
      "bg-pink": "#ec4899",
      "bg-teal": "#0d9488",
      "bg-dark-blue": "#1e40af",
      "bg-dark-green": "#15803d",
      "bg-dark-purple": "#7c3aed",
      "bg-yellow": "#eab308",
      "bg-indigo": "#6366f1",
      "bg-cyan": "#0891b2",
    };
    return colorMap[colorClass] || "#64748b"; // Default to slate-blue if not found
  }

  // Function to load and display upcoming events
  function loadUpcomingEvents() {
    $.ajax({
      url: "/dashboard/get-upcoming-events/",
      method: "GET",
      success: function (response) {
        const container = $("#upcoming-events-container");
        if (container.length === 0) {
          return;
        }
        const title = container.find("h4").first(); // Keep the title
        if (!container.length) {
          return;
        }

        // Clear existing content except title
        container.find("*").not("h4").remove();

        if (response.upcoming_events && response.upcoming_events.length > 0) {
          // Add events
          response.upcoming_events.forEach(function (event) {
            const eventElement = $(`
              <div class="flex items-center gap-2">
                <span class="w-3 h-3 rounded-full" style="background-color: ${event.color_hex};"></span>
                <span class="text-gray-700">${event.name}</span>
              </div>
            `);
            container.append(eventElement);
          });
        } else {
          // Show no events message
          const noEventsElement = $(`
            <div class="flex items-center gap-2">
              <span class="text-gray-500">No upcoming events</span>
            </div>
          `);
          container.append(noEventsElement);
        }
      },
      error: function (xhr, status, error) {
        const container = $("#upcoming-events-container");
        if (!container.length) {
          return;
        }
        const title = container.find("h4").first();
        container.find("*").not("h4").remove();

        const errorElement = $(`
          <div class="flex items-center gap-2">
            <span class="text-red-500">Error loading events</span>
          </div>
        `);
        container.append(errorElement);
      },
    });
  }

  // Load events when page loads
  $(document).ready(function () {
    // Load events first, then initialize calendars
    loadEvents();
    loadUpcomingEvents();

    // Also refresh calendars after a short delay to ensure events are loaded
    setTimeout(function () {
      refreshAllCalendars();
    }, 500);
  });

  // Make saveEvent function globally available
  window.saveEvent = saveEvent;

  $('.material-symbols-outlined:contains("bookmark")').on("click", function () {
    $(this).toggleClass("material-filled text-dark-blue");
  });
});

// Register as Advertiser Home Page Chart
// document.addEventListener("DOMContentLoaded", function () {
//   fetch(getChartData)  // Use the URL pattern name
//     .then((response) => response.json())
//     .then((data) => {
//       const ctx = document.getElementById("advertiserChart").getContext("2d");

//       const chart = new Chart(ctx, {
//         type: "line",
//         data: {
//           labels: data.labels,
//           datasets: [
//             {
//               label: "Total Coupons",
//               data: data.total_coupons,
//               borderColor: "#5182E3",
//               borderWidth: 2,
//               tension: 0,
//               pointRadius: 3,
//               pointBackgroundColor: "#FFFFFF",
//               pointBorderColor: "#5182E3",
//               pointHoverRadius: 5,
//               pointHoverBackgroundColor: "#FFFFFF",
//               pointHoverBorderColor: "#5182E3",
//             },
//             {
//               label: "Total Redemptions",
//               data: data.total_redemptions,
//               borderColor: "#FF6F61",
//               borderWidth: 2,
//               tension: 0,
//               pointRadius: 3,
//               pointBackgroundColor: "#FFFFFF",
//               pointBorderColor: "#FF6F61",
//               pointHoverRadius: 5,
//               pointHoverBackgroundColor: "#FFFFFF",
//               pointHoverBorderColor: "#FF6F61",
//             },
//             {
//               label: "Active Coupons",
//               data: data.active_coupons,
//               borderColor: "#3AAFA9",
//               borderWidth: 2,
//               tension: 0,
//               pointRadius: 3,
//               pointBackgroundColor: "#FFFFFF",
//               pointBorderColor: "#3AAFA9",
//               pointHoverRadius: 5,
//               pointHoverBackgroundColor: "#FFFFFF",
//               pointHoverBorderColor: "#3AAFA9",
//             },
//           ],
//         },
//         options: {
//           responsive: true,
//           plugins: {
//             legend: {
//               position: "top",
//             },
//             title: {
//               display: true,
//               text: "Coupon Performance",
//             },
//           },
//           scales: {
//             y: {
//               beginAtZero: true,
//             },
//           },
//         },
//       });
//     });
// });

document.addEventListener("DOMContentLoaded", function () {
  const chartElement = document.getElementById("advertiserChart");

  // Only run if the canvas exists
  if (chartElement) {
    fetch(getChartData) // Use the URL pattern name
      .then((response) => response.json())
      .then((data) => {
        const ctx = chartElement.getContext("2d");

        const chart = new Chart(ctx, {
          type: "line",
          data: {
            labels: data.labels,
            datasets: [
              {
                label: "Total Coupons",
                data: data.total_coupons,
                borderColor: "#5182E3",
                borderWidth: 2,
                tension: 0,
                pointRadius: 3,
                pointBackgroundColor: "#FFFFFF",
                pointBorderColor: "#5182E3",
                pointHoverRadius: 5,
                pointHoverBackgroundColor: "#FFFFFF",
                pointHoverBorderColor: "#5182E3",
              },
              {
                label: "Total Redemptions",
                data: data.total_redemptions,
                borderColor: "#FF6F61",
                borderWidth: 2,
                tension: 0,
                pointRadius: 3,
                pointBackgroundColor: "#FFFFFF",
                pointBorderColor: "#FF6F61",
                pointHoverRadius: 5,
                pointHoverBackgroundColor: "#FFFFFF",
                pointHoverBorderColor: "#FF6F61",
              },
              {
                label: "Active Coupons",
                data: data.active_coupons,
                borderColor: "#3AAFA9",
                borderWidth: 2,
                tension: 0,
                pointRadius: 3,
                pointBackgroundColor: "#FFFFFF",
                pointBorderColor: "#3AAFA9",
                pointHoverRadius: 5,
                pointHoverBackgroundColor: "#FFFFFF",
                pointHoverBorderColor: "#3AAFA9",
              },
            ],
          },
          options: {
            responsive: true,
            plugins: {
              legend: {
                position: "top",
              },
              title: {
                display: true,
                text: "Coupon Performance",
              },
            },
            scales: {
              y: {
                beginAtZero: true,
              },
            },
          },
        });
      })
      .catch((error) => {
        console.error("Chart data fetch error:", error);
      });
  }
});

// checkbox
document.addEventListener("DOMContentLoaded", function () {
  const checkboxes = document.querySelectorAll("#ngoCustomLegend .chkGrph");

  checkboxes.forEach((checkbox) => {
    checkbox.addEventListener("change", function () {
      if (this.checked) {
        checkboxes.forEach((cb) => {
          if (cb !== this) cb.checked = false;
        });
      }
    });
  });
});

//ngo chart and filters : via checkbox , custom date filter and week-month-year wise
let originalChartData = null;
let ngoChartInstance = null;

async function fetchChartData(startDate = null, endDate = null) {
  let url = "/dashboard/ngo-graph-data/";
  if (startDate && endDate) {
    url += `?start_date=${startDate}&end_date=${endDate}`;
  }

  try {
    const res = await fetch(url);
    const data = await res.json();

    const labels = data.labels;
    const datasets = [];

    const colors = {
      "Total Post": "#6B79F5",
      "Total Views": "#FF0000",
      "Target Donation": "#FF7F50",
      "Donation Received": "#3AAFA9",
    };

    const axisMap = {
      "Total Post": "yLeft",
      "Total Views": "yRight",
      "Target Donation": "yRight",
      "Donation Received": "yRight",
    };

    Object.entries(data.datasets).forEach(([label, values]) => {
      datasets.push({
        label,
        data: values.map(Number),
        borderColor: colors[label],
        borderWidth: 2,
        tension: 0.3,
        yAxisID: axisMap[label],
        pointRadius: 3,
        pointBackgroundColor: "#fff",
        pointBorderColor: colors[label],
        pointHoverRadius: 5,
        pointHoverBackgroundColor: "#fff",
        pointHoverBorderColor: colors[label],
      });
    });

    return { labels, datasets };
  } catch (error) {
    console.error("Chart data fetch failed:", error);
    return { labels: [], datasets: [] };
  }
}

async function initDynamicNGOChart(startDate = null, endDate = null) {
  const ctx = document.getElementById("ngoChart")?.getContext("2d");
  if (!ctx) {
    // console.error("Chart canvas not found!");
    return;
  }

  const data = await fetchChartData(startDate, endDate);
  originalChartData = data;

  if (ngoChartInstance) {
    ngoChartInstance.destroy();
  }

  ngoChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: data.labels,
      datasets: data.datasets,
    },
    options: {
      responsive: true,
      interaction: {
        mode: "index",
        intersect: false,
      },
      stacked: false,
      plugins: {
        legend: { display: true },
      },
      scales: {
        yLeft: { type: "linear", position: "left" },
        yRight: {
          type: "linear",
          position: "right",
          grid: { drawOnChartArea: false },
        },
      },
    },
  });

  attachCheckboxListeners();
}

function attachCheckboxListeners() {
  const checkboxes = document.querySelectorAll(".chkGrph");
  checkboxes.forEach((chk) => {
    chk.addEventListener("change", () => {
      const selectedLabels = Array.from(checkboxes)
        .filter((c) => c.checked)
        .map((c) => c.dataset.label);

      let filteredDatasets =
        selectedLabels.length === 0
          ? originalChartData.datasets
          : originalChartData.datasets.filter((ds) =>
              selectedLabels.includes(ds.label),
            );

      ngoChartInstance.data.datasets = filteredDatasets;
      ngoChartInstance.update();
    });
  });
}

$(document).ready(function () {
  // 1. Initialize chart
  initDynamicNGOChart();

  // 2. Initialize jQuery UI datepicker
  if ($.fn.datepicker) {
    $(".ngo-custom-date").datepicker({
      dateFormat: "yy-mm-dd",
      onSelect: function (dateText) {
        console.log("Selected date:", dateText);
        initDynamicNGOChart(dateText, dateText);
      },
    });
  }

  // 3. Toggle filter dropdown
  $(".ngo-filterToggle").click(function (e) {
    e.stopPropagation();
    const $container = $(this).closest(".ngo-dropdown");
    const $dropdown = $container.find(".ngo-filterDropdown");
    $(".ngo-filterDropdown").not($dropdown).hide();
    $(".ngo-datepicker-container").hide();
    $dropdown.toggle();
  });

  // 4. Show calendar on calendar icon click
  $(".ngo-calendar-icon").click(function (e) {
    e.stopPropagation();
    const $container = $(this).closest(".ngo-dropdown");
    const $datepicker = $container.find(".ngo-datepicker-container");
    $(".ngo-datepicker-container").not($datepicker).hide();
    $datepicker.toggle();
  });

  // 5. Filter by day range (1 week, 1 month, etc.)
  $(".ngo-filterDropdown [data-filter]").click(function () {
    const days = parseInt($(this).data("filter"));
    if (days === 0) {
      // ✅ RESET clicked
      initDynamicNGOChart(); // load full data with no date filters
      $(".ngo-datepicker-container").hide(); // hide calendar if open
    } else {
      // Load based on date range
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - days + 1);

      // const format = date => date.toISOString().split('T')[0];
      const format = (date) => {
        if (!(date instanceof Date) || isNaN(date.getTime())) {
          console.log("Invalid Date:", date);

          return "";
        }

        return date.toISOString().split("T")[0];
      };
      initDynamicNGOChart(format(start), format(end));
    }

    // Hide filter dropdown after click
    $(".ngo-filterDropdown").hide();
  });

  let labCustomStartDate = "";
  let labDateRangeToast = null;

  $("#hh-date-pills [data-filter]").on("click", function () {
    const $button = $(this);
    const filter = $button.data("filter");
    if ($button.attr("aria-pressed") === "true") return;

    const $pills = $("#hh-date-pills [data-filter]");
    $pills.attr("aria-pressed", "false");
    $button.attr("aria-pressed", "true");
    $pills.removeClass("bg-white text-gray-800 shadow-sm").addClass("text-gray-500");
    $button.removeClass("text-gray-500").addClass("bg-white text-gray-800 shadow-sm");

    const labels = {
      today: "Today Bookings",
      week: "Bookings · Last 7 Days",
      month: "Bookings · This Month",
    };
    const requestLabels = {
      today: "Today Requests",
      week: "Requests · Last 7 Days",
      month: "Requests · This Month",
    };

    const url = new URL(window.location.href);
    url.searchParams.set("date_filter", filter);
    url.searchParams.set("overview_ajax", "1");
    url.searchParams.delete("start_date");
    url.searchParams.delete("end_date");

    $pills.prop("disabled", true).addClass("cursor-wait");
    $("#overview-booking-count").addClass("opacity-50");
    $("#overview-booking-breakdown").addClass("opacity-50");
    $("#overview-request-count").addClass("opacity-50");
    $("#overview-request-breakdown").addClass("opacity-50");

    fetch(url.toString(), {
      headers: { "X-Requested-With": "XMLHttpRequest" },
      credentials: "same-origin",
    })
      .then(function (response) {
        if (!response.ok) throw new Error("Overview refresh failed");
        return response.json();
      })
      .then(function (data) {
        $("#overview-booking-label").text(labels[data.date_filter] || "Bookings · Selected");
        $("#overview-booking-count").text(data.total);
        $("#overview-booking-breakdown").text(
          data.upcoming + " Upcoming · " + data.past + " Checked In · " +
          data.progress + " In Progress · " + data.completed + " Completed"
        );
        $("#overview-request-label").text(
          requestLabels[data.date_filter] || "Requests · Selected"
        );
        $("#overview-request-count").text(data.request_total);
        $("#overview-request-breakdown").text(
          data.request_new + " New · " + data.request_drafts +
          " Drafts · " + data.request_submitted + " Bids Submitted"
        );

        const pageUrl = new URL(window.location.href);
        pageUrl.searchParams.set("date_filter", filter);
        pageUrl.searchParams.delete("overview_ajax");
        pageUrl.searchParams.delete("start_date");
        pageUrl.searchParams.delete("end_date");
        window.history.replaceState({}, "", pageUrl.toString());
      })
      .catch(function () {
        $pills.attr("aria-pressed", "false");
        $button.attr("aria-pressed", "false");
        window.location.reload();
      })
      .finally(function () {
        $pills.prop("disabled", false).removeClass("cursor-wait");
        $("#overview-booking-count").removeClass("opacity-50");
        $("#overview-booking-breakdown").removeClass("opacity-50");
        $("#overview-request-count").removeClass("opacity-50");
        $("#overview-request-breakdown").removeClass("opacity-50");
      });
  });

  const $requestRows = $("#request-tabs").length
    ? $(".request-row[data-status]")
    : $();
  const $requestServiceFilter = $("#request-service-filter");
  const $requestVisitFilter = $("#request-visit-filter");
  const $requestStatusFilter = $("#request-status-filter");
  let activeRequestTab = "all";
  let requestPage = 1;
  let matchedRequestCount = 0;

  function setActiveDashboardTab($tabs, $selectedTab) {
    $tabs
      .removeClass("active text-blue-600 border-blue-600")
      .addClass("text-gray-500 border-transparent hover:text-gray-800");
    $selectedTab
      .removeClass("text-gray-500 border-transparent hover:text-gray-800")
      .addClass("active text-blue-600 border-blue-600");
  }

  function filterHospitalRequests(resetPage = true) {
    if (resetPage) requestPage = 1;
    const query = ($("#request-search").val() || "").trim().toLowerCase();
    const service = $requestServiceFilter.val() || "";
    const visit = $requestVisitFilter.val() || "";
    const status = $requestStatusFilter.val() || "";
    const pageSize = parseInt($("#request-page-size").val(), 10) || 8;
    const matchedRows = [];
    $requestRows.each(function () {
      const $row = $(this);
      const matchesTab =
        activeRequestTab === "all" ||
        $row.data("status") === activeRequestTab;
      const matchesSearch = !query || $row.text().toLowerCase().includes(query);
      const matchesService = !service || $row.data("service") === service;
      const matchesVisit = !visit || $row.data("visit") === visit;
      const matchesStatus = !status || $row.data("status") === status;
      const visible =
        matchesTab &&
        matchesSearch &&
        matchesService &&
        matchesVisit &&
        matchesStatus;
      if (visible) matchedRows.push($row);
      $row.toggleClass("hh-filter-hidden", !visible);
    });
    matchedRequestCount = matchedRows.length;

    const totalPages = Math.max(
      1,
      Math.ceil(matchedRequestCount / pageSize),
    );
    requestPage = Math.min(requestPage, totalPages);
    const startIndex = (requestPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    matchedRows.forEach(function ($row, index) {
      $row.toggleClass(
        "hh-filter-hidden",
        index < startIndex || index >= endIndex,
      );
    });

    $("#request-tabs [data-tab]").each(function () {
      const tab = $(this).data("tab");
      const count = tab === "all"
        ? $requestRows.length
        : $requestRows.filter(function () {
            return $(this).data("status") === tab;
          }).length;
      $(this).find(".hh-count").text(count);
    });
    $("#request-filter-empty").toggle(
      $requestRows.length > 0 && matchedRows.length === 0,
    );
    $("#request-showing").text(
      matchedRows.length === 0
        ? "Showing 0 of 0"
        : "Showing " + (startIndex + 1) + "–" +
          Math.min(endIndex, matchedRows.length) +
          " of " + matchedRows.length,
    );
    $("#request-page-label").text(requestPage + "/" + totalPages);
    $("#request-prev").prop("disabled", requestPage <= 1);
    $("#request-next").prop("disabled", requestPage >= totalPages);
  }

  $("#request-tabs [data-tab]").on("click", function () {
    activeRequestTab = $(this).data("tab");
    setActiveDashboardTab($("#request-tabs [data-tab]"), $(this));
    filterHospitalRequests();
  });
  $("#request-search").on("input", filterHospitalRequests);
  $requestServiceFilter.add($requestVisitFilter).add($requestStatusFilter)
    .on("change", filterHospitalRequests);
  $("#request-reset").on("click", function () {
    activeRequestTab = "all";
    setActiveDashboardTab(
      $("#request-tabs [data-tab]"),
      $('#request-tabs [data-tab="all"]'),
    );
    $("#request-search").val("");
    $requestServiceFilter.add($requestVisitFilter).add($requestStatusFilter)
      .val("");
    filterHospitalRequests();
  });
  $("#request-page-size").on("change", function () {
    filterHospitalRequests(true);
  });
  $("#request-prev").on("click", function () {
    if (requestPage > 1) {
      requestPage -= 1;
      filterHospitalRequests(false);
    }
  });
  $("#request-next").on("click", function () {
    const pageSize = parseInt($("#request-page-size").val(), 10) || 8;
    const totalPages = Math.max(
      1,
      Math.ceil(matchedRequestCount / pageSize),
    );
    if (requestPage < totalPages) {
      requestPage += 1;
      filterHospitalRequests(false);
    }
  });
  filterHospitalRequests();

  $("#schedule-tabs [data-tab]").on("click", function () {
    const selectedState = $(this).data("tab");
    setActiveDashboardTab($("#schedule-tabs [data-tab]"), $(this));

    const bookingTab = {
      upcoming: "upcoming",
      past: "missed",
      progress: "progress",
      completed: "completed",
    }[selectedState] || "upcoming";
    $("[data-booking-page-link]").each(function () {
      const url = new URL($(this).data("booking-page-url"), window.location.origin);
      url.searchParams.set("tab", bookingTab);
      this.href = url.toString();
    });

    let visibleCount = 0;
    $(".schedule-row[data-state]").each(function () {
      const visible = $(this).data("state") === selectedState;
      $(this).toggleClass("hh-filter-hidden", !visible);
      if (visible) visibleCount += 1;
    });
    $("#schedule-filter-empty").toggle(visibleCount === 0);
  });
  $('#schedule-tabs [data-tab="upcoming"]').trigger("click");

  function clearLabDateRangeToast() {
    if (labDateRangeToast && window.toastr) {
      window.toastr.clear(labDateRangeToast);
      labDateRangeToast = null;
    }
  }

  function clearLabDateFilterFromUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete("date_filter");
    url.searchParams.delete("start_date");
    url.searchParams.delete("end_date");
    window.history.replaceState({}, "", url.toString());
  }

  $("#lab-home-filter-toggle").on("click", function (e) {
    e.preventDefault();
    e.stopPropagation();

    // const $dropdown = $(this).closest(".dropdown");
    // const $filterDropdown = $dropdown.find(".lab-home-filter");
    const $filterDropdown = $(".lab-home-filter");
    const $dropdown = $("#lab-home-filter-toggle").parent();
    const shouldOpen = !$filterDropdown.is(":visible");

    $(".filterDropdown").not($filterDropdown).addClass("hidden").hide();
    $(".datepicker-container").not($dropdown.find(".datepicker-container"))
      .addClass("hidden")
      .hide();

    if (shouldOpen) {
      $filterDropdown.removeClass("hidden").show();
    } else {
      $filterDropdown.addClass("hidden").hide();
    }
  });

  // $(
  //   ".hospital-home-filter [data-filter], .doctor-home-filter [data-filter], .lab-home-filter [data-filter]",
  // ).on("click", function (e) {
  $(document).on(
  "click",
  ".hospital-home-filter [data-filter], .doctor-home-filter [data-filter], .lab-home-filter [data-filter]",
  function (e) {
    e.stopPropagation();

    const filter = $(this).data("filter");


    const $buttons = $(this).closest(".lab-home-filter")
      .find(".overview-filter-btn");

    $buttons
      .removeClass("active bg-[#EAF0FB] text-[#1A8CF5] border-[#1A8CF5]")
      .addClass("bg-white text-slate-500 border-gray-200")
      .attr("aria-pressed", "false");

    $(this)
      .addClass("active bg-[#EAF0FB] text-[#1A8CF5] border-[#1A8CF5]")
      .removeClass("bg-white text-slate-500 border-gray-200")
      .attr("aria-pressed", "true");
    const $labFilter = $(this).closest(".lab-home-filter");

    if ($labFilter.length) {
      // const $dropdownRoot = $(this).closest(".dropdown");
      // const $datepickerContainer = $dropdownRoot.find(".datepicker-container");
      // const $datepicker = $datepickerContainer.find(".datepicker-inline");
      // const $filterLabel = $("#lab-home-filter-label");
      const $filterScope = $labFilter.parent();
      const $datepickerContainer = $filterScope.find(".datepicker-container");
      const $datepicker = $datepickerContainer.find(".datepicker-inline");
      const $filterLabel = $("#lab-home-filter-label");

      if (filter === "custom") {
        clearLabDateRangeToast();
        labCustomStartDate = "";
        // $dropdownRoot.find(".filterDropdown").hide();
        $filterScope.find(".filterDropdown").hide();
        $datepickerContainer.removeClass("hidden").show();

        if ($.fn.datepicker && $datepicker.length) {
          $datepicker.datepicker("option", "dateFormat", "yy-mm-dd");
          $datepicker.datepicker("option", "changeMonth", true);
          $datepicker.datepicker("option", "changeYear", true);
          $datepicker.datepicker("option", "minDate", null);
          $datepicker.datepicker("option", "onSelect", function (dateText) {
            if (!labCustomStartDate) {
              labCustomStartDate = dateText;
              labDateRangeToast = window.toastr
                ? window.toastr.info("Please select an end date.")
                : null;
              return;
            }

            clearLabDateRangeToast();

            const startDate =
              labCustomStartDate <= dateText ? labCustomStartDate : dateText;
            const endDate =
              labCustomStartDate <= dateText ? dateText : labCustomStartDate;
            labCustomStartDate = "";
            const formatDate = (value) => value.split("-").reverse().join("/");

            $filterLabel.text(`${formatDate(startDate)} - ${formatDate(endDate)}`);
            $datepickerContainer.addClass("hidden").hide();

            clearLabDateFilterFromUrl();

            $.getJSON($filterLabel.data("endpoint"), {
              start_date: startDate,
              end_date: endDate,
            })
              .done(function (data) {
                $("#lab-home-total-appointments").text(data.total_appointments);
                $("#lab-home-collections-count").text(data.home_collections);
                $("#lab-home-visits-count").text(data.lab_visits);
                $("#lab-home-awaiting-review-count").text(data.awaiting_review);
                $("#lab-home-confirmed-count").text(data.confirmed_count);
                $("#lab-home-pending-count").text(data.pending_count);
              })
              .fail(function (xhr) {
                const message =
                  xhr.responseJSON?.error ||
                  "Unable to load appointments for the selected dates.";
                if (window.toastr) {
                  window.toastr.error(message);
                }
              });
          });
        }
        return;
      }

      clearLabDateRangeToast();
      labCustomStartDate = "";
      clearLabDateFilterFromUrl();
      const today = new Date();
      const start = new Date(today);
      // if (filter === "week") {
      //   start.setDate(start.getDate() - 6);
      // } else if (filter === "month") {
      //   start.setDate(start.getDate() - 29);
      // }
      if (filter === "week") {
        start.setDate(start.getDate() - 6);
      } else if (filter === "month") {
        start.setDate(1);
      }
      const formatIsoDate = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };
      // const labels = { today: "Today", week: "Week", month: "Month" };
      const labels = {
        today: "Today",
        week: "Last 7 Days",
        month: "This Month"
      };
      $filterLabel.text(labels[filter] || "Today");
      $datepickerContainer.addClass("hidden").hide();

      $.getJSON($filterLabel.data("endpoint"), {
        start_date: formatIsoDate(start),
        end_date: formatIsoDate(today),
      })
        .done(function (data) {
          $("#lab-home-total-appointments").text(data.total_appointments);

          // Update Overview cards
          $("#lab-home-collections-count").text(data.home_collections);
          $("#lab-home-visits-count").text(data.lab_visits);
          $("#lab-home-awaiting-review-count").text(data.awaiting_review);

          $("#lab-home-confirmed-count").text(data.confirmed_count);
          $("#lab-home-pending-count").text(data.pending_count);
        })
        .fail(function (xhr) {
          const message =
            xhr.responseJSON?.error || "Unable to load the selected appointment range.";
          if (window.toastr) {
            window.toastr.error(message);
          }
        });
      return;
    }

    if (filter === "custom") {
      const $dropdownRoot = $(this).closest(".dropdown");
      $dropdownRoot.find(".filterDropdown").hide();
      $dropdownRoot.find(".datepicker-container")
        .removeClass("hidden")
        .show();
      if (
        $dropdownRoot.find(".doctor-home-filter").length &&
        !$(e.target).closest(".calendar-icon").length &&
        typeof toastr !== "undefined"
      ) {
        toastr.info("Please select a start date.");
      }
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set("date_filter", filter);
    url.searchParams.delete("start_date");
    url.searchParams.delete("end_date");

    window.location.href = url.toString();
  });

  $(document).on(
    "click",
    ".doctor-home-filter [data-filter='custom'] .calendar-icon",
    function () {
      const $dropdownRoot = $(this).closest(".dropdown");
      $dropdownRoot.find(".filterDropdown").hide();
      $dropdownRoot.find(".datepicker-container")
        .removeClass("hidden")
        .show();
      if (typeof toastr !== "undefined") {
        toastr.info("Please select a start date.");
      }
    }
  );

  // 6. Hide all dropdowns on outside click
  $(document).on("click", function (e) {
    const $target = $(e.target);
    if (!$target.closest(".ngo-dropdown, .ngo-datepicker-container").length) {
      $(".ngo-filterDropdown").hide();
      $(".ngo-datepicker-container").hide();
    }
  });
});

$(document).ready(function () {
  // $(".view-appointment").click(function (e) {

  //     e.stopPropagation();

  //     $(".appointmentRequestDetail").removeClass("hidden");

  //     $("body").addClass("overflow-hidden");
  // });
  $(document).on("click", ".view-appointment", function () {
    const appointmentId = $(this).data("id");

    $.ajax({
      url: `/appointment/appointment-details/${appointmentId}/`,
      type: "GET",

      success: function (response) {
        const a = response.appointment;

        $("#popup-name").text(a.patient_name);
        $("#popup-gender").text(a.gender);
        $("#popup-age").text(a.age);
        $("#popup-phone").text(a.phone);
        $("#popup-address").text(a.address);
        $("#popup-date").text(a.appointment_date);
        $("#popup-service").text(a.visit_type);

        $(".appointmentRequestDetail").removeClass("hidden");
      },
    });
  });
});
// $(document).on("click", ".cancelAppointmentBtn", function () {

//     console.log("Final Cancel Clicked");
//     toastr.success("Cancelled Successfully");

//     $(".cancelAppointmentPopup").addClass("hidden");

//     $(".acceptedDetail").addClass("hidden");

//     $(".cancelDetails").removeClass("hidden");

// });

$(document).on("click", ".complete-appointment-btn", function () {
  const appointmentId = $(this).data("id");

  $.ajax({
    url: "/history/lab/complete/",
    type: "POST",
    data: {
      id: appointmentId,
      csrfmiddlewaretoken: $("input[name=csrfmiddlewaretoken]").val(),
    },
    success: function () {
      location.reload();
    },
  });
});
// =============================
// OPEN ORDER DETAILS POPUP
// =============================
$(".order-card").on("click", async function () {
  const popupId = $(this).data("popup");
  const orderId = $(this).data("order-id");

  console.log("Order Clicked:", orderId);

  if (!orderId) {
    console.error("Missing data-order-id");
    return;
  }

  try {
    const response = await fetch(`/dashboard/pharmacy/order/${orderId}/`);

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const data = await response.json();

    console.log("Order Data:", data);

    populateOrderPopup(data);

    $("." + popupId)
      .removeClass("hidden")
      .addClass("flex");
  } catch (err) {
    console.error("Failed to load order details:", err);
  }
});

// =============================
// CLOSE POPUP
// =============================
$(".close-popup").on("click", function () {
  const popupId = $(this).data("popup");

  $("." + popupId)
    .addClass("hidden")
    .removeClass("flex");
});

// =============================
// POPULATE ORDER DETAILS
// =============================
function populateOrderPopup(data) {
  // Patient Name
  const patientName = document.getElementById("patientName");

  if (patientName) {
    patientName.innerText = data.patient_name || "N/A";
  }

  // Order Number
  const orderNumber = document.getElementById("orderNumber");

  if (orderNumber) {
    orderNumber.innerText = "#" + data.id;
  }

  // Phone Number
  const phoneNumber = document.getElementById("phoneNumber");

  if (phoneNumber) {
    phoneNumber.innerText = data.phone || "N/A";
  }
  document.getElementById("gender").innerText = data.gender || "N/A";

  document.getElementById("age").innerText = data.age || "N/A";

  document.getElementById("addressText").innerText = [
    data.address?.address,
    data.address?.city,
    data.address?.state,
    data.address?.pincode,
    data.address?.country,
  ]
    .filter(Boolean)
    .join(", ");

  const profileImage = document.getElementById("profileImage");

  profileImage.src = data.profile_photo
    ? data.profile_photo
    : "/static/images/dolly-paris1.svg";

  profileImage.onerror = function () {
    this.src = "/static/images/dolly-paris1.svg";
  };

  // Total Amount
  const orderTotal = document.getElementById("orderTotal");

  if (orderTotal) {
    orderTotal.innerText = "₹" + data.total;
  }

  // Medicine List
  const container = document.getElementById("medicineContainer");

  if (!container) {
    console.error("medicineContainer not found");
    return;
  }

  container.innerHTML = "";

  if (!data.medicines || !data.medicines.length) {
    container.innerHTML = `
            <div class="text-center py-4 text-gray-500">
                No medicines found
            </div>
        `;

    return;
  }

  data.medicines.forEach((med) => {
    container.innerHTML += `
            <div class="flex items-start gap-3 border-b border-grayish-gray pb-3">

                <div class="rounded-lg bg-off-white flex items-center justify-center overflow-hidden">
                    <img
                        src="/static/images/medicine.svg"
                        alt="medicine"
                        class="h-[92px] w-[92px]"
                    />
                </div>

                <div class="flex-1">

                    <p class="text-ebony font-semibold text-sm mb-1">
                        ${med.name || "Medicine"}
                    </p>

                    <div class="flex items-center gap-2 mb-2">

                        <span class="text-sm text-blue-gray">
                            ${med.qty || 0} unit
                        </span>

                        <span
                            class="px-2 py-0.5 rounded-md text-white text-[8px]
                            ${
                              med.requires_prescription
                                ? "bg-dark-crimson-red"
                                : "bg-ocean-green"
                            }">

                            ${
                              med.requires_prescription
                                ? "Prescription Needed"
                                : "Prescription Received"
                            }

                        </span>

                    </div>

                    <div class="flex items-center gap-2">

                        <span class="text-ebony text-sm">
                            ₹${med.price || 0}
                        </span>

                        <span class="text-arctic-gray text-sm line-through">
                            ₹${med.mrp || 0}
                        </span>

                    </div>

                </div>

            </div>
        `;
  });
}

// Open Share Popup
$(document).on("click", ".pharmacy-open-share", function (e) {
  e.preventDefault();
  e.stopPropagation();

  $(".pharmacy-share-modal").removeClass("hidden").addClass("flex");
});

// Close Share Popup
$(document).on("click", ".pharmacy-close-share", function () {
  $(".pharmacy-share-modal").addClass("hidden").removeClass("flex");
});

$(document).on("click", ".popup-btn", function (e) {
  e.preventDefault();
  let popupId = $(this).data("popup");
  const $scope = $(this).closest(".appointmentRequestDetail");
  const $popup = $scope.length ? $scope.find("." + popupId) : $("." + popupId);
  $popup.removeClass("hidden").addClass("flex");
});

// Close popup
$(document).on("click", ".close-popup", function (e) {
  e.preventDefault();
  let popupId = $(this).data("popup");
  $(this)
    .closest("." + popupId)
    .addClass("hidden")
    .removeClass("flex");
});

// The lab home request popup uses a direct share action rather than the
// larger share-app menu used by doctor/hospital popups.
$(document).on("click", ".lab-appointment-share", async function (e) {
  e.preventDefault();
  const $modal = $(this).closest(".appointmentRequestDetail");
  const shareText = [
    "Appointment Details",
    `Patient: ${$modal.find("#popup-name, #popup-patient-name").first().text()}`,
    `Phone: ${$modal.find("#popup-phone").text()}`,
    `Date: ${$modal.find("#popup-date").text()}`,
  ].join("\n");

  try {
    if (navigator.share) {
      await navigator.share({ title: "Appointment Details", text: shareText });
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareText);
      toastr.success("Appointment details copied");
    }
  } catch (error) {
    if (error.name !== "AbortError")
      toastr.error("Unable to share appointment details");
  }
});

// =============================
// ATTACHMENT PREVIEW POPUP (Doctor / Lab home)
// =============================
if ($(".attachmentPopup").length) {
  $(document).on("click", ".view-attachment", function () {
    $(".attachmentPopup").removeClass("hidden").addClass("flex");
  });

  $(document).on("click", ".close-attachment", function () {
    $(".attachmentPopup").addClass("hidden").removeClass("flex");
  });

  // Close on backdrop click
  $(document).on("click", ".attachmentPopup", function (e) {
    if ($(e.target).is(".attachmentPopup")) {
      $(this).addClass("hidden").removeClass("flex");
    }
  });
}

$(document).on("click", ".doctor-request-actions-toggle", function (event) {
  event.stopPropagation();
  const toggle = this;
  const menu = toggle.parentElement.querySelector(".doctor-request-actions-menu");
  const wasOpen = toggle.getAttribute("aria-expanded") === "true";
  document.querySelectorAll(".doctor-request-actions-menu").forEach((item) => item.classList.add("hidden"));
  document.querySelectorAll(".doctor-request-actions-toggle").forEach((item) => item.setAttribute("aria-expanded", "false"));
  if (!wasOpen && menu) {
    menu.classList.remove("hidden");
    toggle.setAttribute("aria-expanded", "true");
  }
});

$(document).on("click", function (event) {
  if ($(event.target).closest(".doctor-request-actions-toggle, .doctor-request-actions-menu").length) return;
  $(".doctor-request-actions-menu").addClass("hidden");
  $(".doctor-request-actions-toggle").attr("aria-expanded", "false");
});

function closeDoctorRequestDetails() {
  const modal = document.getElementById("doctor-request-detail-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  modal.setAttribute("aria-hidden", "true");
}

$(document).on("keydown", function (event) {
  if (event.key === "Escape") {
    $(".doctor-request-actions-menu").addClass("hidden");
    $(".doctor-request-actions-toggle").attr("aria-expanded", "false");
    closeDoctorRequestDetails();
  }
});

$(document).on("click", ".doctor-request-detail-close", closeDoctorRequestDetails);
$(document).on("click", "#doctor-request-detail-modal", function (event) {
  if (event.target === this) closeDoctorRequestDetails();
});

$(document).on("click", ".doctor-view-request-btn", async function () {
  const appointmentId = $(this).data("id");
  $(".doctor-request-actions-menu").addClass("hidden");
  $(".doctor-request-actions-toggle").attr("aria-expanded", "false");
  const modal = document.getElementById("doctor-request-detail-modal");
  const content = document.getElementById("doctor-request-detail-content");
  const submitButton = document.getElementById("doctor-request-detail-submit");
  if (!modal || !content || !submitButton || !appointmentId) return;

  content.textContent = "Loading appointment details…";
  submitButton.dataset.id = appointmentId;
  submitButton.disabled = true;
  submitButton.classList.add("opacity-50", "cursor-not-allowed");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  modal.setAttribute("aria-hidden", "false");

  try {
    const response = await fetch(`/appointment/appointment-details/${encodeURIComponent(appointmentId)}/`, {
      headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" },
    });
    const payload = await response.json();
    if (!response.ok || !payload.success || !payload.appointment) {
      throw new Error(payload.message || "Unable to load appointment details.");
    }
    const appointment = payload.appointment;
    const fields = [
      ["Patient", appointment.patient_name],
      ["Requested date", appointment.appointment_date],
      ["Consultation mode", appointment.consultation_type],
      ["Health issue", appointment.details],
      ["Patient budget", appointment.budget == null ? "" : `₹${appointment.budget}`],
      ["Request status", appointment.status],
    ];
    if (appointment.your_bid) {
      fields.push(["Your bid", `₹${appointment.your_bid.amount} · ${appointment.your_bid.status}`]);
      if (appointment.your_bid.remarks) fields.push(["Bid details", appointment.your_bid.remarks]);
    }
    content.replaceChildren(...fields.map(([label, value]) => {
      const row = document.createElement("div");
      row.className = "grid grid-cols-[minmax(7rem,0.7fr)_1.3fr] gap-3 border-b border-[#F1F5F9] pb-2 last:border-0";
      const name = document.createElement("span");
      name.className = "text-[#64748B]";
      name.textContent = label;
      const text = document.createElement("span");
      text.className = "font-medium text-[#1E293B]";
      text.textContent = value || "—";
      row.append(name, text);
      return row;
    }));
    const canSubmit = String(appointment.status || "").toLowerCase() === "pending" &&
      (!appointment.your_bid || !["pending", "accepted"].includes(String(appointment.your_bid.status || "").toLowerCase()));
    submitButton.hidden = !canSubmit;
    submitButton.disabled = !canSubmit;
    submitButton.classList.toggle("opacity-50", !canSubmit);
    submitButton.classList.toggle("cursor-not-allowed", !canSubmit);
  } catch (error) {
    content.textContent = error.message || "Unable to load appointment details.";
    submitButton.hidden = true;
    if (window.toastr) window.toastr.error(content.textContent);
  }
});

$(document).on("click", "#doctor-request-detail-submit", function () {
  const appointmentId = $(this).data("id");
  const row = $(`#appointment-row-${appointmentId}`);
  closeDoctorRequestDetails();
  if (row.length) row.find(".place-bid-btn").first().trigger("click");
});

$(document).on("click", ".place-bid-btn", function () {
  const button = $(this);
  const appointmentId = button.data("id");
  const row = button.closest(".appointment-row");
  if (!appointmentId || button.prop("disabled")) return;
  button.prop("disabled", true).addClass("opacity-50 cursor-not-allowed");

  $.ajax({
    url: "/appointment/place-bid/",
    type: "POST",

    data: {
      appointment_id: appointmentId,
      csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content"),
    },

    success: function (resp) {
      if (resp.success) {
        toastr.success(resp.message || "Bid placed successfully");

        if ($(".hh").length) {
          window.location.reload();
          return;
        }

        row.fadeOut(300, function () {
          $(this).remove();
        });
      } else {
        toastr.error(resp.message || "Unable to place bid");
        button.prop("disabled", false).removeClass("opacity-50 cursor-not-allowed");
      }
    },

    error: function (xhr) {
      toastr.error(xhr.responseJSON?.message || "Something went wrong");
      button.prop("disabled", false).removeClass("opacity-50 cursor-not-allowed");
    },
  });
});

// $(document).on("click", ".appointment-detail-btn", function () {

//     const appointmentId = $(this).data("id");

//     $.ajax({
//         url: `/appointment/appointment-details/${appointmentId}/`,
//         type: "GET",

//         success: function (response) {

//             if (!response.success) return;

//             const a = response.appointment;

//             $("#popup-patient-name").text(a.patient_name);
//             $("#popup-gender").text(a.gender || "-");
//             $("#popup-age").text(a.age || "-");
//             $("#popup-phone").text(a.phone || "-");
//             $("#popup-address").text(a.address || "-");

//             $("#popup-visit-type").text(a.visit_type);
//             $("#popup-date").text(a.appointment_date);

//             $("#popup-medical-requirement").text(
//                 a.medical_requirement
//             );

//             $("#popup-details").text(
//                 a.details
//             );

//             $("#popup-order-id").text(
//                 a.order_id
//             );

//             $("#popup-budget").text(
//                 "₹" + a.budget
//             );

//             $(".appointmentRequestDetail")
//               .attr("data-appointment-id", appointmentId)
//               .removeClass("hidden")
//               .addClass("flex");
//         }
//     });
// });

// $(document).on("click", ".hospital-accept-button", function () {

//     const appointmentId = $(".appointmentRequestDetail")
//         .attr("data-appointment-id");

//     $.ajax({
//         url: "/appointment/place-bid/",
//         type: "POST",
//         data: {
//             appointment_id: appointmentId,
//             csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr('content')
//         },

//         success: function (resp) {

//             if (resp.success) {

//                 toastr.success(
//                     resp.message || "Bid placed successfully"
//                 );

//                 $(".appointmentRequestDetail")
//                     .addClass("hidden")
//                     .removeClass("flex");

//                 location.reload();

//             } else {

//                 toastr.error(
//                     resp.message || "Unable to place bid"
//                 );
//             }
//         },

//         error: function (xhr) {

//             toastr.error(
//                 xhr.responseJSON?.message ||
//                 "Something went wrong"
//             );
//         }
//     });

// });

// $(document).on("click", "#request-details [data-close]", function () {
//   const $modal = $("#request-details");
//   $modal.attr("aria-hidden", "true").addClass("hidden").removeClass("flex");
// });
$(document).on("click", "#request-details [data-close]", function (event) {
  event.preventDefault();
  event.stopPropagation();

  const $modal = $("#request-details");

  $modal
    .attr("aria-hidden", "true")
    .removeClass("flex")
    .addClass("hidden")
    .css("display", "none");
});

$(document).on("click", "#request-details", function (event) {
  if (event.target === this) {
    $(this).attr("aria-hidden", "true").addClass("hidden").removeClass("flex");
  }
});

$(document).on("keydown", function (event) {
  if (event.key === "Escape" && $("#request-details").hasClass("flex")) {
    $("#request-details").attr("aria-hidden", "true").addClass("hidden").removeClass("flex");
  }
});

$(document).on("click", ".appointment-detail-btn", function () {
  const $detailButton = $(this);
  const appointmentId = $(this).data("id");
  const canBid = $(this).attr("data-can-bid");

  $.ajax({
    url: `/appointment/appointment-details/${appointmentId}/`,
    type: "GET",

    success: function (response) {
      if (!response.success) {
        toastr.error(response.message);
        return;
      }

      const a = response.appointment;

      const $sharedDetails = $("#request-details");

      if ($sharedDetails.length) {
        const bidButton = $sharedDetails[0].querySelector(".place-bid-btn");

        if (bidButton) {
          bidButton.setAttribute("data-id", appointmentId);
        }

        const draftButton = $sharedDetails[0].querySelector(
          '[data-action="save-request-draft"]'
        );

        if (draftButton) {
          draftButton.setAttribute("data-id", appointmentId);
        }

        const requestRow = $detailButton.closest(".request-row");
        const requestState = String(requestRow.data("status") || "").toLowerCase();
        const statusLabels = {
          new: "New",
          submitted: "Bid Submitted",
          bid_submitted: "Bid Submitted",
        };
        const dateLabel = a.appointment_date || "-";
        const patientName = a.patient_name || "-";
        const initials = patientName === "-"
          ? "-"
          : patientName.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
        const setDetail = (selector, value) => {
          const element = $sharedDetails[0].querySelector(selector);
          if (element) element.textContent = value || "-";
        };
        setDetail(
          "[data-request-id]",
          `${requestRow.length ? "REQ-HS" : "APT-"}${a.id}`,
        );
        setDetail(
          "[data-request-status]",
          statusLabels[requestState] || a.status || "New",
        );
        // setDetail(
        //   "[data-request-priority]",
        //   String(a.priority || "").toLowerCase() === "emergency" ? "Emergency" : "Standard",
        // );
        setDetail(
          "[data-request-priority]",
          String(a.priority || "").toLowerCase() === "emergency" ? "Emergency" : "Regular",
        );
        setDetail("[data-request-customer]", patientName);
        setDetail("[data-request-initials]", initials);
        setDetail(
          "[data-request-contact]",
          [a.age ? `${a.age} yrs` : "", a.gender, a.phone].filter(Boolean).join(" · ") || "-",
        );
        setDetail("[data-request-service]", a.service_type || a.medical_requirement);
        setDetail("[data-request-category]", a.medical_requirement);
        setDetail("[data-request-dates]", a.preferred_date_to ? `${dateLabel} - ${a.preferred_date_to}` : dateLabel);
        setDetail("[data-request-schedule]", dateLabel);
        setDetail("[data-request-room]", a.bed_room);
        setDetail("[data-request-mode]", a.visit_type);
        setDetail("[data-request-address]", a.address);
        setDetail(
          "[data-request-budget]",
          a.budget !== "" && a.budget != null ? `₹${a.budget}` : "-",
        );
        setDetail("[data-request-requirement]", a.details || "No additional requirements were provided.");

        const callButton = $sharedDetails[0].querySelector("[data-call-customer]");
        if (callButton) {
          callButton.removeAttribute("href");
          callButton.setAttribute("aria-disabled", "true");
          callButton.title = "Available after your bid is accepted";
          callButton.classList.add("opacity-50", "cursor-not-allowed");
        }

        const activity = $sharedDetails[0].querySelector("[data-request-activity]");
        activity.replaceChildren();
        const activityItem = document.createElement("li");
        activityItem.className = "flex gap-2";
        const marker = document.createElement("span");
        marker.className = "mt-1 h-2 w-2 shrink-0 rounded-full bg-shazam-blue";
        const activityDetails = document.createElement("div");
        const activityTitle = document.createElement("p");
        activityTitle.className = "font-semibold text-dark-black";
        activityTitle.textContent = "Request created";
        const activityTimestamp = document.createElement("p");
        activityTimestamp.className = "mt-0.5 text-grayish-blue-slate text-xs";
        const createdAt = new Date(a.created_at);
        activityTimestamp.textContent = Number.isNaN(createdAt.getTime())
          ? "Creation time unavailable"
          : createdAt.toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
        activityDetails.append(activityTitle, activityTimestamp);
        activityItem.append(marker, activityDetails);
        activity.append(activityItem);


        // Hospital viewed activity
        const viewedItem = document.createElement("li");
        viewedItem.className = "flex gap-2";

        const viewedMarker = document.createElement("span");
        viewedMarker.className = "mt-1 h-2 w-2 shrink-0 rounded-full bg-gray-300";

        const viewedDetails = document.createElement("div");

        const viewedTitle = document.createElement("p");
        viewedTitle.className = "font-semibold text-dark-black";
        viewedTitle.textContent = "Viewed by hospital";

        const viewedTimestamp = document.createElement("p");
        viewedTimestamp.className = "mt-0.5 text-grayish-blue-slate text-xs";
        viewedTimestamp.textContent = "Just now";

        viewedDetails.append(viewedTitle, viewedTimestamp);
        viewedItem.append(viewedMarker, viewedDetails);
        activity.append(viewedItem);

        // $sharedDetails
        //   .attr("aria-hidden", "false")
        //   .removeClass("hidden")
        //   .addClass("flex");
        $sharedDetails
        .attr("aria-hidden", "false")
        .removeClass("hidden")
        .addClass("flex")
        .css("display", "flex");
        return;
      }

      const $appointmentModal = $(".appointmentRequestDetail");
      if (!$appointmentModal.length) {
        toastr.error("Appointment details modal not found");
        return;
      }

      const shareUrl = new URL(window.location.href);
      shareUrl.searchParams.set("appointment_id", appointmentId);
      $(".appointmentRequestDetail #hospital-share-link").val(
        shareUrl.toString(),
      );

      $("#popup-name, #popup-patient-name").text(a.patient_name || "-");
      $("#popup-gender").text(a.gender || "-");
      $("#popup-age").text(a.age || "-");
      $("#popup-phone").text(a.phone || "-");
      $("#popup-address").text(a.address || "-");

      $("#popup-visit-type").text(
        a.visit_type || a.preferred_mode || a.consultation_type || "-"
      );

      $("#popup-date").text(a.appointment_date || "-");

      $("#popup-medical-requirement").text(
        a.medical_requirement || a.service_type || a.consultation_type || "-"
      );

      $("#popup-details").text(a.details || "-");

      $("#popup-order-id").text(a.order_id || "-");
      $("#popup-budget").text(
        a.budget !== "" && a.budget != null ? "₹" + a.budget : "-",
      );
      $("#popup-accepted-order-id").text(a.order_id || "-");
      $("#popup-accepted-date").text(a.appointment_date || "-");
      $("#popup-accepted-visit").text(
        a.visit_type || a.preferred_mode || "-",
      );
      $("#popup-accepted-budget").text(
        a.budget !== "" && a.budget != null ? "₹" + a.budget : "-",
      );
      $("#popup-completed-order-id").text(a.order_id || "-");
      $("#popup-completed-date").text(a.appointment_date || "-");
      $("#popup-completed-visit").text(
        a.visit_type || a.preferred_mode || "-",
      );
      $("#popup-completed-budget").text(
        a.budget !== "" && a.budget != null ? "₹" + a.budget : "-",
      );
      $("#popup-noshow-order-id, #popup-cancelled-order-id").text(
        a.order_id || "-",
      );

      const status = (a.status || "Pending").toLowerCase();
      const isPending = status === "pending";
      const isAccepted = status === "accepted";
      const isCompleted = status === "completed";
      const isNoShow = status === "no_show" || status === "no show";
      const isCancelled = status === "cancelled";
      $("#popup-completed-status").text(isCompleted ? "Completed" : "-");
      $("#popup-noshow-status").text(isNoShow ? "No show recorded" : "-");
      $("#popup-cancelled-status").text(isCancelled ? "Cancelled" : "-");
      $(".appointmentRequestDetail #popup-appointment-status").text(
        `Appointment Details · ${a.status || "Pending"}`,
      );
      $(".appointmentRequestDetail .enquiredDetail").toggleClass(
        "hidden",
        !isPending,
      );
      $(".appointmentRequestDetail .acceptedDetail").toggleClass(
        "hidden",
        !isAccepted,
      );
      $(".appointmentRequestDetail .completeDetail").toggleClass(
        "hidden",
        !isCompleted,
      );
      $(".appointmentRequestDetail .missingDetails").toggleClass(
        "hidden",
        !isNoShow,
      );
      $(".appointmentRequestDetail .cancelDetails").toggleClass(
        "hidden",
        !isCancelled,
      );
      $(".appointmentRequestDetail .acceptedDetail .complete-btn, .appointmentRequestDetail .acceptedDetail [data-popup='cancelAppointmentPopup']")
        .toggle(isAccepted);
      $(".appointmentRequestDetail .accept-button").toggle(
        isPending && (a.can_bid === true || (a.can_bid == null && canBid !== "false")),
      );
      if (a.hospital_bid_id) {
        $(".appointmentRequestDetail").attr(
          "data-hospital-bid-id",
          a.hospital_bid_id,
        );
      } else {
        $(".appointmentRequestDetail").removeAttr("data-hospital-bid-id");
      }
      $(".appointmentRequestDetail")
        .attr("data-appointment-id", appointmentId)
        .removeClass("hidden")
        .addClass("flex");
    },

    error: function () {
      toastr.error("Unable to load appointment details");
    },
  });
});

$(document).ready(function () {
  const appointmentId = new URLSearchParams(window.location.search)
    .get("appointment_id");
  if (!appointmentId) return;

  const detailButton = $(".appointment-detail-btn").filter(function () {
    return String($(this).data("id")) === appointmentId;
  }).first();
  if (detailButton.length) detailButton.trigger("click");
});

// $(document).on("click", ".place-bid-btn", function () {

//     const appointmentId = $(this).data("id");

//     $.ajax({
//         url: "/appointment/place-bid/",
//         type: "POST",

//         data: {
//             appointment_id: appointmentId,
//             csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr('content')
//         },

//         success: function (resp) {

//             if (resp.success) {

//                 toastr.success(
//                     resp.message || "Bid placed successfully"
//                 );

//                 setTimeout(function () {
//                     location.reload();
//                 }, 1000);

//             } else {

//                 toastr.error(
//                     resp.message || "Unable to place bid"
//                 );
//             }
//         },

//         error: function (xhr) {

//             toastr.error(
//                 xhr.responseJSON?.message ||
//                 "Something went wrong"
//             );
//         }
//     });

// });
document.addEventListener("DOMContentLoaded", function () {
  const skeleton = document.getElementById("pharmacy-page-skeleton");
  const content = document.getElementById("pharmacy-page-content");

  if (!skeleton || !content) {
    return;
  }

  content.classList.remove("is-ready");
  content.classList.add("is-visible");
  skeleton.classList.remove("is-visible");
  skeleton.classList.add("is-hidden");

  window.setTimeout(function () {
    skeleton.remove();
  }, 180);
});

$(document).ready(function () {
  $(".filterOption").on("click", function (e) {
    e.stopPropagation();

    // Remove blue from ALL ticks
    $(".filterOption .material-symbols-outlined:first-child")
      .removeClass("text-dodger-blue")
      .addClass("text-light-gray");

    // Make ONLY clicked option blue
    $(this)
      .find(".material-symbols-outlined:first-child")
      .removeClass("text-light-gray")
      .addClass("text-dodger-blue");

    // Get selected value
    let selectedValue = $(this).data("value");

    // Update Today text
    $(".filterToggle")
      .closest(".flex.items-center.gap-2\\.5")
      .find("> p")
      .text(selectedValue);

    // Close dropdown
    $(".filterDropdown").addClass("hidden");
  });

  // Close when clicking outside
  $(document).on("click", function () {
    $(".filterDropdown").addClass("hidden");
  });
});

$(document).on("click", ".accept-button", function () {
  const button = $(this);
  // First try button's own data-id
  let appointmentId = button.data("id");

  // If clicked inside popup, fallback to popup attribute
  if (!appointmentId) {
    appointmentId = $(".appointmentRequestDetail").attr("data-appointment-id");
  }

  if (!appointmentId) {
    toastr.error("Appointment ID not found");
    return;
  }

  button.prop("disabled", true);
  $.ajax({
    url: "/appointment/place-bid/",
    type: "POST",
    data: {
      appointment_id: appointmentId,
      csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content"),
    },

    success: function (resp) {
      if (resp.success) {
        toastr.success(resp.message || "Bid placed successfully");

        $(".appointmentRequestDetail").addClass("hidden").removeClass("flex");

        setTimeout(function () {
          location.reload();
        }, 1000);
      } else {
        toastr.error(resp.message || "Unable to place bid");
        button.prop("disabled", false);
      }
    },
    error: function (xhr) {
      toastr.error(xhr.responseJSON?.message || "Unable to place bid");
      button.prop("disabled", false);
    },
  });
});

$(document).on("click", ".appointmentRequestDetail .complete-btn", function () {
  const button = $(this);
  const appointmentId = button
    .closest(".appointmentRequestDetail")
    .attr("data-appointment-id");
  if (!appointmentId) {
    toastr.error("Appointment not found");
    return;
  }

  button.prop("disabled", true);
  $.ajax({
    url: "/history/complete-appointment/",
    type: "POST",
    data: {
      appointment_id: appointmentId,
      csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content"),
    },
    success: function (response) {
      if (!response.success) {
        toastr.error(response.message || "Unable to complete appointment");
        button.prop("disabled", false);
        return;
      }
      toastr.success(response.message || "Appointment completed");
      window.location.reload();
    },
    error: function (xhr) {
      toastr.error(
        xhr.responseJSON?.message || "Unable to complete appointment",
      );
      button.prop("disabled", false);
    },
  });
});

$(document).on(
  "click",
  ".appointmentRequestDetail .cancelAppointmentBtn",
  function () {
    const button = $(this);
    const appointmentId = button
      .closest(".appointmentRequestDetail")
      .attr("data-appointment-id");
    if (!appointmentId) {
      toastr.error("Appointment not found");
      return;
    }

    button.css("pointer-events", "none");
    $.ajax({
      url: "/history/cancel-bid/",
      type: "POST",
      data: {
        appointment_id: appointmentId,
        csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content"),
      },
      success: function (response) {
        if (!response.success) {
          toastr.error(response.message || "Unable to cancel appointment");
          button.css("pointer-events", "");
          return;
        }
        toastr.success(response.message || "Appointment cancelled");
        window.location.reload();
      },
      error: function (xhr) {
        toastr.error(
          xhr.responseJSON?.message || "Unable to cancel appointment",
        );
        button.css("pointer-events", "");
      },
    });
  },
);
$(document).on("click", ".reject-bid-btn", function () {
  const button = $(this);
  const appointmentId = button.data("id");
  const csrfToken = $('meta[name="csrf-token"]').attr("content");

  if (!appointmentId) {
    toastr.error("Appointment ID not found");
    return;
  }

  if (!csrfToken) {
    toastr.error("Unable to verify your session. Refresh the page and try again.");
    return;
  }

  button.prop("disabled", true);

  $.ajax({
    url: button.data("url"),
    type: "POST",
    data: {
      appointment_id: appointmentId,
      csrfmiddlewaretoken: csrfToken,
    },
    success: function (resp) {
      if (resp.success) {
        toastr.success(resp.message || "Appointment rejected successfully");
        setTimeout(function () {
          location.reload();
        }, 1000);
      } else {
        button.prop("disabled", false);
        toastr.error(resp.message || "Unable to reject appointment");
      }
    },
    error: function (xhr) {
      button.prop("disabled", false);
      console.error("Reject error:", xhr.status, xhr.responseText);
      toastr.error(

        
        xhr.responseJSON?.message || "Unable to reject appointment"
      );
    },
  });
});


$(document).on("click", '[data-action="save-request-draft"]', function (e) {
  e.preventDefault();

  const button = $(this);
  const appointmentId = button.attr("data-id");

  if (!appointmentId) {
    toastr.error("Appointment ID not found");
    return;
  }

  button.prop("disabled", true);

  $.ajax({
    url: "/appointment/place-bid/",
    type: "POST",
    data: {
      appointment_id: appointmentId,
      action: "save_draft",
      csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content"),
    },
    success: function (response) {
      if (response.success) {
        toastr.success(response.message || "Draft saved successfully");
      } else {
        toastr.error(response.message || "Unable to save draft");
      }
      button.prop("disabled", false);
    },
    error: function (xhr) {
      toastr.error(
        xhr.responseJSON?.message || "Something went wrong"
      );
      button.prop("disabled", false);
    },
  });
});
 
