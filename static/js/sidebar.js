$(document).ready(function () {
    const mobileSidebar = window.matchMedia("(max-width: 767px)");
    function setMobileSidebar(open) {
        const sidebar = $(".sidebar");
        sidebar.toggleClass("sidebar-mobile-open", open)
            .toggleClass("sidebar-mobile-closed", !open);
        $(".show-sidebar-toggle").toggleClass("hidden", open).toggleClass("flex", !open);
        sidebar.find(".menu-toggle").toggle(open);
    }

    if (mobileSidebar.matches) setMobileSidebar(false);
    // ----------------------------
    // Sidebar toggle functionality
    // ----------------------------
    $(".menu-toggle").click(function () {
        if (mobileSidebar.matches) {
            setMobileSidebar(false);
            return;
        }
        const sidebar = $(".sidebar");

        sidebar.removeClass("translate-x-0").addClass("absolute -translate-x-full");
        $(".main-content").addClass("w-full");
        $(".menu-toggle").hide();
        $(".show-sidebar-toggle").removeClass("hidden").addClass("flex");
    });

    $(".show-sidebar-toggle").click(function () {
        if (mobileSidebar.matches) {
            setMobileSidebar(true);
            return;
        }
        const sidebar = $(".sidebar");

        sidebar.removeClass("absolute -translate-x-full").addClass("translate-x-0");
        $(".main-content").removeClass("w-full");
        $(".menu-toggle").show();
        $(".show-sidebar-toggle").removeClass("flex").addClass("hidden");
    });

    $(document).on("keydown", function (event) {
        if (event.key === "Escape" && mobileSidebar.matches) setMobileSidebar(false);
    });

    // $(document).on("click", "#refer-earn-invite-button", async function () {
    //     const inviteUrl = new URL(this.dataset.inviteUrl, window.location.origin).href;
    //     const message = `Join me on Medoc CRM: ${inviteUrl}`;
    //     try {
    //         if (navigator.share) {
    //             await navigator.share({ title: "Join Medocr CRM", text: "Join me on Medocr CRM", url: inviteUrl });
    //             return;
    //         }
    //         if (navigator.clipboard && window.isSecureContext) {
    //             await navigator.clipboard.writeText(message);
    //         } else {
    //             const temporaryInput = document.createElement("textarea");
    //             temporaryInput.value = message;
    //             temporaryInput.setAttribute("readonly", "");
    //             temporaryInput.style.position = "fixed";
    //             temporaryInput.style.opacity = "0";
    //             document.body.appendChild(temporaryInput);
    //             temporaryInput.select();
    //             const copied = document.execCommand("copy");
    //             temporaryInput.remove();
    //             if (!copied) throw new Error("Clipboard unavailable");
    //         }
    //         if (window.toastr) toastr.success("Invite link copied. Share it with your colleagues.");
    //         else showInviteToast("Invite link copied. Share it with your colleagues.");
    //     } catch (error) {
    //         if (error.name === "AbortError") return;
    //         if (window.toastr) toastr.error("Could not share the invite link. Please try again.");
    //         else showInviteToast("Could not share the invite link. Please try again.", true);
    //     }
    // });
    $(document).on("click", "#refer-earn-invite-button", async function (event) {
       event.preventDefault();

        const inviteUrl = new URL(
           this.dataset.inviteUrl,
           window.location.origin
        ).href;

        const message = `Join me on Medoc CRM: ${inviteUrl}`;

        try {
          // Mobile: Open native share dialog
          if (
            navigator.share &&
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
          ) {
            await navigator.share({
                title: "Join Medocr CRM",
                text: "Join me on Medocr CRM",
                url: inviteUrl
            });

            return;
        }

        // Desktop: Copy invitation link
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(message);
        } else {
            const input = document.createElement("textarea");
            input.value = message;
            input.style.position = "fixed";
            input.style.opacity = "0";

            document.body.appendChild(input);
            input.select();

            const copied = document.execCommand("copy");
            input.remove();

            if (!copied) {
                throw new Error("Copy failed");
            }
        }

        showInviteToast(
            "Invite link copied! Share it with your colleagues."
        );

        } catch (error) {
           if (error.name === "AbortError") return;

           console.error("Invite error:", error);

            showInviteToast(
              "Unable to copy invite link. Please try again.",
               true
            );
       }
    });
    function showInviteToast(message, isError = false) {
        let toast = document.getElementById("refer-earn-toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "refer-earn-toast";
            toast.style.cssText = "position:fixed;right:20px;top:20px;z-index:9999;padding:12px 16px;border-radius:8px;color:#fff;font:600 14px sans-serif;box-shadow:0 4px 16px #0003";
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.style.backgroundColor = isError ? "#c0392b" : "#16803c";
        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => toast.remove(), 3000);
    }

    // ----------------------------
    // Highlight active menu
    // ----------------------------
    const currentPath = window.location.pathname;

    // Define theme styles (if needed later)
    const themeStyles = {
        customers: {
            backgroundColor: "#FF98001A",
            color: "#F79E1B",
            borderRight: "3px solid #F79E1B",
        },
        Advertiser: {
            backgroundColor: "#FF725E1A",
            color: "#FF725E",
            borderRight: "3px solid #FF725E",
        },
        NGO: {
            backgroundColor: "#8F81FF1A",
            color: "#8F81FF",
            borderRight: "3px solid #8F81FF",
        },
        pharmacy: {
            backgroundColor: "#20B2AA1A",
            color: "#20B2AA",
            borderRight: "3px solid #20B2AA",
        },
        client: {
            backgroundColor: "#12345626",
            color: "#123456",
            borderRight: "3px solid #123456",
        },
    };

    // Hospital & Doctor settings dropdown toggle
    $(document).on("click", "#hospital-settings-toggle, #doctor-settings-toggle", function () {
        const prefix = this.id === "doctor-settings-toggle" ? "#doctor-settings" : "#hospital-settings";
        const $submenu = $(prefix + "-submenu");
        const $chevron = $(prefix + "-chevron");
        if (!$submenu.length) return;
        const isHidden = $submenu.hasClass("hidden");
        $submenu.toggleClass("hidden", !isHidden);
        $(this).attr("aria-expanded", isHidden ? "true" : "false");
        if ($chevron.length) {
            $chevron.text(isHidden ? "keyboard_arrow_up" : "keyboard_arrow_down");
        }
    });

    // Loop through sidebar links
    $(".sidebar nav a").not(".sidebar-sublink").each(function () {
        const href = $(this).attr("href");

        // Match href with current path
        if (
            currentPath === href ||
            currentPath.startsWith(href) ||
            (currentPath === "/" && href.includes("index.html")) ||
            (currentPath.includes("purchase-my-cart.html") && href.includes("purchase"))
        ) {
            // ✅ If Django already set active-menu, don't override it
            if (!$(this).hasClass("active-menu")) {
                // Optional: apply fallback active classes if no active-menu
                $(this).addClass("bg-primary-blue text-white font-semibold active-menu pr-5 border-r-2 border-sidebar-border-2 rounded-md");
            }
        }
    });

    // ----------------------------
    // Scrollbar customization
    // ----------------------------
    $(".scroll").each(function () {
        $(this).css("--scroll-thumb-color", "#20B2AA1A");
    });

    // ----------------------------
    // Sidebar hover effects
    // ----------------------------
    $(".sidebar nav a").not(".sidebar-sublink").hover(
        function () {
            if (!$(this).hasClass("bg-blue-50") && !$(this).hasClass("active-menu")) {
                $(this).css("background-color", "#f8f9fa");
            }
        },
        function () {
            if (!$(this).hasClass("bg-blue-50") && !$(this).hasClass("active-menu")) {
                $(this).css("background-color", "");
            }
        }
    );
});
