/**
 * hospital-policies.js
 * Dynamic policy content, version metadata, and explicit per-hospital acceptance
 * for Hospital Settings -> Policies (Terms of Usage | Privacy Policy | Disclaimer).
 */
(function () {
    'use strict';

    var page = document.getElementById('hospital-policies-page');
    var tabButtons = Array.prototype.slice.call(document.querySelectorAll('[data-policy-tab]'));
    var tabPanels = Array.prototype.slice.call(document.querySelectorAll('[data-policy-panel]'));
    var feedbackEl = document.getElementById('policy-feedback');
    if (!page || !tabButtons.length || !tabPanels.length) { return; }

    var apiUrl = page.getAttribute('data-api-url') || '/settings/api/hospital-settings/';
    var policiesState = {};
    var feedbackTimer = null;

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
        var input = page.querySelector('[name="csrfmiddlewaretoken"]');
        var meta = document.querySelector('meta[name="csrf-token"]');
        return getCookie('csrftoken') || (input && input.value) || (meta && meta.content) || '';
    }

    function showFeedback(message, isError) {
        if (!feedbackEl) { return; }
        feedbackEl.classList.remove('hidden', 'bg-rose-50', 'text-rose-700', 'border', 'border-rose-200', 'bg-emerald-50', 'text-emerald-700', 'border-emerald-200');
        if (isError) {
            feedbackEl.classList.add('bg-rose-50', 'text-rose-700', 'border', 'border-rose-200');
        } else {
            feedbackEl.classList.add('bg-emerald-50', 'text-emerald-700', 'border', 'border-emerald-200');
        }
        feedbackEl.textContent = message;
        clearTimeout(feedbackTimer);
        feedbackTimer = setTimeout(function () {
            feedbackEl.classList.add('hidden');
        }, 4000);
    }

    function formatAcceptedDate(isoString) {
        if (!isoString) { return ''; }
        var dt = new Date(isoString);
        if (isNaN(dt.getTime())) { return ''; }
        return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function renderPolicy(key, policy) {
        var titleEl = document.querySelector('[data-policy-title="' + key + '"]');
        var metaEl = document.querySelector('[data-policy-meta="' + key + '"]');
        var statusEl = document.querySelector('[data-policy-status="' + key + '"]');
        var acceptBtn = document.querySelector('[data-policy-accept="' + key + '"]');
        var bodyEl = document.querySelector('[data-policy-body="' + key + '"]');
        if (!policy) { return; }

        if (titleEl) { titleEl.textContent = policy.title || key; }
        if (metaEl) {
            var metaText = 'Version ' + (policy.version || '1.0') + ' \u2022 Last updated ' + (policy.last_updated || '');
            if (key === 'terms' && policy.accepted && policy.accepted_at) {
                var acceptedDate = formatAcceptedDate(policy.accepted_at);
                if (acceptedDate) {
                    metaText += ' \u2022 Accepted on ' + acceptedDate;
                }
            }
            metaEl.textContent = metaText;
        }

        if (statusEl) {
            statusEl.className = 'inline-flex items-center justify-center px-3 py-1 rounded-full heading-12 font-semibold';
            if (policy.accepted) {
                statusEl.classList.add('bg-light-blue-2', 'text-primary-blue');
                statusEl.textContent = 'Accepted';
            } else {
                statusEl.classList.add('bg-amber-50', 'text-amber-700');
                statusEl.textContent = 'Not Accepted';
            }
        }

        if (acceptBtn) {
            if (policy.accepted) {
                acceptBtn.classList.add('hidden');
                acceptBtn.disabled = true;
            } else {
                acceptBtn.classList.remove('hidden');
                acceptBtn.disabled = false;
                acceptBtn.textContent = 'Accept';
            }
        }

        if (bodyEl) {
            var sections = Array.isArray(policy.sections) ? policy.sections : [];
            if (!sections.length) {
                bodyEl.innerHTML = '<p class="heading-13 text-ashy-blue">No policy content available.</p>';
                return;
            }
            bodyEl.innerHTML = sections.map(function (sec) {
                var blocks = Array.isArray(sec.blocks) ? sec.blocks : [];
                var contentHtml = '';
                var listItems = [];

                function flushList() {
                    if (!listItems.length) { return; }
                    contentHtml += '<ul class="list-decimal pl-5 space-y-1 heading-13 text-ashy-blue font-normal max-w-2xl">' +
                        listItems.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') +
                        '</ul>';
                    listItems = [];
                }

                blocks.forEach(function (blk) {
                    if (blk.type === 'li') {
                        listItems.push(blk.text);
                    } else {
                        flushList();
                        contentHtml += '<p class="heading-13 text-ashy-blue font-normal max-w-2xl">' + esc(blk.text) + '</p>';
                    }
                });
                flushList();

                return '<div class="rounded-xl bg-light-blue-2 border border-kyc-border p-4 sm:p-5 flex flex-col gap-1.5">' +
                    '<h3 class="heading-14 font-bold text-dark-black">' + esc(sec.title) + '</h3>' +
                    contentHtml +
                    '</div>';
            }).join('');
        }
    }

    function renderAllPolicies(policies) {
        policiesState = policies || {};
        ['terms', 'privacy', 'disclaimer'].forEach(function (key) {
            if (policiesState[key]) {
                renderPolicy(key, policiesState[key]);
            }
        });
    }

    function loadPolicies() {
        fetch(apiUrl, { method: 'GET', credentials: 'same-origin' })
            .then(function (resp) {
                return resp.json().then(function (data) {
                    if (!resp.ok || !data.success) {
                        throw new Error((data && data.message) || 'Failed to load policies.');
                    }
                    return data;
                });
            })
            .then(function (data) {
                renderAllPolicies(data.policies || {});
            })
            .catch(function (err) {
                showFeedback(err.message || 'Unable to load policies.', true);
                ['terms', 'privacy', 'disclaimer'].forEach(function (key) {
                    var statusEl = document.querySelector('[data-policy-status="' + key + '"]');
                    var bodyEl = document.querySelector('[data-policy-body="' + key + '"]');
                    if (statusEl) { statusEl.textContent = 'Unavailable'; }
                    if (bodyEl) { bodyEl.innerHTML = '<p class="heading-13 text-rose-600">Unable to load policy content.</p>'; }
                });
            });
    }

    function acceptPolicy(key, btn) {
        var policy = policiesState[key];
        if (!policy || policy.accepted) { return; }

        btn.disabled = true;
        btn.textContent = 'Accepting...';

        fetch(apiUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCsrfToken()
            },
            body: JSON.stringify({
                section: 'accept_policy',
                data: {
                    policy_type: key,
                    version: policy.version
                }
            })
        })
            .then(function (resp) {
                return resp.json().then(function (data) {
                    if (!resp.ok || !data.success) {
                        throw new Error((data && data.message) || 'Failed to accept policy.');
                    }
                    return data;
                });
            })
            .then(function (data) {
                renderAllPolicies(data.policies || {});
                showFeedback(data.message || 'Policy accepted.', false);
            })
            .catch(function (err) {
                btn.disabled = false;
                btn.textContent = 'Accept';
                showFeedback(err.message || 'Unable to accept policy.', true);
            });
    }

    function activatePolicyTab(target) {
        tabButtons.forEach(function (btn) {
            var active = btn.getAttribute('data-policy-tab') === target;
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
            btn.classList.toggle('text-primary-blue', active);
            btn.classList.toggle('border-primary-blue', active);
            btn.classList.toggle('font-semibold', active);
            btn.classList.toggle('text-east-bay', !active);
            btn.classList.toggle('border-transparent', !active);
            btn.classList.toggle('font-medium', !active);
        });

        tabPanels.forEach(function (panel) {
            var show = panel.getAttribute('data-policy-panel') === target;
            panel.classList.toggle('hidden', !show);
            panel.classList.toggle('flex', show);
        });
    }

    tabButtons.forEach(function (btn, index) {
        btn.addEventListener('click', function () {
            activatePolicyTab(btn.getAttribute('data-policy-tab'));
        });

        btn.addEventListener('keydown', function (e) {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') { return; }
            e.preventDefault();
            var nextIndex = e.key === 'ArrowRight'
                ? (index + 1) % tabButtons.length
                : (index - 1 + tabButtons.length) % tabButtons.length;
            tabButtons[nextIndex].focus();
            activatePolicyTab(tabButtons[nextIndex].getAttribute('data-policy-tab'));
        });
    });

    document.querySelectorAll('[data-policy-accept]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            acceptPolicy(btn.getAttribute('data-policy-accept'), btn);
        });
    });

    activatePolicyTab('terms');
    loadPolicies();
})();
