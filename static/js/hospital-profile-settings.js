/**
 * hospital-profile-settings.js
 * Profile-only functionality extracted from hospital-settings.js
 * for the Hospital Settings -> Profile page.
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

    var profilePanel = $('.settings-tab-panel[data-tab-panel="profile"]')
        || $('.sub-view-screen[data-view-name="main"]', root)
        || root;

    function locationOption(item, selectedName) {
        return '<option value="' + item.id + '"' + (item.name === selectedName ? ' selected' : '') + '>' + item.name + '</option>';
    }

    function locationSelectEditable(select) {
        var primaryLocation = select && select.closest('#hospital-primary-location');
        if (!primaryLocation) { return true; }
        var card = primaryLocation.closest('[data-edit-card]') || primaryLocation;
        return card.getAttribute('data-editing') === 'true';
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

    var MAX_FILE_BYTES = 2 * 1024 * 1024;
    var ALLOWED_TYPES = ['image/png', 'image/jpeg'];

    function esc(str) {
        return String(str).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function formatDocumentFileName(fileName) {
        var name = String(fileName || '').trim();
        if (!name) { return ''; }
        var dotIndex = name.lastIndexOf('.');
        if (dotIndex > 0) {
            name = name.slice(0, dotIndex);
        }
        name = name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
        return name ? name.charAt(0).toUpperCase() + name.slice(1) : '';
    }

    function logoInitials(name) {
        var words = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!words.length) { return 'H'; }
        if (words.length === 1) { return words[0].slice(0, 2).toUpperCase(); }
        return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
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
    var activeSessionsApi = root.getAttribute('data-active-sessions-url') || '/settings/api/active-sessions/';
    var revokeActiveSessionApi = root.getAttribute('data-revoke-active-session-url') || '/settings/api/active-sessions/revoke/';
    var documentPreviewTemplate = root.getAttribute('data-document-preview-template') || '/settings/api/hospital-settings/document/__PATH__';
    var csrfInput = $('input[name="csrfmiddlewaretoken"]', root) || $('input[name="csrfmiddlewaretoken"]');
    var csrfMeta = $('meta[name="csrf-token"]');
    var csrfToken = (csrfInput && csrfInput.value) || (csrfMeta && csrfMeta.content) || '';
    var serverState = null;
    var isSavingLogo = false;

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

    function renderActiveSessions(sessions) {
        var list = $('#active-session-list');
        var count = $('#session-count');
        if (!list) { return; }
        sessions = Array.isArray(sessions) ? sessions : [];
        if (count) { count.textContent = String(sessions.length); }
        if (!sessions.length) {
            list.innerHTML = '<p class="py-3 text-sm text-ashy-blue">No active sessions found.</p>';
            return;
        }
        list.innerHTML = sessions.map(function (session) {
            var action = session.is_current
                ? '<span class="text-xs sm:text-sm font-semibold text-primary-blue whitespace-nowrap">Current</span>'
                : '<button type="button" data-revoke-session="' + esc(session.id) + '" class="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50">Sign out</button>';
            return '<div class="flex items-center justify-between gap-3 py-3.5">' +
                '<div class="flex items-center gap-3.5 min-w-0">' +
                    '<div class="w-10 h-10 rounded-xl bg-light-blue-2 flex items-center justify-center shrink-0 text-primary-blue"><span class="material-symbols-outlined text-[20px]">devices</span></div>' +
                    '<div class="min-w-0"><p class="text-sm sm:text-base font-bold text-dark-black">' + esc(session.device || 'Unknown device') + '</p>' +
                    '<p class="text-xs sm:text-sm text-ashy-blue mt-0.5">Last active: ' + esc(session.last_active || 'Not recorded') + '</p></div>' +
                '</div>' + action + '</div>';
        }).join('');
    }

    function loadActiveSessions() {
        var list = $('#active-session-list');
        if (list) { list.textContent = 'Loading active sessions...'; }
        return requestJson(activeSessionsApi, { method: 'GET' })
            .then(function (result) {
                renderActiveSessions(result.sessions);
            })
            .catch(function (error) {
                if (list) {
                    list.innerHTML = '<p class="py-3 text-sm text-rose-600">Could not load active sessions. Use Refresh to try again.</p>';
                }
                toast(error.message, 'error');
            });
    }

    function revokeActiveSession(button) {
        if (!window.confirm('Sign out this device?')) { return; }
        button.disabled = true;
        requestJson(revokeActiveSessionApi, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id: button.getAttribute('data-revoke-session') })
        })
            .then(function () {
                toast('Device signed out.', 'success');
                return loadActiveSessions();
            })
            .catch(function (error) {
                button.disabled = false;
                toast(error.message, 'error');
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
                data[key] = el.value ? (el.options[el.selectedIndex].text || el.value) : '';
            } else {
                data[key] = el.value;
            }
        });
        return data;
    }

    /* ------------------------------------------------------------------ *
     * Profile hydration + documents
     * ------------------------------------------------------------------ */
    function renderPreviewLogo(logoPath, displayLabel) {
        var box = $('#preview-logo-avatar');
        if (!box) { return; }
        var showDefaultIcon = function () {
            box.className = 'w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-[#007bff] text-white flex items-center justify-center shrink-0 overflow-hidden';
            box.replaceChildren();
            var icon = document.createElement('span');
            icon.className = 'material-symbols-outlined text-[36px]';
            icon.textContent = 'domain';
            box.appendChild(icon);
        };
        var cleanPath = logoPath ? String(logoPath).trim() : '';
        if (!cleanPath) {
            showDefaultIcon();
            return;
        }
        box.className = 'w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden';
        box.replaceChildren();
        var img = document.createElement('img');
        img.src = fileUrl(cleanPath);
        img.alt = (displayLabel || 'Hospital') + ' logo';
        img.className = 'w-full h-full object-cover';
        img.addEventListener('error', showDefaultIcon);
        box.appendChild(img);
    }

    function renderPreviewWebsite(rawWebsite) {
        var el = $('#preview-website');
        if (!el) { return; }
        var urlText = rawWebsite ? String(rawWebsite).trim() : '';
        el.replaceChildren();
        if (!urlText) {
            var empty = document.createElement('span');
            empty.className = 'text-slate-400 font-medium';
            empty.textContent = 'Not provided';
            el.appendChild(empty);
            return;
        }
        var href = '';
        if (/^https?:\/\//i.test(urlText)) {
            href = urlText;
        } else if (!/^[a-z][a-z0-9+.-]*:/i.test(urlText)) {
            href = 'https://' + urlText.replace(/^\/+/, '');
        }
        if (!href) {
            el.textContent = urlText;
            return;
        }
        var link = document.createElement('a');
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'text-[#007bff] hover:underline break-all';
        link.textContent = urlText;
        el.appendChild(link);
    }

    function renderPreviewServices(profile) {
        var container = $('#preview-services');
        if (!container) { return; }

        var services = [];
        if (Array.isArray(profile.hospital_service_tags)) {
            services = profile.hospital_service_tags;
        } else if (profile.hospital_service) {
            services = [profile.hospital_service];
        }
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
        var latInput = document.getElementById('profile_latitude');
        var lngInput = document.getElementById('profile_longitude');
        if (latInput) { latInput.value = profile.latitude != null ? profile.latitude : ''; }
        if (lngInput) { lngInput.value = profile.longitude != null ? profile.longitude : ''; }
        syncPreviewMap(profile.latitude, profile.longitude);
        var primaryLocation = $('#hospital-primary-location');
        var locationPromise = Promise.resolve();
        if (primaryLocation) {
            locationPromise = applyLocationValues(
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
            verification.textContent = verified ? 'Verified' : (profile.verification_status_display || profile.verification_status || 'Verification pending');
            verification.classList.toggle('blue', verified);
            verification.classList.toggle('gray', !verified);
        }
        var identityName = $('#identity-hospital-name');
        var identityMeta = $('#identity-hospital-meta');
        var identityBadge = $('#identity-verification-badge');
        if (identityName) {
            identityName.textContent = profile.hospital_public_name || profile.hospital_display_name || 'Hospital';
        }
        if (identityMeta) {
            var identityLocation = [
                profile.address_area,
                profile.address_city,
                profile.address_state
            ].filter(Boolean).join(', ');
            identityMeta.textContent = [
                identityLocation,
                profile.owner_name
            ].filter(Boolean).join(' · ') || 'Hospital Admin';
        }
        if (identityBadge) {
            identityBadge.textContent = verified ? 'Verified'
                : (profile.verification_status_display || (profile.verification_status ? profile.verification_status.replace(/(^|\s)\S/g, function (part) { return part.toUpperCase(); }) : 'Pending'));
            identityBadge.classList.toggle('bg-veri', verified);
            identityBadge.classList.toggle('text-shazam-blue', verified);
            identityBadge.classList.toggle('bg-slate-100', !verified);
            identityBadge.classList.toggle('text-slate-500', !verified);
        }
        var join = function (keys) { return keys.map(function (key) { return profile[key] || ''; }).filter(Boolean).join(', '); };
        var previewLocation = $('#preview-location');
        var previewPhone = $('#preview-phone');
        var previewEmail = $('#preview-email');
        var previewWebsite = $('#preview-website');
        var previewDesc = $('#preview-description');
        var previewServices = $('#preview-services');
        var previewHours = $('#preview-hours');
        renderPreviewLogo(profile.hospital_logo_path, profile.hospital_public_name || profile.hospital_display_name || 'Hospital');
        if (previewLocation) { previewLocation.textContent = join(['address_area', 'address_city', 'address_state', 'address_pin']); }
        if (previewPhone) { previewPhone.textContent = profile.hospital_phone || ''; }
        if (previewEmail) { previewEmail.textContent = profile.hospital_email || ''; }
        if (previewWebsite) { renderPreviewWebsite(profile.hospital_website); }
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
        updateCounter();
        return locationPromise;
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

    function renderPreview(profile) {
        if (!profile) { return; }
        var join = function (keys) { return keys.map(function (key) { return profile[key] || ''; }).filter(Boolean).join(', '); };
        var previewName = $('#preview-name');
        var previewLocation = $('#preview-location');
        var previewPhone = $('#preview-phone');
        var previewEmail = $('#preview-email');
        var previewWebsite = $('#preview-website');
        var previewDesc = $('#preview-description');
        var previewServices = $('#preview-services');
        var previewHours = $('#preview-hours');
        if (previewName) { previewName.textContent = profile.hospital_public_name || profile.hospital_display_name || 'Hospital'; }
        renderPreviewLogo(profile.hospital_logo_path, profile.hospital_public_name || profile.hospital_display_name || 'Hospital');
        if (previewLocation) { previewLocation.textContent = join(['address_area', 'address_city', 'address_state', 'address_pin']); }
        if (previewPhone) { previewPhone.textContent = profile.hospital_phone || ''; }
        if (previewEmail) { previewEmail.textContent = profile.hospital_email || ''; }
        if (previewWebsite) { renderPreviewWebsite(profile.hospital_website); }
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
    }

    function hydrateSettings(state) {
        serverState = state;
        var rendered = renderProfile(state.profile || {});
        renderDocuments(state.documents || {});
        return Promise.resolve(rendered).then(function () {
            snapshotProfile();
            lockAllCards();
            return state;
        });
    }

    var inFlightLoadPromise = null;
    function loadSettings() {
        if (inFlightLoadPromise) {
            return inFlightLoadPromise;
        }
        inFlightLoadPromise = requestJson(settingsApi, { method: 'GET' })
            .then(function (state) {
                return hydrateSettings(state);
            })
            .finally(function () {
                inFlightLoadPromise = null;
            });
        return inFlightLoadPromise;
    }

    /* ------------------------------------------------------------------ *
     * Sub-views (main <-> public_preview)
     * ------------------------------------------------------------------ */
    function showSubview(view) {
        if (!root) { return; }
        var found = false;
        $$('.sub-view-screen', root).forEach(function (screen) {
            var match = screen.getAttribute('data-view-name') === view;
            screen.classList.toggle('hidden', !match);
            if (match) { found = true; }
        });
        if (!found) {
            var main = $('.sub-view-screen[data-view-name="main"]', root);
            if (main) { main.classList.remove('hidden'); }
        }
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
            var isOptional = input.id === 'legal_business_name';
            if (isOptional && value.trim() === '') {
                setError(input, '');
                return;
            }
            var ok = value.trim() !== '' && rule.test(value);
            setError(input, ok ? '' : (value.trim() === '' ? 'This field is required.' : rule.msg));
            if (!ok && !firstBad) { firstBad = input; }
        });
        return firstBad;
    }

    /* ------------------------------------------------------------------ *
     * Profile edit mode, sync, counter, discard
     * ------------------------------------------------------------------ */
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

    function syncDisplayName(source) {
        if (!source) { return; }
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
     * Logo upload / remove (Profile)
     * ------------------------------------------------------------------ */
    var pendingLogo = null;
    var currentLogo = null;

    function nameForProfile() {
        return ($('#hospital_public_name') || {}).value || 'Hospital';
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

    function resetLogoModal() {
        pendingLogo = null;
        showFileError('logo-error', '');
        var input = $('#logo-file-input');
        if (input) { input.value = ''; }
        paintAvatar($('#logo-crop-preview'), currentLogo, nameForProfile());
    }

    /* ------------------------------------------------------------------ *
     * Verification documents (add / replace)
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

    /* ------------------------------------------------------------------ *
     * Click delegation
     * ------------------------------------------------------------------ */
    document.addEventListener('click', function (e) {
        var t = e.target;

        var revokeSessionButton = t.closest('[data-revoke-session]');
        if (revokeSessionButton) {
            revokeActiveSession(revokeSessionButton);
            return;
        }
        if (t.closest('[data-refresh-sessions]')) {
            loadActiveSessions();
            return;
        }

        // --- modal close (button or backdrop)
        var closer = t.closest('[data-close-modal]');
        if (closer) {
            var closeId = closer.getAttribute('data-close-modal');
            closeModal(closeId);
            afterModalClosed(closeId);
            var returnModal = closer.getAttribute('data-return-modal');
            if (returnModal) { openModal(returnModal); }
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
            if (modalId === 'modal-active-sessions') {
                loadActiveSessions();
            }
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
                openPinLocationMap();
            }
            if (modalId === 'modal-upload-logo') { resetLogoModal(); }
            if (modalId === 'modal-account-verification') {
                var phoneField = $('#hospital_phone') || $('#contact_phone');
                var emailField = $('#hospital_email') || $('#contact_email');
                var verMobile = $('#verification-mobile');
                var verEmail = $('#verification-email');
                if (verMobile && phoneField && phoneField.value.trim()) {
                    var digits = phoneField.value.trim().replace(/\s+/g, '');
                    var tail = digits.slice(-5);
                    verMobile.textContent = '+91 ........' + tail + ' Verified';
                }
                if (verEmail && emailField && emailField.value.trim()) {
                    verEmail.textContent = 'Verified';
                }
            }
            openModal(modalId);
            return;
        }

        // --- sub-view navigation (Public Profile Preview)
        var nav = t.closest('[data-nav-tab][data-nav-subview]');
        if (nav) {
            if (nav.id === 'open-public-profile-preview') { return; }
            var subview = nav.getAttribute('data-nav-subview');
            if (subview === 'public_preview') {
                loadSettings()
                    .then(function () {
                        showSubview(subview);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                    })
                    .catch(function (error) {
                        toast(error.message || 'Could not load the public profile preview.', 'error');
                    });
            } else {
                showSubview(subview);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
            return;
        }

        var back = t.closest('[data-back-tab]');
        if (back) {
            showSubview(back.getAttribute('data-back-subview') || 'main');
            window.scrollTo({ top: 0, behavior: 'smooth' });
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
                setCardEditing(card, false);
                var pageInvalid = validateWithin(profilePanel);
                if (!pageInvalid) {
                    var cardSaveData = readControls(profilePanel);
                    saveSection('profile', cardSaveData).then(function () {
                        return loadSettings();
                    }).then(function () {
                        applyNameToUi();
                        toast('Settings saved successfully.');
                    }).catch(function (error) {
                        toast(error.message, 'error');
                    });
                }
                return;
            }
            setCardEditing(card, true);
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

        // --- logo save / remove
        if (t.closest('#btn-save-logo')) {
            if (isSavingLogo) { return; }
            if (!pendingLogo) { showFileError('logo-error', 'Choose an image first.'); return; }
            var saveLogoBtn = $('#btn-save-logo');
            var originalLogoBtnText = saveLogoBtn ? saveLogoBtn.textContent : 'Save Logo';
            isSavingLogo = true;
            if (saveLogoBtn) {
                saveLogoBtn.disabled = true;
                saveLogoBtn.textContent = 'Saving...';
            }
            var logoForm = new FormData();
            logoForm.append('file', pendingLogo);
            logoForm.append('upload_type', 'hospital_document');
            logoForm.append('doc_type', 'hospital_logo');
            requestJson(settingsUploadApi, { method: 'POST', body: logoForm }).then(function (result) {
                var newLogoPath = (result && (result.hospital_logo_path || result.path)) || '';
                if (newLogoPath) {
                    currentLogo = newLogoPath;
                    if (serverState && serverState.profile) {
                        serverState.profile.hospital_logo_path = newLogoPath;
                    }
                    paintAvatar($('#logo-avatar'), currentLogo, nameForProfile());
                    paintAvatar($('#identity-avatar'), currentLogo, nameForProfile());
                    renderPreviewLogo(currentLogo, nameForProfile());
                    syncSidebarLogo(currentLogo, nameForProfile());
                }
                closeModal('modal-upload-logo');
                pendingLogo = null;
                var logoInput = $('#logo-file-input');
                if (logoInput) { logoInput.value = ''; }
                toast('Hospital logo saved.');
            }).catch(function (error) {
                toast(error.message, 'error');
            }).then(function () {
                isSavingLogo = false;
                if (saveLogoBtn) {
                    saveLogoBtn.disabled = false;
                    saveLogoBtn.textContent = originalLogoBtnText;
                }
            });
            return;
        }
        if (t.closest('#btn-confirm-remove-logo')) {
            requestJson(settingsApi, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'remove_logo' })
            }).then(function () {
                currentLogo = null;
                if (serverState && serverState.profile) {
                    serverState.profile.hospital_logo_path = '';
                }
                paintAvatar($('#logo-avatar'), null, nameForProfile());
                paintAvatar($('#identity-avatar'), null, nameForProfile());
                renderPreviewLogo(null, nameForProfile());
                syncSidebarLogo(null, nameForProfile());
                closeModal('modal-remove-logo');
                toast('Hospital logo removed.', 'info');
            }).catch(function (error) { toast(error.message, 'error'); });
            return;
        }

        // --- documents replace / upload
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
            documentForm.append('file', pendingDoc);
            documentForm.append('upload_type', 'hospital_document');
            documentForm.append('doc_type', docTarget);
            requestJson(settingsUploadApi, { method: 'POST', body: documentForm }).then(function () {
                return loadSettings();
            }).then(function () {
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

        // --- account deletion request
        if (t.closest('#btn-confirm-delete-request')) {
            closeModal('modal-delete-account');
            toast('No deletion request was submitted. Contact your hospital administrator to request account closure.', 'info');
            return;
        }

        // --- share profile link
        var action = t.closest('[data-action]');
        if (action) {
            if (action.getAttribute('data-action') === 'share-profile') {
                var url = window.location.href;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url).then(
                        function () { toast('Profile link copied.'); },
                        function () { toast('Could not copy the link.', 'error'); }
                    );
                } else {
                    toast('Copying is not supported in this browser.', 'error');
                }
            }
            return;
        }

        // --- save profile
        var saveBtn = t.closest('.action-save-settings');
        if (saveBtn) {
            var screen = saveBtn.closest('.sub-view-screen') || profilePanel;
            var invalid = screen ? validateWithin(screen) : null;
            if (invalid) {
                invalid.focus();
                toast('Please fix the highlighted fields.', 'error');
                return;
            }
            var sectionData = readControls(profilePanel);
            saveSection('profile', sectionData).then(function () {
                return loadSettings();
            }).then(function () {
                applyNameToUi();
                toast('Settings saved successfully.');
            }).catch(function (error) {
                toast(error.message, 'error');
            });
        }
    });

    /* ------------------------------------------------------------------ *
     * Input / keydown listeners
     * ------------------------------------------------------------------ */
    document.addEventListener('input', function (e) {
        var el = e.target;
        if (el.matches && el.matches('[data-sync]')) { syncDisplayName(el); }
        if (el.id === 'hospital_public_name') { applyNameToUi(); }
        if (el.id === 'hospital_description') { updateCounter(); }
        if (el.matches && el.matches('[data-validate]') && el.classList.contains('has-error')) {
            var rule = RULES[el.getAttribute('data-validate')];
            if (rule && el.value.trim() !== '' && rule.test(el.value)) { setError(el, ''); }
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
            paintAvatar($('#logo-crop-preview'), url, nameForProfile());
        });
    });

    var docZone = $('#doc-file-input') ? $('#doc-file-input').closest('label') : null;
    bindDropzone(docZone, $('#doc-file-input'), function (file) {
        var err = validateFile(file);
        showFileError('doc-error', err);
        var nameEl = $('#doc-file-name');
        if (err) { pendingDoc = null; if (nameEl) { nameEl.classList.add('hidden'); } return; }
        pendingDoc = file;
        if (nameEl) {
            nameEl.textContent = formatDocumentFileName(file.name);
            nameEl.title = file.name;
            nameEl.classList.add('max-w-full', 'break-words', 'text-left');
            nameEl.classList.remove('hidden');
        }
    });

    var previewButton = $('#open-public-profile-preview');
    if (previewButton) {
        previewButton.addEventListener('click', function () {
            if (serverState && serverState.profile) {
                renderPreview(serverState.profile);
                showSubview('public_preview');
                window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }
            if (previewButton.disabled) { return; }
            previewButton.disabled = true;
            var labelEl = previewButton.querySelector('span:last-child');
            var origLabel = labelEl ? labelEl.textContent : '';
            if (labelEl) { labelEl.textContent = 'Loading...'; }
            loadSettings()
                .then(function () {
                    if (serverState && serverState.profile) {
                        renderPreview(serverState.profile);
                    }
                    showSubview('public_preview');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                })
                .catch(function (error) {
                    toast(error.message || 'Could not load the public profile preview.', 'error');
                })
                .finally(function () {
                    previewButton.disabled = false;
                    if (labelEl && origLabel) { labelEl.textContent = origLabel; }
                });
        });
    }

    /* ------------------------------------------------------------------ *
     * Live Map Preview & GPS Pin Location (Leaflet + Esri World Street)
     * ------------------------------------------------------------------ */
    var TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
    var TILE_ATTR = 'Tiles &copy; Esri';
    var DEFAULT_MAP_CENTER = [20.5937, 78.9629];
    var previewMap = null;
    var previewMarker = null;
    var modalMap = null;
    var modalMarker = null;
    var pendingPinCoords = null;

    function parseCoordPair(latVal, lngVal) {
        if (latVal === '' || latVal == null || lngVal === '' || lngVal == null) { return null; }
        var lat = Number(latVal);
        var lng = Number(lngVal);
        if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) { return null; }
        return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
    }

    function attachTileHandlers(layer, loadingEl, errorEl) {
        if (!layer) { return; }
        var tileErrors = 0;
        layer.on('loading', function () {
            tileErrors = 0;
            if (loadingEl) { loadingEl.classList.remove('hidden'); }
            if (errorEl) { errorEl.classList.add('hidden'); errorEl.textContent = ''; }
        });
        layer.on('load', function () {
            if (loadingEl) { loadingEl.classList.add('hidden'); }
        });
        layer.on('tileerror', function () {
            tileErrors += 1;
            if (loadingEl) { loadingEl.classList.add('hidden'); }
            if (errorEl && tileErrors >= 2) {
                errorEl.textContent = 'Unable to load map tiles right now. Check your internet connection.';
                errorEl.classList.remove('hidden');
            }
        });
    }

    function syncPreviewMap(latVal, lngVal) {
        var canvas = $('#profile-map-canvas');
        var coordsBadge = $('#profile-map-coords');
        var loadingEl = $('#profile-map-loading');
        var errorEl = $('#profile-map-error');
        if (!canvas || typeof window.L === 'undefined') { return; }

        var pair = parseCoordPair(latVal, lngVal);
        var center = pair || DEFAULT_MAP_CENTER;
        var zoom = pair ? 15 : 4;

        if (!previewMap) {
            previewMap = window.L.map(canvas, { zoomControl: true }).setView(center, zoom);
            var layer = window.L.tileLayer(TILE_URL, { maxNativeZoom: 16, maxZoom: 19, attribution: TILE_ATTR }).addTo(previewMap);
            attachTileHandlers(layer, loadingEl, errorEl);
        } else {
            previewMap.setView(center, zoom);
        }

        if (pair) {
            if (!previewMarker) {
                previewMarker = window.L.marker(pair).addTo(previewMap);
            } else {
                previewMarker.setLatLng(pair);
            }
            if (coordsBadge) {
                coordsBadge.textContent = 'Pinned: ' + pair[0].toFixed(6) + ', ' + pair[1].toFixed(6);
            }
        } else {
            if (previewMarker) {
                previewMap.removeLayer(previewMarker);
                previewMarker = null;
            }
            if (coordsBadge) {
                coordsBadge.textContent = 'Click Pin location to set GPS coordinates';
            }
        }
        setTimeout(function () { if (previewMap) { previewMap.invalidateSize(); } }, 120);
    }

    function setModalStatus(message, isError) {
        var el = $('#modal-pin-status');
        if (!el) { return; }
        if (!message) {
            el.classList.add('hidden');
            el.textContent = '';
            return;
        }
        el.textContent = message;
        el.className = 'mt-2 text-xs font-medium rounded-lg px-3 py-2 ' + (isError ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-blue-50 text-blue-700 border border-blue-200');
        el.classList.remove('hidden');
    }

    function updateModalMarker(lat, lng, recenter) {
        var roundedLat = Number(Number(lat).toFixed(6));
        var roundedLng = Number(Number(lng).toFixed(6));
        pendingPinCoords = [roundedLat, roundedLng];
        var label = $('#modal-pin-coords');
        if (label) {
            label.textContent = 'Selected: ' + roundedLat.toFixed(6) + ', ' + roundedLng.toFixed(6);
        }
        if (!modalMap) { return; }
        if (!modalMarker) {
            modalMarker = window.L.marker(pendingPinCoords, { draggable: true }).addTo(modalMap);
            modalMarker.on('dragend', function () {
                var pos = modalMarker.getLatLng();
                updateModalMarker(pos.lat, pos.lng, false);
                setModalStatus('Marker moved. Click Save Location to persist.', false);
            });
        } else {
            modalMarker.setLatLng(pendingPinCoords);
        }
        if (recenter) {
            modalMap.setView(pendingPinCoords, 16);
        }
    }

    function requestGpsForModal() {
        var loadingEl = $('#modal-map-loading');
        if (!navigator.geolocation) {
            setModalStatus('Geolocation is not supported by this browser. Drag or click on the map to pin manually.', true);
            return;
        }
        if (loadingEl) { loadingEl.classList.remove('hidden'); }
        setModalStatus('Requesting browser GPS location...', false);
        navigator.geolocation.getCurrentPosition(
            function (pos) {
                if (loadingEl) { loadingEl.classList.add('hidden'); }
                updateModalMarker(pos.coords.latitude, pos.coords.longitude, true);
                setModalStatus('GPS location detected. Adjust the pin if needed and click Save Location.', false);
            },
            function (err) {
                if (loadingEl) { loadingEl.classList.add('hidden'); }
                var msg = err && err.code === 1
                    ? 'Location permission denied. You can drag or click on the map to select your hospital location manually.'
                    : err && err.code === 3
                        ? 'Location request timed out. Try again or place the pin manually.'
                        : 'Current GPS location is unavailable. Place the pin manually on the map.';
                setModalStatus(msg, true);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    }

    function openPinLocationMap() {
        var canvas = $('#modal-pin-map-canvas');
        var loadingEl = $('#modal-map-loading');
        if (!canvas || typeof window.L === 'undefined') {
            setModalStatus('Map library failed to load. Please refresh the page.', true);
            return;
        }
        var latInput = $('#profile_latitude');
        var lngInput = $('#profile_longitude');
        var savedPair = parseCoordPair(latInput && latInput.value, lngInput && lngInput.value);
        var center = savedPair || DEFAULT_MAP_CENTER;
        var zoom = savedPair ? 15 : 4;

        setTimeout(function () {
            if (!modalMap) {
                modalMap = window.L.map(canvas, { zoomControl: true }).setView(center, zoom);
                var layer = window.L.tileLayer(TILE_URL, { maxNativeZoom: 16, maxZoom: 19, attribution: TILE_ATTR }).addTo(modalMap);
                attachTileHandlers(layer, loadingEl, null);
                modalMap.on('click', function (ev) {
                    updateModalMarker(ev.latlng.lat, ev.latlng.lng, false);
                    setModalStatus('Pin placed. Click Save Location to persist.', false);
                });
            } else {
                modalMap.invalidateSize();
                modalMap.setView(center, zoom);
            }
            if (savedPair) {
                updateModalMarker(savedPair[0], savedPair[1], true);
            } else {
                pendingPinCoords = null;
                var label = $('#modal-pin-coords');
                if (label) { label.textContent = 'Coordinates: Not selected'; }
            }
            requestGpsForModal();
        }, 120);
    }

    var gpsBtn = $('#btn-use-current-gps');
    if (gpsBtn) {
        gpsBtn.addEventListener('click', function () { requestGpsForModal(); });
    }

    var confirmPinBtn = $('#btn-confirm-pin-location');
    if (confirmPinBtn) {
        confirmPinBtn.addEventListener('click', function () {
            if (!pendingPinCoords) {
                setModalStatus('Please select a location on the map or allow GPS first.', true);
                return;
            }
            if (confirmPinBtn.disabled) { return; }
            var origText = confirmPinBtn.textContent;
            confirmPinBtn.disabled = true;
            confirmPinBtn.textContent = 'Saving...';

            var latInput = $('#profile_latitude');
            var lngInput = $('#profile_longitude');
            if (latInput) { latInput.value = String(pendingPinCoords[0]); }
            if (lngInput) { lngInput.value = String(pendingPinCoords[1]); }

            var sectionData = readControls(profilePanel);
            sectionData.latitude = pendingPinCoords[0];
            sectionData.longitude = pendingPinCoords[1];

            saveSection('profile', sectionData).then(function () {
                return loadSettings();
            }).then(function () {
                closeModal('modal-pin-location');
                toast('Hospital map location saved.');
            }).catch(function (error) {
                setModalStatus((error && error.message) ? error.message : 'Failed to save location.', true);
            }).finally(function () {
                confirmPinBtn.disabled = false;
                confirmPinBtn.textContent = origText;
            });
        });
    }

    loadSettings().catch(function (error) {
        toast(error.message, 'error');
    });
    loadActiveSessions();
})();
