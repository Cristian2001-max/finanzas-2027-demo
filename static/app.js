/* Controlador SPA Finanzas 2027 Colombia — Individual & Pareja */
(() => {
  const state = {
    data: null,
    view: 'dashboard',
    displayCurrency: 'COP',
    projection: null,
    selectedTag: null,
    txCompactMode: typeof window !== 'undefined' && window.innerWidth <= 768,
    quickDrafts: [],
    recurringChecked: false,
    deepLinkProcessed: false,
    chatInitialized: false,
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
    const b = ms.find(m => m.id === 'B') || { name: 'Jenni' };
    return { A: a.name, B: b.name };
  }
  function activeProfile() {
    const p = String((state.data && state.data.config && state.data.config.active_profile) || 'A').toUpperCase();
    return (p === 'A' || p === 'B') ? p : 'A';
  }
  function catEmoji(category) {
    if (window.FinanzasEngine && window.FinanzasEngine.getCategoryEmoji) {
      return window.FinanzasEngine.getCategoryEmoji(category);
    }
    const catalog = (state.data && state.data.meta && state.data.meta.category_catalog) || {};
    if (catalog[category]) return catalog[category].emoji;
    const low = String(category || '').toLowerCase();
    if (low.includes('caf')) return '☕';
    if (low.includes('domic')) return '🛵';
    if (low.includes('merc')) return '🥑';
    if (low.includes('salid')) return '🍔';
    if (low.includes('transp')) return '🚗';
    if (low.includes('viviend')) return '🏠';
    if (low.includes('servic')) return '💡';
    if (low.includes('snack')) return '🍦';
    if (low.includes('brasil')) return '🇧🇷';
    if (low.includes('emergen')) return '🛡️';
    if (low.includes('salar')) return '💰';
    return '🏷️';
  }
  function applyTheme(theme) {
    const isWarm = theme !== 'dark';
    document.documentElement.dataset.theme = isWarm ? 'warm-light' : '';
    const btn = $('btn-theme-toggle');
    if (btn) btn.textContent = isWarm ? '🌙 Oscuro' : '☀️ MonAi';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isWarm ? '#FAFAFA' : '#070b14');
    const metaIosBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (metaIosBar) metaIosBar.setAttribute('content', isWarm ? 'default' : 'black-translucent');
    try { localStorage.setItem('f27_theme_v2', isWarm ? 'warm-light' : 'dark'); } catch (_) {}
  }
  function encodeSyncPayload(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeSyncPayload(str) {
    const trimmed = String(str || '').trim();
    if (!trimmed) throw new Error('Pega un enlace o código JSON válido');
    if (trimmed.startsWith('{')) return JSON.parse(trimmed);
    let b64 = trimmed;
    if (trimmed.includes('sync=')) {
      const u = new URL(trimmed.startsWith('http') ? trimmed : `https://x.local/?${trimmed.split('?').pop()}`);
      b64 = u.searchParams.get('sync') || '';
    }
    b64 = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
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
    document.querySelectorAll('.nav-btn').forEach(b => {
      const isActive = b.dataset.view === view;
      b.classList.toggle('active', isActive);
      if (isActive && window.innerWidth <= 960 && window.innerWidth > 768) {
        b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${view}`));
    const [h, sub] = VIEW_META[view] || ['Finanzas 2027', ''];
    $('view-heading').textContent = h;
    $('view-subheading').textContent = sub;
    if (window.innerWidth <= 960 && window.scrollY > 120) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (view === 'projection') runProjection();
    if (view === 'goals') runYieldSim();
  }

  function renderAll() {
    if (!state.data) return;
    const { config, summary, couple, goals, alerts } = state.data;
    $('sb-usd').textContent = Number(config.fx_rates.USD_COP).toLocaleString('es-CO');
    $('sb-brl').textContent = Number(config.fx_rates.BRL_COP).toLocaleString('es-CO');
    document.querySelectorAll('#mode-switch .seg-opt').forEach(b => b.classList.toggle('active', b.dataset.mode === config.mode));
    const names = memberNames();
    const prof = activeProfile();
    const profSwitch = $('profile-switch');
    if (profSwitch) {
      profSwitch.style.display = config.mode === 'individual' ? 'inline-flex' : 'none';
      if ($('profile-opt-a')) $('profile-opt-a').textContent = `👨 ${names.A}`;
      if ($('profile-opt-b')) $('profile-opt-b').textContent = `👩 ${names.B}`;
      profSwitch.querySelectorAll('.seg-opt').forEach(b => b.classList.toggle('active', b.dataset.profile === prof));
    }
    const syncOpt = (selId, val, txt) => {
      const el = $(selId);
      if (!el) return;
      const opt = Array.from(el.options).find(o => o.value === val);
      if (opt) opt.textContent = txt;
    };
    syncOpt('tx-filter-scope', 'mine', `Mío (${names.A})`);
    syncOpt('tx-filter-scope', 'yours', `Tuyo (${names.B})`);
    syncOpt('tx-payer', 'A', `${names.A} (A)`);
    syncOpt('tx-payer', 'B', `${names.B} (B)`);
    syncOpt('contrib-payer', 'A', `${names.A} (A)`);
    syncOpt('contrib-payer', 'B', `${names.B} (B)`);
    syncOpt('tx-scope', 'mine', `Mío (${names.A})`);
    syncOpt('tx-scope', 'yours', `Tuyo (${names.B})`);
    syncOpt('g-scope', 'mine', `Mío (${names.A})`);
    syncOpt('g-scope', 'yours', `Tuyo (${names.B})`);
    document.querySelectorAll('#currency-switch .seg-opt').forEach(b => b.classList.toggle('active', b.dataset.cur === state.displayCurrency));

    renderDashboard(config, summary, couple, goals, alerts);
    renderTransactions();
    renderCouple(couple);
    renderGoals(goals);
    renderSettings(config);
  }

  function renderDashboard(config, s, couple, goals, alerts) {
    const prof = activeProfile();
    const modeTag = config.mode === 'pareja' ? 'Hogar Completo' : `Individual (${memberNames()[prof]})`;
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
      <div class="ant-mini-grid">
        <div class="ant-mini-cell"><div class="card-sub">Este mes (${ant.count})</div><div class="mono ant-mini-val" style="color:var(--amber)">${fmtMoney(ant.month_cop)}</div></div>
        <div class="ant-mini-cell"><div class="card-sub">Anualizado (×12)</div><div class="mono ant-mini-val" style="color:var(--rose)">${fmtMoney(ant.annual_cop)}</div></div>
        <div class="ant-mini-cell"><div class="card-sub">Equiv. Brasil 2027</div><div class="mono ant-mini-val" style="color:var(--emerald)">R$${Math.round(ant.annual_brl).toLocaleString('es-CO')}</div></div>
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

    const rollPill = $('rollover-status-pill');
    if (rollPill) {
      rollPill.textContent = s.rollover_enabled
        ? `♻️ Rollover +${fmtMoney(s.rollover_cop, true)}`
        : '✨ Mes Limpio';
      rollPill.className = `pill ${s.rollover_enabled ? 'pill-emerald' : 'pill-cyan'}`;
    }
    const catGrid = $('cat-budgets-grid');
    if (catGrid) {
      const cbs = state.data.category_budgets || [];
      catGrid.innerHTML = cbs.map(b => {
        const color = b.status === 'exceeded' ? 'var(--rose)' : (b.status === 'critical' ? '#F05B53' : (b.status === 'warning' ? 'var(--amber)' : 'var(--emerald)'));
        const badge = b.status === 'exceeded' ? '🚨 ≥100%' : (b.status === 'critical' ? '🔥 ≥90%' : (b.status === 'warning' ? '⚠️ ≥75%' : '✅ OK'));
        const pillCls = b.status === 'exceeded' || b.status === 'critical' ? 'pill-rose' : (b.status === 'warning' ? 'pill-amber' : 'pill-emerald');
        return `<div class="cat-budget-item ${b.status}">
          <div class="bar-labels" style="margin-bottom:5px">
            <span><strong>${b.emoji} ${b.category}</strong></span>
            <span style="display:inline-flex;align-items:center;gap:5px">
              <span class="pill ${pillCls}">${badge}</span>
              <button class="btn btn-sm" style="padding:2px 6px;min-height:24px" data-edit-cat-budget="${b.category}" data-cur-budget="${b.budget_cop}" title="Editar límite mensual">✏️</button>
            </span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, b.pct)}%;background:${color}"></div></div>
          <div class="card-sub mono" style="margin-top:5px;display:flex;justify-content:space-between">
            <span>${fmtMoney(b.spent_cop, true)} / ${b.budget_cop > 0 ? fmtMoney(b.budget_cop, true) : 'Sin tope'}</span>
            <span>${b.budget_cop > 0 ? (b.over_cop > 0 ? `+${fmtMoney(b.over_cop, true)} extra` : `Quedan ${fmtMoney(b.remaining_cop, true)}`) : ''}</span>
          </div>
        </div>`;
      }).join('') || '<div class="card-sub">Sin gastos por categoría en el mes.</div>';
    }
  }

  function renderTransactions() {
    const allTxs = state.data.transactions || [];
    const isInd = state.data.config && state.data.config.mode === 'individual';
    const prof = activeProfile();
    const txs = isInd ? allTxs.filter(t => t.payer === prof) : allTxs;
    const ant = state.data.summary.ant_expenses;
    const names = memberNames();
    $('tx-ant-kpis').innerHTML = `
      <div class="card"><div class="kpi-label">Gastos Hormiga del Mes</div><div class="kpi-val mono" style="color:var(--amber)">${fmtMoney(ant.month_cop)}</div><div class="kpi-meta">${ant.count} micro-gastos · ${ant.pct_income}% del ingreso</div></div>
      <div class="card"><div class="kpi-label">Fuga Anualizada (12 meses)</div><div class="kpi-val mono" style="color:var(--rose)">${fmtMoney(ant.annual_cop)}</div><div class="kpi-meta">Umbral configurado: ≤ ${fmtMoney(ant.threshold_cop, false, 'COP')}</div></div>
      <div class="card"><div class="kpi-label">Equivalencia Viaje Brasil 2027</div><div class="kpi-val mono" style="color:var(--emerald)">R$${Math.round(ant.annual_brl).toLocaleString('es-CO')} BRL</div><div class="kpi-meta">${Math.round(ant.month_brl)} BRL cada mes a tasa ${fx().BRL_COP} COP</div></div>`;

    const allTags = Array.from(new Set([...(state.data.all_tags || []), ...((state.data.meta && state.data.meta.suggested_tags) || [])]));
    const chipsEl = $('tx-tag-chips');
    if (chipsEl) {
      chipsEl.innerHTML = `<button class="tag-chip ${!state.selectedTag ? 'active' : ''}" data-tag-filter="">Todos #tags</button>`
        + allTags.map(tag => `<button class="tag-chip ${state.selectedTag === tag ? 'active' : ''}" data-tag-filter="${tag}">#${tag}</button>`).join('');
    }

    const q = ($('tx-search').value || '').trim().toLowerCase();
    const sc = $('tx-filter-scope').value;
    const tp = $('tx-filter-type').value;
    const onlyAnt = $('tx-filter-ant').checked;
    const filtered = txs.filter(t => {
      const tTags = t.tags || [];
      if (sc !== 'all' && t.scope !== sc) return false;
      if (tp !== 'all' && t.type !== tp) return false;
      if (onlyAnt && !t.is_ant_expense) return false;
      if (state.selectedTag && !tTags.includes(state.selectedTag)) return false;
      if (q) {
        const qClean = q.replace(/^#/, '');
        const hit = t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q) || tTags.some(tg => tg.includes(qClean));
        if (!hit) return false;
      }
      return true;
    });
    const scopeLabels = { ours: ['Nuestro', 'pill-emerald'], mine: [`Mío (${names.A})`, 'pill-cyan'], yours: [`Tuyo (${names.B})`, 'pill-violet'] };
    const bucketLabels = { needs: 'Necesidades', wants: 'Deseos', savings: 'Ahorro' };
    $('tx-tbody').innerHTML = filtered.map(t => {
      const [sTxt, sCls] = scopeLabels[t.scope] || ['Otro', 'pill-cyan'];
      const sign = t.type === 'income' ? '+' : (t.type === 'saving' ? '→' : '-');
      const col = t.type === 'income' ? 'var(--emerald)' : (t.type === 'saving' ? 'var(--cyan)' : 'var(--text)');
      const antBadge = t.is_ant_expense ? '<span class="pill pill-amber" style="margin-left:6px">🐜 Hormiga</span>' : '';
      const origCur = t.currency !== 'COP' ? `<div class="card-sub mono">${t.amount} ${t.currency}</div>` : '';
      const tagsHtml = (t.tags || []).map(tg => `<span class="tx-tag-pill" data-tag-filter="${tg}">#${tg}</span>`).join('');
      return `<tr>
        <td class="mono">${t.date}</td>
        <td><strong>${catEmoji(t.category)} ${t.title}</strong>${antBadge}<div style="margin-top:3px">${tagsHtml}</div><div class="card-sub">${t.notes || ''}</div></td>
        <td><span class="pill ${sCls}">${sTxt}</span></td>
        <td>${names[t.payer] || t.payer}</td>
        <td>${catEmoji(t.category)} ${t.category} <span class="card-sub">· ${bucketLabels[t.bucket] || t.bucket}</span></td>
        <td class="mono" style="color:${col};font-weight:700">${sign}${fmtMoney(t.amount_cop)}${origCur}</td>
        <td style="white-space:nowrap">
          <button class="btn btn-sm" data-edit-tx="${t.id}">✏️</button>
          <button class="btn btn-sm btn-danger" data-del-tx="${t.id}">🗑️</button>
        </td></tr>`;
    }).join('') || '<tr><td colspan="7" class="card-sub">No hay movimientos que coincidan con el filtro.</td></tr>';

    const compactEl = $('tx-compact-list');
    const tableWrap = $('tx-table-wrap');
    if ($('btn-tx-view-mode')) {
      $('btn-tx-view-mode').textContent = state.txCompactMode ? '📋 Vista Tabla' : '📱 Vista Compacta';
    }
    if (compactEl && tableWrap) {
      compactEl.style.display = state.txCompactMode ? 'flex' : 'none';
      tableWrap.style.display = state.txCompactMode ? 'none' : 'block';
      if (state.txCompactMode) {
        compactEl.innerHTML = filtered.map(t => {
          const sign = t.type === 'income' ? '+' : (t.type === 'saving' ? '→' : '-');
          const col = t.type === 'income' ? 'var(--emerald)' : (t.type === 'saving' ? 'var(--cyan)' : 'var(--text)');
          const tagsHtml = (t.tags || []).map(tg => `<span class="tx-tag-pill" data-tag-filter="${tg}">#${tg}</span>`).join('');
          return `<div class="compact-item">
            <div class="compact-left">
              <div class="compact-emoji">${catEmoji(t.category)}</div>
              <div style="min-width:0">
                <div style="font-weight:700;font-size:13.5px">${t.title} ${t.is_ant_expense ? '🐜' : ''}</div>
                <div class="card-sub">${t.date} · ${t.category} · ${names[t.payer] || t.payer} ${tagsHtml}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <span class="mono" style="font-weight:800;color:${col}">${sign}${fmtMoney(t.amount_cop, true)}</span>
              <button class="btn btn-sm" data-edit-tx="${t.id}">✏️</button>
            </div>
          </div>`;
        }).join('') || '<div class="card-sub">Sin movimientos para este filtro.</div>';
      }
    }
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
        <div class="mono" style="margin-top:8px;font-weight:700;color:${m.is_settled ? 'var(--emerald)' : 'var(--amber)'}">
          ${m.is_settled ? 'Saldo $0' : `Transferencia: ${fmtMoney(m.transfer_cop)}`}
        </div>
      </div>`;
    }).join('');

    const a = c.active;
    $('couple-settlement-box').innerHTML = `
      <div class="couple-paid-grid">
        <div class="alert-item info"><div class="card-sub">Pagó real en Nuestro (${names.A})</div><div class="mono couple-paid-val">${fmtMoney(a.pagado_real_a)}</div><div class="card-sub">Cuota esperada: ${fmtMoney(a.cuota_esperada_a)}</div></div>
        <div class="alert-item info"><div class="card-sub">Pagó real en Nuestro (${names.B})</div><div class="mono couple-paid-val">${fmtMoney(a.pagado_real_b)}</div><div class="card-sub">Cuota esperada: ${fmtMoney(a.cuota_esperada_b)}</div></div>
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
        <span class="mono" style="color:var(--emerald)">${fmtMoney(s.amount_cop)}</span>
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
      <div class="kpi-val mono" style="color:var(--emerald)">${fmtMoney(r.final_balance_cop)}</div>
      <div class="card-sub mono" style="margin-bottom:8px">≈ R$${r.final_balance_brl.toLocaleString('es-CO')} BRL · US$${r.final_balance_usd.toLocaleString('es-CO')} USD</div>
      <div class="card-sub">Aportes: <strong class="mono">${fmtMoney(r.total_contributed_cop)}</strong></div>
      <div class="card-sub">Rendimiento bruto: <strong class="mono">+${fmtMoney(r.gross_interest_cop)}</strong> · Retención 7%: <strong class="mono" style="color:var(--rose)">-${fmtMoney(r.withholding_tax_cop)}</strong></div>
      <div class="card-sub">Rendimiento neto real: <strong class="mono" style="color:var(--emerald)">+${fmtMoney(r.net_interest_cop)}</strong></div>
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
      <div class="card"><div class="kpi-label">Ahorro Dic 2027 (What-If)</div><div class="kpi-val mono" style="color:var(--emerald)">${fmtMoney(p.final_whatif_cop)}</div><div class="kpi-meta">Suma metas 2027: ${fmtMoney(p.total_goals_target_cop)}</div></div>
      <div class="card"><div class="kpi-label">Ganancia Extra What-If</div><div class="kpi-val mono" style="color:var(--cyan)">+${fmtMoney(p.extra_year_cop)}</div><div class="kpi-meta">Equiv. +R$${Math.round(p.extra_year_brl).toLocaleString('es-CO')} BRL · +US$${Math.round(p.extra_year_usd).toLocaleString('es-CO')}</div></div>`;
    window.FinCharts.renderProjectionChart($('proj-chart'), p, fmtMoney);
    $('proj-tbody').innerHTML = p.months.map(m => `<tr>
      <td><strong>${m.label} 2027</strong> ${m.has_prima ? '<span class="pill pill-cyan">Prima</span>' : ''}</td>
      <td class="mono">${fmtMoney(m.income_whatif_cop)}</td>
      <td class="mono">${fmtMoney(m.expenses_whatif_cop)}</td>
      <td class="mono" style="color:var(--emerald)">+${fmtMoney(m.saving_whatif_cop)}</td>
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
    $('cfg-name-b').value = mB.name || 'Jenni';
    $('cfg-inc-b').value = mB.monthly_income || 0;
    $('cfg-ant-th').value = cfg.ant_expense_threshold_cop;
    $('cfg-shared-th').value = cfg.shared_alert_threshold_cop;
    $('cfg-r-needs').value = cfg.rule_split.needs;
    $('cfg-r-wants').value = cfg.rule_split.wants;
    $('cfg-r-savings').value = cfg.rule_split.savings;
    $('cfg-day').value = cfg.current_day_of_month;
    if ($('cfg-rollover')) $('cfg-rollover').value = cfg.rollover_enabled ? 'true' : 'false';
    if ($('cfg-rollover-carry')) $('cfg-rollover-carry').value = cfg.rollover_carry_cop ?? 185000;

    const recEl = $('recurring-list');
    if (recEl) {
      const tpls = cfg.recurring_templates || [];
      recEl.innerHTML = tpls.map(t => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);gap:8px;font-size:12.5px">
          <div><strong>${catEmoji(t.category)} ${t.title}</strong> <span class="card-sub">· Día ${t.day_of_month} · ${fmtMoney(t.amount, true, t.currency)}</span></div>
          <div style="display:flex;gap:5px">
            <button class="btn btn-sm" type="button" data-toggle-rec="${t.id}">${t.active === false ? '⏸️ Pausada' : '✅ Activa'}</button>
            <button class="btn btn-sm btn-danger" type="button" data-del-rec="${t.id}">🗑️</button>
          </div>
        </div>`).join('') || '<div class="card-sub">Sin plantillas recurrentes configuradas.</div>';
    }
    updateDeepLinkPreview();
  }

  function updateDeepLinkPreview() {
    const inp = $('deeplink-text');
    const out = $('deeplink-url');
    if (!inp || !out) return;
    const base = `${window.location.origin}${window.location.pathname}`;
    out.value = `${base}?quick=${encodeURIComponent(inp.value.trim())}&auto=1`;
  }

  function buildLivePreventiveFeedback(items) {
    if (!state.data || !items.length) return { html: '', level: 'ok' };
    const s = state.data.summary;
    const cbs = state.data.category_budgets || [];
    const expenses = items.filter(it => it.type === 'expense');
    const totalCop = expenses.reduce((acc, it) => acc + toCop(Number(it.amount || 0), it.currency || 'COP'), 0);
    const totalBrl = fromCop(totalCop, 'BRL');
    if (totalCop <= 0) {
      const sumAll = items.reduce((acc, it) => acc + toCop(Number(it.amount || 0), it.currency || 'COP'), 0);
      return { html: `⚡ Listo para registrar ${items.length} movimiento(s) por <strong>${fmtMoney(sumAll)}</strong>.`, level: 'ok' };
    }
    const wantsAdd = expenses.filter(it => it.bucket === 'wants').reduce((a, it) => a + toCop(Number(it.amount || 0), it.currency || 'COP'), 0);
    const wantsRemAfter = Math.max(0, (s.effective_wants_budget_cop || s.rule_split.budget_cop.wants) - s.wants_cop - wantsAdd);
    const dailyAfter = wantsRemAfter / Math.max(1, s.days_remaining);
    let level = 'ok';
    const catNotes = [];
    const byCat = {};
    expenses.forEach(it => { const c = it.category || 'General'; byCat[c] = (byCat[c] || 0) + toCop(Number(it.amount || 0), it.currency || 'COP'); });
    for (const [cat, addCop] of Object.entries(byCat)) {
      const found = cbs.find(b => b.category.toLowerCase() === cat.toLowerCase());
      if (found && found.budget_cop > 0) {
        const nextSpent = found.spent_cop + addCop;
        const nextPct = Math.round((nextSpent / found.budget_cop) * 100);
        const nextRem = Math.max(0, found.budget_cop - nextSpent);
        if (nextPct >= 90) level = 'danger';
        else if (nextPct >= 75 && level !== 'danger') level = 'warn';
        catNotes.push(`${found.emoji} ${found.category}: <strong>${nextPct}%</strong> (quedan ${fmtMoney(nextRem, true)})`);
      }
    }
    const antCount = expenses.filter(it => toCop(Number(it.amount || 0), it.currency || 'COP') <= (state.data.config.ant_expense_threshold_cop || 35000)).length;
    const lines = [
      `${antCount ? `🐜 ${antCount} posible(s) gasto(s) hormiga · ` : ''}<strong>Te quedan ${fmtMoney(wantsRemAfter, true)} en Deseos</strong> (Safe-to-Spend tras registrar: <strong>${fmtMoney(dailyAfter, true)}/día</strong>).`,
      `🇧🇷 Equivale a <strong>R$${totalBrl.toFixed(1)} BRL</strong> de tu Viaje Brasil 2027 (anualizado: R$${Math.round(totalBrl * 12)} BRL).`,
    ];
    if (catNotes.length) lines.push(`🎯 Impacto categoría: ${catNotes.join(' · ')}`);
    return { html: lines.join('<br/>'), level };
  }

  function updateTxNudge() {
    const box = $('tx-nudge');
    if (!box || !state.data) return;
    const type = $('tx-type').value;
    const bucket = $('tx-bucket').value;
    const amount = Number($('tx-amount').value || 0);
    const cur = $('tx-currency').value;
    const category = $('tx-category').value || 'General';
    if (type !== 'expense' || amount <= 0) { box.classList.remove('show'); return; }
    const fb = buildLivePreventiveFeedback([{ type, bucket, amount, currency: cur, category }]);
    box.innerHTML = fb.html;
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
    const prof = activeProfile();
    const defaultScope = state.data.config.mode === 'pareja' ? 'ours' : (prof === 'B' ? 'yours' : 'mine');
    $('tx-scope').value = tx ? tx.scope : defaultScope;
    $('tx-payer').value = tx ? tx.payer : (state.data.config.mode === 'individual' ? prof : 'A');
    if ($('tx-tags')) $('tx-tags').value = tx && tx.tags ? tx.tags.map(t => `#${t}`).join(' ') : '';
    const hintsEl = $('tx-modal-tag-hints');
    if (hintsEl) {
      const sug = (state.data.meta && state.data.meta.suggested_tags) || ['nu', 'bancolombia', 'efectivo', 'quincena', 'brasil2027'];
      hintsEl.innerHTML = sug.map(t => `<button type="button" class="tag-chip" data-add-modal-tag="${t}">+#${t}</button>`).join('');
    }
    $('tx-notes').value = tx ? (tx.notes || '') : '';
    updateTxNudge();
    $('modal-tx').classList.add('open');
  }

  async function loadDashboard() {
    state.data = await api('/api/dashboard');
    state.displayCurrency = state.data.config.display_currency || 'COP';
    const savedTheme = (() => { try { return localStorage.getItem('f27_theme_v2'); } catch (_) { return null; } })();
    applyTheme(savedTheme || 'warm-light');
    renderAll();
    if (!state.recurringChecked) {
      state.recurringChecked = true;
      try {
        const rec = await api('/api/recurring/run', { method: 'POST' });
        if (rec.created_count > 0) {
          state.data = rec.dashboard;
          renderAll();
          toast(`🔁 ${rec.created_count} recurrente(s) auto-agendada(s) hoy`);
        }
      } catch (_) {}
    }
    if (!state.deepLinkProcessed) {
      state.deepLinkProcessed = true;
      await handleUrlDeepLinks();
    }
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
    if (mOpt) { state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ mode: mOpt.dataset.mode }) }); renderAll(); if (state.view === 'projection') runProjection(); toast(mOpt.dataset.mode === 'pareja' ? 'Modo cambiado a En Pareja' : `Modo Individual · ${memberNames()[activeProfile()]}`); return; }
    const pOpt = e.target.closest('#profile-switch .seg-opt');
    if (pOpt) { state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ active_profile: pOpt.dataset.profile }) }); renderAll(); if (state.view === 'projection') runProjection(); toast(`Perfil Individual: ${memberNames()[pOpt.dataset.profile]}`); return; }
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
    if (cg) { const g = state.data.goals.find(x => x.id === cg.dataset.contribGoal); if (g) { $('contrib-goal-id').value = g.id; $('contrib-title').textContent = `Págate Primero · ${g.name}`; if ($('contrib-payer')) $('contrib-payer').value = state.data.config.mode === 'individual' ? activeProfile() : 'A'; $('modal-contrib').classList.add('open'); } return; }
    const dg = e.target.closest('[data-del-goal]');
    if (dg) { const r = await api(`/api/goals/${dg.dataset.delGoal}`, { method: 'DELETE' }); state.data = r.dashboard; renderAll(); toast('Meta eliminada'); return; }
    const eaBtn = e.target.closest('[data-ea-val]');
    if (eaBtn) { $('sim-ea').value = eaBtn.dataset.eaVal; runYieldSim(); return; }
    const tagBtn = e.target.closest('[data-tag-filter]');
    if (tagBtn) { const t = tagBtn.dataset.tagFilter || null; state.selectedTag = (state.selectedTag === t) ? null : t; if (state.view !== 'transactions') setView('transactions'); renderTransactions(); return; }
    const addMTag = e.target.closest('[data-add-modal-tag]');
    if (addMTag && $('tx-tags')) { const cur = $('tx-tags').value.trim(); const tok = `#${addMTag.dataset.addModalTag}`; if (!cur.toLowerCase().includes(tok)) $('tx-tags').value = cur ? `${cur} ${tok}` : tok; return; }
    const editCat = e.target.closest('[data-edit-cat-budget]');
    if (editCat) {
      const cat = editCat.dataset.editCatBudget;
      const cur = Number(editCat.dataset.curBudget || 0);
      const ans = window.prompt(`Nuevo tope mensual en COP para ${cat}:`, String(cur));
      if (ans !== null && ans !== '' && Number.isFinite(Number(ans)) && Number(ans) >= 0) {
        state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ category_budgets_cop: { [cat]: Number(ans) } }) });
        renderAll();
        toast(`🎯 Tope de ${cat} actualizado`);
      }
      return;
    }
    const rmQuick = e.target.closest('[data-rm-quick]');
    if (rmQuick) { state.quickDrafts.splice(Number(rmQuick.dataset.rmQuick), 1); renderQuickPreview(); return; }
    const togRec = e.target.closest('[data-toggle-rec]');
    if (togRec) {
      const tpls = (state.data.config.recurring_templates || []).map(t => t.id === togRec.dataset.toggleRec ? { ...t, active: t.active === false } : t);
      state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ recurring_templates: tpls }) });
      renderAll();
      toast('🔁 Plantilla recurrente actualizada');
      return;
    }
    const delRec = e.target.closest('[data-del-rec]');
    if (delRec) {
      const tpls = (state.data.config.recurring_templates || []).filter(t => t.id !== delRec.dataset.delRec);
      state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ recurring_templates: tpls }) });
      renderAll();
      toast('🗑️ Plantilla recurrente eliminada');
      return;
    }
    const sugQ = e.target.closest('[data-chat-q]');
    if (sugQ) { await sendChatQuestion(sugQ.dataset.chatQ); return; }
  });

  $('btn-open-tx').addEventListener('click', () => openTxModal());
  $('btn-open-tx-2').addEventListener('click', () => openTxModal());
  $('btn-open-goal').addEventListener('click', () => $('modal-goal').classList.add('open'));
  ['tx-search', 'tx-filter-scope', 'tx-filter-type', 'tx-filter-ant'].forEach(id => $(id).addEventListener('input', renderTransactions));
  ['tx-type', 'tx-bucket', 'tx-amount', 'tx-currency', 'tx-category'].forEach(id => $(id).addEventListener('input', updateTxNudge));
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
    const rawTags = $('tx-tags') ? $('tx-tags').value : '';
    const tags = rawTags.split(/[,\s]+/).map(s => s.replace(/^#+/, '').trim().toLowerCase()).filter(Boolean);
    const payload = {
      date: $('tx-date').value, type: $('tx-type').value, title: $('tx-title').value,
      amount: Number($('tx-amount').value), currency: $('tx-currency').value,
      category: $('tx-category').value, bucket: $('tx-bucket').value,
      scope: $('tx-scope').value, payer: $('tx-payer').value, tags, notes: $('tx-notes').value,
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
      rollover_enabled: $('cfg-rollover') ? $('cfg-rollover').value === 'true' : false,
      rollover_carry_cop: $('cfg-rollover-carry') ? Number($('cfg-rollover-carry').value || 0) : 185000,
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

  // ===== CAPTURA RÁPIDA NATURAL + VOZ (WEB SPEECH es-CO) =====
  function renderQuickPreview() {
    const wrap = $('quick-preview');
    const list = $('quick-items-list');
    const fbEl = $('quick-feedback');
    if (!wrap || !list || !fbEl) return;
    if (!state.quickDrafts.length) {
      wrap.classList.remove('show');
      list.innerHTML = '';
      fbEl.innerHTML = '';
      return;
    }
    wrap.classList.add('show');
    const fb = buildLivePreventiveFeedback(state.quickDrafts);
    fbEl.className = `quick-feedback ${fb.level === 'danger' ? 'danger' : (fb.level === 'warn' ? 'warn' : '')}`;
    fbEl.innerHTML = fb.html;

    const cats = Object.keys((state.data && state.data.meta && state.data.meta.category_catalog) || { General: 1, 'Cafetería': 1, Salidas: 1, Mercado: 1, Domicilios: 1, Transporte: 1, Snacks: 1 });
    list.innerHTML = state.quickDrafts.map((it, idx) => `
      <div class="quick-item-row" data-q-idx="${idx}">
        <span style="font-size:18px;text-align:center">${catEmoji(it.category)}</span>
        <input type="text" data-qf="title" value="${String(it.title || '').replace(/"/g, '&quot;')}" placeholder="Concepto" />
        <input type="number" data-qf="amount" step="any" min="0.01" value="${it.amount}" />
        <select data-qf="currency">
          <option value="COP" ${it.currency === 'COP' ? 'selected' : ''}>COP</option>
          <option value="USD" ${it.currency === 'USD' ? 'selected' : ''}>USD</option>
          <option value="BRL" ${it.currency === 'BRL' ? 'selected' : ''}>BRL</option>
        </select>
        <select data-qf="category">
          ${Array.from(new Set([it.category, ...cats])).map(c => `<option value="${c}" ${c === it.category ? 'selected' : ''}>${catEmoji(c)} ${c}</option>`).join('')}
        </select>
        <select data-qf="scope">
          <option value="ours" ${it.scope === 'ours' ? 'selected' : ''}>Nuestro</option>
          <option value="mine" ${it.scope === 'mine' ? 'selected' : ''}>Mío</option>
          <option value="yours" ${it.scope === 'yours' ? 'selected' : ''}>Tuyo</option>
        </select>
        <input type="text" data-qf="tags" value="${(it.tags || []).map(t => `#${t}`).join(' ')}" placeholder="#tags" />
        <button type="button" class="btn btn-sm btn-danger" data-rm-quick="${idx}" title="Quitar">✕</button>
      </div>`).join('');
  }

  async function analyzeQuickText(text) {
    const raw = String(text || '').trim();
    if (!raw) { state.quickDrafts = []; renderQuickPreview(); return []; }
    const res = await api('/api/transactions/parse', { method: 'POST', body: JSON.stringify({ text: raw }) });
    state.quickDrafts = res.items || [];
    renderQuickPreview();
    if (!state.quickDrafts.length) toast('No detecté montos en la frase (ej. Almuerzo 28000 y café 7000)');
    return state.quickDrafts;
  }

  async function saveQuickDrafts() {
    if (!state.quickDrafts.length) return;
    const payload = state.quickDrafts.map(it => ({
      date: it.date || `${state.data.config.active_month}-${String(state.data.config.current_day_of_month).padStart(2, '0')}`,
      type: it.type || 'expense',
      title: it.title || it.category || 'Movimiento',
      amount: Number(it.amount),
      currency: it.currency || 'COP',
      category: it.category || 'General',
      bucket: it.bucket || 'wants',
      scope: it.scope || 'ours',
      payer: it.payer || 'A',
      tags: Array.isArray(it.tags) ? it.tags : [],
      notes: it.notes || 'Captura rápida natural',
    }));
    const res = await api('/api/transactions/batch', { method: 'POST', body: JSON.stringify({ items: payload }) });
    state.data = res.dashboard;
    state.quickDrafts = [];
    if ($('quick-input')) $('quick-input').value = '';
    renderQuickPreview();
    renderAll();
    toast(`⚡ ${res.count} movimiento(s) guardado(s) en 1 clic`);
  }

  if ($('quick-items-list')) {
    $('quick-items-list').addEventListener('input', (e) => {
      const row = e.target.closest('.quick-item-row');
      if (!row) return;
      const idx = Number(row.dataset.qIdx);
      const field = e.target.dataset.qf;
      if (!state.quickDrafts[idx] || !field) return;
      if (field === 'amount') state.quickDrafts[idx].amount = Number(e.target.value || 0);
      else if (field === 'tags') state.quickDrafts[idx].tags = e.target.value.split(/[,\s]+/).map(s => s.replace(/^#+/, '').trim().toLowerCase()).filter(Boolean);
      else state.quickDrafts[idx][field] = e.target.value;
      const fb = buildLivePreventiveFeedback(state.quickDrafts);
      const fbEl = $('quick-feedback');
      if (fbEl) {
        fbEl.className = `quick-feedback ${fb.level === 'danger' ? 'danger' : (fb.level === 'warn' ? 'warn' : '')}`;
        fbEl.innerHTML = fb.html;
      }
    });
  }
  let quickDebounce = null;
  if ($('quick-input')) {
    $('quick-input').addEventListener('input', (e) => {
      clearTimeout(quickDebounce);
      const val = e.target.value;
      if (!val.trim()) { state.quickDrafts = []; renderQuickPreview(); return; }
      if (/\d/.test(val)) quickDebounce = setTimeout(() => analyzeQuickText(val).catch(() => {}), 320);
    });
    $('quick-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); analyzeQuickText($('quick-input').value).catch(err => toast(err.message)); }
    });
  }
  if ($('btn-quick-parse')) $('btn-quick-parse').addEventListener('click', () => analyzeQuickText($('quick-input').value).catch(err => toast(err.message)));
  if ($('btn-quick-save')) $('btn-quick-save').addEventListener('click', () => saveQuickDrafts().catch(err => toast(err.message)));
  if ($('btn-quick-clear')) $('btn-quick-clear').addEventListener('click', () => { state.quickDrafts = []; if ($('quick-input')) $('quick-input').value = ''; renderQuickPreview(); });

  // Reconocimiento de voz Web Speech API (es-CO)
  if ($('btn-quick-voice')) {
    $('btn-quick-voice').addEventListener('click', () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { toast('Tu navegador no soporta dictado de voz; escribe directo en la barra rápida.'); return; }
      const btn = $('btn-quick-voice');
      const rec = new SR();
      rec.lang = 'es-CO';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      btn.classList.add('listening');
      btn.textContent = '🔴 Escuchando...';
      rec.onresult = (ev) => {
        const transcript = Array.from(ev.results).map(r => r[0].transcript).join(' ').trim();
        if ($('quick-input')) $('quick-input').value = transcript;
      };
      rec.onerror = () => { toast('No se pudo capturar audio (revisa permisos de micrófono).'); };
      rec.onend = () => {
        btn.classList.remove('listening');
        btn.textContent = '🎙️ Voz';
        if ($('quick-input') && $('quick-input').value.trim()) analyzeQuickText($('quick-input').value).catch(() => {});
      };
      rec.start();
    });
  }

  // ===== TOGGLE TEMA CLARO CÁLIDO MONAI & VISTA COMPACTA =====
  if ($('btn-theme-toggle')) {
    $('btn-theme-toggle').addEventListener('click', async () => {
      const next = document.documentElement.dataset.theme === 'warm-light' ? 'dark' : 'warm-light';
      applyTheme(next);
      if (state.data) renderAll();
      try { state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ theme: next }) }); } catch (_) {}
      toast(next === 'warm-light' ? '☀️ Tema MonAi activado' : '🌙 Tema Oscuro Fintech activado');
    });
  }
  if ($('btn-tx-view-mode')) {
    $('btn-tx-view-mode').addEventListener('click', () => {
      state.txCompactMode = !state.txCompactMode;
      $('btn-tx-view-mode').textContent = state.txCompactMode ? '📋 Vista Tabla' : '📱 Vista Compacta';
      renderTransactions();
    });
  }

  // ===== RECURRENTES & DEEP LINK BUILDER =====
  if ($('btn-run-recurring')) {
    $('btn-run-recurring').addEventListener('click', async () => {
      const r = await api('/api/recurring/run', { method: 'POST' });
      state.data = r.dashboard;
      renderAll();
      toast(r.created_count > 0 ? `🔁 ${r.created_count} movimiento(s) auto-agendado(s)` : '✅ Todas las recurrentes hasta hoy ya están al día');
    });
  }
  if ($('rec-add-form')) {
    $('rec-add-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tpls = [...(state.data.config.recurring_templates || [])];
      tpls.push({
        id: `rec_${Date.now().toString(36)}`,
        day_of_month: Number($('rec-day').value || 15),
        type: 'expense',
        title: $('rec-title').value.trim(),
        amount: Number($('rec-amount').value),
        currency: 'COP',
        category: $('rec-cat').value.trim() || 'Suscripciones',
        bucket: 'needs',
        scope: state.data.config.mode === 'pareja' ? 'ours' : (activeProfile() === 'B' ? 'yours' : 'mine'),
        payer: state.data.config.mode === 'individual' ? activeProfile() : 'A',
        tags: ['recurrente'],
        active: true,
      });
      state.data = await api('/api/config', { method: 'PUT', body: JSON.stringify({ recurring_templates: tpls }) });
      $('rec-add-form').reset();
      renderAll();
      toast('🔁 Plantilla recurrente agregada');
    });
  }
  if ($('deeplink-text')) $('deeplink-text').addEventListener('input', updateDeepLinkPreview);
  if ($('btn-copy-deeplink')) {
    $('btn-copy-deeplink').addEventListener('click', async () => {
      updateDeepLinkPreview();
      try { await navigator.clipboard.writeText($('deeplink-url').value); toast('📲 Deep Link copiado para Apple Shortcuts / Android'); }
      catch (_) { $('deeplink-url').select(); toast('Selecciona y copia el Deep Link'); }
    });
  }

  // ===== MINI-CHAT PREGÚNTALE A TUS FINANZAS =====
  function appendChatBubble(role, text, highlights = []) {
    const box = $('chat-messages');
    if (!box) return;
    const hlHtml = (highlights || []).length
      ? `<div class="chat-highlights">${highlights.map(h => `<span class="pill pill-cyan">${h}</span>`).join('')}</div>`
      : '';
    const div = document.createElement('div');
    div.className = `chat-bubble ${role}`;
    div.innerHTML = `${text}${hlHtml}`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }
  function openChatDrawer() {
    const bg = $('chat-drawer-bg');
    if (!bg) return;
    bg.classList.add('open');
    if (!state.chatInitialized) {
      state.chatInitialized = true;
      const sug = ['¿Cuánto llevo en gastos hormiga?', '¿Quién le debe a quién este mes?', '¿Cómo va el Viaje Brasil 2027?', '¿Cuánto puedo gastar hoy?', '¿Cuánto gasté con #nu?'];
      if ($('chat-suggestions')) {
        $('chat-suggestions').innerHTML = sug.map(q => `<button type="button" class="tag-chip" data-chat-q="${q}">${q}</button>`).join('');
      }
      appendChatBubble('bot', '¡Hola! Pregúntame sobre tus gastos, micro-fugas hormiga, balance de pareja, metas 2027 o cualquier #hashtag.');
    }
    if ($('chat-input') && window.innerWidth > 768) $('chat-input').focus();
  }
  async function sendChatQuestion(question) {
    const q = String(question || '').trim();
    if (!q) return;
    appendChatBubble('user', q);
    try {
      const res = await api('/api/ai-insights', { method: 'POST', body: JSON.stringify({ question: q, mode: state.data.config.mode, profile: activeProfile() }) });
      appendChatBubble('bot', res.answer, res.highlights || []);
    } catch (err) {
      appendChatBubble('bot', `Error consultando insights: ${err.message}`);
    }
  }
  if ($('chat-fab')) $('chat-fab').addEventListener('click', openChatDrawer);
  if ($('btn-open-chat')) $('btn-open-chat').addEventListener('click', openChatDrawer);
  if ($('btn-close-chat')) $('btn-close-chat').addEventListener('click', () => $('chat-drawer-bg').classList.remove('open'));
  if ($('chat-drawer-bg')) $('chat-drawer-bg').addEventListener('click', (e) => { if (e.target.id === 'chat-drawer-bg') $('chat-drawer-bg').classList.remove('open'); });
  if ($('chat-form')) {
    $('chat-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = $('chat-input').value.trim();
      $('chat-input').value = '';
      await sendChatQuestion(q);
    });
  }

  // ===== SYNC LIGERO EN PAREJA (SOLO 'OURS', SIN LOGIN) =====
  if ($('btn-sync-copy-link')) {
    $('btn-sync-copy-link').addEventListener('click', async () => {
      const pkg = await api('/api/couple/sync-export');
      const url = `${window.location.origin}${window.location.pathname}?sync=${encodeSyncPayload(pkg)}`;
      try { await navigator.clipboard.writeText(url); toast(`🔗 Enlace con ${pkg.transactions.length} gastos 'Nuestro' copiado`); }
      catch (_) { if ($('sync-import-input')) $('sync-import-input').value = url; toast('Enlace generado en el cuadro inferior'); }
    });
  }
  if ($('btn-sync-copy-json')) {
    $('btn-sync-copy-json').addEventListener('click', async () => {
      const pkg = await api('/api/couple/sync-export');
      const raw = JSON.stringify(pkg);
      try { await navigator.clipboard.writeText(raw); toast(`📋 Código JSON con ${pkg.transactions.length} gastos 'Nuestro' copiado`); }
      catch (_) { if ($('sync-import-input')) $('sync-import-input').value = raw; toast('JSON generado en el cuadro inferior'); }
    });
  }
  if ($('btn-sync-import')) {
    $('btn-sync-import').addEventListener('click', async () => {
      try {
        const pkg = decodeSyncPayload($('sync-import-input').value);
        const res = await api('/api/couple/sync-import', { method: 'POST', body: JSON.stringify(pkg) });
        state.data = res.dashboard;
        $('sync-import-input').value = '';
        renderAll();
        toast(`💑 Sync pareja: ${res.added_count} agregado(s), ${res.skipped_count} ya existían`);
      } catch (err) {
        toast(`Error Sync: ${err.message}`);
      }
    });
  }

  // ===== DEEP LINKS ?quick=... & ?sync=... =====
  async function handleUrlDeepLinks() {
    const params = new URLSearchParams(window.location.search);
    const quick = params.get('quick');
    const autoSave = params.get('auto') === '1' || params.get('save') === '1';
    const syncToken = params.get('sync');
    let shouldCleanUrl = false;
    if (quick) {
      shouldCleanUrl = true;
      if ($('quick-input')) $('quick-input').value = quick;
      const items = await analyzeQuickText(quick);
      if (autoSave && items.length > 0) {
        await saveQuickDrafts();
        toast(`📲 Deep Link registrado (${items.length} movimiento(s))`);
      } else if (items.length > 0) {
        toast('📲 Deep Link cargado: revisa y guarda en 1 clic');
      }
    }
    if (syncToken) {
      shouldCleanUrl = true;
      try {
        const pkg = decodeSyncPayload(syncToken);
        const res = await api('/api/couple/sync-import', { method: 'POST', body: JSON.stringify(pkg) });
        state.data = res.dashboard;
        renderAll();
        toast(`💑 Sync recibido: +${res.added_count} gasto(s) 'Nuestro' fusionado(s)`);
      } catch (err) {
        toast(`Error en enlace ?sync: ${err.message}`);
      }
    }
    if (shouldCleanUrl && window.history && window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  // Registro PWA Service Worker (GitHub Pages y FastAPI)
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  loadDashboard().catch(err => toast(`Error: ${err.message}`));
})();
