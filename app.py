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
    CATEGORY_CATALOG,
    COLOMBIA_YIELD_PRESETS,
    GMF_EXEMPT_MONTHLY_COP,
    RULE_PRESETS,
    SUGGESTED_TAGS,
    answer_finance_question,
    apply_recurring_templates,
    build_couple_sync_package,
    compute_alerts,
    compute_calendar_data,
    compute_cashflow_projection,
    compute_category_budgets,
    compute_couple_settlement,
    compute_reports,
    compute_space_overview,
    compute_summary,
    detect_ant_expense,
    evaluate_debts,
    evaluate_goals,
    merge_couple_sync_package,
    normalize_tags,
    parse_natural_transactions,
    simulate_colombia_yield,
    suggest_transaction_scope,
    to_cop,
)
from storage import FinanceStorage

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DB_PATH = Path(os.environ.get("FINANZAS_2027_DB", str(BASE_DIR / "data" / "finanzas_2027.db")))

storage = FinanceStorage(DB_PATH)

app = FastAPI(title="Nuestra Cuenta — Finanzas en Pareja e Individuales", version="2.0.0")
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
    tags: list[str] = Field(default_factory=list)
    notes: str = ""


class ParseIn(BaseModel):
    text: str
    date: str | None = None


class BatchTransactionsIn(BaseModel):
    items: list[TransactionIn]


class AiInsightIn(BaseModel):
    question: str
    month: str | None = None
    mode: str | None = None
    profile: str | None = None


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


class DebtIn(BaseModel):
    id: str | None = None
    date: str | None = None
    debtor: str = Field(pattern="^(A|B)$")
    creditor: str = Field(pattern="^(A|B)$")
    amount_cop: float = Field(gt=0)
    reason: str
    paid_cop: float = Field(default=0.0, ge=0)
    payments: list[dict[str, Any]] = Field(default_factory=list)


class DebtPaymentIn(BaseModel):
    amount_cop: float = Field(gt=0)
    date: str | None = None
    note: str = "Abono de deuda"


class SuggestScopeIn(BaseModel):
    title: str = ""
    category: str = "General"
    type: str = "expense"
    profile: str | None = None


def _build_dashboard(
    month: str | None = None,
    mode: str | None = None,
    profile: str | None = None,
) -> dict[str, Any]:
    config = storage.get_config()
    active_month = month or config.get("active_month", "2027-01")
    active_mode = mode or config.get("mode", "pareja")
    raw_prof = str(profile or config.get("active_profile") or "A").upper()
    active_profile = raw_prof if raw_prof in ("A", "B") else "A"
    txs = storage.list_transactions()
    goals = storage.list_goals()
    settlements = storage.list_settlements()
    debts = storage.list_debts()

    couple = compute_couple_settlement(config, txs, settlements, active_month)
    summary = compute_summary(config, txs, goals, active_month, mode_override=active_mode, profile_override=active_profile)
    cat_budgets = compute_category_budgets(config, txs, active_month, mode_override=active_mode, profile_override=active_profile)
    eval_goals = evaluate_goals(goals, config, active_month)
    debts_eval = evaluate_debts(debts, config)
    space_overview = compute_space_overview(config, txs, eval_goals, debts_eval, couple, active_month, active_profile)
    alerts = compute_alerts(config, summary, couple, eval_goals, category_budgets=cat_budgets)
    cashflow = compute_cashflow_projection(config, summary, goals)
    all_tags = sorted({tag for t in txs for tag in (t.get("tags") or [])})
    return {
        "config": config,
        "summary": summary,
        "couple": couple,
        "goals": eval_goals,
        "debts": debts_eval["items"],
        "debts_summary": debts_eval,
        "space_overview": space_overview,
        "category_budgets": cat_budgets,
        "all_tags": all_tags,
        "alerts": alerts,
        "cashflow": cashflow,
        "transactions": txs,
        "settlements": settlements,
        "meta": {
            "rule_presets": RULE_PRESETS,
            "yield_presets": COLOMBIA_YIELD_PRESETS,
            "gmf_exempt_monthly_cop": GMF_EXEMPT_MONTHLY_COP,
            "category_catalog": CATEGORY_CATALOG,
            "suggested_tags": SUGGESTED_TAGS,
        },
    }


@app.get("/")
def root() -> FileResponse:
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html no encontrado")
    return FileResponse(str(index_file))


@app.get("/manifest.json")
def manifest_file() -> FileResponse:
    mf = BASE_DIR / "manifest.json"
    if not mf.exists():
        raise HTTPException(status_code=404, detail="manifest.json no encontrado")
    return FileResponse(str(mf), media_type="application/manifest+json")


@app.get("/sw.js")
def sw_file() -> FileResponse:
    sf = BASE_DIR / "sw.js"
    if not sf.exists():
        raise HTTPException(status_code=404, detail="sw.js no encontrado")
    return FileResponse(str(sf), media_type="application/javascript")


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "app": "finanzas-2027-demo", "db": str(storage.db_path)}


@app.get("/api/dashboard")
def get_dashboard(month: str | None = None, mode: str | None = None, profile: str | None = None) -> dict[str, Any]:
    return _build_dashboard(month=month, mode=mode, profile=profile)


@app.put("/api/config")
def update_config(payload: dict[str, Any]) -> dict[str, Any]:
    cfg = storage.get_config()
    for key, val in payload.items():
        if key == "fx_rates" and isinstance(val, dict):
            cfg.setdefault("fx_rates", {}).update(val)
        elif key == "rule_split" and isinstance(val, dict):
            cfg.setdefault("rule_split", {}).update(val)
        elif key == "category_budgets_cop" and isinstance(val, dict):
            cfg.setdefault("category_budgets_cop", {}).update(val)
        elif key == "privacy_pins" and isinstance(val, dict):
            cfg.setdefault("privacy_pins", {"A": "", "B": ""}).update({k: str(v or "").strip() for k, v in val.items()})
        elif key == "active_profile":
            prof = str(val or "").upper()
            if prof not in ("A", "B"):
                raise HTTPException(status_code=422, detail="Perfil inválido: usa 'A' (Cristian) o 'B' (Jenni)")
            cfg["active_profile"] = prof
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
        "tags": normalize_tags(item.tags, f"{item.title} {item.notes}"),
        "notes": item.notes.strip(),
    }
    storage.upsert_transaction(tx)
    return {"transaction": tx, "dashboard": _build_dashboard()}


@app.post("/api/transactions/parse")
def parse_transactions(body: ParseIn) -> dict[str, Any]:
    cfg = storage.get_config()
    items = parse_natural_transactions(body.text, cfg, default_date=body.date)
    return {"items": items, "count": len(items)}


@app.post("/api/transactions/batch")
def create_transactions_batch(body: BatchTransactionsIn) -> dict[str, Any]:
    cfg = storage.get_config()
    saved: list[dict[str, Any]] = []
    for item in body.items:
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
            "tags": normalize_tags(item.tags, f"{item.title} {item.notes}"),
            "notes": item.notes.strip(),
        }
        storage.upsert_transaction(tx)
        saved.append(tx)
    return {"transactions": saved, "count": len(saved), "dashboard": _build_dashboard()}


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
    profile: str | None = None,
) -> dict[str, Any]:
    cfg = storage.get_config()
    txs = storage.list_transactions()
    goals = storage.list_goals()
    summary = compute_summary(cfg, txs, goals, cfg.get("active_month", "2027-01"), mode_override=mode, profile_override=profile)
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


@app.post("/api/recurring/run")
def run_recurring(month: str | None = None) -> dict[str, Any]:
    cfg = storage.get_config()
    active_month = month or cfg.get("active_month", "2027-01")
    created = apply_recurring_templates(cfg, storage.list_transactions(), active_month)
    for tx in created:
        storage.upsert_transaction(tx)
    return {"created": created, "created_count": len(created), "dashboard": _build_dashboard(month=active_month)}


@app.post("/api/ai-insights")
def ai_insights(body: AiInsightIn) -> dict[str, Any]:
    cfg = storage.get_config()
    active_month = body.month or cfg.get("active_month", "2027-01")
    return answer_finance_question(
        body.question,
        cfg,
        storage.list_transactions(),
        storage.list_goals(),
        storage.list_settlements(),
        active_month,
        mode_override=body.mode,
        profile_override=body.profile,
    )


@app.post("/api/transactions/suggest-scope")
def suggest_tx_scope(body: SuggestScopeIn) -> dict[str, Any]:
    cfg = storage.get_config()
    return suggest_transaction_scope(body.title, body.category, body.type, cfg, profile=body.profile)


@app.get("/api/debts")
def get_debts() -> dict[str, Any]:
    return evaluate_debts(storage.list_debts(), storage.get_config())


@app.post("/api/debts")
def create_or_update_debt(item: DebtIn) -> dict[str, Any]:
    if item.debtor == item.creditor:
        raise HTTPException(status_code=400, detail="Quien debe y quien recibe deben ser personas distintas")
    cfg = storage.get_config()
    d_id = item.id or f"debt_{uuid.uuid4().hex[:8]}"
    d_date = item.date or f"{cfg.get('active_month', '2027-01')}-{int(cfg.get('current_day_of_month', 18)):02d}"
    debt = storage.upsert_debt({
        "id": d_id,
        "date": d_date,
        "debtor": item.debtor,
        "creditor": item.creditor,
        "amount_cop": round(item.amount_cop, 2),
        "paid_cop": round(item.paid_cop, 2),
        "reason": item.reason.strip() or "Deuda entre integrantes",
        "payments": item.payments,
    })
    return {"debt": debt, "dashboard": _build_dashboard()}


@app.put("/api/debts/{debt_id}")
def update_debt(debt_id: str, item: DebtIn) -> dict[str, Any]:
    item.id = debt_id
    return create_or_update_debt(item)


@app.post("/api/debts/{debt_id}/pay")
def pay_debt(debt_id: str, body: DebtPaymentIn) -> dict[str, Any]:
    debts = storage.list_debts()
    target = next((d for d in debts if d["id"] == debt_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Deuda no encontrada")
    cfg = storage.get_config()
    pay_date = body.date or f"{cfg.get('active_month', '2027-01')}-{int(cfg.get('current_day_of_month', 18)):02d}"
    pays = list(target.get("payments") or [])
    pays.append({
        "id": f"pay_{uuid.uuid4().hex[:8]}",
        "date": pay_date,
        "amount_cop": round(body.amount_cop, 2),
        "note": body.note.strip() or "Abono",
    })
    target["payments"] = pays
    target["paid_cop"] = round(sum(float(p.get("amount_cop", 0.0)) for p in pays), 2)
    updated = storage.upsert_debt(target)
    return {"debt": updated, "dashboard": _build_dashboard()}


@app.delete("/api/debts/{debt_id}")
def remove_debt(debt_id: str) -> dict[str, Any]:
    if not storage.delete_debt(debt_id):
        raise HTTPException(status_code=404, detail="Deuda no encontrada")
    return {"deleted": debt_id, "dashboard": _build_dashboard()}


@app.get("/api/reports")
def get_reports(
    period: str = Query("1m", pattern="^(1m|3m|12m)$"),
    scope: str = Query("pareja", pattern="^(pareja|individual)$"),
    month: str | None = None,
    profile: str | None = None,
) -> dict[str, Any]:
    cfg = storage.get_config()
    active_month = month or cfg.get("active_month", "2027-01")
    return compute_reports(
        cfg,
        storage.list_transactions(),
        storage.list_goals(),
        storage.list_debts(),
        storage.list_settlements(),
        active_month,
        period=period,
        view_scope=scope,
        profile=profile,
    )


@app.get("/api/calendar")
def get_calendar(
    month: str | None = None,
    mode: str | None = None,
    profile: str | None = None,
) -> dict[str, Any]:
    cfg = storage.get_config()
    active_month = month or cfg.get("active_month", "2027-01")
    active_mode = mode or cfg.get("mode", "pareja")
    return compute_calendar_data(cfg, storage.list_transactions(), active_month, mode=active_mode, profile=profile)


@app.get("/api/couple/sync-export")
def couple_sync_export(month: str | None = None) -> dict[str, Any]:
    cfg = storage.get_config()
    return build_couple_sync_package(
        cfg,
        storage.list_transactions(),
        month=month,
        debts=storage.list_debts(),
        goals=storage.list_goals(),
    )


@app.post("/api/couple/sync-import")
def couple_sync_import(payload: dict[str, Any]) -> dict[str, Any]:
    cfg = storage.get_config()
    res = merge_couple_sync_package(storage.list_transactions(), payload, cfg)
    for tx in res["added"]:
        storage.upsert_transaction(tx)
    debts_added = 0
    existing_debt_ids = {d["id"] for d in storage.list_debts()}
    for d in (payload.get("debts") or []):
        if isinstance(d, dict) and d.get("debtor") in ("A", "B") and d.get("creditor") in ("A", "B") and d.get("debtor") != d.get("creditor"):
            if d.get("id") not in existing_debt_ids:
                storage.upsert_debt(d)
                debts_added += 1
    goals_added = 0
    existing_goal_ids = {g["id"] for g in storage.list_goals()}
    for g in (payload.get("goals") or []):
        if isinstance(g, dict) and g.get("scope") == "ours" and g.get("id") not in existing_goal_ids:
            storage.upsert_goal(g)
            goals_added += 1
    return {
        "added_count": res["added_count"],
        "skipped_count": res["skipped_count"],
        "debts_added": debts_added,
        "goals_added": goals_added,
        "dashboard": _build_dashboard(),
    }


@app.post("/api/reset-demo")
def reset_demo() -> dict[str, Any]:
    storage.reset_demo()
    return {"status": "reset", "dashboard": _build_dashboard()}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8087, reload=False)
