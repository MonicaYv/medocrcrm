/**
 * hospital-policies.js
 * Tab switching for Hospital Settings -> Policies
 * (Terms of Usage | Privacy Policy | Disclaimer).
 */
(function () {
    'use strict';

    var tabButtons = Array.prototype.slice.call(document.querySelectorAll('[data-policy-tab]'));
    var tabPanels = Array.prototype.slice.call(document.querySelectorAll('[data-policy-panel]'));
    if (!tabButtons.length || !tabPanels.length) { return; }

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
})();
