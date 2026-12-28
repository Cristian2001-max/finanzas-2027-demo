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
