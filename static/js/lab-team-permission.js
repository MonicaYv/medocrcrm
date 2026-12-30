(function () {
    "use strict";

    const $root = document.getElementById("labTeamPermission");
    if (!$root) return;

    const SETTINGS_API_URL = $root.dataset.settingsApiUrl;

    function getCsrfToken() {
        const match = document.cookie.match(/(?:^|; )csrftoken=([^;]*)/);
        return match ? decodeURIComponent(match[1]) : "";
    }

    const state = {
        activeTab: "team",
        searchQuery: "",
        roleFilter: "",
        statusFilter: ""
    };

    const $mainView = document.getElementById("tpMainView");
    const $editRoleSection = document.getElementById("tpEditRoleSection");
    const $tabButtons = $root.querySelectorAll(".tp-tab-btn");
    const $breadcrumbCurrent = document.getElementById("tpBreadcrumbCurrent");
    const $primaryActionBtn = document.getElementById("tpPrimaryActionBtn");
    const $primaryActionLabel = document.getElementById("tpPrimaryActionLabel");

    const $teamPanel = document.getElementById("tpTeamPanel");
    const $rolesPanel = document.getElementById("tpRolesPanel");
    const $teamTbody = document.getElementById("tpTeamTbody");
    const $rolesTbody = document.getElementById("tpRolesTbody");
    const $teamEmpty = document.getElementById("tpTeamEmpty");
    const $rolesEmpty = document.getElementById("tpRolesEmpty");

    const $searchInput = document.getElementById("tpSearchInput");
    const $filterToggleBtn = document.getElementById("tpFilterToggleBtn");
    const $filterPanel = document.getElementById("tpFilterPanel");
    const $resetFiltersBtn = document.getElementById("tpResetFiltersBtn");

    const $roleWrapper = document.getElementById("tpRoleDropdownWrapper");
    const $roleBtn = document.getElementById("tpRoleFilterBtn");
    const $roleMenu = document.getElementById("tpRoleFilterMenu");
    const $roleLabel = document.getElementById("tpRoleFilterLabel");
    const $roleChevron = document.getElementById("tpRoleChevron");

    const $statusWrapper = document.getElementById("tpStatusDropdownWrapper");
    const $statusBtn = document.getElementById("tpStatusFilterBtn");
    const $statusMenu = document.getElementById("tpStatusFilterMenu");
    const $statusLabel = document.getElementById("tpStatusFilterLabel");
    const $statusChevron = document.getElementById("tpStatusChevron");

    // Invite Member modal elements
    const $inviteModal = document.getElementById("tpInviteMemberModal");
    const $closeInviteBtn = document.getElementById("closeInviteMemberModal");
    const $inviteSubmitBtn = document.getElementById("inviteSubmitBtn");
    const $inviteForm = document.getElementById("tpInviteMemberForm");
    const $inviteFullName = document.getElementById("inviteFullName");
    const $inviteEmail = document.getElementById("inviteEmail");
    const $inviteRoleDropdownWrapper = document.getElementById("inviteRoleDropdownWrapper");
    const $inviteRoleBtn = document.getElementById("inviteRoleBtn");
    const $inviteRoleMenu = document.getElementById("inviteRoleMenu");
    const $inviteRoleLabel = document.getElementById("inviteRoleLabel");
    const $inviteRoleChevron = document.getElementById("inviteRoleChevron");
    const $inviteSpecificBranchWrapper = document.getElementById("inviteSpecificBranchWrapper");
    const $inviteBranchBtn = document.getElementById("inviteBranchBtn");
    const $inviteBranchMenu = document.getElementById("inviteBranchMenu");
    const $inviteBranchLabel = document.getElementById("inviteBranchLabel");
    const $inviteBranchChevron = document.getElementById("inviteBranchChevron");
    const $invitePermissionList = document.getElementById("invitePermissionList");
    const $inviteFormError = document.getElementById("inviteFormError");

    // Deactivate Access modal elements
    const $deactivateModal = document.getElementById("tpDeactivateModal");
    const $closeDeactivateBtn = document.getElementById("closeDeactivateModal");
    const $deactivateCancelBtn = document.getElementById("deactivateCancelBtn");
    const $deactivateConfirmBtn = document.getElementById("deactivateConfirmBtn");
    const $deactivateMemberMessage = document.getElementById("deactivateMemberMessage");

    // Add Role modal elements
    const $addRoleModal = document.getElementById("tpAddRoleModal");
    const $closeAddRoleBtn = document.getElementById("closeAddRoleModal");
    const $addRoleSubmitBtn = document.getElementById("addRoleSubmitBtn");
    const $addRolePermissionMatrixBtn = document.getElementById("addRolePermissionMatrixBtn");
    const $addRoleSelectWrapper = document.getElementById("addRoleSelectWrapper");
    const $addRoleSelectBtn = document.getElementById("addRoleSelectBtn");
    const $addRoleSelectMenu = document.getElementById("addRoleSelectMenu");
    const $addRoleSelectLabel = document.getElementById("addRoleSelectLabel");
    const $addRoleSelectChevron = document.getElementById("addRoleSelectChevron");

    // Edit Role & Access elements
    const $editRoleSelectWrapper = document.getElementById("editRoleSelectWrapper");
    const $editRoleSelectBtn = document.getElementById("editRoleSelectBtn");
    const $editRoleSelectMenu = document.getElementById("editRoleSelectMenu");
    const $editRoleSelectLabel = document.getElementById("editRoleSelectLabel");
    const $editRoleSelectChevron = document.getElementById("editRoleSelectChevron");
    const $editRoleModulesTbody = document.getElementById("editRoleModulesTbody");
    const $editRoleCloseBtn = document.getElementById("editRoleCloseBtn");
    const $editRoleSaveBtn = document.getElementById("editRoleSaveBtn");

    let selectedInviteRole = "Lab Manager";
    let selectedInviteBranch = "Andheri East";
    // let selectedAddRole = "Lab Admin";
    let selectedAddRole = "Lab Manager";
    let selectedEditRoleName = "Lab Manager";
    let activeEditRoleRow = null;
    let pendingDeactivateRow = null;
    let savedRoleMatrix = {};

    const ROLE_PERMISSIONS = {
        "Lab Owner": [
            "Full access to lab workspace",
            "Manage appointments, offers & bids, and reports",
            "Manage team members and role permissions"
        ],
        "Lab Admin": [
            "Full access to clinic operations and appointments",
            "View earnings and payment reports",
            "Manage team members and clinic settings"
        ],
        "Lab Manager": [
            "View earnings and payment reports",
            "View analytics and workspace activity",
            "Cannot manage team access"
        ],
        "Lab Assistant": [
            "Manage patient appointments and consultations",
            "View assigned schedule and clinical notes",
            "Cannot access billing or team settings"
        ],
        "Receptionist": [
            "Manage patient appointments and check-ins",
            "View consultation schedule",
            "Cannot access earnings or team settings"
        ],
        "Lab Technician": [
            "Manage lab tests and sample processing",
            "View patient and test details",
            "Cannot manage team access"
        ],
        "Report Reviewer": [
            "View and review lab reports",
            "Approve or reject reports",
            "Cannot manage team access"
        ],
        "Finance Viewer": [
            "View earnings and payment reports",
            "View financial analytics",
            "Cannot edit financial settings"
        ]
    };

    const AVATAR_STYLES = {
        "Lab Owner": "bg-light-sky-blue1 text-shazam-blue",
        "Lab Admin": "bg-light-sky-blue1 text-shazam-blue",
        "Lab Manager": "bg-light-mint-green text-pharmaceutical-green",
        "Lab Assistant": "bg-lavender text-deep-purple",
        "Receptionist": "bg-peach text-burnt-orange",
        "Lab Technician": "bg-light-sky-blue1 text-shazam-blue",
        "Report Reviewer": "bg-lavender text-deep-purple",
        "Finance Viewer": "bg-peach text-burnt-orange"
    };

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }

    function getInitials(name) {
        return String(name || "")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p.charAt(0).toUpperCase())
            .join("") || "?";
    }

    function formatLastActive(member) {
        if (member.owner) return "Active now";
        if (member.lastActiveAt) {
            const d = new Date(member.lastActiveAt);
            if (!Number.isNaN(d.getTime())) {
                return d.toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit"
                });
            }
        }
        return member.lastActive || (member.status === "Invited" ? "Invited" : "Active");
    }

    function statusBadgeClasses(status) {
        if (status === "Active") return "bg-green-call text-pharmaceutical-green1";
        if (status === "Invited") return "bg-yellow-call text-burnt-orange2";
        return "bg-white2 text-ashy-blue";
    }

    function closeDropdowns() {
        if ($roleMenu) $roleMenu.classList.add("hidden");
        if ($roleChevron) $roleChevron.classList.remove("rotate-180");
        if ($statusMenu) $statusMenu.classList.add("hidden");
        if ($statusChevron) $statusChevron.classList.remove("rotate-180");
    }

    function setActiveTab(tabName) {
        state.activeTab = tabName;

        $tabButtons.forEach((btn) => {
            const isTarget = btn.getAttribute("data-tp-tab") === tabName;
            btn.setAttribute("aria-selected", isTarget ? "true" : "false");
            btn.classList.toggle("text-primary-blue", isTarget);
            btn.classList.toggle("border-primary-blue", isTarget);
            btn.classList.toggle("font-semibold", isTarget);
            btn.classList.toggle("text-ashy-blue", !isTarget);
            btn.classList.toggle("border-transparent", !isTarget);
            btn.classList.toggle("font-medium", !isTarget);
        });

        if ($breadcrumbCurrent) {
            $breadcrumbCurrent.textContent = tabName === "roles" ? "Roles" : "Team";
        }

        if ($primaryActionLabel) {
            $primaryActionLabel.textContent = tabName === "roles" ? "Add Role" : "Invite Member";
        }

        if ($teamPanel && $rolesPanel) {
            $teamPanel.classList.toggle("hidden", tabName !== "team");
            $rolesPanel.classList.toggle("hidden", tabName !== "roles");
        }

        applyFilters();
    }

    function filterTable($tbody, $emptyEl) {
        if (!$tbody) return;
        const rows = $tbody.querySelectorAll("tr.tp-data-row");
        const q = state.searchQuery.trim().toLowerCase();
        const roleFilter = state.roleFilter;
        const statusFilter = state.statusFilter;

        let visibleCount = 0;
        rows.forEach((row) => {
            const name = (row.getAttribute("data-name") || "").toLowerCase();
            const email = (row.getAttribute("data-email") || "").toLowerCase();
            const role = row.getAttribute("data-role") || "";
            const status = row.getAttribute("data-status") || "";

            const matchesQuery = !q || name.includes(q) || email.includes(q) || role.toLowerCase().includes(q);
            const matchesRole = !roleFilter || role === roleFilter;
            const matchesStatus = !statusFilter || status === statusFilter;

            const isVisible = matchesQuery && matchesRole && matchesStatus;
            row.classList.toggle("hidden", !isVisible);
            if (isVisible) visibleCount += 1;
        });

        if ($emptyEl) {
            $emptyEl.classList.toggle("hidden", visibleCount > 0);
        }
    }

    function applyFilters() {
        filterTable($teamTbody, $teamEmpty);
        filterTable($rolesTbody, $rolesEmpty);
    }

    function createTeamRow(member) {
        const tr = document.createElement("tr");
        const memberName = member.name || "";
        const memberEmail = member.email || "";
        const memberRole = member.role || "Lab Manager";
        const memberBranch = member.branch || "All branches";
        const memberStatus = member.status || "Invited";
        const isOwner = Boolean(member.owner);
        const avatarClass = AVATAR_STYLES[memberRole] || "bg-peach text-burnt-orange";

        tr.className = "tp-data-row hover:bg-frosted-cloud transition-colors";
        tr.setAttribute("data-id", member.id || "");
        tr.setAttribute("data-name", memberName);
        tr.setAttribute("data-email", memberEmail);
        tr.setAttribute("data-role", memberRole);
        tr.setAttribute("data-status", memberStatus);

        const actionsHtml = isOwner
            ? `<span class="text-ashy-blue">Owner</span>`
            : `<button type="button" title="Deactivate access" aria-label="Deactivate access"
                class="tp-deactivate-btn inline-flex items-center justify-center text-strong-red1 hover:opacity-75 transition cursor-pointer">
                <span class="material-symbols-outlined text-[20px]">block</span>
               </button>`;

        tr.innerHTML = `
            <td class="py-4 px-5 align-middle text-center whitespace-nowrap">
                <div class="inline-flex items-center gap-3 text-left">
                    <span class="w-8 h-8 rounded-full ${avatarClass} text-xs font-bold inline-flex items-center justify-center shrink-0">${escapeHtml(getInitials(memberName))}</span>
                    <span class="font-semibold text-dark-black">${escapeHtml(memberName)}</span>
                </div>
            </td>
            <td class="py-4 px-4 text-ashy-blue whitespace-nowrap">${escapeHtml(memberEmail)}</td>
            <td class="py-4 px-4 whitespace-nowrap">
                <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-light-sky-blue text-primary-blue">${escapeHtml(memberRole)}</span>
            </td>
            <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(memberBranch)}</td>
            <td class="py-4 px-4 whitespace-nowrap">
                <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${statusBadgeClasses(memberStatus)}">${escapeHtml(memberStatus)}</span>
            </td>
            <td class="py-4 px-4 text-ashy-blue whitespace-nowrap">${escapeHtml(formatLastActive(member))}</td>
            <td class="py-4 px-4 whitespace-nowrap">${actionsHtml}</td>
        `;
        return tr;
    }

    function createRoleRow(member) {
        const tr = document.createElement("tr");
        const memberName = member.name || "";
        const memberEmail = member.email || "";
        const memberRole = member.role || "Lab Manager";
        const memberBranch = member.branch || "All branches";
        const memberStatus = member.status || "Invited";
        const isOwner = Boolean(member.owner);
        const avatarClass = AVATAR_STYLES[memberRole] || "bg-peach text-burnt-orange";

        tr.className = "tp-data-row hover:bg-frosted-cloud transition-colors";
        tr.setAttribute("data-id", member.id || "");
        tr.setAttribute("data-name", memberName || memberRole);
        tr.setAttribute("data-email", memberEmail);
        tr.setAttribute("data-role", memberRole);
        tr.setAttribute("data-status", memberStatus);

        const assignedHtml = memberName
            ? `<div class="inline-flex items-center gap-3">
                <span class="w-8 h-8 rounded-full ${avatarClass} text-xs font-bold inline-flex items-center justify-center shrink-0">${escapeHtml(getInitials(memberName))}</span>
                <span class="font-semibold text-dark-black">${escapeHtml(memberName)}</span>
               </div>`
            : `<button type="button" class="tp-inline-invite inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-light-mint-green text-pharmaceutical-green hover:opacity-90 transition cursor-pointer">
                <span>Invite Member</span>
                <span class="material-symbols-outlined text-[14px]">add</span>
               </button>`;

        const actionsHtml = isOwner
            ? `<span class="text-ashy-blue">Owner</span>`
            : `<div class="inline-flex items-center justify-center gap-2.5">
                <button type="button" title="Edit role" aria-label="Edit role"
                    class="tp-edit-role-btn inline-flex items-center justify-center text-ashy-blue hover:text-dark-black transition cursor-pointer">
                    <span class="material-symbols-outlined text-[20px]">edit_square</span>
                </button>
                <button type="button" title="Revoke role" aria-label="Revoke role"
                    class="tp-deactivate-btn inline-flex items-center justify-center text-strong-red1 hover:opacity-75 transition cursor-pointer">
                    <span class="material-symbols-outlined text-[20px]">block</span>
                </button>
               </div>`;

        tr.innerHTML = `
            <td class="py-4 px-5 font-medium text-dark-black whitespace-nowrap">${escapeHtml(memberRole)}</td>
            <td class="py-4 px-4 whitespace-nowrap">${assignedHtml}</td>
            <td class="py-4 px-4 text-ashy-blue whitespace-nowrap">${escapeHtml(memberEmail || "—")}</td>
            <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(memberBranch)}</td>
            <td class="py-4 px-4 whitespace-nowrap">
                <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${statusBadgeClasses(memberStatus)}">${escapeHtml(memberStatus)}</span>
            </td>
            <td class="py-4 px-4 text-ashy-blue whitespace-nowrap">${escapeHtml(formatLastActive(member))}</td>
            <td class="py-4 px-4 whitespace-nowrap">${actionsHtml}</td>
        `;
        return tr;
    }

    async function fetchSettings() {
        if (!SETTINGS_API_URL) return null;
        const response = await fetch(SETTINGS_API_URL, {
            method: "GET",
            headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        if (!response.ok) throw new Error("Unable to load team settings.");
        return response.json();
    }

    async function saveSection(section, data) {
        const response = await fetch(SETTINGS_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": getCsrfToken(),
                "X-Requested-With": "XMLHttpRequest"
            },
            body: JSON.stringify({ section: section, data: data })
        });
        const result = await response.json();
        if (!response.ok || result.success === false) {
            throw new Error(result.message || "Could not save changes.");
        }
        return result;
    }

    async function loadTeamMembers() {
        if (!$teamTbody || !SETTINGS_API_URL) return;
        try {
            const result = await fetchSettings();
            if (!result) return;
            const settingsObj = result.settings || {};
            if (settingsObj.role_permissions && typeof settingsObj.role_permissions === "object") {
                savedRoleMatrix = settingsObj.role_permissions;
            }
            const teamMembers = Array.isArray(settingsObj.team) ? settingsObj.team : [];
            const roleItems = Array.isArray(settingsObj.roles) && settingsObj.roles.length
                ? settingsObj.roles
                : teamMembers;

            if (teamMembers.length) {
                $teamTbody.innerHTML = "";
                teamMembers.forEach((m) => $teamTbody.appendChild(createTeamRow(m)));
            }
            if ($rolesTbody && roleItems.length) {
                $rolesTbody.innerHTML = "";
                roleItems.forEach((r) => $rolesTbody.appendChild(createRoleRow(r)));
            }
            applyFilters();
        } catch (err) {
            if (typeof window.toastr !== "undefined") {
                window.toastr.error(err.message || "Could not load team members.");
            }
        }
    }

    // Tab clicks
    $tabButtons.forEach((btn) => {
        btn.addEventListener("click", function () {
            const target = this.getAttribute("data-tp-tab");
            if (target && target !== state.activeTab) {
                setActiveTab(target);
            }
        });
    });

    if ($primaryActionBtn) {
        $primaryActionBtn.addEventListener("click", function () {
            if (state.activeTab === "roles") {
               closeInviteModal();
               openAddRoleModal();
            } else {
                closeAddRoleModal();
               openInviteModal("Lab Manager");
            }
       });
    }
    // Search
    if ($searchInput) {
        $searchInput.addEventListener("input", function () {
            state.searchQuery = this.value;
            applyFilters();
        });
    }

    // Filter toggle
    if ($filterToggleBtn && $filterPanel) {
        $filterToggleBtn.addEventListener("click", function () {
            const isHidden = $filterPanel.classList.contains("hidden");
            $filterPanel.classList.toggle("hidden", !isHidden);
            $filterPanel.classList.toggle("flex", isHidden);
            this.setAttribute("aria-expanded", String(isHidden));
            $filterToggleBtn.classList.toggle("bg-light-blue-2", isHidden);
        });
    }

    // Role & Status filter dropdowns
    if ($roleBtn && $roleMenu) {
        $roleBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $roleMenu.classList.contains("hidden");
            closeDropdowns();
            if (isHidden) {
                $roleMenu.classList.remove("hidden");
                if ($roleChevron) $roleChevron.classList.add("rotate-180");
            }
        });
        document.querySelectorAll(".tp-role-option").forEach((option) => {
            option.addEventListener("click", function () {
                const value = this.getAttribute("data-role-value") || "";
                state.roleFilter = value;
                if ($roleLabel) $roleLabel.textContent = value || "All Roles";
                document.querySelectorAll(".tp-role-option").forEach((opt) => {
                    const chk = opt.querySelector(".tp-role-check");
                    if (chk) chk.classList.toggle("hidden!", (opt.getAttribute("data-role-value") || "") !== value);
                });
                closeDropdowns();
                applyFilters();
            });
        });
    }

    if ($statusBtn && $statusMenu) {
        $statusBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $statusMenu.classList.contains("hidden");
            closeDropdowns();
            if (isHidden) {
                $statusMenu.classList.remove("hidden");
                if ($statusChevron) $statusChevron.classList.add("rotate-180");
            }
        });
        document.querySelectorAll(".tp-status-option").forEach((option) => {
            option.addEventListener("click", function () {
                const value = this.getAttribute("data-status-value") || "";
                state.statusFilter = value;
                if ($statusLabel) $statusLabel.textContent = value || "All Status";
                document.querySelectorAll(".tp-status-option").forEach((opt) => {
                    const chk = opt.querySelector(".tp-status-check");
                    if (chk) chk.classList.toggle("hidden!", (opt.getAttribute("data-status-value") || "") !== value);
                });
                closeDropdowns();
                applyFilters();
            });
        });
    }

    if ($resetFiltersBtn) {
        $resetFiltersBtn.addEventListener("click", function () {
            state.searchQuery = "";
            state.roleFilter = "";
            state.statusFilter = "";
            if ($searchInput) $searchInput.value = "";
            if ($roleLabel) $roleLabel.textContent = "All Roles";
            if ($statusLabel) $statusLabel.textContent = "All Status";
            document.querySelectorAll(".tp-role-option").forEach((opt) => {
                const chk = opt.querySelector(".tp-role-check");
                if (chk) chk.classList.toggle("hidden!", (opt.getAttribute("data-role-value") || "") !== "");
            });
            document.querySelectorAll(".tp-status-option").forEach((opt) => {
                const chk = opt.querySelector(".tp-status-check");
                if (chk) chk.classList.toggle("hidden!", (opt.getAttribute("data-status-value") || "") !== "");
            });
            closeDropdowns();
            applyFilters();
        });
    }

    // Invite Member modal helpers
    function closeInviteMenus() {
        if ($inviteRoleMenu) $inviteRoleMenu.classList.add("hidden");
        if ($inviteRoleChevron) $inviteRoleChevron.classList.remove("rotate-180");
        if ($inviteBranchMenu) $inviteBranchMenu.classList.add("hidden");
        if ($inviteBranchChevron) $inviteBranchChevron.classList.remove("rotate-180");
    }

    function updatePermissionSummary(role) {
        if (!$invitePermissionList) return;
        const items = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS["Lab Manager"];
        $invitePermissionList.innerHTML = items.map((text) => `
            <li class="flex items-center gap-2">
                <span class="w-1.5 h-1.5 rounded-full bg-ashy-blue shrink-0"></span>
                <span>${escapeHtml(text)}</span>
            </li>
        `).join("");
    }

    function setInviteRole(role) {
        selectedInviteRole = role || "Lab Manager";
        if ($inviteRoleLabel) $inviteRoleLabel.textContent = selectedInviteRole;
        document.querySelectorAll(".invite-role-option").forEach((opt) => {
            const chk = opt.querySelector(".invite-role-check");
            if (chk) chk.classList.toggle("hidden!", opt.getAttribute("data-invite-role") !== selectedInviteRole);
        });
        updatePermissionSummary(selectedInviteRole);
    }

    function openInviteModal(defaultRole) {
        if (!$inviteModal) return;
        if ($inviteForm) $inviteForm.reset();
        if ($inviteFormError) {
            $inviteFormError.textContent = "";
            $inviteFormError.classList.add("hidden");
        }
        setInviteRole(defaultRole || "Lab Manager");
        selectedInviteBranch = "Andheri East";
        if ($inviteBranchLabel) $inviteBranchLabel.textContent = selectedInviteBranch;
        if ($inviteSpecificBranchWrapper) $inviteSpecificBranchWrapper.classList.add("hidden");
        closeInviteMenus();
        $inviteModal.classList.remove("hidden");
        $inviteModal.classList.add("flex");
    }

    function closeInviteModal() {
        if (!$inviteModal) return;
        closeInviteMenus();
        $inviteModal.classList.add("hidden");
        $inviteModal.classList.remove("flex");
    }

    if ($closeInviteBtn) $closeInviteBtn.addEventListener("click", closeInviteModal);
    if ($inviteModal) {
        $inviteModal.addEventListener("click", function (e) {
            if (e.target === $inviteModal) closeInviteModal();
        });
    }

    if ($inviteRoleBtn && $inviteRoleMenu) {
        $inviteRoleBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $inviteRoleMenu.classList.contains("hidden");
            closeInviteMenus();
            if (isHidden) {
                $inviteRoleMenu.classList.remove("hidden");
                if ($inviteRoleChevron) $inviteRoleChevron.classList.add("rotate-180");
            }
        });
        document.querySelectorAll(".invite-role-option").forEach((option) => {
            option.addEventListener("click", function () {
                setInviteRole(this.getAttribute("data-invite-role"));
                closeInviteMenus();
            });
        });
    }

    document.querySelectorAll('input[name="inviteBranchAccess"]').forEach((radio) => {
        radio.addEventListener("change", function () {
            if ($inviteSpecificBranchWrapper) {
                $inviteSpecificBranchWrapper.classList.toggle("hidden", this.value !== "Specific branch");
            }
        });
    });

    if ($inviteBranchBtn && $inviteBranchMenu) {
        $inviteBranchBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $inviteBranchMenu.classList.contains("hidden");
            closeInviteMenus();
            if (isHidden) {
                $inviteBranchMenu.classList.remove("hidden");
                if ($inviteBranchChevron) $inviteBranchChevron.classList.add("rotate-180");
            }
        });
        document.querySelectorAll(".invite-branch-option").forEach((option) => {
            option.addEventListener("click", function () {
                selectedInviteBranch = this.getAttribute("data-invite-branch") || "Andheri East";
                if ($inviteBranchLabel) $inviteBranchLabel.textContent = selectedInviteBranch;
                document.querySelectorAll(".invite-branch-option").forEach((opt) => {
                    const chk = opt.querySelector(".invite-branch-check");
                    if (chk) chk.classList.toggle("hidden!", opt.getAttribute("data-invite-branch") !== selectedInviteBranch);
                });
                closeInviteMenus();
            });
        });
    }

    if ($inviteSubmitBtn) {
        $inviteSubmitBtn.addEventListener("click", async function () {
            const fullName = ($inviteFullName?.value || "").trim();
            const email = ($inviteEmail?.value || "").trim();
            const branchRadio = document.querySelector('input[name="inviteBranchAccess"]:checked');
            const branchAccess = branchRadio && branchRadio.value === "Specific branch"
                ? selectedInviteBranch
                : "All branches";

            if (!fullName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                if ($inviteFormError) {
                    $inviteFormError.textContent = !fullName
                        ? "Please enter a full name."
                        : "Please enter a valid email address.";
                    $inviteFormError.classList.remove("hidden");
                }
                return;
            }

            $inviteSubmitBtn.disabled = true;
            try {
                const current = await fetchSettings();
                const updatedTeam = Array.isArray(current?.settings?.team) ? [...current.settings.team] : [];
                if (updatedTeam.some((m) => (m.email || "").toLowerCase() === email.toLowerCase())) {
                    if ($inviteFormError) {
                        $inviteFormError.textContent = "This email is already added to the team.";
                        $inviteFormError.classList.remove("hidden");
                    }
                    return;
                }
                const newMember = {
                    id: "member_" + Date.now(),
                    name: fullName,
                    email: email,
                    role: selectedInviteRole,
                    branch: branchAccess,
                    status: "Invited",
                    lastActive: "Invited",
                    owner: false
                };
                updatedTeam.push(newMember);
                await saveSection("team", updatedTeam);

                const updatedRoles = Array.isArray(current?.settings?.roles) ? [...current.settings.roles] : [];
                if (updatedRoles.length) {
                    updatedRoles.push({ ...newMember });
                    await saveSection("roles", updatedRoles);
                }

                await loadTeamMembers();
                closeInviteModal();
                if (typeof window.toastr !== "undefined") {
                    window.toastr.success(`Invitation sent to ${fullName}`);
                }
            } catch (err) {
                if ($inviteFormError) {
                    $inviteFormError.textContent = err.message || "Could not send invitation.";
                    $inviteFormError.classList.remove("hidden");
                }
            } finally {
                $inviteSubmitBtn.disabled = false;
            }
        });
    }

    // Add Role modal helpers
    function closeAddRoleMenu() {
        if ($addRoleSelectMenu) $addRoleSelectMenu.classList.add("hidden");
        if ($addRoleSelectChevron) $addRoleSelectChevron.classList.remove("rotate-180");
    }

    function setAddRole(role) {
        // selectedAddRole = role || "Lab Admin";
        selectedAddRole = role || "Lab Manager";
        if ($addRoleSelectLabel) $addRoleSelectLabel.textContent = selectedAddRole;
        document.querySelectorAll(".add-role-option").forEach((opt) => {
            const chk = opt.querySelector(".add-role-check");
            if (chk) chk.classList.toggle("hidden!", opt.getAttribute("data-add-role") !== selectedAddRole);
        });
    }

    function openAddRoleModal() {
        if (!$addRoleModal) return;
        // setAddRole("Lab Admin");
        setAddRole("Lab Manager");
        closeAddRoleMenu();
        $addRoleModal.classList.remove("hidden");
        $addRoleModal.classList.add("flex");
    }

    function closeAddRoleModal() {
        if (!$addRoleModal) return;
        closeAddRoleMenu();
        $addRoleModal.classList.add("hidden");
        $addRoleModal.classList.remove("flex");
    }

    if ($closeAddRoleBtn) $closeAddRoleBtn.addEventListener("click", closeAddRoleModal);
    if ($addRoleModal) {
        $addRoleModal.addEventListener("click", function (e) {
            if (e.target === $addRoleModal) closeAddRoleModal();
        });
    }

    if ($addRoleSelectBtn && $addRoleSelectMenu) {
        $addRoleSelectBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $addRoleSelectMenu.classList.contains("hidden");
            closeAddRoleMenu();
            if (isHidden) {
                $addRoleSelectMenu.classList.remove("hidden");
                if ($addRoleSelectChevron) $addRoleSelectChevron.classList.add("rotate-180");
            }
        });
        document.querySelectorAll(".add-role-option").forEach((option) => {
            option.addEventListener("click", function () {
                setAddRole(this.getAttribute("data-add-role"));
                closeAddRoleMenu();
            });
        });
    }

    if ($addRolePermissionMatrixBtn) {
        $addRolePermissionMatrixBtn.addEventListener("click", function () {
            const branchRadio = document.querySelector('input[name="addRoleBranchAccess"]:checked');
            const branchValue = branchRadio ? branchRadio.value : "Andheri East";
            closeAddRoleModal();
            openEditRoleSectionForValues(selectedAddRole, branchValue, null);
        });
    }

    if ($addRoleSubmitBtn) {
        $addRoleSubmitBtn.addEventListener("click", async function () {
            const branchRadio = document.querySelector('input[name="addRoleBranchAccess"]:checked');
            const branchValue = branchRadio ? branchRadio.value : "Andheri East";
            $addRoleSubmitBtn.disabled = true;
            try {
                const current = await fetchSettings();
                const baseRoles = Array.isArray(current?.settings?.roles) && current.settings.roles.length
                    ? [...current.settings.roles]
                    : (Array.isArray(current?.settings?.team) ? [...current.settings.team] : []);
                baseRoles.push({
                    id: "role_" + Date.now(),
                    name: "",
                    email: "",
                    role: selectedAddRole,
                    branch: branchValue,
                    status: "Active",
                    lastActive: "Just now",
                    owner: false
                });
                await saveSection("roles", baseRoles);
                await loadTeamMembers();
                closeAddRoleModal();
                if (typeof window.toastr !== "undefined") {
                    window.toastr.success(`Added role ${selectedAddRole}`);
                }
            } catch (err) {
                if (typeof window.toastr !== "undefined") {
                    window.toastr.error(err.message || "Could not add role.");
                }
            } finally {
                $addRoleSubmitBtn.disabled = false;
            }
        });
    }

    // Deactivate Access modal helpers
    function openDeactivateModal(row) {
        if (!$deactivateModal || !row) return;
        pendingDeactivateRow = row;
        const memberName = row.getAttribute("data-name") || row.getAttribute("data-role") || "This member";
        if ($deactivateMemberMessage) {
            $deactivateMemberMessage.textContent = `${memberName} will lose access to this workspace. Their activity history is preserved.`;
        }
        $deactivateModal.classList.remove("hidden");
        $deactivateModal.classList.add("flex");
    }

    function closeDeactivateModal() {
        if (!$deactivateModal) return;
        pendingDeactivateRow = null;
        $deactivateModal.classList.add("hidden");
        $deactivateModal.classList.remove("flex");
    }

    if ($closeDeactivateBtn) $closeDeactivateBtn.addEventListener("click", closeDeactivateModal);
    if ($deactivateCancelBtn) $deactivateCancelBtn.addEventListener("click", closeDeactivateModal);
    if ($deactivateModal) {
        $deactivateModal.addEventListener("click", function (e) {
            if (e.target === $deactivateModal) closeDeactivateModal();
        });
    }

    if ($deactivateConfirmBtn) {
        $deactivateConfirmBtn.addEventListener("click", async function () {
            if (!pendingDeactivateRow) {
                closeDeactivateModal();
                return;
            }
            const targetId = pendingDeactivateRow.getAttribute("data-id") || "";
            const targetEmail = (pendingDeactivateRow.getAttribute("data-email") || "").toLowerCase();
            const targetName = pendingDeactivateRow.getAttribute("data-name") || "Member";

            $deactivateConfirmBtn.disabled = true;
            try {
                const current = await fetchSettings();
                const updatedTeam = (Array.isArray(current?.settings?.team) ? current.settings.team : []).filter((m) => {
                    if (m.owner) return true;
                    if (targetId && m.id === targetId) return false;
                    if (targetEmail && (m.email || "").toLowerCase() === targetEmail) return false;
                    return true;
                });
                await saveSection("team", updatedTeam);

                if (Array.isArray(current?.settings?.roles) && current.settings.roles.length) {
                    const updatedRoles = current.settings.roles.filter((r) => {
                        if (r.owner) return true;
                        if (targetId && r.id === targetId) return false;
                        if (targetEmail && (r.email || "").toLowerCase() === targetEmail) return false;
                        return true;
                    });
                    await saveSection("roles", updatedRoles);
                }

                await loadTeamMembers();
                closeDeactivateModal();
                if (typeof window.toastr !== "undefined") {
                    window.toastr.success(`Access deactivated for ${targetName}`);
                }
            } catch (err) {
                if (typeof window.toastr !== "undefined") {
                    window.toastr.error(err.message || "Could not deactivate access.");
                }
            } finally {
                $deactivateConfirmBtn.disabled = false;
            }
        });
    }

    // Edit Role & Access section helpers
    function closeEditRoleMenu() {
        if ($editRoleSelectMenu) $editRoleSelectMenu.classList.add("hidden");
        if ($editRoleSelectChevron) $editRoleSelectChevron.classList.remove("rotate-180");
    }

    function loadPermissionsForRole(roleName) {
        if (!$editRoleModulesTbody) return;
        const roleState = savedRoleMatrix[roleName];
        $editRoleModulesTbody.querySelectorAll("tr[data-module]").forEach((tr) => {
            const mod = tr.getAttribute("data-module");
            const modState = roleState && roleState[mod];
            tr.querySelectorAll("input[type='checkbox'][data-perm]").forEach((cb) => {
                const perm = cb.getAttribute("data-perm");
                cb.checked = modState ? Boolean(modState[perm]) : perm === "edit";
            });
        });
    }

    function setEditRoleDropdown(roleName) {
        selectedEditRoleName = roleName || "Lab Manager";
        if ($editRoleSelectLabel) $editRoleSelectLabel.textContent = selectedEditRoleName;
        document.querySelectorAll(".edit-role-option").forEach((opt) => {
            const chk = opt.querySelector(".edit-role-check");
            if (chk) chk.classList.toggle("hidden!", opt.getAttribute("data-edit-role") !== selectedEditRoleName);
        });
        loadPermissionsForRole(selectedEditRoleName);
    }

    function openEditRoleSectionForValues(roleName, branchText, row) {
        if (!$mainView || !$editRoleSection) return;
        activeEditRoleRow = row;
        setEditRoleDropdown(roleName || "Lab Manager");
        const branchRadioValue = String(branchText || "").toLowerCase() === "all branches"
            ? "All branches"
            : "Andheri East";
        document.querySelectorAll('input[name="editRoleBranchAccess"]').forEach((radio) => {
            radio.checked = radio.value === branchRadioValue;
        });
        closeEditRoleMenu();
        $mainView.classList.add("hidden");
        $editRoleSection.classList.remove("hidden");
        $editRoleSection.classList.add("flex");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function closeEditRoleSection() {
        if (!$mainView || !$editRoleSection) return;
        closeEditRoleMenu();
        $editRoleSection.classList.add("hidden");
        $editRoleSection.classList.remove("flex");
        $mainView.classList.remove("hidden");
        activeEditRoleRow = null;
    }

    if ($editRoleSelectBtn && $editRoleSelectMenu) {
        $editRoleSelectBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            const isHidden = $editRoleSelectMenu.classList.contains("hidden");
            closeEditRoleMenu();
            if (isHidden) {
                $editRoleSelectMenu.classList.remove("hidden");
                if ($editRoleSelectChevron) $editRoleSelectChevron.classList.add("rotate-180");
            }
        });
        document.querySelectorAll(".edit-role-option").forEach((option) => {
            option.addEventListener("click", function () {
                setEditRoleDropdown(this.getAttribute("data-edit-role"));
                closeEditRoleMenu();
            });
        });
    }

    if ($editRoleCloseBtn) $editRoleCloseBtn.addEventListener("click", closeEditRoleSection);
    $root.querySelectorAll(".tp-back-to-roles").forEach((el) => {
        el.addEventListener("click", closeEditRoleSection);
    });

    if ($editRoleSaveBtn) {
        $editRoleSaveBtn.addEventListener("click", async function () {
            const checkedBranch = document.querySelector('input[name="editRoleBranchAccess"]:checked');
            const branchValue = checkedBranch ? checkedBranch.value : "Andheri East";

            if ($editRoleModulesTbody) {
                const matrix = {};
                $editRoleModulesTbody.querySelectorAll("tr[data-module]").forEach((tr) => {
                    const mod = tr.getAttribute("data-module");
                    matrix[mod] = {};
                    tr.querySelectorAll("input[type='checkbox'][data-perm]").forEach((cb) => {
                        matrix[mod][cb.getAttribute("data-perm")] = cb.checked;
                    });
                });
                savedRoleMatrix[selectedEditRoleName] = matrix;
            }

            $editRoleSaveBtn.disabled = true;
            try {
                await saveSection("role_permissions", savedRoleMatrix);
                if (activeEditRoleRow) {
                    activeEditRoleRow.setAttribute("data-role", selectedEditRoleName);
                    if (activeEditRoleRow.children[0]) {
                        activeEditRoleRow.children[0].textContent = selectedEditRoleName;
                    }
                    if (activeEditRoleRow.children[3]) {
                        activeEditRoleRow.children[3].textContent = branchValue;
                    }
                    applyFilters();
                }
                if (typeof window.toastr !== "undefined") {
                    window.toastr.success(`Updated permissions for ${selectedEditRoleName}`);
                }
                closeEditRoleSection();
            } catch (err) {
                if (typeof window.toastr !== "undefined") {
                    window.toastr.error(err.message || "Could not save permissions.");
                }
            } finally {
                $editRoleSaveBtn.disabled = false;
            }
        });
    }

    // Delegated table actions (Edit Role, Deactivate, Inline Invite)
    $root.addEventListener("click", function (e) {
        const inlineInviteBtn = e.target.closest(".tp-inline-invite");
        if (inlineInviteBtn) {
            const row = inlineInviteBtn.closest("tr.tp-data-row");
            openInviteModal(row ? row.getAttribute("data-role") : "Lab Manager");
            return;
        }

        const editBtn = e.target.closest(".tp-edit-role-btn");
        if (editBtn) {
            const row = editBtn.closest("tr.tp-data-row");
            if (row) {
                const roleName = row.getAttribute("data-role") || "Lab Manager";
                const branchText = row.children[3] ? row.children[3].textContent.trim() : "Andheri East";
                openEditRoleSectionForValues(roleName, branchText, row);
            }
            return;
        }

        const deactivateBtn = e.target.closest(".tp-deactivate-btn");
        if (deactivateBtn) {
            const row = deactivateBtn.closest("tr.tp-data-row");
            if (row) openDeactivateModal(row);
        }
    });

    // Global click-outside handler for dropdowns
    document.addEventListener("click", function (e) {
        if (
            ($roleWrapper && !$roleWrapper.contains(e.target)) &&
            ($statusWrapper && !$statusWrapper.contains(e.target))
        ) {
            closeDropdowns();
        }
        if (
            (!$inviteRoleDropdownWrapper || !$inviteRoleDropdownWrapper.contains(e.target)) &&
            (!$inviteSpecificBranchWrapper || !$inviteSpecificBranchWrapper.contains(e.target))
        ) {
            closeInviteMenus();
        }
        if ($addRoleSelectWrapper && !$addRoleSelectWrapper.contains(e.target)) {
            closeAddRoleMenu();
        }
        if ($editRoleSelectWrapper && !$editRoleSelectWrapper.contains(e.target)) {
            closeEditRoleMenu();
        }
    });

    loadTeamMembers();
})();
