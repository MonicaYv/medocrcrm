/**
 * doctor_settings.js
 * Handles all Doctor Settings tabs, sub-views, modals/popups,
 * practice locations & operating hours, consultation preferences,
 * appointment preferences, prescription & document preferences,
 * notifications & quiet hours, security & access, field-level validation,
 * and localStorage state persistence.
 */
(function () {
  'use strict';

  const root = document.querySelector('.doctor-settings-scope');
  if (!root) return;

  const userId = root.dataset.settingsUser || 'guest';
  const STORAGE_KEY = 'doctor-settings:' + userId;
  const TAB_KEY = 'doctor-settings:lastTab:' + userId;
  const MAX_LOGO_BYTES = 2 * 1024 * 1024;
  const MAX_DOC_BYTES = 5 * 1024 * 1024;

  /* ─── Utilities ───────────────────────────────────────────────────── */
  function safeJsonParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function getSavedState() {
    return safeJsonParse(localStorage.getItem(STORAGE_KEY), {});
  }

  function setSavedState(nextState) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (_) {
      /* ignore storage quota errors */
    }
  }

  function clearLegacyEditDoneSaves() {
    const migrationKey = STORAGE_KEY + ':edit-done-migration-v1';
    if (localStorage.getItem(migrationKey)) return;

    const saved = getSavedState();
    delete saved.doc_profile;
    setSavedState(saved);
    try {
      localStorage.setItem(migrationKey, '1');
    } catch (_) {
      /* ignore storage quota errors */
    }
  }

  function toast(msg, type = 'info') {
    if (window.toastr) {
      toastr.options = {
        closeButton: true,
        progressBar: true,
        positionClass: 'toast-top-right',
        timeOut: '3000',
      };
      const fn = { success: 'success', warning: 'warning', error: 'error' }[type] || 'info';
      toastr[fn](msg);
      return;
    }
    let el = document.getElementById('doctor-settings-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'doctor-settings-toast';
      el.setAttribute('role', 'status');
      el.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-[1100] max-w-[90vw] px-4 py-2.5 rounded-xl shadow-lg text-[15px] font-semibold text-white transition-opacity duration-300';
      document.body.appendChild(el);
    }
    el.classList.remove('bg-emerald-600', 'bg-rose-600', 'bg-amber-600', 'bg-slate-800');
    el.classList.add(
      type === 'error' ? 'bg-rose-600'
        : type === 'warning' ? 'bg-amber-600'
          : type === 'success' ? 'bg-emerald-600'
            : 'bg-slate-800'
    );
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { el.style.opacity = '0'; }, 2800);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, ch => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  function to12Hour(time24) {
    if (!time24 || !time24.includes(':')) return time24 || '';
    const [hRaw, mRaw] = time24.split(':');
    const h = Number(hRaw);
    const m = Number(mRaw);
    if (Number.isNaN(h) || Number.isNaN(m)) return time24;
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
  }

  function parseTimeToMinutes(label) {
    if (!label) return null;
    const trimmed = label.trim();
    const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (match12) {
      let hh = Number(match12[1]);
      const mm = Number(match12[2]);
      const mer = match12[3].toUpperCase();
      if (mer === 'PM' && hh !== 12) hh += 12;
      if (mer === 'AM' && hh === 12) hh = 0;
      return hh * 60 + mm;
    }
    const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
    if (match24) {
      return Number(match24[1]) * 60 + Number(match24[2]);
    }
    return null;
  }

  /* ─── Field-Level Validation ──────────────────────────────────────── */
  function setFieldError(field, msg) {
    if (!field) return;
    const holder = field.parentElement?.classList.contains('st-time')
      ? field.parentElement.parentElement
      : field.parentElement;
    if (!holder) return;
    const key = field.id || field.name || 'field';
    let errEl = holder.querySelector(`[data-error-for="${key}"]`);
    if (msg) {
      field.classList.add('has-error');
      field.setAttribute('aria-invalid', 'true');
      if (!errEl) {
        errEl = document.createElement('p');
        errEl.className = 'text-[13px] font-semibold text-rose-600 mt-1';
        errEl.setAttribute('data-error-for', key);
        errEl.setAttribute('role', 'alert');
        holder.appendChild(errEl);
      }
      errEl.textContent = msg;
    } else {
      field.classList.remove('has-error');
      field.removeAttribute('aria-invalid');
      if (errEl) errEl.remove();
    }
  }

  function sanitizeInputValue(el) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    const rule = el.dataset.validate;
    if (rule === 'name') {
      const cleaned = el.value.replace(/[0-9]/g, '');
      if (el.value !== cleaned) el.value = cleaned;
    } else if (rule === 'phone') {
      const cleaned = el.value.replace(/[^0-9+\-\s]/g, '').replace(/(?!^)\+/g, '');
      if (el.value !== cleaned) el.value = cleaned;
    } else if (rule === 'pin') {
      const cleaned = el.value.replace(/[^0-9]/g, '').slice(0, 6);
      if (el.value !== cleaned) el.value = cleaned;
    } else if (rule === 'year') {
      const cleaned = el.value.replace(/[^0-9]/g, '').slice(0, 4);
      if (el.value !== cleaned) el.value = cleaned;
    } else if (rule === 'dob') {
      const cleaned = el.value.replace(/[^0-9/]/g, '').slice(0, 10);
      if (el.value !== cleaned) el.value = cleaned;
    }
  }

  function validateField(el) {
    if (!el || el.disabled) return true;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) {
      return true;
    }
    const val = (el.value || '').trim();
    const rule = el.dataset.validate;
    const required = el.hasAttribute('required');

    if (required && !val) {
      setFieldError(el, 'This field is required.');
      return false;
    }
    if (!val) {
      setFieldError(el, '');
      return true;
    }

    if (rule === 'name') {
      if (!/^[A-Za-z][A-Za-z\s.&'\-]*$/.test(val)) {
        setFieldError(el, 'Enter letters and spaces only.');
        return false;
      }
    } else if (rule === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        setFieldError(el, 'Enter a valid email address.');
        return false;
      }
    } else if (rule === 'phone') {
      const digits = val.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15 || !/^\+?[0-9\s-]+$/.test(val)) {
        setFieldError(el, 'Enter a valid phone number (10 to 15 digits).');
        return false;
      }
    } else if (rule === 'pin') {
      if (!/^\d{6}$/.test(val)) {
        setFieldError(el, 'Enter a valid 6-digit PIN code.');
        return false;
      }
    } else if (rule === 'year') {
      const yr = Number(val);
      const currentYear = new Date().getFullYear();
      if (!/^\d{4}$/.test(val) || yr < 1900 || yr > currentYear) {
        setFieldError(el, `Enter a valid year between 1900 and ${currentYear}.`);
        return false;
      }
    } else if (rule === 'dob') {
      const m = val.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!m) {
        setFieldError(el, 'Use DD/MM/YYYY format.');
        return false;
      }
      const dd = Number(m[1]);
      const mm = Number(m[2]);
      const yyyy = Number(m[3]);
      const dt = new Date(yyyy, mm - 1, dd);
      const validCalendar =
        dt.getFullYear() === yyyy &&
        dt.getMonth() === mm - 1 &&
        dt.getDate() === dd &&
        yyyy >= 1920 &&
        dt <= new Date();
      if (!validCalendar) {
        setFieldError(el, 'Enter a valid date of birth.');
        return false;
      }
    } else if (rule === 'url') {
      if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(val)) {
        setFieldError(el, 'Enter a valid URL starting with http:// or https://.');
        return false;
      }
    } else if (rule === 'reg') {
      if (!/^[A-Za-z0-9\-\/\s]{3,40}$/.test(val)) {
        setFieldError(el, 'Enter a valid registration number.');
        return false;
      }
    }

    setFieldError(el, '');
    return true;
  }

  function validateContainer(container) {
    if (!container) return true;
    let firstInvalid = null;
    container.querySelectorAll('input, textarea, select').forEach(el => {
      if (el.offsetParent === null && el.type !== 'hidden') return;
      if (!validateField(el) && !firstInvalid) {
        firstInvalid = el;
      }
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  function setupGlobalValidation() {
    document.addEventListener('input', e => {
      if (!root.contains(e.target) && !e.target.closest('.settings-modal-overlay')) return;
      sanitizeInputValue(e.target);
      validateField(e.target);
    });
    document.addEventListener('paste', e => {
      if (!root.contains(e.target) && !e.target.closest('.settings-modal-overlay')) return;
      setTimeout(() => {
        sanitizeInputValue(e.target);
        validateField(e.target);
      }, 0);
    });
    document.addEventListener('change', e => {
      if (!root.contains(e.target) && !e.target.closest('.settings-modal-overlay')) return;
      validateField(e.target);
    });
  }

  /* ─── Persistence for Form Controls ───────────────────────────────── */
  function controlKey(el, idx) {
    if (el.name) return 'name:' + el.name + (el.type === 'radio' ? ':' + el.value : '');
    if (el.id) return 'id:' + el.id;
    return 'idx:' + idx;
  }

  function persistPanelControls(panel) {
    if (!panel) return;
    const saved = getSavedState();
    const panelKey = panel.dataset.tabPanel;
    const data = {};
    panel.querySelectorAll('input, select, textarea').forEach((el, idx) => {
      if (el.type === 'file') return;
      data[controlKey(el, idx)] = (el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value;
    });
    saved[panelKey] = data;
    setSavedState(saved);
  }

  function restorePanelControls() {
    const saved = getSavedState();
    document.querySelectorAll('.settings-tab-panel').forEach(panel => {
      const data = saved[panel.dataset.tabPanel];
      if (!data) return;
      panel.querySelectorAll('input, select, textarea').forEach((el, idx) => {
        if (el.type === 'file') return;
        const val = data[controlKey(el, idx)];
        if (val === undefined) return;
        if (el.type === 'checkbox' || el.type === 'radio') {
          el.checked = Boolean(val);
        } else {
          el.value = val;
        }
      });
    });
  }

  /* ─── Modals ──────────────────────────────────────────────────────── */
  let lastFocusedTrigger = null;

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    lastFocusedTrigger = document.activeElement;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.classList.add('overflow-hidden');
    const firstInput = modal.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), button:not([data-close-modal])');
    if (firstInput) setTimeout(() => firstInput.focus(), 20);
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    if (!document.querySelector('.settings-modal-overlay.flex')) {
      document.body.classList.remove('overflow-hidden');
    }
    if (lastFocusedTrigger && typeof lastFocusedTrigger.focus === 'function') {
      lastFocusedTrigger.focus();
      lastFocusedTrigger = null;
    }
  }

  function closeAllModals() {
    document.querySelectorAll('.settings-modal-overlay.flex').forEach(m => {
      m.classList.add('hidden');
      m.classList.remove('flex');
    });
    document.body.classList.remove('overflow-hidden');
  }

  /* ─── Tabs & Sub-view Navigation ──────────────────────────────────── */
  const tabButtons = Array.from(document.querySelectorAll('.settings-tab-btn'));
  const tabPanels = Array.from(document.querySelectorAll('.settings-tab-panel'));

  function revealActiveTab(btn) {
    const bar = btn?.parentElement;
    if (!bar) return;
    const left = btn.offsetLeft;
    const right = left + btn.offsetWidth;
    if (left < bar.scrollLeft) {
      bar.scrollLeft = Math.max(0, left - 16);
    } else if (right > bar.scrollLeft + bar.clientWidth) {
      bar.scrollLeft = right - bar.clientWidth + 16;
    }
  }

  function showSubView(tabKey, viewName) {
    const panel = document.querySelector(`.settings-tab-panel[data-tab-panel="${tabKey}"]`);
    if (!panel) return;
    const targetView = viewName || 'main';
    panel.querySelectorAll('.sub-view-screen').forEach(sv => {
      sv.classList.toggle('hidden', sv.dataset.viewName !== targetView);
    });

    const isAddLocation = tabKey === 'doc_practice' && targetView === 'add_location';
    const tabsBar = document.getElementById('doctor-tabs-bar');
    const idStrip = document.getElementById('identity-strip');
    if (tabsBar) tabsBar.classList.toggle('hidden', isAddLocation);
    if (idStrip) idStrip.classList.toggle('hidden', isAddLocation);
  }

  function activateTab(tabKey, viewName) {
    const targetPanel = document.querySelector(`.settings-tab-panel[data-tab-panel="${tabKey}"]`);
    if (!targetPanel) return;

    tabButtons.forEach(btn => {
      const active = btn.dataset.tab === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) revealActiveTab(btn);
    });

    tabPanels.forEach(panel => {
      panel.classList.toggle('hidden', panel.dataset.tabPanel !== tabKey);
    });

    showSubView(tabKey, viewName || 'main');

    const headerIcons = document.getElementById('header-icons');
    if (headerIcons) {
      headerIcons.classList.toggle('hidden', tabKey === 'doc_profile');
    }

    const searchInput = document.getElementById('settings-search-input');
    if (searchInput && searchInput.value.trim()) {
      applySearchFilter(searchInput.value);
    } else {
      document.getElementById('settings-search-empty')?.classList.add('hidden');
    }

    try {
      sessionStorage.setItem(TAB_KEY, tabKey);
    } catch (_) {
      /* ignore */
    }
  }

  function setupTabKeyboardNav() {
    const bar = document.getElementById('doctor-tabs-bar');
    if (!bar) return;
    bar.addEventListener('keydown', e => {
      const idx = tabButtons.indexOf(document.activeElement);
      if (idx === -1) return;
      let next = null;
      if (e.key === 'ArrowRight') next = tabButtons[(idx + 1) % tabButtons.length];
      else if (e.key === 'ArrowLeft') next = tabButtons[(idx - 1 + tabButtons.length) % tabButtons.length];
      else if (e.key === 'Home') next = tabButtons[0];
      else if (e.key === 'End') next = tabButtons[tabButtons.length - 1];
      if (next) {
        e.preventDefault();
        next.focus();
        activateTab(next.dataset.tab);
      }
    });
  }

  /* ─── Search Filter ───────────────────────────────────────────────── */
  function applySearchFilter(rawQuery) {
    const q = (rawQuery || '').trim().toLowerCase();
    const activePanel = document.querySelector('.settings-tab-panel:not(.hidden)');
    const emptyState = document.getElementById('settings-search-empty');
    if (!activePanel) return;

    const visibleCards = activePanel.querySelectorAll('.sub-view-screen:not(.hidden) .st-card');
    let matchCount = 0;
    visibleCards.forEach(card => {
      if (!q) {
        card.classList.remove('hidden');
        matchCount++;
      } else {
        const match = card.textContent.toLowerCase().includes(q);
        card.classList.toggle('hidden', !match);
        if (match) matchCount++;
      }
    });

    if (emptyState) {
      emptyState.classList.toggle('hidden', !q || matchCount > 0);
    }
  }

  function setupSearch() {
    const input = document.getElementById('settings-search-input');
    if (!input) return;
    input.addEventListener('input', () => applySearchFilter(input.value));
  }

  /* ─── Tab 1: Doctor Profile (Edit Cards, Identity Sync, Logo, Map, Docs) ── */
  function syncDoctorIdentityUI() {
    const dispName = document.getElementById('doc_display_name')?.value.trim();
    const fullName = document.getElementById('doc_full_name')?.value.trim();
    const spec = document.getElementById('doc_specialization')?.value.trim() || 'General Physician';
    const qual = document.getElementById('doc_qualification')?.value.trim() || 'MBBS,MD';
    const regNo = document.getElementById('doc_reg_number')?.value.trim() || 'MCI-12345';
    const bio = document.getElementById('doc_short_bio')?.value.trim() || '';
    const phone = document.getElementById('doc_phone')?.value.trim() || '';
    const email = document.getElementById('doc_email')?.value.trim() || '';
    const area = document.getElementById('doc_addr_area')?.value.trim() || '';
    const city = document.getElementById('doc_addr_city')?.value.trim() || '';
    const state = document.getElementById('doc_addr_state')?.value.trim() || '';
    const pin = document.getElementById('doc_addr_pin')?.value.trim() || '';

    const activeName = dispName || fullName || 'Dr Priya Sharma';
    window.syncSidebarDisplayName?.(activeName);

    const identityName = document.getElementById('identity-name');

    const previewName = document.getElementById('preview-doc-name');
    const previewSpec = document.getElementById('preview-doc-spec');
    const previewBio = document.getElementById('preview-doc-bio');
    const previewAddr = document.getElementById('preview-doc-address');
    const previewPhone = document.getElementById('preview-doc-phone');
    const previewEmail = document.getElementById('preview-doc-email');
    const verifEmail = document.getElementById('verif-email-val');
    const verifMobile = document.getElementById('verif-mobile-val');
    const docHolder = document.getElementById('doc-preview-holder');
    const docReg = document.getElementById('doc-preview-reg');
    if (identityName) identityName.textContent = activeName;

    if (previewName) previewName.textContent = activeName;
    if (previewSpec) previewSpec.textContent = `${spec} · ${qual} · Reg: ${regNo}`;
    if (previewBio) previewBio.textContent = bio;
    if (previewAddr) previewAddr.textContent = [area, city, state, pin].filter(Boolean).join(', ');
    if (previewPhone) previewPhone.textContent = phone;
    if (previewEmail) previewEmail.textContent = email;
    if (verifEmail && email) verifEmail.textContent = email;
    if (verifMobile && phone) {
      const digits = phone.replace(/\D/g, '');
      const tail = digits.slice(-5) || '04821';
      verifMobile.textContent = `+91 ........${tail} Verified`;
    }
    if (docHolder) docHolder.textContent = activeName;
    if (docReg) docReg.textContent = `Reg #${regNo}`;
  }

  function setupBioCounter() {
    const bio = document.getElementById('doc_short_bio');
    const counter = document.getElementById('doc-bio-count');
    if (!bio || !counter) return;
    const refresh = () => { counter.textContent = String(bio.value.length); };
    bio.addEventListener('input', refresh);
    refresh();
  }

  function setupEditCards() {
    document.querySelectorAll('[data-edit-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.editToggle;
        const card = document.querySelector(`[data-edit-card="${key}"]`);
        if (!card) return;
        const fields = card.querySelectorAll('.settings-field');
        const isEditing = btn.dataset.editing === 'true';

        if (isEditing) {
          if (!validateContainer(card)) {
            toast('Please fix the highlighted errors before saving.', 'warning');
            return;
          }
          fields.forEach(f => { f.disabled = true; });
          btn.dataset.editing = 'false';
          btn.textContent = 'Edit Details';
          syncDoctorIdentityUI();
          toast('Edits are pending. Click Save Changes to keep them.', 'info');
        } else {
          fields.forEach(f => { f.disabled = false; });
          btn.dataset.editing = 'true';
          btn.textContent = 'Done';
          const firstField = card.querySelector('.settings-field:not([disabled])');
          if (firstField) firstField.focus();
        }
      });
    });

    ['doc_display_name', 'doc_full_name', 'doc_specialization', 'doc_qualification', 'doc_reg_number', 'doc_phone', 'doc_email', 'doc_short_bio']
      .forEach(id => {
        document.getElementById(id)?.addEventListener('input', syncDoctorIdentityUI);
      });
  }

  function setupLogoModals() {
    const fileInput = document.getElementById('doc-logo-input');
    const errEl = document.getElementById('doc-logo-error');
    const fileNameEl = document.getElementById('doc-logo-filename');
    const modalPreview = document.getElementById('doc-logo-modal-preview');
    const mainPreview = document.getElementById('doc-logo-preview');
    const pubPreview = document.getElementById('preview-doc-avatar');

    let pendingDataUrl = null;
    let pendingFile = null;

    function applyLogoVisual(dataUrl) {
      const saved = getSavedState();
      if (dataUrl) {
        const imgTag = `<img src="${dataUrl}" alt="Doctor logo" class="w-full h-full object-cover" />`;
        if (mainPreview) mainPreview.innerHTML = imgTag;
        if (modalPreview) modalPreview.innerHTML = imgTag;
        if (pubPreview) pubPreview.innerHTML = imgTag;
        saved.logoDataUrl = dataUrl;
      } else {
        const initials = getDoctorInitials();
        if (mainPreview) mainPreview.textContent = initials;
        if (modalPreview) modalPreview.textContent = initials;
        if (pubPreview) pubPreview.textContent = initials;
        delete saved.logoDataUrl;
      }
      setSavedState(saved);
    }

    function getDoctorInitials() {
      const name = (document.getElementById('doc_display_name')?.value || 'Sunrise Diagnostics').replace(/^Dr\.?\s+/i, '').trim();
      const parts = name.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
      return (parts[0] || 'SD').slice(0, 2).toUpperCase();
    }

    const savedLogo = getSavedState().logoDataUrl;
    if (savedLogo) {
      applyLogoVisual(savedLogo);
    }

    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      errEl?.classList.add('hidden');

      if (!['image/png', 'image/jpeg'].includes(file.type)) {
        if (errEl) {
          errEl.textContent = 'Only PNG or JPG images are allowed.';
          errEl.classList.remove('hidden');
        }
        fileInput.value = '';
        pendingDataUrl = null;
        pendingFile = null;
        return;
      }
      if (file.size > MAX_LOGO_BYTES) {
        if (errEl) {
          errEl.textContent = 'File exceeds 2 MB limit.';
          errEl.classList.remove('hidden');
        }
        fileInput.value = '';
        pendingDataUrl = null;
        pendingFile = null;
        return;
      }

      pendingFile = file;
      if (fileNameEl) fileNameEl.textContent = file.name;
      const reader = new FileReader();
      reader.onload = ev => {
        pendingDataUrl = ev.target?.result || null;
        if (modalPreview && pendingDataUrl) {
          modalPreview.innerHTML = `<img src="${pendingDataUrl}" alt="Logo preview" class="w-full h-full object-cover" />`;
        }
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('btn-save-doc-logo')?.addEventListener('click', async () => {
      if (!pendingDataUrl || !pendingFile) {
        if (errEl) {
          errEl.textContent = 'Please select a PNG or JPG image first.';
          errEl.classList.remove('hidden');
        }
        return;
      }

      const saveButton = document.getElementById('btn-save-doc-logo');
      const originalButtonText = saveButton?.textContent || 'Save Logo';
      if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';
      }
      try {
        const formData = new FormData();
        formData.append('profile_photo', pendingFile);
        const response = await fetch(fileInput.dataset.profileUploadUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'X-CSRFToken': document.querySelector('meta[name="csrf-token"]')?.content || '',
          },
          body: formData,
        });
        const result = await response.json();
        if (!response.ok || !result.success || !result.image_url) {
          throw new Error(result.error || result.message || 'Unable to update the profile image.');
        }

        const imageUrl = `${result.image_url}${result.image_url.includes('?') ? '&' : '?'}v=${Date.now()}`;
        applyLogoVisual(imageUrl);
        document.querySelectorAll('.header-profile-photo, #identity-avatar-img, #admin-profile-photo, #sidebar-profile-photo')
          .forEach(image => {
            image.src = imageUrl;
            image.classList.remove('hidden');
          });
        document.getElementById('sidebar-profile-initials')?.classList.add('hidden');
        pendingDataUrl = null;
        pendingFile = null;
        if (fileInput) fileInput.value = '';
        closeModal('modal-upload-logo');
        toast('Profile logo updated.', 'success');
      } catch (error) {
        if (errEl) {
          errEl.textContent = error.message || 'Unable to update the profile image.';
          errEl.classList.remove('hidden');
        }
        toast(error.message || 'Unable to update the profile image.', 'error');
      } finally {
        if (saveButton) {
          saveButton.disabled = false;
          saveButton.textContent = originalButtonText;
        }
      }
    });

    document.getElementById('btn-confirm-remove-doc-logo')?.addEventListener('click', () => {
      pendingDataUrl = null;
      pendingFile = null;
      if (fileInput) fileInput.value = '';
      if (fileNameEl) fileNameEl.textContent = 'No file selected';
      applyLogoVisual(null);
      closeModal('modal-remove-logo');
      toast('Profile logo removed.', 'info');
    });
  }

  function setupMapPinAndGeolocation() {
    const mapBox = document.getElementById('doc-map-preview');
    const pin = document.getElementById('doc-map-pin');
    const caption = document.getElementById('doc-map-caption');
    const geoBtn = document.getElementById('btn-use-current-location');

    if (mapBox && pin) {
      let dragging = false;
      const savedPin = getSavedState().mapPin;
      if (savedPin) {
        pin.style.left = savedPin.x + '%';
        pin.style.top = savedPin.y + '%';
        if (savedPin.label && caption) caption.textContent = savedPin.label;
      }

      const updatePinPosition = (clientX, clientY) => {
        const rect = mapBox.getBoundingClientRect();
        const xPct = Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100));
        const yPct = Math.max(20, Math.min(90, ((clientY - rect.top) / rect.height) * 100));
        pin.style.left = xPct.toFixed(1) + '%';
        pin.style.top = yPct.toFixed(1) + '%';
        const lat = (19.1136 + (50 - yPct) * 0.002).toFixed(4);
        const lng = (72.8697 + (xPct - 50) * 0.002).toFixed(4);
        const label = `Pinned location (${lat}, ${lng}) — drag pin to adjust`;
        if (caption) caption.textContent = label;
        const saved = getSavedState();
        saved.mapPin = { x: Number(xPct.toFixed(1)), y: Number(yPct.toFixed(1)), label };
        setSavedState(saved);
      };

      pin.addEventListener('pointerdown', e => {
        dragging = true;
        pin.setPointerCapture(e.pointerId);
      });
      pin.addEventListener('pointermove', e => {
        if (!dragging) return;
        updatePinPosition(e.clientX, e.clientY);
      });
      pin.addEventListener('pointerup', () => {
        if (dragging) {
          dragging = false;
          toast('Practice pin location updated.', 'success');
        }
      });
      mapBox.addEventListener('click', e => {
        if (e.target.closest('#doc-map-pin')) return;
        updatePinPosition(e.clientX, e.clientY);
        toast('Practice pin moved.', 'info');
      });
    }

    geoBtn?.addEventListener('click', () => {
      if (!navigator.geolocation) {
        toast('Geolocation is not supported by this browser.', 'warning');
        return;
      }
      geoBtn.disabled = true;
      const origText = geoBtn.textContent;
      geoBtn.textContent = 'Locating...';

      navigator.geolocation.getCurrentPosition(
        pos => {
          geoBtn.disabled = false;
          geoBtn.textContent = origText;
          const lat = pos.coords.latitude.toFixed(4);
          const lng = pos.coords.longitude.toFixed(4);
          if (pin) {
            pin.style.left = '50%';
            pin.style.top = '48%';
          }
          if (caption) {
            caption.textContent = `Current location pinned (${lat}, ${lng})`;
          }
          const saved = getSavedState();
          saved.mapPin = { x: 50, y: 48, label: caption?.textContent || '' };
          setSavedState(saved);
          toast('Current location detected and pinned.', 'success');
        },
        () => {
          geoBtn.disabled = false;
          geoBtn.textContent = origText;
          if (caption) {
            caption.textContent = 'Default practice area pinned (Andheri East, Mumbai)';
          }
          toast('Unable to read GPS; kept current practice area pin.', 'info');
        },
        { timeout: 6000 }
      );
    });
  }

  function setupVerificationDocuments() {
    let activeDocTitle = '';
    const fileInput = document.getElementById('doc-verif-file-input');
    const fileNameEl = document.getElementById('doc-verif-file-name');
    const errEl = document.getElementById('doc-verif-error');

    const savedDocs = getSavedState().docs || {};
    Object.keys(savedDocs).forEach(docTitle => {
      updateDocumentRow(docTitle, savedDocs[docTitle].fileName, savedDocs[docTitle].date, savedDocs[docTitle].status);
    });

    function updateDocumentRow(docTitle, fileName, dateLabel, statusLabel) {
      const row = document.querySelector(`[data-doc-row="${docTitle}"]`);
      if (!row) return;
      const dateEl = row.querySelector('[data-doc-date]');
      const statusEl = row.querySelector('[data-doc-status]');
      const actionsEl = row.querySelector('[data-doc-actions]');

      if (dateEl) {
        dateEl.textContent = dateLabel;
        dateEl.classList.remove('text-slate-400');
      }
      if (statusEl) {
        statusEl.textContent = statusLabel;
        statusEl.className = statusLabel === 'Verified' ? 'st-pill green' : 'st-pill amber';
      }
      if (actionsEl) {
        actionsEl.innerHTML = `
          <div class="inline-flex items-center justify-center gap-3">
            <button type="button" data-view-doc="${escapeHtml(docTitle)}" data-doc-file="${escapeHtml(fileName)}"
                    class="text-[#007bff] hover:text-blue-700 cursor-pointer" aria-label="View ${escapeHtml(docTitle)}" title="View Document">
              <span class="material-symbols-outlined text-[20px]">visibility</span>
            </button>
            <button type="button" data-replace-doc="${escapeHtml(docTitle)}"
                    class="text-amber-500 hover:text-amber-600 cursor-pointer" aria-label="Replace ${escapeHtml(docTitle)}" title="Replace Document">
              <span class="material-symbols-outlined text-[20px]">sync</span>
            </button>
          </div>`;
      }
    }

    document.addEventListener('click', e => {
      const viewBtn = e.target.closest('[data-view-doc]');
      if (viewBtn) {
        const title = viewBtn.dataset.viewDoc;
        const file = viewBtn.dataset.docFile || 'document.pdf';
        const row = viewBtn.closest('[data-doc-row]');
        const statusText = row?.querySelector('[data-doc-status]')?.textContent || 'Verified';

        document.getElementById('doc-preview-title').textContent = title;
        document.getElementById('doc-preview-filename').textContent = file;
        const subEl = document.getElementById('doc-preview-subtitle');
        if (subEl) {
          subEl.textContent = statusText === 'Pending Review' ? 'Pending Verification' : 'Verified Document';
          subEl.className = statusText === 'Pending Review'
            ? 'text-[13px] text-amber-600 font-semibold'
            : 'text-[13px] text-emerald-600 font-semibold';
        }
        openModal('modal-document-preview');
        return;
      }

      const repBtn = e.target.closest('[data-replace-doc]');
      if (repBtn) {
        activeDocTitle = repBtn.dataset.replaceDoc;
        openModal('modal-replace-document');
        return;
      }

      const addBtn = e.target.closest('[data-add-doc]');
      if (addBtn) {
        activeDocTitle = addBtn.dataset.addDoc;
        document.getElementById('add-doc-modal-title').textContent = 'Add ' + activeDocTitle;
        if (fileInput) fileInput.value = '';
        fileNameEl?.classList.add('hidden');
        errEl?.classList.add('hidden');
        openModal('modal-add-document');
      }
    });

    document.getElementById('btn-proceed-replace-doc')?.addEventListener('click', () => {
      closeModal('modal-replace-document');
      document.getElementById('add-doc-modal-title').textContent = 'Replace ' + activeDocTitle;
      if (fileInput) fileInput.value = '';
      fileNameEl?.classList.add('hidden');
      errEl?.classList.add('hidden');
      openModal('modal-add-document');
    });

    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      errEl?.classList.add('hidden');
      if (!file) return;
      const allowed = ['application/pdf', 'image/png', 'image/jpeg'];
      if (!allowed.includes(file.type)) {
        if (errEl) {
          errEl.textContent = 'Only PDF, PNG, or JPG files are allowed.';
          errEl.classList.remove('hidden');
        }
        fileInput.value = '';
        fileNameEl?.classList.add('hidden');
        return;
      }
      if (file.size > MAX_DOC_BYTES) {
        if (errEl) {
          errEl.textContent = 'File exceeds 5 MB limit.';
          errEl.classList.remove('hidden');
        }
        fileInput.value = '';
        fileNameEl?.classList.add('hidden');
        return;
      }
      if (fileNameEl) {
        fileNameEl.textContent = 'Selected: ' + file.name;
        fileNameEl.classList.remove('hidden');
      }
    });

    document.getElementById('btn-confirm-add-doc')?.addEventListener('click', () => {
      const file = fileInput?.files?.[0];
      if (!file) {
        if (errEl) {
          errEl.textContent = 'Please select a document file to upload.';
          errEl.classList.remove('hidden');
        }
        return;
      }
      const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      updateDocumentRow(activeDocTitle, file.name, today, 'Pending Review');

      const saved = getSavedState();
      saved.docs = saved.docs || {};
      saved.docs[activeDocTitle] = { fileName: file.name, date: today, status: 'Pending Review' };
      setSavedState(saved);

      closeModal('modal-add-document');
      toast(`${activeDocTitle} uploaded for review.`, 'success');
    });

    document.getElementById('btn-download-preview-doc')?.addEventListener('click', () => {
      const file = document.getElementById('doc-preview-filename')?.textContent || 'document.pdf';
      const title = document.getElementById('doc-preview-title')?.textContent || 'Document';
      const holder = document.getElementById('doc-preview-holder')?.textContent || 'Doctor';
      const blob = new Blob([`${title}\nHolder: ${holder}\nFile: ${file}`], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.replace(/\.[^.]+$/, '') + '.txt';
      a.click();
      URL.revokeObjectURL(url);
      toast('Document downloaded.', 'success');
    });

    document.getElementById('btn-share-doc-profile')?.addEventListener('click', () => {
      const url = window.location.href;
      if (navigator.share) {
        navigator.share({ title: document.getElementById('preview-doc-name')?.textContent || 'Doctor Profile', url }).catch(() => {});
      } else if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).then(() => toast('Public profile link copied.', 'success'));
      } else {
        toast('Profile link ready to share.', 'info');
      }
    });
  }

  /* ─── Tab 2: Practice Location & Hours ────────────────────────────── */
  function setupPracticeLocations() {
    const listEl = document.getElementById('practice-location-list');
    const form = document.getElementById('practice-location-form');
    const formTitle = document.getElementById('practice-loc-form-title');
    const submitBtn = document.getElementById('btn-submit-location');

    let locations = getSavedState().locations || [
      {
        id: 'loc-1',
        name: 'Apollo City Clinic',
        address: 'Andheri East, Mumbai City',
        pin: '400062',
        fullAddress: '',
        badge: 'Primary',
        hours: {
          wdOpen: true,
          wdSlot1From: '09:00',
          wdSlot1To: '13:30',
          wdSlot2From: '16:00',
          wdSlot2To: '20:30',
          sunOpen: false,
          sunFrom: '09:00',
          sunTo: '13:00',
        },
      },
      {
        id: 'loc-2',
        name: 'Apollo Wellness Center',
        address: 'Andheri East, Mumbai City',
        pin: '400062',
        fullAddress: '',
        badge: 'Secondary',
        hours: {
          wdOpen: true,
          wdSlot1From: '09:00',
          wdSlot1To: '13:30',
          wdSlot2From: '16:00',
          wdSlot2To: '20:30',
          sunOpen: false,
          sunFrom: '09:00',
          sunTo: '13:00',
        },
      },
    ];

    let editingLocId = null;
    let activeHoursLocId = null;

    function formatLocationHoursSummary(h) {
      const wdText = h.wdOpen
        ? `Mon - Sat ${to12Hour(h.wdSlot1From)} - ${to12Hour(h.wdSlot1To)} | ${to12Hour(h.wdSlot2From)} - ${to12Hour(h.wdSlot2To)}`
        : 'Mon - Sat Closed';
      const sunText = h.sunOpen
        ? `Sun: ${to12Hour(h.sunFrom)} - ${to12Hour(h.sunTo)}`
        : 'Sun: Closed';
      return `${wdText} ${sunText}`;
    }

    function saveLocationsState() {
      const saved = getSavedState();
      saved.locations = locations;
      setSavedState(saved);
    }

    function renderLocations() {
      if (!listEl) return;
      listEl.innerHTML = locations.map(loc => `
        <div class="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-white" data-location-card data-location-id="${escapeHtml(loc.id)}">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-3.5 min-w-0">
              <span class="doc-tile-icon rounded-full"><span class="material-symbols-outlined text-[20px]">location_on</span></span>
              <div class="min-w-0">
                <h4 class="text-[17px] font-bold text-[#0F172A] truncate" data-loc-name>${escapeHtml(loc.name)}</h4>
                <p class="text-[14px] text-slate-500 mt-0.5" data-loc-address>${escapeHtml(loc.address)}${loc.pin ? ' ' + escapeHtml(loc.pin) : ''}</p>
                <p class="text-[13px] text-slate-500 mt-1.5 flex items-center gap-1.5 flex-wrap" data-loc-hours>
                  <span class="material-symbols-outlined text-[16px] text-slate-400">schedule</span>
                  <span data-loc-hours-text>${escapeHtml(formatLocationHoursSummary(loc.hours))}</span>
                </p>
              </div>
            </div>
            <span class="st-pill blue shrink-0" data-loc-badge>${escapeHtml(loc.badge || 'Secondary')}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
            <button type="button" class="st-btn w-full text-[15px] !py-2.5 action-edit-location" data-location-id="${escapeHtml(loc.id)}">
              <span class="material-symbols-outlined text-[18px]">edit_square</span>
              <span>Edit details</span>
            </button>
            <button type="button" class="st-btn w-full text-[15px] !py-2.5 action-open-hours" data-location-id="${escapeHtml(loc.id)}">
              <span class="material-symbols-outlined text-[18px]">schedule</span>
              <span>Operating hours</span>
            </button>
          </div>
        </div>
      `).join('');
    }

    renderLocations();

    document.getElementById('btn-add-practice-location')?.addEventListener('click', () => {
      editingLocId = null;
      form?.reset();
      form?.querySelectorAll('.has-error').forEach(el => setFieldError(el, ''));
      if (formTitle) formTitle.textContent = 'Add Practice Location';
      if (submitBtn) submitBtn.textContent = 'Add Location';
      showSubView('doc_practice', 'add_location');
    });

    listEl?.addEventListener('click', e => {
      const editBtn = e.target.closest('.action-edit-location');
      if (editBtn) {
        const loc = locations.find(l => l.id === editBtn.dataset.locationId);
        if (!loc) return;
        editingLocId = loc.id;
        form?.querySelectorAll('.has-error').forEach(el => setFieldError(el, ''));
        document.getElementById('pl_name').value = loc.name || '';
        document.getElementById('pl_address').value = loc.address || '';
        document.getElementById('pl_pin').value = loc.pin || '';
        document.getElementById('pl_full_address').value = loc.fullAddress || '';
        if (formTitle) formTitle.textContent = 'Edit Practice Location';
        if (submitBtn) submitBtn.textContent = 'Save Location';
        showSubView('doc_practice', 'add_location');
        return;
      }

      const hoursBtn = e.target.closest('.action-open-hours');
      if (hoursBtn) {
        const loc = locations.find(l => l.id === hoursBtn.dataset.locationId);
        if (!loc) return;
        activeHoursLocId = loc.id;
        openOperatingHoursModal(loc);
      }
    });

    form?.addEventListener('submit', e => {
      e.preventDefault();
      if (!validateContainer(form)) {
        toast('Please fill all required location fields correctly.', 'warning');
        return;
      }
      const name = document.getElementById('pl_name').value.trim();
      const address = document.getElementById('pl_address').value.trim();
      const pin = document.getElementById('pl_pin').value.trim();
      const fullAddress = document.getElementById('pl_full_address').value.trim();

      if (editingLocId) {
        const idx = locations.findIndex(l => l.id === editingLocId);
        if (idx !== -1) {
          locations[idx] = { ...locations[idx], name, address, pin, fullAddress };
        }
        toast(`Practice location "${name}" updated.`, 'success');
      } else {
        locations.push({
          id: 'loc-' + Date.now(),
          name,
          address,
          pin,
          fullAddress,
          badge: 'Secondary',
          hours: {
            wdOpen: true,
            wdSlot1From: '09:00',
            wdSlot1To: '13:30',
            wdSlot2From: '16:00',
            wdSlot2To: '20:30',
            sunOpen: false,
            sunFrom: '09:00',
            sunTo: '13:00',
          },
        });
        toast(`Practice location "${name}" added.`, 'success');
      }

      saveLocationsState();
      renderLocations();
      showSubView('doc_practice', 'main');
    });

    /* Operating Hours Modal Controls */
    let draftHours = null;

    function refreshOperatingHoursDisplay() {
      if (!draftHours) return;
      const wdPill = document.getElementById('op-weekday-pill');
      const wdDisp = document.getElementById('op-weekday-display');
      const sunPill = document.getElementById('op-sunday-pill');
      const sunDisp = document.getElementById('op-sunday-display');
      const sunText = document.getElementById('op-sun-text');

      if (wdPill) {
        wdPill.textContent = draftHours.wdOpen ? 'Open' : 'Closed';
        wdPill.className = draftHours.wdOpen ? 'st-pill blue text-[12px]' : 'st-pill rose text-[12px]';
      }
      if (wdDisp) {
        if (draftHours.wdOpen) {
          wdDisp.className = 'flex-1 bg-[#dff0fb] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-4 text-[13px] font-semibold text-slate-700';
          wdDisp.innerHTML = `
            <span class="inline-flex items-center gap-1.5"><span class="material-symbols-outlined text-[17px] text-slate-600">schedule</span><span>${escapeHtml(to12Hour(draftHours.wdSlot1From))} - ${escapeHtml(to12Hour(draftHours.wdSlot1To))}</span></span>
            <span class="inline-flex items-center gap-1.5"><span class="material-symbols-outlined text-[17px] text-slate-600">schedule</span><span>${escapeHtml(to12Hour(draftHours.wdSlot2From))} - ${escapeHtml(to12Hour(draftHours.wdSlot2To))}</span></span>`;
        } else {
          wdDisp.className = 'flex-1 bg-rose-100/80 text-rose-600 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-semibold';
          wdDisp.innerHTML = `<span class="material-symbols-outlined text-[18px]">block</span><span>Closed</span>`;
        }
      }

      if (sunPill) {
        sunPill.textContent = draftHours.sunOpen ? 'Open' : 'Closed';
        sunPill.className = draftHours.sunOpen ? 'st-pill blue text-[12px]' : 'st-pill rose text-[12px]';
      }
      if (sunDisp && sunText) {
        if (draftHours.sunOpen) {
          sunDisp.className = 'flex-1 bg-[#dff0fb] text-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-semibold';
          sunDisp.querySelector('.material-symbols-outlined').textContent = 'schedule';
          sunText.textContent = `${to12Hour(draftHours.sunFrom)} - ${to12Hour(draftHours.sunTo)}`;
        } else {
          sunDisp.className = 'flex-1 bg-rose-100/80 text-rose-600 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-semibold';
          sunDisp.querySelector('.material-symbols-outlined').textContent = 'block';
          sunText.textContent = `Closed · ${to12Hour(draftHours.sunFrom)} - ${to12Hour(draftHours.sunTo)}`;
        }
      }
    }

    function openOperatingHoursModal(loc) {
      draftHours = { ...loc.hours };
      document.getElementById('op-hours-clinic-name').textContent = loc.name;
      document.getElementById('op-hours-clinic-addr').textContent = loc.address;

      document.getElementById('op_wd_s1_from').value = draftHours.wdSlot1From;
      document.getElementById('op_wd_s1_to').value = draftHours.wdSlot1To;
      document.getElementById('op_wd_s2_from').value = draftHours.wdSlot2From;
      document.getElementById('op_wd_s2_to').value = draftHours.wdSlot2To;

      const sunOpenCheck = document.getElementById('op_sun_open');
      const sunFrom = document.getElementById('op_sun_from');
      const sunTo = document.getElementById('op_sun_to');
      sunOpenCheck.checked = draftHours.sunOpen;
      sunFrom.value = draftHours.sunFrom;
      sunTo.value = draftHours.sunTo;
      sunFrom.disabled = !draftHours.sunOpen;
      sunTo.disabled = !draftHours.sunOpen;

      document.getElementById('op-weekday-editor')?.classList.add('hidden');
      document.getElementById('op-sunday-editor')?.classList.add('hidden');
      refreshOperatingHoursDisplay();
      openModal('modal-operating-hours');
    }

    document.getElementById('op-toggle-weekday-collapse')?.addEventListener('click', () => {
      document.getElementById('op-weekday-body')?.classList.toggle('hidden');
    });
    document.getElementById('op-toggle-sunday-collapse')?.addEventListener('click', () => {
      document.getElementById('op-sunday-body')?.classList.toggle('hidden');
    });

    document.getElementById('op-edit-weekday-btn')?.addEventListener('click', () => {
      if (draftHours && !draftHours.wdOpen) {
        draftHours.wdOpen = true;
        refreshOperatingHoursDisplay();
      }
      document.getElementById('op-weekday-editor')?.classList.toggle('hidden');
    });

    document.getElementById('op-clear-weekday-btn')?.addEventListener('click', () => {
      if (!draftHours) return;
      draftHours.wdOpen = !draftHours.wdOpen;
      if (!draftHours.wdOpen) {
        document.getElementById('op-weekday-editor')?.classList.add('hidden');
      }
      refreshOperatingHoursDisplay();
      toast(draftHours.wdOpen ? 'Mon–Sat marked Open.' : 'Mon–Sat marked Closed.', 'info');
    });

    ['op_wd_s1_from', 'op_wd_s1_to', 'op_wd_s2_from', 'op_wd_s2_to'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', e => {
        if (!draftHours) return;
        if (id === 'op_wd_s1_from') draftHours.wdSlot1From = e.target.value;
        if (id === 'op_wd_s1_to') draftHours.wdSlot1To = e.target.value;
        if (id === 'op_wd_s2_from') draftHours.wdSlot2From = e.target.value;
        if (id === 'op_wd_s2_to') draftHours.wdSlot2To = e.target.value;
        refreshOperatingHoursDisplay();
      });
    });

    document.getElementById('op-edit-sunday-btn')?.addEventListener('click', () => {
      document.getElementById('op-sunday-editor')?.classList.toggle('hidden');
    });

    document.getElementById('op_sun_open')?.addEventListener('change', e => {
      if (!draftHours) return;
      draftHours.sunOpen = e.target.checked;
      document.getElementById('op_sun_from').disabled = !draftHours.sunOpen;
      document.getElementById('op_sun_to').disabled = !draftHours.sunOpen;
      refreshOperatingHoursDisplay();
    });

    ['op_sun_from', 'op_sun_to'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', e => {
        if (!draftHours) return;
        if (id === 'op_sun_from') draftHours.sunFrom = e.target.value;
        if (id === 'op_sun_to') draftHours.sunTo = e.target.value;
        refreshOperatingHoursDisplay();
      });
    });

    document.getElementById('btn-save-operating-hours')?.addEventListener('click', () => {
      if (!draftHours || !activeHoursLocId) return;
      if (draftHours.wdOpen) {
        if (draftHours.wdSlot1From >= draftHours.wdSlot1To) {
          toast('Weekday morning start time must be before end time.', 'error');
          return;
        }
        if (draftHours.wdSlot2From >= draftHours.wdSlot2To) {
          toast('Weekday evening start time must be before end time.', 'error');
          return;
        }
      }
      if (draftHours.sunOpen && draftHours.sunFrom >= draftHours.sunTo) {
        toast('Sunday start time must be before end time.', 'error');
        return;
      }

      const idx = locations.findIndex(l => l.id === activeHoursLocId);
      if (idx !== -1) {
        locations[idx].hours = { ...draftHours };
        saveLocationsState();
        renderLocations();
      }
      closeModal('modal-operating-hours');
      toast('Operating hours updated.', 'success');
    });
  }

  /* ─── Tab 3: Appointments Preferences ─────────────────────────────── */
  function setupAppointmentsPrefs() {
    const triggerBtn = document.getElementById('btn-approval-dropdown');
    const panel = document.getElementById('approval-options-panel');
    const labelEl = document.getElementById('approval-selected-label');
    const optionCards = Array.from(document.querySelectorAll('[data-approval-option]'));

    function syncSelectedApprovalCard(val) {
      if (labelEl) labelEl.textContent = val;
      optionCards.forEach(card => {
        const match = card.dataset.approvalOption === val;
        card.classList.toggle('is-selected', match);
        const radio = card.querySelector('input[type="radio"]');
        if (radio) radio.checked = match;
      });
    }

    const saved = getSavedState().apptApprovalMode;
    if (saved) syncSelectedApprovalCard(saved);

    triggerBtn?.addEventListener('click', () => {
      const hidden = panel.classList.toggle('hidden');
      triggerBtn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
    });

    document.addEventListener('click', e => {
      if (!panel || panel.classList.contains('hidden')) return;
      if (e.target.closest('#btn-approval-dropdown') || e.target.closest('#approval-options-panel')) return;
      panel.classList.add('hidden');
      triggerBtn?.setAttribute('aria-expanded', 'false');
    });

    optionCards.forEach(card => {
      card.addEventListener('click', () => {
        const val = card.dataset.approvalOption;
        syncSelectedApprovalCard(val);
        panel?.classList.add('hidden');
        triggerBtn?.setAttribute('aria-expanded', 'false');
        const state = getSavedState();
        state.apptApprovalMode = val;
        setSavedState(state);
      });
    });
  }

  /* ─── Tab 4: Consultation Preference & Edit View ──────────────────── */
  function setupConsultationPrefs() {
    const modeInput = document.getElementById('consult_booking_mode');
    const modeButtons = Array.from(document.querySelectorAll('[data-booking-mode]'));
    const smsBtn = document.getElementById('btn-toggle-sms-reminder');

    const morningEnable = document.getElementById('consult_morning_enabled');
    const morningStart = document.getElementById('consult_morning_start');
    const morningEnd = document.getElementById('consult_morning_end');
    const eveningEnable = document.getElementById('consult_evening_enabled');
    const eveningStart = document.getElementById('consult_evening_start');
    const eveningEnd = document.getElementById('consult_evening_end');

    const workingDayBtns = Array.from(document.querySelectorAll('[data-working-day]'));
    const closedDayBtns = Array.from(document.querySelectorAll('[data-closed-day]'));

    function applyBookingMode(mode) {
      if (modeInput) modeInput.value = mode;
      modeButtons.forEach(btn => {
        const active = btn.dataset.bookingMode === mode;
        btn.classList.toggle('is-selected', active);
        const radioIcon = btn.querySelector('[data-mode-radio]');
        if (radioIcon) {
          radioIcon.textContent = active ? 'check_circle' : 'radio_button_unchecked';
          radioIcon.className = `material-symbols-outlined text-[20px] ${active ? 'text-[#007bff]' : 'text-slate-400'}`;
        }
      });
    }

    function applySmsToggle(active) {
      if (!smsBtn) return;
      smsBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      smsBtn.textContent = active ? 'Active' : 'Inactive';
      smsBtn.className = active ? 'st-pill blue cursor-pointer' : 'st-pill gray cursor-pointer';
    }

    function syncSessionSummary() {
      const mOn = morningEnable?.checked ?? true;
      const eOn = eveningEnable?.checked ?? true;
      const mText = mOn ? `${morningStart.value.replace(/^0/, '')} - ${morningEnd.value.replace(/^0/, '')}` : 'Off';
      const eText = eOn ? `${eveningStart.value.replace(/^0/, '')} - ${eveningEnd.value.replace(/^0/, '')}` : 'Off';

      const mSum = document.getElementById('consult-morning-summary');
      const eSum = document.getElementById('consult-evening-summary');
      const eBadge = document.getElementById('consult-evening-badge');
      const bHours = document.getElementById('consult-booking-hours');
      const pubHours = document.getElementById('preview-doc-hours');

      if (mSum) mSum.textContent = mText;
      if (eSum) eSum.textContent = eText;
      if (eBadge) {
        eBadge.textContent = eOn ? 'Active' : 'Inactive';
        eBadge.className = eOn ? 'st-pill blue text-[13px]' : 'st-pill gray text-[13px]';
      }
      if (bHours) bHours.textContent = eOn ? eText : mText;
      if (pubHours) pubHours.textContent = [mOn ? mText : null, eOn ? eText : null].filter(Boolean).join(' · ') || 'Closed';

      if (morningStart && morningEnd) {
        morningStart.disabled = !mOn;
        morningEnd.disabled = !mOn;
      }
      if (eveningStart && eveningEnd) {
        eveningStart.disabled = !eOn;
        eveningEnd.disabled = !eOn;
      }
    }

    const saved = getSavedState();
    if (saved.consultBookingMode) applyBookingMode(saved.consultBookingMode);
    if (typeof saved.consultSmsActive === 'boolean') applySmsToggle(saved.consultSmsActive);
    if (Array.isArray(saved.consultWorkingDays)) {
      workingDayBtns.forEach(b => b.classList.toggle('is-active', saved.consultWorkingDays.includes(b.dataset.workingDay)));
    }
    if (Array.isArray(saved.consultClosedDays)) {
      closedDayBtns.forEach(b => b.classList.toggle('is-closed-active', saved.consultClosedDays.includes(b.dataset.closedDay)));
    }
    syncSessionSummary();

    modeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        applyBookingMode(btn.dataset.bookingMode);
        const st = getSavedState();
        st.consultBookingMode = btn.dataset.bookingMode;
        setSavedState(st);
      });
    });

    smsBtn?.addEventListener('click', () => {
      const next = smsBtn.getAttribute('aria-pressed') !== 'true';
      applySmsToggle(next);
      const st = getSavedState();
      st.consultSmsActive = next;
      setSavedState(st);
      toast(`SMS & Email reminders ${next ? 'enabled' : 'disabled'}.`, 'info');
    });

    workingDayBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const willActivate = !btn.classList.contains('is-active');
        btn.classList.toggle('is-active', willActivate);
        if (willActivate) {
          const closedMatch = document.querySelector(`[data-closed-day="${btn.dataset.workingDay}"]`);
          closedMatch?.classList.remove('is-closed-active');
        }
      });
    });

    closedDayBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const willClose = !btn.classList.contains('is-closed-active');
        btn.classList.toggle('is-closed-active', willClose);
        if (willClose) {
          const workMatch = document.querySelector(`[data-working-day="${btn.dataset.closedDay}"]`);
          workMatch?.classList.remove('is-active');
        }
      });
    });

    [morningEnable, eveningEnable, morningStart, morningEnd, eveningStart, eveningEnd].forEach(el => {
      el?.addEventListener('change', syncSessionSummary);
    });

    document.getElementById('btn-save-consultation')?.addEventListener('click', () => {
      const activeDays = workingDayBtns.filter(b => b.classList.contains('is-active')).map(b => b.dataset.workingDay);
      const closedDays = closedDayBtns.filter(b => b.classList.contains('is-closed-active')).map(b => b.dataset.closedDay);

      if (activeDays.length === 0) {
        toast('Please select at least one working day.', 'warning');
        return;
      }

      if (morningEnable?.checked) {
        const ms = parseTimeToMinutes(morningStart.value);
        const me = parseTimeToMinutes(morningEnd.value);
        if (ms !== null && me !== null && ms >= me) {
          toast('Morning session start time must be earlier than end time.', 'error');
          return;
        }
      }

      if (eveningEnable?.checked) {
        const es = parseTimeToMinutes(eveningStart.value);
        const ee = parseTimeToMinutes(eveningEnd.value);
        if (es !== null && ee !== null && es >= ee) {
          toast('Evening session start time must be earlier than end time.', 'error');
          return;
        }
      }

      syncSessionSummary();
      persistPanelControls(document.querySelector('[data-tab-panel="doc_consultation"]'));
      const st = getSavedState();
      st.consultWorkingDays = activeDays;
      st.consultClosedDays = closedDays;
      setSavedState(st);

      showSubView('doc_consultation', 'main');
      toast('Consultation schedule updated.', 'success');
    });
  }

  /* ─── Tab 5: Notification Settings & Quiet Hours ──────────────────── */
  function setupNotificationPrefs() {
    const quietToggle = document.getElementById('quiet_enabled');
    const quietStart = document.getElementById('quiet_start');
    const quietEnd = document.getElementById('quiet_end');

    function syncQuietFields() {
      const enabled = quietToggle?.checked ?? true;
      if (quietStart) quietStart.disabled = !enabled;
      if (quietEnd) quietEnd.disabled = !enabled;
    }

    syncQuietFields();

    quietToggle?.addEventListener('change', () => {
      syncQuietFields();
      toast(`Quiet hours ${quietToggle.checked ? 'enabled' : 'disabled'}.`, 'info');
    });

    // Notification preferences are submitted with the panel's Save Changes
    // button so toggling a field alone never changes the server-side setting.
  }

  /* ─── Tab 6: Prescription & Document Preference ───────────────────── */
  function setupPrescriptionPrefs() {
    const formatInput = document.getElementById('rx_format');
    const deliveryInput = document.getElementById('rx_delivery');
    const formatCards = Array.from(document.querySelectorAll('[data-rx-format]'));
    const deliveryPills = Array.from(document.querySelectorAll('[data-rx-delivery]'));

    function applyFormat(fmt) {
      if (formatInput) formatInput.value = fmt;
      formatCards.forEach(card => {
        const active = card.dataset.rxFormat === fmt;
        card.classList.toggle('is-selected', active);
        const check = card.querySelector('[data-rx-check]');
        if (check) check.classList.toggle('hidden', !active);
      });
    }

    function applyDelivery(deliv) {
      if (deliveryInput) deliveryInput.value = deliv;
      deliveryPills.forEach(pill => {
        const active = pill.dataset.rxDelivery === deliv;
        pill.classList.toggle('is-selected', active);
        const check = pill.querySelector('[data-delivery-check]');
        if (check) check.classList.toggle('hidden', !active);
      });
    }

    const saved = getSavedState();
    if (saved.rxFormat) applyFormat(saved.rxFormat);
    if (saved.rxDelivery) applyDelivery(saved.rxDelivery);

    formatCards.forEach(card => {
      card.addEventListener('click', () => {
        const val = card.dataset.rxFormat;
        applyFormat(val);
        const st = getSavedState();
        st.rxFormat = val;
        setSavedState(st);
      });
    });

    deliveryPills.forEach(pill => {
      pill.addEventListener('click', () => {
        const val = pill.dataset.rxDelivery;
        applyDelivery(val);
        const st = getSavedState();
        st.rxDelivery = val;
        setSavedState(st);
      });
    });
  }

  /* ─── Tab 7 & Security / Closure / Sign-Out Modals ────────────────── */
  function setupSecurityAndAccountModals() {
    let targetSessionItem = null;

    document.getElementById('doc-sessions-list')?.addEventListener('click', e => {
      const btn = e.target.closest('.action-session-logout');
      if (!btn) return;
      const sessionName = btn.dataset.sessionName || 'This Device';
      targetSessionItem = btn.closest('[data-session-item]');
      const label = document.getElementById('signout-target-device');
      if (label) label.textContent = sessionName;
      closeModal('modal-active-sessions');
      openModal('modal-signout-device');
    });

    document.getElementById('btn-confirm-signout-device')?.addEventListener('click', () => {
      if (targetSessionItem && targetSessionItem.dataset.sessionItem !== 'This Device') {
        targetSessionItem.remove();
        const remaining = document.querySelectorAll('#doc-sessions-list [data-session-item]').length;
        const countEl = document.getElementById('doc-session-count');
        if (countEl) countEl.textContent = String(remaining);
      }
      targetSessionItem = null;
      closeModal('modal-signout-device');
      toast('Device session review submitted.', 'info');
    });

    document.getElementById('signout-confirm-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const form = e.target;
      if (!validateContainer(form)) {
        toast('Please enter your full name, email address, and password.', 'warning');
        return;
      }
      form.reset();
      closeModal('modal-signout');
      toast('Signed out of this session.', 'info');
    });

    document.getElementById('btn-open-closure-reason')?.addEventListener('click', () => {
      closeModal('modal-account-closure-review');
      const reasonInput = document.getElementById('closure_reason_input');
      if (reasonInput) {
        reasonInput.value = '';
        setFieldError(reasonInput, '');
      }
      openModal('modal-closure-reason');
    });

    document.getElementById('closure-reason-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const reasonInput = document.getElementById('closure_reason_input');
      const reason = (reasonInput?.value || '').trim();
      if (reason.length < 5) {
        setFieldError(reasonInput, 'Please provide at least 5 characters explaining your reason.');
        reasonInput?.focus();
        return;
      }
      setFieldError(reasonInput, '');
      closeModal('modal-closure-reason');
      toast('Account closure request saved for administrator review.', 'success');
    });

    document.getElementById('btn-confirm-delete-doctor')?.addEventListener('click', () => {
      closeModal('modal-delete-account');
      toast('Doctor profile deletion request submitted.', 'warning');
    });
  }

  /* ─── Save Changes & Back / Discard Actions ───────────────────────── */
  function setupSaveAndBackActions() {
    document.addEventListener('click', e => {
      const saveBtn = e.target.closest('.action-save-settings');
      if (saveBtn) {
        const panel = saveBtn.closest('.settings-tab-panel');
        if (!panel) return;

        if (!validateContainer(panel)) {
          toast('Please correct the highlighted fields before saving.', 'error');
          return;
        }

        if (panel.dataset.tabPanel === 'doc_notifications') {
          const quietEnabled = document.getElementById('quiet_enabled')?.checked;
          const qs = document.getElementById('quiet_start')?.value;
          const qe = document.getElementById('quiet_end')?.value;
          if (quietEnabled && qs && qe && qs === qe) {
            toast('Quiet Mode Start Time and End Time cannot be the same.', 'error');
            return;
          }
        }

        if (panel.dataset.tabPanel === 'doc_profile') {
          if (saveBtn.dataset.saving === 'true') return;
          const csrfInput = document.querySelector('.doctor-settings-scope input[name="csrfmiddlewaretoken"]');
          const csrfMeta = document.querySelector('meta[name="csrf-token"]');
          const cookieMatch = document.cookie.match(/(?:^|; )csrftoken=([^;]*)/);
          const csrfToken = (csrfInput && csrfInput.value) || (csrfMeta && csrfMeta.getAttribute('content')) || (cookieMatch && decodeURIComponent(cookieMatch[1])) || '';

          const rawPhone = (document.getElementById('doc_phone')?.value || '').trim();
          const phoneMatch = rawPhone.match(/^(\+\d{1,4})\s*(.+)$/);
          const countryCode = phoneMatch ? phoneMatch[1] : '+91';
          const phoneDigits = (phoneMatch ? phoneMatch[2] : rawPhone).replace(/\D/g, '').slice(-10);

          const formData = new FormData();
          formData.append('full_name', (document.getElementById('doc_full_name')?.value || '').trim());
          formData.append('qualification', (document.getElementById('doc_qualification')?.value || '').trim());
          formData.append('gender', (document.getElementById('doc_gender')?.value || '').trim());
          formData.append('dob', (document.getElementById('doc_dob')?.value || '').trim());
          formData.append('registration_number', (document.getElementById('doc_reg_number')?.value || '').trim());
          formData.append('year_established', (document.getElementById('doc_year_est')?.value || '').trim());
          formData.append('countryCodes', countryCode);
          formData.append('phone', phoneDigits);
          formData.append('email', (document.getElementById('doc_email')?.value || '').trim());
          formData.append('website', (document.getElementById('doc_website')?.value || '').trim());
          formData.append('business_registration_ref', (document.getElementById('doc_business_ref')?.value || '').trim());
          formData.append('clinic_name', (document.getElementById('doc_addr_name')?.value || '').trim());
          formData.append('address', (document.getElementById('doc_addr_area')?.value || '').trim());
          formData.append('city', (document.getElementById('doc_addr_city')?.value || '').trim());
          formData.append('state', (document.getElementById('doc_addr_state')?.value || '').trim());
          formData.append('pincode', (document.getElementById('doc_addr_pin')?.value || '').trim());

          const originalText = saveBtn.textContent;
          saveBtn.dataset.saving = 'true';
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving...';

          fetch('/settings/update-doctor-profile', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'X-CSRFToken': csrfToken },
            body: formData,
          }).then(response => response.json().then(data => ({ ok: response.ok, data }))).then(({ ok, data }) => {
            if (!ok || !data.success) {
              toast((data && data.message) || 'Could not save profile changes.', 'error');
              return;
            }
            const profCard = document.querySelector('[data-edit-card="professional_info"]');
            if (profCard) {
              profCard.querySelectorAll('.settings-field').forEach(f => { f.disabled = true; });
              const toggleBtn = profCard.querySelector('[data-edit-toggle="professional_info"]');
              if (toggleBtn) {
                toggleBtn.dataset.editing = 'false';
                toggleBtn.textContent = 'Edit Details';
              }
            }
            persistPanelControls(panel);
            syncDoctorIdentityUI();
            toast(data.message || 'Doctor profile updated successfully.', 'success');
          }).catch(() => {
            toast('Unable to save doctor profile. Please try again.', 'error');
          }).finally(() => {
            saveBtn.dataset.saving = 'false';
            saveBtn.disabled = false;
            saveBtn.textContent = originalText;
          });
          return;
        }

        persistPanelControls(panel);
        syncDoctorIdentityUI();
        if (panel.dataset.tabPanel === 'doc_notifications') {
          const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
          const updates = Array.from(panel.querySelectorAll('[data-notif-field]')).map(toggle => ({
            field: toggle.dataset.notifField,
            value: toggle.checked,
          })).filter(update => update.field);

          if (csrfToken && updates.length) {
            Promise.all(updates.map(update => fetch('/settings/update-notification-field/', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken,
              },
              body: JSON.stringify(update),
            }))).then(responses => {
              if (responses.some(response => !response.ok)) {
                toast('Some notification settings could not be saved.', 'error');
                return;
              }
              toast('Settings saved successfully.', 'success');
            }).catch(() => toast('Notification settings could not be saved.', 'error'));
            return;
          }
        }
        toast('Settings saved successfully.', 'success');
        return;
      }

      const discardBtn = e.target.closest('.action-discard-settings');
      if (discardBtn) {
        restorePanelControls();
        setupBioCounter();
        syncDoctorIdentityUI();
        toast('Changes discarded.', 'info');
      }
    });
  }

  /* ─── Global Delegated Navigation & Modal Clicks ──────────────────── */
  function setupGlobalDelegation() {
    document.addEventListener('click', e => {
      const tabBtn = e.target.closest('.settings-tab-btn[data-tab]');
      if (tabBtn) {
        activateTab(tabBtn.dataset.tab);
        return;
      }

      const navBtn = e.target.closest('[data-nav-tab]');
      if (navBtn) {
        activateTab(navBtn.dataset.navTab, navBtn.dataset.navSubview || 'main');
        return;
      }

      const backBtn = e.target.closest('[data-back-tab]');
      if (backBtn) {
        activateTab(backBtn.dataset.backTab, backBtn.dataset.backSubview || 'main');
        return;
      }

      const openBtn = e.target.closest('[data-open-modal]');
      if (openBtn) {
        openModal(openBtn.dataset.openModal);
        return;
      }

      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }

      if (e.target.classList.contains('settings-modal-overlay')) {
        closeAllModals();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeAllModals();
        document.getElementById('approval-options-panel')?.classList.add('hidden');
        document.getElementById('btn-approval-dropdown')?.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ─── Init ────────────────────────────────────────────────────────── */
  function init() {
    setupGlobalValidation();
    clearLegacyEditDoneSaves();
    restorePanelControls();
    setupBioCounter();
    setupEditCards();
    syncDoctorIdentityUI();
    setupLogoModals();
    setupMapPinAndGeolocation();
    setupVerificationDocuments();
    setupPracticeLocations();
    setupAppointmentsPrefs();
    setupConsultationPrefs();
    setupNotificationPrefs();
    setupPrescriptionPrefs();
    setupSecurityAndAccountModals();
    setupSaveAndBackActions();
    setupTabKeyboardNav();
    setupSearch();
    setupGlobalDelegation();

    let initialTab = 'doc_profile';
    try {
      const remembered = sessionStorage.getItem(TAB_KEY);
      if (remembered && document.querySelector(`.settings-tab-panel[data-tab-panel="${remembered}"]`)) {
        initialTab = remembered;
      }
    } catch (_) {
      /* ignore */
    }
    activateTab(initialTab);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
