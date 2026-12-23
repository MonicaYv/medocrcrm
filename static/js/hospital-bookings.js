(function () {
  var page = document.getElementById('bookingsPage');
  if (!page) return;

  var $ = function (id) { return document.getElementById(id); };
  var api = page.getAttribute('data-api');
  var data = [];
  var beds = [];
  var departments = [];
  var state = { tab: 'all', q: '', svc: '', visit: '', dept: '', status: '' };
  var selectedDate = '';
  var cur = null;
  var COLORS = ['#2563eb', '#d97706', '#7c3aed', '#0d9488', '#dc2626', '#16a34a', '#0891b2', '#1d4ed8'];
  var TABS = [
    ['all', 'All Today'],
    ['upcoming', 'Upcoming'],
    ['missed', 'Missed'],
    ['progress', 'In Progress'],
    ['completed', 'Completed'],
    ['cancelled', 'Cancelled']
  ];
  var requestedTab = new URLSearchParams(window.location.search).get('tab');
  if (TABS.some(function (tab) { return tab[0] === requestedTab; })) {
    state.tab = requestedTab;
  }
  var ICON = {
    eye: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4l13 8-13 8z"/></svg>',
    redo: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12a8 8 0 11-3-6.2"/><path d="M20 4v5h-5"/></svg>',
    ok: '<svg class="text-shazam-blue shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
    bad: '<svg class="text-red-500 shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }
  function initials(name) {
    return String(name || 'Patient').split(/\s+/).filter(Boolean).map(function (part) {
      return part[0];
    }).join('').slice(0, 2).toUpperCase();
  }
  function color(name) {
    var value = String(name || '');
    var hash = 0;
    for (var i = 0; i < value.length; i++) hash += value.charCodeAt(i);
    return COLORS[hash % COLORS.length];
  }
  function avatar(name, size) {
    return '<span class="rounded-full text-white font-semibold flex items-center justify-center shrink-0" style="flex:0 0 auto;width:' +
      size + 'px;height:' + size + 'px;font-size:' + (size > 34 ? 18 : 13) + 'px;background:' + color(name) + '">' +
      esc(initials(name)) + '</span>';
  }
  function badge(status) {
    var styles = {
      'Completed': 'border border-kyc-green text-kyc-green bg-white',
      'In progress': 'bg-purple-100 text-purple-600',
      'Cancelled': 'border border-slate-400 text-slate-600 bg-white',
      'Awaiting confirmation': 'border border-yellow-400 text-yellow-600 bg-yellow-50',
      'Reschedule': 'bg-blue-100 text-facebook-blue',
      'Checked in': 'border border-facebook-blue text-facebook-blue bg-white',
      'Confirmed': 'bg-green-100 text-green-700',
      'Upcoming': 'bg-yellow-100 text-yellow-700',
      'Missed': 'border border-red-400 text-red-500 bg-white'
    };
    return '<span class="inline-block text-[12px] px-3 py-0.5 rounded-full whitespace-nowrap ' +
      (styles[status] || 'border border-slate-300 text-slate-600 bg-white') + '">' +
      esc(status === 'Awaiting confirmation' ? 'Awaiting Conf' : status) + '</span>';
  }
  function toast(message) {
    var node = $('bkToast');
    node.textContent = message;
    node.classList.remove('hidden');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { node.classList.add('hidden'); }, 2800);
  }
  function openModal(id) {
    var modal = $(id);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
  function closeModal(id) {
    var modal = $(id);
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  function formatDate(dateString, options) {
    if (!dateString) return '';
    var date = new Date(dateString + 'T12:00:00');
    return isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, options || {
      weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
    });
  }
  function formatDateTime(booking) {
    return [booking.date_label, booking.time].filter(Boolean).join(' · ');
  }
  function findBooking(id) {
    return data.filter(function (booking) { return String(booking.id) === String(id); })[0];
  }
  function inTab(booking, tab) {
    if (tab === 'all') return true;
    if (tab === 'upcoming') {
      return ['Upcoming', 'Confirmed', 'Reschedule', 'Awaiting confirmation'].indexOf(booking.status) >= 0;
    }
    if (tab === 'progress') return booking.status === 'In progress' || booking.status === 'Checked in';
    return booking.status.toLowerCase() === tab;
  }
  function selectedDayBookings(tab) {
    if (tab === "upcoming" || tab === "cancelled") {
      return data.filter(function (booking) { return inTab(booking, tab); });
    }
    return data.filter(function (booking) { return booking.date === selectedDate; });
  }
  function filtered() {
    var query = state.q.toLowerCase();
    return selectedDayBookings(state.tab).filter(function (booking) {
      if (!inTab(booking, state.tab)) return false;
      if (state.svc && booking.svc !== state.svc) return false;
      if (state.visit && booking.visit !== state.visit) return false;
      if (state.dept && booking.dept !== state.dept) return false;
      if (state.status && booking.status.toLowerCase() !== state.status.toLowerCase()) return false;
      var searchable = [
        booking.name, booking.bid, booking.svc, booking.dept, booking.visit, booking.status
      ].join(' ').toLowerCase();
      return !query || searchable.indexOf(query) >= 0;
    });
  }
  function fillSelect(id, label, values) {
    var select = $(id);
    var previous = select.value;
    select.innerHTML = '<option value="">' + esc(label) + '</option>' + values.map(function (value) {
      return '<option value="' + esc(value) + '">' + esc(value) + '</option>';
    }).join('');
    if (values.indexOf(previous) >= 0) select.value = previous;
  }
  function renderDate() {
    var today = $('bookingsPage').dataset.today || selectedDate;
    var isToday = selectedDate === today;
    $('bkDateLabel').textContent = isToday ? 'Today' : 'Selected date';
    $('bkDateValue').textContent = '· ' + formatDate(selectedDate);
    $('bkTodayLabel').textContent = formatDate(selectedDate);
    $('bkDateInput').value = selectedDate;
  }
function setText(id, value) {
  var node = $(id);
  if (node) node.textContent = value;
}

function renderStats() {
  var day = selectedDayBookings();
  var today = $('bookingsPage').dataset.today;
  setText('bkStatTotal', day.length);
  setText(
    'bkStatTotalLabel',
    selectedDate === today ? "Today's Bookings" : 'Bookings on ' + formatDate(selectedDate)
  );
  setText('bkStatAwait', day.filter(function (b) { return b.status === 'Awaiting confirmation'; }).length);
  setText('bkStatChecked', day.filter(function (b) { return b.status === 'Checked in'; }).length);
  setText('bkStatProg', day.filter(function (b) { return b.status === 'In progress'; }).length);
}
  function renderTabs() {
    var day = selectedDayBookings();
    $('bkTabs').innerHTML = TABS.map(function (tab) {
      var count = (tab[0] === "upcoming" || tab[0] === "cancelled") ? selectedDayBookings(tab[0]).length : day.filter(function (booking) { return inTab(booking, tab[0]); }).length;
      var active = state.tab === tab[0];
      return '<button type="button" data-tab="' + tab[0] + '" class="bk-tab flex items-center gap-1.5 text-[15px] py-3 px-1 border-b-2 whitespace-nowrap ' +
        (active ? 'text-shazam-blue border-shazam-blue font-medium' : 'text-slate-600 border-transparent') +
        '">' + tab[1] + ' <span class="text-[12px] px-1.5 py-0.5 rounded-full bg-blue-100 text-shazam-blue">' +
        count + '</span></button>';
    }).join('');
  }
  function renderRows() {
    var isReasonList = state.tab === 'cancelled' || state.tab === 'missed';
    var headers = ['Time', 'Booking ID', 'Patient', 'Service / Department', 'Visit Type', 'Status', isReasonList ? 'Reason' : 'Payment', 'Actions'];
    $('bkHead').innerHTML = headers.map(function (header) {
      return '<th class="px-3 py-4 font-medium">' + esc(header) + '</th>';
    }).join('');
    var rows = filtered();
    $('bkEmpty').classList.toggle('hidden', rows.length > 0);
    $('bkRows').innerHTML = rows.map(function (booking) {
      var canStart = ['Upcoming', 'Confirmed', 'Reschedule', 'Checked in', 'In progress'].indexOf(booking.status) >= 0;
      var canReschedule = ['Upcoming', 'Confirmed', 'Reschedule'].indexOf(booking.status) >= 0;
      var startTitle = booking.status === 'In progress' ? 'Complete service' :
        (booking.status === 'Checked in' ? 'Start service' : 'Check in patient');
      return '<tr class="border-b border-slate-100 hover:bg-slate-50/60" data-booking="' + booking.id + '">' +
        '<td class="px-3 py-4 font-bold text-dark-inky-blue whitespace-nowrap">' + esc(booking.time) + '</td>' +
        '<td class="px-3"><button type="button" data-act="view" class="text-facebook-blue font-medium">' + esc(booking.bid) + '</button></td>' +
        '<td class="px-3"><div class="flex items-center gap-3 w-[210px] mx-auto text-left">' + avatar(booking.name, 36) +
        '<div><p class="font-semibold text-dark-inky-blue leading-tight">' + esc(booking.name) + '</p><p class="text-[13px] text-grayish-blue-slate">' +
        esc([booking.sex, booking.age ? booking.age + ' years' : ''].filter(Boolean).join(' · ')) + '</p></div></div></td>' +
        '<td class="px-3"><p class="font-semibold text-dark-inky-blue leading-tight">' + esc(booking.svc) +
        '</p><p class="text-[13px] text-grayish-blue-slate">' + esc(booking.dept) + '</p></td>' +
        '<td class="px-3 text-slate-700">' + esc(booking.visit || '—') + '</td>' +
        '<td class="px-3">' + badge(booking.status) + '</td>' +
        '<td class="px-3">' + (isReasonList ? esc(booking.reason || '—') : esc(booking.pay || 'Not specified')) + '</td>' +
        '<td class="px-3"><div class="flex items-center justify-center gap-2">' +
        '<button type="button" data-act="view" title="View" class="text-facebook-blue">' + ICON.eye + '</button>' +
        (canStart ? '<button type="button" data-act="start" title="' + startTitle + '" class="text-kyc-green">' + ICON.play + '</button>' : '') +
        (canReschedule ? '<button type="button" data-act="reschedule" title="Reschedule" class="text-yellow-500">' + ICON.redo + '</button>' : '') +
        '</div></td></tr>';
    }).join('');
  }
  function render() {
    renderDate();
    renderStats();
    renderTabs();
    renderRows();
  }
  function activityMarkup(booking) {
    var events = booking.activities || [];
    if (!events.length) {
      events = [{
        title: 'Booking confirmed',
        detail: formatDateTime(booking),
        created_at: booking.created_at || booking.scheduled_at
      }];
      if (booking.status === 'Checked in' || booking.status === 'In progress' || booking.status === 'Completed') {
        events.push({ title: 'Patient checked in', detail: booking.arrival || '' });
      }
      if (booking.status === 'In progress' || booking.status === 'Completed') {
        events.push({ title: 'Service started', detail: booking.department || '' });
      }
    }
    return events.slice().reverse().map(function (event, index) {
      var dateText = event.created_at ? new Date(event.created_at).toLocaleString() : '';
      var bad = booking.status === 'Missed' || booking.status === 'Cancelled';
      return '<li class="relative flex gap-2.5 ' + (index < events.length - 1 ? 'pb-4' : '') + '">' +
        (index < events.length - 1 ? '<span class="absolute left-[7px] top-5 bottom-0 w-px bg-slate-200"></span>' : '') +
        '<span class="bg-white relative z-[1]">' + (bad ? ICON.bad : ICON.ok) + '</span><div>' +
        '<p class="font-bold text-dark-inky-blue">' + esc(event.title) + '</p><p class="text-[13px] text-grayish-blue-slate">' +
        esc([event.detail, dateText].filter(Boolean).join(' · ')) + '</p></div></li>';
    }).join('');
  }
  function detailField(label, value) {
    return '<div><p class="text-[13px] text-grayish-blue-slate">' + esc(label) + '</p><p class="text-[15px] font-bold text-dark-inky-blue mt-0.5">' +
      esc(value || '—') + '</p></div>';
  }
  function openDetail(booking) {
    cur = booking;
    $('dt-id').textContent = booking.bid;
    $('dt-status').innerHTML = badge(booking.status);
    $('dt-avatar').textContent = initials(booking.name);
    $('dt-avatar').style.background = color(booking.name);
    $('dt-name').textContent = booking.name;
    $('dt-meta').textContent = [booking.age ? booking.age + ' years' : '', booking.sex].filter(Boolean).join(' · ');
    $('dtCall').disabled = !booking.phone;
    $('dtCall').classList.toggle('opacity-50', !booking.phone);
    var preferred = [booking.preferred_from, booking.preferred_to].filter(Boolean).join(' – ');
    var details = [
      detailField('Service Type', booking.svc),
      detailField('Category', booking.dept),
      detailField('Preferred Dates', preferred),
      detailField('Schedule Date', formatDateTime(booking)),
      detailField('Beds & Rooms', booking.bed || booking.bed_assignment),
      detailField('Preferred Mode', booking.visit),
      '<div class="col-span-2">' + detailField('Selected Address', booking.address) + '</div>',
      '<div class="col-span-2">' + detailField('Budget', booking.budget ? '₹' + booking.budget : booking.pay) + '</div>'
    ].join('');
    var requirement = booking.requirement
      ? '<div class="rounded-xl border border-slate-200 bg-slate-50 p-4 mt-4"><p class="text-[15px] font-bold text-dark-inky-blue">Your Requirement</p><p class="text-[13px] text-slate-600 mt-1.5 leading-relaxed">' + esc(booking.requirement) + '</p></div>'
      : '';
    var prescription = '<p class="flex items-center gap-2 text-[15px] font-medium text-slate-700 mt-6">Prescription</p>' +
      '<div class="flex items-center gap-3 rounded-xl border border-slate-200 p-3 mt-2">' +
      '<span class="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-bold flex items-center justify-center shrink-0">PDF</span>' +
      '<div class="flex-1"><p class="text-[15px] font-bold text-dark-inky-blue leading-tight">No prescription attached</p>' +
      '<p class="text-[12px] text-grayish-blue-slate mt-0.5">No prescription file is linked to this booking.</p></div></div>';
    $('dt-pane-details').innerHTML = '<div class="grid grid-cols-2 gap-y-4 gap-x-2">' + details + '</div>' + prescription + requirement;
    $('dt-pane-activity').innerHTML = activityMarkup(booking);
    var cls = 'text-[15px] font-semibold py-[10px] rounded-lg border cursor-pointer transition-colors ';
    var close = '<button type="button" data-close="m-detail" class="flex-1 ' + cls + 'border-gray-400 text-gray-500 bg-white hover:bg-gray-100">Close</button>';
    var primary = function (id, label) {
      return '<button id="' + id + '" type="button" class="flex-1 ' + cls + 'border-shazam-blue bg-shazam-blue text-white hover:opacity-90">' + label + '</button>';
    };
    var outline = function (id, label) {
      return '<button id="' + id + '" type="button" class="flex-1 ' + cls + 'border-shazam-blue text-shazam-blue bg-white hover:bg-blue-50">' + label + '</button>';
    };
    var footer = close;
    if (booking.status === 'Completed') footer += primary('dtInvoice', 'Download Invoice');
    else if (booking.status === 'In progress') footer += primary('dtComplete', 'Complete Service');
    else if (booking.status === 'Checked in') footer += primary('dtStart', 'Start Service');
    else if (booking.status === 'Missed') footer += primary('dtReschedule', 'Reschedule');
    else if (['Upcoming', 'Confirmed', 'Reschedule'].indexOf(booking.status) >= 0) {
      footer = outline('dtReschedule', 'Reschedule') + primary('dtCheckin', 'Check-In');
    }
    $('dt-foot').innerHTML = footer;
    setDetailTab('details');
    openModal('m-detail');
  }
  function setDetailTab(tab) {
    document.querySelectorAll('.dt-tab').forEach(function (button) {
      var active = button.dataset.dtab === tab;
      button.className = 'dt-tab text-[15px] py-2.5 border-b-2 ' +
        (active ? 'text-shazam-blue border-shazam-blue font-medium' : 'text-slate-600 border-transparent font-normal hover:text-slate-800');
    });
    document.querySelectorAll('[data-dpane]').forEach(function (pane) { pane.classList.add('hidden'); });
    $('dt-pane-' + tab).classList.remove('hidden');
  }
  function setBookingFormHeader(prefix, booking) {
    $(prefix + '-name').textContent = booking.name;
    $(prefix + '-svc').textContent = booking.svc + ' · ' + booking.time;
    $(prefix + '-ref').textContent = booking.date_label + ' · ' + booking.bid;
  }
  function openCheckin(booking) {
    cur = booking;
    setBookingFormHeader('ci', booking);
    var now = new Date();
    $('ciTime').value = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    var deptOptions = Array.from(new Set(departments.concat(booking.dept || []).filter(Boolean)));
    $('ciDept').innerHTML = deptOptions.map(function (dept) {
      return '<option value="' + esc(dept) + '"' + (dept === booking.dept ? ' selected' : '') + '>' + esc(dept) + '</option>';
    }).join('');
    var options = beds.slice();
    if (booking.bed_assignment && !options.some(function (bed) { return bed.label === booking.bed_assignment; })) {
      options.unshift({ id: '', label: booking.bed_assignment });
    }
    $('ciBed').innerHTML = '<option value="">No bed assignment</option>' + options.map(function (bed) {
      return '<option value="' + esc(bed.id) + '"' +
        (String(bed.id) === String(booking.bed_rate_id) ? ' selected' : '') + '>' + esc(bed.label) + '</option>';
    }).join('');
    $('ciQueue').value = booking.queue || '';
    closeModal('m-detail');
    openModal('m-checkin');
  }
  function openReschedule(booking) {
    cur = booking;
    setBookingFormHeader('rs', booking);
    $('rsDate').value = booking.date || '';
    $('rsSlot').innerHTML = [
      '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
      '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
      '16:00', '16:30', '17:00', '17:30'
    ].map(function (slot) {
      return '<option value="' + slot + '">' + new Date('1970-01-01T' + slot + ':00').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</option>';
    }).join('');
    if (booking.scheduled_at) {
      var scheduled = new Date(booking.scheduled_at);
      $('rsSlot').value = String(scheduled.getHours()).padStart(2, '0') + ':' + String(scheduled.getMinutes()).padStart(2, '0');
    }
    closeModal('m-detail');
    openModal('m-resched');
  }
  function openComplete(booking) {
    cur = booking;
    setBookingFormHeader('cp', booking);
    var now = new Date();
    $('cpTime').value = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    $('cpNote').value = '';
    closeModal('m-detail');
    openModal('m-complete');
  }
  function startAction(booking) {
    cur = booking;
    if (booking.status === 'In progress') return openComplete(booking);
    if (booking.status === 'Checked in') {
      return postAction('start_service', {}).then(function () {
        return toast('Service started for ' + booking.name);
      }).catch(function () {});
    }
    openCheckin(booking);
  }
  function csrfToken() {
    var meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.content : '';
  }
  function postAction(action, values) {
    if (!cur) return Promise.reject(new Error('Select a booking first.'));
    var payload = Object.assign({ action: action, appointment_id: cur.id }, values || {});
    return fetch(api, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken(),
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify(payload)
    }).then(function (response) {
      return response.text().then(function (text) {
        var body;
        try {
          body = JSON.parse(text);
        } catch (error) {
          if (!response.ok) {
            throw new Error('Server error (' + response.status + ') while updating booking.');
          }
          throw new Error('The server returned an invalid response.');
        }
        if (!response.ok || !body.success) throw new Error(body.message || 'The booking could not be updated.');
        return body;
      });
    }).then(function (body) {
      if (body.booking) {
        var index = data.findIndex(function (booking) { return String(booking.id) === String(body.booking.id); });
        if (index >= 0) data[index] = body.booking;
      }
      render();
      return body;
    }).catch(function (error) {
      toast(error.message || 'The booking could not be updated.');
      throw error;
    });
  }
  function csvEscape(value) {
    var text = String(value == null ? '' : value);
    if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function exportCsv() {
    var columns = [
      ['Time', 'time'], ['Booking ID', 'bid'], ['Patient', 'name'], ['Age', 'age'],
      ['Gender', 'sex'], ['Service', 'svc'], ['Department', 'dept'], ['Visit type', 'visit'],
      ['Status', 'status'], ['Payment', 'pay']
    ];
    var lines = [columns.map(function (column) { return csvEscape(column[0]); }).join(',')];
    filtered().forEach(function (booking) {
      lines.push(columns.map(function (column) { return csvEscape(booking[column[1]]); }).join(','));
    });
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var link = document.createElement('a');
    var url = URL.createObjectURL(blob);
    link.href = url;
    link.download = 'hospital-bookings-' + selectedDate + '.csv';
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('CSV exported');
  }
  function exportHtmlPdf(reportHtml, reportStyles, pdfOptions, messages) {
    var pdfScript = document.querySelector('script[src*="html2pdf.bundle.min.js"]');
    if (!window.html2pdf || !pdfScript) {
      toast(messages.unavailable);
      return;
    }
    var frame = document.createElement('iframe');
    frame.title = 'PDF export';
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:1600px;border:0;';
    var messageToken = 'hospital-pdf-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    var completionHandler = function (event) {
      if (event.source !== frame.contentWindow ||
          (event.data !== messageToken + ':done' && event.data !== messageToken + ':error')) return;
      window.removeEventListener('message', completionHandler);
      window.clearTimeout(timeout);
      frame.remove();
      if (event.data === messageToken + ':error') toast(messages.failed);
      else if (messages.success) toast(messages.success);
    };
    var timeout = window.setTimeout(function () {
      window.removeEventListener('message', completionHandler);
      frame.remove();
      toast(messages.timeout);
    }, 30000);
    var frameScript = 'window.onload=function(){' +
      'if(typeof window.html2pdf!=="function"){parent.postMessage(' + JSON.stringify(messageToken + ':error') + ',"*");return;}' +
      'try{window.html2pdf().set(' + JSON.stringify(pdfOptions) + ')' +
        '.from(document.getElementById("hospital-pdf-report")).save().then(function(){' +
          'parent.postMessage(' + JSON.stringify(messageToken + ':done') + ',"*");' +
        '},function(){parent.postMessage(' + JSON.stringify(messageToken + ':error') + ',"*");});' +
      '}catch(error){parent.postMessage(' + JSON.stringify(messageToken + ':error') + ',"*");}' +
    '};';
    window.addEventListener('message', completionHandler);
    document.body.appendChild(frame);
    frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style>' +
      'body{margin:0;background:#fff;color:#0f172a;font-family:Arial,sans-serif}' + reportStyles +
      '</style><script src="' + esc(pdfScript.src) + '"></script></head><body>' +
      reportHtml + '<script>' + frameScript + '</script></body></html>';
  }
  function exportPdf() {
    var rows = filtered();
    var html = '<div id="hospital-pdf-report"><h1>Hospital bookings</h1><p>' + esc(formatDate(selectedDate)) + '</p><table><thead><tr>' +
      ['Time', 'Booking ID', 'Patient', 'Service', 'Department', 'Status', 'Payment'].map(function (label) {
        return '<th>' + esc(label) + '</th>';
      }).join('') + '</tr></thead><tbody>' + rows.map(function (booking) {
        return '<tr>' + [booking.time, booking.bid, booking.name, booking.svc, booking.dept, booking.status, booking.pay]
          .map(function (value) { return '<td>' + esc(value) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
    if (!window.html2pdf) {
      toast('PDF library is unavailable. Use Print View and save as PDF.');
      printBookings();
      return;
    }
    exportHtmlPdf(html,
      '#hospital-pdf-report{box-sizing:border-box;width:1000px;padding:24px;background:#fff;color:#0f172a;font:12px/1.4 Arial,sans-serif}' +
      '#hospital-pdf-report h1{margin:0 0 6px;font-size:20px;line-height:1.3}' +
      '#hospital-pdf-report p{margin:0;color:#475569}' +
      '#hospital-pdf-report table{width:100%;table-layout:fixed;border-collapse:collapse;margin-top:16px}' +
      '#hospital-pdf-report th,#hospital-pdf-report td{border:1px solid #cbd5e1;padding:6px;text-align:left;vertical-align:top;white-space:normal;overflow-wrap:anywhere}' +
      '#hospital-pdf-report th{background:#eff6ff;font-weight:700}' +
      '#hospital-pdf-report th:nth-child(1){width:8%}#hospital-pdf-report th:nth-child(2){width:12%}' +
      '#hospital-pdf-report th:nth-child(3){width:15%}#hospital-pdf-report th:nth-child(4){width:27%}' +
      '#hospital-pdf-report th:nth-child(5){width:17%}#hospital-pdf-report th:nth-child(6){width:11%}' +
      '#hospital-pdf-report th:nth-child(7){width:10%}',
      {
        margin: 8,
        filename: 'hospital-bookings-' + selectedDate + '.pdf',
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 1.5, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
      },
      {
        unavailable: 'PDF library is unavailable. Use Print View and save as PDF.',
        failed: 'PDF export failed.',
        timeout: 'PDF export timed out.',
        success: 'PDF exported'
      });
  }
  function printBookings() {
    var rows = filtered().map(function (booking) {
      return '<tr>' + [booking.time, booking.bid, booking.name, booking.svc, booking.dept, booking.status, booking.pay]
        .map(function (value) { return '<td>' + esc(value) + '</td>'; }).join('') + '</tr>';
    }).join('');
    var printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast('Allow pop-ups to open the print view.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write('<!doctype html><html><head><title>Hospital bookings</title><style>' +
      'body{font:13px Arial,sans-serif;color:#0f172a;padding:20px}table{border-collapse:collapse;width:100%}' +
      'th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#eff6ff}' +
      '</style></head><body><h1>Hospital bookings</h1><p>' + esc(formatDate(selectedDate)) +
      '</p><table><thead><tr><th>Time</th><th>Booking ID</th><th>Patient</th><th>Service</th>' +
      '<th>Department</th><th>Status</th><th>Payment</th></tr></thead><tbody>' + rows +
      '</tbody></table></body></html>');
    printWindow.document.close();
    printWindow.onload = function () {
      printWindow.focus();
      printWindow.print();
    };
  }
  function downloadInvoice(booking) {
    var rows = [
      ['Patient', booking.name],
      ['Service', booking.svc],
      ['Date', formatDateTime(booking)],
      ['Department', booking.dept],
      ['Booking status', booking.status],
      ['Total amount', booking.pay]
    ];
    var fileName = (booking.bid || 'booking').replace(/[^\w-]/g, '_') + '-summary.pdf';
    var invoiceHtml = '<div id="hospital-pdf-report"><header>' +
      '<p class="invoice-kicker">HOSPITAL BOOKING</p><h1>Invoice</h1>' +
      '<p class="invoice-reference">Invoice reference: ' + esc(booking.bid) +
      '</p></header><table><tbody>' + rows.map(function (row) {
        return '<tr><th>' + esc(row[0]) + '</th><td>' + esc(row[1]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    exportHtmlPdf(invoiceHtml,
      '#hospital-pdf-report{box-sizing:border-box;width:720px;padding:32px;background:#fff;color:#0f172a;font:14px/1.5 Arial,sans-serif}' +
      '#hospital-pdf-report header{margin-bottom:24px;padding-bottom:16px;border-bottom:2px solid #2563eb}' +
      '#hospital-pdf-report .invoice-kicker{margin:0 0 6px;color:#2563eb;font-size:11px;font-weight:700;letter-spacing:1px}' +
      '#hospital-pdf-report h1{margin:0;color:#0f172a;font-size:26px;line-height:1.25;font-weight:700}' +
      '#hospital-pdf-report .invoice-reference{margin:8px 0 0;color:#475569;font-size:13px}' +
      '#hospital-pdf-report table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:14px;line-height:1.5}' +
      '#hospital-pdf-report th,#hospital-pdf-report td{padding:11px 12px;border:1px solid #cbd5e1;text-align:left;vertical-align:top;white-space:normal}' +
      '#hospital-pdf-report th{width:32%;background:#f8fafc;color:#334155;word-break:normal}' +
      '#hospital-pdf-report td{width:68%;color:#0f172a;word-break:break-word}',
      {
        margin: 10,
        filename: fileName,
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4' }
      },
      {
        unavailable: 'PDF library is unavailable for invoice download.',
        failed: 'Invoice download failed.',
        timeout: 'Invoice download timed out.',
        success: ''
      });
  }
  function refreshData() {
    $('bkRows').innerHTML = '<tr><td colspan="7" class="py-8 text-slate-500">Loading bookings…</td></tr>';
    fetch(api, {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
    }).then(function (response) {
      return response.json().then(function (body) {
        if (!response.ok || !body.success) throw new Error(body.message || 'Bookings could not be loaded.');
        return body;
      });
    }).then(function (body) {
      data = body.bookings || [];
      beds = body.beds || [];
      departments = body.departments || [];
      $('bookingsPage').dataset.today = body.today;
      $('bkHospitalLocation').textContent = body.hospital_location || body.hospital_name || 'Hospital bookings';
      if (!selectedDate) selectedDate = body.today;
      var services = Array.from(new Set(data.map(function (booking) { return booking.svc; }).filter(Boolean))).sort();
      var visits = Array.from(new Set(data.map(function (booking) { return booking.visit; }).filter(Boolean))).sort();
      var statuses = Array.from(new Set(data.map(function (booking) { return booking.status; }).filter(Boolean))).sort();
      fillSelect('bkFService', 'All Services', services);
      fillSelect('bkFVisit', 'All Visit type', visits);
      fillSelect('bkFDept', 'All Department', departments);
      fillSelect('bkFStatus', 'All Status', statuses);
      render();
    }).catch(function (error) {
      $('bkRows').innerHTML = '';
      $('bkEmpty').classList.remove('hidden');
      $('bkEmpty').textContent = error.message || 'Bookings could not be loaded.';
      toast(error.message || 'Bookings could not be loaded.');
    });
  }

  document.addEventListener('click', function (event) {
    var target = event.target;
    var tab = target.closest('[data-tab]');
    if (tab) { state.tab = tab.dataset.tab; render(); return; }
    var action = target.closest('[data-act]');
    if (action) {
      var booking = findBooking(action.closest('tr').dataset.booking);
      if (!booking) return;
      if (action.dataset.act === 'view') openDetail(booking);
      else if (action.dataset.act === 'start') startAction(booking);
      else openReschedule(booking);
      return;
    }
    var detailTab = target.closest('.dt-tab');
    if (detailTab) { setDetailTab(detailTab.dataset.dtab); return; }
    var close = target.closest('[data-close]');
    if (close) { closeModal(close.dataset.close); return; }
    if (target.hasAttribute && target.hasAttribute('data-modal')) { closeModal(target.id); return; }
    if (target.closest('#bkDateBtn')) {
      var dateInput = $('bkDateInput');
      if (dateInput.showPicker) dateInput.showPicker();
      else dateInput.click();
      return;
    }
    if (target.closest('#bkExportBtn')) { $('bkExportMenu').classList.toggle('hidden'); return; }
    var exportItem = target.closest('[data-export]');
    if (exportItem) {
      $('bkExportMenu').classList.add('hidden');
      if (exportItem.dataset.export === 'csv') exportCsv();
      else if (exportItem.dataset.export === 'pdf') exportPdf();
      else printBookings();
      return;
    }
    if (!target.closest('#bkExportMenu')) $('bkExportMenu').classList.add('hidden');
    if (target.closest('#bkFilterBtn')) {
      var filterPanel = $('bkFilterPanel');
      filterPanel.classList.toggle('hidden');
      filterPanel.classList.toggle('flex');
      return;
    }
    if (target.closest('#bkFReset')) {
      state.svc = state.visit = state.dept = state.status = '';
      ['bkFService', 'bkFVisit', 'bkFDept', 'bkFStatus'].forEach(function (id) { $(id).value = ''; });
      renderRows();
      return;
    }
    if (target.closest('#dtCheckin')) { openCheckin(cur); return; }
    if (target.closest('#dtStart')) { startAction(cur); return; }
    if (target.closest('#dtComplete')) { openComplete(cur); return; }
    if (target.closest('#dtReschedule')) { openReschedule(cur); return; }
    if (target.closest('#dtCall')) {
      if (!cur || !cur.phone) return toast('No phone number is available for this patient.');
      window.location.href = 'tel:' + cur.phone.replace(/[^\d+]/g, '');
      return;
    }
    if (target.closest('#dtInvoice')) { downloadInvoice(cur); return; }
    if (target.closest('#ciConfirm')) {
      return postAction('check_in', {
        arrival: $('ciTime').value,
        department: $('ciDept').value,
        bed_id: $('ciBed').value,
        bed_assignment: $('ciBed').selectedOptions[0] ? $('ciBed').selectedOptions[0].textContent : '',
        queue: $('ciQueue').value
      }).then(function (result) {
        closeModal('m-checkin');
        toast(result.message || cur.name + ' checked in');
      }).catch(function () {});
    }
    if (target.closest('#rsConfirm')) {
      return postAction('reschedule', {
        date: $('rsDate').value,
        time: $('rsSlot').value,
        reason: $('rsReason').value
      }).then(function (result) {
        closeModal('m-resched');
        toast(result.message || 'Booking rescheduled.');
      }).catch(function () {});
    }
    if (target.closest('#cpConfirm')) {
      return postAction('complete', {
        completion_time: $('cpTime').value,
        note: $('cpNote').value
      }).then(function (result) {
        closeModal('m-complete');
        toast(result.message || 'Booking completed.');
      }).catch(function () {});
    }
  });

  $('bkSearch').addEventListener('input', function (event) { state.q = event.target.value; renderRows(); });
  $('bkFService').addEventListener('change', function (event) { state.svc = event.target.value; renderRows(); });
  $('bkFVisit').addEventListener('change', function (event) { state.visit = event.target.value; renderRows(); });
  $('bkFDept').addEventListener('change', function (event) { state.dept = event.target.value; renderRows(); });
  $('bkFStatus').addEventListener('change', function (event) { state.status = event.target.value; renderRows(); });
  $('bkDateInput').addEventListener('change', function (event) {
    if (!event.target.value) return;
    selectedDate = event.target.value;
    state.tab = 'all';
    render();
  });
  refreshData();
})();
