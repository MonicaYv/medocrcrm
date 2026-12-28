/* =========================================================
   CSRF
========================================================= */
function getCookie(name) {
  let cookieValue = null;
  if (document.cookie) {
    document.cookie.split(';').forEach(cookie => {
      cookie = cookie.trim();
      if (cookie.startsWith(name + '=')) {
        cookieValue = decodeURIComponent(cookie.slice(name.length + 1));
      }
    });
  }
  return cookieValue;
}

let doctorSavedServiceRows = [];
let doctorSavedVisitRows = [];
let pendingDeleteTarget = null;

/* =========================================================
   DROPDOWN UTILS
========================================================= */
function populateDropdown(dropdown, items) {
  const menu = dropdown.find('.dropdown-menu');
  menu.empty();
  (items || []).forEach(item => {
    $('<li>', {
      class: 'dropdown-item px-3 py-2 hover:bg-premium-light-blue cursor-pointer',
      text: item.name
    }).attr('data-id', item.id).appendTo(menu);
  });
}

/* =========================================================
   CARD INITIALIZERS
========================================================= */
function initDoctorServiceCard(card) {
  const categoryDropdown = card.find('.custom-dropdown').eq(0);
  const serviceDropdown  = card.find('.custom-dropdown').eq(1);
  populateDropdown(categoryDropdown, window.DOCTOR_DATA.categories);
  populateDropdown(serviceDropdown, window.DOCTOR_DATA.services);
  categoryDropdown.find('.selected-text').text('Select Category').removeAttr('data-id');
  serviceDropdown.find('.selected-text').text('Select Service').removeAttr('data-id');
}

function initDoctorVisitCard(card) {
  const dropdown = card.find('.custom-dropdown');
  populateDropdown(dropdown, window.DOCTOR_DATA.visit_types);
  dropdown.find('.selected-text').text('Select Visit Type').removeAttr('data-id');
}

/* =========================================================
   PAGE LOAD
========================================================= */
$(document).ready(function () {
  $('.services-list .service-card').each(function () { initDoctorServiceCard($(this)); });
  $('.visit-services-list .service-card').each(function () { initDoctorVisitCard($(this)); });
  fetchDoctorSavedServices();
});

/* =========================================================
   PRICE INPUT
========================================================= */
$(document).on('focus', '.doctor-price-input', function () {
  this.value = this.value.replace(/[₹,\s]/g, '');
  this.select();
});
$(document).on('blur', '.doctor-price-input', function () {
  const value = this.value.replace(/[^0-9.]/g, '');
  this.value = `₹ ${value === '' ? '0.00' : value}`;
});

/* =========================================================
   CARD TEMPLATES
========================================================= */
const serviceCardTemplate = () => `
  <div class="service-card rounded-lg px-4 py-6 relative bg-[#F9FAFB]">
    <button class="remove-service absolute top-3 right-3 text-ebony hover:text-red-500">✕</button>
    <div class="mb-4 custom-dropdown">
      <label class="text-base sm:text-lg text-jet-black font-semibold">Select Category</label>
      <div class="dropdown-trigger mt-2">
        <button type="button" class="w-full border border-slate-gray rounded-md px-3 py-3 text-left flex justify-between items-center">
          <span class="selected-text text-sm sm:text-base font-normal text-dark-gray">Select Category</span>
          <span class="material-symbols-outlined">keyboard_arrow_down</span>
        </button>
        <ul class="dropdown-menu hidden absolute z-20 mt-1 w-1/2 bg-white border border-dodger-blue rounded shadow text-sm sm:text-base text-dark-gray font-normal h-40 overflow-y-auto scroll"></ul>
      </div>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="custom-dropdown">
        <label class="text-base sm:text-lg text-jet-black font-semibold">Select Service</label>
        <div class="dropdown-trigger mt-2">
          <button type="button" class="w-full border border-slate-gray rounded-md px-3 py-3 text-left flex justify-between items-center">
            <span class="selected-text text-sm sm:text-base font-normal text-dark-gray">Select Service</span>
            <span class="material-symbols-outlined">keyboard_arrow_down</span>
          </button>
          <ul class="dropdown-menu hidden absolute z-20 mt-1 w-1/2 bg-white border border-dodger-blue rounded shadow text-sm sm:text-base text-dark-gray font-normal h-40 overflow-y-auto scroll"></ul>
        </div>
      </div>
      <div>
        <label class="text-base sm:text-lg text-jet-black font-semibold">Price</label>
        <input type="text" class="doctor-price-input w-full border border-slate-gray rounded-md px-3 py-3 mt-2 focus:outline-none" value="₹ 0.00">
      </div>
    </div>
  </div>
`;

const visitServiceCardTemplate = () => `
  <div class="service-card rounded-lg px-4 py-3 relative bg-[#F9FAFB]">
    <button class="remove-service-visit absolute top-3 right-3 text-ebony hover:text-red-500">✕</button>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="custom-dropdown">
        <label class="text-base sm:text-lg text-jet-black font-semibold">Visit Type</label>
        <div class="dropdown-trigger mt-2">
          <button type="button" class="w-full border border-slate-gray rounded-md px-3 py-3 text-left flex justify-between items-center">
            <span class="selected-text text-sm sm:text-base font-normal text-dark-gray">Select Visit Type</span>
            <span class="material-symbols-outlined">keyboard_arrow_down</span>
          </button>
          <ul class="dropdown-menu hidden absolute z-20 mt-1 w-1/2 bg-white border border-dodger-blue rounded shadow text-sm sm:text-base text-dark-gray font-normal h-40 overflow-y-auto scroll"></ul>
        </div>
      </div>
      <div>
        <label class="text-base sm:text-lg text-jet-black font-semibold">Price</label>
        <input type="text" class="doctor-price-input w-full border border-slate-gray rounded-md px-3 py-3 mt-2 focus:outline-none" value="₹ 0.00">
      </div>
    </div>
  </div>
`;

/* =========================================================
   ADD / REMOVE CARDS
========================================================= */
$(document).on('click', '.add-service', function () {
  const card = $(serviceCardTemplate());
  $('.services-list').append(card);
  initDoctorServiceCard(card);
});
$(document).on('click', '.add-service-visit', function () {
  const card = $(visitServiceCardTemplate());
  $('.visit-services-list').append(card);
  initDoctorVisitCard(card);
});
$(document).on('click', '.remove-service, .remove-service-visit', function (e) {
  e.preventDefault();
  const card = $(this).closest('.service-card');
  const list = card.parent();
  if (list.find('.service-card').length <= 1) {
    toastr.warning("At least one entry is required.");
    return;
  }
  const itemType = $(this).hasClass('remove-service-visit') ? 'visit' : 'service';
  if (!window.confirm(`Remove this ${itemType} from the form?`)) return;
  card.remove();
});

/* =========================================================
   CATEGORY → SERVICE FILTER
========================================================= */
$(document).on('mousedown', '.dropdown-item', function (e) {
  e.preventDefault();
  e.stopPropagation();
  const item = $(this);
  const dropdown = item.closest('.custom-dropdown');
  const card = item.closest('.service-card, .service-modal');
  const selectedId = item.data('id');
  const selectedText = item.text().trim();

  dropdown.find('.selected-text').text(selectedText).attr('data-id', selectedId);
  dropdown.find('.dropdown-menu').addClass('hidden');

  if (dropdown.is(card.find('.custom-dropdown').eq(0))) {
    const filteredServices = window.DOCTOR_DATA.services.filter(
      s => String(s.category_id) === String(selectedId)
    );
    const serviceDropdown = card.find('.custom-dropdown').eq(1);
    populateDropdown(serviceDropdown, filteredServices);
    serviceDropdown.find('.selected-text').text('Select Service').removeAttr('data-id');
  }
});

/* =========================================================
   FILE UPLOAD UI
========================================================= */
$(document).on('click', '.upload-btn, .upload-box', function (e) {
  e.stopPropagation();
  $(this).closest('.file-upload-wrapper').find('.file-input').trigger('click');
});
$(document).on('change', '.file-input', function () {
  const wrapper = $(this).closest('.file-upload-wrapper');
  const file = this.files[0];
  if (!file) return;
  wrapper.find('.file-name').text(file.name);
  wrapper.find('.remove-file').removeClass('hidden');
  wrapper.find('.submit-btn').prop('disabled', false)
    .removeClass('bg-light-gray cursor-not-allowed').addClass('bg-dodger-blue text-white');
});
$(document).on('click', '.remove-file', function (e) {
  e.stopPropagation();
  const wrapper = $(this).closest('.file-upload-wrapper');
  wrapper.find('.file-input').val('');
  wrapper.find('.file-name').text('Upload CSV File');
  $(this).addClass('hidden');
  wrapper.find('.submit-btn').prop('disabled', true)
    .removeClass('bg-dodger-blue text-white').addClass('bg-light-gray cursor-not-allowed');
});

/* =========================================================
   CSV UPLOAD
========================================================= */
function doctorNormaliseHeader(header) {
  return String(header || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}
function doctorParseCsv(csvText, fallbackHeaders) {
  const rows = [];
  let headers = null;
  String(csvText || '').split(/\r?\n/).forEach((line) => {
    if (!line.trim()) return;
    const values = parseCsvLine(line).map((value) => value.trim());
    if (!headers) {
      const candidate = values.map(doctorNormaliseHeader);
      const looksLikeHeader = candidate.some((key) =>
        ['category', 'service', 'service_name', 'price', 'amount', 'visit_type', 'visit', 'charge'].includes(key)
      ) && !values.some((value) => /^\d+(\.\d+)?$/.test(value));
      headers = looksLikeHeader ? candidate : fallbackHeaders.slice();
      if (looksLikeHeader) return;
    }
    rows.push(headers.reduce((row, header, index) => {
      row[header] = values[index] || '';
      return row;
    }, {}));
  });
  return rows;
}
function parseDoctorServiceCsv(csvText) {
  return doctorParseCsv(csvText, ['category', 'service', 'price']).map((row) => {
    const categoryName = row.category || row.category_name || '';
    const serviceName = row.service || row.service_name || row.service_description || '';
    const price = String(row.price || row.amount || row.charge || '').replace(/[^0-9.]/g, '');
    const category = (window.DOCTOR_DATA.categories || []).find(
      (item) => item.name.trim().toLowerCase() === categoryName.trim().toLowerCase()
    );
    const service = (window.DOCTOR_DATA.services || []).find((item) => {
      if (item.name.trim().toLowerCase() !== serviceName.trim().toLowerCase()) return false;
      return category ? String(item.category_id) === String(category.id) : true;
    });
    if (!category || !service || !price) return null;
    return { category, service, price };
  }).filter(Boolean);
}
function parseDoctorVisitCsv(csvText) {
  return doctorParseCsv(csvText, ['visit_type', 'price']).map((row) => {
    const visitName = row.visit_type || row.visit || row.type || row.name || '';
    const price = String(row.price || row.amount || row.charge || '').replace(/[^0-9.]/g, '');
    const visitType = (window.DOCTOR_DATA.visit_types || []).find(
      (item) => item.name.trim().toLowerCase() === visitName.trim().toLowerCase()
    );
    if (!visitType || !price) return null;
    return { visitType, price };
  }).filter(Boolean);
}

// const hasData = doctorSavedServiceRows.length || doctorSavedVisitRows.length;
    // if (!hasData) {
    //   $('.premium-section, .services-without-subscription').addClass('hidden');
    //   $('.home-section').removeClass('hidden');
    //   return;
    // }

    // $('.home-section').addClass('hidden');
    // $('.services-section').addClass('hidden');

    // $('.premium-section').removeClass('hidden');
    // $('.services-without-subscription').addClass('hidden');

function populateDoctorServiceCards(rows) {
  const $list = $('.services-section #step-1 .services-list');
  if (!$list.length) return;
  $list.empty();
  rows.forEach((row) => {
    const $card = $(serviceCardTemplate());
    initDoctorServiceCard($card);
    const $category = $card.find('.custom-dropdown').eq(0);
    $category.find('.selected-text').text(row.category.name).attr('data-id', row.category.id);
    const $service = $card.find('.custom-dropdown').eq(1);
    populateDropdown($service, (window.DOCTOR_DATA.services || []).filter(
      (item) => String(item.category_id) === String(row.category.id)
    ));
    $service.find('.selected-text').text(row.service.name).attr('data-id', row.service.id);
    $card.find('.doctor-price-input').val(`₹ ${row.price}`);
    $list.append($card);
  });
}
function populateDoctorVisitCards(rows) {
  const $list = $('.services-section #step-2 .visit-services-list');
  if (!$list.length) return;
  $list.empty();
  rows.forEach((row) => {
    const $card = $(visitServiceCardTemplate());
    initDoctorVisitCard($card);
    $card.find('.custom-dropdown').eq(0).find('.selected-text')
      .text(row.visitType.name).attr('data-id', row.visitType.id);
    $card.find('.doctor-price-input').val(`₹ ${row.price}`);
    $list.append($card);
  });
}

$(document).on('click', '.submit-btn', function () {
  const $wrapper = $(this).closest('.file-upload-wrapper');
  const csvType = $wrapper.data('csvType');
  if (!csvType) return;
  const file = $wrapper.find('.file-input')[0]?.files?.[0];
  if (!file) { toastr.error('Please select a CSV file first.'); return; }
  if (!file.name.toLowerCase().endsWith('.csv')) {
    toastr.error('Please upload a CSV file.');
    $wrapper.find('.file-input').val('');
    return;
  }
  const reader = new FileReader();
  reader.onload = function (event) {
    const csvText = event.target.result || '';
    const isVisit = csvType === 'visit';
    const rows = isVisit ? parseDoctorVisitCsv(csvText) : parseDoctorServiceCsv(csvText);
    if (!rows.length) {
      toastr.error(isVisit
        ? 'No valid visit rows found. CSV format: Visit Type, Price'
        : 'No valid service rows found. CSV format: Category, Service, Price');
      return;
    }
    if (isVisit) populateDoctorVisitCards(rows);
    else populateDoctorServiceCards(rows);
    toastr.success(`${rows.length} ${isVisit ? 'visit charge' : 'service'}${rows.length > 1 ? 's' : ''} imported successfully.`);
  };
  reader.onerror = function () { toastr.error('Unable to read the selected file.'); };
  reader.readAsText(file);
});

/* =========================================================
   COLLECT DATA
========================================================= */
function collectDoctorServices() {
  const services = [];
  $('.services-list .service-card').each(function () {
    const card = $(this);
    const categoryId = card.find('.custom-dropdown').eq(0).find('.selected-text').attr('data-id');
    const serviceId  = card.find('.custom-dropdown').eq(1).find('.selected-text').attr('data-id');
    let price = card.find('input').val() || "0";
    price = price.replace(/[₹,]/g, '').trim();
    if (!categoryId || !serviceId) return;
    services.push({ category_id: categoryId, service_id: serviceId, price: price || "0" });
  });
  return services;
}
function collectVisitCharges() {
  const visits = [];
  $('.visit-services-list .service-card').each(function () {
    const card = $(this);
    const visitTypeId = card.find('.selected-text').attr('data-id');
    let price = card.find('input').val() || "0";
    price = price.replace(/[₹,]/g, '').trim();
    if (!visitTypeId) return;
    visits.push({ visit_type_id: visitTypeId, price: price || "0" });
  });
  return visits;
}

/* =========================================================
   STEP NAVIGATION
========================================================= */
$(document).on('click', '#step-1 .step-btn[data-target="2"]', function (e) {
  if (!$('.services-section').attr('data-edit-id')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  submitDoctorServices();
});

$(document).on('click', '#step-2 .step-btn[data-target="3"]', function (e) {
  if ($('.services-section').attr('data-edit-id')) {
    e.preventDefault(); e.stopImmediatePropagation();
    submitDoctorServices();
    return;
  }
  const services = collectDoctorServices();
  const visits   = collectVisitCharges();
  if (!services.length && !visits.length) {
    toastr.error("Please add at least one service or visit charge");
    return;
  }
  renderDoctorSummary(services, visits);
  $('#step-1, #step-2').addClass('hidden');
  $('#step-3').removeClass('hidden');
  updateStepIndicator(3);
});

/* =========================================================
   STEP INDICATOR
========================================================= */
function updateStepIndicator(activeStep) {
  $('.step-circle').removeClass('active-step');
  $(`.step-circle[data-step="${activeStep}"]`).addClass('active-step');
  $('.step-label').removeClass('active-heading');
  $(`.step-label[data-step="${activeStep}"]`).addClass('active-heading');
  $('.step-line').each(function () {
    const lineStep = Number($(this).data('step'));
    $(this).toggleClass('active-line', lineStep < activeStep);
  });
}
$(document).on('click', '.step-btn[data-target]', function () {
  const target = Number($(this).data('target'));
  updateStepIndicator(target);
});

/* =========================================================
   SUMMARY RENDER (with 3-dot menu + edit/delete)
========================================================= */
function summaryCardHtml(title, price, id, type) {
  return `
    <div class="summary-card" data-id="${id}" data-type="${type}" data-title="${title}" data-price="${price}">
      <button type="button" class="card-menu-btn" aria-label="More options">⋮</button>
      <div class="card-menu hidden">
        <button type="button" class="card-edit-btn">
          <span class="material-symbols-outlined" style="font-size:18px;">edit</span> Edit
        </button>
        <button type="button" class="card-delete-btn">
          <span class="material-symbols-outlined" style="font-size:18px;">delete</span> Delete
        </button>
      </div>
      <div class="card-title">${title}</div>
      <div class="card-price">₹${price}</div>
    </div>
  `;
}

function renderDoctorSummary(services, visits) {
  const serviceBox = $('.summary-services').empty();
  const visitBox   = $('.summary-visits').empty();

  services.forEach(s => {
    const svcObj = (window.DOCTOR_DATA.services || []).find(x => String(x.id) === String(s.service_id));
    const title = svcObj ? svcObj.name : s.service_id;
    serviceBox.append(summaryCardHtml(title, s.price, s.service_id, 'service'));
  });
  visits.forEach(v => {
    const vtObj = (window.DOCTOR_DATA.visit_types || []).find(x => String(x.id) === String(v.visit_type_id));
    const title = vtObj ? vtObj.name : v.visit_type_id;
    visitBox.append(summaryCardHtml(title, v.price, v.visit_type_id, 'visit'));
  });
}

/* =========================================================
   SUMMARY 3-DOT MENU
========================================================= */
$(document).on('click', '.card-menu-btn', function (e) {
  e.stopPropagation();
  const $menu = $(this).siblings('.card-menu');
  $('.card-menu').not($menu).addClass('hidden');
  $menu.toggleClass('hidden');
});
$(document).on('click', function (e) {
  if (!$(e.target).closest('.card-menu, .card-menu-btn').length) {
    $('.card-menu').addClass('hidden');
  }
});

/* =========================================================
   SUMMARY EDIT → OPEN MODAL
========================================================= */
$(document).on('click', '.card-edit-btn', function (e) {
  e.stopPropagation();
  const $card = $(this).closest('.summary-card');
  const id = $card.data('id');
  const type = $card.data('type');
  const title = String($card.data('title') || '');
  const price = String($card.data('price') || '0');

  $card.find('.card-menu').addClass('hidden');

  const $modal = $('#editServiceModal');
  $modal.data('edit-id', id).data('edit-type', type);

  if (type === 'visit') {
    const vt = (window.DOCTOR_DATA.visit_types || []).find(
      v => v.name.trim().toLowerCase() === title.trim().toLowerCase()
    );
    const $dropdown = $modal.find('.custom-dropdown').eq(0);
    populateDropdown($dropdown, window.DOCTOR_DATA.visit_types);
    $dropdown.find('.selected-text').text(vt ? vt.name : 'Select Visit Type').attr('data-id', vt ? vt.id : '');
    $modal.find('#editServicePrice').val(`₹ ${price}`);
  } else {
    const svc = (window.DOCTOR_DATA.services || []).find(
      s => s.name.trim().toLowerCase() === title.trim().toLowerCase()
    );
    const cat = svc ? (window.DOCTOR_DATA.categories || []).find(
      c => String(c.id) === String(svc.category_id)
    ) : null;
    const $catDropdown = $modal.find('.custom-dropdown').eq(0);
    const $svcDropdown = $modal.find('.custom-dropdown').eq(1);
    populateDropdown($catDropdown, window.DOCTOR_DATA.categories);
    $catDropdown.find('.selected-text').text(cat ? cat.name : 'Select Category').attr('data-id', cat ? cat.id : '');
    populateDropdown($svcDropdown, svc
      ? (window.DOCTOR_DATA.services || []).filter(x => String(x.category_id) === String(svc.category_id))
      : window.DOCTOR_DATA.services
    );
    $svcDropdown.find('.selected-text').text(svc ? svc.name : 'Select Service').attr('data-id', svc ? svc.id : '');
    $modal.find('#editServicePrice').val(`₹ ${price}`);
  }

  $modal.removeClass('is-hidden');
});

$(document).on('click', '#closeEditModal', function () {
  $('#editServiceModal').addClass('is-hidden');
});
$(document).on('click', '#editServiceModal', function (e) {
  if (e.target === this) $(this).addClass('is-hidden');
});

/* =========================================================
   SUMMARY DELETE — CUSTOM CONFIRM + TOASTR
========================================================= */
$(document).on('click', '.card-delete-btn', function (e) {
  e.stopPropagation();
  const $card = $(this).closest('.summary-card');
  $card.find('.card-menu').addClass('hidden');
  pendingDeleteTarget = $card;
  $('#deleteConfirmModal').removeClass('is-hidden');
});

$(document).on('click', '#confirmDeleteCancel', function () {
  pendingDeleteTarget = null;
  $('#deleteConfirmModal').addClass('is-hidden');
});

$(document).on('click', '#confirmDeleteOk', function () {
  const $card = pendingDeleteTarget;
  $('#deleteConfirmModal').addClass('is-hidden');
  pendingDeleteTarget = null;
  if (!$card) return;

  $card.fadeOut(200, function () {
    $(this).remove();
    toastr.success('Item deleted successfully.');
  });
});

/* =========================================================
   SAVE (SINGLE SUBMIT)
========================================================= */
$(document).on('click', '#save-doctor-services', function (e) {
  e.preventDefault();
  submitDoctorServices();
});

function submitDoctorServices() {
  const services = collectDoctorServices();
  const visits   = collectVisitCharges();
  const $section = $('.services-section');
  const editId = $section.attr('data-edit-id');
  const editType = $section.attr('data-edit-type');

  if (!services.length && !visits.length) {
    toastr.error("Please add at least one service or visit charge");
    return;
  }

  const $saveButton = $('#save-doctor-services');
  $saveButton.prop('disabled', true);
  $.ajax({
    url: "/services/services/add-doctor-services/",
    method: "POST",
    headers: { "X-CSRFToken": getCookie("csrftoken") },
    contentType: "application/json",
    data: JSON.stringify({ services, visits, edit_id: editId || null, edit_type: editType || null }),
    success(res) {
      if (res.success) {
        toastr.success("Doctor services saved successfully");
        window.location.href = "/services/";
      } else {
        toastr.error("Failed to save services");
        $saveButton.prop('disabled', false);
      }
    },
    error(xhr) {
      toastr.error(xhr.responseJSON?.error || xhr.responseJSON?.message || "Something went wrong");
      $saveButton.prop('disabled', false);
    }
  });
}

/* =========================================================
   SAVE EDIT FROM MODAL
========================================================= */
$(document).on('click', '#saveEditService', function () {
  const $modal = $('#editServiceModal');
  const editId = $modal.data('edit-id');
  const editType = $modal.data('edit-type');
  const title = $modal.find('.custom-dropdown').eq(1).find('.selected-text').text().trim();
  const price = String($modal.find('#editServicePrice').val() || '0').replace(/[₹,\s]/g, '') || '0';

  if (!title || title === 'Select Service' || title === 'Select Visit Type') {
    toastr.error('Please select a valid option.');
    return;
  }

  $.ajax({
    url: "/services/services/add-doctor-services/",
    method: "POST",
    headers: { "X-CSRFToken": getCookie("csrftoken") },
    contentType: "application/json",
    data: JSON.stringify({
      services: editType === 'service' ? [{ service_id: editId, price }] : [],
      visits: editType === 'visit' ? [{ visit_type_id: editId, price }] : [],
      edit_id: editId,
      edit_type: editType
    }),
    success(res) {
      if (res.success) {
        toastr.success('Updated successfully');
        $modal.addClass('is-hidden');
        fetchDoctorSavedServices();
      } else {
        toastr.error('Update failed');
      }
    },
    error(xhr) {
      toastr.error(xhr.responseJSON?.error || 'Unable to update.');
    }
  });
});

/* =========================================================
   FETCH SAVED DATA → MAIN PAGE
========================================================= */
function fetchDoctorSavedServices() {
  $.getJSON("/services/doctor-services/", function (res) {
    if (!res.success) return;
    doctorSavedServiceRows = res.services || [];
    doctorSavedVisitRows = res.visits || [];
    renderDoctorServiceCards(doctorSavedServiceRows);
    renderDoctorVisitCards(doctorSavedVisitRows);

    const activeBtn = $('.tabs-inner .tab-btn[data-type="services"]');
    $('.tabs-inner .tab-btn').removeClass('active');
    activeBtn.addClass('active');
    $('.tabs-inner-content').addClass('hidden');
    $('.tabs-inner-content[data-type="services"]').removeClass('hidden');

    const indicator = $('.tabs-inner .tab-indicator');
    indicator.css({
      width: activeBtn.outerWidth(),
      height: activeBtn.outerHeight(),
      left: activeBtn.position().left,
      top: activeBtn.position().top,
      borderRadius: '6px',
      backgroundColor: '#ffffff',
      boxShadow: '0 4px 10px rgba(0,0,0,0.18)',
      border: '1px solid #BFDBFE'
    });
  }).fail(function (xhr) {
    console.error('Unable to load saved doctor services:', xhr.responseText || xhr.statusText);
  });
}

/* =========================================================
   MAIN PAGE CARDS
========================================================= */
function doctorMenuHtml() {
  return `
    <div class="absolute right-4 top-3 z-[9999]">
      <span class="material-symbols-outlined cursor-pointer more-btn">more_vert</span>
      <div class="more-dropdown hidden absolute right-0 top-7 bg-white rounded-[12px] w-[150px] z-[99999] px-3 py-2 shadow-lg">
        <button type="button" class="doctor-edit-btn w-full text-left py-2.5 text-[#1F2937] text-sm font-normal flex items-center gap-3 border-b border-[#E5E7EB] cursor-pointer">
          <img src="/static/images/edit-icon.svg" alt="edit" class="w-5 h-5"> Edit
        </button>
        <button type="button" class="delete-btn w-full text-left py-2.5 text-[#1F2937] text-sm font-normal flex items-center gap-3 cursor-pointer">
          <img src="/static/images/delete-icon.svg" alt="delete" class="w-5 h-5"> Delete
        </button>
      </div>
    </div>
  `;
}

function doctorCardHtml(title, price, id, type) {
  return `
    <div class="service-card bg-white border border-frost-white rounded-md shadow-12 h-[85px] w-full flex flex-col items-start px-4 py-3 relative overflow-visible gap-2"
         data-id="${id}" data-type="${type}">
      <div class="flex items-start justify-between w-full">
        <h3 class="min-w-0 pr-10 break-words text-sm sm:text-base font-semibold text-black">${title}</h3>
        ${doctorMenuHtml()}
      </div>
      <div class="flex items-center w-full">
        <span class="text-base sm:text-lg text-dodger-blue font-bold">₹${price}</span>
      </div>
    </div>
  `;
}

function renderDoctorServiceCards(services) {
  const premiumGrid = $('.premium-section [data-type="services"] .grid');
  const nonPremiumGrid = $('.services-without-subscription [data-type="services"] .grid');
  premiumGrid.empty(); nonPremiumGrid.empty();
  services.forEach(s => {
    const $card = $(doctorCardHtml(s.service, s.price, s.id, "service"));
    premiumGrid.append($card);
    nonPremiumGrid.append($card.clone());
  });
}
function renderDoctorVisitCards(visits) {
  const premiumGrid = $('.premium-section [data-type="visit-charges"] .grid');
  const nonPremiumGrid = $('.services-without-subscription [data-type="visit-charges"] .grid');
  premiumGrid.empty(); nonPremiumGrid.empty();
  visits.forEach(v => {
    const $card = $(doctorCardHtml(v.visit_type, v.price, v.id, "visit"));
    premiumGrid.append($card);
    nonPremiumGrid.append($card.clone());
  });
}

/* Load AFTER service-doctor.js. Overrides its three render functions. */

$('head').append(`<style>
.ds-grid,.summary-services,.summary-visits,.premium-section [data-type] .grid,.services-without-subscription [data-type] .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
@media(max-width:767px){.ds-grid,.summary-services,.summary-visits,.premium-section [data-type] .grid,.services-without-subscription [data-type] .grid{grid-template-columns:1fr}}
.ds-card{position:relative;background:#fff;border:1px solid #eef2f7;border-radius:8px;box-shadow:0 2px 8px rgba(15,23,42,.08);padding:12px 48px 12px 16px;min-height:74px}
.ds-title{font-size:15px;font-weight:600;color:#111827;overflow-wrap:anywhere}
.ds-price{font-size:16px;font-weight:700;color:#007bff;margin-top:4px}
.ds-dots{position:absolute;top:10px;right:10px;cursor:pointer;color:#374151}
.ds-menu{position:absolute;top:38px;right:12px;width:140px;background:#fff;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:4px 14px;z-index:60}
.ds-menu button{display:flex;gap:10px;align-items:center;width:100%;padding:10px 0;font-size:14px;cursor:pointer}
.ds-menu button+button{border-top:1px solid #e5e7eb}
#step-3 .pay-strip{display:flex;justify-content:space-between;align-items:center;gap:16px;border:1px solid #93c5fd;border-radius:10px;padding:14px 16px}
#step-3 .pay-btn{background:#007bff;color:#fff;border-radius:8px;padding:10px 24px;width:100%;max-width:210px;text-align:center;font-weight:600;font-size:14px}
.ds-nav button{width:100%;max-width:210px;padding:10px;border-radius:8px;font-size:14px}
.ds-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px}
.ds-backdrop.hidden{display:none}
.ds-box{background:#fff;border-radius:10px;width:100%;max-width:480px;max-height:90vh;overflow-y:auto;padding:18px}
.ds-head{display:flex;justify-content:space-between;align-items:center;font-size:18px;font-weight:700;border-bottom:1px solid #3b9cff;padding-bottom:10px;margin-bottom:14px}
.ds-box .ds-row.service-modal{padding:0;margin-bottom:14px;box-shadow:none;max-width:none}
.ds-btn{border:1px solid #007bff;border-radius:8px;padding:9px 16px;font-size:14px;color:#007bff;cursor:pointer}
.ds-fill{background:#007bff;color:#fff;width:100%;margin-top:14px}
.ds-fab{display:flex;margin:16px 0 0 auto;width:48px;height:48px;border-radius:50%;background:#007bff;color:#fff;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 6px 14px rgba(0,123,255,.4)}
.ds-fab.hidden{display:none}
.home-section>div:first-child{gap:16px}
@media(min-width:1024px){
.home-section>div:first-child{height:auto;min-height:440px}
.home-section>div:first-child>div:first-child{flex:3 1 0;min-width:0}
.home-section>div:first-child>div:last-child{flex:2 1 0;min-width:0;max-width:none;height:auto}
.home-section>div:first-child>div:first-child{align-self:stretch}
.home-section>div:first-child .hospital-banner{position:absolute;inset:0;height:auto}}
.home-section>div:last-child{background:#fff;border:1px solid #eef2f7;border-radius:10px;padding:16px;box-shadow:0 4px 16px rgba(15,23,42,.12)}
.ds-panel{background:#f9fafb;border-radius:8px;padding:16px;margin-top:16px}
.ds-crumb{display:flex;align-items:center;gap:6px;font-size:12px;color:#6b7280}
</style>`);

const dsEsc = v => $('<div>').text(v ?? '').html().replace(/"/g, '&quot;');
const dsFind = (list, id) => (window.DOCTOR_DATA[list] || []).find(x => String(x.id) === String(id)) || {};
const dsMoney = v => Number(v || 0).toLocaleString('en-IN');

function dsCard(title, price, data) {
  return $(`<div class="ds-card">
    <div class="ds-title">${dsEsc(title)}</div><div class="ds-price">₹${dsMoney(price)}</div>
    <button type="button" class="ds-dots material-symbols-outlined" aria-label="More options">more_vert</button>
    <div class="ds-menu hidden">
      <button type="button" class="ds-edit"><span class="material-symbols-outlined !text-lg">edit</span>Edit</button>
      <button type="button" class="ds-delete"><span class="material-symbols-outlined !text-lg">delete</span>Delete</button>
    </div></div>`).data('item', data);
}

/* ---------- Step 3 summary (read from the form) ---------- */
function renderDoctorSummary() {
  const $s = $('.summary-services').empty(), $v = $('.summary-visits').empty();
  $('.services-list .service-card, .visit-services-list .service-card').each(function () {
    const $row = $(this);
    const type = $row.parent().hasClass('visit-services-list') ? 'visit' : 'service';
    const ids = $row.find('.selected-text').map((i, e) => $(e).attr('data-id')).get();
    const id = type === 'visit' ? ids[0] : ids[1];
    if (!id) return;
    const price = $row.find('.doctor-price-input').val().replace(/[₹,\s]/g, '');
    const item = { type, price, source: $row, category_id: ids[0], service_id: ids[1], visit_type_id: ids[0] };
    (type === 'visit' ? $v : $s).append(dsCard(dsFind(type === 'visit' ? 'visit_types' : 'services', id).name, price, item));
  });
}

/* ---------- Main page + premium partials ---------- */
function dsRenderSaved(type, rows) {
  const key = type === 'visit' ? 'visit-charges' : 'services';
  const $grids = $(`.ds-grid[data-kind="${type}"], .premium-section [data-type="${key}"] .grid, .services-without-subscription [data-type="${key}"] .grid`);
  $grids.empty();
  rows.forEach(r => $grids.each(function () {
    const title = type === 'visit' ? r.visit_type : `${r.service} · ${r.category}`;
    $(this).append(dsCard(title, r.price, { ...r, type, saved: true }));
  }));
  dsToggleHome();
}
function renderDoctorServiceCards(rows) { dsRenderSaved('service', rows); }
function renderDoctorVisitCards(rows) { dsRenderSaved('visit', rows); }

const $dsTabs = $('.home-section .doctor-service-tabs');
const $dsEmpty = $dsTabs.next();
$dsEmpty.after(`<div class="ds-panel hidden"><div class="ds-grid" data-kind="service"></div><div class="ds-grid" data-kind="visit"></div>
  <button type="button" class="home-add-service ds-fab hidden" aria-label="Add services"><span class="material-symbols-outlined">add</span></button></div>`);

/* Breadcrumb, top left */
$('.home-section').parent().prepend(`<nav class="ds-crumb" aria-label="Breadcrumb">
  <a href="/">Home</a><span class="material-symbols-outlined !text-sm">chevron_right</span><span aria-current="page">Services</span></nav>`);

function dsToggleHome() {
  const type = $dsTabs.find('.tab-btn.active').data('type') === 'visit-charges-home' ? 'visit' : 'service';
  const has = (type === 'visit' ? doctorSavedVisitRows : doctorSavedServiceRows).length > 0;
  const label = type === 'visit' ? 'visit charges' : 'services';
  $dsEmpty.find('span.text-sm, span.text-base').last().text(
    has ? '' : `No ${label} added yet. Add ${label} to show them here.`
  );
  $dsEmpty.find('.home-add-service').text(type === 'visit' ? 'Add Visit Charge' : 'Add Service');
  $('.ds-grid[data-kind]').hide();
  $(`.ds-grid[data-kind="${type}"]`).css('display', has ? '' : 'none');
  $dsEmpty.toggleClass('hidden', has);
  $('.ds-fab').toggleClass('hidden', !has);
  $('.ds-panel').toggleClass('hidden', !has);
}
$dsTabs.on('click', '.tab-btn', function () {
  $(this).addClass('active').siblings('.tab-btn').removeClass('active');
  dsToggleHome();
});

/* ---------- Step 3 buttons ---------- */
$('#step-3 [data-target="2"]').text('Cancel').parent().addClass('ds-nav');
$('#save-doctor-services').text('Next');

/* ---------- Popups ---------- */
$('#editServiceModal').remove();
$('body').append(`
<div id="dsEdit" class="ds-backdrop hidden"><div class="ds-box">
  <div class="ds-head"><span class="ds-heading"></span><button type="button" class="ds-close" aria-label="Close">✕</button></div>
  <div class="ds-rows"></div>
  <button type="button" class="ds-btn ds-more">+ Add More Services</button>
  <button type="button" class="ds-btn ds-fill ds-save">Save</button>
</div></div>
<div id="dsDelete" class="ds-backdrop hidden"><div class="ds-box" style="max-width:380px">
  <div class="ds-head"><span>Delete item</span><button type="button" class="ds-close" aria-label="Close">✕</button></div>
  <p class="ds-msg text-sm"></p>
  <button type="button" class="ds-btn ds-fill ds-confirm" style="background:#dc2626;border-color:#dc2626">Delete</button>
</div></div>`);

let dsActive = null;

function dsDropdown(label) {
  return `<div class="custom-dropdown mb-3"><label class="font-semibold">${label}</label>
    <div class="dropdown-trigger mt-2 relative">
      <button type="button" class="w-full border border-slate-gray rounded-md px-3 py-3 flex justify-between items-center">
        <span class="selected-text text-sm">Select</span><span class="material-symbols-outlined">keyboard_arrow_down</span></button>
      <ul class="dropdown-menu hidden absolute z-20 mt-1 w-full bg-white border border-dodger-blue rounded shadow h-40 overflow-y-auto"></ul>
    </div></div>`;
}

function dsAddRow(type, item) {
  const visit = type === 'visit';
  const $row = $(`<div class="ds-row service-modal">
    ${visit ? dsDropdown('Visit Type') : dsDropdown('Select Category') + dsDropdown('Select Service')}
    <label class="font-semibold">Price</label>
    <input type="text" class="doctor-price-input w-full border border-slate-gray rounded-md px-3 py-3 mt-2" value="₹ ${item?.price || '0.00'}"></div>`);
  (visit ? initDoctorVisitCard : initDoctorServiceCard)($row);
  if (item) {
    const set = (i, list, id) => $row.find('.selected-text').eq(i).text(dsFind(list, id).name).attr('data-id', id);
    if (visit) set(0, 'visit_types', item.visit_type_id);
    else {
      set(0, 'categories', item.category_id);
      populateDropdown($row.find('.custom-dropdown').eq(1),
        window.DOCTOR_DATA.services.filter(s => String(s.category_id) === String(item.category_id)));
      set(1, 'services', item.service_id);
    }
  }
  $('#dsEdit .ds-rows').append($row);
}

$(document)
  .on('click', '.ds-dots', function (e) {
    e.stopPropagation();
    const $menu = $(this).siblings('.ds-menu');
    $('.ds-menu').not($menu).addClass('hidden');
    $menu.toggleClass('hidden');
  })
  .on('click', function () { $('.ds-menu').addClass('hidden'); })
  .on('click', '.ds-edit', function () {
    dsActive = $(this).closest('.ds-card').data('item');
    $('#dsEdit .ds-heading').text(dsActive.type === 'visit' ? 'Edit Visit Charge' : 'Edit Service');
    $('#dsEdit .ds-rows').empty();
    dsAddRow(dsActive.type, dsActive);
    $('#dsEdit').removeClass('hidden');
  })
  .on('click', '.ds-more', () => dsAddRow(dsActive.type))
  .on('click', '.ds-delete', function () {
    const $card = $(this).closest('.ds-card');
    dsActive = $card.data('item');
    $('#dsDelete .ds-msg').text(`Delete "${$card.find('.ds-title').text()}"? This cannot be undone.`);
    $('#dsDelete').removeClass('hidden');
  })
  .on('click', '.ds-close', function () { $(this).closest('.ds-backdrop').addClass('hidden'); })
  .on('click', '.ds-backdrop', function (e) { if (e.target === this) $(this).addClass('hidden'); });

function dsPost(url, payload) {
  return $.ajax({
    url, method: 'POST', contentType: 'application/json',
    headers: { 'X-CSRFToken': getCookie('csrftoken') },
    data: payload && JSON.stringify(payload)
  }).then(res => res.success ? res : $.Deferred().reject(res));
}

$('#dsEdit .ds-save').on('click', function () {
  const visit = dsActive.type === 'visit';
  const rows = $('#dsEdit .ds-row').map(function () {
    const ids = $(this).find('.selected-text').map((i, e) => $(e).attr('data-id')).get();
    const price = $(this).find('.doctor-price-input').val().replace(/[₹,\s]/g, '') || '0';
    if (visit) return ids[0] ? { visit_type_id: ids[0], price } : null;
    return ids[0] && ids[1] ? { category_id: ids[0], service_id: ids[1], price } : null;
  }).get();
  if (rows.length !== $('#dsEdit .ds-row').length) return toastr.error('Please complete every row.');

  if (!dsActive.saved) {           // not saved yet: update the form
    const $list = dsActive.source.parent();
    const make = visit ? visitServiceCardTemplate : serviceCardTemplate;
    const $new = $('#dsEdit .ds-row').map(function (i) {
      const $card = i ? $(make()).appendTo($list) : dsActive.source;
      if (i) (visit ? initDoctorVisitCard : initDoctorServiceCard)($card);
      $(this).find('.selected-text').each((n, el) => {
        $card.find('.selected-text').eq(n).text($(el).text()).attr('data-id', $(el).attr('data-id'));
      });
      $card.find('.doctor-price-input').val(`₹ ${rows[i].price}`);
      return $card[0];
    });
    renderDoctorSummary();
    $('#dsEdit').addClass('hidden');
    return;
  }

  const $btn = $(this).prop('disabled', true);
  const send = (list, id) => dsPost('/services/services/add-doctor-services/', {
    services: visit ? [] : list, visits: visit ? list : [],
    edit_id: id, edit_type: id ? dsActive.type : null
  });
  send(rows.slice(0, 1), dsActive.id)
    .then(() => rows.length > 1 ? send(rows.slice(1), null) : null)
    .then(() => { toastr.success('Saved'); $('#dsEdit').addClass('hidden'); })
    .fail(x => toastr.error(x.responseJSON?.error || 'Unable to save.'))
    .always(() => { $btn.prop('disabled', false); fetchDoctorSavedServices(); });
});

$('#dsDelete .ds-confirm').on('click', function () {
  $('#dsDelete').addClass('hidden');
  if (!dsActive.saved) {
    const $row = dsActive.source;
    if ($row.siblings('.service-card').length) $row.remove();
    else {
      (dsActive.type === 'visit' ? initDoctorVisitCard : initDoctorServiceCard)($row);
      $row.find('.doctor-price-input').val('₹ 0.00');
    }
    return renderDoctorSummary();
  }
  dsPost(`/services/doctor-service/${dsActive.type}/${dsActive.id}/delete/`)
    .then(() => { toastr.success('Deleted'); fetchDoctorSavedServices(); })
    .fail(x => toastr.error(x.responseJSON?.error || 'Unable to delete.'));
});

/* =========================================================
   MAIN PAGE: EDIT / DELETE
========================================================= */
$(document).on("click", ".doctor-edit-btn", function (e) {
  e.preventDefault(); e.stopPropagation();
  $(".more-dropdown").addClass("hidden");

  const card = $(this).closest(".service-card");
  const id = card.attr("data-id");
  const type = card.attr("data-type");

  const editRow = type === "visit"
    ? doctorSavedVisitRows.find(row => String(row.id) === String(id))
    : doctorSavedServiceRows.find(row => String(row.id) === String(id));

  if (!editRow) { toastr.error("This service could not be loaded for editing."); return; }

  $(".premium-section").addClass("hidden");
  $(".services-without-subscription").addClass("hidden");
  $(".home-section").addClass("hidden");
  $(".services-section").removeClass("hidden");

  if (type === "visit") {
    populateDoctorVisitCards([{ visitType: { id: editRow.visit_type_id, name: editRow.visit_type }, price: editRow.price }]);
    $("#step-2").removeClass("hidden");
    $("#step-1, #step-3").addClass("hidden");
    $('#step-2 .step-btn[data-target="3"]').text('Save Changes');
    updateStepIndicator(2);
  } else {
    populateDoctorServiceCards([{ category: { id: editRow.category_id, name: editRow.category }, service: { id: editRow.service_id, name: editRow.service }, price: editRow.price }]);
    $("#step-1").removeClass("hidden");
    $("#step-2, #step-3").addClass("hidden");
    $('#step-1 .step-btn[data-target="2"]').text('Save Changes');
    updateStepIndicator(1);
  }
  $(".services-section").attr("data-edit-id", id).attr("data-edit-type", type);
});

$(document).on('click', '#cancel-steps, #step-2 .step-btn[data-target="1"]', function (e) {
  if (!$('.services-section').attr('data-edit-id')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  window.location.href = '/services/';
});

$(document).on('click', '.delete-btn', function (e) {
  e.preventDefault(); e.stopPropagation();
  const card = $(this).closest('.service-card');
  const serviceId = card.attr('data-id');
  const serviceType = card.attr('data-type');
  if (!serviceId || !serviceType) { toastr.error("Service ID not found"); return; }
  if (!window.confirm("Are you sure you want to delete this?")) return;

  $.ajax({
    url: `/services/doctor-service/${serviceType}/${serviceId}/delete/`,
    method: "POST",
    headers: { "X-CSRFToken": getCookie("csrftoken") },
    success(res) {
      if (res.success) {
        toastr.success("Deleted successfully");
        fetchDoctorSavedServices();
      } else {
        toastr.error("Delete failed");
      }
    },
    error(xhr) {
      toastr.error(xhr.responseJSON?.error || "Unable to delete service. Please try again.");
    }
  });
});
