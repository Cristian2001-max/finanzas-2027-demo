"""Datos demo realistas para Colombia 2027 (Individual y En Pareja)."""

from __future__ import annotations

from copy import deepcopy
from typing import Any


DEFAULT_CONFIG: dict[str, Any] = {
    "mode": "pareja",
    "active_profile": "A",
    "active_month": "2027-01",
    "current_day_of_month": 18,
    "display_currency": "COP",
    "fx_rates": {
        "USD_COP": 3396.0,
        "BRL_COP": 596.5,
    },
    "rule_preset": "estandar",
    "rule_split": {"needs": 50, "wants": 30, "savings": 20},
    "couple_split_mode": "proportional",
    "custom_ratio_a": 0.60,
    "shared_alert_threshold_cop": 300000.0,
    "ant_expense_threshold_cop": 35000.0,
    "emergency_target_months": 6,
    "saving_streak_weeks": 7,
    "theme": "nuestra-cuenta",
    "privacy_pins": {"A": "", "B": ""},
    "remote_sync_url": "",
    "rollover_enabled": False,
    "rollover_carry_cop": 185000.0,
    "category_budgets_cop": {
        "Vivienda": 1900000.0,
        "Servicios": 450000.0,
        "Mercado": 1200000.0,
        "Transporte": 550000.0,
        "Salidas": 400000.0,
        "Cafetería": 50000.0,
        "Domicilios": 80000.0,
        "Snacks": 75000.0,
        "Suscripciones": 120000.0,
        "Estilo de vida": 350000.0,
    },
    "recurring_templates": [
        {
            "id": "rec_quincena_1", "day_of_month": 1, "type": "income", "title": "Quincena 1 Cristian",
            "amount": 2600000, "currency": "COP", "category": "Salario", "bucket": "needs",
            "scope": "mine", "payer": "A", "tags": ["quincena", "bancolombia"], "active": True,
        },
        {
            "id": "rec_arriendo", "day_of_month": 2, "type": "expense", "title": "Arriendo apartamento",
            "amount": 1850000, "currency": "COP", "category": "Vivienda", "bucket": "needs",
            "scope": "ours", "payer": "A", "tags": ["bancolombia", "hogar"], "active": True,
        },
        {
            "id": "rec_brasil", "day_of_month": 2, "type": "saving", "title": "Págate Primero: Viaje Brasil 2027",
            "amount": 950000, "currency": "COP", "category": "Meta Brasil 2027", "bucket": "savings",
            "scope": "ours", "payer": "A", "tags": ["nu", "brasil2027"], "active": True,
        },
        {
            "id": "rec_cloud_20", "day_of_month": 20, "type": "expense", "title": "Plan Streaming & Música Pareja",
            "amount": 42000, "currency": "COP", "category": "Suscripciones", "bucket": "wants",
            "scope": "ours", "payer": "A", "tags": ["nu", "suscripcion"], "active": True,
        },
    ],
    "members": [
        {"id": "A", "name": "Cristian", "monthly_income": 5200000.0, "color": "#38bdf8"},
        {"id": "B", "name": "Jenni", "monthly_income": 3400000.0, "color": "#a78bfa"},
    ],
}


DEFAULT_TRANSACTIONS: list[dict[str, Any]] = [
    {
        "id": "tx_inc_a1", "date": "2027-01-01", "type": "income", "title": "Quincena 1 Cristian",
        "amount": 2600000, "currency": "COP", "amount_cop": 2600000, "category": "Salario",
        "bucket": "needs", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena", "bancolombia"], "notes": "Ingreso quincenal neto día 1"
    },
    {
        "id": "tx_inc_a2", "date": "2027-01-15", "type": "income", "title": "Quincena 2 Cristian",
        "amount": 2600000, "currency": "COP", "amount_cop": 2600000, "category": "Salario",
        "bucket": "needs", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena", "bancolombia"], "notes": "Ingreso quincenal neto día 15"
    },
    {
        "id": "tx_inc_b1", "date": "2027-01-01", "type": "income", "title": "Quincena 1 Jenni",
        "amount": 1700000, "currency": "COP", "amount_cop": 1700000, "category": "Salario",
        "bucket": "needs", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena", "bancolombia"], "notes": "Ingreso quincenal día 1"
    },
    {
        "id": "tx_inc_b2", "date": "2027-01-15", "type": "income", "title": "Quincena 2 Jenni",
        "amount": 1700000, "currency": "COP", "amount_cop": 1700000, "category": "Salario",
        "bucket": "needs", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena", "bancolombia"], "notes": "Ingreso quincenal día 15"
    },
    {
        "id": "tx_exp_01", "date": "2027-01-02", "type": "expense", "title": "Arriendo apartamento",
        "amount": 1850000, "currency": "COP", "amount_cop": 1850000, "category": "Vivienda",
        "bucket": "needs", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["bancolombia", "hogar"], "notes": "Pago mensual administración incluida"
    },
    {
        "id": "tx_exp_02", "date": "2027-01-04", "type": "expense", "title": "Servicios públicos e internet",
        "amount": 420000, "currency": "COP", "amount_cop": 420000, "category": "Servicios",
        "bucket": "needs", "scope": "ours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["bancolombia", "hogar"], "notes": "Energía, agua, gas y fibra óptica"
    },
    {
        "id": "tx_exp_03", "date": "2027-01-05", "type": "expense", "title": "Mercado quincenal hogar",
        "amount": 680000, "currency": "COP", "amount_cop": 680000, "category": "Mercado",
        "bucket": "needs", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["nu", "hogar"], "notes": "Supermercado y plaza"
    },
    {
        "id": "tx_exp_04", "date": "2027-01-10", "type": "expense", "title": "Mercado reposición",
        "amount": 390000, "currency": "COP", "amount_cop": 390000, "category": "Mercado",
        "bucket": "needs", "scope": "ours", "payer": "B", "is_ant_expense": False, "recurring": False,
        "tags": ["efectivo", "hogar"], "notes": "Frutas, proteínas y aseo"
    },
    {
        "id": "tx_exp_05", "date": "2027-01-06", "type": "expense", "title": "Transporte y gasolina",
        "amount": 290000, "currency": "COP", "amount_cop": 290000, "category": "Transporte",
        "bucket": "needs", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["nu"], "notes": "Movilidad laboral mensual"
    },
    {
        "id": "tx_exp_06", "date": "2027-01-07", "type": "expense", "title": "Plan móvil y transporte Jenni",
        "amount": 210000, "currency": "COP", "amount_cop": 210000, "category": "Transporte",
        "bucket": "needs", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["bancolombia"], "notes": "Plan celular y transporte"
    },
    {
        "id": "tx_exp_07", "date": "2027-01-11", "type": "expense", "title": "Cena aniversario y cine",
        "amount": 340000, "currency": "COP", "amount_cop": 340000, "category": "Salidas",
        "bucket": "wants", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": False,
        "tags": ["nu", "pareja"], "notes": "Supera umbral de consenso de $300k"
    },
    {
        "id": "tx_exp_08", "date": "2027-01-12", "type": "expense", "title": "Suscripción Cloud y Software",
        "amount": 22, "currency": "USD", "amount_cop": 74712, "category": "Suscripciones",
        "bucket": "wants", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["nu", "usd"], "notes": "Cobro en USD convertido a tasa 3.396"
    },
    {
        "id": "tx_exp_09", "date": "2027-01-14", "type": "expense", "title": "Ropa y cuidado personal",
        "amount": 240000, "currency": "COP", "amount_cop": 240000, "category": "Estilo de vida",
        "bucket": "wants", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": False,
        "tags": ["bancolombia"], "notes": "Cubeta personal Tuyo"
    },
    {
        "id": "tx_ant_01", "date": "2027-01-03", "type": "expense", "title": "Café de especialidad",
        "amount": 18000, "currency": "COP", "amount_cop": 18000, "category": "Cafetería",
        "bucket": "wants", "scope": "mine", "payer": "A", "is_ant_expense": True, "recurring": False,
        "tags": ["efectivo"], "notes": "Gasto hormiga"
    },
    {
        "id": "tx_ant_02", "date": "2027-01-06", "type": "expense", "title": "Domicilio almuerzo rápido",
        "amount": 32000, "currency": "COP", "amount_cop": 32000, "category": "Domicilios",
        "bucket": "wants", "scope": "mine", "payer": "A", "is_ant_expense": True, "recurring": False,
        "tags": ["nu", "rappi"], "notes": "Incluye tarifa de envío"
    },
    {
        "id": "tx_ant_03", "date": "2027-01-09", "type": "expense", "title": "Helado y snacks tarde",
        "amount": 28000, "currency": "COP", "amount_cop": 28000, "category": "Snacks",
        "bucket": "wants", "scope": "ours", "payer": "B", "is_ant_expense": True, "recurring": False,
        "tags": ["efectivo", "pareja"], "notes": "Salida corta fin de semana"
    },
    {
        "id": "tx_ant_04", "date": "2027-01-13", "type": "expense", "title": "Café + panadería oficina",
        "amount": 21000, "currency": "COP", "amount_cop": 21000, "category": "Cafetería",
        "bucket": "wants", "scope": "mine", "payer": "A", "is_ant_expense": True, "recurring": False,
        "tags": ["efectivo"], "notes": "Gasto hormiga"
    },
    {
        "id": "tx_ant_05", "date": "2027-01-16", "type": "expense", "title": "Domicilio hamburguesas noche",
        "amount": 34000, "currency": "COP", "amount_cop": 34000, "category": "Domicilios",
        "bucket": "wants", "scope": "mine", "payer": "A", "is_ant_expense": True, "recurring": False,
        "tags": ["nu", "rappi"], "notes": "App de domicilios"
    },
    {
        "id": "tx_ant_06", "date": "2027-01-17", "type": "expense", "title": "Bebidas y snack cine",
        "amount": 30000, "currency": "COP", "amount_cop": 30000, "category": "Snacks",
        "bucket": "wants", "scope": "yours", "payer": "B", "is_ant_expense": True, "recurring": False,
        "tags": ["efectivo"], "notes": "Gasto hormiga"
    },
    {
        "id": "tx_sav_01", "date": "2027-01-02", "type": "saving", "title": "Págate Primero: Viaje Brasil 2027",
        "amount": 950000, "currency": "COP", "amount_cop": 950000, "category": "Meta Brasil 2027",
        "bucket": "savings", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["nu", "brasil2027", "quincena"], "notes": "Separado apenas llegó quincena 1"
    },
    {
        "id": "tx_sav_02", "date": "2027-01-02", "type": "saving", "title": "Págate Primero: Fondo Emergencia",
        "amount": 600000, "currency": "COP", "amount_cop": 600000, "category": "Fondo Emergencia",
        "bucket": "savings", "scope": "ours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["pibank", "quincena"], "notes": "Cuenta alto rendimiento Pibank 11% E.A."
    },
    {
        "id": "tx_sav_03", "date": "2027-01-15", "type": "saving", "title": "Págate Primero: Reserva USD",
        "amount": 120, "currency": "USD", "amount_cop": 407520, "category": "Reserva USD",
        "bucket": "savings", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["usd", "quincena"], "notes": "Ahorro individual en dólares"
    },
    # Histórico breve 2026-12 y 2026-11 para reportes de 3 meses y año completo
    {
        "id": "tx_2612_inc_a", "date": "2026-12-01", "type": "income", "title": "Salario diciembre Cristian",
        "amount": 5200000, "currency": "COP", "amount_cop": 5200000, "category": "Salario",
        "bucket": "needs", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena", "bancolombia"], "notes": "Ingreso mensual diciembre"
    },
    {
        "id": "tx_2612_inc_b", "date": "2026-12-01", "type": "income", "title": "Salario diciembre Jenni",
        "amount": 3400000, "currency": "COP", "amount_cop": 3400000, "category": "Salario",
        "bucket": "needs", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena", "bancolombia"], "notes": "Ingreso mensual diciembre"
    },
    {
        "id": "tx_2612_arr", "date": "2026-12-02", "type": "expense", "title": "Arriendo diciembre",
        "amount": 1850000, "currency": "COP", "amount_cop": 1850000, "category": "Vivienda",
        "bucket": "needs", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["hogar"], "notes": "Arriendo hogar"
    },
    {
        "id": "tx_2612_mer", "date": "2026-12-08", "type": "expense", "title": "Mercado diciembre",
        "amount": 980000, "currency": "COP", "amount_cop": 980000, "category": "Mercado",
        "bucket": "needs", "scope": "ours", "payer": "B", "is_ant_expense": False, "recurring": False,
        "tags": ["hogar"], "notes": "Mercado compartido"
    },
    {
        "id": "tx_2612_serv", "date": "2026-12-10", "type": "expense", "title": "Servicios públicos diciembre",
        "amount": 410000, "currency": "COP", "amount_cop": 410000, "category": "Servicios",
        "bucket": "needs", "scope": "ours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["hogar"], "notes": "Agua, energía e internet"
    },
    {
        "id": "tx_2612_sal", "date": "2026-12-20", "type": "expense", "title": "Cena navideña en pareja",
        "amount": 290000, "currency": "COP", "amount_cop": 290000, "category": "Salidas",
        "bucket": "wants", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": False,
        "tags": ["pareja"], "notes": "Celebración fin de año"
    },
    {
        "id": "tx_2612_per_a", "date": "2026-12-14", "type": "expense", "title": "Transporte y regalos personales",
        "amount": 480000, "currency": "COP", "amount_cop": 480000, "category": "Transporte",
        "bucket": "needs", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": False,
        "tags": ["nu"], "notes": "Gasto personal Cristian"
    },
    {
        "id": "tx_2612_per_b", "date": "2026-12-16", "type": "expense", "title": "Cuidado personal y ropa",
        "amount": 320000, "currency": "COP", "amount_cop": 320000, "category": "Estilo de vida",
        "bucket": "wants", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": False,
        "tags": ["bancolombia"], "notes": "Gasto personal Jenni"
    },
    {
        "id": "tx_2612_sav", "date": "2026-12-05", "type": "saving", "title": "Ahorro Viaje Brasil diciembre",
        "amount": 900000, "currency": "COP", "amount_cop": 900000, "category": "Meta Brasil 2027",
        "bucket": "savings", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["brasil2027"], "notes": "Aporte mensual meta compartida"
    },
    {
        "id": "tx_2611_inc_a", "date": "2026-11-01", "type": "income", "title": "Salario noviembre Cristian",
        "amount": 5200000, "currency": "COP", "amount_cop": 5200000, "category": "Salario",
        "bucket": "needs", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena"], "notes": "Ingreso mensual noviembre"
    },
    {
        "id": "tx_2611_inc_b", "date": "2026-11-01", "type": "income", "title": "Salario noviembre Jenni",
        "amount": 3400000, "currency": "COP", "amount_cop": 3400000, "category": "Salario",
        "bucket": "needs", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["quincena"], "notes": "Ingreso mensual noviembre"
    },
    {
        "id": "tx_2611_arr", "date": "2026-11-02", "type": "expense", "title": "Arriendo noviembre",
        "amount": 1850000, "currency": "COP", "amount_cop": 1850000, "category": "Vivienda",
        "bucket": "needs", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["hogar"], "notes": "Arriendo hogar"
    },
    {
        "id": "tx_2611_mer", "date": "2026-11-09", "type": "expense", "title": "Mercado noviembre",
        "amount": 920000, "currency": "COP", "amount_cop": 920000, "category": "Mercado",
        "bucket": "needs", "scope": "ours", "payer": "B", "is_ant_expense": False, "recurring": False,
        "tags": ["hogar"], "notes": "Mercado hogar"
    },
    {
        "id": "tx_2611_serv", "date": "2026-11-11", "type": "expense", "title": "Servicios públicos noviembre",
        "amount": 395000, "currency": "COP", "amount_cop": 395000, "category": "Servicios",
        "bucket": "needs", "scope": "ours", "payer": "B", "is_ant_expense": False, "recurring": True,
        "tags": ["hogar"], "notes": "Servicios del apartamento"
    },
    {
        "id": "tx_2611_per_a", "date": "2026-11-15", "type": "expense", "title": "Transporte y cafetería noviembre",
        "amount": 360000, "currency": "COP", "amount_cop": 360000, "category": "Transporte",
        "bucket": "needs", "scope": "mine", "payer": "A", "is_ant_expense": False, "recurring": False,
        "tags": ["nu"], "notes": "Gasto personal Cristian"
    },
    {
        "id": "tx_2611_per_b", "date": "2026-11-18", "type": "expense", "title": "Transporte y bienestar Jenni",
        "amount": 295000, "currency": "COP", "amount_cop": 295000, "category": "Transporte",
        "bucket": "needs", "scope": "yours", "payer": "B", "is_ant_expense": False, "recurring": False,
        "tags": ["bancolombia"], "notes": "Gasto personal Jenni"
    },
    {
        "id": "tx_2611_sav", "date": "2026-11-04", "type": "saving", "title": "Ahorro conjunto noviembre",
        "amount": 850000, "currency": "COP", "amount_cop": 850000, "category": "Meta Brasil 2027",
        "bucket": "savings", "scope": "ours", "payer": "A", "is_ant_expense": False, "recurring": True,
        "tags": ["brasil2027"], "notes": "Aporte mensual"
    },
]


DEFAULT_GOALS: list[dict[str, Any]] = [
    {
        "id": "goal_brasil",
        "name": "Viaje Brasil 2027",
        "scope": "ours",
        "target_amount": 18000.0,
        "currency": "BRL",
        "current_amount_cop": 4250000.0,
        "monthly_contribution_cop": 950000.0,
        "target_date": "2027-09-15",
        "annual_yield_ea": 9.3,
        "institution": "Cajitas Nu (9,3% E.A.)",
        "icon": "🇧🇷",
        "color": "#10b981",
    },
    {
        "id": "goal_emergencia",
        "name": "Fondo de Emergencia (6m)",
        "scope": "ours",
        "target_amount": 21000000.0,
        "currency": "COP",
        "current_amount_cop": 9600000.0,
        "monthly_contribution_cop": 700000.0,
        "target_date": "2027-12-15",
        "annual_yield_ea": 11.0,
        "institution": "Pibank (11,0% E.A.)",
        "icon": "🛡️",
        "color": "#38bdf8",
    },
    {
        "id": "goal_usd",
        "name": "Reserva Patrimonio USD",
        "scope": "mine",
        "target_amount": 2500.0,
        "currency": "USD",
        "current_amount_cop": 3100000.0,
        "monthly_contribution_cop": 420000.0,
        "target_date": "2027-11-30",
        "annual_yield_ea": 9.75,
        "institution": "Caja Social Alcancía (9,75% E.A.)",
        "icon": "💵",
        "color": "#f59e0b",
    },
    {
        "id": "goal_escapada",
        "name": "Escapada & Detalles",
        "scope": "yours",
        "target_amount": 1800000.0,
        "currency": "COP",
        "current_amount_cop": 650000.0,
        "monthly_contribution_cop": 180000.0,
        "target_date": "2027-07-01",
        "annual_yield_ea": 9.0,
        "institution": "Lulo Bank (9,0% E.A.)",
        "icon": "✨",
        "color": "#a78bfa",
    },
]


DEFAULT_SETTLEMENTS: list[dict[str, Any]] = [
    {
        "id": "stl_2026_12",
        "month": "2026-12",
        "date": "2026-12-30",
        "from_member": "B",
        "to_member": "A",
        "amount_cop": 215000.0,
        "split_mode": "proportional",
        "notes": "Money Date diciembre 2026 — mes saldado en $0",
    }
]


DEFAULT_DEBTS: list[dict[str, Any]] = [
    {
        "id": "debt_01",
        "date": "2027-01-08",
        "debtor": "B",
        "creditor": "A",
        "amount_cop": 180000.0,
        "paid_cop": 80000.0,
        "reason": "Tiquetes escapada fin de semana",
        "status": "parcial",
        "payments": [
            {"id": "pay_01", "date": "2027-01-14", "amount_cop": 80000.0, "note": "Primer abono Nequi"}
        ],
    },
    {
        "id": "debt_02",
        "date": "2027-01-15",
        "debtor": "A",
        "creditor": "B",
        "amount_cop": 95000.0,
        "paid_cop": 0.0,
        "reason": "Compra farmacia y aseo hogar",
        "status": "pendiente",
        "payments": [],
    },
]


def get_demo_seed() -> dict[str, Any]:
    """Devuelve una copia limpia del estado semilla Colombia 2027."""
    return {
        "config": deepcopy(DEFAULT_CONFIG),
        "transactions": deepcopy(DEFAULT_TRANSACTIONS),
        "goals": deepcopy(DEFAULT_GOALS),
        "settlements": deepcopy(DEFAULT_SETTLEMENTS),
        "debts": deepcopy(DEFAULT_DEBTS),
    }
