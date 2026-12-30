from pathlib import Path
from fastapi.testclient import TestClient
import app as app_mod


def _client(tmp_path: Path) -> TestClient:
    app_mod.storage = app_mod.FinanceStorage(tmp_path / "nc_test.db")
    return TestClient(app_mod.app)


def test_space_overview_pareja_and_individual(tmp_path: Path):
    client = _client(tmp_path)
    dash = client.get("/api/dashboard").json()
    assert "space_overview" in dash
    cs = dash["space_overview"]["couple_space"]
    ps = dash["space_overview"]["private_space"]
    assert cs["available_cop"] == round(cs["income_cop"] - cs["expenses_cop"] - cs["savings_cop"], 2)
    assert ps["profile"] == "A"
    assert all(g["scope"] == "ours" for g in cs["goals"])
    assert all(g["scope"] == "mine" for g in ps["goals"])


def test_debts_crud_and_partial_payment(tmp_path: Path):
    client = _client(tmp_path)
    r0 = client.get("/api/debts").json()
    assert r0["pending_count"] >= 2
    created = client.post("/api/debts", json={
        "debtor": "A",
        "creditor": "B",
        "amount_cop": 120000,
        "reason": "Almuerzo compartido",
        "date": "2027-01-17",
    })
    assert created.status_code == 200
    debt_id = created.json()["debt"]["id"]
    paid = client.post(f"/api/debts/{debt_id}/pay", json={"amount_cop": 50000, "note": "Abono 1"})
    assert paid.status_code == 200
    assert paid.json()["debt"]["paid_cop"] == 50000.0
    debts = client.get("/api/debts").json()["items"]
    target = next(d for d in debts if d["id"] == debt_id)
    assert target["status"] == "parcial"
    assert target["pending_cop"] == 70000.0
    paid2 = client.post(f"/api/debts/{debt_id}/pay", json={"amount_cop": 70000, "note": "Saldo"})
    assert paid2.status_code == 200
    debts2 = client.get("/api/debts").json()["items"]
    assert next(d for d in debts2 if d["id"] == debt_id)["status"] == "pagada"
    deleted = client.delete(f"/api/debts/{debt_id}")
    assert deleted.status_code == 200


def test_suggest_scope_reports_calendar_and_sync(tmp_path: Path):
    client = _client(tmp_path)
    s_shared = client.post("/api/transactions/suggest-scope", json={"title": "Mercado D1", "category": "Mercado", "type": "expense"}).json()
    assert s_shared["is_shared"] is True
    for period in ("1m", "3m", "12m"):
        for scope in ("pareja", "individual"):
            rep = client.get(f"/api/reports?period={period}&scope={scope}&profile=A")
            assert rep.status_code == 200
            body = rep.json()
            assert body["period"] == period
            assert body["view_scope"] == scope
            assert len(body["monthly_series"]) >= 1
    cal = client.get("/api/calendar?month=2027-01&mode=pareja&profile=A")
    assert cal.status_code == 200
    assert cal.json()["days_in_month"] == 31
    pkg = client.get("/api/couple/sync-export").json()
    assert all(tx["scope"] == "ours" for tx in pkg.get("transactions", []))
    imp = client.post("/api/couple/sync-import", json=pkg)
    assert imp.status_code == 200


def test_frontend_files_synced_and_valid():
    root = Path(__file__).resolve().parent.parent
    static_html = (root / "static" / "index.html").read_text(encoding="utf-8")
    root_html = (root / "index.html").read_text(encoding="utf-8")
    for html in (static_html, root_html):
        assert "Nuestra Cuenta" in html
        assert "view-home" in html and "view-reports" in html and "view-calendar" in html and "view-settings" in html
        assert "tabbar" in html and "btn-toggle-privacy" in html and "private-subtabs" in html and "report-tip-card" in html
        assert "</html>" in html
    assert "./js/local-api.js?v=nc3" in root_html
