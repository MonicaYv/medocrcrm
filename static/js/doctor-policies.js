/**
 * doctor-policies.js
 * Dynamic policy loader & tab switching for Doctor Settings -> Policies
 * (Terms of Usage | Privacy Policy | Disclaimer).
 */
(function () {
    'use strict';

    var root = document.querySelector('.main-content[data-settings-api]') || document.querySelector('.main-content');
    var settingsApi = (root && root.getAttribute('data-settings-api')) || '/settings/api/doctor-settings/';
    var tabButtons = Array.prototype.slice.call(document.querySelectorAll('[data-policy-tab]'));
    var tabPanels = Array.prototype.slice.call(document.querySelectorAll('[data-policy-panel]'));
    if (!tabButtons.length || !tabPanels.length) { return; }

    function renderMessageBox(container, message, isError) {
        container.replaceChildren();
        var box = document.createElement('div');
        box.className = isError
            ? 'rounded-xl bg-rose-50 border border-rose-200 p-4 sm:p-5 text-rose-700 heading-13'
            : 'rounded-xl bg-light-blue-2 border border-kyc-border p-4 sm:p-5 text-ashy-blue heading-13';
        box.textContent = message;
        container.appendChild(box);
    }

    function renderPolicies(policies) {
        tabPanels.forEach(function (panel) {
            var key = panel.getAttribute('data-policy-panel');
            var policy = policies && policies[key];
            var titleEl = panel.querySelector('[data-policy-title]');
            var metaEl = panel.querySelector('[data-policy-meta]');
            var badgeEl = panel.querySelector('[data-policy-badge]');
            var sectionsEl = panel.querySelector('[data-policy-sections]');
            if (!policy) {
                if (metaEl) { metaEl.textContent = 'Unavailable'; }
                if (badgeEl) { badgeEl.textContent = ''; badgeEl.classList.add('hidden'); }
                if (sectionsEl) { renderMessageBox(sectionsEl, 'No policy content available.', false); }
                return;
            }
            if (titleEl && policy.title) { titleEl.textContent = policy.title; }
            if (metaEl) {
                var parts = [];
                if (policy.version) { parts.push('Version ' + policy.version); }
                if (policy.last_updated) { parts.push('Last updated ' + policy.last_updated); }
                metaEl.textContent = parts.join(' \u2022 ');
            }
            if (badgeEl) {
                if (policy.badge) {
                    badgeEl.textContent = policy.badge;
                    badgeEl.classList.remove('hidden');
                } else {
                    badgeEl.textContent = '';
                    badgeEl.classList.add('hidden');
                }
            }
            if (sectionsEl) {
                var sections = Array.isArray(policy.sections) ? policy.sections : [];
                if (!sections.length) {
                    renderMessageBox(sectionsEl, 'No policy sections available.', false);
                    return;
                }
                sectionsEl.replaceChildren();
                sections.forEach(function (sec) {
                    var card = document.createElement('div');
                    card.className = 'rounded-xl bg-light-blue-2 border border-kyc-border p-4 sm:p-5 flex flex-col gap-1.5';
                    var h3 = document.createElement('h3');
                    h3.className = 'heading-14 font-bold text-dark-black';
                    h3.textContent = sec.title || '';
                    var p = document.createElement('p');
                    p.className = 'heading-13 text-ashy-blue font-normal max-w-2xl whitespace-pre-line';
                    p.textContent = sec.text || '';
                    card.appendChild(h3);
                    card.appendChild(p);
                    sectionsEl.appendChild(card);
                });
            }
        });
    }

    function loadPolicies() {
        return fetch(settingsApi, {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
        })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error('Failed to load policies (' + response.status + ')');
                }
                return response.json();
            })
            .then(function (data) {
                if (!data || data.success === false || !data.policies) {
                    throw new Error((data && data.message) || 'Invalid policy response.');
                }
                renderPolicies(data.policies);
            })
            .catch(function (err) {
                tabPanels.forEach(function (panel) {
                    var metaEl = panel.querySelector('[data-policy-meta]');
                    var badgeEl = panel.querySelector('[data-policy-badge]');
                    var sectionsEl = panel.querySelector('[data-policy-sections]');
                    if (metaEl) { metaEl.textContent = 'Error loading policy'; }
                    if (badgeEl) { badgeEl.textContent = ''; badgeEl.classList.add('hidden'); }
                    if (sectionsEl) {
                        renderMessageBox(sectionsEl, (err && err.message) || 'Unable to load policies right now.', true);
                    }
                });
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

    activatePolicyTab('terms');
    loadPolicies();
})();
