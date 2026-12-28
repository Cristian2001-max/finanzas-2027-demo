/* Controlador SPA Finanzas 2027 Colombia — Individual & Pareja */
(() => {
  const state = {
    data: null,
    view: 'dashboard',
    displayCurrency: 'COP',
    projection: null,
  };

  const VIEW_META = {
    dashboard: ['Dashboard Ejecutivo', 'Plan financiero 2027 · Págate Primero + 50/30/20 + Alertas'],
    transactions: ['Movimientos & Gastos Hormiga', 'Control multi-moneda (COP/USD/BRL) con detector de micro-leaks'],
    couple: ['Centro de Pareja', 'Reparto Proporcional / 50-50 / Personalizado · Tuyo, Mío y Nuestro'],
    goals: ['Bolsillos & Metas 2027', 'Sobres con hitos, Brasil 2027 (BRL) y simulador E.A. Colombia'],
    projection: ['Flujo de Caja & Proyección 2027', '12 meses con primas Colombia + simulador What-If'],
    settings: ['Ajustes, Tasas & Exportación', 'Tasas FX editables, perfiles, respaldo JSON/CSV y datos demo'],
  };

  const $ = (id) => document.getElementById(id);
  const toast = (msg) => {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2800);
  };

  function fx() {
    return (state.data && state.data.config && state.data.config.fx_rates) || { USD_COP: 3396, BRL_COP: 596.5 };
  }
  function fromCop(cop, cur = state.displayCurrency) {
    const r = fx();
    if (cur === 'USD') return cop / (r.USD_COP || 3396);
    if (cur === 'BRL') return cop / (r.BRL_COP || 596.5);
    return cop;
  }
  function toCop(val, cur) {
    const r = fx();
    if (cur === 'USD') return val * (r.USD_COP || 3396);
    if (cur === 'BRL') return val * (r.BRL_COP || 596.5);
    return val;
  }
  function fmtMoney(cop, compact = false, curOverride = null) {
    const cur = curOverride || state.displayCurrency;
    const val = fromCop(Number(cop || 0), cur);
    if (cur === 'COP') {
      if (compact && Math.abs(val) >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
      return `$${Math.round(val).toLocaleString('es-CO')} COP`;
    }
    const sym = cur === 'BRL' ? 'R$' : 'US$';
    if (compact && Math.abs(val) >= 1000) return `${sym}${(val / 1000).toFixed(1)}k`;
    return `${sym}${val.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
  }
  function memberNames() {
    const ms = (state.data && state.data.config && state.data.config.members) || [];
    const a = ms.find(m => m.id === 'A') || { name: 'Cristian' };
    const b = ms.find(m => m.id === 'B') || { name: 'Pareja' };
    return { A: a.name, B: b.name };
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || 'Error de servidor');
    }
    return res.json();
  }

  function setView(view) {
    state.view = view;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${view}`));
    const [h, sub] = VIEW_META[view] || ['Finanzas 2027', ''];
    $('view-heading').textContent = h;
    $('view-subheading').textContent = sub;
    if (view === 'projection') runProjection();
    if (view === 'goals') runYieldSim();
  }

  function renderAll() {
    if (!state.data) return;
    const { config, summary, couple, goals, alerts } = state.data;
    $('sb-usd').textContent = Number(config.fx_rates.USD_COP).toLocaleString('es-CO');
    $('sb-brl').textContent = Number(config.fx_rates.BRL_COP).toLocaleString('es-CO');
    document.querySelectorAll('#mode-switch .seg-opt').forEach(b => b.classList.toggle('active', b.dataset.mode === config.mode));
    document.querySelectorAll('#currency-switch .seg-opt').forEach(b => b.classList.toggle('active', b.dataset.cur === state.displayCurrency));

    renderDashboard(config, summary, couple, goals, alerts);
    renderTransactions();
    renderCouple(couple);
    renderGoals(goals);
    renderSettings(config);
  }

  function renderDashboard(config, s, couple, goals, alerts) {
    const modeTag = config.mode === 'pareja' ? 'Hogar Completo' : `Individual (${memberNames().A})`;
    const kpis = [
      { label: 'Tasa de Ahorro Real', pill: modeTag, pClass: 'pill-emerald', val: `${s.saving_rate_pct}%`, meta: `Ahorrado: ${fmtMoney(s.savings_cop)} de ${fmtMoney(s.income_cop)}` },
      { label: 'Dinero Libre Real (Págate Primero)', pill: 'Post-Fijos', pClass: 'pill-cyan', val: fmtMoney(s.free_money_cop), meta: `Ingresos - Fijos - Metas · Saldo neto ${fmtMoney(s.net_balance_cop)}` },
      { label: 'Safe-to-Spend Diario', pill: `${s.days_remaining}d rest.`, pClass: 'pill-amber', val: fmtMoney(s.safe_to_spend_daily_cop), meta: `Presupuesto deseos restante dividido en ${s.days_remaining} días` },
      { label: 'Cobertura Emergencia', pill: `Meta ${s.emergency_target_months}m`, pClass: 'pill-violet', val: `${s.emergency_months_coverage} meses`, meta: `Fondo actual: ${fmtMoney(s.emergency_fund_cop)}` },
      { label: 'Balance Pareja (Money Date)', pill: couple.active.is_settled ? 'Saldado' : couple.active.mode, pClass: couple.active.is_settled ? 'pill-emerald' : 'pill-rose', val: couple.active.is_settled ? '$0' : fmtMoney(couple.active.transfer_cop), meta: couple.active.summary },
    ];
    $('kpi-grid').innerHTML = kpis.map(k => `
      <div class="card">
        <div class="kpi-label"><span>${k.label}</span><span class="pill ${k.pClass}">${k.pill}</span></div>
        <div class="kpi-val mono">${k.val}</div>
        <div class="kpi-meta">${k.meta}</div>
      </div>`).join('');

    $('streak-pill').textContent = `🔥 Racha ${s.saving_streak_weeks} sem`;
    window.FinCharts.renderRuleBars($('rule-bars'), s.rule_split, fmtMoney);
    document.querySelectorAll('#preset-quick-btns .btn').forEach(b => {
      b.classList.toggle('btn-cyan', b.dataset.preset === config.rule_preset);
    });

    $('alerts-count-pill').textContent = `${alerts.length} alertas`;
    $('alerts-list').innerHTML = alerts.map(a => `
      <div class="alert-item ${a.severity}">
        <div class="alert-title">${a.title}</div>
        <div class="alert-msg">${a.message}</div>
        <div class="alert-act">→ ${a.action}</div>
      </div>`).join('');

    const ant = s.ant_expenses;
    $('dash-ant-pill').textContent = `${Math.round(ant.annual_brl).toLocaleString('es-CO')} BRL / año`;
    $('dash-ant-body').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px">
        <div><div class="card-sub">Este mes (${ant.count})</div><div class="mono" style="font-size:18px;font-weight:800;color:#fcd34d">${fmtMoney(ant.month_cop)}</div></div>
        <div><div class="card-sub">Anualizado (×12)</div><div class="mono" style="font-size:18px;font-weight:800;color:#fb7185">${fmtMoney(ant.annual_cop)}</div></div>
        <div><div class="card-sub">Equiv. Brasil 2027</div><div class="mono" style="font-size:18px;font-weight:800;color:#6ee7b7">R$${Math.round(ant.annual_brl).toLocaleString('es-CO')}</div></div>
      </div>
      <div class="card-sub">Representan el <strong>${ant.pct_income}%</strong> del ingreso mensual (umbral ≤ ${fmtMoney(ant.threshold_cop, false, 'COP')}).</div>`;

    $('dash-goals-mini').innerHTML = goals.map(g => `
      <div class="bar-row">
        <div class="bar-labels">
          <span>${g.icon} <strong>${g.name}</strong></span>
          <span class="mono">${g.progress_pct}% · ${fmtMoney(g.current_amount_cop)}</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${g.progress_pct}%;background:${g.color}"></div></div>
      </div>`).join('');
  }

  function renderTransactions() {
    const txs = state.data.transactions || [];
    const ant = state.data.summary.ant_expenses;
    const names = memberNames();
    $('tx-ant-kpis').innerHTML = `
      <div class="card"><div class="kpi-label">Gastos Hormiga del Mes</div><div class="kpi-val mono" style="color:#fcd34d">${fmtMoney(ant.month_cop)}</div><div class="kpi-meta">${ant.count} micro-gastos · ${ant.pct_income}% del ingreso</div></div>
      <div class="card"><div class="kpi-label">Fuga Anualizada (12 meses)</div><div class="kpi-val mono" style="color:#fb7185">${fmtMoney(ant.annual_cop)}</div><div class="kpi-meta">Umbral configurado: ≤ ${fmtMoney(ant.threshold_cop, false, 'COP')}</div></div>
      <div class="card"><div class="kpi-label">Equivalencia Viaje Brasil 2027</div><div class="kpi-val mono" style="color:#6ee7b7">R$${Math.round(ant.annual_brl).toLocaleString('es-CO')} BRL</div><div class="kpi-meta">${Math.round(ant.month_brl)} BRL cada mes a tasa ${fx().BRL_COP} COP</div></div>`;

    const q = ($('tx-search').value || '').trim().toLowerCase();
    const sc = $('tx-filter-scope').value;
    const tp = $('tx-filter-type').value;
    const onlyAnt = $('tx-filter-ant').checked;
    const filtered = txs.filter(t => {
      if (sc !== 'all' && t.scope !== sc) return false;
      if (tp !== 'all' && t.type !== tp) return false;
      if (onlyAnt && !t.is_ant_expense) return false;
      if (q && !(t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))) return false;
      return true;
    });
    const scopeLabels = { ours: ['Nuestro', 'pill-emerald'], mine: [`Mío (${names.A})`, 'pill-cyan'], yours: [`Tuyo (${names.B})`, 'pill-violet'] };
    const bucketLabels = { needs: 'Necesidades', wants: 'Deseos', savings: 'Ahorro' };
    $('tx-tbody').innerHTML = filtered.map(t => {
      const [sTxt, sCls] = scopeLabels[t.scope] || ['Otro', 'pill-cyan'];
      const sign = t.type === 'income' ? '+' : (t.type === 'saving' ? '→' : '-');
      const col = t.type === 'income' ? '#6ee7b7' : (t.type === 'saving' ? '#7dd3fc' : '#f8fafc');
      const antBadge = t.is_ant_expense ? '<span class="pill pill-amber" style="margin-left:6px">🐜 Hormiga</span>' : '';
      const origCur = t.currency !== 'COP' ? `<div class="card-sub mono">${t.amount} ${t.currency}</div>` : '';
      return `<tr>
        <td class="mono">${t.date}</td>
        <td><strong>${t.title}</strong>${antBadge}<div class="card-sub">${t.notes || ''}</div></td>
        <td><span class="pill ${sCls}">${sTxt}</span></td>
        <td>${names[t.payer] || t.payer}</td>
        <td>${t.category} <span class="card-sub">· ${bucketLabels[t.bucket] || t.bucket}</span></td>
        <td class="mono" style="color:${col};font-weight:700">${sign}${fmtMoney(t.amount_cop)}${origCur}</td>
        <td style="white-space:nowrap">
          <button class="btn btn-sm" data-edit-tx="${t.id}">✏️</button>
          <button class="btn btn-sm btn-danger" data-del-tx="${t.id}">🗑️</button>
        </td></tr>`;
    }).join('') || '<tr><td colspan="7" class="card-sub">No hay movimientos que coincidan con el filtro.</td></tr>';
  }

  function renderCouple(c) {
    const names = memberNames();
    $('custom-ratio-slider').value = Math.round((state.data.config.custom_ratio_a || 0.6) * 100);
    $('custom-ratio-lbl').textContent = `${$('custom-ratio-slider').value}% / ${100 - Number($('custom-ratio-slider').value)}%`;
    const order = ['proportional', '50_50', 'custom'];
    $('couple-models-grid').innerHTML = order.map(k => {
      const m = c.models[k];
      const active = c.active_mode === k;
      return `<div class="couple-card-opt ${active ? 'active' : ''}" data-couple-mode="${k}">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <strong>${m.label}</strong>
          ${active ? '<span class="pill pill-emerald">Activo</span>' : '<span class="pill">Simular</span>'}
        </div>
        <div class="card-sub">${names.A}: <strong>${m.peso_a_pct}%</strong> (${fmtMoney(m.cuota_esperada_a)})</div>
        <div class="card-sub">${names.B}: <strong>${m.peso_b_pct}%</strong> (${fmtMoney(m.cuota_esperada_b)})</div>
        <div class="mono" style="margin-top:8px;font-weight:700;color:${m.is_settled ? '#6ee7b7' : '#fcd34d'}">
          ${m.is_settled ? 'Saldo $0' : `Transferencia: ${fmtMoney(m.transfer_cop)}`}
        </div>
      </div>`;
    }).join('');

    const a = c.active;
    $('couple-settlement-box').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:12px">
        <div class="alert-item info"><div class="card-sub">Pagó real en Nuestro (${names.A})</div><div class="mono" style="font-size:17px;font-weight:800">${fmtMoney(a.pagado_real_a)}</div><div class="card-sub">Cuota esperada: ${fmtMoney(a.cuota_esperada_a)}</div></div>
        <div class="alert-item info"><div class="card-sub">Pagó real en Nuestro (${names.B})</div><div class="mono" style="font-size:17px;font-weight:800">${fmtMoney(a.pagado_real_b)}</div><div class="card-sub">Cuota esperada: ${fmtMoney(a.cuota_esperada_b)}</div></div>
      </div>
      <div class="alert-item ${a.is_settled ? 'success' : 'warning'}">
        <div class="alert-title">${a.summary}</div>
        <div class="alert-msg mono">saldo_neto_A = ${fmtMoney(a.saldo_neto_a)} · Total común: ${fmtMoney(c.total_shared_expenses_cop)} (${c.shared_count} gastos)</div>
      </div>`;
    $('btn-settle-month').disabled = a.is_settled;

    $('couple-consensus-list').innerHTML = (c.consensus_flagged || []).map(x => `
      <div class="alert-item warning" style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between"><strong>${x.title}</strong><span class="mono">${fmtMoney(x.amount_cop)}</span></div>
        <div class="card-sub">${x.date} · Pagó ${names[x.payer]} · Supera umbral de ${fmtMoney(c.shared_alert_threshold_cop)}</div>
      </div>`).join('') || '<div class="card-sub">Ningún gasto común superó el umbral este mes.</div>';

    window.FinCharts.renderThreeBucketsDonut($('buckets-donut'), c.buckets_3, names, fmtMoney);
    $('settlements-history').innerHTML = (state.data.settlements || []).map(s => `
      <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid rgba(148,163,184,0.1);font-size:12.5px">
        <span><strong>${s.month}</strong> · ${names[s.from_member]} → ${names[s.to_member]} <span class="card-sub">(${s.split_mode})</span></span>
        <span class="mono" style="color:#6ee7b7">${fmtMoney(s.amount_cop)}</span>
      </div>`).join('') || '<div class="card-sub">Aún no hay conciliaciones registradas.</div>';
  }

  function renderGoals(goals) {
    const names = memberNames();
    const scopeMap = { ours: 'Nuestro', mine: `Mío (${names.A})`, yours: `Tuyo (${names.B})` };
    $('goals-grid').innerHTML = goals.map(g => `
      <div class="card goal-card">
        <div class="goal-head">
          <div style="display:flex;gap:10px;align-items:center">
            <span class="goal-icon">${g.icon}</span>
            <div>
              <h3 class="card-title">${g.name}</h3>
              <div class="card-sub">${scopeMap[g.scope] || g.scope} · ${g.institution || g.annual_yield_ea + '% E.A.'} · Meta ${g.target_date}</div>
            </div>
          </div>
          <span class="pill ${g.is_behind ? 'pill-amber' : 'pill-emerald'}">${g.is_behind ? '⚠️ Atrasada' : '✅ En ruta'}</span>
        </div>
        <div>
          <div class="bar-labels">
            <span class="mono" style="font-weight:700">${fmtMoney(g.current_amount_cop)} <span class="card-sub">/ ${fmtMoney(g.target_cop)}</span></span>
            <span class="mono"><strong>${g.progress_pct}%</strong></span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${g.progress_pct}%;background:${g.color}"></div></div>
        </div>
        <div class="milestones">
          ${[25, 50, 75, 100].map(m => `<div class="ms-dot ${g.progress_pct >= m ? 'hit' : ''}">${m}%</div>`).join('')}
        </div>
        <div class="card-sub mono">
          Moneda meta: ${Number(g.current_in_goal_currency).toLocaleString('es-CO')} / ${Number(g.target_amount).toLocaleString('es-CO')} ${g.currency}
          · Aporte mes: ${fmtMoney(g.monthly_contribution_cop)} · Int. neto est.: +${fmtMoney(g.projected_net_interest_cop)}
        </div>
        <div style="display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:4px">
          <button class="btn btn-primary btn-sm" data-contrib-goal="${g.id}">⚡ Aporte Págate Primero</button>
          <button class="btn btn-sm btn-danger" data-del-goal="${g.id}">Eliminar</button>
        </div>
      </div>`).join('');

    const presets = (state.data.meta && state.data.meta.yield_presets) || [];
    $('ea-preset-btns').innerHTML = presets.map(p => `<button class="btn btn-sm" data-ea-val="${p.ea}">${p.name} (${p.ea}%)</button>`).join('');
  }

  async function runYieldSim() {
    const params = new URLSearchParams({
      initial_cop: $('sim-init').value || 0,
      monthly_cop: $('sim-monthly').value || 0,
      months: $('sim-months').value || 12,
      annual_yield_ea: $('sim-ea').value || 9.3,
    });
    const r = await api(`/api/yield-simulator?${params}`);
    $('sim-result-box').innerHTML = `
      <div class="card-sub">Saldo proyectado tras ${r.months} meses (${r.annual_yield_ea}% E.A. → ${r.effective_net_ea}% neto)</div>
      <div class="kpi-val mono" style="color:#6ee7b7">${fmtMoney(r.final_balance_cop)}</div>
      <div class="card-sub mono" style="margin-bottom:8px">≈ R$${r.final_balance_brl.toLocaleString('es-CO')} BRL · US$${r.final_balance_usd.toLocaleString('es-CO')} USD</div>
      <div class="card-sub">Aportes: <strong class="mono">${fmtMoney(r.total_contributed_cop)}</strong></div>
      <div class="card-sub">Rendimiento bruto: <strong class="mono">+${fmtMoney(r.gross_interest_cop)}</strong> · Retención 7%: <strong class="mono" style="color:#fb7185">-${fmtMoney(r.withholding_tax_cop)}</strong></div>
      <div class="card-sub">Rendimiento neto real: <strong class="mono" style="color:#6ee7b7">+${fmtMoney(r.net_interest_cop)}</strong></div>
      <div class="card-sub" style="margin-top:6px">Exención 4x1000 Colombia (350 UVT): hasta ${fmtMoney(r.gmf_exempt_monthly_cop, false, 'COP')}/mes en cuenta marcada.</div>`;
  }

  async function runProjection() {
    const ant = $('wf-ant').value;
    const extra = $('wf-extra').value;
    const inc = $('wf-inc').value;
    const ea = $('wf-ea').value;
    $('wf-ant-val').textContent = `${ant}%`;
    $('wf-extra-val').textContent = fmtMoney(extra, false, 'COP');
    $('wf-inc-val').textContent = `${Number(inc) >= 0 ? '+' : ''}${inc}%`;
    $('wf-ea-val').textContent = `${Number(ea).toFixed(2)}% E.A.`;
    const params = new URLSearchParams({ ant_reduction_pct: ant, extra_monthly_saving_cop: extra, income_delta_pct: inc, yield_ea: ea });
    const p = await api(`/api/projection?${params}`);
    state.projection = p;
    $('proj-kpis').innerHTML = `
      <div class="card"><div class="kpi-label">Ahorro Dic 2027 (Base)</div><div class="kpi-val mono">${fmtMoney(p.final_base_cop)}</div><div class="kpi-meta">Incluye saldo inicial ${fmtMoney(p.initial_savings_cop)}</div></div>
      <div class="card"><div class="kpi-label">Ahorro Dic 2027 (What-If)</div><div class="kpi-val mono" style="color:#6ee7b7">${fmtMoney(p.final_whatif_cop)}</div><div class="kpi-meta">Suma metas 2027: ${fmtMoney(p.total_goals_target_cop)}</div></div>
      <div class="card"><div class="kpi-label">Ganancia Extra What-If</div><div class="kpi-val mono" style="color:#7dd3fc">+${fmtMoney(p.extra_year_cop)}</div><div class="kpi-meta">Equiv. +R$${Math.round(p.extra_year_brl).toLocaleString('es-CO')} BRL · +US$${Math.round(p.extra_year_usd).toLocaleString('es-CO')}</div></div>`;
    window.FinCharts.renderProjectionChart($('proj-chart'), p, fmtMoney);
    $('proj-tbody').innerHTML = p.months.map(m => `<tr>
      <td><strong>${m.label} 2027</strong> ${m.has_prima ? '<span class="pill pill-cyan">Prima</span>' : ''}</td>
      <td class="mono">${fmtMoney(m.income_whatif_cop)}</td>
      <td class="mono">${fmtMoney(m.expenses_whatif_cop)}</td>
      <td class="mono" style="color:#6ee7b7">+${fmtMoney(m.saving_whatif_cop)}</td>
      <td class="mono">${fmtMoney(m.acc_base_cop)}</td>
      <td class="mono" style="font-weight:700">${fmtMoney(m.acc_whatif_cop)}</td>
    </tr>`).join('');
  }

  function renderSettings(cfg) {
    const mA = cfg.members.find(m => m.id === 'A') || {};
    const mB = cfg.members.find(m => m.id === 'B') || {};
    $('cfg-usd').value = cfg.fx_rates.USD_COP;
    $('cfg-brl').value = cfg.fx_rates.BRL_COP;
    $('cfg-name-a').value = mA.name || 'Cristian';
    $('cfg-inc-a').value = mA.monthly_income || 0;
    $('cfg-name-b').value = mB.name || 'Pareja';
    $('cfg-inc-b').value = mB.monthly_income || 0;
    $('cfg-ant-th').value = cfg.ant_expense_threshold_cop;
    $('cfg-shared-th').value = cfg.shared_alert_threshold_cop;
    $('cfg-r-needs').value = cfg.rule_split.needs;
    $('cfg-r-wants').value = cfg.rule_split.wants;
    $('cfg-r-savings').value = cfg.rule_split.savings;
    $('cfg-day').value = cfg.current_day_of_month;
  }

  function updateTxNudge() {
    const box = $('tx-nudge');
    const type = $('tx-type').value;
    const bucket = $('tx-bucket').value;
    const amount = Number($('tx-amount').value || 0);
    const cur = $('tx-currency').value;
    if (type !== 'expense' || amount <= 0) { box.classList.remove('show'); return; }
    const cop = toCop(amount, cur);
    const brl = fromCop(cop, 'BRL');
    const annualBrl = brl * 12;
    const isAnt = cop <= (state.data.config.ant_expense_threshold_cop || 35000);
    const msg = bucket === 'wants'
      ? `🇧🇷 Fricción positiva: este gasto equivale a <strong>R$${brl.toFixed(1)} BRL</strong> de tu Viaje Brasil 2027 (si se repite cada mes: <strong>R$${Math.round(annualBrl)} BRL/año</strong>).`
      : `💱 Equivalencia en tiempo real: <strong>${fmtMoney(cop, false, 'COP')}</strong> (R$${brl.toFixed(1)} BRL).`;
    box.innerHTML = (isAnt ? '🐜 <strong>Posible Gasto Hormiga detectado.</strong> ' : '') + msg;
    box.classList.add('show');
  }

  function openTxModal(tx = null) {
    $('tx-modal-title').textContent = tx ? 'Editar movimiento' : 'Nuevo movimiento';
    $('tx-id').value = tx ? tx.id : '';
    $('tx-type').value = tx ? tx.type : 'expense';
    $('tx-date').value = tx ? tx.date : `${state.data.config.active_month}-${String(state.data.config.current_day_of_month).padStart(2, '0')}`;
    $('tx-title').value = tx ? tx.title : '';
    $('tx-amount').value = tx ? tx.amount : '';
    $('tx-currency').value = tx ? tx.currency : 'COP';
    $('tx-category').value = tx ? tx.category : 'General';
    $('tx-bucket').value = tx ? tx.bucket : 'wants';
    $('tx-scope').value = tx ? tx.scope : (state.data.config.mode === 'pareja' ? 'ours' : 'mine');
    $('tx-payer').value = tx ? tx.payer : 'A';
    $('tx-notes').value = tx ? (tx.notes || '') : '';
    updateTxNudge();
    $('modal-tx').classList.add('open');
  }

  async function loadDashboard() {
    state.data = await api('/api/dashboard');
    state.displayCurrency = state.data.config.display_currency || 'COP';
    renderAll();
  }

  // Eventos UI
  document.addEventListener('click', async (e) => {
    const nav = e.target.closest('.nav-btn');
    if (nav) { setView(nav.dataset.view); return; }
    const jmp = e.target.closest('[data-jump]');
    if (jmp) { setView(jmp.dataset.jump); return; }
    const cls = e.target.closest('[data-close]');
    if (cls) { $(cls.dataset.close).classList.remove('open'); return; }
    const mOpt = e.target.closest('#mode-switch .seg-opt');
    if (mOpt) { state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ mode: mOpt.dataset.mode }) }); renderAll(); toast(`Modo cambiado a ${mOpt.dataset.mode === 'pareja' ? 'En Pareja' : 'Individual'}`); return; }
    const cOpt = e.target.closest('#currency-switch .seg-opt');
    if (cOpt) { state.displayCurrency = cOpt.dataset.cur; await api('/api/config', { method: 'PUT', body: JSON.stringify({ display_currency: cOpt.dataset.cur }) }); renderAll(); if (state.view === 'projection') runProjection(); if (state.view === 'goals') runYieldSim(); return; }
    const pre = e.target.closest('[data-preset]');
    if (pre) { state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ rule_preset: pre.dataset.preset }) }); renderAll(); toast('Regla 50/30/20 actualizada'); return; }
    const cm = e.target.closest('[data-couple-mode]');
    if (cm) { state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ couple_split_mode: cm.dataset.coupleMode }) }); renderAll(); toast('Modelo de reparto actualizado'); return; }
    const edTx = e.target.closest('[data-edit-tx]');
    if (edTx) { const tx = state.data.transactions.find(t => t.id === edTx.dataset.editTx); if (tx) openTxModal(tx); return; }
    const delTx = e.target.closest('[data-del-tx]');
    if (delTx) { const r = await api(`/api/transactions/${delTx.dataset.delTx}`, { method: 'DELETE' }); state.data = r.dashboard; renderAll(); toast('Movimiento eliminado'); return; }
    const cg = e.target.closest('[data-contrib-goal]');
    if (cg) { const g = state.data.goals.find(x => x.id === cg.dataset.contribGoal); if (g) { $('contrib-goal-id').value = g.id; $('contrib-title').textContent = `Págate Primero · ${g.name}`; $('modal-contrib').classList.add('open'); } return; }
    const dg = e.target.closest('[data-del-goal]');
    if (dg) { const r = await api(`/api/goals/${dg.dataset.delGoal}`, { method: 'DELETE' }); state.data = r.dashboard; renderAll(); toast('Meta eliminada'); return; }
    const eaBtn = e.target.closest('[data-ea-val]');
    if (eaBtn) { $('sim-ea').value = eaBtn.dataset.eaVal; runYieldSim(); return; }
  });

  $('btn-open-tx').addEventListener('click', () => openTxModal());
  $('btn-open-tx-2').addEventListener('click', () => openTxModal());
  $('btn-open-goal').addEventListener('click', () => $('modal-goal').classList.add('open'));
  ['tx-search', 'tx-filter-scope', 'tx-filter-type', 'tx-filter-ant'].forEach(id => $(id).addEventListener('input', renderTransactions));
  ['tx-type', 'tx-bucket', 'tx-amount', 'tx-currency'].forEach(id => $(id).addEventListener('input', updateTxNudge));
  ['sim-init', 'sim-monthly', 'sim-months', 'sim-ea'].forEach(id => $(id).addEventListener('input', runYieldSim));
  ['wf-ant', 'wf-extra', 'wf-inc', 'wf-ea'].forEach(id => $(id).addEventListener('input', runProjection));

  $('custom-ratio-slider').addEventListener('change', async (e) => {
    const ratioA = Number(e.target.value) / 100;
    state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ couple_split_mode: 'custom', custom_ratio_a: ratioA }) });
    renderAll();
  });

  $('btn-settle-month').addEventListener('click', async () => {
    const a = state.data.couple.active;
    if (a.is_settled || !a.debtor) return;
    const res = await api('/api/couple/settle', {
      method: 'POST',
      body: JSON.stringify({ month: state.data.couple.month, from_member: a.debtor, to_member: a.creditor, amount_cop: a.transfer_cop, split_mode: a.mode }),
    });
    state.data = res.dashboard;
    renderAll();
    toast('🎉 Money Date completado: mes saldado en $0');
  });

  $('tx-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('tx-id').value;
    const payload = {
      date: $('tx-date').value, type: $('tx-type').value, title: $('tx-title').value,
      amount: Number($('tx-amount').value), currency: $('tx-currency').value,
      category: $('tx-category').value, bucket: $('tx-bucket').value,
      scope: $('tx-scope').value, payer: $('tx-payer').value, notes: $('tx-notes').value,
    };
    const res = await api(id ? `/api/transactions/${id}` : '/api/transactions', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    state.data = res.dashboard;
    $('modal-tx').classList.remove('open');
    renderAll();
    toast(id ? 'Movimiento actualizado' : 'Movimiento registrado');
  });

  $('contrib-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const gid = $('contrib-goal-id').value;
    const res = await api(`/api/goals/${gid}/contribute`, {
      method: 'POST',
      body: JSON.stringify({ amount: Number($('contrib-amount').value), currency: $('contrib-currency').value, payer: $('contrib-payer').value }),
    });
    state.data = res.dashboard;
    $('modal-contrib').classList.remove('open');
    renderAll();
    toast('⚡ Aporte Págate Primero registrado');
  });

  $('goal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await api('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        name: $('g-name').value, target_amount: Number($('g-target').value), currency: $('g-currency').value,
        current_amount_cop: Number($('g-current').value || 0), monthly_contribution_cop: Number($('g-monthly').value || 0),
        target_date: $('g-date').value, annual_yield_ea: Number($('g-ea').value || 9.3),
        scope: $('g-scope').value, icon: $('g-icon').value || '🎯',
      }),
    });
    state.data = res.dashboard;
    $('modal-goal').classList.remove('open');
    $('goal-form').reset();
    renderAll();
    toast('🎯 Nueva meta creada');
  });

  $('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cfg = state.data.config;
    const payload = {
      fx_rates: { USD_COP: Number($('cfg-usd').value), BRL_COP: Number($('cfg-brl').value) },
      members: [
        { ...cfg.members[0], id: 'A', name: $('cfg-name-a').value, monthly_income: Number($('cfg-inc-a').value) },
        { ...cfg.members[1], id: 'B', name: $('cfg-name-b').value, monthly_income: Number($('cfg-inc-b').value) },
      ],
      ant_expense_threshold_cop: Number($('cfg-ant-th').value),
      shared_alert_threshold_cop: Number($('cfg-shared-th').value),
      rule_preset: 'personalizado',
      rule_split: { needs: Number($('cfg-r-needs').value), wants: Number($('cfg-r-wants').value), savings: Number($('cfg-r-savings').value) },
      current_day_of_month: Number($('cfg-day').value),
    };
    state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify(payload) });
    renderAll();
    toast('⚙️ Ajustes guardados');
  });

  $('import-json-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    const res = await api('/api/import/json', { method: 'POST', body: text });
    state.data = res.dashboard;
    renderAll();
    toast('📥 Respaldo JSON importado');
  });

  $('btn-reset-demo').addEventListener('click', async () => {
    const res = await api('/api/reset-demo', { method: 'POST' });
    state.data = res.dashboard;
    renderAll();
    toast('♻️ Datos demo Colombia 2027 restaurados');
  });

  loadDashboard().catch(err => toast(`Error: ${err.message}`));
})();
