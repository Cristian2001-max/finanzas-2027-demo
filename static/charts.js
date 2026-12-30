/* Gráficos SVG minimalistas y responsivos para Nuestra Cuenta (sin dependencias externas) */
window.FinCharts = (() => {
  const PASTEL_PALETTE = [
    '#3AB0A2', '#F29CB0', '#7EC8C0', '#F5BE90', '#A3BFFA', '#D6A4E8', '#8CD3B0', '#F4B6C2',
  ];

  function isLightTheme() {
    const t = document.documentElement.dataset.theme;
    return t === 'nuestra-cuenta' || t === 'warm-light';
  }

  function renderCategoryDonut(container, categories, fmtMoney, emptyText = 'Sin gastos registrados en este periodo.') {
    if (!container) return;
    const list = (categories || []).filter((c) => Number(c.amount_cop || 0) > 0);
    if (!list.length) {
      container.innerHTML = `<div class="empty-state">✨ ${emptyText}</div>`;
      return;
    }
    const total = list.reduce((acc, c) => acc + Number(c.amount_cop || 0), 0) || 1;
    const top = list.slice(0, 6);
    const rest = list.slice(6).reduce((acc, c) => acc + Number(c.amount_cop || 0), 0);
    const slices = rest > 0
      ? [...top, { category: 'Otras', emoji: '📦', amount_cop: rest, pct: Math.round((rest / total) * 1000) / 10 }]
      : top;

    const r = 62;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const segments = slices.map((it, idx) => {
      const pct = Number(it.amount_cop || 0) / total;
      const dash = pct * circ;
      const col = PASTEL_PALETTE[idx % PASTEL_PALETTE.length];
      const seg = `<circle cx="84" cy="84" r="${r}" fill="none" stroke="${col}" stroke-width="19" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt" transform="rotate(-90 84 84)"><title>${it.category}: ${fmtMoney(it.amount_cop)} (${it.pct}%)</title></circle>`;
      offset += dash;
      return seg;
    }).join('');

    const trackCol = isLightTheme() ? '#EFE9DF' : 'rgba(148,163,184,0.14)';
    const legend = slices.map((it, idx) => {
      const col = PASTEL_PALETTE[idx % PASTEL_PALETTE.length];
      return `<div class="donut-row">
        <span class="donut-label"><span class="dot" style="background:${col}"></span><span>${it.emoji || '🏷️'} ${it.category}</span></span>
        <span class="mono donut-val"><strong>${fmtMoney(it.amount_cop, true)}</strong> <span class="card-sub">(${it.pct}%)</span></span>
      </div>`;
    }).join('');

    container.innerHTML = `
      <div class="donut-wrap">
        <svg width="168" height="168" viewBox="0 0 168 168" style="flex-shrink:0" aria-label="Gráfico de gastos por categoría">
          <circle cx="84" cy="84" r="${r}" fill="none" stroke="${trackCol}" stroke-width="19"/>
          ${segments}
          <text x="84" y="78" text-anchor="middle" fill="var(--muted)" font-size="11" font-weight="600">Total gastos</text>
          <text x="84" y="98" text-anchor="middle" fill="var(--text)" font-size="13.5" font-weight="800">${fmtMoney(total, true)}</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>`;
  }

  function renderMonthlyComparisonBars(container, series, fmtMoney) {
    if (!container) return;
    const list = series || [];
    if (!list.length) {
      container.innerHTML = '<div class="empty-state">Sin datos mensuales disponibles.</div>';
      return;
    }
    const W = Math.max(480, list.length * 64);
    const H = 228;
    const padL = 58;
    const padR = 16;
    const padT = 22;
    const padB = 34;
    const maxVal = Math.max(100000, ...list.map((m) => Math.max(m.income_cop || 0, m.expenses_cop || 0))) * 1.12;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yAt = (v) => H - padB - (v / maxVal) * plotH;

    const gridCol = isLightTheme() ? 'rgba(38,50,56,0.08)' : 'rgba(148,163,184,0.14)';
    const axisCol = isLightTheme() ? '#60747E' : '#94a3b8';
    const incCol = '#3AB0A2';
    const expCol = '#F29CB0';

    const gridLines = [0.25, 0.5, 0.75, 1.0].map((f) => {
      const y = yAt(maxVal * f);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-dasharray="3 4"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${axisCol}" font-size="10">${fmtMoney(maxVal * f, true)}</text>`;
    }).join('');

    const step = plotW / list.length;
    const barW = Math.min(20, Math.max(8, step * 0.28));
    const bars = list.map((m, i) => {
      const cx = padL + step * i + step / 2;
      const hInc = Math.max(2, ((m.income_cop || 0) / maxVal) * plotH);
      const hExp = Math.max(2, ((m.expenses_cop || 0) / maxVal) * plotH);
      const yInc = H - padB - hInc;
      const yExp = H - padB - hExp;
      return `
        <rect x="${(cx - barW - 2).toFixed(1)}" y="${yInc.toFixed(1)}" width="${barW.toFixed(1)}" height="${hInc.toFixed(1)}" rx="5" fill="${incCol}">
          <title>${m.label} · Ingresos: ${fmtMoney(m.income_cop)}</title>
        </rect>
        <rect x="${(cx + 2).toFixed(1)}" y="${yExp.toFixed(1)}" width="${barW.toFixed(1)}" height="${hExp.toFixed(1)}" rx="5" fill="${expCol}">
          <title>${m.label} · Gastos: ${fmtMoney(m.expenses_cop)}</title>
        </rect>
        <text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="${axisCol}" font-size="10.5" font-weight="600">${m.label}</text>`;
    }).join('');

    container.innerHTML = `
      <div class="chart-scroll-wrap">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;min-width:${Math.min(W, 440)}px" aria-label="Comparación mensual de ingresos y gastos">
          ${gridLines}
          ${bars}
        </svg>
      </div>
      <div class="chart-legend-row">
        <span><span class="dot" style="background:${incCol}"></span> Ingresos</span>
        <span><span class="dot" style="background:${expCol}"></span> Gastos</span>
      </div>`;
  }

  return { renderCategoryDonut, renderMonthlyComparisonBars };
})();
