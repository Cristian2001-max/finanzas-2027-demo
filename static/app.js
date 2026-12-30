/* Nuestra Cuenta — Lógica Frontend (Pareja & Mi espacio, Deudas, Metas, Reportes, Calendario, Privacidad) */
(() => {
  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const state = {
    dash: null,
    view: 'home',
    reportScope: 'pareja',
    reportPeriod: '1m',
    calMonth: null,
    calSelectedDay: null,
    calData: null,
    unlockedPins: { A: false, B: false },
    pendingPinAction: null,
    lastHint: null,
    hintTimer: null,
  };

  const VIEW_META = {
    home: ['Inicio', 'Finanzas compartidas e individuales de forma sencilla'],
    reports: ['Reportes', 'Resumen mensual, trimestral y anual en pareja e individual'],
    calendar: ['Calendario', 'Consulta tus movimientos organizados por fecha'],
    settings: ['Configuración', 'Integrantes, reparto, privacidad y respaldo'],
  };

  const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtMoney(val, compact = false) {
    const n = Number(val || 0);
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    if (compact) {
      if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e7 ? 1 : 2)}M`;
      if (abs >= 1e3) return `${sign}$${Math.round(abs / 1e3)}k`;
    }
    return `${sign}$${Math.round(abs).toLocaleString('es-CO')}`;
  }

  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  async function api(url, opts = {}) {
    const cfg = { headers: { 'Content-Type': 'application/json' }, ...opts };
    if (cfg.body && typeof cfg.body !== 'string') cfg.body = JSON.stringify(cfg.body);
    const res = await fetch(url, cfg);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || `Error ${res.status}`);
    return data;
  }

  function getMembers() {
    const list = state.dash?.config?.members || [{ id: 'A', name: 'Cristian' }, { id: 'B', name: 'Jenni' }];
    const byId = Object.fromEntries(list.map((m) => [m.id, m]));
    return { list, byId, nameA: byId.A?.name || 'Cristian', nameB: byId.B?.name || 'Jenni' };
  }

  function activeMode() {
    return state.dash?.config?.mode === 'individual' ? 'individual' : 'pareja';
  }

  function activeProfile() {
    return state.dash?.config?.active_profile === 'B' ? 'B' : 'A';
  }

  function catEmoji(cat) {
    return state.dash?.meta?.category_catalog?.[cat]?.emoji || '🏷️';
  }

  function openModal(id) {
    const el = $(id);
    if (el) el.classList.add('open');
  }
  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.remove('open');
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'nuestra-cuenta';
  }

  function updateHeaderAndSwitches() {
    const cfg = state.dash.config;
    const { nameA, nameB } = getMembers();
    const mode = activeMode();
    const prof = activeProfile();
    applyTheme(cfg.theme);

    $$('#mode-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    $('profile-switch').style.display = mode === 'individual' ? 'inline-flex' : 'none';
    $('profile-opt-a').textContent = nameA;
    $('profile-opt-b').textContent = nameB;
    $$('#profile-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.profile === prof));
    $('sb-space-note').textContent = mode === 'pareja'
      ? 'Espacio compartido visible para ambos'
      : `Espacio privado de ${prof === 'B' ? nameB : nameA}`;

    const [h, sub] = VIEW_META[state.view] || VIEW_META.home;
    $('view-heading').textContent = h;
    $('view-subheading').textContent = sub;
  }

  function renderTxItem(tx) {
    const { byId } = getMembers();
    const who = byId[tx.payer]?.name || tx.payer;
    const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '★ ';
    const spaceTag = tx.scope === 'ours' ? '💑 En pareja' : '🔒 Mi espacio';
    return `<div class="tx-item">
      <div class="tx-left">
        <div class="tx-ico">${catEmoji(tx.category)}</div>
        <div class="tx-info">
          <div class="tx-title">${esc(tx.title)}</div>
          <div class="tx-sub"><span>${esc(tx.date)}</span><span>· ${esc(tx.category)}</span><span>· ${esc(who)}</span><span>· ${spaceTag}</span></div>
        </div>
      </div>
      <div class="tx-right">
        <div class="tx-amount ${tx.type}">${sign}${fmtMoney(tx.amount_cop)}</div>
        <button class="icon-btn" data-edit-tx="${esc(tx.id)}" title="Editar" type="button">✏️</button>
        <button class="icon-btn" data-del-tx="${esc(tx.id)}" title="Eliminar" type="button">🗑️</button>
      </div>
    </div>`;
  }

  function renderHome() {
    const d = state.dash;
    const mode = activeMode();
    const prof = activeProfile();
    const { nameA, nameB } = getMembers();
    const isPair = mode === 'pareja';
    const space = isPair ? d.space_overview.couple_space : d.space_overview.private_space;

    $('privacy-banner').style.display = isPair ? 'none' : 'flex';
    const kpis = isPair
      ? [
          { cls: 'card-hero', lbl: 'Dinero disponible en pareja', val: fmtMoney(space.available_cop), meta: `Mes ${space.month}`, valCls: 'val-aqua' },
          { cls: '', lbl: 'Ingresos del mes', val: fmtMoney(space.income_cop), meta: 'Ingresos combinados del hogar', valCls: 'val-aqua' },
          { cls: '', lbl: 'Gastos del mes', val: fmtMoney(space.expenses_cop), meta: 'Gastos compartidos registrados', valCls: 'val-pink' },
          { cls: '', lbl: 'Ahorro compartido del mes', val: fmtMoney(space.savings_cop), meta: `Deudas pendientes: ${fmtMoney(d.debts_summary.pending_total_cop)}`, valCls: 'val-warm' },
        ]
      : [
          { cls: 'card-hero', lbl: `Saldo disponible (${prof === 'B' ? nameB : nameA})`, val: fmtMoney(space.available_cop), meta: `Mes ${space.month} · Solo visible para ti`, valCls: 'val-aqua' },
          { cls: '', lbl: 'Mis ingresos del mes', val: fmtMoney(space.income_cop), meta: 'Ingresos personales', valCls: 'val-aqua' },
          { cls: '', lbl: 'Mis gastos del mes', val: fmtMoney(space.expenses_cop), meta: `Aporte a pareja: ${fmtMoney(space.shared_contribution_cop)}`, valCls: 'val-pink' },
          { cls: '', lbl: 'Mis ahorros personales', val: fmtMoney(space.total_personal_saved_cop), meta: `Ahorrado este mes: ${fmtMoney(space.savings_cop)}`, valCls: 'val-warm' },
        ];

    $('home-kpi-grid').innerHTML = kpis.map((k) => `
      <div class="card ${k.cls}">
        <div class="kpi-label">${k.lbl}</div>
        <div class="kpi-val mono ${k.valCls}">${k.val}</div>
        <div class="kpi-meta">${k.meta}</div>
      </div>`).join('');

    $('home-cat-sub').textContent = isPair ? `Gastos compartidos · ${space.month}` : `Tus gastos personales · ${space.month}`;
    window.FinCharts.renderCategoryDonut($('home-cat-chart'), space.categories, fmtMoney);

    if (isPair) {
      $('home-right-title').textContent = 'Resumen de cada integrante';
      $('home-right-sub').textContent = `${d.couple.active.label} · ${d.couple.active.peso_a_pct}% / ${d.couple.active.peso_b_pct}%`;
      $('btn-quick-settle').style.display = d.couple.active.is_settled ? 'none' : 'inline-flex';
      const rows = (space.members_summary || []).map((m) => `
        <div class="member-row">
          <div class="row-top">
            <div class="row-title">👤 ${esc(m.name)} <span class="badge badge-aqua">${m.share_pct}%</span></div>
            <div class="mono"><strong>${fmtMoney(m.paid_shared_cop)}</strong> <span class="card-sub">pagado</span></div>
          </div>
          <div class="row-meta">
            <span>Cuota esperada: <strong>${fmtMoney(m.expected_shared_cop)}</strong></span>
            <span>Ahorro compartido: <strong>${fmtMoney(m.saved_shared_cop)}</strong></span>
          </div>
        </div>`).join('');
      const settleBox = d.couple.active.is_settled
        ? `<div class="settle-banner"><span>✅ Cuentas compartidas saldadas este mes</span></div>`
        : `<div class="settle-banner"><span>⚖️ ${esc(d.couple.active.summary)}</span><strong class="mono">${fmtMoney(d.couple.active.transfer_cop)}</strong></div>`;
      $('home-members-body').innerHTML = `<div class="stack-list">${rows}</div>${settleBox}`;
    } else {
      $('home-right-title').textContent = 'Tu resumen privado';
      $('home-right-sub').textContent = 'Balance personal sin mezclar con el otro integrante';
      $('btn-quick-settle').style.display = 'none';
      $('home-members-body').innerHTML = `<div class="stack-list">
        <div class="member-row"><div class="row-top"><span class="row-title">💰 Ingresos personales</span><strong class="mono val-aqua">${fmtMoney(space.income_cop)}</strong></div></div>
        <div class="member-row"><div class="row-top"><span class="row-title">🤝 Aporte a gastos en pareja</span><strong class="mono">${fmtMoney(space.shared_contribution_cop)}</strong></div></div>
        <div class="member-row"><div class="row-top"><span class="row-title">🛍️ Gastos personales</span><strong class="mono val-pink">${fmtMoney(space.expenses_cop)}</strong></div></div>
        <div class="member-row"><div class="row-top"><span class="row-title">🌱 Ahorro personal acumulado</span><strong class="mono val-warm">${fmtMoney(space.total_personal_saved_cop)}</strong></div></div>
      </div>`;
    }

    $('home-debts-card').style.display = isPair ? 'block' : 'none';
    if (isPair) renderDebts();
    $('home-goals-title').textContent = isPair ? 'Metas de ahorro compartidas' : 'Mis metas de ahorro personales';
    renderGoals(space.goals || []);
    $('home-tx-title').textContent = isPair ? 'Movimientos compartidos' : `Movimientos privados de ${prof === 'B' ? nameB : nameA}`;
    renderHomeTransactions();
  }

  function renderDebts() {
    const ds = state.dash.debts_summary || { items: [], net_between_members: {} };
    $('home-debts-sub').textContent = ds.net_between_members?.summary || 'Sin deudas pendientes';
    if (!ds.items || !ds.items.length) {
      $('home-debts-list').innerHTML = '<div class="empty-state">✨ No hay deudas registradas entre ustedes.</div>';
      return;
    }
    $('home-debts-list').innerHTML = `<div class="stack-list">${ds.items.map((d) => {
      const stCls = d.status === 'pagada' ? 'badge-aqua' : d.status === 'parcial' ? 'badge-warm' : 'badge-pink';
      return `<div class="debt-row">
        <div class="row-top">
          <div class="row-title">${esc(d.debtor_name)} → ${esc(d.creditor_name)} <span class="badge ${stCls}">${esc(d.status)}</span></div>
          <strong class="mono">${fmtMoney(d.pending_cop)} <span class="card-sub">pendiente</span></strong>
        </div>
        <div class="row-meta">
          <span>📝 ${esc(d.reason)}</span>
          <span>Total: ${fmtMoney(d.amount_cop)} · Abonado: ${fmtMoney(d.paid_cop)}</span>
          <span>📅 ${esc(d.date)}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, d.progress_pct || 0)}%"></div></div>
        <div class="row-actions">
          ${d.pending_cop > 0 ? `<button class="btn btn-soft btn-sm" data-pay-debt="${esc(d.id)}" type="button">💵 Registrar abono</button>` : ''}
          <button class="btn btn-danger btn-sm" data-del-debt="${esc(d.id)}" type="button">Eliminar</button>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function renderGoals(goals) {
    if (!goals.length) {
      $('home-goals-list').innerHTML = '<div class="empty-state">🎯 Aún no hay metas en este espacio. ¡Crea tu primera meta!</div>';
      return;
    }
    $('home-goals-list').innerHTML = `<div class="stack-list">${goals.map((g) => `
      <div class="goal-row">
        <div class="row-top">
          <div class="row-title">${esc(g.icon || '🎯')} ${esc(g.name)}</div>
          <span class="badge badge-aqua mono">${g.progress_pct}%</span>
        </div>
        <div class="row-meta">
          <span>Ahorrado: <strong>${fmtMoney(g.current_amount_cop)}</strong></span>
          <span>Meta: <strong>${fmtMoney(g.target_cop)}</strong></span>
          <span>Faltan: <strong>${fmtMoney(g.remaining_cop)}</strong></span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, g.progress_pct || 0)}%"></div></div>
        <div class="row-actions">
          <button class="btn btn-soft btn-sm" data-contrib-goal="${esc(g.id)}" type="button">+ Aportar</button>
          <button class="btn btn-danger btn-sm" data-del-goal="${esc(g.id)}" type="button">Eliminar</button>
        </div>
      </div>`).join('')}</div>`;
  }

  function renderHomeTransactions() {
    const isPair = activeMode() === 'pareja';
    const prof = activeProfile();
    const targetScope = isPair ? 'ours' : (prof === 'B' ? 'yours' : 'mine');
    const month = state.dash.config.active_month;
    const q = ($('tx-search')?.value || '').trim().toLowerCase();
    const fType = $('tx-filter-type')?.value || 'all';
    const list = (state.dash.transactions || []).filter((t) => {
      if (!String(t.date || '').startsWith(month)) return false;
      if (t.scope !== targetScope) return false;
      if (fType !== 'all' && t.type !== fType) return false;
      if (q && !`${t.title} ${t.category} ${t.notes || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    $('home-tx-list').innerHTML = list.length
      ? list.map(renderTxItem).join('')
      : '<div class="empty-state">No hay movimientos que coincidan con el filtro en este mes.</div>';
  }

  async function loadReports() {
    const prof = activeProfile();
    const rep = await api(`/api/reports?period=${state.reportPeriod}&scope=${state.reportScope}&profile=${prof}`);
    const isPair = rep.view_scope === 'pareja';
    $$('#report-scope-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.rscope === state.reportScope));
    $$('#report-period-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.rperiod === state.reportPeriod));
    const periodLbl = state.reportPeriod === '1m' ? 'Este mes' : state.reportPeriod === '3m' ? 'Últimos 3 meses' : 'Año completo';
    $('report-cat-sub').textContent = `${isPair ? 'En pareja' : 'Mi espacio'} · ${periodLbl}`;
    $('report-kpi-grid').innerHTML = [
      { lbl: 'Ingresos totales', val: fmtMoney(rep.income_cop), cls: 'val-aqua' },
      { lbl: 'Gastos totales', val: fmtMoney(rep.expenses_cop), cls: 'val-pink' },
      { lbl: 'Ahorro en metas', val: fmtMoney(rep.savings_cop), cls: 'val-warm' },
      { lbl: 'Balance del periodo', val: fmtMoney(rep.period_saving_cop), cls: rep.period_saving_cop >= 0 ? 'val-aqua' : 'val-pink' },
    ].map((k) => `<div class="card"><div class="kpi-label">${k.lbl}</div><div class="kpi-val mono ${k.cls}">${k.val}</div><div class="kpi-meta">${periodLbl}</div></div>`).join('');
    window.FinCharts.renderCategoryDonut($('report-cat-chart'), rep.categories, fmtMoney);
    window.FinCharts.renderMonthlyComparisonBars($('report-bar-chart'), rep.monthly_series, fmtMoney);
    $('report-contrib-card').style.display = isPair ? 'block' : 'none';
    if (isPair) {
      $('report-contrib-body').innerHTML = (rep.member_contributions || []).length
        ? `<div class="stack-list">${rep.member_contributions.map((m) => `<div class="member-row"><div class="row-top"><span class="row-title">👤 ${esc(m.name)}</span><strong class="mono">${fmtMoney(m.amount_cop)} <span class="badge badge-aqua">${m.pct}%</span></strong></div><div class="progress-track"><div class="progress-fill" style="width:${m.pct}%"></div></div></div>`).join('')}</div>`
        : '<div class="empty-state">Sin aportes registrados en el periodo.</div>';
    }
    $('report-goals-title').textContent = isPair ? 'Progreso de metas compartidas' : 'Progreso de mis metas';
    $('report-goals-body').innerHTML = (rep.goals || []).length
      ? `<div class="stack-list">${rep.goals.map((g) => `<div class="goal-row"><div class="row-top"><span class="row-title">${esc(g.icon || '🎯')} ${esc(g.name)}</span><span class="badge badge-aqua mono">${g.progress_pct}%</span></div><div class="row-meta"><span>${fmtMoney(g.current_amount_cop)} / ${fmtMoney(g.target_cop)}</span></div><div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, g.progress_pct || 0)}%"></div></div></div>`).join('')}</div>`
      : '<div class="empty-state">Sin metas registradas en este espacio.</div>';
  }

  async function loadCalendar() {
    const month = state.calMonth || state.dash.config.active_month;
    state.calMonth = month;
    const cal = await api(`/api/calendar?month=${month}&mode=${activeMode()}&profile=${activeProfile()}`);
    state.calData = cal;
    $('cal-month-label').textContent = `${MONTHS_ES[(cal.month_num || 1) - 1]} ${cal.year}`;
    const cells = [];
    for (let i = 0; i < (cal.first_weekday || 0); i += 1) cells.push('<div class="cal-cell empty"></div>');
    for (let day = 1; day <= cal.days_in_month; day += 1) {
      const dStr = `${cal.month}-${String(day).padStart(2, '0')}`;
      const info = cal.days?.[dStr] || { income_cop: 0, expense_cop: 0, saving_cop: 0, count: 0 };
      const sel = state.calSelectedDay === dStr ? ' selected' : '';
      const pills = [];
      if (info.income_cop > 0) pills.push(`<span class="cal-pill inc">+${fmtMoney(info.income_cop, true)}</span>`);
      if (info.expense_cop > 0) pills.push(`<span class="cal-pill exp">-${fmtMoney(info.expense_cop, true)}</span>`);
      if (info.saving_cop > 0) pills.push(`<span class="cal-pill sav">★${fmtMoney(info.saving_cop, true)}</span>`);
      cells.push(`<button class="cal-cell${sel}" data-cal-day="${dStr}" type="button"><span class="cal-day-num">${day}</span><div class="cal-dots">${pills.join('')}</div></button>`);
    }
    $('cal-grid').innerHTML = cells.join('');
    if (!state.calSelectedDay || !state.calSelectedDay.startsWith(cal.month)) {
      const firstWithTx = Object.values(cal.days || {}).find((x) => x.count > 0)?.date;
      state.calSelectedDay = firstWithTx || `${cal.month}-01`;
    }
    renderCalDay(state.calSelectedDay);
  }

  function renderCalDay(dateStr) {
    state.calSelectedDay = dateStr;
    $$('#cal-grid .cal-cell[data-cal-day]').forEach((el) => el.classList.toggle('selected', el.dataset.calDay === dateStr));
    const info = state.calData?.days?.[dateStr] || { items: [] };
    $('cal-day-title').textContent = `Movimientos del ${dateStr}`;
    $('cal-day-sub').textContent = `${(info.items || []).length} registro(s) en ${activeMode() === 'pareja' ? 'En pareja' : 'Mi espacio'}`;
    $('cal-day-list').innerHTML = (info.items || []).length
      ? info.items.map(renderTxItem).join('')
      : '<div class="empty-state">Sin movimientos en esta fecha. Usa "+ Registrar ese día" para añadir uno.</div>';
  }

  function renderSettings() {
    const cfg = state.dash.config;
    const { byId, nameA, nameB } = getMembers();
    $('cfg-name-a').value = nameA;
    $('cfg-inc-a').value = Math.round(byId.A?.monthly_income || 0);
    $('cfg-name-b').value = nameB;
    $('cfg-inc-b').value = Math.round(byId.B?.monthly_income || 0);
    $('cfg-split-mode').value = cfg.couple_split_mode || 'proportional';
    $('cfg-custom-ratio').value = Math.round((cfg.custom_ratio_a || 0.5) * 100);
    $('cfg-active-month').value = cfg.active_month || '2027-01';
    $('cfg-theme').value = cfg.theme === 'dark' ? 'dark' : 'nuestra-cuenta';
    $('lbl-pin-a').textContent = `PIN ${nameA} (vacío = sin PIN)`;
    $('lbl-pin-b').textContent = `PIN ${nameB} (vacío = sin PIN)`;
    $('cfg-pin-a').value = cfg.privacy_pins?.A || '';
    $('cfg-pin-b').value = cfg.privacy_pins?.B || '';
  }

  function populateSelects() {
    const { nameA, nameB } = getMembers();
    const cats = Object.keys(state.dash.meta?.category_catalog || { General: {} });
    $('tx-category').innerHTML = cats.map((c) => `<option value="${esc(c)}">${catEmoji(c)} ${esc(c)}</option>`).join('');
    const memberOpts = `<option value="A">${esc(nameA)}</option><option value="B">${esc(nameB)}</option>`;
    ['tx-payer', 'debt-debtor', 'debt-creditor', 'contrib-payer'].forEach((id) => { if ($(id)) $(id).innerHTML = memberOpts; });
  }

  function openTxModal(tx = null, presetDate = null) {
    populateSelects();
    const cfg = state.dash.config;
    const defDate = presetDate || `${cfg.active_month}-${String(cfg.current_day_of_month || 18).padStart(2, '0')}`;
    $('tx-id').value = tx?.id || '';
    $('modal-tx-title').textContent = tx ? 'Editar movimiento' : 'Nuevo movimiento';
    $('tx-type').value = tx?.type || 'expense';
    $('tx-date').value = tx?.date || defDate;
    $('tx-title').value = tx?.title || '';
    $('tx-amount').value = tx ? Math.round(tx.amount_cop) : '';
    $('tx-category').value = tx?.category || 'Mercado';
    $('tx-space').value = tx ? (tx.scope === 'ours' ? 'ours' : 'private') : (activeMode() === 'pareja' ? 'ours' : 'private');
    $('tx-payer').value = tx?.payer || activeProfile();
    $('tx-notes').value = tx?.notes || '';
    $('tx-scope-hint').classList.remove('show');
    openModal('modal-tx');
  }

  function triggerScopeHint() {
    clearTimeout(state.hintTimer);
    state.hintTimer = setTimeout(async () => {
      const title = $('tx-title').value.trim();
      if (title.length < 3) { $('tx-scope-hint').classList.remove('show'); return; }
      try {
        const s = await api('/api/transactions/suggest-scope', {
          method: 'POST',
          body: { title, category: $('tx-category').value, type: $('tx-type').value, profile: $('tx-payer').value },
        });
        state.lastHint = s;
        const wanted = s.is_shared ? 'ours' : 'private';
        if ($('tx-space').value !== wanted) {
          $('tx-scope-hint-text').textContent = `💡 Sugerencia: ${s.space_label} (${s.reason})`;
          $('tx-scope-hint').classList.add('show');
        } else {
          $('tx-scope-hint').classList.remove('show');
        }
      } catch (_) {}
    }, 260);
  }

  async function requestSpaceSwitch(newMode, newProfile) {
    try {
      const targetProfile = newProfile || activeProfile();
      const pin = state.dash?.config?.privacy_pins?.[targetProfile] || '';
      if (newMode === 'individual' && pin && !state.unlockedPins[targetProfile]) {
        const { byId } = getMembers();
        state.pendingPinAction = { newMode, targetProfile, pin };
        $('pin-title').textContent = `Desbloquear espacio de ${byId[targetProfile]?.name || targetProfile}`;
        $('pin-input').value = '';
        $('pin-error').style.display = 'none';
        openModal('modal-pin');
        return;
      }
      const res = await api('/api/config', { method: 'PUT', body: { mode: newMode, active_profile: targetProfile } });
      state.dash = res.dashboard || res;
      state.reportScope = newMode === 'individual' ? 'individual' : 'pareja';
      renderAll();
    } catch (err) {
      toast(err.message || 'No se pudo cambiar de espacio');
    }
  }

  function renderAll() {
    updateHeaderAndSwitches();
    if (state.view === 'home') renderHome();
    if (state.view === 'reports') loadReports().catch((err) => toast(err.message));
    if (state.view === 'calendar') loadCalendar().catch((err) => toast(err.message));
    if (state.view === 'settings') renderSettings();
  }

  async function refreshDashboard() {
    state.dash = await api('/api/dashboard');
    if (!state.calMonth) state.calMonth = state.dash.config.active_month;
    renderAll();
  }

  function downloadBlob(text, mime, name) {
    const blob = new Blob([text], { type: mime });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }

  function bindEvents() {
    $$('#main-nav .nav-btn').forEach((btn) => btn.addEventListener('click', () => {
      state.view = btn.dataset.view;
      $$('#main-nav .nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${state.view}`));
      renderAll();
    }));
    $$('#mode-switch .seg-opt').forEach((b) => b.addEventListener('click', () => requestSpaceSwitch(b.dataset.mode, activeProfile())));
    $$('#profile-switch .seg-opt').forEach((b) => b.addEventListener('click', () => requestSpaceSwitch('individual', b.dataset.profile)));
    $$('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));
    $$('.modal-bg').forEach((bg) => bg.addEventListener('click', (e) => { if (e.target === bg) bg.classList.remove('open'); }));

    $('btn-open-tx').addEventListener('click', () => openTxModal());
    $('btn-cal-add-tx').addEventListener('click', () => openTxModal(null, state.calSelectedDay));
    $('tx-title').addEventListener('input', triggerScopeHint);
    $('tx-category').addEventListener('change', triggerScopeHint);
    $('btn-apply-hint').addEventListener('click', () => {
      if (state.lastHint) $('tx-space').value = state.lastHint.is_shared ? 'ours' : 'private';
      $('tx-scope-hint').classList.remove('show');
    });

    $('form-tx').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('tx-id').value;
      const payer = $('tx-payer').value;
      const spaceVal = $('tx-space').value;
      const cat = $('tx-category').value;
      const type = $('tx-type').value;
      const scope = spaceVal === 'ours' ? 'ours' : (payer === 'B' ? 'yours' : 'mine');
      const bucket = type === 'saving' ? 'savings' : (state.dash.meta?.category_catalog?.[cat]?.bucket || 'wants');
      const body = { date: $('tx-date').value, type, title: $('tx-title').value.trim(), amount: Number($('tx-amount').value), currency: 'COP', category: cat, bucket, scope, payer, notes: $('tx-notes').value.trim() };
      const res = await api(id ? `/api/transactions/${id}` : '/api/transactions', { method: id ? 'PUT' : 'POST', body });
      state.dash = res.dashboard;
      closeModal('modal-tx');
      renderAll();
      toast(id ? 'Movimiento actualizado' : 'Movimiento guardado');
    });

    $('tx-search').addEventListener('input', renderHomeTransactions);
    $('tx-filter-type').addEventListener('change', renderHomeTransactions);

    $('btn-open-debt').addEventListener('click', () => {
      populateSelects();
      const cfg = state.dash.config;
      $('debt-debtor').value = 'B'; $('debt-creditor').value = 'A';
      $('debt-amount').value = ''; $('debt-reason').value = '';
      $('debt-date').value = `${cfg.active_month}-${String(cfg.current_day_of_month || 18).padStart(2, '0')}`;
      openModal('modal-debt');
    });
    $('form-debt').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/debts', { method: 'POST', body: { debtor: $('debt-debtor').value, creditor: $('debt-creditor').value, amount_cop: Number($('debt-amount').value), date: $('debt-date').value, reason: $('debt-reason').value.trim() } });
        state.dash = res.dashboard; closeModal('modal-debt'); renderAll(); toast('Deuda registrada');
      } catch (err) { toast(err.message); }
    });
    $('form-debt-pay').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api(`/api/debts/${$('pay-debt-id').value}/pay`, { method: 'POST', body: { amount_cop: Number($('pay-amount').value), date: $('pay-date').value, note: $('pay-note').value.trim() } });
      state.dash = res.dashboard; closeModal('modal-debt-pay'); renderAll(); toast('Abono registrado');
    });

    $('btn-open-goal').addEventListener('click', () => {
      $('goal-name').value = ''; $('goal-target').value = ''; $('goal-current').value = '0';
      $('goal-scope').value = activeMode() === 'pareja' ? 'ours' : 'private';
      openModal('modal-goal');
    });
    $('form-goal').addEventListener('submit', async (e) => {
      e.preventDefault();
      const scope = $('goal-scope').value === 'ours' ? 'ours' : (activeProfile() === 'B' ? 'yours' : 'mine');
      const res = await api('/api/goals', { method: 'POST', body: { name: $('goal-name').value.trim(), scope, icon: $('goal-icon').value.trim() || '🎯', target_amount: Number($('goal-target').value), currency: 'COP', current_amount_cop: Number($('goal-current').value || 0), monthly_contribution_cop: Number($('goal-monthly').value || 0), target_date: $('goal-date').value, annual_yield_ea: 9.3, institution: 'Bolsillo Nuestra Cuenta', color: '#3AB0A2' } });
      state.dash = res.dashboard; closeModal('modal-goal'); renderAll(); toast('Meta creada');
    });
    $('form-goal-contrib').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api(`/api/goals/${$('contrib-goal-id').value}/contribute`, { method: 'POST', body: { amount: Number($('contrib-amount').value), currency: 'COP', payer: $('contrib-payer').value, notes: $('contrib-notes').value.trim() } });
      state.dash = res.dashboard; closeModal('modal-goal-contrib'); renderAll(); toast('Aporte registrado');
    });

    $('btn-quick-settle').addEventListener('click', async () => {
      const act = state.dash?.couple?.active;
      if (!act || act.is_settled || !act.transfer_cop) return;
      if (!confirm(`¿Registrar liquidación de ${fmtMoney(act.transfer_cop)} (${act.summary})?`)) return;
      const res = await api('/api/couple/settle', { method: 'POST', body: { month: state.dash.config.active_month, from_member: act.debtor, to_member: act.creditor, amount_cop: act.transfer_cop, split_mode: act.mode, notes: 'Saldado desde Inicio' } });
      state.dash = res.dashboard; renderAll(); toast('Mes saldado en pareja');
    });

    document.body.addEventListener('click', async (e) => {
      const edTx = e.target.closest('[data-edit-tx]');
      if (edTx) { const tx = (state.dash.transactions || []).find((t) => t.id === edTx.dataset.editTx); if (tx) openTxModal(tx); return; }
      const delTx = e.target.closest('[data-del-tx]');
      if (delTx && confirm('¿Eliminar este movimiento?')) { const r = await api(`/api/transactions/${delTx.dataset.delTx}`, { method: 'DELETE' }); state.dash = r.dashboard; renderAll(); toast('Movimiento eliminado'); return; }
      const payD = e.target.closest('[data-pay-debt]');
      if (payD) {
        const d = (state.dash.debts_summary?.items || []).find((x) => x.id === payD.dataset.payDebt);
        if (!d) return;
        $('pay-debt-id').value = d.id; $('pay-debt-summary').textContent = `${d.debtor_name} → ${d.creditor_name} · Pendiente: ${fmtMoney(d.pending_cop)}`;
        $('pay-amount').value = Math.round(d.pending_cop); $('pay-date').value = `${state.dash.config.active_month}-${String(state.dash.config.current_day_of_month || 18).padStart(2, '0')}`; $('pay-note').value = '';
        openModal('modal-debt-pay'); return;
      }
      const delD = e.target.closest('[data-del-debt]');
      if (delD && confirm('¿Eliminar esta deuda?')) { const r = await api(`/api/debts/${delD.dataset.delDebt}`, { method: 'DELETE' }); state.dash = r.dashboard; renderAll(); toast('Deuda eliminada'); return; }
      const cG = e.target.closest('[data-contrib-goal]');
      if (cG) {
        populateSelects();
        const g = (state.dash.goals || []).find((x) => x.id === cG.dataset.contribGoal);
        if (!g) return;
        $('contrib-goal-id').value = g.id; $('contrib-goal-title').textContent = `Aportar a ${g.name}`;
        $('contrib-amount').value = Math.round(g.monthly_contribution_cop || 100000); $('contrib-payer').value = activeProfile(); $('contrib-notes').value = '';
        openModal('modal-goal-contrib'); return;
      }
      const delG = e.target.closest('[data-del-goal]');
      if (delG && confirm('¿Eliminar esta meta de ahorro?')) { const r = await api(`/api/goals/${delG.dataset.delGoal}`, { method: 'DELETE' }); state.dash = r.dashboard; renderAll(); toast('Meta eliminada'); return; }
      const calCell = e.target.closest('[data-cal-day]');
      if (calCell) renderCalDay(calCell.dataset.calDay);
    });

    $$('#report-scope-switch .seg-opt').forEach((b) => b.addEventListener('click', () => { state.reportScope = b.dataset.rscope; loadReports(); }));
    $$('#report-period-switch .seg-opt').forEach((b) => b.addEventListener('click', () => { state.reportPeriod = b.dataset.rperiod; loadReports(); }));
    const shiftMonth = (delta) => {
      const [y, m] = (state.calMonth || '2027-01').split('-').map(Number);
      const dt = new Date(y, m - 1 + delta, 1);
      state.calMonth = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      state.calSelectedDay = null;
      loadCalendar();
    };
    $('btn-cal-prev').addEventListener('click', () => shiftMonth(-1));
    $('btn-cal-next').addEventListener('click', () => shiftMonth(1));

    $('form-cfg-main').addEventListener('submit', async (e) => {
      e.preventDefault();
      const { byId } = getMembers();
      const res = await api('/api/config', {
        method: 'PUT',
        body: {
          active_month: $('cfg-active-month').value,
          couple_split_mode: $('cfg-split-mode').value,
          custom_ratio_a: Number($('cfg-custom-ratio').value || 50) / 100,
          theme: $('cfg-theme').value,
          members: [
            { id: 'A', name: $('cfg-name-a').value.trim(), monthly_income: Number($('cfg-inc-a').value || 0), color: byId.A?.color || '#3AB0A2' },
            { id: 'B', name: $('cfg-name-b').value.trim(), monthly_income: Number($('cfg-inc-b').value || 0), color: byId.B?.color || '#F29CB0' },
          ],
        },
      });
      state.dash = res.dashboard || res; state.calMonth = state.dash.config.active_month; renderAll(); toast('Configuración guardada');
    });
    $('form-cfg-pins').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api('/api/config', { method: 'PUT', body: { privacy_pins: { A: $('cfg-pin-a').value.trim(), B: $('cfg-pin-b').value.trim() } } });
      state.dash = res.dashboard || res; state.unlockedPins = { A: false, B: false }; toast('PINs de privacidad actualizados');
    });
    $('form-pin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const p = state.pendingPinAction;
      if (!p) return;
      if ($('pin-input').value.trim() !== p.pin) { $('pin-error').style.display = 'block'; return; }
      state.unlockedPins[p.targetProfile] = true;
      closeModal('modal-pin');
      await requestSpaceSwitch(p.newMode, p.targetProfile);
    });

    $('btn-sync-export').addEventListener('click', async () => {
      const pkg = await api('/api/couple/sync-export');
      downloadBlob(JSON.stringify(pkg, null, 2), 'application/json; charset=utf-8', `nuestra_cuenta_pareja_${state.dash.config.active_month}.json`);
      toast('Paquete compartido exportado (sin datos privados)');
    });
    $('sync-import-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const res = await api('/api/couple/sync-import', { method: 'POST', body: await f.text() });
      state.dash = res.dashboard; renderAll(); toast(`Sincronizado: +${res.added_count} movs, +${res.debts_added} deudas, +${res.goals_added} metas`);
      e.target.value = '';
    });
    if (!window.FinanzasLocalAPI) {
      $('btn-export-json').addEventListener('click', () => { window.location.href = '/api/export/json'; });
      $('btn-export-csv').addEventListener('click', () => { window.location.href = '/api/export/csv'; });
    }
    $('import-json-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const res = await api('/api/import/json', { method: 'POST', body: await f.text() });
      state.dash = res.dashboard; renderAll(); toast('Respaldo JSON importado');
      e.target.value = '';
    });
    $('btn-reset-demo').addEventListener('click', async () => {
      if (!confirm('¿Restaurar los datos de demostración de Nuestra Cuenta?')) return;
      const res = await api('/api/reset-demo', { method: 'POST' });
      state.dash = res.dashboard; renderAll(); toast('Datos de ejemplo restaurados');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    refreshDashboard().catch((err) => toast(err.message));
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
})();
