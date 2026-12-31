(function () {
  const tabs = document.querySelectorAll('[data-tab]');
  const panels = document.querySelectorAll('[data-panel]');
  const panelNames = ['points', 'history', 'rewards', 'claimed', 'coupons'];

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      const active = panelNames[Number(tab.dataset.tab)] || 'points';
      panels.forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== active));
      // data-crumb overrides the tab name (Figma shows "Create Coupon" for My Coupons)
      document.getElementById('crumb').textContent = tab.dataset.crumb || tab.textContent.trim();
    });
  });

  // Breadcrumb: "Rewards" goes back to the Points tab
  document.getElementById('crumbHome').addEventListener('click', () => tabs[0].click());

  // Table search: Points History, Rewards Claimed and My Coupons
  ['history', 'claimed', 'coupons'].forEach((name) => {
    const search = document.getElementById(`${name}Search`);
    const empty = document.getElementById(`${name}Empty`);
    const body = document.getElementById(`${name}Body`);

    search.addEventListener('input', () => {
      const query = search.value.trim().toLowerCase();
      let visible = 0;
      body.querySelectorAll('[data-row]').forEach((row) => {
        const match = row.textContent.toLowerCase().includes(query);
        row.classList.toggle('hidden', !match);
        if (match) visible += 1;
      });
      empty.classList.toggle('hidden', visible > 0);
    });
  });

  // Table sort
  const sortKey = (row, column) => {
    const text = row.cells[column].textContent.trim();
    const date = text.match(/^(\d{2})\/(\d{2})\/(\d{2}),(\d{2}):(\d{2})$/);
    return date ? date[3] + date[2] + date[1] + date[4] + date[5] : text.toLowerCase();
  };

  document.querySelectorAll('[data-sort]').forEach((button) => {
    let direction = 1;
    button.addEventListener('click', () => {
      const column = Number(button.dataset.sort);
      const body = button.closest('table').tBodies[0];
      Array.from(body.querySelectorAll('[data-row]'))
        .sort((a, b) => direction * sortKey(a, column).localeCompare(sortKey(b, column)))
        .forEach((row) => body.appendChild(row));
      direction *= -1;
    });
  });

  // All Rewards: search and copy code
  const couponSearch = document.getElementById('rewardsSearch');
  const coupons = document.querySelectorAll('[data-coupon]');

  couponSearch.addEventListener('input', () => {
    const query = couponSearch.value.trim().toLowerCase();
    let visible = 0;
    coupons.forEach((coupon) => {
      const match = coupon.textContent.toLowerCase().includes(query);
      coupon.classList.toggle('hidden', !match);
      if (match) visible += 1;
    });
    document.getElementById('rewardsEmpty').classList.toggle('hidden', visible > 0);
  });

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const label = button.querySelector('[data-label]');
      const originalLabel = label.textContent;
      const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content
        || document.querySelector('[name="csrfmiddlewaretoken"]')?.value
        || '';
      button.disabled = true;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(button.dataset.copy);
        } else {
          const field = document.createElement('textarea');
          field.value = button.dataset.copy;
          field.setAttribute('readonly', '');
          field.className = 'fixed opacity-0';
          document.body.appendChild(field);
          field.select();
          const copied = document.execCommand('copy');
          field.remove();
          if (!copied) throw new Error('Could not copy the coupon code.');
        }

        if (button.dataset.copyId && button.dataset.copyUrl) {
          const response = await fetch(button.dataset.copyUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
            body: JSON.stringify({ coupon_id: button.dataset.copyId }),
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Could not update the copy count.');
          document.querySelectorAll(`.rw-copy-count[data-coupon-id="${result.coupon_id}"]`)
            .forEach((count) => { count.textContent = result.copy_count; });
          document.querySelectorAll(`.rw-progress[data-coupon-id="${result.coupon_id}"]`)
            .forEach((bar) => { bar.value = result.copy_count; });
        }

        label.textContent = 'Copied';
        if (window.toastr) window.toastr.success('Coupon code copied.');
        else if (typeof window.showToaster === 'function') window.showToaster('success', 'Coupon code copied.');
      } catch (error) {
        label.textContent = originalLabel;
        if (window.toastr) window.toastr.error(error.message || 'Could not copy the coupon code.');
        else if (typeof window.showToaster === 'function') window.showToaster('error', error.message || 'Could not copy the coupon code.');
      } finally {
        button.disabled = false;
      }
      setTimeout(() => { label.textContent = originalLabel; }, 1500);
    });
  });

  // Popups
  document.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', () => document.getElementById(button.dataset.open).showModal());
  });
  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });

  // Edit Coupon: fill the popup from the clicked row
  const editForm = document.getElementById('editForm');
  document.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = button.closest('tr');
      const [name, code, discount, created, expiry, redeems, status] =
        Array.from(row.cells, (cell) => cell.textContent.trim());
      const [used, limit] = redeems.split('/').map((part) => part.trim());
      const values = { coupon_id: row.dataset.id, name, code, discount, created, expiry, limit, status };
      Object.entries(values).forEach(([field, value]) => { editForm.elements[field].value = value; });
      editForm.elements.limit.min = Math.max(Number(used), 1);
      document.getElementById('usedCount').textContent = used;
      document.getElementById('editModal').showModal();
    });
  });

  // Create Coupon form
  const form = document.getElementById('couponForm');
  const types = form.querySelectorAll('[data-type]');
  const discount = document.getElementById('discountValue');

  const applyType = () => {
    const percentage = types[0].checked;
    document.getElementById('discountUnit').textContent = percentage ? '%' : '₹';
    if (percentage) discount.max = 100;
    else discount.removeAttribute('max');
  };

  types.forEach((box) => {
    box.addEventListener('change', () => {
      // Exactly one type stays selected
      types.forEach((other) => { other.checked = other === box; });
      applyType();
    });
  });

  const parseDate = (value) => {
    const parts = value.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
    if (!parts) return null;
    const date = new Date(2000 + Number(parts[3]), Number(parts[2]) - 1, Number(parts[1]));
    return date.getDate() === Number(parts[1]) && date.getMonth() === Number(parts[2]) - 1 ? date : null;
  };

  const [start, end] = form.querySelectorAll('[data-date]');
  const checkDates = () => {
    [start, end].forEach((input) => {
      input.setCustomValidity(input.value && !parseDate(input.value) ? 'Enter a valid date as DD/MM/YY' : '');
    });
    const from = parseDate(start.value);
    const to = parseDate(end.value);
    if (from && to && to < from) end.setCustomValidity('End date must be on or after the start date');
  };

  [start, end].forEach((input) => {
    input.addEventListener('input', () => {
      const digits = input.value.replace(/\D/g, '').slice(0, 6);
      input.value = digits.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');
      checkDates();
    });

    const picker = input.parentElement.querySelector('[data-picker]');
    input.parentElement.querySelector('[data-open-picker]').addEventListener('click', () => picker.showPicker());
    picker.addEventListener('change', () => {
      if (!picker.value) return;
      const [year, month, day] = picker.value.split('-');
      input.value = `${day}/${month}/${year.slice(2)}`;
      checkDates();
    });
  });

  form.addEventListener('reset', () => {
    setTimeout(() => { applyType(); checkDates(); });
  });

  const canvas = document.getElementById('pointsChart');
  if (!canvas || typeof Chart === 'undefined') return;

  // Sample values read from the Figma chart. Replace with backend data.
  const series = [
    { label: 'Referral', color: '#007BFF', data: [615, 385, 580, 690, 800, 415, 120, 535] },
    { label: 'Bookings', color: '#007BFF', data: [595, 690, 325, 310, 200, 575, 160, 710] },
    { label: 'Donation', color: '#28A745', data: [445, 90, 500, 395, 600, 265, 360, 615] },
  ];

  Chart.defaults.font.family = 'Nunito, sans-serif';
  Chart.defaults.font.size = 14;

  new Chart(canvas, {
    type: 'line',
    data: {
      labels: [0, 1, 2, 3, 4, 5, 6, 7],
      datasets: series.map((s) => ({
        label: s.label,
        data: s.data,
        borderColor: s.color,
        borderWidth: 2,
        pointRadius: 5,
        pointBackgroundColor: '#FFFFFF',
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#1F1F1F' } },
        y: { min: 0, max: 800, ticks: { stepSize: 200, color: '#1F1F1F' } },
      },
    },
  });
})();

// Load after rewards.js: chart legend, chart axes and the 1 Month / 1 Year filter menu
(function () {
  const page = document.querySelector('.rw-page');
  if (!page) return;

  const canvas = document.getElementById('pointsChart');
  const getChart = () => window.Chart && canvas && Chart.getChart(canvas);

  // Legend: blue square, blue dot, label. Clicking an item shows or hides its line.
  page.querySelectorAll('[data-panel="points"] .flex-wrap > span').forEach((item, index) => {
    const square = document.createElement('span');
    square.className = 'size-[18px] mr-3 rounded-[2px] bg-[#007BFF]';
    item.prepend(square);
    item.classList.add('cursor-pointer', 'select-none');
    item.setAttribute('role', 'button');
    item.setAttribute('aria-pressed', 'true');
    item.tabIndex = 0;
    const toggle = () => {
      const chart = getChart();
      if (!chart) return;
      const show = !chart.isDatasetVisible(index);
      chart.setDatasetVisibility(index, show);
      chart.update();
      item.setAttribute('aria-pressed', String(show));
      item.classList.toggle('opacity-40', !show);
    };
    item.addEventListener('click', toggle);
    item.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      toggle();
    });
  });

  // Chart axes as in Figma: x ticks and numbers sit apart from the vertical grid lines
  const chart = getChart();
  if (chart) {
    Chart.register({
      id: 'figmaXAxis',
      afterDraw(c) {
        if (c.canvas !== canvas) return;
        const { ctx, chartArea: { left, right, bottom }, data: { labels } } = c;
        const start = left + Math.min(55, (right - left) / 20);
        const step = (right - start) / (labels.length - 1);
        ctx.save();
        ctx.strokeStyle = ctx.fillStyle = '#1F1F1F';
        ctx.lineWidth = 1;
        ctx.font = '14px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        labels.forEach((label, i) => {
          const x = start + i * step;
          ctx.beginPath();
          ctx.moveTo(x, bottom + 2);
          ctx.lineTo(x, bottom + 10);
          ctx.stroke();
          ctx.fillText(label, Math.min(x, c.width - 5), bottom + 22);
        });
        ctx.restore();
      },
    });

    const { x, y } = chart.options.scales;
    x.ticks.color = 'transparent'; // keeps the space; numbers are drawn above
    x.ticks.padding = 14;
    x.grid = { color: '#D9D9D9', drawTicks: false };
    x.border = { color: '#8A8A8A' };
    y.grid = { color: '#D9D9D9', tickColor: '#1F1F1F', tickLength: 8 };
    y.border = { color: '#8A8A8A' };
    chart.options.clip = false;
    chart.options.layout = { padding: { top: 6, right: 6 } };
    chart.update();
  }

  // const menu = document.createElement('div');
  // menu.className = 'rw-menu hidden';
  // menu.setAttribute('role', 'menu');
  // [['1 Month', 1], ['1 Year', 12]].forEach(([label, months]) => {
  //   const option = document.createElement('button');
  //   option.type = 'button';
  //   option.textContent = label;
  //   option.dataset.months = months;
  //   option.setAttribute('role', 'menuitemradio');
  //   menu.appendChild(option);
  // });
  // page.appendChild(menu);

  // // Table rows are filtered by the date in the first column (DD/MM/YY)
  // const applyRange = (panel) => {
  //   const name = panel.dataset.panel;
  //   const months = Number(panel.dataset.months || 0);
  //   const body = document.getElementById(`${name}Body`);
  //   if (name !== 'history' && name !== 'claimed') {
  //     // Chart, totals and coupons need backend data: listen for this event
  //     document.dispatchEvent(new CustomEvent('rewards:filter', { detail: { panel: name, months } }));
  //     return;
  //   }
  //   const from = new Date();
  //   from.setMonth(from.getMonth() - months);
  //   body.querySelectorAll('[data-row]').forEach((row) => {
  //     const [, d, m, y] = row.cells[0].textContent.match(/(\d{2})\/(\d{2})\/(\d{2})/) || [];
  //     row.classList.toggle('rw-out', Boolean(months && y && new Date(2000 + +y, m - 1, +d) < from));
  //   });
  //   const visible = body.querySelector('[data-row]:not(.hidden):not(.rw-out)');
  //   document.getElementById(`${name}Empty`).classList.toggle('hidden', Boolean(visible));
  // };

  // let activePanel = null;
  // const close = () => menu.classList.add('hidden');

  // page.querySelectorAll('button[aria-label="Filter"]').forEach((button) => {
  //   button.addEventListener('click', (event) => {
  //     event.stopPropagation();
  //     activePanel = button.closest('[data-panel]');
  //     const box = button.getBoundingClientRect();
  //     menu.style.top = `${box.bottom + 4}px`;
  //     menu.style.left = `${Math.max(8, box.right - 140)}px`;
  //     [...menu.children].forEach((o) => o.setAttribute('aria-checked', String(o.dataset.months === activePanel.dataset.months)));
  //     menu.classList.remove('hidden');
  //   });
  // });

  // menu.addEventListener('click', (event) => {
  //   const option = event.target.closest('[data-months]');
  //   if (!option || !activePanel) return;
  //   // Picking the selected option again clears the filter
  //   activePanel.dataset.months = activePanel.dataset.months === option.dataset.months ? '' : option.dataset.months;
  //   applyRange(activePanel);
  // });

  // // Keep the empty message right when searching with a date filter on
  // ['history', 'claimed'].forEach((name) => {
  //   const search = document.getElementById(`${name}Search`);
  //   search.addEventListener('input', () => applyRange(search.closest('[data-panel]')));
  // });

  // document.addEventListener('click', close);
  // document.addEventListener('scroll', close, true);
  // document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
})();