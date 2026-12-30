/* Motor financiero puro en JavaScript para Finanzas 2027 (Individual y En Pareja, Colombia).
 * Paridad 1:1 con finance_engine.py (FastAPI backend).
 */
(function (global) {
  'use strict';

  const RULE_PRESETS = {
    estandar: { needs: 50, wants: 30, savings: 20 },
    acelerado: { needs: 50, wants: 20, savings: 30 },
    austeridad: { needs: 60, wants: 15, savings: 25 },
  };

  const COLOMBIA_YIELD_PRESETS = [
    { name: 'Pibank Cuenta', ea: 11.0, fogafin: true, note: 'Alto rendimiento líquido SFC' },
    { name: 'Caja Social Alcancía', ea: 9.75, fogafin: true, note: 'Bolsillo remunerado SFC' },
    { name: 'Cajitas Nu', ea: 9.3, fogafin: true, note: 'Bolsillos diarios vigilados SFC' },
    { name: 'Lulo Bank / Popular', ea: 9.0, fogafin: true, note: 'Cuenta remunerada Colombia' },
  ];

  const UVT_2026_COP = 49799.0;
  const GMF_EXEMPT_UVT = 350;
  const GMF_EXEMPT_MONTHLY_COP = roundTo(UVT_2026_COP * GMF_EXEMPT_UVT, 2);
  const WITHHOLDING_TAX_YIELD = 0.07;

  const CATEGORY_CATALOG = {
    Salario: { emoji: '💰', bucket: 'needs' },
    Vivienda: { emoji: '🏠', bucket: 'needs' },
    Servicios: { emoji: '💡', bucket: 'needs' },
    Mercado: { emoji: '🥑', bucket: 'needs' },
    Transporte: { emoji: '🚗', bucket: 'needs' },
    Salud: { emoji: '🩺', bucket: 'needs' },
    'Cafetería': { emoji: '☕', bucket: 'wants' },
    Domicilios: { emoji: '🛵', bucket: 'wants' },
    Snacks: { emoji: '🍦', bucket: 'wants' },
    Salidas: { emoji: '🍔', bucket: 'wants' },
    Suscripciones: { emoji: '💻', bucket: 'wants' },
    'Estilo de vida': { emoji: '💎', bucket: 'wants' },
    'Meta Brasil 2027': { emoji: '🇧🇷', bucket: 'savings' },
    'Fondo Emergencia': { emoji: '🛡️', bucket: 'savings' },
    'Reserva USD': { emoji: '💵', bucket: 'savings' },
    General: { emoji: '🏷️', bucket: 'wants' },
  };

  const SUGGESTED_TAGS = ['nu', 'bancolombia', 'efectivo', 'quincena', 'brasil2027', 'hogar', 'pareja', 'rappi'];

  function stripAccents(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function getCategoryEmoji(category) {
    const cat = String(category || 'General').trim();
    if (CATEGORY_CATALOG[cat]) return CATEGORY_CATALOG[cat].emoji;
    const low = stripAccents(cat);
    for (const [k, meta] of Object.entries(CATEGORY_CATALOG)) {
      if (stripAccents(k) === low) return meta.emoji;
    }
    if (low.includes('cafe')) return '☕';
    if (low.includes('domicil') || low.includes('rappi')) return '🛵';
    if (low.includes('merc') || low.includes('super')) return '🥑';
    if (low.includes('brasil') || low.includes('viaje')) return '🇧🇷';
    if (low.includes('emergen')) return '🛡️';
    if (low.includes('usd') || low.includes('dolar')) return '💵';
    if (low.includes('salid') || low.includes('restaur') || low.includes('comid')) return '🍔';
    if (low.includes('transp') || low.includes('uber')) return '🚗';
    return '🏷️';
  }

  function normalizeTags(tags, extraText = '') {
    const raw = [];
    if (typeof tags === 'string') {
      const hashMatches = tags.match(/#([A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+)/g);
      if (hashMatches) hashMatches.forEach((m) => raw.push(m.slice(1)));
      else tags.split(/[,\s]+/).filter(Boolean).forEach((p) => raw.push(p));
    } else if (Array.isArray(tags)) {
      tags.forEach((t) => raw.push(String(t)));
    }
    if (extraText) {
      const extraMatches = String(extraText).match(/#([A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+)/g);
      if (extraMatches) extraMatches.forEach((m) => raw.push(m.slice(1)));
    }
    const cleaned = [];
    for (const item of raw) {
      const val = stripAccents(item).replace(/^#+/, '').replace(/[^a-z0-9_-]/g, '').trim();
      if (val && !cleaned.includes(val)) cleaned.push(val);
    }
    return cleaned;
  }

  function roundTo(value, decimals = 2) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    const factor = Math.pow(10, decimals);
    const res = Math.round((num + (num >= 0 ? Number.EPSILON : -Number.EPSILON)) * factor) / factor;
    return Object.is(res, -0) ? 0 : res;
  }

  function fmtIntComma(value) {
    return Math.round(Number(value || 0)).toLocaleString('en-US');
  }

  function toCop(amount, currency, fxRates) {
    const cur = String(currency || 'COP').toUpperCase();
    const fx = fxRates || {};
    if (cur === 'USD') {
      return roundTo(Number(amount) * Number(fx.USD_COP ?? 3396.0), 2);
    }
    if (cur === 'BRL') {
      return roundTo(Number(amount) * Number(fx.BRL_COP ?? 596.5), 2);
    }
    return roundTo(Number(amount), 2);
  }

  function fromCop(amountCop, currency, fxRates) {
    const cur = String(currency || 'COP').toUpperCase();
    const fx = fxRates || {};
    if (cur === 'USD') {
      const rate = Number(fx.USD_COP ?? 3396.0) || 3396.0;
      return roundTo(Number(amountCop) / rate, 2);
    }
    if (cur === 'BRL') {
      const rate = Number(fx.BRL_COP ?? 596.5) || 596.5;
      return roundTo(Number(amountCop) / rate, 2);
    }
    return roundTo(Number(amountCop), 2);
  }

  function detectAntExpense(txType, amountCop, bucket, category, thresholdCop) {
    if (txType !== 'expense') return false;
    if (Number(amountCop) <= 0 || Number(amountCop) > Number(thresholdCop)) return false;
    const antCats = new Set([
      'cafetería', 'cafeteria', 'domicilios', 'snacks', 'antojos', 'apps', 'bebidas', 'salidas',
    ]);
    if (bucket === 'wants' || antCats.has(String(category || '').trim().toLowerCase())) {
      return true;
    }
    return false;
  }

  function simulateColombiaYield(
    initialCop,
    monthlyCop,
    months,
    annualYieldEa,
    withholdingTax = WITHHOLDING_TAX_YIELD,
    fxRates = null
  ) {
    const mCount = Math.max(1, parseInt(months, 10) || 1);
    const eaNum = Number(annualYieldEa || 0);
    const eaDec = Math.max(0.0, eaNum) / 100.0;
    const monthlyRate = eaDec > 0 ? Math.pow(1.0 + eaDec, 1.0 / 12.0) - 1.0 : 0.0;

    let balance = Number(initialCop || 0);
    let totalContrib = Number(initialCop || 0);
    const monthlyNum = Number(monthlyCop || 0);
    let grossInterest = 0.0;
    let taxTotal = 0.0;
    const schedule = [];

    for (let m = 1; m <= mCount; m += 1) {
      const interest = balance * monthlyRate;
      const tax = interest * withholdingTax;
      const netInt = interest - tax;
      balance += monthlyNum + netInt;
      totalContrib += monthlyNum;
      grossInterest += interest;
      taxTotal += tax;
      schedule.push({
        month: m,
        balance_cop: roundTo(balance, 2),
        contributed_cop: roundTo(totalContrib, 2),
        net_interest_acc_cop: roundTo(grossInterest - taxTotal, 2),
      });
    }

    const netInterest = grossInterest - taxTotal;
    const rates = fxRates || { USD_COP: 3396.0, BRL_COP: 596.5 };
    return {
      initial_cop: roundTo(initialCop || 0, 2),
      monthly_cop: roundTo(monthlyNum, 2),
      months: mCount,
      annual_yield_ea: roundTo(eaNum, 2),
      effective_net_ea: roundTo(eaNum * (1.0 - withholdingTax), 2),
      withholding_tax_pct: roundTo(withholdingTax * 100.0, 2),
      total_contributed_cop: roundTo(totalContrib, 2),
      gross_interest_cop: roundTo(grossInterest, 2),
      withholding_tax_cop: roundTo(taxTotal, 2),
      net_interest_cop: roundTo(netInterest, 2),
      final_balance_cop: roundTo(balance, 2),
      final_balance_brl: fromCop(balance, 'BRL', rates),
      final_balance_usd: fromCop(balance, 'USD', rates),
      gmf_exempt_monthly_cop: GMF_EXEMPT_MONTHLY_COP,
      schedule,
    };
  }

  function monthsBetween(refMonth, targetDate) {
    try {
      const [ry, rm] = String(refMonth).split('-').slice(0, 2).map(Number);
      const [ty, tm] = String(targetDate).split('-').slice(0, 2).map(Number);
      if ([ry, rm, ty, tm].some((n) => !Number.isFinite(n))) return 12;
      return Math.max(1, (ty - ry) * 12 + (tm - rm));
    } catch (_) {
      return 12;
    }
  }

  function evaluateGoals(goals, config, refMonth) {
    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    return (goals || []).map((g) => {
      const targetCop = toCop(g.target_amount, g.currency, fx);
      const currentCop = Number(g.current_amount_cop || 0.0);
      const monthlyCop = Number(g.monthly_contribution_cop || 0.0);
      const ea = Number(g.annual_yield_ea ?? 9.3);
      const monthsLeft = monthsBetween(refMonth, g.target_date || '2027-12-01');
      const sim = simulateColombiaYield(currentCop, monthlyCop, monthsLeft, ea, WITHHOLDING_TAX_YIELD, fx);

      const rawPct = targetCop > 0 ? (currentCop / targetCop) * 100.0 : 100.0;
      const progressPct = roundTo(Math.min(100.0, rawPct), 1);
      const milestone = progressPct >= 100 ? 100 : (progressPct >= 75 ? 75 : (progressPct >= 50 ? 50 : (progressPct >= 25 ? 25 : 0)));
      const remainingCop = Math.max(0.0, targetCop - currentCop);
      const requiredMonthly = monthsLeft > 0 ? roundTo(remainingCop / monthsLeft, 2) : remainingCop;
      const isBehind = sim.final_balance_cop < targetCop * 0.98 && remainingCop > 0;

      return {
        ...g,
        target_cop: roundTo(targetCop, 2),
        current_in_goal_currency: fromCop(currentCop, g.currency, fx),
        remaining_cop: roundTo(remainingCop, 2),
        remaining_brl: fromCop(remainingCop, 'BRL', fx),
        remaining_usd: fromCop(remainingCop, 'USD', fx),
        progress_pct: progressPct,
        milestone,
        months_remaining: monthsLeft,
        projected_final_cop: sim.final_balance_cop,
        projected_net_interest_cop: sim.net_interest_cop,
        required_monthly_cop: requiredMonthly,
        monthly_gap_cop: roundTo(Math.max(0.0, requiredMonthly - monthlyCop), 2),
        is_behind: isBehind,
      };
    });
  }

  function computeCoupleSettlement(config, transactions, settlements, month) {
    const members = (config && config.members) || [];
    const memA = members.find((m) => m.id === 'A') || { id: 'A', name: 'Cristian', monthly_income: 5200000.0 };
    const memB = members.find((m) => m.id === 'B') || { id: 'B', name: 'Jenni', monthly_income: 3400000.0 };

    const incA = Number(memA.monthly_income || 0.0);
    const incB = Number(memB.monthly_income || 0.0);
    const totalInc = incA + incB;
    const propA = totalInc > 0 ? incA / totalInc : 0.5;
    const customA = Math.min(0.95, Math.max(0.05, Number((config && config.custom_ratio_a) ?? 0.60)));

    const monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(month));
    const sharedExpenses = monthTxs.filter((t) => t.type === 'expense' && t.scope === 'ours');
    const totalSharedCop = roundTo(sharedExpenses.reduce((acc, t) => acc + Number(t.amount_cop || 0), 0), 2);
    const paidA = roundTo(sharedExpenses.filter((t) => t.payer === 'A').reduce((acc, t) => acc + Number(t.amount_cop || 0), 0), 2);
    const paidB = roundTo(sharedExpenses.filter((t) => t.payer === 'B').reduce((acc, t) => acc + Number(t.amount_cop || 0), 0), 2);

    const monthStl = (settlements || []).filter((s) => s.month === month);
    const settledBToA = monthStl
      .filter((s) => s.from_member === 'B' && s.to_member === 'A')
      .reduce((acc, s) => acc + Number(s.amount_cop || 0), 0);
    const settledAToB = monthStl
      .filter((s) => s.from_member === 'A' && s.to_member === 'B')
      .reduce((acc, s) => acc + Number(s.amount_cop || 0), 0);

    function buildModel(modeKey, label, ratioA) {
      const ratioB = 1.0 - ratioA;
      const expA = roundTo(totalSharedCop * ratioA, 2);
      const expB = roundTo(totalSharedCop * ratioB, 2);
      const rawNetA = roundTo(paidA - expA, 2);
      let netA = roundTo(rawNetA - settledBToA + settledAToB, 2);
      if (Math.abs(netA) < 1.0) netA = 0.0;

      let debtor = null;
      let creditor = null;
      let transfer = 0.0;
      let summary = 'Mes saldado en $0 — cuentas 100% al día';
      if (netA > 0) {
        debtor = 'B';
        creditor = 'A';
        transfer = netA;
        summary = `${memB.name} transfiere a ${memA.name} para saldar el mes`;
      } else if (netA < 0) {
        debtor = 'A';
        creditor = 'B';
        transfer = Math.abs(netA);
        summary = `${memA.name} transfiere a ${memB.name} para saldar el mes`;
      }
      return {
        mode: modeKey,
        label,
        peso_a: roundTo(ratioA, 4),
        peso_b: roundTo(ratioB, 4),
        peso_a_pct: roundTo(ratioA * 100.0, 1),
        peso_b_pct: roundTo(ratioB * 100.0, 1),
        cuota_esperada_a: expA,
        cuota_esperada_b: expB,
        pagado_real_a: paidA,
        pagado_real_b: paidB,
        saldo_neto_sin_conciliar_a: rawNetA,
        saldo_neto_a: netA,
        debtor,
        creditor,
        transfer_cop: roundTo(transfer, 2),
        is_settled: transfer === 0.0,
        summary,
      };
    }

    const models = {
      proportional: buildModel('proportional', 'Proporcional al ingreso (Recomendado)', propA),
      '50_50': buildModel('50_50', '50 / 50 Clásico', 0.5),
      custom: buildModel('custom', `Personalizado (${Math.round(customA * 100)}/${Math.round((1 - customA) * 100)})`, customA),
    };
    let activeMode = (config && config.couple_split_mode) || 'proportional';
    if (!Object.prototype.hasOwnProperty.call(models, activeMode)) {
      activeMode = 'proportional';
    }

    const buckets3 = { mine: 0.0, yours: 0.0, ours: 0.0 };
    for (const t of monthTxs) {
      if ((t.type === 'expense' || t.type === 'saving') && Object.prototype.hasOwnProperty.call(buckets3, t.scope)) {
        buckets3[t.scope] += Number(t.amount_cop || 0);
      }
    }
    buckets3.mine = roundTo(buckets3.mine, 2);
    buckets3.yours = roundTo(buckets3.yours, 2);
    buckets3.ours = roundTo(buckets3.ours, 2);

    const threshold = Number((config && config.shared_alert_threshold_cop) ?? 300000.0);
    const consensusFlagged = sharedExpenses
      .filter((t) => Number(t.amount_cop || 0) >= threshold)
      .map((t) => ({ id: t.id, title: t.title, date: t.date, amount_cop: t.amount_cop, payer: t.payer }));

    return {
      month,
      members: { A: memA, B: memB },
      total_shared_expenses_cop: totalSharedCop,
      shared_count: sharedExpenses.length,
      paid_real_a_cop: paidA,
      paid_real_b_cop: paidB,
      settled_this_month_cop: roundTo(settledBToA + settledAToB, 2),
      active_mode: activeMode,
      active: models[activeMode],
      models,
      buckets_3: buckets3,
      shared_alert_threshold_cop: threshold,
      consensus_flagged: consensusFlagged,
      month_settlements: monthStl,
    };
  }

  function daysInMonthOf(month) {
    try {
      const [y, m] = String(month).split('-').slice(0, 2).map(Number);
      if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return 31;
      return new Date(y, m, 0).getDate();
    } catch (_) {
      return 31;
    }
  }

  function resolveActiveProfile(config, profileOverride = null) {
    const raw = String(profileOverride || (config && config.active_profile) || 'A').toUpperCase();
    return (raw === 'A' || raw === 'B') ? raw : 'A';
  }

  function computeSummary(config, transactions, goals, month, modeOverride = null, profileOverride = null) {
    const mode = modeOverride || (config && config.mode) || 'pareja';
    const activeProfile = resolveActiveProfile(config, profileOverride);
    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    const rule = (config && config.rule_split) || { needs: 50, wants: 30, savings: 20 };

    const monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(month));
    const scopedTxs = mode === 'individual'
      ? monthTxs.filter((t) => t.payer === activeProfile)
      : monthTxs;

    const sumBy = (pred) => roundTo(scopedTxs.filter(pred).reduce((a, t) => a + Number(t.amount_cop || 0), 0), 2);
    const incomeCop = sumBy((t) => t.type === 'income');
    const needsCop = sumBy((t) => t.type === 'expense' && t.bucket === 'needs');
    const wantsCop = sumBy((t) => t.type === 'expense' && t.bucket === 'wants');
    const savingsCop = sumBy((t) => t.type === 'saving');
    const totalExpensesCop = roundTo(needsCop + wantsCop, 2);

    const freeMoneyCop = roundTo(incomeCop - needsCop - savingsCop, 2);
    const netBalanceCop = roundTo(incomeCop - totalExpensesCop - savingsCop, 2);
    const savingRatePct = roundTo(incomeCop > 0 ? (savingsCop / incomeCop) * 100.0 : 0.0, 1);

    const daysInMonth = daysInMonthOf(month);
    const dayNow = Math.min(daysInMonth, Math.max(1, parseInt((config && config.current_day_of_month) ?? 18, 10) || 18));
    const daysRemaining = Math.max(1, daysInMonth - dayNow + 1);

    const wantsBudgetCop = roundTo(incomeCop * (Number(rule.wants ?? 30) / 100.0), 2);
    const needsBudgetCop = roundTo(incomeCop * (Number(rule.needs ?? 50) / 100.0), 2);
    const savingsBudgetCop = roundTo(incomeCop * (Number(rule.savings ?? 20) / 100.0), 2);

    const rolloverEnabled = Boolean(config && config.rollover_enabled);
    let rolloverCop = 0.0;
    if (rolloverEnabled) {
      const prevM = previousMonth(month);
      let prevTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(prevM));
      if (mode === 'individual') prevTxs = prevTxs.filter((t) => t.payer === activeProfile);
      if (prevTxs.length > 0) {
        const pInc = prevTxs.filter((t) => t.type === 'income').reduce((a, t) => a + Number(t.amount_cop || 0), 0);
        const pExp = prevTxs.filter((t) => t.type === 'expense').reduce((a, t) => a + Number(t.amount_cop || 0), 0);
        const pSav = prevTxs.filter((t) => t.type === 'saving').reduce((a, t) => a + Number(t.amount_cop || 0), 0);
        rolloverCop = roundTo(Math.max(0.0, pInc - pExp - pSav), 2);
      } else {
        rolloverCop = roundTo(Math.max(0.0, Number((config && config.rollover_carry_cop) ?? 185000.0)), 2);
      }
    }
    const effectiveWantsBudgetCop = roundTo(wantsBudgetCop + rolloverCop, 2);
    const safeToSpendDailyCop = roundTo(Math.max(0.0, effectiveWantsBudgetCop - wantsCop) / daysRemaining, 2);

    const emCop = (goals || [])
      .filter((g) => String(g.name || '').toLowerCase().includes('emergencia'))
      .reduce((a, g) => a + Number(g.current_amount_cop || 0), 0);
    const essentialMonthly = needsCop > 0 ? needsCop : Math.max(1.0, incomeCop * 0.5);
    const emergencyMonths = roundTo(emCop / essentialMonthly, 2);

    const antTxs = scopedTxs.filter((t) => t.type === 'expense' && Boolean(t.is_ant_expense));
    const antMonthCop = roundTo(antTxs.reduce((a, t) => a + Number(t.amount_cop || 0), 0), 2);
    const antAnnualCop = roundTo(antMonthCop * 12.0, 2);
    const antPctIncome = roundTo(incomeCop > 0 ? (antMonthCop / incomeCop) * 100.0 : 0.0, 1);
    const antMonthBrl = fromCop(antMonthCop, 'BRL', fx);
    const antAnnualBrl = fromCop(antAnnualCop, 'BRL', fx);

    const needsPct = roundTo(incomeCop > 0 ? (needsCop / incomeCop) * 100.0 : 0.0, 1);
    const wantsPct = roundTo(incomeCop > 0 ? (wantsCop / incomeCop) * 100.0 : 0.0, 1);
    const savingsPct = roundTo(incomeCop > 0 ? (savingsCop / incomeCop) * 100.0 : 0.0, 1);

    const expenseBudget = Math.max(1.0, needsBudgetCop + wantsBudgetCop);
    const spendProgressPct = roundTo((totalExpensesCop / expenseBudget) * 100.0, 1);
    const monthElapsedPct = roundTo((dayNow / daysInMonth) * 100.0, 1);

    return {
      mode,
      active_profile: activeProfile,
      month,
      day_of_month: dayNow,
      days_in_month: daysInMonth,
      days_remaining: daysRemaining,
      income_cop: incomeCop,
      needs_cop: needsCop,
      wants_cop: wantsCop,
      savings_cop: savingsCop,
      total_expenses_cop: totalExpensesCop,
      free_money_cop: freeMoneyCop,
      net_balance_cop: netBalanceCop,
      saving_rate_pct: savingRatePct,
      rollover_enabled: rolloverEnabled,
      rollover_cop: rolloverCop,
      effective_wants_budget_cop: effectiveWantsBudgetCop,
      safe_to_spend_daily_cop: safeToSpendDailyCop,
      emergency_fund_cop: roundTo(emCop, 2),
      emergency_months_coverage: emergencyMonths,
      emergency_target_months: parseInt((config && config.emergency_target_months) ?? 6, 10) || 6,
      saving_streak_weeks: parseInt((config && config.saving_streak_weeks) ?? 7, 10) || 7,
      spend_progress_pct: spendProgressPct,
      month_elapsed_pct: monthElapsedPct,
      rule_split: {
        target: rule,
        actual_pct: { needs: needsPct, wants: wantsPct, savings: savingsPct },
        budget_cop: { needs: needsBudgetCop, wants: wantsBudgetCop, savings: savingsBudgetCop },
        actual_cop: { needs: needsCop, wants: wantsCop, savings: savingsCop },
      },
      ant_expenses: {
        count: antTxs.length,
        month_cop: antMonthCop,
        annual_cop: antAnnualCop,
        pct_income: antPctIncome,
        month_brl: antMonthBrl,
        annual_brl: antAnnualBrl,
        threshold_cop: Number((config && config.ant_expense_threshold_cop) ?? 35000.0),
      },
    };
  }

  function computeAlerts(config, summary, couple, evaluatedGoals, categoryBudgets = null) {
    const alerts = [];
    const actualPct = summary.rule_split.actual_pct;
    const targetPct = summary.rule_split.target;

    if (actualPct.wants > Number(targetPct.wants) || actualPct.needs > Math.max(55.0, Number(targetPct.needs) + 5.0)) {
      alerts.push({
        id: 'rule_deviation',
        severity: 'warning',
        title: 'Desvío en regla 50/30/20',
        message: `Necesidades en ${actualPct.needs}% (tope 55%) y Deseos en ${actualPct.wants}% (meta ${targetPct.wants}%).`,
        action: 'Revisa gastos variables o ajusta tu preset en Ajustes.',
      });
    }

    if (summary.spend_progress_pct > summary.month_elapsed_pct + 10.0) {
      alerts.push({
        id: 'burn_rate',
        severity: 'danger',
        title: 'Ritmo de gasto acelerado (Burn Rate)',
        message: `Has ejecutado ${summary.spend_progress_pct}% del presupuesto de gasto con ${summary.month_elapsed_pct}% del mes transcurrido.`,
        action: `Mantén tu Safe-to-Spend en $${fmtIntComma(summary.safe_to_spend_daily_cop)} COP/día.`,
      });
    }

    const ant = summary.ant_expenses;
    if (ant.pct_income > 8.0 || ant.month_cop > 250000.0) {
      alerts.push({
        id: 'ant_expenses',
        severity: 'warning',
        title: 'Alerta de Gastos Hormiga',
        message: `Sumas $${fmtIntComma(ant.month_cop)} COP (${ant.pct_income}%) en micro-gastos; al año equivalen a ${fmtIntComma(ant.annual_brl)} BRL para Brasil 2027.`,
        action: 'Aplica un recorte del 40% en el simulador What-If.',
      });
    }

    const behind = (evaluatedGoals || []).filter((g) => g.is_behind);
    if (behind.length > 0) {
      const g0 = behind[0];
      alerts.push({
        id: 'goal_behind',
        severity: 'warning',
        title: `Meta en riesgo: ${g0.name}`,
        message: `Al ritmo actual faltarían $${fmtIntComma(Math.max(0.0, g0.target_cop - g0.projected_final_cop))} COP para ${g0.target_date}.`,
        action: `Sube el aporte en +$${fmtIntComma(g0.monthly_gap_cop)} COP/mes o usa Págate Primero.`,
      });
    }

    const activeC = couple.active;
    if (summary.mode === 'pareja' && activeC.transfer_cop > Number((config && config.shared_alert_threshold_cop) ?? 300000.0)) {
      alerts.push({
        id: 'couple_imbalance',
        severity: 'info',
        title: 'Desbalance de pareja pendiente de Money Date',
        message: `Diferencia de $${fmtIntComma(activeC.transfer_cop)} COP (${activeC.summary}).`,
        action: "Abre Centro de Pareja y usa 'Saldar Mes'.",
      });
    }

    const dayNow = summary.day_of_month;
    if ([1, 2, 14, 15, 16].includes(dayNow) || dayNow >= 25) {
      alerts.push({
        id: 'pay_yourself_first',
        severity: 'success',
        title: 'Ritual Quincenal: Págate Primero & Money Date',
        message: `Racha activa de ${summary.saving_streak_weeks} semanas. Separa el ahorro antes de gastar y revisa el balance común.`,
        action: 'Ejecuta un aporte rápido desde Bolsillos y Metas 2027.',
      });
    } else {
      alerts.push({
        id: 'pay_yourself_first',
        severity: 'info',
        title: 'Recordatorio Págate Primero (Quincenas 1 y 15)',
        message: `Dinero Libre Real del mes: $${fmtIntComma(summary.free_money_cop)} COP · Próximo Money Date el día 28.`,
        action: 'Mantén tu racha ética de ahorro semanal.',
      });
    }

    if (Array.isArray(categoryBudgets) && categoryBudgets.length > 0) {
      const hot = categoryBudgets.filter((b) => ['warning', 'critical', 'exceeded'].includes(b.status));
      if (hot.length > 0) {
        const topB = hot[0];
        const sev = (topB.status === 'critical' || topB.status === 'exceeded') ? 'danger' : 'warning';
        const lbl = topB.status === 'exceeded' ? 'Excedido (≥100%)' : (topB.status === 'critical' ? 'Crítico (≥90%)' : 'Preventivo (≥75%)');
        alerts.push({
          id: 'category_budget',
          severity: sev,
          title: `Tope categoría ${topB.emoji} ${topB.category}: ${lbl}`,
          message: `Llevas $${fmtIntComma(topB.spent_cop)} de $${fmtIntComma(topB.budget_cop)} COP (${topB.pct}%). Te quedan $${fmtIntComma(topB.remaining_cop)} COP.`,
          action: 'Revisa las barras por categoría en el Dashboard o ajusta el tope mensual.',
        });
      }
    }
    return alerts;
  }

  function computeCashflowProjection(config, summary, goals, options = {}) {
    const {
      ant_reduction_pct: antReductionPct = 0.0,
      extra_monthly_saving_cop: extraMonthlySavingCop = 0.0,
      income_delta_pct: incomeDeltaPct = 0.0,
      yield_ea: yieldEa = 9.75,
    } = options || {};

    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    const baseIncome = summary.income_cop || 8600000.0;
    const baseNeeds = summary.needs_cop;
    const baseWants = summary.wants_cop;
    const baseSaving = Math.max(0.0, summary.savings_cop);
    const antMonth = summary.ant_expenses.month_cop;

    const eaDec = Math.max(0.0, Number(yieldEa)) / 100.0;
    const monthlyRate = eaDec > 0 ? Math.pow(1.0 + eaDec, 1.0 / 12.0) - 1.0 : 0.0;

    const initPool = (goals || []).reduce((acc, g) => acc + Number(g.current_amount_cop || 0.0), 0.0);
    const totalGoalsTargetCop = (goals || []).reduce((acc, g) => acc + toCop(g.target_amount, g.currency, fx), 0.0);

    const antRedClamped = Math.min(100.0, Math.max(0.0, Number(antReductionPct)));
    const antSaved = antMonth * (antRedClamped / 100.0);
    const whatifIncome = baseIncome * (1.0 + Number(incomeDeltaPct) / 100.0);
    const whatifWants = Math.max(0.0, baseWants - antSaved);
    const whatifMonthlySaving = baseSaving + antSaved + Number(extraMonthlySavingCop) + Math.max(0.0, whatifIncome - baseIncome) * 0.5;

    let accBase = initPool;
    let accWhatif = initPool;
    const monthsData = [];
    const monthLabels = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    for (let idx = 0; idx < 12; idx += 1) {
      const hasPrima = idx === 5 || idx === 11;
      const primaBonus = hasPrima ? baseIncome * 0.5 : 0.0;
      const incM = baseIncome + primaBonus;
      const incW = whatifIncome + (hasPrima ? whatifIncome * 0.5 : 0.0);
      const savBM = baseSaving + primaBonus * 0.45;
      const savWM = whatifMonthlySaving + (hasPrima ? whatifIncome * 0.5 * 0.55 : 0.0);

      const intB = accBase * monthlyRate * (1.0 - WITHHOLDING_TAX_YIELD);
      const intW = accWhatif * monthlyRate * (1.0 - WITHHOLDING_TAX_YIELD);
      accBase += savBM + intB;
      accWhatif += savWM + intW;

      monthsData.push({
        month: `2027-${String(idx + 1).padStart(2, '0')}`,
        label: monthLabels[idx],
        has_prima: hasPrima,
        income_base_cop: roundTo(incM, 2),
        expenses_base_cop: roundTo(baseNeeds + baseWants, 2),
        saving_base_cop: roundTo(savBM, 2),
        acc_base_cop: roundTo(accBase, 2),
        income_whatif_cop: roundTo(incW, 2),
        expenses_whatif_cop: roundTo(baseNeeds + whatifWants, 2),
        saving_whatif_cop: roundTo(savWM, 2),
        acc_whatif_cop: roundTo(accWhatif, 2),
      });
    }

    const extraYearCop = roundTo(accWhatif - accBase, 2);
    return {
      year: 2027,
      initial_savings_cop: roundTo(initPool, 2),
      total_goals_target_cop: roundTo(totalGoalsTargetCop, 2),
      final_base_cop: roundTo(accBase, 2),
      final_whatif_cop: roundTo(accWhatif, 2),
      extra_year_cop: extraYearCop,
      extra_year_brl: fromCop(extraYearCop, 'BRL', fx),
      extra_year_usd: fromCop(extraYearCop, 'USD', fx),
      params: {
        ant_reduction_pct: Number(antReductionPct),
        extra_monthly_saving_cop: Number(extraMonthlySavingCop),
        income_delta_pct: Number(incomeDeltaPct),
        yield_ea: Number(yieldEa),
      },
      months: monthsData,
    };
  }

  function previousMonth(month) {
    try {
      const [y, m] = String(month).split('-').slice(0, 2).map(Number);
      if (!Number.isFinite(y) || !Number.isFinite(m)) return '2026-12';
      if (m === 1) return `${String(y - 1).padStart(4, '0')}-12`;
      return `${String(y).padStart(4, '0')}-${String(m - 1).padStart(2, '0')}`;
    } catch (_) {
      return '2026-12';
    }
  }

  function computeCategoryBudgets(config, transactions, month, modeOverride = null, profileOverride = null) {
    const mode = modeOverride || (config && config.mode) || 'pareja';
    const activeProfile = resolveActiveProfile(config, profileOverride);
    const budgetsCfg = (config && config.category_budgets_cop) || {};
    let monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(month) && t.type === 'expense');
    if (mode === 'individual') monthTxs = monthTxs.filter((t) => t.payer === activeProfile);

    const spentMap = {};
    for (const t of monthTxs) {
      const cat = String(t.category || 'General').trim() || 'General';
      spentMap[cat] = roundTo((spentMap[cat] || 0) + Number(t.amount_cop || 0), 2);
    }
    const allCats = Array.from(new Set([...Object.keys(budgetsCfg), ...Object.keys(spentMap)]));
    const rows = [];
    for (const cat of allCats) {
      const budgetCop = roundTo(Number(budgetsCfg[cat] || 0), 2);
      const spentCop = roundTo(Number(spentMap[cat] || 0), 2);
      if (budgetCop <= 0 && spentCop <= 0) continue;
      const pct = budgetCop > 0 ? roundTo((spentCop / budgetCop) * 100.0, 1) : 0.0;
      const remainingCop = budgetCop > 0 ? roundTo(Math.max(0.0, budgetCop - spentCop), 2) : 0.0;
      const overCop = budgetCop > 0 ? roundTo(Math.max(0.0, spentCop - budgetCop), 2) : 0.0;
      let status = 'ok';
      if (budgetCop <= 0) status = 'unbudgeted';
      else if (pct >= 100.0) status = 'exceeded';
      else if (pct >= 90.0) status = 'critical';
      else if (pct >= 75.0) status = 'warning';
      rows.push({ category: cat, emoji: getCategoryEmoji(cat), spent_cop: spentCop, budget_cop: budgetCop, remaining_cop: remainingCop, over_cop: overCop, pct, status });
    }
    rows.sort((a, b) => {
      const ba = a.budget_cop > 0 ? 1 : 0;
      const bb = b.budget_cop > 0 ? 1 : 0;
      if (bb !== ba) return bb - ba;
      if (b.pct !== a.pct) return b.pct - a.pct;
      return b.spent_cop - a.spent_cop;
    });
    return rows;
  }

  function inferCategoryAndType(textNorm) {
    if (/\b(quincena|salario|sueldo|nomina|ingreso|freelance|prima|me pagaron|pago cliente|bono)\b/.test(textNorm)) {
      return { type: 'income', category: 'Salario', bucket: 'needs' };
    }
    if (/\b(ahorro|ahorre|bolsillo|pagate primero|inverti|meta brasil|aporte meta)\b/.test(textNorm)) {
      if (textNorm.includes('brasil') || textNorm.includes('viaje')) return { type: 'saving', category: 'Meta Brasil 2027', bucket: 'savings' };
      if (textNorm.includes('emergencia')) return { type: 'saving', category: 'Fondo Emergencia', bucket: 'savings' };
      if (textNorm.includes('usd') || textNorm.includes('dolar')) return { type: 'saving', category: 'Reserva USD', bucket: 'savings' };
      return { type: 'saving', category: 'Meta Brasil 2027', bucket: 'savings' };
    }
    const rules = [
      [/\b(cafe|tinto|capuccino|capuchino|latte|juan valdez|starbucks|tostao|panaderia|croissant|cafeteria)\b/, 'Cafetería', 'wants'],
      [/\b(rappi|domicilio|domicilios|didi food|uber eats|ifood|delivery|envio)\b/, 'Domicilios', 'wants'],
      [/\b(helado|snack|snacks|dulce|palomitas|postre|galleta|empanada|mecato|bebida|gaseosa|cerveza|jugo|agua)\b/, 'Snacks', 'wants'],
      [/\b(almuerzo|cena|desayuno|restaurante|cine|salida|salidas|bar|pizza|hamburguesa|corrientazo|comida|sushi|tacos)\b/, 'Salidas', 'wants'],
      [/\b(mercado|supermercado|d1|ara|exito|jumbo|carulla|frutas|verduras|plaza|aseo|tienda)\b/, 'Mercado', 'needs'],
      [/\b(arriendo|alquiler|administracion|hipoteca|vivienda|apartamento)\b/, 'Vivienda', 'needs'],
      [/\b(luz|energia|gas|internet|servicios|celular|movil|claro|movistar|etb|tigo|factura)\b/, 'Servicios', 'needs'],
      [/\b(uber|taxi|transmilenio|metro|bus|gasolina|parqueadero|peaje|transporte|didi|indriver|pasaje)\b/, 'Transporte', 'needs'],
      [/\b(netflix|spotify|cloud|chatgpt|icloud|youtube|amazon|prime|suscripcion|software|app|plan)\b/, 'Suscripciones', 'wants'],
      [/\b(ropa|zapatos|peluqueria|barberia|gimnasio|gym|regalo|cuidado|belleza)\b/, 'Estilo de vida', 'wants'],
      [/\b(farmacia|drogueria|medico|salud|eps|odontologo|medicina|pastillas)\b/, 'Salud', 'needs'],
    ];
    for (const [rx, cat, bucket] of rules) {
      if (rx.test(textNorm)) return { type: 'expense', category: cat, bucket };
    }
    return { type: 'expense', category: 'General', bucket: 'wants' };
  }

  function parseAmountAndCurrency(segment) {
    let cur = 'COP';
    const segNorm = stripAccents(segment);
    if (/(us\$|\busd\b|\bdolar(?:es)?\b)/.test(segNorm)) cur = 'USD';
    else if (/(r\$|\bbrl\b|\breal(?:es)?\b)/.test(segNorm)) cur = 'BRL';

    const rx = /(?:us\$|r\$|\$)?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(k|mil|m)?\b/gi;
    const matches = Array.from(segment.matchAll(rx));
    if (!matches.length) return { amount: null, currency: cur, cleaned: segment };
    const m = matches[matches.length - 1];
    const rawNum = m[1];
    const suffix = String(m[2] || '').toLowerCase();
    let val = 0;
    if (suffix === 'k' || suffix === 'mil') val = Number(rawNum.replace(',', '.')) * 1000.0;
    else if (suffix === 'm') val = Number(rawNum.replace(',', '.')) * 1000000.0;
    else if (/^\d{1,3}(?:\.\d{3})+$/.test(rawNum) || /^\d{1,3}(?:,\d{3})+$/.test(rawNum)) val = Number(rawNum.replace(/[.,]/g, ''));
    else val = Number(rawNum.replace(',', '.'));

    const cleaned = `${segment.slice(0, m.index)} ${segment.slice(m.index + m[0].length)}`.trim();
    return { amount: roundTo(val, 2), currency: cur, cleaned };
  }

  function parseNaturalTransactions(text, config, defaultDate = null) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    const antTh = Number((config && config.ant_expense_threshold_cop) ?? 35000.0);
    const activeMonth = (config && config.active_month) || '2027-01';
    const day = String(parseInt((config && config.current_day_of_month) ?? 18, 10) || 18).padStart(2, '0');
    const txDate = defaultDate || `${activeMonth}-${day}`;

    const globalNorm = stripAccents(raw);
    let globalScope = null;
    if (/\b(nuestro|nuestra|comun|compartido|compartida|pareja|ambos|juntos)\b/.test(globalNorm)) globalScope = 'ours';
    else if (/\b(tuyo|tuya)\b/.test(globalNorm)) globalScope = 'yours';
    else if (/\b(mio|mia|personal|propio)\b/.test(globalNorm)) globalScope = 'mine';

    const chunks = raw.split(/(?:\s*[;\n]+\s*|\s*,\s+(?=[A-Za-zÁÉÍÓÚÑáéíóúñ$])|\s+(?:y|e|mas|más)\s+|\s+\+\s+)/i);
    const trailingTags = [];
    const validChunks = [];
    for (const ch of chunks) {
      const s = ch.trim();
      if (!s) continue;
      if (/\d/.test(s)) validChunks.push(s);
      else trailingTags.push(...normalizeTags(null, s));
    }
    if (!validChunks.length) return [];

    const segTagsList = validChunks.map((ch) => normalizeTags(null, ch));
    let sharedTailTags = Array.from(new Set(trailingTags));
    if (validChunks.length > 1 && segTagsList[segTagsList.length - 1].length > 0 && segTagsList.slice(0, -1).every((st) => st.length === 0)) {
      sharedTailTags = Array.from(new Set([...sharedTailTags, ...segTagsList[segTagsList.length - 1]]));
    }

    const results = [];
    validChunks.forEach((ch, idx) => {
      const tags = Array.from(new Set([...segTagsList[idx], ...sharedTailTags]));
      const noTags = ch.replace(/#[A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+/g, ' ');
      const { amount, currency, cleaned: withoutNum } = parseAmountAndCurrency(noTags);
      if (!amount || amount <= 0) return;

      const normSeg = stripAccents(withoutNum);
      const activeProf = resolveActiveProfile(config);
      let scope = (config && config.mode) === 'pareja' ? 'ours' : (activeProf === 'B' ? 'yours' : 'mine');
      if (/\b(nuestro|nuestra|comun|compartido|compartida|pareja|ambos|juntos)\b/.test(normSeg)) scope = 'ours';
      else if (/\b(tuyo|tuya)\b/.test(normSeg)) scope = 'yours';
      else if (/\b(mio|mia|personal|propio)\b/.test(normSeg)) scope = 'mine';
      else if (globalScope) scope = globalScope;

      const defaultPayer = (config && config.mode) === 'individual' ? activeProf : 'A';
      let payer = defaultPayer;
      if (scope === 'yours' || /\b(pago b|pago pareja|pago jenni|jenni|ella pago|el pago)\b/.test(normSeg)) payer = 'B';
      else if (scope === 'mine' && /\b(pago a|pago cristian|cristian)\b/.test(normSeg)) payer = 'A';
      else if (/\b(mio|mia|personal|propio)\b/.test(normSeg) && (config && config.mode) === 'pareja') payer = 'A';
      const { type: txType, category, bucket } = inferCategoryAndType(`${normSeg} ${tags.join(' ')}`);

      let titleClean = withoutNum.replace(/\b(usd|brl|cop|pesos|peso|dolares|dólares|dolar|dólar|reales|real|nuestro|nuestra|comun|común|compartido|compartida|pareja|ambos|juntos|mio|mío|mia|mía|personal|propio|tuyo|tuya|gaste|gasté|pague|pagué|compre|compré|fui al|fui a|me costo|me costó|costo|costó|por|de|en)\b/gi, ' ');
      titleClean = titleClean.replace(/[\$:,;\-]+/g, ' ').replace(/\s+/g, ' ').trim();
      const title = titleClean ? (titleClean.charAt(0).toUpperCase() + titleClean.slice(1)) : category;

      const amountCop = toCop(amount, currency, fx);
      const isAnt = detectAntExpense(txType, amountCop, bucket, category, antTh);
      results.push({
        date: txDate, type: txType, title, amount, currency, amount_cop: amountCop,
        brl_equiv: fromCop(amountCop, 'BRL', fx), category, emoji: getCategoryEmoji(category),
        bucket: txType === 'saving' ? 'savings' : bucket, scope, payer,
        is_ant_expense: isAnt, recurring: false, tags, notes: 'Captura rápida natural',
      });
    });
    return results;
  }

  function applyRecurringTemplates(config, transactions, month) {
    const templates = (config && config.recurring_templates) || [];
    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    const antTh = Number((config && config.ant_expense_threshold_cop) ?? 35000.0);
    const dayLimit = parseInt((config && config.current_day_of_month) ?? 18, 10) || 18;
    const maxDay = daysInMonthOf(month);

    const monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(month));
    const existingIds = new Set(monthTxs.map((t) => t.id));
    const existingKeys = new Set(monthTxs.map((t) => `${String(t.title || '').trim().toLowerCase()}|${t.type}`));

    const created = [];
    for (const tpl of templates) {
      if (tpl.active === false) continue;
      const tplDay = Math.min(maxDay, Math.max(1, parseInt(tpl.day_of_month || 1, 10)));
      if (tplDay > dayLimit) continue;
      const recTxId = `tx_auto_${tpl.id || 'rec'}_${String(month).replace('-', '')}`;
      const key = `${String(tpl.title || '').trim().toLowerCase()}|${tpl.type || 'expense'}`;
      if (existingIds.has(recTxId) || existingKeys.has(key)) continue;
      const amount = Number(tpl.amount || 0);
      if (amount <= 0) continue;
      const currency = String(tpl.currency || 'COP').toUpperCase();
      const amountCop = toCop(amount, currency, fx);
      const txType = String(tpl.type || 'expense');
      const category = String(tpl.category || 'General');
      const bucket = txType === 'saving' ? 'savings' : String(tpl.bucket || 'needs');
      created.push({
        id: recTxId, date: `${month}-${String(tplDay).padStart(2, '0')}`, type: txType,
        title: String(tpl.title || 'Recurrente').trim(), amount: roundTo(amount, 2), currency, amount_cop: amountCop,
        category, bucket, scope: String(tpl.scope || 'ours'), payer: String(tpl.payer || 'A'),
        is_ant_expense: detectAntExpense(txType, amountCop, bucket, category, antTh),
        recurring: true, tags: normalizeTags(tpl.tags || ['recurrente']),
        notes: `Auto-agendado día ${tplDay} (${tpl.id || 'rec'})`,
      });
      existingIds.add(recTxId);
      existingKeys.add(key);
    }
    return created;
  }

  function answerFinanceQuestion(question, config, transactions, goals, settlements, month, modeOverride = null, profileOverride = null) {
    const qRaw = String(question || '').trim();
    const q = stripAccents(qRaw);
    const mode = modeOverride || (config && config.mode) || 'pareja';
    const activeProfile = resolveActiveProfile(config, profileOverride);
    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    const summary = computeSummary(config, transactions, goals, month, mode, activeProfile);
    const couple = computeCoupleSettlement(config, transactions, settlements, month);
    const evalGoals = evaluateGoals(goals, config, month);
    const catBudgets = computeCategoryBudgets(config, transactions, month, mode, activeProfile);
    let monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(month));
    if (mode === 'individual') monthTxs = monthTxs.filter((t) => t.payer === activeProfile);

    const suggested = [
      '¿Cuánto llevo en gastos hormiga?',
      '¿Quién le debe a quién este mes?',
      '¿Cómo va el Viaje Brasil 2027?',
      '¿Cuánto puedo gastar hoy?',
      '¿Cuánto gasté con #nu?',
    ];

    const hashTags = normalizeTags(null, qRaw);
    if (hashTags.length > 0) {
      const tag = hashTags[0];
      const matched = monthTxs.filter((t) => normalizeTags(t.tags || []).includes(tag));
      const totalTag = roundTo(matched.reduce((a, t) => a + Number(t.amount_cop || 0), 0), 2);
      const brlTag = fromCop(totalTag, 'BRL', fx);
      const answer = matched.length
        ? `Con #${tag} registras ${matched.length} movimiento(s) en ${month} por un total de $${fmtIntComma(totalTag)} COP (≈ R$${brlTag.toFixed(1)} BRL). Principales: ${matched.slice(0, 4).map((t) => `${t.title} ($${fmtIntComma(t.amount_cop)})`).join(', ')}.`
        : `No encontré movimientos con #${tag} en ${month}. Prueba con #nu, #bancolombia, #efectivo o #quincena.`;
      return { question: qRaw, answer, highlights: [`Tag: #${tag}`, `Total: $${fmtIntComma(totalTag)} COP`, `Movimientos: ${matched.length}`], suggested_questions: suggested, engine: 'local-deterministic' };
    }

    if (['hormiga', 'micro', 'fuga', 'cafe', 'domicilio', 'snack'].some((w) => q.includes(w))) {
      const ant = summary.ant_expenses;
      const antList = monthTxs.filter((t) => t.is_ant_expense).sort((a, b) => Number(b.amount_cop) - Number(a.amount_cop));
      const topTxt = antList.slice(0, 3).map((t) => `${getCategoryEmoji(t.category)} ${t.title} ($${fmtIntComma(t.amount_cop)})`).join(', ');
      const tail = topTxt ? `Mayores fugas: ${topTxt}.` : '¡Excelente control este mes!';
      const answer = `En ${month} acumulas ${ant.count} gastos hormiga por $${fmtIntComma(ant.month_cop)} COP (${ant.pct_income}% de tus ingresos). Anualizados son $${fmtIntComma(ant.annual_cop)} COP (≈ R$${fmtIntComma(ant.annual_brl)} BRL para tu Viaje Brasil 2027). ${tail}`;
      return { question: qRaw, answer, highlights: [`Mes: $${fmtIntComma(ant.month_cop)} COP`, `Anual: $${fmtIntComma(ant.annual_cop)} COP`, `Brasil 2027: R$${fmtIntComma(ant.annual_brl)} BRL`], suggested_questions: suggested, engine: 'local-deterministic' };
    }

    if (['pareja', 'debe', 'debo', 'money date', 'saldar', 'nuestro', 'proporcional', '50/50'].some((w) => q.includes(w))) {
      const act = couple.active;
      const mA = couple.members.A.name;
      const mB = couple.members.B.name;
      const extraTr = !act.is_settled ? ` ($${fmtIntComma(act.transfer_cop)} COP).` : '.';
      const answer = `En modelo ${act.label} (${act.peso_a_pct}% ${mA} / ${act.peso_b_pct}% ${mB}), los gastos comunes ('Nuestro') suman $${fmtIntComma(couple.total_shared_expenses_cop)} COP (${couple.shared_count} gastos). ${mA} pagó $${fmtIntComma(act.pagado_real_a)} y ${mB} pagó $${fmtIntComma(act.pagado_real_b)}. Estado: ${act.summary}${extraTr}`;
      return { question: qRaw, answer, highlights: [`Común: $${fmtIntComma(couple.total_shared_expenses_cop)} COP`, `Transferencia: $${fmtIntComma(act.transfer_cop)} COP`, `Consenso ≥300k: ${couple.consensus_flagged.length}`], suggested_questions: suggested, engine: 'local-deterministic' };
    }

    if (['brasil', 'viaje', 'meta', 'metas', 'bolsillo', 'emergencia', 'ahorr'].some((w) => q.includes(w))) {
      const brasil = evalGoals.find((g) => stripAccents(g.name).includes('brasil'));
      const parts = [];
      if (brasil) {
        parts.push(`🇧🇷 ${brasil.name}: llevas ${brasil.progress_pct}% ($${fmtIntComma(brasil.current_amount_cop)} COP / R$${fmtIntComma(brasil.current_in_goal_currency)} de R$${fmtIntComma(brasil.target_amount)} BRL). Faltan R$${fmtIntComma(brasil.remaining_brl)} BRL en ${brasil.months_remaining} meses.`);
      }
      parts.push(`🛡️ Fondo de Emergencia: ${summary.emergency_months_coverage} meses de cobertura ($${fmtIntComma(summary.emergency_fund_cop)} COP, meta ${summary.emergency_target_months}m). Tasa de ahorro del mes: ${summary.saving_rate_pct}%.`);
      const highlights = [`Ahorro mes: ${summary.saving_rate_pct}%`, `Emergencia: ${summary.emergency_months_coverage}m`];
      if (brasil) highlights.push(`Brasil 2027: ${brasil.progress_pct}%`);
      return { question: qRaw, answer: parts.join(' '), highlights, suggested_questions: suggested, engine: 'local-deterministic' };
    }

    if (['hoy', 'puedo gastar', 'safe', 'libre', 'disponible', 'rollover', '50/30/20', 'presupuesto'].some((w) => q.includes(w))) {
      const remWants = Math.max(0.0, summary.effective_wants_budget_cop - summary.wants_cop);
      const brlRem = fromCop(remWants, 'BRL', fx);
      const rollTxt = summary.rollover_enabled ? `Incluye +$${fmtIntComma(summary.rollover_cop)} COP de Rollover mensual.` : 'Modo Mes Limpio activo (sin rollover).';
      const answer = `Tu Safe-to-Spend diario es $${fmtIntComma(summary.safe_to_spend_daily_cop)} COP/día para los ${summary.days_remaining} días restantes. Te quedan $${fmtIntComma(remWants)} COP en Deseos (≈ R$${fmtIntComma(brlRem)} BRL) y tu Dinero Libre Real post-fijos es $${fmtIntComma(summary.free_money_cop)} COP. ${rollTxt}`;
      return { question: qRaw, answer, highlights: [`Hoy: $${fmtIntComma(summary.safe_to_spend_daily_cop)} COP/día`, `Deseos rest.: $${fmtIntComma(remWants)} COP`, `Libre: $${fmtIntComma(summary.free_money_cop)} COP`], suggested_questions: suggested, engine: 'local-deterministic' };
    }

    for (const b of catBudgets) {
      if (q.includes(stripAccents(b.category))) {
        const bTail = b.budget_cop > 0 ? ` de un tope de $${fmtIntComma(b.budget_cop)} COP (${b.pct}%). Te quedan $${fmtIntComma(b.remaining_cop)} COP.` : ' (sin tope asignado).';
        const answer = `${b.emoji} ${b.category}: has gastado $${fmtIntComma(b.spent_cop)} COP en ${month}${bTail}`;
        return { question: qRaw, answer, highlights: [`${b.emoji} ${b.category}`, `Gastado: $${fmtIntComma(b.spent_cop)} COP`, `Uso: ${b.pct}%`], suggested_questions: suggested, engine: 'local-deterministic' };
      }
    }

    const topCat = catBudgets[0];
    const topTxt = topCat ? `Tu categoría más presionada es ${topCat.emoji} ${topCat.category} (${topCat.pct}%).` : '';
    const profileName = (couple.members[activeProfile] && couple.members[activeProfile].name) || activeProfile;
    const scopeLabel = mode === 'individual' ? `${mode} · ${profileName}` : mode;
    const answer = `Resumen ${month} (${scopeLabel}): Ingresos $${fmtIntComma(summary.income_cop)} COP, Gastos $${fmtIntComma(summary.total_expenses_cop)} COP y Ahorro $${fmtIntComma(summary.savings_cop)} COP (${summary.saving_rate_pct}%). Safe-to-Spend: $${fmtIntComma(summary.safe_to_spend_daily_cop)} COP/día. ${topTxt}`;
    return { question: qRaw, answer, highlights: [`Ahorro: ${summary.saving_rate_pct}%`, `Safe/día: $${fmtIntComma(summary.safe_to_spend_daily_cop)} COP`, `Hormiga: $${fmtIntComma(summary.ant_expenses.month_cop)} COP`], suggested_questions: suggested, engine: 'local-deterministic' };
  }

  function monthSequenceBack(refMonth, count) {
    const parts = String(refMonth || '2027-01').split('-');
    const y = parseInt(parts[0], 10) || 2027;
    const m = parseInt(parts[1], 10) || 1;
    const out = [];
    for (let i = count - 1; i >= 0; i -= 1) {
      const total = y * 12 + (m - 1) - i;
      const ny = Math.floor(total / 12);
      const nm = ((total % 12) + 12) % 12;
      out.push(`${String(ny).padStart(4, '0')}-${String(nm + 1).padStart(2, '0')}`);
    }
    return out;
  }

  function monthShortLabel(ym) {
    const labels = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const parts = String(ym || '').split('-');
    const m = parseInt(parts[1], 10);
    if (!m || m < 1 || m > 12) return String(ym || '');
    return `${labels[m - 1]} ${String(parts[0] || '').slice(-2)}`;
  }

  function suggestTransactionScope(title, category, txType, config, profile = null) {
    const activeProf = resolveActiveProfile(config, profile);
    const personalScope = activeProf === 'B' ? 'yours' : 'mine';
    const text = stripAccents(`${title || ''} ${category || ''}`);
    const sharedKw = [
      'arriendo', 'vivienda', 'alquiler', 'administracion', 'servicios', 'agua', 'energia', 'luz',
      'internet', 'gas', 'mercado', 'supermercado', 'super', 'aseo', 'hogar', 'casa', 'apartamento',
      'pareja', 'juntos', 'nuestro', 'nuestra', 'compartido', 'compartida', 'comun', 'aniversario',
      'viaje brasil', 'meta brasil', 'emergencia', 'familia', 'renta',
    ];
    const personalKw = [
      'salario', 'quincena', 'nomina', 'sueldo', 'honorarios', 'freelance', 'bono',
      'transporte', 'uber', 'taxi', 'bus', 'metro', 'gasolina', 'cafe', 'cafeteria', 'snack',
      'gimnasio', 'gym', 'ropa', 'zapatos', 'peluqueria', 'barberia', 'personal', 'propio',
      'mio', 'mia', 'tuyo', 'tuya', 'reserva usd', 'escapada', 'cuidado personal', 'salud', 'medico',
    ];
    for (const kw of sharedKw) {
      if (text.includes(kw)) {
        return { suggested_scope: 'ours', is_shared: true, space_label: 'En pareja (Compartido)', reason: `Detectado gasto/meta común (${kw})`, confidence: 'alta' };
      }
    }
    for (const kw of personalKw) {
      if (text.includes(kw)) {
        return { suggested_scope: personalScope, is_shared: false, space_label: 'Mi espacio (Individual)', reason: `Detectado movimiento personal (${kw})`, confidence: 'alta' };
      }
    }
    if (txType === 'income') {
      return { suggested_scope: personalScope, is_shared: false, space_label: 'Mi espacio (Individual)', reason: 'Los ingresos suelen registrarse en tu espacio personal', confidence: 'media' };
    }
    const defaultShared = ((config && config.mode) || 'pareja') === 'pareja';
    return {
      suggested_scope: defaultShared ? 'ours' : personalScope,
      is_shared: defaultShared,
      space_label: defaultShared ? 'En pareja (Compartido)' : 'Mi espacio (Individual)',
      reason: 'Basado en tu espacio activo actual',
      confidence: 'media',
    };
  }

  function evaluateDebts(debts, config) {
    const members = {};
    for (const m of (config && config.members) || []) members[m.id] = m.name;
    const nameA = members.A || 'Cristian';
    const nameB = members.B || 'Jenni';
    const items = [];
    let aOwesB = 0;
    let bOwesA = 0;
    let pendingCount = 0;
    for (const raw of debts || []) {
      const amount = roundTo(Number(raw.amount_cop || 0), 2);
      const pays = Array.isArray(raw.payments) ? raw.payments : [];
      const paid = roundTo(Number(raw.paid_cop ?? pays.reduce((s, p) => s + Number(p.amount_cop || 0), 0)), 2);
      let pending = roundTo(Math.max(0, amount - paid), 2);
      let status = 'pendiente';
      if (pending <= 0.01) { status = 'pagada'; pending = 0; }
      else if (paid > 0) status = 'parcial';
      if (status !== 'pagada') {
        pendingCount += 1;
        if (raw.debtor === 'A' && raw.creditor === 'B') aOwesB += pending;
        else if (raw.debtor === 'B' && raw.creditor === 'A') bOwesA += pending;
      }
      const pct = roundTo(Math.min(100, amount > 0 ? (paid / amount) * 100 : 100), 1);
      items.push({
        ...raw,
        debtor_name: members[raw.debtor] || raw.debtor || 'A',
        creditor_name: members[raw.creditor] || raw.creditor || 'B',
        amount_cop: amount,
        paid_cop: paid,
        pending_cop: pending,
        progress_pct: pct,
        status,
        payments: pays,
      });
    }
    const netDiff = roundTo(bOwesA - aOwesB, 2);
    const netObj = netDiff > 0
      ? { debtor: 'B', creditor: 'A', net_cop: netDiff, summary: `${nameB} le debe ${fmtIntComma(netDiff)} COP neto a ${nameA}` }
      : (netDiff < 0
        ? { debtor: 'A', creditor: 'B', net_cop: Math.abs(netDiff), summary: `${nameA} le debe ${fmtIntComma(Math.abs(netDiff))} COP neto a ${nameB}` }
        : { debtor: null, creditor: null, net_cop: 0, summary: 'Sin deudas pendientes netas entre ambos' });
    return {
      items,
      pending_count: pendingCount,
      pending_total_cop: roundTo(aOwesB + bOwesA, 2),
      a_owes_b_cop: roundTo(aOwesB, 2),
      b_owes_a_cop: roundTo(bOwesA, 2),
      net_between_members: netObj,
    };
  }

  function groupExpensesByCategory(txs) {
    const totals = {};
    for (const t of txs || []) {
      if (t.type === 'expense') {
        const cat = String(t.category || 'General').trim();
        totals[cat] = (totals[cat] || 0) + Number(t.amount_cop || 0);
      }
    }
    const grand = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(totals)
      .map(([category, val]) => ({ category, emoji: getCategoryEmoji(category), amount_cop: roundTo(val, 2), pct: roundTo((val / grand) * 100, 1) }))
      .sort((a, b) => b.amount_cop - a.amount_cop);
  }

  function computeSpaceOverview(config, transactions, evaluatedGoals, debtsEval, couple, month, activeProfile) {
    const monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(month));
    const personalScope = activeProfile === 'B' ? 'yours' : 'mine';
    const sharedTxs = monthTxs.filter((t) => t.scope === 'ours');
    const sharedIncDirect = roundTo(sharedTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const householdInc = roundTo(monthTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const sharedExp = roundTo(sharedTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const sharedSav = roundTo(sharedTxs.filter((t) => t.type === 'saving').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const baseCoupleInc = sharedIncDirect > 0 ? sharedIncDirect : householdInc;
    const membersSummary = ((config && config.members) || []).map((m) => {
      const mid = m.id;
      return {
        id: mid,
        name: m.name,
        monthly_income: Number(m.monthly_income || 0),
        share_pct: mid === 'A' ? couple.active.peso_a_pct : couple.active.peso_b_pct,
        paid_shared_cop: roundTo(sharedTxs.filter((t) => t.type === 'expense' && t.payer === mid).reduce((s, t) => s + Number(t.amount_cop), 0), 2),
        expected_shared_cop: mid === 'A' ? couple.active.cuota_esperada_a : couple.active.cuota_esperada_b,
        saved_shared_cop: roundTo(sharedTxs.filter((t) => t.type === 'saving' && t.payer === mid).reduce((s, t) => s + Number(t.amount_cop), 0), 2),
        shared_income_cop: roundTo(sharedTxs.filter((t) => t.type === 'income' && t.payer === mid).reduce((s, t) => s + Number(t.amount_cop), 0), 2),
        owes_debts_cop: mid === 'A' ? debtsEval.a_owes_b_cop : debtsEval.b_owes_a_cop,
      };
    });
    const privateTxs = monthTxs.filter((t) => t.scope === personalScope && t.payer === activeProfile);
    const myInc = roundTo(privateTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const myExp = roundTo(privateTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const mySav = roundTo(privateTxs.filter((t) => t.type === 'saving').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const mySharedPaid = roundTo(sharedTxs.filter((t) => ['expense', 'saving'].includes(t.type) && t.payer === activeProfile).reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const myGoals = (evaluatedGoals || []).filter((g) => g.scope === personalScope);
    return {
      couple_space: {
        month,
        available_cop: roundTo(baseCoupleInc - sharedExp - sharedSav, 2),
        income_cop: baseCoupleInc,
        shared_income_direct_cop: sharedIncDirect,
        household_income_cop: householdInc,
        expenses_cop: sharedExp,
        savings_cop: sharedSav,
        categories: groupExpensesByCategory(sharedTxs),
        members_summary: membersSummary,
        goals: (evaluatedGoals || []).filter((g) => g.scope === 'ours'),
        recent_transactions: sharedTxs.slice(0, 12),
      },
      private_space: {
        month,
        profile: activeProfile,
        scope: personalScope,
        available_cop: roundTo(myInc - myExp - mySav - mySharedPaid, 2),
        income_cop: myInc,
        expenses_cop: myExp,
        shared_contribution_cop: mySharedPaid,
        savings_cop: mySav,
        total_personal_saved_cop: roundTo(myGoals.reduce((s, g) => s + Number(g.current_amount_cop || 0), 0), 2),
        categories: groupExpensesByCategory(privateTxs),
        goals: myGoals,
        recent_transactions: privateTxs.slice(0, 15),
      },
    };
  }

  function computeReports(config, transactions, goals, debts, settlements, month, period = '1m', viewScope = 'pareja', profile = null) {
    const activeProf = resolveActiveProfile(config, profile);
    const personalScope = activeProf === 'B' ? 'yours' : 'mine';
    const nMonths = ({ '1m': 1, '3m': 3, '12m': 12 })[String(period || '1m').toLowerCase()] || 1;
    const monthsList = monthSequenceBack(month, nMonths);
    const monthsSet = new Set(monthsList);
    const periodTxs = (transactions || []).filter((t) => monthsSet.has(String(t.date || '').slice(0, 7)));
    const evalGoals = evaluateGoals(goals, config, month);
    const membersMap = {};
    for (const m of (config && config.members) || []) membersMap[m.id] = m.name;

    if (viewScope === 'individual') {
      const scoped = periodTxs.filter((t) => t.scope === personalScope && t.payer === activeProf);
      const incomeCop = roundTo(scoped.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
      const expensesCop = roundTo(scoped.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
      const savingsCop = roundTo(scoped.filter((t) => t.type === 'saving').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
      const savingCap = roundTo(Math.max(0, incomeCop - expensesCop), 2);
      const monthlySeries = monthsList.map((ym) => {
        const mtx = scoped.filter((t) => String(t.date || '').startsWith(ym));
        const inc = roundTo(mtx.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
        const exp = roundTo(mtx.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
        const sav = roundTo(mtx.filter((t) => t.type === 'saving').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
        return { month: ym, label: monthShortLabel(ym), income_cop: inc, expenses_cop: exp, savings_cop: sav, net_cop: roundTo(inc - exp, 2) };
      });
      return {
        view_scope: 'individual', profile: activeProf, profile_name: membersMap[activeProf] || activeProf,
        period, months: monthsList, income_cop: incomeCop, expenses_cop: expensesCop, savings_cop: savingsCop,
        saving_capacity_cop: savingCap, saving_capacity_pct: roundTo(incomeCop > 0 ? (savingCap / incomeCop) * 100 : 0, 1),
        categories: groupExpensesByCategory(scoped), monthly_series: monthlySeries,
        goals: evalGoals.filter((g) => g.scope === personalScope), member_contributions: [],
      };
    }
    const sharedTxs = periodTxs.filter((t) => t.scope === 'ours');
    const incAll = roundTo(periodTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const incSh = roundTo(sharedTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const incomeCop = incSh > 0 ? incSh : incAll;
    const expensesCop = roundTo(sharedTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const savingsCop = roundTo(sharedTxs.filter((t) => t.type === 'saving').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const periodSavingCop = roundTo(savingsCop + Math.max(0, incomeCop - expensesCop - savingsCop), 2);
    const monthlySeries = monthsList.map((ym) => {
      const mAll = periodTxs.filter((t) => String(t.date || '').startsWith(ym));
      const mSh = sharedTxs.filter((t) => String(t.date || '').startsWith(ym));
      const mIncSh = roundTo(mSh.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
      const inc = mIncSh > 0 ? mIncSh : roundTo(mAll.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
      const exp = roundTo(mSh.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
      const sav = roundTo(mSh.filter((t) => t.type === 'saving').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
      return { month: ym, label: monthShortLabel(ym), income_cop: inc, expenses_cop: exp, savings_cop: sav, net_cop: roundTo(inc - exp, 2) };
    });
    const cA = roundTo(sharedTxs.filter((t) => ['expense', 'saving'].includes(t.type) && t.payer === 'A').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const cB = roundTo(sharedTxs.filter((t) => ['expense', 'saving'].includes(t.type) && t.payer === 'B').reduce((s, t) => s + Number(t.amount_cop), 0), 2);
    const cTot = (cA + cB) || 1;
    return {
      view_scope: 'pareja', period, months: monthsList, income_cop: incomeCop, expenses_cop: expensesCop,
      savings_cop: savingsCop, period_saving_cop: periodSavingCop, categories: groupExpensesByCategory(sharedTxs),
      monthly_series: monthlySeries,
      member_contributions: [
        { id: 'A', name: membersMap.A || 'Cristian', amount_cop: cA, pct: roundTo((cA / cTot) * 100, 1) },
        { id: 'B', name: membersMap.B || 'Jenni', amount_cop: cB, pct: roundTo((cB / cTot) * 100, 1) },
      ],
      goals: evalGoals.filter((g) => g.scope === 'ours'),
      debts_summary: evaluateDebts(debts, config),
    };
  }

  function computeCalendarData(config, transactions, month, mode = 'pareja', profile = null) {
    const activeProf = resolveActiveProfile(config, profile);
    const personalScope = activeProf === 'B' ? 'yours' : 'mine';
    const parts = String(month || '2027-01').split('-');
    const y = parseInt(parts[0], 10) || 2027;
    const m = parseInt(parts[1], 10) || 1;
    const daysInMonth = new Date(y, m, 0).getDate();
    const jsFirst = new Date(y, m - 1, 1).getDay(); // 0=Dom .. 6=Sab
    const firstWeekday = (jsFirst + 6) % 7; // 0=Lun .. 6=Dom
    const prefix = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    const monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(prefix));
    const visibleTxs = mode === 'individual'
      ? monthTxs.filter((t) => t.scope === personalScope && t.payer === activeProf)
      : monthTxs.filter((t) => t.scope === 'ours');
    const days = {};
    for (let d = 1; d <= daysInMonth; d += 1) {
      const ds = `${prefix}-${String(d).padStart(2, '0')}`;
      const items = visibleTxs.filter((t) => String(t.date || '') === ds);
      days[ds] = {
        date: ds, day: d,
        income_cop: roundTo(items.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount_cop), 0), 2),
        expense_cop: roundTo(items.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount_cop), 0), 2),
        saving_cop: roundTo(items.filter((t) => t.type === 'saving').reduce((s, t) => s + Number(t.amount_cop), 0), 2),
        count: items.length,
        items,
      };
    }
    return { month: prefix, year: y, month_num: m, first_weekday: firstWeekday, days_in_month: daysInMonth, mode, profile: activeProf, days };
  }

  function buildCoupleSyncPackage(config, transactions, month = null, debts = null, goals = null) {
    const ours = (transactions || []).filter((t) => t.scope === 'ours' && (!month || String(t.date || '').startsWith(month)));
    const sharedGoals = (goals || []).filter((g) => g.scope === 'ours');
    return {
      schema: 'nuestra_cuenta_sync_v2',
      month: month || (config && config.active_month) || '2027-01',
      exported_at: new Date().toISOString().slice(0, 10),
      members: ((config && config.members) || []).map((m) => ({ id: m.id, name: m.name })),
      transactions: ours,
      debts: Array.isArray(debts) ? debts : [],
      goals: sharedGoals,
    };
  }

  function mergeCoupleSyncPackage(existingTxs, pkg, config) {
    const incoming = (pkg && Array.isArray(pkg.transactions)) ? pkg.transactions : [];
    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    const antTh = Number((config && config.ant_expense_threshold_cop) ?? 35000.0);
    const existingIds = new Set((existingTxs || []).map((t) => t.id));
    const existingSigs = new Set((existingTxs || []).map((t) => `${t.date}|${String(t.title || '').trim().toLowerCase()}|${roundTo(t.amount, 2)}|${t.payer}`));
    const added = [];
    let skipped = 0;
    for (const raw of incoming) {
      if (String(raw.scope) !== 'ours') { skipped += 1; continue; }
      const amount = roundTo(Number(raw.amount || 0), 2);
      const payer = ['A', 'B'].includes(String(raw.payer)) ? String(raw.payer) : 'B';
      const sig = `${raw.date}|${String(raw.title || '').trim().toLowerCase()}|${amount}|${payer}`;
      if (existingIds.has(raw.id) || existingSigs.has(sig) || amount <= 0) { skipped += 1; continue; }
      const currency = String(raw.currency || 'COP').toUpperCase();
      const amountCop = toCop(amount, currency, fx);
      const txType = String(raw.type || 'expense');
      const bucket = txType === 'saving' ? 'savings' : String(raw.bucket || 'needs');
      const category = String(raw.category || 'General').trim() || 'General';
      const norm = {
        id: String(raw.id || `tx_sync_${added.length + 1}`),
        date: String(raw.date || new Date().toISOString().slice(0, 10)),
        type: txType, title: String(raw.title || 'Gasto común').trim(), amount, currency, amount_cop: amountCop,
        category, bucket, scope: 'ours', payer,
        is_ant_expense: detectAntExpense(txType, amountCop, bucket, category, antTh),
        recurring: Boolean(raw.recurring), tags: normalizeTags(raw.tags || ['sync']),
        notes: String(raw.notes || 'Importado por Sync Pareja').trim(),
      };
      added.push(norm);
      existingIds.add(norm.id);
      existingSigs.add(sig);
    }
    return { added, added_count: added.length, skipped_count: skipped };
  }

  const engineApi = {
    RULE_PRESETS,
    COLOMBIA_YIELD_PRESETS,
    CATEGORY_CATALOG,
    SUGGESTED_TAGS,
    UVT_2026_COP,
    GMF_EXEMPT_UVT,
    GMF_EXEMPT_MONTHLY_COP,
    WITHHOLDING_TAX_YIELD,
    roundTo,
    toCop,
    fromCop,
    getCategoryEmoji,
    normalizeTags,
    detectAntExpense,
    simulateColombiaYield,
    evaluateGoals,
    computeCoupleSettlement,
    computeSummary,
    computeCategoryBudgets,
    computeAlerts,
    computeCashflowProjection,
    parseNaturalTransactions,
    applyRecurringTemplates,
    answerFinanceQuestion,
    suggestTransactionScope,
    evaluateDebts,
    computeSpaceOverview,
    computeReports,
    computeCalendarData,
    buildCoupleSyncPackage,
    mergeCoupleSyncPackage,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engineApi;
  }
  global.FinanzasEngine = engineApi;
})(typeof window !== 'undefined' ? window : globalThis);
