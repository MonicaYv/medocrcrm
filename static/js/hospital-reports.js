(function () {
  'use strict';

  var root = document.getElementById('hospitalReportsPage');
  if (!root) return;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ================= config ================= */
  var HOSPITAL = root.dataset.hospitalName || '';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ================= live report data ================= */
  var BASE = {
    services: [],
    booking: {
      stats: [0, 0, 0, 0],
      delta: [[0, true], [0, true], [0, true], [0, true]],
      labels: [],
      trend: [],
      status: [0, 0, 0, 0],
      tat: { avg: '—', sla: 'Not configured', overdue: 0, buckets: [0, 0, 0, 0] }
    },
    offers: { cats: [], active: 0 },
    bids: {
      stats: [0, 0, 0, 0],
      delta: [[0, true], [0, true], [0, true], [0, true]],
      labels: [],
      trend: [],
      status: [0, 0, 0, 0],
      conv: { cur: [0, 0, 0, 0], prev: [0, 0, 0, 0] },
      tat: { cur: [0, 0, 0, 0], prev: [0, 0, 0, 0] },
      services: []
    },
    revenue: {
      stats: [0, 0, 0, 0],
      delta: [[0, true], [0, true], [0, true], [0, true]],
      labels: [],
      trend: [],
      prev: [],
      pay: [],
      dept: []
    },
    tx: [],
    transactionCount: 0
  };

  /* ================= state ================= */
  var S = { view: 'booking', preset: 'week', from: null, to: null, service: '', visit: '', txAll: false, txLoading: false };
  var initialLoad = true;
  var SERVICE_OPTS = [['', 'All services']];
  var VISIT_OPTS = [['', 'All visit types'], ['home', 'Home'], ['clinic', 'Hospital']];
  var VIEW_OPTS = [['booking', 'Booking View'], ['bids', 'Bids View'], ['revenue', 'Revenue View']];
  var PRESET_LABEL = { today: 'Today', week: 'Last 7 days', '30days': 'Last 30 days', month: 'This Month', custom: 'Custom' };

  /* ================= helpers ================= */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function fmt(v) { return '₹' + Number(v).toLocaleString('en-IN'); }
  function fmtS(v) { return '₹ ' + Number(v).toLocaleString('en-IN'); }
  function num(v) { return Number(v).toLocaleString('en-IN'); }
  function lakh(v) { return v >= 100000 ? '₹' + (v / 100000).toFixed(1) + 'L' : '₹' + (v / 1000).toFixed(1) + 'k'; }
  function axisMoney(v) {
    if (v === 0) return '₹0';
    if (v >= 100000) return '₹' + (Math.round(v / 10000) / 10) + 'L';
    if (v < 1000) return '₹' + Math.round(v);
    return '₹' + (v / 1000) + 'k';
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseIso(v) { var p = v.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

  var toastTimer;
  function toast(msg) {
    var t = $('#hrToast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function download(name, text, type) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: type || 'text/plain' }));
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ================= icons ================= */
  var P = {
    cal: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M9 15l2 2 4-4"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    rupee: '<path d="M7 4h11M7 9h11M10 4c4.5 0 6 1.7 6 4.7S14.5 13 10 13H7l8 7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>',
    up: '<path d="M7 17L17 7M9 7h8v8"/>',
    down: '<path d="M7 7l10 10M17 9v8H9"/>',
    bars: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'
  };
  function ic(name, size, color, sw) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') + '" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + P[name] + '</svg>';
  }

  /* ================= date range ================= */
  function range() {
    var end = new Date(), start;
    end.setHours(0, 0, 0, 0);
    start = new Date(end);
    if (S.preset === 'week') start.setDate(end.getDate() - 6);
    else if (S.preset === '30days') start.setDate(end.getDate() - 29);
    else if (S.preset === 'month') start = new Date(end.getFullYear(), end.getMonth(), 1);
    else if (S.preset === 'custom' && S.from && S.to) { start = S.from; end = S.to; }
    return { start: start, end: end, days: Math.round((end - start) / 864e5) + 1, label: PRESET_LABEL[S.preset] };
  }
  function rangeText(r) {
    var a = r.start, b = r.end, y = b.getFullYear();
    if (r.days === 1) return b.getDate() + ' ' + MON[b.getMonth()] + ' ' + y;
    if (a.getFullYear() === y && a.getMonth() === b.getMonth()) return a.getDate() + '–' + b.getDate() + ' ' + MON[b.getMonth()] + ' ' + y;
    if (a.getFullYear() === y) return a.getDate() + ' ' + MON[a.getMonth()] + ' – ' + b.getDate() + ' ' + MON[b.getMonth()] + ' ' + y;
    return a.getDate() + ' ' + MON[a.getMonth()] + ' ' + a.getFullYear() + ' – ' + b.getDate() + ' ' + MON[b.getMonth()] + ' ' + y;
  }
  /* ================= numbers for the current filters ================= */
  function calc(data, dateRange) {
    var source = data || BASE;
    var r = dateRange || range();
    var B = source.booking, D = source.bids, R = source.revenue, O = source.offers;
    var labels = B.labels.length ? B.labels : [rangeText(r)];
    var bidLabels = D.labels.length ? D.labels : labels;
    var revenueLabels = R.labels.length ? R.labels : labels;
    var M = {
      r: r,
      range: rangeText(r),
      lab: labels,
      blab: bidLabels,
      rlab: revenueLabels,
      stats: B.stats,
      delta: B.delta,
      trend: B.trend,
      status: B.status,
      statusTotal: sum(B.status),
      services: source.services.map(function (item) { return [item[1], item[2]]; }),
      cats: O.cats,
      won: sum(O.cats.map(function (item) { return item[1]; })),
      lost: sum(O.cats.map(function (item) { return item[2]; })),
      tat: B.tat,
      bstats: D.stats,
      bdelta: D.delta,
      btrend: D.trend,
      bstatus: D.status,
      bstatusTotal: sum(D.status),
      bidServices: (D.services && D.services.length ? D.services : []).map(function (item) { return [item[1], item[2]]; }),
      conv: D.conv,
      bidsTat: D.tat,
      rev: R.stats,
      rdelta: R.delta,
      rtrend: R.trend,
      rprev: R.prev,
      pay: R.pay,
      dept: R.dept,
      transactions: source.tx,
      transactionCount: source.transactionCount
    };
    M.answered = M.won + M.lost;
    M.rate = M.answered ? String(Math.round(M.won / M.answered * 100)) : '0';
    return M;
  }

  function normalizeReport(payload) {
    var report = payload.report;
    var booking = report.booking, bids = report.bids, revenue = report.revenue;
    return {
      hospitalName: report.hospital_name || 'Hospital',
      services: report.services || [],
      booking: booking,
      offers: {
        cats: report.offers.categories || [],
        active: report.offers.active || 0
      },
      bids: {
        stats: bids.stats,
        delta: bids.delta,
        labels: bids.labels,
        trend: bids.trend,
        status: bids.status,
        services: bids.services || [],
        conv: { cur: bids.conversion.current, prev: bids.conversion.previous },
        tat: { cur: bids.tat.current, prev: bids.tat.previous }
      },
      revenue: {
        stats: revenue.stats,
        delta: revenue.delta,
        labels: revenue.labels,
        trend: revenue.trend,
        prev: revenue.previous_trend,
        pay: revenue.payment_methods || [],
        dept: revenue.departments || []
      },
      tx: report.transactions || [],
      transactionCount: report.transaction_count || 0,
      exportRows: payload.export_rows || null
    };
  }

  /* ================= chart helpers (pure SVG) ================= */
  var uid = 0;
  function niceTicks(max, steps, maxInt) {
    for (var mag = 1; mag <= 1e9; mag *= 10) {
      for (var i = 0; i < steps.length; i++) {
        var st = steps[i] * mag;
        if (Math.ceil(max / st) <= maxInt) {
          var top = Math.ceil(max / st) * st, t = [];
          for (var v = 0; v <= top + 1e-9; v += st) t.push(v);
          return t;
        }
      }
    }
    return [0, max];
  }
  function roundBar(x, y0, y1, w, r) {
    r = Math.min(r, w / 2, Math.max(0, y0 - y1));
    return 'M' + x.toFixed(1) + ' ' + y0.toFixed(1) + 'V' + (y1 + r).toFixed(1) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' -' + r + 'h' + (w - 2 * r).toFixed(1) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'V' + y0.toFixed(1) + 'Z';
  }

  function barSvg(o) {
    var W = 720, H = 250, pl = o.yTitle ? 64 : 50, pr = 10, pt = 12, pb = 32;
    var t = niceTicks(Math.max.apply(null, o.values.concat([1])), o.steps || [1, 2, 5, 10], 4), top = t[t.length - 1];
    var n = o.values.length, cw = (W - pl - pr) / n, bw = Math.min(34, cw * 0.5);
    var y = function (v) { return pt + (H - pt - pb) * (1 - v / top); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" role="img" aria-label="' + esc(o.aria) + '">';
    t.forEach(function (v) {
      var yy = y(v).toFixed(1);
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '" stroke="#eef1f5"/><text x="' + (pl - 12) + '" y="' + (Number(yy) + 4) + '" text-anchor="end" font-size="11" fill="#6b7a90">' + v + '</text>';
    });
    if (o.yTitle) s += '<text transform="translate(14 ' + ((pt + H - pb) / 2) + ') rotate(-90)" text-anchor="middle" font-size="10" fill="#8a97ab">' + o.yTitle + '</text>';
    o.values.forEach(function (v, i) {
      var cx = pl + cw * i + cw / 2;
      s += '<path d="' + roundBar(cx - bw / 2, y(0), y(v), bw, 3) + '" fill="#3b82f6"><title>' + esc(o.labels[i]) + ': ' + v + '</title></path>';
      s += '<text x="' + cx.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="11" fill="#6b7a90">' + esc(o.labels[i]) + '</text>';
    });
    return s + '</svg>';
  }

  function smoothPath(p) {
    var d = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += 'C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }
  function linePath(p) { return p.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(''); }

  function lineSvg(o) {
    var W = 720, H = o.h || 250, pl = o.pl || 56, pr = 14, pt = o.dl ? 30 : 14, pb = 30, pad = o.pad || 26;
    var tk = o.ticks, top = tk[tk.length - 1], n = o.xl.length, gid = 'hrg' + (uid++);
    var x = function (i) { return pl + pad + (n > 1 ? i * (W - pl - pr - 2 * pad) / (n - 1) : (W - pl - pr - 2 * pad) / 2); };
    var y = function (v) { return pt + (H - pt - pb) * (1 - v / top); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" role="img" aria-label="' + esc(o.aria) + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1683ff" stop-opacity=".28"/><stop offset="1" stop-color="#1683ff" stop-opacity=".02"/></linearGradient></defs>';
    tk.forEach(function (v) {
      var yy = y(v).toFixed(1);
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '" stroke="#eef1f5"/><text x="' + (pl - 12) + '" y="' + (Number(yy) + 4) + '" text-anchor="end" font-size="10" fill="#8a97ab">' + o.fmtTick(v) + '</text>';
    });
    o.xl.forEach(function (l, i) { s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#6b7a90">' + esc(l) + '</text>'; });
    o.series.forEach(function (ser) {
      var pts = ser.v.map(function (v, i) { return [x(i), y(v)]; });
      var d = o.smooth ? smoothPath(pts) : linePath(pts);
      if (ser.area) s += '<path d="' + d + 'L' + x(n - 1).toFixed(1) + ' ' + y(0).toFixed(1) + 'L' + x(0).toFixed(1) + ' ' + y(0).toFixed(1) + 'Z" fill="url(#' + gid + ')"/>';
      s += '<path d="' + d + '" fill="none" stroke="' + ser.c + '" stroke-width="' + (ser.w || 2) + '" stroke-linejoin="round" stroke-linecap="round"' + (ser.dash ? ' stroke-dasharray="' + ser.dash + '"' : '') + '/>';
      pts.forEach(function (p, i) {
        var big = ser.big && (i === 0 || i === pts.length - 1);
        if (ser.r || big) s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (big ? 5.5 : ser.r) + '" fill="' + ser.c + '"><title>' + esc(o.xl[i]) + ': ' + (ser.tip ? ser.tip(ser.v[i]) : ser.v[i]) + '</title></circle>';
        if (ser.dl) s += '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] - 10).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="600" fill="#344054">' + ser.dl(ser.v[i]) + '</text>';
      });
    });
    return s + '</svg>';
  }

  function groupSvg(cats) {
    var W = Math.max(520, cats.length * 58), H = 180, base = 126, max = Math.max.apply(null, [1].concat(cats.map(function (k) { return Math.max(k[1], k[2]); })));
    var cw = W / Math.max(cats.length, 1), h = function (v) { return v / max * 78; };
    var scrollable = cats.length > 9;
    var s = (scrollable ? '<div style="overflow-x:auto">' : '') + '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;' +
      (scrollable ? 'min-width:' + W + 'px;' : '') + 'height:auto;display:block" role="img" aria-label="Won and lost bids by service">';
    cats.forEach(function (k, i) {
      var cx = cw * i + cw / 2;
      var words = String(k[0]).split(/\s+/), lines = [], line = '';
      var maxChars = Math.max(6, Math.floor((cw - 8) / 5.5));
      words.forEach(function (word) {
        if (line && (line + ' ' + word).length > maxChars) {
          lines.push(line);
          line = word;
        } else {
          line += (line ? ' ' : '') + word;
        }
      });
      if (line) lines.push(line);
      if (k[1] > 0) s += '<path d="' + roundBar(cx - 14, base, base - h(k[1]), 12, 2) + '" fill="#16a34a"><title>' + esc(k[0]) + ' won: ' + k[1] + '</title></path>';
      if (k[2] > 0) s += '<path d="' + roundBar(cx + 2, base, base - h(k[2]), 12, 2) + '" fill="#ef4444"><title>' + esc(k[0]) + ' lost: ' + k[2] + '</title></path>';
      s += '<text x="' + cx.toFixed(1) + '" y="143" text-anchor="middle" font-size="9" fill="#6b7a90"><title>' + esc(k[0]) + '</title>' +
        lines.map(function (label, index) { return '<tspan x="' + cx.toFixed(1) + '" dy="' + (index ? 11 : 0) + '">' + esc(label) + '</tspan>'; }).join('') + '</text>';
    });
    return s + '</svg>' + (scrollable ? '</div>' : '');
  }

  function donut(items, big, small, valFmt) {
    var total = sum(items.map(function (i) { return i.v; })), R = 60, C = 2 * Math.PI * R, off = 0;
    var centerClass = String(big).length > 8 ? ' class="compact"' : '';
    var s = '<div class="hr-donut"><div class="hr-donut-ring"><svg width="160" height="160" viewBox="0 0 160 160" role="img">';
    if (!total) s += '<circle cx="80" cy="80" r="60" fill="none" stroke="#eef2f7" stroke-width="24"/>';
    items.forEach(function (it) {
      var len = total ? C * it.v / total : 0;
      s += '<circle cx="80" cy="80" r="60" fill="none" stroke="' + it.c + '" stroke-width="24" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"><title>' + esc(it.n) + '</title></circle>';
      off += len;
    });
    s += '</svg><div class="ctr"><b' + centerClass + '>' + big + '</b><span>' + small + '</span></div></div><ul class="hr-legend">';
    items.forEach(function (it) { s += '<li><i style="background:' + it.c + '"></i><span>' + esc(it.n) + '</span><b>' + valFmt(it.v) + '</b></li>'; });
    return s + '</ul></div>';
  }

    function hbars(rows, o) {
    if (!rows.length) return '<p class="hr-sub" style="margin-top:24px">No data for this selection.</p>';
    var max = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
    var nameStyle = o.service ? ' style="font-size:12px !important;font-weight:400 !important;line-height:18px !important;color:#334155 !important"' : '';
    return '<div class="hr-hbars' + (o.service ? ' hr-service-bars' : '') + '">' + rows.map(function (r, i) {
      var col = o.alt ? (i % 2 ? '#8bb8f7' : '#2f80ed') : '#0b8bff';
      return '<div class="hr-hrow"><span class="nm"' + nameStyle + '>' + esc(r[0]) + '</span><span class="tr"><i style="width:' + Math.max(r[1] / max * 100, 2).toFixed(1) + '%;background:' + col + '"></i></span><b>' + (o.money ? fmtS(r[1]) : r[1]) + '</b></div>';
    }).join('') + '</div>';
  }

  /* ================= card builders ================= */
  function stat(icon, bg, color, label, value, d) {
    return '<article class="hr-card hr-stat"><span class="info">' + ic('info', 14) + '</span>' +
      '<div class="top"><span class="ico" style="background:' + bg + ';color:' + color + '">' + ic(icon, 18) + '</span><span class="lbl">' + label + '</span></div>' +
      '<div class="val">' + value + '</div><div class="dl ' + (d[1] ? 'up' : 'down') + '">' + ic(d[1] ? 'up' : 'down', 12) + ' ' + d[0] + '% <em>vs last period</em></div></article>';
  }
  function card(title, sub, body, o) {
    o = o || {};
    return '<article class="hr-card"' + (o.style ? ' style="' + o.style + '"' : '') + '><div class="hr-card-head"><div><h2 class="hr-h">' + (o.icon || '') + title + '</h2>' + (sub ? '<p class="hr-sub">' + sub + '</p>' : '') + '</div>' + (o.right || '') + '</div>' + body + '</article>';
  }
  function legendDots(items) {
    return '<div style="display:flex;flex-wrap:wrap;gap:14px;font-size:10px;color:#667085">' + items.map(function (i) {
      return '<span style="display:flex;align-items:center;gap:5px"><i style="width:8px;height:8px;border-radius:999px;background:' + i[1] + ';display:inline-block"></i>' + i[0] + '</span>';
    }).join('') + '</div>';
  }
  function statusCard(title, M, items, total, unit) {
    return card(title, 'Breakdown by status · period total ' + total, donut(items, total, unit, function (v) { return v; }), {});
  }
  function offersCard(M) {
    var kp = '<div class="hr-kpis"><div><b>' + M.answered + '</b><span>Answered</span></div><div><b class="up">' + M.won + '</b><span>Won</span></div><div><b class="down">' + M.lost + '</b><span>Lost</span></div><div><b>' + M.rate + '%</b><span>Win rate</span></div></div>';
    var body = kp + '<div style="margin-top:14px;border-top:1px solid #eef1f5;padding-top:12px">' + groupSvg(M.cats) + '</div>' +
      '<p class="hr-note">' + BASE.offers.active + ' active bids awaiting customer response are excluded from answered bid totals.</p>';
    return card('Offers &amp; Bids Performance', 'Answered bids · selected period', body, { right: '<a class="hr-link" data-go="bids">View Offers &amp; Bids →</a>' });
  }
  function servicesCard(title, sub, M, rows) {
    return card(title, sub, hbars(rows || M.services, { alt: true, service: true }), {});
  }

  /* ================= views ================= */
  function bookingHtml(M) {
    var d = M.delta, s = M.stats;
    var h = '<section class="hr-grid hr-g4">' +
      stat('cal', '#e8f1ff', '#1683ff', 'Total Bookings', num(s[0]), d[0]) +
      stat('check', '#e6f8ee', '#16a34a', 'Completed Bookings', num(s[1]), d[1]) +
      stat('clock', '#fff6dc', '#f5b400', 'Pending Bookings', num(s[2]), d[2]) +
      stat('ban', '#ffe8e8', '#ef4444', 'Cancelled Bookings', num(s[3]), d[3]) + '</section>';

    h += '<section class="hr-grid hr-g2">' +
      card('Bookings Trend', (M.r.days <= 7 ? 'Daily bookings' : 'Bookings') + ' · ' + M.range,
        '<div style="margin-top:14px">' + barSvg({ labels: M.lab, values: M.trend, yTitle: 'Number of Bookings', steps: [1, 2, 4, 5, 10], aria: 'Bookings trend' }) + '</div>') +
      statusCard('Booking Status', M, [
        { n: 'Completed', v: M.status[0], c: '#16a34a' }, { n: 'Upcoming / Confirmed', v: M.status[1], c: '#2f80ed' },
        { n: 'Pending', v: M.status[2], c: '#8b5cf6' }, { n: 'Cancelled / No-show', v: M.status[3], c: '#ef4444' }
      ], M.statusTotal, 'Bookings') + '</section>';

    h += '<section class="hr-grid hr-g2">' + servicesCard('Bookings by Service', 'Booking volume by service', M) + offersCard(M) + '</section>';

    var T = M.tat, tot = sum(T.buckets) || 1, cols = ['#2fc654', '#0789f5', '#ff8c1f', '#ff3737'], names = ['0-4 hrs', '4-8 hrs', '8-24 hrs', '&gt;24 hrs'];
    h += card('Turnaround Time', 'Completed bookings · request created to last update',
      '<div class="hr-chips"><span class="hr-chip blue">Avg TAT : ' + T.avg + '</span><span class="hr-chip green">SLA target: ' + T.sla + '</span><span class="hr-chip red">Over 24 hrs: ' + T.overdue + ' bookings</span></div>' +
      '<div class="hr-tat">' + T.buckets.map(function (v, i) {
        return '<div style="flex:' + Math.max(v / tot * 100, 12).toFixed(1) + ' 1 0;background:' + cols[i] + '"><b>' + names[i] + '</b>' + (i === 3 ? v : v + ' Bookings') + '</div>';
      }).join('') + '</div>' +
      '<p class="hr-note" style="display:flex;align-items:center;gap:6px;margin-top:10px">' + ic('info', 12) + 'No hospital SLA target is configured.</p>',
      { icon: '', right: '<span style="color:#9aa5b6">' + ic('info', 15) + '</span>' }).replace('hr-h">', 'hr-h">');
    return h;
  }

  function bidsHtml(M) {
    var d = M.bdelta, s = M.bstats;
    var h = '<section class="hr-grid hr-g4">' +
      stat('cal', '#e8f1ff', '#1683ff', 'Total Bids', num(s[0]), d[0]) +
      stat('check', '#e6f8ee', '#16a34a', 'Accepted Bids', num(s[1]), d[1]) +
      stat('clock', '#fff6dc', '#f5b400', 'Pending Bids', num(s[2]), d[2]) +
      stat('ban', '#ffe8e8', '#ef4444', 'Rejected Bids', num(s[3]), d[3]) + '</section>';

    h += '<section class="hr-grid hr-g2">' +
      card('Bid Trend', 'Total bids over the selected period',
        '<div style="margin-top:14px">' + barSvg({ labels: M.blab, values: M.btrend, steps: [1, 2, 5, 10], aria: 'Bid trend' }) + '</div>', { icon: '<span style="color:#1683ff;display:flex">' + ic('bars', 16) + '</span>' }) +
      statusCard('Bids Status', M, [
        { n: 'Accepted / Completed', v: M.bstatus[0], c: '#16a34a' },
        { n: 'Pending', v: M.bstatus[1], c: '#2f80ed' },
        { n: 'Rejected', v: M.bstatus[2], c: '#ef4444' },
        { n: 'Cancelled / Withdrawn', v: M.bstatus[3], c: '#8b5cf6' }
      ], M.bstatusTotal, 'Bids') + '</section>';

    h += '<section class="hr-grid hr-g2">' + servicesCard('Bids by Service', 'Bid volume by service', M, M.bidServices) + offersCard(M) + '</section>';

    var wk = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    var tatMax = Math.max.apply(null, M.bidsTat.cur.concat(M.bidsTat.prev, [40]));
    var tatTicks = niceTicks(tatMax, [1, 2, 5, 10], 4);
    h += '<section class="hr-grid hr-g2">' +
      card('Bid Conversion Rate', '', '<div style="margin-top:10px">' + lineSvg({
        xl: wk, ticks: [0, 25, 50, 75, 100], fmtTick: function (v) { return v === 0 ? '0' : v + '%'; }, aria: 'Bid conversion rate', h: 260,
        series: [{ v: M.conv.prev, c: '#22c55e', r: 3, tip: function (v) { return v + '%'; } }, { v: M.conv.cur, c: '#1683ff', r: 3, tip: function (v) { return v + '%'; } }]
      }) + '</div>', { right: legendDots([['Current Period', '#1683ff'], ['Previous Period', '#22c55e']]) }) +
      card('Turnaround Time', 'Average hours to complete reports, current vs previous period, by week', '<div style="margin-top:10px">' + lineSvg({
        xl: wk, ticks: tatTicks, fmtTick: function (v) { return v; }, smooth: true, aria: 'Turnaround time', h: 260,
        series: [{ v: M.bidsTat.prev, c: '#64748b', w: 1.5, dash: '3 3' }, { v: M.bidsTat.cur, c: '#1683ff', w: 2, big: true, tip: function (v) { return v + ' hrs'; } }]
      }) + '</div><div style="margin-top:6px">' + legendDots([['Current Period', '#1683ff'], ['Previous Period', '#64748b']]) + '</div>') + '</section>';
    return h;
  }

  function revenueHtml(M) {
    var d = M.rdelta;
    var h = '<section class="hr-grid hr-g4">' +
      stat('rupee', '#e8f1ff', '#1683ff', 'Total Revenue', fmt(M.rev[0]), d[0]) +
      stat('rupee', '#e6f8ee', '#16a34a', 'Avg Revenue per Booking', fmt(M.rev[1]), d[1]) +
      stat('clock', '#fff6dc', '#f5b400', 'Revenue Growth', M.rev[2] + '%', d[2]) +
      stat('ban', '#ffe8e8', '#ef4444', 'Cancelled Revenue', fmt(M.rev[3]), d[3]) + '</section>';

    var max = Math.max.apply(null, M.rtrend.concat(M.rprev, [1000])), tk = niceTicks(max, [1, 2, 2.5, 5, 10], 5);
      var departmentTotal = sum(M.dept.map(function (department) { return department[1]; }));
      var departmentColors = ['#1683ff', '#6d5bf6', '#22c55e', '#f59e0b', '#ef4444'];
      var revenueShares = departmentTotal ? M.dept.filter(function (department) {
        return department[1] > 0;
      }).map(function (department, index) {
        return {
          n: department[0],
          v: department[1] / departmentTotal * 100,
          c: departmentColors[index % departmentColors.length]
        };
      }) : [];
      if (!revenueShares.length && M.rev[0] > 0) {
        revenueShares.push({ n: 'Other departments', v: 100, c: departmentColors[0] });
      }
      var revenueBreakdown = donut(
        revenueShares,
        fmt(M.rev[0]),
        'Revenue',
        function (v) { return v.toFixed(1) + '%'; }
      );
    h += '<section class="hr-grid hr-g2">' +
        card('Revenue Trend', 'Accepted revenue from bookings updated in the selected period', '<div style="margin-top:14px">' + lineSvg({
        xl: M.rlab, ticks: tk, fmtTick: axisMoney, dl: true, smooth: false, aria: 'Revenue trend', h: 250, pl: 58,
        series: [{ v: M.rprev, c: '#6d5bf6', w: 1.5, dash: '4 4', r: 2.5 }, { v: M.rtrend, c: '#1683ff', w: 2, r: 3.5, area: true, dl: lakh, tip: fmt }]
      }) + '</div>', {
        icon: '<span style="color:#1683ff;display:flex">' + ic('bars', 16) + '</span>',
        right: legendDots([['Revenue', '#1683ff'], ['Previous Period [ ' + M.r.label + ' ]', '#6d5bf6']])
      }) +
        card('Revenue Share by Department', 'Share of accepted revenue by department', revenueBreakdown,
        { icon: '<span style="color:#1683ff;display:flex">' + ic('rupee', 16) + '</span>' }) + '</section>';

    h += card('Revenue by Department', 'Contribution by department', hbars(M.dept, { money: true }), { icon: '<span style="color:#1683ff;display:flex">' + ic('grid', 16) + '</span>' });

    var rows = S.txAll ? M.transactions : M.transactions.slice(0, 3);
    h += '<article class="hr-card" style="padding:0;overflow:hidden"><div class="hr-card-head" style="padding:18px 20px 14px"><div><h2 class="hr-h"><span style="color:#1683ff;display:flex">' + ic('clock', 18) + '</span>Recent Transactions</h2><p class="hr-sub">Latest revenue transactions</p></div>' +
      (M.transactionCount > 3 ? '<a class="hr-link" id="hrTxToggle" style="font-size:12px">' + (S.txLoading ? 'Loading…' : S.txAll ? 'Show less' : 'View All') + (S.txLoading ? '' : ' →') + '</a>' : '') + '</div>' +
      '<div class="hr-scroll"><table class="hr-table"><thead><tr><th>Request ID</th><th>Service</th><th>Department</th><th>Amount</th><th>Status</th><th>Date &amp; Time</th></tr></thead><tbody>' +
      rows.map(function (t) {
        var statusClass = ['accepted', 'completed'].indexOf(String(t[4]).toLowerCase()) >= 0 ? 'paid' : 'pending';
        return '<tr><td>' + esc(t[0]) + '</td><td><b style="color:#111c2e">' + esc(t[1]) + '</b></td><td>' + esc(t[2]) + '</td><td><b style="color:#111c2e">' + fmtS(t[3]) + '</b></td><td><span class="hr-pill ' + statusClass + '">' + esc(t[4]) + '</span></td><td>' + esc(t[5]) + '</td></tr>';
      }).join('') + (rows.length ? '' : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#667085">No revenue records for this period.</td></tr>') + '</tbody></table></div></article>';
    return h;
  }

  /* ================= render ================= */
  var lastM = null;
  var reportError = '';
  var requestId = 0;
  var transactionRequestId = 0;
  function reportUrl(options) {
    var params = new URLSearchParams();
    params.set('filter', options.filter);
    if (options.filter === 'custom') {
      params.set('start_date', options.start);
      params.set('end_date', options.end);
    }
    if (S.service) params.set('service_type', S.service);
    if (S.visit) params.set('visit_type', S.visit);
    if (options.includeRows) params.set('include_rows', '1');
    return root.dataset.reportUrl + '?' + params.toString();
  }
  function fetchReport(options) {
    return fetch(reportUrl(options), { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (response) {
        return response.text().then(function (text) {
          var body;
          try {
            body = JSON.parse(text);
          } catch (error) {
            throw new Error(response.ok ? 'The report response was invalid.' : 'Hospital report request failed (' + response.status + ').');
          }
          if (!response.ok) throw new Error(body.error || 'Unable to load hospital reports.');
          return body;
        });
      });
  }
  function notifyFilterChange() {
    var r = range();
    document.dispatchEvent(new CustomEvent('hospitalReportFilterChange', {
      detail: { preset: S.preset, start: iso(r.start), end: iso(r.end), service: S.service, visit: S.visit, view: S.view }
    }));
  }
  function render() {
    var M = lastM = calc();
    if (reportError) {
      var errorHtml = '<article class="hr-card"><h2 class="hr-h">Report unavailable</h2><p class="hr-sub">' + esc(reportError) + '</p><button id="hrReportRetry" type="button" class="hr-link">Try again</button></article>';
      $('#hrViewBooking').innerHTML = errorHtml;
      $('#hrViewBids').innerHTML = errorHtml;
      $('#hrViewRevenue').innerHTML = errorHtml;
    } else {
      $('#hrViewBooking').innerHTML = bookingHtml(M);
      $('#hrViewBids').innerHTML = bidsHtml(M);
      $('#hrViewRevenue').innerHTML = revenueHtml(M);
    }
    $('#hrViewBooking').hidden = S.view !== 'booking';
    $('#hrViewBids').hidden = S.view !== 'bids';
    $('#hrViewRevenue').hidden = S.view !== 'revenue';
    $('#hrDateLabel').textContent = M.r.label + ' · ' + M.range;
  }
  function changed() {
    loadReport();
  }
  function loadReport() {
    var id = ++requestId;
    transactionRequestId += 1;
    S.txAll = false;
    S.txLoading = false;
    var r = range();
    root.setAttribute('aria-busy', 'true');
    return fetchReport({
      filter: S.preset,
      start: iso(r.start),
      end: iso(r.end),
      includeRows: false
    }).then(function (payload) {
      if (id !== requestId) return;
      var rpt = payload.report || {};
      var hasCurrentData = (rpt.booking && rpt.booking.stats && rpt.booking.stats[0] > 0) ||
        (rpt.bids && rpt.bids.stats && rpt.bids.stats[0] > 0) ||
        (rpt.revenue && rpt.revenue.stats && rpt.revenue.stats[0] > 0) ||
        (rpt.offers && rpt.offers.categories && rpt.offers.categories.length > 0);
      if (initialLoad && S.preset === 'week' && !hasCurrentData && (rpt.has_30days_data || rpt.earliest_date)) {
        initialLoad = false;
        if (rpt.has_30days_data) {
          S.preset = '30days';
        } else {
          S.preset = 'custom';
          S.from = parseIso(rpt.earliest_date);
          S.to = new Date();
          S.to.setHours(0, 0, 0, 0);
          if (S.from > S.to) S.from = new Date(S.to);
        }
        $$('#hrDateDd [data-preset]').forEach(function (button) {
          var isSelected = button.getAttribute('data-preset') === S.preset;
          button.classList.toggle('active', isSelected);
          button.classList.toggle('font-medium', isSelected);
          button.classList.toggle('text-blue-600', isSelected);
          button.classList.toggle('bg-blue-50/50', isSelected);
        });
        return loadReport();
      }
      initialLoad = false;
      BASE = normalizeReport(payload);
      reportError = '';
      HOSPITAL = BASE.hospitalName;
      $('#hrHospitalName').textContent = HOSPITAL;
      SERVICE_OPTS = [['', 'All services']].concat((payload.service_options || []).map(function (item) {
        return [String(item.id), item.name];
      }));
      if (S.service && !SERVICE_OPTS.some(function (opt) { return opt[0] === S.service; })) {
        S.service = '';
        var svcLabel = $('#hrServiceDd [data-label]');
        if (svcLabel) svcLabel.textContent = 'All services';
      }
      fillMenu('hrServiceDd', SERVICE_OPTS, function () { return S.service; }, function (value) { S.service = value; changed(); });
      S.txAll = false;
      S.txLoading = false;
      render();
      notifyFilterChange();
      return true;
    }).catch(function (error) {
      if (id === requestId) {
        reportError = error.message || 'Unable to load hospital reports.';
        render();
        toast(reportError);
      }
      return false;
    }).then(function () {
      if (id === requestId) root.removeAttribute('aria-busy');
    });
  }

  var lastActiveRefresh = Date.now();
  function refreshReportOnReturn() {
    if (document.visibilityState === 'hidden' || Date.now() - lastActiveRefresh < 1500) return;
    lastActiveRefresh = Date.now();
    loadReport();
  }
  document.addEventListener('visibilitychange', refreshReportOnReturn);
  window.addEventListener('focus', refreshReportOnReturn);

  /* ================= dropdowns ================= */
  function closeMenus() { $$('.hr-menu.open').forEach(function (m) { m.classList.remove('open'); }); }
  $$('.hr-dd').forEach(function (dd) {
    var menu = $('.hr-menu', dd);
    $('[data-toggle]', dd).addEventListener('click', function (e) {
      e.stopPropagation();
      var was = menu.classList.contains('open');
      closeMenus();
      if (!was) menu.classList.add('open');
    });
    menu.addEventListener('click', function (e) { e.stopPropagation(); });
  });
  document.addEventListener('click', closeMenus);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    closeMenus();
    closeExport();
  });

  function fillMenu(id, opts, get, set) {
    var dd = $('#' + id), menu = $('.hr-menu', dd);
    menu.innerHTML = opts.map(function (o) { return '<button type="button" class="hr-opt' + (o[0] === get() ? ' active' : '') + '" data-v="' + esc(o[0]) + '">' + esc(o[1]) + '</button>'; }).join('');
    $$('.hr-opt', menu).forEach(function (b) {
      b.addEventListener('click', function () {
        set(b.getAttribute('data-v'));
        $('[data-label]', dd).textContent = b.textContent;
        $$('.hr-opt', menu).forEach(function (x) { x.classList.toggle('active', x === b); });
        menu.classList.remove('open');
      });
    });
  }
  fillMenu('hrServiceDd', SERVICE_OPTS, function () { return S.service; }, function (v) { S.service = v; changed(); });
  fillMenu('hrVisitDd', VISIT_OPTS, function () { return S.visit; }, function (v) { S.visit = v; changed(); });
  fillMenu('hrViewDd', VIEW_OPTS, function () { return S.view; }, function (v) { S.view = v; changed(); });

  function setView(v) {
    S.view = v;
    var o = VIEW_OPTS.filter(function (x) { return x[0] === v; })[0];
    $('#hrViewDd [data-label]').textContent = o[1];
    $$('#hrViewDd .hr-opt').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-v') === v); });
    render();
    notifyFilterChange();
  }

  /* date dropdown */
  $$('#hrDateDd [data-preset]').forEach(function (b) {
    b.addEventListener('click', function () {
      initialLoad = false;
      var p = b.getAttribute('data-preset');
      $$('#hrDateDd [data-preset]').forEach(function (x) {
        var active = x === b;
        x.classList.toggle('active', active);
        x.classList.toggle('font-medium', active);
        x.classList.toggle('text-blue-600', active);
        x.classList.toggle('bg-blue-50/50', active);
      });
      if (p === 'custom') {
        $('#hrCustomBox').style.display = 'block';
        var r = range();
        $('#hrFrom').value = iso(r.start); $('#hrTo').value = iso(r.end);
        return;
      }
      $('#hrCustomBox').style.display = 'none';
      S.preset = p; S.from = S.to = null;
      closeMenus();
      changed();
    });
  });
  $('#hrCustomCancel').addEventListener('click', function () {
    $('#hrCustomBox').style.display = 'none';
    $$('#hrDateDd [data-preset]').forEach(function (button) {
      button.classList.toggle('active', button.getAttribute('data-preset') === S.preset);
    });
    closeMenus();
  });
  $('#hrCustomApply').addEventListener('click', function () {
    initialLoad = false;
    var f = $('#hrFrom').value, t = $('#hrTo').value;
    if (!f || !t) { toast('Select both dates'); return; }
    if (f > t) { toast('From date cannot be after To date'); return; }
    S.preset = 'custom'; S.from = parseIso(f); S.to = parseIso(t);
    $('#hrCustomBox').style.display = 'none';
    closeMenus();
    changed();
  });

  $('#hrRefresh').addEventListener('click', function () {
    var i = $('#hrRefreshIcon');
    i.classList.remove('hr-spin'); void i.getBoundingClientRect(); i.classList.add('hr-spin');
    loadReport().then(function (success) {
      i.classList.remove('hr-spin');
      if (success) toast('Report refreshed');
    });
  });

  function toggleTransactions() {
    if (S.txLoading) return;
    if (S.txAll) {
      S.txAll = false;
      render();
      return;
    }
    var r = range();
    var id = ++transactionRequestId;
    S.txLoading = true;
    render();
    fetchReport({ filter: S.preset, start: iso(r.start), end: iso(r.end), includeRows: true }).then(function (payload) {
      if (id !== transactionRequestId) return;
      var appointmentRows = payload.export_rows && payload.export_rows.appointments;
      if (!appointmentRows) throw new Error('Transaction details are unavailable.');
      BASE.tx = appointmentRows.filter(function (item) {
        return Number(item.amount) > 0 && ['accepted', 'completed'].indexOf(String(item.status).toLowerCase()) >= 0;
      }).map(function (item) {
        return [item.request_id, item.service, item.department, item.amount, item.status, item.date];
      });
      S.txAll = true;
    }).catch(function (error) {
      if (id === transactionRequestId) toast(error.message || 'Unable to load transaction details.');
    }).then(function () {
      if (id !== transactionRequestId) return;
      S.txLoading = false;
      render();
    });
  }

  root.addEventListener('click', function (e) {
    if (e.target.closest('#hrReportRetry')) { loadReport(); return; }
    var go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); setView(go.getAttribute('data-go')); return; }
    if (e.target.closest('#hrTxToggle')) toggleTransactions();
  });

  /* ================= export ================= */
  var modal = $('#hrExportModal'), exType = 'Full Performance Report', exFormat = 'pdf';
  function closeExport() { modal.classList.remove('open'); }
  $('#hrOpenExport').addEventListener('click', function () {
    var r = range();
    $('#hrExFrom').value = iso(r.start); $('#hrExTo').value = iso(r.end);
    $('#hrExError').style.display = 'none';
    modal.classList.add('open');
  });
  $$('[data-hr-close]', modal).forEach(function (b) { b.addEventListener('click', closeExport); });
  modal.addEventListener('click', function (e) { if (e.target === modal) closeExport(); });
  $$('.hr-type', modal).forEach(function (b) {
    b.addEventListener('click', function () {
      exType = b.getAttribute('data-type');
      $$('.hr-type', modal).forEach(function (x) {
        var selected = x === b;
        x.classList.toggle('active', selected);
        x.classList.toggle('border-2', selected);
        x.classList.toggle('border-blue-600', selected);
        x.classList.toggle('bg-blue-50/30', selected);
        x.classList.toggle('border-gray-200', !selected);
      });
    });
  });
  $$('#hrFormats button').forEach(function (b) {
    b.addEventListener('click', function () {
      exFormat = b.getAttribute('data-format');
      $$('#hrFormats button').forEach(function (x) {
        var selected = x === b;
        x.classList.toggle('active', selected);
        x.classList.toggle('bg-white', selected);
        x.classList.toggle('text-gray-800', selected);
        x.classList.toggle('shadow-sm', selected);
        x.classList.toggle('text-gray-500', !selected);
      });
    });
  });

  function note(title, message) { return { title: title, head: ['Note'], rows: [[message]] }; }
  function safeSpreadsheetValue(value) {
    var text = String(value === null || value === undefined ? '' : value);
    return /^[\u0000-\u0020\u00a0\ufeff]*[=+\-@]/.test(text) ? "'" + text : text;
  }
  function excelColumnWidth(header) {
    var widths = {
      'Metric': 220, 'Value': 125, 'Request ID': 95, 'Bid ID': 95,
      'Patient': 150, 'Service': 150, 'Department': 150, 'Visit Type': 115,
      'Date': 145, 'Date & Time': 165, 'Status': 110, 'Budget': 100,
      'Accepted Amount': 130, 'Amount': 115, 'Revenue': 115, 'Share': 85,
      'Period': 125, 'Bookings': 100, 'Count': 90,
      'Current Period': 125, 'Previous Period': 125
    };
    return widths[header] || 120;
  }
  function excelNumericColumn(header) {
    return ['Value', 'Revenue', 'Share', 'Bookings', 'Count', 'Amount', 'Budget',
      'Accepted Amount', 'Current Period', 'Previous Period'].indexOf(header) >= 0;
  }
  function xmlEscape(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      .replace(/₹/g, '&#8377;');
  }
  function excelWorksheetName(title, usedNames) {
    var name = String(title || 'Report').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Report';
    var base = name, suffix = 2;
    while (usedNames[name]) {
      var ending = ' ' + suffix++;
      name = base.slice(0, 31 - ending.length) + ending;
    }
    usedNames[name] = true;
    return name;
  }
  function excelCell(value, style) {
    var isNumber = typeof value === 'number' && Number.isFinite(value);
    var content = isNumber ? String(value) : xmlEscape(safeSpreadsheetValue(value));
    return '<Cell' + (style ? ' ss:StyleID="' + style + '"' : '') + '><Data ss:Type="' +
      (isNumber ? 'Number' : 'String') + '">' + content + '</Data></Cell>';
  }
  function spreadsheetXml(tables, reportName, hospital, period, generatedAt) {
    var usedNames = Object.create(null);
    var styles = '<Styles>' +
      '<Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="11"/></Style>' +
      '<Style ss:ID="title"><Font ss:FontName="Calibri" ss:Size="16" ss:Bold="1"/></Style>' +
      '<Style ss:ID="meta"><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#526176"/></Style>' +
      '<Style ss:ID="section"><Font ss:FontName="Calibri" ss:Size="13" ss:Bold="1"/></Style>' +
      '<Style ss:ID="header"><Font ss:FontName="Calibri" ss:Bold="1"/><Interior ss:Color="#D9EAF7" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#9AA9B8"/></Borders></Style>' +
      '<Style ss:ID="number"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="0.##"/></Style>' +
      '<Style ss:ID="text"><Alignment ss:Vertical="Center" ss:WrapText="0"/></Style>' +
      '</Styles>';
    var sheets = tables.map(function (table) {
      var columnCount = Math.max(1, table.head.length);
      var lastColumn = columnCount - 1;
      var merge = lastColumn ? ' ss:MergeAcross="' + lastColumn + '"' : '';
      var columns = table.head.map(function (header) {
        return '<Column ss:Width="' + excelColumnWidth(header) + '"/>';
      }).join('');
      var rows = [
        '<Row ss:Height="26"><Cell ss:StyleID="title"' + merge + '><Data ss:Type="String">' + xmlEscape(reportName) + '</Data></Cell></Row>',
        '<Row><Cell ss:StyleID="meta"' + merge + '><Data ss:Type="String">' + xmlEscape(hospital) + '</Data></Cell></Row>',
        '<Row><Cell ss:StyleID="meta"' + merge + '><Data ss:Type="String">' + xmlEscape('Period: ' + period) + '</Data></Cell></Row>',
        '<Row><Cell ss:StyleID="meta"' + merge + '><Data ss:Type="String">' + xmlEscape('Generated: ' + generatedAt) + '</Data></Cell></Row>',
        '<Row/>',
        '<Row ss:Height="22"><Cell ss:StyleID="section"' + merge + '><Data ss:Type="String">' + xmlEscape(table.title) + '</Data></Cell></Row>',
        '<Row ss:Height="22">' + table.head.map(function (header) { return excelCell(header, 'header'); }).join('') + '</Row>'
      ];
      table.rows.forEach(function (row) {
        rows.push('<Row>' + table.head.map(function (header, index) {
          var value = row[index];
          var numeric = typeof value === 'number' && Number.isFinite(value);
          return excelCell(value, numeric || excelNumericColumn(header) ? 'number' : 'text');
        }).join('') + '</Row>');
      });
      return '<Worksheet ss:Name="' + xmlEscape(excelWorksheetName(table.title, usedNames)) +
        '"><Table ss:ExpandedColumnCount="' + columnCount + '" ss:ExpandedRowCount="' + rows.length +
        '">' + columns + rows.join('') + '</Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">' +
        '<PageSetup><Layout x:Orientation="Landscape" xmlns:x="urn:schemas-microsoft-com:office:excel"/></PageSetup>' +
        '<FitToPage/><Print><FitWidth>1</FitWidth><FitHeight>0</FitHeight></Print></WorksheetOptions></Worksheet>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" ' +
      'xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" ' +
      'xmlns:html="http://www.w3.org/TR/REC-html40">' + styles + sheets + '</Workbook>';
  }
  function exportTables(M, rows, sections) {
    var out = [], data = rows || { appointments: [], bids: [] };
    if (sections.indexOf('kpi') >= 0) {
      out.push({ title: 'Overview & KPI', head: ['Metric', 'Value'], rows: [
        ['Total Bookings', M.stats[0]], ['Completed Bookings', M.stats[1]], ['Pending Bookings', M.stats[2]], ['Cancelled Bookings', M.stats[3]],
        ['Total Bids', M.bstats[0]], ['Accepted Bids', M.bstats[1]], ['Pending Bids', M.bstats[2]], ['Rejected Bids', M.bstats[3]],
        ['Total Revenue', fmt(M.rev[0])], ['Avg Revenue per Booking', fmt(M.rev[1])], ['Revenue Growth', M.rev[2] + '%'], ['Cancelled Revenue', fmt(M.rev[3])]
      ] });
    }
    if (sections.indexOf('earnings') >= 0) {
      out.push({ title: 'Revenue by Department', head: ['Department', 'Revenue'], rows: M.dept.map(function (d) { return [d[0], fmt(d[1])]; }) });
      out.push(M.pay.length
        ? { title: 'Payment Methods', head: ['Method', 'Share'], rows: M.pay.map(function (p) { return [p[0], p[1] + '%']; }) }
        : note('Payment Methods', 'Payment method details are not recorded for hospital appointments.'));
      out.push({ title: 'Revenue Transactions', head: ['Request ID', 'Service', 'Department', 'Amount', 'Status', 'Date & Time'], rows: M.transactions.map(function (t) { return [t[0], t[1], t[2], fmt(t[3]), t[4], t[5]]; }) });
    }
    if (sections.indexOf('appointments') >= 0) {
      out.push({ title: 'Bookings Trend', head: ['Period', 'Bookings'], rows: M.lab.map(function (l, i) { return [l, M.trend[i]]; }) });
      out.push({ title: 'Booking Status', head: ['Status', 'Count'], rows: [['Completed', M.status[0]], ['Upcoming / Confirmed', M.status[1]], ['Pending', M.status[2]], ['Cancelled / No-show', M.status[3]]] });
      out.push({ title: 'Bookings by Service', head: ['Service', 'Bookings'], rows: M.services });
      out.push({ title: 'Appointment Log', head: ['Request ID', 'Patient', 'Service', 'Department', 'Visit Type', 'Date', 'Status', 'Budget', 'Accepted Amount'], rows: data.appointments.map(function (item) {
        return [item.request_id, item.patient, item.service, item.department, item.visit_type, item.date, item.status, fmt(item.budget), fmt(item.amount)];
      }) });
    }
    if (sections.indexOf('patients') >= 0) {
      out.push({ title: 'Patient Analytics', head: ['Patient', 'Request ID', 'Service', 'Visit Type', 'Date', 'Status'], rows: data.appointments.map(function (item) {
        return [item.patient, item.request_id, item.service, item.visit_type, item.date, item.status];
      }) });
    }
    if (sections.indexOf('bids') >= 0) {
      out.push({ title: 'Bid Trend', head: ['Period', 'Bids'], rows: M.blab.map(function (l, i) { return [l, M.btrend[i]]; }) });
      out.push({ title: 'Bid Status', head: ['Status', 'Count'], rows: [['Accepted / Completed', M.bstatus[0]], ['Pending', M.bstatus[1]], ['Rejected', M.bstatus[2]], ['Cancelled / Withdrawn', M.bstatus[3]]] });
      out.push({ title: 'Bid Conversion Rate', head: ['Period', 'Current Period', 'Previous Period'], rows: M.conv.cur.map(function (v, i) { return ['Period ' + (i + 1), v + '%', M.conv.prev[i] + '%']; }) });
      out.push({ title: 'Bid History', head: ['Bid ID', 'Request ID', 'Service', 'Department', 'Amount', 'Status', 'Date'], rows: data.bids.map(function (item) {
        return [item.bid_id, item.request_id, item.service, item.department, fmt(item.amount), item.status, item.date];
      }) });
    }
    if (sections.indexOf('orders') >= 0) out.push(note('Order History', 'Hospital reports currently track appointments and bids; no separate hospital order history is recorded.'));
    return out;
  }

  $('#hrExGenerate').addEventListener('click', function () {
    var sections = $$('#hrSections input:checked').map(function (c) { return c.value; });
    if (!sections.length) { $('#hrExError').style.display = 'block'; return; }
    var f = $('#hrExFrom').value, t = $('#hrExTo').value;
    if (!f || !t) { toast('Select both export dates'); return; }
    if (f > t) { toast('From date cannot be after To date'); return; }
    var printFrame = null;
    if (exFormat === 'pdf') {
      printFrame = document.createElement('iframe');
      printFrame.title = 'Hospital report print view';
      printFrame.setAttribute('aria-hidden', 'true');
      printFrame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0';
      document.body.appendChild(printFrame);
    }
    var removePrintFrame = function () {
      if (printFrame && printFrame.parentNode) printFrame.parentNode.removeChild(printFrame);
      printFrame = null;
    };
    var dateRange = { start: parseIso(f), end: parseIso(t), days: Math.round((parseIso(t) - parseIso(f)) / 864e5) + 1, label: 'Custom' };
    var period = f + ' to ' + t;
    var stamp = new Date().toLocaleString('en-IN');
    var base = exType.replace(/\s+/g, '_') + '_' + iso(new Date());
    var generate = function (payload) {
      var source = normalizeReport(payload);
      var M = calc(source, dateRange);
      var selected = sections;
      if (exType === 'Earnings Statement') selected = sections.filter(function (section) { return section === 'kpi' || section === 'earnings'; });
      else if (exType === 'Patient Analytics') selected = sections.filter(function (section) { return section === 'kpi' || section === 'appointments' || section === 'patients'; });
      var tables = exportTables(M, source.exportRows, selected);
      if (exType === 'Review Summary') tables = [note('Review Summary', 'Review and rating data is not available for hospital appointments.')];
      if (!tables.length) {
        removePrintFrame();
        toast('Select a section included in this report type.');
        return;
      }
      var html = '<h2>' + esc(exType) + '</h2><p>' + esc(HOSPITAL) + '<br>Period: ' + esc(period) + '<br>Generated: ' + esc(stamp) + '</p>' +
        tables.map(function (tb) {
          var colgroup = exFormat === 'xls'
            ? '<colgroup>' + tb.head.map(function (head) {
              var width = excelColumnWidth(head);
              return '<col width="' + width + '" style="width:' + width + 'px">';
            }).join('') + '</colgroup>'
            : '';
          return '<h3>' + esc(tb.title) + '</h3><table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font-size:12px">' +
            colgroup + '<tr>' +
            tb.head.map(function (head) {
              return '<th style="background:#eef5ff;text-align:left">' + esc(head) + '</th>';
            }).join('') + '</tr>' +
            tb.rows.map(function (row) {
              return '<tr>' + row.map(function (cell, index) {
                var header = tb.head[index];
                var style = exFormat === 'xls' && excelNumericColumn(header) ? ' style="text-align:right;white-space:nowrap"' : '';
                var value = exFormat === 'xls' ? safeSpreadsheetValue(cell) : cell === null || cell === undefined ? '' : cell;
                return '<td' + style + '>' + esc(value) + '</td>';
              }).join('') + '</tr>';
            }).join('') + '</table>';
        }).join('');
      if (exFormat === 'csv') {
        var q = function (cell) { return '"' + safeSpreadsheetValue(cell).replace(/"/g, '""') + '"'; };
        var csv = [q(exType), q(HOSPITAL), q('Period: ' + period), q('Generated: ' + stamp), ''];
        tables.forEach(function (tb) {
          csv.push(q(tb.title)); csv.push(tb.head.map(q).join(','));
          tb.rows.forEach(function (row) { csv.push(row.map(q).join(',')); });
          csv.push('');
        });
        download(base + '.csv', csv.join('\r\n'), 'text/csv;charset=utf-8');
      } else if (exFormat === 'xls') {
        download(base + '.xls', spreadsheetXml(tables, exType, HOSPITAL, period, stamp), 'application/vnd.ms-excel;charset=utf-8');
      } else {
        var printDocument = printFrame && printFrame.contentDocument;
        var printWindow = printFrame && printFrame.contentWindow;
        if (!printDocument || !printWindow || typeof printWindow.print !== 'function') {
          removePrintFrame();
          throw new Error('Unable to prepare the report for printing.');
        }
        printDocument.open();
        printDocument.write('<html><head><title>' + esc(base) + '</title><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;padding:24px}table{width:100%;margin-bottom:20px;page-break-inside:auto}tr{page-break-inside:avoid}h2,h3{color:#172b4d}</style></head><body>' + html + '</body></html>');
        printDocument.close();
        printWindow.addEventListener('afterprint', removePrintFrame, { once: true });
        setTimeout(function () {
          if (!printFrame || !printFrame.parentNode) return;
          try {
            printWindow.focus();
            printWindow.print();
          } catch (error) {
            removePrintFrame();
            toast('Unable to open the print dialog.');
          }
        }, 300);
      }
      closeExport();
      toast('Report generated');
    };
    fetchReport({ filter: 'custom', start: f, end: t, includeRows: true }).then(generate).catch(function (error) {
      removePrintFrame();
      toast(error.message || 'Unable to generate report.');
    });
  });

  /* ================= public hook for your backend ================= */
  // Keep the manual data hook available for local UI testing.
  window.HospitalReports = {
    setData: function (patch) { Object.keys(patch || {}).forEach(function (k) { BASE[k] = patch[k]; }); render(); },
    render: render,
    getState: function () { return JSON.parse(JSON.stringify(S)); }
  };

  /* ================= init ================= */
  var qs = new URLSearchParams(window.location.search);
  if (qs.get('view') && VIEW_OPTS.some(function (v) { return v[0] === qs.get('view'); })) setView(qs.get('view'));
  loadReport();
})();

function revenueHtml(M) {
    var d = M.rdelta, BLUE = '#0b8bff', PURPLE = '#6254f5';
    function icon(name, size) { return '<span style="color:' + BLUE + ';display:flex;margin-top:2px">' + ic(name, size) + '</span>'; }
    function dot(c, s) { return '<i style="width:' + s + 'px;height:' + s + 'px;border-radius:50%;background:' + c + ';display:inline-block;flex:none"></i>'; }
    function panel(flex, ico, title, sub, right, body) {
      return '<article class="hr-card" style="flex:' + flex + ';min-width:0;min-height:358px">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px">' +
        '<div style="display:flex;gap:10px">' + ico + '<div><h2 class="hr-h">' + title + '</h2><p class="hr-sub">' + sub + '</p></div></div>' + right + '</div>' + body + '</article>';
    }

    /* ---------- trend chart ---------- */
    function trendSvg() {
      var W = 600, H = 190, left = 38, top = 20, bottom = 166, x0 = 52, x1 = 558;
      var ticks = niceTicks(Math.max.apply(null, M.rtrend.concat(M.rprev, [1000])), [1, 2, 2.5, 5, 10], 5);
      var max = ticks[ticks.length - 1], n = M.rlab.length, every = Math.max(1, Math.ceil(n / 8));
      function x(i) { return n > 1 ? x0 + i * (x1 - x0) / (n - 1) : (x0 + x1) / 2; }
      function y(v) { return bottom - (bottom - top) * v / max; }
      function pts(a) { return a.slice(0, n).map(function (v, i) { return [x(i), y(v)]; }); }
      function text(tx, ty, value, size, color, anchor, weight) {
        return '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="' + anchor + '" font-size="' + size + '" font-weight="' + (weight || 400) + '" fill="' + color + '">' + esc(value) + '</text>';
      }
      var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;margin-top:52px;overflow:visible" role="img" aria-label="Revenue trend">' +
        '<defs><linearGradient id="hrRevFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + BLUE + '" stop-opacity=".14"/><stop offset="1" stop-color="' + BLUE + '" stop-opacity="0"/></linearGradient></defs>';
      ticks.forEach(function (v) {
        s += '<line x1="' + left + '" x2="590" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#eef0f4"/>' + text(26, y(v) + 3, axisMoney(v), 10, '#9ca3af', 'end');
      });
      var cur = pts(M.rtrend), prev = pts(M.rprev);
      if (cur.length) {
        s += '<path d="' + linePath(cur) + 'L' + cur[cur.length - 1][0] + ' ' + bottom + 'L' + cur[0][0] + ' ' + bottom + 'Z" fill="url(#hrRevFill)"/>';
      }
      if (prev.length) {
        s += '<path d="' + linePath(prev) + '" fill="none" stroke="' + PURPLE + '" stroke-width="2" stroke-dasharray="4 4"/>';
        prev.forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="' + PURPLE + '"/>'; });
      }
      if (cur.length) s += '<path d="' + linePath(cur) + '" fill="none" stroke="' + BLUE + '" stroke-width="2" stroke-linejoin="round"/>';
      cur.forEach(function (p, i) {
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="' + BLUE + '"><title>' + esc(M.rlab[i]) + ': ' + fmt(M.rtrend[i]) + '</title></circle>';
        if ((n - 1 - i) % every === 0) {
          s += text(p[0] + (i === 0 || i === n - 1 ? 12 : 0), p[1] - 9, lakh(M.rtrend[i]), 10, '#374151', 'middle', 700);
        }
      });
      M.rlab.forEach(function (label, i) {
        if ((n - 1 - i) % every === 0) s += text(x(i) + (i === 0 ? 14 : i === n - 1 ? -7 : 0), 186, label, 10, '#6b7280', 'middle');
      });
      return s + '</svg>';
    }

    /* ---------- payment donut ---------- */
    function paymentHtml() {
      var colors = [BLUE, PURPLE, '#34c759', '#f59e0b', '#ef4444'];
      var total = sum(M.pay.map(function (p) { return Number(p[1]); }));
      var C = 2 * Math.PI * 60, offset = 0;
      var rings = total ? M.pay.map(function (p, i) {
        var len = C * Number(p[1]) / total;
        var ring = '<circle cx="70" cy="70" r="60" fill="none" stroke="' + colors[i % 5] + '" stroke-width="20" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-offset) + '"/>';
        offset += len;
        return ring;
      }).join('') : '<circle cx="70" cy="70" r="60" fill="none" stroke="#eef2f7" stroke-width="20"/>';
      var legend = total ? M.pay.map(function (p, i) {
        return '<div style="display:flex;align-items:center;gap:12px;font-size:14px;color:#4b5563">' + dot(colors[i % 5], 10) +
          '<span style="min-width:96px">' + esc(p[0]) + '</span><b style="color:#111827">' + Number(p[1]).toFixed(1) + '%</b></div>';
      }).join('') : '<span style="font-size:12px;color:#9ca3af">No payment method data for this period.</span>';
      return '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:42px;min-height:270px">' +
        '<div style="position:relative;width:140px;height:140px">' +
        '<svg width="140" height="140" viewBox="0 0 140 140" style="transform:rotate(-90deg)">' + rings + '</svg>' +
        '<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">' +
        '<b style="font-size:14px;color:#111827">' + fmtS(M.rev[0]) + '</b><span style="font-size:10px;color:#9ca3af">Total</span></div></div>' +
        '<div style="display:flex;flex-direction:column;gap:14px">' + legend + '</div></div>';
    }

    /* ---------- page ---------- */
    var h = '<section class="hr-grid hr-g4">' +
      stat('rupee', '#e8f1ff', '#1683ff', 'Total Revenue', fmt(M.rev[0]), d[0]) +
      stat('rupee', '#e6f8ee', '#16a34a', 'Avg Revenue per Booking', fmt(M.rev[1]), d[1]) +
      stat('clock', '#fff6dc', '#f5b400', 'Revenue Growth', M.rev[2] + '%', d[2]) +
      stat('ban', '#ffe8e8', '#ef4444', 'Cancelled Revenue', fmt(M.rev[3]), d[3]) + '</section>';

    var legend = '<div style="display:flex;flex-wrap:wrap;gap:14px;font-size:11px;font-weight:600;color:#374151">' +
      '<span style="display:flex;align-items:center;gap:6px">' + dot(BLUE, 10) + 'Revenue</span>' +
      '<span style="display:flex;align-items:center;gap:6px">' + dot(PURPLE, 10) + 'Previous Period [ ' + esc(M.r.label) + ' ]</span></div>';

    h += '<section style="display:flex;flex-wrap:wrap;gap:14px">' +
      panel('7 1 480px', icon('bars', 20), 'Revenue Trend', 'Your revenue over the selected period', legend, trendSvg()) +
      panel('6 1 380px', icon('rupee', 20), 'Payment Method Breakdown', 'Share of payments received', '', paymentHtml()) + '</section>';

    h += card('Revenue by Department', 'Contribution by department', hbars(M.dept, { money: true }), { icon: icon('grid', 16) });

    var rows = S.txAll ? M.transactions : M.transactions.slice(0, 3);
    h += '<article class="hr-card" style="padding:0;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;padding:18px 20px 14px"><div><h2 class="hr-h">' + icon('clock', 18) + 'Recent Transactions</h2><p class="hr-sub">Latest revenue transactions</p></div>' +
      (M.transactionCount > 3 ? '<a class="hr-link" id="hrTxToggle">' + (S.txLoading ? 'Loading…' : S.txAll ? 'Show less' : 'View All →') + '</a>' : '') + '</div>' +
      '<div class="hr-scroll"><table class="hr-table"><thead><tr><th>Request ID</th><th>Service</th><th>Department</th><th>Amount</th><th>Status</th><th>Date &amp; Time</th></tr></thead><tbody>' +
      rows.map(function (t) {
        var statusClass = ['accepted', 'completed'].indexOf(String(t[4]).toLowerCase()) >= 0 ? 'paid' : 'pending';
        return '<tr><td>' + esc(t[0]) + '</td><td><b>' + esc(t[1]) + '</b></td><td>' + esc(t[2]) + '</td><td><b>' + fmtS(t[3]) + '</b></td><td><span class="hr-pill ' + statusClass + '">' + esc(t[4]) + '</span></td><td>' + esc(t[5]) + '</td></tr>';
      }).join('') + (rows.length ? '' : '<tr><td colspan="6" style="text-align:center;padding:24px">No revenue records for this period.</td></tr>') + '</tbody></table></div></article>';
    return h;
  }