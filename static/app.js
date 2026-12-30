/* Nuestra Cuenta — Lógica Frontend iOS Pastel (Pareja & Mi espacio, Deudas, Metas, Reportes, Calendario, Privacidad) */
(() => {
  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const state = {
    dash: null,
    view: 'home',
    privateTab: 'resumen',
    debtsExpanded: false,
    reportScope: 'pareja',
    reportPeriod: '1m',
    reportChartMode: 'line',
    lastReport: null,
    calMonth: null,
    calSelectedDay: null,
    calData: null,
    hideAmounts: localStorage.getItem('nc_hide_amounts') === '1',
    unlockedPins: { A: false, B: false },
    pendingPinAction: null,
    lastHint: null,
    hintTimer: null,
  };

  const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtMoney(val, compact = false, forceVisible = false) {
    if (state.hideAmounts && !forceVisible) return '$ •••••';
    const n = Number(val || 0);
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    if (compact) {
      if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e7 ? 1 : 2)}M`;
      if (abs >= 1e3) return `${sign}$${Math.round(abs / 1e3)}k`;
    }
    return `${sign}$${Math.round(abs).toLocaleString('es-CO')}`;
  }

  function fmtMonthLabel(ym) {
    const [y, m] = String(ym || '2027-01').split('-').map(Number);
    const name = MONTHS_ES[(m || 1) - 1] || 'enero';
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y || 2027}`;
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

  function initials(name) {
    return (String(name || 'U').trim().charAt(0) || 'U').toUpperCase();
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

  function renderPrivacyButton() {
    const btn = $('btn-toggle-privacy');
    const svg = $('ico-eye');
    if (!btn || !svg) return;
    btn.classList.toggle('is-active', state.hideAmounts);
    svg.innerHTML = state.hideAmounts
      ? '<path d="M17.94 17.94A10.94 10.94 0 0 1 12 18.5c-6.2 0-10-6.5-10-6.5a19.7 19.7 0 0 1 4.18-4.82"/><path d="M9.9 5.7A10.7 10.7 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a19.9 19.9 0 0 1-2.55 3.4"/><path d="M2 2l20 20"/>'
      : '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
  }

  function renderNotifications() {
    const d = state.dash;
    if (!d) return;
    const notes = [];
    const pendingDebts = d.debts_summary?.pending_count || 0;
    const pendingTotal = d.debts_summary?.pending_total_cop || 0;
    if (pendingDebts > 0) {
      notes.push({
        ico: '⚖️', bg: 'var(--lavender-soft)',
        text: `Tienen <strong>${pendingDebts} deuda(s)</strong> pendiente(s) por <strong>${fmtMoney(pendingTotal)}</strong>.`,
      });
    }
    if (d.couple?.active && !d.couple.active.is_settled && d.couple.active.transfer_cop > 0) {
      notes.push({
        ico: '🤝', bg: 'var(--aqua-soft)',
        text: `Balance del mes: ${esc(d.couple.active.summary)} (<strong>${fmtMoney(d.couple.active.transfer_cop)}</strong>).`,
      });
    }
    const nearGoal = (d.goals || []).find((g) => g.progress_pct >= 60 && g.progress_pct < 100);
    if (nearGoal) {
      notes.push({
        ico: nearGoal.icon || '🎯', bg: 'var(--pink-soft)',
        text: `La meta <strong>${esc(nearGoal.name)}</strong> ya va por el <strong>${nearGoal.progress_pct}%</strong>. ¡Buen ritmo!`,
      });
    }
    if (!notes.length) {
      notes.push({ ico: '✨', bg: 'var(--aqua-soft)', text: 'Todo está al día en Nuestra Cuenta. ¡Buen manejo financiero!' });
    }
    $('notif-dot').classList.toggle('show', pendingDebts > 0 || (d.couple?.active && !d.couple.active.is_settled));
    $('notif-list').innerHTML = notes.map((n) => `
      <div class="notif-item">
        <div class="notif-ico" style="background:${n.bg}">${n.ico}</div>
        <div>${n.text}</div>
      </div>`).join('');
  }

  function updateHeaderAndSwitches() {
    const cfg = state.dash.config;
    const { nameA, nameB } = getMembers();
    const mode = activeMode();
    const prof = activeProfile();
    const activeName = prof === 'B' ? nameB : nameA;
    applyTheme(cfg.theme);
    renderPrivacyButton();
    renderNotifications();

    $$('#mode-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    $('profile-switch').style.display = mode === 'individual' ? 'inline-flex' : 'none';
    $('profile-opt-a').textContent = nameA;
    $('profile-opt-b').textContent = nameB;
    $$('#profile-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.profile === prof));

    const av = $('btn-header-avatar');
    av.textContent = initials(activeName);
    av.className = `avatar-btn ${prof === 'B' ? 'avatar-b' : 'avatar-a'}`;
    av.title = `${activeName} · Toca para abrir Mi espacio`;

    const subByView = {
      home: mode === 'pareja' ? `En pareja · ${fmtMonthLabel(cfg.active_month)}` : `Mi espacio (${activeName}) · Privado`,
      reports: 'Reportes claros y evolución mensual',
      calendar: 'Tus movimientos día a día',
      settings: 'Integrantes, privacidad y respaldo',
    };
    $('header-subtitle').textContent = subByView[state.view] || 'Finanzas claras juntos y a tu ritmo';
  }

  function renderTxItem(tx) {
    const { byId } = getMembers();
    const who = byId[tx.payer]?.name || tx.payer;
    const payerCls = tx.payer === 'B' ? 'badge-pink' : 'badge-aqua';
    const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '★ ';
    return `<div class="tx-item">
      <div class="tx-left">
        <div class="tx-ico">${catEmoji(tx.category)}</div>
        <div class="tx-info">
          <div class="tx-title">${esc(tx.title)}</div>
          <div class="tx-sub">
            <span>${esc(tx.date)}</span>
            <span>· ${esc(tx.category)}</span>
            <span class="badge ${payerCls}" style="padding:2px 7px;font-size:10.5px">${esc(who)}</span>
          </div>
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
    const activeName = prof === 'B' ? nameB : nameA;
    const space = isPair ? d.space_overview.couple_space : d.space_overview.private_space;

    // Header privado + Mini-tabs iOS (solo en Mi espacio)
    $('private-profile-hero').style.display = isPair ? 'none' : 'flex';
    $('private-subtabs').style.display = isPair ? 'none' : 'flex';
    if (!isPair) {
      const pAv = $('private-avatar');
      pAv.textContent = initials(activeName);
      pAv.className = `profile-avatar-lg ${prof === 'B' ? 'avatar-b' : 'avatar-a'}`;
      $('private-name').textContent = activeName;
      $('private-sub').textContent = `Tu espacio financiero privado · ${fmtMonthLabel(space.month)}`;
      $$('#private-subtabs .sub-tab').forEach((b) => b.classList.toggle('active', b.dataset.ptab === state.privateTab));
    }

    // Tarjeta Hero de Saldo Disponible
    const heroLbl = isPair ? 'Saldo disponible en pareja' : `Saldo personal de ${activeName}`;
    const stat3Lbl = isPair ? 'Ahorro del mes' : 'Ahorros personales';
    const stat3Val = isPair ? space.savings_cop : space.total_personal_saved_cop;
    $('home-hero-balance').innerHTML = `
      <div class="hero-balance-card ${isPair ? '' : 'is-private'}">
        <div class="hero-top">
          <span class="hero-label">${esc(heroLbl)}</span>
          <span class="badge ${isPair ? 'badge-aqua' : 'badge-pink'}">${fmtMonthLabel(space.month)}</span>
        </div>
        <div class="hero-amount num">${fmtMoney(space.available_cop)}</div>
        <div class="hero-stats">
          <div class="hero-stat">
            <div class="hero-stat-lbl">↑ Ingresos</div>
            <div class="hero-stat-val val-aqua num">${fmtMoney(space.income_cop, true)}</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-lbl">↓ Gastos</div>
            <div class="hero-stat-val val-pink num">${fmtMoney(space.expenses_cop, true)}</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-lbl">★ ${stat3Lbl}</div>
            <div class="hero-stat-val val-lavender num">${fmtMoney(stat3Val, true)}</div>
          </div>
        </div>
      </div>`;

    // Visibilidad contextual según mini-tab de Mi espacio
    const pTab = isPair ? 'all' : state.privateTab;
    const showCat = isPair || pTab === 'resumen' || pTab === 'gastos';
    const showMembers = isPair || pTab === 'resumen' || pTab === 'ingresos';
    const showGoals = isPair || pTab === 'resumen' || pTab === 'metas';
    const showTx = isPair || pTab === 'resumen' || pTab === 'gastos' || pTab === 'ingresos';

    $('home-cat-card').style.display = showCat ? 'block' : 'none';
    $('home-members-card').style.display = showMembers ? 'block' : 'none';
    $('home-debts-card').style.display = isPair ? 'block' : 'none';
    $('home-goals-card').style.display = showGoals ? 'block' : 'none';
    $('home-tx-card').style.display = showTx ? 'block' : 'none';

    if (showCat) {
      $('home-cat-title').textContent = isPair ? 'En qué gastamos' : 'Distribución de tus gastos';
      $('home-cat-sub').textContent = isPair ? `Gastos compartidos del hogar · ${fmtMonthLabel(space.month)}` : `Tus gastos personales · ${fmtMonthLabel(space.month)}`;
      window.FinCharts.renderCategoryDonut($('home-cat-chart'), space.categories, fmtMoney);
    }

    if (isPair) {
      $('home-right-title').textContent = 'Finanzas de cada integrante';
      $('home-right-sub').textContent = `${d.couple.active.label} · ${d.couple.active.peso_a_pct}% / ${d.couple.active.peso_b_pct}%`;
      $('btn-quick-settle').style.display = d.couple.active.is_settled ? 'none' : 'inline-flex';
      const cards = (space.members_summary || []).map((m) => {
        const isB = m.id === 'B';
        return `<div class="member-card ${isB ? 'member-b' : 'member-a'}">
          <div class="member-card-head">
            <div class="member-ident">
              <div class="member-av ${isB ? 'avatar-b' : 'avatar-a'}">${initials(m.name)}</div>
              <div>
                <div class="member-name">${esc(m.name)}</div>
                <span class="badge ${isB ? 'badge-pink' : 'badge-aqua'}">Aporte ${m.share_pct}%</span>
              </div>
            </div>
            <button class="btn btn-sm" data-open-member-space="${esc(m.id)}" type="button">Mi espacio</button>
          </div>
          <div class="card-sub">Pagado en gastos compartidos</div>
          <div class="member-big-val num">${fmtMoney(m.paid_shared_cop)}</div>
          <div class="member-mini-meta">
            <span>Cuota esperada: <strong>${fmtMoney(m.expected_shared_cop)}</strong></span>
            <span>Ahorro conjunto: <strong>${fmtMoney(m.saved_shared_cop)}</strong></span>
          </div>
        </div>`;
      }).join('');
      const settleBox = d.couple.active.is_settled
        ? '<div class="settle-banner"><span>✨ Cuentas compartidas saldadas este mes</span></div>'
        : `<div class="settle-banner"><span>⚖️ ${esc(d.couple.active.summary)}</span><strong class="mono">${fmtMoney(d.couple.active.transfer_cop)}</strong></div>`;
      $('home-members-body').innerHTML = `<div class="members-grid">${cards}</div>${settleBox}`;
    } else if (showMembers) {
      $('home-right-title').textContent = 'Resumen financiero personal';
      $('home-right-sub').textContent = 'Balance privado sin mezclar con el otro integrante';
      $('btn-quick-settle').style.display = 'none';
      $('home-members-body').innerHTML = `<div class="stack-list">
        <div class="member-row"><div class="row-top"><span class="row-title">💚 Ingresos personales</span><strong class="mono val-aqua">${fmtMoney(space.income_cop)}</strong></div></div>
        <div class="member-row"><div class="row-top"><span class="row-title">🤝 Aporte a gastos en pareja</span><strong class="mono">${fmtMoney(space.shared_contribution_cop)}</strong></div></div>
        <div class="member-row"><div class="row-top"><span class="row-title">🛍️ Gastos personales</span><strong class="mono val-pink">${fmtMoney(space.expenses_cop)}</strong></div></div>
        <div class="member-row"><div class="row-top"><span class="row-title">💜 Ahorro personal acumulado</span><strong class="mono val-lavender">${fmtMoney(space.total_personal_saved_cop)}</strong></div></div>
      </div>`;
    }

    if (isPair) renderDebts();
    if (showGoals) {
      $('home-goals-title').textContent = isPair ? 'Metas de ahorro compartidas' : 'Metas individuales';
      $('home-goals-sub').textContent = isPair ? 'Sueños en pareja y avance acumulado' : `Metas personales de ${activeName}`;
      renderGoals(space.goals || []);
    }
    if (showTx) {
      $('home-tx-title').textContent = isPair ? 'Movimientos compartidos' : `Historial de ${activeName}`;
      $('home-tx-sub').textContent = isPair ? 'Quién realizó cada pago del hogar' : 'Movimientos privados de tu espacio';
      if (!isPair && pTab === 'gastos') $('tx-filter-type').value = 'expense';
      else if (!isPair && pTab === 'ingresos') $('tx-filter-type').value = 'income';
      else if (!isPair && pTab === 'resumen' && $('tx-filter-type').dataset.autoTab === '1') $('tx-filter-type').value = 'all';
      renderHomeTransactions();
    }
  }

  function renderDebts() {
    const ds = state.dash.debts_summary || { items: [], pending_total_cop: 0, net_between_members: {} };
    $('home-debts-total').textContent = fmtMoney(ds.pending_total_cop || 0);
    $('home-debts-sub').textContent = ds.net_between_members?.summary || 'Sin deudas pendientes entre ambos';
    $('home-debts-detail').style.display = state.debtsExpanded ? 'block' : 'none';
    $('btn-toggle-debts-detail').textContent = state.debtsExpanded ? 'Ocultar detalle' : 'Ver detalle';

    if (!ds.items || !ds.items.length) {
      $('home-debts-list').innerHTML = '<div class="empty-state">✨ No hay deudas pendientes entre ambos.</div>';
      return;
    }
    $('home-debts-list').innerHTML = `<div class="stack-list">${ds.items.map((d) => {
      const stCls = d.status === 'pagada' ? 'badge-aqua' : d.status === 'parcial' ? 'badge-lavender' : 'badge-pink';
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
        <div class="progress-track" style="margin-top:8px"><div class="progress-fill pink" style="width:${Math.min(100, d.progress_pct || 0)}%"></div></div>
        <div class="row-actions">
          ${d.pending_cop > 0 ? `<button class="btn btn-soft btn-sm" data-pay-debt="${esc(d.id)}" type="button">Registrar abono</button>` : ''}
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
    $('home-goals-list').innerHTML = `<div class="goals-grid">${goals.map((g, idx) => {
      const alt = idx % 3 === 1 ? 'alt-1' : idx % 3 === 2 ? 'alt-2' : '';
      return `<div class="goal-card">
        <div class="goal-banner ${alt}">
          <div class="goal-ico-pill">${esc(g.icon || '🎯')}</div>
          <span class="badge badge-aqua mono">${g.progress_pct}%</span>
        </div>
        <div class="goal-body">
          <div class="goal-name">${esc(g.name)}</div>
          <div class="goal-amounts">
            <span>Ahorrado: <strong>${fmtMoney(g.current_amount_cop)}</strong></span>
            <span>Meta: <strong>${fmtMoney(g.target_cop)}</strong></span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, g.progress_pct || 0)}%"></div></div>
          <div class="card-sub">Faltan ${fmtMoney(g.remaining_cop)} · Objetivo ${esc(g.target_date || '')}</div>
          <div class="row-actions">
            <button class="btn btn-soft btn-sm" data-contrib-goal="${esc(g.id)}" type="button">+ Aportar</button>
            <button class="btn btn-danger btn-sm" data-del-goal="${esc(g.id)}" type="button">Eliminar</button>
          </div>
        </div>
      </div>`;
    }).join('')}</div>`;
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

  function renderReportChart() {
    const rep = state.lastReport;
    if (!rep) return;
    $$('#report-chart-mode .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.cmode === state.reportChartMode));
    if (state.reportChartMode === 'bar') {
      window.FinCharts.renderMonthlyComparisonBars($('report-bar-chart'), rep.monthly_series, fmtMoney);
    } else {
      window.FinCharts.renderMonthlyLineChart($('report-bar-chart'), rep.monthly_series, fmtMoney);
    }
  }

  function buildSmartTip(rep, isPair) {
    const inc = Number(rep.income_cop || 0);
    const exp = Number(rep.expenses_cop || 0);
    const sav = Number(rep.period_saving_cop || 0);
    const savPct = inc > 0 ? Math.round((sav / inc) * 100) : 0;
    const topCat = (rep.categories || [])[0];
    if (topCat && topCat.pct >= 30) {
      return `Tu categoría principal en este periodo es <strong>${esc(topCat.category)}</strong> (${topCat.pct}% del gasto total). Reducir solo un 10% allí liberaría <strong>${fmtMoney(topCat.amount_cop * 0.1)}</strong> directo hacia tus metas.`;
    }
    if (savPct >= 20) {
      return `¡Excelente hábito! ${isPair ? 'En pareja lograron' : 'Lograste'} una capacidad de ahorro del <strong>${savPct}%</strong> sobre los ingresos (${fmtMoney(sav)}). Mantener este ritmo acelera sus metas compartidas.`;
    }
    if (exp > inc && inc > 0) {
      return `En este periodo los gastos superan los ingresos por <strong>${fmtMoney(exp - inc)}</strong>. Revisar los gastos pequeños del calendario te ayuda a equilibrar el mes sin estrés.`;
    }
    return `Apartar un porcentaje fijo apenas llega el ingreso (aunque sea un 10% a 15%) hace que tus metas avancen en piloto automático sin afectar tu día a día.`;
  }

  async function loadReports() {
    const prof = activeProfile();
    const rep = await api(`/api/reports?period=${state.reportPeriod}&scope=${state.reportScope}&profile=${prof}`);
    state.lastReport = rep;
    const isPair = rep.view_scope === 'pareja';
    const { nameA, nameB } = getMembers();
    const profName = prof === 'B' ? nameB : nameA;

    $$('#report-scope-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.rscope === state.reportScope));
    $$('#report-period-switch .seg-opt').forEach((b) => b.classList.toggle('active', b.dataset.rperiod === state.reportPeriod));
    const periodLbl = state.reportPeriod === '1m' ? 'Este mes' : state.reportPeriod === '3m' ? 'Últimos 3 meses' : 'Año completo';
    $('report-cat-sub').textContent = `${isPair ? 'En pareja' : `Mi espacio (${profName})`} · ${periodLbl}`;

    const inc = Number(rep.income_cop || 0);
    const exp = Number(rep.expenses_cop || 0);
    const netSave = Number(rep.period_saving_cop || 0);
    const expRatio = inc > 0 ? Math.round((exp / inc) * 100) : 0;
    const saveRate = inc > 0 ? Math.round((netSave / inc) * 100) : 0;

    $('report-kpi-grid').innerHTML = [
      { lbl: isPair ? 'Ingresos' : 'Mis ingresos', val: fmtMoney(inc, true), cls: 'val-aqua', trend: '↑ 100%', tCls: 'trend-up' },
      { lbl: isPair ? 'Gastos' : 'Mis gastos', val: fmtMoney(exp, true), cls: 'val-pink', trend: `↓ ${expRatio}%`, tCls: 'trend-down' },
      { lbl: 'Ahorro neto', val: fmtMoney(netSave, true), cls: netSave >= 0 ? 'val-lavender' : 'val-pink', trend: `${saveRate >= 0 ? '↑' : '↓'} ${Math.abs(saveRate)}%`, tCls: saveRate >= 0 ? 'trend-up' : 'trend-down' },
    ].map((k) => `
      <div class="kpi-mini-card">
        <div class="kpi-mini-top">
          <span class="kpi-mini-lbl">${k.lbl}</span>
          <span class="trend-pill ${k.tCls}">${k.trend}</span>
        </div>
        <div class="kpi-mini-val num ${k.cls}">${k.val}</div>
        <div class="card-sub">${periodLbl}</div>
      </div>`).join('');

    window.FinCharts.renderCategoryDonut($('report-cat-chart'), rep.categories, fmtMoney);
    renderReportChart();

    if (isPair) {
      $('report-contrib-title').textContent = 'Comparación de aportes';
      $('report-contrib-sub').textContent = 'Participación en gastos y ahorros compartidos';
      $('report-contrib-body').innerHTML = (rep.member_contributions || []).length
        ? `<div class="stack-list">${rep.member_contributions.map((m, idx) => `
            <div class="member-row">
              <div class="row-top">
                <span class="row-title"><span class="dot" style="background:${idx === 1 ? 'var(--pink)' : 'var(--aqua)'}"></span> ${esc(m.name)}</span>
                <strong class="mono">${fmtMoney(m.amount_cop)} <span class="badge ${idx === 1 ? 'badge-pink' : 'badge-aqua'}">${m.pct}%</span></strong>
              </div>
              <div class="progress-track" style="margin-top:8px"><div class="progress-fill ${idx === 1 ? 'pink' : ''}" style="width:${m.pct}%"></div></div>
            </div>`).join('')}</div>`
        : '<div class="empty-state">Sin aportes registrados en el periodo.</div>';
    } else {
      const clampedRate = Math.max(0, Math.min(100, saveRate));
      $('report-contrib-title').textContent = 'Capacidad de ahorro';
      $('report-contrib-sub').textContent = `Balance personal de ${profName} · ${periodLbl}`;
      $('report-contrib-body').innerHTML = `
        <div class="stack-list">
          <div class="member-row">
            <div class="row-top">
              <span class="row-title">Tasa de ahorro personal</span>
              <span class="badge ${saveRate >= 15 ? 'badge-aqua' : 'badge-pink'} mono">${saveRate}%</span>
            </div>
            <div class="progress-track" style="margin-top:10px"><div class="progress-fill" style="width:${clampedRate}%"></div></div>
            <div class="row-meta" style="margin-top:10px">
              <span>Ahorro en metas: <strong>${fmtMoney(rep.savings_cop)}</strong></span>
              <span>Disponible neto: <strong>${fmtMoney(netSave)}</strong></span>
            </div>
          </div>
        </div>`;
    }

    $('report-goals-title').textContent = isPair ? 'Avance de metas compartidas' : 'Avance de metas personales';
    $('report-goals-body').innerHTML = (rep.goals || []).length
      ? `<div class="stack-list">${rep.goals.map((g) => `
          <div class="member-row">
            <div class="row-top">
              <span class="row-title">${esc(g.icon || '🎯')} ${esc(g.name)}</span>
              <span class="badge badge-aqua mono">${g.progress_pct}%</span>
            </div>
            <div class="row-meta"><span>${fmtMoney(g.current_amount_cop)} / ${fmtMoney(g.target_cop)}</span></div>
            <div class="progress-track" style="margin-top:8px"><div class="progress-fill" style="width:${Math.min(100, g.progress_pct || 0)}%"></div></div>
          </div>`).join('')}</div>`
      : '<div class="empty-state">Sin metas registradas en este espacio.</div>';

    $('report-tip-text').innerHTML = buildSmartTip(rep, isPair);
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
    ['debt-debtor', 'debt-creditor', 'contrib-payer'].forEach((id) => { if ($(id)) $(id).innerHTML = memberOpts; });
    const payerPills = $('tx-payer-pills');
    if (payerPills) {
      payerPills.innerHTML = `
        <button class="pill-choice" data-payer-choice="A" type="button">${esc(nameA)}</button>
        <button class="pill-choice" data-payer-choice="B" type="button">${esc(nameB)}</button>`;
    }
  }

  function syncTxModalPills() {
    const t = $('tx-type').value;
    const s = $('tx-space').value;
    const p = $('tx-payer').value;
    $$('#tx-type-pills .pill-choice').forEach((b) => b.classList.toggle('active', b.dataset.choice === t));
    $$('#tx-space-pills .pill-choice').forEach((b) => b.classList.toggle('active', b.dataset.spaceChoice === s));
    $$('#tx-payer-pills .pill-choice').forEach((b) => b.classList.toggle('active', b.dataset.payerChoice === p));
  }

  function openTxModal(tx = null, presetDate = null) {
    populateSelects();
    const cfg = state.dash.config;
    const defDate = presetDate || `${cfg.active_month}-${String(cfg.current_day_of_month || 18).padStart(2, '0')}`;
    $('tx-id').value = tx?.id || '';
    $('modal-tx-title').textContent = tx ? 'Editar movimiento' : 'Registrar movimiento';
    $('tx-type').value = tx?.type || 'expense';
    $('tx-date').value = tx?.date || defDate;
    $('tx-title').value = tx?.title || '';
    $('tx-amount').value = tx ? Math.round(tx.amount_cop) : '';
    $('tx-category').value = tx?.category || 'Mercado';
    $('tx-space').value = tx ? (tx.scope === 'ours' ? 'ours' : 'private') : (activeMode() === 'pareja' ? 'ours' : 'private');
    $('tx-payer').value = tx?.payer || activeProfile();
    $('tx-notes').value = tx?.notes || '';
    $('tx-scope-hint').classList.remove('show');
    syncTxModalPills();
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

  function switchView(viewName) {
    state.view = viewName;
    $$('#main-nav .nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      if (newMode === 'individual') state.privateTab = 'resumen';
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
    $$('#main-nav .nav-btn').forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
    $('brand-home-trigger').addEventListener('click', () => switchView('home'));

    $('btn-toggle-privacy').addEventListener('click', () => {
      state.hideAmounts = !state.hideAmounts;
      localStorage.setItem('nc_hide_amounts', state.hideAmounts ? '1' : '0');
      renderAll();
      toast(state.hideAmounts ? 'Montos ocultos por privacidad' : 'Montos visibles');
    });

    $('btn-toggle-notif').addEventListener('click', (e) => {
      e.stopPropagation();
      $('notif-popover').classList.toggle('open');
    });
    $('btn-close-notif').addEventListener('click', () => $('notif-popover').classList.remove('open'));
    document.addEventListener('click', (e) => {
      const pop = $('notif-popover');
      if (pop && pop.classList.contains('open') && !pop.contains(e.target) && e.target !== $('btn-toggle-notif')) {
        pop.classList.remove('open');
      }
    });

    $('btn-header-avatar').addEventListener('click', () => {
      if (state.view !== 'home') switchView('home');
      if (activeMode() === 'pareja') {
        requestSpaceSwitch('individual', activeProfile());
      } else {
        requestSpaceSwitch('individual', activeProfile() === 'A' ? 'B' : 'A');
      }
    });

    $$('#mode-switch .seg-opt').forEach((b) => b.addEventListener('click', () => requestSpaceSwitch(b.dataset.mode, activeProfile())));
    $$('#profile-switch .seg-opt').forEach((b) => b.addEventListener('click', () => requestSpaceSwitch('individual', b.dataset.profile)));
    $$('#private-subtabs .sub-tab').forEach((b) => b.addEventListener('click', () => {
      state.privateTab = b.dataset.ptab;
      $('tx-filter-type').dataset.autoTab = '1';
      renderHome();
    }));
    $('btn-toggle-debts-detail').addEventListener('click', () => {
      state.debtsExpanded = !state.debtsExpanded;
      renderDebts();
    });

    $$('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));
    $$('.modal-bg').forEach((bg) => bg.addEventListener('click', (e) => { if (e.target === bg) bg.classList.remove('open'); }));

    $('btn-open-tx').addEventListener('click', () => openTxModal());
    $('btn-cal-add-tx').addEventListener('click', () => openTxModal(null, state.calSelectedDay));

    $('tx-type-pills').addEventListener('click', (e) => {
      const b = e.target.closest('[data-choice]');
      if (!b) return;
      $('tx-type').value = b.dataset.choice;
      syncTxModalPills(); triggerScopeHint();
    });
    $('tx-space-pills').addEventListener('click', (e) => {
      const b = e.target.closest('[data-space-choice]');
      if (!b) return;
      $('tx-space').value = b.dataset.spaceChoice;
      syncTxModalPills();
    });
    $('tx-payer-pills').addEventListener('click', (e) => {
      const b = e.target.closest('[data-payer-choice]');
      if (!b) return;
      $('tx-payer').value = b.dataset.payerChoice;
      syncTxModalPills();
    });

    $('tx-title').addEventListener('input', triggerScopeHint);
    $('tx-category').addEventListener('change', triggerScopeHint);
    $('btn-apply-hint').addEventListener('click', () => {
      if (state.lastHint) {
        $('tx-space').value = state.lastHint.is_shared ? 'ours' : 'private';
        syncTxModalPills();
      }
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
      state.dash = res.dashboard || res;
      closeModal('modal-tx');
      renderAll();
      toast(id ? 'Movimiento actualizado' : 'Movimiento guardado');
    });

    $('tx-search').addEventListener('input', renderHomeTransactions);
    $('tx-filter-type').addEventListener('change', () => { $('tx-filter-type').dataset.autoTab = '0'; renderHomeTransactions(); });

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
        state.dash = res.dashboard || res; state.debtsExpanded = true; closeModal('modal-debt'); renderAll(); toast('Deuda registrada');
      } catch (err) { toast(err.message); }
    });
    $('form-debt-pay').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api(`/api/debts/${$('pay-debt-id').value}/pay`, { method: 'POST', body: { amount_cop: Number($('pay-amount').value), date: $('pay-date').value, note: $('pay-note').value.trim() } });
      state.dash = res.dashboard || res; closeModal('modal-debt-pay'); renderAll(); toast('Abono registrado');
    });

    $('btn-open-goal').addEventListener('click', () => {
      $('goal-name').value = ''; $('goal-target').value = ''; $('goal-current').value = '0';
      $('goal-scope').value = activeMode() === 'pareja' ? 'ours' : 'private';
      openModal('modal-goal');
    });
    $('form-goal').addEventListener('submit', async (e) => {
      e.preventDefault();
      const scope = $('goal-scope').value === 'ours' ? 'ours' : (activeProfile() === 'B' ? 'yours' : 'mine');
      const res = await api('/api/goals', { method: 'POST', body: { name: $('goal-name').value.trim(), scope, icon: $('goal-icon').value.trim() || '🎯', target_amount: Number($('goal-target').value), currency: 'COP', current_amount_cop: Number($('goal-current').value || 0), monthly_contribution_cop: Number($('goal-monthly').value || 0), target_date: $('goal-date').value, annual_yield_ea: 9.3, institution: 'Bolsillo Nuestra Cuenta', color: '#4ECDC4' } });
      state.dash = res.dashboard || res; closeModal('modal-goal'); renderAll(); toast('Meta creada');
    });
    $('form-goal-contrib').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api(`/api/goals/${$('contrib-goal-id').value}/contribute`, { method: 'POST', body: { amount: Number($('contrib-amount').value), currency: 'COP', payer: $('contrib-payer').value, notes: $('contrib-notes').value.trim() } });
      state.dash = res.dashboard || res; closeModal('modal-goal-contrib'); renderAll(); toast('Aporte registrado');
    });

    $('btn-quick-settle').addEventListener('click', async () => {
      const act = state.dash?.couple?.active;
      if (!act || act.is_settled || !act.transfer_cop) return;
      if (!confirm(`¿Registrar liquidación de ${fmtMoney(act.transfer_cop, false, true)} (${act.summary})?`)) return;
      const res = await api('/api/couple/settle', { method: 'POST', body: { month: state.dash.config.active_month, from_member: act.debtor, to_member: act.creditor, amount_cop: act.transfer_cop, split_mode: act.mode, notes: 'Saldado desde Inicio' } });
      state.dash = res.dashboard || res; renderAll(); toast('Mes saldado en pareja');
    });

    document.body.addEventListener('click', async (e) => {
      const openSpace = e.target.closest('[data-open-member-space]');
      if (openSpace) { requestSpaceSwitch('individual', openSpace.dataset.openMemberSpace); return; }
      const edTx = e.target.closest('[data-edit-tx]');
      if (edTx) { const tx = (state.dash.transactions || []).find((t) => t.id === edTx.dataset.editTx); if (tx) openTxModal(tx); return; }
      const delTx = e.target.closest('[data-del-tx]');
      if (delTx && confirm('¿Eliminar este movimiento?')) { const r = await api(`/api/transactions/${delTx.dataset.delTx}`, { method: 'DELETE' }); state.dash = r.dashboard || r; renderAll(); toast('Movimiento eliminado'); return; }
      const payD = e.target.closest('[data-pay-debt]');
      if (payD) {
        const d = (state.dash.debts_summary?.items || []).find((x) => x.id === payD.dataset.payDebt);
        if (!d) return;
        $('pay-debt-id').value = d.id; $('pay-debt-summary').textContent = `${d.debtor_name} → ${d.creditor_name} · Pendiente: ${fmtMoney(d.pending_cop, false, true)}`;
        $('pay-amount').value = Math.round(d.pending_cop); $('pay-date').value = `${state.dash.config.active_month}-${String(state.dash.config.current_day_of_month || 18).padStart(2, '0')}`; $('pay-note').value = '';
        openModal('modal-debt-pay'); return;
      }
      const delD = e.target.closest('[data-del-debt]');
      if (delD && confirm('¿Eliminar esta deuda?')) { const r = await api(`/api/debts/${delD.dataset.delDebt}`, { method: 'DELETE' }); state.dash = r.dashboard || r; renderAll(); toast('Deuda eliminada'); return; }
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
      if (delG && confirm('¿Eliminar esta meta de ahorro?')) { const r = await api(`/api/goals/${delG.dataset.delGoal}`, { method: 'DELETE' }); state.dash = r.dashboard || r; renderAll(); toast('Meta eliminada'); return; }
      const calCell = e.target.closest('[data-cal-day]');
      if (calCell) renderCalDay(calCell.dataset.calDay);
    });

    $$('#report-scope-switch .seg-opt').forEach((b) => b.addEventListener('click', () => { state.reportScope = b.dataset.rscope; loadReports(); }));
    $$('#report-period-switch .seg-opt').forEach((b) => b.addEventListener('click', () => { state.reportPeriod = b.dataset.rperiod; loadReports(); }));
    $$('#report-chart-mode .seg-opt').forEach((b) => b.addEventListener('click', () => { state.reportChartMode = b.dataset.cmode; renderReportChart(); }));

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
            { id: 'A', name: $('cfg-name-a').value.trim(), monthly_income: Number($('cfg-inc-a').value || 0), color: byId.A?.color || '#4ECDC4' },
            { id: 'B', name: $('cfg-name-b').value.trim(), monthly_income: Number($('cfg-inc-b').value || 0), color: byId.B?.color || '#F5A3B7' },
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
      state.dash = res.dashboard || res; renderAll(); toast(`Sincronizado: +${res.added_count} movs, +${res.debts_added} deudas, +${res.goals_added} metas`);
      e.target.value = '';
    });
    if (!window.FinanzasLocalAPI) {
      $('btn-export-json').addEventListener('click', () => { window.location.href = '/api/export/json'; });
      $('btn-export-csv').addEventListener('click', () => { window.location.href = '/api/export/csv'; });
    }
    $('import-json-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const res = await api('/api/import/json', { method: 'POST', body: await f.text() });
      state.dash = res.dashboard || res; renderAll(); toast('Respaldo JSON importado');
      e.target.value = '';
    });
    $('btn-reset-demo').addEventListener('click', async () => {
      if (!confirm('¿Restaurar los datos de demostración de Nuestra Cuenta?')) return;
      const res = await api('/api/reset-demo', { method: 'POST' });
      state.dash = res.dashboard || res; renderAll(); toast('Datos de ejemplo restaurados');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    refreshDashboard().catch((err) => toast(err.message));
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
})();
