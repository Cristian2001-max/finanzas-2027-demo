"""Capa de persistencia SQLite local con exportación/importación JSON y CSV."""

from __future__ import annotations

import csv
import io
import json
import sqlite3
from pathlib import Path
from typing import Any

from seed_data import get_demo_seed


class FinanceStorage:
    """Almacén SQLite thread-safe por operación para Finanzas 2027."""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()
        self.ensure_seeded()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS config_kv (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS transactions (
                    id TEXT PRIMARY KEY,
                    date TEXT NOT NULL,
                    type TEXT NOT NULL,
                    title TEXT NOT NULL,
                    amount REAL NOT NULL,
                    currency TEXT NOT NULL,
                    amount_cop REAL NOT NULL,
                    category TEXT NOT NULL,
                    bucket TEXT NOT NULL,
                    scope TEXT NOT NULL,
                    payer TEXT NOT NULL,
                    is_ant_expense INTEGER NOT NULL DEFAULT 0,
                    recurring INTEGER NOT NULL DEFAULT 0,
                    notes TEXT NOT NULL DEFAULT '',
                    tags_json TEXT NOT NULL DEFAULT '[]'
                );
                CREATE TABLE IF NOT EXISTS goals (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    scope TEXT NOT NULL,
                    target_amount REAL NOT NULL,
                    currency TEXT NOT NULL,
                    current_amount_cop REAL NOT NULL,
                    monthly_contribution_cop REAL NOT NULL,
                    target_date TEXT NOT NULL,
                    annual_yield_ea REAL NOT NULL DEFAULT 9.3,
                    institution TEXT NOT NULL DEFAULT '',
                    icon TEXT NOT NULL DEFAULT '🎯',
                    color TEXT NOT NULL DEFAULT '#10b981'
                );
                CREATE TABLE IF NOT EXISTS settlements (
                    id TEXT PRIMARY KEY,
                    month TEXT NOT NULL,
                    date TEXT NOT NULL,
                    from_member TEXT NOT NULL,
                    to_member TEXT NOT NULL,
                    amount_cop REAL NOT NULL,
                    split_mode TEXT NOT NULL,
                    notes TEXT NOT NULL DEFAULT ''
                );
                CREATE TABLE IF NOT EXISTS debts (
                    id TEXT PRIMARY KEY,
                    date TEXT NOT NULL,
                    debtor TEXT NOT NULL,
                    creditor TEXT NOT NULL,
                    amount_cop REAL NOT NULL,
                    paid_cop REAL NOT NULL DEFAULT 0,
                    reason TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'pendiente',
                    payments_json TEXT NOT NULL DEFAULT '[]'
                );
                """
            )
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(transactions)").fetchall()}
            if "tags_json" not in cols:
                conn.execute("ALTER TABLE transactions ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'")

    def ensure_seeded(self) -> None:
        with self._connect() as conn:
            row = conn.execute("SELECT value_json FROM config_kv WHERE key = 'profile_config'").fetchone()
            if row is None:
                self.import_state(get_demo_seed())

    def reset_demo(self) -> dict[str, Any]:
        seed = get_demo_seed()
        self.import_state(seed)
        return self.export_state()

    def get_config(self) -> dict[str, Any]:
        defaults = get_demo_seed()["config"]
        with self._connect() as conn:
            row = conn.execute("SELECT value_json FROM config_kv WHERE key = 'profile_config'").fetchone()
            if not row:
                return defaults
            loaded = json.loads(row["value_json"])
            for k, v in defaults.items():
                if k not in loaded:
                    loaded[k] = v
            if str(loaded.get("active_profile", "A")).upper() not in ("A", "B"):
                loaded["active_profile"] = "A"
            else:
                loaded["active_profile"] = str(loaded.get("active_profile", "A")).upper()
            for m in loaded.get("members", []):
                if m.get("id") == "B" and str(m.get("name", "")).strip() == "Pareja":
                    m["name"] = "Jenni"
            return loaded

    def save_config(self, config: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO config_kv (key, value_json) VALUES ('profile_config', ?)",
                (json.dumps(config, ensure_ascii=False),),
            )
        return config

    def list_transactions(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM transactions ORDER BY date DESC, id DESC").fetchall()
            result = []
            for r in rows:
                d = dict(r)
                d["is_ant_expense"] = bool(d["is_ant_expense"])
                d["recurring"] = bool(d["recurring"])
                raw_tags = d.pop("tags_json", "[]")
                try:
                    parsed_tags = json.loads(raw_tags) if isinstance(raw_tags, str) else list(raw_tags or [])
                except Exception:
                    parsed_tags = []
                d["tags"] = [str(t).lstrip("#").strip().lower() for t in parsed_tags if str(t).strip()]
                result.append(d)
            return result

    def upsert_transaction(self, tx: dict[str, Any]) -> dict[str, Any]:
        tags_clean = [str(t).lstrip("#").strip().lower() for t in (tx.get("tags") or []) if str(t).strip()]
        tags_unique = list(dict.fromkeys(tags_clean))
        with self._connect() as conn:
            conn.execute(
                """INSERT OR REPLACE INTO transactions
                (id, date, type, title, amount, currency, amount_cop, category, bucket,
                 scope, payer, is_ant_expense, recurring, notes, tags_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    tx["id"], tx["date"], tx["type"], tx["title"], float(tx["amount"]),
                    tx["currency"], float(tx["amount_cop"]), tx["category"], tx["bucket"],
                    tx["scope"], tx["payer"], 1 if tx.get("is_ant_expense") else 0,
                    1 if tx.get("recurring") else 0, tx.get("notes", ""),
                    json.dumps(tags_unique, ensure_ascii=False),
                ),
            )
        tx["tags"] = tags_unique
        return tx

    def delete_transaction(self, tx_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM transactions WHERE id = ?", (tx_id,))
            return cur.rowcount > 0

    def list_goals(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM goals ORDER BY target_date ASC, id ASC").fetchall()
            return [dict(r) for r in rows]

    def upsert_goal(self, goal: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute(
                """INSERT OR REPLACE INTO goals
                (id, name, scope, target_amount, currency, current_amount_cop,
                 monthly_contribution_cop, target_date, annual_yield_ea, institution, icon, color)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    goal["id"], goal["name"], goal["scope"], float(goal["target_amount"]),
                    goal["currency"], float(goal["current_amount_cop"]),
                    float(goal["monthly_contribution_cop"]), goal["target_date"],
                    float(goal.get("annual_yield_ea", 9.3)), goal.get("institution", ""),
                    goal.get("icon", "🎯"), goal.get("color", "#10b981"),
                ),
            )
        return goal

    def delete_goal(self, goal_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM goals WHERE id = ?", (goal_id,))
            return cur.rowcount > 0

    def list_settlements(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM settlements ORDER BY date DESC, id DESC").fetchall()
            return [dict(r) for r in rows]

    def add_settlement(self, stl: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute(
                """INSERT OR REPLACE INTO settlements
                (id, month, date, from_member, to_member, amount_cop, split_mode, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    stl["id"], stl["month"], stl["date"], stl["from_member"],
                    stl["to_member"], float(stl["amount_cop"]), stl["split_mode"],
                    stl.get("notes", ""),
                ),
            )
        return stl

    def list_debts(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM debts ORDER BY date DESC, id DESC").fetchall()
            result = []
            for r in rows:
                d = dict(r)
                raw_pays = d.pop("payments_json", "[]")
                try:
                    pays = json.loads(raw_pays) if isinstance(raw_pays, str) else list(raw_pays or [])
                except Exception:
                    pays = []
                d["payments"] = pays
                d["amount_cop"] = float(d.get("amount_cop", 0.0))
                d["paid_cop"] = float(d.get("paid_cop", 0.0))
                result.append(d)
            return result

    def upsert_debt(self, debt: dict[str, Any]) -> dict[str, Any]:
        pays = list(debt.get("payments") or [])
        amount_cop = round(float(debt.get("amount_cop", 0.0)), 2)
        paid_cop = round(float(debt.get("paid_cop", sum(float(p.get("amount_cop", 0.0)) for p in pays))), 2)
        status = debt.get("status") or ("pagada" if paid_cop >= amount_cop - 0.5 else ("parcial" if paid_cop > 0 else "pendiente"))
        with self._connect() as conn:
            conn.execute(
                """INSERT OR REPLACE INTO debts
                (id, date, debtor, creditor, amount_cop, paid_cop, reason, status, payments_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    debt["id"], debt.get("date", ""), debt["debtor"], debt["creditor"],
                    amount_cop, paid_cop, debt.get("reason", ""), status,
                    json.dumps(pays, ensure_ascii=False),
                ),
            )
        debt["amount_cop"] = amount_cop
        debt["paid_cop"] = paid_cop
        debt["status"] = status
        debt["payments"] = pays
        return debt

    def delete_debt(self, debt_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM debts WHERE id = ?", (debt_id,))
            return cur.rowcount > 0

    def export_state(self) -> dict[str, Any]:
        return {
            "config": self.get_config(),
            "transactions": self.list_transactions(),
            "goals": self.list_goals(),
            "settlements": self.list_settlements(),
            "debts": self.list_debts(),
        }

    def import_state(self, state: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute("DELETE FROM config_kv")
            conn.execute("DELETE FROM transactions")
            conn.execute("DELETE FROM goals")
            conn.execute("DELETE FROM settlements")
            conn.execute("DELETE FROM debts")
        self.save_config(state.get("config", get_demo_seed()["config"]))
        for tx in state.get("transactions", []):
            self.upsert_transaction(tx)
        for g in state.get("goals", []):
            self.upsert_goal(g)
        for s in state.get("settlements", []):
            self.add_settlement(s)
        for d in state.get("debts", []):
            self.upsert_debt(d)
        return self.export_state()

    def export_transactions_csv(self) -> str:
        txs = self.list_transactions()
        buf = io.StringIO()
        fields = [
            "id", "date", "type", "title", "amount", "currency", "amount_cop",
            "category", "bucket", "scope", "payer", "is_ant_expense", "recurring", "tags", "notes",
        ]
        writer = csv.DictWriter(buf, fieldnames=fields)
        writer.writeheader()
        for tx in txs:
            row = {k: tx.get(k, "") for k in fields}
            row["tags"] = " ".join(f"#{t}" for t in (tx.get("tags") or []))
            writer.writerow(row)
        return buf.getvalue()
