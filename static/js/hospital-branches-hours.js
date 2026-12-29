/**
 * hospital-branches-hours.js
 * Branches & Operating Hours functionality extracted from hospital-settings.js
 * for Hospital Settings -> Branches & Hours.
 */
(function () {
    'use strict';

    /* ------------------------------------------------------------------ *
     * Helpers
     * ------------------------------------------------------------------ */
    var $ = function (sel, root) { return (root || document).querySelector(sel); };
    var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    var root = $('.settings-scope') || $('.main-content');
    if (!root) { return; }

    var MAX_FILE_BYTES = 2 * 1024 * 1024;
    var ALLOWED_TYPES = ['image/png', 'image/jpeg'];
    var savedTimeFormat = '12-hour';

    function esc(str) {
        return String(str).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

    function logoInitials(name) {
        var words = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!words.length) { return 'H'; }
        if (words.length === 1) { return words[0].slice(0, 2).toUpperCase(); }
        return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }

    /* ------------------------------------------------------------------ *
     * Cascading Location Dropdowns
     * ------------------------------------------------------------------ */
    function locationOption(item, selectedName) {
        return '<option value="' + item.id + '"' + (item.name === selectedName ? ' selected' : '') + '>' + item.name + '</option>';
    }

    function setLocationOptions(select, items, placeholder, selectedName) {
        select.innerHTML = '<option value="">' + placeholder + '</option>' +
            items.map(function (item) { return locationOption(item, selectedName); }).join('');
    }

    async function locationGet(url) {
        var response = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        if (!response.ok) throw new Error('Location request failed (' + response.status + ')');
        return response.json();
    }

    async function loadLocationStates(country, state, city, preferredState, preferredCity) {
        setLocationOptions(state, [], 'Select state', preferredState);
        setLocationOptions(city, [], 'Select city', preferredCity);
        state.disabled = !country.value;
        city.disabled = true;
        if (!country.value) return;

        var states = (await locationGet('/settings/api/location/states/?country_id=' + encodeURIComponent(country.value))).states || [];
        setLocationOptions(state, states, 'Select state', preferredState);
        var stateOption = Array.prototype.find.call(state.options, function (item) { return item.text === preferredState; });
        if (stateOption) state.value = stateOption.value;
        state.disabled = false;
        if (state.value) await loadLocationCities(state, city, preferredCity);
    }

    async function loadLocationCities(state, city, preferredCity) {
        setLocationOptions(city, [], 'Select city', preferredCity);
        city.disabled = !state.value;
        if (!state.value) return;

        var cities = (await locationGet('/settings/api/location/cities/?state_id=' + encodeURIComponent(state.value))).cities || [];
        setLocationOptions(city, cities, 'Select city', preferredCity);
        var cityOption = Array.prototype.find.call(city.options, function (item) { return item.text === preferredCity; });
        if (cityOption) city.value = cityOption.value;
        city.disabled = false;
    }

    async function initializeLocationDropdown(group) {
        var country = $('[data-location-country]', group);
        var state = $('[data-location-state]', group);
        var city = $('[data-location-city]', group);
        if (!country || !state || !city) return;

        var selectedCountry = country.getAttribute('data-selected') || '';
        var selectedState = state.getAttribute('data-selected') || '';
        var selectedCity = city.getAttribute('data-selected') || '';
        setLocationOptions(country, [], 'Select country');
        setLocationOptions(state, [], 'Select state');
        setLocationOptions(city, [], 'Select city');
        state.disabled = true;
        city.disabled = true;

        var countries = (await locationGet('/settings/api/location/countries/')).countries || [];
        setLocationOptions(country, countries, 'Select country', selectedCountry);
        var countryOption = Array.prototype.find.call(country.options, function (item) { return item.text === selectedCountry; });
        if (countryOption) country.value = countryOption.value;

        country.addEventListener('change', function () {
            loadLocationStates(country, state, city);
        });
        state.addEventListener('change', function () {
            loadLocationCities(state, city);
        });
        if (country.value) await loadLocationStates(country, state, city, selectedState, selectedCity);
    }

    async function applyLocationValues(group, countryName, stateName, cityName) {
        if (locationInitializers.length) {
            await Promise.all(locationInitializers);
        }
        var country = $('[data-location-country]', group);
        var state = $('[data-location-state]', group);
        var city = $('[data-location-city]', group);
        if (!country || !state || !city) return;
        var countryOption = Array.prototype.find.call(country.options, function (item) { return item.text === countryName; });
        if (countryOption) country.value = countryOption.value;
        await loadLocationStates(country, state, city, stateName, cityName);
    }

    var locationInitializers = [];
    $$('[data-location-group]').forEach(function (group) {
        locationInitializers.push(initializeLocationDropdown(group));
    });

    Promise.all(locationInitializers).catch(function (error) {
        console.error(error);
    });

    /* ------------------------------------------------------------------ *
     * Toast & API
     * ------------------------------------------------------------------ */
    var toastTimer = null;
    function toast(message, type) {
        if (window.HospitalSettingsI18n) {
            message = window.HospitalSettingsI18n.translate(message);
        }
        var el = $('#settings-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'settings-toast';
            el.setAttribute('role', 'status');
            el.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-[1100] max-w-[90vw] px-[18px] py-2.5 rounded-[10px] shadow-lg text-[17px] font-medium text-white transition-all duration-300';
            document.body.appendChild(el);
        }
        el.style.fontFamily = "'Nunito'";
        el.classList.remove('bg-emerald-600', 'bg-rose-600', 'bg-slate-800');
        el.classList.add(type === 'error' ? 'bg-rose-600' : type === 'info' ? 'bg-slate-800' : 'bg-emerald-600');
        el.textContent = message;
        el.style.opacity = '1';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.style.opacity = '0'; }, 2600);
    }

    var settingsApi = root.getAttribute('data-settings-api') || '/settings/api/hospital-settings/';
    var settingsUploadApi = root.getAttribute('data-settings-upload-api') || '/settings/api/hospital-settings/upload/';
    var documentPreviewTemplate = root.getAttribute('data-document-preview-template') || '/settings/api/hospital-settings/document/__PATH__';
    function getCookie(name) {
        var match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
        return match ? decodeURIComponent(match[1]) : '';
    }
    function getCsrfToken() {
        var csrfInput = $('input[name="csrfmiddlewaretoken"]', root) || $('input[name="csrfmiddlewaretoken"]');
        var csrfMeta = $('meta[name="csrf-token"]');
        return (csrfInput && csrfInput.value) || (csrfMeta && csrfMeta.content) || getCookie('csrftoken') || '';
    }

    function requestJson(url, options) {
        var config = options || {};
        config.credentials = 'same-origin';
        config.headers = config.headers || {};
        config.headers['X-CSRFToken'] = getCsrfToken();
        return fetch(url, config).then(function (response) {
            return response.text().then(function (text) {
                var data;
                try { data = text ? JSON.parse(text) : {}; }
                catch (e) { throw new Error('The server returned an unreadable response. Please sign in again.'); }
                if (!response.ok || data.success === false) {
                    throw new Error(data.message || data.error || 'The request could not be completed.');
                }
                return data;
            });
        });
    }

    function saveSection(section, data) {
        return requestJson(settingsApi, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ section: section, data: data })
        });
    }

    function fileUrl(path) {
        if (!path) { return ''; }
        if (/^(https?:|data:|blob:)/i.test(path)) { return path; }
        var normalizedPath = String(path).replace(/\\/g, '/').replace(/^\/+/, '');
        return documentPreviewTemplate.replace('__PATH__', encodeURI(normalizedPath));
    }

    /* ------------------------------------------------------------------ *
     * Sub-views & Modals
     * ------------------------------------------------------------------ */
    function showSubview(view) {
        var found = false;
        $$('.sub-view-screen', root).forEach(function (screen) {
            var match = screen.getAttribute('data-view-name') === view;
            screen.classList.toggle('hidden', !match);
            if (match) { found = true; }
        });
        if (!found) {
            view = 'main';
            var main = $('.sub-view-screen[data-view-name="main"]', root);
            if (main) { main.classList.remove('hidden'); }
        }
        var pageHeader = $('#branches-settings-header', root);
        if (pageHeader) {
            pageHeader.classList.toggle('hidden', view !== 'main');
        }
    }

    function openModal(id) {
        var modal = document.getElementById(id);
        if (!modal) { return; }
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        document.body.classList.add('overflow-hidden');
    }

    function closeModal(id) {
        var modal = document.getElementById(id);
        if (!modal) { return; }
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        if (!$('.settings-modal-overlay.flex')) { document.body.classList.remove('overflow-hidden'); }
    }

    function openModals() { return $$('.settings-modal-overlay.flex'); }

    function afterModalClosed(id) {
        if (id === 'modal-upload-logo') { resetLogoModal(); }
        if (id === 'modal-add-document') { resetDocModal(); }
    }

    /* ------------------------------------------------------------------ *
     * Validation
     * ------------------------------------------------------------------ */
    var RULES = {
        name: { test: function (v) { return /^[A-Za-z][A-Za-z\s.&'\-]*$/.test(v.trim()); }, msg: 'Use alphabets and spaces only.' },
        email: { test: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()); }, msg: 'Enter a valid email address.' },
        phone: { test: function (v) { return /^\+?[0-9][0-9\s-]{8,14}$/.test(v.trim()); }, msg: 'Enter a valid phone number.' }
    };

    function setError(input, message) {
        var holder = input.parentNode.classList.contains('relative') ? input.parentNode.parentNode : input.parentNode;
        var err = $('[data-error-for="' + (input.id || '') + '"]', holder);
        if (message) {
            input.classList.add('has-error');
            if (!err) {
                err = document.createElement('p');
                err.className = 'text-[15px] font-semibold text-rose-600 mt-1';
                err.setAttribute('data-error-for', input.id || '');
                holder.appendChild(err);
            }
            err.textContent = message;
        } else {
            input.classList.remove('has-error');
            if (err) { err.parentNode.removeChild(err); }
        }
    }

    function validateWithin(scope) {
        var firstBad = null;
        $$('[data-validate]', scope).forEach(function (input) {
            var rule = RULES[input.getAttribute('data-validate')];
            if (!rule) { return; }
            var value = input.value || '';
            var ok = value.trim() !== '' && rule.test(value);
            setError(input, ok ? '' : (value.trim() === '' ? 'This field is required.' : rule.msg));
            if (!ok && !firstBad) { firstBad = input; }
        });
        return firstBad;
    }

    function updateBranchCounter() {
        var area = $('#br_description');
        var counter = $('#br-description-counter');
        if (area && counter) { counter.textContent = area.value.length + '/' + (area.maxLength > 0 ? area.maxLength : 300); }
    }

    /* ------------------------------------------------------------------ *
     * Logo & Documents (Branch)
     * ------------------------------------------------------------------ */
    var pendingLogo = null;
    var pendingLogoPreview = null;
    var pendingBranchDocuments = {};
    var docTarget = null;
    var docMode = 'add';
    var pendingDoc = null;

    function nameForBranch() {
        return ($('#br_display_name') || {}).value || '';
    }

    function paintAvatar(el, dataUrl, name) {
        if (!el) { return; }
        el.innerHTML = '';
        if (dataUrl) {
            var img = document.createElement('img');
            img.src = fileUrl(dataUrl);
            img.alt = 'Logo';
            img.className = 'w-full h-full object-cover';
            el.appendChild(img);
        } else {
            el.textContent = logoInitials(name);
        }
    }

    function showFileError(elId, message) {
        var el = document.getElementById(elId);
        if (!el) { return; }
        el.textContent = message || '';
        el.classList.toggle('hidden', !message);
    }

    function validateFile(file) {
        if (!file) { return 'Please choose a file.'; }
        if (ALLOWED_TYPES.indexOf(file.type) === -1) { return 'Only PNG or JPG files are allowed.'; }
        if (file.size > MAX_FILE_BYTES) { return 'File is larger than 2 MB.'; }
        return '';
    }

    function readAsDataUrl(file, cb) {
        var reader = new FileReader();
        reader.onload = function () { cb(reader.result); };
        reader.onerror = function () { cb(null); };
        reader.readAsDataURL(file);
    }

    function bindDropzone(zone, input, onFile) {
        if (!zone || !input) { return; }
        input.addEventListener('change', function () { if (input.files && input.files[0]) { onFile(input.files[0]); } });
        ['dragenter', 'dragover'].forEach(function (evt) {
            zone.addEventListener(evt, function (e) { e.preventDefault(); zone.style.borderColor = '#007bff'; });
        });
        ['dragleave', 'drop'].forEach(function (evt) {
            zone.addEventListener(evt, function (e) { e.preventDefault(); zone.style.borderColor = ''; });
        });
        zone.addEventListener('drop', function (e) {
            var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (file) { onFile(file); }
        });
    }

    function syncRemoveLogoButton() {
        var removeBtn = document.getElementById('br-btn-remove-logo') || document.querySelector('[data-open-modal="modal-remove-logo"][data-logo-target="branch"]');
        if (!removeBtn) { return; }
        var logoVal = formState && formState.logo ? String(formState.logo).trim() : '';
        var hasSavedLogo = Boolean(logoVal && logoVal.indexOf('data:') !== 0);
        var hasPendingLogo = Boolean(pendingLogo && logoVal && logoVal.indexOf('data:image/') === 0);
        var showRemove = hasSavedLogo || hasPendingLogo;
        removeBtn.classList.toggle('hidden', !showRemove);
        removeBtn.hidden = !showRemove;
        removeBtn.style.display = showRemove ? '' : 'none';
    }

    function resetLogoModal() {
        pendingLogo = null;
        pendingLogoPreview = null;
        showFileError('logo-error', '');
        var input = $('#logo-file-input');
        if (input) { input.value = ''; }
        paintAvatar($('#logo-crop-preview'), formState.logo, nameForBranch());
    }

    function resetDocModal() {
        pendingDoc = null;
        showFileError('doc-error', '');
        var name = $('#doc-file-name');
        if (name) { name.textContent = ''; name.classList.add('hidden'); }
        var input = $('#doc-file-input');
        if (input) { input.value = ''; }
    }

    function docActionsHtml(key, path) {
        return '<div class="flex items-center justify-center gap-3">' +
            '<button type="button" data-open-modal="modal-document-preview" data-doc-path="' + esc(path || '') + '" aria-label="View document" class="text-[#007bff] cursor-pointer"><span class="material-symbols-outlined text-[22px]">visibility</span></button>' +
            '<button type="button" data-open-modal="modal-replace-document" data-doc-target="' + esc(key) + '" aria-label="Replace document" class="text-orange-500 cursor-pointer"><span class="material-symbols-outlined text-[22px]">sync</span></button>' +
            '</div>';
    }

    var BRANCH_DOCS = [
        { key: 'br_business_reg', label: 'Business Registration' },
        { key: 'br_hospital_reg', label: 'Hospital Registration' },
        { key: 'br_medical_cert', label: 'Medicinal Certificate' }
    ];

    function renderBranchDocs() {
        var body = $('#br-docs-body');
        if (!body) { return; }
        var html = '<tr class="st-mini-head"><td>Document</td><td>Uploaded</td><td>Status</td><td>Actions</td></tr>';
        BRANCH_DOCS.forEach(function (d) {
            var doc = formState.docs[d.key];
            var pill, date, actions;
            if (!doc) {
                pill = '<span class="st-pill gray">Not Added</span>';
                date = '<span style="color:#94a3b8;">—</span>';
                actions = '<button type="button" data-open-modal="modal-add-document" data-doc-target="' + d.key + '" class="st-btn st-btn-ghost">+ Add Document</button>';
                html += '<tr><td style="font-weight:700;color:#0F172A;">' + esc(d.label) + '</td><td>' + date + '</td><td>' + pill + '</td><td>' + actions + '</td></tr>';
            } else {
                pill = doc.status === 'verified' ? '<span class="st-pill green">Verified</span>'
                    : doc.status === 'pending' ? '<span class="st-pill amber">Pending Review</span>'
                        : '<span class="st-pill blue">Uploaded</span>';
                date = esc(doc.date || '');
                var fileName = doc.filename || (doc.path ? String(doc.path).split('/').pop() : '');
                var nameHtml = fileName ? '<div class="text-[13px] text-slate-500 font-normal truncate max-w-[260px]" title="' + esc(fileName) + '">' + esc(fileName) + '</div>' : '';
                actions = docActionsHtml(d.key, doc.path);
                html += '<tr><td style="font-weight:700;color:#0F172A;">' + esc(d.label) + nameHtml + '</td><td>' + date + '</td><td>' + pill + '</td><td>' + actions + '</td></tr>';
            }
        });
        body.innerHTML = html;
    }

    /* ------------------------------------------------------------------ *
     * Operating hours (generic editor)
     * ------------------------------------------------------------------ */
    var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    function defaultHours(sundayShort) {
        return DAYS.map(function (d) {
            return (sundayShort && d === 'Sunday')
                ? { day: d, open: true, from: '08:00 AM', to: '01:00 PM' }
                : { day: d, open: true, from: '07:00 AM', to: '08:00 PM' };
        });
    }

    function timeDisplayFormat() {
        var select = $('#pref_time');
        if (select) {
            return select.value === '24-hour' ? '24-hour' : '12-hour';
        }
        return savedTimeFormat === '24-hour' ? '24-hour' : '12-hour';
    }

    function parseClockTime(value) {
        var match = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\s*$/i.exec(String(value || ''));
        if (!match) { return null; }
        var hour = parseInt(match[1], 10);
        var minute = parseInt(match[2], 10);
        if (minute > 59) { return null; }
        if (match[3]) {
            if (hour < 1 || hour > 12) { return null; }
            hour = hour % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
        } else if (hour > 23) {
            return null;
        }
        return { hour: hour, minute: minute };
    }

    function formatClockTime(value, format) {
        var time = parseClockTime(value);
        if (!time) { return value; }
        var minute = ('0' + time.minute).slice(-2);
        if (format === '24-hour') {
            return ('0' + time.hour).slice(-2) + ':' + minute;
        }
        var hour = time.hour % 12 || 12;
        return ('0' + hour).slice(-2) + ':' + minute + (time.hour < 12 ? ' AM' : ' PM');
    }

    function timeOptions(selected) {
        var out = [];
        var selectedTime = parseClockTime(selected);
        for (var h = 0; h < 24; h++) {
            var suffix = h < 12 ? 'AM' : 'PM';
            var hr = h % 12 === 0 ? 12 : h % 12;
            var value = ('0' + hr).slice(-2) + ':00 ' + suffix;
            var label = formatClockTime(value, timeDisplayFormat());
            var isSelected = selectedTime && selectedTime.hour === h && selectedTime.minute === 0;
            out.push('<option value="' + esc(value) + '"' + (isSelected ? ' selected' : '') + '>' + esc(label) + '</option>');
        }
        return out.join('');
    }

    function renderHours(box, hours) {
        if (!box) { return; }
        box.innerHTML = hours.map(function (h, i) {
            return '<div class="st-hours-row" data-hours-index="' + i + '">' +
                '<div class="st-hours-day"><label class="relative inline-flex items-center cursor-pointer"><input type="checkbox" class="sr-only peer hours-toggle" aria-label="' + esc(h.day) + ' open"' + (h.open ? ' checked' : '') + '><div class="st-switch"></div></label><span>' + esc(h.day) + '</span></div>' +
                (h.open
                    ? '<select class="st-select hours-from" aria-label="' + esc(h.day) + ' opening time">' + timeOptions(h.from) + '</select><select class="st-select hours-to" aria-label="' + esc(h.day) + ' closing time">' + timeOptions(h.to) + '</select>'
                    : '<div class="st-hours-closed">Closed</div>') +
                '</div>';
        }).join('');
    }

    function readHours(box, hours) {
        if (!box) { return; }
        $$('[data-hours-index]', box).forEach(function (row) {
            var i = parseInt(row.getAttribute('data-hours-index'), 10);
            var toggle = $('.hours-toggle', row);
            var from = $('.hours-from', row);
            var to = $('.hours-to', row);
            if (!hours[i]) { return; }
            if (toggle) { hours[i].open = toggle.checked; }
            if (from) { hours[i].from = from.value; }
            if (to) { hours[i].to = to.value; }
        });
    }

    function hoursModelFor(box) {
        if (!box) { return null; }
        if (box.id === 'br-hours-editor') { return formState.hours; }
        if (box.id === 'hours-editor') { return hoursDraft; }
        return null;
    }

    function branchHoursSummary(hours) {
        function display(label) {
            var formatted = formatClockTime(label, timeDisplayFormat());
            return timeDisplayFormat() === '12-hour' ? formatted.replace(/^0/, '') : formatted;
        }
        var mon = hours[0], sun = hours[6];
        var m = mon.open ? display(mon.from) + ' – ' + display(mon.to) : 'Closed';
        var s = sun.open ? display(sun.from) + ' – ' + display(sun.to) : 'Closed';
        return 'Mon: ' + m + ' · Sun: ' + s;
    }

    function refreshTimeDisplays() {
        var branchHoursBox = $('#br-hours-editor');
        var hoursBox = $('#hours-editor');
        if (branchHoursBox) {
            readHours(branchHoursBox, formState.hours);
            renderHours(branchHoursBox, formState.hours);
        }
        if (hoursBox) {
            readHours(hoursBox, hoursDraft);
            renderHours(hoursBox, hoursDraft);
        }
        renderBranchList();
    }

    /* ------------------------------------------------------------------ *
     * Branches (data model + list + add/edit form + hours screen)
     * ------------------------------------------------------------------ */
    var BR_FIELDS = {
        displayName: 'br_display_name', description: 'br_description', legalName: 'br_legal_name',
        email: 'br_email', phone: 'br_phone', website: 'br_website', year: 'br_year', shortDesc: 'br_short_desc',
        addr1: 'br_addr1', addr2: 'br_addr2', area: 'br_area', country: 'br_country',
        city: 'br_city', state: 'br_state', pin: 'br_pin'
    };

    var BRANCHES = [];
    var formState = { id: null, logo: null, hours: defaultHours(false), docs: {} };
    var hoursDraft = defaultHours(false);
    var hoursBranchId = null;

    function branchById(id) {
        for (var i = 0; i < BRANCHES.length; i++) { if (BRANCHES[i].id === id) { return BRANCHES[i]; } }
        return null;
    }

    function renderBranchList() {
        var list = $('#branch-list');
        if (!list) { return; }
        if (!BRANCHES.length) {
            list.innerHTML = '<p class="st-note text-center" style="padding:18px;">No branches have been added yet.</p>';
            return;
        }
        var seenIds = {};
        var uniqueBranches = BRANCHES.filter(function (b) {
            if (!b || !b.id) { return true; }
            if (seenIds[b.id]) { return false; }
            seenIds[b.id] = true;
            return true;
        });
        list.innerHTML = uniqueBranches.map(function (b) {
            return '<div class="st-branch" data-branch-id="' + esc(b.id) + '">' +
                '<h4>' + esc(b.displayName) + '</h4>' +
                '<div class="st-branch-hours" data-branch-hours>' + esc(branchHoursSummary(b.hours)) + '</div>' +
                '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
                '<button type="button" data-branch-action="edit" data-branch-id="' + esc(b.id) + '" class="st-btn st-btn-block">Edit details</button>' +
                '<button type="button" data-branch-action="hours" data-branch-id="' + esc(b.id) + '" class="st-btn st-btn-block">Operating hours</button>' +
                '</div></div>';
        }).join('');
    }

    function fillBranchForm(branch) {
        Object.keys(BR_FIELDS).forEach(function (key) {
            var el = document.getElementById(BR_FIELDS[key]);
            if (!el) { return; }
            el.value = branch ? (branch[key] || '') : '';
            setError(el, '');
        });
        var locationGroup = $('#branch-location-group');
        if (locationGroup) {
            applyLocationValues(
                locationGroup,
                branch && branch.country ? branch.country : 'India',
                branch ? (branch.state || '') : '',
                branch ? (branch.city || '') : ''
            );
        }
        formState.id = branch ? branch.id : null;
        formState.logo = branch ? branch.logo : null;
        pendingLogo = null;
        pendingLogoPreview = null;
        pendingBranchDocuments = {};
        formState.hours = clone(branch ? branch.hours : defaultHours(false));
        formState.docs = clone(branch ? branch.docs : {});

        paintAvatar($('#br-logo-avatar'), formState.logo, nameForBranch());
        syncRemoveLogoButton();
        renderHours($('#br-hours-editor'), formState.hours);
        renderBranchDocs();
        updateBranchCounter();

        var title = $('#branch-form-title');
        var sub = $('#branch-form-sub');
        var saveButton = $('#btn-save-branch');
        if (title) { title.textContent = branch ? 'Edit Branch' : 'Add Branch'; }
        if (sub) {
            sub.textContent = branch
                ? 'Update this branch\'s profile, address, hours and documents.'
                : 'Add a new hospital location with its profile, address, hours and documents.';
        }
        if (saveButton) { saveButton.textContent = branch ? 'Update Branch' : 'Add Branch'; }
    }

    function openBranchForm(id) {
        var branch = id ? branchById(id) : null;
        fillBranchForm(branch);
        showSubview('add_branch');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function openBranchHours(id) {
        var branch = branchById(id);
        if (!branch) { return; }
        hoursBranchId = id;
        hoursDraft = clone(branch.hours);
        renderHours($('#hours-editor'), hoursDraft);
        var sub = $('#op-hours-sub');
        if (sub) { sub.textContent = 'Set weekly public hours for ' + branch.displayName + '.'; }
        showSubview('operating_hours');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function collectBranchForm() {
        var data = {};
        Object.keys(BR_FIELDS).forEach(function (key) {
            var el = document.getElementById(BR_FIELDS[key]);
            if (!el) {
                data[key] = '';
            } else if (el.tagName === 'SELECT' && el.options[el.selectedIndex]) {
                data[key] = el.options[el.selectedIndex].text.trim();
            } else {
                data[key] = el.value.trim();
            }
        });
        return data;
    }

    var isSavingBranch = false;
    var isSavingHours = false;
    var isUploadingDoc = false;

    function saveBranch() {
        var saveButton = $('#btn-save-branch');
        if (isSavingBranch || (saveButton && saveButton.disabled)) { return; }

        var form = $('#branch-form');
        var bad = form ? validateWithin(form) : null;
        if (bad) { bad.focus(); toast('Please fix the highlighted fields.', 'error'); return; }

        isSavingBranch = true;
        var originalText = saveButton ? saveButton.textContent : '';
        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = 'Saving...';
        }

        readHours($('#br-hours-editor'), formState.hours);
        var data = collectBranchForm();
        var editing = !!formState.id;
        var next = clone(BRANCHES);
        var saved = Object.assign({}, data, {
            id: formState.id || ('branch-' + Date.now().toString(36)),
            logo: pendingLogo ? null : formState.logo,
            hours: clone(formState.hours),
            docs: clone(formState.docs)
        });
        if (editing) {
            var index = next.findIndex(function (branch) { return branch.id === formState.id; });
            if (index >= 0) { next[index] = saved; }
        } else {
            next.push(saved);
        }
        saveSection('branches', next).then(function () {
            formState.id = saved.id;
            if (editing) {
                return loadBranches();
            }
            var uploadTasks = [];
            if (pendingLogo) {
                var logoForm = new FormData();
                logoForm.append('file', pendingLogo);
                logoForm.append('upload_type', 'branch_logo');
                logoForm.append('branch_id', saved.id);
                uploadTasks.push(requestJson(settingsUploadApi, { method: 'POST', body: logoForm }));
            }
            Object.keys(pendingBranchDocuments).forEach(function (docKey) {
                var docForm = new FormData();
                docForm.append('file', pendingBranchDocuments[docKey]);
                docForm.append('upload_type', 'branch_document');
                docForm.append('branch_id', saved.id);
                docForm.append('doc_key', docKey);
                uploadTasks.push(requestJson(settingsUploadApi, { method: 'POST', body: docForm }));
            });
            return Promise.all(uploadTasks).then(function () {
                pendingLogo = null;
                pendingLogoPreview = null;
                pendingBranchDocuments = {};
                return loadBranches();
            });
        }).then(function () {
            showSubview('main');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            toast(editing ? 'Branch updated.' : 'Branch added.');
        }).catch(function (error) {
            toast((error && error.message) ? error.message : 'Failed to save branch.', 'error');
        }).finally(function () {
            isSavingBranch = false;
            if (saveButton) {
                saveButton.disabled = false;
                saveButton.textContent = originalText;
            }
        });
    }

    function saveBranchHours(saveBtn) {
        if (isSavingHours || (saveBtn && saveBtn.disabled)) { return; }
        readHours($('#hours-editor'), hoursDraft);
        var next = clone(BRANCHES);
        var branch = next.find(function (item) { return item.id === hoursBranchId; });
        if (!branch) { toast('Branch not found.', 'error'); return; }
        branch.hours = clone(hoursDraft);

        isSavingHours = true;
        var originalText = saveBtn ? saveBtn.textContent : '';
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';
        }
        saveSection('branches', next).then(function () {
            return loadBranches();
        }).then(function () {
            toast('Operating hours saved.');
        }).catch(function (error) {
            toast((error && error.message) ? error.message : 'Failed to save operating hours.', 'error');
        }).finally(function () {
            isSavingHours = false;
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = originalText;
            }
        });
    }

    function loadBranches() {
        return requestJson(settingsApi, { method: 'GET' }).then(function (state) {
            var settings = state.settings || {};
            if (settings.app_pref && settings.app_pref.pref_time) {
                savedTimeFormat = settings.app_pref.pref_time;
            }
            BRANCHES = Array.isArray(settings.branches) ? settings.branches : [];
            refreshTimeDisplays();
            return state;
        });
    }

    /* ------------------------------------------------------------------ *
     * Click / Input / Change / Keydown Listeners
     * ------------------------------------------------------------------ */
    document.addEventListener('click', function (e) {
        var t = e.target;

        // --- modal close
        var closer = t.closest('[data-close-modal]');
        if (closer) {
            var closeId = closer.getAttribute('data-close-modal');
            closeModal(closeId);
            afterModalClosed(closeId);
            if (!closer.hasAttribute('data-nav-tab')) { return; }
        } else if (t.classList && t.classList.contains('settings-modal-overlay')) {
            closeModal(t.id);
            afterModalClosed(t.id);
            return;
        }

        // --- modal open
        var opener = t.closest('[data-open-modal]');
        if (opener) {
            var modalId = opener.getAttribute('data-open-modal');
            if (opener.hasAttribute('data-doc-target')) {
                docTarget = opener.getAttribute('data-doc-target');
                docMode = modalId === 'modal-replace-document' ? 'replace' : 'add';
                if (modalId === 'modal-add-document') {
                    resetDocModal();
                    var title = $('#add-document-title');
                    if (title) { title.textContent = 'Add Document'; }
                }
            }
            if (modalId === 'modal-document-preview') {
                var previewPath = opener.getAttribute('data-doc-path') || '';
                var previewFrame = $('#document-preview-frame');
                var previewEmpty = $('#document-preview-empty');
                var downloadLink = $('#document-download-link');
                var previewLabel = $('#document-preview-label');
                if (previewPath && previewFrame) {
                    var previewUrl = fileUrl(previewPath);
                    previewFrame.src = previewUrl;
                    previewFrame.classList.remove('hidden');
                    if (previewEmpty) { previewEmpty.classList.add('hidden'); }
                    if (previewLabel) { previewLabel.textContent = previewPath.split('/').pop(); }
                    if (downloadLink) {
                        downloadLink.href = previewUrl;
                        downloadLink.classList.remove('hidden');
                    }
                } else {
                    if (previewFrame) { previewFrame.classList.add('hidden'); previewFrame.removeAttribute('src'); }
                    if (previewEmpty) { previewEmpty.classList.remove('hidden'); }
                    if (downloadLink) { downloadLink.classList.add('hidden'); downloadLink.removeAttribute('href'); }
                }
            }
            if (modalId === 'modal-pin-location') {
                var locationLabel = $('#map-location-label');
                var locationParts = [$('#br_area'), $('#br_city'), $('#br_state')];
                if (locationLabel) {
                    locationLabel.textContent = locationParts.map(function (field) {
                        if (!field) { return ''; }
                        if (field.tagName === 'SELECT') {
                            var opt = field.options[field.selectedIndex];
                            return opt && field.value ? opt.text.trim() : '';
                        }
                        return field.value.trim();
                    }).filter(Boolean).join(', ') || 'Hospital location';
                }
            }
            if (modalId === 'modal-upload-logo') { resetLogoModal(); }
            openModal(modalId);
            return;
        }

        // --- branches: add / edit / hours
        var branchBtn = t.closest('[data-branch-action]');
        if (branchBtn) {
            var branchAction = branchBtn.getAttribute('data-branch-action');
            var branchId = branchBtn.getAttribute('data-branch-id');
            if (branchAction === 'add') { openBranchForm(null); }
            if (branchAction === 'edit') { openBranchForm(branchId); }
            if (branchAction === 'hours') { openBranchHours(branchId); }
            return;
        }
        if (t.closest('#btn-save-branch')) { saveBranch(); return; }

        // --- back navigation inside branches subviews
        var back = t.closest('[data-back-tab]');
        if (back) {
            showSubview(back.getAttribute('data-back-subview') || 'main');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        // --- branch logo save / remove
        if (t.closest('#btn-save-logo')) {
            if (!pendingLogo) { showFileError('logo-error', 'Choose an image first.'); return; }
            if (!formState.id) {
                formState.logo = pendingLogoPreview || formState.logo;
                paintAvatar($('#br-logo-avatar'), formState.logo, nameForBranch());
                syncRemoveLogoButton();
                closeModal('modal-upload-logo');
                toast('Branch logo ready. It will be saved with the branch.');
                return;
            }
            var logoForm = new FormData();
            logoForm.append('file', pendingLogo);
            logoForm.append('upload_type', 'branch_logo');
            logoForm.append('branch_id', formState.id);
            requestJson(settingsUploadApi, { method: 'POST', body: logoForm }).then(function (result) {
                formState.logo = result.path;
                var branch = branchById(formState.id);
                if (branch) { branch.logo = result.path; }
                paintAvatar($('#br-logo-avatar'), formState.logo, nameForBranch());
                syncRemoveLogoButton();
                return saveSection('branches', BRANCHES);
            }).then(function () {
                closeModal('modal-upload-logo');
                pendingLogo = null;
                toast('Branch logo saved.');
            }).catch(function (error) { toast(error.message, 'error'); });
            return;
        }
        if (t.closest('#btn-confirm-remove-logo')) {
            formState.logo = null;
            pendingLogo = null;
            pendingLogoPreview = null;
            if (!formState.id) {
                paintAvatar($('#br-logo-avatar'), null, nameForBranch());
                syncRemoveLogoButton();
                closeModal('modal-remove-logo');
                toast('Branch logo removed.', 'info');
                return;
            }
            var branchData = clone(BRANCHES);
            var selectedBranch = branchData.find(function (item) { return item.id === formState.id; });
            if (selectedBranch) { selectedBranch.logo = null; }
            saveSection('branches', branchData).then(function () {
                BRANCHES = branchData;
                paintAvatar($('#br-logo-avatar'), null, nameForBranch());
                syncRemoveLogoButton();
                closeModal('modal-remove-logo');
                toast('Branch logo removed.', 'info');
            }).catch(function (error) { toast(error.message, 'error'); });
            return;
        }

        // --- branch documents replace / upload
        if (t.closest('#btn-confirm-replace')) {
            closeModal('modal-replace-document');
            resetDocModal();
            var addTitle = $('#add-document-title');
            if (addTitle) { addTitle.textContent = 'Replace Document'; }
            openModal('modal-add-document');
            return;
        }
        if (t.closest('#btn-send-document')) {
            var sendBtn = t.closest('#btn-send-document');
            if (isUploadingDoc || (sendBtn && sendBtn.disabled)) { return; }
            if (!pendingDoc) { showFileError('doc-error', 'Choose a file to upload.'); return; }
            if (!docTarget) { showFileError('doc-error', 'Document type is missing.'); return; }

            isUploadingDoc = true;
            var origSendText = sendBtn ? sendBtn.textContent : 'Send Document';
            if (sendBtn) {
                sendBtn.disabled = true;
                sendBtn.textContent = 'Uploading...';
            }
            showFileError('doc-error', '');

            var documentForm = new FormData();
            documentForm.append('file', pendingDoc);
            documentForm.append('upload_type', 'branch_document');
            documentForm.append('branch_id', formState.id || 'draft');
            documentForm.append('doc_key', docTarget);
            var uploadedFileName = pendingDoc.name || '';
            var targetKey = docTarget;
            var wasReplace = docMode === 'replace';

            requestJson(settingsUploadApi, { method: 'POST', body: documentForm }).then(function (result) {
                var docEntry = (result && result.document) ? result.document : {
                    path: result && result.path ? result.path : '',
                    filename: uploadedFileName,
                    date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
                    status: 'uploaded'
                };
                formState.docs = formState.docs || {};
                formState.docs[targetKey] = docEntry;
                if (formState.id) {
                    var existingBranch = branchById(formState.id);
                    if (existingBranch) {
                        existingBranch.docs = existingBranch.docs || {};
                        existingBranch.docs[targetKey] = clone(docEntry);
                    }
                }
                renderBranchDocs();
                closeModal('modal-add-document');
                resetDocModal();
                toast(wasReplace ? 'Document replaced successfully.' : 'Document uploaded successfully.');
            }).catch(function (error) {
                var msg = (error && error.message) ? error.message : 'Failed to upload document.';
                showFileError('doc-error', msg);
                toast(msg, 'error');
            }).finally(function () {
                isUploadingDoc = false;
                if (sendBtn) {
                    sendBtn.disabled = false;
                    sendBtn.textContent = origSendText;
                }
            });
            return;
        }

        // --- save operating hours
        var saveBtn = t.closest('.action-save-settings');
        if (saveBtn) {
            var screen = saveBtn.closest('.sub-view-screen');
            if (screen && screen.getAttribute('data-view-name') === 'operating_hours') {
                saveBranchHours(saveBtn);
            }
        }
    });

    document.addEventListener('input', function (e) {
        var el = e.target;
        if (el.id === 'br_description') { updateBranchCounter(); }
        if (el.id === 'br_display_name' && !formState.logo) {
            paintAvatar($('#br-logo-avatar'), null, el.value);
        }
        if (el.matches && el.matches('[data-validate]') && el.classList.contains('has-error')) {
            var rule = RULES[el.getAttribute('data-validate')];
            if (rule && el.value.trim() !== '' && rule.test(el.value)) { setError(el, ''); }
        }
    });

    document.addEventListener('change', function (e) {
        var el = e.target;
        if (el.classList && el.classList.contains('hours-toggle')) {
            var box = el.closest('[data-hours-box]');
            var model = hoursModelFor(box);
            var row = el.closest('[data-hours-index]');
            if (box && model && row) {
                var i = parseInt(row.getAttribute('data-hours-index'), 10);
                var from = $('.hours-from', row), to = $('.hours-to', row);
                if (from) { model[i].from = from.value; }
                if (to) { model[i].to = to.value; }
                model[i].open = el.checked;
                readHours(box, model);
                model[i].open = el.checked;
                renderHours(box, model);
            }
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            var open = openModals();
            if (open.length) {
                var top = open[open.length - 1];
                closeModal(top.id);
                afterModalClosed(top.id);
            }
        }
    });

    /* ------------------------------------------------------------------ *
     * Init
     * ------------------------------------------------------------------ */
    bindDropzone($('#logo-dropzone'), $('#logo-file-input'), function (file) {
        var err = validateFile(file);
        showFileError('logo-error', err);
        if (err) { return; }
        readAsDataUrl(file, function (url) {
            if (!url) { showFileError('logo-error', 'Could not read the file.'); return; }
            pendingLogo = file;
            pendingLogoPreview = url;
            paintAvatar($('#logo-crop-preview'), url, nameForBranch());
        });
    });

    var docZone = $('#doc-file-input') ? $('#doc-file-input').closest('label') : null;
    bindDropzone(docZone, $('#doc-file-input'), function (file) {
        var err = validateFile(file);
        showFileError('doc-error', err);
        var nameEl = $('#doc-file-name');
        if (err) { pendingDoc = null; if (nameEl) { nameEl.classList.add('hidden'); } return; }
        pendingDoc = file;
        if (nameEl) { nameEl.textContent = file.name; nameEl.classList.remove('hidden'); }
    });

    showSubview('main');
    renderBranchList();
    fillBranchForm(null);
    loadBranches().catch(function (error) {
        toast(error.message, 'error');
    });
})();
