(function () {
  "use strict";

  const optionalFields = new Set([
    "website",
    "website_url",
    "alt_phone",
    "alternate_phone",
    "referral_code",
    "other_education",
    "hos_website_url",
    "hos_alt_phn",
    "hos_personal_referral",
  ]);

  function fieldNamesForLabel(label) {
    const names = [];
    if (label.htmlFor) {
      const control = document.getElementById(label.htmlFor);
      if (control && control.name) names.push(control.name);
    }

    const wrapper = label.closest(".relative, .dropdown, .flex, .grid") || label.parentElement;
    if (wrapper) {
      wrapper.querySelectorAll("input[name], select[name], textarea[name]").forEach((control) => {
        if (!names.includes(control.name)) names.push(control.name);
      });
    }
    return names;
  }

  function markRequiredLabels() {
    document.querySelectorAll("#register-form, #signupForm, #profile-verification-form").forEach((form) => {
      form.querySelectorAll("label").forEach((label) => {
        if (label.hasAttribute("value")) return;
        if (label.querySelector("input.scan-toggle, input.check-scan")) return;
        if (label.querySelector(".text-red-500, [data-required-marker]")) return;
        if (label.textContent.toLowerCase().includes("optional")) return;

        const names = fieldNamesForLabel(label);
        if (!names.length || names.some((name) => optionalFields.has(name))) return;

        const marker = document.createElement("span");
        marker.dataset.requiredMarker = "true";
        marker.setAttribute("aria-hidden", "true");
        marker.className = "registration-required-marker";
        marker.textContent = " *";
        label.appendChild(marker);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", markRequiredLabels);
  } else {
    markRequiredLabels();
  }
})();
