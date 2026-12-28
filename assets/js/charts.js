/**
 * MoneyManager High-End Interactive Graphics (Chart.js 4 + SVG Gauges)
 */

window.MMCharts = {
  instances: {},

  destroy(id) {
    if (this.instances[id]) {
      this.instances[id].destroy();
      delete this.instances[id];
    }
  },

  isDark() {
    return document.documentElement.classList.contains('dark');
  },

  categoryColors: {
    Food: '#10B981',
    Transportation: '#3B82F6',
    Shopping: '#EC4899',
    Education: '#8B5CF6',
    Entertainment: '#F59E0B',
    Bills: '#EF4444',
    Health: '#14B8A6',
    Travel: '#6366F1',
    Personal: '#F97316',
    Other: '#64748B',
  },

  renderRadialGauge(pct, color = '#10B981', size = 120, stroke = 10) {
    const clamped = Math.max(0, Math.min(100, pct));
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const offset = circ - (clamped / 100) * circ;
    return `
      <svg width="${size}" height="${size}" class="-rotate-90 shrink-0">
        <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="currentColor" stroke-width="${stroke}" class="text-slate-200 dark:text-slate-800" />
        <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
          stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" class="gauge-ring" />
      </svg>
    `;
  },

  renderDashboardChart(canvasId, mode, expenses, fmtCurrency) {
    this.destroy(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dark = this.isDark();
    const gridColor = dark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)';
    const textColor = dark ? '#94A3B8' : '#64748B';

    let labels = [];
    let values = [];

    if (mode === 'daily') {
      const map = {};
      for (let i = 13; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        map[key] = 0;
      }
      expenses.forEach(e => {
        if (map[e.expense_date] !== undefined) map[e.expense_date] += Number(e.amount);
      });
      labels = Object.keys(map).map(d => d.slice(5));
      values = Object.values(map);

      const grad = ctx.createLinearGradient(0, 0, 0, 280);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.42)');
      grad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

      this.instances[canvasId] = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Daily Spend',
            data: values,
            borderColor: '#10B981',
            borderWidth: 3,
            backgroundColor: grad,
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointHoverRadius: 7,
            pointBackgroundColor: '#10B981',
            pointBorderColor: dark ? '#0B1323' : '#FFFFFF',
            pointBorderWidth: 2,
          }]
        },
        options: this._commonOptions(gridColor, textColor, fmtCurrency)
      });
    } else if (mode === 'weekly') {
      const weeks = [];
      for (let w = 7; w >= 0; w--) {
        const end = new Date();
        end.setDate(end.getDate() - w * 7);
        const start = new Date(end);
        start.setDate(end.getDate() - 6);
        const sStr = start.toISOString().slice(0, 10);
        const eStr = end.toISOString().slice(0, 10);
        const sum = expenses.filter(e => e.expense_date >= sStr && e.expense_date <= eStr)
                            .reduce((a, b) => a + Number(b.amount), 0);
        weeks.push({ label: `W-${w === 0 ? 'Now' : w}`, total: sum });
      }
      labels = weeks.map(w => w.label);
      values = weeks.map(w => w.total);

      const grad = ctx.createLinearGradient(0, 0, 0, 280);
      grad.addColorStop(0, '#6366F1');
      grad.addColorStop(1, '#10B981');

      this.instances[canvasId] = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Weekly Spend',
            data: values,
            backgroundColor: grad,
            borderRadius: 10,
            borderSkipped: false,
          }]
        },
        options: this._commonOptions(gridColor, textColor, fmtCurrency)
      });
    } else if (mode === 'monthly') {
      const map = {};
      for (let m = 5; m >= 0; m--) {
        const d = new Date();
        d.setMonth(d.getMonth() - m);
        const ym = d.toISOString().slice(0, 7);
        map[ym] = 0;
      }
      expenses.forEach(e => {
        const ym = (e.expense_date || '').slice(0, 7);
        if (map[ym] !== undefined) map[ym] += Number(e.amount);
      });
      labels = Object.keys(map);
      values = Object.values(map);

      this.instances[canvasId] = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Monthly Spend',
            data: values,
            backgroundColor: 'rgba(16, 185, 129, 0.85)',
            hoverBackgroundColor: '#34D399',
            borderRadius: 12,
          }]
        },
        options: this._commonOptions(gridColor, textColor, fmtCurrency)
      });
    } else if (mode === 'category') {
      const catMap = {};
      expenses.forEach(e => {
        catMap[e.category] = (catMap[e.category] || 0) + Number(e.amount);
      });
      const entries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
      labels = entries.map(e => e[0]);
      values = entries.map(e => e[1]);
      const bgColors = labels.map(l => this.categoryColors[l] || '#64748B');

      this.instances[canvasId] = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data: values,
            backgroundColor: bgColors,
            borderWidth: 3,
            borderColor: dark ? '#0F172A' : '#FFFFFF',
            hoverOffset: 8,
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '66%',
          plugins: {
            legend: {
              position: 'right',
              labels: { color: textColor, font: { family: 'Plus Jakarta Sans', size: 12, weight: '600' }, padding: 14, usePointStyle: true }
            },
            tooltip: {
              backgroundColor: dark ? '#1E293B' : '#0F172A',
              padding: 12,
              cornerRadius: 12,
              callbacks: {
                label: (ctxItem) => ` ${ctxItem.label}: ${fmtCurrency(ctxItem.raw)}`
              }
            }
          }
        }
      });
    }
  },

  _commonOptions(gridColor, textColor, fmtCurrency) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0F172A',
          titleColor: '#F8FAFC',
          bodyColor: '#34D399',
          borderColor: 'rgba(16,185,129,0.35)',
          borderWidth: 1,
          padding: 12,
          cornerRadius: 12,
          displayColors: false,
          callbacks: {
            label: (ctxItem) => fmtCurrency(ctxItem.raw)
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: textColor, font: { family: 'Plus Jakarta Sans', size: 11 } }
        },
        y: {
          beginAtZero: true,
          grid: { color: gridColor },
          ticks: {
            color: textColor,
            font: { family: 'JetBrains Mono', size: 11 },
            callback: (val) => fmtCurrency(val)
          }
        }
      }
    };
  }
};
