/**
 * Appointment Module
 * ------------------
 * - AJAX-based appointment loading
 * - Pagination + tab filtering
 * - Single dynamic modal
 * - Status-based enquiry UI
 */


let currentStatus = "all";
let currentSearch = "";
let currentDateFilter = "";
let currentFilterDate = "";
let currentStartDate = "";
let currentEndDate = "";
function localDateString(value) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function quickDateRange(filter, today) {
  const end = new Date(today);
  const start = new Date(today);
  if (filter === "week") start.setDate(start.getDate() - 6);
  else if (filter === "month") start.setDate(start.getDate() - 29);
  else if (filter === "year") start.setDate(start.getDate() - 364);
  return { start: localDateString(start), end: localDateString(end) };
}

function getAppointmentFilterParams() {
  const params = {};
  if (currentDateFilter) params.date_filter = currentDateFilter;
  if (currentFilterDate) params.date = currentFilterDate;
  if (currentStartDate) params.start_date = currentStartDate;
  if (currentEndDate) params.end_date = currentEndDate;
  return params;
}
// function loadAppointments(status = "all", page = 1) {
function loadAppointments(status = "all", page = 1, search = "") {

    currentStatus = status;

    $("#cards-container").html(
      `<p class="text-center mt-10 text-spanish-gray">
          Loading...
       </p>`
    );

    $.ajax({
      url: "/appointment/ajax/appointments/",
      type: "GET",
    //   data: { status, page },
      data: Object.assign(
        {
          status,
          page,
          search,
        },
        getAppointmentFilterParams()
      ),

      success: function (res) {
        $("#cards-container").html(res.html);
      },

      error: function () {
        $("#cards-container").html(
          `<p class="text-center text-red-500 mt-10">
             Failed to load appointments
           </p>`
        );
      }
    });
}

// $(document).ready(function () {

//   /* ------------------------------
//    * Load Appointments (AJAX)
//    * ------------------------------ */
//   function loadAppointments(status = "all", page = 1) {
//     currentStatus = status;

//     $("#cards-container").html(
//       `<p class="text-center mt-10 text-spanish-gray">Loading...</p>`
//     );

//     $.ajax({
//       url: "/appointment/ajax/appointments/",
//       type: "GET",
//       data: { status, page },
//       success: function (res) {
//         $("#cards-container").html(res.html);
//       },
//       error: function () {
//         $("#cards-container").html(
//           `<p class="text-center text-red-500 mt-10">Failed to load appointments</p>`
//         );
//       }
//     });
//   }

//   loadAppointments("all", 1);
$(document).ready(function () {

// loadAppointments("all", 1);
loadAppointments("all", 1, "");

  // First click inside the custom-date calendar = start date. It is kept here
  // (and NOT sent to the API) until the end date is picked, so a half finished
  // selection can never narrow the appointment list by accident.
  let pendingStartDate = "";
  let appointmentDateRangeToast = null;

  function clearAppointmentDateRangeToast() {
    if (appointmentDateRangeToast && window.toastr) {
      window.toastr.clear(appointmentDateRangeToast);
      appointmentDateRangeToast = null;
    }
  }

  function resetAppointmentDatepicker($picker) {
    const $inline = $picker.find(".datepicker-inline");
    try {
      if ($inline.hasClass("hasDatepicker")) $inline.datepicker("destroy");
    } catch (e) {}
    $inline.removeClass("hasDatepicker").empty();
    return $inline;
  }

  // Update the "Select start date / Select end date" hint shown inside the
  // custom-date calendar. Null-safe so a page without the hint still works.
  function setAppointmentDateStatus($dropdown, text) {
    const $status = $dropdown.find(".appointment-date-status");
    if ($status.length) $status.text(text);
  }

  function setAppointmentDateButtonLabel($dropdown, label) {
    $dropdown.find(".filterToggle [data-active-date-label]").text(label);
  }

  // Open / close the inline appointment calendar.
  // Extracted into one helper so the "Custom date" row and the calendar icon
  // always behave identically (single source of truth for onSelect).
  //
  // Custom date works like the wallet/advance-history custom filter: the first
  // day clicked is the START date, the second one is the END date, and only
  // then is the list reloaded with `date_filter=custom&start_date=..&end_date=..`.
  function openAppointmentDatepicker($dropdown) {
    const $picker = $dropdown.find(".datepicker-container");
    // dropdown.js may have hidden this with an inline style; clear it so the
    // class-based toggle below really shows / hides the picker.
    const pickerHidden =
      $picker.hasClass("hidden") || $picker.css("display") === "none";
    if (!pickerHidden) {
      // Second click on the icon / row closes the calendar again.
      $picker.addClass("hidden");
      return;
    }

    currentDateFilter = "custom";
    currentFilterDate = "";
    // Every time the calendar opens a new start → end selection begins.
    pendingStartDate = "";
    clearAppointmentDateRangeToast();

    // Close the filter list and open the inline calendar instead.
    $dropdown.find(".filterDropdown").addClass("hidden").css("display", "");
    $picker.css("display", "").removeClass("hidden");
    setAppointmentDateStatus($dropdown, "Select start date");

    const $inline = resetAppointmentDatepicker($picker);

    $inline.datepicker({
      dateFormat: "yy-mm-dd",
      changeMonth: true,
      changeYear: true,
      yearRange: "2000:2035",
      onSelect: function (dateText) {
        // FIRST PICK: START DATE — keep the calendar open for the end date.
        if (!pendingStartDate) {
          pendingStartDate = dateText;
          appointmentDateRangeToast = window.toastr
            ? window.toastr.info("Please select an end date.")
            : null;
          // An end date can only be on/after the selected start date.
          $inline.datepicker("option", "minDate", dateText);
          setAppointmentDateStatus(
            $dropdown,
            "Start: " + pendingStartDate + " — Select end date"
          );
          return;
        }

        // SECOND PICK: END DATE — apply the start → end range.
        let rangeStart = pendingStartDate;
        let rangeEnd = dateText;
        if (rangeStart > rangeEnd) {
          const rangeSwap = rangeStart;
          rangeStart = rangeEnd;
          rangeEnd = rangeSwap;
        }

        currentStartDate = rangeStart;
        currentEndDate = rangeEnd;
        labOrdersPage = 1;
        pendingStartDate = "";
        clearAppointmentDateRangeToast();

        setAppointmentDateStatus($dropdown, rangeStart + " to " + rangeEnd);
        setAppointmentDateButtonLabel($dropdown, rangeStart + " – " + rangeEnd);

        // Close the calendar only after the end date has been picked.
        $inline.datepicker("option", "minDate", null);
        $picker.addClass("hidden");
        $dropdown.find(".filterDropdown").addClass("hidden").css("display", "");

        loadAppointments(currentStatus, 1, currentSearch);
        renderLabOrdersTable();
      },
    });
  }

  // Calendar icon toggles the inline picker without selecting a filter yet.
  // This keeps dropdown.js (which only toggles visibility) from fighting
  // appointment.js for `.datepicker-container`.
  $(document).on("click", ".appointment-page .calendar-icon", function (event) {
    event.stopPropagation();
    openAppointmentDatepicker($(this).closest(".dropdown"));
  });

  $(document).on("click", ".filterToggle", function (event) {
    event.stopPropagation();
    $(this).siblings(".filterDropdown").toggleClass("hidden").css("display", "");
  });

  // Support both data-date-filter (doctor/hospital) and legacy lab items
  // that only contain text ("1 Week" / "1 Month" / "1 Year").
  $(document).on("click", "[data-date-filter], .filterDropdown > div", function (event) {
    // Calendar icon clicks are handled by the picker toggle above; ignore
    // them here so a single click doesn't also trigger a filter reload.
    if ($(event.target).closest(".calendar-icon").length) return;
    // Never treat the inline datepicker itself as a filter option.
    if ($(this).closest(".datepicker-container").length) return;
    if ($(this).find(".datepicker-inline").length) return;
    event.stopPropagation();
    let filter = $(this).data("date-filter");
    if (!filter) {
      const label = ($(this).text() || "").toLowerCase();
      if (label.includes("custom")) filter = "custom";
      else if (label.includes("week")) filter = "week";
      else if (label.includes("month")) filter = "month";
      else if (label.includes("year")) filter = "year";
      else return;
    }
    const $dropdown = $(this).closest(".dropdown");
    if (filter === "custom") {
      // Keep the currently applied custom date (if any) so it stays
      // highlighted in the calendar and isn't dropped by a stray click.
      openAppointmentDatepicker($dropdown);
      return;
    }

    if (filter === "clear") {
      currentDateFilter = "";
      currentFilterDate = "";
      currentStartDate = "";
      currentEndDate = "";
      labOrdersPage = 1;
      pendingStartDate = "";
      clearAppointmentDateRangeToast();
      setAppointmentDateButtonLabel($dropdown, "All dates");
      setAppointmentDateStatus($dropdown, "Select start date");
      $dropdown.find(".filterDropdown, .datepicker-container").addClass("hidden").css("display", "");
      loadAppointments(currentStatus, 1, currentSearch);
      renderLabOrdersTable();
      return;
    }

    currentDateFilter = filter;

    currentFilterDate = "";
    currentStartDate = "";
    currentEndDate = "";
    labOrdersPage = 1;
    pendingStartDate = "";
    clearAppointmentDateRangeToast();

    $dropdown.find(".filterDropdown").addClass("hidden").css("display", "");
    setAppointmentDateButtonLabel($dropdown, filter === "week" ? "1 Week" : filter === "month" ? "1 Month" : "1 Year");
    loadAppointments(currentStatus, 1, currentSearch);
    renderLabOrdersTable();
  });

  $(document).on("click", function (event) {
    // Keep the calendar open while the user browses months/years inside it;
    // only a click *outside* should dismiss the filter UI.
    const eventPath = event.originalEvent?.composedPath?.() || [];
    const clickedInsideDatepicker = eventPath.some(
      (node) =>
        node instanceof Element &&
        node.closest(".datepicker-container, .ui-datepicker")
    );
    if (
      clickedInsideDatepicker ||
      $(event.target).closest(".datepicker-container, .ui-datepicker").length
    ) {
      return;
    }
    $(".filterDropdown, .datepicker-container").addClass("hidden").css("display", "");
  });

  /* ------------------------------
   * Tabs
   * ------------------------------ */
  $(".tab-btn-hospital").on("click", function () {
    $(".tab-btn-hospital").removeClass("active-tab-hospital");
    $(this).addClass("active-tab-hospital");

    const tab = $(this).data("tab");

    if (tab === "equipment") {
      $("#tab-content-area > div").addClass("hidden");
      $("#equipment-container").removeClass("hidden");
    } else {
      $("#tab-content-area > div").addClass("hidden");
      $("#appointments-container").removeClass("hidden");
    //   loadAppointments(tab, 1);
      loadAppointments(tab, 1, currentSearch);
    }
  });

  /* ------------------------------
   * Pagination
   * ------------------------------ */
  $("#cards-container").on("click", ".pagination-btn", function () {
    // loadAppointments(currentStatus, $(this).data("page"));
    loadAppointments(
        currentStatus,
        $(this).data("page"),
        currentSearch
    );
  });

  /* ------------------------------
   * Open Appointment Modal
   * ------------------------------ */
  $("#cards-container").on(
    "click",
    ".card-all-pending, .card-all-accepted, .card-all-completed, .card-all-cancelled, .card-all-missed",
    function () {

      const card = $(this);
      const status = (card.data("status") || "").toLowerCase();
      window.currentStatusModal = status;
      const orderId = card.data("order-id") || "-";
      const appointmentId = card.data("id");
      window.currentAppointmentId = appointmentId;
      $(".modal-pending").attr("data-appointment-id", appointmentId);
      console.log("APPOINTMENT ID =", appointmentId);
      const budget = card.data("budget");

      // Basic details
      $("#modal-name").text(card.data("name") || "-");
      $("#modal-gender").text(card.data("gender") || "-");
      $("#modal-age").text(card.data("age") || "-");
      $("#modal-phone").text(card.data("phone") || "-");
      $("#modal-visit-type").text(card.data("visit-type") || "Visit");
      $("#modal-date").text(card.data("date") || "-");
      $("#modal-address").text(card.data("address") || "-");
      $("#modal-service-type").text(card.data("service-type") || "-");
      $("#modal-details").text(card.data("details") || "-");
    //   const attachmentUrl = card.data("attachment") || "";

    //   $(".view-attachment").attr(
    //     "data-file",
    //     attachmentUrl
    //   );
    //   const attachmentUrl = card.data("attachment") || "";

    //   $(".attachment-name").text(
    //     attachmentUrl
    //      ? attachmentUrl.split("/").pop()
    //      : "No Attachment"
    //   );

    //   $(".view-attachment").attr(
    //     "data-file",
    //     attachmentUrl
    //  );
    const attachmentUrl = card.data("attachment") || "";
    console.log("Attachment URL:", attachmentUrl);
    console.log(card);

    $(".attachment-name").text(
      attachmentUrl
       ? attachmentUrl.split("/").pop()
       : "No Attachment"
      );

      $(".view-attachment").attr(
        "data-file",
        attachmentUrl
      );

      $("#modal-order-id").text("Order #" + orderId);
      $("#modal-budget").text(budget ? "₹" + budget : "-");

      /* ------------------------------
       * Status-based enquiry section
       * ------------------------------ */
      if (status === "cancelled") {
        $("#modal-enquiry-detail").html(
          ENQUIRY_TEMPLATES.cancelled(orderId, "Doctor")
        );
      } 
      else if (status === "missed") {
        $("#modal-enquiry-detail").html(
          ENQUIRY_TEMPLATES.missed(orderId)
        );
      } 
      else {
        // pending / accepted / completed
        $("#modal-enquiry-detail").html(
          ENQUIRY_TEMPLATES.pending(orderId, budget, status, appointmentId)
        );
      }

      $(".modal-pending").removeClass("hidden");
    }
  );

/* ------------------------------
 * Close Modal
 * ------------------------------ */
$(document).on("click", ".modal-close-pending", function () {
  $(".modal-pending").addClass("hidden");
});

$(document).on("click", ".modal-pending", function (e) {
  if ($(e.target).is(this)) {
    $(this).addClass("hidden");
  }
});


const ENQUIRY_TEMPLATES = {

  pending: (orderId, budget, status = "pending", appointmentId = "") => `
    <div class="enquiredDetail">
      <div class="flex flex-col mt-4 py-4 gap-4">
        <div class="flex justify-center items-center gap-1">
          <div class="w-2 h-2 bg-dodger-blue rounded-full"></div>
          <div class="w-[138px] h-0.5 flex">
            <div class="w-1/2 h-full bg-dodger-blue"></div>
            <div class="w-1/2 h-full bg-blue-haze"></div>
          </div>
          <div class="w-2 h-2 bg-blue-haze rounded-full"></div>
          <div class="w-[138px] h-0.5 bg-blue-haze"></div>
          <div class="w-2 h-2 bg-blue-haze rounded-full"></div>
          <div class="w-[138px] h-0.5 bg-blue-haze"></div>
          <div class="w-2 h-2 bg-blue-haze rounded-full"></div>
        </div>

        <div class="flex items-center justify-between mx-10">
          <p class="pl-6 text-sm">Enquiry</p>
          <p class="pl-2 text-spanish-gray text-sm">Appointment</p>
          <p class="text-spanish-gray text-sm">Completed</p>
          <p class="text-spanish-gray text-sm">Cancel/Expired</p>
        </div>
      </div>

      <div class="pt-4 flex flex-col gap-2">
        <div class="flex justify-between">
          <p class="text-sm">Order ID</p>
          <p class="text-sm">Budget</p>
        </div>
        <div class="flex justify-between">
          <p class="text-blue-gray text-sm">Order #${orderId}</p>
          <p class="text-dodger-blue text-sm">₹${budget || "-"}</p>
        </div>
      </div>

    ${status === "pending" ? `
      <div class="pt-4 flex justify-center gap-2 mb-2">
        <button class="accept-appointment bg-dodger-blue text-white rounded-lg w-[180px] h-10"
          data-appointment-id="${appointmentId}">
          Accept
        </button>
      </div>
    ` : status === "accepted" ? `
      <div class="pt-4 flex justify-center gap-2 mb-2">
        <button class="cancel-bid-btn border border-strong-red text-strong-red rounded-lg w-[180px] h-10"
          data-appointment-id="${appointmentId}">
          Cancel Appointment
        </button>
      </div>
    ` : ""}
    </div>
  `,

  cancelled: (orderId, cancelledBy = "Doctor") => `
    <div class="enquiredDetail">
      <div class="flex flex-col mt-4 py-4 gap-4">
        <div class="flex justify-center gap-1">
          <div class="w-2 h-2 bg-dodger-blue rounded-full"></div>
          <div class="w-[192px] h-0.5 bg-dodger-blue"></div>
          <div class="w-2 h-2 bg-dodger-blue rounded-full"></div>
          <div class="w-[192px] h-0.5 bg-dodger-blue"></div>
          <div class="w-2 h-2 bg-dodger-blue rounded-full"></div>
        </div>

        <div class="flex justify-between mx-20">
          <p class="text-sm">Enquiry</p>
          <p class="text-sm">Appointment</p>
          <p class="text-sm">Canceled</p>
        </div>
      </div>

      <div class="pt-4 flex flex-col gap-2">
        <div class="flex justify-between">
          <p class="text-sm">Order ID</p>
          <p class="text-sm">Canceled by</p>
        </div>
        <div class="flex justify-between">
          <p class="text-blue-gray text-sm">Order #${orderId}</p>
          <p class="text-strong-red text-sm">${cancelledBy}</p>
        </div>
      </div>
    </div>
  `,

  missed: (orderId, reason = "Patient didn’t show up") => `
    <div class="enquiredDetail">
      <div class="flex flex-col mt-4 py-4 gap-4">
        <div class="flex justify-center gap-1">
          <div class="w-2 h-2 bg-dodger-blue rounded-full"></div>
          <div class="w-[192px] h-0.5 bg-dodger-blue"></div>
          <div class="w-2 h-2 bg-dodger-blue rounded-full"></div>
          <div class="w-[192px] h-0.5 bg-dodger-blue"></div>
          <div class="w-2 h-2 bg-dodger-blue rounded-full"></div>
        </div>

        <div class="flex justify-between mx-20">
          <p class="text-sm">Enquiry</p>
          <p class="text-sm">Appointment</p>
          <p class="text-sm">No Show</p>
        </div>
      </div>

      <div class="pt-4 flex flex-col gap-2">
        <div class="flex justify-between">
          <p class="text-sm">Order ID</p>
          <p class="text-sm">Missing Reason</p>
        </div>
        <div class="flex justify-between">
          <p class="text-blue-gray text-sm">Order #${orderId}</p>
          <p class="text-strong-red text-sm">${reason}</p>
        </div>
      </div>
    </div>
  `
};


function getCookie(name) {

    let cookieValue = null;

    if (document.cookie && document.cookie !== "") {

        const cookies = document.cookie.split(";");

        for (let i = 0; i < cookies.length; i++) {

            const cookie = cookies[i].trim();

            if (
                cookie.substring(0, name.length + 1) ===
                (name + "=")
            ) {

                cookieValue = decodeURIComponent(
                    cookie.substring(name.length + 1)
                );

                break;

            }

        }

    }

    return cookieValue;

}
function showToast(message, type = "success") {

    const toast = document.createElement("div");

    toast.className = `
        fixed top-5 right-5 z-[9999]
        px-5 py-3 rounded-lg text-white font-medium shadow-lg
        transition-all duration-300
        ${type === "success" ? "bg-green-500" : "bg-red-500"}
    `;

    toast.innerText = message;

    document.body.appendChild(toast);

    setTimeout(() => {

        toast.style.opacity = "0";
        toast.style.transform = "translateY(-20px)";

        setTimeout(() => {

            toast.remove();

        }, 300);

    }, 2000);
}
/* ------------------------------
 * VIEW ATTACHMENT
 * ------------------------------ */

// $(document).on("click", ".view-attachment", function () {

//     const fileUrl = $(this).attr("data-file");

//     if (!fileUrl) {

//         showToast("No attachment found", "error");

//         return;

//     }

//     window.open(fileUrl, "_blank");

// });
/* ------------------------------
 * VIEW ATTACHMENT
 * ------------------------------ */


$(document).on("click", ".view-attachment", function (e) {

    e.stopPropagation();

    const fileUrl = $(this).attr("data-file");
    console.log("FILE URL =>", fileUrl);

    if (!fileUrl) {

        showToast("No attachment found", "error");

        return;
    }

    // Set uploaded image inside modal
    $(".attachment-modal img").attr("src", fileUrl);
    const previewContainer = $(".attachment-modal .mt-4");

previewContainer.html("");

if (fileUrl.toLowerCase().endsWith(".pdf")) {

    previewContainer.html(`
        <iframe
            src="${fileUrl}"
            class="w-full h-[500px] rounded-md"
        ></iframe>
    `);

} else {

    previewContainer.html(`
        <img
            src="${fileUrl}"
            class="rounded-md w-full h-auto max-h-[420px] object-contain"
        />
    `);

}

    // Open modal
    // $(".attachment-modal").removeClass("hidden");
    $(".attachment-modal")
      .css("z-index", "9999")
      .removeClass("hidden");

});


/* ------------------------------
 * CLOSE ATTACHMENT MODAL
 * ------------------------------ */

$(document).on("click", ".close-attachment-modal", function () {

    $(".attachment-modal").addClass("hidden");

});


/* ------------------------------
 * CLOSE ON OUTSIDE CLICK
 * ------------------------------ */

$(document).on("click", ".attachment-modal", function (e) {

    if ($(e.target).is(".attachment-modal")) {

        $(".attachment-modal").addClass("hidden");

    }

});

/* ------------------------------
 * SHARE APPOINTMENT
 * ------------------------------ */

$(document).on("click", ".share-btn", function () {

    const patientName = $("#modal-name").text();

    const phone = $("#modal-phone").text();

    const date = $("#modal-date").text();

    const shareText =
`Appointment Details

Patient: ${patientName}
Phone: ${phone}
Date: ${date}`;

    if (navigator.share) {

        navigator.share({

            title: "Appointment Details",

            text: shareText

        });

    } else {

        navigator.clipboard.writeText(shareText);

        showToast("Appointment copied to clipboard", "success");

    }

});
});

$(document).on("click", ".patient-share-btn", function () {
    $("#patientSharePopup")
        .removeClass("hidden")
        .addClass("flex");
});

$(document).on("click", ".close-patient-share-popup", function () {
    $("#patientSharePopup")
        .addClass("hidden")
        .removeClass("flex");
});

$(document).on("click", "#copy-patient-link", function () {

    const link = $("#patient-share-link").val();

    navigator.clipboard.writeText(link);

    alert("Link copied");
});

function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) {
        return parts.pop().split(';').shift();
    }
    return '';
}


$(document).on("click", ".patient-share-app", function () {

    const app = $(this).data("app");
    const link = $("#patient-share-link").val();

    let url = "";

    switch (app) {
        case "whatsapp":
            url = `https://wa.me/?text=${encodeURIComponent(link)}`;
            break;

        case "telegram":
            url = `https://t.me/share/url?url=${encodeURIComponent(link)}`;
            break;

        case "facebook":
            url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`;
            break;

        case "sms":
            url = `sms:?body=${encodeURIComponent(link)}`;
            break;

        case "gmail":
            url = `mailto:?subject=Patient Information&body=${encodeURIComponent(link)}`;
            break;
    }

    if (url) {
        window.open(url, "_blank");
    }
});

$(document).on("click", "#copy-patient-link", function () {

    const link = $("#patient-share-link").val();

    navigator.clipboard.writeText(link);

    alert("Link copied");
});
// ============================================================
// UNIFIED APPOINTMENT HANDLERS
// ============================================================

// ── View appointment details (eye icon) ─────────────────────
$(document).on("click", ".appointment-detail-btn, .view-appointment", function () {

    const appointmentId = $(this).data("id");
    if (!appointmentId) return;

    $.ajax({
        url: `/appointment/appointment-details/${appointmentId}/`,
        type: "GET",

        success: function (response) {

            if (!response.success) {
                toastr.error(response.message || "Unable to load details");
                return;
            }

            const a = response.appointment;

            // Common fields (all user types)
            $("#popup-patient-name, #modal-name").text(a.patient_name || "-");
            $("#popup-gender,    #modal-gender").text(a.gender          || "-");
            $("#popup-age,       #modal-age").text(a.age                || "-");
            $("#popup-phone,     #modal-phone").text(a.phone            || "-");
            $("#popup-address,   #modal-address").text(a.address        || "-");
            $("#popup-date,      #modal-date").text(a.appointment_date  || "-");
            $("#popup-order-id").text(a.order_id || "-");

            // Lab-specific
            $("#popup-service,   #modal-service-type").text(
                a.service_type || "-"
            );

            // Doctor/Hospital-specific
            $("#popup-visit-type,  #modal-visit-type").text(
                a.visit_type || a.consultation_type || "-"
            );
            $("#popup-medical-requirement").text(
                a.medical_requirement || a.consultation_type || "-"
            );
            $("#popup-details, #modal-details").text(a.details || "-");
            $("#popup-budget").text(a.budget ? "₹" + a.budget : "-");

            // Store appointment ID on both popup containers
            $(".appointmentRequestDetail, .modal-pending")
                .attr("data-appointment-id", appointmentId);

            // Show popup (whichever is present on this page)
            $(".appointmentRequestDetail")
                .removeClass("hidden")
                .addClass("flex");

            $(".modal-pending")
                .removeClass("hidden")
                .addClass("flex");
        },

        error: function () {
            toastr.error("Unable to load appointment details");
        }
    });
});


// ── Place bid (check_circle icon on list row) ────────────────
$(document).on("click", ".place-bid-btn", function () {

    const appointmentId = $(this).data("id");
    if (!appointmentId) return;

    _placeBid(appointmentId, $(this).closest(".appointment-row, tr"));
});


// ── Accept button inside popup ───────────────────────────────
$(document).on("click", ".accept-appointment", function () {
    const appointmentId = $(this).data("appointment-id") ||
        $(this).closest(".modal-pending").attr("data-appointment-id");

    if (!appointmentId) {
        toastr.error("Appointment not found");
        return;
    }

    _placeBid(appointmentId);
});


// ── Shared place-bid AJAX ────────────────────────────────────
function _placeBid(appointmentId, $row) {

    $.ajax({
        url: "/appointment/place-bid/",
        type: "POST",

        data: {
            appointment_id: appointmentId,
            csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content")
        },

        success: function (resp) {

            if (resp.success) {

                toastr.success(resp.message || "Bid placed successfully");

                // Close any open popup
                $(".appointmentRequestDetail, .modal-pending")
                    .addClass("hidden")
                    .removeClass("flex");

                if (resp.redirect_url) {
                    setTimeout(function () {
                        window.location.assign(resp.redirect_url);
                    }, 700);
                    return;
                }

                // Remove the row from list if passed
                if ($row && $row.length) {
                    $row.fadeOut(300, function () { $(this).remove(); });
                } else {
                    setTimeout(function () { location.reload(); }, 1000);
                }

            } else {
                toastr.error(resp.message || "Unable to place bid");
            }
        },

        error: function (xhr) {
            toastr.error(
                xhr.responseJSON?.message || "Something went wrong"
            );
        }
    });
}


// ── Cancel bid ───────────────────────────────────────────────
$(document).on("click", ".cancel-bid-btn", function () {

    const bidId = $(this).data("bid-id") || "";
    const appointmentId = $(this).data("appointment-id") ||
        $(".modal-pending").attr("data-appointment-id") || "";
    if (!bidId && !appointmentId) return;

    $.ajax({
        url: "/appointment/cancel-bid/",
        type: "POST",

        data: {
            bid_id: bidId,
            appointment_id: appointmentId,
            csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content")
        },

        success: function (resp) {

            if (resp.success) {
                toastr.success("Bid cancelled successfully");
                setTimeout(function () { location.reload(); }, 1000);
            } else {
                toastr.error(resp.message || "Unable to cancel bid");
            }
        },

        error: function (xhr) {
            toastr.error(
                xhr.responseJSON?.message || "Something went wrong"
            );
        }
    });
});


// ── Complete appointment ─────────────────────────────────────
$(document).on("click", ".complete-btn, .complete-appointment-btn", function () {

    const appointmentId = $(this).data("id") ||
        $(".appointmentRequestDetail, .modal-pending")
            .filter(":visible")
            .attr("data-appointment-id");

    // For lab: also grab bid_id if present
    const bidId = $(this).data("bid-id") || null;

    if (!appointmentId && !bidId) {
        toastr.error("Appointment not found");
        return;
    }

    $.ajax({
        url: "/appointment/complete-appointment/",
        type: "POST",

        data: {
            appointment_id: appointmentId || "",
            bid_id: bidId || "",
            csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content")
        },

        success: function (resp) {

            if (resp.success) {

                toastr.success(resp.message || "Completed successfully");

                $(".acceptedDetail").addClass("hidden");
                $(".completedDetail").removeClass("hidden");

                setTimeout(function () { location.reload(); }, 1500);

            } else {
                toastr.error(resp.message || "Unable to complete");
            }
        },

        error: function (xhr) {
            toastr.error(
                xhr.responseJSON?.message || "Something went wrong"
            );
        }
    });
});


// ── No-show ──────────────────────────────────────────────────
$(document).on("click", ".no-show-btn", function () {

    const appointmentId = $(this).data("id") ||
        $(".appointmentRequestDetail, .modal-pending")
            .filter(":visible")
            .attr("data-appointment-id");

    const bidId = $(this).data("bid-id") || null;

    $.ajax({
        url: "/appointment/no-show-appointment/",
        type: "POST",

        data: {
            appointment_id: appointmentId || "",
            bid_id: bidId || "",
            csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content")
        },

        success: function (resp) {

            if (resp.success) {
                toastr.success(resp.message || "Marked as no-show");
                setTimeout(function () { location.reload(); }, 1500);
            } else {
                toastr.error(resp.message || "Unable to mark no-show");
            }
        },

        error: function (xhr) {
            toastr.error(
                xhr.responseJSON?.message || "Something went wrong"
            );
        }
    });
});


// ── Cancel appointment (popup confirm flow) ──────────────────
$(document).on("click", ".cancelAppointmentBtn", function () {

    const bidId = $(this).data("bid-id") || null;

    $.ajax({
        url: "/appointment/cancel-bid/",
        type: "POST",

        data: {
            bid_id: bidId || "",
            csrfmiddlewaretoken: $('meta[name="csrf-token"]').attr("content")
        },

        success: function (resp) {

            toastr.success("Cancelled successfully");

            $(".cancelAppointmentPopup").addClass("hidden");
            $(".acceptedDetail").addClass("hidden");
            $(".cancelDetails").removeClass("hidden");

            setTimeout(function () { location.reload(); }, 1500);
        },

        error: function (xhr) {
            toastr.error(
                xhr.responseJSON?.message || "Something went wrong"
            );
        }
    });
});


// ── Close popups ─────────────────────────────────────────────
$(document).on("click", ".close-popup, .modal-close-pending", function () {

    const popupId = $(this).data("popup");

    if (popupId) {
        $("." + popupId).addClass("hidden").removeClass("flex");
    } else {
        // Generic close for modals without data-popup
        $(this).closest(
            ".appointmentRequestDetail, .modal-pending, .cancelAppointmentPopup"
        ).addClass("hidden")
    }
});


// ── Reject/cancel from popup (no API, UI only) ───────────────

// ===============================
// SEARCH APPOINTMENT BY NAME
// ===============================

// $(document).on("keyup", "#appointmentSearch", function () {

//     let value = $(this).val().toLowerCase().trim();

//     $(".card-all-pending,.card-all-accepted,.card-all-completed,.card-all-cancelled,.card-all-missed").each(function () {

//         let patientName = ($(this).data("name") || "").toLowerCase();

//         let serviceType = (($(this).data("service-type") || "") + "")
//             .replace(/_/g, " ")
//             .toLowerCase();

//         let visitType = (($(this).data("visit-type") || "") + "")
//             .replace(/_/g, " ")
//             .toLowerCase();

//         $(this).toggle(
//             patientName.includes(value) ||
//             serviceType.includes(value) ||
//             visitType.includes(value)
//         );

//     });

// });
$(document).on("keyup", "#appointmentSearch", function () {

    currentSearch = $(this).val().trim();

    loadAppointments(currentStatus, 1, currentSearch);

});

const labOrdersData = [];
const labAppointmentsPage = document.querySelector(".lab-appointments-page");
const labWorkflowUrl = labAppointmentsPage?.dataset.workflowUrl || "";
let labAvailableCollectors = [];
let labAvailableTimeSlots = [];
let labProcessingTeams = [];

function buildLabTimeSlots(openTime, closeTime) {
  const toMinutes = function (value) {
    const parts = String(value || "").split(":").map(Number);
    return parts.length === 2 && parts.every(Number.isFinite) ? parts[0] * 60 + parts[1] : null;
  };
  const start = toMinutes(openTime);
  const end = toMinutes(closeTime);
  if (start === null || end === null || end <= start) return [];
  const slots = [];
  for (let minutes = start; minutes + 30 <= end; minutes += 30) {
    slots.push(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
  }
  return slots;
}

function escapeLabOrderText(value) {
  return String(value ?? "").replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function persistLabOrder(order, values, reportFile) {
  const csrf = typeof getCookie === "function" ? getCookie("csrftoken") : "";
  const payload = Object.assign({ appointment_id: order.appointmentId }, values);
  let body = JSON.stringify(payload);
  const headers = { "Content-Type": "application/json", "X-CSRFToken": csrf };
  if (reportFile) {
    const form = new FormData();
    form.append("workflow", JSON.stringify(payload));
    form.append("report_file", reportFile);
    body = form;
    delete headers["Content-Type"];
  }
  return fetch(labWorkflowUrl, {
    method: "POST",
    headers: headers,
    body: body
  }).then(function (response) {
    if (!response.ok) throw new Error("Could not save this appointment update.");
    return response.json();
  });
}

function loadLabOrders() {
  if (!labAppointmentsPage?.dataset.ordersUrl) return;
  fetch(labAppointmentsPage.dataset.ordersUrl)
    .then(function (response) { if (!response.ok) throw new Error(); return response.json(); })
    .then(function (data) {
      labOrdersData.splice(0, labOrdersData.length, ...(data.orders || []).map(function (order) {
        order.meta = order.age ? `${order.age} y · Appointment` : "Appointment";
        order.extra = order.testItems?.length > 1 ? `+ ${order.testItems.length - 1} more` : "View test details";
        order.labName = data.lab?.name || "";
        order.labLocation = data.lab?.location || "";
        return order;
      }));
      labAvailableCollectors = Array.from(new Set([...(data.lab?.collectors || []), ...labOrdersData.map((order) => order.collector)].filter(Boolean)));
      labAvailableTimeSlots = buildLabTimeSlots(data.lab?.openTime, data.lab?.closeTime);
      labProcessingTeams = Array.from(new Set(data.lab?.processingTeams || []));
      $("#labOrdersBranch").text(`${data.lab?.name || "Lab"}${data.lab?.location ? ` · ${data.lab.location}` : ""}`);
      const tests = Array.from(new Set(labOrdersData.flatMap((order) => [order.tests, ...(order.testItems || []).map((item) => item.name)]).filter(Boolean)));
      const testSelect = document.getElementById("labOrdersTestFilter");
      const collectorSelect = document.getElementById("labOrdersCollectorFilter");
      const processingSelect = document.getElementById("labProcessingTeam");
      if (testSelect) testSelect.innerHTML = '<option value="all">Test / Package</option>' + tests.map((value) => `<option value="${escapeLabOrderText(value.toLowerCase())}">${escapeLabOrderText(value)}</option>`).join("");
      if (collectorSelect) collectorSelect.innerHTML = '<option value="all">Assigned collector</option>' + labAvailableCollectors.map((value) => `<option value="${escapeLabOrderText(value.toLowerCase())}">${escapeLabOrderText(value)}</option>`).join("");
      if (processingSelect) {
        processingSelect.innerHTML = '<option value="">No processing team assigned</option>' + labProcessingTeams.map((value) => `<option value="${escapeLabOrderText(value)}">${escapeLabOrderText(value)}</option>`).join("");
        syncLabCustomSelect(processingSelect);
      }
      renderLabOrdersTable();
      const detailsModal = document.getElementById("labOrderDetailsModal");
      const detailsId = document.getElementById("labOrderDetailsTitle")?.textContent.trim();
      const activeDetailsOrder = labOrdersData.find((order) => order.id === detailsId);
      if (detailsModal && !detailsModal.classList.contains("hidden") && activeDetailsOrder) {
        const activeTab = document.querySelector("#labOrderDetailsTabs [aria-selected='true']")?.dataset.detailsTab || "order";
        populateLabOrderDetails(activeDetailsOrder);
        setLabOrderDetailsTab(activeTab);
      }
    })
    .catch(function () {
      labOrdersData.splice(0, labOrdersData.length);
      labAvailableCollectors = [];
      labAvailableTimeSlots = [];
      labProcessingTeams = [];
      const testSelect = document.getElementById("labOrdersTestFilter");
      const collectorSelect = document.getElementById("labOrdersCollectorFilter");
      if (testSelect) testSelect.innerHTML = '<option value="all">Test / Package</option>';
      if (collectorSelect) collectorSelect.innerHTML = '<option value="all">Assigned collector</option>';
      renderLabOrdersTable();
    });
}

let activeLabOrdersStage = "all";
let activeLabOrdersVisit = "all";
let labOrdersPage = 1;
let labOrdersPageSize = 10;
let filteredLabOrders = [];

function labOrderDateIso(card) {
  const value = card.dataset.date || "";
  const isoDate = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoDate) return isoDate[1];
  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!match) return "";
  return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

function syncLabCustomSelect(selectEl) {
  if (!selectEl) return;
  const wrap = selectEl.closest("[data-lab-select]");
  if (!wrap) return;
  const trigger = wrap.querySelector("[data-lab-select-trigger]");
  const labelEl = wrap.querySelector("[data-lab-select-label]");
  const menu = wrap.querySelector("[data-lab-select-menu]");
  if (!trigger || !labelEl || !menu) return;

  const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
  labelEl.textContent = selectedOpt ? selectedOpt.textContent : "";

  menu.innerHTML = "";
  Array.from(selectEl.options).forEach(function (opt) {
    const isSelected = opt.value === selectEl.value && opt.selected;
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", isSelected ? "true" : "false");
    item.dataset.value = opt.value;
    item.className =
      "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] transition-colors cursor-pointer " +
      (isSelected
        ? "bg-transparent-blue font-semibold text-main-blue"
        : "text-slim-black hover:bg-transparent-blue");

    const textSpan = document.createElement("span");
    textSpan.className = "truncate";
    textSpan.textContent = opt.textContent;
    item.appendChild(textSpan);

    if (isSelected) {
      const checkIcon = document.createElement("span");
      checkIcon.className = "material-symbols-outlined !text-[16px] shrink-0 text-main-blue";
      checkIcon.textContent = "check";
      item.appendChild(checkIcon);
    }

    menu.appendChild(item);
  });
}

function syncAllLabCustomSelects() {
  document.querySelectorAll("[data-lab-select] select").forEach(syncLabCustomSelect);
}

function closeAllLabCustomSelects(exceptWrap) {
  document.querySelectorAll("[data-lab-select]").forEach(function (wrap) {
    if (exceptWrap && wrap === exceptWrap) return;
    const menu = wrap.querySelector("[data-lab-select-menu]");
    const trigger = wrap.querySelector("[data-lab-select-trigger]");
    const arrow = wrap.querySelector("[data-lab-select-arrow]");
    if (menu) menu.classList.add("hidden");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    if (arrow) arrow.classList.remove("rotate-180");
  });
}

function initLabCustomSelects() {
  document.querySelectorAll("[data-lab-select]").forEach(function (wrap) {
    const selectEl = wrap.querySelector("select");
    const trigger = wrap.querySelector("[data-lab-select-trigger]");
    const menu = wrap.querySelector("[data-lab-select-menu]");
    const arrow = wrap.querySelector("[data-lab-select-arrow]");
    if (!selectEl || !trigger || !menu || wrap.dataset.labSelectInit === "1") return;
    wrap.dataset.labSelectInit = "1";

    syncLabCustomSelect(selectEl);

    const observer = new MutationObserver(function () {
      syncLabCustomSelect(selectEl);
    });
    observer.observe(selectEl, { childList: true });

    selectEl.addEventListener("change", function () {
      syncLabCustomSelect(selectEl);
    });
    selectEl.addEventListener("focus", function () {
      trigger.focus();
    });
    selectEl.addEventListener("invalid", function () {
      trigger.focus();
    });
    if (selectEl.form) {
      selectEl.form.addEventListener("reset", function () {
        setTimeout(function () {
          syncLabCustomSelect(selectEl);
        }, 0);
      });
    }

    trigger.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      const willOpen = menu.classList.contains("hidden");
      closeAllLabCustomSelects(wrap);
      menu.classList.toggle("hidden", !willOpen);
      trigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
      if (arrow) arrow.classList.toggle("rotate-180", willOpen);
      if (willOpen) syncLabCustomSelect(selectEl);
    });

    menu.addEventListener("click", function (event) {
      const optBtn = event.target.closest("[role='option']");
      if (!optBtn) return;
      event.preventDefault();
      event.stopPropagation();
      selectEl.value = optBtn.dataset.value || "";
      syncLabCustomSelect(selectEl);
      closeAllLabCustomSelects();
      $(selectEl).trigger("change");
    });
  });

  if (!document.body.dataset.labSelectDocInit) {
    document.body.dataset.labSelectDocInit = "1";
    document.addEventListener("click", function (event) {
      if (!event.target.closest("[data-lab-select]")) {
        closeAllLabCustomSelects();
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeAllLabCustomSelects();
    });
  }
}

function renderLabOrdersTable() {
  const body = document.getElementById("labOrdersTableBody");
  if (!body) return;

  const search = ($("#appointmentSearch").val() || "").trim().toLowerCase();
  const test = $("#labOrdersTestFilter").val() || "all";
  const collector = $("#labOrdersCollectorFilter").val() || "all";
  const selectedStage = $("#labOrdersStageFilter").val() || "all";
  const now = new Date();
  let dateStart = "";
  let dateEnd = "";

  if (["week", "month", "year"].includes(currentDateFilter)) {
    const range = quickDateRange(currentDateFilter, now);
    dateStart = range.start;
    dateEnd = range.end;
  } else if (currentDateFilter === "custom") {
    dateStart = currentStartDate;
    dateEnd = currentEndDate;
  }

  const counts = labOrdersData.reduce(function (result, order) {
    result[order.stage] = (result[order.stage] || 0) + 1;
    return result;
  }, {});
  const allCount = labOrdersData.filter(function (order) {
    return order.stage !== "cancelled";
  }).length;
  $("[data-lab-order-summary-total]").text(allCount);
  $("[data-lab-order-stage-summary]").each(function () {
    $(this).text(counts[$(this).data("lab-order-stage-summary")] || 0);
  });
  $("[data-stage-count='all']").text(allCount);
  Object.keys(counts).forEach(function (stage) {
    $(`[data-stage-count='${stage}']`).text(counts[stage]);
  });
  ["scheduled", "sample-collected", "processing", "completed", "cancelled"].forEach(function (stage) {
    if (!(stage in counts)) $(`[data-stage-count='${stage}']`).text("0");
  });

  const rows = labOrdersData.filter(function (order) {
    const matchesStage = activeLabOrdersStage === "all"
      ? selectedStage !== "all" || order.stage !== "cancelled"
      : order.stage === activeLabOrdersStage;
    const matchesDropdownStage = selectedStage === "all" || order.stage === selectedStage;
    const matchesVisit = activeLabOrdersVisit === "all" ||
      (activeLabOrdersVisit === "home" ? order.visit === "Home Collection" : order.visit === "Lab Visit");
    const matchesTest = test === "all" || order.tests.toLowerCase() === test ||
      (order.testItems || []).some(function (item) { return (item.name || "").toLowerCase() === test; });
    const matchesCollector = collector === "all" || (order.collector || "").toLowerCase() === collector;
    const matchesDate = (!dateStart || order.date >= dateStart) && (!dateEnd || order.date <= dateEnd);
    const searchText = `${order.id} ${order.name} ${order.meta} ${order.tests} ${(order.testItems || []).map((item) => item.name).join(" ")} ${order.sampleReference || ""} ${order.extra} ${order.visit} ${order.collector || ""} ${order.event} ${order.stage}`.toLowerCase();
    return matchesStage && matchesDropdownStage && matchesVisit && matchesTest &&
      matchesCollector && matchesDate && (!search || searchText.includes(search));
  });
  filteredLabOrders = rows;
  const pageCount = Math.max(1, Math.ceil(rows.length / labOrdersPageSize));
  labOrdersPage = Math.min(labOrdersPage, pageCount);
  const firstItem = rows.length ? (labOrdersPage - 1) * labOrdersPageSize : 0;
  const pageRows = rows.slice(firstItem, firstItem + labOrdersPageSize);

  const stagePresentation = {
    scheduled: ["Scheduled", "bg-[#edf4ff] text-[#3774d8]"],
    "sample-collected": ["Sample Collected", "bg-[#fff4df] text-[#bd7b18]"],
    processing: ["Processing", "bg-[#f2ecff] text-[#7854c5]"],
    completed: ["Completed", "bg-[#eaf8f0] text-[#318455]"],
    cancelled: ["Cancelled", "bg-[#fff0f0] text-[#c95e5e]"]
  };
  body.innerHTML = pageRows.length ? pageRows.map(function (order) {
    const [stageLabel, stageClasses] = stagePresentation[order.stage];
    const visitIcon = order.visit === "Lab Visit" ? "location_on" : "local_shipping";
    const safe = escapeLabOrderText;
    const dateLabel = order.date ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${order.date}T00:00:00`)) : "Date not set";
    return `
      <tr data-order-id="${safe(order.id)}" data-name="${safe(order.name)}" data-date="${safe(order.date)}" data-time="${safe(order.time)}" data-assignment="${safe(order.collector)}" data-visit-type="${safe(order.visit)}" data-tests="${safe(order.tests)}" data-status="${safe(stageLabel)}">
        <td class="whitespace-nowrap px-5 py-3 text-left align-middle">
          <div class="flex flex-col items-start gap-2">
            <span class="font-bold text-main-blue text-[11px]">${safe(order.id)}</span>
            <span class="font-bold text-[13px] text-slim-black">${safe(order.name)}</span>
            <span class="text-[10px] text-slim-gray8 font-medium">${safe(order.meta)}</span>
          </div>
        </td>
        <td class="px-4 py-3 text-left align-middle">
          <div class="flex flex-col items-start gap-2">
            <span class="font-medium text-slim-black text-[11px]">${safe(order.tests)}</span>
            <span class="text-[10px] text-main-blue">${safe(order.extra)}</span>
          </div>
        </td>
        <td class="px-4 py-3 text-left align-middle">
          <span class="inline-flex items-center gap-1 rounded bg-[#EFF4FB] px-2 py-1 text-[10px] text-[#697B98]">
            <span class="material-symbols-outlined !text-[13px]">${visitIcon}</span>${safe(order.visit)}
          </span>
          <div class="mt-1 text-[10px] text-[#697B98]">${safe(order.collector || "Not assigned")}</div>
        </td>
        <td class="whitespace-nowrap px-4 py-3 text-left align-middle">
          <div class="font-medium text-[11px] text-slim-black">${dateLabel} · ${safe(order.time)}</div>
          <div class="mt-1 font-medium text-[10px] text-slim-gray8">${safe(order.event)}</div>
        </td>
        <td class="px-4 py-3 text-left align-middle">
          <span class="inline-block whitespace-nowrap rounded-md px-2 py-1 text-[10px] font-medium ${stageClasses}">${safe(stageLabel)}</span>
          ${order.stageDetail ? `<div class="mt-1 text-[10px] text-[#306CCE] font-medium">${safe(order.stageDetail)}</div>` : ""}
        </td>
        <td class="whitespace-nowrap px-5 py-3 text-left align-middle">
          <div class="flex items-center justify-start gap-1.5">
            <button type="button" data-order-primary-action="${safe(order.action)}" class="rounded-lg border border-slim-white px-2.5 py-1.5 text-[10px] font-semibold text-slim-black">${safe(order.action)}</button>
            <button type="button" data-order-actions class="flex h-7 w-7 items-center justify-center rounded-lg border border-slim-white text-slim-black" aria-label="More actions for ${order.id}" aria-haspopup="menu" aria-expanded="false">
              <span class="material-symbols-outlined balance-icon">more_horiz</span>
            </button>
          </div>
        </td>
      </tr>`;
  }).join("") : `<tr><td colspan="6" class="px-4 py-10 text-center text-[10px] text-[#98a1b1]">No orders match the selected filters.</td></tr>`;

  const total = selectedStage !== "all"
    ? (counts[selectedStage] || 0)
    : activeLabOrdersStage === "all" ? allCount : (counts[activeLabOrdersStage] || 0);
  $("#labOrdersResultCount").text(`Showing ${rows.length} of ${total} orders`);
  const lastItem = Math.min(firstItem + labOrdersPageSize, rows.length);
  $("#labOrdersPaginationSummary").text(`${rows.length ? firstItem + 1 : 0}-${lastItem} of ${rows.length}`);
  $("#labOrdersPreviousPage").prop("disabled", labOrdersPage <= 1);
  $("#labOrdersNextPage").prop("disabled", labOrdersPage >= pageCount);
  syncAllLabCustomSelects();
}

function setLabOrderDetailsTab(tabName) {
  $("#labOrderDetailsTabs [data-details-tab]").each(function () {
    const active = $(this).data("details-tab") === tabName;
    $(this)
      .toggleClass("border-main-blue text-main-blue font-semibold", active)
      .toggleClass("border-transparent text-[#8794a8]", !active)
      .attr("aria-selected", active ? "true" : "false");
  });
  $("[data-details-pane]").each(function () {
    $(this).toggleClass("hidden", $(this).data("details-pane") !== tabName);
  });
}

function populateLabOrderDetails(order) {
  if (!order) return;

  const stagePresentation = {
    scheduled: ["Scheduled", "bg-[#edf4ff] text-[#3774d8]"],
    "sample-collected": ["Sample Collected", "bg-[#fff4df] text-[#bd7b18]"],
    processing: ["Processing", "bg-[#f2ecff] text-[#7854c5]"],
    completed: ["Completed", "bg-[#eaf8f0] text-[#318455]"],
    cancelled: ["Cancelled", "bg-[#fff0f0] text-[#c95e5e]"]
  };
  const [stageLabel, stageClasses] = stagePresentation[order.stage];
  const dateParts = order.date.split("-").map(Number);
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(dateParts[0], dateParts[1] - 1, dateParts[2]));
  const testItems = order.testItems || [{ name: order.tests, specimen: "Specimen details pending" }];
  const age = (order.meta.match(/^\d+/) || [""])[0];
  const initials = order.name.split(/\s+/).map(function (part) {
    return part.charAt(0);
  }).slice(0, 2).join("").toUpperCase();
  const collectionState = {
    scheduled: ["Assigned", "Sample collection not yet recorded."],
    "sample-collected": [
      "Received",
      order.collectionTimeLabel
        ? `Sample collected at ${order.collectionTimeLabel} IST.`
        : "Sample collected and transferred to the lab."
    ],
    processing: ["Received", order.event],
    completed: ["Complete", "Sample processing and collection are complete."],
    cancelled: ["Cancelled", order.event]
  }[order.stage];
  const reportState = {
    scheduled: ["Not uploaded", "No report has been uploaded yet."],
    "sample-collected": ["Not uploaded", "The sample is received; report is not uploaded yet."],
    processing: ["In progress", order.reportDraft
      ? `Draft saved: ${order.reportDraft.title}.`
      : order.processingTeam
        ? `${order.processingTeam} team is processing this sample.`
        : order.stageDetail || "Report preparation is underway."],
    completed: ["Uploaded", "The final report has been shared."],
    cancelled: ["Not applicable", "This order was cancelled."]
  }[order.stage];
  const operationalNotes = [order.collectionNote, order.receiptNote, order.processingNote].filter(Boolean).join(" ");
  const collectionMessage = `${collectionState[1]}${operationalNotes ? ` Operational note: ${operationalNotes}` : ""}`;
  const detailAction = {
    scheduled: "Record Collection",
    "sample-collected": "Record Receipt",
    processing: "Upload Report",
    completed: "View Report",
    cancelled: ""
  }[order.stage];

  $("#labOrderDetailsTitle").text(order.id);
  $("#labOrderDetailsStatus")
    .text(stageLabel)
    .attr("class", `rounded-md px-2 py-1 text-[9px] ${stageClasses}`);
  $("#labOrderDetailsVisit").text(order.visit);
  $("#labOrderDetailsInitials").text(initials);
  $("#labOrderDetailsPatient").text(order.name);
  $("#labOrderDetailsPatientMeta").text([age ? `${age} years` : "", order.phone].filter(Boolean).join(" · "));
  $("#labOrderDetailsPatientSource").text("Appointment booking");
  $("#labOrderDetailsTests").html(testItems.map(function (item) {
    return `
      <div class="flex items-center justify-between gap-3 py-2">
        <span class="flex items-center gap-1.5 text-[#344054]">
          <span class="material-symbols-outlined !text-[13px]">science</span>${escapeLabOrderText(item.name)}
        </span>
        <span class="text-[8px] text-[#98a1b1]">${escapeLabOrderText(item.specimen || "Specimen details unavailable")}</span>
      </div>`;
  }).join(""));
  $("#labOrderDetailsAppointment").text(`${dateLabel} · ${order.time}`);
  $("#labOrderDetailsVisitType").text(order.visit);
  $("#labOrderDetailsBranch").text([order.labName, order.labLocation].filter(Boolean).join(" · "));
  $("#labOrderDetailsAssignment").text(order.collector);
  $("#labOrderDetailsAddress").text(order.address || "Address unavailable");
  $("#labOrderDetailsAddressBlock").toggleClass("hidden", order.visit !== "Home Collection");
  $("#labOrderDetailsCollectionStatus").text(collectionState[0]);
  $("#labOrderDetailsCollectionMessage").text(collectionMessage);
  $("#labOrderDetailsReportStatus").text(reportState[0]);
  $("#labOrderDetailsReportMessage").text(reportState[1]);
  $("#labOrderCollectionTabMessage").text(collectionMessage);
  $("#labOrderCollectionTabCollector").text(order.collector);
  $("#labOrderCollectionTabTime").text(`${dateLabel} · ${order.collectionTimeLabel ? `${order.collectionTimeLabel} IST` : order.time}`);
  $("#labOrderReportsTabMessage").text(reportState[1]);
  $("#labOrderDetailsDocumentCount").text(order.reportFileUrl ? "1 Document" : "0 Documents");
  $("#labOrderDetailsReportLink")
    .attr("href", order.reportFileUrl || "#")
    .toggleClass("hidden", !order.reportFileUrl);
  $("#labOrderDetailsReportsEmpty").toggleClass("hidden", Boolean(order.reportFileUrl));
  $("#labOrderDetailsSampleId").text(order.sampleReference || order.id.replace("LAB-", "SMP-"));
  $("#labOrderDetailsFooterAction")
    .text(detailAction)
    .toggleClass("hidden", !detailAction);
  const historyItems = (order.history || []).slice().reverse();
  const historyHtml = historyItems.map(function (item) {
    const timestamp = item.at ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.at)) : "";
    return `<li class="border-l-2 border-[#dbe7f8] pl-3"><p class="font-bold text-dark-black heading-16">${escapeLabOrderText(item.event || "Appointment updated")}</p><p class="mt-1 heading-14 text-darkk-gray">${escapeLabOrderText(timestamp)}</p></li>`;
  }).join("");
  const emptyHistory = '<li class="heading-12 font-medium text-darkk-gray">No activity recorded yet.</li>';
  $("#labOrderActivityList").html(historyHtml || emptyHistory);
  $("#labOrderCollectionHistory").html(historyHtml);
  $("#labOrderCollectionHistoryEmpty").toggleClass("hidden", historyItems.length > 0);
  setLabOrderDetailsTab("order");
}

$(document).ready(function () {
  let lastOrderMenuTrigger = null;
  let collectionOrder = null;
  let collectionReturnToDetails = false;
  let collectionReturnFocus = null;
  let receiptOrder = null;
  let receiptReturnToDetails = false;
  let receiptReturnFocus = null;
  let processingOrder = null;
  let processingReturnToDetails = false;
  let processingReturnFocus = null;
  let uploadReportOrder = null;
  let uploadReportReturnToDetails = false;
  let uploadReportReturnFocus = null;
  let selectedReportFile = null;
  let selectedSamplePdf = false;
  const $orderActionMenu = $("#labOrderActionMenu");
  const $orderDetailsModal = $("#labOrderDetailsModal");
  const $collectionModal = $("#labCollectionModal");
  const $collectionForm = $("#labCollectionForm");
  const $receiptModal = $("#labReceiptModal");
  const $receiptForm = $("#labReceiptForm");
  const $processingModal = $("#labProcessingModal");
  const $processingForm = $("#labProcessingForm");
  const $uploadReportModal = $("#labUploadReportModal");
  const $uploadReportForm = $("#labUploadReportForm");

  const $assignCollectorModal = $("#labAssignCollectorModal");
  const $enRouteModal = $("#labEnRouteModal");
  const $rescheduleModal = $("#labRescheduleModal");

  function populateCollectionSubModalSummary(prefix, order) {
    const stagePresentation = {
      scheduled: ["Scheduled", "bg-lime-blue text-main-blue"],
      "sample-collected": ["Sample Collected", "bg-[#fff4df] text-[#bd7b18]"],
      processing: ["Processing", "bg-[#f2ecff] text-[#7854c5]"],
      completed: ["Completed", "bg-[#eaf8f0] text-[#318455]"],
      cancelled: ["Cancelled", "bg-[#fff0f0] text-[#c95e5e]"]
    };
    const [stageLabel, stageCls] = stagePresentation[order.stage] || ["Scheduled", "bg-lime-blue text-main-blue"];
    const dateParts = order.date.split("-").map(Number);
    const dateLabel = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(dateParts[0], dateParts[1] - 1, dateParts[2]));
    const testNames = order.testItems && order.testItems.length
      ? order.testItems.map(function (item) { return item.name; }).join(" · ")
      : order.tests;
    $(`#${prefix}OrderId`).text(order.id);
    $(`#${prefix}OrderStatus`).text(stageLabel).attr("class", `shrink-0 rounded-md px-3 py-1.5 text-[10px] font-medium ${stageCls}`);
    $(`#${prefix}PatientAndTests`).text(`${order.name} · ${testNames}`);
    $(`#${prefix}Appointment`).text(`${dateLabel} · ${order.time} · ${order.visit}`);
    $(`#${prefix}Reference`).text(order.sampleReference || order.id.replace(/^LAB-/, "SMP-"));
  }

  function createCollectionSubModal($modal, formSelector, prefix, closeBtnSelector, onPrepare) {
    const state = { order: null, returnToDetails: false, returnFocus: null };
    const formEl = document.querySelector(formSelector);

    function open(order, trigger) {
      if (!order) return;
      state.order = order;
      state.returnToDetails = !$orderDetailsModal.hasClass("hidden");
      state.returnFocus = trigger || lastOrderMenuTrigger;
      if (state.returnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");
      if (formEl) formEl.reset();
      populateCollectionSubModalSummary(prefix, order);
      if (onPrepare) onPrepare(order);
      $modal.removeClass("hidden").addClass("flex");
      document.body.classList.add("overflow-hidden");
    }

    function close(restoreContext = true) {
      $modal.addClass("hidden").removeClass("flex");
      if (restoreContext && state.returnToDetails) {
        $orderDetailsModal.removeClass("hidden").addClass("flex");
      } else {
        if (state.returnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");
        document.body.classList.remove("overflow-hidden");
      }
      if (restoreContext && state.returnFocus?.isConnected) state.returnFocus.focus();
      state.order = null;
      state.returnToDetails = false;
      state.returnFocus = null;
    }

    $(closeBtnSelector).on("click", function () { close(); });
    $modal.on("click", function (event) {
      if (event.target === this) close();
    });

    return { state: state, open: open, close: close };
  }

  const assignCollectorSubModal = createCollectionSubModal(
    $assignCollectorModal,
    "#labAssignCollectorForm",
    "labAssign",
    "#closeLabAssignCollectorModal",
    function (order) {
      const collectors = labAvailableCollectors;
      const $sel = $("#labAssignCollectorSelect").empty().append(new Option("Select collector", ""));
      collectors.forEach(function (name) {
        $sel.append(new Option(name, name));
      });
      $sel.val(order.collector || "");
      $("#labAssignNote").val(order.assignmentNote || "");
      syncLabCustomSelect($sel[0]);
    }
  );

  const enRouteSubModal = createCollectionSubModal(
    $enRouteModal,
    "#labEnRouteForm",
    "labEnRoute",
    "#closeLabEnRouteModal",
    function () {
      const scheduledCount = labOrdersData.filter(function (item) {
        return item.stage === "scheduled";
      }).length;
      $("#labEnRouteBatchCount").text(scheduledCount || 1);
    }
  );

  function toSlot24(timeLabel) {
    const m = String(timeLabel || "").match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!m) return "";
    let h = Number(m[1]) % 12;
    if (m[3].toUpperCase() === "PM") h += 12;
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  }

  const rescheduleSubModal = createCollectionSubModal(
    $rescheduleModal,
    "#labRescheduleForm",
    "labReschedule",
    "#closeLabRescheduleModal",
    function (order) {
      $("#labRescheduleDate").val(order.date || "");
      const slot = toSlot24(order.time);
      const $slot = $("#labRescheduleSlot");
      $slot.empty().append(new Option("Select a slot", ""));
      labAvailableTimeSlots.forEach(function (availableSlot) {
        $slot.append(new Option(formatCollectionTime(availableSlot), availableSlot));
      });
      if (slot && !$slot.find(`option[value="${slot}"]`).length) {
        $slot.append(new Option(`${formatCollectionTime(slot)} (current)`, slot));
      }
      $slot.val(slot || "");
      $("#labRescheduleReason").val(order.rescheduleReason || "");
      syncLabCustomSelect($slot[0]);
    }
  );

  function getActiveDetailsOrder() {
    const orderId = $("#labOrderDetailsTitle").text().trim();
    return labOrdersData.find(function (item) {
      return item.id === orderId;
    });
  }

  $orderDetailsModal.on("click", "[data-collection-tab-action]", function () {
    const order = getActiveDetailsOrder();
    if (!order) return;
    const act = $(this).data("collection-tab-action");
    if (act === "assign") assignCollectorSubModal.open(order, this);
    else if (act === "enroute") enRouteSubModal.open(order, this);
    else if (act === "reschedule") rescheduleSubModal.open(order, this);
  });

  $("#labAssignCollectorForm").on("submit", function (event) {
    event.preventDefault();
    if (!this.reportValidity() || !assignCollectorSubModal.state.order) return;
    const order = assignCollectorSubModal.state.order;
    const collector = $("#labAssignCollectorSelect").val();
    order.collector = collector;
    order.assignmentNote = $("#labAssignNote").val().trim();
    order.event = `Assigned to ${collector}`;
    persistLabOrder(order, { collector: collector, assignment_note: order.assignmentNote, event: order.event })
      .then(loadLabOrders).catch(function (error) { window.alert(error.message); });
    populateLabOrderDetails(order);
    setLabOrderDetailsTab("collection");
    renderLabOrdersTable();
    assignCollectorSubModal.close();
    if (window.toastr) window.toastr.success(`Collector updated to ${collector} for ${order.id}.`);
  });

  $("#labEnRouteForm").on("submit", function (event) {
    event.preventDefault();
    const order = enRouteSubModal.state.order;
    if (!order) return;
    order.event = "En route";
    order.stageDetail = `${order.collector} · En route`;
    persistLabOrder(order, { event: order.event, stage_detail: order.stageDetail })
      .then(loadLabOrders).catch(function (error) { window.alert(error.message); });
    populateLabOrderDetails(order);
    setLabOrderDetailsTab("collection");
    renderLabOrdersTable();
    enRouteSubModal.close();
    if (window.toastr) window.toastr.success(`Collector marked en route for ${order.id}.`);
  });

  $("#labRescheduleForm").on("submit", function (event) {
    event.preventDefault();
    if (!this.reportValidity() || !rescheduleSubModal.state.order) return;
    const order = rescheduleSubModal.state.order;
    const newDate = $("#labRescheduleDate").val();
    const newSlot = $("#labRescheduleSlot").val();
    order.date = newDate;
    order.time = formatCollectionTime(newSlot);
    order.rescheduleReason = $("#labRescheduleReason").val().trim();
    order.event = "Rescheduled";
    persistLabOrder(order, { date: order.date, time: order.time, reschedule_reason: order.rescheduleReason, event: order.event })
      .then(loadLabOrders).catch(function (error) { window.alert(error.message); });
    populateLabOrderDetails(order);
    setLabOrderDetailsTab("collection");
    renderLabOrdersTable();
    rescheduleSubModal.close();
    if (window.toastr) window.toastr.success(`Appointment rescheduled for ${order.id}.`);
  });

  function closeOrderActionMenu() {
    $orderActionMenu.addClass("hidden");
    $("#labOrdersTableBody [data-order-actions]").attr("aria-expanded", "false");
  }

  function closeOrderDetails() {
    $orderDetailsModal.addClass("hidden").removeClass("flex");
    document.body.classList.remove("overflow-hidden");
    if (lastOrderMenuTrigger) lastOrderMenuTrigger.focus();
  }

  function openOrderDetails(order, trigger, tabName = "order") {
    if (!order) return;
    populateLabOrderDetails(order);
    setLabOrderDetailsTab(tabName);
    $orderDetailsModal.removeClass("hidden").addClass("flex");
    document.body.classList.add("overflow-hidden");
    lastOrderMenuTrigger = trigger || null;
    $("#closeLabOrderDetails").trigger("focus");
  }

  function openCollectionModal(order, trigger) {
    if (!order) return;
    collectionOrder = order;
    collectionReturnToDetails = !$orderDetailsModal.hasClass("hidden");
    collectionReturnFocus = trigger || lastOrderMenuTrigger;
    if (collectionReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");

    $collectionForm[0].reset();
    const sampleReference = order.sampleReference || order.id.replace(/^LAB-/, "SMP-");
    const testNames = order.testItems && order.testItems.length
      ? order.testItems.map(function (item) { return item.name; }).join(", ")
      : order.tests;
    const dateParts = order.date.split("-").map(Number);
    const appointmentDate = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(dateParts[0], dateParts[1] - 1, dateParts[2]));
    const currentTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date());
    const $collector = $("#labCollectionCollector");
    const collectors = labAvailableCollectors;
    const stageLabels = {
      scheduled: "Scheduled",
      "sample-collected": "Sample Collected",
      processing: "Processing",
      completed: "Completed",
      cancelled: "Cancelled"
    };

    $("#labCollectionOrderId").text(order.id);
    $("#labCollectionOrderStatus").text(stageLabels[order.stage] || order.stage);
    $("#labCollectionPatientAndTests").text(`${order.name} · ${testNames}`);
    $("#labCollectionAppointment").text(`${appointmentDate} · ${order.time} · ${order.visit}`);
    $("#labCollectionSummaryReference").text(sampleReference);
    $("#labCollectionReference").val(sampleReference);
    $("#labCollectionTime").val(currentTime);
    $("#labCollectionNote").val(order.collectionNote || "");
    $("#labCollectionIdentityChecked").prop("checked", Boolean(order.identityVerified));
    $("#labCollectionLabelsChecked").prop("checked", Boolean(order.labelsVerified));
    $collector.empty().append(new Option("Select a collector", ""));
    collectors.forEach(function (name) {
      $collector.append(new Option(name, name));
    });
    $collector.val(order.collector || "");
    syncLabCustomSelect($collector[0]);

    $collectionModal.removeClass("hidden").addClass("flex");
    document.body.classList.add("overflow-hidden");
    $("#labCollectionReference").trigger("focus");
  }

  function closeCollectionModal(restoreContext = true) {
    $collectionModal.addClass("hidden").removeClass("flex");
    const shouldRestoreDetails = restoreContext && collectionReturnToDetails;
    if (shouldRestoreDetails) {
      $orderDetailsModal.removeClass("hidden").addClass("flex");
    } else {
      if (collectionReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");
      document.body.classList.remove("overflow-hidden");
    }

    if (restoreContext && collectionReturnFocus?.isConnected) collectionReturnFocus.focus();
    collectionOrder = null;
    collectionReturnToDetails = false;
    collectionReturnFocus = null;
  }

  function formatCollectionTime(time) {
    const [hours, minutes] = time.split(":").map(Number);
    const period = hours >= 12 ? "PM" : "AM";
    const hour12 = hours % 12 || 12;
    return `${String(hour12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${period}`;
  }

  function formatLabOrderTimeRange(startTime) {
    const match = startTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return startTime;
    const hour = Number(match[1]) % 12 + (match[3].toUpperCase() === "PM" ? 12 : 0);
    const startMinutes = hour * 60 + Number(match[2]);
    const endMinutes = (startMinutes + 30) % (24 * 60);
    const endHour = Math.floor(endMinutes / 60);
    const formatTime = function (minutes) {
      const hour12 = Math.floor(minutes / 60) % 12 || 12;
      return `${hour12}:${String(minutes % 60).padStart(2, "0")}`;
    };
    const startPeriod = hour >= 12 ? "PM" : "AM";
    const endPeriod = endHour >= 12 ? "PM" : "AM";
    return startPeriod === endPeriod
      ? `${formatTime(startMinutes)}–${formatTime(endMinutes)} ${startPeriod}`
      : `${formatTime(startMinutes)} ${startPeriod}–${formatTime(endMinutes)} ${endPeriod}`;
  }

  function openReceiptModal(order, trigger) {
    if (!order) return;
    receiptOrder = order;
    receiptReturnToDetails = !$orderDetailsModal.hasClass("hidden");
    receiptReturnFocus = trigger || lastOrderMenuTrigger;
    if (receiptReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");

    $receiptForm[0].reset();
    const sampleReference = order.sampleReference || order.id.replace(/^LAB-/, "SMP-");
    const testNames = order.testItems && order.testItems.length
      ? order.testItems.map(function (item) { return item.name; }).join(" · ")
      : order.tests;
    const receivingStaff = labAvailableCollectors;
    const $reference = $("#labReceiptReference");
    const $staff = $("#labReceiptStaff");

    $("#labReceiptOrderId").text(order.id);
    $("#labReceiptPatient").text(order.name);
    $("#labReceiptTests").text(testNames);
    $("#labReceiptAppointment").text(`${formatLabOrderTimeRange(order.time)} · ${order.visit}`);
    $reference.empty().append(new Option("Select a sample reference", ""));
    $reference.append(new Option(sampleReference, sampleReference));
    $reference.val(sampleReference);
    $staff.empty().append(new Option("Select receiving staff", ""));
    receivingStaff.forEach(function (name) {
      $staff.append(new Option(name, name));
    });
    $staff.val(order.receiptStaff || "");
    syncLabCustomSelect($reference[0]);
    syncLabCustomSelect($staff[0]);

    $receiptModal.removeClass("hidden").addClass("flex");
    document.body.classList.add("overflow-hidden");
    $reference.trigger("focus");
  }

  function closeReceiptModal(restoreContext = true) {
    $receiptModal.addClass("hidden").removeClass("flex");
    const shouldRestoreDetails = restoreContext && receiptReturnToDetails;
    if (shouldRestoreDetails) {
      $orderDetailsModal.removeClass("hidden").addClass("flex");
    } else {
      if (receiptReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");
      document.body.classList.remove("overflow-hidden");
    }

    if (restoreContext && receiptReturnFocus?.isConnected) receiptReturnFocus.focus();
    receiptOrder = null;
    receiptReturnToDetails = false;
    receiptReturnFocus = null;
  }

  function openProcessingModal(order, trigger) {
    if (!order) return;
    processingOrder = order;
    processingReturnToDetails = !$orderDetailsModal.hasClass("hidden");
    processingReturnFocus = trigger || lastOrderMenuTrigger;
    if (processingReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");

    $processingForm[0].reset();
    const sampleReference = order.sampleReference || order.id.replace(/^LAB-/, "SMP-");
    const testNames = order.testItems && order.testItems.length
      ? order.testItems.map(function (item) { return item.name; }).join(" · ")
      : order.tests;
    const dateParts = order.date.split("-").map(Number);
    const appointmentDate = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(dateParts[0], dateParts[1] - 1, dateParts[2]));

    $("#labProcessingOrderId").text(order.id);
    $("#labProcessingPatient").text(`${order.name} · ${testNames}`);
    $("#labProcessingAppointment").text(`${appointmentDate} · ${order.time} · ${order.visit}`);
    $("#labProcessingReference").text(sampleReference);
    const $team = $("#labProcessingTeam");
    if (order.processingTeam && !$team.find("option").toArray().some((option) => option.value === order.processingTeam)) {
      $team.append(new Option(order.processingTeam, order.processingTeam));
    }
    $team.val(order.processingTeam || "");
    if (!$team.val() && $team.find("option").length > 1) $team.val($team.find("option").eq(1).val());
    syncLabCustomSelect(document.getElementById("labProcessingTeam"));
    $("#labProcessingNote").val(order.processingNote || "");
    $processingModal.removeClass("hidden").addClass("flex");
    document.body.classList.add("overflow-hidden");
    $("#labProcessingTeam").trigger("focus");
  }

  function closeProcessingModal(restoreContext = true) {
    $processingModal.addClass("hidden").removeClass("flex");
    const shouldRestoreDetails = restoreContext && processingReturnToDetails;
    if (shouldRestoreDetails) {
      $orderDetailsModal.removeClass("hidden").addClass("flex");
    } else {
      if (processingReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");
      document.body.classList.remove("overflow-hidden");
    }

    if (restoreContext && processingReturnFocus?.isConnected) processingReturnFocus.focus();
    processingOrder = null;
    processingReturnToDetails = false;
    processingReturnFocus = null;
  }

  function setReportFileStatus(message, isError = false) {
    $("#labUploadReportFileStatus")
      .text(message)
      .toggleClass("text-red-600", isError)
      .toggleClass("text-slate-500", !isError);
  }

  function openUploadReportModal(order, trigger) {
    if (!order) return;
    uploadReportOrder = order;
    uploadReportReturnToDetails = !$orderDetailsModal.hasClass("hidden");
    uploadReportReturnFocus = trigger || lastOrderMenuTrigger;
    if (uploadReportReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");

    $uploadReportForm[0].reset();
    selectedReportFile = order.reportDraftFile || null;
    selectedSamplePdf = false;
    const reportTests = order.testItems && order.testItems.length
      ? order.testItems.map(function (item) { return item.name; })
      : [order.tests];
    const savedTests = order.reportDraft?.tests;
    const dateParts = order.date.split("-").map(Number);
    const appointmentDate = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(dateParts[0], dateParts[1] - 1, dateParts[2]));
    const $tests = $("#labUploadReportTests").empty();

    $("#labUploadReportOrderId").text(order.id);
    $("#labUploadReportPatientTests").text(`${order.name} · ${reportTests.join(" · ")}`);
    $("#labUploadReportAppointment").text(`${appointmentDate} · ${order.time} · ${order.visit}`);
    $("#labUploadReportReference").text(order.sampleReference || order.id.replace(/^LAB-/, "SMP-"));
    $("#labUploadReportTitleInput").val(order.reportDraft?.title || `${order.tests} report`);
    $("#labUploadReportTestsError").addClass("hidden");
    reportTests.forEach(function (test, index) {
      const inputId = `labUploadReportTest${index}`;
      const $checkbox = $("<input>", {
        type: "checkbox",
        id: inputId,
        value: test,
        class: "h-4 w-4 shrink-0 rounded accent-main-blue"
      }).prop("checked", !savedTests || savedTests.includes(test));
      const $label = $("<label>", { for: inputId })
        .addClass("inline-flex items-center gap-2 heading-14 font-medium text-darkk-gray")
        .append($checkbox, document.createTextNode(test));
      $tests.append($label);
    });

    const fileInput = document.getElementById("labUploadReportFile");
    fileInput.setCustomValidity("");
    if (selectedReportFile) {
      setReportFileStatus(`Selected file: ${selectedReportFile.name}.`);
    } else if (order.reportFileUrl) {
      setReportFileStatus("A report file is already saved. Choose a new PDF to replace it.");
    } else {
      setReportFileStatus("Select a PDF report to upload.");
    }

    $uploadReportModal.removeClass("hidden").addClass("flex");
    document.body.classList.add("overflow-hidden");
    $("#labUploadReportTitleInput").trigger("focus");
  }

  function closeUploadReportModal(restoreContext = true) {
    $uploadReportModal.addClass("hidden").removeClass("flex");
    const shouldRestoreDetails = restoreContext && uploadReportReturnToDetails;
    if (shouldRestoreDetails) {
      $orderDetailsModal.removeClass("hidden").addClass("flex");
    } else {
      if (uploadReportReturnToDetails) $orderDetailsModal.addClass("hidden").removeClass("flex");
      document.body.classList.remove("overflow-hidden");
    }

    if (restoreContext && uploadReportReturnFocus?.isConnected) uploadReportReturnFocus.focus();
    uploadReportOrder = null;
    uploadReportReturnToDetails = false;
    uploadReportReturnFocus = null;
    selectedReportFile = null;
    selectedSamplePdf = false;
  }

  $("#labOrdersTableBody").on("click", '[data-order-primary-action="Upload Report"]', function () {
    const orderId = this.closest("tr")?.dataset.orderId;
    const order = labOrdersData.find(function (item) {
      return item.id === orderId;
    });
    openUploadReportModal(order, this);
  });

  $("#labOrdersTableBody").on("click", '[data-order-primary-action="Record Receipt"]', function () {
    const orderId = this.closest("tr")?.dataset.orderId;
    const order = labOrdersData.find(function (item) {
      return item.id === orderId;
    });
    openReceiptModal(order, this);
  });

  $("#labOrdersTableBody").on("click", '[data-order-primary-action="Start Processing"]', function () {
    const orderId = this.closest("tr")?.dataset.orderId;
    const order = labOrdersData.find(function (item) {
      return item.id === orderId;
    });
    openProcessingModal(order, this);
  });

  $("#labOrdersTableBody").on("click", '[data-order-primary-action="Record Collection"]', function () {
    const orderId = this.closest("tr")?.dataset.orderId;
    const order = labOrdersData.find(function (item) {
      return item.id === orderId;
    });
    openCollectionModal(order, this);
  });

  $("#labOrdersTableBody").on("click", '[data-order-primary-action="Manage Collection"]', function () {
    const orderId = this.closest("tr")?.dataset.orderId;
    const order = labOrdersData.find(function (item) {
      return item.id === orderId;
    });
    openOrderDetails(order, this, "collection");
  });

  $("#labOrdersTableBody").on("click", '[data-order-primary-action="View Report"], [data-order-primary-action="View Details"]', function () {
    const orderId = this.closest("tr")?.dataset.orderId;
    const order = labOrdersData.find(function (item) {
      return item.id === orderId;
    });
    const detailsTab = this.dataset.orderPrimaryAction === "View Report" ? "reports" : "order";
    openOrderDetails(order, this, detailsTab);
  });

  $("#labOrdersTableBody").on("click", "[data-order-actions]", function (event) {
    event.preventDefault();
    event.stopPropagation();
    const menuButton = this;
    if (!$orderActionMenu.hasClass("hidden") && $orderActionMenu.data("opened-for") === menuButton) {
      closeOrderActionMenu();
      return;
    }

    closeOrderActionMenu();
    const orderId = menuButton.closest("tr")?.dataset.orderId;
    const selectedOrder = labOrdersData.find(function (item) { return item.id === orderId; });
    const allowScheduleChanges = selectedOrder?.stage === "scheduled";
    $orderActionMenu.find("[data-order-menu-action='reschedule'], [data-order-menu-action='cancel']")
      .toggleClass("hidden", !allowScheduleChanges);
    const menuEl = $orderActionMenu[0];
    $orderActionMenu.css({ top: "0px", left: "0px" }).removeClass("hidden");
    const originRect = menuEl.getBoundingClientRect();
    $orderActionMenu.css({ top: "100px", left: "100px" });
    const probeRect = menuEl.getBoundingClientRect();
    const scaleX = (probeRect.left - originRect.left) / 100 || 1;
    const scaleY = (probeRect.top - originRect.top) / 100 || 1;
    const menuWidth = probeRect.width || 220;
    const menuHeight = probeRect.height || 152;
    const rect = menuButton.getBoundingClientRect();

    let top = rect.bottom + 4;
    if (top + menuHeight > window.innerHeight) {
      top = Math.max(8, rect.top - menuHeight - 4);
    }
    const left = Math.max(
      8,
      Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth)
    );
    $orderActionMenu
      .css({
        top: `${(top - originRect.top) / scaleY}px`,
        left: `${(left - originRect.left) / scaleX}px`,
      })
      .data("opened-for", menuButton);
    $(menuButton).attr("aria-expanded", "true");
  });

  $(".crm-main-area, #labOrdersTableBody").closest(".overflow-x-auto").add(".crm-main-area").on("scroll", closeOrderActionMenu);

  $orderActionMenu.on("click", "[data-order-menu-action]", function () {
    const menuTrigger = $orderActionMenu.data("opened-for");
    const orderId = menuTrigger?.closest("tr")?.dataset.orderId;
    const order = labOrdersData.find(function (item) {
      return item.id === orderId;
    });
    const action = $(this).data("order-menu-action");
    closeOrderActionMenu();
    if (action === "details") {
      openOrderDetails(order, menuTrigger);
      return;
    }
    if (action === "reschedule") {
      rescheduleSubModal.open(order, menuTrigger);
      return;
    }
    if (action === "cancel" && window.confirm(`Cancel appointment ${orderId}?`)) {
      order.stage = "cancelled";
      order.event = "Cancelled by lab";
      persistLabOrder(order, { stage: "cancelled", event: order.event })
        .then(loadLabOrders).catch(function (error) { window.alert(error.message); });
    }
  });

  $(document).on("click.labOrderMenu", function (event) {
    if (!$(event.target).closest("#labOrderActionMenu, [data-order-actions]").length) {
      closeOrderActionMenu();
    }
  });

  $("#closeLabOrderDetails").on("click", closeOrderDetails);
  $("#labOrderDetailsFooterAction").on("click", function () {
    const label = $(this).text();
    if (label === "Record Collection") {
      const orderId = $("#labOrderDetailsTitle").text();
      const order = labOrdersData.find(function (item) {
        return item.id === orderId;
      });
      openCollectionModal(order, this);
      return;
    }
    if (label === "Record Receipt") {
      const orderId = $("#labOrderDetailsTitle").text();
      const order = labOrdersData.find(function (item) {
        return item.id === orderId;
      });
      openReceiptModal(order, this);
      return;
    }
    if (label === "Start Processing") {
      const orderId = $("#labOrderDetailsTitle").text();
      const order = labOrdersData.find(function (item) {
        return item.id === orderId;
      });
      openProcessingModal(order, this);
      return;
    }
    if (label === "Upload Report") {
      const orderId = $("#labOrderDetailsTitle").text();
      const order = labOrdersData.find(function (item) {
        return item.id === orderId;
      });
      openUploadReportModal(order, this);
      return;
    }
    if (label === "View Report") {
      const orderId = $("#labOrderDetailsTitle").text();
      const order = labOrdersData.find(function (item) { return item.id === orderId; });
      if (order?.reportFileUrl) window.open(order.reportFileUrl, "_blank", "noopener,noreferrer");
      else setLabOrderDetailsTab("reports");
    }
  });
  $("#closeLabReceiptModal").on("click", function () {
    closeReceiptModal();
  });
  $receiptModal.on("click", function (event) {
    if (event.target === this) closeReceiptModal();
  });
  $receiptForm.on("submit", function (event) {
    event.preventDefault();
    if (!this.reportValidity() || !receiptOrder) return;

    const order = receiptOrder;
    const currentTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date());
    order.receiptReference = $("#labReceiptReference").val();
    order.sampleReference = order.receiptReference;
    order.receiptStaff = $("#labReceiptStaff").val();
    order.receiptNote = $("#labReceiptNote").val().trim();
    order.receiptTimeLabel = formatCollectionTime(currentTime);
    order.stage = "processing";
    order.stageDetail = `Received by ${order.receiptStaff}`;
    order.event = `Sample received at lab · ${order.receiptTimeLabel} IST`;
    order.action = "Upload Report";
    persistLabOrder(order, { stage: order.stage, sample_reference: order.sampleReference, receipt_note: order.receiptNote, receipt_staff: order.receiptStaff, receipt_time_label: order.receiptTimeLabel, event: order.event, stage_detail: order.stageDetail })
      .then(loadLabOrders).catch(function (error) { window.alert(error.message); });

    closeReceiptModal(false);
    activeLabOrdersStage = "processing";
    $("#labOrdersStageFilter").val("all");
    $(".lab-orders-tab").removeClass("active border-main-blue text-main-blue").addClass("border-transparent text-slim-gray3");
    $("#labOrdersStatusTabs [data-stage-filter='processing']")
      .removeClass("border-transparent text-slim-gray3")
      .addClass("active border-main-blue text-main-blue");
    renderLabOrdersTable();
    $("#labOrdersStatusTabs [data-stage-filter='processing']").trigger("focus");
    if (window.toastr) window.toastr.success(`Lab receipt recorded for ${order.id}.`);
    else window.alert(`Lab receipt recorded for ${order.id}.`);
  });
  $("#closeLabProcessingModal").on("click", function () {
    closeProcessingModal();
  });
  $processingModal.on("click", function (event) {
    if (event.target === this) closeProcessingModal();
  });
  $processingForm.on("submit", function (event) {
    event.preventDefault();
    if (!this.reportValidity() || !processingOrder) return;

    const order = processingOrder;
    const team = $("#labProcessingTeam").val();
    const currentTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date());
    order.processingTeam = team;
    order.processingNote = $("#labProcessingNote").val().trim();
    order.processingTimeLabel = formatCollectionTime(currentTime);
    order.stage = "processing";
    order.stageDetail = team ? `${team} · In progress` : "In progress";
    order.event = `Processing started${team ? ` · ${team}` : ""} · ${order.processingTimeLabel} IST`;
    order.action = "Upload Report";
    persistLabOrder(order, { stage: order.stage, processing_team: team, processing_note: order.processingNote, processing_time_label: order.processingTimeLabel, event: order.event, stage_detail: order.stageDetail })
      .then(loadLabOrders).catch(function (error) { window.alert(error.message); });

    closeProcessingModal(false);
    activeLabOrdersStage = "processing";
    $("#labOrdersStageFilter").val("all");
    $(".lab-orders-tab").removeClass("active border-main-blue text-main-blue").addClass("border-transparent text-slim-gray3");
    $("#labOrdersStatusTabs [data-stage-filter='processing']")
      .removeClass("border-transparent text-slim-gray3")
      .addClass("active border-main-blue text-main-blue");
    renderLabOrdersTable();
    $("#labOrdersStatusTabs [data-stage-filter='processing']").trigger("focus");
    if (window.toastr) window.toastr.success(`Processing started for ${order.id}.`);
    else window.alert(`Processing started for ${order.id}.`);
  });
  $("#labUploadReportFile").on("change", function () {
    this.setCustomValidity("");
    const file = this.files && this.files[0];
    if (!file) {
      selectedReportFile = null;
      selectedSamplePdf = false;
      setReportFileStatus("Select a PDF report to upload.");
      return;
    }

    const error = !file.type.includes("pdf") && !/\.pdf$/i.test(file.name)
      ? "Choose a PDF file."
      : file.size > 2 * 1024 * 1024
        ? "The PDF must be 2 MB or smaller."
        : "";
    if (error) {
      this.setCustomValidity(error);
      this.reportValidity();
      this.value = "";
      selectedReportFile = null;
      selectedSamplePdf = false;
      setReportFileStatus(error, true);
      return;
    }

    selectedReportFile = file;
    selectedSamplePdf = false;
      setReportFileStatus(`Selected file: ${file.name}.`);
  });
  $("#closeLabUploadReportModal").on("click", function () {
    closeUploadReportModal();
  });
  $uploadReportModal.on("click", function (event) {
    if (event.target === this) closeUploadReportModal();
  });
  $uploadReportForm.on("submit", function (event) {
    event.preventDefault();
    if (!this.reportValidity() || !uploadReportOrder) return;
    const publishReport = event.originalEvent?.submitter?.value === "publish";

    const selectedTests = $("#labUploadReportTests input:checked").map(function () {
      return this.value;
    }).get();
    if (!selectedTests.length) {
      $("#labUploadReportTestsError").removeClass("hidden");
      $("#labUploadReportTests input").first().trigger("focus");
      return;
    }

    const fileInput = document.getElementById("labUploadReportFile");
    if (!selectedReportFile && !uploadReportOrder.reportFileUrl) {
      fileInput.setCustomValidity("Choose a PDF file.");
      fileInput.reportValidity();
      setReportFileStatus("Choose a PDF file.", true);
      return;
    }

    const order = uploadReportOrder;
    const detailsTab = $("#labOrderDetailsTabs [aria-selected='true']").data("details-tab") || "order";
    const returnToDetails = uploadReportReturnToDetails;
    const currentTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date());
    const reportTitle = $("#labUploadReportTitleInput").val().trim();
    const fileName = selectedReportFile?.name || order.reportDraft?.fileName || "Uploaded report.pdf";

    order.reportDraft = {
      title: reportTitle,
      fileName: fileName,
      tests: selectedTests,
    };
    order.reportDraftFile = selectedReportFile;
    order.reportDraftSavedAtLabel = formatCollectionTime(currentTime);
    order.stage = publishReport ? "completed" : "processing";
    order.event = `${publishReport ? "Report published" : "Draft report saved"} · ${order.reportDraftSavedAtLabel} IST`;
    order.action = publishReport ? "View Report" : "Upload Report";
    persistLabOrder(order, { stage: order.stage, report_draft: order.reportDraft, report_draft_saved_at: order.reportDraftSavedAtLabel, event: order.event }, selectedReportFile)
      .then(loadLabOrders).catch(function (error) { window.alert(error.message); });

    if (returnToDetails) {
      populateLabOrderDetails(order);
      setLabOrderDetailsTab(detailsTab);
    }
    closeUploadReportModal();
    activeLabOrdersStage = publishReport ? "completed" : "processing";
    $("#labOrdersStageFilter").val("all");
    $("#labOrdersStatusTabs [data-stage-filter]").removeClass("active border-main-blue text-main-blue").addClass("border-transparent text-slim-gray3");
    $(`#labOrdersStatusTabs [data-stage-filter='${activeLabOrdersStage}']`).removeClass("border-transparent text-slim-gray3").addClass("active border-main-blue text-main-blue");
    renderLabOrdersTable();
    if (!returnToDetails && !publishReport) {
      $(`#labOrdersTableBody tr[data-order-id="${order.id}"] [data-order-primary-action="Upload Report"]`).trigger("focus");
    }
    const reportMessage = publishReport ? `Report published for ${order.id}.` : `Draft report saved for ${order.id}.`;
    if (window.toastr) window.toastr.success(reportMessage);
    else window.alert(reportMessage);
  });
  $("#labUploadReportTests").on("change", "input[type='checkbox']", function () {
    if ($("#labUploadReportTests input:checked").length) {
      $("#labUploadReportTestsError").addClass("hidden");
    }
  });
  $("#closeLabCollectionModal").on("click", function () {
    closeCollectionModal();
  });
  $collectionModal.on("click", function (event) {
    if (event.target === this) closeCollectionModal();
  });
  $collectionForm.on("submit", function (event) {
    event.preventDefault();
    if (!this.reportValidity() || !collectionOrder) return;

    const order = collectionOrder;
    const time = $("#labCollectionTime").val();
    const collector = $("#labCollectionCollector").val();
    order.sampleReference = $("#labCollectionReference").val().trim();
    order.collectionTime = time;
    order.collectionTimeLabel = formatCollectionTime(time);
    order.collectionNote = $("#labCollectionNote").val().trim();
    order.identityVerified = $("#labCollectionIdentityChecked").prop("checked");
    order.labelsVerified = $("#labCollectionLabelsChecked").prop("checked");
    order.collector = collector;
    order.stage = "sample-collected";
    order.stageDetail = `Collected by ${collector}`;
    order.event = `Sample collected at ${order.collectionTimeLabel} IST`;
    order.action = "Record Receipt";
    persistLabOrder(order, { stage: order.stage, collector: order.collector, sample_reference: order.sampleReference, collection_note: order.collectionNote, collection_time_label: order.collectionTimeLabel, identity_verified: order.identityVerified, labels_verified: order.labelsVerified, event: order.event, stage_detail: order.stageDetail })
      .then(loadLabOrders).catch(function (error) { window.alert(error.message); });

    closeCollectionModal(false);
    activeLabOrdersStage = "sample-collected";
    $("#labOrdersStageFilter").val("all");
    const selectedCollector = $("#labOrdersCollectorFilter").val();
    if (selectedCollector !== "all" && selectedCollector !== collector.toLowerCase()) {
      $("#labOrdersCollectorFilter").val("all");
    }
    $(".lab-orders-tab").removeClass("active border-main-blue text-main-blue").addClass("border-transparent text-slim-gray3");
    $("#labOrdersStatusTabs [data-stage-filter='sample-collected']")
      .removeClass("border-transparent text-slim-gray3")
      .addClass("active border-main-blue text-main-blue");
    renderLabOrdersTable();
    $("#labOrdersStatusTabs [data-stage-filter='sample-collected']").trigger("focus");
    if (window.toastr) window.toastr.success(`Sample collection recorded for ${order.id}.`);
    else window.alert(`Sample collection recorded for ${order.id}.`);
  });
  $orderDetailsModal.on("click", function (event) {
    if (event.target === this) closeOrderDetails();
  });
  $("#labOrderDetailsTabs").on("click", "[data-details-tab]", function () {
    setLabOrderDetailsTab($(this).data("details-tab"));
  });
  $orderDetailsModal.on("click", "[data-open-details-tab]", function () {
    setLabOrderDetailsTab($(this).data("open-details-tab"));
  });
  $(document).on("keydown.labOrderDetails", function (event) {
    if (event.key !== "Escape") return;
    if (!$assignCollectorModal.hasClass("hidden")) assignCollectorSubModal.close();
    else if (!$enRouteModal.hasClass("hidden")) enRouteSubModal.close();
    else if (!$rescheduleModal.hasClass("hidden")) rescheduleSubModal.close();
    else if (!$uploadReportModal.hasClass("hidden")) closeUploadReportModal();
    else if (!$processingModal.hasClass("hidden")) closeProcessingModal();
    else if (!$receiptModal.hasClass("hidden")) closeReceiptModal();
    else if (!$collectionModal.hasClass("hidden")) closeCollectionModal();
    else if (!$orderDetailsModal.hasClass("hidden")) closeOrderDetails();
    else closeOrderActionMenu();
  });

  $("#labOrdersStatusTabs").on("click", "[data-stage-filter]", function () {
    activeLabOrdersStage = $(this).data("stage-filter");
    labOrdersPage = 1;
    $("#labOrdersStageFilter").val("all");
    $(".lab-orders-tab").removeClass("active border-main-blue text-main-blue").addClass("border-transparent text-slim-gray3");
    $(this).removeClass("border-transparent text-slim-gray3").addClass("active border-main-blue text-main-blue");
    renderLabOrdersTable();
  });

  $("#labOrdersStageFilter, #labOrdersTestFilter, #labOrdersCollectorFilter").on("change", function () {
    labOrdersPage = 1;
    if ($(this).is("#labOrdersStageFilter")) {
      activeLabOrdersStage = "all";
      $(".lab-orders-tab").removeClass("active border-main-blue text-main-blue").addClass("border-transparent text-[#8794a8]");
      $("[data-stage-filter='all']").removeClass("border-transparent text-[#8794a8]").addClass("active border-main-blue text-main-blue");
    }
    renderLabOrdersTable();
  });
  $(".lab-visit-filter").on("click", function () {
    activeLabOrdersVisit = $(this).data("visit-filter");
    labOrdersPage = 1;
    $(".lab-visit-filter").removeClass("bg-white font-medium text-main-blue shadow-sm").addClass("text-[#8794a8]");
    $(this).removeClass("text-[#8794a8]").addClass("bg-white font-medium text-main-blue shadow-sm");
    renderLabOrdersTable();
  });

  $("#appointmentSearch").on("input", function () {
    labOrdersPage = 1;
    renderLabOrdersTable();
  });
  $("#labOrdersRowsPerPage").on("change", function () {
    labOrdersPageSize = Number($(this).val()) || 10;
    labOrdersPage = 1;
    renderLabOrdersTable();
  });
  $("#labOrdersPreviousPage").on("click", function () {
    if (labOrdersPage > 1) {
      labOrdersPage -= 1;
      renderLabOrdersTable();
    }
  });
  $("#labOrdersNextPage").on("click", function () {
    if (labOrdersPage * labOrdersPageSize < filteredLabOrders.length) {
      labOrdersPage += 1;
      renderLabOrdersTable();
    }
  });

  initLabCustomSelects();
  loadLabOrders();
});

$(document).ready(function () {
  const exportModal = document.getElementById("labOrdersExportModal");

  function closeLabOrdersExport() {
    if (!exportModal) return;
    exportModal.classList.add("hidden");
    exportModal.classList.remove("flex");
    document.body.classList.remove("overflow-hidden");
  }

  function localDateValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  $("#openLabOrdersExport").on("click", function () {
    if (!exportModal) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let start = currentStartDate || currentFilterDate;
    let end = currentEndDate || currentFilterDate;
    const availableDates = filteredLabOrders.map(function (order) {
      return order.date;
    }).filter(Boolean).sort();
    if (!start && ["week", "month", "year"].includes(currentDateFilter)) {
      const range = quickDateRange(currentDateFilter, today);
      start = range.start;
      end = range.end;
    }
    $("#labOrdersExportStart").val(start || availableDates[0] || localDateValue(today));
    $("#labOrdersExportEnd").val(end || availableDates[availableDates.length - 1] || localDateValue(today));
    exportModal.classList.remove("hidden");
    exportModal.classList.add("flex");
    document.body.classList.add("overflow-hidden");
    $("#closeLabOrdersExport").trigger("focus");
  });

  $("#closeLabOrdersExport, #cancelLabOrdersExport").on("click", closeLabOrdersExport);
  $("#labOrdersExportModal").on("click", function (event) {
    if (event.target === this) closeLabOrdersExport();
  });

  let activeExportFormat = "pdf";
  $("#labOrdersExportModal").on("click", "[data-export-format]", function () {
    activeExportFormat = $(this).data("export-format") || "pdf";
    $("#labOrdersExportModal [data-export-format]")
      .removeClass("bg-main-blue font-semibold text-white")
      .addClass("bg-slim-gray4 font-medium text-slim-gray5");
    $(this)
      .removeClass("bg-slim-gray4 font-medium text-slim-gray5")
      .addClass("bg-main-blue font-semibold text-white");
  });
  $(document).on("keydown.labOrdersExport", function (event) {
    if (event.key === "Escape" && exportModal && !exportModal.classList.contains("hidden")) {
      closeLabOrdersExport();
    }
  });

  $("#generateLabOrdersExport").on("click", function () {
    const jsPdf = window.jspdf && window.jspdf.jsPDF;
    if (!jsPdf) {
      if (window.toastr) window.toastr.error("The PDF export library is unavailable.");
      else window.alert("The PDF export library is unavailable.");
      return;
    }

    const selectedColumns = Array.from(
      document.querySelectorAll("[data-export-column]:checked")
    ).map(function (input) {
      return input.dataset.exportColumn;
    });
    if (!selectedColumns.length) {
      if (window.toastr) window.toastr.error("Select at least one column to export.");
      else window.alert("Select at least one column to export.");
      return;
    }

    const startDate = $("#labOrdersExportStart").val();
    const endDate = $("#labOrdersExportEnd").val();
    if (startDate && endDate && startDate > endDate) {
      if (window.toastr) window.toastr.error("The start date must be on or before the end date.");
      else window.alert("The start date must be on or before the end date.");
      return;
    }

    const dataKeys = {
      "Order ID": function (card) { return card.dataset.orderId || ""; },
      Assignment: function (card) { return card.dataset.assignment || card.dataset.serviceType || "Lab"; },
      "Visit type": function (card) { return card.dataset.visitType || ""; },
      Tests: function (card) { return card.dataset.tests || card.dataset.details || ""; },
      Status: function (card) { return card.dataset.status || ""; },
      "Time (IST)": function (card) { return card.dataset.time || (card.dataset.date || "").split(",")[1]?.trim() || ""; },
      "Appointment date": function (card) { return card.dataset.date || ""; },
      Patient: function (card) { return card.dataset.name || ""; }
    };
    const tableBody = document.getElementById("labOrdersTableBody");
    const exportScope = $("#labOrdersExportScope").val() || "filtered";
    const sourceOrders = exportScope === "all" && typeof labOrdersData !== "undefined"
      ? labOrdersData
      : filteredLabOrders;
    const exportRows = tableBody
      ? sourceOrders.map(function (order) {
        const status = order.stage.replace(/(^|-)([a-z])/g, function (_, separator, letter) {
          return (separator ? " " : "") + letter.toUpperCase();
        });
        return {
          dataset: {
            orderId: order.id,
            assignment: order.collector,
            visitType: order.visit,
            tests: `${order.tests}${order.extra ? ` · ${order.extra}` : ""}`,
            status: status,
            time: order.time,
            date: order.date,
            name: order.name
          }
        };
      })
      : Array.from(document.querySelectorAll(
        "#cards-container .card-all-pending, #cards-container .card-all-accepted, " +
        "#cards-container .card-all-completed, #cards-container .card-all-cancelled, " +
        "#cards-container .card-all-missed"
      ));
    const cards = exportRows.filter(function (card) {
      const date = labOrderDateIso(card);
      if (!date) return false;
      return (!startDate || date >= startDate) && (!endDate || date <= endDate);
    });

    try {
      if (activeExportFormat === "csv" || activeExportFormat === "xlsx") {
        const csvLines = [selectedColumns]
          .concat(cards.map(function (card) {
            return selectedColumns.map(function (column) {
              return dataKeys[column](card);
            });
          }))
          .map(function (row) {
            return row.map(function (cell) {
              return `"${String(cell).replace(/"/g, '""')}"`;
            }).join(",");
          })
          .join("\n");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([csvLines], { type: "text/csv;charset=utf-8;" }));
        link.download = "lab-orders-report.csv";
        link.click();
        closeLabOrdersExport();
        return;
      }
      const pdf = new jsPdf("l", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      let y = 16;

      pdf.setFontSize(15);
      pdf.text("Lab Orders Report", 14, y);
      y += 8;
      pdf.setFontSize(9);
      pdf.text(`Date range: ${startDate || "Any"} to ${endDate || "Any"}`, 14, y);
      pdf.text(`Orders in current results: ${cards.length}`, pageWidth - 70, y);
      y += 9;
      pdf.setFont("helvetica", "bold");
      pdf.text(selectedColumns.join(" | "), 14, y);
      y += 6;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);

      cards.forEach(function (card) {
        const row = selectedColumns.map(function (column) {
          return `${column}: ${dataKeys[column](card)}`;
        }).join("   |   ");
        const lines = pdf.splitTextToSize(row, pageWidth - 28);
        const rowHeight = lines.length * 4.5;
        if (y + rowHeight > pageHeight - 14) {
          pdf.addPage();
          y = 16;
        }
        pdf.text(lines, 14, y);
        y += rowHeight + 3;
      });

      pdf.save("lab-orders-report.pdf");
      closeLabOrdersExport();
    } catch (error) {
      console.error("Lab orders PDF export failed:", error);
      if (window.toastr) window.toastr.error("Unable to generate the orders report.");
      else window.alert("Unable to generate the orders report.");
    }
  });

// Top-right Orders Three Dots Menu
$(document).ready(function () {

    const $toggle = $("#labOrdersMoreToggle");
    const $menu = $("#labOrdersMoreMenu");

    if (!$toggle.length || !$menu.length) {
        return;
    }

    // Open / Close dropdown
    $toggle.off("click.labOrdersMore").on("click.labOrdersMore", function (e) {
        e.preventDefault();
        e.stopPropagation();

        $menu.toggleClass("hidden");

        const isOpen = !$menu.hasClass("hidden");
        $toggle.attr("aria-expanded", isOpen);
    });

    // Handle Refresh and Print actions
    $menu.off("click.labOrdersMore").on(
        "click.labOrdersMore",
        "[data-lab-orders-more-action]",
        function (e) {

            e.preventDefault();
            e.stopPropagation();

            const action = $(this).attr("data-lab-orders-more-action");

            $menu.addClass("hidden");
            $toggle.attr("aria-expanded", "false");

            if (action === "refresh") {

                if (typeof renderLabOrdersTable === "function") {
                    renderLabOrdersTable();

                    if (window.toastr) {
                        toastr.success("Orders refreshed successfully!");
                    }
                } else {
                    console.error("renderLabOrdersTable() function not found.");
                }

            } else if (action === "print") {

                window.print();

            }
        }
    );

    // Close dropdown when clicking outside
    $(document).off("click.labOrdersMore").on(
        "click.labOrdersMore",
        function (e) {

            if (!$(e.target).closest("#labOrdersMoreWrapper").length) {
                $menu.addClass("hidden");
                $toggle.attr("aria-expanded", "false");
            }
        }
    );

    // Close dropdown using Escape key
    $(document).off("keydown.labOrdersMore").on(
        "keydown.labOrdersMore",
        function (e) {

            if (e.key === "Escape") {
                $menu.addClass("hidden");
                $toggle.attr("aria-expanded", "false");
            }
        }
    );

}); // Close Three Dots ready

}); // Close Export Orders ready
