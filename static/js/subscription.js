/* =========================
   CSRF TOKEN (Django Safe)
========================= */
function getCSRFToken() {
    let cookieValue = null;
    if (document.cookie && document.cookie !== '') {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i].trim();
            if (cookie.startsWith('csrftoken=')) {
                cookieValue = decodeURIComponent(
                    cookie.substring('csrftoken='.length)
                );
                break;
            }
        }
    }
    return cookieValue;
}

/* =========================
   POPUP HANDLERS
========================= */
$(document).on("click", ".popup-btn", function () {
    const popupId = $(this).data("popup");
    $("." + popupId).removeClass("hidden").addClass("flex");
});

$(document).on("click", ".close-popup", function () {
    const popupId = $(this).data("popup");
    $(this).closest("." + popupId).addClass("hidden").removeClass("flex");
});

$(document).on("click", ".close-payment-success-popup", function () {
    $(".paymentSuccessPopup").addClass("hidden");
});

$(document).on("click", ".close-insufficient-balance-popup", function () {
    $(".insufficientBalancePopup").addClass("hidden");
});

$(document).on("click", ".close-payment-failed-popup", function () {
    $(".paymentFailedPopup").addClass("hidden");
});

$(document).on("click", ".try-again-btn", function () {
    $(".paymentFailedPopup").addClass("hidden");
    $(".paymentDetailsPopup").removeClass("hidden");
});

/* =========================
   INFO TOOLTIP
========================= */
function setupInfoTooltip() {
    if ($(window).width() > 768) {
        $('.info-container').hover(
            function () {
                $(this).find('.info-section').removeClass('hidden');
            },
            function () {
                $(this).find('.info-section').addClass('hidden');
            }
        );
    } else {
        $('.info-icon-subscription').on('click', function (e) {
            e.stopPropagation();
            $(this).siblings('.info-section').toggleClass('hidden');
        });

        $(document).on('click', function (e) {
            if (!$(e.target).closest('.info-container').length) {
                $('.info-section').addClass('hidden');
            }
        });
    }
}

$(window).on('resize', function () {
    $('.info-section').addClass('hidden');
});

/* =========================
   SUBSCRIPTION STATUS
========================= */
function formatINR(value) {
    const num = Number(value);
    if (!isFinite(num)) return "₹0";
    return "₹" + num.toLocaleString("en-IN", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    });
}

// Keep the Payment Details popup's balance in sync with the Advance wallet.
function renderAdvanceBalance(value) {
    $("#advance-balance").text(formatINR(value));
}

// The plan is paid from the Advance balance. Mark "Pay Now" as unaffordable
// instead of natively disabling it, so a click can still explain why and offer
// the "Submit Advance" shortcut.
function updatePayNowAvailability(available, amountsValid) {
    const valid = amountsValid !== false;
    $(".pay-now-btn")
        .toggleClass("opacity-50", !available || !valid)
        .toggleClass("cursor-not-allowed", !valid)
        .prop("disabled", !valid)
        .attr("data-can-pay", available ? "1" : "0")
        .attr("data-amounts-valid", valid ? "1" : "0");
}

function renderPaymentDetails(price, gst, total) {
    const p = Number(price);
    const g = Number(gst);
    const t = Number(total);
    const valid =
        price !== undefined && price !== null && price !== "" &&
        gst !== undefined && gst !== null && gst !== "" &&
        total !== undefined && total !== null && total !== "" &&
        isFinite(p) && p > 0 &&
        isFinite(g) && g >= 0 &&
        isFinite(t) && t > 0;

    $("#sub-plan-fee").text(valid ? formatINR(p) : "Unavailable");
    $("#sub-plan-gst").text(valid ? formatINR(g) : "Unavailable");
    $("#sub-plan-total").text(valid ? formatINR(t) : "Unavailable");
    if ($(".free-plan-price").length) {
        $(".free-plan-price").text(valid ? formatINR(p) : "Unavailable");
    }
    return valid;
}

$(document).ready(function () {
    setupInfoTooltip();

    $.ajax({
        url: "/settings/subscription/status/",
        method: "GET",
        success: function (res) {
            const amountsValid = renderPaymentDetails(res.price, res.gst, res.total);
            if (res.advance_balance !== undefined) {
                renderAdvanceBalance(res.advance_balance);
                updatePayNowAvailability(
                    (!res.has_subscription || res.is_expired) &&
                        amountsValid &&
                        Number(res.advance_balance) >= Number(res.total),
                    amountsValid
                );
            } else {
                updatePayNowAvailability(false, amountsValid);
            }

            if (!res.has_subscription) {
                $(".free-plan-section").removeClass("hidden");
                $(".premium-plan-section").addClass("hidden");
            } else {
                $(".free-plan-section").addClass("hidden");
                $(".premium-plan-section").removeClass("hidden");

                $(".premium-plan-section p:contains('Active Plan')")
                    .text("Active Plan : " + res.plan);

                $(".premium-plan-section .subscription-expiry-date")
                    .text(res.expiry_date || "-");

                // $(".premium-plan-section .subscription-expiry-status")
                //     .text(res.is_expired ? "(Expired)" : "(Active)")
                //     .toggleClass("text-strong-red", Boolean(res.is_expired))
                //     .toggleClass("text-green-600", !res.is_expired);


                $(".premium-plan-section .subscription-expiry-status")
                    .text(
                       res.is_expired
                          ? "(Expired)"
                          : `(${res.days_left} days left)`
                    )
                    .toggleClass("text-strong-red", Boolean(res.is_expired))
                    .toggleClass("text-green-600", !res.is_expired);

                $(".premium-plan-section .subscription-action-btn")
                    .attr("data-popup", res.is_expired ? "paymentDetailsPopup" : "cancelSubscriptionPopup")
                    .find("span")
                    .text(res.is_expired ? "Subscribe Now" : "Cancel Subscription");

                $(".premium-plan-section .font-bold.text-base")
                    .html("&#8377;" + res.price);
            }
            if (res.validity_days) {
                $(".subscription-validity-days").text(res.validity_days);
            }
        },
        error: function () {
            console.error("Failed to fetch subscription status");
        }
    });

    loadAutobidStatus();
});

/* =========================
   AUTO BID TOGGLE
========================= */
function loadAutobidStatus() {
    const $toggles = $(".autobid-toggle");
    if (!$toggles.length) return;

    $toggles.prop("disabled", true);
    $.ajax({
        url: "/appointment/autobid-toggle",
        method: "GET",
        headers: { "Accept": "application/json" },
        success: function (res) {
            $toggles.prop("checked", Boolean(res && res.autobid_enabled));
        },
        error: function () {
            $toggles.prop("checked", false);
        },
        complete: function () {
            $toggles.prop("disabled", false);
        }
    });
}

$(document).on("change", ".autobid-toggle", function () {
    const $toggles = $(".autobid-toggle");
    const enable = $(this).is(":checked");
    $toggles.prop("disabled", true);

    $.ajax({
        url: "/appointment/autobid-toggle",
        type: "POST",
        contentType: "application/json",
        headers: {
            "Accept": "application/json",
            "X-CSRFToken": getCSRFToken()
        },
        data: JSON.stringify({ enable: enable }),
        success: function (res) {
            const enabled = Boolean(res && res.autobid_enabled);
            $toggles.prop("checked", enabled);
            if (window.toastr) {
                window.toastr.success((res && res.message) || (enabled ? "Autobid enabled" : "Autobid disabled"), "Autobid");
            }
        },
        error: function (xhr) {
            $toggles.prop("checked", !enable);
            const res = xhr.responseJSON || {};
            const msg = res.detail || "Unable to update Autobid";
            if (window.toastr) {
                window.toastr.error(msg, "Autobid");
            } else {
                window.alert(msg);
            }
        },
        complete: function () {
            $toggles.prop("disabled", false);
        }
    });
});

/* =========================
   PAY NOW (SUBSCRIBE)
========================= */
$(document).on("click", ".pay-now-btn", function () {
    const $btn = $(this);

    if ($btn.attr("data-amounts-valid") === "0") {
        return;
    }

    // Known up-front shortfall: explain and point at the Advance screen.
    if ($btn.attr("data-can-pay") === "0") {
        $(".paymentDetailsPopup").addClass("hidden");
        $(".insufficientBalancePopup").removeClass("hidden");
        return;
    }

    // Guard against double submits while the request is in flight.
    if ($btn.data("inFlight")) return;
    $btn.data("inFlight", true);

    $.ajax({
        url: "/settings/subscription/subscribe/",
        type: "POST",
        headers: {
            "X-CSRFToken": getCSRFToken()
        },
        success: function (res) {
            // Reflect the debited balance immediately so the section updates
            // without a full page reload.
            if (res.advance_balance !== undefined) {
                renderAdvanceBalance(res.advance_balance);
            }
            updatePayNowAvailability(false);
            if (res.points_earned !== undefined) {
                $(".subscription-points-earned").text(res.points_earned);
            }
            if (typeof window.reloadDoctorSubscriptionHistory === "function") {
                window.reloadDoctorSubscriptionHistory();
            }
            if (typeof window.reloadHospitalSubscriptionHistory === "function") {
                window.reloadHospitalSubscriptionHistory();
            }
            const $tierBadge = $("#sidebar-seller-tier");
            const badgeRole = String($tierBadge.data("role") || "").toLowerCase();
            if ($tierBadge.length && (badgeRole === "hospital" || badgeRole === "doctor" || badgeRole === "lab")) {
                $("#sidebar-seller-tier-label").text("Premium Seller");
            }
            $(".paymentDetailsPopup").addClass("hidden");
            $(".free-plan-section").addClass("hidden");
            $(".premium-plan-section").removeClass("hidden");
            $(".paymentSuccessPopup").removeClass("hidden");
        },
        error: function (xhr) {
            const res = xhr.responseJSON || {};
            $btn.data("inFlight", false);

            if (res.insufficient) {
                $(".paymentDetailsPopup").addClass("hidden");
                $(".insufficientBalancePopup").removeClass("hidden");
                if (res.advance_balance !== undefined) {
                    renderAdvanceBalance(res.advance_balance);
                }
                updatePayNowAvailability(false);
                return;
            }

            if (res.already_subscribed) {
                $(".paymentDetailsPopup").addClass("hidden");
                updatePayNowAvailability(false);
                if (window.toastr) {
                    window.toastr.error(res.message || "You already have an active Premium subscription.");
                }
                return;
            }

            // Genuine failure - allow a retry.
            $btn.removeClass("opacity-50").attr("data-can-pay", "1");
            $(".paymentFailedPopup").removeClass("hidden");
        }
    });
});

/* =========================
   CANCEL SUBSCRIPTION
========================= */
$(document).on("click", ".end-subs-btn", function () {
    $.ajax({
        url: "/settings/subscription/cancel/",
        type: "POST",
        headers: {
            "X-CSRFToken": getCSRFToken()
        },
        success: function () {
            $(".cancelSubscriptionPopup").addClass("hidden");
            location.reload();
        },
        error: function () {
            toastr.error("Failed to cancel subscription");
        }
    });
});
