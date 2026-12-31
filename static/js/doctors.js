$(function () {
  const BASE = "/staff/hospital/doctors/";
  const FALLBACK = "/static/images/avatar.svg";
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const SESSIONS = ["Morning", "Afternoon", "Evening"];
  const PER_PAGE = 8;
  const SHOW_RATING = false; // true = show the ★ badge used on some Figma screens

  let doctors = [], page = 1, selected = null, editingId = null, pendingDeleteId = null;
  let department = "", range = { start: "", end: "" }, rangeStart = null;
  let slots = {}, openDay = null;

  const esc = (v) => $("<div>").text(v == null ? "" : v).html().replace(/"/g, "&quot;");
  const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const fee = (v) => (v === null || v === undefined || v === "" ? "₹—" : `₹${v}`);
  const csrf = () => decodeURIComponent(
    (document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/) || [])[1] ||
    $("meta[name='csrf-token']").attr("content") || ""
  );
  const fail = (xhr) => toastr.error(
    xhr.responseJSON?.error || xhr.responseJSON?.message ||
    (xhr.status ? `Request failed (${xhr.status})` : "Something went wrong")
  );
  const post = (url, data, extra = {}) =>
    $.ajax({ url, method: "POST", headers: { "X-CSRFToken": csrf() }, data, ...extra }).fail(fail);

  // Times: 24h "13:00" <-> "1:00 PM"
  const to12 = (t) => {
    const [h, m] = t.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
  };
  const to24 = (v) => {
    const m = String(v || "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!m) return "09:00";
    let h = +m[1];
    if (m[3]) h = (h % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0);
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  };
  const short = (t) => to12(to24(t)).replace(":00", "");
  const HOURS = Array.from({ length: 19 }, (_, i) => `${String(i + 5).padStart(2, "0")}:00`);

  // ---------- List ----------
  function load() {
    $.getJSON(BASE + "list/", { start_date: range.start, end_date: range.end })
      .done((res) => {
        if (!res.success) return toastr.error(res.error || "Failed to load doctors");
        doctors = res.doctors || [];
        renderDepartmentOptions();
        render();
      })
      .fail(fail);
  }

  function renderDepartmentOptions() {
    const values = [...new Set(doctors.map((doctor) => String(doctor.specialty || "").trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    $("#departmentMenu").html(values.map((name) =>
      `<div data-dept="${esc(name.toLowerCase())}"><span class="material-symbols-outlined tick">check</span>${esc(name)}</div>`
    ).join("") || '<div class="muted">No specialties yet</div>');
  }

  function matchesDepartment(d) {
    const s = (d.specialty || "").toLowerCase();
    if (!department) return true;
    return s.includes(department);
  }

  function render() {
    const q = $("#search").val().trim().toLowerCase();
    const list = doctors.filter((d) => matchesDepartment(d) && `${d.name} ${d.specialty || ""}`.toLowerCase().includes(q));
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    page = Math.min(page, pages);

    $("#doctorGrid").html(list.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((d) => `
      <div class="dr-card" data-id="${esc(d.id)}">
        ${SHOW_RATING && d.rating ? `<span class="dr-rating">★ ${esc(d.rating)}</span>` : ""}
        <div class="dr-actions">
          <button type="button" class="card-edit muted" aria-label="Edit"><span class="material-symbols-outlined">edit_square</span></button>
          <button type="button" class="card-delete red" aria-label="Delete"><span class="material-symbols-outlined">delete</span></button>
        </div>
        <img src="${esc(d.image || FALLBACK)}" alt="${esc(d.name)}">
        <b style="font-weight:600">${esc(d.name)}</b>
        <span class="muted">${esc(d.phone || "No phone number")}</span>
        <span class="blue" style="font-weight:600;margin-top:16px">${esc(d.specialty)}</span>
      </div>`).join("") || '<div class="dr-empty-state"><span class="material-symbols-outlined" aria-hidden="true">person_search</span><p>No doctors found.</p></div>');

    const btn = (label, p, active, off) =>
      `<button type="button" data-page="${p}" ${off ? "disabled" : ""} style="min-width:32px;height:32px;border-radius:8px;font-size:12px;${active ? "background:#007BFF;color:#fff" : off ? "opacity:.4" : ""}">${label}</button>`;
    $("#pagination").html(pages < 2 ? "" :
      btn("Previous", page - 1, false, page === 1) +
      Array.from({ length: pages }, (_, i) => btn(i + 1, i + 1, page === i + 1)).join("") +
      btn("Next", page + 1, false, page === pages));
  }

  $("#search").on("input", () => { page = 1; render(); });
  $("#pagination").on("click", "button", function () { page = +$(this).data("page"); render(); });

  // ---------- Filters ----------
  const closeMenus = () => $("#filterMenu, .dr-sub, #calendar").addClass("hidden");
  const tick = ($item) => { $item.addClass("on").siblings().removeClass("on"); };

  $("#filterToggle").on("click", () => {
    const open = $("#filterMenu").hasClass("hidden");
    closeMenus();
    $("#filterMenu").toggleClass("hidden", !open);
  });
  $("#filterMenu > div").on("click", function () {
    $(this).addClass("open").siblings().removeClass("open");
    $(".dr-sub, #calendar").addClass("hidden");
    $($(this).data("sub")).removeClass("hidden");
  });

  $("#availableMenu > div").on("click", function () {
    const value = String($(this).data("range"));
    if ($(this).hasClass("on")) { // click again to clear
      $(this).removeClass("on");
      range = { start: "", end: "" };
      closeMenus();
      return load();
    }
    tick($(this));
    if (value === "custom") {
      rangeStart = null;
      $("#calendar").datepicker("option", "minDate", null).removeClass("hidden");
      return toastr.info("Select the start date, then the end date");
    }
    const start = new Date();
    start.setDate(start.getDate() - Math.max(0, Number(value) - 1));
    range = { start: iso(start), end: iso(new Date()) };
    closeMenus();
    load();
  });

  $("#calendar").datepicker({
    dateFormat: "yy-mm-dd",
    onSelect(date) {
      if (!rangeStart) {
        rangeStart = date;
        $(this).datepicker("option", "minDate", date);
        return;
      }
      range = { start: rangeStart, end: date };
      rangeStart = null;
      closeMenus();
      load();
    },
  });

  $("#departmentMenu").on("click", "> div[data-dept]", function () {
    const on = !$(this).hasClass("on");
    tick($(this));
    if (!on) $(this).removeClass("on");
    department = on ? $(this).data("dept") : "";
    page = 1;
    closeMenus();
    render();
  });

  // Keep calendar clicks (it redraws itself) from closing the menu
  $("#filter").on("click", (e) => e.stopPropagation());
  $(document).on("click", closeMenus);

  // ---------- Availability ----------
  function renderDays() {
    const options = (list, value, label) =>
      list.map((v) => `<option value="${v}" ${v === value ? "selected" : ""}>${label(v)}</option>`).join("");
    $("#days").html(DAYS.map((day) => {
      const list = slots[day] || [];
      const editor = openDay !== day ? "" : list.map((s, i) => `
        <div class="dr-slot" data-i="${i}">
          <select data-key="session">${options(SESSIONS, s.session, (v) => v)}</select>
          <select data-key="start">${options([...new Set([...HOURS, s.start])].sort(), s.start, to12)}</select>
          <select data-key="end">${options([...new Set([...HOURS, s.end])].sort(), s.end, to12)}</select>
          <button type="button" class="remove-slot red">✕</button>
        </div>`).join("") + (list.length < 3 ? '<button type="button" class="add-slot"><b>+ Add slot</b></button>' : "");
      return `<div data-day="${day}">
        <div class="dr-day-top">
          <input type="checkbox" class="day-check" aria-label="${day}" ${list.length ? "checked" : ""}>${day}
          <span class="dr-pill ${list.length ? "yes" : ""}">${list.length ? "Available" : "Not Available"}</span>
        </div>
        ${list.length ? `<div class="dr-times">
          <button type="button" class="toggle-time" aria-label="Edit time">⏱</button>
          ${list.map((s) => `<span>${short(s.start)} to ${short(s.end)}</span>`).join("")}${editor}
        </div>` : ""}
      </div>`;
    }).join(""));
  }

  const dayOf = (el) => $(el).closest("[data-day]").data("day");
  $("#days")
    .on("change", ".day-check", function () {
      const day = dayOf(this);
      slots[day] = this.checked ? [{ session: "Morning", start: "09:00", end: "13:00" }] : [];
      openDay = this.checked ? day : (openDay === day ? null : openDay);
      renderDays();
    })
    .on("click", ".toggle-time", function () {
      openDay = openDay === dayOf(this) ? null : dayOf(this);
      renderDays();
    })
    .on("click", ".add-slot", function () {
      const list = slots[dayOf(this)];
      const session = SESSIONS.find((s) => !list.some((x) => x.session === s)) || "Evening";
      list.push({ session, start: "14:00", end: "20:00" });
      renderDays();
    })
    .on("click", ".remove-slot", function () {
      slots[dayOf(this)].splice($(this).parent().data("i"), 1);
      renderDays();
    })
    .on("change", ".dr-slot select", function () {
      slots[dayOf(this)][$(this).parent().data("i")][$(this).data("key")] = this.value;
      renderDays();
    });

  // ---------- Add / Edit ----------
  function setSelect(id, value) {
    const $s = $(id);
    if ($s.is("select")) {
      if (value && !$s.find("option").filter((_, o) => o.value === value).length) $s.append(new Option(value, value));
      $s.val(value || "");
    } else {
      $s.val(value || "");
    }
  }

  function openForm(d) {
    editingId = d ? d.id : null;
    d = d || {};
    $("#formTitle").text(editingId ? "Edit Doctor" : "Register a Doctor");
    $("#save").text(editingId ? "Save changes" : "Register");
    $("#f-name").val((d.name || "").replace(/^Dr[.,]?\s*/i, ""));
    $("#f-phone").val(String(d.phone_number || d.phone || "").replace(/\D/g, "").slice(-10));
    $("#f-age").val(d.age || "");
    setSelect("#f-gender", d.gender);
    setSelect("#f-specialty", d.specialty);
    setSelect("#f-education", d.education);
    $("#f-experience").text(d.experience || 0);
    $("#f-home").val(d.home_visit_fee ?? "");
    $("#f-hospital").val(d.hospital_visit_fee ?? "");
    $("#photo").val("");
    $("#photoBox").attr("src", d.image || FALLBACK);
    slots = {};
    openDay = null;
    (d.availability || []).forEach((a) => {
      const list = (slots[a.day] = slots[a.day] || []);
      list.push({ session: a.session || SESSIONS[list.length] || "Evening", start: to24(a.start_time), end: to24(a.end_time) });
    });
    renderDays();
    $("#infoPopup").addClass("hidden");
    $("#formPopup").removeClass("hidden");
  }

  $("#addDoctor").on("click", () => openForm());
  $("[data-step]").on("click", function () {
    const next = +$("#f-experience").text() + +$(this).data("step");
    $("#f-experience").text(Math.min(70, Math.max(0, next)));
  });
  $("#f-name").on("input", function () { this.value = this.value.replace(/[^A-Za-z\s.]/g, ""); });
  $("#f-phone, #f-age").on("input", function () { this.value = this.value.replace(/\D/g, ""); });
  $(".fee").on("input", function () {
    this.value = (this.value.replace(/[^0-9.]/g, "").match(/^\d{0,6}(\.\d{0,2})?/) || [""])[0];
  });
  $("#photo").on("change", function () {
    const file = this.files[0];
    if (!file) return;
    if (!/^image\/(jpeg|png)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
      this.value = "";
      return toastr.error("Upload a JPG or PNG up to 2MB");
    }
    $("#photoBox").attr("src", URL.createObjectURL(file));
  });

  $("#save").on("click", function () {
    const val = (id) => $(id).val().trim();
    const age = +val("#f-age");
    const error =
      (val("#f-name").length < 2 && "Enter the doctor's name") ||
      (!val("#f-gender") && "Select gender") ||
      (!/^\d{10}$/.test(val("#f-phone")) && "Phone number must be 10 digits") ||
      ((age < 18 || age > 100) && "Age must be between 18 and 100") ||
      (!val("#f-specialty") && "Select specialty") ||
      (!val("#f-education") && "Select education") ||
      (Object.values(slots).flat().some((s) => s.start >= s.end) && "End time must be after start time");
    if (error) return toastr.error(error);

    const availability = DAYS.flatMap((day) => (slots[day] || []).map((s) => ({
      day, session: s.session, start_time: to12(s.start), end_time: to12(s.end),
    })));
    const data = new FormData();
    Object.entries({
      name: val("#f-name"), phone: val("#f-phone"), gender: val("#f-gender"), age,
      specialty: val("#f-specialty"), education: val("#f-education"),
      experience: $("#f-experience").text(),
      home_visit_fee: val("#f-home"), hospital_visit_fee: val("#f-hospital"),
      availability: JSON.stringify(availability),
    }).forEach(([k, v]) => data.append(k, v));
    if (editingId) data.append("doctor_id", editingId);
    if ($("#photo")[0].files[0]) data.append("photo", $("#photo")[0].files[0]);

    const $btn = $(this).prop("disabled", true);
    post(BASE + "save/", data, { processData: false, contentType: false })
      .done((res) => {
        if (!res.success) return toastr.error(res.error || "Failed to save doctor");
        toastr.success(editingId ? "Doctor updated" : "Doctor registered");
        $("#formPopup").addClass("hidden");
        load();
      })
      .always(() => $btn.prop("disabled", false));
  });

  // ---------- Details, attendance, history ----------
  const fetchDoctor = (id, done) =>
    $.getJSON(`${BASE}${id}/`)
      .done((res) => (res.success ? done(res.doctor) : toastr.error(res.message || "Doctor not found")))
      .fail(fail);

  const setStatus = (status) =>
    $("#attendance").val(status).toggleClass("absent", status === "Absent");
  const todayStatus = () =>
    (selected.attendance || []).find((a) => a.date === iso(new Date()))?.status || "";

  function showInfo(d) {
    selected = d;
    $("#i-image").attr("src", d.image || FALLBACK);
    ["name", "gender", "age", "specialty", "education", "phone", "id"].forEach((k) => $(`#i-${k}`).text(d[k] || "-"));
    $("#i-experience").text(`${d.experience || 0} years`);
    $("#i-home").text(fee(d.home_visit_fee));
    $("#i-hospital").text(fee(d.hospital_visit_fee));
    $("#i-availability").html((d.availability || []).map((a) =>
      `<div class="dr-row"><span>${esc(a.day)}</span><span class="blue">${esc(short(a.start_time))} to ${esc(short(a.end_time))}</span></div>`
    ).join("") || '<span class="muted">No availability configured</span>');
    setStatus(todayStatus());
    $("#infoPopup").removeClass("hidden");
  }

  $("#doctorGrid")
    .on("click", ".dr-card", function () { fetchDoctor($(this).data("id"), showInfo); })
    .on("click", ".card-edit", function (e) {
      e.stopPropagation();
      fetchDoctor($(this).closest(".dr-card").data("id"), openForm);
    })
    .on("click", ".card-delete", function (e) {
      e.stopPropagation();
      pendingDeleteId = $(this).closest(".dr-card").data("id");
      const doctor = doctors.find((item) => String(item.id) === String(pendingDeleteId));
      $("#deleteDoctorName").text(doctor?.name || "this doctor");
      $("#deleteDoctorPopup").removeClass("hidden");
      $("#confirmDeleteDoctor").trigger("focus");
    });

  $("#confirmDeleteDoctor").on("click", function () {
      if (!pendingDeleteId) return;
      const $button = $(this).prop("disabled", true);
      post(`${BASE}${pendingDeleteId}/delete/`).done((res) => {
        if (!res.success) return toastr.error(res.error || "Unable to delete");
        $("#deleteDoctorPopup").addClass("hidden");
        toastr.success("Doctor deleted");
        pendingDeleteId = null;
        load();
      }).always(() => $button.prop("disabled", false));
    });

  $(".edit-doctor").on("click", () => openForm(selected));
  $(".share-doctor").on("click", async () => {
    const text = `${selected.name}\nSpecialty: ${selected.specialty || "-"}\nPhone: ${selected.phone || "-"}`;
    try {
      if (navigator.share) await navigator.share({ title: "Doctor Information", text });
      else { await navigator.clipboard.writeText(text); toastr.success("Copied to clipboard"); }
    } catch (e) {
      if (e.name !== "AbortError") toastr.error("Unable to share");
    }
  });

  $("#attendance").on("change", function () {
    const previous = todayStatus();
    post(BASE + "attendance/", { doctor_id: selected.id, status: this.value })
      .done((res) => {
        if (!res.success) { setStatus(previous); return toastr.error(res.error || "Unable to update attendance"); }
        selected.attendance = res.attendance || [];
        setStatus(res.status);
        toastr.success(`Marked ${res.status.toLowerCase()}`);
        load();
      })
      .fail(() => setStatus(previous));
  });

  function renderHistory() {
    const date = $("#historyDate").val();
    $("#historyList").html((selected.attendance || []).filter((a) => !date || a.date === date).map((a) => {
      const color = a.status === "Present" ? "blue" : a.status === "Absent" ? "red" : "muted";
      return `<div class="dr-row"><span>${esc(a.date.split("-").reverse().join("/"))}</span><span class="${color}">${esc(a.status)}</span></div>`;
    }).join("") || '<span class="muted">No attendance recorded.</span>');
  }

  $("#history").on("click", () => {
    $("#h-name").text(selected.name);
    $("#h-specialty").text(selected.specialty || "-");
    $("#historyDate").val("");
    renderHistory();
    $("#infoPopup").addClass("hidden");
    $("#historyPopup").removeClass("hidden");
  });
  $("#historyDate").on("change", renderHistory);
  $("#historyBack").on("click", () => {
    $("#historyPopup").addClass("hidden");
    $("#infoPopup").removeClass("hidden");
  });
  $(".close").on("click", function () { $(this).closest(".dr-overlay").addClass("hidden"); });
  $("#deleteDoctorPopup").on("click", function (event) {
    if (event.target === this) {
      $(this).addClass("hidden");
      pendingDeleteId = null;
    }
  });
  $(document).on("keydown", function (event) {
    if (event.key === "Escape" && !$("#deleteDoctorPopup").hasClass("hidden")) {
      $("#deleteDoctorPopup").addClass("hidden");
      pendingDeleteId = null;
    }
  });

  window.refreshHospitalDoctorsList = load;
  load();
});
