(function () {
  const tabs = document.querySelectorAll('[data-tab]');
  const panels = document.querySelectorAll('[data-panel]');
  const panelNames = ['points', 'history', 'rewards', 'claimed', 'coupons'];

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      const active = panelNames[Number(tab.dataset.tab)] || 'points';
      panels.forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== active));
      document.getElementById('crumb').textContent = tab.textContent.trim();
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
          field.style.position = 'fixed';
          field.style.opacity = '0';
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

  // Colours come from the theme in style.css
  const theme = getComputedStyle(document.documentElement);
  const color = (name) => theme.getPropertyValue(`--color-${name}`).trim();

  // Sample values read from the Figma chart. Replace with backend data.
  const series = [
    { label: 'Referral', color: color('primary-color'), data: [615, 385, 590, 695, 805, 420, 120, 540] },
    { label: 'Bookings', color: color('dodger-blue'), data: [600, 695, 325, 310, 200, 585, 160, 725] },
    { label: 'Donation', color: color('green'), data: [450, 90, 510, 400, 615, 270, 365, 630] },
  ];

  Chart.defaults.font.family = 'Nunito, sans-serif';

  const chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels: [0, 1, 2, 3, 4, 5, 6, 7],
      datasets: series.map((s) => ({
        label: s.label,
        data: s.data,
        borderColor: s.color,
        borderWidth: 2,
        pointRadius: 4,
        pointBackgroundColor: color('white') || 'white',
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false } },
      scales: {
        x: { offset: true, ticks: { color: color('dark-gray') } },
        y: { min: 0, max: 800, ticks: { stepSize: 200, color: color('dark-gray') } },
      },
    },
  });

  document.querySelectorAll('[data-series]').forEach((box) => {
    box.addEventListener('change', () => {
      chart.setDatasetVisibility(Number(box.dataset.series), box.checked);
      chart.update();
    });
  });
})();
