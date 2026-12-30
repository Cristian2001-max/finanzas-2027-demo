/* Gráficos SVG pastel estilo iOS para Nuestra Cuenta (Dona, Líneas con puntos y Barras) */
window.FinCharts = (() => {
  const PASTEL_PALETTE = [
    '#4ECDC4', // verde agua
    '#B7A4F9', // lavanda
    '#F6A6B9', // rosado suave
    '#6ED7D3', // turquesa
    '#F8C697', // durazno crema
    '#8BD8B5', // menta
    '#9BC5F8', // cielo pastel
    '#E2A9E5', // lila suave
  ];

  function isLightTheme() {
    const t = document.documentElement.dataset.theme;
    return t !== 'dark';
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

    const r = 58;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const gap = slices.length > 1 ? 2.5 : 0;
    const segments = slices.map((it, idx) => {
      const pct = Number(it.amount_cop || 0) / total;
      const dash = Math.max(2, pct * circ - gap);
      const col = PASTEL_PALETTE[idx % PASTEL_PALETTE.length];
      const seg = `<circle cx="80" cy="80" r="${r}" fill="none" stroke="${col}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="round" transform="rotate(-90 80 80)"><title>${it.category}: ${fmtMoney(it.amount_cop)} (${it.pct}%)</title></circle>`;
      offset += pct * circ;
      return seg;
    }).join('');

    const trackCol = isLightTheme() ? '#F0F3F6' : 'rgba(148,163,184,0.14)';
    const legend = slices.map((it, idx) => {
      const col = PASTEL_PALETTE[idx % PASTEL_PALETTE.length];
      return `<div class="donut-row">
        <span class="donut-label">
          <span class="dot" style="background:${col}"></span>
          <span class="donut-cat-name">${it.category}</span>
        </span>
        <span class="donut-val">
          <strong class="mono">${fmtMoney(it.amount_cop, true)}</strong>
          <span class="donut-pct">${it.pct}%</span>
        </span>
      </div>`;
    }).join('');

    container.innerHTML = `
      <div class="donut-wrap">
        <div class="donut-svg-box">
          <svg width="160" height="160" viewBox="0 0 160 160" aria-label="Gráfico de gastos por categoría">
            <circle cx="80" cy="80" r="${r}" fill="none" stroke="${trackCol}" stroke-width="18"/>
            ${segments}
            <text x="80" y="74" text-anchor="middle" fill="var(--muted)" font-size="10.5" font-weight="600">Total gastos</text>
            <text x="80" y="93" text-anchor="middle" fill="var(--text)" font-size="13.5" font-weight="800">${fmtMoney(total, true)}</text>
          </svg>
        </div>
        <div class="donut-legend">${legend}</div>
      </div>`;
  }

  function renderMonthlyLineChart(container, series, fmtMoney) {
    if (!container) return;
    const list = series || [];
    if (!list.length) {
      container.innerHTML = '<div class="empty-state">Sin datos mensuales disponibles.</div>';
      return;
    }
    const W = Math.max(460, list.length * 76);
    const H = 224;
    const padL = 56;
    const padR = 24;
    const padT = 22;
    const padB = 34;
    const maxVal = Math.max(100000, ...list.map((m) => Math.max(m.income_cop || 0, m.expenses_cop || 0))) * 1.15;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yAt = (v) => H - padB - (v / maxVal) * plotH;
    const xAt = (i) => (list.length === 1 ? padL + plotW / 2 : padL + (i / (list.length - 1)) * plotW);

    const gridCol = isLightTheme() ? 'rgba(31, 53, 60, 0.07)' : 'rgba(148,163,184,0.14)';
    const axisCol = isLightTheme() ? '#7A8D96' : '#94a3b8';
    const incCol = '#38B2A6';
    const expCol = '#EC8DA4';
    const pointStroke = isLightTheme() ? '#FFFFFF' : '#18252E';

    const gridLines = [0.25, 0.5, 0.75, 1.0].map((f) => {
      const y = yAt(maxVal * f);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-dasharray="3 5"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${axisCol}" font-size="10">${fmtMoney(maxVal * f, true)}</text>`;
    }).join('');

    const incPts = list.map((m, i) => ({ x: xAt(i), y: yAt(m.income_cop || 0), v: m.income_cop || 0, lbl: m.label }));
    const expPts = list.map((m, i) => ({ x: xAt(i), y: yAt(m.expenses_cop || 0), v: m.expenses_cop || 0, lbl: m.label }));

    const toPath = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const toArea = (pts) => {
      if (pts.length < 2) return '';
      const base = H - padB;
      return `${toPath(pts)} L${pts[pts.length - 1].x.toFixed(1)},${base} L${pts[0].x.toFixed(1)},${base} Z`;
    };

    const xLabels = list.map((m, i) => `<text x="${xAt(i).toFixed(1)}" y="${H - 11}" text-anchor="middle" fill="${axisCol}" font-size="10.5" font-weight="600">${m.label}</text>`).join('');
    const incDots = incPts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${incCol}" stroke="${pointStroke}" stroke-width="2.2"><title>${p.lbl} · Ingresos: ${fmtMoney(p.v)}</title></circle>`).join('');
    const expDots = expPts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${expCol}" stroke="${pointStroke}" stroke-width="2.2"><title>${p.lbl} · Gastos: ${fmtMoney(p.v)}</title></circle>`).join('');

    container.innerHTML = `
      <div class="chart-scroll-wrap">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;min-width:${Math.min(W, 420)}px" aria-label="Evolución mensual de ingresos y gastos">
          <defs>
            <linearGradient id="ncIncArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#4ECDC4" stop-opacity="0.24"/>
              <stop offset="100%" stop-color="#4ECDC4" stop-opacity="0.01"/>
            </linearGradient>
            <linearGradient id="ncExpArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#F6A6B9" stop-opacity="0.22"/>
              <stop offset="100%" stop-color="#F6A6B9" stop-opacity="0.01"/>
            </linearGradient>
          </defs>
          ${gridLines}
          ${incPts.length > 1 ? `<path d="${toArea(incPts)}" fill="url(#ncIncArea)"/>` : ''}
          ${expPts.length > 1 ? `<path d="${toArea(expPts)}" fill="url(#ncExpArea)"/>` : ''}
          ${incPts.length > 1 ? `<path d="${toPath(incPts)}" fill="none" stroke="${incCol}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
          ${expPts.length > 1 ? `<path d="${toPath(expPts)}" fill="none" stroke="${expCol}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
          ${incDots}
          ${expDots}
          ${xLabels}
        </svg>
      </div>
      <div class="chart-legend-row">
        <span><span class="dot" style="background:${incCol}"></span> Ingresos</span>
        <span><span class="dot" style="background:${expCol}"></span> Gastos</span>
      </div>`;
  }

  function renderMonthlyComparisonBars(container, series, fmtMoney) {
    if (!container) return;
    const list = series || [];
    if (!list.length) {
      container.innerHTML = '<div class="empty-state">Sin datos mensuales disponibles.</div>';
      return;
    }
    const W = Math.max(460, list.length * 64);
    const H = 224;
    const padL = 56;
    const padR = 16;
    const padT = 22;
    const padB = 34;
    const maxVal = Math.max(100000, ...list.map((m) => Math.max(m.income_cop || 0, m.expenses_cop || 0))) * 1.15;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yAt = (v) => H - padB - (v / maxVal) * plotH;

    const gridCol = isLightTheme() ? 'rgba(31, 53, 60, 0.07)' : 'rgba(148,163,184,0.14)';
    const axisCol = isLightTheme() ? '#7A8D96' : '#94a3b8';
    const incCol = '#4ECDC4';
    const expCol = '#F6A6B9';

    const gridLines = [0.25, 0.5, 0.75, 1.0].map((f) => {
      const y = yAt(maxVal * f);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-dasharray="3 5"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${axisCol}" font-size="10">${fmtMoney(maxVal * f, true)}</text>`;
    }).join('');

    const step = plotW / list.length;
    const barW = Math.min(20, Math.max(9, step * 0.28));
    const bars = list.map((m, i) => {
      const cx = padL + step * i + step / 2;
      const hInc = Math.max(3, ((m.income_cop || 0) / maxVal) * plotH);
      const hExp = Math.max(3, ((m.expenses_cop || 0) / maxVal) * plotH);
      const yInc = H - padB - hInc;
      const yExp = H - padB - hExp;
      return `
        <rect x="${(cx - barW - 2.5).toFixed(1)}" y="${yInc.toFixed(1)}" width="${barW.toFixed(1)}" height="${hInc.toFixed(1)}" rx="6" fill="${incCol}">
          <title>${m.label} · Ingresos: ${fmtMoney(m.income_cop)}</title>
        </rect>
        <rect x="${(cx + 2.5).toFixed(1)}" y="${yExp.toFixed(1)}" width="${barW.toFixed(1)}" height="${hExp.toFixed(1)}" rx="6" fill="${expCol}">
          <title>${m.label} · Gastos: ${fmtMoney(m.expenses_cop)}</title>
        </rect>
        <text x="${cx.toFixed(1)}" y="${H - 11}" text-anchor="middle" fill="${axisCol}" font-size="10.5" font-weight="600">${m.label}</text>`;
    }).join('');

    container.innerHTML = `
      <div class="chart-scroll-wrap">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;min-width:${Math.min(W, 420)}px" aria-label="Comparación mensual de ingresos y gastos">
          ${gridLines}
          ${bars}
        </svg>
      </div>
      <div class="chart-legend-row">
        <span><span class="dot" style="background:${incCol}"></span> Ingresos</span>
        <span><span class="dot" style="background:${expCol}"></span> Gastos</span>
      </div>`;
  }

  return { renderCategoryDonut, renderMonthlyLineChart, renderMonthlyComparisonBars };
})();
