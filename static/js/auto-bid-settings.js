document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("autoBidForm");
  if (!form) return;

  const enabledToggle = document.getElementById("autoBidEnabled");
  const status = document.getElementById("autoBidStatus");
  const modal = document.getElementById("rulesModal");
  const restoreDefaultsModal = document.getElementById("restoreDefaultsModal");
  const requestList = document.getElementById("requestList");
  const reviewDetails = document.getElementById("reviewDetails");
  const matchCount = document.getElementById("matchCount");
  const toast = document.getElementById("autoBidToast");
  const storageKey = "medocr_auto_bid_settings";
  let toastTimer;
  let matchingRequests = [];

  const defaults = {
    serviceRadius: 10,
    minimumBudget: 200,
    maximumFee: 10,
    clinicFee: 10,
    homeFee: 700,
    videoFee: 300,
    voiceFee: 700,
    modeClinic: true,
    modeHome: false,
    modeVideo: true,
    modeVoice: false,
    includePriority: false,
    enabled: false,
  };

  const sampleRequests = [
    { id: "REQ-5515", title: "Joint Pain consultation", mode: "Video call", distance: 7, budget: 300, priority: false },
    { id: "REQ-5517", title: "General consultation", mode: "Clinic Visit", distance: 9, budget: 500, priority: false },
    { id: "REQ-5521", title: "Wound care assessment", mode: "Clinic Visit", distance: 4, budget: 400, priority: false },
    { id: "REQ-5523", title: "Joint pain consultation", mode: "Video Call", distance: 6, budget: 300, priority: true },
  ];

  const escapeHtml = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

  function showToast(message) {
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
  }

  function updateStatus() {
    if (enabledToggle.checked) {
      status.textContent = "• Auto Bid is active";
      status.className = "inline-flex items-center gap-1.5 rounded-full border border-kyc-green bg-light-mint-green px-3.5 py-1 text-xs font-semibold text-kyc-green";
    } else {
      status.textContent = "• Auto Bid is paused";
      status.className = "inline-flex items-center gap-1.5 rounded-full border border-shazam-blue bg-white px-3.5 py-1 text-xs font-semibold text-shazam-blue";
    }
  }

  function getSettings() {
    const data = new FormData(form);
    const number = (name) => Number(data.get(name));
    const checked = (name) => form.elements.namedItem(name).checked;

    return {
      serviceRadius: number("serviceRadius"),
      minimumBudget: number("minimumBudget"),
      maximumFee: number("maximumFee"),
      clinicFee: number("clinicFee"),
      homeFee: number("homeFee"),
      videoFee: number("videoFee"),
      voiceFee: number("voiceFee"),
      modeClinic: checked("modeClinic"),
      modeHome: checked("modeHome"),
      modeVideo: checked("modeVideo"),
      modeVoice: checked("modeVoice"),
      includePriority: checked("includePriority"),
      enabled: enabledToggle.checked,
    };
  }

  function saveSettings(showMessage = true) {
    const settings = getSettings();
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch (error) {
      showToast("Auto Bid settings could not be saved in this browser.");
      return null;
    }
    if (showMessage) showToast("Auto Bid settings saved successfully.");
    return settings;
  }

  function loadSettings(settings) {
    Object.entries(settings).forEach(([key, value]) => {
      const field = form.elements.namedItem(key);
      if (!field) return;
      if (field.type === "checkbox") {
        field.checked = Boolean(value);
      } else {
        field.value = value;
      }
    });
    enabledToggle.checked = Boolean(settings.enabled);
    updateStatus();
  }

  function getModeKey(mode) {
    const value = mode.toLowerCase();
    if (value.includes("clinic")) return "clinic";
    if (value.includes("video")) return "video";
    if (value.includes("home")) return "home";
    if (value.includes("voice")) return "voice";
    return null;
  }

  function getMatchingRequests(settings) {
    const modes = {
      clinic: { enabled: settings.modeClinic, fee: settings.clinicFee },
      home: { enabled: settings.modeHome, fee: settings.homeFee },
      video: { enabled: settings.modeVideo, fee: settings.videoFee },
      voice: { enabled: settings.modeVoice, fee: settings.voiceFee },
    };

    return sampleRequests
      .map((request) => {
        const modeKey = getModeKey(request.mode);
        const mode = modeKey ? modes[modeKey] : null;
        return mode ? { ...request, fee: Number(mode.fee), modeEnabled: mode.enabled } : null;
      })
      .filter((request) => request &&
        request.modeEnabled &&
        request.distance <= settings.serviceRadius &&
        request.budget >= settings.minimumBudget &&
        request.fee <= settings.maximumFee &&
        (!request.priority || settings.includePriority));
  }

  function openModal() {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }

  function closeModal() {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }

  function openRestoreDefaultsModal() {
    restoreDefaultsModal.classList.remove("hidden");
    restoreDefaultsModal.classList.add("flex");
  }

  function closeRestoreDefaultsModal() {
    restoreDefaultsModal.classList.add("hidden");
    restoreDefaultsModal.classList.remove("flex");
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (form.reportValidity()) saveSettings();
  });

  enabledToggle.addEventListener("change", () => {
    if (enabledToggle.checked && !form.reportValidity()) {
      enabledToggle.checked = false;
      updateStatus();
      return;
    }

    updateStatus();
    saveSettings(false);

    const mainToggle = document.getElementById("autobid-toggle");
    if (!mainToggle) {
      showToast("Auto Bid setting could not be connected to your account.");
      return;
    }

    enabledToggle.disabled = true;
    mainToggle.checked = enabledToggle.checked;
    mainToggle.dispatchEvent(new Event("change", { bubbles: true }));
  });

  document.addEventListener("medocr:auto-bid-state", (event) => {
    if (!event.detail) return;
    enabledToggle.checked = Boolean(event.detail.enabled);
    enabledToggle.disabled = Boolean(event.detail.pending);
    updateStatus();
    saveSettings(false);
  });

  document.getElementById("testRules").addEventListener("click", () => {
    if (!form.reportValidity()) return;

    const settings = getSettings();
    saveSettings(false);
    matchingRequests = getMatchingRequests(settings);
    matchCount.textContent = String(matchingRequests.length);

    if (matchingRequests.length === 0) {
      requestList.innerHTML = '<p class="rounded-lg bg-frosted-cloud p-4 text-xs text-ashy-blue">No sample requests match your current settings.</p>';
    } else {
      requestList.innerHTML = matchingRequests.map((request) => `
        <div class="mb-2 flex items-center justify-between gap-3 rounded-lg border border-kyc-medium-gray p-3">
          <div>
            <h3 class="text-xs font-semibold text-dark-black">${escapeHtml(request.id)} · ${escapeHtml(request.title)}</h3>
            <p class="mt-1 text-[11px] text-ashy-blue">${escapeHtml(request.mode)} · ${request.distance} km · Patient budget ₹${request.budget} · Fee ₹${request.fee}</p>
          </div>
          <button type="button" data-review="${escapeHtml(request.id)}" class="shrink-0 rounded-md border border-kyc-medium-gray px-3 py-1.5 text-xs text-east-bay hover:bg-alice-blue1 cursor-pointer">Review</button>
        </div>
      `).join("");
    }

    reviewDetails.classList.add("hidden");
    reviewDetails.innerHTML = "";
    openModal();
  });

  requestList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-review]");
    if (!button) return;

    const request = matchingRequests.find((item) => item.id === button.dataset.review);
    if (!request) return;

    reviewDetails.innerHTML = `
      <h3 class="text-sm font-bold text-dark-black">${escapeHtml(request.id)} · ${escapeHtml(request.title)}</h3>
      <p class="mt-2 text-xs text-east-bay">Consultation mode: ${escapeHtml(request.mode)}</p>
      <p class="mt-2 text-xs text-east-bay">Distance: ${request.distance} km</p>
      <p class="mt-2 text-xs text-east-bay">Patient budget: ₹${request.budget}</p>
      <p class="mt-2 text-xs text-east-bay">Your fee: ₹${request.fee}</p>
      <p class="mt-2 text-xs text-east-bay">Priority request: ${request.priority ? "Yes" : "No"}</p>
      <p class="mt-3 text-[11px] text-ashy-blue">Sample request only. No offer has been submitted.</p>
    `;
    reviewDetails.classList.remove("hidden");
  });

  document.getElementById("closeRules").addEventListener("click", closeModal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.classList.contains("hidden")) closeModal();
    if (event.key === "Escape" && !restoreDefaultsModal.classList.contains("hidden")) {
      closeRestoreDefaultsModal();
    }
  });

  document.getElementById("restoreDefaults").addEventListener("click", () => {
    openRestoreDefaultsModal();
  });

  document.getElementById("keepAutoBidSettings").addEventListener("click", closeRestoreDefaultsModal);
  restoreDefaultsModal.addEventListener("click", (event) => {
    if (event.target === restoreDefaultsModal) closeRestoreDefaultsModal();
  });
  document.getElementById("confirmRestoreDefaults").addEventListener("click", () => {
    const mainToggle = document.getElementById("autobid-toggle");
    loadSettings({ ...defaults, enabled: Boolean(mainToggle && mainToggle.checked) });
    if (!saveSettings(false)) return;
    closeRestoreDefaultsModal();
    showToast("Default settings restored.");
  });

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    loadSettings({ ...defaults, ...(saved || {}) });
  } catch (error) {
    loadSettings(defaults);
    showToast("Saved settings could not be read; defaults were restored.");
  }
});
