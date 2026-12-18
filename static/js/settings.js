function getCookie(name) {
        let cookieValue = null;
        if (document.cookie && document.cookie !== "") {
            const cookies = document.cookie.split(";");
            for (let cookie of cookies) {
                cookie = cookie.trim();
                if (cookie.startsWith(name + "=")) {
                    cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                    break;
                }
            }
        }
        return cookieValue;
    }

// settings.js
document.addEventListener("DOMContentLoaded", () => {
    // Grab modal elements
    const viewModal   = document.getElementById("viewModal");
    const modalTitle  = viewModal.querySelector("p.font-semibold");
    // const modalImg    = viewModal.querySelector("#modalContent img");
    // const modalEmbed  = viewModal.querySelector("#modalContent embed");
    const modalImg = document.getElementById("modalImg");
    const modalEmbed = document.getElementById("modalEmbed");
    const virusCheck  = viewModal.querySelector("input[type=checkbox]");
    const replaceBtn  = document.getElementById("replaceBtn");
    // const saveBtn     = document.getElementById("saveBtn");
    const saveBtns = document.querySelectorAll("#saveBtn, .save-btn-doc");
    // const fileInput   = document.getElementById("replaceInput");
    // console.log(fileInput.files)
    let fileInput = null;
    const userType    = document.getElementById("userTypeHolder")?.dataset.userType;

    let currentDocType = null;
    let newFile        = null;

    const docFolder = {
        ngo: "ngo_docs",
        advertiser: "advertiser_docs",
        client: "client_docs",
        pharmacy: "pharmacy_docs",
        lab: "lab_docs",
        hospital: "hospital_docs",
    };
    // Mapping doc_type → human title
        // Mapping doc_type -> human title
    const titleMap = {
        ngo_registration_doc: "NGO Registration Document",
        incorporation_doc:     "Incorporation Certificate",
        gst_doc:               "GST Certificate",
        pan_doc:               "PAN Document",
        tan_doc:               "TAN Document",
        section8_doc:          "Section 8 Certificate",
        doc_12a:               "12A Certificate",
        brand_image:           "Brand Image",
        medical_license_doc:   "Medical License",
        storefront_image:      "Storefront Image",
        hospital_license:      "Hospital License",
        admin_identity_proof:  "Admin Identity Proof",
        hospital_pan:          "Hospital PAN",
        hospital_photo:        "Hospital Image",
        lab_certificate:       "Lab Registration Certificate",
        identity_proof_aadhar: "Aadhar Card",
        identity_proof_pan:    "PAN Card",
        gov_license:           "Government License",
        lab_photo:             "Lab Photo",
    };

    // 1) View icons open the modal
    document.querySelectorAll(".view-icon").forEach(icon => {
        icon.addEventListener("click", () => {
            currentDocType = icon.dataset.docType;
            console.log("DOC TYPE:", currentDocType);
            const path = (icon.dataset.docPath || "").trim();

            // No path stored => document not yet uploaded
            if (!path || path === "/media/" || path.endsWith("/")) {
                toastr.error("No document uploaded yet for this field.");
                return;
            }

            // Normalise to a /document/... URL
            let previewURL = path.replace(/\\/g, "/").trim();
            while (previewURL.includes("//")) {
                previewURL = previewURL.replace(/\/\//g, "/");
            }
            if (!previewURL.startsWith("http://") && !previewURL.startsWith("https://")) {
                if (previewURL.startsWith("/media/")) {
                    previewURL = previewURL.substring("/media".length);
                } else if (previewURL.startsWith("media/")) {
                    previewURL = previewURL.substring("media".length);
                }
                if (!previewURL.startsWith("/document/")) {
                    if (previewURL.startsWith("document/")) {
                        previewURL = "/" + previewURL;
                    } else if (previewURL.startsWith("/")) {
                        previewURL = "/document" + previewURL;
                    } else {
                        previewURL = "/document/" + previewURL;
                    }
                }
            }

            const cleanURL = previewURL.split("?")[0].split("#")[0];
            const ext = cleanURL.split(".").pop().toLowerCase();

            console.log("PREVIEW URL:", previewURL);
            console.log("EXT:", ext);

            // Set modal title
            const displayTitle = (userType === "hospital" && currentDocType === "pan_doc")
                ? "Hospital PAN"
                : (titleMap[currentDocType] || "Document Preview");
            if (modalTitle) {
                modalTitle.innerHTML = `<span class="material-symbols-outlined">document_scanner</span> ${displayTitle}`;
            }

            // Reset preview elements
            [modalImg, modalEmbed].forEach(el => {
                if (el) {
                    el.classList.add("hidden");
                    el.removeAttribute("src");
                    if (el === modalImg) el.style.display = "none";
                }
            });

            const formatHint = document.getElementById("modalFormatHint");
            const modalContent = document.getElementById("modalContent");

            // Remove any previously injected "file not found" message
            const prevMsg = modalContent && modalContent.querySelector(".doc-not-found-msg");
            if (prevMsg) prevMsg.remove();

            const isImage = ["jpg","jpeg","png","webp","gif","bmp","svg"].includes(ext);
            const isPdf   = ext === "pdf";

            function showNotFound() {
                [modalImg, modalEmbed].forEach(el => {
                    if (el) {
                        el.classList.add("hidden");
                        el.removeAttribute("src");
                        if (el === modalImg) el.style.display = "none";
                    }
                });
                const existing = modalContent && modalContent.querySelector(".doc-not-found-msg");
                if (existing) existing.remove();
                const msg = document.createElement("div");
                msg.className = "doc-not-found-msg flex flex-col items-center justify-center gap-2 p-6 text-medium-gray";
                msg.innerHTML = `
                    <span class="material-symbols-outlined text-4xl">description</span>
                    <p class="text-sm font-medium">Document not available on server.</p>
                    <p class="text-xs">The file may not have been uploaded yet, or it may have been moved.</p>`;
                if (modalContent) modalContent.appendChild(msg);
                if (formatHint) formatHint.textContent = "";
            }

            if (isImage) {
                if (modalEmbed) {
                    modalEmbed.classList.add("hidden");
                    modalEmbed.removeAttribute("src");
                }
                if (modalImg) {
                    modalImg.classList.remove("hidden");
                    modalImg.style.display = "block";
                    modalImg.onload = () => {
                        modalImg.classList.remove("hidden");
                        modalImg.style.display = "block";
                        const m = modalContent && modalContent.querySelector(".doc-not-found-msg");
                        if (m) m.remove();
                        if (formatHint) formatHint.textContent = "Image (JPG, PNG). Maximum file size: 5MB.";
                    };
                    modalImg.onerror = () => {
                        if (modalEmbed) {
                            modalImg.classList.add("hidden");
                            modalImg.style.display = "none";
                            modalEmbed.src = previewURL;
                            modalEmbed.classList.remove("hidden");
                            if (formatHint) formatHint.textContent = "Image (JPG, PNG). Maximum file size: 5MB.";
                        } else {
                            modalImg.classList.add("hidden");
                            modalImg.style.display = "none";
                            showNotFound();
                        }
                    };
                    modalImg.src = previewURL;
                    if (modalImg.complete && modalImg.naturalWidth > 0) {
                        modalImg.classList.remove("hidden");
                        modalImg.style.display = "block";
                        const m = modalContent && modalContent.querySelector(".doc-not-found-msg");
                        if (m) m.remove();
                    }
                } else if (modalEmbed) {
                    modalEmbed.src = previewURL;
                    modalEmbed.classList.remove("hidden");
                }
                if (formatHint) formatHint.textContent = "Image (JPG, PNG). Maximum file size: 5MB.";
            } else if (isPdf) {
                if (modalImg) {
                    modalImg.classList.add("hidden");
                    modalImg.style.display = "none";
                    modalImg.removeAttribute("src");
                }
                if (modalEmbed) {
                    modalEmbed.src = previewURL;
                    modalEmbed.classList.remove("hidden");
                    if (formatHint) formatHint.textContent = "PDF Document. Maximum file size: 5MB.";
                }
            } else {
                if (modalImg) {
                    modalImg.classList.add("hidden");
                    modalImg.style.display = "none";
                    modalImg.removeAttribute("src");
                }
                if (modalEmbed) {
                    modalEmbed.src = previewURL;
                    modalEmbed.classList.remove("hidden");
                    if (formatHint) formatHint.textContent = "Document file. Maximum file size: 5MB.";
                }
            }

            // Virus scan status
            const approved = !!icon.closest("div")?.querySelector("span.material-filled.text-bright-green");
            if (virusCheck) virusCheck.checked = approved;

            // Enable Replace button and open modal immediately
            replaceBtn && (replaceBtn.disabled = false);
            viewModal.classList.remove("hidden");
        });
    });
    // 2) Close modal
    const closeModalHandler = () => {
        viewModal.classList.add("hidden");
        if (modalImg) {
            modalImg.src = "";
            modalImg.removeAttribute("src");
            modalImg.classList.add("hidden");
            modalImg.style.display = "none";
        }
        if (modalEmbed) {
            modalEmbed.src = "";
            modalEmbed.removeAttribute("src");
            modalEmbed.classList.add("hidden");
        }
        const m = modalContent && modalContent.querySelector(".doc-not-found-msg");
        if (m) m.remove();
    };

    viewModal.querySelector("#closeModal")
        ?.addEventListener("click", closeModalHandler);

    viewModal.addEventListener("click", (e) => {
        if (e.target === viewModal) {
            closeModalHandler();
        }
    });

    // 3) Replace → file picker

replaceBtn && replaceBtn.addEventListener("click", () => {

    const currentInput = document.querySelector(
        `.file-input[data-doc="${currentDocType}"]`
    );

    if(currentInput){
        currentInput.value = "";
        currentInput.click();

        currentInput.onchange = (e) => {

            newFile = e.target.files[0];

            console.log("SELECTED FILE:", newFile);

            if(newFile){

                toastr.success("File selected");

                saveBtns.forEach(btn => {
                   btn.disabled = false;
               });

                // saveBtn.disabled = false;

                previewImage(newFile);
            }
        };
    }
});
// replaceBtn && replaceBtn.addEventListener("click", () => {

//     const currentInput = document.querySelector(
//         `.file-input[data-doc="${currentDocType}"]`
//     );

//     if(currentInput){
//         currentInput.click();
//     }
// });

// document.querySelectorAll(".upload-trigger").forEach(trigger => {

//     trigger.addEventListener("click", function () {

//         const wrapper = this.closest(".relative.inline-block");

//         const input = wrapper.querySelector(".file-input");

//         if (input) {

//             input.click();

//             input.onchange = function (e) {

//                 newFile = e.target.files[0];

//                 console.log("SELECTED FILE:", newFile);

//                 if (newFile) {

//                     toastr.success("File selected");

//                     saveBtn.disabled = false;

//                     previewImage(newFile);
//                 }
//             };
//         }
//     });

// });

// replaceBtn && replaceBtn.addEventListener("click", () => {

//     const activeInput = document.querySelector(
//         `.file-input[data-doc="${currentDocType}"]`
//     );

//     if(activeInput){

//         activeInput.click();

//         activeInput.onchange = (e) => {

//             newFile = e.target.files[0];

//             console.log("SELECTED FILE:", newFile);

//             if(newFile){

//                 saveBtn.disabled = false;

//                 previewImage(newFile);
//             }
//         };
//     }
// });

// document.querySelectorAll(".file-input").forEach(input => {

//     input.addEventListener("change", (e) => {

//         newFile = e.target.files[0];

//         console.log("SELECTED FILE:", newFile);

//         if(newFile){

//             saveBtn.disabled = false;

//             previewImage(newFile);
//         }
//     });

// });
//     replaceBtn && replaceBtn.addEventListener("click", () => {
//         fileInput.click();
//     });
//     fileInput && fileInput.addEventListener("change", (e) => {

//         newFile = e.target.files[0];

//         console.log("SELECTED FILE:", newFile);

//         if(newFile){
//            saveBtn.disabled = false;
//            previewImage(newFile);
//        }
//    });
    // fileInput && fileInput.addEventListener("change", () => {
    //     newFile = fileInput.files[0];
    //     saveBtn.disabled = !newFile;
    //     previewImage(newFile);
    // });
const previewImage = (file) => {
    if (!file) return;
    [modalImg, modalEmbed].forEach(el => {
        if (el) {
            el.classList.add("hidden");
            el.src = "";
        }
    });

    const modalContent = document.getElementById("modalContent");
    const prevMsg = modalContent && modalContent.querySelector(".doc-not-found-msg");
    if (prevMsg) prevMsg.remove();

    const formatHint = document.getElementById("modalFormatHint");
    const displayTitle = (userType === "hospital" && currentDocType === "pan_doc")
        ? "Hospital PAN"
        : (titleMap[currentDocType] || "Document Preview");
    if (modalTitle) {
        modalTitle.innerHTML = `<span class="material-symbols-outlined">document_scanner</span> ${displayTitle}`;
    }

    const fileName = (file.name || "").toLowerCase();
    const fileType = (file.type || "").toLowerCase();
    const isPdf = fileType === "application/pdf" || fileName.endsWith(".pdf");

    if (isPdf) {
        if (modalEmbed) {
            modalEmbed.src = URL.createObjectURL(file);
            modalEmbed.classList.remove("hidden");
        }
        if (formatHint) {
            formatHint.textContent = "PDF Document. Maximum file size: 5MB.";
        }
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        if (modalEmbed) {
            modalEmbed.classList.add("hidden");
            modalEmbed.removeAttribute("src");
        }
        if (modalImg) {
            modalImg.src = e.target.result;
            modalImg.classList.remove("hidden");
            modalImg.style.display = "block";
        }
        if (formatHint) {
            formatHint.textContent = "Image (JPG, PNG). Maximum file size: 5MB.";
        }
    };
    reader.readAsDataURL(file);
};

    // The upload icons on the Documents tab use their adjacent hidden input.
    // Keep this separate from the modal's Replace action so both entry points
    // select the correct document type before the shared Save action uploads it.
    document.querySelectorAll(".upload-trigger").forEach(trigger => {
        trigger.addEventListener("click", () => {
            const input = trigger.parentElement.querySelector(".file-input");
            if (!input) return;

            currentDocType = input.dataset.doc;
            input.value = "";
            input.click();
        });
    });

    document.querySelectorAll(".file-input").forEach(input => {
        input.addEventListener("change", event => {
            const selectedFile = event.target.files[0];
            if (!selectedFile) return;

            currentDocType = input.dataset.doc;
            newFile = selectedFile;
            saveBtns.forEach(btn => {
                btn.disabled = false;
            });
            // Upload directly; use View to open the preview.
            saveBtns[0]?.click();
        });
    });

saveBtns.forEach(saveBtn => {

    saveBtn.addEventListener("click", async () => {

        console.log("SAVE BUTTON CLICKED");

        console.log("newFile =", newFile);

        console.log("currentDocType =", currentDocType);

        if (!newFile || !currentDocType) {

            toastr.error("Please select a file");

            return;
        }

        const fd = new FormData();

        fd.append("doc_type", currentDocType);

        fd.append("document", newFile);

        const csrftoken = getCookie("csrftoken");

        try {

            const response = await fetch("/settings/update-document/", {

                method: "POST",

                headers: {
                    "X-CSRFToken": csrftoken
                },

                body: fd
            });

            const data = await response.json();

            console.log("UPLOAD RESPONSE:", data);

            if (data.success) {

                if (data.number) {
                    toastr.success(`Document updated. Number detected: ${data.number}`);
                } else {
                    toastr.success("Document updated. No number was detected, so the saved number was kept.");
                }
                fetch("/dashboard/api/notifications/", {
                    headers: { Accept: "application/json" },
                    credentials: "same-origin",
                })
                    .then(response => response.ok ? response.json() : null)
                    .then(notificationData => {
                        if (!notificationData) return;
                        const badge = document.getElementById("notification-badge");
                        if (!badge) return;
                        const count = Number(notificationData.unread_count || 0);
                        badge.textContent = count > 99 ? "99+" : String(count);
                        badge.classList.toggle("hidden", count === 0);
                    })
                    .catch(() => {});
                sessionStorage.setItem("settings.documentUploadReturnTab", "documents");

                setTimeout(() => {
                    location.reload();
                }, 1500);

            } else {

                toastr.error(data.error || data.message || "Upload failed");
            }

        } catch (error) {

            console.error("UPLOAD ERROR:", error);

            toastr.error("Upload failed");
        }
    });

    if (sessionStorage.getItem("settings.documentUploadReturnTab") === "documents") {
        sessionStorage.removeItem("settings.documentUploadReturnTab");
        document.querySelector('[data-tab="documents"]')?.click();
    }
});
    // const previewImage = (file) => {
    // $("#modalImg").empty();
    // const reader = new FileReader();
    // reader.onload = (e) => {
    //   $("#modalImg").attr('src', e.target.result);
    // };
    // reader.readAsDataURL(file);
    // };
    // 4) Save → upload via AJAX
//     saveBtn && saveBtn.addEventListener("click", async () => {
//     console.log("SAVE BUTTON CLICKED");

//     console.log("newFile =", newFile);
//     console.log("currentDocType =", currentDocType);
//     // console.log(fileInput.files)
//     console.log("newFile =", newFile)
//     console.log("currentDocType =", currentDocType)
//     console.log("CURRENT FILE:", newFile);
//     console.log("CURRENT DOC:", currentDocType);

//     if (!newFile || !currentDocType) {
//         toastr.error("Please select a file");
//         return;
//     }

//     const fd = new FormData();

//     fd.append("doc_type", currentDocType);
//     // console.log("SENDING:", backendDocType);
//     console.log("SENDING:", currentDocType);
    
//     fd.append("document", newFile);

//     const csrftoken = getCookie("csrftoken");

//     try {

//         const response = await fetch("/settings/update-document/", {
//             method: "POST",
//             headers: {
//                 "X-CSRFToken": csrftoken
//             },
//             body: fd
//         });

//         const data = await response.json();

//         console.log("UPLOAD RESPONSE:", data);

//         if (data.success) {

//             toastr.success("Document updated successfully");

//             setTimeout(() => {
//                 location.reload();
//             }, 1500);

//         } else {

//             toastr.error(data.error || data.message || "Upload failed");

//             console.log(data);
//         }

//     } catch (error) {

//         console.error("UPLOAD ERROR:", error);

//         toastr.error("Upload failed");
//     }
// });
});
        // .then(r => r.json())
        // .then(json => {
        // if (json.success) {
        //     location.reload();
        //     toastr.success("Document updated successfully");
        // } else {
        //     alert(json.error || JSON.stringify(json.errors));
        // }
        // })
        // .catch(e => {
        // console.error(e);
        // alert("Upload failed.");
        // });
function normalizeQuietTime(t) {
    if (!t) return "";
    const parts = t.trim().split(":");
    if (parts.length >= 2) {
        return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
    }
    return t.trim().slice(0, 5);
}

function showQuietHoursError($container, msg) {
    const errorP = $container.querySelector('.quiet-hours-error');
    if (errorP) {
        errorP.textContent = msg || "Start Time and End Time cannot be the same.";
        errorP.classList.remove('hidden');
    }
    const startInput = $container.querySelector('input[data-field="quite_mode_start_time"]');
    const endInput = $container.querySelector('input[data-field="quite_mode_end_time"]');
    if (startInput) startInput.classList.add('border-red-500');
    if (endInput) endInput.classList.add('border-red-500');
}

function clearQuietHoursError($container) {
    const errorP = $container.querySelector('.quiet-hours-error');
    if (errorP) {
        errorP.classList.add('hidden');
    }
    const startInput = $container.querySelector('input[data-field="quite_mode_start_time"]');
    const endInput = $container.querySelector('input[data-field="quite_mode_end_time"]');
    if (startInput) startInput.classList.remove('border-red-500');
    if (endInput) endInput.classList.remove('border-red-500');
}

document.querySelectorAll('[data-field]').forEach(input => {
    const csrftoken = getCookie("csrftoken");
    input.dataset.lastSavedValue = input.type === "checkbox" ? String(input.checked) : input.value;

    const handleUpdate = () => {
        const field = input.dataset.field;
        let value;

        if (input.type === "checkbox") {
            value = input.checked;
        } else {
            value = input.value;
        }

        const currentValStr = String(value);
        if (currentValStr === input.dataset.lastSavedValue) {
            return;
        }

        const $container = input.closest('#notification-control, .notification-control') || document;
        const quietModeInput = $container.querySelector('input[data-field="quite_mode"]');
        const startTimeInput = $container.querySelector('input[data-field="quite_mode_start_time"]');
        const endTimeInput = $container.querySelector('input[data-field="quite_mode_end_time"]');

        // Validate Quiet Hours time range:
        // Start Time and End Time must not be identical when Quiet Mode is enabled.
        if (field === "quite_mode" || field === "quite_mode_start_time" || field === "quite_mode_end_time") {
            const isQuiet = field === "quite_mode" ? Boolean(value) : Boolean(quietModeInput?.checked);
            const stVal = field === "quite_mode_start_time" ? value : startTimeInput?.value;
            const etVal = field === "quite_mode_end_time" ? value : endTimeInput?.value;

            if (isQuiet && stVal && etVal) {
                const normSt = normalizeQuietTime(stVal);
                const normEt = normalizeQuietTime(etVal);
                if (normSt && normEt && normSt === normEt) {
                    if (field === "quite_mode") {
                        input.checked = false;
                        input.dataset.lastSavedValue = "false";
                    }
                    toastr.error("Start Time and End Time cannot be the same.");
                    showQuietHoursError($container, "Start Time and End Time cannot be the same.");
                    return; // Prevent saving to backend!
                }
            }
            clearQuietHoursError($container);
        }

        fetch("update-notification-field/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrftoken
            },
            body: JSON.stringify({ field, value })
        })
        .then(async res => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                const errorMsg = data.message || "Failed to update notification settings";
                throw new Error(errorMsg);
            }
            input.dataset.lastSavedValue = currentValStr;
            clearQuietHoursError($container);
            if (field === "quite_mode") {
                toastr.success(value ? "Quiet hours enabled" : "Quiet hours disabled");
            } else {
                toastr.success("Updated notification settings");
            }
        })
        .catch(err => {
            console.error("Error:", err);
            const errorMsg = err.message || "Failed to update notification settings";
            toastr.error(errorMsg);
            if (field === "quite_mode") {
                input.checked = !input.checked;
                input.dataset.lastSavedValue = String(input.checked);
            }
            if (errorMsg === "Start Time and End Time cannot be the same.") {
                showQuietHoursError($container, errorMsg);
            }
        });
    };

    input.addEventListener('change', handleUpdate);
    if (input.type !== "checkbox") {
        input.addEventListener('input', handleUpdate);
    }
});

$(document).on(
    "click",
    ".issue-type-wrapper .issue-type-input, .issue-type-wrapper > .material-symbols-outlined",
    function (e) {
        e.preventDefault();
        e.stopPropagation();
        const $wrapper = $(this).closest(".issue-type-wrapper");
        const $dropdown = $wrapper.find(
            ".dropdown-menu, .issue-type-dropdown"
        ).first();
        if (!$dropdown.length) return;
        const isOpen = !$dropdown.hasClass("hidden") &&
                       $dropdown.is(":visible");
        $(".issue-type-wrapper")
            .not($wrapper)
            .find(".dropdown-menu, .issue-type-dropdown")
            .addClass("hidden")
            .hide();
        if (isOpen) {
            $dropdown.addClass("hidden").hide();
        } else {
            $dropdown.removeClass("hidden").show();
        }
    }
);
$(document).on(
    "change",
    ".issue-type-wrapper .dropdown-menu input[type='checkbox']",
    function (e) {
        e.stopPropagation();
        const $wrapper = $(this).closest(".issue-type-wrapper");
        const $input = $wrapper.find(".issue-type-input");
        const selectedValues = $wrapper
            .find(".dropdown-menu input[type='checkbox']:checked")
            .map(function () {
                return $(this).closest("li").find("span").first().text().trim();
            })
            .get();
        if (selectedValues.length > 0) {
            $input.val(selectedValues.join(", "));
        } else {
            $input.val("");
        }
    }
);
$(document).on(
    "change",
    ".issue-type-wrapper .issue-type-dropdown input[type='radio']",
    function (e) {
        e.stopPropagation();
        const $wrapper = $(this).closest(".issue-type-wrapper");
        const $input = $wrapper.find(".issue-type-input");
        const selected = $(this)
            .closest("li")
            .find("span.text-base")
            .first()
            .text()
            .trim();
        $input.val(selected);
        $wrapper
            .find(".issue-type-dropdown")
            .addClass("hidden")
            .hide();
    }
);
$(document).on("click", function (e) {

    if (!$(e.target).closest(".issue-type-wrapper").length) {

        $(".issue-type-wrapper")
            .find(".dropdown-menu, .issue-type-dropdown")
            .addClass("hidden")
            .hide();
    }
});

function clearSavedData() {
    const csrftoken = getCookie("csrftoken");

    fetch("clear-saved-data/", {
        method: "POST",
        headers: {
            "X-CSRFToken": csrftoken,
            "Content-Type": "application/json"
        }
    })
    .then(res => {
        if (!res.ok) throw new Error("Failed to clear data");
        return res.json();
    })
    .then(data => {
        toastr.success(data.status);  // ✅ success message
        closePopup('savedDataPopup'); // close popup
    })
    .catch(err => {
        console.error(err);
        toastr.error("Something went wrong while clearing saved data");
    });
}

  // Single-select logic
  $(document).on("change",".issue-checkbox", function () {
    const $wrapper = $(this).closest(".issue-type-wrapper");
    const $input = $wrapper.find(".issue-type-input");

    // Uncheck other checkboxes in this dropdown
    if ($(this).is(":checked")) {
      $wrapper.find(".issue-checkbox").not(this).prop("checked", false);
    }

    // Get the selected label
    const selected = $wrapper
      .find(".issue-checkbox:checked")
      .map(function () {
        return $(this).closest("li").find("span").first().text().trim();
      })
      .get()
      .join(", ");

    $input.val(selected);
  });

  // Custom input typing logic (if you're using "Type..." input)
  $(document).on("click", ".custom-type-input",function () {
    const $wrapper = $(this).closest(".issue-type-wrapper");
    const $input = $wrapper.find(".issue-type-input");

    // 1. Uncheck all checkboxes
    $wrapper.find(".issue-checkbox").prop("checked", false);

    // 2. Clear the input value
    $input.val("");

    // 3. Make input editable and focus it
    $input.prop("readonly", false).focus();

    // 4. Optional: make it readonly again on blur
    $input.on("blur", function () {
      $(this).prop("readonly", true);
    });
  });

$(document).ready(function () {
    $(document).on(
        "click",
        "#editForm .save-btn, .save-btn[form='editForm']",
        function (e) {
            e.preventDefault();
            const form = document.getElementById("editForm");
            if (form && !form.checkValidity()) {
                form.reportValidity();
                return;
            }
            // Require successful OTP verification before saving pharmacy profile
            if (form && form.action && form.action.includes('update_pharmacy_profile') && form.querySelector('select[name="countryCodes"]')) {
                const verifiedStatus = form.querySelector(".otp-verification-status");

                if (!verifiedStatus || verifiedStatus.classList.contains("hidden")) {
                    e.preventDefault();
                    toastr.error("Please verify your pharmacy phone number with OTP before saving.");
                    return;
                }
            }

            // Require successful OTP verification before saving lab profile
            if (form && form.action && form.action.includes('update_lab_profile')) {
                if (form.dataset.otpRequested !== "true") {
                    e.preventDefault();
                    toastr.error("Please request an OTP before saving profile changes.");
                    return;
                }

                const otpInput = form.querySelector('input[name="otp1"], input[name="otp"]');
                const otpVal = (otpInput?.value || "").trim();

                if (!otpVal) {
                    e.preventDefault();
                    toastr.error("Please enter the OTP before saving.");
                    return;
                }

                const verifiedStatus = form.querySelector(".otp-verification-status");
                const isVerified = verifiedStatus && !verifiedStatus.classList.contains("hidden") &&
                    verifiedStatus.querySelector("p")?.textContent.trim() === "Verified";

                if (!isVerified || otpVal !== "123456") {
                    e.preventDefault();
                    toastr.error("Please enter the correct OTP and verify before saving.");
                    return;
                }
            }
            if (!form) {
                toastr.error("Lab profile form not found");
                return;
            }
            const formData = new FormData(form);
            const csrfInput = form.querySelector(
                "[name=csrfmiddlewaretoken]"
            );
            const csrfToken = csrfInput
                ? csrfInput.value
                : getCookie("csrftoken");
            const submitBtn = $(this);
            const originalText = submitBtn.text();
            submitBtn.prop("disabled", true).text("Saving...");
            fetch(form.action, {
                method: "POST",
                headers: {
                    "X-CSRFToken": csrfToken,
                    "X-Requested-With": "XMLHttpRequest"
                },
                body: formData
            })
            .then(async response => {
                const data = await response.json();
                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message ||
                        JSON.stringify(data.errors) ||
                        "Failed to update profile"
                    );
                }
                return data;
            })
            .then(data => {
                toastr.success(
                    data.message || "Lab profile updated successfully"
                );
                setTimeout(() => {
                    window.location.reload();
                }, 1000);
            })
            .catch(error => {
                toastr.error(error.message);
                submitBtn.prop("disabled", false).text(originalText);
            });
        }
    );
});

// City autocomplete functionality
let citiesCache = {};
let currentCitySuggestions = [];

function showCitySuggestions(cities, inputElement) {
    // Remove existing suggestions
    $('.city-suggestions').remove();
    
    if (!cities || cities.length === 0) return;
    
    currentCitySuggestions = cities;
    
    // Create suggestions dropdown
    const suggestionsDiv = $('<div class="city-suggestions absolute z-50 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto"></div>');
    
    cities.slice(0, 10).forEach(city => {
        const suggestionItem = $(`<div class="px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm city-suggestion-item" data-city="${city}">${city}</div>`);
        suggestionsDiv.append(suggestionItem);
    });
    
    // Position the dropdown
    inputElement.auto = inputElement.position();
    inputElement.parent().css('position', 'relative');
    suggestionsDiv.css({
        'top': (inputElement.outerHeight() + inputElement.position().top - inputElement.auto.top) + 'px',
        'left': inputElement.position().left + 'px'
    });
    
    inputElement.parent().append(suggestionsDiv);
    
    // Handle click on suggestion
    suggestionsDiv.on('click', '.city-suggestion-item', function() {
        const selectedCity = $(this).data('city');
        inputElement.val(selectedCity);
        suggestionsDiv.remove();
    });
}

// Debounce function
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Fetch cities based on state
function fetchCities(stateName) {
    if (!stateName) {
        citiesCache = {};
        return Promise.resolve([]);
    }
    
    // Check cache first
    if (citiesCache[stateName.toLowerCase()]) {
        return Promise.resolve(citiesCache[stateName.toLowerCase()]);
    }
    
    // Fetch from API
    return fetch('/settings/api/cities/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie("csrftoken")
        },
        body: JSON.stringify({ state: stateName })
    })
    .then(res => res.json())
    .then(data => {
        const cities = data.cities || [];
        citiesCache[stateName.toLowerCase()] = cities;
        return cities;
    })
    .catch(err => {
        console.error('Error fetching cities:', err);
        return [];
    });
}

// Setup city autocomplete for all forms
$(document).on('focus', 'input[name="city"]', function() {
    const $cityInput = $(this);
    const $form = $cityInput.closest('form');
    const stateName = $form.find('input[name="state"]').val();
    
    if (stateName) {
        fetchCities(stateName).then(cities => {
            if (cities.length > 0) {
                showCitySuggestions(cities, $cityInput);
            }
        });
    }
});

// Handle city input typing
$(document).on('input', 'input[name="city"]', function() {
    const $cityInput = $(this);
    const $form = $cityInput.closest('form');
    const stateName = $form.find('input[name="state"]').val();
    const query = $(this).val().toLowerCase();
    
    if (!stateName) {
        toastr.warning('Please select a state first');
        return;
    }
    
    // Fetch cities if not cached
    fetchCities(stateName).then(cities => {
        if (cities.length > 0 && query) {
            // Filter cities based on query
            const filteredCities = cities.filter(city => 
                city.toLowerCase().includes(query)
            );
            showCitySuggestions(filteredCities, $cityInput);
        }
    });
});

// Close suggestions when clicking outside
$(document).on('click', function(e) {
    if (!$(e.target).closest('.city-suggestions, input[name="city"]').length) {
        $('.city-suggestions').remove();
    }
});

// Remove suggestions on escape key
$(document).on('keydown', 'input[name="city"]', function(e) {
    if (e.key === 'Escape') {
        $('.city-suggestions').remove();
    }
});
// Automatically highlight Send OTP buttons when the phone number has 10 digits
document.addEventListener("DOMContentLoaded", function () {

    function updateOtpButtonColors(form) {
        if (!form) return;

        const phoneInputs = form.querySelectorAll(
            'input[name="phone"], input[name="contact_phone_number"]'
        );

        const otpButtons = form.querySelectorAll(".send-otp-btn");

        otpButtons.forEach((button, index) => {
            const phoneInput = phoneInputs[index];

            if (!phoneInput) return;

            const digits = phoneInput.value.replace(/\D/g, "");
            const isValid = digits.length === 10;

            if (isValid) {
                button.style.opacity = "1";
                button.style.filter = "brightness(0.60)";
            } else {
                button.style.opacity = "0.5";
                button.style.filter = "none";
            }
        });
    }

    // Update the button colour while typing
    document.addEventListener("input", function (event) {
        if (
            event.target.matches(
                'input[name="phone"], input[name="contact_phone_number"]'
            )
        ) {
            updateOtpButtonColors(event.target.closest("form"));
        }
    });

    // Set the correct colour when the page loads
    document.querySelectorAll("form").forEach(function (form) {
        updateOtpButtonColors(form);
    });

});

// Phone OTP handling (Hospital, Pharmacy, Lab, etc.)
document.addEventListener("click", async function (event) {
    // Modal close handlers
    if (event.target.closest(".close-otp-modal") || event.target.matches("#otpSuccessModal, #otpErrorModal")) {
        const sModal = document.getElementById("otpSuccessModal");
        const eModal = document.getElementById("otpErrorModal");
        if (sModal) { sModal.classList.add("hidden"); sModal.classList.remove("flex"); }
        if (eModal) { eModal.classList.add("hidden"); eModal.classList.remove("flex"); }
        return;
    }

    const contactOtpAction = event.target.closest(".send-contact-phone-otp-btn, .verify-contact-phone-otp-btn");    const otpPurpose = contactOtpAction ? "contact" : "phone";    const sendButton = event.target.closest(".send-pharmacy-otp-btn, .send-otp-btn, .send-contact-phone-otp-btn");
    const verifyButton = event.target.closest(".verify-otp-btn, .verify-contact-phone-otp-btn");

    if (!sendButton && !verifyButton) return;

    const form = event.target.closest("form") || document.querySelector("#editForm");
    if (!form) return;

    const phoneInput = otpPurpose === "contact" ? form.querySelector('input[name="contact_phone_number"]') : form.querySelector('input[name="phone"], input[name="contact_phone_number"]');    const countryInput = otpPurpose === "contact" ? form.querySelector('select[name="contact_countryCodes"]') : form.querySelector('select[name="phone_country_code"], select[name="countryCodes"], select.countryCodes');    const otpInput = otpPurpose === "contact" ? form.querySelector('input[name="contact_otp"]') : form.querySelector('input[name="otp1"], input[name="otp"]');    const otpArea = otpPurpose === "contact" ? contactOtpAction.closest(".flex.items-center.gap-2") : form;    const errorBox = otpArea.querySelector(".phone-otp-error, .phoneError");    const statusBox = otpArea.querySelector(".otp-verification-status");    const verifyBtn = otpArea.querySelector(otpPurpose === "contact" ? ".verify-contact-phone-otp-btn" : ".verify-otp-btn");

    if (!phoneInput) return;

    const phone = phoneInput.value.trim();
    const countryCode = countryInput.value.trim();

    function showError(message) {
        if (errorBox) {
            errorBox.textContent = message;
            errorBox.classList.remove("hidden");
        }
    }

    function clearError() {
        if (errorBox) {
            errorBox.textContent = "";
            errorBox.classList.add("hidden");
        }
    }

    function resetVerification() {
        verifyBtn.disabled = true;
        if (statusBox) statusBox.classList.add("hidden");
    }

    clearError();

    if (!phone || !countryCode) {
        showError("Please enter your phone number and country code.");
        return;
    }

    function showOtpSuccessModal() {
        const sModal = document.getElementById("otpSuccessModal");
        if (sModal) {
            sModal.classList.remove("hidden");
            sModal.classList.add("flex");
        } else {
            alert("OTP Sent Successfully!\nA verification OTP has been sent to your registered mobile number.");
        }
    }

    function showOtpErrorModal(msg) {
        const eModal = document.getElementById("otpErrorModal");
        if (eModal) {
            const errorText = eModal.querySelector(".otp-error-text");
            if (errorText) errorText.textContent = msg || "Unable to send OTP. Please try again.";
            eModal.classList.remove("hidden");
            eModal.classList.add("flex");
        } else {
            alert(msg || "Unable to send OTP. Please try again.");
        }
    }

    // Send OTP
    if (sendButton) {
        if (typeof resetVerification === "function" && verifyBtn) resetVerification();
        if (otpInput) otpInput.value = "";
        const cleanDigits = phone.replace(/\D/g, "");
        if (!cleanDigits || cleanDigits.length < 10) {
            showOtpErrorModal("Please enter a valid 10-digit phone number.");
            return;
        }
        sendButton.disabled = true;

        function getCsrfTokenVal() {
            const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/);
            if (match) return decodeURIComponent(match[1]);
            const input = document.querySelector('[name="csrfmiddlewaretoken"]');
            return input ? input.value : "";
        }

        try {
            const response = await fetch("/settings/send-phone-otp/", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": getCsrfTokenVal()
                },
                body: JSON.stringify({
                    phone: cleanDigits,
                    country_code: countryCode,                    purpose: otpPurpose
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                showOtpErrorModal(data.message || "Could not send OTP.");
                return;
            }

            if (verifyBtn) verifyBtn.disabled = false;
            clearError();
            form.dataset.otpRequested = "true";
            form.dataset.otpPhone = cleanDigits;
            form.dataset.otpCountry = countryCode;
            if (form && form.action && form.action.includes("update_lab_profile")) {
                const otpInput = form.querySelector('input[name="otp1"], input[name="otp"]');
                if (otpInput && otpInput.value) {
                    $(otpInput).trigger("input");
                }
            }
            showOtpSuccessModal();
        } catch (error) {
            showOtpErrorModal("Unable to send OTP. Please try again.");
            console.error("Send OTP error:", error);
        } finally {
            sendButton.disabled = false;
        }

        return;
    }

    // Verify OTP
    if (verifyButton) {
        const otp = otpInput.value.trim();

        if (!/^\d{6}$/.test(otp)) {
            showError("Please enter the 6-digit OTP.");
            return;
        }

        verifyButton.disabled = true;

        try {
            const response = await fetch("/settings/verify-phone-otp/", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": form.querySelector(
                        '[name="csrfmiddlewaretoken"]'
                    )?.value || ""
                },
                body: JSON.stringify({
                    phone: phone,
                    country_code: countryCode,
                    otp: otp,                    purpose: otpPurpose
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                showError(data.message || "OTP verification failed.");
                return;
            }

            if (statusBox) {
                statusBox.classList.remove("hidden");
                statusBox.classList.add("flex");
            }

            verifyButton.textContent = "Verified";
            verifyButton.classList.remove("bg-gray-400");
            verifyButton.classList.add("bg-[#16A34A]");
            verifyButton.disabled = true;
        } catch (error) {
            showError("Unable to verify OTP. Please try again.");
            console.error("Verify OTP error:", error);
        } finally {
            // Allow retry if verification failed.
            if (!statusBox || statusBox.classList.contains("hidden")) {
                verifyButton.disabled = false;
            }
        }
    }
});

// If the phone number or country code changes, it must be verified again.
document.addEventListener("input", function (event) {
    if (!event.target.matches('#editForm input[name="phone"]')) return;

    const form = event.target.closest("form");
    if (form && form.action && form.action.includes("update_lab_profile")) {
        form.dataset.otpRequested = "false";
        const otpInput = form.querySelector('input[name="otp1"], input[name="otp"]');
        if (otpInput) otpInput.value = "";
    }
    const statusBox = form?.querySelector(".otp-verification-status");
    const verifyButton = form?.querySelector(".verify-otp-btn");

    if (statusBox) statusBox.classList.add("hidden");

    if (verifyButton) {
        verifyButton.disabled = true;
        verifyButton.textContent = "Verify OTP";
    }
});

document.addEventListener("change", function (event) {
    if (event.target.matches('#editForm select[name="phone_country_code"], #editForm .lab-country-code, #editForm select[name="countryCodes"]')) {
        const form = event.target.closest("form");
        if (form && form.action && form.action.includes("update_lab_profile")) {
            form.dataset.otpRequested = "false";
            const otpInput = form.querySelector('input[name="otp1"], input[name="otp"]');
            if (otpInput) otpInput.value = "";
        }
        form?.querySelector(".otp-verification-status")?.classList.add("hidden");
        const verifyButton = form?.querySelector(".verify-otp-btn");
        if (verifyButton) {
            verifyButton.disabled = true;
            verifyButton.textContent = "Verify OTP";
        }
    }
});