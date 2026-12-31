/* Earnings page. TXN is sample data: replace it with your API response. */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var root = $("#earningsPage");

  var STATUS = {
    "Cleared": ["Cleared", "border-[#35AB52] bg-[#E9F7EF] text-[#35AB52]"],
    "Pending clearance": ["Pending", "border-[#FFDF28]/50 bg-[#FFF5D6] text-[#AC7F5E]"],
    "Processing": ["Processing", "border-[#007BFF] bg-[#E5F2FF] text-[#007BFF]"],
    "Failed": ["Failed", "border-red-400 bg-red-50 text-red-600"]
  };
  var SERVICES = [];

  function row(id, date, test, desc, amount, status, patient) {
    return { id: id, date: new Date(date), test: test, desc: desc, amount: amount, status: status, patient: patient,
      type: desc.indexOf("Refund") === 0 ? "Refund" : desc.indexOf("Settlement") > -1 ? "Settlement" : "Earnings",
      booking: "BK-HSP-" + id.slice(-5).replace(/\D/g, "") };
  }
  var TXN = [];
  var filter = { q: "", status: "", service: "" };
  var current = null;
  var currentRange = "month";
  var activeCustomRange = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
  }
  function money(n) { return (n < 0 ? "−" : "") + "₹" + Math.abs(n).toLocaleString("en-IN"); }
  function day(d) { return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).replace("Sept", "Sep"); }
  function time(d) { return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }); }
  function pill(s) {
    var x = STATUS[s] || [s, ""];
    return '<span class="inline-block px-3 py-1 rounded-full border text-[12px] leading-[18px] font-semibold ' + x[1] + '">' + esc(x[0]) + "</span>";
  }
  function toast(msg) {
    var t = $("#erToast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.add("hidden"); }, 2400);
  }

  function visible() {
    var q = filter.q.toLowerCase();
    return TXN.filter(function (t) {
      return (!filter.status || t.status === filter.status) &&
        (!filter.service || t.test === filter.service) &&
        [t.id, t.desc, t.test, t.booking, t.patient].join(" ").toLowerCase().indexOf(q) > -1;
    });
  }
  function render() {
    $("#erRows").innerHTML = visible().map(function (t) {
      var amount = (t.amount > 0 && t.amount < 1000 ? "+" : "") + money(t.amount);
      return '<tr class="h-[53px] border-b border-[#F1F2F4]"><td class="px-4 whitespace-nowrap">' + day(t.date) +
        '</td><td class="px-4 whitespace-nowrap">' + esc(t.id) + '</td><td class="px-4">' + esc(t.test) +
        '</td><td class="px-4">' + esc(t.desc) +
        '</td><td class="px-4 font-semibold ' + (t.amount < 0 ? "text-red-500" : "text-[#35AB52]") + '">' + amount +
        '</td><td class="px-4">' + pill(t.status) +
        '</td><td class="px-4"><button type="button" data-txn="' + TXN.indexOf(t) + '" class="leading-[16.5px] text-[#007BFF] whitespace-nowrap">View details</button></td></tr>';
    }).join("") || '<tr><td colspan="7" class="py-10">No transactions match. Change the search or reset the filters.</td></tr>';
  }

  async function loadEarnings(range, customRange) {
    var button = $("#erRefresh");
    var icon = $("#erRefreshIcon");
    if (button) button.disabled = true;
    if (icon) icon.classList.add("animate-spin");
    try {
      customRange = customRange || (range === "custom" ? activeCustomRange : null);
      var query = customRange
        ? "start=" + encodeURIComponent(customRange.start) + "&end=" + encodeURIComponent(customRange.end)
        : "range=" + encodeURIComponent(range || currentRange);
      var response = await fetch(root.dataset.earningsUrl + "?" + query, {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
      });
      var payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to refresh earnings.");
      currentRange = range || currentRange;
      activeCustomRange = customRange || null;
      TXN = (payload.transactions || []).map(function (item) {
        var date = new Date(item.ts);
        var entry = row(item.id, date, item.service || "Lab Test", item.desc || item.type || "Lab booking", Number(item.amount || 0), item.status || "Pending", item.patient || "Patient");
        entry.booking = item.booking || entry.booking;
        entry.type = item.type || entry.type;
        return entry;
      });
      SERVICES = Array.from(new Set(TXN.map(function (item) { return item.test; })));
      options("#erServiceMenu", SERVICES.map(same));
      var period = payload.range && payload.range.label;
      if (period) $("#erPeriodLabel").textContent = period;
      var name = payload.labName;
      if (name) root.querySelector("h1").parentElement.querySelectorAll("p")[1].textContent = name;
      render();
      return true;
    } catch (error) {
      console.error("Lab earnings refresh failed:", error);
      toast(error.message || "Unable to refresh earnings.");
      return false;
    } finally {
      if (button) button.disabled = false;
      if (icon) icon.classList.remove("animate-spin");
    }
  }

  /* ---------- dropdowns ---------- */
  function options(menu, list) {
    $(menu).innerHTML = list.map(function (o) {
      return '<button type="button" data-value="' + o[0] + '" class="block w-full text-left px-3 py-2.5 rounded-lg font-medium text-[#0F172A] hover:bg-[#E5F2FF]">' + o[1] + "</button>";
    }).join("");
  }
  function same(a) { return [a, a]; }
  options("#erPeriodMenu", ["This Month", "Last 30 Days", "Last 90 Days", "This Financial Year"].map(same));
  options("#erExportMenu", [["csv", "Download CSV"], ["pdf", "Download PDF Statement"]]);
  options("#erStatusMenu", Object.keys(STATUS).map(same));
  options("#erServiceMenu", SERVICES.map(same));

  var ACTIONS = {
    erPeriodMenu: function (v) {
      var ranges = { "This Month": "month", "Last 30 Days": "30", "Last 90 Days": "90" };
      if (v === "This Financial Year") {
        var now = new Date();
        var start = new Date(now.getFullYear(), now.getMonth() >= 3 ? 3 : -9, 1);
        var localDate = function (date) { return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0"); };
        loadEarnings("custom", { start: localDate(start), end: localDate(now) });
      } else {
        loadEarnings(ranges[v] || "month");
      }
    },
    erExportMenu: function (v) {
      if (v === "csv") download(visible(), "earnings-transactions.csv");
      else toast("Connect your PDF statement URL.");
    },
    erStatusMenu: function (v) { filter.status = v; $("#erStatusLabel").textContent = v; render(); },
    erServiceMenu: function (v) { filter.service = v; $("#erServiceLabel").textContent = v; render(); }
  };

  function download(list, name) {
    var rows = [["Reference", "Date", "Test Type", "Description", "Amount", "Status", "Booking ID"]].concat(list.map(function (t) {
      return [t.id, day(t.date), t.test, t.desc, t.amount, t.status, t.booking];
    }));
    var csv = rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(",");
    }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = name;
    a.click();
  }

  /* ---------- details popup ---------- */
  function line(label, value, cls) {
    return '<div class="flex justify-between gap-4 py-2"><dt class="text-[#6B7280]">' + label +
      '</dt><dd class="text-right font-semibold ' + (cls || "") + '">' + value + "</dd></div>";
  }
  function openModal(t) {
    current = t;
    var amount = money(Math.abs(t.amount));
    var settled = { "Cleared": " settled", "Pending clearance": " pending", "Processing": " in process" }[t.status];
    var steps = [["Submitted", day(t.date)],
      ["Processing", t.status === "Cleared" || t.status === "Failed" ? "Completed" : "In progress"],
      t.status === "Failed" ? ["Failed", "Payment could not be completed"] : ["Cleared", t.status === "Cleared" ? "Settled" : "Pending"]];
    $("#erModalBody").innerHTML =
      '<div class="flex items-center gap-3 mb-2"><h4 class="text-[18px] font-bold">' + esc(t.id) + "</h4>" + pill(t.status) + "</div><dl>" +
      line("Date and time", day(t.date) + " · " + time(t.date)) +
      line("Transaction type", t.type) +
      line("Service name", esc(t.test)) +
      line("Gross amount", (t.amount < 0 ? "" : "+") + money(t.amount), t.amount < 0 ? "text-red-500" : "text-[#35AB52]") +
      line("Settlement", settled ? amount + settled : "Not settled") +
      line("Booking ID", esc(t.booking) + ' <svg class="inline w-3.5 h-3.5 ml-1 align-[-2px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M10 14L21 3M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/></svg>', "text-[#007BFF]") +
      '</dl><p class="mt-2 mb-3 text-[16px] font-semibold">Activity</p><ul class="space-y-4 px-2">' +
      steps.map(function (s) {
        return '<li><b class="block font-bold">' + s[0] + '</b><span class="text-[12px] text-[#6B7280]">' + s[1] + "</span></li>";
      }).join("") + "</ul>";
    $("#erModal").classList.replace("hidden", "flex");
  }
  function closeModal() { $("#erModal").classList.replace("flex", "hidden"); }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var trigger = e.target.closest("[data-menu]");
    var option = e.target.closest("[data-panel] [data-value]");
    var openId = trigger && $("#" + trigger.dataset.menu).classList.contains("hidden") ? trigger.dataset.menu : "";
    if (option) ACTIONS[option.parentNode.id](option.dataset.value);
    $$("[data-panel]").forEach(function (p) { p.classList.toggle("hidden", p.id !== openId); });

    var view = e.target.closest("[data-txn]");
    if (view) openModal(TXN[view.dataset.txn]);
    if (e.target.closest("[data-close]") || e.target.id === "erModal") closeModal();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });

  $("#erSearch").addEventListener("input", function (e) { filter.q = e.target.value.trim(); render(); });
  $("#erFilterBtn").addEventListener("click", function () {
    var hidden = $("#erFilters").classList.toggle("hidden");
    $("#erFilters").classList.toggle("flex", !hidden);
    this.setAttribute("aria-expanded", !hidden);
  });
  $("#erReset").addEventListener("click", function () {
    filter = { q: "", status: "", service: "" };
    $("#erSearch").value = "";
    $("#erStatusLabel").textContent = "All Status";
    $("#erServiceLabel").textContent = "All services";
    render();
  });
  $("#erRefresh").addEventListener("click", function () {
    loadEarnings(currentRange).then(function (loaded) { if (loaded) toast("Data refreshed"); });
  });
  $("#erDownload").addEventListener("click", function () {
    if (current) download([current], current.id.replace(/\s/g, "") + ".csv");
  });

  loadEarnings(currentRange);
})();
