(function () {
    "use strict";

    const $root = document.getElementById("hospitalTeamPermission");
    if (!$root) return;

    const state = {
        activeTab: "team",
        searchQuery: "",
        roleFilter: "",
        statusFilter: ""
    };

    const $tabButtons = $root.querySelectorAll(".tp-tab-btn");
    const $breadcrumbCurrent = document.getElementById("tpBreadcrumbCurrent");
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

    // Role custom dropdown
    const $roleWrapper = document.getElementById("tpRoleDropdownWrapper");
    const $roleBtn = document.getElementById("tpRoleFilterBtn");
    const $roleMenu = document.getElementById("tpRoleFilterMenu");
    const $roleLabel = document.getElementById("tpRoleFilterLabel");
    const $roleChevron = document.getElementById("tpRoleChevron");

    // Status custom dropdown
    const $statusWrapper = document.getElementById("tpStatusDropdownWrapper");
    const $statusBtn = document.getElementById("tpStatusFilterBtn");
    const $statusMenu = document.getElementById("tpStatusFilterMenu");
    const $statusLabel = document.getElementById("tpStatusFilterLabel");
    const $statusChevron = document.getElementById("tpStatusChevron");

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

    // Tab clicks
    $tabButtons.forEach((btn) => {
        btn.addEventListener("click", function () {
            const target = this.getAttribute("data-tp-tab");
            if (target && target !== state.activeTab) {
                setActiveTab(target);
            }
        });
    });

    // Search input
    if ($searchInput) {
        $searchInput.addEventListener("input", function () {
            state.searchQuery = this.value || "";
            applyFilters();
        });
    }

    // Filter panel toggle
    if ($filterToggleBtn && $filterPanel) {
        $filterToggleBtn.addEventListener("click", function () {
            const isHidden = $filterPanel.classList.contains("hidden");
            $filterPanel.classList.toggle("hidden", !isHidden);
            $filterPanel.classList.toggle("flex", isHidden);
            $filterToggleBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
            $filterToggleBtn.classList.toggle("border-primary-blue", isHidden);
            $filterToggleBtn.classList.toggle("bg-light-blue-2", isHidden);
            closeDropdowns();
        });
    }

    // Role custom dropdown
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

        $root.querySelectorAll(".tp-role-option").forEach((option) => {
            option.addEventListener("click", function () {
                const val = this.getAttribute("data-role-value") || "";
                const label = this.querySelector("span").textContent.trim();
                state.roleFilter = val;
                if ($roleLabel) $roleLabel.textContent = label;

                $root.querySelectorAll(".tp-role-option .tp-role-check").forEach((chk) => {
                    chk.classList.add("!hidden");
                });
                const activeChk = this.querySelector(".tp-role-check");
                if (activeChk) activeChk.classList.remove("!hidden");

                closeDropdowns();
                applyFilters();
            });
        });
    }

    // Status custom dropdown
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

        $root.querySelectorAll(".tp-status-option").forEach((option) => {
            option.addEventListener("click", function () {
                const val = this.getAttribute("data-status-value") || "";
                const label = this.querySelector("span").textContent.trim();
                state.statusFilter = val;
                if ($statusLabel) $statusLabel.textContent = label;

                $root.querySelectorAll(".tp-status-option .tp-status-check").forEach((chk) => {
                    chk.classList.add("!hidden");
                });
                const activeChk = this.querySelector(".tp-status-check");
                if (activeChk) activeChk.classList.remove("!hidden");

                closeDropdowns();
                applyFilters();
            });
        });
    }

    // Reset filters
    if ($resetFiltersBtn) {
        $resetFiltersBtn.addEventListener("click", function () {
            state.searchQuery = "";
            state.roleFilter = "";
            state.statusFilter = "";
            if ($searchInput) $searchInput.value = "";
            if ($roleLabel) $roleLabel.textContent = "All Roles";
            if ($statusLabel) $statusLabel.textContent = "All Status";

            $root.querySelectorAll(".tp-role-option .tp-role-check").forEach((chk, idx) => {
                chk.classList.toggle("!hidden", idx !== 0);
            });
            $root.querySelectorAll(".tp-status-option .tp-status-check").forEach((chk, idx) => {
                chk.classList.toggle("!hidden", idx !== 0);
            });

            closeDropdowns();
            applyFilters();
        });
    }

    // Close custom dropdowns when clicking outside
    document.addEventListener("click", function (e) {
        if ($roleWrapper && !$roleWrapper.contains(e.target) && $roleMenu) {
            $roleMenu.classList.add("hidden");
            if ($roleChevron) $roleChevron.classList.remove("rotate-180");
        }
        if ($statusWrapper && !$statusWrapper.contains(e.target) && $statusMenu) {
            $statusMenu.classList.add("hidden");
            if ($statusChevron) $statusChevron.classList.remove("rotate-180");
        }
    });

    /* =========================
       INVITE MEMBER MODAL
    ========================= */
    const ROLE_PERMISSIONS = {
        "Hospital Admin": [
            "Full access to hospital settings & billing",
            "Manage team members, roles & branches",
            "View all reports, bookings & analytics"
        ],
        "Admission Manager": [
            "View earnings and payment reports",
            "View analytics and workspace activity",
            "Cannot manage team access"
        ],
        "Department Co-ordinator": [
            "Manage department schedules & bookings",
            "View assigned branch activity",
            "Cannot access billing or team settings"
        ],
        "Receptionist": [
            "Manage patient check-ins & appointments",
            "View front-desk branch queue",
            "Cannot view financial reports or settings"
        ]
    };

    const $inviteBtn = document.getElementById("tpInviteMemberBtn");
    const $inviteModal = document.getElementById("tpInviteMemberModal");
    const $closeInviteBtn = document.getElementById("closeInviteMemberModal");
    const $inviteCancelBtn = document.getElementById("inviteCancelBtn");
    const $inviteSubmitBtn = document.getElementById("inviteSubmitBtn");
    const $inviteForm = document.getElementById("tpInviteMemberForm");
    const $inviteFullName = document.getElementById("inviteFullName");
    const $inviteEmail = document.getElementById("inviteEmail");
    const $inviteFormError = document.getElementById("inviteFormError");

    const $inviteRoleWrapper = document.getElementById("inviteRoleDropdownWrapper");
    const $inviteRoleBtn = document.getElementById("inviteRoleBtn");
    const $inviteRoleMenu = document.getElementById("inviteRoleMenu");
    const $inviteRoleLabel = document.getElementById("inviteRoleLabel");
    const $inviteRoleChevron = document.getElementById("inviteRoleChevron");

    const $inviteBranchRadios = document.querySelectorAll('input[name="inviteBranchAccess"]');
    const $inviteSpecificBranchWrapper = document.getElementById("inviteSpecificBranchWrapper");
    const $inviteBranchBtn = document.getElementById("inviteBranchBtn");
    const $inviteBranchMenu = document.getElementById("inviteBranchMenu");
    const $inviteBranchLabel = document.getElementById("inviteBranchLabel");
    const $inviteBranchChevron = document.getElementById("inviteBranchChevron");
    const $invitePermissionList = document.getElementById("invitePermissionList");

    let selectedInviteRole = "Admission Manager";
    let selectedInviteBranch = "Andheri East";

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getInitials(name) {
        const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return "TM";
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function closeInviteMenus() {
        if ($inviteRoleMenu) $inviteRoleMenu.classList.add("hidden");
        if ($inviteRoleChevron) $inviteRoleChevron.classList.remove("rotate-180");
        if ($inviteBranchMenu) $inviteBranchMenu.classList.add("hidden");
        if ($inviteBranchChevron) $inviteBranchChevron.classList.remove("rotate-180");
    }

    function updatePermissionSummary(role) {
        if (!$invitePermissionList) return;
        const items = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS["Admission Manager"];
        $invitePermissionList.innerHTML = items.map((text) => `
            <li class="flex items-center gap-2">
                <span class="w-1.5 h-1.5 rounded-full bg-ashy-blue shrink-0"></span>
                <span>${escapeHtml(text)}</span>
            </li>
        `).join("");
    }

    function setInviteRole(role) {
        selectedInviteRole = role || "Admission Manager";
        if ($inviteRoleLabel) $inviteRoleLabel.textContent = selectedInviteRole;
        document.querySelectorAll(".invite-role-option").forEach((opt) => {
            const isSelected = opt.getAttribute("data-invite-role") === selectedInviteRole;
            const chk = opt.querySelector(".invite-role-check");
            if (chk) chk.classList.toggle("!hidden", !isSelected);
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
        setInviteRole(defaultRole || "Admission Manager");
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

    if ($inviteBtn) {
        $inviteBtn.addEventListener("click", function () {
            openInviteModal("Admission Manager");
        });
    }

    // Also allow clicking inline "Invite Member +" buttons inside Team/Roles tables
    $root.addEventListener("click", function (e) {
        const btn = e.target.closest("button");
        if (!btn || btn === $inviteBtn) return;
        const text = (btn.textContent || "").replace(/\s+/g, " ").trim();
        if (text.startsWith("Invite Member")) {
            const row = btn.closest("tr");
            const rowRole = row ? row.getAttribute("data-role") : "";
            openInviteModal(rowRole || "Admission Manager");
        }
    });

    if ($closeInviteBtn) $closeInviteBtn.addEventListener("click", closeInviteModal);
    if ($inviteCancelBtn) $inviteCancelBtn.addEventListener("click", closeInviteModal);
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

    $inviteBranchRadios.forEach((radio) => {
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
                document.querySelectorAll(".invite-branch-option .invite-branch-check").forEach((chk) => {
                    chk.classList.add("!hidden");
                });
                const chk = this.querySelector(".invite-branch-check");
                if (chk) chk.classList.remove("!hidden");
                closeInviteMenus();
            });
        });
    }

    document.addEventListener("click", function (e) {
        if ($inviteRoleWrapper && !$inviteRoleWrapper.contains(e.target) && $inviteRoleMenu) {
            $inviteRoleMenu.classList.add("hidden");
            if ($inviteRoleChevron) $inviteRoleChevron.classList.remove("rotate-180");
        }
        if ($inviteSpecificBranchWrapper && !$inviteSpecificBranchWrapper.contains(e.target) && $inviteBranchMenu) {
            $inviteBranchMenu.classList.add("hidden");
            if ($inviteBranchChevron) $inviteBranchChevron.classList.remove("rotate-180");
        }
    });

    if ($inviteSubmitBtn) {
        $inviteSubmitBtn.addEventListener("click", function () {
            const fullName = ($inviteFullName && $inviteFullName.value || "").trim();
            const email = ($inviteEmail && $inviteEmail.value || "").trim();
            const branchModeEl = document.querySelector('input[name="inviteBranchAccess"]:checked');
            const branchAccess = branchModeEl && branchModeEl.value === "Specific branch"
                ? selectedInviteBranch
                : "All branches";

            if (!fullName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                if ($inviteFormError) {
                    $inviteFormError.textContent = "Please enter a valid full name and email address.";
                    $inviteFormError.classList.remove("hidden");
                }
                return;
            }

            if ($inviteTeamAppendSupported()) {
                const tr = document.createElement("tr");
                tr.className = "tp-data-row hover:bg-slate-50/70 transition-colors";
                tr.setAttribute("data-name", fullName);
                tr.setAttribute("data-email", email);
                tr.setAttribute("data-role", selectedInviteRole);
                tr.setAttribute("data-status", "Invited");
                tr.innerHTML = `
                    <td class="py-4 px-5 text-left whitespace-nowrap">
                        <div class="flex items-center gap-3">
                            <span class="w-8 h-8 rounded-full bg-amber-100 text-amber-600 text-xs font-bold inline-flex items-center justify-center shrink-0">${escapeHtml(getInitials(fullName))}</span>
                            <span class="font-semibold text-dark-black">${escapeHtml(fullName)}</span>
                        </div>
                    </td>
                    <td class="py-4 px-4 text-ashy-blue whitespace-nowrap">${escapeHtml(email)}</td>
                    <td class="py-4 px-4 whitespace-nowrap">
                        <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-light-sky-blue/70 text-primary-blue">${escapeHtml(selectedInviteRole)}</span>
                    </td>
                    <td class="py-4 px-4 text-dark-black whitespace-nowrap">${escapeHtml(branchAccess)}</td>
                    <td class="py-4 px-4 whitespace-nowrap">
                        <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-600">Invited</span>
                    </td>
                    <td class="py-4 px-4 text-ashy-blue whitespace-nowrap">Invited</td>
                    <td class="py-4 px-4 whitespace-nowrap">
                        <button type="button" title="Revoke access" aria-label="Revoke access"
                            class="inline-flex items-center justify-center text-red-500 hover:opacity-75 transition cursor-pointer">
                            <span class="material-symbols-outlined text-[20px]">block</span>
                        </button>
                    </td>
                `;
                $teamTbody.appendChild(tr);
                applyFilters();
            }

            closeInviteModal();
            if (typeof window.toastr !== "undefined") {
                window.toastr.success(`Invitation sent to ${fullName}`);
            }
        });
    }

    function $inviteTeamAppendSupported() {
        return Boolean($teamTbody);
    }

    /* =========================
       DEACTIVATE ACCESS MODAL
    ========================= */
    const $deactivateModal = document.getElementById("tpDeactivateModal");
    const $closeDeactivateBtn = document.getElementById("closeDeactivateModal");
    const $deactivateCancelBtn = document.getElementById("deactivateCancelBtn");
    const $deactivateConfirmBtn = document.getElementById("deactivateConfirmBtn");
    const $deactivateMsg = document.getElementById("deactivateMemberMessage");

    let pendingDeactivateRow = null;

    function openDeactivateModal(row) {
        if (!$deactivateModal || !row) return;
        pendingDeactivateRow = row;
        const memberName = (row.getAttribute("data-name") || "").trim() || "This member";
        if ($deactivateMsg) {
            $deactivateMsg.textContent = `${memberName} will lose access to this workspace. Their activity history is preserved.`;
        }
        $deactivateModal.classList.remove("hidden");
        $deactivateModal.classList.add("flex");
    }

    function closeDeactivateModal() {
        if (!$deactivateModal) return;
        $deactivateModal.classList.add("hidden");
        $deactivateModal.classList.remove("flex");
        pendingDeactivateRow = null;
    }

    $root.addEventListener("click", function (e) {
        const iconSpan = e.target.closest(".material-symbols-outlined");
        const clickedBlockBtn = e.target.closest("button");
        if (!clickedBlockBtn) return;

        const hasBlockIcon = (iconSpan && iconSpan.textContent.trim() === "block")
            || Array.from(clickedBlockBtn.querySelectorAll(".material-symbols-outlined"))
                .some((el) => el.textContent.trim() === "block");

        if (hasBlockIcon) {
            const row = clickedBlockBtn.closest("tr.tp-data-row");
            if (row) openDeactivateModal(row);
        }
    });

    if ($closeDeactivateBtn) $closeDeactivateBtn.addEventListener("click", closeDeactivateModal);
    if ($deactivateCancelBtn) $deactivateCancelBtn.addEventListener("click", closeDeactivateModal);
    if ($deactivateModal) {
        $deactivateModal.addEventListener("click", function (e) {
            if (e.target === $deactivateModal) closeDeactivateModal();
        });
    }

    if ($deactivateConfirmBtn) {
        $deactivateConfirmBtn.addEventListener("click", function () {
            if (pendingDeactivateRow) {
                const memberName = pendingDeactivateRow.getAttribute("data-name") || "Member";
                pendingDeactivateRow.setAttribute("data-status", "Deactivated");

                // Status column is the 5th cell (index 4) in both Team and Roles tables
                const statusCell = pendingDeactivateRow.children[4];
                if (statusCell) {
                    statusCell.innerHTML = `<span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-white2 text-ashy-blue">Deactivated</span>`;
                }

                // Disable the block button on that row
                pendingDeactivateRow.querySelectorAll("button").forEach((btn) => {
                    const isBlock = Array.from(btn.querySelectorAll(".material-symbols-outlined"))
                        .some((el) => el.textContent.trim() === "block");
                    if (isBlock) {
                        btn.disabled = true;
                        btn.classList.add("opacity-40", "cursor-not-allowed");
                    }
                });

                applyFilters();
                if (typeof window.toastr !== "undefined") {
                    window.toastr.success(`Access deactivated for ${memberName}`);
                }
            }
            closeDeactivateModal();
        });
    }

    /* =========================
       EDIT ROLE & ACCESS SECTION
    ========================= */
    const $mainView = document.getElementById("tpMainView");
    const $editRoleSection = document.getElementById("tpEditRoleSection");
    const $editRoleSelectWrapper = document.getElementById("editRoleSelectWrapper");
    const $editRoleSelectBtn = document.getElementById("editRoleSelectBtn");
    const $editRoleSelectMenu = document.getElementById("editRoleSelectMenu");
    const $editRoleSelectLabel = document.getElementById("editRoleSelectLabel");
    const $editRoleSelectChevron = document.getElementById("editRoleSelectChevron");
    const $editRoleModulesTbody = document.getElementById("editRoleModulesTbody");
    const $editRoleCloseBtn = document.getElementById("editRoleCloseBtn");
    const $editRoleSaveBtn = document.getElementById("editRoleSaveBtn");

    let activeEditRoleRow = null;
    let selectedEditRoleName = "Admission Manager";
    const savedRoleMatrix = {};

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
        selectedEditRoleName = roleName || "Admission Manager";
        if ($editRoleSelectLabel) $editRoleSelectLabel.textContent = selectedEditRoleName;
        document.querySelectorAll(".edit-role-option").forEach((opt) => {
            const isSelected = opt.getAttribute("data-edit-role") === selectedEditRoleName;
            const chk = opt.querySelector(".edit-role-check");
            if (chk) chk.classList.toggle("!hidden", !isSelected);
        });
        loadPermissionsForRole(selectedEditRoleName);
    }

    function openEditRoleSection(row) {
        if (!$mainView || !$editRoleSection || !row) return;
        activeEditRoleRow = row;

        const rowRole = (row.getAttribute("data-role") || "").trim() || "Admission Manager";
        const branchCellText = row.children[3] ? row.children[3].textContent.trim() : "Andheri East";

        setEditRoleDropdown(rowRole);

        const branchRadioValue = branchCellText.toLowerCase() === "all branches" ? "All branches" : "Andheri East";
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

    if ($rolesTbody) {
        $rolesTbody.addEventListener("click", function (e) {
            const clickedBtn = e.target.closest("button");
            if (!clickedBtn) return;

            const isEditBtn = Array.from(clickedBtn.querySelectorAll(".material-symbols-outlined"))
                .some((el) => el.textContent.trim() === "edit_square");
            if (!isEditBtn) return;

            const row = clickedBtn.closest("tr.tp-data-row");
            if (row) openEditRoleSection(row);
        });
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

    document.addEventListener("click", function (e) {
        if ($editRoleSelectWrapper && !$editRoleSelectWrapper.contains(e.target) && $editRoleSelectMenu) {
            closeEditRoleMenu();
        }
    });

    if ($editRoleCloseBtn) {
        $editRoleCloseBtn.addEventListener("click", closeEditRoleSection);
    }

    $root.querySelectorAll(".tp-back-to-roles").forEach((el) => {
        el.addEventListener("click", closeEditRoleSection);
    });

    if ($editRoleSaveBtn) {
        $editRoleSaveBtn.addEventListener("click", function () {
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
        });
    }
})();
