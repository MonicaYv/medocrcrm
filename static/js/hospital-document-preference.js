/**
 * hospital-document-preference.js
 * Handles tab switching, file manager upload, and inline document preview
 * inside the Documents section for Hospital Settings -> Document & Preference.
 */
(function () {
    'use strict';

    var MAX_FILE_BYTES = 1 * 1024 * 1024; // 1 MB
    var ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];

    var activeRow = null;
    var activePdfUrl = null;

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

    function openPreviewSection(row) {
        if (!previewSection || !listView || !row) { return; }
        activeRow = row;
        var titleEl = row.querySelector('[data-doc-view]');
        var title = (titleEl && titleEl.getAttribute('data-doc-title')) || 'Hospital Document';
        if (previewTitle) { previewTitle.textContent = title; }
        syncPreviewBadge(row);

        var fileInput = row.querySelector('[data-doc-input]');
        var file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
        renderPreviewFile(file);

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

    if (saveBtn) {
        saveBtn.addEventListener('click', function () {
            closePreviewSection();
            notify('Document saved.', false);
        });
    }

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
