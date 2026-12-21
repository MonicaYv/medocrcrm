document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("autobid-toggle");

    if (!toggle) return;

    const API_URL = "/appointment/autobid-toggle";

    // Configure Toastr to match the login page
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
            console.error(
                "Autobid API returned a non-JSON response:",
                text
            );

            throw new Error(
                `Server error (${response.status}). Check the Django terminal.`
            );
        }
    }

    // Load current Autobid status
    async function loadAutobidStatus() {
        toggle.disabled = true;

        try {
            const response = await fetch(API_URL, {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            });

            const data = await response.json();

            if (!response.ok) {
                // Don't show a toaster on page refresh
                console.warn("Autobid status:", data.detail);
                toggle.checked = false;
                return;
            }

            toggle.checked = data.autobid_enabled;

        } catch (error) {
            // Log the error without showing a toaster
            console.error("Unable to load Autobid status:", error);
            toggle.checked = false;

        } finally {
            toggle.disabled = false;
        }
    }

    // Enable or disable Autobid
    toggle.addEventListener("change", async () => {
        const previousState = !toggle.checked;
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

            if (!response.ok) {
                throw new Error(
                    data.detail || "Unable to update Autobid"
                );
            }

            toggle.checked = data.autobid_enabled;

            toastr.success(
                data.message ||
                    (enable ? "Autobid enabled" : "Autobid disabled"),
                "Autobid"
            );

        } catch (error) {
            toggle.checked = previousState;

            toastr.error(error.message, "Autobid");
            console.error("Autobid update error:", error);

        } finally {
            toggle.disabled = false;
        }
    });

    function getCSRFToken() {
        const match = document.cookie.match(
            /(?:^|;\s*)csrftoken=([^;]*)/
        );

        return match ? decodeURIComponent(match[1]) : "";
    }

    loadAutobidStatus();
});

/* ------------------------------------------------------------------
   Service Requests table: Actions column three-dots popup
   (View Bid / Submit Bid).

   Kept in its own DOMContentLoaded block so it runs even when the
   Auto Bid toggle is not on the page (the block above returns early).
   Uses event delegation, so it also works for rows that are re-rendered
   by filtering / pagination.

   Markup (in each row's Actions cell):
     .request-action-toggle  -> the three-dots button
     .request-action-menu    -> the popup, absolutely positioned inside
                                the same cell, right under the button
------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
    let openToggle = null;
    let openMenu = null;

    function closeActionMenu() {
        if (openMenu) {
            openMenu.classList.add("hidden");
            // reset to the default "open downwards" position
            openMenu.classList.remove("bottom-full", "mb-1");
            openMenu.classList.add("top-full", "mt-1");
        }
        if (openToggle) {
            openToggle.setAttribute("aria-expanded", "false");
        }
        openToggle = null;
        openMenu = null;
    }

    function showActionMenu(toggle) {
        const menu = toggle.parentElement.querySelector(".request-action-menu");
        if (!menu) return;

        menu.classList.remove("hidden");

        // Open downwards by default; flip upwards if the popup would be cut
        // off by the table's scroll container or by the bottom of the screen.
        const scroller = toggle.closest(".overflow-x-auto");
        const limitBottom = Math.min(
            scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight,
            window.innerHeight
        );
        const toggleRect = toggle.getBoundingClientRect();
        const menuHeight = menu.offsetHeight;

        if (toggleRect.bottom + menuHeight + 12 > limitBottom) {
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
            // Let the existing .appointment-detail-btn handler open the
            // Request Details modal first, then close the popup.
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