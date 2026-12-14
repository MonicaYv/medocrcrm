/* static/js/offers_bids.js — Offers & Bids page logic
   Icons: Material Symbols Outlined (already loaded by dashboard layout)
   Styling: Tailwind utility classes (same conventions as the Orders page) */
(function () {
  'use strict';

  /* ---------- Data: from Django json_script ("requests-data"), falls back to sample ---------- */
  const SAMPLE = [
    {id:'REQ-5501',time:'11:30 AM',name:'Monica Singh',loc:'Andheri East',km:1.2,ph:'98765-43-XXXX',note:'Deliver before evening.',med:'Crocin 500mg Tablet',sub:'Vitamin C 500mg',tags:[['Not Required',''],['Available','g']],meds:[{n:'Crocin 500mg',u:'Strip/10',q:2,p:60,ok:1},{n:'Vitamin C 500mg',u:'Strip/15',q:1,p:90,ok:1}],svc:'Home Delivery',budget:500,left:18,status:'Open',tab:'new',rx:'Not Required',timing:'Within 2 hr',stock:'Available'},
    {id:'REQ-5502',time:'12:00 PM',name:'Gaurav Sharma',loc:'Borivali',km:6.4,ph:'9876-54-XXXX',note:'Please handle with care, urgent delivery needed.',med:'Metformin 500mg',sub:'Pantop 40mg',tags:[['Pending Review','a'],['Available','g']],meds:[{n:'Metformin 500mg',u:'Strip/10',q:2,p:120,ok:1},{n:'Pantop 40mg',u:'Strip/10',q:1,p:120,ok:1}],svc:'Home Delivery',budget:300,left:12,status:'Not Submitted',tab:'new',rx:'Pending Review',timing:'Within 1 hr',stock:'Available'},
    {id:'REQ-5503',time:'12:10 PM',name:'Priya Sharma',loc:'Goregaon',km:4.1,ph:'9812-34-XXXX',note:'',med:'Amoxicillin 500mg',sub:'Prescribed Item',tags:[['Verified','g'],['Partial','a']],meds:[{n:'Amoxicillin 500mg',u:'Strip/10',q:1,p:210,ok:0}],svc:'Home Delivery',budget:450,left:8,status:'Open',tab:'new',rx:'Verified',timing:'Within 3 hr',stock:'Partial'},
    {id:'REQ-5504',time:'11:00 AM',name:'Rajan Mehta',loc:'Andheri West',km:2.3,ph:'9875-12-XXXX',note:'',med:'Atorva 10mg',sub:'Ecosprin 75mg',tags:[['Verified','g'],['Available','g']],meds:[{n:'Atorva 10mg',u:'Strip/10',q:2,p:80,ok:1},{n:'Ecosprin 75mg',u:'Strip/10',q:2,p:30,ok:1}],svc:'Store Pickup',budget:220,left:34,status:'Open',tab:'new',rx:'Not Required',timing:'2–3 PM',stock:'Available'},
    {id:'REQ-5505',time:'11:45 AM',name:'Anil Kumar',loc:'Jogeshwari',km:3.2,ph:'9900-11-XXXX',note:'',med:'Combiflam',sub:'Volini Gel 50g',tags:[['Verified','g'],['Available','g']],meds:[{n:'Combiflam',u:'Strip/20',q:1,p:45,ok:1},{n:'Volini Gel 50g',u:'Tube',q:1,p:160,ok:1}],svc:'Home Delivery',budget:250,left:47,status:'Not Submitted',tab:'new',rx:'Not Required',timing:'Within 2 hr',stock:'Available'},
    {id:'BID-7101',time:'10:15 AM',name:'Rajan Mehta',loc:'Andheri West',km:2.3,ph:'9875-12-XXXX',note:'',med:'Atorva 10mg',sub:'Ecosprin 75mg',tags:[['Verified','g']],meds:[{n:'Atorva 10mg',u:'Strip/10',q:2,p:80,ok:1}],svc:'Store Pickup',budget:220,bid:200,left:34,status:'Submitted',tab:'mine',rx:'Not Required',timing:'2–3 PM',stock:'Available'},
    {id:'BID-7102',time:'10:40 AM',name:'Sanya Shah',loc:'Versova',km:3.8,ph:'9811-22-XXXX',note:'',med:'Insulin Glargine',sub:'',tags:[['Pending Review','a']],meds:[{n:'Insulin Glargine',u:'Pen',q:1,p:780,ok:1}],svc:'Home Delivery',budget:850,bid:820,left:25,status:'Under Review',tab:'mine',rx:'Pending Review',timing:'Within 1 hr',stock:'Available'},
    {id:'BID-7103',time:'09:50 AM',name:'Kavita Rao',loc:'Lokhandwala',km:2.9,ph:'9822-33-XXXX',note:'',med:'Cetirizine 10mg',sub:'',tags:[['Available','g']],meds:[{n:'Cetirizine 10mg',u:'Strip/10',q:2,p:35,ok:1}],svc:'Store Pickup',budget:90,bid:80,left:0,status:'Rejected',tab:'mine',rx:'Not Required',timing:'Today',stock:'Available'},
    {id:'BID-7001',time:'09:10 AM',name:'Arjun Patel',loc:'Powai',km:5.6,ph:'9833-44-XXXX',note:'',med:'Telma 40mg',sub:'',tags:[['Verified','g']],meds:[{n:'Telma 40mg',u:'Strip/15',q:2,p:110,ok:1}],svc:'Home Delivery',budget:260,bid:240,left:0,status:'Won',tab:'accepted',rx:'Verified',timing:'Today',stock:'Available'},
    {id:'BID-6950',time:'Yesterday',name:'Neha Joshi',loc:'Malad',km:7.0,ph:'9844-55-XXXX',note:'',med:'Shelcal 500',sub:'',tags:[['Available','g']],meds:[{n:'Shelcal 500',u:'Strip/15',q:1,p:130,ok:1}],svc:'Home Delivery',budget:150,bid:140,left:0,status:'Won',tab:'completed',rx:'Not Required',timing:'Delivered',stock:'Available'}
  ];
  function loadData() {
    try {
      const d = JSON.parse(document.getElementById('requests-data').textContent);
      if (Array.isArray(d) && d.length) return d;
    } catch (e) { /* use sample */ }
    return SAMPLE;
  }
  const REQUESTS = loadData();

  /* ---------- Helpers ---------- */
  const $  = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const inr = n => '₹' + Number(n).toLocaleString('en-IN');
  const initials = n => n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const mi = (name, size = 18) => `<span class="material-symbols-outlined text-[${size}px]">${name}</span>`;
  const escapeHtml = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const setFlex = (el, on) => { el.classList.toggle('hidden', !on); el.classList.toggle('flex', on); };

  const AV = ['bg-violet-600', 'bg-amber-600', 'bg-purple-600', 'bg-emerald-700', 'bg-cyan-700', 'bg-pink-700'];
  const TAG = {
    '': 'bg-gray-100 text-gray-600',
    g: 'bg-emerald-50 text-emerald-700',
    a: 'bg-amber-50 text-amber-700'
  };
  const STATUS = {
    'Open': 'border-emerald-300 bg-emerald-50 text-emerald-700',
    'Not Submitted': 'border-transparent bg-gray-100 text-gray-600',
    'Submitted': 'border-blue-200 bg-blue-50 text-dodger-blue',
    'Under Review': 'border-amber-300 bg-amber-50 text-amber-700',
    'Rejected': 'border-rose-300 bg-rose-50 text-rose-600',
    'Withdrawn': 'border-rose-300 bg-rose-50 text-rose-600',
    'Won': 'border-transparent bg-emerald-100 text-emerald-700'
  };
  const TAB_ON  = ['border-dodger-blue', 'text-dodger-blue', 'font-semibold'];
  const TAB_OFF = ['border-transparent', 'text-gray-500', 'font-medium', 'hover:text-gray-700'];
  const BADGE_ON  = ['bg-blue-50', 'text-dodger-blue'];
  const BADGE_OFF = ['bg-gray-100', 'text-gray-600'];
  const ORDER_STAGES = ['Preparing Order', 'Out for Delivery', 'Delivered'];

  let tab = 'new', cur = null, step = 1;
  let filters = { f: '', p: '', s: '', t: '', min: '', max: '' };

  $('#obDate').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  /* ---------- Table ---------- */
  function visible() {
    const q = $('#q').value.trim().toLowerCase();
    return REQUESTS.filter(r => r.tab === tab
      && (!q || (r.id + r.name + r.med + (r.sub || '')).toLowerCase().includes(q))
      && (!filters.f || r.svc === filters.f)
      && (!filters.p || r.rx === filters.p)
      && (!filters.s || r.stock === filters.s)
      && (!filters.t || r.status === filters.t)
      && (!filters.min || r.budget >= +filters.min)
      && (!filters.max || r.budget <= +filters.max));
  }

  function renderRow(r, i) {
    const lc = r.left <= 0 ? 'text-gray-400' : r.left <= 15 ? 'text-rose-600' : r.left <= 30 ? 'text-amber-600' : 'text-emerald-600';
    const canWd = ['Submitted', 'Under Review'].includes(r.status);
    const btn = 'w-8 h-8 rounded-md flex items-center justify-center hover:bg-gray-100 cursor-pointer transition disabled:opacity-30 disabled:cursor-not-allowed';
    const actions = r.tab === 'new'
      ? `<button type="button" title="Create bid" data-a="bid" data-id="${r.id}" class="${btn} text-amber-500">${mi('open_in_new')}</button>
         <button type="button" title="Call customer" data-a="call" data-id="${r.id}" class="${btn} text-emerald-600">${mi('call')}</button>`
      : r.tab === 'accepted'
        ? `<button type="button" title="Call customer" data-a="call" data-id="${r.id}" class="${btn} text-emerald-600">${mi('call')}</button>`
      : `<button type="button" title="Withdraw bid" data-a="wd" data-id="${r.id}" class="${btn} text-rose-500" ${canWd ? '' : 'disabled'}>${mi('close')}</button>`;

    return `<tr class="hover:bg-gray-50/60 transition">
      <td class="py-3 px-4"><p class="text-sm font-bold text-dodger-blue">${r.id}</p><p class="text-[13px] text-gray-400">${r.time}</p></td>
      <td class="py-3 px-4">
        <div class="flex items-center gap-2.5">
          <span class="w-8 h-8 rounded-full ${AV[i % AV.length]} text-white text-[13px] font-bold flex items-center justify-center shrink-0">${initials(r.name)}</span>
          <div><p class="text-sm font-semibold text-gray-900">${r.name}</p><p class="text-[13px] text-gray-400">${r.loc} • ${r.km} km</p></div>
        </div>
      </td>
      <td class="py-3 px-4">
        <p class="text-sm font-semibold text-gray-900">${r.med}</p>
        ${r.sub ? `<p class="text-[13px] text-gray-400">${r.sub}</p>` : ''}
        <div class="flex flex-wrap gap-1 mt-1">${r.tags.map(t => `<span class="px-2 py-0.5 rounded-full text-[12px] font-semibold ${TAG[t[1]]}">${t[0]}</span>`).join('')}</div>
      </td>
      <td class="py-3 px-4">
        <div class="flex items-center gap-2">
          <span class="text-gray-500 flex">${mi(r.svc === 'Home Delivery' ? 'local_shipping' : 'storefront', 18)}</span>
          <div><p class="text-sm text-gray-800">${r.svc}</p><p class="text-[13px] text-gray-400">${(r.km * 2).toFixed(0)} Km Away</p></div>
        </div>
      </td>
      <td class="py-3 px-4"><p class="text-sm font-bold text-dodger-blue">${inr(r.budget)}</p>${r.bid ? `<p class="text-[13px] text-gray-400">Bid ${inr(r.bid)}</p>` : ''}</td>
      <td class="py-3 px-4 text-center text-sm font-bold ${lc}">${r.left > 0 ? r.left + 'm' : '—'}</td>
      <td class="py-3 px-4 text-center"><span class="inline-block px-3 py-0.5 rounded-full border text-[13px] font-semibold ${STATUS[r.status] || STATUS['Open']}">${r.status}</span></td>
      <td class="py-3 px-4"><div class="flex items-center justify-center gap-1">
        <button type="button" title="View details" data-a="view" data-id="${r.id}" class="${btn} text-dodger-blue">${mi('visibility')}</button>${actions}
      </div></td>
    </tr>`;
  }

  function render() {
    const list = visible();
    $('#rows').innerHTML = list.length ? list.map(renderRow).join('')
      : `<tr><td colspan="8" class="py-12 text-center">
           <span class="material-symbols-outlined text-[44px] text-gray-300">search_off</span>
           <p class="text-[15px] font-semibold text-gray-700 mt-2">No matching requests found</p>
           <p class="text-sm text-gray-400 mt-0.5">Try clearing filters or search query to view all requests.</p>
         </td></tr>`;
    ['new', 'mine', 'accepted', 'completed'].forEach(t => {
      const el = $(`[data-n="${t}"]`); if (el) el.textContent = REQUESTS.filter(r => r.tab === t).length;
    });
  }

  /* ---------- Tabs & toolbar ---------- */
  function setTab(t) {
    tab = t;
    $$('.tab').forEach(b => {
      const on = b.dataset.tab === t, badge = b.querySelector('[data-n]');
      b.classList.remove(...(on ? TAB_OFF : TAB_ON)); b.classList.add(...(on ? TAB_ON : TAB_OFF));
      if (badge) { badge.classList.remove(...(on ? BADGE_OFF : BADGE_ON)); badge.classList.add(...(on ? BADGE_ON : BADGE_OFF)); }
    });
    const auto = t === 'auto';
    $('#ab').classList.toggle('hidden', !auto);
    $('#tableCard').classList.toggle('hidden', auto);
    $('#expAlert').classList.toggle('hidden', t !== 'new');
    setFlex($('#fpanel'), false);
    if (!auto) render();
  }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) setTab(b.dataset.tab); });
  $('#q').addEventListener('input', render);
  $('#filterBtn').onclick = () => setFlex($('#fpanel'), $('#fpanel').classList.contains('hidden'));
  $('#fApply').onclick = () => {
    filters = { f: $('#fF').value, p: $('#fP').value, s: $('#fS').value, t: $('#fT').value, min: $('#pMin').value, max: $('#pMax').value };
    render();
  };
  $('#fReset').onclick = () => { $$('#fpanel select, #fpanel input').forEach(x => x.value = ''); $('#fApply').click(); };
  $('#reviewNow').onclick = () => { REQUESTS.sort((a, b) => (a.left || 999) - (b.left || 999)); render(); };
  $('#exportBtn').onclick = () => {
    const rows = [['ID', 'Customer', 'Medicines', 'Service', 'Budget', 'Status'], ...visible().map(r => [r.id, r.name, r.med, r.svc, r.budget, r.status])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'offers-bids.csv'; a.click();
  };

  const dateRangePicker = $('#dateRangePicker');
  const dateRangeCalendar = $('#dateRangeCalendar');
  const dateRangeApply = $('#dateRangeApply');
  const dateRangeError = $('#dateRangeError');
  let selectedDateRange = null;
  let pendingStartDate = '';
  let pendingEndDate = '';

  function closeDateRangePicker() {
    dateRangePicker.classList.add('hidden');
    dateRangePicker.style.display = 'none';
  }

  function formatDateRangeValue(value) {
    if (!value) return '';
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  function updateDateRangeControls() {
    $('#dateRangeStart').textContent = formatDateRangeValue(pendingStartDate) || 'Select start date';
    $('#dateRangeEnd').textContent = formatDateRangeValue(pendingEndDate) || 'Select end date';
    dateRangeApply.disabled = !pendingStartDate || !pendingEndDate;
    dateRangeError.classList.add('hidden');
    if (window.jQuery && window.jQuery.fn.datepicker) {
      window.jQuery(dateRangeCalendar).datepicker('refresh');
    }
  }

  if (window.jQuery && window.jQuery.fn.datepicker) {
    window.jQuery(dateRangeCalendar).datepicker({
      dateFormat: 'yy-mm-dd',
      changeMonth: true,
      changeYear: true,
      beforeShowDay(date) {
        const value = window.jQuery.datepicker.formatDate('yy-mm-dd', date);
        const classes = [];
        if (value === pendingStartDate) classes.push('date-range-selected-start');
        if (value === pendingEndDate) classes.push('date-range-selected-end');
        if (pendingStartDate && pendingEndDate && value > pendingStartDate && value < pendingEndDate) {
          classes.push('date-range-between');
        }
        return [true, classes.join(' '), ''];
      },
      onSelect(value) {
        if (!pendingStartDate || pendingEndDate) {
          pendingStartDate = value;
          pendingEndDate = '';
        } else {
          pendingEndDate = value;
          if (pendingEndDate < pendingStartDate) {
            [pendingStartDate, pendingEndDate] = [pendingEndDate, pendingStartDate];
          }
        }
        updateDateRangeControls();
      },
    });
  }

  dateRangeApply.addEventListener('click', () => {
    if (!pendingStartDate || !pendingEndDate) {
      dateRangeError.classList.remove('hidden');
      return;
    }
    selectedDateRange = { start: pendingStartDate, end: pendingEndDate };
    $('#dateLbl').textContent =
      `${formatDateRangeValue(selectedDateRange.start)} - ${formatDateRangeValue(selectedDateRange.end)}`;
    closeDateRangePicker();
  });

  $('#dateRangeCancel').addEventListener('click', () => {
    closeDateRangePicker();
    dateRangeError.classList.add('hidden');
  });

  /* date dropdown */
  document.addEventListener('click', e => {
    const dd = $('#dateDd'), menu = dd.querySelector('[data-menu]');
    if (e.target.closest('[data-dd]')) {
      menu.classList.toggle('hidden');
      closeDateRangePicker();
      return;
    }
    const opt = e.target.closest('[data-menu] button');
    if (opt) {
      menu.querySelectorAll('button').forEach(b => {
        const on = b === opt;
        b.classList.toggle('bg-light-dodger-blue', on); b.classList.toggle('text-dodger-blue', on); b.classList.toggle('text-gray-700', !on);
      });
      if (opt.textContent.trim() === 'Custom Range') {
        pendingStartDate = selectedDateRange ? selectedDateRange.start : '';
        pendingEndDate = selectedDateRange ? selectedDateRange.end : '';
        updateDateRangeControls();
        menu.classList.add('hidden');
        dateRangePicker.classList.remove('hidden');
        dateRangePicker.style.display = 'block';
        if (window.jQuery && window.jQuery.fn.datepicker) {
          window.jQuery(dateRangeCalendar).datepicker('setDate', pendingStartDate || new Date());
        }
        return;
      }
      selectedDateRange = null;
      $('#dateLbl').textContent = opt.textContent.trim();
      menu.classList.add('hidden');
      closeDateRangePicker();
    }
    if (!e.target.closest('#dateDd')) {
      menu.classList.add('hidden');
      closeDateRangePicker();
    }
  });

  /* ---------- Auto bid (both toggles stay in sync) ---------- */
  function setAuto(on) {
    $$('.auto-toggle').forEach(t => t.checked = on);
    $('#abBody').classList.toggle('opacity-50', !on); $('#abBody').classList.toggle('pointer-events-none', !on);
    $('#abPill').textContent = on ? '● Auto Bid is active' : '● Auto Bid is paused';
  }
  $$('.auto-toggle').forEach(t => t.addEventListener('change', () => setAuto(t.checked)));
  $('#abSave').onclick = e => { const b = e.currentTarget; b.textContent = 'Saved ✓'; setTimeout(() => b.textContent = 'Save Settings', 1400); };
  setAuto(false);

  /* ---------- Modals ---------- */
  const openM  = id => setFlex($(id), true);
  const closeM = () => $$('.offers-modal-overlay').forEach(o => setFlex(o, false));
  document.addEventListener('click', e => {
    if (e.target.classList.contains('offers-modal-overlay') || e.target.closest('[data-close]')) closeM();
  });
  document.addEventListener('keydown', e => e.key === 'Escape' && closeM());
  const byId = id => REQUESTS.find(r => r.id === id);
  const tel = () => { window.location.href = 'tel:' + cur.ph.replace(/[^\d]/g, ''); };

  function openWithdraw() {
    $('#wSub').textContent = `${cur.id} • ${cur.name} — ${inr(cur.bid || cur.budget)}`;
    openM('#mWd');
  }

  $('#rows').addEventListener('click', e => {
    const b = e.target.closest('button[data-a]');
    if (!b || b.disabled) return;
    cur = byId(b.dataset.id);
    if (b.dataset.a === 'view' && cur.tab === 'accepted') {
      showAcceptedOrder();
      return;
    }
    ({ view: showReq, bid: startBid, wd: openWithdraw, call: tel })[b.dataset.a]();
  });

  function acceptedProgressStep(r) {
    const status = String(r.orderStatus || '').toLowerCase();
    if (status.includes('out for delivery')) return 2;
    if (status.includes('deliver')) return 3;
    return 1;
  }

  function renderAcceptedProgress(r) {
    const activeStep = acceptedProgressStep(r);
    const steps = ['Request Accepted', ...ORDER_STAGES];
    $('#aoProgress').innerHTML =
      '<div class="absolute left-[12.5%] right-[12.5%] top-3 border-t-2 border-dashed border-gray-300"></div>' +
      steps.map((label, index) => {
        const complete = index < activeStep;
        const active = index === activeStep;
        const dot = complete
          ? 'bg-dodger-blue text-white'
          : active
            ? 'border-2 border-dodger-blue bg-white text-dodger-blue'
            : 'border-2 border-gray-300 bg-white text-gray-400';
        const text = complete || active ? 'text-dodger-blue' : 'text-gray-400';
        const icon = complete ? 'check' : active ? 'radio_button_checked' : 'circle';
        const state = complete ? 'Completed' : active ? 'In Progress' : 'Pending';
        return `<div class="relative z-10 flex w-1/4 flex-col items-center text-center">
          <span class="w-6 h-6 rounded-full flex items-center justify-center ${dot}">
            <span class="material-symbols-outlined text-[15px]">${icon}</span>
          </span>
          <span class="mt-1.5 text-[11px] leading-tight font-semibold ${text}">${label}</span>
          <span class="mt-0.5 text-[10px] leading-tight ${text}">${state}</span>
        </div>`;
      }).join('');
  }

  function showAcceptedOrder() {
    const r = cur;
    $('#aoId').textContent = r.id;
    $('#aoAvatar').textContent = initials(r.name);
    $('#aoCustomer').textContent = r.name;
    $('#aoLocation').textContent = `${r.loc || '—'}${r.km != null ? ` · ${r.km} km` : ''}`;
    $('#aoContact').onclick = tel;
    $('#aoMedicines').innerHTML = r.meds.map(m => {
      const tags = (r.tags || []).map(tag => {
        const tagStyle = TAG[tag[1]] || TAG[''];
        return `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${tagStyle}">${escapeHtml(tag[0])}</span>`;
      }).join('');
      return `<div class="flex items-center justify-between gap-3 p-3 border border-gray-200 rounded-xl">
        <div class="min-w-0">
          <p class="text-[13px] font-semibold text-gray-900">${escapeHtml(m.n)}</p>
          <p class="text-[12px] text-gray-500">${escapeHtml(m.u || '')}</p>
          <div class="flex flex-wrap gap-1 mt-1">${tags}</div>
        </div>
        <p class="shrink-0 text-[12px] font-semibold text-gray-700">Qty ${escapeHtml(m.q)}${m.u ? ` ${escapeHtml(m.u)}` : ''}</p>
      </div>`;
    }).join('');
    $('#aoService').textContent = r.svc || '—';
    $('#aoTiming').textContent = r.timing || '—';
    $('#aoAddress').textContent = r.address || r.loc || '—';
    $('#aoBudget').textContent = inr(r.budget);
    $('#aoBid').textContent = inr(r.bid != null ? r.bid : r.budget);
    $('#aoOrderStatus').textContent = r.orderStatus || 'In Progress';
    $('#aoTimeLeft').textContent = r.left > 0 ? `${r.left}m` : '—';
    $('#aoAcceptedAt').textContent = r.accepted_at || r.acceptedAt || '—';
    renderAcceptedProgress(r);

    const updateButton = $('#aoUpdateStatus');
    const activeStep = acceptedProgressStep(r);
    updateButton.disabled = activeStep >= ORDER_STAGES.length;
    updateButton.textContent = updateButton.disabled ? 'Delivered' : 'Update Status';
    updateButton.classList.toggle('opacity-50', updateButton.disabled);
    updateButton.classList.toggle('cursor-not-allowed', updateButton.disabled);
    updateButton.onclick = () => {
      const nextStep = acceptedProgressStep(cur);
      if (nextStep < ORDER_STAGES.length) {
        cur.orderStatus = ORDER_STAGES[nextStep];
        showAcceptedOrder();
      }
    };
    openM('#mAcceptedOrder');
  }

  /* request details */
  function showReq() {
    const r = cur, canWd = ['Submitted', 'Under Review'].includes(r.status), canBid = r.tab === 'new';
    $('#rId').textContent = r.id; $('#rName').textContent = r.name; $('#rLeft').textContent = r.left > 0 ? r.left + 'm left' : '';
    $('#rAv').textContent = initials(r.name); $('#rCust').textContent = r.name; $('#rLoc').textContent = `${r.loc} • ${r.km} km`;
    $('#rPh').textContent = 'Phone: ' + r.ph; $('#rNote').textContent = r.note || '';
    $('#rMeds').innerHTML = r.meds.map(m => `
      <div class="flex items-center justify-between gap-3 py-2 text-sm">
        <span class="flex-1 font-medium text-gray-800">${m.n}</span>
        <span class="text-[13px] text-gray-500">${m.u}</span>
        <span class="text-gray-700">Qty ${m.q}</span>
        <span class="px-2 py-0.5 rounded-full text-[12px] font-semibold ${m.ok ? TAG.g : TAG.a}">${m.ok ? 'Available' : 'Partial'}</span>
      </div>`).join('');
    $('#rBud').textContent = inr(r.budget); $('#rTim').textContent = r.timing; $('#rFul').textContent = r.svc; $('#rRx').textContent = r.rx;
    setFlex($('#rInfo'), r.rx === 'Pending Review');
    const act = $('#rAct');
    act.classList.toggle('hidden', !(canBid || canWd));
    act.textContent = canWd ? 'Withdraw' : 'Create Bid';
    act.classList.toggle('bg-rose-600', canWd); act.classList.toggle('hover:bg-rose-700', canWd);
    act.classList.toggle('bg-dodger-blue', !canWd); act.classList.toggle('hover:bg-blue-600', !canWd);
    $('#rContact').onclick = tel;
    act.onclick = () => { closeM(); canWd ? openWithdraw() : startBid(); };
    openM('#mReq');
  }

  /* create bid wizard */
  function totals() {
    let sub = 0;
    $$('#bRows input').forEach(i => {
      const lt = (+i.value || 0) * cur.meds[i.dataset.i].q; sub += lt;
      $(`[data-lt="${i.dataset.i}"]`).textContent = inr(lt);
    });
    return { sub, tot: Math.max(0, sub - (+$('#bDisc').value || 0) + (+$('#bDel').value || 0)) };
  }
  function calc() {
    const t = totals();
    $('#bSub1').textContent = inr(t.sub); $('#bTot').textContent = inr(t.tot);
    $('#bExc').textContent = t.tot > cur.budget ? `Exceeds budget by ${inr(t.tot - cur.budget)}` : '';
  }
  function startBid() {
    const r = cur; step = 1; closeM();
    $('#bSub').textContent = `${r.id} • ${r.name}`; $('#bBud').textContent = inr(r.budget);
    $('#bRows').innerHTML = r.meds.map((m, i) => `<tr>
      <td class="py-2 px-2 text-gray-800">${m.n}</td><td class="py-2 px-2 text-gray-500">${m.u}</td><td class="py-2 px-2">${m.q}</td>
      <td class="py-2 px-2 text-right"><input type="number" min="0" value="${m.p}" data-i="${i}" class="w-20 px-2 py-1 text-sm text-right border border-gray-300 rounded-md focus:outline-none focus:border-dodger-blue"></td>
      <td class="py-2 px-2 text-right font-bold text-gray-900" data-lt="${i}"></td></tr>`).join('');
    $('#bDisc').value = 0; $('#bDel').value = r.svc === 'Home Delivery' ? 30 : 0; $('#bNote').value = ''; $('#bConfirm').checked = false;
    const d = new Date(Date.now() + 30 * 60000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    $('#bValid').value = d.toISOString().slice(0, 16);
    calc(); showStep(); openM('#mBid');
  }
  function showStep() {
    $$('[data-step]').forEach(s => s.classList.toggle('hidden', +s.dataset.step !== step));
    [...$('#bSteps').children].forEach((d, i) => {
      const on = i + 1 === step, badge = d.firstElementChild;
      d.classList.toggle('text-dodger-blue', on); d.classList.toggle('font-semibold', on);
      badge.classList.toggle('bg-blue-50', on); badge.classList.toggle('bg-gray-100', !on);
    });
    $('#bBack').textContent = step === 1 ? 'Cancel' : 'Back';
    $('#bNext').textContent = step === 3 ? 'Submit Bid' : 'Next';
    $('#bNext').disabled = false;
    if (step === 3) {
      const r = cur, t = totals();
      $('#vCust').textContent = r.name; $('#vId').textContent = r.id; $('#vFul').textContent = r.svc; $('#vDist').textContent = r.km + ' km away';
      $('#vMeds').innerHTML = r.meds.map(m => `${m.n} × ${m.q}`).join('<br>'); $('#vTot').textContent = inr(t.tot);
      $('#bNext').disabled = !$('#bConfirm').checked;
    }
  }
  $('#mBid').addEventListener('input', calc);
  $('#bConfirm').onchange = showStep;
  $('#bBack').onclick = () => step === 1 ? closeM() : (step--, showStep());
  $('#bNext').onclick = () => {
    if (step < 3) { step++; showStep(); return; }
    // TODO: POST the bid to your Django endpoint (send the CSRF token header)
    Object.assign(cur, { status: 'Submitted', tab: 'mine', bid: totals().tot });
    closeM(); render();
  };

  /* withdraw */
  $('#wGo').onclick = () => {
    // TODO: POST the withdrawal to your Django endpoint
    Object.assign(cur, { status: 'Withdrawn', tab: 'mine' });
    closeM(); render();
  };

  setTab('new');
})();