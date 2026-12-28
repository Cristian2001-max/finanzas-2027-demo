"""Pruebas unitarias y de API para Finanzas 2027 (Individual y En Pareja, Colombia)."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from finance_engine import (
    compute_alerts,
    compute_cashflow_projection,
    compute_couple_settlement,
    compute_summary,
    detect_ant_expense,
    evaluate_goals,
    from_cop,
    simulate_colombia_yield,
    to_cop,
)
from seed_data import get_demo_seed


def test_currency_conversions_colombia_2026() -> None:
    fx = {"USD_COP": 3396.0, "BRL_COP": 596.5}
    assert to_cop(100, "USD", fx) == 339600.0
    assert to_cop(1000, "BRL", fx) == 596500.0
    assert from_cop(596500.0, "BRL", fx) == 1000.0
    assert from_cop(339600.0, "USD", fx) == 100.0


def test_couple_proportional_50_50_custom_and_settlement() -> None:
    seed = get_demo_seed()
    cfg = seed["config"]
    txs = seed["transactions"]
    # En seed: A=5.2M, B=3.4M -> total 8.6M -> peso_A = 5.2 / 8.6 = 0.604651...
    res = compute_couple_settlement(cfg, txs, [], "2027-01")
    total_shared = res["total_shared_expenses_cop"]
    assert total_shared == 3708000.0  # 1850k + 420k + 680k + 390k + 340k + 28k
    assert res["paid_real_a_cop"] == 2870000.0  # 1850k + 680k + 340k
    assert res["paid_real_b_cop"] == 838000.0   # 420k + 390k + 28k

    prop = res["models"]["proportional"]
    expected_a = round(total_shared * (5200000.0 / 8600000.0), 2)
    assert prop["cuota_esperada_a"] == pytest.approx(expected_a, abs=1.0)
    assert prop["saldo_neto_a"] == pytest.approx(2870000.0 - expected_a, abs=1.0)
    assert prop["debtor"] == "B" and prop["creditor"] == "A"

    # 50/50
    half = res["models"]["50_50"]
    assert half["cuota_esperada_a"] == round(total_shared / 2.0, 2)
    assert half["saldo_neto_a"] == pytest.approx(2870000.0 - total_shared / 2.0, abs=1.0)

    # Saldar mes deja saldo_neto_A en 0
    stl = [{
        "id": "stl_test", "month": "2027-01", "date": "2027-01-31",
        "from_member": "B", "to_member": "A", "amount_cop": prop["transfer_cop"],
        "split_mode": "proportional", "notes": "test",
    }]
    settled = compute_couple_settlement(cfg, txs, stl, "2027-01")
    assert settled["models"]["proportional"]["saldo_neto_a"] == 0.0
    assert settled["models"]["proportional"]["is_settled"] is True

    # Umbral de consenso >= 300k detecta arriendo, servicios, mercados y cena aniversario
    assert len(res["consensus_flagged"]) >= 5


def test_summary_kpis_ant_expenses_and_pagate_primero() -> None:
    seed = get_demo_seed()
    s_par = compute_summary(seed["config"], seed["transactions"], seed["goals"], "2027-01", mode_override="pareja")
    s_ind = compute_summary(seed["config"], seed["transactions"], seed["goals"], "2027-01", mode_override="individual")

    assert s_par["income_cop"] == 8600000.0
    assert s_ind["income_cop"] == 5200000.0
    assert s_par["free_money_cop"] == round(s_par["income_cop"] - s_par["needs_cop"] - s_par["savings_cop"], 2)
    assert s_par["safe_to_spend_daily_cop"] >= 0.0
    assert s_par["ant_expenses"]["count"] == 6
    assert s_par["ant_expenses"]["annual_cop"] == s_par["ant_expenses"]["month_cop"] * 12
    assert s_par["ant_expenses"]["annual_brl"] == pytest.approx(s_par["ant_expenses"]["annual_cop"] / 596.5, abs=1.0)
    assert detect_ant_expense("expense", 25000, "wants", "Cafetería", 35000) is True
    assert detect_ant_expense("expense", 250000, "needs", "Mercado", 35000) is False


def test_colombia_yield_simulator_withholding_7_pct() -> None:
    sim = simulate_colombia_yield(initial_cop=10000000, monthly_cop=0, months=12, annual_yield_ea=11.0)
    # En 12 meses a 11% E.A. sin aportes el interés bruto ~1.10M y la retención es exactamente 7% del bruto
    assert sim["withholding_tax_cop"] == pytest.approx(sim["gross_interest_cop"] * 0.07, abs=5.0)
    assert sim["net_interest_cop"] == pytest.approx(sim["gross_interest_cop"] - sim["withholding_tax_cop"], abs=1.0)
    assert sim["final_balance_cop"] == pytest.approx(10000000 + sim["net_interest_cop"], abs=1.0)


def test_alerts_and_cashflow_whatif() -> None:
    seed = get_demo_seed()
    couple = compute_couple_settlement(seed["config"], seed["transactions"], [], "2027-01")
    summary = compute_summary(seed["config"], seed["transactions"], seed["goals"], "2027-01")
    ev_goals = evaluate_goals(seed["goals"], seed["config"], "2027-01")
    alerts = compute_alerts(seed["config"], summary, couple, ev_goals)
    ids = {a["id"] for a in alerts}
    assert "couple_imbalance" in ids
    assert "pay_yourself_first" in ids

    proj = compute_cashflow_projection(
        seed["config"], summary, seed["goals"],
        ant_reduction_pct=50, extra_monthly_saving_cop=300000, income_delta_pct=10, yield_ea=10.5,
    )
    assert len(proj["months"]) == 12
    assert proj["final_whatif_cop"] > proj["final_base_cop"]
    assert proj["extra_year_brl"] > 0


def test_fastapi_endpoints_end_to_end(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_file = tmp_path / "test_finanzas.db"
    monkeypatch.setenv("FINANZAS_2027_DB", str(db_file))
    import app as app_mod
    from storage import FinanceStorage

    app_mod.storage = FinanceStorage(db_file)
    client = TestClient(app_mod.app)

    assert client.get("/").status_code == 200
    assert client.get("/api/health").json()["status"] == "ok"
    dash = client.get("/api/dashboard").json()
    assert len(dash["goals"]) == 4
    assert dash["couple"]["active"]["is_settled"] is False

    # Crear movimiento en USD y verificar conversión COP
    r_tx = client.post("/api/transactions", json={
        "date": "2027-01-19", "type": "expense", "title": "Café aeropuerto",
        "amount": 5, "currency": "USD", "category": "Cafetería",
        "bucket": "wants", "scope": "mine", "payer": "A",
    })
    assert r_tx.status_code == 200
    tx = r_tx.json()["transaction"]
    assert tx["amount_cop"] == 16980.0
    assert tx["is_ant_expense"] is True

    # Aporte Págate Primero a Viaje Brasil 2027
    r_c = client.post("/api/goals/goal_brasil/contribute", json={"amount": 500, "currency": "BRL", "payer": "A"})
    assert r_c.status_code == 200
    assert r_c.json()["goal"]["current_amount_cop"] == pytest.approx(4250000.0 + 500 * 596.5, abs=1.0)

    # Saldar mes Money Date
    transfer = dash["couple"]["active"]["transfer_cop"]
    r_s = client.post("/api/couple/settle", json={
        "month": "2027-01", "from_member": "B", "to_member": "A",
        "amount_cop": transfer, "split_mode": "proportional",
    })
    assert r_s.status_code == 200
    assert r_s.json()["dashboard"]["couple"]["active"]["is_settled"] is True

    # Exportación CSV y JSON
    assert client.get("/api/export/json").status_code == 200
    assert "id,date,type" in client.get("/api/export/csv").text
    assert client.post("/api/reset-demo").status_code == 200


def test_natural_parser_multi_tx_currencies_tags_and_ant() -> None:
    from finance_engine import parse_natural_transactions

    seed = get_demo_seed()
    cfg = seed["config"]
    # Frase multi-gasto estilo MonAi con #hashtag y ámbito global al final
    items = parse_natural_transactions("Almuerzo 28000 y café 7000 #efectivo nuestro", cfg)
    assert len(items) == 2
    assert items[0]["amount"] == 28000.0
    assert items[0]["currency"] == "COP"
    assert items[0]["scope"] == "ours"
    assert "efectivo" in items[0]["tags"]
    assert items[0]["is_ant_expense"] is True
    assert items[1]["category"] == "Cafetería"
    assert items[1]["emoji"] == "☕"
    assert items[1]["amount"] == 7000.0
    assert items[1]["scope"] == "ours"
    assert "efectivo" in items[1]["tags"]

    # Multi-moneda USD + BRL + notación k
    items_fx = parse_natural_transactions("Uber 18.5k #nu mío, Cena 45 usd nuestro y helado 30 brl #brasil2027", cfg)
    assert len(items_fx) == 3
    assert items_fx[0]["amount"] == 18500.0 and items_fx[0]["category"] == "Transporte" and items_fx[0]["scope"] == "mine"
    assert items_fx[1]["currency"] == "USD" and items_fx[1]["amount_cop"] == pytest.approx(45 * 3396.0, abs=1.0)
    assert items_fx[2]["currency"] == "BRL" and items_fx[2]["amount_cop"] == pytest.approx(30 * 596.5, abs=1.0)
    assert "brasil2027" in items_fx[2]["tags"]


def test_rollover_vs_clean_month_category_budgets_and_recurring() -> None:
    from finance_engine import apply_recurring_templates, compute_category_budgets

    seed = get_demo_seed()
    cfg = seed["config"]
    txs = seed["transactions"]
    goals = seed["goals"]

    # Mes Limpio por defecto: rollover = 0
    s_clean = compute_summary(cfg, txs, goals, "2027-01")
    assert s_clean["rollover_enabled"] is False
    assert s_clean["rollover_cop"] == 0.0

    # Activar Rollover mensual suma el sobrante al presupuesto efectivo y Safe-to-Spend
    cfg_roll = {**cfg, "rollover_enabled": True, "rollover_carry_cop": 280000.0}
    s_roll = compute_summary(cfg_roll, txs, goals, "2027-01")
    assert s_roll["rollover_enabled"] is True
    assert s_roll["rollover_cop"] == 280000.0
    assert s_roll["safe_to_spend_daily_cop"] > s_clean["safe_to_spend_daily_cop"]

    # Presupuestos por categoría con umbrales 75% / 90% / 100%
    cat_budgets = compute_category_budgets(cfg, txs, "2027-01")
    by_cat = {b["category"]: b for b in cat_budgets}
    # Vivienda 1.85M / 1.9M = 97.4% -> critical (>=90%)
    assert by_cat["Vivienda"]["status"] == "critical"
    assert by_cat["Vivienda"]["emoji"] == "🏠"
    # Cafetería 39k / 50k = 78% -> warning (>=75%)
    assert by_cat["Cafetería"]["status"] == "warning"
    # Exceder Cafetería (>=100%)
    cfg_over = {**cfg, "category_budgets_cop": {**cfg["category_budgets_cop"], "Cafetería": 30000.0}}
    by_cat_over = {b["category"]: b for b in compute_category_budgets(cfg_over, txs, "2027-01")}
    assert by_cat_over["Cafetería"]["status"] == "exceeded"

    # Recurrentes auto-agendadas: día 18 no crea la del día 20; día 22 sí la crea una sola vez
    assert apply_recurring_templates(cfg, txs, "2027-01") == []
    cfg_d22 = {**cfg, "current_day_of_month": 22}
    created = apply_recurring_templates(cfg_d22, txs, "2027-01")
    assert len(created) == 1
    assert created[0]["id"] == "tx_auto_rec_cloud_20_202701"
    # Idempotencia: segunda corrida con la tx ya añadida no duplica
    assert apply_recurring_templates(cfg_d22, txs + created, "2027-01") == []


def test_fastapi_monai_features_tags_ai_insights_and_couple_sync(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_file = tmp_path / "test_monai.db"
    monkeypatch.setenv("FINANZAS_2027_DB", str(db_file))
    import app as app_mod
    from storage import FinanceStorage

    app_mod.storage = FinanceStorage(db_file)
    client = TestClient(app_mod.app)

    # PWA manifest y sw.js servidos
    assert client.get("/manifest.json").status_code == 200
    assert client.get("/sw.js").status_code == 200

    # Parse natural + batch save con tags
    r_parse = client.post("/api/transactions/parse", json={"text": "Almuerzo 28000 y café 7000 #efectivo nuestro"})
    assert r_parse.status_code == 200
    parsed_items = r_parse.json()["items"]
    assert len(parsed_items) == 2

    r_batch = client.post("/api/transactions/batch", json={"items": parsed_items})
    assert r_batch.status_code == 200
    assert r_batch.json()["count"] == 2
    assert "efectivo" in r_batch.json()["dashboard"]["all_tags"]

    # Endpoint /api/ai-insights para hormiga, pareja, metas y #hashtag
    r_ai_ant = client.post("/api/ai-insights", json={"question": "¿Cuánto llevo en gastos hormiga?"})
    assert r_ai_ant.status_code == 200
    assert "BRL" in r_ai_ant.json()["answer"]

    r_ai_couple = client.post("/api/ai-insights", json={"question": "¿Quién le debe a quién en pareja?"})
    assert r_ai_couple.status_code == 200
    assert "Nuestro" in r_ai_couple.json()["answer"]

    r_ai_tag = client.post("/api/ai-insights", json={"question": "¿Cuánto gasté con #nu?"})
    assert r_ai_tag.status_code == 200
    assert "#nu" in r_ai_tag.json()["answer"]

    # Sync ligero en pareja: exporta solo 'ours' e importa sin duplicar ni tocar privados
    pkg = client.get("/api/couple/sync-export").json()
    assert all(t["scope"] == "ours" for t in pkg["transactions"])
    pkg_new = {
        "schema": "finanzas2027_couple_sync_v1",
        "transactions": [
            {
                "id": "tx_partner_99", "date": "2027-01-18", "type": "expense", "title": "Farmacia hogar",
                "amount": 48000, "currency": "COP", "category": "Salud", "bucket": "needs",
                "scope": "ours", "payer": "B", "tags": ["efectivo"],
            },
            {
                "id": "tx_private_ignored", "date": "2027-01-18", "type": "expense", "title": "Privado B",
                "amount": 90000, "currency": "COP", "category": "Salidas", "bucket": "wants",
                "scope": "yours", "payer": "B",
            },
        ],
    }
    r_sync = client.post("/api/couple/sync-import", json=pkg_new)
    assert r_sync.status_code == 200
    assert r_sync.json()["added_count"] == 1
    assert r_sync.json()["skipped_count"] == 1


def test_individual_profiles_cristian_and_jenni(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from finance_engine import (
        answer_finance_question,
        compute_category_budgets,
        parse_natural_transactions,
    )

    seed = get_demo_seed()
    cfg = seed["config"]
    txs = seed["transactions"]
    goals = seed["goals"]

    # Config por defecto incluye active_profile='A' y perfiles Cristian (A) / Jenni (B)
    assert cfg["active_profile"] == "A"
    members_by_id = {m["id"]: m["name"] for m in cfg["members"]}
    assert members_by_id["A"] == "Cristian"
    assert members_by_id["B"] == "Jenni"

    # Filtrado real por perfil Cristian (A) vs Jenni (B) en compute_summary
    s_a = compute_summary(cfg, txs, goals, "2027-01", mode_override="individual", profile_override="A")
    s_b = compute_summary(cfg, txs, goals, "2027-01", mode_override="individual", profile_override="B")
    assert s_a["active_profile"] == "A" and s_b["active_profile"] == "B"
    assert s_a["income_cop"] == 5200000.0
    assert s_b["income_cop"] == 3400000.0
    assert s_b["savings_cop"] == 600000.0
    assert s_b["ant_expenses"]["count"] == 2
    assert s_b["ant_expenses"]["month_cop"] == 58000.0

    # Presupuestos por categoría filtrados por perfil activo
    cats_a = {r["category"]: r["spent_cop"] for r in compute_category_budgets(cfg, txs, "2027-01", mode_override="individual", profile_override="A")}
    cats_b = {r["category"]: r["spent_cop"] for r in compute_category_budgets(cfg, txs, "2027-01", mode_override="individual", profile_override="B")}
    assert cats_a["Vivienda"] == 1850000.0
    assert cats_b["Vivienda"] == 0.0
    assert cats_b["Servicios"] == 420000.0
    assert cats_a["Servicios"] == 0.0

    # Parser natural en modo Individual con perfil Jenni asigna payer='B' y scope='yours'
    cfg_jenni = {**cfg, "mode": "individual", "active_profile": "B"}
    parsed_b = parse_natural_transactions("Almuerzo 25000 #efectivo", cfg_jenni)
    assert len(parsed_b) == 1
    assert parsed_b[0]["payer"] == "B"
    assert parsed_b[0]["scope"] == "yours"

    # AI Insights refleja el perfil activo
    ai_b = answer_finance_question("Resumen del mes", cfg_jenni, txs, goals, [], "2027-01")
    assert "Jenni" in ai_b["answer"]
    assert "3,400,000" in ai_b["answer"]

    # Endpoints FastAPI: PUT /api/config active_profile, dashboard, projection, ai-insights y validación 422
    db_file = tmp_path / "test_profiles.db"
    monkeypatch.setenv("FINANZAS_2027_DB", str(db_file))
    import app as app_mod
    from storage import FinanceStorage

    app_mod.storage = FinanceStorage(db_file)
    client = TestClient(app_mod.app)

    r_switch = client.put("/api/config", json={"mode": "individual", "active_profile": "B"})
    assert r_switch.status_code == 200
    dash_b = r_switch.json()
    assert dash_b["config"]["mode"] == "individual"
    assert dash_b["config"]["active_profile"] == "B"
    assert dash_b["summary"]["active_profile"] == "B"
    assert dash_b["summary"]["income_cop"] == 3400000.0

    r_proj = client.get("/api/projection")
    assert r_proj.status_code == 200
    assert r_proj.json()["months"][0]["income_base_cop"] == 3400000.0

    r_ai = client.post("/api/ai-insights", json={"question": "Resumen general"})
    assert r_ai.status_code == 200
    assert "Jenni" in r_ai.json()["answer"]

    r_invalid = client.put("/api/config", json={"active_profile": "Z"})
    assert r_invalid.status_code == 422
