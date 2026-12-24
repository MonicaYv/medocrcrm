/**
 * doctor-notification-settings.js
 * Notification-only functionality extracted from hospital-settings.js
 * for Doctor Settings -> Notification Settings.
 */
(function () {
    'use strict';

    var $ = function (sel, root) { return (root || document).querySelector(sel); };
    var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    var root = $('.settings-scope') || $('.main-content');
    if (!root) { return; }

    var panel = $('.settings-tab-panel[data-tab-panel="notifications"]', root)
        || $('.sub-view-screen', root)
        || root;

    var settingsApi = root.getAttribute('data-settings-api') || '/settings/api/doctor-settings/';
    function getCookie(name) {
        var match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
        return match ? decodeURIComponent(match[1]) : '';
    }
    function getCsrfToken() {
        var csrfInput = $('input[name="csrfmiddlewaretoken"]', root) || $('input[name="csrfmiddlewaretoken"]');
        var csrfMeta = $('meta[name="csrf-token"]');
        return (csrfInput && csrfInput.value) || (csrfMeta && csrfMeta.content) || getCookie('csrftoken') || '';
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

    /* ------------------------------------------------------------------ *
     * API + Control Helpers
     * ------------------------------------------------------------------ */
    var STORAGE_KEY = 'doctor_settings_ui_v1';

    function readLocalStore() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    }

    function writeLocalStore(next) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next || {}));
        } catch (e) {}
    }

    function requestJson(_url, options) {
        var config = options || {};
        var method = String(config.method || 'GET').toUpperCase();
        var store = readLocalStore();
        if (method === 'GET') {
            return Promise.resolve({
                success: true,
                settings: store.settings || {},
                notifications: store.notifications || {}
            });
        }
        var payload = {};
        try { payload = config.body ? JSON.parse(config.body) : {}; } catch (e) { payload = {}; }
        var section = payload.section || 'notifications';
        store[section] = payload.data || {};
        store.settings = store.settings || {};
        store.settings[section] = payload.data || {};
        writeLocalStore(store);
        return Promise.resolve({
            success: true,
            message: 'Settings saved.',
            notifications: store.notifications || {}
        });
    }

    function saveSection(section, data) {
        return requestJson('', {
            method: 'POST',
            body: JSON.stringify({ section: section, data: data })
        });
    }

    function controlKey(el) {
        return el.id || el.getAttribute('aria-label') || el.name || '';
    }

    function readControls(scope) {
        var data = {};
        if (!scope) { return data; }
        $$('input:not([type="file"]), textarea, select', scope).forEach(function (el) {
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

    function applyControls(scope, data) {
        if (!scope || !data || typeof data !== 'object') { return; }
        $$('input:not([type="file"]), textarea, select', scope).forEach(function (el) {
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

    /* ------------------------------------------------------------------ *
     * Notifications: Quiet Hours + Hydration + Save
     * ------------------------------------------------------------------ */
    function syncQuietHours() {
        var toggle = $('#quite_mode', panel);
        var fields = $('#quiet-time-fields', panel);
        if (!toggle || !fields) { return; }
        $$('input', fields).forEach(function (input) { input.disabled = !toggle.checked; });
        fields.style.opacity = toggle.checked ? '' : '.6';
    }

    function loadNotificationSettings() {
        return requestJson(settingsApi, { method: 'GET' }).then(function (state) {
            var settings = state.settings || {};
            applyControls(panel, state.notifications || settings.notifications || {});
            syncQuietHours();
            return state;
        });
    }

    document.addEventListener('change', function (e) {
        if (e.target && e.target.id === 'quite_mode') {
            syncQuietHours();
        }
    });

    var isSaving = false;
    document.addEventListener('click', function (e) {
        var saveBtn = e.target.closest('.action-save-settings')
            || e.target.closest('.st-footer button');
        if (!saveBtn || !panel.contains(saveBtn) || isSaving || saveBtn.disabled) { return; }

        isSaving = true;
        var originalText = saveBtn.textContent;
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        var sectionData = readControls(panel);
        saveSection('notifications', sectionData).then(function (data) {
            if (data && data.notifications) {
                applyControls(panel, data.notifications);
                syncQuietHours();
            }
            toast('Notification preferences saved successfully!');
        }).catch(function (error) {
            toast((error && error.message) ? error.message : 'Failed to save notification preferences.', 'error');
        }).finally(function () {
            isSaving = false;
            saveBtn.disabled = false;
            saveBtn.textContent = originalText;
        });
    });

    syncQuietHours();
    loadNotificationSettings().catch(function (error) {
        toast(error.message, 'error');
    });
})();
