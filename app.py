"""Servidor FastAPI para Finanzas 2027 (Individual y En Pareja, Colombia)."""

from __future__ import annotations

import json
import os
import uuid
from datetime import date
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from finance_engine import (
    COLOMBIA_YIELD_PRESETS,
    GMF_EXEMPT_MONTHLY_COP,
    RULE_PRESETS,
    compute_alerts,
    compute_cashflow_projection,
    compute_couple_settlement,
    compute_summary,
    detect_ant_expense,
    evaluate_goals,
    simulate_colombia_yield,
    to_cop,
)
from storage import FinanceStorage

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DB_PATH = Path(os.environ.get("FINANZAS_2027_DB", str(BASE_DIR / "data" / "finanzas_2027.db")))

storage = FinanceStorage(DB_PATH)

app = FastAPI(title="Finanzas 2027 Colombia — Individual & Pareja", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


class TransactionIn(BaseModel):
    id: str | None = None
    date: str
    type: str = Field(pattern="^(income|expense|saving)$")
    title: str
    amount: float = Field(gt=0)
    currency: str = Field(default="COP", pattern="^(COP|USD|BRL)$")
    category: str = "General"
    bucket: str = Field(default="wants", pattern="^(needs|wants|savings)$")
    scope: str = Field(default="mine", pattern="^(mine|yours|ours)$")
    payer: str = Field(default="A", pattern="^(A|B)$")
    is_ant_expense: bool | None = None
    recurring: bool = False
    notes: str = ""


class GoalIn(BaseModel):
    id: str | None = None
    name: str
    scope: str = Field(default="ours", pattern="^(mine|yours|ours)$")
    target_amount: float = Field(gt=0)
    currency: str = Field(default="COP", pattern="^(COP|USD|BRL)$")
    current_amount_cop: float = Field(default=0.0, ge=0)
    monthly_contribution_cop: float = Field(default=0.0, ge=0)
    target_date: str = "2027-12-01"
    annual_yield_ea: float = Field(default=9.3, ge=0, le=30)
    institution: str = "Cajitas Nu (9,3% E.A.)"
    icon: str = "🎯"
    color: str = "#10b981"


class ContributeIn(BaseModel):
    amount: float = Field(gt=0)
    currency: str = Field(default="COP", pattern="^(COP|USD|BRL)$")
    payer: str = Field(default="A", pattern="^(A|B)$")
    date: str | None = None
    notes: str = "Aporte rápido Págate Primero"


class SettleIn(BaseModel):
    month: str
    from_member: str = Field(pattern="^(A|B)$")
    to_member: str = Field(pattern="^(A|B)$")
    amount_cop: float = Field(gt=0)
    split_mode: str = "proportional"
    notes: str = "Conciliación mensual Money Date"


def _build_dashboard(month: str | None = None, mode: str | None = None) -> dict[str, Any]:
    config = storage.get_config()
    active_month = month or config.get("active_month", "2027-01")
    active_mode = mode or config.get("mode", "pareja")
    txs = storage.list_transactions()
    goals = storage.list_goals()
    settlements = storage.list_settlements()

    couple = compute_couple_settlement(config, txs, settlements, active_month)
    summary = compute_summary(config, txs, goals, active_month, mode_override=active_mode)
    eval_goals = evaluate_goals(goals, config, active_month)
    alerts = compute_alerts(config, summary, couple, eval_goals)
    cashflow = compute_cashflow_projection(config, summary, goals)
    return {
        "config": config,
        "summary": summary,
        "couple": couple,
        "goals": eval_goals,
        "alerts": alerts,
        "cashflow": cashflow,
        "transactions": txs,
        "settlements": settlements,
        "meta": {
            "rule_presets": RULE_PRESETS,
            "yield_presets": COLOMBIA_YIELD_PRESETS,
            "gmf_exempt_monthly_cop": GMF_EXEMPT_MONTHLY_COP,
        },
    }


@app.get("/")
def root() -> FileResponse:
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html no encontrado")
    return FileResponse(str(index_file))


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "app": "finanzas-2027-demo", "db": str(storage.db_path)}


@app.get("/api/dashboard")
def get_dashboard(month: str | None = None, mode: str | None = None) -> dict[str, Any]:
    return _build_dashboard(month=month, mode=mode)


@app.put("/api/config")
def update_config(payload: dict[str, Any]) -> dict[str, Any]:
    cfg = storage.get_config()
    for key, val in payload.items():
        if key == "fx_rates" and isinstance(val, dict):
            cfg.setdefault("fx_rates", {}).update(val)
        elif key == "rule_split" and isinstance(val, dict):
            cfg.setdefault("rule_split", {}).update(val)
        else:
            cfg[key] = val
    if payload.get("rule_preset") in RULE_PRESETS:
        cfg["rule_split"] = dict(RULE_PRESETS[payload["rule_preset"]])
    storage.save_config(cfg)
    return _build_dashboard()


@app.get("/api/transactions")
def list_transactions() -> list[dict[str, Any]]:
    return storage.list_transactions()


@app.post("/api/transactions")
def create_transaction(item: TransactionIn) -> dict[str, Any]:
    cfg = storage.get_config()
    tx_id = item.id or f"tx_{uuid.uuid4().hex[:8]}"
    amount_cop = to_cop(item.amount, item.currency, cfg.get("fx_rates", {}))
    is_ant = item.is_ant_expense
    if is_ant is None:
        is_ant = detect_ant_expense(
            item.type, amount_cop, item.bucket, item.category, cfg.get("ant_expense_threshold_cop", 35000.0)
        )
    tx = {
        "id": tx_id,
        "date": item.date,
        "type": item.type,
        "title": item.title.strip(),
        "amount": round(item.amount, 2),
        "currency": item.currency,
        "amount_cop": amount_cop,
        "category": item.category.strip() or "General",
        "bucket": "savings" if item.type == "saving" else item.bucket,
        "scope": item.scope,
        "payer": item.payer,
        "is_ant_expense": bool(is_ant),
        "recurring": bool(item.recurring),
        "notes": item.notes.strip(),
    }
    storage.upsert_transaction(tx)
    return {"transaction": tx, "dashboard": _build_dashboard()}


@app.put("/api/transactions/{tx_id}")
def update_transaction(tx_id: str, item: TransactionIn) -> dict[str, Any]:
    item.id = tx_id
    return create_transaction(item)


@app.delete("/api/transactions/{tx_id}")
def remove_transaction(tx_id: str) -> dict[str, Any]:
    if not storage.delete_transaction(tx_id):
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")
    return {"deleted": tx_id, "dashboard": _build_dashboard()}


@app.post("/api/goals")
def create_or_update_goal(item: GoalIn) -> dict[str, Any]:
    g_id = item.id or f"goal_{uuid.uuid4().hex[:8]}"
    goal = {**item.model_dump(), "id": g_id}
    storage.upsert_goal(goal)
    return {"goal": goal, "dashboard": _build_dashboard()}


@app.delete("/api/goals/{goal_id}")
def remove_goal(goal_id: str) -> dict[str, Any]:
    if not storage.delete_goal(goal_id):
        raise HTTPException(status_code=404, detail="Meta no encontrada")
    return {"deleted": goal_id, "dashboard": _build_dashboard()}


@app.post("/api/goals/{goal_id}/contribute")
def contribute_goal(goal_id: str, body: ContributeIn) -> dict[str, Any]:
    cfg = storage.get_config()
    goals = storage.list_goals()
    target = next((g for g in goals if g["id"] == goal_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Meta no encontrada")
    amount_cop = to_cop(body.amount, body.currency, cfg.get("fx_rates", {}))
    target["current_amount_cop"] = round(float(target["current_amount_cop"]) + amount_cop, 2)
    storage.upsert_goal(target)
    tx_date = body.date or f"{cfg.get('active_month', '2027-01')}-{int(cfg.get('current_day_of_month', 18)):02d}"
    storage.upsert_transaction({
        "id": f"tx_sav_{uuid.uuid4().hex[:8]}",
        "date": tx_date,
        "type": "saving",
        "title": f"Págate Primero: {target['name']}",
        "amount": round(body.amount, 2),
        "currency": body.currency,
        "amount_cop": amount_cop,
        "category": target["name"],
        "bucket": "savings",
        "scope": target["scope"],
        "payer": body.payer,
        "is_ant_expense": False,
        "recurring": False,
        "notes": body.notes,
    })
    return {"goal": target, "dashboard": _build_dashboard()}


@app.post("/api/couple/settle")
def settle_month(body: SettleIn) -> dict[str, Any]:
    if body.from_member == body.to_member:
        raise HTTPException(status_code=400, detail="Los miembros de la transferencia deben ser distintos")
    stl = {
        "id": f"stl_{uuid.uuid4().hex[:8]}",
        "month": body.month,
        "date": date.today().isoformat(),
        "from_member": body.from_member,
        "to_member": body.to_member,
        "amount_cop": round(body.amount_cop, 2),
        "split_mode": body.split_mode,
        "notes": body.notes,
    }
    storage.add_settlement(stl)
    return {"settlement": stl, "dashboard": _build_dashboard(month=body.month)}


@app.get("/api/projection")
def get_projection(
    ant_reduction_pct: float = Query(0.0, ge=0.0, le=100.0),
    extra_monthly_saving_cop: float = Query(0.0, ge=0.0),
    income_delta_pct: float = Query(0.0, ge=-50.0, le=100.0),
    yield_ea: float = Query(9.75, ge=0.0, le=25.0),
    mode: str | None = None,
) -> dict[str, Any]:
    cfg = storage.get_config()
    txs = storage.list_transactions()
    goals = storage.list_goals()
    summary = compute_summary(cfg, txs, goals, cfg.get("active_month", "2027-01"), mode_override=mode)
    return compute_cashflow_projection(
        cfg, summary, goals,
        ant_reduction_pct=ant_reduction_pct,
        extra_monthly_saving_cop=extra_monthly_saving_cop,
        income_delta_pct=income_delta_pct,
        yield_ea=yield_ea,
    )


@app.get("/api/yield-simulator")
def get_yield_simulator(
    initial_cop: float = Query(4000000.0, ge=0.0),
    monthly_cop: float = Query(800000.0, ge=0.0),
    months: int = Query(12, ge=1, le=60),
    annual_yield_ea: float = Query(11.0, ge=0.0, le=30.0),
) -> dict[str, Any]:
    cfg = storage.get_config()
    return simulate_colombia_yield(initial_cop, monthly_cop, months, annual_yield_ea, fx_rates=cfg.get("fx_rates"))


@app.get("/api/export/json")
def export_json() -> Response:
    data = storage.export_state()
    return Response(
        content=json.dumps(data, ensure_ascii=False, indent=2),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=finanzas_2027_backup.json"},
    )


@app.get("/api/export/csv")
def export_csv() -> Response:
    csv_text = storage.export_transactions_csv()
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=finanzas_2027_movimientos.csv"},
    )


@app.post("/api/import/json")
def import_json(payload: dict[str, Any]) -> dict[str, Any]:
    if "config" not in payload or "transactions" not in payload:
        raise HTTPException(status_code=400, detail="JSON inválido: faltan campos config/transactions")
    storage.import_state(payload)
    return {"status": "imported", "dashboard": _build_dashboard()}


@app.post("/api/reset-demo")
def reset_demo() -> dict[str, Any]:
    storage.reset_demo()
    return {"status": "reset", "dashboard": _build_dashboard()}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8087, reload=False)
