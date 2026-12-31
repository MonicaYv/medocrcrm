/**
 * Orders Module Workflow JavaScript
 * Handles all tabs, filters, search, metrics, popups, and order state transitions.
 */

(function () {
  'use strict';

  // Live records are loaded from the pharmacy orders API.

  // Deep clone initial state
  let ordersList = [];
  const localToday = new Date();
  const todayIso = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(localToday.getDate()).padStart(2, '0')}`;

  // State object
  const state = {
    currentTab: 'all',
    searchQuery: '',
    fulfilmentFilter: 'all',
    paymentFilter: 'all',
    prescriptionFilter: 'all',
    sortOrder: 'newest',
    needsAttentionOnly: false,
    dateRange: 'today',
    customFromDate: todayIso,
    customToDate: todayIso,
    currentPage: 1,
    rowsPerPage: 10,
    activeOrder: null,
    orderDetailsActiveTab: 'overview'
  };
  let autoRefreshHandle = null;
  let ordersLoadFailed = false;
  let ordersLoadPromise = null;
  let rxPreviousDateRange = null;

  function mapOrder(raw) {
    const avatarClasses = ['bg-blue-600', 'bg-emerald-600', 'bg-rose-500', 'bg-violet-600'];
    const statusClass = raw.tab === 'cancelled' ? 'bg-rose-100 text-rose-700 border-rose-200'
      : raw.tab === 'completed' ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
        : raw.tab === 'out_for_delivery' ? 'bg-purple-100 text-purple-700 border-purple-200'
          : raw.tab === 'packing' ? 'bg-blue-100 text-blue-700 border-blue-200'
            : 'bg-amber-100 text-amber-700 border-amber-200';
    return {
      ...raw,
      statusBadgeClass: statusClass,
      customer: { ...raw.customer, avatarBg: avatarClasses[raw.numericId % avatarClasses.length], avatarColor: 'text-white' },
      items: Array.isArray(raw.items) ? raw.items : [],
      dueSlotSub: '',
      orderDate: raw.orderDate || ''
    };
  }

  function dateForOrder(order) {
    return parseOrderDate(order.orderDate || order.dueSlot || '');
  }

  function displayDate(isoDate) {
    if (!isoDate) return '';
    const [year, month, day] = isoDate.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
      .format(new Date(year, month - 1, day));
  }

  function formatAmount(value) {
    const amount = Number(value);
    return Number.isFinite(amount)
      ? new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
      : '0.00';
  }

  function updateDateLabels() {
    const bounds = dateRangeBounds();
    let label = 'All dates';
    if (bounds && bounds[0] === bounds[1]) label = displayDate(bounds[0]);
    else if (bounds) label = `${displayDate(bounds[0])} - ${displayDate(bounds[1])}`;
    setTxt('selected-date-display', `Selected date : ${label}`);
    setTxt('metric-total-date', `Selected date : ${label}`);
  }

  function dateRangeBounds() {
    if (state.dateRange === 'all') return null;
    if (state.dateRange === 'custom') return [state.customFromDate, state.customToDate];
    const end = new Date(`${todayIso}T12:00:00`);
    const start = new Date(end);
    if (state.dateRange === 'yesterday') {
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
    } else if (state.dateRange === 'last7') {
      start.setDate(start.getDate() - 6);
    }
    const iso = value => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    return [iso(start), iso(end)];
  }

  function setActiveDatePill(range) {
    document.querySelectorAll('.date-filter-pill').forEach(pill => {
      const active = pill.dataset.range === range;
      pill.classList.toggle('bg-main-blue', active);
      pill.classList.toggle('text-white', active);
      pill.classList.toggle('border-transparent', active);
      pill.classList.toggle('bg-white', !active);
      pill.classList.toggle('text-darkk-gray', !active);
      pill.classList.toggle('border-header-2', !active);
      pill.classList.toggle('hover:bg-gray-50', !active);
    });
  }

  function loadOrders() {
    const root = document.getElementById('orders-page');
    if (!root) return;
    if (ordersLoadPromise) return ordersLoadPromise;

    const refreshButton = document.getElementById('btn-manual-refresh');
    const refreshIcon = refreshButton?.querySelector('.material-symbols-outlined');
    if (refreshButton) {
      refreshButton.disabled = true;
      refreshButton.setAttribute('aria-busy', 'true');
    }
    refreshIcon?.classList.add('animate-spin');

    ordersLoadPromise = (async () => {
      try {
        const response = await fetch(root.dataset.ordersApi, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        const data = await response.json();
        ordersList = (Array.isArray(data.orders) ? data.orders : []).map(mapOrder);
        ordersLoadFailed = false;
        updateCounts();
        renderOrdersTable();
      } catch (error) {
        console.error('Unable to load pharmacy orders', error);
        ordersList = [];
        ordersLoadFailed = true;
        updateCounts();
        renderOrdersTable();
      } finally {
        ordersLoadPromise = null;
        if (refreshButton) {
          refreshButton.disabled = false;
          refreshButton.removeAttribute('aria-busy');
        }
        refreshIcon?.classList.remove('animate-spin');
      }
    })();
    return ordersLoadPromise;
  }

  async function saveOrderStatus(order, action) {
    const root = document.getElementById('orders-page');
    if (!root || !order || !root.dataset.statusUrlTemplate) return false;
    const url = root.dataset.statusUrlTemplate.replace('/0/confirm/', `/${order.numericId}/${action}/`);
    const csrf = root.querySelector('input[name="csrfmiddlewaretoken"]')?.value || '';
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRFToken': decodeURIComponent(csrf) }
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${response.status})`);
      }
      await loadOrders();
      state.activeOrder = ordersList.find(item => item.numericId === order.numericId) || null;
      return true;
    } catch (error) {
      console.error('Unable to update pharmacy order', error);
      notify(error.message || 'Could not update this order. Refresh the page and try again.', 'error');
      return false;
    }
  }

  // Toast notification helper
  function notify(message, type = 'info') {
    if (window.toastr) {
      toastr.options = {
        closeButton: true,
        progressBar: true,
        positionClass: "toast-top-right",
        timeOut: "3500"
      };
      if (type === 'success') toastr.success(message);
      else if (type === 'warning') toastr.warning(message);
      else if (type === 'error') toastr.error(message);
      else toastr.info(message);
    } else {
      console.log(`[${type.toUpperCase()}] ${message}`);
    }
  }

  // Modal open / close helpers
  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) {
      el.classList.remove('hidden');
      el.classList.add('flex');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) {
      el.classList.add('hidden');
      el.classList.remove('flex');
      if (!document.querySelector('.orders-modal-overlay:not(.hidden)')) {
        document.body.style.overflow = '';
      }
    }
  }

  // Update counts on tabs and metric cards
  function updateCounts() {
    const bounds = dateRangeBounds();
    const periodOrders = bounds ? ordersList.filter(order => {
      const date = dateForOrder(order);
      return date && date >= bounds[0] && date <= bounds[1];
    }) : ordersList;
    const totalCount = periodOrders.length;
    const pendingCount = periodOrders.filter(o => o.tab === 'pending').length;
    const packingCount = periodOrders.filter(o => o.tab === 'packing').length;
    const readyCount = periodOrders.filter(o => o.tab === 'ready').length;
    const ofdCount = periodOrders.filter(o => o.tab === 'out_for_delivery').length;
    const completedCount = periodOrders.filter(o => o.tab === 'completed').length;
    const cancelledCount = periodOrders.filter(o => o.tab === 'cancelled').length;
    const attentionCount = periodOrders.filter(o => o.needsAttention).length;

    // Tabs counters
    setTxt('tab-count-all', totalCount);
    setTxt('tab-count-pending', pendingCount);
    setTxt('tab-count-packing', packingCount);
    setTxt('tab-count-ready', readyCount);
    setTxt('tab-count-out-for-delivery', ofdCount);
    setTxt('tab-count-completed', completedCount);
    setTxt('tab-count-cancelled', cancelledCount);
    setTxt('attention-count-badge', attentionCount);

    // Metric cards
    setTxt('metric-total-orders', totalCount);
    setTxt('metric-to-prepare', pendingCount + packingCount);
    setTxt('metric-to-prepare-sub', `${pendingCount} Pending â€¢ ${packingCount} Packing`);
    setTxt('metric-ready-handover', readyCount);
    const storePickupCount = periodOrders.filter(o => o.tab === 'ready' && o.fulfilment === 'Store Pickup').length;
    const courierPickupCount = readyCount - storePickupCount;
    setTxt('metric-ready-handover-sub', `${courierPickupCount} Courier Pickup â€¢ ${storePickupCount} Store Pickup`);
    setTxt('metric-ofd', ofdCount);
    const delayedCount = periodOrders.filter(o => o.tab === 'out_for_delivery' && (o.dueSlotSub || '').includes('late')).length;
    setTxt('metric-ofd-sub', delayedCount > 0 ? `${delayedCount} delivery running late` : 'All on schedule');
    setTxt('metric-completed', completedCount);
    const deliveredCount = periodOrders.filter(o => o.status === 'Delivered').length;
    const collectedCount = periodOrders.filter(o => o.status === 'Collected').length;
    setTxt('metric-completed-sub', `${deliveredCount} Delivered â€¢ ${collectedCount} Collected`);

    // Attention banner
    const bannerEl = document.getElementById('attention-banner');
    if (bannerEl) {
      if (attentionCount === 0) {
        bannerEl.classList.add('hidden');
      } else {
        bannerEl.classList.remove('hidden');
        setTxt('attention-banner-text', `${attentionCount} orders need attention`);
        const rxNeed = periodOrders.filter(o => o.needsAttention && o.attentionType === 'prescription').length;
        const stockNeed = periodOrders.filter(o => o.needsAttention && o.attentionType === 'stock').length;
        const delayNeed = periodOrders.filter(o => o.needsAttention && o.attentionType === 'delayed').length;
        setTxt('pill-rx-attention', `${rxNeed} prescription${rxNeed === 1 ? '' : 's'} to review`);
        setTxt('pill-stock-attention', `${stockNeed} stock shortage${stockNeed === 1 ? '' : 's'}`);
        setTxt('pill-delay-attention', `${delayNeed} delayed deliver${delayNeed === 1 ? 'y' : 'ies'}`);

        toggleDisplay('pill-rx-attention', rxNeed > 0);
        toggleDisplay('pill-stock-attention', stockNeed > 0);
        toggleDisplay('pill-delay-attention', delayNeed > 0);
      }
    }
    setTxt('orders-cancelled-note', `${cancelledCount} cancelled order${cancelledCount === 1 ? '' : 's'} in this period.`);
  }

  function setTxt(id, txt) {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function toggleDisplay(id, show) {
    const el = document.getElementById(id);
    if (el) {
      if (show) el.classList.remove('hidden');
      else el.classList.add('hidden');
    }
  }

  function parseOrderDate(value) {
    if (!value) return null;
    const text = String(value).trim();
    const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const dayFirstMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (dayFirstMatch) {
      return `${dayFirstMatch[3]}-${String(dayFirstMatch[2]).padStart(2, '0')}-${String(dayFirstMatch[1]).padStart(2, '0')}`;
    }
    const namedDate = text.match(/\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}/)?.[0];
    const parsed = new Date(namedDate || text);
    if (Number.isNaN(parsed.getTime())) return null;
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }

  function getOrderDate(order) {
    const activityDate = (order.activity || []).find((entry) => /order placed|order received/i.test(entry.title || ""))?.time;
    return parseOrderDate(order.orderDate || order.rxDetails?.date || activityDate || "");
  }

  // Filter & sort logic
  function getFilteredOrders() {
    const bounds = dateRangeBounds();
    return ordersList.filter(order => {
      if (bounds) {
        const date = dateForOrder(order);
        if (!date || date < bounds[0] || date > bounds[1]) return false;
      }

      // Tab filter
      if (state.currentTab !== 'all') {
        if (state.currentTab !== order.tab) return false;
      }

      // Attention only toggle
      if (state.needsAttentionOnly && !order.needsAttention) {
        return false;
      }

      // Fulfilment filter
      if (state.fulfilmentFilter !== 'all') {
        if (state.fulfilmentFilter === 'home' && order.fulfilment !== 'Home Delivery') return false;
        if (state.fulfilmentFilter === 'store' && order.fulfilment !== 'Store Pickup') return false;
      }

      // Payment filter
      if (state.paymentFilter !== 'all') {
        const method = String(order.paymentMethod || '').toLowerCase();
        const status = String(order.paymentStatus || '').toLowerCase();
        const isCod = method.includes('cod') || method.includes('cash on delivery') || status === 'cod';
        const isPaid = ['paid', 'success', 'completed', 'complete', 'captured', 'settled'].includes(status);
        const isPickup = method.includes('pickup') || status.includes('pay at pickup');
        const isPending = status === 'pending' || status === 'unpaid' || status === 'recorded';
        if (state.paymentFilter === 'paid' && !isPaid) return false;
        if (state.paymentFilter === 'cod' && !isCod) return false;
        if (state.paymentFilter === 'pickup' && !isPickup) return false;
        if (state.paymentFilter === 'pending' && !isPending) return false;
      }

      // Prescription filter
      if (state.prescriptionFilter !== 'all') {
        if (state.prescriptionFilter === 'verified' && order.prescriptionStatus !== 'Verified') return false;
        if (state.prescriptionFilter === 'pending' && order.prescriptionStatus !== 'Pending Review') return false;
        if (state.prescriptionFilter === 'not_required' && order.prescriptionStatus !== 'Not Required') return false;
      }

      // Search query filter (Order ID, customer, area, medicine)
      if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        const matchesId = order.id.toLowerCase().includes(q);
        const matchesCustomer = order.customer.name.toLowerCase().includes(q);
        const matchesArea = order.customer.area.toLowerCase().includes(q);
        const matchesMed = (order.items || []).some(item => String(item.name || '').toLowerCase().includes(q));
        const matchesSummary = order.medicinesSummary.toLowerCase().includes(q);
        if (!matchesId && !matchesCustomer && !matchesArea && !matchesMed && !matchesSummary) return false;
      }

      return true;
    }).sort((a, b) => {
      if (state.sortOrder === 'newest') return Date.parse(b.orderDate || 0) - Date.parse(a.orderDate || 0);
      if (state.sortOrder === 'oldest') return Date.parse(a.orderDate || 0) - Date.parse(b.orderDate || 0);
      if (state.sortOrder === 'amount_high') return b.amount - a.amount;
      if (state.sortOrder === 'amount_low') return a.amount - b.amount;
      return 0;
    });
  }

  // Render Table
  function renderOrdersTable() {
    const tableBody = document.getElementById('orders-table-body');
    const emptyState = document.getElementById('orders-empty-state');
    if (!tableBody) return;

    const filtered = getFilteredOrders();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.rowsPerPage));
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    if (state.currentPage < 1) state.currentPage = 1;

    const startIdx = (state.currentPage - 1) * state.rowsPerPage;
    const endIdx = Math.min(startIdx + state.rowsPerPage, total);
    const pageItems = filtered.slice(startIdx, endIdx);

    setTxt(
      'showing-orders-count',
      total === 0 ? 'Showing 0 of 0 orders' : `Showing ${startIdx + 1}â€“${endIdx} of ${total} orders`
    );
    setTxt('orders-page-indicator', `${state.currentPage}/${totalPages}`);

    const prevBtn = document.getElementById('orders-prev-page');
    const nextBtn = document.getElementById('orders-next-page');
    if (prevBtn) prevBtn.disabled = state.currentPage <= 1 || total === 0;
    if (nextBtn) nextBtn.disabled = state.currentPage >= totalPages || total === 0;

    if (total === 0) {
      tableBody.innerHTML = '';
      if (emptyState) {
        const [title, description] = emptyState.querySelectorAll('p');
        if (ordersLoadFailed || ordersList.length === 0) {
          if (title) title.textContent = 'No orders found';
          if (description) description.textContent = 'Orders will appear here when available.';
        } else {
          if (title) title.textContent = 'No matching orders found';
          if (description) description.textContent = 'Try clearing filters or search query to view all orders.';
        }
        emptyState.classList.remove('hidden');
      }
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    tableBody.innerHTML = pageItems.map(order => {
      // Prescription sub-tag styling
      let rxTagHtml = '';
      if (order.prescriptionStatus === 'Clarification Needed') {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-amber-600">Clarification Needed</span>`;
      } else if (order.prescriptionStatus === 'Pending Review') {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-amber-600">Pending Review</span>`;
      } else if (order.prescriptionStatus === 'Verified') {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-emerald-600">Verified</span>`;
      } else {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-gray-400">Not Required</span>`;
      }

      // Status badge styling
      let statusBadge = '';
      if (order.status === 'Cancelled') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-[#FFD7D7] text-[#FF383C] border border-[#FFD7D7]">${escapeHtml(order.status)}</span>`;
      } else if (order.status === 'Collected' || order.status === 'Delivered') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">${escapeHtml(order.status)}</span>`;
      } else if (order.status === 'Out for Delivery') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-purple-50 text-purple-700 border border-purple-200">${escapeHtml(order.status)}</span>`;
      } else if (order.status === 'Ready') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-cyan-50 text-cyan-700 border border-cyan-200">${escapeHtml(order.status)}</span>`;
      } else if (order.status === 'Packing') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(order.status)}</span>`;
      } else {
        // Pending
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-amber-50 text-amber-700 border border-amber-200">${escapeHtml(order.status)}</span>`;
      }

      // Actions column button
      let actionBtnHtml = '';
      if (order.status === 'Cancelled') {
        actionBtnHtml = `<button type="button" class="action-view-cancellation px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition cursor-pointer" data-id="${order.id}">View Cancellation</button>`;
      } else if (order.status === 'Collected' || order.status === 'Delivered') {
        actionBtnHtml = `<button type="button" class="action-view-invoice px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition cursor-pointer" data-id="${order.id}">View Invoice</button>`;
      } else if (order.status === 'Out for Delivery') {
        actionBtnHtml = `<button type="button" class="action-track-delivery px-3 py-1.5 text-sm font-medium text-purple-700 bg-white border border-purple-300 rounded-md hover:bg-purple-50 transition cursor-pointer" data-id="${order.id}">Track Delivery</button>`;
      } else if (order.status === 'Ready') {
        if (order.fulfilment === 'Store Pickup') {
          actionBtnHtml = `<button type="button" class="action-confirm-pickup px-3 py-1.5 text-sm font-medium text-cyan-700 bg-white border border-cyan-300 rounded-md hover:bg-cyan-50 transition cursor-pointer" data-id="${order.id}">Confirm Pickup</button>`;
        } else {
          actionBtnHtml = `<button type="button" class="action-dispatch-order px-3 py-1.5 text-sm font-medium text-main-blue bg-white border border-blue-300 rounded-md hover:bg-blue-50 transition cursor-pointer" data-id="${order.id}">Dispatch Order</button>`;
        }
      } else if (order.status === 'Packing') {
        actionBtnHtml = `<button type="button" class="action-mark-ready px-3 py-1.5 text-sm font-medium text-main-blue bg-white border border-blue-300 rounded-md hover:bg-blue-50 transition cursor-pointer" data-id="${order.id}">Mark Ready</button>`;
      } else {
        // Pending actions
        if (order.attentionType === 'prescription') {
          actionBtnHtml = `<button type="button" class="action-review-rx px-3 py-1.5 text-sm font-medium text-amber-700 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 transition cursor-pointer" data-id="${order.id}">Review Prescription</button>`;
        } else {
          actionBtnHtml = `<button type="button" class="action-start-packing px-3 py-1.5 text-sm font-medium text-main-blue bg-white border border-blue-300 rounded-md hover:bg-blue-50 transition cursor-pointer" data-id="${order.id}">Start Packing</button>`;
        }
      }

      return `
        <tr class="hover:bg-slate-50/70 border-b border-white2 transition">
          <!-- ORDER ID -->
          <td class="py-3.5 pl-6 pr-4">
            <button type="button" class="hover:underline font-bold text-main-blue cursor-pointer action-open-details heading-14" data-id="${order.id}">
              ${escapeHtml(order.id)}
            </button>
          </td>

          <!-- CUSTOMER -->
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-full ${order.customer.avatarBg} ${order.customer.avatarColor} flex items-center justify-center font-bold text-sm shrink-0">
                ${escapeHtml(order.customer.avatar)}
              </div>
              <div class="min-w-0">
                <p class="text-blackk-darkk heading-14 font-bold leading-tight truncate">${escapeHtml(order.customer.name)}</p>
                <p class="heading-12 text-darkk-gray font-normal leading-tight">${escapeHtml(order.customer.area)}</p>
              </div>
            </div>
          </td>

          <!-- MEDICINES -->
          <td class="py-3.5 px-4">
            <div>
              <div class="flex flex-col items-center heading-12">
                <p class="font-medium text-blackk-dark leading-tight whitespace-nowrap">${escapeHtml(order.medicinesSummary)}</p>
                <span class="text-[14px] text-darkk-gray whitespace-nowrap">${order.medicinesCount} product${order.medicinesCount > 1 ? 's' : ''}</span>
                ${rxTagHtml}
              </div>
            </div>
          </td>

          <!-- FULFILMENT -->
          <td class="py-3.5 px-4">
            <span class="text-sm font-medium whitespace-nowrap ${order.fulfilment === 'Home Delivery' ? 'text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded' : 'text-blue-700 bg-blue-50 px-2 py-0.5 rounded'}">
              ${escapeHtml(order.fulfilment)}
            </span>
          </td>

          <!-- DUE/SLOT -->
          <td class="py-3.5 px-4">
            <div class="flex flex-col items-center">
              <p class="heading-14 font-normal text-blackk-dark whitespace-nowrap">${escapeHtml(order.dueSlot)}</p>
              ${order.dueSlotSub ? `<p class="text-[14px] ${order.dueSlotSubClass || 'text-gray-500'}">${escapeHtml(order.dueSlotSub)}</p>` : ''}
            </div>
          </td>

          <!-- AMOUNT -->
          <td class="py-3.5 px-4 font-semibold text-blackk-dark text-center">
            ${formatAmount(order.amount)}
          </td>

          <!-- PAYMENT -->
          <td class="py-3.5 px-4">
            <div class="flex flex-col items-center">
              <p class="heading-14 font-medium text-gray-800 whitespace-nowrap">${escapeHtml(order.paymentStatus)}</p>
              <p class="heading-12 text-darkk-gray whitespace-nowrap">${escapeHtml(order.paymentMethod)}</p>
            </div>
          </td>

          <!-- STATUS -->
          <td class="py-3.5 px-4">
            <div class="flex items-center justify-center whitespace-nowrap">
            ${statusBadge}
            </div>
          </td>

          <!-- ACTIONS -->
          <td class="py-3.5 px-4">
            <div class="flex items-center justify-center gap-2">
              <button type="button" class="flex items-center justify-center text-darkk-gray transition cursor-pointer action-open-details" title="View Details" data-id="${order.id}">
                <span class="material-symbols-outlined text-[17px]">visibility</span>
              </button>
              ${actionBtnHtml}
              <button type="button" class="w-7 h-7 rounded-full hover:bg-slim-gray4 flex items-center justify-center text-darkk-gray cursor-pointer action-more-menu-btn" data-id="${order.id}" aria-haspopup="menu" aria-expanded="false">
                <span class="material-symbols-outlined text-[18px]">more_vert</span>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Populate Order Details Modal
  function populateOrderDetails(order) {
    state.activeOrder = order;

    // Header info
    setTxt('modal-order-title', 'Order Details');
    setTxt('modal-order-subtitle', `${order.id} Created ${displayDate(dateForOrder(order))}`);

    // Status badge
    const badgeEl = document.getElementById('modal-order-status-badge');
    if (badgeEl) {
      badgeEl.className = `px-2.5 py-0.5 rounded-full heading-12 font-semibold border ${order.statusBadgeClass}`;
      badgeEl.textContent = order.status;
    }

    // Tab 1: Overview
    const avatarEl = document.getElementById('details-customer-avatar');
    if (avatarEl) {
      avatarEl.className = `w-12 h-12 rounded-full ${order.customer.avatarBg} ${order.customer.avatarColor} flex items-center justify-center font-bold heading-16 shrink-0`;
      avatarEl.textContent = order.customer.avatar;
    }
    setTxt('details-customer-name', order.customer.name);
    setTxt('details-customer-id', order.customer.id || order.id);
    setTxt('details-customer-meta', `${order.customer.age} / ${order.customer.gender}`);
    setTxt('details-customer-phone', order.customer.phone);
    setTxt('details-customer-address', order.customer.address);
    setTxt('details-order-slot', order.dueSlot);
    const fulfilmentEl = document.getElementById('details-fulfilment-badge');
    if (fulfilmentEl) {
      fulfilmentEl.textContent = order.fulfilment;
      fulfilmentEl.className = order.fulfilment === 'Home Delivery'
        ? 'inline-flex items-center px-3 py-1 rounded-full heading-12 font-semibold bg-mint-cream text-dark-green'
        : 'inline-flex items-center px-3 py-1 rounded-full heading-12 font-semibold bg-alice-blue text-main-blue';
    }

    // Items table in Overview
    const itemsTableBody = document.getElementById('details-items-tbody');
    if (itemsTableBody) {
      itemsTableBody.innerHTML = order.items.map(item => `
        <tr class="heading-14">
          <td class="py-3 px-3 font-bold text-dark-black">${escapeHtml(item.name)}</td>
          <td class="py-3 px-3 font-medium text-ashy-blue text-center">${item.qty}</td>
          <td class="py-3 px-3 font-semibold text-dark-black text-center">${formatAmount(item.unitPrice)}</td>
          <td class="py-3 px-3 font-semibold text-dark-black text-right">${formatAmount(item.total)}</td>
        </tr>
      `).join('');
    }
    setTxt('details-items-subtotal', formatAmount(order.paymentDetails?.subtotal ?? order.amount));
    setTxt('details-items-total', formatAmount(order.amount));

    const notesEl = document.getElementById('details-internal-notes');
    if (notesEl) {
      notesEl.value = order.internalNotes || '';
    }

    // Contextual status pills + View Inventory button in Overview
    const contextualBox = document.getElementById('details-contextual-actions');
    if (contextualBox) {
      const rxLabel = order.prescriptionStatus || (order.attentionType === 'prescription' ? 'Awaiting Upload' : 'OTC Verified');
      const rxPillClass = rxLabel === 'Verified' || rxLabel === 'OTC Verified'
        ? 'bg-mint-cream text-dark-green'
        : 'bg-light-red text-dark-red';
      const stockLabel = order.attentionType === 'stock' ? 'Low stock alert' : 'Stock availability not linked';
      const stockPillClass = order.attentionType === 'stock'
        ? 'bg-light-border-orange text-dark-orange'
        : 'bg-white2 text-dark-black';

      contextualBox.innerHTML = `
        <span class="px-3 py-1 rounded-full heading-12 font-semibold ${rxPillClass}">${rxLabel}</span>
        <span class="px-3 py-1 rounded-full heading-12 font-semibold ${stockPillClass}">${stockLabel}</span>
        <button type="button" class="px-4 py-1.5 rounded-lg border border-popup-border2 bg-white heading-12 font-semibold text-ashy-blue hover:bg-slim-gray4 transition cursor-pointer action-view-inventory" data-id="${order.id}">
          View inventory
        </button>
      `;
    }

    // Contextual primary button in Footer
    const footerActionsBox = document.getElementById('details-footer-actions');
    if (footerActionsBox) {
      if (order.status === 'Cancelled') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-view-cancellation" data-id="${order.id}">
            View Cancellation
          </button>
        `;
      } else if (order.status === 'Completed' || order.status === 'Delivered' || order.status === 'Collected') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-view-invoice" data-id="${order.id}">
            View Invoice
          </button>
        `;
      } else if (order.status === 'Out for Delivery') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-track-delivery" data-id="${order.id}">
            Track Live Delivery
          </button>
        `;
      } else if (order.status === 'Ready') {
        if (order.fulfilment === 'Store Pickup') {
          footerActionsBox.innerHTML = `
            <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-confirm-pickup" data-id="${order.id}">
              Confirm Store Pickup
            </button>
          `;
        } else {
          footerActionsBox.innerHTML = `
            <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-dispatch-order" data-id="${order.id}">
              Dispatch Order
            </button>
          `;
        }
      } else if (order.status === 'Packing') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-mark-ready" data-id="${order.id}">
            Mark ready
          </button>
        `;
      } else if (order.attentionType === 'prescription' || (order.prescriptionStatus && order.prescriptionStatus !== 'Verified' && order.prescriptionStatus !== 'Not Required')) {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-review-rx" data-id="${order.id}">
            Review Prescription
          </button>
        `;
      } else {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-start-packing" data-id="${order.id}">
            Start Packing
          </button>
        `;
      }
    }

    // Tab 2: Prescription
    const rxCard = document.getElementById('details-rx-card');
    if (rxCard) {
      if (order.rxDetails) {
        rxCard.innerHTML = `
          <div class="border border-popup-border3 rounded-2xl p-4 bg-slim-white3">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-popup-border3 bg-alice-blue text-main-blue">
                  <span class="material-symbols-outlined !text-[20px]">description</span>
                </span>
                <div>
                  <p class="font-bold heading-14 text-dark-black">${escapeHtml(order.rxDetails.fileName)}</p>
                  <p class="heading-12 text-ashy-blue mt-0.5">${escapeHtml(order.rxDetails.doctor)} â€¢ Reg: ${escapeHtml(order.rxDetails.regNo)}</p>
                  <p class="heading-12 text-grayish-blue-slate mt-0.5">Uploaded on ${escapeHtml(order.rxDetails.date)}</p>
                </div>
              </div>
              <span class="px-2.5 py-0.5 rounded-full heading-12 font-semibold ${order.prescriptionBadgeClass}">
                ${order.prescriptionStatus}
              </span>
            </div>
            ${order.rxDetails.notes ? `<p class="heading-12 text-dark-orange bg-light-border-orange p-3 rounded-xl mt-3 border border-border-orange"><span class="font-semibold">Note:</span> ${escapeHtml(order.rxDetails.notes)}</p>` : ''}
            <div class="flex flex-wrap items-center gap-2.5 mt-4">
              <button type="button" class="h-9 px-4 heading-12 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 shadow-blue-box cursor-pointer action-review-rx" data-id="${order.id}">
                Review Prescription
              </button>
              <button type="button" class="h-9 px-4 heading-12 font-semibold text-ashy-blue bg-white border border-popup-border2 rounded-lg hover:bg-slim-gray4 cursor-pointer action-view-full-rx" data-id="${order.id}">
                View Full Rx
              </button>
            </div>
          </div>
        `;
      } else {
        rxCard.innerHTML = `
          <div class="border border-dashed border-popup-border2 rounded-2xl p-6 text-center text-ashy-blue bg-slim-white3">
            <span class="material-symbols-outlined text-[36px] text-grayish-blue-slate">healing</span>
            <p class="heading-14 mt-1">${order.prescriptionStatus === 'Not Required' ? 'Prescription is not required for these items.' : 'Prescription details are not available for this order.'}</p>
          </div>
        `;
      }
    }

    // Tab 3: Payment
    setTxt('details-pay-subtotal', formatAmount(order.paymentDetails?.subtotal ?? order.amount));
    setTxt('details-pay-delivery', order.paymentDetails?.delivery ? formatAmount(order.paymentDetails.delivery) : 'Free');
    setTxt('details-pay-tax', formatAmount(order.paymentDetails?.tax ?? 0));
    setTxt('details-pay-total', formatAmount(order.amount));
    setTxt('details-pay-status', order.paymentDetails?.status || order.paymentStatus);
    setTxt('details-pay-method', order.paymentDetails?.method || order.paymentMethod);
    setTxt('details-pay-txnid', order.paymentDetails?.transactionId || 'N/A');

    // Tab 4: Activity
    const activityList = document.getElementById('details-activity-list');
    if (activityList) {
      if (order.activity && order.activity.length > 0) {
        activityList.innerHTML = order.activity.map((act, idx) => {
          let dotColor = 'bg-main-blue';
          if (act.status === 'warning') dotColor = 'bg-orange-dark';
          if (act.status === 'cancelled') dotColor = 'bg-dark-red';
          if (act.status === 'completed') dotColor = 'bg-dark-green';

          return `
            <div class="relative pl-6 pb-5 last:pb-0">
              ${idx < order.activity.length - 1 ? '<div class="absolute left-2.5 top-3 -bottom-1 w-0.5 bg-popup-border3"></div>' : ''}
              <div class="absolute left-1 top-1.5 w-3.5 h-3.5 rounded-full ${dotColor} ring-4 ring-white"></div>
              <p class="heading-14 font-semibold text-dark-black">${escapeHtml(act.title)}</p>
              <p class="heading-12 text-ashy-blue mt-0.5">${escapeHtml(act.time)}</p>
            </div>
          `;
        }).join('');
      } else {
        activityList.innerHTML = `<p class="heading-14 text-ashy-blue">No activity recorded yet.</p>`;
      }
    }

    // Reset sub-tab to Overview
    switchOrderDetailsTab('overview');
    openModal('modal-order-details');
  }

  // Sub-tab switching inside Order Details
  function switchOrderDetailsTab(tabName) {
    state.orderDetailsActiveTab = tabName;
    ['overview', 'prescription', 'payment', 'activity'].forEach(t => {
      const btn = document.getElementById(`tab-btn-${t}`);
      const content = document.getElementById(`tab-content-${t}`);
      if (btn) {
        if (t === tabName) {
          btn.className = "py-2.5 px-1 border-b-2 border-main-blue font-semibold text-main-blue heading-14 whitespace-nowrap cursor-pointer";
        } else {
          btn.className = "py-2.5 px-1 border-b-2 border-transparent font-medium text-ashy-blue hover:text-dark-black heading-14 whitespace-nowrap cursor-pointer";
        }
      }
      if (content) {
        if (t === tabName) content.classList.remove('hidden');
        else content.classList.add('hidden');
      }
    });
  }

  // Review Prescription Popup
  function openReviewPrescriptionPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('rx-popup-subtitle', `${order.id} - ${order.customer.name}`);
    setTxt('rx-popup-doctor', order.rxDetails?.doctor || "Doctor details not provided");
    setTxt('rx-popup-hospital', order.rxDetails?.hospital || "Facility details not provided");
    setTxt('rx-popup-reg', order.rxDetails?.regNo || "Registration details not provided");
    setTxt('rx-popup-date', order.rxDetails?.date || displayDate(dateForOrder(order)));
    setTxt('rx-popup-patient', order.customer.name);
    const status = order.prescriptionStatus || order.rxDetails?.status || "Pending Review";
    const statusBadge = document.getElementById('rx-popup-status');
    if (statusBadge) {
      statusBadge.textContent = status;
      statusBadge.className = `px-2.5 py-0.5 rounded-full heading-12 font-semibold ${
        status === 'Verified'
          ? 'bg-mint-cream text-dark-green'
          : 'bg-light-border-orange text-dark-orange'
      }`;
    }

    const prescriptionItems = document.getElementById('rx-popup-items');
    if (prescriptionItems) {
      prescriptionItems.replaceChildren();
      const items = order.rxDetails?.itemsList || order.items?.map(item => `${item.name} - ${item.qty}`) || [];
      const displayedItems = items.length > 0 ? items : ["Prescription details unavailable."];
      displayedItems.forEach((item, index) => {
        const itemElement = document.createElement('p');
        itemElement.textContent = `${index + 1}. ${item}`;
        prescriptionItems.appendChild(itemElement);
      });
    }

    // Reset checkboxes
    const c1 = document.getElementById('rx-check-1');
    const c2 = document.getElementById('rx-check-2');
    const c3 = document.getElementById('rx-check-3');
    const c4 = document.getElementById('rx-check-4');
    if (c1) c1.checked = true;
    if (c2) c2.checked = true;
    if (c3) c3.checked = true;
    if (c4) c4.checked = true;

    const notesInput = document.getElementById('rx-notes-input');
    if (notesInput) notesInput.value = '';

    openModal('modal-review-prescription');
  }

  // Prepare Order (Packing) Popup
  function openPrepareOrderPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('prepare-popup-subtitle', `${order.id} Â· ${order.customer.name.toUpperCase()}`);

    const tbody = document.getElementById('prepare-items-tbody');
    if (tbody) {
      tbody.innerHTML = order.items.map((item, idx) => `
        <tr class="text-sm">
          <td class="py-4 px-4 heading-14 font-semibold text-dark-black max-w-[140px]">${escapeHtml(item.name)}</td>
          <td class="py-4 px-3 heading-12 font-medium text-ashy-blue whitespace-nowrap">${item.qty}</td>
          <td class="py-4 px-3 heading-12 font-medium text-ashy-blue whitespace-nowrap">${item.batch || item.expiry ? [item.batch, item.expiry].filter(Boolean).join(' / ') : 'Not recorded'}</td>
          <td class="py-4 px-3 heading-12 font-medium text-dark-black whitespace-nowrap">${item.available || 'Not linked'}</td>
          <td class="py-4 px-3 text-center">
            <input type="number" min="0" id="prepare-item-packed-${idx}" value="${item.qty}" class="w-20 h-9 rounded-lg border border-popup-border2 bg-white px-2.5 text-center heading-14 font-medium text-dark-black focus:outline-none focus:border-main-blue">
          </td>
          <td class="py-4 px-4 text-center">
            <label class="inline-flex items-center justify-center cursor-pointer">
              <input type="checkbox" id="prepare-item-check-${idx}" class="peer sr-only">
              <span class="flex h-6 w-6 items-center justify-center rounded-md border border-popup-border2 bg-white text-transparent transition-colors peer-checked:border-main-blue peer-checked:bg-main-blue peer-checked:text-white">
                <span class="material-symbols-outlined !text-[15px] leading-none font-bold">check</span>
              </span>
            </label>
          </td>
        </tr>
      `).join('');
    }

    ['prepare-check-items', 'prepare-check-sealed', 'prepare-check-invoice'].forEach(id => {
      const cb = document.getElementById(id);
      if (cb) cb.checked = false;
    });

    openModal('modal-prepare-order');
  }

  // Dispatch Order Popup
  function openDispatchPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('dispatch-popup-subtitle', `${order.id} - ${order.customer.name}`);
    const d = order.dispatchDetails || {
      assignedCourier: "Not assigned",
      riderName: "Not assigned",
      riderPhone: "Not provided",
      trackingId: "Not available"
    };

    setTxt('dispatch-courier-name', d.assignedCourier);
    setTxt('dispatch-rider-name', d.riderName);
    setTxt('dispatch-rider-phone', d.riderPhone);
    setTxt('dispatch-tracking-id', d.trackingId);

    const c1 = document.getElementById('dispatch-check-1');
    const c2 = document.getElementById('dispatch-check-2');
    if (c1) c1.checked = true;
    if (c2) c2.checked = true;

    openModal('modal-dispatch-order');
  }

  // Confirm Store Pickup Popup
  function openConfirmPickupPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('pickup-popup-subtitle', `${order.id} - ${order.customer.name}`);
    setTxt('pickup-popup-customer', order.customer.name);
    setTxt('pickup-popup-amount', formatAmount(order.amount));
    setTxt('pickup-popup-slot', order.dueSlot);

    const otpInput = document.getElementById('pickup-otp-input');
    if (otpInput) otpInput.value = order.pickupCode || '';

    const verifyCheck = document.getElementById('pickup-verify-check');
    if (verifyCheck) verifyCheck.checked = true;

    openModal('modal-confirm-pickup');
  }

  // Track Delivery Popup
  function openTrackDeliveryPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('track-popup-subtitle', `${order.id} - ${order.customer.name}`);
    const d = order.deliveryDetails || {
      partner: "Not assigned",
      rider: "Not assigned",
      phone: "Not provided",
      status: order.status,
      eta: "Not available",
      destination: order.customer.address
    };

    setTxt('track-partner', d.partner);
    setTxt('track-rider', d.rider);
    setTxt('track-status-pill', d.status);
    setTxt('track-destination', d.destination || order.customer.address);

    openModal('modal-track-delivery');
  }

  // Invoice Preview Popup
  async function openInvoicePopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;
    const root = document.getElementById('orders-page');
    const url = root?.dataset.invoiceUrlTemplate.replace('/0/', `/${order.numericId}/`);
    let invoice;
    try {
      const response = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      invoice = await response.json();
    } catch (error) {
      console.error('Unable to load order invoice', error);
      notify('Invoice details could not be loaded.', 'error');
      return;
    }

    const subtotal = Number(invoice.subtotal || 0);
    const total = Number(invoice.total || 0);
    const gst = Number(invoice.gst_amount || 0);
    setTxt('invoice-no', invoice.invoice_no || `INV/ORD/${order.numericId}`);
    setTxt('invoice-date', invoice.invoice_date || '');
    setTxt('invoice-customer-name', invoice.client?.name || order.customer.name);
    setTxt('invoice-customer-address', invoice.client?.address || order.customer.address);

    const tbody = document.getElementById('invoice-items-tbody');
    if (tbody) {
      tbody.innerHTML = (invoice.items || []).map(item => `
        <tr class="heading-14">
          <td class="py-2.5 px-3 font-bold text-dark-black">${escapeHtml(item.description || '')}</td>
          <td class="py-2.5 px-3 text-ashy-blue">${item.hsn || ''}</td>
          <td class="py-2.5 px-3 text-popup-label">${item.quantity || 0}</td>
          <td class="py-2.5 px-3 text-popup-label">${formatAmount(item.rate ?? 0)}</td>
          <td class="py-2.5 px-3 text-right font-semibold text-dark-black">${formatAmount(item.amount ?? 0)}</td>
        </tr>
      `).join('');
    }

    setTxt('invoice-subtotal', formatAmount(subtotal));
    setTxt('invoice-cgst', formatAmount(gst / 2));
    setTxt('invoice-sgst', formatAmount(gst / 2));
    setTxt('invoice-grand-total', formatAmount(total));

    openModal('modal-invoice-preview');
  }

  // Order Inventory Popup
  function openInventoryPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('inventory-popup-subtitle', `${order.id} - ${order.medicinesSummary}`);

    const tbody = document.getElementById('inventory-items-tbody');
    if (tbody) {
      tbody.innerHTML = order.items.map(item => `
        <tr class="heading-14">
          <td class="py-3 px-3 font-bold text-dark-black">${escapeHtml(item.name)}</td>
          <td class="py-3 px-3 text-ashy-blue">${escapeHtml(item.batch || 'Not recorded')}</td>
          <td class="py-3 px-3 text-ashy-blue">${escapeHtml(item.expiry || 'Not recorded')}</td>
          <td class="py-3 px-3 text-dark-black font-semibold">${item.qty}</td>
          <td class="py-3 px-3 text-ashy-blue font-semibold">${item.stockLeft !== undefined ? item.stockLeft + ' in stock' : 'Not linked'}</td>
        </tr>
      `).join('');
    }

    openModal('modal-order-inventory');
  }

  // Cancellation Details Popup
  function openCancellationPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('cancel-popup-subtitle', `${order.id} - ${order.customer.name}`);
    const cd = order.cancellationDetails || {};

    setTxt('cancel-popup-time', cd.cancelledAt);
    setTxt('cancel-popup-by', cd.cancelledBy);
    setTxt('cancel-popup-reason', cd.reason);
    setTxt('cancel-popup-refund', cd.refundStatus);

    openModal('modal-cancellation-details');
  }

  // Export to CSV function
  function exportOrdersCsv() {
    const scopeRadio = document.querySelector('input[name="export_scope"]:checked');
    const isFilteredOnly = scopeRadio && scopeRadio.value === 'filtered';
    const listToExport = isFilteredOnly ? getFilteredOrders() : ordersList;

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Order ID,Customer,Area,Medicines,Fulfilment,Due Slot,Amount,Payment Status,Payment Method,Status\n";

    listToExport.forEach(o => {
      const row = [
        `"${o.id}"`,
        `"${o.customer.name}"`,
        `"${o.customer.area}"`,
        `"${o.medicinesSummary.replace(/"/g, '""')}"`,
        `"${o.fulfilment}"`,
        `"${o.dueSlot}"`,
        `"${o.amount}"`,
        `"${o.paymentStatus}"`,
        `"${o.paymentMethod}"`,
        `"${o.status}"`
      ].join(",");
      csvContent += row + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `medoc_orders_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    closeModal('modal-export');
    notify(`Export completed: ${listToExport.length} orders downloaded as CSV.`, 'success');
  }

  // Bind Events
  function initEvents() {
    // Tab switching
    document.querySelectorAll('.order-tab-btn').forEach(btn => {
      btn.addEventListener('click', function () {
        const tab = this.getAttribute('data-tab');
        state.currentTab = tab;
        state.currentPage = 1;

        document.querySelectorAll('.order-tab-btn').forEach(b => {
          b.classList.remove('border-main-blue', 'text-main-blue', 'font-semibold');
          b.classList.add('border-transparent', 'text-darkk-gray', 'font-semibold');
        });

        this.classList.remove('border-transparent', 'text-darkk-gray', 'font-semibold');
        this.classList.add('border-main-blue', 'text-main-blue', 'font-semibold');

        renderOrdersTable();
      });
    });

    // Needs Attention Toggle
    const attentionToggle = document.getElementById('needs-attention-toggle');
    if (attentionToggle) {
      attentionToggle.addEventListener('change', function () {
        state.needsAttentionOnly = this.checked;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    // Attention Banner "Review Orders" link
    const reviewOrdersLink = document.getElementById('btn-review-orders');
    if (reviewOrdersLink) {
      reviewOrdersLink.addEventListener('click', function () {
        state.needsAttentionOnly = true;
        state.currentPage = 1;
        if (attentionToggle) attentionToggle.checked = true;
        renderOrdersTable();
      });
    }

    // Search Input
    const searchInput = document.getElementById('orders-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.searchQuery = this.value.trim();
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    // Filter Dropdowns (Custom Select Sync)
    function syncOrderCustomSelect(selectEl) {
      if (!selectEl) return;
      const wrap = selectEl.closest('[data-order-select]');
      if (!wrap) return;
      const trigger = wrap.querySelector('[data-order-select-trigger]');
      const labelEl = wrap.querySelector('[data-order-select-label]');
      const menu = wrap.querySelector('[data-order-select-menu]');
      if (!trigger || !labelEl || !menu) return;

      const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
      labelEl.textContent = selectedOpt ? selectedOpt.textContent : '';

      menu.innerHTML = '';
      Array.from(selectEl.options).forEach(opt => {
        const isSelected = opt.value === selectEl.value;
        const item = document.createElement('button');
        item.type = 'button';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        item.dataset.value = opt.value;
        item.className =
          'w-full flex items-center justify-between gap-2 px-4 py-2 text-left heading-14 transition-colors cursor-pointer ' +
          (isSelected
            ? 'bg-alice-blue font-semibold text-main-blue'
            : 'font-medium text-dark-black hover:bg-alice-blue');

        const textSpan = document.createElement('span');
        textSpan.className = 'truncate';
        textSpan.textContent = opt.textContent;
        item.appendChild(textSpan);

        if (isSelected) {
          const checkIcon = document.createElement('span');
          checkIcon.className = 'material-symbols-outlined !text-[16px] shrink-0 text-main-blue';
          checkIcon.textContent = 'check';
          item.appendChild(checkIcon);
        }

        menu.appendChild(item);
      });
    }

    function syncAllOrderCustomSelects() {
      document.querySelectorAll('[data-order-select] select').forEach(syncOrderCustomSelect);
    }

    function closeAllOrderCustomSelects(exceptWrap) {
      document.querySelectorAll('[data-order-select]').forEach(wrap => {
        if (exceptWrap && wrap === exceptWrap) return;
        const menu = wrap.querySelector('[data-order-select-menu]');
        const trigger = wrap.querySelector('[data-order-select-trigger]');
        const arrow = wrap.querySelector('[data-order-select-arrow]');
        if (menu) menu.classList.add('hidden');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        if (arrow) arrow.classList.remove('rotate-180');
      });
    }

    document.querySelectorAll('[data-order-select]').forEach(wrap => {
      const selectEl = wrap.querySelector('select');
      const trigger = wrap.querySelector('[data-order-select-trigger]');
      const menu = wrap.querySelector('[data-order-select-menu]');
      const arrow = wrap.querySelector('[data-order-select-arrow]');
      if (!selectEl || !trigger || !menu) return;

      syncOrderCustomSelect(selectEl);

      selectEl.addEventListener('change', () => syncOrderCustomSelect(selectEl));

      trigger.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const willOpen = menu.classList.contains('hidden');
        closeAllOrderCustomSelects(wrap);
        menu.classList.toggle('hidden', !willOpen);
        trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (arrow) arrow.classList.toggle('rotate-180', willOpen);
      });

      menu.addEventListener('click', e => {
        const optBtn = e.target.closest('[role="option"]');
        if (!optBtn) return;
        e.preventDefault();
        e.stopPropagation();
        selectEl.value = optBtn.dataset.value || '';
        syncOrderCustomSelect(selectEl);
        closeAllOrderCustomSelects();
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });

    document.addEventListener('click', e => {
      if (!e.target.closest('[data-order-select]')) {
        closeAllOrderCustomSelects();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeAllOrderCustomSelects();
    });

    const filterFulfilment = document.getElementById('filter-fulfilment');
    if (filterFulfilment) {
      filterFulfilment.addEventListener('change', function () {
        state.fulfilmentFilter = this.value;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    const filterPayment = document.getElementById('filter-payment');
    if (filterPayment) {
      filterPayment.addEventListener('change', function () {
        state.paymentFilter = this.value;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    const filterPrescription = document.getElementById('filter-prescription');
    const rxFilterButton = document.getElementById('btn-rx-filter');
    const setRxFilterButtonActive = active => {
      if (!rxFilterButton) return;
      rxFilterButton.setAttribute('aria-pressed', String(active));
      rxFilterButton.classList.toggle('bg-main-blue', active);
      rxFilterButton.classList.toggle('text-white', active);
      rxFilterButton.classList.toggle('bg-alice-blue', !active);
      rxFilterButton.classList.toggle('text-main-blue', !active);
    };
    if (filterPrescription) {
      filterPrescription.addEventListener('change', function () {
        state.prescriptionFilter = this.value;
        if (this.value !== 'pending') rxPreviousDateRange = null;
        setRxFilterButtonActive(this.value === 'pending');
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    rxFilterButton?.addEventListener('click', () => {
      if (!filterPrescription) return;
      const disabling = state.prescriptionFilter === 'pending';
      if (disabling) {
        filterPrescription.value = 'all';
        if (rxPreviousDateRange) {
          state.dateRange = rxPreviousDateRange;
          rxPreviousDateRange = null;
          setActiveDatePill(state.dateRange);
          updateDateLabels();
        }
      } else {
        rxPreviousDateRange = state.dateRange;
        state.dateRange = 'all';
        setActiveDatePill('all');
        updateDateLabels();
        filterPrescription.value = 'pending';
      }
      filterPrescription.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const filterSort = document.getElementById('filter-sort');
    if (filterSort) {
      filterSort.addEventListener('change', function () {
        state.sortOrder = this.value;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    // Pagination Controls
    const rowsPerPageSelect = document.getElementById('orders-rows-per-page');
    if (rowsPerPageSelect) {
      rowsPerPageSelect.addEventListener('change', function () {
        state.rowsPerPage = parseInt(this.value, 10) || 10;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    const prevPageBtn = document.getElementById('orders-prev-page');
    if (prevPageBtn) {
      prevPageBtn.addEventListener('click', function () {
        if (state.currentPage > 1) {
          state.currentPage -= 1;
          renderOrdersTable();
        }
      });
    }

    const nextPageBtn = document.getElementById('orders-next-page');
    if (nextPageBtn) {
      nextPageBtn.addEventListener('click', function () {
        const totalPages = Math.max(1, Math.ceil(getFilteredOrders().length / state.rowsPerPage));
        if (state.currentPage < totalPages) {
          state.currentPage += 1;
          renderOrdersTable();
        }
      });
    }

    // Reset Filters
    const btnResetFilters = document.getElementById('btn-reset-filters');
    if (btnResetFilters) {
      btnResetFilters.addEventListener('click', function () {
        state.searchQuery = '';
        state.fulfilmentFilter = 'all';
        state.paymentFilter = 'all';
        state.prescriptionFilter = 'all';
        state.sortOrder = 'newest';
        state.needsAttentionOnly = false;
        state.currentTab = 'all';
        state.dateRange = 'today';
        rxPreviousDateRange = null;
        state.customFromDate = todayIso;
        state.customToDate = todayIso;
        state.currentPage = 1;

        if (searchInput) searchInput.value = '';
        if (filterFulfilment) filterFulfilment.value = 'all';
        if (filterPayment) filterPayment.value = 'all';
        if (filterPrescription) filterPrescription.value = 'all';
        setRxFilterButtonActive(false);
        if (filterSort) filterSort.value = 'newest';
        if (attentionToggle) attentionToggle.checked = false;
        document.querySelectorAll('.order-tab-btn').forEach(button => {
          const active = button.dataset.tab === 'all';
          button.classList.toggle('border-main-blue', active);
          button.classList.toggle('text-main-blue', active);
          button.classList.toggle('border-transparent', !active);
          button.classList.toggle('text-darkk-gray', !active);
        });

        syncAllOrderCustomSelects();
        setActiveDatePill('today');
        updateDateLabels();
        updateCounts();
        renderOrdersTable();
        notify('Filters reset to default.', 'info');
      });
    }

    // Date Range Pills
    document.querySelectorAll('.date-filter-pill').forEach(pill => {
      pill.addEventListener('click', function () {
        const range = this.getAttribute('data-range');

        if (range === 'custom') {
          const fromInput = document.getElementById('custom-from-date');
          const toInput = document.getElementById('custom-to-date');
          if (fromInput) fromInput.value = state.customFromDate;
          if (toInput) toInput.value = state.customToDate;
          if (fromInput && toInput) {
            fromInput.max = toInput.value;
            toInput.min = fromInput.value;
          }
          openModal('modal-custom-date');
          return;
        }

        state.dateRange = range;
        rxPreviousDateRange = null;
        setActiveDatePill(range);

        state.currentPage = 1;
        updateDateLabels();
        updateCounts();
        renderOrdersTable();
        notify(`Date range changed to ${this.textContent.trim()}`, 'info');
      });
    });

    document.querySelectorAll('[data-open-date-picker]').forEach(button => {
      button.addEventListener('click', function () {
        const input = document.getElementById(this.dataset.openDatePicker);
        if (!input) return;
        if (typeof input.showPicker === 'function') {
          try { input.showPicker(); } catch (_) { input.focus(); input.click(); }
        } else {
          input.focus();
          input.click();
        }
      });
    });

    const customFromInput = document.getElementById('custom-from-date');
    const customToInput = document.getElementById('custom-to-date');
    if (customFromInput && customToInput) {
      customFromInput.addEventListener('change', function () {
        customToInput.min = this.value;
        if (customToInput.value && customToInput.value < this.value) customToInput.value = this.value;
      });
      customToInput.addEventListener('change', function () {
        customFromInput.max = this.value;
        if (customFromInput.value && customFromInput.value > this.value) customFromInput.value = this.value;
      });
    }

    // Custom Date Apply Button
    const btnApplyCustomDate = document.getElementById('btn-apply-custom-date');
    if (btnApplyCustomDate) {
      btnApplyCustomDate.addEventListener('click', function () {
        const fromVal = customFromInput?.value || '';
        const toVal = customToInput?.value || '';
        if (!fromVal || !toVal) {
          notify('Select both a start date and an end date.', 'warning');
          return;
        }
        if (fromVal > toVal) {
          notify('The start date must be on or before the end date.', 'warning');
          return;
        }

        state.dateRange = 'custom';
        rxPreviousDateRange = null;
        state.customFromDate = fromVal;
        state.customToDate = toVal;
        setActiveDatePill('custom');

        state.currentPage = 1;
        updateDateLabels();
        updateCounts();
        renderOrdersTable();
        closeModal('modal-custom-date');
        notify(`Custom date filter applied: ${displayDate(fromVal)} to ${displayDate(toVal)}`, 'success');
      });
    }

  // Top-right Three Dots Menu
const moreToggle = document.getElementById('orders-more-toggle');
const moreMenu = document.getElementById('orders-more-menu');
const moreWrapper = document.getElementById('orders-more-wrapper');

if (moreToggle && moreMenu && moreWrapper) {

    moreToggle.addEventListener('click', function (e) {
        e.stopPropagation();

        const isHidden = moreMenu.classList.contains('hidden');
        moreMenu.classList.toggle('hidden');

        moreToggle.setAttribute('aria-expanded', String(isHidden));
    });

    moreMenu.addEventListener('click', function (e) {
        const actionBtn = e.target.closest('[data-orders-action]');
        if (!actionBtn) return;

        const action = actionBtn.dataset.ordersAction;

        moreMenu.classList.add('hidden');
        moreToggle.setAttribute('aria-expanded', 'false');

        if (action === 'refresh') {
            loadOrders();
        }

        if (action === 'print') {
            window.print();
        }
    });

    document.addEventListener('click', async function (e) {
        if (!moreWrapper.contains(e.target)) {
            moreMenu.classList.add('hidden');
            moreToggle.setAttribute('aria-expanded', 'false');
        }
    });
}

    function updateExportSummaryCount() {
      const filteredCount = getFilteredOrders().length;
      const totalCount = ordersList.length;
      const scopeRadio = document.querySelector('input[name="export_scope"]:checked');
      const isFiltered = !scopeRadio || scopeRadio.value === 'filtered';
      const selectedCount = isFiltered ? filteredCount : totalCount;
      setTxt('export-filtered-count-badge', `${filteredCount} orders`);
      setTxt('export-all-orders-title', `All ${totalCount} orders`);
      setTxt('export-all-count-badge', `${totalCount} total`);
      setTxt('export-summary-count', `${selectedCount} orders selected`);
    }

    // Export button (opens Export modal)
    document.querySelectorAll('.btn-open-export').forEach(btn => {
      btn.addEventListener('click', function () {
        updateExportSummaryCount();
        openModal('modal-export');
      });
    });

    document.querySelectorAll('input[name="export_scope"]').forEach(radio => {
      radio.addEventListener('change', updateExportSummaryCount);
    });
  

    // Confirm Export CSV
    const btnConfirmExport = document.getElementById('btn-confirm-export');
    if (btnConfirmExport) {
      btnConfirmExport.addEventListener('click', exportOrdersCsv);
    }

    // Order Details sub-tabs
    ['overview', 'prescription', 'payment', 'activity'].forEach(t => {
      const btn = document.getElementById(`tab-btn-${t}`);
      if (btn) {
        btn.addEventListener('click', () => switchOrderDetailsTab(t));
      }
    });

    const detailsNotesInput = document.getElementById('details-internal-notes');
    if (detailsNotesInput) {
      detailsNotesInput.addEventListener('input', () => {
        if (state.activeOrder) {
          state.activeOrder.internalNotes = detailsNotesInput.value;
        }
      });
    }

    const actionMenu = document.getElementById('orders-action-menu');
    let activeMoreMenuTrigger = null;

    function closeOrdersActionMenu() {
      if (actionMenu) {
        actionMenu.classList.add('hidden');
      }
      if (activeMoreMenuTrigger) {
        activeMoreMenuTrigger.setAttribute('aria-expanded', 'false');
        activeMoreMenuTrigger = null;
      }
    }

    window.addEventListener('scroll', closeOrdersActionMenu, true);
    window.addEventListener('resize', closeOrdersActionMenu);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeOrdersActionMenu();
    });

    // Delegated actions on document for dynamically rendered rows
    document.addEventListener('click', async function (e) {
      const target = e.target;
      // Three-dot menu toggle (fixed-positioned so table overflow never clips it)
      const moreMenuBtn = target.closest('.action-more-menu-btn');

      if (moreMenuBtn && actionMenu) {
        e.stopPropagation();

        const isSameTrigger = activeMoreMenuTrigger === moreMenuBtn && !actionMenu.classList.contains('hidden');
        closeOrdersActionMenu();
        if (isSameTrigger) return;

        const orderId = moreMenuBtn.getAttribute('data-id') || '';
        actionMenu.querySelectorAll('[data-id]').forEach(btn => {
          btn.setAttribute('data-id', orderId);
        });

        actionMenu.style.top = '0px';
        actionMenu.style.left = '0px';
        actionMenu.classList.remove('hidden');

        const originRect = actionMenu.getBoundingClientRect();
        actionMenu.style.top = '100px';
        actionMenu.style.left = '100px';
        const probeRect = actionMenu.getBoundingClientRect();
        const scaleX = (probeRect.left - originRect.left) / 100 || 1;
        const scaleY = (probeRect.top - originRect.top) / 100 || 1;
        const menuWidth = probeRect.width || 176;
        const menuHeight = probeRect.height || 132;
        const rect = moreMenuBtn.getBoundingClientRect();

        let top = rect.bottom + 6;
        if (top + menuHeight + 8 > window.innerHeight) {
          top = Math.max(8, rect.top - menuHeight - 6);
        }
        const left = Math.max(
          8,
          Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth)
        );

        actionMenu.style.top = `${(top - originRect.top) / scaleY}px`;
        actionMenu.style.left = `${(left - originRect.left) / scaleX}px`;
        moreMenuBtn.setAttribute('aria-expanded', 'true');
        activeMoreMenuTrigger = moreMenuBtn;
        return;
      }

      // Close three-dot menu when clicking outside or selecting a menu item
      closeOrdersActionMenu();

      // Close modal by clicking X or [data-close-modal]
      const closeBtn = target.closest('[data-close-modal]');
      if (closeBtn) {
        const modalId = closeBtn.getAttribute('data-close-modal');
        closeModal(modalId);
        return;
      }

      // Close modal on backdrop click
      if (target.classList.contains('orders-modal-overlay')) {
        target.classList.add('hidden');
        target.classList.remove('flex');
        if (!document.querySelector('.orders-modal-overlay:not(.hidden)')) {
          document.body.style.overflow = '';
        }
        return;
      }

      // View details click
      const viewDetailsBtn = target.closest('.action-open-details');
      if (viewDetailsBtn) {
        const orderId = viewDetailsBtn.getAttribute('data-id');
        const order = ordersList.find(o => o.id === orderId);
        if (order) populateOrderDetails(order);
        return;
      }

      // Review Prescription click
      const reviewRxBtn = target.closest('.action-review-rx');
      if (reviewRxBtn) {
        const orderId = reviewRxBtn.getAttribute('data-id');
        openReviewPrescriptionPopup(orderId);
        return;
      }

      const fullRxBtn = target.closest('.action-view-full-rx');
      if (fullRxBtn) {
        const order = ordersList.find(o => o.id === fullRxBtn.getAttribute('data-id'));
        const prescription = order?.prescriptionData;
        if (typeof prescription !== 'string' || !/^(https?:\/\/|\/)/i.test(prescription.trim())) {
          notify('A prescription file preview is not available for this order.', 'warning');
          return;
        }
        try {
          const url = new URL(prescription.trim(), window.location.origin);
          if (url.protocol !== 'http:' && url.protocol !== 'https:') {
            notify('This prescription file cannot be opened from the orders page.', 'warning');
            return;
          }
          window.open(url.href, '_blank', 'noopener,noreferrer');
        } catch (error) {
          console.error('Unable to open prescription file', error);
          notify('This prescription file cannot be opened from the orders page.', 'warning');
        }
        return;
      }

      // Start Packing click
      const startPackingBtn = target.closest('.action-start-packing');
      if (startPackingBtn) {
        const orderId = startPackingBtn.getAttribute('data-id');
        openPrepareOrderPopup(orderId);
        return;
      }

      // Mark Ready / Prepare Order click
      const markReadyBtn = target.closest('.action-mark-ready');
      if (markReadyBtn) {
        const orderId = markReadyBtn.getAttribute('data-id');
        openPrepareOrderPopup(orderId);
        return;
      }

      // Dispatch Order click
      const dispatchBtn = target.closest('.action-dispatch-order');
      if (dispatchBtn) {
        const orderId = dispatchBtn.getAttribute('data-id');
        openDispatchPopup(orderId);
        return;
      }

      // Confirm Store Pickup click
      const confirmPickupBtn = target.closest('.action-confirm-pickup');
      if (confirmPickupBtn) {
        const orderId = confirmPickupBtn.getAttribute('data-id');
        openConfirmPickupPopup(orderId);
        return;
      }

      // Track Delivery click
      const trackDeliveryBtn = target.closest('.action-track-delivery');
      if (trackDeliveryBtn) {
        const orderId = trackDeliveryBtn.getAttribute('data-id');
        openTrackDeliveryPopup(orderId);
        return;
      }

      // View Invoice click
      const viewInvoiceBtn = target.closest('.action-view-invoice');
      if (viewInvoiceBtn) {
        const orderId = viewInvoiceBtn.getAttribute('data-id');
        openInvoicePopup(orderId);
        return;
      }

      // View Inventory click
      const viewInventoryBtn = target.closest('.action-view-inventory');
      if (viewInventoryBtn) {
        const orderId = viewInventoryBtn.getAttribute('data-id');
        openInventoryPopup(orderId);
        return;
      }

      // View Cancellation click
      const viewCancelBtn = target.closest('.action-view-cancellation');
      if (viewCancelBtn) {
        const orderId = viewCancelBtn.getAttribute('data-id');
        openCancellationPopup(orderId);
        return;
      }

      // Quick actions
      const callCustomerBtn = target.closest('.action-contact-customer');
      if (callCustomerBtn) {
        const orderId = callCustomerBtn.getAttribute('data-id');
        const order = ordersList.find(o => o.id === orderId);
        if (order) notify(`Connecting call to ${order.customer.name} (${order.customer.phone})...`, 'info');
        return;
      }

      const quickPrintBtn = target.closest('.action-quick-print');
      if (quickPrintBtn) {
        const orderId = quickPrintBtn.getAttribute('data-id');
        notify(`Printing packing slip for ${orderId}...`, 'info');
        window.print();
        return;
      }
    });

    // Workflow actions inside Popups

    // 1. Approve Prescription
    const btnApproveRx = document.getElementById('btn-approve-rx');
    if (btnApproveRx) {
      btnApproveRx.addEventListener('click', function () {
        if (!state.activeOrder) return;
        const order = state.activeOrder;
        closeModal('modal-review-prescription');
        openPrepareOrderPopup(order.id);
        notify('Prescription accepted. Complete the packing checklist to move the order to Ready.', 'success');
      });
    }

    // 2. Reject Prescription
    const btnRejectRx = document.getElementById('btn-reject-rx');
    if (btnRejectRx) {
      btnRejectRx.addEventListener('click', async function () {
        if (!state.activeOrder) return;
        const order = state.activeOrder;
        if (!window.confirm('Rejecting this prescription will cancel the order. Continue?')) return;
        if (await saveOrderStatus(order, 'cancel')) {
          closeModal('modal-review-prescription');
          closeModal('modal-order-details');
          notify(`Order ${order.id} cancelled after prescription rejection.`, 'success');
        }
      });
    }

    // 3. Complete Packing & Mark Ready
    const btnCompletePacking = document.getElementById('btn-complete-packing');
    if (btnCompletePacking) {
      btnCompletePacking.addEventListener('click', async function () {
        if (!state.activeOrder) return;
        const order = state.activeOrder;
        const checks = [
          'prepare-check-items',
          'prepare-check-sealed',
          'prepare-check-invoice',
          ...order.items.map((_, index) => `prepare-item-check-${index}`)
        ];
        if (checks.some(id => !document.getElementById(id)?.checked)) {
          notify('Complete every packing checklist item before marking the order ready.', 'warning');
          return;
        }
        const quantitiesMatch = order.items.every((item, index) => {
          const input = document.getElementById(`prepare-item-packed-${index}`);
          return input && Number(input.value) === Number(item.qty);
        });
        if (!quantitiesMatch) {
          notify('Packed quantities must match the requested quantities.', 'warning');
          return;
        }
        if (await saveOrderStatus(order, 'confirm')) {
          closeModal('modal-prepare-order');
          closeModal('modal-order-details');
          notify(`Order ${order.id} packed and marked Ready for handover.`, 'success');
        }
      });
    }

    // 5. Confirm Dispatch
    const btnConfirmDispatch = document.getElementById('btn-confirm-dispatch');
    if (btnConfirmDispatch) {
      btnConfirmDispatch.addEventListener('click', async function () {
        if (!state.activeOrder) return;
        const order = state.activeOrder;
        if (await saveOrderStatus(order, 'ship')) {
          closeModal('modal-dispatch-order');
          closeModal('modal-order-details');
          notify(`Order ${order.id} marked out for delivery.`, 'success');
        }
      });
    }

    // 6. Complete Store Pickup Handover
    const btnHandoverPickup = document.getElementById('btn-handover-pickup');
    if (btnHandoverPickup) {
      btnHandoverPickup.addEventListener('click', async function () {
        if (!state.activeOrder) return;
        const order = state.activeOrder;
        if (await saveOrderStatus(order, 'complete')) {
          closeModal('modal-confirm-pickup');
          closeModal('modal-order-details');
          notify(`Order ${order.id} marked delivered.`, 'success');
        }
      });
    }

    // 8. Print Invoice button
    const btnPrintInvoice = document.getElementById('btn-print-invoice');
    if (btnPrintInvoice) {
      btnPrintInvoice.addEventListener('click', function () {
        window.print();
      });
    }

    // 9. Download Invoice PDF button
    const btnDownloadInvoicePdf = document.getElementById('btn-download-invoice-pdf');
    if (btnDownloadInvoicePdf) {
      btnDownloadInvoicePdf.addEventListener('click', () => window.print());
    }

    const manualRefresh = document.getElementById('btn-manual-refresh');
    const autoRefresh = document.getElementById('auto-refresh-toggle');
    const setAutoRefresh = () => {
      if (autoRefreshHandle) window.clearInterval(autoRefreshHandle);
      autoRefreshHandle = autoRefresh?.checked ? window.setInterval(loadOrders, 30000) : null;
    };
    manualRefresh?.addEventListener('click', () => loadOrders());
    autoRefresh?.addEventListener('change', setAutoRefresh);
    setAutoRefresh();

    // Escape key listener to close modals
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        document.querySelectorAll('.orders-modal-overlay:not(.hidden)').forEach(modal => {
          modal.classList.add('hidden');
          modal.classList.remove('flex');
        });
        document.body.style.overflow = '';
      }
    });
  }

  // Initial initialization
  document.addEventListener('DOMContentLoaded', function () {
    initEvents();
    updateDateLabels();
    loadOrders();
  });

})();
