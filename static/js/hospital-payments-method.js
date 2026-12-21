/**
 * hospital-payments-method.js
 * Payment / Payout methods list, Add & Edit modal, and custom Account Type dropdown
 * for Hospital Settings -> Payments Method.
 */
(function () {
    'use strict';

    var page = document.getElementById('payments-method-page');
    var pmList = document.getElementById('pmList');
    var pmAdd = document.getElementById('pmAdd');
    var pmModal = document.getElementById('pmModal');
    var pmForm = document.getElementById('pmForm');
    if (!page || !pmList || !pmModal || !pmForm) { return; }

    var pmTitle = document.getElementById('pmTitle');
    var pmHolder = document.getElementById('pmHolder');
    var pmBank = document.getElementById('pmBank');
    var pmNumber = document.getElementById('pmNumber');
    var pmConfirm = document.getElementById('pmConfirm');
    var pmIfsc = document.getElementById('pmIfsc');
    var pmX = document.getElementById('pmX');
    var pmCancel = document.getElementById('pmCancel');
    var pmSubmit = document.getElementById('pmSubmit');

    var pmTypeWrap = document.getElementById('pmType');
    var pmTypeBtn = document.getElementById('pmTypeBtn');
    var pmTypeLabel = document.getElementById('pmTypeLabel');
    var pmTypeArrow = document.getElementById('pmTypeArrow');
    var pmTypeMenu = document.getElementById('pmTypeMenu');

    var methodsUrl = page.getAttribute('data-methods-url') || '/payout/hospital/payout-methods/';
    var pmType = 'Savings';
    var pmEditing = null;
    var usingSampleMethods = false;

    var DEFAULT_SAMPLE_METHODS = [
        {
            id: -1,
            bank: 'HDFC Bank',
            last4: '4821',
            holder: 'Lifecare Multispeciality Hospital',
            ifsc: 'HDFC0001234',
            type: 'Savings',
            status: 'Verified',
            isDefault: true,
            _sample: true
        },
        {
            id: -2,
            bank: 'ICICI Bank',
            last4: '4698',
            holder: 'Lifecare Multispeciality Hospital',
            ifsc: 'ICIC0004698',
            type: 'Current',
            status: 'Verified',
            isDefault: false,
            _sample: true
        }
    ];

    var methods = [];

    function esc(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function getCookie(name) {
        var m = document.cookie.match('(?:^|; )' + name + '=([^;]*)');
        return m ? decodeURIComponent(m[1]) : '';
    }

    function getCsrfToken() {
        var input = pmForm.querySelector('[name="csrfmiddlewaretoken"]');
        var meta = document.querySelector('meta[name="csrf-token"]');
        return getCookie('csrftoken') || (input && input.value) || (meta && meta.content) || '';
    }

    function notify(message, isError) {
        var el = document.getElementById('pm-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'pm-toast';
            el.setAttribute('role', 'status');
            el.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-[1100] max-w-[90vw] px-4 py-2.5 rounded-lg shadow-lg text-sm font-semibold text-white transition-opacity duration-200';
            document.body.appendChild(el);
        }
        el.classList.remove('bg-rose-600', 'bg-emerald-600');
        el.classList.add(isError ? 'bg-rose-600' : 'bg-emerald-600');
        el.textContent = message;
        el.style.opacity = '1';
        clearTimeout(el._timer);
        el._timer = setTimeout(function () { el.style.opacity = '0'; }, 2600);
    }

    function requestJson(url, options) {
        var config = options || {};
        config.credentials = 'same-origin';
        return fetch(url, config).then(function (response) {
            return response.text().then(function (text) {
                var data;
                try { data = text ? JSON.parse(text) : {}; }
                catch (e) { throw new Error('The server returned an unreadable response.'); }
                if (!response.ok) {
                    throw new Error(data.error || data.message || 'Request failed.');
                }
                return data;
            });
        });
    }

    function sendMethod(payload) {
        return requestJson(methodsUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCsrfToken()
            },
            body: JSON.stringify(payload)
        });
    }

    /* ------------------------------------------------------------------ *
     * Render Payment Method Cards
     * ------------------------------------------------------------------ */
    function renderMethods() {
        if (!methods.length) {
            pmList.innerHTML = '<div class="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center text-sm text-slate-500">No payment methods added yet.</div>';
            return;
        }

        pmList.innerHTML = methods.map(function (m) {
            var isVerified = m.status === 'Verified';
            var statusPill = isVerified
                ? '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E7F8EF] text-[#1F9D65] text-[10px] font-normal whitespace-nowrap"><span class="material-symbols-outlined leading-none">check</span><span>Verified</span></span>'
                : '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-600 text-[10px] font-normal whitespace-nowrap">' + esc(m.status || 'Pending verification') + '</span>';

            var primaryPill = m.isDefault
                ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E7EEF8] text-primary-blue text-[10px] font-normal whitespace-nowrap">Primary</span>'
                : '';

            return '<div class="bg-white rounded-xl border border-kyc-medium-gray px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">' +
                '<div class="flex items-start gap-3.5 min-w-0">' +
                    '<span class="material-symbols-outlined text-light-green mt-0.5 shrink-0">verified_user</span>' +
                    '<div class="min-w-0">' +
                        '<div class="flex flex-wrap items-center gap-2.5">' +
                            '<span class="heading-13 font-bold text-dark-black">' + esc(m.bank) + ' &bull;&bull;&bull;&bull; ' + esc(m.last4) + '</span>' +
                            statusPill +
                            primaryPill +
                        '</div>' +
                        '<p class="heading-12 text-breadcrumbs font-normal mt-1 truncate">Account holder: ' + esc(m.holder) + '</p>' +
                        '<p class="text-[13px] font-bold text-dark-black mt-2">&bull;&bull;&bull;&bull; ' + esc(m.last4) + '</p>' +
                    '</div>' +
                '</div>' +
                '<div class="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-center">' +
                '<button type="button" data-pm-edit="' + esc(m.id) + '" class="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-base font-semibold text-ashy-blue cursor-pointer transition-colors">Edit Details</button>' +
                '<button type="button" data-pm-rm="' + esc(m.id) + '" class="px-4 py-2 rounded-lg border border-[#FF383C] bg-white text-base font-semibold text-[#FF383C] cursor-pointer transition-colors">Remove</button>' +
                '</div>' +
            '</div>';
        }).join('');
    }

    /* ------------------------------------------------------------------ *
     * Custom Account Type Dropdown
     * ------------------------------------------------------------------ */
    function setPmType(val) {
        pmType = val || 'Savings';
        if (pmTypeLabel) { pmTypeLabel.textContent = pmType; }
        if (pmTypeMenu) {
            pmTypeMenu.querySelectorAll('button[data-v]').forEach(function (opt) {
                var selected = opt.getAttribute('data-v') === pmType;
                opt.setAttribute('aria-selected', selected ? 'true' : 'false');
                opt.classList.toggle('font-semibold', selected);
                opt.classList.toggle('text-primary-blue', selected);
                opt.classList.toggle('bg-blue-50/60', selected);
                opt.classList.toggle('font-medium', !selected);
                opt.classList.toggle('text-slate-800', !selected);
                var check = opt.querySelector('[data-pm-check]');
                if (check) {
                    check.classList.toggle('!hidden', !selected);
                    check.style.display = selected ? '' : 'none';
                }
            });
        }
    }

    function setPmMenuOpen(open) {
        if (!pmTypeMenu || !pmTypeBtn) { return; }
        pmTypeMenu.classList.toggle('hidden', !open);
        pmTypeMenu.classList.toggle('flex', open);
        pmTypeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        pmTypeBtn.classList.toggle('border-primary-blue', open);
        pmTypeBtn.classList.toggle('border-slate-200', !open);
        if (pmTypeArrow) { pmTypeArrow.classList.toggle('rotate-180', open); }
    }

    /* ------------------------------------------------------------------ *
     * Form Validation & Modal Open / Close
     * ------------------------------------------------------------------ */
    function clearPmErrors() {
        pmForm.querySelectorAll('[data-f]').forEach(function (f) {
            var inp = f.querySelector('input');
            var err = f.querySelector('.pm-err');
            if (inp) {
                inp.classList.remove('border-rose-500');
                inp.classList.add('border-slate-200');
            }
            if (err) {
                err.textContent = '';
                err.classList.add('hidden');
            }
        });
    }

    function pmError(key, msg) {
        var f = pmForm.querySelector('[data-f="' + key + '"]');
        if (!f) { return; }
        var inp = f.querySelector('input');
        var err = f.querySelector('.pm-err');
        if (inp) {
            inp.classList.remove('border-slate-200');
            inp.classList.add('border-rose-500');
        }
        if (err) {
            err.textContent = msg;
            err.classList.remove('hidden');
        }
    }

    function openPm(id) {
        pmEditing = id != null ? methods.filter(function (m) { return Number(m.id) === Number(id); })[0] : null;
        clearPmErrors();
        setPmMenuOpen(false);

        if (pmTitle) {
            pmTitle.textContent = pmEditing ? 'Edit payout method' : 'Add payout method';
        }
        if (pmHolder) { pmHolder.value = pmEditing ? (pmEditing.holder || '') : ''; }
        if (pmBank) { pmBank.value = pmEditing ? (pmEditing.bank || '') : ''; }
        if (pmNumber) {
            pmNumber.value = '';
            pmNumber.placeholder = pmEditing ? '•••••' : '9–18 digits';
        }
        if (pmConfirm) {
            pmConfirm.value = '';
            pmConfirm.placeholder = pmEditing ? '•••••' : 'Re-enter account number';
        }
        if (pmIfsc) { pmIfsc.value = pmEditing ? (pmEditing.ifsc || '') : ''; }
        setPmType(pmEditing ? (pmEditing.type || 'Savings') : 'Savings');

        pmModal.classList.remove('hidden');
        pmModal.classList.add('flex');
        pmModal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('overflow-hidden');
        if (pmHolder) { pmHolder.focus(); }
    }

    function closePm() {
        if (pmNumber) { pmNumber.value = ''; }
        if (pmConfirm) { pmConfirm.value = ''; }
        setPmMenuOpen(false);
        pmModal.classList.add('hidden');
        pmModal.classList.remove('flex');
        pmModal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('overflow-hidden');
    }

    /* ------------------------------------------------------------------ *
     * Events
     * ------------------------------------------------------------------ */
    if (pmAdd) {
        pmAdd.addEventListener('click', function () { openPm(null); });
    }
    if (pmX) { pmX.addEventListener('click', closePm); }
    if (pmCancel) { pmCancel.addEventListener('click', closePm); }

    if (pmTypeBtn) {
        pmTypeBtn.addEventListener('click', function () {
            var isOpen = pmTypeMenu && !pmTypeMenu.classList.contains('hidden');
            setPmMenuOpen(!isOpen);
        });
    }

    if (pmTypeMenu) {
        pmTypeMenu.addEventListener('click', function (e) {
            var opt = e.target.closest('button[data-v]');
            if (!opt) { return; }
            setPmType(opt.getAttribute('data-v'));
            setPmMenuOpen(false);
        });
    }

    pmModal.addEventListener('click', function (e) {
        if (e.target === pmModal) {
            closePm();
        } else if (pmTypeWrap && !e.target.closest('#pmType')) {
            setPmMenuOpen(false);
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            if (pmTypeMenu && !pmTypeMenu.classList.contains('hidden')) {
                setPmMenuOpen(false);
                return;
            }
            if (!pmModal.classList.contains('hidden')) {
                closePm();
            }
        }
    });

    pmList.addEventListener('click', function (e) {
        var ed = e.target.closest('[data-pm-edit]');
        if (ed) {
            openPm(Number(ed.getAttribute('data-pm-edit')));
            return;
        }

        var rm = e.target.closest('[data-pm-rm]');
        if (rm) {
            var id = Number(rm.getAttribute('data-pm-rm'));
            var target = methods.filter(function (x) { return Number(x.id) === id; })[0];
            if (!target) { return; }
            if (!window.confirm('Remove ' + target.bank + ' ending in ' + target.last4 + ' as a payout method?')) { return; }

            if (target._sample) {
                methods = methods.filter(function (x) { return Number(x.id) !== id; });
                renderMethods();
                notify('Payment method removed.', false);
                return;
            }

            rm.disabled = true;
            sendMethod({ action: 'remove', id: id })
                .then(function (result) {
                    methods = Array.isArray(result.methods) ? result.methods : [];
                    usingSampleMethods = false;
                    renderMethods();
                    notify('Payment method removed.', false);
                })
                .catch(function (error) {
                    rm.disabled = false;
                    notify(error.message, true);
                });
        }
    });

    pmForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearPmErrors();

        var v = {
            holder: pmHolder ? pmHolder.value.trim() : '',
            bank: pmBank ? pmBank.value.trim() : '',
            number: pmNumber ? pmNumber.value.trim() : '',
            confirm: pmConfirm ? pmConfirm.value.trim() : '',
            ifsc: pmIfsc ? pmIfsc.value.trim().toUpperCase() : ''
        };

        var ok = true;
        if (!v.holder) { pmError('holder', 'Enter the account holder name.'); ok = false; }
        else if (v.holder.length > 180) { pmError('holder', 'Use 180 characters or fewer.'); ok = false; }

        if (!v.bank) { pmError('bank', 'Enter the bank name.'); ok = false; }
        else if (v.bank.length > 120) { pmError('bank', 'Use 120 characters or fewer.'); ok = false; }

        if ((!pmEditing || v.number) && !/^\d{9,18}$/.test(v.number)) {
            pmError('number', 'Enter a valid account number (9–18 digits).');
            ok = false;
        } else if (v.number && v.confirm !== v.number) {
            pmError('confirm', 'Account numbers do not match.');
            ok = false;
        }

        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.ifsc)) {
            pmError('ifsc', 'Enter a valid IFSC code, for example HDFC0001234.');
            ok = false;
        }

        if (!ok) { return; }

        var last4 = v.number ? v.number.slice(-4) : pmEditing.last4;
        var methodPayload = {
            holder: v.holder,
            bank: v.bank,
            last4: last4,
            ifsc: v.ifsc,
            type: pmType
        };

        // If editing one of the initial sample cards locally, update it in memory
        if (pmEditing && pmEditing._sample) {
            methods = methods.map(function (item) {
                if (Number(item.id) !== Number(pmEditing.id)) { return item; }
                return Object.assign({}, item, methodPayload, { status: 'Pending verification' });
            });
            pmForm.reset();
            closePm();
            renderMethods();
            notify('Payout method updated. Verification is pending.', false);
            return;
        }

        if (pmEditing) { methodPayload.id = pmEditing.id; }
        if (pmSubmit) { pmSubmit.disabled = true; }

        sendMethod({ action: pmEditing ? 'update' : 'add', method: methodPayload })
            .then(function (result) {
                methods = Array.isArray(result.methods) ? result.methods : [];
                usingSampleMethods = false;
                pmForm.reset();
                closePm();
                renderMethods();
                notify(pmEditing ? 'Payout method updated. Verification is pending.' : 'Payout method saved. Verification is pending.', false);
            })
            .catch(function (error) {
                notify(error.message, true);
            })
            .then(function () {
                if (pmSubmit) { pmSubmit.disabled = false; }
            });
    });

    /* ------------------------------------------------------------------ *
     * Initial Load
     * ------------------------------------------------------------------ */
    function loadMethods() {
        requestJson(methodsUrl, { method: 'GET' })
            .then(function (result) {
                var serverMethods = Array.isArray(result.methods) ? result.methods : [];
                if (serverMethods.length) {
                    methods = serverMethods;
                    usingSampleMethods = false;
                } else {
                    methods = DEFAULT_SAMPLE_METHODS.slice();
                    usingSampleMethods = true;
                }
                renderMethods();
            })
            .catch(function () {
                methods = DEFAULT_SAMPLE_METHODS.slice();
                usingSampleMethods = true;
                renderMethods();
            });
    }

    setPmType('Savings');
    loadMethods();
})();
