document.addEventListener("DOMContentLoaded", function () {
  function normalizedStatus(value) {
    const status = (value || "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
    const aliases = {
      "sample collected": "sample",
      "awaiting review": "awaiting",
      "ready to share": "ready",
      "bid submitted": "bid",
      accepted: "scheduled",
    };
    return aliases[status] || status;
  }

  document.querySelectorAll(".hs-tabs[data-row], .hs-pills[data-row]").forEach(function (group) {
    const rows = Array.from(document.querySelectorAll(group.dataset.row));
    const tabs = Array.from(group.querySelectorAll("[data-filter]"));
    const filteredEmpty = group.dataset.empty
      ? document.querySelector(group.dataset.empty)
      : null;
    const allEmpty = group.dataset.emptyAll
      ? document.querySelector(group.dataset.emptyAll)
      : null;
    const isPillGroup = group.classList.contains("hs-pills");

    function selectTab(tab) {
      const filter = tab.dataset.filter;
      let visibleCount = 0;

      rows.forEach(function (row) {
        const matches = filter === "all" || normalizedStatus(row.dataset.status) === filter;
        row.classList.toggle("hidden", !matches);
        if (matches) visibleCount += 1;
      });

      tabs.forEach(function (item) {
        const active = item === tab;
        item.setAttribute("aria-selected", String(active));
        if (isPillGroup) {
          item.classList.toggle("bg-[#EAF0FB]", active);
          item.classList.toggle("text-[#1A8CF5]", active);
          item.classList.toggle("font-semibold", active);
          item.classList.toggle("bg-[#F1F4F9]", !active);
          item.classList.toggle("text-slate-500", !active);
          item.classList.toggle("font-medium", !active);
        } else {
          item.classList.toggle("border-[#1A8CF5]", active);
          item.classList.toggle("text-[#1A8CF5]", active);
          item.classList.toggle("font-semibold", active);
          item.classList.toggle("border-transparent", !active);
          item.classList.toggle("text-slate-500", !active);
          item.classList.toggle("font-medium", !active);
        }

        const count = item.querySelector(".tab-count");
        if (count) {
          count.textContent = String(
            rows.filter(function (row) {
              return item.dataset.filter === "all" ||
                normalizedStatus(row.dataset.status) === item.dataset.filter;
            }).length
          );
        }
      });

      if (allEmpty) allEmpty.classList.toggle("hidden", filter !== "all");
      if (filteredEmpty) {
        filteredEmpty.classList.toggle("hidden", filter === "all" || visibleCount > 0);
      }
    }

    group.setAttribute("role", "tablist");
    tabs.forEach(function (tab) {
      tab.setAttribute("role", "tab");
      tab.setAttribute("tabindex", "0");
      tab.addEventListener("click", function () {
        selectTab(tab);
      });
      tab.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectTab(tab);
        }
      });
    });

    if (tabs.length) selectTab(tabs[0]);
  });
});
