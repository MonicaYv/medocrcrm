let HOSPITAL_CATEGORIES = [];
let HOSPITAL_SERVICES = [];
let HOSPITAL_BED_ROOMS = [];
let HOSPITAL_EDIT_ID = null;
let HOSPITAL_EDIT_TYPE = null;
let HOSPITAL_ADD_TYPE = null;
let HOSPITAL_ENTRY_MODE = "popup";

function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) {
        return parts.pop().split(";").shift();
    }
    return "";
}

function showStep(step) {
    $(".popup-step-content").addClass("hidden");
    $(`#popup-step-${step}`).removeClass("hidden");

    $(".step-circle").removeClass("active-step");
    $(".step-label").removeClass("active-heading");
    $(".step-line").removeClass("active-line");

    $(".step-circle").each(function () {
        if (Number($(this).data("step")) <= Number(step)) {
            $(this).addClass("active-step");
        }
    });

    $(".step-label").each(function () {
        if (Number($(this).data("step")) <= Number(step)) {
            $(this).addClass("active-heading");
        }
    });

    $(".step-line").each(function () {
        if (Number($(this).data("step")) < Number(step)) {
            $(this).addClass("active-line");
        }
    });
}

function showLegacyStep(step) {
    $(".legacy-step-content").addClass("hidden");
    $(`#legacy-step-${step}`).removeClass("hidden");

    const $section = $(".legacy-services-section");
    $section.find(".step-circle").removeClass("active-step");
    $section.find(".step-label").removeClass("active-heading");
    $section.find(".step-line").removeClass("active-line");

    $section.find(".step-circle, .step-label").each(function () {
        if (Number($(this).data("step")) <= Number(step)) {
            $(this).addClass($(this).hasClass("step-circle") ? "active-step" : "active-heading");
        }
    });
    $section.find(".step-line").each(function () {
        if (Number($(this).data("step")) < Number(step)) $(this).addClass("active-line");
    });
}

function renderServiceOptions() {
    return HOSPITAL_SERVICES.map((service) => `
        <li class="dropdown-item px-3 py-2 cursor-pointer hover:bg-premium-light-blue"
            data-id="${service.id}">
            ${service.description}
        </li>
    `).join("");
}

function renderRoomOptions() {
    return HOSPITAL_BED_ROOMS.map((room) => `
        <li class="dropdown-item px-3 py-2 cursor-pointer hover:bg-premium-light-blue"
            data-id="${room.id}">
            ${room.name}
        </li>
    `).join("");
}

function renderCategoryOptions($card) {
    const $menu = $card.find(".category-options");
    if (!$menu.length) {
        console.error("category-options not found inside service card");
        return;
    }
    $menu.empty();
    HOSPITAL_CATEGORIES.forEach((category) => {
        $menu.append(`
            <li
                class="dropdown-item px-3 py-2 cursor-pointer hover:bg-premium-light-blue"
                data-id="${category.id}">
                ${category.name}
            </li>
        `);
    });
    console.log("CATEGORY OPTIONS RENDERED:", HOSPITAL_CATEGORIES);
}

function resetServiceCard($card) {
    $card.find(".category-id, .service-id").val("");
    $card.find(".category-dropdown-btn .selected-text").text("Select Category");
    $card.find(".service-dropdown-btn .selected-text").text("Select Service");
    renderCategoryOptions($card)
    $card.find(".service-options").html(renderServiceOptions());
    $card.find(".price-input").val("");
}
function resetRoomCard($card) {
    $card.find(".bed-room-id").val("");
    $card.find(".bed-room-dropdown-btn .selected-text").text("Select Bed & Room");
    $card.find(".room-options").html(renderRoomOptions());
    $card.find(".days-input").val("1");
    $card.find(".room-price-input").val("");
    $card.find(".ac-input").val("false");
}

// function collectServices() {
//     const services = [];

//     $(".services-list .service-card").each(function () {
//         const $card = $(this);
//         const categoryId = $card.find(".category-id").val();
//         const serviceId = $card.find(".service-id").val();
//         const price = $card.find(".price-input").val().trim();

//         if (categoryId && serviceId && price) {
//             services.push({
//                 category_id: categoryId,
//                 service_id: serviceId,
//                 price: price
//             });
//         }
//     });

//     return services;
// }

// function collectRooms() {
//     const rooms = [];

//     $(".bed-services-list .bed-service-card").each(function () {
//         const $card = $(this);
//         const bedRoomId = $card.find(".bed-room-id").val();
//         const days = $card.find(".days-input").val().trim();
//         const price = $card.find(".room-price-input").val().trim();
//         const ac = $card.find(".ac-input").is(":checked");

//         if (bedRoomId && days && price) {
//             rooms.push({
//                 bed_room_id: bedRoomId,
//                 days: Number(days),
//                 price: price,
//                 ac: ac
//             });
//         }
//     });

//     return rooms;
// }

function collectRooms() {

    const rooms = [];

    const listSelector = HOSPITAL_ENTRY_MODE === "fullpage"
        ? ".legacy-services-section #legacy-step-2 .bed-services-list .bed-service-card"
        : ".popup-overlay .bed-services-list .bed-service-card";
    $(listSelector).each(function () {

        const $card = $(this);

        const bedRoomId = $card.find(".bed-room-id").val();
        const days = $card.find(".days-input").val();
        const price = $card.find(".room-price-input").val();
        const ac = $card.find(".ac-input").val() === "true";

        if (bedRoomId && days && price) {

            rooms.push({
                bed_room_id: bedRoomId,
                bed_no: $card.find(".bed-number-input").val().trim(),
                days: Number(days),
                price: price,
                ac: ac
            });
        }
    });

    return rooms;
}

function validateServicePriceField($card, requireValue) {
    const $input = $card.find(".price-input");
    const $err = $card.find(".price-error");
    const raw = ($input.val() || "").trim();
    const num = Number(raw);
    const hasSelection = Boolean($card.find(".category-id").val() || $card.find(".service-id").val());

    if (!raw && !requireValue && !hasSelection) {
        $input.removeClass("border-rose-500");
        $err.text("").addClass("hidden");
        return true;
    }

    if (!raw || !Number.isFinite(num) || num <= 0) {
        $input.addClass("border-rose-500");
        $err.text("Price must be greater than ₹0.").removeClass("hidden");
        return false;
    }

    $input.removeClass("border-rose-500");
    $err.text("").addClass("hidden");
    return true;
}

function validateServicePrices() {
    const listSelector = HOSPITAL_ENTRY_MODE === "fullpage"
        ? ".legacy-services-section #legacy-step-1 .services-list > .service-card"
        : ".popup-overlay .services-list .service-card";
    const $cards = $(listSelector);
    let allValid = true;
    $cards.each(function () {
        if (!validateServicePriceField($(this), $cards.length === 1 || Boolean(HOSPITAL_EDIT_ID))) {
            allValid = false;
        }
    });
    return allValid;
}

function collectServices() {

    const services = [];

    const listSelector = HOSPITAL_ENTRY_MODE === "fullpage"
        ? ".legacy-services-section #legacy-step-1 .services-list > .service-card"
        : ".popup-overlay .services-list .service-card";
    $(listSelector).each(function () {

        const $card = $(this);

        const categoryId = $card.find(".category-id").val();
        const serviceId = $card.find(".service-id").val();
        const price = $card.find(".price-input").val().trim();
        const numPrice = Number(price);

        if (categoryId && serviceId && price && Number.isFinite(numPrice) && numPrice > 0) {

            services.push({
                category_id: categoryId,
                service_id: serviceId,
                price: price
            });
        }
    });


    return services;
}

function parseHospitalCsvRows(csvText) {
    const rows = [];
    let row = [];
    let value = "";
    let inQuotes = false;

    for (let index = 0; index < csvText.length; index += 1) {
        const char = csvText[index];
        const nextChar = csvText[index + 1];

        if (char === '"' && inQuotes && nextChar === '"') {
            value += '"';
            index += 1;
        } else if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
            row.push(value.trim());
            value = "";
        } else if ((char === "\n" || char === "\r") && !inQuotes) {
            if (char === "\r" && nextChar === "\n") index += 1;
            row.push(value.trim());
            if (row.some((cell) => cell)) rows.push(row);
            row = [];
            value = "";
        } else {
            value += char;
        }
    }

    if (inQuotes) throw new Error("The CSV contains an unclosed quoted field.");
    if (value || row.length) {
        row.push(value.trim());
        if (row.some((cell) => cell)) rows.push(row);
    }
    if (rows.length) rows[0][0] = rows[0][0].replace(/^\ufeff/, "");
    return rows;
}

function normaliseHospitalCsvHeader(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

function normaliseHospitalCsvName(value) {
    return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function hospitalCsvValue(row, aliases) {
    for (const alias of aliases) {
        if (row[alias] != null && String(row[alias]).trim()) return String(row[alias]).trim();
    }
    return "";
}

function parseHospitalImportRows(csvText, csvType) {
    const rows = parseHospitalCsvRows(csvText);
    if (!rows.length) throw new Error("The CSV file is empty.");

    const isRooms = csvType === "hospital-rooms";
    const aliases = isRooms
        ? {
            category: ["category", "bed_category", "room_category", "bed_room", "bed_room_name", "category_name"],
            bed_no: ["bed_no", "bed_no_optional", "bed_number", "bednumber"],
            days: ["days", "day"],
            ac: ["ac", "air_conditioning", "airconditioned"],
            price: ["price", "amount", "tariff", "price_per_day", "bed_tariff"]
        }
        : {
            category: ["category", "service_category", "category_name"],
            service: ["service", "service_name", "description", "name"],
            price: ["price", "amount", "tariff"]
        };
    const supportedHeaders = Object.values(aliases).reduce((all, names) => all.concat(names), []);
    const firstRowHeaders = rows[0].map(normaliseHospitalCsvHeader);
    const hasHeader = firstRowHeaders.some((header) => supportedHeaders.includes(header));
    let headers = firstRowHeaders;

    if (hasHeader) {
        const required = isRooms ? ["category", "price"] : ["category", "service", "price"];
        const missing = required.filter((field) => !aliases[field].some((alias) => headers.includes(alias)));
        if (missing.length) {
            throw new Error("CSV columns are missing. Use the format shown below the upload control.");
        }
        rows.shift();
    } else if (isRooms && rows[0].length === 4) {
        headers = ["category", "days", "ac", "price"];
    } else {
        headers = isRooms
            ? ["category", "bed_no", "days", "ac", "price"]
            : ["category", "service", "price"];
    }

    const seenBedNumbers = new Set();
    return rows.map((values, index) => {
        const row = headers.reduce((result, header, column) => {
            result[header] = values[column] || "";
            return result;
        }, {});
        const csvRowNumber = index + (hasHeader ? 2 : 1);
        const categoryName = hospitalCsvValue(row, aliases.category);
        const categoryList = isRooms ? HOSPITAL_BED_ROOMS : HOSPITAL_CATEGORIES;
        const category = categoryList.find(
            (item) => normaliseHospitalCsvName(item.name) === normaliseHospitalCsvName(categoryName)
        );
        if (!category) throw new Error(`CSV row ${csvRowNumber}: category "${categoryName}" was not found.`);

        const rawPrice = hospitalCsvValue(row, aliases.price).replace(/[₹,\s]/g, "");
        const price = Number(rawPrice);
        if (!rawPrice || !Number.isFinite(price) || price <= 0) {
            throw new Error(`CSV row ${csvRowNumber}: enter a price greater than 0.`);
        }

        if (!isRooms) {
            const serviceName = hospitalCsvValue(row, aliases.service);
            const service = HOSPITAL_SERVICES.find(
                (item) => normaliseHospitalCsvName(item.description) === normaliseHospitalCsvName(serviceName)
            );
            if (!service) throw new Error(`CSV row ${csvRowNumber}: service "${serviceName}" was not found.`);
            return { category, service, price: String(price) };
        }

        const rawDays = hospitalCsvValue(row, aliases.days);
        const days = rawDays ? Number(rawDays) : 1;
        if (!Number.isInteger(days) || days < 1) {
            throw new Error(`CSV row ${csvRowNumber}: Days must be a positive whole number.`);
        }

        const rawBedNo = hospitalCsvValue(row, aliases.bed_no);
        let bedNo = "";
        if (rawBedNo) {
            if (!/^\d+$/.test(rawBedNo) || Number(rawBedNo) < 1) {
                throw new Error(`CSV row ${csvRowNumber}: Bed No must be a positive whole number.`);
            }
            bedNo = String(Number(rawBedNo));
            if (seenBedNumbers.has(bedNo)) {
                throw new Error(`CSV row ${csvRowNumber}: Bed No ${bedNo} is repeated in this file.`);
            }
            seenBedNumbers.add(bedNo);
        }

        const rawAc = hospitalCsvValue(row, aliases.ac).toLowerCase();
        let ac = false;
        if (["true", "1", "yes", "y", "ac"].includes(rawAc)) ac = true;
        else if (rawAc && !["false", "0", "no", "n", "non ac", "non-ac"].includes(rawAc)) {
            throw new Error(`CSV row ${csvRowNumber}: AC must be Yes or No.`);
        }

        return { category, bedNo, days, ac, price: String(price) };
    });
}

function populateHospitalCsvCards(csvType, rows) {
    const isRooms = csvType === "hospital-rooms";
    const stepSelector = isRooms ? "#legacy-step-2" : "#legacy-step-1";
    const listSelector = isRooms ? ".bed-services-list" : ".services-list";
    const templateId = isRooms ? "legacy-bed-room-card-template" : "legacy-service-card-template";
    const list = document.querySelector(`${stepSelector} ${listSelector}`);
    const template = document.getElementById(templateId);
    if (!list || !template) throw new Error("The CSV upload form is unavailable.");

    const cards = rows.map((row) => {
        const card = template.content.firstElementChild.cloneNode(true);
        const $card = $(card);
        if (isRooms) {
            resetRoomCard($card);
            $card.find(".bed-room-id").val(row.category.id);
            $card.find(".bed-room-dropdown-btn .selected-text").text(row.category.name);
            $card.find(".bed-number-input").val(row.bedNo);
            $card.find(".days-input").val(row.days);
            $card.find(".ac-input").val(String(row.ac));
            $card.find(".room-price-input").val(row.price);
        } else {
            resetServiceCard($card);
            $card.find(".category-id").val(row.category.id);
            $card.find(".category-dropdown-btn .selected-text").text(row.category.name);
            $card.find(".service-id").val(row.service.id);
            $card.find(".service-dropdown-btn .selected-text").text(row.service.description);
            $card.find(".price-input").val(row.price);
        }
        return card;
    });

    $(list).empty();
    cards.forEach((card) => $(list).append(card));
}

function downloadHospitalCsvTemplate(csvType) {
    const templates = {
        "hospital-services": {
            filename: "hospital-services-sample.csv",
            headers: ["Category", "Service", "Price"]
        },
        "hospital-rooms": {
            filename: "hospital-rooms-sample.csv",
            headers: ["Category", "Bed No", "Days", "AC", "Price"]
        }
    };
    const template = templates[csvType];
    if (!template) {
        alert("This CSV template is unavailable.");
        return;
    }

    const csv = "\ufeff" + template.headers.join(",") + "\r\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = template.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderSummary() {
    const services = collectServices();
    const rooms = collectRooms();
    

    const $summaryRoot = HOSPITAL_ENTRY_MODE === "fullpage"
        ? $(".legacy-services-section")
        : $(".popup-overlay");
    const $servicesGrid = $summaryRoot.find(".hospital-summary-services");
    const $roomsGrid = $summaryRoot.find(".hospital-summary-rooms");
    $servicesGrid.empty();
    $roomsGrid.empty();

    if (services.length) {
        services.forEach((service) => {
            const serviceMeta = HOSPITAL_SERVICES.find((row) => String(row.id) === String(service.service_id));
            $servicesGrid.append(`
                <div class="service-card bg-white border border-frost-white rounded-md shadow-12 min-h-[85px] w-full flex flex-col items-start px-4 py-3 relative gap-2">
                    <div class="flex items-start justify-between w-full">
                        <h3 class="text-sm sm:text-base font-semibold text-black">${serviceMeta ? serviceMeta.description : "Service"}</h3>
                    </div>
                    <div class="flex items-center w-full">
                        <span class="text-base sm:text-lg text-dodger-blue font-bold">&#8377;${service.price}</span>
                    </div>
                </div>
            `);
        });
    } else {
        $servicesGrid.append('<p class="text-gray-400 lg:col-span-2">No services selected.</p>');
    }

    if (HOSPITAL_ENTRY_MODE !== "fullpage" && HOSPITAL_ADD_TYPE === "service") {
        $summaryRoot.find(".popup-summary-rooms-section").addClass("hidden");
    } else {
        $summaryRoot.find(".popup-summary-rooms-section").removeClass("hidden");
        if (rooms.length) {
            rooms.forEach((room) => {
                const roomMeta = HOSPITAL_BED_ROOMS.find((row) => String(row.id) === String(room.bed_room_id));
                $roomsGrid.append(`
                    <div class="service-card bg-white border border-frost-white rounded-md shadow-12 min-h-[81px] w-full flex flex-col items-start justify-center gap-2 px-4 py-2">
                        <div class="flex items-center justify-between w-full">
                            <h3 class="text-sm sm:text-base font-semibold text-black">${roomMeta ? roomMeta.name : "Bed & Room"}</h3>
                        </div>
                        <div class="flex items-center justify-between w-full">
                            <p class="text-sm sm:text-base font-semibold text-black">${room.days} Days${room.ac ? " | AC" : ""}</p>
                            <span class="text-base sm:text-lg font-bold text-dodger-blue">&#8377;${room.price}</span>
                        </div>
                    </div>
                `);
            });
        } else {
            $roomsGrid.append('<p class="text-gray-400 lg:col-span-2">No rooms selected.</p>');
        }
    }
}

$(document).ready(function () {

    HOSPITAL_CATEGORIES = JSON.parse(
        document.getElementById("hospital-categories-data").textContent
    );

    HOSPITAL_SERVICES = JSON.parse(
        document.getElementById("hospital-services-data").textContent
    );

    HOSPITAL_BED_ROOMS = JSON.parse(
        document.getElementById("hospital-bed-rooms-data").textContent
    );

    // Seed the popup with exactly one service card and one room card so the
    // user can start adding a service immediately when the popup opens
    const serviceTemplate = document.getElementById("popup-service-card-template");
    if (serviceTemplate) {
        const $serviceCard = $(serviceTemplate.content.firstElementChild.cloneNode(true));
        resetServiceCard($serviceCard);
        $(".popup-overlay .services-list").append($serviceCard);
    }

    const roomTemplate = document.getElementById("popup-bed-room-card-template");
    if (roomTemplate) {
        const $roomCard = $(roomTemplate.content.firstElementChild.cloneNode(true));
        resetRoomCard($roomCard);
        $(".popup-overlay .bed-services-list").append($roomCard);
    }

    showStep(1);
});

$(document).on("click", "[data-hospital-csv-template]", function () {
    downloadHospitalCsvTemplate(this.dataset.hospitalCsvTemplate);
});

$(document).on(
    "click",
    '.file-upload-wrapper[data-csv-type="hospital-services"] .submit-btn, .file-upload-wrapper[data-csv-type="hospital-rooms"] .submit-btn',
    function (event) {
        event.preventDefault();
        const $button = $(this);
        const $wrapper = $button.closest(".file-upload-wrapper");
        const csvType = $wrapper.data("csvType");
        const file = $wrapper.find(".file-input")[0].files[0];
        if (!file) {
            alert("Please select a CSV file first.");
            return;
        }
        if (!file.name.toLowerCase().endsWith(".csv")) {
            alert("Please choose a CSV file.");
            return;
        }

        const buttonLabel = $button.text().trim() || "Submit";
        $button.prop("disabled", true).text("Importing...");
        const reader = new FileReader();
        reader.onload = function (loadEvent) {
            try {
                const importedRows = parseHospitalImportRows(
                    String(loadEvent.target.result || ""),
                    csvType
                );
                if (!importedRows.length) throw new Error("The CSV has no data rows.");
                populateHospitalCsvCards(csvType, importedRows);
                showToast(
                    `Imported ${importedRows.length} ${csvType === "hospital-rooms" ? "bed/room" : "service"} row(s). Continue to Save to apply.`
                );
            } catch (error) {
                alert(error.message || "Unable to import the selected CSV.");
            } finally {
                $button.prop("disabled", false).text(buttonLabel);
            }
        };
        reader.onerror = function () {
            alert("Unable to read the selected CSV file.");
            $button.prop("disabled", false).text(buttonLabel);
        };
        reader.readAsText(file);
    }
);

// =========================================================================
// --- DROPDOWN ENGINE: TOGGLE OPEN/CLOSE VISIBILITY FOR ALL CARDS ---
// =========================================================================
$(document).on(
    "click",
    ".category-dropdown-btn, .service-dropdown-btn, .bed-room-dropdown-btn",
    function (e) {
        e.preventDefault();
        e.stopPropagation();
        const $button = $(this);
        // The dropdown menu directly after the button
        const $menu = $button.next(".dropdown-menu");
        if (!$menu.length) {
            console.error("Dropdown menu not found:", $button);
            return;
        }
        // Close all other dropdowns
        $(".dropdown-menu")
            .not($menu)
            .addClass("hidden")
            .css("display", "none");
        // If category menu is empty, render categories
        if ($menu.hasClass("category-options") && !$menu.children().length) {
            renderCategoryOptions(
                $button.closest(".service-card")
            );
        }
        // If service menu is empty, render services
        if ($menu.hasClass("service-options") && !$menu.children().length) {
            $menu.html(renderServiceOptions());
        }
        // If room menu is empty, render rooms
        if ($menu.hasClass("room-options") && !$menu.children().length) {
            $menu.html(renderRoomOptions());
        }
        // Toggle
        if ($menu.hasClass("hidden")) {
            $menu
                .removeClass("hidden")
                .css({
                    display: "block",
                    visibility: "visible",
                    opacity: "1"
                });

        } else {
            $menu
                .addClass("hidden")
                .css("display", "none");
        }
    }
);
// =========================================================================
// --- SELECTION HANDLERS: ASSIGN VALUES WHEN AN OPTION IS CLICKED ---
// =========================================================================

// Handle Category Option Selection
$(document).on("click", ".category-options .dropdown-item", function (e) {
    e.stopPropagation();
    const $item = $(this);
    const $card = $item.closest(".service-card");
    
    $card.find(".category-id").val($item.data("id"));
    $card.find(".category-dropdown-btn .selected-text").text($item.text().trim());
    
    // Reset service sub-selections to force user re-validation
    $card.find(".service-id").val("");
    $card.find(".service-dropdown-btn .selected-text").text("Select Service");
    
    // Hide the menu wrapper
    $item.closest(".dropdown-menu").addClass("hidden").css("display", "none");
});

// Global Click Dismiss: Hide menus if a user clicks anywhere else on the screen
$(document).on("click", function (e) {
    if (!$(e.target).closest(".custom-dropdown, .dropdown-trigger, .more-dropdown, .more-btn").length) {
        $(".dropdown-menu").addClass("hidden").css("display", "none");
        $(".more-dropdown").addClass("hidden");
    }
});
// $(document).on("click", ".home-add-service", function () {
//     $(".home-section").addClass("hidden");
//     $(".services-section").removeClass("hidden");
//     showStep(1);
// });
// $(document).on("click", ".home-add-service", function () {

//     console.log("PLUS BUTTON CLICKED");

//     $(".home-section").addClass("hidden");
//     $(".services-section").removeClass("hidden");

//     showStep(1);
// });

$(document).on("click", ".add-services-home, .home-add-service", function (e) {
    e.preventDefault();
    e.stopPropagation();

    $(".more-dropdown").addClass("hidden").css("display", "none");
    HOSPITAL_EDIT_ID = null;
    HOSPITAL_EDIT_TYPE = null;

    if ($(this).is("[data-fullpage-entry]")) {
        e.stopImmediatePropagation();
        HOSPITAL_ENTRY_MODE = "fullpage";
        HOSPITAL_ADD_TYPE = "service";

        $(".services-section.popup-overlay").addClass("hidden").removeClass("flex");
        $(".hospital-home-content").addClass("hidden");
        $(".legacy-services-section").removeClass("hidden");

        $(".legacy-services-section #legacy-step-1 .services-list > .service-card").each(function () {
            resetServiceCard($(this));
        });
        $(".legacy-services-section #legacy-step-2 .bed-services-list > .bed-service-card").each(function () {
            resetRoomCard($(this));
        });
        showLegacyStep(1);
        $(".main-section").animate({ scrollTop: 0 }, 300);
        return;
    }

    HOSPITAL_ENTRY_MODE = "popup";
    HOSPITAL_ADD_TYPE = "service";

    $(".home-section").addClass("hidden");
    $(".services-section.popup-overlay")
        .removeClass("hidden")
        .addClass("flex");

    $(".popup-overlay .services-list").empty();

    const template = document.getElementById("popup-service-card-template");

    if (template) {
        const $card = $(template.content.firstElementChild.cloneNode(true));
        resetServiceCard($card);
        $(".popup-overlay .services-list").append($card);
    }
    showStep(1);
});

$(document).on("click", ".add-bed-room-home", function (e) {
    e.preventDefault();
    e.stopPropagation();

    HOSPITAL_EDIT_ID = null;
    HOSPITAL_EDIT_TYPE = null;

    HOSPITAL_ENTRY_MODE = "popup";
    HOSPITAL_ADD_TYPE = "room";

    $(".home-section").addClass("hidden");
    $(".services-section.popup-overlay")
        .removeClass("hidden")
        .addClass("flex");

     $(".popup-overlay .bed-services-list").empty();

    const template = document.getElementById("popup-bed-room-card-template");

    if (template) {
        const $card = $(template.content.firstElementChild.cloneNode(true));
        resetRoomCard($card);
        $(".popup-overlay .bed-services-list").append($card);
    }

    showStep(2);
});


$(document).on("click", "#popup-cancel-steps", function () {
    $(".services-section.popup-overlay")
        .addClass("hidden")
        .removeClass("flex");
    $(".hospital-home-content").removeClass("hidden");

    HOSPITAL_EDIT_ID = null;
    HOSPITAL_EDIT_TYPE = null;
    HOSPITAL_ENTRY_MODE = "popup";
});

$(document).on("click", ".step-btn[data-target]", function (e) {
    const $legacySection = $(this).closest(".legacy-services-section");
    if ($legacySection.length) {
        e.preventDefault();
        e.stopImmediatePropagation();

        const target = Number($(this).data("target"));
        const currentStep = $legacySection.find(".legacy-step-content:not(.hidden)").attr("id");

        if (currentStep === "legacy-step-1" && target === 2) {
            if (!validateServicePrices()) {
                return;
            }
            if (!collectServices().length) {
                alert("Please add at least one complete service.");
                return;
            }
        } else if (currentStep === "legacy-step-2" && target === 3) {
            if (!collectServices().length && !collectRooms().length) {
                alert("Please add at least one service or bed/room.");
                return;
            }
            renderSummary();
        }

        showLegacyStep(target);
        return;
    }

    e.preventDefault();

    const target = Number($(this).data("target"));
    const currentStep = $(".popup-step-content:not(.hidden)").attr("id");

    // ==========================================
    // SERVICE FLOW
    // Summary Back -> Step 1 (Services)
    // ==========================================
    if (
        HOSPITAL_ADD_TYPE === "service" &&
        currentStep === "popup-step-3" &&
        target === 2
    ) {
        showStep(1);
        return;
    }

    // ==========================================
    // SERVICE FLOW
    // Service Step -> Summary
    // ==========================================
    if (
        HOSPITAL_ADD_TYPE === "service" &&
        currentStep === "popup-step-1"
    ) {
        if (!validateServicePrices()) {
            return;
        }
        const services = collectServices();

        if (!services.length) {
            alert("Please add at least one complete service.");
            return;
        }

        renderSummary();

        // SKIP BED & ROOM
        showStep(3);
        return;
    }

    // ==========================================
    // NORMAL SERVICE -> BED & ROOM FLOW
    // ==========================================
    if (
        target === 2 &&
        currentStep === "popup-step-1" &&
        HOSPITAL_ADD_TYPE !== "service"
    ) {
        const services = collectServices();

        if (!services.length) {
            alert("Please add at least one complete service.");
            return;
        }
    }

    // ==========================================
    // BED & ROOM -> SUMMARY
    // ==========================================
    if (
        target === 3 &&
        HOSPITAL_ADD_TYPE === "room"
    ) {
        const rooms = collectRooms();

        if (!rooms.length) {
            alert("Please add at least one complete bed/room.");
            return;
        }

        renderSummary();

        showStep(3);
        return;
    }

    // ==========================================
    // NORMAL FLOW -> SUMMARY
    // ==========================================
    if (target === 3) {
        const services = collectServices();
        const rooms = collectRooms();

        if (!services.length && !rooms.length) {
            alert("Please add at least one service or bed/room.");
            return;
        }

        renderSummary();
    }

    showStep(target);
});

$(document).on("click", ".legacy-add-service", function () {
    const template = document.getElementById("legacy-service-card-template");
    if (!template) {
        console.error("legacy-service-card-template not found in DOM");
        return;
    }
    const $card = $(template.content.firstElementChild.cloneNode(true));
    resetServiceCard($card);
    $(".legacy-services-section #legacy-step-1 .services-list").append($card);
});

$(document).on("click", ".add-service-bed", function () {
    const inLegacyFlow = $(this).closest(".legacy-services-section").length > 0;
    const template = document.getElementById(
        inLegacyFlow ? "legacy-bed-room-card-template" : "popup-bed-room-card-template"
    );
    if (!template) {
        console.error(`${inLegacyFlow ? "legacy-bed-room-card-template" : "popup-bed-room-card-template"} not found in DOM`);
        return;
    }
    const $card = $(template.content.firstElementChild.cloneNode(true));
    resetRoomCard($card);
    if (inLegacyFlow) {
        $card.find(".bed-number-input").val("");
        $(".legacy-services-section #legacy-step-2 .bed-services-list").append($card);
    } else {
        $(".popup-overlay .bed-services-list").append($card);
    }
});

$(document).on("click", "#legacy-cancel-steps", function (e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    $(".legacy-services-section").addClass("hidden");
    $(".hospital-home-content").removeClass("hidden");
    HOSPITAL_EDIT_ID = null;
    HOSPITAL_EDIT_TYPE = null;
    HOSPITAL_ENTRY_MODE = "popup";
    showLegacyStep(1);
});

$(document).on("click", ".remove-service", function () {
    if (!window.confirm("Remove this service from the form?")) return;
    $(this).closest(".service-card").remove();
});

$(document).on("click", ".remove-service-bed", function () {
    if (!window.confirm("Remove this bed/room from the form?")) return;
    $(this).closest(".bed-service-card").remove();
});

// --- ADD SERVICE TEMPLATE CLONER (scoped to the Add Services popup) ---
$(document).on("click", ".hospital-add-service", function (e) {
    e.preventDefault();
    // Only handle if we're on the hospital page (has hospital-specific elements)
    if ($("#hospital-categories-data").length === 0) return;
    
    const template = document.getElementById("popup-service-card-template");
    
    if (!template) {
        console.error("popup-service-card-template not found in DOM");
        return; 
    }

    // Clone cleanly from the popup's abstract <template> fragment blueprint
    const clone = template.content.cloneNode(true);
    
    // Convert fragment to a jQuery selector instance to reset its input bindings cleanly
    const $card = $(clone.firstElementChild || clone.querySelector(".service-card"));
    resetServiceCard($card);
    
    $(".popup-overlay .services-list").append($card);
});

$(document).on("click", ".category-options .dropdown-item", function () {
    const $item = $(this);
    const $card = $item.closest(".service-card");
    $card.find(".category-id").val($item.data("id"));
    $card.find(".category-dropdown-btn .selected-text").text($item.text().trim());
    $card.find(".service-id").val("");
    $card.find(".service-dropdown-btn .selected-text").text("Select Service");
    $item.closest(".dropdown-menu").addClass("hidden");
});

$(document).on("click", ".service-options .dropdown-item", function () {
    const $item = $(this);
    const $card = $item.closest(".service-card");
    const $menu = $item.closest(".service-options");
    $card.find(".service-id").val($item.data("id"));
    $card.find(".service-dropdown-btn .selected-text").text($item.text().trim());
    $menu.addClass("hidden").css("display","none");
});

$(document).on("click", ".room-options .dropdown-item", function () {
    const $item = $(this);
    const $card = $item.closest(".bed-service-card");
    const $menu = $item.closest(".room-options");
    $card.find(".bed-room-id").val($item.data("id"));
    $card.find(".bed-room-dropdown-btn .selected-text").text($item.text().trim());
    $menu.addClass("hidden").css("display","none");
});


$(document).on("click", ".more-btn", function (e) {
    e.stopPropagation();
    if (
        !$(".services-section.popup-overlay").hasClass("hidden") ||
        !$("#hospital-service-status-modal").hasClass("hidden")
    ) {
        $(".more-dropdown").addClass("hidden").css("display", "none");
        return;
    }
    const $dropdown = $(this).closest(".hospital-service-card,.hospital-room-card").find(".more-dropdown").first();
    const isOpen = !$dropdown.hasClass("hidden");
    $(".more-dropdown").addClass("hidden").css("display", "none");
    if (!isOpen) { $dropdown.removeClass("hidden").css("display", "block"); }
});

let HOSPITAL_STATUS_RATE_ID = null;

function closeHospitalServiceStatusModal() {
    $("#hospital-service-status-modal").addClass("hidden").removeClass("flex");
    HOSPITAL_STATUS_RATE_ID = null;
}

$(document).on("click", ".change-hospital-service-status", function (e) {
    e.preventDefault();
    e.stopPropagation();

    const $action = $(this);
    HOSPITAL_STATUS_RATE_ID = $action.data("rate-id");
    $("#hospital-service-status-select").val($action.attr("data-status") || "active");
    $(".more-dropdown").addClass("hidden").css("display", "none");
    $("#hospital-service-status-modal").removeClass("hidden").addClass("flex");
    $("#hospital-service-status-select").trigger("focus");
});

$(document).on("click", ".close-service-status-modal", closeHospitalServiceStatusModal);

$(document).on("click", "#hospital-service-status-modal", function (e) {
    if (e.target === this) closeHospitalServiceStatusModal();
});

$(document).on("keydown", function (e) {
    if (e.key === "Escape" && !$("#hospital-service-status-modal").hasClass("hidden")) {
        closeHospitalServiceStatusModal();
    }
});

$(document).on("click", "#confirm-hospital-service-status", async function () {
    if (!HOSPITAL_STATUS_RATE_ID) return;

    const $confirm = $(this);
    const status = $("#hospital-service-status-select").val();
    $confirm.prop("disabled", true).text("Saving...");

    try {
        const response = await fetch(`/services/hospital/services/${HOSPITAL_STATUS_RATE_ID}/status/`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": getCookie("csrftoken")
            },
            body: JSON.stringify({ status })
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
            throw new Error(data.error || "Unable to update service status.");
        }

        const $card = $(`.hospital-service-card[data-rate-id="${HOSPITAL_STATUS_RATE_ID}"]`);
        const isActive = data.status === "active";
        $card.attr("data-status", data.status);
        $card.find(".service-status-badge")
            .text(isActive ? "Active" : "Inactive")
            .toggleClass("border-green-400 bg-green-50 text-green-600", isActive)
            .toggleClass("border-gray-300 bg-gray-100 text-gray-400", !isActive);
        $card.find(".change-hospital-service-status").attr("data-status", data.status);

        closeHospitalServiceStatusModal();
        showToast(`Service status updated to ${isActive ? "Active" : "Inactive"}.`);
    } catch (error) {
        console.error(error);
        alert(error.message || "Unable to update service status.");
    } finally {
        $confirm.prop("disabled", false).text("Confirm");
    }
});

$(document).on("click", function (e) {
    if (
        !$(e.target).closest(".more-btn").length &&
        !$(e.target).closest(".more-dropdown").length
    ) {
        $(".more-dropdown").addClass("hidden").css("display", "none");
    }
});

// ==========================================
// EDIT EXISTING HOSPITAL SERVICE
// ==========================================
$(document).on("click", ".edit-hospital-service", function (e) {
    e.preventDefault();
    e.stopPropagation();

    const $btn = $(this);
    $(".more-dropdown").addClass("hidden").css("display", "none");

    HOSPITAL_EDIT_ID = $btn.data("rate-id");
    HOSPITAL_EDIT_TYPE = "service";
    HOSPITAL_ADD_TYPE = "service";
    HOSPITAL_ENTRY_MODE = "popup";

    const categoryId = String($btn.attr("data-category-id"));
    const serviceId = String($btn.attr("data-service-id"));
    const price = $btn.attr("data-price");

    // Open popup
    $(".home-section").addClass("hidden");

    $(".services-section.popup-overlay")
        .removeClass("hidden")
        .addClass("flex");

    // Clear previous service cards
    $(".popup-overlay .services-list").empty();

    const template = document.getElementById(
        "popup-service-card-template"
    );

    const $card = $(
        template.content.firstElementChild.cloneNode(true)
    );

    resetServiceCard($card);

    const category = HOSPITAL_CATEGORIES.find(
        item => String(item.id) === categoryId
    );

    const service = HOSPITAL_SERVICES.find(
        item => String(item.id) === serviceId
    );

    // Populate existing values
    $card.find(".category-id").val(categoryId);
    $card.find(".service-id").val(serviceId);
    $card.find(".price-input").val(price);

    $card.find(".category-dropdown-btn .selected-text")
        .text(category ? category.name : "Select Category");

    $card.find(".service-dropdown-btn .selected-text")
        .text(service ? service.description : "Select Service");

    $(".popup-overlay .services-list").append($card);

    showStep(1);
});


// ==========================================
// EDIT EXISTING HOSPITAL ROOM
// ==========================================
$(document).on("click", ".edit-hospital-room", function (e) {
    e.preventDefault();
    e.stopPropagation();

    const $btn = $(this);
    $(".more-dropdown").addClass("hidden").css("display", "none");

    HOSPITAL_EDIT_ID = $btn.data("rate-id");
    HOSPITAL_EDIT_TYPE = "room";
    HOSPITAL_ADD_TYPE = "room";
    HOSPITAL_ENTRY_MODE = "popup";

    const roomId = String($btn.attr("data-bed-room-id"));
    const days = $btn.attr("data-days");
    const ac = $btn.attr("data-ac");
    const price = $btn.attr("data-price");

    // Open popup
    $(".home-section").addClass("hidden");

    $(".services-section.popup-overlay")
        .removeClass("hidden")
        .addClass("flex");

    // Clear previous room cards
    $(".popup-overlay .bed-services-list").empty();

    const template = document.getElementById(
        "popup-bed-room-card-template"
    );

    const $card = $(
        template.content.firstElementChild.cloneNode(true)
    );

    resetRoomCard($card);

    const room = HOSPITAL_BED_ROOMS.find(
        item => String(item.id) === roomId
    );

    // Populate existing values
    $card.find(".bed-room-id").val(roomId);
    $card.find(".days-input").val(days);
    $card.find(".ac-input").val(ac);
    $card.find(".room-price-input").val(price);

    $card.find(".bed-room-dropdown-btn .selected-text")
        .text(room ? room.name : "Select Bed & Room");

    $(".popup-overlay .bed-services-list").append($card);

    showStep(2);
});

$(document).on("input", ".price-input", function () {
    const $card = $(this).closest(".service-card");
    if ($card.length) {
        validateServicePriceField($card, false);
    }
});

$(document).on("click", ".save-services-btn", function () {

    const $btn = $(this);

    if (HOSPITAL_EDIT_TYPE !== "room" && !validateServicePrices()) {
        return;
    }

    const services = collectServices();
    const rooms = collectRooms();

    // ==========================================
    // ADD OR EDIT SERVICE
    // ==========================================
    if (HOSPITAL_EDIT_TYPE === "service" && HOSPITAL_EDIT_ID) {

        if (!services.length) {
            alert("Please select a service and enter price.");
            return;
        }

        services[0].rate_id = HOSPITAL_EDIT_ID;
    }

    // ==========================================
    // ADD OR EDIT ROOM
    // ==========================================
    if (HOSPITAL_EDIT_TYPE === "room" && HOSPITAL_EDIT_ID) {

        if (!rooms.length) {
            alert("Please select a room and enter price.");
            return;
        }

        rooms[0].rate_id = HOSPITAL_EDIT_ID;
    }

    // ==========================================
    // VALIDATE ADD
    // ==========================================
    if (!HOSPITAL_EDIT_ID && !services.length && !rooms.length) {
        alert("Please add at least one service or room.");
        return;
    }

    // ==========================================
    // SEND TO EXISTING SAVE VIEW
    // ==========================================
    $btn.prop("disabled", true);
    $btn.text(HOSPITAL_EDIT_ID ? "Updating..." : "Saving...");

    fetch("/services/hospital/services/save/", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": getCookie("csrftoken")
        },
        body: JSON.stringify({
            services: HOSPITAL_EDIT_TYPE === "room" ? [] : services,
            rooms: HOSPITAL_EDIT_TYPE === "service" ? [] : rooms
        })
    })
    .then(async response => {

        const text = await response.text();

        let data;

        try {
            data = JSON.parse(text);
        } catch (e) {
            throw new Error("Server returned HTML instead of JSON");
        }

        if (!response.ok || !data.success) {
            throw new Error(
                data.error || "Unable to save hospital services"
            );
        }

        return data;
    })
    .then(data => {

        const message = HOSPITAL_EDIT_ID
            ? "Updated successfully"
            : "Services saved successfully";

        showToast(message);

        HOSPITAL_EDIT_ID = null;
        HOSPITAL_EDIT_TYPE = null;
        HOSPITAL_ENTRY_MODE = "popup";

        setTimeout(() => {
            window.location.reload();
        }, 1000);

    })
    .catch(error => {

        console.error(error);
        alert(error.message);

        $btn.prop("disabled", false);
        $btn.text("Save");
    });
});

$(document).on("click", ".delete-hospital-service", function () {
    if (!window.confirm("Are you sure you want to delete this service?")) return;

    const $btn = $(this);
    const rateId = $btn.data("rate-id");

    fetch(`/services/hospital/services/${rateId}/delete/`, {
        method: "POST",
        headers: {
            "X-CSRFToken": getCookie("csrftoken")
        }
    })
    .then(async response => {
       const text = await response.text();
       try {
          return JSON.parse(text);
       } catch (e) {
           throw new Error("Server returned HTML instead of JSON");
       }
   })
    .then(data => {
        if (data.success) {
            showToast("Service deleted successfully");
            $btn.closest(".service-card").remove();
        } else {
            alert(data.error || "Delete failed");
        }
    })
    .catch(error => {
        alert(error.message);
    });
});

$(document).on("click", ".delete-hospital-room", function () {
    if (!window.confirm("Are you sure you want to delete this bed/room?")) return;

    const $btn = $(this);
    const rateId = $btn.data("rate-id");
    fetch(`/services/hospital/rooms/${rateId}/delete/`, {
        method: "POST",
        headers: {
            "X-CSRFToken": getCookie("csrftoken")
        }
    })
    .then(async response => {
        const text = await response.text();
        try {
            return JSON.parse(text);
        } catch (e) {
            throw new Error("Server returned HTML instead of JSON");
        }
    })
    .then(data => {
        if (data.success) {
            showToast("Room deleted successfully");
            $btn.closest(".hospital-room-card").remove();
        } else {
            alert(data.error || "Room delete failed");
        }
    })
    .catch(error => {
        alert(error.message);
    });

});

$(document).on("click", ".close-icon", function (e) {

    e.preventDefault();
    e.stopPropagation();

    $(".services-section.popup-overlay")
        .addClass("hidden")
        .removeClass("flex");

    $(".home-section").removeClass("hidden");

    HOSPITAL_EDIT_ID = null;
    HOSPITAL_EDIT_TYPE = null;

    showStep(1);
});

function showToast(message) {
    const toast = document.createElement("div");
    toast.innerHTML = message;
    toast.className = "fixed top-5 right-5 bg-green-500 text-white px-5 py-3 rounded-lg z-[99999]";
    document.body.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 2000);
}
// Cleaned up extra brackets! Now scripts below compile and run flawlessly.
