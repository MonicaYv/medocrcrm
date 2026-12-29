document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("autobid-toggle");
    if (!toggle) return;

    const API_URL = "/appointment/autobid-toggle";

    toastr.options = {
        closeButton: true,
        progressBar: true,
        positionClass: "toast-top-right",
        timeOut: 5000,
        extendedTimeOut: 1000,
        preventDuplicates: true
    };

    async function parseApiResponse(response) {
        const text = await response.text();
        try {
            return text ? JSON.parse(text) : {};
        } catch (error) {
            console.error("Autobid API returned a non-JSON response:", text);
            throw new Error(`Server error (${response.status}). Check the Django terminal.`);
        }
    }

    function getCSRFToken() {
        const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/);
        return match ? decodeURIComponent(match[1]) : "";
    }

    async function loadAutobidStatus() {
        toggle.disabled = true;
        try {
            const response = await fetch(API_URL, {
                credentials: "same-origin",
                headers: { "Accept": "application/json" }
            });
            const data = await response.json();
            if (!response.ok) {
                console.warn("Autobid status:", data.detail);
                toggle.checked = false;
                return;
            }
            toggle.checked = data.autobid_enabled;
        } catch (error) {
            console.error("Unable to load Autobid status:", error);
            toggle.checked = false;
        } finally {
            toggle.disabled = false;
        }
    }

    toggle.addEventListener("change", async () => {
        const enable = toggle.checked;
        toggle.disabled = true;
        try {
            const response = await fetch(API_URL, {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "X-CSRFToken": getCSRFToken()
                },
                body: JSON.stringify({ enable })
            });
            const data = await parseApiResponse(response);
            if (!response.ok) throw new Error(data.detail || "Unable to update Autobid");

            toggle.checked = data.autobid_enabled;
            toastr.success(data.message || (enable ? "Autobid enabled" : "Autobid disabled"), "Autobid");
        } catch (error) {
            toggle.checked = !enable;
            toastr.error(error.message, "Autobid");
            console.error("Autobid update error:", error);
        } finally {
            toggle.disabled = false;
        }
    });

    loadAutobidStatus();
});

/* Service Requests: three-dots popup (View Bid / Submit Bid) */
document.addEventListener("DOMContentLoaded", () => {
    let openToggle = null;
    let openMenu = null;

    function closeActionMenu() {
        if (openMenu) {
            openMenu.classList.add("hidden");
            openMenu.classList.remove("bottom-full", "mb-1");
            openMenu.classList.add("top-full", "mt-1");
        }
        if (openToggle) openToggle.setAttribute("aria-expanded", "false");
        openToggle = null;
        openMenu = null;
    }

    function showActionMenu(toggle) {
        const menu = toggle.parentElement.querySelector(".request-action-menu");
        if (!menu) return;
        menu.classList.remove("hidden");

        // Flip upwards if the popup would be cut off at the bottom
        const scroller = toggle.closest(".overflow-x-auto");
        const limit = Math.min(
            scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight,
            window.innerHeight
        );
        if (toggle.getBoundingClientRect().bottom + menu.offsetHeight + 12 > limit) {
            menu.classList.remove("top-full", "mt-1");
            menu.classList.add("bottom-full", "mb-1");
        }

        toggle.setAttribute("aria-expanded", "true");
        openToggle = toggle;
        openMenu = menu;
    }

    document.addEventListener("click", (event) => {
        const toggle = event.target.closest(".request-action-toggle");
        if (toggle) {
            const wasOpen = openToggle === toggle;
            closeActionMenu();
            if (!wasOpen) showActionMenu(toggle);
            return;
        }
        if (event.target.closest(".request-action-menu")) {
            // Let the .appointment-detail-btn handler run first
            setTimeout(closeActionMenu, 0);
            return;
        }
        closeActionMenu();
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeActionMenu();
    });
    window.addEventListener("resize", closeActionMenu);
    document.addEventListener("scroll", closeActionMenu, true);
});

/* Service Requests: clicking anywhere on a row opens View Bid */
document.addEventListener("DOMContentLoaded", () => {
    document.addEventListener("click", (event) => {
        const row = event.target.closest(".request-row");
        if (!row) return;

        // Buttons, links, fields and the three-dots menu keep their own behaviour
        if (event.target.closest("button, a, input, select, label, .request-action-menu")) return;

        // Don't open while the user is selecting text
        if (window.getSelection().toString()) return;

        const viewBid = row.querySelector('.request-action-menu [data-can-bid="false"]');
        // Wait for this click to finish so it can't immediately close the popup
        if (viewBid) setTimeout(() => viewBid.click(), 0);
    });
});