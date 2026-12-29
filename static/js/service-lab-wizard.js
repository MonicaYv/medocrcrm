(() => {
  const api = {
    list: '/services/get-services/',
    save: '/services/add-services',
    update: (type, id) => `/services/update-service/${type}/${id}/`,
    remove: (type, id) => `/services/delete-service/${type}/${id}/`
  };
  const data = window.LAB_SERVICES_DATA || {};
  const categories = data.categories || [];
  const packages = data.packages || [];
  const modes = data.mode_types || [];
  const state = { tests: [], collections: [], editItem: null, nextRowId: 0 };

  const escapeHtml = value => $('<div>').text(value == null ? '' : value).html();
  const money = value => Number(value || 0).toLocaleString('en-IN');

  function notify(type, message) {
    if (window.toastr && typeof window.toastr[type] === 'function') {
      window.toastr[type](message);
    } else {
      window.alert(message);
    }
  }

  function csrfToken() {
    const cookie = document.cookie.split(';').map(value => value.trim())
      .find(value => value.startsWith('csrftoken='));
    return cookie ? decodeURIComponent(cookie.slice('csrftoken='.length)) : '';
  }

  function postJson(url, payload) {
    return $.ajax({
      url,
      method: 'POST',
      contentType: 'application/json',
      headers: { 'X-CSRFToken': csrfToken() },
      data: JSON.stringify(payload)
    });
  }

  function dropdownMarkup(items, placeholder) {
    const options = items.map(item =>
      `<li class="dropdown-item px-3 py-2 hover:bg-premium-light-blue cursor-pointer" data-id="${escapeHtml(item.id)}">${escapeHtml(item.name)}</li>`
    ).join('');
    return `
      <div class="dropdown-trigger mt-2 relative">
        <button type="button" class="w-full border border-slate-gray rounded-md px-3 py-3 text-left flex justify-between items-center">
          <span class="selected-text text-sm sm:text-base font-normal text-dark-gray" data-id="">${escapeHtml(placeholder)}</span>
          <span class="material-symbols-outlined">keyboard_arrow_down</span>
        </button>
        <ul class="dropdown-menu hidden absolute z-20 mt-1 w-1/2 bg-white border border-dodger-blue rounded shadow text-sm sm:text-base text-dark-gray font-normal h-40 overflow-y-auto scroll">${options}</ul>
      </div>`;
  }

  function populateDropdown($dropdown, items, placeholder) {
    const $menu = $dropdown.find('.dropdown-menu').empty();
    items.forEach(item => {
      $('<li>', {
        class: 'dropdown-item px-3 py-2 hover:bg-premium-light-blue cursor-pointer',
        text: item.name
      }).attr('data-id', item.id).appendTo($menu);
    });
    $dropdown.find('.selected-text').text(placeholder).attr('data-id', '');
  }

  function selectDropdown($dropdown, id, label) {
    $dropdown.find('.selected-text').text(label).attr('data-id', id);
    $dropdown.find('.dropdown-menu').addClass('hidden');
  }

 function makeTestCard() {
  const rowId = `lab-row-${++state.nextRowId}`;
  const $card = $(`
    <div class="service-card rounded-lg px-4 py-6 relative bg-[#F9FAFB]" data-row-id="${rowId}">
      <button type="button" class="remove-service absolute top-3 right-3 text-ebony hover:text-red-500" aria-label="Remove test">✕</button>

      <div class="mb-4 custom-dropdown">
        <label class="text-[18px] sm:text-lg text-jet-black font-semibold">Select Category</label>
        ${dropdownMarkup(categories, 'Select Category')}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="custom-dropdown">
          <label class="text-[18px] sm:text-lg text-jet-black font-semibold">Select Test / Package</label>
          ${dropdownMarkup([], 'Select Test / Package')}
        </div>
        <div>
          <label class="text-[18px] sm:text-lg text-jet-black font-semibold">Price</label>
          <input type="text" class="lab-price-input w-full border border-slate-gray rounded-md px-3 py-3 mt-2 focus:outline-none" value="₹ 0.00">
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
        <div class="custom-dropdown">
          <label class="text-[18px] sm:text-lg text-jet-black font-semibold">Days</label>
          ${dropdownMarkup(
            [
              { id: '0', name: 'Same Day' },
              { id: '1', name: '1' },
              { id: '2', name: '2' },
              { id: '3', name: '3' },
              { id: '4', name: '4' },
              { id: '5', name: '5' },
              { id: '6', name: '6' },
              { id: '7', name: '7' },
              { id: '8', name: '8' },
              { id: '9', name: '9' },
              { id: '10', name: '10' }
            ],
            'Same Day'
          )}
        </div>
      </div>
    </div>`);
  return $card;
}

function makeCollectionCard() {
  const rowId = `lab-row-${++state.nextRowId}`;
  const $card = $(`
    <div class="service-card rounded-lg px-4 py-3 relative bg-[#F9FAFB]" data-row-id="${rowId}">
      <button type="button" class="remove-service-visit absolute top-3 right-3 text-ebony hover:text-red-500" aria-label="Remove collection mode">✕</button>

      <div class="custom-dropdown">
        <label class="text-base sm:text-lg text-jet-black font-semibold">Select Mode Type</label>
        ${dropdownMarkup(
          [
            { id: 'walkin', name: 'Walk-in Only' },
            { id: 'home', name: 'Home Collection' },
            { id: 'lab', name: 'Lab Visit' },
            { id: 'both', name: 'Walk-in + Home' }
          ],
          'Select Mode Type'
        )}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
        <div class="custom-dropdown">
          <label class="text-base sm:text-lg text-jet-black font-semibold">Region (optional)</label>
          ${dropdownMarkup(
            [
              { id: '5', name: 'Within 5 Km' },
              { id: '10', name: 'Within 10 Km' },
              { id: '15', name: 'Within 15 Km' },
              { id: '25', name: 'Within 25 Km' }
            ],
            'Within 5 Km'
          )}
        </div>
        <div>
          <label class="text-base sm:text-lg text-jet-black font-semibold">Price</label>
          <input type="text" class="lab-price-input w-full border border-slate-gray rounded-md px-3 py-3 mt-2 focus:outline-none" value="₹ 0.00">
        </div>
      </div>
    </div>`);
  return $card;
}
  function initializeTestCard($card) {
    if (!$card.attr('data-row-id')) $card.attr('data-row-id', `lab-row-${++state.nextRowId}`);
    const $category = $card.find('.custom-dropdown').eq(0);
    const $test = $card.find('.custom-dropdown').eq(1);
    populateDropdown($category, categories, 'Select Category');
    populateDropdown($test, [], 'Select Test / Package');
  }

  function initializeCollectionCard($card) {
    if (!$card.attr('data-row-id')) $card.attr('data-row-id', `lab-row-${++state.nextRowId}`);
    populateDropdown($card.find('.custom-dropdown').eq(0), modes, 'Select Collection Mode');
  }

  function setStep(step) {
    $('.step-content').addClass('hidden');
    $(`#step-${step}`).removeClass('hidden');
    $('.step-circle').removeClass('active-step');
    $(`.step-circle`).each(function () {
      if (Number($(this).data('step')) <= step) $(this).addClass('active-step');
    });
    $('.step-label').removeClass('active-heading');
    $('.step-label').each(function () {
      if (Number($(this).data('step')) <= step) $(this).addClass('active-heading');
    });
    $('.step-line').each(function () {
      $(this).toggleClass('active-line', Number($(this).data('step')) < step);
    });
    $('.main-section').animate({ scrollTop: 0 }, 250);
  }

  function emptyRow($row, collection) {
    if (collection) {
      selectDropdown($row.find('.custom-dropdown').eq(0), '', 'Select Collection Mode');
    } else {
      selectDropdown($row.find('.custom-dropdown').eq(0), '', 'Select Category');
      populateDropdown($row.find('.custom-dropdown').eq(1), [], 'Select Test / Package');
    }
    $row.find('.lab-price-input').val('₹ 0.00');
  }

  function getPrice($row) {
    return String($row.find('.lab-price-input').val() || '0')
      .replace(/[₹,\s]/g, '').trim();
  }

  function collectRows() {
    const tests = [];
    const collections = [];
    const selectedPackages = new Set();
    const selectedModes = new Set();
    let invalid = false;

    $('.services-list > .service-card').each(function () {
      const $row = $(this);
      const categoryId = $row.find('.custom-dropdown').eq(0).find('.selected-text').attr('data-id');
      const packageId = $row.find('.custom-dropdown').eq(1).find('.selected-text').attr('data-id');
      const price = getPrice($row);
      if (!categoryId && !packageId) return;
      if (!categoryId || !packageId || price === '' || !Number.isFinite(Number(price)) || Number(price) < 0) {
        invalid = true;
        return;
      }
      const category = categories.find(item => String(item.id) === String(categoryId));
      const testPackage = packages.find(item => String(item.id) === String(packageId));
      if (!category || !testPackage || String(testPackage.category_id) !== String(category.id)) {
        invalid = true;
        return;
      }
      if (selectedPackages.has(String(testPackage.id))) {
        invalid = true;
        return;
      }
      selectedPackages.add(String(testPackage.id));
      tests.push({
        rowId: $row.attr('data-row-id'),
        categoryId: String(category.id),
        categoryName: category.name,
        packageId: String(testPackage.id),
        packageName: testPackage.name,
        price
      });
    });

    $('.visit-services-list > .service-card').each(function () {
      const $row = $(this);
      const modeId = $row.find('.selected-text').attr('data-id');
      const price = getPrice($row);
      if (!modeId) return;
      if (price === '' || !Number.isFinite(Number(price)) || Number(price) < 0) {
        invalid = true;
        return;
      }
      const mode = modes.find(item => String(item.id) === String(modeId));
      if (!mode) {
        invalid = true;
        return;
      }
      if (selectedModes.has(String(mode.id))) {
        invalid = true;
        return;
      }
      selectedModes.add(String(mode.id));
      collections.push({
        rowId: $row.attr('data-row-id'),
        modeId: String(mode.id),
        modeName: mode.name,
        price
      });
    });

    // if (invalid) {
    //   notify('error', 'Please complete each selected option and enter a valid non-negative price.');
    //   return null;
    // }
    if (!tests.length && !collections.length) {
      notify('error', 'Please add at least one test/package or collection mode.');
      return null;
    }
    return { tests, collections };
  }

  function summaryCard(item, kind) {
    const title = kind === 'test'
      ? `${item.categoryName} · ${item.packageName}`
      : item.modeName;
    return `
      <div class="summary-card relative rounded-lg border border-frost-white bg-white shadow-12 p-4" data-row-id="${escapeHtml(item.rowId)}" data-kind="${kind}">
        <button type="button" class="card-menu-btn absolute top-2 right-3" aria-label="More options">⋮</button>
        <div class="card-menu hidden absolute right-3 top-9 z-20 min-w-[120px] rounded-lg bg-white py-1 shadow-xl">
          <button type="button" class="card-edit-btn block w-full px-4 py-2 text-left text-sm hover:bg-gray-100">Edit</button>
          <button type="button" class="card-delete-btn block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-gray-100">Delete</button>
        </div>
        <div class="card-title pr-6 text-sm sm:text-base font-semibold text-black">${escapeHtml(title)}</div>
        <div class="card-price mt-2 text-base sm:text-lg font-bold text-dodger-blue">₹${money(item.price)}</div>
      </div>`;
  }

  function renderSummary(rows) {
    const $tests = $('.summary-services').empty();
    const $collections = $('.summary-visits').empty();
    rows.tests.forEach(item => $tests.append(summaryCard(item, 'test')));
    rows.collections.forEach(item => $collections.append(summaryCard(item, 'collection')));
  }

  function renderHome() {
  const $tabs = $('.lab-service-tabs');
  if (!$tabs.length) return;
  const $empty = $tabs.next();
  let $panel = $('#lab-home-saved');
  if (!$panel.length) {
    $panel = $(`
      <div id="lab-home-saved" class="hidden mt-5">
        <div class="lab-home-grid hidden grid grid-cols-1 sm:grid-cols-2 gap-3" data-kind="test"></div>
        <div class="lab-home-grid hidden grid grid-cols-1 sm:grid-cols-2 gap-3" data-kind="collection"></div>
        <div class="flex justify-end mt-4">
          <button type="button" class="lab-add-from-home w-12 h-12 rounded-full bg-dodger-blue text-white flex items-center justify-center">
            <span class="material-symbols-outlined">add</span>
          </button>
        </div>
      </div>`);
    $empty.after($panel);
  }

  const $testGrid = $panel.find('.lab-home-grid[data-kind="test"]').empty();
  const $collectionGrid = $panel.find('.lab-home-grid[data-kind="collection"]').empty();
  state.tests.forEach(item => $testGrid.append(savedCard(item, 'test')));
  state.collections.forEach(item => $collectionGrid.append(savedCard(item, 'collection')));
  showHomeTab();

  // Home page par wizard always hidden
  $('.services-section').addClass('hidden');
}

  function savedCard(item, kind) {
    const title = kind === 'test'
      ? `${item.name || item.package || 'Test'} · ${item.category || ''}`.replace(/ · $/, '')
      : `${item.mode || 'Collection mode'}${item.region ? ` · ${item.region}` : ''}`;
    const type = kind === 'test' ? 'test-package' : 'collection-mode';
    const card = $(`
      <div class="relative rounded-md border border-frost-white bg-white shadow-12 p-4" data-kind="${kind}">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 break-words text-sm sm:text-base font-semibold text-black">${escapeHtml(title)}</div>
          <div class="relative shrink-0">
            <button type="button" class="lab-saved-menu-btn material-symbols-outlined" aria-label="More options">more_vert</button>
            <div class="lab-saved-menu hidden absolute right-0 top-7 z-30 min-w-[140px] rounded-lg bg-white p-2 shadow-xl">
              <button type="button" class="lab-saved-edit block w-full border-b border-gray-200 py-2 text-left text-sm">Edit</button>
              <button type="button" class="lab-saved-delete block w-full py-2 text-left text-sm text-red-600">Delete</button>
            </div>
          </div>
        </div>
        <div class="mt-2 text-base sm:text-lg font-bold text-dodger-blue">₹${money(item.price)}</div>
      </div>`);
    card.data('saved-item', { ...item, kind, type });
    return card;
  }

  function showHomeTab() {
    const $tabs = $('.lab-service-tabs');
    const $active = $tabs.find('.tab-btn.active').first();
    const kind = $active.data('type') === 'collection-mode-home' ? 'collection' : 'test';
    const items = kind === 'test' ? state.tests : state.collections;
    const $empty = $tabs.next();
    const $panel = $('#lab-home-saved');
    const $indicator = $tabs.find('.tab-indicator');
    const position = $active.position();
    if (position) {
      $indicator.css({
        left: position.left,
        top: position.top,
        width: $active.outerWidth(),
        height: $active.outerHeight()
      });
    }
    $panel.find('.lab-home-grid').addClass('hidden');
    if (items.length) {
      $empty.addClass('hidden');
      $panel.removeClass('hidden');
      $panel.find(`.lab-home-grid[data-kind="${kind}"]`).removeClass('hidden');
    } else {
      $panel.addClass('hidden');
      $empty.removeClass('hidden');
      $empty.find('span.text-sm, span.text-base').last().text(
        kind === 'test'
          ? 'At the moment, there are no Services in queue. Add your first test or package.'
          : 'No collection modes have been added yet. Add a collection mode to continue.'
      );
      $empty.find('.home-add-service').text(kind === 'test' ? 'Add Services' : 'Add Collection Mode');
    }
  }

  function renderSavedData(response) {
    state.tests = response.test_packages || [];
    state.collections = response.collection_modes || [];
    renderHome();
  }

  function loadSavedData() {
    $.getJSON(api.list)
      .done(response => {
        if (!response || response.success === false) {
          notify('error', response && response.message ? response.message : 'Unable to load saved lab services.');
          return;
        }
        renderSavedData(response);
      })
      .fail(xhr => {
        console.error('Unable to load saved lab services:', xhr.responseText || xhr.statusText);
        notify('error', 'Unable to load saved lab services.');
      });
  }

  function rowForId(rowId) {
    return $(`[data-row-id="${String(rowId).replace(/"/g, '\\"')}"]`).filter('.service-card').first();
  }

  function clearTestRow($row) {
    if ($('.services-list > .service-card').length === 1) {
      emptyRow($row, false);
    } else {
      $row.remove();
    }
  }

  function clearCollectionRow($row) {
    if ($('.visit-services-list > .service-card').length === 1) {
      emptyRow($row, true);
    } else {
      $row.remove();
    }
  }

  function beginEdit(item) {
    state.editItem = item;
    const $modal = $('#editServiceModal');
    const $dropdowns = $modal.find('.custom-dropdown');
    const $category = $dropdowns.eq(0);
    const $package = $dropdowns.eq(1);
    $modal.find('.modal-title').text(item.kind === 'test' ? 'Edit Test / Package' : 'Edit Collection Mode');
    $modal.find('.lab-price-input').val(`₹ ${item.price || '0.00'}`);
    $package.toggle(item.kind === 'test');
    $category.find('label').text(item.kind === 'test' ? 'Select Category' : 'Collection Mode');

    if (item.kind === 'test') {
      populateDropdown($category, categories, 'Select Category');
      populateDropdown($package, [], 'Select Test / Package');
      const category = categories.find(value => String(value.id) === String(item.category_id));
      const matchingPackages = packages.filter(value => String(value.category_id) === String(item.category_id));
      populateDropdown($package, matchingPackages, 'Select Test / Package');
      if (category) selectDropdown($category, category.id, category.name);
      if (item.package_id) {
        const testPackage = matchingPackages.find(value => String(value.id) === String(item.package_id));
        if (testPackage) selectDropdown($package, testPackage.id, testPackage.name);
      }
    } else {
      populateDropdown($category, modes, 'Select Collection Mode');
      const mode = modes.find(value => String(value.id) === String(item.mode_id));
      if (mode) selectDropdown($category, mode.id, mode.name);
    }
    $modal.removeClass('is-hidden');
  }

  function saveEditedItem() {
    const item = state.editItem;
    if (!item) return;
    const $modal = $('#editServiceModal');
    const price = getPrice($modal);
    if (price === '' || !Number.isFinite(Number(price)) || Number(price) < 0) {
      notify('error', 'Enter a valid non-negative price.');
      return;
    }
    let payload;
    if (item.kind === 'test') {
      const categoryId = $modal.find('.custom-dropdown').eq(0).find('.selected-text').attr('data-id');
      const packageId = $modal.find('.custom-dropdown').eq(1).find('.selected-text').attr('data-id');
      const testPackage = packages.find(value => String(value.id) === String(packageId));
      if (!categoryId || !testPackage || String(testPackage.category_id) !== String(categoryId)) {
        notify('error', 'Select a valid category and test/package.');
        return;
      }
      payload = {
        category_id: categoryId,
        package_id: packageId,
        name: testPackage.name,
        code: item.code || `LAB-${packageId}`,
        description: item.description || '',
        markers: item.markers || [],
        prep_required: Boolean(item.prep_required),
        price,
        compare_price: item.compare_price || null,
        lab_visit: item.lab_visit !== false,
        home_collection: item.home_collection !== false,
        radius: item.radius || '5 km',
        home_fee: item.home_fee || '0',
        status: item.status || 'active'
      };
    } else {
      const modeId = $modal.find('.custom-dropdown').eq(0).find('.selected-text').attr('data-id');
      if (!modeId) {
        notify('error', 'Select a collection mode.');
        return;
      }
      payload = { mode_id: modeId, region_id: item.region_id || null, price };
    }

    const $button = $('#saveEditService').prop('disabled', true);
    postJson(api.update(item.type, item.id), payload)
      .done(response => {
        if (!response || response.success === false) {
          notify('error', response && response.message ? response.message : 'Unable to update this item.');
          return;
        }
        $modal.addClass('is-hidden');
        state.editItem = null;
        notify('success', 'Lab service updated.');
        loadSavedData();
      })
      .fail(xhr => {
        const message = xhr.responseJSON && (xhr.responseJSON.message || xhr.responseJSON.error);
        notify('error', message || 'Unable to update this item.');
      })
      .always(() => $button.prop('disabled', false));
  }

  function saveAll() {
    const rows = collectRows();
    if (!rows) return;
    const tests = rows.tests.map((item, index) => ({
      name: item.packageName,
      code: `LAB-${item.packageId}-${Date.now()}-${index + 1}`,
      category_id: item.categoryId,
      package_id: item.packageId,
      price: item.price,
      status: 'active',
      lab_visit: true,
      home_collection: true
    }));
    const collections = rows.collections.map(item => ({
      mode_id: item.modeId,
      region_id: null,
      price: item.price
    }));
    const $button = $('#save-lab-services').prop('disabled', true);
    postJson(api.save, { services: tests, collections })
      .done(response => {
  if (!response || response.success === false) {
    notify('error', response && response.message ? response.message : 'Unable to save lab services.');
    return;
  }

  notify('success', 'Lab services saved successfully.');

  // reload ke saath catalog page open karo
  const url = new URL(window.location.href);
  url.searchParams.set('catalog', '1');
  window.location.replace(url.toString());
})
      .fail(xhr => {
        const message = xhr.responseJSON && (xhr.responseJSON.message || xhr.responseJSON.error);
        notify('error', message || 'Unable to save lab services.');
      })
      .always(() => $button.prop('disabled', false));
  }

  function parseCsvLine(line) {
    const columns = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"' && line[index + 1] === '"' && quoted) {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = !quoted;
      } else if (character === ',' && !quoted) {
        columns.push(value.trim());
        value = '';
      } else {
        value += character;
      }
    }
    columns.push(value.trim());
    return columns;
  }

  function importCsv(wrapper) {
    const file = wrapper.find('.file-input')[0].files[0];
    if (!file) return notify('error', 'Please select a CSV file first.');
    const isCollection = wrapper.data('csvType') === 'visit';
    const reader = new FileReader();
    reader.onload = event => {
      const rows = String(event.target.result || '').split(/\r?\n/).filter(line => line.trim());
      const first = rows.length ? parseCsvLine(rows[0]).map(value => value.toLowerCase()) : [];
      const header = first.some(value => /category|service|package|mode|visit|price/.test(value));
      const body = header ? rows.slice(1) : rows;
      let added = 0;
      body.forEach(line => {
        const columns = parseCsvLine(line);
        if (isCollection) {
          const modeName = columns[header ? Math.max(0, first.findIndex(value => /mode|visit/.test(value))) : 0];
          const price = columns[header ? Math.max(0, first.findIndex(value => /price|amount/.test(value))) : 1];
          const mode = modes.find(item => item.name.toLowerCase() === String(modeName || '').toLowerCase());
          if (!mode || price === undefined || !Number.isFinite(Number(price))) return;
          const $card = makeCollectionCard();
          initializeCollectionCard($card);
          selectDropdown($card.find('.custom-dropdown').eq(0), mode.id, mode.name);
          $card.find('.lab-price-input').val(`₹ ${price}`);
          $('.visit-services-list').append($card);
          added += 1;
        } else {
          const categoryIndex = header ? first.findIndex(value => /category/.test(value)) : 0;
          const packageIndex = header ? first.findIndex(value => /package|service|test/.test(value)) : 1;
          const priceIndex = header ? first.findIndex(value => /price|amount/.test(value)) : 2;
          const category = categories.find(item => item.name.toLowerCase() === String(columns[categoryIndex] || '').toLowerCase());
          const testPackage = packages.find(item =>
            item.name.toLowerCase() === String(columns[packageIndex] || '').toLowerCase() &&
            (!category || String(item.category_id) === String(category.id))
          );
          const price = columns[priceIndex];
          if (!category || !testPackage || price === undefined || !Number.isFinite(Number(price))) return;
          const $card = makeTestCard();
          initializeTestCard($card);
          const matching = packages.filter(item => String(item.category_id) === String(category.id));
          populateDropdown($card.find('.custom-dropdown').eq(1), matching, 'Select Test / Package');
          selectDropdown($card.find('.custom-dropdown').eq(0), category.id, category.name);
          selectDropdown($card.find('.custom-dropdown').eq(1), testPackage.id, testPackage.name);
          $card.find('.lab-price-input').val(`₹ ${price}`);
          $('.services-list').append($card);
          added += 1;
        }
      });
      if (!added) {
        notify('error', isCollection
          ? 'No valid rows found. Use Collection Mode, Price columns.'
          : 'No valid rows found. Use Category, Test / Package, Price columns.');
        return;
      }
      notify('success', `${added} row${added === 1 ? '' : 's'} added to the form.`);
    };
    reader.onerror = () => notify('error', 'Unable to read the selected CSV file.');
    reader.readAsText(file);
  }

  
  $(function () {
    $('.services-list > .service-card').each(function () { initializeTestCard($(this)); });
    $('.visit-services-list > .service-card').each(function () { initializeCollectionCard($(this)); });
    loadSavedData();
    showHomeTab();
  });

  $(document)
    .on('click', '.dropdown-trigger button', function (event) {
      event.stopPropagation();
      const $menu = $(this).closest('.dropdown-trigger').find('.dropdown-menu');
      $('.dropdown-menu').not($menu).addClass('hidden');
      $menu.toggleClass('hidden');
    })
    .on('click', '.dropdown-item', function (event) {
      event.preventDefault();
      event.stopPropagation();
      const $item = $(this);
      const $dropdown = $item.closest('.custom-dropdown');
      const $card = $item.closest('.service-card, #editServiceModal');
      const $cardDropdowns = $card.find('.custom-dropdown');
      const selectedId = $item.attr('data-id');
      selectDropdown($dropdown, selectedId, $item.text().trim());
      if ($dropdown.is($cardDropdowns.eq(0)) && $cardDropdowns.length > 1) {
        const filtered = packages.filter(item => String(item.category_id) === String(selectedId));
        populateDropdown($cardDropdowns.eq(1), filtered, 'Select Test / Package');
      }
    })
    .on('click', function (event) {
      if (!$(event.target).closest('.custom-dropdown').length) $('.dropdown-menu').addClass('hidden');
      if (!$(event.target).closest('.lab-saved-menu, .lab-saved-menu-btn').length) $('.lab-saved-menu').addClass('hidden');
      if (!$(event.target).closest('.card-menu, .card-menu-btn').length) $('.card-menu').addClass('hidden');
    })
    .on('focus', '.lab-price-input', function () {
      this.value = this.value.replace(/[₹,\s]/g, '');
      this.select();
    })
    .on('blur', '.lab-price-input', function () {
      const value = this.value.replace(/[^0-9.]/g, '');
      this.value = `₹ ${value || '0.00'}`;
    })
    .on('click', '.add-service', function () {
      const $card = makeTestCard();
      initializeTestCard($card);
      $('.services-list').append($card);
    })
    .on('click', '.add-service-visit', function () {
      const $card = makeCollectionCard();
      initializeCollectionCard($card);
      $('.visit-services-list').append($card);
    })
    .on('click', '.remove-service', function () {
      const $rows = $('.services-list > .service-card');
      if ($rows.length === 1) {
        notify('warning', 'At least one test/package row is required.');
        return;
      }
      $(this).closest('.service-card').remove();
    })
    .on('click', '.remove-service-visit', function () {
      const $rows = $('.visit-services-list > .service-card');
      if ($rows.length === 1) {
        notify('warning', 'At least one collection mode row is required.');
        return;
      }
      $(this).closest('.service-card').remove();
    })
    .on('click', '.step-btn[data-target]', function (event) {
      const target = Number($(this).data('target'));
      if (target === 3) {
        const rows = collectRows();
        if (!rows) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        renderSummary(rows);
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      setStep(target);
    })
    .on('click', '.home-add-service, .lab-add-from-home', function () {
      const activeTab = $('.lab-service-tabs .tab-btn.active').data('type');
      const step = activeTab === 'collection-mode-home' ? 2 : 1;
      $('.home-section').addClass('hidden');
      $('.services-section').removeClass('hidden');
      setStep(step);
    })
    .on('click', '#cancel-steps', function () {
      $('.services-section').addClass('hidden');
      $('.home-section').removeClass('hidden');
      setStep(1);
    })
    .on('click', '.lab-service-tabs .tab-btn', function () {
      $(this).addClass('active').siblings('.tab-btn').removeClass('active');
      showHomeTab();
    })
    .on('click', '#save-lab-services', saveAll)
    .on('click', '.card-menu-btn', function (event) {
      event.stopPropagation();
      const $menu = $(this).siblings('.card-menu');
      $('.card-menu').not($menu).addClass('hidden');
      $menu.toggleClass('hidden');
    })
    .on('click', '.card-edit-btn', function () {
      const $summary = $(this).closest('.summary-card');
      const $row = rowForId($summary.attr('data-row-id'));
      $summary.find('.card-menu').addClass('hidden');
      if (!$row.length) return;
      setStep($summary.attr('data-kind') === 'test' ? 1 : 2);
      $row[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    })
    .on('click', '.card-delete-btn', function () {
      const $summary = $(this).closest('.summary-card');
      const $row = rowForId($summary.attr('data-row-id'));
      const collection = $summary.attr('data-kind') === 'collection';
      $summary.find('.card-menu').addClass('hidden');
      if (!$row.length) return;
      if (!window.confirm('Remove this item from the summary?')) return;
      if (collection) clearCollectionRow($row);
      else clearTestRow($row);
      const rows = collectRows();
      if (rows) renderSummary(rows);
    })
    .on('click', '.upload-btn, .upload-box', function (event) {
      event.stopPropagation();
      $(this).closest('.file-upload-wrapper').find('.file-input').trigger('click');
    })
    .on('change', '.file-input', function () {
      const $wrapper = $(this).closest('.file-upload-wrapper');
      if (!this.files.length) return;
      $wrapper.find('.file-name').text(this.files[0].name);
      $wrapper.find('.remove-file').removeClass('hidden');
      $wrapper.find('.submit-btn').prop('disabled', false)
        .removeClass('bg-light-gray cursor-not-allowed').addClass('bg-dodger-blue text-white');
    })
    .on('click', '.remove-file', function (event) {
      event.stopPropagation();
      const $wrapper = $(this).closest('.file-upload-wrapper');
      $wrapper.find('.file-input').val('');
      $wrapper.find('.file-name').text('Upload CSV File');
      $(this).addClass('hidden');
      $wrapper.find('.submit-btn').prop('disabled', true)
        .removeClass('bg-dodger-blue text-white').addClass('bg-light-gray cursor-not-allowed');
    })
    .on('click', '.submit-btn', function () { importCsv($(this).closest('.file-upload-wrapper')); })
    .on('click', '.lab-saved-menu-btn', function (event) {
      event.stopPropagation();
      const $menu = $(this).siblings('.lab-saved-menu');
      $('.lab-saved-menu').not($menu).addClass('hidden');
      $menu.toggleClass('hidden');
    })
    .on('click', '.lab-saved-edit', function () {
      const item = $(this).closest('[data-kind]').data('saved-item');
      $('.lab-saved-menu').addClass('hidden');
      if (item) beginEdit(item);
    })
    .on('click', '.lab-saved-delete', function () {
      const item = $(this).closest('[data-kind]').data('saved-item');
      $('.lab-saved-menu').addClass('hidden');
      if (!item || !window.confirm('Delete this lab service? This cannot be undone.')) return;
      postJson(api.remove(item.type, item.id), {})
      .done(response => {
  if (!response || response.success === false) {
    notify('error', response && response.message ? response.message : 'Unable to save lab services.');
    return;
  }
  notify('success', 'Lab services saved successfully.');
  // catalog open karne ke liye query param ke saath reload
  const url = new URL(window.location.href);
  url.searchParams.set('catalog', '1');
  window.location.replace(url.toString());
})
        .fail(xhr => {
          const message = xhr.responseJSON && (xhr.responseJSON.message || xhr.responseJSON.error);
          notify('error', message || 'Unable to delete this item.');
        });
    })
    .on('click', '#closeEditModal', function () {
      $('#editServiceModal').addClass('is-hidden');
      state.editItem = null;
    })
    .on('click', '#editServiceModal', function (event) {
      if (event.target === this) {
        $(this).addClass('is-hidden');
        state.editItem = null;
      }
    })
    .on('click', '#saveEditService', saveEditedItem);
})();

// static/js/lab-catalog.js  (service-lab-wizard.js ke BAAD load karein)
(() => {
  const LIST = '/services/get-services/';
  const cats = (window.LAB_SERVICES_DATA || {}).categories || [];
  let data = { test: [], collection: [] }, tab = 'test', current = null, snapshot = '';

  const esc = v => $('<div>').text(v == null || v === '' ? '—' : v).html().replace(/"/g, '&quot;');
  const money = v => '₹' + Number(v || 0).toLocaleString('en-IN');
  const title = i => tab === 'test' ? (i.name || i.package) : i.mode;
  const category = i => i.category || (cats.find(c => String(c.id) === String(i.category_id)) || {}).name;
  const visit = i => [i.home_collection && 'Home', i.lab_visit && 'Lab'].filter(Boolean).join(' + ');
  const tat = i => i.report_tat || i.report_days;
  const status = i => i.status || 'active';
  const badge = i => {
    const c = { active: 'bg-green-50 text-green-600', draft: 'bg-yellow-50 text-yellow-600', paused: 'bg-orange-50 text-orange-600' }[status(i)] || 'bg-gray-100';
    return `<span class="px-3 py-1 rounded-full text-xs capitalize ${c}">${esc(status(i))}</span>`;
  };
  const date = v => v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—';

  function render() {
    const q = $('#lc-search').val().toLowerCase(), cat = $('#lc-category').val(), v = $('#lc-visit').val(), s = $('#lc-status').val();
    const test = tab === 'test';
    $('#lc-category, #lc-visit').toggle(test);
    const heads = test ? ['Test / Package', 'Category', 'Price', 'Collection', 'Report TAT', 'Bookings', 'Status', 'Updated', 'Actions']
      : ['Collection Mode', 'Region', 'Price', 'Status', 'Actions'];
    $('#lc-head').html('<tr>' + heads.map(h => `<th class="px-3 py-4 font-medium">${h}</th>`).join('') + '</tr>');
    const rows = data[tab].filter(i => status(i) !== 'archived'
      && [title(i), i.code, category(i)].join(' ').toLowerCase().includes(q)
      && (!s || status(i) === s) && (!test || ((!cat || category(i) === cat) && (!v || i[v]))));
    const td = x => `<td class="px-3 py-4">${x}</td>`;
    $('#lc-body').html(rows.map(i => {
      const actions = `<button type="button" class="lc-view material-symbols-outlined text-dodger-blue" aria-label="View details">visibility</button>
        <button type="button" class="lc-more material-symbols-outlined text-dodger-blue" aria-label="More actions">more_vert</button>`;
      const cells = test
        ? [`<b class="text-dodger-blue">${esc(title(i))}</b><br><small class="text-gray-500">${esc(i.code)}<br>${esc(i.description)}</small>`,
           esc(category(i)), `<b>${money(i.price)}</b>`, esc(visit(i)), esc(tat(i)), esc(i.bookings || 0), badge(i), date(i.updated_at)]
        : [esc(i.mode), esc(i.region), `<b>${money(i.price)}</b>`, badge(i)];
      return `<tr class="border-b border-gray-200" style="border-color:#e5e7eb" data-id="${esc(i.id)}">${cells.map(td).join('')}${td(actions)}</tr>`;
    }).join('') || `<tr><td colspan="${heads.length}" class="py-8 text-gray-500">No items found</td></tr>`);
  }

function isCatalogMode() {
  return new URLSearchParams(window.location.search).get('catalog') === '1';
}

function show() {
  const openCatalog = isCatalogMode();

  // catalog mode → home + wizard hide, catalog show
  // home mode → home show, wizard hide, catalog hide
  $('.home-section').toggleClass('hidden', openCatalog);
  $('.services-section').addClass('hidden');
  $('#lab-catalog').toggleClass('hidden', !openCatalog);

  if (openCatalog) {
    const params = new URLSearchParams(window.location.search);
    params.delete('catalog');
    const clean = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
    window.history.replaceState({}, '', clean);
  }
}
  const open = html => { $('#lc-box').html(html); $('#lc-modal').removeClass('hidden').addClass('flex'); };
  const close = () => $('#lc-modal').addClass('hidden').removeClass('flex');
  const btn = (act, label, cls) => `<button type="button" data-act="${act}" class="flex-1 rounded-lg border py-3 text-sm font-semibold ${cls}">${label}</button>`;
  const outline = 'border-dodger-blue text-dodger-blue';

  function details() {
    const i = current, test = tab === 'test';
    const list = x => Array.isArray(x) ? x.join(' · ') : x;
    const parameterCount = Array.isArray(i.markers) ? i.markers.length : Number(i.parameters_count || 0);
    const codeSummary = [i.code, parameterCount ? `${parameterCount} parameters` : ''].filter(Boolean).join(' · ');
    const collectionMethods = [
      visit(i),
      i.radius ? `Radius ${i.radius}` : '',
      `Home fee ${money(i.home_fee)}`
    ].filter(Boolean).join(' · ');
    const fields = test ? [['Included parameters', list(i.markers)], ['Sample type', i.sample_type],
      ['Preparation', i.preparation || (i.prep_required ? 'Preparation required.' : 'No special preparation required.')],
      ['Collection methods', collectionMethods],
      ['Report TAT', tat(i)], ['Availability', i.availability], ['Total bookings', i.bookings || 0], ['Last updated', date(i.updated_at)]]
      : [['Region', i.region], ['Last updated', date(i.updated_at)]];
    open(`<button type="button" data-act="close" class="absolute top-4 right-4 material-symbols-outlined" aria-label="Close">cancel</button>
      <h3 class="text-2xl font-bold pr-8">${esc(title(i))}</h3><p class="text-sm text-gray-500 border-b border-gray-200 pb-3" style="border-color:#e5e7eb">Catalog item details</p>
      <div class="flex justify-between mt-3"><span class="text-xs text-dodger-blue">${test ? esc(category(i)) : ''}</span>${badge(i)}</div>
      <p class="text-3xl font-bold mt-4">${money(i.price)}</p>
      ${test ? `<p class="text-sm text-gray-500 mb-2">${esc(codeSummary || i.description)}</p>` : ''}
      ${fields.map(f => `<div class="py-4 border-b border-slate-100" style="border-color:#f1f5f9"><p class="text-xs uppercase tracking-wide text-gray-400">${f[0]}</p><p class="text-base text-slate-800 mt-1">${esc(f[1])}</p></div>`).join('')}
      <div class="flex gap-3 mt-5">${test ? btn('duplicate', 'Duplicate', outline) : ''}${btn('edit', 'Edit', 'bg-dodger-blue border-dodger-blue text-white')}</div>`);
  }

  function confirmBox(heading, text, buttons, icon, color) {
    open(`${icon ? `<span class="material-symbols-outlined rounded-full p-2 ${color}">${icon}</span>` : ''}
      <h3 class="text-xl font-bold mt-3">${heading}</h3><p class="text-base text-gray-600 mt-2">${text}</p><div class="flex gap-3 mt-5">${buttons}</div>`);
  }

  function send(url, body, message) {
    const token = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
    $.ajax({ url, method: 'POST', contentType: 'application/json', headers: { 'X-CSRFToken': token }, data: JSON.stringify(body) })
      .done(r => {
        if (r && r.success === false) return window.toastr?.error(r.message || 'Action failed.');
        close(); window.toastr?.success(message); $.getJSON(LIST);
      })
      .fail(x => window.alert(x.responseJSON?.message || 'Action failed.'));
  }

  const payload = i => tab === 'test'
    ? { ...i, name: title(i), status: status(i) }
    : { mode_id: i.mode_id, region_id: i.region_id || null, price: i.price, status: status(i) };
  const update = (st, msg) => send(`/services/update-service/${tab === 'test' ? 'test-package' : 'collection-mode'}/${current.id}/`, { ...payload(current), status: st }, msg);

  function edit() {
    close();
    const type = tab === 'test' ? 'test-package' : 'collection-mode';
    const $t = $('<div hidden><button class="lab-saved-edit"></button></div>').attr('data-kind', tab)
      .data('saved-item', { ...current, kind: tab, type }).appendTo('body');
    $t.find('button').trigger('click'); // wizard ka existing edit modal
    $t.remove();
    snapshot = formState();
  }

  const formState = () => $('#editServiceModal .selected-text').map((_, e) => e.getAttribute('data-id')).get().join()
    + '|' + String($('#editServicePrice').val()).replace(/[^0-9.]/g, '');

  function act(name) {
    $('#lc-menu').addClass('hidden');
    if (name === 'close') close();
    if (name === 'edit') edit();
    if (name === 'duplicate') {
      const copy = payload(current);
      delete copy.id;
      if (tab === 'test') copy.code = `${current.code || 'LAB'}-COPY-${Date.now()}`;
      send('/services/add-services', tab === 'test' ? { services: [copy], collections: [] } : { services: [], collections: [copy] }, 'Item duplicated.');
    }
    if (name === 'pause') confirmBox('Pause this item?', 'Customers will no longer be able to book this item while it is paused.',
      btn('close', 'Keep Active', outline) + btn('do-pause', 'Pause', 'bg-orange-500 text-white'), 'pause', 'bg-orange-50 text-orange-500');
    if (name === 'archive') confirmBox('Archive this item?', 'This item will be removed from your active catalog. Existing bookings remain available.',
      btn('close', 'Cancel', 'text-gray-500') + btn('do-archive', 'Archive', 'bg-red-800 text-white'), 'archive', 'bg-red-50 text-red-500');
    if (name === 'do-pause') update('paused', 'Item paused.');
    if (name === 'do-archive') update('archived', 'Item archived.');
    if (name === 'discard') { close(); $('#editServiceModal').addClass('is-hidden'); }
  }

  // unsaved changes: wizard ke close handler se pehle pakdo
  document.addEventListener('click', e => {
    const modal = document.getElementById('editServiceModal');
    if ((e.target.id === 'closeEditModal' || e.target === modal) && formState() !== snapshot) {
      e.stopPropagation();
      confirmBox('Unsaved Changes', 'You have unsaved changes. Close without saving?',
        btn('close', 'Continue Editing', outline) + btn('discard', 'Discard Changes', 'bg-red-800 text-white'));
    }
  }, true);

  $(document).ajaxSuccess((e, xhr, opts) => {
    const r = xhr.responseJSON;
    if (opts.url !== LIST || !r || r.success === false) return;
    data = { test: r.test_packages || [], collection: r.collection_modes || [] };
    render(); show();
  });

  $('#lc-category').html('<option value="">All Categories</option>' + cats.map(c => `<option>${esc(c.name)}</option>`).join(''));

  $(document)
    .on('input change', '#lc-search, #lc-category, #lc-visit, #lc-status', render)
    .on('click', '#lc-reset', () => { $('#lc-search, #lc-category, #lc-visit, #lc-status').val(''); render(); })
    .on('click', '.lc-tab', function () {
      tab = $(this).data('tab');
      $('.lc-tab').removeClass('bg-white shadow font-semibold');
      $(this).addClass('bg-white shadow font-semibold');
      $('#lc-status').val(''); render();
    })
    .on('click', '.lc-view, .lc-more', function (e) {
      e.stopPropagation();
      const id = String($(this).closest('tr').data('id'));
      current = data[tab].find(i => String(i.id) === id);
      if ($(this).hasClass('lc-view')) return details();
      $('#lc-menu [data-act="duplicate"]').toggle(tab === 'test');
      const r = this.getBoundingClientRect();
      $('#lc-menu').removeClass('hidden').css({ top: Math.min(r.bottom, innerHeight - 140), left: Math.max(8, r.right - 144) });
    })
    .on('click', '#lc-menu [data-act], #lc-box [data-act]', function () { act($(this).data('act')); })
    .on('click', e => { if (!$(e.target).closest('#lc-menu').length) $('#lc-menu').addClass('hidden'); if (e.target.id === 'lc-modal') close(); })
    .on('click', '#lc-add', () => {
      $('.lab-service-tabs .tab-btn').removeClass('active')
        .filter(`[data-type="${tab === 'test' ? 'test-packages-home' : 'collection-mode-home'}"]`).addClass('active');
      $('#lab-catalog').addClass('hidden');
      $('.home-add-service').trigger('click');
    })
    .on('click', '#cancel-steps', show);
  $('.main-section').on('scroll', () => $('#lc-menu').addClass('hidden'));
})();