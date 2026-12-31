/* static/js/pharmacy-offer-bids.js — Pharmacy Offers & Bids page logic */
(function () {
  'use strict';

  let REQUESTS = [];
  let AUTO_SETTINGS = {};
  let autoToggleRevision = 0;
  let autoTogglePending = false;

  function loadInitialData() {
    try {
      const d = JSON.parse(document.getElementById('requests-data').textContent);
      if (Array.isArray(d)) REQUESTS = d;
    } catch (e) {
      REQUESTS = [];
    }
  }

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const API_URL = $('#pharmacy-offers-page')?.dataset.apiUrl || '/offers/api/pharmacy/';
  const LOCATION_API_URL = $('#pharmacy-offers-page')?.dataset.locationApiUrl || '';
  const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
  const initials = (n) => String(n || '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const getCsrfToken = () => {
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  };
  async function readApiResponse(response) {
    let data;
    try {
      data = JSON.parse(await response.text());
    } catch {
      throw new Error(`Server returned an unexpected response (HTTP ${response.status}). Check the server log.`);
    }
    if (!response.ok || data.success === false) {
      throw new Error(data.message || `Request failed (HTTP ${response.status}).`);
    }
    return data;
  }
  async function postApi(payload) {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCsrfToken()
      },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });
    return readApiResponse(response);
  }
  let currentLocationReady = false;
  let locationRequestPromise = null;
  let autoLocationAttempted = false;
  let lastKnownGpsLocation = null;
  let autoBidSubscriptionActive = false;
  let subscriptionStatusLoaded = false;
  function showGpsLocation(locationName = '', suffix = '') {
    const label = $('#pharmacyLocationLabel');
    if (!label) return;
    label.classList.remove('hidden');
    label.textContent = locationName
      ? `GPS location · ${locationName}${suffix}`
      : `GPS city unavailable${suffix}`;
  }
  async function saveCurrentGpsLocation(position) {
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    const response = await fetch(LOCATION_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCsrfToken()
      },
      credentials: 'same-origin',
      body: JSON.stringify({latitude, longitude})
    });
    const data = await readApiResponse(response);
    lastKnownGpsLocation = {
      locationName: data.location_name || '',
    };
    showGpsLocation(
      data.location_name,
      data.location_lookup_error ? ` · ${data.location_lookup_error}` : ''
    );
  }
  function requestCurrentGpsLocation() {
    if (locationRequestPromise) return locationRequestPromise;
    const label = $('#pharmacyLocationLabel');
    if (!navigator.geolocation || !LOCATION_API_URL) {
      if (label) {
        label.classList.remove('hidden');
        label.textContent = 'Allow GPS access to enable Auto Bid.';
      }
      return Promise.resolve(false);
    }
    if (label) {
      label.classList.remove('hidden');
      label.textContent = 'Detecting current GPS location…';
    }
    locationRequestPromise = new Promise((resolve) => {
      const finish = (success) => {
        if (!success) currentLocationReady = false;
        locationRequestPromise = null;
        resolve(success);
      };
      try {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            try {
              await saveCurrentGpsLocation(position);
              currentLocationReady = true;
              finish(true);
            } catch (error) {
              if (label) label.textContent = 'Unable to save current GPS location.';
              console.error('Unable to save the current pharmacy GPS location.', error);
              finish(false);
            }
          },
          (error) => {
            if (label) {
              label.textContent = lastKnownGpsLocation
                ? `GPS access is required · saved location ${lastKnownGpsLocation.locationName}`
                : 'Allow GPS access to enable Auto Bid.';
            }
            console.warn('Unable to read the current pharmacy GPS location.', error);
            finish(false);
          },
          {enableHighAccuracy: true, timeout: 30000, maximumAge: 0}
        );
      } catch (error) {
        if (label) label.textContent = 'Unable to request GPS access.';
        console.error('Unable to request the current pharmacy GPS location.', error);
        finish(false);
      }
    });
    return locationRequestPromise;
  }
  function updateAutoBidSubscriptionUi() {
    $$('.auto-toggle').forEach((toggle) => {
      toggle.disabled = !subscriptionStatusLoaded || !autoBidSubscriptionActive || autoTogglePending;
    });
    const note = $('#autoBidSubscriptionNote');
    if (note) note.classList.toggle('hidden', !subscriptionStatusLoaded || autoBidSubscriptionActive);
  }
  async function refreshData() {
    const requestedToggleRevision = autoToggleRevision;
    const toggleWasPending = autoTogglePending;
    try {
      const requestUrl = new URL(API_URL, window.location.href);
      if (!currentLocationReady) requestUrl.searchParams.set('skip_auto_bid', '1');
      const response = await fetch(requestUrl.toString(), { credentials: 'same-origin' });
      const data = await readApiResponse(response);
      REQUESTS = Array.isArray(data.requests) ? data.requests : [];
      const preserveLocalToggle = toggleWasPending || autoTogglePending ||
        requestedToggleRevision !== autoToggleRevision;
      const receivedSettings = data.settings || {};
      AUTO_SETTINGS = preserveLocalToggle
        ? {...receivedSettings, enabled: Boolean(AUTO_SETTINGS.enabled)}
        : receivedSettings;
      autoBidSubscriptionActive = Boolean(data.auto_bid_subscription_active);
      subscriptionStatusLoaded = true;
      if (!autoBidSubscriptionActive) {
        AUTO_SETTINGS = {...AUTO_SETTINGS, enabled: false};
      }
      updateAutoBidSubscriptionUi();
      const autoBidEnabled = Boolean(AUTO_SETTINGS.enabled && autoBidSubscriptionActive);
      setAuto(autoBidEnabled);
      if (data.location_configured) {
        lastKnownGpsLocation = {
          locationName: data.location_name || '',
        };
        if (autoBidEnabled && currentLocationReady && !locationRequestPromise) {
          showGpsLocation(
            data.location_name,
            data.location_lookup_error ? ` · ${data.location_lookup_error}` : ''
          );
        }
      }
      if ($('#abActivityText') && $('#abActivityHint')) {
        if (!autoBidSubscriptionActive) {
          $('#abActivityText').textContent = 'Subscription required.';
          $('#abActivityHint').textContent = 'Auto Bid requires an active subscription that includes Auto Bid.';
        } else if (!autoBidEnabled) {
          $('#abActivityText').textContent = 'No auto-bid activity yet.';
          $('#abActivityHint').textContent = 'Enable Auto Bid to get started.';
        } else if (!currentLocationReady) {
          $('#abActivityText').textContent = 'Detecting current GPS location.';
          $('#abActivityHint').textContent = 'Auto Bid starts after the current location is saved.';
        } else if (!data.location_configured) {
          $('#abActivityText').textContent = 'Auto Bid is enabled.';
          $('#abActivityHint').textContent = 'Allow GPS access to detect your current location.';
        } else {
          $('#abActivityText').textContent = 'Auto Bid is active.';
          $('#abActivityHint').textContent = 'New requests are checked against your saved rules and active inventory.';
        }
      }
      if (AUTO_SETTINGS.rules || AUTO_SETTINGS.notifications) {
        const savedSettings = Object.assign({}, AUTO_SETTINGS.rules || {}, AUTO_SETTINGS.notifications || {});
        $$('[data-auto-bid-setting]').forEach((input) => {
          const value = savedSettings[input.dataset.autoBidSetting];
          if (value === undefined || value === null) return;
          if (input.type === 'checkbox') input.checked = Boolean(value);
          else input.value = value;
        });
      } else if (Array.isArray(AUTO_SETTINGS.controls)) {
        $$('#ab input').forEach((input, index) => {
          const control = AUTO_SETTINGS.controls[index];
          if (!control) return;
          if (control.type === 'checkbox' && input.type === 'checkbox') input.checked = Boolean(control.checked);
          if (control.type === 'number' && input.type === 'number') input.value = control.value;
        });
      }
      render();
      if (!autoBidEnabled) {
        currentLocationReady = true;
        autoLocationAttempted = false;
      } else if (!currentLocationReady && !autoLocationAttempted) {
        autoLocationAttempted = true;
        requestCurrentGpsLocation().then((locationSaved) => {
          if (locationSaved) {
            refreshData();
          } else {
            persistAutoToggle(false, {silent: true}).then(() => {
              const label = $('#pharmacyLocationLabel');
              if (label) {
                label.classList.remove('hidden');
                label.textContent = 'Allow GPS access to use Auto Bid.';
              }
            });
          }
        });
      }
    } catch (error) {
      console.error(error);
    }
  }
  const setFlex = (el, on) => {
    if (!el) return;
    el.classList.toggle('hidden', !on);
    el.classList.toggle('flex', on);
  };

  const AV = ['bg-shazam-blue'];
  const TAG = {
    '': 'bg-very-light-gray text-dark-gray',
    g: 'bg-light-mint-green text-kyc-green',
    a: 'bg-peach text-burnt-orange'
  };
  const STATUS = {
    'Open': 'bg-light-mint-green text-kyc-green',
    'Not Submitted': 'bg-very-light-gray text-dark-gray',
    'Submitted': 'bg-alice-blue1 text-shazam-blue',
    'Under Review': 'bg-peach text-burnt-orange',
    'In progress': 'bg-light-mint-green text-kyc-green',
    'Out for Delivery': 'bg-alice-blue1 text-shazam-blue',
    'Rejected': 'bg-soft-pink text-strong-red',
    'Expired': 'bg-soft-pink text-strong-red',
    'Withdrawn': 'bg-soft-pink text-strong-red',
    'Won': 'bg-light-mint-green text-kyc-green'
  };

  const ORDER_STAGES = ['Preparing Order', 'Out for Delivery', 'Delivered'];
  const pageState = { page: 1, size: 8 };
  let tab = 'new', cur = null, step = 1;
  let filters = { f: '', p: '', s: '', t: '', min: '', max: '' };

  if ($('#obDate')) {
    $('#obDate').textContent = new Date().toLocaleDateString('en-IN', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
  }

  function formatMinutes(mins) {
    const m = Number(mins || 0);
    if (m <= 0) return '—';
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return rem ? `${h}h ${rem}m` : `${h}h`;
    }
    return `${m}m`;
  }

  function closeAllMenus(except = null) {
    $$('[data-row-menu]').forEach((menu) => {
      if (menu !== except) menu.classList.add('hidden');
    });
  }

  function rowMenuHtml(r) {
    const canWd = ['Submitted', 'Under Review'].includes(r.status);
    const items = [];
    if (r.tab === 'new') {
      items.push({ a: 'view', label: 'View' });
      items.push({ a: 'bid', label: 'Submit Bid' });
      items.push({ a: 'call', label: 'Contact Customer' });
    } else if (r.tab === 'mine') {
      items.push({ a: 'view', label: 'View' });
      if (canWd) items.push({ a: 'wd', label: 'Withdraw Bid' });
      items.push({ a: 'call', label: 'Contact Customer' });
    } else if (r.tab === 'accepted') {
      items.push({ a: 'view', label: 'View' });
      items.push({ a: 'update', label: 'Update Status' });
      items.push({ a: 'call', label: 'Contact Customer' });
    } else {
      items.push({ a: 'view', label: 'View' });
      items.push({ a: 'call', label: 'Contact Customer' });
    }

    const buttons = items.map((item) => `
      <button type="button" data-a="${item.a}" data-id="${escapeHtml(r.id)}"
        class="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-dark-black hover:bg-alice-blue1 cursor-pointer">
        ${escapeHtml(item.label)}
      </button>`).join('');

    return `<div class="relative inline-block" data-row-actions>
      <button type="button" data-row-trigger aria-label="Row actions"
        class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-east-bay hover:bg-alice-blue1 cursor-pointer">
        <span class="material-symbols-outlined text-xl">more_horiz</span>
      </button>
      <div data-row-menu class="hidden absolute right-0 top-full z-50 mt-1 w-40 rounded-xl border border-kyc-medium-gray bg-white p-1.5 text-left shadow-lg">
        ${buttons}
      </div>
    </div>`;
  }

  function visible() {
    const q = ($('#q')?.value || '').trim().toLowerCase();
    return REQUESTS.filter((r) => r.tab === tab
      && (!q || (r.id + ' ' + r.name + ' ' + r.med + ' ' + (r.sub || '')).toLowerCase().includes(q))
      && (!filters.f || r.svc === filters.f)
      && (!filters.p || r.rx === filters.p)
      && (!filters.s || r.stock === filters.s)
      && (!filters.t || r.status === filters.t)
      && (!filters.min || r.budget >= +filters.min)
      && (!filters.max || r.budget <= +filters.max));
  }

  function renderRow(r, i) {
    const lc = r.left <= 0 ? 'text-ashy-blue' : r.left <= 15 ? 'text-strong-red' : r.left <= 30 ? 'text-burnt-orange' : 'text-kyc-green';
    const displayStatus = tab === 'new' ? 'Open' : r.status;
    return `<tr class="h-16 hover:bg-frosted-cloud transition">
      <td class="px-3 py-3 align-middle text-center whitespace-nowrap">
        <p class="text-sm font-semibold text-shazam-blue">${escapeHtml(r.id)}</p>
        <p class="text-xs text-ashy-blue">${escapeHtml(r.time)}</p>
      </td>
      <td class="px-3 py-3 align-middle text-center">
        <div class="mx-auto flex w-44 max-w-full items-center gap-2.5 text-left">
          <span class="w-9 h-9 rounded-full ${AV[i % AV.length]} text-white text-xs font-semibold flex items-center justify-center shrink-0">${escapeHtml(initials(r.name))}</span>
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold leading-snug text-dark-black">${escapeHtml(r.name)}</p>
            <p class="truncate text-xs leading-snug text-ashy-blue">${escapeHtml(r.loc)} · ${r.km} km</p>
          </div>
        </div>
      </td>
      <td class="px-3 py-3 align-middle text-center">
        <p class="text-sm font-semibold text-dark-black">${escapeHtml(r.med)}</p>
        ${r.sub ? `<p class="text-xs text-ashy-blue">${escapeHtml(r.sub)}</p>` : ''}
        <div class="flex flex-wrap justify-center gap-1 mt-1">${(r.tags || []).map((t) => `<span class="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TAG[t[1]] || TAG['']}">${escapeHtml(t[0])}</span>`).join('')}</div>
      </td>
      <td class="px-3 py-3 align-middle text-center whitespace-nowrap">
        <div class="inline-flex flex-col items-center">
          <span class="inline-flex items-center gap-1 text-xs font-semibold text-dark-black">
            <span class="material-symbols-outlined text-base text-ashy-blue">${r.svc === 'Home Delivery' ? 'local_shipping' : 'storefront'}</span>
            <span>${escapeHtml(r.svc)}</span>
          </span>
          <p class="text-xs text-ashy-blue">${(r.km * 2).toFixed(0)} Km Away</p>
        </div>
      </td>
      <td class="px-3 py-3 align-middle text-center whitespace-nowrap">
        <p class="text-sm font-semibold text-shazam-blue">${inr(r.budget)}</p>
        ${r.bid ? `<p class="text-xs text-ashy-blue">Bid ${inr(r.bid)}</p>` : ''}
      </td>
      <td class="px-3 py-3 align-middle text-center whitespace-nowrap text-sm font-semibold ${lc}">${formatMinutes(r.left)}</td>
      <td class="px-3 py-3 align-middle text-center whitespace-nowrap">
        <span class="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[displayStatus] || STATUS['Open']}">${escapeHtml(displayStatus)}</span>
      </td>
      <td class="px-3 py-3 align-middle text-center whitespace-nowrap">${rowMenuHtml(r)}</td>
    </tr>`;
  }

  function render() {
    const all = visible();
    const total = all.length;
    const expiring = REQUESTS.filter((r) => r.tab === 'new' && r.left > 0 && r.left <= 15).length;
    if ($('#expText')) $('#expText').textContent = `${expiring} request${expiring === 1 ? '' : 's'} expire within 15 minutes.`;
    if ($('#expAlert') && tab === 'new') $('#expAlert').classList.toggle('hidden', expiring === 0);
    const pageCount = Math.max(1, Math.ceil(total / pageState.size));
    pageState.page = Math.min(Math.max(1, pageState.page), pageCount);
    const start = (pageState.page - 1) * pageState.size;
    const end = Math.min(start + pageState.size, total);
    const slice = all.slice(start, end);

    $('#rows').innerHTML = slice.length
      ? slice.map(renderRow).join('')
      : `<tr><td colspan="8" class="py-12 text-center">
           <span class="material-symbols-outlined text-4xl text-ashy-blue">search_off</span>
           <p class="text-sm font-semibold text-dark-black mt-2">No matching requests found</p>
           <p class="text-xs text-ashy-blue mt-0.5">Try clearing filters or search query to view all requests.</p>
         </td></tr>`;

    if ($('#pgShowing')) $('#pgShowing').textContent = total ? `Showing ${start + 1}–${end} of ${total}` : 'Showing 0 of 0';
    if ($('#pgLabel')) $('#pgLabel').textContent = `${pageState.page}/${pageCount}`;
    if ($('#pgPrev')) $('#pgPrev').disabled = pageState.page <= 1;
    if ($('#pgNext')) $('#pgNext').disabled = pageState.page >= pageCount;

    ['new', 'mine', 'accepted', 'rejected'].forEach((t) => {
      const el = $(`[data-n="${t}"]`);
      if (el) el.textContent = REQUESTS.filter((r) => r.tab === t).length;
    });
  }

  function setTab(t) {
    tab = t;
    pageState.page = 1;
    closeAllMenus();
    $$('.tab').forEach((b) => {
      const on = b.dataset.tab === t;
      const badge = b.querySelector('[data-n]');
      b.classList.toggle('border-shazam-blue', on);
      b.classList.toggle('text-shazam-blue', on);
      b.classList.toggle('font-bold', on);
      b.classList.toggle('border-transparent', !on);
      b.classList.toggle('text-east-bay', !on);
      b.classList.toggle('font-semibold', !on);
      if (badge) {
        badge.classList.toggle('bg-shazam-blue', on);
        badge.classList.toggle('text-white', on);
        badge.classList.toggle('bg-white2', !on);
        badge.classList.toggle('text-east-bay', !on);
      }
    });
    const auto = t === 'auto';
    $('#ab').classList.toggle('hidden', !auto);
    $('#tableCard').classList.toggle('hidden', auto);
    const tabsSection = $('#pharmacy-tabs-section');
    if (tabsSection) {
      tabsSection.classList.toggle('pb-6', !auto);
      tabsSection.classList.toggle('pb-5', auto);
    }
    if ($('#expAlert')) $('#expAlert').classList.toggle('hidden', t !== 'new');
    setFlex($('#fpanel'), false);
    if (!auto) render();
  }

  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (b) setTab(b.dataset.tab);
  });
  $('#q').addEventListener('input', () => { pageState.page = 1; render(); });
  $('#filterBtn').onclick = () => setFlex($('#fpanel'), $('#fpanel').classList.contains('hidden'));
  $('#fApply').onclick = () => {
    filters = { f: $('#fF').value, p: $('#fP').value, s: $('#fS').value, t: $('#fT').value, min: $('#pMin').value, max: $('#pMax').value };
    pageState.page = 1;
    render();
  };
  $('#fReset').onclick = () => {
    $$('#fpanel select, #fpanel input').forEach((x) => { x.value = ''; });
    $('#fApply').click();
  };
  $('#reviewNow').onclick = () => {
    setTab('new');
    REQUESTS.sort((a, b) => (a.left || 999) - (b.left || 999));
    render();
  };
  $('#pgSize')?.addEventListener('change', (e) => { pageState.size = Number(e.target.value) || 8; pageState.page = 1; render(); });
  $('#pgPrev')?.addEventListener('click', () => { if (pageState.page > 1) { pageState.page -= 1; render(); } });
  $('#pgNext')?.addEventListener('click', () => { pageState.page += 1; render(); });

  const closeExportMenu = () => {
    $('#exportMenu').classList.add('hidden');
    $('#exportBtn').setAttribute('aria-expanded', 'false');
  };
  $('#exportBtn').addEventListener('click', () => {
    const menu = $('#exportMenu');
    const isOpen = menu.classList.toggle('hidden') === false;
    $('#exportBtn').setAttribute('aria-expanded', String(isOpen));
  });
  $('#exportCsvBtn').addEventListener('click', () => {
    closeExportMenu();
    const rows = [['ID', 'Customer', 'Medicines', 'Service', 'Budget', 'Status'], ...visible().map((r) => [r.id, r.name, `${r.med}${r.sub ? `, ${r.sub}` : ''}`, r.svc, r.budget, r.status])];
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.href = url;
    a.download = 'pharmacy-offers-bids.csv';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('#exportPdfBtn').addEventListener('click', () => {
    closeExportMenu();
    const records = visible();
    const dateSuffix = new Date().toISOString().slice(0, 10);
    const tableRows = records.map((r) => {
      const values = [
        r.id,
        r.name,
        `${r.med}${r.sub ? `, ${r.sub}` : ''}`,
        r.svc,
        inr(r.budget),
        r.status
      ];
      return `<tr>${values.map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`;
    }).join('');
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Allow pop-ups to print or save this export as PDF.');
      return;
    }
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Pharmacy Offers &amp; Bids</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial,sans-serif;padding:24px;color:#172033}h1{font-size:22px;margin:0 0 8px}p{font-size:12px;margin:0 0 16px;color:#526174}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#eaf4ff}thead{display:table-header-group}tr{page-break-inside:avoid}@media print{body{padding:0}}</style></head><body><h1>Pharmacy Offers &amp; Bids</h1><p>${records.length} records · Exported ${escapeHtml(dateSuffix)}</p><table><thead><tr>${['Request', 'Customer', 'Medicines', 'Fulfilment', 'Budget', 'Status'].map((value) => `<th>${value}</th>`).join('')}</tr></thead><tbody>${tableRows || '<tr><td colspan="6">No records to export.</td></tr>'}</tbody></table><script>window.onload=function(){window.focus();window.print();};</script></body></html>`);
    printWindow.document.close();
  });

  /* ---------- Auto bid ---------- */
  function setAuto(on) {
    $$('.auto-toggle').forEach((t) => { t.checked = on; });
    $('#abBody')?.classList.toggle('opacity-50', !on);
    $('#abBody')?.classList.toggle('pointer-events-none', !on);
    const pill = $('#abPill');
    if (pill) {
      pill.textContent = on
        ? '• Auto Bid is active'
        : autoBidSubscriptionActive ? '• Auto Bid is off' : '• Subscription required';
      pill.classList.toggle('border-kyc-green', on);
      pill.classList.toggle('text-kyc-green', on);
      pill.classList.toggle('border-shazam-blue', !on);
      pill.classList.toggle('text-shazam-blue', !on);
    }
    if (!on) $('#pharmacyLocationLabel')?.classList.add('hidden');
  }
  async function persistAutoToggle(enabled, {silent = false} = {}) {
    const previousEnabled = Boolean(AUTO_SETTINGS.enabled);
    if (enabled && !autoBidSubscriptionActive) {
      setAuto(previousEnabled);
      if (!silent) alert('An active subscription that includes Auto Bid is required.');
      return;
    }
    autoToggleRevision += 1;
    autoTogglePending = true;
    $$('.auto-toggle').forEach((toggle) => { toggle.disabled = true; });
    setAuto(enabled);
    try {
      if (enabled) {
        autoLocationAttempted = true;
        currentLocationReady = false;
        const locationSaved = await requestCurrentGpsLocation();
        if (!locationSaved) {
          AUTO_SETTINGS = {...AUTO_SETTINGS, enabled: previousEnabled};
          currentLocationReady = !previousEnabled;
          setAuto(previousEnabled);
          if (!silent) alert('Allow GPS access to enable Auto Bid.');
          return;
        }
      } else {
        currentLocationReady = true;
        autoLocationAttempted = false;
      }
      const data = await postApi({action: 'toggle', enabled});
      AUTO_SETTINGS = data.settings || {...AUTO_SETTINGS, enabled};
      setAuto(Boolean(AUTO_SETTINGS.enabled && autoBidSubscriptionActive));
      await refreshData();
    } catch (error) {
      AUTO_SETTINGS = {...AUTO_SETTINGS, enabled: previousEnabled};
      currentLocationReady = !previousEnabled;
      setAuto(previousEnabled);
      console.error('Unable to save Auto Bid state.', error);
      if (!silent) alert(error.message);
    } finally {
      autoTogglePending = false;
      updateAutoBidSubscriptionUi();
    }
  }
  $$('.auto-toggle').forEach((t) => t.addEventListener('change', () => {
    persistAutoToggle(t.checked);
  }));
  $('#abSave').onclick = async (e) => {
    const b = e.currentTarget;
    const rules = {};
    const notifications = {};
    $$('[data-auto-bid-setting]').forEach((input) => {
      const key = input.dataset.autoBidSetting;
      const value = input.type === 'checkbox' ? input.checked : Number(input.value);
      (key.startsWith('notify_') ? notifications : rules)[key] = value;
    });
    const settings = {
      enabled: $$('.auto-toggle')[0]?.checked || false,
      rules,
      notifications
    };
    b.disabled = true;
    try {
      const data = await postApi({action: 'settings', settings});
      AUTO_SETTINGS = data.settings || settings;
      b.textContent = 'Saved ✓';
    } catch (error) {
      b.textContent = 'Save failed';
      console.error(error);
    } finally {
      setTimeout(() => { b.textContent = 'Save Settings'; b.disabled = false; }, 1400);
    }
  };
  $('#abDiscard')?.addEventListener('click', () => {
    refreshData();
  });
  $('#abTest')?.addEventListener('click', () => setTab('new'));
  setAuto(false);

  /* ---------- Modals ---------- */
  const openM = (id) => setFlex($(id), true);
  const closeM = () => $$('.offers-modal-overlay').forEach((o) => setFlex(o, false));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-row-actions]')) closeAllMenus();
    if (!e.target.closest('[data-export-menu]')) closeExportMenu();
    if (e.target.classList.contains('offers-modal-overlay') || e.target.closest('[data-close]')) closeM();
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && (closeM(), closeAllMenus(), closeExportMenu()));
  const byId = (id) => REQUESTS.find((r) => r.id === id);
  const tel = () => { if (cur?.ph) window.location.href = 'tel:' + cur.ph.replace(/[^\d]/g, ''); };

  function openWithdraw() {
    $('#wSub').textContent = `${cur.id} • ${cur.name} — ${inr(cur.bid || cur.budget)}`;
    openM('#mWd');
  }

  function showRejected() {
    const r = cur;
    $('#rjAv').textContent = initials(r.name);
    $('#rjCust').textContent = r.name;
    $('#rjLoc').textContent = `${r.loc} · ${r.km} km`;
    $('#rjId').textContent = r.id;
    $('#rjTime').textContent = r.time;
    $('#rjMed').textContent = r.med;
    $('#rjSub').textContent = r.sub || '';
    $('#rjTags').innerHTML = (r.tags || []).map((t) => `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${TAG[t[1]] || TAG['']}">${escapeHtml(t[0])}</span>`).join('');
    $('#rjFul').textContent = r.svc;
    $('#rjLeft').textContent = formatMinutes(r.left);
    $('#rjBudget').textContent = inr(r.budget);
    $('#rjBid').textContent = inr(r.bid || r.budget);
    $('#rjReason').textContent = r.reason || `Customer selected a lower-priced quote within the ${inr(r.budget)} budget.`;
    openM('#mRejected');
  }

  $('#rows').addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-row-trigger]');
    if (trigger) {
      e.stopPropagation();
      const menu = trigger.parentElement.querySelector('[data-row-menu]');
      const isHidden = menu.classList.contains('hidden');
      closeAllMenus();
      if (isHidden) menu.classList.remove('hidden');
      return;
    }

    const b = e.target.closest('button[data-a]');
    if (!b || b.disabled) return;
    closeAllMenus();
    cur = byId(b.dataset.id);
    if (!cur) return;

    if (b.dataset.a === 'view') {
      if (cur.tab === 'accepted') return showAcceptedOrder();
      if (cur.tab === 'rejected') return showRejected();
      return showReq();
    }
    if (b.dataset.a === 'update') {
      postApi({action: 'update_status', order_id: cur.order_id})
        .then((data) => {
          REQUESTS = data.requests || REQUESTS;
          render();
        })
        .catch((error) => alert(error.message));
      return;
    }
    ({ bid: startBid, wd: openWithdraw, call: tel })[b.dataset.a]();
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
      '<div class="absolute left-[12.5%] right-[12.5%] top-3 border-t-2 border-dashed border-kyc-medium-gray"></div>' +
      steps.map((label, index) => {
        const complete = index < activeStep;
        const active = index === activeStep;
        const dot = complete
          ? 'bg-shazam-blue text-white'
          : active
            ? 'border-2 border-shazam-blue bg-white text-shazam-blue'
            : 'border-2 border-kyc-medium-gray bg-white text-ashy-blue';
        const text = complete || active ? 'text-shazam-blue' : 'text-ashy-blue';
        const icon = complete ? 'check' : active ? 'radio_button_checked' : 'circle';
        const stateLabel = complete ? 'Completed' : active ? 'In Progress' : 'Pending';
        return `<div class="relative z-10 flex w-1/4 flex-col items-center text-center">
          <span class="w-6 h-6 rounded-full flex items-center justify-center ${dot}">
            <span class="material-symbols-outlined text-[15px]">${icon}</span>
          </span>
          <span class="mt-1.5 text-[11px] leading-tight font-semibold ${text}">${label}</span>
          <span class="mt-0.5 text-[10px] leading-tight ${text}">${stateLabel}</span>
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
    $('#aoMedicines').innerHTML = r.meds.map((m) => {
      const tags = (r.tags || []).map((tag) => `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${TAG[tag[1]] || TAG['']}">${escapeHtml(tag[0])}</span>`).join('');
      return `<div class="flex items-center justify-between gap-3 p-3 border border-kyc-medium-gray rounded-xl">
        <div class="min-w-0">
          <p class="text-xs font-semibold text-dark-black">${escapeHtml(m.n)}</p>
          <p class="text-xs text-ashy-blue">${escapeHtml(m.u || '')}</p>
          <div class="flex flex-wrap gap-1 mt-1">${tags}</div>
        </div>
        <p class="shrink-0 text-xs font-semibold text-east-bay">Qty ${escapeHtml(m.q)}${m.u ? ` ${escapeHtml(m.u)}` : ''}</p>
      </div>`;
    }).join('');
    $('#aoService').textContent = r.svc || '—';
    $('#aoTiming').textContent = r.timing || '—';
    $('#aoAddress').textContent = r.address || r.loc || '—';
    $('#aoBudget').textContent = inr(r.budget);
    $('#aoBid').textContent = inr(r.bid != null ? r.bid : r.budget);
    $('#aoOrderStatus').textContent = r.orderStatus || 'In Progress';
    $('#aoTimeLeft').textContent = formatMinutes(r.left);
    $('#aoAcceptedAt').textContent = r.accepted_at || r.acceptedAt || '—';
    renderAcceptedProgress(r);

    const updateButton = $('#aoUpdateStatus');
    const activeStep = acceptedProgressStep(r);
    updateButton.disabled = activeStep >= ORDER_STAGES.length;
    updateButton.textContent = updateButton.disabled ? 'Delivered' : 'Update Status';
    updateButton.classList.toggle('opacity-50', updateButton.disabled);
    updateButton.classList.toggle('cursor-not-allowed', updateButton.disabled);
    updateButton.onclick = async () => {
      const nextStep = acceptedProgressStep(cur);
      if (nextStep < ORDER_STAGES.length) {
        try {
          const data = await postApi({action: 'update_status', order_id: cur.order_id});
          REQUESTS = data.requests || REQUESTS;
          cur = REQUESTS.find((request) => request.order_id === cur.order_id && request.tab === 'accepted') || cur;
          if (cur) showAcceptedOrder();
          render();
        } catch (error) {
          alert(error.message);
        }
      }
    };
    openM('#mAcceptedOrder');
  }

  function showReq() {
    const r = cur, canWd = ['Submitted', 'Under Review'].includes(r.status), canBid = r.tab === 'new';
    $('#rId').textContent = r.id;
    $('#rName').textContent = r.name;
    $('#rLeft').textContent = r.left > 0 ? `${r.left}m left` : '';
    $('#rAv').textContent = initials(r.name);
    $('#rCust').textContent = r.name;
    $('#rLoc').textContent = `${r.loc} · ${r.km} km`;
    $('#rPh').textContent = 'Phone: ' + r.ph;
    $('#rNote').textContent = r.note || '';
    $('#rMeds').innerHTML = r.meds.map((m) => `
      <div class="flex items-center justify-between gap-3 py-2 text-xs sm:text-sm">
        <span class="flex-1 font-medium text-dark-black">${escapeHtml(m.n)}</span>
        <span class="text-xs text-ashy-blue">${escapeHtml(m.u)}</span>
        <span class="text-east-bay">Qty ${m.q}</span>
        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${m.ok ? TAG.g : TAG.a}">${m.ok ? 'Available' : 'Partial'}</span>
      </div>`).join('');
    $('#rBud').textContent = inr(r.budget);
    $('#rTim').textContent = r.timing;
    $('#rFul').textContent = r.svc;
    $('#rRx').textContent = r.rx;
    setFlex($('#rInfo'), r.rx === 'Pending Review');
    const act = $('#rAct');
    act.classList.toggle('hidden', !(canBid || canWd));
    act.textContent = canWd ? 'Withdraw' : 'Create Bid';
    act.classList.toggle('bg-strong-red', canWd);
    act.classList.toggle('bg-shazam-blue', !canWd);
    $('#rContact').onclick = tel;
    act.onclick = () => { closeM(); canWd ? openWithdraw() : startBid(); };
    openM('#mReq');
  }

  function totals() {
    let sub = 0;
    $$('#bRows input').forEach((i) => {
      const lt = (+i.value || 0) * cur.meds[i.dataset.i].q;
      sub += lt;
      $(`[data-lt="${i.dataset.i}"]`).textContent = inr(lt);
    });
    return { sub, tot: Math.max(0, sub - (+$('#bDisc').value || 0) + (+$('#bDel').value || 0)) };
  }

  function calc() {
    const t = totals();
    $('#bSub1').textContent = inr(t.sub);
    $('#bTot').textContent = inr(t.tot);
    $('#bExc').textContent = t.tot > cur.budget ? `Exceeds budget by ${inr(t.tot - cur.budget)}` : '';
  }

  function startBid() {
    const r = cur;
    step = 1;
    closeM();
    $('#bSub').textContent = `${r.id} · ${r.name}`;
    $('#bBud').textContent = inr(r.budget);
    $('#bRows').innerHTML = r.meds.map((m, i) => `<tr>
      <td class="py-2 px-2 text-dark-black">${escapeHtml(m.n)}</td>
      <td class="py-2 px-2 text-ashy-blue">${escapeHtml(m.u)}</td>
      <td class="py-2 px-2">${m.q}</td>
      <td class="py-2 px-2 text-right"><input type="number" min="0" value="${m.p}" data-i="${i}" class="w-20 px-2 py-1 text-sm text-right border border-kyc-medium-gray rounded-md focus:outline-none focus:border-shazam-blue"></td>
      <td class="py-2 px-2 text-right font-bold text-dark-black" data-lt="${i}"></td></tr>`).join('');
    $('#bDisc').value = 0;
    $('#bDel').value = r.svc === 'Home Delivery' ? 30 : 0;
    $('#bNote').value = '';
    $('#bConfirm').checked = false;
    const d = new Date(Date.now() + 30 * 60000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    $('#bValid').value = d.toISOString().slice(0, 16);
    calc();
    showStep();
    openM('#mBid');
  }

  function showStep() {
    $$('[data-step]').forEach((s) => s.classList.toggle('hidden', +s.dataset.step !== step));
    [...$('#bSteps').children].forEach((d, i) => {
      const on = i + 1 === step, badge = d.firstElementChild;
      d.classList.toggle('text-shazam-blue', on);
      d.classList.toggle('font-semibold', on);
      badge.classList.toggle('bg-alice-blue1', on);
      badge.classList.toggle('bg-white2', !on);
    });
    $('#bBack').textContent = step === 1 ? 'Cancel' : 'Back';
    $('#bNext').textContent = step === 3 ? 'Submit Bid' : 'Next';
    $('#bNext').disabled = false;
    if (step === 3) {
      const r = cur, t = totals();
      $('#vCust').textContent = r.name;
      $('#vId').textContent = r.id;
      $('#vFul').textContent = r.svc;
      $('#vDist').textContent = r.km + ' km away';
      $('#vMeds').innerHTML = r.meds.map((m) => `${escapeHtml(m.n)} × ${m.q}`).join('<br>');
      $('#vTot').textContent = inr(t.tot);
      $('#bNext').disabled = !$('#bConfirm').checked;
    }
  }

  $('#mBid').addEventListener('input', calc);
  $('#bConfirm').onchange = showStep;
  $('#bBack').onclick = () => (step === 1 ? closeM() : (step--, showStep()));
  $('#bNext').onclick = async () => {
    if (step < 3) { step++; showStep(); return; }
    const total = totals();
    $('#bNext').disabled = true;
    try {
      const data = await postApi({
        action: 'submit',
        order_id: cur.order_id,
        bid_amount: total.tot,
        delivery_time: 45,
        remarks: $('#bNote').value
      });
      REQUESTS = data.requests || REQUESTS;
      closeM();
      setTab('mine');
      render();
    } catch (error) {
      alert(error.message);
    } finally {
      $('#bNext').disabled = false;
    }
  };

  $('#wGo').onclick = async () => {
    const reason = document.querySelector('input[name="wr"]:checked')?.parentElement?.textContent?.trim() || '';
    $('#wGo').disabled = true;
    try {
      const data = await postApi({
        action: 'withdraw',
        bid_id: cur.bid_id,
        reason
      });
      REQUESTS = data.requests || REQUESTS;
      closeM();
      render();
    } catch (error) {
      alert(error.message);
    } finally {
      $('#wGo').disabled = false;
    }
  };

  loadInitialData();
  const requestedTab = new URLSearchParams(window.location.search).get('tab');
  setTab(requestedTab === 'auto' ? 'auto' : 'new');
  refreshData();
  window.setInterval(() => {
    if (!document.hidden) refreshData();
  }, 15000);
})();
