// (function () {
//   "use strict";

//   var page = document.getElementById("earningsPage");
//   var earningsUrl = page.dataset.earningsUrl;
//   var methodsUrl = page.dataset.methodsUrl;
//   var exportUrl = page.dataset.exportUrl;
//   var csrfToken = document.cookie
//     .split("; ")
//     .find(function (cookie) { return cookie.startsWith("csrftoken="); })
//     ?.split("=")[1] || "";
//   var state = { period: "month", data: null, transactions: [], methods: [] };

//   var MODE_CLASSES = {
//     "Clinic Visit": "bg-green-50 text-kyc-green",
//     "Video Call": "bg-green-50 text-kyc-green",
//     "Voice Call": "bg-purple-50 text-purple-600",
//     "Home Visit": "bg-orange-50 text-instant-orange",
//     "Chat": "bg-blue-50 text-facebook-blue",
//   };
//   var STATUS_CLASSES = {
//     Completed: "bg-green-50 text-kyc-green",
//     Pending: "bg-orange-50 text-instant-orange",
//     Cancelled: "bg-slate-200 text-grayish-blue-slate",
//   };
//   var TAB_ON = "text-shazam-blue border-shazam-blue font-medium";
//   var TAB_OFF = "text-slate-600 border-transparent font-normal";
//   var EYE = '<svg class="w-5 h-5 text-shazam-blue" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';

//   function $(selector) {
//     return document.querySelector(selector);
//   }

//   function $$(selector) {
//     return Array.prototype.slice.call(document.querySelectorAll(selector));
//   }

//   function esc(value) {
//     return String(value ?? "").replace(/[&<>"']/g, function (character) {
//       return {
//         "&": "&amp;",
//         "<": "&lt;",
//         ">": "&gt;",
//         '"': "&quot;",
//         "'": "&#39;",
//       }[character];
//     });
//   }

//   function inr(value) {
//     return "₹" + Number(value || 0).toLocaleString("en-IN", {
//       maximumFractionDigits: 2,
//     });
//   }

//   function initials(value) {
//     return String(value || "")
//       .split(/\s+/)
//       .map(function (word) { return word[0]; })
//       .join("")
//       .slice(0, 2)
//       .toUpperCase();
//   }

//   function toggle(element, on, onClasses, offClasses) {
//     onClasses.split(" ").forEach(function (name) {
//       element.classList.toggle(name, on);
//     });
//     offClasses.split(" ").forEach(function (name) {
//       element.classList.toggle(name, !on);
//     });
//   }

//   function chip(classMap, label) {
//     var classes = classMap[label] || "bg-slate-100 text-slate-600";
//     return '<span class="inline-block text-[12px] px-2.5 py-1 rounded-full ' +
//       classes + '">' + esc(label) + "</span>";
//   }

//   function toast(message) {
//     var element = $("#erToast");
//     element.textContent = message;
//     element.classList.remove("hidden");
//     clearTimeout(toast.timer);
//     toast.timer = setTimeout(function () {
//       element.classList.add("hidden");
//     }, 2400);
//   }

//   function openModal(id) {
//     var modal = $("#" + id);
//     modal.classList.remove("hidden");
//     modal.classList.add("flex");
//   }

//   function closeModal(id) {
//     var modal = $("#" + id);
//     modal.classList.add("hidden");
//     modal.classList.remove("flex");
//   }

//   function request(url, options) {
//     options = options || {};
//     options.credentials = "same-origin";
//     options.headers = Object.assign(
//       { "X-CSRFToken": csrfToken, "X-Requested-With": "XMLHttpRequest" },
//       options.headers || {}
//     );
//     return fetch(url, options).then(function (response) {
//       return response.json().then(function (body) {
//         if (!response.ok) {
//           throw new Error(body.error || "Request failed.");
//         }
//         return body;
//       });
//     });
//   }

//   function showTab(name) {
//     $$(".er-tab").forEach(function (tab) {
//       toggle(tab, tab.dataset.tab === name, TAB_ON, TAB_OFF);
//     });
//     $$("[data-pane]").forEach(function (pane) {
//       pane.classList.toggle("hidden", pane.id !== "er-" + name);
//     });
//   }

//   $("#erTabs").addEventListener("click", function (event) {
//     var tab = event.target.closest(".er-tab");
//     if (tab) showTab(tab.dataset.tab);
//   });
//   $("#erViewAll").addEventListener("click", function () {
//     showTab("transactions");
//   });

//   function closeMenus() {
//     $("#erPeriodMenu").classList.add("hidden");
//     $("#erExportMenu").classList.add("hidden");
//   }

//   $("#erPeriodBtn").addEventListener("click", function () {
//     var menu = $("#erPeriodMenu");
//     var wasHidden = menu.classList.contains("hidden");
//     closeMenus();
//     menu.classList.toggle("hidden", !wasHidden);
//   });
//   $("#erExportBtn").addEventListener("click", function () {
//     var menu = $("#erExportMenu");
//     var wasHidden = menu.classList.contains("hidden");
//     closeMenus();
//     menu.classList.toggle("hidden", !wasHidden);
//   });
//   $("#erPeriodMenu").addEventListener("click", function (event) {
//     var button = event.target.closest("[data-period]");
//     if (!button) return;
//     state.period = button.dataset.period;
//     closeMenus();
//     loadData();
//   });
//   $("#erExportMenu").addEventListener("click", function (event) {
//     var button = event.target.closest("[data-export]");
//     if (!button) return;
//     closeMenus();
//     if (button.dataset.export === "csv") {
//       window.location.href = exportUrl + "?range=" + encodeURIComponent(state.period);
//     }
//   });
//   document.addEventListener("click", function (event) {
//     if (!event.target.closest("#erPeriodBtn, #erPeriodMenu, #erExportBtn, #erExportMenu")) {
//       closeMenus();
//     }
//   });
//   $("#erRefresh").addEventListener("click", function () {
//     $("#erRefreshIcon").classList.add("animate-spin");
//     loadData().finally(function () {
//       $("#erRefreshIcon").classList.remove("animate-spin");
//     });
//   });

//   function barChart(target, labels, values, formatter) {
//     var width = 900;
//     var height = 240;
//     var left = 55;
//     var right = 10;
//     var top = 10;
//     var bottom = 40;
//     var max = Math.max.apply(null, values.concat([1])) * 1.12;
//     var ticks = 4;
//     var output = "";
//     var index;

//     for (index = 0; index <= ticks; index += 1) {
//       var y = top + (height - top - bottom) * index / ticks;
//       var tickValue = max * (ticks - index) / ticks;
//       output += '<line x1="' + left + '" x2="' + (width - right) +
//         '" y1="' + y + '" y2="' + y + '" class="stroke-slate-100"/>' +
//         '<text x="' + (left - 8) + '" y="' + (y + 4) +
//         '" text-anchor="end" class="fill-grayish-blue-slate text-[10px]">' +
//         formatter(tickValue) + "</text>";
//     }
//     var slot = (width - left - right) / Math.max(values.length, 1);
//     var barWidth = Math.min(52, slot * 0.55);
//     values.forEach(function (value, valueIndex) {
//       var barHeight = (height - top - bottom) * value / max;
//       var x = left + slot * (valueIndex + 0.5) - barWidth / 2;
//       output += '<rect x="' + x.toFixed(1) + '" y="' +
//         (height - bottom - barHeight).toFixed(1) + '" width="' +
//         barWidth.toFixed(1) + '" height="' + barHeight.toFixed(1) +
//         '" rx="4" class="fill-shazam-blue"/>' +
//         '<text x="' + (x + barWidth / 2).toFixed(1) + '" y="' +
//         (height - bottom + 18) + '" text-anchor="middle" class="fill-slate-700 text-[11px]">' +
//         esc(labels[valueIndex]) + "</text>";
//     });
//     $(target).innerHTML = '<svg viewBox="0 0 ' + width + " " + height +
//       '" class="w-full h-auto">' + output + "</svg>";
//   }

//   function renderModeRows(rows) {
//     var maximum = Math.max.apply(null, rows.map(function (row) { return row.amount; }).concat([1]));
//     $("#erModeRows").innerHTML = rows.length ? rows.map(function (row) {
//       var width = Math.round(row.amount / maximum * 100);
//       return '<li class="flex items-center gap-4"><span class="w-[100px] text-slate-800">' +
//         esc(row.name) + '</span><span class="flex-1 h-3 rounded-full bg-slate-100">' +
//         '<span class="block h-full rounded-full bg-blue-700" style="width:' +
//         width + '%"></span></span><b class="w-24 text-right font-medium text-dark-inky-blue">' +
//         inr(row.amount) + "</b></li>";
//     }).join("") : '<li class="text-slate-400">No completed earnings in this period.</li>';
//   }

//   function renderStatusDonut(rows) {
//     var total = rows.reduce(function (sum, row) { return sum + row.count; }, 0);
//     var radius = 62;
//     var circumference = 2 * Math.PI * radius;
//     var offset = 0;
//     var svg = '<svg viewBox="0 0 160 160" class="w-[170px] h-[170px] shrink-0">' +
//       '<circle cx="80" cy="80" r="' + radius +
//       '" class="fill-none stroke-slate-100" stroke-width="22"/>';
//     rows.forEach(function (row) {
//       var length = total ? circumference * row.count / total : 0;
//       svg += '<circle cx="80" cy="80" r="' + radius +
//         '" class="fill-none" stroke="' + row.color +
//         '" stroke-width="22" stroke-dasharray="' + length.toFixed(2) +
//         " " + (circumference - length).toFixed(2) +
//         '" stroke-dashoffset="' + (-offset).toFixed(2) +
//         '" transform="rotate(-90 80 80)"/>';
//       offset += length;
//     });
//     svg += '<text x="80" y="78" text-anchor="middle" class="fill-dark-inky-blue text-[18px] font-bold">' +
//       total + '</text><text x="80" y="95" text-anchor="middle" class="fill-grayish-blue-slate text-[10px]">Appointments</text></svg>';
//     var legend = rows.filter(function (row) { return row.count; }).map(function (row) {
//       return '<li class="flex items-start gap-3"><i class="w-2.5 h-2.5 rounded-full mt-1.5" style="background:' +
//         row.color + '"></i><div><p class="font-semibold text-dark-inky-blue">' +
//         esc(row.name) + '</p><p class="text-[13px] text-grayish-blue-slate">' +
//         row.count + " • " + row.pct + "%</p></div></li>";
//     }).join("");
//     $("#erStatusDonut").innerHTML = svg +
//       '<ul class="flex-1 min-w-[200px] space-y-3.5 text-[14px]">' +
//       (legend || '<li class="text-slate-400">No appointments in this period.</li>') +
//       "</ul>";
//   }

//   function renderData(data) {
//     state.data = data;
//     state.transactions = data.transactions || [];
//     $("#erPeriodLabel").textContent = data.range.label;
//     $("#erGross").textContent = inr(data.stats.gross);
//     $("#erGrossChange").textContent = data.stats.grossChangePct === null
//       ? "No prior-period comparison"
//       : (data.stats.grossChangePct >= 0 ? "↗ " : "↘ ") +
//         Math.abs(data.stats.grossChangePct) + "% vs prior period";
//     $("#erCommission").textContent = "Not tracked";
//     $("#erNet").textContent = "Not tracked";
//     $("#erPaid").textContent = "Not tracked";
//     $("#erAverage").textContent = inr(data.stats.average);
//     $("#erRevenueCaption").textContent =
//       data.range.label + " · Total " + inr(data.stats.gross);
//     $("#erTopDay").textContent = data.topDay;
//     renderModeRows(data.modeRows || []);
//     $("#erCommDonut").innerHTML =
//       '<p class="text-[14px] text-grayish-blue-slate">Platform commission is not configured in the current data model.</p>';
//     renderStatusDonut(data.statusRows || []);
//     barChart("#erRevenueChart", data.trend.labels, data.trend.values, function (value) {
//       return value >= 1000 ? "₹" + (value / 1000).toFixed(1) + "K" : "₹" + Math.round(value);
//     });
//     barChart("#erHistoryChart", data.history.labels, data.history.values, function (value) {
//       return value >= 1000 ? "₹" + (value / 1000).toFixed(1) + "K" : "₹" + Math.round(value);
//     });

//     $("#erWon").textContent = data.stats.completedCount;
//     $("#erNoShows").textContent = data.stats.noShowCount;
//     $("#erBidRate").textContent = data.stats.bidCount
//       ? Math.round(data.stats.acceptedBidCount / data.stats.bidCount * 100) + "%"
//       : "0%";
//     renderTransactions();
//   }

//   function loadData() {
//     var url = earningsUrl + "?range=" + encodeURIComponent(state.period);
//     return request(url).then(renderData).catch(function (error) {
//       toast(error.message);
//     });
//   }

//   var filters = { q: "", mode: "All Modes", status: "All Status" };

//   function filteredTransactions() {
//     return state.transactions.filter(function (transaction) {
//       var haystack = [
//         transaction.id,
//         transaction.appointmentId,
//         transaction.patient,
//         transaction.mode,
//       ].join(" ").toLowerCase();
//       if (filters.q && !haystack.includes(filters.q.toLowerCase())) return false;
//       if (filters.mode !== "All Modes" && transaction.mode !== filters.mode) return false;
//       if (filters.status !== "All Status" && transaction.status !== filters.status) return false;
//       return true;
//     });
//   }

//   function renderTransactions() {
//     var transactions = filteredTransactions();
//     $("#erTxnRows").innerHTML = transactions.length ? transactions.map(function (transaction) {
//       return '<tr class="border-b border-slate-100 text-[14px]">' +
//         '<td class="px-4 py-3.5 text-slate-700">' + esc(transaction.id) + "</td>" +
//         '<td class="px-3 text-shazam-blue">' + esc(transaction.appointmentId) + "</td>" +
//         '<td class="px-3 text-slate-700">' + esc(transaction.date) + "</td>" +
//         '<td class="px-3"><span class="flex items-center gap-2"><span class="w-7 h-7 rounded-full bg-shazam-blue text-white text-[10px] font-semibold flex items-center justify-center">' +
//         esc(initials(transaction.patient)) + "</span>" + esc(transaction.patient) + "</span></td>" +
//         '<td class="px-3 text-center">' + chip(MODE_CLASSES, transaction.mode) + "</td>" +
//         '<td class="px-3 text-center">' + inr(transaction.gross) + "</td>" +
//         '<td class="px-3 text-center text-slate-500">Not tracked</td>' +
//         '<td class="px-3 text-center font-semibold text-slate-700">' +
//         (transaction.status === "Completed" ? inr(transaction.gross) : "—") + "</td>" +
//         '<td class="px-3 text-center">' + chip(STATUS_CLASSES, transaction.status) + "</td>" +
//         '<td class="px-3 text-center"><button type="button" data-txn="' +
//         esc(transaction.id) + '" title="View">' + EYE + "</button></td></tr>";
//     }).join("") : '<tr><td colspan="10" class="text-center text-[14px] text-grayish-blue-slate py-10">No transactions match this period or filter.</td></tr>';
//   }

//   $("#erTxnSearch").addEventListener("input", function (event) {
//     filters.q = event.target.value.trim();
//     renderTransactions();
//   });
//   $("#erFilterBtn").addEventListener("click", function () {
//     $("#erFilters").classList.toggle("hidden");
//     $("#erFilters").classList.toggle("flex");
//   });
//   $("#erFMode").addEventListener("change", function (event) {
//     filters.mode = event.target.value;
//     renderTransactions();
//   });
//   $("#erFStatus").addEventListener("change", function (event) {
//     filters.status = event.target.value;
//     renderTransactions();
//   });
//   $("#erFReset").addEventListener("click", function () {
//     filters = { q: "", mode: "All Modes", status: "All Status" };
//     $("#erTxnSearch").value = "";
//     $("#erFMode").selectedIndex = 0;
//     $("#erFStatus").selectedIndex = 0;
//     renderTransactions();
//   });

//   function openTransaction(transaction) {
//     $("#tx-id").textContent = transaction.id;
//     $("#tx-net-head").textContent = transaction.status === "Completed"
//       ? inr(transaction.gross)
//       : "Not tracked";
//     $("#tx-gross").textContent = inr(transaction.gross);
//     $("#tx-comm").textContent = "Not tracked";
//     $("#tx-net").textContent = transaction.status === "Completed"
//       ? inr(transaction.gross)
//       : "Not tracked";
//     $("#tx-appt").textContent = transaction.appointmentId;
//     $("#tx-patient").textContent = transaction.patient;
//     $("#tx-date").textContent = transaction.date;
//     $("#tx-mode").innerHTML = chip(MODE_CLASSES, transaction.mode);
//     $("#tx-status").innerHTML = chip(STATUS_CLASSES, transaction.status);
//     $("#tx-status-head").textContent = transaction.status;
//     $("#tx-status-head").className =
//       "text-[12px] px-3 py-1 rounded-full " +
//       (STATUS_CLASSES[transaction.status] || "bg-slate-100 text-slate-600");
//     $("#tx-ref").textContent = transaction.id;
//     $("#tx-method").textContent =
//       state.methods.find(function (method) { return method.isDefault; })?.bank ||
//       "No payout method saved";
//     $("#txTimeline").innerHTML =
//       '<li class="flex items-center gap-2.5"><span class="w-4 h-4 rounded-full bg-kyc-green text-white text-[9px] flex items-center justify-center">✓</span>' +
//       '<b class="font-semibold text-dark-inky-blue">Transaction recorded</b><span class="text-slate-400 text-[13px]">· ' +
//       esc(transaction.date) + "</span></li>" +
//       (transaction.status === "Completed"
//         ? '<li class="flex items-center gap-2.5"><span class="w-4 h-4 rounded-full bg-kyc-green text-white text-[9px] flex items-center justify-center">✓</span><b class="font-semibold text-dark-inky-blue">Appointment completed</b></li>'
//         : "");
//     openModal("m-txn");
//   }

//   $("#erTxnRows").addEventListener("click", function (event) {
//     var button = event.target.closest("[data-txn]");
//     if (!button) return;
//     var transaction = state.transactions.find(function (item) {
//       return item.id === button.dataset.txn;
//     });
//     if (transaction) openTransaction(transaction);
//   });
//   $("#txCopy").addEventListener("click", function () {
//     navigator.clipboard?.writeText($("#tx-ref").textContent);
//     toast("Reference copied");
//   });
//   $("#txReceiptBtn").addEventListener("click", function () {
//     var transaction = state.transactions.find(function (item) {
//       return item.id === $("#tx-ref").textContent;
//     });
//     if (!transaction) return;
//     var lines = [
//       "Transaction: " + transaction.id,
//       "Appointment: " + transaction.appointmentId,
//       "Patient: " + transaction.patient,
//       "Date: " + transaction.date,
//       "Gross: " + inr(transaction.gross),
//       "Status: " + transaction.status,
//     ];
//     var anchor = document.createElement("a");
//     anchor.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
//     anchor.download = "receipt-" + transaction.id + ".txt";
//     anchor.click();
//     URL.revokeObjectURL(anchor.href);
//   });

//   document.addEventListener("click", function (event) {
//     var closeButton = event.target.closest("[data-close]");
//     if (closeButton) {
//       closeModal(closeButton.dataset.close);
//       return;
//     }
//     if (event.target.hasAttribute("data-modal")) closeModal(event.target.id);
//   });
//   document.addEventListener("keydown", function (event) {
//     if (event.key === "Escape") {
//       $$("[data-modal].flex").forEach(function (modal) {
//         closeModal(modal.id);
//       });
//     }
//   });

//   function renderMethods() {
//     $("#erMethods").innerHTML = state.methods.length ? state.methods.map(function (method) {
//       var verified = method.status === "Verified";
//       return '<div class="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-wrap items-start justify-between gap-4">' +
//         '<div><div class="flex flex-wrap items-center gap-3"><b class="text-[14px] font-semibold text-dark-inky-blue">' +
//         esc(method.bank) + " ···· " + esc(method.last4) + "</b>" +
//         '<span class="text-[12px] px-3 py-0.5 rounded-full ' +
//         (verified ? "bg-green-50 text-kyc-green" : "bg-orange-50 text-instant-orange") +
//         '">' + esc(method.status) + "</span></div>" +
//         '<p class="text-[13px] text-grayish-blue-slate mt-1">Account holder: ' +
//         esc(method.holder) + "</p>" +
//         (method.isDefault
//           ? '<span class="inline-block text-[12px] px-3 py-1 rounded-full bg-blue-50 text-shazam-blue mt-3">Default payout method</span>'
//           : "") +
//         "</div><div class=\"flex items-center gap-2\">" +
//         (!method.isDefault
//           ? '<button type="button" data-default="' + method.id +
//             '" class="text-[13px] font-medium px-4 py-2 rounded-lg border border-slate-300">Set default</button>'
//           : "") +
//         '<button type="button" data-edit="' + method.id +
//         '" class="text-[13px] font-medium px-4 py-2 rounded-lg border border-slate-300">Edit</button>' +
//         '<button type="button" data-remove="' + method.id +
//         '" class="text-[13px] font-medium px-4 py-2 rounded-lg border border-red-500 text-red-500">Remove</button></div></div>';
//     }).join("") : '<div class="bg-white rounded-xl border border-slate-200 p-8 text-center text-[14px] text-grayish-blue-slate">No payment method added yet.</div>';
//   }

//   function loadMethods() {
//     return request(methodsUrl).then(function (body) {
//       state.methods = body.methods || [];
//       renderMethods();
//     }).catch(function (error) {
//       toast(error.message);
//     });
//   }

//   var editingId = null;

//   function openMethod(method) {
//     editingId = method ? method.id : null;
//     $("#pmTitle").textContent = method ? "Edit payout method" : "Add payout method";
//     $("#pmHolder").value = method ? method.holder : "";
//     $("#pmBank").value = method ? method.bank : "";
//     $("#pmAccount").value = "";
//     $("#pmConfirm").value = "";
//     $("#pmIfsc").value = method ? method.ifsc : "";
//     $("#pmType").value = method ? method.type : "Savings";
//     $("#pmAccountHint").classList.toggle("hidden", !method);
//     $("#pmError").classList.add("hidden");
//     openModal("m-method");
//   }

//   $("#erAddMethod").addEventListener("click", function () {
//     openMethod(null);
//   });
//   $("#pmIfsc").addEventListener("input", function (event) {
//     event.target.value = event.target.value.toUpperCase();
//   });
//   ["#pmAccount", "#pmConfirm"].forEach(function (selector) {
//     $(selector).addEventListener("input", function (event) {
//       event.target.value = event.target.value.replace(/\D/g, "");
//     });
//   });

//   $("#pmForm").addEventListener("submit", function (event) {
//     event.preventDefault();
//     var holder = $("#pmHolder").value.trim();
//     var bank = $("#pmBank").value.trim();
//     var account = $("#pmAccount").value.trim();
//     var confirm = $("#pmConfirm").value.trim();
//     var ifsc = $("#pmIfsc").value.trim().toUpperCase();
//     var type = $("#pmType").value;
//     var method = state.methods.find(function (item) { return item.id === editingId; });
//     var needsAccount = !method || account || confirm;
//     var error = "";

//     if (!holder || !bank) error = "Enter the account holder name and bank name.";
//     if (!error && needsAccount && !/^\d{9,18}$/.test(account)) {
//       error = "Account number must be 9 to 18 digits.";
//     }
//     if (!error && needsAccount && account !== confirm) {
//       error = "Account numbers do not match.";
//     }
//     if (!error && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
//       error = "Enter a valid IFSC code.";
//     }
//     if (error) {
//       $("#pmError").textContent = error;
//       $("#pmError").classList.remove("hidden");
//       return;
//     }

//     var payload = {
//       action: method ? "update" : "add",
//       method: {
//         id: editingId,
//         holder: holder,
//         bank: bank,
//         ifsc: ifsc,
//         type: type,
//         last4: needsAccount ? account.slice(-4) : "",
//         isDefault: !method && state.methods.length === 0,
//       },
//     };
//     $("#pmSave").disabled = true;
//     request(methodsUrl, {
//       method: "POST",
//       headers: { "Content-Type": "application/json" },
//       body: JSON.stringify(payload),
//     }).then(function (body) {
//       state.methods = body.methods || [];
//       renderMethods();
//       closeModal("m-method");
//       toast(method ? "Payout method updated" : "Payout method added");
//     }).catch(function (requestError) {
//       $("#pmError").textContent = requestError.message;
//       $("#pmError").classList.remove("hidden");
//     }).finally(function () {
//       $("#pmSave").disabled = false;
//     });
//   });

//   $("#erMethods").addEventListener("click", function (event) {
//     var editButton = event.target.closest("[data-edit]");
//     var removeButton = event.target.closest("[data-remove]");
//     var defaultButton = event.target.closest("[data-default]");
//     var method;
//     if (editButton) {
//       method = state.methods.find(function (item) {
//         return item.id === Number(editButton.dataset.edit);
//       });
//       if (method) openMethod(method);
//     } else if (removeButton) {
//       request(methodsUrl, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ action: "remove", id: Number(removeButton.dataset.remove) }),
//       }).then(function (body) {
//         state.methods = body.methods || [];
//         renderMethods();
//         toast("Payout method removed");
//       }).catch(function (error) { toast(error.message); });
//     } else if (defaultButton) {
//       request(methodsUrl, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ action: "set_default", id: Number(defaultButton.dataset.default) }),
//       }).then(function (body) {
//         state.methods = body.methods || [];
//         renderMethods();
//         toast("Default payout method updated");
//       }).catch(function (error) { toast(error.message); });
//     }
//   });

//   loadData();
//   loadMethods();
// })();


(function () {
  "use strict";

  var page = document.getElementById("earningsPage");
  if (!page) return;

  var earningsUrl = page.dataset.earningsUrl;
  var methodsUrl = page.dataset.methodsUrl;
  var exportUrl = page.dataset.exportUrl;

  var csrfToken = document.cookie
    .split("; ")
    .find(function (cookie) {
      return cookie.startsWith("csrftoken=");
    })
    ?.split("=")[1] || "";

  var state = {
    period: "month",
    data: null,
    transactions: [],
    methods: []
  };

  var MODE_CLASSES = {
    "Clinic Visit": "bg-green-call text-green-dark border border-[#D1FAE599]",
    "Video Call": "bg-green-call text-green-dark border border-[#D1FAE599]",
    "Voice Call": "bg-purple-call text-[#9333EA] border border-[#F3E8FF99]",
    "Home Visit": "bg-yellow-call text-[#D97706] border border-[#FEF3C799]",
    "Chat": "bg-blue-50 text-facebook-blue"
  };

  var STATUS_CLASSES = {
    Settled: "bg-green-call text-green-dark border border-[#D1FAE599]",
    Completed: "bg-emerald-50 text-emerald-700",
    Accepted: "bg-lime-blue text-main-blue",
    Pending: "bg-yellow-call text-[#D97706] border border-[#FEF3C799]",
    Cancelled: "bg-white2 border border-popup-border3 text-ashy-blue",
    Missed: "bg-white2 border border-popup-border3 text-ashy-blue",
    "No Show": "bg-red-50 text-red-700"
  };

  var TAB_ON = "text-shazam-blue border-shazam-blue font-medium";
  var TAB_OFF = "text-slate-600 border-transparent font-normal";

  var EYE = '<svg class="w-5 h-5 text-shazam-blue" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';

  function $(selector) {
    return document.querySelector(selector);
  }

  function $$(selector) {
    return Array.prototype.slice.call(
      document.querySelectorAll(selector)
    );
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[character];
    });
  }

  function inr(value) {
    return "₹" + Number(value || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2
    });
  }

  function initials(value) {
    return String(value || "")
      .split(/\s+/)
      .map(function (word) {
        return word[0];
      })
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }

  function toggle(element, on, onClasses, offClasses) {
    onClasses.split(" ").forEach(function (name) {
      element.classList.toggle(name, on);
    });

    offClasses.split(" ").forEach(function (name) {
      element.classList.toggle(name, !on);
    });
  }

  function chip(classMap, label) {
    var classes = classMap[label] || "bg-slate-100 text-slate-600";

    return '<span class="inline-block text-[12px] px-2.5 py-1 rounded-full ' +
      classes + '">' + esc(label) + "</span>";
  }

  function toast(message) {
    var element = $("#erToast");
    element.textContent = message;
    element.classList.remove("hidden");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(function () {
      element.classList.add("hidden");
    }, 2400);
  }

  function openModal(id) {
    var modal = $("#" + id);
    if (!modal) return;

    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }

  function closeModal(id) {
    var modal = $("#" + id);
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }

  function request(url, options) {
    options = options || {};
    options.credentials = "same-origin";
    options.cache = "no-store";

    options.headers = Object.assign(
      {
        "X-CSRFToken": csrfToken,
        "X-Requested-With": "XMLHttpRequest"
      },
      options.headers || {}
    );

    return fetch(url, options).then(function (response) {
      return response.json().then(function (body) {
        if (!response.ok) {
          throw new Error(body.error || "Request failed.");
        }

        return body;
      });
    });
  }

  function showTab(name) {
    $$(".er-tab").forEach(function (tab) {
      toggle(
        tab,
        tab.dataset.tab === name,
        TAB_ON,
        TAB_OFF
      );
    });

    $$("[data-pane]").forEach(function (pane) {
      pane.classList.toggle(
        "hidden",
        pane.id !== "er-" + name
      );
    });
  }

  showTab("transactions");

  $("#erTabs").addEventListener("click", function (event) {
    var tab = event.target.closest(".er-tab");

    if (tab) {
      showTab(tab.dataset.tab);
    }
  });

  $("#erViewAll").addEventListener("click", function () {
    showTab("transactions");
  });

  function closeMenus() {
    $("#erPeriodMenu").classList.add("hidden");
    $("#erExportMenu").classList.add("hidden");
  }

  $("#erPeriodBtn").addEventListener("click", function () {
    var menu = $("#erPeriodMenu");
    var wasHidden = menu.classList.contains("hidden");

    closeMenus();
    menu.classList.toggle("hidden", !wasHidden);
  });

  $("#erExportBtn").addEventListener("click", function () {
    var menu = $("#erExportMenu");
    var wasHidden = menu.classList.contains("hidden");

    closeMenus();
    menu.classList.toggle("hidden", !wasHidden);
  });

  $("#erPeriodMenu").addEventListener("click", function (event) {
    var button = event.target.closest("[data-period]");

    if (!button) return;

    state.period = button.dataset.period;

    closeMenus();
    loadData();
  });

  $("#erExportMenu").addEventListener("click", function (event) {
    var button = event.target.closest("[data-export]");

    if (!button) return;

    closeMenus();

    window.location.href =
      exportUrl + "?range=" + encodeURIComponent(state.period) +
      "&format=" + encodeURIComponent(button.dataset.export);
  });

  document.addEventListener("click", function (event) {
    if (!event.target.closest(
      "#erPeriodBtn, #erPeriodMenu, #erExportBtn, #erExportMenu"
    )) {
      closeMenus();
    }
  });

  $("#erRefresh").addEventListener("click", function () {
    var button = $("#erRefresh");
    button.disabled = true;
    button.classList.add("is-refreshing");
    button.setAttribute("aria-busy", "true");

    loadData().finally(function () {
      button.classList.remove("is-refreshing");
      button.removeAttribute("aria-busy");
      button.disabled = false;
    });
  });

  function barChart(target, labels, values, formatter) {
    var width = 900;
    var height = 240;
    var left = 55;
    var right = 10;
    var top = 10;
    var bottom = 40;

    var maxValue = Math.max.apply(null, values.concat([0]));

    if (!values.length || maxValue <= 0) {
      $(target).innerHTML =
        '<div class="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-[13px] text-slate-500">No revenue data available for this period.</div>';
      return;
    }

    var max = maxValue * 1.12;
    var ticks = 4;
    var output = "";
    var index;

    for (index = 0; index <= ticks; index += 1) {
      var y = top + (height - top - bottom) * index / ticks;
      var tickValue = max * (ticks - index) / ticks;

      output += '<line x1="' + left +
        '" x2="' + (width - right) +
        '" y1="' + y +
        '" y2="' + y +
        '" class="stroke-slate-100"/>' +
        '<text x="' + (left - 8) +
        '" y="' + (y + 4) +
        '" text-anchor="end" class="fill-grayish-blue-slate text-[10px]">' +
        formatter(tickValue) + "</text>";
    }

    var slot = (width - left - right) /
      Math.max(values.length, 1);

    var barWidth = Math.min(52, slot * 0.55);

    values.forEach(function (value, valueIndex) {
      var barHeight =
        (height - top - bottom) * value / max;

      var x =
        left + slot * (valueIndex + 0.5) - barWidth / 2;

      output += '<rect x="' + x.toFixed(1) +
        '" y="' + (height - bottom - barHeight).toFixed(1) +
        '" width="' + barWidth.toFixed(1) +
        '" height="' + barHeight.toFixed(1) +
        '" rx="4" class="fill-shazam-blue"/>' +
        '<text x="' + (x + barWidth / 2).toFixed(1) +
        '" y="' + (height - bottom + 18) +
        '" text-anchor="middle" class="fill-slate-700 text-[11px]">' +
        esc(labels[valueIndex]) + "</text>";
    });

    $(target).innerHTML =
      '<svg viewBox="0 0 ' + width + " " + height +
      '" class="w-full h-auto">' + output + "</svg>";
  }


  function renderModeRows(rows) {
    var maximum = Math.max.apply(
      null,
      rows.map(function (row) {
        return row.amount;
      }).concat([1])
    );

    $("#erModeRows").innerHTML = rows.length
      ? rows.map(function (row) {
        var width = Math.round(
          row.amount / maximum * 100
        );

        return '<li class="flex items-center gap-4">' +
          '<span class="w-[100px] text-slate-800">' +
          esc(row.name) +
          '</span><span class="flex-1 h-3 rounded-full bg-slate-100">' +
          '<span class="block h-full rounded-full bg-blue-700" style="width:' +
          width +
          '%"></span></span><b class="w-24 text-right font-medium text-dark-inky-blue">' +
          inr(row.amount) +
          "</b></li>";
      }).join("")
      : '<li class="text-slate-400">No completed earnings in this period.</li>';
  }

  function renderStatusDonut(rows) {
    var total = rows.reduce(function (sum, row) {
      return sum + row.count;
    }, 0);

    var radius = 62;
    var circumference = 2 * Math.PI * radius;
    var offset = 0;

    var svg =
      '<svg viewBox="0 0 160 160" class="w-[170px] h-[170px] shrink-0">' +
      '<circle cx="80" cy="80" r="' + radius +
      '" class="fill-none stroke-slate-100" stroke-width="22"/>';

    rows.forEach(function (row) {
      var length = total
        ? circumference * row.count / total
        : 0;

      svg += '<circle cx="80" cy="80" r="' + radius +
        '" class="fill-none" stroke="' + row.color +
        '" stroke-width="22" stroke-dasharray="' +
        length.toFixed(2) + " " +
        (circumference - length).toFixed(2) +
        '" stroke-dashoffset="' + (-offset).toFixed(2) +
        '" transform="rotate(-90 80 80)"/>';

      offset += length;
    });

    svg +=
      '<text x="80" y="78" text-anchor="middle" class="fill-dark-inky-blue text-[18px] font-bold">' +
      total +
      '</text><text x="80" y="95" text-anchor="middle" class="fill-grayish-blue-slate text-[10px]">Appointments</text></svg>';

    var legend = rows
      .filter(function (row) {
        return row.count;
      })
      .map(function (row) {
        return '<li class="flex items-start gap-3">' +
          '<i class="w-2.5 h-2.5 rounded-full mt-1.5" style="background:' +
          row.color +
          '"></i><div><p class="font-semibold text-dark-inky-blue">' +
          esc(row.name) +
          '</p><p class="text-[13px] text-grayish-blue-slate">' +
          row.count + " • " + row.pct +
          "%</p></div></li>";
      }).join("");

    $("#erStatusDonut").innerHTML =
      svg +
      '<ul class="flex-1 min-w-[200px] space-y-3.5 text-[14px]">' +
      (legend ||
        '<li class="text-slate-400">No appointments in this period.</li>') +
      "</ul>";
  }

  function renderData(data) {
    state.data = data;
    state.transactions = data.transactions || [];

    $("#erPeriodLabel").textContent = data.range.label;

    $("#erGross").textContent = inr(data.stats.gross);

    $("#erGrossChange").textContent =
      data.stats.grossChangePct === null
        ? "No prior-period comparison"
        : (data.stats.grossChangePct >= 0 ? "↗ " : "↘ ") +
        Math.abs(data.stats.grossChangePct) +
        "% vs prior period";

    $("#erCommission").textContent = "Not tracked";
    $("#erNet").textContent = "Not tracked";
    $("#erPaid").textContent = "Not tracked";

    $("#erAverage").textContent = inr(data.stats.average);

    $("#erRevenueCaption").textContent =
      data.range.label + " · Total " + inr(data.stats.gross);

    $("#erTopDay").textContent = data.topDay;

    renderModeRows(data.modeRows || []);

    $("#erCommDonut").innerHTML =
      '<p class="text-[14px] text-grayish-blue-slate">Platform commission is not configured in the current data model.</p>';

    renderStatusDonut(data.statusRows || []);

    barChart(
      "#erRevenueChart",
      data.trend.labels,
      data.trend.values,
      function (value) {
        return value >= 1000
          ? "₹" + (value / 1000).toFixed(1) + "K"
          : "₹" + Math.round(value);
      }
    );

    barChart(
      "#erHistoryChart",
      data.history.labels,
      data.history.values,
      function (value) {
        return value >= 1000
          ? "₹" + (value / 1000).toFixed(1) + "K"
          : "₹" + Math.round(value);
      }
    );

    $("#erWon").textContent = data.stats.completedCount;
    $("#erNoShows").textContent = data.stats.noShowCount;

    $("#erBidRate").textContent = data.stats.bidCount
      ? Math.round(
        data.stats.acceptedBidCount /
        data.stats.bidCount * 100
      ) + "%"
      : "0%";

    renderTransactions();
  }

  function loadData() {
    var url =
      earningsUrl + "?range=" + encodeURIComponent(state.period);

    return request(url)
      .then(renderData)
      .catch(function (error) {
        toast(error.message);
      });
  }

  var filters = {
    q: "",
    mode: "All Modes",
    status: "All Status"
  };

  function filteredTransactions() {
    return state.transactions.filter(function (transaction) {
      var haystack = [
        transaction.id,
        transaction.appointmentId,
        transaction.booking,
        transaction.patient,
        transaction.mode
      ].join(" ").toLowerCase();

      if (
        filters.q &&
        !haystack.includes(filters.q.toLowerCase())
      ) {
        return false;
      }

      if (
        filters.mode !== "All Modes" &&
        transaction.mode !== filters.mode
      ) {
        return false;
      }

      if (
        filters.status !== "All Status" &&
        transaction.status !== filters.status
      ) {
        return false;
      }

      return true;
    });
  }

  function renderTransactions() {
    var transactions = filteredTransactions();

    $("#erTxnRows").innerHTML = transactions.length
      ? transactions.map(function (transaction) {
        return '<tr class="border-b border-white2 heading-14 text-center">' +
          '<td class="px-4 py-5 text-black-3 font-semibold">' +
          esc(transaction.id) + "</td>" +
          '<td class="px-3 text-main-blue font-semibold">' +
          esc(transaction.appointmentId) + "</td>" +
          '<td class="px-3 text-popup-label font-normal">' +
          esc(transaction.dateShort) + "</td>" +
          '<td class="px-3 text-black-3 font-medium"><div class="mx-auto flex w-44 max-w-full items-center gap-2.5 text-left">' +
          '<span class="w-7 h-7 shrink-0 rounded-full bg-main-blue text-white text-[10px] font-semibold flex items-center justify-center">' +
          esc(initials(transaction.patient)) +
          '</span><span class="truncate">' + esc(transaction.patient) + "</span></div></td>" +
          '<td class="px-3 text-center">' +
          chip(MODE_CLASSES, transaction.mode) + "</td>" +
          '<td class="px-3 text-center text-black-3">' +
          inr(transaction.gross) + "</td>" +

          '<td class="px-3 text-center font-semibold ' +
          (transaction.net === null ? "text-black-3" : "text-green-dark") +
          '">' +
          (transaction.net === null
            ? "Not tracked"
            : inr(transaction.net)) +
          "</td>" +
          '<td class="px-3 text-center">' +
          chip(STATUS_CLASSES, transaction.status) + "</td>" +
          '<td class="px-3 text-center"><button type="button" data-txn="' +
          esc(transaction.id) +
          '" title="View">' + EYE + "</button></td></tr>";
      }).join("")
      : '<tr><td colspan="9" class="text-center text-[14px] text-grayish-blue-slate py-10">No transactions match this period or filter.</td></tr>';
  }

  $("#erTxnSearch").addEventListener("input", function (event) {
    filters.q = event.target.value.trim();
    renderTransactions();
  });

  var ER_DD_OPTS = {
    mode: ["All Modes", "Clinic Visit", "Home Visit"],
    status: ["All Status", "Settled", "Completed", "Accepted", "Pending", "Cancelled", "Missed"]
  };
  var ER_DD_CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>';
  var ER_DD_BTN = "w-full border border-[#CBD5E1] rounded-lg px-3.5 py-2.5 text-sm text-black-3 bg-white outline-none focus:border-shazam-blue focus:ring-[3px] focus:ring-blue-100 flex items-center justify-between gap-6 !py-2 !text-[14px] !w-auto cursor-pointer";

  function buildErDD() {
    $$("[data-er-dd]").forEach(function (w) {
      var k = w.dataset.erDd;
      var opts = ER_DD_OPTS[k] || [];
      w.innerHTML =
        '<button type="button" class="' +
        ER_DD_BTN +
        '"><span>' +
        esc(filters[k]) +
        "</span>" +
        ER_DD_CHEV +
        '</button><div class="er-dd-menu hidden absolute top-[calc(100%+6px)] left-0 z-30 min-w-[170px] bg-white border border-slate-200 rounded-[14px] p-2 shadow-[0_10px_30px_rgba(15,23,42,.12)]">' +
        opts
          .map(function (o) {
            return (
              '<button type="button" class="block w-full text-left text-[14px] px-3 py-2 rounded-lg hover:bg-blue-50 hover:text-shazam-blue font-semibold cursor-pointer ' +
              (o === filters[k]
                ? "bg-blue-50 text-shazam-blue"
                : "text-slate-800") +
              '" data-er-v="' +
              esc(o) +
              '">' +
              esc(o) +
              "</button>"
            );
          })
          .join("") +
        "</div>";
    });
  }

  buildErDD();

  document.addEventListener("click", function (event) {
    var w = event.target.closest("[data-er-dd]");
    $$(".er-dd-menu").forEach(function (m) {
      if (!w || !w.contains(m)) m.classList.add("hidden");
    });
    if (!w) return;
    var opt = event.target.closest("[data-er-v]");
    if (opt) {
      filters[w.dataset.erDd] = opt.dataset.erV;
      buildErDD();
      renderTransactions();
      return;
    }
    if (event.target.closest("button")) {
      w.querySelector(".er-dd-menu").classList.toggle("hidden");
    }
  });

  $("#erFilterBtn").addEventListener("click", function () {
    $("#erFilters").classList.toggle("hidden");
    $("#erFilters").classList.toggle("flex");
  });

  $("#erFReset").addEventListener("click", function () {
    filters = {
      q: "",
      mode: "All Modes",
      status: "All Status"
    };

    $("#erTxnSearch").value = "";
    buildErDD();
    renderTransactions();
  });



  function openTransaction(transaction) {
    $("#tx-id").textContent = transaction.id;

    $("#tx-net-head").textContent =
      transaction.net === null
        ? "Not tracked"
        : inr(transaction.net);

    $("#tx-gross").textContent = inr(transaction.gross);
    $("#tx-comm").textContent =
      transaction.commission === null
        ? "Not tracked"
        : inr(transaction.commission);

    $("#tx-net").textContent =
      transaction.net === null
        ? "Not tracked"
        : inr(transaction.net);

    $("#tx-appt").textContent = transaction.appointmentId;
    $("#tx-patient").textContent = transaction.patient;
    $("#tx-date").textContent = transaction.date;

    $("#tx-mode").innerHTML =
      chip(MODE_CLASSES, transaction.mode);

    $("#tx-status").innerHTML =
      chip(STATUS_CLASSES, transaction.status);

    $("#tx-status-head").textContent = transaction.status;

    $("#tx-status-head").className =
      "text-[12px] px-3 py-1 rounded-full " +
      (STATUS_CLASSES[transaction.status] ||
        "bg-slate-100 text-slate-600");

    $("#tx-ref").textContent = transaction.id;

    $("#tx-method").textContent =
      state.methods.find(function (method) {
        return method.isDefault;
      })?.bank || "No payout method saved";

    $("#txTimeline").innerHTML =
      (transaction.status === "Completed" || transaction.status === "Settled"
        ? '<li class="flex items-center gap-2.5">' +
        '<span class="w-4 h-4 rounded-full bg-kyc-green text-white text-[9px] flex items-center justify-center">✓</span>' +
        '<b class="font-semibold text-dark-inky-blue">Appointment completed</b></li>'
        : "") +
      '<li class="flex items-center gap-2.5">' +
      '<span class="w-4 h-4 rounded-full bg-kyc-green text-white text-[9px] flex items-center justify-center">✓</span>' +
      '<b class="font-semibold text-dark-inky-blue">Transaction recorded</b>' +
      '<span class="text-slate-400 text-[13px]">· ' +
      esc(transaction.date) +
      "</span></li>" +
      (transaction.isDemo && transaction.status === "Settled"
        ? '<li class="flex items-center gap-2.5"><span class="w-4 h-4 rounded-full bg-kyc-green text-white text-[9px] flex items-center justify-center">✓</span><b class="font-semibold text-dark-inky-blue">Demo payout processed</b></li><li class="flex items-center gap-2.5"><span class="w-4 h-4 rounded-full bg-kyc-green text-white text-[9px] flex items-center justify-center">✓</span><b class="font-semibold text-dark-inky-blue">Illustrative settlement to bank</b></li>'
        : "");

    openModal("m-txn");
  }

  $("#erTxnRows").addEventListener("click", function (event) {
    var button = event.target.closest("[data-txn]");

    if (!button) return;

    var transaction = state.transactions.find(function (item) {
      return item.id === button.dataset.txn;
    });

    if (transaction) {
      openTransaction(transaction);
    }
  });

  $("#txCopy").addEventListener("click", function () {
    navigator.clipboard?.writeText($("#tx-ref").textContent);
    toast("Reference copied");
  });

  $("#txReceiptBtn").addEventListener("click", function () {
    var transaction = state.transactions.find(function (item) {
      return item.id === $("#tx-ref").textContent;
    });

    if (!transaction) return;

    window.location.href = transaction.receiptUrl;
  });

  document.addEventListener("click", function (event) {
    var closeButton = event.target.closest("[data-close]");

    if (closeButton) {
      closeModal(closeButton.dataset.close);
      return;
    }

    if (event.target.hasAttribute("data-modal")) {
      closeModal(event.target.id);
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      $$("[data-modal].flex").forEach(function (modal) {
        closeModal(modal.id);
      });
    }
  });

  function renderMethods() {
    $("#erMethods").innerHTML = state.methods.length
      ? state.methods.map(function (method) {
        var verified = method.status === "Verified";

        return '<div class="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-wrap items-start justify-between gap-4">' +
          '<div><div class="flex flex-wrap items-center gap-3">' +
          '<b class="text-[14px] font-semibold text-dark-inky-blue">' +
          esc(method.bank) + " ···· " +
          esc(method.last4) + "</b>" +
          '<span class="text-[12px] px-3 py-0.5 rounded-full ' +
          (verified
            ? "bg-green-call border border-[#D1FAE599] text-green-dark"
            : "bg-orange-50 text-instant-orange") +
          '">' + esc(method.status) + "</span></div>" +
          '<p class="text-[13px] text-grayish-blue-slate mt-1">Account holder: ' +
          esc(method.holder) + "</p>" +
          (method.isDefault
            ? '<span class="inline-block text-[12px] px-3 py-1 rounded-full bg-blue-50 text-shazam-blue mt-3">Default payout method</span>'
            : "") +
          "</div><div class=\"flex items-center gap-2\">" +
          (!method.isDefault
            ? '<button type="button" data-default="' +
            method.id +
            '" class="text-[13px] font-medium px-4 py-2 rounded-lg border border-slate-300">Set default</button>'
            : "") +
          '<button type="button" data-edit="' +
          method.id +
          '" class="text-[13px] font-medium px-4 py-2 rounded-lg border border-slate-300">Edit</button>' +
          '<button type="button" data-remove="' +
          method.id +
          '" class="text-[13px] font-medium px-4 py-2 rounded-lg border border-red-500 text-red-500">Remove</button></div></div>';
      }).join("")
      : '<div class="bg-white rounded-xl border border-slate-200 p-8 text-center text-[14px] text-grayish-blue-slate">No payment method added yet.</div>';
  }

  function loadMethods() {
    return request(methodsUrl)
      .then(function (body) {
        state.methods = body.methods || [];
        renderMethods();
      })
      .catch(function (error) {
        toast(error.message);
      });
  }

  var editingId = null;

  function openMethod(method) {
    editingId = method ? method.id : null;

    $("#pmTitle").textContent =
      method ? "Edit payout method" : "Add payout method";

    $("#pmHolder").value = method ? method.holder : "";
    $("#pmBank").value = method ? method.bank : "";
    $("#pmAccount").value = "";
    $("#pmConfirm").value = "";
    $("#pmIfsc").value = method ? method.ifsc : "";
    $("#pmType").value = method ? method.type : "Savings";

    $("#pmAccountHint").classList.toggle("hidden", !method);
    $("#pmError").classList.add("hidden");

    openModal("m-method");
  }

  $("#erAddMethod").addEventListener("click", function () {
    openMethod(null);
  });

  $("#pmIfsc").addEventListener("input", function (event) {
    event.target.value = event.target.value.toUpperCase();
  });

  ["#pmAccount", "#pmConfirm"].forEach(function (selector) {
    $(selector).addEventListener("input", function (event) {
      event.target.value = event.target.value.replace(/\D/g, "");
    });
  });

  $("#pmForm").addEventListener("submit", function (event) {
    event.preventDefault();

    var holder = $("#pmHolder").value.trim();
    var bank = $("#pmBank").value.trim();
    var account = $("#pmAccount").value.trim();
    var confirm = $("#pmConfirm").value.trim();
    var ifsc = $("#pmIfsc").value.trim().toUpperCase();
    var type = $("#pmType").value;

    var method = state.methods.find(function (item) {
      return item.id === editingId;
    });

    var needsAccount = !method || account || confirm;
    var error = "";

    if (!holder || !bank) {
      error = "Enter the account holder name and bank name.";
    }

    if (!error && needsAccount && !/^\d{9,18}$/.test(account)) {
      error = "Account number must be 9 to 18 digits.";
    }

    if (!error && needsAccount && account !== confirm) {
      error = "Account numbers do not match.";
    }

    if (!error && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      error = "Enter a valid IFSC code.";
    }

    if (error) {
      $("#pmError").textContent = error;
      $("#pmError").classList.remove("hidden");
      return;
    }

    var payload = {
      action: method ? "update" : "add",
      method: {
        id: editingId,
        holder: holder,
        bank: bank,
        ifsc: ifsc,
        type: type,
        last4: needsAccount ? account.slice(-4) : "",
        isDefault: !method && state.methods.length === 0
      }
    };

    $("#pmSave").disabled = true;

    request(methodsUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    })
      .then(function (body) {
        state.methods = body.methods || [];
        renderMethods();

        closeModal("m-method");

        toast(
          method
            ? "Payout method updated"
            : "Payout method added"
        );
      })
      .catch(function (requestError) {
        $("#pmError").textContent = requestError.message;
        $("#pmError").classList.remove("hidden");
      })
      .finally(function () {
        $("#pmSave").disabled = false;
      });
  });

  $("#erMethods").addEventListener("click", function (event) {
    var editButton = event.target.closest("[data-edit]");
    var removeButton = event.target.closest("[data-remove]");
    var defaultButton = event.target.closest("[data-default]");

    var method;

    if (editButton) {
      method = state.methods.find(function (item) {
        return item.id === Number(editButton.dataset.edit);
      });

      if (method) {
        openMethod(method);
      }

    } else if (removeButton) {
      request(methodsUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action: "remove",
          id: Number(removeButton.dataset.remove)
        })
      })
        .then(function (body) {
          state.methods = body.methods || [];
          renderMethods();
          toast("Payout method removed");
        })
        .catch(function (error) {
          toast(error.message);
        });

    } else if (defaultButton) {
      request(methodsUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action: "set_default",
          id: Number(defaultButton.dataset.default)
        })
      })
        .then(function (body) {
          state.methods = body.methods || [];
          renderMethods();
          toast("Default payout method updated");
        })
        .catch(function (error) {
          toast(error.message);
        });
    }
  });

  loadData();
  loadMethods();

})();
