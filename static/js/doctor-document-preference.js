/**
 * doctor-document-preference.js
 * Handles tab switching, file manager upload, and inline document preview
 * inside the Documents section for Doctor Settings -> Document & Preference.
 */
(function () {
    'use strict';

    var MAX_FILE_BYTES = 1 * 1024 * 1024; // 1 MB
    var ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    var rootEl = document.querySelector('.main-content[data-settings-api]') || document.querySelector('.main-content');
    var settingsApi = (rootEl && rootEl.getAttribute('data-settings-api')) || '/settings/api/doctor-settings/';
    var settingsUploadApi = (rootEl && rootEl.getAttribute('data-settings-upload-api')) || '/settings/api/doctor-settings/upload/';
    var documentPreviewTemplate = (rootEl && rootEl.getAttribute('data-document-preview-template')) || '/settings/api/doctor-settings/document/__PATH__';

    var activeRow = null;
    var activePdfUrl = null;
    var pendingDeleteKey = null;
    var serverDocuments = {};
    var serverPreferences = {};
    var isSavingDocs = false;
    var isDeletingDoc = false;
    var isSavingPrefs = false;

    function getCsrfToken() {
        var input = document.querySelector('input[name="csrfmiddlewaretoken"]');
        if (input && input.value) { return input.value; }
        var meta = document.querySelector('meta[name="csrf-token"]');
        return (meta && meta.content) || '';
    }

    function requestJson(url, options) {
        var config = options || {};
        config.credentials = 'same-origin';
        config.headers = config.headers || {};
        var token = getCsrfToken();
        if (token && !config.headers['X-CSRFToken']) {
            config.headers['X-CSRFToken'] = token;
        }
        return fetch(url, config).then(function (response) {
            return response.text().then(function (text) {
                var data;
                try { data = text ? JSON.parse(text) : {}; }
                catch (e) { throw new Error('Server returned an unreadable response.'); }
                if (!response.ok || data.success === false) {
                    throw new Error(data.message || data.error || ('Request failed (' + response.status + ')'));
                }
                return data;
            });
        });
    }

    function fileUrl(path, asDownload) {
        if (!path) { return ''; }
        if (/^(https?:|data:|blob:)/i.test(path)) { return path; }
        var clean = String(path).replace(/\\/g, '/').replace(/^\/+/, '');
        var url = documentPreviewTemplate.replace('__PATH__', encodeURI(clean));
        return asDownload ? (url + '?download=1') : url;
    }

    function notify(message, isError) {
        if (window.toastr) {
            if (isError) { window.toastr.error(message); }
            else { window.toastr.success(message); }
            return;
        }
        var toast = document.getElementById('dp-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'dp-toast';
            toast.setAttribute('role', 'status');
            toast.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-[1100] max-w-[90vw] px-4 py-2.5 rounded-lg shadow-lg text-sm font-semibold text-white transition-opacity duration-200';
            document.body.appendChild(toast);
        }
        toast.classList.remove('bg-rose-600', 'bg-emerald-600');
        toast.classList.add(isError ? 'bg-rose-600' : 'bg-emerald-600');
        toast.textContent = message;
        toast.style.opacity = '1';
        clearTimeout(toast._timer);
        toast._timer = setTimeout(function () { toast.style.opacity = '0'; }, 2600);
    }

    /* ------------------------------------------------------------------ *
     * Inline Document Preview Section
     * ------------------------------------------------------------------ */
    var listView = document.getElementById('dp-documents-list-view');
    var previewSection = document.getElementById('dp-preview-section');
    var previewTitle = document.getElementById('dp-preview-title');
    var previewImg = document.getElementById('dp-preview-img');
    var previewPdf = document.getElementById('dp-preview-pdf');
    var previewPlaceholder = document.getElementById('dp-preview-placeholder');
    var previewScanBadge = document.getElementById('dp-preview-scan-badge');
    var closeBtn = document.getElementById('dp-preview-close-btn');
    var replaceBtn = document.getElementById('dp-preview-replace-btn');
    var saveBtn = document.getElementById('dp-preview-save-btn');

    function clearPdfObjectUrl() {
        if (activePdfUrl) {
            URL.revokeObjectURL(activePdfUrl);
            activePdfUrl = null;
        }
    }

    function renderPreviewFile(file) {
        clearPdfObjectUrl();
        if (previewImg) {
            previewImg.classList.add('hidden');
            previewImg.removeAttribute('src');
        }
        if (previewPdf) {
            previewPdf.classList.add('hidden');
            previewPdf.removeAttribute('src');
        }
        if (previewPlaceholder) {
            previewPlaceholder.classList.remove('hidden');
        }

        if (!file) { return; }

        if (file.type === 'image/jpeg' || file.type === 'image/jpg' || file.type === 'image/png') {
            var reader = new FileReader();
            reader.onload = function (e) {
                if (previewImg) {
                    previewImg.src = e.target.result;
                    previewImg.classList.remove('hidden');
                }
                if (previewPlaceholder) { previewPlaceholder.classList.add('hidden'); }
            };
            reader.readAsDataURL(file);
            return;
        }

        if (file.type === 'application/pdf') {
            activePdfUrl = URL.createObjectURL(file);
            if (previewPdf) {
                previewPdf.src = activePdfUrl;
                previewPdf.classList.remove('hidden');
            }
            if (previewPlaceholder) { previewPlaceholder.classList.add('hidden'); }
        }
    }

    function syncPreviewBadge(row) {
        if (!previewScanBadge || !row) { return; }
        var rowStatus = row.querySelector('[data-doc-status]');
        var isRejected = rowStatus && rowStatus.classList.contains('text-strong-red');
        if (isRejected) {
            previewScanBadge.className = 'inline-flex items-center gap-1.5 text-strong-red text-[12px] font-medium whitespace-nowrap';
            previewScanBadge.innerHTML = '<span>Blurry, Unclear</span><span class="material-symbols-outlined material-filled text-[18px] text-strong-red">disabled_by_default</span>';
        } else {
            previewScanBadge.className = 'inline-flex items-center gap-1.5 text-bright-green text-[12px] font-medium whitespace-nowrap';
            previewScanBadge.innerHTML = '<span>Virus scan</span><span class="material-symbols-outlined material-filled text-[18px] text-bright-green">check_box</span>';
        }
    }

    function renderPreviewUrl(url, filename) {
        clearPdfObjectUrl();
        if (previewImg) {
            previewImg.classList.add('hidden');
            previewImg.removeAttribute('src');
        }
        if (previewPdf) {
            previewPdf.classList.add('hidden');
            previewPdf.removeAttribute('src');
        }
        if (previewPlaceholder) {
            previewPlaceholder.classList.remove('hidden');
        }
        if (!url) { return; }
        var lower = String(filename || url).toLowerCase();
        if (lower.endsWith('.pdf')) {
            if (previewPdf) {
                previewPdf.src = url;
                previewPdf.classList.remove('hidden');
            }
            if (previewPlaceholder) { previewPlaceholder.classList.add('hidden'); }
        } else {
            if (previewImg) {
                previewImg.src = url;
                previewImg.classList.remove('hidden');
            }
            if (previewPlaceholder) { previewPlaceholder.classList.add('hidden'); }
        }
    }

    var deleteModal = document.getElementById('dp-modal-delete-doc');
    var deleteDocNameEl = document.getElementById('dp-delete-doc-name');
    var confirmDeleteBtn = document.getElementById('dp-confirm-delete-btn');
    var cancelDeleteBtn = document.getElementById('dp-cancel-delete-btn');
    var closeDeleteModalBtn = document.getElementById('dp-close-delete-modal');

    function openPreviewSection(row) {
        if (!previewSection || !listView || !row) { return; }
        activeRow = row;
        var docKey = row.getAttribute('data-doc-row');
        var titleEl = row.querySelector('[data-doc-view]');
        var title = (titleEl && titleEl.getAttribute('data-doc-title')) || 'Doctor Document';
        if (previewTitle) { previewTitle.textContent = title; }
        syncPreviewBadge(row);

        var fileInput = row.querySelector('[data-doc-input]');
        var file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
        var docMeta = serverDocuments[docKey] || {};
        if (file) {
            renderPreviewFile(file);
        } else {
            renderPreviewUrl(fileUrl(docMeta.path, false), docMeta.filename || docMeta.path);
        }

        listView.classList.add('hidden');
        listView.classList.remove('flex');
        previewSection.classList.remove('hidden');
        previewSection.classList.add('flex');
    }

    function closePreviewSection() {
        if (!previewSection || !listView) { return; }
        previewSection.classList.add('hidden');
        previewSection.classList.remove('flex');
        listView.classList.remove('hidden');
        listView.classList.add('flex');
        activeRow = null;
        renderPreviewFile(null);
    }

    /* ------------------------------------------------------------------ *
     * Tabs: Documents | Preferences
     * ------------------------------------------------------------------ */
    var tabButtons = document.querySelectorAll('[data-dp-tab]');
    var tabPanels = document.querySelectorAll('[data-dp-panel]');

    function switchDpTab(target) {
        if (target !== 'documents') { closePreviewSection(); }
        tabButtons.forEach(function (b) {
            var active = b.getAttribute('data-dp-tab') === target;
            b.classList.toggle('text-primary-blue', active);
            b.classList.toggle('border-primary-blue', active);
            b.classList.toggle('font-semibold', active);
            b.classList.toggle('text-slate-600', !active);
            b.classList.toggle('border-transparent', !active);
            b.classList.toggle('font-medium', !active);
        });
        tabPanels.forEach(function (p) {
            var show = p.getAttribute('data-dp-panel') === target;
            p.classList.toggle('hidden', !show);
            p.classList.toggle('flex', show);
        });
    }

    tabButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            switchDpTab(btn.getAttribute('data-dp-tab'));
        });
    });

    /* ------------------------------------------------------------------ *
     * Custom Dropdowns (Preferences tab)
     * ------------------------------------------------------------------ */
    function syncCustomSelectChecks(selectWrap) {
        if (!selectWrap) { return; }
        var hiddenInput = selectWrap.querySelector('[data-custom-select-input]');
        var currentVal = hiddenInput ? hiddenInput.value : '';
        selectWrap.querySelectorAll('[data-custom-option]').forEach(function (opt) {
            var optVal = opt.getAttribute('data-value') || opt.textContent.trim();
            var selected = optVal === currentVal;
            opt.setAttribute('aria-selected', selected ? 'true' : 'false');
            var check = opt.querySelector('[data-option-check]');
            if (check) {
                check.classList.toggle('!hidden', !selected);
                check.classList.remove('hidden');
                check.style.display = selected ? '' : 'none';
            }
        });
    }

    document.querySelectorAll('[data-custom-select]').forEach(syncCustomSelectChecks);

    function closeAllCustomSelects(exceptWrap) {
        document.querySelectorAll('[data-custom-select]').forEach(function (wrap) {
            if (exceptWrap && wrap === exceptWrap) { return; }
            var menu = wrap.querySelector('[data-custom-select-menu]');
            var trigger = wrap.querySelector('[data-custom-select-trigger]');
            var arrow = wrap.querySelector('[data-custom-select-arrow]');
            if (menu) { menu.classList.add('hidden'); }
            if (trigger) {
                trigger.setAttribute('aria-expanded', 'false');
                trigger.classList.remove('border-primary-blue');
                trigger.classList.add('border-kyc-medium-gray');
            }
            if (arrow) { arrow.classList.remove('rotate-180'); }
        });
    }

    /* ------------------------------------------------------------------ *
     * Row Eye & Upload Clicks + Custom Dropdowns + File Input Change
     * ------------------------------------------------------------------ */
    document.addEventListener('click', function (e) {
        var backToDocs = e.target.closest('[data-dp-back-to-documents]');
        if (backToDocs) {
            switchDpTab('documents');
            return;
        }

        var trigger = e.target.closest('[data-custom-select-trigger]');
        if (trigger) {
            var wrap = trigger.closest('[data-custom-select]');
            var menu = wrap ? wrap.querySelector('[data-custom-select-menu]') : null;
            var arrow = wrap ? wrap.querySelector('[data-custom-select-arrow]') : null;
            if (!menu) { return; }
            var willOpen = menu.classList.contains('hidden');
            closeAllCustomSelects(wrap);
            menu.classList.toggle('hidden', !willOpen);
            trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            trigger.classList.toggle('border-primary-blue', willOpen);
            trigger.classList.toggle('border-kyc-medium-gray', !willOpen);
            if (arrow) { arrow.classList.toggle('rotate-180', willOpen); }
            return;
        }

        var option = e.target.closest('[data-custom-option]');
        if (option) {
            var selectWrap = option.closest('[data-custom-select]');
            if (selectWrap) {
                var val = option.getAttribute('data-value') || option.textContent.trim();
                var hiddenInput = selectWrap.querySelector('[data-custom-select-input]');
                var labelEl = selectWrap.querySelector('[data-custom-select-label]');
                if (hiddenInput) { hiddenInput.value = val; }
                if (labelEl) { labelEl.textContent = val; }
                syncCustomSelectChecks(selectWrap);
            }
            closeAllCustomSelects();
            return;
        }

        if (!e.target.closest('[data-custom-select]')) {
            closeAllCustomSelects();
        }

        var viewBtn = e.target.closest('[data-doc-view]');
        if (viewBtn) {
            openPreviewSection(viewBtn.closest('[data-doc-row]'));
            return;
        }

        var uploadBtn = e.target.closest('[data-doc-upload]');
        if (uploadBtn) {
            var row = uploadBtn.closest('[data-doc-row]');
            var input = row ? row.querySelector('[data-doc-input]') : null;
            if (input) { input.click(); }
            return;
        }

        var deleteBtn = e.target.closest('[data-doc-delete]');
        if (deleteBtn) {
            var delRow = deleteBtn.closest('[data-doc-row]');
            if (delRow) {
                openDeleteModal(delRow.getAttribute('data-doc-row'));
            }
        }
    });

    document.addEventListener('change', function (e) {
        var input = e.target;
        if (!input || !input.matches('[data-doc-input]')) { return; }

        var file = input.files && input.files[0] ? input.files[0] : null;
        if (!file) { return; }

        if (ALLOWED_TYPES.indexOf(file.type) === -1) {
            notify('Only JPG, JPEG, PNG, and PDF files are allowed.', true);
            input.value = '';
            return;
        }

        if (file.size > MAX_FILE_BYTES) {
            notify('Maximum file size is 1MB.', true);
            input.value = '';
            return;
        }

        var row = input.closest('[data-doc-row]');
        if (row) {
            var nameBox = row.querySelector('[data-doc-filename]');
            if (nameBox) { nameBox.textContent = file.name; }

            var statusBox = row.querySelector('[data-doc-status]');
            if (statusBox) {
                statusBox.className = 'inline-flex items-center gap-1.5 text-bright-green heading-12 font-normal whitespace-nowrap';
                statusBox.innerHTML = '<span class="material-symbols-outlined material-filled text-bright-green">check_box</span><span>Virus scan</span>';
            }

            if (activeRow === row && previewSection && !previewSection.classList.contains('hidden')) {
                syncPreviewBadge(row);
                renderPreviewFile(file);
            }
        }

        notify('Document selected: ' + file.name, false);
    });

    if (closeBtn) {
        closeBtn.addEventListener('click', closePreviewSection);
    }

    function hydrateDocuments(documents) {
        serverDocuments = documents || {};
        var rejectionBox = document.getElementById('dp-rejection-box');
        var rejectionText = document.getElementById('dp-rejection-text');
        var reason = String(serverDocuments.rejection_reason || '').trim();
        if (rejectionBox && rejectionText) {
            rejectionText.textContent = reason;
            rejectionBox.classList.toggle('hidden', !reason);
            rejectionBox.classList.toggle('flex', !!reason);
        }
        document.querySelectorAll('[data-doc-row]').forEach(function (row) {
            var key = row.getAttribute('data-doc-row');
            var meta = serverDocuments[key] || {};
            var hasFile = !!meta.path;
            var nameBox = row.querySelector('[data-doc-filename]');
            if (nameBox) {
                nameBox.textContent = hasFile ? (meta.filename || String(meta.path).split('/').pop()) : 'Not added';
            }
            var numEl = row.querySelector('[data-doc-number]');
            if (numEl) {
                var num = String(meta.number || '').trim();
                numEl.textContent = num;
                numEl.classList.toggle('hidden', !num);
            }
            var statusBox = row.querySelector('[data-doc-status]');
            if (statusBox) {
                if (!hasFile) {
                    statusBox.className = 'inline-flex items-center gap-1.5 text-slate-500 heading-12 font-normal whitespace-nowrap';
                    statusBox.innerHTML = '<span>Not added</span>';
                } else if (meta.status === 'rejected') {
                    statusBox.className = 'inline-flex items-center gap-1.5 text-strong-red heading-12 font-normal whitespace-nowrap';
                    statusBox.innerHTML = '<span class="material-symbols-outlined material-filled text-strong-red">disabled_by_default</span><span>Blurry, Unclear</span>';
                } else {
                    statusBox.className = 'inline-flex items-center gap-1.5 text-bright-green heading-12 font-normal whitespace-nowrap';
                    statusBox.innerHTML = '<span class="material-symbols-outlined material-filled text-bright-green">check_box</span><span>Virus scan</span>';
                }
            }
            var deleteBtn = row.querySelector('[data-doc-delete]');
            if (deleteBtn) {
                deleteBtn.classList.toggle('hidden', !hasFile);
                deleteBtn.classList.toggle('inline-flex', hasFile);
            }
        });
    }

    function hydratePreferences(prefs) {
        serverPreferences = (prefs && typeof prefs === 'object') ? prefs : {};
        ['doc_template', 'doc_format', 'doc_sharing'].forEach(function (fieldId) {
            if (typeof serverPreferences[fieldId] !== 'string' || !serverPreferences[fieldId]) { return; }
            var wrap = document.querySelector('[data-custom-select="' + fieldId + '"]');
            if (!wrap) { return; }
            var hiddenInput = wrap.querySelector('[data-custom-select-input]');
            var labelEl = wrap.querySelector('[data-custom-select-label]');
            if (hiddenInput) { hiddenInput.value = serverPreferences[fieldId]; }
            if (labelEl) { labelEl.textContent = serverPreferences[fieldId]; }
            syncCustomSelectChecks(wrap);
        });
        var letterheadEl = document.getElementById('doc_letterhead');
        if (letterheadEl && typeof serverPreferences.doc_letterhead === 'boolean') {
            letterheadEl.checked = serverPreferences.doc_letterhead;
        }
        var signatureEl = document.getElementById('doc_signature_field');
        if (signatureEl && typeof serverPreferences.doc_signature_field === 'boolean') {
            signatureEl.checked = serverPreferences.doc_signature_field;
        }
    }

    function readPreferencesPayload() {
        var templateEl = document.getElementById('doc_template');
        var letterheadEl = document.getElementById('doc_letterhead');
        var signatureEl = document.getElementById('doc_signature_field');
        var formatEl = document.getElementById('doc_format');
        var sharingEl = document.getElementById('doc_sharing');
        return {
            doc_template: templateEl ? templateEl.value : 'Standard clinic template',
            doc_letterhead: letterheadEl ? !!letterheadEl.checked : true,
            doc_signature_field: signatureEl ? !!signatureEl.checked : true,
            doc_format: formatEl ? formatEl.value : 'PDF',
            doc_sharing: sharingEl ? sharingEl.value : 'Ask before sharing'
        };
    }

    function openDeleteModal(docKey) {
        if (!docKey || !deleteModal) { return; }
        pendingDeleteKey = docKey;
        var row = document.querySelector('[data-doc-row="' + docKey + '"]');
        var titleEl = row ? row.querySelector('[data-doc-view]') : null;
        if (deleteDocNameEl) {
            deleteDocNameEl.textContent = (titleEl && titleEl.getAttribute('data-doc-title')) || 'this document';
        }
        deleteModal.classList.remove('hidden');
        deleteModal.classList.add('flex');
    }

    function closeDeleteModal() {
        if (!deleteModal) { return; }
        deleteModal.classList.add('hidden');
        deleteModal.classList.remove('flex');
        pendingDeleteKey = null;
    }

    function loadDocuments() {
        return requestJson(settingsApi, { method: 'GET' }).then(function (data) {
            hydrateDocuments(data.documents || {});
            hydratePreferences(data.document_preferences || {});
            return data;
        });
    }

    function saveAllDocuments(triggerBtn) {
        if (isSavingDocs) { return; }
        var pendingUploads = [];
        document.querySelectorAll('[data-doc-row]').forEach(function (row) {
            var key = row.getAttribute('data-doc-row');
            var input = row.querySelector('[data-doc-input]');
            var file = input && input.files && input.files[0] ? input.files[0] : null;
            if (key && file) {
                pendingUploads.push({ key: key, file: file, input: input });
            }
        });

        if (!pendingUploads.length) {
            notify('No new document selected to upload.', false);
            return;
        }

        isSavingDocs = true;
        var origText = triggerBtn ? triggerBtn.textContent : '';
        if (triggerBtn) {
            triggerBtn.disabled = true;
            triggerBtn.textContent = 'Saving...';
        }

        Promise.all(pendingUploads.map(function (item) {
            var fd = new FormData();
            fd.append('file', item.file);
            fd.append('upload_type', 'doctor_document');
            fd.append('doc_type', item.key);
            return requestJson(settingsUploadApi, { method: 'POST', body: fd }).then(function (res) {
                item.input.value = '';
                return res;
            });
        })).then(function (results) {
            var last = results[results.length - 1];
            if (last && last.documents) {
                hydrateDocuments(last.documents);
            } else {
                return loadDocuments();
            }
        }).then(function () {
            notify('Changes saved successfully!', false);
        }).catch(function (err) {
            notify((err && err.message) || 'Failed to save document changes.', true);
        }).finally(function () {
            isSavingDocs = false;
            if (triggerBtn) {
                triggerBtn.disabled = false;
                triggerBtn.textContent = origText;
            }
        });
    }

    function deleteDocument(docKey) {
        if (!docKey || isDeletingDoc) { return; }
        isDeletingDoc = true;
        if (confirmDeleteBtn) {
            confirmDeleteBtn.disabled = true;
            confirmDeleteBtn.textContent = 'Deleting...';
        }
        requestJson(settingsApi, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete_document', doc_type: docKey })
        }).then(function (res) {
            closeDeleteModal();
            if (activeRow && activeRow.getAttribute('data-doc-row') === docKey) {
                closePreviewSection();
            }
            hydrateDocuments(res.documents || {});
            notify('Document deleted successfully.', false);
        }).catch(function (err) {
            notify((err && err.message) || 'Failed to delete document.', true);
        }).finally(function () {
            isDeletingDoc = false;
            if (confirmDeleteBtn) {
                confirmDeleteBtn.disabled = false;
                confirmDeleteBtn.textContent = 'Delete';
            }
        });
    }

    if (confirmDeleteBtn) {
        confirmDeleteBtn.addEventListener('click', function () {
            if (pendingDeleteKey) { deleteDocument(pendingDeleteKey); }
        });
    }
    if (cancelDeleteBtn) { cancelDeleteBtn.addEventListener('click', closeDeleteModal); }
    if (closeDeleteModalBtn) { closeDeleteModalBtn.addEventListener('click', closeDeleteModal); }

    var saveDocsBtn = document.getElementById('dp-save-documents-btn');
    if (saveDocsBtn) {
        saveDocsBtn.addEventListener('click', function () {
            saveAllDocuments(saveDocsBtn);
        });
    }

    function savePreferences(triggerBtn) {
        if (isSavingPrefs) { return; }
        isSavingPrefs = true;
        var origText = triggerBtn ? triggerBtn.textContent : '';
        if (triggerBtn) {
            triggerBtn.disabled = true;
            triggerBtn.textContent = 'Saving...';
        }
        var payload = readPreferencesPayload();
        hydratePreferences(payload);
        notify('Preferences saved successfully!', false);
        isSavingPrefs = false;
        if (triggerBtn) {
            triggerBtn.disabled = false;
            triggerBtn.textContent = origText;
        }
    }

    var savePrefsBtn = document.getElementById('dp-save-preferences-btn');
    if (savePrefsBtn) {
        savePrefsBtn.addEventListener('click', function () {
            savePreferences(savePrefsBtn);
        });
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', function () {
            closePreviewSection();
            saveAllDocuments(saveDocsBtn);
        });
    }

    loadDocuments().catch(function () {});

    if (replaceBtn) {
        replaceBtn.addEventListener('click', function () {
            if (!activeRow) { return; }
            var input = activeRow.querySelector('[data-doc-input]');
            if (input) { input.click(); }
        });
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            closeAllCustomSelects();
            if (previewSection && !previewSection.classList.contains('hidden')) {
                closePreviewSection();
            }
        }
    });
})();
