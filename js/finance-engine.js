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
    const memB = members.find((m) => m.id === 'B') || { id: 'B', name: 'Pareja', monthly_income: 3400000.0 };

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

  function computeSummary(config, transactions, goals, month, modeOverride = null) {
    const mode = modeOverride || (config && config.mode) || 'pareja';
    const fx = (config && config.fx_rates) || { USD_COP: 3396.0, BRL_COP: 596.5 };
    const rule = (config && config.rule_split) || { needs: 50, wants: 30, savings: 20 };

    const monthTxs = (transactions || []).filter((t) => String(t.date || '').startsWith(month));
    const scopedTxs = mode === 'individual'
      ? monthTxs.filter((t) => t.payer === 'A')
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
    const safeToSpendDailyCop = roundTo(Math.max(0.0, wantsBudgetCop - wantsCop) / daysRemaining, 2);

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

  function computeAlerts(config, summary, couple, evaluatedGoals) {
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

  const engineApi = {
    RULE_PRESETS,
    COLOMBIA_YIELD_PRESETS,
    UVT_2026_COP,
    GMF_EXEMPT_UVT,
    GMF_EXEMPT_MONTHLY_COP,
    WITHHOLDING_TAX_YIELD,
    roundTo,
    toCop,
    fromCop,
    detectAntExpense,
    simulateColombiaYield,
    evaluateGoals,
    computeCoupleSettlement,
    computeSummary,
    computeAlerts,
    computeCashflowProjection,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engineApi;
  }
  global.FinanzasEngine = engineApi;
})(typeof window !== 'undefined' ? window : globalThis);
