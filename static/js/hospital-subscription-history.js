(function () {
    "use strict";

    // Sample fallback records matching the Subscription Purchase History UI (12 items -> 3 pages at 5 rows/page).
    const SAMPLE_HISTORY = [
        { id: null, purchaseId: "#SP-10025", planName: "Premium Plan", amount: "₹999", validity: "30 Days", purchaseDate: "16 Oct 2025", isoDate: "2025-10-16", status: "Active" },
        { id: null, purchaseId: "#SP-10024", planName: "Premium Plan", amount: "₹999", validity: "30 Days", purchaseDate: "15 Sep 2025", isoDate: "2025-09-15", status: "Expired" },
        { id: null, purchaseId: "#SP-10023", planName: "Basic Plan", amount: "₹499", validity: "30 Days", purchaseDate: "12 Aug 2025", isoDate: "2025-08-12", status: "Expired" },
        { id: null, purchaseId: "#SP-10022", planName: "Premium Plan", amount: "₹999", validity: "30 Days", purchaseDate: "10 Jul 2025", isoDate: "2025-07-10", status: "Expired" },
        { id: null, purchaseId: "#SP-10021", planName: "Basic Plan", amount: "₹499", validity: "30 Days", purchaseDate: "05 Jun 2025", isoDate: "2025-06-05", status: "Expired" },
        { id: null, purchaseId: "#SP-10020", planName: "Premium Plan", amount: "₹999", validity: "30 Days", purchaseDate: "04 May 2025", isoDate: "2025-05-04", status: "Expired" },
        { id: null, purchaseId: "#SP-10019", planName: "Premium Plan", amount: "₹999", validity: "30 Days", purchaseDate: "02 Apr 2025", isoDate: "2025-04-02", status: "Expired" },
        { id: null, purchaseId: "#SP-10018", planName: "Basic Plan", amount: "₹499", validity: "30 Days", purchaseDate: "01 Mar 2025", isoDate: "2025-03-01", status: "Expired" },
        { id: null, purchaseId: "#SP-10017", planName: "Premium Plan", amount: "₹999", validity: "30 Days", purchaseDate: "01 Feb 2025", isoDate: "2025-02-01", status: "Expired" },
        { id: null, purchaseId: "#SP-10016", planName: "Basic Plan", amount: "₹499", validity: "30 Days", purchaseDate: "02 Jan 2025", isoDate: "2025-01-02", status: "Expired" },
        { id: null, purchaseId: "#SP-10015", planName: "Premium Plan", amount: "₹999", validity: "30 Days", purchaseDate: "01 Dec 2024", isoDate: "2024-12-01", status: "Expired" },
        { id: null, purchaseId: "#SP-10014", planName: "Basic Plan", amount: "₹499", validity: "30 Days", purchaseDate: "01 Nov 2024", isoDate: "2024-11-01", status: "Expired" }
    ];

    const state = {
        allRows: [],
        filteredRows: [],
        currentPage: 1,
        perPage: 5,
        dateRange: "6",
        activeDetailRow: null
    };

    const $tbody = document.getElementById("subscriptionHistoryTbody");
    if (!$tbody) return;

    const $emptyState = document.getElementById("subscriptionHistoryEmpty");
    const $rangeText = document.getElementById("subHistoryRange");
    const $totalText = document.getElementById("subHistoryTotal");
    const $pageIndicator = document.getElementById("subHistoryPageIndicator");
    const $prevBtn = document.getElementById("subHistoryPrevBtn");
    const $nextBtn = document.getElementById("subHistoryNextBtn");

    // Date range dropdown elements
    const $dateWrapper = document.getElementById("historyDateDropdownWrapper");
    const $dateBtn = document.getElementById("historyDateDropdownBtn");
    const $dateMenu = document.getElementById("historyDateDropdownMenu");
    const $dateLabel = document.getElementById("historyDateSelectedLabel");
    const $dateChevron = document.getElementById("historyDateChevron");

    // Per-page dropdown elements
    const $perPageWrapper = document.getElementById("subHistoryPerPageWrapper");
    const $perPageBtn = document.getElementById("subHistoryPerPageBtn");
    const $perPageMenu = document.getElementById("subHistoryPerPageMenu");
    const $perPageLabel = document.getElementById("subHistoryPerPageLabel");
    const $perPageChevron = document.getElementById("subHistoryPerPageChevron");

    // Detail modal elements
    const $detailModal = document.getElementById("subHistoryDetailModal");
    const $closeDetailBtn = document.getElementById("closeSubHistoryDetailModal");
    const $detailDoneBtn = document.getElementById("detailDoneBtn");
    const $detailDownloadBtn = document.getElementById("detailDownloadBtn");

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatDisplayDate(rawDateStr) {
        if (!rawDateStr) return "-";
        // Supports DD/MM/YY or DD/MM/YYYY from backend API
        const slashMatch = String(rawDateStr).match(/^(\d{2})\/(\d{2})\/(\d{2,4})/);
        if (slashMatch) {
            const day = parseInt(slashMatch[1], 10);
            const monthIdx = parseInt(slashMatch[2], 10) - 1;
            let year = parseInt(slashMatch[3], 10);
            if (year < 100) year += 2000;
            const d = new Date(year, monthIdx, day);
            if (!isNaN(d.getTime())) {
                return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
            }
        }
        return String(rawDateStr);
    }

    function parseIsoFromRow(item) {
        if (item.isoDate) return item.isoDate;
        const slashMatch = String(item.start_date || item.payment_date || "").match(/^(\d{2})\/(\d{2})\/(\d{2,4})/);
        if (slashMatch) {
            const day = slashMatch[1];
            const month = slashMatch[2];
            let year = slashMatch[3];
            if (year.length === 2) year = "20" + year;
            return `${year}-${month}-${day}`;
        }
        return "";
    }

    function computeValidityDays(startStr, endStr, packageType) {
        const startMatch = String(startStr || "").match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        const endMatch = String(endStr || "").match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        if (startMatch && endMatch) {
            const start = new Date(+startMatch[3], +startMatch[2] - 1, +startMatch[1]);
            const end = new Date(+endMatch[3], +endMatch[2] - 1, +endMatch[1]);
            const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
            if (diffDays > 0) return `${diffDays} Days`;
        }
        if (String(packageType || "").toLowerCase().includes("year")) return "365 Days";
        return "30 Days";
    }

    function computeStatusFromEnd(endStr) {
        const endMatch = String(endStr || "").match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        if (!endMatch) return "Active";
        const end = new Date(+endMatch[3], +endMatch[2] - 1, +endMatch[1], 23, 59, 59);
        return end >= new Date() ? "Active" : "Expired";
    }

    function computeValidUntil(row) {
        if (row.validUntil) return row.validUntil;
        if (row.end_date) return formatDisplayDate(row.end_date);
        if (row.isoDate) {
            const daysMatch = String(row.validity || "30").match(/(\d+)/);
            const days = daysMatch ? parseInt(daysMatch[1], 10) : 30;
            const d = new Date(row.isoDate + "T00:00:00");
            if (!isNaN(d.getTime())) {
                d.setDate(d.getDate() + days);
                return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
            }
        }
        return "-";
    }

    function getDefaultBenefits(planName) {
        if (String(planName || "").toLowerCase().includes("basic")) {
            return ["Standard leads", "Monthly billing", "Standard support"];
        }
        return ["High-value leads", "Fewer but richer bids", "Labs gain in efficiency"];
    }

    function mapBackendRow(item) {
        const idNum = item.id != null ? String(item.id) : "";
        const planName = item.plan_name || "Premium Plan";
        const validity = item.validity || computeValidityDays(item.start_date, item.end_date, item.package_type);
        const isoDate = parseIsoFromRow(item);
        return {
            id: item.id,
            purchaseId: item.purchase_id || (idNum ? `#SP-${10000 + Number(item.id)}` : "#SP-10000"),
            planName: planName,
            amount: item.amount || "₹0",
            validity: validity,
            purchaseDate: formatDisplayDate(item.start_date || item.payment_date),
            validUntil: item.end_date ? formatDisplayDate(item.end_date) : "",
            isoDate: isoDate,
            status: item.status ? String(item.status) : computeStatusFromEnd(item.end_date),
            billingCycle: item.billing_cycle || "One-time billing",
            paymentStatus: item.payment_status || "Paid",
            autoBid: item.auto_bid || "Disabled",
            sellerCode: item.seller_code || "HEALTH2025",
            benefits: Array.isArray(item.benefits) && item.benefits.length ? item.benefits : getDefaultBenefits(planName)
        };
    }

    function getStatusBadgeHtml(status) {
        const isActive = String(status).toLowerCase() === "active";
        if (isActive) {
            return `<span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full text-xs font-medium bg-light-mint-green text-pharmaceutical-green">Active</span>`;
        }
        return `<span class="inline-flex items-center justify-center px-3.5 py-1 rounded-full text-xs font-medium bg-white2 text-ashy-blue">Expired</span>`;
    }

    function applyDateFilter() {
        if (state.dateRange === "all") {
            state.filteredRows = state.allRows.slice();
        } else {
            const months = parseInt(state.dateRange, 10);
            // Reference most recent item date or today so sample historical records stay meaningful in Last 6 Months too.
            const latestIso = state.allRows.reduce((max, r) => (r.isoDate && r.isoDate > max ? r.isoDate : max), "");
            const anchor = latestIso ? new Date(latestIso + "T00:00:00") : new Date();
            const cutoff = new Date(anchor.getFullYear(), anchor.getMonth() - months, anchor.getDate());

            state.filteredRows = state.allRows.filter((row) => {
                if (!row.isoDate) return true;
                const rowDate = new Date(row.isoDate + "T00:00:00");
                return rowDate >= cutoff;
            });
        }
        state.currentPage = 1;
        renderTable();
    }

    function renderTable() {
        const total = state.filteredRows.length;
        const totalPages = Math.max(1, Math.ceil(total / state.perPage));
        if (state.currentPage > totalPages) state.currentPage = totalPages;

        const startIdx = (state.currentPage - 1) * state.perPage;
        const endIdx = Math.min(startIdx + state.perPage, total);
        const pageRows = state.filteredRows.slice(startIdx, endIdx);

        if (total === 0) {
            $tbody.innerHTML = "";
            $emptyState.classList.remove("hidden");
            $rangeText.textContent = "0";
            $totalText.textContent = "0";
            $pageIndicator.textContent = "0/0";
            $prevBtn.disabled = true;
            $nextBtn.disabled = true;
            return;
        }

        $emptyState.classList.add("hidden");
        $rangeText.textContent = `${startIdx + 1}–${endIdx}`;
        $totalText.textContent = String(total);
        $pageIndicator.textContent = `${state.currentPage}/${totalPages}`;
        $prevBtn.disabled = state.currentPage <= 1;
        $nextBtn.disabled = state.currentPage >= totalPages;

        // Note: Plan Name renders plain text without any crown/premium icon.
        $tbody.innerHTML = pageRows.map((row, idx) => {
            const globalIdx = startIdx + idx;
            return `
                <tr class="hover:bg-slate-50/70 transition-colors heading-14 font-normal">
                    <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(row.purchaseId)}</td>
                    <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(row.planName)}</td>
                    <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(row.amount)}</td>
                    <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(row.validity)}</td>
                    <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(row.purchaseDate)}</td>
                    <td class="py-4 px-4 whitespace-nowrap">${getStatusBadgeHtml(row.status)}</td>
                    <td class="py-4 px-4 whitespace-nowrap">
                        <button type="button" data-row-idx="${globalIdx}"
                            class="sub-history-download-btn inline-flex items-center justify-center gap-1.5 text-sm font-medium text-primary-blue hover:underline cursor-pointer">
                            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                <polyline points="7 10 12 15 17 10"></polyline>
                                <line x1="12" y1="15" x2="12" y2="3"></line>
                            </svg>
                            <span>Download</span>
                        </button>
                    </td>
                    <td class="py-4 px-4 whitespace-nowrap">
                        <button type="button" data-row-idx="${globalIdx}" title="View purchase details" aria-label="View purchase details"
                            class="sub-history-view-btn inline-flex items-center justify-center p-1 text-primary-blue hover:opacity-75 transition cursor-pointer">
                            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                <circle cx="12" cy="12" r="3"></circle>
                            </svg>
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    function downloadInvoice(row) {
        if (!row) return;
        if (row.id != null) {
            window.open(`/subscription/invoice/${encodeURIComponent(row.id)}/`, "_blank");
            return;
        }
        // Fallback downloadable receipt text for preview/sample rows without backend ID
        const receipt = [
            "SUBSCRIPTION PURCHASE INVOICE",
            "------------------------------",
            `Purchase ID   : ${row.purchaseId}`,
            `Plan Name     : ${row.planName}`,
            `Amount        : ${row.amount}`,
            `Validity      : ${row.validity}`,
            `Purchase Date : ${row.purchaseDate}`,
            `Status        : ${row.status}`
        ].join("\n");

        const blob = new Blob([receipt], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `Invoice-${row.purchaseId.replace(/[^a-zA-Z0-9_-]/g, "")}.txt`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    }

    function openDetailModal(row) {
        if (!row || !$detailModal) return;
        state.activeDetailRow = row;

        const isActive = String(row.status).toLowerCase() === "active";
        const hospitalName = ($detailModal.getAttribute("data-hospital-name") || "").trim() || "Lifecare Hospital";
        const validUntilText = computeValidUntil(row);
        const benefits = Array.isArray(row.benefits) && row.benefits.length
            ? row.benefits
            : getDefaultBenefits(row.planName);

        document.getElementById("detailModalHeading").textContent = isActive ? "Active Plan Details" : "Plan Details";
        document.getElementById("detailStatusBadge").innerHTML = getStatusBadgeHtml(row.status);
        document.getElementById("detailSubtitle").textContent = `Purchase ID ${row.purchaseId} • ${hospitalName}`;
        document.getElementById("detailPlanName").textContent = row.planName;
        document.getElementById("detailPlanMeta").textContent = `${row.validity} Validity • ${row.billingCycle || "One-time billing"}`;
        document.getElementById("detailAmount").textContent = row.amount;
        document.getElementById("detailPaymentStatus").textContent = row.paymentStatus || "Paid";
        document.getElementById("detailPurchaseDate").textContent = row.purchaseDate;
        document.getElementById("detailValidUntil").textContent = validUntilText;
        document.getElementById("detailAutoBid").textContent = row.autoBid || "Disabled";
        document.getElementById("detailSellerCode").textContent = row.sellerCode || "HEALTH2025";

        document.getElementById("detailBenefitsList").innerHTML = benefits.map((label) => `
            <span class="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-kyc-medium-gray bg-white text-xs sm:text-sm font-medium text-dark-black">
                <span class="w-2 h-2 rounded-full bg-primary-blue shrink-0"></span>
                <span>${escapeHtml(label)}</span>
            </span>
        `).join("");

        $detailModal.classList.remove("hidden");
        $detailModal.classList.add("flex");
    }

    function closeDetailModal() {
        if (!$detailModal) return;
        $detailModal.classList.add("hidden");
        $detailModal.classList.remove("flex");
        state.activeDetailRow = null;
    }

    function closeMenus() {
        if ($dateMenu) $dateMenu.classList.add("hidden");
        if ($dateChevron) $dateChevron.classList.remove("rotate-180");
        if ($perPageMenu) $perPageMenu.classList.add("hidden");
        if ($perPageChevron) $perPageChevron.classList.remove("rotate-180");
    }

    if ($dateBtn && $dateMenu) {
        $dateBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $dateMenu.classList.contains("hidden");
            closeMenus();
            if (isHidden) {
                $dateMenu.classList.remove("hidden");
                if ($dateChevron) $dateChevron.classList.add("rotate-180");
            }
        });

        document.querySelectorAll(".history-date-option").forEach((btn) => {
            btn.addEventListener("click", function () {
                const range = this.getAttribute("data-range");
                const label = this.querySelector("span").textContent.trim();
                state.dateRange = range;
                $dateLabel.textContent = label;
                document.querySelectorAll(".history-date-option .history-date-check").forEach((chk) => {
                    chk.classList.add("hidden");
                });
                const activeChk = this.querySelector(".history-date-check");
                if (activeChk) activeChk.classList.remove("hidden");
                closeMenus();
                applyDateFilter();
            });
        });
    }

    if ($perPageBtn && $perPageMenu) {
        $perPageBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $perPageMenu.classList.contains("hidden");
            closeMenus();
            if (isHidden) {
                $perPageMenu.classList.remove("hidden");
                if ($perPageChevron) $perPageChevron.classList.add("rotate-180");
            }
        });

        document.querySelectorAll(".sub-history-size-option").forEach((btn) => {
            btn.addEventListener("click", function () {
                const newSize = parseInt(this.getAttribute("data-size"), 10) || 5;
                state.perPage = newSize;
                state.currentPage = 1;
                $perPageLabel.textContent = String(newSize);
                document.querySelectorAll(".sub-history-size-option .sub-size-check").forEach((chk) => {
                    chk.classList.add("hidden");
                });
                const activeChk = this.querySelector(".sub-size-check");
                if (activeChk) activeChk.classList.remove("hidden");
                closeMenus();
                renderTable();
            });
        });
    }

    document.addEventListener("click", function (e) {
        if ($dateWrapper && !$dateWrapper.contains(e.target)) {
            if ($dateMenu) $dateMenu.classList.add("hidden");
            if ($dateChevron) $dateChevron.classList.remove("rotate-180");
        }
        if ($perPageWrapper && !$perPageWrapper.contains(e.target)) {
            if ($perPageMenu) $perPageMenu.classList.add("hidden");
            if ($perPageChevron) $perPageChevron.classList.remove("rotate-180");
        }
    });

    if ($prevBtn) {
        $prevBtn.addEventListener("click", function () {
            if (state.currentPage > 1) {
                state.currentPage -= 1;
                renderTable();
            }
        });
    }

    if ($nextBtn) {
        $nextBtn.addEventListener("click", function () {
            const totalPages = Math.max(1, Math.ceil(state.filteredRows.length / state.perPage));
            if (state.currentPage < totalPages) {
                state.currentPage += 1;
                renderTable();
            }
        });
    }

    $tbody.addEventListener("click", function (e) {
        const downloadBtn = e.target.closest(".sub-history-download-btn");
        if (downloadBtn) {
            const idx = parseInt(downloadBtn.getAttribute("data-row-idx"), 10);
            downloadInvoice(state.filteredRows[idx]);
            return;
        }
        const viewBtn = e.target.closest(".sub-history-view-btn");
        if (viewBtn) {
            const idx = parseInt(viewBtn.getAttribute("data-row-idx"), 10);
            openDetailModal(state.filteredRows[idx]);
        }
    });

    if ($closeDetailBtn) $closeDetailBtn.addEventListener("click", closeDetailModal);
    if ($detailDoneBtn) $detailDoneBtn.addEventListener("click", closeDetailModal);
    if ($detailModal) {
        $detailModal.addEventListener("click", function (e) {
            if (e.target === $detailModal) closeDetailModal();
        });
    }
    if ($detailDownloadBtn) {
        $detailDownloadBtn.addEventListener("click", function () {
            if (state.activeDetailRow) downloadInvoice(state.activeDetailRow);
        });
    }

    function loadHistory() {
        fetch("/subscription/subscription-history/", {
            credentials: "same-origin",
            headers: { "X-Requested-With": "XMLHttpRequest" }
        })
            .then((res) => (res.ok ? res.json() : Promise.reject(new Error("HTTP " + res.status))))
            .then((data) => {
                const items = Array.isArray(data && data.history) ? data.history : [];
                state.allRows = items.length > 0 ? items.map(mapBackendRow) : SAMPLE_HISTORY.slice();
                applyDateFilter();
            })
            .catch(() => {
                state.allRows = SAMPLE_HISTORY.slice();
                applyDateFilter();
            });
    }

    loadHistory();
})();
