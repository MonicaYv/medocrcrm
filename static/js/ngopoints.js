
window.referralChart = null;
function getCSRFToken() {
    return document.querySelector('meta[name="csrf-token"]').getAttribute('content');
}
const chartLabelsElement = document.getElementById('chartLabelsData');
const chartDataElement = document.getElementById('chartDataData');
const chartLabels = chartLabelsElement ? JSON.parse(chartLabelsElement.textContent) : [];
const chartData = chartDataElement ? JSON.parse(chartDataElement.textContent) : {};

const colors = ["#5182E3", "#28A745", "#3AAFA9", "#FF6F61", "#1E4D92"];
const datasets = Object.keys(chartData).map((actionType, i) => ({
  label: actionType,
  data: chartData[actionType],
  borderColor: colors[i] || "#000000",
  borderWidth: 2,
  tension: 0,
  pointRadius: 3,
  pointBackgroundColor: '#FFFFFF',
  pointBorderColor: colors[i] || "#000000",
  pointHoverRadius: 5,
  pointHoverBackgroundColor: '#FFFFFF',
  pointHoverBorderColor: colors[i] || "#000000",
}));

const allValues = Object.values(chartData).flat();
const maxValue = Math.max(...allValues, 0);
let roundedMax = Math.ceil(maxValue / 5) * 5;

// Force minimum max of 20 so we get ticks like 0,5,10,15,20
if (roundedMax < 20) {
  roundedMax=20;
}
function initReferralChart() {
  const canvas = document.getElementById("referralChart");
  if (!canvas || !chartLabels.length) return;

  const ctx = canvas.getContext("2d");

  // destroy if already exists
  if (window.referralChart instanceof Chart) {
    window.referralChart.destroy();
  }

  window.referralChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: chartLabels,
      datasets: datasets
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false }
      },
      scales: {          // ✅ CORRECT
        y: {
          beginAtZero: true,
          min: 0,
          suggestedMax: roundedMax,
          ticks: {
            stepSize: 5,
            precision: 0
          }
        }
      }
    }
  });
}
document.addEventListener("DOMContentLoaded", initReferralChart);
console.log("labels:", chartLabels, chartLabels.length);
console.log("datasets:", chartData);

Object.keys(chartData).forEach(k => {
  console.log(k, chartData[k].length);
});
// Create checkboxes dynamically
const checkboxContainer = document.getElementById("referralCustomLegend");
datasets.forEach((dataset, index) => {
  const label = document.createElement("label");
  label.style.marginRight = "10px";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = true;
  checkbox.dataset.index = index;

  checkbox.addEventListener("change", function () {
    const i = this.dataset.index;
    if (window.referralChart instanceof Chart) {
      window.referralChart.data.datasets[i].hidden = !this.checked;
      window.referralChart.update();
    }
  });

  // label.appendChild(checkbox);
  // label.appendChild(document.createTextNode(dataset.label));
  // checkboxContainer.appendChild(label);
});


function applyDateFilter(filterType) {
  if (window.loadPointsHistoryFilter) window.loadPointsHistoryFilter(filterType);
}


document.querySelectorAll('.badge-description').forEach(function(descElem) {
  const text = descElem.textContent;
  const listElem = descElem.nextElementSibling;

  // Split by period and trim
  const lines = text.split('.').map(line => line.trim()).filter(line => line.length > 0);

  // Add each line to the list
  lines.forEach(line => {
    const li = document.createElement('li');
    li.textContent = line;
    listElem.appendChild(li);
  });

  // Optionally hide original text
  descElem.style.display = 'none';
});



(function () {
  let currentPage = 1;
  const limit = 3;
  let rewardsDateRange = '';
  let rewardsStartDate = '';
  let rewardsEndDate = '';
  let claimedDateRange = '';
  let claimedStartDate = '';
  let claimedEndDate = '';
  let chartCustomStart = '';
  let rewardsCustomDateToast = null;
  let claimedCustomDateToast = null;
  let pointsHistoryDateRangeToast = null;

  function clearDateRangeToast(toastState) {
    if (!toastState) {
      return;
    }

    if (toastState.usesToastr && window.toastr) {
      window.toastr.clear(toastState.toast);
    } else if (typeof toastState.toast.stop === 'function') {
      toastState.toast.stop(true, true).remove();
    }
  }

  function showDateRangeToast() {
    if (window.toastr) {
      return {
        toast: window.toastr.info('Please select an end date.'),
        usesToastr: true
      };
    }

    if (window.showToaster) {
      return {
        toast: window.showToaster('info', 'Please select an end date.'),
        usesToastr: false
      };
    }

    return null;
  }

  function clearPointsHistoryDateRangeToast() {
    if (!pointsHistoryDateRangeToast) {
      return;
    }

    if (pointsHistoryDateRangeToast.usesToastr && window.toastr) {
      window.toastr.clear(pointsHistoryDateRangeToast.toast);
    } else if (typeof pointsHistoryDateRangeToast.toast.stop === 'function') {
      pointsHistoryDateRangeToast.toast.stop(true, true).remove();
    }

    pointsHistoryDateRangeToast = null;
  }

  function showPointsHistoryDateRangeToast() {
    clearPointsHistoryDateRangeToast();

    if (window.toastr) {
      pointsHistoryDateRangeToast = {
        toast: window.toastr.info('Please select an end date.'),
        usesToastr: true
      };
    } else if (window.showToaster) {
      pointsHistoryDateRangeToast = {
        toast: window.showToaster('info', 'Please select an end date.'),
        usesToastr: false
      };
    }
  }
  let chartDateRangeToast = null;

  function clearChartDateRangeToast() {
    if (chartDateRangeToast && window.toastr) {
      window.toastr.clear(chartDateRangeToast);
      chartDateRangeToast = null;
    }
  }

function loadChartData(filter, startDate = '', endDate = '') {
  $.getJSON('/points/chart-data/', { date_filter: filter, start_date: startDate, end_date: endDate })
    .done(function (response) {
      if (!window.referralChart) return;
      window.referralChart.data.labels = response.labels;
      window.referralChart.data.datasets = Object.entries(response.chart_data).map(([label, data], i) => ({
        label, data, borderColor: colors[i] || '#000000', borderWidth: 2, tension: 0,
        pointRadius: 3, pointBackgroundColor: '#FFFFFF', pointBorderColor: colors[i] || '#000000'
      }));
      window.referralChart.update();
    }).fail(function () { toastr.error('Failed to filter points chart.'); });
}

$(document).on('click', '.pointsChartFilter', function () {
  const filter = $(this).data('filter');
  loadChartData(filter);
  $('.points-chart-custom').closest('.dropdown').find('.filterDropdown, .datepicker-container').hide();
});

$(document).on('click', '.points-chart-custom', function () {
  clearChartDateRangeToast();
  chartCustomStart = '';
  const $dropdown = $(this).closest('.dropdown');
  const $picker = $dropdown.find('.datepicker-inline');
  const $container = $dropdown.find('.datepicker-container');
  if ($.fn.datepicker && $picker.length) {
    if (!$picker.hasClass('hasDatepicker')) {
      $picker.datepicker();
    }
    $picker.datepicker('option', {
      dateFormat: 'yy-mm-dd',
      changeMonth: true,
      changeYear: true,
      yearRange: '2000:2035',
      firstDay: 0,
      dayNamesMin: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
      monthNamesShort: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      beforeShowDay: function (date) {
        const dateText = $.datepicker.formatDate("yy-mm-dd", date);
        const classes = [];
        if (chartCustomStart && dateText === chartCustomStart) {
          classes.push("hospital-date-range-start");
        }
        return [true, classes.join(" "), ""];
      },
      onSelect: function (dateText) {
        if (!chartCustomStart) {
          chartCustomStart = dateText;
          if (window.toastr) {
            window.toastr.info("Please select an end date.");
          } else if (window.showToaster) {
            window.showToaster("info", "Please select an end date.");
          }
          $picker.datepicker('refresh');
          return;
        }
        clearChartDateRangeToast();
        let first = chartCustomStart, last = dateText;
        if (first > last) [first, last] = [last, first];
        loadChartData('custom', first, last);
        $container.addClass('hidden').hide();
        chartCustomStart = '';
        $picker.datepicker('refresh');
      }
    });
    $picker.datepicker('refresh');
    $container.removeClass('hidden').show();
    $(this).closest('.filterDropdown').addClass('hidden').hide();
  }
});

function allrewards(search = '', dateRange = '', page = 1) {
  dateRange = dateRange || rewardsDateRange;
  $.ajax({
    url: '/points/get-cards/',
    data: {
      search: search,
      daterange: dateRange,
      start_date: rewardsStartDate,
      end_date: rewardsEndDate,
      page: page,
      limit: limit
    },
    method: 'GET',
    success: function (response) {
      if (response.error) {
        $('#featured-rewards').empty().append($('<p>').addClass('rw-empty col-span-full').text(response.error));
        $('#pagination-numbers1').empty();
        return;
      }
      $('#featured-rewards').html(response.html || '<p class="rw-empty col-span-full">No active coupons match your search.</p>');
      setupPagination(response.pagination?.num_pages || 1, response.pagination?.page || 1);
    },
    error: function () {
      toastr.error("Failed to load rewards.");
    }
  });
}
function setupPagination(totalPages, currentPage) {
  let paginationHtml = '';

  // function pageBtn(i) {
  //   return `<button 
  //           class="px-3 py-2 rounded-lg cursor-pointer font-normal text-xs ${i === currentPage ? 'bg-living-coral text-white' : 'bg-pagination'}" 
  //           data-page="${i}">
  //           ${i}
  //       </button>`;
  // }
  function pageBtn(i) {
    return `<button
          class="featured-page-btn px-3 py-2 rounded-lg cursor-pointer font-normal text-xs ${i === currentPage ? 'bg-dodger-blue text-white' : 'bg-pagination'}"
          data-page="${i}">
          ${i}
      </button>`;
  }

  if (totalPages <= 5) {
    for (let i = 1; i <= totalPages; i++) {
      paginationHtml += pageBtn(i);
    }
  } else {
    // Always show first page
    paginationHtml += pageBtn(1);

    // Near start
    if (currentPage <= 3) {
      for (let i = 2; i <= 4; i++) {
        paginationHtml += pageBtn(i);
      }
      paginationHtml += `<span class="px-2">...</span>`;
      paginationHtml += pageBtn(totalPages);
    }
    // Middle
    else if (currentPage > 3 && currentPage < totalPages - 2) {
      paginationHtml += `<span class="px-2">...</span>`;
      for (let i = currentPage - 1; i <= currentPage + 1; i++) {
        paginationHtml += pageBtn(i);
      }
      paginationHtml += `<span class="px-2">...</span>`;
      paginationHtml += pageBtn(totalPages);
    }
    // Near end
    else {
      paginationHtml += `<span class="px-2">...</span>`;
      for (let i = totalPages - 3; i <= totalPages; i++) {
        paginationHtml += pageBtn(i);
      }
    }
  } 

  $('#pagination-numbers1').html(paginationHtml);

  $('#prevPage1').prop('disabled', currentPage === 1);
  $('#nextPage1').prop('disabled', currentPage === totalPages);
}

$(document).on('click', '.featured-page-btn', function () {
  const page = parseInt($(this).data('page'));
  currentPage = page;
  allrewards($('#allrewardssearch').val(), $('#dateRange').val(), page); // Adjust to your search/date filter inputs
});

$('#prevPage1').on('click', function () {
  if (currentPage > 1) {
    currentPage--;
    allrewards($('#allrewardssearch').val(), $('#dateRange').val(), currentPage);
  }
});

$('#nextPage1').on('click', function () {
  currentPage++;
  allrewards($('#allrewardssearch').val(), $('#dateRange').val(), currentPage);
});


function truncateDescriptions() {
  document.querySelectorAll('#popular-coupons .coupon-card .coupon-description').forEach(element => {
    const text = element.textContent.trim();
    if (text.length <= 100 && !/(.{4,})\1{3,}/.test(text)) return;

    const words = text.split(' ');
    element.textContent = words.length > 15
      ? words.slice(0, 15).join(' ') + '...'
      : text.substring(0, 80) + '...';
  });
}

// Call after coupons are loaded
// $(document).ready(function() {
//   truncateDescriptions();
// });

  // Listen for button click with data-tab="all-rewards"
  $('[data-tab="all-rewards"]').on('click', function () {
    allrewards();
    popular_coupons();
  });

  let currentPopularPage = 1;
  let totalPopularPages = 1;
  const popularLimit = 8;

  function popular_coupons(search = '', dateRange = '', page = 1, append = false) {
    dateRange = dateRange || rewardsDateRange;
    $.ajax({
      url: '/points/get-popular-coupons/',
      data: {
        search: search,
        daterange: dateRange,
        start_date: rewardsStartDate,
        end_date: rewardsEndDate,
        page: page,
        limit: popularLimit
      },
      method: 'GET',
      success: function(response) {
        if (response.error) {
          $('#popular-coupons').empty().append($('<p>').addClass('rw-empty').text(response.error));
          $('#pagination-numbers2').empty();
          return;
        }
        if (append) {
          $('#popular-coupons').append(response.html);
        } else {
          $('#popular-coupons').html(response.html || '<p class="rw-empty">No active coupons match your search.</p>');
        }
        truncateDescriptions();
        currentPopularPage = page;
        if (response.pagination) {
          totalPopularPages = response.pagination.num_pages;
          setupPopularPagination(response.pagination.num_pages, response.pagination.page);
        }
      },
      error: function() {
        if (!append) $('#popular-coupons').html('<p>Error loading coupons.</p>');
      },
      complete: function () {
        $('.view-more-popular-coupons').prop('disabled', false).removeClass('opacity-50');
      }
    });
  }

 function setupPopularPagination(totalPages, currentPage) {
    let paginationHtml = '';

    // function pageBtn(i) {
    //   return `<button 
    //         class="px-3 py-2 rounded-lg cursor-pointer font-normal text-xs popular-page-btn ${i === currentPage ? 'bg-living-coral text-white' : 'bg-pagination'}" 
    //         data-page="${i}">
    //         ${i}
    //     </button>`;
    // }
    function pageBtn(i) {
      return `<button
          class="popular-page-btn px-3 py-2 rounded-lg cursor-pointer font-normal text-xs ${i === currentPage ? 'bg-dodger-blue text-white' : 'bg-pagination'}"
          data-page="${i}">
          ${i}
      </button>`;
    }

    if (totalPages <= 5) {
      // Show all pages if 5 or fewer
      for (let i = 1; i <= totalPages; i++) {
        paginationHtml += pageBtn(i);
      }
    } else {
      // Always show first page
      paginationHtml += pageBtn(1);

      if (currentPage <= 3) {
        // Near start
        for (let i = 2; i <= 4; i++) {
          paginationHtml += pageBtn(i);
        }
        paginationHtml += `<span class="px-2">...</span>`;
        paginationHtml += pageBtn(totalPages);
      }
      else if (currentPage > 3 && currentPage < totalPages - 2) {
        // In the middle
        paginationHtml += `<span class="px-2">...</span>`;
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          paginationHtml += pageBtn(i);
        }
        paginationHtml += `<span class="px-2">...</span>`;
        paginationHtml += pageBtn(totalPages);
      }
      else {
        // Near the end
        paginationHtml += `<span class="px-2">...</span>`;
        for (let i = totalPages - 3; i <= totalPages; i++) {
          paginationHtml += pageBtn(i);
        }
      }
    }

    
    $('#pagination-numbers2').html(paginationHtml);

    $('#prevPage2').prop('disabled', currentPage === 1);
    $('#nextPage2').prop('disabled', currentPage === totalPages);
  }


  // Pagination button click events
  $(document).on('click', '.popular-page-btn', function () {
    const page = parseInt($(this).data('page'));
    currentPopularPage = page;
    popular_coupons($('#allrewardssearch').val(), $('#dateRange').val(), page);
  });

  $('#prevPage2').on('click', function () {
    if (currentPopularPage > 1) {
      currentPopularPage--;
      popular_coupons($('#allrewardssearch').val(), $('#dateRange').val(), currentPopularPage);
    }
  });

  $('#nextPage2').on('click', function () {
    currentPopularPage++;
    popular_coupons($('#allrewardssearch').val(), $('#dateRange').val(), currentPopularPage);
  });


  $(document).on('input change', '#allrewardssearch', function() {
      const search = $(this).val().trim();
      allrewards(search);
      popular_coupons(search);
  });  
  
  $(document).on("click", ".allRewardsCoupons .dateFilter", function() {
    rewardsDateRange = $(this).data('range') || '';
    rewardsStartDate = rewardsEndDate = '';
    allrewards($('#allrewardssearch').val().trim() || '', rewardsDateRange, 1);
    popular_coupons($('#allrewardssearch').val().trim() || '', rewardsDateRange, 1);
  });

  $(document).on('click', '.view-more-popular-coupons', function (event) {
    event.preventDefault();
    if (currentPopularPage < totalPopularPages) {
      $(this).prop('disabled', true).addClass('opacity-50');
      popular_coupons(
        $('#allrewardssearch').val().trim(),
        rewardsDateRange,
        currentPopularPage + 1,
        true
      );
    } else {
      // The current page already contains every matching coupon; keep it intact.
      document.getElementById('popular-coupons')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }
  });

  $(document).on('click', '.allRewardsCoupons .customDateFilter,.allRewardsCoupons .calendar-icon', function (e) {
    e.preventDefault();
    e.stopPropagation();
    const $dropdown = $(this).closest('.dropdown');
    const $filterDropdown = $(this).closest('.filterDropdown');
    const $datepickerContainer = $dropdown.find('.datepicker-container');
    const $picker = $dropdown.find('.datepicker-inline');
    if (!$.fn.datepicker || !$picker.length) {
        console.log('Datepicker not found');
        return;
    }
    rewardsDateRange = '';
    rewardsStartDate = '';
    rewardsEndDate = '';
    clearDateRangeToast(rewardsCustomDateToast);
    rewardsCustomDateToast = null;
    let firstDate = '';
    $picker.datepicker('option', 'dateFormat', 'yy-mm-dd');
    $picker.datepicker('option', 'changeMonth', true);
    $picker.datepicker('option', 'changeYear', true);
    $picker.datepicker('option', 'yearRange', '2000:2035');
    $picker.datepicker('option', 'firstDay', 0);
    $picker.datepicker('option', 'dayNamesMin', ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
    $picker.datepicker('option', 'monthNamesShort', ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
    $picker.datepicker('option', 'beforeShowDay', function (date) {
      const dateText = $.datepicker.formatDate("yy-mm-dd", date);
      const classes = [];
      if (rewardsStartDate && dateText === rewardsStartDate) {
        classes.push("hospital-date-range-start");
      }
      return [true, classes.join(" "), ""];
    });
    $picker.datepicker('option', 'onSelect', function (dateText) {
        if (!firstDate) {
            firstDate = dateText;
            rewardsStartDate = dateText;
            if (window.toastr) {
              window.toastr.info("Please select an end date.");
            } else if (window.showToaster) {
              window.showToaster("info", "Please select an end date.");
            }
            $picker.datepicker('refresh');
            return;
        }
        clearDateRangeToast(rewardsCustomDateToast);
        rewardsCustomDateToast = null;
        rewardsEndDate = dateText;
        if (rewardsStartDate > rewardsEndDate) {
            [rewardsStartDate, rewardsEndDate] = [
                rewardsEndDate,
                rewardsStartDate
            ];
        }
        const startDisplay = new Date(rewardsStartDate + 'T00:00:00')
            .toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric'
            });
        const endDisplay = new Date(rewardsEndDate + 'T00:00:00')
            .toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric'
            });
        $filterDropdown
            .find('.customDateLabel')
            .text(startDisplay + ' - ' + endDisplay);
        allrewards(
            $('#allrewardssearch').val().trim(),
            '',
            1
        );
        popular_coupons(
            $('#allrewardssearch').val().trim(),
            '',
            1
        );
        $datepickerContainer.addClass('hidden').hide();
        firstDate = '';
        $picker.datepicker('refresh');
    });
    $filterDropdown.addClass('hidden').hide();
    $datepickerContainer.removeClass('hidden').show();
});

  function fetchFilteredData(page = 1) {
    const search = $("input[name='search']").val();
      const startDate = $("#startDateInput").val();
      const endDate = $("#endDateInput").val();
      const dateFilter = $("#dateFilterInput").val();

      $.ajax({
        url: "/points/history/",
        data: {
          search: search,
          start_date: startDate,
          end_date: endDate,
          date_filter: dateFilter,
          page: page
        },
        success: function(data) {
          $("#pointsTable").html(data); // This now includes both table AND pagination
        }
      });
    }

  $("input[name='search']").on("input", function () {
      clearTimeout(window.searchTimeout);
      window.searchTimeout = setTimeout(fetchFilteredData, 400); // debounce
  });

  $("#startDateInput, #endDateInput").on("change", function () {
    fetchFilteredData();
  });

function applyDateFilter(type) {
  window.loadPointsHistoryFilter(type);
}

window.loadPointsHistoryFilter = function(type) {
  clearPointsHistoryDateRangeToast();
  $('#dateFilterInput').val(type);
  const rangeEnd = new Date();
  const today = new Date(rangeEnd);
  let start = "", end = new Date(rangeEnd);

  // Remove font-bold class from all filter options first
  $('.filter-dropdown-option div').removeClass('font-bold');
  
  if (type === "last_week") {
    start = new Date(today);
    start.setDate(start.getDate() - 7);
    // Add font-bold to the clicked option
    $('[onclick="applyDateFilter(\'last_week\')"]').addClass('font-bold');
  } else if (type === "last_month") {
    start = new Date(today);
    start.setMonth(start.getMonth() - 1);
    $('[onclick="applyDateFilter(\'last_month\')"]').addClass('font-bold');
  } else if (type === "last_year") {
    start = new Date(today);
    start.setFullYear(start.getFullYear() - 1);
    $('[onclick="applyDateFilter(\'last_year\')"]').addClass('font-bold');
  } else if (type === "custom") {
    const $dropdown = $('.points-history .filter-dropdown');
    const $picker = $dropdown.find('.datepicker-inline');
    const $container = $dropdown.find('.datepicker-container');
    let firstDate = '';
    if (!$picker.hasClass('hasDatepicker')) {
      $picker.datepicker();
    }
    $picker.datepicker('option', {
      dateFormat: 'yy-mm-dd',
      changeMonth: true,
      changeYear: true,
      yearRange: '2000:2035',
      firstDay: 0,
      dayNamesMin: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
      monthNamesShort: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      beforeShowDay: function (date) {
        const dateText = $.datepicker.formatDate("yy-mm-dd", date);
        const classes = [];
        if (firstDate && dateText === firstDate) {
          classes.push("hospital-date-range-start");
        }
        return [true, classes.join(" "), ""];
      },
      onSelect: function(dateText) {
        if (!firstDate) {
          firstDate = dateText;
          if (window.toastr) {
            window.toastr.info("Please select an end date.");
          } else if (window.showToaster) {
            window.showToaster("info", "Please select an end date.");
          }
          $picker.datepicker('refresh');
          return;
        }
        clearPointsHistoryDateRangeToast();
        let startDate = firstDate, endDate = dateText;
        if (startDate > endDate) [startDate, endDate] = [endDate, startDate];
        $('#startDateInput').val(startDate);
        $('#endDateInput').val(endDate);
        fetchFilteredData(1);
        $container.addClass('hidden').hide();
        firstDate = '';
        $picker.datepicker('refresh');
      }
    });
    $picker.datepicker('refresh');
    $('.points-history .dropdown-option, .points-history .filter-dropdown-option').addClass('hidden').hide();
    $container.removeClass('hidden').show();
    $('[onclick="applyDateFilter(\'custom\')"]').addClass('font-bold');
    return;
  }

  if (start && end) {
    $("#startDateInput").val(start.toISOString().split('T')[0]);
    $("#endDateInput").val(end.toISOString().split('T')[0]);
    fetchFilteredData();
  }
};
  $('[data-tab="points-history"]').on('click', function () {
    fetchFilteredData();
  });
  $(document).on('click', '.pagination-btn', function (e) {
    e.preventDefault();
    let page = $(this).data('page');
    fetchFilteredData(page);
  });



// $(document).on("click", ".claim-btn", function (e) {
//     e.preventDefault();
//     const $button = $(this);
//     const couponId = $button.data('coupon-id');
//     const code = $button.data('code') || '';

//     if (!couponId) {
//         return;
//     }

//     // Prevent duplicate clicks / concurrency
//     if ($button.prop('disabled') || $button.data('claiming')) {
//         return;
//     }

//     $button.data('claiming', true).prop('disabled', true);

//     $.ajax({
//         url: '/points/claim-coupon/',
//         type: 'POST',
//         contentType: 'application/json',
//         data: JSON.stringify({ coupon_id: couponId }),
//         headers: {
//             'X-CSRFToken': typeof getCSRFToken === 'function' ? getCSRFToken() : ''
//         },
//         success: function (response) {
//             $button.data('claiming', false);

//             if (response.status === 'success') {
//                 const redeemedCode = response.code || code;
//                 toastr.success('Coupon claimed! Code copied: ' + redeemedCode);
//                 if (navigator.clipboard && navigator.clipboard.writeText) {
//                     navigator.clipboard.writeText(redeemedCode).catch(function () {});
//                 }

//                 // Claiming copies/reserves the coupon; it does not change how
//                 // many times the coupon has actually been redeemed.
//                 $(`.claim-btn[data-coupon-id="${couponId}"]`).each(function () {
//                     const $btn = $(this);
//                     $btn.prop('disabled', true)
//                         .removeClass('bg-dodger-blue bg-blue-600 bg-living-coral text-white cursor-pointer')
//                         .addClass('bg-gray-400 text-white cursor-not-allowed opacity-75')
//                         .html(`#${redeemedCode} (Claimed) <span class="material-symbols-outlined text-[18px]">check_circle</span>`);
//                 });

//             } else if (response.status === 'already_claimed') {
//                 toastr.error(response.message || 'You have already claimed this coupon.');

//                 $(`.claim-btn[data-coupon-id="${couponId}"]`).each(function () {
//                     const $btn = $(this);
//                     $btn.prop('disabled', true)
//                         .removeClass('bg-dodger-blue bg-blue-600 bg-living-coral cursor-pointer')
//                         .addClass('bg-gray-400 text-white cursor-not-allowed opacity-75')
//                         .html(`#${code} (Claimed) <span class="material-symbols-outlined text-[18px]">check_circle</span>`);
//                 });

//             } else if (response.status === 'limit_reached') {
//                 toastr.warning(response.message || 'Coupon redemption limit reached.');

//                 if (response.redeemed_count !== undefined) {
//                     $(`.redeemed-count[data-coupon-id="${couponId}"]`).text(response.redeemed_count);
//                     $(`.redeemed-count-text[data-coupon-id="${couponId}"]`).text(`${response.redeemed_count}/${response.max_redemptions}`);
//                     $(`.redemption-progress-bar[data-coupon-id="${couponId}"]`).css('width', '100%');
//                 }

//                 $(`.claim-btn[data-coupon-id="${couponId}"]`).each(function () {
//                     const $btn = $(this);
//                     $btn.prop('disabled', true)
//                         .removeClass('bg-dodger-blue bg-blue-600 bg-living-coral cursor-pointer')
//                         .addClass('bg-gray-400 text-white cursor-not-allowed opacity-75')
//                         .html(`#${code} (Limit Reached) <span class="material-symbols-outlined text-[18px]">block</span>`);
//                 });

//             } else {
//                 $button.prop('disabled', false);
//                 toastr.error(response.message || 'Something went wrong.');
//             }
//         },
//         error: function (xhr, status, error) {
//             $button.data('claiming', false).prop('disabled', false);
//             let msg = 'Server error.';
//             try {
//                 const res = JSON.parse(xhr.responseText);
//                 if (res.message) msg = res.message;
//             } catch (e) {}
//             toastr.error(msg);
//         }
//     });
// });

$(document).on("click", ".claim-btn", async function (event) {
  event.preventDefault();
  const button = this;
  const couponId = button.dataset.couponId;
  if (!couponId || button.disabled || button.dataset.claiming === 'true') return;

  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content
    || document.querySelector('[name="csrfmiddlewaretoken"]')?.value
    || document.cookie.split('; ').find(row => row.startsWith('csrftoken='))?.split('=')[1]
    || '';
  button.dataset.claiming = 'true';
  button.disabled = true;
  const originalText = button.textContent.trim();
  button.textContent = 'Claiming...';

  try {
    const response = await fetch('/points/claim-coupon/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
      body: JSON.stringify({ coupon_id: couponId })
    });
    const result = await response.json();
    if (!response.ok || !['success', 'already_claimed'].includes(result.status)) {
      throw new Error(result.message || 'Coupon could not be claimed.');
    }

    document.querySelectorAll(`.claim-btn[data-coupon-id="${couponId}"]`).forEach((item) => {
      item.disabled = true;
      item.dataset.claiming = 'false';
      item.classList.add('bg-gray-400', 'cursor-not-allowed', 'opacity-75');
      item.classList.remove('cursor-pointer');
      item.replaceChildren(document.createTextNode(`${result.code || item.dataset.code} (Already Claimed) `));
      const icon = document.createElement('span');
      icon.className = 'material-symbols-outlined text-[18px]';
      icon.textContent = 'check_circle';
      item.appendChild(icon);
    });
    if (window.toastr) toastr.success(result.message || 'Coupon claimed successfully.');
    if ($('.rewards-claimed').is(':visible')) rewardClaimed();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    if (window.toastr) toastr.error(error.message || 'Coupon could not be claimed.');
  } finally {
    button.dataset.claiming = 'false';
  }
});


  $('[data-tab="rewards-claimed"]').on('click', function () {
    rewardClaimed();
  });

  const rewardClaimed = (search = '', startDate = claimedStartDate, endDate = claimedEndDate, page = 1, daterange = claimedDateRange) => {
    daterange = daterange || '';


    $.ajax({
      url: "/points/claimed-coupons/ajax/",
      method: "GET",
      beforeSend: function () {
        $("#claimedCouponsBody").html('<tr><td colspan="4" class="text-center py-4">Loading...</td></tr>');
      },
      data: {
        search: search,
        start_date: startDate,
        end_date: endDate,
        page: page,
        date_range: daterange
      },
      success: function (response) {
        // setTimeout(() => {
          $("#claimedCouponsBody").html(response.html);
          $("#claimed-pagination-container").html(response.pagination);
        // }, 5000);
      },
      error: function () {
        toastr.error("Failed to load claimed coupons.");
      }
    });
  };


  // Trigger pagination click
  $(document).on("click", ".claimed-pagination-btn", function () {
    const page = $(this).data("page");
    rewardClaimed($('#rewards-claimed-search').val().trim(), claimedStartDate, claimedEndDate, page, claimedDateRange);
  });



  $(document).on("click", ".rewardsClaimed .dateFilter", function() {
    $(".rewardsClaimed .dateFilter").removeClass('rewardsClaimedActive font-bold');
    $(this).addClass('rewardsClaimedActive').addClass('font-bold');
    claimedDateRange = $(this).data('range').trim();
    claimedStartDate = claimedEndDate = '';
    rewardClaimed($('#rewards-claimed-search').val().trim() || '', '', '', 1, claimedDateRange);
  });

  $(document).on('click', '.rewardsClaimed .calendar-icon, .rewardsClaimed .rewards-claimed-custom', function () {
    const $picker = $(this).closest('.dropdown').find('.datepicker-inline');
    clearDateRangeToast(claimedCustomDateToast);
    claimedCustomDateToast = null;
    let firstDate = '';
    if ($.fn.datepicker && $picker.length) {
      claimedDateRange = '';
      $picker.datepicker('option', 'dateFormat', 'yy-mm-dd');
      $picker.datepicker('option', 'changeMonth', true);
      $picker.datepicker('option', 'changeYear', true);
      $picker.datepicker('option', 'yearRange', '2000:2035');
      $picker.datepicker('option', 'firstDay', 0);
      $picker.datepicker('option', 'dayNamesMin', ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
      $picker.datepicker('option', 'monthNamesShort', ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
      $picker.datepicker('option', 'beforeShowDay', function (date) {
        const dateText = $.datepicker.formatDate("yy-mm-dd", date);
        const classes = [];
        if (firstDate && dateText === firstDate) {
          classes.push("hospital-date-range-start");
        }
        return [true, classes.join(" "), ""];
      });
      $picker.datepicker('option', 'onSelect', function (dateText) {
        if (!firstDate) {
          firstDate = dateText;
          claimedStartDate = dateText;
          if (window.toastr) {
            window.toastr.info("Please select an end date.");
          } else if (window.showToaster) {
            window.showToaster("info", "Please select an end date.");
          }
          $picker.datepicker('refresh');
          return;
        }
        clearDateRangeToast(claimedCustomDateToast);
        claimedCustomDateToast = null;
        claimedEndDate = dateText;
        if (claimedEndDate < claimedStartDate) [claimedStartDate, claimedEndDate] = [claimedEndDate, claimedStartDate];
        rewardClaimed($('#rewards-claimed-search').val().trim(), claimedStartDate, claimedEndDate, 1, '');
        $(this).closest('.datepicker-container').addClass('hidden').hide();
        firstDate = '';
        $picker.datepicker('refresh');
      });
      $picker.closest('.datepicker-container').removeClass('hidden').show();
      $(this).closest('.filterDropdown').addClass('hidden').hide();
    }
  });

  $(document).on('input change', '#rewards-claimed-search', function() {
      rewardClaimed($(this).val().trim() || '', claimedStartDate, claimedEndDate, 1, claimedDateRange);
  });  
 

  $(document).on('click', '.points-history .dropdown-btn', function (e) {
      e.stopPropagation();
      e.preventDefault();
      const $dropdown = $(this).closest('.dropdown');
      const $option = $dropdown.find('.dropdown-option');
      $('.points-history .dropdown-option').not($option).addClass('hidden').hide();
      $dropdown.find('.datepicker-container').addClass('hidden').hide();
      if ($option.is(':visible') && !$option.hasClass('hidden')) {
          $option.addClass('hidden').hide();
      } else {
          $option.removeClass('hidden').show();
      }
  });

  $(document).on('click', function (e) {
      if (!$(e.target).closest('.points-history .dropdown').length) {
          $('.points-history .dropdown-option').addClass('hidden').hide();
      }
  });

// $(document).ready(function () {
//   observeCards('featured-rewards', 'reward-card', function () {
//       setupPagination({
//         containerId: 'featured-rewards',
//         cardClass: 'reward-card',
//         prevBtnId: 'prevPage1',
//         nextBtnId: 'nextPage1',
//         paginationContainerId: 'pagination-numbers1',
//         cardsPerPage: 3
//       });
//     });

//     observeCards('popular-coupons', 'coupon-card', function () {
//       setupPagination({
//         containerId: 'popular-coupons',
//         cardClass: 'coupon-card',
//         prevBtnId: 'prevPage2',
//         nextBtnId: 'nextPage2',
//         paginationContainerId: 'pagination-numbers2',
//         cardsPerPage: 3
//       });
//     });
// });



  // function setupPagination({containerId, cardClass, prevBtnId, nextBtnId, paginationContainerId, cardsPerPage = 3}) {
  //   let currentPage = 1;

  //   function showPage(page) {
  //     const $cards = $(`#${containerId} .${cardClass}`);
  //     const totalPages = Math.ceil($cards.length / cardsPerPage);

  //     $cards.hide();
  //     const start = (page - 1) * cardsPerPage;
  //     const end = start + cardsPerPage;
  //     $cards.slice(start, end).show();

  //     $(`#${prevBtnId}`).prop("disabled", page === 1);
  //     $(`#${nextBtnId}`).prop("disabled", page === totalPages);

  //     updatePaginationNumbers(totalPages, page);
  //   }

  //   function updatePaginationNumbers(totalPages, activePage) {
  //     const $container = $(`#${paginationContainerId}`);
  //     $container.empty();

  //     for (let i = 1; i <= totalPages; i++) {
  //       $("<button></button>")
  //         .text(i)
  //         .addClass("px-3 py-2 rounded-lg cursor-pointer font-normal text-xs")
  //         .addClass(
  //           i === activePage
  //             ? `bg-${selectedColor} text-white`
  //             : "bg-pagination text-jet-black"
  //         )
  //         .on("click", function () {
  //           currentPage = i;
  //           showPage(currentPage);
  //         })
  //         .appendTo($container);
  //     }
  //   }

  //   $(`#${prevBtnId}`).on("click", function () {
  //     if (currentPage > 1) {
  //       currentPage--;
  //       showPage(currentPage);
  //     }
  //   });

  //   $(`#${nextBtnId}`).on("click", function () {
  //     const totalPages = Math.ceil(
  //       $(`#${containerId} .${cardClass}`).length / cardsPerPage
  //     );
  //     if (currentPage < totalPages) {
  //       currentPage++;
  //       showPage(currentPage);
  //     }
  //   });

  //   showPage(currentPage);
  // }

  // Theme color mapping
    const themeColors = {
        customers: 'vivid-orange',
        Advertiser: 'living-coral',
        points: 'violet-sky'
    };

    const path = window.location.pathname;

    // Default values
    let selectedColor = 'vivid-orange';
    let bgColor = '#F79E1B'; 

    // Assign based on path
    $.each(themeColors, function (keyword, color) {
        if (path.includes(keyword)) {
            selectedColor = color;
            bgColor = selectedColor === "vivid-orange"
                ? "#F79E1B"
                : selectedColor === "living-coral"
                    ? "#FF6F61"
                    : "#6B79F5";
            return false;
        }
    });

function observeCards(containerId, cardClass, callback) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const observer = new MutationObserver(() => {
    if ($(`#${containerId} .${cardClass}`).length > 0) {
      observer.disconnect(); // stop observing once found
      callback();
    }
  });

  observer.observe(container, { childList: true, subtree: true });
}
})();
// Load AFTER ngopoints.js
(function () {
  const palette = ['#0a7cf7', '#1e4d92', '#28a745', '#3aafa9', '#ff6f61'];

  // Figma chart look; also applies after date filtering
  if (window.Chart) {
    Chart.register({
      id: 'figmaStyle',
      beforeUpdate(chart) {
        if (chart.canvas.id !== 'referralChart') return;
        chart.options.maintainAspectRatio = false;
        ['x', 'y'].forEach(axis => {
          const scale = (chart.options.scales[axis] ||= {});
          scale.ticks ||= {};
          scale.ticks.color = '#1f1f1f';
          scale.ticks.padding = 8;
          scale.ticks.font = { family: 'Nunito', size: 15 };
          scale.grid ||= {};
          scale.grid.color = '#d1d5db';
          scale.grid.tickColor = '#1f1f1f';
          scale.border ||= {};
          scale.border.color = '#d1d5db';
        });
        chart.data.datasets.forEach((d, i) => {
          const c = palette[i % palette.length];
          const box = document.querySelector(`#referralCustomLegend [data-index="${i}"]`);
          Object.assign(d, { borderColor: c, pointBorderColor: c, pointHoverBorderColor: c,
            pointBackgroundColor: '#fff', borderWidth: 1.5, pointRadius: 3.5, clip: false, hidden: box ? !box.checked : false });
        });
        const max = Math.max(0, ...chart.data.datasets.flatMap(d => d.data.map(Number)));
        chart.options.scales.y.ticks.stepSize = max > 100 ? 200 : 5;
      }
    });
  }

  $('#referralCustomLegend').on('change', 'input', () => window.referralChart && window.referralChart.update());

  // Tabs + breadcrumb. The URL hash keeps the tab after reload and Back/Forward.
  const $tabs = $('.rw-tabs button');
  const findTab = name => $tabs.filter((i, el) => el.dataset.tab === name);

  function showTab(name) {
    const $tab = findTab(name);
    $tab.addClass('rw-on').siblings().removeClass('rw-on');
    $('#rwCrumb').text($tab.text().trim());
    $('.rw .tab-content').addClass('hidden').filter('.' + name).removeClass('hidden');
  }

  $tabs.on('click', function () {
    const name = this.dataset.tab;
    showTab(name);
    if (location.hash !== '#' + name) history.pushState(null, '', '#' + name);
  });

  $('#rwCrumbRoot').on('click', function (e) {
    e.preventDefault();
    findTab('points').trigger('click');
  });

  // click() (not showTab) so each tab also loads its data
  function openFromHash() {
    const name = location.hash.slice(1) || $tabs.filter('.rw-on').data('tab') || 'points';
    if (findTab(name).length) findTab(name).trigger('click');
  }
  $(window).on('popstate', openFromHash);
  $(openFromHash);

  // Rewards Claimed pagination: same Previous / numbers / Next as All Rewards.
  // Runs after ngopoints.js has inserted the server's response.
  $(document).ajaxSuccess(function (event, xhr, settings) {
    if (!settings.url.includes('/points/claimed-coupons/ajax/')) return;

    const current = Number(new URL(settings.url, location.origin).searchParams.get('page')) || 1;
    const $server = $('<div>').html((xhr.responseJSON && xhr.responseJSON.pagination) || '');
    const found = $server.find('[data-page], a, button').map((i, el) =>
      Number(el.dataset.page || el.textContent.trim()) || 0).get();
    const total = Math.max(current, 1, ...found);

    const button = (page, text, disabled, active) =>
      `<button type="button" class="claimed-pagination-btn${active ? ' is-active' : ''}" data-page="${page}"` +
      `${disabled ? ' disabled' : ''}${active ? ' aria-current="page"' : ''}>${text}</button>`;

    // first, last and the pages around the current one
    let html = button(current - 1, 'Previous', current === 1);
    let last = 0;
    for (let page = 1; page <= total; page++) {
      if (page !== 1 && page !== total && Math.abs(page - current) > 1) continue;
      if (page - last > 1) html += '<span>...</span>';
      html += button(page, page, false, page === current);
      last = page;
    }
    html += button(current + 1, 'Next', current === total);

    $('#claimed-pagination-container').addClass('rw-pages').html(html);
  });

})();

(function () {
  const form = document.getElementById('createCouponForm');
  if (!form) return;
  const $start = $('#ccStart'), $end = $('#ccEnd');
  const notify = (type, msg) => window.toastr ? window.toastr[type](msg) : alert(msg);

  if ($.fn.datepicker) {
    $('.rw-date').datepicker({
      beforeShow: (input, inst) => inst.dpDiv.addClass('datepicker-container'),
      dateFormat: 'dd/mm/y', minDate: 0, changeMonth: true, changeYear: true,
      onSelect: function () {
        if (this.id === 'ccStart') $end.datepicker('option', 'minDate', $start.datepicker('getDate'));
      }
    });
  }

  $(form).on('change', '[name="discount_type"]', function () {
    $('#ccUnit').text(this.value === 'percentage' ? '%' : '₹');
  });

  form.addEventListener('reset', function () {
    $('#ccUnit').text('%');
    if ($.fn.datepicker) $end.datepicker('option', 'minDate', 0);
  });

  const iso = $el => {
    const d = $el.datepicker('getDate');
    return d ? $.datepicker.formatDate('yy-mm-dd', d) : '';
  };

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const token = data.csrfmiddlewaretoken;
    delete data.csrfmiddlewaretoken;
    data.title = data.title.trim();
    data.code = data.code.trim();
    data.start_date = iso($start);
    data.end_date = iso($end);

    const value = Number(data.discount_value), limit = Number(data.usage_limit);
    if (!data.title) return notify('error', 'Enter a coupon title.');
    if (!(value > 0)) return notify('error', 'Discount value must be more than 0.');
    if (data.discount_type === 'percentage' && value > 100) return notify('error', 'Percentage cannot be more than 100.');
    if (!Number.isInteger(limit) || limit < 1) return notify('error', 'Usage limit must be a whole number, 1 or more.');
    if (!data.start_date || !data.end_date) return notify('error', 'Select the start and end dates.');
    if (data.end_date < data.start_date) return notify('error', 'End date cannot be before the start date.');

    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const response = await fetch('/points/create-coupon/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
        body: JSON.stringify(data)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.status !== 'success') throw new Error(result.message || 'Coupon could not be created.');
      form.reset();
      notify('success', result.message || 'Coupon created.');
    } catch (error) {
      notify('error', error.message);
    } finally {
      button.disabled = false;
    }
  });
})();