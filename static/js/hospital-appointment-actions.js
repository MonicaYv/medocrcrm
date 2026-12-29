(function () {
    "use strict";

    const $page = document.getElementById("bookingsPage");
    const $menu = document.getElementById("bkRowActionMenu");
    if (!$page || !$menu) return;

    let activeTriggerBtn = null;

    function isThreeDotButton(btn) {
        if (!btn) return false;
        if (btn.hasAttribute("data-bk-more")) return true;
        const icons = btn.querySelectorAll(".material-symbols-outlined");
        return Array.from(icons).some((icon) => icon.textContent.trim() === "more_horiz");
    }

    function positionMenu(triggerBtn) {
        $menu.style.visibility = "hidden";
        $menu.style.left = "0px";
        $menu.style.top = "0px";
        $menu.classList.remove("hidden");

        // Measure effective CSS-pixel scale so positioning stays accurate even with body zoom (e.g. zoom: 0.8)
        const zeroRect = $menu.getBoundingClientRect();
        $menu.style.left = "100px";
        const shiftedRect = $menu.getBoundingClientRect();
        const scale = (shiftedRect.left - zeroRect.left) / 100 || 1;

        const btnRect = triggerBtn.getBoundingClientRect();
        const menuRect = $menu.getBoundingClientRect();
        const margin = 8;

        let targetLeft = btnRect.right - menuRect.width;
        if (targetLeft < margin) targetLeft = margin;
        if (targetLeft + menuRect.width > window.innerWidth - margin) {
            targetLeft = window.innerWidth - menuRect.width - margin;
        }

        let targetTop = btnRect.bottom + 6;
        if (targetTop + menuRect.height > window.innerHeight - margin) {
            const aboveTop = btnRect.top - menuRect.height - 6;
            if (aboveTop >= margin) targetTop = aboveTop;
        }

        $menu.style.left = ((targetLeft - zeroRect.left) / scale) + "px";
        $menu.style.top = ((targetTop - zeroRect.top) / scale) + "px";
        $menu.style.visibility = "";
    }

    function openMenu(triggerBtn) {
        activeTriggerBtn = triggerBtn;
        positionMenu(triggerBtn);
    }

    function closeMenu() {
        $menu.classList.add("hidden");
        $menu.style.visibility = "";
        activeTriggerBtn = null;
    }

    // Event delegation across tbody so any current or future rows work automatically
    $page.addEventListener("click", function (e) {
        const btn = e.target.closest("tbody button");
        if (!btn || !isThreeDotButton(btn)) return;

        e.stopPropagation();
        if (activeTriggerBtn === btn && !$menu.classList.contains("hidden")) {
            closeMenu();
            return;
        }
        openMenu(btn);
    });

    $menu.addEventListener("click", function (e) {
        const actionBtn = e.target.closest("[data-bk-menu-action]");
        if (!actionBtn) return;
        closeMenu();
    });

    document.addEventListener("click", function (e) {
        if ($menu.classList.contains("hidden")) return;
        if ($menu.contains(e.target)) return;
        if (activeTriggerBtn && activeTriggerBtn.contains(e.target)) return;
        closeMenu();
    });

    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeMenu();
    });

    window.addEventListener("resize", closeMenu);
    window.addEventListener("scroll", closeMenu, true);
})();
