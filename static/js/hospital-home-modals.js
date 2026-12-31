document.addEventListener("DOMContentLoaded", () => {
  const detailsModal = document.getElementById("hospital-request-details");
  const prescriptionModal = document.getElementById("hospital-prescription-preview");
  const bidModal = document.getElementById("hospital-submit-bid");
  const bidForm = document.getElementById("hospital-bid-form");
  if (!detailsModal || !prescriptionModal || !bidModal || !bidForm) return;

  let activeAppointment = null;
  const modalList = [detailsModal, prescriptionModal, bidModal];
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || "";
  let bidFormAppointmentId = null;

  function showNotice(message, isError = false) {
    if (window.toastr) {
      (isError ? window.toastr.error : window.toastr.success)(message);
    } else if (isError) {
      console.error(message);
    }
  }

  function openModal(modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeModal(modal) {
    modal.classList.remove("flex");
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
  }

  function closeAll() {
    modalList.forEach(closeModal);
  }

  function setText(selector, value, root = detailsModal) {
    const element = root.querySelector(selector);
    if (element) element.textContent = value || "—";
  }

  async function readResponse(response) {
    const body = await response.json();
    if (!response.ok || body.success === false) {
      throw new Error(body.message || `Request failed (${response.status}).`);
    }
    return body;
  }

  async function postForm(url, payload) {
    const body = new URLSearchParams(payload);
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-CSRFToken": csrfToken,
      },
      body,
    });
    return readResponse(response);
  }

  async function postJson(url, payload) {
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrfToken,
      },
      body: JSON.stringify(payload),
    });
    return readResponse(response);
  }

  function getIsoDate(dateText) {
    const datePart = String(dateText || "").split(",")[0].trim();
    const parts = datePart.split("/");
    if (parts.length === 3 && parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  }

  function updateDetails(appointment, row) {
    const patientName = appointment.patient_name || "Patient";
    const status = String(row?.dataset.status || appointment.status || "new").toLowerCase();
    const statusLabels = {
      new: "New",
      submitted: "Bid Submitted",
      bid_submitted: "Bid Submitted",
      draft: "Draft",
    };
    const dateLabel = appointment.appointment_date || "—";
    const preferredDates = appointment.preferred_date_to
      ? `${dateLabel} – ${appointment.preferred_date_to}`
      : dateLabel;
    const createdAt = new Date(appointment.created_at);
    const createdLabel = Number.isNaN(createdAt.getTime())
      ? "Creation time unavailable"
      : createdAt.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
    const requestId = `REQ-HS${appointment.id}`;

    setText("[data-hospital-request-id]", requestId);
    setText("[data-hospital-request-status]", statusLabels[status] || "New");
    setText(
      "[data-hospital-request-priority]",
      String(appointment.priority || "").toLowerCase() === "emergency" ? "Priority" : "Regular",
    );
    setText("[data-hospital-request-customer]", patientName);
    setText(
      "[data-hospital-request-initials]",
      patientName.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
    );
    setText(
      "[data-hospital-request-contact]",
      [appointment.age ? `${appointment.age} yrs` : "", appointment.gender, appointment.phone]
        .filter(Boolean)
        .join(" · "),
    );
    setText("[data-hospital-request-service]", appointment.service_type);
    setText("[data-hospital-request-category]", appointment.medical_requirement);
    setText("[data-hospital-request-dates]", preferredDates);
    setText("[data-hospital-request-room]", appointment.bed_room);
    setText("[data-hospital-request-mode]", appointment.visit_type);
    setText("[data-hospital-request-address]", appointment.address);
    setText(
      "[data-hospital-request-budget]",
      appointment.budget !== "" && appointment.budget != null ? `₹${appointment.budget}` : "—",
    );
    setText("[data-hospital-request-requirement]", appointment.details || "No additional requirements were provided.");
    setText("[data-hospital-request-created]", createdLabel);
    setText("[data-hospital-prescription-date]", `Uploaded ${createdLabel}`);
    setText("[data-hospital-prescription-preview-date]", `Uploaded ${createdLabel}`, prescriptionModal);
    detailsModal.querySelector("[data-hospital-submit-bid]").dataset.appointmentId = appointment.id;
  }

  async function setBidAppointment(appointment) {
    activeAppointment = appointment;
    bidFormAppointmentId = appointment.id;
    const requestId = `REQ-HS${appointment.id}`;
    const summaryDate = appointment.appointment_date || "Date not set";
    const budget = appointment.budget !== "" && appointment.budget != null
      ? `Customer budget ₹${appointment.budget}`
      : "Customer budget unavailable";
    setText("[data-hospital-bid-request-id]", requestId, bidModal);
    setText(
      "[data-hospital-bid-summary]",
      `${appointment.service_type || appointment.medical_requirement || "Service request"} · ${summaryDate}`,
      bidModal,
    );
    setText("[data-hospital-bid-budget]", budget, bidModal);
    setText(
      "[data-hospital-bid-time-left]",
      `Time remaining: ${appointment.time_left || "—"}`,
      bidModal,
    );
    bidForm.elements.appointment_id.value = appointment.id;
    bidForm.elements.available_date.value = getIsoDate(summaryDate);
    bidForm.elements.available_time.value = "9:00 AM";
    bidForm.elements.department.value = "Outpatient Block";
    bidForm.elements.remarks.value = "";
    document.querySelector("[data-hospital-bid-error]").classList.add("hidden");
    const price = document.getElementById("hospital-bid-price");
    const priceStatus = document.querySelector("[data-hospital-bid-price-status]");
    price.value = "";
    price.placeholder = "Calculating...";
    priceStatus.textContent = "Checking the active rate card...";

    openModal(bidModal);
    try {
      const result = await postForm(bidForm.dataset.placeBidUrl, {
        appointment_id: appointment.id,
        preview: "true",
      });
      if (activeAppointment?.id !== appointment.id) return;
      const amount = Number(result.quote?.total_bid_amount);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new Error("The server returned an invalid bid estimate.");
      }
      price.value = amount.toFixed(2);
      priceStatus.textContent = result.quote.pricing_source === "rate_card"
        ? "Calculated from your active rate cards."
        : "Using the customer budget because no matching service rate card is configured.";
    } catch (error) {
      if (activeAppointment?.id !== appointment.id) return;
      price.placeholder = "Preview unavailable";
      priceStatus.textContent = `Price preview unavailable: ${error.message}`;
    }
  }

  async function loadAppointment(id, action, row) {
    try {
      const response = await fetch(`/appointment/appointment-details/${encodeURIComponent(id)}/`, {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const result = await readResponse(response);
      activeAppointment = result.appointment;
      activeAppointment.time_left = row?.dataset.timeLeft || "—";
      updateDetails(activeAppointment, row);
      if (action === "submit") {
        await setBidAppointment(activeAppointment);
      } else {
        openModal(detailsModal);
      }
    } catch (error) {
      showNotice(error.message || "Unable to load request details.", true);
      console.error("Hospital request details failed:", error);
    }
  }

  async function saveDraft(appointment = activeAppointment) {
    if (!appointment) {
      showNotice("Choose a request before saving a draft.", true);
      return;
    }
    try {
      const result = await postJson(bidForm.dataset.offersApiUrl, {
        action: "save_draft",
        appointment_id: appointment.id,
        bid_amount: bidFormAppointmentId === appointment.id
          ? document.getElementById("hospital-bid-price").value || ""
          : "",
        available_date: bidFormAppointmentId === appointment.id
          ? bidForm.elements.available_date.value || ""
          : "",
        available_time: bidFormAppointmentId === appointment.id
          ? bidForm.elements.available_time.value || ""
          : "",
        department: bidFormAppointmentId === appointment.id
          ? bidForm.elements.department.value || ""
          : "",
        remarks: bidFormAppointmentId === appointment.id
          ? bidForm.elements.remarks.value || ""
          : "",
      });
      closeAll();
      showNotice(result.message || "Draft saved successfully.");
      window.location.reload();
    } catch (error) {
      showNotice(error.message || "Unable to save the draft.", true);
      console.error("Hospital bid draft failed:", error);
    }
  }

  document.addEventListener("click", (event) => {
    const actionButton = event.target.closest(".hospital-request-action");
    if (actionButton && !actionButton.disabled) {
      const row = actionButton.closest(".request-row");
      loadAppointment(actionButton.dataset.id, actionButton.dataset.action, row);
      return;
    }

    if (event.target.closest("[data-hospital-close]")) {
      closeAll();
      return;
    }
    if (event.target.closest("[data-hospital-open-prescription]")) {
      openModal(prescriptionModal);
      return;
    }
    if (event.target.closest("[data-hospital-submit-bid]")) {
      if (activeAppointment) setBidAppointment(activeAppointment);
      return;
    }
    if (event.target.closest("[data-hospital-save-draft], [data-hospital-bid-draft]")) {
      saveDraft();
      return;
    }
    if (modalList.includes(event.target)) closeModal(event.target);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAll();
  });

  bidForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!activeAppointment) {
      showNotice("Choose a request before submitting a bid.", true);
      return;
    }
    const submitButton = bidForm.querySelector('[type="submit"]');
    const errorText = bidForm.querySelector("[data-hospital-bid-error]");
    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";
    errorText.classList.add("hidden");
    try {
      const result = await postForm(bidForm.dataset.placeBidUrl, {
        appointment_id: activeAppointment.id,
      });
      if (!result.bid?.bid_id) throw new Error(result.message || "The bid could not be submitted.");
      await postJson(bidForm.dataset.offersApiUrl, {
        action: "save_bid_metadata",
        bid_id: result.bid.bid_id,
        available_date: bidForm.elements.available_date.value || "",
        available_time: bidForm.elements.available_time.value || "",
        department: bidForm.elements.department.value || "",
        remarks: bidForm.elements.remarks.value || "",
      });
      closeAll();
      showNotice(`${result.message} Bid ID: ${result.bid.bid_id}.`);
      window.location.reload();
    } catch (error) {
      errorText.textContent = error.message || "Unable to submit the bid.";
      errorText.classList.remove("hidden");
      console.error("Hospital bid submission failed:", error);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Submit Bid";
    }
  });
});
