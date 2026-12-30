/* Capa de persistencia localStorage + interceptor de API /api/* para despliegue 100% estático (GitHub Pages).
 * Replica fielmente storage.py y app.py sin requerir backend Python.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'finanzas_2027_demo_state_v1';

  function getDeps() {
    const seed = global.FinanzasSeed || (typeof require === 'function' ? require('./seed-data.js') : null);
    const engine = global.FinanzasEngine || (typeof require === 'function' ? require('./finance-engine.js') : null);
    if (!seed || !engine) {
      throw new Error('FinanzasSeed y FinanzasEngine deben cargarse antes de local-api.js');
    }
    return { seed, engine };
  }

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function randomHex8() {
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      const arr = new Uint8Array(4);
      global.crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  }

  function csvEscape(value) {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  class LocalFinanceStorage {
    constructor(storageImpl = null) {
      this._memoryFallback = null;
      this._storage = storageImpl || this._resolveLocalStorage();
      this.ensureSeeded();
    }

    _resolveLocalStorage() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const probe = '__f27_probe__';
          window.localStorage.setItem(probe, '1');
          window.localStorage.removeItem(probe);
          return window.localStorage;
        }
      } catch (_) {
        // Fallback en memoria si localStorage está restringido
      }
      return null;
    }

    _readRaw() {
      if (this._storage) {
        const raw = this._storage.getItem(STORAGE_KEY);
        if (!raw) return null;
        try {
          return JSON.parse(raw);
        } catch (_) {
          return null;
        }
      }
      return this._memoryFallback ? cloneDeep(this._memoryFallback) : null;
    }

    _writeRaw(state) {
      const copy = cloneDeep(state);
      if (this._storage) {
        this._storage.setItem(STORAGE_KEY, JSON.stringify(copy));
      } else {
        this._memoryFallback = copy;
      }
      return copy;
    }

    ensureSeeded() {
      const existing = this._readRaw();
      if (!existing || !existing.config || !Array.isArray(existing.transactions)) {
        const { seed } = getDeps();
        this._writeRaw(seed.getDemoSeed());
      }
    }

    resetDemo() {
      const { seed } = getDeps();
      this._writeRaw(seed.getDemoSeed());
      return this.exportState();
    }

    getConfig() {
      const defaults = getDeps().seed.getDemoSeed().config;
      const st = this._readRaw();
      if (!st || !st.config) {
        return defaults;
      }
      const loaded = cloneDeep(st.config);
      for (const [k, v] of Object.entries(defaults)) {
        if (!(k in loaded)) loaded[k] = cloneDeep(v);
      }
      const prof = String(loaded.active_profile || 'A').toUpperCase();
      loaded.active_profile = (prof === 'A' || prof === 'B') ? prof : 'A';
      if (Array.isArray(loaded.members)) {
        loaded.members.forEach((m) => {
          if (m && m.id === 'B' && String(m.name || '').trim() === 'Pareja') m.name = 'Jenni';
        });
      }
      return loaded;
    }

    saveConfig(config) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      st.config = cloneDeep(config);
      this._writeRaw(st);
      return cloneDeep(st.config);
    }

    listTransactions() {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      return cloneDeep(st.transactions || [])
        .map((t) => ({
          ...t,
          amount: Number(t.amount),
          amount_cop: Number(t.amount_cop),
          is_ant_expense: Boolean(t.is_ant_expense),
          recurring: Boolean(t.recurring),
          tags: getDeps().engine.normalizeTags(t.tags || []),
          notes: t.notes || '',
        }))
        .sort((a, b) => {
          const byDate = String(b.date || '').localeCompare(String(a.date || ''));
          if (byDate !== 0) return byDate;
          return String(b.id || '').localeCompare(String(a.id || ''));
        });
    }

    upsertTransaction(tx) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.transactions) ? st.transactions : [];
      const normalized = {
        id: String(tx.id),
        date: String(tx.date),
        type: String(tx.type),
        title: String(tx.title),
        amount: Number(tx.amount),
        currency: String(tx.currency),
        amount_cop: Number(tx.amount_cop),
        category: String(tx.category),
        bucket: String(tx.bucket),
        scope: String(tx.scope),
        payer: String(tx.payer),
        is_ant_expense: Boolean(tx.is_ant_expense),
        recurring: Boolean(tx.recurring),
        tags: getDeps().engine.normalizeTags(tx.tags || []),
        notes: String(tx.notes || ''),
      };
      const idx = list.findIndex((item) => item.id === normalized.id);
      if (idx >= 0) list[idx] = normalized;
      else list.push(normalized);
      st.transactions = list;
      this._writeRaw(st);
      return cloneDeep(normalized);
    }

    deleteTransaction(txId) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.transactions) ? st.transactions : [];
      const next = list.filter((item) => item.id !== txId);
      if (next.length === list.length) return false;
      st.transactions = next;
      this._writeRaw(st);
      return true;
    }

    listGoals() {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      return cloneDeep(st.goals || [])
        .map((g) => ({
          ...g,
          target_amount: Number(g.target_amount),
          current_amount_cop: Number(g.current_amount_cop || 0),
          monthly_contribution_cop: Number(g.monthly_contribution_cop || 0),
          annual_yield_ea: Number(g.annual_yield_ea ?? 9.3),
          institution: g.institution || '',
          icon: g.icon || '🎯',
          color: g.color || '#10b981',
        }))
        .sort((a, b) => {
          const byDate = String(a.target_date || '').localeCompare(String(b.target_date || ''));
          if (byDate !== 0) return byDate;
          return String(a.id || '').localeCompare(String(b.id || ''));
        });
    }

    upsertGoal(goal) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.goals) ? st.goals : [];
      const normalized = {
        id: String(goal.id),
        name: String(goal.name),
        scope: String(goal.scope),
        target_amount: Number(goal.target_amount),
        currency: String(goal.currency),
        current_amount_cop: Number(goal.current_amount_cop || 0),
        monthly_contribution_cop: Number(goal.monthly_contribution_cop || 0),
        target_date: String(goal.target_date),
        annual_yield_ea: Number(goal.annual_yield_ea ?? 9.3),
        institution: String(goal.institution || ''),
        icon: String(goal.icon || '🎯'),
        color: String(goal.color || '#10b981'),
      };
      const idx = list.findIndex((item) => item.id === normalized.id);
      if (idx >= 0) list[idx] = normalized;
      else list.push(normalized);
      st.goals = list;
      this._writeRaw(st);
      return cloneDeep(normalized);
    }

    deleteGoal(goalId) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.goals) ? st.goals : [];
      const next = list.filter((item) => item.id !== goalId);
      if (next.length === list.length) return false;
      st.goals = next;
      this._writeRaw(st);
      return true;
    }

    listSettlements() {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      return cloneDeep(st.settlements || [])
        .map((s) => ({
          ...s,
          amount_cop: Number(s.amount_cop || 0),
          notes: s.notes || '',
        }))
        .sort((a, b) => {
          const byDate = String(b.date || '').localeCompare(String(a.date || ''));
          if (byDate !== 0) return byDate;
          return String(b.id || '').localeCompare(String(a.id || ''));
        });
    }

    addSettlement(stl) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.settlements) ? st.settlements : [];
      const normalized = {
        id: String(stl.id),
        month: String(stl.month),
        date: String(stl.date),
        from_member: String(stl.from_member),
        to_member: String(stl.to_member),
        amount_cop: Number(stl.amount_cop),
        split_mode: String(stl.split_mode),
        notes: String(stl.notes || ''),
      };
      const idx = list.findIndex((item) => item.id === normalized.id);
      if (idx >= 0) list[idx] = normalized;
      else list.push(normalized);
      st.settlements = list;
      this._writeRaw(st);
      return cloneDeep(normalized);
    }

    listDebts() {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.debts) ? st.debts : (getDeps().seed.getDemoSeed().debts || []);
      return cloneDeep(list)
        .map((d) => ({
          ...d,
          amount_cop: Number(d.amount_cop || 0),
          paid_cop: Number(d.paid_cop || 0),
          payments: Array.isArray(d.payments) ? d.payments : [],
        }))
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || '')));
    }

    upsertDebt(debt) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.debts) ? st.debts : [];
      const pays = Array.isArray(debt.payments) ? debt.payments : [];
      const amountCop = Math.round(Number(debt.amount_cop || 0) * 100) / 100;
      const paidCop = Math.round(Number(debt.paid_cop ?? pays.reduce((s, p) => s + Number(p.amount_cop || 0), 0)) * 100) / 100;
      const status = paidCop >= amountCop && amountCop > 0 ? 'pagada' : (paidCop > 0 ? 'parcial' : 'pendiente');
      const normalized = {
        id: String(debt.id),
        date: String(debt.date || new Date().toISOString().slice(0, 10)),
        debtor: String(debt.debtor),
        creditor: String(debt.creditor),
        amount_cop: amountCop,
        paid_cop: paidCop,
        reason: String(debt.reason || 'Deuda entre integrantes'),
        status,
        payments: pays,
      };
      const idx = list.findIndex((item) => item.id === normalized.id);
      if (idx >= 0) list[idx] = normalized;
      else list.push(normalized);
      st.debts = list;
      this._writeRaw(st);
      return cloneDeep(normalized);
    }

    deleteDebt(debtId) {
      const st = this._readRaw() || getDeps().seed.getDemoSeed();
      const list = Array.isArray(st.debts) ? st.debts : [];
      const next = list.filter((item) => item.id !== debtId);
      if (next.length === list.length) return false;
      st.debts = next;
      this._writeRaw(st);
      return true;
    }

    exportState() {
      return {
        config: this.getConfig(),
        transactions: this.listTransactions(),
        goals: this.listGoals(),
        settlements: this.listSettlements(),
        debts: this.listDebts(),
      };
    }

    importState(payload) {
      const { seed } = getDeps();
      const defaults = seed.getDemoSeed();
      const cleanState = {
        config: payload.config ? cloneDeep(payload.config) : defaults.config,
        transactions: [],
        goals: [],
        settlements: [],
        debts: [],
      };
      this._writeRaw(cleanState);
      for (const tx of payload.transactions || []) this.upsertTransaction(tx);
      for (const g of payload.goals || []) this.upsertGoal(g);
      for (const s of payload.settlements || []) this.addSettlement(s);
      for (const d of payload.debts || []) this.upsertDebt(d);
      return this.exportState();
    }

    exportTransactionsCsv() {
      const fields = [
        'id', 'date', 'type', 'title', 'amount', 'currency', 'amount_cop',
        'category', 'bucket', 'scope', 'payer', 'is_ant_expense', 'recurring', 'tags', 'notes',
      ];
      const rows = [fields.join(',')];
      for (const tx of this.listTransactions()) {
        rows.push(fields.map((k) => {
          if (k === 'tags') return csvEscape((tx.tags || []).map((t) => `#${t}`).join(' '));
          return csvEscape(tx[k]);
        }).join(','));
      }
      return `${rows.join('\r\n')}\r\n`;
    }
  }

  function createLocalRouter(storage) {
    const { engine } = getDeps();

    function buildDashboard(month = null, mode = null, profile = null) {
      const config = storage.getConfig();
      const activeMonth = month || config.active_month || '2027-01';
      const activeMode = mode || config.mode || 'pareja';
      const rawProf = String(profile || config.active_profile || 'A').toUpperCase();
      const activeProfile = (rawProf === 'A' || rawProf === 'B') ? rawProf : 'A';
      const txs = storage.listTransactions();
      const goals = storage.listGoals();
      const settlements = storage.listSettlements();
      const debts = storage.listDebts();

      const couple = engine.computeCoupleSettlement(config, txs, settlements, activeMonth);
      const summary = engine.computeSummary(config, txs, goals, activeMonth, activeMode, activeProfile);
      const catBudgets = engine.computeCategoryBudgets(config, txs, activeMonth, activeMode, activeProfile);
      const evalGoals = engine.evaluateGoals(goals, config, activeMonth);
      const debtsEval = engine.evaluateDebts(debts, config);
      const spaceOverview = engine.computeSpaceOverview(config, txs, evalGoals, debtsEval, couple, activeMonth, activeProfile);
      const alerts = engine.computeAlerts(config, summary, couple, evalGoals, catBudgets);
      const cashflow = engine.computeCashflowProjection(config, summary, goals);
      const allTags = Array.from(new Set(txs.flatMap((t) => t.tags || []))).sort();
      return {
        config,
        summary,
        couple,
        goals: evalGoals,
        debts: debtsEval.items,
        debts_summary: debtsEval,
        space_overview: spaceOverview,
        category_budgets: catBudgets,
        all_tags: allTags,
        alerts,
        cashflow,
        transactions: txs,
        settlements,
        meta: {
          rule_presets: engine.RULE_PRESETS,
          yield_presets: engine.COLOMBIA_YIELD_PRESETS,
          gmf_exempt_monthly_cop: engine.GMF_EXEMPT_MONTHLY_COP,
          category_catalog: engine.CATEGORY_CATALOG,
          suggested_tags: engine.SUGGESTED_TAGS,
        },
      };
    }

    function jsonResp(data, status = 200) {
      return { status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(data) };
    }

    function errResp(detail, status = 400) {
      return jsonResp({ detail }, status);
    }

    function parseBody(raw) {
      if (raw === undefined || raw === null || raw === '') return {};
      if (typeof raw === 'string') return JSON.parse(raw);
      return raw;
    }

    function upsertTxFromPayload(item, forcedId = null) {
      const type = String(item.type || '');
      const currency = String(item.currency || 'COP').toUpperCase();
      const bucket = String(item.bucket || 'wants');
      const scope = String(item.scope || 'mine');
      const payer = String(item.payer || 'A');
      const amount = Number(item.amount);

      if (!['income', 'expense', 'saving'].includes(type)) return errResp('Tipo de movimiento inválido', 422);
      if (!Number.isFinite(amount) || amount <= 0) return errResp('El monto debe ser mayor que 0', 422);
      if (!['COP', 'USD', 'BRL'].includes(currency)) return errResp('Moneda inválida', 422);
      if (!['needs', 'wants', 'savings'].includes(bucket)) return errResp('Cubeta inválida', 422);
      if (!['mine', 'yours', 'ours'].includes(scope)) return errResp('Ámbito inválido', 422);
      if (!['A', 'B'].includes(payer)) return errResp('Miembro inválido', 422);

      const cfg = storage.getConfig();
      const txId = forcedId || item.id || `tx_${randomHex8()}`;
      const amountCop = engine.toCop(amount, currency, cfg.fx_rates || {});
      const category = String(item.category || 'General').trim() || 'General';
      let isAnt = item.is_ant_expense;
      if (isAnt === undefined || isAnt === null) {
        isAnt = engine.detectAntExpense(type, amountCop, bucket, category, cfg.ant_expense_threshold_cop ?? 35000.0);
      }
      const tx = {
        id: txId,
        date: String(item.date),
        type,
        title: String(item.title || '').trim(),
        amount: engine.roundTo(amount, 2),
        currency,
        amount_cop: amountCop,
        category,
        bucket: type === 'saving' ? 'savings' : bucket,
        scope,
        payer,
        is_ant_expense: Boolean(isAnt),
        recurring: Boolean(item.recurring),
        tags: engine.normalizeTags(item.tags || [], `${item.title || ''} ${item.notes || ''}`),
        notes: String(item.notes || '').trim(),
      };
      storage.upsertTransaction(tx);
      return jsonResp({ transaction: tx, dashboard: buildDashboard() });
    }

    function handle(method, path, searchParams, rawBody) {
      const m = String(method || 'GET').toUpperCase();

      if (m === 'GET' && path === '/api/health') {
        return jsonResp({ status: 'ok', app: 'finanzas-2027-demo', mode: 'static-localStorage' });
      }
      if (m === 'GET' && path === '/api/dashboard') {
        return jsonResp(buildDashboard(searchParams.get('month'), searchParams.get('mode'), searchParams.get('profile')));
      }
      if (m === 'PUT' && path === '/api/config') {
        const payload = parseBody(rawBody);
        const cfg = storage.getConfig();
        for (const [key, val] of Object.entries(payload)) {
          if (key === 'fx_rates' && val && typeof val === 'object') {
            cfg.fx_rates = { ...(cfg.fx_rates || {}), ...val };
          } else if (key === 'rule_split' && val && typeof val === 'object') {
            cfg.rule_split = { ...(cfg.rule_split || {}), ...val };
          } else if (key === 'category_budgets_cop' && val && typeof val === 'object') {
            cfg.category_budgets_cop = { ...(cfg.category_budgets_cop || {}), ...val };
          } else if (key === 'privacy_pins' && val && typeof val === 'object') {
            cfg.privacy_pins = { ...(cfg.privacy_pins || { A: '', B: '' }), ...val };
          } else if (key === 'active_profile') {
            const prof = String(val || '').toUpperCase();
            if (!['A', 'B'].includes(prof)) return errResp("Perfil inválido: usa 'A' (Cristian) o 'B' (Jenni)", 422);
            cfg.active_profile = prof;
          } else {
            cfg[key] = val;
          }
        }
        if (payload.rule_preset && engine.RULE_PRESETS[payload.rule_preset]) {
          cfg.rule_split = { ...engine.RULE_PRESETS[payload.rule_preset] };
        }
        storage.saveConfig(cfg);
        return jsonResp(buildDashboard());
      }
      if (m === 'GET' && path === '/api/transactions') {
        return jsonResp(storage.listTransactions());
      }
      if (m === 'POST' && path === '/api/transactions') {
        return upsertTxFromPayload(parseBody(rawBody));
      }
      if (m === 'POST' && path === '/api/transactions/parse') {
        const body = parseBody(rawBody);
        const cfg = storage.getConfig();
        const items = engine.parseNaturalTransactions(body.text || '', cfg, body.date || null);
        return jsonResp({ items, count: items.length });
      }
      if (m === 'POST' && path === '/api/transactions/batch') {
        const body = parseBody(rawBody);
        const items = Array.isArray(body.items) ? body.items : [];
        const saved = [];
        for (const item of items) {
          const r = upsertTxFromPayload(item);
          if (r.status === 200) saved.push(JSON.parse(r.body).transaction);
        }
        return jsonResp({ transactions: saved, count: saved.length, dashboard: buildDashboard() });
      }
      const txMatch = path.match(/^\/api\/transactions\/([^/]+)$/);
      if (txMatch) {
        const txId = decodeURIComponent(txMatch[1]);
        if (m === 'PUT') return upsertTxFromPayload(parseBody(rawBody), txId);
        if (m === 'DELETE') {
          if (!storage.deleteTransaction(txId)) return errResp('Movimiento no encontrado', 404);
          return jsonResp({ deleted: txId, dashboard: buildDashboard() });
        }
      }
      if (m === 'POST' && path === '/api/goals') {
        const item = parseBody(rawBody);
        const targetAmount = Number(item.target_amount);
        const currency = String(item.currency || 'COP').toUpperCase();
        const scope = String(item.scope || 'ours');
        if (!Number.isFinite(targetAmount) || targetAmount <= 0) return errResp('La meta debe ser mayor que 0', 422);
        if (!['COP', 'USD', 'BRL'].includes(currency)) return errResp('Moneda inválida', 422);
        if (!['mine', 'yours', 'ours'].includes(scope)) return errResp('Ámbito inválido', 422);
        const goal = {
          id: item.id || `goal_${randomHex8()}`,
          name: String(item.name || '').trim(),
          scope,
          target_amount: targetAmount,
          currency,
          current_amount_cop: Math.max(0, Number(item.current_amount_cop || 0)),
          monthly_contribution_cop: Math.max(0, Number(item.monthly_contribution_cop || 0)),
          target_date: String(item.target_date || '2027-12-01'),
          annual_yield_ea: Math.min(30, Math.max(0, Number(item.annual_yield_ea ?? 9.3))),
          institution: String(item.institution || 'Cajitas Nu (9,3% E.A.)'),
          icon: String(item.icon || '🎯'),
          color: String(item.color || '#10b981'),
        };
        storage.upsertGoal(goal);
        return jsonResp({ goal, dashboard: buildDashboard() });
      }

      const goalMatch = path.match(/^\/api\/goals\/([^/]+)$/);
      if (goalMatch && m === 'DELETE') {
        const goalId = decodeURIComponent(goalMatch[1]);
        if (!storage.deleteGoal(goalId)) return errResp('Meta no encontrada', 404);
        return jsonResp({ deleted: goalId, dashboard: buildDashboard() });
      }
      const contribMatch = path.match(/^\/api\/goals\/([^/]+)\/contribute$/);
      if (contribMatch && m === 'POST') {
        const goalId = decodeURIComponent(contribMatch[1]);
        const body = parseBody(rawBody);
        const amount = Number(body.amount);
        const currency = String(body.currency || 'COP').toUpperCase();
        const payer = String(body.payer || 'A');
        if (!Number.isFinite(amount) || amount <= 0) return errResp('El monto debe ser mayor que 0', 422);
        if (!['COP', 'USD', 'BRL'].includes(currency)) return errResp('Moneda inválida', 422);
        if (!['A', 'B'].includes(payer)) return errResp('Miembro inválido', 422);

        const cfg = storage.getConfig();
        const goals = storage.listGoals();
        const target = goals.find((g) => g.id === goalId);
        if (!target) return errResp('Meta no encontrada', 404);
        const amountCop = engine.toCop(amount, currency, cfg.fx_rates || {});
        target.current_amount_cop = engine.roundTo(Number(target.current_amount_cop) + amountCop, 2);
        storage.upsertGoal(target);
        const dayStr = String(parseInt(cfg.current_day_of_month ?? 18, 10) || 18).padStart(2, '0');
        const txDate = body.date || `${cfg.active_month || '2027-01'}-${dayStr}`;
        storage.upsertTransaction({
          id: `tx_sav_${randomHex8()}`,
          date: txDate,
          type: 'saving',
          title: `Págate Primero: ${target.name}`,
          amount: engine.roundTo(amount, 2),
          currency,
          amount_cop: amountCop,
          category: target.name,
          bucket: 'savings',
          scope: target.scope,
          payer,
          is_ant_expense: false,
          recurring: false,
          notes: String(body.notes || 'Aporte rápido Págate Primero'),
        });
        return jsonResp({ goal: target, dashboard: buildDashboard() });
      }
      if (m === 'POST' && path === '/api/couple/settle') {
        const body = parseBody(rawBody);
        const fromMember = String(body.from_member || '');
        const toMember = String(body.to_member || '');
        const amountCop = Number(body.amount_cop);
        if (!['A', 'B'].includes(fromMember) || !['A', 'B'].includes(toMember)) return errResp('Miembro inválido', 422);
        if (fromMember === toMember) return errResp('Los miembros de la transferencia deben ser distintos', 400);
        if (!Number.isFinite(amountCop) || amountCop <= 0) return errResp('El monto debe ser mayor que 0', 422);
        const stl = {
          id: `stl_${randomHex8()}`,
          month: String(body.month),
          date: new Date().toISOString().slice(0, 10),
          from_member: fromMember,
          to_member: toMember,
          amount_cop: engine.roundTo(amountCop, 2),
          split_mode: String(body.split_mode || 'proportional'),
          notes: String(body.notes || 'Conciliación mensual Money Date'),
        };
        storage.addSettlement(stl);
        return jsonResp({ settlement: stl, dashboard: buildDashboard(stl.month) });
      }
      if (m === 'GET' && path === '/api/projection') {
        const cfg = storage.getConfig();
        const txs = storage.listTransactions();
        const goals = storage.listGoals();
        const mode = searchParams.get('mode') || null;
        const profile = searchParams.get('profile') || null;
        const summary = engine.computeSummary(cfg, txs, goals, cfg.active_month || '2027-01', mode, profile);
        return jsonResp(engine.computeCashflowProjection(cfg, summary, goals, {
          ant_reduction_pct: Number(searchParams.get('ant_reduction_pct') || 0),
          extra_monthly_saving_cop: Number(searchParams.get('extra_monthly_saving_cop') || 0),
          income_delta_pct: Number(searchParams.get('income_delta_pct') || 0),
          yield_ea: Number(searchParams.get('yield_ea') ?? 9.75),
        }));
      }
      if (m === 'GET' && path === '/api/yield-simulator') {
        const cfg = storage.getConfig();
        const initialCop = Number(searchParams.get('initial_cop') ?? 4000000.0);
        const monthlyCop = Number(searchParams.get('monthly_cop') ?? 800000.0);
        const months = parseInt(searchParams.get('months') ?? '12', 10) || 12;
        const annualYieldEa = Number(searchParams.get('annual_yield_ea') ?? 11.0);
        return jsonResp(engine.simulateColombiaYield(initialCop, monthlyCop, months, annualYieldEa, engine.WITHHOLDING_TAX_YIELD, cfg.fx_rates));
      }
      if (m === 'GET' && path === '/api/export/json') {
        return {
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify(storage.exportState(), null, 2),
        };
      }
      if (m === 'GET' && path === '/api/export/csv') {
        return {
          status: 200,
          contentType: 'text/csv; charset=utf-8',
          body: storage.exportTransactionsCsv(),
        };
      }
      if (m === 'POST' && path === '/api/import/json') {
        let payload;
        try {
          payload = parseBody(rawBody);
        } catch (_) {
          return errResp('JSON inválido: error de formato', 400);
        }
        if (!payload || typeof payload !== 'object' || !('config' in payload) || !('transactions' in payload)) {
          return errResp('JSON inválido: faltan campos config/transactions', 400);
        }
        storage.importState(payload);
        return jsonResp({ status: 'imported', dashboard: buildDashboard() });
      }
      if (m === 'POST' && path === '/api/recurring/run') {
        const cfg = storage.getConfig();
        const activeMonth = searchParams.get('month') || cfg.active_month || '2027-01';
        const created = engine.applyRecurringTemplates(cfg, storage.listTransactions(), activeMonth);
        for (const tx of created) storage.upsertTransaction(tx);
        return jsonResp({ created, created_count: created.length, dashboard: buildDashboard(activeMonth) });
      }
      if (m === 'POST' && path === '/api/ai-insights') {
        const body = parseBody(rawBody);
        const cfg = storage.getConfig();
        const activeMonth = body.month || cfg.active_month || '2027-01';
        return jsonResp(engine.answerFinanceQuestion(
          body.question || '', cfg, storage.listTransactions(), storage.listGoals(), storage.listSettlements(), activeMonth, body.mode || null, body.profile || null
        ));
      }
      if (m === 'POST' && path === '/api/transactions/suggest-scope') {
        const body = parseBody(rawBody);
        return jsonResp(engine.suggestTransactionScope(body.title || '', body.category || 'General', body.type || 'expense', storage.getConfig(), body.profile || null));
      }
      if (m === 'GET' && path === '/api/debts') {
        return jsonResp(engine.evaluateDebts(storage.listDebts(), storage.getConfig()));
      }
      if (m === 'POST' && path === '/api/debts') {
        const body = parseBody(rawBody);
        if (body.debtor === body.creditor) return errResp('Quien debe y quien recibe deben ser personas distintas', 400);
        const cfg = storage.getConfig();
        const dId = body.id || `debt_${randomHex8()}`;
        const dDate = body.date || `${cfg.active_month || '2027-01'}-${String(cfg.current_day_of_month || 18).padStart(2, '0')}`;
        const debt = storage.upsertDebt({ id: dId, date: dDate, debtor: body.debtor, creditor: body.creditor, amount_cop: Number(body.amount_cop), paid_cop: Number(body.paid_cop || 0), reason: body.reason || 'Deuda entre integrantes', payments: body.payments || [] });
        return jsonResp({ debt, dashboard: buildDashboard() });
      }
      const debtPayMatch = path.match(/^\/api\/debts\/([^/]+)\/pay$/);
      if (m === 'POST' && debtPayMatch) {
        const debtId = decodeURIComponent(debtPayMatch[1]);
        const target = storage.listDebts().find((d) => d.id === debtId);
        if (!target) return errResp('Deuda no encontrada', 404);
        const body = parseBody(rawBody);
        const cfg = storage.getConfig();
        const payDate = body.date || `${cfg.active_month || '2027-01'}-${String(cfg.current_day_of_month || 18).padStart(2, '0')}`;
        const pays = [...(target.payments || []), { id: `pay_${randomHex8()}`, date: payDate, amount_cop: Number(body.amount_cop), note: String(body.note || 'Abono') }];
        target.payments = pays;
        target.paid_cop = pays.reduce((s, p) => s + Number(p.amount_cop || 0), 0);
        const updated = storage.upsertDebt(target);
        return jsonResp({ debt: updated, dashboard: buildDashboard() });
      }
      const debtMatch = path.match(/^\/api\/debts\/([^/]+)$/);
      if (debtMatch) {
        const debtId = decodeURIComponent(debtMatch[1]);
        if (m === 'DELETE') {
          if (!storage.deleteDebt(debtId)) return errResp('Deuda no encontrada', 404);
          return jsonResp({ deleted: debtId, dashboard: buildDashboard() });
        }
        if (m === 'PUT') {
          const body = parseBody(rawBody);
          const debt = storage.upsertDebt({ ...body, id: debtId });
          return jsonResp({ debt, dashboard: buildDashboard() });
        }
      }
      if (m === 'GET' && path === '/api/reports') {
        const cfg = storage.getConfig();
        const activeMonth = searchParams.get('month') || cfg.active_month || '2027-01';
        const period = searchParams.get('period') || '1m';
        const scope = searchParams.get('scope') || 'pareja';
        const profile = searchParams.get('profile') || null;
        return jsonResp(engine.computeReports(cfg, storage.listTransactions(), storage.listGoals(), storage.listDebts(), storage.listSettlements(), activeMonth, period, scope, profile));
      }
      if (m === 'GET' && path === '/api/calendar') {
        const cfg = storage.getConfig();
        const activeMonth = searchParams.get('month') || cfg.active_month || '2027-01';
        const mode = searchParams.get('mode') || cfg.mode || 'pareja';
        const profile = searchParams.get('profile') || null;
        return jsonResp(engine.computeCalendarData(cfg, storage.listTransactions(), activeMonth, mode, profile));
      }
      if (m === 'GET' && path === '/api/couple/sync-export') {
        const cfg = storage.getConfig();
        return jsonResp(engine.buildCoupleSyncPackage(cfg, storage.listTransactions(), searchParams.get('month') || null, storage.listDebts(), storage.listGoals()));
      }
      if (m === 'POST' && path === '/api/couple/sync-import') {
        const body = parseBody(rawBody);
        const cfg = storage.getConfig();
        const res = engine.mergeCoupleSyncPackage(storage.listTransactions(), body, cfg);
        for (const tx of res.added) storage.upsertTransaction(tx);
        let debtsAdded = 0;
        const existingDebtIds = new Set(storage.listDebts().map((d) => d.id));
        for (const d of (body.debts || [])) {
          if (d && ['A', 'B'].includes(d.debtor) && ['A', 'B'].includes(d.creditor) && d.debtor !== d.creditor && !existingDebtIds.has(d.id)) {
            storage.upsertDebt(d); debtsAdded += 1;
          }
        }
        let goalsAdded = 0;
        const existingGoalIds = new Set(storage.listGoals().map((g) => g.id));
        for (const g of (body.goals || [])) {
          if (g && g.scope === 'ours' && !existingGoalIds.has(g.id)) {
            storage.upsertGoal(g); goalsAdded += 1;
          }
        }
        return jsonResp({ added_count: res.added_count, skipped_count: res.skipped_count, debts_added: debtsAdded, goals_added: goalsAdded, dashboard: buildDashboard() });
      }
      if (m === 'POST' && path === '/api/reset-demo') {
        storage.resetDemo();
        return jsonResp({ status: 'reset', dashboard: buildDashboard() });
      }
      return errResp(`Endpoint local no encontrado: ${m} ${path}`, 404);
    }

    return { handle, buildDashboard };
  }

  function triggerBlobDownload(content, mimeType, filename) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function installBrowserLocalApi() {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') return null;
    const storage = new LocalFinanceStorage();
    const router = createLocalRouter(storage);
    const nativeFetch = window.fetch.bind(window);

    window.fetch = async function localInterceptFetch(input, init = {}) {
      const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
      let parsed;
      try {
        parsed = new URL(urlStr, window.location.href);
      } catch (_) {
        return nativeFetch(input, init);
      }
      const apiIdx = parsed.pathname.indexOf('/api/');
      if (apiIdx === -1) {
        return nativeFetch(input, init);
      }
      const apiPath = parsed.pathname.slice(apiIdx);
      const method = (init && init.method) || (typeof input !== 'string' && input && input.method) || 'GET';
      const rawBody = init && init.body !== undefined ? init.body : null;
      try {
        const res = router.handle(method, apiPath, parsed.searchParams, rawBody);
        return new Response(res.body, {
          status: res.status,
          headers: { 'Content-Type': res.contentType },
        });
      } catch (err) {
        return new Response(JSON.stringify({ detail: err.message || 'Error interno local' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }
    };

    const bindExports = () => {
      const btnJson = document.getElementById('btn-export-json');
      if (btnJson) {
        btnJson.addEventListener('click', () => {
          triggerBlobDownload(
            JSON.stringify(storage.exportState(), null, 2),
            'application/json; charset=utf-8',
            'finanzas_2027_backup.json'
          );
        });
      }
      const btnCsv = document.getElementById('btn-export-csv');
      if (btnCsv) {
        btnCsv.addEventListener('click', () => {
          triggerBlobDownload(
            storage.exportTransactionsCsv(),
            'text/csv; charset=utf-8',
            'finanzas_2027_movimientos.csv'
          );
        });
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindExports);
    } else {
      bindExports();
    }

    return { storage, router };
  }

  const instance = typeof window !== 'undefined' ? installBrowserLocalApi() : null;
  const exported = {
    STORAGE_KEY,
    LocalFinanceStorage,
    createLocalRouter,
    installBrowserLocalApi,
    instance,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  global.FinanzasLocalAPI = exported;
})(typeof window !== 'undefined' ? window : globalThis);
