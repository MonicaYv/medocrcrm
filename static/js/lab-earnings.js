/* Earnings page. Data below is sample data; replace the arrays with backend/API responses.
   Styling uses Tailwind classes only (full literal class strings so the Tailwind scanner
   can find them - add this file to your Tailwind content paths). */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  /* Outlined status pills, as in the design. The table shows "Pending" for "Pending clearance". */
  var STATUS = {
    "Cleared": "border border-green-300 bg-green-50 text-kyc-green",
    "Pending clearance": "border border-amber-300 bg-amber-50 text-amber-700",
    "Processing": "border border-blue-300 bg-blue-50 text-shazam-blue",
    "Failed": "border border-red-300 bg-red-50 text-red-600"
  };
  var STATUS_LABEL = { "Pending clearance": "Pending" };
  var TAB_ON = "text-shazam-blue border-shazam-blue font-medium";
  var TAB_OFF = "text-slate-600 border-transparent font-normal";

  function toggle(el, on, onCls, offCls) {
    onCls.split(" ").forEach(function (c) { el.classList.toggle(c, on); });
    offCls.split(" ").forEach(function (c) { el.classList.toggle(c, !on); });
  }
  function chip(label) {
    return '<span class="inline-block text-[12px] px-2.5 py-0.5 rounded-full whitespace-nowrap ' + (STATUS[label] || "") + '">' + esc(STATUS_LABEL[label] || label) + "</span>";
  }
  function inr(n) { return "₹" + Number(n).toLocaleString("en-IN"); }
  function signed(n) { return (n < 0 ? "−" : "+") + inr(Math.abs(n)); }
  function fmtDate(d) { return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); }
  function fmtTime(d) { return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }); }
  /* escape user-typed / server text before putting it into innerHTML */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function toast(msg) {
    var t = $("#erToast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toast.h);
    toast.h = setTimeout(function () { t.classList.add("hidden"); }, 2400);
  }
  function open(id) { var m = $("#" + id); m.classList.remove("hidden"); m.classList.add("flex"); }
  function hide(id) { var m = $("#" + id); m.classList.add("hidden"); m.classList.remove("flex"); }

  /* ---------- tabs ---------- */
  function showTab(name) {
    $$(".er-tab").forEach(function (t) { toggle(t, t.dataset.tab === name, TAB_ON, TAB_OFF); });
    $$("[data-pane]").forEach(function (p) { p.classList.toggle("hidden", p.id !== "er-" + name); });
  }
  $("#erTabs").addEventListener("click", function (e) {
    var b = e.target.closest(".er-tab");
    if (b) showTab(b.dataset.tab);
  });
  $("#erViewAll").addEventListener("click", function () { showTab("transactions"); });
  $("#erViewAllTxn").addEventListener("click", function () { showTab("transactions"); });

  /* ---------- header: period, export, refresh ---------- */
  var PERIOD = {
    "This Month": "This Month · 1–29 Sep 2026",
    "Last 30 Days": "Last 30 Days",
    "Last 90 Days": "Last 90 Days",
    "This Financial Year": "This Financial Year"
  };
  function closeMenus() {
    $("#erPeriodMenu").classList.add("hidden");
    $("#erExportMenu").classList.add("hidden");
  }
  $("#erPeriodBtn").addEventListener("click", function () {
    var m = $("#erPeriodMenu"), was = m.classList.contains("hidden");
    closeMenus();
    m.classList.toggle("hidden", !was);
  });
  $("#erExportBtn").addEventListener("click", function () {
    var m = $("#erExportMenu"), was = m.classList.contains("hidden");
    closeMenus();
    m.classList.toggle("hidden", !was);
  });
  $("#erPeriodMenu").addEventListener("click", function (e) {
    var b = e.target.closest("[data-period]");
    if (!b) return;
    $("#erPeriodLabel").textContent = PERIOD[b.dataset.period];
    closeMenus();
    toast("Period set to " + b.dataset.period + " - connect to your backend to reload data");
  });
  $("#erExportMenu").addEventListener("click", function (e) {
    var b = e.target.closest("[data-export]");
    if (!b) return;
    closeMenus();
    if (b.dataset.export === "csv") exportCsv();
    else toast("PDF statement - connect to your backend download URL");
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest("#erPeriodBtn, #erPeriodMenu, #erExportBtn, #erExportMenu")) closeMenus();
  });
  $("#erRefresh").addEventListener("click", function () {
    var i = $("#erRefreshIcon");
    i.classList.add("animate-spin");
    drawAll();
    setTimeout(function () { i.classList.remove("animate-spin"); toast("Data refreshed"); }, 700);
  });

  /* ---------- bar charts (SVG) ---------- */
  /* Daily gross collected, 23-29 Sep 2026 (values in thousands, sums to 2,46,800) */
  var REVENUE = [["23 Sep", 30], ["24 Sep", 34.5], ["25 Sep", 36.5], ["26 Sep", 38], ["27 Sep", 38], ["28 Sep", 35], ["29 Sep", 34.8]];

  function barChart(target, data, max, ticks, fmtSub) {
    var W = 900, H = 240, PL = 50, PR = 10, PT = 10, PB = fmtSub ? 44 : 30, BW = 40, out = "", i;
    for (i = 0; i < ticks.length; i++) {
      var y = PT + (H - PT - PB) * (i / (ticks.length - 1));
      out += '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + y + '" y2="' + y + '" class="stroke-slate-100"/>' +
        '<text x="' + (PL - 8) + '" y="' + (y + 4) + '" text-anchor="end" class="fill-grayish-blue-slate text-[11px]">' + ticks[i] + "</text>";
    }
    out += '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + (H - PB) + '" y2="' + (H - PB) + '" class="stroke-slate-200"/>';
    var slot = (W - PL - PR) / data.length;
    data.forEach(function (d, k) {
      var h = (H - PT - PB) * d[1] / max, x = PL + slot * (k + 0.5) - BW / 2;
      out += '<rect x="' + x.toFixed(1) + '" y="' + (H - PB - h).toFixed(1) + '" width="' + BW + '" height="' + h.toFixed(1) + '" class="fill-shazam-blue"/>' +
        '<text x="' + (x + BW / 2).toFixed(1) + '" y="' + (H - PB + 18) + '" text-anchor="middle" class="fill-slate-700 text-[11px]">' + d[0] + "</text>";
      if (fmtSub) out += '<text x="' + (x + BW / 2).toFixed(1) + '" y="' + (H - PB + 33) + '" text-anchor="middle" class="fill-slate-400 text-[10px]">' + fmtSub(d[1]) + "</text>";
    });
    $(target).innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" class="w-full h-auto">' + out + "</svg>";
  }
  function drawRevenue() { barChart("#erRevenueChart", REVENUE, 40, ["₹40K", "₹30K", "₹20K", "₹10K", "₹0"], null); }

  /* Payment history (values in lakh) */
  var HISTORY = [["Jun", 1.45], ["Jul", 1.7], ["Aug", 1.9], ["Sep", 1.82]];
  function drawHistory() {
    barChart("#erHistoryChart", HISTORY, 2, ["₹2L", "₹1.5L", "₹1L", "₹50K", "₹0"], function (v) { return "₹" + v.toFixed(2) + "L"; });
  }

  /* ---------- line chart: revenue vs customer payments (SVG) ---------- */
  var LINE = {
    labels: ["Jun", "Jul", "Aug", "Sep"],
    revenue: [1.8, 2.1, 2.25, 2.47],   /* in lakh */
    payments: [1.45, 1.7, 1.9, 1.82]
  };
  function drawLine() {
    var W = 640, H = 240, PL = 50, PR = 20, PT = 22, PB = 30, MAX = 3, out = "", i;
    var ticks = ["₹3L", "₹2L", "₹1L", "₹0"];
    for (i = 0; i < ticks.length; i++) {
      var y = PT + (H - PT - PB) * (i / (ticks.length - 1));
      out += '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + y + '" y2="' + y + '" class="stroke-slate-100"/>' +
        '<text x="' + (PL - 8) + '" y="' + (y + 4) + '" text-anchor="end" class="fill-grayish-blue-slate text-[11px]">' + ticks[i] + "</text>";
    }
    var slot = (W - PL - PR) / LINE.labels.length;
    function px(k) { return PL + slot * (k + 0.5); }
    function py(v) { return PT + (H - PT - PB) * (1 - v / MAX); }

    LINE.labels.forEach(function (l, k) {
      out += '<text x="' + px(k).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" class="fill-slate-700 text-[11px]">' + l + "</text>";
    });
    [
      { vals: LINE.revenue, stroke: "stroke-shazam-blue", fill: "fill-shazam-blue", above: true },
      { vals: LINE.payments, stroke: "stroke-kyc-green", fill: "fill-kyc-green", above: false }
    ].forEach(function (s) {
      var pts = s.vals.map(function (v, k) { return px(k).toFixed(1) + "," + py(v).toFixed(1); }).join(" ");
      out += '<polyline points="' + pts + '" fill="none" stroke-width="2" class="' + s.stroke + '"/>';
      s.vals.forEach(function (v, k) {
        out += '<circle cx="' + px(k).toFixed(1) + '" cy="' + py(v).toFixed(1) + '" r="3.5" class="' + s.fill + '"/>' +
          '<text x="' + px(k).toFixed(1) + '" y="' + (py(v) + (s.above ? -9 : 17)).toFixed(1) + '" text-anchor="middle" class="' + s.fill + ' text-[10px] font-semibold">₹' + v.toFixed(2) + "L</text>";
      });
    });
    $("#erLineChart").innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" class="w-full h-auto">' + out + "</svg>";
  }

  /* ---------- top performing tests ---------- */
  var TOP_TESTS = [
    ["Blood Urine Tests", 86000, "₹86K"],
    ["Special Panels", 68000, "₹68K"],
    ["Health Packages", 42000, "₹42K"],
    ["Vitamin & Home Test", 32000, "₹32K"],
    ["Infection Diseases", 22800, "₹22.8K"]
  ];
  function drawTopTests() {
    var max = Math.max.apply(null, TOP_TESTS.map(function (t) { return t[1]; }));
    $("#erTopTests").innerHTML = TOP_TESTS.map(function (t) {
      return '<li class="flex items-center gap-4"><span class="w-[140px] text-slate-800">' + esc(t[0]) + '</span>' +
        '<span class="flex-1 h-3 rounded-full bg-slate-100"><span class="block h-full rounded-full bg-blue-700" style="width:' + (t[1] / max * 100).toFixed(1) + '%"></span></span>' +
        '<b class="w-16 text-right font-medium text-dark-inky-blue">' + t[2] + "</b></li>";
    }).join("");
  }

  /* ---------- donuts ---------- */
  function donut(target, segs, top, bottom, legend) {
    var R = 62, C = 2 * Math.PI * R, off = 0;
    var svg = '<svg viewBox="0 0 160 160" class="w-[170px] h-[170px] shrink-0"><circle cx="80" cy="80" r="' + R + '" class="fill-none stroke-slate-100" stroke-width="22"/>';
    segs.forEach(function (s) {
      var len = C * s.v / 100;
      svg += '<circle cx="80" cy="80" r="' + R + '" class="fill-none ' + s.stroke + '" stroke-width="22" stroke-dasharray="' + len.toFixed(2) + " " + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 80 80)"/>';
      off += len;
    });
    svg += '<text x="80" y="78" text-anchor="middle" class="fill-dark-inky-blue text-[18px] font-bold">' + top + '</text><text x="80" y="95" text-anchor="middle" class="fill-grayish-blue-slate text-[10px]">' + bottom + "</text></svg>";
    $(target).innerHTML = svg + '<ul class="flex-1 min-w-[200px] space-y-3.5 text-[14px]">' + legend + "</ul>";
  }
  function legendPct(dot, name, pct) {
    return '<li class="flex items-center gap-3"><i class="w-2.5 h-2.5 rounded-full ' + dot + '"></i><span class="text-slate-700">' + name + '</span><b class="ml-auto font-semibold text-dark-inky-blue">' + pct + "%</b></li>";
  }
  function legendAmt(dot, name, amt, pct) {
    return '<li class="flex items-start gap-3"><i class="w-2.5 h-2.5 rounded-full mt-1.5 ' + dot + '"></i><div><p class="font-semibold text-dark-inky-blue">' + name + '</p><p class="text-[13px] text-grayish-blue-slate">' + amt + " • " + pct + "%</p></div></li>";
  }
  function drawDonuts() {
    donut("#erCommDonut", [
      { v: 34, stroke: "stroke-shazam-blue" },
      { v: 26, stroke: "stroke-purple-500" },
      { v: 17, stroke: "stroke-kyc-green" },
      { v: 13, stroke: "stroke-instant-orange" },
      { v: 10, stroke: "stroke-violet-300" }
    ], "₹2.46L", "Total Revenue",
      legendPct("bg-shazam-blue", "Blood Test", 34) + legendPct("bg-purple-500", "Pathology Test", 26) +
      legendPct("bg-kyc-green", "Health Packages", 17) + legendPct("bg-instant-orange", "Radiology Services", 13) +
      legendPct("bg-violet-300", "Others", 10));

    donut("#erStatusDonut", [
      { v: 74, stroke: "stroke-kyc-green" },
      { v: 5, stroke: "stroke-instant-orange" },
      { v: 21, stroke: "stroke-shazam-blue" }
    ], "₹2.46L", "Total",
      legendAmt("bg-kyc-green", "Cleared", "₹1,82,400", 74) + legendAmt("bg-instant-orange", "Pending Clearance", "₹12,600", 5) +
      legendAmt("bg-shazam-blue", "Processing", "₹54,500", 21));
  }
  function drawAll() { drawRevenue(); drawLine(); drawTopTests(); drawDonuts(); drawHistory(); }

  /* ---------- transactions ---------- */
  /* status: Cleared | Pending clearance | Processing | Failed. amount < 0 = refund. */
  var TXN = [
    { id: "TXN-29091", ts: "2026-09-30T10:32", desc: "Online payment received – CBC", test: "Blood Test", patient: "Rohan Mehta", amount: 450, status: "Cleared", type: "Earnings", booking: "BK-LAB-2393" },
    { id: "TXN-29092", ts: "2026-09-29T15:10", desc: "Provider settlement completed", test: "Pathology Test", patient: "Anita Rao", amount: 120000, status: "Pending clearance", type: "Settlement", booking: "BK-LAB-2391" },
    { id: "TXN-29093", ts: "2026-09-28T11:45", desc: "Refund completed – Thyroid Profile", test: "Health Packages", patient: "Suresh Patil", amount: -1200, status: "Processing", type: "Refund", booking: "BK-LAB-2388" },
    { id: "TXN-29094", ts: "2026-09-28T09:20", desc: "Direct payment recorded – Lipid Profile", test: "Radiology Services", patient: "Meera Joshi", amount: 8000, status: "Processing", type: "Earnings", booking: "BK-LAB-2386" },
    { id: "TXN-29095", ts: "2026-09-27T16:05", desc: "Online payment received – Vitamin D", test: "Blood Test", patient: "Vikram Shah", amount: 1200, status: "Cleared", type: "Earnings", booking: "BK-LAB-2380" },
    { id: "TXN-29096", ts: "2026-09-26T13:40", desc: "Online payment received – Urine Routine", test: "Pathology Test", patient: "Kavita Nair", amount: 600, status: "Cleared", type: "Earnings", booking: "BK-LAB-2377" },
    { id: "TXN-29097", ts: "2026-09-25T11:15", desc: "Online payment received – Full Body Checkup", test: "Health Packages", patient: "Imran Khan", amount: 3500, status: "Processing", type: "Earnings", booking: "BK-LAB-2371" },
    { id: "TXN-29098", ts: "2026-09-24T15:30", desc: "Online payment failed – HbA1c", test: "Blood Test", patient: "Pooja Desai", amount: 700, status: "Failed", type: "Earnings", booking: "BK-LAB-2362" },
    { id: "TXN-26120", ts: "2026-09-12T10:10", desc: "Online payment received – Chest X-Ray", test: "Radiology Services", patient: "Neha Kulkarni", amount: 900, status: "Cleared", type: "Earnings", booking: "BK-LAB-2290" },
    { id: "TXN-25110", ts: "2026-08-28T14:25", desc: "Online payment received – Lipid Profile", test: "Blood Test", patient: "Arjun Singh", amount: 760, status: "Cleared", type: "Earnings", booking: "BK-LAB-2201" }
  ];
  TXN.forEach(function (t) { t.date = new Date(t.ts); });
  var TF = { q: "", range: "all", test: "all", status: "all" };

  function filtered() {
    var ref = Math.max.apply(null, TXN.map(function (t) { return t.date.getTime(); }));
    var days = TF.range === "all" ? null : Number(TF.range);
    return TXN.filter(function (t) {
      if (TF.test !== "all" && t.test !== TF.test) return false;
      if (TF.status !== "all" && t.status !== TF.status) return false;
      if (days && t.date.getTime() < ref - days * 864e5) return false;
      if (TF.q && [t.id, t.desc, t.test, t.booking, t.patient].join(" ").toLowerCase().indexOf(TF.q.toLowerCase()) < 0) return false;
      return true;
    }).sort(function (a, b) { return b.date - a.date; });
  }

  /* Columns: Date | Reference | Test Type | Description | Amount | Status | Actions */
  function txnRow(t) {
    return '<tr class="border-b border-slate-100 text-[14px]">' +
      '<td class="px-4 py-3.5 text-slate-700 whitespace-nowrap">' + fmtDate(t.date) + "</td>" +
      '<td class="px-3 text-slate-700 whitespace-nowrap">' + esc(t.id) + "</td>" +
      '<td class="px-3 text-slate-700">' + esc(t.test) + "</td>" +
      '<td class="px-3 text-slate-700">' + esc(t.desc) + "</td>" +
      '<td class="px-3 font-semibold whitespace-nowrap ' + (t.amount < 0 ? "text-red-500" : "text-kyc-green") + '">' + signed(t.amount) + "</td>" +
      '<td class="px-3">' + chip(t.status) + "</td>" +
      '<td class="px-3"><button type="button" data-txn="' + esc(t.id) + '" class="text-[13px] text-shazam-blue hover:underline cursor-pointer">View details</button></td></tr>';
  }
  function renderRecent() {
    $("#erRecentRows").innerHTML = TXN.slice().sort(function (a, b) { return b.date - a.date; }).slice(0, 4).map(txnRow).join("");
  }
  function renderTxn() {
    var list = filtered();
    $("#erTxnRows").innerHTML = list.length ? list.map(txnRow).join("") :
      '<tr><td colspan="7" class="text-center text-[14px] text-grayish-blue-slate py-10">No transactions match. Change the search or filters to see more.</td></tr>';
    $("#erTxnCount").textContent = list.length ? "Showing " + list.length + " of " + TXN.length + " transactions" : "";
  }
  $("#erTxnSearch").addEventListener("input", function (e) { TF.q = e.target.value.trim(); renderTxn(); });
  $("#erFilterBtn").addEventListener("click", function () {
    var f = $("#erFilters");
    f.classList.toggle("hidden");
    f.classList.toggle("flex");
  });
  $("#erFRange").addEventListener("change", function (e) { TF.range = e.target.value; renderTxn(); });
  $("#erFTest").addEventListener("change", function (e) { TF.test = e.target.value; renderTxn(); });
  $("#erFStatus").addEventListener("change", function (e) { TF.status = e.target.value; renderTxn(); });
  $("#erFReset").addEventListener("click", function () {
    TF = { q: "", range: "all", test: "all", status: "all" };
    $("#erTxnSearch").value = "";
    $("#erFRange").selectedIndex = 0;
    $("#erFTest").selectedIndex = 0;
    $("#erFStatus").selectedIndex = 0;
    renderTxn();
  });

  /* ---------- transaction details popup ---------- */
  var cur = null;
  var DOT = { done: "bg-shazam-blue", active: "bg-shazam-blue", todo: "bg-slate-300", bad: "bg-red-500" };

  function steps(t) {
    var sub = fmtDate(t.date) + " · " + fmtTime(t.date);
    switch (t.status) {
      case "Cleared": return [["done", "Submitted", sub], ["done", "Processing", "Completed"], ["done", "Cleared", "Settled"]];
      case "Processing": return [["done", "Submitted", sub], ["active", "Processing", "In progress"], ["todo", "Cleared", "Pending"]];
      case "Pending clearance": return [["done", "Submitted", sub], ["active", "Processing", "Awaiting clearance"], ["todo", "Cleared", "Pending"]];
      default: return [["done", "Submitted", sub], ["done", "Processing", "Completed"], ["bad", "Failed", "Payment could not be completed"]];
    }
  }
  function settlement(t) {
    var a = inr(Math.abs(t.amount));
    return { "Cleared": a + " settled", "Pending clearance": a + " pending", "Processing": a + " in process", "Failed": "Not settled" }[t.status];
  }
  function dl(label, value, cls) {
    return '<div class="flex justify-between gap-3 py-2"><dt class="text-grayish-blue-slate">' + label + '</dt><dd class="font-medium text-right ' + (cls || "text-dark-inky-blue") + '">' + value + "</dd></div>";
  }
  function openTxn(t) {
    cur = t;
    $("#txBody").innerHTML =
      '<div class="flex items-center gap-3 mb-2"><h4 class="text-[18px] font-bold text-dark-inky-blue">' + esc(t.id) + "</h4>" + chip(t.status) + "</div>" +
      "<dl>" +
      dl("Date and time", fmtDate(t.date) + " · " + fmtTime(t.date)) +
      dl("Transaction type", esc(t.type)) +
      dl("Service name", esc(t.test)) +
      dl("Gross amount", signed(t.amount), t.amount < 0 ? "text-red-500" : "text-kyc-green") +
      dl("Settlement", settlement(t)) +
      dl("Booking ID", '<span class="text-shazam-blue">' + esc(t.booking) + "</span>") +
      "</dl>" +
      '<p class="text-[16px] font-semibold text-dark-inky-blue mt-4">Activity</p>' +
      '<ul class="mt-3">' + steps(t).map(function (s) {
        return '<li class="relative ml-1 pl-5 pb-4 border-l border-slate-200 last:border-transparent last:pb-0">' +
          '<i class="absolute -left-[5px] top-1 w-2.5 h-2.5 rounded-full ' + DOT[s[0]] + '"></i>' +
          '<b class="block font-semibold text-dark-inky-blue">' + s[1] + '</b><span class="text-[13px] text-grayish-blue-slate">' + esc(s[2]) + "</span></li>";
      }).join("") + "</ul>";
    open("m-txn");
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-txn]");
    if (!b) return;
    var t = TXN.filter(function (x) { return x.id === b.dataset.txn; })[0];
    if (t) openTxn(t);
  });
  $("#txDownloadBtn").addEventListener("click", function () {
    if (!cur) return;
    var t = cur;
    var csv = [
      ["Transaction ID", "Date", "Type", "Test Type", "Description", "Amount", "Status", "Booking ID"],
      [t.id, fmtDate(t.date) + " " + fmtTime(t.date), t.type, t.test, t.desc, t.amount, t.status, t.booking]
    ].map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(","); }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = t.id + ".csv"; /* swap for your backend receipt URL */
    a.click();
  });
  document.addEventListener("click", function (e) {
    var c = e.target.closest("[data-close]");
    if (c) { hide(c.dataset.close); return; }
    if (e.target.hasAttribute && e.target.hasAttribute("data-modal")) hide(e.target.id);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") $$("[data-modal].flex").forEach(function (m) { hide(m.id); });
  });

  /* ---------- payment methods ---------- */
  // var METHODS = [
  //   { id: "pm1", bank: "HDFC Bank", last4: "4821", holder: "Sunrise Diagnostics", ifsc: "HDFC0001234", type: "Savings", verified: true, def: true }
  // ];
  var METHODS = [];
  var SHIELD = '<svg class="text-kyc-green mt-1 shrink-0" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>';
  var SHIELD_PENDING = '<svg class="text-instant-orange mt-1 shrink-0" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16h.01"/></svg>';

  function renderMethods() {
    $("#erMethods").innerHTML = METHODS.length ? METHODS.map(function (m) {
      return '<div class="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-wrap items-start justify-between gap-4">' +
        '<div class="flex items-start gap-3">' + (m.verified ? SHIELD : SHIELD_PENDING) + "<div>" +
        '<div class="flex flex-wrap items-center gap-3"><b class="text-[14px] font-semibold text-dark-inky-blue">' + esc(m.bank) + " ···· " + esc(m.last4) + "</b>" +
        (m.verified
          ? '<span class="text-[12px] px-3 py-0.5 rounded-full bg-green-50 text-kyc-green">✓ Verified</span>'
          : '<span class="text-[12px] px-3 py-0.5 rounded-full bg-orange-50 text-instant-orange">Pending verification</span>') + "</div>" +
        '<p class="text-[13px] text-grayish-blue-slate mt-1">Account holder: ' + esc(m.holder) + "</p>" +
        '<p class="text-[14px] font-semibold text-dark-inky-blue mt-4">···· ' + esc(m.last4) + ' <span class="font-normal text-grayish-blue-slate">· ' + esc(m.type) + "</span></p>" +
        (m.def ? '<span class="inline-block text-[12px] px-3 py-1 rounded-full bg-blue-50 text-shazam-blue mt-2">Default payout method</span>' : "") +
        "</div></div>" +
        '<div class="flex items-center gap-3"><button type="button" data-edit="' + m.id + '" class="text-[13px] font-medium px-5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 cursor-pointer hover:bg-slate-50">Edit Details</button>' +
        '<button type="button" data-remove="' + m.id + '" class="text-[13px] font-medium px-5 py-2 rounded-lg border border-red-500 bg-white text-red-500 cursor-pointer hover:bg-red-50">Remove</button></div></div>';
    }).join("") : '<div class="bg-white rounded-xl border border-slate-200 p-8 text-center text-[14px] text-grayish-blue-slate">No payment method added yet.</div>';
  }

  /* --- add / edit modal --- */
  var editingId = null;

  function pmShowError(msg) {
    var el = $("#pmError");
    el.textContent = msg;
    el.classList.toggle("hidden", !msg);
  }
  function openMethodModal(method) {
    editingId = method ? method.id : null;
    $("#pmTitle").textContent = method ? "Edit payout method" : "Add payout method";
    $("#pmHolder").value = method ? method.holder : "";
    $("#pmBank").value = method ? method.bank : "";
    $("#pmAccount").value = "";
    $("#pmConfirm").value = "";
    $("#pmIfsc").value = method ? (method.ifsc || "") : "";
    $("#pmType").value = method && method.type ? method.type : "Savings";
    $("#pmAccountHint").classList.toggle("hidden", !method);
    pmShowError("");
    open("m-method");
    $("#pmHolder").focus();
  }


function loadLabPayoutMethods() {
    return fetch("/payout/lab/payout-methods/", {
        method: "GET",
        headers: {
            "X-Requested-With": "XMLHttpRequest"
        }
    })
    .then(function (response) {
        if (!response.ok) {
            throw new Error("Unable to load payout methods.");
        }
        return response.json();
    })
    .then(function (data) {
        METHODS = (data.methods || []).map(function (m) {
            return {
                id: m.id,
                bank: m.bank,
                holder: m.holder,
                last4: m.last4,
                ifsc: m.ifsc,
                type: m.type,
                verified: m.status === "Verified",
                def: m.isDefault
            };
        });

        renderMethods();
    })
    .catch(function (error) {
        console.error("Payout methods error:", error);
        toast("Unable to load payout methods.");
    });
}



  /* Replace the body of this function with your real API call.
     Example:
       return fetch("/api/payout-methods" + (id ? "/" + id : ""), {
         method: id ? "PUT" : "POST",
         headers: { "Content-Type": "application/json", "X-CSRFToken": CSRF_TOKEN },
         body: JSON.stringify(payload)
       }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); });
     Send the full account number only to your server (over HTTPS) - never store it in the browser. */
  // function saveMethodToServer(payload, id) {
  //   return Promise.resolve({ id: id || "pm" + Date.now() });
  // }
  function saveMethodToServer(payload, id) {
    var csrfToken = document.cookie
        .split("; ")
        .find(function (row) {
            return row.startsWith("csrftoken=");
        });

    csrfToken = csrfToken ? csrfToken.split("=")[1] : "";

    var methodData = {
        holder: payload.holder,
        bank: payload.bank,
        ifsc: payload.ifsc,
        type: payload.accountType,
        last4: payload.accountNumber
            ? payload.accountNumber.slice(-4)
            : ""
    };

    if (id) {
        methodData.id = id;
    }

    return fetch("/payout/lab/payout-methods/", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken
        },
        body: JSON.stringify({
            action: id ? "update" : "add",
            method: methodData
        })
    })
    .then(function (response) {
        return response.json().then(function (data) {
            if (!response.ok) {
                throw new Error(data.error || "Unable to save payout method.");
            }
            return data;
        });
    })
    .then(function (data) {
        var saved = id
            ? data.methods.find(function (m) {
                return String(m.id) === String(id);
            })
            : data.methods[data.methods.length - 1];

        if (!saved) {
            throw new Error("Saved payout method not found.");
        }

        return { id: saved.id };
    });
  }

  $("#erAddMethod").addEventListener("click", function () { openMethodModal(null); });

  $("#pmIfsc").addEventListener("input", function (e) { e.target.value = e.target.value.toUpperCase(); });
  ["#pmAccount", "#pmConfirm"].forEach(function (s) {
    $(s).addEventListener("input", function (e) { e.target.value = e.target.value.replace(/\D/g, ""); });
  });

  $("#pmForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var holder = $("#pmHolder").value.trim();
    var bank = $("#pmBank").value.trim();
    var acct = $("#pmAccount").value.trim();
    var conf = $("#pmConfirm").value.trim();
    var ifsc = $("#pmIfsc").value.trim().toUpperCase();
    var type = $("#pmType").value;
    var existing = editingId ? METHODS.filter(function (m) { return m.id === editingId; })[0] : null;
    var makeDefault = existing ? existing.def : METHODS.length === 0; /* first method is the default */
    var needsAccount = !existing || acct || conf;

    if (!holder || !bank) return pmShowError("Enter the account holder name and bank name.");
    if (needsAccount) {
      if (!/^\d{9,18}$/.test(acct)) return pmShowError("Account number must be 9 to 18 digits.");
      if (acct !== conf) return pmShowError("Account numbers do not match.");
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return pmShowError("Enter a valid IFSC code (e.g. HDFC0001234).");
    pmShowError("");

    var payload = { holder: holder, bank: bank, ifsc: ifsc, accountType: type, isDefault: makeDefault };
    if (needsAccount) payload.accountNumber = acct;

    var btn = $("#pmSave");
    btn.disabled = true;
    btn.textContent = "Saving...";

    // saveMethodToServer(payload, editingId).then(function (res) {
    //   if (makeDefault || METHODS.length === 0) {
    //     METHODS.forEach(function (m) { m.def = false; });
    //   }
    //   if (existing) {
    //     existing.holder = holder;
    //     existing.bank = bank;
    //     existing.ifsc = ifsc;
    //     existing.type = type;
    //     if (needsAccount) { existing.last4 = acct.slice(-4); existing.verified = false; }
    //     existing.def = makeDefault || METHODS.length === 1;
    //   } else {
    //     METHODS.push({
    //       id: res.id, bank: bank, last4: acct.slice(-4), holder: holder, ifsc: ifsc, type: type,
    //       verified: false, def: makeDefault || METHODS.length === 0
    //     });
    //   }
    //   /* keep exactly one default */
    //   if (!METHODS.some(function (m) { return m.def; }) && METHODS.length) METHODS[0].def = true;
    //   renderMethods();
    //   hide("m-method");
    //   toast(existing ? "Payout method updated" : "Payout method added");
    // }).catch(function () {
    //   pmShowError("Could not save payout method. Please try again.");
    // }).then(function () {
    //   btn.disabled = false;
    //   btn.textContent = "Save & Verify";
    // });


saveMethodToServer(payload, editingId).then(function (res) {
    var wasEditing = !!editingId;

    hide("m-method");

    return loadLabPayoutMethods().then(function () {
        toast(wasEditing
            ? "Payout method updated successfully"
            : "Payout method added successfully"
        );
    });
}).catch(function (error) {
    pmShowError(error.message || "Could not save payout method. Please try again.");
}).then(function () {
    btn.disabled = false;
    btn.textContent = "Save & Verify";
});
  });

  // $("#erMethods").addEventListener("click", function (e) {
  //   var ed = e.target.closest("[data-edit]"), rm = e.target.closest("[data-remove]");
  //   if (ed) {
  //     openMethodModal(METHODS.filter(function (m) { return m.id === ed.dataset.edit; })[0]);
  //   }
  //   if (rm) {
  //     var wasDefault = METHODS.some(function (m) { return m.id === rm.dataset.remove && m.def; });
  //     METHODS = METHODS.filter(function (m) { return m.id !== rm.dataset.remove; });
  //     if (wasDefault && METHODS.length) METHODS[0].def = true;
  //     renderMethods();
  //     toast("Payout method removed");
  //   }
  // });



  $("#erMethods").addEventListener("click", function (e) {
    var ed = e.target.closest("[data-edit]");
    var rm = e.target.closest("[data-remove]");

    if (ed) {
        var selected = METHODS.find(function (m) {
            return String(m.id) === String(ed.dataset.edit);
        });

        if (selected) {
            openMethodModal(selected);
        }
    }

    if (rm) {
        var methodId = rm.dataset.remove;

        if (!confirm("Are you sure you want to remove this payout method?")) {
            return;
        }

        var csrfToken = document.cookie
            .split("; ")
            .find(function (row) {
                return row.startsWith("csrftoken=");
            });

        csrfToken = csrfToken ? csrfToken.split("=")[1] : "";

        fetch("/payout/lab/payout-methods/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrfToken
            },
            body: JSON.stringify({
                action: "remove",
                id: methodId
            })
        })
        .then(function (response) {
            return response.json().then(function (data) {
                if (!response.ok) {
                    throw new Error(data.error || "Unable to remove payout method.");
                }
                return data;
            });
        })
        .then(function (data) {
            METHODS = (data.methods || []).map(function (m) {
                return {
                    id: m.id,
                    bank: m.bank,
                    holder: m.holder,
                    last4: m.last4,
                    ifsc: m.ifsc,
                    type: m.type,
                    verified: m.status === "Verified",
                    def: m.isDefault
                };
            });

            renderMethods();
            toast("Payout method removed successfully");
        })
        .catch(function (error) {
            toast(error.message);
        });
    }
  });

  /* ---------- export CSV ---------- */
  function exportCsv() {
    var rows = [["Txn ID", "Date", "Test Type", "Description", "Amount", "Status", "Booking ID"]].concat(TXN.map(function (t) {
      return [t.id, fmtDate(t.date), t.test, t.desc, t.amount, t.status, t.booking];
    }));
    var csv = rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(","); }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "earnings-transactions.csv";
    a.click();
  }

  renderRecent();
  renderTxn();
  // renderMethods();
  loadLabPayoutMethods();
  drawAll();
})();