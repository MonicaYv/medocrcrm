(function () {
  'use strict';

  var page = document.getElementById('earningsPage');
  if (!page) return;

  var BLUE = '#1f6feb', GREEN = '#10b981';

  /* ---------- Live data ---------- */
  var data = {
    range: { label: 'This Month' },
    stats: { gross: 0, reportedRevenue: 0, awaitingPayment: null, netRecorded: null, revenueBookingCount: 0, completedCount: 0, averageRevenuePerBooking: 0, appointmentCount: 0 },
    trend: { labels: [], values: [] },
    line: { labels: [], revenue: [], completed: [] },
    topServices: [],
    categories: [],
    status: [],
    history: { labels: [], values: [] },
    transactions: [],
    methods: []
  };

  /* ---------- Helpers ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var inr = function (v) { return '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); };
  var short = function (v) { return v >= 100000 ? '₹' + (v / 100000).toFixed(1).replace(/\.0$/, '') + 'L' : v >= 1000 ? '₹' + (v / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : '₹' + v; };
  var signed = function (n) { return (n < 0 ? '−' : '+') + inr(Math.abs(n)); };
  var fmtDate = function (d) { return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
  var fmtTime = function (d) { return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // Modals use "hidden" / "flex" utility classes.
  function openEl(el) { el.classList.remove('hidden'); el.classList.add('flex'); el.setAttribute('aria-hidden', 'false'); }
  function closeEl(el) { el.classList.add('hidden'); el.classList.remove('flex'); el.setAttribute('aria-hidden', 'true'); }
  // Swap two class sets on an element.
  function swap(el, on, onCls, offCls) {
    el.classList.remove.apply(el.classList, (on ? offCls : onCls).split(' '));
    el.classList.add.apply(el.classList, (on ? onCls : offCls).split(' '));
  }

  var PILL = {
    'Completed': 'bg-emerald-50 text-emerald-600', 'Accepted': 'bg-blue-50 text-brand',
    'Pending': 'bg-amber-50 text-amber-700', 'No Show': 'bg-red-50 text-red-600',
    'Cancelled': 'bg-gray-100 text-gray-600', 'Pending verification': 'bg-amber-50 text-amber-700'
  };
  var pill = function (s) { return '<span class="px-2 py-0.5 rounded-md text-s10 font-medium whitespace-nowrap ' + (PILL[s] || '') + '">' + esc(s) + '</span>'; };
  var amtCls = function (n) { return 'e-td font-semibold ' + (n < 0 ? 'text-red-600' : 'text-emerald-600'); };

  /* ---------- Charts ---------- */
  if (window.Chart) Chart.defaults.color = '#6b7280';
  var charts = {};

  // Same formula as --u in style.css (1px scaled by screen width), so chart text grows with the page.
  function unit() { return Math.min(1.7, Math.max(1.05, 0.00048 * window.innerWidth + 0.38)); }

  function barChart(id, labels, values) {
    return new Chart($(id), {
      type: 'bar',
      data: { labels: labels, datasets: [{ data: values, backgroundColor: BLUE, borderRadius: 3, barPercentage: 0.55 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return inr(c.parsed.y); } } } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: short }, grid: { color: '#eef1f5' }, border: { display: false } } }
      }
    });
  }

  function donut(id, items) {
    return new Chart($(id), {
      type: 'doughnut',
      data: { labels: items.map(function (i) { return i.name; }), datasets: [{ data: items.map(function (i) { return i.pct; }), backgroundColor: items.map(function (i) { return i.color; }), borderWidth: 2, borderColor: '#fff' }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.label + ': ' + c.parsed + '%'; } } } } }
    });
  }

  function renderCharts() {
    Chart.defaults.font.size = Math.round(10 * unit() * 10) / 10;
    Object.keys(charts).forEach(function (k) { charts[k].destroy(); });
    charts.trend = barChart('trendChart', data.trend.labels, data.trend.values);
    charts.history = barChart('historyChart', data.history.labels, data.history.values);
    charts.line = new Chart($('lineChart'), {
      type: 'line',
      data: {
        labels: data.line.labels,
        datasets: [
          { label: 'Completed earnings', data: data.line.completed, borderColor: BLUE, backgroundColor: BLUE, tension: 0.35, pointRadius: 3 },
          { label: 'Accepted value', data: data.line.revenue, borderColor: GREEN, backgroundColor: GREEN, tension: 0.35, pointRadius: 3 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ₹' + c.parsed.y + 'L'; } } } },
        scales: { x: { grid: { display: false } }, y: { ticks: { callback: function (v) { return '₹' + v + 'L'; } }, grid: { color: '#eef1f5' }, border: { display: false } } }
      }
    });
    charts.category = donut('categoryChart', data.categories);
    charts.status = donut('statusChart', data.status);
  }

  function renderTopServices() {
    var max = Math.max.apply(null, data.topServices.map(function (s) { return s.value; }));
    if (!data.topServices.length) {
      $('topServices').innerHTML = '<div class="text-center text-gray-500 py-6">No completed service earnings for this period.</div>';
      return;
    }
    $('topServices').innerHTML = data.topServices.map(function (s) {
      return '<div class="grid grid-cols-[calc(var(--u)*100)_1fr_calc(var(--u)*54)] gap-2.5 items-center text-s115"><span>' + esc(s.name) + '</span>' +
        '<div class="h-3 bg-slate-100 rounded overflow-hidden"><div class="h-full bg-brand rounded" style="width:' + (s.value / max * 100) + '%"></div></div>' +
        '<em class="not-italic text-right font-medium">' + s.label + '</em></div>';
    }).join('');
  }

  function renderLegends() {
    $('categoryLegend').innerHTML = data.categories.map(function (c) {
      return '<div class="flex items-center justify-between gap-2"><span class="flex items-center gap-2"><i class="w-2 h-2 rounded-full inline-block" style="background:' + c.color + '"></i>' + esc(c.name) + '</span><b>' + c.pct + '%</b></div>';
    }).join('');
    $('statusLegend').innerHTML = data.status.map(function (s) {
      return '<div class="flex items-center gap-2"><i class="w-2 h-2 rounded-full inline-block shrink-0" style="background:' + s.color + '"></i><span>' + esc(s.name) + '<small class="block text-s10 text-gray-500">' + s.amount + ' · ' + s.pct + '%</small></span></div>';
    }).join('');
  }

  function renderStats() {
    $('hospitalName').textContent = data.hospitalName || 'Hospital';
    $('rangeLabel').textContent = data.range.label || 'Selected period';
    $('earningsGross').textContent = inr(data.stats.gross);
    $('earningsGrossSubtitle').textContent =
      (data.stats.completedCount || 0) + ' completed appointment' +
      (data.stats.completedCount === 1 ? '' : 's');
    $('awaitingPayment').textContent = data.paymentTrackingAvailable
      ? inr(data.stats.awaitingPayment)
      : 'Not tracked';
    $('awaitingPaymentSubtitle').textContent = data.paymentTrackingAvailable
      ? 'Based on recorded customer payments'
      : 'Customer payment status is not recorded';
    $('netRecorded').textContent = data.settlementTrackingAvailable ? inr(data.stats.netRecorded) : 'Not tracked';
    $('netRecordedSubtitle').textContent = data.settlementTrackingAvailable ? 'After recorded fees and adjustments' : 'Fees and settlement data are not recorded';
    $('categoryTotal').textContent = inr(data.stats.gross);
    $('statusTotal').textContent = String(data.stats.appointmentCount || 0);
    $('trendSubtitle').textContent = 'Completed service earnings by booking date · ' + (data.range.label || 'Selected period');
  }

  /* ---------- Tabs ---------- */
  var TAB_ON = 'text-brand border-brand font-medium', TAB_OFF = 'text-gray-500 border-transparent';
  function showTab(name) {
    document.querySelectorAll('#earningsPage .etab').forEach(function (t) { swap(t, t.dataset.tab === name, TAB_ON, TAB_OFF); });
    document.querySelectorAll('#earningsPage .pane').forEach(function (p) { p.classList.toggle('hidden', p.id !== 'pane-' + name); });
    if (name === 'overview' && window.Chart) renderCharts();
  }
  document.querySelectorAll('#earningsPage .etab').forEach(function (tab) {
    tab.addEventListener('click', function () { showTab(tab.dataset.tab); });
  });
  document.addEventListener('click', function (e) {
    var go = e.target.closest('[data-goto]');
    if (go) showTab(go.dataset.goto);
  });

  /* ---------- Transaction rows ---------- */
  function actionBtn(id) { return '<button type="button" class="e-link" data-tx="' + esc(id) + '">View details</button>'; }

  function renderRecent() {
    var rows = data.transactions.slice().sort(function (a, b) { return b.date - a.date; }).slice(0, 4);
    $('txBody').innerHTML = rows.map(function (t) {
      return '<tr><td class="e-td">' + fmtDate(t.date) + '</td><td class="e-td">' + esc(t.desc) + '</td><td class="e-td">' + esc(t.id) + '</td>' +
        '<td class="' + amtCls(t.amount) + '">' + signed(t.amount) + '</td><td class="e-td">' + pill(t.status) + '</td><td class="e-td">' + actionBtn(t.id) + '</td></tr>';
    }).join('');
  }

  /* ---------- Transactions tab: search, filters, sort ---------- */
  var filters = { q: '', range: 'all', status: 'all', service: 'all', sort: 'newest' };
  var resetters = [];

  function filteredTx() {
    var ref = Date.now();
    var days = filters.range === 'all' ? null : Number(filters.range);
    return data.transactions.filter(function (t) {
      if (filters.status !== 'all' && t.status !== filters.status) return false;
      if (filters.service !== 'all' && t.service !== filters.service) return false;
      if (days && t.date.getTime() < ref - days * 864e5) return false;
      if (filters.q && [t.id, t.desc, t.service, t.booking, t.patient].join(' ').toLowerCase().indexOf(filters.q) < 0) return false;
      return true;
    }).sort(function (a, b) { return filters.sort === 'newest' ? b.date - a.date : a.date - b.date; });
  }

  function renderTx() {
    var rows = filteredTx();
    $('txFullBody').innerHTML = rows.map(function (t) {
      return '<tr><td class="e-td">' + fmtDate(t.date) + '</td><td class="e-td">' + esc(t.desc) + '</td><td class="e-td">' + esc(t.service) + '</td><td class="e-td">' + esc(t.id) + '</td>' +
        '<td class="' + amtCls(t.amount) + '">' + signed(t.amount) + '</td><td class="e-td">' + pill(t.status) + '</td><td class="e-td">' + actionBtn(t.id) + '</td></tr>';
    }).join('');
    $('txEmpty').classList.toggle('hidden', rows.length > 0);
    $('txCount').textContent = rows.length ? 'Showing ' + rows.length + ' of ' + data.transactions.length + ' transactions' : '';
  }

  function closeDropdowns() { document.querySelectorAll('[data-dd] .dd-menu').forEach(function (m) { m.classList.add('hidden'); }); }
  document.addEventListener('click', closeDropdowns);

  var ITEM = 'block w-full text-left bg-transparent border-0 px-2.5 py-2 rounded-md text-s115 cursor-pointer hover:bg-slate-100';
  function makeDropdown(id, key, defLabel, options) {
    var el = $(id);
    el.innerHTML = '<button type="button" class="dd-btn e-btn !py-1.5 !px-2.5 text-s11"><span>' + defLabel + '</span>' +
      '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="m6 9 6 6 6-6"/></svg></button>' +
      '<div class="dd-menu hidden absolute left-0 top-full mt-1.5 min-w-[calc(var(--u)*170)] bg-white border border-gray-200 rounded-xl shadow-lg p-1.5 z-30">' +
      options.map(function (o, i) { return '<button type="button" data-i="' + i + '" class="' + ITEM + '">' + esc(o.l) + '</button>'; }).join('') + '</div>';
    var label = el.querySelector('.dd-btn span'), menu = el.querySelector('.dd-menu');

    function select(i) {
      filters[key] = options[i].v;
      label.textContent = (i === 0 && key !== 'sort') ? defLabel : options[i].l;
      menu.querySelectorAll('button').forEach(function (b, n) { swap(b, n === i, 'text-brand font-semibold', 'text-gray-900'); });
    }
    el.querySelector('.dd-btn').addEventListener('click', function (e) {
      e.stopPropagation();
      var wasHidden = menu.classList.contains('hidden');
      closeDropdowns();
      menu.classList.toggle('hidden', !wasHidden);
    });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      select(Number(b.dataset.i));
      closeDropdowns();
      renderTx();
    });
    var selectedIndex = options.map(function (option) { return option.v; }).indexOf(filters[key]);
    select(selectedIndex >= 0 ? selectedIndex : 0);
    resetters.push(function () { select(0); });
  }

  function buildFilters() {
    resetters = [];
    var services = data.transactions.map(function (t) { return t.service; }).filter(function (s, i, a) { return a.indexOf(s) === i; });
    makeDropdown('ddRange', 'range', 'Date Range', [{ v: 'all', l: 'Selected period' }, { v: '7', l: 'Last 7 days' }, { v: '30', l: 'Last 30 days' }, { v: '90', l: 'Last 90 days' }]);
    var statuses = data.transactions.map(function (t) { return t.status; }).filter(function (s, i, a) { return a.indexOf(s) === i; });
    makeDropdown('ddStatus', 'status', 'All Status', [{ v: 'all', l: 'All Status' }].concat(
      statuses.map(function (s) { return { v: s, l: s }; })));
    makeDropdown('ddService', 'service', 'All Services', [{ v: 'all', l: 'All Services' }].concat(services.map(function (s) { return { v: s, l: s }; })));
    makeDropdown('ddSort', 'sort', 'Newest First', [{ v: 'newest', l: 'Newest First' }, { v: 'oldest', l: 'Oldest First' }]);
  }

  $('txSearch').addEventListener('input', function (e) { filters.q = e.target.value.trim().toLowerCase(); renderTx(); });
  $('txFilterBtn').addEventListener('click', function () {
    var panel = $('txFilters');
    var open = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !open);
    panel.classList.toggle('flex', open);
    swap(this, open, 'border-brand text-brand bg-blue-50', 'border-gray-200 text-gray-900 bg-white');
    this.setAttribute('aria-expanded', open);
  });
  $('txReset').addEventListener('click', function () {
    resetters.forEach(function (r) { r(); });
    filters.q = '';
    $('txSearch').value = '';
    renderTx();
  });

  /* ---------- Transaction details modal ---------- */
  var txdModal = $('txdModal');
  var currentTx = null;
  var DOT = { done: 'bg-brand', active: 'bg-brand', todo: 'bg-slate-300', bad: 'bg-red-600' };

  function steps(t) {
    var sub = fmtDate(t.date) + ' · ' + fmtTime(t.date);
    return [
      ['done', 'Appointment recorded', sub],
      ['done', t.status === 'Accepted' ? 'Booking accepted' : 'Service completed', 'Booking status: ' + t.status]
    ];
  }

  function row(label, value, cls) {
    return '<div class="flex justify-between gap-3 py-1.5 text-s11 text-gray-500"><span>' + label + '</span><b class="font-medium text-right ' + (cls || 'text-gray-900') + '">' + value + '</b></div>';
  }

  function openDetails(id) {
    currentTx = data.transactions.filter(function (t) { return t.id === id; })[0];
    if (!currentTx) return;
    var t = currentTx;
    $('txdBody').innerHTML =
      '<div class="flex items-center gap-2 font-semibold text-s13 mb-3">' + esc(t.id) + ' ' + pill(t.status) + '</div>' +
      row('Date and time', fmtDate(t.date) + ' · ' + fmtTime(t.date)) +
      row('Transaction type', esc(t.type)) +
      row('Service name', esc(t.service)) +
      row('Service booking value', inr(t.amount), 'text-emerald-600') +
      row('Customer payment / settlement', 'Not tracked') +
      row('Booking ID', esc(t.booking)) +
      '<div class="font-semibold text-xs mt-3.5 mb-2.5">Activity</div>' +
      steps(t).map(function (s) {
        return '<div class="relative ml-1 pl-4 pb-3.5 border-l border-slate-200 last:border-transparent last:pb-0">' +
          '<i class="absolute -left-[calc(var(--u)*4.5)] top-1 w-2 h-2 rounded-full ' + DOT[s[0]] + '"></i>' +
          '<b class="block text-s115 font-semibold">' + s[1] + '</b><small class="text-s105 text-gray-500">' + esc(s[2]) + '</small></div>';
      }).join('');
    openEl(txdModal);
  }
  function closeDetails() { closeEl(txdModal); }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tx]');
    if (b) openDetails(b.dataset.tx);
  });
  $('txdX').addEventListener('click', closeDetails);
  $('txdCancel').addEventListener('click', closeDetails);
  txdModal.addEventListener('click', function (e) { if (e.target === txdModal) closeDetails(); });

  $('txdDownload').addEventListener('click', function () {
    if (!currentTx) return;
    var t = currentTx;
    var csv = [
      ['Transaction ID', 'Date', 'Type', 'Service', 'Amount', 'Status', 'Booking ID'],
      [t.id, fmtDate(t.date) + ' ' + fmtTime(t.date), t.type, t.service, t.amount, t.status, t.booking]
    ].map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = t.id + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  });

  /* ---------- Payment methods ---------- */
  var pmModal = $('pmModal'), pmForm = $('pmForm');
  var pmEditing = null, pmType = 'Savings';

  function showMessage(text, isError) {
    var message = $('earningsMessage');
    message.textContent = text;
    message.className = 'rounded-lg border px-3 py-2 text-base font-semibold mb-3.5 ' +
      (isError ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700');
    message.classList.remove('hidden');
  }
  function clearMessage() {
    $('earningsMessage').classList.add('hidden');
  }

  function responseJson(response) {
    if ((response.headers.get('Content-Type') || '').indexOf('application/json') === -1) {
      throw new Error('The server returned an unexpected response. Please sign in again and retry.');
    }
    return response.json().then(function (body) {
      if (!response.ok) throw new Error(body.error || 'The request could not be completed.');
      return body;
    });
  }

  function requestJson(url, options) {
    if (!url) return Promise.reject(new Error('This page is missing a required service URL.'));
    return fetch(url, options).then(responseJson);
  }

  function getCookie(name) {
    var m = document.cookie.match('(?:^|; )' + name + '=([^;]*)');
    return m ? decodeURIComponent(m[1]) : '';
  }
  function sendMethod(payload) {
    var url = page.dataset.methodsUrl;
    var token = getCookie('csrftoken') || pmForm.querySelector('[name=csrfmiddlewaretoken]').value;
    return requestJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
      body: JSON.stringify(payload)
    });
  }

  function renderMethods() {
    var list = $('pmList');
    if (!data.methods.length) { list.innerHTML = '<div class="text-center text-gray-500 py-9 text-xs">No payout methods added yet.</div>'; return; }
    list.innerHTML = data.methods.map(function (m) {
      var last = m.last4;
      var ok = m.status === 'Verified';
      return '<div class="flex flex-wrap items-center gap-3.5 border border-gray-200 rounded-xl px-4 py-3.5 mb-2.5">' +
        '<div class="w-[calc(var(--u)*34)] h-[calc(var(--u)*34)] rounded-full bg-emerald-50 text-emerald-600 grid place-items-center shrink-0"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10 12 4l9 6M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18"/></svg></div>' +
        '<div class="flex-1 min-w-[calc(var(--u)*220)]">' +
          '<div class="flex items-center gap-2 text-s13 mb-1"><b>' + esc(m.bank) + ' — •••• ' + esc(last) + '</b>' +
          '<span class="px-2 py-0.5 rounded-md text-s10 font-medium ' + (ok ? 'bg-emerald-50 text-emerald-600' : PILL['Pending verification']) + '">' + esc(m.status) + '</span></div>' +
          '<div class="text-s11 text-gray-500">Account holder: ' + esc(m.holder) + '</div>' +
          '<div class="text-s11 text-gray-500">IFSC ' + esc(m.ifsc) + ' · ' + esc(m.type) + '</div>' +
          (m.isDefault ? '<span class="inline-block mt-1.5 bg-blue-50 text-brand rounded-md px-2 py-0.5 text-s10 font-medium">Default payout method</span>' : '') +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
        (m.isDefault ? '' : '<button type="button" class="e-btn" data-pm-default="' + m.id + '">Set default</button>') +
        '<button type="button" class="e-btn" data-pm-edit="' + m.id + '">Edit Details</button>' +
        '<button type="button" class="e-btn !text-red-600 !border-red-200 hover:!bg-red-50" data-pm-rm="' + m.id + '">Remove</button></div></div>';
    }).join('');
  }

  function setPmType(v) {
    pmType = v;
    $('pmTypeLabel').textContent = v;
    $('pmTypeMenu').querySelectorAll('button').forEach(function (b) { swap(b, b.dataset.v === v, 'text-brand font-semibold', 'text-gray-900'); });
  }
  function clearPmErrors() {
    pmForm.querySelectorAll('[data-f]').forEach(function (f) {
      f.querySelector('input').classList.remove('!border-red-500');
      f.querySelector('.pm-err').textContent = '';
    });
  }
  function pmError(key, msg) {
    var f = pmForm.querySelector('[data-f="' + key + '"]');
    f.querySelector('input').classList.add('!border-red-500');
    f.querySelector('.pm-err').textContent = msg;
  }

  function openPm(id) {
    pmEditing = id ? data.methods.filter(function (m) { return m.id === id; })[0] : null;
    clearPmErrors();
    $('pmTitle').textContent = pmEditing ? 'Edit payout method' : 'Add payout method';
    $('pmHolder').value = pmEditing ? pmEditing.holder : '';
    $('pmBank').value = pmEditing ? pmEditing.bank : '';
    $('pmNumber').value = '';
    $('pmConfirm').value = '';
    $('pmNumber').placeholder = pmEditing ? 'Leave blank to keep current number' : '9–18 digits';
    $('pmConfirm').placeholder = pmEditing ? 'Only needed when changing the number' : '';
    $('pmIfsc').value = pmEditing ? pmEditing.ifsc : '';
    setPmType(pmEditing ? pmEditing.type : 'Savings');
    openEl(pmModal);
    $('pmHolder').focus();
  }
  function closePm() {
    $('pmNumber').value = '';
    $('pmConfirm').value = '';
    closeEl(pmModal);
    $('pmTypeMenu').classList.add('hidden');
  }

  $('pmAdd').addEventListener('click', function () { openPm(null); });
  $('pmX').addEventListener('click', closePm);
  $('pmCancel').addEventListener('click', closePm);
  pmModal.addEventListener('click', function (e) {
    if (e.target === pmModal) closePm();
    else if (!e.target.closest('#pmType')) $('pmTypeMenu').classList.add('hidden');
  });
  $('pmTypeBtn').addEventListener('click', function () { $('pmTypeMenu').classList.toggle('hidden'); });
  $('pmTypeMenu').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    setPmType(b.dataset.v);
    $('pmTypeMenu').classList.add('hidden');
  });

  document.addEventListener('click', function (e) {
    var ed = e.target.closest('[data-pm-edit]');
    if (ed) openPm(Number(ed.dataset.pmEdit));
    var def = e.target.closest('[data-pm-default]');
    if (def) {
      def.disabled = true;
      sendMethod({ action: 'set_default', id: Number(def.dataset.pmDefault) })
        .then(function (result) {
          data.methods = result.methods;
          renderMethods();
          showMessage('Default payout method updated.', false);
        })
        .catch(function (error) {
          def.disabled = false;
          showMessage(error.message, true);
        });
    }
    var rm = e.target.closest('[data-pm-rm]');
    if (rm) {
      var id = Number(rm.dataset.pmRm);
      var m = data.methods.filter(function (x) { return x.id === id; })[0];
      if (!m || !window.confirm('Remove ' + m.bank + ' ending in ' + m.last4 + ' as a payout method?')) return;
      rm.disabled = true;
      sendMethod({ action: 'remove', id: id })
        .then(function (result) {
          data.methods = result.methods;
          renderMethods();
          showMessage('Payout method removed.', false);
        })
        .catch(function (error) {
          rm.disabled = false;
          showMessage(error.message, true);
        });
    }
  });

  pmForm.addEventListener('submit', function (e) {
    e.preventDefault();
    clearPmErrors();
    var v = {
      holder: $('pmHolder').value.trim(), bank: $('pmBank').value.trim(),
      number: $('pmNumber').value.trim(), confirm: $('pmConfirm').value.trim(),
      ifsc: $('pmIfsc').value.trim().toUpperCase()
    };
    var ok = true;
    if (!v.holder) { pmError('holder', 'Enter the account holder name.'); ok = false; }
    if (v.holder.length > 180) { pmError('holder', 'Use 180 characters or fewer.'); ok = false; }
    if (!v.bank) { pmError('bank', 'Enter the bank name.'); ok = false; }
    if (v.bank.length > 120) { pmError('bank', 'Use 120 characters or fewer.'); ok = false; }
    if ((!pmEditing || v.number) && !/^\d{9,18}$/.test(v.number)) { pmError('number', 'Enter a valid account number (9–18 digits).'); ok = false; }
    else if (v.number && v.confirm !== v.number) { pmError('confirm', 'Account numbers do not match.'); ok = false; }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.ifsc)) { pmError('ifsc', 'Enter a valid IFSC code, for example HDFC0001234.'); ok = false; }
    if (!ok) return;

    var saveButton = pmForm.querySelector('[type=submit]');
    var last4 = v.number ? v.number.slice(-4) : pmEditing.last4;
    var method = {
      holder: v.holder, bank: v.bank, last4: last4, ifsc: v.ifsc, type: pmType
    };
    if (pmEditing) method.id = pmEditing.id;
    saveButton.disabled = true;
    sendMethod({ action: pmEditing ? 'update' : 'add', method: method })
      .then(function (result) {
        data.methods = result.methods;
        pmForm.reset();
        closePm();
        renderMethods();
        showMessage(pmEditing ? 'Payout method updated. Verification is pending.' : 'Payout method saved. Verification is pending.', false);
      })
      .catch(function (error) {
        showMessage(error.message, true);
      })
      .then(function () { saveButton.disabled = false; });
  });

  /* ---------- Refresh ---------- */
  var currentRange = { range: page.dataset.initialRange || 'month' };
  var earningsRequestVersion = 0;

  function renderAll() {
    renderStats();
    renderTopServices();
    renderLegends();
    renderRecent();
    renderMethods();
    buildFilters();
    renderTx();
    if (window.Chart) renderCharts();
  }

  function loadEarnings(params) {
    var requestVersion = ++earningsRequestVersion;
    var query = new URLSearchParams(params);
    var url = page.dataset.dataUrl;
    return requestJson(url ? url + '?' + query.toString() : '', {
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    }).then(function (result) {
      if (requestVersion !== earningsRequestVersion) return;
      Object.assign(data, result);
      data.transactions = (data.transactions || []).map(function (item) {
        item.date = new Date(item.ts);
        return item;
      });
      renderAll();
      clearMessage();
    });
  }

  var lastActiveRefresh = Date.now();
  function refreshEarningsOnReturn() {
    if (document.visibilityState === 'hidden' || Date.now() - lastActiveRefresh < 1500) return;
    lastActiveRefresh = Date.now();
    loadEarnings(currentRange).catch(function (error) { showMessage(error.message, true); });
  }
  document.addEventListener('visibilitychange', refreshEarningsOnReturn);
  window.addEventListener('focus', refreshEarningsOnReturn);

  function loadMethods() {
    return requestJson(page.dataset.methodsUrl, {
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    }).then(function (result) {
      data.methods = result.methods || [];
      renderMethods();
    });
  }

  function setEarningsRange(params) {
    currentRange = params;
    $('rangeMenu').classList.add('hidden');
    $('rangeBtn').setAttribute('aria-expanded', 'false');
    $('refreshBtn').disabled = true;
    loadEarnings(currentRange)
      .catch(function (error) { showMessage(error.message, true); })
      .then(function () { $('refreshBtn').disabled = false; });
  }

  $('rangeBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    var menu = $('rangeMenu');
    menu.classList.toggle('hidden');
    this.setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
  });
  $('rangeMenu').addEventListener('click', function (e) {
    var choice = e.target.closest('[data-main-range]');
    if (choice) setEarningsRange({ range: choice.dataset.mainRange });
  });
  $('applyMainRange').addEventListener('click', function () {
    var start = $('mainFrom').value, end = $('mainTo').value;
    if (!start || !end || start > end) {
      showMessage('Choose a valid start and end date for the custom range.', true);
      return;
    }
    setEarningsRange({ start: start, end: end });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#rangeBtn') && !e.target.closest('#rangeMenu')) {
      $('rangeMenu').classList.add('hidden');
      $('rangeBtn').setAttribute('aria-expanded', 'false');
    }
  });
  $('refreshBtn').addEventListener('click', function () {
    var button = this;
    button.disabled = true;
    Promise.all([loadEarnings(currentRange), loadMethods()])
      .then(function () { showMessage('Earnings refreshed.', false); })
      .catch(function (error) { showMessage(error.message, true); })
      .then(function () { button.disabled = false; });
  });

  /* ---------- Export modal ---------- */
  var exportModal = $('exportModal');
  var state = { type: 'earnings', range: '30', format: 'pdf' };
  var GROUP_STYLE = {
    type: ['border-brand bg-blue-50 ring-1 ring-brand', 'border-gray-200 bg-white'],
    range: ['bg-brand border-brand text-white', 'bg-white border-gray-200 text-gray-700'],
    format: ['bg-brand border-brand text-white', 'bg-white border-gray-200 text-gray-700']
  };

  $('openExport').addEventListener('click', function () { openEl(exportModal); });
  $('closeExport').addEventListener('click', function () { closeEl(exportModal); });
  $('cancelExport').addEventListener('click', function () { closeEl(exportModal); });
  exportModal.addEventListener('click', function (e) { if (e.target === exportModal) closeEl(exportModal); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeEl(exportModal); closeDetails(); closePm(); closeDropdowns(); }
  });

  exportModal.querySelectorAll('[data-group]').forEach(function (group) {
    var key = group.dataset.group;
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      group.querySelectorAll('button').forEach(function (b) { swap(b, b === btn, GROUP_STYLE[key][0], GROUP_STYLE[key][1]); });
      state[key] = btn.dataset.value;
      if (key === 'range') {
        var custom = btn.dataset.value === 'custom';
        $('customRange').classList.toggle('hidden', !custom);
        $('customRange').classList.toggle('flex', custom);
      }
    });
  });

  $('submitExport').addEventListener('click', function () {
    var params = new URLSearchParams({ type: state.type, range: state.range, format: state.format });
    if (state.range === 'custom') {
      var from = $('expFrom').value, to = $('expTo').value;
      if (!from || !to || from > to) {
        showMessage('Choose a valid start and end date for the export.', true);
        return;
      }
      params.set('from', from);
      params.set('to', to);
    }
    exportModal.querySelectorAll('input[name="include"]:checked').forEach(function (c) { params.append('include', c.value); });
    if (state.type === 'earnings' && !params.has('include')) {
      showMessage('Select at least one report detail to export.', true);
      return;
    }
    var base = page.dataset.exportUrl;
    if (!base) { showMessage('This page is missing the export service URL.', true); return; }
    var button = $('submitExport');
    button.disabled = true;
    fetch(base + '?' + params.toString(), { headers: { 'X-Requested-With': 'XMLHttpRequest' } })
      .then(function (response) {
        if (!response.ok || (response.headers.get('Content-Type') || '').indexOf('application/json') !== -1) {
          return response.json().catch(function () { return {}; }).then(function (body) {
            throw new Error(body.error || 'The report could not be exported.');
          });
        }
        return response.blob().then(function (blob) {
          var disposition = response.headers.get('Content-Disposition') || '';
          var filename = (disposition.match(/filename="([^"]+)"/i) || [])[1] || 'hospital-earnings.' + state.format;
          var objectUrl = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = objectUrl;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
          closeEl(exportModal);
          showMessage('Statement downloaded.', false);
        });
      })
      .catch(function (error) { showMessage(error.message, true); })
      .then(function () { button.disabled = false; });
  });

  /* ---------- Re-draw charts when the window size changes ---------- */
  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (window.Chart) renderCharts(); }, 200);
  });

  /* ---------- Init ---------- */
  function init() {
    renderAll();
    Promise.all([loadEarnings(currentRange), loadMethods()])
      .catch(function (error) { showMessage(error.message, true); });
  }
  init();
})();