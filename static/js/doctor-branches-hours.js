/**
 * doctor-branches-hours.js
 * Practice Locations list, Add/Edit Practice Location modal, and Operating Hours modal
 * for Doctor Settings -> Practice Location & Hours (Branches & Hours).
 */
(function () {
    'use strict';

    var STORAGE_KEY = 'doctor_settings_practice_locations_v1';

    var listEl = document.getElementById('practice-location-list');
    var form = document.getElementById('practice-location-form');
    var formTitle = document.getElementById('practice-loc-form-title');
    var submitBtn = document.getElementById('btn-submit-location');
    var formError = document.getElementById('pl-form-error');
    var addLocationBtn = document.getElementById('btn-add-branch');
    var backBtn = document.getElementById('btn-practice-back');
    var savePageBtn = document.getElementById('btn-practice-save');

    if (!listEl) { return; }

    var DEFAULT_LOCATIONS = [
        {
            id: 'loc-1',
            name: 'Apollo City Clinic',
            address: 'Andheri East Mumbai | Clinic',
            pin: '',
            fullAddress: '',
            badge: 'Primary',
            hours: {
                wdOpen: true,
                wdSlot1From: '09:00',
                wdSlot1To: '13:00',
                wdSlot2From: '16:00',
                wdSlot2To: '20:00',
                sunOpen: false,
                sunFrom: '09:00',
                sunTo: '13:00'
            }
        },
        {
            id: 'loc-2',
            name: 'Apollo Wellness Center',
            address: 'Andheri East Mumbai | Clinic',
            pin: '',
            fullAddress: '',
            badge: 'Secondary',
            hours: {
                wdOpen: true,
                wdSlot1From: '09:00',
                wdSlot1To: '13:00',
                wdSlot2From: '16:00',
                wdSlot2To: '20:00',
                sunOpen: false,
                sunFrom: '09:00',
                sunTo: '13:00'
            }
        }
    ];

    function escapeHtml(str) {
        return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function to12Hour(hhmm) {
        var parts = String(hhmm || '09:00').split(':');
        var h = parseInt(parts[0], 10);
        var m = parts[1] || '00';
        if (isNaN(h)) { h = 9; }
        var ap = h >= 12 ? 'PM' : 'AM';
        return (h % 12 || 12) + ':' + m + ' ' + ap;
    }

    function notify(message, type) {
        if (window.toastr) {
            if (type === 'error') { window.toastr.error(message); }
            else if (type === 'info') { window.toastr.info(message); }
            else { window.toastr.success(message); }
            return;
        }
        var toast = document.getElementById('settings-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'settings-toast';
            toast.setAttribute('role', 'status');
            toast.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-[1100] max-w-[90vw] px-[18px] py-2.5 rounded-[10px] shadow-lg text-sm font-semibold text-white transition-opacity duration-200';
            document.body.appendChild(toast);
        }
        toast.classList.remove('bg-emerald-600', 'bg-rose-600', 'bg-slate-800');
        toast.classList.add(type === 'error' ? 'bg-rose-600' : type === 'info' ? 'bg-slate-800' : 'bg-emerald-600');
        toast.textContent = message;
        toast.style.opacity = '1';
        clearTimeout(toast._timer);
        toast._timer = setTimeout(function () { toast.style.opacity = '0'; }, 2600);
    }

    function readLocations() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            var parsed = raw ? JSON.parse(raw) : null;
            if (Array.isArray(parsed) && parsed.length) { return parsed; }
        } catch (e) {}
        return JSON.parse(JSON.stringify(DEFAULT_LOCATIONS));
    }

    function writeLocations(items) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
        } catch (e) {}
    }

    function openModal(id) {
        var modal = document.getElementById(id);
        if (!modal) { return; }
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    function closeModal(id) {
        var modal = document.getElementById(id);
        if (!modal) { return; }
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    function formatLocationHoursSummary(h) {
        var wdText = h.wdOpen
            ? 'Mon - Sat ' + to12Hour(h.wdSlot1From) + ' - ' + to12Hour(h.wdSlot1To) + ' | ' + to12Hour(h.wdSlot2From) + ' - ' + to12Hour(h.wdSlot2To)
            : 'Mon - Sat Closed';
        var sunText = h.sunOpen
            ? 'Sun ' + to12Hour(h.sunFrom) + ' - ' + to12Hour(h.sunTo)
            : 'Sun Closed';
        return wdText + ' ' + sunText;
    }

    var locations = readLocations();
    var editingLocId = null;
    var activeHoursLocId = null;
    var draftHours = null;

    function renderLocations() {
        listEl.innerHTML = locations.map(function (loc) {
            var addrLine = escapeHtml(loc.address || '') + (loc.pin ? ' ' + escapeHtml(loc.pin) : '');
            return (
                '<div class="border border-kyc-medium-gray rounded-2xl p-4 sm:p-5 bg-white" data-location-card data-location-id="' + escapeHtml(loc.id) + '">' +
                    '<div class="flex items-start justify-between gap-3">' +
                        '<div class="flex items-start gap-3.5 min-w-0">' +
                            '<span class="w-10 h-10 rounded-full bg-light-blue-2 text-primary-blue flex items-center justify-center shrink-0">' +
                                '<span class="material-symbols-outlined text-[20px]">location_on</span>' +
                            '</span>' +
                            '<div class="min-w-0">' +
                                '<h4 class="heading-16 font-bold text-dark-black truncate" data-loc-name>' + escapeHtml(loc.name) + '</h4>' +
                                '<p class="heading-13 text-ashy-blue mt-0.5" data-loc-address>' + addrLine + '</p>' +
                                '<p class="heading-12 text-ashy-blue mt-1.5 flex items-center gap-1.5 flex-wrap" data-loc-hours>' +
                                    '<span class="material-symbols-outlined text-[16px] text-ashy-blue">schedule</span>' +
                                    '<span data-loc-hours-text>' + escapeHtml(formatLocationHoursSummary(loc.hours)) + '</span>' +
                                '</p>' +
                            '</div>' +
                        '</div>' +
                        '<span class="inline-flex items-center px-3 py-1 rounded-md text-xs font-semibold bg-light-blue-2 text-primary-blue shrink-0" data-loc-badge>' + escapeHtml(loc.badge || 'Secondary') + '</span>' +
                    '</div>' +
                    '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">' +
                        '<button type="button" class="action-edit-location w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-primary-blue bg-white text-primary-blue text-sm font-medium hover:bg-light-blue-2 transition cursor-pointer" data-location-id="' + escapeHtml(loc.id) + '">' +
                            '<span class="material-symbols-outlined text-[18px]">edit_square</span>' +
                            '<span>Edit details</span>' +
                        '</button>' +
                        '<button type="button" class="action-open-hours w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-primary-blue bg-white text-primary-blue text-sm font-medium hover:bg-light-blue-2 transition cursor-pointer" data-location-id="' + escapeHtml(loc.id) + '">' +
                            '<span class="material-symbols-outlined text-[18px]">schedule</span>' +
                            '<span>Operating hours</span>' +
                        '</button>' +
                    '</div>' +
                '</div>'
            );
        }).join('');
    }

    /* ------------------------------------------------------------------ *
     * Operating Hours Modal
     * ------------------------------------------------------------------ */
    function refreshOperatingHoursDisplay() {
        if (!draftHours) { return; }
        var wdPill = document.getElementById('op-weekday-pill');
        var wdDisp = document.getElementById('op-weekday-display');
        var sunPill = document.getElementById('op-sunday-pill');
        var sunDisp = document.getElementById('op-sunday-display');
        var sunText = document.getElementById('op-sun-text');

        if (wdPill) {
            wdPill.textContent = draftHours.wdOpen ? 'Open' : 'Closed';
            wdPill.className = draftHours.wdOpen
                ? 'inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-light-blue-2 text-primary-blue'
                : 'inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-rose-100 text-rose-500';
        }
        if (wdDisp) {
            if (draftHours.wdOpen) {
                wdDisp.className = 'flex-1 bg-light-sky-blue/70 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-4 text-xs sm:text-sm font-semibold text-dark-black';
                wdDisp.innerHTML =
                    '<span class="inline-flex items-center gap-1.5"><span class="material-symbols-outlined text-[17px] text-dark-black">schedule</span><span>' + escapeHtml(to12Hour(draftHours.wdSlot1From)) + ' - ' + escapeHtml(to12Hour(draftHours.wdSlot1To)) + '</span></span>' +
                    '<span class="inline-flex items-center gap-1.5"><span class="material-symbols-outlined text-[17px] text-dark-black">schedule</span><span>' + escapeHtml(to12Hour(draftHours.wdSlot2From)) + ' - ' + escapeHtml(to12Hour(draftHours.wdSlot2To)) + '</span></span>';
            } else {
                wdDisp.className = 'flex-1 bg-rose-100/80 text-rose-500 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold';
                wdDisp.innerHTML = '<span class="material-symbols-outlined text-[18px]">block</span><span>Closed</span>';
            }
        }

        if (sunPill) {
            sunPill.textContent = draftHours.sunOpen ? 'Open' : 'Closed';
            sunPill.className = draftHours.sunOpen
                ? 'inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-light-blue-2 text-primary-blue'
                : 'inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-rose-100 text-rose-500';
        }
        if (sunDisp && sunText) {
            var sunIcon = sunDisp.querySelector('.material-symbols-outlined');
            if (draftHours.sunOpen) {
                sunDisp.className = 'flex-1 bg-light-sky-blue/70 text-dark-black rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold';
                if (sunIcon) { sunIcon.textContent = 'schedule'; }
                sunText.textContent = to12Hour(draftHours.sunFrom) + ' - ' + to12Hour(draftHours.sunTo);
            } else {
                sunDisp.className = 'flex-1 bg-rose-100/80 text-rose-500 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold';
                if (sunIcon) { sunIcon.textContent = 'block'; }
                sunText.textContent = to12Hour(draftHours.sunFrom) + ' - ' + to12Hour(draftHours.sunTo);
            }
        }
    }

    function openOperatingHoursModal(loc) {
        activeHoursLocId = loc.id;
        draftHours = Object.assign({}, loc.hours);

        var nameEl = document.getElementById('op-hours-clinic-name');
        var addrEl = document.getElementById('op-hours-clinic-addr');
        if (nameEl) { nameEl.textContent = loc.name || ''; }
        if (addrEl) { addrEl.textContent = loc.address || ''; }

        document.getElementById('op_wd_s1_from').value = draftHours.wdSlot1From;
        document.getElementById('op_wd_s1_to').value = draftHours.wdSlot1To;
        document.getElementById('op_wd_s2_from').value = draftHours.wdSlot2From;
        document.getElementById('op_wd_s2_to').value = draftHours.wdSlot2To;

        var sunCheck = document.getElementById('op_sun_open');
        var sunFrom = document.getElementById('op_sun_from');
        var sunTo = document.getElementById('op_sun_to');
        sunCheck.checked = !!draftHours.sunOpen;
        sunFrom.value = draftHours.sunFrom;
        sunTo.value = draftHours.sunTo;
        sunFrom.disabled = !draftHours.sunOpen;
        sunTo.disabled = !draftHours.sunOpen;

        var wdEditor = document.getElementById('op-weekday-editor');
        var sunEditor = document.getElementById('op-sunday-editor');
        if (wdEditor) { wdEditor.classList.add('hidden'); }
        if (sunEditor) { sunEditor.classList.add('hidden'); }

        refreshOperatingHoursDisplay();
        openModal('modal-operating-hours');
    }

    /* ------------------------------------------------------------------ *
     * Add / Edit Practice Location Modal
     * ------------------------------------------------------------------ */
    function clearFormError() {
        if (formError) {
            formError.textContent = '';
            formError.classList.add('hidden');
        }
    }

    function openAddLocationModal() {
        editingLocId = null;
        if (form) { form.reset(); }
        clearFormError();
        if (formTitle) { formTitle.textContent = 'Add Practice Location'; }
        if (submitBtn) { submitBtn.textContent = 'Add Location'; }
        openModal('modal-practice-location');
    }

    function openEditLocationModal(loc) {
        editingLocId = loc.id;
        clearFormError();
        document.getElementById('pl_name').value = loc.name || '';
        document.getElementById('pl_address').value = loc.address || '';
        document.getElementById('pl_pin').value = loc.pin || '';
        document.getElementById('pl_full_address').value = loc.fullAddress || '';
        if (formTitle) { formTitle.textContent = 'Edit Practice Location'; }
        if (submitBtn) { submitBtn.textContent = 'Save Location'; }
        openModal('modal-practice-location');
    }

    /* ------------------------------------------------------------------ *
     * Event Listeners
     * ------------------------------------------------------------------ */
    if (addLocationBtn) {
        addLocationBtn.addEventListener('click', openAddLocationModal);
    }

    listEl.addEventListener('click', function (e) {
        var editBtn = e.target.closest('.action-edit-location');
        if (editBtn) {
            var editId = editBtn.getAttribute('data-location-id');
            var editLoc = locations.find(function (l) { return l.id === editId; });
            if (editLoc) { openEditLocationModal(editLoc); }
            return;
        }
        var hoursBtn = e.target.closest('.action-open-hours');
        if (hoursBtn) {
            var hoursId = hoursBtn.getAttribute('data-location-id');
            var hoursLoc = locations.find(function (l) { return l.id === hoursId; });
            if (hoursLoc) { openOperatingHoursModal(hoursLoc); }
        }
    });

    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            clearFormError();
            var name = (document.getElementById('pl_name').value || '').trim();
            var address = (document.getElementById('pl_address').value || '').trim();
            var pin = (document.getElementById('pl_pin').value || '').trim();
            var fullAddress = (document.getElementById('pl_full_address').value || '').trim();

            if (!name || !address) {
                if (formError) {
                    formError.textContent = 'Please enter a location name and address.';
                    formError.classList.remove('hidden');
                }
                return;
            }
            if (pin && !/^\d{6}$/.test(pin)) {
                if (formError) {
                    formError.textContent = 'Enter a valid 6-digit PIN code.';
                    formError.classList.remove('hidden');
                }
                return;
            }

            if (editingLocId) {
                var idx = locations.findIndex(function (l) { return l.id === editingLocId; });
                if (idx !== -1) {
                    locations[idx] = Object.assign({}, locations[idx], {
                        name: name,
                        address: address,
                        pin: pin,
                        fullAddress: fullAddress
                    });
                }
                notify('Practice location "' + name + '" updated.');
            } else {
                locations.push({
                    id: 'loc-' + Date.now(),
                    name: name,
                    address: address,
                    pin: pin,
                    fullAddress: fullAddress,
                    badge: locations.length === 0 ? 'Primary' : 'Secondary',
                    hours: {
                        wdOpen: true,
                        wdSlot1From: '09:00',
                        wdSlot1To: '13:00',
                        wdSlot2From: '16:00',
                        wdSlot2To: '20:00',
                        sunOpen: false,
                        sunFrom: '09:00',
                        sunTo: '13:00'
                    }
                });
                notify('Practice location "' + name + '" added.');
            }

            writeLocations(locations);
            renderLocations();
            closeModal('modal-practice-location');
        });
    }

    var toggleWdCollapse = document.getElementById('op-toggle-weekday-collapse');
    if (toggleWdCollapse) {
        toggleWdCollapse.addEventListener('click', function () {
            var body = document.getElementById('op-weekday-body');
            var chev = document.getElementById('op-weekday-chevron');
            if (body) { body.classList.toggle('hidden'); }
            if (chev) { chev.classList.toggle('rotate-180'); }
        });
    }

    var toggleSunCollapse = document.getElementById('op-toggle-sunday-collapse');
    if (toggleSunCollapse) {
        toggleSunCollapse.addEventListener('click', function () {
            var body = document.getElementById('op-sunday-body');
            var chev = document.getElementById('op-sunday-chevron');
            if (body) { body.classList.toggle('hidden'); }
            if (chev) { chev.classList.toggle('rotate-180'); }
        });
    }

    var editWdBtn = document.getElementById('op-edit-weekday-btn');
    if (editWdBtn) {
        editWdBtn.addEventListener('click', function () {
            if (draftHours && !draftHours.wdOpen) {
                draftHours.wdOpen = true;
                refreshOperatingHoursDisplay();
            }
            var ed = document.getElementById('op-weekday-editor');
            if (ed) { ed.classList.toggle('hidden'); }
        });
    }

    var clearWdBtn = document.getElementById('op-clear-weekday-btn');
    if (clearWdBtn) {
        clearWdBtn.addEventListener('click', function () {
            if (!draftHours) { return; }
            draftHours.wdOpen = !draftHours.wdOpen;
            if (!draftHours.wdOpen) {
                var ed = document.getElementById('op-weekday-editor');
                if (ed) { ed.classList.add('hidden'); }
            }
            refreshOperatingHoursDisplay();
            notify(draftHours.wdOpen ? 'Mon–Sat marked Open.' : 'Mon–Sat marked Closed.', 'info');
        });
    }

    ['op_wd_s1_from', 'op_wd_s1_to', 'op_wd_s2_from', 'op_wd_s2_to'].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) { return; }
        el.addEventListener('change', function () {
            if (!draftHours) { return; }
            if (id === 'op_wd_s1_from') { draftHours.wdSlot1From = el.value; }
            if (id === 'op_wd_s1_to') { draftHours.wdSlot1To = el.value; }
            if (id === 'op_wd_s2_from') { draftHours.wdSlot2From = el.value; }
            if (id === 'op_wd_s2_to') { draftHours.wdSlot2To = el.value; }
            refreshOperatingHoursDisplay();
        });
    });

    var editSunBtn = document.getElementById('op-edit-sunday-btn');
    if (editSunBtn) {
        editSunBtn.addEventListener('click', function () {
            var ed = document.getElementById('op-sunday-editor');
            if (ed) { ed.classList.toggle('hidden'); }
        });
    }

    var sunOpenCheck = document.getElementById('op_sun_open');
    if (sunOpenCheck) {
        sunOpenCheck.addEventListener('change', function () {
            if (!draftHours) { return; }
            draftHours.sunOpen = sunOpenCheck.checked;
            document.getElementById('op_sun_from').disabled = !draftHours.sunOpen;
            document.getElementById('op_sun_to').disabled = !draftHours.sunOpen;
            refreshOperatingHoursDisplay();
        });
    }

    ['op_sun_from', 'op_sun_to'].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) { return; }
        el.addEventListener('change', function () {
            if (!draftHours) { return; }
            if (id === 'op_sun_from') { draftHours.sunFrom = el.value; }
            if (id === 'op_sun_to') { draftHours.sunTo = el.value; }
            refreshOperatingHoursDisplay();
        });
    });

    var saveHoursBtn = document.getElementById('btn-save-operating-hours');
    if (saveHoursBtn) {
        saveHoursBtn.addEventListener('click', function () {
            if (!draftHours || !activeHoursLocId) { return; }
            if (draftHours.wdOpen) {
                if (draftHours.wdSlot1From >= draftHours.wdSlot1To) {
                    notify('Weekday morning start time must be before end time.', 'error');
                    return;
                }
                if (draftHours.wdSlot2From >= draftHours.wdSlot2To) {
                    notify('Weekday evening start time must be before end time.', 'error');
                    return;
                }
            }
            if (draftHours.sunOpen && draftHours.sunFrom >= draftHours.sunTo) {
                notify('Sunday start time must be before end time.', 'error');
                return;
            }
            var idx = locations.findIndex(function (l) { return l.id === activeHoursLocId; });
            if (idx !== -1) {
                locations[idx].hours = Object.assign({}, draftHours);
                writeLocations(locations);
                renderLocations();
            }
            closeModal('modal-operating-hours');
            notify('Operating hours updated.');
        });
    }

    if (savePageBtn) {
        savePageBtn.addEventListener('click', function () {
            writeLocations(locations);
            notify('Practice locations saved successfully!');
        });
    }

    if (backBtn) {
        backBtn.addEventListener('click', function () {
            window.history.back();
        });
    }

    document.addEventListener('click', function (e) {
        var closer = e.target.closest('[data-close-modal]');
        if (closer) {
            closeModal(closer.getAttribute('data-close-modal'));
            return;
        }
        if (e.target.classList && e.target.classList.contains('settings-modal-overlay')) {
            closeModal(e.target.id);
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            closeModal('modal-operating-hours');
            closeModal('modal-practice-location');
        }
    });

    renderLocations();
})();
