/* Gráficos SVG responsivos sin dependencias externas para Finanzas 2027 */
window.FinCharts = (() => {
  function isMonAiLight() {
    return document.documentElement.dataset.theme === 'warm-light';
  }

  function renderRuleBars(container, ruleSplit, fmtMoney) {
    const warm = isMonAiLight();
    const rows = [
      { key: 'needs', label: 'Necesidades Fijas', color: warm ? '#38bdf8' : '#38bdf8' },
      { key: 'wants', label: 'Deseos / Estilo de Vida', color: warm ? '#FF7161' : '#f59e0b' },
      { key: 'savings', label: 'Ahorro e Inversión', color: warm ? '#10b981' : '#10b981' },
    ];
    container.innerHTML = rows.map(r => {
      const actual = ruleSplit.actual_pct[r.key] || 0;
      const target = ruleSplit.target[r.key] || 0;
      const valCop = ruleSplit.actual_cop[r.key] || 0;
      const budCop = ruleSplit.budget_cop[r.key] || 0;
      const over = (r.key !== 'savings' && actual > target) || (r.key === 'savings' && actual < target);
      const barW = Math.min(100, actual);
      const markerLeft = Math.min(98, target);
      return `
        <div class="bar-row">
          <div class="bar-labels">
            <span><strong>${r.label}</strong> <span class="card-sub">(Meta ${target}%)</span></span>
            <span class="mono" style="color:${over ? 'var(--rose)' : 'var(--text)'}">${actual}% · ${fmtMoney(valCop)} <span class="card-sub">/ ${fmtMoney(budCop)}</span></span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${barW}%; background:${r.color};"></div>
            <div title="Meta ${target}%" style="position:absolute; top:0; bottom:0; left:${markerLeft}%; width:2px; background:var(--text); opacity:0.65;"></div>
          </div>
        </div>`;
    }).join('');
  }

  function renderThreeBucketsDonut(container, buckets, names, fmtMoney) {
    const warm = isMonAiLight();
    const items = [
      { key: 'ours', label: 'Nuestro (Común)', val: buckets.ours || 0, color: warm ? '#F05B53' : '#10b981' },
      { key: 'mine', label: `Mío (${names.A})`, val: buckets.mine || 0, color: warm ? '#38bdf8' : '#38bdf8' },
      { key: 'yours', label: `Tuyo (${names.B})`, val: buckets.yours || 0, color: warm ? '#FFAD61' : '#a78bfa' },
    ];
    const total = items.reduce((a, b) => a + b.val, 0) || 1;
    const r = 64, c = 2 * Math.PI * r;
    let offset = 0;
    const circles = items.map(it => {
      const pct = it.val / total;
      const dash = pct * c;
      const seg = `<circle cx="84" cy="84" r="${r}" fill="none" stroke="${it.color}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 84 84)"/>`;
      offset += dash;
      return seg;
    }).join('');

    const legend = items.map(it => {
      const p = ((it.val / total) * 100).toFixed(1);
      return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(148,163,184,0.1)">
        <span style="display:flex;align-items:center;gap:8px"><span style="width:10px;height:10px;border-radius:99px;background:${it.color};display:inline-block"></span>${it.label}</span>
        <span class="mono"><strong>${fmtMoney(it.val)}</strong> <span class="card-sub">(${p}%)</span></span>
      </div>`;
    }).join('');

    container.innerHTML = `
      <div class="donut-wrap">
        <svg width="168" height="168" viewBox="0 0 168 168" style="flex-shrink:0">
          <circle cx="84" cy="84" r="${r}" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="18"/>
          ${circles}
          <text x="84" y="80" text-anchor="middle" fill="var(--muted)" font-size="11">Total Mes</text>
          <text x="84" y="98" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="700">${fmtMoney(total)}</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>`;
  }

  function renderProjectionChart(container, proj, fmtMoney) {
    const months = proj.months || [];
    if (!months.length) { container.innerHTML = ''; return; }
    const W = 760, H = 260, padL = 62, padR = 24, padT = 22, padB = 34;
    const maxVal = Math.max(
      proj.total_goals_target_cop || 0,
      ...months.map(m => Math.max(m.acc_base_cop, m.acc_whatif_cop))
    ) * 1.08 || 1;
    const xAt = i => padL + (i / (months.length - 1)) * (W - padL - padR);
    const yAt = v => H - padB - (v / maxVal) * (H - padT - padB);

    const basePts = months.map((m, i) => `${xAt(i).toFixed(1)},${yAt(m.acc_base_cop).toFixed(1)}`).join(' ');
    const wfPts = months.map((m, i) => `${xAt(i).toFixed(1)},${yAt(m.acc_whatif_cop).toFixed(1)}`).join(' ');
    const wfArea = `${padL},${H - padB} ${wfPts} ${xAt(months.length - 1).toFixed(1)},${H - padB}`;

    const warm = isMonAiLight();
    const accent = warm ? '#F05B53' : '#10b981';
    const baseCol = warm ? '#9ca3af' : '#64748b';
    const goalCol = warm ? '#d97706' : '#f59e0b';
    const goalTxt = warm ? '#b45309' : '#fcd34d';
    const primaCol = warm ? '#0284c7' : '#38bdf8';
    const gridCol = warm ? 'rgba(0,0,0,0.08)' : 'rgba(148,163,184,0.12)';
    const axisCol = warm ? 'rgba(0,0,0,0.55)' : '#94a3b8';

    const gridLines = [0.25, 0.5, 0.75, 1.0].map(f => {
      const y = yAt(maxVal * f);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-dasharray="3 4"/>
              <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${axisCol}" font-size="10">${fmtMoney(maxVal * f, true)}</text>`;
    }).join('');

    const goalY = yAt(proj.total_goals_target_cop);
    const goalLine = proj.total_goals_target_cop > 0
      ? `<line x1="${padL}" y1="${goalY.toFixed(1)}" x2="${W - padR}" y2="${goalY.toFixed(1)}" stroke="${goalCol}" stroke-width="1.5" stroke-dasharray="5 4"/>
         <text x="${W - padR}" y="${(goalY - 6).toFixed(1)}" text-anchor="end" fill="${goalTxt}" font-size="10.5" font-weight="700">Meta total 2027: ${fmtMoney(proj.total_goals_target_cop, true)}</text>`
      : '';

    const xLabels = months.map((m, i) => {
      const x = xAt(i);
      const yW = yAt(m.acc_whatif_cop);
      const primaTag = m.has_prima ? `<text x="${x.toFixed(1)}" y="${(yW - 10).toFixed(1)}" text-anchor="middle" fill="${primaCol}" font-size="9.5" font-weight="700">Prima</text>` : '';
      return `<circle cx="${x.toFixed(1)}" cy="${yW.toFixed(1)}" r="3.8" fill="${accent}"><title>${m.label} 2027 · What-If: ${fmtMoney(m.acc_whatif_cop)} | Base: ${fmtMoney(m.acc_base_cop)}</title></circle>
              ${primaTag}
              <text x="${x.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="${axisCol}" font-size="11">${m.label}</text>`;
    }).join('');

    container.innerHTML = `
      <div class="chart-scroll-wrap">
      <svg class="proj-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
        <defs>
          <linearGradient id="wfGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${goalLine}
        <polygon points="${wfArea}" fill="url(#wfGrad)"/>
        <polyline points="${basePts}" fill="none" stroke="${baseCol}" stroke-width="2" stroke-dasharray="5 4"/>
        <polyline points="${wfPts}" fill="none" stroke="${accent}" stroke-width="2.8"/>
        ${xLabels}
      </svg>
      </div>
      <div style="display:flex;gap:12px 16px;font-size:12px;color:var(--muted);margin-top:8px;flex-wrap:wrap">
        <span><span style="color:${accent}">━━</span> Escenario What-If (${fmtMoney(proj.final_whatif_cop)})</span>
        <span><span style="color:${baseCol}">╌╌</span> Escenario Base (${fmtMoney(proj.final_base_cop)})</span>
        <span><span style="color:${goalCol}">╌╌</span> Suma Metas 2027</span>
      </div>`;
  }

  return { renderRuleBars, renderThreeBucketsDonut, renderProjectionChart };
})();
