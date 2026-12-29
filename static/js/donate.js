let expandedDonationCard = null;

function closeExpandedDonationCard() {
  if (!expandedDonationCard) return;

  const card = expandedDonationCard;
  const cardContainer = card.closest(".card-container");
  card.querySelector(".default-heading")?.classList.remove("hidden");
  card.querySelector(".expanded-heading")?.classList.add("hidden");
  const paragraph = card.querySelector(".expanded-para");
  if (paragraph) {
    paragraph.hidden = true;
    paragraph.style.removeProperty("display");
    paragraph.classList.add("hidden");
  }
  const readMoreButton = card.querySelector(".read-more-btn");
  readMoreButton?.classList.remove("hidden");
  readMoreButton?.setAttribute("aria-expanded", "false");
  card.querySelector(".donation-amount")?.classList.remove("hidden");
  card.querySelector(".donate-btn-container")?.classList.remove("hidden");
  card.querySelector(".donation-line")?.classList.remove("hidden");
  card.querySelector(".expanded-buttons")?.classList.add("hidden");

  const image = card.querySelector(".donation-card-image");
  if (image) image.style.height = "";

  cardContainer?.querySelectorAll(".donation-card.hidden").forEach((item) => {
    item.classList.remove("hidden");
  });
  cardContainer?.classList.add(
    "grid",
    "grid-cols-1",
    "sm:grid-cols-2",
    "lg:grid-cols-3",
    "gap-5",
    "justify-items-center",
    "w-full",
  );
  document.querySelector(".tabs-section")?.classList.remove("hidden");
  document.querySelector("#organizationFilters")?.classList.remove("hidden");
  document
    .querySelector(".organization-pagination-section")
    ?.classList.remove("hidden");
  document.querySelector(".close-expanded")?.classList.add("hidden");
  expandedDonationCard = null;
}

$(document).on("click", ".read-more-btn", function (event) {
  event.preventDefault();
  const card = this.closest(".donation-card");
  const cardContainer = card?.closest(".card-container");
  if (!card || !cardContainer) return;

  expandedDonationCard = card;
  cardContainer.querySelectorAll(".donation-card").forEach((item) => {
    if (item !== card) item.classList.add("hidden");
  });
  cardContainer.classList.remove(
    "grid",
    "grid-cols-1",
    "sm:grid-cols-2",
    "lg:grid-cols-3",
    "gap-5",
    "justify-items-center",
  );
  cardContainer.classList.add("w-full");
  card.classList.add("w-full", "max-w-none");

  card.querySelector(".default-heading")?.classList.add("hidden");
  card.querySelector(".expanded-heading")?.classList.remove("hidden");
  const paragraph = card.querySelector(".expanded-para");
  if (paragraph) {
    paragraph.hidden = false;
    paragraph.classList.remove("hidden");
    paragraph.style.display = "block";
  }
  const readMoreButton = card.querySelector(".read-more-btn");
  readMoreButton?.classList.add("hidden");
  readMoreButton?.setAttribute("aria-expanded", "true");
  card.querySelector(".donation-amount")?.classList.add("hidden");
  card.querySelector(".donate-btn-container")?.classList.add("hidden");
  card.querySelector(".donation-line")?.classList.add("hidden");
  card.querySelector(".expanded-buttons")?.classList.remove("hidden");

  const image = card.querySelector(".donation-card-image");
  if (image) image.style.height = "220px";

  document.querySelector(".tabs-section")?.classList.add("hidden");
  document.querySelector("#organizationFilters")?.classList.add("hidden");
  document
    .querySelector(".organization-pagination-section")
    ?.classList.add("hidden");
  document.querySelector(".close-expanded")?.classList.remove("hidden");
});

$(document).on("click", ".close-expanded", closeExpandedDonationCard);

$(document).on("click", ".donation-filter-toggle", function (event) {
  event.preventDefault();
  event.stopPropagation();

  const $menu = $(this).siblings(".donation-filter-menu").first();
  const shouldOpen = !$menu.is(":visible");

  $(".donation-filter-menu").not($menu).addClass("hidden").hide();
  $(".donation-filter-toggle").not(this).attr("aria-expanded", "false");
  $menu.toggleClass("hidden", !shouldOpen);
  if (shouldOpen) {
    $menu.show();
  } else {
    $menu.hide();
  }
  $(this).attr("aria-expanded", String(shouldOpen));
});

$(document).on("click.donationFilters", function (event) {
  if ($(event.target).closest(".dropdown").length) return;
  $(".donation-filter-menu").addClass("hidden").hide();
  $(".donation-filter-toggle").attr("aria-expanded", "false");
});

function normalizeDonationWebsiteUrl(value) {
  const website = String(value || "").trim();
  if (!website) return null;

  const candidate = /^https?:\/\//i.test(website)
    ? website
    : `https://${website.replace(/^\/+/, "")}`;
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

$(document).on("click", ".visit-website-btn", function (event) {
  const normalizedUrl = normalizeDonationWebsiteUrl(
    this.getAttribute("data-website-url"),
  );
  if (!normalizedUrl) {
    event.preventDefault();
    console.error("The organization's website URL is invalid.");
    if (window.toastr) {
      window.toastr.error("This organization's website address is invalid.");
    }
    return;
  }

  this.href = normalizedUrl;
  this.rel = "noopener noreferrer";
  this.target = "_blank";
});

$(document).on("click", ".donation-tab-btn", function () {
  const target = String($(this).data("tab"));
  $(".donation-tab-btn")
    .removeClass("border-blue-500 text-blue-600")
    .addClass("border-transparent text-gray-500")
    .attr("aria-selected", "false");
  $(this)
    .removeClass("border-transparent text-gray-500")
    .addClass("border-blue-500 text-blue-600")
    .attr("aria-selected", "true");

  $("#organization, #donation-history").addClass("hidden");
  $("#" + target).removeClass("hidden");
  $("#breadcrumbCurrent").text(
    target === "donation-history" ? "Donation History" : "Organisations",
  );
});

$(function () {
  $('.donation-tab-btn[data-tab="organization"]').trigger("click");
});

function openAssignmentPopup() {
  document.querySelector(".assignmentPopup").classList.remove("hidden");
}

function closeAssignmentPopup() {
  document.querySelector(".assignmentPopup").classList.add("hidden");
}

function openPopupDonation() {
  document.querySelector(".donationPopup").classList.remove("hidden");
}

function closePopupDonation() {
  document.querySelector(".donationPopup").classList.add("hidden");
}
console.log("Popup");

$(".filter-toggle-btn").on("click", function (e) {
  e.stopPropagation();
  $(".filter-popup").not($(this).siblings(".filter-popup")).addClass("hidden");
  $(this).siblings(".filter-popup").toggleClass("hidden");
});

$(document).on("click", function () {
  $(".filter-popup").addClass("hidden");
});

// Open the nested share popup
$(".openSharePopup").click(function () {
  $(".sharePopup").removeClass("hidden");
});

// Close the nested share popup
$(".closeSharePopup").click(function () {
  $(".sharePopup").addClass("hidden");
});

function openPostDetail(el) {
  document.getElementById("modalNgoName").textContent =
    el.getAttribute("data-ngo-name");
  document.getElementById("modalHeader").textContent =
    el.getAttribute("data-header");
  document.getElementById("modalDescription").textContent =
    el.getAttribute("data-description");
  var website = el.getAttribute("data-website-url");
  var websiteLink = document.getElementById("modalWebsite");
  if (website) {
    websiteLink.textContent = website;
    websiteLink.href = website.startsWith("http")
      ? website
      : "https://" + website;
    websiteLink.style.display = "block";
  } else {
    websiteLink.style.display = "none";
  }
  document.getElementById("postDetailModal").classList.remove("hidden");
}
function closePostDetail() {
  document.getElementById("postDetailModal").classList.add("hidden");
}
function toggleExpand(btn) {
  const card = btn.closest(".donation-card");
  const para = card.querySelector(".expanded-para");
  const buttons = card.querySelector(".expanded-buttons");
  if (para && buttons) {
    para.classList.toggle("hidden");
    buttons.classList.toggle("hidden");
    btn.textContent = para.classList.contains("hidden")
      ? "Read More"
      : "Read Less";
  }
}

// for exporting donation history
$(".view-donation-history-btn").on("click", function () {
  console.log("View donation history button clicked");
  const rangeEnd = new Date();
  const rangeStart = new Date(rangeEnd);
  rangeStart.setDate(rangeStart.getDate() - 6);
  const formatShortDate = (date) =>
    `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getFullYear()).slice(-2)}`;
  $("#donation-history-export-date-range").text(
    `Last 7 days (${formatShortDate(rangeStart)} to ${formatShortDate(rangeEnd)})`
  );
  $(".view-donation-history-popup").addClass("flex").removeClass("hidden");
  console.log("Loading donation history...");
  $.ajax({
    url: "/donate/export-donation-history/",
    type: "GET",
    success: function (response) {
      console.log("Donation history loaded successfully.");
      $("#donateHistoryTableExport").html(response.html);
    },
    error: function () {
      console.error("Failed to load donation history.");
      alert("Failed to load donation history.");
    },
  });
});
$(".close-donation-history-popup").on("click", function () {
  $(".view-donation-history-popup").removeClass("flex").addClass("hidden");
});

$(document).on("click", ".download-btn", async function (event) {
  event.stopPropagation();
  const $container = $(this).closest(".popup").find(".download-container");

  if ($container.length === 0) {
    console.error("[ERROR] download-container not found");
    return;
  }
  if (typeof html2pdf !== "function") {
    toastr.error("PDF export is unavailable. Please try again later.");
    return;
  }

  const clone = $container[0].cloneNode(true);
  clone.style.position = "fixed";
  clone.style.left = "-10000px";
  clone.style.top = "0";
  clone.style.width = `${$container.outerWidth()}px`;
  clone.style.height = "auto";
  clone.style.maxHeight = "none";
  clone.style.overflow = "visible";
  clone.style.visibility = "visible";
  clone.style.display = "block";
  clone.style.zIndex = "1";
  document.body.appendChild(clone);

  const opt = {
    margin: 0,
    filename: "donation-details.pdf",
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, scrollY: 0, scrollX: 0 },
    jsPDF: { unit: "in", format: "letter", orientation: "portrait" },
  };

  try {
    await html2pdf().set(opt).from(clone).save();
  } catch (error) {
    console.error("[ERROR] PDF generation failed:", error);
    toastr.error("Failed to export donation history.");
  } finally {
    clone.remove();
  }
});
function loadDonationHistory(page = 1, $container = $("#donationHistory")) {
  const query = $container.find('input[name="donation_history_query"]').val();
  const startDate = $container.data("start-date") || "";
  const endDate = $container.data("end-date") || "";
  const dateRange = $container.data("range-label") || ""; // NEW: store daterange
  const saved = $container.attr("id") === "donationSaved" ? "true" : "false";
  console.log("Your query: ", query);
  $.ajax({
    url: "/donate/donation-history/",
    type: "GET",
    data: {
      query: query,
      page: page,
      limit: 50,
      start_date: startDate,
      end_date: endDate,
      daterange: dateRange, // match Django param
      saved_only: saved,
    },
    success: function (response) {
      $container.find("tbody.donate-history").html(response.html);
      renderPagination(response.current_page, response.total_pages, $container);
    },
    error: function (xhr, status, error) {
      console.error("Donation history request failed:", status, error, xhr.responseText);
      toastr.error("Failed to load donation history.");
    },
  });
}

function renderPagination(current, total, $container) {
  let html = "";
  const pageHandler = $container.attr("id") === "donationHistory"
    ? "changeDonationHistoryPage"
    : "changePage";
  const activeColor = getPaginationThemeColor(); // 🔥 dynamic color

  html += `
      <button
        onclick="${pageHandler}(${current - 1})"
        class="bg-white px-3 py-1 rounded text-light-gray1 text-sm"
        ${current === 1 ? "disabled" : ""}
      >
        Previous
      </button>
    `;

  function pageBtn(i) {
    const btnClass =
      i === current ? `bg-${activeColor} text-white` : "bg-pagination";

    return `
        <button
          onclick="${pageHandler}(${i})"
          class="px-3 py-1.5 rounded-lg text-sm ${btnClass}"
        >
          ${i}
        </button>
      `;
  }

  if (total <= 5) {
    for (let i = 1; i <= total; i++) {
      html += pageBtn(i);
    }
  } else {
    html += pageBtn(1);

    if (current <= 3) {
      for (let i = 2; i <= 4; i++) html += pageBtn(i);
      html += `<span class="px-2">...</span>`;
      html += pageBtn(total);
    } else if (current > 3 && current < total - 2) {
      html += `<span class="px-2">...</span>`;
      for (let i = current - 1; i <= current + 1; i++) html += pageBtn(i);
      html += `<span class="px-2">...</span>`;
      html += pageBtn(total);
    } else {
      html += `<span class="px-2">...</span>`;
      for (let i = total - 3; i <= total; i++) html += pageBtn(i);
    }
  }

  html += `
      <button
        onclick="${pageHandler}(${current + 1})"
        class="bg-white px-3 py-1 rounded text-light-gray1 text-sm"
        ${current === total ? "disabled" : ""}
      >
        Next
      </button>
    `;

  $container.find("#pagination-container").html(html);
}

function changeDonationHistoryPage(page) {
  loadDonationHistory(page, $("#donationHistory"));
}

function openDonationHistoryDatepicker($container) {
  const $datepicker = $container.find(".datepicker-inline");
  if (!$.fn.datepicker || !$datepicker.length) return;

  // jQuery UI replaces the clicked month arrow while changing months. The
  // shared outside-click handler can then see a detached target and hide the
  // calendar. Keep month navigation inside the donation picker.
  $datepicker
    .off("click.donationDateNavigation", ".ui-datepicker-prev, .ui-datepicker-next")
    .on("click.donationDateNavigation", ".ui-datepicker-prev, .ui-datepicker-next", function (event) {
      event.stopPropagation();
    });

  let firstDate = "";
  $datepicker.datepicker("option", "dateFormat", "yy-mm-dd");
  $datepicker.datepicker("option", "changeMonth", true);
  $datepicker.datepicker("option", "changeYear", true);
  $datepicker.datepicker("option", "yearRange", "2000:2035");
  $datepicker.datepicker("option", "firstDay", 0);
  $datepicker.datepicker("option", "dayNamesMin", ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]);
  $datepicker.datepicker("option", "monthNamesShort", ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
  $datepicker.datepicker("option", "beforeShowDay", function (date) {
    const dateText = $.datepicker.formatDate("yy-mm-dd", date);
    const classes = [];
    if (firstDate && dateText === firstDate) {
      classes.push("hospital-date-range-start");
    }
    return [true, classes.join(" "), ""];
  });
  $datepicker.datepicker("option", "onSelect", function (dateText) {
    if (!firstDate) {
      firstDate = dateText;
      // Donation history custom ranges need a second selection to complete.
      // Keep the prompt visible above the inline calendar.
      if (window.toastr) {
        window.toastr.info("Please select an end date.");
      } else if (window.showToaster) {
        window.showToaster("info", "Please select an end date.");
      }
      $datepicker.datepicker("refresh");
      return;
    }

    let startDate = firstDate;
    let endDate = dateText;
    if (startDate > endDate) [startDate, endDate] = [endDate, startDate];

    $container.data("start-date", startDate);
    $container.data("end-date", endDate);
    $container.data("range-label", "custom");
    loadDonationHistory(1, $container);
    $datepicker.closest(".datepicker-container").addClass("hidden").hide();
    firstDate = "";
    $datepicker.datepicker("refresh");
  });

  $container.find(".filterDropdown").addClass("hidden").hide();
  $datepicker.closest(".datepicker-container").removeClass("hidden").show();
}

// Initial tab click to load data
let donationHistoryLoaded = false;

$('.donation-tab-btn[data-tab="donation-history"]').on("click", function () {
  if (!donationHistoryLoaded) {
    loadDonationHistory(1, $("#donationHistory"));
    donationHistoryLoaded = true;
  }
});

// Search typing
$(document).on("input", 'input[name="donation_history_query"]', function () {
  const $container = $(this).closest(".postDiv");
  loadDonationHistory(1, $container);
});

// Date presets and custom range for Donation History.
$(document).on("click", ".donation-history .donationdaterange", function () {
  const $container = $(this).closest("#donationHistory");
  const range = String($(this).data("range") || "");
  const $dropdown = $(this).closest(".dropdown");
  $dropdown.find(".donation-filter-menu").addClass("hidden").hide();
  $dropdown.find(".donation-filter-toggle").attr("aria-expanded", "false");
  if (range.toLowerCase() === "custom") {
    openDonationHistoryDatepicker($container);
    return;
  }

  $container.data("start-date", "");
  $container.data("end-date", "");
  $container.data("range-label", range);
  $container.find(".datepicker-container").hide();
  $container.find(".filterDropdown").hide();
  loadDonationHistory(1, $container);
});

// The shared dropdown handler stops propagation at the calendar icon, so bind
// directly to this icon to make the custom range available from either click target.
$(".donation-history .calendar-icon").on("click", function (event) {
  event.stopImmediatePropagation();
  openDonationHistoryDatepicker($(this).closest("#donationHistory"));
});

// Pagination click
// .pagination-btn is also used by other panels on this page (e.g. the Rewards
// points table), so only act when the clicked pager actually sits inside a
// donation history table. Otherwise this handler fired a spurious
// loadDonationHistory() for an unrelated panel.
$(document).on("click", ".pagination-btn", function () {
  const $container = $(this).closest(".postDiv");
  if (!$container.length || !$container.find("tbody.donate-history").length) {
    return;
  }
  const page = $(this).data("page");
  loadDonationHistory(page, $container); // fixed typo
});

//open donate popup
function openDonatePopup(donationId) {
  fetch(`/donate/get-donate-bill/${encodeURIComponent(donationId)}/`)
    .then(async (response) => {
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to load receipt.");
      }
      return data;
    })
    .then((data) => {
      document.getElementById("receiptNo").innerText = data.receipt_no;
      document.getElementById("paymentDate").innerText = data.payment_date;
      document.getElementById("ngoName").innerText = data.ngo_name;
      document.getElementById("sign").innerText = data.ngo_name;
      document.getElementById("panNumber").innerText = data.pan;
      document.getElementById("address").innerText = data.address;
      document.getElementById("name").innerText = data.name;
      document.getElementById("email").innerText = data.email;
      document.getElementById("amount").innerText = data.amount;
      document.getElementById("payMode").innerText = data.pay_mode;

      const modal = document.getElementById("donateReceiptModal");
      modal.classList.remove("hidden");
      modal.style.display = "flex";
    })
    .catch((err) => {
      console.error("Error loading receipt:", err);
      toastr.error(err.message || "Unable to load receipt.");
    });
}

//close donate popup
function closeDonatePopup() {
  const modal = document.querySelector(".donateReceiptPopup");
  modal.classList.add("hidden");
  modal.style.display = "none"; // This ensures it hides regardless of inline flex
}

//download donate pdf
function downloadDonatePDF() {
  const element = document.getElementById("donateReceiptContent");
  const opt = {
    margin: 0.5,
    filename: "donate-receipt.pdf",
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: { scale: 2 },
    jsPDF: { unit: "in", format: "a4", orientation: "portrait" },
  };

  html2pdf().set(opt).from(element).save();
}

function printDonationElement(element) {
  const printWindow = window.open("", "_blank", "width=900,height=700");
  if (!printWindow) {
    toastr.error("Allow pop-ups to print this donation document.");
    return;
  }

  const title = element.id === "donateReceiptContent"
    ? "Donation Receipt"
    : element.id === "platformReceiptContent"
      ? "Platform Bill"
      : "Donation History";

  try {
    printWindow.document.open();
    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${title}</title>
          <style>
            @page { margin: 12mm; }
            body { font: 14px Arial, sans-serif; color: #111; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 8px; border: 1px solid #bbb; text-align: left; }
            img { max-width: 100%; }
            @media print { thead { display: table-header-group; } tr { break-inside: avoid; } }
          </style>
        </head>
        <body>${element.innerHTML}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 250);
  } catch (error) {
    printWindow.close();
    console.error("Donation document printing failed:", error);
    toastr.error("Unable to print this donation document.");
  }
}

$(document).on("click", ".donation-document-print", function () {
  const targetId = $(this).data("print-target");
  const element = document.getElementById(targetId);
  if (!element) {
    toastr.error("Donation document is unavailable for printing.");
    return;
  }
  printDonationElement(element);
});

$(document).on("click", ".donation-history-print-btn", function () {
  const element = $(this).closest(".popup").find(".download-container").get(0);
  if (!element) {
    toastr.error("Donation history is unavailable for printing.");
    return;
  }
  printDonationElement(element);
});

let currentSharePdfFile = null;
let currentShareTitle = "";

function downloadPdfFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function openDocumentShareModal(file, title) {
  currentSharePdfFile = file;
  currentShareTitle = title;
  const $modal = $("#sharePopup");
  if ($modal.length) {
    $modal.css("z-index", "9999");
    $modal.removeClass("hidden").addClass("flex");
  }
}

$(document).on("click", ".donation-document-share, .view-donation-history-popup .share-btn", async function (e) {
  e.preventDefault();
  e.stopPropagation();

  const $btn = $(this);
  if ($btn.hasClass("sharing-active")) return;

  // Immediate visual feedback for instant responsiveness
  $btn.addClass("sharing-active pointer-events-none opacity-60");
  const originalText = $btn.text();
  $btn.text("hourglass_top");

  let cloneToRemove = null;

  try {
    const modal = $btn.closest(".popup");
    let element = modal.find(".download-container > div[id$='Content']").get(0);
    let isExportHistory = false;

    if (!element) {
      element = modal.find(".download-container").get(0);
      isExportHistory = true;
    }

    if (!element || typeof html2pdf !== "function") {
      toastr.error("Donation document sharing is unavailable.");
      return;
    }

    let filename = "donation-history.pdf";
    let title = "Donation History";
    if (element.id === "donateReceiptContent") {
      filename = "donation-receipt.pdf";
      title = "Donation Receipt";
    } else if (element.id === "platformReceiptContent") {
      filename = "platform-bill.pdf";
      title = "Platform Bill";
    }

    let targetElement = element;
    if (isExportHistory) {
      const clone = element.cloneNode(true);
      clone.style.position = "fixed";
      clone.style.left = "-10000px";
      clone.style.top = "0";
      clone.style.width = `${$(element).outerWidth()}px`;
      clone.style.height = "auto";
      clone.style.maxHeight = "none";
      clone.style.overflow = "visible";
      clone.style.visibility = "visible";
      clone.style.display = "block";
      clone.style.zIndex = "1";
      document.body.appendChild(clone);
      targetElement = clone;
      cloneToRemove = clone;
    }

    // High performance html2canvas & jsPDF configuration
    const options = {
      margin: isExportHistory ? 0.2 : 0.3,
      filename: filename,
      image: { type: "jpeg", quality: 0.95 },
      html2canvas: {
        scale: 1.5,
        useCORS: true,
        logging: false,
        scrollX: 0,
        scrollY: 0,
      },
      jsPDF: { unit: "in", format: isExportHistory ? "letter" : "a4", orientation: "portrait" },
    };

    const pdf = await html2pdf().set(options).from(targetElement).toPdf().get("pdf");
    const blob = pdf.output("blob");

    if (cloneToRemove) {
      cloneToRemove.remove();
      cloneToRemove = null;
    }

    if (!blob || blob.size === 0) {
      throw new Error("Generated PDF blob is empty.");
    }

    const file = new File([blob], filename, { type: "application/pdf" });

    // Try native Web Share API first
    let sharedNatively = false;
    if (typeof navigator !== "undefined" && navigator.share && navigator.canShare) {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: title,
            text: `${title} - MedOCR`,
          });
          sharedNatively = true;
          return;
        }
      } catch (shareErr) {
        if (shareErr.name === "AbortError") {
          return;
        }
        console.warn("Native file sharing unavailable or aborted, opening share modal:", shareErr);
      }
    }

    // If native sharing is not supported or failed, open share popup modal
    if (!sharedNatively) {
      openDocumentShareModal(file, title);
    }
  } catch (error) {
    if (cloneToRemove) {
      cloneToRemove.remove();
    }
    if (error.name !== "AbortError") {
      console.error("Donation document sharing failed:", error);
      toastr.error("Unable to prepare this document for sharing.");
    }
  } finally {
    $btn.removeClass("sharing-active pointer-events-none opacity-60");
    $btn.text(originalText);
  }
});

// Handle app clicks in share popup
$(document).on("click", "#sharePopup .share-pdf", function () {
  if (!currentSharePdfFile) {
    toastr.error("Document is not available for sharing.");
    return;
  }

  const app = $(this).data("app");
  const fileName = currentSharePdfFile.name;
  const docTitle = currentShareTitle || "Document";

  downloadPdfFile(currentSharePdfFile);

  const message = encodeURIComponent(
    `Here is my ${docTitle} (${fileName}) from MedOCR.`
  );
  let shareUrl = "";

  switch (app) {
    case "whatsapp":
      shareUrl = `https://api.whatsapp.com/send?text=${message}`;
      break;
    case "telegram":
      shareUrl = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${message}`;
      break;
    case "facebook":
      shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.origin)}&quote=${message}`;
      break;
    case "sms":
      shareUrl = `sms:?body=${message}`;
      break;
    case "gmail":
      shareUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=&su=${encodeURIComponent(docTitle)}&body=${message}`;
      break;
    default:
      break;
  }

  if (shareUrl) {
    window.open(shareUrl, "_blank", "noopener,noreferrer");
  }
  toastr.info(`Document downloaded. You can now attach it in ${app ? app.charAt(0).toUpperCase() + app.slice(1) : "the app"}.`);
  $("#sharePopup").addClass("hidden").removeClass("flex");
});

// Close share popup on close button or background click
$(document).on("click", "#sharePopup .close-share-popup, .close-share-popup", function () {
  $("#sharePopup").addClass("hidden").removeClass("flex");
});

$(document).on("click", "#sharePopup", function (e) {
  if (e.target === this) {
    $(this).addClass("hidden").removeClass("flex");
  }
});

////////////
// open platform popup
function openPlatformPopup(donationId) {
  fetch(`/donate/get-platform-bill/${encodeURIComponent(donationId)}/`)
    .then(async (response) => {
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to load platform bill.");
      }
      return data;
    })
    .then((data) => {
        const donationAmount = Number(
          String(data.amount || "").replace(/[^\d.-]/g, "")
        ) || 0;
        const platformFee = Number((donationAmount * 0.02).toFixed(2));
        const gst = Number(data.gst) || 0;
        const formatRupees = (amount) =>
          `₹${amount.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`;

      document.getElementById("receiptNoPlatform").textContent =
        data.receipt_no || "";
      document.getElementById("paymentDatePlatform").textContent =
        data.payment_date || "";
      document.getElementById("ngoNamePlatform").textContent =
        data.ngo_name || "";
      document.getElementById("addressPlatform").textContent =
        data.address || "";
      document.getElementById("namePlatform").textContent = data.name || "";
      document.getElementById("emailPlatform").textContent = data.email || "";
      document.getElementById("amountPlatform").textContent =
        formatRupees(platformFee);
      document.getElementById("subTotalPlatform").textContent =
        formatRupees(platformFee);
      document.getElementById("platformRate").textContent =
        formatRupees(platformFee);
      document.getElementById("gstPlatform").textContent = formatRupees(gst);
      document.getElementById("finalTotalPlatform").textContent =
        formatRupees(platformFee + gst);
      document.getElementById("actualAmountPlatform").textContent =
        data.amount || "";
      document.getElementById("signPlatform").textContent = data.ngo_name || "";

      const modal = document.getElementById("platformReceiptModal");
      if (!modal) {
        throw new Error("Platform bill popup is unavailable.");
      }

      modal.classList.remove("hidden");
      modal.style.display = "flex";
      modal.style.visibility = "visible";
    })
    .catch((err) => {
      console.error("Error loading platform bill:", err);
      toastr.error(err.message || "Unable to load platform bill.");
    });
}

// close platform popup
function closePlatformPopup() {
  const modal = document.querySelector(".platformReceiptPopup");
  modal.classList.add("hidden");
  modal.style.display = "none"; // ensures it hides regardless of inline flex
}

//download platform pdf
function downloadPlatformPDF() {
  const element = document.getElementById("platformReceiptContent");
  const opt = {
    margin: 0.5,
    filename: "platform-bill.pdf",
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: { scale: 2 },
    jsPDF: { unit: "in", format: "a4", orientation: "portrait" },
  };

  html2pdf().set(opt).from(element).save();
}

// CSRF helper
function getCookie(name) {
  let cookieValue = null;
  if (document.cookie && document.cookie !== "") {
    const cookies = document.cookie.split(";");
    for (let cookie of cookies) {
      cookie = cookie.trim();
      if (cookie.startsWith(name + "=")) {
        cookieValue = decodeURIComponent(cookie.slice(name.length + 1));
        break;
      }
    }
  }
  return cookieValue;
}

$(document).on("click", ".donate-bookmark-toggle", function () {
  console.log("Bookmark clicked!");
  var $icon = $(this);
  var textClass = $icon.data("text-class");
  var donationId = $icon.data("donation-id");
  var isSaved = $icon.data("saved") === true || $icon.data("saved") === "true";
  var action = isSaved ? "unsave" : "save";

  $.ajax({
    url: "/donate/toggle-saved/",
    type: "POST",
    data: {
      donation_id: donationId,
      action: action,
      csrfmiddlewaretoken: getCookie("csrftoken"),
    },
    success: function (response) {
      if (response.success) {
        $icon.data("saved", response.saved);
        if (response.saved) {
          $icon.addClass("material-filled text-" + response.text_class);
          // $icon.removeClass('text-living-coral');
        } else {
          $icon.removeClass("material-filled text-" + response.text_class);
          // If in Saved Donation table, remove the row
          if (
            $icon.closest(".saved-donation").length ||
            $icon.closest("table").closest(".saved-donation").length
          ) {
            $icon.closest("tr").remove();
          }
        }
        // Use toastr if available, otherwise show alert
        if (typeof toastr !== "undefined") {
          toastr.success(
            response.saved ? "Donation saved!" : "Donation unsaved!",
          );
          console.log("Applied class:", textClass);
        } else {
          alert(response.saved ? "Donation saved!" : "Donation unsaved!");
        }
      } else {
        if (typeof toastr !== "undefined") {
          toastr.error(response.error || "Could not update saved status.");
        } else {
          alert(response.error || "Could not update saved status.");
        }
      }
    },
    error: function (xhr, status, error) {
      console.error("AJAX Error:", xhr.responseText);
      if (typeof toastr !== "undefined") {
        toastr.error("Could not update saved status.");
      } else {
        alert("Could not update saved status.");
      }
    },
  });
});

function addOrganizationDemoCards(page = 1, filters = {}) {
  const cardContainer = document.querySelector(
    "#organizationSectionId .card-container",
  );
  if (!cardContainer) return;

  cardContainer.querySelectorAll("[data-demo-card]").forEach((card) => {
    card.remove();
  });

  const searchQuery =
    filters.query ??
    document.querySelector('input[name="organization_query"]')?.value ??
    "";
  const startDate =
    filters.startDate ?? $("#organizationSectionId").data("start-date") ?? "";
  const endDate =
    filters.endDate ?? $("#organizationSectionId").data("end-date") ?? "";
  const dateRange =
    filters.dateRange ?? $("#organizationSectionId").data("range-label") ?? "";
  if (
    page !== 1 ||
    String(searchQuery).trim() ||
    startDate ||
    endDate ||
    dateRange
  ) {
    return;
  }

  const realCardCount = cardContainer.querySelectorAll(
    ".donation-card:not([data-demo-card])",
  ).length;
  const demoCardCount = Math.min(2, Math.max(0, 6 - realCardCount));

  for (let index = 1; index <= demoCardCount; index += 1) {
    const card = document.createElement("div");
    card.className =
      "donation-card w-full bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.08)] border border-gray-100 overflow-hidden p-3";
    card.dataset.demoCard = "true";
    card.innerHTML = `
      <div class="donation-card-image relative w-full h-44 rounded-lg overflow-hidden">
        <img src="/static/images/children.jpg" alt="Demo campaign preview"
             class="absolute inset-0 w-full h-full object-cover" />
      </div>
      <div class="p-2 pt-3">
        <div class="top-section flex items-center justify-between gap-2">
          <div class="donate-button-wrapper min-w-0 flex-1">
            <div class="default-heading">
              <p class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-dodger-blue">Demo preview</p>
              <p class="font-semibold text-sm text-gray-900 leading-tight">Sample NGO ${index}</p>
              <p class="text-sm text-gray-700 leading-tight">Sample location</p>
              <p class="text-xs text-gray-500 mt-1 location-line">Preview only · Not an active campaign</p>
            </div>
            <div class="expanded-heading hidden">
              <div class="flex justify-between gap-4">
                <p class="font-semibold text-sm text-dodger-blue">Sample NGO ${index}</p>
                <p class="font-semibold text-sm text-gray-900 text-right">Sample location</p>
              </div>
              <div class="flex justify-between gap-4 mt-1 text-xs text-gray-500">
                <p>Demo preview</p>
                <p>Not an active campaign</p>
              </div>
            </div>
            <p class="expanded-para hidden text-sm leading-relaxed text-gray-600 mt-3" hidden>
              This demo card is only here to preview the six-card layout. It does not represent a real organization or fundraising campaign.
            </p>
          </div>
          <button type="button" class="read-more-btn shrink-0 self-center whitespace-nowrap text-xs font-medium text-dodger-blue underline" aria-expanded="false">Read More</button>
          <div class="donation-line md:block hidden border-l border-gray-200 mx-3 self-stretch"></div>
          <div class="donation-amount flex flex-col items-end ml-2 shrink-0">
            <p class="mb-1 text-[10px] text-gray-500">Suggested</p>
            <p class="text-lg font-bold text-dodger-blue">₹500</p>
            <div class="donate-btn-container mt-2">
              <button type="button" disabled class="bg-dodger-blue text-white text-xs font-medium px-4 py-2 rounded-md whitespace-nowrap opacity-60 cursor-not-allowed">Donate Now</button>
            </div>
          </div>
        </div>
        <div class="mt-2 flex justify-end">
          <div class="expanded-buttons hidden flex gap-2">
            <button type="button" disabled class="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md border border-dodger-blue px-4 py-2 text-sm font-medium text-dodger-blue opacity-50">Visit Website</button>
            <button type="button" disabled class="inline-flex w-28 cursor-not-allowed items-center justify-center rounded-md bg-dodger-blue px-5 py-2 text-sm font-medium text-white opacity-60">Pay</button>
          </div>
        </div>
      </div>
    `;
    cardContainer.appendChild(card);
  }
}

function loadOrganizations(page = 1, $container = $("#organizationSectionId")) {
  const query = $('input[name="organization_query"]').val() || "";
  const startDate = $container.data("start-date") || "";
  const endDate = $container.data("end-date") || "";
  const dateRange = $container.data("range-label") || "";

  $.ajax({
    url: "/donate/get-organization-posts/",
    type: "GET",
    data: {
      query: query,
      page: page,
      start_date: startDate,
      end_date: endDate,
      daterange: dateRange,
    },
    success: function (response) {
      $container.html(response.html);
      addOrganizationDemoCards(page, {
        query,
        startDate,
        endDate,
        dateRange,
      });
      renderOrganizationPagination(response.current_page, response.total_pages);
    },
    error: function (xhr, status, error) {
      console.error("Organizations request failed:", status, error, xhr.responseText);
      toastr.error("Failed to load organizations.");
    },
  });
}

$(function () {
  addOrganizationDemoCards();
});

function getPaginationThemeColor() {
  const type = (window.USER_TYPE || "").toLowerCase();

  if (["doctor", "lab", "hospital"].includes(type)) return "dodger-blue";
  if (type === "pharmacy") return "dodger-blue";
  if (type === "advertiser") return "living-coral";
  if (type === "client") return "dark-blue";
  if (type === "ngo") return "violet-sky";
  if (type === "user") return "light-sea-green";

  return "dodger-blue"; // default fallback
}

function renderOrganizationPagination(current, total) {
  let html = "";
  const activeColor = getPaginationThemeColor(); // e.g. dodger-blue, living-coral

  html += `
    <button
      onclick="changePage(${current - 1})"
      class="bg-white px-3 py-1 rounded text-light-gray1 text-sm"
      ${current === 1 ? "disabled" : ""}
    >
      Previous
    </button>
  `;

  function pageBtn(i) {
    const btnClass =
      i === current ? `bg-${activeColor} text-white` : "bg-pagination";

    return `
      <button
        onclick="changePage(${i})"
        class="px-3 py-1.5 rounded-lg text-sm ${btnClass}"
      >
        ${i}
      </button>
    `;
  }

  if (total <= 5) {
    for (let i = 1; i <= total; i++) {
      html += pageBtn(i);
    }
  } else {
    html += pageBtn(1);

    if (current <= 3) {
      for (let i = 2; i <= 4; i++) html += pageBtn(i);
      html += `<span class="px-2">...</span>`;
      html += pageBtn(total);
    } else if (current > 3 && current < total - 2) {
      html += `<span class="px-2">...</span>`;
      for (let i = current - 1; i <= current + 1; i++) html += pageBtn(i);
      html += `<span class="px-2">...</span>`;
      html += pageBtn(total);
    } else {
      html += `<span class="px-2">...</span>`;
      for (let i = total - 3; i <= total; i++) html += pageBtn(i);
    }
  }

  html += `
    <button
      onclick="changePage(${current + 1})"
      class="bg-white px-3 py-1 rounded text-light-gray1 text-sm"
      ${current === total ? "disabled" : ""}
    >
      Next
    </button>
  `;

  // Scope to the organization pagination container. A global $("#pagination-container")
  // is ambiguous on the seller settings page: the Rewards points table and the
  // Donation History table reuse the same id, so an unscoped write injected the
  // organization pager (whose changePage() re-renders the donation banners)
  // into another panel entirely.
  $("#organization-pagination-container").html(html);
}

// Initial load
$(document).on("click", '.donation-tab-btn[data-tab="organization"]', function () {
  const $tabDiv = $("#organizationSectionId");
  loadOrganizations(1, $tabDiv);
});

// Search input
$(document).on("input", 'input[name="organization_query"]', function () {
  const $tabDiv = $("#organizationSectionId");
  loadOrganizations(1, $tabDiv);
});
// ----------------------------
// Pagination buttons
// ----------------------------
$(document).on("click", ".pagination-btn", function () {
  const page = $(this).data("page");
  const $container = $(this).closest(".postDiv");
  loadOrganizations(page, $container);
});

// ----------------------------
// Date range filter buttons
// ----------------------------
// $(document).on("click", ".organization-daterange", function () {
//   $(".organization-daterange").removeClass("font-bold");
//   $(this).addClass("font-bold");

//   const rangeLabel = $(this).data("range");
//   const $tabDiv = $("#organizationSectionId");

//   const { start, end } = calculateDateRange(rangeLabel);

//   // ✅ Store range on container
//   $tabDiv.data("start-date", start);
//   $tabDiv.data("end-date", end);
//   $tabDiv.data("range-label", rangeLabel);

//   // ✅ Pass the same container back (not hardcoded)
//   loadOrganizations(1, $tabDiv);

//   console.log("Loading organizations with range:", rangeLabel, start, end);
// });

 // ----------------------------
 // Organization Date Range Filter
 // ----------------------------

 // Organization Date Range Filter

let organizationCustomStartDate = "";
let organizationDateRangeToast = null;
let organizationDateRangeUsesToastr = false;

function clearOrganizationDateRangeToast() {
  if (!organizationDateRangeToast) {
    return;
  }

  if (organizationDateRangeUsesToastr && window.toastr) {
    window.toastr.clear(organizationDateRangeToast);
  } else if (typeof organizationDateRangeToast.stop === "function") {
    organizationDateRangeToast.stop(true, true).remove();
  }

  organizationDateRangeToast = null;
}

function notifyOrganizationDateRangeIncomplete() {
  clearOrganizationDateRangeToast();
  const message = "Please select an end date.";

  if (window.toastr) {
    organizationDateRangeToast = window.toastr.info(message);
    organizationDateRangeUsesToastr = true;
  } else if (window.showToaster) {
    organizationDateRangeToast = window.showToaster("info", message);
    organizationDateRangeUsesToastr = false;
  }
}

$(document).on("click", ".organization-daterange", function (e) {
  e.preventDefault();
  e.stopPropagation();

  const rangeLabel = String($(this).data("range") || "")
    .trim()
    .toLowerCase();

  const $tabDiv = $("#organizationSectionId");
  const $dropdown = $(this).closest(".dropdown");
  $dropdown.find(".donation-filter-menu").addClass("hidden").hide();
  $dropdown.find(".donation-filter-toggle").attr("aria-expanded", "false");

  if (rangeLabel === "custom") {
    const $calendar = $dropdown.find(".datepicker-container").first();
    const $inline = $calendar.find(".datepicker-inline").first();
    const $status = $calendar.find(".organization-date-status");

    if (!$calendar.length || !$inline.length || !$.fn.datepicker) {
      console.error("Organization calendar not found.");
      return;
    }

    $dropdown.find(".filterDropdown").first().hide();
    $(".datepicker-container").not($calendar).hide();
    $calendar.removeClass("hidden").show();

    organizationCustomStartDate = "";
    clearOrganizationDateRangeToast();
    $status.text("Select start date");

    // Destroy the old datepicker and initialize it again
    if ($inline.hasClass("hasDatepicker")) {
      $inline.datepicker("destroy");
    }

    $inline.empty().removeClass("hasDatepicker");

    $inline.datepicker({
      dateFormat: "yy-mm-dd",
      changeMonth: true,
      changeYear: true,
      yearRange: "2000:2035",
      firstDay: 0,
      dayNamesMin: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
      monthNamesShort: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      beforeShowDay: function (date) {
        const dateText = $.datepicker.formatDate("yy-mm-dd", date);
        const classes = [];
        if (organizationCustomStartDate && dateText === organizationCustomStartDate) {
          classes.push("hospital-date-range-start");
        }
        return [true, classes.join(" "), ""];
      },

      onSelect: function (dateText) {
        console.log("Organization date selected:", dateText);

        // First click: Start date
        if (!organizationCustomStartDate) {
          organizationCustomStartDate = dateText;
          notifyOrganizationDateRangeIncomplete();

          $inline.datepicker("option", "minDate", dateText);
          $status.text(`Start: ${dateText} - Select end date`);
          $inline.datepicker("refresh");

          console.log("Start date:", organizationCustomStartDate);
          console.log("Now select the end date.");
          return;
        }

        // Second click: End date
        clearOrganizationDateRangeToast();
        let startDate = organizationCustomStartDate;
        let endDate = dateText;

        if (startDate > endDate) {
          [startDate, endDate] = [endDate, startDate];
        }

        $tabDiv.data("start-date", startDate);
        $tabDiv.data("end-date", endDate);
        $tabDiv.data("range-label", "custom");
        $status.text(`Range applied: ${startDate} through ${endDate}.`);
        $("#organizationCustomRangeLabel").text(`${startDate} to ${endDate}`);

        console.log("Final organization date range:", {
          start_date: startDate,
          end_date: endDate
        });

        organizationCustomStartDate = "";

        $inline.datepicker("option", "minDate", null);
        $calendar.addClass("hidden").hide();
        $inline.datepicker("refresh");
        $(".organization-daterange").removeClass("font-bold");
        $(".organization-daterange[data-range='custom']").addClass("font-bold");

        loadOrganizations(1, $tabDiv);
      }
    });

    return;
  }

  const { start, end } = calculateDateRange(rangeLabel);

  $tabDiv.data("start-date", start);
  $tabDiv.data("end-date", end);
  $tabDiv.data("range-label", rangeLabel);

  $(".organization-daterange").removeClass("font-bold");
  $(this).addClass("font-bold");

  $("#organizationCustomRangeLabel").text("Custom date");
  loadOrganizations(1, $tabDiv);
  });

$(document).on("click", ".organization-datepicker-back", function (e) {
  e.preventDefault();
  e.stopPropagation();

  const $calendar = $(this).closest(".datepicker-container");
  const $inline = $calendar.find(".datepicker-inline").first();
  if ($inline.hasClass("hasDatepicker")) {
    $inline.datepicker("option", "minDate", null);
  }
  organizationCustomStartDate = "";
  clearOrganizationDateRangeToast();
  $calendar.addClass("hidden").hide();
  $calendar.closest(".dropdown").find(".filterDropdown").first().removeClass("hidden").show();
});




function changePage(page) {
  const $container = $("#organizationSectionId"); // scope to your section
  loadOrganizations(page, $container);
}



(() => {
  const el = id => document.getElementById(id);
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function words(n) {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '');
    for (const [size, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']]) {
      if (n >= size) return (words(Math.floor(n / size)) + ' ' + name + ' ' + words(n % size)).trim();
    }
  }

  function refresh() {
    const dateEl = el('paymentDatePlatform');
    const totalEl = el('finalTotalPlatform');
    if (!dateEl || !totalEl) return;

    const year = dateEl.textContent.match(/\d{4}/);
    const yearEl = el('receiptYearPlatform');
    if (yearEl) yearEl.textContent = year ? year[0] : '';

    const total = totalEl.textContent.replace(/[^\d.]/g, '');
    const paise = Math.round(Number(total) * 100);
    const p = paise % 100;
    const wordsEl = el('amountWordsPlatform');
    if (wordsEl) {
      wordsEl.textContent = total
        ? `INR ${words(Math.floor(paise / 100)) || 'Zero'} Rupees${p ? ` and ${words(p)} Paise` : ''} Only`
        : '';
    }
  }

  const watch = new MutationObserver(refresh);
  ['paymentDatePlatform', 'finalTotalPlatform'].forEach(id => {
    const target = el(id);
    if (target) watch.observe(target, {childList: true, characterData: true, subtree: true});
  });
  refresh();
})();
// ----------------------------
// Helper: calculate start & end dates
// ----------------------------
function calculateDateRange(rangeLabel) {
  const today = new Date();
  let start = "";
  let end = today.toISOString().split("T")[0]; // yyyy-mm-dd

  if (rangeLabel === "1 week") {
    const past = new Date();
    past.setDate(today.getDate() - 7);
    start = past.toISOString().split("T")[0];
  } else if (rangeLabel === "1 month") {
    const past = new Date();
    past.setMonth(today.getMonth() - 1);
    start = past.toISOString().split("T")[0];
  } else if (rangeLabel === "1 year") {
    const past = new Date();
    past.setFullYear(today.getFullYear() - 1);
    start = past.toISOString().split("T")[0];
  } else if (rangeLabel === "custom") {
    start = $("#customStartDate").val();
    end = $("#customEndDate").val();
  }

  return { start, end };
}

// Expanded view
function loadExpandedView(postId) {
  fetch(`/expanded/${postId}/`)
    .then((response) => response.text())
    .then((html) => {
      document.getElementById("expandedViewContent").innerHTML = html;
      document.getElementById("expandedViewModal").classList.remove("hidden");
    });
}

function closeExpandedView() {
  document.getElementById("expandedViewModal").classList.add("hidden");
  document.getElementById("expandedViewContent").innerHTML = "";
}
