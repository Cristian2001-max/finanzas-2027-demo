"""Motor financiero puro para Finanzas 2027 (Individual y En Pareja, Colombia)."""

from __future__ import annotations

import calendar
import re
import unicodedata
from datetime import date
from typing import Any


RULE_PRESETS: dict[str, dict[str, int]] = {
    "estandar": {"needs": 50, "wants": 30, "savings": 20},
    "acelerado": {"needs": 50, "wants": 20, "savings": 30},
    "austeridad": {"needs": 60, "wants": 15, "savings": 25},
}

COLOMBIA_YIELD_PRESETS: list[dict[str, Any]] = [
    {"name": "Pibank Cuenta", "ea": 11.0, "fogafin": True, "note": "Alto rendimiento líquido SFC"},
    {"name": "Caja Social Alcancía", "ea": 9.75, "fogafin": True, "note": "Bolsillo remunerado SFC"},
    {"name": "Cajitas Nu", "ea": 9.3, "fogafin": True, "note": "Bolsillos diarios vigilados SFC"},
    {"name": "Lulo Bank / Popular", "ea": 9.0, "fogafin": True, "note": "Cuenta remunerada Colombia"},
]

UVT_2026_COP = 49799.0
GMF_EXEMPT_UVT = 350
GMF_EXEMPT_MONTHLY_COP = round(UVT_2026_COP * GMF_EXEMPT_UVT, 2)
WITHHOLDING_TAX_YIELD = 0.07

CATEGORY_CATALOG: dict[str, dict[str, str]] = {
    "Salario": {"emoji": "💰", "bucket": "needs"},
    "Vivienda": {"emoji": "🏠", "bucket": "needs"},
    "Servicios": {"emoji": "💡", "bucket": "needs"},
    "Mercado": {"emoji": "🥑", "bucket": "needs"},
    "Transporte": {"emoji": "🚗", "bucket": "needs"},
    "Salud": {"emoji": "🩺", "bucket": "needs"},
    "Cafetería": {"emoji": "☕", "bucket": "wants"},
    "Domicilios": {"emoji": "🛵", "bucket": "wants"},
    "Snacks": {"emoji": "🍦", "bucket": "wants"},
    "Salidas": {"emoji": "🍔", "bucket": "wants"},
    "Suscripciones": {"emoji": "💻", "bucket": "wants"},
    "Estilo de vida": {"emoji": "💎", "bucket": "wants"},
    "Meta Brasil 2027": {"emoji": "🇧🇷", "bucket": "savings"},
    "Fondo Emergencia": {"emoji": "🛡️", "bucket": "savings"},
    "Reserva USD": {"emoji": "💵", "bucket": "savings"},
    "General": {"emoji": "🏷️", "bucket": "wants"},
}

SUGGESTED_TAGS: list[str] = ["nu", "bancolombia", "efectivo", "quincena", "brasil2027", "hogar", "pareja", "rappi"]


def _strip_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", str(text or "")) if unicodedata.category(c) != "Mn").lower()


def get_category_emoji(category: str) -> str:
    cat = str(category or "General").strip()
    if cat in CATEGORY_CATALOG:
        return CATEGORY_CATALOG[cat]["emoji"]
    low = _strip_accents(cat)
    for k, meta in CATEGORY_CATALOG.items():
        if _strip_accents(k) == low:
            return meta["emoji"]
    if "cafe" in low:
        return "☕"
    if "domicil" in low or "rappi" in low:
        return "🛵"
    if "merc" in low or "super" in low:
        return "🥑"
    if "brasil" in low or "viaje" in low:
        return "🇧🇷"
    if "emergen" in low:
        return "🛡️"
    if "usd" in low or "dolar" in low:
        return "💵"
    if "salid" in low or "restaur" in low or "comid" in low:
        return "🍔"
    if "transp" in low or "uber" in low:
        return "🚗"
    return "🏷️"


def normalize_tags(tags: list[str] | str | None, extra_text: str = "") -> list[str]:
    raw_items: list[str] = []
    if isinstance(tags, str):
        raw_items.extend(re.findall(r"#([A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+)", tags))
        if not raw_items:
            raw_items.extend([p.strip() for p in re.split(r"[,\s]+", tags) if p.strip()])
    elif isinstance(tags, list):
        raw_items.extend([str(t) for t in tags])
    if extra_text:
        raw_items.extend(re.findall(r"#([A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+)", extra_text))
    cleaned: list[str] = []
    for item in raw_items:
        val = _strip_accents(item).lstrip("#").strip()
        val = re.sub(r"[^a-z0-9_-]", "", val)
        if val and val not in cleaned:
            cleaned.append(val)
    return cleaned


def to_cop(amount: float, currency: str, fx_rates: dict[str, float]) -> float:
    cur = (currency or "COP").upper()
    if cur == "USD":
        return round(float(amount) * float(fx_rates.get("USD_COP", 3396.0)), 2)
    if cur == "BRL":
        return round(float(amount) * float(fx_rates.get("BRL_COP", 596.5)), 2)
    return round(float(amount), 2)


def from_cop(amount_cop: float, currency: str, fx_rates: dict[str, float]) -> float:
    cur = (currency or "COP").upper()
    if cur == "USD":
        rate = float(fx_rates.get("USD_COP", 3396.0)) or 3396.0
        return round(float(amount_cop) / rate, 2)
    if cur == "BRL":
        rate = float(fx_rates.get("BRL_COP", 596.5)) or 596.5
        return round(float(amount_cop) / rate, 2)
    return round(float(amount_cop), 2)


def detect_ant_expense(
    tx_type: str,
    amount_cop: float,
    bucket: str,
    category: str,
    threshold_cop: float,
) -> bool:
    if tx_type != "expense":
        return False
    if amount_cop <= 0 or amount_cop > float(threshold_cop):
        return False
    ant_cats = {"cafetería", "cafeteria", "domicilios", "snacks", "antojos", "apps", "bebidas", "salidas"}
    if bucket == "wants" or category.strip().lower() in ant_cats:
        return True
    return False


def simulate_colombia_yield(
    initial_cop: float,
    monthly_cop: float,
    months: int,
    annual_yield_ea: float,
    withholding_tax: float = WITHHOLDING_TAX_YIELD,
    fx_rates: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Simula ahorro compuesto en cuenta E.A. Colombia descontando 7% retención."""
    months = max(1, int(months))
    ea_dec = max(0.0, float(annual_yield_ea)) / 100.0
    monthly_rate = (1.0 + ea_dec) ** (1.0 / 12.0) - 1.0 if ea_dec > 0 else 0.0

    balance = float(initial_cop)
    total_contrib = float(initial_cop)
    gross_interest = 0.0
    tax_total = 0.0
    schedule = []

    for m in range(1, months + 1):
        interest = balance * monthly_rate
        tax = interest * withholding_tax
        net_int = interest - tax
        balance += float(monthly_cop) + net_int
        total_contrib += float(monthly_cop)
        gross_interest += interest
        tax_total += tax
        schedule.append(
            {
                "month": m,
                "balance_cop": round(balance, 2),
                "contributed_cop": round(total_contrib, 2),
                "net_interest_acc_cop": round(gross_interest - tax_total, 2),
            }
        )

    net_interest = gross_interest - tax_total
    rates = fx_rates or {"USD_COP": 3396.0, "BRL_COP": 596.5}
    return {
        "initial_cop": round(float(initial_cop), 2),
        "monthly_cop": round(float(monthly_cop), 2),
        "months": months,
        "annual_yield_ea": round(float(annual_yield_ea), 2),
        "effective_net_ea": round(float(annual_yield_ea) * (1.0 - withholding_tax), 2),
        "withholding_tax_pct": round(withholding_tax * 100.0, 2),
        "total_contributed_cop": round(total_contrib, 2),
        "gross_interest_cop": round(gross_interest, 2),
        "withholding_tax_cop": round(tax_total, 2),
        "net_interest_cop": round(net_interest, 2),
        "final_balance_cop": round(balance, 2),
        "final_balance_brl": from_cop(balance, "BRL", rates),
        "final_balance_usd": from_cop(balance, "USD", rates),
        "gmf_exempt_monthly_cop": GMF_EXEMPT_MONTHLY_COP,
        "schedule": schedule,
    }


def _months_between(ref_month: str, target_date: str) -> int:
    try:
        ry, rm = [int(x) for x in ref_month.split("-")[:2]]
        ty, tm = [int(x) for x in target_date.split("-")[:2]]
        return max(1, (ty - ry) * 12 + (tm - rm))
    except Exception:
        return 12


def evaluate_goals(
    goals: list[dict[str, Any]],
    config: dict[str, Any],
    ref_month: str,
) -> list[dict[str, Any]]:
    fx = config.get("fx_rates", {"USD_COP": 3396.0, "BRL_COP": 596.5})
    evaluated = []
    for g in goals:
        target_cop = to_cop(g["target_amount"], g["currency"], fx)
        current_cop = float(g.get("current_amount_cop", 0.0))
        monthly_cop = float(g.get("monthly_contribution_cop", 0.0))
        ea = float(g.get("annual_yield_ea", 9.3))
        months_left = _months_between(ref_month, g.get("target_date", "2027-12-01"))
        sim = simulate_colombia_yield(current_cop, monthly_cop, months_left, ea, fx_rates=fx)

        progress_pct = round(min(100.0, (current_cop / target_cop * 100.0)) if target_cop > 0 else 100.0, 1)
        milestone = 100 if progress_pct >= 100 else (75 if progress_pct >= 75 else (50 if progress_pct >= 50 else (25 if progress_pct >= 25 else 0)))
        remaining_cop = max(0.0, target_cop - current_cop)
        required_monthly = round(remaining_cop / months_left, 2) if months_left > 0 else remaining_cop
        is_behind = sim["final_balance_cop"] < target_cop * 0.98 and remaining_cop > 0

        evaluated.append(
            {
                **g,
                "target_cop": round(target_cop, 2),
                "current_in_goal_currency": from_cop(current_cop, g["currency"], fx),
                "remaining_cop": round(remaining_cop, 2),
                "remaining_brl": from_cop(remaining_cop, "BRL", fx),
                "remaining_usd": from_cop(remaining_cop, "USD", fx),
                "progress_pct": progress_pct,
                "milestone": milestone,
                "months_remaining": months_left,
                "projected_final_cop": sim["final_balance_cop"],
                "projected_net_interest_cop": sim["net_interest_cop"],
                "required_monthly_cop": required_monthly,
                "monthly_gap_cop": round(max(0.0, required_monthly - monthly_cop), 2),
                "is_behind": is_behind,
            }
        )
    return evaluated


def compute_couple_settlement(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    settlements: list[dict[str, Any]],
    month: str,
) -> dict[str, Any]:
    """Calcula reparto en pareja (Proporcional, 50/50, Personalizado), 3 cubetas y Money Date."""
    members = config.get("members", [])
    mem_a = next((m for m in members if m["id"] == "A"), {"id": "A", "name": "Cristian", "monthly_income": 5200000.0})
    mem_b = next((m for m in members if m["id"] == "B"), {"id": "B", "name": "Jenni", "monthly_income": 3400000.0})

    inc_a = float(mem_a.get("monthly_income", 0.0))
    inc_b = float(mem_b.get("monthly_income", 0.0))
    total_inc = inc_a + inc_b
    prop_a = (inc_a / total_inc) if total_inc > 0 else 0.5
    custom_a = min(0.95, max(0.05, float(config.get("custom_ratio_a", 0.60))))

    month_txs = [t for t in transactions if str(t.get("date", "")).startswith(month)]
    shared_expenses = [t for t in month_txs if t["type"] == "expense" and t["scope"] == "ours"]
    total_shared_cop = round(sum(float(t["amount_cop"]) for t in shared_expenses), 2)
    paid_a = round(sum(float(t["amount_cop"]) for t in shared_expenses if t["payer"] == "A"), 2)
    paid_b = round(sum(float(t["amount_cop"]) for t in shared_expenses if t["payer"] == "B"), 2)

    # Transferencias de conciliación ya ejecutadas este mes
    month_stl = [s for s in settlements if s.get("month") == month]
    settled_b_to_a = sum(float(s["amount_cop"]) for s in month_stl if s["from_member"] == "B" and s["to_member"] == "A")
    settled_a_to_b = sum(float(s["amount_cop"]) for s in month_stl if s["from_member"] == "A" and s["to_member"] == "B")

    def build_model(mode_key: str, label: str, ratio_a: float) -> dict[str, Any]:
        ratio_b = 1.0 - ratio_a
        exp_a = round(total_shared_cop * ratio_a, 2)
        exp_b = round(total_shared_cop * ratio_b, 2)
        raw_net_a = round(paid_a - exp_a, 2)
        net_a = round(raw_net_a - settled_b_to_a + settled_a_to_b, 2)
        if abs(net_a) < 1.0:
            net_a = 0.0
        if net_a > 0:
            debtor, creditor, transfer = "B", "A", net_a
            summary = f"{mem_b['name']} transfiere a {mem_a['name']} para saldar el mes"
        elif net_a < 0:
            debtor, creditor, transfer = "A", "B", abs(net_a)
            summary = f"{mem_a['name']} transfiere a {mem_b['name']} para saldar el mes"
        else:
            debtor, creditor, transfer = None, None, 0.0
            summary = "Mes saldado en $0 — cuentas 100% al día"
        return {
            "mode": mode_key,
            "label": label,
            "peso_a": round(ratio_a, 4),
            "peso_b": round(ratio_b, 4),
            "peso_a_pct": round(ratio_a * 100.0, 1),
            "peso_b_pct": round(ratio_b * 100.0, 1),
            "cuota_esperada_a": exp_a,
            "cuota_esperada_b": exp_b,
            "pagado_real_a": paid_a,
            "pagado_real_b": paid_b,
            "saldo_neto_sin_conciliar_a": raw_net_a,
            "saldo_neto_a": net_a,
            "debtor": debtor,
            "creditor": creditor,
            "transfer_cop": round(transfer, 2),
            "is_settled": transfer == 0.0,
            "summary": summary,
        }

    models = {
        "proportional": build_model("proportional", "Proporcional al ingreso (Recomendado)", prop_a),
        "50_50": build_model("50_50", "50 / 50 Clásico", 0.5),
        "custom": build_model("custom", f"Personalizado ({round(custom_a*100)}/{round((1-custom_a)*100)})", custom_a),
    }
    active_mode = config.get("couple_split_mode", "proportional")
    if active_mode not in models:
        active_mode = "proportional"

    # 3 cubetas: Mío / Tuyo / Nuestro (gastos + ahorro del mes)
    buckets_3 = {"mine": 0.0, "yours": 0.0, "ours": 0.0}
    for t in month_txs:
        if t["type"] in ("expense", "saving") and t["scope"] in buckets_3:
            buckets_3[t["scope"]] += float(t["amount_cop"])
    buckets_3 = {k: round(v, 2) for k, v in buckets_3.items()}

    threshold = float(config.get("shared_alert_threshold_cop", 300000.0))
    consensus_flagged = [
        {"id": t["id"], "title": t["title"], "date": t["date"], "amount_cop": t["amount_cop"], "payer": t["payer"]}
        for t in shared_expenses
        if float(t["amount_cop"]) >= threshold
    ]

    return {
        "month": month,
        "members": {"A": mem_a, "B": mem_b},
        "total_shared_expenses_cop": total_shared_cop,
        "shared_count": len(shared_expenses),
        "paid_real_a_cop": paid_a,
        "paid_real_b_cop": paid_b,
        "settled_this_month_cop": round(settled_b_to_a + settled_a_to_b, 2),
        "active_mode": active_mode,
        "active": models[active_mode],
        "models": models,
        "buckets_3": buckets_3,
        "shared_alert_threshold_cop": threshold,
        "consensus_flagged": consensus_flagged,
        "month_settlements": month_stl,
    }


def _resolve_active_profile(config: dict[str, Any], profile_override: str | None = None) -> str:
    """Resuelve el perfil activo ('A' Cristian o 'B' Jenni) con fallback seguro a 'A'."""
    raw = str(profile_override or config.get("active_profile") or "A").upper()
    return raw if raw in ("A", "B") else "A"


def compute_summary(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    goals: list[dict[str, Any]],
    month: str,
    mode_override: str | None = None,
    profile_override: str | None = None,
) -> dict[str, Any]:
    """Calcula KPIs ejecutivos, 50/30/20, Págate Primero, Safe-to-Spend y Hormiga."""
    mode = mode_override or config.get("mode", "pareja")
    active_profile = _resolve_active_profile(config, profile_override)
    fx = config.get("fx_rates", {"USD_COP": 3396.0, "BRL_COP": 596.5})
    rule = config.get("rule_split", {"needs": 50, "wants": 30, "savings": 20})

    month_txs = [t for t in transactions if str(t.get("date", "")).startswith(month)]
    if mode == "individual":
        scoped_txs = [t for t in month_txs if t.get("payer") == active_profile]
    else:
        scoped_txs = month_txs

    income_cop = round(sum(float(t["amount_cop"]) for t in scoped_txs if t["type"] == "income"), 2)
    needs_cop = round(sum(float(t["amount_cop"]) for t in scoped_txs if t["type"] == "expense" and t["bucket"] == "needs"), 2)
    wants_cop = round(sum(float(t["amount_cop"]) for t in scoped_txs if t["type"] == "expense" and t["bucket"] == "wants"), 2)
    savings_cop = round(sum(float(t["amount_cop"]) for t in scoped_txs if t["type"] == "saving"), 2)
    total_expenses_cop = round(needs_cop + wants_cop, 2)

    # Págate Primero: Dinero Libre Real = Ingresos - Fijos - Aporte Metas
    free_money_cop = round(income_cop - needs_cop - savings_cop, 2)
    net_balance_cop = round(income_cop - total_expenses_cop - savings_cop, 2)
    saving_rate_pct = round((savings_cop / income_cop * 100.0) if income_cop > 0 else 0.0, 1)

    try:
        y, m = [int(x) for x in month.split("-")[:2]]
        days_in_month = calendar.monthrange(y, m)[1]
    except Exception:
        days_in_month = 31
    day_now = min(days_in_month, max(1, int(config.get("current_day_of_month", 18))))
    days_remaining = max(1, days_in_month - day_now + 1)

    wants_budget_cop = round(income_cop * (float(rule.get("wants", 30)) / 100.0), 2)
    needs_budget_cop = round(income_cop * (float(rule.get("needs", 50)) / 100.0), 2)
    savings_budget_cop = round(income_cop * (float(rule.get("savings", 20)) / 100.0), 2)

    # Mes Limpio vs. Rollover mensual opcional
    rollover_enabled = bool(config.get("rollover_enabled", False))
    rollover_cop = 0.0
    if rollover_enabled:
        carry_cfg = config.get("rollover_carry_cop")
        prev_m = _previous_month(month)
        prev_txs = [t for t in transactions if str(t.get("date", "")).startswith(prev_m)]
        if mode == "individual":
            prev_txs = [t for t in prev_txs if t.get("payer") == active_profile]
        if carry_cfg is not None and float(carry_cfg) > 0 and float(carry_cfg) != 185000.0:
            rollover_cop = round(max(0.0, float(carry_cfg)), 2)
        elif prev_txs:
            p_inc = sum(float(t["amount_cop"]) for t in prev_txs if t["type"] == "income")
            p_exp = sum(float(t["amount_cop"]) for t in prev_txs if t["type"] == "expense")
            p_sav = sum(float(t["amount_cop"]) for t in prev_txs if t["type"] == "saving")
            rollover_cop = round(max(0.0, p_inc - p_exp - p_sav), 2)
        else:
            rollover_cop = round(max(0.0, float(carry_cfg if carry_cfg is not None else 185000.0)), 2)

    effective_wants_budget_cop = round(wants_budget_cop + rollover_cop, 2)
    safe_to_spend_daily_cop = round(max(0.0, effective_wants_budget_cop - wants_cop) / days_remaining, 2)

    # Fondo de emergencia: suma de metas con 'emergencia' en el nombre
    em_cop = sum(float(g["current_amount_cop"]) for g in goals if "emergencia" in str(g.get("name", "")).lower())
    essential_monthly = needs_cop if needs_cop > 0 else max(1.0, income_cop * 0.5)
    emergency_months = round(em_cop / essential_monthly, 2)

    # Detector de gastos hormiga
    ant_txs = [t for t in scoped_txs if t["type"] == "expense" and t.get("is_ant_expense")]
    ant_month_cop = round(sum(float(t["amount_cop"]) for t in ant_txs), 2)
    ant_annual_cop = round(ant_month_cop * 12.0, 2)
    ant_pct_income = round((ant_month_cop / income_cop * 100.0) if income_cop > 0 else 0.0, 1)
    ant_month_brl = from_cop(ant_month_cop, "BRL", fx)
    ant_annual_brl = from_cop(ant_annual_cop, "BRL", fx)

    needs_pct = round((needs_cop / income_cop * 100.0) if income_cop > 0 else 0.0, 1)
    wants_pct = round((wants_cop / income_cop * 100.0) if income_cop > 0 else 0.0, 1)
    savings_pct = round((savings_cop / income_cop * 100.0) if income_cop > 0 else 0.0, 1)

    # Burn rate del mes (gastos totales vs presupuesto de gastos fijos+deseos)
    expense_budget = max(1.0, needs_budget_cop + wants_budget_cop)
    spend_progress_pct = round((total_expenses_cop / expense_budget) * 100.0, 1)
    month_elapsed_pct = round((day_now / days_in_month) * 100.0, 1)

    return {
        "mode": mode,
        "active_profile": active_profile,
        "month": month,
        "day_of_month": day_now,
        "days_in_month": days_in_month,
        "days_remaining": days_remaining,
        "income_cop": income_cop,
        "needs_cop": needs_cop,
        "wants_cop": wants_cop,
        "savings_cop": savings_cop,
        "total_expenses_cop": total_expenses_cop,
        "free_money_cop": free_money_cop,
        "net_balance_cop": net_balance_cop,
        "saving_rate_pct": saving_rate_pct,
        "rollover_enabled": rollover_enabled,
        "rollover_cop": rollover_cop,
        "effective_wants_budget_cop": effective_wants_budget_cop,
        "safe_to_spend_daily_cop": safe_to_spend_daily_cop,
        "emergency_fund_cop": round(em_cop, 2),
        "emergency_months_coverage": emergency_months,
        "emergency_target_months": int(config.get("emergency_target_months", 6)),
        "saving_streak_weeks": int(config.get("saving_streak_weeks", 7)),
        "spend_progress_pct": spend_progress_pct,
        "month_elapsed_pct": month_elapsed_pct,
        "rule_split": {
            "target": rule,
            "actual_pct": {"needs": needs_pct, "wants": wants_pct, "savings": savings_pct},
            "budget_cop": {"needs": needs_budget_cop, "wants": wants_budget_cop, "savings": savings_budget_cop},
            "actual_cop": {"needs": needs_cop, "wants": wants_cop, "savings": savings_cop},
        },
        "ant_expenses": {
            "count": len(ant_txs),
            "month_cop": ant_month_cop,
            "annual_cop": ant_annual_cop,
            "pct_income": ant_pct_income,
            "month_brl": ant_month_brl,
            "annual_brl": ant_annual_brl,
            "threshold_cop": float(config.get("ant_expense_threshold_cop", 35000.0)),
        },
    }


def compute_alerts(
    config: dict[str, Any],
    summary: dict[str, Any],
    couple: dict[str, Any],
    evaluated_goals: list[dict[str, Any]],
    category_budgets: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Evalúa las 6 alertas deterministas del blueprint Finanzas 2027."""
    alerts: list[dict[str, Any]] = []
    actual_pct = summary["rule_split"]["actual_pct"]
    target_pct = summary["rule_split"]["target"]

    # 1. Desvío 50/30/20
    if actual_pct["wants"] > float(target_pct["wants"]) or actual_pct["needs"] > max(55.0, float(target_pct["needs"]) + 5.0):
        alerts.append({
            "id": "rule_deviation",
            "severity": "warning",
            "title": "Desvío en regla 50/30/20",
            "message": f"Necesidades en {actual_pct['needs']}% (tope 55%) y Deseos en {actual_pct['wants']}% (meta {target_pct['wants']}%).",
            "action": "Revisa gastos variables o ajusta tu preset en Ajustes.",
        })

    # 2. Burn rate acelerado
    if summary["spend_progress_pct"] > summary["month_elapsed_pct"] + 10.0:
        alerts.append({
            "id": "burn_rate",
            "severity": "danger",
            "title": "Ritmo de gasto acelerado (Burn Rate)",
            "message": f"Has ejecutado {summary['spend_progress_pct']}% del presupuesto de gasto con {summary['month_elapsed_pct']}% del mes transcurrido.",
            "action": f"Mantén tu Safe-to-Spend en ${summary['safe_to_spend_daily_cop']:,.0f} COP/día.",
        })

    # 3. Alerta Hormiga
    ant = summary["ant_expenses"]
    if ant["pct_income"] > 8.0 or ant["month_cop"] > 250000.0:
        alerts.append({
            "id": "ant_expenses",
            "severity": "warning",
            "title": "Alerta de Gastos Hormiga",
            "message": f"Sumas ${ant['month_cop']:,.0f} COP ({ant['pct_income']}%) en micro-gastos; al año equivalen a {ant['annual_brl']:,.0f} BRL para Brasil 2027.",
            "action": "Aplica un recorte del 40% en el simulador What-If.",
        })

    # 4. Meta atrasada 2027
    behind = [g for g in evaluated_goals if g["is_behind"]]
    if behind:
        g0 = behind[0]
        alerts.append({
            "id": "goal_behind",
            "severity": "warning",
            "title": f"Meta en riesgo: {g0['name']}",
            "message": f"Al ritmo actual faltarían ${max(0.0, g0['target_cop'] - g0['projected_final_cop']):,.0f} COP para {g0['target_date']}.",
            "action": f"Sube el aporte en +${g0['monthly_gap_cop']:,.0f} COP/mes o usa Págate Primero.",
        })

    # 5. Desbalance de pareja sin saldar
    active_c = couple["active"]
    if summary["mode"] == "pareja" and active_c["transfer_cop"] > float(config.get("shared_alert_threshold_cop", 300000.0)):
        alerts.append({
            "id": "couple_imbalance",
            "severity": "info",
            "title": "Desbalance de pareja pendiente de Money Date",
            "message": f"Diferencia de ${active_c['transfer_cop']:,.0f} COP ({active_c['summary']}).",
            "action": "Abre Centro de Pareja y usa 'Saldar Mes'.",
        })

    # 6. Recordatorio quincenal Págate Primero y Money Date
    day_now = summary["day_of_month"]
    if day_now in (1, 2, 14, 15, 16) or day_now >= 25:
        alerts.append({
            "id": "pay_yourself_first",
            "severity": "success",
            "title": "Ritual Quincenal: Págate Primero & Money Date",
            "message": f"Racha activa de {summary['saving_streak_weeks']} semanas. Separa el ahorro antes de gastar y revisa el balance común.",
            "action": "Ejecuta un aporte rápido desde Bolsillos y Metas 2027.",
        })
    else:
        alerts.append({
            "id": "pay_yourself_first",
            "severity": "info",
            "title": "Recordatorio Págate Primero (Quincenas 1 y 15)",
            "message": f"Dinero Libre Real del mes: ${summary['free_money_cop']:,.0f} COP · Próximo Money Date el día 28.",
            "action": "Mantén tu racha ética de ahorro semanal.",
        })

    # 7. Alertas preventivas de presupuesto por categoría (75% / 90% / 100%)
    if category_budgets:
        hot = [b for b in category_budgets if b.get("status") in ("warning", "critical", "exceeded")]
        if hot:
            top_b = hot[0]
            sev = "danger" if top_b["status"] in ("critical", "exceeded") else "warning"
            lbl = "Excedido (≥100%)" if top_b["status"] == "exceeded" else ("Crítico (≥90%)" if top_b["status"] == "critical" else "Preventivo (≥75%)")
            alerts.append({
                "id": "category_budget",
                "severity": sev,
                "title": f"Tope categoría {top_b['emoji']} {top_b['category']}: {lbl}",
                "message": f"Llevas ${top_b['spent_cop']:,.0f} de ${top_b['budget_cop']:,.0f} COP ({top_b['pct']}%). Te quedan ${top_b['remaining_cop']:,.0f} COP.",
                "action": "Revisa las barras por categoría en el Dashboard o ajusta el tope mensual.",
            })

    return alerts


def compute_cashflow_projection(
    config: dict[str, Any],
    summary: dict[str, Any],
    goals: list[dict[str, Any]],
    ant_reduction_pct: float = 0.0,
    extra_monthly_saving_cop: float = 0.0,
    income_delta_pct: float = 0.0,
    yield_ea: float = 9.75,
) -> dict[str, Any]:
    """Proyecta 12 meses de 2027 (Base vs What-If) con rendimiento neto Colombia (7% retención)."""
    fx = config.get("fx_rates", {"USD_COP": 3396.0, "BRL_COP": 596.5})
    base_income = summary["income_cop"] or 8600000.0
    base_needs = summary["needs_cop"]
    base_wants = summary["wants_cop"]
    base_saving = max(0.0, summary["savings_cop"])
    ant_month = summary["ant_expenses"]["month_cop"]

    ea_dec = max(0.0, float(yield_ea)) / 100.0
    monthly_rate = (1.0 + ea_dec) ** (1.0 / 12.0) - 1.0 if ea_dec > 0 else 0.0

    init_pool = sum(float(g.get("current_amount_cop", 0.0)) for g in goals)
    total_goals_target_cop = sum(to_cop(g["target_amount"], g["currency"], fx) for g in goals)

    ant_saved = ant_month * (min(100.0, max(0.0, float(ant_reduction_pct))) / 100.0)
    whatif_income = base_income * (1.0 + float(income_delta_pct) / 100.0)
    whatif_wants = max(0.0, base_wants - ant_saved)
    whatif_monthly_saving = base_saving + ant_saved + float(extra_monthly_saving_cop) + max(0.0, whatif_income - base_income) * 0.5

    acc_base = init_pool
    acc_whatif = init_pool
    months_data = []
    month_labels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]

    for idx in range(12):
        # Prima legal Colombia en junio y diciembre (50% salario mensual estimado en What-If y Base)
        prima_bonus = base_income * 0.5 if idx in (5, 11) else 0.0
        inc_m = base_income + prima_bonus
        inc_w = whatif_income + (whatif_income * 0.5 if idx in (5, 11) else 0.0)
        sav_b_m = base_saving + prima_bonus * 0.45
        sav_w_m = whatif_monthly_saving + (whatif_income * 0.5 * 0.55 if idx in (5, 11) else 0.0)

        int_b = acc_base * monthly_rate * (1.0 - WITHHOLDING_TAX_YIELD)
        int_w = acc_whatif * monthly_rate * (1.0 - WITHHOLDING_TAX_YIELD)
        acc_base += sav_b_m + int_b
        acc_whatif += sav_w_m + int_w

        months_data.append({
            "month": f"2027-{idx + 1:02d}",
            "label": month_labels[idx],
            "has_prima": idx in (5, 11),
            "income_base_cop": round(inc_m, 2),
            "expenses_base_cop": round(base_needs + base_wants, 2),
            "saving_base_cop": round(sav_b_m, 2),
            "acc_base_cop": round(acc_base, 2),
            "income_whatif_cop": round(inc_w, 2),
            "expenses_whatif_cop": round(base_needs + whatif_wants, 2),
            "saving_whatif_cop": round(sav_w_m, 2),
            "acc_whatif_cop": round(acc_whatif, 2),
        })

    extra_year_cop = round(acc_whatif - acc_base, 2)
    return {
        "year": 2027,
        "initial_savings_cop": round(init_pool, 2),
        "total_goals_target_cop": round(total_goals_target_cop, 2),
        "final_base_cop": round(acc_base, 2),
        "final_whatif_cop": round(acc_whatif, 2),
        "extra_year_cop": extra_year_cop,
        "extra_year_brl": from_cop(extra_year_cop, "BRL", fx),
        "extra_year_usd": from_cop(extra_year_cop, "USD", fx),
        "params": {
            "ant_reduction_pct": ant_reduction_pct,
            "extra_monthly_saving_cop": extra_monthly_saving_cop,
            "income_delta_pct": income_delta_pct,
            "yield_ea": yield_ea,
        },
        "months": months_data,
    }


def _previous_month(month: str) -> str:
    try:
        y, m = [int(x) for x in str(month).split("-")[:2]]
        if m == 1:
            return f"{y - 1:04d}-12"
        return f"{y:04d}-{m - 1:02d}"
    except Exception:
        return "2026-12"


def compute_category_budgets(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    month: str,
    mode_override: str | None = None,
    profile_override: str | None = None,
) -> list[dict[str, Any]]:
    """Calcula avance de presupuesto por categoría con alertas preventivas 75%/90%/100%."""
    mode = mode_override or config.get("mode", "pareja")
    active_profile = _resolve_active_profile(config, profile_override)
    budgets_cfg = config.get("category_budgets_cop") or {}
    month_txs = [t for t in transactions if str(t.get("date", "")).startswith(month) and t.get("type") == "expense"]
    if mode == "individual":
        month_txs = [t for t in month_txs if t.get("payer") == active_profile]

    spent_map: dict[str, float] = {}
    for t in month_txs:
        cat = str(t.get("category") or "General").strip() or "General"
        spent_map[cat] = round(spent_map.get(cat, 0.0) + float(t.get("amount_cop", 0.0)), 2)

    all_cats = list(dict.fromkeys(list(budgets_cfg.keys()) + list(spent_map.keys())))
    rows: list[dict[str, Any]] = []
    for cat in all_cats:
        budget_cop = round(float(budgets_cfg.get(cat, 0.0)), 2)
        spent_cop = round(float(spent_map.get(cat, 0.0)), 2)
        if budget_cop <= 0 and spent_cop <= 0:
            continue
        pct = round((spent_cop / budget_cop * 100.0), 1) if budget_cop > 0 else 0.0
        remaining_cop = round(max(0.0, budget_cop - spent_cop), 2) if budget_cop > 0 else 0.0
        over_cop = round(max(0.0, spent_cop - budget_cop), 2) if budget_cop > 0 else 0.0
        if budget_cop <= 0:
            status = "unbudgeted"
        elif pct >= 100.0:
            status = "exceeded"
        elif pct >= 90.0:
            status = "critical"
        elif pct >= 75.0:
            status = "warning"
        else:
            status = "ok"
        rows.append({
            "category": cat,
            "emoji": get_category_emoji(cat),
            "spent_cop": spent_cop,
            "budget_cop": budget_cop,
            "remaining_cop": remaining_cop,
            "over_cop": over_cop,
            "pct": pct,
            "status": status,
        })
    rows.sort(key=lambda r: (r["budget_cop"] > 0, r["pct"], r["spent_cop"]), reverse=True)
    return rows


def _infer_category_and_type(text_norm: str) -> tuple[str, str, str]:
    """Devuelve (tx_type, category, bucket) a partir del texto normalizado sin tildes."""
    if re.search(r"\b(quincena|salario|sueldo|nomina|ingreso|freelance|prima|me pagaron|pago cliente|bono)\b", text_norm):
        return "income", "Salario", "needs"
    if re.search(r"\b(ahorro|ahorre|bolsillo|pagate primero|inverti|meta brasil|aporte meta)\b", text_norm):
        if "brasil" in text_norm or "viaje" in text_norm:
            return "saving", "Meta Brasil 2027", "savings"
        if "emergencia" in text_norm:
            return "saving", "Fondo Emergencia", "savings"
        if "usd" in text_norm or "dolar" in text_norm:
            return "saving", "Reserva USD", "savings"
        return "saving", "Meta Brasil 2027", "savings"
    rules = [
        (r"\b(cafe|tinto|capuccino|capuchino|latte|juan valdez|starbucks|tostao|panaderia|croissant|cafeteria)\b", "Cafetería", "wants"),
        (r"\b(rappi|domicilio|domicilios|didi food|uber eats|ifood|delivery|envio)\b", "Domicilios", "wants"),
        (r"\b(helado|snack|snacks|dulce|palomitas|postre|galleta|empanada|mecato|bebida|gaseosa|cerveza|jugo|agua)\b", "Snacks", "wants"),
        (r"\b(almuerzo|cena|desayuno|restaurante|cine|salida|salidas|bar|pizza|hamburguesa|corrientazo|comida|sushi|tacos)\b", "Salidas", "wants"),
        (r"\b(mercado|supermercado|d1|ara|exito|jumbo|carulla|frutas|verduras|plaza|aseo|tienda)\b", "Mercado", "needs"),
        (r"\b(arriendo|alquiler|administracion|hipoteca|vivienda|apartamento)\b", "Vivienda", "needs"),
        (r"\b(luz|energia|gas|internet|servicios|celular|movil|claro|movistar|etb|tigo|factura)\b", "Servicios", "needs"),
        (r"\b(uber|taxi|transmilenio|metro|bus|gasolina|parqueadero|peaje|transporte|didi|indriver|pasaje)\b", "Transporte", "needs"),
        (r"\b(netflix|spotify|cloud|chatgpt|icloud|youtube|amazon|prime|suscripcion|software|app|plan)\b", "Suscripciones", "wants"),
        (r"\b(ropa|zapatos|peluqueria|barberia|gimnasio|gym|regalo|cuidado|belleza)\b", "Estilo de vida", "wants"),
        (r"\b(farmacia|drogueria|medico|salud|eps|odontologo|medicina|pastillas)\b", "Salud", "needs"),
    ]
    for pattern, cat, bucket in rules:
        if re.search(pattern, text_norm):
            return "expense", cat, bucket
    return "expense", "General", "wants"


def _parse_amount_and_currency(segment: str) -> tuple[float | None, str, str]:
    """Extrae (monto, moneda, segmento_sin_monto). Soporta COP, USD, BRL, 28.000, 18.5k, 2.5m."""
    cur = "COP"
    seg_norm = _strip_accents(segment)
    if re.search(r"(us\$|\busd\b|\bdolar(?:es)?\b)", seg_norm):
        cur = "USD"
    elif re.search(r"(r\$|\bbrl\b|\breal(?:es)?\b)", seg_norm):
        cur = "BRL"

    num_pattern = re.compile(r"(?i)(?:us\$|r\$|\$)?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(k|mil|m)?\b")
    matches = list(num_pattern.finditer(segment))
    if not matches:
        return None, cur, segment
    m = matches[-1]
    raw_num = m.group(1)
    suffix = (m.group(2) or "").lower()

    if suffix in ("k", "mil"):
        val = float(raw_num.replace(",", ".")) * 1000.0
    elif suffix == "m":
        val = float(raw_num.replace(",", ".")) * 1_000_000.0
    elif re.fullmatch(r"\d{1,3}(?:\.\d{3})+", raw_num) or re.fullmatch(r"\d{1,3}(?:,\d{3})+", raw_num):
        val = float(re.sub(r"[.,]", "", raw_num))
    else:
        val = float(raw_num.replace(",", "."))

    cleaned = (segment[: m.start()] + " " + segment[m.end() :]).strip()
    return round(val, 2), cur, cleaned


def parse_natural_transactions(
    text: str,
    config: dict[str, Any],
    default_date: str | None = None,
) -> list[dict[str, Any]]:
    """Parser natural multi-transacción inspirado en MonAi (voz/texto es-CO)."""
    raw = str(text or "").strip()
    if not raw:
        return []
    fx = config.get("fx_rates", {"USD_COP": 3396.0, "BRL_COP": 596.5})
    ant_th = float(config.get("ant_expense_threshold_cop", 35000.0))
    active_month = config.get("active_month", "2027-01")
    day = int(config.get("current_day_of_month", 18))
    tx_date = default_date or f"{active_month}-{day:02d}"

    # Detectar tags y ámbito globales al final de la frase
    global_norm = _strip_accents(raw)
    global_scope: str | None = None
    if re.search(r"\b(nuestro|nuestra|comun|compartido|compartida|pareja|ambos|juntos)\b", global_norm):
        global_scope = "ours"
    elif re.search(r"\b(tuyo|tuya)\b", global_norm):
        global_scope = "yours"
    elif re.search(r"\b(mio|mia|personal|propio)\b", global_norm):
        global_scope = "mine"

    # Dividir en múltiples segmentos por ';', salto de línea, ',' o ' y '/' e '/' más '
    chunks = re.split(r"(?:\s*[;\n]+\s*|\s*,\s+(?=[A-Za-zÁÉÍÓÚÑáéíóúñ$])|\s+(?:y|e|mas|más)\s+|\s+\+\s+)", raw)
    # Si un segmento no tiene monto pero tiene tags/scope globales, conservarlos como contexto global
    trailing_tags: list[str] = []
    valid_chunks: list[str] = []
    for ch in chunks:
        ch_s = ch.strip()
        if not ch_s:
            continue
        if re.search(r"\d", ch_s):
            valid_chunks.append(ch_s)
        else:
            trailing_tags.extend(normalize_tags(None, ch_s))
    if not valid_chunks:
        return []

    # Si solo el último segmento tiene hashtags y los anteriores no, propagar esos hashtags compartidos
    seg_tags_list = [normalize_tags(None, ch) for ch in valid_chunks]
    shared_tail_tags = list(dict.fromkeys(trailing_tags))
    if len(valid_chunks) > 1 and seg_tags_list[-1] and all(not st for st in seg_tags_list[:-1]):
        shared_tail_tags = list(dict.fromkeys(shared_tail_tags + seg_tags_list[-1]))

    results: list[dict[str, Any]] = []
    for idx, ch in enumerate(valid_chunks):
        tags = list(dict.fromkeys(seg_tags_list[idx] + shared_tail_tags))
        no_tags = re.sub(r"#[A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+", " ", ch)
        amount, currency, without_num = _parse_amount_and_currency(no_tags)
        if amount is None or amount <= 0:
            continue

        norm_seg = _strip_accents(without_num)
        if re.search(r"\b(nuestro|nuestra|comun|compartido|compartida|pareja|ambos|juntos)\b", norm_seg):
            scope = "ours"
        elif re.search(r"\b(tuyo|tuya)\b", norm_seg):
            scope = "yours"
        elif re.search(r"\b(mio|mia|personal|propio)\b", norm_seg):
            scope = "mine"
        elif global_scope:
            scope = global_scope
        else:
            active_prof = _resolve_active_profile(config)
            scope = "ours" if config.get("mode") == "pareja" else ("yours" if active_prof == "B" else "mine")

        default_payer = _resolve_active_profile(config) if config.get("mode") == "individual" else "A"
        if scope == "yours" or re.search(r"\b(pago b|pago pareja|pago jenni|jenni|ella pago|el pago)\b", norm_seg):
            payer = "B"
        elif scope == "mine" and re.search(r"\b(pago a|pago cristian|cristian)\b", norm_seg):
            payer = "A"
        elif re.search(r"\b(mio|mia|personal|propio)\b", norm_seg) and config.get("mode") == "pareja":
            payer = "A"
        else:
            payer = default_payer
        tx_type, category, bucket = _infer_category_and_type(norm_seg + " " + " ".join(tags))

        title_clean = re.sub(
            r"(?i)\b(usd|brl|cop|pesos|peso|dolares|dólares|dolar|dólar|reales|real|nuestro|nuestra|comun|común|compartido|compartida|pareja|ambos|juntos|mio|mío|mia|mía|personal|propio|tuyo|tuya|gaste|gasté|pague|pagué|compre|compré|fui al|fui a|me costo|me costó|costo|costó|por|de|en)\b",
            " ",
            without_num,
        )
        title_clean = re.sub(r"[\$:,;\-]+", " ", title_clean)
        title_clean = re.sub(r"\s+", " ", title_clean).strip()
        title = (title_clean[:1].upper() + title_clean[1:]) if title_clean else category

        amount_cop = to_cop(amount, currency, fx)
        is_ant = detect_ant_expense(tx_type, amount_cop, bucket, category, ant_th)
        results.append({
            "date": tx_date,
            "type": tx_type,
            "title": title,
            "amount": amount,
            "currency": currency,
            "amount_cop": amount_cop,
            "brl_equiv": from_cop(amount_cop, "BRL", fx),
            "category": category,
            "emoji": get_category_emoji(category),
            "bucket": "savings" if tx_type == "saving" else bucket,
            "scope": scope,
            "payer": payer,
            "is_ant_expense": is_ant,
            "recurring": False,
            "tags": tags,
            "notes": "Captura rápida natural",
        })
    return results


def apply_recurring_templates(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    month: str,
) -> list[dict[str, Any]]:
    """Genera transacciones recurrentes pendientes hasta current_day_of_month sin duplicar."""
    templates = config.get("recurring_templates") or []
    fx = config.get("fx_rates", {"USD_COP": 3396.0, "BRL_COP": 596.5})
    ant_th = float(config.get("ant_expense_threshold_cop", 35000.0))
    day_limit = int(config.get("current_day_of_month", 18))
    try:
        y, m = [int(x) for x in month.split("-")[:2]]
        max_day = calendar.monthrange(y, m)[1]
    except Exception:
        max_day = 28

    month_txs = [t for t in transactions if str(t.get("date", "")).startswith(month)]
    existing_ids = {t.get("id") for t in month_txs}
    existing_keys = {(str(t.get("title", "")).strip().lower(), t.get("type")) for t in month_txs}

    created: list[dict[str, Any]] = []
    for tpl in templates:
        if not tpl.get("active", True):
            continue
        tpl_day = min(max_day, max(1, int(tpl.get("day_of_month", 1))))
        if tpl_day > day_limit:
            continue
        rec_tx_id = f"tx_auto_{tpl.get('id', 'rec')}_{month.replace('-', '')}"
        key = (str(tpl.get("title", "")).strip().lower(), tpl.get("type", "expense"))
        if rec_tx_id in existing_ids or key in existing_keys:
            continue
        amount = float(tpl.get("amount", 0))
        if amount <= 0:
            continue
        currency = str(tpl.get("currency", "COP")).upper()
        amount_cop = to_cop(amount, currency, fx)
        tx_type = str(tpl.get("type", "expense"))
        category = str(tpl.get("category", "General"))
        bucket = "savings" if tx_type == "saving" else str(tpl.get("bucket", "needs"))
        created.append({
            "id": rec_tx_id,
            "date": f"{month}-{tpl_day:02d}",
            "type": tx_type,
            "title": str(tpl.get("title", "Recurrente")).strip(),
            "amount": round(amount, 2),
            "currency": currency,
            "amount_cop": amount_cop,
            "category": category,
            "bucket": bucket,
            "scope": str(tpl.get("scope", "ours")),
            "payer": str(tpl.get("payer", "A")),
            "is_ant_expense": detect_ant_expense(tx_type, amount_cop, bucket, category, ant_th),
            "recurring": True,
            "tags": normalize_tags(tpl.get("tags") or ["recurrente"]),
            "notes": f"Auto-agendado día {tpl_day} ({tpl.get('id', 'rec')})",
        })
        existing_ids.add(rec_tx_id)
        existing_keys.add(key)
    return created


def answer_finance_question(
    question: str,
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    goals: list[dict[str, Any]],
    settlements: list[dict[str, Any]],
    month: str,
    mode_override: str | None = None,
    profile_override: str | None = None,
) -> dict[str, Any]:
    """Motor determinista Preguntale a tus Finanzas sobre datos reales del mes y metas."""
    q_raw = str(question or "").strip()
    q = _strip_accents(q_raw)
    mode = mode_override or config.get("mode", "pareja")
    active_profile = _resolve_active_profile(config, profile_override)
    fx = config.get("fx_rates", {"USD_COP": 3396.0, "BRL_COP": 596.5})
    summary = compute_summary(config, transactions, goals, month, mode_override=mode, profile_override=active_profile)
    couple = compute_couple_settlement(config, transactions, settlements, month)
    eval_goals = evaluate_goals(goals, config, month)
    cat_budgets = compute_category_budgets(config, transactions, month, mode_override=mode, profile_override=active_profile)
    month_txs = [t for t in transactions if str(t.get("date", "")).startswith(month)]
    if mode == "individual":
        month_txs = [t for t in month_txs if t.get("payer") == active_profile]

    suggested = [
        "¿Cuánto llevo en gastos hormiga?",
        "¿Quién le debe a quién este mes?",
        "¿Cómo va el Viaje Brasil 2027?",
        "¿Cuánto puedo gastar hoy?",
        "¿Cuánto gasté con #nu?",
    ]
    highlights: list[str] = []

    hash_tags = normalize_tags(None, q_raw)
    if hash_tags:
        tag = hash_tags[0]
        matched = [t for t in month_txs if tag in normalize_tags(t.get("tags") or [])]
        total_tag = round(sum(float(t["amount_cop"]) for t in matched), 2)
        brl_tag = from_cop(total_tag, "BRL", fx)
        if matched:
            top_items = ", ".join(f"{t['title']} (${t['amount_cop']:,.0f})" for t in matched[:4])
            answer = (
                f"Con #{tag} registras {len(matched)} movimiento(s) en {month} por un total de "
                f"${total_tag:,.0f} COP (≈ R${brl_tag:,.1f} BRL). Principales: {top_items}."
            )
        else:
            answer = f"No encontré movimientos con #{tag} en {month}. Prueba con #nu, #bancolombia, #efectivo o #quincena."
        highlights = [f"Tag: #{tag}", f"Total: ${total_tag:,.0f} COP", f"Movimientos: {len(matched)}"]
        return {"question": q_raw, "answer": answer, "highlights": highlights, "suggested_questions": suggested, "engine": "local-deterministic"}

    if any(w in q for w in ("hormiga", "micro", "fuga", "cafe", "domicilio", "snack")):
        ant = summary["ant_expenses"]
        ant_list = sorted([t for t in month_txs if t.get("is_ant_expense")], key=lambda x: float(x["amount_cop"]), reverse=True)
        top_txt = ", ".join(f"{get_category_emoji(t['category'])} {t['title']} (${t['amount_cop']:,.0f})" for t in ant_list[:3])
        tail = f"Mayores fugas: {top_txt}." if top_txt else "¡Excelente control este mes!"
        answer = (
            f"En {month} acumulas {ant['count']} gastos hormiga por ${ant['month_cop']:,.0f} COP "
            f"({ant['pct_income']}% de tus ingresos). Anualizados son ${ant['annual_cop']:,.0f} COP "
            f"(≈ R${ant['annual_brl']:,.0f} BRL para tu Viaje Brasil 2027). {tail}"
        )
        highlights = [f"Mes: ${ant['month_cop']:,.0f} COP", f"Anual: ${ant['annual_cop']:,.0f} COP", f"Brasil 2027: R${ant['annual_brl']:,.0f} BRL"]
        return {"question": q_raw, "answer": answer, "highlights": highlights, "suggested_questions": suggested, "engine": "local-deterministic"}

    if any(w in q for w in ("pareja", "debe", "debo", "money date", "saldar", "nuestro", "proporcional", "50/50")):
        act = couple["active"]
        m_a = couple["members"]["A"]["name"]
        m_b = couple["members"]["B"]["name"]
        extra_tr = f" (${act['transfer_cop']:,.0f} COP)." if not act["is_settled"] else "."
        answer = (
            f"En modelo {act['label']} ({act['peso_a_pct']}% {m_a} / {act['peso_b_pct']}% {m_b}), "
            f"los gastos comunes ('Nuestro') suman ${couple['total_shared_expenses_cop']:,.0f} COP ({couple['shared_count']} gastos). "
            f"{m_a} pagó ${act['pagado_real_a']:,.0f} y {m_b} pagó ${act['pagado_real_b']:,.0f}. "
            f"Estado: {act['summary']}{extra_tr}"
        )
        highlights = [f"Común: ${couple['total_shared_expenses_cop']:,.0f} COP", f"Transferencia: ${act['transfer_cop']:,.0f} COP", f"Consenso ≥300k: {len(couple['consensus_flagged'])}"]
        return {"question": q_raw, "answer": answer, "highlights": highlights, "suggested_questions": suggested, "engine": "local-deterministic"}

    if any(w in q for w in ("brasil", "viaje", "meta", "metas", "bolsillo", "emergencia", "ahorr")):
        brasil = next((g for g in eval_goals if "brasil" in _strip_accents(g["name"])), None)
        parts = []
        if brasil:
            parts.append(
                f"🇧🇷 {brasil['name']}: llevas {brasil['progress_pct']}% (${brasil['current_amount_cop']:,.0f} COP / "
                f"R${brasil['current_in_goal_currency']:,.0f} de R${brasil['target_amount']:,.0f} BRL). "
                f"Faltan R${brasil['remaining_brl']:,.0f} BRL en {brasil['months_remaining']} meses."
            )
        parts.append(
            f"🛡️ Fondo de Emergencia: {summary['emergency_months_coverage']} meses de cobertura "
            f"(${summary['emergency_fund_cop']:,.0f} COP, meta {summary['emergency_target_months']}m). "
            f"Tasa de ahorro del mes: {summary['saving_rate_pct']}%."
        )
        highlights = [f"Ahorro mes: {summary['saving_rate_pct']}%", f"Emergencia: {summary['emergency_months_coverage']}m"]
        if brasil:
            highlights.append(f"Brasil 2027: {brasil['progress_pct']}%")
        return {"question": q_raw, "answer": " ".join(parts), "highlights": highlights, "suggested_questions": suggested, "engine": "local-deterministic"}

    if any(w in q for w in ("hoy", "puedo gastar", "safe", "libre", "disponible", "rollover", "50/30/20", "presupuesto")):
        rem_wants = max(0.0, summary["effective_wants_budget_cop"] - summary["wants_cop"])
        brl_rem = from_cop(rem_wants, "BRL", fx)
        roll_txt = f"Incluye +${summary['rollover_cop']:,.0f} COP de Rollover mensual." if summary["rollover_enabled"] else "Modo Mes Limpio activo (sin rollover)."
        answer = (
            f"Tu Safe-to-Spend diario es ${summary['safe_to_spend_daily_cop']:,.0f} COP/día "
            f"para los {summary['days_remaining']} días restantes. Te quedan ${rem_wants:,.0f} COP en Deseos "
            f"(≈ R${brl_rem:,.0f} BRL) y tu Dinero Libre Real post-fijos es ${summary['free_money_cop']:,.0f} COP. {roll_txt}"
        )
        highlights = [f"Hoy: ${summary['safe_to_spend_daily_cop']:,.0f} COP/día", f"Deseos rest.: ${rem_wants:,.0f} COP", f"Libre: ${summary['free_money_cop']:,.0f} COP"]
        return {"question": q_raw, "answer": answer, "highlights": highlights, "suggested_questions": suggested, "engine": "local-deterministic"}

    for b in cat_budgets:
        if _strip_accents(b["category"]) in q:
            if b["budget_cop"] > 0:
                b_tail = f" de un tope de ${b['budget_cop']:,.0f} COP ({b['pct']}%). Te quedan ${b['remaining_cop']:,.0f} COP."
            else:
                b_tail = " (sin tope asignado)."
            answer = f"{b['emoji']} {b['category']}: has gastado ${b['spent_cop']:,.0f} COP en {month}{b_tail}"
            highlights = [f"{b['emoji']} {b['category']}", f"Gastado: ${b['spent_cop']:,.0f} COP", f"Uso: {b['pct']}%"]
            return {"question": q_raw, "answer": answer, "highlights": highlights, "suggested_questions": suggested, "engine": "local-deterministic"}

    top_cat = cat_budgets[0] if cat_budgets else None
    top_txt = f"Tu categoría más presionada es {top_cat['emoji']} {top_cat['category']} ({top_cat['pct']}%)." if top_cat else ""
    profile_name = couple["members"].get(active_profile, {}).get("name", active_profile)
    scope_label = f"{mode} · {profile_name}" if mode == "individual" else mode
    answer = (
        f"Resumen {month} ({scope_label}): Ingresos ${summary['income_cop']:,.0f} COP, Gastos ${summary['total_expenses_cop']:,.0f} COP "
        f"y Ahorro ${summary['savings_cop']:,.0f} COP ({summary['saving_rate_pct']}%). "
        f"Safe-to-Spend: ${summary['safe_to_spend_daily_cop']:,.0f} COP/día. {top_txt}"
    )
    highlights = [f"Ahorro: {summary['saving_rate_pct']}%", f"Safe/día: ${summary['safe_to_spend_daily_cop']:,.0f} COP", f"Hormiga: ${summary['ant_expenses']['month_cop']:,.0f} COP"]
    return {"question": q_raw, "answer": answer, "highlights": highlights, "suggested_questions": suggested, "engine": "local-deterministic"}


def _month_sequence_back(ref_month: str, count: int) -> list[str]:
    """Devuelve lista cronológica de `count` meses terminando en `ref_month` (YYYY-MM)."""
    try:
        y, m = [int(x) for x in str(ref_month).split("-")[:2]]
    except Exception:
        y, m = 2027, 1
    months: list[str] = []
    for i in range(count - 1, -1, -1):
        total = (y * 12 + (m - 1)) - i
        ny, nm = divmod(total, 12)
        months.append(f"{ny:04d}-{nm + 1:02d}")
    return months


def _month_short_label(ym: str) -> str:
    labels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
    try:
        y, m = [int(x) for x in str(ym).split("-")[:2]]
        return f"{labels[m - 1]} {str(y)[-2:]}"
    except Exception:
        return str(ym)


def suggest_transaction_scope(
    title: str,
    category: str,
    tx_type: str,
    config: dict[str, Any],
    profile: str | None = None,
) -> dict[str, Any]:
    """Sugiere automáticamente si un movimiento es compartido ('ours') o individual ('mine'/'yours')."""
    active_prof = _resolve_active_profile(config, profile)
    personal_scope = "yours" if active_prof == "B" else "mine"
    text = _strip_accents(f"{title} {category}")

    shared_keywords = (
        "arriendo", "vivienda", "alquiler", "administracion", "servicios", "agua", "energia", "luz",
        "internet", "gas", "mercado", "supermercado", "super", "aseo", "hogar", "casa", "apartamento",
        "pareja", "juntos", "nuestro", "nuestra", "compartido", "compartida", "comun", "aniversario",
        "viaje brasil", "meta brasil", "emergencia", "familia", "renta"
    )
    personal_keywords = (
        "salario", "quincena", "nomina", "sueldo", "honorarios", "freelance", "bono",
        "transporte", "uber", "taxi", "bus", "metro", "gasolina", "cafe", "cafeteria", "snack",
        "gimnasio", "gym", "ropa", "zapatos", "peluqueria", "barberia", "personal", "propio",
        "mio", "mia", "tuyo", "tuya", "reserva usd", "escapada", "cuidado personal", "salud", "medico"
    )

    for kw in shared_keywords:
        if kw in text:
            return {
                "suggested_scope": "ours",
                "is_shared": True,
                "space_label": "En pareja (Compartido)",
                "reason": f"Detectado gasto/meta común ({kw})",
                "confidence": "alta",
            }
    for kw in personal_keywords:
        if kw in text:
            return {
                "suggested_scope": personal_scope,
                "is_shared": False,
                "space_label": "Mi espacio (Individual)",
                "reason": f"Detectado movimiento personal ({kw})",
                "confidence": "alta",
            }
    if tx_type == "income":
        return {
            "suggested_scope": personal_scope,
            "is_shared": False,
            "space_label": "Mi espacio (Individual)",
            "reason": "Los ingresos suelen registrarse en tu espacio personal",
            "confidence": "media",
        }
    default_shared = config.get("mode", "pareja") == "pareja"
    return {
        "suggested_scope": "ours" if default_shared else personal_scope,
        "is_shared": default_shared,
        "space_label": "En pareja (Compartido)" if default_shared else "Mi espacio (Individual)",
        "reason": "Basado en tu espacio activo actual",
        "confidence": "media",
    }


def evaluate_debts(debts: list[dict[str, Any]], config: dict[str, Any]) -> dict[str, Any]:
    """Evalúa deudas entre integrantes: valor pendiente, pagos realizados, estado y saldo neto."""
    members = {m["id"]: m["name"] for m in config.get("members", [])}
    name_a = members.get("A", "Cristian")
    name_b = members.get("B", "Jenni")

    items: list[dict[str, Any]] = []
    a_owes_b = 0.0
    b_owes_a = 0.0
    pending_count = 0

    for raw in debts or []:
        amount = round(float(raw.get("amount_cop", 0.0)), 2)
        pays = list(raw.get("payments") or [])
        paid = round(float(raw.get("paid_cop", sum(float(p.get("amount_cop", 0.0)) for p in pays))), 2)
        pending = round(max(0.0, amount - paid), 2)
        if pending <= 0.01:
            status = "pagada"
            pending = 0.0
        elif paid > 0:
            status = "parcial"
        else:
            status = "pendiente"
        if status != "pagada":
            pending_count += 1
            if raw.get("debtor") == "A" and raw.get("creditor") == "B":
                a_owes_b += pending
            elif raw.get("debtor") == "B" and raw.get("creditor") == "A":
                b_owes_a += pending
        pct = round(min(100.0, (paid / amount * 100.0) if amount > 0 else 100.0), 1)
        items.append({
            **raw,
            "debtor_name": members.get(raw.get("debtor"), raw.get("debtor", "A")),
            "creditor_name": members.get(raw.get("creditor"), raw.get("creditor", "B")),
            "amount_cop": amount,
            "paid_cop": paid,
            "pending_cop": pending,
            "progress_pct": pct,
            "status": status,
            "payments": pays,
        })

    net_diff = round(b_owes_a - a_owes_b, 2)
    if net_diff > 0:
        net_obj = {"debtor": "B", "creditor": "A", "net_cop": net_diff, "summary": f"{name_b} le debe {net_diff:,.0f} COP neto a {name_a}"}
    elif net_diff < 0:
        net_obj = {"debtor": "A", "creditor": "B", "net_cop": abs(net_diff), "summary": f"{name_a} le debe {abs(net_diff):,.0f} COP neto a {name_b}"}
    else:
        net_obj = {"debtor": None, "creditor": None, "net_cop": 0.0, "summary": "Sin deudas pendientes netas entre ambos"}

    return {
        "items": items,
        "pending_count": pending_count,
        "pending_total_cop": round(a_owes_b + b_owes_a, 2),
        "a_owes_b_cop": round(a_owes_b, 2),
        "b_owes_a_cop": round(b_owes_a, 2),
        "net_between_members": net_obj,
    }


def _group_expenses_by_category(txs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    totals: dict[str, float] = {}
    for t in txs:
        if t.get("type") == "expense":
            cat = str(t.get("category") or "General").strip()
            totals[cat] = totals.get(cat, 0.0) + float(t.get("amount_cop", 0.0))
    grand = sum(totals.values()) or 1.0
    rows = [
        {
            "category": cat,
            "emoji": get_category_emoji(cat),
            "amount_cop": round(val, 2),
            "pct": round((val / grand) * 100.0, 1),
        }
        for cat, val in totals.items()
    ]
    rows.sort(key=lambda r: r["amount_cop"], reverse=True)
    return rows


def compute_space_overview(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    evaluated_goals: list[dict[str, Any]],
    debts_eval: dict[str, Any],
    couple: dict[str, Any],
    month: str,
    active_profile: str,
) -> dict[str, Any]:
    """Construye vistas separadas y privadas para 'En pareja' y 'Mi espacio' en Nuestra Cuenta."""
    month_txs = [t for t in transactions if str(t.get("date", "")).startswith(month)]
    personal_scope = "yours" if active_profile == "B" else "mine"

    # --- Espacio En pareja (solo movimientos compartidos + ingresos globales de soporte) ---
    shared_txs = [t for t in month_txs if t.get("scope") == "ours"]
    shared_incomes = [t for t in shared_txs if t.get("type") == "income"]
    all_month_incomes = [t for t in month_txs if t.get("type") == "income"]
    shared_income_direct = round(sum(float(t["amount_cop"]) for t in shared_incomes), 2)
    couple_total_income = round(sum(float(t["amount_cop"]) for t in all_month_incomes), 2)
    shared_expenses = round(sum(float(t["amount_cop"]) for t in shared_txs if t.get("type") == "expense"), 2)
    shared_savings = round(sum(float(t["amount_cop"]) for t in shared_txs if t.get("type") == "saving"), 2)
    shared_available = round((shared_income_direct if shared_income_direct > 0 else couple_total_income) - shared_expenses - shared_savings, 2)
    shared_goals = [g for g in evaluated_goals if g.get("scope") == "ours"]

    # Resumen por integrante (sin revelar detalles privados del otro)
    members_summary = []
    for m in config.get("members", []):
        mid = m["id"]
        paid_shared = round(sum(float(t["amount_cop"]) for t in shared_txs if t.get("type") == "expense" and t.get("payer") == mid), 2)
        saved_shared = round(sum(float(t["amount_cop"]) for t in shared_txs if t.get("type") == "saving" and t.get("payer") == mid), 2)
        inc_shared = round(sum(float(t["amount_cop"]) for t in shared_txs if t.get("type") == "income" and t.get("payer") == mid), 2)
        exp_share = couple["active"]["cuota_esperada_a"] if mid == "A" else couple["active"]["cuota_esperada_b"]
        share_pct = couple["active"]["peso_a_pct"] if mid == "A" else couple["active"]["peso_b_pct"]
        owes_cop = debts_eval["a_owes_b_cop"] if mid == "A" else debts_eval["b_owes_a_cop"]
        members_summary.append({
            "id": mid,
            "name": m["name"],
            "monthly_income": float(m.get("monthly_income", 0.0)),
            "share_pct": share_pct,
            "paid_shared_cop": paid_shared,
            "expected_shared_cop": exp_share,
            "saved_shared_cop": saved_shared,
            "shared_income_cop": inc_shared,
            "owes_debts_cop": owes_cop,
        })

    # --- Mi espacio (estrictamente privado al perfil activo) ---
    private_txs = [t for t in month_txs if t.get("scope") == personal_scope and t.get("payer") == active_profile]
    # También incluir ingresos personales del perfil aunque vengan con scope personal
    my_income = round(sum(float(t["amount_cop"]) for t in private_txs if t.get("type") == "income"), 2)
    my_expenses = round(sum(float(t["amount_cop"]) for t in private_txs if t.get("type") == "expense"), 2)
    my_savings = round(sum(float(t["amount_cop"]) for t in private_txs if t.get("type") == "saving"), 2)
    my_shared_paid = round(sum(float(t["amount_cop"]) for t in shared_txs if t.get("type") in ("expense", "saving") and t.get("payer") == active_profile), 2)
    my_available = round(my_income - my_expenses - my_savings - my_shared_paid, 2)
    my_goals = [g for g in evaluated_goals if g.get("scope") == personal_scope]
    my_goals_saved_total = round(sum(float(g.get("current_amount_cop", 0.0)) for g in my_goals), 2)

    return {
        "couple_space": {
            "month": month,
            "available_cop": shared_available,
            "income_cop": shared_income_direct if shared_income_direct > 0 else couple_total_income,
            "shared_income_direct_cop": shared_income_direct,
            "household_income_cop": couple_total_income,
            "expenses_cop": shared_expenses,
            "savings_cop": shared_savings,
            "categories": _group_expenses_by_category(shared_txs),
            "members_summary": members_summary,
            "goals": shared_goals,
            "recent_transactions": shared_txs[:12],
        },
        "private_space": {
            "month": month,
            "profile": active_profile,
            "scope": personal_scope,
            "available_cop": my_available,
            "income_cop": my_income,
            "expenses_cop": my_expenses,
            "shared_contribution_cop": my_shared_paid,
            "savings_cop": my_savings,
            "total_personal_saved_cop": my_goals_saved_total,
            "categories": _group_expenses_by_category(private_txs),
            "goals": my_goals,
            "recent_transactions": private_txs[:15],
        },
    }


def compute_reports(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    goals: list[dict[str, Any]],
    debts: list[dict[str, Any]],
    settlements: list[dict[str, Any]],
    month: str,
    period: str = "1m",
    view_scope: str = "pareja",
    profile: str | None = None,
) -> dict[str, Any]:
    """Genera reportes de pareja o individuales para 1 mes, 3 meses o año completo (12m)."""
    active_prof = _resolve_active_profile(config, profile)
    personal_scope = "yours" if active_prof == "B" else "mine"
    p_map = {"1m": 1, "3m": 3, "12m": 12}
    n_months = p_map.get(str(period or "1m").lower(), 1)
    months_list = _month_sequence_back(month, n_months)
    months_set = set(months_list)

    period_txs = [t for t in transactions if str(t.get("date", ""))[:7] in months_set]
    eval_goals = evaluate_goals(goals, config, month)
    members_map = {m["id"]: m["name"] for m in config.get("members", [])}

    if view_scope == "individual":
        # Privado: solo movimientos del perfil activo (propios + su aporte compartido al resumen)
        scoped = [t for t in period_txs if t.get("scope") == personal_scope and t.get("payer") == active_prof]
        income_cop = round(sum(float(t["amount_cop"]) for t in scoped if t["type"] == "income"), 2)
        expenses_cop = round(sum(float(t["amount_cop"]) for t in scoped if t["type"] == "expense"), 2)
        savings_cop = round(sum(float(t["amount_cop"]) for t in scoped if t["type"] == "saving"), 2)
        saving_capacity_cop = round(max(0.0, income_cop - expenses_cop), 2)
        saving_capacity_pct = round((saving_capacity_cop / income_cop * 100.0) if income_cop > 0 else 0.0, 1)
        categories = _group_expenses_by_category(scoped)
        monthly_series = []
        for ym in months_list:
            mtx = [t for t in scoped if str(t.get("date", "")).startswith(ym)]
            m_inc = round(sum(float(t["amount_cop"]) for t in mtx if t["type"] == "income"), 2)
            m_exp = round(sum(float(t["amount_cop"]) for t in mtx if t["type"] == "expense"), 2)
            m_sav = round(sum(float(t["amount_cop"]) for t in mtx if t["type"] == "saving"), 2)
            monthly_series.append({
                "month": ym,
                "label": _month_short_label(ym),
                "income_cop": m_inc,
                "expenses_cop": m_exp,
                "savings_cop": m_sav,
                "net_cop": round(m_inc - m_exp, 2),
            })
        return {
            "view_scope": "individual",
            "profile": active_prof,
            "profile_name": members_map.get(active_prof, active_prof),
            "period": period,
            "months": months_list,
            "income_cop": income_cop,
            "expenses_cop": expenses_cop,
            "savings_cop": savings_cop,
            "saving_capacity_cop": saving_capacity_cop,
            "saving_capacity_pct": saving_capacity_pct,
            "categories": categories,
            "monthly_series": monthly_series,
            "goals": [g for g in eval_goals if g.get("scope") == personal_scope],
            "member_contributions": [],
        }

    # Reporte de pareja: ingresos del hogar/compartidos, gastos compartidos, ahorros compartidos y aportes A vs B
    shared_txs = [t for t in period_txs if t.get("scope") == "ours"]
    income_all = round(sum(float(t["amount_cop"]) for t in period_txs if t["type"] == "income"), 2)
    income_shared_direct = round(sum(float(t["amount_cop"]) for t in shared_txs if t["type"] == "income"), 2)
    income_cop = income_shared_direct if income_shared_direct > 0 else income_all
    expenses_cop = round(sum(float(t["amount_cop"]) for t in shared_txs if t["type"] == "expense"), 2)
    savings_cop = round(sum(float(t["amount_cop"]) for t in shared_txs if t["type"] == "saving"), 2)
    period_saving_cop = round(savings_cop + max(0.0, income_cop - expenses_cop - savings_cop), 2)
    categories = _group_expenses_by_category(shared_txs)

    monthly_series = []
    for ym in months_list:
        m_all = [t for t in period_txs if str(t.get("date", "")).startswith(ym)]
        m_sh = [t for t in shared_txs if str(t.get("date", "")).startswith(ym)]
        m_inc_sh = round(sum(float(t["amount_cop"]) for t in m_sh if t["type"] == "income"), 2)
        m_inc = m_inc_sh if m_inc_sh > 0 else round(sum(float(t["amount_cop"]) for t in m_all if t["type"] == "income"), 2)
        m_exp = round(sum(float(t["amount_cop"]) for t in m_sh if t["type"] == "expense"), 2)
        m_sav = round(sum(float(t["amount_cop"]) for t in m_sh if t["type"] == "saving"), 2)
        monthly_series.append({
            "month": ym,
            "label": _month_short_label(ym),
            "income_cop": m_inc,
            "expenses_cop": m_exp,
            "savings_cop": m_sav,
            "net_cop": round(m_inc - m_exp, 2),
        })

    contrib_a = round(sum(float(t["amount_cop"]) for t in shared_txs if t["type"] in ("expense", "saving") and t.get("payer") == "A"), 2)
    contrib_b = round(sum(float(t["amount_cop"]) for t in shared_txs if t["type"] in ("expense", "saving") and t.get("payer") == "B"), 2)
    contrib_total = (contrib_a + contrib_b) or 1.0
    member_contributions = [
        {"id": "A", "name": members_map.get("A", "Cristian"), "amount_cop": contrib_a, "pct": round(contrib_a / contrib_total * 100.0, 1)},
        {"id": "B", "name": members_map.get("B", "Jenni"), "amount_cop": contrib_b, "pct": round(contrib_b / contrib_total * 100.0, 1)},
    ]

    return {
        "view_scope": "pareja",
        "period": period,
        "months": months_list,
        "income_cop": income_cop,
        "expenses_cop": expenses_cop,
        "savings_cop": savings_cop,
        "period_saving_cop": period_saving_cop,
        "categories": categories,
        "monthly_series": monthly_series,
        "member_contributions": member_contributions,
        "goals": [g for g in eval_goals if g.get("scope") == "ours"],
        "debts_summary": evaluate_debts(debts, config),
    }


def compute_calendar_data(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    month: str,
    mode: str = "pareja",
    profile: str | None = None,
) -> dict[str, Any]:
    """Construye datos del calendario mensual respetando la privacidad de cada integrante."""
    active_prof = _resolve_active_profile(config, profile)
    personal_scope = "yours" if active_prof == "B" else "mine"
    try:
        y, m = [int(x) for x in str(month).split("-")[:2]]
    except Exception:
        y, m = 2027, 1
    first_wd, days_in_month = calendar.monthrange(y, m)  # 0=Lunes .. 6=Domingo

    month_txs = [t for t in transactions if str(t.get("date", "")).startswith(f"{y:04d}-{m:02d}")]
    if mode == "individual":
        visible_txs = [t for t in month_txs if t.get("scope") == personal_scope and t.get("payer") == active_prof]
    else:
        visible_txs = [t for t in month_txs if t.get("scope") == "ours"]

    days_map: dict[str, dict[str, Any]] = {}
    for d in range(1, days_in_month + 1):
        ds = f"{y:04d}-{m:02d}-{d:02d}"
        day_items = [t for t in visible_txs if str(t.get("date", "")) == ds]
        days_map[ds] = {
            "date": ds,
            "day": d,
            "income_cop": round(sum(float(t["amount_cop"]) for t in day_items if t["type"] == "income"), 2),
            "expense_cop": round(sum(float(t["amount_cop"]) for t in day_items if t["type"] == "expense"), 2),
            "saving_cop": round(sum(float(t["amount_cop"]) for t in day_items if t["type"] == "saving"), 2),
            "count": len(day_items),
            "items": day_items,
        }

    return {
        "month": f"{y:04d}-{m:02d}",
        "year": y,
        "month_num": m,
        "first_weekday": first_wd,
        "days_in_month": days_in_month,
        "mode": mode,
        "profile": active_prof,
        "days": days_map,
    }


def build_couple_sync_package(
    config: dict[str, Any],
    transactions: list[dict[str, Any]],
    month: str | None = None,
    debts: list[dict[str, Any]] | None = None,
    goals: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Empaqueta únicamente datos compartidos ('ours' + deudas entre ambos) preservando la privacidad individual."""
    ours = [t for t in transactions if t.get("scope") == "ours" and (not month or str(t.get("date", "")).startswith(month))]
    shared_goals = [g for g in (goals or []) if g.get("scope") == "ours"]
    return {
        "schema": "nuestra_cuenta_sync_v2",
        "month": month or config.get("active_month", "2027-01"),
        "exported_at": date.today().isoformat(),
        "members": [{"id": m["id"], "name": m["name"]} for m in config.get("members", [])],
        "transactions": ours,
        "debts": list(debts or []),
        "goals": shared_goals,
    }


def merge_couple_sync_package(
    existing_txs: list[dict[str, Any]],
    pkg: dict[str, Any],
    config: dict[str, Any],
) -> dict[str, Any]:
    """Fusiona movimientos 'ours' deduplicados preservando intactos los gastos privados (mine/yours)."""
    incoming = pkg.get("transactions") if isinstance(pkg, dict) else []
    if not isinstance(incoming, list):
        incoming = []
    fx = config.get("fx_rates", {"USD_COP": 3396.0, "BRL_COP": 596.5})
    ant_th = float(config.get("ant_expense_threshold_cop", 35000.0))

    existing_ids = {t["id"] for t in existing_txs}
    existing_sigs = {
        (str(t.get("date")), str(t.get("title", "")).strip().lower(), round(float(t.get("amount", 0)), 2), str(t.get("payer")))
        for t in existing_txs
    }
    added: list[dict[str, Any]] = []
    skipped = 0
    for raw in incoming:
        if str(raw.get("scope")) != "ours":
            skipped += 1
            continue
        sig = (str(raw.get("date")), str(raw.get("title", "")).strip().lower(), round(float(raw.get("amount", 0)), 2), str(raw.get("payer", "A")))
        if raw.get("id") in existing_ids or sig in existing_sigs:
            skipped += 1
            continue
        currency = str(raw.get("currency", "COP")).upper()
        amount = round(float(raw.get("amount", 0)), 2)
        if amount <= 0:
            skipped += 1
            continue
        amount_cop = to_cop(amount, currency, fx)
        tx_type = str(raw.get("type", "expense"))
        bucket = "savings" if tx_type == "saving" else str(raw.get("bucket", "needs"))
        category = str(raw.get("category", "General")).strip() or "General"
        norm = {
            "id": str(raw.get("id") or f"tx_sync_{len(added) + 1}"),
            "date": str(raw.get("date", date.today().isoformat())),
            "type": tx_type,
            "title": str(raw.get("title", "Gasto común")).strip(),
            "amount": amount,
            "currency": currency,
            "amount_cop": amount_cop,
            "category": category,
            "bucket": bucket,
            "scope": "ours",
            "payer": str(raw.get("payer", "B")) if str(raw.get("payer")) in ("A", "B") else "B",
            "is_ant_expense": detect_ant_expense(tx_type, amount_cop, bucket, category, ant_th),
            "recurring": bool(raw.get("recurring", False)),
            "tags": normalize_tags(raw.get("tags") or ["sync"]),
            "notes": str(raw.get("notes", "Importado por Sync Pareja")).strip(),
        }
        added.append(norm)
        existing_ids.add(norm["id"])
        existing_sigs.add(sig)
    return {"added": added, "added_count": len(added), "skipped_count": skipped}
