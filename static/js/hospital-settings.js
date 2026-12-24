/**
 * hospital-settings.js
 * Behaviour for the Hospital Settings page: 9 tabs, sub-views, modals,
 * profile editing, logo + document uploads, branches & hours (per-branch
 * profile form, hours and documents), team & permissions
 * (invite / assign role / assign member / deactivate / roles / filters),
 * notification quiet hours, security session / verification popups,
 * header logout / delete icons (all tabs except the first; identity strip only on the first),
 * validation, toasts.
 *
 * Type scale of generated markup matches the Beds & Facilities page
 * (toast 17px, table icons 22-24px, pills/notes 15px via CSS classes).
 * Place at: static/js/hospital-settings.js
 */
(function () {
    'use strict';

    /* ------------------------------------------------------------------ *
     * Helpers
     * ------------------------------------------------------------------ */
    var $ = function (sel, root) { return (root || document).querySelector(sel); };
    var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    var root = $('.settings-scope');
    if (!root) { return; }

    function locationOption(item, selectedName) {
        return '<option value="' + item.id + '"' + (item.name === selectedName ? ' selected' : '') + '>' + item.name + '</option>';
    }

    function locationSelectEditable(select) {
        var primaryLocation = select && select.closest('#hospital-primary-location');
        if (!primaryLocation) { return true; }
        return primaryLocation.getAttribute('data-editing') === 'true';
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
        state.disabled = !country.value || !locationSelectEditable(state);
        city.disabled = true;
        if (!country.value) return;

        var states = (await locationGet('/settings/api/location/states/?country_id=' + encodeURIComponent(country.value))).states || [];
        setLocationOptions(state, states, 'Select state', preferredState);
        var stateOption = Array.prototype.find.call(state.options, function (item) { return item.text === preferredState; });
        if (stateOption) state.value = stateOption.value;
        state.disabled = !locationSelectEditable(state);
        if (state.value) await loadLocationCities(state, city, preferredCity);
    }

    async function loadLocationCities(state, city, preferredCity) {
        setLocationOptions(city, [], 'Select city', preferredCity);
        city.disabled = !state.value || !locationSelectEditable(city);
        if (!state.value) return;

        var cities = (await locationGet('/settings/api/location/cities/?state_id=' + encodeURIComponent(state.value))).cities || [];
        setLocationOptions(city, cities, 'Select city', preferredCity);
        var cityOption = Array.prototype.find.call(city.options, function (item) { return item.text === preferredCity; });
        if (cityOption) city.value = cityOption.value;
        city.disabled = !locationSelectEditable(city);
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

    var userId = root.getAttribute('data-settings-user') || 'anon';
    var STORAGE_KEY = 'settings:lastTab:' + userId;
    var MAX_FILE_BYTES = 2 * 1024 * 1024;
    var ALLOWED_TYPES = ['image/png', 'image/jpeg'];

    function safeGet(key) { try { return window.sessionStorage.getItem(key); } catch (e) { return null; } }
    function safeSet(key, val) { try { window.sessionStorage.setItem(key, val); } catch (e) { /* ignore */ } }

    function esc(str) {
        return String(str).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

    function initialsOf(name) {
        var parts = String(name).replace(/^Dr\.?\s+/i, '').trim().split(/\s+/);
        return ((parts[0] || '').charAt(0) + (parts[1] ? parts[1].charAt(0) : '')).toUpperCase() || 'NA';
    }

    function logoInitials(name) {
        var words = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!words.length) { return 'H'; }
        if (words.length === 1) { return words[0].slice(0, 2).toUpperCase(); }
        return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }

    var AVATAR_CLASSES = ['a', 'b', 'c', 'd', 'e'];
    var avatarIndex = 0;
    function nextAvatarClass() { var c = AVATAR_CLASSES[avatarIndex % AVATAR_CLASSES.length]; avatarIndex += 1; return c; }

    /* Make sure a <select> has an option for `value`, then select it. */
    function ensureOption(select, value, select_it) {
        if (!select || !value) { return; }
        var found = false;
        $$('option', select).forEach(function (o) { if (o.value === value || o.textContent === value) { found = true; } });
        if (!found) {
            var opt = document.createElement('option');
            opt.textContent = value;
            select.appendChild(opt);
        }
        if (select_it) { select.value = value; }
    }

    /* ------------------------------------------------------------------ *
     * Toast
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
        el.style.fontFamily = "'Nunito', sans-serif";
        el.classList.remove('bg-emerald-600', 'bg-rose-600', 'bg-slate-800');
        el.classList.add(type === 'error' ? 'bg-rose-600' : type === 'info' ? 'bg-slate-800' : 'bg-emerald-600');
        el.textContent = message;
        el.style.opacity = '1';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.style.opacity = '0'; }, 2600);
    }

    var settingsApi = root.getAttribute('data-settings-api') || '';
    var settingsUploadApi = root.getAttribute('data-settings-upload-api') || '';
    var csrfInput = $('input[name="csrfmiddlewaretoken"]', root);
    var csrfToken = csrfInput ? csrfInput.value : '';
    var serverState = null;

    function requestJson(url, options) {
        var config = options || {};
        config.credentials = 'same-origin';
        config.headers = config.headers || {};
        config.headers['X-CSRFToken'] = csrfToken;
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
        var template = root.getAttribute('data-document-preview-template') || '';
        var normalizedPath = String(path).replace(/\\/g, '/').replace(/^\/+/, '');
        return template.replace('__PATH__', encodeURI(normalizedPath));
    }

    function controlKey(el) {
        return el.id || el.getAttribute('aria-label') || el.name || '';
    }

    function readControls(panel) {
        var data = {};
        if (!panel) { return data; }
        $$('input:not([type="file"]), textarea, select', panel).forEach(function (el) {
            if (el.type === 'radio') {
                if (el.checked && el.name) { data[el.name] = el.value; }
                return;
            }
            var key = controlKey(el);
            if (!key) { return; }
            if (el.type === 'checkbox') {
                data[key] = el.checked;
            } else if (el.tagName === 'SELECT' && el.selectedIndex >= 0) {
                data[key] = el.options[el.selectedIndex].text || el.value;
            } else {
                data[key] = el.value;
            }
        });
        return data;
    }

    function applyControls(panel, data) {
        if (!panel || !data || typeof data !== 'object') { return; }
        $$('input:not([type="file"]), textarea, select', panel).forEach(function (el) {
            if (el.type === 'radio') {
                if (el.name && Object.prototype.hasOwnProperty.call(data, el.name)) {
                    el.checked = el.value === String(data[el.name]);
                }
                return;
            }
            var key = controlKey(el);
            if (!key || !Object.prototype.hasOwnProperty.call(data, key)) { return; }
            if (el.type === 'checkbox') { el.checked = data[key] === true; }
            else { el.value = data[key] == null ? '' : String(data[key]); }
        });
    }

    function renderPreviewServices(profile) {
        var container = $('#preview-services');
        if (!container) { return; }

        var services = Array.isArray(profile.hospital_service_tags)
            ? profile.hospital_service_tags
            : (profile.hospital_service ? [profile.hospital_service] : []);
        services = services
            .map(function (service) { return String(service || '').trim(); })
            .filter(function (service, index, all) {
                return service && all.indexOf(service) === index;
            });

        container.replaceChildren();
        if (!services.length) {
            var empty = document.createElement('span');
            empty.className = 'st-pill gray';
            empty.style.padding = '5px 16px';
            empty.textContent = 'No services available';
            container.appendChild(empty);
            return;
        }
        services.forEach(function (service) {
            var pill = document.createElement('span');
            pill.className = 'st-pill blue';
            pill.style.padding = '5px 16px';
            pill.textContent = service;
            container.appendChild(pill);
        });
    }

    function renderProfile(profile) {
        if (!profile) { return; }
        [
            'hospital_public_name', 'hospital_display_name', 'hospital_email',
            'hospital_phone', 'legal_business_name', 'hospital_website',
            'hospital_year', 'hospital_short_desc', 'hospital_description',
            'address_line1', 'address_line2', 'address_area', 'address_pin'
        ].forEach(function (id) {
            var el = document.getElementById(id);
            if (el && profile[id] != null) { el.value = profile[id]; }
        });
        var primaryLocation = $('#hospital-primary-location');
        if (primaryLocation) {
            applyLocationValues(
                primaryLocation,
                profile.address_country || 'India',
                profile.address_state || '',
                profile.address_city || ''
            );
        }
        syncDisplayName($('#hospital_public_name'));
        currentLogo = profile.hospital_logo_path || null;
        paintAvatar($('#logo-avatar'), currentLogo, profile.hospital_public_name);
        paintAvatar($('#identity-avatar'), currentLogo, profile.hospital_public_name);
        syncSidebarLogo(currentLogo, profile.hospital_public_name);
        applyNameToUi();
        var identityLocation = $('#identity-location');
        if (identityLocation) {
            identityLocation.textContent = [
                profile.address_area, profile.address_city, profile.address_state
            ].filter(Boolean).join(', ') || 'Hospital profile';
        }
        var verified = profile.is_verified === true;
        var verification = $('#identity-verification');
        if (verification) {
            verification.textContent = verified ? 'Verified' : (profile.verification_status || 'Verification pending');
            verification.classList.toggle('blue', verified);
            verification.classList.toggle('gray', !verified);
        }
        var join = function (keys) { return keys.map(function (key) { return profile[key] || ''; }).filter(Boolean).join(', '); };
        var previewLocation = $('#preview-location');
        var previewPhone = $('#preview-phone');
        var previewEmail = $('#preview-email');
        var previewWebsite = $('#preview-website');
        var previewDesc = $('#preview-description');
        var previewServices = $('#preview-services');
        var previewHours = $('#preview-hours');
        if (previewLocation) { previewLocation.textContent = join(['address_area', 'address_city', 'address_state', 'address_pin']); }
        if (previewPhone) { previewPhone.textContent = profile.hospital_phone || ''; }
        if (previewEmail) { previewEmail.textContent = profile.hospital_email || ''; }
        if (previewWebsite) { previewWebsite.textContent = profile.hospital_website || ''; }
        if (previewDesc) { previewDesc.textContent = profile.hospital_description || profile.hospital_short_desc || ''; }
        if (previewServices) { renderPreviewServices(profile); }
        if (previewHours) { previewHours.textContent = profile.hospital_hours || 'Not configured'; }
        var previewStatus = $('#preview-status');
        if (previewStatus) {
            var hasHours = !!profile.hospital_hours;
            previewStatus.textContent = hasHours ? 'Hours configured' : 'Hours not configured';
            previewStatus.classList.toggle('blue', hasHours);
            previewStatus.classList.toggle('gray', !hasHours);
        }
        var verifyMobile = $('#verification-mobile');
        var verifyEmail = $('#verification-email');
        if (verifyMobile) { verifyMobile.textContent = profile.hospital_phone || 'Not available'; }
        if (verifyEmail) { verifyEmail.textContent = profile.hospital_email || 'Not available'; }
        updateCounter();
    }

    function renderDocuments(documents) {
        Object.keys(documents || {}).forEach(function (key) {
            var row = docRow(key);
            if (!row) { return; }
            var doc = documents[key] || {};
            var path = doc.path || '';
            var date = $('[data-doc-date]', row);
            var status = $('[data-doc-status]', row);
            var actions = $('[data-doc-actions]', row);
            if (date) { date.textContent = path ? (doc.date || 'Uploaded') : '—'; }
            if (status) {
                var statusLabel = doc.status === 'verified' ? 'Verified'
                    : doc.status === 'pending' ? 'Pending Review'
                    : doc.status === 'missing' ? 'Missing' : 'Uploaded';
                var statusClass = doc.status === 'verified' ? 'green'
                    : doc.status === 'pending' ? 'amber'
                    : doc.status === 'missing' ? 'gray' : 'blue';
                status.innerHTML = path
                    ? '<span class="st-pill ' + statusClass + '">' + statusLabel + '</span>'
                    : '<span class="st-pill gray">Not Added</span>';
            }
            if (actions) {
                actions.innerHTML = path
                    ? '<div class="flex items-center justify-center gap-3">' +
                        '<button type="button" data-open-modal="modal-document-preview" data-doc-path="' + esc(path) + '" aria-label="View document" class="text-[#007bff] cursor-pointer"><span class="material-symbols-outlined text-[22px]">visibility</span></button>' +
                        '<button type="button" data-open-modal="modal-replace-document" data-doc-target="' + esc(key) + '" aria-label="Replace document" class="text-orange-500 cursor-pointer"><span class="material-symbols-outlined text-[22px]">sync</span></button></div>'
                    : '<button type="button" data-open-modal="modal-add-document" data-doc-target="' + esc(key) + '" class="st-btn st-btn-ghost">+ Add Document</button>';
            }
        });
    }

    function hydrateSettings(state) {
        serverState = state;
        renderProfile(state.profile || {});
        var settings = state.settings || {};
        ['booking', 'admission', 'documents', 'security', 'app_pref'].forEach(function (section) {
            applyControls(panelFor(section), settings[section] || {});
        });
        if (window.HospitalSettingsI18n) {
            var language = $('#pref_lang');
            window.HospitalSettingsI18n.setLanguage(language ? language.value : 'English');
        }
        applyControls(panelFor('notifications'), state.notifications || settings.notifications || {});
        BRANCHES = Array.isArray(settings.branches) ? settings.branches : [];
        refreshTimeDisplays();
        refreshBranchChoices();
        TEAM_DATA = Array.isArray(settings.team) ? settings.team : [];
        ROLE_DATA = Array.isArray(settings.roles) ? settings.roles : [];
        renderTeamData();
        renderDocuments(state.documents || {});
        var currentSessionCount = $('#session-count');
        if (currentSessionCount) { currentSessionCount.textContent = '1'; }
        snapshotProfile();
        lockAllCards();
        syncQuietHours();
    }

    function loadSettings() {
        return requestJson(settingsApi, { method: 'GET' }).then(function (state) {
            hydrateSettings(state);
            return state;
        });
    }

    /* ------------------------------------------------------------------ *
     * Tabs + sub-views
     * ------------------------------------------------------------------ */
    var tabButtons = $$('.settings-tab-btn');
    var tabPanels = $$('.settings-tab-panel');

    function panelFor(tab) { return $('.settings-tab-panel[data-tab-panel="' + tab + '"]'); }

    function showSubview(tab, view) {
        var panel = panelFor(tab);
        if (!panel) { return; }
        var found = false;
        $$('.sub-view-screen', panel).forEach(function (screen) {
            var match = screen.getAttribute('data-view-name') === view;
            screen.classList.toggle('hidden', !match);
            if (match) { found = true; }
        });
        if (!found) {
            var main = $('.sub-view-screen[data-view-name="main"]', panel);
            if (main) { main.classList.remove('hidden'); }
        }
    }

    /* Keep the active tab visible by scrolling ONLY the tab strip horizontally. */
    function revealActiveTab(btn) {
        var strip = btn && btn.parentNode;
        if (!strip) { return; }
        var left = btn.offsetLeft;
        var right = left + btn.offsetWidth;
        if (left < strip.scrollLeft) {
            strip.scrollLeft = Math.max(0, left - 16);
        } else if (right > strip.scrollLeft + strip.clientWidth) {
            strip.scrollLeft = right - strip.clientWidth + 16;
        }
    }

    function showTab(tab, view) {
        if (!panelFor(tab)) { return; }
        tabButtons.forEach(function (btn) {
            var active = btn.getAttribute('data-tab') === tab;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
            if (active) { revealActiveTab(btn); }
        });
        tabPanels.forEach(function (panel) {
            panel.classList.toggle('hidden', panel.getAttribute('data-tab-panel') !== tab);
        });
        showSubview(tab, view || 'main');
        // The hospital name + "Verified" strip belongs to the first tab only
        var strip = $('#identity-strip');
        if (strip) { strip.classList.toggle('hidden', tab !== 'profile'); }
        // ...and the logout / delete header icons belong to every tab except the first
        var headIcons = $('#header-icons');
        if (headIcons) { headIcons.classList.toggle('hidden', tab === 'profile'); }
        safeSet(STORAGE_KEY, tab);
    }

    /* ------------------------------------------------------------------ *
     * Modals
     * ------------------------------------------------------------------ */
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
        if (id === 'modal-invite-member') { resetInviteModal(); }
        if (id === 'modal-assign-member') { resetAssignMemberModal(); }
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

    /* ------------------------------------------------------------------ *
     * Profile tab: edit mode, sync, counter, discard
     * ------------------------------------------------------------------ */
    var profilePanel = panelFor('profile');
    var initialValues = {};

    function profileFields() { return profilePanel ? $$('.settings-field', profilePanel) : []; }
    function snapshotProfile() { profileFields().forEach(function (f) { initialValues[f.id] = f.value; }); }

    function setCardEditing(card, editing) {
        if (!card) { return; }
        $$('.settings-field', card).forEach(function (f) {
            if (f.hasAttribute('data-locked')) { return; }
            f.disabled = !editing;
        });
        var toggle = $('[data-edit-toggle]', card);
        if (toggle) {
            var label = $('[data-edit-label]', toggle) || toggle;
            var isAddress = card.getAttribute('data-edit-card') === 'address';
            label.textContent = editing ? 'Done' : (isAddress ? 'Edit Location' : 'Edit Details');
            toggle.classList.toggle('st-btn-primary', editing);
        }
        card.setAttribute('data-editing', editing ? 'true' : 'false');
        if (editing) {
            var first = $('.settings-field:not([data-locked])', card);
            if (first) { first.focus(); }
        }
    }

    function lockAllCards() {
        $$('[data-edit-card]', profilePanel).forEach(function (card) { setCardEditing(card, false); });
    }

    function updateCounter() {
        var area = $('#hospital_description');
        var counter = $('#description-counter');
        if (area && counter) { counter.textContent = area.value.length + '/' + (area.maxLength > 0 ? area.maxLength : 300); }
    }

    function updateBranchCounter() {
        var area = $('#br_description');
        var counter = $('#br-description-counter');
        if (area && counter) { counter.textContent = area.value.length + '/' + (area.maxLength > 0 ? area.maxLength : 300); }
    }

    function syncDisplayName(source) {
        var key = source.getAttribute('data-sync');
        $$('[data-sync="' + key + '"]').forEach(function (other) {
            if (other !== source) { other.value = source.value; }
        });
    }

    function applyNameToUi() {
        var name = ($('#hospital_public_name') || {}).value || '';
        if (!name.trim()) { return; }
        var identity = $('#identity-name');
        var preview = $('#preview-name');
        if (identity) { identity.textContent = name; }
        if (preview) { preview.textContent = name; }
        if (window.syncSidebarDisplayName) { window.syncSidebarDisplayName(name); }
    }

    /* ------------------------------------------------------------------ *
     * Logo upload / remove (shared by Hospital Profile + Add Branch)
     * logoTarget = 'profile' | 'branch'
     * ------------------------------------------------------------------ */
    var pendingLogo = null;
    var pendingLogoPreview = null;
    var currentLogo = null;
    var logoTarget = 'profile';

    function nameForTarget(target) {
        return target === 'branch'
            ? (($('#br_display_name') || {}).value || '')
            : (($('#hospital_public_name') || {}).value || 'Hospital');
    }

    function logoFor(target) { return target === 'branch' ? formState.logo : currentLogo; }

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

    function syncSidebarLogo(path, name) {
        var image = $('#sidebar-profile-photo');
        var initials = $('#sidebar-profile-initials');
        if (!image || !initials) { return; }
        initials.textContent = logoInitials(name);
        if (!path) {
            image.removeAttribute('src');
            image.classList.add('hidden');
            initials.classList.remove('hidden');
            return;
        }
        initials.classList.add('hidden');
        image.classList.remove('hidden');
        image.src = fileUrl(path);
    }

    function avatarElFor(target) { return target === 'branch' ? $('#br-logo-avatar') : $('#logo-avatar'); }

    function showFileError(elId, message) {
        var el = document.getElementById(elId);
        if (!el) { return; }
        el.textContent = message || '';
        el.classList.toggle('hidden', !message);
    }

    // function validateFile(file) {
    //     if (!file) { return 'Please choose a file.'; }
    //     if (ALLOWED_TYPES.indexOf(file.type) === -1) { return 'Only PNG or JPG files are allowed.'; }
    //     if (file.size > MAX_FILE_BYTES) { return 'File is larger than 2 MB.'; }
    //     return '';
    // }
    function validateFile(file) {
    if (!file) { return 'Please choose a file.'; }
    if (ALLOWED_TYPES.indexOf(file.type) === -1) {
        return 'Only PNG or JPG files are allowed.';
    }
    if (file.size > MAX_FILE_BYTES) {
        return 'File is larger than 2 MB.';
    }
    return '';
}

// Separate validation for hospital verification documents
function validateDocumentFile(file) {
    if (!file) {
        return 'Please choose a file.';
    }

    var allowedExtensions = ['.pdf', '.png', '.jpg', '.jpeg'];
    var extension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();

    if (allowedExtensions.indexOf(extension) === -1) {
        return 'Only PDF, PNG, JPG or JPEG files are allowed.';
    }

    if (file.size > 5 * 1024 * 1024) {
        return 'File size must not exceed 5 MB.';
    }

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

    function resetLogoModal() {
        pendingLogo = null;
        pendingLogoPreview = null;
        showFileError('logo-error', '');
        var input = $('#logo-file-input');
        if (input) { input.value = ''; }
        paintAvatar($('#logo-crop-preview'), logoFor(logoTarget), nameForTarget(logoTarget));
    }

    /* ------------------------------------------------------------------ *
     * Verification documents (add / replace) - profile rows + branch rows
     * ------------------------------------------------------------------ */
    var docTarget = null;
    var docMode = 'add';
    var pendingDoc = null;

    function docRow(key) { return $('[data-doc-row="' + key + '"]'); }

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
            } else {
                pill = doc.status === 'verified' ? '<span class="st-pill green">Verified</span>'
                    : doc.status === 'pending' ? '<span class="st-pill amber">Pending Review</span>'
                        : '<span class="st-pill blue">Uploaded</span>';
                date = esc(doc.date);
                actions = docActionsHtml(d.key, doc.path);
            }
            html += '<tr><td style="font-weight:700;color:#0F172A;">' + esc(d.label) + '</td><td>' + date + '</td><td>' + pill + '</td><td>' + actions + '</td></tr>';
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
        return select && select.value === '24-hour' ? '24-hour' : '12-hour';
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
    var TEAM_DATA = [];
    var ROLE_DATA = [];
    var defaultRolePermissions = null;

    var formState = { id: null, logo: null, hours: defaultHours(false), docs: {} };
    var pendingBranchDocuments = {};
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
        list.innerHTML = BRANCHES.map(function (b) {
            return '<div class="st-branch" data-branch-id="' + esc(b.id) + '">' +
                '<h4>' + esc(b.displayName) + '</h4>' +
                '<div class="st-branch-hours" data-branch-hours>' + esc(branchHoursSummary(b.hours)) + '</div>' +
                '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
                '<button type="button" data-branch-action="edit" data-branch-id="' + esc(b.id) + '" class="st-btn st-btn-block">Edit details</button>' +
                '<button type="button" data-branch-action="hours" data-branch-id="' + esc(b.id) + '" class="st-btn st-btn-block">Operating hours</button>' +
                '</div></div>';
        }).join('');
    }

    function refreshBranchChoices() {
        var firstBranch = BRANCHES[0];
        $$('input[type="radio"]').forEach(function (radio) {
            var label = radio.closest('label');
            if (label && label.textContent.trim() === 'All branches') { radio.value = 'All branches'; }
        });
        $$('[data-branch-choice]').forEach(function (radio) {
            radio.disabled = !firstBranch;
            radio.value = firstBranch ? firstBranch.displayName : '';
            if (!firstBranch && radio.checked && radio.name) {
                var allBranches = $('input[name="' + radio.name + '"][value="All branches"]');
                if (allBranches) { allBranches.checked = true; }
            }
        });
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

        paintAvatar($('#br-logo-avatar'), formState.logo, nameForTarget('branch'));
        renderHours($('#br-hours-editor'), formState.hours);
        renderBranchDocs();
        updateBranchCounter();

        var title = $('#branch-form-title');
        var sub = $('#branch-form-sub');
        var saveButton = $('#btn-save-branch');
        if (title) { title.textContent = branch ? 'Edit Branch' : 'Add Branch'; }
        if (sub) { sub.textContent = branch
            ? 'Update this branch\'s profile, address, hours and documents.'
            : 'Add a new hospital location with its profile, address, hours and documents.'; }
        if (saveButton) { saveButton.textContent = branch ? 'Update Branch' : 'Add Branch'; }
    }

    function openBranchForm(id) {
        var branch = id ? branchById(id) : null;
        fillBranchForm(branch);
        showTab('branches', 'add_branch');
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
        showTab('branches', 'operating_hours');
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

    function saveBranch() {
        var form = $('#branch-form');
        var bad = form ? validateWithin(form) : null;
        if (bad) { bad.focus(); toast('Please fix the highlighted fields.', 'error'); return; }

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
            BRANCHES = next;
            if (!editing) {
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
                if (uploadTasks.length) {
                    return Promise.all(uploadTasks).then(function () {
                        pendingLogo = null;
                        pendingLogoPreview = null;
                        pendingBranchDocuments = {};
                        return loadSettings();
                    });
                }
            }
            renderBranchList();
            refreshBranchChoices();
            showTab('branches', 'main');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            toast(editing ? 'Branch updated.' : 'Branch added.');
        }).catch(function (error) { toast(error.message, 'error'); });
    }

    function saveBranchHours() {
        readHours($('#hours-editor'), hoursDraft);
        var next = clone(BRANCHES);
        var branch = next.find(function (item) { return item.id === hoursBranchId; });
        if (!branch) { toast('Branch not found.', 'error'); return; }
        branch.hours = clone(hoursDraft);
        saveSection('branches', next).then(function () {
            BRANCHES = next;
            renderBranchList();
            toast('Operating hours saved.');
        }).catch(function (error) { toast(error.message, 'error'); });
    }

    /* ------------------------------------------------------------------ *
     * Team & permissions
     * ------------------------------------------------------------------ */
    var pendingDeactivateName = '';
    var pendingAssignRoleRow = null;
    var pendingAssignMemberRow = null;

    function normName(n) { return String(n || '').replace(/^Dr\.?\s+/i, '').trim().toLowerCase(); }

    function teamPanelOf(el) {
        var p = el && el.closest ? el.closest('[data-team-panel]') : null;
        return p ? p.getAttribute('data-team-panel') : '';
    }

    function setTeamTab(name) {
        $$('[data-team-tab]').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-team-tab') === name); });
        $$('[data-team-panel]').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-team-panel') !== name); });
        $$('[data-team-action]').forEach(function (b) { b.classList.toggle('hidden', b.getAttribute('data-team-action') !== name); });
        applyTeamFilters(name);
    }

    function applyTeamFilters(name) {
        var panels = name ? [$('[data-team-panel="' + name + '"]')] : $$('[data-team-panel]');
        panels.forEach(function (panel) {
            if (!panel) { return; }
            var q = (($('[data-team-search]', panel) || {}).value || '').trim().toLowerCase();
            var role = ($('[data-filter-role]', panel) || {}).value || '';
            var status = ($('[data-filter-status]', panel) || {}).value || '';
            var visible = 0;
            $$('[data-member-row], [data-role-row]', panel).forEach(function (row) {
                var okQ = !q || row.textContent.toLowerCase().indexOf(q) !== -1;
                var okRole = !role || row.getAttribute('data-role') === role;
                var okStatus = !status || row.getAttribute('data-status') === status;
                var show = okQ && okRole && okStatus;
                row.style.display = show ? '' : 'none';
                if (show) { visible += 1; }
            });
            var empty = $('[data-team-empty]', panel);
            if (empty) { empty.classList.toggle('hidden', visible > 0); }
            var count = (role ? 1 : 0) + (status ? 1 : 0);
            var badge = $('[data-filter-count]', panel);
            if (badge) { badge.textContent = String(count); badge.classList.toggle('hidden', count === 0); }
        });
    }

    function ensureFilterRole(role) {
        $$('[data-filter-role]').forEach(function (sel) {
            var has = false;
            $$('option', sel).forEach(function (o) { if (o.value === role || o.textContent === role) { has = true; } });
            if (!has) {
                var opt = document.createElement('option');
                opt.textContent = role;
                sel.appendChild(opt);
            }
        });
    }

    function resetInviteModal() {
        ['invite_name', 'invite_email'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) { el.value = ''; setError(el, ''); }
        });
    }

    function resetAssignMemberModal() {
        ['am_name', 'am_email'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) { el.value = ''; setError(el, ''); }
        });
        pendingAssignMemberRow = null;
    }

    function deactivateBtnHtml(name) {
        return '<button type="button" class="action-open-deactivate st-act-danger" data-member="' + esc(name) + '" aria-label="Deactivate access"><span class="material-symbols-outlined text-[24px]">block</span></button>';
    }

    function roleActionsHtml(role, memberName) {
        return '<div class="flex items-center justify-center gap-3">' +
            '<button type="button" class="st-act-edit" data-nav-tab="team" data-nav-subview="edit_role" data-role-name="' + esc(role) + '" aria-label="Edit role"><span class="material-symbols-outlined text-[24px]">edit_square</span></button>' +
            (memberName ? deactivateBtnHtml(memberName) : '') +
            '</div>';
    }

    function unassignedCellHtml() {
        return '<div class="st-unassigned"><span class="st-unassigned-label">Assign Member</span>' +
            '<button type="button" class="st-pill lime" data-open-modal="modal-assign-member">Assign Member<span class="material-symbols-outlined">add</span></button></div>';
    }

    function statusPillHtml(status) {
        var klass = status === 'Active' ? 'green' : status === 'Deactivated' ? 'gray' : 'amber';
        return '<span class="st-pill ' + klass + '">' + esc(status || 'Invited') + '</span>';
    }

    function addTeamRow(name, email, role, branch, status, lastActive, isOwner, memberId) {
        var tbody = $('#team-table tbody');
        if (!tbody) { return; }
        status = status || 'Invited';
        var tr = document.createElement('tr');
        tr.setAttribute('data-member-row', '');
        tr.setAttribute('data-role', role);
        tr.setAttribute('data-status', status);
        tr.setAttribute('data-owner', isOwner ? 'true' : 'false');
        if (memberId) { tr.setAttribute('data-member-id', memberId); }
        tr.innerHTML =
            '<td><div class="st-member"><span class="st-avatar ' + nextAvatarClass() + '">' + esc(initialsOf(name)) + '</span><span data-member-name>' + esc(name) + '</span></div></td>' +
            '<td data-member-email>' + esc(email) + '</td>' +
            '<td data-member-role-cell><span class="st-pill blue">' + esc(role) + '</span>' +
                (isOwner ? '' : '<button type="button" class="st-pill lime" data-open-modal="modal-assign-role" data-member="' + esc(name) + '" data-email="' + esc(email) + '">Assign Role<span class="material-symbols-outlined">add</span></button>') +
            '</td>' +
            '<td data-member-branch>' + esc(branch) + '</td>' +
            '<td data-member-status-cell>' + statusPillHtml(status) + '</td>' +
            '<td data-member-last-active>' + esc(lastActive || status) + '</td>' +
            '<td data-member-actions>' + (isOwner ? '<span style="color:#94a3b8;">Owner</span>' : status === 'Deactivated' ? '<span style="color:#94a3b8;">Access marked inactive</span>' : deactivateBtnHtml(name)) + '</td>';
        tbody.appendChild(tr);
        ensureFilterRole(role);
        applyTeamFilters('team');
    }

    function deactivateMember(name) {
        var target = normName(name);
        $$('[data-member-row]').forEach(function (row) {
            if (row.getAttribute('data-owner') === 'true') { return; }
            var n = normName(($('[data-member-name]', row) || {}).textContent);
            if (n === target) {
                row.setAttribute('data-status', 'Deactivated');
                $('[data-member-status-cell]', row).innerHTML = '<span class="st-pill gray">Deactivated</span>';
                var actions = $('[data-member-actions]', row);
                if (actions) { actions.innerHTML = '<span style="color:#94a3b8;">Marked inactive</span>'; }
            }
        });
        $$('[data-role-row]').forEach(function (row) {
            if (row.getAttribute('data-owner') === 'true') { return; }
            var n = normName(($('[data-role-member]', row) || {}).textContent);
            if (n && n === target) {
                row.setAttribute('data-status', 'Deactivated');
                var st = $('[data-role-status-cell]', row);
                if (st) { st.innerHTML = '<span class="st-pill gray">Deactivated</span>'; }
                var btn = $('.action-open-deactivate', row);
                if (btn && btn.parentNode) { btn.parentNode.removeChild(btn); }
            }
        });
        applyTeamFilters();
        return true;
    }

    function addRoleRow(role, branch) {
        var tbody = $('#roles-table tbody');
        if (!tbody) { return; }
        var item = typeof role === 'string' ? { name: role, branch: branch } : role;
        var roleName = item.name || '';
        var tr = document.createElement('tr');
        tr.setAttribute('data-role-row', '');
        tr.setAttribute('data-role', roleName);
        tr.setAttribute('data-status', item.status || (item.member ? 'Active' : 'Unassigned'));
        tr.setAttribute('data-owner', item.owner ? 'true' : 'false');
        tr.innerHTML =
            '<td class="st-role-name">' + esc(roleName) + '</td>' +
            '<td data-role-member-cell>' + (item.member ? '<div class="st-member"><span class="st-avatar ' + nextAvatarClass() + '">' + esc(initialsOf(item.member)) + '</span><span data-role-member>' + esc(item.member) + '</span></div>' : unassignedCellHtml()) + '</td>' +
            '<td data-role-email>' + esc(item.email || '—') + '</td>' +
            '<td data-role-branch>' + esc(item.branch || 'All branches') + '</td>' +
            '<td data-role-status-cell>' + (item.member ? statusPillHtml(item.status || 'Active') : '<span class="st-pill gray">Not assigned</span>') + '</td>' +
            '<td data-role-active>' + esc(item.lastActive || (item.member ? (item.status || 'Active') : '—')) + '</td>' +
            '<td data-role-actions>' + (item.owner ? '<span style="color:#94a3b8;">Owner</span>' : roleActionsHtml(roleName, item.member || '')) + '</td>';
        tbody.appendChild(tr);
        ensureFilterRole(roleName);
        applyTeamFilters('roles');
    }

    function renderTeamData() {
        var teamBody = $('#team-table tbody');
        var rolesBody = $('#roles-table tbody');
        if (teamBody) { teamBody.innerHTML = ''; }
        if (rolesBody) { rolesBody.innerHTML = ''; }
        TEAM_DATA.forEach(function (member) {
            addTeamRow(
                member.name || '',
                member.email || '',
                member.role || 'Hospital Admin',
                member.branch || 'All branches',
                member.status || 'Invited',
                member.lastActive || '',
                member.owner === true,
                member.id
            );
        });
        ROLE_DATA.forEach(function (role) { addRoleRow(role, role.branch); });
    }

    function hydrateRolePermissions(roleName) {
        var editScreen = $('.sub-view-screen[data-view-name="edit_role"]', panelFor('team'));
        if (!editScreen) { return; }
        var configured = serverState && serverState.settings && serverState.settings.role_permissions;
        var savedRoleSettings = configured && configured[roleName];
        var roleSettings = savedRoleSettings
            ? clone(savedRoleSettings)
            : clone(defaultRolePermissions || {});
        roleSettings['edit-role-name'] = roleName;
        if (!savedRoleSettings) { roleSettings.edit_role_branch = 'All branches'; }
        applyControls(editScreen, roleSettings);
    }

    function teamSnapshot() {
        return $$('[data-member-row]', $('#team-table')).map(function (row) {
            return {
                id: row.getAttribute('data-member-id') || ('member-' + normName(($('[data-member-name]', row) || {}).textContent).replace(/\s+/g, '-')),
                name: ($('[data-member-name]', row) || {}).textContent || '',
                email: ($('[data-member-email]', row) || {}).textContent || '',
                role: row.getAttribute('data-role') || '',
                branch: ($('[data-member-branch]', row) || {}).textContent || '',
                status: row.getAttribute('data-status') || 'Invited',
                lastActive: ($('[data-member-last-active]', row) || {}).textContent || '',
                owner: row.getAttribute('data-owner') === 'true'
            };
        });
    }

    function rolesSnapshot() {
        return $$('[data-role-row]', $('#roles-table')).map(function (row) {
            var member = $('[data-role-member]', row);
            return {
                name: ($('.st-role-name', row) || {}).textContent || '',
                member: member ? member.textContent : '',
                email: ($('[data-role-email]', row) || {}).textContent || '',
                branch: ($('[data-role-branch]', row) || {}).textContent || '',
                status: row.getAttribute('data-status') || 'Unassigned',
                lastActive: ($('[data-role-active]', row) || {}).textContent || '',
                owner: row.getAttribute('data-owner') === 'true'
            };
        });
    }

    function assignMemberToRoleRow(row, name, email, branch) {
        var role = row.getAttribute('data-role');
        $('[data-role-member-cell]', row).innerHTML =
            '<div class="st-member"><span class="st-avatar ' + nextAvatarClass() + '">' + esc(initialsOf(name)) + '</span><span data-role-member>' + esc(name) + '</span></div>';
        $('[data-role-email]', row).textContent = email;
        $('[data-role-branch]', row).textContent = branch;
        $('[data-role-status-cell]', row).innerHTML = '<span class="st-pill amber">Invited</span>';
        $('[data-role-active]', row).textContent = 'Invited';
        $('[data-role-actions]', row).innerHTML = roleActionsHtml(role, name);
        row.setAttribute('data-status', 'Invited');
    }

    /* ------------------------------------------------------------------ *
     * Notifications: quiet hours
     * ------------------------------------------------------------------ */
    function syncQuietHours() {
        var toggle = $('#quite_mode');
        var fields = $('#quiet-time-fields');
        if (!toggle || !fields) { return; }
        $$('input', fields).forEach(function (input) { input.disabled = !toggle.checked; });
        fields.style.opacity = toggle.checked ? '' : '.6';
    }

    /* ------------------------------------------------------------------ *
     * Security: sessions list + session detail popup
     * ------------------------------------------------------------------ */
    function fillSessionDetail(opener) {
        var title = $('#session-detail-title');
        var meta = $('#session-detail-meta');
        var last = $('#session-detail-last');
        var name = opener.getAttribute('data-session-name') || 'Current session';
        if (title) { title.textContent = name === 'This Device' ? 'Current session' : name; }
        if (meta) { meta.textContent = opener.getAttribute('data-session-meta') || ''; }
        if (last) { last.textContent = opener.getAttribute('data-session-last') || ''; }
    }

    /* ------------------------------------------------------------------ *
     * Search (dims tabs that do not match; jumps to first match)
     * ------------------------------------------------------------------ */
    function runSearch(query) {
        var q = query.trim().toLowerCase();
        var firstMatch = null;
        tabButtons.forEach(function (btn) {
            var tab = btn.getAttribute('data-tab');
            var panel = panelFor(tab);
            var hay = (btn.textContent + ' ' + (panel ? panel.textContent : '')).toLowerCase();
            var match = !q || hay.indexOf(q) !== -1;
            btn.style.opacity = match ? '' : '0.4';
            if (match && q && !firstMatch) { firstMatch = tab; }
        });
        if (firstMatch) {
            var activeBtn = $('.settings-tab-btn.is-active');
            var activeMatches = activeBtn && activeBtn.style.opacity !== '0.4';
            if (!activeMatches) { showTab(firstMatch); }
        }
    }

    /* ------------------------------------------------------------------ *
     * Global click delegation
     * ------------------------------------------------------------------ */
    document.addEventListener('click', function (e) {
        var t = e.target;

        // --- modal close (button or backdrop)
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

        // --- deactivate access (opens confirmation)
        var deact = t.closest('.action-open-deactivate');
        if (deact) {
            pendingDeactivateName = deact.getAttribute('data-member') || 'This member';
            var dn = $('#deactivate-name');
            if (dn) { dn.textContent = pendingDeactivateName.replace(/^Dr\.?\s+/i, ''); }
            openModal('modal-deactivate');
            return;
        }
        if (t.closest('#btn-confirm-deactivate')) {
            deactivateMember(pendingDeactivateName);
            closeModal('modal-deactivate');
            Promise.all([
                saveSection('team', teamSnapshot()),
                saveSection('roles', rolesSnapshot())
            ]).then(function () {
                TEAM_DATA = teamSnapshot();
                ROLE_DATA = rolesSnapshot();
                toast('Access preference saved for ' + pendingDeactivateName.replace(/^Dr\.?\s+/i, '') + '.');
            }).catch(function (error) {
                renderTeamData();
                toast(error.message, 'error');
            });
            return;
        }

        // --- modal open
        var opener = t.closest('[data-open-modal]');
        if (opener) {
            var modalId = opener.getAttribute('data-open-modal');
            if (opener.hasAttribute('data-logo-target')) { logoTarget = opener.getAttribute('data-logo-target'); }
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
                var activeBranchScreen = panelFor('branches')
                    ? $('.sub-view-screen:not(.hidden)', panelFor('branches'))
                    : null;
                var isBranchLocation = activeBranchScreen
                    && activeBranchScreen.getAttribute('data-view-name') === 'add_branch';
                var locationParts = isBranchLocation
                    ? [$('#br_area'), $('#br_city'), $('#br_state')]
                    : [$('#address_area'), $('#address_city'), $('#address_state')];
                if (locationLabel) {
                    locationLabel.textContent = locationParts.map(function (field) {
                        return field ? field.value.trim() : '';
                    }).filter(Boolean).join(', ') || 'Hospital location';
                }
            }
            if (modalId === 'modal-assign-role' && opener.hasAttribute('data-member')) {
                var an = $('#assign_name'); var ae = $('#assign_email'); var ar = $('#assign_role');
                pendingAssignRoleRow = opener.closest('[data-member-row]');
                if (an) { an.value = opener.getAttribute('data-member'); }
                if (ae) { ae.value = opener.getAttribute('data-email') || ''; }
                if (ar && pendingAssignRoleRow) { ensureOption(ar, pendingAssignRoleRow.getAttribute('data-role'), true); }
            }
            if (modalId === 'modal-assign-member') {
                pendingAssignMemberRow = opener.closest('[data-role-row]');
                resetAssignMemberModal();
                pendingAssignMemberRow = opener.closest('[data-role-row]');
                var amRole = $('#am_role');
                if (amRole && pendingAssignMemberRow) { ensureOption(amRole, pendingAssignMemberRow.getAttribute('data-role'), true); }
            }
            if (modalId === 'modal-current-session') { fillSessionDetail(opener); }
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

        // --- sub-view navigation
        var nav = t.closest('[data-nav-tab][data-nav-subview]');
        if (nav) {
            var roleName = nav.getAttribute('data-role-name');
            var roleFrom = nav.getAttribute('data-role-from');
            if (!roleName && roleFrom) { roleName = ($(roleFrom) || {}).value; }
            if (roleName) {
                var roleInput = $('#edit-role-name');
                ensureOption(roleInput, roleName, true);
                hydrateRolePermissions(roleName);
            }
            showTab(nav.getAttribute('data-nav-tab'), nav.getAttribute('data-nav-subview'));
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        var back = t.closest('[data-back-tab]');
        if (back) {
            showTab(back.getAttribute('data-back-tab'), back.getAttribute('data-back-subview') || 'main');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        // --- tabs
        var tabBtn = t.closest('.settings-tab-btn');
        if (tabBtn) { showTab(tabBtn.getAttribute('data-tab')); return; }

        // --- team inner tabs + filter panel
        var teamTab = t.closest('[data-team-tab]');
        if (teamTab) { setTeamTab(teamTab.getAttribute('data-team-tab')); return; }

        var filterToggle = t.closest('[data-filter-toggle]');
        if (filterToggle) {
            var fPanel = filterToggle.closest('[data-team-panel]');
            var fBox = fPanel ? $('[data-filter-panel]', fPanel) : null;
            if (fBox) {
                var nowHidden = fBox.classList.toggle('hidden');
                filterToggle.setAttribute('aria-expanded', nowHidden ? 'false' : 'true');
                filterToggle.classList.toggle('is-open', !nowHidden);
            }
            return;
        }
        var resetBtn = t.closest('[data-reset-filters]');
        if (resetBtn) {
            var rPanel = resetBtn.closest('[data-team-panel]');
            if (rPanel) {
                var s = $('[data-team-search]', rPanel); var fr = $('[data-filter-role]', rPanel); var fs = $('[data-filter-status]', rPanel);
                if (s) { s.value = ''; } if (fr) { fr.value = ''; } if (fs) { fs.value = ''; }
                applyTeamFilters(rPanel.getAttribute('data-team-panel'));
            }
            return;
        }

        // --- invite / assign role / assign member / add role
        if (t.closest('#btn-send-invite')) {
            var scope = $('#modal-invite-member');
            var badInvite = validateWithin(scope);
            if (badInvite) { badInvite.focus(); return; }
            var branchEl = $('input[name="invite_branch"]:checked', scope);
            addTeamRow($('#invite_name').value.trim(), $('#invite_email').value.trim(), $('#invite_role').value, branchEl ? branchEl.value : 'All branches', 'Invited', 'Invited', false);
            var updatedTeam = teamSnapshot();
            saveSection('team', updatedTeam).then(function () {
                TEAM_DATA = updatedTeam;
                closeModal('modal-invite-member');
                resetInviteModal();
                setTeamTab('team');
                toast('Invitation saved. Email delivery is not configured.', 'info');
            }).catch(function (error) { renderTeamData(); toast(error.message, 'error'); });
            return;
        }
        if (t.closest('#btn-assign-role')) {
            var newRole = ($('#assign_role') || {}).value;
            if (pendingAssignRoleRow && newRole) {
                pendingAssignRoleRow.setAttribute('data-role', newRole);
                var rc = $('[data-member-role-cell]', pendingAssignRoleRow);
                if (rc) { rc.innerHTML = '<span class="st-pill blue">' + esc(newRole) + '</span>'; }
                ensureFilterRole(newRole);
                applyTeamFilters('team');
            }
            var updatedMembers = teamSnapshot();
            saveSection('team', updatedMembers).then(function () {
                TEAM_DATA = updatedMembers;
                closeModal('modal-assign-role');
                toast('Role preference saved.');
            }).catch(function (error) { renderTeamData(); toast(error.message, 'error'); });
            pendingAssignRoleRow = null;
            return;
        }
        if (t.closest('#btn-send-member')) {
            var amScope = $('#modal-assign-member');
            var badMember = validateWithin(amScope);
            if (badMember) { badMember.focus(); return; }
            var amName = $('#am_name').value.trim();
            var amEmail = $('#am_email').value.trim();
            var amBranchEl = $('input[name="am_branch"]:checked', amScope);
            var amBranch = amBranchEl ? amBranchEl.value : 'All branches';
            var amRoleVal = ($('#am_role') || {}).value;
            if (pendingAssignMemberRow) { assignMemberToRoleRow(pendingAssignMemberRow, amName, amEmail, amBranch); }
            addTeamRow(amName, amEmail, amRoleVal, amBranch, 'Invited', 'Invited', false);
            var assignedTeam = teamSnapshot();
            var assignedRoles = rolesSnapshot();
            Promise.all([saveSection('team', assignedTeam), saveSection('roles', assignedRoles)]).then(function () {
                TEAM_DATA = assignedTeam;
                ROLE_DATA = assignedRoles;
                closeModal('modal-assign-member');
                resetAssignMemberModal();
                applyTeamFilters();
                toast('Assignment saved. Email delivery is not configured.', 'info');
            }).catch(function (error) { renderTeamData(); toast(error.message, 'error'); });
            return;
        }
        if (t.closest('#btn-add-role')) {
            var br = $('input[name="add_role_branch"]:checked');
            addRoleRow($('#add_role_name').value, br ? br.value : 'All branches');
            var updatedRoles = rolesSnapshot();
            saveSection('roles', updatedRoles).then(function () {
                ROLE_DATA = updatedRoles;
                closeModal('modal-add-role');
                setTeamTab('roles');
                toast('Role saved.');
            }).catch(function (error) { renderTeamData(); toast(error.message, 'error'); });
            return;
        }

        // --- profile edit toggle
        var editBtn = t.closest('[data-edit-toggle]');
        if (editBtn) {
            var card = editBtn.closest('[data-edit-card]');
            var isEditing = card.getAttribute('data-editing') === 'true';
            if (isEditing) {
                var bad = validateWithin(card);
                if (bad) { bad.focus(); toast('Please fix the highlighted fields.', 'error'); return; }
            }
            setCardEditing(card, !isEditing);
            return;
        }

        // --- discard profile changes
        if (t.closest('#btn-discard-profile')) {
            profileFields().forEach(function (f) {
                if (initialValues.hasOwnProperty(f.id)) { f.value = initialValues[f.id]; }
                setError(f, '');
            });
            lockAllCards();
            updateCounter();
            toast('Changes discarded.', 'info');
            return;
        }

        // --- logo
        if (t.closest('#btn-save-logo')) {
            if (!pendingLogo) { showFileError('logo-error', 'Choose an image first.'); return; }
            var logoForm = new FormData();
            if (logoTarget === 'branch') {
                if (!formState.id) {
                    formState.logo = pendingLogoPreview || formState.logo;
                    paintAvatar(avatarElFor('branch'), formState.logo, nameForTarget('branch'));
                    closeModal('modal-upload-logo');
                    toast('Branch logo ready. It will be saved with the branch.');
                    return;
                }
                logoForm.append('file', pendingLogo);
                logoForm.append('upload_type', 'branch_logo');
                logoForm.append('branch_id', formState.id);
                requestJson(settingsUploadApi, { method: 'POST', body: logoForm }).then(function (result) {
                    formState.logo = result.path;
                    var branch = branchById(formState.id);
                    if (branch) { branch.logo = result.path; }
                    paintAvatar(avatarElFor('branch'), formState.logo, nameForTarget('branch'));
                    return saveSection('branches', BRANCHES);
                }).then(function () {
                    closeModal('modal-upload-logo');
                    pendingLogo = null;
                    toast('Branch logo saved.');
                }).catch(function (error) { toast(error.message, 'error'); });
            } else {
                logoForm.append('file', pendingLogo);
                logoForm.append('upload_type', 'hospital_document');
                logoForm.append('doc_type', 'hospital_logo');
                requestJson(settingsUploadApi, { method: 'POST', body: logoForm }).then(function () {
                    return loadSettings();
                }).then(function () {
                    closeModal('modal-upload-logo');
                    pendingLogo = null;
                    toast('Hospital logo saved.');
                }).catch(function (error) { toast(error.message, 'error'); });
            }
            return;
        }
        if (t.closest('#btn-confirm-remove-logo')) {
            if (logoTarget === 'branch') {
                formState.logo = null;
                var branchData = clone(BRANCHES);
                var selectedBranch = branchData.find(function (item) { return item.id === formState.id; });
                if (selectedBranch) { selectedBranch.logo = null; }
                saveSection('branches', branchData).then(function () {
                    BRANCHES = branchData;
                    paintAvatar(avatarElFor('branch'), null, nameForTarget('branch'));
                    closeModal('modal-remove-logo');
                    toast('Branch logo removed.', 'info');
                }).catch(function (error) { toast(error.message, 'error'); });
            } else {
                requestJson(settingsApi, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'remove_logo' })
                }).then(function () {
                    currentLogo = null;
                    paintAvatar(avatarElFor('profile'), null, nameForTarget('profile'));
                    syncSidebarLogo(null, nameForTarget('profile'));
                    closeModal('modal-remove-logo');
                    toast('Hospital logo removed.', 'info');
                }).catch(function (error) { toast(error.message, 'error'); });
            }
            return;
        }

        // --- documents
        if (t.closest('#btn-confirm-replace')) {
            closeModal('modal-replace-document');
            resetDocModal();
            var addTitle = $('#add-document-title');
            if (addTitle) { addTitle.textContent = 'Replace Document'; }
            openModal('modal-add-document');
            return;
        }
        if (t.closest('#btn-send-document')) {
            if (!pendingDoc) { showFileError('doc-error', 'Choose a file to upload.'); return; }
            var documentForm = new FormData();
            var uploadUrl;
            if (docTarget && docTarget.indexOf('br_') === 0) {
                if (!formState.id) {
                    pendingBranchDocuments[docTarget] = pendingDoc;
                    closeModal('modal-add-document');
                    resetDocModal();
                    toast('Document uploaded.');
                    return;
                }
                documentForm.append('file', pendingDoc);
                documentForm.append('upload_type', 'branch_document');
                documentForm.append('branch_id', formState.id);
                documentForm.append('doc_key', docTarget);
                uploadUrl = settingsUploadApi;
            } else {
                documentForm.append('file', pendingDoc);
                documentForm.append('upload_type', 'hospital_document');
                documentForm.append('doc_type', docTarget);
                uploadUrl = settingsUploadApi;
            }
            requestJson(uploadUrl, { method: 'POST', body: documentForm }).then(function () {
                return loadSettings();
            }).then(function () {
                if (docTarget && docTarget.indexOf('br_') === 0) {
                    var refreshedBranch = branchById(formState.id);
                    if (refreshedBranch) {
                        formState.docs = clone(refreshedBranch.docs || {});
                        renderBranchDocs();
                    }
                }
                closeModal('modal-add-document');
                resetDocModal();
                toast(docMode === 'replace' ? 'Document replaced.' : 'Document uploaded.');
                fetch('/dashboard/api/notifications/', {
                    headers: { Accept: 'application/json' },
                    credentials: 'same-origin',
                }).then(function (response) {
                    return response.ok ? response.json() : null;
                }).then(function (notificationData) {
                    if (!notificationData) return;
                    var badge = document.getElementById('notification-badge');
                    if (!badge) return;
                    var count = Number(notificationData.unread_count || 0);
                    badge.textContent = count > 99 ? '99+' : String(count);
                    badge.classList.toggle('hidden', count === 0);
                }).catch(function () {});
            }).catch(function (error) { showFileError('doc-error', error.message); });
            return;
        }

        // --- sign out (header icon)
        if (t.closest('#btn-confirm-signout')) {
            window.location.assign(root.getAttribute('data-logout-url') || '/logout/');
            return;
        }

        // --- account deletion request
        if (t.closest('#btn-confirm-delete-request')) {
            closeModal('modal-delete-account');
            toast('No deletion request was submitted. Contact your hospital administrator to request account closure.', 'info');
            return;
        }

        // --- misc actions
        var action = t.closest('[data-action]');
        if (action) {
            var actionName = action.getAttribute('data-action');
            if (actionName === 'share-profile') {
                var url = window.location.href;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url).then(function () { toast('Profile link copied.'); },
                        function () { toast('Could not copy the link.', 'error'); });
                } else { toast('Copying is not supported in this browser.', 'error'); }
            }
            return;
        }

        // --- save
        var saveBtn = t.closest('.action-save-settings');
        if (saveBtn) {
            var panel = saveBtn.closest('.settings-tab-panel');
            // Validate only the screen the button lives on, so hidden forms
            // in the same tab never block a save.
            var screen = saveBtn.closest('.sub-view-screen') || panel;
            var invalid = screen ? validateWithin(screen) : null;
            if (invalid) {
                invalid.focus();
                toast('Please fix the highlighted fields.', 'error');
                return;
            }
            var tabName = panel ? panel.getAttribute('data-tab-panel') : '';
            if (tabName === 'branches' && screen && screen.getAttribute('data-view-name') === 'operating_hours') {
                saveBranchHours();
                return;
            }
            var section = tabName;
            var sectionData;
            if (tabName === 'profile') {
                sectionData = readControls(panel);
            } else if (tabName === 'team' && screen && screen.getAttribute('data-view-name') === 'edit_role') {
                section = 'role_permissions';
                var existingPermissions = serverState && serverState.settings && serverState.settings.role_permissions
                    ? clone(serverState.settings.role_permissions) : {};
                var activeRole = ($('#edit-role-name') || {}).value || '';
                existingPermissions[activeRole] = readControls(screen);
                sectionData = existingPermissions;
            } else {
                sectionData = readControls(screen || panel);
            }
            saveSection(section, sectionData).then(function () {
                if (serverState && serverState.settings) { serverState.settings[section] = sectionData; }
                if (tabName === 'profile') {
                    snapshotProfile();
                    lockAllCards();
                    applyNameToUi();
                }
                if (tabName === 'team' && section === 'role_permissions') {
                    showTab('team', 'main');
                }
                toast('Settings saved successfully.');
            }).catch(function (error) {
                toast(error.message, 'error');
            });
        }
    });

    /* ------------------------------------------------------------------ *
     * Input / change listeners
     * ------------------------------------------------------------------ */
    document.addEventListener('input', function (e) {
        var el = e.target;
        if (el.matches && el.matches('[data-sync]')) { syncDisplayName(el); }
        if (el.id === 'hospital_public_name') { applyNameToUi(); }
        if (el.id === 'hospital_description') { updateCounter(); }
        if (el.id === 'br_description') { updateBranchCounter(); }
        if (el.id === 'br_display_name' && !formState.logo) {
            paintAvatar($('#br-logo-avatar'), null, el.value);
        }
        if (el.matches && el.matches('[data-validate]') && el.classList.contains('has-error')) {
            var rule = RULES[el.getAttribute('data-validate')];
            if (rule && el.value.trim() !== '' && rule.test(el.value)) { setError(el, ''); }
        }
        if (el.id === 'settings-search-input') { runSearch(el.value); }
        if (el.matches && el.matches('[data-team-search]')) { applyTeamFilters(teamPanelOf(el)); }
    });

    document.addEventListener('change', function (e) {
        var el = e.target;
        if (el.id === 'pref_lang' && window.HospitalSettingsI18n) {
            window.HospitalSettingsI18n.setLanguage(el.value);
        }
        if (el.id === 'pref_time') { refreshTimeDisplays(); }
        if (el.matches && el.matches('[data-filter-role], [data-filter-status]')) { applyTeamFilters(teamPanelOf(el)); }
        if (el.id === 'quite_mode') { syncQuietHours(); }
        // opening-hours: toggling a day re-renders its row (open <-> closed)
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
                readHours(box, model);          // keep other rows' edits
                model[i].open = el.checked;     // toggled row wins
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
            paintAvatar($('#logo-crop-preview'), url, nameForTarget(logoTarget));
        });
    });

    var docZone = $('#doc-file-input') ? $('#doc-file-input').closest('label') : null;
    bindDropzone(docZone, $('#doc-file-input'), function (file) {
        // var err = validateFile(file);
        var err = validateDocumentFile(file);
        showFileError('doc-error', err);
        var nameEl = $('#doc-file-name');
        if (err) { pendingDoc = null; if (nameEl) { nameEl.classList.add('hidden'); } return; }
        pendingDoc = file;
        if (nameEl) { nameEl.textContent = file.name; nameEl.classList.remove('hidden'); }
    });

    var saved = safeGet(STORAGE_KEY);
    showTab(saved && panelFor(saved) ? saved : 'profile');
    renderBranchList();
    fillBranchForm(null);
    setTeamTab('team');
    defaultRolePermissions = readControls($('.sub-view-screen[data-view-name="edit_role"]', panelFor('team')));
    loadSettings().catch(function (error) {
        toast(error.message, 'error');
    });
})();
